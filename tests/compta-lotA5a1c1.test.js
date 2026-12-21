// Lot A-5a-1c1 (21/12/2026) : fraîcheur et pannes de fin_lmnp (MOYEN de la relecture du lot A-5a-1b, FAIBLE de la relecture 1 du
// lot A-5a-1c). Données INVENTÉES (dépôt public) : aucun montant, nom ni compte réel ; année inventée.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { finLmnpBase, signatureFinLmnp } from '../compta/preuves/fin-lmnp.js';
import { liasseAJour } from '../api/_compta_liasse_suivi.js';

const req = createRequire(import.meta.url);
const REGLES = req('../config/liasse_is.json');
const AN = 2031; // année inventée
const fecL = (/** @type {string} */ journal, /** @type {string} */ compte, /** @type {any} */ debit, /** @type {any} */ credit) => ({ cle: `f-${journal}-${compte}`, journal, date: `${AN}-01-01`, compte, libelle: '', debit, credit });
const OUV = [fecL('AN', '512000', 500, 0), fecL('AN', '108000', 0, 500)]; // inventé
const appel = (/** @type {any} */ o) => finLmnpBase({ an: AN, fec: OUV, lignes: [], precA: null, pages: null, journauxOuverture: ['AN'], reglesBilan: REGLES.bilan, biens: {}, ...o });

test('C1 (MOYEN) : fin_lmnp rangé en erreur suit ses sources (empreinte rangée aussi en erreur) ; un message vide ne périme pas en permanence', async () => {
  const fxDe = (/** @type {string} */ cle) => ({ jeuActif: async (/** @type {string} */ robot) => (robot === 'nuits' ? { cle, valeur: null } : null), faitsDuDoc: async () => [] });
  // une source qui fait planter le calcul (journaux d'ouverture illisibles) : erreur rangée AVEC l'empreinte des sources
  const r = await appel({ fx: fxDe('n-a'), journauxOuverture: /** @type {any} */ (5) });
  assert.ok(typeof r.erreur === 'string' && r.erreur.length > 0, 'erreur rangée'); assert.match(String(r.sources_sha), /^[0-9a-f]{64}$/);
  const sig = await signatureFinLmnp({ fx: fxDe('n-a'), an: AN, precA: null }), autre = await signatureFinLmnp({ fx: fxDe('n-b'), an: AN, precA: null });
  assert.equal(r.sources_sha, sig);
  const l = { version: 'v', maj: 'm', banque_maj: 'b', fec_jeu: 'jf', cases: [], fin_lmnp: r };
  const e = { version: 'v', b: { maj: 'b' }, li: { maj: 'm' }, jeuFec: { cle: 'jf' }, jg: null, jp: null, ja: null, jr: null };
  assert.deepEqual(liasseAJour(l, { ...e, finLmnp: sig }), { ok: true }, 'erreur, sources inchangées : à jour');
  assert.equal(/** @type {any} */ (liasseAJour(l, { ...e, finLmnp: autre })).raison, 'perimee', 'erreur, source changée : périmée');
  assert.equal(/** @type {any} */ (liasseAJour({ ...l, fin_lmnp: { erreur: 'x' } }, { ...e, finLmnp: sig })).raison, 'perimee', 'erreur sans empreinte : périmée');
  assert.deepEqual(liasseAJour({ ...l, fin_lmnp: { ...r, erreur: '' } }, { ...e, finLmnp: sig }), { ok: true }, 'message vide, empreinte égale : à jour');
  // un message d'erreur vide n'est jamais rangé vide
  const vide = await appel({ fx: { jeuActif: async () => null, faitsDuDoc: async () => [] }, lignes: [{ id: 'g', date: `${AN}-05-02`, get montant() { throw new Error(''); } }] });
  assert.ok(typeof vide.erreur === 'string' && vide.erreur.length > 0); assert.match(String(vide.sources_sha), /^[0-9a-f]{64}$/);
  const { readFileSync } = await import('node:fs');
  assert.ok(readFileSync('api/_compta_base.js', 'utf8').split('\n').length <= 700);
});

// tout objet lancé, même non convertible en texte (Object.create(null), toString qui lève, message piégé) : finLmnpBase ne lève jamais
const piege = () => { const o = Object.create(null); return o; };
const LANCES = [null, undefined, 0, '', piege(), { toString() { throw new Error('x'); } }, { get message() { throw new Error('y'); } },
  Object.assign(Object.create(null), { message: Object.create(null) }), new Error('')];

test('C1 (FAIBLE) : finLmnpBase ne lève jamais quand un robot lève n\'importe quoi', async () => {
  for (const v of LANCES) {
    const fx = { jeuActif: async () => { throw v; }, faitsDuDoc: async () => { throw v; } };
    const r = await appel({ fx });
    assert.ok(r.erreurs.length >= 2, String(typeof v)); assert.match(String(r.sources_sha), /^[0-9a-f]{64}$/);
    for (const x of r.erreurs) assert.equal(typeof x, 'string');
  }
});

test('C1 (FAIBLE) : un calcul qui lève n\'importe quoi = erreur rangée (texte jamais vide), jamais une exception', async () => {
  for (const v of LANCES) {
    const lignes = [{ id: 'g', date: `${AN}-05-02`, get montant() { throw v; } }]; // inventé
    const r = await appel({ fx: { jeuActif: async () => null, faitsDuDoc: async () => [] }, lignes });
    assert.ok(typeof r.erreur === 'string' && r.erreur.length > 0, String(typeof v)); assert.match(String(r.sources_sha), /^[0-9a-f]{64}$/);
  }
  // sans fx : même chose
  const r = await appel({ fx: null, lignes: [{ id: 'g', date: `${AN}-05-02`, get montant() { throw piege(); } }] });
  assert.ok(typeof r.erreur === 'string' && r.erreur.length > 0);
});
