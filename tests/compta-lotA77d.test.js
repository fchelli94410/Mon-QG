// Lot A77d (actions 77 et 63, 23/12/2026) : branchement du journal LMNP et de la comparaison au FEC du cabinet sur la base.
// Un test au moins par cas et par panne de docs/lancements/LOT-A77d.json. Base en mémoire, chiffres, prêts et libellés inventés.
import test from 'node:test';
import { JEUX_CONCIERGERIE, ecrituresConciergerie } from '../compta/preuves/journal-conciergerie.js';
import { createHash } from 'node:crypto';
import { placeDuFait } from '../compta/preuves/piece-ecriture.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { CLES, acquisitionsLues, biensAPart, rangerJournalLmnp, relevesDuJournal } from '../api/_compta_journal_lmnp.js';
import { configTaxeTva } from '../api/_compta_faits_taxe.js';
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
import { VERSION_LETTRAGE } from '../compta/preuves/lettrage-lmnp.js';
import { VERSION_LETTRAGE_STATUT } from '../compta/preuves/lettrage-statut.js';
import { versionsMemesMontants } from '../compta/faits/factures.js';

const shaTexte = (/** @type {string} */ t) => createHash('sha256').update(t).digest('hex');
const req = createRequire(import.meta.url), JOURNAL = req('../config/journal-entites.json').lmnp;
const AN = 2031, MAJ = '2031-12-31T01:00:00.000Z', S1 = 'a'.repeat(64), S2 = 'b'.repeat(64), S3 = 'c'.repeat(64);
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

async function jeu(faits, mot, an, valeur) { const cle = cleJeu(mot, an, valeur); await faits.ajouter([[cle, valeur], [cleFin(mot, an, new Date('2026-01-02T01:00:00.000Z')), { jeu: cle, version_code: 'x' }]]); return cle; }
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
const codes = (r) => r.raisons.map((x) => x.code);

test('passage normal : journal et comparaison rangés ensemble, réponse en codes et en nombres', async () => {
  const b = await base(), r = await lancer(b), [j, c] = await lu(b);
  assert.equal(r.ok, true); assert.equal(r.deja, false); assert.deepEqual(r.banque, { lignes: 4, ecritures: 4, comptes_controles: 2, comptes: 2 });
  assert.equal(j.journal.statut, 'brouillon'); assert.equal(j.journal.compteurs.cloture, true); assert.equal(j.journal.controles.equilibre, true); assert.equal(j.calcul, c.calcul); assert.match(j.calcul, /^[0-9a-f]{64}$/);
  assert.equal(j.journal.controles.a_prouver, r.a_prouver); assert.ok(!codes(r).includes('banque-non-controlee'));
  assert.equal(c.comparaison.fini, false); assert.equal(c.comparaison.comptes.find((x) => x.compte === '614000').prouve, true); assert.equal(r.fec.prouves, c.comparaison.compteurs.prouves); assert.equal(c.comparaison.resultat.statut, 'a-prouver'); assert.equal(c.comparaison.comptes.reduce((s, x) => s + x.ecart.solde, 0), 0);
  // la réponse ne contient aucun montant, compte, banque, libellé
  assert.doesNotMatch(JSON.stringify(r), /ZORGLUB|614000|108000|512|\bBA\b|5000|700|9000/);
});

test('deuxième passage : même contenu, heure différente = rien d\'écrit ; une entrée changée = réécrit', async () => {
  const b = await base(); await lancer(b); let n = 0; const ecrire = b.depot.etatEcrire.bind(b.depot); b.depot.etatEcrire = async (k, v) => { n++; return ecrire(k, v); }; b.depot.etatEcrirePlusieurs = undefined;
  await ecrire(`base-banque:${AN}`, { maj: '2032-01-01T01:00:00.000Z', lignes: [] }); await ecrire(`base-liens:${AN}`, { maj: '2032-01-01T01:00:00.000Z', liens: [] });
  await ecrire(`base-verdicts:${AN}`, { maj: '2032-01-01T01:00:00.000Z', banque_maj: '2032-01-01T01:00:00.000Z', version: VERSION_VERDICTS, verdicts: PIECES });
  const r = await lancer(b); assert.equal(r.deja, true); assert.equal(n, 0); assert.equal(r.ok, true); assert.ok(r.banque);
  const s = await lancer(b, { banque: async () => ({ ok: true, lignes: [...BANQUE, L('BB', S1, 2, '2031-07-01', -10)] }) }); assert.equal(s.deja, false); assert.equal(n, 4, 'marque « à recalculer » de la clé des cases, puis les trois clés'); assert.equal(s.banque.comptes_controles, 1);
});

test('relevé à cheval et de janvier : lignes de l\'exercice seulement ; soldes du jeu', async () => {
  const b = await base(); await lancer(b); const [j] = await lu(b);
  assert.deepEqual(j.journal.controles_banque.releves.map((x) => x.etat).sort(), ['hors exercice', 'juste', 'juste', 'à cheval']); assert.ok(j.journal.ecritures.every((e) => e.date.startsWith('2031-')));
  assert.equal(j.journal.balance['512910'].solde, 0);
});

test('relevés du jeu : banque et empreinte du document, jamais l\'identifiant du compte ; solde null absent', () => {
  const r = relevesDuJournal({ comptes: COMPTES() }); assert.deepEqual(r.releves[1], { compte: 'BA', releve: S2, debut: '2031-12-24', fin: '2032-01-15', solde_debut: 4300, solde_fin: 3100 }); assert.deepEqual(r.fin, { BA: 4000, BB: 0 });
  const c = COMPTES(); c[0].solde_31_12 = null; assert.deepEqual(relevesDuJournal({ comptes: c }).fin, { BB: 0 });
  c[1].banque = 'BA'; for (const x of [{ comptes: c }, null, {}, { comptes: [] }, { comptes: [null] }, { comptes: [{ banque: 'BA' }] }]) assert.equal(relevesDuJournal(x), null);
  const d = COMPTES(); d[0].releves[0].doc = S1; assert.notEqual(relevesDuJournal({ comptes: d }).releves[0].releve, S1);
});

test('clé de document illisible ou solde absent : banque non contrôlée, dit', async () => {
  for (const f of [(c) => { c[0].releves[0].doc = 'illisible'; }, (c) => { c[0].solde_31_12 = null; }, (c) => { c[0].releves.splice(0, 1); }]) {
    const c = COMPTES(); f(c); const r = await lancer(await base({ comptes: c })); assert.equal(r.ok, true); assert.equal(r.banque.comptes_controles, 1); assert.ok(codes(r).includes('banque-non-controlee'));
  }
});

test('jeu « classement » d\'un autre passage : refusé, rien de calculé, ancien chiffre effacé', async () => {
  for (const cl of [{ version_code: 'autre' }, { config_sha: 'autre' }, { verdicts_sha: null }, { verdicts_sha: 'f'.repeat(64) }]) {
    const b = await base({ cl }); await b.depot.etatEcrire(CLES(AN)[0], { calcul: 'x', journal: {} });
    assert.deepEqual(await lancer(b), { ok: false, code: 'classement-perime', deja: false }); const [j, c] = await lu(b); assert.equal(j.erreur, 'classement-perime'); assert.equal(j.journal, undefined); assert.equal(c.erreur, 'classement-perime');
  }
  // verdicts périmés (autres liens) : le jeu qui les a utilisés est refusé
  const b = await base(); await b.depot.etatEcrire(`base-liens:${AN}`, { maj: 'autre', liens: [] }); assert.equal((await lancer(b)).code, 'classement-perime');
});

test('liasse absente, périmée, en erreur : pas de fin d\'année, jamais une liste vide ; à jour : famille incomplète comptée', async () => {
  const SANS = 'ecritures-de-fin-d-annee-non-fournies';
  let r = await lancer(await base()); assert.ok(codes(r).includes('liasse-absente') && codes(r).includes(SANS));
  r = await lancer(await base({ liasse: { banque_maj: 'autre' } })); assert.ok(codes(r).includes('liasse-perimee') && codes(r).includes(SANS));
  let b = await base({ liasse: true }), l = await b.depot.etatLire(`base-liasse:${AN}`); r = await lancer(b); let [j] = await lu(b);
  assert.ok(!codes(r).includes('liasse-perimee')); assert.equal(codes(r).includes(SANS), false); assert.ok(r.raisons.find((x) => x.code === 'fin-annee-incomplete').nombre >= 1); assert.ok(Array.isArray(j.fin_annee.familles)); assert.equal(typeof j.fin_annee.od, 'number'); assert.deepEqual(j.ouverture.controle, { statut: 'lu-cabinet', compteurs: { ecarts: 0 } });
  b = await base({ liasse: { fin_lmnp: { ...l.fin_lmnp, erreur: 'x' } } }); r = await lancer(b); assert.ok(codes(r).includes('fin-annee-en-erreur') && codes(r).includes(SANS));
  // a7 (relecture M1, F6) : la famille part-privee est rangée et comptée ; fin d'année en erreur sans familles : rien ne plante, famille non ajoutée
  b = await base({ liasse: true }); r = await lancer(b); [j] = await lu(b);
  assert.deepEqual(j.fin_annee.familles.filter((x) => x.famille === 'part-privee').length, 1); assert.equal(r.raisons.find((x) => x.code === 'fin-annee-incomplete').nombre, j.fin_annee.familles.filter((x) => x.etat !== 'complete').length);
  b = await base({ liasse: true }); r = await lancer(b, { modules: { ecrituresFinAnnee: () => ({ erreur: 'x', od: [] }) } }); [j] = await lu(b);
  assert.ok(codes(r).includes('fin-annee-en-erreur')); assert.equal(r.raisons.some((x) => x.code === 'fin-annee-incomplete'), false); assert.equal(j.fin_annee.familles, undefined); assert.equal(j.part_privee.version, 'part-privee-controle-1');
});

test('acquisitionsLues : vrai seulement sans aucune réserve', () => {
  assert.equal(acquisitionsLues(ACQ, AN), true);
  for (const x of [null, { ...ACQ, an: 2030 }, { ...ACQ, erreur: 'x' }, { ...ACQ, raisons: ['releves-incomplets'] }, { ...ACQ, controle: ['x'] }, { ...ACQ, gerants_sans_jeu: ['g'] }, { ...ACQ, gerants_sans_jeu: undefined }, { ...ACQ, acquisitions: [{ source: 'banque' }] }, { ...ACQ, acquisitions: [null] }, { ...ACQ, acquisitions: undefined }]) assert.equal(acquisitionsLues(x, AN), false);
});

test('à-nouveaux : clôture du FEC de l\'an dernier, jamais prouvés dans la comparaison ; absent, partiel, illisible = non fournis', async () => {
  let b = await base(), r = await lancer(b); const [j, c] = await lu(b); assert.equal(j.journal.balance['213000'].solde, 9000); assert.equal(c.comparaison.comptes.find((x) => x.compte === '213000').prouve, false); assert.ok(!codes(r).includes('a-nouveaux-non-fournis'));
  for (const [o, code] of [[{ prec: null }, 'fec-precedent-absent'], [{ nPrec: 3 }, 'fec-precedent-illisible'], [{ prec: [F('OD', '1', '2030-12-31', '8XX', 5)] }, 'fec-precedent-illisible']]) {
    b = await base(o); r = await lancer(b); assert.ok(codes(r).includes(code) && codes(r).includes('a-nouveaux-non-fournis'), code); assert.equal((await lu(b))[0].journal.balance['213000'], undefined);
  }
});

test('dette ouverte de l\'an dernier : une charge de l\'exercice reste à prouver', async () => {
  const r = await lancer(await base({ prec: [...PREC, F('OD', '2', '2030-12-31', '614000', 60), F('OD', '2', '2030-12-31', '401000', -60)] })), s = await lancer(await base()); assert.ok(codes(r).includes('dettes-ou-creances-ouvertes')); assert.ok(r.a_prouver > s.a_prouver);
});

test('biens à quote-part : id, nom, nom court, et toute part écrite, prouvée ou non ; liste illisible = tous', () => {
  const B = [{ id: 'b1', nom: 'Bien Un', nomCourt: 'Un' }, { id: 'b2', nom: 'Bien Deux', nomCourt: 'Deux' }];
  assert.deepEqual(biensAPart({ ecrit: { num: 1, den: 2 }, vide: { taux: null } }, B, ['Un']), ['b1', 'Bien Un', 'Un', 'ecrit', 'vide']); assert.equal(biensAPart({}, B, null).length, 6); assert.deepEqual(biensAPart(null, B, []), []);
});

test('FEC : numéro lu dans les champs ; absent = dit, non bloquant ; partiel, déséquilibré, hors exercice = bloquant', async () => {
  let b = await base(), r = await lancer(b); assert.ok(r.fec.comptes >= 2); assert.ok(r.fec.sans_cause >= 1);
  b = await base({ fec: null }); await b.depot.etatEcrire(CLES(AN)[1], { calcul: 'x', comparaison: { ancien: true } }); r = await lancer(b); assert.equal(r.ok, true); assert.equal(r.fec, null); assert.ok(codes(r).includes('fec-absent')); const c = (await lu(b))[1]; assert.equal(c.erreur, 'fec-absent'); assert.equal(c.comparaison, undefined);
  for (const o of [{ nFec: 9 }, { fec: [FEC[0], F('HA', '1', '2031-03-04', '108000', -600)] }, { fec: FEC.map((x) => ({ ...x, date: '2030-03-04' })) }]) { b = await base(o); r = await lancer(b); assert.equal(r.ok, false); assert.equal(r.code, 'fec-en-erreur'); assert.ok((await lu(b))[0].journal); assert.equal((await lu(b))[1].comparaison, undefined); }
});

test('entrée obligatoire absente ou illisible : arrêt en code, clés en erreur', async () => {
  for (const [o, l, code] of [[{}, { banque: async () => ({ ok: false }) }, 'banque-illisible'], [{}, { banque: async () => ({ ok: true, lignes: [] }) }, 'banque-absente'], [{ cl: null }, {}, 'classement-absent'], [{ comptes: null }, {}, 'releves-absents'], [{ comptes: [{ banque: 'BA' }] }, {}, 'releves-illisibles'], [{}, { cfg: { ...CFG, attente: 'x' } }, 'journal-en-erreur']]) {
    const b = await base(o), r = await lancer(b, l); assert.equal(r.ok, false); assert.equal(r.code, code); for (const x of await lu(b)) { assert.equal(x.erreur, code); assert.equal(x.journal || x.comparaison, undefined); }
  }
  assert.equal((await rangerJournalLmnp(Number('x'), {})).code, 'annee-illisible');
});

test('panne : lecture ratée, sauvegarde trop vieille, entrées changées, écriture non relue = rien de juste annoncé', async () => {
  let b = await base(); assert.deepEqual(await lancer(b, { banque: async () => { throw new Error('ZORGLUB 12'); } }), { ok: false, code: 'lecture-ratee' }); assert.deepEqual(await lu(b), [null, null, null]);
  assert.deepEqual(await lancer(b, { porte: async () => { throw new Error('x'); } }), { ok: false, code: 'ecriture-refusee' }); assert.deepEqual(await lu(b), [null, null, null]);
  assert.deepEqual(await lancer(b, { porte: async () => { await b.depot.etatEcrire(`base-liens:${AN}`, { maj: 'plus tard', liens: [] }); } }), { ok: false, code: 'entrees-changees' }); assert.deepEqual(await lu(b), [null, null, null]);
  b = await base(); const e = b.depot.etatEcrire.bind(b.depot); b.depot.etatEcrirePlusieurs = async (/** @type {any[]} */ ps) => e(...ps[0]); assert.deepEqual(await lancer(b), { ok: false, code: 'ecriture-ratee' });
  assert.match(readFileSync('compta/preuves/charger.mjs', 'utf8'), /avisfaits\|journallmnp\)/);
});

test('accès : robot « Classement » de main seulement', () => {
  const ref = (f, b = 'main') => `x/y/.github/workflows/${f}@refs/heads/${b}`; assert.equal(opAutorisee('journallmnp', ref('compta-classement.yml')), true);
  for (const x of [ref('compta-journal.yml'), ref('compta-intermediaires.yml'), ref('compta-garde.yml'), ref('compta-classement.yml', 'recette'), '']) assert.equal(opAutorisee('journallmnp', x), false);
});

test('robot : codes de la liste fermée et nombres ; texte, nom ou montant jamais repris', async () => {
  assert.deepEqual(codesPublics([{ code: 'lignes-a-prouver', nombre: 3 }, { code: 'Zorglub 12,50' }, null, { code: 'fec-absent', nombre: 'x' }]), [{ code: 'lignes-a-prouver', nombre: 3 }, { code: 'autre' }, { code: 'autre' }, { code: 'fec-absent' }]); // inventé
  let m = messageJournalLmnp(await lancer(await base())); assert.equal(m.ecart, false); assert.equal(m.textes.length, 2); assert.match(m.textes[0], /2\/2 comptes de banque contrôlés/); assert.match(m.textes[1], /écart sans cause/);
  m = messageJournalLmnp({ ok: false, code: 'Zorglub', erreur: 'Zorglub 614000', ecritures: 'Zorglub', banque: { lignes: 'Zorglub' }, raisons: [{ code: 'Zorglub' }] }); assert.equal(m.ecart, true); assert.doesNotMatch(m.textes.join(' '), /Zorglub|614000/); assert.match(m.textes.at(-1), /ÉCART journal LMNP : autre/);
  for (const r of [null, undefined, {}, { ok: false, code: 'classement-perime' }]) assert.equal(messageJournalLmnp(r).ecart, true); assert.match(messageJournalLmnp(null).textes[0], /non fait/);
  assert.match(readFileSync('compta/preuves/classement.mjs', 'utf8'), /bb\.ok && !bb\.erreur_jeu \? await appli\(`op=journallmnp/);
});

test('liste fermée : contient chaque code écrit dans les modules', () => {
  const src = ['journal-lmnp', 'fec-comptes'].map((f) => readFileSync(`compta/preuves/${f}.js`, 'utf8')).join('\n');
  const vus = [...src.matchAll(/\bsi\([^;]*?, '([a-z0-9-]+)'/g), ...src.matchAll(/\['([a-z-]+)', [^\]]*?\]/g)].map((x) => x[1]).filter((x) => x.includes('-') && !/^(mauvaise|charge-ou|brut-ou|a-prouver)/.test(x)); assert.ok(vus.length >= 30, String(vus.length)); for (const c of vus) assert.ok(RAISONS.includes(c), c);
  const api = readFileSync('api/_compta_journal_lmnp.js', 'utf8'); for (const [, c] of api.matchAll(/code: '([a-z-]+)'/g)) assert.ok(ARRETS.includes(c) || RAISONS.includes(c), c);
});

test('reports A77b : carte à zéro au détail illisible, règle visant un prêt absent', () => {
  const cfgC = { ...CFGC, prets: [{ id: 'p1', bien: 'b1', comptes: ['164900'] }], regles: [...CFGC.regles, { id: 'p1', categorie: { type: 'pret', pret: 'p1' } }, { id: 'fantome', categorie: { type: 'pret', pret: 'absent' } }] };
  const J = (ls, cs) => journalLmnp({ an: AN, banque: ls, classement: cs, cfgClassement: cfgC, cfg: CFG, ouvertures: [{ compte: '213000', debit: 100, credit: 0 }, { compte: '101000', debit: 0, credit: 100 }], biensQuotePart: [], tableaux: [], lus: {} });
  const z = L('BA', S1, 1, '2031-02-03', 0), part = (n, m) => ({ ...C({ ...z, montant: m }, 'charge'), id: `BA|${S1}|1#${n}` });
  let j = J([z], [part(1, -50), part(2, 40)]); assert.equal(j.erreur, undefined); assert.ok(j.raisons.some((x) => x.code === 'detail-de-carte-illisible')); assert.equal(j.balance['614000'], undefined);
  const l = L('BA', S1, 2, '2031-02-03', -60); j = J([l], [{ ...C(l, 'charge'), regle: 'fantome', type: 'pret', pcg: null }]); assert.equal(j.erreur, undefined); assert.equal(j.ecritures.find((e) => e.origine === 'banque').lignes[1].statut, 'a-prouver');
});

test('verdictsDuJeu : même empreinte que celle rangée dans le jeu « classement »', () => {
  assert.equal(verdictsDuJeu({ maj: 'l', banque_maj: 'b', version: VERSION_VERDICTS, verdicts: PIECES }, 'b', 'l').sha, empreinteVerdicts(PIECES));
});

/** passage dont chaque module garde l'entrée reçue */
async function espion(b, o = {}) {
  const vu = {}, garder = (nom, f) => (e) => { vu[nom] = e; return f(e); };
  vu.r = await lancer(b, { ...o, modules: { ecrituresFinAnnee: garder('fin', ecrituresFinAnnee), journalLmnp: garder('journal', journalLmnp), comparerFec: garder('fec', comparerFec), ...(o.modules || {}) } }); return vu;
}

test('dates de la banque et des liens lues par clé, quel que soit l\'ordre rendu par la base', async () => {
  const b = await base(), d = b.depot; await d.etatEcrire(`base-liens:${AN}`, { maj: 'L', liens: [] }); await d.etatEcrire(`base-verdicts:${AN}`, { maj: 'L', banque_maj: MAJ, version: VERSION_VERDICTS, verdicts: PIECES });
  d.etatPlusieurs = async (ks) => new Map(await Promise.all([...ks].reverse().map(async (k) => [k, await d.etatLire(k)]))); assert.equal((await lancer(b)).ok, true);
  await d.etatEcrire(`base-banque:${AN}`, null); assert.equal((await lancer(b)).code, 'banque-absente');
});

test('chaque entrée va au bon module, sous le bon nom', async () => {
  const fin_lmnp = { acquisitions: ACQ, dotations: { an: AN, marque: 'dotations' }, sejours_a_recevoir: { an: AN, marque: 'sejours' }, charges_avance: { an: AN, marque: 'avances' } };
  const b = await base({ liasse: true }), l = await b.depot.etatLire(`base-liasse:${AN}`), od = [{ journal: 'OD', journalLib: 'OD', date: '2031-12-31', piece: 'x', source: 'dotation|x', lib: 'x', lignes: [{ compte: '681100', debit: 70, credit: 0, statut: 'reliee' }, { compte: '281000', debit: 0, credit: 70, statut: 'reliee' }] }];
  await b.depot.etatEcrire(`base-juge-prets:${AN}`, { sig: 'S', docs: { t1: { texte: 'x' } } }); await b.depot.etatEcrire(`base-liasse:${AN}`, { ...l, prets_sig: 'S', fin_lmnp: { ...l.fin_lmnp, ...fin_lmnp } });
  /** @type {any} */ let recu; const vu = await espion(b, { modules: { ecrituresFinAnnee: (e) => { recu = e; return { ...ecrituresFinAnnee(e), od }; } } });
  assert.deepEqual([recu.dotations.marque, recu.sejours.marque, recu.chargesAvance.marque, recu.interetsCourus, recu.acquisitionsLues, recu.an], ['dotations', 'sejours', 'avances', l.interets_courus, true, AN]);
  const biens = biensAPart(CFGC.quotesParts); assert.ok(biens.includes('partage') && biens.length > 1); for (const e of [recu, vu.journal, vu.fec]) assert.deepEqual(e.biensQuotePart, biens);
  assert.deepEqual(vu.journal.od, od); assert.ok(Array.isArray(vu.journal.tableaux)); assert.deepEqual(vu.journal.lus, { t1: { texte: 'x' } }); assert.equal(vu.journal.verdicts.ok, true); assert.notEqual(vu.fec.ouverturesProuvees, true); assert.equal(vu.fec.causes, null);
  const [j] = await lu(b); assert.equal(j.journal.balance['681100'].solde, 70); assert.equal(j.fin_annee.od, 1);
  await b.depot.etatEcrire(`base-liasse:${AN}`, { ...l, prets_sig: 'S', fin_lmnp: { ...l.fin_lmnp, ...fin_lmnp, acquisitions: { ...ACQ, raisons: ['x'] } } }); await espion(b, { modules: { ecrituresFinAnnee: (e) => { recu = e; return ecrituresFinAnnee(e); } } }); assert.equal(recu.acquisitionsLues, false);
});

test('à-nouveau égal au compte du cabinet : égal, jamais prouvé', async () => {
  const b = await base({ fec: [...FEC, F('AN', '2', '2031-01-01', '213000', 9000), F('AN', '2', '2031-01-01', '101000', -9000)] }); await lancer(b); const c = (await lu(b))[1].comparaison.comptes.find((x) => x.compte === '213000'); assert.equal(c.etat, 'egal'); assert.equal(c.prouve, false);
});

test('sources rangées : chacune change l\'identifiant de calcul', async () => {
  const b = await base({ liasse: true }); await lancer(b); const [j] = await lu(b), s = j.sources;
  assert.match(s.classement, /^jeu:classement:2031:/); assert.match(s.releves, /^jeu:releves:2031:/); assert.match(s.fec, /^jeu:fec:2031:/); assert.match(s.fec_precedent, /^jeu:fec:2030:/); for (const k of ['banque_sha', 'verdicts_sha', 'fin_sha', 'config_sha']) assert.match(s[k], /^[0-9a-f]{64}$/); assert.equal(s.versions.length, 23); /* lot factures-dites-1 : + VERSION_FACTURES_ETAT, + VERSION_FACTURES_DITES ; lot dette-reglee-2 : + VERSION_DETTES_REGLEES ; lot a7-part-privee-1 : + VERSION_PART_PRIVEE_CONTROLE ; lot ouverture-source-2 : + VERSION_OUVERTURE_SOURCE ; lot A77ls : + VERSION_LETTRAGE_STATUT ; lots A77g1 et A77lg : + VERSION_EXTOURNES_OUVERTURE, + VERSION_LETTRAGE ; lot A77-b11 : + VERSION_IMMOBILISATIONS */ assert.ok(s.versions.every((v) => typeof v === 'string' && v));
  // même résultat (journal figé), une seule entrée changée : réécrit
  const fige = { modules: { journalLmnp: () => j.journal && { ...journalLmnp(null), erreur: 'fige' } } }; await lancer(b, fige); assert.equal((await lancer(b, fige)).deja, true);
  for (const o of [{ banque: async () => ({ ok: true, lignes: BANQUE.slice(1) }) }, { cfg: { ...CFG, delai_rapprochement_jours: 9 } }]) { assert.equal((await lancer(b, { ...fige, ...o })).deja, false); await lancer(b, fige); }
  for (const [mot, an, v] of [['releves', AN, { complet: true, comptes: COMPTES(), autre: 1 }]]) { const cle = cleJeu(mot, an, v); await b.faits.ajouter([[cle, v], [cleFin(mot, an, new Date('2026-01-03T01:00:00.000Z')), { jeu: cle, version_code: 'x' }]]); assert.equal((await lancer(b, fige)).deja, false); }
});

test('A26j-1 : cases du journal rangées sous le même calcul ; liasse refaite sans autre changement : la clé des cases réécrite seule', async () => {
  const b = await base({ liasse: true }); await lancer(b); const [j, , c] = await lu(b);
  assert.equal(c.calcul, j.calcul); assert.equal(c.liasse_maj, MAJ); assert.deepEqual(Object.keys(c.cases), JOURNAL.cases_journal); assert.ok(c.cases['242'].lignes); assert.equal(c.cases['242'].total, j.journal.balance['614000'].solde);
  const ecrire0 = b.depot.etatEcrire.bind(b.depot), refaire = async (/** @type {string} */ maj) => { for (const k of ['base-liasse', 'base-liens', 'base-verdicts']) await ecrire0(`${k}:${AN}`, { ...(await b.depot.etatLire(`${k}:${AN}`)), maj }); };
  await refaire('refaite'); /** @type {string[]} */ const ecrits = []; const ecrire = b.depot.etatEcrire.bind(b.depot); b.depot.etatEcrirePlusieurs = undefined;
  b.depot.etatEcrire = async (k, v) => { ecrits.push(k); return ecrire(k, v); }; let r = await lancer(b); assert.deepEqual([r.ok, r.deja, ecrits], [true, true, [CLES(AN)[2]]]); assert.equal((await lu(b))[2].liasse_maj, 'refaite'); assert.equal((await lu(b))[2].calcul, j.calcul);
  r = await lancer(b); assert.deepEqual([r.deja, ecrits.length], [true, 1]);
  await refaire('encore'); assert.equal((await lancer(b, { porte: async () => { throw new Error('vieille'); } })).code, 'ecriture-refusee'); b.depot.etatEcrire = async () => { throw new Error('saturé'); }; assert.equal((await lancer(b)).code, 'ecriture-ratee');
});

test('A26j-1 : écriture coupée après le journal : les cases disent « à recalculer », jamais l\'ancien montant ; passage suivant : refaites', async () => {
  const b = await base({ liasse: true }); await lancer(b); assert.equal((await casesRangees(b.depot, AN, MAJ)).etat, 'a-jour');
  const autre = { banque: async () => ({ ok: true, lignes: [...BANQUE, L('BB', S1, 2, '2031-07-01', -10)] }) }, avant = (await lu(b))[0].calcul;
  for (const passees of [0, 1, 2]) { // clés du groupe écrites avant la coupure
    const plusieurs = b.depot.etatEcrirePlusieurs; b.depot.etatEcrirePlusieurs = async (/** @type {any[]} */ ps) => { for (const [k, v] of ps.slice(0, passees)) await b.depot.etatEcrire(k, v); throw new Error('coupée'); };
    assert.equal((await lancer(b, autre)).code, 'ecriture-ratee'); b.depot.etatEcrirePlusieurs = plusieurs; assert.equal((await lu(b))[0].calcul !== avant, passees > 0);
    const x = await casesRangees(b.depot, AN, MAJ); assert.equal(x.etat, 'a-recalculer'); assert.equal(x.cases, undefined);
  }
  assert.deepEqual([(await lancer(b, autre)).deja, (await casesRangees(b.depot, AN, MAJ)).etat], [false, 'a-jour']);
});

test('moteur faux et comparaison en erreur : bloquants, chacun son code', async () => {
  let r = await lancer(await base(), { modules: { journalLmnp: (e) => { const j = journalLmnp(e); return { ...j, raisons: [...j.raisons, { code: 'moteur-faux' }] }; } } }); assert.deepEqual([r.ok, r.code], [false, 'moteur-faux']);
  const b = await base(); r = await lancer(b, { modules: { comparerFec: () => ({ erreur: 'moteur faux : somme des écarts non nulle' }) } }); assert.deepEqual([r.ok, r.code], [false, 'comparaison-en-erreur']); assert.equal((await lu(b))[1].erreur, 'comparaison-en-erreur');
  for (const v of [{ regle: 'sans document', lignes: 2 }, { regle: 'sans nombre', doc: cleDoc('e'.repeat(64), 'fec-1') }]) { const c = await base(), cle = cleJeu('fec', AN, v); await c.faits.ajouter([[cle, v], [cleFin('fec', AN, new Date('2026-01-03T01:00:00.000Z')), { jeu: cle, version_code: 'x' }]]); assert.equal((await lancer(c)).code, 'fec-en-erreur'); }
});

test('comptes contrôlés : rupture de chaîne ou solde différent du relevé = compte non compté', async () => {
  const c = COMPTES(); c[0].releves[1].ancien = 4200; c[0].releves[1].nouveau = 3000; assert.equal((await lancer(await base({ comptes: c }))).banque.comptes_controles, 1);
  const d = COMPTES(); d[1].releves[0].nouveau = 0; d[1].releves[0].ancien = 250; d[1].solde_ouverture = 240; assert.equal((await lancer(await base({ comptes: d }))).banque.comptes_controles, 1);
});

// Lot A77f : dépense reliée à sa pièce, compte choisi sur la pièce rangée en base
const RELIEE = [{ ligne: `BA|${S1}|2#0`, verdict: 'reliee', montant_ocr: false, biens: ['b1'], pieces: ['f1#1'] }], BIENS_INV = [{ id: 'b1', nom: 'Bien Un', type: 'bien' }];
const PIECE = { rang: 1, type: 'facture', theme: 'menage', bien: 'b1', bien_du_dossier: 'b1', vendeur: 'ZORGLUB', remarque: 'lessive', date: '2031-03-01', montant: 700, devise: 'EUR', montant_verifie: true, montant_ocr: false };
async function avecPiece(domaine = 'lmnp', piece = PIECE) {
  const lignes = [C(BANQUE[0], 'perso'), { ...C(BANQUE[1], 'piece'), statut: 'piece-reliee', pieces: ['f1#1'] }, C(BANQUE[2], 'perso'), C(BANQUE[5], 'perso')];
  const b = await base({ cl: { verdicts_sha: empreinteVerdicts(RELIEE), lignes } }); await b.depot.etatEcrire(`base-verdicts:${AN}`, { maj: MAJ, banque_maj: MAJ, version: VERSION_VERDICTS, verdicts: RELIEE });
  await ranger1(b, domaine, piece); return b;
}
const ranger1 = async (b, domaine, piece) => { await b.depot.etatEcrire(`base-pieces:${domaine}:${AN}:f1`, { fichier: 'f1', nom: 'f1.pdf', pieces: [piece] }); await b.depot.etatEcrire(`base-pieces-index:${domaine}:${AN}`, { ids: ['f1'], nb: { f1: 1 }, maj: MAJ }); };
const jambe = (j) => j.journal.ecritures.find((e) => e.source === `BA|${S1}|2`).lignes[1];

test('A77f : pièce lue en base, compte choisi, à prouver ; empreinte des pièces dans les sources ; réponse sans nom ni montant', async () => {
  const b = await avecPiece(), r = await lancer(b, { biensConnus: BIENS_INV }), [j] = await lu(b); assert.equal(r.ok, true); assert.deepEqual([jambe(j).compte, jambe(j).statut, jambe(j).debit], ['606300', 'a-prouver', 700]);
  assert.deepEqual(j.journal.compteurs.pieces_reliees, { total: 1, comptes: { 606300: 1 }, attente: {} }); assert.match(j.sources.pieces_sha, /^[0-9a-f]{64}$/); assert.doesNotMatch(JSON.stringify(r), /ZORGLUB|606300|700|lessive|f1/);
  // une pièce corrigée, dates de la banque et des liens inchangées : journal refait
  await ranger1(b, 'lmnp', { ...PIECE, theme: 'autre' }); const s = await lancer(b, { biensConnus: BIENS_INV }); assert.equal(s.deja, false); assert.equal(jambe((await lu(b))[0]).compte, '471000');
});

test('A77f : même identifiant dans deux domaines, ou pièce d\'une autre société seule : compte d\'attente', async () => {
  const b = await avecPiece(); await ranger1(b, 'fci', PIECE); await lancer(b, { biensConnus: BIENS_INV }); assert.match(jambe((await lu(b))[0]).raison, /en double/);
  const c = await avecPiece('fci'); await lancer(c, { biensConnus: BIENS_INV }); assert.match(jambe((await lu(c))[0]).raison, /autre entité/);
});

test('A26j-6 : facture d\'un abonnement de la liste (règle « classée », sans pièce au classement) lue en base et transmise ; règle hors liste inchangée', async () => {
  const cfgc = { ...CFGC, regles: [...CFGC.regles, { id: 'box', sens: 'debit', categorie: { type: 'lmnp', compte: '626100', bien: 'b1' } }] }, prec = [...PREC, F('OD', '2', '2030-12-31', '213000', 50), F('OD', '2', '2030-12-31', '401000', -50)];
  const lignes = [C(BANQUE[0], 'perso'), { ...C(BANQUE[1], 'charge'), regle: 'box', pcg: '626100' }, C(BANQUE[2], 'perso'), C(BANQUE[5], 'perso')], cfg = { ...CFG, abonnements: { ...JOURNAL.abonnements, regles: [{ regle: 'box', vendeur: ['zorglub'] }] } };
  const b = await base({ prec, verdicts: RELIEE, cl: { config_sha: empreinteConfig(cfgc), lignes } }); await ranger1(b, 'lmnp', { ...PIECE, theme: 'internet', remarque: 'box', date: '2031-02-20', numero: 'Z1' });
  const voir = async (c) => { const r = await lancer(b, { biensConnus: BIENS_INV, cfgClassement: cfgc, cfg: c }); assert.equal(r.ok, true); return jambe((await lu(b))[0]); };
  const x = await voir(cfg); assert.deepEqual([x.compte, x.debit, x.statut], ['626100', 700, 'reliee']); const y = await voir({ ...cfg, abonnements: JOURNAL.abonnements }); assert.deepEqual([y.compte, y.debit, y.statut], ['626100', 700, 'a-prouver']); assert.match(y.raison, /^dette ou créance des à-nouveaux/);
});

test('foncier-prouve-1 : avis prouvé par la liasse lu par empreinte et transmis au journal avec les avis rangés et les immeubles ; liasse absente = rien ; texte changé ou nouvel avis = refait', async () => {
  const EMP = 'e'.repeat(64), IMPOTS = { version: 'v', an: AN, prouvees: [{ piece: 'f1#1', nature: 'fonciere', debits: [] }, { piece: 'f1#2', nature: 'cfe', debits: [] }], a_prouver: [] }, IMMEUBLES = { version: 'i', an: AN, immeubles: [] }, vus = [];
  const b = await base({ verdicts: RELIEE, liasse: { fin_lmnp: { sources_sha: await signatureFinLmnp({ fx: (await base()).faits, an: AN, precA: null }), acquisitions: ACQ, impots: IMPOTS, immeubles: IMMEUBLES } }, cl: { lignes: [C(BANQUE[0], 'perso'), { ...C(BANQUE[1], 'piece'), statut: 'piece-reliee', pieces: ['f1#1'] }, C(BANQUE[2], 'perso'), C(BANQUE[5], 'perso')] } });
  const ranger = async (/** @type {any[]} */ pieces) => b.depot.etatEcrire(`base-pieces:lmnp:${AN}:f1`, { fichier: 'f1', nom: 'f1.pdf', empreinte: EMP, pieces });
  await ranger([PIECE]); await b.depot.etatEcrire(`base-pieces-index:lmnp:${AN}`, { ids: ['f1'], nb: { f1: 1 }, maj: MAJ }); await b.depot.etatEcrire(`texte-piece:${EMP}`, { texte: 'un' });
  const modules = { journalLmnp: (e) => { vus.push(e); return journalLmnp(e); } }, passer = async () => { vus.length = 0; const r = await lancer(b, { biensConnus: BIENS_INV, modules }); assert.equal(r.ok, true); return r; };
  await passer(); assert.deepEqual(vus[0].taxes, { impots: IMPOTS, immeubles: IMMEUBLES, avis: [], textes: { [EMP]: { texte: 'un' } } }); assert.equal((await passer()).deja, true);
  await b.depot.etatEcrire(`texte-piece:${EMP}`, { texte: 'deux' }); assert.equal((await passer()).deja, false); assert.deepEqual(vus[0].taxes.textes, { [EMP]: { texte: 'deux' } });
  await ranger([PIECE, { ...PIECE, rang: 2, type: 'avis-impot' }]); await b.depot.etatEcrire(`base-pieces-index:lmnp:${AN}`, { ids: ['f1'], nb: { f1: 2 }, maj: MAJ }); assert.equal((await passer()).deja, false); assert.deepEqual(vus[0].taxes.avis.map((/** @type {any} */ x) => [x.cle, x.empreinte]), [['f1#2', EMP]]);
  await b.depot.etatEcrire(`base-liasse:${AN}`, null); await passer(); assert.equal(vus[0].taxes, null);
});

test('A77f : pièce vide rangée en base = sautée, le journal n\'est jamais arrêté', async () => {
  const b = await avecPiece(); await b.depot.etatEcrire(`base-pieces:lmnp:${AN}:f1`, { fichier: 'f1', nom: 'f1.pdf', pieces: [null, 3, PIECE] }); const r = await lancer(b, { biensConnus: BIENS_INV }); assert.equal(r.ok, true); assert.equal(jambe((await lu(b))[0]).compte, '606300');
});

test('A77f : pièce changée pendant le calcul, ou lecture ratée = rien d\'écrit', async () => {
  const b = await avecPiece(); assert.deepEqual(await lancer(b, { biensConnus: BIENS_INV, porte: async () => { await ranger1(b, 'lmnp', { ...PIECE, bien: 'b2' }); } }), { ok: false, code: 'entrees-changees' }); assert.deepEqual(await lu(b), [null, null, null]);
  for (const k of ['etatPrefixe', 'etatLire']) { const c = await avecPiece(), vrai = c.depot[k]; if (!vrai) continue; c.depot[k] = async (x, ...y) => { if (String(x).startsWith('base-pieces')) throw new Error('coupure'); return vrai.call(c.depot, x, ...y); };
    const r = await lancer(c, { biensConnus: BIENS_INV }); if (r.ok) continue; assert.equal(r.code, 'lecture-ratee'); c.depot[k] = vrai; assert.deepEqual(await lu(c), [null, null, null]); return; }
  assert.fail('aucune lecture de pièce interceptée');
});

// Lot A77g : dette de clôture écrite depuis la liasse, sa pièce lue en base alors qu'aucune ligne de banque ne la porte
test('A77g : dette 401 écrite, pièce lue et relue avant l\'écriture ; extournes rangées ; mêmes sources = rien réécrit ; réponse sans nom ni montant', async () => {
  const dette = { cle: 'f1#1', vendeur: 'ZORGLUB', type: 'facture', date: '2031-12-30', bien: 'b1', montant: 700, compte: '401', statut: 'prouvee-par-le-paiement', paiement: { ligne: 'x', compte: 'c', date: '2032-01-19' } };
  const dettes_cloture = { an: AN, statut: 'a-prouver', dettes: [dette], a_part: [], annee_suivante: [], anterieures: { nb: 0, total: 0 }, comptes: [{ compte: '401', calcul: 700, fec: 0 }] }, piece = { ...PIECE, theme: 'conciergerie', date: '2031-12-30' };
  const neuve = async (o = {}) => { const b = await base({ liasse: true, ...o }), l = await b.depot.etatLire(`base-liasse:${AN}`); await b.depot.etatEcrire(`base-liasse:${AN}`, { ...l, fin_lmnp: { ...l.fin_lmnp, dettes_cloture } }); await ranger1(b, 'lmnp', piece); return b; };
  const b = await neuve(), r = await lancer(b, { biensConnus: BIENS_INV }), [j] = await lu(b); assert.equal(r.ok, true); assert.equal(j.journal.balance['401000'].solde, -700); assert.equal(j.journal.balance['622620'].solde, 700); assert.equal(j.journal.controles.equilibre, true); assert.deepEqual(j.fin_annee.extournes, []);
  assert.doesNotMatch(JSON.stringify(r), /ZORGLUB|622620|401000|700|f1/); assert.equal((await lancer(b, { biensConnus: BIENS_INV })).deja, true);
  const c = await neuve(); assert.equal((await lancer(c, { biensConnus: BIENS_INV, porte: async () => { await ranger1(c, 'lmnp', { ...piece, montant: 701 }); } })).code, 'entrees-changees'); assert.deepEqual(await lu(c), [null, null, null]);
  // la même pièce reliée à une ligne de banque de l'exercice : jamais une deuxième charge
  const e = await neuve({ verdicts: [{ ...PIECES[0], pieces: ['f1#1'] }] });
  await lancer(e, { biensConnus: BIENS_INV }); const [k] = await lu(e); if (k.erreur) assert.fail(k.erreur); assert.equal(k.journal.balance['401000'], undefined); assert.match(k.fin_annee.ecartees.map((x) => x.raison).join(), /déjà reliée/);
  // reliée seulement par une ligne du classement (part de carte) : même refus
  const h = await neuve({ cl: { lignes: [C(BANQUE[0], 'perso'), { ...C(BANQUE[1], 'charge'), pieces: ['f1#1'] }, C(BANQUE[2], 'perso'), C(BANQUE[5], 'perso')] } }); await lancer(h, { biensConnus: BIENS_INV }); assert.match((await lu(h))[0].fin_annee.ecartees.map((x) => x.raison).join(), /déjà reliée/);
});

// Lot A77h : loyers et commissions des plateformes, lus dans les jeux actifs
const CFGP = { ...CFG, intermediaires: { airbnb: '467050', abritel: '467060', 'booking-saint-maurice': '467040' } }, NOM_BIEN = Object.keys(req('../config/plan-comptable-lmnp.json').recettes)[0];
const lancerP = (b, o = {}) => lancer(b, { cfg: CFGP, biensConnus: [{ id: 'b1', nom: NOM_BIEN, type: 'bien' }], ...o });
async function plateformes(b, brut = 43210, c = 'f', le = '2026-01-02') { // montants inventés
  const jeu = async (faits, mot, an, valeur) => { const k = cleJeu(mot, an, valeur); await faits.ajouter([[k, valeur], [cleFin(mot, an, new Date(`${le}T01:00:00.000Z`)), { jeu: k, version_code: 'x' }]]); return k; };
  const cle = cleFait({ type: 'airbnb', sha: c.repeat(64), position: 1, version: VERSION_AIRBNB }), v = { ...F('HA', '1', '2031-03-08', '706100', brut), texte_sha: c.repeat(64), champs: { montant_ligne: brut - 4321, colonnes_taxe: '', debut: '2031-03-05', fin: '2031-03-08' } };
  await b.faits.ajouter([[cleDoc(c.repeat(64), VERSION_AIRBNB), { nom: 'x.csv', sources: ['x'], modifie: null, pages: null, origine: 'tableur', version_code: VERSION_AIRBNB, texte_sha: c.repeat(64) }], [cle, v]]);
  const ja = await jeu(b.faits, 'airbnb', AN, { version_code: VERSION_AIRBNB, lignes: [{ fait: cle, bien: 'b1', mois: '2031-03', date: '2031-03-08', reservation: 'RZORG', type: 'Réservation', brut, frais: 4321 }], a_prouver: [] });
  await jeu(b.faits, 'nuits', AN, { entrees: { airbnb: ja, abritel: [] }, biens: [{ bien: 'b1', mois: [{ reservations: [{ plateforme: 'airbnb', code: 'RZORG', arrivee: '2031-03-05', depart: '2031-03-08' }] }] }] });
  const k = `base-liasse:${AN}`, l = await b.depot.etatLire(k); // liasse recalculée après les jeux : sa signature les suit
  if (l) await b.depot.etatEcrire(k, { ...l, fin_lmnp: { ...l.fin_lmnp, sources_sha: await signatureFinLmnp({ fx: b.faits, an: AN, precA: null }) } });
  return ja;
}
async function baseP() { // liasse à jour avec des séjours à recevoir lus et vides
  const b = await base({ liasse: true }), k = `base-liasse:${AN}`, l = await b.depot.etatLire(k);
  await b.depot.etatEcrire(k, { ...l, fin_lmnp: { ...l.fin_lmnp, sejours_a_recevoir: { an: AN, sejours: [], causes: [], a_prouver: [], sans_montant: [], od: [], statut: 'prouve', complet: true } } }); return b;
}

test('A77h : loyer brut et commission écrits depuis les jeux ; restes du 467 dits ; réponse sans montant ni réservation ; mêmes sources = rien réécrit', async () => {
  const b = await baseP(); await plateformes(b); const r = await lancerP(b), [j] = await lu(b), p = j.plateformes;
  assert.equal(r.ok, true); assert.deepEqual(p.familles.map((f) => [f.famille, f.etat]), [['airbnb', 'complete'], ['abritel', 'absente'], ['booking-saint-maurice', 'absente']]); assert.equal(p.familles[0].ecrites, 1);
  assert.equal(j.journal.controles.equilibre, true); assert.equal(j.journal.balance['467050'].solde, 38889); assert.equal(j.journal.balance['622620'].solde, 4321); // inventé
  const reste = p.restes.find((x) => x.famille === 'airbnb'); assert.equal(reste.solde, 38889); assert.ok(reste.causes.length); assert.deepEqual([reste.du, reste.ecart, reste.du_statut], [null, null, 'inconnue']); assert.ok(!codes(r).includes('plateformes-solde-different')); // inventé
  assert.doesNotMatch(JSON.stringify(r), /RZORG|43210|38889|4321|467050|706100/); assert.ok(codes(r).includes('plateformes-incompletes')); assert.ok(!codes(r).includes('autre')); assert.equal((await lancerP(b)).deja, true);
  await plateformes(b, 50000, '9', '2026-01-03'); assert.equal((await lancerP(b)).deja, false); // nouvel export, « nuits » relu avec lui
});

test('A77se : somme due lue sur les versements de l\'export, à côté du solde du 467 ; écart compté dans la réponse, sans montant ; écritures inchangées ; autre profil non lu = inconnue', async () => {
  const sans = { ...configTaxeTva(), taxe: { ...configTaxeTva().taxe, autresProfils: [] } }, b = await baseP(), S = '7'.repeat(64), pos = (n) => cleFait({ type: 'airbnb', sha: S, position: n, version: VERSION_AIRBNB }), commun = { date: '2031-12-30', devise: 'EUR', texte_sha: S };
  await plateformes(b); await b.faits.ajouter([[cleDoc(S, VERSION_AIRBNB), { nom: 'y.csv', sources: ['y'], modifie: null, pages: null, origine: 'tableur', version_code: VERSION_AIRBNB, texte_sha: S }],
    [pos(1), { ...commun, reference: null, champs: { type: 'Payout', verse: 7000 } }], [pos(2), { ...commun, reference: 'RZORG', champs: { type: 'Réservation', statut: 'Ancien voyageur', debut: '2031-12-26', fin: '2031-12-30', revenus_bruts: 7500, frais_service: 500, montant_ligne: 7000 } }]]); // inventé
  const valeur = { version_code: VERSION_AIRBNB, docs: [{ doc: cleDoc(S, VERSION_AIRBNB) }], lignes: [{ fait: pos(2), bien: 'b1', mois: '2031-12', date: '2031-12-30', reservation: 'RZORG', type: 'Réservation', brut: 7500, frais: 500 }], a_prouver: [] }, k = cleJeu('airbnb', AN, valeur); // inventé
  await b.faits.ajouter([[k, valeur], [cleFin('airbnb', AN, new Date('2026-01-03T01:00:00.000Z')), { jeu: k, version_code: 'x' }]]);
  const r = await lancerP(b, { cfgTaxe: sans }), [j] = await lu(b), reste = j.plateformes.restes.find((x) => x.famille === 'airbnb'); assert.equal(r.ok, true);
  assert.deepEqual([reste.du, reste.ecart, reste.du_statut, reste.du_attente], [7000, reste.solde - 7000, 'a-prouver', [{ date: '2031-12-30', montant: 7000 }]]); // inventé
  assert.deepEqual(r.raisons.find((x) => x.code === 'plateformes-solde-different'), reste.ecart ? { code: 'plateformes-solde-different', nombre: 1 } : undefined); assert.doesNotMatch(JSON.stringify(r), /7000|RZORG/); assert.equal(j.journal.balance['467050'] ? j.journal.balance['467050'].solde : 0, reste.solde);
  assert.equal((await lancerP(b)).ok, true); assert.equal((await lu(b))[0].plateformes.restes.find((x) => x.famille === 'airbnb').du, null);
});

test('A77lg : lettrage rangé à côté du journal ; réponse sans montant ni réservation ; écritures inchangées ; deuxième passage : rien réécrit', async () => {
  const b = await baseP(); await plateformes(b); const r = await lancerP(b), [j] = await lu(b), c = j.lettrage.comptes.find((x) => x.compte === '467050');
  assert.equal(j.lettrage.statut, 'provisoire'); assert.deepEqual([c.groupes, c.sans_lettre.lignes, c.sans_lettre.montant], [[], 1, j.journal.balance['467050'].solde]); assert.ok(c.raisons.length);
  assert.ok(j.sources.versions.includes(VERSION_LETTRAGE)); assert.doesNotMatch(JSON.stringify(r), /lettrage|sans_lettre|RZORG|43210|38889/); assert.equal((await lancerP(b)).deja, true);
});

test('A77ls : virement payé et lettré, séjour relié : ligne de banque reliée ; loyer à prouver, lettrage instable : comme avant ; deuxième passage : rien réécrit', async () => {
  const net = 38889, cr = L('BB', S1, 2, '2031-03-10', net), cgc = { ...CFGC, regles: [...CFGC.regles, { id: 'airbnb', sens: 'credit', categorie: { type: 'intermediaire', source: 'airbnb' } }] }, c4 = [C(BANQUE[0], 'perso'), C(BANQUE[1], 'charge'), C(BANQUE[2], 'perso'), C(BANQUE[5], 'perso')]; // inventé
  const monde = async (statut = 'Ancien voyageur') => {
    const cs = COMPTES(); cs[1].solde_31_12 = net; cs[1].releves[0].nouveau = net;
    const b = await base({ liasse: true, comptes: cs, cl: { config_sha: empreinteConfig(cgc), lignes: [...c4, { ...C(cr, 'perso'), regle: 'airbnb', type: 'intermediaire' }] } }), k = `base-liasse:${AN}`, sha = 'f'.repeat(64), cle = (n) => cleFait({ type: 'airbnb', sha, position: n, version: VERSION_AIRBNB }), v = (champs) => ({ ...F('HA', '1', '2031-03-09', '706100', 43210), devise: 'EUR', reference: 'RZORG', texte_sha: sha, champs });
    const doc = cleDoc(sha, VERSION_AIRBNB); await b.faits.ajouter([[doc, { nom: 'x.csv', sources: ['x'], modifie: null, pages: null, origine: 'tableur', version_code: VERSION_AIRBNB, texte_sha: sha }], [cle(1), v({ type: 'Payout', verse: net })], [cle(2), v({ type: 'Réservation', statut, debut: '2031-03-05', fin: '2031-03-08', revenus_bruts: 43210, frais_service: 4321, montant_ligne: net, colonnes_taxe: '' })]]);
    const ja = await jeu(b.faits, 'airbnb', AN, { version_code: VERSION_AIRBNB, docs: [{ doc }], lignes: [{ fait: cle(2), bien: 'b1', mois: '2031-03', date: '2031-03-09', reservation: 'RZORG', type: 'Réservation', brut: 43210, frais: 4321 }], a_prouver: [] });
    await jeu(b.faits, 'nuits', AN, { entrees: { airbnb: ja, abritel: [] }, biens: [{ bien: 'b1', mois: [{ reservations: [{ plateforme: 'airbnb', code: 'RZORG', arrivee: '2031-03-05', depart: '2031-03-08' }] }] }] });
    const l = await b.depot.etatLire(k); await b.depot.etatEcrire(k, { ...l, fin_lmnp: { ...l.fin_lmnp, sources_sha: await signatureFinLmnp({ fx: b.faits, an: AN, precA: null }), sejours_a_recevoir: { an: AN, sejours: [], causes: [], a_prouver: [], sans_montant: [], od: [], statut: 'prouve', complet: true } } }); return b;
  };
  const sansProfil = { ...configTaxeTva(), taxe: { ...configTaxeTva().taxe, autresProfils: [] } }, passer = (b, o = {}) => lancerP(b, { banque: async () => ({ ok: true, lignes: [...BANQUE, cr] }), cfgClassement: cgc, cfgTaxe: sansProfil, ...o }), jambe = (j) => { const y = j.journal.ecritures.find((e) => e.source === `BB|${S1}|2`).lignes.find((x) => x.compte === '467050'); return [y.credit, y.statut, y.raison]; }, OUI = [net, 'reliee', null], NON = [net, 'a-prouver', 'relevé de l\'intermédiaire à lettrer'];
  const b = await monde(), r = await passer(b), [j] = await lu(b); assert.equal(r.ok, true); assert.equal(j.lettrage.comptes[0].groupes.length, 1); assert.deepEqual(jambe(j), OUI); assert.ok(j.sources.versions.includes(VERSION_LETTRAGE_STATUT)); assert.equal((await passer(b)).deja, true);
  // même monde, journal qui ne reçoit pas la liste : même lettrage, mêmes montants et mêmes soldes, une jambe à prouver de plus
  const s = await monde(), t = await passer(s, { modules: { journalLmnp: (e) => journalLmnp({ ...e, lettres: [] }) } }), [k] = await lu(s), soldes = (x) => Object.fromEntries(Object.entries(x.journal.balance).map(([c, y]) => [c, [y.debit, y.credit, y.solde]])); assert.deepEqual(jambe(k), NON); assert.deepEqual(k.lettrage, j.lettrage); assert.deepEqual(soldes(k), soldes(j)); assert.equal(t.a_prouver, r.a_prouver + 1);
  // séjour annulé payé : lettré, mais sa ligne reste à prouver
  const c = await monde('zorglub'); await passer(c); const [m] = await lu(c); assert.equal(m.lettrage.comptes[0].groupes.length, 1); assert.deepEqual(jambe(m), NON);
  // le journal rendu ne donne plus la même liste (séjour devenu à prouver) : refait sans elle
  const d = await monde(); let n = 0; await passer(d, { modules: { journalLmnp: (e) => { const x = journalLmnp(e); if (e.lettres.length) { n += 1; for (const y of x.ecritures) if (y.source.startsWith('plateforme|')) for (const z of y.lignes) z.statut = 'a-prouver'; } return x; } } }); assert.equal(n > 0, true); assert.deepEqual(jambe((await lu(d))[0]), NON);
});

test('A77h : liasse absente : plateformes refusées, raison de fin d\'année gardée ; jeu changé pendant le passage ou lecture ratée : rien d\'écrit', async () => {
  const a = await base(); await plateformes(a); const r = await lancerP(a), [j] = await lu(a); assert.equal(j.plateformes.familles[0].etat, 'refusee'); assert.ok(codes(r).includes('plateformes-refusees')); assert.ok(codes(r).includes('ecritures-de-fin-d-annee-non-fournies'));
  const b = await baseP(); await plateformes(b); const vrai = b.faits.jeuActif; let n = 0; b.faits.jeuActif = async (id, an) => { const x = await vrai(id, an); return id === 'airbnb' && n++ ? { ...x, cle: 'autre' } : x; };
  assert.equal((await lancerP(b)).code, 'entrees-changees'); assert.deepEqual(await lu(b), [null, null, null]);
  const c = await baseP(); await plateformes(c); const g = c.faits.jeuActif; c.faits.jeuActif = async (id, an) => { if (id === 'airbnb') throw new Error('saturé'); return g(id, an); }; assert.equal((await lancerP(c)).code, 'lecture-ratee'); assert.deepEqual(await lu(c), [null, null, null]);
  const d = await baseP(); await plateformes(d); const k = `base-liasse:${AN}`, l = await d.depot.etatLire(k); assert.equal((await lancerP(d, { porte: async () => { await d.depot.etatEcrire(k, { ...l, maj: 'plus tard' }); } })).code, 'entrees-changees');
});

test('A77h : pièce Booking reliée à un débit : lue en base et passée au module ; module en erreur : journal gardé, dit', async () => {
  const b = await baseP(); let vu; const faux = (e) => { vu = e; return { od: [], familles: [], ecartees: [], non_calculees: [], erreur: 'x' }; };
  const r = await lancerP(b, { modules: { ecrituresPlateformes: faux } }); assert.equal(r.ok, true); assert.ok(codes(r).includes('plateformes-en-erreur')); assert.deepEqual(vu.piecesDebits, [{ cle: 'p1', vendeur: null }]); assert.equal(vu.liasseFraiche, true); assert.ok(Array.isArray(vu.od));
  // pièce connue : son vendeur ; pièce d'un crédit : pas un débit
  const c = await base({ liasse: true, verdicts: [{ ...PIECES[0], pieces: ['f1#1'] }] }); await ranger1(c, 'lmnp', { ...PIECE, vendeur: 'BOOKING.COM' }); await lancerP(c, { modules: { ecrituresPlateformes: faux } }); assert.deepEqual(vu.piecesDebits, [{ cle: 'f1#1', vendeur: 'BOOKING.COM' }]);
  const d = await base({ liasse: true, verdicts: [{ ...PIECES[0], pieces: ['f1#1'] }], cl: { lignes: [C(BANQUE[0], 'perso'), { ...C(BANQUE[1], 'charge'), montant: 700 }, C(BANQUE[2], 'perso'), C(BANQUE[5], 'perso')] } }); await lancerP(d, { modules: { ecrituresPlateformes: faux } }); assert.deepEqual(vu.piecesDebits, []);
  // vendeur non lu : nom du fichier ; liasse absente : écritures de fin d'année nulles, jamais une liste vide
  const e = await base({ verdicts: [{ ...PIECES[0], pieces: ['f1#1'] }] }); await ranger1(e, 'lmnp', { ...PIECE, vendeur: null }); await lancerP(e, { modules: { ecrituresPlateformes: faux } }); assert.deepEqual(vu.piecesDebits, [{ cle: 'f1#1', vendeur: 'f1.pdf' }]); assert.equal(vu.od, null); assert.equal(vu.liasseFraiche, false);
  // résultat des plateformes dans les sources : changé seul (journal figé), il fait réécrire
  const s = (await lu(e))[0].sources; assert.match(s.plateformes_sha, /^[0-9a-f]{64}$/); assert.equal(s.plateformes.length, 7); const fige = { journalLmnp: () => ({ erreur: 'fige' }) }, avec = (x) => lancerP(e, { modules: { ...fige, ecrituresPlateformes: () => ({ od: [], familles: [], ecartees: x, non_calculees: [] }) } });
  await avec([]); assert.equal((await avec([])).deja, true); assert.equal((await avec([1])).deja, false);
});

test('A77lk : factures et récapitulatifs Booking passés au lettrage : facture sans récapitulatif = sans lettre, raison dite', async () => {
  const b = await baseP(), v = versionsMemesMontants('booking')[0]; await jeu(b.faits, 'booking-saint-maurice', AN, { version_code: v, lignes: [{ doc: 'dz', bien: 'b1', periode: '2031-06', montants: { ventes: 900, commission: 100 } }], a_prouver: [], docs: [] });
  const l = (compte, debit, credit) => ({ compte, debit, credit, statut: 'a-prouver', raison: 'essai' }), od = [{ journal: 'OD', date: '2031-06-30', piece: 'dz', source: `plateforme|${AN}|dz`, lib: 'essai', statut: 'a-prouver', lignes: [l('467040', 800, 0), l('622620', 100, 0), l('706100', 0, 900)] }];
  const r = await lancerP(b, { modules: { ecrituresPlateformes: () => ({ od, familles: [], ecartees: [], non_calculees: [] }) } }), [j] = await lu(b); assert.equal(r.ok, true);
  const c = j.lettrage.comptes.find((x) => x.compte === '467040'); assert.deepEqual([c.groupes, c.raisons, c.sans_lettre.raisons], [[], [], [{ raison: 'aucun récapitulatif de versements lu pour ce bien', lignes: 1, montant: 800 }]]);
});

// Lot A77j : comptes rendus des gérants, lus dans les jeux actifs
const GERANT = 'poulet-le-havre', CFGG = { ...CFGP, intermediaires: { ...CFGP.intermediaires, [GERANT]: '467030' } }, lancerG = (b, o = {}) => lancer(b, { cfg: CFGG, biensConnus: [{ id: 'lehavre', nom: 'Le Havre', type: 'bien' }], ...o });
async function gerant(b, montant = 2130, le = '2026-01-02', aJour = true) { // montants inventés
  const valeur = { version_code: VERSION_GERANT, a_prouver: [], hors_section: 0, sans_sens: 0, hors_colonne: 0, lignes: [{ fait: 'g1', bien: 'le-havre', periode: '2031-03', date: null, classe: 'depense', sens: 'debit', libelle: 'Assurance loyers impayés ', montant, controlee: true },
    { fait: 'g2', bien: 'le-havre', periode: '2031-03', date: null, classe: 'depense', sens: 'debit', libelle: 'ZORGLUB - Chauffe eau', montant: 98765, controlee: true }] }; // inventé
  const k = cleJeu(GERANT, AN, valeur); await b.faits.ajouter([[k, valeur], [cleFin(GERANT, AN, new Date(`${le}T01:00:00.000Z`)), { jeu: k, version_code: 'x' }]]);
  const c = `base-liasse:${AN}`, l = await b.depot.etatLire(c); if (l && aJour) await b.depot.etatEcrire(c, { ...l, fin_lmnp: { ...l.fin_lmnp, sources_sha: await signatureFinLmnp({ fx: b.faits, an: AN, precA: null }) } }); // liasse recalculée après le jeu, comme le robot
  return k;
}
test('GER-1 : jeu du gérant plus récent que la liasse, ou liasse absente : gérant refusé, rien d\'écrit, dit en code ; liasse refaite : écrit', async () => {
  const b = await base({ liasse: true }); await gerant(b, 2130, '2026-01-02', false); // inventé
  for (const x of [b, await (async () => { const c = await base(); await gerant(c); return c; })()]) {
    const r = await lancerG(x), g = (await lu(x))[0].gerants; assert.equal(r.ok, true); assert.equal(g.od, 0); assert.ok(codes(r).includes('gerants-refusees') && !codes(r).includes('gerants-en-erreur')); assert.match(g.familles.find((f) => f.famille === GERANT).raisons[0], /fin d'année non lues/);
  }
  await gerant(b, 2130, '2026-01-02'); const r = await lancerG(b); assert.equal((await lu(b))[0].gerants.od, 2); assert.ok(!codes(r).includes('gerants-refusees')); // inventé
});
test('A77j : dépense du gérant écrite depuis son jeu, reste du 467 dit ; réponse sans montant ni nom ; mêmes sources = rien réécrit ; nouveau jeu = refait', async () => {
  const b = await base({ liasse: true }), k = await gerant(b), r = await lancerG(b), [j] = await lu(b), g = j.gerants; assert.equal(r.ok, true); assert.equal(g.od, 2); assert.deepEqual(g.familles.map((f) => f.etat).sort(), ['absente', 'incomplete']); assert.match(g.attente[0].raison, /nature à lire/);
  assert.equal(j.journal.controles.equilibre, true); assert.equal(j.journal.balance['616120'].solde, 2130); assert.equal(j.journal.balance['467030'].solde, -2130 - 98765); assert.ok(j.sources.gerants.includes(k)); assert.match(j.sources.gerants_sha, /^[0-9a-f]{64}$/); // inventé
  const reste = j.plateformes.restes.find((x) => x.famille === GERANT); assert.deepEqual([reste.solde, reste.attendu, reste.egal], [-2130 - 98765, null, null]); assert.ok(reste.causes.length); // inventé
  assert.doesNotMatch(JSON.stringify(r), /ZORGLUB|2130|98765|616120|467030|poulet/i); assert.ok(codes(r).includes('gerants-incompletes')); assert.ok(!codes(r).includes('autre')); assert.ok(!codes(r).includes('ecritures-refusees')); assert.equal((await lancerG(b)).deja, true);
  await gerant(b, 2140, '2026-01-03'); assert.equal((await lancerG(b)).deja, false);
});

test('A77j : jeu changé pendant le passage ou lecture ratée : rien d\'écrit ; module en erreur : journal gardé, dit ; lignes reliées à une pièce passées, null si verdicts absents', async () => {
  const b = await base({ liasse: true }); await gerant(b); const vrai = b.faits.jeuActif; let n = 0; b.faits.jeuActif = async (id, an) => { const x = await vrai(id, an); return id === GERANT && n++ ? { ...x, cle: 'autre' } : x; };
  assert.equal((await lancerG(b)).code, 'entrees-changees'); assert.deepEqual(await lu(b), [null, null, null]);
  const c = await base({ liasse: true }), g = c.faits.jeuActif; c.faits.jeuActif = async (id, an) => { if (id === GERANT) throw new Error('saturé'); return g(id, an); }; assert.equal((await lancerG(c)).code, 'lecture-ratee'); assert.deepEqual(await lu(c), [null, null, null]);
  let vu; const faux = (e) => { vu = e; return { od: [], familles: [], ecartees: [], erreur: 'x' }; }, d = await base({ liasse: true }), r = await lancerG(d, { modules: { ecrituresGerants: faux } }); assert.equal(r.ok, true); assert.ok(codes(r).includes('gerants-en-erreur')); assert.deepEqual(vu.lignesAvecPiece, [PIECES[0].ligne]); assert.ok(Array.isArray(vu.biensQuotePart));
  const f = await base({ liasse: true, verdicts: [{ ...PIECES[0], verdict: 'a-prouver' }] }); await lancerG(f, { modules: { ecrituresGerants: faux } }); assert.deepEqual(vu.lignesAvecPiece, []);
  await f.depot.etatEcrire(`base-verdicts:${AN}`, null); await lancerG(f, { modules: { ecrituresGerants: faux } }); assert.equal(vu.lignesAvecPiece, null);
});

test('A77j : solde attendu différent du 467 = code public', async () => {
  const b = await base({ liasse: true }), faux = () => ({ od: [], ecartees: [], familles: [{ famille: GERANT, gerant: true, etat: 'incomplete', biens: ['x'], attendu: 5, causes: ['c'], soldes: { fin: 7 } }] }); // inventé
  assert.ok(codes(await lancerG(b, { modules: { ecrituresGerants: faux } })).includes('gerants-solde-inattendu')); const reste = (await lu(b))[0].plateformes.restes.find((x) => x.famille === GERANT); assert.deepEqual([reste.solde, reste.attendu, reste.egal, reste.imprime, reste.causes], [0, 5, false, 7, ['c']]); // inventé
});

test('A77k : récapitulatif du gérant lu par le robot : compte de l\'exploitant et jeu passés au module, clé dans les sources ; changé pendant le passage ou illisible en base = rien d\'écrit ; réponse sans montant', async () => {
  const REC = 'baltard-virements', poser = async (b, montant = 4321, le = '2026-01-02') => { const valeur = { version_code: VERSION_GERANT, a_prouver: [], hors_section: 0, sans_sens: 0, hors_colonne: 0, lignes: [{ fait: 'v1', bien: 'montevrain', periode: '2031-03', date: null, classe: 'solde', sens: 'credit', libelle: 'ZORGLUB', montant, controlee: true }] }, k = cleJeu(REC, AN, valeur); // inventé
    await b.faits.ajouter([[k, valeur], [cleFin(REC, AN, new Date(`${le}T01:00:00.000Z`)), { jeu: k, version_code: 'x' }]]); return k; };
  const b = await base({ liasse: true }); await gerant(b); const k = await poser(b); let vu; const faux = (e) => { vu = e; return { od: [], familles: [], ecartees: [] }; };
  const r = await lancerG(b, { modules: { ecrituresGerants: faux } }); assert.equal(r.ok, true); assert.equal(vu.exploitant, CFGG.exploitant); assert.equal(vu.jeux[REC].cle, k); assert.ok((await lu(b))[0].sources.gerants.includes(k)); assert.doesNotMatch(JSON.stringify(r), /4321|ZORGLUB/);
  assert.equal((await lancerG(b, { modules: { ecrituresGerants: faux } })).deja, true); await poser(b, 4322, '2026-01-03'); assert.equal((await lancerG(b, { modules: { ecrituresGerants: faux } })).deja, false); // inventé
  const c = await base({ liasse: true }), vrai = c.faits.jeuActif; await poser(c); let n = 0; c.faits.jeuActif = async (id, an) => { const x = await vrai(id, an); return id === REC && n++ ? { ...x, cle: 'autre' } : x; }; assert.equal((await lancerG(c)).code, 'entrees-changees'); assert.deepEqual(await lu(c), [null, null, null]);
  c.faits.jeuActif = async (id, an) => { if (id === REC) throw new Error('saturé'); return vrai(id, an); }; assert.equal((await lancerG(c)).code, 'lecture-ratee'); assert.deepEqual(await lu(c), [null, null, null]);
});

// Lot A77L : factures mensuelles de la conciergerie, lues dans leur jeu actif
test('A77L : facture écrite par le robot ; pièces reliées et empreintes passées ; jeu changé, saturé ou en erreur ; réponse sans montant ni nom', async () => {
  const CON = 'cleerz-courbevoie', EMP = 'c'.repeat(64), cfg = { ...CFGG, intermediaires: { ...CFGG.intermediaires, [CON]: '467010' } }, lancerC = (b, o = {}) => lancer(b, { cfg, biensConnus: [{ id: 'courbevoie', nom: 'Courbevoie', type: 'bien' }], ...o });
  const poser = async (b, ttc = 4321, le = '2026-01-02') => { const valeur = { version_code: 'cleerz-v1', a_prouver: [], docs: [{ id: 'c1', doc: `doc:${EMP}:cleerz-v1` }], lignes: [{ doc: `doc:${EMP}:cleerz-v1`, bien: 'courbevoie', periode: '2031-03', date: '2031-03-31', montants: { ttc, encaisse: 98765 } }] }, k = cleJeu(CON, AN, valeur); // inventé
    await b.faits.ajouter([[k, valeur], [cleFin(CON, AN, new Date(`${le}T01:00:00.000Z`)), { jeu: k, version_code: 'x' }]]);
    const l = await b.depot.etatLire(`base-liasse:${AN}`); await b.depot.etatEcrire(`base-liasse:${AN}`, { ...l, fin_lmnp: { ...l.fin_lmnp, sources_sha: await signatureFinLmnp({ fx: b.faits, an: AN, precA: null }) } }); return k; }; // la liasse suit ce jeu
  const b = await base({ liasse: true }), k = await poser(b), r = await lancerC(b), [j] = await lu(b); assert.equal(r.ok, true); assert.equal(j.conciergerie.od, 1); assert.equal(j.journal.balance['622620'].solde, 4321); assert.equal(j.journal.balance['467010'].solde, -4321); assert.equal(j.journal.controles.equilibre, true); // inventé
  const reste = j.plateformes.restes.find((x) => x.famille === CON); assert.deepEqual([reste.solde, reste.attendu, reste.egal], [-4321, -4321, true]); assert.deepEqual(j.sources.conciergerie, JEUX_CONCIERGERIE.map((id) => (id === CON ? k : null))); // lot conciergerie-annuelle-1 : un jeu par conciergerie, null si absent (comme les gérants) ; inventé
  assert.ok(codes(r).includes('conciergerie-incompletes')); assert.ok(!codes(r).includes('ecritures-refusees') && !codes(r).includes('autre') && !codes(r).includes('gerants-solde-inattendu')); // inventé
  assert.doesNotMatch(JSON.stringify(r), /4321|98765|467010|622620|cleerz|courbevoie/i); assert.equal((await lancerC(b)).deja, true); await poser(b, 4322, '2026-01-03'); assert.equal((await lancerC(b)).deja, false); // inventé
  // pièces passées au module : celle du document, avec son empreinte, et la liste reliée ; null si les verdicts manquent
  let vu; const faux = (e) => { vu = e; return { od: [], ecartees: [], erreur: 'x', familles: [{ famille: CON, conciergerie: true, etat: 'incomplete', biens: ['x'], attendu: 5, causes: ['c'] }] }; }; // inventé
  await b.depot.etatEcrire(`base-pieces:lmnp:${AN}:f1`, { fichier: 'f1', nom: 'copie.pdf', empreinte: EMP, pieces: [{ ...PIECE, vendeur: 'DUPIN' }] }); await b.depot.etatEcrire(`base-pieces-index:lmnp:${AN}`, { ids: ['f1'], nb: { f1: 1 }, maj: MAJ }); const x = await lancerC(b, { modules: { ecrituresConciergerie: faux } }); assert.ok(codes(x).includes('conciergerie-en-erreur') && codes(x).includes('conciergerie-solde-inattendu') && !codes(x).includes('gerants-solde-inattendu')); assert.ok(Array.isArray(vu.piecesReliees) && Array.isArray(vu.od) && Array.isArray(vu.biensQuotePart)); assert.deepEqual(vu.pieces.map((p) => [p.cle, p.empreinte_fichier, p.nom]), [['f1#1', EMP, 'copie.pdf']]); assert.match((await lu(b))[0].sources.conciergerie_sha, /^[0-9a-f]{64}$/);
  const fige = { journalLmnp: () => ({ erreur: 'fige' }) }, avec = (ecartees) => lancerC(b, { modules: { ...fige, ecrituresConciergerie: () => ({ od: [], familles: [], ecartees }) } }); await avec([]); assert.equal((await avec([])).deja, true); assert.equal((await avec([1])).deja, false);
  await b.depot.etatEcrire(`base-verdicts:${AN}`, null); await lancerC(b, { modules: { ecrituresConciergerie: faux } }); assert.equal(vu.piecesReliees, null);
  // liasse périmée : jamais une liste vide, rien d'écrit
  const p = await base({ liasse: true }); await poser(p); await p.depot.etatEcrire(`base-liasse:${AN}`, { ...(await p.depot.etatLire(`base-liasse:${AN}`)), banque_maj: 'autre' }); const q = await lancerC(p); assert.ok(codes(q).includes('conciergerie-refusees')); assert.equal((await lu(p))[0].conciergerie.od, 0); await lancerC(p, { modules: { ecrituresConciergerie: faux } }); assert.equal(vu.od, null);
  const c = await base({ liasse: true }), vrai = c.faits.jeuActif; await poser(c); let n = 0; c.faits.jeuActif = async (id, an) => { const y = await vrai(id, an); return id === CON && n++ ? { ...y, cle: 'autre' } : y; }; assert.equal((await lancerC(c)).code, 'entrees-changees'); assert.deepEqual(await lu(c), [null, null, null]);
  c.faits.jeuActif = async (id, an) => { if (id === CON) throw new Error('saturé'); return vrai(id, an); }; assert.equal((await lancerC(c)).code, 'lecture-ratee'); assert.deepEqual(await lu(c), [null, null, null]);
});

// Lot A63d : causes calculées demandées à la comparaison ; dotations manquantes : liste si les achats sont comparés au tableau, sinon « non fournie »
test('A63d : la comparaison calcule ses causes ; dotations manquantes passées, null si la liasse ou les achats manquent', async () => {
  const b = await base({ liasse: true }); let v = await espion(b); assert.equal(v.fec.calculees, true); assert.equal(v.fec.causes, null); assert.equal(v.fec.dotationsEcartees === null || Array.isArray(v.fec.dotationsEcartees), true);
  const [, c] = await lu(b); assert.ok(Array.isArray(c.comparaison.causes_calculees) && Array.isArray(c.comparaison.causes_non_calculees)); assert.deepEqual(c.comparaison.causes_refusees, []);
  const cle = `base-liasse:${AN}`, l = await b.depot.etatLire(cle), dot = { an: AN, raisons: [], lignes: [], anomalies: [], sommes: { prouve: 0, egal_cabinet: 0, a_prouver: 0, total: 0 } };
  const poser = (acquisitions) => b.depot.etatEcrire(cle, { ...l, fin_lmnp: { ...l.fin_lmnp, dotations: dot, acquisitions } });
  await poser({ an: AN, controle: [], raisons: [], gerants_sans_jeu: [], lignes: [], acquisitions: [], a_prouver: [] }); v = await espion(b); const lus = acquisitionsLues((await b.depot.etatLire(cle)).fin_lmnp.acquisitions, AN); assert.deepEqual(v.fec.dotationsEcartees, lus ? [] : null); assert.equal(lus, true);
  await poser({ an: AN, erreur: 'x' }); v = await espion(b); assert.equal(v.fec.dotationsEcartees, null);
  v = await espion(await base()); assert.equal(v.fec.dotationsEcartees, null);
});

// Lot A26j-5 : détail des factures de la conciergerie, lu dans le texte gardé par clé exacte
test('A26j-5 : texte gardé lu par empreinte ; achat partagé au journal ; texte changé = recalcul, changé pendant le calcul = rien ; lecture ratée = rien', async () => {
  const CON = 'cleerz-courbevoie', EMP = 'c'.repeat(64), KT = `texte-piece:${EMP}`, cfg = { ...CFGG, intermediaires: { ...CFGG.intermediaires, [CON]: '467010' } }, lancerC = (b, o = {}) => lancer(b, { cfg, biensConnus: [{ id: 'courbevoie', nom: 'Courbevoie', type: 'bien' }], ...o });
  const T = ['Services   Base   Montant   Total HT   TVA (%)   Total TTC', 'Ménage et débours   2 unités   20,00 €   40,00 €   Aucune   40,00 €', 'Achat entretien', 'Lampe   1 unité   5,00 €   5,00 €   20%   6,00 €', 'Détails TVA', 'Total HT   45,00 €', 'Total TVA   1,00 €', 'Total TTC   46,00 €'].join('\n'), texte = (t) => ({ texte: t, complet: true, tronque: false, origine: 'texte' }); // inventé
  const poser = async (b) => { const valeur = { version_code: 'cleerz-v1', a_prouver: [], docs: [{ id: 'c1', doc: `doc:${EMP}:cleerz-v1` }], lignes: [{ doc: `doc:${EMP}:cleerz-v1`, bien: 'courbevoie', periode: '2031-03', date: '2031-03-31', montants: { ttc: 4600 } }] }, k = cleJeu(CON, AN, valeur); await b.faits.ajouter([[k, valeur], [cleFin(CON, AN, new Date('2026-01-02T01:00:00.000Z')), { jeu: k, version_code: 'x' }]]); await b.depot.etatEcrire(KT, texte(T));
    const l = await b.depot.etatLire(`base-liasse:${AN}`); await b.depot.etatEcrire(`base-liasse:${AN}`, { ...l, fin_lmnp: { ...l.fin_lmnp, sources_sha: await signatureFinLmnp({ fx: b.faits, an: AN, precA: null }) } }); }; // inventé
  const b = await base({ liasse: true }); await poser(b); /** @type {any} */ let vu; const vrai = (/** @type {any} */ e) => { vu = e; const r = ecrituresConciergerie({ ...e, banque: [{ compte: 'BA', releve: 'r', rang: 1, libelle: 'x', date: '2031-04-02', montant: -4600 }], classement: [{ id: 'BA|r|1', date: '2031-04-02', montant: -4600, type: 'intermediaire', statut: 'classee', regle: 'cleerz' }], ouvertures: [] }); return r; }; // inventé
  assert.equal((await lancerC(b, { modules: { ecrituresConciergerie: vrai } })).ok, true); assert.deepEqual(Object.keys(vu.textes), [EMP]); assert.equal(vu.textes[EMP].texte, T);
  const [j] = await lu(b), o = j.journal.ecritures.find((/** @type {any} */ x) => String(x.source).startsWith('conciergerie|')); assert.deepEqual(o.lignes.map((/** @type {any} */ x) => [x.compte, x.debit, x.credit, x.statut]), [['622620', 4000, 0, 'reliee'], ['622620', 600, 0, 'a-prouver'], ['467010', 0, 4600, 'reliee']]); assert.equal(j.journal.balance['622620'].solde, 4600); // inventé
  assert.deepEqual([o.piece, o.piece_ref], ['Facture de la conciergerie 03/2031, Courbevoie', { type: 'facture', doc: 'c1', page: null, ligne: null }]); assert.deepEqual(o.lignes.map((/** @type {any} */ x) => x.causes), [undefined, [{ code: 'nature-non-lue', ref: `doc:${EMP}:cleerz-v1` }], undefined]); // lot A77cg : intacts jusqu'au journal rangé
  assert.equal((await lancerC(b, { modules: { ecrituresConciergerie: vrai } })).deja, true); await b.depot.etatEcrire(KT, texte(`${T} `)); assert.equal((await lancerC(b, { modules: { ecrituresConciergerie: vrai } })).deja, false);
  await b.depot.etatEcrire(KT, null); assert.equal((await lancerC(b)).ok, true); // texte absent : raisons d'avant
  const c = await base({ liasse: true }); await poser(c); assert.deepEqual(await lancerC(c, { porte: async () => { await c.depot.etatEcrire(KT, texte('autre')); } }), { ok: false, code: 'entrees-changees' }); assert.deepEqual(await lu(c), [null, null, null]);
  const d = await base({ liasse: true }); await poser(d); const lire = d.depot.etatLire; for (const k of ['etatLire', 'etatPlusieurs']) { const f = d.depot[k]; if (f) d.depot[k] = async (/** @type {any} */ x) => { if ([x].flat().includes(KT)) throw new Error('coupure'); return f.call(d.depot, x); }; } assert.equal((await lancerC(d)).code, 'lecture-ratee'); d.depot.etatLire = lire; assert.deepEqual(await lu(d), [null, null, null]);
});

test('lot tva-factures-texte-2 : textes des factures de la plateforme passés au module, triés par nom ; changés, le journal est refait ; panne : rien d\'écrit', async () => {
  const b = await base(), d = b.depot, S = (/** @type {string} */ x) => x.repeat(64), vus = /** @type {any[]} */ ([]);
  await d.etatEcrire(`texte-piece:${S('a')}`, { nom: 'x - Booking - Facture.pdf', texte: 'un' }); await d.etatEcrire(`texte-piece:${S('b')}`, { nom: 'x - Booking - Contrat.pdf', texte: 'non' }); await d.etatEcrire(`texte-piece:${S('c')}`, { nom: 'x - Autre - Facture.pdf', texte: 'non' });
  const o = { modules: { ecrituresTvaCommissions: (/** @type {any} */ e) => { assert.ok(String(e.loueur).trim().includes(' '), 'nom du loueur des réglages'); vus.push(e.textes); return { od: [], familles: [], ecartees: [{ famille: 'sans-facture', source: String(e.textes.length), montant: null, raison: JSON.stringify(e.textes) }] }; } } };
  assert.equal((await lancer(b, o)).ok, true); assert.deepEqual(vus[0], [{ sha: S('a'), texte: { nom: 'x - Booking - Facture.pdf', texte: 'un' } }]);
  await d.etatEcrire(`texte-piece:${S('a')}`, { nom: 'x - Booking - Facture.pdf', texte: 'deux' }); assert.notEqual((await lancer(b, o)).deja, true); assert.equal(vus[1][0].texte.texte, 'deux');
  const avant = JSON.stringify(await lu(b)); d.etatNoms = async () => { throw new Error('panne'); };
  assert.deepEqual(await lancer(b, o), { ok: false, code: 'lecture-ratee' }); assert.equal(JSON.stringify(await lu(b)), avant);
});

// Lot A77cg (étape 77, c5) : texte des comptes rendus des gérants, lu avec les autres textes, dans la même empreinte d'entrées
test('A77cg : page et ligne d\'un gérant jusqu\'au journal rangé ; texte changé = recalcul, changé pendant le calcul = rien ; lecture ratée = rien ; récapitulatif compris', async () => {
  const G = 'baltard-montevrain', R = 'baltard-virements', E1 = 'a'.repeat(64), E2 = 'b'.repeat(64), KT = `texte-piece:${E1}`, T = 'garde\n\f  loyer 600,00\n', fait = `fait:gerant:${E1}:o${T.indexOf('600')}:${VERSION_GERANT}`; // inventé
  const poser = async (b) => { for (const [id, e, lignes] of /** @type {[string, string, any[]][]} */ ([[G, E1, [{ fait, bien: 'montevrain', classe: 'recette', sens: 'credit', montant: 60000, libelle: '03/2031 ZORGLUB', date: null, periode: '2031-03', controlee: true }]], [R, E2, []]])) { const valeur = { version_code: VERSION_GERANT, hors_section: 0, sans_sens: 0, hors_colonne: 0, a_prouver: [], docs: [{ id: `F-${id}`, doc: `doc:${e}:${VERSION_GERANT}`, texte_sha: shaTexte(T) }], lignes }, k = cleJeu(id, AN, valeur); await b.faits.ajouter([[k, valeur], [cleFin(id, AN, new Date('2026-01-02T01:00:00.000Z')), { jeu: k, version_code: 'x' }]]); } // inventé
    await b.depot.etatEcrire(KT, { texte: T }); const l = await b.depot.etatLire(`base-liasse:${AN}`); await b.depot.etatEcrire(`base-liasse:${AN}`, { ...l, fin_lmnp: { ...l.fin_lmnp, sources_sha: await signatureFinLmnp({ fx: b.faits, an: AN, precA: null }) } }); }; // inventé
  /** @type {any} */ let vu; const o1 = { biensConnus: [{ id: 'montevrain', nom: 'Montévrain', type: 'bien' }] }, un = (/** @type {any} */ e) => { vu = e; const ref = placeDuFait(fait, 60000, e.jeux[G].valeur.docs, e.textes), x = { statut: 'a-prouver', raison: 'bien sans compte de loyer unique', causes: [{ code: 'compte-a-confirmer', ref: fait }] }; return { od: [{ journal: 'OD', journalLib: 'OD', date: '2031-03-31', piece: 'Compte rendu', piece_ref: ref, source: `gerant|${AN}|${fait}`, lib: 'x', lignes: [{ compte: '467000', debit: 60000, credit: 0, ...x }, { compte: '706000', debit: 0, credit: 60000, ...x }] }], familles: [], ecartees: [] }; }, m = { ...o1, modules: { ecrituresGerants: un } }; // inventé
  const b = await base({ liasse: true }); await poser(b); assert.equal((await lancer(b, m)).ok, true); assert.deepEqual(Object.keys(vu.textes).sort(), [E1, E2]); assert.equal(vu.textes[E2], null);
  const o = (await lu(b))[0].journal.ecritures.find((/** @type {any} */ x) => String(x.source).startsWith('gerant|')); assert.deepEqual(o.piece_ref, { type: 'compte-rendu', doc: `F-${G}`, page: 2, ligne: 1 }); for (const l of o.lignes) assert.deepEqual(l.causes, [{ code: 'compte-a-confirmer', ref: fait }]);
  assert.equal((await lancer(b, m)).deja, true); await b.depot.etatEcrire(KT, { texte: `${T} ` }); assert.equal((await lancer(b, m)).deja, false); assert.equal((await lu(b))[0].journal.ecritures.find((/** @type {any} */ x) => String(x.source).startsWith('gerant|')).piece_ref.page, null);
  const c = await base({ liasse: true }); await poser(c); assert.deepEqual(await lancer(c, { ...m, porte: async () => { await c.depot.etatEcrire(KT, { texte: 'autre' }); } }), { ok: false, code: 'entrees-changees' });
  const d = await base({ liasse: true }); await poser(d); for (const k of ['etatLire', 'etatPlusieurs']) { const f = d.depot[k]; if (f) d.depot[k] = async (/** @type {any} */ x) => { if ([x].flat().includes(KT)) throw new Error('coupure'); return f.call(d.depot, x); }; } assert.equal((await lancer(d, m)).code, 'lecture-ratee');
});

// lot A77t (étape 77, a11) : affectation du résultat de N-1 branchée sur la base (montants inventés)
test('A77t : bénéfice de N-1 : OD AFF du 1er janvier au journal, 120 soldé ; à-nouveaux écartés : pas d’OD, code dit', async () => {
  const P = [F('OD', '1', '2030-12-31', '706000', -1000), F('OD', '1', '2030-12-31', '108000', 1000)]; // inventé
  let b = await base({ prec: P }), r = await lancer(b), [j] = await lu(b);
  const a = j.journal.ecritures.find((e) => e.source === `affectation|${AN}`);
  assert.ok(a, JSON.stringify(r.raisons));
  assert.deepEqual([a.date, a.piece], [`${AN}-01-01`, `AFF${AN - 1}`]);
  assert.deepEqual(a.lignes.map((l) => [l.compte, l.debit, l.credit, l.statut]), [['120000', 1000, 0, 'a-prouver'], ['108000', 0, 1000, 'a-prouver']]);
  const s120 = j.journal.ecritures.flatMap((e) => e.lignes).filter((l) => l.compte === '120000').reduce((t, l) => t + l.debit - l.credit, 0);
  assert.equal(s120, 0); assert.ok(!r.raisons.some((x) => /^affectation-/.test(x.code)));
  const Q = [F('OD', '1', '2030-12-31', '512910', 500), F('OD', '1', '2030-12-31', '706000', -500)]; // à-nouveau sur un compte de banque suivi : écarté
  b = await base({ prec: Q }); r = await lancer(b); [j] = await lu(b);
  assert.ok(!j.journal.ecritures.some((e) => String(e.source).startsWith('affectation|')));
  assert.ok(r.raisons.some((x) => x.code === 'affectation-sans-a-nouveaux'), JSON.stringify(r.raisons));
});

// Lot A77-b11, relecture 1 (M1) : de bout en bout par rangerJournalLmnp : second passage branché (jamais une dotation sans son immobilisation)
test('A77-b11 : achat de l\'exercice non payé = aucune dotation au journal, listée, case 254 avec l\'écart ; bien ancien à l\'à-nouveau écrit', async () => {
  const b = await base({ liasse: true }), cle = `base-liasse:${AN}`, l = await b.depot.etatLire(cle);
  const lignes = [{ numero: 'Z1', compte: '213000', bien: 'Arles', designation: 'Zorglub', dotation: 100, statut: 'egal-cabinet', raisons: [], debut: '2020-01-01', debut_retenu: '2020-01-01' }, // inventé
    { numero: 'Z2', compte: '218400', bien: 'Arles', designation: 'Zorglub', dotation: 50, statut: 'a-prouver', raisons: ['achat-non-prouve'], achat: 'fait:z2', debut: `${AN}-05-01`, debut_retenu: `${AN}-05-01` }];
  const dot = { an: AN, raisons: [], lignes, anomalies: [], sommes: { prouve: 0, egal_cabinet: 100, a_prouver: 50, total: 150 } };
  const acq = { an: AN, controle: [], raisons: [], gerants_sans_jeu: [], acquisitions: [{ cle: 'fait:z2', compte: '218400', montant: 500, source: 'fec', piece: 'p#1', raisons: ['paiement-absent'], paiement: null, verdict_paiement: { statut: 'a-prouver', raisons: ['paiement-absent'] } }] };
  await b.depot.etatEcrire(cle, { ...l, fin_lmnp: { ...l.fin_lmnp, dotations: dot, acquisitions: acq } });
  const v = await espion(b), [j, , cs] = await lu(b);
  const od28 = j.journal.ecritures.filter((e) => String(e.source).startsWith(`dotation-${AN}-`)).map((e) => e.source);
  assert.deepEqual(od28, [`dotation-${AN}-Z1`], 'seule la dotation du bien à l\'à-nouveau est écrite');
  assert.deepEqual(j.fin_annee.ecartees.filter((x) => x.famille === 'dotations').map((x) => [x.source, x.montant, x.raison]), [[`dotation-${AN}-Z2`, 50, 'immobilisation absente du journal : facture lue, paiement à prouver : achat non écrit']]);
  assert.deepEqual(cs.cases['254'].ecart_tableau, { montant: 50, raison: 'achats de l\'exercice à prouver : dotations au tableau, absentes du journal' }); assert.equal(cs.cases['254'].total, 100);
  assert.equal(j.sources.fin_sha.length, 64); assert.ok(v.fin.immobilisations.achatsEcrits.get('fait:z2'), 'second passage : immobilisations lues sur le journal');
});

test('lot PP4 : le jeu « paypal-banque » actif arrive au journal, sa clé est dans les sources ; un nouveau jeu fait recalculer', async () => {
  const b = await base(), vus = [], modules = { journalLmnp: (e) => { vus.push(e.paypalBanque); return journalLmnp(e); } }; await lancer(b, { modules }); assert.equal(vus.at(-1), null); assert.equal((await lancer(b)).deja, true);
  const cle = await jeu(b.faits, 'paypal-banque', AN, { version_code: 'x', mouvements: [], a_prouver: [] }), r = await lancer(b, { modules }); assert.deepEqual([r.ok, r.deja], [true, false]);
  assert.equal(vus.at(-1).cle, cle); assert.ok((await lu(b))[0].sources.plateformes.includes(cle)); assert.equal((await lancer(b)).deja, true);
});

// Lot ouverture-lmnp-1 (étape 66b, 24/12/2026) : à partir de la première année réglée, à-nouveaux = ouverture rangée en base, sans retouche.
// Cas : docs/lancements/LOT-ouverture-lmnp-1.json. Clés et montants inventés.
const { empreinteOuverture, ARRETS_LECTURE } = await import('../compta/preuves/ouverture-lue.js');
const { arretOuverture } = await import('../api/_compta_journal_lmnp.js');
const LO = (compte, debit, credit) => ({ compte, date: `${AN}-01-01`, tiers: null, debit, credit });
/** clé d'ouverture valide (empreinte refaite) ; o change l'ouverture avant l'empreinte */
function cleOuv(lignes, o = {}) {
  const t = lignes.reduce((s, l) => s + l.debit, 0);
  const v = { an: AN, exercice_clos: AN - 1, sources: { bilan: 'zorglub' }, ouverture: { version: 'ouverture-suivante-1', exercice_clos: AN - 1, date: `${AN}-01-01`, statut: 'egal-depose', raisons: [], dits: [], lignes, compteurs: { lignes: lignes.length }, total_debit: t, total_credit: lignes.reduce((s, l) => s + l.credit, 0), ...o } };
  return { ...v, calcul: empreinteOuverture(v) };
}
const EGALE = [LO('213000', 9000, 0), LO('101000', 0, 9000)];
const avecCle = async (cle, o = {}) => { const b = await base(o); if (cle !== null) await b.depot.etatEcrire(`base-ouverture:${AN}`, cle); return b; };
const ouvertureDe = (j) => j.journal.ecritures.filter((e) => e.source === `ouverture-${AN}`);
const DEPUIS = { premiereAnnee: AN };

test('ouverture-lmnp-1 cas 1 : écriture AN = lignes de la clé, « a-prouver » avec la raison de la clé ; source et empreinte dites ; FEC égal', async () => {
  const cle = cleOuv(EGALE), b = await avecCle(cle), r = await lancer(b, DEPUIS), [j] = await lu(b);
  assert.equal(r.ok, true);
  const an = ouvertureDe(j); assert.equal(an.length, 1, 'une seule écriture AN');
  assert.deepEqual(an[0].lignes.map((l) => [l.compte, l.aux, l.debit, l.credit, l.statut]).sort(), [['101000', null, 0, 9000, 'a-prouver'], ['213000', null, 9000, 0, 'a-prouver']]);
  for (const l of an[0].lignes) assert.equal(l.raison, `repris du bilan déposé de ${AN - 1}`);
  assert.equal(j.sources.ouverture, `base-ouverture:${AN}`); assert.equal(j.sources.ouverture_calcul, cle.calcul); assert.equal(j.sources.fec_precedent_ouverture, 'egal');
});

test('ouverture-lmnp-1 : clé différente du FEC de N-1 = la clé seule, jamais une ligne du FEC ; FEC absent = clé seule', async () => {
  const cle = cleOuv([LO('213000', 8000, 0), LO('218400', 500, 0), LO('101000', 0, 8500)]);
  for (const [o, etat] of [[{}, 'different'], [{ prec: null }, 'absent']]) {
    const b = await avecCle(cle, o), r = await lancer(b, DEPUIS), [j] = await lu(b);
    assert.equal(r.ok, true, etat);
    assert.deepEqual(ouvertureDe(j)[0].lignes.map((l) => [l.compte, l.debit, l.credit]).sort(), [['101000', 0, 8500], ['213000', 8000, 0], ['218400', 500, 0]], etat);
    assert.equal(j.sources.fec_precedent_ouverture, etat);
  }
});

test('ouverture-lmnp-1 : avant la première année réglée, la clé n\'est pas lue : journal identique au FEC de N-1', async () => {
  const sans = await base(), avec = await avecCle(cleOuv([LO('213000', 1, 0), LO('101000', 0, 1)]));
  await lancer(sans); await lancer(avec); const [a] = await lu(sans), [c] = await lu(avec);
  assert.deepEqual(c.journal.ecritures, a.journal.ecritures); assert.deepEqual(c.journal.balance, a.journal.balance); assert.deepEqual(c.raisons, a.raisons);
  assert.equal(c.sources.ouverture, undefined); assert.deepEqual(ouvertureDe(c)[0].lignes.map((l) => l.statut), ['prouve', 'prouve']);
});

test('ouverture-lmnp-1 : clé absente, retouchée, d\'une autre année, déséquilibrée, en écart = arrêt rangé, jamais le FEC', async () => {
  const bonne = cleOuv(EGALE);
  const cas = [[null, 'ouverture-absente'], [{ ...bonne, calcul: 'f'.repeat(64) }, 'ouverture-retouchee'], [cleOuv(EGALE, { exercice_clos: AN - 2 }), 'ouverture-autre-annee'],
    [cleOuv([LO('213000', 9000, 0), LO('101000', 0, 8000)]), 'ouverture-desequilibree'], [cleOuv(EGALE, { statut: 'ecart' }), 'ouverture-ecart']];
  for (const [cle, code] of cas) {
    const b = await avecCle(cle), r = await lancer(b, DEPUIS), [j, c, cs] = await lu(b);
    assert.equal(r.ok, false, code); assert.equal(r.code, code); assert.equal(j.erreur, code); assert.equal(c.erreur, code); assert.equal(cs.erreur, code); assert.equal(j.journal, undefined);
    assert.ok(ARRETS.includes(code), code);
  }
});

test('ouverture-lmnp-1 : base muette sur la clé = lecture ratée, rien d\'écrit ; clé changée avant l\'écriture = entrées changées', async () => {
  const b = await avecCle(cleOuv(EGALE)), lire = b.depot.etatLire.bind(b.depot);
  b.depot.etatLire = async (k) => { if (k === `base-ouverture:${AN}`) throw new Error('muette'); return lire(k); };
  assert.equal((await lancer(b, DEPUIS)).code, 'lecture-ratee'); b.depot.etatLire = lire;
  assert.deepEqual(await lu(b), [null, null, null]);
  const r = await lancer(b, { ...DEPUIS, porte: async () => { await b.depot.etatEcrire(`base-ouverture:${AN}`, cleOuv([LO('213000', 7000, 0), LO('101000', 0, 7000)])); } });
  assert.equal(r.code, 'entrees-changees'); assert.deepEqual(await lu(b), [null, null, null]);
});

test('ouverture-lmnp-1 cas 8 : 129 de la clé gardé tel quel, aucune affectation déduite ; 408 sans FEC égal = aucune extourne, cause dite', async () => {
  const cle = cleOuv([LO('213000', 9000, 0), LO('129000', 400, 0), LO('101000', 0, 9000), LO('408100', 0, 400)]);
  const b = await avecCle(cle), r = await lancer(b, DEPUIS), [j] = await lu(b);
  assert.equal(r.ok, true);
  assert.deepEqual(ouvertureDe(j)[0].lignes.map((l) => l.compte).sort(), ['101000', '129000', '213000', '408100']);
  assert.ok(!j.journal.ecritures.some((e) => String(e.source).startsWith('affectation|')), 'aucune affectation');
  assert.ok(codes(j).includes('affectation-a-prouver'));
  assert.deepEqual(j.journal.listes.extournes_ouverture.causes.map((x) => [x.compte, x.cause]), [['408100', 'fec-precedent-absent']]);
  assert.equal(j.sources.fec_precedent_ouverture, 'different');
});

test('ouverture-lmnp-1 : chaque erreur de lireOuverture qui arrête le journal a son code d\'arrêt dans la liste fermée', () => {
  for (const e of ARRETS_LECTURE.filter((x) => !['annee-illisible', 'societe-inconnue', 'lecture-ratee'].includes(x))) assert.ok(ARRETS.includes(arretOuverture(e)), e);
  assert.equal(arretOuverture('reglage-illisible'), 'ouverture-reglage-illisible'); assert.equal(arretOuverture('ouverture-absente'), 'ouverture-absente');
});

test('ouverture-lmnp-1 cas 4 : 408 de la clé, FEC de N-1 égal à la clé = extourne écrite ; FEC illisible = aucune extourne, aucun arrêt', async () => {
  const prec = [...PREC, F('OD', '2', `${AN - 1}-12-31`, '614000', 60), F('OD', '2', `${AN - 1}-12-31`, '408100', -60)];
  const cle = cleOuv([LO('213000', 9000, 0), LO('129000', 60, 0), LO('101000', 0, 9000), LO('408100', 0, 60)]);
  const b = await avecCle(cle, { prec }), r = await lancer(b, DEPUIS), [j] = await lu(b);
  assert.equal(r.ok, true); assert.equal(j.sources.fec_precedent_ouverture, 'egal');
  const ext = j.journal.ecritures.filter((e) => String(e.source).startsWith('extourne-ouverture-'));
  assert.equal(ext.length, 1, 'une extourne'); assert.deepEqual(ext[0].lignes.map((l) => [l.compte, l.debit, l.credit]).sort(), [['408100', 60, 0], ['614000', 0, 60]]);
  assert.deepEqual(j.journal.listes.extournes_ouverture.causes, []);
  const b2 = await avecCle(cle, { prec, nPrec: prec.length + 1 }), r2 = await lancer(b2, DEPUIS), [j2] = await lu(b2);
  assert.equal(r2.ok, true); assert.equal(j2.sources.fec_precedent_ouverture, 'absent');
  assert.ok(!j2.journal.ecritures.some((e) => String(e.source).startsWith('extourne-ouverture-')));
  assert.deepEqual(j2.journal.listes.extournes_ouverture.causes.map((x) => [x.compte, x.cause]), [['408100', 'fec-precedent-absent']]);
  assert.deepEqual(ouvertureDe(j2)[0].lignes.map((l) => l.compte).sort(), ['101000', '129000', '213000', '408100']);
});

// Lot ouverture-lmnp-2 (24/12/2026) : la ligne de résultat marquée dans la clé est le résultat de N-1 de l'affectation (lot A77t).
test('ouverture-lmnp-2 : 129 marqué dans la clé = affectation du 1er janvier (débit 108, crédit 129), à prouver ; marque sur un autre compte ou deux 12 = rien', async () => {
  const M = (l) => ({ ...l, resultat_exercice: true });
  const b = await avecCle(cleOuv([LO('213000', 9000, 0), M(LO('129000', 400, 0)), LO('101000', 0, 9400)])), r = await lancer(b, DEPUIS), [j] = await lu(b);
  assert.equal(r.ok, true);
  const aff = j.journal.ecritures.filter((e) => String(e.source).startsWith('affectation|'));
  assert.equal(aff.length, 1); assert.deepEqual(aff[0].lignes.map((l) => [l.compte, l.debit, l.credit, l.statut]).sort(), [['108000', 400, 0, 'a-prouver'], ['129000', 0, 400, 'a-prouver']]);
  assert.ok(!codes(j).includes('affectation-a-prouver'));
  for (const [nom, ls] of [['marque sur un 213', [M(LO('213000', 9000, 0)), LO('129000', 400, 0), LO('101000', 0, 9400)]], ['deux 12', [LO('213000', 9000, 0), M(LO('129000', 400, 0)), LO('129000', 100, 0), LO('101000', 0, 9500)]]]) {
    const b2 = await avecCle(cleOuv(ls)), [j2] = (await lancer(b2, DEPUIS), await lu(b2));
    assert.ok(!j2.journal.ecritures.some((e) => String(e.source).startsWith('affectation|')), nom); assert.ok(codes(j2).includes('affectation-a-prouver'), nom);
  }
});

// ── lot valider-fraicheur-1 : trace du contrôle complet (docs/lancements/LOT-valider-fraicheur-1.json) ───────────────────────────
const DEBUT = '2032-02-05T05:40:00.000Z', FIN = '2032-02-05T05:41:00.000Z', CLE_T = `base-journal-controle:${AN}`;
const FACTURES = { reponse: { ok: true, etats: {}, doublons: 0 }, valeur: { le: MAJ, sources: { liens: MAJ, banques: [null, MAJ, null] }, suite: true, version: 'x', an: AN, lignes: [], etats: {}, sans_nature: [], autres_natures: {} } };
/** passage complet : la première heure demandée est celle du début */
const complet = (b, o = {}) => { let n = 0; return lancer(b, { factures: async () => FACTURES, maintenant: () => (n++ ? FIN : DEBUT), ...o }); };
const trace = (b) => b.depot.etatLire(CLE_T);

test('VFR-1 : passage complet : trace du calcul rangé, à l\'heure du début ; refait identique : trace nouvelle, les trois clés intactes ; annulée avant tout calcul', async () => {
  const b = await base(), r = await complet(b), [j] = await lu(b);
  assert.deepEqual([r.ok, r.deja, r.verifie], [true, false, true]); assert.deepEqual(await trace(b), { an: AN, calcul: j.calcul, le: DEBUT });
  const ecrits = [], ecrire = b.depot.etatEcrire.bind(b.depot); b.depot.etatEcrire = async (k, v) => { ecrits.push([k, v.calcul]); return ecrire(k, v); };
  const s = await complet(b); assert.deepEqual([s.deja, s.verifie], [true, true]); assert.deepEqual(ecrits, [[CLE_T, null], [CLE_T, j.calcul]]);
  assert.doesNotMatch(JSON.stringify(s), new RegExp(j.calcul), 'réponse du robot : jamais l\'empreinte');
});

test('VFR-2 : trace d\'hier puis passage raté, coupé ou en erreur : plus de bonne trace', async () => {
  for (const [nom, o] of Object.entries({ 'lecture ratée': { banque: async () => { throw new Error('x'); } }, 'moteur faux': { modules: { journalLmnp: () => ({ erreur: 'x' }) } } })) {
    const b = await base(); assert.equal((await complet(b)).verifie, true); const r = await complet(b, o);
    assert.deepEqual([r.ok, r.verifie, (await trace(b)).calcul], [false, false, null], nom);
  }
  const b = await base(); await complet(b); let vu; await complet(b, { banque: async () => { vu = (await trace(b)).calcul; throw new Error('coupé'); } }); assert.equal(vu, null, 'annulée avant de lire la banque : un passage tué en route ne laisse pas l\'ancienne');
  const c = await base(); await complet(c); let n = 0; const r = await complet(c, { banque: async () => { if (!n++) await c.depot.etatEcrire(`base-banque:${AN}`, { maj: FIN, lignes: [] }); return { ok: true, lignes: [...BANQUE, L('BB', S1, 2, '2031-07-01', -10)] }; } });
  assert.deepEqual([r.code, r.verifie, (await trace(c)).calcul], ['entrees-changees', false, null]);
  const d = await base({ nFec: 9 }), f = await complet(d); assert.deepEqual([f.code, f.verifie, (await trace(d)).calcul], ['fec-en-erreur', false, null]); const g = await complet(d); assert.deepEqual([g.deja, g.verifie], [true, false], 'même erreur refaite');
});

test('VFR-3 : factures non demandées : rien d\'écrit de plus ; en échec, trop lentes, refusées par le journal, ou nuits de l\'année suivante non lues : aucune bonne trace', async () => {
  const b = await base(), r = await lancer(b); assert.equal('verifie' in r, false); assert.equal(await trace(b), null);
  const V = FACTURES.valeur, cas = { echec: async () => { throw new Error('x'); }, lentes: async () => ({ reponse: { ok: false, code: 'trop-long' }, valeur: null }), 'autres liens': async () => ({ ...FACTURES, valeur: { ...V, sources: { ...V.sources, liens: FIN } } }), 'sans la suite': async () => ({ ...FACTURES, valeur: { ...V, suite: false } }) };
  for (const [nom, factures] of Object.entries(cas)) { const c = await base(), s = await complet(c, { factures }); assert.deepEqual([s.ok, s.verifie, (await trace(c)).calcul], [true, false, null], nom); }
  const d = await base(), jeuActif = d.faits.jeuActif.bind(d.faits); const s = await complet(d, { faits: { ...d.faits, jeuActif: async (m, a) => { if (m === 'nuits' && a === AN + 1) throw new Error('x'); return jeuActif(m, a); } } });
  assert.deepEqual([s.ok, s.verifie], [true, false]);
});

test('VFR-4 : base fermée à l\'écriture ou trace non écrite : le journal garde son résultat, « verifie » faux et dit au journal du robot ; l\'ancienne trace ne vaut que pour l\'ancien calcul', async () => {
  const b = await base(); await complet(b); const avant = await trace(b);
  const r = await complet(b, { porte: async () => { throw new Error('fermée'); } }); assert.deepEqual([r.ok, r.deja, r.verifie], [true, true, false]); assert.deepEqual(await trace(b), avant);
  const c = await base(), ecrire = c.depot.etatEcrire.bind(c.depot); c.depot.etatEcrire = async (k, v) => { if (k === CLE_T) throw new Error('x'); return ecrire(k, v); };
  const s = await complet(c); assert.deepEqual([s.ok, s.deja, s.verifie], [true, false, false]); assert.equal(await trace(c), null);
  assert.ok(messageJournalLmnp({ ...s, factures: undefined }).textes.includes('journal LMNP : contrôle complet non gardé')); assert.equal(messageJournalLmnp({ ...s, factures: undefined }).ecart, false); assert.doesNotMatch(messageJournalLmnp({ ...s, verifie: true, factures: undefined }).textes.join(), /contrôle complet/);
});

test('VFR-5 : liasse refaite sans que le calcul change : clé des cases réécrite, puis trace', async () => {
  const b = await base({ liasse: true }), M2 = '2032-01-03T00:00:00.000Z', maintenant = () => MAJ; await complet(b, { maintenant }); // veille de clôture pas encore lue : ses liens changeraient le calcul
  for (const k of ['base-liasse', 'base-liens', 'base-verdicts']) await b.depot.etatEcrire(`${k}:${AN}`, { ...(await b.depot.etatLire(`${k}:${AN}`)), maj: M2 });
  const r = await complet(b, { maintenant, factures: async () => ({ ...FACTURES, valeur: { ...FACTURES.valeur, sources: { ...FACTURES.valeur.sources, liens: M2 } } }) }), [j, , c] = await lu(b);
  assert.deepEqual([r.deja, r.verifie, c.liasse_maj, (await trace(b)).calcul], [true, true, M2, j.calcul]);
});

// ── lot valider-ecran-3 : essais manquants de valider-fraicheur-1 ──────────────────────────────────────────────────────────────
test('VE3-T1 : annulation ratée au début, passage en erreur : retentée à la fin ; réussie, l\'ancienne trace ne vaut plus', async () => {
  const b = await base(); await complet(b); let n = 0; const ecrire = b.depot.etatEcrire.bind(b.depot);
  b.depot.etatEcrire = async (k, v) => { if (k === CLE_T && !n++) throw new Error('x'); return ecrire(k, v); };
  const r = await complet(b, { banque: async () => { assert.notEqual((await trace(b)).calcul, null, 'première annulation bien ratée'); throw new Error('x'); } });
  assert.deepEqual([r.ok, r.verifie, n, (await trace(b)).calcul], [false, false, 2, null]);
});

test('VE3-T2 : écriture du journal ratée : pas de bonne trace, l\'ancien journal reste', async () => {
  const b = await base(); await complet(b); const [avant] = await lu(b), autre = { banque: async () => ({ ok: true, lignes: [...BANQUE, L('BB', S1, 2, '2031-07-01', -10)] }) };
  for (const m of ['etatEcrire', 'etatEcrirePlusieurs']) if (b.depot[m]) { const f = b.depot[m].bind(b.depot); b.depot[m] = async (...a) => { if (a[0] === CLE_T) return f(...a); throw new Error('x'); }; }
  const r = await complet(b, autre); assert.deepEqual([r.ok, r.verifie, (await trace(b)).calcul], [false, false, null]); assert.deepEqual((await lu(b))[0], avant);
});

test('VE3-T3 : fiche de validation illisible : passage refusé avant tout calcul, rien d\'écrit, trace d\'avant laissée (la page refuse l\'année)', async () => {
  const { cleValidation } = await import('../compta/preuves/journal-fige.js'), st = stockageMemoire(), b = await base(); await complet(b); const avant = await trace(b); await st.inserer([[cleValidation('LMNP', AN), { version: 'x' }]]);
  const r = await complet(b, { faits: { ...b.faits, lire: creerFaits(st).lire }, banque: async () => { throw new Error('jamais lue'); } });
  assert.deepEqual([r.ok, r.code, r.fige, 'verifie' in r], [false, 'journal-valide-illisible', true, false]); assert.deepEqual(await trace(b), avant);
});
