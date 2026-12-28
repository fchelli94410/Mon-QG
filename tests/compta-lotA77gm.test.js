// Lot A77gm (étape 77, 24/12/2026) : grand livre de la location meublée, compta/faits/grand-livre.js et op=grand-livre-lmnp.
// Un essai au moins par cas et par panne de docs/lancements/LOT-A77gm.json. Montants en centimes, tous inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { construireJournal } from '../compta/faits/journal.js';
import { csvGrandLivre, grandLivre, intituleDe } from '../compta/faits/grand-livre.js';
import { opGrandLivre } from '../api/_compta_grand_livre.js';
import { CLES, CLE_DECISIONS, sourcesComparees } from '../api/_compta_journal_lmnp.js';
import { verdictsDuJeu } from '../compta/faits/classement-verdicts.js';
import { VERSION_VERDICTS } from '../compta/preuves/verdicts.js';
import { BIENS_LMNP } from '../compta/preuves/config-lmnp.js';
import { depotMemoire } from '../api/_pieces.js';
import { guard, setLectureCookie } from '../api/_lib.js';

const lireJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
const AN = 2031, MAJ = '2032-01-05T10:00:00.000Z', copie = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x));
const CFG = { comptes: { ZED: '512010' }, journaux: { ZED: { code: 'BQ1', lib: 'Banque' } }, contreparties: { loyer: '706100' }, attente: '471000', virement_interne: '580000', ouverture: { code: 'AN', lib: 'À-nouveaux' } };
const j2 = (/** @type {string} */ compte, /** @type {number} */ debit, credit = 0, o = {}) => ({ compte, debit, credit, statut: 'prouve', ...o });
const od = (/** @type {string} */ source, /** @type {string} */ date, /** @type {any[]} */ lignes, o = {}) => ({ journal: 'OD', date, source, lib: source, lignes, ...o });

/** journal rangé par le vrai moteur : ouverture, deux lignes de banque, partage d'une échéance, passage du 471, clôture */
function range(plus = /** @type {any[]} */ ([])) {
  const { controles, ...j } = construireJournal({ an: AN, cfg: CFG,
    ouvertures: [{ compte: '164120', credit: 70000 }, { compte: '108000', debit: 70000 }],
    lignes: [{ id: 'r|1', compte: 'ZED', date: `${AN}-03-02`, montant: 40000, regle: 'loyer', statut: 'reliee', libelle: 'LOYER' }, { id: 'r|2', compte: 'ZED', date: `${AN}-03-02`, montant: -15000, libelle: '=SOMME(A1) ; "carte"\nsuite', raison: 'aucune pièce reliée' }],
    od: [od('passage', `${AN}-01-01`, [j2('512010', 9000), j2('108000', 0, 9000)], { journal: 'AA' }),
      od('partage', `${AN}-03-02`, [j2('164120', 6000, 0, { aux: 'P1', auxLib: 'Prêt un' }), j2('164120', 4000, 0, { aux: 'P2', auxLib: 'Prêt deux' }), j2('471000', 0, 10000)]),
      od('solde', `${AN}-12-31`, [j2('471000', 0, 5000), j2('999000', 5000)])], ...(plus.length ? { pieces: plus } : {}) });
  assert.deepEqual(controles.refusees, []);
  return { an: AN, maj: MAJ, calcul: 'c1', raisons: [{ code: 'plateformes-incompletes', nombre: 2 }], journal: { ...j, statut: 'brouillon', raisons: [{ code: 'validation-dans-un-autre-lot' }], listes: { refusees: [] } } };
}
const compte = (/** @type {any} */ g, /** @type {string} */ c) => g.comptes.find((/** @type {any} */ x) => x.compte === c);

test('chaque ligne de chaque écriture est au grand livre, une fois, au compte de la ligne', () => {
  const v = range(), g = grandLivre(v, AN);
  assert.equal(g.code, null);
  const attendu = v.journal.ecritures.flatMap((/** @type {any} */ e) => e.lignes.map((/** @type {any} */ l) => [l.compte, e.num, l.debit, l.credit].join())), vus = g.comptes.flatMap((/** @type {any} */ c) => c.lignes.map((/** @type {any} */ l) => [c.compte, l.num, l.debit, l.credit].join()));
  assert.deepEqual(vus.sort(), attendu.sort());
  assert.deepEqual([g.lignes, g.ecritures], [13, 6]);
  assert.deepEqual(g.comptes.map((/** @type {any} */ c) => c.compte), ['108000', '164120', '471000', '512010', '706100', '999000']);
});

test('dans un compte : à-nouveaux, puis date, puis numéro d\'écriture ; l\'ordre reçu ne change rien', () => {
  const v = range([{ journal: 'AC', date: `${AN}-03-01`, source: 'achat', piece: 'F1', lignes: [j2('108000', 0, 100), j2('706100', 100)] }, { journal: 'ZZ', date: `${AN}-02-01`, source: 'z', piece: 'F2', lignes: [j2('108000', 200), j2('706100', 0, 200)] }]), g = grandLivre(v, AN);
  assert.deepEqual(compte(g, '108000').lignes.map((/** @type {any} */ l) => l.num), ['AN-000001', 'AA-000001', 'ZZ-000001', 'AC-000001'], 'à-nouveaux avant l\'ouverture du compte suivi, dates ensuite');
  assert.deepEqual(compte(g, '471000').lignes.map((/** @type {any} */ l) => l.num), ['BQ1-000002', 'OD-000001', 'OD-000002'], 'même jour : par numéro');
  const w = copie(v); w.journal.ecritures.reverse();
  assert.deepEqual(grandLivre(w, AN), g);
});

test('solde après chaque ligne ; le dernier est celui de la balance ; un compte soldé reste montré', () => {
  const v = range(), g = grandLivre(v, AN);
  assert.deepEqual(compte(g, '512010').lignes.map((/** @type {any} */ l) => l.solde), [9000, 49000, 34000]);
  for (const c of g.comptes) assert.deepEqual([c.solde, c.lignes.at(-1).solde], [v.journal.balance[c.compte].solde, c.solde], c.compte);
  const a = compte(g, '471000');
  assert.deepEqual([a.solde, a.lignes.length], [0, 3]);
  assert.equal(g.total.debit, g.total.credit);
});

test('deux jambes d\'une écriture sur le même compte : deux lignes, chacune avec son tiers', () => {
  const l = compte(grandLivre(range(), AN), '164120').lignes.filter((/** @type {any} */ x) => x.num === 'OD-000001');
  assert.deepEqual(l.map((/** @type {any} */ x) => [x.debit, x.tiers, x.solde]), [[6000, 'Prêt un', -64000], [4000, 'Prêt deux', -60000]]);
});

test('ligne à prouver : sa raison est gardée, et comptée ; jamais « prouvé »', () => {
  const g = grandLivre(range(), AN), l = compte(g, '471000').lignes[0];
  assert.deepEqual([l.statut, l.raison, compte(g, '471000').a_prouver, g.a_prouver], ['à prouver', 'aucune pièce reliée', 1, 1]);
  assert.deepEqual([compte(g, '706100').lignes[0].statut, compte(g, '706100').lignes[0].raison], ['prouvé', null]);
  const v = range(); for (const e of v.journal.ecritures) for (const x of e.lignes) if (x.raison) x.raison = null;
  assert.equal(compte(grandLivre(v, AN), '471000').lignes[0].raison, 'à prouver', 'raison vide : dite quand même');
});

test('brouillon, date du calcul et toutes les réserves ; « complet » faux tant qu\'il en reste une ; écritures refusées comptées', () => {
  const v = range(); v.journal.listes.refusees = /** @type {any} */ ([{ source: 'x', raison: 'date hors exercice' }]);
  const g = grandLivre(v, AN);
  assert.deepEqual([g.statut, g.maj, g.complet, g.ecritures_refusees], ['brouillon', MAJ, false, 1]);
  assert.deepEqual(g.reserves.map((/** @type {any} */ r) => r.code), ['validation-dans-un-autre-lot', 'plateformes-incompletes']);
  const seules = range(); seules.journal.raisons = [];
  assert.equal(grandLivre(seules, AN).complet, false, 'réserve ajoutée en rangeant');
  seules.raisons = [];
  assert.equal(grandLivre(seules, AN).complet, true);
});

test('un centime d\'écart avec la balance, un compte en trop ou en moins : rien n\'est rendu', () => {
  for (const abime of /** @type {((b: any) => void)[]} */ ([(b) => { b['706100'].credit += 1; }, (b) => { b['706100'].debit += 1; }, (b) => { b['706100'].solde += 1; }, (b) => { b['471000'].a_prouver = 0; }, (b) => { delete b['999000']; }, (b) => { b['601000'] = { debit: 0, credit: 0, solde: 0, a_prouver: 0 }; }, (b) => { delete b['999000']; b['601000'] = { debit: 0, credit: 0, solde: 0, a_prouver: 0 }; }])) {
    const v = range(); abime(v.journal.balance);
    assert.deepEqual(grandLivre(v, AN), { code: 'grand-livre-different' }, String(abime));
  }
});

test('journal illisible : aucun montant rendu', () => {
  for (const abime of /** @type {((v: any) => void)[]} */ ([(v) => { v.journal.ecritures = []; }, (v) => { delete v.journal.ecritures; }, (v) => { delete v.journal.balance; }, (v) => { delete v.journal; }, (v) => { v.an = AN + 1; }, (v) => { v.journal.an = AN + 1; }, (v) => { delete v.maj; }, (v) => { delete v.journal.statut; },
    (v) => { delete v.raisons; }, (v) => { v.raisons = {}; }, (v) => { delete v.journal.raisons; }, (v) => { v.raisons = [null]; }, (v) => { delete v.journal.listes; }, (v) => { v.journal.ecritures[1].lignes[0].debit += 0.5; }, (v) => { v.journal.ecritures[1].lignes[0].debit = '9000'; }, (v) => { v.journal.ecritures[1].lignes[0].debit += 1; },
    (v) => { v.journal.ecritures[1].date = `${AN + 1}-01-01`; }, (v) => { v.journal.ecritures[1].date = [v.journal.ecritures[1].date]; }, (v) => { v.journal.ecritures[1].num = v.journal.ecritures[0].num; }, (v) => { v.journal.ecritures[1].origine = 'autre'; }, (v) => { v.journal.ecritures[1].lignes[0].compte = 'x'; }, (v) => { delete v.journal.ecritures[1].lignes[0].statut; }, (v) => { v.journal.ecritures[1].lignes = []; }, (v) => { v.journal.ecritures.push(null); }])) {
    const v = range(); abime(v);
    assert.deepEqual(grandLivre(v, AN), { code: 'journal-illisible' }, String(abime));
  }
  assert.deepEqual([grandLivre(null, AN), grandLivre({ erreur: 'banque-absente' }, AN)], [{ code: 'pas-calcule' }, { code: 'journal-en-erreur' }]);
});

test('référence rendue telle que le journal la donne ; nulle part il n\'est dit qu\'une pièce existe ou manque', () => {
  const achat = (/** @type {string} */ source, o = {}) => ({ journal: 'OD', date: `${AN}-04-01`, source, lignes: [j2('615200', 300), j2('108000', 0, 300)], ...o });
  const g = grandLivre(range([achat('f', { piece: 'F1' }), achat('regul-418100-recevoir-1', { piece: 'recevoir-1' }), achat('zz')]), AN);
  assert.deepEqual(compte(g, '615200').lignes.map((/** @type {any} */ x) => x.reference), ['F1', 'recevoir-1', 'zz'], 'numéro de facture ou code interne : recopié');
  assert.deepEqual(new Set(g.comptes.flatMap((/** @type {any} */ c) => c.lignes.map((/** @type {any} */ l) => l.origine))), new Set(['à-nouveau', 'ligne de relevé', 'écriture de l’appli']));
  assert.deepEqual(g.limites, ['La référence est celle du journal : elle ne prouve pas qu’une pièce existe.', 'Changés après la date du calcul, ceux-ci ne sont pas vus : à-nouveaux, journal de banque, tableaux de prêt, plateformes, gérants, conciergerie, autre profil, pièces, réglages de TVA et de taxe de séjour.']);
  const textes = JSON.stringify({ ...g, limites: [], comptes: g.comptes.map((/** @type {any} */ c) => ({ ...c, intitule: null, lignes: c.lignes.map((/** @type {any} */ l) => ({ ...l, raison: null })) })) });
  assert.doesNotMatch(textes, /pi[eè]ce|facture/i);
  const v = range(); delete v.journal.ecritures[0].piece;
  assert.equal(compte(grandLivre(v, AN), '164120').lignes[0].reference, null, 'référence absente : case vide');
});

test('intitulé propre, sinon celui du plan comptable au début le plus long, sinon vide et listé ; jamais inventé', () => {
  assert.deepEqual(['471000', '512010', '164120', '467040', '108000', '999000'].map((c) => intituleDe(c)), ['Comptes d\'attente', lireJson('config/journal-entites.json').lmnp.journaux.BRED.lib, 'Emprunts auprès des établissements de crédit', 'Divers comptes débiteurs et produits à recevoir', 'COMPTE DE L\'EXPLOITANT', null]);
  const im = Object.values(lireJson('config/plan-comptable-lmnp.json').immobilisations).flatMap((/** @type {any} */ x) => Object.values(x)).filter((/** @type {any} */ x) => x && x.amort);
  assert.ok(im.length);
  for (const x of /** @type {any[]} */ (im)) assert.ok(intituleDe(x.amort), 'compte d\'amortissement');
  assert.equal(intituleDe('706100', new Map([['706100', null]]), { 70: 'court', 706: 'long' }), 'long', 'deux intitulés différents : aucun des deux');
  assert.deepEqual(grandLivre(range(), AN).sans_intitule, ['999000']);
});

test('export : état en tête, une ligne par ligne, colonnes jamais décalées, aucun calcul lancé par un libellé', () => {
  const g = grandLivre(range(), AN), texte = csvGrandLivre(g), L = texte.slice(1).split('\r\n');
  assert.deepEqual([texte[0], ...L.slice(0, 8)], ['\uFEFF', `Grand livre de contrôle ${AN}, brouillon`, `Journal calculé le;${MAJ}`, 'Limite;La référence est celle du journal : elle ne prouve pas qu’une pièce existe.', 'Limite;Changés après la date du calcul, ceux-ci ne sont pas vus : à-nouveaux, journal de banque, tableaux de prêt, plateformes, gérants, conciergerie, autre profil, pièces, réglages de TVA et de taxe de séjour.', 'Réserves ouvertes;validation-dans-un-autre-lot, plateformes-incompletes (2)', 'Lignes à prouver;1', 'Écritures refusées, absentes d’ici;0', '']);
  assert.equal(L.length, 9 + g.lignes + g.comptes.length + 1);
  const champs = (/** @type {string} */ l) => (l.match(/("(?:[^"]|"")*"|[^;]*)(?:;|$)/g) || []).length - (l.endsWith(';') ? 0 : 1);
  for (const l of L.slice(8, -1)) assert.equal(champs(l), 14, l);
  const carte = /** @type {string} */ (L.find((l) => l.includes('SOMME')));
  assert.equal(carte, `471000;Comptes d'attente;02/03/${AN};BQ1;BQ1-000002;ligne de relevé;r|2;"'=SOMME(A1) ; ""carte"" suite";;150,00;0,00;150,00;à prouver;aucune pièce reliée`); // inventé
  const virgule = range(); virgule.journal.ecritures[0].lib = 'a;b';
  assert.ok(csvGrandLivre(grandLivre(virgule, AN)).includes(';"a;b";'), 'point-virgule seul : libellé entre guillemets');
  assert.ok(L.includes(`164120;Emprunts auprès des établissements de crédit;01/01/${AN};AN;AN-000001;à-nouveau;AN${AN};À-nouveaux;;0,00;700,00;-700,00;prouvé;`), 'montant négatif laissé en nombre'); // inventé
});

/** base en mémoire avec un journal à jour, et l'appel de l'adresse */
async function monde(/** @type {(x: any) => void} */ change = () => {}) {
  const depot = depotMemoire([]), cfgClassement = lireJson('config/classement.json'), cfg = lireJson('config/journal-entites.json').lmnp;
  const x = /** @type {any} */ ({ banque: { maj: MAJ, lignes: [{ id: 'r|1', libelle: 'LOYER' }] }, liens: { maj: MAJ }, bruts: { version: VERSION_VERDICTS, maj: MAJ, banque_maj: MAJ, verdicts: [] }, liasse: { maj: MAJ }, choix: null, cl: { cle: 'k1', valeur: { lignes: [] } }, releves: { cle: 'k2', valeur: {} }, cases: { calcul: 'c1', liasse_maj: MAJ } });
  const verdicts = verdictsDuJeu(x.bruts, MAJ, MAJ);
  assert.equal(verdicts.ok, true);
  x.v = range(); x.v.sources = copie({ ...sourcesComparees({ cl: x.cl, verdicts, choix: null, libelles: { 'r|1': 'LOYER' }, cfgClassement, cfg, biensConnus: BIENS_LMNP }), releves: 'k2' });
  change(x);
  for (const [c, y] of [[CLES(AN)[0], x.v], [CLES(AN)[2], x.cases], [CLE_DECISIONS(AN), x.choix], [`base-liasse:${AN}`, x.liasse], [`base-banque:${AN}`, x.banque], [`base-liens:${AN}`, x.liens], [`base-verdicts:${AN}`, x.bruts]]) if (y) await depot.etatEcrire(c, y);
  const faits = { jeuActif: async (/** @type {string} */ id) => (id === 'classement' ? x.cl : id === 'releves' ? x.releves : null) };
  return { depot, appel: (/** @type {string} */ q, o = {}) => appel(q, { depot, faits, ...o }) };
}
async function appel(/** @type {string} */ q, /** @type {any} */ { depot, faits = { jeuActif: async () => null }, method = 'GET', ...x }) {
  /** @type {any} */ const r = { entetes: {}, dit: [] }, garde = [console.log, console.warn];
  const res = { statusCode: 0, setHeader: (/** @type {string} */ k, /** @type {string} */ v) => { r.entetes[k] = v; }, end: (/** @type {string} */ c) => { r.s = res.statusCode; r.texte = c; } };
  console.log = console.warn = (...a) => { r.dit.push(a.join(' ')); };
  try { await opGrandLivre({ url: `/api/home?op=grand-livre-lmnp${q}`, method, headers: {} }, res, { send: (_r, s, c) => { r.s = s; r.c = copie(c); }, guard: () => true, depot, faits, ...x }); } finally { [console.log, console.warn] = garde; }
  return r;
}

test('adresse : journal à jour rendu en JSON et en CSV, rien d\'écrit ; journal du serveur sans montant ni libellé', async () => {
  const m = await monde(), ecrits = /** @type {string[]} */ ([]);
  for (const k of ['etatEcrire', 'etatEcrireSi', 'etatEcrirePlusieurs']) if (/** @type {any} */ (m.depot)[k]) /** @type {any} */ (m.depot)[k] = async () => { ecrits.push(k); };
  const r = await m.appel(`&an=${AN}`), c = await m.appel(`&an=${AN}&format=csv`);
  const { papiers, papiers_non_lus, ...livre } = r.c; // papiers de chaque écriture : lot grand-livre-papiers-1, contrôlés dans son essai
  assert.deepEqual([r.s, livre, papiers_non_lus, Object.keys(papiers).length], [200, copie(grandLivre(range(), AN)), false, livre.ecritures]);
  assert.deepEqual([c.s, c.texte, c.entetes['Cache-Control']], [200, csvGrandLivre(r.c), 'no-store']);
  assert.match(c.entetes['Content-Disposition'], /brouillon\.csv"$/);
  assert.deepEqual([ecrits, r.dit], [[], [`grand-livre-lmnp ${AN} rendu 13`]]);
});

test('adresse : journal en cours de réécriture, ou une de ses sources changée ou absente : à recalculer, aucun montant', async () => {
  const cas = /** @type {Record<string, (x: any) => void>} */ ({ 'en cours': (x) => { x.cases.calcul = null; }, 'cases d\'un autre calcul': (x) => { x.cases.calcul = 'c2'; }, 'cases absentes': (x) => { x.cases = null; }, 'sans calcul': (x) => { delete x.v.calcul; }, 'sans sources': (x) => { delete x.v.sources; },
    code: (x) => { x.v.sources.versions = [...x.v.sources.versions.slice(1), 'x']; }, réglages: (x) => { x.v.sources.reglages_sha = 'x'; }, choix: (x) => { x.choix = { version: 'x', decisions: {} }; }, classement: (x) => { x.cl.cle = 'k9'; }, 'classement absent': (x) => { x.cl = null; }, relevés: (x) => { x.releves.cle = 'k9'; }, 'relevés absents': (x) => { x.releves = null; },
    'source non écrite': (x) => { delete x.v.sources.releves; }, libellés: (x) => { x.banque.lignes[0].libelle = 'AUTRE'; }, 'banque relue': (x) => { x.banque.maj = '2032-01-06T10:00:00.000Z'; }, verdicts: (x) => { x.v.sources.verdicts_sha = 'x'; }, 'verdicts absents': (x) => { x.bruts = null; }, liasse: (x) => { x.liasse.maj = '2032-01-06T10:00:00.000Z'; }, 'liasse absente': (x) => { x.liasse = null; }, 'liasse périmée au calcul': (x) => { x.cases.liasse_maj = null; } });
  for (const [nom, change] of Object.entries(cas)) {
    const r = await (await monde(change)).appel(`&an=${AN}`);
    assert.deepEqual([r.s, r.c && Object.keys(r.c), r.c && r.c.code], [409, ['code', 'message'], 'a-recalculer'], nom);
  }
});

test('adresse : pas calculé, en erreur, différent de la balance : dit en clair ; base muette : 503, jamais une liste vide', async () => {
  assert.deepEqual([(await appel(`&an=${AN}`, { depot: depotMemoire([]) })).c.code, (await (await monde((x) => { x.v.erreur = 'banque-absente'; delete x.v.journal; x.cl.cle = 'k9'; })).appel(`&an=${AN}`)).c.code], ['pas-calcule', 'journal-en-erreur']);
  const faux = await (await monde((x) => { x.v.journal.balance['706100'].solde += 1; })).appel(`&an=${AN}&format=csv`);
  assert.deepEqual([faux.s, faux.c.code, faux.texte], [409, 'grand-livre-different', undefined]);
  const panne = async () => { throw new Error('secret'); }, r = await appel(`&an=${AN}`, { depot: { etatLire: panne, etatPlusieurs: panne } });
  assert.deepEqual([r.s, r.c.error, r.dit], [503, 'base', [`grand-livre-lmnp ${AN} lecture-ratee`]]);
});

test('adresse : année ou format illisible, autre méthode, personne non connectée ou robot de lecture : refusés', async () => {
  const m = await monde();
  for (const q of ['', '&an=', '&an=31', `&an=${AN}&an=${AN}`, '&an=2031x', '&an=1999']) assert.deepEqual([(await m.appel(q)).s, (await m.appel(q)).c.error], [400, 'annee'], q);
  for (const q of ['&format=pdf', '&format=csv&format=csv']) assert.equal((await m.appel(`&an=${AN}${q}`)).s, 400, q);
  assert.equal((await m.appel(`&an=${AN}`, { method: 'POST' })).s, 405);
  assert.equal((await m.appel(`&an=${AN}`, { guard: () => false })).s, undefined, 'garde refusée : plus rien n\'est lu');
  const garde = { ...process.env }; for (const n of ['APP_PASSWORD', 'NOTION_TOKEN']) process.env[n] = n.repeat(4); // réglages inventés
  try { /** @type {any} */ const res = { setHeader() {}, end() {} }; assert.equal(guard({ url: '/api/home?op=grand-livre-lmnp', method: 'GET', headers: {} }, res), false); assert.equal(res.statusCode, 401); } finally { process.env = garde; }
  for (const n of ['APP_PASSWORD', 'NOTION_TOKEN', 'ROBOT_LECTURE']) process.env[n] = n.repeat(4); // réglages inventés
  try {
    let cookie = ''; setLectureCookie({ setHeader: (/** @type {string} */ _k, /** @type {string} */ v) => { cookie = v.split(';')[0]; } });
    const passe = (/** @type {string} */ op) => { /** @type {any} */ const res = { setHeader() {}, end() {} }; return [guard({ url: `/api/home?op=${op}`, method: 'GET', headers: { cookie } }, res), res.statusCode]; };
    assert.deepEqual([passe('grand-livre-lmnp'), passe('autre')], [[false, 403], [true, undefined]], 'robot de lecture');
  } finally { process.env = garde; }
});
