// Lot FCI-34-causes-1 (28/12/2026, fiche docs/lancements/LOT-FCI-34-causes-1.json, avis avant code M1 à M4) : causes globales
// de la liasse. Banque reprise du cabinet et compte d'attente : causes GLOBALES, chacune avec la pièce qui la lève (texte de la
// config) ; pièce entre deux auxiliaires du même collectif LU à l'ouverture : posée sur les cases du collectif (deux sens) et leurs
// totaux, jamais une case « juste » qui en dépend. Chaque test de cause a sa panne (même jeu sans la cause : au moins une case juste).
// Journaux, auxiliaires et montants inventés (centimes) ; aucune donnée réelle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { casesEntite, VERSION_LIASSE_ENTITE } from '../compta/faits/liasse-entite.js';
import { LIASSE_IS } from '../api/_config.js';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';
import { LIASSE_ATTENTE, compterEtape38, decouperRaison } from '../compta/faits/liasse-etape38.js';
import { journalEntite, controlerBanqueCabinet, texteLeve } from '../compta/faits/journal-entite.js';
import { VERSION_INVENTAIRE } from '../compta/faits/inventaire-entite.js';
import { journalDe } from '../compta/faits/journal.js';

const AN = 2029; // inventé
const CFG = { comptes: { 'banque-x': '512000' }, comptes_a_prouver: {}, alternatives: {} };
const b = (/** @type {number} */ debit, /** @type {number} */ credit, statut = 'prouve') => ({ debit, credit, solde: debit - credit, statut });
const COL = '411000'; // collectif inventé
/** ouverture inventée : deux clients sur le même collectif, une ligne chacun */
const OUV = [{ compte: COL, aux: 'CLIA', debit: 30000, credit: 0 }, { compte: COL, aux: 'CLIB', debit: 20000, credit: 0 }, { compte: '101300', aux: null, debit: 0, credit: 50000 }]; // inventé
/** journal inventé, équilibré : capital 1 500, clients 500, banque 1 600, prestations 900, loyer 300 (euros) */
const journal = (/** @type {any} */ o = {}) => ({
  balance: { '101300': b(0, 150000), [COL]: b(50000, 0), '512000': b(190000, 30000), '706000': b(0, 90000), '613200': b(30000, 0), ...(o.balance || {}) },
  statuts: o.statuts || [],
  ecritures: o.ecritures || [{ origine: 'ouverture', lignes: o.ouv || OUV }],
  controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'banque-x', num: '512000', date: `${AN}-12-31`, egal: true }], ...(o.controles || {}) },
});
const run = (/** @type {any} */ j, /** @type {any} */ l = null, cfg = CFG) => casesEntite({ an: AN, cfg, journal: j, liasse: l, regles: LIASSE_IS });
/** plaquette inventée égale à l'appli : toute case calculée au montant de l'appli, les autres vides */
function plaquette() {
  const r = run(journal());
  /** @type {Record<string, any>} */ const cases = {};
  for (const c of LIASSE_CASES.cases) { const id = `${c.formulaire}|${c.case}`, a = r.cases[id] ? r.cases[id].appli : null; cases[id] = Number.isInteger(a) ? { etat: 'imprime', centimes: /** @type {number} */ (a) * 100 } : { etat: 'vide-ancre', centimes: 0 }; }
  return { cases, a_prouver: [] };
}
const P = plaquette();
const justes = (/** @type {any} */ r) => Object.entries(r.cases).filter(([, c]) => /** @type {any} */ (c).statut === 'juste').map(([k]) => k);
const BANQUE = { quoi: 'banque reprise du cabinet', statut: 'a-prouver', raison: 'Non prouvé : mouvements repris (inventé)', leve: 'relevés BANQUEX de mars à mai 2029 (jusqu\'au relevé de clôture) et lettre de clôture du compte' }; // inventé
const LIGNE = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit) => ({ compte, debit, credit });
const DK = (/** @type {any[]} */ lignes = [LIGNE('CLIA', 10000, 0), LIGNE('CLIB', 0, 10000)], comptes = [...new Set(lignes.map((x) => x.compte))]) => ({ quoi: 'pièce d\'inventaire DK X-1', statut: 'a-prouver', raison: 'pièce hors rubrique : à classer', comptes, lignes }); // inventé
const COLLECTIF = ['2033-A|068', '2033-A|175']; // deux sens du collectif clients
const TOTAUX_COL = ['2033-A|096', '2033-A|110', '2033-A|176', '2033-A|180']; // totaux qui somment 068 et 175 (config/liasse-dependances.json › totaux)
const RESULTAT = ['2033-B|310', '2033-A|136'];
const HORS = ['2033-A|084', '2033-B|218', '2033-B|242']; // banque, prestations, loyer : sans lien avec le collectif

test('causes-0 : panne de référence : le jeu sans aucune cause donne des cases « juste », dont celles du collectif', () => {
  const r = run(journal(), P);
  assert.deepEqual(r.causes_globales, []);
  for (const id of [...HORS, '2033-A|068']) assert.equal(r.cases[id].statut, 'juste', id);
});

test('causes-1 : banque reprise seule cause : globale, aucune case juste (totaux et résultat compris) ; pièce qui la lève nommée', () => {
  const r = run(journal({ statuts: [BANQUE] }), P);
  assert.deepEqual(justes(r), []);
  assert.equal(r.causes_globales.length, 1);
  assert.equal(r.causes_globales[0], `banque reprise du cabinet : Non prouvé : mouvements repris (inventé) (aucun compte cité) ; pièce qui la lève : ${BANQUE.leve}`);
  for (const id of [...COLLECTIF, ...TOTAUX_COL, ...RESULTAT, ...HORS]) assert.equal(r.cases[id].statut, 'a-prouver', id);
  // panne : leve vide en config → « non nommée en config », la cause reste globale
  const n = run(journal({ statuts: [{ ...BANQUE, leve: null }] }), P);
  assert.deepEqual(justes(n), []);
  assert.match(n.causes_globales[0], / ; pièce qui la lève : non nommée en config$/);
  // jeu de journal d'avant le lot (pas de champ leve) : cause globale inchangée, sans morceau
  const v = run(journal({ statuts: [{ ...BANQUE, leve: undefined }] }), P);
  assert.deepEqual(justes(v), []); assert.doesNotMatch(v.causes_globales[0], /pièce qui la lève/);
});

// lot FCI-34-attente-cg-1 : le texte unique n'est plus lu (refusé, « non nommée en config ») ; une liste d'entrées par ligne renvoie à la règle
// compte() de l'étape 38 (« dépend de compte <n> à prouver ») ; la cause reste globale dans les deux cas
test('causes-2 : compte d\'attente seul : global, aucune case juste ; pièce qui la lève lue en config (jamais en dur) ; égalité de montant jamais une preuve', () => {
  const bal = { '471000': b(10000, 0, 'a-prouver'), '512000': b(190000, 40000) }; // inventé : un débit en attente payé par la banque
  const cfg = { ...CFG, leve_attente: { '471000': [{ exercice: AN, regle: 'r', cas: 'attente-appel-assureur', papier: 'pièce de l\'organisme' }] } }; // inventé
  const r = run(journal({ balance: bal }), P, cfg);
  assert.deepEqual(justes(r), []);
  // relecture 1 du lot FCI-34-attente-cg-2 (G1) : balance sans écriture, aucune jambe du compte d'attente avec sa pièce nommée : la référence
  // « dépend de compte 471000 à prouver » n'est pas écrite, la cause d'origine reste (bloquante) ; le cas avec pièces est dans fci-34-attente-cg (cg-1, cg-27 à cg-30)
  assert.deepEqual(r.causes_globales, ['compte d\'attente 471000 : nature inconnue ; pièce qui la lève : non nommée en config']);
  const t = run(journal({ balance: bal }), P, { ...CFG, leve_attente: { '471000': 'décision de prise en charge et pièce de l\'organisme' } }); // inventé
  assert.deepEqual(t.causes_globales, ['compte d\'attente 471000 : nature inconnue ; pièce qui la lève : non nommée en config']);
  for (const id of [...COLLECTIF, ...TOTAUX_COL, ...RESULTAT]) assert.equal(r.cases[id].statut, 'a-prouver', id);
  const n = run(journal({ balance: bal }), P);
  assert.deepEqual(n.causes_globales, ['compte d\'attente 471000 : nature inconnue ; pièce qui la lève : non nommée en config']);
  assert.deepEqual(justes(n), []);
  // un 467 repris du même montant ne change rien (aucune contrepartie déduite d'une égalité)
  const e = run(journal({ balance: { ...bal, '467000': b(0, 10000), '101300': b(0, 140000) } }), P, cfg);
  assert.deepEqual(justes(e), []); assert.ok(e.causes_globales.includes('compte d\'attente 471000 : nature inconnue ; pièce qui la lève : non nommée en config'));
});

test('causes-3 (M1, M2) : pièce entre deux auxiliaires du même collectif lu : non globale ; 068, 175, leurs totaux et le résultat jamais justes ; une case hors du collectif juste', () => {
  const r = run(journal({ statuts: [DK()] }), P);
  assert.deepEqual(r.causes_globales, []);
  for (const id of [...COLLECTIF, ...TOTAUX_COL, ...RESULTAT]) assert.notEqual(r.cases[id].statut, 'juste', id);
  for (const id of COLLECTIF) assert.match(r.cases[id].raison, /pièce d'inventaire DK X-1 : écriture entre deux auxiliaires du même collectif 411000, effet net nul sur le collectif ; acte de TUP ou annonce légale à fournir/, id);
  assert.match(r.cases['2033-A|096'].raison, /dépend de 2033-A\|068 à prouver/);
  assert.match(r.cases['2033-A|176'].raison, /dépend de 2033-A\|175 à prouver/);
  assert.match(r.cases['2033-A|110'].raison, /dépend de 2033-A\|096 à prouver/); assert.match(r.cases['2033-A|180'].raison, /dépend de 2033-A\|176 à prouver/);
  // panne : au moins une case hors du collectif sort juste (sinon le test ne prouve pas la limite)
  for (const id of HORS) assert.equal(r.cases[id].statut, 'juste', id);
  for (const [id, c] of Object.entries(r.cases)) if (/** @type {any} */ (c).statut !== 'juste') continue; else assert.doesNotMatch(String(/** @type {any} */ (c).raison), /DK X-1/, id);
});

/** pièges : chacun reste global (aucune case juste), avec sa raison ; jumeau conforme = la pièce limitée (causes-3) */
const PIEGES = [
  ['montants inégaux', journal({ statuts: [DK([LIGNE('CLIA', 10000, 0), LIGNE('CLIB', 0, 9999)])] })],
  ['pièce non équilibrée', journal({ statuts: [DK([LIGNE('CLIA', 10000, 0), LIGNE('CLIB', 10000, 0)])] })],
  ['collectifs différents', journal({ statuts: [DK()], ouv: [OUV[0], { ...OUV[1], compte: '401000', debit: 0, credit: 20000 }, OUV[2]] })],
  ['collectif de l\'auxiliaire non lu', journal({ statuts: [DK()], ouv: [OUV[0], OUV[2]] })],
  ['auxiliaire sur deux collectifs à l\'ouverture', journal({ statuts: [DK()], ouv: [...OUV, { compte: '467000', aux: 'CLIB', debit: 0, credit: 1 }] })],
  ['collectif de l\'auxiliaire non lu', journal({ statuts: [DK()], ecritures: [] })], // à-nouveaux absents
  ['plus de deux lignes', journal({ statuts: [DK([LIGNE('CLIA', 10000, 0), LIGNE('CLIB', 0, 5000), LIGNE('CLIB', 0, 5000)])] })],
  ['lignes illisibles', journal({ statuts: [DK([LIGNE('CLIA', 100.5, 0), LIGNE('CLIB', 0, 100.5)])] })],
  ['lignes illisibles', journal({ statuts: [DK([LIGNE('', 10000, 0), LIGNE('CLIB', 0, 10000)])] })],
  ['lignes illisibles', journal({ statuts: [{ ...DK(), lignes: undefined }] })], // jeu de journal sans les lignes du statut
  ['lignes illisibles', journal({ statuts: [{ ...DK(), comptes: ['CLIA', 'CLIB', 'CLIC'] }] })], // comptes cités ≠ comptes des lignes
  ['deux auxiliaires distincts attendus', journal({ statuts: [DK([LIGNE('CLIA', 10000, 0), LIGNE('CLIA', 0, 10000)])] })],
  // relecture MOYEN 1 (garde « ligne hors auxiliaire ») : code tout en chiffres sans case (un compte du plan avec case passe par M3, causes-5),
  // même quand une ligne d'ouverture porte ce code en auxiliaire sur le collectif ; sans la garde : limitée au collectif
  ['ligne hors auxiliaire', journal({ statuts: [DK([LIGNE('000017', 10000, 0), LIGNE('CLIB', 0, 10000)])], ouv: [{ ...OUV[0], aux: '000017' }, OUV[1], OUV[2]] })],
  ['ligne hors auxiliaire', journal({ statuts: [DK([LIGNE('CLIA', 10000, 0), LIGNE('000017', 0, 10000)])], ouv: [...OUV, { compte: COL, aux: '000017', debit: 1, credit: 0 }] })],
  // relecture MOYEN 2 (garde « un seul sens par ligne ») : [A débit 100 ; B débit 50 et crédit 100], pièce non équilibrée
  ['lignes illisibles', journal({ statuts: [DK([LIGNE('CLIA', 10000, 0), LIGNE('CLIB', 5000, 10000)])] })], // sans la garde : limitée
  ['lignes illisibles', journal({ statuts: [DK([LIGNE('CLIA', 10000, 10000), LIGNE('CLIB', 0, 10000)])] })],
];
for (const [raison, j] of PIEGES) {
  test(`causes-4 piège DK « ${raison} » : reste une cause globale, aucune case juste ; jumeau conforme limité`, () => {
    const r = run(j, P);
    assert.deepEqual(justes(r), []);
    assert.equal(r.causes_globales.length, 1);
    assert.equal(r.causes_globales[0], `pièce d'inventaire DK X-1 : pièce hors rubrique : à classer (comptes cités sans case : ${raison})`);
    const t = run(journal({ statuts: [DK()] }), P);
    assert.deepEqual(t.causes_globales, []); assert.ok(justes(t).length > 0);
  });
}

test('causes-5 (M3) : pièce mêlant comptes généraux et auxiliaires : comptes généraux par leurs cases, auxiliaire par son collectif lu, sinon global', () => {
  const mix = { quoi: 'pièce d\'inventaire DK Y-1', statut: 'a-prouver', raison: 'pièce attendue (inventée)', comptes: ['613200', 'CLIA'], lignes: [LIGNE('613200', 10000, 0), LIGNE('CLIA', 0, 10000)] };
  const r = run(journal({ statuts: [mix] }), P);
  assert.deepEqual(r.causes_globales, []);
  for (const id of ['2033-B|242', ...COLLECTIF]) { assert.equal(r.cases[id].statut, 'a-prouver', id); assert.match(r.cases[id].raison, /DK Y-1 : pièce attendue/, id); }
  assert.equal(r.cases['2033-A|084'].statut, 'juste'); // panne : la limite garde une case juste
  // auxiliaire sans collectif lu : global, jamais un effet supposé
  const g = run(journal({ statuts: [{ ...mix, comptes: ['613200', 'CLIX'], lignes: [LIGNE('613200', 10000, 0), LIGNE('CLIX', 0, 10000)] }] }), P);
  assert.deepEqual(justes(g), []);
  assert.deepEqual(g.causes_globales, ['pièce d\'inventaire DK Y-1 : pièce attendue (inventée) (compte CLIX sans case : collectif de l\'auxiliaire non lu)']);
});

test('causes-6 (M3) : pièce de créance douteuse du même auxiliaire : reçoit aussi la cause de la pièce entre auxiliaires', () => {
  const rcdo = { quoi: 'pièce d\'inventaire DK Z-1', statut: 'a-prouver', raison: 'comptes du débiteur (inventé)', comptes: ['416000', '491000', '681740', 'CLIA'],
    lignes: [LIGNE('416000', 5000, 0), LIGNE('CLIA', 0, 5000), LIGNE('681740', 2000, 0), LIGNE('491000', 0, 2000)] }; // inventé
  const r = run(journal({ statuts: [DK(), rcdo] }), P);
  assert.deepEqual(r.causes_globales, []);
  const ids = Object.entries(r.cases).filter(([, c]) => /DK Z-1/.test(String(/** @type {any} */ (c).raison))).map(([k]) => k);
  assert.ok(ids.length > 0);
  for (const id of ids) assert.match(r.cases[id].raison, /DK X-1 : écriture entre deux auxiliaires/, id);
  assert.ok(ids.some((id) => id.startsWith('2033-B|')), 'case de charge de la provision touchée');
  assert.equal(r.cases['2033-A|084'].statut, 'juste');
});

test('causes-7 : une seule cause globale (banque, attente ou pièce non limitable) : compteur 0 juste', () => {
  const cfg = { ...CFG, leve_attente: { '471000': 'pièce inventée' } };
  for (const [j, c] of [[journal({ statuts: [BANQUE] }), CFG], [journal({ balance: { '471000': b(10000, 0, 'a-prouver'), '512000': b(190000, 40000) } }), cfg], [PIEGES[0][1], CFG]]) {
    const r = run(j, P, /** @type {any} */ (c));
    assert.equal(r.compteur.justes, 0); assert.equal(r.compteur.etape38.justes, 0);
  }
});

// lot FCI-34-attente-cg-1 : la cause globale est écrite depuis le champ structuré des contrôles : segment fixe et capture non rangée = contexte
// lié C-BANQUE-REPRISE (jamais un papier), contrôle faux = bloquant, pièce qui la lève (recherche notée en config) = P-RELEVES-BANQUE
test('causes-8 (M4) : texte de la cause banque, morceau par morceau : seule la pièce qui la lève est un papier en attente ; contrôle faux bloquant', () => {
  const F = journalDe('FCI');
  const statuts = /** @type {any[]} */ ([]);
  const j = { ecritures: [{ source: 'banque-cabinet-x', date: `${AN}-01-05`, lignes: [] }], controles: { virement_interne_solde: 0 }, balance: {} };
  controlerBanqueCabinet(j, { od: [], refus: [] }, F, statuts, true, []);
  const s = statuts[0];
  assert.equal(s.leve, texteLeve(F.banque_cabinet));
  const r = run(journal({ statuts: [s] }), P);
  const cause = r.causes_globales[0];
  const segs = /** @type {string[]} */ (decouperRaison(cause));
  const papier = (/** @type {string} */ x) => LIASSE_ATTENTE.papiers.find((p) => p.re.some((re) => re.test(x)));
  const ranges = segs.map((x) => [x, papier(x) ? papier(x).id : 'bloquant']);
  assert.deepEqual(ranges.filter(([, p]) => p !== 'bloquant'), [[`pièce qui la lève : ${s.leve}`, 'P-RELEVES-BANQUE']]);
  const lie = (/** @type {string} */ x) => LIASSE_ATTENTE.contextes.some((c) => c.id === 'C-BANQUE-REPRISE' && c.textes.includes(x));
  assert.ok(ranges.some(([x, p]) => /capture non rangée en base/.test(x) && p === 'bloquant' && lie(x)), 'capture non rangée : contexte lié, jamais un papier');
  assert.ok(ranges.some(([x]) => /^banque reprise du cabinet : mouvements repris /.test(x) && lie(x)));
  assert.ok(ranges.some(([x]) => x === 'contrôle de la banque reprise faux : réception sur le compte suivi non vérifiée'));
  assert.equal(ranges.length, segs.length);
  const e = compterEtape38({ 'X|1': { statut: 'a-prouver', raison: cause } }, { cases: [{ formulaire: 'X', case: '1' }] }, { journal: null });
  assert.equal(e.bloquantes, 1); assert.deepEqual(e.papiers.map((p) => p.id), ['P-RELEVES-BANQUE']);
  // papier seul (capture et contrôles lus) : en attente ; texte sans pièce : bloquant
  assert.equal(compterEtape38({ 'X|1': { statut: 'a-prouver', raison: `pièce qui la lève : ${s.leve}` } }, { cases: [{ formulaire: 'X', case: '1' }] }).en_attente, 1);
  // compte d'attente : texte unique refusé (non nommée en config) : bloquante
  const a = 'compte d\'attente 471000 : nature inconnue ; pièce qui la lève : non nommée en config';
  assert.equal(compterEtape38({ 'X|1': { statut: 'a-prouver', raison: a } }, { cases: [{ formulaire: 'X', case: '1' }] }).bloquantes, 1);
});

test('causes-9 : config FCI réelle : pièce qui lève chaque cause nommée ; nom de banque seulement en config, motif générique', () => {
  const F = journalDe('FCI');
  const B = F.banque_cabinet;
  assert.equal(typeof B.banque, 'string'); assert.ok(B.banque.trim());
  const t = texteLeve(B);
  assert.ok(t && t.includes(B.banque) && !/[{}]/.test(t), 'pièce de la banque non nommée en config');
  assert.match(t, /lettre de clôture/);
  // lot FCI-34-attente-cg-1 : une entrée par ligne (le texte unique du lot FCI-34-471-2 est remplacé) ; papier de la dette nommé (administrateur)
  assert.ok(Array.isArray(F.leve_attente[F.attente]) && F.leve_attente[F.attente].some((/** @type {any} */ x) => /administrateur/.test(x.papier)) && F.leve_attente[F.attente].every((/** @type {any} */ x) => !/;/.test(x.papier)), 'pièce du compte d\'attente non nommée en config');
  const P1 = LIASSE_ATTENTE.papiers.find((p) => p.id === 'P-RELEVES-BANQUE');
  assert.ok(P1 && P1.motifs.every((m) => !m.includes(B.banque)));
  assert.equal(texteLeve({ ...B, leve: undefined }), null); assert.equal(texteLeve({ ...B, banque: '' }), null);
});

test('causes-10 : journal : statut de pièce d\'inventaire non écrite porte ses lignes (compte, débit, crédit) ; banque reprise porte la pièce qui la lève', () => {
  const pc = { journal: 'DK', piece: 'X-1', date: `${AN + 1}-01-01`, rubriques: [], statut: 'a-prouver', raisons: ['pièce hors rubrique : à classer'], lignes: [{ compte: 'CLIA', libelle: 'x', debit: 10000, credit: 0 }, { compte: 'CLIB', libelle: 'x', debit: 0, credit: 10000 }] }; // inventé
  const r = journalEntite({ an: AN + 1, cfg: { comptes: {}, attente: '471000', ouverture: { code: 'AN', lib: 'A-nouveaux' }, od: { inventaire: { journal: 'OD' } } },
    classement: null, fec: [], releves: null, suivants: [], fiches: [], gl: null, inventaire: { version_code: VERSION_INVENTAIRE, pieces: [pc] } });
  const s = r.statuts.find((/** @type {any} */ x) => x.quoi === 'pièce d\'inventaire DK X-1');
  assert.deepEqual(s.lignes, [{ compte: 'CLIA', debit: 10000, credit: 0 }, { compte: 'CLIB', debit: 0, credit: 10000 }]);
  assert.deepEqual(s.comptes, ['CLIA', 'CLIB']);
  const st = /** @type {any[]} */ ([]);
  controlerBanqueCabinet({ ecritures: [], controles: {}, balance: {} }, { od: [], refus: [] }, journalDe('FCI'), st, true, []);
  assert.equal(st[0].leve, texteLeve(journalDe('FCI').banque_cabinet)); assert.ok(st[0].leve);
});

test('causes-11 : versions montées de 1', () => {
  assert.equal(VERSION_LIASSE_ENTITE, 'liasse-entite-45');
  assert.equal(LIASSE_ATTENTE.version, 'liasse-attente-11');
});
