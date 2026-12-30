// Lot chelsy-cause-455-1 (fiche docs/lancements/LOT-chelsy-cause-455-1.json) : cause « classement-different » des écarts 2033-A 173
// (comptes courants d'associés) et 199 (dont débiteurs, dans 072) quand le cabinet garde en 455 un compte qu'une décision « compte SCI »
// prouvée classe ailleurs (467 / 468). Case jamais « juste ». Journal, grand livre, plaquette, comptes et montants inventés (centimes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { casesEntite, causeEcartCase, justeParDocument, VERSION_LIASSE_ENTITE } from '../compta/faits/liasse-entite.js';
import { comparer } from '../compta/faits/journal-entite.js';
import { centimesIS } from '../api/_liasse_is.js';
import { LIASSE_IS } from '../api/_config.js';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';

const AN = 2029; // inventé
const A = (/** @type {string} */ k) => `2033-A|${k}`;
const b = (/** @type {number} */ debit, /** @type {number} */ credit, statut = 'prouve') => ({ debit, credit, solde: debit - credit, statut });
const REGLE = 'regle-inventee'; // inventé
// décisions « compte SCI » rangées dans le journal (compta/faits/compte-sci.js, QUOI_SCI) ; comptes inventés
const DEC = (/** @type {string} */ sci, /** @type {string} */ cab, /** @type {string} */ k, /** @type {any} */ o = {}) => ({ quoi: `compte SCI ${sci}`, sci, compte_cabinet: cab, compte: k, cas: k.startsWith('468') ? 'R-468' : 'R-467', statut: 'prouve', raison: 'inventé', comptes: [k], ...o });
const DECS = () => [DEC('sci-a', '455100', '468100'), DEC('sci-b', '455200', '467200')];
const CORR = () => ({ '468100': '455100', '467200': '455200' });
// causes : 455900 (jambe d'une OD prouvée, absente du grand livre) ; 455100 / 455200 : cause de présentation sans od (comme deriverCfg)
const CAUSES = () => ({
  '455900': { cause: 'explique', article: 'texte inventé § 9', od: 'od-essai-', prouve_comptes: true },
  '455100': { cause: 'explique', meme_solde: true, article: 'présentation seulement (inventé)' },
  '455200': { cause: 'explique', meme_solde: true, article: 'présentation seulement (inventé)' },
});
// sans od.sci.liste : cfgSelonJournal rend le réglage tel quel (la correspondance est celle donnée ici)
const CFG = (/** @type {any} */ o = {}) => ({ comptes: { 'banque-x': '512000' }, comptes_a_prouver: {}, alternatives: {}, correspondance: CORR(), causes: CAUSES(), od: { sci: { regle_compte: REGLE } }, ...o });
// appli : 468100 créditeur (choix de sci-a), 467200 débiteur (choix de sci-b), 455900 créditeur par une OD prouvée
const BAL = () => ({ '101300': b(0, 800000), '512000': b(1036000, 0), '468100': b(0, 500000), '467200': b(300000, 0), '455900': b(0, 36000) }); // inventé
// grand livre du cabinet : 455100 créditeur (en 173), 455200 débiteur (en 072 et dont 199)
const GL = () => ({ '101300': [0, 800000], '512000': [1036000, 0], '455100': [0, 500000], '455200': [300000, 0], '471000': [0, 36000] }); // inventé
const gl = (/** @type {Record<string, number[]>} */ G) => ({ totaux: Object.fromEntries(Object.entries(G).map(([n, [d, c]]) => [n, { debit: d, credit: c, solde: d - c }])) });
const ODS = () => [{ source: 'od-essai-1', origine: 'od', lignes: [{ compte: '455900', debit: 0, credit: 36000, statut: 'prouve' }, { compte: '512000', debit: 36000, credit: 0, statut: 'prouve' }] }]; // inventé
function journal(/** @type {any} */ o = {}) {
  const j = { balance: o.balance || BAL(), ecritures: o.ecritures || ODS(), auxiliaires: {}, statuts: o.statuts || DECS(), controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'banque-x', num: '512000', date: `${AN}-12-31`, egal: true }] } };
  const cmp = comparer(j, gl(o.gl || GL()), o.cfg || CFG(), new Set(), { an: AN });
  if (o.ligne) for (const l of cmp.lignes) if (o.ligne[l.gl]) Object.assign(l, o.ligne[l.gl]);
  return { ...j, comparaison: cmp };
}
function plaquette(/** @type {Record<string, number>} */ v) {
  /** @type {Record<string, any>} */ const cases = {};
  for (const c of LIASSE_CASES.cases) { const id = `${c.formulaire}|${c.case}`; cases[id] = id in v ? { etat: 'imprime', centimes: v[id] * 100 } : { etat: 'vide-ancre', centimes: 0 }; }
  return { cases, a_prouver: [] };
}
const PL = { [A('173')]: 5000, [A('199')]: 3000, [A('072')]: 3000 }; // inventé : grand livre du cabinet arrondi
const run = (/** @type {any} */ o = {}) => casesEntite({ an: o.an || AN, cfg: o.cfg || CFG(), journal: o.journal || journal(), liasse: plaquette(o.p || PL), regles: o.regles || LIASSE_IS });
/** appel direct de causeEcartCase, c = centimesIS de la balance de l'appli (comme casesEntite) */
const cause = (/** @type {string} */ id, /** @type {any} */ o = {}) => {
  const j = o.journal || journal(), regles = o.regles || LIASSE_IS;
  const c = o.c || centimesIS(Object.fromEntries(Object.entries(j.balance).map(([n, x]) => [n, { lib: '', debit: /** @type {any} */ (x).debit, credit: /** @type {any} */ (x).credit }])), regles);
  return causeEcartCase({ id, imprime: o.imprime ?? (o.p || PL)[id] ?? 0, journal: j, cfg: o.cfg || CFG(), regles, c });
};
const classee = (/** @type {any} */ r, /** @type {string} */ id) => {
  const x = r.cases[id];
  assert.equal(x.statut, 'ecart', id); assert.equal(x.cause, 'classement-different', id);
  assert.match(x.avertissement, new RegExp(`^classement du cabinet différent du choix ${REGLE}`), id);
  assert.match(x.avertissement, /présentation seulement, aucun effet sur le résultat ni l'impôt/, id);
  assert.ok(r.compteur.classements.includes(id), id);
};
const sansCause = (/** @type {any} */ r, /** @type {string} */ id) => { assert.equal(r.cases[id].statut, 'ecart', id); assert.equal(r.cases[id].cause, null, id); assert.match(r.cases[id].raison, /écart sans cause écrite/, id); assert.equal(r.cases[id].avertissement, undefined, id); };

test('c455-0 : version liasse-entite-45', () => {
  assert.equal(VERSION_LIASSE_ENTITE, 'liasse-entite-45');
  assert.equal(run().version, 'liasse-entite-45');
});

test('c455-1 (cas 173) : ligne de classement (455 du cabinet → 468 de l\'appli en 175) + ligne expliquée par l\'OD → « classement-different », jamais juste', () => {
  const r = run();
  classee(r, A('173'));
  const x = r.cases[A('173')];
  assert.equal(x.appli, 360); assert.equal(x.imprime, 5000); // inventé
  assert.match(x.raison, /compte 455100 du cabinet en 2033-A 173/);
  assert.match(x.raison, /compte 468100 de l'appli en 2033-A 175/);
  assert.match(x.raison, /compte SCI sci-a/);
  assert.match(x.raison, /compte 455900 : écart expliqué par les écritures od-essai-\*/);
  assert.match(x.avertissement, /comptes du cabinet 455100 en 2033-A 173, comptes de l'appli 468100 en 2033-A 175/);
  const k = /** @type {any} */ (cause(A('173')));
  assert.equal(k.cause, 'classement-different');
  assert.equal(k.ecart_centimes, 36000 - 500000); // inventé : appli − grand livre de la case, au centime
  assert.equal(k.gl_centimes, 500000); // inventé
  assert.equal(justeParDocument(k), false);
  assert.ok(!r.compteur.avertissements.includes(A('173')));
});

test('c455-2 (cas 199, MOYEN 1) : case « dont » lue par cG.dontA / c.dontA / details.dont → « classement-different », appli 0', () => {
  const r = run();
  classee(r, A('199'));
  const x = r.cases[A('199')];
  assert.equal(x.appli, 0); assert.equal(x.imprime, 3000); // inventé
  assert.match(x.raison, /compte 455200 du cabinet en 2033-A 199/);
  assert.match(x.raison, /compte 467200 de l'appli en 2033-A 072/);
  const k = /** @type {any} */ (cause(A('199')));
  assert.equal(k.gl_centimes, 300000); // inventé : cG.dontA, jamais details.bilan (199 n'y est pas)
  assert.equal(k.ecart_centimes, -300000); // inventé
  // c sans dontA lisible : null
  const j = journal(), c = centimesIS(Object.fromEntries(Object.entries(j.balance).map(([n, y]) => [n, { lib: '', debit: y.debit, credit: y.credit }])), LIASSE_IS);
  assert.equal(cause(A('199'), { c: { ...c, dontA: undefined } }), null);
  assert.deepEqual(r.compteur.classements, [A('173'), A('199')]);
});

test('c455-3 (deepEqual) : sans la correspondance de config, comportement d\'avant ; avec, seuls cause, raison, avertissement de 173 et 199 et le compteur changent', () => {
  const avec = run(), sans = run({ cfg: CFG({ correspondance: {} }) });
  sansCause(sans, A('173')); sansCause(sans, A('199'));
  assert.equal(sans.compteur.classements, undefined);
  assert.equal(sans.compteur.sans_cause - avec.compteur.sans_cause, 2);
  const net = (/** @type {any} */ r) => {
    const cases = structuredClone(r.cases);
    for (const id of [A('173'), A('199')]) { delete cases[id].cause; delete cases[id].raison; delete cases[id].avertissement; }
    const { sans_cause, classements, ...compteur } = r.compteur;
    return { ...r, cases, compteur };
  };
  assert.deepEqual(net(avec), net(sans));
});

test('c455-4 (pièges) : décision « a-prouver », plusieurs comptes de l\'appli, autre compte, correspondance absente ou non chaîne → pas de classement', () => {
  assert.equal(cause(A('173'), { journal: journal({ statuts: [DEC('sci-a', '455100', '468100', { statut: 'a-prouver', cas: 'R-HISTO' }), DECS()[1]] }) }), null);
  assert.equal(cause(A('173'), { journal: journal({ statuts: [DEC('sci-a', '455100', '468999'), DECS()[1]] }) }), null);
  assert.equal(cause(A('173'), { journal: journal({ ligne: { '455100': { appli: ['468100', '468200'] } } }) }), null);
  assert.equal(cause(A('173'), { cfg: CFG({ correspondance: { '467200': '455200' } }) }), null);
  assert.equal(cause(A('173'), { cfg: CFG({ correspondance: { '468100': 455100, '467200': '455200' } }) }), null);
  assert.equal(cause(A('173'), { cfg: CFG({ od: {} }) }), null); // règle du choix illisible
  assert.equal(cause(A('173'), { journal: journal({ statuts: [{ quoi: 'compte SCI sci-a', sci: 'sci-a', statut: 'prouve' }, DECS()[1]] }) }), null); // décision sans compte
  // aucune décision rangée (ancien journal, autre entité) : null
  assert.equal(cause(A('173'), { journal: journal({ statuts: [] }) }), null);
  assert.equal(cause(A('199'), { journal: journal({ statuts: [] }) }), null);
});

test('c455-5 (piège) : compte choisi classé dans la case cible, ou non classé → pas de classement', () => {
  // compte choisi qui garde un préfixe 455 (classé aussi en 173 côté appli)
  const bal = { ...BAL(), '455110': b(0, 500000) }; delete /** @type {any} */ (bal)['468100'];
  const j = journal({ balance: bal, statuts: [DEC('sci-a', '455100', '455110'), DECS()[1]] });
  assert.equal(cause(A('173'), { journal: j, cfg: CFG({ correspondance: { '455110': '455100', '467200': '455200' } }) }), null);
  // compte choisi à solde nul dans l'appli (non classé) : la ligne n'est pas de classement
  const bal2 = { ...BAL(), '468100': b(0, 0), '512000': b(536000, 0) }; // inventé
  assert.equal(cause(A('173'), { journal: journal({ balance: bal2 }) }), null);
});

test('c455-6 (piège) : écart de case ≠ somme des parts (imprimé ≠ grand livre arrondi) ; ligne non expliquée de plus → null', () => {
  assert.equal(cause(A('173'), { imprime: 4999 }), null); // inventé
  // ligne de plus dans 173 sans cause (455300 au grand livre seulement, écart non expliqué)
  const g = { ...GL(), '455300': [0, 1000], '512000': [1037000, 0] }; // inventé
  const j = journal({ gl: g });
  assert.equal(cause(A('173'), { journal: j, imprime: 5010 }), null); // inventé
  // ligne expliquée devenue « a-prouver » (non revérifiée) : la case entière reste sans cause
  assert.equal(cause(A('173'), { journal: journal({ ligne: { '455900': { statut: 'a-prouver' } } }) }), null);
});

test('c455-7 (FAIBLE) : la ligne de classement est lue avant la voie « solde égal » et jamais validée par causes[cabinet]', () => {
  // sans la cause de présentation du cabinet : même résultat (la ligne ne s'appuie pas sur causes[455100])
  const c1 = /** @type {any} */ (cause(A('173'))), c2 = /** @type {any} */ (cause(A('173'), { cfg: CFG({ causes: { '455900': CAUSES()['455900'] } }) }));
  assert.equal(c1.cause, 'classement-different'); assert.deepEqual(c2, c1);
});

test('c455-8 (sci-3) : ligne « a-prouver » de montant différent, avec motif lu au PV → ligne de classement citée « a-prouver », motif recopié, jamais juste', () => {
  // grand livre 455200 débiteur 3500 €, appli 467200 3000 € (quote-part absente de l'appli), ligne « a-prouver » avec motif
  const g = { ...GL(), '455200': [350000, 0], '512000': [986000, 0] }; // inventé
  const MOTIF = 'motif inventé lu au PV'; // inventé
  const j = journal({ gl: g, ligne: { '455200': { statut: 'a-prouver', motif: MOTIF } } });
  const k = /** @type {any} */ (cause(A('199'), { journal: j, imprime: 3500 })); // inventé
  assert.equal(k.cause, 'classement-different');
  assert.match(k.raison, /ligne « a-prouver »/);
  assert.match(k.raison, /montant du compte à prouver, compté hors de cette case/);
  assert.ok(k.raison.includes(MOTIF));
  assert.equal(justeParDocument(k), false);
  // toutes lignes « prouve » : toujours « classement-different », jamais juste
  const kp = /** @type {any} */ (cause(A('199')));
  assert.ok(kp.statuts_lignes.every((/** @type {any} */ s) => s.statut === 'prouve'));
  assert.equal(justeParDocument(kp), false);
});

test('c455-9 : case « dont » sans ligne de classement : null comme avant, même si ses lignes sont toutes expliquées', () => {
  assert.equal(cause(A('199'), { cfg: CFG({ correspondance: {} }) }), null);
  // « dont » dont la seule ligne (455300, débiteur, au seul journal de l'appli) est expliquée par une OD prouvée : toujours null
  const cfg = CFG({ causes: { ...CAUSES(), '455300': { cause: 'explique', article: 'texte inventé § 3', od: 'od-essai-2', prouve_comptes: true } } });
  const g = { ...GL(), '512000': [1336000, 0] }; delete /** @type {any} */ (g)['455200']; // inventé
  const ecr = [...ODS(), { source: 'od-essai-2', origine: 'od', lignes: [{ compte: '455300', debit: 1000, credit: 0, statut: 'prouve' }, { compte: '512000', debit: 0, credit: 1000, statut: 'prouve' }] }]; // inventé
  const j = journal({ cfg, gl: g, ecritures: ecr, statuts: [], balance: { ...BAL(), '455300': b(1000, 0), '512000': b(1036000, 1000) } }); // inventé
  assert.equal(j.comparaison.lignes.find((/** @type {any} */ l) => l.gl === '455300').cause, 'explique');
  assert.equal(cause(A('199'), { journal: j, cfg, imprime: 0 }), null);
});

test('c455-10 (MOYEN 2) : côté grand livre, autre case « dont » (même si son numéro porte « A| ») ou case de bilan en plus d\'une case cible de bilan → refus', () => {
  // 455 débiteur classé, au bilan, dans une case que les règles listent aussi en « dont » : refusé (lu par regles.dont, jamais par le préfixe)
  const R = structuredClone(LIASSE_IS);
  R.bilan = [{ case: '198', p: ['455'], solde: 'debiteurs' }, ...R.bilan]; R.dont = [...R.dont, { case: '198', p: ['999'], solde: 'debiteurs' }];
  assert.equal(cause(A('199'), { regles: R }), null);
  // règle témoin : même chose avec une case de bilan qui n'est pas un « dont » : accepté
  const T = structuredClone(LIASSE_IS);
  T.bilan = [{ case: '198', p: ['455'], solde: 'debiteurs' }, ...T.bilan];
  assert.equal(/** @type {any} */ (cause(A('199'), { regles: T })).cause, 'classement-different');
  // case de bilan (173) dont le compte du cabinet est aussi dans un « dont » : refus (exactement {cible})
  const D = structuredClone(LIASSE_IS);
  D.dont = [{ case: '199', p: ['4551'], solde: 'net' }]; // seul le compte du cabinet (455100) y entre
  assert.equal(cause(A('173'), { regles: D }), null);
});

test('c455-11 : autre entité ou année close sans décision de SCI : liasse identique avec ou sans correspondance, aucun classement', () => {
  const j = journal({ statuts: [] });
  const r1 = run({ an: 2024, journal: j }), r2 = run({ an: 2024, journal: j, cfg: CFG({ correspondance: {} }) }); // inventé : année close
  assert.deepEqual(r1, r2);
  assert.equal(r1.compteur.classements, undefined);
});

test('c455-12 (MOYEN 3) : chiffres_compta lit la ligne de 173 statut « ecart », cause « classement-different », avertissement recopié', async () => {
  const { chercherLiasseEntite } = await import('../api/_compta_liasse_entite.js');
  const r = run();
  const faits = /** @type {any} */ ({ jeuActif: async (/** @type {string} */ m) => m.startsWith('liasse-appli-') ? { cle: 'jeu:x', valeur: { version_code: VERSION_LIASSE_ENTITE, sources: { journal: null, liasse: null }, cases: r.cases, compteur: r.compteur } } : null });
  const v = await chercherLiasseEntite(AN, 'ZZ', {}, '', faits, CFG());
  const l = /** @type {any} */ (v.lignes.find((y) => y.case === A('173')));
  assert.equal(l.statut, 'ecart'); assert.equal(l.cause, 'classement-different');
  assert.equal(l.avertissement, r.cases[A('173')].avertissement);
  assert.notEqual(l.statut, 'juste');
});
