// Point 5 (COL10, 07/12/2026) : réception des factures par Tiime pour FCI, Chelsy Invest et LMNP, une entité par réglage.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RECEPTION, verifierReception, etatReception, dossierReception } from '../api/_reception.js';

test('config : Tiime gratuit, 3 entités, aucune date ni identifiant inventés', () => {
  assert.deepEqual(verifierReception(), []);
  assert.equal(RECEPTION.plateforme, 'Tiime');
  assert.equal(RECEPTION.offre, 'gratuite');
  assert.deepEqual(RECEPTION.entites.map((x) => x.id), ['fci', 'chelsy', 'lmnp']);
  for (const x of RECEPTION.entites) assert.equal(x.compteOuvertLe, null, 'date d\'ouverture : à fournir, jamais devinée');
  assert.ok(verifierReception({ ...RECEPTION, entites: [{ ...RECEPTION.entites[0], motDePasse: 'x' }] }).some((e) => /mot de passe/.test(e)));
  assert.ok(verifierReception({ ...RECEPTION, entites: [] }).some((e) => /aucune entité/.test(e)));
});

test('dossier de réception de chaque entité, lu dans les réglages de rangement', () => {
  const e = Object.fromEntries(etatReception({ jour: '2027-03-15' }).map((x) => [x.id, x]));
  assert.equal(e.fci.dossier, '02 - Activités Professionnelles/21.FCI/214 - Factures fournisseurs et frais/FRAIS 2027/0327');
  assert.equal(e.chelsy.dossier, '02 - Activités Professionnelles/22.Chelsy Invest/224 - Factures et frais');
  assert.equal(e.lmnp.dossier, '01 - Immobilier/11.LMNP/116-Comptabilité & Fiscalité LMNP/LMNP27/Commun');
  for (const x of Object.values(e)) assert.match(x.attente, /ouvrir le compte Tiime/);
  const ouvert = etatReception({ r: { ...RECEPTION, entites: [{ ...RECEPTION.entites[0], compteOuvertLe: '2026-12-10' }] }, jour: '2026-12-10' });
  assert.equal(ouvert[0].attente, null);
  assert.equal(dossierReception({ rangement: 'lmnp' }, '2026-01-01', {}), null, 'réglage absent : rien inventé');
});
