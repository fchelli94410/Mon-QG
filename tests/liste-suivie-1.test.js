// Lot liste-suivie-1 (29/12/2026) : liste des papiers suivis refaite par le robot « Classement », fichiers ajoutés ou mis à jour,
// jamais retirés ; panne ou lecture ratée = ancienne liste intacte. Fichiers inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { depotMemoire } from '../api/_pieces.js';
import { listeSuivie } from '../api/_compta_pieces_claude.js';
import { refaireListeSuivie } from '../api/_compta_liste_suivie.js';
import { etapeListeSuivie } from '../compta/preuves/liste-suivie.js';
import { opAutorisee } from '../api/_compta_acces.js';

const AN = 2031, CLE = `pieces-liste:lmnp:${AN}`;
const DOCS = [{ id: 'eau', nom: 'Eau', freq: 'an' }], BIENS = [{ id: 'mer', nom: 'Mer' }, { id: 'lac', nom: 'Lac' }];
/** @param {string} id @param {any} [x] */
const vu = (id, x = {}) => ({ id, nom: `${id}.pdf`, dossier: 'D/Mer', modifie: '2031-01-01T00:00:00Z', taille: 10, bien: 'mer', docs: DOCS, biens: BIENS, lien: 'https://x', empreinte: 'e', ...x });
/** @param {string} id @param {any} [x] */
const range = (id, x = {}) => { const { docs: _d, biens: _b, lien: _l, empreinte: _e, ...f } = vu(id, x); return f; };
const ancienne = (/** @type {any[]} */ fichiers, /** @type {any} */ x = {}) => ({ fichiers, docs: { mer: DOCS }, biens: BIENS, ...x });
const porte = async () => ({ ok: true });
/** @param {any} valeur @param {any[] | (() => any)} fichiers @param {any} [o] */
async function jouer(valeur, fichiers, o = {}) {
  const depot = o.depot || depotMemoire();
  if (valeur) await depot.etatEcrire(CLE, valeur);
  let ecrits = 0;
  const si = depot.etatEcrireSi.bind(depot);
  depot.etatEcrireSi = async (/** @type {any[]} */ ...a) => { ecrits++; return /** @type {any} */ (si)(...a); };
  const r = await refaireListeSuivie('jeton', AN, { depot, porte, source: async () => (typeof fichiers === 'function' ? fichiers(depot) : fichiers), ...(o.opts || {}) });
  return { r, v: await depot.etatLire(CLE), ecrits, depot };
}

test('papier rangé depuis la dernière liste : ajouté avec son bien, accepté ensuite par la liste suivie', async () => {
  const { r, v, depot } = await jouer(ancienne([range('a')]), [vu('a'), vu('b', { bien: 'lac', partage: ['lac', 'mer'] })]);
  assert.deepEqual(r, { ok: true, code: 'ok', suivis: 2, ajoutes: 1, mis_a_jour: 0, gardes_non_vus: 0 });
  assert.deepEqual(v.fichiers[1], range('b', { bien: 'lac', partage: ['lac', 'mer'] }));
  assert.ok(!('lien' in v.fichiers[1]) && !('empreinte' in v.fichiers[1]));
  assert.equal(/** @type {any} */ (await listeSuivie('lmnp', AN, depot)).v.fichiers.some((/** @type {any} */ f) => f.id === 'b'), true);
});

test('fichier modifié, renommé ou rangé sous un autre bien : une seule ligne, la nouvelle', async () => {
  const neufs = [vu('a', { modifie: '2031-02-01T00:00:00Z' }), vu('b', { nom: 'autre.pdf' }), vu('c', { bien: 'lac' }), vu('d')];
  const { r, v } = await jouer(ancienne([range('a'), range('b'), range('c'), Object.fromEntries(Object.entries(range('d')).reverse())]), neufs);
  assert.deepEqual([r.ajoutes, r.mis_a_jour, r.suivis], [0, 3, 4]);
  assert.deepEqual(v.fichiers.map((/** @type {any} */ f) => [f.id, f.nom, f.bien]), [['a', 'a.pdf', 'mer'], ['b', 'autre.pdf', 'mer'], ['c', 'c.pdf', 'lac'], ['d', 'd.pdf', 'mer']]);
});

test('fichier ou dossier entier plus vu dans OneDrive : gardé et compté, sa fiche intacte', async () => {
  const depot = depotMemoire([{ id: 'vieux', nom: 'vieux.pdf' }]);
  const { r, v } = await jouer(ancienne([range('vieux'), range('vieux2')]), [vu('a')], { depot });
  assert.deepEqual([r.ajoutes, r.gardes_non_vus, r.suivis], [1, 2, 3]);
  assert.deepEqual(v.fichiers.map((/** @type {any} */ f) => f.id), ['vieux', 'vieux2', 'a']);
  assert.equal(depot.lignes.size, 1);
});

test('rien de changé (même ordre de clés ou non) : aucune écriture ; un document attendu ou un bien changé seul est écrit', async () => {
  const a = ancienne([range('a')], { docs: { mer: [{ freq: 'an', nom: 'Eau', id: 'eau' }] } });
  const { r, ecrits } = await jouer(a, [vu('a')]);
  assert.deepEqual([r.ok, r.ajoutes, r.mis_a_jour, ecrits], [true, 0, 0, 0]);
  const sans = range('a'); delete sans.taille;
  const u = await jouer(ancienne([sans]), [vu('a', { taille: undefined })]); // champ non rendu par OneDrive : la base ne le garde pas
  assert.deepEqual([u.r.mis_a_jour, u.ecrits], [0, 0]);
  const d = [...DOCS, { id: 'gaz', nom: 'Gaz', freq: 'an' }];
  const x = await jouer(ancienne([range('a')]), [vu('a', { docs: d })]);
  assert.deepEqual([x.ecrits, x.v.docs.mer], [1, d]);
  const y = await jouer(ancienne([range('a')]), [vu('a', { biens: [...BIENS, { id: 'bois', nom: 'Bois' }] })]);
  assert.deepEqual([y.ecrits, y.v.biens.length], [1, 3]);
});

test('liste changée en base pendant la lecture de OneDrive : écriture refusée, la liste en base gagne', async () => {
  const autre = ancienne([range('z')]);
  const { r, v } = await jouer(ancienne([range('a')]), async (/** @type {any} */ depot) => { await new Promise((ok) => setTimeout(ok, 5)); await depot.etatEcrire(CLE, autre); return [vu('b')]; });
  assert.deepEqual(r, { ok: false, code: 'changee-entre-temps' });
  assert.deepEqual(v, autre);
});

test('aucune liste pour l’année : créée, tout est ajouté ; bien sorti du catalogue : ses documents et son nom restent', async () => {
  const n = await jouer(null, [vu('a'), vu('b')]);
  assert.deepEqual([n.r.ajoutes, n.v.fichiers.length, n.v.docs, n.v.biens], [2, 2, { mer: DOCS }, BIENS]);
  const vieux = [{ id: 'gite', nom: 'Gîte' }], dg = [{ id: 'bail', nom: 'Bail', freq: 'unique' }];
  const { v } = await jouer(ancienne([range('g', { bien: 'gite' })], { docs: { gite: dg }, biens: vieux }), [vu('a')]);
  assert.deepEqual(v.docs, { gite: dg, mer: DOCS });
  assert.deepEqual(v.biens, [...BIENS, ...vieux]);
});

test('pannes : rien n’est écrit, l’ancienne liste reste, un code de la liste fermée', async () => {
  const a = ancienne([range('a')]);
  const rate = () => { throw new Error('OneDrive ne répond pas : dossier secret'); };
  for (const [fichiers, opts, code] of /** @type {[any, any, string][]} */ ([
    [rate, {}, 'onedrive'], [[], {}, 'liste-vide'], [null, {}, 'liste-vide'], [[vu('')], {}, 'liste-vide'],
    [[vu('b')], { porte: async () => { throw new Error('sauvegarde'); } }, 'sauvegarde']])) {
    const x = await jouer(a, fichiers, { opts });
    assert.deepEqual([x.r, x.ecrits, x.v], [{ ok: false, code }, 0, a], code);
  }
  for (const forme of [{ fichiers: 'x' }, { fichiers: [null] }, { fichiers: [{ nom: 'sans id' }], docs: {}, biens: [] }, { fichiers: [range('a')], docs: [], biens: [] }, { fichiers: [range('a')], docs: {}, biens: {} }]) {
    const x = await jouer(forme, [vu('b')]);
    assert.deepEqual([x.r, x.ecrits, x.v], [{ ok: false, code: 'forme' }, 0, forme]);
  }
  assert.deepEqual((await jouer(null, [vu('b')], { depot: Object.assign(depotMemoire(), { etatLireMaj: async () => { throw new Error('base 500'); } }) })).r, { ok: false, code: 'lecture-ratee' });
  assert.deepEqual((await jouer(null, [vu('b')], { depot: Object.assign(depotMemoire(), { etatEcrireSi: async () => { throw new Error('base 500'); } }) })).r, { ok: false, code: 'ecriture-ratee' });
  for (const an of [NaN, 1999, 2101, 2031.5]) assert.deepEqual(await refaireListeSuivie('j', an, { depot: depotMemoire(), porte, source: async () => [vu('b')] }), { ok: false, code: 'annee' }, String(an));
});

test('robot : nombres seulement au journal ; toute panne dite sans arrêter le passage ; délai de 3 minutes', async (t) => {
  /** @type {string[]} */ const l = [], log = (/** @type {string} */ m) => { l.push(m); };
  /** @type {any[]} */ const appels = [];
  await etapeListeSuivie({ an: AN, log, appel: async (q, c) => { appels.push([q, c]); return { ok: true, code: 'ok', suivis: 9, ajoutes: 2, mis_a_jour: 1, gardes_non_vus: 3, nom: 'secret.pdf' }; } });
  assert.deepEqual(appels, [[`op=listesuivie&an=${AN}`, {}]]);
  assert.equal(l[0], `liste des papiers suivis ${AN} : 2 ajoutés, 1 mis à jour, 3 gardés non vus, 9 suivis`);
  await etapeListeSuivie({ an: AN, log, appel: async () => ({ ok: false, code: 'onedrive', erreur: 'dossier secret' }) });
  await etapeListeSuivie({ an: AN, log, appel: async () => ({ ok: false, code: 'secret.pdf' }) });
  await etapeListeSuivie({ an: AN, log, appel: async () => ({ ok: true, code: 'ok', ajoutes: 'secret.pdf' }) });
  await etapeListeSuivie({ an: AN, log, appel: async () => { throw new Error('secret'); } });
  assert.deepEqual(l.slice(1), ["pas refaite (onedrive), l'ancienne est gardée", ...['reponse-illisible', 'reponse-illisible', 'appel-rate'].map((c) => `pas confirmée (${c}), à revoir au passage suivant`)].map((x) => `liste des papiers suivis ${AN} : ${x}`));
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let fini = false;
  const p = etapeListeSuivie({ an: AN, log, appel: () => new Promise(() => {}) }).then(() => { fini = true; });
  t.mock.timers.tick(179999); await Promise.resolve(); await Promise.resolve();
  assert.equal(fini, false);
  t.mock.timers.tick(1); await p;
  assert.match(l[5], /pas confirmée \(trop-long\)/);
});

test('branchement : op réservée au robot « Classement », POST, avant toute autre lecture du passage complet', () => {
  const ref = (/** @type {string} */ w) => `x/y/.github/workflows/${w}@refs/heads/main`;
  assert.equal(opAutorisee('listesuivie', ref('compta-classement.yml')), true);
  for (const w of ['compta-journal.yml', 'compta-intermediaires.yml', 'recette.yml']) assert.equal(opAutorisee('listesuivie', ref(w)), false, w);
  const s = readFileSync(new URL('../compta/preuves/classement.mjs', import.meta.url), 'utf8'), corps = s.slice(s.indexOf('async function main'));
  assert.ok(corps.indexOf('await etapeListeSuivie({ an: AN, appel: appli })') > 0 && corps.indexOf('etapeListeSuivie') < corps.indexOf('await appli('));
  assert.match(readFileSync(new URL('../api/compta.js', import.meta.url), 'utf8'), /op === 'listesuivie'\) return req\.method === 'POST' \?/);
});
