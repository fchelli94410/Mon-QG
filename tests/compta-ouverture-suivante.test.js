// Lot ouverture-2026-1 (étape 66) : ouverture LMNP de l'année suivante = bilan déposé, sans retouche. Un test au moins par cas et par
// panne de docs/lancements/LOT-ouverture-2026-1.json. Base en mémoire ; montants, comptes de tiers et dates inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { CLE_OUVERTURE, rangerOuvertureLmnp } from '../api/_compta_ouverture_lmnp.js';
import { ARRETS_OUVERTURE, DITS_OUVERTURE, RAISONS_OUVERTURE, controlerOuverture, messageOuverture, ouvertureSuivante, signesIsoles } from '../compta/preuves/ouverture-suivante.js';
import { aNouveauxDuFec } from '../compta/faits/journal.js';
import { CODES_PASSIF, RANGEES_ACTIF } from '../compta/preuves/liasse-pages.js';
import { opAutorisee } from '../api/_compta_acces.js';
import { creerFaits, stockageMemoire, cleFait, cleDoc, cleJeu, cleFin } from '../api/_faits.js';
import { depotMemoire } from '../api/_pieces.js';
import { accuseFictif } from './aide-liasse.js';

const REGLES = createRequire(import.meta.url)('../config/liasse_is.json');
const AN = 2031, MAJ = '2032-05-20T01:00:00.000Z', DEPOT = '15/05/2032', FICHIER = 'x/2032-05-15 plaquette.pdf';
const euro = (n) => `${n < 0 ? '(' : ''}${String(Math.abs(n)).replace(/\B(?=(\d{3})+$)/g, ' ')}${n < 0 ? ')' : ''}`;
/** page 2033-A complète : chaque code imprimé, valeurs en euros ou texte brut */
function page(v) {
  const t = (c) => (v[c] === undefined ? '' : typeof v[c] === 'number' ? euro(v[c]) : v[c]);
  return [`${' '.repeat(100)}BILAN SIMPLIFIE   DGFiP N° 2033-A-SD 2026`, ...RANGEES_ACTIF.map((r) => 'Actif'.padEnd(60) + r.map((c) => `${c}   ${t(c) ? `${t(c)}   ` : ''}`).join('')),
    `${' '.repeat(172)}Exercice N                  Exercice N-1`, ...CODES_PASSIF.map((c) => `${'Passif'.padEnd(150)}${c}${t(c).padStart(35)}${'7'.padStart(30)}`)].join('\n');
}
const F = (journal, compte, montant, date = `${AN}-03-04`, plus = {}) => ({ journal_fec: journal, date, compte_fec: compte, reference: null, libelle_imprime: 'ZORGLUB', champs: { ecriture_num: '1', piece_date: null, debit: Math.max(montant, 0), credit: Math.max(-montant, 0), ...plus } });
// montants inventés : une perte ; 108 débiteur ; 471 soldé ; deux comptes dans la case 028
const FAITS = () => [F('AN', '213100', 500030, `${AN}-01-01`), F('AN', '218400', 100030, `${AN}-01-01`), F('AN', '164100', -400000, `${AN}-01-01`), F('AN', '101000', -200060, `${AN}-01-01`),
  F('OD', '281310', -130040), F('OD', '681100', 130040), F('BQ', '471000', 5000), F('BQ', '471000', -5000), F('BQ', '108000', 40000), F('BQ', '706000', -40000), F('HA', '614000', 40000), F('HA', '401000', -40000)];
const PAGE = { '028': 6001, '030': 1300, 120: 1601, 136: -1300, 156: 4000, 166: 400 };
const CAPITAL = Object.keys(PAGE); // cases de la page fictive
const acc = (o = {}) => ({ ok: true, depot: DEPOT, causes: [], ...o });
const calc = (o = {}) => ouvertureSuivante({ an: AN, faits: FAITS(), page: page(PAGE), plaquetteDu: '2032-05-15', accuse: acc(), plusRecentes: [], confirme: true, journauxOuverture: REGLES.journauxOuverture, reglesBilan: REGLES.bilan, ...o });

test('passage normal : ouverture = clôture au centime, cases égales à l\'euro, perte en 129, comptes soldés et de gestion absents', () => {
  const r = calc();
  assert.deepEqual(r.cases.filter((c) => c.statut !== 'egal-euro'), []); assert.deepEqual(r.raisons, []); assert.equal(r.statut, 'egal-depose'); assert.equal(r.compteurs.cases_egales, CAPITAL.length);
  assert.deepEqual(r.lignes.map((l) => [l.compte, l.debit - l.credit]), [['101000', -200060], ['108000', 40000], ['129000', 130040], ['164100', -400000], ['213100', 500030], ['218400', 100030], ['281310', -130040], ['401000', -40000]]);
  assert.ok(r.lignes.every((l) => l.date === `${AN + 1}-01-01`)); assert.equal(r.total_debit, r.total_credit); assert.equal(r.perimetre, 'compte'); assert.equal(r.tresorerie_au_bilan, false); assert.deepEqual(r.dits, []); assert.equal(r.compteurs.comptes_a_case_commune, 4);
});

test('même moteur que le journal : mêmes lignes que aNouveauxDuFec', () => {
  assert.deepEqual(calc().lignes.map(({ compte, debit, credit }) => ({ compte, debit, credit })), aNouveauxDuFec(FAITS()).map(({ compte, debit, credit }) => ({ compte, debit, credit })));
  assert.match(readFileSync('api/_compta_journal_lmnp.js', 'utf8'), /ouvertures = aNouveauxDuFec\(/);
});

test('étape 64 : toute correction glissée dans l\'ouverture est refusée', () => {
  const l = calc().lignes, i = l.findIndex((x) => x.compte === '129000'), clone = () => l.map((x) => ({ ...x }));
  assert.equal(controlerOuverture(l, FAITS(), AN), true); assert.equal(controlerOuverture([...l].reverse(), FAITS(), AN), true);
  /** @type {Record<string, (x: any[]) => any>} */ const retouches = {
    montant: (x) => { x[0].credit += 100; x[1].debit += 100; }, '129 en 120': (x) => { x[i].compte = '120000'; }, 'paire équilibrée, même compte': (x) => { x.push({ ...x[0], debit: 700, credit: 0 }, { ...x[0], debit: 0, credit: 700 }); },
    'débit et crédit gonflés': (x) => { x[0].debit += 700; x[0].credit += 700; }, tiers: (x) => { x[7].tiers = 'T1'; }, 'même case, autre compte': (x) => { x[4].debit -= 100; x[5].debit += 100; },
    'charge ouverte': (x) => { x.push({ compte: '614000', tiers: null, debit: 0, credit: 0, date: x[0].date }); }, 'ligne retirée': (x) => { x.pop(); }, 'ligne en double': (x) => { x.push({ ...x[0] }); }, date: (x) => { x[0].date = `${AN + 1}-01-02`; }, 'ligne nulle': (x) => { x.push(null); } };
  for (const [nom, f] of Object.entries(retouches)) { const x = clone(); f(x); assert.equal(controlerOuverture(x, FAITS(), AN), false, nom); }
  assert.equal(controlerOuverture(null, FAITS(), AN), false); assert.equal(controlerOuverture(l, [], AN), false);
});

test('résultat antérieur resté au 12x : gardé tel quel et dit ; FEC déjà clôturé : rien d\'ajouté', () => {
  const f = [...FAITS(), F('AN', '129000', 9000, `${AN}-01-01`), F('AN', '101000', -9000, `${AN}-01-01`)];
  let r = calc({ faits: f, page: page({ ...PAGE, 120: 1691, 136: -1390 }) });
  assert.equal(r.lignes.filter((l) => l.compte === '129000').length, 2); assert.deepEqual(r.dits, ['resultat-anterieur-non-affecte']); assert.equal(r.cases.find((c) => c.case === '136').statut, 'egal-euro'); assert.equal(controlerOuverture(r.lignes, f, AN), true);
  const clos = [...FAITS(), F('OD', '681100', -130040, `${AN}-12-31`), F('OD', '706000', 40000, `${AN}-12-31`), F('OD', '614000', -40000, `${AN}-12-31`), F('OD', '129000', 130040, `${AN}-12-31`)];
  r = calc({ faits: clos }); assert.deepEqual(r.dits, []); assert.equal(r.statut, 'egal-depose'); assert.equal(r.lignes.filter((l) => /^12/.test(l.compte)).length, 1);
});

test('compte sans case, trésorerie, écart d\'un euro, arrondi par case', () => {
  let r = calc({ faits: [...FAITS(), F('OD', '199000', 100), F('OD', '401000', -100)], page: page({ ...PAGE, 166: 401 }) });
  assert.deepEqual(r.comptes_sans_case, ['199000']); assert.equal(r.statut, 'a-prouver'); assert.ok(r.raisons.includes('compte-sans-case'));
  r = calc({ faits: [...FAITS(), F('BQ', '512000', 10000), F('BQ', '401000', -10000)], page: page({ ...PAGE, 166: 500, '084': 100 }) });
  assert.equal(r.tresorerie_au_bilan, true); assert.deepEqual(r.dits, ['tresorerie-sans-banque']); assert.equal(r.statut, 'egal-depose');
  r = calc({ page: page({ ...PAGE, '028': 6000 }) }); assert.equal(r.statut, 'ecart'); assert.equal(r.cases.find((c) => c.case === '028').ecart_euros, 1);
  assert.equal(calc({ page: page({ ...PAGE, 140: 55 }) }).statut, 'ecart'); // case du bilan déposé absente de l'ouverture
});

test('signes : « (1 300) » et « -1 300 » négatifs ; signe détaché = case illisible, jamais un positif', () => {
  assert.equal(calc({ page: page({ ...PAGE, 136: '-1 300' }) }).statut, 'egal-depose'); assert.equal(calc({ page: page({ ...PAGE, 136: 1300 }) }).statut, 'ecart');
  for (const t of ['- 1 300', '-   1 300', '−   1 300', '(   1 300)', '1 300)', '(1 300', '(   1 300  )', '(   1 300']) { const r = calc({ page: page({ ...PAGE, 136: t }) }); assert.equal(r.statut, 'a-prouver', t); assert.ok(r.raisons.includes('case-illisible')); assert.equal(r.cases.find((c) => c.case === '136').juge_euros, null); }
  // même quand le montant perdu serait égal au bilan calculé
  const g = FAITS().map((f) => (f.compte_fec === '706000' ? F('BQ', '706000', -300080) : f.compte_fec === '108000' ? F('BQ', '108000', 300080) : f));
  assert.equal(calc({ faits: g, page: page({ ...PAGE, 120: -1000, 136: '-   1 300' }) }).statut, 'a-prouver');
  assert.deepEqual([...signesIsoles(page(PAGE))], []); assert.deepEqual([...signesIsoles('  Net  -  030   12')], []); assert.deepEqual([...signesIsoles('TVA 169        ) 172     12')], []);
});

test('bilan déposé remplacé, dépôt non prouvé, document non confirmé', () => {
  const st = (o) => { const r = calc(o); return [r.statut, r.raisons]; };
  assert.deepEqual(st({ plusRecentes: ['2032-11-30 x.pdf'] }), ['a-prouver', ['bilan-depose-remplace']]);
  assert.deepEqual(st({ accuse: { ok: false, depot: '30/11/2032', causes: ['date'] } }), ['a-prouver', ['bilan-depose-remplace']]);
  assert.deepEqual(st({ accuse: { ok: false, depot: '02/05/2032', causes: ['date'] } }), ['a-prouver', ['depot-non-prouve']]); // jour plus petit, mois égal : comparé comme une date
  assert.deepEqual(st({ accuse: { ok: false, depot: '01/06/2032', causes: ['date', 'négatif'] } }), ['a-prouver', ['bilan-depose-remplace', 'depot-non-prouve']]);
  for (const a of [null, { ok: false, causes: [] }, { ok: false, depot: DEPOT, causes: ['négatif'] }]) assert.deepEqual(st({ accuse: a }), ['a-prouver', ['depot-non-prouve']]);
  assert.deepEqual(st({ confirme: false }), ['a-prouver', ['juge-non-confirme']]); assert.deepEqual(st({ plusRecentes: undefined }), ['a-prouver', ['juge-non-confirme']]);
  for (const p of [null, 'autre page']) assert.deepEqual(st({ page: p }), ['a-prouver', ['bilan-depose-absent']]);
  assert.ok(calc({ page: '2033-A-SD' }).raisons.includes('aucune-case-jugee')); // page sans aucune case lisible
  assert.ok(calc({ faits: FAITS().map((f) => ({ ...f, journal_fec: 'OD' })) }).raisons.includes('fec-sans-a-nouveaux'));
});

test('FEC illisible : jamais une ouverture partielle', () => {
  const m = (f) => { const x = FAITS(); f(x); return x; };
  for (const [nom, x] of Object.entries({ vide: [], 'pas une liste': null, déséquilibre: m((x) => x.push(F('OD', '614000', 1))), montant: m((x) => { x[0].champs.debit = 12.5; }), absent: m((x) => { delete x[0].champs.credit; }), compte: m((x) => { x[0].compte_fec = '21A'; }),
    'classe 8': m((x) => x.push(F('OD', '890000', 0))), date: m((x) => { x[0].date = null; }), 'autre année': m((x) => { x[0].date = `${AN + 1}-01-01`; }), nul: m((x) => x.push(null)), journal: m((x) => { x[0].journal_fec = ''; }) })) assert.deepEqual(calc({ faits: x }), { erreur: 'fec-illisible' }, nom);
  assert.equal(calc({ faits: m((x) => { x[0].compte_fec = ' 213100 '; }) }).statut, 'egal-depose'); // espaces de bord
  assert.equal(calc({ faits: m((x) => { x[11].champs.aux_num = 'T1'; }) }).perimetre, 'tiers');
});

// ---- base ----
async function base(o = {}) {
  const depot = depotMemoire([]), faits = creerFaits(stockageMemoire()); depot.faits = faits;
  if (o.fec !== null) await fec(faits, o.fec || FAITS(), 'e'.repeat(64), o.nombre);
  if (o.plaquette !== null) await depot.etatEcrire(`base-juge-liasse:${AN}`, { fichier: FICHIER, sha256: 'p1', plus_recentes: [], page: 'x', pages: { '2033-A': page(PAGE) }, ...o.plaquette });
  if (o.accuse !== null) await depot.etatEcrire(`base-juge-accuse:${AN}`, { fichier: 'a.pdf', sha256: 'a1', texte: accuseFictif(AN, DEPOT), ...o.accuse });
  // plaquette de l'an dernier : jamais lue ici
  await depot.etatEcrire(`base-juge-liasse-prec:${AN}`, { fichier: 'x/2031-05-15 p.pdf', page: 'x', page_2033a: page({ '028': 1 }) });
  return { depot, faits };
}
async function fec(faits, lignes, sha, nombre = lignes.length, quand = '2026-01-02T01:00:00.000Z') {
  const doc = cleDoc(sha, 'fec-1'), v = { regle: 'r', version_code: 'fec-1', doc, fichier: { id: 'x', modifie: null }, lignes: nombre, totaux: {}, docs_sans_fait: 0 }, cle = cleJeu('fec', AN, v);
  await faits.ajouter([[doc, { nom: 'fec.txt', sources: ['x'], modifie: null, pages: null, origine: 'tableur', version_code: 'fec-1', texte_sha: sha }], ...lignes.map((x, i) => [cleFait({ type: 'fec', sha, position: 10 + i, version: 'fec-1' }), { ...x, texte_sha: sha }]),
    [cle, v], [cleFin('fec', AN, new Date(quand)), { jeu: cle, version_code: 'x' }]]);
}
const OUI = { plaquette: true, accuse: true };
const lancer = (b, corps = OUI, d = {}) => rangerOuvertureLmnp(AN, corps, { depot: b.depot, faits: b.faits, porte: async () => {}, maintenant: () => MAJ, ...d });
const lu = (b) => b.depot.etatLire(CLE_OUVERTURE(AN));

test('base : ouverture rangée sous l\'année suivante, réponse en codes et en nombres ; 2e passage = rien d\'écrit', async () => {
  const b = await base(), r = await lancer(b), v = await lu(b);
  assert.equal(CLE_OUVERTURE(AN), `base-ouverture:${AN + 1}`); assert.equal(r.ok, true); assert.equal(r.deja, false); assert.equal(r.statut, 'egal-depose'); assert.equal(v.ouverture.lignes.length, 8); assert.equal(v.exercice_clos, AN); assert.equal(v.sources.depot, DEPOT);
  assert.doesNotMatch(JSON.stringify(r), /ZORGLUB|213100|164100|500030|6001|plaquette/);
  let n = 0; const e = b.depot.etatEcrire.bind(b.depot); b.depot.etatEcrire = async (k, x) => { n++; return e(k, x); };
  assert.deepEqual(await lancer(b, OUI, { maintenant: () => 'plus tard' }), { ...r, deja: true }); assert.equal(n, 0);
  const nc = await lancer(b, {}); assert.equal(nc.statut, 'a-prouver'); assert.deepEqual(nc.raisons, ['juge-non-confirme']); assert.equal((await lu(b)).ouverture.statut, 'a-prouver'); assert.equal(n, 1);
});

test('base : clé changée à la main = repérée, bloquante et refaite', async () => {
  const b = await base(); await lancer(b); const v = structuredClone(await lu(b)); v.ouverture.lignes[0].credit += 100; v.ouverture.lignes[1].debit += 100; await b.depot.etatEcrire(CLE_OUVERTURE(AN), v);
  const r = await lancer(b); assert.equal(r.ok, false); assert.equal(r.code, 'ouverture-retouchee'); assert.equal(messageOuverture(r).ecart, true); assert.equal(controlerOuverture((await lu(b)).ouverture.lignes, FAITS(), AN), true); assert.equal((await lancer(b)).ok, true);
});

test('base : source illisible = l\'erreur remplace l\'ancien « egal-depose » ; écart au bilan déposé bloquant', async () => {
  const b = await base(); await lancer(b);
  await fec(b.faits, [...FAITS(), F('OD', '614000', 5)], 'f'.repeat(64), undefined, '2026-01-03T01:00:00.000Z');
  let r = await lancer(b); assert.deepEqual(r, { ok: false, code: 'fec-illisible' }); let v = await lu(b); assert.equal(v.erreur, 'fec-illisible'); assert.equal(v.ouverture, undefined);
  r = await lancer(b); assert.equal(r.code, 'fec-illisible'); // toujours bloquant, même déjà rangé
  assert.equal((await lancer(await base({ nombre: 5 }))).code, 'fec-illisible');
  const c = await base({ plaquette: { pages: { '2033-A': page({ ...PAGE, 156: 4100 }) } } }); r = await lancer(c); assert.equal(r.ok, false); assert.equal(r.code, 'ecart-bilan-depose'); assert.equal(r.compteurs.cases_ecarts, 1); assert.equal((await lu(c)).ouverture.cases.find((x) => x.statut === 'ecart').case, '156');
  // jeu déclaré mais introuvable : remplace ; vraie panne : ancien résultat gardé
  const d = await base(); await lancer(d); const avant = await lu(d);
  assert.deepEqual(await lancer(d, OUI, { faits: { jeuActif: async () => { throw new Error('base 503'); } } }), { ok: false, code: 'lecture-ratee' }); assert.deepEqual(await lu(d), avant);
  assert.equal((await lancer(d, OUI, { faits: { jeuActif: async () => { throw new Error('fin fin:fec:2031:x : jeu jeu:fec:2031:abc introuvable'); } } })).code, 'fec-illisible'); assert.equal((await lu(d)).erreur, 'fec-illisible');
});

test('base : documents absents, autre année, porte refusée, écriture ratée', async () => {
  assert.deepEqual((await lancer(await base({ plaquette: null }))).raisons, ['juge-non-confirme', 'depot-non-prouve', 'bilan-depose-absent']);
  assert.deepEqual((await lancer(await base({ accuse: null }))).raisons, ['depot-non-prouve']);
  assert.deepEqual((await lancer(await base({ accuse: { texte: accuseFictif(AN, DEPOT, { positif: false }) } }))).raisons, ['depot-non-prouve']);
  assert.deepEqual((await lancer(await base({ accuse: { texte: accuseFictif(AN, '30/11/2032') } }))).raisons, ['bilan-depose-remplace']);
  let b = await base({ fec: null }); assert.deepEqual(await lancer(b), { ok: true, code: 'fec-absent' }); assert.equal(await lu(b), null);
  b = await base(); await lancer(b); const r = await lancer({ depot: b.depot, faits: creerFaits(stockageMemoire()) }); assert.equal(r.code, 'fec-absent'); assert.equal(messageOuverture(r).ecart, true); assert.match(messageOuverture(r).textes[0], /disparu/); assert.equal((await lu(b)).erreur, 'fec-absent'); // disparu après coup : remplacé
  b = await base(); assert.deepEqual(await lancer(b, OUI, { porte: async () => { throw new Error('x'); } }), { ok: false, code: 'ecriture-refusee' }); assert.equal(await lu(b), null);
  b.depot.etatEcrire = async () => {}; assert.deepEqual(await lancer(b), { ok: false, code: 'ecriture-ratee' });
  for (const a of [NaN, 1999, '2031']) assert.equal((await rangerOuvertureLmnp(/** @type {any} */ (a), OUI, {})).code, 'annee-illisible');
});

test('base : contrôle strict avant d\'écrire et après relecture ; chaque document confirmé ; chaque source dans l\'empreinte', async () => {
  let b = await base(); assert.deepEqual(await lancer(b, OUI, { controler: () => false }), { ok: false, code: 'ouverture-retouchee' }); assert.equal(await lu(b), null);
  // la base rend autre chose que ce qui est écrit, empreinte refaite comprise
  const e = b.depot.etatEcrire.bind(b.depot); b.depot.etatEcrire = async (k, v) => { const x = structuredClone(v); x.ouverture.lignes.pop(); return e(k, x); }; assert.equal((await lancer(b)).code, 'ecriture-ratee');
  for (const c of [{ plaquette: true, accuse: false }, { plaquette: false, accuse: true }, null, { plaquette: 'oui', accuse: 'oui' }]) assert.deepEqual((await lancer(await base(), c)).raisons, ['juge-non-confirme']);
  // déclaration rectificative : FEC, plaquette et accusé tous remplacés = nouvelle ouverture égale ; un seul remplacé = jamais égale
  b = await base(); await lancer(b); const v1 = await lu(b), plus = [F('HA', '614000', 10000), F('HA', '401000', -10000)];
  await fec(b.faits, [...FAITS(), ...plus], 'f'.repeat(64), undefined, '2026-01-03T01:00:00.000Z'); assert.equal((await lancer(b)).code, 'ecart-bilan-depose');
  await b.depot.etatEcrire(`base-juge-liasse:${AN}`, { fichier: 'x/2032-11-30 rectificative.pdf', sha256: 'p2', plus_recentes: [], page: 'x', pages: { '2033-A': page({ ...PAGE, 136: -1400, 166: 500 }) } }); assert.deepEqual((await lancer(b)).raisons, ['depot-non-prouve']);
  await b.depot.etatEcrire(`base-juge-accuse:${AN}`, { fichier: 'b.pdf', sha256: 'a2', texte: accuseFictif(AN, '30/11/2032') }); assert.equal((await lancer(b)).statut, 'egal-depose'); const v2 = await lu(b); assert.notEqual(v2.calcul, v1.calcul); assert.notEqual(v2.sources.fec, v1.sources.fec);
  // même contenu, autre empreinte de document = rangé de nouveau
  await b.depot.etatEcrire(`base-juge-accuse:${AN}`, { fichier: 'b.pdf', sha256: 'a3', texte: accuseFictif(AN, '30/11/2032') }); assert.equal((await lancer(b)).deja, false); assert.match((await lu(b)).sources.config_sha, /^[0-9a-f]{64}$/);
  await b.depot.etatEcrire(`base-juge-liasse:${AN}`, { ...(await b.depot.etatLire(`base-juge-liasse:${AN}`)), sha256: 'p3' }); assert.equal((await lancer(b)).deja, false); assert.equal((await lu(b)).sources.plaquette_sha, 'p3');
  // le FEC de l'année suivante n'est jamais demandé ; lecture d'une clé en échec = rien d'écrit
  b = await base(); /** @type {number[]} */ const ans = [], f = { ...b.faits, jeuActif: async (t, a) => { ans.push(a); return b.faits.jeuActif(t, a); } }; await lancer(b, OUI, { faits: f }); assert.deepEqual(ans, [AN]);
  const l = b.depot.etatLire.bind(b.depot); b.depot.etatLire = async (k) => { if (/accuse/.test(k)) throw new Error('base 503'); return l(k); }; assert.deepEqual(await lancer(b), { ok: false, code: 'lecture-ratee' });
});

test('robot : codes de listes fermées et nombres ; accès et branchement', async () => {
  let m = messageOuverture(await lancer(await base())); assert.equal(m.ecart, false); assert.match(m.textes[0], /8 comptes, 6\/6 cases égales au bilan déposé, egal-depose ; raisons : aucune/);
  m = messageOuverture({ ok: true, code: 'fec-absent' }); assert.equal(m.ecart, false);
  m = messageOuverture({ ok: false, code: 'Zorglub 12', statut: 'Zorglub', raisons: ['Zorglub'], dits: 'Zorglub', compteurs: { lignes: 'Zorglub', cases: 1.5 } }); assert.equal(m.ecart, true); assert.doesNotMatch(m.textes.join(' '), /Zorglub|1\.5/);
  for (const r of [null, undefined, {}, { ok: true }]) assert.equal(messageOuverture(r).ecart, true);
  const ref = (f, b = 'main') => `x/y/.github/workflows/${f}@refs/heads/${b}`; assert.equal(opAutorisee('ouverturelmnp', ref('compta-classement.yml')), true); for (const x of [ref('compta-journal.yml'), ref('compta-classement.yml', 'recette'), '']) assert.equal(opAutorisee('ouverturelmnp', x), false);
  const robot = readFileSync('compta/preuves/classement.mjs', 'utf8'); assert.match(robot, /op=ouverturelmnp&an=\$\{AN\}`, \{ plaquette: confirmes\.plaquette === true, accuse: confirmes\.accuse === true \}/); assert.match(robot, /if \(mo\.ecart\) bloquants\+\+;/); assert.match(robot, /confirmes\[doc\] = lj\.ok === true && !lj\.absent/); assert.match(readFileSync('compta/preuves/charger.mjs', 'utf8'), /\|ouverturelmnp\|/);
  // chaque code écrit dans les modules est dans une liste fermée
  const src = readFileSync('compta/preuves/ouverture-suivante.js', 'utf8'); for (const [, c] of src.matchAll(/raisons\.add\('([a-z-]+)'\)/g)) assert.ok(RAISONS_OUVERTURE.includes(c), c); for (const [, c] of src.matchAll(/dits\.add\('([a-z-]+)'\)/g)) assert.ok(DITS_OUVERTURE.includes(c), c);
  for (const [, c] of readFileSync('api/_compta_ouverture_lmnp.js', 'utf8').matchAll(/code: '([a-z-]+)'/g)) assert.ok(ARRETS_OUVERTURE.includes(c), c);
});

// Lot ouverture-lmnp-2 (24/12/2026) : la ligne du résultat de N, tirée des classes 6 et 7 du FEC, porte resultat_exercice ; jamais un 12 ancien.
test('ouverture-lmnp-2 : seule la ligne du résultat de N est marquée ; bénéfice, 12 ancien, FEC soldé, résultat nul ; marque dans le contrôle', () => {
  const marquees = (r) => r.lignes.filter((l) => l.resultat_exercice === true).map((l) => [l.compte, l.debit - l.credit]);
  const r = calc(); assert.deepEqual(marquees(r), [['129000', 130040]]); assert.ok(r.lignes.every((l) => l.resultat_exercice === undefined || l.resultat_exercice === true));
  // bénéfice : 120000 au crédit
  const ben = [...FAITS().filter((f) => f.compte_fec !== '681100' && f.compte_fec !== '281310'), F('BQ', '108000', 10000), F('BQ', '706000', -10000)];
  assert.deepEqual(marquees(calc({ faits: ben })), [['120000', -10000]]);
  // 12 ancien non affecté + résultat de N : deux 129000, un seul marqué
  const vieux = [...FAITS(), F('AN', '129000', 9000, `${AN}-01-01`), F('AN', '101000', -9000, `${AN}-01-01`)];
  const rv = calc({ faits: vieux, page: page({ ...PAGE, 120: 1691, 136: -1390 }) });
  assert.equal(rv.lignes.filter((l) => l.compte === '129000').length, 2); assert.deepEqual(marquees(rv), [['129000', 130040]]);
  // FEC déjà soldé : aucune ligne marquée
  const clos = [...FAITS(), F('OD', '681100', -130040, `${AN}-12-31`), F('OD', '706000', 40000, `${AN}-12-31`), F('OD', '614000', -40000, `${AN}-12-31`), F('OD', '129000', 130040, `${AN}-12-31`)];
  assert.deepEqual(marquees(calc({ faits: clos })), []);
  // résultat nul : aucune marque
  const nul = FAITS().filter((f) => !/^[67]/.test(f.compte_fec) && !['281310', '401000'].includes(f.compte_fec)).concat([F('BQ', '108000', -40000), F('BQ', '471000', 0)]).filter((f) => f.compte_fec !== '108000' && f.compte_fec !== '471000');
  assert.deepEqual(marquees(calc({ faits: nul })), []);
  // contrôle : marque perdue, déplacée ou ajoutée = clé refusée
  const l = r.lignes, i = l.findIndex((x) => x.resultat_exercice), j = l.findIndex((x) => x.compte === '164100');
  assert.equal(controlerOuverture(l, FAITS(), AN), true);
  const sans = l.map((x) => { const { resultat_exercice, ...y } = x; return y; });
  assert.equal(controlerOuverture(sans, FAITS(), AN), false, 'marque perdue');
  assert.equal(controlerOuverture(l.map((x, k) => (k === j ? { ...x, resultat_exercice: true } : x)), FAITS(), AN), false, 'marque en plus');
  assert.equal(controlerOuverture(l.map((x, k) => (k === i ? sans[k] : k === j ? { ...x, resultat_exercice: true } : x)), FAITS(), AN), false, 'marque déplacée');
});
