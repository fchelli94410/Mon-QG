// Lot 52b-code (étape 52) : aucune valeur privée des réglages (adresse mail, numéro, adresse postale, montant, nom d'une autre personne) dans
// le dépôt public, hors config/ (essais 72h et 72i). Le message donne le fichier, la ligne et le genre, JAMAIS la valeur (journal public) :
// aucune valeur n'est passée à assert, toute erreur de lecture a un message fixe.
//  - Code, robots, scripts, PC, réglages de GitHub : zéro, sauf ligne motivée (« permis » du compte).
//  - tests/ et docs/ : restes comptés par fichier et par genre dans tests/valeurs-privees-restantes.json ; ce compte ne fait que baisser
//    (lots 52c et 52d) ; aucune ligne AJOUTÉE depuis origin/main ne porte une valeur, même à compte égal (une ligne déplacée passe).
// Refusé ? Remplacer le montant par « [montant] » ou un montant inventé, le nom par un rôle (« le cabinet »), l'adresse par x@exemple.fr. La valeur
// est déjà publiée sur la branche : l'effacer, pas seulement la compter. Coïncidence avec un chiffre public (loi, taux), ou réglage rechiffré avec
// une valeur déjà écrite ailleurs : { fichier, genre, lignes, raison } dans « permis », sans recopier la valeur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { octetsDonnee, RAISON } from './donnees-lues.js';
import { empreintesNoms, empreintesVraies } from './aide-empreintes.js';
import { valeursPrivees, genres, siren } from './aide-valeurs-privees.js';

const RACINE = fileURLToPath(new URL('..', import.meta.url));
const COMPTE = JSON.parse(readFileSync(new URL('./valeurs-privees-restantes.json', import.meta.url), 'utf8'));
const RESTES = /^(?:tests|docs)\//;
const cherche = (/** @type {string} */ f) => !!f && !f.startsWith('config/') && !f.endsWith('.enc') && f !== 'package-lock.json';
const git = (/** @type {string[]} */ ...a) => {
  try { return execFileSync('git', a, { cwd: RACINE, encoding: 'utf8', maxBuffer: 1 << 29, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { throw new Error(`git ${a[0]} : échec (détail non montré)`); }
};

/** Lignes d'un texte qui portent une valeur : numéro de ligne et genre. @param {string} texte @param {import('./aide-valeurs-privees.js').Valeurs} v */
export const lignesPrivees = (texte, v) => (genres(texte, v).length ? texte.split('\n').flatMap((l, i) => genres(l, v).map((genre) => ({ ligne: i + 1, genre }))) : []);

/** Refus d'un relevé contre le compte. @param {{ fichier: string, ligne: number, genre: string }[]} vus @param {any} compte */
export function depasse(vus, compte) {
  const n = new Map();
  for (const x of vus) { const k = `${x.fichier}\n${x.genre}`; n.set(k, [...(n.get(k) || []), x.ligne]); }
  return [...n].flatMap(([k, lignes]) => {
    const [fichier, genre] = k.split('\n'), p = compte.permis.find((/** @type {any} */ x) => x.fichier === fichier && x.genre === genre);
    const droit = (RESTES.test(fichier) ? (compte.restes[fichier] || {})[genre] || 0 : 0) + (p ? p.lignes : 0);
    return lignes.length > droit ? [`${fichier} : ${genre} : ${lignes.length} ligne(s), ${droit} permise(s) : ${lignes.slice(0, 12).join(', ')}`] : [];
  });
}

/** Lignes ajoutées par un « git diff -U0 », sans celles seulement déplacées. @param {string} diff */
export function ajoutees(diff) {
  let fichier = '', n = 0, corps = false;
  const plus = /** @type {{ fichier: string, ligne: number, texte: string }[]} */ ([]), moins = new Map();
  for (const l of diff.split('\n')) {
    const h = /^@@ -\S+ \+(\d+)/.exec(l);
    if (l.startsWith('diff --git ')) corps = false;
    else if (h) { n = Number(h[1]); corps = true; }
    else if (!corps) { if (l.startsWith('+++ ')) fichier = l.slice(4).replace(/^b\//, '').replace(/\t$/, ''); }
    else if (l.startsWith('+')) plus.push({ fichier, ligne: n++, texte: l.slice(1) });
    else if (l.startsWith('-')) { const t = l.slice(1).trim(); moins.set(t, (moins.get(t) || 0) + 1); }
  }
  return plus.filter((x) => { const t = x.texte.trim(), r = moins.get(t) || 0; if (r) moins.set(t, r - 1); return !r; });
}

const REGLAGES = readdirSync(new URL('./donnees/', import.meta.url)).map((n) => n.replace(/\.enc$/, '')).filter((n, i, l) => /^reglages-.*\.json$/.test(n) && l.indexOf(n) === i);
const lus = REGLAGES.map((n) => octetsDonnee(n)), vrais = empreintesVraies && lus.length >= 15 && lus.every(Boolean);
const testCle = vrais ? test : /** @type {typeof test} */ (/** @type {any} */ ((/** @type {string} */ nom) => test(nom, { skip: RAISON }, () => {})));
const ORGA = JSON.parse(readFileSync(new URL('../config/organisation.json', import.meta.url), 'utf8'));
const vraies = () => valeursPrivees(lus.map((x) => String(x)), empreintesNoms.personnes, [ORGA.prenom, ORGA.nom]);

testCle('52b-1 : les vraies valeurs sont lues, et aucune ne reste hors du compte', () => {
  const v = vraies();
  for (const [quoi, plancher] of /** @type {[('mails' | 'numeros' | 'montants' | 'personnes'), number][]} */ ([['mails', 15], ['numeros', 12], ['montants', 280], ['personnes', 16]])) assert.ok(v[quoi].size >= plancher, `${quoi} : ${v[quoi].size} valeurs lues, ${plancher} attendues au moins`);
  const vus = [];
  let lusFichiers = 0;
  for (const fichier of git('ls-files', '-z').split('\0').filter(cherche)) {
    let b;
    try { b = readFileSync(RACINE + fichier); } catch { continue; } // retiré du dossier de travail, pas encore de git
    if (b.subarray(0, 8000).includes(0)) continue; // image
    lusFichiers++;
    for (const x of [...lignesPrivees(b.toString('utf8'), v), ...genres(fichier, v).map((genre) => ({ ligne: 0, genre }))]) vus.push({ fichier, ...x }); // ligne 0 : le nom du fichier
  }
  assert.ok(lusFichiers > 900, `${lusFichiers} fichiers lus`);
  assert.deepEqual(depasse(vus, COMPTE), [], 'valeur privée dans le dépôt public : voir en tête de cet essai');
});

testCle('52b-2 : aucune ligne ajoutée depuis origin/main ne porte une valeur privée, même à compte égal', (t) => {
  let base = '';
  try { base = git('merge-base', 'origin/main', 'HEAD').trim(); } catch { /* dit plus bas */ }
  if (!base) { assert.ok(!process.env.GITHUB_ACTIONS, 'historique git absent en recette : lignes ajoutées non contrôlées'); t.skip('origin/main absent sur ce poste'); return; }
  const v = vraies(), motives = (/** @type {string} */ f, /** @type {string} */ g) => COMPTE.permis.some((/** @type {any} */ x) => x.fichier === f && x.genre === g);
  const vus = ajoutees(git('-c', 'core.quotepath=off', 'diff', '-U0', '--no-color', '--no-ext-diff', base)).filter((x) => cherche(x.fichier))
    .flatMap((x) => genres(x.texte, v).filter((g) => !motives(x.fichier, g)).map((g) => `${x.fichier}:${x.ligne} : ${g}`));
  assert.deepEqual(vus, [], 'ligne ajoutée avec une valeur privée : voir en tête de cet essai');
});

test('52b-3 : le compte est bien formé : restes seulement dans tests/ et docs/, chaque ligne motivée a sa raison', () => {
  const GENRES = ['adresse mail', 'adresse postale', 'montant', 'nom', 'numéro'];
  for (const [f, g] of Object.entries(COMPTE.restes)) assert.ok(RESTES.test(f) && Object.entries(g).every(([k, n]) => GENRES.includes(k) && Number.isInteger(n) && n > 0), f);
  for (const p of COMPTE.permis) assert.ok(p.fichier && GENRES.includes(p.genre) && p.lignes > 0 && String(p.raison || '').length >= 20, p.fichier);
});

// ——— Formes vues, sur un réglage inventé.
const INVENTE = JSON.stringify({ valeurs: { a: { mail: 'jeanne.exemple@exemple.fr', compte: 'compte 40718293655', rue: '12 rue des Exemples, Ville', solde: 4321.98, note: 'payé 1 234,56 € puis 87,65 €' } } }); // inventé
const v0 = valeursPrivees([INVENTE], ['72fb7fa5901adf3b'], ['Paul', 'Exemple']); // empreinte de « zoubida »

test('52b-4 : chaque forme d’une valeur est vue ; format, chiffre rond, petit montant, SIREN et nom de l’utilisateur sont permis', () => {
  for (const [l, g] of /** @type {[string, string][]} */ ([['// écrit à Jeanne.Exemple@exemple.fr', 'adresse mail'], ['re: jeanne\\.exemple@exemple\\.fr', 'adresse mail'], ['IBAN 4071 8293 655', 'numéro'], ['n° 40718293655', 'numéro'],
    ['au 12, rue des exemples', 'adresse postale'], ['soit 4 321,98 €', 'montant'], ['soit 4\u202f321,98', 'montant'], ['4321.98', 'montant'], ['4.321,98', 'montant'], ['4,321.98', 'montant'], ['x: 432198,', 'montant'], ['x: 123_456', 'montant'], ['-1234,56', 'montant'], // inventé
    ['bail de Zoubida', 'nom'], ['BAIL ZOUBIDA', 'nom']])) assert.deepEqual(genres(l, v0), [g], l);
  for (const l of ['« 9 876,54 € »', '4 321,97', '4 321 €', '87,65 €', 'x@exemple.fr', 'M. Paul Exemple', '14321,98', '4 321,98 %', '2026-12-23', 'a4321980']) assert.deepEqual(genres(l, v0), [], l); // inventé
  assert.ok(siren('732829320') && !siren('732829321'));
});

test('52b-5 : hausse, échange à compte égal et code refusés ; baisse et déplacement acceptés ; aucun message ne cite la valeur', () => {
  const c = { restes: { 'docs/A.md': { montant: 2 } }, permis: [{ fichier: 'api/x.js', genre: 'nom', lignes: 1, raison: 'x' }] };
  const l = (/** @type {string} */ fichier, /** @type {string} */ genre, /** @type {number[]} */ ...n) => n.map((ligne) => ({ fichier, ligne, genre }));
  assert.deepEqual(depasse([...l('docs/A.md', 'montant', 1, 2), ...l('api/x.js', 'nom', 4)], c), []);
  assert.deepEqual(depasse(l('docs/A.md', 'montant', 1), c), [], 'baisse');
  assert.deepEqual(depasse(l('docs/A.md', 'montant', 1, 2, 9), c), ['docs/A.md : montant : 3 ligne(s), 2 permise(s) : 1, 2, 9']);
  assert.deepEqual(depasse(l('api/y.js', 'montant', 7), c), ['api/y.js : montant : 1 ligne(s), 0 permise(s) : 7']);
  const diff = ['diff --git a/docs/A.md b/docs/A.md', '--- a/docs/A.md', '+++ b/docs/A.md', '@@ -3 +3 @@', '-reste 1 234,56', '+reste 4 321,98', '@@ -9,2 +8,0 @@', '-ligne déplacée 1 234,56', '--- tiret', // inventé
    'diff --git a/docs/B.md b/docs/B.md', '--- /dev/null', '+++ b/docs/B.md', '@@ -0,0 +1,2 @@', '+  ligne déplacée 1 234,56', '+++ plus'].join('\n'); // inventé
  assert.deepEqual(ajoutees(diff).map((x) => `${x.fichier}:${x.ligne} ${genres(x.texte, v0)}`), ['docs/A.md:3 montant', 'docs/B.md:2 ']);
  assert.deepEqual(lignesPrivees('a\nsoit 4 321,98 €\n', v0), [{ ligne: 2, genre: 'montant' }]); // inventé
});

test('52b-6 : réglage abîmé, vide, ou empreintes abîmées : échec avec un message fixe, sans extrait du texte', async () => {
  const { lireEmpreintes } = await import('./aide-empreintes.js');
  const dit = (/** @type {() => any} */ f) => { try { f(); } catch (e) { return String(/** @type {any} */ (e).stack); } return ''; };
  for (const f of [() => valeursPrivees([INVENTE.slice(0, -9)], [], []), () => valeursPrivees(['{"valeurs":{}}'], [], []), () => lireEmpreintes('secret-4321,98'), () => lireEmpreintes('{"personnes":["jeanne"],"societesLieux":[]}')]) { // inventé
    const m = dit(f);
    assert.ok(/réglage privé n° 1 : (?:fichier illisible|aucune valeur)|empreintes des noms : /.test(m), 'message attendu');
    assert.ok(!/jeanne|4321|SyntaxError/i.test(m), 'le message cite le texte');
  }
});
