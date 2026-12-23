// Étape 72, lot 72f : aucun montant de l'utilisateur dans config/ (dépôt public). Tout nombre écrit comme un montant (€, centimes, 100 ou
// plus) est refusé, sauf s'il est nommé ici, fichier et chemin exact, avec sa raison ; les fichiers de textes officiels sont nommés entiers.
// Le message donne le chemin, jamais la valeur (journal public).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { siLu, garder } from '../api/_prive.js';
import { ecartsFec } from '../compta/preuves/ecarts.js';

/** Fichiers entiers de textes officiels ou de taux publics : aucun chiffre de l'utilisateur n'a de raison d'y être. */
const OFFICIELS = { 'fiscalite.json': 'barèmes et seuils de la loi', 'taux-bce.json': 'taux publiés par la BCE' };
const LOI = 'seuil ou montant de la loi', FORMAT = 'nombre de cases d’un imprimé', JOURS = 'nombre de jours ou d’heures', PLACE = 'taille de la base en Mo';
/** @type {Record<string, Record<string, string>>} */
const PERMIS = {
  'boites.json': { 'boites.1.imap.port': 'port de messagerie' },
  'calendrier.json': { ...Object.fromEntries(['6.titreEcran', '10.source', '10.noteEcran', '15.source', '16.source', '18.condition', '18.source', '19.condition', '19.source', '20.condition', '20.source', '21.condition', '21.raison',
    '26.condition', '26.raison', '26.source', '26.noteEcran', '27.condition', '27.raison'].map((x) => ['echeances.' + x, LOI])), 'finRegimeSimplifieTVA.source': LOI },
  'cases-2042.json': Object.fromEntries(['2042', '2042 C', '2042 C PRO', '2042 RICI'].map((x) => [`imprimes.${x}.nombre`, FORMAT])),
  'classement.json': { fenetreJours: JOURS, 'quotesParts.montevrain-pret.den': 'part, pas un montant' },
  'classement-entites.json': { 'entites.FCI.documents.8.motif': 'expression de recherche' },
  'decisions-compta.json': { 'choix.24.choix': LOI, 'choix.31.choix': 'arrondi à l’euro', 'choix.32.choix': LOI, 'choix.32.passage': LOI, 'choix.37.choix': LOI },
  'factures.json': Object.fromEntries(['GBP', 'CHF'].flatMap((d) => ['2024', '2025', '2026', 'defaut'].map((a) => [`devises.taux.${d}.${a}`, 'taux de change public']))),
  'fci.json': { 'tva.periodiciteLue.2027.source': LOI, ...Object.fromEntries(['micro.bilan', 'micro.ca', 'petite.bilan', 'petite.ca'].map((x) => ['greffe.seuils.' + x, LOI])) },
  'fin-lmnp.json': { 'sorties.elimination_car': 'nombre de caractères', 'part_privee.motifs_taux.source': 'exemple de format', 'charges_avance.mentions.3.motif': 'expression de recherche', 'acquisitions.contrepartie_exploitant.sources.2.dit': 'exemple cité d’un site public',
    'acquisitions.ouverture_prouvee.statuts.egal-euro': 'écart permis en centimes', 'acquisitions.durees_usuelles.natures.7.charge.plafond_centimes': LOI, 'acquisitions.durees_usuelles.natures.7.charge.choix': LOI,
    'impots_taxes.biens_a_part.montevrain.parts.2025.num': 'part, pas un montant', 'impots_taxes.biens_a_part.montevrain.parts.2025.den': 'part, pas un montant' },
  'fraicheur.json': { 'robots.5.maxHeures': JOURS },
  'imprimes-2026.json': { 'imprimes.2572-SD.nombre': FORMAT, 'imprimes.2777-SD.nombre': FORMAT },
  'intermediaires.json': { 'sources.5._faits': 'zéro euro', 'sources.5.banque.apresJours': JOURS },
  'journal-entites.json': { 'lmnp.comptes_pieces._source': LOI, 'lmnp.comptes_pieces.plafond_consommable': LOI },
  'lecteurs.json': { _source: 'exemple de format' },
  'liasse-2031.json': { 'modeles.2025.2.lignes.7': LOI, 'modeles.2025.2.lignes.10': LOI },
  'liasse-cases.json': { minimum: FORMAT },
  'liasse_is.json': { note_totaux: 'arrondi à l’euro' },
  'memoire-mails.json': { base_max_mo: PLACE },
  'mesures-2026.json': Object.fromEntries([1, 3, 4, 5, 7, 8, 10, 11, 12, 14, 15, 18].map((i) => [`declarations.${i}.cases.nombre`, FORMAT])),
  'organisation.exemple.json': { 'base.limite_mo': PLACE }, 'organisation.json': { 'base.limite_mo': PLACE },
  'perso.json': { 'releves.dons.noteRelecture': 'exemple de format' },
  'pointage.json': { ...Object.fromEntries([0, 7, 8, 9, 14].map((i) => [`fournisseurs.${i}.2`, JOURS])), 'entrees.seuilMixte': 'seuil d’alerte rond' },
  'profil.json': { 'signature.1': 'téléphone (retiré au lot des identifiants)' },
  'suivi.json': { 'prealables.2.quoi': 'plafond de dépense d’une relecture, pas une donnée des comptes' },
  'taxe-tva.json': { 'tva.franchise.conditions.annee_precedente': LOI, 'tva.franchise.conditions.annee': LOI, 'tva.franchise.conditions.autres_services': LOI },
};
// config/lmnp.json et commun.json : essai 72e-4, plus serré (compare aussi au jeu privé).
const AILLEURS = ['lmnp.json', 'commun.json'];

/** @param {any} v @returns {[string, any][]} */
const feuilles = (v, ou = '') => (v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => feuilles(x, ou ? `${ou}.${k}` : k)) : [[ou, v]]);
const annee = (/** @type {number} */ x) => Number.isInteger(x) && x >= 1990 && x < 2100;
/** Sorte de montant vue dans une valeur, ou null. Une expression de recherche ({ re }, motif) n'est pas une phrase. @param {string} ou @param {any} v */
export function montant(ou, v) {
  if (typeof v === 'number') return !annee(v) && (Math.abs(v) >= 100 || (Math.abs(v) >= 1 && !Number.isInteger(v))) ? 'nombre' : null;
  if (typeof v !== 'string' || /(?:^|\.)(?:re|reRecu|contrat|compte)$|^motifs\./.test(ou)) return null;
  if (/\d\s*[kM]?(?:€|EUR\b|euros?\b)|(?:€|\bEUR)\s*\d/i.test(v)) return 'euros';
  return /\d[.,]\d\d(?![\d%]| ?%)(?!\.\d)/.test(v) ? 'centimes' : null;
}
const vus = (/** @type {string} */ n, /** @type {any} */ c) => feuilles(c).flatMap(([ou, v]) => { const m = montant(ou, v); return m ? [[ou, m]] : []; });

test('72f-1 : aucun montant dans config/ hors des chemins nommés ici ; une exception devenue inutile se retire', () => {
  const fautes = [], inutiles = [];
  for (const n of readdirSync(new URL('../config', import.meta.url)).filter((x) => x.endsWith('.json') && !AILLEURS.includes(x) && !Object.hasOwn(OFFICIELS, x))) {
    const lus = vus(n, JSON.parse(readFileSync(new URL('../config/' + n, import.meta.url), 'utf8'))), permis = PERMIS[n] || {};
    fautes.push(...lus.filter(([ou]) => !Object.hasOwn(permis, ou)).map(([ou, m]) => `${n} › ${ou} (${m})`));
    inutiles.push(...Object.keys(permis).filter((ou) => !lus.some(([x]) => x === ou)).map((ou) => `${n} › ${ou}`));
  }
  assert.deepEqual(fautes, []);
  assert.deepEqual(inutiles, []);
});

test('72f-2 : ce que l’essai voit et ne voit pas (cas inventés)', () => {
  for (const [ou, v] of /** @type {[string, any][]} */ ([['a.raison', 'payé 12 €'], ['a.note', 'soit 4 k€ par an'], ['a.note', '€ 40'], ['a.note', 'EUR 40'], ['a.regle', 'prime de 11,22'], ['a.montant', 4321], ['a.montant', -150], ['a.taux', 1.5]])) assert.ok(montant(ou, v), `${ou} doit être vu`); // inventé
  for (const [ou, v] of /** @type {[string, any][]} */ ([['a.re', 'compte.{0,20}€ ?12'], ['a.an', 2026], ['a.date', '31/12/2025'], ['a.n', 12], ['a.part', '27,94 %'], ['a.note', 'version 1.2.3']])) assert.equal(montant(ou, v), null, ou); // inventé
});

test('72f-3 : décisions sur les écarts non lues : arrêt, jamais « aucune décision »', () => {
  const p = { 'd.json': { empreinte: 'a'.repeat(64), chemins: ['decisions'] } }, decisions = siLu(() => garder('d.json', { decisions: null }, p).decisions);
  assert.throws(() => ecartsFec({ fec: [], lignes: [], pieces: [], liens: [], cfg: {}, an: 2025, decisions }), /réglage privé non lu : d\.json › decisions/);
});
