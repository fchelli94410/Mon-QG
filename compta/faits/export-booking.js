// Lot export-booking-2026-1 (27/12/2026) : export « Relevé de versements AAAA » de Booking (CSV « , »), un seul fichier pour tous les
// établissements, rangé en FAITS « export-booking » (api/_faits.js), puis rendu bien par bien dans la forme des récapitulatifs mensuels
// (compta/faits/releves-taxe.js), que les preuves de versement, la taxe de séjour et la TVA des commissions lisent déjà.
//  - une ligne « (Payout) » = le virement : elle sert au contrôle de la somme, jamais comptée comme un séjour ;
//  - dépôt de garantie et ajustement de commission : comptés dans le versement (« hors »), jamais dans un loyer ;
//  - valeurs IMPRIMÉES seulement ; ni nom d'établissement, ni titulaire, ni compte bancaire gardés. Une ligne qui ne tombe pas juste = fichier
//    entier refusé. Fonctions pures. Cas : docs/lancements/LOT-export-booking-2026-1.json.
import { createRequire } from 'node:module';
import { dateOk } from '../preuves/ligne-fec.js';
import { lignesCsv } from './abritel.js';
import { texteDesOctets } from './fec.js';
import { cts, lireCsv } from './releves-taxe.js';

const req = createRequire(import.meta.url);
export const VERSION_EXPORT_BOOKING = req('../../config/lecteurs.json')['export-booking'];
const QUOI = 'Export Booking', VIREMENT = '(Payout)', SEJOUR = 'Réservation', HORS = ['Dépôt de garantie', 'Ajustement de la commission'], DEVISE = 'EUR';
const COLONNES = { type: 'Type/Type de transaction', versement: 'Libellé de relevé', numero: 'Numéro de référence', arrivee: "Date d'arrivée", depart: 'Date de départ', statut: 'Statut de la réservation', etablissement: "Identifiant de l'établissement",
  brut: 'Montant brut', taxe: 'Taxe de séjour', commission: 'Commission', frais: 'Frais de service de paiement', tva: 'TVA', taxes: 'Taxes', devise: 'Devise de la transaction', taux: 'Taux de change', net: 'Montant payable', verse: 'Montant du versement',
  devise_versement: 'Devise de versement', paye_le: 'Date du versement', prestataire: 'Prestataire de paiement' };
const courbe = (/** @type {string} */ s) => s.replaceAll("'", '’');
const refus = (/** @type {string} */ raison) => new Error(`${QUOI} : ${raison}`);

/** « - » = absent @param {string} s @param {string} quoi */
const montantOuVide = (s, quoi) => (s === '-' ? null : cts(s, `${QUOI} : ${quoi}`));
/** @param {string} s @param {string} quoi */
const jour = (s, quoi) => { if (!dateOk(s)) throw refus(`${quoi} illisible`); return s; };

/** noms des colonnes tels que le fichier les imprime : Booking mêle les deux apostrophes ; les deux formes à la fois = colonne en double @param {Buffer} octets */
function colonnesDuFichier(octets) {
  const tete = (lignesCsv(texteDesOctets(octets), ',')[0] || { cells: [] }).cells.map((x) => x.replace(/^\uFEFF/, '').trim());
  return Object.fromEntries(Object.entries(COLONNES).map(([k, nom]) => {
    const vues = tete.filter((x) => courbe(x) === courbe(nom));
    if (vues.length > 1) throw refus(`colonnes absentes ou en double (${nom})`);
    return [k, vues[0] || nom];
  }));
}

/** @param {import('./releves-taxe.js').Fichier} f */
export function faitsExportBooking(f) {
  const largeur = (lignesCsv(texteDesOctets(f.octets), ',')[0] || { cells: [] }).cells.length;
  /** @type {Map<string, { montant: number, somme: number, date: string, etablissement: string, lignes: number }>} */ const virements = new Map();
  const commun = (/** @type {(k: string) => string} */ lire) => {
    const versement = lire('versement'), etablissement = lire('etablissement');
    if (!versement || versement === '-') throw refus('identifiant du versement vide');
    if (!/^\d+$/.test(etablissement)) throw refus('identifiant de l\'établissement illisible');
    if (lire('devise_versement') !== DEVISE) throw refus('devise du versement autre que l\'euro');
    return { versement, etablissement, date: jour(lire('paye_le'), 'date du versement') };
  };
  const lu = lireCsv(f, 'export-booking', VERSION_EXPORT_BOOKING, ',', QUOI, colonnesDuFichier(f.octets), (lire) => {
    const type = lire('type'), hors = HORS.includes(type), c = commun(lire), v = virements.get(c.versement);
    if (!hors && type !== SEJOUR) throw refus('type de ligne inconnu');
    if (!v) throw refus('versement sans sa ligne « (Payout) »');
    if (v.date !== c.date || v.etablissement !== c.etablissement) throw refus('deux dates ou deux établissements dans un versement');
    if (lire('devise') !== DEVISE || !/^1(\.0+)?$/.test(lire('taux'))) throw refus('devise de la ligne autre que l\'euro, ou taux de change autre que 1');
    if (montantOuVide(lire('tva'), 'TVA') || montantOuVide(lire('taxes'), 'taxes')) throw refus('TVA ou taxes imprimées : ligne non comprise');
    const [taxe, commission, frais] = ['taxe', 'commission', 'frais'].map((k) => montantOuVide(lire(k), k)), brut = cts(lire('brut'), `${QUOI} : montant brut`), net = cts(lire('net'), `${QUOI} : montant payable`);
    if (!hors && (commission === null || frais === null)) throw refus('commission ou frais d\'un séjour absents');
    if (brut + (taxe || 0) + (commission || 0) + (frais || 0) !== net) throw refus('brut, taxe, commission et frais différents du montant payable');
    v.somme += net; v.lignes += 1;
    const dates = ['arrivee', 'depart'].map((k) => (hors && lire(k) === '-' ? null : jour(lire(k), k === 'arrivee' ? 'date d\'arrivée' : 'date de départ')));
    return { reference: lire('numero'), devise: DEVISE, date: c.date, montant: brut, champs: { type, etablissement: c.etablissement, statut: lire('statut'), prestataire: lire('prestataire'), arrivee: dates[0], depart: dates[1], versement: c.versement, taxe, commission, frais, net } };
  }, (cells, lire) => {
    if (lire('type') !== VIREMENT || cells.length !== largeur) return false;
    const { versement, etablissement, date } = commun(lire);
    if (virements.has(versement)) throw refus('versement en double');
    virements.set(versement, { montant: cts(lire('verse'), `${QUOI} : montant du versement`), somme: 0, date, etablissement, lignes: 0 });
    return true;
  });
  if (!lu.faits.length) throw refus('aucune ligne');
  if (lu.faits.some(([, x]) => !/^\d+$/.test(x.reference))) throw refus('n° de réservation illisible');
  if ([...virements.values()].some((v) => !v.lignes || v.somme !== v.montant)) throw refus('versement différent de la somme de ses lignes');
  return lu;
}

const PLUSIEURS = 'plusieurs exports des versements Booking pour l\'année, aucun ne contient tous les versements des autres : aucun retenu', AUTRE = 'un autre export de l\'année est aussi dans le dossier', SANS_LIGNE = 'export des versements Booking sans ligne', INCONNU = 'établissement de l\'export Booking d\'aucun bien de la configuration, ou de deux biens';
/** ligne de l'export dans la forme d'un récapitulatif mensuel (valeurs attendues : config/taxe-tva.json › taxeSejour.plateformes.booking.attendu) @param {any} v */
const enRecap = (v) => ({ ...v, champs: { ...v.champs, statut: v.champs.statut === 'OK' ? 'ok' : v.champs.statut, statut_paiement: /^Booking\.com( |$)/.test(v.champs.prestataire) ? 'by_booking' : v.champs.prestataire } });

/** versements d'un export, chacun avec TOUTES ses lignes telles qu'imprimées (dépôts et ajustements compris), sans leur ordre ni l'empreinte du fichier @param {any} p @returns {Map<string, string>} */
function versementsEntiers(p) {
  /** @type {Map<string, string[]>} */ const par = new Map();
  for (const [, v] of p.faits) {
    const ligne = JSON.stringify([v.reference, v.date, v.montant, v.devise, Object.entries(v.champs).sort(([a], [b]) => (a < b ? -1 : 1))]);
    par.set(v.champs.versement, [...(par.get(v.champs.versement) || []), ligne]);
  }
  return new Map([...par].map(([k, l]) => [k, l.sort().join('\n')]));
}
/** lot export-booking-2026-2 : l'export qui contient, à l'identique, tous les versements de chaque autre ; null = aucun. Le nom et sa date ne décident
 * jamais ; même contenu sous deux noms : toujours le même des deux @param {any[]} exports documents différents */
function lePlusComplet(exports) {
  const l = [...exports].sort((a, b) => (String(a.doc) < String(b.doc) ? -1 : 1)).map((p) => ({ p, v: versementsEntiers(p) }));
  return (l.find((x) => l.every((y) => [...y.v].every(([k, lignes]) => x.v.get(k) === lignes))) || { p: null }).p;
}

/**
 * Pièces du jeu « taxe-tva », chaque export Booking remplacé par une pièce « versements-booking » par bien ; sans export, la liste rendue est la
 * même ; plusieurs exports de l'année : le plus complet, ou aucun (lePlusComplet). Un bien sans ligne n'a pas de pièce : rien n'est lu pour lui, tout reste à prouver.
 * @param {any[]} pieces avec leurs faits @param {{ id: string, nuits?: any }[]} biens configTaxeTva().biens
 * @returns {any[]} « hors » = sommes des versements du bien qui ne sont pas un séjour
 */
export function versementsDesExports(pieces, biens) {
  const lus = pieces.filter((p) => p.sorte === 'export-booking');
  if (!lus.length) return pieces;
  const autres = pieces.filter((p) => p.sorte !== 'export-booking'), uns = lus.filter((p, i) => !p.doc || lus.findIndex((x) => x.doc === p.doc) === i);
  const mauvais = uns.filter((p) => p.illisible || !p.faits.length), un = mauvais.length ? null : lePlusComplet(uns);
  const etablissements = (/** @type {any} */ b) => ((b.nuits && b.nuits.booking) || []).map(String), avec = biens.filter((b) => etablissements(b).length);
  const siens = (/** @type {any} */ v) => avec.filter((b) => etablissements(b).includes(v.champs.etablissement));
  const raison = mauvais.length ? [...new Set([...mauvais.map((p) => p.illisible || SANS_LIGNE).sort(), ...(uns.length > 1 ? [AUTRE] : [])])].join(' ; ') : !un ? PLUSIEURS : un.faits.some((/** @type {[string, any]} */ [, v]) => siens(v).length !== 1) ? INCONNU : null;
  const piece = (/** @type {any} */ b, /** @type {any} */ x) => ({ ...(un || uns[0]), sorte: 'versements-booking', bien: b.id, ...x });
  if (raison) return [...autres, ...avec.map((b) => piece(b, { doc: null, illisible: raison, faits: [] }))];
  return [...autres, ...avec.flatMap((b) => {
    const l = un.faits.filter((/** @type {[string, any]} */ [, v]) => siens(v)[0] === b);
    if (!l.length) return [];
    return [piece(b, { faits: l.filter((/** @type {[string, any]} */ [, v]) => v.champs.type === SEJOUR).map((/** @type {[string, any]} */ [k, v]) => [k, enRecap(v)]),
      hors: l.filter((/** @type {[string, any]} */ [, v]) => v.champs.type !== SEJOUR).map((/** @type {[string, any]} */ [, v]) => ({ type: v.champs.type, versement: v.champs.versement, date: v.date, net: v.champs.net })) })];
  })];
}
