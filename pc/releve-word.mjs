// Relevé du Word de Franck « Collecte compta 2026 - sites et sources » (COL14, 07/12/2026) pour la comparaison Word / outil
// de l'écran /sites (l'outil fait foi). Lu sur ce PC (OneDrive synchronisé), écrit dans OneDrive
// « 00 - Claude/Passages sites/releve-word.json » où le serveur le lit (api/_sites.js › comparaisonWord).
// Règles (SEC3, SEC4) :
//  - seules les 6 colonnes tenues par l'outil sont gardées, par leur titre exact (Site, Adresse de connexion, Identifiant,
//    Mode de connexion, Module concerné, Source de paiement) : la colonne mot de passe et la colonne « Description » de Franck
//    ne sont jamais décodées en texte, jamais écrites, jamais envoyées ; on écrit seulement combien de colonnes sont laissées ;
//  - une cellule gardée qui ressemble à un secret (même règle que la saisie, api/_secret.js) est remplacée par « [masqué : secret] » ;
//  - aucun Word trouvé ou illisible : le relevé le dit (« erreur ») et l'écran affiche « Word pas relu », jamais « aucun écart ».
// Lancé à la fin de pc/passage-sites.bat (node pc/factures.mjs --passage), ou seul : node pc/releve-word.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lireTableauDocx, enteteDocx, COLONNES_COMPAREES } from '../api/_sites.js';
import { secretDeSaisie } from '../api/_secret.js';
import { dossierOneDrive } from './sites.mjs';
import { cheminsTableau } from './coffre.mjs';

/**
 * Relevé sans secret d'un Word (contenu .docx). @param {Buffer} buf @param {{ fichier?: string, lu?: string }} [o]
 * @returns {{ lu: string, fichier: string, colonnes: string[], lignes: string[][], colonnesLaissees: number }}
 */
export function releveDuWord(buf, { fichier = '', lu = new Date().toISOString() } = {}) {
  const [colonnes = [], ...lignes] = lireTableauDocx(buf, COLONNES_COMPAREES);
  return {
    lu, fichier: path.basename(fichier), colonnes,
    lignes: lignes.map((l) => l.map((v) => (secretDeSaisie(v) ? '[masqué : secret]' : v))),
    colonnesLaissees: Math.max(0, enteteDocx(buf).length - colonnes.length)
  };
}

/** Premier Word du tableau trouvé sur ce PC (les .xlsx ne sont pas lus ici). @param {string[]} chemins @param {(p: string) => boolean} existe */
export function premierWord(chemins, existe = fs.existsSync) {
  return chemins.find((c) => /\.docx$/i.test(c) && existe(c)) || null;
}

/** Écrit le relevé dans OneDrive ; rend une phrase pour le journal. */
export function ecrireReleveWord({ env = process.env, chemins = cheminsTableau(env) } = {}) {
  const d = dossierOneDrive(env, fs.existsSync);
  if (!d) return 'relevé du Word : dossier OneDrive « 00 - Claude » introuvable sur ce PC';
  const f = premierWord(chemins);
  let releve;
  if (!f) releve = { lu: new Date().toISOString(), erreur: 'aucun Word « Collecte compta 2026 - sites et sources » trouvé sur le PC' };
  else {
    try { releve = releveDuWord(fs.readFileSync(f), { fichier: f }); } catch (e) { releve = { lu: new Date().toISOString(), fichier: path.basename(f), erreur: `Word illisible : ${String(e && e.message).split('\n')[0]}` }; }
  }
  fs.mkdirSync(path.join(d, 'Passages sites'), { recursive: true });
  fs.writeFileSync(path.join(d, 'Passages sites', 'releve-word.json'), JSON.stringify(releve, null, 1));
  return releve.erreur ? `relevé du Word : ${releve.erreur}` : `relevé du Word (${releve.lignes.length} ligne(s), ${releve.colonnes.length} colonne(s) comparées, ${releve.colonnesLaissees} laissée(s) sur le PC) copié dans OneDrive : 00 - Claude/Passages sites/releve-word.json`;
}

const lanceIci = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (lanceIci) console.log(ecrireReleveWord());
