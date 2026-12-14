// D120 (13/12/2026, accord de Franck : « oui ») : le dépôt est public ; les vrais chiffres qui servent aux tests bloquants
// (copie du registre LMNP 2025, D92) n'y sont plus qu'en version CHIFFRÉE (AES-256-GCM). La clé n'est jamais dans le dépôt :
// secret GitHub QG_CLE_DONNEES_TEST (recette, tests, maintenance) et fichier gardé hors du dépôt sur le PC de l'utilisateur.
// Chiffrer : node scripts/donnees-test.mjs chiffrer <fichier clé (64 caractères hexadécimaux)> <fichier clair> <fichier .enc>
import fs from 'node:fs';
import crypto from 'node:crypto';

const cleDe = (hex) => {
  const k = Buffer.from(String(hex || '').trim(), 'hex');
  if (k.length !== 32) throw new Error('clé des données de test absente ou mal formée (32 octets en hexadécimal attendus)');
  return k;
};

export function chiffrer(cleHex, clair) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', cleDe(cleHex), iv);
  const data = Buffer.concat([c.update(clair), c.final()]);
  return JSON.stringify({ format: 'aes-256-gcm', iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') }) + '\n';
}

export function dechiffrer(cleHex, enc) {
  const e = JSON.parse(enc);
  const iv = Buffer.from(String(e.iv), 'base64'), tag = Buffer.from(String(e.tag), 'base64');
  if (e.format !== 'aes-256-gcm' || iv.length !== 12 || tag.length !== 16) throw new Error('fichier chiffré de forme inattendue');
  const d = crypto.createDecipheriv('aes-256-gcm', cleDe(cleHex), iv, { authTagLength: 16 });
  d.setAuthTag(tag);
  return Buffer.concat([d.update(Buffer.from(e.data, 'base64')), d.final()]);
}

if (process.argv[2] === 'chiffrer') {
  const [, , , cle, entree, sortie] = process.argv;
  fs.writeFileSync(sortie, chiffrer(fs.readFileSync(cle, 'utf8'), fs.readFileSync(entree)));
  console.log('données de test chiffrées');
}
// Relecture : le fichier chiffré redonne exactement le fichier en clair (sinon rien n'est retiré ni poussé)
if (process.argv[2] === 'verifier') {
  const [, , , cle, clair, enc] = process.argv;
  if (!dechiffrer(fs.readFileSync(cle, 'utf8'), fs.readFileSync(enc, 'utf8')).equals(fs.readFileSync(clair))) { console.error('relecture différente'); process.exit(1); }
  console.log('relu à l’identique');
}
