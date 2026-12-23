// Lot A26c (action 26, 22/12/2026) : tests écrits AVANT le code. Données inventées (montants en centimes entiers).
// 1. Le juge des pièces (jugerLignes) donne aussi un verdict aux lignes classées « lmnp » (règle 4 : tout chiffre est prouvé
//    par un document ET la banque) ; les autres types (perso, interne…) restent sans verdict.
// 2. La liasse ne dit une ligne rapprochée prouvée que si : verdict « reliee », montant de la pièce vérifié sur son texte
//    (montant_ocr false) et aucun bien de la ligne ni de ses pièces à quote-part non prouvée.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jugerLignes, VERSION_VERDICTS } from '../compta/preuves/verdicts.js';
import { liasse2033B } from '../compta/preuves/liasse.js';
import { createRequire } from 'node:module';

const REGLES = createRequire(import.meta.url)('../config/liasse_is.json').resultat;

const L = (/** @type {string} */ id, /** @type {string} */ type, extra = {}) => ({ id, compte: 'banque1', date: '2025-03-10', montant: -1000, libelle: `Fournisseur ${id}`, regle: 'r', type, ...extra }); // inventé
const P = (/** @type {string} */ cle, domaine = 'lmnp') => ({ cle, domaine, type: 'facture', vendeur: 'Fournisseur', date: '2025-03-05', montant: 1000, montant_verifie: true, bien: 'b' }); // inventé

test('version du juge montée', () => assert.equal(VERSION_VERDICTS, 'verdicts-4'));

test('lignes « lmnp » jugées comme « piece » ; perso, interne, prêt : jamais', () => {
  const ls = [L('a', 'piece'), L('b', 'lmnp'), L('c', 'perso'), L('d', 'interne'), L('e', 'pret'), L('f', 'lmnp', { montant: -2000 })];
  const r = jugerLignes(ls, [{ piece: 'p1', ligne: 'b', regle: 'unique', raison: null }], [P('p1')]);
  assert.deepEqual(r.verdicts.map((v) => v.ligne).sort(), ['a', 'b', 'f']);
  const b = r.verdicts.find((v) => v.ligne === 'b');
  assert.equal(b.verdict, 'reliee'); assert.equal(b.montant_ocr, false);
  assert.equal(r.verdicts.find((v) => v.ligne === 'f').verdict, 'a-prouver');
});

test('ligne « lmnp » illisible : verdict à prouver, jamais oubliée ; pièce d\'un autre domaine : perso', () => {
  const r = jugerLignes([L('x', 'lmnp', { montant: 10.5 }), L('y', 'lmnp')], [{ piece: 'p2', ligne: 'y', regle: 'unique', raison: null }], [P('p2', 'perso')]);
  assert.equal(r.verdicts.find((v) => v.ligne === 'x').verdict, 'a-prouver');
  assert.equal(r.verdicts.find((v) => v.ligne === 'y').verdict, 'perso');
});

// liasse : un compte 606 de 10,00 rapproché d'une seule ligne
const FEC = [{ cle: 'a', compte: '606000', journal: 'OD', date: '2025-06-30', debit: 1000, credit: 0, libelle: 'a' }]; // inventé
const ECARTS = { comptes: [{ compte: '606000', egal: 1000, rapprochees: [{ ligne: 'b1', montant: 1000 }], pieces: [] }], ecarts: [] };
const liasse = (/** @type {any} */ v, o = {}) => liasse2033B({ an: 2025, fec: FEC, ecarts: ECARTS, verdicts: [{ ligne: 'b1', ...v }], lignes: [{ id: 'b1', bien: null }],
  pieces: [{ cle: 'p1', bien: 'qp' }, { cle: 'p2', bien: 'b' }], acceptes: [], juge: null, journauxOuverture: ['AN'], regles: REGLES, sources: {}, biensQuotePart: ['qp'], ...o });
const c242 = (/** @type {any} */ r) => r.cases.find((/** @type {any} */ x) => x.case === '242');

test('liasse : reliée, montant vérifié, pièce d\'un bien sans quote-part = prouvée', () => {
  const r = liasse({ verdict: 'reliee', montant_ocr: false, pieces: ['p2'], biens: ['b'] });
  assert.equal(c242(r).prouve_centimes, 1000);
});

test('liasse : montant de la pièce lu par OCR seulement, ou contrôle absent = à prouver', () => {
  for (const v of [{ verdict: 'reliee', montant_ocr: true, pieces: ['p2'], biens: ['b'] }, { verdict: 'reliee', pieces: ['p2'], biens: ['b'] }]) {
    const r = liasse(v);
    assert.equal(c242(r).prouve_centimes, 0);
    assert.match(c242(r).causes[0].cause, /montant de la pièce non vérifié/);
  }
});

test('liasse : ligne sans bien reliée à une pièce d\'un bien à quote-part non prouvée = à prouver', () => {
  for (const v of [{ verdict: 'reliee', montant_ocr: false, pieces: ['p1'], biens: [] }, { verdict: 'reliee', montant_ocr: false, pieces: [], biens: ['qp'] }]) {
    const r = liasse(v);
    assert.equal(c242(r).prouve_centimes, 0);
    assert.match(c242(r).causes[0].cause, /quote-part du bien qp non prouvée/);
  }
});
