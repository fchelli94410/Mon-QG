// D383 (16/12/2026) : pièce nommée au registre relue par le montant lu dans le fichier (fiche). Noms fictifs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { piecesRelues } from '../api/_compta_pieces_relues.js';

const L = (justificatif, montant) => ({ justificatif, montant });

test('BLOQUANT D383 : facture payée en 2 fois, somme des lignes = montant lu au centime : relue', () => {
  const a = L('LMNP26/X/2026-07-27 - REPARATEUR - Climatisation - 216,00 € - X.pdf', 18000), b = L('LMNP26/X/2026-07-27 - REPARATEUR - Climatisation - 216,00 € - X', 3600);
  const r = piecesRelues([{ nom: 'X', lignesCharges: [a, b] }], [{ nom: '2026-07-27 - REPARATEUR - Climatisation - 216,00 € - X.pdf', montant_centimes: 21600 }]);
  assert.equal(r.get(a).relue, true); assert.equal(r.get(b).relue, true);
});

test('BLOQUANT D383 : montant lu différent : pas relue (écart, lu et registre donnés)', () => {
  const a = L('LMNP26/X/2026-04-24 - Eau 2026 - X.pdf', 13402);
  const v = piecesRelues([{ nom: 'X', lignesCharges: [a] }], [{ nom: '2026-04-24 - Eau 2026 - X.pdf', montant_centimes: 13502 }]).get(a);
  assert.equal(v.relue, false); assert.equal(v.lu, 13502); assert.equal(v.registre, 13402);
});

test('BLOQUANT D383 : sans montant lu (lot de tickets), fiche absente, « Rangé », deux fiches du même nom : rien', () => {
  const a = L('LMNP26/X/2026-03-28 au 04-03 - Lot A 12 tickets - X.pdf', 7209), b = L('Rangé', 640), c = L('LMNP26/X/2026-01-01 - Double nom fichier - X.pdf', 100);
  const r = piecesRelues([{ nom: 'X', lignesCharges: [a, b, c] }], [{ nom: '2026-03-28 au 04-03 - Lot A 12 tickets - X.pdf', montant_centimes: null }, { nom: '2026-01-01 - Double nom fichier - X.pdf', montant_centimes: 100 }, { nom: '2026-01-01 - Double nom fichier - X.pdf', montant_centimes: 100 }]);
  assert.equal(r.size, 0);
});

test('relecture D383 : avoir (montant négatif) lu en positif sur la pièce : relu ; nom trop court jamais pris', () => {
  const a = L('LMNP26/X/2026-09-15 - Vendeur AVOIR - Objet - X.pdf', -3257), b = L('x.pdf', 5);
  const r = piecesRelues([{ nom: 'X', lignesCharges: [a, b] }], [{ nom: '2026-09-15 - Vendeur AVOIR - Objet - X.pdf', montant_centimes: 3257 }, { nom: 'x.pdf', montant_centimes: 5 }]);
  assert.equal(r.get(a).relue, true); assert.equal(r.has(b), false);
});

test('D383 : fiches lues seulement pour les fichiers nommés au registre (base des fiches simulée)', async () => {
  const { fichesNommees } = await import('../api/_compta_pieces_relues.js');
  const lues = [];
  const depot = { toutes: async () => [{ id: 'a', nom: '2026-07-27 - REPARATEUR - Climatisation - X.pdf' }, { id: 'b', nom: '2026-01-01 - Autre fichier jamais cité - X.pdf' }],
    lire: async (/** @type {string[]} */ ids) => { lues.push(...ids); return new Map(ids.map((i) => [i, { id: i, nom: '2026-07-27 - REPARATEUR - Climatisation - X.pdf', montant_centimes: 21600 }])); } };
  const r = await fichesNommees([{ nom: 'X', lignesCharges: [{ justificatif: 'LMNP26/X/2026-07-27 - REPARATEUR - Climatisation - X.pdf', montant: 21600 }] }], depot);
  assert.deepEqual(lues, ['a']); assert.deepEqual(r, [{ nom: '2026-07-27 - REPARATEUR - Climatisation - X.pdf', montant_centimes: 21600 }]);
});

test('relecture D383 : deux fichiers cités, nom de fiche inclus dans un autre, groupe facture + avoir : jamais relu par hasard', () => {
  const deux = L('LMNP26/X/2026-07-27 - EDF facture juillet - X.pdf et LMNP26/X/2026-07-28 - EDF avoir juillet - X.pdf', 100);
  const inclus = L('LMNP26/X/2026-07-27 - EDF facture juillet - clim - X.pdf', 100);
  const f1 = L('LMNP26/X/2026-08-01 - Vendeur facture et avoir - X.pdf', 21600), f2 = L('LMNP26/X/2026-08-01 - Vendeur facture et avoir - X.pdf', -43200);
  const r = piecesRelues([{ nom: 'X', lignesCharges: [deux, inclus, f1, f2] }], [{ nom: '2026-07-27 - EDF facture juillet - X.pdf', montant_centimes: 100 }, { nom: '2026-08-01 - Vendeur facture et avoir - X.pdf', montant_centimes: 21600 }]);
  assert.equal(r.has(deux), false); assert.equal(r.has(inclus), false);
  assert.equal(r.get(f1).relue, false, 'somme −216 ≠ 216 lus, signes mêlés');
});

test('relecture D383 : lot de tickets cité page par page : relu seulement si la somme des lignes = total lu du lot', () => {
  const a = L('LMNP26/X/2026-03-28 au 04-03 - Lot A 12 tickets - 452,65 € - X.pdf (page 1)', 40000), b = L('LMNP26/X/2026-03-28 au 04-03 - Lot A 12 tickets - 452,65 € - X.pdf (page 5)', 5265);
  const fi = [{ nom: '2026-03-28 au 04-03 - Lot A 12 tickets - 452,65 € - X.pdf', montant_centimes: 45265 }];
  assert.equal(piecesRelues([{ nom: 'X', lignesCharges: [a, b] }], fi).get(a).relue, true);
  assert.equal(piecesRelues([{ nom: 'X', lignesCharges: [a] }], fi).get(a).relue, false);
});
