// Lot ouverture-entites-2026-1 : ouverture d'une société tirée du grand livre du cabinet. Un test au moins par cas et par panne de
// docs/lancements/LOT-ouverture-entites-2026-1.json. Base en mémoire ; société, tiers et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ARRETS, faitsDuGrandLivre, messageOuvertureEntite, ouvertureEntite } from '../compta/preuves/ouverture-entite.js';
import { CLE_OUVERTURE_ENTITE, rangerOuvertureEntite } from '../api/_compta_ouverture_entite.js';
import { journalEntite, ouvertureSuivante } from '../compta/preuves/pieces-entite.mjs';
import { opAutorisee } from '../api/_compta_acces.js';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';
import { depotMemoire } from '../api/_pieces.js';

const AN = 2031, REGLES = JSON.parse(readFileSync('config/liasse_is.json', 'utf8'));
const TIERS = { F: '40', C: '41' }, CORR = { 401000: '40', 411000: '41', 613200: '613000' };
const T = (s) => ({ debit: s > 0 ? s + 500 : 500, credit: s > 0 ? 500 : 500 - s, solde: s });
/** banque 100000, clients 30000, capital -90000, fournisseurs -20000, ventes -50000, loyers 30000 → bénéfice 20000 */
const SOLDES = { 101300: -90000, 512000: 100000, 40: -20000, FTRUC: -20000, FVIDE: 0, 41: 30000, CMACHIN: 30000, 613000: 30000, 706000: -50000 };
const GL = (plus = {}, o = {}) => { const s = { ...SOLDES, ...plus }; const totaux = Object.fromEntries(Object.entries(s).filter(([, v]) => v !== null).map(([k, v]) => [k, T(v)])); return { docs: ['doc:a:v'], a_prouver: [], totaux, ecritures: { lues: 9, egaux: Object.keys(totaux).filter((k) => k.length > 2), a_prouver: ['compte 40 : total imprimé sans écriture lue'] }, ...o }; };
const K = (c) => (c === null ? { etat: 'vide-ancre', centimes: null, type: 'montant' } : c === '?' ? { etat: 'non-lue', centimes: null, type: 'montant' } : { etat: 'imprime', centimes: c, type: 'montant' });
const LIASSE = (plus = {}, o = {}) => ({ a_prouver: [], cases: Object.fromEntries(Object.entries({ '068': 30000, '084': 100000, '096': 130000, 110: 130000, 120: 90000, 136: 20000, 142: 110000, 166: 20000, 176: 20000, 180: 130000, '060': null, ...plus }).filter(([, v]) => v !== undefined).map(([k, v]) => [`2033-A|${k}`, K(v)])), ...o });
const calc = (o = {}) => ouvertureEntite({ an: AN, gl: GL(), liasse: LIASSE(), fecRange: false, tiers: TIERS, correspondance: CORR, reglesLiasse: REGLES, ...o });
const err = (gl) => calc({ gl }).erreur;
const cles = (r) => r.lignes.map((l) => `${l.compte}|${l.tiers || ''}|${l.debit - l.credit}${l.resultat_exercice ? '|R' : ''}`);

test('grand livre équilibré : tiers repris sous leur compte général, collectif et comptes soldés absents, résultat avant affectation', () => {
  const r = calc();
  assert.deepEqual(cles(r), ['101300||-90000', '401000|FTRUC|-20000', '411000|CMACHIN|30000', '512000||100000', '120000||-20000|R']);
  assert.ok(r.lignes.every((l) => l.date === '2032-01-01')); assert.deepEqual([r.total_debit, r.total_credit], [130000, 130000]);
  assert.deepEqual([r.statut, r.depot, r.raisons, r.dits, r.comptes_sans_case], ['repris-egal', 'non-prouve', [], [], []]);
  assert.deepEqual(r.compteurs, { lignes: 5, egales: 10, zero: 1, ecarts: 0, non_lues: 0, non_comparees: 0 });
  assert.doesNotMatch(JSON.stringify(r), /"prouve"|déposé/); // le moteur commun pose « prouve » : jamais repris
});

test('perte : 129000 ; ancien résultat gardé sur sa ligne, dit seulement si l\'exercice a un résultat', () => {
  assert.ok(cles(calc({ gl: GL({ 613000: 90000, 512000: 40000 }) })).includes('129000||40000|R'));
  const r = calc({ gl: GL({ 120000: -5000, 512000: 105000 }) }); assert.deepEqual(cles(r).filter((x) => x.startsWith('12')), ['120000||-5000', '120000||-20000|R']); assert.deepEqual(r.dits, ['resultat-anterieur-non-affecte']);
  const s = calc({ gl: GL({ 120000: -20000, 706000: 0, 613000: 0 }) }); assert.deepEqual(s.dits, []); assert.ok(cles(s).includes('120000||-20000')); assert.equal(s.statut, 'repris-egal');
});

test('collectif et tiers : au centime, sinon arrêt ; aucun rattachement deviné', () => {
  for (const plus of [{ FTRUC: -19999, 512000: 99999 }, { 40: -20001 }, { 40: null }, { FTRUC: null, FVIDE: null }]) assert.equal(err(GL(plus)), 'tiers-differents-du-collectif', JSON.stringify(plus));
  for (const k of ['XTRUC', '42', '801000', '900000', '4010', 'constructor']) assert.equal(err(GL({ [k]: 0 })), 'compte-illisible', k);
  assert.equal(calc({ correspondance: { ...CORR, 401100: '40' } }).erreur, 'compte-illisible'); assert.equal(calc({ correspondance: {} }).erreur, 'compte-illisible');
  assert.equal(calc({ tiers: { F: '40' } }).erreur, 'compte-illisible'); // tiers clients non réglés
});

test('tiers de sens contraires : aucun compensé, dit à part', () => {
  const r = calc({ gl: GL({ CMACHIN: 35000, CAUTRE: -5000 }) }); assert.ok(cles(r).includes('411000|CAUTRE|-5000') && cles(r).includes('411000|CMACHIN|35000')); assert.deepEqual([r.dits, r.statut], [['tiers-de-sens-contraires'], 'repris-egal']);
});

test('grand livre illisible, déséquilibré ou à prouver : arrêt, jamais une ouverture partielle', () => {
  assert.equal(err(GL({}, { a_prouver: ['total du compte refusé'] })), 'grand-livre-a-prouver');
  assert.equal(err(GL({}, { docs: [], a_prouver: ['grand livre de l\'exercice absent'], totaux: {} })), 'grand-livre-absent');
  assert.equal(err(GL({ 512000: 100001 })), 'grand-livre-illisible');
  for (const t of [{ debit: 1, credit: 0, solde: 2 }, { debit: 0.5, credit: 0, solde: 0.5 }, { debit: '1', credit: 0, solde: 1 }, null]) { const g = GL(); g.totaux[512000] = t; assert.equal(err(g), 'grand-livre-illisible'); }
  for (const g of [null, [], {}, { totaux: {}, docs: ['a'], a_prouver: [] }, { ...GL(), totaux: [] }]) assert.equal(err(g), 'grand-livre-illisible');
  assert.equal(err(GL(Object.fromEntries(Object.keys(SOLDES).map((k) => [k, 0])))), 'grand-livre-illisible'); // tout à zéro
  assert.ok('faits' in faitsDuGrandLivre(GL(), TIERS, CORR));
});

test('écritures d\'un compte repris différentes de son total, ou non lues : raison ; le collectif n\'est pas concerné', () => {
  const g = GL(); g.ecritures.egaux = g.ecritures.egaux.filter((c) => c !== 'FTRUC'); assert.deepEqual([calc({ gl: g }).statut, calc({ gl: g }).raisons], ['repris-incomplet', ['ecritures-a-prouver']]);
  assert.deepEqual(calc({ gl: GL({}, { ecritures: undefined }) }).raisons, ['ecritures-a-prouver']);
});

test('plaquette : absente ou bloquée = non contrôlée ; écart, case non lue, non comparée, compte sans case, aucune case', () => {
  for (const liasse of [null, LIASSE({}, { a_prouver: ['formulaire 2033-A : absent'] })]) { const r = calc({ liasse }); assert.deepEqual([r.statut, r.raisons], ['non-controle', ['plaquette-absente']]); }
  const e = calc({ liasse: LIASSE({ '084': 100100 }) }); assert.deepEqual([e.statut, e.compteurs.ecarts], ['ecart', 1]); assert.ok(cles(e).includes('512000||100000')); // rien corrigé
  assert.deepEqual([calc({ liasse: LIASSE({ '060': '?' }) }).statut, calc({ liasse: LIASSE({ '060': '?' }) }).raisons], ['repris-incomplet', ['case-non-lue']]); // totaux pourtant égaux
  for (const c of ['060', '066', '086', '094', '131', '182', '184', '193', '195', '197', '180']) for (const e of [K('?'), { etat: 'imprime', centimes: null, type: 'montant' }]) { // même hors calcul (GRAVE de la 1re relecture)
    const li = LIASSE(); li.cases[`2033-A|${c}`] = e; const r = calc({ liasse: li }); assert.ok(r.statut === 'repris-incomplet' && r.raisons.includes('case-non-lue') && r.compteurs.non_lues === 1, c);
  }
  for (const li of [[], 'x', { cases: {} }, { a_prouver: 'x', cases: {} }, { a_prouver: [] }, { a_prouver: [], cases: { '2033-A|060': null } }]) assert.equal(calc({ liasse: li }).erreur, 'plaquette-illisible');
  assert.deepEqual(calc({ liasse: LIASSE({ '068': undefined }) }).raisons, ['case-non-comparee']);
  assert.deepEqual(calc({ liasse: LIASSE({ 195: null }) }).raisons, []); assert.deepEqual(calc({ liasse: LIASSE({ 195: 700 }) }).raisons, ['case-non-comparee']);
  assert.ok(calc({ gl: GL({ 181000: 100, 512000: 99900 }) }).raisons.includes('compte-sans-case'));
  const vide = calc({ liasse: LIASSE({}, { cases: { '2033-A|060': K(null) } }) }); assert.ok(vide.raisons.includes('aucune-case-jugee')); assert.equal(vide.compteurs.egales, 0);
});

// ── rangement ──
let nFin = 0;
const poser = async (faits, mot, an, valeur) => { const cle = cleJeu(mot, an, valeur); await faits.ajouter([[cle, valeur], [cleFin(mot, an, new Date(Date.UTC(2026, 0, 1) + (nFin += 1) * 6e4)), { jeu: cle }]]); };
const base = async (gl = GL(), li = LIASSE()) => { const depot = depotMemoire(), faits = creerFaits(stockageMemoire()); if (gl) await poser(faits, 'gl-zorglub', AN, gl); if (li) await poser(faits, 'liasse-zorglub', AN, li); return { depot, faits, porte: async () => {}, maintenant: () => '2032-05-05T00:00:00.000Z', tiers: { ZORGLUB: TIERS }, correspondance: CORR }; };
const cle = CLE_OUVERTURE_ENTITE('ZORGLUB', AN);

test('rangement : clé de l\'année suivante, réponse sans montant ; second passage « déjà rangé » ; FEC arrivé = dit', async () => {
  const d = await base(), r = await rangerOuvertureEntite(AN, 'zorglub', d); assert.equal(cle, 'base-ouverture-zorglub:2032');
  assert.deepEqual([r.ok, r.deja, r.statut, r.depot], [true, false, 'repris-egal', 'non-prouve']); assert.doesNotMatch(JSON.stringify(r), /000|TRUC/);
  const v = await d.depot.etatLire(cle); assert.deepEqual([v.an, v.exercice_clos, v.entite, v.ouverture.lignes.length], [2032, AN, 'ZORGLUB', 5]);
  let ecrits = 0; const e = d.depot.etatEcrire; d.depot.etatEcrire = async (...a) => { ecrits++; return e.apply(d.depot, a); };
  assert.equal((await rangerOuvertureEntite(AN, 'ZORGLUB', d)).deja, true); assert.equal(ecrits, 0);
  await poser(d.faits, 'fec-zorglub', AN, { doc: 'x' }); assert.deepEqual((await rangerOuvertureEntite(AN, 'ZORGLUB', d)).dits, ['fec-range']); assert.equal(ecrits, 1);
});

test('sources refaites, retouche à la main, écart', async () => {
  const d = await base(); await rangerOuvertureEntite(AN, 'ZORGLUB', d);
  await d.depot.etatEcrire(cle, { ...(await d.depot.etatLire(cle)), ouverture: { lignes: [] } });
  assert.equal((await rangerOuvertureEntite(AN, 'ZORGLUB', d)).code, 'ouverture-retouchee'); assert.equal((await rangerOuvertureEntite(AN, 'ZORGLUB', d)).ok, true);
  await poser(d.faits, 'liasse-zorglub', AN, LIASSE({ '084': 1 }));
  const r = await rangerOuvertureEntite(AN, 'ZORGLUB', d); assert.deepEqual([r.ok, r.code, r.deja], [false, 'ecart-plaquette', false]);
});

test('plaquette introuvable ou de forme inattendue : erreur bloquante, l\'ancien résultat est remplacé ; société ou année de la clé retouchée = vue', async () => {
  const d = await base(); await rangerOuvertureEntite(AN, 'ZORGLUB', d); const { jeuActif } = d.faits;
  const perdue = { ...d, faits: { ...d.faits, jeuActif: async (m, a) => { if (m.startsWith('liasse')) throw new Error(`${m} : jeu x introuvable`); return jeuActif(m, a); } } };
  assert.deepEqual(await rangerOuvertureEntite(AN, 'ZORGLUB', perdue), { ok: false, code: 'plaquette-illisible' }); const v = await d.depot.etatLire(cle); assert.deepEqual([v.erreur, v.ouverture], ['plaquette-illisible', undefined]);
  await rangerOuvertureEntite(AN, 'ZORGLUB', d);
  for (const plus of [{ an: 1999 }, { entite: 'X' }]) { await d.depot.etatEcrire(cle, { ...(await d.depot.etatLire(cle)), ...plus }); assert.equal((await rangerOuvertureEntite(AN, 'ZORGLUB', d)).code, 'ouverture-retouchee'); }
});

test('données absentes : grand livre jamais rangé = dit, rien écrit ; disparu ensuite = bloquant et ancien résultat remplacé', async () => {
  for (const gl of [null, GL({}, { docs: [], totaux: {}, a_prouver: ['absent'] })]) { const d = await base(gl); assert.deepEqual(await rangerOuvertureEntite(AN, 'ZORGLUB', d), { ok: true, code: 'grand-livre-absent' }); assert.equal(await d.depot.etatLire(cle), null); }
  const d = await base(); await rangerOuvertureEntite(AN, 'ZORGLUB', d);
  await poser(d.faits, 'gl-zorglub', AN, GL({}, { docs: [], totaux: {}, a_prouver: ['absent'] }));
  assert.deepEqual(await rangerOuvertureEntite(AN, 'ZORGLUB', d), { ok: false, code: 'grand-livre-absent' }); const v = await d.depot.etatLire(cle); assert.deepEqual([v.erreur, v.ouverture], ['grand-livre-absent', undefined]);
  const p = await base(GL(), null); assert.deepEqual([(await rangerOuvertureEntite(AN, 'ZORGLUB', p)).statut], ['non-controle']);
});

test('pannes : lecture coupée = rien écrit ; jeu introuvable = illisible ; écriture refusée ou perdue ; société ou année inconnue', async () => {
  const d = await base(), avec = (jeuActif) => ({ ...d, faits: { ...d.faits, jeuActif } });
  assert.equal((await rangerOuvertureEntite(AN, 'ZORGLUB', avec(async () => { throw new Error('timeout'); }))).code, 'lecture-ratee'); assert.equal(await d.depot.etatLire(cle), null);
  assert.equal((await rangerOuvertureEntite(AN, 'ZORGLUB', avec(async (m) => { throw new Error(`${m} : jeu x introuvable`); }))).code, 'grand-livre-illisible');
  assert.equal((await rangerOuvertureEntite(AN, 'ZORGLUB', { ...d, porte: async () => { throw new Error('non'); } })).code, 'ecriture-refusee');
  assert.equal((await rangerOuvertureEntite(AN, 'ZORGLUB', { ...d, depot: { etatLire: async () => null, etatEcrire: async () => {} } })).code, 'ecriture-ratee');
  for (const e of ['LMNP', '', 'constructor', 'toString']) assert.equal((await rangerOuvertureEntite(AN, e, { ...d, tiers: undefined, correspondance: undefined })).code, 'societe-inconnue', e);
  assert.equal((await rangerOuvertureEntite(NaN, 'ZORGLUB', d)).code, 'annee-illisible');
});

// ── robot ──
const OK = { ok: true, deja: false, statut: 'repris-incomplet', depot: 'non-prouve', raisons: ['case-non-lue', '<nom>'], dits: [], compteurs: { lignes: 5, egales: 9, zero: 1, ecarts: 0, non_lues: 1, non_comparees: 0 } };
test('message public : codes et nombres, dépôt non prouvé dit, réponse illisible = erreur', () => {
  const m = messageOuvertureEntite(OK); assert.equal(m.ecart, false); assert.match(m.textes[0], /repris-incomplet, 5 lignes ; plaquette : 9 cases égales, 1 à zéro, 0 écart\(s\), 1 non lue\(s\).*dépôt du bilan non prouvé ; raisons : case-non-lue, autre$/); assert.doesNotMatch(m.textes[0], /nom>/);
  for (const r of [null, {}, '', { ok: true }, { ...OK, statut: 'prouve' }, { ...OK, depot: 'prouve' }, { ...OK, compteurs: { lignes: 5 } }, { ...OK, compteurs: { ...OK.compteurs, egales: '9 €' } }, { ok: false, code: 'secret 12' }]) { const x = messageOuvertureEntite(r); assert.equal(x.ecart, true, JSON.stringify(r)); assert.equal(x.textes.at(-1), 'réponse illisible'); }
  for (const code of ARRETS) assert.deepEqual(messageOuvertureEntite({ ok: false, code }), { ecart: true, textes: [code] });
  assert.equal(messageOuvertureEntite({ ok: true, code: 'grand-livre-absent' }).ecart, false);
  assert.equal(messageOuvertureEntite({ ...OK, ok: false, code: 'ecart-plaquette' }).textes.length, 2);
});

test('robot : après les pièces, avant le journal ; pièce en erreur = sautée, le journal suit ; exercice pas à juger = pas demandée', async () => {
  const essai = async (rate, juger = true, rep = OK) => {
    const vus = [], log = [];
    const appel = async (q) => { vus.push(q); if (q.startsWith('op=fecfaits')) return { ok: true, lignes: 1 }; if (q.startsWith('op=ouvertureentite')) { if (rep instanceof Error) throw rep; return rep; } if (rate && q.endsWith(`sorte=${rate}`)) return { ok: false, erreur: 'x' }; if (q.startsWith('op=piecesentite')) return { ok: true, pieces: 1, faits: 1, aProuver: 0, deja: true }; return { ok: false, erreur: 'fin' }; };
    await journalEntite(AN, 'ZORGLUB', appel, (m) => log.push(m), { pieces: { ZORGLUB: { gl: {}, liasse: {} } } }, juger); return { vus, log, i: vus.findIndex((q) => q.startsWith('op=ouvertureentite')), j: vus.findIndex((q) => q.startsWith('op=journalentite')) };
  };
  const a = await essai(null); assert.equal(a.vus[a.i], `op=ouvertureentite&an=${AN}&entite=ZORGLUB`); assert.equal(a.j, a.i + 1); assert.ok(a.vus[a.i - 1].startsWith('op=piecesentite')); assert.ok(a.log.some((x) => x.startsWith('ouverture ZORGLUB 2032 : reprise du cabinet')));
  for (const s of ['gl', 'liasse']) { const b = await essai(s); assert.equal(b.i, -1); assert.ok(b.j > 0); assert.ok(b.log.some((x) => /ouverture ZORGLUB 2032 : .*sautée$/.test(x))); }
  assert.equal((await essai(null, false)).i, -1);
  const c = await essai(null, true, new Error('coupure')); assert.ok(c.j > 0 && c.log.includes('::error::ouverture ZORGLUB 2032 : réponse illisible'));
  assert.equal(await ouvertureSuivante(AN, 'ZORGLUB', async () => OK, () => {}, false), 0); assert.equal(await ouvertureSuivante(AN, 'ZORGLUB', async () => ({ ...OK, ok: false, code: 'ecart-plaquette' }), () => {}, false), 1);
});

test('branchement : robot « Journal de banque » seul, demande rejouable, réglages cohérents avec le journal des sociétés', () => {
  const ref = (w) => `x/y/.github/workflows/${w}@refs/heads/main`; assert.equal(opAutorisee('ouvertureentite', ref('compta-journal.yml')), true); assert.equal(opAutorisee('ouvertureentite', ref('compta-classement.yml')), false);
  assert.match(readFileSync('compta/preuves/charger.mjs', 'utf8'), /const relancable = [^\n]*\|ouvertureentite\|/);
  assert.match(readFileSync('api/compta.js', 'utf8'), /\n {4}if \(op === 'ouvertureentite' && req\.method === 'POST'\) return send\(res, 200, await \(await import\('\.\/_compta_ouverture_entite\.js'\)\)\.rangerOuvertureEntite/);
  const { tiers } = JSON.parse(readFileSync('config/ouverture-entites.json', 'utf8')), { entites } = JSON.parse(readFileSync('config/journal-entites.json', 'utf8'));
  for (const [e, t] of Object.entries(tiers)) for (const col of Object.values(t)) assert.equal(Object.values(entites[e].correspondance).filter((x) => x === col).length, 1, `${e} ${col}`);
});
