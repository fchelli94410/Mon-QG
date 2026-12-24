// Lot 63h (24/12/2026, étape 63) : causes d'écart avec le cabinet proposées par Claude, validées ou annulées par la personne connectée, puis
// rendues à comparerFec(). Un essai au moins par cas et par panne de docs/lancements/LOT-63h-causes-ecrites.json. Tout est inventé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { cles, opFecCauses } from '../api/_compta_fec_causes.js';
import home from '../api/home.js';
import { guard, isLoggedIn, send, setSessionCookie } from '../api/_lib.js';
import { cookieEcran } from '../api/_session_ecran.js';
import { depotMemoire } from '../api/_pieces.js';
import { comparerFec } from '../compta/preuves/fec-comptes.js';
import { VERSION_ECRITES, VERSION_PROPOSEES, causesPourComparaison, empreinteCause, lignesActuelles, lireEcrites, lireProposees } from '../compta/preuves/fec-causes-ecrites.js';

const AN = 2031, QUAND = '2032-02-01T08:00:00.000Z', TARD = '2032-02-02T08:00:00.000Z', EXPLOITANT = '108000';
const [PROPOSEES, ECRITES] = cles(AN);
const CFG = { comptes: { b1: '512100' }, exploitant: EXPLOITANT, virement_interne: '580000', delai_virement_jours: 5, delai_rapprochement_jours: 45 };
/** @typedef {[string, number, number]} Jambe compte, débit, crédit */
const achat = (/** @type {number} */ m, compte = '606300') => /** @type {Jambe[]} */ ([[compte, m, 0], [EXPLOITANT, 0, m]]);
/** journal inventé : { source: [date, jambes] } */
const journalDe = (/** @type {Record<string, [string, Jambe[]]>} */ es, statut = 'prouve') => {
  /** @type {Record<string, any>} */ const balance = {};
  const ecritures = Object.entries(es).map(([source, [date, ls]]) => ({ source, date, lignes: ls.map(([compte, debit, credit]) => { const b = (balance[compte] ||= { solde: 0 }); b.solde += debit - credit; return { compte, debit, credit, statut }; }) }));
  return { ecritures, balance, raisons: [], statut: 'valide', prets: [] };
};
/** FEC inventé : { ecriture: [date, jambes] } ; clé d'une ligne = <ecriture>.<rang> */
const fecDe = (/** @type {Record<string, [string, Jambe[]]>} */ es) => Object.entries(es).flatMap(([ecriture, [date, ls]]) => ls.map(([compte, debit, credit], i) => ({ cle: `${ecriture}.${i}`, journal: 'AC', ecriture, date, compte, debit, credit })));
const AUTRE = /** @type {[string, Jambe[]]} */ (['2031-01-05', achat(900, '616000')]);
/** facture enregistrée deux fois par le cabinet, une fois par l'appli */
const DOUBLE = { j: journalDe({ autre: AUTRE, f1: ['2031-12-09', achat(2500)] }), k: fecDe({ autre: AUTRE, K1: ['2031-12-09', achat(2500)], K2: ['2031-12-09', achat(2500)] }) };
/** proposition : les lignes citées sont copiées du journal et du FEC */
const P = (/** @type {string} */ id, /** @type {string} */ type, /** @type {string[]} */ citees, /** @type {any} */ e = DOUBLE, o = {}) => {
  const vues = lignesActuelles(e.j, e.k).lignes;
  return { id, type, motif: 'facture passée deux fois par le cabinet', piece: 'piece-1', bien: null, lignes: citees.map((cle) => ({ cle, ...(vues.get(cle) || assert.fail(cle)) })), ...o };
};
const paire = (/** @type {string} */ e) => [`cabinet:${e}.0`, `cabinet:${e}.1`], jambes = (/** @type {string} */ s) => [`appli:${s}#0`, `appli:${s}#1`];
const D1 = P('D1', 'double', paire('K2')), D2 = P('D2', 'double', paire('K1'));
const rangees = (/** @type {any[]} */ causes, an = AN) => ({ version: VERSION_PROPOSEES, an, maj: QUAND, causes });
/** validées, comme la route les range */
const ecritesDe = (/** @type {any[]} */ causes) => ({ version: VERSION_ECRITES, an: AN, causes: Object.fromEntries(causes.map((cause) => [cause.id, { empreinte: empreinteCause(cause), le: QUAND, auteur: 'utilisateur', cause }])), historique: [] });
const pour = (/** @type {any[]} */ causes, /** @type {any} */ e) => causesPourComparaison(ecritesDe(causes), AN, lignesActuelles(e.j, e.k));
const compare = (/** @type {any} */ e, /** @type {any} */ causes, pieces = [{ id: 'piece-1', date: '2031-12-09' }]) => { const c = comparerFec({ an: AN, cfg: CFG, journal: e.j, fec: e.k, causes, pieces }); assert.equal(c.erreur, undefined); return c; };
const compte = (/** @type {any} */ c, /** @type {string} */ n) => c.comptes.find((/** @type {any} */ x) => x.compte === n);
const revoir = (/** @type {any} */ r) => Object.fromEntries(r.a_revoir.map((/** @type {any} */ x) => [x.id, x.raison]));

async function monde(/** @type {any} */ causes = [D1, D2]) {
  const depot = depotMemoire([]), charger = (/** @type {any[]} */ cs) => depot.etatEcrire(PROPOSEES, rangees(cs));
  if (causes) await charger(causes);
  const appel = async (/** @type {any} */ requete = {}, /** @type {any} */ x = {}) => {
    /** @type {any} */ let r; const dit = /** @type {string[]} */ ([]), garde = [console.log, console.warn]; console.log = console.warn = (...a) => { dit.push(a.join(' ')); };
    try { await opFecCauses({ url: `/api/home?op=fec-causes&an=${AN}`, method: 'GET', headers: {}, ...requete }, {}, { send: (/** @type {any} */ _r, /** @type {number} */ s, /** @type {any} */ c) => { r = { s, c: JSON.parse(JSON.stringify(c)) }; }, guard: () => true, isLoggedIn: () => true, porte: async () => {}, maintenant: () => QUAND, depot, ...x }); } finally { [console.log, console.warn] = garde; }
    r.dit = dit.join('\n'); return r;
  };
  const vue = async () => { const r = await appel(); assert.equal(r.s, 200); return r.c; };
  const poste = (/** @type {any} */ body, x = {}) => appel({ method: 'POST', body }, x);
  /** demande telle que l'écran l'enverrait */
  const demande = async (/** @type {string[]} */ ids, annuler = false) => { const v = await vue(); return { causes: ids.map((id) => { const p = (v.proposees || []).find((/** @type {any} */ y) => y.cause.id === id), a = v.partis.find((/** @type {any} */ y) => y.id === id), d = p ? p.validee : a && { le: a.le, empreinte: a.empreinte }; return { id, ...(annuler ? {} : { empreinte: p && p.empreinte }), vu: d || null }; }), ...(annuler ? { annuler: true } : {}) }; };
  const valider = async (/** @type {string[]} */ ids, x = {}) => poste(await demande(ids), x), annuler = async (/** @type {string[]} */ ids, x = {}) => poste(await demande(ids, true), x);
  return { depot, charger, appel, vue, poste, demande, valider, annuler, range: () => depot.etatLire(ECRITES) };
}
const ok = (/** @type {any} */ r, /** @type {string[]} */ ecrits) => assert.deepEqual([r.s, r.c], [200, { ok: true, code: null, deja: !ecrits.length, ecrits }]);
const refuse = async (/** @type {any} */ m, /** @type {any} */ body, /** @type {number} */ s, /** @type {string} */ code, /** @type {any} */ id = null, x = {}) => {
  const avant = structuredClone(await m.range()), r = await m.poste(body, x); assert.deepEqual([r.s, r.c.ok, r.c.code, r.c.id ?? null], [s, false, code, id], JSON.stringify(body)); assert.ok(r.c.message); assert.deepEqual(await m.range(), avant); return r;
};
/** dépôt qui compte et peut échouer */
const espion = (/** @type {any} */ depot, o = {}) => { const lues = /** @type {string[]} */ ([]); return { lues, depot: { ...depot, etatLireMaj: async (/** @type {string} */ c) => { lues.push(c); return depot.etatLireMaj(c); }, ...o } }; };

test('facture passée deux fois par le cabinet : cause validée, admise par la comparaison ; chiffres identiques avant et après', () => {
  const r = pour([D1], DOUBLE); assert.deepEqual([r.ok, r.code, r.a_revoir], [true, null, []]);
  assert.deepEqual(r.causes, [{ id: 'D1', type: 'double', motif: D1.motif, piece: 'piece-1', bien: null, lignes: paire('K2') }]);
  const avant = compare(DOUBLE, null), apres = compare(DOUBLE, r.causes);
  assert.deepEqual(apres.causes_refusees, []); assert.equal(compte(avant, '606300').sans_cause.nombre, 1); assert.equal(compte(apres, '606300').sans_cause.nombre, 0);
  assert.deepEqual(compte(apres, '606300').causes.map((/** @type {any} */ k) => [k.id, k.type, k.statut]), [['D1', 'double', 'explique']]); // expliqué, jamais prouvé
  assert.equal(compte(apres, '606300').prouve, false);
  const chiffres = (/** @type {any} */ c) => [c.comptes.map((/** @type {any} */ x) => [x.compte, x.appli, x.cabinet, x.ecart, x.etat, x.prouve]), c.resultat.appli, c.resultat.cabinet];
  assert.deepEqual(chiffres(apres), chiffres(avant));
});

test('deux « double » qui se justifient l’un l’autre : jamais expliqués, que l’appli ait la facture ou non', () => {
  assert.deepEqual([pour([D1, D2], DOUBLE).causes, revoir(pour([D1, D2], DOUBLE))], [[], { D1: 'contrepartie apparue', D2: 'contrepartie apparue' }]);
  const sans = { j: journalDe({ autre: AUTRE }), k: DOUBLE.k }, r = pour([D1, D2], sans); assert.equal(r.causes.length, 2);
  const c = compare(sans, r.causes); assert.deepEqual(c.causes_refusees.map((/** @type {any} */ k) => k.id), ['D1', 'D2']); assert.equal(compte(c, '606300').sans_cause.nombre, 2);
});

test('achat en charge et en immobilisation chez le cabinet, proposé « double » : refusé par la comparaison et dit, jamais expliqué', () => {
  const e = { j: journalDe({ autre: AUTRE, f1: ['2031-03-10', achat(4000, '218400')] }), k: fecDe({ autre: AUTRE, K1: ['2031-03-10', achat(4000, '218400')], K2: ['2031-03-01', achat(4000, '614000')] }) };
  const r = pour([P('D9', 'double', paire('K2'), e)], e); assert.equal(r.causes.length, 1);
  const c = compare(e, r.causes); assert.match(c.causes_refusees[0].raison, /^double/); assert.equal(compte(c, '614000').sans_cause.nombre, 1); assert.deepEqual(compte(c, '614000').causes, []);
});

test('même achat en charge dans l’appli et en immobilisation chez le cabinet : cause admise', () => {
  const e = { j: journalDe({ autre: AUTRE, f1: ['2031-03-10', achat(4000)] }), k: fecDe({ autre: AUTRE, K1: ['2031-03-10', achat(4000, '218400')] }) };
  const r = pour([P('C1', 'charge-ou-immobilisation', [...jambes('f1'), ...paire('K1')], e)], e), c = compare(e, r.causes);
  assert.deepEqual([r.a_revoir, c.causes_refusees], [[], []]); assert.deepEqual([compte(c, '606300').sans_cause.nombre, compte(c, '218400').sans_cause.nombre], [0, 0]);
});

test('facture de l’année suivante : la date de la pièce vient de l’appelant, jamais de la proposition', () => {
  const e = { j: journalDe({ autre: AUTRE }), k: fecDe({ autre: AUTRE, K1: ['2031-01-22', achat(3300, '218400')] }) };
  const r = pour([P('D13', 'mauvaise-annee', paire('K1'), e, { motif: 'facture datée de l’année suivante', piece_date: '2032-01-22' })], e);
  assert.equal(JSON.stringify(r.causes).includes('2032'), false);
  assert.deepEqual(compare(e, r.causes, [{ id: 'piece-1', date: '2032-01-22' }]).causes_refusees, []);
  for (const pieces of [[], [{ id: 'piece-1', date: '2031-01-22' }]]) assert.match(compare(e, r.causes, /** @type {any} */ (pieces)).causes_refusees[0].raison, /^mauvaise année/);
});

test('ligne citée absente, changée ou revenue : la cause entière est à revoir, les autres restent', () => {
  const es = /** @type {Record<string, [string, Jambe[]]>} */ ({ autre: AUTRE, 'rel-aa#1': ['2031-05-02', achat(1200)], f2: ['2031-06-02', achat(700, '615000')] }), k = fecDe({ autre: AUTRE }), e = { j: journalDe(es), k };
  const o = { motif: 'facture jamais inscrite par le cabinet' }, O1 = P('O1', 'oubli', jambes('rel-aa#1'), e, o), O2 = P('O2', 'oubli', jambes('f2'), e, o);
  assert.deepEqual(pour([O1, O2], e).causes.map((c) => c.id), ['O1', 'O2']); assert.deepEqual(compare(e, pour([O1, O2], e).causes).causes_refusees, []);
  const { 'rel-aa#1': f1, ...reste } = es, avec = (/** @type {any} */ x) => ({ j: journalDe(x), k });
  const recharge = pour([O1, O2], avec({ ...reste, 'rel-bb#1': f1 })); assert.deepEqual([recharge.causes.map((c) => c.id), revoir(recharge)], [['O2'], { O1: 'ligne absente' }]);
  for (const f of /** @type {[string, Jambe[]][]} */ ([['2031-05-02', achat(1200, '606100')], ['2031-05-03', achat(1200)], ['2031-05-02', achat(1201)], ['2031-05-02', [['606300', 0, 1200], [EXPLOITANT, 1200, 0]]], ['2031-05-02', [['606300', 1200, 0], ['108900', 0, 1200]]]])) {
    const r = pour([O1, O2], avec({ ...es, 'rel-aa#1': f })); assert.deepEqual([r.causes.map((c) => c.id), revoir(r)], [['O2'], { O1: 'ligne changée' }], JSON.stringify(f));
  }
});

test('contrepartie apparue après la validation : la cause n’explique plus rien', () => {
  const es = /** @type {Record<string, [string, Jambe[]]>} */ ({ autre: AUTRE, f1: ['2031-05-02', achat(1200)] }), e = { j: journalDe(es), k: fecDe({ autre: AUTRE }) }, O1 = P('O1', 'oubli', jambes('f1'), e);
  const cab = (/** @type {any} */ x) => ({ j: e.j, k: fecDe({ autre: AUTRE, ...x }) });
  assert.deepEqual(revoir(pour([O1], cab({ K9: ['2031-05-04', achat(1200)] }))), { O1: 'contrepartie apparue' });
  for (const c of ['615000', '218400', '471000']) assert.deepEqual(revoir(pour([O1], cab({ K9: ['2031-05-04', achat(1200, c)] }))), { O1: 'contrepartie apparue' }, c); // inscrit ailleurs
  assert.deepEqual(revoir(pour([O1], cab({ K9: ['2031-05-04', achat(1201)] }))), {}); assert.deepEqual(revoir(pour([O1], cab({ K9: ['2031-05-04', [['401000', 1200, 0], [EXPLOITANT, 0, 1200]]] }))), {});
  // un paiement ou une ligne de banque passés deux fois, puis l'un contre-passé en entier par le cabinet
  for (const c of ['401000', '512900']) {
    const deux = /** @type {Record<string, [string, Jambe[]]>} */ ({ autre: AUTRE, K1: ['2031-05-04', achat(1200, c)], K2: ['2031-05-04', achat(1200, c)] }), x = { j: journalDe({ autre: AUTRE, f1: ['2031-05-04', achat(1200, c)] }), k: fecDe(deux) }, D = P('D1', 'double', paire('K2'), x);
    assert.deepEqual([pour([D], x).causes.length, compare(x, pour([D], x).causes).causes_refusees], [1, []]);
    const contre = { j: x.j, k: fecDe({ ...deux, K3: ['2031-06-04', [[EXPLOITANT, 1200, 0], [c, 0, 1200]]] }) }; assert.deepEqual([pour([D], contre).causes, revoir(pour([D], contre))], [[], { D1: 'contrepartie apparue' }], c);
    assert.deepEqual(revoir(pour([D], { k: x.k, j: journalDe({ autre: AUTRE, f1: ['2031-05-04', achat(1200, c)], f2: ['2031-05-04', achat(1200, c)] }) })), { D1: 'contrepartie apparue' }, c);
  }
  // la banque ou le paiement d'un fournisseur en sens inverse n'est pas une contre-passation
  const paye = { j: journalDe({ autre: AUTRE, f1: ['2031-05-02', [['606300', 1200, 0], ['401000', 0, 1200]]], r1: ['2031-05-09', [['401000', 1200, 0], ['512100', 0, 1200]]], r2: ['2031-05-20', [['512100', 1200, 0], [EXPLOITANT, 0, 1200]]] }), k: fecDe({ autre: AUTRE }) };
  assert.deepEqual(revoir(pour([P('O1', 'oubli', [...jambes('f1'), ...jambes('r1')], paye)], paye)), {});
  // double : l'appli écrit la seconde écriture, ou le cabinet la contre-passe
  assert.deepEqual(revoir(pour([D1], { k: DOUBLE.k, j: journalDe({ autre: AUTRE, f1: ['2031-12-09', achat(2500)], f2: ['2031-12-10', achat(2500)] }) })), { D1: 'contrepartie apparue' });
  assert.deepEqual(revoir(pour([D1], { j: DOUBLE.j, k: [...DOUBLE.k, ...fecDe({ K3: ['2031-12-30', [['606300', 0, 2500], [EXPLOITANT, 2500, 0]]] })] })), { D1: 'contrepartie apparue' });
});

test('deux achats identiques dans l’appli, un seul chez le cabinet : un « oubli » tient, deux sont à revoir', () => {
  const e = { j: journalDe({ autre: AUTRE, f1: ['2031-05-02', achat(1200)], f2: ['2031-05-02', achat(1200)] }), k: fecDe({ autre: AUTRE, K1: ['2031-05-02', achat(1200)] }) };
  const O1 = P('O1', 'oubli', jambes('f1'), e), O2 = P('O2', 'oubli', jambes('f2'), e);
  assert.deepEqual([pour([O1], e).causes.length, compare(e, pour([O1], e).causes).causes_refusees], [1, []]);
  assert.deepEqual([pour([O1, O2], e).causes, Object.keys(revoir(pour([O1, O2], e)))], [[], ['O1', 'O2']]);
  // une cause dont une ligne a changé ne compte plus : l'autre tient
  const autre = { j: journalDe({ autre: AUTRE, f1: ['2031-05-02', achat(1200)], f2: ['2031-05-03', achat(1200)] }), k: e.k };
  assert.deepEqual([pour([O1, O2], autre).causes.map((c) => c.id), revoir(pour([O1, O2], autre))], [['O1'], { O2: 'ligne changée' }]);
});

test('ligne que la comparaison retire (virement interne, 108 seul) : dite dans les refus, jamais comptée', () => {
  const seul = /** @type {[string, Jambe[]]} */ (['2031-05-02', [[EXPLOITANT, 100, 0], ['512100', 0, 100]]]), e = { j: journalDe({ autre: AUTRE, v: seul }), k: fecDe({ autre: AUTRE }) };
  const r = pour([P('V1', 'oubli', jambes('v'), e)], e); assert.equal(r.causes.length, 1); assert.deepEqual(compare(e, r.causes).causes_refusees, [{ id: 'V1', raison: 'ligne inconnue ou retirée' }]);
});

test('écriture en double dans l’appli proposée « oubli » : au mieux expliqué, jamais prouvé', () => {
  const e = { j: journalDe({ autre: AUTRE, f1: ['2031-05-02', achat(1200)], f1bis: ['2031-05-02', achat(1200)] }), k: fecDe({ autre: AUTRE, K1: ['2031-05-02', achat(1200)] }) };
  const c = compare(e, pour([P('O1', 'oubli', jambes('f1bis'), e)], e).causes); assert.deepEqual([compte(c, '606300').prouve, compte(c, '606300').causes[0].statut], [false, 'explique']);
});

test('propositions : absentes, illisibles, vides, d’une autre année ; une cause illisible est comptée, jamais validable', async () => {
  const lue = (/** @type {any} */ v) => { const r = lireProposees(v, AN); return r.ok ? [r.causes.length, r.illisibles] : r.code; };
  assert.equal(lue(null), 'propositions-absentes'); assert.deepEqual(lue(rangees([])), [0, 0]);
  for (const v of ['x', [], { ...rangees([]), version: 'autre' }, { ...rangees([]), causes: {} }, { ...rangees([]), maj: '' }, rangees([D1], 2030), rangees([D1, D1])]) assert.equal(lue(v), 'propositions-illisibles');
  const l = D1.lignes[0], appli471 = { cle: 'appli:f1#0', compte: '471000', date: '2031-05-02', debit: 1200, credit: 0 };
  const mauvaises = [...['cle', 'brut-ou-net', 'pret', 'amortissement', 'arrondi', 'regroupement', 'a-prouver', 'inconnu'].map((type) => ({ type })), ...['court', 'divers divers divers divers', 'unseulmotmaistreslong', null].map((motif) => ({ motif })),
    ...['calcul|D1', '__proto__', '', 7, 'a b', 'x'.repeat(81)].map((id) => ({ id })), ...[[], [l, l], [{ ...l, cle: 'autre:K2.0' }], [{ ...l, debit: 25.5 }], [{ ...l, debit: 0 }], [{ ...l, credit: 5 }], [{ ...l, debit: -1 }], [{ ...l, date: '2031-02-30' }], [{ ...l, compte: 606300 }], [appli471], null].map((lignes) => ({ lignes })), { piece: 5 }, { bien: '' }];
  for (const o of mauvaises) assert.deepEqual(lue(rangees([{ ...D1, ...o }, D2])), [1, 1], JSON.stringify(o));
  assert.deepEqual(lue(rangees([{ ...D1, lignes: [{ ...appli471, cle: 'cabinet:K7.0' }] }])), [1, 0]); // compte d'attente du cabinet : son affaire
  const m = await monde([{ ...D1, type: 'cle' }, D2]), v = await m.vue(); assert.deepEqual([v.code, v.illisibles, v.proposees.length], [null, 1, 1]);
  await refuse(m, { causes: [{ id: 'D1', empreinte: 'x', vu: null }] }, 409, 'proposition-retiree', 'D1');
});

test('proposition jamais validée : absente de ce qui part à la comparaison ; aucune validée = liste vide, sans erreur', async () => {
  const m = await monde(), l = lignesActuelles(DOUBLE.j, DOUBLE.k); assert.equal(await m.range(), null);
  assert.deepEqual(causesPourComparaison(await m.range(), AN, l), { ok: true, code: null, causes: [], a_revoir: [] });
  assert.equal(causesPourComparaison(await m.depot.etatLire(PROPOSEES), AN, l).code, 'ecrites-illisibles'); // une proposition passée à la place des validées
  ok(await m.valider(['D1']), ['D1']); assert.deepEqual(causesPourComparaison(await m.range(), AN, l).causes.map((c) => c.id), ['D1']);
});

test('valider : le texte de la base est écrit, jamais celui du corps ; une seule clé ; journal du serveur sans détail', async () => {
  const m = await monde(), b = await m.demande(['D1']), r = await m.poste({ ...b, motif: 'pirate', causes: [{ ...b.causes[0], motif: 'pirate', lignes: [], auteur: 'pirate' }] }); ok(r, ['D1']);
  const apres = { empreinte: empreinteCause(D1), le: QUAND, auteur: 'utilisateur', cause: D1 };
  assert.deepEqual(await m.range(), { version: VERSION_ECRITES, an: AN, causes: { D1: apres }, historique: [{ le: QUAND, id: 'D1', avant: null, apres }] });
  assert.equal(r.dit, 'fec-causes valider ok 1'); assert.deepEqual((await m.depot.etatLire(PROPOSEES)).causes, [D1, D2]);
  const v = await m.vue(); assert.deepEqual([v.comptes, v.lignes_controlees, v.an], [{ a_voir: 1, validees: 1 }, false, AN]); assert.deepEqual(v.proposees[0].validee, { le: QUAND, empreinte: apres.empreinte }); assert.equal(v.proposees[0].a_revoir, false);
  assert.equal((await m.appel()).dit, 'fec-causes a-jour 2 0');
});

test('même ligne citée deux fois : dans la même demande rien n’est écrit ; après une première validation la seconde est refusée', async () => {
  const D3 = { ...D1, id: 'D3', motif: 'autre motif sur la même ligne' }, m = await monde([D1, D2, D3]);
  await refuse(m, await m.demande(['D2', 'D1', 'D3']), 409, 'ligne-deja-citee', 'D3'); assert.equal(await m.range(), null);
  ok(await m.valider(['D1', 'D2']), ['D1', 'D2']); await refuse(m, await m.demande(['D3']), 409, 'ligne-deja-citee', 'D3');
  ok(await m.annuler(['D1']), ['D1']); ok(await m.valider(['D3']), ['D3']);
});

test('plusieurs causes d’un geste, une changée depuis l’affichage : rien d’écrit, la cause en faute est nommée', async () => {
  const m = await monde(), b = await m.demande(['D1', 'D2']); await m.charger([D1, { ...D2, motif: 'motif corrigé depuis par Claude' }]);
  await refuse(m, b, 409, 'proposition-changee', 'D2'); assert.equal(await m.range(), null);
  await m.charger([D1]); await refuse(m, b, 409, 'proposition-retiree', 'D2');
});

test('proposition modifiée, retirée ou illisible après la validation : la copie validée sert toujours, montrée à revoir ou partie, annulable', async () => {
  const m = await monde([D1]), l = lignesActuelles(DOUBLE.j, DOUBLE.k); ok(await m.valider(['D1']), ['D1']);
  const sert = async () => assert.equal(causesPourComparaison(await m.range(), AN, l).causes[0].motif, D1.motif);
  const neuve = { ...D1, motif: 'motif corrigé depuis par Claude' }; await m.charger([neuve]);
  let v = await m.vue(); assert.deepEqual([v.proposees[0].a_revoir, v.comptes], [true, { a_voir: 1, validees: 0 }]); await sert();
  ok(await m.valider(['D1']), ['D1']); assert.equal((await m.range()).causes.D1.cause.motif, neuve.motif); assert.equal((await m.range()).historique.length, 2);
  await m.charger([]); v = await m.vue(); assert.deepEqual(v.partis.map((/** @type {any} */ x) => [x.id, x.etat, x.cause.motif]), [['D1', 'retiree', neuve.motif]]);
  await m.charger([{ ...neuve, type: 'cle' }]); assert.equal((await m.vue()).partis[0].etat, 'illisible');
  await m.depot.etatEcrire(PROPOSEES, 'x'); v = await m.vue(); assert.deepEqual([v.code, v.proposees, v.comptes, v.partis[0].etat], ['propositions-illisibles', null, null, 'propositions']);
  ok(await m.annuler(['D1']), ['D1']); assert.deepEqual((await m.range()).causes, {});
});

test('annuler, valider de nouveau, double appui : dernier état seul, historique complet, rien d’écrit deux fois', async () => {
  const m = await monde(), b = await m.demande(['D1']); ok(await m.poste(b), ['D1']); ok(await m.poste(b), []); // réponse perdue, même demande
  const a = await m.demande(['D1'], true); ok(await m.poste(a), ['D1']); ok(await m.poste(a), []); ok(await m.annuler(['D2']), []);
  ok(await m.valider(['D1'], { maintenant: () => TARD }), ['D1']); const r = await m.range(); assert.equal(r.causes.D1.le, TARD); assert.deepEqual(r.historique.map((/** @type {any} */ h) => [!!h.avant, !!h.apres]), [[false, true], [true, false], [false, true]]);
});

test('onglet ancien : la validation plus récente est gardée ; deux appareils, deux causes : les deux gardées', async () => {
  const m = await monde(), vieux = await m.demande(['D1'], true); ok(await m.valider(['D1']), ['D1']); await refuse(m, vieux, 409, 'choix-change', 'D1');
  const neuve = { ...D1, motif: 'motif corrigé depuis par Claude' }; await m.charger([neuve, D2]); await refuse(m, { causes: [{ id: 'D1', empreinte: empreinteCause(neuve), vu: null }] }, 409, 'choix-change', 'D1');
  const n = await monde(), [a, b] = [await n.demande(['D1']), await n.demande(['D2'])];
  await Promise.all([n.poste(a), n.poste(b)]).then((rs) => rs.forEach((r) => assert.equal(r.s, 200))); assert.deepEqual(Object.keys((await n.range()).causes).sort(), ['D1', 'D2']);
});

test('demande illisible ou année illisible : 400, rien lu ; un nom d’objet n’est jamais une cause validée', async () => {
  const m = await monde(), e = espion(m.depot), q = (/** @type {any} */ id) => ({ id, empreinte: 'x', vu: null });
  for (const b of [null, [], {}, { causes: [] }, { causes: 'D1' }, { causes: [q('D1'), q('D1')] }, { causes: Array.from({ length: 61 }, (_, i) => q(`D${i}`)) }, { causes: [q(7)] }, { causes: [q('')] }, { causes: [q('calcul|D1')] }, { causes: [q('__proto__')] }, { causes: [{ id: 'D1', vu: null }] }, { causes: [{ id: 'D1', empreinte: 'x' }] }, { causes: [q('D1')], annuler: 'oui' }, { causes: [q('D1')], annuler: true }, { causes: [{ id: 'D1', empreinte: 'x', vu: { le: 1 } }] }]) await refuse(m, b, 400, 'demande-illisible', null, { depot: e.depot });
  for (const an of ['', '&an=', '&an=20311', '&an=abc', '&an=1999']) for (const method of ['GET', 'POST']) { const r = await m.appel({ url: `/api/home?op=fec-causes${an}`, method, body: await m.demande(['D1']) }, { depot: e.depot }); assert.deepEqual([r.s, r.c.code], [400, 'annee-illisible']); }
  assert.deepEqual(e.lues, []);
  ok(await m.annuler(['constructor']), []); await refuse(m, { causes: [q('constructor')] }, 409, 'proposition-retiree', 'constructor'); assert.equal((await m.appel({ method: 'PUT' })).s, 405);
});

test('validées illisibles ou d’une autre année : dites, jamais écrasées, aucune cause rendue', async () => {
  const bon = ecritesDe([D1]), l = lignesActuelles(DOUBLE.j, DOUBLE.k); assert.equal(lireEcrites(bon, AN).ok, true);
  for (const v of ['x', { ...bon, an: 2030 }, { ...bon, version: 'autre' }, { ...bon, historique: null }, { ...bon, historique: [{ le: QUAND }] }, { ...bon, causes: { D2: bon.causes.D1 } }, { ...bon, causes: { D1: { ...bon.causes.D1, auteur: 'claude' } } }, { ...bon, causes: { D1: { ...bon.causes.D1, cause: { ...D1, type: 'cle' } } } }]) {
    const m = await monde(); await m.depot.etatEcrire(ECRITES, v); const vue = await m.vue(); assert.deepEqual([vue.code, vue.proposees, vue.comptes], ['ecrites-illisibles', null, null]);
    for (const annuler of [false, true]) await refuse(m, { causes: [{ id: 'D1', ...(annuler ? {} : { empreinte: empreinteCause(D1) }), vu: null }], ...(annuler ? { annuler } : {}) }, 500, 'ecrites-illisibles');
    assert.deepEqual(causesPourComparaison(v, AN, l), { ok: false, code: 'ecrites-illisibles', causes: [], a_revoir: [] });
  }
});

test('journal ou FEC absent, illisible ou en double : aucune cause rendue, code dit', () => {
  const { j, k } = DOUBLE;
  for (const [x, y, code] of /** @type {[any, any, string][]} */ ([[null, k, 'journal-illisible'], [{ erreur: 'x' }, k, 'journal-illisible'], [{ ...j, ecritures: [] }, k, 'journal-illisible'], [{ ...j, ecritures: [...j.ecritures, j.ecritures[0]] }, k, 'journal-illisible'], [{ ...j, ecritures: [{ source: 'a' }] }, k, 'journal-illisible'], [j, null, 'fec-illisible'], [j, [], 'fec-illisible'], [j, [...k, null], 'fec-illisible'], [j, [...k, k[0]], 'fec-illisible'], [j, [...k, { ...k[0], cle: 'z', date: 'hier' }], 'fec-illisible']])) {
    assert.deepEqual(causesPourComparaison(ecritesDe([D1]), AN, lignesActuelles(x, y)), { ok: false, code, causes: [], a_revoir: [] });
  }
});

test('aucune proposition rangée : la vue le dit, valider = 409', async () => {
  const m = await monde(null), v = await m.vue(); assert.deepEqual([v.code, v.proposees, v.partis, v.comptes], ['propositions-absentes', null, [], null]);
  await refuse(m, { causes: [{ id: 'D1', empreinte: 'x', vu: null }] }, 409, 'propositions-absentes'); await m.depot.etatEcrire(PROPOSEES, 'x'); await refuse(m, { causes: [{ id: 'D1', empreinte: 'x', vu: null }] }, 409, 'propositions-illisibles');
});

test('pannes : lecture ratée 503, sauvegarde 423, écriture concurrente recontrôlée puis 503, réponse perdue cherchée dans l’historique', async () => {
  const m = await monde(), b = await m.demande(['D1']), rate = async () => { throw new Error('panne'); };
  const muet = espion(m.depot, { etatLireMaj: rate }).depot; assert.equal((await m.appel({}, { depot: muet })).s, 503); await refuse(m, b, 503, 'lecture-ratee', null, { depot: muet });
  await refuse(m, b, 423, 'sauvegarde', null, { porte: rate }); let n = 0;
  await refuse(m, b, 503, 'occupe', null, { depot: espion(m.depot, { etatEcrireSi: async () => { n++; return false; } }).depot }); assert.equal(n, 5);
  await refuse(m, b, 503, 'ecriture-ratee', null, { depot: espion(m.depot, { etatEcrireSi: rate }).depot });
  // une autre validation passe entre la lecture et l'écriture : recontrôlé
  let gene = true; const vole = espion(m.depot, { etatEcrireSi: async (/** @type {string} */ c, /** @type {any} */ v, /** @type {any} */ maj) => { if (gene) { gene = false; await m.depot.etatEcrire(ECRITES, ecritesDe([D2])); } return /** @type {any} */ (m.depot).etatEcrireSi(c, v, maj); } }).depot;
  ok(await m.poste(b, { depot: vole }), ['D1']); assert.deepEqual(Object.keys((await m.range()).causes).sort(), ['D1', 'D2']);
  const p = await monde(), perdu = espion(p.depot, { etatEcrireSi: async (/** @type {any[]} */ ...x) => { await /** @type {any} */ (p.depot).etatEcrireSi(...x); throw new Error('réponse perdue'); } }).depot; ok(await p.valider(['D1', 'D2'], { depot: perdu }), ['D1', 'D2']); assert.equal((await p.range()).historique.length, 2);
});

test('seule la personne connectée valide : robot, session de lecture, robot d’écran et inconnu refusés avant toute lecture', async () => {
  const m = await monde(), e = espion(m.depot); await refuse(m, await m.demande(['D1']), 401, 'login', null, { depot: e.depot, isLoggedIn: () => false }); await refuse(m, await m.demande(['D1']), 401, 'login', null, { depot: e.depot, isLoggedIn: undefined }); assert.deepEqual(e.lues, []);
  const env = { ...process.env }, reglages = ['APP_PASSWORD', 'NOTION_TOKEN', 'ROBOT_LECTURE', 'CRON_SECRET'], url = `/api/home?op=fec-causes&an=${AN}`, query = { op: 'fec-causes', an: String(AN) }; for (const k of reglages) process.env[k] = k.repeat(4);
  try {
    const vrai = async (/** @type {string} */ method, /** @type {any} */ headers) => { /** @type {any} */ const res = { statusCode: 0, setHeader() {}, end() {} }; await opFecCauses({ url, method, headers, query, body: { causes: [] } }, res, { send, guard, isLoggedIn, depot: e.depot, porte: async () => {} }); return res.statusCode; };
    const lecture = `qg_lecture=${createHmac('sha256', 'ROBOT_LECTURE'.repeat(4)).update('mon-qg-lecture-v1').digest('hex')}`, ecran = cookieEcran([process.env.NOTION_TOKEN || '', process.env.APP_PASSWORD || '']).split(';')[0];
    for (const h of [{}, { cookie: lecture }, { cookie: ecran }, { authorization: `Bearer ${'CRON_SECRET'.repeat(4)}` }, { authorization: `Bearer ${'APP_PASSWORD'.repeat(4)}` }]) assert.equal(await vrai('POST', h), 401, JSON.stringify(h));
    assert.equal(await vrai('GET', {}), 401); for (const cookie of [lecture, ecran]) assert.equal(await vrai('GET', { cookie }), 403); assert.deepEqual(e.lues, []);
    let cookie = ''; setSessionCookie({ setHeader: (/** @type {string} */ _n, /** @type {string} */ v) => { cookie = v.split(';')[0]; } });
    for (const [headers, statut] of /** @type {[any, number][]} */ ([[{ cookie }, 400], [{}, 401]])) { let corps = ''; const res = { statusCode: 0, setHeader() {}, end(/** @type {string} */ c) { corps = c; } }; await home({ url, method: 'POST', headers, query, body: {} }, res); assert.equal(res.statusCode, statut); assert.equal(JSON.parse(corps).code, statut === 400 ? 'demande-illisible' : 'login'); }
  } finally { for (const k of reglages) { if (env[k] === undefined) delete process.env[k]; else process.env[k] = env[k]; } }
});

// Lot 63h2 : achat compté par le cabinet en charge et en immobilisation
/** appli : l'achat une fois (charge) ; cabinet : immobilisation K1 et charge K2 */
const immo = achat(4000, '218400'), charge = achat(4000, '614000');
const DEUX = (/** @type {any} */ appli = {}, /** @type {any} */ cab = {}) => ({ j: journalDe({ autre: AUTRE, f1: ['2031-03-01', charge], ...appli }), k: fecDe({ autre: AUTRE, K1: ['2031-03-10', immo], K2: ['2031-03-01', charge], ...cab }) });
const avecJumelles = (/** @type {string} */ id, /** @type {string[]} */ citees, /** @type {string[]} */ jumelles, /** @type {any} */ e = DEUX()) => P(id, 'charge-et-immobilisation', citees, e, { jumelles: P('x', 'double', jumelles, e).lignes });
const CI = avecJumelles('CI', paire('K1'), ['cabinet:K2.0']);

test('charge et immobilisation chez le cabinet : validée, donnée à la comparaison avec ses jumelles, admise', async () => {
  const e = DEUX(), m = await monde([CI]); ok(await m.valider(['CI']), ['CI']);
  const r = causesPourComparaison(await m.depot.etatLire(ECRITES), AN, lignesActuelles(e.j, e.k)); assert.deepEqual([r.a_revoir, r.causes[0].jumelles], [[], ['cabinet:K2.0']]);
  const c = compare(e, r.causes); assert.deepEqual([c.causes_refusees, compte(c, '218400').sans_cause.nombre, compte(c, '614000').sans_cause.nombre], [[], 0, 0]);
  assert.equal(Object.hasOwn(pour([D1], DOUBLE).causes[0], 'jumelles'), false); // les autres causes sortent comme avant
});

test('jumelle changée, absente ou annulée par le cabinet : la cause entière est à revoir', () => {
  const vu = (/** @type {any} */ e, c = CI) => { const r = pour([c], e); assert.equal(r.causes.length + r.a_revoir.length, 1); return revoir(r).CI; };
  assert.equal(vu(DEUX()), undefined);
  assert.equal(vu(DEUX({}, { K2: ['2031-03-01', achat(4001, '614000')] })), 'ligne changée'); assert.equal(vu(DEUX({}, { K2: ['2031-03-02', charge] })), 'ligne changée');
  const { k, j } = DEUX(); assert.equal(vu({ j, k: k.filter((l) => !l.cle.startsWith('K2')) }), 'ligne absente');
  // reclassement par une opération diverse : une seule inscription reste
  const od = /** @type {Jambe[]} */ ([['218400', 4000, 0], ['614000', 0, 4000]]), K3 = ['2031-12-31', [['614000', 0, 4000], [EXPLOITANT, 4000, 0]]];
  assert.equal(vu(DEUX({}, { K3 })), 'jumelle annulée'); assert.equal(vu(DEUX({}, { K1: ['2031-03-10', immo], K3: ['2031-12-31', od] })), 'jumelle annulée');
  // une autre charge du même montant, annulée : la jumelle reste ; deux charges dont les deux annulées : non
  assert.equal(vu(DEUX({}, { K3, K4: ['2031-04-01', charge] })), undefined); assert.equal(vu(DEUX({}, { K3, K4: ['2031-04-01', charge], K5: K3 })), 'jumelle annulée');
  // la ligne citée annulée, ou inscrite par l'appli à sa place
  assert.equal(vu(DEUX({}, { K3: ['2031-12-31', [['218400', 0, 4000], [EXPLOITANT, 4000, 0]]] })), 'contrepartie apparue');
  assert.equal(vu(DEUX({ f1: ['2031-03-01', immo] })), 'contrepartie apparue');
  // l'appli a les deux : c'est son erreur, et c'est dit
  assert.equal(vu(DEUX({ f2: ['2031-03-10', immo] })), 'charge et immobilisation dans l’appli');
  assert.equal(vu(DEUX({ f2: ['2031-03-10', immo], f3: ['2031-04-10', [['614000', 0, 4000], [EXPLOITANT, 4000, 0]]] })), 'contrepartie apparue');
});

test('un autre achat du même montant, inscrit des deux côtés : la cause tient, ce n’est pas une erreur de l’appli', () => {
  const autreImmo = ['2031-06-10', immo], autreCharge = ['2031-04-01', charge];
  assert.deepEqual(revoir(pour([CI], DEUX({ f2: autreImmo }, { K3: autreImmo }))), {});
  const e = DEUX({ f1: ['2031-03-10', immo] }), INV = avecJumelles('INV', paire('K2'), ['cabinet:K1.0'], e);
  assert.deepEqual(revoir(pour([INV], DEUX({ f1: ['2031-03-10', immo], f2: autreCharge }, { K3: autreCharge }))), {});
});

test('deux causes à jumelles identiques : une annulation du cabinet met les deux à revoir', () => {
  const cab = { K3: ['2031-03-11', immo], K4: ['2031-03-02', charge] }, e = DEUX({}, cab), A = avecJumelles('A', paire('K1'), ['cabinet:K2.0'], e), B = avecJumelles('B', paire('K3'), ['cabinet:K4.0'], e);
  assert.deepEqual(revoir(pour([A, B], e)), {});
  assert.deepEqual(revoir(pour([A, B], DEUX({}, { ...cab, K5: ['2031-12-31', [['614000', 0, 4000], [EXPLOITANT, 4000, 0]]] }))), { A: 'jumelle annulée', B: 'jumelle annulée' });
});

test('jumelles illisibles, ou sur un autre type : proposition comptée, jamais validable ; dans l’empreinte', async () => {
  const j = CI.jumelles, faux = [undefined, null, [], {}, j[0], [null], [...j, ...j], [{ ...j[0], compte: 'x' }], [{ ...j[0], debit: 1.5 }], [{ ...j[0], cle: 'appli:f1#0' }], [CI.lignes[0]]];
  for (const jumelles of faux) { const p = lireProposees(rangees([{ ...CI, jumelles }]), AN); assert.deepEqual([p.ok && p.causes.length, p.ok && p.illisibles], [0, 1], JSON.stringify(jumelles)); }
  for (const jumelles of [j, [], null]) assert.equal(/** @type {any} */ (lireProposees(rangees([{ ...D1, jumelles }]), AN)).illisibles, 1);
  assert.notEqual(empreinteCause(CI), empreinteCause({ ...CI, jumelles: [{ ...j[0], date: '2031-03-02' }] }));
});

test('jumelle déjà prise par une autre cause validée, ou l’inverse : 409, rien d’écrit', async () => {
  const inverse = avecJumelles('INV', paire('K2'), ['cabinet:K1.0']), e = DEUX({}, { K3: ['2031-03-12', immo] }), partage = avecJumelles('PAR', paire('K3'), ['cabinet:K2.0'], e), simple = P('SIM', 'double', paire('K2'), e);
  for (const [a, b] of [[CI, inverse], [CI, partage], [CI, simple], [simple, CI]]) {
    const m = await monde([a, b]); ok(await m.valider([a.id]), [a.id]); await refuse(m, await m.demande([b.id]), 409, 'ligne-deja-citee', b.id);
  }
});
