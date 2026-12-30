// Lot A77g1 (action 77, morceau g1, 24/12/2026) : extourne au 1er janvier des charges à payer (408) de l'exercice précédent.
// Un test au moins par cas et par panne de docs/lancements/LOT-A77g1.json. Chiffres, comptes de banque et libellés inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { CLES, VERSIONS, VERSION_BRANCHEMENT, rangerJournalLmnp } from '../api/_compta_journal_lmnp.js';
import { creerFaits, stockageMemoire, cleFait, cleDoc, cleJeu, cleFin } from '../api/_faits.js';
import { depotMemoire } from '../api/_pieces.js';
import { VERSION_JEU_CLASSEMENT, empreinteConfig } from '../compta/faits/classement.js';
import { VERSION_VERDICTS } from '../compta/preuves/verdicts.js';
import { empreinteVerdicts } from '../compta/faits/classement-verdicts.js';
import { VERSION_LIASSE } from '../compta/preuves/liasse.js';
import { signatureFinLmnp } from '../compta/preuves/fin-lmnp.js';
import { VERSION_JOURNAL_LMNP } from '../compta/preuves/journal-lmnp.js';
import { CAUSES_EXTOURNE, PREFIXE_EXTOURNE, RAISON_EXTOURNE, REGLEMENT, VERSION_EXTOURNES_OUVERTURE, extournesOuverture } from '../compta/preuves/extournes-ouverture.js';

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

// ---------- aides du lot ----------
const LIASSE = req('../config/liasse_is.json'), JO = LIASSE.journauxOuverture, REG = req('../config/fin-lmnp.json').regularisation;
const N = 2031, FIN = '2030-12-31', SHA = 'd'.repeat(64);
const FA = (journal, num, date, compte, montant, aux) => { const f = F(journal, num, date, compte, montant); if (aux !== undefined) f.champs.aux_num = aux; return f; };
const cle = (pos) => cleFait({ type: 'fec', sha: SHA, position: pos, version: 'fec-1' });
const avecCles = (ls, debut = 10) => ls.map((l, i) => [cle(debut + i), l]);
const OUV = (compte, credit, aux = null) => ({ compte, aux, auxLib: null, debit: credit < 0 ? -credit : 0, credit: credit > 0 ? credit : 0, statut: 'prouve' });
const X = (ls, ouv, o = {}) => extournesOuverture({ an: N, faits: avecCles(ls), ouvertures: ouv, journauxOuverture: JO, ...o });
const FNP = (num, compte, m, aux) => [FA('OD', num, FIN, compte, m, aux), FA('OD', num, FIN, '408100', -m, aux)];
const cause = (r, compte = '408100', aux = null) => r.comptes.find((c) => c.compte === compte && c.aux === aux).cause;
// à-nouveaux du FEC N-1 (journal d'ouverture) + clôture du 31/12 : la base de lancer() les relit et les extourne
const PREC_FNP = (compte = '614000', m = 60) => [...PREC, ...FNP('2', compte, m)];
const journal = async (b) => (await lu(b))[0];
const lignesDe = (j, re) => j.journal.ecritures.flatMap((e) => e.lignes.map((y) => ({ ...y, source: e.source, journal: e.journal, date: e.date }))).filter((y) => re.test(String(y.raison || '')));
const BLOCAGE = 'dette ou créance des à-nouveaux pas encore soldée', CHARGE_EXTOURNEE = 'charge de l\'an dernier extournée, à prouver : ce paiement peut la solder';

test('versions : journal-lmnp-19, base-39, module dans les versions ; config 408 = crédit, extourne, OD', () => {
  assert.equal(VERSION_JOURNAL_LMNP, 'journal-lmnp-37'); /* lot dates-pieces-cb-tva-1 : 36 → 37 */ /* fusion virements-2026-1 : 24 → 25 ; fusion causes-rangees-2 : 25 → 26 ; lot dette-reglee-2 : 26 → 27 */ /* lot hors-suivis-a-prouver-1 : 22 → 23 ; lot achats-decembre-carte-1 : 23 → 24 */ /* lot SJ-4 : 13 → 14 ; lot PP4 : 14 → 15 ; lot A77b1 : 15 → 16 ; lot A77ls : 16 → 17 ; lot A77vi : 17 → 18 ; lot lmnp-attente-en-face-1 : 18 → 19 */ assert.equal(VERSION_BRANCHEMENT, 'journal-lmnp-base-54'); /* fusion attente-papiers-1 et papiers-lus-1 : 51 → 52 ; lot A77-b11 : 27 → 28 ; lot ouverture-lmnp-1 : 28 → 29 ; lot A77n3 : 29 → 30 ; lot ouverture-lmnp-2 : 30 → 31 ; lot tva-plateformes-1 : 31 → 32 ; lot A26j-11 : 32 → 33 ; lot A77b1 : 33 → 34 ; lot A77ls : 34 → 35 ; lot A77lc : 35 → 36 ; lot A77vg : 36 → 37 ; lot ouverture-source-2 : 37 → 38 ; lot lmnp-attente-en-face-1 : 38 → 39 */ assert.equal(VERSION_EXTOURNES_OUVERTURE, 'extournes-ouverture-1');
  assert.ok(VERSIONS.includes(VERSION_EXTOURNES_OUVERTURE));
  assert.deepEqual(REG.comptes['408'].prefixes, ['408']); assert.equal(REG.comptes['408'].sens, 'credit'); assert.equal(REG.comptes['408'].extourne, true); assert.equal(REG.journal_od, 'OD');
  assert.ok(Array.isArray(JO) && JO.length > 0 && !JO.includes('OD'));
});

test('cas réel : une charge à payer au 31/12 (honoraires / 408100) = une extourne au 1/1, OD, inversée, à prouver, règlement non vérifié', () => {
  const r = X([...FNP('83', '622600', 1234)], [OUV('408100', 1234)]);
  assert.equal(r.od.length, 1); const e = r.od[0];
  assert.equal(e.journal, 'OD'); assert.equal(e.date, `${N}-01-01`); assert.equal(e.source, `${PREFIXE_EXTOURNE}${N - 1}-OD-83`); assert.equal(e.lib, 'Extourne : ZORGLUB');
  assert.deepEqual(e.lignes.map((y) => [y.compte, y.debit, y.credit]), [['622600', 0, 1234], ['408100', 1234, 0]]);
  for (const y of e.lignes) { assert.equal(y.statut, 'a-prouver'); assert.equal(y.raison, RAISON_EXTOURNE); }
  assert.deepEqual(r.comptes, [{ compte: '408100', aux: null, ouverture: 1234, extourne: 1234, cause: null, reglement: REGLEMENT }]);
  assert.equal(REGLEMENT, 'règlement non vérifié');
});

test('piège : extourne du 1/1 de N-1 et paires du journal d\'ouverture jamais extournées ; journaux d\'ouverture absents = aucune extourne', () => {
  const vieux = [FA('OD', '81', '2030-01-01', '408100', 500), FA('OD', '81', '2030-01-01', '622600', -500), FA(JO[0], '1', FIN, '622600', 300), FA(JO[0], '1', FIN, '408100', -300)];
  const r = X([...vieux, ...FNP('83', '622600', 70)], [OUV('408100', 70)]);
  assert.equal(r.od.length, 1); assert.equal(r.od[0].source, `${PREFIXE_EXTOURNE}${N - 1}-OD-83`);
  for (const journauxOuverture of [[], null, undefined]) { const s = X(FNP('83', '622600', 70), [OUV('408100', 70)], { journauxOuverture }); assert.equal(s.od.length, 0); assert.equal(cause(s), 'journaux-ouverture-absents'); }
});

test('piège : somme des clôtures différente du solde d\'ouverture = aucune extourne, « extourne-incomplete » (jamais partielle)', () => {
  for (const ouv of [80, 50]) { const r = X(FNP('83', '622600', 70), [OUV('408100', ouv)]); assert.equal(r.od.length, 0); assert.equal(cause(r), 'extourne-incomplete'); assert.equal(r.comptes[0].extourne, 0); assert.equal(r.comptes[0].reglement, null); }
  const r = X([...FNP('83', '622600', 70), ...FNP('84', '614000', 30)], [OUV('408100', 70)]); assert.equal(r.od.length, 0); assert.equal(cause(r), 'extourne-incomplete');
});

test('piège : une ligne du 31/12 qui DÉBITE le 408 (même si le solde tombe juste sur les crédits) = aucune extourne', () => {
  const debit = [FA('OD', '90', FIN, '408100', 20), FA('OD', '90', FIN, '622600', -20)];
  const r = X([...FNP('83', '622600', 70), ...debit], [OUV('408100', 70)]); assert.equal(r.od.length, 0); assert.equal(cause(r), 'extourne-incomplete');
  const s = X([FA('OD', '83', FIN, '622600', 70), FA('OD', '83', FIN, '408100', -90), FA('OD', '83', FIN, '408100', 20)], [OUV('408100', 70)]); assert.equal(s.od.length, 0); assert.equal(cause(s), 'extourne-incomplete');
});

test('piège : 401, 1648, 1688, 418, 486 d\'ouverture jamais extournés (hors lot) ; un 408 nul n\'est pas listé', () => {
  const ls = [FA('OD', '5', FIN, '622600', 10), FA('OD', '5', FIN, '401000', -10), FA('OD', '6', FIN, '661100', 20), FA('OD', '6', FIN, '168800', -20), FA('OD', '7', FIN, '418000', 30), FA('OD', '7', FIN, '706000', -30)];
  const r = X(ls, [OUV('401000', 10), OUV('168800', 20), OUV('164800', 5), OUV('418000', -30), OUV('486000', -7), OUV('408100', 0)]);
  assert.deepEqual(r, { version: VERSION_EXTOURNES_OUVERTURE, od: [], comptes: [] });
});

test('piège : plusieurs charges de classe 6 au débit = toutes inversées, dans l\'ordre de position du FEC (nombre, pas texte)', () => {
  const ls = [FA('OD', '83', FIN, '622600', 40), FA('OD', '83', FIN, '606300', 25), FA('OD', '83', FIN, '408100', -65)];
  // positions 9, 10, 100 : un tri de texte mettrait « o100 » avant « o9 »
  const faits = [[cle(100), ls[2]], [cle(9), ls[0]], [cle(10), ls[1]]];
  const r = extournesOuverture({ an: N, faits, ouvertures: [OUV('408100', 65)], journauxOuverture: JO });
  assert.deepEqual(r.od[0].lignes.map((y) => [y.compte, y.debit, y.credit]), [['622600', 0, 40], ['606300', 0, 25], ['408100', 65, 0]]);
  assert.equal(r.od[0].lignes.reduce((s, y) => s + y.debit - y.credit, 0), 0);
});

test('piège : contrepartie hors classe 6 (immobilisation, TVA, 401, 16x) = aucune extourne, « extourne-contrepartie-non-prevue »', () => {
  for (const autre of ['218400', '445660', '401000', '164100']) {
    const r = X([FA('OD', '83', FIN, '622600', 50), FA('OD', '83', FIN, autre, 20), FA('OD', '83', FIN, '408100', -70)], [OUV('408100', 70)]);
    assert.equal(r.od.length, 0, autre); assert.equal(cause(r), 'extourne-contrepartie-non-prevue', autre);
  }
});

test('piège : une écriture crédite deux 408 dont un seul tombe juste = toute l\'écriture refusée, les deux restent ouverts', () => {
  const ls = [FA('OD', '83', FIN, '622600', 100), FA('OD', '83', FIN, '408100', -60), FA('OD', '83', FIN, '408200', -40)];
  const r = X(ls, [OUV('408100', 60), OUV('408200', 45)]);
  assert.equal(r.od.length, 0); assert.equal(cause(r, '408100'), 'extourne-incomplete'); assert.equal(cause(r, '408200'), 'extourne-incomplete');
});

test('piège : deux auxiliaires (inventés) = contrôle par compte ET auxiliaire ; l\'auxiliaire est gardé sur l\'extourne', () => {
  const ls = [...FNP('83', '622600', 60, 'TIERSA'), ...FNP('84', '622600', 40, 'TIERSB')];
  const r = X(ls, [OUV('408100', 60, 'TIERSA'), OUV('408100', 45, 'TIERSB')]);
  assert.equal(r.od.length, 1); assert.equal(r.od[0].source, `${PREFIXE_EXTOURNE}${N - 1}-OD-83`); assert.ok(r.od[0].lignes.every((y) => y.aux === 'TIERSA'));
  assert.equal(cause(r, '408100', 'TIERSA'), null); assert.equal(cause(r, '408100', 'TIERSB'), 'extourne-incomplete');
});

test('piège : FEC N-1 illisible, sans position, sans numéro, déséquilibré ; FEC absent', () => {
  const bon = FNP('83', '622600', 70), o = [OUV('408100', 70)];
  for (const mauvais of [null, 'x', { ...bon[0], compte_fec: 'ABC' }, { ...bon[0], champs: { ...bon[0].champs, debit: 1.5 } }, { ...bon[0], date: '31/12/2030' }]) {
    const r = X([mauvais, bon[1]], o); assert.equal(r.od.length, 0); assert.equal(cause(r), 'extourne-illisible', JSON.stringify(mauvais));
  }
  const sansPos = extournesOuverture({ an: N, faits: [['fait:fec:x:sans-position', bon[0]], [cle(2), bon[1]]], ouvertures: o, journauxOuverture: JO }); assert.equal(cause(sansPos), 'extourne-illisible');
  const sansNum = bon.map((f) => ({ ...f, champs: { ...f.champs, ecriture_num: '' } })); const s = X(sansNum, o); assert.equal(s.od.length, 0); assert.equal(cause(s), 'extourne-illisible');
  const deseq = X([FA('OD', '83', FIN, '622600', 60), FA('OD', '83', FIN, '408100', -70)], o); assert.equal(deseq.od.length, 0); assert.equal(cause(deseq), 'extourne-illisible');
  for (const faits of [null, [], undefined]) { const r = extournesOuverture({ an: N, faits, ouvertures: o, journauxOuverture: JO }); assert.equal(r.od.length, 0); assert.equal(cause(r), 'fec-precedent-absent'); }
  assert.throws(() => extournesOuverture({ an: '2031', faits: [], ouvertures: [], journauxOuverture: JO }), /exercice illisible/);
  assert.deepEqual(CAUSES_EXTOURNE, ['extourne-illisible', 'extourne-incomplete', 'extourne-contrepartie-non-prevue', 'fec-precedent-absent', 'journaux-ouverture-absents']);
});

test('année sans 408 d\'ouverture : aucune écriture, aucune cause', () => {
  assert.deepEqual(X(FNP('83', '622600', 70), [OUV('401000', 70)]), { version: VERSION_EXTOURNES_OUVERTURE, od: [], comptes: [] });
  assert.deepEqual(X([], null), { version: VERSION_EXTOURNES_OUVERTURE, od: [], comptes: [] });
});

// ---------- branchement : journal de l'appli ----------
test('cas réel branché : le 408 est soldé par l\'extourne, sort des dettes ouvertes ; listes.extournes_ouverture', async () => {
  const b = await base({ prec: PREC_FNP('622600') }), r = await lancer(b), j = await journal(b);
  assert.equal(r.ok, true); assert.ok(!codes(r).includes('dettes-ou-creances-ouvertes'));
  assert.deepEqual(j.journal.listes.dettes_ouvertes, []); assert.equal((j.journal.balance['408100'] || { solde: 0 }).solde, 0);
  const e = j.journal.ecritures.find((x) => String(x.source).startsWith(PREFIXE_EXTOURNE)); assert.ok(e); assert.equal(e.date, `${AN}-01-01`); assert.equal(e.journal, 'OD');
  assert.equal(e.journalLib, req('../config/journal-entites.json').journaux_communs.OD); // lot A77n : libellé du journal OD lu dans la liste fermée
  assert.deepEqual(j.journal.listes.extournes_ouverture, { ecrites: [{ source: e.source, comptes: ['408100'], reglement: REGLEMENT }], causes: [] });
  assert.equal(j.journal.controles.equilibre, true);
});

test('piège branché : clôture incomplète = dette gardée ouverte, raison gardée, cause listée', async () => {
  const prec = [...PREC, ...FNP('2', '622600', 60), FA('OD', '3', FIN, '408100', -5), FA('OD', '3', FIN, '218400', 5)];
  const b = await base({ prec }), r = await lancer(b), j = await journal(b);
  assert.ok(codes(r).includes('dettes-ou-creances-ouvertes')); assert.deepEqual(j.journal.listes.dettes_ouvertes, ['408100']);
  assert.equal(j.journal.ecritures.filter((x) => String(x.source).startsWith(PREFIXE_EXTOURNE)).length, 0);
  assert.equal(j.journal.listes.extournes_ouverture.causes.length, 1); assert.equal(j.journal.listes.extournes_ouverture.causes[0].compte, '408100'); assert.ok(CAUSES_EXTOURNE.includes(j.journal.listes.extournes_ouverture.causes[0].cause));
});

test('piège branché : 401 ouvert = dette gardée (hors lot) ; FEC N-1 absent = comportement d\'avant', async () => {
  const b = await base({ prec: [...PREC, F('OD', '2', FIN, '614000', 60), F('OD', '2', FIN, '401000', -60)] }), r = await lancer(b);
  assert.ok(codes(r).includes('dettes-ou-creances-ouvertes')); assert.deepEqual((await journal(b)).journal.listes.dettes_ouvertes, ['401000']);
  const c = await base({ prec: null }), s = await lancer(c); assert.ok(codes(s).includes('a-nouveaux-non-fournis')); assert.deepEqual((await journal(c)).journal.listes.extournes_ouverture.ecrites, []);
});

test('piège branché : charge extournée = la ligne de banque sur ce compte reste à prouver ; un autre compte perd le blocage', async () => {
  // ligne de banque classée sur 614000 (règle « charge ») : FNP de N-1 sur 614000, puis sur 622600
  const meme = await base({ prec: PREC_FNP('614000'), verdicts: [] }); await lancer(meme); const j1 = await journal(meme);
  const touchees = lignesDe(j1, new RegExp(CHARGE_EXTOURNEE.replace(/[()]/g, '.'))); assert.ok(touchees.length >= 1); assert.ok(touchees.every((y) => y.compte === '614000'));
  assert.equal(lignesDe(j1, new RegExp(BLOCAGE)).length, 0);
  const autre = await base({ prec: PREC_FNP('622600'), verdicts: [] }); await lancer(autre); const j2 = await journal(autre);
  assert.equal(lignesDe(j2, new RegExp(CHARGE_EXTOURNEE.replace(/[()]/g, '.'))).length, 0); assert.equal(lignesDe(j2, new RegExp(BLOCAGE)).length, 0);
  const avant = await base({ prec: [...PREC, F('OD', '2', FIN, '614000', 60), F('OD', '2', FIN, '401000', -60)], verdicts: [] }); await lancer(avant);
  assert.ok(lignesDe(await journal(avant), new RegExp(BLOCAGE)).length >= 1);
});

test('piège branché : extourne reçue d\'un autre module (fin d\'année, plateformes) avec le préfixe réservé = refusée, jamais écrite', async () => {
  const faux = { journal: 'OD', date: `${AN}-01-01`, source: `${PREFIXE_EXTOURNE}pirate`, lib: 'x', lignes: [{ compte: '408100', debit: 60, credit: 0 }, { compte: '622600', debit: 0, credit: 60 }] };
  for (const [nom, modules, o] of [['plateformes', { ecrituresPlateformes: () => ({ od: [faux], familles: [] }) }, {}], ['fin d\'année', { ecrituresFinAnnee: () => ({ od: [faux], familles: [] }) }, { liasse: true }], ['double', { ecrituresPlateformes: () => ({ od: [faux, faux], familles: [] }) }, {}]]) {
    const b = await base({ prec: [...PREC, F('OD', '2', FIN, '622600', 60), F('OD', '2', FIN, '401000', -60)], ...o }); await lancer(b, { modules }); const j = await journal(b);
    assert.ok(j.journal.listes.refusees.some((x) => x.source === faux.source), nom); assert.equal(j.journal.ecritures.filter((x) => x.source === faux.source).length, 0, nom);
    assert.deepEqual(j.journal.listes.dettes_ouvertes, ['401000'], nom);
  }
});

test('piège branché : extourne du module mal datée, déséquilibrée, en double, hors OD, sur un compte réservé, ou qui ne solde pas au centime = refusée', async () => {
  const bonne = (x) => extournesOuverture(x).od[0];
  const variantes = [['mal datée', (e) => [{ ...e, date: `${AN}-01-02` }]], ['déséquilibrée', (e) => [{ ...e, lignes: [{ ...e.lignes[0], credit: 59 }, e.lignes[1]] }]], ['en double', (e) => [e, e]],
    ['hors OD', (e) => [{ ...e, journal: 'HA' }]], ['compte réservé', (e) => [{ ...e, lignes: [...e.lignes, { compte: '471000', debit: 0, credit: 0 }] }]], ['pas au centime', (e) => [{ ...e, lignes: [{ ...e.lignes[0], credit: 50 }, { ...e.lignes[1], debit: 50 }] }]], ['null', () => [null]]];
  const temoin = await base({ prec: PREC_FNP('622600') }); await lancer(temoin, { modules: { extournesOuverture: (x) => ({ version: 'x', od: [bonne(x)], comptes: [] }) } });
  assert.deepEqual((await journal(temoin)).journal.listes.dettes_ouvertes, []); // témoin : l'extourne saine passe par le même chemin
  for (const [nom, f] of variantes) {
    const b = await base({ prec: PREC_FNP('622600') }); await lancer(b, { modules: { extournesOuverture: (x) => ({ version: 'x', od: f(bonne(x)), comptes: [] }) } }); const j = await journal(b);
    assert.equal(j.journal.ecritures.filter((x) => String(x.source).startsWith(PREFIXE_EXTOURNE)).length, 0, nom); assert.deepEqual(j.journal.listes.dettes_ouvertes, ['408100'], nom);
  }
});

test('piège branché : à-nouveaux refusés (compte réservé) = aucune extourne gardée, dette non soldée', async () => {
  const b = await base({ prec: [...PREC_FNP('622600'), F('OD', '4', FIN, '471000', 9), F('OD', '4', FIN, '101000', -9)] }); await lancer(b); const j = await journal(b);
  assert.equal(j.journal.ecritures.filter((x) => String(x.source).startsWith(PREFIXE_EXTOURNE)).length, 0);
  assert.ok(j.journal.listes.refusees.some((x) => String(x.source).startsWith(PREFIXE_EXTOURNE) && /à-nouveaux non écrits/.test(x.raison)));
});

test('deux passages : même source, même empreinte ; deuxième passage « deja »', async () => {
  const b = await base({ prec: PREC_FNP('622600') }); const r1 = await lancer(b), j1 = await journal(b), r2 = await lancer(b), j2 = await journal(b);
  assert.equal(r1.deja, false); assert.equal(r2.deja, true); assert.equal(j1.journal.empreinte, j2.journal.empreinte);
  assert.ok(j1.sources && j1.sources.extournes_sha); assert.equal(j1.sources.extournes_sha, j2.sources.extournes_sha);
});

test('comparaison au FEC N : l\'extourne de l\'appli s\'apparie à celle du cabinet (aucun double compte)', async () => {
  // FEC N du cabinet : ses à-nouveaux (dont le 408 au crédit) et sa propre extourne au 1/1 (408 au débit, 622 au crédit)
  const an = [F('AN', '1', `${AN}-01-01`, '213000', 9000), F('AN', '1', `${AN}-01-01`, '101000', -9000), F('AN', '1', `${AN}-01-01`, '129000', 60), F('AN', '1', `${AN}-01-01`, '408100', -60)];
  const cab = [...FEC, ...an, F('OD', '1', `${AN}-01-01`, '408100', 60), F('OD', '1', `${AN}-01-01`, '622600', -60)];
  const b = await base({ prec: PREC_FNP('622600'), fec: cab }); await lancer(b); const c = (await lu(b))[1];
  for (const compte of ['408100', '622600']) { const x = c.comparaison.comptes.find((y) => y.compte === compte); assert.ok(x, compte); assert.equal(x.ecart.solde, 0, compte); }
});

test('pannes : module qui lève ou répond illisible, FEC N-1 illisible = aucune extourne, dette gardée ouverte', async () => {
  for (const extournesOuverture of [() => { throw new Error('saturé'); }, () => null, () => ({ od: 'x' }), () => ({ od: [], comptes: null })]) {
    const b = await base({ prec: PREC_FNP('622600') }), r = await lancer(b, { modules: { extournesOuverture } }); assert.equal(r.ok, true);
    const j = await journal(b); assert.deepEqual(j.journal.listes.dettes_ouvertes, ['408100']); assert.deepEqual(j.journal.listes.extournes_ouverture.ecrites, []); assert.deepEqual(j.journal.listes.extournes_ouverture.causes.map((c) => c.cause), ['extourne-illisible']);
  }
  const c = await base({ prec: PREC_FNP('622600'), nPrec: 99 }), s = await lancer(c); assert.ok(codes(s).includes('fec-precedent-illisible')); assert.deepEqual((await journal(c)).journal.listes.extournes_ouverture.ecrites, []);
});

test('piège branché (relecture 1, GRAVE) : à-nouveaux refusés par la garde du moteur (déséquilibrés) = aucune extourne, dette 408 gardée ouverte', async () => {
  const b = await base({ prec: [...PREC_FNP('622600'), F('OD', '9', FIN, '213000', 100)] }), r = await lancer(b), j = await journal(b);
  assert.ok(j.journal.listes.refusees.some((x) => x.source === `ouverture-${AN}`)); // témoin : la garde du moteur refuse bien les à-nouveaux
  assert.equal(j.journal.ecritures.filter((x) => String(x.source).startsWith(PREFIXE_EXTOURNE)).length, 0);
  assert.ok(j.journal.listes.refusees.some((x) => String(x.source).startsWith(PREFIXE_EXTOURNE) && /à-nouveaux non écrits/.test(x.raison)));
  assert.deepEqual(j.journal.listes.dettes_ouvertes, ['408100']); assert.ok(codes(r).includes('dettes-ou-creances-ouvertes'));
  assert.equal(j.journal.balance['408100'], undefined);
});

test('empreinte : la liste des journaux d\'ouverture entre dans config_sha (fiche, cas 2)', async () => {
  const b = await base({ prec: PREC_FNP('622600') }); await lancer(b); const s1 = (await journal(b)).sources.config_sha;
  await lancer(b, { journauxOuverture: [...JO, 'ZZ'] }); const s2 = (await journal(b)).sources.config_sha;
  assert.match(s1, /^[0-9a-f]{64}$/); assert.notEqual(s1, s2);
});
