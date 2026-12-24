// T13 (07/12/2026) : l'appli lancée pour une AUTRE personne, en 2027, puis avec des réglages vides.
// Copie du code (api/, public/, robots/, pc/…) et de config/ dans un dossier à part ; les réglages y sont rendus anonymes (biens, sociétés, cabinet, prénom
// remplacés par des noms neutres, clés inchangées) et l'horloge est mise au 15/06/2027. Chaque module de api/ est chargé et
// ses valeurs exportées (hors fonctions) sont lues : toute valeur de Franck qui y reste vient du code, pas des réglages.
// Les fuites déjà connues sont listées « à corriger » (tests/autre-personne.connues.json, points 2 à 5) ; toute NOUVELLE fuite
// fait échouer le test. Réglages vides : le chargement doit s'arrêter avec un message clair, jamais tourner avec ses valeurs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { RACINE, MOTS_FIXES, motsDesReglages, plier } from './_valeurs_en_dur.mjs';

const CONNUS = path.join(RACINE, 'tests', 'autre-personne.connues.json');
const ANNEE_TEST = 2027;
const PRIVE = '_prive_genere.json'; // écrit par tests/syntaxe.sh

/** Remplacements des valeurs de Franck par des valeurs neutres, dans les VALEURS des réglages (jamais les clés). */
function remplacements() {
  const r = motsDesReglages();
  // les fournisseurs restent : leurs robots de collecte sont des connecteurs du code (comme Airbnb), choisis dans les réglages
  const mots = [...r.lieu, ...r.societe, ...MOTS_FIXES.personne, ...MOTS_FIXES.cabinet, ...MOTS_FIXES.societe];
  // les identifiants internes des sociétés (« fci », « chelsy », en minuscules) restent : ce sont des clés des réglages ;
  // leurs noms affichés (« FCI », « Chelsy ») sont remplacés
  const ids = new Set(Object.keys(JSON.parse(readFileSync(path.join(RACINE, 'config', 'gestion.json'), 'utf8')).societes || {}));
  return mots.map((w, i) => {
    const motif = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ -]/g, '[ -]?');
    const re = ids.has(w) ? new RegExp(`(?<![\\p{L}0-9])(?:${motif.toUpperCase()}|${motif[0].toUpperCase() + motif.slice(1)})(?![\\p{L}0-9])`, 'gu') : new RegExp(`(?<![\\p{L}0-9])${motif}(?![\\p{L}0-9])`, 'giu');
    return [re, /^\d+$/.test(w) ? '9'.repeat(w.length) : `Neutre${i}`];
  });
}
const CLES = new Set();
const lesCles = (v) => { if (Array.isArray(v)) v.forEach(lesCles); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { CLES.add(k); lesCles(x); } };
const neutraliser = (v, R) => {
  if (typeof v === 'string') { if (v.startsWith('@') || (CLES.has(v) && /^[a-z0-9_]+$/.test(v))) return v; // renvois internes (motif, clé d'un réglage) inchangés
    let s = v.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); for (const [re, x] of R) s = s.replace(re, x); return s === v.normalize('NFD').replace(/[\u0300-\u036f]/g, '') ? v : s; }
  if (Array.isArray(v)) return v.map((x) => neutraliser(x, R));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, neutraliser(x, R)]));
  return v;
};

function copie(transformer) {
  const d = mkdtempSync(path.join(tmpdir(), 'autre-'));
  for (const x of ['api', 'compta', 'config', 'public', 'robots', 'pc', 'scripts', 'outils']) if (existsSync(path.join(RACINE, x))) cpSync(path.join(RACINE, x), path.join(d, x), { recursive: true, filter: (s) => !s.includes('node_modules') });
  writeFileSync(path.join(d, 'package.json'), readFileSync(path.join(RACINE, 'package.json')));
  symlinkSync(path.join(RACINE, 'node_modules'), path.join(d, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir'); // C88 : jonction sous Windows (lien refusé sans droits, EPERM)
  for (const f of readdirSync(path.join(d, 'config')).filter((x) => x.endsWith('.json'))) {
    const p = path.join(d, 'config', f);
    writeFileSync(p, JSON.stringify(transformer(JSON.parse(readFileSync(p, 'utf8')), f), null, 1));
  }
  // étape 72 : les réglages privés, posés sur config/ par api/_prive.js, sont aussi des réglages : une autre personne a les siens
  const prive = path.join(d, 'api', PRIVE);
  const jeu = transformer(JSON.parse(readFileSync(prive, 'utf8')), PRIVE);
  // lot 72h : un chemin peut nommer une entrée (« boites.id=… ») : il est réécrit comme dans config/prives.json, sinon sa valeur ne serait pas posée
  for (const x of Object.values(jeu)) x.valeurs = Object.fromEntries(Object.entries(x.valeurs).map(([k, v]) => [transformer(k, PRIVE), v]));
  writeFileSync(prive, JSON.stringify(jeu));
  return d;
}

// Programme lancé dans la copie : horloge au 15/06/2027, chaque module chargé, valeurs exportées mises en texte.
const PROGRAMME = `
const Vrai = Date, FIXE = Vrai.UTC(${ANNEE_TEST}, 5, 15, 10);
globalThis.Date = class extends Vrai { constructor(...a) { if (a.length) super(...a); else super(FIXE); } static now() { return FIXE; } };
const { readdirSync } = await import('node:fs');
const vu = new WeakSet();
const texte = (v, prof = 0) => {
  if (prof > 6 || v == null) return '';
  if (typeof v === 'string') return /^[a-z0-9_]+$/.test(v) ? '' : v + ' '; // clé interne (« fci », « arles ») : renvoi aux réglages, pas un texte
  if (typeof v === 'number' || typeof v === 'boolean') return String(v) + ' ';
  if (typeof v === 'function') return '';
  if (v instanceof RegExp) return v.source + ' ';
  if (typeof v !== 'object' || vu.has(v)) return '';
  vu.add(v);
  if (v instanceof Map) return [...v.entries()].map(([k, x]) => texte(k, prof + 1) + texte(x, prof + 1)).join('');
  if (v instanceof Set) return [...v].map((x) => texte(x, prof + 1)).join('');
  return Object.values(v).map((x) => texte(x, prof + 1)).join('');
};
const res = {};
for (const f of readdirSync('api').filter((x) => /^_.*\\.js$/.test(x) && x !== '_config.js').sort()) { // _config.js = les réglages eux-mêmes
  try { const m = await import('./api/' + f); res[f] = Object.fromEntries(Object.entries(m).map(([k, v]) => [k, texte(v)]).filter(([, t]) => t)); }
  catch (e) { res[f] = { '!erreur': String(e && e.message || e).slice(0, 300) }; }
}
process.stdout.write(JSON.stringify(res), () => process.exit(0));
`;

function lancer(d) {
  return JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', PROGRAMME], { cwd: d, env: { ...process.env, TZ: 'Europe/Paris' }, maxBuffer: 256 * 1024 * 1024 }).toString());
}

/** Fuites : { « module|export » : [mots de Franck trouvés] } ; un module qui ne se charge plus = fuite « !chargement ». */
function fuites(res) {
  // seulement les mots remplacés dans les réglages de la copie : s'ils restent, ils viennent du code
  const mots = remplacements().map(([re]) => re);
  const out = {};
  for (const [f, exp] of Object.entries(res)) for (const [k, t] of Object.entries(exp)) {
    if (k === '!erreur') { out[`${f}|!chargement`] = ['ne se charge pas']; if (process.env.AUTRE_PERSONNE_DETAIL) console.error(f, t); continue; }
    const p = t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const trouves = [...new Set(mots.flatMap((re) => { re.lastIndex = 0; return (p.match(re) || []).map(plier); }))];
    if (trouves.length) out[`${f}|${k}`] = trouves.sort();
  }
  return out;
}

let resultat;
test('T13 : autre personne en 2027 : aucune nouvelle valeur de Franck dans ce que le code fournit', { timeout: 300000 }, (t) => {
  const R = remplacements();
  for (const f of readdirSync(path.join(RACINE, 'config')).filter((x) => x.endsWith('.json'))) lesCles(JSON.parse(readFileSync(path.join(RACINE, 'config', f), 'utf8')));
  lesCles(JSON.parse(readFileSync(path.join(RACINE, 'api', PRIVE), 'utf8')));
  const d = copie((j) => neutraliser(j, R));
  try { resultat = lancer(d); } finally { rmSync(d, { recursive: true, force: true }); }
  const f = fuites(resultat);
  if (process.argv.includes('--creer-connus') || process.env.AUTRE_PERSONNE_CREER) writeFileSync(CONNUS, JSON.stringify({ note: "Fuites connues (07/12/2026, exigence T13) : valeurs de Franck encore fournies par le code quand les réglages sont ceux d'une autre personne. À corriger par les points 2 à 5 ; la liste ne fait que baisser.", fuites: f }, null, 1) + '\n');
  const connus = JSON.parse(readFileSync(CONNUS, 'utf8')).fuites;
  const nouvelles = Object.entries(f).flatMap(([k, mots]) => mots.filter((w) => !(connus[k] || []).includes(w)).map((w) => `${k} : ${w}`));
  const corrigees = Object.entries(connus).flatMap(([k, mots]) => mots.filter((w) => !(f[k] || []).includes(w)).map((w) => `${k} : ${w}`));
  t.diagnostic(`à corriger (points 2 à 5) : ${Object.values(f).flat().length} fuites dans ${Object.keys(f).length} valeurs exportées`);
  if (corrigees.length) t.diagnostic(`corrigées, à retirer de tests/autre-personne.connues.json : ${corrigees.join(' ; ')}`);
  assert.deepEqual(nouvelles, [], 'Valeur de Franck fournie par le code alors que les réglages sont ceux d\'une autre personne');
  assert.ok(Object.keys(resultat).length >= 100, 'tous les modules de api/ ont été essayés');
});

test('T13 : réglages vides : arrêt avec un message clair, jamais les valeurs de Franck', { timeout: 120000 }, () => {
  const d = copie((j, f) => (f === 'boites.json' || f === 'lmnp.json' || f === 'gestion.json' ? { version: 1 } : j));
  let sortie = '', erreur = '';
  try { sortie = execFileSync(process.execPath, ['--input-type=module', '-e', "await import('./api/_config.js'); process.stdout.write('chargé')"], { cwd: d, stdio: 'pipe' }).toString(); }
  catch (e) { erreur = String(/** @type {any} */ (e).stderr || ''); } finally { rmSync(d, { recursive: true, force: true }); }
  assert.notEqual(sortie, 'chargé', 'réglages vides acceptés en silence');
  assert.match(erreur, /Configuration invalide|config/i, 'le message dit que les réglages sont à remplir');
});
