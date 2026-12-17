// La banque juge aussi les entrées d'argent (06/12/2026, exigence COL12 ; suite du 05/12 sur le compte-titres FCI).
// Chaque crédit des relevés d'une société (FCI, Chelsy) reçoit un statut :
// - décidée : Franck (ou Claude avec preuve) a dit ce que c'est, clé banque|<compte>|<date>|<montant>|c (decider_gestion) ;
//   « |c » = crédit (jamais confondu avec un débit de même date et montant) ; « |c2 », « |c3 » : 2e, 3e entrée identique du jour ;
// - classée : une règle « crédit » du relevé (sens: 'credit', ou virement interne 580000 ; config/fci.json, config/chelsy.json)
//   ou une famille connue (config/gestion.json › entrees : coupons, dividendes, loyers, remboursements, intérêts ; « sauf »
//   écarte ce qui y ressemble sans en être, ex. remboursement de prêt ou de compte courant) ;
// - question : entrée inconnue → question OBLIGATOIRE « c'est quoi ? » (bloquante tant qu'elle n'est pas tranchée). Un libellé
//   connu seulement par une règle de débit (Axa, Urssaf, TVA, La Mondiale…) est aussi une question : une entrée de ce
//   fournisseur (indemnité, trop-perçu, rente) n'est pas le débit habituel.
// Mois par mois (par compte) : un mois couvert par les relevés sans aucune entrée est « sans objet » ; jamais deviné quand
// le mois n'est pas couvert (« non couvert »). Règle pure, sans réseau (tests/banque-juge-entrees.test.js).
import { cleBanque } from './_banque_societe.js';

// clé d'une entrée : sens « c » et rang de l'entrée identique du jour (même compte, date, montant)
export const cleEntree = (o, rang = 1) => `${cleBanque(o)}|c${rang > 1 ? rang : ''}`;
// 06/12 (2e relecture) : le libellé de l'entrée est gardé avec sa décision (clé libelle|<clé>) ; si le relevé dit autre chose
// (relevé corrigé, autre entrée au même rang), la décision ne vaut plus : la question revient, avec la raison.
export const cleLibelle = (cle) => `libelle|${cle}`;
const plat = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const re = (x) => (x instanceof RegExp ? x : new RegExp(x, 'i'));
const fr = (d) => String(d).split('-').reverse().join('/');
const euros = (m) => Number(m).toFixed(2).replace('.', ',') + ' €';
export const lendemain = (d) => new Date(Date.parse(d + 'T12:00:00Z') + 86400000).toISOString().slice(0, 10);

// Jours couverts par un relevé : de du (exclu : date de l'« ancien solde ») à au (compris). Mois couvert si les relevés,
// mis bout à bout, couvrent tous ses jours.
export function couvert(releves, debut, fin) {
  let jour = debut;
  for (let n = 0; n < 50; n++) {
    const r = releves.find((x) => x.du < jour && x.au >= jour);
    if (!r) return false;
    if (r.au >= fin) return true;
    jour = lendemain(r.au);
  }
  return false;
}

function moisEntre(du, au) {
  const l = [];
  let [a, m] = du.slice(0, 7).split('-').map(Number);
  const [af, mf] = au.slice(0, 7).split('-').map(Number);
  while (a < af || (a === af && m <= mf)) {
    l.push(`${a}-${String(m).padStart(2, '0')}`);
    if (++m > 12) { m = 1; a++; }
  }
  return l;
}

/**
 * @param {{ operations: any[], regles?: any[], familles?: any[], decisions?: Record<string, string>, couverture?: { compte: string, du: string, au: string }[], memeReponse?: boolean }} o
 * operations : [{ compte, date, libelle, montant, sens }] ; regles : règles « releves » (première qui répond gagne) ;
 * familles : [{ re, sorte, lib }] ; couverture : période de chaque relevé lu, par compte.
 */
export function jugerEntrees({ operations, regles = [], familles = [], decisions = {}, couverture = [], memeReponse = false }) {
  const credits = (operations || []).filter((o) => o && o.sens === 'credit').sort((a, b) => String(a.date).localeCompare(String(b.date)));
  // première règle du compte qui répond ; elle ne classe l'entrée que si c'est une règle de crédit ou le virement interne
  const regleDe = (o) => regles.find((r) => r && r.re && (!r.comptes || r.comptes.includes(o.compte)) && r.sens !== 'debit' && re(r.re).test(o.libelle));
  const pourEntree = (r) => r.sens === 'credit' || String(r.compte) === '580000';
  const familleDe = (o) => familles.find((f) => f && f.re && re(f.re).test(o.libelle) && !(f.sauf && re(f.sauf).test(o.libelle)));
  const rangs = new Map();
  /** @type {any[]} */
  const lignes = credits.map((o) => {
    const k = cleBanque(o), rang = (rangs.get(k) || 0) + 1;
    rangs.set(k, rang);
    const base = { cle: cleEntree(o, rang), compte: o.compte, date: o.date, montant: o.montant, libelle: o.libelle, sens: 'credit' };
    if (decisions[base.cle]) {
      const lib = decisions[cleLibelle(base.cle)];
      if (lib != null && plat(lib) === plat(o.libelle)) return { ...base, statut: 'décidée', raison: decisions[base.cle] };
      if (lib == null) return { ...base, statut: 'question', libelleNonGarde: true, question: `Entrée de ${euros(o.montant)} le ${fr(o.date)} sur le compte ${o.compte} (« ${o.libelle} ») : la réponse « ${decisions[base.cle]} » n'a pas son libellé gardé, à redonner.` };
      return { ...base, statut: 'question', libelleChange: lib, question: `Entrée de ${euros(o.montant)} le ${fr(o.date)} sur le compte ${o.compte} (« ${o.libelle} ») : la réponse « ${decisions[base.cle]} » avait été donnée pour « ${lib} », le libellé ne correspond plus : c'est quoi ?` };
    }
    // D387 (location meublée seulement, option memeReponse ; les sociétés gardent G1 : chaque entrée tranchée une par une) : 2e, 3e… entrée identique du jour (vrais mouvements distincts du relevé, D361, gardés un par un) : la réponse donnée
    // pour la 1re, au libellé gardé identique, couvre chaque occurrence ; jamais une entrée au libellé différent
    const k1 = memeReponse && rang > 1 ? cleEntree(o, 1) : null, lib1 = k1 && decisions[k1] ? decisions[cleLibelle(k1)] : null;
    if (k1 && lib1 != null && plat(lib1) === plat(o.libelle)) return { ...base, statut: 'décidée', raison: `${decisions[k1]} (même réponse que la 1re entrée identique du jour, mouvement distinct n° ${rang} du relevé)` };
    const r = regleDe(o);
    if (r && pourEntree(r)) return { ...base, statut: 'classée', compteProbable: r.compte, lib: r.lib };
    const f = r ? null : familleDe(o);
    if (f) return { ...base, statut: 'classée', sorte: f.sorte, lib: f.lib };
    const connu = r ? ` (libellé connu seulement en débit : ${r.lib || r.compte})` : '';
    return { ...base, statut: 'question', question: `Entrée de ${euros(o.montant)} le ${fr(o.date)} sur le compte ${o.compte} (« ${o.libelle} »)${connu} : c'est quoi ?` };
  });
  // mois par compte : sans objet (couvert, aucune entrée), jugé (entrées toutes classées ou décidées), question
  const parCompte = new Map();
  for (const c of couverture || []) if (c && c.du && c.au) (parCompte.get(c.compte) || parCompte.set(c.compte, []).get(c.compte)).push(c);
  const mois = [];
  for (const [compte, rel] of parCompte) {
    const bornes = rel.map((r) => r.du).sort();
    const fins = rel.map((r) => r.au).sort();
    for (const m of moisEntre(lendemain(bornes[0]), fins[fins.length - 1])) {
      const [a, n] = m.split('-').map(Number);
      const fin = `${m}-${String(new Date(Date.UTC(a, n, 0)).getUTCDate()).padStart(2, '0')}`;
      if (!couvert(rel, `${m}-01`, fin)) { mois.push({ compte, mois: m, etat: 'non couvert' }); continue; }
      const ici = lignes.filter((l) => l.compte === compte && String(l.date).slice(0, 7) === m);
      const questions = ici.filter((l) => l.statut === 'question').length;
      mois.push({ compte, mois: m, entrees: ici.length, questions, etat: !ici.length ? 'sans objet' : questions ? 'question' : 'jugé' });
    }
  }
  const questions = lignes.filter((l) => l.statut === 'question');
  return {
    total: lignes.length,
    classees: lignes.filter((l) => l.statut === 'classée').length,
    decidees: lignes.filter((l) => l.statut === 'décidée').length,
    questions: questions.map(({ cle, compte, date, montant, libelle, question }) => ({ cle, compte, date, montant, libelle, question })),
    mois,
    lignes,
    bloquant: questions.length > 0
  };
}
