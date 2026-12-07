// 07/12 (V8) : clé du PC pour noter les passages des sites dans Mon QG (pc/passage-qg.mjs, api/_cle_pc.js).
// Lancé par pc/cle-pc.bat (une seule fois). Crée une paire de clés Ed25519 sur ce PC :
// - la clé PRIVÉE va seulement dans le coffre de Windows (« MonQG:clepc », par l'entrée de PowerShell, pc/coffre.mjs) ;
//   elle n'est jamais affichée, ni écrite dans un fichier, un journal ou OneDrive ;
// - la clé PUBLIQUE (pas secrète : elle ne permet pas de signer) est affichée et copiée dans le presse-papiers, pour la
//   variable QG_PC_CLE sur Vercel.
// Clé déjà rangée : elle est gardée et sa clé publique réaffichée (--nouvelle pour la remplacer).
import crypto from 'node:crypto';
import readline from 'node:readline/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { lireCoffre, ecrireCoffre } from './coffre.mjs';
import { CASE_CLE, lireClePc } from './passage-qg.mjs';

/** Nouvelle paire : { prive: base 64 PKCS8 (pour le coffre), publique: base 64 SPKI (pour Vercel) }. */
export function nouvellePaire() {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
  return { prive: privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64'), publique: publicKey.export({ format: 'der', type: 'spki' }).toString('base64') };
}
/** Clé publique d'une clé privée rangée. @param {string} prive */
export const publiqueDe = (prive) => crypto.createPublicKey(crypto.createPrivateKey({ key: Buffer.from(prive, 'base64'), format: 'der', type: 'pkcs8' })).export({ format: 'der', type: 'spki' }).toString('base64');

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.platform !== 'win32') { console.log('À lancer sur le PC de Franck (coffre de Windows).'); process.exit(1); }
  const nouvelle = process.argv.includes('--nouvelle');
  if (nouvelle && lireClePc(lireCoffre)) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const rep = (await rl.question('Remplacer la clé du PC ? L’ancienne ne marchera plus et il faudra refaire l’étape 2 (Vercel). Tape OUI : ')).trim();
    rl.close();
    if (rep !== 'OUI') { console.log('Rien changé.'); process.exit(1); }
  }
  let prive = nouvelle ? null : lireClePc(lireCoffre);
  const deja = !!prive;
  if (!prive) { const p = nouvellePaire(); ecrireCoffre(CASE_CLE, 'cle-pc', p.prive); prive = lireClePc(lireCoffre); }
  if (!prive) { console.log('Le coffre de Windows n’a pas gardé la clé : rien fait. Dis-le à Claude.'); process.exit(1); }
  const publique = publiqueDe(prive);
  prive = null;
  spawnSync('clip.exe', [], { input: publique, windowsHide: true });
  console.log(deja ? 'La clé du PC existait déjà (gardée dans le coffre de Windows).' : 'Clé du PC créée et rangée dans le coffre de Windows.');
  console.log('\nÉtape 2 (sur vercel.com) : variable QG_PC_CLE, valeur (déjà copiée, Ctrl+V) :\n');
  console.log(publique + '\n');
}
