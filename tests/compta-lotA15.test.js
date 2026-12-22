// Lot A-15 (action 15 de la feuille de route, 22/12/2026) : factures LMNP restantes classées par règle fixe écrite.
//  - référence de paiement : plusieurs lignes possibles, UNE seule passée dans le délai écrit et sourcé en config (proche) ;
//  - raisons plus précises : document sans demande de paiement, fenêtre au-delà des lignes lues ;
//  - test bloquant « 0 pièce classée hors règle » : tout lien porte une règle de la liste fermée, tout non-lien une raison codée.
// Tests écrits AVANT le code. Données inventées (montants entiers en centimes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { joindre, paiementsGroupes, retenuesVersements } from '../compta/preuves/joindre.js';
import { REGLES_LIENS, avecCodes } from '../compta/preuves/raisons.js';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const cfg = JSON.parse(lire('config/classement.json'));
const GROUPES = [{ vendeur: 'boutique', libelle: ['boutique'], source: 'x', proche: { avant: 0, apres: 2, source: 'délai inventé, mesuré sur des exemples' } }];
const L = (id, date, montant, libelle = 'PAIEMENT BOUTIQUE') => ({ id, compte: 'banque1', date, montant, libelle });
const P = (cle, date, montant, extra = {}) => ({ cle, type: 'facture', vendeur: 'Boutique Essai', date, montant, montant_verifie: true, ref_paiement: `REF-${cle}`, ...extra });
const jouer = (ps, ls, groupes = GROUPES) => Object.fromEntries(avecCodes(joindre(ps, ls, { groupes })).map((x) => [x.piece, x.ligne || x.raison_code]));

test('A-15 proche : trois lignes au même montant, une seule dans le délai de chaque facture : chacune la sienne', () => {
  const ls = [L('l1', '2025-10-21', -1500), L('l2', '2025-11-15', -1500), L('l3', '2025-12-11', -1500)]; // inventé
  assert.deepEqual(jouer([P('a', '2025-10-20', 1500), P('b', '2025-12-10', 1500)], ls), { a: 'l1', b: 'l3' });
  const r = joindre([P('a', '2025-10-20', 1500)], ls, { groupes: GROUPES })[0];
  assert.equal(r.regle, 'ref_paiement_proche');
});

test('A-15 proche : deux lignes dans le délai, ou aucune : ambigu, jamais de choix', () => {
  assert.deepEqual(jouer([P('a', '2025-08-29', 1500)], [L('l1', '2025-08-29', -1500), L('l2', '2025-08-30', -1500)]), { a: 'ambigu-ref-paiement' });
  assert.deepEqual(jouer([P('a', '2025-08-20', 1500)], [L('l1', '2025-08-19', -1500), L('l2', '2025-08-23', -1500)]), { a: 'ambigu-ref-paiement' });
});

test('A-15 proche : ligne proche aussi d’une autre pièce du vendeur au même montant, même écartée : ambigu pour les deux', () => {
  const ls = [L('l1', '2025-10-21', -1500), L('l2', '2025-11-15', -1500)]; // inventé
  assert.deepEqual(jouer([P('a', '2025-10-20', 1500), P('b', '2025-10-21', 1500)], ls), { a: 'ambigu-ref-paiement', b: 'ambigu-ref-paiement' });
  assert.equal(jouer([P('a', '2025-10-20', 1500), P('b', '2025-10-21', 1500, { ref_paiement: undefined })], ls).a, 'ambigu-ref-paiement');
  assert.equal(jouer([P('a', '2025-10-20', 1500), P('b', '2025-10-21', 1500, { montant_verifie: false })], ls).a, 'ambigu-ref-paiement');
  // deux pièces d'une autre référence dont la somme est ce montant
  assert.equal(jouer([P('a', '2025-10-20', 1500), P('b', '2025-10-21', 1000, { ref_paiement: 'R2' }), P('c', '2025-10-21', 500, { ref_paiement: 'R2' })], ls).a, 'ambigu-ref-paiement');
});

test('A-15 proche : la ligne qui reste n’est jamais donnée par élimination à une autre référence', () => {
  const ls = [L('l1', '2025-10-21', -1500), L('l2', '2025-11-15', -1500)]; // inventé
  assert.deepEqual(jouer([P('a', '2025-10-20', 1500), P('b', '2025-10-24', 1500)], ls), { a: 'l1', b: 'ambigu-ref-paiement' });
  assert.deepEqual(jouer([P('a', '2025-10-20', 1500), P('b', '2025-11-14', 1500)], ls), { a: 'l1', b: 'l2' });
});

const REEL = [{ ...GROUPES[0], proche: { ...GROUPES[0].proche, avant: 3 } }];
test('A-15 relecture 1 (GRAVE) : référence dont une pièce est écartée : somme incomplète, jamais « proche »', () => {
  const ls = [L('l1', '2025-10-21', -1500), L('l2', '2025-11-15', -1500), L('tot', '2025-10-21', -2200)]; // inventé
  const r = jouer([P('a', '2025-10-20', 1500, { ref_paiement: 'C' }), P('b', '2025-10-20', 700, { ref_paiement: 'C', montant_verifie: false })], ls, REEL);
  assert.deepEqual(r, { a: 'ambigu-ref-paiement', b: 'montant-non-verifie' });
});

test('A-15 relecture 1 : « proche » passe en dernier : aucun lien d’une autre règle perdu, date de prélèvement imprimée respectée', () => {
  const s = { ref_paiement: undefined };
  // b a sa ligne le lendemain (mensuel) : elle la garde, et a prend la sienne
  assert.deepEqual(jouer([P('a', '2025-10-20', 1500), P('b', '2025-09-01', 1500, s)], [L('l2', '2025-09-02', -1500), L('l1', '2025-10-21', -1500), L('l3', '2025-11-15', -1500)], REEL), { a: 'l1', b: 'l2' });
  // référence étalée sur un mois : la ligne doit être dans le délai de chaque pièce
  assert.deepEqual(jouer([P('p0', '2025-10-05', 1000, { ref_paiement: 'R' }), P('p1', '2025-11-05', 500, { ref_paiement: 'R' }), P('p2', '2025-10-03', 1500, s)], [L('l0', '2025-12-18', -1500), L('l1', '2025-10-18', -1500)], REEL),
    { p0: 'ambigu-ref-paiement', p1: 'ambigu-ref-paiement', p2: 'l1' });
  assert.deepEqual(jouer([P('a', '2025-10-20', 1500), P('b', '2025-10-01', 1500, { ...s, preleve_le: '2025-10-21' })], [L('l1', '2025-10-21', -1500), L('l2', '2025-11-15', -1500)], REEL),
    { a: 'ambigu-ref-paiement', b: 'ambigu-prelevement-ligne-partagee' });
});

test('A-15 relecture 1 : même date de départ, pièces dans un ordre ou l’autre : même résultat', () => {
  const ps = [P('g', '2025-10-20', 1500), P('h1', '2025-10-20', 1000, { ref_paiement: 'H' }), P('h2', '2025-10-21', 500, { ref_paiement: 'H' })]; // inventé
  const ls = [L('l1', '2025-10-21', -1500), L('l2', '2025-12-15', -1500)]; // inventé
  assert.deepEqual(jouer(ps, ls, REEL), jouer([...ps].reverse(), [...ls].reverse(), REEL));
  assert.equal(jouer(ps, ls, REEL).g, 'ambigu-ref-paiement');
});

test('A-15 proche : résultat identique dans l’autre ordre des pièces et des lignes', () => {
  const ls = [L('l1', '2025-10-21', -1500), L('l2', '2025-11-15', -1500), L('l3', '2025-12-11', -1500)]; // inventé
  assert.deepEqual(jouer([P('b', '2025-12-10', 1500), P('a', '2025-10-20', 1500)], [...ls].reverse()), { a: 'l1', b: 'l3' });
});

test('A-15 proche : sans délai écrit ou sans source en config, plusieurs lignes restent ambiguës ; une seule ligne : règle d’avant', () => {
  const ls = [L('l1', '2025-10-21', -1500), L('l2', '2025-11-15', -1500)]; // inventé
  for (const proche of [undefined, { avant: 0, apres: 2 }, { avant: 0, apres: 2, source: 'court' }, { avant: -1, apres: 2, source: 'délai inventé, mesuré sur des exemples' }, { avant: 0, apres: 99, source: 'délai inventé, mesuré sur des exemples' }]) {
    assert.deepEqual(jouer([P('a', '2025-10-20', 1500)], ls, [{ ...GROUPES[0], proche }]), { a: 'ambigu-ref-paiement' }, JSON.stringify(proche));
  }
  assert.equal(joindre([P('a', '2025-10-20', 1500)], [ls[1]], { groupes: GROUPES })[0].regle, 'ref_paiement');
});

test('A-15 : config réelle : délai de la boutique en ligne écrit et sourcé, sans montant', () => {
  const g = paiementsGroupes(cfg.paiementsGroupes).find((x) => x.vendeur === 'amazon');
  assert.deepEqual(g.proche, { avant: 3, apres: 2 });
  assert.ok(!/\d+[.,]\d\d/.test(cfg.paiementsGroupes[0].proche.source), 'aucun montant dans la source');
});

test('A-15 raisons : devis, attestation, tableau de prêt sans ligne : « document sans demande de paiement » ; relié s’il a sa ligne', () => {
  for (const type of ['devis', 'attestation', 'tableau-pret']) {
    const p = P('a', '2025-05-02', 1500, { type, ref_paiement: undefined });
    assert.deepEqual(jouer([p], [L('l1', '2025-12-31', -1)]), { a: 'document-sans-demande-de-paiement' }, type);
    assert.deepEqual(jouer([{ ...p, vendeur: 'Autre Essai', ref_paiement: 'R' }, { ...p, cle: 'b', vendeur: 'Autre Essai', ref_paiement: 'R' }], []), { a: 'document-sans-demande-de-paiement', b: 'document-sans-demande-de-paiement' }, type);
    assert.deepEqual(jouer([p], [L('l1', '2025-05-03', -1500)]), { a: 'l1' }, type);
    assert.deepEqual(jouer([{ ...p, montant: null }], []), { a: 'montant-date-manquant' }, type);
  }
});

test('A-15 raisons : fenêtre de paiement au-delà de la dernière ligne lue : dit, au lieu de « aucune ligne »', () => {
  const fin = L('z', '2025-12-31', -1, 'X');
  const s = { ref_paiement: undefined };
  assert.deepEqual(jouer([P('a', '2025-11-02', 1500, s), P('b', '2025-11-01', 1500, { ...s, vendeur: 'Autre Essai' })], [fin]), { a: 'fenetre-au-dela-des-lignes', b: 'aucune-ligne-au-montant' });
  assert.deepEqual(jouer([P('a', '2025-12-01', 1500, { ...s, preleve_le: '2025-12-28' }), P('b', '2025-12-01', 1600, { ...s, preleve_le: '2025-12-27' })], [fin]), { a: 'fenetre-au-dela-des-lignes', b: 'prelevement-aucune-ligne' });
});

test('A-15 bloquant « 0 pièce hors règle » : règle de lien hors de la liste fermée = erreur levée ; toute règle du code est dans la liste, et l’inverse', () => {
  assert.throws(() => avecCodes([{ piece: 'p', ligne: 'l', regle: 'inventee', raison: null }]), /hors règle/);
  assert.throws(() => avecCodes([{ piece: 'p', ligne: 'l', regle: null, raison: null }]), /hors règle/);
  assert.throws(() => avecCodes([{ piece: 'p', ligne: 'l', regle: 'unique+autre', raison: null }]), /hors règle/);
  assert.throws(() => avecCodes([{ piece: 'p', ligne: 'l', regle: 'unique', raison: 'deux à la fois' }]), /hors règle/);
  assert.equal(avecCodes([{ piece: 'p', ligne: 'l', regle: 'unique+ocr', raison: null }])[0].raison_code, null);
  const j = lire('compta/preuves/joindre.js'), g = lire('compta/preuves/gerants.js');
  const code = new Set([...[...j.matchAll(/suffixe\(p, ([^\n]*?)\), raison: null/g)].flatMap((m) => [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1])), ...[...g.matchAll(/'(gerant-1:[a-z]+)'/g)].map((m) => m[1])]);
  assert.deepEqual([...code].sort(), Object.keys(REGLES_LIENS).sort());
  assert.equal((j.match(/raison: null \}/g) || []).length, (j.match(/suffixe\(p, [^\n]*?\), raison: null \}/g) || []).length, 'aucun lien posé sans passer par une règle nommée');
});

test('A-15 liste des cas : « carte bancaire » n’est pas une référence de paiement : chaque ticket suit ses propres règles', () => {
  for (const ref_paiement of ['carte bancaire', 'CB sans contact', 'Espèces']) {
  const s = { type: 'ticket', ref_paiement };
  assert.deepEqual(jouer([P('a', '2025-05-02', 1500, s), P('b', '2025-05-03', 700, { ...s, vendeur: 'Autre Essai' })], [L('l1', '2025-05-03', -1500), L('z', '2025-12-31', -1, 'X')]), { a: 'l1', b: 'aucune-ligne-au-montant' }, ref_paiement);
  }
});

test('A-15 liste des cas : facture de commission d’une plateforme qui la retient sur ses versements ; source obligatoire ; jamais un avoir', () => {
  const p = P('a', '2025-05-02', 1500, { vendeur: 'Plateforme Essai', ref_paiement: undefined }), z = L('z', '2025-12-31', -1, 'X'); // inventé
  const code = (retenues, x = p, ls = [z]) => avecCodes(joindre([x], ls, { retenues }))[0].raison_code;
  const ok = [{ vendeur: 'plateforme', source: 'facture inventée : déduite des versements' }];
  assert.equal(code(ok), 'commission-retenue-sur-versements');
  assert.equal(code([{ vendeur: 'plateforme', source: 'court' }]), 'aucune-ligne-au-montant');
  assert.equal(code(ok, { ...p, type: 'avoir', montant: -1500 }), 'aucune-ligne-au-montant');
  assert.equal(joindre([p], [L('l1', '2025-05-03', -1500, 'PLATEFORME')], { retenues: ok })[0].ligne, 'l1');
  assert.ok(retenuesVersements(cfg.retenuesVersements).includes('booking'));
  assert.match(lire('api/_compta_base.js'), /retenues: CFG_CLASSEMENT\.retenuesVersements/);
});

test('A-15 liste des cas : référence de paiement sans ligne, fenêtre au-delà des lignes lues : dit aussi', () => {
  assert.deepEqual(jouer([P('a', '2025-12-30', 1500), P('b', '2025-05-02', 1600)], [L('z', '2025-12-31', -1, 'X')]), { a: 'fenetre-au-dela-des-lignes', b: 'ref-paiement-aucune-ligne' });
});
