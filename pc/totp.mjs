// Code d'appli d'authentification (TOTP, RFC 6238) calculé par le robot des factures (DC20, SEC4, 06/12/2026).
// Si le coffre de Windows garde « MonQG:<idSite>:totp » (le code secret donné par le site quand on active une appli
// d'authentification), le robot calcule lui-même le code à 6 chiffres au lieu de demander un SMS à Franck.
// Fonctions pures, seulement la crypto de Node ; testées avec les vecteurs officiels du RFC 6238 (tests/totp.test.js).
import crypto from 'node:crypto';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

// Décode un secret en base 32 (forme donnée par les sites, espaces et minuscules acceptés).
export function base32(texte) {
  const propre = String(texte || '').toUpperCase().replace(/[\s=-]/g, '');
  let bits = 0, valeur = 0;
  const octets = [];
  for (const c of propre) {
    const i = BASE32.indexOf(c);
    if (i < 0) throw new Error('secret TOTP illisible (base 32 attendue)');
    valeur = (valeur << 5) | i;
    bits += 5;
    if (bits >= 8) { octets.push((valeur >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(octets);
}

// HOTP (RFC 4226) : code tiré du compteur.
export function hotp(cle, compteur, { chiffres = 6, algo = 'sha1' } = {}) {
  const c = Buffer.alloc(8);
  c.writeBigUInt64BE(BigInt(compteur));
  const h = crypto.createHmac(algo, cle).update(c).digest();
  const o = h[h.length - 1] & 15;
  const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 10 ** chiffres).padStart(chiffres, '0');
}

// TOTP (RFC 6238). cle : Buffer (octets bruts) ou texte en base 32. temps : secondes depuis 1970 (maintenant par défaut).
export function totp(cle, { temps = Date.now() / 1000, pas = 30, chiffres = 6, algo = 'sha1' } = {}) {
  const octets = Buffer.isBuffer(cle) ? cle : base32(cle);
  return hotp(octets, Math.floor(temps / pas), { chiffres, algo });
}
