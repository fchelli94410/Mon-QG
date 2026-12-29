// Lot lmnp-fec-controle-2 (étape 77, f1 et f2) : FEC de contrôle LMNP tiré du journal rangé, forme seulement, jamais transmissible.
// Un test au moins par cas réel et par panne de docs/lancements/LOT-lmnp-fec-controle-2.json. Base en mémoire ; montants, dates,
// pièces et SIREN inventés ; numéros de comptes lus dans config/journal-entites.json (jamais écrits ici pour la banque et les intermédiaires).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { CLE_FORME, rangerFormeFec, cfgFormeLmnp } from '../api/_compta_fec_forme.js';
import { CLES } from '../api/_compta_journal_lmnp.js';
import { journalRange, RANGE_AVEC_ECRITURES } from '../compta/preuves/journal-message.js';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { opAutorisee } from '../api/_compta_acces.js';
import { creerFaits, stockageMemoire, cleFait, cleDoc, cleJeu, cleFin } from '../api/_faits.js';
import { depotMemoire } from '../api/_pieces.js';

const JE = createRequire(import.meta.url)('../config/journal-entites.json'), LM = JE.lmnp;
const AN = 2031, SIREN = '000000000', MAJ = '2032-05-20T01:00:00.000Z', VF = 'fec-v1'; // inventé
const BQ = Object.values(LM.comptes), INT = Object.values(LM.intermediaires), CODE = (k) => LM.journaux[k].code, B1 = Object.keys(LM.journaux)[0], B2 = Object.keys(LM.journaux)[1];
const L = (compte, m) => ({ compte, aux: null, debit: m > 0 ? m : 0, credit: m < 0 ? -m : 0, statut: 'prouve' });
const E = (journal, n, date, lignes, origine) => ({ journal, num: `${journal}-${String(n).padStart(6, '0')}`, date, piece: `P${n}`, lib: 'ZORGLUB', source: 's', origine, lignes });
const D = (m) => `${AN}-${m}`;
/** journal LMNP inventé : AN, deux banques, passage, carte, prêts, OD au 31/12 */
const ECRITURES = () => [
  E(LM.ouverture.code, 1, D('01-01'), [L('213000', 5000), L(LM.exploitant, -5000)], 'ouverture'),
  E(CODE(B1), 1, D('02-03'), [L('627000', 300), L(BQ[0], -300)], 'banque'),
  E(CODE(B2), 1, D('03-04'), [L(INT[0], 700), L(BQ[1], -700)], 'banque'),
  E(LM.passage.code, 1, D('03-05'), [L(BQ[1], 100), L(BQ[0], -100)], 'passage'),
  E(LM.journal_carte.code, 1, D('04-06'), [L('606000', 50), L(LM.carte, -50)], 'carte'),
  E(LM.journal_prets.code, 1, D('05-07'), [L('661900', 20), L('164000', -20)], 'pret'),
  E('OD', 1, D('12-31'), [L(LM.attente, 10), L(LM.virement_interne, -10)], 'od')
];
/** faits du FEC N-1 au format fec-v1 (aucun libellé de compte) */
const FA = (compte, m, n = 1) => ({ journal_fec: 'AN', date: `${AN - 1}-12-31`, compte_fec: compte, reference: 'x', libelle_imprime: 'x', montant: Math.abs(m), sens_fec: m > 0 ? 'D' : m < 0 ? 'C' : null, champs: { ecriture_num: String(n), piece_date: null, debit: m > 0 ? m : 0, credit: m < 0 ? -m : 0 } });
const AVANT = () => [FA('213000', 5000), FA(LM.exploitant, -5000)];
const H = (c) => c.repeat(64);
let tour = 0;
async function jeu(faits, mot, an, valeur) { const cle = cleJeu(mot, an, valeur); await faits.ajouter([[cle, valeur], [cleFin(mot, an, new Date(Date.UTC(2026, 0, 2, 0, 0, tour++))), { jeu: cle, version_code: 'x' }]]); return cle; }
/** groupe de clés du journal LMNP sous un même calcul */
async function groupe(depot, journal, { calcul = 'c1', fecPrec, a = null, cases = undefined } = {}) {
  const [k0, k1, k2] = CLES(AN), tete = { an: AN, maj: MAJ, calcul, sources: { fec_precedent: fecPrec ?? null } };
  await depot.etatEcrire(k0, { ...tete, ...(a || { journal }) }); await depot.etatEcrire(k1, { ...tete, comparaison: {} }); await depot.etatEcrire(k2, cases === undefined ? { ...tete, cases: [] } : cases);
}
async function base(o = {}) {
  const depot = depotMemoire([]), faits = creerFaits(stockageMemoire()); depot.faits = faits;
  let fecCle = null;
  if (o.avant !== null) {
    const doc = cleDoc(H('e'), VF), l = o.avant || AVANT();
    await faits.ajouter([[doc, { nom: 'fec.txt', sources: ['x'], modifie: null, pages: null, origine: 'tableur', version_code: VF, texte_sha: H('e') }], ...l.map((v, i) => [cleFait({ type: 'fec', sha: H('e'), position: i, version: VF }), { ...v, texte_sha: H('e') }])]);
    fecCle = await jeu(faits, 'fec', AN - 1, { doc, lignes: o.lignes ?? l.length });
  }
  if (o.journal !== null) await groupe(depot, o.journal || { ecritures: ECRITURES() }, { fecPrec: o.fecPrec === undefined ? fecCle : o.fecPrec });
  return { depot, faits, fecCle };
}
const lancer = (b, d = {}, an = AN) => rangerFormeFec(an, 'LMNP', { depot: b.depot, faits: b.faits, porte: async () => {}, maintenant: () => MAJ, siren: SIREN, ...d });
const lu = (b) => b.depot.etatLire(CLE_FORME('LMNP', AN));
const nb = (es, f) => es.flatMap((e) => e.lignes.map((y) => [e, y])).filter(([e, y]) => f(e, y)).length;
const REPRISE = new Set(Object.keys(cfgFormeLmnp().reprise)), SANS_DATE = new Set(['passage', 'carte', 'pret', 'od']);

test('cas 1 : le cas réel — trois erreurs exactement, brouillard jamais transmissible, sans SIREN : fec-nom en plus', async () => {
  const b = await base(), r = await lancer(b), v = await lu(b), es = ECRITURES();
  assert.equal(CLE_FORME('LMNP', AN), `base-fec-forme:lmnp:${AN}`);
  assert.equal(r.ok, true); assert.equal(r.deja, false); assert.equal(r.statut, 'forme-en-erreur'); assert.equal(r.transmissible, false); assert.equal(r.ordre_validation, 'non-verifiable');
  assert.equal(r.ecritures, es.length); assert.equal(r.lignes, nb(es, () => true));
  // lot fec-libelles-lmnp-1 : comptes de Mon QG (reprise) = libellé de config (libelle-propre) ; attente et virement interne = PCG (libelle-pcg)
  const PCGL = new Set([String(LM.attente), String(LM.virement_interne)]);
  assert.deepEqual(r.erreurs, { 'date-piece-non-rangee': nb(es, (e) => SANS_DATE.has(e.origine)), 'compte-sans-libelle': nb(es, (_e, y) => !REPRISE.has(y.compte) && !PCGL.has(y.compte)) });
  assert.equal(r.dits['libelle-propre'], nb(es, (_e, y) => REPRISE.has(y.compte)));
  assert.deepEqual(v.forme, (({ ok: _o, deja: _d, ...x }) => x)(r)); assert.equal(v.entite, 'LMNP'); assert.equal(v.sources.journal, 'c1'); assert.equal(v.sources.fec_avant, b.fecCle);
  const s = await lancer(await base(), { siren: undefined }); assert.equal(s.erreurs['fec-nom'], 1); // plan-comptable-lmnp.json › siren null
});

test('cas 2 et 15 : même journal = déjà rangé, rien écrit ; journal recalculé = réécrit', async () => {
  const b = await base(); await lancer(b);
  let n = 0; const e = b.depot.etatEcrire.bind(b.depot); b.depot.etatEcrire = async (k, x) => { n++; return e(k, x); };
  assert.equal((await lancer(b)).deja, true); assert.equal(n, 0);
  b.depot.etatEcrire = e; await groupe(b.depot, { ecritures: ECRITURES().slice(0, 3) }, { calcul: 'c2', fecPrec: b.fecCle });
  const r = await lancer(b); assert.equal(r.deja, false); assert.equal(r.ecritures, 3); assert.equal((await lu(b)).sources.journal, 'c2');
});

test('cas 3 et 26 : journal en erreur ou sans écriture : journal-illisible rangé à la place de l\'ancienne forme', async () => {
  for (const a of [{ erreur: 'journal-en-erreur' }, { journal: { ecritures: [] } }, { journal: { ecritures: [{ lignes: [null] }] } }]) {
    const b = await base(); await lancer(b); await groupe(b.depot, null, { calcul: 'c9', fecPrec: b.fecCle, a });
    assert.deepEqual(await lancer(b), { ok: false, code: 'journal-illisible' }); const v = await lu(b); assert.equal(v.erreur, 'journal-illisible'); assert.equal(v.forme, undefined);
  }
});

test('cas 4, 5 et 23 : groupe absent = journal-absent sans rien écrire ; effacé après une forme = journal-illisible ; absence partielle = journal-incomplet', async () => {
  let b = await base({ journal: null }); assert.deepEqual(await lancer(b), { ok: true, code: 'journal-absent' }); assert.equal(await lu(b), null);
  b = await base(); await lancer(b); for (const k of CLES(AN)) await b.depot.etatEcrire(k, null);
  assert.equal((await lancer(b)).code, 'journal-illisible'); assert.equal((await lu(b)).forme, undefined);
  b = await base(); await b.depot.etatEcrire(CLES(AN)[0], null); assert.deepEqual(await lancer(b), { ok: false, code: 'journal-incomplet' }); assert.equal((await lu(b)).erreur, 'journal-incomplet');
});

test('cas 18 et 19 : groupe coupé (cases à calcul null, autre calcul, journal sans calcul) = journal-incomplet, jamais une forme', async () => {
  const essais = [
    async (b) => b.depot.etatEcrire(CLES(AN)[2], { an: AN, maj: MAJ, calcul: null }),
    async (b) => b.depot.etatEcrire(CLES(AN)[1], { an: AN, calcul: 'autre', comparaison: {} }),
    async (b) => { const v = await b.depot.etatLire(CLES(AN)[0]); delete v.calcul; await b.depot.etatEcrire(CLES(AN)[0], v); },
    async (b) => { for (const k of CLES(AN)) { const v = await b.depot.etatLire(k); await b.depot.etatEcrire(k, { ...v, calcul: null }); } }
  ];
  for (const casse of essais) { const b = await base(); await lancer(b); await casse(b); assert.deepEqual(await lancer(b), { ok: false, code: 'journal-incomplet' }); assert.equal((await lu(b)).forme, undefined); }
});

test('cas 6 : code de journal inconnu de la config : journal-sans-libelle compté, écriture gardée', async () => {
  const es = ECRITURES(); es.push(E('ZQ', 1, D('12-31'), [L('627000', 5), L(LM.attente, -5)], 'od'));
  const r = await lancer(await base({ journal: { ecritures: es } })); assert.equal(r.erreurs['journal-sans-libelle'], 2); assert.equal(r.ecritures, es.length);
});

test('cas 7 et 16 : FEC N-1 absent : a-nouveaux-non-verifiables seulement si aucun AN ; reprise = libelle-a-verifier ; 108, 471, 580 sans libellé', async () => {
  const es = ECRITURES().slice(1), r = await lancer(await base({ avant: null, journal: { ecritures: es } }));
  // lot fec-libelles-lmnp-1 : reprise = libellé de config (libelle-propre), 471 et 580 = PCG (libelle-pcg), 108 seul sans libellé
  const PCGL = new Set([String(LM.attente), String(LM.virement_interne)]);
  assert.equal(r.erreurs['a-nouveaux-non-verifiables'], 1); assert.equal(r.erreurs['libelle-a-verifier'], undefined);
  assert.equal(r.erreurs['compte-sans-libelle'], nb(es, (_e, y) => !REPRISE.has(y.compte) && !PCGL.has(y.compte)));
  assert.deepEqual(r.dits, { 'libelle-propre': nb(es, (_e, y) => REPRISE.has(y.compte)), 'libelle-pcg': nb(es, (_e, y) => PCGL.has(y.compte)) });
  for (const c of [...BQ, ...INT, LM.carte]) assert.ok(REPRISE.has(c), c);
  for (const c of [LM.exploitant, LM.attente, LM.virement_interne]) assert.ok(!REPRISE.has(c), c);
  const nomme = (/** @type {string} */ c) => { const x = FA(c, 0); return { ...x, champs: { ...x.champs, compte_lib: 'AUTRE CHOSE CHEZ LE CABINET' } }; }; // lot FCI-71e (relecture) : libellé lu au FEC N-1
  const cab = await lancer(await base({ avant: [...AVANT(), nomme(BQ[0]), nomme(INT[0])] })); // même numéro chez le cabinet : jamais emprunté
  assert.equal(cab.dits['libelle-correspondance'], undefined);
  assert.equal(cab.erreurs['libelle-a-verifier'], undefined); // lot fec-libelles-lmnp-1 : libellé de Mon QG, le cabinet en lit un autre : alerte
  assert.equal(cab.alertes['libelles-differents'], nb(ECRITURES(), (_e, y) => y.compte === BQ[0] || y.compte === INT[0]));
});

test('cas 8 et 24 : FEC N-1 partiel ou faux : fec-avant-illisible rangé', async () => {
  for (const o of [{ avant: [] }, { lignes: 3 }]) { const b = await base(o); assert.deepEqual(await lancer(b), { ok: false, code: 'fec-avant-illisible' }, JSON.stringify(o)); assert.equal((await lu(b)).erreur, 'fec-avant-illisible'); }
  // la base des faits refuse déjà les non-entiers : lecture truquée, comme une base abîmée
  const b = await base(), vrai = { jeu: b.faits.jeuActif.bind(b.faits), doc: b.faits.faitsDuDoc.bind(b.faits) };
  const truque = (lignes, credit) => ({ ...b.faits, jeuActif: async (m, a) => { const j = await vrai.jeu(m, a); return j && m === 'fec' ? { ...j, valeur: { ...j.valeur, lignes: lignes ?? j.valeur.lignes } } : j; },
    faitsDuDoc: async (...x) => (await vrai.doc(...x)).map(([k, v], i) => [k, i || credit === undefined ? v : { ...v, champs: { ...v.champs, credit } }]) });
  for (const [l, c] of [[1.5, undefined], [undefined, 4999.5], [undefined, null], [undefined, Number.MAX_SAFE_INTEGER + 2]]) assert.equal((await lancer(b, { faits: truque(l, c) })).code, 'fec-avant-illisible', `${l} ${c}`); // inventé
});

test('cas 9 et 10 : SIREN nul = fec-nom ; date de pièce jamais remplacée par la date d\'écriture', async () => {
  const r = await lancer(await base(), { siren: null }); assert.equal(r.erreurs['fec-nom'], 1);
  const es = [E('OD', 1, D('12-31'), [L('627000', 5), L(LM.attente, -5)], 'od')], o = await lancer(await base({ journal: { ecritures: [ECRITURES()[0], ...es] } }));
  assert.equal(o.erreurs['date-piece-non-rangee'], 2);
});

test('cas 13 et 22 : FEC N-1 retiré ou redéposé après le journal : dit fec-avant-change, non bloquant ; fin vers un jeu perdu = fec-avant-illisible', async () => {
  let b = await base({ avant: null, fecPrec: 'jeu:fec:ancien' }), r = await lancer(b);
  assert.equal(r.ok, true); assert.equal(r.erreurs['a-nouveaux-non-verifiables'], undefined); assert.equal(r.dits['fec-avant-change'], 1); assert.equal((await lu(b)).sources.fec_avant, null);
  b = await base({ fecPrec: 'jeu:fec:ancien' }); r = await lancer(b); assert.equal(r.dits['fec-avant-change'], 1); assert.equal((await lu(b)).sources.fec_avant, b.fecCle);
  b = await base({ fecPrec: null }); assert.equal((await lancer(b)).dits['fec-avant-change'], 1); // journal sans FEC N-1, FEC présent maintenant
  b = await base(); assert.equal((await lancer(b)).dits['fec-avant-change'], undefined);
  const vrai = b.faits.jeuActif.bind(b.faits), perdu = { ...b.faits, jeuActif: async (m, a) => { if (m === 'fec') throw new Error(`fin x : jeu ${m} introuvable`); return vrai(m, a); } };
  assert.equal((await lancer(b, { faits: perdu })).code, 'fec-avant-illisible');
});

test('cas 17 : journal du moteur commun avec un 512 dans le FEC N-1 : AN refusés, a-nouveaux-absents seulement', async () => {
  const CFGC = { prets: [], quotesParts: {}, regles: [{ id: 'charge', sens: 'debit', categorie: { type: 'lmnp', compte: '627000', bien: 'b1' } }] };
  const ligne = { compte: B1, releve: 'r1', rang: 1, date: D('03-10'), montant: -300, libelle: 'BANQUE 1' }; // inventé
  const cl = [{ id: `${B1}|r1|1#0`, compte: B1, date: ligne.date, date_achat: null, montant: -300, regle: 'charge', type: 'lmnp', pcg: '627000', bien: 'b1', statut: 'classee', raison: null, journal_ok: true }];
  const avant = [FA(BQ[0], 900), FA(LM.exploitant, -900)];
  const j = journalLmnp({ an: AN, banque: [ligne], classement: cl, cfgClassement: CFGC, cfg: LM, ouvertures: avant.map((x) => ({ compte: x.compte_fec, debit: x.champs.debit, credit: x.champs.credit })), biensQuotePart: [] });
  assert.ok(Array.isArray(j.ecritures) && j.ecritures.length > 0, String(j.erreur)); assert.ok(!j.ecritures.some((e) => e.origine === 'ouverture'));
  const r = await lancer(await base({ avant, journal: j }));
  assert.equal(r.erreurs['a-nouveaux-absents'], 1); assert.equal(r.erreurs['a-nouveaux-non-verifiables'], undefined); assert.equal(r.dits['a-nouveaux-sans-objet'], undefined);
});

test('cas 12 : formefec permis au Journal et au Classement, refusé aux autres', () => {
  const ref = (w) => `x/y/.github/workflows/${w}@refs/heads/main`;
  for (const w of ['compta-journal.yml', 'compta-classement.yml']) assert.equal(opAutorisee('formefec', ref(w)), true, w);
  for (const w of ['compta-intermediaires.yml', 'compta-garde.yml', 'compta-archive.yml', 'recette.yml']) assert.equal(opAutorisee('formefec', ref(w)), false, w);
});

test('cas 14 et 25 : robot — liste à permettre, ordre après le message du journal et avant l\'ouverture, sinon une ligne sans ÉCART', () => {
  assert.deepEqual([...RANGE_AVEC_ECRITURES], ['moteur-faux', 'fec-en-erreur', 'comparaison-en-erreur']);
  for (const r of [{ ok: true }, { ok: true, deja: true }, ...RANGE_AVEC_ECRITURES.map((code) => ({ ok: false, code }))]) assert.equal(journalRange(r), true, JSON.stringify(r));
  for (const r of [null, undefined, 'ok', [], {}, { ok: false }, { ok: false, code: 'journal-en-erreur' }, { ok: false, code: 'entrees-changees' }, { ok: false, code: 'ecriture-ratee' }, { ok: false, code: 'lecture-ratee' }, { ok: 'true' }]) assert.equal(journalRange(r), false, JSON.stringify(r));
  const s = readFileSync('compta/preuves/classement.mjs', 'utf8'), m = s.indexOf('messageJournalLmnp(rjl)'), f = s.indexOf("formeFec(AN, 'LMNP', appli, console.log)"), o = s.indexOf('op=ouverturelmnp');
  assert.ok(m > 0 && f > m && o > f); assert.match(s, /if \(journalRange\(rjl\)\) bloquants \+= await formeFec\(AN, 'LMNP', appli, console\.log\);\n\s+else console\.log\(`forme du FEC LMNP \$\{AN\} non calculée : journal pas rangé juste à ce passage`\);/);
});

test('cas 20 : la config du journal LMNP est la même après l\'appel', async () => {
  const avant = structuredClone(LM); await lancer(await base()); cfgFormeLmnp(); assert.deepEqual(LM, avant);
});

test('cas 21 : 2 000 écritures en moins de 2 s, clé sous 2 Ko, aucun nombre à 6 chiffres ni montant dans la forme', async () => {
  const es = [ECRITURES()[0]]; for (let i = 1; i <= 2000; i++) es.push(E(CODE(B1), i, D(`${String(1 + (i % 12)).padStart(2, '0')}-01`), [L('627000', 987 + i), L(BQ[0], -(987 + i))], 'banque')); // inventé
  es.sort((a, b) => (a.origine === 'ouverture' ? -1 : b.origine === 'ouverture' ? 1 : a.date.localeCompare(b.date))); let n = 0; for (const e of es.slice(1)) e.num = `${e.journal}-${String(++n).padStart(6, '0')}`;
  const b = await base({ journal: { ecritures: es } }), t = Date.now(), r = await lancer(b), ms = Date.now() - t, v = await lu(b);
  assert.equal(r.ok, true); assert.ok(ms < 2000, `${ms} ms`); assert.ok(JSON.stringify(v).length < 2048, String(JSON.stringify(v).length));
  assert.doesNotMatch(JSON.stringify(v.forme), /\d{6}|ZORGLUB|987/);
});

test('pannes : lecture ratée sans rien écrire, porte fermée, écriture ratée ; année illisible', async () => {
  let b = await base(); await lancer(b);
  assert.deepEqual(await lancer(b, { faits: { ...b.faits, jeuActif: async () => { throw new Error('délai dépassé'); } } }), { ok: false, code: 'lecture-ratee' }); assert.ok((await lu(b)).forme);
  b = await base(); assert.equal((await lancer(b, { porte: async () => { throw new Error('non'); } })).code, 'ecriture-refusee');
  b.depot.etatEcrire = async () => { throw new Error('x'); }; assert.equal((await lancer(b)).code, 'ecriture-ratee');
  b = await base(); const e = b.depot.etatEcrire.bind(b.depot); b.depot.etatEcrire = async (k, x) => (k.startsWith('base-fec-forme') ? undefined : e(k, x)); assert.equal((await lancer(b)).code, 'ecriture-ratee');
  assert.equal((await lancer(b, {}, NaN)).code, 'annee-illisible'); assert.equal((await rangerFormeFec(AN, 'lmnp', { depot: (await base()).depot, faits: (await base()).faits, porte: async () => {}, siren: SIREN })).ok, true); // minuscules acceptées
});
