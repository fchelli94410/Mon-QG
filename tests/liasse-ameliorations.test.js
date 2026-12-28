// Lot liasse-chelsy-ameliorations-1 (28/12/2026), choix liasse-259-prefixes, liasse-125-loyer-piece, liasse-2033e-non-a-fournir :
// 2033-B 259 (préfixes 14, 687, 787), loyer hors 125 seulement avec la pièce lue, tableau 2033-E « non à fournir » sous le seuil
// (borne = chiffreAffaires › borne2033E, seuil = exige2033E, durée = conditionsPme). Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { casesEntite, REGLES_ENTITE } from '../compta/faits/liasse-entite.js';
import { conditionsPme } from '../compta/faits/pme.js';
import { nonAFournir } from '../compta/faits/non-a-fournir.js';
import { exige2033E } from '../api/_regime.js';
import { LIASSE_IS, FISCALITE } from '../api/_config.js';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';
import { SANS_REGLE } from '../compta/faits/cases-sans-regle.js';
import { VERSIONS } from '../compta/faits/pieces-entite.js';
import { REPRIS } from '../compta/preuves/reprise-n1.js';

const req = createRequire(import.meta.url);
const AN = 2029, AP = 'a-prouver', ENT = 'TESTE'; // inventé
const SEUIL = Math.round(FISCALITE.formulairesRSI.seuil2033E * 100); // centimes, lu dans la config
const SHA = 'a'.repeat(64); // inventé
const CFG = { comptes: { 'banque-x': '512000' }, comptes_a_prouver: {}, alternatives: {} };
const L = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit) => ({ compte, debit, credit, statut: 'prouve' });
function journal(/** @type {any[]} */ ecritures, /** @type {any} */ plus = {}) {
  /** @type {Record<string, any>} */ const balance = {};
  for (const e of ecritures) for (const l of e.lignes) { const x = balance[l.compte] || (balance[l.compte] = { debit: 0, credit: 0, solde: 0, statut: 'prouve' }); x.debit += l.debit; x.credit += l.credit; x.solde = x.debit - x.credit; }
  return { ecritures, balance, statuts: [], controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'banque-x', num: '512000', date: `${AN}-12-31`, egal: true }] }, ...plus };
}
const OUV = { source: `ouverture-${AN}`, origine: 'ouverture', date: `${AN}-01-01`, lignes: [L('512000', 100000, 0), L('101300', 0, 100000)] }; // inventé
const od = (/** @type {any[]} */ ...lignes) => ({ source: 'od-x', origine: 'od', date: `${AN}-06-01`, lignes });
const paye = (/** @type {string} */ n, v = 1000) => od(L(n, v, 0), L('512000', 0, v));
const recu = (/** @type {string} */ n, v = 500) => od(L('512000', v, 0), L(n, 0, v));
const piece = (/** @type {any} */ o = {}) => ({ capital: 100000, parts: 100, associes: [{ forme: 'physique', nom: 'Jean DUPONT', parts: 100 }], ...o }); // inventé
const JUR = { version_code: VERSIONS.jur, attestation: piece(), statuts: piece({ droits_egaux: 'oui', periode_civile: 'oui' }), a_prouver: [] };
/** plaquette : toutes les cases imprimées 0, sauf celles données (euros) */
const plaquette = (/** @type {Record<string, any>} */ o = {}) => ({ cases: Object.fromEntries(LIASSE_CASES.cases.map((c) => { const id = `${c.formulaire}|${c.case}`; return [id, id in o ? (o[id] === null ? { etat: 'absente' } : { etat: 'imprime', centimes: o[id] * 100 }) : { etat: 'imprime', centimes: 0 }]; })), a_prouver: [] });
const LOYER = { comptes: ['613200'], entree: 'loyer', piece_sha: SHA, bien_corporel: true, plus_de_six_mois: true, sous_location: false, debut: '2011-02-07', fin: null }; // inventé
const regles = (/** @type {any} */ loyer = LOYER, naf = REGLES_ENTITE.non_a_fournir) => ({ ...REGLES_ENTITE, loyers: { entites: loyer ? { [ENT]: [loyer] } : {} }, non_a_fournir: naf });
const PIECE = { sha: SHA, effet: `${AN - 4}-01-01` }; // inventé
const run = (/** @type {any} */ j, /** @type {any} */ o = {}) => casesEntite({ an: AN, cfg: { ...CFG, ...o.cfg }, journal: j, liasse: o.liasse === undefined ? plaquette(o.p) : o.liasse, regles: LIASSE_IS, jur: o.jur === undefined ? JUR : o.jur, entite: ENT, pieces: o.pieces === undefined ? [PIECE] : o.pieces, reglesEntite: o.regles || regles() });
const cs = (/** @type {any} */ j, /** @type {any} */ o = {}) => run(j, o).cases;
const B = (/** @type {string} */ k) => `2033-B|${k}`, E = (/** @type {string} */ k) => `2033-E|${k}`;
const IDS_E = LIASSE_CASES.cases.filter((x) => x.formulaire === '2033-E').map((x) => E(x.case));
const vu = (/** @type {any} */ x) => [x.statut, x.appli];

// ---------- 2033-B 259 ----------
test('am-259-0 : réglage de 259 = 14, 687, 787 (même entrée, aucune seconde règle)', () => {
  assert.deepEqual(SANS_REGLE.zero['2033-B|259'].p, ['14', '687', '787']);
  assert.equal(SANS_REGLE.zero['2033-B|259'].sauf, undefined);
});
test('am-259-1 : dotation 6811 seule, ou provision pour risques 1518 seule : 259 à 0 prouvé', () => {
  for (const e of [od(L('681100', 1000, 0), L('281800', 0, 1000)), od(L('681500', 1000, 0), L('151800', 0, 1000))]) { // inventé
    const c = cs(journal([OUV, e]))[B('259')];
    assert.deepEqual(vu(c), ['juste', 0], c.raison);
  }
});
test('am-259-2 : 687250, compte parent 140000 ou 680000, même soldé ou cité en alternative : 259 à prouver, compte nommé', () => {
  for (const n of ['687250', '140000', '680000', '787200']) { // inventé
    const formes = [cs(journal([OUV, od(L(n, 1000, 0), L(n, 0, 1000))])), cs(journal([OUV]), { cfg: { comptes_a_prouver: { 512000: 'doute' }, alternatives: { 512000: [n] } } })];
    for (const c of formes) { assert.deepEqual(vu(c[B('259')]), [AP, null], n); assert.match(c[B('259')].raison, new RegExp(n)); }
  }
});

// ---------- 2033-E 125 / 146 : loyer ----------
const JL = (/** @type {any[]} */ ...plus) => journal([OUV, paye('613200', 60000), paye('627000', 3000), ...plus]); // inventé
test('am-125-1 : pièce lue (empreinte de la config, effet avant le 30/06), bien corporel, plus de six mois, sans sous-location : loyer en 146, 125 sans lui, comparée', () => {
  const c = cs(JL(), { p: { [E('146')]: 600, [E('125')]: 30, [E('152')]: 630, [E('137')]: -630 }, regles: regles(LOYER, null) }); // inventé
  assert.doesNotMatch(String(c[E('146')].raison), /loyers 612 \/ 613/); assert.doesNotMatch(String(c[E('125')].raison), /loyers 612 \/ 613/);
  assert.equal(c[E('146')].appli, 600); assert.equal(c[E('125')].appli, 30);
  assert.deepEqual(vu(c[E('125')]), ['juste', 30], c[E('125')].raison);
});
test('am-125-2 : sans exception applicable (entité sans loyer en config) : 125 et 146 comme la recette', () => {
  const avec = cs(JL(), { regles: regles(null, null) }), sans = casesEntite({ an: AN, cfg: CFG, journal: JL(), liasse: plaquette(), regles: LIASSE_IS, jur: JUR, reglesEntite: regles(null, null) }).cases;
  for (const k of ['125', '146']) { assert.deepEqual(avec[E(k)], sans[E(k)]); assert.equal(avec[E(k)].statut, AP); assert.match(avec[E(k)].raison, /loyers 612 \/ 613/); }
  assert.equal(avec[E('146')].appli, null);
});
test('am-125-3 : pièce absente, empreinte différente, effet après le 30/06 ou jeu non lu : 125 et 146 à prouver, pièce nommée', () => {
  for (const pieces of [[], [{ sha: 'b'.repeat(64), effet: PIECE.effet }], [{ sha: SHA, effet: `${AN}-07-01` }], [{ sha: SHA, effet: null }], null]) {
    const c = cs(JL(), { pieces, regles: regles(LOYER, null) });
    for (const k of ['125', '146']) { assert.equal(c[E(k)].statut, AP, JSON.stringify(pieces)); assert.match(c[E(k)].raison, /pièce du loyer/); }
    assert.equal(c[E('146')].appli, null);
  }
});
test('am-125-4 : sans bien corporel, six mois au plus, sous-location, début après le 30/06, fin lue avant la clôture : 125 et 146 à prouver, jamais un zéro', () => {
  for (const x of [{ bien_corporel: false }, { plus_de_six_mois: false }, { sous_location: true }, { debut: `${AN}-07-01` }, { fin: `${AN}-11-30` }, { debut: undefined }, { comptes: [] }]) {
    const c = cs(JL(), { regles: regles({ ...LOYER, ...x }, null) });
    for (const k of ['125', '146']) assert.equal(c[E(k)].statut, AP, JSON.stringify(x));
    assert.equal(c[E('146')].appli, null);
  }
});
test('am-125-5 : second bail (613500 absent de la liste), crédit-bail 612, loyer non prouvé : 125 et 146 à prouver', () => {
  for (const j of [JL(paye('613500', 1000)), JL(paye('612000', 1000))]) { // inventé
    const c = cs(j, { regles: regles(LOYER, null) });
    for (const k of ['125', '146']) assert.equal(c[E(k)].statut, AP);
  }
  const j = JL(); j.balance['613200'].statut = AP;
  assert.equal(cs(j, { regles: regles(LOYER, null) })[E('146')].statut, AP);
});
test('am-125-6 : 125 calculée, montant de la plaquette différent : écart affiché, jamais juste', () => {
  const c = cs(JL(), { p: { [E('146')]: 600, [E('125')]: 31 }, regles: regles(LOYER, null) }); // inventé
  assert.equal(c[E('125')].statut, 'ecart'); assert.match(c[E('125')].raison, /appli 30 €, plaquette 31 €/);
});

// ---------- borne 2033-E : pme.js › chiffreAffaires › borne2033E ----------
const casesPme = (/** @type {any} */ o = {}) => ({ '2033-A|120': { statut: 'juste', appli: 1000 }, ...Object.fromEntries(['210', '214', '218', '230', '280'].map((k) => [B(k), { statut: 'juste', appli: 0 }])), ...o }); // inventé
const jPme = journal([OUV]);
const pme = (/** @type {any} */ o = {}) => conditionsPme({ an: o.an || 2025, cases: casesPme(o.cases), centimes: { 210: 0, 214: 0, 218: 0, 230: 0, 280: 0, ...o.c }, jur: JUR, journal: jPme });
test('am-borne-1 : borne2033E = 210 + 214 + 218 + 230 + 280 en centimes, jamais une case seule ; statut et raison du taux réduit inchangés', () => {
  const r = pme({ c: { 210: 100, 214: 20, 218: 3, 230: 4000, 280: 50000 } }); // inventé
  assert.deepEqual(r.conditions.ca.borne2033E, { centimes: 54123, raison: null });
  for (const c of [{}, { 218: 1 }, { 230: 7 }, { 280: 9 }]) { // inventé
    const avec = pme({ c }).conditions.ca, sans = conditionsPme({ an: 2025, cases: casesPme(), centimes: { 210: 0, 214: 0, 218: 0, 230: 0, ...c }, jur: JUR, journal: jPme }).conditions.ca;
    assert.deepEqual([avec.statut, avec.raison, avec.source], [sans.statut, sans.raison, sans.source]);
  }
});
test('am-borne-2 : une case de la borne pas juste, sans centimes ou négative : borne sans montant, case nommée ; raison propre au taux réduit sans effet', () => {
  for (const k of ['210', '214', '218', '230', '280']) {
    for (const st of [AP, REPRIS, 'ecart', 'illisible']) { const b = pme({ cases: { [B(k)]: { statut: st, appli: 0 } } }).conditions.ca.borne2033E; assert.equal(b.centimes, null); assert.match(String(b.raison), new RegExp(`2033-B ${k}`)); }
    assert.equal(pme({ c: { [k]: undefined } }).conditions.ca.borne2033E.centimes, null);
    assert.equal(pme({ c: { [k]: -1 } }).conditions.ca.borne2033E.centimes, null);
  }
  // année non vérifiée et ventes au-dessus du seuil IS : le taux réduit change, la borne reste lue
  const r = pme({ an: 2019, c: { 218: 10 } }); assert.equal(r.conditions.ca.statut, AP); assert.deepEqual(r.conditions.ca.borne2033E, { centimes: 10, raison: null });
});
test('am-borne-3 : seuil exactement atteint : non exigé ; un centime de plus : exigé ; seuil absent : erreur, jamais « non exigé »', () => {
  assert.equal(exige2033E(SEUIL / 100, 12), false); assert.equal(exige2033E((SEUIL + 1) / 100, 12), true);
  const s = FISCALITE.formulairesRSI.seuil2033E;
  try { delete FISCALITE.formulairesRSI.seuil2033E; assert.throws(() => exige2033E(1, 12), /seuil/); } finally { FISCALITE.formulairesRSI.seuil2033E = s; }
});

// ---------- 2033-E non à fournir ----------
const JN = (/** @type {any[]} */ ...plus) => journal([OUV, recu('768000', 500), paye('627000', 3000), ...plus]); // inventé : petits intérêts, frais de banque
const PN = { [B('280')]: 5 }; // inventé
test('am-naf-1 : sans vente, douze mois, à-nouveaux, intérêts 768, cases de la borne justes : tableau « non à fournir » (aucune valeur, jamais 0), 125 calculée et comparée, jamais due', () => {
  const r = casesEntite({ an: AN, cfg: CFG, journal: JN(), liasse: plaquette(PN), regles: LIASSE_IS, jur: JUR, entite: ENT, pieces: [], reglesEntite: regles(null) });
  assert.equal(r.non_a_fournir.applique, true, r.non_a_fournir.raison); assert.equal(r.non_a_fournir.borne, 500);
  for (const id of IDS_E) {
    const x = r.cases[id];
    assert.equal(x.non_a_fournir, true, id);
    if (id === E('125')) { assert.equal(x.appli, 30); assert.match(x.raison, /non due/); continue; } // inventé
    assert.deepEqual([x.statut, x.appli], ['juste', null], id); assert.match(x.raison, /non à fournir/);
  }
  assert.ok(r.cases[B('280')].statut === 'juste' && !r.cases[B('280')].non_a_fournir);
});
test('am-naf-2 : borne au seuil : non à fournir ; au seuil plus un centime : règle inactive (exige2033E vrai), cases inchangées', () => {
  const j = (/** @type {number} */ v) => JN(recu('768100', v - 500));
  const p = (/** @type {number} */ v) => plaquette({ [B('280')]: Math.round(v / 100) });
  assert.equal(run(j(SEUIL), { liasse: p(SEUIL), pieces: [] }).non_a_fournir.applique, true);
  const r = run(j(SEUIL + 1), { liasse: p(SEUIL + 1), pieces: [] }), sans = run(j(SEUIL + 1), { liasse: p(SEUIL + 1), pieces: [], regles: regles(LOYER, null) });
  assert.equal(r.non_a_fournir.applique, false); assert.equal(r.non_a_fournir.inactive, true); assert.match(r.non_a_fournir.raison, /au-dessus du seuil/);
  for (const id of IDS_E) assert.deepEqual(r.cases[id], sans.cases[id], id);
});
test('am-naf-3 : holding avec un gros produit financier 76 (case 280) au-dessus du seuil : inactive, raison écrite ; ventes 706 au-dessus : inactive, taux réduit inchangé', () => {
  for (const [n, k] of [['761000', '280'], ['706000', '218']]) { // inventé
    const v = SEUIL + 100;
    const r = run(JN(recu(n, v)), { p: { ...PN, [B(k)]: v / 100 + (k === '280' ? 5 : 0) }, pieces: [] });
    const sans = run(JN(recu(n, v)), { p: { ...PN, [B(k)]: v / 100 + (k === '280' ? 5 : 0) }, pieces: [], regles: regles(LOYER, null) });
    assert.equal(r.non_a_fournir.inactive, true, r.non_a_fournir.raison);
    for (const id of IDS_E) assert.deepEqual(r.cases[id], sans.cases[id], id);
    assert.deepEqual(r.impot.pme.conditions.ca, sans.impot.pme.conditions.ca);
  }
});
const refuse = (/** @type {any} */ r, /** @type {RegExp} */ re) => {
  assert.equal(r.non_a_fournir.applique, false); assert.notEqual(r.non_a_fournir.inactive, true); assert.match(r.non_a_fournir.raison, re);
  for (const id of IDS_E) assert.notEqual(r.cases[id].non_a_fournir, true, id);
};
test('am-naf-4 : case de la borne pas juste ou sans montant : règle refusée, case nommée', () => {
  refuse(run(JN(), { p: { [B('280')]: 6 }, pieces: [] }), /2033-B 280/); // inventé : écart sur 280
  const j = JN(); j.balance['768000'].statut = AP;
  refuse(run(j, { p: PN, pieces: [] }), /2033-B 280/);
});
test('am-naf-5 : compte 775 de l\'ancien PCG ou 77 de cession au journal : règle refusée, compte nommé', () => {
  for (const n of ['775000', '771800', '787000']) refuse(run(JN(recu(n, 100)), { p: PN, pieces: [] }), new RegExp(n)); // inventé
  refuse(run(JN(), { p: PN, pieces: [], cfg: { comptes_a_prouver: { 512000: 'doute' }, alternatives: { 512000: ['775000'] } } }), /775000/);
});
test('am-naf-6 : premier exercice ou durée non lue (conditionsPme › duree null) : règle refusée, prorata non utilisé', () => {
  refuse(run(journal([recu('768000', 500)]), { p: PN, pieces: [] }), /durée/);
  refuse(run(JN(), { p: PN, pieces: [], jur: null }), /durée/);
  refuse(run(JN(), { p: PN, pieces: [], jur: { ...JUR, statuts: { ...JUR.statuts, periode_civile: 'non' } } }), /durée/);
});
test('am-naf-7 : commission 6222 débitée, crédit d\'un 411 sans contrepartie de banque ni de charge : règle refusée, raison écrite', () => {
  refuse(run(JN(paye('622200', 100)), { p: PN, pieces: [] }), /commission/); // inventé
  refuse(run(JN(od(L('401000', 100, 0), L('411000', 0, 100))), { p: PN, pieces: [] }), /sans contrepartie : compte 411000/); // inventé
  refuse(run(JN(od(L('467000', 100, 0), L('411000', 0, 100))), { p: PN, pieces: [] }), /sans contrepartie/); // inventé
});
test('am-naf-8 : plaquette qui imprime un chiffre d\'affaires au-dessus de la borne ou un montant dans le cadre CVAE : règle refusée, cases inchangées', () => {
  refuse(run(JN(), { p: { ...PN, [B('218')]: 10 }, pieces: [] }), /2033-B 218 non juste/); // inventé : 218 en écart, jamais juste
  // 218 juste à l'euro, mais imprimée au-dessus de la borne en centimes (arrondi) : comparaison seule, règle refusée
  const pme = { conditions: { ca: { borne2033E: { centimes: 40, raison: null } } }, duree: { mois: 12 } }; // inventé
  const r = nonAFournir({ cfg: CFG, journal: JN(), liasse: plaquette({ [B('218')]: 1 }), global: [], pme, regle: REGLES_ENTITE.non_a_fournir, connus: [], classes7: {} });
  assert.equal(r && r.applique, false); assert.match(String(r && r.raison), /chiffre d'affaires imprimé au-dessus de la borne/);
  refuse(run(JN(), { p: { ...PN, [E('022')]: 3 }, pieces: [] }), /plaquette/); // inventé
});
test('am-naf-9 : plaquette ou journal absents, cause générale de l\'entité : aucune des trois règles ne donne un zéro ni « non à fournir »', () => {
  refuse(run(JN(), { liasse: null, pieces: [] }), /plaquette/);
  const r = run(null, { pieces: [PIECE] });
  assert.equal(r.non_a_fournir.applique, false);
  const g = run(JN(paye('613200', 60000), paye('681100', 10)), { p: PN, pieces: [PIECE], cfg: { comptes: { 'banque-x': '512000', 'banque-y': '512100' } } }); // inventé : banque reprise sans solde
  assert.ok(g.causes_globales.length);
  assert.equal(g.non_a_fournir.applique, false);
  for (const id of [B('259'), E('125'), E('146'), ...IDS_E]) assert.equal(g.cases[id].statut, AP, id);
});
test('am-naf-10 : compte 7 à prouver en réglage, statut non prouvé d\'un compte 6 ou 7 : règle refusée', () => {
  // la case de la borne n'est alors jamais juste (refus par la borne) ; le refus propre au réglage est vu seul
  refuse(run(JN(), { p: PN, pieces: [], cfg: { comptes_a_prouver: { 706000: 'doute' }, alternatives: { 706000: ['467000'] } } }), /2033-B 218 non juste/);
  const pme = { conditions: { ca: { borne2033E: { centimes: 500, raison: null } } }, duree: { mois: 12 } }; // inventé
  for (const cfg of [{ ...CFG, comptes_a_prouver: { 706000: 'doute' } }, { ...CFG, comptes_a_prouver: { 467000: 'doute' }, alternatives: { 467000: ['758000'] } }]) { // inventé
    const r = nonAFournir({ cfg, journal: JN(), liasse: plaquette(PN), global: [], pme, regle: REGLES_ENTITE.non_a_fournir, connus: [], classes7: {} });
    assert.equal(r && r.applique, false); assert.match(String(r && r.raison), /classement incertain/);
  }
  const j = JN(); j.statuts = [{ quoi: 'frais', statut: AP, raison: 'pièce', comptes: ['627000'] }];
  refuse(run(j, { p: PN, pieces: [] }), /627000|statut/);
});

test('am-naf-11 : entité à liasse_repris sous le seuil : cases du 2033-E non dues sans montant repris du cabinet, hors du compteur repris_depose', () => {
  const avec = run(JN(), { p: PN, pieces: [], regles: regles(null), cfg: { liasse_repris: true } });
  assert.equal(avec.non_a_fournir.applique, true, avec.non_a_fournir.raison);
  for (const id of IDS_E) {
    const x = avec.cases[id];
    assert.equal(x.repris_depose.euros, null, id); assert.match(x.repris_depose.repris_raison, /non due/, id);
    if (id !== E('125')) assert.deepEqual([x.statut, x.appli], ['juste', null], id);
  }
  const repris = Object.values(avec.cases).filter((/** @type {any} */ x) => x.repris_depose && x.repris_depose.euros !== null).length;
  assert.equal(avec.compteur.repris_depose, repris);
  // règle inactive (au-dessus du seuil) : reprise du cabinet inchangée sur le 2033-E
  const v = SEUIL + 100, haut = run(JN(recu('706000', v)), { p: { ...PN, [B('218')]: v / 100 }, pieces: [], regles: regles(null), cfg: { liasse_repris: true } }); // inventé
  assert.equal(haut.non_a_fournir.inactive, true);
  assert.equal(haut.cases[E('108')].repris_depose.euros, 0);
});
test('am-naf-12 : case 125 non due en écart ou à prouver : jamais bloquante à l\'étape 38', () => {
  for (const j of [JN(), JN(paye('612000', 1000)), JN(paye('613500', 1000))]) { // inventé
    const r = run(j, { p: PN, pieces: [], regles: regles(null) });
    assert.equal(r.non_a_fournir.applique, true, r.non_a_fournir.raison);
    assert.notEqual(r.cases[E('125')].statut, 'juste');
    const e = r.compteur.etape38;
    for (const id of IDS_E) assert.ok(!e.bloquantes_ids.includes(id), id);
    assert.equal(e.justes + e.en_attente + e.bloquantes, e.total);
    // règle refusée : 125 reste bloquante comme la recette
    const k = run(j, { p: { [B('280')]: 6 }, pieces: [], regles: regles(null) });
    assert.equal(k.non_a_fournir.applique, false); assert.ok(k.compteur.etape38.bloquantes_ids.includes(E('125')));
  }
});

// ---------- une seule source ----------
test('am-src : aucun autre total des comptes 70 / 76 ni autre comparaison au seuil 2033-E dans le code du lot ; liasse_is.json et 184 inchangés', () => {
  const t = fs.readFileSync(new URL('../compta/faits/non-a-fournir.js', import.meta.url), 'utf8');
  assert.doesNotMatch(t, /seuil2033E|formulairesRSI/); assert.doesNotMatch(t, /startsWith\(['"]7[06]?['"]\)|['"]76['"]|['"]70['"]/);
  assert.match(t, /exige2033E\(/);
  const dep = req('../config/liasse-dependances.json');
  assert.equal(JSON.stringify(dep).includes('2033-A|184'), false);
});

// ---------- 2033-C cadre III et 2033-A 184 : inchangés (règle remboursement en attente) ----------
const C3 = LIASSE_CASES.cases.filter((x) => x.formulaire === '2033-C' && +x.case >= 578 && +x.case <= 599).map((x) => `2033-C|${x.case}`);
test('am-c3-1 : compte courant avec alternative 267, remboursé en partie par la banque : cadre III 578-599 et 184 à prouver, comme la recette', () => {
  const c = cs(journal([OUV, od(L('512000', 3000, 0), L('455001', 0, 3000))]), { cfg: { comptes_a_prouver: { 455001: 'doute' }, alternatives: { 455001: ['267000'] } } }); // inventé
  assert.equal(C3.length, 17);
  for (const id of C3) assert.equal(c[id].statut, AP, id);
  assert.match(c[C3[0]].raison, /455001 crédité dans l'année, classement possible en 267000 .* remboursement = sortie d'actif possible/);
  assert.equal(c['2033-A|184'].statut, AP);
});
test('am-c3-2 : aucun crédit de classe 2 ni compte de cession : cadre III à 0 prouvé, 184 à 0', () => {
  const c = cs(journal([OUV, paye('627000', 3000)])); // inventé
  for (const id of [...C3, '2033-A|184']) assert.deepEqual(vu(c[id]), ['juste', 0], id);
});

// ---------- robot : pièces du loyer lues dans la base ----------
test('am-api-1 : pièce du loyer lue dans le jeu des documents de l\'exercice (complet, sans « à prouver ») : 146 classée ; jeu absent ou incomplet : à prouver ; pièces rangées à nouveau : jeu périmé', async () => {
  const { creerFaits, stockageMemoire, cleJeu, cleFin } = await import('../api/_faits.js');
  const { rangerLiasseEntite, chercherLiasseEntite } = await import('../api/_compta_liasse_entite.js');
  const Y = 2025, ent = Object.keys(REGLES_ENTITE.loyers.entites)[0], x = REGLES_ENTITE.loyers.entites[ent][0], e = ent.toLowerCase();
  const jl = journal([{ ...OUV, date: `${Y}-01-01` }, paye(x.comptes[0], 60000)]); // inventé
  jl.controles.soldes_banque[0].date = `${Y}-12-31`;
  const docs = (/** @type {any} */ o = {}) => ({ complet: true, docs: [{ doc: `doc:${x.piece_sha}:v1`, a_prouver: [], annee: String(Y), effet: `${Y - 4}-01-01`, ...o }] }); // inventé
  const base = async (/** @type {any} */ d) => {
    const faits = creerFaits(stockageMemoire()); /** @type {[string, any][]} */ const p = [];
    const jeu = (/** @type {string} */ mot, /** @type {any} */ c, t = '2026-01-02T00:00:00Z') => { const k = cleJeu(mot, Y, c); p.push([k, c], [cleFin(mot, Y, new Date(t)), { jeu: k }]); };
    jeu(`journal-${e}`, jl); jeu(`liasse-${e}`, { docs: [`doc:${'c'.repeat(64)}:v`], ...plaquette() });
    if (d) jeu(`documents-${e}-${x.entree}`, d);
    await faits.ajouter(p); return faits;
  };
  const cas = async (/** @type {any} */ d) => { const f = await base(d); await rangerLiasseEntite(Y, ent, { faits: f, cfg: CFG, maintenant: new Date('2026-01-03T00:00:00Z') }); return { f, v: (await f.jeuActif(`liasse-appli-${e}`, Y)).valeur }; };
  const ok = await cas(docs());
  assert.doesNotMatch(String(ok.v.cases[E('146')].raison), /loyers 612 \/ 613|pièce du loyer/); assert.equal(ok.v.sources.pieces_loyer.length, 1);
  for (const d of [null, { ...docs(), complet: false }, docs({ a_prouver: ['signature non vue'] }), docs({ annee: String(Y - 1) })]) {
    const { v } = await cas(d);
    assert.equal(v.cases[E('146')].statut, AP); assert.match(v.cases[E('146')].raison, /pièce du loyer/);
  }
  const { f } = ok;
  const k = cleJeu(`documents-${e}-${x.entree}`, Y, docs({ effet: `${Y - 3}-01-01` }));
  await f.ajouter([[k, docs({ effet: `${Y - 3}-01-01` })], [cleFin(`documents-${e}-${x.entree}`, Y, new Date('2026-01-05T00:00:00Z')), { jeu: k }]]);
  const r = await chercherLiasseEntite(Y, ent, {}, '', f, CFG);
  assert.equal(r.enPlus.a_jour, false); assert.ok(r.enPlus.raisons_perime.some((/** @type {string} */ m) => /pièces du loyer/.test(m)));
});
