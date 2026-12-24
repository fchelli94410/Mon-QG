// Programme de calcul d'essai de tests/calcul-a-part.test.js : une fausse route.
import { avecMesure } from '../../api/_octets.js';
import { servir } from '../../scripts/calcul-a-part.mjs';

const pause = (/** @type {number} */ ms) => new Promise((ok) => setTimeout(ok, ms));
/** @param {any} req @param {any} res */
async function route(req, res) {
  const quoi = new URL(req.url, 'http://x').searchParams.get('op');
  const rendre = (/** @type {any} */ x) => { res.statusCode = 200; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('x-essai', 'été'.length); res.end(JSON.stringify(x)); };
  if (quoi === 'bloc') { const fin = Date.now() + Number(req.query.ms); while (Date.now() < fin); return rendre({ fini: true }); }
  if (quoi === 'attend') { await pause(Number(req.query.ms)); return rendre({ corps: req.body }); }
  if (quoi === 'sans-fin') for (;;);
  if (quoi === 'suspendu') return pause(1e9);
  if (quoi === 'gros') return rendre({ t: 'é€'.repeat(1e6) });
  if (quoi === 'octets') { res.statusCode = 200; return res.end(Buffer.from([0, 255, 128])); }
  if (quoi === 'corps') return rendre({ octets: Buffer.isBuffer(req.body), l: req.body.length });
  if (quoi === 'arret') process.exit(3);
  if (quoi === 'memoire') { const l = []; for (;;) l.push({ a: [l.length, l.length + 0.5], t: `x${l.length}` }); }
  if (quoi === 'tranches') { const l = []; for (;;) { for (let i = 0; i < 1e4; i++) l.push({ i, t: `x${i}` }); await new Promise((ok) => setImmediate(ok)); } }
  if (quoi === 'mesure') return avecMesure(async (_, /** @type {any} */ r) => { await (await fetch(req.body.base)).text(); r.statusCode = 200; r.end('{}'); }, () => req.body.base)(req, res);
  if (quoi === 'rejet') { void Promise.reject(new TypeError('NOM SECRET')); await pause(20); return rendre({ vivant: true }); }
  if (quoi === 'erreur') throw new TypeError('NOM SECRET');
  if (quoi === 'env') return rendre({ v: process.env.VERCEL, tz: new Date(2025, 0, 1).getTimezoneOffset() });
}

servir(async () => ({ default: route }));
