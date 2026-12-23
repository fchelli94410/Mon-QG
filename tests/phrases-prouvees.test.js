// Lot ecrans-phrases-prouvees (23/12/2026) : aucune phrase d'écran n'affirme ce que les données lues ne prouvent pas.
// Les vraies pages tournent dans un bac à sable ; toutes les réponses et tous les montants sont inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { calculerChiffres, projeter } from '../api/_lmnp.js';

const lire = (f) => fs.readFileSync(new URL('../public/' + f, import.meta.url), 'utf8');
const texte = (h) => h.replace(/<[^>]+>/g, ' ').replace(/[\s\u00a0\u202f]+/g, ' ');

/** Ouvre une page (scripts dans l'ordre), rend son texte après la réponse. @param {string[]} scripts @param {string} recherche @param {(u: string) => any} rep */
async function page(scripts, recherche, rep) {
  const style = { setProperty() {} }, noeud = () => ({ innerHTML: '', dataset: {}, style, classList: { add() {}, remove() {} }, querySelector: () => null, querySelectorAll: () => [], appendChild() {} });
  const app = noeud();
  const document = { getElementById: (/** @type {string} */ id) => (id === 'app' ? app : null), querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, createElement: noeud, documentElement: { style, dataset: {} }, body: noeud(), title: '' };
  const ctx = /** @type {any} */ ({ document, location: { search: recherche, pathname: '/x', replace() {} }, console, Date, URL, URLSearchParams, setTimeout, clearTimeout, localStorage: { getItem: () => null, setItem() {} },
    fetch: async (/** @type {string} */ u) => ({ status: 200, ok: true, json: async () => rep(u) }) });
  ctx.window = { QG_lisible: (/** @type {string} */ m) => m, addEventListener() {}, document };
  vm.createContext(ctx);
  for (const s of scripts) vm.runInContext(lire(s), ctx);
  await new Promise((r) => setTimeout(r, 30));
  return { t: texte(app.innerHTML), html: app.innerHTML };
}

// --- LMNP, onglet Impôt : la vraie projection, sur un registre inventé
const BIEN = [...calculerChiffres({ charges: [], recettes: [], amortissements: [], reports: [], an: 2031 }).biens].map((b) => b.nom);
/** @param {{ lu: number, mois?: number, connus?: number, plus?: any, change?: (r: any) => any }} o recettes lues en euros, par bien */
function reponse({ lu, mois = 12, connus = BIEN.length, plus = {}, change = (r) => r }) {
  const ch = calculerChiffres({ charges: [], recettes: [], amortissements: [], reports: [], an: 2031 });
  ch.biens.forEach((b, i) => { if (i < connus) { b.moisCouverts = mois; b.recurrentes = 0; b.recettes = Math.round(lu * 100 / connus); } });
  ch.total.recettes = ch.total.charges = ch.biens.reduce((s, b) => s + b.recettes, 0); // résultat nul : « aucun impôt »
  return change({ an: 2031, registre: 'x', actuel: ch.fiscal, ...projeter(ch, { plus }) });
}
const LMNP = ['reglages.js', 'lmnp-jeu.js', 'lmnp-afaire.js', 'lmnp.js'];
const impot = async (/** @type {any} */ o, html = false) => (await page(LMNP, '?o=impot', (u) => (u.includes('vue=impot') ? reponse(o) : { an: 2031, biens: [], total: {} })))[html ? 'html' : 't'];

test('statut LMNP : recettes lues au-dessus du seuil = dit, avec leur montant', async () => {
  const t = await impot({ lu: 30000 });
  assert.match(t, /Statut LMNP à confirmer\. Tes recettes lues à ce jour \(30 000 €\) dépassent 23 000 €/);
});
test('statut LMNP : dépassement seulement prévu = dit comme une prévision', async () => {
  const t = await impot({ lu: 15000, mois: 6 });
  assert.match(t, /tes recettes de l'année \(30 000 €\) dépasseraient 23 000 €/); assert.doesNotMatch(t, /dépassent/);
});
test('statut LMNP : sous le seuil ou juste égal = aucune phrase', async () => {
  for (const lu of [10000, 23000]) assert.doesNotMatch(await impot({ lu }), /dépass|Statut LMNP/, String(lu));
});
test('statut LMNP : calcul en doute, seuil ou recettes lues absents = « à prouver », jamais « dépassent »', async () => {
  const cas = [(r) => ({ ...r, erreurs: ['ligne 3 illisible'] }), (r) => ({ ...r, sourcesNonLues: ['FEC'] }), (r) => ({ ...r, fiable: false }), (r) => ({ ...r, seuilLMP: undefined }), (r) => ({ ...r, lu: undefined })];
  for (const change of cas) { const t = await impot({ lu: 30000, change }); assert.match(t, /Statut LMNP à prouver/, String(change)); assert.doesNotMatch(t, /dépass|undefined|NaN/, String(change)); }
});
test('bien sans mois connu ni recette saisie : ni statut sûr, ni « aucun impôt », ni marge sûre', async () => {
  const manque = BIEN[BIEN.length - 1];
  for (const plus of [{}, { [manque]: { charges: 100 } }]) {
    const t = await impot({ lu: 10000, connus: BIEN.length - 1, plus });
    assert.match(t, /Statut LMNP à prouver/); assert.doesNotMatch(t, /aucun impôt|Tu peux encore faire/);
    assert.match(t, new RegExp('À prouver : aucun mois connu pour ' + manque.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  // case vide (« ? ») pour ce bien : écrire 0 est bien envoyé (une case déjà à 0 ne l'était pas)
  assert.equal(((await impot({ lu: 10000, connus: BIEN.length - 1 }, true)).match(/data-k="recettes" value="" placeholder="\?"/g) || []).length, 1);
  const saisi = await impot({ lu: 10000, connus: BIEN.length - 1, plus: { [manque]: { recettes: 0 } } });
  assert.match(saisi, /tu ne paieras aucun impôt/); assert.doesNotMatch(saisi, /à prouver/i);
});

// --- Papiers : même règle sur tous les écrans
const cases = (/** @type {string[]} */ ...etats) => [{ id: 'g', nom: 'Groupe', gestion: '', dossiersAbsents: [], aClasser: [], compte: compte(etats), docs: [{ id: 'd', nom: 'Doc', ou: 'Site', freq: 'an', cases: etats.map((etat) => ({ etat, libelle: 'x', periode: '2031', ...(etat === 'ok' ? { fichiers: [{ nom: 'f.pdf', lien: 'https://exemple.test/f' }] } : {}) })) }] }];
const compte = (/** @type {string[]} */ etats) => Object.fromEntries(['ok', 'manque', 'a_verifier', 'a_venir', 'introuvable'].map((k) => [k, etats.filter((e) => e === k).length]));
const PANNES = [{ erreursLecture: ['Dossier : délai dépassé'] }, { verifPartout: { erreur: 'index' } }, { sourcesNonLues: ['fiches'] }, { fiable: false }];
const CALME = { an: 2031, titre: 'T', couleur: '#123456', resume: '', aujourdhui: '2031-06-01', maj: '2031-06-01T10:00:00Z', attendus: [] };
const societe = (/** @type {string[]} */ etats, plus = {}) => ({ ...CALME, groupes: cases(...etats), total: { ...compte(etats), a_classer: 0 }, ...plus });
const ECRANS = /** @type {[string, (d: any) => Promise<string>][]} */ ([
  ['gestion', async (d) => (await page(['reglages.js', 'lmnp-jeu.js', 'gestion.js'], '', () => d)).t.split('À récupérer')[1]],
  ['société', async (d) => (await page(['reglages.js', 'lmnp-jeu.js', 'societe.js'], '?s=fci&o=manque', (u) => (u.includes('/api/gestion') ? d : {}))).t.split('Documents manquants')[1]],
  ['perso', async (d) => (await page(['reglages.js', 'lmnp-jeu.js', 'perso.js'], '?o=manque', (u) => (u.includes('/api/gestion') ? d : {}))).t.split('Documents manquants')[1]]
]);
for (const [nom, ouvrir] of ECRANS) {
  test(`${nom} : lecture incomplète = jamais « Tout est là » ni « Rien ne manque »`, async () => {
    for (const p of PANNES) { const t = await ouvrir(societe(['ok'], p)); assert.match(t, /Lecture incomplète/, JSON.stringify(p)); assert.doesNotMatch(t, /Tout est là|Rien ne manque/, JSON.stringify(p)); }
  });
  test(`${nom} : introuvable ou à vérifier = leur nombre est dit ; tout lu et reçu = « Tout est là »`, async () => {
    const i = await ouvrir(societe(['ok', 'introuvable'])); assert.match(i, /1 document introuvable/); assert.doesNotMatch(i, /Tout est là/);
    const v = await ouvrir(societe(['ok', 'a_verifier'])); assert.match(v, nom === 'gestion' ? /À vérifier : x/ : /1 document à vérifier/); assert.doesNotMatch(v, /Tout est là/);
    assert.match(await ouvrir(societe(['ok'])), /Tout est là/);
    if (nom !== 'gestion') for (const [plus, dit] of /** @type {[any, RegExp][]} */ ([[{ attendus: [{ titre: 'x' }] }, /1 document attendu/], [{ impotsNonLus: [{ nom: 'x' }] }, /1 document rangé mais pas encore lu/], [{ chiffresNonLus: 'panne' }, /chiffres déjà notés illisibles/]])) {
      const r = await ouvrir(societe(['ok'], plus)); assert.match(r, dit); assert.doesNotMatch(r, /Tout est là/);
    }
  });
}

// --- LMNP, « À faire »
const afaire = async (/** @type {string[]} */ etats, plus = {}) => page(LMNP, '', () => ({ ...CALME, biens: cases(...etats), total: compte(etats), ...plus }));
const PAYER = { pointage: { aJustifier: [{ cle: 'k', montant: 1000, libelle: 'Achat', date: '2031-02-01', compte: 'C' }] } };
test('LMNP à faire : lecture incomplète = ni « Tout est à jour », ni « Tout le reste est à jour », ni « À jour » en vert', async () => {
  for (const p of PANNES) for (const e of [['ok'], ['ok', 'manque'], ['ok', 'a_verifier']]) {
    const { t, html } = await afaire(e, p); assert.match(t, /À vérifier|manque/); assert.doesNotMatch(t, /Tout (le reste )?est à jour| À jour /, JSON.stringify([p, e])); assert.doesNotMatch(html, /etat-carte ok/);
  }
});
test('LMNP à faire : paiements sans justificatif dits dans le bandeau ; tout lu et reçu = « Tout est à jour »', async () => {
  const { t, html } = await afaire(['ok'], PAYER); assert.match(t, /1 paiement sans justificatif/); assert.doesNotMatch(t, /Tout (le reste )?est à jour/); assert.doesNotMatch(html, /etat-carte ok/);
  for (const e of [['ok', 'manque'], ['ok', 'a_verifier']]) { const u = (await afaire(e, PAYER)).t; assert.match(u, /1 paiement sans justificatif/); assert.match(u, /1 document/); assert.doesNotMatch(u, /Tout le reste est à jour/); }
  const juste = await afaire(['ok']); assert.match(juste.t, /Tout est à jour/); assert.match(juste.html, /etat-carte ok/); assert.match((await afaire(['ok', 'manque'])).t, /Tout le reste est à jour/);
});
test('année close : « tous les documents sont fournis » seulement si tout est lu et aucun introuvable ; rien n’est redemandé', async () => {
  const dit = async (/** @type {string[]} */ e, p = {}) => (await afaire(e, { close: 'année close', ...p })).t;
  assert.match(await dit(['ok']), /close : tous les documents sont fournis, rien à faire/);
  for (const t of [await dit(['ok', 'introuvable']), ...await Promise.all(PANNES.map((p) => dit(['ok'], p)))]) { assert.match(t, /close : rien à faire/); assert.doesNotMatch(t, /sont fournis|À récupérer/); }
});
test('mode « On en est où ? » ouvert depuis un seul écran : lecture en erreur = « Pas tout vérifié »', () => {
  const ov = { innerHTML: '', style: {}, querySelector: () => null, querySelectorAll: () => [] };
  const ctx = /** @type {any} */ ({ window: { matchMedia: () => ({ matches: true }) }, setTimeout, localStorage: { getItem: () => null, setItem() {} }, document: { body: { style: {}, appendChild() {} }, getElementById: () => ov, createElement: () => ov, querySelector: () => null, querySelectorAll: () => [] } });
  vm.createContext(ctx); vm.runInContext(lire('lmnp-jeu.js'), ctx);
  for (const p of PANNES) { ctx.window.LMNPJeu.ouvrir({ donnees: societe(['ok'], p), an: 2031, nom: 'FCI' }); assert.match(ov.innerHTML, /Pas tout vérifié/); assert.doesNotMatch(ov.innerHTML, /Tu es à jour|sont là/); }
  // une carte déjà remise à plus tard ou un document à vérifier : jamais « Tu es à jour », pour un écran comme pour « Mes comptes »
  const J = ctx.window.LMNPJeu, tout = (/** @type {any} */ d) => J.ouvrirTout({ sources: [{ donnees: d, ent: 'fci', nom: 'FCI' }], an: 2031 });
  J.ouvrir({ donnees: societe(['ok', 'a_verifier']), an: 2031, nom: 'FCI' }); assert.match(ov.innerHTML, /1 document à vérifier/); assert.doesNotMatch(ov.innerHTML, /Tu es à jour|sont là/);
  tout(societe(['ok', 'a_verifier'])); assert.match(ov.innerHTML, /1 document à vérifier/); assert.doesNotMatch(ov.innerHTML, /Tu es à jour|sont là/);
  tout(societe(['ok', 'introuvable'])); assert.match(ov.innerHTML, /1 document introuvable/); assert.doesNotMatch(ov.innerHTML, /sont là/);
  const cle = J.cartes(societe(['manque']), 'fci|')[0].cle;
  ctx.localStorage.getItem = () => JSON.stringify({ [cle]: '2099-01-01' });
  for (const f of [() => J.ouvrir({ donnees: societe(['ok', 'manque']), an: 2031, nom: 'FCI', pref: 'fci|' }), () => tout(societe(['ok', 'manque']))]) { f(); assert.match(ov.innerHTML, /1 carte déjà remise à plus tard/); assert.doesNotMatch(ov.innerHTML, /Tu es à jour|sont là/); }
  ctx.localStorage.getItem = () => null;
  tout(societe(['ok'])); assert.match(ov.innerHTML, /Tu es à jour/);
  ctx.window.LMNPJeu.ouvrir({ donnees: societe(['ok']), an: 2031, nom: 'FCI' }); assert.match(ov.innerHTML, /Tu es à jour/);
  ctx.window.LMNPJeu.ouvrir({ donnees: societe(['ok', 'introuvable']), an: 2031, nom: 'FCI' }); assert.match(ov.innerHTML, /1 document introuvable/); assert.doesNotMatch(ov.innerHTML, /sont là/);
});

// --- Trésorerie
const require = createRequire(import.meta.url);
require('../public/compta-ui.js'); require('../public/compta-bilan.js');
const G = /** @type {any} */ (globalThis);
const JUSTE = { depensesProuvees: 10, depensesAVerifier: 0, aProuver: 0, lignesAProuver: 0, loyersRelies: 3, loyersARapprocher: 0, soldes: { justes: 4, ecarts: 0, nonLus: 0 } };
const phare = (/** @type {any} */ p, biens = []) => texte(G.ComptaVues.phare(G.ComptaUI, { an: 2031, dernierMoisClos: 11, total: { loyers: 100000, depenses: 50000, pret: 0, impots: 0, reste: 50000, complet: false, preuve: p }, biens, mois: [], manques: [], alertes: [], doutes: [] }, '2031', false));
test('trésorerie : « Tout est prouvé par la banque » seulement si rien ne reste à relier ni à lire', () => {
  assert.match(phare(JUSTE), /Tout est prouvé par la banque/);
  const cas = /** @type {[any, RegExp][]} */ ([[{ depensesAVerifier: 2 }, /2 dépenses pas encore reliées/], [{ soldes: { justes: 1, ecarts: 1, nonLus: 0 } }, /Non arrêté/], [{ soldes: { justes: 1, ecarts: 0, nonLus: 2 } }, /soldes non lus sur 2 relevés/],
    [{ loyersRelies: undefined, loyersARapprocher: undefined, loyersRapproches: false }, /loyers pas encore rapprochés/], [{ soldes: undefined }, /soldes de la banque pas lus/], [{ virementsSansArrivee: 1 }, /1 virement entre tes comptes sans arrivée lue/], [{ depensesProuvees: 0, loyersRelies: 0 }, /aucune ligne reliée à la banque/]]);
  for (const [p, raison] of cas) { const t = phare({ ...JUSTE, ...p }); assert.doesNotMatch(t, /Tout est prouvé/, JSON.stringify(p)); assert.match(t.split('Sur quoi le chiffre')[0], raison, JSON.stringify(p)); }
  const t = phare(JUSTE, /** @type {any} */ ([{ nom: 'A', pretAVerifier: true }])); assert.doesNotMatch(t, /Tout est prouvé/); assert.match(t, /mensualités de prêt pas lues/);
  assert.doesNotMatch(phare(JUSTE, /** @type {any} */ ([{ nom: 'A', preuve: { ...JUSTE, soldes: undefined } }])), /Tout est prouvé/);
});

// --- Impôts perso
test('impôts perso : plus de « sans doute » ; conseil Pinel seulement s’il y a une perte', () => {
  const src = lire('perso.js'); assert.doesNotMatch(src, /sans doute le gain/);
  const m = /\$\{a\.sansSalaire\.pinelPerdu > 0 \? `[^`]*` : ''\}/.exec(src); assert.ok(m, 'phrase conditionnée');
  const dire = (/** @type {number} */ perdu) => new Function('a', 'esc', 'eur', 'GERANT', 'return `' + m[0] + '`')({ revenuGerantSansSalaire: 1, cible: 5, sansSalaire: { revenuGerant: 2, pinelPerdu: perdu } }, String, (/** @type {number} */ x) => x + ' €', 'SOC');
  assert.match(texte(dire(7)), /tu perds 7 € de Pinel.*cotisations.*pas calculées ici/); assert.equal(dire(0), '');
});
