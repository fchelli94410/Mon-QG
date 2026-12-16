// D360 (16/12/2026) : 1) ligne Airbnb dont les frais sont arrondis à 1 centime près (brut 55,00 − frais 8,52 ≠ montant 46,47) :
// prise seulement si le montant = le versement « Payout » lu juste avant (même date, une seule ligne), retenue = brut − montant,
// mention écrite ; 2) avoir non remboursable (bon d'achat) = écriture sans argent, jamais « à prouver ». Données fictives.
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { lireReleveAirbnb } = await import('../api/_compta_releve_airbnb.js');
const { SANS_ARGENT } = await import('../api/_compta_cashflow.js');

const ENT = 'Date,Arrivée au plus tard le,Type,Code de confirmation,Statut de la réservation,Date de réservation,Date de début,Date de fin,Nuits,Voyageur,Numéro à contacter,Adultes,Enfants,Bébés,Logement,Détails,Code de référence,Devise,Montant,Versé,Frais de service,Frais de Versement sur carte bancaire,Frais de ménage,Frais pour le linge de maison,Revenus bruts,Taxes reversées par Airbnb,Année des revenus';
const pay = (d, v) => `${d},,Payout,,,,,,,,,,,,,,,EUR,,${v},,,,,,,`;
const res = (d, code, net, frais, brut) => `${d},,Réservation,${code},,,02/23/2031,03/20/2031,25,X,,1,0,0,Logement Z,,,EUR,${net},,"${frais}",,0.00,1.50,${brut},0,2031`;
const lis = (...l) => lireReleveAirbnb([ENT, ...l].join('\n'), 'f.csv');

test('BLOQUANT D360 : 1 centime d\'arrondi Airbnb, montant = versement → ligne prise, retenue = brut − montant, mention', () => {
  const r = lis(pay('03/12/2031', '46.47'), res('03/12/2031', 'HMTEST0001', '46.47', '8,52', '55.00'));
  assert.equal(r.lignes.length, 1);
  assert.equal(r.lignes[0].loyer, 5500);
  assert.equal(r.lignes[0].retenues, 853);
  assert.match(String(r.lignes[0].arrondi), /arrondis à 8,52.*déduite 8,53/);
  assert.deepEqual(r.erreurs, []);
});

test('BLOQUANT D360 : écart de 2 centimes, ou montant ≠ versement, ou 2e ligne du versement → refusée comme avant', () => {
  assert.equal(lis(pay('03/12/2031', '46.46'), res('03/12/2031', 'HMTEST0001', '46.46', '8,52', '55.00')).lignes.length, 0);
  assert.equal(lis(pay('03/12/2031', '50.00'), res('03/12/2031', 'HMTEST0001', '46.47', '8,52', '55.00')).lignes.length, 0);
  const r = lis(pay('03/12/2031', '92.94'), res('03/12/2031', 'HMTEST0001', '46.47', '8,53', '55.00'), res('03/12/2031', 'HMTEST0002', '46.47', '8,52', '55.00'));
  assert.equal(r.lignes.length, 1);
  assert.ok(r.erreurs.some((e) => /HMTEST0002 : Revenus bruts − frais ≠ Montant/.test(e)));
  assert.equal(lis(res('03/12/2031', 'HMTEST0001', '46.47', '8,52', '55.00')).lignes.length, 0); // aucun Payout lu
  assert.equal(lis(pay('03/12/2031', '-46.47'), res('03/12/2031', 'HMTEST0001', '-46.47', '-8,52', '-55.00')).lignes.length, 0); // remboursement négatif : jamais d'arrondi
});

test('BLOQUANT D360 : sans arrondi, aucune mention', () => {
  const r = lis(pay('03/12/2031', '46.47'), res('03/12/2031', 'HMTEST0001', '46.47', '8,53', '55.00'));
  assert.equal(r.lignes[0].retenues, 853);
  assert.equal(r.lignes[0].arrondi, undefined);
});

test('BLOQUANT D360 : avoir non remboursable (bon d\'achat) = sans argent ; avoir remboursé ou ordinaire = non', () => {
  assert.ok(SANS_ARGENT.test("Équipement Avoir non remboursable (bon d'achat), retour rideaux Foir'Fouille"));
  assert.ok(!SANS_ARGENT.test('Équipement Avoir retour rideaux (ticket d\'avoir)'));
  assert.ok(!SANS_ARGENT.test('Avoir remboursé sur carte'));
  assert.ok(!SANS_ARGENT.test('Avoir non remboursable, complément payé par carte'));
});
