// Lot A-55-56 (22/12/2026, action 55) : deux relevés des plateformes qui impriment la taxe de séjour, rangés en FAITS (api/_faits.js) :
//  - « taxe-abritel » : rapport officiel d'Abritel « taxe de séjour (arrivées AAAA) » (CSV « ; »), une ligne par réservation et par
//    juridiction : taxe perçue et versée par Abritel, taxe perçue et versée par l'exploitant ;
//  - « versement-booking » : récapitulatif mensuel des versements de Booking (CSV « , »), une ligne par réservation : taxe, montant,
//    commission, frais, net, date et identifiant du versement. Aucun n° d'établissement n'y est imprimé : le bien vient du dossier (config).
//  - « paiement-abritel » (lot A-55d) : « Rapport de paiement » d'Abritel (CSV « , »), une ligne par paiement : revenus, commission, frais de
//    transaction, taxe versée par Abritel, montant à régler. Montant « Inconnu » = laissé vide et dit (inconnus), fichier gardé.
// L'export Airbnb d'un autre profil se lit avec le lecteur existant (compta/faits/airbnb.js).
// Valeurs IMPRIMÉES seulement ; le nom du voyageur et l'adresse ne sont JAMAIS gardés. Colonne absente, ligne coupée, date ou montant
// illisible = fichier entier refusé (erreur), jamais une ligne perdue ni 0. Fonctions pures.
// Même lecture de CSV pour l'export de l'année de Booking (compta/faits/export-booking.js).
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait } from '../../api/_faits.js';
import { dateLongue, montant } from '../preuves/pieces.js';
import { texteDesOctets } from './fec.js';
import { lignesCsv } from './abritel.js';

const req = createRequire(import.meta.url);
const LECTEURS = req('../../config/lecteurs.json');
export const VERSION_TAXE_ABRITEL = LECTEURS['taxe-abritel'], VERSION_VERSEMENT_BOOKING = LECTEURS['versement-booking'], VERSION_PAIEMENT_ABRITEL = LECTEURS['paiement-abritel'];
const sha = (/** @type {string | Buffer} */ x) => createHash('sha256').update(x).digest('hex');
/** @typedef {{ octets: Buffer, nom: string, id: string, modifie?: string | null }} Fichier */

const MOIS_COURTS = /** @type {Record<string, string>} */ ({ 'janv.': 'janvier', 'févr.': 'février', 'avr.': 'avril', 'juil.': 'juillet', 'sept.': 'septembre', 'oct.': 'octobre', 'nov.': 'novembre', 'déc.': 'décembre' });
/** « 28 nov. 2025 », « 1 août 2025 », « 6 janvier 2025 » → AAAA-MM-JJ ; jour impossible = illisible @param {string} s @param {string} quoi */
function dateLue(s, quoi) {
  const d = dateLongue(String(s).trim().replace(/^(\d{1,2}\s+)(\S+\.)(?=\s)/, (t, j, m) => (MOIS_COURTS[m.toLowerCase()] ? j + MOIS_COURTS[m.toLowerCase()] : t)));
  if (!d || new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) !== d) throw new Error(`${quoi} illisible`);
  return d;
}
export const cts = (/** @type {string} */ s, /** @type {string} */ quoi) => { const m = montant(s); if (m == null || !Number.isInteger(m)) throw new Error(`${quoi} illisible`); return m; };

/**
 * Lit un CSV en faits. @param {Fichier} f @param {string} type @param {string} version @param {string} sep @param {string} quoi
 * @param {Record<string, string>} colonnes @param {(lire: (k: string) => string) => any} fait @param {(cells: string[], lire: (k: string) => string) => boolean} [note] ligne de note, écartée
 */
export function lireCsv(f, type, version, sep, quoi, colonnes, fait, note = () => false) {
  const s = sha(f.octets), texte = texteDesOctets(f.octets), texteSha = sha(texte), l = lignesCsv(texte, sep);
  const tete = (l.shift() || { cells: [] }).cells.map((x) => x.replace(/^\uFEFF/, '').trim());
  const manque = Object.values(colonnes).filter((c) => tete.filter((x) => x === c).length !== 1);
  if (manque.length) throw new Error(`${quoi} : colonnes absentes ou en double (${manque.join(', ')})`);
  const lireDans = (/** @type {string[]} */ cells) => (/** @type {string} */ k) => String(cells[tete.indexOf(colonnes[k])] ?? '').trim();
  const faits = l.filter(({ cells }) => !note(cells, lireDans(cells))).map(({ pos, cells }) => {
    if (cells.length !== tete.length) throw new Error(`${quoi} : ligne coupée ou décalée`);
    const v = fait(lireDans(cells));
    if (!v.reference) throw new Error(`${quoi} : n° de réservation vide`);
    return /** @type {[string, any]} */ ([cleFait({ type, sha: s, position: pos, version }), { ...v, texte_sha: texteSha }]);
  });
  const doc = /** @type {[string, any]} */ ([cleDoc(s, version), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: null, origine: 'tableur', version_code: version, texte_sha: texteSha }]);
  return { doc, faits };
}

const PAR_ELLE = 'Taxes perçues et versées par Abritel | ', PAR_VOUS = 'Taxes perçues et versées par vous | ';
const A = { propriete: 'N° de propriété', numero: 'N° de réservation', arrivee: "Date d'arrivée", depart: 'Date de départ', nuits: 'Nombre de nuits', lieu: 'Nom de la juridiction', niveau: 'Niveau de juridiction', type: 'Type de taxe',
  envoyee: `${PAR_ELLE}Taxes envoyées à Abritel`, devise: `${PAR_ELLE}Devise`, versee: `${PAR_ELLE}Taxes versées par Abritel`, devise_locale: `${PAR_ELLE}Devise locale`,
  vous_envoyee: `${PAR_VOUS}Taxes qui vous sont envoyées`, vous_versee: `${PAR_VOUS}Taxes versées par vous*` };
/** Rapport de taxe de séjour d'Abritel (la dernière ligne est une note « * … » d'une seule cellule). @param {Fichier} f */
export const faitsTaxeAbritel = (f) => lireCsv(f, 'taxe-abritel', VERSION_TAXE_ABRITEL, ';', 'Taxe de séjour Abritel', A, (lire) => {
  if (!/^\d{1,3}$/.test(lire('nuits'))) throw new Error('Taxe de séjour Abritel : nuits illisibles');
  return { reference: lire('numero'), devise: lire('devise'), champs: { propriete: lire('propriete'), arrivee: dateLue(lire('arrivee'), 'Taxe de séjour Abritel : arrivée'), depart: dateLue(lire('depart'), 'Taxe de séjour Abritel : départ'), nuits: Number(lire('nuits')),
    juridiction: `${lire('lieu')} | ${lire('niveau')} | ${lire('type')}`, devise_locale: lire('devise_locale'), ...Object.fromEntries(['envoyee', 'versee', 'vous_envoyee', 'vous_versee'].map((k) => [k, cts(lire(k), 'Taxe de séjour Abritel : taxe')])) } };
}, (cells) => cells.length === 1 && cells[0].startsWith('*'));

const B = { type: 'Type', numero: 'Numéro de réservation', arrivee: 'Arrivée', depart: 'Checkout', statut: 'Statut de la réservation', devise: 'Devise', taxe: 'Taxe de séjour', statut_paiement: 'Statut du paiement', montant: 'Montant',
  commission: 'Commission', frais: 'Frais de service de paiement', net: 'Net', paye_le: 'Date du paiement', versement: 'Identifiant du paiement' };
/** Récapitulatif mensuel des versements de Booking. @param {Fichier} f */
export const faitsVersementsBooking = (f) => lireCsv(f, 'versement-booking', VERSION_VERSEMENT_BOOKING, ',', 'Versements Booking', B, (lire) => {
  if (!lire('versement')) throw new Error('Versements Booking : identifiant du paiement vide');
  return { reference: lire('numero'), devise: lire('devise'), date: dateLue(lire('paye_le'), 'Versements Booking : date du paiement'), montant: cts(lire('montant'), 'Versements Booking : montant'),
    champs: { type: lire('type'), statut: lire('statut'), statut_paiement: lire('statut_paiement'), arrivee: dateLue(lire('arrivee'), 'Versements Booking : arrivée'), depart: dateLue(lire('depart'), 'Versements Booking : départ'), versement: lire('versement'),
      ...Object.fromEntries(['taxe', 'commission', 'frais', 'net'].map((k) => [k, cts(lire(k), `Versements Booking : ${k}`)])) } };
});

const MOIS_ANGLAIS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** « 21 Feb 2025 » → AAAA-MM-JJ @param {string} s @param {string} quoi */
function dateAnglaise(s, quoi) {
  const m = /^(\d{1,2}) ([A-Z][a-z]{2}) (\d{4})$/.exec(s), n = m ? MOIS_ANGLAIS.indexOf(m[2]) + 1 : 0;
  if (!m || !n) throw new Error(`${quoi} illisible`);
  const d = `${m[3]}-${String(n).padStart(2, '0')}-${m[1].padStart(2, '0')}`, t = new Date(`${d}T00:00:00Z`);
  if (Number.isNaN(t.getTime()) || t.toISOString().slice(0, 10) !== d) throw new Error(`${quoi} illisible`);
  return d;
}
const P = { operation: 'Numéro de réference', numero: 'Numéro de réservation', arrivee: 'Arrivée', depart: 'Départ', type: 'Type de Paiement', propriete: "Numéro de l'annonce", autre_taxe: 'Taxe', devise: 'Devise', revenus: 'Vos Revenus',
  commission: 'Frais de Commission', tva: 'TVA sur Commission', frais: 'Frais de transaction', taxe: 'Taxe de séjour (versée par Abritel® - HomeAway™)', vous: 'Taxe de séjour (versée par vous)', regler: 'Montant à régler' };
const MONTANTS_P = ['autre_taxe', 'revenus', 'commission', 'tva', 'frais', 'taxe', 'vous', 'regler'];
/** Rapport de paiement d'Abritel ; « Paiement par lot » sans n° de réservation = total d'un virement, écarté. @param {Fichier} f */
export const faitsPaiementsAbritel = (f) => lireCsv(f, 'paiement-abritel', VERSION_PAIEMENT_ABRITEL, ',', 'Paiements Abritel', P, (lire) => {
  const inconnus = MONTANTS_P.filter((k) => /^inconnu$/i.test(lire(k)));
  return { reference: lire('numero'), devise: lire('devise'), champs: { operation: lire('operation'), type: lire('type'), propriete: lire('propriete').replace(/^="(.*)"$/, '$1'),
    arrivee: dateAnglaise(lire('arrivee'), 'Paiements Abritel : arrivée'), depart: dateAnglaise(lire('depart'), 'Paiements Abritel : départ'),
    ...Object.fromEntries(MONTANTS_P.map((k) => [k, lire(k) === '' || inconnus.includes(k) ? null : cts(lire(k), `Paiements Abritel : ${P[/** @type {keyof typeof P} */ (k)]}`)])), inconnus: inconnus.join(',') } };
}, (_cells, lire) => lire('numero') === '' && lire('type') === 'Paiement par lot');
