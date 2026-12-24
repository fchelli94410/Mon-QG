// Lot A77n (action 77, 24/12/2026) : branchement du journal LMNP (api/_compta_journal_lmnp.js) avec la liste fermée des journaux.
// Base d'essai recopiée de tests/compta-lotA77d.test.js (lignes 1-60), données inventées.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { CLES, acquisitionsLues, biensAPart, rangerJournalLmnp, relevesDuJournal } from '../api/_compta_journal_lmnp.js';
import { casesRangees } from '../api/_compta_cases_lmnp.js';
import { ARRETS, RAISONS, codesPublics, messageJournalLmnp } from '../compta/preuves/journal-message.js';
import { opAutorisee } from '../api/_compta_acces.js';
import { creerFaits, stockageMemoire, cleFait, cleDoc, cleJeu, cleFin } from '../api/_faits.js';
import { depotMemoire } from '../api/_pieces.js';
import { VERSION_JEU_CLASSEMENT, empreinteConfig } from '../compta/faits/classement.js';
import { VERSION_VERDICTS } from '../compta/preuves/verdicts.js';
import { empreinteVerdicts, verdictsDuJeu } from '../compta/faits/classement-verdicts.js';
import { VERSION_LIASSE } from '../compta/preuves/liasse.js';
import { signatureFinLmnp } from '../compta/preuves/fin-lmnp.js';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { ecrituresFinAnnee } from '../compta/preuves/journal-fin-annee.js';
import { comparerFec } from '../compta/preuves/fec-comptes.js';
import { VERSION_GERANT } from '../compta/faits/gerant.js';
import { VERSION_AIRBNB } from '../compta/faits/airbnb.js';

const req = createRequire(import.meta.url), JOURNAL = req('../config/journal-entites.json').lmnp;
const AN = 2031, MAJ = '2031-12-31T01:00:00.000Z', S1 = 'a'.repeat(64), S2 = 'b'.repeat(64), S3 = 'c'.repeat(64); // inventé
const CFG = { ...JOURNAL, comptes: { BA: '512910', BB: '512920' }, journaux: { BA: { code: 'BA', lib: 'Banque A' }, BB: { code: 'BB', lib: 'Banque B' } }, intermediaires: {} };
const CFGC = { regles: [{ id: 'perso', sens: 'debit', categorie: { type: 'perso' } }, { id: 'charge', sens: 'debit', categorie: { type: 'lmnp', compte: '614000' } }, { id: 'piece', sens: 'debit', categorie: { type: 'piece' } }], prets: [], quotesParts: { partage: { num: 1, den: 3, source: 'x' } } };
const L = (compte, releve, rang, date, montant) => ({ compte, releve, rang, date, montant, libelle: `ZORGLUB ${rang}` });
const BANQUE = [L('BA', S1, 1, '2031-02-03', -5000), L('BA', S1, 2, '2031-03-04', -700), L('BA', S2, 1, '2031-12-28', -300), L('BA', S2, 2, '2032-01-05', -900), L('BA', S3, 1, '2032-01-20', -40), L('BB', S1, 1, '2031-06-01', -250)];
const C = (l, regle) => { const k = CFGC.regles.find((r) => r.id === regle).categorie; return { id: `${l.compte}|${l.releve}|${l.rang}#0`, compte: l.compte, date: l.date, date_achat: null, montant: l.montant, regle, type: k.type, pcg: k.compte ?? null, bien: null, statut: k.type === 'piece' ? 'piece-attendue' : 'classee', raison: null, journal_ok: true }; };
const R = (sha, du, au, ancien, nouveau) => ({ doc: `doc:${sha}:releves-faits-v9`, du, au, ancien, nouveau });
const COMPTES = () => [
  { compte: 'ba-courant', banque: 'BA', solde_ouverture: 10000, solde_31_12: 4000, releves: [R(S1, '2031-01-01', '2031-12-23', 10000, 4300), R(S2, '2031-12-24', '2032-01-15', 4300, 3100), R(S3, '2032-01-16', '2032-01-31', 3100, 3060)] },
  { compte: 'bb-courant', banque: 'BB', solde_ouverture: 250, solde_31_12: 0, releves: [R(S1, '2031-01-01', '2031-12-31', 250, 0)] }];
const F = (journal, num, date, compte, montant) => ({ journal_fec: journal, date, compte_fec: compte, reference: null, libelle_imprime: 'ZORGLUB', montant: Math.abs(montant), sens_fec: montant > 0 ? 'D' : 'C', champs: { ecriture_num: num, piece_date: null, debit: Math.max(montant, 0), credit: Math.max(-montant, 0) } });
const FEC = [F('HA', '1', '2031-03-04', '614000', 700), F('HA', '1', '2031-03-04', '108000', -700)], PREC = [F('OD', '1', '2030-12-31', '213000', 9000), F('OD', '1', '2030-12-31', '101000', -9000)];

async function jeu(faits, mot, an, valeur) { const cle = cleJeu(mot, an, valeur); await faits.ajouter([[cle, valeur], [cleFin(mot, an, new Date('2026-01-02T01:00:00.000Z')), { jeu: cle, version_code: 'x' }]]); return cle; } // inventé
async function fec(faits, an, lignes, sha, nombre = lignes.length) {
  const doc = cleDoc(sha, 'fec-1');
  await faits.ajouter([[doc, { nom: 'fec.txt', sources: ['x'], modifie: null, pages: null, origine: 'tableur', version_code: 'fec-1', texte_sha: sha }], ...lignes.map((v, i) => [cleFait({ type: 'fec', sha, position: 10 + i, version: 'fec-1' }), { ...v, texte_sha: sha }])]);
  return jeu(faits, 'fec', an, { regle: 'r', version_code: 'fec-1', doc, fichier: { id: 'x', modifie: null }, lignes: nombre, totaux: {}, docs_sans_fait: 0 });
}
const PIECES = [{ ligne: `BA|${S1}|2#0`, verdict: 'reliee', montant_ocr: false, biens: ['b9'], pieces: ['p1'] }];
/** base en mémoire complète ; o retire ou remplace une entrée */
async function base(o = {}) {
  const depot = depotMemoire([]), faits = creerFaits(stockageMemoire()); depot.faits = faits;
  const vs = { maj: MAJ, banque_maj: MAJ, version: VERSION_VERDICTS, verdicts: o.verdicts || PIECES };
  await depot.etatEcrire(`base-banque:${AN}`, { maj: MAJ, lignes: [] }); await depot.etatEcrire(`base-liens:${AN}`, { maj: MAJ, liens: [] }); await depot.etatEcrire(`base-verdicts:${AN}`, vs);
  const cl = { version_code: VERSION_JEU_CLASSEMENT, config_sha: empreinteConfig(CFGC), verdicts_sha: empreinteVerdicts(o.verdicts || PIECES), lignes: [C(BANQUE[0], 'perso'), C(BANQUE[1], 'charge'), C(BANQUE[2], 'perso'), C(BANQUE[5], 'perso')], ...(o.cl || {}) };
  if (o.cl !== null) await jeu(faits, 'classement', AN, cl);
  if (o.comptes !== null) await jeu(faits, 'releves', AN, { complet: true, comptes: o.comptes || COMPTES() });
  if (o.prec !== null) await fec(faits, AN - 1, o.prec || PREC, 'd'.repeat(64), o.nPrec);
  const cleFec = o.fec === null ? null : await fec(faits, AN, o.fec || FEC, 'e'.repeat(64), o.nFec);
  if (o.liasse) await depot.etatEcrire(`base-liasse:${AN}`, { an: AN, version: VERSION_LIASSE, maj: MAJ, banque_maj: MAJ, fec_jeu: cleFec, cases: [], juge: null, juge_sha: null, prec_sha: null, accuse_sha: null, prets_sig: null, f2031_jeu: null,
    interets_courus: { an: AN, statut: 'prouve', complet: true, od: [], total_lu: 0, prets: [], manquants: [], causes: [] }, fin_lmnp: { sources_sha: await signatureFinLmnp({ fx: faits, an: AN, precA: null }), acquisitions: ACQ, ouverture: { statut: 'lu-cabinet', compteurs: { ecarts: 0 } } }, ...(typeof o.liasse === 'object' ? o.liasse : {}) });
  return { depot, faits };
}
const ACQ = { an: AN, controle: [], raisons: [], gerants_sans_jeu: [], acquisitions: [{ source: 'fec' }] };
const lancer = (b, o = {}) => rangerJournalLmnp(AN, { depot: b.depot, faits: b.faits, banque: async () => ({ ok: true, lignes: BANQUE }), porte: async () => {}, maintenant: () => MAJ, cfgClassement: CFGC, cfg: CFG, ...o });
const lu = async (b) => Promise.all(CLES(AN).map((c) => b.depot.etatLire(c)));
const codes = (r) => r.raisons.map((x) => x.code);


test('cfg mal formée (code de carte égal à celui d\'une banque) : clés rangées en erreur, réponse journal-en-erreur', async () => {
  for (const cfg of [{ ...CFG, journal_carte: { code: 'BA', lib: 'Carte' } }, { ...CFG, journal_intermediaires: { code: 'PX', lib: 'Autre' } }]) {
    const b = await base(), r = await lancer(b, { cfg }); assert.deepEqual([r.ok, r.code], [false, 'journal-en-erreur']);
    for (const x of await lu(b)) { assert.equal(x.erreur, 'journal-en-erreur'); assert.equal(x.journal, undefined); }
  }
});

test('clé réécrite une fois, puis deuxième passage avec les mêmes sources : deja, aucune écriture', async () => {
  const b = await base(), r = await lancer(b); assert.equal(r.ok, true); assert.equal(r.deja, false);
  const j = (await lu(b))[0].journal; for (const e of j.ecritures) assert.notEqual(e.journalLib, e.journal);
  let n = 0; const e = b.depot.etatEcrire.bind(b.depot); b.depot.etatEcrire = async (k, v) => { n += 1; return e(k, v); };
  const s = await lancer(b); assert.equal(s.deja, true); assert.equal(n, 0);
});
