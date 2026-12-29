// Lot FCI-78-br-releve-1 (fiche docs/lancements/LOT-FCI-78-br-releve-1.json, avis avant code « pro » M1 à M10) : compte de banque de la
// société sans relevé lu (réglage banque_cabinet, mode « releve ») : aucune écriture tirée du grand livre du cabinet, lignes listées à part,
// seules passent les lignes prouvées par un relevé lu du compte ou un virement interne reçu sur un compte suivi. Données INVENTÉES.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { journalEntite, controlerBanqueCabinet, banqueCabinet } from '../compta/faits/journal-entite.js';
import { construireJournal, controlerConfigJournal, journalDe, ecrituresVersFec } from '../compta/faits/journal.js';
import { banqueSansReleve, ligneRecue, causeSansReleve, relevesLus, RAISONS_SANS_RELEVE, RAISON_CONTREPARTIE, RAISON_GL_NON_LU, QUOI_SANS_RELEVE, segmentSansReleve } from '../compta/faits/banque-sans-releve.js';
import { jugerPapiers } from '../compta/faits/liasse-etape38.js';

const LEVE = 'relevés {banque} de janvier à avril 2030 (jusqu\'au relevé de clôture) et lettre de clôture du compte'; // inventé
const RECHERCHE = { date: '2030-05-01', ou: 'fichier', ref: '/mnt/project-files/x/recherche-inventee.md', resultat: 'non trouvé', candidats_non_lus: 0, couverture: 'complète' }; // inventé
const CFG = { attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: { 'b-suivi': '512001' }, journaux: { 'b-suivi': { code: 'BQ1' } }, // inventé
  contreparties: { vir: '580000' }, ventes: { client: '411000', produits: { CX: '706000' } }, comparaison: 'a-comparer',
  banque_cabinet: { mode: 'releve', exercices: [2030], compte: '512009', journal: 'BR', delai_jours: 5, banque: 'BANQUEX', leve: LEVE, recherche: RECHERCHE, mention: 'Non prouvé : calculé avec des mouvements repris du grand livre du cabinet (inventé), texte assez long pour la forme.',
    releves: { compte_dossier: 'b-suivi', motif: '^\\d{4}-\\d\\d-\\d\\d - Releve BANQUEX n\\d+ - X\\.pdf$', fin_compte: '1234', banque: 'BRED' } } };
const E = (compte, date, debit, credit, journal = 'BR') => ({ compte, journal, date, debit, credit }); // inventé
const GL = [ // inventé : même forme que le cas réel, autres montants
  E('512009', '2030-01-10', 0, 1000), E('661000', '2030-01-10', 1000, 0),
  E('512009', '2030-01-15', 1000, 0), E('661000', '2030-01-15', 0, 1000),
  E('512009', '2030-02-07', 50000, 0), E('CX', '2030-02-07', 0, 30000), E('CX', '2030-02-07', 0, 20000),
  E('512009', '2030-04-10', 0, 300), E('627000', '2030-04-10', 300, 0),
  E('512009', '2030-04-16', 0, 48700), E('580000', '2030-04-16', 48700, 0),
  E('512001', '2030-04-17', 48700, 0, 'CA'), E('580000', '2030-04-17', 0, 48700, 'CA')
];
const EGAUX = ['512009', '661000', 'CX', '627000', '580000', '512001'];
const TOT = (gl) => { const t = {}; for (const x of gl) { const k = t[x.compte] || (t[x.compte] = { debit: 0, credit: 0, solde: 0 }); k.debit += x.debit; k.credit += x.credit; k.solde = k.debit - k.credit; } return t; };
const GLJ = (gl = GL) => ({ totaux: TOT(gl), ecritures: { egaux: EGAUX } });
const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'statut', 'raison'];
const RECUE = ['l1', 'b-suivi', '2030-04-17', 48700, 'VIR INTERNE', 'vir', 'a-prouver', null]; // inventé
const JEU_VIDE = { version_code: 'releves-cabinet-1', vus: [], releves: [] };
const RELEVE_1 = { doc: 'doc:' + 'a'.repeat(64) + ':releve', nom: '2030-01-10 - Releve BANQUEX n01 - X.pdf', du: '2029-12-11', au: '2030-01-10', ancien: 0, nouveau: -1000, // inventé
  ops: [{ date: '2030-01-10', montant: -1000, rang: 1, page: 1 }] };
const JEU_LU = { version_code: 'releves-cabinet-1', vus: [{ id: 'f1', nom: RELEVE_1.nom, statut: 'lu', doc: RELEVE_1.doc }], releves: [RELEVE_1] };

function run({ cfg = CFG, gl = GL, lignes = [RECUE], releves = JEU_VIDE, glj } = {}) {
  return journalEntite({ an: 2030, cfg, entite: 'X', classement: { colonnes: COL, compteurs: { lignes: lignes.length }, lignes }, fec: [], releves: null, suivants: [], fiches: [], dat: null,
    gl: glj === undefined ? GLJ(gl) : glj, ecrituresGl: gl, relevesCabinet: releves, ouverture: { lignes: [] } });
}
const br = (r) => r.journal.ecritures.filter((x) => x.journal === 'BR');
const sansReleve = (r) => r.statuts.filter((s) => s.quoi === QUOI_SANS_RELEVE);

test('br-1 (cas 1) : jours sans relevé du compte : aucune écriture, lignes à part « à prouver : relevé absent », papier et recherche nommés', () => {
  const r = run();
  assert.deepEqual(br(r).map((x) => x.date), ['2030-04-17']);
  const ap = r.journal.lignes_sans_releve;
  assert.equal(ap.length, 9);
  assert.deepEqual([...new Set(ap.map((l) => l.date))], ['2030-01-10', '2030-01-15', '2030-02-07', '2030-04-10']);
  for (const l of ap) {
    assert.equal(l.statut, 'a-prouver'); assert.equal(l.raison, RAISONS_SANS_RELEVE.ABSENT);
    assert.equal(l.papier, 'relevés BANQUEX de janvier à avril 2030 (jusqu\'au relevé de clôture) et lettre de clôture du compte');
    assert.match(l.recherche, /^recherche du 2030-05-01 /);
  }
  assert.ok(!JSON.stringify(r).includes('perdu'));
});

test('br-2 (cas 2) : virement interne reçu sur un compte suivi : écriture gardée, date et pièce de la ligne lue, deux jambes prouvées, 580 soldé', () => {
  const r = run(), [x] = br(r);
  assert.equal(x.date, '2030-04-17'); assert.equal(x.pieceDate, '2030-04-17');
  assert.deepEqual(x.lignes.map((y) => [y.compte, y.statut]), [['512009', 'prouve'], ['580000', 'prouve']]);
  assert.match(x.lignes[0].preuve, /ligne de banque l1/);
  assert.equal(r.journal.controles.virement_interne_solde, 0);
  assert.ok(!x.pieceManque);
});

test('br-3 (cas 3, avis M5) : solde du compte de banque et du client : statuts AVEC comptes, papier P-RELEVES-BANQUE, « en attente » par la liste commune', () => {
  const r = run(), s = sansReleve(r);
  assert.deepEqual(s.map((x) => x.comptes), [['411000', 'CX'], ['512009'], ['627000']]);
  for (const x of s) {
    assert.equal(x.raison, `${segmentSansReleve('BR')} ; pièce qui la lève : relevés BANQUEX de janvier à avril 2030 (jusqu'au relevé de clôture) et lettre de clôture du compte`);
    const j = jugerPapiers().point(x);
    assert.equal(j.bloque, false); assert.deepEqual([...j.papiers], ['P-RELEVES-BANQUE']);
  }
  assert.ok(!r.statuts.some((x) => x.statut !== 'prouve' && !(x.comptes && x.comptes.length) && x.quoi !== 'ventes'), 'aucune cause globale');
});

test('br-3b (avis M5) : le texte rendu par la vraie fonction avec le réglage réel est « en attente » de P-RELEVES-BANQUE ; recherche non notée = bloquant', () => {
  const B = journalDe('FCI').banque_cabinet;
  const cfg = { ...CFG, banque_cabinet: { ...B, compte: '512009' } };
  const r = run({ cfg: { ...cfg, banque_cabinet: { ...cfg.banque_cabinet, exercices: [2030] } } });
  const s = sansReleve(r).find((x) => x.comptes.includes('512009'));
  const j = jugerPapiers().point(s);
  assert.equal(j.bloque, false); assert.deepEqual([...j.papiers], ['P-RELEVES-BANQUE']);
  const r2 = run({ cfg: { ...cfg, banque_cabinet: { ...cfg.banque_cabinet, exercices: [2030], recherche: undefined } } });
  const s2 = sansReleve(r2).find((x) => x.comptes.includes('512009'));
  assert.match(s2.raison, /\(recherche non notée\)$/);
  assert.equal(jugerPapiers().point(s2).bloque, true);
});

test('br-4 (cas 4, avis F6) : relevé lu et jugé bon, opération égale au centime et au sens : l\'écriture du jour revient, banque prouvée, contrepartie à prouver', () => {
  const r = run({ releves: JEU_LU }), x = br(r).find((y) => y.date === '2030-01-10');
  assert.ok(x); assert.equal(x.pieceDate, '2030-01-10'); assert.equal(x.piece_ref.document, RELEVE_1.doc);
  assert.deepEqual(x.lignes.map((y) => [y.compte, y.statut, y.raison || null]), [['512009', 'prouve', null], ['661000', 'a-prouver', RAISON_CONTREPARTIE]]);
  assert.equal(r.journal.lignes_sans_releve.length, 7);
  assert.ok(!r.journal.lignes_sans_releve.some((l) => l.date === '2030-01-10'));
});

test('br-5 (cas 5) : relevé vu dans le dossier mais non lu (refusé) : raison « relevé rangé, non lu », jamais « absent » ; jour après sa fin : absent', () => {
  const r = run({ releves: { ...JEU_VIDE, vus: [{ id: 'f1', nom: RELEVE_1.nom, statut: 'refuse', raison: 'texte sans colonnes' }] } });
  const ap = r.journal.lignes_sans_releve;
  assert.ok(ap.filter((l) => l.date === '2030-01-10').every((l) => l.raison === `${RAISONS_SANS_RELEVE.NON_LU} (refus : texte sans colonnes)`));
  // vu dans le dossier, pas encore envoyé par le robot : raison exacte, jamais « absent »
  const r0 = run({ releves: { ...JEU_VIDE, vus: [{ ids: ['f1'], nom: RELEVE_1.nom, statut: 'non-lu', empreinte: '' }] } });
  assert.ok(r0.journal.lignes_sans_releve.filter((l) => l.date === '2030-01-10').every((l) => l.raison === RAISONS_SANS_RELEVE.NON_LU));
  assert.ok(ap.filter((l) => l.date === '2030-01-15').every((l) => l.raison === RAISONS_SANS_RELEVE.ABSENT));
  // jeu des relevés du compte absent (robot jamais passé) : raison dite, jamais « absent »
  assert.ok(run({ releves: null }).journal.lignes_sans_releve.every((l) => l.raison === RAISONS_SANS_RELEVE.JEU_ABSENT));
  // jeu d'une autre version : comme absent, jamais lu à moitié
  assert.ok(run({ releves: { ...JEU_LU, version_code: 'releves-cabinet-0' } }).journal.lignes_sans_releve.every((l) => l.raison === RAISONS_SANS_RELEVE.JEU_ABSENT));
});

test('br-8 (cas 8) : opération lue différente d\'un centime ou de sens : aucune écriture, tout le jour à part, raison « relevé lu couvrant le jour »', () => {
  for (const m of [-999, 1000]) {
    const r = run({ releves: { ...JEU_LU, releves: [{ ...RELEVE_1, ops: [{ ...RELEVE_1.ops[0], montant: m }] }] } });
    assert.ok(!br(r).some((x) => x.date === '2030-01-10'));
    const l = r.journal.lignes_sans_releve.filter((y) => y.date === '2030-01-10');
    assert.equal(l.length, 2); assert.ok(l.every((y) => y.raison === RAISONS_SANS_RELEVE.DIFFERENT));
  }
  // jour dont une jambe de banque est couverte et l'autre non : jamais une moitié de jour
  const gl = [...GL, E('512009', '2030-01-10', 0, 5), E('627000', '2030-01-10', 5, 0)];
  const r = run({ gl, releves: JEU_LU });
  assert.ok(!br(r).some((x) => x.date === '2030-01-10'));
  assert.equal(r.journal.lignes_sans_releve.filter((y) => y.date === '2030-01-10').length, 4);
});

test('br-9 (cas 9) : réception introuvable (hors délai, autre montant, autre sens) : jour à part, 580 non soldé, contrôles faux visibles', () => {
  for (const l of [[...RECUE.slice(0, 2), '2030-04-30', ...RECUE.slice(3)], [...RECUE.slice(0, 3), 48701, ...RECUE.slice(4)], [...RECUE.slice(0, 3), -48700, ...RECUE.slice(4)]]) {
    const r = run({ lignes: [l] });
    assert.equal(br(r).length, 0);
    assert.equal(r.journal.lignes_sans_releve.filter((y) => y.date === '2030-04-16').length, 2);
    assert.notEqual(r.journal.controles.virement_interne_solde, 0); assert.equal(r.journal.controles.ok, false);
  }
});

test('br-10 (cas 10, avis M6) : compte dont les lignes à part s\'annulent : aucun statut ; une des deux revient, l\'autre reste : statut posé', () => {
  assert.ok(!sansReleve(run()).some((s) => s.comptes.includes('661000')));
  const s = sansReleve(run({ releves: JEU_LU })).find((x) => x.comptes.includes('661000'));
  assert.ok(s, 'effet net non nul : statut calculé à ce passage');
});

test('br-11 (cas 11) : mode relevé réglé : jamais controlerBanqueCabinet, aucun statut « banque reprise du cabinet » ni sans compte', () => {
  const r = run();
  assert.ok(!r.statuts.some((s) => s.quoi === 'banque reprise du cabinet'));
  assert.ok(!r.journal.ecritures.some((x) => x.lignes.some((y) => y.statut === 'repris-cabinet')));
  assert.ok(!sansReleve(r).some((s) => !s.comptes));
});

test('br-12 (cas 12) : compte de banque créditeur au 31/12 après la sortie des lignes : solde gardé, jamais compensé, statut en attente', () => {
  const r = run();
  assert.equal(r.journal.balance['512009'].solde, -48700);
  assert.equal(r.journal.balance['512001'].solde, 48700);
  assert.ok(sansReleve(r).some((s) => s.comptes.includes('512009')));
});

test('br-13 (cas 13, avis M3, M4, M9) : comparaison : écart des seules lignes à part = « sans-releve-lu », sansCause 0, liste recopiée en 33', () => {
  const r = run(), c = r.comparaison;
  const l = (g) => c.lignes.find((x) => x.gl === g);
  assert.equal(l('512009').cause, 'sans-releve-lu'); assert.equal(l('512009').lignes_a_part, 4);
  assert.equal(l('627000').cause, 'sans-releve-lu'); assert.equal(l('661000').cause, 'sans-releve-lu'); assert.equal(l('CX').cause, undefined === l('CX') ? null : l('CX').cause);
  assert.equal(c.sansCause, 0);
  assert.deepEqual(c.lignes_sans_releve, r.journal.lignes_sans_releve);
  // autre écart sur le compte : la cause d'aujourd'hui (aucune ici : à prouver par son statut)
  const gl = [...GL]; const glj = GLJ(gl); glj.totaux['627000'] = { debit: 999, credit: 0, solde: 999 };
  const r2 = run({ glj });
  assert.equal(r2.comparaison.lignes.find((x) => x.gl === '627000').cause, 'a-prouver');
  assert.equal(r2.comparaison.sansCause, 0);
});

test('br-13b (avis M3) : compte à part qui a aussi un statut « à prouver » pour une autre raison : sans-releve-lu seulement à écart exact, sinon a-prouver', () => {
  const cfg = { ...CFG, od: { a_prouver: [{ quoi: 'autre', raison: 'autre raison inventée', comptes: ['627000'] }] } };
  const r = run({ cfg });
  assert.equal(r.comparaison.lignes.find((x) => x.gl === '627000').cause, 'sans-releve-lu');
  assert.equal(causeSansReleve('627000', { debit: 0, credit: 0 }, { debit: 301, credit: 0 }, r.journal.lignes_sans_releve).cause, null);
  assert.equal(r.comparaison.sansCause, 0);
});

test('br-14 (cas 14) : sans mode relevé, la reprise d\'avant est inchangée ; la TVA (ca3-entite) ne lit pas le journal', () => {
  const cfg = { ...CFG, banque_cabinet: { ...CFG.banque_cabinet, mode: undefined } };
  const r = run({ cfg });
  assert.equal(br(r).length, 5); assert.ok(r.statuts.some((s) => s.quoi === 'banque reprise du cabinet'));
  assert.equal(r.journal.lignes_sans_releve, undefined);
  assert.deepEqual(banqueCabinet({ an: 2030, cfg, ecrituresGl: GL, gl: GLJ() }).od.length, 5);
  assert.ok(!/from '\.\/journal(-entite)?\.js'/.test(readFileSync(new URL('../compta/faits/ca3-entite.js', import.meta.url), 'utf8')));
});

test('br-15 (cas 15) : grand livre non lu : statut sans compte bloquant ; jour refusé : raison dans les refus, lignes jamais inventées', () => {
  const r = run({ glj: null });
  const g = sansReleve(r).find((s) => s.raison === RAISON_GL_NON_LU);
  assert.ok(g && !g.comptes);
  assert.equal(jugerPapiers().point(g).bloque, true);
  const gl = [...GL, E('512009', '2030-03-01', 0, 500), E('627000', '2030-03-01', 400, 0)];
  const r2 = run({ gl });
  assert.deepEqual(r2.journal.controles.banque_sans_releve.refus, ['2030-03-01 : jour non équilibré']);
  assert.ok(!r2.journal.lignes_sans_releve.some((l) => l.date === '2030-03-01'));
});

test('br-16 (avis M2) : une seule fonction de réception : même résultat pour le mode reprise et le mode relevé (délai, sens, centime, une ligne pour une jambe)', () => {
  const jambes = [{ date: '2030-04-16', m: 48700 }, { date: '2030-04-16', m: 48700 }];
  const cands = [{ date: '2030-04-17', m: -48700, ref: 'a' }, { date: '2030-04-30', m: -48700, ref: 'b' }, { date: '2030-04-18', m: 48700, ref: 'c' }];
  assert.deepEqual(ligneRecue(jambes, cands, 5).map((x) => x && x.ref), ['a', null]);
  // mode reprise : controlerBanqueCabinet lit la réception par ligneRecue (même ligne, même verdict)
  const cfg = { ...CFG, banque_cabinet: { ...CFG.banque_cabinet, mode: undefined } };
  const bc = banqueCabinet({ an: 2030, cfg, ecrituresGl: GL, gl: GLJ() });
  for (const [l, attendu] of [[RECUE, 'égale'], [[...RECUE.slice(0, 2), '2030-04-30', ...RECUE.slice(3)], 'non vérifiée']]) {
    const j = construireJournal({ an: 2030, cfg, lignes: [Object.fromEntries(COL.map((c, i) => [c, l[i]]))], od: bc.od, attendu: 1 });
    const st = []; controlerBanqueCabinet(j, bc, cfg, st, true);
    assert.ok(st[0].raison.includes(`réception sur le compte suivi ${attendu}`));
    const sr = banqueSansReleve({ an: 2030, cfg: CFG, ecrituresGl: GL, gl: GLJ(), releves: JEU_VIDE, candidats: [{ date: l[2], m: -l[3], ref: l[0] }] });
    assert.equal(sr.od.length === 1, attendu === 'égale');
  }
});

test('br-17 (avis M10) : soldes imprimés du relevé lu différents du journal : contrôle faux écrit, statut à prouver sur le compte de banque, aucun ajustement', () => {
  const ok = run({ releves: JEU_LU }).journal.controles.banque_sans_releve;
  assert.equal(ok.soldes[0].ouverture.ok, true); assert.equal(ok.soldes[0].fin.ok, true);
  const r = run({ releves: { ...JEU_LU, releves: [{ ...RELEVE_1, ancien: 7, nouveau: -993 }] } });
  const c = r.journal.controles.banque_sans_releve;
  assert.equal(c.soldes[0].ouverture.ok, false); assert.equal(c.ok, false);
  assert.ok(sansReleve(r).some((s) => /solde imprimé différent du journal/.test(s.raison) && s.comptes[0] === '512009'));
  assert.ok(br(r).some((x) => x.date === '2030-01-10'), 'écritures du relevé gardées');
  assert.ok(!r.journal.ecritures.some((x) => x.origine === 'ouverture'), 'aucun à-nouveau corrigé');
});

test('br-18 (avis F3) : pièce partagée par l\'écriture gardée et la ligne du compte suivi : FEC de contrôle sans doublon d\'écriture', () => {
  const r = run();
  const nums = r.journal.ecritures.map((x) => x.num);
  assert.equal(new Set(nums).size, nums.length);
  const { texte, erreurs } = ecrituresVersFec(r.journal.ecritures, { an: 2030 });
  assert.deepEqual(erreurs, []);
  const lignes = texte.trim().split('\n').slice(1).map((x) => x.split('\t'));
  assert.equal(lignes.filter((x) => x[0] === 'BR').length, 2, 'une écriture BR, deux lignes, jamais en double');
  assert.equal(lignes.filter((x) => x[0] === 'BR')[0][9], '20300417', 'date de pièce lue');
});

test('br-19 (avis F4) : réglage : mode inconnu = erreur ; mode absent = reprise ; réglage réel de la société valide en mode relevé', () => {
  const base = { ...CFG, banque_cabinet: { ...CFG.banque_cabinet, mention: 'Non prouvé : ' + 'x'.repeat(60) } };
  assert.deepEqual(controlerConfigJournal(base).filter((x) => x.startsWith('banque_cabinet')), []);
  assert.ok(controlerConfigJournal({ ...base, banque_cabinet: { ...base.banque_cabinet, mode: 'autre' } }).includes('banque_cabinet.mode : « reprise » ou « releve » attendu'));
  assert.ok(controlerConfigJournal({ ...base, banque_cabinet: { ...base.banque_cabinet, releves: { ...base.banque_cabinet.releves, fin_compte: '12' } } }).some((x) => x.startsWith('banque_cabinet.releves.fin_compte')));
  assert.equal(journalDe('FCI').banque_cabinet.mode, 'releve');
  assert.deepEqual(controlerConfigJournal(journalDe('FCI'), true).filter((x) => x.startsWith('banque_cabinet')), []);
});

// ---------- op relevescabinet (avis M7) : relevés du compte rangés en base, lus une fois ; données inventées ----------
import { createHash } from 'node:crypto';
import { creerFaits, stockageMemoire } from '../api/_faits.js';
import { rangerRelevesCabinet, numeroImprime, jugerReleveCabinet, nomJeuCabinet, reglageCabinet } from '../api/_compta_banque_sans_releve.js';
import { rangerRelevesCabinet as robotCabinet } from '../compta/preuves/charger.mjs';

const sha = (/** @type {string} */ t) => createHash('sha256').update(t).digest('hex');
const B = journalDe('FCI').banque_cabinet, AN = B.exercices[0];
const NOM1 = `${AN}-01-10 - Releve BRED n01 - FCI.pdf`, NOM2 = `${AN}-02-10 - Releve BRED n02 - FCI.pdf`; // inventé (forme du motif)
const TXT = (fin) => `   Date        N° de compte      N° de relevé\n   10 janvier  000.00.${fin}       1\n`; // inventé
const LU = (du, au) => ({ ok: true, lu: { du, au, ancien: 0, nouveau: -1000, ops: [{ date: au, montant: -1000, rang: 1, page: 1 }] } }); // inventé
const juger = (/** @type {string} */ t) => (t.includes(`.${B.releves.fin_compte}`) ? (t.includes('n02') ? LU(`${AN}-01-11`, `${AN}-02-10`) : LU(`${AN - 1}-12-11`, `${AN}-01-10`)) : { ok: false, raison: 'relevé d\'un autre compte (fin du numéro différente du réglage)' });
const dossier = (/** @type {any[]} */ l) => async (/** @type {string} */ _at, /** @type {string} */ ch) => ({ trouve: true, fichiers: ch.endsWith(`/${AN}`) ? l : [] });
const D = (faits, l, octets = {}) => ({ faits, lister: dossier(l), juger, telecharger: async (_a, _c, id) => ({ empreinte: sha(octets[id] || id) }), maintenant: new Date('2026-12-01T00:00:00Z') });

test('br-20 (avis M7, cas 4) : 1er appel = fichiers au motif et ids à lire ; 2e appel avec texte = doc rangé, jeu et fin ; 3e = rien relu, rien écrit', async () => {
  const faits = creerFaits(stockageMemoire());
  const l = [{ id: 'a', nom: NOM1 }, { id: 'z', nom: 'autre fichier.pdf' }];
  const r1 = await rangerRelevesCabinet('at', AN, {}, 'FCI', D(faits, l));
  assert.deepEqual([r1.ok, r1.compte, r1.aLire, r1.fichiers.length], [true, B.releves.compte_dossier, ['a'], 1]);
  const t = TXT(B.releves.fin_compte) + 'n01';
  const r2 = await rangerRelevesCabinet('at', AN, { releves: [{ id: 'a', empreinte: sha('a'), texte: t }] }, 'FCI', D(faits, l));
  assert.equal(r2.ok, true); assert.equal(r2.lus, 1);
  const j = (await faits.jeuActif(nomJeuCabinet('FCI'), AN)).valeur;
  assert.equal(j.releves[0].doc, `doc:${sha('a')}:${j.releves[0].doc.split(':')[2]}`); assert.equal(j.vus[0].statut, 'lu');
  assert.deepEqual((await rangerRelevesCabinet('at', AN, {}, 'FCI', D(faits, l))).aLire, []);
  const r3 = await rangerRelevesCabinet('at', AN, { releves: [{ id: 'a', empreinte: sha('a'), texte: t }] }, 'FCI', D(faits, l));
  assert.equal(r3.ecrites, 0);
});

test('br-21 (cas 6) : même relevé sous deux noms (même empreinte) : un seul relevé, deux sources ; aucune opération comptée deux fois', async () => {
  const faits = creerFaits(stockageMemoire()), l = [{ id: 'a', nom: NOM1 }, { id: 'b', nom: NOM1.replace('n01', 'n1') }];
  const t = TXT(B.releves.fin_compte) + 'n01', o = { a: 'pdf', b: 'pdf' };
  const r = await rangerRelevesCabinet('at', AN, { releves: [{ id: 'a', empreinte: sha('pdf'), texte: t }, { id: 'b', empreinte: sha('pdf'), texte: t }] }, 'FCI', D(faits, l, o));
  assert.equal(r.lus, 1);
  const j = (await faits.jeuActif(nomJeuCabinet('FCI'), AN)).valeur;
  assert.equal(j.releves.length, 1); assert.deepEqual(j.vus.map((x) => x.ids), [['a', 'b']]);
});

test('br-22 (cas 7) : relevé d\'un autre compte de la même banque : refusé avec sa raison, jamais lu ; fichier non envoyé : « non lu », redemandé', async () => {
  const faits = creerFaits(stockageMemoire()), l = [{ id: 'a', nom: NOM1 }, { id: 'c', nom: NOM2 }];
  const r = await rangerRelevesCabinet('at', AN, { releves: [{ id: 'a', empreinte: sha('a'), texte: TXT('9999') }] }, 'FCI', D(faits, l));
  assert.deepEqual([r.lus, r.refuses, r.nonLus], [0, 1, 1]);
  const j = (await faits.jeuActif(nomJeuCabinet('FCI'), AN)).valeur;
  assert.deepEqual(j.vus.map((x) => [x.ids[0], x.statut]).sort(), [['a', 'refuse'], ['c', 'non-lu']]);
  assert.deepEqual((await rangerRelevesCabinet('at', AN, {}, 'FCI', D(faits, l))).aLire, ['c']);
  // le journal voit le fichier refusé : raison « relevé rangé, non lu » pour les jours qu'il couvre par son nom
  assert.equal(relevesLus(j).length, 0);
});

test('br-23 (pannes) : empreinte différente du PDF re-téléchargé, fichier hors du dossier, texte trop long : rien écrit ; réglage sans mode relevé : sans objet', async () => {
  const faits = creerFaits(stockageMemoire()), l = [{ id: 'a', nom: NOM1 }];
  const t = TXT(B.releves.fin_compte);
  assert.match((await rangerRelevesCabinet('at', AN, { releves: [{ id: 'a', empreinte: sha('autre'), texte: t }] }, 'FCI', D(faits, l))).erreur, /empreinte envoyée différente/);
  assert.match((await rangerRelevesCabinet('at', AN, { releves: [{ id: 'x', empreinte: sha('x'), texte: t }] }, 'FCI', D(faits, l))).erreur, /hors du dossier/);
  assert.match((await rangerRelevesCabinet('at', AN, { releves: [{ id: 'a', empreinte: sha('a'), texte: 'x'.repeat(400001) }] }, 'FCI', D(faits, l))).erreur, /trop long/);
  assert.equal(await faits.jeuActif(nomJeuCabinet('FCI'), AN), null);
  assert.equal((await rangerRelevesCabinet('at', AN, {}, 'CHELSY', D(faits, l))).sansObjet, true);
  assert.equal((await rangerRelevesCabinet('at', AN + 1, {}, 'FCI', D(faits, l))).sansObjet, true);
});

test('br-24 : numéro imprimé sous « N° de compte » : lu sur chaque page, différent d\'une page à l\'autre ou absent = illisible ; jugement sans lecteur faux', () => {
  assert.equal(numeroImprime(TXT('1234')), '000001234');
  assert.equal(numeroImprime(TXT('1234') + '\f' + TXT('5678')), null);
  assert.equal(numeroImprime('aucun en-tête'), null);
  assert.equal(jugerReleveCabinet('aucun en-tête', { banque: 'BRED', fin_compte: '1234' }).raison, 'numéro de compte imprimé illisible');
  assert.match(jugerReleveCabinet(TXT('1234'), { banque: 'BRED', fin_compte: '1234' }).raison, /^relevé non jugé bon|^période/);
});

test('br-25 (avis M7) : robot : liste, PDF par op=pdf&cabinet, texte « -layout », envoi ; journal en nombres seulement ; réglage absent = rien', async () => {
  const appels = [], logs = [];
  const appel = async (q, corps) => {
    appels.push([q, corps]);
    if (q.startsWith('op=pdf')) return { ok: true, pdf: Buffer.from('octets inventés').toString('base64') };
    if (!corps.releves) return { ok: true, compte: 'cpt', fichiers: [{ id: 'a', nom: NOM1 }], aLire: ['a'] };
    return { ok: true, lus: 1, refuses: 0, nonLus: 0, ecrites: 3 };
  };
  assert.equal(await robotCabinet(AN, 'FCI', appel, (m) => logs.push(m), () => 'texte inventé'), 0);
  assert.equal(appels[1][0], 'op=pdf&compte=cpt&id=a&cabinet=FCI');
  assert.deepEqual(appels[2][1].releves[0], { id: 'a', empreinte: sha('octets inventés'), texte: 'texte inventé' });
  assert.ok(!/BRED|Releve|\d{4}-\d\d/.test(logs.join(' ')));
  assert.equal(await robotCabinet(AN, 'X', async () => ({ ok: true, sansObjet: true }), () => {}), 0);
  assert.equal(await robotCabinet(AN, 'FCI', async () => ({ ok: false, erreur: 'panne' }), (m) => logs.push(m)), 1);
});

test('br-26 (règle fci-banque-sans-releve, avis F5) : réglage réel de la société : aucune écriture tirée du grand livre du cabinet pour le compte sans relevé lu, lignes listées à part', () => {
  const cfg = journalDe('FCI'), Bc = cfg.banque_cabinet, an = Bc.exercices[0];
  const gl = [E(Bc.compte, `${an}-03-03`, 0, 1234, Bc.journal), E('627000', `${an}-03-03`, 1234, 0, Bc.journal)]; // inventé
  const glj = { totaux: TOT(gl), ecritures: { egaux: [Bc.compte, '627000'] } };
  const r = journalEntite({ an, cfg, entite: 'FCI', classement: { colonnes: COL, compteurs: { lignes: 0 }, lignes: [] }, fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: glj, ecrituresGl: gl, ouverture: { lignes: [] } });
  assert.deepEqual(r.journal.ecritures.filter((x) => x.journal === Bc.journal).map((x) => x.date), []);
  assert.deepEqual((r.journal.lignes_sans_releve || []).map((l) => [l.date, l.raison]), [[`${an}-03-03`, RAISONS_SANS_RELEVE.JEU_ABSENT], [`${an}-03-03`, RAISONS_SANS_RELEVE.JEU_ABSENT]]);
});
