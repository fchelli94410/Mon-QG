// Lot attente-raisons-1 (étape 77, point 1, 28/12/2026) : la raison unique du compte d'attente est coupée selon la cause rangée de chaque
// ligne : « code » (permanente, texte d'avant), « choix à faire », « recherche à faire » (bloquantes), « papier attendu » (en attente, hors
// raisons, validable reste faux). Écrit avant le code : un essai par cas réel et par panne de docs/lancements/LOT-attente-raisons-1.json.
// Montants (centimes), dates, comptes, empreintes et identifiants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { REGLAGES, jugerJournal, CODES_ATTENTE } from '../compta/preuves/journal-validable.js';
import { attenduDe } from '../compta/preuves/forme-journaux.js';
import { JEUX_PLATEFORMES, restesIntermediaires } from '../compta/preuves/journal-plateformes.js';
import { copie, juste, sansLimite } from './monde-journaux-justes.js';

const req = createRequire(import.meta.url), CAUSES = req('../config/causes.json');
const AN = 2031, CALCUL = 'c'.repeat(64), APRES = `${AN + 1}-01-01`, FIN = `${AN}-12-31`; // inventé
const PF = copie(REGLAGES); PF.journaux.lmnp.intermediaires = Object.fromEntries(Object.entries(PF.journaux.lmnp.intermediaires).filter(([f]) => JEUX_PLATEFORMES.includes(f)));
const RUBRIQUES = ['dotations', 'interets-courus', 'sejours-a-recevoir', 'charges-d-avance', 'dettes-fournisseurs', 'sorties', 'produits-constates-avance', 'versements-en-transit', 'part-privee'];
const H = (c) => c.repeat(64); // inventé
const SRC = (n, c = 'a') => `A|${H(c)}|${n}`; // inventé : forme banque compte|relevé|rang
const ligne = (compte, debit = 0, credit = 0, statut = 'reliee', causes) => ({ compte, aux: null, debit, credit, statut, raison: null, ...(causes ? { causes: causes.map((code) => ({ code, ref: null })) } : {}) });
const ecriture = (source, lignes, date = `${AN}-05-04`) => ({ source, date, origine: 'banque', lignes }); // inventé
const vide = () => ({ debit: 0, credit: 0, solde: 0, statut: 'prouve', a_prouver: 0 });
const soldes = (cfg) => Object.entries(cfg.comptes).map(([compte, num]) => ({ compte, num, date: FIN, attendu: 5, journal: 5, egal: true })); // inventé
function meuble(R = PF) {
  const v = juste('lmnp', { ...attenduDe('LMNP', AN, R.journaux), calcul: CALCUL }), cfg = R.journaux.lmnp;
  v.calcul = CALCUL;
  v.journal.ecritures = [ecriture('A|r|0', [ligne('512010', 700), ligne('706000', 0, 700)])]; // inventé
  v.journal.prets = R.prets.filter((p) => p.comptes.length).map((p) => ({ pret: p.id, compte: p.comptes[0], etat: 'partage', complet: true, ecart_restant_du: 0 }));
  v.journal.balance = Object.fromEntries(['512010', '706000', '471000', ...R.prets.flatMap((p) => [...p.comptes, ...(p.compte_differes ? [p.compte_differes] : [])]), '164800', '168840'].map((c) => [c, vide()])); // inventé
  v.journal.controles_banque.soldes = soldes(cfg);
  v.journal.controles_banque.releves = Object.keys(cfg.comptes).map((compte, i) => ({ compte, releve: 'r', etat: i ? 'juste' : 'à cheval', fin: FIN }));
  v.fin_annee.familles = RUBRIQUES.map((famille) => ({ famille, etat: 'complete' }));
  const fam = Object.keys(cfg.intermediaires).map((famille) => ({ famille, etat: 'complete', biens: ['x'] }));
  v.plateformes.familles = fam.filter((f) => JEUX_PLATEFORMES.includes(f.famille)); v.gerants.familles = fam.filter((f) => !JEUX_PLATEFORMES.includes(f.famille)); v.conciergerie.familles = [];
  v.plateformes.restes = restesIntermediaires(cfg.intermediaires, {}, v.plateformes.familles).map((r) => ({ ...r, ...(JEUX_PLATEFORMES.includes(r.famille) ? { du: 0, ecart: 0, du_statut: 'lue', du_raisons: [], du_attente: [], du_dit: 'x' } : { attendu: 0, egal: true, imprime: null }) }));
  return v;
}
function societe() {
  const v = juste('societe', { ...attenduDe('FCI', AN, REGLAGES.journaux) }), cfg = REGLAGES.journaux.entites.FCI;
  v.ecritures = [ecriture('S|r|0', [ligne('512001', 700), ligne('706000', 0, 700)])]; // inventé
  v.balance = { 512001: vide(), 706000: vide(), 471000: vide() }; // inventé
  v.controles.soldes_banque = soldes(cfg);
  v.controles.arretes = { total: 12, controles: 12, egaux: 12, ecarts: [], non_controles: [] }; // inventé
  return v;
}
const comparaison = () => { const f = juste('fec-lmnp', { an: AN, calcul: CALCUL }); f.calcul = CALCUL; return f; };
const M = (journal, recherche) => sansLimite(jugerJournal({ entite: 'LMNP', an: AN, jour: APRES, a_jour: true, journal, comparaison: comparaison(), ...(recherche === undefined ? {} : { recherche }) }, PF)); // lot hors-suivis-a-prouver-1 : limite jugée à part
/** une ligne au 471 à prouver (débit m), son autre côté à la banque */
const att = (v, source, causes, m = 9, statut = 'a-prouver') => { v.journal.ecritures.push(ecriture(source, [ligne('512010', 0, m), ligne('471000', m, 0, statut, causes)])); }; // inventé
/** recherche rangée : lignes {id, etat, complet, close, avec} */
const RL = (id, o = {}) => ({ id, ligne: H('e'), etat: 'aucune-piece', complet: true, close: true, avec: 0, ...o }); // inventé
const R = (lignes, o = {}) => ({ v: 1, requetes: 'q1', dossiers: true, pages_blanches: false, lignes, ...o }); // inventé
const CODE = 'compte d\'attente, référence de la ligne en face non rangée', CHOIX = 'compte d\'attente, choix comptable à faire', RECH = 'compte d\'attente, recherche du papier à faire';
const PAP = 'papier attendu', OCR = 'papier attendu, montant non vérifié sur la pièce (lu par OCR ou non lu), à confirmer';
const du471 = (r) => r.raisons.filter((x) => x.champ === '.journal.ecritures[].lignes[].compte' && x.exige === 'aucune ligne au compte d\'attente');
const vus = (r) => du471(r).map((x) => `${x.vu}(${x.nombre})${x.permanent ? 'P' : ''}`);
/** une seule ligne jugée : sa raison ou son attente */
const seul = (causes, recherche, o = {}) => { const v = meuble(); att(v, o.source || SRC(1), causes, 9, o.statut); return M(v, recherche); }; // inventé

test('listes fermées : code, choix, papier et cherche (lot attente-cherchee-1) couvrent exactement config/causes.json', () => {
  const tous = [...CODES_ATTENTE.code, ...CODES_ATTENTE.choix, ...CODES_ATTENTE.papier, ...CODES_ATTENTE.cherche];
  assert.equal(new Set(tous).size, tous.length, 'aucun code dans deux listes');
  assert.deepEqual([...tous].sort(), Object.keys(CAUSES.codes).sort());
  assert.deepEqual([...CODES_ATTENTE.papier].sort(), ['montant-incertain', 'nature-non-lue']);
  assert.deepEqual([...CODES_ATTENTE.cherche].sort(), ['lien-non-prouve', 'loyer-non-exclu', 'papier-cherche', 'retour-non-prouve']);
});

test('cas 1 : nature-non-lue, recherche faite : « papier attendu » en attente, hors raisons, validable faux, prêt', () => {
  const r = seul(['nature-non-lue'], R([RL(`${SRC(1)}#0`)]));
  assert.deepEqual(du471(r), []);
  assert.deepEqual(r.raisons, []);
  assert.equal(r.validable, false); assert.equal(r.pret, true);
  assert.deepEqual(r.en_attente, { nombre: 1, montant: 9, par_raison: [{ vu: PAP, nombre: 1, montant: 9 }], lignes: [{ empreintes: [H('e')], endroits: ['dossiers lus', 'mails fouillés en entier', 'fenêtre close'] }] }); // inventé ; lot a-prouver-raisons-2 : lignes
});

test('cas 2 : dossiers non finis (pages blanches) : « recherche à faire », bloquante, non permanente', () => {
  const r = seul(['nature-non-lue'], R([RL(`${SRC(1)}#0`, { etat: 'pieces-non-toutes-lues', complet: true })], { dossiers: false, pages_blanches: true }));
  assert.deepEqual(vus(r), [`${RECH}(1)`]); assert.equal(r.pret, false); assert.equal(r.en_attente.nombre, 0);
});

test('chaque condition de « recherche faite » manquante seule (nature-non-lue) : « recherche à faire »', () => {
  const id = `${SRC(1)}#0`;
  const cas = {
    'recherche absente': undefined,
    'recherche illisible': { v: 1, lignes: 'x' },
    'dossiers faux': R([RL(id, { etat: 'pieces-non-toutes-lues' })], { dossiers: false }),
    'ligne absente': R([RL(`${SRC(2)}#0`)]),
    'complet faux': R([RL(id, { etat: 'mails-non-finis', complet: false })]),
    'close faux': R([RL(id, { close: false })]),
    'avec > 0': R([RL(id, { etat: 'montant-dans-un-mail', avec: 1 })]),
    'état autre': R([RL(id, { etat: 'nom-non-date' })]),
    'deux lignes, une non close': R([RL(id), RL(`${SRC(1)}#1`, { close: false })])
  };
  for (const [k, rech] of Object.entries(cas)) { const r = seul(['nature-non-lue'], rech); assert.deepEqual(vus(r), [`${RECH}(1)`], k); assert.equal(r.en_attente.nombre, 0, k); }
});

test('cas 3 : montant non vérifié, pièce reliée par une règle, dossiers finis, rien dans un mail : en attente avec la mention', () => {
  for (const etat of ['piece-nom-mot', 'facture-datee-mot', 'somme-factures-mot']) {
    const r = seul(['montant-incertain'], R([RL(`${SRC(1)}#0`, { etat, complet: false, close: false })]));
    assert.deepEqual(du471(r), [], etat); assert.deepEqual(r.en_attente.par_raison, [{ vu: OCR, nombre: 1, montant: 9 }], etat); // inventé
  }
});

test('montant non vérifié : état hors règles, dossiers faux ou montant dans un mail : « recherche à faire »', () => {
  const id = `${SRC(1)}#0`;
  for (const rech of [R([RL(id, { etat: 'plusieurs-pieces', complet: false, close: false })]), R([RL(id, { etat: 'piece-nom-mot', complet: false, close: false })], { dossiers: false }), R([RL(id, { etat: 'montant-dans-un-mail', complet: false, close: false, avec: 1 })])]) {
    assert.deepEqual(vus(seul(['montant-incertain'], rech)), [`${RECH}(1)`]);
  }
});

test('pièges : juges contradictoires ou deux causes papier mêlées : « code » permanente', () => {
  const id = `${SRC(1)}#0`;
  assert.deepEqual(vus(seul(['montant-incertain'], R([RL(id)]))), [`${CODE}(1)P`], 'montant non vérifié mais aucune pièce');
  assert.deepEqual(vus(seul(['nature-non-lue'], R([RL(id, { etat: 'piece-nom-mot', complet: false, close: false })]))), [`${CODE}(1)P`], 'nature non lue mais pièce reliée');
  assert.deepEqual(vus(seul(['nature-non-lue', 'montant-incertain'], R([RL(id)]))), [`${CODE}(1)P`], 'deux causes papier');
});

test('cas 4 : un code « code » l\'emporte sur un choix', () => {
  assert.deepEqual(vus(seul(['charge-ou-immobilisation', 'controle-non-fait'], R([RL(`${SRC(1)}#0`)]))), [`${CODE}(1)P`]);
});

test('relecture du code : source hors banque, causes papier mêlées ou juges contradictoires l\'emportent sur un choix', () => {
  const id = `${SRC(1)}#0`;
  assert.deepEqual(vus(seul(['bien-non-lu'], R([RL(id)]), { source: 'gerant|2031|x|1' })), [`${CODE}(1)P`], 'gérant avec un choix'); // inventé
  assert.deepEqual(vus(seul(['bien-non-lu', 'nature-non-lue', 'montant-incertain'], R([RL(id)]))), [`${CODE}(1)P`], 'choix et deux causes papier');
  assert.deepEqual(vus(seul(['bien-non-lu', 'montant-incertain'], R([RL(id)]))), [`${CODE}(1)P`], 'choix, montant non vérifié, aucune pièce');
  assert.deepEqual(vus(seul(['bien-non-lu', 'nature-non-lue'], R([RL(id)]))), [`${CHOIX}(1)`], 'choix et nature non lue sans contradiction : choix');
});

test('cas 5 : chaque code de choix seul : « choix à faire », bloquante, non permanente', () => {
  for (const c of CODES_ATTENTE.choix) assert.deepEqual(vus(seul([c], R([RL(`${SRC(1)}#0`)]))), [`${CHOIX}(1)`], c);
  assert.ok(CODES_ATTENTE.choix.includes('paiement-non-trouve') && CODES_ATTENTE.choix.includes('ouverture-non-soldee'));
});

test('« code » : causes vides, illisibles, hors liste, statut autre, montant illisible, source hors banque', () => {
  const rech = R([RL(`${SRC(1)}#0`)]);
  assert.deepEqual(vus(seul([], rech)), [`${CODE}(1)P`], 'causes vides');
  assert.deepEqual(vus(seul(undefined, rech)), [`${CODE}(1)P`], 'causes absentes');
  assert.deepEqual(vus(seul(['inventee'], rech)), [`${CODE}(1)P`], 'code hors liste');
  assert.deepEqual(vus(seul(['nature-non-lue'], rech, { statut: 'reliee' })), [`${CODE}(1)P`], 'Opération annulée reliée non lettrée');
  assert.deepEqual(vus(seul(['nature-non-lue'], rech, { source: 'gerant|2031|x|1' })), [`${CODE}(1)P`], 'ligne de gérant'); // inventé
  assert.deepEqual(vus(seul(['montant-incertain'], rech, { source: 'gerant|2031|x|1' })), [`${CODE}(1)P`], 'gérant, montant non vérifié'); // inventé
  for (const c of CODES_ATTENTE.code) assert.deepEqual(vus(seul([c], rech)), [`${CODE}(1)P`], c);
  for (const [d, c] of [[9, 9], [1.5, 0], [-9, 0], [0, 0]]) { // inventé
    const v = meuble(); v.journal.ecritures.push(ecriture(SRC(1), [ligne('512010', 0, 9), ligne('471000', d, c, 'a-prouver', ['nature-non-lue'])])); // inventé
    assert.deepEqual(vus(M(v, rech)), [`${CODE}(1)P`], `montant ${d}/${c}`);
  }
});

test('part de carte : source déjà « #k », ligne de recherche à id égal', () => {
  const s = `${SRC(1)}#2`, r = seul(['nature-non-lue'], R([RL(s)]), { source: s });
  assert.deepEqual(du471(r), []); assert.equal(r.en_attente.nombre, 1);
});

test('montants en attente additionnés par raison, crédit compris ; raison bloquante ailleurs : pas prêt', () => {
  const v = meuble(); att(v, SRC(1), ['nature-non-lue'], 9); // inventé
  v.journal.ecritures.push(ecriture(SRC(2), [ligne('512010', 4), ligne('471000', 0, 4, 'a-prouver', ['nature-non-lue'])])); // inventé
  att(v, SRC(3), ['montant-incertain'], 5); att(v, SRC(4), ['bien-non-lu'], 6); // inventé
  const r = M(v, R([RL(`${SRC(1)}#0`), RL(`${SRC(2)}#0`), RL(`${SRC(3)}#0`, { etat: 'piece-nom-mot', complet: false, close: false }), RL(`${SRC(4)}#0`)]));
  assert.deepEqual(r.en_attente, { nombre: 3, montant: 18, par_raison: [{ vu: PAP, nombre: 2, montant: 13 }, { vu: OCR, nombre: 1, montant: 5 }], lignes: [1, 2].map(() => ({ empreintes: [H('e')], endroits: ['dossiers lus', 'mails fouillés en entier', 'fenêtre close'] })) }); // inventé ; lot a-prouver-raisons-2 : lignes
  assert.deepEqual(vus(r), [`${CHOIX}(1)`]); assert.equal(r.pret, false); assert.equal(r.validable, false);
});

test('aucune ligne d\'attente : validable vrai, pret faux, en_attente vide', () => {
  const v = meuble(); delete v.journal.balance['471000']; const r = M(v);
  assert.deepEqual(r, { validable: true, raisons: [], en_attente: { nombre: 0, montant: 0, par_raison: [] }, pret: false });
});

test('société : raison permanente d\'avant, recherche ignorée, en_attente vide', () => {
  const v = societe(); v.ecritures.push(ecriture(SRC(1), [ligne('512001', 0, 9), ligne('471000', 9, 0, 'a-prouver', ['nature-non-lue'])])); // inventé
  const r = jugerJournal({ entite: 'FCI', an: AN, jour: APRES, a_jour: true, journal: v, recherche: R([RL(`${SRC(1)}#0`)]) }, REGLAGES);
  assert.ok(r.raisons.some((x) => x.vu === CODE && x.permanent === true && x.nombre === 1));
  assert.deepEqual(r.en_attente, { nombre: 0, montant: 0, par_raison: [] }); assert.equal(r.pret, false);
});
