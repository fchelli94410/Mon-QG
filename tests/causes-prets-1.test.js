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
    fusion du lot FCI-34-attente-cg-2 : seul le champ « moteur » passe de journal-3 à journal-4 (version du moteur du journal de ce lot), chaque jeu vérifié égal à l'ancienne empreinte avec moteur journal-3 */
const FIGE = {
  'deux-debits': '2deb3395695f1abbe3e50bf148971f4e29be8a8f945aece15341a3bc48f0def2', 'debit-different': 'e36c3af44aad04bc9fb90bce8e4b91032847bac4ab245d1c347557d85af4b35b',
  'autre-jour': '8557c09b3debc7af58f3e584267aaa5ce6ba514fad2681294a8ea149b07210eb', 'echeance-nulle': 'fcd465c4a7779987a1caf3de5d75e14cab25201488905b05708e23d6e25a2609',
  'pas-ecrit': '3d93c628052a438d94a0c96190451d2886534fdee0d6bd2af70616ba4302ba5a', 'rendu': '06538c00b6646aca1860e9391ec6b3575bdf40ecedb812a9a93db6ef55795aea',
  'fenetre-somme': '964b4c2402cdeb7a8f973baa189099252af7a2e29723fb534dd30691634a2533', 'credit-refuse': 'c8f7043aaf84abe904950ffc6fc3c2ada9ae9db9c6c2e6ae5ccc987cbb7063ff',
  'fenetre-pas-ecrit': 'e05e2f24932f624d050dc59bcf26c6f0968668eb26c045721dc7b5c5b6c94294', 'fin-exercice': '01bce547c26ddcd2b17109843d2d96a1c239d0aa26b10f60a21e2005328ed027',
  'refuse': 'f700b84825feb2611c713563d8ca91c3c59348a7b6a67bf49bdac98a52377817', 'partage': '53e59f66dc11e910657784cfa0b1601d65c5e22a77f23fccf335df57dc422f04'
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
