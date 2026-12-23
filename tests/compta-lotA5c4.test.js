// Lot A5c4 (22/12/2026, action 61) : recettes du statut lues chez les plateformes et les gérants, revenus d'activité recoupés avec
// la déclaration. Cas réels de docs/lancements/LOT-A5c4.json, données INVENTÉES (dépôt public). Montants en centimes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { recettesA2, sourcesRecettes, activiteDeclaree } from '../compta/faits/statut-recettes.js';
import { statutLoueur, jeuStatutBic } from '../compta/faits/statut-bic.js';
import { jugerStatut } from '../api/_compta_faits_statut.js';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';

const json = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../config/${f}`, import.meta.url), 'utf8'));
const AN = 2025, REGLE = json('fiscalite.json').statutLoueurMeuble, HORS = REGLE.horsRecettes, LE = new Date('2026-01-02T00:00:00Z');
const SOURCES = [
  { id: 'ex1', plateforme: true, faits: { type: 'plateforme' } }, { id: 'ex2', plateforme: true, faits: { type: 'plateforme' } },
  { id: 'fact-pf', plateforme: true, faits: { type: 'facture' } }, { id: 'conc', faits: { type: 'facture' } },
  { id: 'ger', faits: { type: 'gerant', sections: { recette: '^R' } } }, { id: 'virements', faits: { type: 'gerant', sections: { lots: '^L' } } },
];
const j = (/** @type {any[]} */ lignes, /** @type {any} */ plus = {}) => ({ cle: `jeu:${lignes.length}`, valeur: { lignes, ...plus } });
const a2 = (/** @type {any} */ jeux) => /** @type {any} */ (recettesA2(SOURCES, jeux, HORS));
const loyer = (/** @type {number} */ montant, /** @type {any} */ x = {}) => ({ bien: 'g1', classe: 'recette', sens: 'credit', montant, controlee: true, libelle: 'Loyer', ...x });
const total = (/** @type {any[]} */ lignes) => a2({ ger: j(lignes) }).total;

test('sources : le récapitulatif des virements d\'un gérant n\'est jamais une recette ; réglage réel : au moins une plateforme, une facture et un gérant', () => {
  assert.deepEqual(sourcesRecettes(SOURCES).map((s) => s.id), ['ex1', 'ex2', 'fact-pf', 'conc', 'ger']);
  assert.equal(a2({ ex1: j([{ bien: 'b', brut: 100 }]), virements: j([loyer(999)]) }).total, 100);
  const vraies = sourcesRecettes(json('intermediaires.json').sources);
  for (const t of ['plateforme', 'facture', 'gerant']) assert.ok(vraies.some((s) => /** @type {any} */ (s.faits).type === t), t);
  assert.ok(vraies.length < json('intermediaires.json').sources.length);
});

test('par bien : les plateformes s\'additionnent, puis le plus grand avec la conciergerie, jamais la somme', () => {
  const pf = { ex1: j([{ bien: 'b', brut: 700 }]), ex2: j([{ bien: 'b', brut: 300 }]), 'fact-pf': j([{ bien: 'b', montant: 50, montants: { ttc: 9999, commission: 9999 } }]) };
  const r = a2({ ...pf, conc: j([{ bien: 'b', montant: 900 }, { bien: 'c', montant: 40 }]) });
  assert.deepEqual(r.biens, [{ bien: 'b', total: 1050, retenu: ['plateformes'], lus: [{ source: 'ex1', centimes: 700 }, { source: 'ex2', centimes: 300 }, { source: 'fact-pf', centimes: 50 }, { source: 'conc', centimes: 900 }] }, { bien: 'c', total: 40, retenu: ['conc'], lus: [{ source: 'conc', centimes: 40 }] }]); assert.equal(r.minimum, true); assert.equal(r.total, 1090);
  const c = a2({ ...pf, conc: j([{ bien: 'b', montant: 2000 }]) }).biens[0]; assert.equal(c.total, 2000); assert.deepEqual(c.retenu, ['conc']);
  assert.deepEqual(r.manquantes, ['ger']);
});

test('gérant : crédits moins débits des lignes de recette contrôlées ; autres classes jamais comptées', () => {
  assert.equal(total([loyer(1000), loyer(200, { libelle: 'Charges refacturées' }), loyer(150, { sens: 'debit', libelle: 'Honoraires' }), loyer(5000, { classe: 'versement' }), loyer(700, { sens: 'detail' })]), 1050);
  const r = a2({ ger: j([loyer(1000), loyer(300, { controlee: false }), loyer(/** @type {any} */ ('12,5'))]) }); assert.equal(r.total, 1000); assert.equal(r.illisibles, 2);
});

test('gérant : dépôt de garantie retiré, au crédit comme caché dans le total de la période ; compté à part', () => {
  for (const libelle of ['Dépôt de garantie', 'DEPOT DE GARANTIE', 'Dépôt garantie', 'D.G. locataire', 'Restitution DG', 'Caution']) {
    const r = a2({ ger: j([loyer(1000), loyer(800, { libelle })]) }); assert.equal(r.total, 1000, libelle); assert.equal(r.hors_recettes, 1);
    assert.equal(total([loyer(1800, { libelle: 'Total période' }), loyer(800, { libelle, sens: 'detail' })]), 1000, libelle);
  }
  // « Pour mémoire » : détail du règlement du locataire, retiré une fois ; même mot dans une autre section : sans effet
  assert.equal(total([loyer(1800), loyer(800, { libelle: 'Dépôt de garantie', classe: 'memoire', sens: 'memoire' })]), 1000);
  for (const sens of ['memoire', 'detail', 'credit']) assert.equal(total([loyer(1000), loyer(800, { libelle: 'Dépôt de garantie', classe: 'compte', sens })]), 1000, sens);
  assert.equal(total([loyer(500, { libelle: 'Loyer budget' })]), 500);
  assert.equal(total([loyer(10, { sens: 'debit' })]), 0, 'jamais une recette négative');
});

test('Airbnb : indemnité positive non comptée, régularisation négative déduite, réservation comptée', () => {
  const config = { types: { R: { frais: true }, V: { frais: false } } };
  const r = a2({ ex1: j([{ bien: 'b', brut: 1000, type: 'R' }, { bien: 'b', brut: 400, type: 'V' }, { bien: 'b', brut: -100, type: 'V' }], { config }) });
  assert.equal(r.total, 900); assert.equal(r.illisibles, 0);
});

test('jeu absent ou illisible : compté 0 et nommé ; aucun jeu = inconnu, jamais 0', () => {
  const r = a2({ ex1: j([{ bien: 'b', brut: 100 }, { bien: 'b', brut: null }, { bien: null, brut: 5 }, null]), ex2: { cle: 'k', valeur: {} }, ger: null });
  assert.equal(r.total, 100); assert.equal(r.illisibles, 3); assert.deepEqual(r.sources_illisibles, ['ex1']); assert.deepEqual(r.manquantes, ['ex2', 'fact-pf', 'conc', 'ger']); assert.deepEqual(r.sources, [{ id: 'ex1', jeu: 'jeu:4' }]);
  assert.equal(a2({}), null);
});

const regle2 = { declarants: REGLE.declarants, deduction: json('fiscalite.json').deduction10.taux * 100 };
const dec = (/** @type {any} */ cases, /** @type {any} */ x = {}) => ({ cases, fois: Object.fromEntries(Object.keys(cases).map((k) => [k, 1])), illisibles: [], eco: [], ...x });

test('revenus d\'activité : salaires et gérance moins 10 % par déclarant = net de l\'avis à 1 € par déclarant, sinon inconnu', () => {
  const a = (/** @type {any} */ d, /** @type {number | null} */ net) => activiteDeclaree(d, net, regle2);
  assert.deepEqual(a(dec({ '1AJ': 100000, '1GB': 200000 }), 270000), { brut: 300000, net: 270000, cases: ['1AJ', '1GB'] });
  assert.ok(a(dec({ '1AJ': 100000 }), 90100)); assert.equal(a(dec({ '1AJ': 100000 }), 90101), null);
  assert.ok(a(dec({ '1AJ': 100000, '1BJ': 100000 }), 180200)); assert.equal(a(dec({ '1AJ': 100000, '1BJ': 100000 }), 180201), null);
  assert.equal(a(dec({ '1AJ': 100000 }), 60000), null, 'frais réels'); assert.equal(a(dec({ '1AJ': 90000000 }), 88544500), null, 'déduction plafonnée');
  assert.equal(a(dec({ '1AJ': 100000 }, { fois: { '1AJ': 2 } }), 90000), null); assert.equal(a(dec({ '1AJ': null }), 0), null);
  assert.equal(a(dec({ '1AJ': 100000 }, { illisibles: [{ cle: '1BJ', raison: 'x' }] }), 90000), null);
  assert.deepEqual(a(dec({}), 0), { brut: 0, net: 0, cases: [] }); assert.equal(a(dec({}), 90000), null); assert.equal(a(null, 0), null); assert.equal(a(dec({}), null), null);
});

/** statut avec plateformes déclarées, recettes lues, case 218 (null = absente) et net d'activité ; seuil 23 000 € */
function statut(/** @type {number} */ pf, /** @type {number | null} */ rec, /** @type {number | null} */ l218, /** @type {number} */ net = 0, /** @type {any} */ x = {}) {
  const lecture = (/** @type {any} */ l) => ({ cle: 'k', valeur: { lecture: l } });
  return /** @type {any} */ (statutLoueur(AN, /** @type {any} */ ({ avisAvant: null, cases: {}, regle: { ...REGLE, ...regle2 },
    avis: lecture({ salaires_nets: net, brut_global: net, fois: { salaires_nets: 1, brut_global: 1 } }),
    declaration: lecture(dec({ '1AJ': Math.round(net / 0.9) }, { eco: [{ raison: 'AIRBNB', brut: pf, commissions: 0, transactions: 1 }] })),
    recettes: rec === null ? null : { total: rec, biens: [], sources: [{ id: 'ex1', jeu: 'jeu:x' }], manquantes: ['ger'], minimum: true, illisibles: 0, sources_illisibles: [], hors_recettes: 0 },
    liasse218: l218 === null ? null : { centimes: l218, statut: 'a-prouver', maj: null }, ...x })));
}
const S = 2300000;

test('statut : LMP sans la case 218 ; LMNP seulement si les trois mesures sont au plus à la borne ; égalité = non rempli', () => {
  const r = statut(4000000, 5000000, null, 2000000); assert.equal(r.statut, 'LMP'); assert.deepEqual(r.aProuver, []);
  assert.ok(r.preuves.sources.includes('jeu:x')); assert.equal(r.preuves.recettes_a2.manquantes[0], 'ger'); assert.match(r.article, /155/);
  assert.equal(statut(S, S, S).statut, 'LMNP'); assert.equal(statut(S + 1, S + 1, S).statut, 'LMP');
  assert.equal(statut(3000000, 3000000, 3000000, 3000000).statut, 'LMNP', 'égal aux revenus d\'activité');
  for (const [pf, rec, l] of /** @type {[number, number | null, number | null][]} */ ([[S, S, null], [S, S, S + 1], [S, S + 1, S], [S + 1, S, S], [S + 1, null, S + 1], [S, null, S]])) {
    const x = statut(pf, rec, l); assert.equal(x.statut, 'à prouver', JSON.stringify([pf, rec, l])); assert.ok(x.aProuver.length);
  }
});

test('affiliation : « oui » par les plateformes seules ; des loyers de gérant ne prouvent jamais une clientèle de passage', () => {
  assert.equal(statut(S + 1, null, null).affiliation.reponse, 'oui');
  assert.equal(statut(1000, 9000000, 1000).affiliation.reponse, 'à prouver'); assert.equal(statut(1000, 1000, 1000).affiliation.reponse, 'non');
});

test('revenus d\'activité non recoupés ou autre revenu au foyer = statut à prouver, jamais deviné', () => {
  const sans = statut(4000000, 4000000, 4000000, 2000000, { declaration: { cle: 'k', valeur: { lecture: dec({ '1AJ': 5000000 }, { eco: [{ raison: 'AIRBNB', brut: 4000000 }] }) } } });
  assert.equal(sans.statut, 'à prouver'); assert.match(sans.aProuver.map((/** @type {any} */ x) => x.raison).join(), /moins 10 %/);
  const autre = statut(4000000, 4000000, 4000000, 2000000, { avis: { cle: 'k', valeur: { lecture: { salaires_nets: 2000000, brut_global: 3000000, fois: { salaires_nets: 1, brut_global: 1 } } } } });
  assert.equal(autre.statut, 'à prouver'); assert.match(autre.aProuver[0].raison, /n'y a que des salaires/);
});

test('réserves écrites dans le jeu : minimum, taxe de séjour, année de début ou de fin', () => {
  const t = statut(S, S, S).reserves.join(' | '); for (const m of [/minimum/, /taxe de séjour/i, /début ou de fin/, /régime général/, /chambres d'hôtes/, /plusieurs loueurs/]) assert.match(t, m);
});

test('robot : jeux actifs lus et cités ; base muette pendant la lecture d\'un jeu = erreur, rien d\'écrit', async () => {
  const faits = creerFaits(stockageMemoire());
  const jeu = (/** @type {string} */ n, /** @type {any} */ v) => { const k = cleJeu(n, AN, v); return [[k, v], [cleFin(n, AN, LE), { jeu: k }]]; };
  await faits.ajouter(/** @type {any} */ ([
    ...jeu('avis', { lecture: { salaires_nets: 90000, brut_global: 90000, fois: { salaires_nets: 1, brut_global: 1 }, illisibles: [] } }),
    ...jeu('declaration', { lecture: dec({ '1GB': 100000 }, { eco: [{ raison: 'AIRBNB', brut: 4000000, commissions: 0, transactions: 1 }] }) }),
    ...jeu('ex1', { lignes: [{ bien: 'b', brut: 2000000 }] }), ...jeu('ger', { lignes: [loyer(2000000)] })]));
  const d = { faits, sources: SOURCES, liasse: async () => null };
  const r = await jugerStatut(AN, d); assert.equal(r.ok, true); assert.equal(r.ecrites, 2);
  const v = /** @type {any} */ (await faits.jeuActif('statutbic', AN)).valeur;
  assert.equal(v.statut.statut, 'LMP'); assert.equal(v.statut.preuves.recettes_a2.total, 4000000); assert.equal(v.version_code, 'statutbic-v3');
  assert.equal((await jugerStatut(AN, d)).deja, true);
  let ecrit = 0; const muette = /** @type {any} */ ({ jeuActif: async (/** @type {string} */ n) => { if (n === 'ger') throw new Error('base 500'); return faits.jeuActif(n, AN); }, ajouter: async () => { ecrit++; } });
  await assert.rejects(jugerStatut(AN, { ...d, faits: muette }), /base 500/); assert.equal(ecrit, 0);
});

test('jeu sans aucune source : statut « à prouver », jamais vide', () => {
  const v = jeuStatutBic(AN, /** @type {any} */ ({ avis: null, avisAvant: null, declaration: null, liasse218: null, recettes: null, regle: { ...REGLE, ...regle2 }, cases: {} }), LE).jeu[1];
  assert.equal(v.statut.statut, 'à prouver'); assert.equal(v.compteurs.statuts_vides, 0);
});
