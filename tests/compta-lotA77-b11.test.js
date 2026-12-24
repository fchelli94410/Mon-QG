// Lot A77-b11 (étape 77) : jamais une dotation (28) sans son immobilisation (21) au journal ; achats de l'exercice comptés écrits seulement par
// leur écriture de banque réelle ; case 254 avec l'écart au tableau et ses manques. Un test au moins par cas de docs/lancements/LOT-A77-b11.json.
// Montants (centimes), clés, dates et libellés inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { ecrituresFinAnnee } from '../compta/preuves/journal-fin-annee.js';
import { immobilisationsDuJournal, immobilisationsOuvertes, amortissementsSuperieurs } from '../compta/preuves/immobilisations-journal.js';
import { casesDuJournal } from '../compta/preuves/cases-lmnp.js';

const req = createRequire(import.meta.url), PLAN = req('../config/plan-comptable-lmnp.json'), REGLES = req('../config/liasse_is.json').resultat;
const AN = 2031;
// deux paires 21/28 du plan, lues en config (aucun compte en dur)
const PAIRES = Object.values(PLAN.immobilisations).filter((c) => c && typeof c === 'object').flatMap((c) => Object.entries(c)).filter(([, x]) => x && x.compte && x.amort);
const [[B1, P1], [B2, P2]] = PAIRES, C1 = P1.compte, C2 = P2.compte;
const D = (x = {}) => ({ numero: 'Z1', compte: C1, bien: B1, designation: 'Zorglub', dotation: 1000, statut: 'egal-cabinet', raisons: [], debut: '2020-06-01', debut_retenu: '2020-06-01', ...x });
const dot = (lignes) => ({ an: AN, raisons: [], lignes, anomalies: [], sommes: { prouve: 0, egal_cabinet: lignes.reduce((s, l) => s + l.dotation, 0), a_prouver: 0, total: lignes.reduce((s, l) => s + l.dotation, 0) } });
const F = (lignes, immobilisations) => ecrituresFinAnnee({ an: AN, dotations: dot(lignes), biensQuotePart: [], acquisitionsLues: true, immobilisations });
const IMM = (x = {}) => ({ achatsEcrits: new Map(), ouvertures: new Set([C1]), ouverturesLues: true, ...x });
const ecartees = (r) => r.ecartees.filter((x) => x.famille === 'dotations').map((x) => [x.source, x.montant, x.raison]);

// premier journal inventé : à-nouveau du 21 de C1, une ligne de banque classée au 21 de C2
const L = (compte, debit, credit) => ({ compte, debit, credit, statut: 'a-prouver' });
const ANX = { journal: 'AN', origine: 'ouverture', source: 'an', lignes: [L(C1, 50000, 0), L('108000', 0, 50000)] };
const BQ = (source, compte, m) => ({ journal: 'BQ1', origine: 'banque', source, lignes: [L(compte, m, 0), L('512000', 0, m)] });
const A = (x = {}) => ({ cle: 'fait:k1', compte: C2, montant: 700, source: 'fec', piece: 'p#1', raisons: [], paiement: { gerant: null, lignes: ['XB|h1|3#0'] }, verdict_paiement: { statut: 'prouve-banque', raisons: [] }, ...x });
const ACQ = (as) => ({ an: AN, acquisitions: as });

test('achat payé par la banque : écrit si sa ligne est au journal, au compte de l\'achat, débit égal au centime', () => {
  const imm = immobilisationsDuJournal({ journal: { ecritures: [ANX, BQ('XB|h1|3', C2, 700)] }, acquisitions: ACQ([A()]), an: AN });
  assert.equal(imm.achatsEcrits.get('fait:k1'), null); assert.deepEqual([...imm.ouvertures], [C1]); assert.equal(imm.ouverturesLues, true);
});

test('piège : ligne reclassée ailleurs (décision), paiement partiel, ligne absente du journal : achat non écrit, avec sa raison', () => {
  const de = (ecritures) => immobilisationsDuJournal({ journal: { ecritures }, acquisitions: ACQ([A()]), an: AN }).achatsEcrits.get('fait:k1');
  assert.equal(de([BQ('XB|h1|3', '606300', 700)]), 'ligne de banque du paiement classée à un autre compte');
  assert.equal(de([BQ('XB|h1|3', C2, 600)]), 'paiement partiel au journal');
  assert.equal(de([]), 'ligne de banque du paiement absente du journal');
  assert.equal(de([BQ('XB|h1|3', C2, 700), BQ('XB|h1|3', C2, 700)]), 'ligne de banque du paiement absente du journal', 'ligne en double : jamais comptée');
});

test('achats non payés par la banque : jamais écrits ; raison lue sur l\'achat ; ligne de banque seule dédoublonnée', () => {
  const imm = immobilisationsDuJournal({ journal: { ecritures: [ANX] }, an: AN, acquisitions: ACQ([
    A({ cle: 'g', paiement: { gerant: 'gerant-x', faits: ['f1'], lignes: [] }, verdict_paiement: { statut: 'prouve-gerant', raisons: [] } }),
    A({ cle: 'r', paiement: { gerant: 'gerant-x', faits: ['f2'], lignes: [] }, verdict_paiement: { statut: 'a-prouver', raisons: ['remboursement-lie'] } }),
    A({ cle: 'n', paiement: null, verdict_paiement: { statut: 'a-prouver', raisons: ['paiement-absent'] } }),
    A({ cle: 's', piece: null, paiement: null, raisons: ['facture-absente'], verdict_paiement: { statut: 'a-prouver', raisons: [] } }),
    A({ cle: 'XB|h9|1#0', source: 'banque', piece: null })]) });
  assert.deepEqual(Object.fromEntries(imm.achatsEcrits), { g: 'achat payé par le gérant, non écrit au journal', r: 'remboursement lié non tranché, achat non écrit', n: 'facture lue, paiement à prouver : achat non écrit', s: 'facture absente, achat non écrit' });
});

test('dotations : ligne par ligne, jamais un 28 sans son 21 ; montant et raison listés', () => {
  const r = F([D(), D({ numero: 'Z2', compte: C2, bien: B2 }), D({ numero: 'Z3', compte: C2, bien: B2, achat: 'fait:k1', debut_retenu: `${AN}-03-01` }), D({ numero: 'Z4', compte: C2, bien: B2, achat: 'fait:k2', debut_retenu: `${AN}-02-01` }), D({ numero: 'Z5', debut_retenu: `${AN}-04-01`, debut: `${AN}-04-01` }), D({ numero: 'Z6', compte: C2, bien: B2, achat: 'fait:inconnu', debut_retenu: `${AN}-01-01` })],
    IMM({ achatsEcrits: new Map([['fait:k1', null], ['fait:k2', 'facture lue, paiement à prouver : achat non écrit']]) }));
  assert.deepEqual(r.od.map((o) => o.source), [`dotation-${AN}-Z1`, `dotation-${AN}-Z3`]);
  assert.deepEqual(ecartees(r), [
    [`dotation-${AN}-Z2`, 1000, 'immobilisation absente du journal : à-nouveau absent pour ce compte'],
    [`dotation-${AN}-Z4`, 1000, 'immobilisation absente du journal : facture lue, paiement à prouver : achat non écrit'],
    [`dotation-${AN}-Z5`, 1000, 'immobilisation absente du journal : achat de l\'exercice non relié'],
    [`dotation-${AN}-Z6`, 1000, 'immobilisation absente du journal : achat de l\'exercice non lu']]);
  const f = r.familles.find((x) => x.famille === 'dotations'); assert.equal(f.etat, 'incomplete'); assert.equal(f.ecarte, 4000); assert.equal(f.ecrit, 2000);
});

test('pannes : immobilisations non fournies ou à-nouveaux absents : dotations écartées, jamais écrites', () => {
  assert.deepEqual(ecartees(F([D()], undefined)), [[`dotation-${AN}-Z1`, 1000, 'immobilisations du journal non fournies']]);
  assert.deepEqual(ecartees(F([D()], IMM({ ouverturesLues: false }))), [[`dotation-${AN}-Z1`, 1000, 'immobilisation absente du journal : à-nouveaux absents']]);
  assert.equal(immobilisationsDuJournal({ journal: { ecritures: [] }, acquisitions: null, an: AN }).ouverturesLues, false);
  assert.equal(immobilisationsDuJournal({ journal: { ecritures: [] }, acquisitions: ACQ([A()]), an: AN + 1 }).achatsEcrits.size, 0, 'acquisitions d\'un autre exercice : aucun achat lu');
});

test('premier passage : chaque achat compté écrit, chaque compte ouvert (comme avant le lot)', () => {
  const imm = immobilisationsOuvertes(dot([D(), D({ numero: 'Z2', compte: C2, achat: 'fait:k1' })]));
  assert.equal(imm.achatsEcrits.get('fait:k1'), null); assert.deepEqual([...imm.ouvertures].sort(), [C1, C2].sort());
  assert.equal(F([D(), D({ numero: 'Z2', compte: C2, bien: B2, achat: 'fait:k1' })], imm).od.length, 2);
});

test('journal final : amortissements supérieurs à l\'immobilisation = raison ; égal ou inférieur = rien', () => {
  assert.deepEqual(amortissementsSuperieurs({ [C1]: { solde: 500 }, [P1.amort]: { solde: -501 } }), [`amortissements supérieurs à l'immobilisation : ${P1.amort} contre ${C1}`]);
  assert.deepEqual(amortissementsSuperieurs({ [C1]: { solde: 500 }, [P1.amort]: { solde: -500 } }), []);
  assert.deepEqual(amortissementsSuperieurs({ [P2.amort]: { solde: -1 } }), [`amortissements supérieurs à l'immobilisation : ${P2.amort} contre ${C2}`], '28 sans aucun 21');
});

const CASE = REGLES.find((r) => r.p.some((x) => String(PLAN.dotations.compte).startsWith(x))).case;
const E = (...ls) => ({ lignes: ls.map(([compte, debit, credit, statut = 'a-prouver', raison = 'r']) => ({ compte, debit, credit, statut, raison })) });
const bal = (es) => { const b = {}; for (const l of es.flatMap((e) => e.lignes)) { b[l.compte] = b[l.compte] || { solde: 0 }; b[l.compte].solde += l.debit - l.credit; } return b; };
const FAM = { etat: 'incomplete', raisons: [] };
const cases = (es, dotations) => casesDuJournal({ journal: { ecritures: es, balance: bal(es), prets: [], listes: { refusees: [] } }, regles: REGLES, cases: [CASE], attente: '471000', dotations });

test('case des dotations : écart avec le tableau, sa raison et ses manques ; toutes écartées = total inconnu, jamais 0', () => {
  const es = [E([String(PLAN.dotations.compte), 1000, 0], [P1.amort, 0, 1000])], ec = [{ source: 'dotation-x-Z2', montant: 300, raison: 'immobilisation absente du journal : à-nouveau absent pour ce compte' }, { source: 'dotation-x-Z4', montant: 200, raison: 'r2' }], achats = [{ source: 'dotation-x-Z7', montant: 40, raison: 'immobilisation absente du journal : facture lue, paiement à prouver : achat non écrit' }];
  const c = cases(es, { case: CASE, ecartees: ec, famille: FAM }).cases[CASE];
  assert.equal(c.total, 1000); assert.deepEqual(c.ecart_tableau, { montant: 500, raison: 'dotations au tableau, absentes du journal' }, 'raisons mêlées : jamais « achats »');
  assert.deepEqual(cases(es, { case: CASE, ecartees: achats, famille: FAM }).cases[CASE].ecart_tableau, { montant: 40, raison: 'achats de l\'exercice à prouver : dotations au tableau, absentes du journal' });
  assert.deepEqual(c.manques, ['dotation dotation-x-Z2 : immobilisation absente du journal : à-nouveau absent pour ce compte', 'dotation dotation-x-Z4 : r2']);
  const vide = cases([], { case: CASE, ecartees: ec, famille: FAM }).cases[CASE]; assert.equal(vide.total, null); assert.equal(vide.ecart_tableau.montant, 500);
  assert.deepEqual(cases([], { case: CASE, ecartees: null, famille: FAM }).cases[CASE].manques, ['dotations écartées du journal non lues']);
  assert.deepEqual(cases(es, { case: CASE, ecartees: [], controles: ['amortissements supérieurs'], famille: FAM }).cases[CASE].manques, ['amortissements supérieurs']);
  assert.equal(cases(es, { case: CASE, ecartees: [], famille: FAM }).cases[CASE].manques, undefined, 'rien écarté : case comme avant');
});

test('relecture 1 (M2) : tableau des dotations non lu (famille absente ou refusée, ou non fournie) : case 254 au total inconnu, raisons dites, jamais 0', () => {
  for (const famille of [{ etat: 'absente', raisons: ['résultat non fourni'] }, { etat: 'refusee', raisons: ['total différent'] }, null]) {
    const c = cases([], { case: CASE, ecartees: [], famille }).cases[CASE];
    assert.equal(c.total, null); assert.ok(c.manques.length >= 1); assert.ok(c.manques.every((m) => /^dotations/.test(m)), JSON.stringify(c.manques));
  }
});

test('relecture 1 (M4) : achat payé par une part de carte écrite au journal (écriture de carte, pas de banque) : reconnu écrit ; débit supérieur dit à part', () => {
  const carte = { journal: 'CB', origine: 'od', source: 'XB|h1|3#1', lignes: [L(C2, 700, 0), L('467000', 0, 700)] };
  const de = (ecritures, lignes = ['XB|h1|3#1']) => immobilisationsDuJournal({ journal: { ecritures }, acquisitions: ACQ([A({ paiement: { gerant: null, lignes } })]), an: AN }).achatsEcrits.get('fait:k1');
  assert.equal(de([carte]), null);
  assert.equal(de([BQ('XB|h1|3', C2, 800)], ['XB|h1|3#0']), 'paiement supérieur à l\'achat au journal');
  assert.equal(de([{ ...ANX, source: 'XB|h1|3#1' }]), 'ligne de banque du paiement absente du journal', 'jamais un à-nouveau');
});
