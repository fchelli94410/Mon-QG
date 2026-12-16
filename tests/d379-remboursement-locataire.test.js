// D379 (16/12/2026, alerte Accueil « Le Havre : 86 € payés par l'agence, refacturés au locataire : remboursement à suivre ») :
// relevé de gérance de janvier, dépense « Intervention réfrigérateur » 86,00 payée par l'agence ; relevé de février, lot 2,
// « Entretien divers 86,00 » en recette = remboursement lu, plus d'alerte. Noms fictifs.
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { remboursementLu } = await import('../api/_compta_cashflow.js');
const { normaliserReleves } = await import('../api/_compta_releves.js');

const d = { montant: 86, bien: 'A', versement: 'ag|A|2031-01' };
const r = (centimes, mois = '2031-02', bien = 'A', gerant = 'ag') => ({ gerant, bien, mois, centimes, libelle: 'Entretien divers', lot: '2', fichier: 'f.pdf' });

test('BLOQUANT D379 : recette de lot du même bien, même montant, mois suivant, une seule → remboursement lu', () => {
  assert.equal(remboursementLu(d, [r(8600)]), true);
  assert.equal(remboursementLu(d, [r(8600, '2031-01')]), true, 'même mois');
});

test('BLOQUANT D379 : autre montant, mois d’avant, autre bien, deux recettes possibles ou rien lu → pas remboursé', () => {
  assert.equal(remboursementLu(d, [r(8601)]), false);
  assert.equal(remboursementLu(d, [r(8600, '2030-12')]), false);
  assert.equal(remboursementLu(d, [r(8600, '2031-02', 'B')]), false);
  assert.equal(remboursementLu(d, [r(8600), r(8600, '2031-03')]), false);
  assert.equal(remboursementLu(d, undefined), false);
});

test('BLOQUANT D379 : le relevé lu donne les recettes de lot hors loyer (Entretien divers), jamais les dépenses', () => {
  const B = [{ id: 'b1', nom: 'A' }];
  const R = { versements: { ag: { type: 'immeuble', payeur: 'z', immeubles: { b1: 'essais' } } } };
  const rel = { fichier: 'fev.pdf', mois: '2031-02', immeuble: 'Essais', lots: [{ lot: '2', loyer: 66000, retenues: 3960, autres: [{ libelle: 'Entretien divers', centimes: 8600 }, { libelle: 'Frais', centimes: -500 }], totalPeriode: 74100 }], autres: [], erreurs: [] };
  const n = normaliserReleves({ biens: B, regles: R, immeubles: [rel] });
  assert.deepEqual(n.recettesLotMandant.map((x) => [x.bien, x.mois, x.centimes, x.libelle]), [['A', '2031-02', 8600, 'Entretien divers']]);
  assert.equal(n.recettesLotMandant[0].gerant, 'ag');
});

test('BLOQUANT D379 (relecture) : au-delà de 2 mois, autre gérant, ou deux dépenses du même montant pour une recette → pas remboursé', () => {
  assert.equal(remboursementLu(d, [r(8600, '2031-03')]), true, '2 mois après');
  assert.equal(remboursementLu(d, [r(8600, '2031-04')]), false);
  assert.equal(remboursementLu(d, [r(8600, '2031-02', 'A', 'autre')]), false);
  assert.equal(remboursementLu(d, [r(8600)], [d, { ...d, versement: 'ag|A|2031-02' }]), false);
  assert.equal(remboursementLu({ ...d, versement: 'ag|A|2031-12' }, [r(8600, '2032-02')]), true, 'passage d’année');
});
