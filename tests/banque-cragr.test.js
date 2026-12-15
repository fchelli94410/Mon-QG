// D209 (15/12/2026) : documents du Crédit Agricole pris par le robot du PC, d'après la liste fixe (aucun navigateur, fausses données).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { aPrendre, nomDocument, adresseDocument, prendreCragr } from '../pc/banque-cragr.mjs';
import { relevesN26, prendreN26 } from '../pc/banque-n26.mjs';
import { validationTelephone } from '../pc/seance.mjs';
import { validerConfig } from '../pc/sites.mjs';

const CONF = JSON.parse(fs.readFileSync(new URL('../pc/sites-factures.json', import.meta.url), 'utf8'));
const doc = (id, cat, type, libelle, date = '2026-05-10', qui = 'M. DUPONT JEAN') => ({ id, key: `k${id}`, origine: 'EDOC', idCategorie: '00008', formatDocument: 'application/pdf', libelleCategorie: cat, libelleTypeDocument: type, libelle, dateCreation: date, titulaire: { libelle: qui }, contrat: { libelle: 'PEA 1' } });
const regle = (d) => aPrendre([d], { liste: CONF.listeBanque, titulaire: 'DUPONT', an: 2026 }).bons[0]?.regle || null;

test('D209 : liste fixe : chaque papier va dans sa ligne, la publicité et les conventions restent à la banque', () => {
  assert.deepEqual(validerConfig(CONF), []);
  for (const [cat, type, lib, attendu] of [
    ['Comptes', 'Relevés', 'Relevé n°010 du 09/11/2026', 'releves'], ['Comptes', 'Relevés', 'Relevés de Facturation', 'frais'],
    ['Placements et titres', 'Relevés', 'E-Relevés comptes TITRES (30/09/2026)', 'titres'], ['Placements et titres', 'Relevés', 'E-Avis couponnement (05/10/2026)', 'operes'],
    ['Placements et titres', 'Relevés', "Avis d'opéré", 'operes'], ['Placements et titres', 'Documents fiscaux', 'E-IFU - 2025(31/12/2025)', 'fiscal'],
    ['Placements et titres', 'Autres', 'Relevé de frais sur instruments financiers - 2025', 'frais'], ['Crédits', 'Attestations', 'E-Credit Habitat interets payes en 2025 (2025)', 'interets'],
    ['Crédits', 'Contrats', "E-Avis de réalisation et tableau d'amortissement(12/06/2025)", 'prets'], ['Moyens de paiement', 'Rejets et contentieux', 'E-Avis de virements non exécuté', 'litiges'],
    ['Placements et titres', 'Courriers', 'E-Courrier Transformation PEL en CSL', 'courriers'], ['Assurances', 'Courriers', 'E-Avis échéance', 'assurances'],
    ['Moyens de paiement', 'Contrats', 'Notices cartes', null], ['Services', 'Autres', 'CG CONVENTION COMPTE', null], ['Placements et titres', 'Autres', 'E-Information client changement de taux', null]
  ]) assert.equal(regle(doc('1', cat, type, lib)), attendu, lib);
});

test('D209 : autre titulaire jamais pris ; trop ancien laissé, sauf les prêts ; pas un PDF laissé', () => {
  const r = aPrendre([doc('1', 'Comptes', 'Relevés', 'Relevé', '2026-01-01', 'SARL AUTRE'), doc('2', 'Comptes', 'Relevés', 'Relevé', '2022-12-31'), doc('3', 'Crédits', 'Contrats', 'Contrat', '2019-01-24'), { ...doc('4', 'Comptes', 'Relevés', 'Relevé'), formatDocument: 'text/html' }], { liste: CONF.listeBanque, titulaire: 'DUPONT', an: 2026 });
  assert.deepEqual(r.bons.map((d) => d.id), ['3']);
  assert.equal(r.autres.length, 1);
  assert.equal(nomDocument('banque', doc('7', 'Comptes', 'Relevés', 'Relevé du 09/11/2026')), 'banque - 2026-05-10 Relevé du 09-11-2026 - PEA 1 (7).pdf');
  assert.match(adresseDocument('https://hub.example/x/', doc('7', 'Comptes', 'Relevés', 'Relevé')), /^https:\/\/hub\.example\/x\/bff\/api\/hub\/download_document\/Relev%C3%A9\.pdf\?document_id=7&key_id=k7&/);
});

// faux cadre : première demande sur le document 2 = 429 (banque qui freine), puis le PDF
function fausse(documents) {
  const vus = [];
  const cadre = { url: () => 'https://hubdocumentaire.credit-agricole.fr/ca-essai/fe/home/documents',
    evaluate: async (f, u) => { vus.push(u); if (/hub\/documents\?/.test(u)) return { listeDocument: documents }; const id = u.match(/document_id=(\d+)/)[1]; return id === '2' && vus.filter((x) => x === u).length === 1 ? { statut: 429 } : { statut: 200, b64: Buffer.from(id === '3' ? '<html>' : '%PDF-1.4').toString('base64') }; } };
  return { vus, page: { frames: () => [cadre], waitForTimeout: async () => {} } };
}
test('D209 : la banque freine (429) = même document redemandé ; pas un PDF = pas gardé ; jamais deux fois le même', async () => {
  const docs = ['1', '2', '3'].map((i) => doc(i, 'Comptes', 'Relevés', `Relevé ${i}`)), { page, vus } = fausse(docs);
  const sortie = fs.mkdtempSync(path.join(os.tmpdir(), 'cragr-')), pris = {}, b = { pris: 0, deja: 0 }; let gardes = 0;
  const o = { log: () => {}, pris, jour: '2026-12-15', sortie, liste: CONF.listeBanque, garder: () => { gardes++; } };
  await prendreCragr(page, { id: 'banque', titulaire: 'DUPONT' }, b, Date.now() + 60000, o);
  assert.deepEqual([b.pris, b.deja, gardes, fs.readdirSync(sortie).length], [2, 0, 2, 2]);
  assert.equal(vus.filter((u) => /document_id=2/.test(u)).length, 2);
  assert.ok(vus.every((u) => /hub\/(documents\?|download_document\/)/.test(u)), 'lecture seule : liste et PDF, rien d’autre');
  const b2 = { pris: 0, deja: 0 }; await prendreCragr(page, { id: 'banque', titulaire: 'DUPONT' }, b2, Date.now() + 60000, o);
  assert.deepEqual([b2.pris, b2.deja], [0, 2]);
  const b3 = { pris: 0, deja: 0 }; await prendreCragr(page, { id: 'banque', titulaire: 'MARTIN' }, b3, Date.now() + 60000, { ...o, pris: {} });
  assert.equal(b3.pris, 0); assert.match(b3.erreur, /titulaire différent/);
});
test('D209 : session fermée par la banque = arrêt net, les papiers d’impôts et de prêt passent avant les relevés', async () => {
  const { page } = fausse([]), cadre = page.frames()[0], demandes = [];
  cadre.evaluate = async (f, u) => { if (/hub\/documents\?/.test(u)) return { listeDocument: [doc('1', 'Comptes', 'Relevés', 'Relevé 1'), doc('5', 'Placements et titres', 'Documents fiscaux', 'E-IFU - 2025')] }; demandes.push(u.match(/document_id=(\d+)/)[1]); if (demandes.length > 1) throw new Error('frame.evaluate: Frame was detached'); return { statut: 200, b64: Buffer.from('%PDF-1.4').toString('base64') }; };
  const b = { pris: 0, deja: 0 };
  await prendreCragr(page, { id: 'banque', titulaire: 'DUPONT' }, b, Date.now() + 60000, { log: () => {}, pris: {}, jour: '2026-12-15', sortie: fs.mkdtempSync(path.join(os.tmpdir(), 'cragr-')), liste: CONF.listeBanque });
  assert.deepEqual(demandes, ['5', '1']); assert.equal(b.pris, 1); assert.match(b.erreur, /session fermée/);
});
test('D209 : robot : prise au téléchargement et au passage, sans quitter la page de la banque après la connexion', () => {
  const code = fs.readFileSync(new URL('../pc/factures.mjs', import.meta.url), 'utf8');
  assert.match(code, /\n {6}if \(r\.resultat === 'seul' && s\.titulaire\) await prendreCragr\(/, 'hors du « else » du passage');
  const banques = CONF.sites.filter((s) => s.titulaire);
  assert.equal(banques.length, 3);
  // ouvrir l'adresse du hub sans passer par le menu donne une page d'erreur (vu le 15/12) : documents reste vide
  for (const s of banques) { assert.equal(s.documents, null, s.id); assert.ok(s.clavierVirtuel, s.id); }
});
test('D209 : validation sur le téléphone : attendue sans rien cliquer, abandon à l’heure limite', async () => {
  const page = { waitForTimeout: async () => {} }; let n = 0;
  assert.equal(await validationTelephone(page, async () => ++n > 2, Date.now() + 5000, 1), true);
  assert.equal(await validationTelephone(page, async () => false, Date.now() + 30, 1), false);
  assert.equal(await validationTelephone(page, async () => { throw new Error('page qui change'); }, Date.now() + 30, 1), false);
});
test('D209 : N26 : mois finis de la durée voulue, sans doublon, le plus récent d’abord, jamais une autre adresse', () => {
  const u = (x) => 'https://app.n26.com/download-statement/' + x;
  const l = relevesN26([u('statement-2026-12'), u('statement-2026-10'), u('statement-2026-11'), u('statement-2026-11'), u('before_fr_migration_statement-2023-01'), u('before_fr_migration_statement-2022-12'), 'https://ailleurs.fr/download-statement/statement-2026-09'], { jour: '2026-12-15', annees: 3 });
  assert.deepEqual(l.map((x) => x.mois), ['2026-11', '2026-10', '2023-01']);
});
test('D209 : N26 : une page au lieu du PDF = pause puis le même relevé ; un relevé déjà pris n’est jamais repris', async () => {
  const adresses = ['2026-11', '2026-10'].map((m) => 'https://app.n26.com/download-statement/statement-' + m), demandes = [];
  const loc = { first: () => loc, waitFor: async () => {}, evaluate: async () => {}, evaluateAll: async () => adresses };
  const page = { locator: () => loc, waitForTimeout: async () => {}, evaluate: async (f, u) => { demandes.push(u.slice(-7)); return { statut: 200, b64: Buffer.from(demandes.length === 1 ? '<html>' : '%PDF-1.4').toString('base64') }; } };
  const b = { pris: 0, deja: 0, erreur: '' }, pris = { 'n26|releve|statement-2026-10': '2026-12-15' };
  await prendreN26(page, { id: 'n26' }, b, Date.now() + 60000, { log: () => {}, pris, jour: '2026-12-15', sortie: fs.mkdtempSync(path.join(os.tmpdir(), 'n26-')), liste: CONF.listeBanque });
  assert.deepEqual(demandes, ['2026-11', '2026-11']); assert.equal(b.pris, 1); assert.equal(b.deja, 1); assert.equal(b.erreur, '');
});
test('D209 : N26 : jamais pendant un passage de nuit (pas de demande sur le téléphone sans prévenir)', () => {
  assert.match(fs.readFileSync(new URL('../pc/factures.mjs', import.meta.url), 'utf8'), /SEUL \? s\.id === SEUL : !s\.telephone/);
  assert.equal(CONF.sites.find((s) => s.id === 'n26').telephone, true);
});
