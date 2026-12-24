// Lot 52b-code (étape 52) : aucune valeur privée des réglages (adresse mail, numéro, adresse postale, montant, nom d'une autre personne) dans
// le dépôt public, hors config/ (essais 72h et 72i). Le message donne le fichier, la ligne et le genre, JAMAIS la valeur (journal public) :
// aucune valeur n'est passée à assert, toute erreur de lecture a un message fixe.
//  - Code, robots, scripts, PC, réglages de GitHub : zéro, sauf ligne motivée (« permis » du compte).
//  - tests/ et docs/ : restes comptés par fichier et par genre dans tests/valeurs-privees-restantes.json ; ce compte ne fait que baisser
//    (lots 52c et 52d) ; aucune ligne AJOUTÉE depuis origin/main ne porte une valeur, même à compte égal (une ligne déplacée passe).
// Refusé ? Remplacer le montant par « [montant] » ou un montant inventé, le nom par un rôle (« le cabinet »), l'adresse par x@exemple.fr. La valeur
// est déjà publiée sur la branche : l'effacer, pas seulement la compter. Montant entier inventé tombé sur un vrai : finir la ligne par « // inventé ».
// Fichier renommé : renommer aussi sa clé dans « restes ». Coïncidence avec un chiffre public (loi, taux), ou réglage rechiffré avec
// une valeur déjà écrite ailleurs : { fichier, genre, lignes, raison } dans « permis », sans recopier la valeur.
// Ce que la recherche ne voit pas : « NON VU » en tête de tests/aide-valeurs-privees.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { lstatSync, readdirSync, readlinkSync, realpathSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { COMMIT_ATTENDU, DEPOT, octetsDonnee, octetsSansLien, RAISON } from './donnees-lues.js';
import { empreintesNoms, empreintesVraies } from './aide-empreintes.js';
import { valeursPrivees, genres, siren } from './aide-valeurs-privees.js';

const RACINE = fileURLToPath(DEPOT); // ce dépôt, ou la branche lue par le robot valeurs-branche.yml
/** Réglage du dépôt contrôlé ; illisible : message fixe, jamais un extrait. @param {string} f */
const json = (f) => { try { return JSON.parse(octetsSansLien(new URL(f, DEPOT)).toString('utf8')); } catch { throw new Error(`${f} : fichier illisible`); } };
const COMPTE = json('tests/valeurs-privees-restantes.json');
const RESTES = /^(?:tests|docs)\//;
const cherche = (/** @type {string} */ f) => !!f && !f.startsWith('config/') && !f.endsWith('.enc') && f !== 'package-lock.json';
const git = (/** @type {string[]} */ ...a) => {
  try { return execFileSync('git', a, { cwd: RACINE, encoding: 'utf8', maxBuffer: 1 << 29, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { throw new Error(`git ${a[0]} : échec (détail non montré)`); }
};

/** Octets d'un fichier suivi par git ; un lien : son texte, jamais suivi ; absent ou sous-module : null. @param {string} f */
export function octets(f) {
  try {
    const e = lstatSync(RACINE + f);
    return e.isDirectory() ? null : e.isSymbolicLink() ? Buffer.from(readlinkSync(RACINE + f)) : octetsSansLien(pathToFileURL(RACINE + f));
  } catch (e) { if (/** @type {any} */ (e).code === 'ENOENT') return null; throw new Error('fichier du dépôt illisible (nom non montré)'); }
}
/** Un octet nul au début : image, PDF… (jugé sur le contenu, jamais sur .gitattributes). @param {Buffer | null} b */
export const image = (b) => !!b && b.subarray(0, 8000).includes(0);

const INVENTES = 'tests/donnees-inventees/'; // exemples inventés : un JSON ne peut pas porter « // inventé »
/** Genres d'une ligne d'un fichier. @param {string} fichier @param {string} l @param {import('./aide-valeurs-privees.js').Valeurs} v */
const deLigne = (fichier, l, v) => genres(l, v, fichier.startsWith(INVENTES) || undefined);
/** Lignes d'un texte qui portent une valeur : numéro de ligne et genre. @param {string} texte @param {import('./aide-valeurs-privees.js').Valeurs} v */
export const lignesPrivees = (texte, v, fichier = '') => (genres(texte, v, false).length ? texte.split('\n').flatMap((l, i) => deLigne(fichier, l, v).map((genre) => ({ ligne: i + 1, genre }))) : []);

/** Genres vus dans un nom de fichier (sans son extension, qui cacherait la fin d'une adresse). @param {string} f @param {import('./aide-valeurs-privees.js').Valeurs} v */
const duNom = (f, v) => genres(f.replace(/\.[a-z0-9]{1,5}$/i, ''), v);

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
  let fichier = '', avant = '', n = 0, corps = false;
  const plus = /** @type {{ fichier: string, ligne: number, texte: string }[]} */ ([]), moins = new Map();
  for (const l of diff.split('\n')) {
    const h = /^@@ -\S+ \+(\d+)/.exec(l);
    if (l.startsWith('diff --git ')) corps = false;
    else if (h) { n = Number(h[1]); corps = true; }
    else if (!corps) {
      if (l.startsWith('--- ')) avant = l.slice(4).replace(/^a\//, '').replace(/\t$/, '');
      if (l.startsWith('+++ ')) fichier = l.slice(4).replace(/^b\//, '').replace(/\t$/, '');
    }
    else if (l.startsWith('+')) plus.push({ fichier, ligne: n++, texte: l.slice(1) });
    else if (l.startsWith('-') && cherche(avant)) { // une ligne sortie de config/ n'est pas « déplacée »
      const t = l.slice(1).trim(); moins.set(t, (moins.get(t) || 0) + 1); }
  }
  return plus.filter((x) => { const t = x.texte.trim(), r = moins.get(t) || 0; if (r) moins.set(t, r - 1); return !r; });
}

const REGLAGES = readdirSync(new URL('tests/donnees/', DEPOT)).map((n) => n.replace(/\.enc$/, '')).filter((n, i, l) => /^reglages-.*\.json$/.test(n) && l.indexOf(n) === i);
const lus = REGLAGES.map((n) => octetsDonnee(n)), vrais = empreintesVraies && lus.length >= 15 && lus.every(Boolean);
const testCle = vrais ? test : /** @type {typeof test} */ (/** @type {any} */ ((/** @type {string} */ nom) => test(nom, { skip: RAISON }, () => {})));
const ORGA = json('config/organisation.json');
const CONFIG = new URL('config/', DEPOT), publics = () => readdirSync(CONFIG).filter((n) => n.endsWith('.json')).map((n) => octetsSansLien(new URL(n, CONFIG)).toString('utf8'));
const vraies = () => valeursPrivees(lus.map((x) => String(x)), empreintesNoms.personnes, [ORGA.prenom, ORGA.nom], publics());

test('52b-0 : le dépôt lu est bien celui à contrôler, au commit attendu', { skip: !COMMIT_ATTENDU && 'seulement pour le robot valeurs-branche.yml' }, () => {
  assert.equal(realpathSync(git('rev-parse', '--show-toplevel').trim()) + '/', RACINE, 'racine git');
  assert.equal(git('rev-parse', 'HEAD').trim(), COMMIT_ATTENDU, 'commit');
});

testCle('52b-1 : les vraies valeurs sont lues, et aucune ne reste hors du compte', () => {
  const v = vraies();
  for (const [quoi, plancher] of /** @type {[('mails' | 'numeros' | 'montants' | 'personnes'), number][]} */ ([['mails', 15], ['numeros', 12], ['montants', 500], ['personnes', 16]])) assert.ok(v[quoi].size >= plancher, `${quoi} : ${v[quoi].size} valeurs lues, ${plancher} attendues au moins`);
  const vus = [], noms = /** @type {string[]} */ ([]);
  let lusFichiers = 0;
  for (const fichier of git('ls-files', '-z').split('\0').filter(cherche)) {
    const b = octets(fichier);
    if (!b || image(b)) continue; // retiré du dossier de travail mais pas encore de git, ou image
    lusFichiers++;
    for (const x of lignesPrivees(b.toString('utf8'), v, fichier)) vus.push({ fichier, ...x });
    for (const g of duNom(fichier, v)) noms.push(`un nom de fichier (dossier ${fichier.includes('/') ? fichier.split('/')[0] : 'racine'}, nom non montré) : ${g}`);
  }
  assert.ok(lusFichiers > 900, `${lusFichiers} fichiers lus`);
  assert.deepEqual(noms, [], 'valeur privée dans un nom de fichier : renommer le fichier');
  assert.deepEqual(depasse(vus, COMPTE), [], 'valeur privée dans le dépôt public : voir en tête de cet essai');
});

testCle('52b-2 : aucune ligne ajoutée depuis origin/main ne porte une valeur privée, même à compte égal', (t) => {
  let base = '';
  try { base = git('merge-base', 'origin/main', 'HEAD').trim(); } catch { /* dit plus bas */ }
  if (!base) { assert.ok(!process.env.GITHUB_ACTIONS, 'historique git absent en recette : lignes ajoutées non contrôlées'); t.skip('origin/main absent sur ce poste'); return; }
  const v = vraies(), motives = (/** @type {string} */ f, /** @type {string} */ g) => COMPTE.permis.some((/** @type {any} */ x) => x.fichier === f && x.genre === g);
  const lignes = ajoutees(git('-c', 'core.quotepath=off', 'diff', '-U0', '--text', '--no-color', '--no-ext-diff', base)); // --text : même un fichier marqué « -diff »
  const images = new Map([...new Set(lignes.map((x) => x.fichier))].map((f) => [f, image(octets(f))]));
  const vus = lignes.filter((x) => cherche(x.fichier) && !images.get(x.fichier))
    .flatMap((x) => deLigne(x.fichier, x.texte, v).filter((g) => !motives(x.fichier, g)).map((g) => `${duNom(x.fichier, v).length ? 'fichier au nom non montré' : x.fichier}:${x.ligne} : ${g}`));
  assert.deepEqual(vus, [], 'ligne ajoutée avec une valeur privée : voir en tête de cet essai');
});

test('52b-3 : le compte est bien formé : restes seulement dans tests/ et docs/, chaque ligne motivée a sa raison', () => {
  const GENRES = ['adresse mail', 'adresse postale', 'montant', 'montant entier', 'nom', 'numéro'];
  for (const [f, g] of Object.entries(COMPTE.restes)) assert.ok(RESTES.test(f) && Object.entries(g).every(([k, n]) => GENRES.includes(k) && Number.isInteger(n) && n > 0), f);
  for (const p of COMPTE.permis) assert.ok(p.fichier && GENRES.includes(p.genre) && p.lignes > 0 && String(p.raison || '').length >= 20, p.fichier);
});

// ——— Formes vues, sur un réglage inventé.
const INVENTE = JSON.stringify({ valeurs: { a: { mail: 'jeanne.exemple@exemple.fr', compte: 'compte 40718293655', rue: '12 rue des Exemples, Ville', solde: 4321.98, taxe: 6543.2, part: 7891, bis: 34567, rond: 12000, an: 2042, note: 'payé 1 234,56 € puis 87,65 €, impôt 5 678 €' } } }); // inventé
const v0 = valeursPrivees([INVENTE], ['7136c9efacb75770'], ['Paul', 'Exemple']); // empreinte de « capucine »

test('lot valeurs-branche : une image se juge sur son contenu ; un lien donne son texte ; dossier ou fichier absent : rien à lire', () => {
  assert.equal(image(octets('public/icons/apple-touch-icon.png')), true); assert.equal(image(octets('package.json')), false); assert.equal(image(null), false);
  assert.equal(octets('docs'), null); assert.equal(octets('docs/absent: 100%#?.md'), null);
});

test('52b-4 : chaque forme d’une valeur est vue ; format, chiffre rond, petit montant, SIREN et nom de l’utilisateur sont permis', () => {
  for (const [l, g] of /** @type {[string, string][]} */ ([['// écrit à Jeanne.Exemple@exemple.fr', 'adresse mail'], ['re: jeanne\\.exemple@exemple\\.fr', 'adresse mail'], ['IBAN 4071 8293 655', 'numéro'], ['n° 40718293655', 'numéro'],
    ['au 12, rue des exemples', 'adresse postale'], ['soit 4 321,98 €', 'montant'], ['soit 4\u202f321,98', 'montant'], ['4321.98', 'montant'], ['4.321,98', 'montant'], ['4,321.98', 'montant'], ['x: 432198,', 'montant'], ['x: 123_456', 'montant'], ['-1234,56', 'montant'], // inventé
    ['[1,4321.98]', 'montant'], ['[4321.98,7]', 'montant'], ['a,4321.98,b', 'montant'], ['[-432198,12]', 'montant'], ['x = 6543.2;', 'montant'], ['6 543,20 €', 'montant'], ['le 12 4 321,98', 'montant'], ['4 321,98 87,65', 'montant'], // inventé
    ['5 678 €', 'montant entier'], ['7 891', 'montant entier'], ['7891 €', 'montant entier'], ['7.891,00', 'montant entier'], ['34567', 'montant entier'], ['3456700', 'montant entier'], ['4071-8293  655', 'numéro'], // inventé
    ['bail de Capucine', 'nom'], ['BAIL CAPUCINE', 'nom']])) assert.deepEqual(genres(l, v0, false), [g], l);
  for (const l of ['« 9 876,54 € »', '4 321,97', '4 321 €', '87,65 €', 'x@exemple.fr', 'M. Paul Exemple', '14321,98', '2026-12-23', 'a4321980', '7891', '{7,891}', 'n° 2026-34567', '12 000 €', 'case 2042', '7 891 € // inventé']) assert.deepEqual(genres(l, v0, / inventé$/.test(l)), [], l); // inventé
  assert.deepEqual(genres('4 321,98 € // inventé', v0), ['montant'], 'à centimes : jamais une coïncidence'); // inventé
  assert.deepEqual(genres('5 678 €', valeursPrivees([INVENTE], [], [], ['{"seuil": "5 678 €"}'])), [], 'déjà dans un réglage public');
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
  assert.deepEqual(ajoutees(diff.replaceAll('docs/A.md', 'config/a.json')).map((x) => x.fichier + ':' + x.ligne), ['config/a.json:3', 'docs/B.md:1', 'docs/B.md:2'], 'une ligne sortie de config/ reste une ligne ajoutée');
  const suite = ['01', '02', '03', '04'], tel = valeursPrivees([JSON.stringify({ valeurs: { tel: ['+33', '6', ...suite].join(' ') } })], [], []); // par morceaux : contrôle de l'action 52
  for (const l of [['06', ...suite].join(' '), ['+33', '6', ...suite].join(' '), ['06', ...suite].join('')]) assert.deepEqual(genres(l, tel), ['numéro'], l);
  assert.deepEqual(duNom('docs/note-jeanne.exemple@exemple.fr.md', v0), ['adresse mail']);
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
