// Lot A58c (actions 58 et 23) : crédits de notaire ou de vente comptés à part, équipements remplacés prouvés par leur facture, literie
// minime proposée en charge. Fiche : docs/lancements/LOT-A58c.json. Données INVENTÉES (dépôt public) : aucun montant, nom ni compte réel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { cessionsLmnp } from '../compta/preuves/cessions.js';
import { sortiesSur, deposeLue } from '../compta/preuves/sorties-remplacement.js';
import { dureeUsuelle } from '../compta/preuves/durees-usuelles.js';
import { dotationsJours } from '../compta/preuves/dotations-jours.js';
import { acquisitionsLmnp } from '../compta/preuves/acquisitions.js';
import { finLmnpBase } from '../compta/preuves/fin-lmnp.js';
import { par, b2, c2, fec } from './aide-acquisitions.js';

const FIN = createRequire(import.meta.url)('../config/fin-lmnp.json'), TABLE = FIN.acquisitions.durees_usuelles;
const AN = 2031; // année inventée
const FEC = [['512000', 500, 0], ['108000', 0, 500]].map(([compte, debit, credit], i) => ({ cle: `o${i}`, journal: 'AN', date: `${AN}-01-01`, compte, libelle: 'OUVERTURE', debit, credit })); // inventé
const credit = (/** @type {string} */ libelle, /** @type {any} */ o = {}) => ({ id: libelle, compte: 'cpt-a', date: `${AN}-05-02`, montant: 900000, libelle, regle: 'r1', type: 'perso', pcg: null, bien: null, ...o }); // inventé
const ces = (/** @type {any[] | null} */ lignes, /** @type {any} */ o = {}) => cessionsLmnp({ an: AN, banqueComplete: true, fecComplet: true, lignes, fec: FEC, journauxOuverture: ['AN'], actes: [], ...o });
const vente = (/** @type {string} */ lib) => { const r = ces([credit(lib)]); return [r.credits[0].motif, r.compteurs.credits_vente, r.compteurs.credits_vente_non_classes, r.compteurs.autres_non_classes, r.statut_vente]; };

test('A58c-1 : crédits ordinaires, « appartement » seul, libellé neutre : aucun crédit de vente, comptés à part, statut général à prouver', () => {
  for (const lib of ['VERSEMENT PLATEFORME', 'GERANCE ZORGLUB IMMO', 'LOYER MAI', 'VIREMENT INTERNE', 'VINTED', 'apport travaux DPE appartement ZORGLUB', 'LOCAL VELO', 'VIR M X', 'ACHAT MACHIN', 'CAVEAU ACHAT', 'CDCX', 'INVENDUS'])
    assert.deepEqual(vente(lib), ['seuil', 0, 0, 1, 'aucun-credit-de-vente'], lib);
  const r = ces([credit('VIR M X')]);
  assert.equal(r.statut, 'a-prouver'); assert.match(r.vente_regle, /Ne dit jamais « aucune cession »/);
});

test('A58c-2 : libellé de notaire ou de vente possible : compté, statut_vente à prouver', () => {
  for (const lib of ['SELARL ZORGLUB', 'SELAS ZORGLUB', 'SCP ZORGLUB', 'OFFICE NOTARIAL', 'ÉTUDE NOTAIRE', 'VIR CAISSE DES DEPOTS', 'CDC CONSIGNATION', 'INDEMNITE EXPROPRIATION', 'REVENTE', 'VENDS CANAPE', 'COMPROMIS',
    'ACHAT APPARTEMENT', 'APPARTEMENT ZORGLUB ACHAT', 'PROMESSE STUDIO', 'ACQUISITION D UN PARKING', 'VIR CAISSE  DES DEPOTS', 'ACHAT APPARTEMENTS', 'ACHAT\nAPPARTEMENT'])
    assert.deepEqual(vente(lib), ['libelle', 1, 1, 0, 'a-prouver'], lib);
});

test('A58c-3 : crédit de vente même classé par une règle autorisée = statut_vente à prouver', () => {
  const r = ces([credit('REVENTE')], { autorises: { types: ['perso'], regles: [] } });
  assert.equal(r.credits[0].statut, 'classe');
  assert.deepEqual([r.compteurs.credits_vente, r.compteurs.credits_vente_non_classes, r.statut_vente], [1, 0, 'a-prouver']);
});

test('A58c-4 : banque absente, incomplète, illisible, non datée ou au montant illisible = à prouver ; raison du seul FEC sans effet', () => {
  assert.equal(ces([credit('VIR M X')]).statut_vente, 'aucun-credit-de-vente');
  for (const [nom, r] of /** @type {[string, any][]} */ ([['absente', ces(null)], ['incomplète', ces([credit('X')], { banqueComplete: false })], ['illisible', ces([credit('X'), null])],
    ['non datée', ces([credit('X'), credit('Y', { date: null })])], ['montant', ces([credit('X'), credit('Y', { montant: '7' })])]])) {
    assert.equal(r.statut_vente, 'a-prouver', nom);
  }
  const f = ces([credit('VIR M X')], { fec: [...FEC, { cle: 'x', journal: 'OD', date: `${AN}-06-01`, compte: '512000', libelle: 'X', debit: '5', credit: 0 }] });
  assert.ok(f.raisons.includes('montant-illisible')); assert.equal(f.statut_vente, 'aucun-credit-de-vente');
  assert.equal(ces([credit('VIR M X')], { fecComplet: false }).statut_vente, 'aucun-credit-de-vente');
});

test('A58c-5 : statut général, sorties et anciens compteurs inchangés : les nouveaux champs s\'ajoutent seulement', () => {
  const r = ces([credit('VIR M X'), credit('REVENTE')]);
  assert.deepEqual(Object.keys(r.compteurs).slice(-3), ['credits_vente', 'credits_vente_non_classes', 'autres_non_classes']);
  assert.equal(r.statut, 'a-prouver'); assert.equal(r.compteurs.credits_notaire_vente, 2); assert.equal(r.compteurs.non_classes, 2); assert.equal(r.compteurs.sorties, 0);
  assert.equal(r.compteurs.non_classes, r.compteurs.credits_vente_non_classes + r.compteurs.autres_non_classes);
  assert.match(FIN.cessions.regle, /511-2/); assert.match(FIN.cessions.regle, /512-1/); assert.match(FIN.cessions.regle, /212-8/); assert.doesNotMatch(FIN.cessions.regle, /214-19|221-1/);
});

test('A58c-6 : règle de dépose : texte net, exclusions avant, objet, suite, élimination proche', () => {
  for (const t of ['Dépose de radiateurs et mise en décharge', 'Dépose de la plaque et mise en déchetterie', 'La dépose du CE. Retraitement des déchets', 'Dépose du pare-douche en place, évacuation', 'depose ancien chauffe eau et evacuation',
    'dépose et mise en décharge', 'DE\u0301POSE DE LA PLAQUE ET MISE EN DE\u0301CHETTERIE', 'La dépose du CE\nLa fourniture et la pose d\'un chauffe-eau. Retraitement des déchets', 'Évacuation comprise. Dépose de l\'ancien ballon', 'DÉPOSE DES ANCIENS RADIATEURS\nRECYCLAGE', `depose de la plaque ${'x '.repeat(290)} evacuation`]) assert.equal(deposeLue(t), true, t.slice(0, 60));
  for (const t of ['depose et repose du radiateur, evacuation', 'depose des dechets en dechetterie', 'dépose non comprise, évacuation', 'sans dépose de l\'ancien, évacuation', 'pas de dépose du ballon, évacuation', 'hors dépose de l\'ancien, déchets', 'ni dépose du ballon ni évacuation',
    'dépose de la plaque puis repose, évacuation', 'dépose de l\'évier et remise en place, déchets', 'dépose du ballon non incluse, évacuation', 'dépose du ballon pas comprise, évacuation', 'dépose du ballon en option, évacuation', 'dépose de l\'échafaudage, évacuation',
    'dépose de la benne, déchets', 'dépose du ballon', `depose de la plaque ${'x '.repeat(310)} evacuation`, 'Vos déchets : reprise de l\'ancien appareil', 'Modèle déposé et breveté, recyclage', 'MARQUE DÉPOSÉE DE ZORGLUB, DÉCHETS', 'de\u0301pose\u0301 de suite, évacuation', 'Aucune dépose de l\'ancien appareil, évacuation des déchets', 'Nous n\'effectuons pas la dépose de l\'ancien. Déchets',
    'La dépose de l\'ancien appareil est à la charge du client. Recyclage', 'Dépose de votre colis en point relais, recyclage', '', null, 12]) assert.equal(deposeLue(/** @type {any} */ (t)), false, String(t).slice(0, 60));
});

const T = 'Dépose de l\'ancien ballon et évacuation'; // inventé
const ach = (/** @type {string} */ cle, /** @type {any} */ o = {}) => ({ cle, source: 'fec', montant: 1000, bien: 'bx', terrain: false, piece: `p-${cle}`, ...o }); // inventé
const pie = (/** @type {string} */ cle, /** @type {any} */ o = {}) => ({ cle: `p-${cle}`, date: `${AN}-03-04`, empreinte_fichier: `e-${cle}`, page: null, ...o });
const tx = (/** @type {Record<string, any>} */ o) => new Map(Object.entries(o).map(([k, v]) => [`e-${k}`, typeof v === 'string' ? { texte: v, complet: true } : v]));
const so = (/** @type {any[]} */ xs, /** @type {any[] | null} */ pieces, /** @type {any} */ textes) => sortiesSur({ an: AN, acquisitions: { acquisitions: xs }, pieces, textes });

test('A58c-7 : facture qui écrit la dépose = une sortie, ancienne valeur et prix jamais devinés ; sans dépose = rien', () => {
  const r = so([ach('a'), ach('b')], [pie('a'), pie('b')], tx({ a: T, b: 'Aspirateur. Reprise des déchets' }));
  assert.deepEqual(r.sorties, [{ achat: 'a', bien: 'bx', date: `${AN}-03-04`, piece: 'p-a', document: 'facture-lue', prix_lu: null, ancienne_valeur: null, statut: 'a-prouver', raison: 'ancienne-valeur-non-identifiee' }]);
  assert.deepEqual(r.non_juges, []); assert.deepEqual(r.compteurs, { achats: 2, sorties: 1, non_juges: 0 });
  assert.match(r.regle, /Seules les factures reliées aux achats immobilisés sont lues ; vente sous libellé neutre, encaissée après le 31\/12 ou hors des comptes suivis, bien jeté ou donné, facture passée en charge : non vus\./);
  assert.ok(!('statut' in r), 'aucun verdict général');
});

test('A58c-8 : population et non jugés : banque et crédits hors compte, terrain compris ; facture absente, hors exercice, texte absent, incomplet ou page inconnue', () => {
  const xs = [ach('k', { source: 'banque' }), ach('c', { montant: -5 }), ach('t', { terrain: true, piece: null }), ach('i'), ach('h'), ach('n'), ach('v'), ach('u'), ach('w'), ach('z')];
  const pieces = [pie('k'), pie('c'), pie('h', { date: `${AN - 1}-12-31` }), pie('n', { date: null }), pie('v'), pie('u'), pie('w', { page: null }), pie('w2', { empreinte_fichier: 'e-w' }), pie('z', { empreinte_fichier: null })];
  const r = so(xs, pieces, tx({ k: T, c: T, h: T, n: T, u: { texte: T, complet: false }, w: `${T}\fautre` }));
  assert.deepEqual(r.sorties, []); assert.equal(r.compteurs.achats, 8);
  assert.deepEqual(r.non_juges.map((/** @type {any} */ x) => [x.achat, x.raison]), [['t', 'facture-non-reliee'], ['i', 'facture-non-reliee'], ['h', 'facture-hors-exercice'], ['n', 'facture-hors-exercice'], ['v', 'texte-non-lu'], ['u', 'texte-non-lu'], ['w', 'texte-non-lu'], ['z', 'texte-non-lu']]);
  assert.equal(so([ach('w')], [pie('w', { page: 2 }), pie('w2', { empreinte_fichier: 'e-w' })], tx({ w: `autre\f${T}` })).sorties.length, 1, 'sa page');
  assert.equal(so([ach('w')], [pie('w', { page: 1 }), pie('w2', { empreinte_fichier: 'e-w' })], tx({ w: `autre\f${T}` })).sorties.length, 0, 'dépose d\'une autre pièce');
  assert.equal(so([ach('a')], null, tx({})).non_juges[0].raison, 'facture-non-reliee');
});

test('A58c-9 : pannes : textes non lus ou acquisitions en panne = erreur, jamais « aucune sortie » ; raisons = liste fermée', async () => {
  assert.match(so([ach('a')], [pie('a')], null).erreur, /textes des pièces non lus/);
  assert.match(sortiesSur({ an: AN, acquisitions: { erreur: 'x' }, pieces: [], textes: new Map() }).erreur, /acquisitions absentes/);
  assert.match(so([ach('a')], [pie('a')], { get: () => { throw new Error('saturée'); } }).erreur, /en panne : saturée/);
  const code = readFileSync(new URL('../compta/preuves/sorties-remplacement.js', import.meta.url), 'utf8');
  assert.deepEqual([...new Set([...code.matchAll(/R\('([a-z-]+)'\)/g)].map((m) => m[1]))].sort(), Object.keys(FIN.sorties.raisons).sort());
  assert.doesNotMatch(code, /'20\d\d/, 'aucune année écrite');
  const e = { fx: null, an: AN, fec: FEC, lignes: [], precA: null, pages: null, journauxOuverture: ['AN'], reglesBilan: [], pieces: [pie('a')] };
  const r = await finLmnpBase({ ...e, lireTextes: async () => { throw new Error('saturée'); } });
  assert.match(r.sorties.erreur, /non calculées/); assert.ok(r.dotations && r.cessions); assert.ok(!r.erreurs.some((/** @type {string} */ x) => x.startsWith('sorties')));
});

test('A58c-10 : literie minime = charge proposée avec son texte ; au-dessus, illisible, négatif ou config incomplète = sans texte ; autres natures inchangées', () => {
  const n = TABLE.natures.find((/** @type {any} */ x) => x.id === 'literie'), max = n.charge.plafond_centimes, sans = { statut: 'absente', raison: 'duree-sans-texte' };
  const charge = { statut: 'charge', nature: 'literie', texte: n.charge.texte, lu_le: n.charge.lu_le };
  assert.match(n.charge.texte, /PCG art\. 212-6/); assert.match(n.charge.choix, /PROPOSÉE/); assert.match(n.charge.choix, /ne s'applique pas directement/);
  for (const m of [1, max]) assert.deepEqual(dureeUsuelle('literie', TABLE, m), charge, String(m));
  for (const m of [max + 1, 0, -5, NaN, 1.5, '100', null, undefined]) assert.deepEqual(dureeUsuelle('literie', TABLE, m), sans, String(m));
  for (const c of [null, {}, { ...n.charge, texte: '' }, { ...n.charge, lu_le: 'hier' }, { ...n.charge, choix: null }, { ...n.charge, plafond_centimes: '50000' }]) assert.deepEqual(dureeUsuelle('literie', { natures: [{ ...n, charge: c }] }, 100), sans);
  for (const lib of ['aspirateur', 'cafetiere']) assert.equal(dureeUsuelle(lib, TABLE, 100).statut, 'usuelle', lib);
  assert.deepEqual(TABLE.natures.filter((/** @type {any} */ x) => x.charge).map((/** @type {any} */ x) => x.id), ['literie']);
});

test('A58c-11 : vrai chemin : l\'achat garde son plan, son statut et ses raisons ; contrôle conforme', () => {
  const f = fec.map((l) => (l.cle === 'f3' ? { ...l, libelle: 'GRUMPF LITERIE VILLEQRS' } : l)), r = acquisitionsLmnp({ ...b2, fec: f }), a = par(r, 'f3'); // inventé
  assert.equal(a.plan.duree_usuelle.statut, 'charge'); assert.equal(a.plan.statut, 'a-prouver'); assert.equal(a.plan.duree_ans, null); assert.equal(a.statut, 'a-prouver');
  assert.deepEqual(c2(r, { fec: f }), []);
});

test('A58c-12 : dotations : charge = dotation usuelle 0, écart = moins la retenue, note ; sommes et statuts identiques au centime', () => {
  const l = { numero: 'N1', compte: '218400', bien: 'b1', debut: '2025-07-01', designation: 'Zorglub', valeur: 100, duree: 5, amortDebut: 0, dotation: 10, amortFin: 10 }; // inventé
  const d = (/** @type {any} */ u) => dotationsJours({ an: 2025, immos: { au: '2025-12-31', terrains: [], lignes: [l] }, misesEnService: [],
    acquisitions: { controle: [], acquisitions: [{ cle: 'f1', source: 'fec', compte: '218400', date: '2025-07-01', montant: 10000, terrain: false, statut: 'a-prouver', raisons: [], plan: { statut: 'a-prouver', duree_usuelle: u } }] } }); // inventé
  const avec = d({ statut: 'charge', nature: 'literie', texte: 'x', lu_le: '2026-12-23' }), sans = d({ statut: 'absente', raison: 'duree-sans-texte' }), x = avec.lignes[0];
  assert.ok(x.dotation > 0); assert.deepEqual([x.dotation_usuelle, x.ecart_usuel, x.note_duree], [0, -x.dotation, 'charge-proposee']);
  assert.ok('charge-proposee' in FIN.dotations.raisons);
  assert.deepEqual(avec.sommes, sans.sommes); assert.deepEqual(avec.cabinet, sans.cabinet); assert.equal(x.dotation, sans.lignes[0].dotation); assert.equal(x.statut, sans.lignes[0].statut); assert.deepEqual(x.raisons, sans.lignes[0].raisons);
});

test('A58c-13 : versions dans l\'empreinte des sources', async () => {
  const r = await finLmnpBase({ fx: null, an: AN, fec: FEC, lignes: [], precA: null, pages: null, journauxOuverture: ['AN'], reglesBilan: [], pieces: [] });
  for (const v of ['cessions-8', 'acquisitions-22', 'dotations-3', 'sorties-1']) assert.ok(r.sources.versions.includes(v), v);
});
