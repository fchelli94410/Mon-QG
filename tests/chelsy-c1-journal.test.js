// Lot C1 (21/12/2026, plan /mnt/project-files/refaire-zero/chelsy/plan-c1.md v3 relu « pro ») : FEC d'une entité rangé en faits
// (jeu « fec-<entité> », CompteLib et CompAux gardés, version fec-entite), sans toucher le jeu « fec » LMNP.
// Données inventées : aucune donnée réelle dans le dépôt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { faitsDuFec, jeuDuFec, VERSION_FEC, VERSION_FEC_ENTITE } from '../compta/faits/fec.js';
import { rangerFec, choisirFecEntite } from '../api/_compta_faits_fec.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';

const TETE = 'JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise';
const l = (/** @type {string[]} */ ...c) => c.join('\t');
const FEC = [TETE,
  l('AC', 'Achats', '1', '20290310', '622600', 'Honoraires', '', '', 'P1', '20290310', 'Honoraires', '100,00', '', '', '', '20290310', '', ''),
  l('AC', 'Achats', '1', '20290310', '401000', 'Fournisseurs', 'F001', 'Cabinet test', 'P1', '20290310', 'Honoraires', '', '100,00', '', '', '20290310', '', '')].join('\n') + '\n';
const F = { id: 'IDX', nom: '000000000FEC20291231.txt', modifie: '2030-02-01T10:00:00Z' };

test('C1-FEC-1 : FEC d\'une entité = CompteLib et CompAux gardés ; FEC LMNP inchangé', () => {
  assert.notEqual(VERSION_FEC_ENTITE, VERSION_FEC);
  const e = faitsDuFec({ octets: Buffer.from(FEC), ...F }, { version: VERSION_FEC_ENTITE });
  assert.equal(e.faits[1][1].champs.aux_num, 'F001');
  assert.equal(e.faits[1][1].champs.aux_lib, 'Cabinet test');
  assert.equal(e.faits[0][1].champs.compte_lib, 'Honoraires');
  assert.ok(e.faits[0][0].endsWith(`:${VERSION_FEC_ENTITE}`));
  const m = faitsDuFec({ octets: Buffer.from(FEC), ...F });
  assert.deepEqual(Object.keys(m.faits[1][1].champs), ['ecriture_num', 'piece_date', 'debit', 'credit']);
  const { jeu, fin } = jeuDuFec(2029, e.doc, e.faits, F, new Date('2030-02-02T00:00:00Z'), { mot: 'fec-chelsy', version: VERSION_FEC_ENTITE });
  assert.match(jeu[0], /^jeu:fec-chelsy:2029:/);
  assert.match(fin[0], /^fin:fec-chelsy:2029:/);
  assert.equal(jeu[1].totaux['401000'].lib, 'Fournisseurs');
});

test('C1-FEC-2 : rangerFec d\'une entité range le jeu « fec-<entité> », 2e passage = rien lu', async () => {
  const faits = creerFaits(stockageMemoire());
  let lus = 0;
  const d = { faits, entite: 'CHELSY', siren: '000000000', choisir: async () => F, telecharger: async () => { lus++; return Buffer.from(FEC); }, maintenant: new Date('2026-02-02T00:00:00Z') };
  const r1 = await rangerFec('jeton', 2029, d);
  assert.equal(r1.ok, true); assert.equal(r1.lignes, 2);
  assert.ok(await faits.jeuActif('fec-chelsy', 2029));
  assert.equal(await faits.jeuActif('fec', 2029), null);
  const r2 = await rangerFec('jeton', 2029, d);
  assert.equal(r2.deja, true); assert.equal(lus, 1);
  await assert.rejects(() => rangerFec('jeton', 2029, { ...d, entite: 'x y' }), /entité illisible/);
});

test('C1-FEC-3 : choix du FEC d\'une entité = sous-dossier d\'archive le plus récent, fichier de l\'exercice (aucun SIREN en config)', async () => {
  const dossiers = async () => ['2028-01 - Archive comptable FEC (cabinet) - x', '2030-02 - Archive comptable FEC (cabinet) - x', 'Autre'];
  /** @type {string[]} */ const vus = [];
  const lister = async (/** @type {string} */ _a, /** @type {string} */ ch) => { vus.push(ch); return [{ nom: '123456789FEC20281231.txt', id: 'a' }, { nom: '123456789FEC20291231.txt', id: 'b' }, { nom: 'plaquette.pdf', id: 'c' }]; };
  const f = await choisirFecEntite('jeton', 2029, 'CHELSY', { dossiers, lister });
  assert.equal(f && f.id, 'b');
  assert.ok(vus[0].endsWith('/2030-02 - Archive comptable FEC (cabinet) - x'));
  assert.equal(await choisirFecEntite('jeton', 2027, 'CHELSY', { dossiers, lister }), null);
  await assert.rejects(() => choisirFecEntite('jeton', 2029, 'INCONNUE', { dossiers, lister }), /sans source de FEC/);
});

// ---- journal d'une entité (compta/faits/journal-entite.js) et ops du serveur (données inventées) ----
import { journalEntite, RAISON_AC_NON_RELIEE } from '../compta/faits/journal-entite.js';
import { journalDe } from '../compta/faits/journal.js';
import { rangerPiecesEntite } from '../api/_compta_faits_entite.js';
import { rangerJournalEntite } from '../api/_compta_journal_entite.js';
import { cleJeu, cleFin } from '../api/_faits.js';

// lot chelsy-arretes : ces essais (relevés inventés sans soldes imprimés ni lignes) jugent le reste du journal ; les arrêtés de Chelsy sont jugés dans tests/chelsy-arretes.test.js
const CFG = { ...journalDe('CHELSY'), arretes: false };
const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face'];
const ligneCl = (id, compte, date, montant, libelle, regle, statut = 'a-prouver') => [id, compte, date, montant, libelle, regle, null, null, statut, statut === 'reliee' ? null : 'r', null];
const CL = { colonnes: COL, compteurs: { lignes: 5 }, lignes: [
  ligneCl('a1', 'chelsy-ca-courant', '2029-02-10', -10000, '10.02 Virement Web X | Lyr Msel', 'chelsy-loyer-bureau'),
  ligneCl('a2', 'chelsy-ca-courant', '2029-03-01', -50000, '01.03 Virement Web Chelsy Invest', 'chelsy-interne', 'reliee'),
  ligneCl('a3', 'chelsy-ca-excedent', '2029-03-01', 50000, '01.03 Virement De Chelsy Invest', 'chelsy-interne', 'reliee'),
  ligneCl('a4', 'chelsy-ca-courant', '2029-04-05', -1200, '05.04 Virement Web Capex Facture', 'chelsy-fournisseurs'),
  ligneCl('a5', 'chelsy-ca-excedent', '2029-05-01', 300, '01.05 Intérêts Du Trimestre 1', 'chelsy-interets')] };
const fecL = (compte, date, debit, credit, aux = null, lib = 'x') => ({ compte_fec: compte, date, libelle_imprime: lib, journal_fec: 'AN', champs: { debit, credit, aux_num: aux, aux_lib: null } });
const FEC1 = [fecL('512000', '2028-01-01', 100000, 0), fecL('512100', '2028-01-01', 20000, 0), fecL('503000', '2028-01-01', 30000, 0), fecL('518000', '2028-12-31', 500, 0),
  fecL('401', '2028-11-08', 0, 1200, 'FCAPEX'), fecL('408100', '2028-12-31', 0, 800, null, 'FNP CAPEX BILAN'), fecL('101300', '2028-01-01', 0, 148100), fecL('622600', '2028-12-31', 800, 0), fecL('768000', '2028-12-31', 0, 1200)].map((x) => x);
const RL = { comptes: [{ compte: 'chelsy-ca-courant', releves: [{ au: '2029-12-31', nouveau: 100000 - 10000 - 50000 - 1200 }] }, { compte: 'chelsy-ca-excedent', releves: [{ au: '2029-11-30', nouveau: 70300 }] }, { compte: 'chelsy-ca-dat', releves: [{ au: '2029-12-31', nouveau: 30000 }] }] };
const SUIV = [{ id: 's1', compte: 'chelsy-ca-courant', date: '2030-01-12', montant: -40000, libelle: '12.01 Chèque 1' }, { id: 's2', compte: 'chelsy-ca-excedent', date: '2030-02-05', montant: 9200, libelle: '01.02 Intérêts Du Trimestre 1' }];
const FICHES = [{ id: 'recu', type_doc: 'comptes|recudon', fournisseur: null, periode: '2029', date_piece: '2029-12-20', montant_centimes: 40000, source: 'contenu' },
  { id: 'fac', type_doc: 'fideliance', fournisseur: 'FIDELIANCE TEST', periode: '2029', date_piece: '2030-03-01', montant_centimes: 9000, source: 'contenu' }];
const DATJ = { courus: { montant: 700, du: '2029-11-24', au: '2029-12-31' } };

test('C1-J-1 : journal Chelsy sur données inventées : N/N, équilibre, soldes, OD lues, statuts', () => {
  const r = journalEntite({ an: 2029, cfg: CFG, classement: CL, fec: FEC1, releves: RL, suivants: SUIV, fiches: FICHES, dat: DATJ, gl: null });
  const j = r.journal;
  assert.deepEqual(j.controles.lignes_banque, { attendu: 5, recues: 5, ecritures: 5 });
  assert.equal(j.controles.equilibre, true);
  assert.ok(j.controles.soldes_banque.every((s) => s.egal), JSON.stringify(j.controles.soldes_banque));
  assert.equal(j.controles.ok, true);
  const src = (s) => j.ecritures.find((e) => String(e.source).startsWith(s));
  assert.deepEqual(src('extourne-').lignes.map((l) => [l.compte, l.debit, l.credit]), [['768000', 500, 0], ['518800', 0, 500]]);
  assert.equal(src('courus-dat').lignes[0].debit, 700);
  assert.equal(src('courus-n1-').lignes[0].debit, 6100); // 92 € payés pour nov.-janv. : 61/92 en 2029
  assert.deepEqual(src('don-').lignes.map((l) => [l.compte, l.aux || null, l.debit, l.credit]), [['623800', null, 40000, 0], ['401000', 'FDON', 0, 40000]]);
  assert.equal(src('fnp-').lignes[1].aux, 'FCAPEX');
  assert.equal(j.ecritures.find((e) => e.source === 'a4').lignes[1].aux, 'FCAPEX', 'auxiliaire tiré du libellé (alias)');
  assert.equal(j.balance['512200'].statut, 'a-prouver', 'DAT : classement selon convention non rangée');
  assert.equal(j.balance['401000'] && j.auxiliaires['401000'].FCAPEX.solde, 0, 'facture de N-1 réglée en banque');
  const q = r.statuts.filter((s) => s.quoi.startsWith('quote-part'));
  assert.ok(q.length === 3 && q.every((s) => s.statut === 'a-prouver'));
  assert.ok(r.statuts.some((s) => s.quoi.startsWith('408') && s.statut === 'a-prouver'), '408 d\'ouverture non soldé par une facture');
  assert.equal(r.comparaison.absent, true);
});

test('C1-J-1 bis : comptes et dates au 31/12, facture reçue après en 408 ; intérêts courus : au 31/12 en produit à recevoir, annulés le 1er janvier ; courus d\'une autre date ou intérêts d\'une autre année jamais repris', () => {
  const args = { an: 2029, cfg: CFG, classement: CL, fec: FEC1, releves: RL, suivants: SUIV, fiches: FICHES, dat: DATJ, gl: null };
  const vu = (r, s) => r.journal.ecritures.filter((e) => String(e.source).startsWith(s)).map((e) => [e.date, ...e.lignes.map((l) => [l.compte, l.debit, l.credit])]);
  const r = journalEntite(args);
  assert.deepEqual(vu(r, 'courus-dat'), [['2029-12-31', ['518800', 700, 0], ['768000', 0, 700]]]); // inventé
  assert.deepEqual(vu(r, 'courus-n1-'), [['2029-12-31', ['518800', 6100, 0], ['768000', 0, 6100]]]); // inventé
  assert.deepEqual(vu(r, 'extourne-'), [['2029-01-01', ['768000', 500, 0], ['518800', 0, 500]]]); // inventé
  assert.deepEqual(vu(r, 'fnp-'), [['2029-12-31', ['622600', 9000, 0], ['408100', 0, 9000]]]); // inventé
  const autre = journalEntite({ ...args, dat: { courus: { ...DATJ.courus, au: '2029-11-30' } } });
  assert.deepEqual(vu(autre, 'courus-dat'), []);
  assert.ok(autre.statuts.some((s) => s.quoi === 'intérêts courus du DAT' && s.statut === 'a-prouver'));
  // un trimestre payé pendant l'exercice, glissé dans les lignes suivantes : jamais pris pour celui d'après la clôture
  const avant = { ...SUIV[1], id: 's0', date: '2029-02-05', montant: 4600 }; // inventé
  assert.deepEqual(vu(journalEntite({ ...args, suivants: [avant, ...SUIV] }), 'courus-n1-'), vu(r, 'courus-n1-'));
});

test('C1-J-1 ter : don débité après la clôture : charge et dette à la date du reçu, aucune sortie de banque', () => {
  const r = journalEntite({ an: 2029, cfg: CFG, classement: CL, fec: FEC1, releves: RL, suivants: SUIV, fiches: FICHES, dat: DATJ, gl: null });
  const dons = r.journal.ecritures.filter((e) => String(e.source).startsWith('don-'));
  assert.deepEqual(dons.map((e) => [e.date, ...e.lignes.map((l) => [l.compte, l.debit, l.credit])]), [['2029-12-20', ['623800', 40000, 0], ['401000', 0, 40000]]]); // inventé
  // chèque débité dans l'exercice : la ligne de banque suffit, le don n'est pas compté deux fois
  const paye = { ...CL, compteurs: { lignes: 6 }, lignes: [...CL.lignes, ligneCl('a6', 'chelsy-ca-courant', '2029-12-28', -40000, '28.12 Chèque 1', null)] }; // inventé
  const p = journalEntite({ an: 2029, cfg: CFG, classement: paye, fec: FEC1, releves: RL, suivants: [], fiches: FICHES, dat: DATJ, gl: null });
  assert.deepEqual(p.journal.ecritures.filter((e) => String(e.source).startsWith('don-')), []);
});

test('C1-J-2 : comparaison au grand livre : égal, explique (OD prouvées citées, montant exact seulement), à prouver, sans cause', () => {
  // cause « explique » sur une OD prouvée (courus imprimés du DAT) ; aucune ligne de N+1 (pas d'OD déduite)
  const cfg = { ...CFG, causes: { ...CFG.causes, 518000: { cause: 'explique', od: 'courus-dat', article: 'règle de test' } } };
  const args = { an: 2029, cfg, classement: CL, fec: FEC1, releves: RL, suivants: [], fiches: [], dat: DATJ };
  const base = journalEntite({ ...args, gl: null }).journal;
  const t = Object.fromEntries(Object.entries(base.balance).map(([c, b]) => [({ 613200: '613000', 627800: '627500', 518800: '518000', 512200: '503000', 401000: '40' })[c] || c, { debit: b.debit, credit: b.credit, solde: b.solde }]));
  // le cabinet n'a pas couru les intérêts du DAT (518), et a une ligne de plus sur un compte prouvé (512100)
  t['518000'] = { debit: t['518000'].debit - 700, credit: t['518000'].credit, solde: t['518000'].solde - 700 };
  t['512100'] = { ...t['512100'], debit: t['512100'].debit + 1, solde: t['512100'].solde + 1 };
  const r = journalEntite({ ...args, gl: { totaux: t, a_prouver: [] } });
  const l = Object.fromEntries(r.comparaison.lignes.map((x) => [x.gl, x]));
  assert.equal(l['101300'].egal, true);
  assert.equal(l['518000'].cause, 'explique');
  assert.equal(l['512100'].cause, null, 'écart sur un compte prouvé = sans cause');
  // l'explication ne couvre pas un autre montant
  t['518000'] = { ...t['518000'], solde: t['518000'].solde + 1, debit: t['518000'].debit + 1 };
  assert.equal(journalEntite({ ...args, gl: { totaux: t, a_prouver: [] } }).comparaison.lignes.find((x) => x.gl === '518000').cause, null);
  // une OD citée « à prouver » (période déduite, plan M8) n'explique rien : cause « à prouver »
  const r3 = journalEntite({ ...args, cfg: CFG, suivants: SUIV, fiches: FICHES, gl: { totaux: t, a_prouver: [] } });
  const n1 = r3.journal.ecritures.find((e) => String(e.source).startsWith('courus-n1-'));
  assert.ok(n1.lignes.every((y) => y.statut === 'a-prouver'));
  assert.equal(r3.comparaison.lignes.find((x) => x.gl === '518000').cause, 'a-prouver');
  // 408 et don tirés des fiches remplies par IA : passés, mais « à prouver »
  assert.ok(r3.journal.ecritures.filter((e) => /^(fnp-|408-|don-)/.test(String(e.source))).every((e) => e.lignes.every((y) => y.statut === 'a-prouver')));
  assert.ok(r3.statuts.filter((x) => x.quoi === 'don' || x.quoi.startsWith('408')).every((x) => x.statut === 'a-prouver'));
  assert.equal(typeof r.comparaison.resultat_avant_is.appli, 'number');
});

test('C1-J-3 : ops du serveur : pièces en deux temps (lu une fois), journal rangé en jeu journal-chelsy', async () => {
  const faits = creerFaits(stockageMemoire());
  const GLT = ['Compte 101300                 CAPITAL', '      Total             0,00     1 481,00     -1 481,00'].join('\n'); // inventé
  const pdf = Buffer.from('%PDF gl');
  const sha = (await import('node:crypto')).createHash('sha256').update(pdf).digest('hex');
  const d = { faits, lister: async () => [{ nom: '2029 - Grand livre - X.pdf', id: 'G1' }], telecharger: async () => pdf, maintenant: new Date('2026-01-01T00:00:00Z') };
  const r1 = await rangerPiecesEntite('j', 2029, 'CHELSY', 'gl', {}, d);
  assert.equal(r1.aLire.length, 1);
  const r2 = await rangerPiecesEntite('j', 2029, 'CHELSY', 'gl', { pieces: [{ id: 'G1', empreinte: sha, texte: GLT }] }, d);
  assert.equal(r2.ok, true); assert.equal(r2.faits, 1);
  const r3 = await rangerPiecesEntite('j', 2029, 'CHELSY', 'gl', {}, d);
  assert.equal(r3.deja, true); assert.equal(r3.aLire, undefined);
  assert.equal((await rangerPiecesEntite('j', 2029, 'CHELSY', 'gl', { pieces: [{ id: 'AUTRE', empreinte: sha, texte: '' }] }, d)).ok, false);
  // journal : jeux posés à la main (classement, relevés) ; FEC absent = à-nouveaux « à prouver »
  const m = new Date('2026-01-01T00:00:00Z');
  const kc = cleJeu('classement-chelsy', 2029, CL), kr = cleJeu('releves-chelsy', 2029, RL);
  await faits.ajouter([[kc, CL], [cleFin('classement-chelsy', 2029, m), { jeu: kc }], [kr, RL], [cleFin('releves-chelsy', 2029, m), { jeu: kr }]]);
  const j = await rangerJournalEntite(2029, 'CHELSY', { premiereAnnee: 2040, faits, base: async () => [], maintenant: m });
  assert.equal(j.ok, true); assert.equal(j.lignesBanque, 5); assert.equal(j.lignesAttendues, 5);
  assert.ok(await faits.jeuActif('journal-chelsy', 2029));
  assert.equal(j.controlesOk, false, 'grand livre comparé : écarts sans cause (aucun à-nouveau) ou soldes faux');
  const j2 = await rangerJournalEntite(2029, 'CHELSY', { premiereAnnee: 2040, faits, base: async () => [], maintenant: m });
  assert.equal(j2.deja, true);
  assert.equal((await rangerJournalEntite(2029, 'INCONNUE', { faits, base: async () => [] })).ok, false);
});

test('37b-5 : 408 de clôture tiré d\'une facture lue par programme : « prouvé », ligne sans clôture exclue ; facture refusée = à prouver', () => {
  const FAC = { factures: [{ numero: '00000009', date: '2030-03-01', taux: '20,00', ht: 8000, ttc: 9600, lignes: [{ libelle: 'Bilan', ht: 7500, cloture: '2029-12-31' }, { libelle: 'Registre', ht: 500, cloture: null }] }], a_prouver: [] }; // inventé
  const r = journalEntite({ an: 2029, cfg: CFG, classement: CL, fec: FEC1, releves: RL, suivants: SUIV, fiches: FICHES, dat: DATJ, gl: null, fac: FAC });
  const s = r.statuts.find((x) => x.quoi === '408 FCAPEX|2029');
  assert.equal(s && s.statut, 'prouve');
  const fnp = r.journal.ecritures.find((e) => String(e.source).startsWith('fnp-') && e.lignes.some((y) => y.credit === 9000));
  assert.ok(fnp, 'FNP = part T.T.C. des lignes de l\'exercice (75 € × 1,2), registre exclu');
  assert.ok(fnp.lignes.every((y) => y.statut === 'prouve'));
  const r2 = journalEntite({ an: 2029, cfg: CFG, classement: CL, fec: FEC1, releves: RL, suivants: SUIV, fiches: FICHES, dat: DATJ, gl: null, fac: { ...FAC, a_prouver: ['c.pdf : illisible'] } });
  assert.ok(r2.statuts.some((x) => x.quoi === 'factures du fournisseur' && x.statut === 'a-prouver'));
});

test('37b-6 : facture de N pour N-1 avec une ligne sans clôture : 408 soldé par la part de N-1, reste en charge de N, 401 crédité du T.T.C. entier', () => {
  const FAC = { factures: [{ numero: '00000010', date: '2029-03-01', taux: '20,00', ht: 1000, ttc: 1200, lignes: [{ libelle: 'Bilan', ht: 700, cloture: '2028-12-31' }, { libelle: 'Registre', ht: 300, cloture: null }] }, // inventé
    { numero: '00000011', date: '2029-06-01', taux: '20,00', ht: 100, ttc: 120, lignes: [{ libelle: 'Forfait', ht: 100, cloture: null }] }], a_prouver: [] }; // inventé
  const r = journalEntite({ an: 2029, cfg: CFG, classement: CL, fec: FEC1, releves: RL, suivants: SUIV, fiches: FICHES, dat: DATJ, gl: null, fac: FAC });
  const od = r.journal.ecritures.filter((e) => /^(408-|fac-)/.test(String(e.source)));
  const credit401 = od.flatMap((e) => e.lignes).filter((y) => y.compte === '401000').reduce((t, y) => t + y.credit, 0);
  assert.equal(credit401, 1200 + 120, '401 crédité du T.T.C. imprimé de chaque facture de N');
  const s408 = od.find((e) => String(e.source).startsWith('408-'));
  assert.deepEqual(s408.lignes.map((y) => [y.compte, y.debit, y.credit]), [['408100', 800, 0], ['622600', 40, 0], ['401000', 0, 840]]);
  // lot entite-achat-paye-1 : aucune ligne de banque ne paie ces factures : « à prouver » par la seule règle du paiement
  assert.ok(od.every((e) => e.lignes.every((y) => y.statut === 'a-prouver' && y.raison.startsWith(RAISON_AC_NON_RELIEE))));
  // clôture d'un autre exercice : facture écartée avec trace « à prouver »
  const r2 = journalEntite({ an: 2029, cfg: CFG, classement: CL, fec: FEC1, releves: RL, suivants: SUIV, fiches: FICHES, dat: DATJ, gl: null, fac: { factures: [{ ...FAC.factures[0], lignes: [{ libelle: 'Bilan', ht: 1000, cloture: '2026-12-31' }] }], a_prouver: [] } });
  assert.ok(r2.statuts.some((x) => x.quoi === 'facture 00000010' && x.statut === 'a-prouver'));
  // ligne négative (remise) : facture écartée, « à prouver », aucune écriture à montant négatif
  const r3 = journalEntite({ an: 2029, cfg: CFG, classement: CL, fec: FEC1, releves: RL, suivants: SUIV, fiches: FICHES, dat: DATJ, gl: null, fac: { factures: [{ ...FAC.factures[0], lignes: [{ libelle: 'Bilan', ht: 1100, cloture: '2028-12-31' }, { libelle: 'Remise', ht: -100, cloture: null }] }], a_prouver: [] } });
  assert.ok(r3.statuts.some((x) => x.quoi === 'facture 00000010' && x.statut === 'a-prouver'));
  assert.ok(r3.journal.ecritures.every((e) => e.lignes.every((y) => y.debit >= 0 && y.credit >= 0)));
});

test('37b-7 : facture par le serveur : faits rangés en base (lu une fois), jeu fac-chelsy recomposé, journal « prouvé » ; refusée = à prouver', async () => {
  const faits = creerFaits(stockageMemoire());
  const fs = await import('node:fs');
  const motif = JSON.parse(fs.readFileSync('config/journal-entites.json', 'utf8')).pieces.CHELSY.fac.motif;
  const mot = /\(([A-Za-z ]+?) \\d\{8\}/.exec(motif)[1]; // libellé du motif en config (aucun nom dans le test)
  const TXT = ['Facture N° 00000012', 'Date : 01/03/2030', '   Libellé            Quantité   Prix   Montant H.T.', '   Honoraires bilan clôturant au 31/12/2029     75,00', // inventé
    '        Base H.T.    Taux   Montant T.V.A.   Total H.T.    75,00 €', '          75,00     20,00 %     15,00', '   Total T.V.A.   15,00 €', '   Total T.T.C.   90,00 €'].join('\n'); // inventé
  const pdf = Buffer.from('%PDF fac'), pdf2 = Buffer.from('%PDF fac2');
  const h = async (b) => (await import('node:crypto')).createHash('sha256').update(b).digest('hex');
  const s1 = await h(pdf), s2 = await h(pdf2);
  const d = { faits, lister: async () => [{ nom: `2030-03-01 - ${mot} 00000012.pdf`, id: 'F1' }, { nom: `2030-04-01 - ${mot} 00000013.pdf`, id: 'F2' }], telecharger: async (/** @type {string} */ _at, /** @type {string} */ id) => (id === 'F1' ? pdf : pdf2), maintenant: new Date('2026-01-01T00:00:00Z') };
  const r1 = await rangerPiecesEntite('j', 2029, 'CHELSY', 'fac', {}, d);
  assert.equal(r1.aLire.length, 2);
  const r2 = await rangerPiecesEntite('j', 2029, 'CHELSY', 'fac', { pieces: [{ id: 'F1', empreinte: s1, texte: TXT }, { id: 'F2', empreinte: s2, texte: TXT.replace('90,00 €', '91,00 €') }] }, d); // inventé
  assert.equal(r2.ok, true, JSON.stringify(r2));
  const j = await faits.jeuActif('fac-chelsy', 2029);
  assert.equal(j.valeur.factures.length, 1);
  assert.deepEqual(j.valeur.factures[0].lignes.map((l) => [l.ht, l.cloture]), [[7500, '2029-12-31']]);
  assert.equal(j.valeur.a_prouver.length, 1, 'facture au T.T.C. faux : à prouver');
  assert.equal((await rangerPiecesEntite('j', 2029, 'CHELSY', 'fac', {}, d)).deja, true);
  // le journal lit le jeu fac-chelsy : FNP de la facture lue, et le refus rend le 408 « à prouver »
  const m = new Date('2026-01-01T00:00:00Z');
  const kc = cleJeu('classement-chelsy', 2029, CL), kr = cleJeu('releves-chelsy', 2029, RL);
  await faits.ajouter([[kc, CL], [cleFin('classement-chelsy', 2029, m), { jeu: kc }], [kr, RL], [cleFin('releves-chelsy', 2029, m), { jeu: kr }]]);
  assert.equal((await rangerJournalEntite(2029, 'CHELSY', { premiereAnnee: 2040, faits, base: async () => [], maintenant: m })).ok, true);
  const jj = (await faits.jeuActif('journal-chelsy', 2029)).valeur;
  assert.ok(JSON.stringify(jj).includes('fnp-00000012-2029'), 'FNP tirée de la facture lue');
  assert.ok(JSON.stringify(jj).includes('factures du fournisseur'), 'facture refusée = à prouver');
});

test('37c-2 : avoir sans clôture : de N = charge diminuée (sens inversé), de N+1 = sans effet ni « à prouver » ; avoir citant une clôture = à prouver', () => {
  const av = (date, cloture = null) => ({ factures: [{ numero: '00000020', date, taux: '20,00', ht: -3000, ttc: -3600, lignes: [{ libelle: 'Avoir', ht: -3000, cloture }] }], a_prouver: [] }); // inventé
  const run = (fac) => journalEntite({ an: 2029, cfg: CFG, classement: CL, fec: FEC1, releves: RL, suivants: SUIV, fiches: FICHES, dat: DATJ, gl: null, fac });
  const r1 = run(av('2029-12-17'));
  const o = r1.journal.ecritures.find((e) => e.source === 'fac-00000020');
  assert.deepEqual(o.lignes.map((y) => [y.compte, y.debit, y.credit]), [['622600', 0, 3600], ['401000', 3600, 0]]);
  const r2 = run(av('2030-01-10'));
  assert.ok(!r2.journal.ecritures.some((e) => e.source === 'fac-00000020'));
  assert.ok(!r2.statuts.some((x) => x.quoi === 'facture 00000020'));
  assert.ok(run(av('2030-01-10', '2029-12-31')).statuts.some((x) => x.quoi === 'facture 00000020' && x.statut === 'a-prouver'));
});

test('C2-S31 : solde au 31/12 prouvé par le jeu des relevés (règle 7) = contrôle daté du 31/12 ; sans lui, dernier relevé arrêté avant', () => {
  const avec = { comptes: RL.comptes.map((c) => (c.compte === 'chelsy-ca-excedent' ? { ...c, solde_31_12: 70300 } : c)) };
  const r = journalEntite({ an: 2029, cfg: CFG, classement: CL, fec: FEC1, releves: avec, suivants: SUIV, fiches: FICHES, dat: DATJ, gl: null });
  const exc = r.journal.controles.soldes_banque.find((s) => s.compte === 'chelsy-ca-excedent');
  assert.deepEqual([exc.date, exc.attendu, exc.egal], ['2029-12-31', 70300, true]);
  const faux = journalEntite({ an: 2029, cfg: CFG, classement: CL, fec: FEC1, releves: { comptes: RL.comptes.map((c) => (c.compte === 'chelsy-ca-excedent' ? { ...c, solde_31_12: 70301 } : c)) }, suivants: SUIV, fiches: FICHES, dat: DATJ, gl: null });
  const e2 = faux.journal.controles.soldes_banque.find((s) => s.compte === 'chelsy-ca-excedent');
  assert.deepEqual([e2.date, e2.egal], ['2029-12-31', false]);
  const sans = journalEntite({ an: 2029, cfg: CFG, classement: CL, fec: FEC1, releves: RL, suivants: SUIV, fiches: FICHES, dat: DATJ, gl: null });
  assert.equal(sans.journal.controles.soldes_banque.find((s) => s.compte === 'chelsy-ca-excedent').date, '2029-11-30');
});

test('C2-S31-2 (relecture) : solde au 31/12 entier mais point à prouver ouvert sur le compte, ou null = repli daté du dernier relevé', () => {
  const comptes = RL.comptes.map((c) => (c.compte === 'chelsy-ca-excedent' ? { ...c, solde_31_12: 70300 } : c));
  const ouvert = journalEntite({ an: 2029, cfg: CFG, classement: CL, fec: FEC1, releves: { comptes, a_prouver: [{ compte: 'chelsy-ca-excedent', doc: null, raison: 'relevé en double' }] }, suivants: SUIV, fiches: FICHES, dat: DATJ, gl: null });
  assert.equal(ouvert.journal.controles.soldes_banque.find((s) => s.compte === 'chelsy-ca-excedent').date, '2029-11-30');
  const autre = journalEntite({ an: 2029, cfg: CFG, classement: CL, fec: FEC1, releves: { comptes, a_prouver: [{ compte: 'chelsy-ca-courant', doc: null, raison: 'x' }] }, suivants: SUIV, fiches: FICHES, dat: DATJ, gl: null });
  assert.equal(autre.journal.controles.soldes_banque.find((s) => s.compte === 'chelsy-ca-excedent').date, '2029-12-31');
  const nul = journalEntite({ an: 2029, cfg: CFG, classement: CL, fec: FEC1, releves: { comptes: RL.comptes.map((c) => (c.compte === 'chelsy-ca-excedent' ? { ...c, solde_31_12: null } : c)) }, suivants: SUIV, fiches: FICHES, dat: DATJ, gl: null });
  assert.equal(nul.journal.controles.soldes_banque.find((s) => s.compte === 'chelsy-ca-excedent').date, '2029-11-30');
});

// Lot FCI-71i (fiche docs/lancements/LOT-FCI-71i.json) : date de pièce lue sur le papier, jamais la date d'écriture tenue pour lue
test('71i-1 : courus imprimés datés de l\'arrêté lu ; extourne sans date (pièce interne, natures_pieces) ; facture non parvenue = date de sa facture lue par programme', () => {
  const FAC = { factures: [{ numero: '00000009', date: '2030-03-01', taux: '20,00', ht: 8000, ttc: 9600, lignes: [{ libelle: 'Bilan', ht: 7500, cloture: '2029-12-31' }, { libelle: 'Registre', ht: 500, cloture: null }] }], a_prouver: [] }; // inventé
  const r = journalEntite({ an: 2029, cfg: CFG, classement: CL, fec: FEC1, releves: RL, suivants: SUIV, fiches: FICHES, dat: DATJ, gl: null, fac: FAC });
  const src = (s) => r.journal.ecritures.find((e) => String(e.source).startsWith(s));
  assert.equal(src('courus-dat').pieceDate, '2029-12-31');
  assert.equal(src('extourne-').pieceDate, null);
  const fnp = src('fnp-');
  assert.equal(fnp.date, '2029-12-31');
  assert.equal(fnp.pieceDate, '2030-03-01', 'date de la facture de N+1, pas la date d\'écriture');
  assert.deepEqual(CFG.natures_pieces, [{ nature: 'interne', journal: 'OD', debuts: ['extourne-'] }]);
});

test('71i-2 : 408 soldé par plusieurs factures lues = date de la plus récente ; même n° de facture porté deux fois = aucune date ; fiches IA = aucune date', () => {
  const FAC = { factures: [{ numero: '00000010', date: '2029-03-01', taux: '20,00', ht: 1000, ttc: 1200, lignes: [{ libelle: 'Bilan', ht: 1000, cloture: '2028-12-31' }] }, // inventé
    { numero: '00000013', date: '2029-05-02', taux: '20,00', ht: 500, ttc: 600, lignes: [{ libelle: 'Liasse', ht: 500, cloture: '2028-12-31' }] }], a_prouver: [] }; // inventé
  const r = journalEntite({ an: 2029, cfg: CFG, classement: CL, fec: FEC1, releves: RL, suivants: SUIV, fiches: FICHES, dat: DATJ, gl: null, fac: FAC });
  const s408 = r.journal.ecritures.find((e) => String(e.source).startsWith('408-'));
  assert.ok(s408, 'écriture 408');
  assert.equal(s408.pieceDate, '2029-05-02');
  const DOUBLE = { factures: [0, 1].map((i) => ({ numero: '00000009', date: `2030-0${i + 2}-01`, taux: '20,00', ht: 100, ttc: 120, lignes: [{ libelle: 'Bilan', ht: 100, cloture: '2029-12-31' }] })), a_prouver: [] }; // inventé
  const r2 = journalEntite({ an: 2029, cfg: CFG, classement: CL, fec: FEC1, releves: RL, suivants: SUIV, fiches: FICHES, dat: DATJ, gl: null, fac: DOUBLE });
  const fnps = r2.journal.ecritures.filter((e) => String(e.source).startsWith('fnp-'));
  assert.ok(fnps.length >= 1);
  assert.ok(fnps.every((e) => !e.pieceDate), 'deux factures du même n° : aucune date choisie au hasard');
  const r3 = journalEntite({ an: 2029, cfg: CFG, classement: CL, fec: FEC1, releves: RL, suivants: SUIV, fiches: FICHES, dat: DATJ, gl: null });
  const ia = r3.journal.ecritures.filter((e) => /^(fnp-|408-|don-)/.test(String(e.source)));
  assert.ok(ia.length > 0);
  assert.ok(ia.every((e) => !e.pieceDate), 'fiche remplie par IA ou reçu du don : jamais une date lue');
});

// Lot FCI-71j : don et 408 ou facture non parvenue venus des fiches IA = pièce à relier « lecture-ia » ; facture de l'exercice lue = date de pièce
test('71j-6 : fiches IA (don, fnp, 408) : pieceManque lecture-ia, papier sans identifiant de fiche ; jeu fac : fac-<n°> daté de sa facture, n° en double = sans date', () => {
  const r = journalEntite({ an: 2029, cfg: CFG, classement: CL, fec: FEC1, releves: RL, suivants: SUIV, fiches: FICHES, dat: DATJ, gl: null });
  const ia = r.journal.ecritures.filter((e) => /^(fnp-|408-|don-)/.test(String(e.source)));
  assert.ok(ia.some((e) => String(e.source).startsWith('don-')) && ia.length > 1);
  for (const e of ia) { assert.equal(e.pieceManque.cas, 'lecture-ia'); assert.ok(['reçu fiscal du don (fiche remplie par IA, non relue par programme)', 'facture du fournisseur (fiche remplie par IA, non relue par programme)'].includes(e.pieceManque.papier), 'texte fixe, sans identifiant de fiche'); }
  const FAC = { factures: [{ numero: '00000011', date: '2029-06-01', taux: '20,00', ht: 100, ttc: 120, lignes: [{ libelle: 'Forfait', ht: 100, cloture: null }] }], a_prouver: [] }; // inventé
  const a = journalEntite({ an: 2029, cfg: CFG, classement: CL, fec: FEC1, releves: RL, suivants: SUIV, fiches: FICHES, dat: DATJ, gl: null, fac: FAC });
  const fac = a.journal.ecritures.find((e) => e.source === 'fac-00000011');
  assert.equal(fac.pieceDate, '2029-06-01'); assert.equal(fac.pieceManque.cas, 'paiement-non-relie', 'lot entite-achat-paye-1 : pièce lue par programme, seul le paiement manque');
  const b = journalEntite({ an: 2029, cfg: CFG, classement: CL, fec: FEC1, releves: RL, suivants: SUIV, fiches: FICHES, dat: DATJ, gl: null, fac: { ...FAC, factures: [FAC.factures[0], { ...FAC.factures[0], date: '2029-07-01' }] } });
  assert.ok(b.journal.ecritures.filter((e) => e.source === 'fac-00000011').every((e) => !e.pieceDate));
});
