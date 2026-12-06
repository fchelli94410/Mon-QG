// Garde-fous des erreurs et oublis du 24/11 au 04/12/2026 (demande de Franck du 04/12) :
// pour chaque incident, la cause, la règle et un test qui échoue si l'erreur revient.
// Les incidents déjà gardés ailleurs sont listés dans INCIDENTS : ce test vérifie que leur test existe toujours.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { controleCommun, BASE } from '../api/_commun.js';
import { calculerChiffres } from '../api/_lmnp.js';

const RACINE = new URL('..', import.meta.url).pathname;
const lire = (f) => fs.readFileSync(path.join(RACINE, f), 'utf8');

// Incident → test qui le garde (fichier + extrait du nom du test). Un test retiré ou renommé fait échouer ce contrôle.
export const INCIDENTS = [
  { incident: 'Tri des mails coupé à 60 s (fiches des documents sans budget, 04/12 10 h 16)', fichier: 'tests/tri-budget.test.js', nom: 'aucune étape de fin sans budget' },
  { incident: 'Attente restée ouverte alors que tout était reçu (autre fil) / question déjà réglée montrée', fichier: 'tests/fermeture-auto.test.js', nom: 'cas Fideliance' },
  { incident: 'Questions déjà réglées qui revenaient (Binance, Pinel, Soubrier, mails sans rapport)', fichier: 'tests/reglees.test.js', nom: '' },
  { incident: '9 cases « reçu » sans preuve', fichier: 'tests/autocontrole.test.js', nom: 'recu_sans_preuve' },
  { incident: 'Fideliance 1 032 € déduits deux fois (provision 408100)', fichier: 'tests/controles.test.js', nom: 'provisionsRededuites' },
  { incident: 'Cleerz 1 084,64 € possible doublon', fichier: 'tests/controles.test.js', nom: 'doublon possible détecté' },
  { incident: 'Écart d’arrondi de 0,02 € non tracé (prêt 2512920)', fichier: 'tests/garde-fous.test.js', nom: 'zéro écart' },
  { incident: 'Code en double (code/ et code/pb/)', fichier: 'tests/garde-fous.test.js', nom: 'aucun fichier de code en double' },
  { incident: 'Fichier de l’index sans dossier → 404', fichier: 'tests/compta-url.test.js', nom: '' },
  { incident: '20 règles contradictoires', fichier: 'tests/garde-fous.test.js', nom: 'registre des règles' },
  { incident: 'Scans lus avec des erreurs de chiffres (le relevé fait foi)', fichier: 'tests/controles.test.js', nom: 'retenirMontant' },
  { incident: 'Décisions dites à l’oral jamais écrites', fichier: 'tests/garde-fous.test.js', nom: 'décision dite' },
  { incident: 'Mise en ligne bloquée 24 h par la limite Vercel', fichier: 'tests/garde-fous.test.js', nom: 'limite Vercel' },
  { incident: 'Claude qui répond de mémoire au lieu de chercher d’abord', fichier: 'tests/carte.test.js', nom: 'chercher_document avant memoire' },
  { incident: 'Biens et chiffres écrits en dur dans le code', fichier: 'tests/config.test.js', nom: 'écrit en dur' },
  { incident: 'Coupure 57014 sur la recherche des fichiers de l’année', fichier: 'tests/souvenirs-pagination.test.js', nom: '' }
];

test('chaque incident des 10 derniers jours a toujours son test', () => {
  for (const i of INCIDENTS) {
    assert.ok(fs.existsSync(path.join(RACINE, i.fichier)), `${i.incident} : ${i.fichier} a disparu`);
    if (i.nom) assert.ok(lire(i.fichier).includes(i.nom), `${i.incident} : test « ${i.nom} » absent de ${i.fichier}`);
  }
});

// --- 0,02 € : cause = tolérance d'1 € dans le contrôle des chiffres communs. Règle : zéro écart, ou cause écrite.
const registre2026 = () => {
  const j = JSON.parse(lire('tests/registre-2026.json'));
  const obj = (v) => { const [h, ...l] = v; return l.map((r) => Object.fromEntries(h.map((c, k) => [c, r[k]]))); };
  return calculerChiffres({ charges: obj(j.Charges), recettes: obj(j.Recettes), amortissements: obj(j.Amortissements), reports: obj(j.Reports), an: 2026 });
};
test('zéro écart : 2 centimes d’écart sans cause écrite sont signalés', () => {
  const base = structuredClone(BASE);
  const id = 'loyer_bureau_sm_fci';
  const ou = base[id] || (base.flux && base.flux[id]);
  assert.ok(ou && ou.annees && ou.annees[2026] != null, 'flux du loyer FCI introuvable dans la base');
  ou.annees[2026] = Math.round((ou.annees[2026] + 0.02) * 100) / 100;
  const r = controleCommun(registre2026(), base, 2026).find((x) => x.libelle === 'Loyer du bureau payé par FCI');
  assert.equal(r.ecart, -2);
  assert.equal(r.ok, false, '2 centimes d’écart ne doivent plus passer');
});
test('zéro écart : un écart n’est accepté qu’avec sa cause écrite (config/commun.json › ecartsExpliques)', () => {
  const src = lire('api/_commun.js');
  assert.match(src, /ok: ecart === 0 \|\| !!explique/);
  assert.doesNotMatch(src, /Math\.abs\([^)]*\) <= \d/, 'aucune tolérance chiffrée dans le contrôle commun');
  assert.ok(Array.isArray(JSON.parse(lire('config/commun.json')).ecartsExpliques));
  for (const e of JSON.parse(lire('config/commun.json')).ecartsExpliques) assert.ok(e.cause && e.libelle && e.an && (e.ecart === undefined || Number.isInteger(e.ecart)), 'écart expliqué incomplet'); // 06/12 (DC4) : montant facultatif pour un écart N/N-1
  assert.doesNotMatch(lire('api/_fci.js'), /Math\.abs\([^)]*\) <= \d/, 'FCI : le bilan doit tomber juste');
});

// --- Code en double : cause = copie de travail gardée à côté de l'original (code/pb/). Règle : un seul exemplaire.
const SOURCES = ['api', 'public', 'robots', 'outils', 'pc'];
const fichiersCode = () => SOURCES.flatMap((d) => (fs.existsSync(path.join(RACINE, d)) ? fs.readdirSync(path.join(RACINE, d), { recursive: true }) : [])
  .map((f) => path.join(d, String(f)))).filter((f) => /\.(m?js|py|ps1)$/.test(f) && !f.includes('node_modules'));
test('aucun fichier de code en double dans le dépôt (même contenu à deux endroits)', () => {
  const vus = new Map();
  for (const f of fichiersCode()) {
    const h = crypto.createHash('sha1').update(lire(f)).digest('hex');
    assert.ok(!vus.has(h), `${f} est une copie de ${vus.get(h)}`);
    vus.set(h, f);
  }
  assert.ok(!fs.existsSync(path.join(RACINE, 'code')), 'dossier code/ : le code vit dans api/, public/, robots/');
});

// --- Fichiers trop gros : un fichier déjà gros ne grossit plus ; un nouveau fichier reste sous 700 lignes.
const PLAFONDS = { 'api/_lmnp.js': 1000, 'api/home.js': 840, 'api/_coeur/index.js': 820, 'api/_souvenirs.js': 680 }; // 04/12 audit 2 : synchro OneDrive sortie dans _memoire_onedrive.js (704 → 680)
test('taille des fichiers : les gros ne grossissent plus, les autres restent sous 700 lignes', () => {
  for (const f of fichiersCode()) {
    const n = lire(f).split('\n').length;
    const max = PLAFONDS[f] || 700;
    assert.ok(n <= max, `${f} : ${n} lignes (plafond ${max}) : découper ou sortir des données vers config/`);
  }
});

// --- 20 règles contradictoires : cause = règle ajoutée sans chercher l'ancienne. Règle : registre unique, une ligne par règle,
// les règles remplacées sont rayées dans la section 2 du registre.
test('registre des règles : identifiants uniques, section des règles remplacées, règle « chercher l’ancienne règle »', () => {
  const r = lire('docs/REGLES.md');
  const ids = [...r.matchAll(/^\| ([A-Z]{1,2}\d+[a-z]?) \|/gm)].map((m) => m[1]);
  const doubles = ids.filter((x, i) => ids.indexOf(x) !== i);
  assert.deepEqual(doubles, [], 'deux règles portent le même identifiant');
  assert.match(r, /## 2\. Règles remplacées/);
  assert.match(r, /chercher l.ancienne/i);
});

// --- Décisions dites à l'oral jamais écrites : cause = rien ne forçait l'écriture. Règle : toute décision est notée
// (noter_journal) avant la réponse, et retenir est appelé avant la réponse finale.
test('décision dite à l’oral : la règle d’écriture est dans les règles données à Claude', () => {
  const mcp = ['api/mcp.js', 'api/_outils_journee.js', 'api/_outils_notes.js', 'api/_outils_dossiers.js'].map(lire).join('\n');
  assert.match(mcp, /retenir/);
  assert.match(mcp, /noter_journal/);
  assert.match(lire('docs/REGLES.md'), /décision.*(noter_journal|journal)/i);
});

// --- Limite Vercel (100 mises en ligne par jour en gratuit) : cause = chaque push de branche créait une version.
// Règle : seules les poussées sur main sont mises en ligne ; au plus 12 fonctions (offre gratuite).
test('limite Vercel : les branches claude/ ne déclenchent pas de mise en ligne, 12 fonctions au plus', () => {
  const v = JSON.parse(lire('vercel.json'));
  assert.equal(v.git && v.git.deploymentEnabled && v.git.deploymentEnabled['claude/**'], false);
  const fonctions = fs.readdirSync(path.join(RACINE, 'api'), { recursive: true }).map(String)
    .filter((f) => /\.js$/.test(f) && !path.basename(f).startsWith('_') && !f.startsWith('_coeur'));
  assert.ok(fonctions.length <= 12, `${fonctions.length} fonctions Vercel (limite 12) : ${fonctions.join(', ')}`);
});
