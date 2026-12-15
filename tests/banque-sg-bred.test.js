// D215 : BRED, Société Générale et bunq : connexion par le robot du PC et documents pris d'après la liste fixe
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { documentsBred, prendreBred } from '../pc/banque-bred.mjs';
import { documentsSg, regleSg, prendreSg } from '../pc/banque-sg.mjs';
import { empreinte, lirePave, memeIdentifiant } from '../pc/connexion-sg.mjs';
import { connecterBunq } from '../pc/connexion-bunq.mjs';

const CONF = JSON.parse(fs.readFileSync(new URL('../pc/sites-factures.json', import.meta.url), 'utf8'));
const LISTE = CONF.listeBanque, ms = (j) => Date.parse(`${j}T00:00:00+01:00`);

test('D215 : BRED : les trois formes d’identifiant sont prises, deux documents du même jour restent distincts, trop vieux = laissé', () => {
  const f = (name, creation, idBRED) => ({ name, creation, idBRED });
  const d = { name: 'Mes prêts', files: [f('FRC', '05/08/2019', 'GED:123456789      '), f('FRC', '05/08/2019', '69cfa85d-b3e7-471e-ab9d-282e7bd1a6e2'), f('Relevé', '01/12/2026', '0'.repeat(30)), f('Sans date', '', '1'.repeat(30)), f('Adresse piégée', '01/12/2026', '../autre/adresse')] };
  const l = documentsBred('bred', d, { annees: 99 }, 2026);
  assert.equal(l.length, 3); assert.equal(l[0].idBRED, 'GED:123456789'); assert.notEqual(l[0].cle, l[1].cle);
  assert.equal(documentsBred('bred', d, { annees: 3 }, 2026).length, 1);
});
test('D215 : Société Générale : chaque titre de la banque va à la bonne ligne de la liste fixe', () => {
  const t = { 'Relevé de compte': 'releves', 'Relevé annuel de frais': 'frais', 'Imprimé Fiscal Unique Sogecap': 'fiscal', 'Relevé trimestriel de situation': 'titres', 'Rapport de situation de l\'épargne financière': 'titres', 'Avis de rachat': 'operes', 'Avis d\'échéance': 'assurances', 'Avis d\'opéré': 'operes', 'Attestation fiscale': 'fiscal', 'Conditions générales': null };
  for (const [k, v] of Object.entries(t)) assert.equal(regleSg(k), v, k);
});
test('D215 : Société Générale : date lue sur le site (heure de Paris), IFU daté par son titre, sans date = laissé', () => {
  const l = documentsSg('sg', { libelle: 'Compte Bancaire', numero: '00123 00012341240' }, { edocumentDto: {
    listCleReleveDto: [{ labelReleve: 'Relevé de compte', dateArrete: ms('2026-11-21'), referenceTechniqueEncode: 'r1', idTechniquePrestation: 'p' }, { labelReleve: 'Relevé de compte', dateArrete: ms('2021-11-21'), referenceTechniqueEncode: 'r2' }, { labelReleve: 'Relevé de compte', dateArrete: null, referenceTechniqueEncode: 'r3' }],
    listCleRelevesAnnuellesDto: [{ labelReleve: 'Imprimé Fiscal Unique 2021 - Edité le 01/03/2022', referenceTechniqueEncode: 'r4' }],
  } }, LISTE, 2026);
  assert.deepEqual(l.map((d) => d.jour), ['2026-11-21', '2022-03-01']);
  assert.equal(l[0].nom, 'sg - 2026-11-21 Relevé de compte - Compte Bancaire 1240 (1).pdf');
});
test('D215 : Société Générale : chaque liste est prise avant d’ouvrir la suivante (la référence change), rien n’est repris', async () => {
  let n = 0; const refus = [];
  const page = { goto: async () => {}, waitForTimeout: async () => {}, evaluate: async (f, u) => {
    if (/abonnements/.test(u)) return { donnees: { listAbonnementEDocumentDto: [{ libellePrestation: 'Compte Bancaire', numeroCompteFormate: '1240', prestationIdTechnique: 'p' }] } };
    if (/releves/.test(u)) { n++; const an = u.match(/dateDebut=01%2F01%2F(\d{4})/)[1]; return { commun: { statut: 'OK' }, donnees: { edocumentDto: { listCleReleveDto: [{ labelReleve: 'Relevé de compte', dateArrete: ms(`${an}-03-21`), referenceTechniqueEncode: `ref${n}`, idTechniquePrestation: 'p' }] } } }; }
    if (!u.includes(`ref${n}&`)) { refus.push(u); return { statut: 200, b64: Buffer.from('<html>').toString('base64') }; }
    return { statut: 200, b64: Buffer.from('%PDF-1.4').toString('base64') };
  } };
  const o = { log: () => {}, pris: { 'sg|sg - 2025-03-21 Relevé de compte - Compte Bancaire 1240 (1).pdf': '2026-12-15' }, jour: '2026-12-15', sortie: fs.mkdtempSync(path.join(os.tmpdir(), 'sg-')), liste: LISTE, pause: 0 }, b = { pris: 0, deja: 0 };
  await prendreSg(page, { id: 'sg' }, b, Date.now() + 60000, o);
  assert.deepEqual(refus, []); assert.equal(b.pris, 3); assert.equal(b.deja, 1); assert.equal(b.erreur, undefined);
});
test('D215 : session tombée = arrêt net et dit au bilan, jamais « rubrique vide » (BRED et Société Générale)', async () => {
  const o = { log: () => {}, pris: {}, jour: '2026-12-15', sortie: os.tmpdir(), liste: LISTE, pause: 0 }, b = { pris: 0, deja: 0 };
  let n = 0;
  await prendreSg({ goto: async () => {}, waitForTimeout: async () => {}, evaluate: async (f, u) => (/abonnements/.test(u) ? { donnees: { listAbonnementEDocumentDto: [{ libellePrestation: 'Compte Bancaire', prestationIdTechnique: 'p' }] } } : (n++, null)) }, { id: 'sg' }, b, Date.now() + 60000, o);
  assert.equal(n, 1); assert.match(b.erreur, /session fermée/);
  const bb = { pris: 0, deja: 0 }; let vivante = true, id = '';
  const page = { url: () => 'https://x/#/safebox/-1', reload: async () => {}, waitForTimeout: async () => {}, evaluate: async (f, i) => { if (i !== undefined) { id = String(i); if (id === '-71') vivante = false; return null; } return vivante ? { id, name: 'Coffre', files: [], folders: [] } : null; } };
  await prendreBred(page, { id: 'bred' }, bb, Date.now() + 60000, o);
  assert.match(bb.erreur, /session fermée/);
});
test('D215 : Société Générale : pavé en image : rien si les 10 chiffres ne sont pas tous reconnus une seule fois', () => {
  const dessin = (k) => { const p = Array(3600).fill('0'); for (let i = 0; i <= k; i++) p[60 * 10 + 20 + i] = '1'; p[60 * 12 + 20] = '1'; return p.join(''); };
  const vide = '0'.repeat(3600), cases = [...Array(10).keys()].map(dessin), connus = Object.fromEntries(cases.map((c, i) => [empreinte(c), String(i)]));
  const pave = [vide, ...cases.slice().reverse(), vide, vide, vide, vide, vide];
  assert.equal(lirePave(pave, connus)['9'], 1); assert.equal(lirePave(pave, connus)['0'], 10);
  assert.equal(lirePave(pave.slice(0, 10), connus), null, 'un chiffre manque');
  assert.equal(lirePave([...pave.slice(0, 11), cases[0]], connus), null, 'un chiffre en double');
  assert.equal(lirePave([...pave.slice(0, 11), dessin(30)], connus), null, 'un dessin inconnu');
  assert.equal(empreinte(vide), null);
});
test('D215 : Société Générale : identifiant masqué par le site comparé à celui du coffre', () => {
  assert.equal(memeIdentifiant('******78', '12345678'), true); assert.equal(memeIdentifiant('12345678', '12345678'), true);
  assert.equal(memeIdentifiant('******79', '12345678'), false); assert.equal(memeIdentifiant('********', '12345678'), false); assert.equal(memeIdentifiant('*****78', '12345678'), false);
});
test('D215 : bunq : page de vérification d’identité = rien saisi', async () => {
  const loc = { first: () => loc, count: async () => 0, isVisible: async () => false, click: async () => {} };
  const page = { goto: async () => {}, waitForTimeout: async () => {}, url: () => 'https://web.bunq.com/', locator: () => loc, getByRole: () => loc, getByText: () => loc };
  const r = await connecterBunq(page, { connexion: 'https://web.bunq.com/' }, Date.now(), { identifiant: 'a@b.fr', motDePasse: '0'.repeat(6) }, { refuserCookies: async () => {}, permis: () => true });
  assert.equal(r.resultat, 'page'); assert.match(r.mode, /rien saisi/);
});
test('D215 : BRED, Société Générale et bunq : jamais un passage de nuit (validation possible sur le téléphone)', () => {
  for (const id of ['bred', 'sg', 'bunq']) assert.equal(CONF.sites.find((s) => s.id === id).telephone, true, id);
});
