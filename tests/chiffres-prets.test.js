// D420 (lot 5, audit « outil pro » du 17/12/2026) : chiffres préparés chaque nuit, gardés avec leur état (sûr, incomplet,
// provisoire, panne) ; un chiffre n'est jamais « sûr » si un manque est connu ; trop vieux = panne ; année close qui bouge = panne ;
// l'outil chiffres_compta répond depuis le calcul préparé sans rien relire.
import test from 'node:test';
import assert from 'node:assert/strict';
import { etatPhoto, preparer, lirePrets, CLE, empreinte, AGE_MAX_H, listeAPreparer } from '../api/_chiffres_prets.js';

const cfComplet = () => ({ total: { loyers: 100000, depenses: 20000, pret: 30000, impots: 0, reste: 50000, complet: true, preuve: { lignesAProuver: 0 } }, alertes: [], doutes: [], manques: [] });
const lmnpOuvert = (cf = cfComplet()) => ({ entite: 'lmnp', an: 2026, total: { recettes: 100000, charges: 20000, amort: 10000, resultatComptable: 70000 }, biens: [{ nom: 'A', recettes: 100000, charges: 20000, amort: 10000, resultatComptable: 70000 }], cashflow: cf, cashflowComplet: true });

test('D420 : location meublée, tout lu et rien à prouver = trésorerie sûre, résultat de l’année ouverte provisoire', () => {
  const r = etatPhoto('lmnp', lmnpOuvert());
  assert.equal(r.etats.tresorerie, 'sûr');
  assert.equal(r.etats.resultat, 'provisoire');
  assert.equal(r.etat, 'provisoire');
});

test('D420 : une ligne à prouver, un doute, une alerte ou un mois pas complet = jamais « sûr », avec la raison', () => {
  for (const [nom, modif] of [
    ['ligne à prouver', (/** @type {any} */ c) => { c.total.preuve.lignesAProuver = 2; }],
    ['doute', (/** @type {any} */ c) => { c.doutes.push({ texte: 'Versement Airbnb sans relevé' }); }],
    ['alerte', (/** @type {any} */ c) => { c.alertes.push({ texte: 'A : non arrêté' }); }],
    ['mois pas complet', (/** @type {any} */ c) => { c.total.complet = false; }],
  ]) {
    const cf = cfComplet(); /** @type {any} */ (modif)(cf);
    const r = etatPhoto('lmnp', lmnpOuvert(cf));
    assert.equal(r.etats.tresorerie, 'incomplet', nom);
    assert.ok(r.raisons.some((x) => x.startsWith('trésorerie')), nom);
  }
});

test('D420 : lecture en échec = panne (registre, sources non lues, trésorerie, photo absente)', () => {
  assert.equal(etatPhoto('lmnp', { ...lmnpOuvert(), biensErreur: 'Connexion OneDrive indisponible' }).etat, 'panne');
  assert.equal(etatPhoto('lmnp', { ...lmnpOuvert(), sourcesNonLues: ['pointage'] }).etat, 'panne');
  assert.equal(etatPhoto('lmnp', { ...lmnpOuvert(), cashflowErreur: 'x' }).etat, 'panne');
  assert.equal(etatPhoto('lmnp', { ...lmnpOuvert(), cashflow: null }).etat, 'panne');
  assert.equal(etatPhoto('lmnp', null).etat, 'panne');
});

test('D420 : année close LMNP : résultat sûr seulement avec la liasse lue ; trésorerie dite sans rapprochement bancaire', () => {
  const p = { ...lmnpOuvert(), close: true, fiscalDefinitif: { resultat: 1 } };
  const r = etatPhoto('lmnp', p);
  assert.equal(r.etats.resultat, 'sûr');
  assert.equal(r.etats.tresorerie, 'incomplet');
  assert.equal(etatPhoto('lmnp', { ...p, fiscalDefinitif: {} }).etats.resultat, 'incomplet');
});

test('D420 : société : trésorerie sûre seulement complète et sans alerte ; résultat clos sûr seulement sans « à vérifier »', () => {
  const base = { type: 'societeIS', an: 2026, close: false, tresorerie: { total: { complet: true, entrees: 1, sorties: 1 }, alertes: [], controle: { egal: true } }, resultat: { resultat: 5, aVerifier: [] } };
  assert.equal(etatPhoto('fci', base).etats.tresorerie, 'sûr');
  assert.equal(etatPhoto('fci', base).etats.resultat, 'provisoire');
  assert.equal(etatPhoto('fci', { ...base, tresorerie: { total: { complet: false }, alertes: [] } }).etats.tresorerie, 'incomplet');
  // relecture D420 : sans contrôle des soldes au centime (ou contrôle faux), jamais « sûr »
  assert.equal(etatPhoto('fci', { ...base, tresorerie: { ...base.tresorerie, controle: null } }).etats.tresorerie, 'incomplet');
  assert.equal(etatPhoto('fci', { ...base, tresorerie: { ...base.tresorerie, controle: { egal: false } } }).etats.tresorerie, 'incomplet');
  assert.equal(etatPhoto('fci', { ...base, erreursTenue: ['x'] }).etat, 'panne');
  assert.equal(etatPhoto('fci', { ...base, photoErreur: 'OneDrive à reconnecter' }).etat, 'panne');
  const clos = { ...base, close: true };
  assert.equal(etatPhoto('fci', clos).etats.resultat, 'sûr');
  assert.equal(etatPhoto('fci', { ...clos, resultat: { resultat: 5, aVerifier: [{ texte: 'Décision signée ≠ grand livre' }] } }).etats.resultat, 'incomplet');
});

test('D420 : perso : avis lu sans reste = sûr ; estimé = provisoire ; rien = incomplet ; erreur = panne', () => {
  assert.equal(etatPhoto('perso', { type: 'foyer', impot: { statut: 'lu', aVerifier: [] } }).etat, 'sûr');
  assert.equal(etatPhoto('perso', { type: 'foyer', impot: { statut: 'lu', aVerifier: [{ texte: 'Avis corrigé attendu' }] } }).etat, 'incomplet');
  assert.equal(etatPhoto('perso', { type: 'foyer', impot: { statut: 'estime', aVerifier: [] } }).etat, 'provisoire');
  assert.equal(etatPhoto('perso', { type: 'foyer', impot: { statut: 'aVerifier', aVerifier: [] } }).etat, 'incomplet');
  assert.equal(etatPhoto('perso', { type: 'foyer', impotErreur: 'x' }).etat, 'panne');
});

const memoire = () => { const m = new Map(); return { m, lire: async (/** @type {string} */ k) => m.get(k) || null, ecrire: async (/** @type {string} */ k, /** @type {any} */ v) => { m.set(k, v); } }; };

test('D420 : preparer garde TOUJOURS le calcul (même en panne) avec son état ; lirePrets le rend sans rien relire', async () => {
  const { m, lire, ecrire } = memoire();
  let appels = 0;
  const r = await preparer({ s: 'lmnp', an: 2026 }, { photo: async () => { appels++; return lmnpOuvert(); }, lire, ecrire, maintenant: '2026-12-17T02:00:00Z' });
  assert.equal(r.etat, 'provisoire');
  assert.ok(m.has(CLE('lmnp', 2026)));
  const lu = await lirePrets('lmnp', 2026, { lire, maintenant: Date.parse('2026-12-17T08:00:00Z') });
  assert.equal(lu.photo.total.resultatComptable, 70000);
  assert.equal(appels, 1, 'la lecture ne recalcule rien');
  const ko = await preparer({ s: 'fci', an: 2026 }, { photo: async () => { throw new Error('OneDrive 503'); }, lire, ecrire, maintenant: '2026-12-17T02:00:00Z' });
  assert.equal(ko.etat, 'panne');
  assert.equal((await lirePrets('fci', 2026, { lire, maintenant: Date.parse('2026-12-17T03:00:00Z') })).etat, 'panne');
});

test(`D420 : calcul préparé de plus de ${AGE_MAX_H} h = panne (robot de nuit pas passé) ; jamais préparé = null`, async () => {
  const { lire, ecrire } = memoire();
  await preparer({ s: 'lmnp', an: 2026 }, { photo: async () => lmnpOuvert(), lire, ecrire, maintenant: '2026-12-15T02:00:00Z' });
  const lu = await lirePrets('lmnp', 2026, { lire, maintenant: Date.parse('2026-12-17T08:00:00Z') });
  assert.equal(lu.etat, 'panne');
  assert.match(lu.raisons[0], /robot de nuit/);
  assert.equal(await lirePrets('perso', 2026, { lire }), null);
});

test('D420 : année close : un chiffre qui change entre deux calculs = panne, ancien calcul cité', async () => {
  const { lire, ecrire } = memoire();
  const clos = (/** @type {number} */ rc) => ({ ...lmnpOuvert(), close: true, fiscalDefinitif: { resultat: 1 }, total: { recettes: 1, charges: 1, amort: 1, resultatComptable: rc } });
  await preparer({ s: 'lmnp', an: 2025 }, { photo: async () => clos(100), lire, ecrire, maintenant: '2026-12-16T02:00:00Z' });
  assert.notEqual((await preparer({ s: 'lmnp', an: 2025 }, { photo: async () => clos(100), lire, ecrire, maintenant: '2026-12-17T02:00:00Z' })).etat, 'panne');
  const r = await preparer({ s: 'lmnp', an: 2025 }, { photo: async () => clos(200), lire, ecrire, maintenant: '2026-12-18T02:00:00Z' });
  assert.equal(r.etat, 'panne');
  assert.match(r.raisons[0], /année close 2025/);
  assert.notEqual(empreinte(clos(100)), empreinte(clos(200)));
});

test('D420 : liste préparée = location meublée, chaque société tenue, perso ; année en cours et précédente', async () => {
  const l = await listeAPreparer({ config: { SOCIETES_TENUES: [{ id: 'fci' }, { id: 'chelsy' }] }, auj: '2026-12-17' });
  assert.deepEqual(l.map((x) => `${x.s}:${x.an}`), ['lmnp:2025', 'lmnp:2026', 'fci:2025', 'fci:2026', 'chelsy:2025', 'chelsy:2026', 'perso:2025', 'perso:2026']);
});

test('D420 : chiffres_compta répond depuis le calcul préparé (état et date compris), sans photo ni copie', async () => {
  const { lireChiffresCompta } = await import('../api/_compta_chiffres.js');
  const { lire, ecrire } = memoire();
  await preparer({ s: 'lmnp', an: 2026 }, { photo: async () => lmnpOuvert(), lire, ecrire, maintenant: '2026-12-17T02:00:00Z' });
  let photo = 0;
  const r = await lireChiffresCompta({ entite: 'lmnp', an: 2026 }, {
    auj: '2026-12-17', config: { IDS_SOCIETES: ['fci'] }, lirePrets: (/** @type {string} */ s, /** @type {number} */ an) => lirePrets(s, an, { lire, maintenant: Date.parse('2026-12-17T09:00:00Z') }),
    photo: async () => { photo++; return {}; }, ce: { cleCopie: () => 'x', copieLue: async () => { photo++; return { copieAbsente: true }; } },
  });
  assert.equal(photo, 0);
  assert.equal(r.etat, 'provisoire');
  assert.equal(r.etats.tresorerie, 'sûr');
  assert.match(r.lu, /calcul préparé/);
});

test('D420 relecture : lecture illisible (pointage, versements, fiches) = panne, jamais un simple manque', () => {
  for (const t of ['Relevés pointés 3 illisibles', 'Relevés de versement illisibles', 'Fiches des pièces illisibles']) {
    const cf = cfComplet(); cf.alertes.push({ texte: t });
    assert.equal(etatPhoto('lmnp', lmnpOuvert(cf)).etat, 'panne', t);
  }
});

test('D420 relecture : année close LMNP : lignes non reprises ou registre ≠ liasse = incomplet', () => {
  const clos = { ...lmnpOuvert(), close: true, fiscalDefinitif: { resultat: 1, comptable: { ecartRegistre: 0 } } };
  assert.equal(etatPhoto('lmnp', clos).etats.resultat, 'sûr');
  assert.equal(etatPhoto('lmnp', { ...clos, lignesNonReprises: '2 lignes du registre non reprises' }).etats.resultat, 'incomplet');
  assert.equal(etatPhoto('lmnp', { ...clos, fiscalDefinitif: { resultat: 1, comptable: { ecartRegistre: 1250 } } }).etats.resultat, 'incomplet');
});

test('D420 relecture : perso : avis définitif normal = sûr ; estimation à compléter ou contrôle faux = incomplet', () => {
  assert.equal(etatPhoto('perso', { type: 'foyer', impot: { statut: 'lu', aVerifier: [{ texte: 'Chiffre définitif sur l’avis d’impôt' }] } }).etat, 'sûr');
  assert.equal(etatPhoto('perso', { type: 'foyer', impot: { statut: 'lu', aVerifier: [], controleOk: false } }).etat, 'incomplet');
  assert.equal(etatPhoto('perso', { type: 'foyer', impot: { statut: 'estime', aVerifier: [{ texte: 'Revenus financiers à compléter' }] } }).etat, 'incomplet');
});

test('D420 relecture : année close qui bouge reste en panne chaque nuit, même après une nuit en échec', async () => {
  const { lire, ecrire } = memoire();
  const clos = (/** @type {number} */ rc) => ({ ...lmnpOuvert(), close: true, fiscalDefinitif: { resultat: 1 }, total: { recettes: 1, charges: 1, amort: 1, resultatComptable: rc } });
  await preparer({ s: 'lmnp', an: 2025 }, { photo: async () => clos(100), lire, ecrire, maintenant: '2026-12-16T02:00:00Z' });
  assert.equal((await preparer({ s: 'lmnp', an: 2025 }, { photo: async () => clos(200), lire, ecrire, maintenant: '2026-12-17T02:00:00Z' })).etat, 'panne');
  assert.equal((await preparer({ s: 'lmnp', an: 2025 }, { photo: async () => clos(200), lire, ecrire, maintenant: '2026-12-18T02:00:00Z' })).etat, 'panne', '2e nuit');
  await preparer({ s: 'lmnp', an: 2025 }, { photo: async () => { throw new Error('OneDrive 503'); }, lire, ecrire, maintenant: '2026-12-19T02:00:00Z' });
  const r = await preparer({ s: 'lmnp', an: 2025 }, { photo: async () => clos(200), lire, ecrire, maintenant: '2026-12-20T02:00:00Z' });
  assert.equal(r.etat, 'panne', 'après une nuit en échec');
  assert.match(r.raisons[0], /2026-12-16/);
  assert.notEqual((await preparer({ s: 'lmnp', an: 2025 }, { photo: async () => clos(100), lire, ecrire, maintenant: '2026-12-21T02:00:00Z' })).etat, 'panne', 'revenu au chiffre arrêté');
});

test('D420 2e relecture : ancien calcul illisible = panne sans rien réécrire ; référence jamais posée par un calcul en panne', async () => {
  const { m, lire, ecrire } = memoire();
  const clos = (/** @type {number} */ rc, /** @type {any} */ plus = {}) => ({ ...lmnpOuvert(), close: true, fiscalDefinitif: { resultat: 1 }, total: { recettes: 1, charges: 1, amort: 1, resultatComptable: rc }, ...plus });
  await preparer({ s: 'lmnp', an: 2025 }, { photo: async () => clos(100), lire, ecrire, maintenant: '2026-12-16T02:00:00Z' });
  const avant = JSON.stringify(m.get(CLE('lmnp', 2025)));
  const r = await preparer({ s: 'lmnp', an: 2025 }, { photo: async () => clos(200), lire: async () => { throw new Error('Supabase 503'); }, ecrire, maintenant: '2026-12-17T02:00:00Z' });
  assert.equal(r.etat, 'panne');
  assert.equal(JSON.stringify(m.get(CLE('lmnp', 2025))), avant, 'rien réécrit');
  const { lire: l2, ecrire: e2 } = memoire();
  await preparer({ s: 'lmnp', an: 2024 }, { photo: async () => clos(0, { biensErreur: 'OneDrive 503' }), lire: l2, ecrire: e2, maintenant: '2026-12-16T02:00:00Z' });
  assert.notEqual((await preparer({ s: 'lmnp', an: 2024 }, { photo: async () => clos(100), lire: l2, ecrire: e2, maintenant: '2026-12-17T02:00:00Z' })).etat, 'panne', 'la photo en panne n’est pas la référence');
  assert.equal((await lirePrets('lmnp', 2025, { lire: async () => { throw new Error('Supabase 503'); } })).etat, 'panne');
});
