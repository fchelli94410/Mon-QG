// Étape 72, lot 72f : aucun montant de l'utilisateur dans config/ (dépôt public). Tout nombre écrit comme un montant est refusé, sauf s'il est
// nommé ici : fichier, chemin exact ET valeur permise (un vrai montant glissé dans une phrase permise reste refusé). Le message donne le
// chemin, jamais la valeur (journal public). Pas vu, donc à la relecture : un entier sous 100 ou entre 1990 et 2099 sans « € », un montant
// en toutes lettres, un nombre collé seul dans un texte (« 4321 », comme un numéro de compte), un chiffre dans une expression de recherche.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { siLu, garder } from '../api/_prive.js';
import { ecartsFec } from '../compta/preuves/ecarts.js';

/** Fichiers entiers de textes officiels ou de taux publics : aucun chiffre de l'utilisateur n'a de raison d'y être. */
const OFFICIELS = { 'fiscalite.json': 'barèmes et seuils de la loi', 'taux-bce.json': 'taux publiés par la BCE' };
const LOI = 'seuil ou montant de la loi';
const JOURS = 'nombre de jours ou d’heures', PLACE = 'taille de la base en Mo', CHANGE = 'taux de change public', PART = 'part, pas un montant', FORMAT = 'exemple de format';
const ZERO = 'zéro euro', ARRONDI = 'arrondi à l’euro';
/** Nombre de cases d'un imprimé officiel, recompté par ses propres essais. */
const NOMBRE_DE_CASES = /^(?:cases-2042|imprimes-2026)\.json › imprimes\.[^.]+\.nombre$|^mesures-2026\.json › declarations\.\d+\.cases\.nombre$/;
/** Par fichier et chemin : la raison, puis les seules valeurs permises. @type {Record<string, Record<string, (string | number)[]>>} */
const PERMIS = {
  'boites.json': {
    'boites.1.imap.port': ['port de messagerie', 993],
  },
  'calendrier.json': {
    'echeances.6.titreEcran': [ZERO, 0], 'echeances.10.source': [LOI, 300], 'echeances.10.noteEcran': [LOI, 300], 'echeances.15.source': [LOI, 150],
    'echeances.16.source': [LOI, 1000000, 1100000], 'echeances.18.condition': [LOI, 3000], 'echeances.18.source': [LOI, 3000], 'echeances.19.condition': [LOI, 3000],
    'echeances.19.source': [LOI, 3000], 'echeances.20.condition': [LOI, 1200, 2400], 'echeances.20.source': [LOI, 2400], 'echeances.21.condition': [LOI, 2400],
    'echeances.21.raison': [LOI, 2400], 'echeances.26.condition': [LOI, 3000], 'echeances.26.raison': [LOI, 3000], 'echeances.26.source': [LOI, 3000], 'echeances.26.noteEcran': [LOI, 3000],
    'echeances.27.condition': [LOI, 3000], 'echeances.27.raison': [LOI, 3000], 'finRegimeSimplifieTVA.source': [LOI, 1000000],
  },
  'classement.json': {
    fenetreJours: [JOURS, 366], 'quotesParts.montevrain-pret.den': [PART, 315],
  },
  'decisions-compta.json': {
    'choix.24.choix': [LOI, 37500, 41250, 85000, 93500], 'choix.31.choix': [ARRONDI, 1], 'choix.32.choix': [LOI, 500], 'choix.32.passage': [LOI, 500], 'choix.37.choix': [LOI, 500],
  },
  'factures.json': {
    'devises.taux.GBP.2024': [CHANGE, 1.181], 'devises.taux.GBP.2025': [CHANGE, 1.17], 'devises.taux.GBP.2026': [CHANGE, 1.15], 'devises.taux.GBP.defaut': [CHANGE, 1.17],
    'devises.taux.CHF.2024': [CHANGE, 1.05], 'devises.taux.CHF.2025': [CHANGE, 1.07], 'devises.taux.CHF.2026': [CHANGE, 1.07], 'devises.taux.CHF.defaut': [CHANGE, 1.06],
  },
  'fci.json': {
    'tva.periodiciteLue.2027.source': [LOI, 1000000, 1100000], 'greffe.seuils.micro.bilan': [LOI, 450000], 'greffe.seuils.micro.ca': [LOI, 900000],
    'greffe.seuils.petite.bilan': [LOI, 7500000], 'greffe.seuils.petite.ca': [LOI, 15000000],
  },
  'fin-lmnp.json': {
    'sorties.elimination_car': ['nombre de caractères', 600], 'part_privee.motifs_taux.source': [FORMAT, 0.33],
    'acquisitions.contrepartie_exploitant.sources.2.dit': ['exemple cité d’un site public', 1200], 'acquisitions.ouverture_prouvee.statuts.egal-euro': ['écart permis en centimes', 100],
    'acquisitions.durees_usuelles.natures.7.charge.plafond_centimes': [LOI, 50000], 'acquisitions.durees_usuelles.natures.7.charge.choix': [LOI, 500],
    'impots_taxes.biens_a_part.montevrain.parts.2025.num': [PART, 587], 'impots_taxes.biens_a_part.montevrain.parts.2025.den': [PART, 1718],
  },
  'fraicheur.json': {
    'robots.5.maxHeures': [JOURS, 840],
  },
  'intermediaires.json': {
    'sources.5._faits': [ZERO, 0], 'sources.5.banque.apresJours': [JOURS, 120],
  },
  'journal-entites.json': {
    'lmnp.comptes_pieces._source': [LOI, 500], 'lmnp.comptes_pieces.plafond_consommable': [LOI, 50000],
  },
  'lecteurs.json': {
    _source: [FORMAT, 12.5],
  },
  'liasse-2031.json': {
    'modeles.2025.2.lignes.7': [LOI, 3000, 6100], 'modeles.2025.2.lignes.10': [LOI, 73],
  },
  'liasse-cases.json': {
    minimum: ['nombre de cases d’un imprimé', 259],
  },
  'liasse_is.json': {
    note_totaux: [ARRONDI, 1],
  },
  'memoire-mails.json': {
    base_max_mo: [PLACE, 740],
  },
  'organisation.exemple.json': {
    'base.limite_mo': [PLACE, 500],
  },
  'organisation.json': {
    'base.limite_mo': [PLACE, 500],
  },
  'perso.json': {
    'releves.dons.noteRelecture': [FORMAT, 25],
  },
  'pointage.json': {
    'fournisseurs.0.2': [JOURS, 120], 'fournisseurs.7.2': [JOURS, 200], 'fournisseurs.8.2': [JOURS, 200], 'fournisseurs.9.2': [JOURS, 120], 'fournisseurs.14.2': [JOURS, 365],
    'entrees.seuilMixte': ['seuil d’alerte rond', 300],
  },
  'suivi.json': {
    'prealables.2.quoi': ['plafond de dépense d’une relecture, pas une donnée des comptes', 100],
  },
  'taxe-tva.json': {
    'tva.franchise.conditions.annee_precedente': [LOI, 85000], 'tva.franchise.conditions.annee': [LOI, 93500], 'tva.franchise.conditions.autres_services': [LOI, 37500, 41250],
  },
};
// config/lmnp.json et commun.json : essai 72e-4, plus serré (compare aussi au jeu privé).
const AILLEURS = ['lmnp.json', 'commun.json'];

const NOMBRE = '\\d{1,3}(?:[ \\u00a0\\u202f.]\\d{3})+(?:,\\d+)?|\\d+(?:[.,]\\d+)?';
const FORMES = [new RegExp(`(?<![\\d.,])(${NOMBRE})\\s*[kM]?(?:€|EUR\\b|euros?\\b)`, 'gi'), new RegExp(`(?:€|\\bEUR)\\s*(${NOMBRE})`, 'gi'), /(?<![\d.,])(\d{2,})\s?k\b/g, // 12 €, € 12, 42k
  /(?<![\d.,/-])(\d+[.,]\d\d)(?![\d%]| ?%)(?!\.\d)/g, /(?<![\d.,/-]|\d[ \u00a0\u202f])(\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:,\d+)?)(?!\d)/g]; // centimes, milliers séparés
const lire = (/** @type {string} */ x) => Number(x.replace(/[ \u00a0\u202f]/g, '').replace(/\.(?=\d{3}(?!\d))/g, '').replace(',', '.'));
const annee = (/** @type {number} */ x) => Number.isInteger(x) && x >= 1990 && x < 2100;
/** Expression de recherche : clé faite pour cela ET écriture d'expression ; une phrase sous la même clé reste lue. @param {string} ou @param {string} v */
const expression = (ou, v) => /(?:^|\.)(?:re|reRecu|contrat|compte|motif)$|^motifs\./.test(ou) && /[\\|{[^$]/.test(v);
/** Montants vus dans une valeur, triés, une fois chacun. @param {string} ou @param {any} v @returns {number[]} */
export function montants(ou, v) {
  if (typeof v === 'number') return !annee(v) && (Math.abs(v) >= 100 || (Math.abs(v) >= 1 && !Number.isInteger(v))) ? [v] : [];
  if (typeof v !== 'string' || expression(ou, v)) return [];
  return [...new Set(FORMES.flatMap((re) => [...v.matchAll(re)].map((m) => lire(m[1]))))].sort((a, b) => a - b);
}
/** Toutes les valeurs, et les clés écrites comme un montant. @param {any} v @returns {[string, any][]} */
const feuilles = (v, ou = '') => (v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => {
  const cle = /** @type {[string, any][]} */ (montants('', k).length ? [[`${ou} (clé)`, k]] : []);
  return [...cle, ...feuilles(x, ou ? `${ou}.${k}` : k)];
}) : [[ou, v]]);
/** Chemins refusés d'un réglage, et exceptions inutiles. @param {string} n @param {any} c */
export function controler(n, c, permis = PERMIS[n] || {}) {
  const lus = feuilles(c).flatMap(([ou, v]) => { const m = montants(ou, v); return m.length && !NOMBRE_DE_CASES.test(`${n} › ${ou}`) ? [{ ou, m }] : []; });
  return { fautes: lus.filter(({ ou, m }) => !Object.hasOwn(permis, ou) || JSON.stringify(m) !== JSON.stringify(permis[ou].slice(1))).map(({ ou }) => `${n} › ${ou}`),
    inutiles: Object.keys(permis).filter((ou) => !lus.some((x) => x.ou === ou)).map((ou) => `${n} › ${ou}`) };
}
const reglage = (/** @type {string} */ n) => JSON.parse(readFileSync(new URL('../config/' + n, import.meta.url), 'utf8'));

test('72f-1 : aucun montant dans config/ hors des chemins et des valeurs nommés ici ; une exception devenue inutile se retire', () => {
  const r = readdirSync(new URL('../config', import.meta.url)).filter((x) => x.endsWith('.json') && !AILLEURS.includes(x) && !Object.hasOwn(OFFICIELS, x)).map((n) => controler(n, reglage(n)));
  assert.deepEqual(r.flatMap((x) => x.fautes), []);
  assert.deepEqual(r.flatMap((x) => x.inutiles), []);
});

test('72f-2 : ce que l’essai voit et ne voit pas (cas inventés)', () => {
  for (const [ou, v] of /** @type {[string, any][]} */ ([['a.raison', 'payé 12 €'], ['a.note', 'soit 4 k€ par an'], ['a.note', '€ 40'], ['a.note', 'EUR 40'], ['a.regle', 'prime de 11,22'], ['a.montant', 4321], ['a.montant', -150], ['a.taux', 1.5], // inventé
    ['a.note', 'soit 4 321 au total'], ['a.note', 'environ 42k'], ['a.compte', 'solde de 77 €'], ['motifs.X', 'solde de 77 €']])) assert.ok(montants(ou, v).length, `${ou} : ${v}`); // inventé
  for (const [ou, v] of /** @type {[string, any][]} */ ([['a.re', 'compte.{0,20}€ ?12'], ['a.an', 2026], ['a.date', '31/12/2025'], ['a.n', 12], ['a.part', '27,94 %'], ['a.note', 'version 1.2.3']])) assert.deepEqual(montants(ou, v), [], ou); // inventé
  assert.deepEqual(controler('x.json', { a: { '1 234 €': 1 } }, {}).fautes, ['x.json › a (clé)']); // inventé
});

test('72f-4 : un montant ajouté à une phrase permise, ou mis à la place d’un seuil permis, est refusé', () => {
  const c = reglage('calendrier.json'), f = reglage('fci.json');
  c.echeances[26].raison += ' ; payé 1 111 € en 2025'; // inventé
  f.greffe.seuils.micro.ca = 987654; // inventé
  assert.deepEqual(controler('calendrier.json', c).fautes, ['calendrier.json › echeances.26.raison']);
  assert.deepEqual(controler('fci.json', f).fautes, ['fci.json › greffe.seuils.micro.ca']);
});

test('72f-3 : décisions sur les écarts non lues : arrêt, jamais « aucune décision »', () => {
  const p = { 'd.json': { empreinte: 'a'.repeat(64), chemins: ['decisions'] } }, decisions = siLu(() => garder('d.json', { decisions: null }, p).decisions);
  assert.throws(() => ecartsFec({ fec: [], lignes: [], pieces: [], liens: [], cfg: {}, an: 2025, decisions }), /réglage privé non lu : d\.json › decisions/);
});
