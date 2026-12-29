// Lot causes-prets-1 (28/12/2026, étape 77) : quand le partage d'une échéance de prêt échoue, la ligne de banque reçoit la cause rangée
// (config/causes.json) du texte ajouté à sa raison, posée là où le texte est créé (compta/preuves/journal-prets.js), après ses causes
// d'origine, sans doublon, seulement si elle en a déjà ; rien d'autre ne change. Un essai par cas de docs/lancements/LOT-causes-prets-1.json.
// Tableaux, montants (centimes entiers), dates, prêts et libellés : tous inventés (tests/aide-causes-prets.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { JEUX, empreinte } from './aide-causes-prets.js';
import { ajouterCausePret, codeFenetre } from '../compta/preuves/journal-prets.js';
import { CODES_ATTENTE } from '../compta/preuves/journal-validable.js';
import { CODES } from '../compta/preuves/causes.js';

/** [rang de la ligne de banque, statut, codes] */
const vues = (/** @type {any} */ j) => j.ecritures.filter((/** @type {any} */ e) => e.origine === 'banque').map((/** @type {any} */ e) => [Number(e.source.split('|')[2]), e.lignes[1].statut, e.lignes[1].causes ? e.lignes[1].causes.map((/** @type {any} */ c) => c.code) : undefined]);
const de = (/** @type {string} */ jeu) => vues(/** @type {any} */ (JEUX)[jeu]());
const S = 'detail-a-sortir', P = 'paiement-non-trouve';
/** classement d'une ligne d'attente (journal-validable.js) : code avant choix avant papier */
const classe = (/** @type {string[] | undefined} */ c) => (!c || !c.length ? 'code' : c.some((x) => CODES_ATTENTE.code.includes(x)) ? 'code' : c.some((x) => CODES_ATTENTE.choix.includes(x)) ? 'choix' : 'papier');

/** empreintes du journal sans causes, version ni empreinte des écritures, calculées sur la base du lot (d68f3ed6), avant tout code : rien d'autre ne change ;
    fusion du lot FCI-34-attente-cg-2 : seul le champ « moteur » passe de journal-3 à journal-4 (version du moteur du journal de ce lot), chaque jeu vérifié égal à l'ancienne empreinte avec moteur journal-3 ;
    lot FCI-34-portefeuille-1 : moteur journal-4 → journal-5, chaque jeu vérifié égal à l'empreinte précédente avec moteur journal-4 ;
    lot chelsy-cc-sci-3 : moteur journal-5 → journal-6, chaque jeu vérifié égal à l'empreinte précédente avec moteur journal-5 ;
    lot chelsy-pv-sci3-4 : moteur journal-6 → journal-7, chaque jeu vérifié égal à l'empreinte précédente avec moteur journal-6 */
const FIGE = {
  'deux-debits': '13b05ecbf3728a5211a0460dbffc66011f20ac46b4da603ab151a2e3aa9f284a', 'debit-different': 'e6fa1bcbdc9d586da73cc9883a8ee06a382aa3985d0ba99cef4c4a7a82feaba2',
  'autre-jour': '6b9814952a4e37622cf1741c1958712532666e72f7bf8aec36193726cb0f56ad', 'echeance-nulle': '2f101a7bd8ba6362bfef46bb765b126ebde2071057fab02a23eb21701b66e8e0',
  'pas-ecrit': '30d67d4d13174bb91f18e08cc4ddd1a9940a0d95a7aeb4589adce26f25386fe2', 'rendu': 'a25d170ae2a15d64759126e117c88dccbd3069694b84ab154eed7d2362630287',
  'fenetre-somme': 'ffb12b750363cece52040175790f76f7d2d08cb487bd7c6eb8e754356c459ca9', 'credit-refuse': '6c69461ef4ecea902a91c2128acb418559ed4b2c3d1183f42c0d4fcc06f3a377',
  'fenetre-pas-ecrit': 'b05349fca39e2186a1d7e282701eaf0bbf42556c9ef22c19c0387236f8667daa', 'fin-exercice': '387b14d3f2fc46420a60c49e4dba4b95218e03e59a9ea94e3024aaf473fe9d70',
  'refuse': '5fc33e85e72d773c0289aad1e729abd9c19f12530ad84b7fee97ac2a1a5ca3a2', 'partage': '998df74772c0a971aad0a2791742504e81408ee22c4a20550ee00da5f5c8f7eb'
};
/** codes des lignes à prouver avant le lot (base d68f3ed6) : la cause d'origine seule */
const AVANT = { 'deux-debits': [S, S], 'debit-different': [S], 'autre-jour': [S], 'echeance-nulle': [S], 'pas-ecrit': [['controle-non-fait']], 'rendu': [S, ['controle-non-fait']], 'fenetre-somme': [S, S, S], 'credit-refuse': [S, S, S, S, S], 'fenetre-pas-ecrit': [S, S, ['controle-non-fait']], 'fin-exercice': [S, S], 'refuse': [S, S], 'partage': [] };

test('Deux débits du prêt le même jour pour une échéance', () => {
  assert.deepEqual(de('deux-debits'), [[1, 'a-prouver', [S, P]], [2, 'a-prouver', [S, P]], [3, 'reliee', undefined]]);
});

test('Débit différent de l\'échéance imprimée', () => {
  assert.deepEqual(de('debit-different'), [[1, 'a-prouver', [S, P]], [2, 'reliee', undefined]]);
});

test('Débit un jour sans échéance imprimée', () => {
  assert.deepEqual(de('autre-jour'), [[1, 'reliee', undefined], [2, 'a-prouver', [S, P]], [3, 'reliee', undefined]]);
});

test('Débit un jour où l\'échéance imprimée est nulle (différé)', () => {
  assert.deepEqual(de('echeance-nulle'), [[1, 'reliee', undefined], [2, 'a-prouver', [S, P]]]);
});

test('Débit du prêt pas écrit à son compte (ligne classée ailleurs, règle du prêt)', () => {
  assert.deepEqual(de('pas-ecrit'), [[1, 'a-prouver', ['controle-non-fait', 'compte-a-confirmer']]]);
  // ligne prouvée par un autre chemin : aucune cause ajoutée
  assert.equal(ajouterCausePret(undefined, 'compte-a-confirmer'), undefined);
});

test('Crédit à prouver du même montant : échéance peut-être rendue', () => {
  assert.deepEqual(de('rendu'), [[1, 'reliee', undefined], [2, 'a-prouver', [S, 'remboursement-possible']], [3, 'a-prouver', ['controle-non-fait']]]);
});

test('Échéance payée en plusieurs débits, fenêtre de retard refusée (somme différente, débit tardif, libellé qui cite une autre échéance, deux échéances, crédit dans la fenêtre)', () => {
  assert.deepEqual(de('fenetre-somme'), [[1, 'reliee', undefined], [2, 'a-prouver', [S, P]], [3, 'a-prouver', [S, P]], [4, 'a-prouver', [S, P]], [5, 'reliee', undefined]]);
  // la ligne du jour bien écrite reçoit paiement-non-trouve ; la ligne tardive non écrite garde sa cause d'origine et reçoit paiement-non-trouve
  assert.deepEqual(de('fenetre-pas-ecrit'), [[1, 'reliee', undefined], [2, 'a-prouver', [S, P]], [3, 'a-prouver', [S, P]], [4, 'a-prouver', ['controle-non-fait', P]], [5, 'reliee', undefined]]);
  const ecrite = { ecrite: true }, non = { ecrite: false };
  for (const t of ['deux échéances dans la fenêtre de retard', 'libellé d\'un débit qui cite une autre échéance', 'libellé d\'un débit qui cite une autre échéance (« ECHE »), même d\'un exercice antérieur', 'débit tardif sans « solde retard » ni la date de l\'échéance au libellé', 'somme des débits de la fenêtre de retard ≠ échéance imprimée']) assert.equal(codeFenetre(t, ecrite), P, t);
  assert.equal(codeFenetre('crédit dans la fenêtre de retard de l\'échéance', ecrite), 'remboursement-possible');
  assert.equal(codeFenetre('débit de la fenêtre de retard pas écrit à son compte', ecrite), P);
  assert.equal(codeFenetre('débit de la fenêtre de retard pas écrit à son compte', non), 'compte-a-confirmer');
});

test('Échéance non débitée en entier dans l\'exercice, banque de l\'exercice suivant non lue', () => {
  assert.deepEqual(de('fin-exercice'), [[1, 'a-prouver', [S, 'controle-non-fait']], [2, 'a-prouver', [S, 'controle-non-fait']]]);
  assert.equal(codeFenetre('échéance non débitée en entier dans l\'exercice (banque de l\'exercice suivant non lue)', { ecrite: true }), 'controle-non-fait');
});

test('Prêt refusé en entier : échéanciers non fournis, déclaration illisible, prêt déclaré deux fois, plusieurs comptes, prêt mis en doute par une ligne illisible ou en double, différés d\'ouverture sans à-nouveau', () => {
  assert.deepEqual(de('refuse'), [[1, 'a-prouver', [S, 'controle-non-fait']], [2, 'a-prouver', [S, 'controle-non-fait']]]);
  assert.ok(de('credit-refuse').every((x) => x[1] === 'a-prouver' && JSON.stringify(x[2]) === JSON.stringify([S, 'controle-non-fait'])));
});

test('Texte de prêt inconnu de la liste', () => {
  for (const t of ['nouveau refus de fenêtre', '', 'somme des débits', undefined, null, 42]) assert.equal(codeFenetre(/** @type {any} */ (t), { ecrite: true }), 'cause-inconnue', String(t));
});

test('Échéance partagée (prouvée)', () => {
  assert.deepEqual(de('partage'), [[1, 'reliee', undefined], [2, 'reliee', undefined]]);
});

test('Cause du prêt déjà présente parmi les causes d\'origine (compte-a-confirmer posé par l\'autre chemin)', () => {
  assert.deepEqual(ajouterCausePret(['compte-a-confirmer', S], 'compte-a-confirmer'), ['compte-a-confirmer', S]);
  assert.deepEqual(ajouterCausePret([S, 'controle-non-fait'], P), [S, 'controle-non-fait', P]);
});

test('Ligne à prouver sans aucune cause d\'origine (chemin « décision ») qui reçoit un texte de prêt', () => {
  assert.equal(ajouterCausePret(undefined, P), undefined); assert.equal(ajouterCausePret([], P), undefined);
  assert.equal(classe(ajouterCausePret(undefined, P)), 'code');
});

test('Ligne qui porte la règle de deux prêts', () => {
  // la cause suit le seul texte gardé : jamais une cause sans son texte dans la raison
  const J = /** @type {any} */ (JEUX);
  for (const k of Object.keys(JEUX)) for (const e of J[k]().ecritures.filter((/** @type {any} */ x) => x.origine === 'banque')) {
    const l = e.lignes[1], cs = (l.causes || []).map((/** @type {any} */ c) => c.code);
    if (cs.includes(P)) assert.match(l.raison, /débit|échéance|fenêtre/, k);
    if (cs.includes('remboursement-possible')) assert.match(l.raison, /rendue/, k);
  }
});

test('Lignes d\'OD du partage (intérêts, assurance, différés)', () => {
  // empreinte sans causes égale à la base, et causes des OD égales à celles de la base (g4-prets-1, inchangé : tests/g4-prets-1.test.js vert)
  for (const k of Object.keys(JEUX)) for (const e of /** @type {any} */ (JEUX)[k]().ecritures.filter((/** @type {any} */ x) => x.journal === 'EP')) for (const l of e.lignes) for (const c of l.causes || []) assert.equal(c.ref, e.source);
});

test('Journal complet avant et après le lot', () => {
  for (const [k, f] of Object.entries(JEUX)) {
    const j = f(); assert.equal(empreinte(j), /** @type {any} */ (FIGE)[k], k);
    for (const e of j.ecritures) for (const l of e.lignes) for (const c of l.causes || []) { assert.ok(CODES.has(c.code), c.code); assert.ok(!CODES_ATTENTE.papier.includes(c.code), `${k} ${c.code}`); }
  }
});

test('Classement d\'attente avant et après le lot (journal-validable)', () => {
  const passages = /** @type {Record<string, number>} */ ({});
  for (const k of Object.keys(JEUX)) {
    const apres = de(k).filter((x) => x[1] === 'a-prouver'), avant = /** @type {any} */ (AVANT)[k].map((/** @type {any} */ c) => (Array.isArray(c) ? c : [c]));
    assert.equal(apres.length, avant.length, k);
    apres.forEach((x, i) => { const p = `${classe(avant[i])}>${classe(/** @type {string[]} */ (x[2]))}`; passages[p] = (passages[p] || 0) + 1; });
  }
  assert.deepEqual(Object.keys(passages).sort(), ['choix>choix', 'choix>code', 'code>code']);
});
