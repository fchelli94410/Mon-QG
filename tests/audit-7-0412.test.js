// Audit 7 du 05/12/2026 : un écran qui affiche un résultat porte TOUS les signaux de doute du moteur.
//  M2. Écarts avec la base commune (coherence, règle zéro écart) : jusqu'ici lus par « Les chiffres » seulement.
//      vue=impot les transmet (projeter), fiable passe à false, bandeau ORANGE « vérifier avant de déclarer » sur
//      Impôt / Déclaration / Tout (pas rouge : en cours d'année un écart partiel peut être normal).
//      Année close : écarts avec la liasse Fideliance déjà expliqués (ecarts_fec_info) = note grise, jamais rouge.
//  M3. Carte FCI / Chelsy / Perso de « Mes comptes » : une correction des chiffres communs écartée (ignorees) est dite.
//  m3. Carte LMNP : la ligne « Résultat 2025 » porte les erreurs du registre 2025.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { testVraisLmnp } from './aide-reglages-prives.js';
const { calculerChiffres, projeter } = await import('../api/_lmnp.js');
const { autocontroleChiffres } = await import('../api/_autocontrole.js');
const { controleCommun, fusion, BASE } = await import('../api/_commun.js');
const { etatFci } = await import('../api/_fci.js');

const front = fs.readFileSync(new URL('../public/lmnp.js', import.meta.url), 'utf8');
const bloc = front.slice(front.indexOf('  const nonFiable'), front.indexOf("  // Avertissement : reports de l'année passée"));
const { nonFiable, bandeauNePasDeclarer, alerteCommun } = new Function('esc', bloc + 'return { nonFiable, bandeauNePasDeclarer, alerteCommun };')((x) => String(x));
const corps = (nom) => front.slice(front.indexOf(`function ${nom}(`), front.indexOf('\n  }\n', front.indexOf(`function ${nom}(`)));
const zeros = (ch) => Object.fromEntries(ch.biens.map((b) => [b.nom, { recettes: 0, charges: 0 }]));
const complet = (ch, an) => { const ac = autocontroleChiffres(ch); return { ...ch, coherence: controleCommun(ch, BASE, an), autocontrole: { ok: ac.anomalies.length === 0, anomalies: ac.anomalies } }; };

// 2026 : intérêts LCL à 50 € dans le registre, la base commune en attend 99,04 € → écart sans cause écrite
const ch26 = calculerChiffres({ an: 2026, amortissements: [], reports: [],
  charges: [{ Date: '2026-03-05', Bien: 'Montévrain', 'Catégorie': 'Intérêts d\'emprunt', Fournisseur: 'LCL', Objet: 'Intérêts prêt LCL', 'Montant TTC': 50, 'Déductible': 50, Traitement: 'Charge', Remarque: '' }],
  recettes: [{ Bien: 'Montévrain', Date: '2026-03-01', Source: 'Airbnb', Objet: 'mars', Montant: 900, 'Compté': 'Oui' }] });
const d26 = complet(ch26, 2026);

test('M2 : vue=impot transmet coherence ; un écart non expliqué rend la projection non fiable', () => {
  assert.deepEqual(ch26.erreurs, []);
  assert.ok(d26.coherence.some((x) => !x.ok));
  const p = projeter(d26, { plus: zeros(ch26) });
  assert.deepEqual(p.coherence, d26.coherence);
  assert.equal(p.fiable, false);
  // sans écart : fiable
  assert.equal(projeter({ ...d26, coherence: d26.coherence.map((x) => ({ ...x, ok: true })) }, { plus: zeros(ch26) }).fiable, true);
  // la route vue=impot renvoie tout projeter (coherence comprise) avec l'autocontrôle (ecarts_fec_info) des chiffres
  const home = fs.readFileSync(new URL('../api/home.js', import.meta.url), 'utf8');
  assert.match(home, /\.\.\.projeter\(ch, \{ tmi: q\.get\('tmi'\), plus \}\)/);
  assert.match(fs.readFileSync(new URL('../api/_lmnp.js', import.meta.url), 'utf8'), /erreurs, autocontrole, coherence, fiable: [^\n]*!coherence\.some\(\(x\) => !x\.ok\)/);
});

test('M2 : écran — écart de cohérence = bandeau orange « vérifier avant de déclarer », pas le rouge', () => {
  assert.equal(nonFiable(d26), true);
  assert.equal(bandeauNePasDeclarer(d26), '', 'pas de bandeau rouge pour un écart de cohérence seul');
  const h = alerteCommun(d26.coherence, d26.autocontrole);
  assert.match(h, /bloc alerte/);
  assert.match(h, /Écart avec la base commune : [\d\s ,]+ € — vérifier avant de déclarer/);
  assert.match(h, /Intérêts du prêt LCL/);
  assert.equal(alerteCommun([], { ok: true }), '');
  // les trois écrans qui affichent un résultat le montrent (Les chiffres l'avait déjà avec blocCoherence)
  for (const v of ['vueImpot', 'vueDeclaration', 'vueTout']) assert.match(corps(v), /alerteCommun\(c\.coherence, c\.autocontrole\)/, v);
  assert.match(corps('vueChiffres'), /blocCoherence\(c\)/);
  assert.match(corps('vueImpot'), /const ko = bloquant\(c\), doute = ko \|\| nonFiable\(c\) \|\| c\.fiable === false/);
  assert.match(corps('vueImpot'), /vérifier avant de déclarer/);
  assert.match(corps('vueDeclaration'), /écart avec la base commune : vérifier/);
});

testVraisLmnp('M2 : cas réel 2025 (année close) — écarts expliqués = note grise, aucun rouge, aucun orange', () => {
  const L = (o, cat, m, f = 'LCL') => ({ Date: '2025-06-05', Bien: 'Montévrain', 'Catégorie': cat, Fournisseur: f, Objet: o, 'Montant TTC': m, 'Déductible': m, Traitement: 'Charge', Remarque: '' });
  const ch = calculerChiffres({ an: 2025, amortissements: [], reports: [],
    charges: [L('Intérêts prêt LCL', 'Intérêts d\'emprunt', 1103.56), L('Assurance prêt LCL', 'Assurance emprunteur', 359.28), L('Charges copropriété', 'Copropriété', 1088.14, 'Syndic')],
    recettes: [{ Bien: 'Saint-Maurice', Date: '2025-03-01', Source: 'FCI', Objet: 'loyer bureau FCI', Montant: 9588, 'Compté': 'Oui' }, { Bien: 'Saint-Maurice', Date: '2025-03-01', Source: 'Chelsy Invest', Objet: 'loyer bureau', Montant: 2988, 'Compté': 'Oui' }] });
  const d = complet(ch, 2025);
  // les trois écarts Montévrain de config/commun.json (ecartsExpliques) : ok avec leur cause
  assert.deepEqual(d.coherence.filter((x) => x.ecart).map((x) => [x.ecart, x.ok, !!x.cause]), [[-101575, true, true], [3143, true, true], [17157, true, true]]);
  d.autocontrole = { ...d.autocontrole, ecarts_fec_info: [{ code: 'fec_ecart_outil', detail: 'Charges : FEC 1 885,26 € / outil 3 135,06 €' }], cause: 'Année close : la liasse déposée par Fideliance (FEC) fait foi.' }; // inventé
  assert.deepEqual(ch.erreurs, []);
  assert.equal(d.autocontrole.ok, true);
  assert.equal(nonFiable(d), false);
  assert.equal(bandeauNePasDeclarer(d), '');
  assert.equal(projeter(d, { plus: zeros(ch) }).fiable, true);
  const h = alerteCommun(d.coherence, d.autocontrole);
  assert.doesNotMatch(h, /bloc alerte|⛔|c0392b/);
  assert.match(h, /Écarts avec la liasse du cabinet expliqués : Charges : FEC 1 885,26 €/); // inventé
  assert.match(h, /Intérêts du prêt LCL \(part du studio\) : écart -1\s015,75\s€/);
});

// La page « Mes comptes » exécutée dans un bac à sable, réponses d'API simulées
async function cartes(rep) {
  const app = { innerHTML: '', querySelector: () => null, querySelectorAll: () => [] };
  const ctx = { document: { getElementById: () => app }, window: { QG_lisible: (m) => m }, fetch: async (u) => ({ status: 200, ok: true, json: async () => rep(u) }), console, Date, URL, setTimeout };
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../public/reglages.js', import.meta.url), 'utf8'), ctx); vm.runInContext(fs.readFileSync(new URL('../public/comptes.js', import.meta.url), 'utf8'), ctx);
  await new Promise((r) => setTimeout(r, 100));
  const carte = (titre) => { const i = app.innerHTML.indexOf(`<h2>${titre}</h2>`); return app.innerHTML.slice(i, app.innerHTML.indexOf('</article>', i)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '); };
  return carte;
}

test('M3 : carte FCI — une correction des chiffres communs écartée (« 6.392 ») est signalée, comme sur /fci', async () => {
  const ignorees = []; const base = fusion(BASE, { 'flux.loyer_bureau_sm_fci.annees.2026': { valeur: '6.392' } }, ignorees);
  assert.equal(ignorees.length, 1);
  const fci = { ...etatFci(base), ignorees };
  const carte = await cartes((u) => u.startsWith('/api/home?op=fci') ? fci : u.startsWith('/api/lmnp?vue') ? { absent: true, an: 2026 } : { erreur: 'x' });
  assert.match(carte('FCI'), /⚠ Correction ignorée \(montant illisible\) 6\.392/);
  // sans correction écartée : pas d'avertissement
  const propre = await cartes((u) => u.startsWith('/api/home?op=fci') ? etatFci(BASE) : { erreur: 'x' });
  assert.doesNotMatch(propre('FCI'), /Correction ignorée/);
});

test('m3 : carte LMNP — la ligne « Résultat » de l\'année d\'avant porte les erreurs de son registre', async () => {
  const AN = new Date().getFullYear();
  const juste = { an: AN, total: { avantAmort: 100000, recettes: 200000 }, fiscal: { imposable: 0 }, erreurs: [], autocontrole: { ok: true, anomalies: [] }, coherence: [] };
  const faux = { ...juste, an: AN - 1, erreurs: ['Recettes ligne 3 : montant illisible'] };
  const rep = (prec) => (u) => u === '/api/lmnp?vue=chiffres&an=' + AN ? juste : u === '/api/lmnp?vue=chiffres&an=' + (AN - 1) ? prec : { erreur: 'x' };
  const lmnp = (await cartes(rep(faux)))('Locations meublées');
  assert.match(lmnp, new RegExp(`Résultat ${AN - 1} : ⚠ Registre en erreur ne pas déclarer`));
  assert.doesNotMatch(lmnp, new RegExp(`Résultat ${AN} : ⚠`));
  // autocontrôle KO de l'année d'avant : même avertissement ; écart de cohérence : « à vérifier »
  assert.match((await cartes(rep({ ...juste, autocontrole: { ok: false, anomalies: [{ code: 'x' }] } })))('Locations meublées'), /Registre en erreur/);
  assert.match((await cartes(rep({ ...juste, coherence: [{ ok: false, ecart: 100 }] })))('Locations meublées'), /Écart avec la base commune à vérifier/);
  // registre de l'année d'avant juste : rien
  assert.doesNotMatch((await cartes(rep(juste)))('Locations meublées'), /⚠/);
  // l'année en cours en écart de cohérence : la carte le dit aussi
  assert.match((await cartes((u) => u.startsWith('/api/lmnp?vue=chiffres&an=' + AN) ? { ...juste, coherence: [{ ok: false }] } : { erreur: 'x' }))('Locations meublées'), /⚠ Écart avec la base commune à vérifier/);
});
