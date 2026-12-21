// Lot FCI-robot-vert (21/12/2026, demande du coordinateur) : robot « Journal de banque » : des documents « à prouver » ou des trous
// listés au journal ne font plus échouer le passage ; rouge seulement pour une vraie erreur (fichier injoignable ou changé, serveur en
// erreur, documents toujours demandés, classement non calculé). Test écrit avant le code ; données inventées.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const pdf = Buffer.from('pdf inventé');
const e = createHash('sha256').update(pdf).digest('hex');
const passage = async ({ fini = {}, pdfOk = true, classement = { ok: true } } = {}) => {
  const { rangerFaitsDocuments } = await import('../compta/preuves/charger.mjs');
  const logs = [];
  const appel = async (q) => {
    if (q.startsWith('op=documents&')) return { ok: true, entrees: [{ id: 'factures', compte: 'fci-ca-courant', fichiers: [{ id: 'i', nom: 'n.pdf' }] }] };
    if (q.startsWith('op=pdf')) return pdfOk ? { ok: true, empreinte: e, pdf: pdf.toString('base64') } : { ok: false, erreur: 'injoignable' };
    return { ok: true, aLire: [], documents: 1, lus: 0, aProuver: 0, trous: 0, manquants: 0, complet: true, classement, ...fini };
  };
  const ecarts = await rangerFaitsDocuments(2025, 'FCI', appel, (m) => logs.push(m), () => 'texte', () => 'texte');
  return { ecarts, logs };
};

test('robot-vert-1 : à prouver et trous listés = vert, journal le dit', async () => {
  const r = await passage({ fini: { aProuver: 3, trous: 2, complet: false } });
  assert.equal(r.ecarts, 0);
  assert.ok(r.logs.some((l) => /3 à prouver, 2 trou\(s\)/.test(l)));
  assert.ok(r.logs.some((l) => /incomplet : à prouver listé/.test(l)));
  assert.ok(!r.logs.some((l) => /^ÉCART/.test(l)));
});

test('robot-vert-2 : vraies erreurs = rouge', async () => {
  assert.equal((await passage({ pdfOk: false, fini: { manquants: 1, complet: false } })).ecarts, 1, 'fichier injoignable');
  assert.equal((await passage({ fini: { ok: false, erreur: 'panne' } })).ecarts, 1, 'serveur en erreur');
  assert.equal((await passage({ fini: { aLire: [e] } })).ecarts, 1, 'documents toujours demandés');
  const c = await passage({ classement: { ok: false, erreur: 'classement non calculé' } });
  assert.equal(c.ecarts, 1, 'classement non calculé');
  assert.ok(c.logs.some((l) => /^ÉCART classement/.test(l)));
  assert.equal((await passage({ fini: { manquants: 1, complet: false } })).ecarts, 1, 'fichier listé non rangé');
});

test('robot-vert-3 (relecture 1) : fichier non lu par panne (outil absent, illisible) = rouge ; format non lu = vert', async () => {
  const { rangerFaitsDocuments } = await import('../compta/preuves/charger.mjs');
  const run = async (nom, texteDe) => {
    const appel = async (q, corps) => {
      if (q.startsWith('op=documents&')) return { ok: true, entrees: [{ id: 'frais', compte: 'fci-ca-courant', fichiers: [{ id: 'i', nom }] }] };
      if (q.startsWith('op=pdf')) return { ok: true, empreinte: e, pdf: pdf.toString('base64') };
      if (!corps.documents[0].texte && !corps.documents[0].nonLu) return { ok: true, aLire: [e] };
      return { ok: true, aLire: [], documents: 0, lus: 0, aProuver: 0, trous: 0, manquants: 0, nonLus: 1, complet: false, classement: { ok: true } };
    };
    return rangerFaitsDocuments(2025, 'FCI', appel, () => {}, texteDe, () => '');
  };
  assert.equal(await run('n.pdf', () => { throw Object.assign(new Error('x'), { code: 'ENOENT' }); }), 1, 'outil absent');
  assert.equal(await run('n.pdf', () => { throw new Error('casse'); }), 1, 'fichier illisible');
  assert.equal(await run('n.bin', () => 'texte'), 0, 'format non lu');
});

test('robot-vert-4 (lot FCI-32-1) : TVA non calculée = rouge ; TVA comptée ou sans objet = vert, sans montant au journal', async () => {
  const rouge = await passage({ classement: { ok: true, tva: { ok: false, erreur: 'panne' } } });
  assert.equal(rouge.ecarts, 1);
  const vert = await passage({ classement: { ok: true, tva: { ok: true, parTrimestre: { T1: { 'a-prouver': 6 } }, debitsNonAttribues: 3 } } });
  assert.equal(vert.ecarts, 0);
  assert.ok(vert.logs.some((l) => /TVA par trimestre : T1 6 a-prouver ; 3 débit\(s\) de TVA non attribué/.test(l)));
  assert.equal((await passage({ classement: { ok: true, tva: { ok: true, sansObjet: 'exercice tenu' } } })).ecarts, 0);
});
