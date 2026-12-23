// Étape 72, lot 72i : dernières valeurs sorties de config/ : parts d'un avis de taxe foncière commun (fin-lmnp.json) et mots qui
// reconnaissent un bien (lmnp.json, un prénom). Montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { FIN_LMNP_BRUT, LMNP_BRUT } from '../api/_brut.js';
import { LMNP } from '../api/_config.js';
import { bienDe } from '../api/_lmnp.js';
import { motDeBien, reDuBien } from '../api/_rapprochement.js';
import { impotsTaxes } from '../compta/preuves/impots-taxes.js';
import { partCentimes } from '../compta/preuves/quote-part.js';

const racine = fileURLToPath(new URL('..', import.meta.url));
/** @param {string} code @returns {any} */
const sansJeu = (code) => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', `import { registerHooks } from 'node:module';
  registerHooks({ resolve(u, c, n) { if (u.endsWith('_prive_genere.json')) throw new Error('absent'); return n(u, c); } });
  const essai = (f) => { try { return { rendu: f() }; } catch (e) { return { arret: e.message }; } };
  ${code}`], { cwd: racine, encoding: 'utf8', env: { PATH: process.env.PATH, TZ: 'Europe/Paris' } }).trim().split('\n').at(-1) || 'null');
const [bien, x] = /** @type {[string, any]} */ (Object.entries(FIN_LMNP_BRUT.impots_taxes.biens_a_part).find(([, v]) => v.parts));
const an = Number(Object.keys(x.parts)[0]), total = 100000;
const entrees = { an, pieces: [{ cle: 'p1', domaine: 'lmnp', type: 'avis-impot', bien, numero: 'N-1', date: `${an}-08-07`, montant: total, montant_verifie: true }],
  lignes: [{ id: 'l1', date: `${an}-10-27`, montant: -total, regle: 'tf', libelle: 'PRLV IMPOT TF' }], liens: [{ piece: 'p1', ligne: 'l1', lignes: ['l1'] }], fec: [], biens: [{ id: bien, nom: bien }], quotePart: [], banqueComplete: true };

test('72i-6 : part d’un avis commun : fraction du jeu privé, appliquée au centime ; sans jeu, arrêt dit, jamais un montant ni « non prouvée »', () => {
  const { num, den } = x.parts[an], r = impotsTaxes(entrees);
  assert.ok(Number.isSafeInteger(num) && den > num && num > 0);
  assert.deepEqual(r.prouvees.map((/** @type {any} */ y) => [y.montant, y.part]), [[partCentimes(total, { num, den }), { num, den }]]);
  const s = sansJeu(`const { impotsSur } = await import('./compta/preuves/fin-lmnp.js'); const e = ${JSON.stringify(entrees)};
    console.log(JSON.stringify([impotsSur(e), impotsSur({ ...e, an: ${an + 1} })]));`);
  assert.deepEqual(Object.keys(s[0]), ['erreur']);
  assert.match(s[0].erreur, /impôts en panne : réglage privé non lu : fin-lmnp\.json/);
  assert.equal(s[1].erreur, undefined, 'une année sans part se calcule comme avant');
});

test('72i-7 : bien reconnu par ses mots privés, comme avant ; sans jeu, arrêt à l’usage, mais le rapprochement des robots garde la même réponse', () => {
  const cache = LMNP.biens.find((/** @type {any} */ b) => b.id === 'arles'), brut = LMNP_BRUT.biens.find((/** @type {any} */ b) => b.id === 'arles');
  assert.equal(cache.reconnaitre.source, new RegExp(brut.reconnaitre.re, 'i').source);
  for (const mot of brut.reconnaitre.re.split('|').filter((/** @type {string} */ m) => /^[a-z]+$/.test(m))) assert.equal(bienDe(`Facture ${mot} mai`), cache.nomCourt);
  assert.equal(reDuBien(cache), cache.reconnaitre);
  const mots = ['arles', 'arlesien', 'charles', 'havre', 'lehavre', 'saintmaurice', 'courbevoie', 'montevrain', 'castorama', 'exemple', 'conciergerie'];
  const s = sansJeu(`const { bienDe } = await import('./api/_lmnp.js'), { motDeBien } = await import('./api/_rapprochement.js'), { entiteDecision, reglagesCibles } = await import('./api/_rib_cibles.js');
    console.log(JSON.stringify({ bien: essai(() => bienDe('Facture mai')), mots: ${JSON.stringify(mots)}.map((m) => motDeBien(m)), rib: ['lmnp Courbevoie', 'lmnp : Arles', 'lmnp Le Havre', 'lmnp Bien inconnu', 'lmnp Courbevoie et Arles'].map((x) => entiteDecision(x, reglagesCibles().biens)) }));`);
  assert.match(s.bien.arret, /réglage privé non lu : lmnp\.json/);
  assert.deepEqual(s.rib.map((/** @type {any} */ r) => r.bien), ['courbevoie', 'arles', 'lehavre', '', ''], 'cible d’un RIB sur le PC : même bien qu’avec le jeu, et sans bien sûr, pas de cible');
  assert.deepEqual(s.mots, mots.map((m) => motDeBien(m)));
  assert.deepEqual(s.mots.slice(0, 3), [true, true, true]);
});

test('72i-8 : l’empreinte des calculs de fin d’année suit les parts privées', async () => {
  const { readFileSync } = await import('node:fs');
  assert.match(readFileSync(new URL('../compta/preuves/fin-lmnp.js', import.meta.url), 'utf8'), /EMPREINTE_CFG = siLu\(\(\) => empreinteCanonique\(\[FIN_LMNP_BRUT, /);
});
