// Lot siren-fec-1 (étape 71) : SIREN de la location meublée lu dans le nom des FEC du cabinet rangés en base (LPF, art. A. 47 A-1).
// Un essai au moins par cas de docs/lancements/LOT-siren-fec-1.json. Base en mémoire ; numéros, comptes et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { CLE_FORME, rangerFormeFec } from '../api/_compta_fec_forme.js';
import { CLES } from '../api/_compta_journal_lmnp.js';
import { sirenDesFec } from '../compta/faits/fec.js';
import { creerFaits, stockageMemoire, cleFait, cleDoc, cleJeu, cleFin } from '../api/_faits.js';
import { depotMemoire } from '../api/_pieces.js';

const LM = createRequire(import.meta.url)('../config/journal-entites.json').lmnp, AN = 2031, VF = 'fec-v1';
/** huit chiffres inventés et leur clé de contrôle (Luhn) */
const numero = (/** @type {string} */ huit) => { const s = [...huit].reduce((t, c, i) => { const x = Number(c) * (i % 2 ? 2 : 1); return t + (x > 9 ? x - 9 : x); }, 0); return huit + String((10 - (s % 10)) % 10); };
const S1 = numero('11223344'), S2 = numero('55667788'), NOM = (/** @type {string} */ s, /** @type {number} */ an) => `2032-01-05 - ${s}FEC${an}1231 - x.txt`;
const un = (/** @type {string} */ nom, /** @type {string | null} */ config = null) => sirenDesFec([{ an: 2030, doc: 'doc:a', nom }], config);

test('nom réglementaire : numéro lu, un seul nom dit ; plusieurs noms d’accord : toutes les fiches citées', () => {
  assert.deepEqual(un(NOM(S1, 2030)), { siren: S1, docs: ['doc:a'], dits: ['siren-un-seul-nom'] });
  assert.deepEqual(un(`${S1}fec20301231.TXT`).siren, S1);
  assert.deepEqual(sirenDesFec([{ an: 2030, doc: 'doc:a', nom: NOM(S1, 2030) }, { an: 2029, doc: 'doc:b', nom: 'FEC du cabinet.txt' }, { an: 2028, doc: 'doc:c', nom: NOM(S1, 2028) }], null), { siren: S1, docs: ['doc:a', 'doc:c'], dits: [] });
});
test('deux numéros, ou config différente : aucun ; config seule ou pareille : prise', () => {
  assert.deepEqual(sirenDesFec([{ an: 2030, doc: 'doc:a', nom: NOM(S1, 2030) }, { an: 2029, doc: 'doc:b', nom: NOM(S2, 2029) }], null), { siren: null, docs: [], dits: ['siren-discordant'] });
  assert.deepEqual(un(NOM(S1, 2030), S2), { siren: null, docs: [], dits: ['siren-discordant'] });
  assert.deepEqual(un(NOM(S1, 2030), S1), { siren: S1, docs: ['doc:a'], dits: [] });
  assert.deepEqual(un('FEC du cabinet.txt', S1), { siren: S1, docs: [], dits: [] });
  assert.deepEqual(sirenDesFec([], null), { siren: null, docs: [], dits: [] });
});
test('nom ressemblant mais refusé : dit, jamais pris', () => {
  const faux = S1.slice(0, 8) + String((Number(S1[8]) + 1) % 10);
  for (const nom of [NOM(S1, 2029), `${S1}FEC20300930.txt`, `1${S1}FEC20301231.txt`, `${S1.slice(1)}FEC20301231.txt`, `${S1}FEC203012310.txt`, `${S1}FEC2030123.txt`, `${faux}FEC20301231.txt`, `${'0'.repeat(9)}FEC20301231.txt`, `${S1}FEC20301231 ${S2}FEC20301231.txt`])
    assert.deepEqual(un(nom), { siren: null, docs: [], dits: ['siren-nom-illisible'] }, nom);
});
test('fiche absente, nom qui n’est pas un texte, jeu perdu : dits, les autres noms servent', () => {
  for (const nom of [undefined, null, 12, '']) assert.deepEqual(un(/** @type {any} */ (nom)), { siren: null, docs: [], dits: ['siren-fiche-absente'] });
  assert.deepEqual(sirenDesFec([{ an: 2030, perdu: true }, { an: 2029, doc: 'doc:b', nom: NOM(S1, 2029) }], null), { siren: S1, docs: ['doc:b'], dits: ['siren-fec-perdu', 'siren-un-seul-nom'] });
});

let tour = 0;
const H = (/** @type {number} */ an) => String(an % 10).repeat(64);
/** jeu FEC d'une année ; nom null = fiche « doc: » absente @param {any} faits @param {number} an @param {string | null} nom */
async function fec(faits, an, nom, mot = 'fec') {
  const h = H(an), doc = cleDoc(h, VF), X = (/** @type {string} */ compte, /** @type {number} */ m) => ({ journal_fec: 'AN', date: `${an}-12-31`, compte_fec: compte, reference: 'x', libelle_imprime: 'x', montant: Math.abs(m), sens_fec: m > 0 ? 'D' : 'C', champs: { ecriture_num: '1', piece_date: null, debit: m > 0 ? m : 0, credit: m < 0 ? -m : 0 }, texte_sha: h });
  const l = [X('213000', 5000), X(LM.exploitant, -5000)];
  await faits.ajouter([[doc, { nom: nom ?? 'x', sources: ['x'], modifie: null, pages: null, origine: 'tableur', version_code: VF, texte_sha: h }], ...l.map((v, i) => [cleFait({ type: 'fec', sha: h, position: i, version: VF }), v])]);
  const v = { doc, lignes: l.length }, cle = cleJeu(mot, an, v);
  await faits.ajouter([[cle, v], [cleFin(mot, an, new Date(Date.UTC(2026, 0, 2, 0, 0, tour++))), { jeu: cle, version_code: 'x' }]]);
  return { cle, doc };
}
async function base(/** @type {Record<number, string>} */ noms) {
  const depot = depotMemoire([]), faits = /** @type {any} */ (creerFaits(stockageMemoire())); depot.faits = faits;
  /** @type {Record<number, { cle: string, doc: string }>} */ const f = {};
  for (const [an, nom] of Object.entries(noms)) f[Number(an)] = await fec(faits, Number(an), nom);
  const L = (/** @type {string} */ compte, /** @type {number} */ m) => ({ compte, aux: null, debit: m > 0 ? m : 0, credit: m < 0 ? -m : 0, statut: 'prouve' });
  const journal = { ecritures: [{ journal: LM.ouverture.code, num: `${LM.ouverture.code}-000001`, date: `${AN}-01-01`, piece: 'P1', lib: 'ZORGLUB', source: 's', origine: 'ouverture', lignes: [L('213000', 5000), L(LM.exploitant, -5000)] }] };
  const [a, b, c] = CLES(AN), tete = { an: AN, maj: 'm', calcul: 'c1', sources: { fec_precedent: f[AN - 1] ? f[AN - 1].cle : null } };
  await depot.etatEcrire(a, { ...tete, journal }); await depot.etatEcrire(b, { ...tete, comparaison: {} }); await depot.etatEcrire(c, { ...tete, cases: [] });
  return { depot, faits, f };
}
const lancer = (/** @type {any} */ b) => rangerFormeFec(AN, 'LMNP', { depot: b.depot, faits: b.faits, porte: async () => {}, maintenant: () => 'm' });

test('forme rangée : « fec-nom » tombe, fiche citée, réponse publique sans numéro ni nom ; même calcul = rien écrit', async () => {
  const b = await base({ [AN - 1]: NOM(S1, AN - 1) }), r = await lancer(b), v = await b.depot.etatLire(CLE_FORME('LMNP', AN));
  assert.equal(r.ok, true); assert.equal(r.erreurs['fec-nom'], undefined); assert.equal(r.dits['siren-un-seul-nom'], 1);
  assert.deepEqual(v.sources.siren_de, [b.f[AN - 1].doc]);
  for (const x of [r, v]) assert.doesNotMatch(JSON.stringify(x), new RegExp(`${S1}|FEC${AN - 1}`));
  assert.equal((await lancer(b)).deja, true);
});
test('nom libre en N-1, réglementaire en N-3 ; N-4 jamais regardé ; nouveau FEC discordant = forme refaite', async () => {
  const b = await base({ [AN - 1]: 'libre.txt', [AN - 3]: NOM(S1, AN - 3), [AN - 4]: NOM(S2, AN - 4) }), r = await lancer(b);
  assert.equal(r.erreurs['fec-nom'], undefined); assert.equal(r.dits['siren-discordant'], undefined);
  await fec(b.faits, AN - 2, NOM(S2, AN - 2));
  const s = await lancer(b); assert.equal(s.deja, false); assert.equal(s.erreurs['fec-nom'], 1); assert.equal(s.dits['siren-discordant'], 1);
});
test('aucun FEC : comme avant ; fiche absente en N-1 : forme gardée ; jeu de N-2 disparu : dit ; base muette : rien écrit', async () => {
  assert.equal((await lancer(await base({}))).erreurs['fec-nom'], 1);
  const b = await base({ [AN - 1]: NOM(S1, AN - 1) }), lire = b.faits.lire;
  b.faits.lire = async (/** @type {string[]} */ c) => { const m = new Map(await lire(c)); m.delete(b.f[AN - 1].doc); return m; };
  const r = await lancer(b); assert.equal(r.ok, true); assert.equal(r.erreurs['fec-nom'], 1); assert.equal(r.dits['siren-fiche-absente'], 1);
  const p = await base({ [AN - 1]: NOM(S1, AN - 1) }), actif = p.faits.jeuActif;
  p.faits.jeuActif = async (/** @type {string} */ m, /** @type {number} */ an) => { if (m === 'fec' && an === AN - 2) throw new Error('fin x : jeu y introuvable'); return actif(m, an); };
  const q = await lancer(p); assert.equal(q.erreurs['fec-nom'], undefined); assert.equal(q.dits['siren-fec-perdu'], 1);
  const x = await base({ [AN - 1]: NOM(S1, AN - 1) }); x.faits.lire = async () => { throw new Error('panne'); };
  assert.deepEqual(await lancer(x), { ok: false, code: 'lecture-ratee' }); assert.equal(await x.depot.etatLire(CLE_FORME('LMNP', AN)), null);
});
test('sociétés : aucun FEC de la location meublée lu', async () => {
  for (const E of ['FCI', 'CHELSY']) {
    /** @type {string[]} */ const lus = []; const b = await base({}), actif = b.faits.jeuActif;
    b.faits.jeuActif = async (/** @type {string} */ m, /** @type {number} */ an) => { lus.push(m); return actif(m, an); };
    await rangerFormeFec(AN, E, { depot: b.depot, faits: b.faits, porte: async () => {} });
    assert.ok(lus.length); assert.ok(!lus.includes('fec'), E);
  }
});
