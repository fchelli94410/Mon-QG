// Robot de rangement du PC (pc/ranger.mjs) : lecture des dates et des noms, sans fichier réel
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { dateDe, lireNom } = await import('../pc/ranger.mjs');

test('date : période « du … au … » (LCL, e-relevé CA)', () => {
  assert.deepEqual(dateDe('du 05.07.2025 au 05.08.2025 - N° 77', 'x.pdf'), { an: 2025, mois: 8, jour: 5 });
  assert.deepEqual(dateDe('Du 01.05.2025 au 31.05.2025', 'x.pdf'), { an: 2025, mois: 5, jour: 31 });
  assert.deepEqual(dateDe('n° 30003 du 23/01/2025 au 22/02/2025 envoi', 'x.pdf'), { an: 2025, mois: 2, jour: 22 });
});
test('date : relevé de gérance (période du mois)', () => {
  assert.deepEqual(dateDe('Période du 01/10/2025 au 31/10/2025 - Oct 2025', 'x.pdf'), { an: 2025, mois: 10, jour: 31 });
});
test('date : tirée du nom quand le texte ne la donne pas', () => {
  assert.deepEqual(dateDe('', 'Relev  n 004 du 30 04 2025.pdf'), { an: 2025, mois: 4, jour: 30 });
  assert.deepEqual(dateDe('', 'Relevé n°005 du 31-08-2025_CPTEXCPRO2.pdf'), { an: 2025, mois: 8, jour: 31 });
  assert.deepEqual(dateDe('', 'COMPTEDEDEPOTS_00518021110_20250704.pdf'), { an: 2025, mois: 7, jour: 4 });
  assert.equal(dateDe('', 'scan.pdf'), null);
});
test('nom : règle « AAAA-MM - Type - Entité »', () => {
  assert.deepEqual(lireNom('2025-07 - Poulet - Relevé de gérance - Le Havre.pdf'), { range: true, periode: '2025-07', type: 'Poulet - Relevé de gérance', entite: 'Le Havre' });
  assert.deepEqual(lireNom('2025 - Taxe foncière - Arles.pdf'), { range: true, periode: '2025', type: 'Taxe foncière', entite: 'Arles' });
  assert.equal(lireNom('Relev  n 001 du 31 01 2025.pdf').range, false);
});
