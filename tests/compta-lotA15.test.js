// Lot A-15 (action 15 de la feuille de route, 22/12/2026) : factures LMNP restantes classées par règle fixe écrite.
//  - un moyen de paiement (« carte bancaire ») n'est pas une référence de paiement ;
//  - raisons plus précises : document sans demande de paiement, fenêtre au-delà des lignes lues ;
//  - test bloquant « 0 pièce classée hors règle » : tout lien porte une règle de la liste fermée, tout non-lien une raison codée.
// Tests écrits AVANT le code. Données inventées (montants entiers en centimes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { joindre, retenuesVersements } from '../compta/preuves/joindre.js';
import { REGLES_LIENS, avecCodes } from '../compta/preuves/raisons.js';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const cfg = JSON.parse(lire('config/classement.json'));
const GROUPES = [{ vendeur: 'boutique', libelle: ['boutique'], source: 'x' }];
const L = (id, date, montant, libelle = 'PAIEMENT BOUTIQUE') => ({ id, compte: 'banque1', date, montant, libelle });
const P = (cle, date, montant, extra = {}) => ({ cle, type: 'facture', vendeur: 'Boutique Essai', date, montant, montant_verifie: true, ref_paiement: `REF-${cle}`, ...extra });
const jouer = (ps, ls, groupes = GROUPES) => Object.fromEntries(avecCodes(joindre(ps, ls, { groupes })).map((x) => [x.piece, x.ligne || x.raison_code]));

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
  const code = new Set([...[...j.matchAll(/suffixe\(p, ([^\n]*?)\), raison: null/g)].flatMap((m) => [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1])), ...[...g.matchAll(/'(gerant-1:[a-z-]+)'/g)].map((m) => m[1])]);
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
  assert.equal(code(ok, { ...p, type: 'ticket' }), 'aucune-ligne-au-montant');
  assert.equal(joindre([p], [L('l1', '2025-05-03', -1500, 'PLATEFORME')], { retenues: ok })[0].ligne, 'l1');
  assert.ok(retenuesVersements(cfg.retenuesVersements).includes('booking'));
  // les options sont dans api/_compta_reportees.js depuis le lot factures-dites-1 : la base les prend là
  assert.match(lire('api/_compta_reportees.js'), /retenues: CLASSEMENT\.retenuesVersements/); assert.match(lire('api/_compta_base.js'), /OPTIONS_LIENS/);
});

test('A-15 liste des cas : référence de paiement sans ligne, fenêtre au-delà des lignes lues : dit aussi', () => {
  assert.deepEqual(jouer([P('a', '2025-12-30', 1500), P('b', '2025-05-02', 1600)], [L('z', '2025-12-31', -1, 'X')]), { a: 'fenetre-au-dela-des-lignes', b: 'ref-paiement-aucune-ligne' });
});

test('A-15 relecture 2 : moyen de paiement sur la pièce d’un vendeur configuré : règle d’avant gardée (mots de libellé de la config)', () => {
  const p = P('a', '2025-05-02', 1500, { ref_paiement: 'carte bancaire' }), l = L('l1', '2025-05-03', -1500, 'CB BTQ 75'); // inventé
  assert.equal(joindre([p], [l], { groupes: [{ vendeur: 'boutique', libelle: ['btq'] }] })[0].regle, 'ref_paiement');
});

test('A-15 : plusieurs lignes possibles pour une référence de paiement : toujours « ambigu », jamais la plus proche', () => {
  assert.deepEqual(jouer([P('a', '2025-10-20', 1500)], [L('l1', '2025-10-21', -1500), L('l2', '2025-11-15', -1500)]), { a: 'ambigu-ref-paiement' });
});
