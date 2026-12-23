// Lot A-5a-2b1, action 24 (feuille de route LMNP 2025 : clôture ; le lot A-5a-2b, refusé par sa 2e relecture, est découpé en
// A-5a-2b1 et A-5a-2b2, règle des 2 relectures au plus). Tests écrits AVANT le code (compta/preuves/regularisation.js).
// Données inventées (dépôt public). Ce lot : 418 (séjours finis non versés) et 1648 (intérêts courus) + comparaison au FEC +
// contrôle bloquant ; 401, 408 et 486 marqués « non traités dans ce lot » (jamais égaux). Règle : tout séjour ou échéance fourni
// qui n'entre dans aucun cas prévu = cause, jamais « egal » 0 en silence.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { regularisationLmnp, controlerRegularisation, VERSION_REGULARISATION } from '../compta/preuves/regularisation.js';
import { construireJournal } from '../compta/faits/journal.js';

const CFG = createRequire(import.meta.url)('../config/fin-lmnp.json').regularisation;
// définition des comptes (PCG) non lue : tout élément est « à prouver » ; les cas nominaux injectent une config où elle serait lue
const LU = { ...CFG, comptes_source_lue: true };
// lot A-5a-2b2 : les cinq comptes sont traités ; le marquage « non traité » reste testé sur une config limitée à 418 et 1648
const LU1 = { ...LU, comptes_traites: ['418', '1648'] };
const fec = [
  { cle: 'a1', journal: 'OD', date: '2025-12-31', compte: '418100', libelle: 'PAR NUITEE BXVILLA', debit: 45600, credit: 0 }, // inventé
  { cle: 'a2', journal: 'OD', date: '2025-12-31', compte: '706000', libelle: 'PAR NUITEE BXVILLA', debit: 0, credit: 45600 }, // inventé
];
const sejours = [
  { cle: 's1', bien: 'bxvilla', plateforme: 'nuitee', fin: '2025-12-30', net: 45600, verse_le: '2026-01-02', lu: true }, // inventé
  { cle: 's2', bien: 'bxvilla', plateforme: 'nuitee', fin: '2025-12-20', net: 30000, verse_le: '2025-12-21', lu: true }, // inventé
  { cle: 's3', bien: 'bxvilla', plateforme: 'nuitee', debut: '2026-01-02', fin: '2026-01-05', net: 10000, verse_le: '2026-01-06', lu: true }, // inventé
];
const echeances = [
  { cle: 'e0', pret: 'pret-x', ref: 'PRETXA', bien: 'bxvilla', du: '2025-11-05', au: '2025-12-05', interets: 3200 }, // inventé
  { cle: 'e1', pret: 'pret-x', ref: 'PRETXA', bien: 'bxvilla', du: '2025-12-05', au: '2026-01-05', interets: 3100 }, // inventé
];
const fec0 = [{ cle: 'z1', journal: 'BQ', date: '2025-06-01', compte: '512000', libelle: 'X', debit: 1, credit: 0 }, { cle: 'z2', journal: 'BQ', date: '2025-06-01', compte: '706000', libelle: 'X', debit: 0, credit: 1 }]; // inventé
// complétude des sources PROUVÉE (sinon jamais « egal ») : posée dans les cas nominaux, false par défaut
const base = { an: 2025, fec, fecComplet: true, journauxOuverture: ['AN'], sejours, sejoursComplets: true, echeances, prets: ['pret-x'], echeancesCompletes: true, biens: [{ id: 'bxvilla' }], quotePart: [], cfg: LU };
const cpt = (/** @type {any} */ r, /** @type {string} */ c) => r.comptes.find((/** @type {any} */ x) => x.compte === c);
const rs = (/** @type {any} */ c) => c.causes.map((/** @type {any} */ x) => x.raison);
const el = (/** @type {any} */ r, /** @type {string} */ c, /** @type {string} */ k) => cpt(r, c).elements.find((/** @type {any} */ e) => e.cle === k);
const avecCause = (/** @type {any} */ c, /** @type {string} */ r, /** @type {any} */ x = {}) => c.causes.some((/** @type {any} */ y) => y.raison === r && Object.entries(x).every(([k, v]) => y[k] === v));

test('A-5a-2b1 : version, cinq comptes, 401/408/486 non traités dans ce lot (jamais égaux, raison fermée)', () => {
  const r = regularisationLmnp({ ...base, cfg: LU1 });
  assert.equal(r.version, VERSION_REGULARISATION); assert.equal(r.version, CFG.version);
  assert.deepEqual(r.comptes.map((/** @type {any} */ x) => x.compte), ['401', '408', '418', '486', '1648']);
  for (const c of ['401', '408', '486']) {
    const x = cpt(r, c);
    assert.equal(x.statut, 'ecart'); assert.ok(rs(x).includes('non-traite-ce-lot')); assert.equal(x.elements.length, 0); assert.equal(x.appli, 0);
  }
  // même avec un FEC à 0 sur ces comptes : jamais « egal » 0
  const vide = regularisationLmnp({ ...base, fec: fec0, cfg: LU1 });
  for (const c of ['401', '408', '486']) assert.equal(cpt(vide, c).statut, 'ecart');
});

test('A-5a-2b1 : 418 = séjour fini dans l\'exercice versé après le 31/12, égal au FEC au centime (mot du bien)', () => {
  const c = cpt(regularisationLmnp(base), '418');
  assert.equal(c.fec, 45600); assert.equal(c.appli, 45600); assert.equal(c.statut, 'egal');
  assert.deepEqual(c.elements.map((/** @type {any} */ e) => [e.cle, e.statut, e.ecriture]), [['s1', 'prouve', 'a1']]);
});

test('A-5a-2b1 : définition des comptes non lue (config réelle) : tout élément reste à prouver, sauf 418 et 1648 (textes lus)', () => {
  const r = regularisationLmnp({ ...base, cfg: CFG });
  assert.equal(CFG.comptes_source_lue, false);
  // lot A24b : définition du 418 lue à son tour (config › comptes.418.source_lue) ; 401, 408 et 486 pas encore
  assert.equal(el(r, '418', 's1').statut, 'prouve');
  assert.deepEqual(Object.entries(CFG.comptes).filter(([, d]) => /** @type {any} */ (d).source_lue === true).map(([c]) => c).sort(), ['1648', '418']);
  // lot A24a1 : définition du 1648 lue dans le plan de comptes officiel (config › comptes.1648.source_lue), les autres pas encore
  assert.ok(r.comptes.every((/** @type {any} */ c) => c.compte === '418' ? c.statut === 'egal' : (c.compte === '1648' || c.appli === 0) && c.statut === 'ecart'));
});

test('A-5a-2b1 : 418 jamais apparié par le montant seul', () => {
  const r = regularisationLmnp({ ...base, fec: fec.map((l) => ({ ...l, libelle: 'PAR DIVERS' })) });
  const c = cpt(r, '418');
  assert.equal(c.statut, 'ecart'); assert.ok(rs(c).includes('ecriture-cabinet-sans-piece')); assert.ok(rs(c).includes('piece-sans-ecriture-cabinet'));
});

test('A-5a-2b1 : séjour annulé ou net ≤ 0 : exclu avec cause (sejour-annule), jamais 418 négatif', () => {
  for (const s of [{ ...sejours[0], net: -45600 }, { ...sejours[0], net: 0 }, { ...sejours[0], annule: true }, { ...sejours[0], annule: '2025-12-29' }]) { // inventé
    const r = regularisationLmnp({ ...base, sejours: [s] });
    const c = cpt(r, '418');
    assert.equal(c.elements.length, 0); assert.ok(avecCause(c, 'sejour-annule', { cle: 's1' })); assert.equal(c.statut, 'ecart');
    assert.ok(r.od.every((/** @type {any} */ o) => o.lignes.every((/** @type {any} */ y) => y.debit >= 0 && y.credit >= 0)));
  }
});

test('A-5a-2b1 : séjour non lu, versement absent ou illisible, élément null : cause, jamais écarté en silence', () => {
  const t = (/** @type {any} */ s, /** @type {string} */ r) => assert.ok(rs(cpt(regularisationLmnp({ ...base, sejours: [s] }), '418')).includes(r), `${JSON.stringify(s)} → ${r}`);
  t({ ...sejours[0], lu: false }, 'sejour-non-lu');
  t({ ...sejours[0], fin: '2025-02-30' }, 'sejour-non-lu');
  t({ ...sejours[0], net: '456,00' }, 'sejour-non-lu');
  t({ ...sejours[0], lu: false, fin: '2027-01-01' }, 'sejour-non-lu'); // non lu : sa date n'est pas sûre, jamais « hors exercice »
  t({ ...sejours[0], verse_le: null }, 'versement-absent');
  t({ ...sejours[0], verse_le: '2026-13-01' }, 'sejour-non-lu');
  t(null, 'sejour-non-lu');
  t('s1', 'sejour-non-lu');
});

test('A-5a-2b1 : séjour hors des cas prévus = sejour-hors-cas ; hors exercice prévu = sans cause', () => {
  const t = (/** @type {any} */ s) => cpt(regularisationLmnp({ ...base, sejours: [s] }), '418');
  // fini après le 31/12, versé avant : produit constaté d'avance (487) non traité
  assert.ok(avecCause(t({ ...sejours[2], verse_le: '2025-12-28' }), 'sejour-hors-cas', { cle: 's3' }));
  // fini avant l'exercice, versé après le 31/12 : créance ancienne
  assert.ok(avecCause(t({ ...sejours[1], fin: '2024-12-20', verse_le: '2026-01-10' }), 'sejour-hors-cas', { cle: 's2' }));
  // fini avant l'exercice, jamais versé : versement absent
  assert.ok(avecCause(t({ ...sejours[1], fin: '2024-12-20', verse_le: null }), 'versement-absent', { cle: 's2' }));
  // cas prévus sans cause : fini et versé dans l'exercice ; fini et versé après ; fini avant, versé dans l'exercice
  for (const s of [sejours[1], sejours[2], { ...sejours[2], verse_le: null }, { ...sejours[1], fin: '2024-12-28', verse_le: '2025-01-03' }]) {
    const c = cpt(regularisationLmnp({ ...base, sejours: [s], fec: fec0 }), '418');
    assert.equal(c.statut, 'egal', JSON.stringify(s)); // FEC sans 418 : seul le séjour juge
  }
});

test('A-5a-2b1 : deux séjours ou deux échéances de même clé : à prouver (cle-en-double), aucun n\'est pris', () => {
  const r = regularisationLmnp({ ...base, sejours: [sejours[0], { ...sejours[0], net: 100 }] }); // inventé
  assert.ok(avecCause(cpt(r, '418'), 'cle-en-double', { cle: 's1' })); assert.equal(cpt(r, '418').elements.length, 0);
  const e = regularisationLmnp({ ...base, echeances: [echeances[0], echeances[1], { ...echeances[1], interets: 1 }] });
  assert.ok(avecCause(cpt(e, '1648'), 'cle-en-double', { cle: 'e1' })); assert.equal(cpt(e, '1648').elements.length, 0);
  assert.ok(avecCause(cpt(e, '1648'), 'echeance-31-12-absente', { pret: 'pret-x' }));
});

test('A-5a-2b1 : bien en quote-part non prouvée : 418 à prouver', () => {
  const s = regularisationLmnp({ ...base, sejours: [{ ...sejours[0], bien: 'by' }], biens: [{ id: 'by', nom: 'Bien Y' }], quotePart: ['Bien Y'] });
  assert.ok(el(s, '418', 's1').raisons.includes('quote-part-a-prouver'));
});

test('A-5a-2b1 : 1648 = intérêts lus de l\'échéance qui couvre le 31/12, courus au prorata (à prouver)', () => {
  const nonLu = { ...LU, comptes: { ...LU.comptes, 1648: { ...LU.comptes['1648'], prorata_lu: false } } };
  const c = cpt(regularisationLmnp({ ...base, cfg: nonLu }), '1648');
  // 26 jours (06/12 → 31/12) sur 31 (06/12 → 05/01) : 3100 × 26 / 31 = 2600
  assert.equal(c.elements.length, 1);
  assert.equal(c.elements[0].montant, 2600); assert.equal(c.elements[0].statut, 'a-prouver'); assert.ok(c.elements[0].raisons.includes('prorata-source-non-lue'));
  assert.equal(c.statut, 'ecart');
  const r = regularisationLmnp({ ...base, echeances: [{ ...echeances[1], interets: '31' }] });
  assert.ok(avecCause(cpt(r, '1648'), 'echeance-illisible', { cle: 'e1' }));
});

test('A-5a-2b1 : 1648 : prêt fourni sans échéance qui couvre le 31/12 = cause par prêt, jamais « egal » 0', () => {
  const t = (/** @type {any} */ o) => cpt(regularisationLmnp({ ...base, fec: fec0, cfg: { ...LU, prorata: { ...LU.prorata, lue: true } }, ...o }), '1648');
  // tableau tronqué au 05/12 (échéance suivante absente)
  const tr = t({ echeances: [echeances[0]] });
  assert.equal(tr.statut, 'ecart'); assert.ok(avecCause(tr, 'echeance-31-12-absente', { pret: 'pret-x' }));
  // pause : échéances avant et après, aucune ne couvre le 31/12
  const pause = t({ echeances: [echeances[0], { ...echeances[1], cle: 'e2', du: '2026-01-05', au: '2026-02-05' }] });
  assert.ok(avecCause(pause, 'echeance-31-12-absente', { pret: 'pret-x' }));
  // prêt de la liste sans aucune échéance
  const sans = t({ prets: ['pret-x', 'pret-y'] });
  assert.ok(avecCause(sans, 'echeance-31-12-absente', { pret: 'pret-y' }));
  // prêt d'une échéance hors de la liste : fourni aussi
  const hors = t({ echeances: [...echeances, { cle: 'e9', pret: 'pret-z', ref: 'PRETZB', du: '2025-10-01', au: '2025-11-01', interets: 10 }] }); // inventé
  assert.ok(avecCause(hors, 'echeance-31-12-absente', { pret: 'pret-z' }));
  // deux échéances qui couvrent le 31/12
  const ch = t({ echeances: [...echeances, { ...echeances[1], cle: 'e3', du: '2025-12-20' }] });
  assert.ok(avecCause(ch, 'echeance-chevauchement', { pret: 'pret-x' })); assert.equal(ch.elements.length, 0);
  // prêt remboursé : capital restant dû LU à 0 sur une échéance finie au plus tard le 31/12 = aucun intérêt couru, sans cause
  const fini = t({ echeances: [{ ...echeances[0], crd: 0 }] });
  assert.ok(!fini.causes.some((/** @type {any} */ x) => x.pret === 'pret-x'));
  // capital restant dû non lu, ou lu non nul : jamais « remboursé »
  for (const crd of [undefined, null, '0', 1]) assert.ok(avecCause(t({ echeances: [{ ...echeances[0], crd }] }), 'echeance-31-12-absente', { pret: 'pret-x' }), String(crd));
  // échéance sans prêt : illisible
  assert.ok(avecCause(t({ echeances: [{ ...echeances[1], pret: '' }] }), 'echeance-illisible', { cle: 'e1' }));
  assert.ok(rs(t({ echeances: [null] })).includes('echeance-illisible'));
});

test('A-5a-2b1 : sources omises (undefined ET null) : source-non-fournie, jamais 0 deviné', () => {
  for (const v of [undefined, null]) {
    assert.ok(rs(cpt(regularisationLmnp({ ...base, sejours: v }), '418')).includes('source-non-fournie'));
    assert.ok(rs(cpt(regularisationLmnp({ ...base, echeances: v }), '1648')).includes('source-non-fournie'));
    assert.ok(rs(cpt(regularisationLmnp({ ...base, prets: v }), '1648')).includes('source-non-fournie'));
    const q = regularisationLmnp({ ...base, quotePart: v });
    assert.ok(q.comptes.every((/** @type {any} */ c) => c.statut !== 'egal'));
  }
  const { sejours: _s, echeances: _e, prets: _p, ...sans } = base;
  const o = regularisationLmnp(/** @type {any} */ (sans));
  for (const c of ['418', '1648']) assert.ok(rs(cpt(o, c)).includes('source-non-fournie'), c);
});

test('A-5a-2b1 : FEC absent, vide ou illisible, journaux d\'ouverture absents : raison, jamais « egal »', () => {
  const f = regularisationLmnp({ ...base, fec: null });
  assert.deepEqual(f.raisons, ['fec-absent']); assert.ok(f.comptes.every((/** @type {any} */ x) => x.statut !== 'egal'));
  const v = regularisationLmnp({ ...base, fec: [] });
  assert.ok(v.raisons.includes('fec-vide')); assert.ok(v.comptes.every((/** @type {any} */ c) => c.statut !== 'egal'));
  const i = regularisationLmnp({ ...base, fec: [...fec, { cle: 'z', journal: 'OD', date: 'x', compte: '418100', debit: 1, credit: 0 }] });
  assert.ok(i.raisons.includes('fec-illisible')); assert.ok(i.comptes.every((/** @type {any} */ x) => x.statut !== 'egal'));
  for (const jo of [[], undefined, null, ['  ']]) {
    const r = regularisationLmnp({ ...base, journauxOuverture: /** @type {any} */ (jo) });
    assert.ok(r.raisons.includes('journaux-ouverture-absents')); assert.ok(r.comptes.every((/** @type {any} */ c) => c.statut !== 'egal'));
  }
});

test('A-5a-2b1 : écriture de clôture = datée du dernier jour (et d\'un journal de clôture de la config s\'il y en a)', () => {
  const r = regularisationLmnp({ ...base, fec: fec.map((l) => ({ ...l, date: '2025-12-30' })) });
  assert.equal(cpt(r, '418').elements[0].ecriture, null); assert.equal(cpt(r, '418').statut, 'ecart');
  const j = regularisationLmnp({ ...base, cfg: { ...LU, journaux_cloture: ['CL'] } });
  assert.equal(cpt(j, '418').elements[0].ecriture, null);
});

test('A-5a-2b1 : à-nouveau sur un compte extourné : extourne non branchée = compte à prouver', () => {
  const an = [
    { cle: 'n1', journal: 'AN', date: '2025-01-01', compte: '418100', libelle: 'A NOUVEAU', debit: 50000, credit: 0 }, // inventé
    { cle: 'n2', journal: 'OD', date: '2025-01-01', compte: '418100', libelle: 'EXT PAR', debit: 0, credit: 50000 }, // inventé
  ];
  const c = cpt(regularisationLmnp({ ...base, fec: [...an, ...fec] }), '418');
  assert.equal(c.fec, 45600); assert.equal(c.statut, 'ecart'); assert.ok(rs(c).includes('extourne-non-branchee'));
});

test('A-5a-2b1 bis : intérêts courus de l\'ouverture (1648 ou 1688) : dits à part, un compte égal sans eux n\'est plus dit égal', () => {
  const cloture = [...fec, { cle: 'c', journal: 'OD', date: '2025-12-31', compte: '164800', libelle: 'ICNE PRETXA', debit: 0, credit: 2600 }]; // inventé
  const sans = cpt(regularisationLmnp({ ...base, fec: cloture }), '1648');
  assert.deepEqual([sans.statut, sans.fec, sans.appli], ['egal', 2600, 2600]);
  for (const compte of ['164800', '168840']) {
    const an = [
      { cle: 'n1', journal: 'AN', date: '2025-01-01', compte, libelle: 'A NOUVEAU', debit: 0, credit: 2500 }, // inventé
      { cle: 'n2', journal: 'OD', date: '2025-01-01', compte, libelle: 'EXT INTERETS COURUS', debit: 2500, credit: 0 }, // inventé
    ];
    const c = cpt(regularisationLmnp({ ...base, fec: [...an, ...cloture] }), '1648');
    assert.deepEqual([c.statut, rs(c), c.fec, c.appli], ['ecart', ['extourne-non-branchee'], 2600, 2600], compte);
  }
});

test('A-5a-2b1 : écritures produites passées par le moteur commun du journal (équilibrées, aucune refusée, aucune négative)', () => {
  const r = regularisationLmnp(base);
  const cfg = { attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: {}, journaux: {}, contreparties: {} };
  const j = construireJournal({ an: 2025, cfg, od: r.od });
  assert.equal(j.controles.refusees.length, 0); assert.equal(j.controles.equilibre, true);
  assert.equal(j.balance['418100'].solde, 45600);
  assert.equal(j.balance['164800'].solde, -2600);
  // aucun 2e moteur de journal
  const src = readFileSync(new URL('../compta/preuves/regularisation.js', import.meta.url), 'utf8');
  assert.ok(!/numero|balance\s*\[|genererFEC/.test(src));
});

test('A-5a-2b1 : TEST BLOQUANT : chaque compte = FEC au centime ou écart avec cause (liste fermée) ; non traité jamais égal', () => {
  const r = regularisationLmnp(base);
  assert.deepEqual(controlerRegularisation(r, base), []);
  const casse = (/** @type {(x: any) => void} */ f) => { const x = structuredClone(r); f(x); return controlerRegularisation(x, base); };
  assert.ok(casse((x) => { cpt(x, '1648').statut = 'egal'; }).length > 0);
  assert.ok(casse((x) => { cpt(x, '1648').causes = []; }).length > 0);
  assert.ok(casse((x) => { cpt(x, '418').causes.push({ raison: 'inventee' }); }).length > 0);
  assert.ok(casse((x) => { cpt(x, '418').causes.push({ raison: 'constructor' }); }).length > 0, 'nom hérité d\'Object jamais pris pour une raison');
  assert.ok(casse((x) => { cpt(x, '418').elements[0].piece = null; }).length > 0, 'élément prouvé sans pièce');
  assert.ok(casse((x) => { cpt(x, '418').appli = 1; }).length > 0, 'appli recalculé depuis les éléments');
  assert.ok(casse((x) => { cpt(x, '418').elements[0].montant = -1; }).length > 0, 'élément négatif');
  const r1 = regularisationLmnp({ ...base, cfg: LU1 }), x1 = structuredClone(r1), c1 = cpt(x1, '401');
  c1.statut = 'egal'; c1.causes = []; c1.fec = 0; c1.appli = 0;
  assert.deepEqual(controlerRegularisation(r1, { ...base, cfg: LU1 }), []);
  assert.ok(controlerRegularisation(x1, { ...base, cfg: LU1 }).length > 0, 'compte non traité égal');
  assert.ok(casse((x) => { x.comptes = x.comptes.filter((/** @type {any} */ c) => c.compte !== '486'); }).length > 0, 'compte manquant');
});

test('A-5a-2b1 : liste fermée des raisons, config ↔ code dans les deux sens (sans filtre)', () => {
  const src = readFileSync(new URL('../compta/preuves/regularisation.js', import.meta.url), 'utf8');
  const code = new Set([...src.matchAll(/\bR\('([a-z0-9-]+)'\)/g)].map((m) => m[1]));
  const conf = new Set(Object.keys(CFG.raisons));
  for (const k of conf) assert.ok(code.has(k), `raison de la config jamais produite : ${k}`);
  for (const k of code) assert.ok(conf.has(k), `raison produite hors config : ${k}`);
  const brutes = [...src.matchAll(/raison: '([a-z0-9-]+)'|raisons?\.push\('([a-z0-9-]+)'\)/g)];
  assert.deepEqual(brutes.map((m) => m[0]), []);
  // comptes traités : tous dans comptes
  for (const c of CFG.comptes_traites) assert.ok(Object.hasOwn(CFG.comptes, c), c);
});

// ——— 1re relecture du lot A-5a-2b1 (« non ») : chaque point devient un test inventé, vu en échec avant le code ———
const odDe = (/** @type {any} */ r, /** @type {string} */ src) => r.od.find((/** @type {any} */ o) => o.source === src);
const PL = { ...LU, prorata: { ...LU.prorata, lue: true } };

test('2b1 relecture G1 : quote-part absente ou null, séjour ou échéance sans bien : élément à prouver, ligne od comprise', () => {
  for (const quotePart of [undefined, null]) {
    const r = regularisationLmnp({ ...base, quotePart, cfg: PL });
    for (const [c, k] of [['418', 's1'], ['1648', 'e1']]) {
      const e = el(r, c, k);
      assert.equal(e.statut, 'a-prouver', `${c} ${quotePart}`); assert.ok(e.raisons.includes('quote-part-a-prouver'));
      const o = odDe(r, `regul-${c}-${k}`);
      assert.ok(o.lignes.every((/** @type {any} */ y) => y.statut === 'a-prouver' && Object.hasOwn(CFG.raisons, y.raison)), `${c} od`);
    }
  }
  const sb = regularisationLmnp({ ...base, sejours: [{ ...sejours[0], bien: undefined }] });
  assert.equal(el(sb, '418', 's1').statut, 'a-prouver'); assert.ok(el(sb, '418', 's1').raisons.includes('bien-non-lu'));
  const eb = regularisationLmnp({ ...base, cfg: PL, echeances: [echeances[0], { ...echeances[1], bien: '' }] });
  assert.ok(el(eb, '1648', 'e1').raisons.includes('bien-non-lu'));
  // quote-part appliquée au 1648 : bien du prêt en quote-part non prouvée = à prouver
  const qp = regularisationLmnp({ ...base, cfg: PL, quotePart: ['bxvilla'] });
  assert.ok(el(qp, '1648', 'e1').raisons.includes('quote-part-a-prouver'));
  assert.ok(el(qp, '418', 's1').raisons.includes('quote-part-a-prouver'));
});

test('2b1 relecture G2 : entrée de prêt illisible (12, null, \'\', objet sans échéances) = cause par prêt', () => {
  const r = regularisationLmnp({ ...base, cfg: PL, prets: /** @type {any} */ (['pret-x', 12, null, '', { id: 'pret-y' }]) });
  const c = cpt(r, '1648');
  assert.equal(c.causes.filter((/** @type {any} */ x) => x.raison === 'pret-illisible').length, 4); assert.equal(c.statut, 'ecart');
  for (const rang of [1, 2, 3, 4]) assert.ok(avecCause(c, 'pret-illisible', { rang }), String(rang));
  assert.ok(avecCause(cpt(regularisationLmnp({ ...base, prets: /** @type {any} */ ('pret-x') }), '1648'), 'entree-illisible', { champ: 'prets' }));
});

test('2b1 relecture G3 : « remboursé » seulement si la DERNIÈRE échéance connue a un capital restant dû lu à 0', () => {
  const t = (/** @type {any[]} */ es) => cpt(regularisationLmnp({ ...base, fec: fec0, cfg: PL, echeances: es }), '1648');
  const e0 = { ...echeances[0], crd: 0 };
  // une échéance plus tardive (sans crd à 0) après celle à 0 : jamais remboursé
  assert.ok(avecCause(t([e0, { ...echeances[0], cle: 'e5', du: '2025-12-05', au: '2025-12-20', crd: 500 }]), 'echeance-31-12-absente', { pret: 'pret-x' }));
  // crd à 0 sur une échéance ancienne, dernière échéance sans crd lu : jamais remboursé
  assert.ok(avecCause(t([{ ...e0, cle: 'e6', du: '2025-05-05', au: '2025-06-05' }, echeances[0]]), 'echeance-31-12-absente', { pret: 'pret-x' }));
  // deux dernières échéances à la même date de fin : jamais remboursé
  assert.ok(avecCause(t([e0, { ...e0, cle: 'e7', du: '2025-11-20' }]), 'echeance-31-12-absente', { pret: 'pret-x' }));
  // dernière échéance à 0, aucune après : remboursé, sans cause
  assert.ok(!t([{ ...e0, cle: 'e8', du: '2025-05-05', au: '2025-06-05', crd: 900 }, e0]).causes.some((/** @type {any} */ x) => x.pret === 'pret-x'));
});

test('2b1 relecture G4 : prorata arrondi à 0 = cause (part-nulle), jamais un élément jeté en silence', () => {
  // lot A24a1 : échéance tombée le 31/12 (aucun jour couru) = rien à passer, sans cause ; un arrondi à 0 reste une cause
  const nul = cpt(regularisationLmnp({ ...base, fec: fec0, cfg: PL, echeances: [echeances[0], { ...echeances[1], du: '2025-12-31', au: '2026-01-31' }] }), '1648'); // inventé
  assert.equal(nul.elements.length, 0); assert.ok(!rs(nul).includes('part-nulle'));
  for (const e of [{ ...echeances[1], du: '2025-12-30', au: '2026-02-28', interets: 1 }]) { // inventé
    const c = cpt(regularisationLmnp({ ...base, fec: fec0, cfg: PL, echeances: [echeances[0], e] }), '1648');
    assert.equal(c.statut, 'ecart'); assert.ok(avecCause(c, 'part-nulle', { cle: 'e1' }), JSON.stringify(e)); assert.equal(c.elements.length, 0);
  }
});

test('2b1 relecture G5 : FEC sans ligne de l\'exercice = fec-vide ; ligne hors exercice jamais filtrée en silence', () => {
  const hors = regularisationLmnp({ ...base, fec: [...fec, { cle: 'a9', journal: 'OD', date: '2026-01-02', compte: '418100', libelle: 'X', debit: 0, credit: 45600 }, { cle: 'b9', journal: 'OD', date: '2026-01-02', compte: '512000', libelle: 'X', debit: 45600, credit: 0 }] }); // inventé
  assert.ok(hors.raisons.includes('ligne-hors-exercice')); assert.ok(hors.comptes.every((/** @type {any} */ c) => c.statut !== 'egal'));
  const vieux = regularisationLmnp({ ...base, fec: fec0.map((l) => ({ ...l, date: '2024-06-01' })) });
  assert.ok(vieux.raisons.includes('fec-vide')); assert.ok(vieux.raisons.includes('ligne-hors-exercice'));
});

test('2b1 relecture G6 : listes vides sans complétude prouvée (false par défaut) : jamais « egal »', () => {
  const r = regularisationLmnp({ ...base, fec: fec0, sejours: [], echeances: [], prets: [], sejoursComplets: undefined, echeancesCompletes: undefined });
  assert.ok(avecCause(cpt(r, '418'), 'sejours-non-complets')); assert.ok(avecCause(cpt(r, '1648'), 'echeances-non-completes'));
  assert.ok(['418', '1648'].every((c) => cpt(r, c).statut === 'ecart'));
  const { fecComplet: _f, ...sansF } = base;
  const f = regularisationLmnp(sansF);
  assert.ok(f.raisons.includes('fec-non-complet')); assert.ok(f.comptes.every((/** @type {any} */ c) => c.statut !== 'egal'));
  // complétude prouvée et listes vides : égal (FEC sans ligne sur ces comptes)
  const ok = regularisationLmnp({ ...base, fec: fec0, sejours: [], echeances: [], prets: [] });
  assert.equal(cpt(ok, '418').statut, 'egal'); assert.equal(cpt(ok, '1648').statut, 'egal');
});

test('2b1 relecture MOYEN : appariement sans mot générique (pret, interets, icne, sejour…) ; ambigu = cause', () => {
  const ecr = [
    { cle: 'i1', journal: 'OD', date: '2025-12-31', compte: '164800', libelle: 'ICNE PRET INTERETS', debit: 0, credit: 2600 }, // inventé
    { cle: 'i2', journal: 'OD', date: '2025-12-31', compte: '661100', libelle: 'ICNE PRET INTERETS', debit: 2600, credit: 0 }, // inventé
  ];
  const r = regularisationLmnp({ ...base, cfg: PL, fec: [...fec, ...ecr], echeances: echeances.map((e) => ({ ...e, ref: 'PRET INTERETS' })) });
  const c = cpt(r, '1648');
  assert.equal(c.elements[0].ecriture, null); assert.ok(rs(c).includes('ecriture-cabinet-sans-piece'));
  for (const m of ['pret', 'emprunt', 'interets', 'icne', 'sejour']) assert.ok(CFG.mots_generiques.includes(m), m);
  // deux séjours au même montant et même bien, une seule écriture : jamais apparié au hasard
  const amb = regularisationLmnp({ ...base, sejours: [sejours[0], { ...sejours[0], cle: 's9' }] });
  assert.ok(rs(cpt(amb, '418')).includes('appariement-ambigu')); assert.ok(cpt(amb, '418').elements.every((/** @type {any} */ e) => e.ecriture === null));
});

test('2b1 relecture MOYEN : le contrôle bloquant RECALCULE le résultat depuis les entrées (égalité stricte)', () => {
  const r = regularisationLmnp(base);
  assert.deepEqual(controlerRegularisation(r, base), []);
  const casse = (/** @type {(x: any) => void} */ f) => { const x = structuredClone(r); f(x); return controlerRegularisation(x, base); };
  assert.ok(casse((x) => { cpt(x, '418').elements[0].ecriture = 'zz'; }).length > 0, 'écriture');
  assert.ok(casse((x) => { cpt(x, '418').fec = 1; cpt(x, '418').appli = 1; cpt(x, '418').elements[0].montant = 1; }).length > 0, 'totaux cohérents mais faux');
  assert.ok(casse((x) => { cpt(x, '1648').causes.pop(); }).length > 0, 'cause retirée');
  assert.ok(casse((x) => { x.od[0].lignes[0].debit += 1; x.od[0].lignes[1].credit += 1; }).length > 0, 'od');
  assert.ok(casse((x) => { x.raisons.push('fec-vide'); }).length > 0, 'raison ajoutée');
  assert.ok(controlerRegularisation(r, /** @type {any} */ (undefined)).length > 0, 'sans entrées : jamais conforme');
  assert.ok(controlerRegularisation(r, { ...base, sejours: [] }).length > 0, 'autres entrées');
});

test('2b1 relecture (c) : champ d\'entrée lu une fois ; getter qui lève = entrée illisible avec cause, jamais une exception', () => {
  const s = { ...sejours[0], get net() { throw new Error('x'); } };
  const r = regularisationLmnp({ ...base, sejours: [s] });
  assert.ok(avecCause(cpt(r, '418'), 'sejour-non-lu'));
  let n = 0; const compte = { ...echeances[1], get interets() { n += 1; return 3100; } };
  const e = regularisationLmnp({ ...base, echeances: [echeances[0], compte] });
  assert.ok(avecCause(cpt(e, '1648'), 'echeance-illisible')); assert.ok(n <= 1);
  const haut = { ...base, get sejours() { throw new Error('x'); } };
  assert.ok(avecCause(cpt(regularisationLmnp(haut), '418'), 'entree-illisible', { champ: 'sejours' }));
  const px = new Proxy([...echeances], {});
  assert.ok(avecCause(cpt(regularisationLmnp({ ...base, echeances: px }), '1648'), 'entree-illisible', { champ: 'echeances' }));
  const rv = Proxy.revocable({}, {}); rv.revoke();
  assert.ok(regularisationLmnp(/** @type {any} */ (rv.proxy)).raisons.includes('exercice-illisible'));
  assert.ok(regularisationLmnp({ ...base, fec: new Proxy(fec, {}) }).raisons.includes('fec-illisible'));
  assert.ok(regularisationLmnp({ ...base, quotePart: /** @type {any} */ (['bxvilla', 3]) }).comptes.every((/** @type {any} */ c) => c.statut !== 'egal'));
});

test('2b1 relecture FAIBLE : ligne od « à prouver » avec sa raison de la liste fermée (jamais null)', () => {
  const r = regularisationLmnp({ ...base, cfg: CFG });
  const ls = r.od.flatMap((/** @type {any} */ o) => o.lignes).filter((/** @type {any} */ y) => y.statut !== 'prouve');
  assert.ok(ls.length > 0);
  for (const y of ls) assert.ok(typeof y.raison === 'string' && Object.hasOwn(CFG.raisons, y.raison), JSON.stringify(y));
  // contrepartie inconnue (séjour) d'un élément prouvé : compte d'attente à prouver avec sa raison
  const p = regularisationLmnp(base);
  const cp = odDe(p, 'regul-418-s1').lignes[1];
  assert.equal(cp.compte, CFG.compte_attente); assert.equal(cp.raison, 'contrepartie-non-lue');
});
