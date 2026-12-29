// Lot grand-livre-entite-1 (28/12/2026, fiche docs/lancements/LOT-grand-livre-entite-1.json) : grand livre d'une société, tiré du jeu
// « journal-<e> » actif, par le même module que la location meublée (compta/faits/grand-livre.js) ; une seule fonction de solde
// (compta/faits/journal.js › cumuler) ; op=grand-livre-entite. Un essai au moins par cas et par panne de la fiche. Montants en centimes, tous inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { construireJournal, cumuler, journalDe } from '../compta/faits/journal.js';
import { douteuse } from '../compta/faits/journal-entite.js';
import { csvGrandLivre, grandLivre, grandLivreEntite, intituleDe, LIMITES_ENTITE } from '../compta/faits/grand-livre.js';
import { opGrandLivreEntite } from '../api/_compta_grand_livre.js';
import { cleFin, cleJeu, creerFaits, stockageMemoire } from '../api/_faits.js';
import { cleValidation, empreinteEcritures, VERSION_GEL } from '../compta/preuves/journal-fige.js';
import { REPRIS } from '../compta/preuves/reprise-n1.js';
import { guard, setLectureCookie } from '../api/_lib.js';
import { AN, entreeLmnp, entreeSociete, jeuSociete, journalLmnp } from './aide-calcul/grand-livre-journaux.mjs';

const AVANT = JSON.parse(readFileSync(new URL('./donnees-inventees/grand-livre-avant.json', import.meta.url), 'utf8'));
const copie = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x));
const LE = '2032-01-05T10:00:00Z';
const CFG = { comptes: { ZED: '512010' }, journaux: { ZED: { code: 'BQ1', lib: 'Banque inventée' } }, compte_libelle: { regles: ['x'], noms: { 'TIERS UN': '455001', 'AUTRE NOM': '455002', 'NOM DEUX': '455002' } } };
/** jeu actif rangé, comme faits.jeuActifDate le rend */
const actif = (/** @type {any} */ v = jeuSociete(), e = 'zeta', an = AN) => ({ cle: cleJeu(`journal-${e}`, an, v), valeur: v, le: LE });
const gle = (/** @type {any} */ a = actif(), o = {}) => grandLivreEntite(a, AN, 'ZETA', { cfg: CFG, gel: { etat: 'absente' }, ...o });
const compte = (/** @type {any} */ g, /** @type {string} */ c) => g.comptes.find((/** @type {any} */ x) => x.compte === c);
const jambes = (/** @type {any} */ v) => v.ecritures.reduce((/** @type {number} */ s, /** @type {any} */ e) => s + e.lignes.length, 0);

test('gle-solde : une seule fonction de solde ; balance et auxiliaires du moteur identiques à avant le lot', () => {
  assert.deepEqual(cumuler({ debit: 1, credit: 0, solde: 1 }, { debit: 0, credit: 3 }), { debit: 1, credit: 3, solde: -2 });
  // lot FCI-34-portefeuille-1 : version du journal montée (journal-5, contrôle de clôture des titres) ; écritures et lignes identiques à l'octet
  const jl = copie(construireJournal(entreeLmnp())), js = copie(construireJournal(entreeSociete()));
  assert.deepEqual([jl.version, js.version], ['journal-14', 'journal-14']);
  assert.deepEqual({ ...jl, version: AVANT.journal_lmnp.version }, AVANT.journal_lmnp);
  assert.deepEqual({ ...js, version: AVANT.journal_societe.version }, AVANT.journal_societe);
  const jj = copie(jeuSociete());
  assert.equal(jj.version_code, 'journal-14');
  assert.deepEqual({ ...jj, version_code: AVANT.jeu_societe.version_code }, AVANT.jeu_societe);
  const src = readFileSync(new URL('../compta/faits/grand-livre.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /\.solde\s*=(?!=)|\+=\s*l\.(?:debit|credit)|solde:\s*l\.debit/, 'aucun second calcul de solde dans le grand livre');
});

test('gle-lmnp : location meublée, réponse et export identiques à avant le lot (même journal inventé, même ordre, mêmes champs)', () => {
  const g = grandLivre(journalLmnp(), AN);
  // lot grand-livre-champs-1 : champs ajoutés mis à part (essayés dans tests/grand-livre-champs-1.test.js), version montée ; tout le reste comme avant
  const { releves, releves_illisibles, ...reste } = copie(g);
  assert.ok(releves && releves_illisibles === 0);
  for (const c of reste.comptes) { assert.equal(Object.keys(c).at(-2), 'nb_lignes'); delete c.nb_lignes; }
  assert.deepEqual({ ...reste, version: AVANT.lmnp_json.version }, AVANT.lmnp_json); assert.equal(g.version, 'grand-livre-2');
  assert.equal(csvGrandLivre(g), AVANT.lmnp_csv);
  assert.deepEqual(reste.comptes.map((/** @type {any} */ c) => Object.keys(c)), AVANT.lmnp_json.comptes.map((/** @type {any} */ c) => Object.keys(c)));
});

test('gle-1 : un bloc par compte trié ; à-nouveaux, date, numéro ; solde après chaque ligne ; comptes = balance au centime ; lignes = jambes ; brouillon, date du calcul', () => {
  const a = actif(), v = a.valeur, g = gle(a);
  assert.equal(g.code, null);
  assert.deepEqual(g.comptes.map((/** @type {any} */ c) => c.compte), Object.keys(v.balance).sort());
  for (const c of g.comptes) {
    const b = v.balance[c.compte];
    assert.deepEqual([c.debit, c.credit, c.solde, c.a_prouver, c.statut], [b.debit, b.credit, b.solde, b.a_prouver, b.statut], c.compte);
    assert.equal(c.lignes.at(-1).solde, c.solde, c.compte);
  }
  assert.deepEqual([g.lignes, g.ecritures, g.total.debit === g.total.credit], [jambes(v), v.ecritures.length, true]);
  assert.deepEqual(compte(g, '512010').lignes.map((/** @type {any} */ l) => [l.num, l.solde]), [['AN-000001', 30000], ['BQ1-000001', 30001], ['BQ1-000002', -9999]]);
  assert.deepEqual([g.statut, g.maj, g.jeu, g.entite, g.an], ['brouillon', LE, a.cle, 'ZETA', AN]);
  // l'ordre reçu ne change rien
  const w = copie(a); w.valeur.ecritures.reverse();
  assert.deepEqual(gle(w), g);
});

test('gle-2 : aucune ligne de code propre à une société ; même appel pour une autre entité ; année close 2025 en paramètre', () => {
  const v = jeuSociete('AUTRE', 2025), g = grandLivreEntite(actif(v, 'autre', 2025), 2025, 'AUTRE', { cfg: CFG, gel: { etat: 'absente' } });
  assert.deepEqual([g.code, g.an, g.lignes], [null, 2025, jambes(v)]);
  const src = readFileSync(new URL('../compta/faits/grand-livre.js', import.meta.url), 'utf8') + readFileSync(new URL('../api/_compta_grand_livre.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /chelsy|fci/i);
});

test('gle-repris : ligne reprise de N-1 dite « repris », jamais prouvée ni comptée à prouver ; a_prouver lu ; solde courant juste ; aucun refus', () => {
  const g = gle();
  assert.equal(g.code, null, 'aucun refus à cause d\'une ligne reprise');
  const c = compte(g, '101300'), l = c.lignes[0];
  assert.deepEqual([l.statut, l.raison, c.a_prouver, c.statut], ['repris de N-1, jamais une preuve', 'repris inventé', 0, REPRIS]);
  assert.deepEqual(compte(g, '512010').lignes.map((/** @type {any} */ x) => x.statut), ['repris de N-1, jamais une preuve', 'prouvé', 'prouvé']);
  assert.equal(g.a_prouver, Object.values(actif().valeur.balance).reduce((s, b) => s + /** @type {any} */ (b).a_prouver, 0));
  assert.match(csvGrandLivre(g), /\r\n101300;[^\r\n]*Total[^\r\n]*;repris de N-1;/);
  assert.equal(douteuse({ statut: REPRIS }), false, 'même prédicat que le journal');
});

test('gle-different : ligne, écriture, centime, compte en trop ou en moins, ligne à prouver non comptée : refus sans montant', () => {
  const cas = /** @type {Record<string, (v: any) => void>} */ ({
    'ligne retirée': (v) => { v.ecritures[1].lignes.pop(); v.ecritures[1].lignes[0].debit = v.ecritures[1].lignes[0].credit = 0; },
    'écriture retirée': (v) => { v.ecritures.splice(v.ecritures.findIndex((/** @type {any} */ e) => e.source === 'qp'), 1); },
    'centime en ligne': (v) => { const e = v.ecritures.find((/** @type {any} */ x) => x.source === 'deux'); e.lignes[2].debit += 1; e.lignes[3].credit += 1; },
    'centime en balance': (v) => { v.balance['627000'].credit += 1; v.balance['627000'].solde -= 1; },
    'solde seul': (v) => { v.balance['627000'].solde += 1; },
    'compte en trop': (v) => { v.balance['999999'] = { debit: 0, credit: 0, solde: 0, statut: 'prouve', a_prouver: 0 }; },
    'compte en moins': (v) => { delete v.balance['627000']; },
    'à prouver non compté': (v) => { v.balance['455001'].a_prouver = 0; },
    'repris compté à prouver': (v) => { v.balance['101300'].a_prouver = 1; }
  });
  for (const [nom, change] of Object.entries(cas)) {
    const v = jeuSociete(); change(v);
    assert.deepEqual(gle(actif(v)), { code: 'grand-livre-different' }, nom);
  }
});

test('gle-absent : compte sans mouvement ni ligne jamais ajouté ; compte d\'à-nouveau seul : une ligne, solde = balance', () => {
  const g = gle(), c = compte(g, '261000');
  assert.deepEqual([c.lignes.length, c.lignes[0].solde, c.solde, c.lignes[0].origine], [1, 20001, 20001, 'à-nouveau']);
  assert.equal(g.comptes.length, Object.keys(actif().valeur.balance).length);
  assert.equal(compte(g, '108000'), undefined);
});

test('gle-centimes : un centime, solde négatif, compte soldé, deux jambes d\'un compte dans une écriture, chacune avec son tiers', () => {
  const g = gle(), c = compte(g, '455002');
  assert.deepEqual(c.lignes.map((/** @type {any} */ l) => [l.debit, l.credit, l.tiers, l.solde]), [[300, 0, 'Tiers deux', 300], [0, 300, 'T3', 0]], 'libellé lu dans les auxiliaires, sinon code ; ordre stable');
  assert.deepEqual([c.solde, compte(g, '706100').solde, compte(g, '627000').solde], [0, -1, 1]);
  const csv = csvGrandLivre(g);
  assert.match(csv, /;0,01;0,00;0,01;prouvé;/); assert.match(csv, /;0,00;0,01;-0,01;prouvé;/);
});

test('gle-qp : ligne de compte courant d\'une quote-part : raison recopiée telle quelle ; produit prouvé', () => {
  const g = gle(), v = actif().valeur, e = v.ecritures.find((/** @type {any} */ x) => x.source === 'qp');
  assert.deepEqual([compte(g, '455001').lignes[0].statut, compte(g, '455001').lignes[0].raison], ['à prouver', e.lignes[0].raison]);
  assert.deepEqual([compte(g, '761000').lignes[0].statut, compte(g, '761000').lignes[0].raison], ['prouvé', null]);
});

test('gle-illisible : jeu sans écritures ou balance, autre année ou entité, déséquilibre, non entier, date hors exercice, numéro en double, origine inconnue, sans date du calcul ; en erreur ; absent', () => {
  const cas = /** @type {Record<string, (a: any) => void>} */ ({
    'sans écritures': (a) => { a.valeur.ecritures = []; }, 'sans balance': (a) => { delete a.valeur.balance; }, 'balance liste': (a) => { a.valeur.balance = []; },
    'sans contrôles': (a) => { delete a.valeur.controles; }, 'sans statuts': (a) => { delete a.valeur.statuts; },
    'autre entité': (a) => { a.valeur.entite = 'AUTRE'; }, 'clé d\'une autre année': (a) => { a.cle = a.cle.replace(`:${AN}:`, `:${AN + 1}:`); },
    'jeu provisoire': (a) => { a.cle = a.cle.replace('journal-zeta', 'journal-provisoire-zeta'); },
    déséquilibre: (a) => { a.valeur.ecritures[0].lignes[0].credit += 1; }, 'non entier': (a) => { a.valeur.ecritures[0].lignes[0].credit += 0.5; },
    'hors exercice': (a) => { a.valeur.ecritures[1].date = `${AN + 1}-01-02`; }, 'numéro en double': (a) => { a.valeur.ecritures[1].num = a.valeur.ecritures[0].num; },
    'origine inconnue': (a) => { a.valeur.ecritures[1].origine = 'devine'; }, 'sans date du calcul': (a) => { delete a.le; }, 'date du calcul illisible': (a) => { a.le = 'hier'; }
  });
  for (const [nom, change] of Object.entries(cas)) { const a = copie(actif()); change(a); assert.deepEqual(gle(a), { code: 'journal-illisible' }, nom); }
  assert.deepEqual(gle(null), { code: 'pas-calcule' });
  const e = copie(actif()); e.valeur.erreur = 'x';
  assert.deepEqual(gle(e), { code: 'journal-en-erreur' });
});

test('gle-intitules : réglages de l\'entité, sinon plan comptable général, sinon vide et listé ; jamais un intitulé de la location meublée', () => {
  const g = gle();
  assert.deepEqual([compte(g, '512010').intitule, compte(g, '455001').intitule], ['Banque inventée', 'TIERS UN']);
  assert.notEqual(compte(g, '455002').intitule, 'AUTRE NOM', 'deux noms pour un compte : aucun des deux');
  assert.deepEqual([compte(g, '471000').intitule, compte(g, '627000').intitule], [intituleDe('471000', new Map()), null], 'plan comptable général, sinon vide');
  assert.ok(g.sans_intitule.includes('627000'));
  const g2 = gle(actif(), { cfg: {} });
  for (const c of g2.comptes) assert.equal(c.intitule, intituleDe(c.compte, new Map()), `${c.compte} : plan comptable général seul, jamais un réglage de la location meublée`);
  assert.deepEqual(g.sans_intitule, g.comptes.filter((/** @type {any} */ c) => !c.intitule).map((/** @type {any} */ c) => c.compte));
  assert.deepEqual(g.limites, LIMITES_ENTITE);
  assert.ok(LIMITES_ENTITE.every((x) => !/plateforme|gérant|conciergerie/.test(x)) && LIMITES_ENTITE.some((x) => /avant un changement de ses sources/.test(x)));
});

test('gle-gel : « validé » seulement si la fiche de gel désigne ce jeu ; sinon brouillon ; réserves dites', () => {
  const a = actif();
  assert.equal(gle(a, { gel: { etat: 'ok', fiche: { cle: a.cle } } }).statut, 'validé');
  for (const gel of [{ etat: 'ok', fiche: { cle: 'jeu:autre' } }, { etat: 'erreur', erreur: 'x' }, { etat: 'absente' }]) assert.equal(gle(a, { gel }).statut, 'brouillon');
  const r = copie(a); r.valeur.statuts = [{ quoi: 'chose inventée', statut: 'a-prouver', raison: 'x' }, { quoi: 'autre', statut: 'prouve', raison: null }]; r.valeur.controles.ok = false;
  const g = gle(r);
  assert.deepEqual([g.complet, g.reserves.map((/** @type {any} */ x) => x.code)], [false, ['chose inventée', 'controles-du-journal']]);
});

// ── adresse op=grand-livre-entite ────────────────────────────────────────────────────────────────────────────────────────────────
/** base en mémoire : jeu actif « journal-chelsy » (nom d'une entité réglée, montants inventés), un jeu provisoire plus récent */
async function monde(o = /** @type {any} */ ({})) {
  const st = stockageMemoire(), faits = creerFaits(st), v = jeuSociete('CHELSY');
  if (!o.vide) {
    const k = cleJeu('journal-chelsy', AN, v);
    await faits.ajouter([[k, v], [cleFin('journal-chelsy', AN, new Date('2026-01-05T10:00:00Z')), { jeu: k, version_code: 'x', ecritures: v.ecritures.length }]]);
    const p = { ...jeuSociete('CHELSY'), provisoire: true }; p.balance['512010'].debit += 1;
    const kp = cleJeu('journal-provisoire-chelsy', AN, p);
    await faits.ajouter([[kp, p], [cleFin('journal-provisoire-chelsy', AN, new Date('2026-01-06T10:00:00Z')), { jeu: kp, version_code: 'x', ecritures: p.ecritures.length }]]);
    if (o.gel) await st.inserer([[cleValidation('CHELSY', AN), { version: VERSION_GEL, entite: 'CHELSY', an: AN, jour: '2032-01-07', le: '2032-01-07T10:00:00.123Z', auteur: 'utilisateur', cle: k, empreinte: empreinteEcritures(AN, v.ecritures), ecritures: v.ecritures.length }]]); // inventé
  }
  return { faits, v };
}
async function appel(/** @type {string} */ q, /** @type {any} */ faits, x = {}) {
  /** @type {any} */ const r = { entetes: {}, dit: [] }, garde = [console.log, console.warn];
  /** @type {any} */ const res = { statusCode: 0, setHeader: (/** @type {string} */ k, /** @type {string} */ v) => { r.entetes[k] = v; }, end: (/** @type {string} */ c) => { r.s = res.statusCode; r.texte = c; } };
  console.log = console.warn = (...a) => { r.dit.push(a.join(' ')); };
  try { await opGrandLivreEntite({ url: `/api/home?op=grand-livre-entite${q}`, method: 'GET', headers: {}, ...x }, res, { send: (_r, s, c) => { r.s = s; r.c = copie(c); }, guard: () => true, faits }); } finally { [console.log, console.warn] = garde; }
  return r;
}

test('gle-op : jeu actif rendu en JSON et en CSV, jamais le provisoire ; clé du jeu rendue ; rien d\'écrit ; journal du serveur sans montant', async () => {
  const { faits, v } = await monde(), r = await appel(`&s=chelsy&an=${AN}`, faits);
  const attendu = copie(grandLivreEntite({ cle: cleJeu('journal-chelsy', AN, v), valeur: v, le: '2026-01-05T10:00:00.000Z' }, AN, 'CHELSY', { cfg: journalDe('CHELSY'), gel: { etat: 'absente' } })); // inventé
  const { papiers, papiers_non_lus, ...reste } = r.c; // lot grand-livre-papiers-2 : papiers essayés dans tests/grand-livre-papiers-2.test.js
  assert.deepEqual([r.s, reste], [200, attendu]); assert.ok(papiers && papiers_non_lus === false);
  assert.equal(r.c.jeu, cleJeu('journal-chelsy', AN, v));
  const c = await appel(`&s=CHELSY&an=${AN}&format=csv`, faits);
  assert.deepEqual([c.s, c.texte, c.entetes['Cache-Control']], [200, csvGrandLivre(r.c), 'no-store']);
  assert.match(c.entetes['Content-Disposition'], new RegExp(`grand-livre-chelsy-${AN}-brouillon\\.csv"$`));
  assert.deepEqual(r.dit, [`grand-livre-entite CHELSY ${AN} rendu ${jambes(v)}`]);
  const g = await monde({ gel: true });
  assert.equal((await appel(`&s=chelsy&an=${AN}`, g.faits)).c.statut, 'validé');
});

test('gle-op-pannes : pas calculé, base muette (503), entité inconnue ou absente, année illisible ou en double, format, méthode : refus clairs sans montant', async () => {
  const vide = await monde({ vide: true }), m = await monde();
  const r = await appel(`&s=chelsy&an=${AN}`, vide.faits);
  assert.deepEqual([r.s, r.c.code], [409, 'pas-calcule']);
  const panne = async () => { throw new Error('secret'); };
  const p = await appel(`&s=chelsy&an=${AN}`, { jeuActifDate: panne, lire: panne });
  assert.deepEqual([p.s, p.c.error, p.dit], [503, 'base', [`grand-livre-entite CHELSY ${AN} lecture-ratee`]]);
  const gelPanne = await appel(`&s=chelsy&an=${AN}`, { jeuActifDate: m.faits.jeuActifDate, lire: panne });
  assert.equal(gelPanne.s, 503, 'fiche de gel illisible faute de base : jamais un grand livre');
  for (const q of ['', '&s=', '&s=inconnue', '&s=lmnp', '&s=chelsy&s=chelsy']) assert.deepEqual([(await appel(`${q}&an=${AN}`, m.faits)).s, (await appel(`${q}&an=${AN}`, m.faits)).c.error], [400, 'entite'], q);
  for (const q of ['', '&an=', '&an=31', `&an=${AN}&an=${AN}`, '&an=1999']) assert.deepEqual([(await appel(`&s=chelsy${q}`, m.faits)).s, (await appel(`&s=chelsy${q}`, m.faits)).c.error], [400, 'annee'], q);
  assert.equal((await appel(`&s=chelsy&an=${AN}&format=pdf`, m.faits)).s, 400);
  assert.equal((await appel(`&s=chelsy&an=${AN}`, m.faits, { method: 'POST' })).s, 405);
  const autre = await appel(`&s=chelsy&an=${AN + 1}`, m.faits);
  assert.deepEqual([autre.s, autre.c.code], [409, 'pas-calcule'], 'jamais l\'année d\'un autre jeu');
});

test('gle-op-garde : personne non connectée ou robot de lecture refusés ; une ligne dans home.js', () => {
  const garde = { ...process.env };
  for (const n of ['APP_PASSWORD', 'NOTION_TOKEN', 'ROBOT_LECTURE']) process.env[n] = n.repeat(4); // réglages inventés
  try {
    /** @type {any} */ const res = { setHeader() {}, end() {} };
    assert.equal(guard({ url: '/api/home?op=grand-livre-entite', method: 'GET', headers: {} }, res), false);
    let cookie = ''; setLectureCookie({ setHeader: (/** @type {string} */ _k, /** @type {string} */ v) => { cookie = v.split(';')[0]; } });
    /** @type {any} */ const r2 = { setHeader() {}, end() {} };
    assert.deepEqual([guard({ url: '/api/home?op=grand-livre-entite', method: 'GET', headers: { cookie } }, r2), r2.statusCode], [false, 403]);
  } finally { process.env = garde; }
  const home = readFileSync(new URL('../api/home.js', import.meta.url), 'utf8').split('\n').filter((l) => l.includes('grand-livre-entite'));
  assert.equal(home.length, 1);
});
