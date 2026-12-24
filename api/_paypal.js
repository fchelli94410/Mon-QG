// PayPal perso jugé dépense par dépense (06/12/2026, exigence COL5, suite de api/_banque_perso.js qui ne faisait que compter).
// Format réel : export « Activité » de PayPal en CSV (BOM, virgules, champs entre guillemets), en-tête
// "Date","Heure","Fuseau horaire","Nom","Type","État","Devise","Montant",…,"Numéro de transaction","Description" ;
// dates JJ/MM/AAAA, montants « -1 787,68 » (ou « -1.787,68 »). Règles :
// - une dépense = une ligne avec un Nom (le marchand), négative, « Terminé ». Les lignes sans Nom (financement « Virement
//   bancaire sur le compte PayPal », « Dépôt sur carte standard », « Conversion de devise standard », « Retrait initié par
//   l'utilisateur ») ne sont jamais des dépenses ; une ligne au montant ou à la date illisible n'est jamais ignorée :
//   erreur visible, et si elle a un Nom, dépense « montant illisible » (bloquante) ;
// - paiement en devise (GitHub en USD) : le montant en euros est celui de la ligne EUR de la même minute (financement ou conversion) ;
// - un « Remboursement de paiement » du même marchand et du même montant, le même jour ou dans les 30 jours, annule la dépense ;
// - clé de décision « PayPal|AAAA-MM-JJ|12,34 » (même forme que les clés du pointage) ; 2e, 3e paiement identique du jour :
//   « …|r2 », « …|r3 » (relecture du 06/12 : la 1re garde la clé simple, les décisions déjà prises restent valables) ;
// - chaque dépense est jugée avec les décisions existantes du pointage bancaire (aucun 2e système de décisions) :
//   1. décision de Franck sur la dépense PayPal elle-même (decider_lmnp, « Pointage décisions.json ») ;
//   2. sinon, si PayPal a été financé par « Virement bancaire » : le prélèvement PayPal d'un compte perso pointé (même montant,
//      0 à 7 jours après), rapproché un pour un ; la dépense prend son statut (décidé « perso », « fci: GitHub »…). Deux
//      candidats possibles = ambigu : aucun statut hérité (« à justifier »). « Dépôt sur carte » ou solde : rien à hériter ;
//      06/12 (décision de Franck) : une course Bolt ou Uber (pas Uber Eats) prend la destination « fci: … » par défaut
//      (config/pointage.json › parDefaut) : statut « décidé », raison « fci par défaut : … — dis-le si perso » ; le reçu est
//      réclamé une seule fois, par la note de frais FCI du mois (robots/depenses.mjs › ajouterPaypal), pas ici ; sauf si le
//      prélèvement hérité est décidé ou justifié ; prélèvement ambigu : « à justifier » comme avant ;
//   3. sinon, les règles « sans facture » du pointage marquées pour PayPal (config/perso.json › releves.paypal.regles :
//      raisons acceptées, ex. « personnel » pour Uber Eats, Basic Fit) ; un nom de marchand n'est pas un libellé bancaire
//      (« Franck Dupont » ne devient jamais « virement entre tes comptes ») ;
//   4. sinon « à justifier » (comme un débit de compte perso : bloquant après 45 jours).
// - un don (« Paiement de don ») garde le statut d'une décision ou du débit bancaire hérité ; sinon (06/12, règle perso des dons,
//   config/perso.json › releves.dons) il est « justifié » par son reçu fiscal rangé dans « 31 - Impôts/Revenus AAAA », ou
//   « sans facture » (don : perso, jamais une charge). Chaque don dit son reçu : trouvé (compté en case 7UF, ou 7UD pour un
//   organisme d'aide aux personnes en difficulté listé dans la config ; totaux en centimes), « sans reçu » décidé par Franck (hors
//   case), à fournir, ou non vérifié. Relecture du 06/12 : reçu rapproché seulement si tous les mots distinctifs de l'organisme sont
//   dans son nom, un reçu = un don (sauf reçu annuel), montant du nom vérifié au centime ; dossier des reçus non lu = don
//   « à justifier » (jamais vert sans avoir regardé, bloquant après 45 jours comme tout débit).
// Règle pure, sans réseau (tests/paypal.test.js, tests/paypal-relecture.test.js).
import { POINTAGE, PERSO, destinationParDefaut, dossierProfil, RE_ID_SOCIETE, PRENOM } from './_config.js';
import { jugerBanque, statutJuge } from './_banque_juge.js';

const plat = (s) => String(s || '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const cents = (x) => Math.round(Number(x) * 100);
const jour = (d) => Date.parse(`${d}T12:00:00Z`) / 86400000;
export const euros = (n) => Number(n).toFixed(2).replace('.', ',');
const fr = (d) => String(d).split('-').reverse().join('/');
export const clePaypal = (d) => `PayPal|${d.date}|${euros(d.montant)}`;
const cfg = () => /** @type {any} */ ((PERSO.releves && PERSO.releves.paypal) || {});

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
// « -1 787,68 », « -1.787,68 », « 1,787.68 », « 23,60 » ; null si illisible
export function nombre(s) {
  let t = String(s || '').replace(/[\s  ']/g, '');
  const v = t.lastIndexOf(','), p = t.lastIndexOf('.');
  if (v >= 0 && p >= 0) t = v > p ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  else if (v >= 0) t = /^[-+]?\d{1,3}(,\d{3})+$/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.');
  else if (p >= 0 && /^[-+]?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  return /^[-+]?\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}
const iso = (s) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(s || '').trim()); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };

/** Lignes d'un export CSV d'activité PayPal, ou null si ce n'est pas ce format. Une ligne au montant ou à la date
 * illisible est gardée avec illisible: true (jamais ignorée). */
export function lireCsvPaypal(texte) {
  const rows = lignesCsv(String(texte || '').replace(/^﻿/, ''));
  const i = rows.findIndex((r) => ['Date', 'Heure', 'Nom', 'Type', 'Devise', 'Montant'].every((n) => r.map((x) => x.trim()).includes(n)));
  if (i < 0) return null;
  const h = rows[i].map((x) => x.trim()), v = (r, n) => String(r[h.indexOf(n)] ?? '').trim();
  return rows.slice(i + 1).filter((r) => r.some((x) => String(x).trim())).map((r) => {
    const date = iso(v(r, 'Date')), montant = nombre(v(r, 'Montant'));
    return { date, heure: v(r, 'Heure'), fuseau: v(r, 'Fuseau horaire'), nom: v(r, 'Nom'), type: v(r, 'Type'), etat: v(r, 'État'), devise: v(r, 'Devise') || 'EUR', montant, id: v(r, 'Numéro de transaction'), description: v(r, 'Description'),
      frais: nombre(v(r, 'Frais')), total: nombre(v(r, 'Total')), solde: nombre(v(r, 'Solde')), // lot PP1 : null si vide ou illisible
      ...(date && montant !== null ? {} : { illisible: true, brut: `${v(r, 'Date')} ${v(r, 'Nom')} ${v(r, 'Type')} ${v(r, 'Montant')}`.replace(/\s+/g, ' ').trim() }) };
  });
}

const instant = (r) => `${r.date}T${r.heure || '00:00:00'}`;
const groupe = (r, rows) => rows.filter((x) => x !== r && !x.illisible && x.date === r.date && x.heure === r.heure);
// montant en euros : le sien s'il est en euros, sinon la ligne EUR sans Nom de la même minute
function enEuros(r, rows) {
  if (r.devise === 'EUR') return Math.abs(r.montant);
  const l = groupe(r, rows).find((x) => !x.nom && x.devise === 'EUR');
  return l ? Math.abs(l.montant) : null;
}
// comment PayPal a été payé : virement bancaire (un prélèvement à retrouver), carte, ou solde (aucune ligne de financement)
function financement(r, rows) {
  const f = groupe(r, rows).find((x) => !x.nom && x.devise === 'EUR' && x.montant > 0 && !/conversion/i.test(x.type));
  if (!f) return { type: 'solde' };
  return { type: /virement bancaire/i.test(f.type) ? 'virement' : /carte/i.test(f.type) ? 'carte' : 'autre', montant: f.montant, libelle: f.type.trim() };
}

/**
 * Dépenses PayPal de l'année `an` (remboursements déduits), lignes illisibles comprises.
 * @returns {{ depenses: any[], annulees: any[], illisibles: string[], operations: number }}
 */
export function depensesPaypal(rows, an) {
  const lus = rows.filter((r) => !r.illisible);
  const paiements = lus.filter((r) => r.nom && r.montant < 0 && /^termin/i.test(r.etat) && !/rembours/i.test(r.type));
  const remb = lus.filter((r) => r.nom && r.montant > 0 && /rembours/i.test(r.type));
  const annule = new Map();
  for (const r of remb.sort((a, b) => instant(a).localeCompare(instant(b)))) {
    const p = paiements.filter((x) => !annule.has(x) && plat(x.nom) === plat(r.nom) && cents(Math.abs(x.montant)) === cents(r.montant) && x.devise === r.devise
      && instant(x) <= instant(r) && jour(r.date) - jour(x.date) <= 30).sort((a, b) => instant(b).localeCompare(instant(a)))[0];
    if (p) annule.set(p, r);
  }
  /** @returns {any} */
  const vue = (r) => ({ compte: 'PayPal', date: r.date, heure: r.heure, nom: r.nom, libelle: `${r.nom} / ${r.type}`, montant: enEuros(r, lus), sens: 'debit', id: r.id, financement: financement(r, lus),
    ...(r.devise !== 'EUR' ? { devise: r.devise, montantDevise: Math.abs(r.montant) } : {}), ...(/\bdon\b/i.test(r.type) ? { don: true } : {}) });
  const deLAn = (r) => String(r.date).startsWith(String(an));
  const depenses = paiements.filter((r) => deLAn(r) && !annule.has(r)).sort((a, b) => instant(a).localeCompare(instant(b))).map(vue);
  // clés : 2e, 3e paiement identique du jour = « |r2 », « |r3 »
  const vus = new Map();
  for (const d of depenses) {
    if (d.montant === null) { d.cle = `PayPal|${d.date}|?|${d.id || d.heure}`; continue; }
    const base = clePaypal(d), n = (vus.get(base) || 0) + 1;
    vus.set(base, n);
    d.cle = n > 1 ? `${base}|r${n}` : base;
  }
  // lignes illisibles : jamais ignorées ; avec un Nom (paiement probable), dépense « montant illisible »
  const illisibles = rows.filter((r) => r.illisible && (!r.date || deLAn(r)));
  for (const r of illisibles.filter((x) => x.nom && !/rembours/i.test(x.type))) depenses.push({ compte: 'PayPal', date: r.date || '?', heure: r.heure, nom: r.nom, libelle: `${r.nom} / ${r.type}`, montant: null, sens: 'debit', id: r.id, cle: `PayPal|${r.date || '?'}|?|${r.id || r.heure}`, illisible: r.brut });
  return {
    depenses,
    annulees: paiements.filter((r) => deLAn(r) && annule.has(r)).map((r) => ({ ...vue(r), remboursement: annule.get(r).date })),
    illisibles: illisibles.map((r) => r.brut),
    operations: rows.filter((r) => deLAn(r) || !r.date).length
  };
}

/** Règles « sans facture » du pointage qui valent pour un nom de marchand PayPal (raisons listées dans la config). */
const cfgDons = () => /** @type {any} */ ((PERSO.releves && PERSO.releves.dons) || {});
/** Dossier des reçus fiscaux des dons de l'année `an` (revenus de l'année). */
export const dossierRecusDons = (an) => { const d = cfgDons().dossier; return typeof d === 'function' ? d(Number(an)) : (d ? String(d).replace('{an}', String(an)) : dossierProfil('impots', an)); }; // la config change « {an} » en fonction
/** Mots distinctifs du nom d'un organisme (4 lettres ou plus, hors mots communs de la config). */
const motsOrganisme = (nom, c) => {
  const communs = new Set((c.motsCommuns || []).map(plat)), mots = plat(nom).replace(/[^a-z0-9]+/g, ' ').split(' ').filter((m) => m && !communs.has(m));
  const longs = mots.filter((m) => m.length >= 4);
  return longs.length ? longs : mots.filter((m) => m.length === 3 && !/^(les|des|aux|une|par|sur|the|and|for|of|sas|ass)$/.test(m)); // contre-relecture 06/12 : sigle seul (« MSF », « WWF France »)
};
/** Montant écrit dans un nom de fichier (« 25,00 € », « 1 000 eur ») en centimes, ou null s'il n'y en a pas. */
export function centimesDuNom(n) {
  const m = /(?:^|[^\d])(\d{1,3}(?:[ .]\d{3})*(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?) ?(?:€|eur\b|euros?\b)/i.exec(String(n || ''));
  const x = m ? nombre(m[1]) : null;
  return x === null ? null : cents(x);
}
const estAnnuel = (f, c) => new RegExp(c.reRecuAnnuel || 'annuel|r[ée]capitulatif|cumul', 'i').test(plat(f.nom));
/** Reçus fiscaux possibles d'un don, dans l'ordre du dossier. Relecture du 06/12 : TOUS les mots distinctifs du nom de
 * l'organisme doivent être dans le nom du fichier (« CROIX ROUGE FRANCAISE » ne prend jamais le reçu de la « Ligue … contre
 * le cancer ») ; un reçu (non annuel) qui porte un montant ne vaut que pour un don de ce montant, au centime près. */
export function recusPossibles(don, recus, c = cfgDons()) {
  const reRecu = new RegExp(c.reRecu || 're[çc]u fiscal|re[çc]u.{0,20}don', 'i');
  const mots = motsOrganisme(don.nom, c);
  if (!mots.length) return [];
  return (recus || []).filter((f) => {
    const n = plat(f.nom), mn = ` ${n.replace(/[^a-z0-9]+/g, ' ')} `;
    if (!reRecu.test(n) || !mots.every((m) => mn.includes(` ${m} `))) return false;
    const v = estAnnuel(f, c) ? null : centimesDuNom(f.nom);
    return v === null || don.montant === null || v === cents(don.montant);
  });
}
/** Premier reçu possible d'un don (sans tenir compte des autres dons ; jugerPaypal passe par attribuerRecus). */
export const recuDuDon = (don, recus, c = cfgDons()) => recusPossibles(don, recus, c)[0] || null;
/** Reçus attribués aux dons (Map don → reçu). Relecture du 06/12 : un reçu = un don (le plus ancien d'abord) ; seul un reçu
 * « annuel » ou « récapitulatif » couvre plusieurs dons du même organisme, et s'il porte un montant, la somme des dons
 * couverts doit l'égaler au centime, sinon il ne couvre aucun d'eux (à fournir). Contre-relecture du 06/12 : les reçus
 * individuels d'abord, puis les annuels sur les dons restants (un annuel rangé avant ne vole plus le don qui a son reçu) ;
 * un annuel dont le montant égale la somme de TOUS ses dons possibles (ceux qui ont déjà leur reçu compris) couvre les restants. */
export function attribuerRecus(dons, recus, c = cfgDons()) {
  const out = new Map(), pris = new Map();
  const tri = [...dons].filter((d) => d.montant !== null).sort((a, b) => `${a.date}|${a.cle}`.localeCompare(`${b.date}|${b.cle}`));
  for (const d of tri) {
    const f = recusPossibles(d, recus, c).find((r) => !estAnnuel(r, c) && !pris.has(r));
    if (f) { out.set(d, f); pris.set(f, [d]); }
  }
  const annuels = new Map();
  for (const d of tri.filter((x) => !out.has(x))) {
    const f = recusPossibles(d, recus, c).find((r) => estAnnuel(r, c));
    if (f) { out.set(d, f); annuels.set(f, [...(annuels.get(f) || []), d]); }
  }
  const somme = (ds) => ds.reduce((t, d) => t + cents(d.montant), 0);
  for (const [f, ds] of annuels) {
    const v = centimesDuNom(f.nom);
    if (v === null || somme(ds) === v || somme(tri.filter((d) => recusPossibles(d, [f], c).length)) === v) continue;
    for (const d of ds) out.delete(d);
  }
  return out;
}
/** Case de la déclaration d'un don : 7UD pour un organisme d'aide aux personnes en difficulté listé dans la config
 * (releves.dons.organismes7UD), sinon 7UF (intérêt général). */
export function caseDuDon(nom, c = cfgDons()) {
  const n = plat(nom);
  return (c.organismes7UD || []).some((re) => new RegExp(re, 'i').test(n)) ? (c.case7UD || '7UD') : (c.case || '7UF');
}
const SANS_RECU = /sans re[çc]u|pas de re[çc]u|sans r[ée]duction|pas de r[ée]duction/i;

export const reglesPaypal = (sansFacture = POINTAGE.sansFacture, raisons = cfg().regles || []) => (sansFacture || []).filter(([, r]) => raisons.includes(r));

/**
 * Juge chaque dépense PayPal comme un débit de compte perso.
 * @param {any[]} depenses de depensesPaypal
 * @param {{ pointage?: any, decisions?: Record<string, string>, regles?: any[], comptes?: string[], annulees?: any[], maintenant?: number, recus?: { nom: string }[] | null, erreurRecus?: string | null }} o
 *   pointage : « Pointage bancaire.json » ; decisions : « Pointage décisions.json » ; comptes : comptes perso du pointage ;
 *   annulees : paiements remboursés (leur prélèvement compte dans le rapprochement un pour un) ;
 *   recus : fichiers du dossier des reçus fiscaux ({ nom }[]), null = dossier non lu (reçus « non vérifié ») ; erreurRecus : pourquoi
 */
export function jugerPaypal(depenses, { pointage = null, decisions = {}, regles = reglesPaypal(), comptes = (PERSO.releves && PERSO.releves.comptes) || [], annulees = [], maintenant = Date.now(), recus = null, erreurRecus = null } = {}) {
  const duCompte = (l) => !comptes.length || comptes.some((c) => String(l.compte || '') === c || String(l.compte || '').startsWith(c + ' '));
  const banque = ((pointage && pointage.lignes) || []).filter((l) => l && l.sens !== 'credit' && /paypal/i.test(String(l.libelle || '')) && l.date && duCompte(l));
  // rapprochement un pour un : un financement par virement ↔ un prélèvement ; ambigu dans un sens ou l'autre = rien d'hérité
  const finances = [...depenses, ...annulees].filter((d) => d.financement && d.financement.type === 'virement' && d.date);
  const ecart = (l, d) => jour(l.date) - jour(d.date);
  const cands = new Map(finances.map((d) => [d, banque.filter((l) => cents(l.montant) === cents(d.financement.montant) && ecart(l, d) >= 0 && ecart(l, d) <= 7)]));
  const parLigne = (l) => finances.filter((d) => cands.get(d).includes(l));
  const lignes = [];
  for (const d of depenses) {
    const base = { ...d };
    if (d.montant === null) { lignes.push({ ...base, statut: 'montant illisible', raison: d.illisible ? `ligne illisible : ${d.illisible}` : `paiement en ${d.devise} sans ligne en euros à la même heure` }); continue; }
    if (decisions[d.cle]) { lignes.push({ ...base, statut: 'décidé', raison: decisions[d.cle] }); continue; }
    const c = cands.get(d) || [];
    const pd = destinationParDefaut(d.nom, 'PayPal', d.date), defaut = pd && pd.destination;
    const seul = c.length === 1 && parLigne(c[0]).length === 1 ? c[0] : null;
    const viaDe = (l) => l.cle || `${l.compte}|${l.date}|${euros(l.montant)}`;
    if (seul && (!defaut || ['décidé', 'justifié'].includes(seul.statut))) {
      const l = seul;
      lignes.push({ ...base, statut: l.statut, ...(l.raison ? { raison: l.raison } : {}), ...(l.justif ? { justif: l.justif } : {}), via: viaDe(l) });
      continue;
    }
    if (c.length && !seul) { lignes.push({ ...base, statut: 'à justifier', ambigu: c.map((l) => l.cle) }); continue; }
    if (defaut) { lignes.push({ ...base, statut: 'décidé', raison: pd.raison, destination: defaut, parDefaut: true, ...(seul ? { via: viaDe(seul) } : {}) }); continue; }
    if (pd && pd.avant) { lignes.push({ ...base, statut: 'sans facture', raison: pd.avant }); continue; } // mois faits à la main : comme avant
    if (d.don) { lignes.push({ ...base, aJugerDon: d }); continue; } // jugé après l'attribution des reçus (ci-dessous)
    const r = (regles || []).find(([re]) => re.test(plat(d.nom)));
    if (r) { lignes.push({ ...base, statut: 'sans facture', raison: r[1] }); continue; }
    lignes.push({ ...base, statut: 'à justifier' });
  }
  // don payé pour une société (décidé « fci: … », « chelsy: … », hérité du débit bancaire ou par défaut) : charge de la société,
  // jamais aussi réduction d'impôt perso (contre-relecture du 06/12)
  const pourSociete = (x) => x.statut === 'décidé' && RE_ID_SOCIETE.test(String(x.destination || x.raison || ''));
  const horsReçu = new Set(lignes.filter(pourSociete).map((x) => x.cle));
  // reçus attribués un pour un (dons « sans reçu » décidés par Franck ou payés pour une société exclus : ils ne prennent le reçu d'aucun autre don)
  const attribues = recus ? attribuerRecus(depenses.filter((d) => d.don && !horsReçu.has(d.cle) && !(decisions[d.cle] && SANS_RECU.test(decisions[d.cle]))), recus) : new Map();
  for (const [i, x] of lignes.entries()) {
    if (!x.aJugerDon) continue;
    const { aJugerDon: d, ...base } = x, recu = attribues.get(d); // 06/12 : règle perso des dons ; dossier des reçus non lu = « à justifier » (jamais vert sans avoir regardé)
    lignes[i] = recu ? { ...base, statut: 'justifié', justif: recu.nom, raison: 'don : reçu fiscal' }
      : recus ? { ...base, statut: 'sans facture', raison: 'don (perso) : pas de facture, reçu fiscal pour la réduction d\'impôt' }
        : { ...base, statut: 'à justifier', recusNonLus: true, raison: `don : dossier des reçus fiscaux non lu${erreurRecus ? ` (${erreurRecus})` : ''}, reçu non vérifié` };
  }
  const juge = jugerBanque(lignes, maintenant);
  const parOrigine = new Map(depenses.map((d) => [d.cle, d]));
  const dons = lignes.filter((x) => x.don && x.montant !== null).map((x) => {
    const dec = decisions[x.cle], recu = attribues.get(parOrigine.get(x.cle)) || null, caseD = caseDuDon(x.nom);
    const recuFiscal = horsReçu.has(x.cle) ? 'société' : dec && SANS_RECU.test(dec) ? 'sans reçu' : recu ? 'trouvé' : recus ? 'à fournir' : 'non vérifié';
    const quoi = { 'trouvé': `reçu fiscal trouvé (${recu && recu.nom}), compté en case ${caseD}`, 'sans reçu': `sans reçu décidé par ${PRENOM} : hors case ${caseD}`, 'société': `payé pour la société (${String(x.destination || x.raison || '').split(':')[0].trim()}) : hors case ${caseD}`, 'à fournir': `reçu fiscal à fournir (à ranger dans « ${dossierRecusDons(String(x.date).slice(0, 4)).split('/').pop()} ») pour la case ${caseD}`, 'non vérifié': `reçu fiscal non vérifié${erreurRecus ? ` (${erreurRecus})` : ''}` }[recuFiscal];
    return { cle: x.cle, date: x.date, nom: x.nom, montant: x.montant, case: caseD, recuFiscal, ...(recu && recuFiscal === 'trouvé' ? { recu: recu.nom } : {}), texte: `don ${x.nom} ${euros(x.montant)} € le ${fr(x.date)} : ${quoi}` };
  });
  // totaux par case (7UF, 7UD) en centimes (jamais de flottants additionnés) ; seulement les dons au reçu trouvé
  const avecRecu = dons.filter((x) => x.recuFiscal === 'trouvé'), centimes = avecRecu.reduce((t, x) => t + cents(x.montant), 0);
  const cases = {};
  for (const x of [...dons].sort((a, b) => a.case.localeCompare(b.case)).reverse()) cases[x.case] = cases[x.case] || { centimes: 0, montant: 0, dons: 0 }; // 7UF avant 7UD
  for (const x of avecRecu) { const k = cases[x.case]; k.centimes += cents(x.montant); k.montant = k.centimes / 100; k.dons++; }
  const case7 = dons.length ? { cases, centimes, montant: centimes / 100, dons: avecRecu.length, aFournir: dons.filter((x) => x.recuFiscal === 'à fournir').length, nonVerifies: dons.filter((x) => x.recuFiscal === 'non vérifié').length, sansRecu: dons.filter((x) => x.recuFiscal === 'sans reçu').length, societe: dons.filter((x) => x.recuFiscal === 'société').length } : null;
  return {
    ...juge, lignes, dons, ...(case7 ? { caseDons: case7 } : {}),
    rattachees: lignes.filter((x) => x.via || x.statut === 'décidé').length,
    ambigus: lignes.filter((x) => x.ambigu).length,
    financements: finances.length, retrouves: finances.filter((d) => cands.get(d).length).length,
    aJustifier: lignes.filter((x) => statutJuge(x) === 'à justifier').map(({ cle, date, nom, montant, via, ambigu }) => ({ cle, date, nom, montant, ...(via ? { via } : {}), ...(ambigu ? { ambigu } : {}) }))
  };
}

/** Export sans nom de titulaire (accepté parce que rangé dans le dossier PayPal perso) : il faut une preuve dans le contenu.
 * Des financements par virement dont aucun ne retrouve un prélèvement PayPal d'un compte perso = « à vérifier », jamais « lu ». */
export function preuvePaypal(p) {
  const j = p && p.juge;
  if (!j || p.preuve !== 'à prouver' || !j.financements || j.retrouves) return p;
  return { ...p, etat: 'à vérifier', alerte: `export PayPal sans nom de titulaire : aucun de ses ${j.financements} financements par virement bancaire ne correspond à un prélèvement PayPal d'un compte perso pointé (export d'une société ?) : à vérifier` };
}

const s = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
/** Morceau de la ligne « banque » de la feuille perso pour les dépenses PayPal jugées. */
export function textePaypalJuge(j) {
  if (!j) return '';
  const p = j.parStatut || {};
  const bouts = [`${s(j.total, 'dépense')} PayPal jugée${j.total > 1 ? 's' : ''} (${j.rattachees} rattachée${j.rattachees > 1 ? 's' : ''} à une décision ou au débit de la banque, ${p['sans facture'] || 0} sans facture, ${p['à justifier'] || 0} à justifier dont ${j.enRetard.length} de plus de 45 jours${j.ambigus ? ` et ${j.ambigus} au prélèvement ambigu` : ''}${j.sansStatut.length ? `, ${j.sansStatut.length} sans statut` : ''})`];
  if (j.dons && j.dons.length) {
    const c = j.caseDons || { cases: { '7UF': { centimes: 0 } }, dons: 0 };
    const enCases = Object.entries(c.cases || {}).map(([k, v]) => `${euros(v.centimes / 100)} € en case ${k}`).join(', ');
    bouts.push(`${s(j.dons.length, 'don')} : ${enCases} (${c.dons > 1 ? `${c.dons} reçus fiscaux trouvés` : `${c.dons} reçu fiscal trouvé`}) : ${j.dons.map((d) => d.texte).join(', ')}`);
  }
  if (j.erreur) bouts.push(`PayPal : ${j.erreur}`);
  return bouts.join(' ; ');
}
