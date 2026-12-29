// Lot A77n (action 77, 24/12/2026) : branchement du journal LMNP (api/_compta_journal_lmnp.js) avec la liste fermée des journaux.
// Base d'essai recopiée de tests/compta-lotA77d.test.js (lignes 1-60), données inventées.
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
import { signatureFinLmnp } from '../compta/preuves/fin-lmnp.js';
import { VERSION_FACTURES_ETAT } from '../compta/preuves/factures-etat.js';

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
const lancer = (b, o = {}) => rangerJournalLmnp(AN, { premiereAnnee: 9999, depot: b.depot, faits: b.faits, banque: async () => ({ ok: true, lignes: BANQUE }), porte: async () => {}, maintenant: () => MAJ, cfgClassement: CFGC, cfg: CFG, ...o });
const lu = async (b) => Promise.all(CLES(AN).map((c) => b.depot.etatLire(c)));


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

test('nuits-directes-2026-1 : le journal range la clé du bien à usage mixte, avec ou sans fin d\'année ; elle suit le jeu des nuits, sans aucune part', async () => {
  const nuits = (statut) => ({ biens: [{ bien: 'saintmaurice', complet: false, rouge: false, total: 5, nuits_louees: 5, nuits_a_prouver: 2, aVerifier: [], aFournir: [], preuves_annuelles: [{ plateforme: 'booking', prouvee: false, sejours_lus: 3, a_fournir: `relevé fiscal annuel Booking ${AN} (jours loués par bien) avec une ligne pour ce bien` }],
    mois: Array.from({ length: 12 }, () => ({ aVerifier: statut, reservations: [] })) }] });
  for (const o of [{}, { liasse: true }]) {
    const b = await base(o); await lancer(b); const x0 = (await lu(b))[0];
    assert.equal(x0.part_privee.cles[0].etat, 'a-prouver'); assert.deepEqual(x0.part_privee.cles[0].raisons.slice(0, 1), ['nuits-non-rangees']);
    await jeu(b.faits, 'nuits', AN, nuits(0)); const r = await lancer(b), x = (await lu(b))[0];
    assert.equal(r.deja, false, 'jeu des nuits changé = journal refait'); assert.equal(x.part_privee.cles[0].etat, 'en-attente', JSON.stringify(x.part_privee.cles)); assert.equal(x.part_privee.cles[0].cle, null);
    assert.equal(x.part_privee.cles[0].papiers.length, 1); assert.ok(x.sources.part_privee_cles_sha); assert.ok(x.part_privee.lignes.every((l) => l.part === null));
    assert.deepEqual(x.journal.ecritures, x0.journal.ecritures, 'aucune écriture ne change');
  }
});

// lot achats-decembre-carte-1 : veille de clôture branchée (api/_compta_veille.js), fournie au journal et relue avant l'écriture
const VEILLE = (ops) => ({ an: AN, version: 'x', etat: 'lu', periode: {}, comptes: [], operations: ops, interets: 0, pas_carte: 2, nombre_a_prouver: ops.length, raisons: [] }); // inventé
const OP = (id, statut, motif) => ({ id, compte: 'ba-courant', source: 'banque', date: null, sens: 'debit', statut, a_prouver: true, motif, pieces: [] }); // inventé
test('achats-decembre-carte-1 : la veille lue par l\'appelant arrive au journal, ses opérations comptées par motif, son empreinte dans les sources', async () => {
  const b = await base(), vu = [];
  const veilleDuJournal = async (e) => { vu.push(e); return { veille: VEILLE([OP('o1', 'a-prouver', 'frais-de-change'), OP('o2', 'aucune-facture-trouvee', 'achat-date')]), sig: { releves_suivant: 'k', liens_suivant: ['m1', 'm2'], pieces_suivant_sha: 'p', veille_sha: 's1' } }; };
  const r = await lancer(b, { veilleDuJournal }); assert.equal(r.ok, true);
  const [j] = await lu(b);
  assert.deepEqual(j.journal.raisons.filter((x) => x.code.startsWith('achats-de-decembre')), [{ code: 'achats-de-decembre-a-prouver', nombre: 2 }]);
  assert.deepEqual(j.journal.listes.achats_decembre.motifs, { 'frais-de-change': 1, 'aucune-facture-trouvee': 1 });
  assert.equal(j.journal.listes.achats_decembre.pas_carte, 2);
  assert.deepEqual([j.sources.releves_suivant, j.sources.liens_suivant, j.sources.pieces_suivant_sha, j.sources.veille_sha], ['k', ['m1', 'm2'], 'p', 's1']);
  // entrées données au lecteur : lignes déjà lues, jeu des relevés de an, rien d'autre lu par l'appelant
  assert.equal(vu[0].an, AN); assert.equal(vu[0].lignes.length, BANQUE.length); assert.ok(vu[0].clos && vu[0].clos.valeur); assert.deepEqual(vu[0].dettesEcrites, []);
  assert.equal(typeof vu[0].lirePieces, 'function'); assert.equal(typeof vu[0].lireLiens, 'function'); assert.equal(typeof vu[0].detteCarte, 'function');
});

test('achats-decembre-carte-1 : veille changée entre le calcul et l\'écriture = entrées changées, rien écrit ; lecture ratée = rien écrit', async () => {
  let n = 0; const b = await base();
  const change = async () => { n += 1; return { veille: VEILLE([]), sig: { veille_sha: `s${n}` } }; };
  const r = await lancer(b, { veilleDuJournal: change }); assert.deepEqual([r.ok, r.code], [false, 'entrees-changees']); assert.equal((await lu(b))[0], null);
  const b2 = await base(), r2 = await lancer(b2, { veilleDuJournal: async () => { throw new Error('base saturée'); } });
  assert.deepEqual([r2.ok, r2.code], [false, 'lecture-ratee']); assert.equal((await lu(b2))[0], null);
});

test('achats-decembre-carte-1 : veille non lue (janvier pas fini) = « non lus » bloquant, liste « inconnu » sans opération', async () => {
  const b = await base(), r = await lancer(b); assert.equal(r.ok, true);
  const [j] = await lu(b);
  assert.ok(j.journal.raisons.some((x) => x.code === 'achats-de-decembre-non-lus'));
  assert.equal(j.journal.listes.achats_decembre.etat, 'inconnu'); assert.deepEqual(j.journal.listes.achats_decembre.operations, []);
  assert.deepEqual([j.sources.releves_suivant, j.sources.liens_suivant, j.sources.pieces_suivant_sha, j.sources.veille_sha], [null, null, null, null]);
});

// lot factures-dites-1 : état des factures demandé dans le passage, jamais lu en base
const VF = (o = {}) => ({ le: 'x', sources: { liens: MAJ, liens_suivants: 'y', banques: [null, MAJ, 'z'] }, suite: true, version: VERSION_FACTURES_ETAT, an: AN, etats: { payee: 1, 'payee-ensuite': 0, 'non-payee': 0, 'a-prouver': 0 }, sans_nature: [], autres_natures: { ticket: 2 },
  lignes: [{ cle: 'p1#1', cles: ['p1#1'], etat: 'payee', code: 'banque', montant: 700, montant_sur: true }], ...o }); // inventé
const TARD = { maintenant: () => '2032-06-01T08:00:00.000Z', veilleDuJournal: async () => ({ veille: VEILLE([]), sig: { veille_sha: 'v' } }) };
const demande = (v) => async () => ({ reponse: { ok: true, etats: v.etats, doublons: 0 }, valeur: v });
const dites = (j) => j.journal.raisons.filter((x) => x.code.startsWith('factures-de'));
test('factures-dites-1 : liste du passage reçue, raison d\'office levée ; même contenu, autre date = rien refait ; contenu changé = refait ; aucune écriture ni balance changée', async () => {
  const b = await base(); await lancer(b, TARD); const [j0] = await lu(b);
  assert.deepEqual(dites(j0), [{ code: 'factures-de-decembre-non-payees-non-lues' }]);
  const r = await lancer(b, { ...TARD, factures: demande(VF()) }); assert.equal(r.ok, true); assert.deepEqual(r.factures, { ok: true, etats: VF().etats, doublons: 0 });
  const [j] = await lu(b); assert.deepEqual(dites(j), [{ code: 'factures-de-l-exercice-lues' }]); assert.deepEqual(j.journal.listes.factures.sorts, { payee: 1 }); assert.deepEqual(j.journal.listes.factures.autres_natures, { ticket: 2 });
  assert.deepEqual([j.journal.ecritures, j.journal.balance], [j0.journal.ecritures, j0.journal.balance]);
  assert.equal((await lancer(b, { ...TARD, factures: demande(VF({ le: 'plus tard' })) })).deja, true);
  assert.equal((await lancer(b, { ...TARD, factures: demande(VF({ autres_natures: { ticket: 3 } })) })).deja, false);
});

test('factures-dites-1 : trop tôt, autres liens, autre banque, liens suivants absents, liste ratée ou qui lève : non lues, le journal s\'écrit ; l\'ancienne liste rangée ne sert jamais ; délai passé = refait', async () => {
  const b = await base(); await b.depot.etatEcrire(`base-factures:${AN}`, VF());
  const essai = async (o) => { const r = await lancer(b, { ...TARD, ...o }); assert.equal(r.ok, true); const [j] = await lu(b); return [dites(j).map((x) => x.code), j.journal.listes.factures.raisons, r]; };
  const NL = ['factures-de-decembre-non-payees-non-lues'];
  for (const [o, dit] of [[{ maintenant: () => '2032-04-04T08:00:00.000Z', factures: demande(VF()) }, /délai/], [{ factures: demande(VF({ sources: { liens: 'autre', banques: [null, MAJ, 'z'] } })) }, /autres liens/], [{ factures: demande(VF({ sources: { liens: MAJ, banques: [null, 'autre', 'z'] } })) }, /autre banque/],
    [{ factures: demande(VF({ suite: false })) }, /suivante/], [{ factures: async () => ({ reponse: { ok: false, code: 'trop-long' }, valeur: null }) }, /trop-long/], [{ factures: async () => { throw new Error('503'); } }, /lecture-ratee/], [{}, /non fournie/]]) {
    const [c, rs] = await essai(o); assert.deepEqual(c, NL); assert.match(rs[0], dit);
  }
  const o = { factures: demande(VF()) }; await essai({ ...o, maintenant: () => '2032-04-04T21:00:00.000Z' });
  assert.deepEqual((await essai({ ...o, maintenant: () => '2032-04-04T22:30:00.000Z' }))[0], ['factures-de-l-exercice-lues'], '5 avril à Paris : 95 jours passés');
});

test('lot factures-delai-1 : journal arrêté tôt (banque absente), liste encore en route : le code d\'arrêt sort, avec la réponse de la liste', async () => {
  const b = await base(); await b.depot.etatEcrire(`base-banque:${AN}`, null);
  /** @type {(v: any) => void} */ let finir = () => {}, rendu = false;
  const p = lancer(b, { ...TARD, factures: () => new Promise((ok) => { finir = ok; }) }).then((r) => { rendu = true; return r; });
  for (let i = 0; i < 200; i++) await new Promise((ok) => setImmediate(ok));
  assert.equal(rendu, false); finir({ reponse: { ok: false, code: 'trop-long' }, valeur: null });
  const r = await p; assert.equal(r.ok, false); assert.equal(r.code, 'banque-absente'); assert.deepEqual(r.factures, { ok: false, code: 'trop-long' });
});
