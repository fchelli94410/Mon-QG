// Configuration (04/12/2026, demande de Franck) : les biens et chiffres sont dans config/*.json, jamais dans le code.
// Ce test verrouille 4 choses :
//  1. mêmes résultats qu'avant le passage en configuration (instantané chiffré tests/donnees/reference-avant-config.json.enc) ;
//  2. une configuration fausse est refusée au chargement, avec un message clair ;
//  3. un bien ajouté dans la configuration apparaît sans toucher au code ;
//  4. aucun nom de bien ni montant de Franck n'est réécrit en dur dans le code des comptes.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { compiler, verifierLmnp, verifierGestion, LMNP } from '../api/_config.js';
import * as L from '../api/_lmnp.js';
import * as C from '../api/_commun.js';
import * as F from '../api/_fci.js';
import * as H from '../api/_chelsy.js';
import * as P from '../api/_perso.js';
import * as Gm from '../api/_gestion.js';
import { testVraisTous, persoBrut } from './aide-reglages-prives.js';
import { octetsDonnee, RAISON } from './donnees-lues.js';
import { premierEcart, lireJson } from './aide-ecart.js';

// Champs ajoutés exprès par la configuration (absents de l'instantané d'avant)
const NOUVEAUX_CHAMPS_BIEN = ['nomCourt', 'type', 'reconnaitre', 'entite', 'couleur', 'nomDansMail', 'motsBoite', 'residencePrincipale', 'nuitsMax', 'nuitsMaxConfirme', 'nuitsMaxNote', 'prixAchatHorsTerrain', 'prixAchatSource', 'composantsEcart', 'quotePart', 'quotePartNote', 'nuits', 'prets', 'micro']; // 06/12 (L13) : limite des nuits par bien, testée dans tests/lmnp-relecture-0612.test.js ; 06/12 (L7, L8) : testés dans tests/recoupements-lmnp.test.js ; 09/12 (D61) : prêts de chaque bien, testés dans tests/compta-cashflow.test.js

const ser = (v) => JSON.parse(JSON.stringify(v, (k, x) => {
  if (x instanceof RegExp) return { re: x.source, f: x.flags };
  if (x && typeof x === 'object' && typeof x.test === 'function') return 'TEST';
  if (typeof x === 'function') return { fn: [2024, 2025, 2026, 2027].map((a) => x(a)) };
  if (x === Infinity) return 'Infinity';
  return x;
}));
const sansMaj = (o) => JSON.parse(JSON.stringify(o, (k, x) => (k === 'maj' ? undefined : x)));

/** Prénom à tréma reconnu par la règle d'un bien, lu dans le réglage privé (jamais écrit ici) : règle disparue = échec. */
const prenomAccentue = () => {
  const mots = L.BIENS.filter((b) => b.reconnaitre).flatMap((b) => [...b.reconnaitre.source.matchAll(/(?<!\p{L})(\p{L}{2,})\[iï\](\p{L}+)/gu)].map((m) => `${m[1]}ï${m[2]}`));
  assert.equal(mots.length, 1, 'une seule règle de bien avec un prénom à tréma');
  assert.equal(L.bienDe(mots[0].replace('ï', 'i')), L.bienDe(mots[0]), 'même bien sans le tréma');
  return mots[0];
};

function instantane() {
  const ATT = ['Chelsy', 'CI : loyer', 'pas ci', 'trident', 'Ci-joint', 'x CI)'];
  const out = {
    SOCIETES: ser(Gm.SOCIETES), attendus: Object.fromEntries(Object.entries(Gm.SOCIETES).map(([k, s]) => [k, s.attendu ? ATT.map((t) => s.attendu.test(t)) : null])),
    BIENS: ser(L.BIENS), INTROUVABLES: L.INTROUVABLES, PROVISIONS_INITIALES: L.PROVISIONS_INITIALES,
    bienDe: ['loyer Poulet', 'Cleerz', 'appel citya', 'leclerc', prenomAccentue(), 'rien'].map(L.bienDe),
    BASE: ser(C.BASE), etatFci: sansMaj(F.etatFci()), etatChelsy: sansMaj(H.etatChelsy()), etatPerso: sansMaj(P.etatPerso()),
    perso: [0, 10000, 30000, 80000].map((g) => P.estimerAnnee(g)), bareme: ser(P.BAREME),
    IS: [0, 10000, 42500, 100000].map((r) => H.impotSocietes(r)), fci26: F.estimerAnnee(undefined, { missions: 5000 })
  };
  for (const b of out.BIENS) for (const k of NOUVEAUX_CHAMPS_BIEN) delete b[k];
  for (const s of Object.values(out.SOCIETES)) { delete s.questionBoite; delete s.typeCompta; } // 07/12 (point 2) : réglage ajouté, testé dans tests/boite-chaine.test.js ; D110 : typeCompta testé dans tests/compta-tresorerie-societe.test.js
  delete out.etatPerso.regles; delete out.etatPerso.loiFinances; delete out.etatPerso.calendrier; delete out.etatPerso.avantDepot; // 05/12 (faille A10) : testé dans tests/veille.test.js
  delete out.etatPerso.d2044; delete out.etatPerso.anClos.d2044; // 05/12 (faille A06) : 2044 ajoutée, testée dans tests/foncier.test.js
  delete out.etatPerso.dri3916; delete out.etatPerso.anClos.dri; delete out.etatPerso.anClos.d3916; // 05/12 (faille A07) : testés dans tests/dri3916.test.js
  delete out.etatPerso.comparaisons; delete out.etatPerso.anClos.cases2042; // 05/12 (faille A08) : testé dans tests/comparer-cases.test.js
  delete out.etatPerso.anClos.rejoue; delete out.etatPerso.anClos.rejoueAvecPinel; // 05/12 (exigence P1) : testés dans tests/perso.mjs
  delete out.etatPerso.aVerifier; delete out.etatPerso.anClos.aVerifier; // 06/12 (P7) : points « à vérifier », testés dans tests/avant-depot.test.js
  delete out.etatPerso.anEstime.conseil; delete out.etatPerso.anEstime.conseilRelance; // 07/12 (T13) : conseil de l'année lu dans config/perso.json, testé ci-dessous
  delete out.etatFci.anClos.argent; delete out.etatChelsy.anClos.argent; delete out.etatChelsy.anClos.sciNoms; // 07/12 (T13) : lignes « Argent et dettes » (libellés de config/<id>.json), testées dans tests/valeurs-en-dur.test.js
  // 14/12 (relecture D125) : estimerAnnee renvoie aussi « deduction » (même calcul qu'avant), testée dans tests/compta-perso-p3.test.js
  const sansDeduction = (o) => { if (o && typeof o === 'object') { if ('totalAPayer' in o && 'deficitFoncier' in o) delete o.deduction; for (const v of Object.values(o)) sansDeduction(v); } };
  sansDeduction(out.etatPerso); sansDeduction(out.perso);
  delete out.etatChelsy.anClos.sci; // 05/12 (exigence C3) : comptes des SCI, testés dans tests/participations.test.js
  for (const so of Object.values(out.SOCIETES)) for (const g of so.groupes || []) for (const d of g.docs || []) delete d.banque; // 05/12 (COL12) : testé dans tests/banque-juge-entrees.test.js
  for (const so of Object.values(out.SOCIETES)) for (const g of so.groupes || []) for (const d of g.docs || []) { delete d.apresTrimestre; if (d.id === 'coupons') delete d.couvrePrecedent; } // 16/12 (D381) : relevé trimestriel émis après le trimestre, testé dans tests/d381-trimestre-apres.test.js
  for (const so of Object.values(out.SOCIETES)) for (const g of so.groupes || []) for (const d of g.docs || []) delete d.rattache; // 14/12 (D134) : réglage « rattache » ajouté, testé dans tests/compta-perso-p12.test.js
  for (const so of Object.values(out.SOCIETES)) for (const g of so.groupes || []) for (const d of g.docs || []) if (d.id === 'francetravail' && d.mots && /attestation\|fiscal/.test(d.mots.re)) d.mots.re = 'france ?travail|p[ôo]le emploi'; // 14/12 (D134, relecture) : « attestation/fiscal/impôt » exigé (avis de paiement exclu), testé dans tests/compta-perso-p12.test.js
  // 06/12 (COL13, 2e relecture) : marge propre et limite en janvier N + 1 (avant : 12 de l'année N), testées dans tests/agenda-collecte.test.js
  // 3e relecture : seules les marges voulues sont retirées (Crédit Agricole Pro 11 jours, Société Générale 17) ; toute autre fait échouer
  for (const so of Object.values(out.SOCIETES)) for (const g of so.groupes || []) for (const d of g.docs || []) margeVoulue(d);
  for (const b of out.BIENS) for (const d of b.docs || []) { margeVoulue(d); if (d.limiteAnSuivant) { delete d.limiteAnSuivant; d.limite = 12; } }
  for (const g of (out.SOCIETES.participations || {}).groupes || []) for (const d of g.docs || []) delete d.memeQue; // 06/12 : memeQue côté contrôle, testé dans tests/papiers-demandes.test.js
  for (const so of Object.values(out.SOCIETES)) { delete so.court; delete so.payeAbonnements; delete so.remunereGerant; delete so.ecran; delete so.carte; } // 07/12 (T13) : champs des sociétés dans les réglages, testés dans tests/valeurs-en-dur.test.js
  delete out.bareme.source;
  delete out.bareme.verifieLe; delete out.bareme.annees; delete out.bareme.controle; // 05/12 (faille A10 ; controle = source relue)
  return out;
}

/** Retire la marge d'un document seulement si elle est voulue (COL13) ; toute autre marge lève une erreur. @param {any} d */
function margeVoulue(d) {
  if (!d || !('marge' in d)) return;
  const caPro = /^Crédit Agricole Pro\b/.test(String(d.ou || '')) && d.marge === 11;
  const sg = d.id === 'sg' && /^Société Générale/.test(String(d.nom || '')) && d.marge === 17;
  if (!caPro && !sg) throw new Error(`marge non prévue sur « ${d.nom || d.id} » (${d.marge} jours)`);
  delete d.marge;
}

test('3e relecture : une marge autre que Crédit Agricole Pro (11) ou Société Générale (17) fait échouer la comparaison', () => {
  const ca = { id: 'releve', nom: 'Relevé', ou: 'Crédit Agricole Pro (code SMS)', marge: 11 };
  margeVoulue(ca); assert.ok(!('marge' in ca));
  const sg = { id: 'sg', nom: 'Société Générale (recettes)', ou: 'Société Générale', marge: 17 };
  margeVoulue(sg); assert.ok(!('marge' in sg));
  assert.throws(() => margeVoulue({ id: 'x', nom: 'Autre', ou: 'Boursorama', marge: 11 }), /marge non prévue/);
  assert.throws(() => margeVoulue({ id: 'releve', nom: 'Relevé', ou: 'Crédit Agricole Pro', marge: 5 }), /marge non prévue/);
  assert.throws(() => margeVoulue({ id: 'sg', nom: 'Société Générale', marge: 11 }), /marge non prévue/);
});

testVraisTous('mêmes résultats qu’avant le passage en configuration (biens, sociétés, chiffres, impôts)', (t) => {
  const octets = octetsDonnee('reference-avant-config.json'); // lus ici, pas au chargement : absents d'un poste, seul cet essai est sauté ; vides = échec
  if (octets === null) return t.skip(RAISON);
  const reference = lireJson(octets.toString('utf8'), 'reference-avant-config.json'), maintenant = instantane();
  assert.deepEqual(Object.keys(reference).sort(), Object.keys(maintenant).sort(), 'mêmes rubriques des deux côtés');
  assert.ok(Object.keys(reference).length >= 14, 'référence vide ou coupée');
  const ecart = premierEcart(reference, maintenant); // le chemin seulement : le journal de la recette est public
  assert.ok(!ecart, `écart sur ${ecart} (valeur non montrée ; sur un poste, supprimer d'abord une vieille copie en clair)`);
});

test('52d : un écart est dit par son chemin, sans la valeur, avec la sévérité de deepEqual strict', () => {
  const a = { x: { y: [1, { z: 4321 }], w: null }, v: 'texte secret' }; // inventé
  assert.equal(premierEcart(a, structuredClone(a)), null);
  const change = (/** @type {(o: any) => void} */ f) => { const b = structuredClone(a); f(b); return premierEcart(a, b); };
  assert.equal(change((o) => { o.x.y[1].z = 4322; }), 'x.y.1.z');
  assert.equal(change((o) => { o.x.y[1].z = '4321'; }), 'x.y.1.z', 'autre type');
  assert.equal(change((o) => { o.x.y.pop(); }), 'x.y.1 (absent)');
  assert.equal(change((o) => { o.x.y.push(2); }), 'x.y.2 (en trop)');
  assert.equal(change((o) => { delete o.v; }), 'v (absent)');
  assert.equal(change((o) => { o.x.w = undefined; }), 'x.w');
  assert.equal(change((o) => { o.x.w = {}; }), 'x.w');
  assert.equal(premierEcart([], {}), '(tout)');
  assert.throws(() => lireJson('{"solde": 4321', 'x.json'), (/** @type {any} */ e) => e.message === 'x.json : texte illisible (pas du JSON)');
});

test('une configuration fausse est refusée au chargement', () => {
  const lmnp = JSON.parse(fs.readFileSync(new URL('../config/lmnp.json', import.meta.url), 'utf8'));
  const casse = structuredClone(lmnp); casse.biens[0].id = '';
  assert.ok(verifierLmnp(compiler(casse, 'lmnp.json')).length, 'bien sans id accepté');
  const double = structuredClone(lmnp); double.biens.push(structuredClone(double.biens[0]));
  assert.ok(verifierLmnp(compiler(double, 'lmnp.json')).some((e) => /double/.test(e)), 'bien en double accepté');
  const g = JSON.parse(fs.readFileSync(new URL('../config/gestion.json', import.meta.url), 'utf8'));
  const gc = structuredClone(g); delete gc.societes;
  assert.ok(verifierGestion(compiler(gc, 'gestion.json')).length, 'gestion sans société acceptée');
  assert.throws(() => compiler({ x: { re: '(' } }, 'faux.json'));
});

test('un bien ajouté dans la configuration est accepté et reconnu, sans toucher au code', () => {
  const lmnp = JSON.parse(fs.readFileSync(new URL('../config/lmnp.json', import.meta.url), 'utf8'));
  const modele = lmnp.biens.find((b) => b.type === 'bien');
  const nouveau = { ...structuredClone(modele), id: 'bienessai', nom: 'Bien d’essai', nomCourt: 'Bien d’essai', reconnaitre: { re: 'rue de l.essai' }, couleur: '#000000' };
  lmnp.biens.push(nouveau);
  const c = compiler(lmnp, 'lmnp.json');
  assert.deepEqual(verifierLmnp(c), []);
  const b = c.biens.find((x) => x.id === 'bienessai');
  assert.ok(b, 'bien absent');
  assert.ok(b.reconnaitre.test('Facture 12 rue de l’essai'));
  assert.equal(b.docs.length, modele.docs.length);
});

test('les biens de la configuration sont bien ceux que le code utilise', () => {
  assert.deepEqual(L.BIENS.map((b) => b.id), LMNP.biens.map((b) => b.id));
  for (const b of LMNP.biens.filter((x) => x.type === 'bien')) assert.ok(b.couleur && b.nomCourt, `bien ${b.id} sans couleur ou nom court`);
});

// Garde : les noms des biens et les montants de Franck ne reviennent pas dans le code (commentaires exclus).
const FICHIERS_COMPTA = ['api/_lmnp.js', 'api/_gestion.js', 'api/_commun.js', 'api/_chelsy.js', 'api/_fci.js', 'api/_perso.js', 'api/_boite.js', 'api/_lmnp_coffre.js',
  'robots/sites.mjs', 'robots/ohm.mjs', 'public/lmnp-jeu.js', 'public/comptes.js', 'public/perso.js', 'public/lmnp.js'];
const sansCommentaires = (s) => s.split('\n').map((l) => (/^\s*\/\//.test(l) ? '' : l.replace(/\s\/\/ .*$/, ''))).join('\n');
test('aucun nom de bien ni montant de Franck écrit en dur dans le code des comptes', () => {
  const noms = LMNP.biens.filter((b) => b.type === 'bien').map((b) => b.nomCourt);
  const montants = ['1032', '27655', '4340', '1084,64', '1 084,64'];
  for (const f of FICHIERS_COMPTA) {
    const code = sansCommentaires(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'));
    for (const n of noms) assert.ok(!code.includes(`'${n}'`) && !code.includes(`"${n}"`), `${f} : nom de bien « ${n} » écrit en dur (le mettre dans config/)`);
    for (const m of montants) assert.ok(!new RegExp(`(?<![\\d.])${m.replace(/[ ,]/g, (c) => '\\' + c)}(?![\\d])`).test(code), `${f} : montant ${m} écrit en dur (le mettre dans config/)`);
  }
});

test("T13 : le conseil de l'année estimée vient des réglages (config/perso.json), pas du code", () => {
  const cfg = persoBrut();
  const an = Object.keys(cfg).filter((k) => /^annee\d{4}$/.test(k)).sort().pop();
  assert.equal(P.etatPerso().anEstime.conseil, cfg[an].conseil || null);
});
