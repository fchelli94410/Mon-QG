// Lot raisons-veille-1 (28/12/2026) : raisons exactes d'un achat de carte de décembre « à prouver » quand des pièces du même vendeur
// sont vues dans la fenêtre (remplace « pièces du même vendeur sans égalité unique au centime », trop large). Écrit AVANT le code, un essai
// par cas de docs/lancements/LOT-raisons-veille-1.json. Données INVENTÉES (dépôt public) : exercice 2030, vendeurs, montants, empreintes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { veilleCloture, causesPiece, VERSION_VEILLE } from '../compta/preuves/veille-cloture.js';
import { VERSION_LECTEUR } from '../compta/preuves/releves.js';
import { VERSION_RELEVES, REGLES_JEU_RELEVES } from '../compta/faits/releves.js';

const AN = 2030; // inventé
const REGLES = {
  version: 'veille-cloture-2',
  interets: '^\\[date imprimée : \\d{2}/\\d{2}/\\d{4}\\] \\| INTERETS DEBITEURS\\b',
  banques: { BQA: { carte: 'jour-imprime', forme_carte: '^CARTE (?<j>\\d{2})/(?<m>\\d{2})(?:/(?<a>\\d{2}|\\d{4}))? ', dates: '(?<!\\d)\\d{2}/\\d{2}(?:/\\d{2}(?:\\d{2})?)?(?!\\d)', pas_carte: ['^VIR '], frais_change: ['^FRAIS DEVISE '] } }
};
const E1 = 'e'.repeat(64); // inventé
const jeu = (comptes) => ({ version_code: VERSION_RELEVES, regles_jeu: REGLES_JEU_RELEVES, comptes, docs: [], a_prouver: [] });
const cpt = (releves) => ({ compte: 'cpt-a', banque: 'BQA', chaine: true, debut_couvert: true, fin_couverte: true, releves, cartes: [] });
const releve = (e, du, au, operations) => ({ doc: `x:${e}`, du, au, equilibre: true, operations });
const piece = (cle, plus = {}) => ({ cle, type: 'facture', vendeur: 'Locatout', montant: 4200, montant_verifie: true, devise: 'EUR', date: '2030-12-30', ...plus }); // inventé
/** une ligne de carte datée du 30/12, débitée en janvier, et les pièces vues */
function V(pieces, libelle = 'CARTE 30/12 LOCATOUT', montant = -4200) { // inventé
  const l = { releve: E1, rang: 1, id: `BQA|${E1}|1`, version_lecteur: VERSION_LECTEUR, compte: 'cpt-a', date_op: '2031-01-05', montant, libelle };
  return veilleCloture(AN, {
    aujourdhui: '2031-03-01', regles: REGLES, entite: 'LMNP', comptes: [{ id: 'cpt-a', banque: 'BQA', entites: ['LMNP'], debut: '2030-01-01', fin: null }],
    clos: jeu([cpt([releve('d'.repeat(64), '2030-12-01', '2030-12-31', 0)])]), suivant: jeu([cpt([releve(E1, '2031-01-01', '2031-01-31', 1)])]),
    lignes: [l], pieces: { clos: pieces, suivant: [] }, liens: [], detteCarte: { an: AN, etat: 'sans-carte', comptes: [] }, dettesEcrites: []
  }).operations[0];
}

test('version du module montée', () => { assert.equal(VERSION_VEILLE, 'veille-cloture-3'); });

test('cas 1 : plusieurs pièces, une seule retenue égale au centime ; avec écartées au même chiffre', () => {
  const o = V([piece('a#1'), piece('b#1', { montant: 990 })]); // inventé
  assert.equal(o.raison, 'plusieurs pièces du même vendeur : une seule retenue égale au centime');
  assert.equal(o.statut, 'a-prouver'); assert.equal(o.motif, 'achat-date'); assert.deepEqual(o.pieces, ['a#1', 'b#1']);
  const e = V([piece('a#1'), piece('b#1', { montant_verifie: false }), piece('c#1', { type: 'devis' })]); // inventé
  assert.equal(e.raison, 'plusieurs pièces du même vendeur : une seule retenue égale au centime ; dont 2 au même chiffre écartées : type hors facture et ticket, montant non vérifié');
});

test('cas 2 : plusieurs pièces retenues égales au centime (et écartée au même chiffre)', () => {
  assert.equal(V([piece('a#1'), piece('b#1', { type: 'ticket' })]).raison, 'plusieurs pièces retenues égales au centime'); // inventé
  assert.equal(V([piece('a#1'), piece('b#1'), piece('c#1', { devise: 'USD' })]).raison, 'plusieurs pièces retenues égales au centime ; dont 1 au même chiffre écartée : devise autre que EUR'); // inventé
});

test('cas 3 : plusieurs pièces, aucune retenue ; suffixe seulement pour les pièces au même chiffre, montant illisible jamais compté', () => {
  assert.equal(V([piece('a#1', { montant: 100 }), piece('b#1', { montant: 200 })]).raison, 'pièces du même vendeur : aucune retenue égale au centime'); // inventé
  assert.equal(V([piece('a#1', { montant_verifie: false }), piece('b#1', { type: 'ticket', devise: 'USD' }), piece('c#1', { montant: '4200' })]).raison, // inventé
    'pièces du même vendeur : aucune retenue égale au centime ; dont 2 au même chiffre écartées : montant non vérifié, devise autre que EUR');
});

test('cas 4 : une seule pièce vue, non retenue : toutes ses causes, ordre fixe ; une cause par essai', () => {
  const R = 'une seule pièce du vendeur dans la fenêtre : ';
  const un = [[{ type: null }, 'type illisible'], [{ type: '' }, 'type illisible'], [{ type: 'avoir' }, 'type hors facture et ticket'], [{ montant_verifie: false }, 'montant non vérifié'],
    [{ devise: null }, 'devise absente'], [{ devise: '' }, 'devise absente'], [{ devise: 'USD' }, 'devise autre que EUR'], [{ montant: null }, 'montant illisible'], [{ montant: 1.5 }, 'montant illisible'],
    [{ montant: '4200' }, 'montant illisible'], [{ montant: 990 }, 'montant différent']]; // inventé
  for (const [plus, cause] of un) assert.equal(V([piece('a#1', plus)]).raison, R + cause, JSON.stringify(plus));
  assert.equal(V([piece('a#1', { type: 'Facture', montant_verifie: 1, devise: 'eur', montant: 990 })]).raison, // inventé
    `${R}type hors facture et ticket, montant non vérifié, devise autre que EUR, montant différent`);
});

test('cas 5 : une seule pièce vue et retenue : aucune raison, suite du jugement inchangée', () => {
  const o = V([piece('a#1')]); // inventé
  assert.equal(o.statut, 'facture-de-l-exercice'); assert.equal(o.raison, undefined);
});

test('cas 6 : pièce à date ou vendeur illisible : jugée avant, inchangée', () => {
  assert.equal(V([piece('a#1'), piece('b#1', { date: '30/12' })]).raison, 'pièce à date ou vendeur illisible'); // inventé
});

test('exactes() = aucune cause : même condition que l\'ancien filtre (grille)', () => {
  const ancien = (p, l) => ['facture', 'ticket'].includes(p.type) && p.montant_verifie === true && p.devise === 'EUR' && Number.isSafeInteger(p.montant) && p.montant === -l.montant;
  const l = { montant: -4200 }; // inventé
  for (const type of [null, '', 'Facture', 'avoir', 'facture', 'ticket', 'devis']) for (const montant_verifie of [true, 'true', 1, false, undefined])
    for (const devise of [null, '', 'eur', 'USD', 'EUR', undefined]) for (const montant of [4200, 1.5, '4200', NaN, -0, -4200, 0, 990, null]) {
      const p = { type, montant_verifie, devise, montant };
      assert.equal(causesPiece(p, l).length === 0, ancien(p, l), JSON.stringify(p));
    }
  assert.equal(causesPiece({ type: 'x', montant_verifie: false, devise: 'USD', montant: 1 }, l).length, 4);
});

test('statut, motif et pièces inchangés par le lot (raison seule changée)', () => {
  for (const ps of [[piece('a#1'), piece('b#1', { montant: 990 })], [piece('a#1', { montant: 990 })], [piece('a#1'), piece('b#1')]]) { // inventé
    const o = V(ps);
    assert.equal(o.statut, 'a-prouver'); assert.equal(o.motif, 'achat-date'); assert.deepEqual(o.pieces, ps.map((p) => p.cle).sort());
  }
});
