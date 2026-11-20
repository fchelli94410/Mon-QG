// 20/11 : les pièces jointes rangées portent un nom clair (ce qu'est le document), pas le nom abrégé de l'expéditeur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { nomCompta } = await import('../api/_lmnp_mails.js');
const { nomRange } = await import('../api/_pj.js');

const m = { receivedDateTime: '2026-11-18T16:54:56Z', from: { emailAddress: { name: 'Comptable Test', address: 'x@exemple.fr' } } };

test('document de comptable lu : nommé d\'après son contenu', () => {
  const n = nomCompta(m, { nom: 'gd livre Mr X.pdf' }, 'grand-livre comptable', 'LMNP');
  assert.equal(n, '2026-11-18 - Grand livre comptable - LMNP - Comptable Test (gd livre Mr X).pdf');
});

test('sans sujet reconnu : pas de tiret vide', () => {
  assert.equal(nomCompta(m, { nom: 'a.PDF' }, 'bilan', null), '2026-11-18 - Bilan - Comptable Test (a).pdf');
});

test('rangement à la main : nom clair donné, extension d\'origine gardée', () => {
  assert.equal(nomRange('gd livre.pdf', '2026-11-18 - Grand livre LMNP 2025', ''), '2026-11-18 - Grand livre LMNP 2025.pdf');
  assert.equal(nomRange('gd livre.pdf', 'Grand livre: 2025.pdf', ''), 'Grand livre- 2025.pdf');
});

const { fiscalPerso, nomFiscal } = await import('../api/_lmnp_mails.js');
test('papier fiscal perso : rangé dans Revenus de la bonne année, nom clair', () => {
  const ifu = { ...m, receivedDateTime: '2027-02-20T10:00:00Z', subject: 'Votre IFU 2026' };
  const fp = fiscalPerso(ifu, { nom: 'doc.pdf' });
  assert.equal(fp.dossier, '03 - Finances personnelles/31 - Impôts/Revenus 2026');
  assert.equal(nomFiscal(ifu, { nom: 'doc.pdf' }, fp), '2027-02-20 - IFU (relevé fiscal) revenus 2026 - Comptable Test (doc).pdf');
  const don = fiscalPerso({ ...m, subject: 'Votre reçu fiscal' }, { nom: 'recu.pdf' });
  assert.equal(don.revenus, 2026);
  assert.equal(fiscalPerso({ ...m, subject: 'Facture novembre' }, { nom: 'f.pdf' }), null);
  assert.equal(fiscalPerso({ ...m, subject: 'Votre IFU' }, { nom: 'logo.gif' }), null);
});

test('rangement à la main sans nom : la date du mail devant, jamais deux fois', () => {
  assert.equal(nomRange('gd livre.pdf', '', '2026-11-18'), '2026-11-18 - gd livre.pdf');
  assert.equal(nomRange('2026-11-18 - x.pdf', '', '2026-11-18'), '2026-11-18 - x.pdf');
  assert.equal(nomRange('x.pdf', '', ''), 'x.pdf');
});
