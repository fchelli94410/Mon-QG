// D364 (16/12/2026, coordinateur : « code les cas un par un ») : virement du gérant lu sur l'état récapitulatif. Dans la fenêtre,
// deux crédits au centime : celui du gérant (libellé qui le nomme, compte commun) et un virement interne du propriétaire du même
// montant sur le compte attitré du bien. Le crédit qui nomme le payeur prouve le versement ; deux crédits qui le nomment, ou aucun : rien.
// Année et noms fictifs (dépôt public).
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { rapprocherLoyers } = await import('../api/_compta_paiements.js');

const credit = (date, euros, libelle, compte) => ({ date, montant: euros, sens: 'credit', libelle, compte });
const RELEVES = {
  versements: [{ id: 'gerance|2031-08-25|146993', payeur: 'gerantz', du: '2031-08-23', au: '2031-09-04', centimes: 146993 }],
  lignes: [{ payeur: 'gerantz', bien: 'A', mois: '2031-08', loyer: 69147, retenues: 6166, versement: 'gerance|2031-08-25|146993' }]
};
const LOYER = { id: 'A|0', bien: 'A', date: '2031-08', source: 'Gerantz', objet: 'loyer août', montant: 69147 };
const RET = { id: 'A|r', bien: 'A', date: '2031-08', fournisseur: 'Gerantz', justificatif: 'CRG', montant: 6166 };
const biensDe = (c) => (c === 'CPT-A' ? ['A'] : null);
const run = (credits) => rapprocherLoyers({ loyers: [LOYER], retenues: [RET], credits, retenu: /gerantz/i, an: 2031, biensDe, releves: RELEVES });

test('BLOQUANT D364 : crédit du gérant (nommé) + virement interne du même montant sur le compte du bien → le crédit nommé prouve', () => {
  const out = run([credit('2031-08-26', 1469.93, 'VIR RECU DE: GERANTZ CRG', 'COMMUN'), credit('2031-08-28', 1469.93, 'M PROPRIETAIRE Loyer', 'CPT-A')]);
  assert.equal(out.get('A|0') && out.get('A|0').comment, 'releve');
  assert.equal(out.get('A|0').credits[0].date, '2031-08-26');
});

test('BLOQUANT D364 : deux crédits qui nomment le gérant, ou aucun crédit nommé parmi deux → rien prouvé', () => {
  assert.equal(run([credit('2031-08-26', 1469.93, 'VIR GERANTZ', 'COMMUN'), credit('2031-08-28', 1469.93, 'VIR GERANTZ', 'CPT-A')]).get('A|0'), undefined);
  assert.equal(run([credit('2031-08-26', 1469.93, 'VIR X', 'CPT-A'), credit('2031-08-28', 1469.93, 'M PROPRIETAIRE', 'CPT-A')]).get('A|0'), undefined);
});

test('relecture D364 : payeur seulement inclus dans un autre mot du libellé (« xgerantzy ») = pas nommé → rien', () => {
  assert.equal(run([credit('2031-08-26', 1469.93, 'VIR XGERANTZY', 'CPT-A'), credit('2031-08-28', 1469.93, 'M PROPRIETAIRE', 'CPT-A')]).get('A|0'), undefined);
});
