// Lot grand-livre-page-2 (28/12/2026, fiche docs/lancements/LOT-grand-livre-page-2.json) : page « Grand livre » : règles pures, puis la page dans
// Chromium à 390 et 1440, branchée sur les vraies routes (api/_compta_grand_livre.js) et des journaux rangés par le vrai moteur, de la taille du
// plus gros en ligne. La base est en mémoire et répond en DELAI_BASE_MS (hypothèse, non vérifiée en ligne). Montants inventés, en centimes.
// Sans Chromium, la partie écran est sautée ici, refusée en recette. CAPTURES=<dossier> : garde les images.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import '../public/sans-justificatif-regles.js';
import '../public/grand-livre-regles.js';
import { construireJournal } from '../compta/faits/journal.js';
import { LIMITES, LIMITES_ENTITE, grandLivre, grandLivreEntite } from '../compta/faits/grand-livre.js';
import { ecrituresRangees } from '../api/_compta_journal_entite.js';
import { opGrandLivre, opGrandLivreEntite } from '../api/_compta_grand_livre.js';
import { CLES, sourcesComparees } from '../api/_compta_journal_lmnp.js';
import { verdictsDuJeu } from '../compta/faits/classement-verdicts.js';
import { VERSION_VERDICTS } from '../compta/preuves/verdicts.js';
import { BIENS_LMNP } from '../compta/preuves/config-lmnp.js';
import { depotMemoire } from '../api/_pieces.js';
import { cleFin, cleJeu, creerFaits, stockageMemoire } from '../api/_faits.js';
import { jeuSociete, journalLmnp } from './aide-calcul/grand-livre-journaux.mjs';

const require = createRequire(import.meta.url), R = /** @type {any} */ (globalThis).GrandLivre;
let chromium = /** @type {any} */ (null);
try { chromium = require('playwright').chromium; } catch { /* pas de navigateur ici */ }
const saut = { skip: chromium ? false : 'Chromium absent', timeout: 120000 };
const AN = 2031, MAJ = '2032-02-05T07:30:00.000Z', LIMITE_MS = 5000, DELAI_BASE_MS = 200, NBSP = '\u00a0', FINE = '\u202f';
const copie = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x)), lireJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
/** papiers comme la route les rend : un par écriture (lot grand-livre-papiers-1) */
const avecPapiers = (/** @type {any} */ g) => ({ ...g, papiers: Object.fromEntries(g.comptes.flatMap((/** @type {any} */ c) => c.lignes.map((/** @type {any} */ l) => [l.num, [{ dit: 'aucun papier relié' }]]))) });
const petit = () => copie(avecPapiers(grandLivre(journalLmnp(), AN))), ICI = { entite: 'lmnp', an: AN };
const compte = (/** @type {any} */ g, /** @type {string} */ c) => g.comptes.find((/** @type {any} */ x) => x.compte === c);

// ——— règles pures
test('GLP-1 : réponse des deux routes acceptée ; champ absent, montant non entier, autre année, autre société, nombre de lignes faux : illisible', () => {
  const g = petit(), v = jeuSociete(), s = copie(grandLivreEntite({ cle: cleJeu('journal-zeta', AN, v), valeur: v, le: MAJ }, AN, 'ZETA', { cfg: {}, gel: null }));
  assert.equal(R.lire(g, ICI), g); assert.equal(R.lire(s, { entite: 'zeta', an: AN }), s);
  assert.equal(R.lire(s, { entite: 'autre', an: AN }), null); assert.equal(R.lire(g, { entite: 'lmnp', an: AN + 1 }), null); assert.equal(R.lire(g, { entite: 'zeta', an: AN }), null);
  for (const x of [null, 'x', [], {}, { code: 'a-recalculer' }]) assert.equal(R.lire(x, ICI), null);
  for (const k of ['maj', 'statut', 'comptes', 'lignes', 'a_prouver', 'reserves', 'limites', 'releves', 'releves_illisibles', 'ecritures_refusees']) { const x = petit(); delete x[k]; assert.equal(R.lire(x, ICI), null, k); }
  for (const casse of [(/** @type {any} */ x) => { x.comptes[0].solde = 1.5; }, (/** @type {any} */ x) => { x.comptes[0].nb_lignes += 1; }, (/** @type {any} */ x) => { x.comptes[0].lignes[0].debit = '10'; }, (/** @type {any} */ x) => { x.comptes[0].lignes[0].date = '2031-13-01'; }, (/** @type {any} */ x) => { Object.values(x.releves)[0].credit = null; }]) { const x = petit(); casse(x); assert.equal(R.lire(x, ICI), null); }
});

test('GLP-2 : solde et total avec leur sens, « soldé » à zéro ; débit et crédit tous deux remplis, négatifs ou nuls : montrés tels quels', () => {
  assert.deepEqual([R.solde(120000), R.solde(-5), R.solde(0)], [{ montant: `1${FINE}200,00${NBSP}€`, sens: 'débit' }, { montant: `0,05${NBSP}€`, sens: 'crédit' }, { montant: `0,00${NBSP}€`, sens: 'soldé' }]);
  assert.deepEqual([R.mouvement({ debit: 6000, credit: 0 }), R.mouvement({ debit: 0, credit: 6000 }), R.mouvement({ debit: 0, credit: 0 })].map((x) => x.sens), ['débit', 'crédit', '']);
  assert.equal(R.mouvement({ debit: 500, credit: 200 }).montant, `5,00${NBSP}€ débit, 2,00${NBSP}€ crédit`); assert.equal(R.mouvement({ debit: -500, credit: 0 }).montant, `-5,00${NBSP}€`);
});

test('GLP-3 : banque : relevé lu avec le compte ; relevé illisible, à-nouveau, écriture de l’appli : jamais « aucune » ni « pas payé »', () => {
  const g = petit(), l = compte(g, '706100').lignes[0];
  assert.equal(R.banque(g, l), `2 mars, 400,00${NBSP}€, débit au compte 512010`);
  assert.equal(R.banque({ ...g, releves: {} }, l), 'ligne de relevé à revoir');
  assert.equal(R.banque(g, compte(g, '108000').lignes[0]), 'repris au 1er janvier');
  assert.equal(R.banque(g, compte(g, '999000').lignes[0]), 'pas encore montrée ici');
  assert.deepEqual(['constructor', 'toString'].map((num) => R.banque(g, { ...l, num })), ['ligne de relevé à revoir', 'ligne de relevé à revoir']);
});

test('GLP-4 : en face : les autres comptes de la même écriture, une fois chacun ; plus de trois : « et N autres » ; aucun autre : « même compte »', () => {
  const g = petit(), i = R.parEcriture(g), c = compte(g, '706100');
  assert.deepEqual(R.enFace(i, c, c.lignes[0]), [`512010 · ${compte(g, '512010').intitule}`]);
  const C = (/** @type {string} */ n) => ({ compte: n, intitule: null, lignes: [{ num: 'X' }, { num: 'X' }] }), h = { comptes: ['1', '2', '3', '4', '5', '6'].map(C) }, j = R.parEcriture(h);
  assert.deepEqual(R.enFace(j, h.comptes[0], { num: 'X' }), ['2 · intitulé non lu', '3 · intitulé non lu', '4 · intitulé non lu', 'et 2 autres']);
  const seul = { comptes: [C('1')] }; assert.deepEqual(R.enFace(R.parEcriture(seul), seul.comptes[0], { num: 'X' }), ['même compte']);
});

test('GLP-5 : « sans preuve » : seulement les lignes à prouver ; soldes, totaux et nombres ceux de la route ; « repris » ni prouvé ni sans preuve', () => {
  const g = petit(), v = R.choisir(g, { sansPreuve: true });
  assert.equal(v.reduce((/** @type {number} */ s, /** @type {any} */ x) => s + x.lignes.length, 0), g.a_prouver); assert.ok(g.a_prouver > 0);
  const x = v[0]; assert.equal(x.compte, compte(g, x.compte.compte)); assert.match(R.sousCompte(x.compte, 1), / montrée sur \d+, \d+ sans preuve$|^\d+ lignes?, \d+ sans preuve$/);
  assert.equal(R.sousCompte({ nb_lignes: 12, a_prouver: 0 }, 3), '3 lignes montrées sur 12'); assert.equal(R.sousCompte({ nb_lignes: 9, a_prouver: 0 }), '9 lignes');
  assert.deepEqual(['à prouver', 'repris de N-1, jamais une preuve', 'prouvé'].map((statut) => R.etat({ statut })), ['sans preuve', 'repris de l’an dernier', '']);
});

test('GLP-6 : recherche par compte, nom ou montant ; accents, majuscules, espaces et signe ignorés ; jamais le total après la ligne ; se cumule avec le filtre', () => {
  const ligne = (/** @type {string} */ libelle, /** @type {number} */ debit, o = {}) => ({ libelle, debit, credit: 0, solde: 777, statut: 'prouvé', tiers: null, ...o });
  const g = { comptes: [{ compte: '606100', intitule: 'Eau et électricité', solde: 24000, lignes: [ligne('PRLV 60 JOURS', 6000), ligne('AUTRE', 1500, { statut: 'à prouver' })] }, { compte: '615200', intitule: null, solde: -120000, lignes: [ligne('Élagage', 120000, { tiers: 'Durand' }), ligne('peinture', 6001)] }] };
  const vus = (/** @type {string} */ q, sansPreuve = false) => R.choisir(g, { q, sansPreuve }).map((/** @type {any} */ x) => `${x.compte.compte}:${x.lignes.length}`).join(' ');
  assert.deepEqual(['elec', 'ÉLEC', 'eau elec', 'elag', 'durand', '6061', '615200'].map((q) => vus(q)), ['606100:2', '606100:2', '606100:2', '615200:1', '615200:1', '606100:2', '615200:2']);
  assert.equal(vus('60,00'), '606100:1'); assert.equal(vus('60'), '606100:2', 'début du compte'); assert.equal(vus('60 jours'), '606100:1', 'un nombre est aussi cherché dans les libellés');
  for (const q of ['1 200', '1200,00 €', '-1200', '1200,0', '1.200', '1.200,00', '-1.200,00 €', '1200.00']) assert.equal(vus(q), '615200:2', q); assert.equal(vus('60,01'), '615200:1'); assert.equal(vus('60.01'), '615200:1'); assert.equal(R.demande('12.345.678,90').montant, 1234567890); for (const q of ['60,000', '1.20.000', '12.34.5']) assert.equal(R.demande(q).montant, null, q); assert.equal(vus('7,77'), '', 'le total après la ligne ne se cherche pas'); // inventé
  assert.equal(vus('rien du tout'), ''); assert.equal(vus('  '), '606100:2 615200:2'); assert.equal(vus('elec', true), '606100:1'); assert.equal(vus('durand', true), '');
});

test('GLP-7 : à savoir : refusées, relevés à revoir, réserves en mots simples (code inconnu dit une fois, nombre seulement s’il est rendu), limites ; date de Paris', () => {
  const t = R.aSavoir({ ecritures_refusees: 2, releves_illisibles: 1, reserves: [{ code: 'sans-justificatif', nombre: 4 }, { code: 'lignes-a-prouver' }, { code: 'xyz', nombre: 3 }, { code: 'Emprunt secret' }], limites: ['Limite lue.'] });
  assert.deepEqual(R.aSavoir({ ecritures_refusees: 0, releves_illisibles: 0, limites: [], reserves: [{ code: 'sans-justificatif', nombre: 4 }, { code: 'sans-justificatif', nombre: 2 }, { code: 'sans-justificatif', nombre: 4 }] }), ['Des dépenses sont sans justificatif (4).', 'Des dépenses sont sans justificatif (2).'], 'deux nombres lus : les deux dits, jamais additionnés');
  assert.deepEqual(R.aSavoir({ ecritures_refusees: 0, releves_illisibles: 0, limites: [], reserves: [{ code: 'sans-justificatif' }, { code: 'sans-justificatif', nombre: 5 }, { code: 'sans-justificatif' }, { code: 'xyz', nombre: 2 }, { code: 'abc', nombre: 3 }] }), ['Des dépenses sont sans justificatif (5).', 'Un autre point est à vérifier.'], 'avec puis sans nombre : une fois ; codes inconnus : une fois, sans nombre');
  for (const l of [LIMITES, LIMITES_ENTITE]) assert.deepEqual(R.aSavoir({ ecritures_refusees: 0, releves_illisibles: 0, reserves: [], limites: l }), ['La référence d’une ligne ne prouve pas qu’une pièce existe.', 'Un changement fait après la date du calcul n’est pas vu ici.'], 'les limites des deux routes, en mots simples');
  assert.deepEqual(t, ['2 écritures refusées, absentes d’ici.', '1 ligne de relevé à revoir.', 'Des dépenses sont sans justificatif (4).', 'Des lignes de banque sont encore à prouver.', 'Un autre point est à vérifier.', 'Limite lue.']);
  assert.equal(R.pied({ statut: 'brouillon', maj: MAJ }), 'Brouillon, calculé le 5 février 2032 à 8 h 30'); assert.equal(R.pied({ statut: 'validé', maj: '2032-07-01T22:05:00Z' }), 'Validé, calculé le 2 juillet 2032 à 0 h 05');
});

test('GLP-8 : adresse : rien = location meublée, année en cours ; entité inconnue gardée telle quelle, « perso » refusé ; liste : location et sociétés seulement', () => {
  assert.deepEqual(R.adresse('', '2032-01-05'), { entite: 'lmnp', an: 2032, refus: '' }); assert.deepEqual(R.adresse('?e=ZETA&an=2031', '2032-01-05'), { entite: 'zeta', an: 2031, refus: '' }); for (const x of ['x', '1999', '20311']) assert.match(R.adresse(`?an=${x}`, '2032-01-05').refus, /^Année illisible/, x);
  for (const e of ['perso', '"><b>', 'a b']) assert.match(R.adresse(`?e=${encodeURIComponent(e)}`, '2032-01-05').refus, /^Pas de grand livre/, e);
  assert.equal(R.route({ entite: 'lmnp', an: 2031 }), '/api/home?op=grand-livre-lmnp&an=2031'); assert.equal(R.route({ entite: 'zeta', an: 2031 }), '/api/home?op=grand-livre-entite&s=zeta&an=2031');
  assert.deepEqual(R.entites({ entites: [{ id: 'lmnp', nom: 'Location', type: 'x' }, { id: 'zeta', nom: 'Zeta', type: 'societeIS' }, { id: 'sci', nom: 'Sci', type: 'sci' }, { id: 'perso', nom: 'Perso' }, null] }).map((/** @type {any} */ x) => x.id), ['lmnp', 'zeta']); assert.deepEqual(R.entites({ erreur: 'x' }), []);
});

// ——— la page
const TYPES = /** @type {Record<string, string>} */ ({ '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' });
const CFG = lireJson('config/journal-entites.json'), [idBanque, CB] = /** @type {[string, string]} */ (Object.entries(CFG.lmnp.comptes)[0]), SOCIETE = Object.keys(CFG.entites)[0], cfgS = CFG.entites[SOCIETE], [idS, CBS] = /** @type {[string, string]} */ (Object.entries(cfgS.comptes)[0]);
/** journal de la taille du plus gros en ligne (1 755 à 1 823 écritures, 3 570 à 3 818 lignes, une écriture de 41 lignes, compté le 28/12/2026) */
const entree = (/** @type {any} */ cfg, /** @type {string} */ id, /** @type {string} */ cb) => ({ an: AN, cfg: { comptes: { [id]: cb }, journaux: { [id]: cfg.journaux[id] }, contreparties: { eau: '606100', loyer: '706100', entretien: '615200' }, attente: '471000', virement_interne: '580000', ouverture: { code: 'AN', lib: 'À-nouveaux' } },
  ouvertures: [...Array.from({ length: 20 }, (_, i) => ({ compte: String(210000 + i * 100), debit: 1000 })), ...Array.from({ length: 20 }, (_, i) => ({ compte: String(280000 + i * 10), credit: 900 })), { compte: '108000', credit: 2000 }],
  lignes: Array.from({ length: 1700 }, (_, i) => ({ id: `r|${i}`, compte: id, date: `${AN}-${String(1 + Math.floor(i / 142)).padStart(2, '0')}-${String(1 + i % 28).padStart(2, '0')}`, montant: i % 3 ? -(6000 + i) : 60000 + i, regle: i % 3 === 0 ? 'loyer' : i % 3 === 1 ? 'eau' : undefined, ...(i % 3 === 2 ? { raison: 'aucun papier à ce montant' } : { statut: 'reliee' }), libelle: i === 4 ? '<img src=x onerror=alert(1)> & "guillemets"' : i % 3 === 1 ? 'Électricité' : i % 3 ? `ACHAT ${i}` : 'Loyer' })),
  od: Array.from({ length: 100 }, (_, i) => ({ journal: 'OD', date: `${AN}-12-31`, source: `od${i}`, lib: i ? `Fin d’année ${i}` : '', lignes: [{ compte: '615200', debit: 100 + i, credit: 0, statut: 'prouve' }, { compte: '408100', debit: 0, credit: 100 + i, statut: 'prouve' }] })) });
function range(/** @type {any} */ e) { const { controles, ...j } = construireJournal(e); assert.deepEqual(controles.refusees, []); return { j, controles }; }
/** base de la location meublée, journal à jour de ses sources ; et base des faits d'une société, dont chaque lecture attend */
async function bases(/** @type {{ ms: number, panne: boolean }} */ reglage) {
  const depot = depotMemoire([]), m1 = range(entree(CFG.lmnp, idBanque, CB)).j;
  const bruts = { version: VERSION_VERDICTS, maj: MAJ, banque_maj: MAJ, verdicts: [] }, cl = { cle: 'k1', valeur: { lignes: [] } }, sources = copie({ ...sourcesComparees({ cl, verdicts: verdictsDuJeu(bruts, MAJ, MAJ), choix: null, libelles: {}, cfgClassement: lireJson('config/classement.json'), cfg: CFG.lmnp, biensConnus: BIENS_LMNP }), releves: 'k2' });
  const v = { an: AN, maj: MAJ, calcul: 'c1', sources, raisons: [], journal: { ...m1, statut: 'brouillon', raisons: [{ code: 'lignes-a-prouver', nombre: 5 }], listes: { refusees: [] } } };
  for (const [c, x] of /** @type {[string, any][]} */ ([[CLES(AN)[0], v], [CLES(AN)[2], { calcul: 'c1', liasse_maj: MAJ }], [`base-liasse:${AN}`, { maj: MAJ }], [`base-banque:${AN}`, { maj: MAJ, lignes: [] }], [`base-liens:${AN}`, { maj: MAJ }], [`base-verdicts:${AN}`, bruts]])) await depot.etatEcrire(c, x);
  const lente = (/** @type {any} */ f) => async (/** @type {any[]} */ ...a) => { await new Promise((ok) => setTimeout(ok, reglage.ms)); if (reglage.panne) throw new Error('panne'); return f(...a); };
  const lu = { etatLire: lente(depot.etatLire.bind(depot)), ...(depot.etatPlusieurs ? { etatPlusieurs: lente(depot.etatPlusieurs.bind(depot)) } : {}) };
  const faits = { jeuActif: lente(async (/** @type {string} */ id) => (id === 'classement' ? cl : { cle: 'k2', valeur: {} })) };
  const st = stockageMemoire(), { j, controles } = range(entree(cfgS, idS, CBS)), e = SOCIETE.toLowerCase();
  const jeu = { entite: SOCIETE, sources: {}, ecritures: ecrituresRangees(j.ecritures), balance: j.balance, auxiliaires: j.auxiliaires, controles: { ...controles, ok: true, refusees: [] }, statuts: [] }, k = cleJeu(`journal-${e}`, AN, jeu);
  await creerFaits(st).ajouter([[k, jeu], [cleFin(`journal-${e}`, AN, new Date()), { jeu: k }]]);
  const faitsS = creerFaits({ ...st, lire: lente(st.lire.bind(st)), tranche: lente(st.tranche.bind(st)) });
  return { depot: lu, faits, faitsS, v };
}
/** @type {any} */ let nav; /** @type {any} */ let serveur; /** @type {any} */ let B; let base = '';
const reglage = { ms: DELAI_BASE_MS, panne: false }, etat = { forcer: /** @type {any} */ (null), liste: /** @type {any} */ (null), lectures: 0, urls: /** @type {string[]} */ ([]) };
const LISTE = { entites: [{ id: 'lmnp', nom: 'Location meublée', type: 'location' }, { id: SOCIETE.toLowerCase(), nom: 'Société Essai', type: 'societeIS' }, { id: 'perso', nom: 'Perso', type: null }] };
before(async () => {
  if (!chromium) return;
  B = await bases(reglage);
  serveur = http.createServer(async (req, res) => {
    const u = new URL(String(req.url), 'http://x'), rendre = (/** @type {number} */ c, /** @type {any} */ x, t = 'application/json') => { res.writeHead(c, { 'Content-Type': t }); res.end(typeof x === 'string' ? x : JSON.stringify(x)); };
    const garde = [console.log, console.warn];
    try {
      if (u.pathname === '/api/home') {
        etat.lectures++; etat.urls.push(String(req.url));
        if (etat.forcer) return etat.forcer === 'coupe' ? req.socket.destroy() : etat.forcer === 'muet' ? undefined : /en-route$/.test(etat.forcer) ? (res.writeHead(200, { 'Content-Type': 'application/json' }), res.write('{"code":'), etat.forcer === 'ferme-en-route' && setTimeout(() => req.socket.destroy(), 100)) : rendre(etat.forcer[0], etat.forcer[1], etat.forcer[2]);
        const o = { send: (/** @type {any} */ _r, /** @type {number} */ s, /** @type {any} */ c) => rendre(s, c), guard: () => true };
        console.log = console.warn = () => {};
        return u.searchParams.get('op') === 'grand-livre-lmnp' ? await opGrandLivre(req, res, { ...o, depot: B.depot, faits: B.faits }) : await opGrandLivreEntite(req, res, { ...o, faits: B.faitsS });
      }
      if (u.pathname === '/api/compta-etat') return etat.liste ? rendre(etat.liste[0], etat.liste[1]) : rendre(200, LISTE);
      if (u.pathname === '/' || u.pathname === '/compta') return rendre(200, '<p>ailleurs</p>', 'text/html');
      const f = u.pathname === '/grand-livre' ? '/grand-livre.html' : u.pathname;
      return rendre(200, await readFile(new URL('../public' + f, import.meta.url), 'utf8'), TYPES[f.slice(f.lastIndexOf('.'))]);
    } catch (e) { return res.headersSent ? undefined : rendre(404, String(e), 'text/plain'); } finally { [console.log, console.warn] = garde; }
  });
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', () => ok(null)));
  base = `http://127.0.0.1:${serveur.address().port}`; nav = await chromium.launch();
});
after(async () => { if (serveur) { serveur.closeAllConnections(); serveur.close(); } if (nav) await nav.close(); });

async function ouvrir(suite = `?e=lmnp&an=${AN}`, { largeur = 390, forcer = /** @type {any} */ (null), liste = /** @type {any} */ (null), horloge = false } = {}) {
  Object.assign(etat, { forcer, liste, lectures: 0, urls: [] }); reglage.panne = false;
  const ctx = await nav.newContext({ viewport: { width: largeur, height: 844 }, deviceScaleFactor: process.env.CAPTURES ? 2 : 1, isMobile: largeur < 700, hasTouch: largeur < 700, locale: 'fr-FR', timezoneId: 'Europe/Paris' }), p = await ctx.newPage(), erreurs = /** @type {string[]} */ ([]);
  p.setDefaultTimeout(15000); p.on('pageerror', (/** @type {Error} */ e) => erreurs.push(e.message));
  if (horloge) await p.clock.install();
  await p.goto(`${base}/grand-livre${suite}`, { waitUntil: 'domcontentloaded' });
  const image = async (/** @type {string} */ nom) => { if (process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/${nom}-${largeur}.png` }); };
  return { p, image, fermer: async () => { assert.deepEqual(erreurs, []); await ctx.close(); } };
}
const deborde = (/** @type {any} */ p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const duree = async (/** @type {() => Promise<any>} */ f) => { const t = performance.now(); await f(); return performance.now() - t; };

for (const largeur of [390, 1440]) {
  test(`GLP-E1 ${largeur} : location meublée de la vraie taille : page et compte ouverts en moins de 5 s, une lecture ; ligne, détail, suite, sens et totaux lus`, saut, async () => {
    reglage.ms = DELAI_BASE_MS; let s = /** @type {any} */ (null);
    const page = await duree(async () => { s = await ouvrir(undefined, { largeur }); await s.p.waitForSelector('#comptes [data-c="606100"]'); }), { p } = s, g = grandLivre(B.v, AN), c = compte(g, '606100');
    assert.ok(page < LIMITE_MS, `page en ${Math.round(page)} ms`); assert.ok(g.lignes > 3500);
    assert.equal(await p.locator('#comptes [data-c]').count(), g.comptes.length);
    const tete = await p.textContent('[data-c="606100"]'); assert.ok(tete.includes(`${c.nb_lignes} lignes`) && tete.includes(R.solde(c.solde).montant) && tete.includes('débit'), tete); assert.doesNotMatch(tete, /prouvé/);
    const clic = await duree(async () => { await p.click('[data-c="606100"]'); await p.waitForSelector('[data-l="606100|0"]'); }); assert.ok(clic < LIMITE_MS, `compte en ${Math.round(clic)} ms`);
    assert.equal(await p.locator('[data-l]').count(), 100); await p.locator('[data-suite="606100"]').press('Enter'); assert.equal(await p.locator('[data-l]').count(), 200);
    assert.equal(await p.evaluate(() => /** @type {any} */ (document.activeElement).dataset.l), '606100|100', 'au clavier, la première ligne ajoutée a la main');
    const l = c.lignes[1]; await p.click('[data-l="606100|1"]'); const t = await p.textContent('[data-l="606100|1"]'), det = await p.textContent('.det');
    assert.ok(t.includes(l.libelle) && t.includes(R.mouvement(l).montant) && t.includes(`total ${R.solde(l.solde).montant} débit`), t);
    assert.ok(det.includes('Papieraucun papier relié') && det.includes(`crédit au compte ${CB}`) && det.includes(`En face${CB} · `) && det.includes('Origineligne de relevé, journal '), det);
    assert.equal(await p.textContent('.pied'), 'Brouillon, calculé le 5 février 2032 à 8 h 30'); assert.match(await p.textContent('.savoir'), /Des lignes de banque sont encore à prouver \(5\)/);
    assert.equal(etat.lectures, 1); assert.ok(await deborde(p) <= 0, 'déborde'); await s.image('grand-livre-ouvert'); await p.click('[data-c="606100"]'); await p.evaluate(() => window.scrollTo(0, 0)); await s.image('grand-livre'); await s.fermer();
  });
}

test('GLP-E2 : filtre et recherche : nombre lu, soldes inchangés, peu de comptes trouvés dépliés, rien trouvé dit ; libellé échappé, vide dit', saut, async () => {
  reglage.ms = 0; const s = await ouvrir(), { p } = s, g = grandLivre(B.v, AN); await p.waitForSelector('[data-f="1"]');
  assert.equal(await p.textContent('[data-f="1"]'), `Sans preuve · ${g.a_prouver}`); await p.click('[data-f="1"]');
  const avec = g.comptes.filter((/** @type {any} */ c) => c.a_prouver); assert.equal(await p.locator('[data-c]').count(), avec.length); assert.ok((await p.textContent(`[data-c="${avec[0].compte}"]`)).includes(R.solde(avec[0].solde).montant));
  const lignes = (/** @type {string} */ c, /** @type {any} */ f = () => true) => compte(g, c).lignes.map((/** @type {any} */ l, /** @type {number} */ i) => ({ l, i })).filter((/** @type {any} */ x) => f(x.l)), sans = avec[0].compte, etats = (/** @type {string} */ c) => p.locator(`[data-l^="${c}|"]`).evaluateAll((/** @type {any[]} */ b) => b.map((x) => [x.dataset.l, x.querySelector('.tag')?.textContent || '']));
  await p.click(`[data-c="${sans}"]`); assert.deepEqual(await etats(sans), lignes(sans, (/** @type {any} */ l) => l.statut === 'à prouver').slice(0, 100).map((/** @type {any} */ x) => [`${sans}|${x.i}`, 'sans preuve']), 'filtre : chaque ligne montrée est dite sans preuve');
  await p.click('[data-f=""]'); assert.deepEqual(await etats(sans), lignes(sans).slice(0, 100).map((/** @type {any} */ x) => [`${sans}|${x.i}`, R.etat(x.l)]), 'chaque ligne dit son état lu'); assert.equal(await p.locator('.tag', { hasText: /^prouvé/ }).count(), 0); await p.click('[data-f="1"]');
  await p.fill('.rech', 'electricite'); assert.match(await p.textContent('#comptes'), /Rien trouvé/); assert.equal(await p.textContent('#lu[role=status]'), 'Rien trouvé'); await p.click('[data-f=""]'); assert.equal(await p.locator('[data-c]').count() > 0, true); assert.equal(await p.inputValue('.rech'), 'electricite');
  await p.fill('.rech', 'guillemets'); assert.match(await p.textContent('[data-c="606100"]'), /1 ligne montrée sur \d+/); assert.equal(await p.textContent('#lu'), `${await p.locator('[data-c]').count()} comptes trouvés`); assert.match(await p.textContent('[data-l]'), /<img src=x onerror=alert\(1\)> & "guillemets"/); assert.equal(await p.locator('#comptes img').count(), 0);
  await p.fill('.rech', '615200'); await p.waitForSelector('[data-l^="615200|"]'); assert.match(await p.textContent('#comptes'), /sans libellé/); await p.click('[data-l="615200|0"]'); assert.match(await p.textContent('.det'), /Banquepas encore montrée ici/); await p.fill('.rech', '6152'); assert.equal(await p.locator('.det').count(), 0, 'une recherche referme la ligne ouverte');
  await p.fill('.rech', '210000'); await p.click('[data-l]'); assert.match(await p.textContent('.det'), /Banquerepris au 1er janvier.*et 37 autres/); await s.fermer();
});

test('GLP-E3 : société : même page par le choix en haut, même année ; « Perso » absent ; retour à la compta de cette entité', saut, async () => {
  reglage.ms = 0; const s = await ouvrir(), { p } = s; await p.waitForSelector('button.sel'); await p.click('button.sel');
  assert.deepEqual(await p.locator('.menu a').allTextContents(), ['Location meublée', 'Société Essai']); await p.click('.menu a:last-child'); await p.waitForSelector('[data-c="706100"]');
  assert.match(await p.textContent('.sel'), /Société Essai.*Grand livre 2031/); assert.equal(new URL(p.url()).searchParams.get('an'), String(AN)); assert.equal(await p.getAttribute('.rond', 'href'), `/compta?e=${SOCIETE.toLowerCase()}&o=0&an=${AN}`); await s.fermer();
});

test('GLP-E4 : refus, pannes, réponse illisible, session finie, entité ou année refusée : la phrase, aucun montant ; « Réessayer » relit', saut, async () => {
  reglage.ms = 0;
  const cas = /** @type {[any, string, RegExp][]} */ ([[[409, { code: 'a-recalculer', message: 'La liasse, puis le journal, doivent d’abord être recalculés.' }], '', /doivent d’abord être recalculés/], [[200, { ...petit(), lignes: null }], '', /illisible/], [[200, 'x', 'text/html'], '', /illisible/], [[401, { error: 'x' }], '', /Reconnectez-vous/], ['coupe', '', /ne répond pas/],
    [null, `?e=inconnue&an=${AN}`, /Société inconnue/], [null, '?e=perso', /Pas de grand livre/], [null, '?an=1999', /Année illisible/], [[500, '<html>', 'text/html'], '', /ne répond pas comme prévu/], [[504, {}], '', /ne répond pas comme prévu/], [null, '?an=2029', /jamais été calculé/], [null, `?e=${SOCIETE}&an=2029`, /jamais été calculé/]]);
  for (const [forcer, suite, phrase] of cas) { const s = await ouvrir(suite || undefined, { forcer }); await s.p.waitForSelector('.attente[role=alert]'); const t = await s.p.textContent('main'); assert.match(t, phrase); assert.doesNotMatch(t, /€|Sans preuve|2028/); assert.doesNotMatch(await s.p.textContent('.attente'), /\d(?<!2029)/, 'aucun nombre, sauf l’année demandée'); if (suite === '?an=1999') assert.doesNotMatch(t, /\d/, 'aucune autre année en tête');
    assert.ok(await s.p.locator('button, a').evaluateAll((/** @type {any[]} */ b) => b.every((x) => x.getBoundingClientRect().height >= 44)), `44 px : ${phrase}`); await s.fermer(); }
  const s = await ouvrir(undefined, { forcer: [503, { message: 'La base ne répond pas, réessayez.' }] }); await s.p.waitForSelector('[data-a="encore"]'); etat.forcer = null; await s.p.click('[data-a="encore"]'); await s.p.waitForSelector('[data-c]'); await s.fermer();
  const c = await ouvrir(undefined, { forcer: 'coupe-en-route', horloge: true }); await c.p.waitForTimeout(200); await c.p.clock.fastForward(22000); await c.p.waitForSelector('.attente[role=alert]'); assert.match(await c.p.textContent('main'), /trop de temps/, 'réponse commencée puis arrêtée'); await c.fermer();
  const f = await ouvrir(undefined, { forcer: 'ferme-en-route' }); await f.p.waitForSelector('.attente[role=alert]'); assert.match(await f.p.textContent('main'), /ne répond pas\./, 'fermée au milieu : jamais « illisible »'); await f.fermer();
  const m = await ouvrir(undefined, { forcer: 'muet', horloge: true }); await m.p.waitForTimeout(200); await m.p.clock.fastForward(22000); await m.p.waitForSelector('.attente[role=alert]'); assert.match(await m.p.textContent('main'), /trop de temps/); await m.fermer();
});

test('GLP-E5 : liste des entités non lue : grand livre montré, sans choix ; téléchargement de la même route, sinon phrase, jamais une page de code', saut, async () => {
  reglage.ms = 0; const s = await ouvrir(undefined, { liste: [500, {}] }), { p } = s; await p.waitForSelector('[data-c]'); assert.equal(await p.locator('button.sel').count(), 0); assert.match(await p.textContent('.sel'), /Location meublée/);
  const [f] = await Promise.all([p.waitForEvent('download'), p.click('[data-a="csv"]')]); assert.equal(f.suggestedFilename(), `grand-livre-location-meublee-${AN}-brouillon.csv`); assert.equal(etat.urls.at(-1), `/api/home?op=grand-livre-lmnp&an=${AN}&format=csv`);
  assert.match(readFileSync(await f.path(), 'utf8'), /Grand livre de contrôle 2031, brouillon/);
  for (const [forcer, phrase] of /** @type {[any, RegExp][]} */ ([[[503, { message: 'La base ne répond pas.' }], /base ne répond pas/], [[401, {}], /Reconnectez-vous/], [[400, { message: 'Année refusée.' }], /Année refusée/], [[500, '<html>', 'text/html'], /comme prévu/], [[200, '<html>', 'text/html'], /illisible/], [[200, 'sans date', 'text/csv; charset=utf-8'], /illisible/], ['coupe', /ne répond pas/]])) { etat.forcer = forcer; await p.click('[data-a="csv"]'); await p.waitForFunction((/** @type {string} */ x) => new RegExp(x).test(document.getElementById('message')?.textContent || ''), phrase.source); assert.ok(p.url().includes('/grand-livre')); }
  assert.equal(await p.locator('[data-c]').count() > 0, true, 'coupure ou session finie : la page lue reste');
  await p.fill('.rech', 'guillemets'); await p.waitForFunction(() => document.querySelectorAll('[data-c]').length < 5); await p.click('[data-f="1"]');
  etat.forcer = [409, { message: 'La liasse, puis le journal, doivent d’abord être recalculés.' }]; await p.click('[data-a="csv"]'); await p.waitForSelector('.attente[role=alert]'); const t = await p.textContent('#app'); assert.match(t, /recalculés/); assert.doesNotMatch(t, /€|Sans preuve/, 'la route refuse ces chiffres : ils quittent l’écran');
  assert.ok(await p.locator('button, a').evaluateAll((/** @type {any[]} */ b) => b.every((x) => x.getBoundingClientRect().height >= 44)), '« Réessayer » et retour : 44 px');
  etat.forcer = null; await p.click('[data-a="encore"]'); await p.waitForSelector('[data-c]');
  assert.equal(await p.inputValue('.rech'), ''); assert.equal(await p.getAttribute('[data-f=""]', 'aria-pressed'), 'true'); assert.equal(await p.locator('[data-c]').count(), grandLivre(B.v, AN).comptes.length, 'relu : tous les comptes, jamais l’ancienne recherche sans le dire'); assert.equal(await p.locator('[data-l]').count(), 0);
  etat.forcer = [200, `Grand livre\r\nJournal calculé le;2032-02-06T07:30:00.000Z\r\n`, 'text/csv; charset=utf-8']; await p.click('[data-a="csv"]'); await p.waitForSelector('.attente[role=alert]'); const n = await p.textContent('#app'); assert.match(n, /Le journal a été recalculé/); assert.doesNotMatch(n, /€|Sans preuve/); assert.equal(await p.locator('[data-a="encore"]').count(), 1); await s.fermer();
});

for (const largeur of [390, 1440]) test(`GLP-E6 ${largeur} : dans la page : repris, soldé, intitulé non lu, débit et crédit remplis, nom très long ; phrase du fichier sous les boutons, sans défiler ; 44 px partout`, saut, async () => {
  reglage.ms = 0; const g = petit(), l = (/** @type {any} */ o) => ({ num: 'X1', date: `${AN}-03-02`, libelle: 'Ligne', debit: 0, credit: 0, solde: 0, statut: 'prouvé', raison: null, reference: null, tiers: null, origine: 'à-nouveau', journal: 'AN', ...o }), long = 'Syndicat'.repeat(30);
  const lignes = [l({ libelle: 'Reprise', debit: 500, solde: 500, statut: 'repris de N-1, jamais une preuve', raison: 'reprise' }), l({ libelle: 'Double', debit: 700, credit: 300, solde: 900 }), l({ libelle: long, debit: -900, solde: 0, tiers: long }), l({ libelle: 'Vide' })];
  g.comptes = [{ compte: '101000', intitule: null, solde: 0, a_prouver: 0, nb_lignes: lignes.length, lignes }]; g.papiers = { X1: [{ dit: 'aucun papier relié' }] };
  const { p, image, fermer } = await ouvrir(undefined, { largeur, forcer: [200, g] }); await p.waitForSelector('[data-c="101000"]');
  const place = await p.evaluate(() => { const r = (/** @type {string} */ s) => /** @type {any} */ (document.querySelector(s)).getBoundingClientRect(); return { boutons: r('#pus').bottom, haut: r('#fichier').top, bas: r('#fichier').bottom, compte: r('[data-c]').top, ecran: innerHeight }; });
  assert.equal(await p.textContent('#fichier'), 'Dans le fichier, « prouvé » est le statut du journal, pas la preuve du papier.'); assert.ok(place.haut >= place.boutons && place.haut - place.boutons < 30 && place.bas <= place.compte && place.bas < place.ecran, JSON.stringify(place)); assert.doesNotMatch(await p.textContent('.savoir'), /Dans le fichier/);
  const tete = await p.textContent('[data-c="101000"]'); assert.match(tete, /101000 · intitulé non lu/); assert.match(tete, /0,00.€soldé/); await p.click('[data-c="101000"]');
  const t = await p.locator('[data-l]').allTextContents(); assert.match(t[0], /repris de l’an dernier/); assert.match(t[1], /7,00.€ débit, 3,00.€ crédit/); assert.match(t[2], /-9,00.€débit/); assert.match(t[2], /total 0,00.€ soldé/); assert.match(t[3], /0,00.€total 0,00.€ soldé/);
  await p.click('[data-l="101000|0"]'); assert.match(await p.textContent('.det'), /Raisonreprise/); await p.click('[data-l="101000|2"]'); assert.ok(await deborde(p) <= 0, 'nom très long : déborde'); await image('grand-livre-cas');
  assert.equal(await p.getByRole('heading', { level: 1 }).count(), 1); await p.click('h1 button.sel'); const petits = await p.locator('button, a').evaluateAll((/** @type {any[]} */ b) => b.filter((x) => x.getBoundingClientRect().height < 44).map((x) => x.outerHTML.slice(0, 80))); assert.deepEqual(petits, []); await fermer();
});
