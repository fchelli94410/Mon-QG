// Lot veille-cloture-3 (étape 77) : achats de carte de l'exercice clos débités en janvier (compta/preuves/veille-cloture.js).
// Essais écrits AVANT le code, un par cas de la fiche docs/lancements/LOT-veille-cloture-3.json. Données INVENTÉES (dépôt public) :
// exercice 2030, banques, comptes, vendeurs et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { veilleCloture, signalAchatsDecembre, erreursReglesVeille } from '../compta/preuves/veille-cloture.js';
import { NORMAL_EN_COURS } from '../compta/preuves/dette-carte.js';
import { VERSION_LECTEUR } from '../compta/preuves/releves.js';
import { VERSION_RELEVES, REGLES_JEU_RELEVES } from '../compta/faits/releves.js';

const AN = 2030; // inventé
const REGLES = {
  version: 'veille-cloture-1',
  interets: '^\\[date imprimée : \\d{2}/\\d{2}/\\d{4}\\] \\| INTERETS DEBITEURS\\b',
  banques: {
    BQA: { carte: 'jour-imprime', forme_carte: '^CARTE (?<j>\\d{2})/(?<m>\\d{2})(?:/(?<a>\\d{2}|\\d{4}))? ', dates: '(?<!\\d)\\d{2}/\\d{2}(?:/\\d{2}(?:\\d{2})?)?(?!\\d)', pas_carte: ['^VIR ', '^PRLV CARTE DIFFEREE '], frais_change: ['^FRAIS DEVISE '] },
    BQB: { carte: 'jour-non-imprime', pas_carte: ['^VIR '], frais_change: [] },
    BQC: { carte: 'sans-carte', forme_carte: '(?:^|\\s)CB\\s', pas_carte: ['^PRLV '], frais_change: [] }
  }
};
const releve = (/** @type {string} */ e, du = '2031-01-01', au = '2031-01-31', operations = 0) => ({ doc: `x:${e}`, du, au, equilibre: true, operations });
const jeu = (/** @type {any[]} */ comptes, aProuver = /** @type {any[]} */ ([])) => ({ version_code: VERSION_RELEVES, regles_jeu: REGLES_JEU_RELEVES, comptes, docs: [], a_prouver: aProuver });
const cpt = (/** @type {string} */ compte, /** @type {string} */ banque, /** @type {any[]} */ releves) => ({ compte, banque, chaine: true, debut_couvert: true, fin_couverte: true, releves, cartes: [] });
let rangs = 0;
/** ligne du journal de banque : montant en centimes, débit négatif */
const ligne = (/** @type {string} */ libelle, /** @type {number} */ montant, date_op = '2031-01-05', releveE = 'e1', compte = 'cpt-a') => ({ id: `l${++rangs}`, releve: releveE, rang: 0, version_lecteur: VERSION_LECTEUR, compte, date_op, montant, libelle });
const facture = (/** @type {string} */ cle, /** @type {string} */ vendeur, /** @type {number} */ montant, /** @type {string} */ date, plus = {}) => ({ cle, type: 'facture', vendeur, montant, montant_verifie: true, devise: 'EUR', date, ...plus });

/** situation couverte : un compte BQA, un relevé de janvier ; les lignes reçoivent leurs rangs et le relevé son nombre d'opérations */
function situation(/** @type {any[]} */ lignes, plus = /** @type {any} */ ({})) {
  const parReleve = new Map();
  for (const l of lignes) { const n = (parReleve.get(l.releve) || 0) + 1; parReleve.set(l.releve, n); if (!l.rang) l.rang = n; }
  const suivant = plus.suivant || jeu([cpt('cpt-a', 'BQA', [releve('e1', '2031-01-01', '2031-01-31', parReleve.get('e1') || 0)])]);
  const clos = plus.clos || jeu([cpt('cpt-a', 'BQA', [releve('e0', '2030-12-01', '2030-12-31', 0)])]);
  return {
    aujourdhui: '2031-03-01', regles: REGLES, entite: 'LMNP',
    comptes: [{ id: 'cpt-a', banque: 'BQA', entites: ['LMNP'], debut: '2030-01-01', fin: null }],
    clos, suivant, lignes, pieces: { clos: [], suivant: [] }, liens: [], detteCarte: { an: AN, etat: 'sans-carte', comptes: [] }, ...plus
  };
}
const op = (/** @type {any} */ r, i = 0) => r.operations[i];

test('cas 1 : débit de janvier imprimé 31/12, une facture de l\'exercice au centime : facture-de-l-exercice, à prouver, citée', () => {
  const r = veilleCloture(AN, { ...situation([ligne('CARTE 31/12 LOCATOUT PARIS', -4200)]), pieces: { clos: [facture('f1#1', 'Locatout SAS', 4200, '2030-12-31')], suivant: [] } });
  assert.equal(r.etat, 'lu');
  assert.equal(r.operations.length, 1);
  assert.equal(op(r).statut, 'facture-de-l-exercice');
  assert.equal(op(r).a_prouver, true);
  assert.deepEqual(op(r).pieces, ['f1#1']);
  assert.equal(op(r).date, '2030-12-31');
  assert.equal(r.nombre_a_prouver, 1);
});

test('cas 2 : facture datée du 2 janvier suivant : facture-annee-suivante, citée', () => {
  const r = veilleCloture(AN, { ...situation([ligne('CARTE 31/12 LOCATOUT', -4200)]), pieces: { clos: [], suivant: [facture('f2#1', 'Locatout', 4200, '2031-01-02')] } });
  assert.equal(op(r).statut, 'facture-annee-suivante');
  assert.deepEqual(op(r).pieces, ['f2#1']);
});

test('cas 3 : débit égal à la somme de deux factures : a-prouver, les deux citées, aucune somme devinée', () => {
  const r = veilleCloture(AN, { ...situation([ligne('CARTE 30/12 LOCATOUT', -5000)]), pieces: { clos: [], suivant: [facture('f3#1', 'Locatout', 2000, '2031-01-03'), facture('f3#2', 'Locatout', 3000, '2031-01-04')] } });
  assert.equal(op(r).statut, 'a-prouver');
  assert.deepEqual(op(r).pieces, ['f3#1', 'f3#2']);
});

test('cas 4 : aucune facture parmi les pièces : aucune-facture-trouvee ; pièce illisible, non vérifiée ou autre devise : a-prouver', () => {
  const s = situation([ligne('CARTE 31/12 LOCATOUT', -4200)]);
  assert.equal(op(veilleCloture(AN, s)).statut, 'aucune-facture-trouvee');
  for (const p of [facture('f4#1', 'Locatout', null, '2030-12-30'), facture('f4#2', 'Locatout', 4200, '2030-12-30', { montant_verifie: false }), facture('f4#3', 'Locatout', 4200, '2030-12-30', { devise: 'USD' }), facture('f4#4', 'Locatout', 4200, '2030-12-30', { devise: null })]) {
    const r = veilleCloture(AN, { ...situation([ligne('CARTE 31/12 LOCATOUT', -4200)]), pieces: { clos: [p], suivant: [] } });
    assert.equal(op(r).statut, 'a-prouver', p.cle);
    assert.deepEqual(op(r).pieces, [p.cle]);
  }
});

test('cas 5 : facture candidate : montant seul jamais suffisant, pièce déjà reliée ailleurs ou liens non lus = a-prouver', () => {
  const sansMot = veilleCloture(AN, { ...situation([ligne('CARTE 31/12 LOCATOUT', -4200)]), pieces: { clos: [facture('f5#1', 'Quincaillerie Durand', 4200, '2030-12-31')], suivant: [] } });
  assert.equal(op(sansMot).statut, 'aucune-facture-trouvee');
  assert.deepEqual(op(sansMot).pieces, []);
  const s = situation([ligne('CARTE 31/12 LOCATOUT', -4200)]);
  const reliee = veilleCloture(AN, { ...s, pieces: { clos: [facture('f5#2', 'Locatout', 4200, '2030-12-31')], suivant: [] }, liens: [{ piece: 'f5#2', ligne: 'autre-ligne' }] });
  assert.equal(op(reliee).statut, 'a-prouver');
  const memeLigne = veilleCloture(AN, { ...s, pieces: { clos: [facture('f5#2', 'Locatout', 4200, '2030-12-31')], suivant: [] }, liens: [{ piece: 'f5#2', ligne: s.lignes[0].id }] });
  assert.equal(op(memeLigne).statut, 'facture-de-l-exercice');
  const nonRelie = veilleCloture(AN, { ...s, pieces: { clos: [facture('f5#2', 'Locatout', 4200, '2030-12-31')], suivant: [] }, liens: [{ piece: 'f5#2', ligne: null, raison: 'aucune ligne' }] });
  assert.equal(op(nonRelie).statut, 'facture-de-l-exercice', 'lien sans ligne = pièce non reliée');
  const memeLigneNombre = veilleCloture(AN, { ...s, lignes: s.lignes.map((/** @type {any} */ l) => ({ ...l, id: 77 })), pieces: { clos: [facture('f5#2', 'Locatout', 4200, '2030-12-31')], suivant: [] }, liens: [{ piece: 'f5#2', ligne: '77' }] });
  assert.equal(op(memeLigneNombre).statut, 'facture-de-l-exercice', 'identifiant de ligne comparé en texte');
  const sansLiens = veilleCloture(AN, { ...s, pieces: { clos: [facture('f5#2', 'Locatout', 4200, '2030-12-31')], suivant: [] }, liens: null });
  assert.equal(op(sansLiens).statut, 'a-prouver');
  assert.match(op(sansLiens).raison, /liens non lus/);
  const ticket = veilleCloture(AN, { ...s, pieces: { clos: [{ ...facture('f5#3', 'Locatout', 4200, '2030-12-31'), type: 'ticket' }], suivant: [] } });
  assert.equal(op(ticket).statut, 'facture-de-l-exercice');
});

test('cas 6 : deux candidates ou deux débits pour une facture : a-prouver, tout cité ; pièce hors fenêtre jamais citée', () => {
  const deux = veilleCloture(AN, { ...situation([ligne('CARTE 31/12 LOCATOUT', -4200)]), pieces: { clos: [facture('f6#1', 'Locatout', 4200, '2030-12-30')], suivant: [facture('f6#2', 'Locatout', 4200, '2031-01-02')] } });
  assert.equal(op(deux).statut, 'a-prouver');
  assert.deepEqual(op(deux).pieces, ['f6#1', 'f6#2']);
  const deuxDebits = veilleCloture(AN, { ...situation([ligne('CARTE 31/12 LOCATOUT', -4200), ligne('CARTE 30/12 LOCATOUT', -4200)]), pieces: { clos: [facture('f6#3', 'Locatout', 4200, '2030-12-30')], suivant: [] } });
  assert.deepEqual(deuxDebits.operations.map((/** @type {any} */ o) => o.statut), ['a-prouver', 'a-prouver']);
  assert.deepEqual(deuxDebits.operations.map((/** @type {any} */ o) => o.pieces), [['f6#3'], ['f6#3']]);
  const vieille = veilleCloture(AN, { ...situation([ligne('CARTE 31/12 LOCATOUT', -4200)]), pieces: { clos: [facture('f6#4', 'Locatout', 4200, '2030-12-20'), facture('f6#5', 'Locatout', 4200, '2031-01-11')], suivant: [] } });
  assert.equal(op(vieille).statut, 'aucune-facture-trouvee');
  assert.deepEqual(op(vieille).pieces, []);
});

test('cas 7 : date sans année = règle du lecteur ; année imprimée prime ; 31/02 ou plus de 31 jours avant le débit = a-prouver', () => {
  const sans = veilleCloture(AN, situation([ligne('CARTE 31/12 LOCATOUT', -4200, '2031-01-03')]));
  assert.equal(op(sans).date, '2030-12-31');
  assert.equal(op(sans).annee, 'regle-du-lecteur');
  const avec = veilleCloture(AN, situation([ligne('CARTE 31/12/30 LOCATOUT', -4200, '2031-01-03')]));
  assert.equal(op(avec).date, '2030-12-31');
  assert.equal(op(avec).annee, 'imprimee');
  for (const lib of ['CARTE 31/02 LOCATOUT', 'CARTE 25/11 LOCATOUT']) {
    const r = veilleCloture(AN, situation([ligne(lib, -4200, '2031-01-03')]));
    assert.equal(op(r).statut, 'a-prouver', lib);
    assert.equal(op(r).date, null, lib);
  }
});

test('cas 8 : autres formes de date, deux dates, libellé sans date (compte « jour imprimé ») : a-prouver, rien ne disparaît', () => {
  for (const lib of ['CARTE 3112 LOCATOUT', 'CARTE 31.12 LOCATOUT', 'CARTE 31DEC LOCATOUT', 'CARTE 31/12 LOCATOUT 30/12', 'PAIEMENT LOCATOUT', 'CARTE']) {
    const r = veilleCloture(AN, situation([ligne(lib, -4200)]));
    assert.equal(r.operations.length, 1, lib);
    assert.equal(op(r).statut, 'a-prouver', lib);
  }
  const janvier = veilleCloture(AN, situation([ligne('CARTE 04/01 LOCATOUT', -4200)]));
  assert.equal(janvier.operations.length, 0);
  assert.equal(janvier.etat, 'lu');
});

test('cas 9 : avoir de carte imprimé en décembre, reçu en janvier : listé, sens crédit, a-prouver', () => {
  const r = veilleCloture(AN, situation([ligne('CARTE 30/12 LOCATOUT', 1500)]));
  assert.equal(op(r).sens, 'credit');
  assert.ok(['a-prouver', 'aucune-facture-trouvee'].includes(op(r).statut));
  assert.equal(op(r).a_prouver, true);
});

test('cas 10 : intérêts débiteurs préfixés par releves.js : comptés à part, et gardés en opération à prouver (lot achats-decembre-carte-1)', () => {
  const r = veilleCloture(AN, situation([ligne('[date imprimée : 31/12/2030] | INTERETS DEBITEURS AU 31 12 30', -300, '2031-01-01')]));
  assert.deepEqual(r.operations.map((o) => [o.motif, o.statut]), [['interets', 'a-prouver']]);
  assert.equal(r.interets, 1);
});

test('cas 11 : prélèvement ou virement reconnu « pas une carte » : non listé ; forme non reconnue : listée', () => {
  const r = veilleCloture(AN, situation([ligne('VIR LOYER DECEMBRE 31/12', -90000), ligne('ECHEANCE PRET 12/2030', -50000)]));
  assert.equal(r.operations.length, 1);
  assert.equal(op(r).statut, 'a-prouver');
});

test('cas 12 : compte « jour non imprimé » : tout débit et crédit de janvier non reconnu est listé', () => {
  const s = situation([ligne('LOCATOUT', -4200, '2031-01-02', 'b1', 'cpt-b'), ligne('BOULANGERIE', -300, '2031-01-20', 'b1', 'cpt-b'), ligne('VIR EPARGNE', 10000, '2031-01-21', 'b1', 'cpt-b')], {
    suivant: jeu([cpt('cpt-b', 'BQB', [releve('b1', '2031-01-01', '2031-01-31', 3)])]), clos: jeu([cpt('cpt-b', 'BQB', [releve('b0', '2030-12-01', '2030-12-31', 0)])])
  });
  const r = veilleCloture(AN, { ...s, comptes: [{ id: 'cpt-b', banque: 'BQB', entites: ['LMNP'], debut: '2030-01-01', fin: null }] });
  assert.equal(r.etat, 'lu');
  assert.equal(r.operations.length, 2);
  assert.ok(r.operations.every((/** @type {any} */ o) => o.statut === 'a-prouver' && o.date === null));
});

test('cas 13 : sans-carte qui montre une carte, banque absente des réglages, compte des lignes absent des comptes suivis : inconnu, nommé', () => {
  const base = (/** @type {any[]} */ lignes, banque = 'BQC') => {
    const s = situation(lignes, { suivant: jeu([cpt('cpt-c', banque, [releve('c1', '2031-01-01', '2031-01-31', lignes.length)])]), clos: jeu([cpt('cpt-c', banque, [releve('c0', '2030-12-01', '2030-12-31')])]) });
    return { ...s, comptes: [{ id: 'cpt-c', banque, entites: ['LMNP'], debut: '2030-01-01', fin: null }] };
  };
  const carte = veilleCloture(AN, base([ligne('PAIEMENT CB LOCATOUT', -4200, '2031-01-05', 'c1', 'cpt-c')]));
  assert.equal(carte.etat, 'inconnu');
  assert.equal(carte.comptes[0].etat, 'inconnu');
  assert.equal(carte.comptes[0].compte, 'cpt-c');
  const prlv = veilleCloture(AN, base([ligne('PRLV ASSURANCE', -4200, '2031-01-05', 'c1', 'cpt-c')]));
  assert.equal(prlv.etat, 'lu');
  const sansRegle = veilleCloture(AN, base([], 'BQZ'));
  assert.equal(sansRegle.etat, 'inconnu');
  assert.match(sansRegle.comptes[0].raisons.join(' '), /réglages/);
  const s = situation([ligne('CARTE 04/01 X', -100)]);
  s.lignes.push({ ...ligne('CARTE 04/01 X', -100), compte: 'cpt-inconnu', rang: 2 });
  s.suivant.comptes[0].releves[0].operations = 2;
  const r = veilleCloture(AN, s);
  assert.equal(r.etat, 'inconnu');
  assert.match(r.raisons.join(' '), /cpt-inconnu/);
});

test('cas 14 : couverture de janvier incomplète ou relevé de janvier à prouver : inconnu ; NORMAL_EN_COURS admis seulement en raison du compte de l\'année suivante', () => {
  const lignes = () => [ligne('CARTE 04/01 X', -100)];
  const avec = (/** @type {any} */ m) => { const s = situation(lignes()); m(s); return veilleCloture(AN, s); };
  assert.equal(avec((/** @type {any} */ s) => { s.suivant.comptes[0].releves = []; }).etat, 'inconnu');
  assert.equal(avec((/** @type {any} */ s) => { s.suivant.comptes[0].releves[0].au = '2031-01-30'; }).etat, 'inconnu');
  assert.equal(avec((/** @type {any} */ s) => { s.suivant.comptes[0].releves[0].du = '2031-01-03'; }).etat, 'inconnu');
  assert.equal(avec((/** @type {any} */ s) => { s.suivant.comptes[0].releves[0].equilibre = null; }).etat, 'inconnu');
  assert.equal(avec((/** @type {any} */ s) => { s.suivant.comptes[0].chaine = false; }).etat, 'inconnu');
  // trou : deux relevés de janvier qui ne se suivent pas
  const trou = situation([ligne('CARTE 04/01 X', -100), ligne('CARTE 20/01 X', -100, '2031-01-20', 'e2')]);
  trou.suivant.comptes[0].releves = [releve('e1', '2031-01-01', '2031-01-10', 1), releve('e2', '2031-01-15', '2031-01-31', 1)];
  assert.equal(veilleCloture(AN, trou).etat, 'inconnu');
  const suite = situation([ligne('CARTE 04/01 X', -100), ligne('CARTE 20/01 X', -100, '2031-01-20', 'e2')]);
  suite.suivant.comptes[0].releves = [releve('e1', '2031-01-01', '2031-01-14', 1), releve('e2', '2031-01-15', '2031-01-31', 1)];
  assert.equal(veilleCloture(AN, suite).etat, 'lu');
  for (const raison of NORMAL_EN_COURS) {
    assert.equal(avec((/** @type {any} */ s) => { s.suivant.a_prouver = [{ compte: 'cpt-a', doc: null, raison }]; }).etat, 'lu', raison);
    assert.equal(avec((/** @type {any} */ s) => { s.suivant.a_prouver = [{ compte: 'cpt-a', doc: 'x:e1', raison }]; }).etat, 'inconnu', `nommé : ${raison}`);
  }
  assert.equal(avec((/** @type {any} */ s) => { s.suivant.a_prouver = [{ compte: 'cpt-a', doc: 'x:e1', raison: 'lignes du journal de banque incomplètes' }]; }).etat, 'inconnu');
  assert.equal(avec((/** @type {any} */ s) => { s.suivant.a_prouver = [{ compte: 'cpt-a', doc: null, raison: 'soldes non enchaînés (relevés x)' }]; }).etat, 'inconnu');
  assert.equal(avec((/** @type {any} */ s) => { s.suivant.a_prouver = [{ compte: 'cpt-a', doc: 'x:juin', raison: 'soldes imprimés incohérents' }]; }).etat, 'lu');
  assert.equal(avec((/** @type {any} */ s) => { s.suivant.a_prouver = [{ compte: 'autre', doc: null, raison: 'début d\'année non couvert' }]; }).etat, 'lu');
});

test('cas 15 : lignes vides, tronquées, rang manquant, autre version du lecteur ou du jeu : inconnu, relevé nommé', () => {
  const avec = (/** @type {any} */ m) => { const s = situation([ligne('CARTE 04/01 X', -100), ligne('CARTE 05/01 X', -100)]); m(s); return veilleCloture(AN, s); };
  const vide = avec((/** @type {any} */ s) => { s.lignes = []; });
  assert.equal(vide.etat, 'inconnu');
  assert.match(vide.comptes[0].raisons.join(' '), /e1/);
  assert.equal(avec((/** @type {any} */ s) => { s.lignes.pop(); }).etat, 'inconnu');
  assert.equal(avec((/** @type {any} */ s) => { s.lignes[1].rang = 3; }).etat, 'inconnu');
  assert.equal(avec((/** @type {any} */ s) => { s.lignes[0].version_lecteur = 'releves-0'; }).etat, 'inconnu');
  assert.equal(avec((/** @type {any} */ s) => { s.suivant.version_code = 'autre'; }).etat, 'inconnu');
  assert.equal(avec((/** @type {any} */ s) => { s.clos.regles_jeu = 'autre'; }).etat, 'inconnu');
  assert.equal(avec((/** @type {any} */ s) => { s.lignes[0].montant = 1.5; }).etat, 'inconnu');
  assert.equal(avec(() => {}).etat, 'lu');
});

test('cas 16 : compte ouvert après le 31/12 ou fermé avant le 1er janvier : hors du contrôle, dit', () => {
  for (const dates of [{ debut: '2031-02-01', fin: null }, { debut: '2029-01-01', fin: '2030-11-30' }]) {
    const s = situation([ligne('CARTE 04/01 X', -100)]);
    s.comptes.push({ id: 'cpt-z', banque: 'BQA', entites: ['LMNP'], ...dates });
    const r = veilleCloture(AN, s);
    assert.equal(r.etat, 'lu');
    assert.equal(r.comptes.find((/** @type {any} */ c) => c.compte === 'cpt-z').etat, 'hors-controle');
  }
  const autreEntite = situation([ligne('CARTE 04/01 X', -100)]);
  autreEntite.comptes.push({ id: 'cpt-perso', banque: 'BQZ', entites: ['perso'], debut: '2030-01-01', fin: null });
  assert.equal(veilleCloture(AN, autreEntite).etat, 'lu');
});

test('cas 17 : appelé avant le 31/01 suivant ou avant la fin de l\'exercice : inconnu, jamais lu', () => {
  for (const jour of ['2030-12-15', '2031-01-15', '2031-01-31']) {
    const r = veilleCloture(AN, { ...situation([]), aujourdhui: jour });
    assert.equal(r.etat, 'inconnu', jour);
  }
  assert.match(veilleCloture(AN, { ...situation([]), aujourdhui: '2031-01-15' }).raisons.join(' '), /janvier pas fini/);
});

test('cas 18 : la réponse dit la période réellement lue ; une ligne de février n\'est pas lue', () => {
  const s = situation([ligne('CARTE 04/01 X', -100), ligne('CARTE 31/12 X', -100, '2031-02-02')]);
  s.suivant.comptes[0].releves[0].au = '2031-02-05';
  const r = veilleCloture(AN, s);
  assert.deepEqual(r.periode, { du: '2031-01-01', au: '2031-01-31' });
  assert.equal(r.operations.length, 0);
});

test('cas 19 et 23 : carte à débit différé reprise de dette-carte.js, jamais rejugée ; prélèvement mensuel non listé deux fois', () => {
  const s = situation([ligne('PRLV CARTE DIFFEREE JANVIER', -9000)]);
  for (const d of [null, undefined, { an: AN, etat: 'inconnue', comptes: [] }, { an: AN + 1, etat: 'nulle', comptes: [] }, 'illisible']) assert.equal(veilleCloture(AN, { ...s, detteCarte: d }).etat, 'inconnu', JSON.stringify(d));
  assert.equal(veilleCloture(AN, { ...s, detteCarte: { an: AN, etat: 'nulle', comptes: [] } }).etat, 'lu');
  const ecrire = veilleCloture(AN, { ...s, detteCarte: { an: AN, etat: 'a-ecrire', comptes: [{ compte: 'cpt-a', etat: 'a-ecrire', achats: [{ fait: 'fa1', date: '2030-12-28', page: 1, preleve_le: '2031-01-06' }, { fait: 'fa2', date: '2030-12-30', page: 1, preleve_le: '2031-01-06' }] }] } });
  assert.equal(ecrire.etat, 'lu');
  assert.equal(ecrire.operations.length, 2);
  assert.ok(ecrire.operations.every((/** @type {any} */ o) => o.source === 'dette-carte' && o.statut === 'a-prouver'));
  assert.equal(ecrire.nombre_a_prouver, 2);
});

test('cas 20 et 22 : aucune charge, aucun montant, libellé ni vendeur dans la réponse', () => {
  const r = veilleCloture(AN, { ...situation([ligne('CARTE 31/12 LOCATOUT', -4242)]), pieces: { clos: [facture('f20#1', 'Locatout', 4242, '2030-12-31')], suivant: [] } });
  const texte = JSON.stringify(r);
  for (const prive of ['4242', 'LOCATOUT', 'Locatout']) assert.ok(!texte.includes(prive), prive);
  assert.ok(!('charges' in r) && !('ecritures' in r));
});

test('cas 21 : contrat du branchement signalAchatsDecembre, quatre combinaisons', () => {
  assert.deepEqual(signalAchatsDecembre('inconnu', 0), { code: 'achats-de-decembre-non-lus' });
  assert.deepEqual(signalAchatsDecembre('lu', 3), { code: 'achats-de-decembre-a-prouver', nombre: 3 });
  assert.equal(signalAchatsDecembre('lu', 0), null);
  for (const [e, n] of [[undefined, undefined], ['lu', -1], ['lu', 1.5], ['lu', '2'], ['autre', 0]]) assert.deepEqual(signalAchatsDecembre(/** @type {any} */ (e), /** @type {any} */ (n)), { code: 'achats-de-decembre-non-lus' });
  const r = veilleCloture(AN, situation([ligne('CARTE 31/12 X', -100)]));
  assert.deepEqual(signalAchatsDecembre(r.etat, r.nombre_a_prouver), { code: 'achats-de-decembre-a-prouver', nombre: 1 });
});

test('cas 24 : pièce du même vendeur dans la fenêtre, montant différent : a-prouver, citée', () => {
  const r = veilleCloture(AN, { ...situation([ligne('CARTE 31/12 LOCATOUT', -4200)]), pieces: { clos: [facture('f24#1', 'Locatout', 4300, '2030-12-29')], suivant: [] } });
  assert.equal(op(r).statut, 'a-prouver');
  assert.deepEqual(op(r).pieces, ['f24#1']);
});

test('cas 25 : pièces non fournies, date du jour, exercice ou réglages illisibles : inconnu, jamais aucune-facture-trouvee', () => {
  const s = situation([ligne('CARTE 31/12 LOCATOUT', -4200)]);
  for (const pieces of [null, { clos: [], suivant: null }, { clos: null, suivant: [] }]) {
    const r = veilleCloture(AN, { ...s, pieces });
    assert.equal(r.etat, 'inconnu');
    assert.ok(!r.operations.some((/** @type {any} */ o) => o.statut === 'aucune-facture-trouvee'));
  }
  assert.equal(veilleCloture(AN, { ...s, aujourdhui: '2031-13-01' }).etat, 'inconnu');
  assert.equal(veilleCloture(/** @type {any} */ ('2030'), s).etat, 'inconnu');
  assert.equal(veilleCloture(AN, { ...s, regles: { ...REGLES, banques: { BQA: { carte: 'peut-etre' } } } }).etat, 'inconnu');
  assert.equal(veilleCloture(AN, { ...s, regles: { ...REGLES, interets: '(' } }).etat, 'inconnu');
  assert.equal(veilleCloture(AN, /** @type {any} */ (null)).etat, 'inconnu');
});

test('cas 26 : relevé à cheval rangé dans le jeu de l\'exercice clos : pris une fois, lignes de janvier lues ; jeu clos absent = inconnu', () => {
  const lignes = [ligne('CARTE 20/12 X', -100, '2030-12-20', 'ch'), ligne('CARTE 31/12 X', -100, '2031-01-03', 'ch'), ligne('CARTE 31/12 Y', -100, '2031-01-20', 'e2')];
  const cheval = releve('ch', '2030-12-15', '2031-01-14', 2);
  const s = situation(lignes, { clos: jeu([cpt('cpt-a', 'BQA', [cheval])]), suivant: jeu([cpt('cpt-a', 'BQA', [cheval, releve('e2', '2031-01-15', '2031-01-31', 1)])]) });
  const r = veilleCloture(AN, s);
  assert.equal(r.etat, 'lu');
  assert.equal(r.operations.length, 2);
  const sansClos = veilleCloture(AN, { ...situation(lignes, { suivant: jeu([cpt('cpt-a', 'BQA', [releve('e2', '2031-01-15', '2031-01-31', 1)])]) }), clos: null });
  assert.equal(sansClos.etat, 'inconnu');
  assert.equal(sansClos.comptes[0].compte, 'cpt-a');
  const raisonClos = situation(lignes, { clos: jeu([cpt('cpt-a', 'BQA', [cheval])], [{ compte: 'cpt-a', doc: null, raison: NORMAL_EN_COURS.values().next().value }]), suivant: jeu([cpt('cpt-a', 'BQA', [releve('e2', '2031-01-15', '2031-01-31', 1)])]) });
  assert.equal(veilleCloture(AN, raisonClos).etat, 'inconnu');
});

test('cas 27 : même ligne sous deux version_code (même relevé, même rang) : inconnu, jamais comptée deux fois', () => {
  const s = situation([ligne('CARTE 31/12 X', -100)]);
  s.lignes.push({ ...s.lignes[0], id: 'double' });
  s.suivant.comptes[0].releves[0].operations = 2;
  const r = veilleCloture(AN, s);
  assert.equal(r.etat, 'inconnu');
  assert.match(r.comptes[0].raisons.join(' '), /e1/);
});

test('cas 28 : achat en devise et frais de change sur une ligne à part : les deux listés a-prouver, aucun montant converti', () => {
  const r = veilleCloture(AN, situation([ligne('CARTE 30/12 SHOP LTD 12,00 USD', -1150), ligne('FRAIS DEVISE CARTE 30/12', -35)]));
  assert.equal(r.operations.length, 2);
  assert.ok(r.operations.every((/** @type {any} */ o) => o.a_prouver));
  assert.equal(r.operations[1].motif, 'frais-de-change');
});

test('cas 29 : ligne dont le relevé est absent des deux jeux, ou sans relevé : inconnu, nommé', () => {
  for (const rel of ['zz9', '', null]) {
    const s = situation([ligne('CARTE 04/01 X', -100)]);
    s.lignes.push({ ...ligne('CARTE 04/01 X', -100), releve: rel, rang: 1 });
    const r = veilleCloture(AN, s);
    assert.equal(r.etat, 'inconnu', String(rel));
    assert.match(r.raisons.join(' '), /relevé/);
  }
});

test('réglages réels : config/veille-cloture.json lisible, banques des comptes suivis LMNP toutes réglées', () => {
  const cfg = JSON.parse(readFileSync(new URL('../config/veille-cloture.json', import.meta.url), 'utf8'));
  assert.deepEqual(erreursReglesVeille(cfg), []);
  const suivis = JSON.parse(readFileSync(new URL('../config/comptes-suivis.json', import.meta.url), 'utf8')).comptes.filter((/** @type {any} */ c) => (c.entites || []).includes('LMNP'));
  for (const c of suivis) assert.ok(cfg.banques[c.banque], c.banque);
  assert.ok(erreursReglesVeille({ version: 'v', interets: 'x', banques: { A: { carte: 'jour-imprime', pas_carte: [], frais_change: [] } } }).length > 0, 'jour-imprime sans forme_carte ni dates');
  assert.ok(erreursReglesVeille({ version: 'v', interets: 'x', banques: { A: { carte: 'jour-imprime', forme_carte: '^C (\\d\\d)/(\\d\\d) ', dates: 'x', pas_carte: [], frais_change: [] } } }).length > 0, 'groupes j et m nommés exigés');
  assert.ok(erreursReglesVeille(null).length > 0);
});

test('relecture (MOYEN 1) : lien illisible ou sans champ « ligne » = a-prouver « liens illisibles », jamais une pièce non reliée', () => {
  const s = situation([ligne('CARTE 31/12 LOCATOUT', -4200)]);
  for (const liens of [[42], ['texte'], [{ piece: 'f5#2' }], [{ ligne: null }]]) {
    const r = veilleCloture(AN, { ...s, pieces: { clos: [facture('f5#2', 'Locatout', 4200, '2030-12-31')], suivant: [] }, liens });
    assert.equal(op(r).statut, 'a-prouver', JSON.stringify(liens));
    assert.match(op(r).raison, /liens illisibles/);
  }
});

test('relecture (MOYEN 2) : pièce à date ou vendeur illisible = citée, a-prouver, jamais « aucune-facture-trouvee »', () => {
  for (const p of [facture('f9#1', 'Locatout', 4200, null), facture('f9#2', 'Locatout', 4200, '31/12/2030'), facture('f9#3', null, 4200, '2030-12-31'), facture('f9#4', 'SA', 4200, '2030-12-31')]) {
    const r = veilleCloture(AN, { ...situation([ligne('CARTE 31/12 LOCATOUT', -4200)]), pieces: { clos: [p], suivant: [] } });
    assert.equal(op(r).statut, 'a-prouver', p.cle);
    assert.deepEqual(op(r).pieces, [p.cle]);
  }
});

test('relecture (MOYEN 3 et FAIBLE 4) : entités d\'un compte suivi illisibles = inconnu ; banque au nom réservé sans exception', () => {
  const s = situation([ligne('CARTE 04/01 X', -100)]);
  s.comptes.push({ id: 'cpt-y', banque: 'BQA', entites: 'LMNP', debut: '2030-01-01', fin: null });
  assert.equal(veilleCloture(AN, s).etat, 'inconnu');
  const t = situation([]);
  t.comptes = [{ id: 'cpt-a', banque: 'constructor', entites: ['LMNP'], debut: '2030-01-01', fin: null }];
  const r = veilleCloture(AN, t);
  assert.equal(r.etat, 'inconnu');
  assert.match(r.comptes[0].raisons.join(' '), /réglages/);
});
