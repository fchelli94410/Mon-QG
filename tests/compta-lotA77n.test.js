// Lot A77n (action 77, c1 + c2, 24/12/2026) : liste fermée des journaux LMNP et journal unique des intermédiaires (PG).
// Un test au moins par cas de docs/lancements/LOT-A77n.json. Chiffres, codes de test et libellés inventés ; centimes entiers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { journalLmnp, journauxLmnp, VERSION_JOURNAL_LMNP } from '../compta/preuves/journal-lmnp.js';
import { ecrituresPlateformes, CONFIG_PLATEFORMES, VERSION_PLATEFORMES } from '../compta/preuves/journal-plateformes.js';
import { CONFIG_AUTRE_PROFIL, VERSION_AUTRE_PROFIL } from '../compta/preuves/journal-autre-profil.js';
import { CONFIG_GERANTS, VERSION_JOURNAL_GERANTS } from '../compta/preuves/journal-gerants.js';
import { CONFIG_CONCIERGERIE, VERSION_CONCIERGERIE } from '../compta/preuves/journal-conciergerie.js';
import { partsAutresLots } from '../compta/preuves/journal-gerants-lots.js';
import { comparerFec } from '../compta/preuves/fec-comptes.js';
import { VERSION_BRANCHEMENT } from '../api/_compta_journal_lmnp.js';
import { VERSION_AIRBNB } from '../compta/faits/airbnb.js';
import { VERSION_ABRITEL } from '../compta/faits/abritel.js';
import { VERSION_TAXE_TVA } from '../compta/faits/taxe-tva.js';
import { lecteurFacture } from '../compta/faits/factures.js';

const req = createRequire(import.meta.url), JE = req('../config/journal-entites.json'), LMNP = JE.lmnp, PG = LMNP.journal_intermediaires;
const OD = req('../config/fin-lmnp.json').regularisation.journal_od, LIB_OD = JE.journaux_communs[OD];
const CODE = /^[A-Z0-9]{2,6}$/;

// configuration injectée comme celle de tests/compta-lotA77a.test.js (inventée)
const CFGC = { prets: [], quotesParts: {}, regles: [{ id: 'charge', sens: 'debit', categorie: { type: 'lmnp', compte: '614000', bien: 'b1' } }] };
const CFG = { comptes: { A: '512010', B: '512020' }, journaux: { A: { code: 'BA', lib: 'Banque A' }, B: { code: 'BB', lib: 'Banque B' } }, contreparties: {}, attente: '471000', virement_interne: '580000',
  ouverture: { code: 'AN', lib: 'À-nouveaux' }, exploitant: '108000', carte: '467900', passage: { code: 'PS', lib: 'Passage' }, journal_carte: { code: 'CB', lib: 'Carte' }, intermediaires: { g1: '467010', g2: '467020' }, delai_virement_jours: 5,
  comptes_pieces: LMNP.comptes_pieces, journal_prets: { code: 'EP', lib: 'Prêts' }, interets: '661900', assurance_pret: '616900' };
const AN_VIDE = [{ compte: '213000', debit: 5000, credit: 0 }, { compte: '108000', debit: 0, credit: 5000 }];
const L = (rang, montant) => ({ compte: 'A', releve: 'r1', rang, date: '2031-03-10', montant, libelle: `BANQUE ${rang}` });
const C = (l) => ({ id: `${l.compte}|${l.releve}|${l.rang}#0`, compte: l.compte, date: l.date, date_achat: null, montant: l.montant, regle: 'charge', type: 'lmnp', pcg: '614000', bien: 'b1', statut: 'classee' });
const a = L(1, -100);
const J = (od, cfg = CFG) => journalLmnp({ an: 2031, banque: [a], classement: [C(a)], cfgClassement: CFGC, cfg, ouvertures: AN_VIDE, od });
const R = (journal, source, x = {}) => ({ journal, date: '2031-12-31', source, lib: 'x', lignes: [{ compte: '681000', debit: 5, credit: 0 }, { compte: '281000', debit: 0, credit: 5 }], ...x });
const refus = (j) => j.listes.refusees.map((r) => [r.source, r.raison]);
const codes = (j) => j.raisons.map((r) => r.code);

test('liste construite depuis la config du dépôt : codes uniques et valides, libellé, raison, OD et PG à leur seule source', () => {
  const r = journauxLmnp(LMNP); assert.equal('erreur' in r, false); const l = /** @type {any} */ (r).liste;
  assert.equal(new Set(l.map((x) => x.code)).size, l.length);
  for (const x of l) { assert.match(x.code, CODE); assert.ok(x.lib.trim()); assert.ok(x.raison.length >= 15); assert.notEqual(x.lib, x.code); }
  assert.deepEqual(l.filter((x) => x.role === 'od').map((x) => [x.code, x.lib]), [[OD, LIB_OD]]);
  assert.deepEqual(l.filter((x) => x.role === 'intermediaires').map((x) => [x.code, x.lib]), [[PG.code, PG.lib]]);
  assert.deepEqual(l.filter((x) => x.role === 'banque').map((x) => x.code), Object.values(LMNP.journaux).map((j) => j.code));
  for (const role of ['ouverture', 'passage', 'carte', 'prets']) assert.equal(l.filter((x) => x.role === role).length, 1);
});

test('cfg injectée sans journal_od ni journal_intermediaires : codes de la cfg + OD + PG du dépôt ; envois « OD » gardés', () => {
  const l = /** @type {any} */ (journauxLmnp(CFG)).liste; assert.deepEqual(l.map((x) => x.code), ['BA', 'BB', 'AN', 'PS', 'CB', 'EP', OD, PG.code]);
  const j = J([R(OD, 'o1')]); assert.equal(j.erreur, undefined); assert.equal(j.version, VERSION_JOURNAL_LMNP);
  const e = j.ecritures.filter((x) => x.source === 'o1'); assert.equal(e.length, 1); assert.equal(e[0].journal, OD); assert.equal(e[0].journalLib, LIB_OD);
});

test('écriture reçue au code inconnu, banque, à-nouveaux, passage, carte ou prêts : refusée « journal hors liste », jamais écrite', () => {
  for (const code of ['ZZ', 'BA', 'AN', 'PS', 'CB', 'EP']) {
    const j = J([R(code, 'o1')]); assert.deepEqual(refus(j), [['o1', 'journal hors liste']]);
    assert.equal(j.ecritures.some((x) => x.source === 'o1'), false); assert.ok(codes(j).includes('ecritures-refusees'));
  }
});

test('code « pl » ou « P » : écriture mal formée, jamais recodée en PG', () => {
  for (const code of ['pl', 'P']) { const j = J([R(code, 'o1')]); assert.deepEqual(refus(j), [['o1', 'écriture mal formée']]); assert.equal(j.ecritures.some((x) => x.source === 'o1'), false); }
});

test('reçue en PG avec un autre libellé : gardée, libellé de la liste ; l\'objet reçu n\'est pas modifié', () => {
  const o = R(PG.code, 'p1', { journalLib: 'Divers' }), avant = JSON.stringify(o), j = J([o, R(OD, 'o1', { journalLib: OD })]);
  assert.equal(JSON.stringify(o), avant);
  const e = j.ecritures.find((x) => x.source === 'p1'); assert.equal(e.journal, PG.code); assert.equal(e.journalLib, PG.lib);
  for (const x of j.ecritures) { assert.notEqual(x.journalLib, x.journal); assert.equal(x.journalLib, /** @type {any} */ (journauxLmnp(CFG)).liste.find((y) => y.code === x.journal).lib); }
});

test('même source reçue deux fois, en PG et en OD : les deux refusées', () => {
  const j = J([R(PG.code, 's'), R(OD, 's', { lignes: [{ compte: '681000', debit: 6, credit: 0 }, { compte: '281000', debit: 0, credit: 6 }] })]);
  assert.deepEqual(refus(j).map((x) => x[1]), ['source absente ou en double', 'source absente ou en double']);
});

test('année sans écriture d\'intermédiaire : aucun journal PG', () => {
  const j = J([]); assert.equal(j.ecritures.some((x) => x.journal === PG.code), false);
});

test('cfg mal formée : journal_intermediaires ou journal_od d\'une autre source, code en double, libellé vide, rôle qui n\'est pas un objet', () => {
  const cas = [{ journal_intermediaires: { code: 'PX', lib: 'Autre' } }, { journal_od: 'OX' }, { journal_carte: { code: 'BA', lib: 'Carte' } }, { journal_carte: { code: 'CB', lib: ' ' } }, { journal_prets: 'EP' }];
  for (const x of cas) { assert.ok('erreur' in journauxLmnp({ ...CFG, ...x })); const j = J([], { ...CFG, ...x }); assert.equal(typeof j.erreur, 'string'); assert.equal(j.ecritures, undefined); }
  assert.equal('erreur' in journauxLmnp({ ...CFG, journal_intermediaires: { ...PG } }), false); assert.equal('erreur' in journauxLmnp({ ...CFG, journal_od: OD }), false);
});

test('cfg sans ouverture, passage, carte ou prêts : erreur de configuration, comme avant', () => {
  for (const k of ['ouverture', 'passage', 'journal_carte', 'journal_prets']) { const { [k]: _x, ...c } = CFG; const j = J([], c); assert.match(j.erreur, /configuration/); }
});

test('versions montées et code PG dans les empreintes des quatre modules (en fin de tableau)', () => {
  assert.deepEqual([VERSION_PLATEFORMES, VERSION_AUTRE_PROFIL, VERSION_JOURNAL_GERANTS, VERSION_CONCIERGERIE, VERSION_JOURNAL_LMNP, VERSION_BRANCHEMENT],
    ['journal-plateformes-10', 'journal-autre-profil-5', 'journal-gerants-13', 'journal-conciergerie-5', 'journal-lmnp-22', 'journal-lmnp-base-43']);
  for (const c of [CONFIG_PLATEFORMES, CONFIG_AUTRE_PROFIL, CONFIG_GERANTS, CONFIG_CONCIERGERIE]) assert.deepEqual(c.slice(-2), [PG.code, PG.lib]);
  for (const c of [CONFIG_PLATEFORMES, CONFIG_CONCIERGERIE]) assert.equal(c.includes(OD), false); // journal_od sorti des empreintes : plus lu par ces modules
});

test('modules : aucune écriture d\'intermédiaire écrite au journal OD (code lu au seul champ journal_intermediaires)', () => {
  for (const f of ['journal-plateformes', 'journal-autre-profil', 'journal-gerants', 'journal-conciergerie']) {
    const t = readFileSync(new URL(`../compta/preuves/${f}.js`, import.meta.url), 'utf8');
    assert.doesNotMatch(t, /od\.push\(\{ journal: (JOURNAL_OD|REG\.journal_od)/); assert.match(t, /journal: PG\.code, journalLib: PG\.lib/);
    assert.match(t, /const PG = req\('\.\.\/\.\.\/config\/journal-entites\.json'\)\.lmnp\.journal_intermediaires;/);
  }
});

test('gérant, part des lots hors location meublée : code et libellé reçus par paramètre', () => {
  const t = readFileSync(new URL('../compta/preuves/journal-gerants-lots.js', import.meta.url), 'utf8');
  assert.match(t, /od\.push\(\{ journal: e\.journal, journalLib: e\.journalLib,/); assert.doesNotMatch(t, /journal_od|'OD'|"OD"/); assert.equal(typeof partsAutresLots, 'function');
});

// plateforme : un séjour Airbnb inventé (entrée comme tests/compta-lotA77h.test.js)
const PLAN = req('../config/plan-comptable-lmnp.json').recettes, [N1] = Object.keys(PLAN), V_BK = lecteurFacture('booking').version, AN = 2031;
const BIENS = [{ id: 'b1', nom: N1, type: 'bien' }];
const A = (fait, brut, frais, x = {}) => ({ fait, bien: 'b1', mois: '2031-03', date: '2031-03-08', reservation: `R${fait}`, type: 'Réservation', brut, frais, ...x });
const FA = (l) => [l.fait, { champs: { montant_ligne: l.brut - (l.frais || 0), colonnes_taxe: 'taxes_sejour', taxes_sejour: null, debut: '2031-03-05', fin: '2031-03-08' } }];
function EP(airbnb) {
  const sj = airbnb.map((l) => ({ plateforme: 'airbnb', code: l.reservation, arrivee: '2031-03-05', depart: l.date, bien: l.bien }));
  return { an: AN, comptes: LMNP.intermediaires, biensConnus: BIENS, liasseFraiche: true, sejoursARecevoir: { an: AN, sejours: [], causes: [] }, taxeTva: { cle: 'jT', valeur: { version_code: VERSION_TAXE_TVA, a_prouver_706: [], taxe_dans_706: [], cles_jeux: { abritel: 'jB' }, taxe_sejour: [{ bien: 'b1', plateforme: 'abritel', statut: 'plateforme' }] } }, od: [], classement: [], banque: [], piecesDebits: [], ouvertures: [],
    jeux: { airbnb: { cle: 'jA', valeur: { version_code: VERSION_AIRBNB, lignes: airbnb, a_prouver: [] } }, abritel: { cle: 'jB', valeur: { version_code: VERSION_ABRITEL, lignes: [], a_prouver: [] } },
      'booking-saint-maurice': { cle: 'jK', valeur: { version_code: V_BK, lignes: [], a_prouver: [], docs: [] } } },
    nuits: { cle: 'jN', valeur: { entrees: { airbnb: 'jA', abritel: ['jB'] }, biens: [{ bien: 'b1', mois: [{ reservations: sj.map(({ bien: _b, ...s }) => s) }] }] } }, faits: new Map(airbnb.map(FA)) };
}

test('plateforme : un séjour, puis deux calculs : journal PG, libellé de la liste, mêmes numéros dans le journal', () => {
  const r = ecrituresPlateformes(EP([A('a', 10000, 1500)])); assert.equal(r.erreur, undefined); assert.equal(r.od.length, 1);
  assert.equal(r.od[0].journal, PG.code); assert.equal(r.od[0].journalLib, PG.lib);
  const recu = (x) => ({ ...x, lignes: x.lignes.map((y) => ({ ...y })) });
  const j1 = J([R(OD, 'o1'), recu(r.od[0])]), j2 = J([recu(r.od[0]), R(OD, 'o1')]);
  const pg = (j) => j.ecritures.filter((x) => x.journal === PG.code).map((x) => [x.num, x.source, x.journalLib]);
  assert.equal(pg(j1).length, 1); assert.deepEqual(pg(j1), pg(j2)); assert.equal(pg(j1)[0][2], PG.lib);
});

test('deux écritures PG de même date venues de deux modules : mêmes numéros et même ordre, quel que soit l\'ordre reçu', () => {
  const a = R(PG.code, 'conciergerie|2031|d1'), b = R(PG.code, 'plateforme|2031|p1');
  const nums = (j) => j.ecritures.filter((x) => x.journal === PG.code).map((x) => [x.num, x.source, x.journalLib]);
  const j1 = J([a, b, R(OD, 'o1')]), j2 = J([R(OD, 'o1'), b, a]);
  assert.deepEqual(refus(j1), []); assert.equal(nums(j1).length, 2); assert.deepEqual(nums(j1), nums(j2)); assert.deepEqual(nums(J([a, b, R(OD, 'o1')])), nums(j1));
  assert.deepEqual(nums(j1).map((x) => x[1]), ['conciergerie|2031|d1', 'plateforme|2031|p1']); assert.ok(nums(j1).every((x) => x[2] === PG.lib));
});

test('comparaison au FEC du cabinet : mêmes totaux par compte et mêmes statuts, écriture d\'intermédiaire en OD (avant) ou en PG (après)', () => {
  const lignes = [{ compte: '467010', debit: 7000, credit: 0 }, { compte: '706000', debit: 0, credit: 7000 }]; // inventé
  const fec = [{ cle: 'f1', journal: 'VT', ecriture: 'E1', date: '2031-12-31', compte: '467010', debit: 7000, credit: 0 }, { cle: 'f2', journal: 'VT', ecriture: 'E1', date: '2031-12-31', compte: '706000', debit: 0, credit: 7000 }]; // inventé
  const cmp = (journal) => comparerFec({ an: 2031, cfg: { ...CFG, delai_rapprochement_jours: 5 }, journal: J([R(journal, 'plateforme|2031|p1', { lignes })]), fec });
  const avant = cmp(OD), apres = cmp(PG.code);
  assert.equal(avant.erreur, undefined); assert.equal(apres.erreur, undefined);
  const net = (r) => JSON.stringify({ comptes: r.comptes, resultat: r.resultat, raisons: r.raisons, compteurs: r.compteurs });
  assert.equal(net(apres), net(avant)); assert.ok(Object.keys(apres.comptes).length > 0);
});

test('plateforme : loyer d\'un séjour daté du 31/12 : journal PG, reçu sans refus', () => {
  const r = ecrituresPlateformes(EP([A('d', 10000, 1500, { date: '2031-12-31', mois: '2031-12' })])); assert.equal(r.erreur, undefined); assert.ok(r.od.length >= 1);
  for (const o of r.od) assert.deepEqual([o.journal, o.journalLib], [PG.code, PG.lib]);
  const j = J([R(OD, 'o1'), ...r.od.map((x) => ({ ...x, lignes: x.lignes.map((y) => ({ ...y })) }))]); assert.deepEqual(refus(j), []);
});

test('journauxLmnp seule : sans journaux de banque, erreur (jamais une liste sans banque)', () => {
  for (const journaux of [undefined, {}, null]) assert.deepEqual(journauxLmnp({ ...CFG, journaux }), { erreur: 'journaux de banque absents' });
});

test('lot A77n3 : affectation du résultat de N-1 reçue par le journal : reste au journal OD, libellé de la liste fermée, aucun refus, montants inchangés', async () => {
  const { odAffectation } = await import('../compta/preuves/affectation.js');
  const aff = odAffectation({ an: 2031, ouvertures: [{ compte: '120000', debit: 0, credit: 500, resultat_n1: true }], exploitant: '108000' }); // inventé
  assert.equal(aff.od.length, 1); const j = J(aff.od); assert.deepEqual(refus(j), []);
  const e = j.ecritures.filter((x) => x.source === aff.od[0].source); assert.equal(e.length, 1);
  assert.deepEqual([e[0].journal, e[0].journalLib], [OD, LIB_OD]); assert.deepEqual(e[0].lignes.map((y) => [y.compte, y.debit, y.credit]), aff.od[0].lignes.map((y) => [y.compte, y.debit, y.credit]));
});
