// Lot reprise-n1-2 (règle 7 bis) : statut « repris-n-1 » posé au journal d'une société, puis lu partout. Un essai au moins par cas et par
// panne de docs/lancements/LOT-reprise-n1-2.json. Société, comptes et montants inventés (tests/aide-reprise-n1.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rangerJournalEntite, reponseJournal } from '../api/_compta_journal_entite.js';
import { rangerLiasseEntite } from '../api/_compta_liasse_entite.js';
import { cleDoc, cleFait, cleFin, cleJeu, creerFaits, stockageMemoire } from '../api/_faits.js';
import { nonRegression } from '../api/_compta_liasse_suivi.js';
import { borneIs } from '../compta/faits/is-bornes.js';
import { controlerConfigJournal, journalDe, VERSION_JOURNAL } from '../compta/faits/journal.js';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';
import { casesEntite, resultatFiscal, statutImpot, STATUTS_R1, VERSION_LIASSE_ENTITE } from '../compta/faits/liasse-entite.js';
import { controleFormat } from '../compta/faits/liasse-format.js';
import { conditionsPme } from '../compta/faits/pme.js';
import { formeFec } from '../compta/preuves/forme-fec.js';
import { jugerForme } from '../compta/preuves/forme-journaux.js';
import { jugerJournal } from '../compta/preuves/journal-validable.js';
import { calculsEntite } from '../compta/preuves/pieces-entite.mjs';
import { classerCases } from '../compta/preuves/preuve-case.js';
import { CFG, PV, REGLES, SHA, dossier, f, glDe, journal, liasseDe, ouverture, plaquetteDe, repriseDe } from './aide-reprise-n1.js';
import { copie, juste as journalJuste } from './monde-journaux-justes.js';

const R = 'repris-n-1', AP = 'a-prouver';
const lire = (/** @type {string} */ x) => JSON.parse(readFileSync(x, 'utf8'));
const de = (/** @type {any} */ r, /** @type {string} */ c) => ouverture(r).lignes.find((/** @type {any} */ y) => y.compte === c);
const statuts = (/** @type {any} */ r) => [...new Set(ouverture(r).lignes.map((/** @type {any} */ y) => y.statut))].sort();
const cfgDe = (/** @type {any} */ plus) => ({ ...CFG, ...plus, od: { ...CFG.od, ...(plus.od || {}) }, ouverture: { ...CFG.ouverture, ...(plus.ouverture || {}) } });

// ---- journal
test('comptes N-1 égaux : à-nouveaux repris avec leur raison, banque suivie prouvée, comptes et compteur à part', () => {
  const r = journal(), j = r.journal;
  assert.deepEqual(ouverture(r).lignes.filter((/** @type {any} */ y) => y.statut !== R).map((/** @type {any} */ y) => [y.compte, y.statut]), [['512001', 'prouve']]); // inventé
  assert.ok(ouverture(r).lignes.every((/** @type {any} */ y) => y.statut !== R || /repris des comptes de l'exercice précédent approuvés/.test(y.raison)));
  assert.equal(j.controles.a_prouver.length, 0); assert.equal(j.controles.repris, 14);
  assert.deepEqual([j.balance['101300'].statut, j.balance['101300'].a_prouver, j.balance['512001'].statut], [R, 0, 'prouve']); // inventé
  assert.ok(!r.statuts.some((/** @type {any} */ s) => s.quoi === 'à-nouveaux'));
});
test('tiers dont seule la somme est imprimée : bloquants, les autres restent repris', () => {
  const d = dossier(); d.fec[10] = f('401', -500, 'FUN'); d.fec.push(f('401', -30, 'FDEUX')); const r = journal({ d }); // inventé
  assert.equal(de(r, '401').statut, AP); assert.match(de(r, '401').raison, /détail par tiers non imprimé/); assert.equal(de(r, '408100').statut, R); // inventé
  assert.equal(r.journal.balance[401].statut, AP);
});
test('plaquette, texte, PV ou FEC absent ou de forme inattendue : lignes hors banques à prouver avec ce qui manque, jamais prouvé', () => {
  const cas = /** @type {[any, RegExp][]} */ ([[{ repriseN1: { ...repriseDe(dossier()), liasse: null } }, /plaquette de l'exercice précédent non rangée/], [{ repriseN1: { ...repriseDe(dossier()), plaquette: null } }, /texte de la plaquette/],
    [{ repriseN1: { liasse: 7, plaquette: [], libelles: null } }, /./], [{ repriseN1: {} }, /./], [{ jur: null }, /approuvés/], [{ jur: { pv_affectation: { ...PV, resultat: 1 }, a_prouver: [] } }, /approuvés/], // inventé
    [{ cfg: { ...CFG, od: { extourne: ['518000'], produit_interets: '768000' } } }, /approuvés/]]); // inventé
  for (const [o, re] of cas) {
    const r = journal(o); assert.deepEqual(statuts(r), [AP, 'prouve'], JSON.stringify(Object.keys(o))); assert.equal(de(r, '512001').statut, 'prouve'); // inventé
    assert.match(de(r, '101300').raison, re); assert.equal(r.journal.controles.repris, 0); // inventé
  }
  const r = journal({ fec: [] }); assert.ok(r.statuts.some((/** @type {any} */ s) => s.quoi === 'à-nouveaux' && s.statut === AP)); assert.equal(r.journal.controles.repris, 0);
});
test('extourne des intérêts courus : même statut que l’à-nouveau extourné', () => {
  const ext = (/** @type {any} */ r) => r.journal.ecritures.find((/** @type {any} */ x) => x.source === 'extourne-518000').lignes.map((/** @type {any} */ y) => y.statut); // inventé
  const r = journal(); assert.deepEqual(ext(r), [R, R]); assert.equal(r.journal.balance['768000'].statut, R); // inventé
  const d = dossier(); d.actif[d.actif.length - 1] = 'Intérêts courus 187 1860,05'; const s = journal({ d }); // inventé
  assert.deepEqual(ext(s), [AP, AP]); assert.match(s.journal.ecritures.find((/** @type {any} */ x) => x.source === 'extourne-518000').lignes[0].raison, /^extourne : .*Intérêts courus/); // inventé
});
test('extourne des charges constatées d’avance tirée du FEC : reste à prouver', () => {
  const d = dossier(); d.fec.push({ ...f('486000', 80), date: '2024-12-31', journal_fec: 'DK' }, { ...f('616000', -80), date: '2024-12-31', journal_fec: 'DK' }); // inventé
  for (const x of d.fec.slice(-2)) x.champs.ecriture_num = '7';
  const r = journal({ d, cfg: cfgDe({ od: { cca: ['486000'] } }) }), x = r.journal.ecritures.find((/** @type {any} */ y) => y.source === 'extourne-486-DK-7'); // inventé
  assert.ok(x.lignes.every((/** @type {any} */ y) => y.statut === AP));
});
test('à-nouveau repris : mouvement prouvé, le compte reste repris ; mouvement à prouver, le compte est à prouver', () => {
  const r = journal({ banque: [['l1', '2025-03-03', -100, 'paie', 'reliee']] }); assert.deepEqual([r.journal.balance['408100'].statut, r.journal.balance['408100'].a_prouver], [R, 0]); // inventé
  const s = journal({ banque: [['l1', '2025-03-03', -100, 'paie', AP]] }); assert.deepEqual([s.journal.balance['408100'].statut, s.journal.balance['408100'].a_prouver, s.journal.controles.a_prouver.length], [AP, 1, 1]); // inventé
});
test('paiement d’une dette reprise, candidat unique au centime : relié ; la dette reste reprise', () => {
  const cfg = cfgDe({ reglements: { comptes: ['408100'] } }); // inventé
  const r = journal({ cfg, banque: [['l1', '2025-03-03', -39100, 'paie', AP]] }), y = r.journal.ecritures.find((/** @type {any} */ x) => x.source === 'l1').lignes[1]; // inventé
  assert.deepEqual([y.statut, y.lettrage], ['reliee', 'AN-408100']); assert.equal(de(r, '408100').statut, R); // inventé
  const t = journal({ cfg, repriseN1: { ...repriseDe(dossier()), liasse: null }, banque: [['l1', '2025-03-03', -39100, 'paie', AP]] }); // dette à prouver : jamais reliée, inventé
  assert.equal(t.journal.ecritures.find((/** @type {any} */ x) => x.source === 'l1').lignes[1].statut, AP);
});
test('solde douteux par un réglage, une pièce ou un virement interne non soldé : à prouver avec cette raison, jamais « repris »', () => {
  const r = journal({ cfg: cfgDe({ lignes_a_prouver: { 261001: 'relevé de titres absent' } }) }); assert.deepEqual([de(r, '261001').statut, de(r, '261001').raison], [AP, 'relevé de titres absent']); // inventé
  const p = journal({ cfg: cfgDe({ ouverture: { contredits: { 218100: 'facture de vente lue' } } }) }); assert.equal(de(p, '218100').statut, AP); assert.match(de(p, '218100').raison, /facture de vente lue/); // inventé
  const c = journal({ cfg: cfgDe({ comptes_a_prouver: { 455001: 'nature incertaine' } }) }); assert.equal(c.journal.balance['455001'].statut, AP); assert.deepEqual([de(c, '455001').statut, de(c, '455001').raison], [AP, 'nature incertaine']); assert.equal(c.journal.controles.repris, journal().journal.controles.repris - 1); // inventé
  const x = journal({ cfg: cfgDe({ comptes_a_prouver: { 518000: 'nature incertaine' } }) }); // l'extourne suit, par ses deux jambes
  assert.deepEqual(x.journal.ecritures.find((/** @type {any} */ y) => y.source === 'extourne-518000').lignes.map((/** @type {any} */ y) => y.statut), [AP, AP]);
  const d = dossier(); d.fec.push(f('580000', 90), f('706000', -90)); // inventé
  const v = journal({ d, cfg: cfgDe({ comparaison: 'a-comparer' }) }); assert.notEqual(de(v, '580000').statut, R); assert.match(de(v, '580000').raison, /virement interne non soldé/); // inventé
});
test('case de la plaquette N-1 différente du solde de départ : un point du journal bloque, sans compte cité', () => {
  const d = dossier(); d.cases['040'] = 141; const r = journal({ d }), s = r.statuts.find((/** @type {any} */ x) => x.quoi === 'à-nouveaux'); // inventé
  assert.ok(s, 'écart dit'); assert.equal(s.statut, AP); assert.match(s.raison, /040/); assert.equal(s.comptes, undefined);
});
test('compte de banque 512 sans relevé suivi : jamais repris', () => {
  const d = dossier(); d.fec[12] = f('512001', 3000); d.fec.push(f('512002', 140)); Object.assign(d.libelles, { 512002: 'AUTRE' }); d.actif.push('AUTRE 140 1,00'); // inventé
  const y = de(journal({ d }), '512002'); assert.deepEqual([y.statut, y.raison], [AP, 'banque sans relevé suivi']); // inventé
});
test('affectation par le PV sur un résultat repris : l’écriture reste prouvée, le compte est repris', () => {
  const r = journal(), x = r.journal.ecritures.find((/** @type {any} */ y) => y.source === 'affectation-n1');
  assert.ok(x.lignes.every((/** @type {any} */ y) => y.statut === 'prouve')); assert.equal(r.journal.balance['120000'].statut, R); // inventé
});
test('ouverture rangée en base : rien ne change ; autre exercice : aucune reprise', () => {
  const o = { lignes: [{ compte: '101300', debit: 0, credit: 500, statut: AP, raison: 'lue' }, { compte: '512001', debit: 500, credit: 0, statut: AP, raison: 'lue' }] }; // inventé
  const avec = journal({ ouverture: o }), sans = journal({ ouverture: o, repriseN1: undefined }); assert.deepEqual(avec, sans); assert.deepEqual(statuts(avec), [AP]); assert.equal('repris' in avec.journal.controles, false);
  assert.deepEqual(statuts(journal({ an: 2024 })), [AP, 'prouve']);
});
test('réglage des pièces qui contredisent un solde absent : aucune reprise, configuration en erreur ; présent pour FCI et Chelsy', () => {
  const r = journal({ cfg: { ...CFG, ouverture: { code: 'AN' } } }); assert.deepEqual(statuts(r), [AP, 'prouve']); assert.match(de(r, '101300').raison, /contredisent/); // inventé
  for (const E of ['FCI', 'CHELSY']) {
    const c = journalDe(E); assert.deepEqual(controlerConfigJournal(c), []); assert.equal(c.ouverture.a_prouver, undefined);
    const dit = (/** @type {any} */ contredits) => controlerConfigJournal({ ...c, ouverture: { ...c.ouverture, contredits } }, true).join(' ; ');
    for (const x of [undefined, [], { 101300: '' }, { abc: 'raison assez longue' }]) assert.match(dit(x), /ouverture\.contredits/, JSON.stringify(x)); // inventé
    assert.equal(dit({ 101300: 'raison assez longue' }), ''); // inventé
  }
});

// ---- comparaison au grand livre
test('grand livre : compte repris égal = « repris-n-1 » ; différent = jugé comme un compte prouvé, plus excusé par l’ouverture', () => {
  const j = journal().journal, r = journal({ gl: glDe(j, { 261002: { debit: 7100, credit: 0, solde: 7100 }, 408100: { debit: 100, credit: 39200, solde: -39100 } }) }); // inventé
  const l = (/** @type {string} */ c) => r.comparaison.lignes.find((/** @type {any} */ x) => x.gl === c);
  assert.deepEqual([l('101300').statut, l('101300').egal], [R, true]); assert.deepEqual([l('261002').statut, l('261002').cause], [R, null]); assert.equal(l('408100').cause, 'solde-egal'); assert.equal(l('512001').statut, 'prouve'); // inventé
  assert.equal(r.comparaison.sansCause, 1); assert.equal(r.comparaison.resultat_avant_is.statut, R, 'le produit de l’extourne est repris');
  const s = journal({ gl: glDe(j), repriseN1: { ...repriseDe(dossier()), liasse: null } }); assert.equal(s.comparaison.resultat_avant_is.statut, AP);
  const aux = journal({ gl: glDe(j, { FUN: { debit: 0, credit: 53000, solde: -53000 } }), cfg: cfgDe({ comparer_aux: ['401'] }) }); assert.equal(aux.comparaison.lignes.find((/** @type {any} */ x) => x.gl === 'FUN').statut, R); // inventé
});

// ---- liasse
/** journal et sa liasse ; plaquette de l'exercice = ce que l'appli calcule, sauf `autre` @param {any} r @param {Record<string, number>} [autre] */
function liasse(r, autre = {}, plus = /** @type {any} */ ({})) {
  const jl = { ...r.journal, statuts: r.statuts.filter((/** @type {any} */ s) => s.quoi !== 'lignes de banque'), comparaison: r.comparaison, controles: { ...r.journal.controles, ok: true, soldes_banque: [{ compte: 'b', date: '2025-12-31', egal: true }], ...(plus.controles || {}) } };
  const e = { an: 2025, cfg: CFG, journal: jl, regles: REGLES };
  const vide = Object.fromEntries(LIASSE_CASES.cases.map((c) => [`${c.formulaire}|${c.case}`, { etat: 'imprime', centimes: 0 }]));
  const un = casesEntite({ ...e, liasse: { cases: vide } });
  return casesEntite({ ...e, liasse: { cases: Object.fromEntries(Object.entries(un.cases).map(([k, x]) => [k, { etat: 'imprime', centimes: (autre[k] ?? /** @type {any} */ (x).appli ?? 0) * 100 }])) } });
}
test('case égale qui dépend d’un compte repris : statut à part avec sa raison, jamais juste ; colonnes d’ouverture et produit de l’extourne compris', () => {
  const c = liasse(journal()); assert.deepEqual(c.causes_globales, []);
  for (const k of ['2033-A|120', '2033-A|040', '2033-A|028', '2033-C|490', '2033-B|280']) assert.equal(c.cases[k].statut, R, `${k} ${c.cases[k].raison}`);
  assert.match(c.cases['2033-A|120'].raison, /compte 101300 repris/); assert.equal(c.cases['2033-A|132'].statut, 'juste', 'autres réserves : le PV seul'); // inventé
  const n = (/** @type {string} */ s) => Object.values(c.cases).filter((x) => x.statut === s).length;
  assert.equal(c.compteur.par_statut[R], n(R)); assert.equal(c.compteur.justes, n('juste')); assert.ok(n(R) > 5);
  assert.equal(VERSION_LIASSE_ENTITE, 'liasse-entite-25'); assert.ok(STATUTS_R1.includes(R));
  assert.ok(!(controleFormat({ cases: c.cases }, 2025).sans_statut || []).length);
});
test('total : repris s’il est égal et sans autre doute ; à prouver si une case lue l’est', () => {
  const c = liasse(journal()); assert.equal(c.cases['2033-A|044'].statut, R, c.cases['2033-A|044'].raison);
  const s = liasse(journal({ cfg: cfgDe({ lignes_a_prouver: { 261002: 'relevé de titres absent' } }) })); assert.equal(s.cases['2033-A|044'].statut, AP); assert.equal(s.cases['2033-A|028'].statut, R); // inventé
});
test('case différente de la plaquette : écart sans cause écrite, jamais « repris »', () => {
  const c = liasse(journal(), { '2033-A|120': 6001 }); assert.deepEqual([c.cases['2033-A|120'].statut, c.cases['2033-A|120'].cause], ['ecart', null]); // inventé
});
test('résultat fiscal : une entrée reprise donne « repris », une entrée à prouver l’emporte', () => {
  const cases = (/** @type {any} */ o) => Object.fromEntries(LIASSE_CASES.cases.filter((x) => x.formulaire === '2033-B').map((x) => [`2033-B|${x.case}`, { appli: 0, imprime: 0, statut: 'juste', raison: null, ...(o[x.case] || {}) }]));
  const a = resultatFiscal(cases({ 310: { appli: 50, statut: R }, 312: { imprime: 50 }, 352: { imprime: 50 }, 370: { imprime: 51 } }), []); // inventé
  assert.deepEqual(['312', '352', '370', '314'].map((k) => a[`2033-B|${k}`].statut), [R, R, 'ecart', R]);
  assert.equal(resultatFiscal(cases({ 310: { statut: R }, 330: { statut: AP } }), [])['2033-B|352'].statut, AP);
});
test('compte d’impôt repris : dit repris, jamais « 0 ligne à prouver »', () => {
  const i = statutImpot({}, { od: { is: { compte: '444000' } } }, { balance: { 444000: { debit: 0, credit: 900, statut: R, a_prouver: 0 } } }); // inventé
  assert.equal(i.compte_444.statut, R); assert.match(i.compte_444.raison, /repris/);
});
test('compte d’attente 47 et compte sans case : la liasse entière reste à prouver', () => {
  const d = dossier(); d.fec.push(f('471000', 90), f('706000', -90)); assert.ok(liasse(journal({ d })).causes_globales.some((x) => /471000/.test(x))); // inventé
});

// ---- bornes de l'impôt, PME
test('impôt nul établi par la borne haute : tient sur des soldes repris et le dit ; tombe sur un débit de départ à prouver', () => {
  const cfg = { od: { is_bornes: { charges_admises: [], titres_sci: ['261001', '261002'] } } }, base = { version_code: VERSION_JOURNAL, sources: {}, statuts: [], ecritures: [], comparaison: { resultat_avant_is: { appli: -500 } } }; // inventé
  const go = (/** @type {any} */ r) => borneIs({ an: 2025, cfg, sci: null, sciCle: null, journal: { ...base, balance: r.journal.balance, controles: { ...r.journal.controles, ok: true } } });
  const a = go(journal()); assert.equal(a.etabli, true, String(a.raison)); assert.match(String(a.appui), /soldes repris/);
  assert.match(statutImpot({}, {}, null, null, a).raison, /soldes repris/);
  const b = go(journal({ repriseN1: { ...repriseDe(dossier()), liasse: null } })); assert.equal(b.etabli, false); assert.match(String(b.raison), /ligne à prouver/);
});
test('conditions PME sur un capital repris : jamais remplies par accident', () => {
  const j = journal(), c = liasse(j), jur = { statuts: { capital: 600000, parts: 100, associes: [], droits_egaux: 'oui' }, attestation: { capital: 600000, parts: 100, associes: [] } }; // inventé
  assert.equal(conditionsPme({ cases: c.cases, jur, journal: j.journal }).statut, AP);
});

// ---- preuve par case, forme du FEC
const PC = { docs: new Set([`doc:${SHA}:lecteur`]), virement: null };
const montrer = (/** @type {any} */ r) => { const c = liasse(r); return classerCases({ ecritures: r.journal.ecritures, preuves_lignes: true }, c.cases, PC, new Map(Object.entries(c.cases).map(([k, x]) => [k, x.appli]))).cases; };
test('preuve par case : case reprise « sans banque par nature » avec ses mots ; écriture sans preuve = à prouver ; jamais « juste »', () => {
  const m = montrer(journal()), k = /** @type {any} */ (m.get('2033-A|120'));
  assert.equal(k.etat, 'calcul'); assert.match(k.raison, /repris des comptes approuvés de l'an dernier/);
  assert.equal(/** @type {any} */ (m.get('2033-B|280')).etat, 'calcul', 'extourne reprise');
  const s = classerCases({ ecritures: [{ origine: 'banque', lignes: [{ compte: '512001', statut: 'prouve' }, { compte: '627000', statut: 'reliee', preuve: `doc:${SHA}:lecteur` }] }], preuves_lignes: true }, { x: { statut: R, comptes: ['627000'] }, y: { statut: R, comptes: ['999'] } }, PC, new Map([['x', 1], ['y', 0]])).cases; // inventé
  assert.deepEqual([s.get('x')?.etat, s.get('y')?.etat], ['calcul', AP], 'jamais juste ni « zéro »');
  const non = classerCases({ ecritures: [{ origine: 'banque', lignes: [{ compte: '512001', statut: 'prouve' }, { compte: '627000', statut: AP }] }], preuves_lignes: true }, { x: { statut: R, comptes: ['627000'] } }, PC, new Map()).cases; // inventé
  assert.equal(non.get('x')?.etat, AP);
});
test('preuve par case : affectation par le PV sur un résultat repris, pas à prouver pour ce motif', () => {
  const pv = `doc:${SHA}:pv`, d = dossier(); d.fec.push(f('106800', -70), f('261003', 70)); Object.assign(d.libelles, { 106800: 'AUTRES RESERVES', 261003: 'GAMMA' }); d.actif.push('GAMMA 70 1,00'); d.cases['040'] = 210; d.cases[132] = 70; // inventé
  const r = journal({ d }); for (const y of r.journal.ecritures.find((/** @type {any} */ x) => x.source === 'affectation-n1').lignes) y.preuve = pv;
  const c = liasse(r), m = classerCases({ ecritures: r.journal.ecritures, preuves_lignes: true }, c.cases, { docs: new Set([pv]), virement: null }, new Map()).cases;
  assert.equal(c.cases['2033-A|132'].statut, R); assert.equal(m.get('2033-A|132')?.etat, 'calcul', String(m.get('2033-A|132')?.raison)); // inventé
});
test('forme du FEC : ligne reprise comptée à part, pas « à prouver »', () => {
  const y = (/** @type {string} */ c, /** @type {number} */ m, statut = 'prouve') => ({ compte: c, aux: null, debit: Math.max(m, 0), credit: Math.max(-m, 0), statut });
  const j = { ecritures: [{ journal: 'AN', num: 'AN-000001', date: '2025-01-01', piece: 'AN', lib: 'x', source: 's', origine: 'ouverture', lignes: [y('512001', 900), y('101300', -900, R)] }], auxiliaires: {} }; // inventé
  const r = formeFec({ an: 2025, journal: j, cfg: CFG, communs: {}, fecAvant: [], siren: '000000000' }); assert.equal(r.dits['lignes-a-prouver'], undefined); assert.equal(r.dits['reprises-n-1'], 1);
});

// ---- validation
const ATTENDU = { an: 2031, entite: 'ZORG', cloture: '2031-12-31', comptes: 1, arretes: true, ventes: true, calcul: 'c'.repeat(64), a_jour: true };
test('contrôle de forme et validation : « repris-n-1 » accepté sur ligne, compte, comparaison et résultat ; « a-prouver » et l’inconnu bloquent, pour les deux sociétés', () => {
  const poser = (/** @type {string} */ s) => { const j = copie(journalJuste('societe', ATTENDU)); j.ecritures[0].lignes[0].statut = s; /** @type {any} */ (Object.values(j.balance)[0]).statut = s; j.comparaison.lignes[0].statut = s; j.comparaison.resultat_avant_is.statut = s; j.controles.repris = 1; return j; };
  const n = (/** @type {string} */ s) => jugerForme(poser(s), 'societe', ATTENDU).bloquants.length; assert.deepEqual([n(R), n(AP), n('repris')], [0, 4, 4]);
  for (const entite of ['FCI', 'CHELSY']) {
    const dit = (/** @type {string} */ s) => jugerJournal({ entite, an: 2031, jour: '2032-06-01', a_jour: true, journal: poser(s) }).raisons.map((x) => JSON.stringify(x)).sort();
    assert.deepEqual(dit(R), dit('prouve')); assert.ok(dit(AP).length > dit(R).length);
  }
});
test('validation : virement interne en route au 31 décembre, repris puis soldé : ne bloque pas ; à prouver : bloque', () => {
  const dit = (/** @type {string} */ statut) => { const j = copie(journalJuste('societe', ATTENDU)), l = (/** @type {string} */ s, /** @type {number} */ debit, /** @type {number} */ credit) => ({ compte: '580000', aux: null, debit, credit, statut: s, raison: null });
    j.ecritures[0].lignes.push(l(statut, 500, 0), l('reliee', 0, 500)); j.balance['580000'] = { debit: 500, credit: 500, solde: 0, statut, a_prouver: 0 }; // inventé
    return JSON.stringify(jugerJournal({ entite: 'FCI', an: 2031, jour: '2032-06-01', a_jour: true, journal: j }).raisons); };
  assert.doesNotMatch(dit(R), /virement interne à prouver/); assert.match(dit(AP), /virement interne à prouver/);
});
test('réglages réels de FCI et de Chelsy : soldes égaux repris, solde différent ou société sans plaquette bloqué', () => {
  for (const [E, banque] of [['FCI', '512001'], ['CHELSY', '512000']]) { // inventé
    const d = dossier(); d.fec[12] = f(banque, 3140); Object.assign(d.libelles, { [banque]: 'BANQUE' }); d.reprise = journalDe(E).reprise || {}; // inventé
    const go = (/** @type {any} */ x, o = {}) => journal({ d: x, cfg: journalDe(E), ...o }), r = go(d);
    for (const c of ['101300', '106100', '261001', '218100', '408100', '120000']) assert.equal(de(r, c).statut, R, `${E} ${c} ${de(r, c).raison}`); // inventé
    assert.equal(de(r, banque).statut, 'prouve'); assert.ok(r.journal.controles.repris > 10);
    d.actif[1] = 'ALPHA 71 700,02 0,02'; const x = go(d); assert.deepEqual([de(x, '261001').statut, de(x, '218100').statut], [AP, R], E); // inventé
    assert.deepEqual(statuts(go(d, { repriseN1: { ...repriseDe(d), liasse: null } })), [AP, 'prouve'], E);
  }
});

// ---- serveur
const M = new Date('2026-01-01T00:00:00Z');
const poser = async (/** @type {any} */ faits, /** @type {string} */ mot, /** @type {number} */ an, /** @type {any} */ valeur, m = M) => { const cle = cleJeu(mot, an, valeur); await faits.ajouter([[cle, valeur], [cleFin(mot, an, m), { jeu: cle }]]); return cle; };
/** base en mémoire d'une société : FEC avec libellés, PV, plaquette et son texte @param {string} e @param {any} [o] */
async function base(e, { d = dossier(), sansPlaquette = false, sansTexte = false } = {}) {
  const s = stockageMemoire(), faits = creerFaits(s), H = 'd'.repeat(64), doc = cleDoc(H, 'fec-1');
  await faits.ajouter([[doc, { nom: 'fec.txt', sources: ['x'], modifie: null, pages: null, origine: 'tableur', version_code: 'fec-1', texte_sha: H }], ...d.fec.map((/** @type {any} */ v, /** @type {number} */ i) => [cleFait({ type: 'fec', sha: H, position: i, version: 'fec-1' }), { ...v, date: '2024-12-31', journal_fec: 'DK', champs: Object.fromEntries(Object.entries(v.champs).filter(([, x]) => x !== null)), texte_sha: H }])]);
  await poser(faits, `fec-${e}`, 2024, { doc, lignes: d.fec.length, totaux: Object.fromEntries(Object.entries(d.libelles).map(([c, lib]) => [c, { lib }])) });
  await poser(faits, `jur-${e}`, 2025, { pv_affectation: PV, a_prouver: [] });
  const li = sansPlaquette ? null : await poser(faits, `liasse-${e}`, 2024, liasseDe(d)), p = plaquetteDe(d);
  if (!sansTexte) await s.inserer([[`texte-piece:${SHA}`, { texte: p.texte, complet: true, tronque: false }]]);
  return { faits, s, li, d };
}
const ranger = (/** @type {any} */ b, /** @type {string} */ E, o = {}) => rangerJournalEntite(2025, E, { faits: b.faits, base: async () => [], maintenant: M, ...o });
test('serveur : plaquette, texte et libellés lus en base, à-nouveaux repris rangés, clé de la plaquette citée, nombre rendu ; plaquette refaite : journal refait', async () => {
  const d = dossier(); d.fec[12] = f('512001', 3140); const b = await base('fci', { d }), r = await ranger(b, 'FCI'), j = (await b.faits.jeuActif('journal-fci', 2025)).valeur; // inventé
  assert.equal(j.ecritures[0].lignes.find((/** @type {any} */ y) => y.compte === '101300').statut, R); assert.equal(j.sources.liasse_n1, b.li); assert.ok(j.controles.repris > 10); assert.equal(r.repris, j.controles.repris); // inventé
  assert.equal((await ranger(b, 'FCI')).deja, true);
  const autre = liasseDe(d); autre.cases['2033-A|120'].centimes += 100; await poser(b.faits, 'liasse-fci', 2024, autre, new Date('2026-01-02T00:00:00Z')); // inventé
  assert.equal((await ranger(b, 'FCI', { maintenant: new Date('2026-01-03T00:00:00Z') })).deja, false);
  assert.equal((await b.faits.jeuActif('journal-fci', 2025)).valeur.ecritures[0].lignes.find((/** @type {any} */ y) => y.compte === '101300').statut, AP); // inventé
});
test('serveur : Chelsy sans plaquette 2024, ou FCI sans son texte : tout à prouver hors banques, contrôle de la plaquette gardé', async () => {
  const d = dossier(); d.fec[12] = f('512000', 3140); Object.assign(d.libelles, { 512000: 'BANQUE' }); // inventé
  const lignes = async (/** @type {any} */ b, /** @type {string} */ E) => { const r = await ranger(b, E), j = (await b.faits.jeuActif(`journal-${E.toLowerCase()}`, 2025)).valeur; return { r, j, l: j.ecritures[0].lignes }; };
  const c = await lignes(await base('chelsy', { d, sansPlaquette: true }), 'CHELSY'); assert.ok(c.l.every((/** @type {any} */ y) => y.statut === (/^5120/.test(y.compte) ? 'prouve' : AP))); assert.match(c.l[0].raison, /plaquette/); // inventé
  assert.equal(c.r.repris, 0); assert.equal(c.j.sources.liasse_n1, null); assert.equal(c.j.controle_ouverture.lue, false);
  const f1 = await lignes(await base('fci', { sansTexte: true }), 'FCI'); assert.match(f1.l[0].raison, /texte de la plaquette/);
  const plein = await lignes(await base('chelsy', { d }), 'CHELSY'); assert.equal(plein.l[0].statut, R); assert.equal(plein.j.controle_ouverture.lue, true);
});
test('serveur : jeu de plaquette de forme inattendue : journal rangé, bloqué ; lecture ratée : rien d’écrit', async () => {
  for (const docs of [null, 'x', [7], [], ['doc:a:b', 'doc:c:d']]) { // inventé
    const b = await base('fci', { sansPlaquette: true }); await poser(b.faits, 'liasse-fci', 2024, { ...liasseDe(b.d), docs });
    const r = await ranger(b, 'FCI'); assert.equal(r.ok, true); assert.equal(r.repris, 0);
  }
  const b = await base('fci'), lire1 = b.s.lire.bind(b.s); b.s.lire = async (c) => { if (c.some((x) => x.startsWith('texte-piece:'))) throw new Error('base saturée'); return lire1(c); };
  await assert.rejects(ranger(b, 'FCI'), /saturée/); assert.equal(await b.faits.jeuActif('journal-fci', 2025), null);
});
test('serveur : journal validé et figé : pas réécrit par le nouveau statut', async () => {
  const { cleValidation, validerJournal } = await import('../compta/preuves/journal-fige.js');
  const b = await base('fci', { sansPlaquette: true }); await ranger(b, 'FCI'); const a = await b.faits.jeuActif('journal-fci', 2025);
  const v = validerJournal({ entite: 'FCI', an: 2025, jeu: a, cleVerifiee: a.cle, jugement: { validable: true, raisons: [] }, auteur: 'utilisateur', maintenant: M, ficheLue: { presente: false } }); assert.equal(v.ok, true);
  await b.s.inserer([[cleValidation('FCI', 2025), v.fiche]]); await poser(b.faits, 'liasse-fci', 2024, liasseDe(b.d));
  const r = await ranger(b, 'FCI'); assert.equal(r.fige, true); assert.equal(r.ecrites, 0); assert.equal((await b.faits.jeuActif('journal-fci', 2025)).cle, a.cle);
});

// ---- robot, compte à part, non-régression
test('robot : nombre de soldes repris et de cases reprises, sans montant ni nom ; ancien journal : rien', async () => {
  const lancer = async (/** @type {any} */ plus, /** @type {any} */ cases) => { const /** @type {string[]} */ logs = []; await calculsEntite(2025, 'E', async (/** @type {string} */ q) => (q.includes('op=journalentite') ? { ok: true, ecritures: 9, lignesBanque: 0, lignesAttendues: 0, equilibre: true, soldes: 0, soldesEgaux: 0, refusees: 0, aProuver: 4, comptes: 0, egaux: 0, ecarts: 0, sansCause: 0, controlesOk: true, ...plus } : { ok: true, justes: 3, total: 9, a_prouver: 2, ecarts: 0, sans_cause: 0, illisibles: 0, causes_globales: 0, journal: true, plaquette: true, ...cases }), (/** @type {string} */ x) => logs.push(x), { pieces: { E: { liasse: {} } } }); return logs.join('\n'); };
  const a = await lancer({ repris: 33 }, { repris: 40 }); assert.match(a, /4 jambe\(s\) à prouver, 33 solde\(s\) de départ repris/); assert.match(a, /2 à prouver, 40 reprise\(s\) des comptes approuvés/);
  assert.doesNotMatch(await lancer({}, {}), /repris/);
  const k = { ecritures: [], controles: { lignes_banque: {}, soldes_banque: [], refusees: [], a_prouver: [] }, comparaison: { lignes: [] } }; assert.equal('repris' in reponseJournal(k, CFG), false);
});
test('réponse de la liasse : cases reprises comptées à part des justes', async () => {
  const b = await base('fci'); await ranger(b, 'FCI'); const r = await rangerLiasseEntite(2025, 'FCI', { faits: b.faits, maintenant: M }); assert.equal(r.ok, true); assert.ok(Number.isInteger(r.repris));
});
test('cases justes perdues : nommées une à une pour cette version et ce choix ; une autre case perdue est refusée', () => {
  const B = lire('config/tableau-pro.json').baisses, x = B.filter((/** @type {any} */ y) => y.version === 'liasse-entite-23'), choix = lire('config/decisions-compta.json').choix;
  assert.equal(x.length, 1); assert.equal(x[0].choix, 'a-nouveau-repris-bilan-approuve'); assert.ok(x[0].cases.length > 0 && !x[0].cases.includes('*') && new Set(x[0].cases).size === x[0].cases.length);
  const non = nonRegression({ version: 'liasse-entite-22', prouvees_journal: [x[0].cases[0], '2033-X|999'] }, { version: 'liasse-entite-23', prouvees_journal: [] }, B, choix); // inventé
  assert.deepEqual([non.admises, non.refusees], [[x[0].cases[0]], ['2033-X|999']]);
});
test('copie de la règle 7 bis dans docs/REFERENCE.md', () => { assert.match(readFileSync('docs/REFERENCE.md', 'utf8'), /7 bis\. .*« repris de 2024 »/); });
