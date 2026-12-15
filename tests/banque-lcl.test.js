// D218 : documents de LCL (structure des listes relevée le 15/12/2026, valeurs inventées)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { regleLcl, documentsLcl, prendreLcl } from '../pc/banque-lcl.mjs';

const LISTE = JSON.parse(fs.readFileSync(new URL('../pc/sites-factures.json', import.meta.url), 'utf8')).listeBanque;
const papier = (j, t) => ({ datprddoccli: j, liblg_typdoc: `${t}   `, libsoufamdoc_1: 'x', downloadToken: `jeton-${j}` });
const releve = (j, n = '111111') => ({ datprddoccli: j, codlccpt: 'T', numageclicl: '00000', numcptclicl: n, downloadToken: `r-${j}-${n}` });

test('D218 : LCL : chaque titre suit la liste fixe, les conventions sont laissées et dites', () => {
  for (const [t, r] of Object.entries({ 'Imprimé Fiscal Unique': 'fiscal', "Relevé annuel d'intérêts sur prêt immobilier": 'interets', "Tableau d'amortissement prêt immobilier": 'prets', "Lettre d'information annuelle Assurance Des Emprunteurs": 'prets', 'Relevé de frais': 'frais', "Attestation de votre contrat d'assurance": 'assurances', 'Rendez-Vous Gestion du Budget': null })) assert.equal(regleLcl(t), r, t);
  for (const r of ['fiscal', 'interets', 'prets', 'frais', 'assurances', 'releves']) assert.ok(LISTE.some((x) => x.id === r), r);
  const { docs, hors } = documentsLcl('lcl', { releves: [releve('2026-12-04'), releve('2026-12-04', '222222'), releve('2019-04-05')], papiers: [papier('2019-04-30', "Tableau d'amortissement prêt immobilier"), papier('2019-04-30', "Tableau d'amortissement prêt immobilier"), papier('2019-01-17', 'Relevé de frais'), papier('2026-01-09', 'Convention')] }, { liste: LISTE, an: 2026 });
  assert.equal(docs.length, 4, 'deux prêts de 2019 gardés (toute la vie du prêt), frais et relevé de 2019 trop anciens');
  assert.equal(new Set(docs.map((d) => d.nom)).size, 4, 'jamais deux documents sous le même nom');
  assert.deepEqual(hors, ['Convention']);
});
test('D218 : LCL : PDF vérifié, session tombée = arrêt net et dit, jeton jamais au journal', async () => {
  const sortie = fs.mkdtempSync(path.join(os.tmpdir(), 'lcl-')), journal = [], reponses = [{ statut: 200, b64: Buffer.from('%PDF-1.3 essai').toString('base64') }, { statut: 401 }];
  const rep = (nom, corps) => ({ url: () => `https://x/api/user/documents/${nom}?a=1`, ok: () => true, json: async () => corps, request: () => ({ method: () => 'GET', allHeaders: async () => ({ 'x-authorization': 'SECRET' }) }) });
  const tous = [rep('accounts_statements', [releve('2026-12-04'), releve('2026-11-05'), releve('2026-10-05')]), rep('documents', [])];
  const page = { waitForResponse: async (f) => tous.find(f), goto: async () => {}, waitForTimeout: async () => {}, evaluate: async () => reponses.shift() };
  const o = { log: (x) => journal.push(x), pris: {}, jour: '2026-12-15', sortie, liste: LISTE, pause: 0 }, b = { pris: 0, deja: 0 };
  await prendreLcl(page, { id: 'lcl' }, b, Date.now() + 60000, o);
  assert.equal(b.pris, 1); assert.match(b.erreur, /session fermée/); assert.equal(fs.readdirSync(sortie).length, 1);
  assert.doesNotMatch(journal.join('\n'), /SECRET|r-2026/);
});
