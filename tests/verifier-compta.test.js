import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lignesCompta, motsCompta, documentsCompta, MAX_LIGNES } from '../api/_compta.js';

const GL = `=== Page 1 ===
GRAND LIVRE LMNP 2025
Compte 606100 ELECTRICITE
15/03/2025 AC EDF SAINT MAURICE 01/2025 84,20 84,20
15/06/2025 AC EDF SAINT MAURICE 04/2025 91,10 175,30
Total compte 606100 175,30
=== Page 2 ===
Compte 622620 HONORAIRES GESTION
03/07/2025 VE BOOKING SAINT MAURICE 06/2025 156,77 3 192,46
04/08/2025 VE BOOKING PARIS 07/2025 120,00 3 312,46
05/08/2025 VE AIRBNB SAINT-MAURICE 07/2025 80,00 3 392,46
Total compte 622620 3 392,46
Compte 706000 LOYERS
03/07/2025 VE BOOKING SAINT MAURICE LOYER 900,00 900,00
Total compte 706000 900,00`;

test('motsCompta : sans accents ni casse, sans doublons', () => {
  assert.deepEqual(motsCompta('Maurice  BOOKING maurice'), ['maurice', 'booking']);
  assert.deepEqual(motsCompta('électricité'), ['electricite']);
});

test('ne renvoie que les lignes qui contiennent TOUS les mots, avec document, page, compte et totaux', () => {
  const r = lignesCompta(GL, 'maurice booking', { document: 'GL 2025.pdf' });
  const lignes = r.filter((x) => !x.total);
  assert.equal(lignes.length, 2);
  assert.deepEqual(lignes[0], { document: 'GL 2025.pdf', page: '2', compte: 'Compte 622620 HONORAIRES GESTION', ligne: '03/07/2025 VE BOOKING SAINT MAURICE 06/2025 156,77 3 192,46' });
  assert.equal(lignes[1].compte, 'Compte 706000 LOYERS');
  assert.ok(!r.some((x) => /PARIS|AIRBNB/.test(x.ligne)), 'Booking Paris et Airbnb ne contiennent pas les deux mots');
  const totaux = r.filter((x) => x.total).map((x) => x.ligne);
  assert.deepEqual(totaux, ['Total compte 622620 3 392,46', 'Total compte 706000 900,00']);
  assert.ok(!totaux.some((t) => /606100/.test(t)), 'pas le total d’un compte sans ligne trouvée');
});

test('un en-tête de compte qui contient le mot ramène tout le compte (accents ignorés)', () => {
  const r = lignesCompta(GL, 'électricité');
  assert.equal(r.filter((x) => !x.total).length, 2);
  assert.ok(r.every((x) => x.compte === 'Compte 606100 ELECTRICITE' && x.page === '1'));
  assert.equal(r.filter((x) => x.total).length, 1);
});

test('aucune ligne → tableau vide (jamais « pas déduit »)', () => {
  assert.deepEqual(lignesCompta(GL, 'maurice netflix'), []);
  assert.deepEqual(lignesCompta(GL, '   '), []);
});

test('FEC : le compte vient des colonnes CompteNum / CompteLib', () => {
  const fec = 'JournalCode|JournalLib|EcritureNum|EcritureDate|CompteNum|CompteLib|EcritureLib|Debit|Credit\nAC|Achats|12|20250703|622620|HONORAIRES GESTION|VE BOOKING SAINT MAURICE|156,77|0\nAC|Achats|13|20250704|606100|ELECTRICITE|EDF|84,20|0';
  const r = lignesCompta(fec, 'booking', { document: 'FEC.txt' });
  assert.equal(r.length, 1);
  assert.equal(r[0].compte, 'Compte 622620 HONORAIRES GESTION');
});

test('documentsCompta : grand livre / gd livre / FEC / registre de la bonne année et entité, grand livre en premier', () => {
  const l = [
    { nom: 'Plaquette 2025.pdf', dossier: '01 - Immobilier/LMNP/2025' },
    { nom: 'Gd livre 2025.pdf', dossier: '01 - Immobilier/LMNP' },
    { nom: 'Gd livre 2025.pdf', dossier: '01 - Immobilier/LMNP' },
    { nom: 'Grand livre 2024.pdf', dossier: '01 - Immobilier/LMNP' },
    { nom: 'FEC 2025.txt', dossier: '02 - Activités Professionnelles/21.FCI' },
    { nom: 'Facture EDF 2025.pdf', dossier: '01 - Immobilier/LMNP' },
    { nom: 'Registre 2025.xlsx', dossier: '01 - Immobilier/LMNP' }
  ];
  assert.deepEqual(documentsCompta(l, { annee: 2025, entite: 'LMNP' }).map((x) => x.nom), ['Gd livre 2025.pdf', 'Registre 2025.xlsx', 'Plaquette 2025.pdf']);
  assert.deepEqual(documentsCompta(l, { annee: 2025, entite: 'FCI' }).map((x) => x.nom), ['FEC 2025.txt']);
  assert.equal(documentsCompta(l, { annee: 2025 }).length, 4);
});

test('plafond de lignes exporté', () => { assert.equal(MAX_LIGNES, 150); });
