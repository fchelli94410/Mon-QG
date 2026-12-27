// Lot liste-ouverte-1 (27/12/2026) : une mise à jour de l'appli (versions du code, réglages) ne ferme plus la liste « Valider sans
// justificatif » ; ses totaux restent tus jusqu'au calcul suivant, qui rejuge chaque choix. Le journal est celui du vrai calcul, sur une
// base en mémoire ; un essai au moins par cas et par panne de docs/lancements/LOT-liste-ouverte-1.json. Tout est inventé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLES, CLE_DECISIONS } from '../api/_compta_journal_lmnp.js';
import { etatDuJournal } from '../compta/preuves/sans-justificatif-liste.js';
import { AN, BIENS, CFG, CFGC, D, MAJ, P, PLAFOND, SANS_PLAFOND, TOUTES, decider, idDe, monde } from './monde-sans-justificatif.js';

const CLE = CLES(AN)[0], options = { isLoggedIn: () => true, porte: async () => {}, maintenant: () => '2032-02-01T08:00:00.000Z' };
/** journal rangé retouché ; son identifiant de calcul change avec ses sources, comme en vrai @param {any} m @param {(v: any) => void} f */
const retoucher = async (m, f) => { const v = structuredClone(await m.depot.etatLire(CLE)); f(v); await m.depot.etatEcrire(CLE, { ...v, calcul: `${v.calcul}-x` }); return m; };
const ancienne = (/** @type {any} */ v) => { v.sources.versions[0] += '-ancienne'; };
const maj = async (/** @type {any} */ o = {}) => retoucher(await monde(o), ancienne);
const poste = async (/** @type {any} */ m, /** @type {any} */ b, x = {}) => { const r = await m.appel({ method: 'POST', body: { an: AN, ...b } }, { ...options, ...x }); return [r.s, r.c.code]; };
const C = (/** @type {number} */ rang, o = {}) => ({ ligne: idDe(rang), choix: 'compter', bien: 'b1', nature: 'internet', annee_charge: AN, ...o });
const ids = (/** @type {any} */ v) => v.depenses.map((/** @type {any} */ d) => d.id), etats = (/** @type {any} */ v) => v.decisions.map((/** @type {any} */ d) => [d.id, d.etat, d.code]);
const ouverte = (/** @type {any} */ v) => { assert.deepEqual([v.a_jour, v.code, v.charges, v.attente], [false, 'appli-mise-a-jour', null, null]); assert.ok(Array.isArray(v.depenses)); return v; };
const fermee = (/** @type {any} */ v, code = 'a-recalculer') => assert.deepEqual([v.a_jour, v.code, v.depenses, v.charges, v.attente], [false, code, null, null, null]);

test('version changée ou module ajouté, mêmes données : mêmes dépenses qu\'avant, totaux tus ; calcul refait = comme avant', async () => {
  const m = await monde({ lignes: [P(1, -3490), P(2, -1250), P(3, -700, { verdict: { pieces: ['p'] } })] }), avant = await m.vue(); assert.equal(avant.a_jour, true);
  for (const f of [ancienne, (/** @type {any} */ v) => { v.sources.versions.pop(); }]) {
    await retoucher(m, f); const v = ouverte(await m.vue()); assert.deepEqual([v.depenses, v.biens, v.natures, v.reserves], [avant.depenses, avant.biens, avant.natures, avant.reserves]);
    assert.equal((await m.calculer()).ok, true); assert.deepEqual(await m.vue(), avant);
  }
});

test('plafond baissé par la mise à jour : les natures à plafond ne sont plus proposées ni acceptées ; relevé : celui du calcul reste', async () => {
  const m = await monde({ lignes: [P(1, -3490), P(2, -PLAFOND - 1)] }), regle = (/** @type {number} */ n) => ({ cfg: { ...CFG, comptes_pieces: { ...CFG.comptes_pieces, plafond_consommable: n } } });
  const natures = async (/** @type {any} */ x) => Object.fromEntries(ouverte(await m.vue(x)).depenses.map((/** @type {any} */ d) => [d.id, d.natures]));
  assert.deepEqual(await natures(regle(3489)), { [idDe(1)]: SANS_PLAFOND, [idDe(2)]: SANS_PLAFOND });
  assert.deepEqual(await natures(regle(3490)), { [idDe(1)]: TOUTES, [idDe(2)]: SANS_PLAFOND });
  assert.deepEqual(await natures(regle(PLAFOND * 9)), { [idDe(1)]: TOUTES, [idDe(2)]: SANS_PLAFOND });
  assert.deepEqual(await poste(m, C(1, { nature: 'fournitures' }), regle(3489)), [400, 'nature-refusee']); assert.equal(await m.depot.etatLire(CLE_DECISIONS(AN)), null);
  assert.deepEqual(await poste(m, C(1), regle(3489)), [200, null]);
});

test('logement qui reçoit une part privée ou sort des réglages : plus proposé, le choisir est refusé, rien n\'est écrit', async () => {
  for (const x of [{ cfgClassement: { ...CFGC, quotesParts: { 'Bien Un': 1 } } }, { biensConnus: BIENS.slice(1) }]) {
    const m = await monde(); assert.deepEqual(ouverte(await m.vue(x)).biens.map((/** @type {any} */ b) => b.id), ['b2']);
    assert.deepEqual(await poste(m, C(1), x), [400, 'logement-a-dire']); assert.equal(await m.depot.etatLire(CLE_DECISIONS(AN)), null);
  }
});

test('valider, ne pas compter, annuler pendant la mise à jour : enregistrés, « pas-calculee », puis comptés par le calcul', async () => {
  const m = await maj({ lignes: [P(1, -3490), P(2, -1250), P(3, -990)] });
  assert.deepEqual(await poste(m, C(1)), [200, null]); assert.deepEqual(await poste(m, { ligne: idDe(2), choix: 'ne-pas-compter' }), [200, null]);
  let v = ouverte(await m.vue()); assert.deepEqual(ids(v), [idDe(3)]); assert.deepEqual(etats(v), [[idDe(1), 'pas-calculee', null], [idDe(2), 'pas-calculee', null]]);
  assert.deepEqual(await poste(m, { ligne: idDe(2), annuler: true }), [200, null]); v = ouverte(await m.vue()); assert.deepEqual(ids(v), [idDe(2), idDe(3)]);
  await m.calculer(); v = await m.vue(); assert.deepEqual([v.a_jour, v.charges.sans_justificatif, etats(v)], [true, 3490, [[idDe(1), 'comptee', null]]]);
});

test('choix que le nouveau programme n\'accepte plus : jamais compté, refusé avec sa raison au calcul suivant', async () => {
  const m = await maj(), strict = { cfg: { ...CFG, sans_justificatif: { ...CFG.sans_justificatif, mots_refuses: [...CFG.sans_justificatif.mots_refuses, 'zorglub'] } } };
  assert.deepEqual(await poste(m, C(1), strict), [200, null]); assert.deepEqual(etats(ouverte(await m.vue(strict))), [[idDe(1), 'pas-calculee', null]]);
  assert.equal((await m.calculer(strict)).ok, true); const v = await m.vue(strict);
  assert.deepEqual([v.code, v.charges.sans_justificatif, etats(v)], [null, 0, [[idDe(1), 'refusee', 'nature-contraire']]]);
});

test('choix du dernier calcul, puis mise à jour : jamais « comptee » ; un refus garde sa raison tant que le choix n\'est pas refait', async () => {
  const p = [P(1, -3490), P(2, -1250), P(3, -700, { verdict: { pieces: ['p'] } })], le = '2031-12-30T10:00:00.000Z';
  const m = await monde({ lignes: p, decisions: { [idDe(1)]: D(p[0], { le }), [idDe(2)]: D(p[1], { le, choix: 'ne-pas-compter' }), [idDe(3)]: D(p[2], { le }) } });
  assert.deepEqual(etats(await m.vue()), [[idDe(1), 'comptee', null], [idDe(2), 'pas-comptee', null], [idDe(3), 'refusee', 'papier-possible']]);
  await retoucher(m, ancienne); const attendus = [[idDe(1), 'pas-calculee', null], [idDe(2), 'pas-calculee', null], [idDe(3), 'refusee', 'papier-possible']];
  assert.deepEqual(etats(ouverte(await m.vue())), attendus);
  await decider(m.depot, { [idDe(1)]: D(p[0], { le }), [idDe(3)]: D(p[2]) }); assert.deepEqual(etats(ouverte(await m.vue())), [attendus[0], [idDe(3), 'pas-calculee', null]]);
});

test('totaux déjà pas sûrs avant la mise à jour : liste ouverte, totaux tus', async () => {
  const m = await monde({ ecartBanque: 1 }); assert.equal((await m.vue()).code, 'totaux-non-surs'); await retoucher(m, ancienne); assert.deepEqual(ids(ouverte(await m.vue())), [idDe(1)]);
});

test('données changées avec la mise à jour : liste fermée, enregistrer refusé', async () => {
  const p = P(1, -3490);
  for (const f of /** @type {((m: any) => Promise<any>)[]} */ ([(m) => m.depot.etatEcrire(`base-liens:${AN}`, { maj: 'autre', liens: [] }), (m) => m.ranger(MAJ, [{ ...p, libelle: 'AUTRE' }]), (m) => m.jeu('classement', AN, { version_code: 'z', lignes: m.us }, '2026-02-02')])) {
    const m = await maj({ lignes: [p] }); await f(m); fermee(await m.vue()); assert.deepEqual(await poste(m, C(1)), [409, 'a-recalculer']);
  }
  const m = await maj({ lignes: [p] }); await m.depot.etatEcrire(`base-verdicts:${AN}`, null); fermee(await m.vue());
});

test('journal d\'une ancienne forme : fermé, jamais une dépense validable faute de l\'information', async () => {
  const essai = async (/** @type {(v: any) => void} */ f) => fermee(await (await retoucher(await maj(), f)).vue());
  for (const k of ['ligne', 'code', 'refus_compter', 'plafond']) { await essai((v) => { delete v.journal.sans_justificatif.examinees[0][k]; }); await essai((v) => { v.journal.sans_justificatif.examinees[0][k] = 7; }); }
  await essai((v) => { v.journal.sans_justificatif.examinees.push(null); });
  for (const x of [undefined, null, '', 'autre', 7]) { await essai((v) => { v.sources.reglages_sha = x; }); await essai((v) => { v.sources.versions = x; }); }
  await essai((v) => { v.sources.versions = []; }); await essai((v) => { v.sources.versions[1] = null; });
});

test('codes plus graves d\'abord : réglages sans le bloc, journal en erreur ou absent, choix illisibles', async () => {
  const { sans_justificatif: _bloc, ...cfg } = CFG; let m = await maj(); fermee(await m.vue({ cfg }), 'reglages-absents');
  await decider(m.depot, {}); await m.depot.etatEcrire(CLE_DECISIONS(AN), { version: 'z' }); fermee(await m.vue(), 'decisions-illisibles');
  m = await maj(); await retoucher(m, (v) => { v.erreur = 'x'; }); fermee(await m.vue(), 'journal-en-erreur');
  assert.equal(etatDuJournal({ journal: null, tete: {}, jeu: null, verdicts: { ok: false }, decisions: { ok: true }, reglages: true }).code, 'pas-calcule');
});
