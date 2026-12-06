// PayPal perso jugé dépense par dépense (06/12/2026, exigence COL5, suite de api/_banque_perso.js qui ne faisait que compter).
// Format réel : export « Activité » de PayPal en CSV (BOM, virgules, champs entre guillemets), en-tête
// "Date","Heure","Fuseau horaire","Nom","Type","État","Devise","Montant",…,"Numéro de transaction","Description" ;
// dates JJ/MM/AAAA, montants « -1 787,68 ». Règles :
// - une dépense = une ligne avec un Nom (le marchand), négative, « Terminé ». Les lignes sans Nom (financement « Virement
//   bancaire sur le compte PayPal », « Dépôt sur carte standard », « Conversion de devise standard », « Retrait initié par
//   l'utilisateur ») ne sont jamais des dépenses ;
// - paiement en devise (GitHub en USD) : le montant en euros est celui de la ligne EUR de la même minute (financement ou conversion) ;
// - un « Remboursement de paiement » du même marchand et du même montant, le même jour ou dans les 30 jours, annule la dépense ;
// - chaque dépense est jugée avec les clés et décisions existantes du pointage bancaire (aucun 2e système de décisions) :
//   1. décision de Franck sur la dépense PayPal elle-même, clé « PayPal|AAAA-MM-JJ|12,34 » (decider_lmnp, fichier
//      « Pointage décisions.json ») ;
//   2. sinon, le débit bancaire qui a payé PayPal (relevé perso pointé par le robot, libellé « PayPal », même montant,
//      0 à 7 jours après) : la dépense prend son statut (décidé « perso », « fci: GitHub », sans facture, justifié, à justifier) ;
//   3. sinon, les règles « sans facture » du pointage (config/pointage.json › sansFacture : Bolt, Uber… = personnel) ;
//   4. sinon « à justifier » (comme un débit de compte perso : bloquant après 45 jours).
// - un don (« Paiement de don ») garde son statut et est signalé « reçu fiscal à garder » (réduction d'impôt). Aucune règle perso
//   des dons n'existe : il est dit « à vérifier » (non bloquant).
// Règle pure, sans réseau (tests/paypal.test.js).
import { POINTAGE } from './_config.js';
import { jugerBanque } from './_banque_juge.js';

const plat = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const cents = (x) => Math.round(Number(x) * 100);
const jour = (d) => Date.parse(`${d}T12:00:00Z`) / 86400000;
export const euros = (n) => Number(n).toFixed(2).replace('.', ',');
const fr = (d) => String(d).split('-').reverse().join('/');
export const clePaypal = (d) => `PayPal|${d.date}|${euros(d.montant)}`; // même forme que les clés du pointage (compte|date|montant)

// champs d'un CSV (guillemets doublés "" = un guillemet ; retour à la ligne permis dans un champ entre guillemets)
function lignesCsv(t) {
  const out = [];
  let ligne = [], champ = '', dedans = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (dedans) {
      if (c === '"' && t[i + 1] === '"') { champ += '"'; i++; } else if (c === '"') dedans = false; else champ += c;
    } else if (c === '"') dedans = true;
    else if (c === ',') { ligne.push(champ); champ = ''; } else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      ligne.push(champ); out.push(ligne); ligne = []; champ = '';
    } else champ += c;
  }
  if (champ || ligne.length) { ligne.push(champ); out.push(ligne); }
  return out;
}
const nombre = (s) => { const t = String(s || '').replace(/[\s  ]/g, '').replace(',', '.'); return /^[-+]?\d+(\.\d+)?$/.test(t) ? Number(t) : null; };
const iso = (s) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(s || '').trim()); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };

/** Lignes d'un export CSV d'activité PayPal, ou null si ce n'est pas ce format. */
export function lireCsvPaypal(texte) {
  const rows = lignesCsv(String(texte || '').replace(/^﻿/, ''));
  const i = rows.findIndex((r) => ['Date', 'Heure', 'Nom', 'Type', 'Devise', 'Montant'].every((n) => r.map((x) => x.trim()).includes(n)));
  if (i < 0) return null;
  const h = rows[i].map((x) => x.trim()), v = (r, n) => String(r[h.indexOf(n)] ?? '').trim();
  return rows.slice(i + 1).filter((r) => iso(v(r, 'Date')) && nombre(v(r, 'Montant')) !== null).map((r) => ({
    date: iso(v(r, 'Date')), heure: v(r, 'Heure'), nom: v(r, 'Nom'), type: v(r, 'Type'), etat: v(r, 'État'), devise: v(r, 'Devise') || 'EUR',
    montant: nombre(v(r, 'Montant')), id: v(r, 'Numéro de transaction'), description: v(r, 'Description')
  }));
}

// montant en euros d'un paiement ou d'un remboursement : le sien s'il est en euros, sinon la ligne EUR sans Nom de la même minute
function enEuros(r, rows) {
  if (r.devise === 'EUR') return Math.abs(r.montant);
  const l = rows.find((x) => x !== r && !x.nom && x.devise === 'EUR' && x.date === r.date && x.heure === r.heure);
  return l ? Math.abs(l.montant) : null;
}
const instant = (r) => `${r.date}T${r.heure || '00:00:00'}`;

/**
 * Dépenses PayPal de l'année `an` (remboursements déduits).
 * @returns {{ depenses: any[], annulees: any[], operations: number }}
 */
export function depensesPaypal(rows, an) {
  const paiements = rows.filter((r) => r.nom && r.montant < 0 && /^termin/i.test(r.etat) && !/rembours/i.test(r.type));
  const remb = rows.filter((r) => r.nom && r.montant > 0 && /rembours/i.test(r.type));
  const annule = new Map();
  for (const r of remb.sort((a, b) => instant(a).localeCompare(instant(b)))) {
    const p = paiements.filter((x) => !annule.has(x) && plat(x.nom) === plat(r.nom) && cents(Math.abs(x.montant)) === cents(r.montant) && x.devise === r.devise
      && instant(x) <= instant(r) && jour(r.date) - jour(x.date) <= 30).sort((a, b) => instant(b).localeCompare(instant(a)))[0];
    if (p) annule.set(p, r);
  }
  const vue = (r) => {
    const montant = enEuros(r, rows);
    const d = { compte: 'PayPal', date: r.date, heure: r.heure, nom: r.nom, libelle: `${r.nom} / ${r.type}`, montant, sens: 'debit', id: r.id, ...(r.devise !== 'EUR' ? { devise: r.devise, montantDevise: Math.abs(r.montant) } : {}), ...(/\bdon\b/i.test(r.type) ? { don: true } : {}) };
    return montant === null ? { ...d, cle: `PayPal|${r.date}|?` } : { ...d, cle: clePaypal(d) };
  };
  const deLAn = (r) => String(r.date).startsWith(String(an));
  return {
    depenses: paiements.filter((r) => deLAn(r) && !annule.has(r)).map(vue),
    annulees: paiements.filter((r) => deLAn(r) && annule.has(r)).map((r) => ({ ...vue(r), remboursement: annule.get(r).date })),
    operations: rows.filter(deLAn).length
  };
}

/**
 * Juge chaque dépense PayPal comme un débit de compte perso.
 * @param {any[]} depenses de depensesPaypal
 * @param {{ pointage?: any, decisions?: Record<string, string>, sansFacture?: any[], maintenant?: number }} o
 *   pointage : « Pointage bancaire.json » (débits des comptes, avec leur statut) ; decisions : « Pointage décisions.json »
 */
export function jugerPaypal(depenses, { pointage = null, decisions = {}, sansFacture = POINTAGE.sansFacture, maintenant = Date.now() } = {}) {
  const banque = ((pointage && pointage.lignes) || []).filter((l) => l && l.sens !== 'credit' && /paypal/i.test(String(l.libelle || '')) && l.date);
  const pris = new Set(), lignes = [];
  for (const d of [...depenses].sort((a, b) => instant(a).localeCompare(instant(b)))) {
    const base = { ...d };
    if (d.montant === null) { lignes.push({ ...base, statut: 'montant illisible', raison: `paiement en ${d.devise} sans ligne en euros à la même heure` }); continue; }
    if (decisions[d.cle]) { lignes.push({ ...base, statut: 'décidé', raison: decisions[d.cle] }); continue; }
    const ecart = (l) => jour(l.date) - jour(d.date);
    const l = banque.filter((x) => !pris.has(x) && cents(x.montant) === cents(d.montant) && ecart(x) >= -1 && ecart(x) <= 7).sort((a, b) => Math.abs(ecart(a)) - Math.abs(ecart(b)))[0];
    if (l) {
      pris.add(l);
      lignes.push({ ...base, statut: l.statut, ...(l.raison ? { raison: l.raison } : {}), ...(l.justif ? { justif: l.justif } : {}), via: l.cle || `${l.compte}|${l.date}|${euros(l.montant)}` });
      continue;
    }
    const r = (sansFacture || []).find(([re]) => re.test(plat(d.nom)));
    if (r) { lignes.push({ ...base, statut: 'sans facture', raison: r[1] }); continue; }
    lignes.push({ ...base, statut: 'à justifier' });
  }
  const juge = jugerBanque(lignes, maintenant);
  const dons = lignes.filter((x) => x.don).map((x) => ({ cle: x.cle, date: x.date, nom: x.nom, montant: x.montant, recuFiscal: 'à vérifier', texte: `don ${x.nom} ${euros(x.montant)} € le ${fr(x.date)} : reçu fiscal à garder (réduction d'impôt)` }));
  return {
    ...juge, lignes, dons,
    rattachees: lignes.filter((x) => x.via || x.statut === 'décidé').length,
    aJustifier: lignes.filter((x) => x.statut === 'à justifier').map(({ cle, date, nom, montant, via }) => ({ cle, date, nom, montant, ...(via ? { via } : {}) }))
  };
}

const s = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
/** Morceau de la ligne « banque » de la feuille perso pour les dépenses PayPal jugées. */
export function textePaypalJuge(j) {
  if (!j) return '';
  const p = j.parStatut || {};
  const bouts = [`${s(j.total, 'dépense')} PayPal jugée${j.total > 1 ? 's' : ''} (${j.rattachees} rattachée${j.rattachees > 1 ? 's' : ''} à une décision ou au débit de la banque, ${p['sans facture'] || 0} sans facture, ${p['à justifier'] || 0} à justifier dont ${j.enRetard.length} de plus de 45 jours${j.sansStatut.length ? `, ${j.sansStatut.length} sans statut` : ''})`];
  if (j.dons && j.dons.length) bouts.push(`${s(j.dons.length, 'don')} à vérifier : ${j.dons.map((d) => d.texte).join(', ')}`);
  return bouts.join(' ; ');
}
