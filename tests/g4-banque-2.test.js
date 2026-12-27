// Lot g4-banque-2 (étape 77, g4, 27/12/2026) : causes des lignes de banque entières « à prouver » du journal LMNP dont la raison vient
// d'une branche à texte fixe. Un test au moins par ligne de la table, par cas et par panne de docs/lancements/LOT-g4-banque-2.json.
// Règles, comptes, libellés et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { journalLmnp, codeVirementInterne } from '../compta/preuves/journal-lmnp.js';
import { REGLAGE_ILLISIBLE } from '../compta/preuves/virements-internes.js';
import { AUCUNE_PIECE } from '../compta/preuves/verdicts.js';
import { bloque } from '../compta/preuves/causes.js';
const req = createRequire(import.meta.url), JE = req('../config/journal-entites.json');

const REGLES = [
  { id: 'charge', sens: 'debit', categorie: { type: 'lmnp', compte: '614000', bien: 'b1' } },
  { id: 'perso', categorie: { type: 'perso' } },
  { id: 'interne', categorie: { type: 'interne' } },
  { id: 'plat', categorie: { type: 'intermediaire', source: 'zorg' } },
  { id: 'plat-x', categorie: { type: 'intermediaire', source: 'inconnue' } },
  { id: 'sans', categorie: { type: 'lmnp' } },
  { id: 'piece', categorie: { type: 'piece' } },
  { id: 'p-un', categorie: { type: 'pret', pret: 'un' } },
  { id: 'p-deux', categorie: { type: 'pret', pret: 'deux' } },
  { id: 'p-hors', categorie: { type: 'pret', pret: 'hors' } },
  { id: 'p-nu', categorie: { type: 'pret', pret: 'nu' } },
  { id: 'p-illi', categorie: { type: 'pret', pret: 'illi' } },
  { id: 'p-inconnu', categorie: { type: 'pret', pret: 'absent' } }
];
const PRETS = [{ id: 'un', comptes: ['164100'] }, { id: 'deux', comptes: ['164100', '164200'] }, { id: 'hors', comptes: [] }, { id: 'nu' }, { id: 'illi', comptes: ['zorg'] }];
const CFGC = { prets: PRETS, quotesParts: {}, regles: REGLES };
const CFG = { comptes: { A: '512010', B: '512020' }, journaux: { A: { code: 'BA', lib: 'Banque A' }, B: { code: 'BB', lib: 'Banque B' } }, contreparties: {}, attente: '471000', virement_interne: '580000',
  ouverture: { code: 'AN', lib: 'À-nouveaux' }, exploitant: '108000', carte: '467900', passage: { code: 'PS', lib: 'Passage' }, journal_carte: { code: 'CB', lib: 'Carte' }, intermediaires: { zorg: '467100' }, delai_virement_jours: 5,
  comptes_pieces: JE.lmnp.comptes_pieces, journal_prets: { code: 'EP', lib: 'Prêts' }, interets: '661900', assurance_pret: '616900' };
const BIENS = [{ id: 'b1', nom: 'Bien Un', type: 'bien' }];
const AN_VIDE = [{ compte: '213000', debit: 5000, credit: 0 }, { compte: '108000', debit: 0, credit: 5000 }];
const L = (rang, montant, o = {}) => ({ compte: 'A', releve: 'r1', rang, date: '2031-03-10', montant, libelle: `ZORGLUB ${rang}`, ...o });
const id = (l, part = 0) => `${l.compte}|${l.releve}|${l.rang}#${part}`;
const src = (l) => `${l.compte}|${l.releve}|${l.rang}`;
const TYPES = Object.fromEntries(REGLES.map((r) => [r.id, r.categorie]));
/** unité classée d'une ligne (part 0 = ligne entière) */
const U = (l, regle, o = {}, part = 0) => ({ id: id(l, part), compte: l.compte, date: l.date, date_achat: null, montant: l.montant, regle, type: (TYPES[regle] || {}).type || 'lmnp', pcg: (TYPES[regle] || {}).compte || null,
  bien: null, statut: 'classee', raison: null, journal_ok: true, ...o });
const V = () => ({ ok: true, sha: 'x', parLigne: new Map() });
const J = (banque, classement, o = {}) => journalLmnp({ an: 2031, banque, classement, cfgClassement: CFGC, cfg: CFG, ouvertures: AN_VIDE, biensQuotePart: [], biensConnus: BIENS, verdicts: V(), ...o });
const ecr = (j, source) => { const e = j.ecritures.filter((x) => x.source === source); assert.equal(e.length, 1, source); return e[0]; };
const codes = (j, source) => (ecr(j, source).lignes[1].causes || []).map((c) => c.code);
/** une ligne entière classée par la règle, ses codes */
const seul = (montant, regle, uo = {}, jo = {}) => { const l = L(1, montant); return codes(J([l], [U(l, regle, uo)], jo), src(l)); };

test('table des virements internes : petite fonction exportée', () => {
  assert.equal(codeVirementInterne(null), 'controle-non-fait');
  assert.equal(codeVirementInterne(REGLAGE_ILLISIBLE), 'controle-non-fait');
  assert.equal(codeVirementInterne('autre texte inventé du juge'), 'cause-inconnue');
  assert.equal(codeVirementInterne(''), 'cause-inconnue');
});

test('garde : le juge des virements n\'a que deux sorties de raison (revoir codeVirementInterne si ce nombre change)', () => {
  const sans = readFileSync(new URL('../compta/preuves/virements-internes.js', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.equal(sans.match(/raison: /g).length, 2);
});

test('unitesDe : ligne absente, identifiant en double, montant différent, numéros de parts : controle-non-fait, ref = source', () => {
  const a = L(1, -1200), b = L(2, -1300), c = L(3, -1400), d = L(4, -1500);
  const j = J([a, b, c, d], [U(b, 'charge'), U(b, 'charge'), U(c, 'charge', { montant: -1 }), U(d, 'charge', { montant: -500 }, 0), U(d, 'charge', { montant: -1000 }, 1)]);
  for (const l of [a, b, c, d]) assert.deepEqual(ecr(j, src(l)).lignes[1].causes, [{ code: 'controle-non-fait', ref: src(l) }], src(l));
  assert.equal(ecr(j, src(a)).lignes[1].raison, 'ligne absente du classement');
  assert.equal(ecr(j, src(b)).lignes[1].raison, 'identifiant en double au classement');
  assert.ok(ecr(j, src(c)).lignes[1].raison.startsWith('classement différent de la ligne imprimée'));
  assert.ok(ecr(j, src(d)).lignes[1].raison.endsWith('(numéros de parts)'));
  assert.equal(Object.hasOwn(ecr(j, src(a)).lignes[0], 'causes'), false);
  assert.equal(bloque(ecr(j, src(a)).lignes[1].causes), true);
});

test('recette à justifier (perso, hors LMNP, règle perso au crédit) = nature-non-lue ; débit perso prouvé : aucune cause', () => {
  assert.deepEqual(seul(800, 'perso'), ['nature-non-lue']);
  assert.deepEqual(seul(800, 'charge', { statut: 'perso' }), ['nature-non-lue']);
  assert.deepEqual(seul(800, 'charge', { statut: 'hors-lmnp' }), ['nature-non-lue']);
  const l = L(1, -800), j = J([l], [U(l, 'perso')]);
  assert.equal(ecr(j, src(l)).lignes[1].statut, 'reliee'); assert.equal(Object.hasOwn(ecr(j, src(l)).lignes[1], 'causes'), false);
  const k = L(2, -800), jk = J([k], [U(k, 'charge', { statut: 'perso' })]);
  assert.equal(Object.hasOwn(ecr(jk, src(k)).lignes[1], 'causes'), false);
});

test('virement interne : sans autre moitié = controle-non-fait ; réglage illisible = controle-non-fait ; apparié : aucune cause', () => {
  assert.deepEqual(seul(-900, 'interne'), ['controle-non-fait']);
  assert.deepEqual(seul(-900, 'interne', {}, { cfg: { ...CFG, virements_internes: {} } }), ['controle-non-fait']);
  const a = L(1, -900), b = L(1, 900, { compte: 'B' }), j = J([a, b], [U(a, 'interne'), U(b, 'interne')]);
  for (const l of [a, b]) { assert.equal(ecr(j, src(l)).lignes[1].statut, 'reliee'); assert.equal(Object.hasOwn(ecr(j, src(l)).lignes[1], 'causes'), false); }
});

test('intermédiaire : à lettrer = controle-non-fait ; lettré : aucune cause ; sans compte = controle-non-fait', () => {
  assert.deepEqual(seul(700, 'plat'), ['controle-non-fait']);
  const l = L(1, 700), j = J([l], [U(l, 'plat')], { lettres: [src(l)] });
  assert.equal(ecr(j, src(l)).lignes[1].statut, 'reliee'); assert.equal(Object.hasOwn(ecr(j, src(l)).lignes[1], 'causes'), false);
  assert.deepEqual(seul(700, 'plat-x'), ['controle-non-fait']);
});

test('règle sans compte, type non prévu, classement différent des règles : controle-non-fait', () => {
  assert.deepEqual(seul(-600, 'sans'), ['controle-non-fait']);
  assert.deepEqual(seul(-600, 'piece'), ['controle-non-fait']);
  assert.deepEqual(seul(-600, 'zorg-inconnue', { type: 'lmnp', pcg: '614000' }), ['controle-non-fait']);
  assert.deepEqual(seul(-600, 'charge', { pcg: '615000' }), ['controle-non-fait']);
});

test('prêts : inconnu = controle-non-fait ; hors bilan déclaré = autre-regime ; sans champ comptes = controle-non-fait', () => {
  assert.deepEqual(seul(-400, 'p-inconnu'), ['controle-non-fait']);
  assert.deepEqual(seul(-400, 'p-hors'), ['autre-regime']);
  assert.deepEqual(seul(-400, 'p-nu'), ['controle-non-fait']);
  const l = L(1, -400), j = J([l], [U(l, 'p-hors')]);
  assert.equal(ecr(j, src(l)).lignes[1].raison, 'prêt hors bilan', 'raison inchangée, non complétée par le partage');
});

test('prêts refusés par le partage : plusieurs comptes = detail-a-sortir puis cause-inconnue ; illisibles = controle-non-fait puis cause-inconnue', () => {
  const a = L(1, -400), b = L(2, -400), j = J([a, b], [U(a, 'p-deux'), U(b, 'p-illi')]);
  assert.deepEqual(codes(j, src(a)), ['detail-a-sortir', 'cause-inconnue']);
  assert.deepEqual(codes(j, src(b)), ['controle-non-fait', 'cause-inconnue']);
  assert.ok(ecr(j, src(a)).lignes[1].raison.includes(' ; '));
});

test('ligne au classement différent portant une règle de prêt : raison complétée par le partage = controle-non-fait puis cause-inconnue', () => {
  const l = L(1, -400), j = J([l], [U(l, 'p-un', { montant: -1 })]);
  assert.equal(ecr(j, src(l)).lignes[1].raison, 'classement différent de la ligne imprimée (montant, date ou parts) ; échéanciers non fournis');
  assert.deepEqual(codes(j, src(l)), ['controle-non-fait', 'cause-inconnue']);
});

test('échéance entière d\'un prêt au bilan, partage refusé : aucune cause de ce lot', () => {
  const l = L(1, -400), j = J([l], [U(l, 'p-un')]);
  assert.equal(ecr(j, src(l)).lignes[1].statut, 'a-prouver');
  assert.equal(Object.hasOwn(ecr(j, src(l)).lignes[1], 'causes'), false);
});

test('achats de carte perso au crédit, interne, prêt, intermédiaire : aucune cause (hors lot) ; prélèvement de la carte : aucune', () => {
  const a = L(1, 0), parts = [U(a, 'perso', { montant: 50, date_achat: '2031-03-01' }, 1), U(a, 'interne', { montant: -10, date_achat: '2031-03-01' }, 2),
    U(a, 'p-hors', { montant: -20, date_achat: '2031-03-01' }, 3), U(a, 'plat', { montant: -20, date_achat: '2031-03-01' }, 4)];
  const j = J([a], parts);
  for (let p = 1; p <= 4; p++) { const c = ecr(j, id(a, p)).lignes[1]; assert.equal(c.statut, 'a-prouver', id(a, p)); assert.equal(Object.hasOwn(c, 'causes'), false, id(a, p)); }
});

test('hors lot inchangé : a-prouver du classement, règle LMNP avec réserves, annulée : aucune cause', () => {
  assert.deepEqual(seul(-600, 'charge', { statut: 'a-prouver', raison: 'raison inventée du classement' }), []);
  assert.deepEqual(seul(-600, 'charge'), []);
  assert.deepEqual(seul(-600, 'charge', { statut: 'annulee' }), []);
});

test('ligne « pièce attendue » : codes de g4-verdicts-1 seuls', () => {
  const l = L(1, -1200), u = U(l, 'piece', { statut: 'piece-attendue', raison: 'pièce attendue : inventée', verdict: 'a-prouver', pieces: [] });
  const v = { ligne: id(l), verdict: 'a-prouver', raison: `${AUCUNE_PIECE} (inventé)`, pieces: [] };
  assert.deepEqual(codes(J([l], [u], { verdicts: { ok: true, sha: 'x', parLigne: new Map([[v.ligne, [v]]]) } }), src(l)), ['nature-non-lue']);
});

test('panne : classement non fourni (null) : chaque ligne « absente du classement », controle-non-fait', () => {
  const l = L(1, -1200), j = J([l], null);
  assert.deepEqual(codes(j, src(l)), ['controle-non-fait']);
});
