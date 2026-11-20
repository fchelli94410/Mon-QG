// Tests de l'ouverture des zips (sans réseau) : node tests/zip.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { lireZip, cheminSur } from '../api/_zip.js';

// Zip fabriqué à la main : un fichier « stocké », un « deflate », un dossier, un fichier macOS à ignorer, un nom Windows (CP437)
function zip(entrees) {
  const locaux = [], centraux = [];
  let decalage = 0;
  for (const e of entrees) {
    const nom = e.utf8 === false ? Buffer.from(e.nom, 'latin1') : Buffer.from(e.nom, 'utf8');
    const brut = Buffer.from(e.contenu || '');
    const comp = e.methode === 0 ? brut : zlib.deflateRawSync(brut);
    const drapeaux = e.utf8 === false ? 0 : 0x800;
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(20, 4); l.writeUInt16LE(drapeaux, 6); l.writeUInt16LE(e.methode, 8);
    l.writeUInt32LE(comp.length, 18); l.writeUInt32LE(brut.length, 22); l.writeUInt16LE(nom.length, 26);
    locaux.push(l, nom, comp);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(drapeaux, 8); c.writeUInt16LE(e.methode, 10);
    c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(brut.length, 24); c.writeUInt16LE(nom.length, 28); c.writeUInt32LE(decalage, 42);
    centraux.push(c, nom);
    decalage += 30 + nom.length + comp.length;
  }
  const cd = Buffer.concat(centraux);
  const f = Buffer.alloc(22); f.writeUInt32LE(0x06054b50, 0); f.writeUInt16LE(entrees.length, 8); f.writeUInt16LE(entrees.length, 10); f.writeUInt32LE(cd.length, 12); f.writeUInt32LE(decalage, 16);
  return Buffer.concat([...locaux, cd, f]);
}
const z = zip([
  { nom: 'IFU 2025 Crédit Agricole.pdf', contenu: '%PDF-1.4 ifu', methode: 8 },
  { nom: 'banques/', contenu: '', methode: 0 },
  { nom: 'banques/LCL intérêts 2025.pdf', contenu: '%PDF-1.4 lcl'.repeat(50), methode: 0 },
  { nom: '__MACOSX/._x.pdf', contenu: 'junk', methode: 0 },
  { nom: 'r\x82sum\x82.pdf', contenu: 'win', methode: 8, utf8: false },
  { nom: '../../etc/passwd', contenu: 'piège', methode: 0 }
]);
const f = lireZip(z);
assert.deepEqual(f.map((x) => x.nom), ['IFU 2025 Crédit Agricole.pdf', 'banques/LCL intérêts 2025.pdf', 'résumé.pdf', 'etc/passwd']);
assert.equal(f[0].donnees.toString(), '%PDF-1.4 ifu');
assert.equal(f[1].donnees.length, 12 * 50);
assert.equal(cheminSur('a/../b:c/d?.pdf'), 'a/b-c/d-.pdf');
assert.throws(() => lireZip(Buffer.from('pas un zip du tout, vraiment pas')), /zip/i);

// Zip réel produit par l'outil système, s'il est installé
try {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zip-'));
  fs.mkdirSync(path.join(dir, 'sous'));
  fs.writeFileSync(path.join(dir, 'a.txt'), 'bonjour '.repeat(1000));
  fs.writeFileSync(path.join(dir, 'sous', 'b.txt'), 'b');
  execFileSync('zip', ['-qr', 'x.zip', 'a.txt', 'sous'], { cwd: dir });
  const r = lireZip(fs.readFileSync(path.join(dir, 'x.zip')));
  assert.deepEqual(r.map((x) => x.nom).sort(), ['a.txt', 'sous/b.txt']);
  assert.equal(r.find((x) => x.nom === 'a.txt').donnees.toString(), 'bonjour '.repeat(1000));
} catch (e) { if (e.code !== 'ENOENT') throw e; }
console.log('OK : zip');
