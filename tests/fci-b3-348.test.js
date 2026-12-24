// Lot FCI-B3-34-8 (cas /mnt/project-files/refaire-zero/fci/cas-B3-34-8.md v4 relu « pro » sous conditions) : compte de banque sans
// relevé, mouvements repris du journal de banque du cabinet (grand livre lu), statut « repris-cabinet » jamais prouvé, cause globale
// précise. Données INVENTÉES.
import test from 'node:test';
import assert from 'node:assert/strict';
import { banqueCabinet, controlerBanqueCabinet } from '../compta/faits/journal-entite.js';
import { construireJournal, controlerConfigJournal, journalDe } from '../compta/faits/journal.js';
import { casesEntite } from '../compta/faits/liasse-entite.js';
import { LIASSE_IS } from '../api/_config.js';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';

const MENTION = 'Non prouvé : calculé avec des mouvements repris du grand livre du cabinet, sans relevé. Une égalité ne prouve rien.';
const CFG = { attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: { 'b-suivi': '512001' }, journaux: { 'b-suivi': { code: 'BQ1' } },
  contreparties: { vir: '580000' }, aux_libelle: { alias: { CLIENTX: 'CX', FOURNY: 'FY' } }, ventes: { client: '411000', produits: { CX: '706000' } },
  banque_cabinet: { exercices: [2030], compte: '512009', journal: 'BR', delai_jours: 5, mention: MENTION } };
const E = (compte, date, debit, credit, journal = 'BR') => ({ compte, journal, date, debit, credit });
const GL = [
  E('512009', '2030-01-10', 0, 1000), E('661000', '2030-01-10', 1000, 0), // intérêts débités
  E('512009', '2030-01-15', 1000, 0), E('661000', '2030-01-15', 0, 1000), // puis recrédités
  E('512009', '2030-02-07', 50000, 0), E('CX', '2030-02-07', 0, 30000), E('CX', '2030-02-07', 0, 20000), // deux virements clients
  E('512009', '2030-04-10', 0, 300), E('627000', '2030-04-10', 300, 0),
  E('512009', '2030-04-16', 0, 49700), E('580000', '2030-04-16', 49700, 0), // clôture → virement interne
  E('512001', '2030-04-17', 49700, 0, 'CA'), E('580000', '2030-04-17', 0, 49700, 'CA') // autre journal : ignoré
];
const GLJ = { totaux: {}, ecritures: { egaux: ['512009', '661000', 'CX', 'FY', '627000', '580000', '512001'] } };
const LIGNE_RECUE = { id: 'l1', compte: 'b-suivi', date: '2030-04-17', montant: 49700, libelle: 'VIR', regle: 'vir', statut: 'a-prouver' };

function journal(gl = GL, lignes = [LIGNE_RECUE], fec = true, glj = GLJ) {
  const bc = banqueCabinet({ an: 2030, cfg: CFG, ecrituresGl: gl, gl: glj });
  const j = construireJournal({ an: 2030, cfg: CFG, lignes, od: [...bc.od], attendu: lignes.length });
  const statuts = [];
  controlerBanqueCabinet(j, bc, CFG, statuts, fec);
  return { bc, j, statuts };
}

test('348-1 : jours du cabinet repris en écritures « repris-cabinet », jamais prouvées, mention sur chaque jambe', () => {
  const { bc, j } = journal();
  assert.equal(bc.od.length, 5);
  assert.deepEqual(bc.refus, []);
  const repris = j.ecritures.filter((x) => String(x.source).startsWith('banque-cabinet-'));
  assert.equal(repris.length, 5);
  for (const x of repris) for (const y of x.lignes) { assert.equal(y.statut, 'repris-cabinet'); assert.equal(y.raison, MENTION); }
  assert.equal(j.balance['661000'].solde, 0); // intérêts nets nuls
  assert.equal(j.balance['661000'].statut, 'a-prouver');
  assert.equal(j.balance['512009'].solde, 0);
  assert.equal(j.balance['512009'].statut, 'a-prouver');
  assert.equal(j.balance['627000'].statut, 'a-prouver');
  // client : compte de config + auxiliaire de la table d'alias
  assert.equal(j.auxiliaires['411000'].CX.solde, -50000);
});

test('348-2 : virement interne soldé → contrôles du journal vrais, mais un statut sans compte reste (cause globale)', () => {
  const { j, statuts } = journal();
  assert.equal(j.controles.virement_interne_solde, 0);
  assert.equal(j.controles.ok, true);
  assert.equal(statuts.length, 1);
  const s = statuts[0];
  assert.equal(s.statut, 'a-prouver');
  assert.equal(s.comptes, undefined);
  assert.ok(s.raison.startsWith(MENTION));
  for (const t of ['jours repris 5', 'virement interne soldé', 'réception sur le compte suivi égale', 'ouverture lue', 'compte de banque soldé au 31/12', 'non vérifié (capture non rangée en base)']) assert.ok(s.raison.includes(t), t);
});

test('348-3 : pièges : jour non équilibré, compte inconnu, sans jambe banque → jour non repris, raison écrite', () => {
  const gl = [...GL, E('512009', '2030-03-01', 0, 500), E('627000', '2030-03-01', 400, 0), E('ZZINCONNU', '2030-03-02', 100, 0), E('512009', '2030-03-02', 0, 100),
    E('627000', '2030-03-03', 100, 0), E('661000', '2030-03-03', 0, 100)];
  const { bc, statuts } = journal(gl);
  assert.equal(bc.od.length, 5);
  assert.deepEqual(bc.refus, ['2030-03-01 : jour non équilibré', '2030-03-02 : jambe sur un compte inconnu ou non client', '2030-03-03 : aucune jambe au compte de banque']);
  assert.ok(statuts[0].raison.includes('non repris : 2030-03-01 : jour non équilibré'));
});

test('348-4 : réception absente, FEC absent, banque non soldée → contrôles écrits faux ; virement non soldé = contrôles du journal faux', () => {
  const { j, statuts } = journal(GL.filter((x) => x.date !== '2030-04-10'), [], false);
  assert.notEqual(j.controles.virement_interne_solde, 0);
  assert.equal(j.controles.ok, false);
  for (const t of ['virement interne non soldé', 'réception sur le compte suivi non vérifiée', 'ouverture non lue', 'compte de banque non soldé au 31/12']) assert.ok(statuts[0].raison.includes(t), t);
});

test('348-5 : réception hors délai ou de montant différent → non vérifiée', () => {
  assert.ok(journal(GL, [{ ...LIGNE_RECUE, date: '2030-04-30' }]).statuts[0].raison.includes('réception sur le compte suivi non vérifiée'));
  assert.ok(journal(GL, [{ ...LIGNE_RECUE, montant: 49701 }]).statuts[0].raison.includes('réception sur le compte suivi non vérifiée'));
});

test('348-6 : grand livre absent → rien repris, raison ; autre exercice ignoré', () => {
  assert.deepEqual(banqueCabinet({ an: 2030, cfg: CFG, ecrituresGl: null, gl: GLJ }), { od: [], refus: ['grand livre du cabinet non lu'], jours: 0 });
  assert.deepEqual(banqueCabinet({ an: 2030, cfg: CFG, ecrituresGl: GL, gl: null }).refus, ['grand livre du cabinet non lu']);
  assert.equal(banqueCabinet({ an: 2031, cfg: CFG, ecrituresGl: GL, gl: GLJ }).od.length, 0);
  // aucun jour repris : pas de mention « calculé avec », pas de contrôles « soldé »
  const { statuts } = journal([], [LIGNE_RECUE]);
  assert.ok(statuts[0].raison.startsWith('aucun mouvement repris du grand livre du cabinet'));
  assert.ok(!statuts[0].raison.includes('Non prouvé : calculé') && !statuts[0].raison.includes('soldé'));
});

test('348-7 : liasse : journal tout égal à la plaquette, mais banque reprise du cabinet → aucune case « juste », cause précise', () => {
  const { statuts } = journal();
  const AN = 2029, b = (d, c) => ({ debit: d, credit: c, solde: d - c, statut: 'prouve' });
  const cases = {};
  for (const c of LIASSE_CASES.cases) { const id = `${c.formulaire}|${c.case}`; cases[id] = { etat: 'vide-ancre', centimes: 0 }; }
  const v = { '2033-A|084': 1600, '2033-A|120': 1000, '2033-B|218': 900, '2033-B|242': 300, '2033-B|232': 900, '2033-B|264': 300, '2033-B|270': 600 }; // inventé
  for (const [id, e] of Object.entries(v)) cases[id] = { etat: 'imprime', centimes: e * 100 };
  const jl = (st) => ({ balance: { '101300': b(0, 100000), '512000': b(190000, 30000), '706000': b(0, 90000), '613200': b(30000, 0) }, statuts: st,
    controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'banque-x', num: '512000', date: `${AN}-12-31`, egal: true }] } });
  const run = (st) => casesEntite({ an: AN, cfg: { comptes: { 'banque-x': '512000' }, comptes_a_prouver: {}, alternatives: {} }, journal: jl(st), liasse: { cases, a_prouver: [] }, regles: LIASSE_IS });
  assert.ok(Object.values(run([]).cases).some((x) => x.statut === 'juste')); // témoin : sans la reprise, des cases sont justes
  const r = run(statuts);
  assert.equal(Object.values(r.cases).filter((x) => x.statut === 'juste').length, 0);
  assert.equal(r.compteur.justes, 0);
  assert.ok(r.causes_globales.some((c) => c.startsWith('banque reprise du cabinet : Non prouvé : ')));
  assert.ok(!r.causes_globales.some((c) => c.startsWith('contrôles du journal faux')));
  assert.equal(r.cases['2033-A|084'].appli, 1600); // calculée et affichée, jamais juste
});

test('348-8 : config : contrôle de banque_cabinet ; FCI réglée avec la mention', () => {
  assert.deepEqual(controlerConfigJournal({ ...CFG, banque_cabinet: { compte: 'x', journal: 'br', mention: 'court' } }).filter((x) => x.startsWith('banque_cabinet')), [
    'banque_cabinet.compte : numéro de compte attendu', 'banque_cabinet.journal : code de journal du cabinet attendu', 'banque_cabinet.mention : texte « Non prouvé : … » attendu', 'banque_cabinet.exercices : liste d\'années attendue']);
  const F = journalDe('FCI');
  assert.ok(F.banque_cabinet.mention.startsWith('Non prouvé : '));
  assert.deepEqual(controlerConfigJournal(F), []);
});

import { ecrituresGlDe } from '../api/_compta_journal_entite.js';
test('348-9 : ecrituresGlDe lit le grand livre aussi quand seule l\'option banque_cabinet est réglée', async () => {
  const D = `doc:${'a'.repeat(64)}:gl-x`;
  const faits = { lire: async (cles) => new Map(cles.map((k) => [k, { texte_sha: 't1' }])),
    faitsDuDoc: async () => [['k1', { reference: '512009', date: '2030-01-10', texte_sha: 't1', champs: { etiquette: 'ecriture', journal: 'BR', debit: 0, credit: 1000 } }]] };
  assert.deepEqual(await ecrituresGlDe({ ouverture: { code: 'AN' }, banque_cabinet: CFG.banque_cabinet }, { docs: [D] }, faits), [{ compte: '512009', journal: 'BR', date: '2030-01-10', debit: 0, credit: 1000 }]);
  assert.equal(await ecrituresGlDe({ ouverture: { code: 'AN' } }, { docs: [D] }, faits), null);
});

import { comparer } from '../compta/faits/journal-entite.js';
test('348-10 : pièges de la relecture : auxiliaire fournisseur refusé, compte non égal au grand livre refusé, une ligne reçue = une jambe', () => {
  const four = [E('512009', '2030-05-02', 0, 700), E('FY', '2030-05-02', 700, 0)];
  assert.deepEqual(banqueCabinet({ an: 2030, cfg: CFG, ecrituresGl: [...GL, ...four], gl: GLJ }).refus, ['2030-05-02 : jambe sur un compte inconnu ou non client']);
  const r = banqueCabinet({ an: 2030, cfg: CFG, ecrituresGl: GL, gl: { totaux: {}, ecritures: { egaux: ['512009', 'CX', '627000', '580000'] } } });
  assert.deepEqual(r.refus, ['2030-01-10 : compte non égal au total du grand livre (écriture refusée ou en double)', '2030-01-15 : compte non égal au total du grand livre (écriture refusée ou en double)']);
  // deux jambes de virement interne identiques, une seule ligne reçue
  const deux = [...GL.filter((x) => x.date !== '2030-04-16'), E('512009', '2030-04-16', 0, 24850), E('580000', '2030-04-16', 24850, 0), E('512009', '2030-04-16', 0, 24850), E('580000', '2030-04-16', 24850, 0)];
  assert.ok(journal(deux, [{ ...LIGNE_RECUE, montant: 24850 }]).statuts[0].raison.includes('réception sur le compte suivi non vérifiée'));
});

test('348-11 : comparaison au grand livre : compte touché par la reprise jamais « égal », cause « repris-cabinet »', () => {
  const { j } = journal();
  const gl = { totaux: { 512009: { debit: 51000, credit: 51000, solde: 0 }, 661000: { debit: 1000, credit: 1000, solde: 0 }, 101000: { debit: 0, credit: 0, solde: 0 } }, ecritures: { egaux: [] } };
  const c = comparer(j, gl, CFG);
  const l = (g) => c.lignes.find((x) => x.gl === g);
  assert.equal(l('512009').egal, false); assert.equal(l('512009').cause, 'repris-cabinet');
  assert.equal(l('661000').egal, false); assert.equal(l('661000').cause, 'repris-cabinet');
  assert.equal(l('101000').egal, true);
});

test('348-12 : relecture 2 : auxiliaire sans jambe reprise reste comparé normalement ; écart réel sur un compte repris garde sa cause', () => {
  const { j } = journal();
  j.auxiliaires['411000'].CY = { debit: 100, credit: 0, solde: 100 };
  const cfg = { ...CFG, comparer_aux: ['411000'] };
  const gl = { totaux: { CX: { debit: 0, credit: 50000, solde: -50000 }, CY: { debit: 100, credit: 0, solde: 100 }, 661000: { debit: 1000, credit: 900, solde: 100 } }, ecritures: { egaux: [] } };
  const c = comparer(j, gl, cfg);
  const l = (g) => c.lignes.find((x) => x.gl === g);
  assert.equal(l('CX').cause, 'repris-cabinet');
  assert.notEqual(l('CY').cause, 'repris-cabinet');
  assert.equal(l('661000').egal, false);
  assert.notEqual(l('661000').cause, 'repris-cabinet'); // écart réel : jamais masqué par la reprise
});

// Lot FCI-71j : banque reprise du cabinet = pièce à relier (relevé du compte de banque couvrant le jour), jamais une date du grand livre tenue pour lue
test('71j-4 : jour repris du cabinet : pieceManque releve-non-relie, sans date de pièce, papier sans numéro de compte ni montant', () => {
  const { j } = journal();
  const repris = j.ecritures.filter((x) => String(x.source).startsWith('banque-cabinet-'));
  assert.ok(repris.length > 0);
  for (const x of repris) {
    assert.ok(!x.pieceDate);
    assert.equal(x.pieceManque.cas, 'releve-non-relie');
    assert.equal(x.pieceManque.papier, `relevé du compte de banque du journal ${x.journal} couvrant le ${x.date} : ligne non reliée à un relevé lu (compte non suivi)`);
    assert.ok(!/\d{4,}/.test(x.pieceManque.papier.replace(x.date, '')), 'aucun numéro de compte ni montant');
  }
  // moteur commun (location meublée comprise) : une écriture sans pieceManque n'en reçoit pas, jamais « pieceManque: null »
  assert.ok(j.ecritures.filter((x) => !String(x.source).startsWith('banque-cabinet-')).every((x) => !('pieceManque' in x)));
});
