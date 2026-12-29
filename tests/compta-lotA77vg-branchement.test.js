// Lot A77vg (étape 77) : branchement au journal LMNP (api/_compta_journal_lmnp.js) des virements d'un gérant et des factures réglées d'une conciergerie.
// Base d'essai recopiée de tests/compta-lotA77n-branchement.test.js, données inventées.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { CLES, rangerJournalLmnp } from '../api/_compta_journal_lmnp.js';
import { creerFaits, stockageMemoire, cleFait, cleDoc, cleJeu, cleFin } from '../api/_faits.js';
import { depotMemoire } from '../api/_pieces.js';
import { VERSION_JEU_CLASSEMENT, empreinteConfig } from '../compta/faits/classement.js';
import { VERSION_VERDICTS } from '../compta/preuves/verdicts.js';
import { empreinteVerdicts } from '../compta/faits/classement-verdicts.js';
import { VERSION_LIASSE } from '../compta/preuves/liasse.js';
import { VERSION_CONCIERGERIE, ecrituresConciergerie } from '../compta/preuves/journal-conciergerie.js';
import { ecrituresAutreProfil } from '../compta/preuves/journal-autre-profil.js';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { VERSION_VIREMENTS_GERANTS } from '../compta/preuves/virements-gerants.js';
import { BIENS, GERANT, K, RECAP, REGLE, annee } from './aide-gerant-paye.js';
import { signatureFinLmnp } from '../compta/preuves/fin-lmnp.js';

const req = createRequire(import.meta.url), JOURNAL = req('../config/journal-entites.json').lmnp;
const AN = 2031, MAJ = '2031-12-31T01:00:00.000Z', S1 = 'a'.repeat(64), S2 = 'b'.repeat(64), S3 = 'c'.repeat(64); // inventé
const CFG = { ...JOURNAL, comptes: { BA: '512910', BB: '512920' }, journaux: { BA: { code: 'BA', lib: 'Banque A' }, BB: { code: 'BB', lib: 'Banque B' } }, comptes_pieces: JOURNAL.comptes_pieces };
const CFGC = { regles: [REGLE, { id: 'cleerz', sens: 'debit', categorie: { type: 'intermediaire', source: 'cleerz-courbevoie' } }, { id: 'perso', sens: 'debit', categorie: { type: 'perso' } }, { id: 'charge', sens: 'debit', categorie: { type: 'lmnp', compte: '614000' } }, { id: 'piece', sens: 'debit', categorie: { type: 'piece' } }], prets: [], quotesParts: { partage: { num: 1, den: 3, source: 'x' } } };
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
const lancer = (b, o = {}) => rangerJournalLmnp(AN, { premiereAnnee: 9999, depot: b.depot, faits: b.faits, banque: async () => ({ ok: true, lignes: BANQUE }), porte: async () => {}, maintenant: () => MAJ, cfgClassement: CFGC, cfg: CFG, ...o });
const lu = async (b) => Promise.all(CLES(AN).map((c) => b.depot.etatLire(c)));

const jambe = (j, source, compte) => j.journal.ecritures.filter((e) => e.source === source).flatMap((e) => e.lignes.filter((l) => l.compte === compte).map((l) => l.statut));
const soldes = (j) => Object.fromEntries(Object.entries(j.journal.balance).map(([c, y]) => [c, [y.debit, y.credit, y.solde]]));
/** année d'un gérant qui paie, versée sur le compte BB */
async function payee(regle = 'charge') {
  const w = annee({ compte: 'BB', releve: S1, rang: 10 }), cs = COMPTES(), somme = w.banque.reduce((s, l) => s + l.montant, 0); cs[1].solde_31_12 = somme; cs[1].releves[0].nouveau = somme;
  const b = await base({ liasse: true, comptes: cs, cl: { lignes: [C(BANQUE[0], 'perso'), C(BANQUE[1], regle), C(BANQUE[2], 'perso'), C(BANQUE[5], 'perso'), ...w.classement] } });
  await jeu(b.faits, GERANT, AN, w.lot); await jeu(b.faits, RECAP, AN, w.recap); for (const [sha, x] of Object.entries(w.textes)) await b.depot.etatEcrire(`texte-piece:${sha}`, x);
  const k = `base-liasse:${AN}`, l = await b.depot.etatLire(k); await b.depot.etatEcrire(k, { ...l, fin_lmnp: { ...l.fin_lmnp, sources_sha: await signatureFinLmnp({ fx: b.faits, an: AN, precA: null }) } });
  return { b, w, o: { biensConnus: BIENS, banque: async () => ({ ok: true, lignes: [...BANQUE, ...w.banque] }) } };
}

test('gérant payé : douze virements et leurs parts reliés dans le journal rangé, sans rien changer d\'autre ; second passage : rien réécrit', async () => {
  const { b, w, o } = await payee(), r = await lancer(b, o), [j] = await lu(b); assert.equal(r.ok, true, JSON.stringify(r)); assert.ok(j.sources.versions.includes(VERSION_VIREMENTS_GERANTS)); assert.equal(j.lettrage.comptes.some((c) => c.compte === K && c.groupes.length), false);
  for (const l of w.banque) { const s = `BB|${S1}|${l.rang}`; assert.deepEqual(jambe(j, s, K), ['reliee'], s); assert.deepEqual(jambe(j, `gerant-lots|${AN}|${s}#0`, K), ['reliee'], s); }
  assert.equal((await lancer(b, o)).deja, true);
  // même monde, journal qui ne reçoit pas la liste : mêmes montants et mêmes soldes
  const s = await payee(); await lancer(s.b, { ...s.o, modules: { journalLmnp: (e) => journalLmnp({ ...e, lettres: [] }) } }); const [k] = await lu(s.b); assert.deepEqual(jambe(k, `BB|${S1}|11`, K), ['a-prouver']); assert.deepEqual(soldes(k), soldes(j));
});

/** conciergerie d'essai : une facture reliée, réglée par la ligne BA 2 ; reglees : le lien rendu au lettrage */
const DOC = 'doc:f', FACTURE = `conciergerie|${AN}|${DOC}`, KC = JOURNAL.intermediaires['cleerz-courbevoie'], LIGNE = `BA|${S1}|2`;
const conciergerie = (reglees = [{ source: DOC, ligne: `${LIGNE}#0`, date: '2031-03-04' }]) => () => ({ version: VERSION_CONCIERGERIE, ecartees: [], familles: [{ famille: 'cleerz-courbevoie', etat: 'complete', conciergerie: true, biens: ['courbevoie'], raisons: [], causes: [], attendu: null, reglees }],
  od: [{ journal: 'PG', journalLib: 'Intermédiaires', date: '2031-02-28', piece: 'f', piece_ref: null, source: FACTURE, lib: 'Facture', statut: 'reliee', lignes: [{ compte: '622600', debit: 700, credit: 0, statut: 'reliee', raison: null }, { compte: KC, debit: 0, credit: 700, statut: 'reliee', raison: null }] }] }); // inventé
const avecCleerz = (x = {}) => ({ liasse: true, verdicts: [], cl: { lignes: [C(BANQUE[0], 'perso'), C(BANQUE[1], 'cleerz'), C(BANQUE[2], 'perso'), C(BANQUE[5], 'perso')] }, ...x });

test('conciergerie : le lien d\'une facture réglée arrive au lettrage et sa ligne de banque devient reliée ; sans lien : à prouver', async () => {
  const b = await base(avecCleerz()), r = await lancer(b, { modules: { ecrituresConciergerie: conciergerie() } }), [j] = await lu(b); assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(j.lettrage.comptes.find((c) => c.compte === KC).groupes.map((g) => g.sources), [[FACTURE, LIGNE]]); assert.deepEqual(jambe(j, LIGNE, KC), ['reliee']);
  const c = await base(avecCleerz()); await lancer(c, { modules: { ecrituresConciergerie: conciergerie([]) } }); const [k] = await lu(c); assert.deepEqual(jambe(k, LIGNE, KC), ['a-prouver']); assert.deepEqual(soldes(k), soldes(j));
});

test('lettrage qui change au second journal : seule sa ligne retombe à prouver, les virements du gérant restent reliés', async () => {
  const { b, w, o } = await payee('cleerz'); let n = 0;
  const instable = (e) => { const x = journalLmnp(e); if ((e.lettres || []).includes(LIGNE)) { n += 1; for (const y of x.ecritures) if (y.source === FACTURE) for (const z of y.lignes) z.statut = 'a-prouver'; } return x; };
  const r = await lancer(b, { ...o, modules: { ecrituresConciergerie: conciergerie(), journalLmnp: instable } }), [j] = await lu(b); assert.equal(r.ok, true, JSON.stringify(r)); assert.ok(n > 0);
  assert.deepEqual(jambe(j, LIGNE, KC), ['a-prouver']); for (const l of w.banque) assert.deepEqual([...jambe(j, `BB|${S1}|${l.rang}`, K), ...jambe(j, `gerant-lots|${AN}|BB|${S1}|${l.rang}#0`, K)], ['reliee', 'reliee']);
});

test('lot soldes-tiers-1 : le bien prouvé par le total perçu, calculé avec les versements des plateformes, arrive au journal de la conciergerie', async () => {
  const { b, o } = await payee(), PREUVE = [{ bien: 'zorglub', jeu: 'zorglub', cle: 'z' }], vu = {};
  const modules = { ecrituresAutreProfil: (e) => { vu.plateformes = e; return ecrituresAutreProfil(e); }, biensDuPercu: (e) => { vu.preuve = e; return PREUVE; }, ecrituresConciergerie: (e) => { vu.recu = e.biensPercu; return ecrituresConciergerie(e); } };
  const r = await lancer(b, { ...o, modules }); assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(vu.recu, PREUVE);
  assert.ok(vu.plateformes && vu.preuve === vu.plateformes, 'la preuve et les écritures des plateformes lisent les mêmes entrées');
});
