// Lot fec-forme-1 (étape 71) : forme du FEC tiré d'un journal en brouillard. Un test au moins par cas et par panne de
// docs/lancements/LOT-fec-forme-1.json. Base en mémoire ; sociétés, tiers, montants et dates inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { genererFEC, COLONNES_FEC } from '../api/_fec.js';
import { controleConformiteFEC } from '../api/_fec_conformite.js';
import { formeFec, nomsDuFecAvant } from '../compta/preuves/forme-fec.js';
import { CLE_FORME, rangerFormeFec } from '../api/_compta_fec_forme.js';
import { formeFec as robotForme } from '../compta/preuves/pieces-entite.mjs';
import { opAutorisee } from '../api/_compta_acces.js';
import { creerFaits, stockageMemoire, cleFait, cleDoc, cleJeu, cleFin } from '../api/_faits.js';
import { depotMemoire } from '../api/_pieces.js';

const AN = 2031, SIREN = '000000000', MAJ = '2032-05-20T01:00:00.000Z';
const COMMUNS = { OD: 'Opérations diverses', AC: 'Achats', VE: 'Ventes', BR: 'Banque reprise' };
const CFG = { journaux: { b: { code: 'BQ1', lib: 'Banque ZORGLUB' } }, ouverture: { code: 'AN', lib: 'A-nouveaux' }, correspondance: { 613200: '613000' }, alternatives: { 455001: ['267000'] }, reprise: { 503000: '512200' } };
const L = (compte, m, plus = {}) => ({ compte, aux: null, debit: m > 0 ? m : 0, credit: m < 0 ? -m : 0, statut: 'prouve', ...plus });
const E = (journal, n, date, lignes, plus = {}) => ({ journal, num: `${journal}-${String(n).padStart(4, '0')}`, date, piece: `P${n}`, lib: 'ZORGLUB', source: 's', origine: journal === 'AN' ? 'ouverture' : 'banque', lignes, ...plus });
const JOURNAL = () => ({ ecritures: [E('AN', 1, `${AN}-01-01`, [L('512100', 5000), L('101000', -5000)]), E('BQ1', 1, `${AN}-02-03`, [L('627500', 300), L('512100', -300)]), E('BQ1', 2, `${AN}-03-04`, [L('401000', 700, { aux: 'FTRUC' }), L('512100', -700)])], auxiliaires: { 401000: { FTRUC: { lib: 'TRUC' } } } });
const FA = (compte, lib, m = 0, plus = {}) => ({ journal_fec: 'BQ', date: `${AN - 1}-05-05`, compte_fec: compte, reference: null, libelle_imprime: 'x', champs: { ecriture_num: '1', debit: m > 0 ? m : 0, credit: m < 0 ? -m : 0, compte_lib: lib, aux_num: null, aux_lib: null, ...plus } });
const AVANT = () => [FA('512100', 'Banque', 5000), FA('101000', 'Capital', -5000), FA('627500', 'Frais'), FA('401000', 'Fournisseurs')];
const f = (o = {}) => formeFec({ an: AN, journal: JOURNAL(), cfg: CFG, communs: COMMUNS, fecAvant: AVANT(), siren: SIREN, ...o });
/** journal modifié */ const avec = (fn, o = {}) => { const j = JOURNAL(); fn(j.ecritures, j); return f({ journal: j, ...o }); };

test('journal complet : 0 erreur, « forme-brouillard », jamais transmissible, ordre de validation non vérifiable', () => {
  assert.deepEqual(f(), { statut: 'forme-brouillard', transmissible: false, ordre_validation: 'non-verifiable', ecritures: 3, lignes: 6, erreurs: {}, alertes: {}, dits: { 'date-piece-enregistrement': 2 } });
});

test('brouillard : ValidDate vide et rien recopié ; sans l\'option, le fichier de l\'export ne change pas', () => {
  const e = [E('ZZ', 1, `${AN}-02-03`, [L('627500', 300), L('512100', -300)])];
  const lu = (o) => { const [t, ...l] = genererFEC(e, { an: AN, ...o }).texte.trimEnd().split(/\r?\n/).map((x) => x.split('\t')); return Object.fromEntries(t.map((k, i) => [k, l[0][i]])); };
  const b = lu({ brouillard: true }), n = lu({});
  assert.deepEqual(Object.keys(b), COLONNES_FEC); assert.equal(COLONNES_FEC.length, 18);
  assert.deepEqual([b.ValidDate, b.JournalLib, b.PieceDate], ['', '', '']); assert.deepEqual([n.ValidDate, n.JournalLib, n.PieceDate], [`${AN}0203`, 'ZZ', `${AN}0203`]);
  const plein = e.map((x) => ({ ...x, journalLib: 'Z', pieceDate: x.date, lignes: x.lignes.map((y) => ({ ...y, compteLib: 'c' })) })), t = genererFEC(plein, { an: AN, brouillard: true }).texte;
  const ok = (o) => controleConformiteFEC(t, { an: AN, siren: SIREN, cloture: '12-31', ...o }).controles.find((c) => c.id === 'obligatoires').ok;
  assert.equal(ok({ brouillard: true }), true); assert.equal(ok({}), false);
});

test('libellé de compte : FEC d\'avant, même numéro exact ; absent, ambigu ou autre numéro chez le cabinet = compté, jamais inventé', () => {
  assert.deepEqual(f({ fecAvant: AVANT().filter((x) => x.compte_fec !== '627500').concat(FA('627', 'Frais')) }).erreurs, { 'compte-sans-libelle': 1 });
  assert.deepEqual(f({ fecAvant: [...AVANT(), FA('627500', 'Autre')] }).erreurs, { 'libelle-ambigu': 1 });
  for (const c of ['613200', '455001', '512200']) assert.deepEqual(avec((e) => { e[1].lignes[0].compte = c; }, { fecAvant: [...AVANT(), FA(c, 'Autre chose')] }).erreurs, { 'libelle-a-verifier': 1 }, c);
  const r = f({ fecAvant: [] }); assert.equal(r.erreurs['compte-sans-libelle'], 6); assert.equal(r.statut, 'forme-en-erreur'); assert.equal(r.erreurs['fec-obligatoires'], undefined);
});

test('libellé de journal : config, puis journaux communs ; inconnu = erreur, jamais le code recopié', () => {
  assert.deepEqual(avec((e) => { for (const x of e) if (x.journal === 'BQ1') x.journal = 'ZZ'; }).erreurs, { 'journal-sans-libelle': 4 });
  assert.equal(avec((e) => { e.push(E('BR', 1, `${AN}-04-04`, [L('627500', 5), L('512100', -5)])); }).statut, 'forme-brouillard');
  const c = JSON.parse(readFileSync('config/journal-entites.json', 'utf8')).journaux_communs; assert.deepEqual(Object.keys(c), ['OD', 'AC', 'VE', 'BR']); assert.ok(Object.values(c).every((x) => String(x).length > 3));
});

test('tiers : nom des auxiliaires, puis du FEC d\'avant ; deux noms ou aucun = erreur ; 401 sans tiers = alerte', () => {
  const sans = (fecAvant) => avec((_e, j) => { j.auxiliaires = { 401000: { FTRUC: {} } }; }, { fecAvant }).erreurs;
  const t = (nom) => FA('401000', 'Fournisseurs', 0, { aux_num: 'FTRUC', aux_lib: nom });
  assert.deepEqual(sans(AVANT()), { 'tiers-sans-nom': 1 }); assert.deepEqual(sans([...AVANT(), t('TRUC')]), {}); assert.deepEqual(sans([...AVANT(), t('TRUC'), t('MACHIN')]), { 'tiers-ambigu': 1 }); // lot FCI-71c : deux noms en N-1 = ambigu
  const r = avec((e) => { e[2].lignes[0].aux = null; }); assert.deepEqual(r.erreurs, {}); assert.deepEqual(r.alertes, { 'compte-de-tiers-sans-tiers': 1 });
});

test('date de pièce : opération diverse, achat ou vente = erreur, jamais la date d\'écriture', () => {
  for (const origine of ['od', 'piece', undefined]) assert.deepEqual(avec((e) => { e.push(E('OD', 1, `${AN}-12-31`, [L('627500', 5), L('512100', -5)], { origine })); }).erreurs, { 'date-piece-non-rangee': 2 });
});

test('numéros : doublon fondu par l\'écrivain, trou, date qui recule, illisible ; départ différent de 1 = alerte', () => {
  const k = (fn) => Object.keys(avec(fn).erreurs);
  assert.ok(k((e) => { e[2] = { ...e[2], num: e[1].num, date: e[1].date }; }).includes('numero-en-double'));
  assert.deepEqual(k((e) => { e[2].num = 'BQ1-0004'; }), ['numero-rupture']); assert.deepEqual(k((e) => { e[2].date = `${AN}-01-15`; }), ['date-qui-recule']);
  assert.deepEqual(k((e) => { e[2].num = 'BQ1-X'; }), ['numero-illisible']);
  const r = avec((e) => { e[1].num = 'BQ1-0005'; e[2].num = 'BQ1-0006'; }); assert.deepEqual(r.erreurs, {}); assert.deepEqual(r.alertes, { 'suite-pas-a-1': 1 });
});

test('à-nouveaux : en tête, sinon erreur ; absents = erreur si le FEC d\'avant a des soldes de bilan, sans objet sinon', () => {
  assert.deepEqual(avec((e) => { e.push(e.shift()); }).erreurs, { 'a-nouveaux-pas-en-tete': 1 });
  assert.deepEqual(avec((e) => { e.shift(); }).erreurs, { 'a-nouveaux-absents': 1 });
  const inconnu = avec((e) => { e.shift(); }, { fecAvant: [] }); assert.equal(inconnu.erreurs['a-nouveaux-non-verifiables'], 1); assert.deepEqual(inconnu.dits, {}); // FEC d'avant jamais rangé : on ne sait pas
  assert.deepEqual(avec((e) => { e[0].date = `${AN}-01-02`; }).erreurs, { 'a-nouveaux-mauvaise-date': 1 });
  const zero = AVANT().map((x) => ({ ...x, champs: { ...x.champs, debit: 0, credit: 0 } })), r = avec((e) => { e.shift(); }, { fecAvant: zero });
  assert.deepEqual(r.erreurs, {}); assert.deepEqual(r.dits, { 'a-nouveaux-sans-objet': 1 }); assert.equal(nomsDuFecAvant([FA('706000', 'x', 10)]).soldes, false);
});

test('écritures fausses : dites, et les lignes retirées par l\'écrivain sont comptées', () => {
  const er = (fn) => avec(fn).erreurs;
  let r = er((e) => { e[1].lignes[0].debit = 301; }); assert.equal(r['ecriture-refusee'], 1); assert.equal(r['lignes-manquantes'], 2); assert.equal(r['journal-desequilibre'], 1);
  r = er((e) => { e[1].lignes[0].compte = 'X1'; }); assert.equal(r['compte-illisible'], 1); assert.ok(r['lignes-manquantes'] > 0);
  assert.equal(er((e) => { e[2].date = `${AN + 1}-01-02`; })['ecriture-refusee'], 1); assert.equal(er((e) => { e[1].lignes[0].debit = 300.5; })['montant-non-entier'], 1); // inventé
  assert.equal(er((e) => { Object.assign(e[1].lignes[0], { debit: 400, credit: 100 }); })['debit-et-credit'], 1); assert.equal(er((e) => { e[1].lignes = []; })['ecriture-sans-lignes'], 1);
  assert.equal(er((e) => { e[1].piece = ''; })['reference-de-piece-absente'], 2); assert.equal(er((e) => { e[1].lib = ' '; })['libelle-ecriture-absent'], 2);
  const a = avec((e) => { e[1].lignes[0] = L('627500', 0, { credit: -300 }); }); assert.equal(a.alertes['montant-negatif'], 1); assert.equal(avec((e) => { e[1].lignes.push(L('627500', 0)); }).alertes['ligne-a-zero'], 1);
});

test('libellé avec tabulation ou retour : espace ; caractère illisible : erreur ; SIREN absent : erreur de nom', () => {
  assert.deepEqual(avec((e) => { e[1].lib = 'a\tb\nc'; }).erreurs, {}); assert.deepEqual(avec((e) => { e[1].lib = 'a\uFFFDb'; }).erreurs, { 'fec-encodage': 1 });
  const r = f({ siren: null }).erreurs; assert.equal(Object.keys(r).length, 1); assert.match(Object.keys(r)[0], /^fec-/);
});

test('lettrage (lot FCI-71d) : aucun code écrit dans le brouillard, retrait et groupe non soldé en alertes ; à prouver et reprises comptées à part', () => {
  const solde = avec((e) => { e[1].lignes.push(L('401000', 9, { lettrage: 'A' }), L('401000', -9, { lettrage: 'A' })); });
  assert.deepEqual(solde.erreurs, {}); assert.deepEqual([solde.alertes['lettrage-retire-sans-date'], solde.alertes['lettrage-non-solde']], [2, undefined]);
  assert.deepEqual(avec((e) => { e[2].lignes[0].lettrage = 'A'; }).alertes, { 'lettrage-retire-sans-date': 1, 'lettrage-non-solde': 1 });
  const deux = avec((e, j) => { j.auxiliaires[401000].FAUTRE = { lib: 'AUTRE' }; e[1].lignes.push(L('401000', 9, { lettrage: 'A', aux: 'FTRUC' }), L('401000', -9, { lettrage: 'A', aux: 'FAUTRE' })); }); assert.equal(deux.alertes['lettrage-non-solde'], 2); // même lettre, deux tiers : clé compte|tiers|code
  const r = avec((e) => { e[1].lignes[0].statut = 'a-prouver'; e[2].lignes.forEach((y) => { y.statut = 'repris-cabinet'; }); });
  assert.equal(r.statut, 'forme-brouillard'); assert.equal(r.dits['lignes-a-prouver'], 3); assert.equal(r.dits['reprises-cabinet'], 1);
});

// ---- rangement
const H = (c) => c.repeat(64);
let tour = 0;
async function jeu(faits, mot, an, valeur) { const cle = cleJeu(mot, an, valeur); await faits.ajouter([[cle, valeur], [cleFin(mot, an, new Date(Date.UTC(2026, 0, 2, 0, 0, tour++))), { jeu: cle, version_code: 'x' }]]); }
async function base(o = {}) {
  const depot = depotMemoire([]), faits = creerFaits(stockageMemoire()); depot.faits = faits;
  if (o.avant !== null) {
    const doc = cleDoc(H('d'), 'fec-1'), l = o.avant || AVANT();
    await faits.ajouter([[doc, { nom: 'fec.txt', sources: ['x'], modifie: null, pages: null, origine: 'tableur', version_code: 'fec-1', texte_sha: H('d') }], ...l.map((v, i) => [cleFait({ type: 'fec', sha: H('d'), position: i, version: 'fec-1' }), { ...v, champs: Object.fromEntries(Object.entries(v.champs).filter(([, x]) => x !== null)), texte_sha: H('d') }])]);
    await jeu(faits, 'fec-fci', AN - 1, { doc, lignes: l.length });
  }
  if (o.journal !== null) await jeu(faits, 'journal-fci', AN, o.journal || JOURNAL());
  return { depot, faits };
}
const lancer = (b, d = {}, an = AN, e = 'FCI') => rangerFormeFec(an, e, { depot: b.depot, faits: b.faits, porte: async () => {}, maintenant: () => MAJ, siren: SIREN, ...d });
const lu = (b) => b.depot.etatLire(CLE_FORME('FCI', AN));

test('rangement : codes et nombres seulement, aucun compte, tiers, libellé ni montant ; deuxième passage déjà rangé', async () => {
  const b = await base(), r = await lancer(b), v = await lu(b); assert.equal(CLE_FORME('FCI', AN), `base-fec-forme:fci:${AN}`);
  assert.equal(r.ok, true); assert.equal(r.deja, false); assert.equal(r.lignes, 6); assert.equal(r.transmissible, false); assert.deepEqual(v.forme, (({ ok: _o, deja: _d, ...x }) => x)(r));
  const mauvais = await base({ journal: (() => { const j = JOURNAL(); j.ecritures[1].lignes[0].debit = 987654; j.ecritures[1].lignes[0].compte = 'X627500'; return j; })() }), m = await lancer(mauvais);
  for (const x of [r, v, m, await lu(mauvais)]) { const { sources: _s, calcul: _c, ...reste } = x; assert.doesNotMatch(JSON.stringify(reste), /ZORGLUB|TRUC|987654|627500|512100|BQ1/); }
  let n = 0; const e = b.depot.etatEcrire.bind(b.depot); b.depot.etatEcrire = async (k, x) => { n++; return e(k, x); };
  assert.equal((await lancer(b)).deja, true); assert.equal(n, 0);
});

test('journal refait : ancien résultat remplacé ; résultat abîmé en base : réécrit', async () => {
  const b = await base(); await lancer(b); const v = structuredClone(await lu(b)); v.forme.erreurs = { x: 1 }; await b.depot.etatEcrire(CLE_FORME('FCI', AN), v);
  assert.equal((await lancer(b)).deja, false); assert.deepEqual((await lu(b)).forme.erreurs, { 'libelle-a-verifier': 1 }); // 401000 : autre numéro chez le cabinet (config réelle de la société)
  assert.match((await lu(b)).sources.journal, /^jeu:journal-fci:/); assert.match((await lu(b)).sources.fec_avant, /^jeu:fec-fci:/); await lancer(b, { siren: '111111111' }); assert.equal((await lancer(b)).deja, false); // réglage changé = recalculé
  const c = await base({ journal: null }); await c.depot.etatEcrire(CLE_FORME('FCI', AN), v); await jeu(c.faits, 'journal-fci', AN, { ...JOURNAL(), ecritures: JOURNAL().ecritures.slice(0, 2) });
  assert.equal((await lancer(c)).lignes, 4); assert.equal((await lu(c)).forme.lignes, 4);
});

test('pannes : journal absent, illisible, FEC d\'avant absent ou vide, lecture et écriture ratées', async () => {
  let b = await base({ journal: null }); assert.deepEqual(await lancer(b), { ok: true, code: 'journal-absent' }); assert.ok(!(await lu(b)));
  b = await base({ journal: { ecritures: [] } }); assert.equal((await lancer(b)).code, 'journal-illisible'); assert.equal((await lu(b)).erreur, 'journal-illisible'); assert.equal((await lancer(b)).code, 'journal-illisible');
  for (const casse of [[null], [{ num: 'x' }], [{ lignes: [null, null] }]]) assert.equal((await lancer(await base({ journal: { ecritures: casse } }))).code, 'journal-illisible');
  b = await base({ journal: null }); await b.depot.etatEcrire(CLE_FORME('FCI', AN), { ancien: 1 }); assert.equal((await lancer(b)).code, 'journal-illisible'); assert.equal((await lu(b)).ancien, undefined); // journal disparu : l'ancien résultat ne reste pas
  b = await base(); await lancer(b); const vrai = b.faits.jeuActif.bind(b.faits);
  const perdu = (mot) => ({ ...b.faits, jeuActif: async (m, a) => { if (m === mot) throw new Error(`fin x : jeu ${m} introuvable`); return vrai(m, a); } });
  assert.equal((await lancer(b, { faits: { ...b.faits, jeuActif: async () => { throw new Error('délai dépassé'); } } })).code, 'lecture-ratee'); assert.ok((await lu(b)).forme); // ancien gardé
  assert.equal((await lancer(b, { faits: perdu('fec-fci') })).code, 'fec-avant-illisible'); assert.equal((await lu(b)).forme, undefined);
  const neuve = await base({ journal: null }); assert.equal((await lancer(neuve, { faits: { ...neuve.faits, jeuActif: async (m) => { if (/^journal/.test(m)) throw new Error('fin x : jeu y introuvable'); return null; } } })).code, 'journal-illisible'); // premier passage, jeu déclaré mais perdu
  await lancer(b); assert.equal((await lancer(b, { faits: perdu('journal-fci') })).code, 'journal-illisible'); assert.equal((await lu(b)).forme, undefined);
  b = await base({ avant: [] }); assert.equal((await lancer(b)).code, 'fec-avant-illisible');
  b = await base({ avant: null }); assert.equal((await lancer(b)).erreurs['compte-sans-libelle'], 5);
  b = await base(); assert.equal((await lancer(b, { porte: async () => { throw new Error('non'); } })).code, 'ecriture-refusee');
  b.depot.etatEcrire = async () => { throw new Error('x'); }; assert.equal((await lancer(b)).code, 'ecriture-ratee');
  b = await base(); b.depot.etatEcrire = async () => {}; assert.equal((await lancer(b)).code, 'ecriture-ratee');
});

test('société inconnue, année illisible : refusées ; autre année : paramètre (location meublée : tests/compta-lmnp-fec-controle.test.js)', async () => {
  const b = await base(); for (const e of ['', 'XX', 'FCI;', 'LMNP;']) assert.equal((await lancer(b, {}, AN, e)).code, 'societe-inconnue', e);
  assert.equal((await lancer(b, {}, NaN)).code, 'annee-illisible'); assert.equal((await lancer(b, {}, AN - 3)).code, 'journal-absent');
});

test('robot : une ligne par société, erreurs de forme non bloquantes, panne = 1, aucun texte libre ; accès réservé', async () => {
  const dit = async (rep) => { const log = []; const c = await robotForme(AN, 'FCI', async (q) => { assert.equal(q, `op=formefec&an=${AN}&entite=FCI`); if (rep instanceof Error) throw rep; return rep; }, (m) => log.push(m)); return [c, log.join('\n')]; };
  const bon = { ok: true, deja: true, ...f({ fecAvant: [...AVANT(), FA('627500', 'Autre')] }) };
  let [c, t] = await dit(bon); assert.equal(c, 0); assert.match(t, /forme seulement, ne prouve aucun montant.*forme-en-erreur, 3 écritures, 6 lignes ; erreurs : libelle-ambigu 1 ; alertes : aucune.*non transmissible.*déjà rangé/);
  [c, t] = await dit({ ...bon, erreurs: { 'M. ZORGLUB': 1, ok: 'ZORGLUB' } }); assert.doesNotMatch(t, /ZORGLUB/);
  assert.deepEqual(await dit({ ok: true, code: 'journal-absent' }), [0, `forme du FEC FCI ${AN} : aucun journal rangé, sautée`]);
  for (const x of [null, {}, { ok: true }, { ok: true, statut: 'forme-brouillard' }, { ...bon, statut: 'forme-brouillard' }, { ...bon, erreurs: {} }, { ...bon, lignes: null }, { ...bon, ecritures: null }, { ...bon, dits: undefined }, { ...bon, alertes: null }, { ...bon, statut: 'ZORGLUB' }, new Error('x'), { ok: false, code: 'M. ZORGLUB' }, { ok: false, code: 'journal-illisible' }]) { [c, t] = await dit(x); assert.equal(c, 1); assert.match(t, /^::error::/); assert.doesNotMatch(t, /ZORGLUB/); }
  const ref = (w) => `x/y/.github/workflows/${w}@refs/heads/main`; assert.equal(opAutorisee('formefec', ref('compta-journal.yml')), true); assert.equal(opAutorisee('formefec', ref('compta-classement.yml')), true); assert.equal(opAutorisee('formefec', ref('compta-intermediaires.yml')), false); // lot lmnp-fec-controle-2
  assert.match(readFileSync('compta/preuves/charger.mjs', 'utf8'), /const relancable = [^\n]*\|formefec\|/); // rejouable après une coupure
  const route = readFileSync('api/compta.js', 'utf8'); assert.match(route, /\n    if \(op === 'formefec' && req\.method === 'POST'\) return send\(res, 200, await \(await import\('\.\/_compta_fec_forme\.js'\)\)\.rangerFormeFec\(Number\(u\.get\('an'\)\), String\(u\.get\('entite'\) \|\| ''\)\)\)/); assert.match(route, /'liasseentite', 'formefec',/);
  const s = readFileSync('compta/preuves/pieces-entite.mjs', 'utf8'), i = s.indexOf('c = Math.max(c, await formeFec('); assert.ok(i > s.indexOf('op=journalentite&') && i < s.indexOf('op=liasseentite&'));
});

// Lot FCI-71i : l'extourne des sociétés (natures_pieces de config/journal-entites.json, lue par journalDe) est dite « pièce interne »
test('71i-7 : config réelle FCI et CHELSY : extourne au journal OD = date-piece-interne, jamais date-piece-non-rangee', async () => {
  const { journalDe } = await import('../compta/faits/journal.js');
  for (const ent of ['FCI', 'CHELSY']) {
    const cfg = { ...CFG, natures_pieces: journalDe(ent).natures_pieces };
    const j = JOURNAL();
    j.ecritures.splice(1, 0, E('OD', 1, `${AN}-01-01`, [L('768000', 500), L('518800', -500)], { origine: 'od', source: 'extourne-518800' })); // inventé
    const r = formeFec({ an: AN, journal: j, cfg, communs: COMMUNS, fecAvant: AVANT(), siren: SIREN });
    assert.equal(r.dits['date-piece-interne'], 2, ent);
    assert.ok(!r.erreurs['date-piece-non-rangee'], ent);
  }
});

// Lot FCI-71j (docs/lancements/LOT-FCI-71j.json) : écriture sans date lue qui dit ce qui manque ; pièces à relier, jamais « manquantes »
const avecOd = (plus) => { const j = JOURNAL(); j.ecritures.splice(1, 0, E('OD', 1, `${AN}-01-05`, [L('768000', 500), L('518800', -500)], { origine: 'od', source: 'zorglub-1', ...plus })); return j; }; // inventé
test('71j-1 : pieceManque lisible = erreur date-piece-<cas> et pièce à relier { journal, num, cas, papier } seulement ; aucun fec-obligatoires en plus', () => {
  for (const cas of ['releve-non-relie', 'lecture-ia']) {
    const r = f({ journal: avecOd({ pieceManque: { cas, papier: '  papier ZORGLUB  ' } }) });
    assert.equal(r.erreurs[`date-piece-${cas}`], 2, cas);
    assert.ok(!r.erreurs['date-piece-non-rangee'] && !r.erreurs['fec-obligatoires'], JSON.stringify(r.erreurs));
    assert.deepEqual(r.pieces_a_relier, [{ journal: 'OD', num: 'OD-0001', cas, papier: 'papier ZORGLUB' }]);
    assert.ok(!('manques' in r));
  }
});

test('71j-2 : pieceManque mal formé ou papier en espaces = date-piece-non-rangee + alerte ; date lue + pieceManque : la date gagne, alerte ; banque : ignoré', () => {
  for (const m of [{ cas: 'absent', papier: 'x' }, { cas: 'lecture-ia', papier: '   ' }, 'texte', [1]]) {
    const r = f({ journal: avecOd({ pieceManque: m }) });
    assert.equal(r.erreurs['date-piece-non-rangee'], 2, JSON.stringify(m)); assert.equal(r.alertes['piece-manque-illisible'], 2);
    assert.ok(!r.pieces_a_relier);
  }
  const d = f({ journal: avecOd({ pieceManque: { cas: 'lecture-ia', papier: 'x' }, pieceDate: `${AN}-01-04` }) });
  assert.equal(d.alertes['piece-manque-et-date'], 2); assert.ok(!d.erreurs['date-piece-lecture-ia'] && !d.pieces_a_relier);
  const j = JOURNAL(); j.ecritures[1].pieceManque = { cas: 'lecture-ia', papier: 'x' };
  const b = f({ journal: j });
  assert.ok(!b.pieces_a_relier && !b.alertes['piece-manque-et-date'] && !b.erreurs['date-piece-lecture-ia']);
});

test('71j-3 : sans pieceManque, la forme n\'a pas de pieces_a_relier (location meublée : même contenu) ; config réelle FCI : inv- au journal OD = interne, pas ailleurs', async () => {
  const sans = f({ journal: avecOd({}) });
  assert.ok(!('pieces_a_relier' in sans)); assert.equal(sans.erreurs['date-piece-non-rangee'], 2);
  const { journalDe } = await import('../compta/faits/journal.js');
  const cfg = { ...CFG, natures_pieces: journalDe('FCI').natures_pieces };
  assert.equal(f({ cfg, journal: avecOd({ source: 'inv-OD-1-x' }) }).dits['date-piece-interne'], 2);
  const autre = f({ cfg, journal: (() => { const j = JOURNAL(); j.ecritures.splice(1, 0, E('AC', 1, `${AN}-01-05`, [L('768000', 500), L('518800', -500)], { origine: 'od', source: 'inv-AC-1' })); return j; })() }); // inventé
  assert.equal(autre.erreurs['date-piece-non-rangee'], 2);
  assert.equal(f({ cfg, journal: avecOd({ source: 'titres-1' }) }).erreurs['date-piece-non-rangee'], 2);
  assert.equal(f({ cfg: { ...CFG, natures_pieces: journalDe('CHELSY').natures_pieces }, journal: avecOd({ source: 'inv-OD-1-x' }) }).erreurs['date-piece-non-rangee'], 2, 'Chelsy : inv- hors liste');
});
