// Lot F1 FCI (D110, 14/12/2026) : trésorerie nette réelle d'une société à l'IS et résultat comptable, écrits AVANT le code (D65).
// Données : copies des vrais relevés FCI 2026 (tests/donnees/releves-fci-2026, déjà utilisées par tests/ecritures.test.js) et
// config/fci.json (balance 2025 du grand livre du cabinet, décision d'affectation 2025 signée). Montants en centimes.
// Valeurs figées relevées le 14/12/2026 par une addition directe des opérations des relevés (hors module testé) : script
// « par contrepartie » (virements internes 58, placements 50 à part), contrôlé par l'égalité avec la variation des soldes des relevés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { comptaTenue, resultatDe } from '../api/_ecritures.js';
import { tresorerieSociete, resultatSociete, anneesClosesSociete } from '../api/_compta_tresorerie_societe.js';
import { chiffresSociete } from '../api/_config.js';
import { donnee, nomsDonnees, testDonnees } from './donnees-lues.js';
import { testVraisSocietes } from './aide-reglages-prives.js';
const testD = testDonnees('releves-fci-2026/');

const DOS = 'releves-fci-2026/';
const lit = (re) => nomsDonnees(DOS).filter((n) => re.test(n)).sort().map((n) => ({ nom: n, texte: donnee(DOS + n, 'utf8') }));
const RELEVES = { '512001': lit(/^2026-/), '512200': lit(/^excedent-/), '512300': lit(/^titres-/) };
const CFG = /** @type {any} */ (chiffresSociete('fci'));
const BAL = CFG.liasse.annees['2025'].balance;
const COMPTES = CFG.releves.comptes.map((/** @type {any} */ c) => c.compte);
let tenue = null;
const T = async () => (tenue ||= await comptaTenue('fci', 2026, { releves: RELEVES }));
const treso = async (auj = '2026-11-05') => tresorerieSociete({ an: 2026, aujourdhui: auj, tenue: await T(), comptes: COMPTES, balancePrec: BAL });

// Figé le 14/12/2026 (fin octobre = dernier mois clos au 05/11/2026) : trésorerie nette par mois, janvier à octobre
const MOIS = [-660405, -608170, -215643, -558748, 787389, 540130, -284331, -346013, -74389, -447786];
const TOTAL = { entrees: 2811412, sorties: 4679378, reste: -1867966 };

testD('F1 (1) : trésorerie 2026 sur les vrais relevés FCI = valeurs figées, mois par mois et au total', async () => {
  const t = await treso();
  assert.equal(t.dernierMoisClos, 10);
  assert.deepEqual(t.mois.map((m) => m.reste), MOIS);
  assert.deepEqual({ entrees: t.total.entrees, sorties: t.total.sorties, reste: t.total.reste }, TOTAL);
  assert.equal(t.mois.reduce((a, m) => a + m.reste, 0), t.total.reste, 'total = somme des mois');
  assert.equal(t.total.entrees - t.total.sorties, t.total.reste);
});

testD('F1 (1) : trésorerie + placements + virements internes = variation des soldes des relevés, au centime', async () => {
  const t = await treso();
  const dep = (c) => Math.round(BAL.find((x) => x.num === c).solde * 100);
  const variation = (await T()).releves.comptes.reduce((a, c) => a + Math.round(c.solde * 100) - dep(c.compte), 0);
  assert.equal(t.total.reste + t.placements.net + t.internes.net, variation);
  assert.equal(t.controle.egal, true);
  // placements (titres) à part, jamais comptés : achat 12 698,08 €, vente 13 269,04 € (relevé du compte titres de janvier)
  assert.deepEqual([t.placements.achats, t.placements.ventes, t.placements.net], [1269808, 1326904, 57096]);
  assert.equal(t.internes.net, 19700); // virements vers le compte excédent dont le relevé n'est pas lu (mai à octobre)
});

testD('F1 (1) : compte lu moins loin que le dernier mois clos = « incomplet », jamais 0 ; compte lu en entier = complet', async () => {
  const t = await treso();
  const c = Object.fromEntries(t.comptes.map((x) => [x.compte, x]));
  assert.equal(c['512001'].complet, true);
  assert.equal(c['512200'].complet, false); assert.equal(c['512200'].jusquau, '2026-04-30');
  assert.equal(c['512300'].complet, false);
  assert.equal(t.total.complet, false);
  assert.deepEqual(t.mois.map((m) => m.complet), [true, ...Array(9).fill(false)], 'titres lus jusqu’en janvier seulement : janvier seul complet');
  assert.ok(t.alertes.some((a) => /512200/.test(a.texte) && /mai à octobre/.test(a.texte)), 'mois à déposer dits');
  // relevé du compte courant non lu (OneDrive) : dit, chiffres null, jamais 0
  const n = tresorerieSociete({ an: 2026, aujourdhui: '2026-11-05', tenue: null, comptes: COMPTES, balancePrec: BAL });
  assert.equal(n.total.reste, null); assert.equal(n.total.complet, false); assert.ok(n.alertes.length);
});

testD('F1 (2) : somme des familles = sorties ; (3) aucune ligne d’estimation (EST) dans la trésorerie', async () => {
  const t = await treso();
  assert.equal(t.total.familles.reduce((a, f) => a + f.montant, 0), t.total.sorties);
  const F = Object.fromEntries(t.total.familles.map((f) => [f.cle, f.montant]));
  assert.deepEqual(F, { 16: 378633, 44: 39500, 45: 1200000, 61: 577800, 62: 475269, 64: 2007567, 66: 609 });
  assert.ok(t.total.familles.every((f) => f.nom && !/^\d+$/.test(f.nom)), 'libellé du plan comptable, lu en config');
  assert.ok(t.lignes.every((l) => l.journal !== 'EST'));
  // chaque ligne : date, libellé, montant signé, compte, famille et pièce (relevé) ; leur somme = le total
  assert.equal(t.lignes.filter((l) => l.m >= 1 && l.m <= 10).reduce((a, l) => a + l.montant, 0), t.total.reste);
  assert.ok(t.lignes.every((l) => l.date && l.libelle && l.banque && l.source));
});

testD('F1 (5) : année en paramètre : 2027 sans relevés = incomplet, rien à 0 ; 2026 avant fin janvier = aucun mois fini', async () => {
  const v = tresorerieSociete({ an: 2027, aujourdhui: '2027-03-10', tenue: null, comptes: COMPTES, balancePrec: null });
  assert.equal(v.dernierMoisClos, 2); assert.equal(v.total.reste, null); assert.equal(v.total.complet, false);
  assert.ok(v.mois.every((m) => m.reste === null));
  const j = tresorerieSociete({ an: 2026, aujourdhui: '2026-01-20', tenue: await T(), comptes: COMPTES, balancePrec: BAL });
  assert.equal(j.dernierMoisClos, 0); assert.deepEqual(j.mois, []);
});

testVraisSocietes('F1 (4) : 2025 close = résultat LU (décision signée), égal au grand livre au centime ; jamais recalculé', () => {
  const r = resultatSociete({ an: 2025, cfg: CFG });
  assert.equal(r.lu, true); assert.equal(r.provisoire, false);
  assert.equal(r.resultat, -4142175, 'perte de 41 421,75 €');
  assert.equal(r.resultat, Math.round(CFG.approbation.decisionsLues['2025'].resultat * 100));
  assert.equal(-resultatDe(BAL), r.resultat, 'balance du grand livre du cabinet');
  assert.equal(r.controle.egal, true);
  assert.match(r.source, /affectation/i);
  assert.equal(r.fiscal.resultat, -3182500); // liasse 2033-B case 360 (config/fci.json › annee2025.fiscal)
  // charges par famille lues dans la balance (année entière)
  assert.deepEqual(Object.fromEntries(r.familles.map((f) => [f.cle, f.montant])), { 60: 1440313, 61: 980133, 62: 1173476, 63: 435300, 64: 2591590, 65: 9000, 66: 68139, 67: 180000, 68: 2778963 });
  assert.deepEqual(anneesClosesSociete(CFG), { 2025: true });
  // décision signée différente du grand livre : « à vérifier », jamais l'un pris pour l'autre en silence
  const faux = { ...CFG, approbation: { decisionsLues: { 2025: { ...CFG.approbation.decisionsLues['2025'], resultat: -41000 } } } };
  const rf = resultatSociete({ an: 2025, cfg: faux });
  assert.equal(rf.controle.egal, false); assert.ok(rf.aVerifier.some((x) => /grand livre/.test(x.texte)));
});

testD('F1 : 2026 = résultat des écritures tirées des relevés + reprise de la coupure 2025 (F4), PROVISOIRE ; estimations et plus-value supposée à part', async () => {
  const t = await T();
  const r = resultatSociete({ an: 2026, cfg: CFG, tenue: t, estimations: [{ compte: '681120', lib: 'Dotations', montant: 11500 }] });
  // MOYEN 3 (relecture F1+F4) : plus-value supposée non passée = statut « à vérifier », raison dite
  assert.equal(r.lu, false); assert.equal(r.provisoire, true); assert.equal(r.statut, 'à vérifier');
  assert.ok(r.raisons.some((x) => /plus-value/i.test(x)));
  // relevés + extournes du 01/01 (D111), estimations EST et plus-value supposée (570,96 €) non comptées (détail : tests/coupure-extournes.test.js)
  assert.equal(r.resultat, -3014953);
  assert.equal(r.resultat, r.produits - r.charges);
  assert.ok(!r.aVerifier.some((x) => /fin 2025/.test(x.texte)), 'coupure 2025 reprise au 1er janvier (grand livre lu)');
  assert.ok(r.aVerifier.some((x) => /estimation/i.test(x.texte) && /115,00/.test(x.detail)));
  assert.ok(r.aVerifier.some((x) => /Plus-value sur titres non comptée/.test(x.texte)), 'plus-value supposée : à vérifier, non comptée');
  // sans reprise rendue par la compta tenue : chaque compte de coupure lu dans la balance reste « pas repris », statut « à vérifier »
  const s = resultatSociete({ an: 2026, cfg: CFG, tenue: { ...t, coupure: undefined } });
  assert.equal(s.statut, 'à vérifier'); assert.ok(s.aVerifier.some((x) => /fin 2025/.test(x.texte) && /486000/.test(x.detail) && /7 801,00/.test(x.detail)));
  // MOYEN 2 : date = relevés lus jusqu'au plus tôt des comptes (512300 au 31/01), une seule source : tenue.releves.jusquau
  assert.equal(r.jusquau, '2026-01-31'); assert.equal(r.jusquau, t.releves.jusquau);
  // sans écritures (année future, relevés non lus) : rien, jamais 0
  const v = resultatSociete({ an: 2027, cfg: CFG, tenue: null });
  assert.equal(v.resultat, null); assert.ok(v.aVerifier.length);
});

// (6) écran : champ absent → « à vérifier » ; même composant que la location meublée (duo, liste, En détail)
const require = createRequire(import.meta.url);
require('../public/compta-ui.js'); require('../public/compta-agenda.js'); require('../public/compta-papiers.js');
require('../public/compta-bilan.js'); require('../public/compta-accueil.js'); require('../public/compta-fiches.js');
const ui = globalThis.ComptaUI, V = globalThis.ComptaVues;
const ENT = { id: 'x', nom: 'Société X', type: 'societeIS' };
const photoSoc = async () => ({ type: 'societeIS', an: 2026, agenda: 'ok', rdv: [], calendrier: [], tresorerie: await treso(), resultat: resultatSociete({ an: 2026, cfg: CFG, tenue: await T() }), n1: { an: 2025, resultat: resultatSociete({ an: 2025, cfg: CFG }) } });

testD('F1 (6) : Résultats société : duo, liste par compte bancaire, En détail ; montants = boutons vers une fiche connue', async () => {
  const h = V.bilan(ENT, { _photo: await photoSoc() }, ui);
  assert.match(h, /cf-duo/); assert.match(h, /Trésorerie nette/); assert.match(h, /Résultat comptable/);
  // MOYEN 3 (relecture F1+F4) puis D115 (F5, A1-A3, A5) : « provisoire » seul ; les raisons dans un seul dépliant (nombre = nombre de raisons)
  assert.match(h, />provisoire</); assert.doesNotMatch(h, /provisoire, à vérifier/); assert.match(h, /cf-afaire"><summary class="s">\d+ points? à vérifier<\/summary>[^]*Plus-value sur les titres : pas encore comptée/);
  assert.doesNotMatch(h.split('cf-compta')[1].split('cf-pli')[0], /471000|\(s\)|compte lu le moins loin\)/, 'D115 : ni numéro de compte, ni « (s) », ni phrase technique sous le chiffre');
  const hp = V.bilan(ENT, { _photo: { ...(await photoSoc()), resultat: resultatSociete({ an: 2026, cfg: CFG, tenue: { ...(await T()), supposees: [], points: [] }, controle: { egal: true } }) } }, ui);
  assert.match(hp, />provisoire</, 'coupure 2025 reprise, rien de supposé : « provisoire » seul (D111)'); assert.doesNotMatch(hp, /Plus-value sur les titres/);
  assert.match(h, /dont reprise des écritures de fin 2025/); assert.doesNotMatch(h, /fin 2025 reprise/, 'D116 (A-1) : dit seulement dans « Comment c’est calculé »');
  assert.match(h, /2025 comprend les écritures de clôture du cabinet/, 'FAIBLE 6 : comparaison honnête');
  assert.doesNotMatch(h, /hors écritures de fin d’année/);
  assert.match(h, /il ne contrôle pas le classement des lignes/, 'MOYEN 3 : ce que vérifie le contrôle');
  const p0 = await photoSoc();
  const hv = V.bilan(ENT, { _photo: { ...p0, resultat: resultatSociete({ an: 2026, cfg: CFG, tenue: { ...(await T()), coupure: undefined } }) } }, ui);
  assert.match(hv, /points? à vérifier/); assert.match(hv, /pas toutes reprises/);
  assert.match(V.fiche(ui, p0, { chiffre: 'soc.resultat' }), /Reprise au 1er janvier des écritures de fin 2025/);
  assert.doesNotMatch(V.FICHES['soc.reste'].quoi, /gagné ou dépensé/); assert.match(V.FICHES['soc.reste'].quoi, /entré moins l’argent sorti/);
  assert.match(h, /Comptes bancaires/); assert.match(h, /512001/); // D115 (R1, R6) : numéro gardé en petit sous le nom
  for (const t of ['En détail', 'Argent sorti, par famille', 'Comparé à 2025', 'Mois après mois', '<summary class="s">Sources</summary>']) assert.ok(h.includes(t), t);
  assert.match(h, /<details class="card cf-sec" open><summary><span class="t">Argent sorti, par famille<\/span><span class="s">total · /, "D116 : ouvert ; D117 (R-1) : titre « Argent sorti, par famille »");
  assert.doesNotMatch(h, /Familles = comptes/, "D117 (R-2) : note retirée");
  assert.doesNotMatch(h, /toutes les sorties/);
  assert.match(h, /Placements, non comptés/);
  assert.doesNotMatch(h, /appartement|Loyers encaissés|location meublée/i);
  assert.match(h, new RegExp(ui.eur(41421.75).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'perte 2025 lue, dans la comparaison');
  const cles = [...h.matchAll(/data-chiffre="([^"]+)"/g)].map((x) => x[1]);
  for (const k of ['soc.reste', 'soc.compte', 'soc.famille', 'soc.mois', 'soc.resultat']) assert.ok(cles.includes(k), `bouton ${k}`);
  for (const k of new Set(cles)) { const f = V.FICHES[k]; assert.ok(f && f.titre && f.formule && f.source, `fiche pour ${k}`); }
  const fi = V.fiche(ui, await photoSoc(), { chiffre: 'soc.famille', famille: '64' });
  assert.match(fi, /somme des lignes = le chiffre affiché/);
});

testD('F1 (6) : Accueil société au modèle location meublée ; 2025 lu ; champ absent = « à vérifier », jamais 0', async () => {
  const d = { annee: 2026, total: { ok: 10, manque: 2 }, banque: { aJustifier: 3 } };
  const h = V.accueil(ENT, { ...d, _photo: await photoSoc() }, ui);
  assert.match(h, /cf-duo/); assert.match(h, /Voir le détail par compte bancaire/); assert.match(h, /Préparation du bilan 2026/); assert.match(h, /Prochaines échéances/);
  const c = V.accueil(ENT, { ...d, _photo: { type: 'societeIS', an: 2025, close: true, agenda: 'ok', rdv: [], tresorerie: tresorerieSociete({ an: 2025, aujourdhui: '2026-12-14', tenue: null, comptes: COMPTES, balancePrec: null }), resultat: resultatSociete({ an: 2025, cfg: CFG }) } }, ui);
  assert.match(c, new RegExp('−' + ui.eur(41421.75).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.match(c, /décision/);
  const vide = V.accueil(ENT, { ...d, _photo: { type: 'societeIS', an: 2026, agenda: 'ok', rdv: [] } }, ui);
  assert.match(vide, /à vérifier/); assert.doesNotMatch(vide, /0,00 €/);
  const r = V.bilan(ENT, { _photo: { type: 'societeIS', an: 2026 } }, ui);
  assert.match(r, /à vérifier/); assert.doesNotMatch(r, /0,00 €/);
});

testD('F1 : photo() d’une société (type lu en config) : relevés lus, échéances et rendez-vous, copie gardée ; 2025 close sans relecture', async () => {
  const { photo, typeEntite } = await import('../api/_compta_etat.js');
  assert.equal(await typeEntite('fci'), 'societeIS'); assert.equal(await typeEntite('lmnp'), 'location'); assert.equal(await typeEntite('perso'), 'foyer'); // D123 (lot P1) : perso a désormais son type lu en config
  assert.equal(await typeEntite('chelsy'), 'societeIS', 'FAIBLE 12 : Chelsy Invest suit le même écran sans recoder (type lu en config)');
  const gardes = [];
  const ce = { cleCopie: (...a) => a.join(':'), copieLue: async () => ({ copieAbsente: true }), copieGardee: async (_c, o) => gardes.push(o) };
  let lus = 0;
  const deps = { ce, at: 'jeton', auj: '2026-11-05', releves: async () => { lus++; return RELEVES; }, rendezVous: async () => ({ agenda: 'ok', evenements: [] }) };
  const o = await photo('fci', new URLSearchParams('an=2026'), null, deps);
  assert.equal(o.type, 'societeIS'); assert.equal(o.close, false); assert.equal(lus, 1);
  assert.equal(o.tresorerie.total.reste, TOTAL.reste);
  assert.equal(o.resultat.provisoire, true); assert.ok(o.resultat.aVerifier.some((x) => /estimation/i.test(x.texte)), 'lignes EST de la compta tenue dites à part');
  assert.equal(o.n1.resultat.resultat, -4142175);
  assert.ok(Array.isArray(o.calendrier)); assert.equal(gardes.length, 1);
  const c = await photo('fci', new URLSearchParams('an=2025'), null, { ...deps, ce: { ...ce, copieGardee: async () => {} } });
  assert.equal(c.close, true); assert.equal(lus, 1, 'année close : relevés pas relus');
  assert.equal(c.resultat.resultat, -4142175); assert.equal(c.tresorerie.total.reste, null);
  // FAIBLE 7 : année close : « trésorerie non recalculée », jamais « relevés à déposer »
  assert.ok(c.tresorerie.alertes.some((a) => /Année close : trésorerie 2025 non recalculée/.test(a.texte)));
  assert.ok(!c.tresorerie.alertes.some((a) => /pas lus|déposer/.test(a.texte + a.detail)));
  // OneDrive indisponible : dit, rien gardé, jamais 0
  const g2 = [];
  const n = await photo('fci', new URLSearchParams('an=2026'), null, { ...deps, at: null, ce: { ...ce, copieGardee: async (_c, x) => g2.push(x) } });
  assert.match(n.photoErreur, /OneDrive/); assert.equal(n.tresorerie.total.reste, null); assert.equal(g2.length, 0);
});

test('Prod 14/12 : ventes d’actions du compte-titres FCI classées en placements (503000), pas « à classer » ni entrée d’argent', async () => {
  const { classerOperations } = await import('../api/_releves.js');
  const c = CFG.releves.comptes.find((x) => x.compte === '512300');
  const ops = ['Vente Bnp Paribas Actions A', 'Vente Totalenergies Se'].map((libelle) => ({ date: '2026-05-06', libelle, montant: 100, sens: 'credit' }));
  const r = classerOperations(ops, c.regles, { banque: '512300' });
  assert.equal(r.aClasser.length, 0);
  assert.deepEqual(r.operations.map((o) => [o.debit, o.credit]), [['512300', '503000'], ['512300', '503000']]);
  const achat = classerOperations([{ date: '2026-05-06', libelle: 'Vente Totalenergies Se', montant: 100, sens: 'debit' }], c.regles, { banque: '512300' });
  assert.equal(achat.aClasser.length, 1, 'règle de vente seulement au crédit');
});
