// Ouverture des fichiers zip (20/11, demande de Franck : Claude ne pouvait pas lire les zips envoyés aux comptables).
// Lecture pure, sans dépendance : répertoire central du zip + zlib (méthodes « stocké » et « deflate », les seules
// produites par Windows, macOS et les banques). Protégé contre les zips piégés : chemins nettoyés, taille et nombre limités.

import zlib from 'node:zlib';

const MAX_FICHIERS = 500;
const MAX_TOTAL = 150 * 1024 * 1024; // 150 Mo décompressés au plus
// Noms Windows sans le drapeau UTF-8 : page de code 437 (é = 0x82, è = 0x8A…)
const CP437 = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ ';
const decode437 = (b) => Array.from(b, (c) => (c < 128 ? String.fromCharCode(c) : CP437[c - 128])).join('');
// Audit 04/12 (M6) : le Finder de macOS écrit les noms en UTF-8 (accents décomposés, NFD) SANS le drapeau UTF-8 :
// lus en CP437, « Relevé » devenait « Releâ•ü ». Ordre : champ « Unicode Path » (0x7075) s'il est là, sinon UTF-8 si les
// octets sont de l'UTF-8 valide, sinon CP437 (vieux zips Windows). Toujours remis en forme composée (NFC).
const UTF8_STRICT = new TextDecoder('utf-8', { fatal: true });
function cheminUnicode(extra) {
  for (let i = 0; i + 4 <= extra.length;) {
    const id = extra.readUInt16LE(i), n = extra.readUInt16LE(i + 2);
    if (id === 0x7075 && n >= 5 && i + 4 + n <= extra.length && extra[i + 4] === 1) return extra.subarray(i + 9, i + 4 + n).toString('utf8');
    i += 4 + n;
  }
  return null;
}
/** @param {Buffer} brut @param {number} [drapeaux] @param {Buffer} [extra] */
export function decoderNom(brut, drapeaux = 0, extra = Buffer.alloc(0)) {
  let nom;
  if (drapeaux & 0x800) nom = brut.toString('utf8');
  else {
    nom = cheminUnicode(extra);
    if (nom === null) { try { nom = UTF8_STRICT.decode(brut); } catch { nom = decode437(brut); } }
  }
  return nom.normalize('NFC');
}

// Chemin sûr dans le dossier de destination : pas de « .. », pas de chemin absolu, pas de caractères interdits par OneDrive
export function cheminSur(nom) {
  return String(nom || '').replace(/\\/g, '/').split('/')
    .map((x) => x.trim().replace(/[:*?"<>|#%]/g, '-'))
    .filter((x) => x && x !== '.' && x !== '..')
    .join('/');
}

// Liste et décompresse les fichiers d'un zip (Buffer) → [{ nom, donnees }] ; ignore dossiers et fichiers système
export function lireZip(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 22) throw new Error('Pas un fichier zip.');
  // Fin du répertoire central : signature 0x06054b50 dans les 64 derniers Ko
  let fin = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { fin = i; break; }
  if (fin < 0) throw new Error('Zip illisible (fin du zip introuvable).');
  const total = buf.readUInt16LE(fin + 10);
  let p = buf.readUInt32LE(fin + 16);
  if (total === 0xffff || p === 0xffffffff) throw new Error('Zip trop gros (format zip64 non pris en charge).');
  if (total > MAX_FICHIERS) throw new Error(`Zip avec trop de fichiers (${total}, maximum ${MAX_FICHIERS}).`);
  const sortie = [];
  let cumul = 0;
  for (let k = 0; k < total; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Zip abîmé (répertoire central).');
    const drapeaux = buf.readUInt16LE(p + 8), methode = buf.readUInt16LE(p + 10);
    const tailleC = buf.readUInt32LE(p + 20), tailleD = buf.readUInt32LE(p + 24);
    const lNom = buf.readUInt16LE(p + 28), lExtra = buf.readUInt16LE(p + 30), lCom = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const brut = buf.subarray(p + 46, p + 46 + lNom);
    const nom = decoderNom(brut, drapeaux, buf.subarray(p + 46 + lNom, p + 46 + lNom + lExtra));
    p += 46 + lNom + lExtra + lCom;
    if (nom.endsWith('/') || /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db|desktop\.ini)(\/|$)/i.test(nom)) continue;
    if (drapeaux & 0x1) throw new Error(`Zip protégé par mot de passe (${nom}).`);
    cumul += tailleD;
    if (cumul > MAX_TOTAL) throw new Error('Zip trop gros une fois ouvert (plus de 150 Mo).');
    if (buf.readUInt32LE(local) !== 0x04034b50) throw new Error('Zip abîmé (en-tête local).');
    const debut = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const comp = buf.subarray(debut, debut + tailleC);
    let donnees;
    if (methode === 0) donnees = Buffer.from(comp);
    else if (methode === 8) donnees = zlib.inflateRawSync(comp, { maxOutputLength: Math.max(tailleD, 1) });
    else throw new Error(`Méthode de compression non prise en charge (${methode}) pour ${nom}.`);
    const sur = cheminSur(nom);
    if (sur) sortie.push({ nom: sur, donnees });
  }
  return sortie;
}
