// Lot prets-montevrain-1 (24/12/2026, docs/lancements/LOT-prets-montevrain-1.json) : tableau de prêt réédité en cours d'année après une
// modification financière (lecteur « lcl-avenant »), son rangement depuis la base, et la règle de banque du nouveau dossier.
// Tableaux, montants (centimes entiers), dates, numéros et libellés : tous inventés, sauf la fin du numéro de dossier, celle du réglage.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { LCL, NUM, T, J, ep, banque, pret, solde, eu, APRES, jambes } from './aide-journal-prets.js';
import { entreeInvalide, lireEcheances } from '../compta/preuves/prets-bilan.js';
import { interetsTableau } from '../compta/preuves/prets-interets.js';
import { classer } from '../compta/preuves/classement.js';
import { rangerPretsDepuisBase, signaturePrets, LIASSES_DEPOSEES } from '../api/_compta_liasse_juge.js';
import { passageDepuisLaBase } from '../compta/preuves/classement-base.mjs';

const req = createRequire(import.meta.url);
const jma = (/** @type {string} */ d) => d.split('-').reverse().join('/');
/** tableau réédité : [date, capital, intérêts, assurance, frais] ; 1re ligne = rappel « ECH » (inventé) */
const AVENANT = (/** @type {number} */ avant, /** @type {any[]} */ ech, sep = '     ', debut = 'ECH') => { let r = avant; return ['MONTANT TOTAL DEBLOQUE : EUR 999,00', ...ech.map(([d, k, i, a = 0, f = 0], n) => { r -= k; return `${n ? String(n).padStart(3, '0') : debut} ${jma(d)}${sep}${[k, i, a, f, k + i + a + f, r].map(eu).join(sep)}`; }), `TOTAL${sep}1,00${sep}1,00`].join('\n'); };

// prêt B : tableau initial (assurance 30), réédition le 5 mars (assurance 12), report en juin (deux mois d'assurance seule), nouveau prêt en novembre
const INITIAL = LCL(100000, [['2031-01-05', 1000, 100, 30], ['2031-02-05', 1000, 99, 30], ['2031-03-05', 1000, 98, 30], ['2031-04-05', 1000, 97, 30], APRES]);
const REEDITE = [['2031-03-05', 1000, 98, 30], ['2031-04-05', 1000, 97, 12], ['2031-05-05', 1000, 96, 12], ['2031-06-05', 1000, 95, 12], ['2031-07-05', 1000, 94, 12], APRES];
const REPORT = LCL(100000, [['2031-06-05', 6000, 95, 12], ['2031-07-05', 0, 0, 12, 0, 94], ['2031-08-05', 1000, 187, 12], ['2031-11-05', 1000, 92, 12], ['2031-12-05', 1000, 91, 12], APRES]);
const NOUVEAU = NUM(92000, '2031-11-07', [['2031-12-05', 0, 0, 11], ['2032-01-05', 0, 0, 12]]);
const o = (/** @type {any} */ du, /** @type {any} */ au) => ({ pretDe: 'p1', quotePart: 'tiers', periode: { ...(du ? { du } : {}), ...(au ? { au } : {}) } });
const TABS = [T('t1', 'lcl', o(null, '2031-03-05')), T('t2', 'lcl-avenant', o('2031-03-06', '2031-06-30')), T('t3', 'lcl', o('2031-07-01', '2031-11-07')), T('t4', 'lcl-num', o('2031-11-08', null))];
const TEXTES = { t1: INITIAL, t2: AVENANT(98000, REEDITE), t3: REPORT, t4: NOUVEAU };
const LIGNES = [['01', 1130], ['02', 1129], ['03', 1128], ['04', 1109], ['05', 1108], ['06', 1107], ['07', 12], ['08', 1199], ['11', 1104], ['12', 1103], ['12', 11]].map(([m, x]) => ['p1', `2031-${m}-05`, -Number(x)]);
const TOUT = [...LIGNES, ['p1', '2031-12-09', 1103, 'RBT ECHE 05122031 X9']];
const CFGC = { cfgc: { prets: [{ id: 'p1', bien: 'b1', comptes: ['164900'], compte_differes: '164890' }, { id: 'p2', bien: 'b2', comptes: ['164910'] }] } };
const avec = (/** @type {any} */ x = {}) => ({ ...CFGC, ...x });

test('quatre tableaux qui se suivent : toutes les échéances partagées, printemps compris, et assurance du nouveau dossier en décembre', () => {
  const j = J(TOUT, TABS, TEXTES, avec()), p = pret(j);
  assert.equal(j.erreur, undefined);
  assert.deepEqual([p.etat, p.complet, p.echeances_non_debitees, p.echeances_non_partagees], ['partage', true, 0, undefined]);
  assert.equal(solde(j, '164890'), 0);
  // intérêts : tiers du total des quatre tableaux ; assurance : 30 × 3, 12 × 6, 11 (inventé)
  assert.deepEqual([p.interets, p.assurance, p.capital], [Math.round((100 + 99 + 98 + 97 + 96 + 95 + 187 + 92) / 3), Math.round((30 * 3 + 12 * 6 + 11) / 3), Math.round(8000 / 3)]);
  const mars = ep(j).find((/** @type {any} */ e) => e.date === '2031-03-05'), avril = ep(j).find((/** @type {any} */ e) => e.date === '2031-04-05'), dec = ep(j).filter((/** @type {any} */ e) => e.date === '2031-12-05');
  assert.ok(mars && avril); assert.equal(jambes(mars).reduce((t, x) => t + x[1] - x[2], 0), 0);
  assert.ok(Math.abs(jambes(mars).find((x) => x[0] === '616900')[1] - 10) <= 1 && Math.abs(jambes(avril).find((x) => x[0] === '616900')[1] - 4) <= 1, 'mars à l\'ancienne assurance, avril à la nouvelle');
  assert.equal(dec.length, 1); assert.deepEqual(jambes(dec[0]).map((x) => x[0]), ['616900', '108000', '164900'], 'assurance et part privée seulement');
  assert.equal(solde(j, '164900'), -100000 + p.capital);
});

test('sans le tableau réédité (réglage d\'avant) : printemps et décembre à prouver ; les autres échéances ont les mêmes écritures', () => {
  const vieux = J(TOUT.filter((x, i) => i !== 10), [T('t1', 'lcl', o(null, '2031-06-30')), ...TABS.slice(2)], { ...TEXTES, t1: LCL(100000, [['2031-01-05', 1000, 100, 30], ['2031-02-05', 1000, 99, 30], ['2031-03-05', 1000, 98, 30], ['2031-04-05', 1000, 97, 30], ['2031-05-05', 1000, 96, 30], ['2031-06-05', 1000, 95, 30], ['2031-07-05', 1000, 94, 30], APRES]) }, avec());
  assert.deepEqual(pret(vieux).echeances_non_partagees.map((/** @type {any} */ x) => x.date), ['2031-04-05', '2031-05-05', '2031-06-05', '2031-12-05']);
  const neuf = J(TOUT, TABS, TEXTES, avec()), de = (/** @type {any} */ j) => ep(j).filter((/** @type {any} */ e) => e.date < '2031-04-01').map(jambes);
  assert.deepEqual(de(neuf), de(vieux));
});

test('lecture : texte à colonnes et texte à espaces simples donnent les mêmes échéances ; « ECH » seulement en première ligne', () => {
  const grand = [['2031-03-05', 123456, 98000, 30], ['2031-04-05', 123500, 97000, 12], ['2031-05-05', 123600, 96000, 12]]; // inventé
  const a = /** @type {any} */ (lireEcheances(AVENANT(9800000, grand), 'lcl-avenant')), b = /** @type {any} */ (lireEcheances(AVENANT(9800000, grand, ' '), 'lcl-avenant')); // inventé
  assert.equal(a.ok, true); assert.deepEqual(a, b); assert.equal(a.lignes.length, 3); assert.equal(a.premierControle, false);
  assert.deepEqual([a.lignes[1].capital, a.lignes[1].interets, a.lignes[1].assurance, a.lignes[1].differes], [123500, 97000, 12, 0]); // inventé
  const t = AVENANT(98000, REEDITE), ko = (/** @type {string} */ x) => /** @type {any} */ (lireEcheances(x, 'lcl-avenant'));
  assert.match(ko(t.replace('001 05/04', 'ECH 05/04')).raison, /non reconnue/);
  assert.match(ko(t.replace(/(001 .*)$/m, '$1     1,00')).raison, /illisibles/); // sept montants
  assert.match(ko(t.replace(/(001 .*?)\s+\S+$/m, '$1')).raison, /illisibles|non reconnue/); // cinq montants
  assert.match(ko(t.replace(/(001 .*)$/m, '$1  *')).raison, /illisibles/); // reste de texte
  assert.match(ko(AVENANT(98000, REEDITE).replace('960,00', '961,00')).raison, /restant ≠ précédent/);
  assert.match(ko('ECH 05/03/2031 rien').raison, /illisibles/);
});

test('première ligne : sans rappel « ECH », refusée si rien ne la contrôle, acceptée si elle s\'enchaîne au tableau d\'avant', () => {
  const t = AVENANT(97000, REEDITE.slice(1), '  ', '000'), per = { du: '2031-03-06', au: '2031-06-30' };
  assert.match(/** @type {any} */ (interetsTableau(t, 'lcl-avenant', 2031, per)).raison, /sans restant contrôlé/);
  assert.equal(/** @type {any} */ (interetsTableau(t, 'lcl-avenant', 2031, per, { crd: 97000, differes: 0, date: '2031-03-05' })).interets, 97 + 96 + 95);
  assert.equal(/** @type {any} */ (interetsTableau(t, 'lcl-avenant', 2031, per, { crd: 97001, differes: 0, date: '2031-03-05' })).ok, false);
});

test('début de période différent du lendemain de la ligne « ECH » : tableau refusé, tout le prêt à prouver, sans écriture de partage', () => {
  const e = (/** @type {any} */ du, texte = TEXTES.t2) => entreeInvalide({ pret: 't2', lecteur: 'lcl-avenant', item: 'i', periode: { du } }, { t2: { fichier: 'i', texte } }, {}, true);
  assert.equal(e('2031-03-06'), null);
  for (const du of ['2031-03-05', '2031-03-07', undefined]) assert.match(/** @type {any} */ (e(du)).cause, /lendemain de l'échéance rappelée/);
  assert.match(/** @type {any} */ (e('2031-03-06', TEXTES.t2.replace('ECH 05/03', 'ECH 35/03'))).cause, /lendemain/);
  const j = J(TOUT, [TABS[0], T('t2', 'lcl-avenant', o('2031-03-07', '2031-06-30')), ...TABS.slice(2)], TEXTES, avec());
  assert.equal(ep(j).length, 0); assert.match(pret(j).raison, /lendemain/);
});

test('tableau déclaré mais pas rangé : tout le prêt à prouver avec sa raison, débits entiers au 164, autres prêts gardés ; revient quand il est rangé', () => {
  const autre = [['p2', '2031-02-05', -1100], ['p2', '2031-04-05', -1103]], t2 = LCL(50000, [['2031-02-05', 1000, 100], ['2031-04-05', 1000, 103], APRES]);
  const { t2: _, ...sans } = TEXTES, tabs = [...TABS, T('p2')];
  const j = J([...TOUT, ...autre], tabs, { ...sans, p2: t2 }, avec());
  assert.match(pret(j).raison, /pas encore lu/); assert.equal(pret(j).complet, false);
  assert.ok(ep(j).every((/** @type {any} */ e) => jambes(e).some((x) => x[0] === '164910')));
  for (let n = 1; n <= 11; n++) assert.deepEqual([banque(j, n).compte, banque(j, n).statut], ['164900', 'a-prouver']);
  // le crédit de décembre du prêt refusé reste à prouver : un autre prêt au même montant est mis en doute, jamais faux
  const p2 = pret(j, 'p2'); assert.deepEqual([p2.capital, p2.echeances_non_debitees, p2.echeances_peut_etre_rendues], [2000, 0, 1]);
  const r = J([...TOUT, ...autre], tabs, { ...TEXTES, p2: t2 }, avec());
  assert.deepEqual([pret(r).complet, pret(r, 'p2').complet], [true, true]);
});

test('frais sur une ligne retenue du tableau réédité : refus du prêt, dit', () => {
  const j = J(TOUT, TABS, { ...TEXTES, t2: AVENANT(98000, REEDITE.map((x, i) => (i === 1 ? [...x, 5] : x))) }, avec());
  assert.equal(ep(j).length, 0); assert.match(pret(j).raison, /frais dans l'échéance/);
});

test('règle de banque : nouveau dossier rattaché au prêt ; tout autre numéro reste dans la règle générale', () => {
  const cfg = req('../config/classement.json'), de = (/** @type {string} */ lib) => classer({ compte: 'LCL', montant: -100, libelle: lib }, cfg).regle;
  const lib = (/** @type {string} */ n) => `PRET IMMOBILIER ECH 07/12/31 07.12.31 | DOSSIER NO ${n}`, fin = '001001';
  assert.equal(de(lib(`1200000000${fin}`)), 'pret-mtv'); // inventé
  assert.equal(de(`${lib(`1200000000${fin}`)} | PIED`), 'pret-mtv');
  for (const n of [`1234567890${fin}`, `1200000001${fin}`, `1200000000${fin}2`, `91200000000${fin}`, `120000000${fin}`, '1200000000001002', `1200000000${fin}A`]) assert.equal(de(lib(n)), 'pret-lcl-autre', n); // inventé
});

test('réglages : tableau réédité déclaré par identifiant, périodes contiguës, aucun chemin ni montant', () => {
  const m = LIASSES_DEPOSEES['2025'].prets.filter((/** @type {any} */ t) => t.pretDe === 'montevrain-lcl' && t.lecteur !== 'attestation-interets');
  assert.deepEqual(m.map((/** @type {any} */ t) => t.lecteur), ['lcl', 'lcl-avenant', 'lcl', 'lcl-num']);
  const a = m[1]; assert.ok(a.item && !a.fichier); assert.doesNotMatch(JSON.stringify(a), /\d,\d\d|Finances|\.pdf/);
  for (let i = 1; i < m.length; i++) assert.equal(new Date(Date.parse(m[i - 1].periode.au) + 864e5).toISOString().slice(0, 10), m[i].periode.du);
});

const SHA = 'a'.repeat(64), CFGL = { prets: [{ pret: 't2', lecteur: 'lcl-avenant', item: 'i2' }, { pret: 't3', lecteur: 'lcl', item: 'i3' }, { pret: 't4', lecteur: 'lcl-avenant', fichier: 'f.pdf' }] };
/** base inventée */
const base = (/** @type {any} */ plus = {}, /** @type {any} */ p = {}) => {
  /** @type {Map<string, any>} */ const etat = new Map(Object.entries({ 'base-juge-prets:2031': { docs: { t1: { fichier: 'i1', sha256: 'b', texte: 'x' } }, sig: 's' }, 'base-pieces:lmnp:2031:i2': { fichier: 'i2', empreinte: SHA }, [`texte-piece:${SHA}`]: { texte: AVENANT(98000, REEDITE, ' '), complet: true, tronque: false, ...p }, ...plus }));
  const ecrits = /** @type {string[]} */ ([]);
  return { etat, ecrits, etatLire: async (/** @type {string} */ c) => etat.get(c) ?? null, etatEcrire: async (/** @type {string} */ c, /** @type {any} */ v) => { ecrits.push(c); etat.set(c, v); } };
};
test('rangement depuis la base : rangé avec sa référence et sa signature, les autres documents gardés ; deuxième fois : rien écrit', async () => {
  const b = base();
  assert.deepEqual(await rangerPretsDepuisBase(2031, b, CFGL), [{ pret: 't2', code: 'range' }], 'autre mise en page ou sans identifiant : jamais rangé ici');
  const v = b.etat.get('base-juge-prets:2031');
  assert.deepEqual([Object.keys(v.docs), v.docs.t2.fichier, v.docs.t2.sha256, v.sig], [['t1', 't2'], 'i2', SHA, signaturePrets(v.docs)]);
  assert.equal(entreeInvalide({ ...CFGL.prets[0], periode: { du: '2031-03-06' } }, v.docs, {}, true), null);
  assert.deepEqual(await rangerPretsDepuisBase(2031, b, CFGL), [{ pret: 't2', code: 'deja' }]); assert.equal(b.ecrits.length, 1);
  assert.deepEqual(await rangerPretsDepuisBase(2030, b), [], 'exercice sans tableau déclaré');
});
test('rangement depuis la base : fiche ou texte absent, autre document, tronqué, refusé, base saturée : rien écrit, un code', async () => {
  const cas = /** @type {any[]} */ ([['absent', base({ 'base-pieces:lmnp:2031:i2': null })], ['absent', base({ [`texte-piece:${SHA}`]: null })], ['absent', base({ 'base-pieces:lmnp:2031:i2': { fichier: 'autre', empreinte: SHA } })], ['absent', base({ 'base-pieces:lmnp:2031:i2': { fichier: 'i2', empreinte: 'c'.repeat(64) } })],
    ['illisible', base({}, { tronque: true })], ['illisible', base({}, { complet: false })], ['illisible', base({}, { texte: 'ECH 05/03/2031 1,00 2,00' })], ['illisible', base({}, { texte: 7 })]]);
  for (const [code, b] of cas) { assert.deepEqual(await rangerPretsDepuisBase(2031, b, CFGL), [{ pret: 't2', code }]); assert.equal(b.ecrits.length, 0, code); }
  const panne = { ...base(), etatEcrire: async () => { throw new Error('saturée'); } };
  assert.deepEqual(await rangerPretsDepuisBase(2031, panne, CFGL), [{ pret: 't2', code: 'lecture-ratee' }]);
});
test('passage depuis la base : le robot dit le tableau rangé, et compte un écart s\'il ne l\'est pas', async () => {
  const passe = async (/** @type {any[]} */ tableaux) => { /** @type {string[]} */ const dit = []; const n = await passageDepuisLaBase(2025, { code: 'c', attendre: async () => {}, dire: (t) => dit.push(t), appel: async (/** @type {string} */ q) => (q.startsWith('op=recalculbase') ? { ok: true, lignes: 1, exceptions: 0, erreur_jeu: 'essai', tableaux } : { ok: true }) }); return { n, dit: dit.join('\n') }; };
  const deja = await passe([{ pret: 't2', code: 'deja' }]), range = await passe([{ pret: 't2', code: 'range' }]), absent = await passe([{ pret: 't2', code: 'absent' }]);
  assert.doesNotMatch(deja.dit, /tableau de prêt/); assert.match(range.dit, /tableau de prêt \(t2\) : rangé depuis la base/); assert.equal(range.n, deja.n);
  assert.match(absent.dit, /ÉCART tableau de prêt \(t2\) : pas rangé \(absent\)/); assert.equal(absent.n, deja.n + 1);
});
