// Lot 51e (étape 51, 23/12/2026) : pose UNE panne en mémoire, jamais sur le disque (node --import ./tests/panne-chargee.mjs <test>).
// PANNE = { fichier, de, par } : le morceau « de » du fichier est remplacé par « par » pour ce lancement, que le fichier soit lu par
// import, par require ou par readFileSync. Écrit « PANNE POSEE » sur la sortie d'erreur dès que le fichier abîmé est servi.
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks, syncBuiltinESMExports } from 'node:module';
import { fileURLToPath } from 'node:url';

const P = JSON.parse(process.env.PANNE || 'null');
if (P) {
  const cible = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', P.fichier), lire = fs.readFileSync;
  const est = (/** @type {any} */ f) => { try { return path.resolve(f instanceof URL || String(f).startsWith('file:') ? fileURLToPath(f) : String(f)) === cible; } catch { return false; } };
  const mauvais = lire(cible, 'utf8').replace(P.de, () => P.par); // calculé une fois : lu deux fois (require passe par les deux), jamais abîmé deux fois
  let dit = false;
  const abime = () => { if (!dit) { dit = true; fs.writeSync(2, 'PANNE POSEE\n'); } return mauvais; };
  fs.readFileSync = /** @type {any} */ ((/** @type {any} */ f, /** @type {any} */ o) => {
    if (!est(f)) return lire(f, o);
    const t = abime();
    return typeof o === 'string' || (o && o.encoding) ? t : Buffer.from(t);
  });
  syncBuiltinESMExports();
  registerHooks({ load: (url, ctx, suite) => { const r = suite(url, ctx); return est(url) && r.source !== undefined && r.source !== null ? { ...r, source: abime() } : r; } });
}
