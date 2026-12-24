// Lot A51e (étape 51, 23/12/2026) : règle config/decisions-compta.json › lmnp-journal-passage alignée sur le code.
// Fige que l'écriture d'un achat détaillé de carte à débit différé prend la date d'achat du relevé, jamais la date de la
// facture reliée, que celle-ci soit lue ou non. Cas de docs/lancements/LOT-A51e.json. Pièces, vendeurs, biens et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';

const req = createRequire(import.meta.url), CFG0 = req('../config/journal-entites.json').lmnp;
const AN = 2031;
const CFG = { ...CFG0, comptes: { A: '512910' }, journaux: { A: { code: 'BA', lib: 'Banque A' } }, intermediaires: {} };
const CFGC = { prets: [], quotesParts: {}, regles: [{ id: 'piece', sens: 'debit', categorie: { type: 'piece' } }] };
const BIENS = [{ id: 'b1', nom: 'Bien Un (studio)', nomCourt: 'Bien Un', type: 'bien' }];
const AN_VIDE = [{ compte: '213000', debit: 5000, credit: 0 }, { compte: '108000', debit: 0, credit: 5000 }];
const cle = (/** @type {any} */ l) => `${l.compte}|${l.releve}|${l.rang}`;
// prélèvement de la carte à débit différé (inventé) et un achat détaillé du relevé de carte, relié à une facture
const prelevement = (/** @type {string} */ date, /** @type {number} */ montant) => ({ compte: 'A', releve: 'r1', rang: 1, date, montant, libelle: 'CARTE DEBIT DIFFERE', });
const achat = (/** @type {any} */ l, /** @type {string} */ dateAchat, /** @type {number} */ montant) => ({ id: `${cle(l)}#1`, compte: l.compte, date: l.date, date_achat: dateAchat, montant, regle: 'piece', type: 'piece', pcg: null, bien: null, statut: 'piece-reliee', raison: null, journal_ok: true, pieces: ['f#1'] });
const facture = (/** @type {string} */ date, /** @type {number} */ montant) => ({ cle: 'f#1', domaine: 'lmnp', type: 'facture', theme: 'menage', bien: 'b1', bien_du_dossier: 'b1', vendeur: 'Vendeur Zorglub', remarque: 'lessive', date, montant, devise: 'EUR', montant_verifie: true, montant_ocr: false, periode_du: null, periode_au: null });
const verdicts = (/** @type {any} */ u) => ({ ok: true, sha: 'x', parLigne: new Map([[u.id, [{ ligne: u.id, verdict: 'reliee', montant_ocr: false, pieces: u.pieces, biens: [] }]]]) });
/** écriture de l'achat de carte : date de prélèvement, date d'achat, date de facture, montant en centimes (inventé) */
function ecritureAchat(/** @type {string} */ datePrelevement, /** @type {string} */ dateAchat, /** @type {string | null} */ dateFacture, /** @type {number} */ centimes) {
  const l = prelevement(datePrelevement, -centimes), u = achat(l, dateAchat, -centimes);
  const j = journalLmnp({ an: AN, banque: [l], classement: [u], cfgClassement: CFGC, cfg: CFG, ouvertures: AN_VIDE, biensQuotePart: [], biensConnus: BIENS, pieces: dateFacture ? [facture(dateFacture, centimes)] : [], verdicts: verdicts(u) });
  assert.equal(j.erreur, undefined);
  assert.equal(j.statut, 'brouillon', 'journal gardé en brouillon');
  const e = j.ecritures.filter((/** @type {any} */ x) => x.source === u.id);
  assert.equal(e.length, 1, 'une écriture pour l\'achat de carte');
  assert.equal(e[0].journal, CFG.journal_carte.code);
  return e[0];
}

test('A51e : achat de carte relié à une facture datée après l\'achat (expédition) : écriture à la date d\'achat, jamais à celle de la facture', () => {
  const e = ecritureAchat('2031-03-10', '2031-03-02', '2031-03-08', 1200); // 12,00 € inventés
  assert.equal(e.date, '2031-03-02');
  assert.notEqual(e.date, '2031-03-08');
});

test('A51e : facture datée avant l\'achat, ou facture non lue : toujours la date d\'achat, jamais un mélange', () => {
  assert.equal(ecritureAchat('2031-05-15', '2031-05-06', '2031-04-28', 4590).date, '2031-05-06'); // 45,90 € inventés
  assert.equal(ecritureAchat('2031-05-15', '2031-05-06', null, 4590).date, '2031-05-06');
});

test('A51e : achat de fin décembre facturé en janvier suivant : date d\'achat (date d\'attente), journal en brouillon', () => {
  const e = ecritureAchat('2031-12-30', '2031-12-27', '2032-01-04', 8900); // 89,00 € inventés
  assert.equal(e.date, '2031-12-27');
});
