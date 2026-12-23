// D400 (17/12/2026, demande de Franck du 17/12 : « plus d'erreurs dans les chiffres ») : BLOQUANT, exigence TRE2 sens banque →
// trésorerie. Chaque débit d'un compte de la location (papier rangé, décision « lmnp … », charge sans pièce d'un compte attitré) est
// compté dans un total (charge du registre reliée, échéance de prêt) ; sinon le bien et le mois sont « incomplets » et le débit est
// listé (date, compte, montant, raison). Cas réel qui a trompé Franck le 17/12 : virements à la conciergerie (facture de décembre
// N-1 payée en janvier ; facture de janvier payée par virement ALORS QU'elle était déjà retenue sur le versement), reliés à leur
// facture par le pointage mais absents du registre : aucun total ne les comptait, rien ne le disait. Données fictives (année 2031).
import test from 'node:test';
import assert from 'node:assert/strict';
const { cashflowLMNP } = await import('../api/_compta_cashflow.js');
const BR = await import('../api/_compta_banque_reliee.js');
const { LMNP } = await import('../api/_config.js');

const REGLES = LMNP.cashflow.banqueAttendue;
const LUS = Array.from({ length: 11 }, (_, i) => ({ compte: 'CPT', mois: `2031-${String(i + 1).padStart(2, '0')}` }));
const C = (date, montant, fournisseur, objet = '') => ({ date, deductible: montant, montant, ligne: 242, traitement: 'Charge', categorie: 'Gestion', fournisseur, objet, justificatif: 'Facture.pdf' });
const D = (date, montant, libelle, x = {}) => ({ date, montant, libelle, compte: 'CPT', sens: 'debit', statut: 'justifié', justif: '112-Beauval/3 - Factures/facture.pdf', ...x });
const noms = ['Beauval', 'Clairmont'];
const biensDe = (/** @type {string} */ c) => (c === 'ATT' ? ['Clairmont'] : null);

/** Trésorerie fictive puis contrôle D400, comme api/_compta_etat.js. */
function calcul(charges, lignes, prets = []) {
  const cf = cashflowLMNP({ biensCompte: [], an: 2031, aujourdhui: '2031-12-02', biens: [{ nom: 'Beauval', lignesRecettes: [{ date: '2031-01-10', montant: 100000, compte: true }], lignesCharges: charges }, { nom: 'Clairmont', lignesRecettes: [], lignesCharges: [] }],
    config: [{ nomCourt: 'Beauval', prets }, { nomCourt: 'Clairmont', prets: [] }], pointage: { lignes, entrees: [], releves: LUS }, regles: [] });
  return BR.appliquerBanqueReliee(cf, BR.mouvementsNonRelies({ an: 2031, moisMax: cf.dernierMoisClos, pointage: { lignes }, reliees: cf.banqueReliee, noms, biensDe, regles: REGLES }));
}

test('BLOQUANT (cas réel du 17/12) : virements à la conciergerie reliés à leur facture mais absents du registre = bien et mois incomplets, listés', () => {
  const r = calcul([C('2031-03-05', 5000, 'Magasin', 'achat')], [
    D('2031-03-06', 50, 'CB MAGASIN'),
    D('2031-01-19', 682.30, 'VIR EMIS POUR: Conciergerie FACTURE DECEMBRE'),
    D('2031-02-17', 842.15, 'VIR EMIS POUR: Conciergerie FACTURE JANVIER')]);
  const b = r.biens.find((x) => x.nom === 'Beauval');
  assert.equal(b.complet, false, 'le total du bien n’est plus présenté comme sûr');
  assert.equal(r.total.complet, false);
  assert.deepEqual(r.banqueNonReliee.lignes.map((x) => [x.date, x.montant, x.bien]), [['2031-01-19', 68230, 'Beauval'], ['2031-02-17', 84215, 'Beauval']]);
  const al = r.alertes.find((a) => /Beauval : 2 mouvements de banque hors de la trésorerie/.test(a.texte));
  assert.ok(al, 'alerte dite');
  assert.match(al.detail, /1524,45 €/); // inventé
  assert.match(al.detail, /19\/01\/2031 CPT/);
  assert.equal(r.mois[0].complet, false, 'janvier incomplet');
  assert.equal(r.mois[1].complet, false, 'février incomplet');
  assert.equal(b.depenses, 5000, 'rien n’est ajouté d’office au chiffre');
});

test('débit relié à une charge du registre (même montant au centime) = rien à dire', () => {
  const r = calcul([C('2031-03-05', 5000, 'Magasin', 'achat')], [D('2031-03-06', 50, 'CB MAGASIN')]);
  assert.equal(r.banqueNonReliee.lignes.length, 0);
  assert.ok(!r.alertes.some((a) => /hors de la trésorerie/.test(a.texte)));
});

test('deux débits identiques le même jour : un seul relié, l’autre listé (multiensemble, jamais une clé pour deux)', () => {
  const r = calcul([C('2031-03-05', 2972, 'Magasin', 'achat')], [D('2031-03-18', 29.72, 'CB MAGASIN'), D('2031-03-18', 29.72, 'CB MAGASIN')]);
  assert.equal(r.banqueNonReliee.lignes.length, 1);
});

test('échéance de prêt lue (libellé du prêt) = comptée, pas listée', () => {
  const pret = { numero: '77', banque: 'Banque', compte: 'CPT', libelle: /ECHEANCE PRET 77/, source: 'essai' };
  const r = calcul([], [D('2031-02-05', 900, 'ECHEANCE PRET 77', { statut: 'sans facture', raison: 'échéance de prêt (tableau d’amortissement)', compte: 'CPT' })], [pret]);
  assert.equal(r.banqueNonReliee.lignes.length, 0);
});

test('écartés par la raison écrite du pointage : perso, virement entre comptes, autre entité, hors LMNP ; « à justifier » dit ailleurs', () => {
  const r = calcul([], [
    D('2031-02-01', 10, 'CB X', { statut: 'décidé', raison: 'perso' }),
    D('2031-02-02', 11, 'VIR', { statut: 'sans facture', raison: 'virement entre tes comptes', compte: 'ATT' }),
    D('2031-02-03', 12, 'CB Y', { statut: 'décidé', raison: 'fci: GitHub' }),
    D('2031-02-04', 13, 'CB Z', { justif: 'Hors LMNP/facture.pdf' }),
    D('2031-02-05', 14, 'CB W', { statut: 'à justifier' })]);
  assert.equal(r.banqueNonReliee.lignes.length, 0);
});

test('assurance emprunteur d’un compte attitré à un bien = attendue dans la trésorerie ; même raison sur un compte perso = écartée ; frais bancaires = jamais (0 € comme le cabinet, Franck 17/12)', () => {
  const r = calcul([], [
    D('2031-04-07', 12.97, 'ASSURANCE PRET', { statut: 'sans facture', raison: 'assurance emprunteur (le relevé suffit)', compte: 'ATT' }),
    D('2031-04-07', 2.5, 'ASSURANCE PRET', { statut: 'sans facture', raison: 'assurance emprunteur (le relevé suffit)', compte: 'PERSO' }),
    D('2031-04-08', 1.5, 'ABONNEMENT BANQUE EN LIGNE', { statut: 'sans facture', raison: 'frais bancaires (le relevé suffit)', compte: 'ATT' })]);
  assert.deepEqual(r.banqueNonReliee.lignes.map((x) => [x.compte, x.montant, x.bien]), [['ATT', 1297, 'Clairmont']]);
  assert.equal(r.biens.find((x) => x.nom === 'Clairmont').complet, false);
});

test('bien du mouvement lu, jamais deviné : décision « lmnp - achat … <bien> », dossier du bien, compte attitré ; sinon aucun bien', () => {
  assert.equal(BR.bienDuMouvement({ statut: 'décidé', raison: 'lmnp - achat BUT Clairmont' }, noms, biensDe), 'Clairmont');
  assert.equal(BR.bienDuMouvement({ statut: 'justifié', justif: '116-Compta/LMNP31/Beauval/facture.pdf' }, noms, biensDe), 'Beauval');
  assert.equal(BR.bienDuMouvement({ statut: 'justifié', justif: '111-Beauval - Rue/3 - Factures/f.pdf' }, noms, biensDe), 'Beauval');
  assert.equal(BR.bienDuMouvement({ statut: 'sans facture', compte: 'ATT' }, noms, biensDe), 'Clairmont');
  assert.equal(BR.bienDuMouvement({ statut: 'décidé', raison: 'lmnp - achat Bricorama' }, noms, biensDe), null);
});

test('mouvement sans bien dit : total incomplet, alerte « Location meublée »', () => {
  const r = calcul([], [D('2031-02-25', 100.49, 'CB BRICO', { statut: 'décidé', raison: 'lmnp - achat Bricorama' })]);
  assert.equal(r.total.complet, false);
  assert.ok(r.alertes.some((a) => /^Location meublée : 1 mouvement de banque hors de la trésorerie/.test(a.texte)));
});

test('crédits d’un payeur de loyers non reliés : observés (doute), sans effet sur « complet »', () => {
  const r0 = cashflowLMNP({ biensCompte: [], an: 2031, aujourdhui: '2031-12-02', biens: [{ nom: 'Beauval', lignesRecettes: [], lignesCharges: [] }], config: [{ nomCourt: 'Beauval', prets: [] }], pointage: { lignes: [], entrees: [], releves: LUS }, regles: [] });
  const avant = r0.total.complet;
  const ent = [{ date: '2031-03-02', montant: 412.5, sens: 'credit', libelle: 'VIR RECU DE: Booking.com', compte: 'CPT' }, { date: '2031-03-03', montant: 50, sens: 'credit', libelle: 'VIR entre tes comptes Booking', compte: 'CPT' }];
  const r = BR.appliquerBanqueReliee(r0, BR.mouvementsNonRelies({ an: 2031, moisMax: r0.dernierMoisClos, pointage: { lignes: [], entrees: ent }, reliees: r0.banqueReliee, noms, biensDe, regles: REGLES }));
  assert.equal(r.banqueNonReliee.creditsObserves.length, 1, 'virement entre comptes écarté');
  assert.equal(r.total.complet, avant);
  assert.ok(r.doutes.some((d) => /1 crédit de banque de la location à relier/.test(d.texte)));
});

test('année d’un autre exercice et mois pas encore clos : ignorés', () => {
  const r = calcul([], [D('2030-12-30', 10, 'CB'), D('2031-12-01', 10, 'CB')]);
  assert.equal(r.banqueNonReliee.lignes.length, 0);
});

test('aucun nom de banque, de bien ni de gestionnaire dans le module (règles lues dans config/lmnp.json)', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../api/_compta_banque_reliee.js', import.meta.url), 'utf8').split('\n').filter((l) => !/^\s*\/\//.test(l) && !/^\s*\*/.test(l)).join('\n');
  for (const mot of ['Cleerz', 'Booking', 'Airbnb', 'Courbevoie', 'Arles', 'BRED', 'LCL', 'Crédit Agricole', 'Société Générale', 'bunq']) assert.ok(!src.includes(mot), mot);
});

// Relecture D400 (17/12) : GRAVE 1 achats à amortir, MOYEN 2 mois pas compté, MOYEN 3 mouvement pris deux fois, MOYEN 4 année close.
test('relecture GRAVE 1 : achat à amortir compté = son débit (même montant TTC au centime, à 45 jours, un seul) n’est pas « hors des totaux »', () => {
  const lignes = [D('2031-05-12', 899, 'CB MEUBLES'), D('2031-05-20', 120, 'CB AUTRE')];
  const cf = cashflowLMNP({ biensCompte: [], an: 2031, aujourdhui: '2031-12-02', biens: [{ nom: 'Beauval', lignesRecettes: [], lignesCharges: [] }],
    acquisitions: [{ bien: 'Beauval', date: '2031-05-10', objet: 'canapé', montant: 89900 }], config: [{ nomCourt: 'Beauval', prets: [] }], pointage: { lignes, entrees: [], releves: LUS }, regles: [] });
  const r = BR.appliquerBanqueReliee(cf, BR.mouvementsNonRelies({ an: 2031, moisMax: cf.dernierMoisClos, pointage: { lignes }, reliees: cf.banqueReliee, noms, biensDe, regles: REGLES }));
  assert.deepEqual(r.banqueNonReliee.lignes.map((x) => x.montant), [12000], 'seul le débit sans ligne reste listé');
});

test('relecture MOYEN 2 : charge d’un mois pas encore compté (après le dernier mois clos) = son débit n’est pas dit « compté »', () => {
  const lignes = [D('2031-12-03', 40, 'CB MAGASIN')];
  const cf = cashflowLMNP({ biensCompte: [], an: 2031, aujourdhui: '2031-12-02', moisMax: 11, biens: [{ nom: 'Beauval', lignesRecettes: [], lignesCharges: [C('2031-12-02', 4000, 'Magasin')] }], config: [{ nomCourt: 'Beauval', prets: [] }], pointage: { lignes, entrees: [], releves: LUS }, regles: [] });
  assert.deepEqual(cf.banqueReliee, [], 'décembre hors du chiffre : rien relié');
});

test('relecture MOYEN 3 : un même débit pris par deux lignes n’est compté qu’une fois (son jumeau reste listé)', () => {
  const r = calcul([C('2031-03-05', 2972, 'Magasin', 'achat'), C('2031-03-05', 2972, 'Magasin', 'achat')], [D('2031-03-18', 29.72, 'CB MAGASIN'), D('2031-03-18', 29.72, 'CB MAGASIN'), D('2031-03-19', 99, 'VIR GESTION')]);
  const n = r.banqueReliee.reduce((a, [, k]) => a + k, 0);
  assert.ok(n <= 2, 'au plus un compte par débit lu');
  assert.ok(r.banqueNonReliee.lignes.some((x) => x.montant === 9900));
});

test('relecture MOYEN 4 : année close = contrôle banque → trésorerie jamais appliqué (chiffres figés)', async () => {
  const { photo } = await import('../api/_compta_etat.js');
  const ce = { cleCopie: (...a) => a.join('|'), copieLue: async () => null, copieGardee: async () => {} };
  const chiffres = async () => ({ an: 2031, maj: 'm', registre: 'r', biens: [{ nom: 'Beauval', recettes: 0, charges: 0, amort: 0, apresAmort: 0, lignesRecettes: [], lignesCharges: [] }], total: { recettes: 0, charges: 0, avantAmort: 0, amort: 0 }, erreurs: [], acquisitions: [] });
  const pointage = async () => ({ lignes: [D('2031-01-19', 682.30, 'VIR EMIS POUR: Conciergerie')], entrees: [], releves: LUS });
  const deps = { ce, chiffres, pointage, rendezVous: async () => ({ agenda: 'ok', evenements: [] }), at: 'j', chiffresN1: async () => null, regles: async () => [], releves: async () => null, fiches: async () => null, auj: '2031-12-02', configLmnp: { premiereAnnee: 2031, biens: [{ type: 'bien', nomCourt: 'Beauval', prets: [] }] }, calendrier: { echeances: () => ({ echeances: [] }) } };
  const close = await photo('lmnp', new URLSearchParams('an=2031'), null, { ...deps, closes: { 2031: 'x' } });
  assert.equal(close.cashflow.banqueNonReliee, undefined, 'année close : rien appliqué');
  const ouverte = await photo('lmnp', new URLSearchParams('an=2031'), null, { ...deps, closes: {} });
  assert.ok(ouverte.cashflow.banqueNonReliee && ouverte.cashflow.banqueNonReliee.lignes.length === 1, 'année ouverte : le débit est listé');
});
