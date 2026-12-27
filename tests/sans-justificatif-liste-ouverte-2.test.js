// Lot liste-ouverte-2 (27/12/2026) : une nouvelle version du juge des pièces ne ferme plus la liste « Valider sans justificatif » tant que
// les verdicts rangés n'ont pas bougé ; totaux tus, choix rejugés au calcul suivant. Vrai calcul du journal, base en mémoire ; un essai au
// moins par cas et par panne de docs/lancements/LOT-liste-ouverte-2.json. Tout est inventé.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CLE_DECISIONS } from '../api/_compta_journal_lmnp.js';
import { VERSION_JEU_CLASSEMENT, empreinteConfig } from '../compta/faits/classement.js';
import { empreinteVerdicts, verdictsDeLaListe, verdictsDuJeu } from '../compta/faits/classement-verdicts.js';
import { VERSION_VERDICTS } from '../compta/preuves/verdicts.js';
import { AN, CFGC, D, MAJ, P, decider, idDe, monde } from './monde-sans-justificatif.js';

const CLE = `base-verdicts:${AN}`, options = { isLoggedIn: () => true, porte: async () => {}, maintenant: () => '2032-02-01T08:00:00.000Z' };
const changer = async (/** @type {any} */ m, /** @type {(v: any) => any} */ f) => { await m.depot.etatEcrire(CLE, f(structuredClone(await m.depot.etatLire(CLE)))); return m; };
const version = (/** @type {any} */ x) => (/** @type {any} */ v) => ({ ...v, version: x }), autre = version('verdicts-5');
const poste = async (/** @type {any} */ m, /** @type {any} */ b) => { const r = await m.appel({ method: 'POST', body: { an: AN, ...b } }, options); return [r.s, r.c.code]; };
const C = (/** @type {number} */ rang) => ({ ligne: idDe(rang), choix: 'compter', bien: 'b1', nature: 'internet', annee_charge: AN });
const etats = (/** @type {any} */ v) => v.decisions.map((/** @type {any} */ d) => [d.id, d.etat, d.code]);
const ouverte = (/** @type {any} */ v) => { assert.deepEqual([v.a_jour, v.code, v.charges, v.attente], [false, 'appli-mise-a-jour', null, null]); assert.ok(Array.isArray(v.depenses)); return v; };
const fermee = (/** @type {any} */ v, code = 'a-recalculer') => assert.deepEqual([v.a_jour, v.code, v.depenses, v.charges, v.attente], [false, code, null, null, null]);
/** le juge et le classement repassent : ligne 1 jugée par le verdict donné */
const rejuger = async (/** @type {any} */ m, /** @type {any} */ verdict, /** @type {any} */ ligne) => {
  const vs = m.vs.map((/** @type {any} */ v) => (v.ligne === idDe(1) ? { ...v, ...verdict } : v)), lignes = m.us.map((/** @type {any} */ u) => (u.id === idDe(1) ? { ...u, ...ligne } : u));
  await m.depot.etatEcrire(CLE, { maj: MAJ, banque_maj: MAJ, version: VERSION_VERDICTS, verdicts: vs });
  return () => m.jeu('classement', AN, { version_code: VERSION_JEU_CLASSEMENT, config_sha: empreinteConfig(CFGC), verdicts_sha: empreinteVerdicts(vs), lignes }, '2026-02-02');
};

test('verdicts d\'une version plus ancienne ou plus récente : mêmes dépenses et recherches qu\'avant, totaux tus ; calcul refait = comme avant', async () => {
  const m = await monde({ lignes: [P(1, -3490), P(2, -1250), P(3, -700, { verdict: { pieces: ['p'] } })] }), avant = await m.vue(); assert.equal(avant.a_jour, true);
  for (const x of ['verdicts-5', 'verdicts-99']) {
    await changer(m, version(x)); const v = ouverte(await m.vue()); assert.deepEqual([v.depenses, v.biens, v.natures, v.reserves], [avant.depenses, avant.biens, avant.natures, avant.reserves]);
    assert.equal(v.depenses.find((/** @type {any} */ d) => d.id === idDe(3)).code, 'papier-possible'); assert.deepEqual(await poste(m, C(3)), [400, 'papier-possible']);
    await changer(m, version(VERSION_VERDICTS)); assert.equal((await m.calculer()).ok, true); assert.deepEqual(await m.vue(), avant);
  }
});

test('valider, ne pas compter, annuler : enregistrés, « pas-calculee », aucun total', async () => {
  const m = await changer(await monde({ lignes: [P(1, -3490), P(2, -1250), P(3, -990)] }), autre);
  assert.deepEqual(await poste(m, C(1)), [200, null]); assert.deepEqual(await poste(m, { ligne: idDe(2), choix: 'ne-pas-compter' }), [200, null]);
  let v = ouverte(await m.vue()); assert.deepEqual(etats(v), [[idDe(1), 'pas-calculee', null], [idDe(2), 'pas-calculee', null]]); assert.deepEqual(v.depenses.map((/** @type {any} */ d) => d.id), [idDe(3)]);
  assert.deepEqual(await poste(m, { ligne: idDe(2), annuler: true }), [200, null]); v = ouverte(await m.vue()); assert.equal(v.depenses.length, 2);
});

test('papier trouvé par la nouvelle version du juge : choix jamais compté, refusé avec sa raison ; liste fermée tant que le journal n\'est pas refait', async () => {
  const relie = { verdict: 'reliee', pieces: ['p'], montant_ocr: false, biens: [], domaines: ['lmnp'] };
  for (const [verdict, ligne, code] of /** @type {[any, any, string][]} */ ([[{ pieces: ['p'] }, {}, 'papier-possible'], [relie, { statut: 'piece-reliee', pieces: ['p'] }, 'papier-retrouve']])) {
    const m = await changer(await monde(), autre); assert.deepEqual(await poste(m, C(1)), [200, null]); assert.deepEqual(etats(ouverte(await m.vue())), [[idDe(1), 'pas-calculee', null]]);
    const classer = await rejuger(m, verdict, ligne); fermee(await m.vue()); await classer(); fermee(await m.vue());
    assert.equal((await m.calculer()).ok, true); const v = await m.vue(); assert.deepEqual([v.code, v.charges.sans_justificatif, etats(v)], [null, 0, [[idDe(1), 'refusee', code]]]);
  }
});

test('choix du dernier calcul : jamais « comptee » ; un refus garde sa raison', async () => {
  const p = [P(1, -3490), P(2, -1250), P(3, -700, { verdict: { pieces: ['p'] } })], le = '2031-12-30T10:00:00.000Z';
  const m = await monde({ lignes: p, decisions: { [idDe(1)]: D(p[0], { le }), [idDe(2)]: D(p[1], { le, choix: 'ne-pas-compter' }), [idDe(3)]: D(p[2], { le }) } }); assert.equal((await m.vue()).decisions[0].etat, 'comptee');
  await changer(m, autre); assert.deepEqual(etats(ouverte(await m.vue())), [[idDe(1), 'pas-calculee', null], [idDe(2), 'pas-calculee', null], [idDe(3), 'refusee', 'papier-possible']]);
});

test('avec un choix nouveau, ou des totaux déjà pas sûrs : liste ouverte, totaux tus', async () => {
  let m = await monde(); await decider(m.depot, { [idDe(1)]: D(P(1, -3490)) }); assert.equal((await m.vue()).code, 'choix-a-calculer'); await changer(m, autre); ouverte(await m.vue());
  m = await monde({ ecartBanque: 1 }); assert.equal((await m.vue()).code, 'totaux-non-surs'); await changer(m, autre); ouverte(await m.vue());
});

test('verdicts d\'une autre version et données différentes, absentes ou d\'une forme inconnue : liste fermée, rien d\'enregistré', async () => {
  const un = (/** @type {any} */ x) => (/** @type {any} */ v) => { const verdicts = v.verdicts.map((/** @type {any} */ y) => ({ ...y, ...x })); for (const y of verdicts) for (const k of Object.keys(y)) if (y[k] === undefined) delete y[k]; return { ...autre(v), verdicts }; };
  const cas = [(/** @type {any} */ v) => ({ ...autre(v), banque_maj: 'x' }), (/** @type {any} */ v) => ({ ...autre(v), maj: 'x' }), un({ raison: 'autre' }), un({ pieces: ['p'] }), un({ verdict: 'mot-nouveau' }), un({ verdict: '' }), un({ pieces: undefined }), un({ pieces: 'p' }), un({ ligne: undefined }), un({ ligne: '' }), un({ ligne: 7 }),
    (/** @type {any} */ v) => ({ ...autre(v), verdicts: [...v.verdicts, null] }), (/** @type {any} */ v) => ({ ...autre(v), verdicts: [] }), (/** @type {any} */ v) => ({ ...autre(v), verdicts: undefined }), ...[undefined, null, '', 6, ['verdicts-5']].map(version), () => null];
  for (const f of cas) { const m = await changer(await monde(), f); fermee(await m.vue()); assert.deepEqual(await poste(m, C(1)), [409, 'a-recalculer']); assert.equal(await m.depot.etatLire(CLE_DECISIONS(AN)), null); }
});

test('verdictsDeLaListe : forme contrôlée même si l\'empreinte ne change pas ; même version = verdictsDuJeu, sans marque', () => {
  const bon = { ligne: 'a', verdict: 'a-prouver', raison: 'r', pieces: [] }, bv = (/** @type {any[]} */ verdicts, v = 'verdicts-5') => ({ maj: 'l', banque_maj: 'b', version: v, verdicts });
  const r = /** @type {any} */ (verdictsDeLaListe(bv([bon]), 'b', 'l')); assert.deepEqual([r.ok, r.autre_version, r.sha, r.parLigne.get('a')], [true, true, empreinteVerdicts([bon]), [bon]]);
  for (const x of [null, 7, { ...bon, verdict: 'neuf' }, { ...bon, pieces: null }, { ...bon, ligne: '' }, { ...bon, ligne: 7 }]) assert.equal(verdictsDeLaListe(bv([bon, x]), 'b', 'l').ok, false);
  for (const x of [bv([bon], VERSION_VERDICTS), bv([bon, { ligne: 'b' }], VERSION_VERDICTS), null]) assert.deepEqual(verdictsDeLaListe(x, 'b', 'l'), verdictsDuJeu(x, 'b', 'l'));
});

test('classement, journal, grand livre : verdicts d\'une autre version toujours refusés ; un seul fichier lit la nouvelle fonction', async () => {
  assert.equal(verdictsDuJeu({ maj: 'l', banque_maj: 'b', version: 'verdicts-5', verdicts: [] }, 'b', 'l').ok, false);
  const m = await changer(await monde({ arret: true }), autre), r = await m.calculer(); assert.deepEqual([r.ok, r.code], [false, 'classement-perime']); fermee(await m.vue(), 'journal-en-erreur');
  const fichiers = ['api', 'compta', 'robots', 'scripts', 'pc'].flatMap((d) => fs.readdirSync(new URL(`../${d}/`, import.meta.url), { recursive: true }).map((f) => `${d}/${f}`)).filter((f) => /\.m?js$/.test(f) && !f.includes('node_modules'));
  assert.deepEqual(fichiers.filter((f) => f !== 'compta/faits/classement-verdicts.js' && /\bverdictsDeLaListe\b(?! @param)/.test(fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'))), ['api/_compta_sans_justificatif.js']);
});
