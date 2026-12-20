// Règle 11 du plan (docs/PLAN-RECONSTRUCTION.md) et D120 : le dépôt est public ; les vraies données qui servent aux tests (FEC et
// grand livre LMNP 2025 du cabinet, exports des plateformes) n'y sont que CHIFFRÉES (<nom>.enc, AES-256-GCM, clé : secret GitHub
// QG_CLE_DONNEES_TEST, donné seulement à la recette et aux tests de main). La copie en clair, si elle existe sur un poste, est
// ignorée par git (.gitignore) et lue en premier.
// Sans copie en clair ni clé : en recette ou sur GitHub (CI), ÉCHEC (jamais sauté sans le dire) ; sur un poste ou pour la
// maintenance de nuit (QG_SANS_DONNEES_REELLES=1), les tests de ces fichiers sont sautés avec la raison.
import test from 'node:test';
import fs from 'node:fs';
import { dechiffrer } from '../scripts/donnees-test.mjs';

const D = new URL('./donnees/', import.meta.url);
const CLE = process.env.QG_CLE_DONNEES_TEST;
export const RAISON = 'vraies données chiffrées : clé QG_CLE_DONNEES_TEST absente sur ce poste (le test tourne en recette)';

/** octets d'un fichier de tests/donnees (chemin relatif), en clair ou déchiffré ; null si ni copie ni clé (hors CI) */
export function octetsDonnee(/** @type {string} */ nom) {
  const clair = new URL(nom, D), enc = new URL(nom + '.enc', D);
  if (fs.existsSync(clair) && fs.statSync(clair).isFile()) return fs.readFileSync(clair);
  if (CLE && fs.existsSync(enc)) {
    try { return dechiffrer(CLE, fs.readFileSync(enc, 'utf8')); } catch { throw new Error('D120 : ' + nom + '.enc illisible avec la clé (fichier abîmé ou autre clé)'); }
  }
  if (process.env.CI && !process.env.QG_SANS_DONNEES_REELLES) throw new Error('D120 : ' + nom + ' : ni copie en clair ni clé QG_CLE_DONNEES_TEST (le test bloquant ne peut pas lire la donnée chiffrée)');
  return null;
}

/** texte d'un fichier de tests/donnees ('' si indisponible : les tests du fichier sont alors sautés par testDonnees) */
export function donnee(/** @type {string} */ nom, /** @type {BufferEncoding} */ enc = 'utf8') {
  const o = octetsDonnee(nom);
  return o ? o.toString(enc) : '';
}

/** octets bruts ('' → Buffer vide si indisponible) */
export const donneeBrute = (/** @type {string} */ nom) => octetsDonnee(nom) || Buffer.alloc(0);

/** noms (sans .enc) des fichiers d'un dossier de tests/donnees */
export function nomsDonnees(/** @type {string} */ dossier) {
  return [...new Set(fs.readdirSync(new URL(dossier, D)).map((n) => n.replace(/\.enc$/, '')))].sort();
}

/**
 * `test` de node:test, sauté avec la raison si un des fichiers (ou dossiers « x/ ») nommés est indisponible sur ce poste
 * @param {...string} noms
 */
export function testDonnees(...noms) {
  // un dossier (nom finissant par « / ») est disponible si son premier fichier l'est
  const manque = noms.some((n) => octetsDonnee(n.endsWith('/') ? n + (nomsDonnees(n)[0] || '?') : n) === null);
  if (!manque) return test;
  const saute = /** @type {any} */ ((/** @type {string} */ nom, /** @type {any[]} */ ..._r) => test(nom, { skip: RAISON }, () => {}));
  return /** @type {typeof test} */ (saute);
}
