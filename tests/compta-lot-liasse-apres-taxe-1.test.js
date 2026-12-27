// Lot liasse-apres-taxe-1 (27/12/2026) : la fin d'année LMNP dépend de l'empreinte des seules pièces « paiements-abritel » qu'elle lit
// dans le jeu « taxe-tva », plus de la clé du jeu entier (partie C). La garde « liasse-perimee » (partie B) est retirée du lot :
// liasse périmée = comportement d'origine (journal rangé sans fin d'année, raison « liasse-perimee »). Base en mémoire, banque, documents et biens INVENTÉS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { CLES, rangerJournalLmnp } from '../api/_compta_journal_lmnp.js';
import { creerFaits, stockageMemoire, cleFait, cleDoc, cleJeu, cleFin } from '../api/_faits.js';
import { depotMemoire } from '../api/_pieces.js';
import { VERSION_JEU_CLASSEMENT, empreinteConfig } from '../compta/faits/classement.js';
import { VERSION_VERDICTS } from '../compta/preuves/verdicts.js';
import { empreinteVerdicts } from '../compta/faits/classement-verdicts.js';
import { VERSION_LIASSE } from '../compta/preuves/liasse.js';
import { signatureFinLmnp, empreinteRapportsAbritel } from '../compta/preuves/fin-lmnp.js';

const req = createRequire(import.meta.url), JOURNAL = req('../config/journal-entites.json').lmnp, SORTE = req('../config/taxe-tva.json').taxeSejour.plateformes.abritel.paiements;
const AN = 2031, MAJ = '2031-12-31T01:00:00.000Z', S1 = 'a'.repeat(64), S2 = 'b'.repeat(64), S3 = 'c'.repeat(64); // inventé
const CFG = { ...JOURNAL, comptes: { BA: '512910', BB: '512920' }, journaux: { BA: { code: 'BA', lib: 'Banque A' }, BB: { code: 'BB', lib: 'Banque B' } }, intermediaires: {} }; // inventé
const CFGC = { regles: [{ id: 'perso', sens: 'debit', categorie: { type: 'perso' } }, { id: 'charge', sens: 'debit', categorie: { type: 'lmnp', compte: '614000' } }], prets: [], quotesParts: { partage: { num: 1, den: 3, source: 'x' } } }; // inventé
const L = (compte, releve, rang, date, montant) => ({ compte, releve, rang, date, montant, libelle: `ZORGLUB ${rang}` });
const BANQUE = [L('BA', S1, 1, '2031-02-03', -5000), L('BA', S1, 2, '2031-03-04', -700), L('BB', S1, 1, '2031-06-01', -250)]; // inventé
const C = (l, regle) => { const k = CFGC.regles.find((r) => r.id === regle).categorie; return { id: `${l.compte}|${l.releve}|${l.rang}#0`, compte: l.compte, date: l.date, date_achat: null, montant: l.montant, regle, type: k.type, pcg: k.compte ?? null, bien: null, statut: 'classee', raison: null, journal_ok: true }; };
const R = (sha, du, au, ancien, nouveau) => ({ doc: `doc:${sha}:releves-faits-v9`, du, au, ancien, nouveau });
const COMPTES = () => [{ compte: 'ba-courant', banque: 'BA', solde_ouverture: 10000, solde_31_12: 4300, releves: [R(S1, '2031-01-01', '2031-12-31', 10000, 4300)] }, // inventé
  { compte: 'bb-courant', banque: 'BB', solde_ouverture: 250, solde_31_12: 0, releves: [R(S1, '2031-01-01', '2031-12-31', 250, 0)] }]; // inventé
const F = (journal, num, date, compte, montant) => ({ journal_fec: journal, date, compte_fec: compte, reference: null, libelle_imprime: 'ZORGLUB', montant: Math.abs(montant), sens_fec: montant > 0 ? 'D' : 'C', champs: { ecriture_num: num, piece_date: null, debit: Math.max(montant, 0), credit: Math.max(-montant, 0) } });
const FEC = [F('HA', '1', '2031-03-04', '614000', 700), F('HA', '1', '2031-03-04', '108000', -700)], PREC = [F('OD', '1', '2030-12-31', '213000', 9000), F('OD', '1', '2030-12-31', '101000', -9000)]; // inventé
const ACQ = { an: AN, controle: [], raisons: [], gerants_sans_jeu: [], acquisitions: [{ source: 'fec' }] };
/** pièces rangées dans le jeu « taxe-tva » (sans leurs faits) ; documents inventés */
const P = (doc, bien = 'b-sud', o = {}) => ({ sorte: SORTE, bien, doc, version: 'pa-v1', illisible: null, ...o });
const PIECES = () => [P('dp1'), P('dp2', 'b-nord'), { sorte: 'taxe-abritel', bien: 'b-sud', doc: 'dt1', version: 'tx-v1', illisible: null }];
const TAXE = (pieces = PIECES(), autre = 'k1') => ({ entrees: { pieces, classement: { jeu: `jeu:classement:${autre}` } }, config: {} });

let heure = 0;
/** jeu rangé puis rendu actif ; chaque jeu refait a sa propre heure (le plus récent est l'actif) */
async function jeu(faits, mot, an, valeur) { const cle = cleJeu(mot, an, valeur); heure += 1; await faits.ajouter([[cle, valeur], [cleFin(mot, an, new Date(Date.UTC(2026, 0, 2, 1, 0, heure))), { jeu: cle, version_code: 'x' }]]); return cle; } // inventé
async function fec(faits, an, lignes, sha) {
  const doc = cleDoc(sha, 'fec-1');
  await faits.ajouter([[doc, { nom: 'fec.txt', sources: ['x'], modifie: null, pages: null, origine: 'tableur', version_code: 'fec-1', texte_sha: sha }], ...lignes.map((v, i) => [cleFait({ type: 'fec', sha, position: 10 + i, version: 'fec-1' }), { ...v, texte_sha: sha }])]);
  return jeu(faits, 'fec', an, { regle: 'r', version_code: 'fec-1', doc, fichier: { id: 'x', modifie: null }, lignes: lignes.length, totaux: {}, docs_sans_fait: 0 });
}
/** base en mémoire : banque, classement, relevés, FEC, jeu « taxe-tva » (o.taxe, null = absent) et liasse rangée avec la signature du moment */
async function base(o = {}) {
  const depot = depotMemoire([]), faits = creerFaits(stockageMemoire()); depot.faits = faits;
  await depot.etatEcrire(`base-banque:${AN}`, { maj: MAJ, lignes: [] }); await depot.etatEcrire(`base-liens:${AN}`, { maj: MAJ, liens: [] });
  await depot.etatEcrire(`base-verdicts:${AN}`, { maj: MAJ, banque_maj: MAJ, version: VERSION_VERDICTS, verdicts: [] });
  await jeu(faits, 'classement', AN, { version_code: VERSION_JEU_CLASSEMENT, config_sha: empreinteConfig(CFGC), verdicts_sha: empreinteVerdicts([]), lignes: [C(BANQUE[0], 'perso'), C(BANQUE[1], 'charge'), C(BANQUE[2], 'perso')] });
  await jeu(faits, 'releves', AN, { complet: true, comptes: COMPTES() });
  await fec(faits, AN - 1, PREC, 'd'.repeat(64)); const cleFec = await fec(faits, AN, FEC, 'e'.repeat(64));
  if (o.taxe !== null) await jeu(faits, 'taxe-tva', AN, o.taxe || TAXE());
  if (o.liasse !== false) await depot.etatEcrire(`base-liasse:${AN}`, { an: AN, version: VERSION_LIASSE, maj: MAJ, banque_maj: MAJ, fec_jeu: cleFec, cases: [], juge: null, juge_sha: null, prec_sha: null, accuse_sha: null, prets_sig: null, f2031_jeu: null,
    interets_courus: { an: AN, statut: 'prouve', complet: true, od: [], total_lu: 0, prets: [], manquants: [], causes: [] }, fin_lmnp: { sources_sha: await signatureFinLmnp({ fx: faits, an: AN, precA: null }), acquisitions: ACQ, ouverture: { statut: 'lu-cabinet', compteurs: { ecarts: 0 } } } });
  return { depot, faits };
}
const lancer = (b) => rangerJournalLmnp(AN, { premiereAnnee: 9999, depot: b.depot, faits: b.faits, banque: async () => ({ ok: true, lignes: BANQUE }), porte: async () => {}, maintenant: () => MAJ, cfgClassement: CFGC, cfg: CFG });
const lu = async (b) => Promise.all(CLES(AN).map((c) => b.depot.etatLire(c)));
const codes = (r) => (r.raisons || []).map((x) => x.code);
const SANS = 'ecritures-de-fin-d-annee-non-fournies';
const sig = (b) => signatureFinLmnp({ fx: b.faits, an: AN, precA: null });
const liasseSha = async (b) => (await b.depot.etatLire(`base-liasse:${AN}`)).fin_lmnp.sources_sha;

test('cas 1 (27/12) : jeu « taxe-tva » refait (clé t2) avec les mêmes pièces « paiements-abritel » : signature égale, journal rangé avec la fin d’année en un passage', async () => {
  const b = await base(), avant = await liasseSha(b);
  await jeu(b.faits, 'taxe-tva', AN, TAXE(PIECES(), 'k2')); // classement refait par basebanque, donc jeu « taxe-tva » de clé nouvelle
  assert.notEqual((await b.faits.jeuActif('taxe-tva', AN)).cle, cleJeu('taxe-tva', AN, TAXE()));
  assert.equal(await sig(b), avant);
  const r = await lancer(b), [j] = await lu(b);
  assert.equal(r.ok, true); assert.ok(!codes(r).includes('liasse-perimee') && !codes(r).includes(SANS), JSON.stringify(codes(r))); assert.ok(Array.isArray(j.fin_annee.familles));
});

test('cas 2 (piège) : rapport Abritel ajouté, document, bien, version du lecteur ou illisible changés : signature différente, liasse périmée : journal rangé sans fin d’année, raison « liasse-perimee » (comportement d’origine)', async () => {
  const changes = [(/** @type {any[]} */ p) => p.push(P('dp3')), (p) => { p[0] = P('dp9'); }, (p) => { p[0] = P('dp1', 'b-autre'); }, (p) => { p[0] = P('dp1', 'b-sud', { version: 'pa-v2' }); }, (p) => { p[0] = P('dp1', 'b-sud', { illisible: 'colonnes absentes' }); }];
  for (const f of changes) {
    const b = await base(), avant = await liasseSha(b);
    const ps = PIECES(); f(ps); await jeu(b.faits, 'taxe-tva', AN, TAXE(ps, 'k2'));
    assert.notEqual(await sig(b), avant);
    const r = await lancer(b), [j] = await lu(b);
    assert.equal(r.ok, true); assert.ok(codes(r).includes('liasse-perimee') && codes(r).includes(SANS), JSON.stringify(codes(r))); assert.ok(j && j.journal); assert.equal(j.fin_annee, null);
  }
});

test('cas 3 et 9 : taxe « deja », deux passages sans rien de nouveau : liasse à jour, journal rangé puis « déjà rangé »', async () => {
  const b = await base(), r = await lancer(b); assert.equal(r.ok, true); assert.ok(!codes(r).includes('liasse-perimee') && !codes(r).includes(SANS));
  const s = await lancer(b); assert.equal(s.ok, true); assert.equal(s.deja, true);
});

test('cas 5 et 14 : liasse en erreur gardée d’un passage d’avant (autre banque) : comportement d’origine, journal rangé sans fin d’année, raison « liasse-perimee »', async () => {
  const b = await base(); await b.depot.etatEcrire(`base-liasse:${AN}`, { ...(await b.depot.etatLire(`base-liasse:${AN}`)), banque_maj: 'autre' });
  const r = await lancer(b); assert.equal(r.ok, true); assert.ok(codes(r).includes('liasse-perimee') && codes(r).includes(SANS), JSON.stringify(codes(r)));
});

test('cas 13 : fin_lmnp rangé avec l’ancienne clé « taxe_tva_jeu » : signature différente (liasse refaite au premier basebanque du lot)', async () => {
  const b = await base(); const l = await b.depot.etatLire(`base-liasse:${AN}`);
  assert.equal(await sig(b), l.fin_lmnp.sources_sha);
  const code = readFileSync(new URL('../compta/preuves/fin-lmnp.js', import.meta.url), 'utf8').split('\n').filter((x) => !/^\s*(\/\/|\*|\/\*\*)/.test(x)).join('\n');
  assert.ok(!code.includes('taxe_tva_jeu'));
});

test('cas 6 : liasse absente : inchangé, journal rangé sans fin d’année, raison « liasse-absente »', async () => {
  const b = await base({ liasse: false }), r = await lancer(b);
  assert.equal(r.ok, true); assert.ok(codes(r).includes('liasse-absente') && codes(r).includes(SANS));
});

test('cas 7 : passage depuis la base : pièces reprises telles quelles (clés relues dans un autre ordre) = même empreinte', () => {
  const t1 = { cle: 'jeu:taxe-tva:2031:t1', valeur: TAXE() };
  const reprise = JSON.parse(JSON.stringify(t1.valeur.entrees.pieces.map((p) => Object.fromEntries(Object.entries(p).reverse()))));
  const t2 = { cle: 'jeu:taxe-tva:2031:t2', valeur: { ...TAXE(reprise, 'k2'), entrees: { ...TAXE(reprise, 'k2').entrees, liste_reprise: true } } };
  assert.equal(empreinteRapportsAbritel(t2), empreinteRapportsAbritel(t1));
});

test('cas 8 : jeu absent = null, aucune pièce = empreinte de la liste vide, pièces illisibles = « illisible » : stables et distinctes', () => {
  const vide = { cle: 'x', valeur: TAXE([]) }, autres = { cle: 'y', valeur: TAXE([PIECES()[2]]) };
  const ill = [{ cle: 'z', valeur: { entrees: { pieces: 'x' } } }, { cle: 'z', valeur: null }, { cle: 'z', valeur: { entrees: null } }];
  assert.equal(empreinteRapportsAbritel(null), null);
  assert.equal(empreinteRapportsAbritel(vide), empreinteRapportsAbritel(autres)); assert.match(String(empreinteRapportsAbritel(vide)), /^[0-9a-f]{64}$/);
  for (const t of ill) assert.equal(empreinteRapportsAbritel(t), 'illisible');
  assert.equal(new Set([empreinteRapportsAbritel(null), empreinteRapportsAbritel(vide), empreinteRapportsAbritel(ill[0]), empreinteRapportsAbritel({ cle: 'w', valeur: TAXE() })]).size, 4);
});

test('cas 8 : jeu « taxe-tva » absent : même signature au calcul et à la lecture, liasse à jour', async () => {
  const b = await base({ taxe: null }); assert.equal(await sig(b), await liasseSha(b));
  const r = await lancer(b); assert.equal(r.ok, true); assert.ok(!codes(r).includes('liasse-perimee'));
});

test('cas 10 : ordre des pièces « paiements-abritel » changé : empreinte différente (aucun tri ajouté) ; seule la sorte « paiements-abritel » compte', () => {
  const [a, b2, t] = PIECES();
  assert.notEqual(empreinteRapportsAbritel({ cle: 'x', valeur: TAXE([a, b2, t]) }), empreinteRapportsAbritel({ cle: 'x', valeur: TAXE([b2, a, t]) }));
  assert.equal(empreinteRapportsAbritel({ cle: 'x', valeur: TAXE([a, b2, t]) }), empreinteRapportsAbritel({ cle: 'y', valeur: TAXE([t, a, b2], 'k9') }));
});

test('cas 12 : écran de la liasse : signature égale après un jeu refait sans nouveau rapport ; différente avec un rapport nouveau', async () => {
  const b = await base(), avant = await liasseSha(b);
  await jeu(b.faits, 'taxe-tva', AN, TAXE(PIECES(), 'k3')); assert.equal(await sig(b), avant);
  await jeu(b.faits, 'taxe-tva', AN, TAXE([...PIECES(), P('dp4')], 'k4')); assert.notEqual(await sig(b), avant);
});

test('panne (service saturé) : base muette pendant la signature = null (liasse périmée)', async () => {
  const fx = { jeuActif: async () => { throw new Error('base muette'); }, faitsDuDoc: async () => [] };
  assert.equal(await signatureFinLmnp({ fx, an: AN, precA: null }), null);
});
