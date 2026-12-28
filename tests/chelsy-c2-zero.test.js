// Lot chelsy-c2-zero (fiche docs/lancements/LOT-chelsy-c2-zero.json, 28/12/2026) : cases de la liasse prouvées à 0 par le journal complet
// (préfixes absents, plaquette = comparaison, case vide jamais « 0 lu »), cadre III de la 2033-C (remboursement d'un prêt ou d'une
// créance par la banque ≠ cession), 2033-E « non à fournir » sous le seuil (borne haute du chiffre d'affaires, six corrections),
// loyer classé par la convention lue. Données inventées (aucun nom ni montant réel).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { casesEntite, VERSION_LIASSE_ENTITE, verifierReglesLot } from '../compta/faits/liasse-entite.js';
import { LIASSE_IS } from '../api/_config.js';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';

const AN = 2029;
const CFG = { comptes: { 'banque-x': '512000' }, comptes_a_prouver: {}, alternatives: {} };
const L = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit, statut = 'prouve') => ({ compte, debit, credit, statut });
function journal(/** @type {any[]} */ ecritures, /** @type {any} */ o = {}) {
  /** @type {Record<string, any>} */ const balance = {};
  for (const e of ecritures) for (const l of e.lignes) { const x = balance[l.compte] || (balance[l.compte] = { debit: 0, credit: 0, solde: 0, statut: 'prouve' }); x.debit += l.debit; x.credit += l.credit; x.solde = x.debit - x.credit; if (l.statut !== 'prouve') x.statut = 'a-prouver'; }
  return { ecritures, balance, statuts: o.statuts || [], controles: { ok: o.ko ? false : true, a_prouver: [], soldes_banque: [{ compte: 'banque-x', num: '512000', date: `${AN}-12-31`, egal: true }] } };
}
const OUV = { date: `${AN}-01-01`, source: `ouverture-${AN}`, origine: 'ouverture', lignes: [L('512000', 30000, 0), L('101300', 0, 30000)] };
const OD = (/** @type {any[]} */ lignes, lib = 'opération inventée') => ({ date: `${AN}-06-30`, source: 'od-x', origine: 'od', lib, lignes });
/** plaquette inventée : toutes les cases imprimées à 0, sauf celles données ; « vide » = cases vides-ancres @param {Record<string, number>} [m] @param {string[]} [vides] */
function plaquette(m = {}, vides = []) {
  /** @type {Record<string, any>} */ const cases = {};
  for (const c of LIASSE_CASES.cases) { const id = `${c.formulaire}|${c.case}`; cases[id] = vides.includes(id) ? { etat: 'vide-ancre', centimes: null } : { etat: 'imprime', centimes: m[id] || 0 }; }
  return { cases, a_prouver: [] };
}
const ESSAI = 'ENTITE-ESSAI'; // inventé
const regles = (/** @type {any} */ naf = {}, /** @type {any} */ loyers = undefined) => ({ ...LIASSE_IS, valeur_ajoutee: { ...LIASSE_IS.valeur_ajoutee, non_a_fournir: { ...LIASSE_IS.valeur_ajoutee.non_a_fournir, entites: { [ESSAI]: true }, ...naf }, ...(loyers ? { loyers } : {}) } });
const run = (/** @type {any} */ j, /** @type {any} */ o = {}) => casesEntite({ an: AN, cfg: o.cfg || CFG, journal: j, liasse: o.p === undefined ? plaquette() : o.p, regles: o.regles || LIASSE_IS, entite: o.entite, pieces: o.pieces }).cases;
const banque = (/** @type {string} */ n, /** @type {number} */ d, /** @type {number} */ c, lib = 'opération inventée') => OD(d ? [L(n, d, 0), L('512000', 0, d)] : [L('512000', c, 0), L(n, 0, c)], lib);
const st = (/** @type {any} */ c, /** @type {string[]} */ ids, /** @type {string} */ s, /** @type {string} */ m) => { for (const id of ids) assert.equal(c[id].statut, s, `${m} ${id} : ${c[id].raison}`); };
const CIII = LIASSE_CASES.cases.filter((c) => c.formulaire === '2033-C' && c.cadre.startsWith('III - ')).map((c) => `${c.formulaire}|${c.case}`);
const EFF = ['2033-E|376', '2033-E|657', '2033-E|651', '2033-E|861'];
const NAF = ['020', '022', '023', '024', '026', '160', '186', '117', '128', '133', '146'].map((k) => `2033-E|${k}`);
// règle refusée : 128 reste juste par le journal (aucun compte 72, zéro prouvé), les autres cases gardent leur statut
const NAFR = NAF.filter((id) => id !== '2033-E|128');

test('Z-VERSION : liasse-entite-30', () => assert.equal(VERSION_LIASSE_ENTITE, 'liasse-entite-30'));

test('Z-259 : aucun compte 14, 687 ni 787 au journal complet : 2033-B 259 juste à 0 ; plaquette 0 = concordance ; un seul compte = à prouver', () => {
  const c = run(journal([OUV, banque('622600', 1000, 0)]));
  assert.equal(c['2033-B|259'].statut, 'juste'); assert.equal(c['2033-B|259'].appli, 0);
  for (const n of ['145000', '687250', '787250']) st(run(journal([OUV, banque(n, 1000, 0)])), ['2033-B|259'], 'a-prouver', n);
});

test('Z-PIEGE-ALT : compte de la case seulement dans les alternatives de config ou dans un statut à prouver : pas zéro prouvé', () => {
  st(run(journal([OUV]), { cfg: { ...CFG, comptes_a_prouver: { '627000': 'nature' }, alternatives: { '627000': ['687250'] } } }), ['2033-B|259'], 'a-prouver', 'alternative');
  st(run(journal([OUV], { statuts: [{ quoi: 'x', statut: 'a-prouver', raison: 'r', comptes: ['445660'] }] })), ['2033-D|374', '2033-D|378'], 'a-prouver', 'statut');
});

test('Z-VIDE : case vide de la plaquette : jamais « 0 lu » ; juste par le journal, raison « plaquette : case vide, non comparée »', () => {
  const ids = ['2033-B|259', '2033-D|374', ...EFF];
  const c = run(journal([OUV]), { p: plaquette({}, ids) });
  for (const id of ids) { assert.equal(c[id].statut, 'juste', id); assert.equal(c[id].raison, 'plaquette : case vide, non comparée', id); assert.equal(c[id].imprime, null, id); assert.equal(c[id].appli, 0, id); }
});

test('Z-EFF : effectifs : aucun compte 64, 621, 631, 633, 641, 645, 647, 648, 42, 43 : juste ; un seul de ces comptes = à prouver', () => {
  st(run(journal([OUV, banque('613200', 1000, 0)])), EFF, 'juste', 'loyer');
  for (const n of ['621000', '631000', '633000', '644000', '641000', '421000', '431000']) st(run(journal([OUV, banque(n, 1000, 0)])), EFF, 'a-prouver', n);
});

test('Z-260 : 658, 618 ou 628 au journal, ou ligne 61 / 62 dont le libellé est un appel de cotisation : à prouver ; aucune ligne : juste', () => {
  st(run(journal([OUV, banque('706000', 0, 1000)])), ['2033-B|260'], 'juste', 'aucune ligne 61 / 62 / 658');
  for (const n of ['658000', '618000', '628100']) st(run(journal([OUV, banque(n, 1000, 0)])), ['2033-B|260'], 'a-prouver', n);
  st(run(journal([OUV, banque('622600', 1000, 0, 'APPEL DE COTISATION ANNUELLE')])), ['2033-B|260'], 'a-prouver', 'cotisation');
});

test('Z-399 : 607, 70 ou 108 au journal complet (société à l\'IS) : à prouver, jamais sans objet ; sinon juste', () => {
  st(run(journal([OUV])), ['2033-D|399'], 'juste', 'vide');
  for (const n of ['607000', '706000', '108000', '310000']) { const c = run(journal([OUV, banque(n, n.startsWith('70') ? 0 : 1000, 1000)])); st(c, ['2033-D|399'], 'a-prouver', n); }
});

test('Z-780 : un 408 ou un 4686 au journal, aucune provision : à prouver ; aucun compte : juste', () => {
  st(run(journal([OUV])), ['2033-D|780'], 'juste', 'vide');
  for (const n of ['408000', '468600', '681100', '151000']) st(run(journal([OUV, OD([L('622600', 1000, 0), L(n, 0, 1000)])])), ['2033-D|780'], 'a-prouver', n);
});

test('Z-TVA : un sous-compte 4455 ou 44583 seul : 374 et 378 à prouver ; aucun 445 : justes', () => {
  st(run(journal([OUV])), ['2033-D|374', '2033-D|378'], 'juste', 'vide');
  for (const n of ['445500', '445830']) st(run(journal([OUV, banque(n, 1000, 0)])), ['2033-D|374', '2033-D|378'], 'a-prouver', n);
});

test('Z-131 : compte 1064 ou 14 : à prouver ; seules les réserves 1061, 1063, 1068 laissent le zéro', () => {
  for (const n of ['106100', '106800', '106300']) st(run(journal([{ ...OUV, lignes: [...OUV.lignes, L('512000', 100, 0), L(n, 0, 100)] }])), ['2033-A|131'], 'juste', n);
  for (const n of ['106400', '106200', '145000']) st(run(journal([{ ...OUV, lignes: [...OUV.lignes, L('512000', 100, 0), L(n, 0, 100)] }])), ['2033-A|131'], 'a-prouver', n);
});

test('Z-397 : capital à l\'ouverture seule : juste ; mouvement de l\'année sur 101, 104 ou 4561 : à prouver ; écritures absentes : à prouver', () => {
  st(run(journal([OUV])), ['2033-D|397'], 'juste', 'ouverture');
  for (const n of ['101300', '104000', '456100']) st(run(journal([OUV, banque(n, 0, 1000)])), ['2033-D|397'], 'a-prouver', n);
  const j = journal([OUV]); delete j.ecritures;
  st(run(j), ['2033-D|397'], 'a-prouver', 'sans écritures');
});

test('Z-398 : produits 74, 755 ou 757 : à prouver ; seuls des produits financiers 76 : juste', () => {
  st(run(journal([OUV, banque('768000', 0, 1000)])), ['2033-D|398'], 'juste', '76');
  for (const n of ['740000', '755000', '757000', '771300']) st(run(journal([OUV, banque(n, 0, 1000)])), ['2033-D|398'], 'a-prouver', n);
});

const ALT = { ...CFG, comptes_a_prouver: { '455001': 'nature' }, alternatives: { '455001': ['267000'] } };
test('Z-C3-1 : compte courant à alternative 267 crédité contre la banque seule, aucun préfixe du cadre III : 17 cases justes à 0 ; 184 juste (dépend de 584)', () => {
  const c = run(journal([OUV, OD([L('455001', 5000, 0), L('512000', 0, 5000)]), banque('455001', 0, 3000)]), { cfg: ALT });
  assert.equal(CIII.length, 17);
  st(c, CIII, 'juste', 'remboursement');
  for (const id of CIII) assert.equal(c[id].appli, 0, id);
  st(c, ['2033-A|184'], 'juste', '184');
});

test('Z-C3-2 : crédit d\'un prêt dont la contrepartie est 462, 757, 7671 ou une OD ; crédit d\'un titre ou d\'une immobilisation contre la banque ; remboursement au-delà du solde : à prouver, contrepartie nommée', () => {
  for (const n of ['462000', '757000', '767100', '467000']) {
    const c = run(journal([OUV, OD([L('274000', 5000, 0), L('512000', 0, 5000)]), OD([L(n, 3000, 0), L('274000', 0, 3000)])]));
    st(c, [...CIII, '2033-A|184'], 'a-prouver', n);
    assert.match(c['2033-C|584'].raison, new RegExp(n), n);
  }
  for (const n of ['261000', '271000', '211000']) st(run(journal([OUV, OD([L(n, 5000, 0), L('512000', 0, 5000)]), banque(n, 0, 5000)])), CIII, 'a-prouver', n);
  st(run(journal([OUV, OD([L('274000', 5000, 0), L('512000', 0, 5000)]), banque('274000', 0, 6000)])), CIII, 'a-prouver', 'au-delà du solde');
});

test('Z-FCI : crédits de 28 contre 681 et immobilisation 21 cédée contre la banque : cadre III à prouver, aucun zéro à tort', () => {
  const c = run(journal([OUV, OD([L('681100', 1000, 0), L('281800', 0, 1000)]), banque('218000', 0, 2000)]), { entite: 'FCI' });
  st(c, CIII, 'a-prouver', 'cession');
  st(c, ['2033-D|780'], 'a-prouver', '68');
  for (const id of NAF) assert.doesNotMatch(String(c[id].raison), /non à fournir/, id);
});

test('Z-195-197-RBS : 195, 197 et 690 à 693 inchangées (règles en attente) ; 172 et 2033-B 306 attendent l\'IS', () => {
  const c = run(journal([OUV]));
  st(c, ['2033-A|195', '2033-A|197', '2033-D|690', '2033-D|691', '2033-D|692', '2033-D|693', '2033-A|172', '2033-B|306'], 'a-prouver', 'inchangé');
  for (const id of ['2033-A|195', '2033-A|197']) assert.match(c[id].raison, /aucune règle de compte/);
  for (const id of ['2033-D|690', '2033-D|693']) assert.match(c[id].raison, /lot suivant/);
  for (const id of ['2033-A|172', '2033-B|306']) assert.match(c[id].raison, /écriture d'IS/);
});

// journal d'une petite société inventée : loyer, honoraires, notaire au 467 (débité par la banque, crédité contre des charges)
const PETIT = () => [OUV, banque('613200', 6000, 0), banque('622600', 2000, 0, 'honoraires inventés'), banque('706000', 0, 10000),
  OD([L('622700', 300, 0), L('635800', 200, 0), L('678000', 100, 0), L('467000', 0, 600)]), banque('467000', 600, 0)];
test('Z-NAF-1 : borne sous le seuil, honoraires 622600, compte 467 du notaire : 11 cases « non à fournir » (appli null, jamais 0)', () => {
  const c = run(journal(PETIT()), { regles: regles(), entite: ESSAI });
  for (const id of NAF) { assert.equal(c[id].statut, 'juste', `${id} ${c[id].raison}`); assert.equal(c[id].appli, null, id); assert.match(c[id].raison, /^non à fournir/, id); }
});

test('Z-NAF-SEUIL : borne au-dessus du seuil : cases à prouver inchangées, raison écrite', () => {
  const c = run(journal([...PETIT(), banque('706000', 0, 20000000)]), { regles: regles(), entite: ESSAI });
  for (const id of NAFR) { assert.notEqual(c[id].statut, 'juste', id); assert.match(c[id].raison, /non à fournir refusé/, id); }
});

test('Z-NAF-2 : crédit sans contrepartie (411 encaissé non couvert, 467 contre 455) : règle refusée, cases inchangées', () => {
  for (const e of [banque('411000', 0, 1000), OD([L('455000', 1000, 0), L('467000', 0, 1000)])]) {
    const c = run(journal([...PETIT(), e]), { regles: regles(), entite: ESSAI });
    for (const id of NAFR) { assert.notEqual(c[id].statut, 'juste', id); assert.match(c[id].raison, /crédit sans contrepartie/, id); }
  }
  const couvert = run(journal([...PETIT(), banque('411000', 0, 1000), banque('411000', 1000, 0)]), { regles: regles(), entite: ESSAI });
  st(couvert, NAF, 'juste', 'couvert');
});

test('Z-NAF-3 : statut non prouvé sur un compte 755 sans borne lue : refusée ; borne haute lue sur la pièce : ajoutée, appliquée sous le seuil', () => {
  const s = { quoi: 'quote-part inventée', statut: 'a-prouver', raison: 'PV non lu', comptes: ['755000'] };
  const c = run(journal(PETIT(), { statuts: [s] }), { regles: regles(), entite: ESSAI });
  for (const id of NAFR) { assert.notEqual(c[id].statut, 'juste', id); assert.match(c[id].raison, /sans borne lue/, id); }
  st(run(journal(PETIT(), { statuts: [{ ...s, borne_haute: 5000 }] }), { regles: regles(), entite: ESSAI }), NAF, 'juste', 'borne lue');
  const haut = run(journal(PETIT(), { statuts: [{ ...s, borne_haute: 20000000 }] }), { regles: regles(), entite: ESSAI });
  for (const id of NAFR) assert.notEqual(haut[id].statut, 'juste', id);
});

test('Z-NAF-4 : débit d\'un compte 6222 (commission sur vente) : règle refusée', () => {
  const c = run(journal([...PETIT(), banque('622200', 500, 0)]), { regles: regles(), entite: ESSAI });
  for (const id of NAFR) { assert.notEqual(c[id].statut, 'juste', id); assert.match(c[id].raison, /6222/, id); }
});

test('Z-NAF-5 : plaquette qui imprime un montant en 022 ou un chiffre d\'affaires au-dessus de la borne : rien ne change, « plaquette contredit la borne »', () => {
  for (const p of [plaquette({ '2033-E|022': 5000000 }), plaquette({ '2033-B|218': 20000000 })]) {
    const c = run(journal(PETIT()), { regles: regles(), entite: ESSAI, p });
    for (const id of NAFR) { assert.notEqual(c[id].statut, 'juste', id); assert.match(c[id].raison, /plaquette contredit la borne/, id); }
  }
});

test('Z-NAF-6 : entité absente de la liste (FCI) : règle inactive, aucune raison ajoutée', () => {
  const avec = run(journal(PETIT()), { entite: 'FCI' }), sans = run(journal(PETIT()));
  for (const id of NAF) { assert.deepEqual(avec[id], sans[id], id); assert.doesNotMatch(String(avec[id].raison), /non à fournir/, id); }
  assert.ok(!('FCI' in LIASSE_IS.valeur_ajoutee.non_a_fournir.entites));
});

test('Z-NAF-7 : premier exercice (aucun à-nouveau) ou exercice d\'une autre durée : règle refusée', () => {
  const sansOuv = PETIT().slice(1);
  const c = run(journal(sansOuv), { regles: regles(), entite: ESSAI });
  for (const id of NAFR) { assert.notEqual(c[id].statut, 'juste', id); assert.match(c[id].raison, /12 mois/, id); }
  const autre = run(journal([{ ...OUV, date: `${AN}-04-01` }, ...PETIT().slice(1)]), { regles: regles(), entite: ESSAI });
  for (const id of NAFR) assert.notEqual(autre[id].statut, 'juste', id);
});

test('Z-NAF-8 : cause globale (contrôles faux) : aucune case zéro prouvé ni non à fournir', () => {
  const c = run(journal(PETIT(), { ko: true }), { regles: regles(), entite: ESSAI });
  for (const id of [...NAF, '2033-B|259', ...EFF]) assert.notEqual(c[id].statut, 'juste', id);
});

const LOY = { entites: { [ESSAI]: [{ comptes: ['613200'], piece: 'convention inventée', piece_sha: 'a'.repeat(64), entree: 'loyer', debut: `${AN - 3}-03-12`, bien_corporel: true, sous_location: false, fin: null }] } };
const PIECES = [{ sha: 'a'.repeat(64), effet: `${AN - 5}-05-01` }]; // inventé
test('Z-LOYER : convention lue (plus de 6 mois, aucune sous-location) : 125 sans la raison des loyers, 146 classée ; convention absente : raison gardée', () => {
  const sans = run(journal(PETIT()), { regles: regles({ entites: {} }), entite: ESSAI });
  assert.match(sans['2033-E|125'].raison, /loyers 612 \/ 613/);
  const avec = run(journal(PETIT()), { regles: regles({ entites: {} }, LOY), entite: ESSAI, pieces: PIECES });
  assert.doesNotMatch(String(avec['2033-E|125'].raison), /loyers 612 \/ 613/);
  assert.equal(avec['2033-E|146'].appli, 60);
  const recente = { entites: { [ESSAI]: [{ ...LOY.entites[ESSAI][0], debut: `${AN}-07-01` }] } };
  assert.match(run(journal(PETIT()), { regles: regles({ entites: {} }, recente), entite: ESSAI, pieces: PIECES })['2033-E|125'].raison, /loyers 612 \/ 613/);
  const sous = { entites: { [ESSAI]: [{ ...LOY.entites[ESSAI][0], sous_location: true }] } };
  assert.match(run(journal(PETIT()), { regles: regles({ entites: {} }, sous), entite: ESSAI, pieces: PIECES })['2033-E|125'].raison, /loyers 612 \/ 613/);
});

test('Z-133 : sans la règle non à fournir : ligne 635800 à prouver, raison nommant le relevé du notaire, jamais une part déduite', () => {
  const c = run(journal(PETIT()), { regles: regles({ entites: {} }), entite: ESSAI });
  assert.equal(c['2033-E|133'].statut, 'a-prouver'); assert.equal(c['2033-E|133'].appli, null);
  assert.match(c['2033-E|133'].raison, /relevé du notaire/);
});

test('Z-CONFIG : configuration invalide (préfixe vide, case inconnue, source manquante, entité inconnue) : erreur au chargement', () => {
  assert.doesNotThrow(() => verifierReglesLot(LIASSE_IS));
  const zp = LIASSE_IS.zero_prouve, va = LIASSE_IS.valeur_ajoutee;
  const casse = (/** @type {any} */ r) => assert.throws(() => verifierReglesLot(r));
  casse({ ...LIASSE_IS, zero_prouve: { ...zp, cases: [...zp.cases, { formulaire: '2033-B', cases: ['259'], p: [''], raison: 'r', source: 's', vide_non_comparee: true }] } });
  casse({ ...LIASSE_IS, zero_prouve: { ...zp, cases: [...zp.cases, { formulaire: '2033-B', cases: ['000'], p: ['14'], raison: 'r', source: 's', vide_non_comparee: true }] } });
  casse({ ...LIASSE_IS, zero_prouve: { ...zp, cases: [...zp.cases, { formulaire: '2033-B', cases: ['259'], p: ['14'], raison: 'r', vide_non_comparee: true }] } });
  casse({ ...LIASSE_IS, valeur_ajoutee: { ...va, non_a_fournir: { ...va.non_a_fournir, entites: { INCONNUE: true } } } });
});

test('Z-BRANCHE : le robot passe l\'entité : entité de la liste, journal sans écritures : règle refusée « source illisible » rangée ; FCI : aucune règle', async () => {
  const { creerFaits, stockageMemoire, cleJeu, cleFin } = await import('../api/_faits.js');
  const { rangerLiasseEntite } = await import('../api/_compta_liasse_entite.js');
  for (const [E, attendu] of /** @type {const} */ ([['CHELSY', true], ['FCI', false]])) {
    const e = E.toLowerCase(), faits = creerFaits(stockageMemoire());
    const j = { balance: { '512000': { debit: 1000, credit: 0, solde: 1000, statut: 'prouve' }, '101300': { debit: 0, credit: 1000, solde: -1000, statut: 'prouve' } }, statuts: [], controles: { ok: true, a_prouver: [], soldes_banque: [] } }; // inventé
    const k = cleJeu(`journal-${e}`, AN, j);
    await faits.ajouter([[k, j], [cleFin(`journal-${e}`, AN, new Date('2026-01-02T00:00:00Z')), { jeu: k }]]);
    assert.equal((await rangerLiasseEntite(AN, E, { faits, cfg: CFG, maintenant: new Date('2026-01-03T00:00:00Z') })).ok, true);
    const v = (await faits.jeuActif(`liasse-appli-${e}`, AN)).valeur;
    assert.equal('non_a_fournir' in v, attendu, E);
    if (attendu) { assert.equal(v.non_a_fournir.applique, false); assert.match(v.non_a_fournir.raison, /source illisible|cause globale/); }
  }
});

// relecture « pro » du lot (3 MOYEN), corrections dans le même lot
test('Z-260-BAL (MOYEN 1) : journal sans écritures lisibles mais balance avec 622600 « APPEL DE COTISATION » : 260 à prouver, jamais 0 supposé', () => {
  const bal = (/** @type {any} */ extra) => ({ balance: { '512000': { debit: 30000, credit: 1000, solde: 29000, statut: 'prouve' }, '101300': { debit: 0, credit: 30000, solde: -30000, statut: 'prouve' }, '622600': { debit: 1000, credit: 0, solde: 1000, statut: 'prouve', ...extra } }, statuts: [], controles: { ok: true, a_prouver: [], soldes_banque: [] } });
  for (const [m, j] of /** @type {const} */ ([['absentes', bal({ lib: 'APPEL DE COTISATION' })], ['vides', { ...bal({ lib: 'APPEL DE COTISATION' }), ecritures: [] }], ['ouverture seule', { ...bal({ libelle: 'APPEL DE COTISATION' }), ecritures: [OUV] }], ['sans libellé', { ...bal({}), ecritures: [] }]])) {
    const c = run(j);
    assert.equal(c['2033-B|260'].statut, 'a-prouver', `${m} : ${c['2033-B|260'].raison}`);
    assert.notEqual(c['2033-B|260'].appli, 0, m);
  }
  // libellé lu sur la balance même avec des écritures
  const j = journal([OUV, banque('622600', 1000, 0, 'honoraires inventés')]); j.balance['622600'].lib = 'APPEL DE COTISATION';
  assert.equal(run(j)['2033-B|260'].statut, 'a-prouver');
  st(run(journal([OUV, banque('622600', 1000, 0, 'honoraires inventés')])), ['2033-B|260'], 'a-prouver', 'ligne 622600 sans pièce lue reconnue');
});

// essais du lot (28/12) : cas « ligne 622600 au libellé neutre dont la pièce est un appel de cotisation » non tenu par le libellé seul
test('Z-260-PIECE : 260 = zéro prouvé seulement si aucune ligne des comptes candidats (6281, 658, 618, 628, 61, 62) au journal complet ; libellé neutre = à prouver, compte nommé', () => {
  for (const [n, lib] of [['622600', 'opération inventée'], ['622600', 'honoraires inventés'], ['611000', 'facture inventée'], ['628100', 'virement inventé'], ['658000', 'divers inventé']]) {
    const c = run(journal([OUV, banque(n, 1000, 0, lib)]));
    st(c, ['2033-B|260'], 'a-prouver', `${n} ${lib}`); assert.notEqual(c['2033-B|260'].appli, 0, n);
    assert.match(c['2033-B|260'].raison, new RegExp(`${n}.*pièce lue`), n);
  }
  const zero = run(journal([OUV, banque('606400', 1000, 0), banque('706000', 0, 1000)]));
  assert.equal(zero['2033-B|260'].statut, 'juste'); assert.equal(zero['2033-B|260'].appli, 0);
  // compte candidat seulement en alternative de config ou dans un statut à prouver : pas zéro prouvé
  st(run(journal([OUV]), { cfg: { ...CFG, alternatives: { '467000': ['622600'] } } }), ['2033-B|260'], 'a-prouver', 'alternative');
});

const TOUT_E = LIASSE_CASES.cases.filter((c) => c.formulaire === '2033-E').map((c) => `2033-E|${c.case}`);
test('Z-NAF-TOUT (MOYEN 2) : règle appliquée : tout le tableau 2033-E (137, 152, effectifs…) appli null « non à fournir », plus aucun écart ; refusée : raison ajoutée', () => {
  assert.equal(LIASSE_IS.valeur_ajoutee.non_a_fournir.tableau, '2033-E');
  const c = run(journal(PETIT()), { regles: regles(), entite: ESSAI, p: plaquette({ '2033-E|152': 8000, '2033-E|137': -8000 }) });
  for (const id of TOUT_E.filter((x) => x !== '2033-E|125')) { assert.equal(c[id].statut, 'juste', `${id} ${c[id].raison}`); assert.equal(c[id].appli, null, id); assert.match(c[id].raison, /^non à fournir/, id); }
  assert.match(c['2033-E|152'].raison, /montant imprimé, non comparé/);
  const r = run(journal([...PETIT(), banque('622200', 500, 0)]), { regles: regles(), entite: ESSAI });
  for (const id of ['2033-E|152', '2033-E|137']) { assert.notEqual(r[id].statut, 'juste', id); assert.match(r[id].raison, /non à fournir refusé/, id); }
  const fci = run(journal(PETIT()), { entite: 'FCI' });
  for (const id of TOUT_E) assert.doesNotMatch(String(fci[id].raison), /non à fournir/, id);
});

// essais du lot (28/12) : choix chelsy-c2z-loyer (verdict d'expert) : « 125 imprimée par le cabinet reste comparée » ; 146 « non à fournir »
test('Z-NAF-125 : règle non à fournir appliquée, convention lue : 125 reste calculée et comparée au montant imprimé ; 146 et le reste du tableau non à fournir', () => {
  assert.deepEqual(LIASSE_IS.valeur_ajoutee.non_a_fournir.comparees, ['125']);
  const o = { regles: regles({}, LOY), entite: ESSAI, pieces: PIECES };
  const ecart = run(journal(PETIT()), { ...o, p: plaquette({ '2033-E|125': 777700 }) }); // inventé
  assert.equal(ecart['2033-E|125'].appli, 23); assert.equal(ecart['2033-E|125'].imprime, 7777); assert.equal(ecart['2033-E|125'].statut, 'ecart');
  assert.doesNotMatch(String(ecart['2033-E|125'].raison), /non à fournir/);
  assert.equal(ecart['2033-E|146'].appli, null); assert.match(ecart['2033-E|146'].raison, /^non à fournir/);
  for (const id of ['2033-E|137', '2033-E|152']) { assert.equal(ecart[id].appli, null, id); assert.match(ecart[id].raison, /^non à fournir/, id); }
  const egal = run(journal(PETIT()), { ...o, p: plaquette({ '2033-E|125': 2300 }) }); // inventé
  assert.equal(egal['2033-E|125'].statut, 'juste'); assert.equal(egal['2033-E|125'].appli, 23); assert.equal(egal['2033-E|125'].raison, null);
  // règle refusée (commission 6222) : 125 sans raison « non à fournir refusé »
  const r = run(journal([...PETIT(), banque('622200', 500, 0)]), { ...o, p: plaquette({ '2033-E|125': 777700 }) });
  assert.doesNotMatch(String(r['2033-E|125'].raison), /non à fournir/);
  // configuration : case comparée hors du tableau 2033-E = erreur au chargement
  assert.throws(() => verifierReglesLot({ ...LIASSE_IS, valeur_ajoutee: { ...LIASSE_IS.valeur_ajoutee, non_a_fournir: { ...LIASSE_IS.valeur_ajoutee.non_a_fournir, comparees: ['000'] } } }));
});

const SHA = 'a'.repeat(64); // inventé
const LOYP = LOY;
const runP = (/** @type {any} */ pieces, /** @type {any} */ loy = LOYP) => casesEntite({ an: AN, cfg: CFG, journal: journal(PETIT()), liasse: plaquette(), regles: regles({ entites: {} }, loy), entite: ESSAI, pieces });
test('Z-LOYER-PIECE (MOYEN 3) : la convention citée (empreinte) doit être parmi les pièces lues de l\'entité, effet au plus tard le 30/06 ; sinon 125 et 146 à prouver', () => {
  const ok = runP([{ sha: SHA, effet: `${AN - 5}-05-01` }]).cases;
  assert.doesNotMatch(String(ok['2033-E|125'].raison), /loyers 612 \/ 613/); assert.equal(ok['2033-E|146'].appli, 60);
  for (const [m, p] of /** @type {const} */ ([['aucune pièce', undefined], ['liste vide', []], ['autre empreinte', [{ sha: 'b'.repeat(64), effet: `${AN - 5}-05-01` }]], ['effet après le 30/06', [{ sha: SHA, effet: `${AN}-07-01` }]], ['effet illisible', [{ sha: SHA, effet: null }]]])) {
    const c = runP(p).cases;
    for (const id of ['2033-E|125', '2033-E|146']) assert.match(String(c[id].raison), /convention non retrouvée parmi les pièces lues/, `${m} ${id}`);
    assert.equal(c['2033-E|146'].statut, 'a-prouver', m);
  }
  // empreinte absente de la config : erreur au chargement
  assert.throws(() => verifierReglesLot({ ...LIASSE_IS, valeur_ajoutee: { ...LIASSE_IS.valeur_ajoutee, loyers: { entites: { CHELSY: [{ ...LIASSE_IS.valeur_ajoutee.loyers.entites.CHELSY[0], piece_sha: 'x' }] } } } }));
  const cfgL = LIASSE_IS.valeur_ajoutee.loyers.entites.CHELSY[0];
  assert.match(cfgL.piece_sha, /^[0-9a-f]{64}$/); assert.match(cfgL.piece, new RegExp(cfgL.piece_sha.slice(0, 8)));
});

test('Z-BRANCHE-LOYER (MOYEN 3) : le robot passe les pièces lues du jeu « documents-<e>-<entrée> » (complet, contrôlées) : 146 classée ; jeu absent : convention non retrouvée', async () => {
  const { creerFaits, stockageMemoire, cleJeu, cleFin } = await import('../api/_faits.js');
  const { rangerLiasseEntite } = await import('../api/_compta_liasse_entite.js');
  const x = LIASSE_IS.valeur_ajoutee.loyers.entites.CHELSY[0];
  const j = journal(PETIT());
  for (const avec of [true, false]) {
    const faits = creerFaits(stockageMemoire());
    const k = cleJeu('journal-chelsy', AN, j);
    /** @type {[string, any][]} */ const paires = [[k, j], [cleFin('journal-chelsy', AN, new Date('2026-01-02T00:00:00Z')), { jeu: k }]];
    if (avec) {
      const d = { complet: true, docs: [{ doc: `doc:${x.piece_sha}:convention-loyer-v1`, effet: `${AN - 5}-05-01`, a_prouver: [], couvre: true }] }; // inventé
      const kd = cleJeu(`documents-chelsy-${x.entree}`, AN, d);
      paires.push([kd, d], [cleFin(`documents-chelsy-${x.entree}`, AN, new Date('2026-01-02T00:00:00Z')), { jeu: kd }]);
    }
    await faits.ajouter(paires);
    await rangerLiasseEntite(AN, 'CHELSY', { faits, cfg: CFG, maintenant: new Date('2026-01-03T00:00:00Z') });
    const v = (await faits.jeuActif('liasse-appli-chelsy', AN)).valeur;
    assert.equal(/convention non retrouvée/.test(String(v.cases['2033-E|125'].raison)), !avec, `avec=${avec} ${v.cases['2033-E|125'].raison}`);
    assert.ok('pieces_loyer' in v.sources);
  }
});
