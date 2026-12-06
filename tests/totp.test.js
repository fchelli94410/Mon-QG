// DC20 / SEC4 : code d'appli d'authentification calculé par le robot du PC (pc/totp.mjs), vérifié avec les vecteurs
// officiels de l'annexe B du RFC 6238 (codes à 8 chiffres, pas de 30 secondes, SHA-1, SHA-256, SHA-512).
import test from 'node:test';
import assert from 'node:assert/strict';
import { totp, hotp, base32 } from '../pc/totp.mjs';

const CLES = {
  sha1: Buffer.from('12345678901234567890'),
  sha256: Buffer.from('12345678901234567890123456789012'),
  sha512: Buffer.from('1234567890123456789012345678901234567890123456789012345678901234')
};
const VECTEURS = [
  [59, '94287082', '46119246', '90693936'],
  [1111111109, '07081804', '68084774', '25091201'],
  [1111111111, '14050471', '67062674', '99943326'],
  [1234567890, '89005924', '91819424', '93441116'],
  [2000000000, '69279037', '90698825', '38618901'],
  [20000000000, '65353130', '77737706', '47863826']
];

test('TOTP : vecteurs officiels du RFC 6238 (SHA-1, SHA-256, SHA-512)', () => {
  for (const [temps, s1, s256, s512] of VECTEURS) {
    assert.equal(totp(CLES.sha1, { temps, chiffres: 8, algo: 'sha1' }), s1, `SHA-1 à ${temps}`);
    assert.equal(totp(CLES.sha256, { temps, chiffres: 8, algo: 'sha256' }), s256, `SHA-256 à ${temps}`);
    assert.equal(totp(CLES.sha512, { temps, chiffres: 8, algo: 'sha512' }), s512, `SHA-512 à ${temps}`);
  }
});

test('HOTP : vecteurs du RFC 4226 (base du TOTP)', () => {
  const attendus = ['755224', '287082', '359152', '969429', '338314', '254676', '287922', '162583', '399871', '520489'];
  attendus.forEach((c, i) => assert.equal(hotp(CLES.sha1, i), c));
});

test('TOTP : secret en base 32 (forme donnée par les sites), 6 chiffres par défaut', () => {
  // « GEZDGNBVGY3TQOJQ… » = base 32 de « 12345678901234567890 »
  const b32 = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  assert.deepEqual(base32(b32), CLES.sha1);
  assert.deepEqual(base32('gezd gnbv gy3t qojq gezd gnbv gy3t qojq'), CLES.sha1);
  assert.equal(totp(b32, { temps: 59 }), '287082');
  assert.match(totp(b32), /^\d{6}$/);
  assert.throws(() => base32('pas du base 32 !'), /base 32/);
});
