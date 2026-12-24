// Lot A77a (action 77, 23/12/2026) : journal en partie double de la location meublée, lignes de banque, par le moteur commun.
// Écrit avant le code ; un test au moins par cas de docs/lancements/LOT-A77a.json. Chiffres, règles et libellés inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { journalLmnp, VERSION_JOURNAL_LMNP } from '../compta/preuves/journal-lmnp.js';
import { controlerConfigJournal, journalDe } from '../compta/faits/journal.js';
const JE = createRequire(import.meta.url)('../config/journal-entites.json');

const CFGC = {
  prets: [{ id: 'p1', comptes: ['164900'] }, { id: 'p-prive', comptes: [] }],
  quotesParts: { mixte: { taux: null }, 'mixte-pret': { num: 1, den: 3 } },
  regles: [
    { id: 'loyer', sens: 'credit', categorie: { type: 'lmnp', compte: '706300', bien: 'b1' } },
    { id: 'charge', sens: 'debit', categorie: { type: 'lmnp', compte: '614000', bien: 'b1' } },
    { id: 'charge-mixte', sens: 'debit', categorie: { type: 'lmnp', compte: '606100', bien: 'mixte' } },
    { id: 'charge-quote', sens: 'debit', categorie: { type: 'lmnp', compte: '606100', bien: 'b1', quotePart: 'x' } },
    { id: 'meuble', sens: 'debit', categorie: { type: 'lmnp', compte: '218420', bien: 'b1' } },
    { id: 'vie', categorie: { type: 'perso', raison: 'vie privée Dupont' } },
    { id: 'soin-rmbt', sens: 'credit', categorie: { type: 'perso', raison: 'remboursement de soins' } },
    { id: 'interne', categorie: { type: 'interne' } },
    { id: 'pret', categorie: { type: 'pret', pret: 'p1' } },
    { id: 'pret-prive', categorie: { type: 'pret', pret: 'p-prive' } },
    { id: 'gerant', categorie: { type: 'intermediaire', source: 'g1' } },
    { id: 'plateforme', categorie: { type: 'intermediaire', source: 'g2' } },
    { id: 'inconnu', categorie: { type: 'intermediaire', source: 'g9' } },
    { id: 'piece', categorie: { type: 'piece' } }
  ]
};
const CFG = { comptes: { A: '512010', B: '512020' }, journaux: { A: { code: 'BA', lib: 'Banque A' }, B: { code: 'BB', lib: 'Banque B' } }, contreparties: {}, attente: '471000', virement_interne: '580000',
  ouverture: { code: 'AN', lib: 'À-nouveaux' }, exploitant: '108000', carte: '467900', passage: { code: 'PS', lib: 'Passage' }, journal_carte: { code: 'CB', lib: 'Carte' }, intermediaires: { g1: '467010', g2: '467020' }, delai_virement_jours: 5,
  comptes_pieces: JE.lmnp.comptes_pieces, journal_prets: { code: 'EP', lib: 'Prêts' }, interets: '661900', assurance_pret: '616900' };
const AN_VIDE = [{ compte: '213000', debit: 5000, credit: 0 }, { compte: '108000', debit: 0, credit: 5000 }];
const L = (rang, montant, o = {}) => ({ compte: 'A', releve: 'r1', rang, date: '2031-03-10', montant, libelle: `BANQUE ${rang}`, ...o });
const id = (l, part = 0) => `${l.compte}|${l.releve}|${l.rang}#${part}`;
const C = (l, regle, o = {}, part = 0) => {
  const k = CFGC.regles.find((r) => r.id === regle)?.categorie || {};
  return { id: id(l, part), compte: l.compte, date: l.date, date_achat: null, montant: l.montant, regle, type: k.type ?? null, pcg: k.compte ?? null, bien: k.bien ?? null, statut: k.type === 'piece' ? 'piece-attendue' : 'classee', raison: null, journal_ok: true, ...o };
};
const V = (...vs) => ({ ok: true, sha: 'x', parLigne: new Map(vs.map((v) => [v.ligne, [v]])) });
const reliee = (l, o = {}, part = 0) => ({ ligne: id(l, part), verdict: 'reliee', montant_ocr: false, ...o });
const J = (banque, classement, o = {}) => journalLmnp({ an: 2031, banque, classement, cfgClassement: CFGC, cfg: CFG, ouvertures: AN_VIDE, biensQuotePart: ['mixte', 'Mixte (studio)'], ...o });
const ecr = (j, source) => j.ecritures.filter((e) => e.source === source);
const contre = (j, l) => { const e = ecr(j, `${l.compte}|${l.releve}|${l.rang}`); assert.equal(e.length, 1); return { ...e[0].lignes[1], lib: e[0].lib, e: e[0] }; };
const codes = (j) => j.raisons.map((r) => r.code);

test('une ligne imprimée = une écriture 512 contre un compte, montant et date du journal de banque', () => {
  const l = L(1, -1200), hors = L(9, -5, { date: '2030-12-30' }), j = J([l, hors], [C(l, 'charge')], { verdicts: V(reliee(l)) });
  const e = contre(j, l).e;
  assert.deepEqual(e.lignes.map((x) => [x.compte, x.debit, x.credit, x.statut]), [['512010', 0, 1200, 'prouve'], ['614000', 1200, 0, 'reliee']]);
  assert.equal(e.date, '2031-03-10'); assert.equal(e.num, 'BA-000001'); assert.equal(j.compteurs.imprimees, 1); assert.equal(j.compteurs.ecritures_banque, 1);
  assert.equal(j.version, VERSION_JOURNAL_LMNP); assert.equal(j.controles.equilibre, true); assert.equal(j.statut, 'brouillon');
});

test('compte de la règle : loyer, immobilisation ; prouvé seulement par un verdict relié unique, frais, sans OCR seul', () => {
  const a = L(1, 3000), b = L(2, -900), c = L(3, -40), d = L(4, -41), e = L(5, -42), f = L(6, -43), g = L(7, -44);
  const v = V(reliee(a), reliee(b), reliee(c, { montant_ocr: true }), { ligne: id(d), verdict: 'perso' }, { ligne: id(e), verdict: 'annule' });
  v.parLigne.set(id(f), [reliee(f), reliee(f)]);
  const j = J([a, b, c, d, e, f, g], [C(a, 'loyer'), C(b, 'meuble'), ...[c, d, e, f, g].map((x) => C(x, 'charge'))], { verdicts: v });
  assert.deepEqual([contre(j, a).compte, contre(j, a).credit, contre(j, a).statut], ['706300', 3000, 'reliee']);
  assert.deepEqual([contre(j, b).compte, contre(j, b).statut], ['218420', 'reliee']);
  for (const x of [c, d, e, f, g]) { assert.equal(contre(j, x).compte, '614000'); assert.equal(contre(j, x).statut, 'a-prouver'); assert.ok(contre(j, x).raison); }
  const perime = J([a], [C(a, 'loyer')], { verdicts: { ok: false, raison: 'verdicts périmés', sha: null } });
  assert.equal(contre(perime, a).statut, 'a-prouver');
});

test('bien à quote-part non prouvée : charge entière, à prouver même reliée ; un loyer de ce bien n\'est pas concerné', () => {
  const a = L(1, -100), b = L(2, -200), c = L(3, 300);
  const j = J([a, b, c], [C(a, 'charge-mixte'), C(b, 'charge-quote'), C(c, 'loyer', { bien: 'mixte' })], { verdicts: V(reliee(a), reliee(b), reliee(c)) });
  for (const x of [a, b]) { assert.equal(contre(j, x).statut, 'a-prouver'); assert.match(contre(j, x).raison, /part privée/); }
  assert.deepEqual([contre(j, a).debit, contre(j, b).debit, contre(j, c).statut], [100, 200, 'reliee']);
});

test('règle sans bien : le bien lu sur la pièce compte, sous tous ses noms ; aucun bien lu ou liste absente = à prouver', () => {
  const cfgClassement = { ...CFGC, regles: [...CFGC.regles, { id: 'sans-bien', sens: 'debit', categorie: { type: 'lmnp', compte: '218420' } }] };
  const a = L(1, -900), cl = [C(a, 'sans-bien', { type: 'lmnp', pcg: '218420' })], juge = (biens, o = {}) => contre(J([a], cl, { cfgClassement, verdicts: V(reliee(a, { biens })), ...o }), a);
  assert.equal(juge(['b1']).statut, 'reliee');
  for (const b of [['mixte'], ['Mixte (studio)'], ['b1', 'mixte']]) { assert.equal(juge(b).statut, 'a-prouver'); assert.match(juge(b).raison, /part privée à retirer/); }
  assert.match(juge([]).raison, /bien non lu/); assert.match(juge(undefined).raison, /bien non lu/);
  assert.equal(juge(['b1'], { biensQuotePart: undefined }).statut, 'a-prouver');
});

test('opération privée : 108, libellé et raison neutres ; recette privée justifiée seulement si la règle dit sa nature', () => {
  const a = L(1, -100, { libelle: 'PHARMACIE DUPONT' }), b = L(2, 50, { libelle: 'VIR DUPONT' }), c = L(3, 60), d = L(4, -70), e = L(5, 80);
  const j = J([a, b, c, d, e], [C(a, 'vie', { raison: 'Dupont soins' }), C(b, 'vie'), C(c, 'soin-rmbt'), C(d, 'piece', { statut: 'hors-lmnp', raison: 'Dupont SARL' }), C(e, 'piece', { statut: 'hors-lmnp', raison: 'Dupont SARL' })]);
  assert.deepEqual([a, b, c, d, e].map((x) => [contre(j, x).compte, contre(j, x).statut]), [['108000', 'reliee'], ['108000', 'a-prouver'], ['108000', 'reliee'], ['108000', 'reliee'], ['108000', 'a-prouver']]);
  assert.equal(contre(j, a).lib, 'Opération privée'); assert.match(contre(j, b).raison, /recette à justifier/);
  assert.doesNotMatch(JSON.stringify(j), /DUPONT|PHARMACIE|soins/i);
});

test('virement entre deux comptes suivis : 580 des deux côtés, la paire la plus proche d\'abord, solde nul', () => {
  const a = L(1, -500), b = L(1, 500, { compte: 'B', releve: 's1', date: '2031-03-12' }), c = L(2, 500, { compte: 'B', releve: 's1', date: '2031-03-11' });
  const j = J([a, b, c], [a, b, c].map((x) => C(x, 'interne')));
  assert.deepEqual([contre(j, a).compte, contre(j, c).compte, contre(j, a).statut, contre(j, c).statut], ['580000', '580000', 'reliee', 'reliee']);
  assert.deepEqual([contre(j, b).compte, contre(j, b).statut], ['108000', 'a-prouver']); assert.match(contre(j, b).raison, /compte en face absent/);
  assert.equal(j.controles.virement_interne_solde, 0);
});

test('pas de paire : trop de jours, même compte (parti, annulé, reparti, rejeté), type différent, part de carte', () => {
  const loin = [L(1, -500), L(1, 500, { compte: 'B', releve: 's1', date: '2031-03-16' })];
  let j = J(loin, loin.map((x) => C(x, 'interne')));
  for (const x of loin) assert.equal(contre(j, x).compte, '108000');
  const q = [L(1, -500), L(2, 500), L(3, -500), L(4, 500)];
  j = J(q, q.map((x) => C(x, 'interne')));
  for (const x of q) assert.equal(contre(j, x).compte, '108000');
  assert.equal(j.compteurs.ecritures_banque, 4); assert.equal(j.balance['108000'].debit - j.balance['108000'].credit, -5000);
  const t = [L(1, -500), L(1, 500, { compte: 'B', releve: 's1' })];
  j = J(t, [C(t[0], 'interne'), C(t[1], 'loyer')]);
  assert.deepEqual([contre(j, t[0]).compte, contre(j, t[1]).compte], ['108000', '706300']);
  const p = [L(1, -700), L(1, 500, { compte: 'B', releve: 's1' })];
  j = J(p, [C(p[0], 'interne', { montant: -500 }, 1), C(p[0], 'charge', { montant: -200 }, 2), C(p[1], 'interne')]);
  assert.equal(contre(j, p[1]).compte, '108000'); assert.equal(j.controles.virement_interne_solde, 0);
});

test('prêt : ligne entière au 164 du prêt, à prouver même reliée ; prêt hors bilan au 108 ; intermédiaire à son 467', () => {
  const a = L(1, -800), b = L(2, -300), c = L(3, 400), d = L(4, -20), e = L(5, 90), f = L(6, 91);
  const j = J([a, b, c, d, e, f], [C(a, 'pret'), C(b, 'pret-prive'), C(c, 'gerant'), C(d, 'gerant'), C(e, 'plateforme'), C(f, 'inconnu')], { verdicts: V(reliee(a), reliee(c)) });
  assert.deepEqual([a, b, c, d, e, f].map((x) => contre(j, x).compte), ['164900', '108000', '467010', '467010', '467020', '471000']);
  for (const x of [a, b, c, d, e, f]) assert.equal(contre(j, x).statut, 'a-prouver');
  assert.match(contre(j, a).raison, /intérêts/); assert.match(contre(j, b).raison, /prêt hors bilan/);
});

test('compte d\'attente : pièce attendue ou reliée sans compte, ligne à prouver, ligne ou classement différent : aucune ligne perdue', () => {
  const l = [1, 2, 3, 4, 5, 6, 7, 8].map((r) => L(r, -100 * r, { libelle: 'NOM PRIVE' }));
  const cl = [C(l[0], 'piece', { raison: 'pièce attendue : x' }), C(l[1], 'piece', { statut: 'piece-reliee' }), C(l[2], 'charge', { statut: 'a-prouver', raison: 'exception' }), C(l[3], 'charge', { montant: -1 }), C(l[4], 'charge', { date: '2031-03-11' }), C(l[5], 'charge', { journal_ok: false }), C(l[6], 'charge', { pcg: '615000' })];
  const j = J(l, cl, { verdicts: V(...l.map((x) => reliee(x))) });
  for (const x of l) { const c = contre(j, x); assert.deepEqual([c.compte, c.statut, c.debit], ['471000', 'a-prouver', -x.montant]); assert.ok(c.raison); }
  assert.equal(contre(j, l[0]).raison, 'pièce attendue : x'); assert.equal(contre(j, l[2]).raison, 'exception'); assert.match(contre(j, l[7]).raison, /absente du classement/);
  assert.doesNotMatch(JSON.stringify(j), /NOM PRIVE/); assert.ok(codes(j).includes('attente-non-soldee'));
  const sans = J(l, null); assert.equal(sans.compteurs.ecritures_banque, 8); assert.ok(sans.ecritures.filter((e) => e.origine === 'banque').every((e) => e.lignes[1].compte === '471000'));
});

test('classement sans ligne imprimée : listé, aucune écriture', () => {
  const a = L(1, -100), x = L(2, -200), j = J([a], [C(a, 'charge'), C(x, 'charge')]);
  assert.deepEqual(j.listes.classement_en_trop, [id(x)]); assert.equal(j.compteurs.ecritures_banque, 1); assert.ok(codes(j).includes('classement-en-trop'));
});

test('identifiant en double : au classement = une écriture au 471 ; au journal de banque = une si identiques, aucune sinon', () => {
  const a = L(1, -100), j = J([a], [C(a, 'charge'), C(a, 'charge')]);
  assert.deepEqual([contre(j, a).compte, contre(j, a).debit], ['471000', 100]); assert.match(contre(j, a).raison, /double/); assert.ok(codes(j).includes('classement-en-double'));
  const m = J([a, { ...a }], [C(a, 'charge')]);
  assert.equal(contre(m, a).compte, '614000'); assert.deepEqual(m.listes.doubles, ['A|r1|1']); assert.ok(codes(m).includes('lignes-en-double'));
  const R = [{ compte: 'A', releve: 'r1', debut: '2031-03-01', fin: '2031-03-31', solde_debut: 0, solde_fin: -100 }];
  const n = J([a, { ...a, montant: -101 }], [C(a, 'charge')], { releves: R });
  assert.equal(ecr(n, 'A|r1|1').length, 0); assert.equal(n.listes.illisibles.length, 2); assert.equal(n.controles_banque.releves[0].etat, 'faux');
});

test('deux lignes annulées l\'une par l\'autre : 471 prouvées, effet nul ; si l\'une manque : à prouver', () => {
  const a = L(1, -100), b = L(2, 100), v = V({ ligne: id(a), verdict: 'annule', contrepartie: id(b) }, { ligne: id(b), verdict: 'annule', contrepartie: id(a) });
  const an = (x) => C(x, 'piece', { statut: 'annulee' });
  let j = J([a, b], [an(a), an(b)], { verdicts: v });
  for (const x of [a, b]) assert.deepEqual([contre(j, x).compte, contre(j, x).statut], ['471000', 'reliee']);
  assert.equal(j.balance['471000'].solde, 0);
  j = J([a], [an(a)], { verdicts: v }); assert.equal(contre(j, a).statut, 'a-prouver');
});

test('dette ou créance ouverte par les à-nouveaux : charge, produit et immobilisation restent à prouver, même reliés', () => {
  const l = [L(1, 3000), L(2, -900), L(3, -100)], cl = [C(l[0], 'loyer'), C(l[1], 'meuble'), C(l[2], 'charge')], verdicts = V(...l.map((x) => reliee(x)));
  for (const compte of ['447000', '404000', '164800', '168800', '471000']) {
    const j = J(l, cl, { verdicts, ouvertures: [{ compte: '213000', debit: 7, credit: 0 }, { compte, debit: 0, credit: 7 }] });
    for (const x of l) { assert.equal(contre(j, x).statut, 'a-prouver', compte); assert.match(contre(j, x).raison, /à-nouveaux/); }
    assert.deepEqual(j.listes.dettes_ouvertes, [compte]);
  }
  const sans = J(l, cl, { verdicts, ouvertures: undefined }); assert.equal(contre(sans, l[0]).statut, 'a-prouver'); assert.ok(codes(sans).includes('a-nouveaux-non-fournis'));
  const emprunt = J(l, cl, { verdicts, ouvertures: [{ compte: '213000', debit: 7, credit: 0 }, { compte: '164900', debit: 0, credit: 7 }] });
  assert.equal(contre(emprunt, l[0]).statut, 'reliee');
  const nul = J(l, cl, { verdicts, ouvertures: [...AN_VIDE, { compte: '401000', debit: 7, credit: 7 }] }); assert.equal(contre(nul, l[0]).statut, 'reliee');
});

test('dettes de deux tiers au même compte : jamais compensées', () => {
  const a = L(1, -100), j = J([a], [C(a, 'charge')], { verdicts: V(reliee(a)), ouvertures: [{ compte: '467000', aux: 'X', debit: 7, credit: 0 }, { compte: '467000', aux: 'Y', debit: 0, credit: 7 }] });
  assert.equal(contre(j, a).statut, 'a-prouver'); assert.deepEqual(j.listes.dettes_ouvertes, ['467000']);
});

test('prélèvement de carte à zéro : pas d\'écriture de banque, ses achats sont écrits ; détail faux : listé', () => {
  const a = L(1, 0), p = (m, n) => C(a, 'charge', { montant: m, date_achat: '2031-03-01' }, n);
  const j = J([a], [p(-50, 1), p(50, 2)]);
  assert.equal(j.compteurs.ecritures_banque, 0); assert.equal(j.compteurs.achats_carte, 2); assert.equal(j.balance['467900'].solde, 0); assert.deepEqual(j.listes.zeros, ['A|r1|1']);
  const k = J([a], [p(-50, 1), p(40, 2)]); assert.equal(k.compteurs.achats_carte, 0); assert.ok(codes(k).includes('detail-de-carte-illisible'));
});

test('achat annulé par carte à cheval sur deux exercices : les deux au 108, à prouver, attente soldée', () => {
  const a = L(1, -30, { date: '2031-01-05' }), p = (m, n, d, s = {}) => C(a, 'piece', { montant: m, date_achat: d, ...s }, n), an = { statut: 'annulee' };
  const v = V({ ligne: id(a, 1), verdict: 'annule', contrepartie: id(a, 2) }, { ligne: id(a, 2), verdict: 'annule', contrepartie: id(a, 1) });
  const j = J([a], [p(-50, 1, '2030-12-28', an), p(50, 2, '2031-01-02', an), C(a, 'vie', { montant: -30, date_achat: '2031-01-02' }, 3)], { verdicts: v });
  for (const n of [1, 2]) assert.deepEqual([ecr(j, id(a, n))[0].lignes[1].compte, ecr(j, id(a, n))[0].lignes[1].statut], ['108000', 'a-prouver']);
  assert.equal(j.balance['471000'], undefined); assert.equal(j.balance['467900'].solde, 0);
});

test('carte à débit différé : prélèvement contre le compte de la carte, achats à leur date, carte soldée ; crédit : sens inversé', () => {
  const a = L(1, -300), ach = [C(a, 'charge', { montant: -400, date_achat: '2031-02-20' }, 1), C(a, 'vie', { montant: 100, date_achat: '2031-02-25' }, 2)];
  const j = J([a], ach, { verdicts: V(reliee(a, {}, 1)) });
  assert.deepEqual([contre(j, a).compte, contre(j, a).debit, contre(j, a).statut], ['467900', 300, 'reliee']);
  const e = ecr(j, id(a, 1))[0]; assert.equal(e.date, '2031-02-20'); assert.equal(e.journal, 'CB');
  assert.deepEqual(e.lignes.map((x) => [x.compte, x.debit, x.credit, x.statut]), [['467900', 0, 400, 'prouve'], ['614000', 400, 0, 'reliee']]);
  assert.equal(j.balance['467900'].solde, 0); assert.equal(j.compteurs.ecritures_banque, 1); assert.equal(j.compteurs.achats_carte, 2);
  const c = L(1, 50), k = J([c], [C(c, 'charge', { montant: -10, date_achat: '2031-03-01' }, 1), C(c, 'charge', { montant: 60, date_achat: '2031-03-02' }, 2)]);
  assert.equal(contre(k, c).credit, 50); assert.equal(k.balance['467900'].solde, 0);
  const faux = J([a], [ach[0]]); assert.equal(contre(faux, a).compte, '471000'); assert.equal(faux.compteurs.achats_carte, 0);
});

test('achat de l\'exercice d\'avant : 1er janvier contre 108 ; date absente, illisible ou après le prélèvement : date du prélèvement', () => {
  const a = L(1, -100, { date: '2031-01-05' });
  const dates = ['2030-12-20', null, '2031-02-30', '2031-01-06'];
  const j = J([a], dates.map((d, i) => C(a, 'charge', { montant: -25, date_achat: d }, i + 1)), { verdicts: V(...dates.map((_, i) => reliee(a, {}, i + 1))) });
  const e = dates.map((_, i) => ecr(j, id(a, i + 1))[0]);
  assert.deepEqual(e.map((x) => [x.date, x.lignes[1].compte, x.lignes[1].statut]), [['2031-01-01', '108000', 'a-prouver'], ...[1, 2, 3].map(() => ['2031-01-05', '614000', 'a-prouver'])]);
  assert.match(e[0].lignes[1].raison, /exercice précédent/); assert.equal(j.balance['467900'].solde, 0); assert.ok(codes(j).includes('achats-de-decembre-non-lus'));
});

const RELEVES = [{ compte: 'A', releve: 'r1', debut: '2031-03-01', fin: '2031-03-31', solde_debut: 1000, solde_fin: 900 }, { compte: 'A', releve: 'r2', debut: '2031-04-01', fin: '2031-04-30', solde_debut: 900, solde_fin: -50 }];
test('ouverture, contrôle de chaque relevé, solde du 31/12 avant clôture, clôture même à découvert', () => {
  const a = L(1, -100), b = L(1, -950, { releve: 'r2', date: '2031-04-10' }), o = { releves: RELEVES, soldesOuverture: { A: 1000, B: 0 }, soldesFin: { A: -50, B: 0 } };
  const j = J([a, b], [C(a, 'charge'), C(b, 'charge')], o);
  assert.ok(j.controles_banque.releves.every((r) => r.etat === 'juste')); assert.ok(j.controles_banque.soldes.every((s) => s.egal));
  const ouv = j.ecritures.filter((e) => e.journal === 'PS' && e.date === '2031-01-01'); assert.equal(ouv.length, 1);
  assert.deepEqual(ouv[0].lignes.map((x) => [x.compte, x.debit, x.credit, x.statut]), [['512010', 1000, 0, 'prouve'], ['108000', 0, 1000, 'prouve']]);
  const clo = j.ecritures.filter((e) => e.journal === 'PS' && e.date === '2031-12-31'); assert.deepEqual(clo[0].lignes.map((x) => [x.compte, x.debit, x.credit]), [['512010', 50, 0], ['108000', 0, 50]]);
  assert.equal(j.balance['512010'].solde, 0); assert.equal(j.compteurs.cloture, true);
  for (const x of [{ soldesFin: { A: -51, B: 0 } }, { soldesFin: { A: -50 } }, { soldesOuverture: { B: 0 } }, { releves: undefined }, { releves: [RELEVES[0], { ...RELEVES[1], solde_debut: 901, solde_fin: -49 }] }, { releves: [{ ...RELEVES[0], solde_fin: 899 }, RELEVES[1]] }]) {
    const k = J([a, b], [C(a, 'charge'), C(b, 'charge')], { ...o, ...x });
    assert.equal(k.compteurs.cloture, false); assert.equal(k.ecritures.some((e) => e.date === '2031-12-31'), false); assert.ok(codes(k).includes('banque-non-controlee'));
  }
  assert.ok(codes(J([a, b], [], { ...o, releves: [RELEVES[0], { ...RELEVES[1], solde_debut: 901, solde_fin: -49 }] })).includes('releve-manquant-ou-en-double'));
  assert.equal(J([a, b], [], { ...o, soldesOuverture: { B: 0 } }).ecritures.some((e) => e.journal === 'PS'), false);
});

test('clôture des comptes suivis : au 31 décembre, par le 108, sans effet sur le résultat, chaque 512 à zéro', () => {
  const a = L(1, -100), b = L(1, -950, { releve: 'r2', date: '2031-04-10' }), j = J([a, b], [C(a, 'charge'), C(b, 'charge')], { releves: RELEVES, soldesOuverture: { A: 1000, B: 0 }, soldesFin: { A: -50, B: 0 } });
  const vues = ecr(j, 'passage-cloture|A').map((e) => [e.journal, e.date, e.lignes.map((x) => [x.compte, x.debit, x.credit])]);
  assert.deepEqual(vues, [['PS', '2031-12-31', [['512010', 50, 0], ['108000', 0, 50]]]]);
  assert.deepEqual(Object.entries(j.balance).filter(([c, s]) => /^512/.test(c) && s.solde !== 0), []);
  const charges = Object.entries(j.balance).filter(([c]) => /^[67]/.test(c)).map(([c, s]) => [c, s.solde]);
  assert.deepEqual(charges, [['614000', 1050]], 'seules les deux dépenses pèsent sur le résultat');
});

test('deux comptes suivis : chaque ligne au 512 de son propre compte', () => {
  const a = L(1, -100), b = L(1, -40, { compte: 'B' }), j = J([a, b], [C(a, 'charge'), C(b, 'charge')]);
  assert.deepEqual([a, b].map((l) => ecr(j, `${l.compte}|${l.releve}|${l.rang}`).map((e) => [e.lignes[0].compte, e.lignes[0].credit])), [[['512010', 100]], [['512020', 40]]]);
});

test('relevé à cheval sur deux exercices : contrôlé par le seul solde du 31/12', () => {
  const a = L(1, -100, { date: '2031-01-03' }), j = J([L(0, -7, { date: '2030-12-30' }), a], [C(a, 'charge')], { releves: [{ compte: 'A', releve: 'r1', debut: '2030-12-15', fin: '2031-01-14', solde_debut: 107, solde_fin: 0 }], soldesOuverture: { A: 100, B: 0 }, soldesFin: { A: 0, B: 0 } });
  assert.equal(j.controles_banque.releves[0].etat, 'à cheval'); assert.equal(j.compteurs.cloture, true);
});

test('lignes identiques, à zéro, illisibles : listées, jamais une exception', () => {
  const a = L(1, -100), b = L(2, -100), z = L(3, 0), mauvaises = [L(4, -1.5), L(5, -10, { date: '2031-02-30' }), L(6, -10, { compte: 'Z' }), L(7, -10, { releve: '' }), L(null, -10), L(8, NaN), null];
  const j = J([a, b, z, ...mauvaises], [C(a, 'charge'), C(b, 'charge')]);
  assert.equal(j.erreur, undefined); assert.equal(j.compteurs.ecritures_banque, 2); assert.deepEqual(j.listes.zeros, ['A|r1|3']); assert.equal(j.listes.illisibles.length, 7);
  assert.equal(j.compteurs.imprimees, j.compteurs.ecritures_banque + 1 + 7); assert.ok(codes(j).includes('lignes-illisibles'));
});

test('ordre des entrées sans effet : mêmes écritures, mêmes numéros, même empreinte', () => {
  const l = [L(1, -100), L(2, 100, { compte: 'B', releve: 's1' }), L(3, -30), L(4, -100)], cl = [C(l[0], 'interne'), C(l[1], 'interne'), C(l[2], 'charge'), C(l[3], 'interne')];
  const od = [{ journal: 'OD', date: '2031-12-31', source: 'o1', lib: 'x', lignes: [{ compte: '681000', debit: 5, credit: 0 }, { compte: '281000', debit: 0, credit: 5 }] }, { journal: 'OD', date: '2031-12-31', source: 'o2', lib: 'x', lignes: [{ compte: '661000', debit: 5, credit: 0 }, { compte: '164900', debit: 0, credit: 5 }] }];
  const inv = (x) => [...x].reverse(), j = J(l, cl, { od }), k = J(inv(l), inv(cl), { od: inv(od), ouvertures: inv(AN_VIDE) });
  const c = L(5, -70), l2 = [...l, c], cl2 = [...cl, C(c, 'charge', { montant: -40, date_achat: '2031-03-01' }, 1), C(c, 'charge', { montant: -30, date_achat: '2031-03-01' }, 2)], v = [reliee(l[2]), reliee(c, {}, 1)], R = [{ compte: 'A', releve: 'r1', debut: '2031-03-01', fin: '2031-03-31', solde_debut: 300, solde_fin: 0 }, { compte: 'B', releve: 's1', debut: '2031-03-01', fin: '2031-03-31', solde_debut: 0, solde_fin: 100 }], s = { soldesOuverture: { A: 300, B: 0 }, soldesFin: { A: 0, B: 100 } };
  const m = J(l2, cl2, { od, releves: R, verdicts: V(...v), ...s }), n = J(inv(l2), inv(cl2), { od: inv(od), ouvertures: inv(AN_VIDE), releves: inv(R), verdicts: V(...inv(v)), ...s });
  assert.equal(m.compteurs.cloture, true); assert.deepEqual(n, m);
  assert.deepEqual(k.ecritures, j.ecritures); assert.equal(k.empreinte, j.empreinte); assert.match(j.empreinte, /^[0-9a-f]{64}$/);
  assert.notEqual(J(l, cl).empreinte, j.empreinte); assert.equal(j.ecritures.filter((e) => e.journal === 'OD').length, 2);
});

test('écriture de fin d\'année sur un compte de banque, de virement, d\'attente ou de carte : refusée, la clôture ne s\'y trompe pas', () => {
  const a = L(1, -500), o = { releves: [{ ...RELEVES[0], debut: '2030-12-15', solde_debut: 0, solde_fin: 0 }], soldesOuverture: { A: 0, B: 0 }, soldesFin: { A: -530, B: 0 } };
  for (const compte of ['512010', '580000', '471000', '467900']) {
    const j = J([a], [C(a, 'charge')], { ...o, od: [{ journal: 'OD', date: '2031-12-31', source: 'o1', lib: 'x', lignes: [{ compte: '627000', debit: 30, credit: 0 }, { compte, debit: 0, credit: 30 }] }] });
    assert.equal(j.listes.refusees.length, 1); assert.equal(j.compteurs.cloture, false); assert.ok(codes(j).includes('banque-non-controlee'));
  }
});

test('même identifiant avec une copie illisible ou d\'un autre exercice : aucune des deux écrite ; élément vide au classement : listé', () => {
  const a = L(1, -500), b = L(2, -7);
  for (const c of [{ ...a, montant: NaN }, { ...a, date: '2030-12-31' }]) for (const l of [[a, c, b], [c, a, b]]) {
    const j = J(l, [C(a, 'charge'), C(b, 'charge')]); assert.equal(ecr(j, 'A|r1|1').length, 0); assert.equal(j.listes.illisibles.length, 2); assert.equal(j.compteurs.ecritures_banque, 1); assert.deepEqual(j.listes.doubles, ['A|r1|1']);
  }
  const j = J([a], [null, C(a, 'charge')]); assert.equal(contre(j, a).compte, '614000'); assert.deepEqual(j.listes.classement_en_trop, ['?']);
  const p = [L(1, -500), L(1, 500, { compte: 'B', releve: 's1' })], k = J(p, [C(p[0], 'interne', { pcg: '614000' }), C(p[1], 'interne')]);
  assert.deepEqual(p.map((x) => contre(k, x).compte), ['471000', '108000']);
});

test('écritures reçues : source en double ou à-nouveau de passage refusés et listés', () => {
  const a = L(1, -100), od = (source, m = 5) => ({ journal: 'OD', date: '2031-12-31', source, lib: 'x', lignes: [{ compte: '681000', debit: m, credit: 0 }, { compte: '281000', debit: 0, credit: m }] });
  let j = J([a], [C(a, 'charge')], { od: [od('o1'), od('o1', 6), od('A|r1|1'), od('o2')] });
  assert.equal(j.ecritures.filter((e) => e.journal === 'OD').length, 1); assert.equal(j.listes.refusees.length, 3); assert.ok(codes(j).includes('ecritures-refusees'));
  for (const compte of ['512010', '580000', '471000', '467900']) {
    j = J([a], [C(a, 'charge')], { ouvertures: [{ compte: '108000', debit: 0, credit: 9 }, { compte, debit: 9, credit: 0 }] });
    assert.equal(j.ecritures.some((e) => e.origine === 'ouverture'), false); assert.ok(j.listes.refusees.some((r) => r.source === `à-nouveau ${compte}`));
  }
});

test('toujours « brouillon », avec ses raisons, même quand tout ce qui est écrit est juste', () => {
  const a = L(1, -100), o = { releves: [RELEVES[0]], soldesOuverture: { A: 1000, B: 0 }, soldesFin: { A: 900, B: 0 }, verdicts: V(reliee(a)), od: [] };
  const j = J([a], [C(a, 'charge')], o);
  assert.equal(j.statut, 'brouillon'); assert.deepEqual(codes(j), ['achats-de-decembre-non-lus', 'operations-hors-comptes-suivis-non-lues', 'validation-dans-un-autre-lot']);
  assert.ok(codes(J([a], [C(a, 'charge')], { ...o, od: undefined })).includes('ecritures-de-fin-d-annee-non-fournies')); assert.ok(codes(J([a], [C(a, 'charge')], { ...o, verdicts: undefined })).includes('lignes-a-prouver'));
});

test('exercice sans ligne, autre exercice, entrées absentes ou config fausse : jamais une exception', () => {
  const j = J([], []); assert.equal(j.statut, 'brouillon'); assert.equal(j.compteurs.ecritures_banque, 0); assert.ok(codes(j).includes('aucune-ligne-de-banque'));
  const a = L(1, -100, { date: '2032-03-10' }); assert.equal(J([a], [C(a, 'charge')], { an: 2032 }).ecritures.find((e) => e.origine === 'banque').date, '2032-03-10');
  assert.ok(journalLmnp({ an: 2031, banque: null, cfgClassement: CFGC, cfg: CFG }).erreur);
  assert.ok(journalLmnp({ an: 2031, banque: [], cfgClassement: null, cfg: CFG }).erreur);
  assert.ok(J([], [], { cfg: { ...CFG, exploitant: 'x' } }).erreur); assert.ok(J([], [], { an: 'x' }).erreur);
});

test('config réelle : valide, hors des sociétés, comptes distincts, chaque intermédiaire des règles a son compte', () => {
  const R = createRequire(import.meta.url)('../config/classement.json'), c = JE.lmnp;
  assert.equal(journalDe('LMNP'), null); assert.deepEqual(controlerConfigJournal(c), []);
  for (const r of R.regles) if (r.categorie.type === 'intermediaire') assert.ok(c.intermediaires[r.categorie.source], r.id);
  for (const r of R.regles) for (const k of r.comptes || []) assert.ok(c.comptes[k], `${r.id} ${k}`);
  const tous = [...Object.values(c.comptes), ...Object.values(c.intermediaires), c.carte, c.exploitant, c.attente, c.virement_interne]; assert.equal(new Set(tous).size, tous.length);
  assert.equal(journalLmnp({ an: 2031, banque: [], classement: [], cfgClassement: R }).erreur, undefined);
});

test('un seul moteur : le module n\'écrit aucune balance ni numéro lui-même', () => {
  const s = fs.readFileSync(new URL('../compta/preuves/journal-lmnp.js', import.meta.url), 'utf8');
  assert.match(s, /construireJournal\(/); assert.doesNotMatch(s, /padStart|balance\s*=\s*\{|\.num\s*=[^=]/);
});
