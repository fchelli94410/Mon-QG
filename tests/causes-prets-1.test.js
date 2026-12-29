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
    lot chelsy-cc-sci-3 : moteur journal-5 → journal-6, chaque jeu vérifié égal à l'empreinte précédente avec moteur journal-5 */
const FIGE = {
  'deux-debits': '98517d8eaa2b6ee6e3e517148aa76963ca02db672774d6e623cb585e6a74a71d', 'debit-different': '50d0e2378c68ef49a92c4cee5f91725465d0621679712b86fd5a24869b73f585',
  'autre-jour': 'b0691a796e5d8834bcbd1b42d37ce28d273c9edea7e11847e393148fd3981264', 'echeance-nulle': '2fa045a2d52d6f56c7aa212aa7ba369fe9f0bd92b1598e2eebd0b9e0d4736071',
  'pas-ecrit': '39a8cbf5501676118b405f53631de32f547a98027af9224eae5018d6b9e7889e', 'rendu': 'd03cc6920b7c7f0ee08ad6e166f84b185032234b008957772a5b36b900b798b3',
  'fenetre-somme': '62dbd3b0a793529eb1b4a4f4ce9b96d53e51a48af9fe68a20a4ec8fcc4768d8f', 'credit-refuse': '07746ad3ea8a0e4556f833ed1fb5f474d5b54988cc1ddba28f01269082cbab88',
  'fenetre-pas-ecrit': 'ee13a0cfea53f462aa43797f4094e901feeab4ae0c798e2e646df5401f3f879a', 'fin-exercice': '243b4fc4880329a3c8a54545d1d87da3aae13d0455f4914d40d36d2eac667045',
  'refuse': '3c33315061fbaad5b72a8af7c2279b262a45b996d6a6ee919ec31d6500a471bf', 'partage': '79b1524e023fe14e7d8cdccaa0795ee89dc4c54f3fa186f7f601cd036844a22e'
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
