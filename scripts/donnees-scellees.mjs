// Vraies données des essais : les chiffrer sur ce poste avec une clé PUBLIQUE, sans jamais envoyer la copie en clair au dépôt public
// (24/12/2026). Boîte scellée de libsodium (crypto_box_seal), la méthode que GitHub demande pour ses propres secrets ; la paire de clés est
// tirée de la clé secrète QG_CLE_DONNEES_TEST, qui reste chez GitHub. Les fichiers d'avant (AES-256-GCM, donnees-test.mjs) se lisent toujours.
// Sceller (la copie en clair doit être ignorée par git) : node scripts/donnees-scellees.mjs sceller tests/donnees/<nom>
//   La clé publique est lue sur main (tests/donnees/cle-publique.txt) ; tant qu'elle n'y est pas, l'ajouter au bout de la commande.
// Clé publique, ou un fichier scellé s'ouvre-t-il ? Robot .github/workflows/donnees-scellees.yml (à la demande, journal sans contenu).
import fs from 'node:fs';
import path from 'node:path';
import { hkdfSync } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { dechiffrer } from './donnees-test.mjs';

// bibliothèque des essais, absente d'un poste pas remis à jour : les anciens fichiers s'y lisent quand même
const lib = await import('libsodium-wrappers').then(async ({ default: s }) => { await s.ready; return s; }, () => null);
const sodiumPret = () => { if (!lib) throw new Error('bibliothèque libsodium-wrappers absente : lancer npm ci'); return lib; };
const FORMAT = 'scelle-libsodium', DOSSIER = 'tests/donnees/', PUBLIQUE = DOSSIER + 'cle-publique.txt';

const paire = (/** @type {string|undefined} */ cleHex) => {
  const sodium = sodiumPret();
  const hex = String(cleHex || '').trim();
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error('clé des données de test absente ou mal formée (32 octets en hexadécimal attendus)');
  return sodium.crypto_box_seed_keypair(new Uint8Array(hkdfSync('sha256', Buffer.from(hex, 'hex'), Buffer.alloc(0), 'mon-qg donnees-scellees', sodium.crypto_box_SEEDBYTES)));
};

/** Clé publique (base64) tirée de la clé secrète : toujours la même. @param {string|undefined} cleHex */
export const clePublique = (cleHex) => Buffer.from(paire(cleHex).publicKey).toString('base64');

/** Texte du fichier .enc, que seule la clé secrète ouvre. @param {string} publique @param {Uint8Array} clair */
export function sceller(publique, clair) {
  const sodium = sodiumPret(), pk = Buffer.from(String(publique || '').trim(), 'base64');
  if (pk.length !== sodium.crypto_box_PUBLICKEYBYTES || pk.toString('base64') !== String(publique).trim()) throw new Error('clé publique absente ou mal formée');
  if (!clair.length) throw new Error('fichier vide : rien à sceller');
  return JSON.stringify({ format: FORMAT, data: Buffer.from(sodium.crypto_box_seal(clair, pk)).toString('base64') }) + '\n';
}

/** Octets d'un fichier .enc, scellé ou d'avant (AES-256-GCM). @param {string|undefined} cleHex @param {string} enc @returns {Buffer} */
export function ouvrir(cleHex, enc) {
  const e = JSON.parse(enc);
  if (e?.format === 'aes-256-gcm') return dechiffrer(cleHex, enc);
  if (e?.format !== FORMAT) throw new Error('fichier chiffré de forme inattendue');
  const { publicKey, privateKey } = paire(cleHex), data = Buffer.from(String(e.data), 'base64');
  if (data.toString('base64') !== e.data) throw new Error('fichier chiffré de forme inattendue');
  try { return Buffer.from(sodiumPret().crypto_box_seal_open(data, publicKey, privateKey)); } catch { throw new Error('fichier scellé abîmé, ou scellé pour une autre clé'); }
}

/** Entrées du robot : rien (clé publique seule), ou une branche claude/ et un .enc. Message fixe : l'entrée refusée n'est jamais recopiée. @param {{branche?: unknown, fichier?: unknown}} entrees */
export function entreesRobot({ branche, fichier }) {
  const b = String(branche || ''), f = String(fichier || '');
  if (!b && !f) return null;
  if (!b || !f) throw new Error('branche et fichier vont ensemble : un seul des deux est donné');
  if (!/^claude\/[\w][\w.-]*$/.test(b) || b.includes('..')) throw new Error('branche refusée : claude/<nom> attendu');
  if (!/^tests\/donnees\/[\w-][\w.-]*(\/[\w-][\w.-]*)*\.enc$/.test(f) || f.includes('..')) throw new Error('fichier refusé : tests/donnees/<nom>.enc attendu');
  return { branche: b, fichier: f };
}

const git = (/** @type {string[]} */ ...a) => spawnSync('git', a, { encoding: 'utf8' });

/** Scelle tests/donnees/<nom> dans <nom>.enc. @param {string} fichier @param {string} [donnee] clé publique, tant que main ne l'a pas */
function scellerFichier(fichier, donnee) {
  const rel = path.relative(process.cwd(), path.resolve(fichier)).split(path.sep).join('/');
  if (!rel.startsWith(DOSSIER) || rel.endsWith('.enc')) throw new Error('copie en clair attendue sous ' + DOSSIER + ' (lancer la commande à la racine du dépôt)');
  if (!fs.lstatSync(rel).isFile()) throw new Error('fichier ordinaire attendu');
  if (git('check-ignore', '-q', '--', rel).status !== 0) throw new Error('copie en clair non ignorée par git : ajouter son nom à .gitignore avant de sceller (dépôt public)');
  if (git('rev-parse', '-q', '--verify', 'origin/main').status !== 0) throw new Error('origin/main absent ici : git fetch origin main, pour y lire la clé publique');
  const main = git('show', 'origin/main:' + PUBLIQUE), publique = main.status === 0 ? main.stdout.trim() : donnee;
  if (!publique) throw new Error('clé publique pas encore sur main : la donner au bout de la commande (journal du robot donnees-scellees.yml)');
  if (donnee && donnee !== publique) throw new Error('clé publique donnée différente de celle de main');
  fs.writeFileSync(rel + '.enc', sceller(publique, fs.readFileSync(rel)));
  console.log('scellé : ' + rel + '.enc');
}

const COMMANDES = /** @type {Record<string, (...a: string[]) => void>} */ ({
  sceller: scellerFichier,
  'cle-publique': () => {
    const p = clePublique(process.env.QG_CLE_DONNEES_TEST);
    if (fs.existsSync(PUBLIQUE) && fs.readFileSync(PUBLIQUE, 'utf8').trim() !== p) throw new Error(PUBLIQUE + ' ne correspond pas à la clé secrète');
    console.log('clé publique : ' + p);
  },
  // entrées lues dans l'événement GitHub, jamais collées dans une commande ; écrites pour l'étape suivante seulement si elles sont permises
  entrees: () => {
    const x = entreesRobot(JSON.parse(fs.readFileSync(String(process.env.GITHUB_EVENT_PATH), 'utf8')).inputs || {});
    if (x) fs.appendFileSync(String(process.env.GITHUB_OUTPUT), `branche=${x.branche}\nfichier=${x.fichier}\n`);
  },
  // pas « verifier » : donnees-test.mjs, importé plus haut, réagit lui-même à ce mot
  controler: (fichier) => {
    if (!ouvrir(process.env.QG_CLE_DONNEES_TEST, fs.readFileSync(fichier, 'utf8')).length) throw new Error('fichier vide');
    console.log('le fichier s’ouvre avec la clé (contenu non montré)');
  },
});
if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const [, , nom, ...reste] = process.argv;
  // jamais la pile ni le texte d'une erreur imprévue (JSON.parse cite un extrait) : nos messages seulement
  try {
    if (!Object.hasOwn(COMMANDES, String(nom))) throw new Error('commande attendue : ' + Object.keys(COMMANDES).join(', '));
    COMMANDES[nom](...reste);
  } catch (e) { console.error(e instanceof SyntaxError ? 'fichier illisible (contenu non montré)' : /** @type {Error} */ (e).message); process.exitCode = 1; }
}
