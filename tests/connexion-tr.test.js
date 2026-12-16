// D284 (16/12/2026) : connexion à Trade Republic, fausse page (aucun navigateur, faux numéro)
import test from 'node:test';
import assert from 'node:assert/strict';
import { connecterTr, numeroTr, CHAMP_TR } from '../pc/connexion-tr.mjs';

const ACCES = { identifiant: '06 00 00 00 00', motDePasse: '0'.repeat(4) };
function page({ cases = 4, indicatif = 1, valide = true } = {}) {
  const p = { adresse: 'https://app.traderepublic.com/login', numero: null, tape: 0, continuer: 0 };
  const champ = { isVisible: async () => true, fill: async (t) => { p.numero = t; } };
  return Object.assign(p, {
    url: () => p.adresse, goto: async () => {}, waitForTimeout: async () => {},
    getByText: () => ({ count: async () => indicatif }),
    getByRole: () => ({ click: async () => { p.continuer++; } }),
    locator: (sel) => (sel === CHAMP_TR ? { first: () => champ, count: async () => (p.adresse.endsWith('/login') ? 1 : 0) } : { count: async () => cases, first: () => ({ click: async () => {} }) }),
    keyboard: { type: async () => { p.tape++; if (valide) p.adresse = 'https://app.traderepublic.com/portfolio'; } },
  });
}
const aller = (p, acces = ACCES, permis = () => true) => connecterTr(p, { connexion: 'x' }, Date.now() + 50, acces, { refuserCookies: async () => {}, permis });

test('D284 : numéro français seulement', () => {
  for (const t of ['0600000000', '+33 6 00 00 00 00', '0033600000000']) assert.equal(numeroTr(t), '600000000', t);
  for (const t of ['', 'a@b.fr', '+66 81 234 5678', '060000000']) assert.equal(numeroTr(t), null, t);
});
test('D284 : numéro, code, puis validation ; ni numéro ni code dans le compte rendu', async () => {
  const p = page(), r = await aller(p);
  assert.deepEqual([r.resultat, p.numero, p.tape], ['seul', '600000000', 1]);
  assert.doesNotMatch(r.mode, /\d{3,}/);
  const q = page({ valide: false }); assert.equal((await aller(q)).resultat, 'code');
});
test('D284 : page du code inconnue, indicatif étranger, autre domaine ou coffre incomplet : code jamais tapé', async () => {
  for (const [opts, acces, permis, attendu] of [[{ cases: 2 }, ACCES, undefined, 'page'], [{ cases: 0 }, ACCES, undefined, 'page'], [{ indicatif: 0 }, ACCES, undefined, 'page'], [{}, ACCES, () => false, 'page'], [{}, { identifiant: 'a@b.fr', motDePasse: 'x' }, undefined, 'absent']]) {
    const p = page(opts), r = await aller(p, acces, permis);
    assert.deepEqual([r.resultat, p.tape], [attendu, 0], JSON.stringify(opts));
  }
});
