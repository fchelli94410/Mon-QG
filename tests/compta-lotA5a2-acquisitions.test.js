// Lots A-5a-2a1 (inventaire) et A-5a-2a2 (preuve « facture + paiement au centime »), action 23 (acquisitions de l'exercice, case
// 028/182, par composants). Tests écrits AVANT le code (compta/preuves/acquisitions.js). Données inventées : aucun montant, nom ni compte réel
// (dépôt public) ; chaque montant porte la marque « inventé ».
// Test bloquant : sans pièce, aucun achat « prouvee » (facture-absente) ; à-nouveaux jamais des acquisitions ; terrain jamais
// amorti ; raisons de la liste fermée (config/fin-lmnp.json › acquisitions.raisons), config ↔ code dans les deux sens ; comparaison au
// FEC compte par compte recalculée par le contrôle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { acquisitionsLmnp, controlerAcquisitions, VERSION_ACQUISITIONS } from '../compta/preuves/acquisitions.js';

const CFG = createRequire(import.meta.url)('../config/fin-lmnp.json').acquisitions;
const SRC = readFileSync(new URL('../compta/preuves/acquisitions.js', import.meta.url), 'utf8');
const biens = [{ id: 'bx', nom: 'Bourgxyz', nomCourt: 'Bourgxyz' }, { id: 'by', nom: 'Villeqrs', nomCourt: 'Villeqrs' }];
// FEC inventé : 1 achat (bien au libellé), 1 achat sans bien, 1 achat doublé en charge, 1 entrée par apport (terrain + structure),
// 1 à-nouveau d'immobilisation (jamais une acquisition)
const fec = [
  { cle: 'f1', journal: 'AC', date: '2025-03-05', compte: '218420', libelle: 'ZORGLUB RENO VILLEQRS', debit: 123456, credit: 0, ecriture: 'e1' }, // inventé
  { cle: 'f1b', journal: 'AC', date: '2025-03-05', compte: '401000', libelle: 'ZORGLUB RENO VILLEQRS', debit: 0, credit: 123456, ecriture: 'e1' }, // inventé
  { cle: 'f2', journal: 'AC', date: '2025-07-22', compte: '218110', libelle: 'PLOMBIX CHAUFFE EAU', debit: 65432, credit: 0, ecriture: 'e2' }, // inventé
  { cle: 'f3', journal: 'AC', date: '2025-03-10', compte: '218430', libelle: 'GRUMPF ZAPLOU VILLEQRS', debit: 33333, credit: 0, ecriture: 'e3' }, // inventé
  { cle: 'f4', journal: 'AC', date: '2025-03-01', compte: '614000', libelle: 'STUDIO VILLEQRS', debit: 33333, credit: 0, ecriture: 'e4' }, // inventé
  { cle: 'f5', journal: 'OD', date: '2025-01-01', compte: '211400', libelle: 'TERRAIN BOURGXYZ', debit: 500000, credit: 0, ecriture: 'e5' }, // inventé
  { cle: 'f6', journal: 'OD', date: '2025-01-01', compte: '213400', libelle: 'STRUCTURE GROS OEUVRE BOURGXYZ', debit: 900000, credit: 0, ecriture: 'e5' }, // inventé
  { cle: 'f7', journal: 'OD', date: '2025-01-01', compte: '108000', libelle: 'INTEGRATION', debit: 0, credit: 1400000, ecriture: 'e5' }, // inventé
  { cle: 'f8', journal: 'AN', date: '2025-01-01', compte: '218400', libelle: 'A NOUVEAU', debit: 777700, credit: 0, ecriture: 'e8' }, // inventé
];
const base = { an: 2025, fec, journauxOuverture: ['AN'], biens, quotePart: [], actes: [], fecComplet: true };
const par = (/** @type {any} */ r, /** @type {string} */ cle) => r.acquisitions.find((/** @type {any} */ a) => a.cle === cle);
const ctl = (/** @type {any} */ r, /** @type {any} */ o = {}) => controlerAcquisitions(r, { an: 2025, fec, journauxOuverture: ['AN'], biens, quotePart: [], actes: [], fecComplet: true, ...o });

test('A-5a-2a1 (23) : version et structure ; à-nouveau, charge et 108 jamais des acquisitions', () => {
  const r = acquisitionsLmnp(base);
  assert.equal(r.version, VERSION_ACQUISITIONS);
  assert.equal(r.version, CFG.version);
  assert.equal(r.an, 2025);
  assert.deepEqual(r.acquisitions.map((/** @type {any} */ a) => a.cle).sort(), ['f1', 'f2', 'f3', 'f5', 'f6']);
  assert.equal(par(r, 'f8'), undefined);
  assert.ok(!r.comptes.some((/** @type {any} */ c) => c.compte === '218400'), 'aucun compte 218400 comparé : seule ligne en AN');
});

test('A-5a-2a1 (23) : sans pièce, aucun achat « prouvee » ; composant et durée', () => {
  const r = acquisitionsLmnp(base);
  for (const a of r.acquisitions) { assert.equal(a.statut, 'a-prouver', a.cle); assert.ok(a.raisons.length, a.cle); }
  assert.ok(par(r, 'f1').raisons.includes('facture-absente'));
  assert.equal(r.compte.prouvees, 0);
  const a = par(r, 'f1');
  assert.equal(a.bien, 'by');
  assert.equal(a.montant, 123456); // inventé
  assert.equal(a.plan.composant, 'mobilier-equipement');
  assert.equal(a.plan.duree_ans, null);
  assert.equal(a.plan.statut, 'a-prouver');
  assert.deepEqual(a.plan.raisons, ['duree-source-non-lue']);
  assert.equal(par(r, 'f2').plan.composant, 'installations-techniques');
  assert.ok(par(r, 'f2').raisons.includes('bien-inconnu'));
});

test('A-5a-2a1 (23) : plusieurs règles de composant = à prouver (jamais la première) ; aucune règle', () => {
  const f = { cle: 'fc', journal: 'AC', date: '2025-05-05', compte: '213100', libelle: 'TOITURE ET ETANCHEITE', debit: 4000, credit: 0, ecriture: 'ec' }; // inventé
  const g = { cle: 'fg', journal: 'AC', date: '2025-05-05', compte: '205000', libelle: 'LOGICIEL', debit: 4000, credit: 0, ecriture: 'eg' }; // inventé
  const r = acquisitionsLmnp({ ...base, fec: [...fec, f, g] });
  assert.equal(par(r, 'fc').plan.composant, null); assert.deepEqual(par(r, 'fc').plan.raisons, ['composant-plusieurs-regles']);
  assert.equal(par(r, 'fg').plan.composant, null); assert.deepEqual(par(r, 'fg').plan.raisons, ['composant-sans-regle']);
});

test('A-5a-2a1 (23) : même montant en charge au FEC (nom du bien dans le libellé) = double passage', () => {
  const a = par(acquisitionsLmnp(base), 'f3');
  assert.ok(a.raisons.includes('double-passage-charge'));
  assert.equal(a.double_passage, 'f4');
  const r = acquisitionsLmnp({ ...base, fec: [...fec, { cle: 'f4c', journal: 'OD', date: '2025-12-31', compte: '614000', libelle: 'ANNUL', debit: 0, credit: 33333, ecriture: 'e4c' }] }); // inventé
  assert.ok(!par(r, 'f3').raisons.includes('double-passage-charge'), 'contre-écriture au même compte');
  const r2 = acquisitionsLmnp({ ...base, fec: fec.map((l) => (l.cle === 'f4' ? { ...l, libelle: 'STUDIO BOURGXYZ' } : l)) });
  assert.ok(!par(r2, 'f3').raisons.includes('double-passage-charge'), 'charge d\'un autre bien, sans mot de l\'achat');
});

test('A-5a-2a1 (23) : apport (108 dans la même écriture, clé journal|écriture) ; terrain jamais amorti, plan à prouver', () => {
  const r = acquisitionsLmnp(base);
  const t = par(r, 'f5'), c = par(r, 'f6');
  assert.equal(t.terrain, true);
  assert.equal(t.plan.composant, 'terrain');
  assert.equal(t.plan.amortissable, false);
  assert.equal(t.plan.duree_ans, null);
  assert.equal(t.plan.statut, 'a-prouver');
  assert.deepEqual(t.plan.raisons, ['terrain-source-non-lue']);
  assert.ok(t.raisons.includes('terrain-acte-absent'));
  assert.ok(t.raisons.includes('apport-exploitant'));
  assert.equal(t.bien, 'bx');
  assert.equal(c.terrain, false);
  assert.equal(c.plan.composant, 'structure');
  assert.ok(c.raisons.includes('apport-exploitant'));
  // même numéro d'écriture dans un AUTRE journal : pas la même écriture (jamais le numéro seul)
  const autre = acquisitionsLmnp({ ...base, fec: fec.map((l) => (l.cle === 'f7' ? { ...l, journal: 'BQ' } : l)) });
  assert.ok(!par(autre, 'f5').raisons.includes('apport-exploitant'));
  assert.ok(!par(autre, 'f6').raisons.includes('apport-exploitant'));
});

test('A-5a-2a1 (23) : débit sans numéro d\'écriture = ecriture-inconnue (contrepartie non lue)', () => {
  const r = acquisitionsLmnp({ ...base, fec: fec.map((l) => (l.cle === 'f2' ? { ...l, ecriture: null } : l)) });
  assert.ok(par(r, 'f2').raisons.includes('ecriture-inconnue'));
  const b = acquisitionsLmnp({ ...base, fec: fec.map((l) => (l.cle === 'f2' ? { ...l, ecriture: '  ' } : l)) });
  assert.ok(par(b, 'f2').raisons.includes('ecriture-inconnue'));
});

test('A-5a-2a1 (23) : terrain = valeur de l\'acte × part lue dans l\'acte (au centime), non amorti', () => {
  const acte = { bien: 'bx', fichier: 'acte inventé', lu: true, valeur_acte: 2000000, part_terrain: { numerateur: 1, denominateur: 4 } }; // inventé
  const t = par(acquisitionsLmnp({ ...base, actes: [acte] }), 'f5');
  assert.equal(t.terrain_acte, 500000); // inventé
  assert.ok(!t.raisons.some((/** @type {string} */ x) => ['terrain-acte-absent', 'terrain-acte-non-lu', 'terrain-ecart-acte'].includes(x)));
  assert.equal(t.plan.amortissable, false);
  assert.ok(par(acquisitionsLmnp({ ...base, actes: [{ ...acte, part_terrain: { numerateur: 1, denominateur: 3 } }] }), 'f5').raisons.includes('terrain-ecart-acte'));
  assert.ok(par(acquisitionsLmnp({ ...base, actes: [{ ...acte, lu: false }] }), 'f5').raisons.includes('terrain-acte-non-lu'));
  assert.ok(par(acquisitionsLmnp({ ...base, actes: [{ ...acte, fichier: '' }] }), 'f5').raisons.includes('terrain-acte-non-lu'));
  assert.ok(par(acquisitionsLmnp({ ...base, actes: [acte, { ...acte, fichier: 'autre' }] }), 'f5').raisons.includes('terrain-acte-non-lu'));
  // acte déclaré par le nom du bien : ramené à son id
  assert.equal(par(acquisitionsLmnp({ ...base, actes: [{ ...acte, bien: 'Bourgxyz' }] }), 'f5').terrain_acte, 500000); // inventé
  const d = par(acquisitionsLmnp({ ...base, actes: [{ ...acte, valeur_acte: 1000001, part_terrain: { numerateur: 1, denominateur: 2 } }] }), 'f5'); // inventé
  assert.equal(d.terrain_acte, 500001); // inventé : demi-centime vers le haut (règle écrite)
  assert.ok(typeof CFG.terrain_arrondi === 'string' && CFG.terrain_arrondi.length > 20);
});

test('A-5a-2a1 (23) : la config ne donne jamais de durée ni d\'amortissement au terrain (test bloquant)', () => {
  for (const c of CFG.composants) {
    const terrain = c.comptes.some((/** @type {string} */ x) => CFG.comptes_terrain.some((/** @type {string} */ t) => x.startsWith(t)));
    if (terrain) { assert.equal(c.amortissable, false, c.id); assert.equal(c.duree_ans, null, c.id); }
    if (c.duree_ans != null) assert.equal(CFG.composants_source.lue, true, `${c.id} : durée sans source lue`);
  }
});

test('A-5a-2a1 (23) : bien à quote-part non prouvée (par id ou par nom), liste illisible', () => {
  assert.ok(par(acquisitionsLmnp({ ...base, quotePart: ['Villeqrs'] }), 'f1').raisons.includes('quote-part-a-prouver'));
  assert.ok(par(acquisitionsLmnp({ ...base, quotePart: ['by'] }), 'f1').raisons.includes('quote-part-a-prouver'));
  assert.ok(par(acquisitionsLmnp({ ...base, quotePart: ['Nullepartxyz'] }), 'f1').raisons.includes('quote-part-a-prouver'));
  assert.ok(!par(acquisitionsLmnp({ ...base, quotePart: ['bx'] }), 'f1').raisons.includes('quote-part-a-prouver'));
});

test('A-5a-2a1 (23) : crédit d\'un compte 20/21 et transfert 23 → 21 = à prouver avec raison', () => {
  const avoir = { cle: 'fa', journal: 'AC', date: '2025-06-01', compte: '218420', libelle: 'AVOIR ZORGLUB', debit: 0, credit: 1000, ecriture: 'ea' }; // inventé
  const t1 = { cle: 'ft1', journal: 'OD', date: '2025-06-02', compte: '213500', libelle: 'MISE EN SERVICE', debit: 7000, credit: 0, ecriture: 'et' }; // inventé
  const t2 = { cle: 'ft2', journal: 'OD', date: '2025-06-02', compte: '231000', libelle: 'MISE EN SERVICE', debit: 0, credit: 7000, ecriture: 'et' }; // inventé
  const r = acquisitionsLmnp({ ...base, fec: [...fec, avoir, t1, t2] });
  assert.equal(par(r, 'fa').statut, 'a-prouver'); assert.deepEqual(par(r, 'fa').raisons, ['credit-immobilisation']); assert.equal(par(r, 'fa').montant, -1000); // inventé
  assert.ok(par(r, 'ft1').raisons.includes('transfert-entre-immobilisations'));
  const c = r.comptes.find((/** @type {any} */ x) => x.compte === '218420');
  assert.equal(c.egal, false); assert.equal(c.fec, 123456); assert.equal(c.credits, -1000); // inventé
  // même numéro d'écriture dans un autre journal : pas un transfert
  const r2 = acquisitionsLmnp({ ...base, fec: [...fec, t1, { ...t2, journal: 'BQ' }] });
  assert.ok(!par(r2, 'ft1').raisons.includes('transfert-entre-immobilisations'));
});

test('A-5a-2a1 (23) : comparaison au FEC compte par compte ; jamais égal sans preuve', () => {
  const r = acquisitionsLmnp(base);
  const c = Object.fromEntries(r.comptes.map((/** @type {any} */ x) => [x.compte, x]));
  assert.equal(c['218420'].fec, 123456); assert.equal(c['218420'].appli, 0); assert.equal(c['218420'].egal, false); // inventé
  assert.ok(c['218420'].causes.includes('facture-absente'));
  assert.equal(r.compte.total, 5); assert.equal(r.compte.prouvees, 0); assert.equal(r.compte.a_prouver, 5);
});

test('A-5a-2a1 (23) : FEC absent, vide ou illisible ; journaux d\'ouverture inconnus', () => {
  assert.deepEqual(acquisitionsLmnp({ ...base, fec: null }).raisons, ['fec-absent']);
  assert.deepEqual(acquisitionsLmnp({ ...base, fec: [] }).raisons, ['fec-vide']);
  const b = acquisitionsLmnp({ ...base, fec: [...fec, { cle: 'fz', journal: null, date: '2025-02-02', compte: '614000', debit: 100, credit: 0 }] }); // inventé
  assert.ok(b.raisons.includes('fec-illisible'));
  assert.ok(b.comptes.every((/** @type {any} */ x) => x.egal === false));
  assert.ok(b.acquisitions.every((/** @type {any} */ a) => a.raisons.includes('fec-illisible')));
  for (const j of [[], undefined, null, [' ']]) {
    const r = acquisitionsLmnp({ ...base, journauxOuverture: /** @type {any} */ (j) });
    assert.ok(r.raisons.includes('journaux-ouverture-inconnus'), String(j));
    assert.ok(r.comptes.every((/** @type {any} */ c) => c.egal === false), String(j));
  }
});

test('A-5a-2a1 (23) : TEST BLOQUANT : contrôle conforme ; toute « prouvee », terrain amorti, raison inventée attrapés', () => {
  const r = acquisitionsLmnp(base);
  assert.deepEqual(ctl(r), []);
  const faux = structuredClone(r); Object.assign(par(faux, 'f1'), { statut: 'prouvee', raisons: [] });
  assert.ok(ctl(faux).some((x) => x.startsWith('f1')));
  const faux2 = structuredClone(r); par(faux2, 'f5').plan.amortissable = true;
  assert.ok(ctl(faux2).some((x) => x.startsWith('f5')));
  const faux3 = structuredClone(r); par(faux3, 'f2').raisons.push('raison-inventee');
  assert.ok(ctl(faux3).some((x) => x.startsWith('f2')));
  const faux4 = structuredClone(r); par(faux4, 'f2').raisons = [];
  assert.ok(ctl(faux4).some((x) => x.startsWith('f2')));
  const faux5 = structuredClone(r); par(faux5, 'f1').plan.duree_ans = 10;
  assert.ok(ctl(faux5).some((x) => x.startsWith('f1')));
});

test('A-5a-2a1 (23) : le contrôle recalcule les comptes (égal seulement si fec = appli au centime) et la liste', () => {
  const r = acquisitionsLmnp(base);
  const faux = structuredClone(r); const c = faux.comptes.find((/** @type {any} */ x) => x.compte === '218420');
  Object.assign(c, { appli: c.fec, egal: true, causes: [] });
  assert.ok(ctl(faux).some((x) => x.includes('218420')), 'égal sans preuve');
  const faux2 = structuredClone(r); faux2.comptes.find((/** @type {any} */ x) => x.compte === '218420').fec = 1; // inventé
  assert.ok(ctl(faux2).some((x) => x.includes('218420')), 'total du FEC faux');
  const faux3 = structuredClone(r); faux3.comptes = faux3.comptes.filter((/** @type {any} */ x) => x.compte !== '218420');
  assert.ok(ctl(faux3).some((x) => x.includes('218420')), 'compte manquant');
  const faux4 = structuredClone(r); faux4.acquisitions = faux4.acquisitions.filter((/** @type {any} */ a) => a.cle !== 'f2');
  assert.ok(ctl(faux4).some((x) => x.includes('f2')), 'débit 20/21 du FEC absent de la liste');
  const faux5 = structuredClone(r); faux5.acquisitions.push({ ...structuredClone(par(r, 'f1')), cle: 'f8', compte: '218400', montant: 777700 }); // inventé
  assert.ok(ctl(faux5).some((x) => x.includes('f8')), 'à-nouveau compté en acquisition');
  const faux6 = structuredClone(r); par(faux6, 'f1').montant = 1; // inventé
  assert.ok(ctl(faux6).some((x) => x.includes('f1')), 'montant différent du FEC');
});

test('A-5a-2a1 (23) : liste fermée des raisons, config ↔ code dans les deux sens (toutes les raisons R(…) du source)', () => {
  const code = new Set([...SRC.matchAll(/\bR\('([^']+)'\)/g)].map((m) => m[1]));
  for (const k of code) assert.ok(k in CFG.raisons, `raison du code absente de la config : ${k}`);
  for (const k of Object.keys(CFG.raisons)) assert.ok(code.has(k), `raison de la config jamais produite : ${k}`);
  // aucune raison écrite hors de R(…) : toute chaîne du source qui est une raison passe par R
  const brutes = [...SRC.matchAll(/(?<!R\()'([a-z0-9]+(?:-[a-z0-9]+)+)'/g)].map((m) => m[1]).filter((x) => x in CFG.raisons);
  assert.deepEqual(brutes, [], 'raison écrite sans R(…)');
  for (const a of acquisitionsLmnp(base).acquisitions) for (const x of [...a.raisons, ...a.plan.raisons]) assert.ok(x in CFG.raisons, x);
});

test('A-5a-2a1 (23) : toute clé de config lue par le code existe (FAIBLE)', () => {
  const lues = new Set([...SRC.matchAll(/\bcfg\.([a-z_]+)/g)].map((m) => m[1]));
  for (const k of lues) assert.ok(k in CFG, `clé lue mais absente de la config : ${k}`);
});

test('A-5a-2a1 (23) : le contrôle refuse une ligne 20/21 du FEC sans clé unique', () => {
  const f = fec.map((l) => (l.cle === 'f2' ? { ...l, cle: 'f1' } : l));
  assert.ok(ctl(acquisitionsLmnp({ ...base, fec: f }), { fec: f }).some((x) => x.includes('clé unique')));
});

// ---- Corrections de la 1re relecture du lot A-5a-2a1 (tests inventés, vus en échec avant le code) ----
test('A-5a-2a1 relecture (GRAVE 1) : FEC sans ligne datée de l\'exercice = fec-vide ; ligne hors exercice = raison, jamais filtrée', () => {
  const vieux = fec.map((l) => ({ ...l, date: l.date.replace('2025-', '2024-') }));
  const r = acquisitionsLmnp({ ...base, fec: vieux });
  assert.ok(r.raisons.includes('fec-vide'), 'aucune ligne de 2025');
  assert.ok(r.raisons.includes('ligne-hors-exercice'));
  const h = acquisitionsLmnp({ ...base, fec: [...fec, { cle: 'fh', journal: 'AC', date: '2026-01-03', compte: '218400', libelle: 'ZORGLUB', debit: 999, credit: 0, ecriture: 'eh' }] }); // inventé
  assert.ok(h.raisons.includes('ligne-hors-exercice'));
  assert.ok(!h.raisons.includes('fec-vide'));
  assert.ok(h.acquisitions.every((/** @type {any} */ a) => a.raisons.includes('ligne-hors-exercice')));
  assert.ok(h.comptes.every((/** @type {any} */ c) => c.egal === false));
  assert.ok('ligne-hors-exercice' in CFG.raisons);
});

test('A-5a-2a1 relecture (GRAVE 2) : le contrôle recalcule TOUT et exige l\'égalité stricte', () => {
  const r = acquisitionsLmnp(base);
  assert.deepEqual(ctl(r), []);
  const f1 = structuredClone(r); f1.comptes.push({ compte: '205999', fec: 0, credits: 0, appli: 0, egal: false, causes: ['facture-absente'] });
  assert.ok(ctl(f1).length, 'compte inventé');
  const f2 = structuredClone(r); f2.acquisitions.push({ ...structuredClone(par(r, 'f1')), cle: 'zz', source: 'autre' });
  assert.ok(ctl(f2).length, 'source autre');
  const f3 = structuredClone(r); f3.acquisitions.push(structuredClone(par(r, 'f1')));
  assert.ok(ctl(f3).length, 'doublon');
  const f4 = structuredClone(r); f4.compte.prouvees = 3;
  assert.ok(ctl(f4).length, 'compte.prouvees falsifié');
  const f5 = structuredClone(r); par(f5, 'f2').raisons = ['facture-absente'];
  assert.ok(ctl(f5).length, 'raisons retirées');
  const f6 = structuredClone(r); f6.raisons = [];
  const r6 = acquisitionsLmnp({ ...base, journauxOuverture: [] });
  const g6 = structuredClone(r6); g6.raisons = [];
  assert.ok(ctl(g6, { journauxOuverture: [] }).length, 'raison globale retirée');
  assert.deepEqual(ctl(f6), [], 'aucune raison globale à retirer');
  const f7 = structuredClone(r); f7.version = 'autre';
  assert.ok(ctl(f7).length, 'version');
  assert.ok(ctl(r, { an: 2024 }).length, 'autre exercice');
  assert.ok(ctl(r, { an: undefined }).length, 'exercice non fourni');
});

test('A-5a-2a1 relecture (GRAVE 3) : terrain et plan recalculés depuis la ligne du FEC, valeur depuis les actes', () => {
  const acte = { bien: 'bx', fichier: 'acte inventé', lu: true, valeur_acte: 2000000, part_terrain: { numerateur: 1, denominateur: 4 } }; // inventé
  const r = acquisitionsLmnp({ ...base, actes: [acte] });
  assert.deepEqual(ctl(r, { actes: [acte] }), []);
  assert.ok(ctl(r).length, 'actes du contrôle différents');
  const f1 = structuredClone(r); par(f1, 'f5').terrain = false; par(f1, 'f5').plan = par(r, 'f6').plan;
  assert.ok(ctl(f1, { actes: [acte] }).length, 'terrain retiré et plan amortissable');
  const f2 = structuredClone(r); par(f2, 'f5').terrain_acte = 1; // inventé
  assert.ok(ctl(f2, { actes: [acte] }).length, 'valeur du terrain falsifiée');
  const f3 = structuredClone(r); par(f3, 'f6').plan.composant = 'toiture';
  assert.ok(ctl(f3, { actes: [acte] }).length, 'composant falsifié');
  assert.ok(ctl(acquisitionsLmnp({ ...base, biens: [] }), {}).length, 'biens du contrôle différents');
});

test('A-5a-2a1 relecture (MOYEN) : deux lignes 211 du même bien : la SOMME par bien est comparée à acte × part', () => {
  const acte = { bien: 'bx', fichier: 'acte inventé', lu: true, valeur_acte: 2000000, part_terrain: { numerateur: 1, denominateur: 4 } }; // inventé
  const moitie = fec.flatMap((l) => (l.cle === 'f5' ? [{ ...l, debit: 250000 }, { ...l, cle: 'f5b', debit: 250000 }] : [l])); // inventé
  const r = acquisitionsLmnp({ ...base, fec: moitie, actes: [acte] });
  assert.ok(!par(r, 'f5').raisons.includes('terrain-ecart-acte'));
  assert.ok(!par(r, 'f5b').raisons.includes('terrain-ecart-acte'));
  const double = fec.flatMap((l) => (l.cle === 'f5' ? [l, { ...l, cle: 'f5b' }] : [l]));
  const d = acquisitionsLmnp({ ...base, fec: double, actes: [acte] });
  assert.ok(par(d, 'f5').raisons.includes('terrain-ecart-acte'), 'chaque ligne = acte, mais la somme = 2 × acte');
  assert.ok(par(d, 'f5b').raisons.includes('terrain-ecart-acte'));
});

test('A-5a-2a1 relecture (MOYEN) : journal d\'ouverture déclaré absent du FEC et autre journal qui ressemble à un à-nouveau = raison', () => {
  const ran = fec.map((l) => (l.cle === 'f8' ? { ...l, journal: 'RAN' } : l));
  const r = acquisitionsLmnp({ ...base, fec: ran });
  assert.ok(r.raisons.includes('journal-ouverture-absent'));
  assert.ok(r.acquisitions.every((/** @type {any} */ a) => a.raisons.includes('journal-ouverture-absent')));
  assert.ok(r.comptes.every((/** @type {any} */ c) => c.egal === false));
  assert.ok(!acquisitionsLmnp(base).raisons.includes('journal-ouverture-absent'), 'AN présent');
  const sans = fec.filter((l) => l.cle !== 'f8' && l.journal !== 'OD');
  assert.ok(!acquisitionsLmnp({ ...base, fec: sans }).raisons.includes('journal-ouverture-absent'), 'rien ne ressemble à un à-nouveau');
});

test('A-5a-2a1 relecture (MOYEN) : quotePart absent = quote-part-non-fournie (jamais [] par défaut)', () => {
  const { quotePart: _q, ...sansQp } = base;
  const r = acquisitionsLmnp(/** @type {any} */ (sansQp));
  assert.ok(r.acquisitions.filter((/** @type {any} */ a) => a.montant > 0).every((/** @type {any} */ a) => a.raisons.includes('quote-part-non-fournie')));
  assert.ok(!par(acquisitionsLmnp(base), 'f1').raisons.includes('quote-part-non-fournie'));
});

test('A-5a-2a1 relecture (FAIBLE) : ligne 20/21 au débit ET au crédit non nuls = listée avec raison', () => {
  const eg = { cle: 'fe', journal: 'AC', date: '2025-04-04', compte: '218400', libelle: 'ZORGLUB', debit: 500, credit: 500, ecriture: 'ee' }; // inventé
  const dc = { cle: 'fd', journal: 'AC', date: '2025-04-04', compte: '218400', libelle: 'ZORGLUB', debit: 700, credit: 200, ecriture: 'ed' }; // inventé
  const r = acquisitionsLmnp({ ...base, fec: [...fec, eg, dc] });
  assert.ok(par(r, 'fe'), 'débit = crédit listé');
  assert.equal(par(r, 'fe').montant, 0);
  assert.ok(par(r, 'fe').raisons.includes('ligne-debit-et-credit'));
  assert.ok(par(r, 'fd').raisons.includes('ligne-debit-et-credit'));
  assert.deepEqual(ctl(r, { fec: [...fec, eg, dc] }), []);
});

test('A-5a-2a1 relecture (FAIBLE) : contrôle de null, montants hors entiers sûrs, accesseurs neutralisés', () => {
  assert.ok(controlerAcquisitions(null, { an: 2025, fec }).length);
  assert.ok(controlerAcquisitions(/** @type {any} */ (undefined)).length);
  const neg = acquisitionsLmnp({ ...base, fec: [...fec, { cle: 'fn', journal: 'AC', date: '2025-02-02', compte: '218400', libelle: 'X', debit: -5, credit: 0, ecriture: 'en' }] }); // inventé
  assert.ok(neg.raisons.includes('montant-hors-bornes'));
  const gros = Number.MAX_SAFE_INTEGER;
  const big = [{ cle: 'g1', journal: 'AC', date: '2025-02-02', compte: '218400', libelle: 'X', debit: gros, credit: 0, ecriture: 'g1' }, { cle: 'g2', journal: 'AC', date: '2025-02-03', compte: '218400', libelle: 'X', debit: gros, credit: 0, ecriture: 'g2' }];
  const b = acquisitionsLmnp({ ...base, fec: big });
  const c = b.comptes.find((/** @type {any} */ x) => x.compte === '218400');
  assert.equal(c.fec, null); assert.equal(c.egal, false); assert.ok(c.causes.includes('montant-hors-bornes'));
  // getter : relu une fois au plus ; le contrôle refuse un résultat à accesseur ou Proxy
  const r = acquisitionsLmnp(base);
  const g = structuredClone(r); let n = 0;
  Object.defineProperty(par(g, 'f1'), 'statut', { get: () => (n++ ? 'prouvee' : 'a-prouver'), enumerable: true });
  assert.ok(ctl(g).length, 'accesseur dans le résultat');
  assert.ok(ctl(new Proxy(structuredClone(r), {})).length, 'Proxy');
  let lu = 0; const bienPiege = { id: 'by', nom: 'Villeqrs', get nomCourt() { lu++; return lu > 1 ? 'Bourgxyz' : 'Villeqrs'; } };
  const rb = acquisitionsLmnp({ ...base, biens: [biens[0], bienPiege] });
  assert.ok(rb.raisons.includes('entree-illisible'), 'bien à accesseur');
  assert.ok(lu <= 1);
});

// ---- Lot A-5a-2a1b : corrections de la 2e relecture du lot A-5a-2a1 (tests inventés, vus en échec avant le code) ----
test('A-5a-2a1b (GRAVE) : bien seulement sur son id, son nom complet ou son nom court en mots entiers consécutifs, jamais un mot générique', () => {
  const bz = [{ id: 'bz', nom: 'Residence Bourgxyz' }];
  const t = { cle: 'ft', journal: 'AC', date: '2025-02-02', compte: '211400', libelle: 'TERRAIN RESIDENCE ZZZ', debit: 400000, credit: 0, ecriture: 'et' }; // inventé
  const acte = { bien: 'bz', fichier: 'acte inventé', lu: true, valeur_acte: 1600000, part_terrain: { numerateur: 1, denominateur: 4 } }; // inventé
  const r = acquisitionsLmnp({ ...base, fec: [t], biens: bz, actes: [acte] });
  assert.equal(par(r, 'ft').bien, null, 'un seul mot générique du nom');
  assert.ok(par(r, 'ft').raisons.includes('bien-inconnu'));
  assert.equal(par(r, 'ft').terrain_acte, undefined, 'valeur du terrain jamais devinée');
  assert.ok(par(r, 'ft').raisons.includes('terrain-acte-absent'));
  assert.equal(par(acquisitionsLmnp({ ...base, fec: [{ ...t, libelle: 'TERRAIN BOURGXYZ' }], biens: bz }), 'ft').bien, null, 'nom complet absent');
  assert.equal(par(acquisitionsLmnp({ ...base, fec: [{ ...t, libelle: 'TERRAIN RESIDENCE BOURGXYZ' }], biens: bz, actes: [acte] }), 'ft').terrain_acte, 400000); // inventé
  // nom court générique (mot de métier seul) : jamais distinctif
  assert.equal(par(acquisitionsLmnp({ ...base, fec: [t], biens: [{ id: 'bz', nom: 'Residence Bourgxyz', nomCourt: 'Residence' }] }), 'ft').bien, null);
  assert.equal(par(acquisitionsLmnp({ ...base, fec: [{ ...t, libelle: 'TERRAIN LES ZZZ' }], biens: [{ id: 'bw', nom: 'Les' }] }), 'ft').bien, null, 'mot vide');
  assert.equal(par(acquisitionsLmnp({ ...base, fec: [{ ...t, libelle: 'TERRAIN BOURGXYZ' }], biens: [{ id: 'bz', nom: 'Residence Bourgxyz', nomCourt: 'Bourgxyz' }] }), 'ft').bien, 'bz');
  assert.equal(par(acquisitionsLmnp({ ...base, fec: [{ ...t, libelle: 'TERRAIN BOURGXYZAB' }], biens: [{ id: 'bz', nom: 'Bourgxyz' }] }), 'ft').bien, null, 'mot entier');
});

test('A-5a-2a1b (MOYEN) : fecComplet === true exigé (défaut false = fec-non-complet, jamais « aucune acquisition » prouvé)', () => {
  const { fecComplet: _f, ...sans } = base;
  const r = acquisitionsLmnp(/** @type {any} */ (sans));
  assert.ok(r.raisons.includes('fec-non-complet'));
  assert.ok(r.acquisitions.every((/** @type {any} */ a) => a.raisons.includes('fec-non-complet')));
  for (const v of [false, 'true', 1]) assert.ok(acquisitionsLmnp({ ...base, fecComplet: /** @type {any} */ (v) }).raisons.includes('fec-non-complet'), String(v));
  const vide = acquisitionsLmnp({ ...base, fec: fec.filter((l) => !l.compte.startsWith('2')), fecComplet: false });
  assert.equal(vide.acquisitions.length, 0); assert.ok(vide.raisons.includes('fec-non-complet'), 'aucune acquisition non prouvée');
  assert.ok(!acquisitionsLmnp(base).raisons.includes('fec-non-complet'));
  assert.ok(ctl(r).length, 'le contrôle recalcule avec son propre fecComplet');
  assert.deepEqual(ctl(r, { fecComplet: false }), []);
});

test('A-5a-2a1b (MOYEN) : « A NOUVEAU » dans un journal non déclaré (RAN) alors que AN est déclaré = raison sur la ligne', () => {
  const ran = { cle: 'fr', journal: 'RAN', date: '2025-01-01', compte: '218400', libelle: 'A NOUVEAU', debit: 5000, credit: 0, ecriture: 'er' }; // inventé
  const r = acquisitionsLmnp({ ...base, fec: [...fec, ran] });
  assert.ok(par(r, 'fr').raisons.includes('ligne-ressemble-a-nouveau'));
  const lib = acquisitionsLmnp({ ...base, fec: [...fec, { ...ran, journal: 'OD', date: '2025-02-01' }] });
  assert.ok(par(lib, 'fr').raisons.includes('ligne-ressemble-a-nouveau'), 'libellé « a nouveau » dans un autre journal');
  assert.ok(!par(r, 'f1').raisons.includes('ligne-ressemble-a-nouveau'));
  assert.deepEqual(ctl(r, { fec: [...fec, ran] }), []);
});

test('A-5a-2a1b (FAIBLE) : une autre ligne 211 sans bien lu empêche la concordance acte × part', () => {
  const acte = { bien: 'bx', fichier: 'acte inventé', lu: true, valeur_acte: 2000000, part_terrain: { numerateur: 1, denominateur: 4 } }; // inventé
  const x = { cle: 'fx', journal: 'AC', date: '2025-02-02', compte: '211400', libelle: 'TERRAIN QQQ', debit: 1000, credit: 0, ecriture: 'ex' }; // inventé
  const r = acquisitionsLmnp({ ...base, fec: [...fec, x], actes: [acte] });
  assert.ok(par(r, 'f5').raisons.includes('terrain-ligne-sans-bien'));
  assert.ok(!par(acquisitionsLmnp({ ...base, actes: [acte] }), 'f5').raisons.includes('terrain-ligne-sans-bien'));
});

test('A-5a-2a1b (FAIBLE) : Proxy révoqué = raison ou manquement, jamais TypeError ; libellé non texte = ligne illisible', () => {
  const rv = () => { const p = Proxy.revocable(/** @type {any} */ ([]), {}); p.revoke(); return p.proxy; };
  const r1 = acquisitionsLmnp({ ...base, fec: rv() });
  assert.ok(r1.raisons.includes('entree-illisible'));
  assert.ok(acquisitionsLmnp(rv()).raisons.includes('entree-illisible'));
  for (const k of ['journauxOuverture', 'biens', 'quotePart', 'actes']) assert.ok(acquisitionsLmnp({ ...base, [k]: rv() }).raisons.includes('entree-illisible'), k);
  assert.ok(controlerAcquisitions(rv(), { an: 2025 }).length);
  assert.ok(controlerAcquisitions(acquisitionsLmnp(base), rv()).length);
  const n = acquisitionsLmnp({ ...base, fec: [...fec, { cle: 'fl', journal: 'AC', date: '2025-02-02', compte: '218400', libelle: 123, debit: 100, credit: 0, ecriture: 'el' }] }); // inventé
  assert.ok(n.raisons.includes('fec-illisible'));
  assert.equal(par(n, 'fl'), undefined);
});

// ── Lot A-5a-2a2 : preuve « facture + paiement au centime » (reprise du lot A-5a-2a, 2 GRAVE et MOYEN de sa 2e relecture fermés) ──
const lignes = [{ id: 'L1', date: '2025-04-09', montant: -123456, pcg: '218420', type: 'lmnp', libelle: 'VIR ZORGLUB RENO', bien: 'by' }]; // inventé
const pieces = [
  { cle: 'p1', domaine: 'lmnp', type: 'facture', vendeur: 'ZORGLUB RENO SASU', date: '2025-03-05', montant: 123456, montant_verifie: true, bien: 'by' }, // inventé
  { cle: 'p2', domaine: 'lmnp', type: 'devis', vendeur: 'PLOMBIX', date: '2025-07-01', montant: 65432, montant_verifie: false, bien: 'bx' }, // inventé
];
const liens = [{ piece: 'p1', ligne: 'L1' }];
const b2 = { ...base, lignes, pieces, liens, lignesGerant: [] };
const c2 = (/** @type {any} */ r, /** @type {any} */ o = {}) => ctl(r, { pieces, lignes, liens, lignesGerant: [], quotePart: [], ...o });
const f9 = { cle: 'f9', journal: 'AC', date: '2025-03-06', compte: '218420', libelle: 'KRONKO MEUBLE', debit: 123456, credit: 0, ecriture: 'e9' }; // inventé
const p9 = { cle: 'p9', domaine: 'lmnp', type: 'facture', vendeur: 'KRONKO', date: '2025-03-06', montant: 123456, montant_verifie: true, bien: 'by' }; // inventé
const L9 = { id: 'L9', date: '2025-03-20', montant: -123456, pcg: '218420', type: 'lmnp', libelle: 'CB KRONKO', bien: 'by' }; // inventé
const fec9 = [...fec, f9];
/** passe la contrefaçon « prouvee » d'une acquisition au contrôle @param {any} r @param {string} cle @param {any} champs */
/** fait de gérant lu et contrôlé (dépense, débit, bien by, daté) @param {string} fait @param {number} montant */
const gf = (fait, montant) => ({ fait, montant, controlee: true, classe: 'depense', sens: 'debit', bien: 'by', date: '2025-03-20' });
const forcer = (r, cle, champs) => { const x = structuredClone(r); Object.assign(par(x, cle), { statut: 'prouvee', raisons: [] }, champs); return x; };

test('A-5a-2a2 (23) : facture + paiement au centime = prouvée ; contrôle conforme', () => {
  const r = acquisitionsLmnp(b2);
  const a = par(r, 'f1');
  assert.equal(a.statut, 'prouvee', a.raisons.join());
  assert.equal(a.piece, 'p1'); assert.deepEqual(a.paiement.lignes, ['L1']); assert.equal(a.bien, 'by');
  assert.deepEqual(c2(r), []);
  const c = r.comptes.find((/** @type {any} */ x) => x.compte === '218420');
  assert.equal(c.appli, 123456); assert.equal(c.egal, true); // inventé
  assert.ok(!('preuve-non-branchee' in CFG.raisons), 'raison du lot A-5a-2a1 retirée : la preuve est branchée');
});

test('A-5a-2a2 (23) : paiement différent, absent, crédit, autre bien, perso, 108, hors fenêtre', () => {
  const cas = [
    [{ ...lignes[0], montant: -123455 }, 'paiement-different'], // inventé
    [{ ...lignes[0], montant: 123456 }, 'paiement-non-debit'], // inventé
    [{ ...lignes[0], bien: 'bx' }, 'paiement-autre-bien'], [{ ...lignes[0], bien: undefined }, 'paiement-autre-bien'],
    [{ ...lignes[0], type: 'perso' }, 'paiement-non-lmnp'], [{ ...lignes[0], pcg: '108000' }, 'paiement-non-lmnp'],
    [{ ...lignes[0], date: '2025-12-20' }, 'paiement-hors-fenetre'],
  ];
  for (const [l, raison] of cas) {
    const a = par(acquisitionsLmnp({ ...b2, lignes: [l] }), 'f1');
    assert.equal(a.statut, 'a-prouver', raison); assert.ok(a.raisons.includes(raison), raison);
    assert.ok(c2(acquisitionsLmnp(b2), { lignes: [l] }).some((x) => x.startsWith('f1')), `contrôle : ${raison}`);
  }
  assert.ok(par(acquisitionsLmnp({ ...b2, liens: [] }), 'f1').raisons.includes('paiement-absent'));
  assert.ok(c2(acquisitionsLmnp(b2), { liens: [] }).some((x) => x.startsWith('f1')));
});

test('A-5a-2a2 (23) : jamais de lien par le montant seul ; devis seul ; facture non vérifiée, en double, partagée', () => {
  const v = par(acquisitionsLmnp({ ...b2, pieces: [{ ...pieces[0], vendeur: 'ZORGLUB TOTOR' }] }), 'f1');
  assert.ok(v.raisons.includes('facture-absente')); assert.equal(v.piece, null);
  assert.ok(par(acquisitionsLmnp(b2), 'f2').raisons.includes('piece-non-facture'));
  assert.ok(par(acquisitionsLmnp({ ...b2, pieces: [{ ...pieces[0], montant_verifie: false }] }), 'f1').raisons.includes('montant-non-verifie'));
  assert.ok(par(acquisitionsLmnp({ ...b2, pieces: [pieces[0], { ...pieces[0], cle: 'p1b' }] }), 'f1').raisons.includes('plusieurs-factures'));
  const part = acquisitionsLmnp({ ...b2, fec: [...fec, { ...fec[0], cle: 'f1x', ecriture: 'e1x' }] });
  assert.ok(par(part, 'f1').raisons.includes('facture-partagee')); assert.ok(par(part, 'f1x').raisons.includes('facture-partagee'));
  for (const date of ['', 'inconnue', null]) assert.ok(par(acquisitionsLmnp({ ...b2, pieces: [{ ...pieces[0], date }] }), 'f1').raisons.includes('facture-absente'), String(date));
  const faux = acquisitionsLmnp(b2); par(faux, 'f1').libelle = 'RENO VILLEQRS';
  assert.ok(c2(faux).some((x) => x.startsWith('f1')), 'contrôle : vendeur absent du libellé');
  assert.ok(c2(acquisitionsLmnp(b2), { pieces: [{ ...pieces[0], date: '2025-12-30' }] }).some((x) => x.startsWith('f1')), 'contrôle : facture hors fenêtre');
  assert.ok(c2(acquisitionsLmnp(b2), { pieces: [pieces[0], { ...pieces[0], cle: 'p1b' }] }).some((x) => x.startsWith('f1')), 'contrôle : deux factures possibles');
});

test('A-5a-2a2 (G1) : bien de la facture retenue absent et non nommé au libellé, ou inconnu = bien-inconnu ; jamais d\'un devis', () => {
  const e = { ...b2, fec: fec9, lignes: [...lignes, L9], liens: [...liens, { piece: 'p9', ligne: 'L9' }] };
  const ok = acquisitionsLmnp({ ...e, pieces: [...pieces, p9] });
  assert.equal(par(ok, 'f9').statut, 'prouvee', par(ok, 'f9').raisons.join()); assert.equal(par(ok, 'f9').bien, 'by');
  assert.deepEqual(c2(ok, { fec: fec9, pieces: [...pieces, p9], lignes: e.lignes, liens: e.liens }), []);
  const sans = acquisitionsLmnp({ ...e, pieces: [...pieces, { ...p9, bien: null }] });
  assert.equal(par(sans, 'f9').bien, null); assert.ok(par(sans, 'f9').raisons.includes('bien-inconnu'));
  // devis du même vendeur et même montant d'un bien : jamais la source du bien
  const devis = { ...p9, cle: 'p9d', type: 'devis', bien: 'by' };
  const d = acquisitionsLmnp({ ...e, pieces: [...pieces, { ...p9, bien: null }, devis] });
  assert.equal(par(d, 'f9').bien, null); assert.ok(par(d, 'f9').raisons.includes('bien-inconnu'));
  // bien de la facture inconnu, même si le libellé nomme un bien
  const inc = par(acquisitionsLmnp({ ...b2, pieces: [{ ...pieces[0], bien: 'Nullepartxyz' }] }), 'f1');
  assert.equal(inc.statut, 'a-prouver'); assert.ok(inc.raisons.includes('bien-inconnu'));
  // contrôle : « prouvee » au bien pris d'un devis, ou au bien inconnu de la facture
  const faux = forcer(sans, 'f9', { bien: 'by', piece: 'p9', paiement: { lignes: ['L9'], gerant: null } });
  assert.ok(c2(faux, { fec: fec9, pieces: [...pieces, { ...p9, bien: null }, devis], lignes: e.lignes, liens: e.liens }).some((x) => x.startsWith('f9')));
  assert.ok(c2(acquisitionsLmnp(b2), { pieces: [{ ...pieces[0], bien: 'Nullepartxyz' }] }).some((x) => x.startsWith('f1')));
});

test('A-5a-2a2 (G2) : une ligne de banque dans liens pour plus d\'une pièce (quelle qu\'elle soit) ne prouve rien, module ET contrôle', () => {
  const autre = [...liens, { piece: 'p-charge-quelconque', ligne: 'L1' }];
  const r = acquisitionsLmnp({ ...b2, liens: autre });
  assert.equal(par(r, 'f1').statut, 'a-prouver'); assert.ok(par(r, 'f1').raisons.includes('paiement-ligne-reutilisee'));
  assert.ok(c2(acquisitionsLmnp(b2), { liens: autre }).some((x) => x.startsWith('f1')), 'contrôle');
  const lst = [...liens, { piece: 'pz', lignes: ['Lz', 'L1'] }];
  assert.ok(par(acquisitionsLmnp({ ...b2, liens: lst }), 'f1').raisons.includes('paiement-ligne-reutilisee'));
  assert.ok(c2(acquisitionsLmnp(b2), { liens: lst }).some((x) => x.startsWith('f1')));
  const dbl = acquisitionsLmnp({ ...b2, lignes: [{ ...lignes[0], montant: -61728 }], liens: [{ piece: 'p1', lignes: ['L1', 'L1'] }] }); // inventé
  assert.ok(par(dbl, 'f1').raisons.includes('paiement-ligne-reutilisee'));
  // ligne déclarée aussi dans un acte
  const acte = { bien: 'bx', fichier: 'acte inventé', lu: true, valeur_acte: 2000000, part_terrain: { numerateur: 1, denominateur: 4 }, lignes: ['L1'] }; // inventé
  assert.ok(par(acquisitionsLmnp({ ...b2, actes: [acte] }), 'f1').raisons.includes('paiement-ligne-reutilisee'));
  assert.ok(c2(acquisitionsLmnp(b2), { actes: [acte] }).some((x) => x.startsWith('f1')));
});

test('A-5a-2a2 (M) : deux liens pour la même pièce = à prouver (jamais « le dernier gagne »)', () => {
  const deux = [...liens, { piece: 'p1', ligne: 'L1' }];
  const a = par(acquisitionsLmnp({ ...b2, liens: deux }), 'f1');
  assert.equal(a.statut, 'a-prouver'); assert.ok(a.raisons.includes('plusieurs-liens-paiement'));
  assert.ok(c2(acquisitionsLmnp(b2), { liens: deux }).some((x) => x.startsWith('f1')));
});

test('A-5a-2a2 (M) : fait de gérant : payé en entier au centime ; partagé par deux factures seulement si la somme = le paiement', () => {
  const g = (/** @type {string[]} */ faits) => ({ ligne: null, gerant: { source: 'g', faits, part: undefined } });
  const un = { ...b2, lignes: [], liens: [{ piece: 'p1', ...g(['k1']) }], lignesGerant: [gf('k1', 123456)] }; // inventé
  const a = par(acquisitionsLmnp(un), 'f1');
  assert.equal(a.statut, 'prouvee', a.raisons.join()); assert.equal(a.paiement.gerant, 'g');
  assert.deepEqual(c2(acquisitionsLmnp(un), { lignes: [], liens: un.liens, lignesGerant: un.lignesGerant }), []);
  assert.ok(par(acquisitionsLmnp({ ...un, lignesGerant: [] }), 'f1').raisons.includes('paiement-gerant-non-lu'));
  assert.ok(par(acquisitionsLmnp({ ...un, lignesGerant: [gf('k1', 1)] }), 'f1').raisons.includes('paiement-gerant-different')); // inventé
  assert.ok(par(acquisitionsLmnp({ ...un, liens: [{ piece: 'p1', ligne: null, gerant: { source: 'g', faits: ['k1'], part: 100 } }] }), 'f1').raisons.includes('paiement-absent')); // inventé
  // même fait sur deux factures : somme des factures = paiement du gérant au centime
  const deux = { ...un, fec: fec9, pieces: [...pieces, p9], liens: [{ piece: 'p1', ...g(['k1']) }, { piece: 'p9', ...g(['k1']) }] };
  const ok = acquisitionsLmnp({ ...deux, lignesGerant: [gf('k1', 246912)] }); // inventé
  for (const k of ['f1', 'f9']) assert.equal(par(ok, k).statut, 'prouvee', `${k} ${par(ok, k).raisons}`);
  assert.deepEqual(c2(ok, { fec: fec9, pieces: deux.pieces, lignes: [], liens: deux.liens, lignesGerant: [gf('k1', 246912)] }), []); // inventé
  const ko = acquisitionsLmnp({ ...deux, lignesGerant: [gf('k1', 123456)] }); // inventé
  for (const k of ['f1', 'f9']) { assert.equal(par(ko, k).statut, 'a-prouver', k); assert.ok(par(ko, k).raisons.includes('paiement-gerant-different'), k); }
  const faux = forcer(ko, 'f1', { piece: 'p1', paiement: { lignes: [], gerant: 'g' } });
  assert.ok(c2(faux, { fec: fec9, pieces: deux.pieces, lignes: [], liens: deux.liens, lignesGerant: [gf('k1', 123456)] }).some((x) => x.startsWith('f1'))); // inventé
  // même fait aussi pris par une pièce qui n'est pas une acquisition : sa somme compte
  const tiers = { cle: 'pc', domaine: 'lmnp', type: 'facture', vendeur: 'TIERS', date: '2025-03-06', montant: 100, montant_verifie: true, bien: 'by' }; // inventé
  const t = acquisitionsLmnp({ ...un, pieces: [...pieces, tiers], liens: [...un.liens, { piece: 'pc', ...g(['k1']) }] });
  assert.ok(par(t, 'f1').raisons.includes('paiement-gerant-different'));
});

test('A-5a-2a2 (M) : contrôle : quote-part non prouvée, ligne du FEC illisible (charge ou 108), apport ou transfert jamais « prouvee »', () => {
  const r = acquisitionsLmnp(b2);
  assert.ok(par(acquisitionsLmnp({ ...b2, quotePart: ['Villeqrs'] }), 'f1').raisons.includes('quote-part-a-prouver'));
  assert.ok(c2(r, { quotePart: ['by'] }).some((x) => x.startsWith('f1')), 'quote-part');
  assert.ok(c2(r, { quotePart: ['Nullepartxyz'] }).some((x) => x.startsWith('f1')), 'liste de quote-part illisible');
  for (const ill of [{ cle: 'fz', journal: 'AC', date: '2025-02-02', compte: '6140 00', libelle: 'X', debit: 100, credit: 0, ecriture: 'ez' }, // inventé
    { cle: 'fy', journal: 'AC', date: '2025-03-05', compte: '108000', libelle: 'X', debit: 0, credit: '12,00', ecriture: 'e1' }]) { // inventé
    const f = [...fec, ill];
    const a = par(acquisitionsLmnp({ ...b2, fec: f }), 'f1');
    assert.equal(a.statut, 'a-prouver', ill.cle); assert.ok(a.raisons.includes('fec-illisible'), ill.cle);
    assert.ok(c2(r, { fec: f }).some((x) => x.startsWith('f1')), `contrôle ${ill.cle}`);
  }
  const f108 = [...fec, { cle: 'fw', journal: 'AC', date: '2025-03-05', compte: '108000', libelle: 'X', debit: 0, credit: 5, ecriture: 'e1' }]; // inventé
  assert.ok(par(acquisitionsLmnp({ ...b2, fec: f108 }), 'f1').raisons.includes('apport-exploitant'));
  assert.ok(c2(r, { fec: f108 }).some((x) => x.startsWith('f1')), 'apport');
  assert.ok(c2(r, { fec: fec.map((l) => (l.cle === 'f1' ? { ...l, ecriture: null } : l)) }).some((x) => x.startsWith('f1')), 'écriture inconnue');
  assert.ok(c2(r, { journauxOuverture: [] }).some((x) => x.startsWith('f1')), 'journaux d\'ouverture inconnus');
  assert.ok(c2(r, { fec: null }).length > 0, 'prouvée sans FEC');
});

test('A-5a-2a2 (23) : terrain prouvé seulement avec l\'acte lu et son paiement ; achat avec facture mais 108 = apport', () => {
  const sans = fec.filter((l) => l.cle !== 'f7').map((l) => (l.ecriture === 'e5' ? { ...l, ecriture: `x${l.cle}` } : l));
  const acte = { bien: 'Bourgxyz', fichier: 'acte inventé', lu: true, valeur_acte: 2000000, part_terrain: { numerateur: 1, denominateur: 4 } }; // inventé
  const lt = { id: 'LT', date: '2025-01-02', montant: -2000000, pcg: '211400', type: 'lmnp', libelle: 'VIR NOTAIRE', bien: 'bx' }; // inventé
  const e = { ...b2, fec: sans, lignes: [...lignes, lt] };
  assert.ok(par(acquisitionsLmnp({ ...e, actes: [acte] }), 'f5').raisons.includes('terrain-paiement-absent'));
  const ok = acquisitionsLmnp({ ...e, actes: [{ ...acte, lignes: ['LT'] }] });
  assert.equal(par(ok, 'f5').statut, 'prouvee', par(ok, 'f5').raisons.join());
  assert.equal(par(ok, 'f5').plan.amortissable, false);
  assert.deepEqual(c2(ok, { fec: sans, lignes: e.lignes, actes: [{ ...acte, lignes: ['LT'] }] }).filter((x) => x.startsWith('f5')), []);
  assert.ok(c2(ok, { fec: sans, lignes: e.lignes, actes: [] }).some((x) => x.startsWith('f5')));
  assert.ok(par(acquisitionsLmnp({ ...e, actes: [{ ...acte, lignes: ['LT'] }], liens: [...liens, { piece: 'px', ligne: 'LT' }] }), 'f5').raisons.includes('paiement-ligne-reutilisee'));
  // achat avec facture et paiement, mais contrepartie 108 : toujours à prouver (apport)
  const f = [{ ...fec[0] }, { ...fec[1], compte: '108000' }];
  const a = par(acquisitionsLmnp({ ...b2, fec: f }), 'f1');
  assert.equal(a.statut, 'a-prouver'); assert.ok(a.raisons.includes('apport-exploitant'));
});

test('A-5a-2a2 (23) : ligne de banque en immobilisation reliée à aucune acquisition prouvée ; remboursement jamais un achat', () => {
  const lb = [...lignes, { id: 'L2', date: '2025-05-01', montant: -4242, pcg: '218400', type: 'lmnp', libelle: 'CB TRUCMUCHE' }, // inventé
    { id: 'L3', date: '2025-05-01', montant: 4242, pcg: '218400', type: 'lmnp', libelle: 'REMB' }]; // inventé
  const r = acquisitionsLmnp({ ...b2, lignes: lb });
  assert.deepEqual(par(r, 'L2').raisons, ['banque-non-reliee']); assert.equal(par(r, 'L2').montant, 4242); // inventé
  assert.ok(par(r, 'L3').raisons.includes('banque-credit-immobilisation')); assert.equal(par(r, 'L3').montant, -4242); // inventé
  assert.equal(par(r, 'L1'), undefined, 'ligne d\'une acquisition prouvée : pas relistée');
  const d = acquisitionsLmnp({ ...b2, lignes: [{ ...lignes[0], montant: -123455 }] }); // inventé
  assert.ok(par(d, 'L1'), 'la ligne au paiement différent reste listée');
  assert.deepEqual(c2(r, { lignes: lb }), []);
});

test('A-5a-2a2 (FAIBLE) : tout montant de ce fichier de test porte la marque « inventé »', () => {
  const t = readFileSync(new URL(import.meta.url), 'utf8').split('\n');
  // nombres de 3 chiffres ou plus hors chaînes (les comptes et les dates sont des chaînes) et hors exercice (an) : montants
  const nombres = (/** @type {string} */ l) => /\b\d{3,}\b/.test(l.replace(/'(?:[^'\\]|\\.)*'/g, "''").replace(/\/\/.*$/, '').replace(/\ban: \d{4}\b|\.an, \d{4}\b/g, ''));
  const sans = t.map((l, i) => [i + 1, l]).filter(([, l]) => nombres(String(l)) && !/\/\/ inventé(\s*$| :)/.test(String(l)));
  assert.deepEqual(sans, []);
});

// ---- Corrections de la 1re relecture du lot A-5a-2a2 (tests inventés, vus en échec avant le code) ----
const unG = { ...b2, lignes: [], liens: [{ piece: 'p1', ligne: null, gerant: { source: 'g', faits: ['k1'] } }], lignesGerant: [gf('k1', 123456)] }; // inventé
const cG = (/** @type {any} */ r, /** @type {any} */ o = {}) => c2(r, { lignes: [], liens: unG.liens, lignesGerant: unG.lignesGerant, ...o });

test('A-5a-2a2 relecture (GRAVE 1) : paiement par gérant : fait contrôlé, dépense, débit, même bien, daté dans la fenêtre', () => {
  const ok = acquisitionsLmnp(unG);
  assert.equal(par(ok, 'f1').statut, 'prouvee', par(ok, 'f1').raisons.join());
  assert.deepEqual(cG(ok), []);
  const cas = [[{ controlee: false }, 'paiement-gerant-non-controle'], [{ controlee: undefined }, 'paiement-gerant-non-controle'],
    [{ classe: 'recette' }, 'paiement-gerant-non-controle'], [{ sens: 'credit' }, 'paiement-gerant-non-controle'],
    [{ bien: 'bx' }, 'paiement-autre-bien'], [{ bien: null }, 'paiement-autre-bien'],
    [{ date: '2025-12-20' }, 'paiement-hors-fenetre'], [{ date: 'inconnue' }, 'paiement-hors-fenetre']];
  for (const [champ, raison] of cas) {
    const lg = [{ ...gf('k1', 123456), ...champ }]; // inventé
    const a = par(acquisitionsLmnp({ ...unG, lignesGerant: lg }), 'f1');
    assert.equal(a.statut, 'a-prouver', raison); assert.ok(a.raisons.includes(raison), `${JSON.stringify(champ)} ${a.raisons}`);
    assert.ok(cG(ok, { lignesGerant: lg }).some((x) => x.startsWith('f1')), `contrôle ${raison}`);
  }
});

test('A-5a-2a2 relecture (GRAVE 2) : vendeur : tous les mots, sigles courts compris ; un nom de métier n\'est jamais distinctif', () => {
  const avec = (/** @type {string} */ vendeur, /** @type {string} */ libelle) => par(acquisitionsLmnp({ ...b2, pieces: [{ ...pieces[0], vendeur }], fec: fec.map((l) => (l.cle === 'f1' ? { ...l, libelle } : l)) }), 'f1');
  assert.equal(avec('ZORGLUB RENO SASU', 'ZORGLUB RENO VILLEQRS').statut, 'prouvee', 'forme juridique retirée');
  assert.ok(avec('AB ZORGLUB RENO', 'ZORGLUB RENO VILLEQRS').raisons.includes('facture-absente'), 'sigle court absent du libellé');
  assert.equal(avec('AB ZORGLUB RENO', 'AB ZORGLUB RENO VILLEQRS').statut, 'prouvee');
  for (const v of ['PLOMBERIE SERVICES', 'MEUBLE STORE', 'TAPISSERIE VILLEQRS', 'CUISINES AB', 'LITERIES']) {
    assert.ok(avec(v, `${v} VILLEQRS`).raisons.includes('facture-absente'), `${v} : aucun mot distinctif`);
  }
  // ecartsFec garde sa règle (fonction propre aux acquisitions)
  assert.ok(!readFileSync(new URL('../compta/preuves/ecarts.js', import.meta.url), 'utf8').includes('formes_juridiques'));
});

test('A-5a-2a2 relecture (GRAVE 3) : avoir du même vendeur dans la fenêtre = à prouver', () => {
  const av = { cle: 'pa', domaine: 'lmnp', type: 'avoir', vendeur: 'ZORGLUB RENO', date: '2025-03-20', montant: -10000, montant_verifie: true, bien: 'by' }; // inventé
  const r = acquisitionsLmnp({ ...b2, pieces: [...pieces, av] });
  assert.equal(par(r, 'f1').statut, 'a-prouver'); assert.ok(par(r, 'f1').raisons.includes('avoir-vendeur'));
  assert.ok(c2(acquisitionsLmnp(b2), { pieces: [...pieces, av] }).some((x) => x.startsWith('f1')));
  assert.ok(par(acquisitionsLmnp({ ...b2, pieces: [...pieces, { ...av, type: 'facture' }] }), 'f1').raisons.includes('avoir-vendeur'), 'montant négatif');
  assert.ok(par(acquisitionsLmnp({ ...b2, pieces: [...pieces, { ...av, date: null }] }), 'f1').raisons.includes('avoir-vendeur'), 'date illisible');
  assert.ok(par(acquisitionsLmnp({ ...b2, pieces: [...pieces, { ...av, domaine: 'perso' }] }), 'f1').raisons.includes('avoir-vendeur'), 'tout domaine');
  // lot A-5a-2a2b (FAIBLE) : hors de la fenêtre mais dans l'exercice = raison ; d'un autre exercice = rien
  assert.ok(par(acquisitionsLmnp({ ...b2, pieces: [...pieces, { ...av, date: '2025-11-30' }] }), 'f1').raisons.includes('avoir-hors-fenetre'), 'hors fenêtre, dans l\'exercice');
  assert.equal(par(acquisitionsLmnp({ ...b2, pieces: [...pieces, { ...av, date: '2026-06-30' }] }), 'f1').statut, 'prouvee', 'autre exercice');
  assert.equal(par(acquisitionsLmnp({ ...b2, pieces: [...pieces, { ...av, vendeur: 'KRONKO' }] }), 'f1').statut, 'prouvee', 'autre vendeur');
});

test('A-5a-2a2 relecture (MOYEN) : libellé qui nomme deux biens ; remboursement ; contre-passation ; lien banque ET gérant ; bien_du_dossier', () => {
  const deux = fec.map((l) => (l.cle === 'f1' ? { ...l, libelle: 'ZORGLUB RENO VILLEQRS BOURGXYZ' } : l));
  const a = par(acquisitionsLmnp({ ...b2, fec: deux }), 'f1');
  assert.equal(a.bien, null); assert.ok(a.raisons.includes('bien-inconnu'));
  const rb = [...lignes, { id: 'LR', date: '2025-04-20', montant: 123456, pcg: '467000', type: 'lmnp', libelle: 'REMB', bien: 'by' }]; // inventé
  assert.ok(par(acquisitionsLmnp({ ...b2, lignes: rb }), 'f1').raisons.includes('remboursement-possible'));
  assert.ok(c2(acquisitionsLmnp(b2), { lignes: rb }).some((x) => x.startsWith('f1')));
  const cp = [...fec, { cle: 'fcp', journal: 'OD', date: '2025-09-01', compte: '218400', libelle: 'ANNUL', debit: 0, credit: 123456, ecriture: 'ecp' }]; // inventé
  assert.ok(par(acquisitionsLmnp({ ...b2, fec: cp }), 'f1').raisons.includes('contre-passation-possible'));
  const amb = [{ piece: 'p1', ligne: 'L1', gerant: { source: 'g', faits: ['k1'] } }];
  const x = par(acquisitionsLmnp({ ...b2, liens: amb, lignesGerant: [gf('k1', 123456)] }), 'f1'); // inventé
  assert.equal(x.statut, 'a-prouver'); assert.ok(x.raisons.includes('paiement-lien-ambigu'));
  const e = { ...b2, fec: [...fec, f9], lignes: [...lignes, L9], liens: [...liens, { piece: 'p9', ligne: 'L9' }] };
  const d = par(acquisitionsLmnp({ ...e, pieces: [...pieces, { ...p9, bien: null, bien_du_dossier: 'by' }] }), 'f9');
  assert.equal(d.bien, null); assert.ok(d.raisons.includes('bien-inconnu'), 'bien_du_dossier jamais lu');
  assert.ok(!SRC.includes('bien_du_dossier'));
});

test('A-5a-2a2 relecture (FAIBLE) : entrées de même clé ; lignes de banque recalculées ; ligne de banque en double', () => {
  const r = acquisitionsLmnp(b2);
  assert.ok(c2(r, { pieces: [...pieces, pieces[1]] }).some((x) => x.includes('même clé')), 'pièce en double');
  assert.ok(c2(r, { lignes: [...lignes, lignes[0]] }).some((x) => x.includes('même clé')), 'ligne en double');
  assert.ok(cG(acquisitionsLmnp(unG), { lignesGerant: [gf('k1', 123456), gf('k1', 123456)] }).some((x) => x.includes('même clé')), 'fait en double'); // inventé
  const lb = [...lignes, { id: 'L2', date: '2025-05-01', montant: -4242, pcg: '218400', type: 'lmnp', libelle: 'CB TRUCMUCHE' }]; // inventé
  const rb = acquisitionsLmnp({ ...b2, lignes: lb });
  const f = structuredClone(rb); par(f, 'L2').montant = 1; par(f, 'L2').raisons = ['banque-credit-immobilisation'];
  assert.ok(c2(f, { lignes: lb }).some((x) => x.startsWith('L2')));
  const dbl = par(acquisitionsLmnp({ ...b2, lignes: [lignes[0], { ...lignes[0] }] }), 'f1');
  assert.equal(dbl.statut, 'a-prouver'); assert.ok(dbl.raisons.includes('banque-ligne-en-double'));
});

// ---- Lot A-5a-2a2b : corrections de la 2e relecture du lot A-5a-2a2 (tests inventés, vus en échec avant le code) ----
test('A-5a-2a2b (GRAVE 1) : groupe d\'un fait de gérant partagé : chaque pièce lmnp, dépense, montant > 0 vérifié, même bien', () => {
  const g = (/** @type {string[]} */ faits) => ({ ligne: null, gerant: { source: 'g', faits, part: undefined } });
  const deux = { ...unG, fec: fec9, pieces: [...pieces, p9], liens: [{ piece: 'p1', ...g(['k1']) }, { piece: 'p9', ...g(['k1']) }], lignesGerant: [gf('k1', 246912)] }; // inventé
  for (const k of ['f1', 'f9']) assert.equal(par(acquisitionsLmnp(deux), k).statut, 'prouvee', k);
  // la 2e pièce du groupe n'est pas une acquisition : devis, avoir, autre domaine, montant non vérifié ou négatif, autre bien
  const autre = { cle: 'pq', domaine: 'lmnp', type: 'facture', vendeur: 'QWIXX', date: '2025-03-06', montant: 123456, montant_verifie: true, bien: 'by' }; // inventé
  const cas = [[{ type: 'devis' }], [{ type: 'avoir' }], [{ domaine: 'perso' }], [{ montant_verifie: false }], [{ bien: 'bx' }], [{ bien: null }],
    [{ montant: -123456, type: 'avoir' }], [{ montant: 0 }]]; // inventé
  const ok = { ...unG, pieces: [...pieces, autre], liens: [{ piece: 'p1', ...g(['k1']) }, { piece: 'pq', ...g(['k1']) }], lignesGerant: [gf('k1', 246912)] }; // inventé
  assert.equal(par(acquisitionsLmnp(ok), 'f1').statut, 'prouvee', 'groupe sain');
  for (const [champ] of cas) {
    const m = champ.montant ?? 123456; // inventé
    const x = { ...ok, pieces: [...pieces, { ...autre, ...champ }], lignesGerant: [gf('k1', 123456 + m)] }; // inventé
    const a = par(acquisitionsLmnp(x), 'f1');
    assert.equal(a.statut, 'a-prouver', JSON.stringify(champ));
    assert.ok(a.raisons.includes('paiement-gerant-groupe-non-prouve'), `${JSON.stringify(champ)} ${a.raisons}`);
  }
});

test('A-5a-2a2b (GRAVE 2) : article ou mot vide jamais mot distinctif du vendeur ; tous les mots restent exigés', () => {
  const avec = (/** @type {string} */ vendeur, /** @type {string} */ libelle) => par(acquisitionsLmnp({ ...b2, pieces: [{ ...pieces[0], vendeur }], fec: fec.map((l) => (l.cle === 'f1' ? { ...l, libelle } : l)) }), 'f1');
  for (const v of ['LES PLUS', 'MON SUD', 'DES AUX', 'PLUS SUD MEUBLE', 'LE NORD']) assert.ok(avec(v, `${v} VILLEQRS`).raisons.includes('facture-absente'), `${v} : aucun mot distinctif`);
  assert.equal(avec('MON ZORGLUB', 'MON ZORGLUB VILLEQRS').statut, 'prouvee', 'mot distinctif hors mots vides');
  assert.ok(avec('MON ZORGLUB', 'ZORGLUB VILLEQRS').raisons.includes('facture-absente'), 'mot vide toujours exigé');
});

test('A-5a-2a2b (MOYEN) : avoir sans vendeur ou à nom plus long ; crédit FEC ou remboursement partiel du même vendeur ou compte', () => {
  const av = { cle: 'pa', domaine: 'lmnp', type: 'avoir', vendeur: 'ZORGLUB RENO FRANCE', date: '2025-03-20', montant: -10000, montant_verifie: true, bien: 'by' }; // inventé
  assert.ok(par(acquisitionsLmnp({ ...b2, pieces: [...pieces, av] }), 'f1').raisons.includes('avoir-vendeur'), 'nom plus long');
  assert.ok(par(acquisitionsLmnp({ ...b2, pieces: [...pieces, { ...av, vendeur: 'ZORGLUB' }] }), 'f1').raisons.includes('avoir-vendeur'), 'nom plus court');
  for (const v of [null, '', 'SARL', 'SERVICES']) {
    const a = par(acquisitionsLmnp({ ...b2, pieces: [...pieces, { ...av, vendeur: v }] }), 'f1');
    assert.equal(a.statut, 'a-prouver', String(v)); assert.ok(a.raisons.includes('avoir-vendeur-inconnu'), `${v} ${a.raisons}`);
  }
  assert.equal(par(acquisitionsLmnp({ ...b2, pieces: [...pieces, { ...av, vendeur: 'KRONKO' }] }), 'f1').statut, 'prouvee', 'autre vendeur');
  // crédit FEC partiel : même compte ou vendeur dans le libellé
  const cp = (/** @type {any} */ x) => par(acquisitionsLmnp({ ...b2, fec: [...fec, { cle: 'fcp', journal: 'OD', date: '2025-09-01', debit: 0, credit: 1000, ecriture: 'ecp', ...x }] }), 'f1'); // inventé
  assert.ok(cp({ compte: '218420', libelle: 'ANNUL' }).raisons.includes('contre-passation-possible'), 'même compte');
  assert.ok(cp({ compte: '218400', libelle: 'AVOIR ZORGLUB RENO' }).raisons.includes('contre-passation-possible'), 'même vendeur');
  assert.ok(!cp({ compte: '218400', libelle: 'ANNUL KRONKO' }).raisons.includes('contre-passation-possible'), 'autre compte, autre vendeur');
  // remboursement bancaire partiel : même vendeur ou même compte
  const rb = (/** @type {any} */ x) => par(acquisitionsLmnp({ ...b2, lignes: [...lignes, { id: 'LR', date: '2025-04-20', montant: 5000, type: 'lmnp', bien: 'by', ...x }] }), 'f1'); // inventé
  assert.ok(rb({ pcg: '467000', libelle: 'REMB ZORGLUB RENO' }).raisons.includes('remboursement-possible'), 'même vendeur');
  assert.ok(rb({ pcg: '218420', libelle: 'REMB' }).raisons.includes('remboursement-possible'), 'même compte');
  assert.ok(!rb({ pcg: '467000', libelle: 'REMB KRONKO' }).raisons.includes('remboursement-possible'), 'autre vendeur');
  assert.ok(c2(acquisitionsLmnp(b2), { pieces: [...pieces, av] }).some((x) => x.startsWith('f1')));
});

test('A-5a-2a2b (FAIBLE) : raison entree-illisible complète (toutes les entrées) ; pièce à accesseur = entree-illisible', () => {
  const t = CFG.raisons['entree-illisible'];
  for (const m of ['FEC', 'journaux', 'biens', 'quote-part', 'actes', 'pièces', 'liens', 'lignes de banque', 'faits des gérants']) assert.ok(t.includes(m), m);
  const piege = { ...pieces[0] }; Object.defineProperty(piege, 'montant', { get: () => 123456, enumerable: true }); // inventé
  assert.ok(acquisitionsLmnp({ ...b2, pieces: [piege] }).raisons.includes('entree-illisible'));
});
