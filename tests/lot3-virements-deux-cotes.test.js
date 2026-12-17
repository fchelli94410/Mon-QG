// D473 (lot 3 de l'audit « outil pro », écart A17) : un « virement entre tes comptes » n'était jugé que d'un côté (le débit).
// Désormais chaque débit de ce genre cherche son arrivée : crédit du même montant au centime, sur un AUTRE compte lu, dans les 5 jours.
// Trouvée = ligne notée « arrivée » (compte et date) ; pas trouvée = « sansArrivee » (jamais devinée), comptée et montrée.
// Un crédit sert une seule fois. Mesure d'abord : rien ne change dans les totaux.
import test from 'node:test';
import assert from 'node:assert/strict';
import { relierVirementsInternes } from '../robots/virements_internes.mjs';

const R = 'virement entre tes comptes';
const deb = (compte, date, montant, raison = R) => ({ compte, date, montant, sens: 'debit', libelle: 'VIR VERS FRANCK', statut: 'sans facture', raison });
const cre = (compte, date, montant) => ({ compte, date, montant, sens: 'credit', libelle: 'VIR DE FRANCK' });

test('BLOQUANT D473 : arrivée trouvée au centime sur un autre compte dans les 5 jours ; sinon « sansArrivee »', () => {
  const lignes = [deb('LCL', '2026-03-02', 500), deb('BRED', '2026-03-10', 120.5), deb('CA', '2026-04-01', 80)];
  const ops = [cre('bunq principal', '2026-03-04', 500), cre('BRED', '2026-03-10', 120.5), cre('SG', '2026-04-09', 80), cre('SG', '2026-03-11', 120.49)];
  const r = relierVirementsInternes(lignes, ops);
  assert.deepEqual(lignes[0].arrivee, { compte: 'bunq principal', date: '2026-03-04' });
  assert.equal(lignes[1].sansArrivee, true, 'même compte ou 1 centime d’écart : pas une arrivée');
  assert.equal(lignes[2].sansArrivee, true, '8 jours : hors délai');
  assert.deepEqual([r.relies, r.sansArrivee.length], [1, 2]);
});

test('BLOQUANT D473 : un crédit sert une seule fois ; une ligne d’une autre raison n’est pas touchée', () => {
  const lignes = [deb('LCL', '2026-05-02', 300), deb('CA', '2026-05-02', 300), deb('CA', '2026-05-02', 300, 'frais bancaires (le relevé suffit)')];
  const r = relierVirementsInternes(lignes, [cre('SG', '2026-05-03', 300)]);
  assert.equal([lignes[0], lignes[1]].filter((l) => l.arrivee).length, 1);
  assert.equal([lignes[0], lignes[1]].filter((l) => l.sansArrivee).length, 1);
  assert.equal(lignes[2].arrivee, undefined); assert.equal(lignes[2].sansArrivee, undefined);
  assert.equal(r.relies, 1);
});

test('D473 : arrivée avant le départ (banque qui crédite la veille) admise jusqu’à 1 jour', () => {
  const lignes = [deb('LCL', '2026-06-10', 42)];
  relierVirementsInternes(lignes, [cre('SG', '2026-06-09', 42)]);
  assert.deepEqual(lignes[0].arrivee, { compte: 'SG', date: '2026-06-09' });
});

test('D473 : côté serveur, seules les lignes sans arrivée des comptes de la location sont comptées', async () => {
  const { sansArriveeLmnp } = await import('../robots/virements_internes.mjs');
  const l = [{ compte: 'bunq principal', sansArrivee: true }, { compte: 'FCI CA', sansArrivee: true }, { compte: 'bunq Arles', arrivee: { compte: 'SG', date: '2026-01-01' } }];
  assert.equal(sansArriveeLmnp(l, (c) => /^bunq/.test(c)).length, 1);
});

test('BLOQUANT D473 (relecture) : seul un crédit au libellé de virement de Franck à lui-même compte ; jamais un loyer ou un détail de carte', async () => {
  const { libelleInterne } = await import('../robots/virements_internes.mjs');
  const { POINTAGE } = await import('../api/_config.js');
  const est = libelleInterne(POINTAGE.sansFacture, { re: 'entre (tes|vos|mes) comptes' });
  assert.equal(est('VIR SEPA RECU / DE: M FRANCK CHELLI'), true);
  assert.equal(est('Virement entre mes comptes'), true);
  assert.equal(est('VIR BOOKING.COM BV'), false);
  const lignes = [deb('LCL', '2026-07-01', 700), deb('CA', '2026-07-01', 90)];
  const ops = [{ ...cre('SG', '2026-07-02', 700), libelle: 'VIR CLEERZ LOYER' }, { ...cre('SG', '2026-07-02', 90), libelle: 'VIR DE FRANCK CHELLI', detailCarte: true }];
  relierVirementsInternes(lignes, ops, est);
  assert.equal(lignes[0].sansArrivee, true, 'loyer du même montant : pas une arrivée');
  assert.equal(lignes[1].sansArrivee, true, 'détail de carte : jamais');
});
