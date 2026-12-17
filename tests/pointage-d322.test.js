// D322 (16/12/2026, point 3) : la « piste LMNP » d'un débit se lit dans le libellé du marchand, jamais dans le code de la
// banque du bénéficiaire (« CHEZ: <BIC> » des virements émis) : un BIC contient des lettres au hasard (ex. « …SFR… » dans
// un BIC) qui faisaient passer un virement personnel pour une dépense de location. Données fictives, aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pointer, libellePiste } from '../robots/pointage.mjs';

test('D322 : le BIC du bénéficiaire (« CHEZ: … ») ne donne jamais une piste LMNP', () => {
  assert.equal(libellePiste('000001 VIR EUROPEEN EMIS LOGITEL / POUR: Dupont / REF: 123 / MOTIF: cadeau / CHEZ: BOUSFRPP'), '000001 VIR EUROPEEN EMIS LOGITEL / POUR: Dupont / REF: 123 / MOTIF: cadeau');
  // pas un BIC séparé par « / » : rien retiré, la piste reste
  assert.equal(libellePiste('paiement chez: sfrboutiq'), 'paiement chez: sfrboutiq');
  assert.equal(libellePiste('CARTE X1234 01/03 SFR BOUTIQUE'), 'CARTE X1234 01/03 SFR BOUTIQUE');
  const ops = [
    { date: '2026-11-09', libelle: '000001 VIR EUROPEEN EMIS LOGITEL / POUR: Dupont / REF: 123 / MOTIF: cadeau / CHEZ: BOUSFRPP', montant: 183, sens: 'debit', compte: 'Société Générale' },
    { date: '2026-11-10', libelle: '000001 VIR EUROPEEN EMIS LOGITEL / POUR: SFR / REF: 456 / MOTIF: box / CHEZ: BNPAFRPP', montant: 40, sens: 'debit', compte: 'Société Générale' }
  ];
  const r = pointer(ops, []);
  const cadeau = r.find((l) => l.montant === 183), sfr = r.find((l) => l.montant === 40);
  // compte personnel, aucune piste dans le libellé lu : à justifier, à rattacher (D428 = D39 ; plus de perso par défaut D28)
  assert.equal(cadeau.statut, 'à justifier');
  assert.equal(cadeau.parDefautMixte, undefined);
  // la piste écrite dans le libellé (bénéficiaire SFR) reste : papier attendu
  assert.equal(sfr.statut, 'à justifier');
});
