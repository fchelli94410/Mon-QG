// Lot A25 (22/12/2026, action 25 de la feuille de route refaire-zero) : deux sortes de pièces qui prouvent les nuits louées, rangées
// en FAITS (api/_faits.js) :
//  - « booking-sejour » : relevé des réservations Booking (CSV « , », une ligne par réservation, n° d'établissement imprimé) ;
//  - « releve-annuel » : relevé fiscal annuel d'une plateforme (DAC7), jours loués et nombre de séjours par bien : Booking (CSV),
//    Airbnb (CSV, une ligne par annonce), Abritel (texte du PDF, un bloc par bien, coupé par des en-têtes de page).
// Valeurs IMPRIMÉES seulement. Le voyageur, l'hôte, ses numéros et ses adresses ne sont JAMAIS gardés (l'adresse du bien ne sert qu'à lire
// son code postal). Colonne absente, ligne coupée, date ou nombre illisible = pièce entière refusée (erreur), jamais une ligne perdue ni 0.
// Année du relevé annuel : période imprimée si la plateforme l'imprime (Abritel), sinon celle du nom de fichier (contrôlée par l'appelant).
// Fonctions pures.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait } from '../../api/_faits.js';
import { ecartJours } from '../../api/_lmnp_nuits.js';
import { texteDesOctets } from './fec.js';
import { lignesCsv } from './abritel.js';

const req = createRequire(import.meta.url);
const LECTEURS = req('../../config/lecteurs.json');
export const VERSION_BOOKING_SEJOUR = LECTEURS['booking-sejour'], VERSION_RELEVE_ANNUEL = LECTEURS['releve-annuel'];
const sha = (/** @type {string | Buffer} */ x) => createHash('sha256').update(x).digest('hex');
const dateReelle = (/** @type {any} */ d) => /^\d{4}-\d\d-\d\d$/.test(String(d)) && new Date(`${d}T00:00:00Z`).toString() !== 'Invalid Date' && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
const entier = (/** @type {any} */ s, /** @type {string} */ quoi) => { if (!/^\d{1,6}$/.test(String(s ?? '').trim())) throw new Error(`${quoi} illisible`); return Number(String(s).trim()); };

/** lignes d'un CSV « , » en objets ; colonnes attendues absentes ou ligne d'une autre longueur = refus
 * @param {string} texte @param {string[]} colonnes @param {string} quoi */
function lignesDe(texte, colonnes, quoi) {
  const l = lignesCsv(texte, ','), tete = (l.shift() || { cells: [] }).cells.map((x) => x.replace(/^\uFEFF/, '').trim());
  const manque = colonnes.filter((c) => tete.filter((x) => x === c).length !== 1);
  if (manque.length) throw new Error(`${quoi} : colonnes absentes ou en double (${manque.join(', ')})`);
  return l.map(({ pos, cells }) => {
    if (cells.length !== tete.length) throw new Error(`${quoi} : ligne coupée ou décalée`);
    return { pos, lire: (/** @type {string} */ c) => String(cells[tete.indexOf(c)] ?? '').trim() };
  });
}
const docDe = (/** @type {any} */ f, /** @type {string} */ version, /** @type {string} */ texte, origine = 'tableur', pages = /** @type {number | null} */ (null)) => {
  const s = sha(f.octets), texteSha = sha(texte);
  return { s, texteSha, doc: /** @type {[string, any]} */ ([cleDoc(s, version), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages, origine, version_code: version, texte_sha: texteSha }]) };
};

const R = { numero: 'Booking number', arrivee: 'Check-in', depart: 'Check-out', nuits: 'Room nights', statut: 'Status', etablissement: 'Hotel id' };
/** Relevé des réservations Booking. @param {{ octets: Buffer, nom: string, id: string, modifie?: string | null }} f */
export function faitsBookingSejours(f) {
  const texte = texteDesOctets(f.octets), { s, texteSha, doc } = docDe(f, VERSION_BOOKING_SEJOUR, texte);
  const faits = lignesDe(texte, Object.values(R), 'Réservations Booking').map(({ pos, lire }) => {
    const numero = lire(R.numero), arrivee = lire(R.arrivee), depart = lire(R.depart), statut = lire(R.statut), etablissement = lire(R.etablissement);
    if (!numero || !statut || !etablissement) throw new Error('Réservations Booking : n°, statut ou établissement vide');
    if (!dateReelle(arrivee) || !dateReelle(depart) || ecartJours(arrivee, depart) <= 0) throw new Error('Réservations Booking : dates du séjour illisibles');
    return /** @type {[string, any]} */ ([cleFait({ type: 'booking-sejour', sha: s, position: pos, version: VERSION_BOOKING_SEJOUR }),
      { reference: numero, texte_sha: texteSha, champs: { etablissement, statut, arrivee, depart, nuits: entier(lire(R.nuits), 'Réservations Booking : nuits') } }]);
  });
  if (!faits.length) throw new Error('Réservations Booking : aucune ligne');
  return { doc, faits };
}

const T4 = [1, 2, 3, 4];
/** @typedef {{ pos: number, reference: string, nuits: number, sejours: number }} Ligne */
/** @type {Record<string, (texte: string) => { lignes: Ligne[], periode: string | null }>} */
const ANNUELS = {
  booking: (texte) => {
    const n = 'Total booked nights per year', q = T4.map((t) => `Number of paid bookings with check-out date in Q${t}`);
    return { periode: null, lignes: lignesDe(texte, ['Property ID', n, ...q], 'Relevé annuel Booking').map(({ pos, lire }) => ({ pos, reference: lire('Property ID'), nuits: entier(lire(n), 'Relevé annuel Booking : nuits'),
      sejours: q.reduce((t, c) => t + entier(lire(c), 'Relevé annuel Booking : séjours'), 0) })) };
  },
  airbnb: (texte) => {
    const q = T4.map((t) => `Q${t}Checkins`);
    return { periode: null, lignes: lignesDe(texte, ['listingId', 'rentedDays', ...q], 'Relevé annuel Airbnb').map(({ pos, lire }) => ({ pos, reference: lire('listingId'), nuits: entier(lire('rentedDays'), 'Relevé annuel Airbnb : nuits'),
      sejours: q.reduce((t, c) => t + entier(lire(c), 'Relevé annuel Airbnb : séjours'), 0) })) };
  },
  // un bloc par bien : « Adresse du bien N : … 99999 », « Jours loués N : n », puis quatre « Nombre d'activités … trimestre : n »
  // (les montants s'écrivent « trimestre: EUR … ») ; l'adresse en tête de chaque page est celle de l'hôte, jamais lue ici
  abritel: (texte) => {
    const periodes = [...new Set([...texte.matchAll(/Reporting period - (\d\d\/\d\d\/\d{4} - \d\d\/\d\d\/\d{4})/g)].map((m) => m[1]))];
    if (periodes.length !== 1) throw new Error('Relevé annuel Abritel : période illisible');
    const debuts = [...texte.matchAll(/Adresse du bien (\d+)\s*:/g)];
    const annonces = new Set([...texte.matchAll(/Relevant Activity (\d+)\s*\//g)].map((m) => m[1]));
    if (!debuts.length || debuts.length !== annonces.size || debuts.some((m, i) => Number(m[1]) !== i + 1)) throw new Error('Relevé annuel Abritel : bloc d\'un bien introuvable');
    return { periode: periodes[0], lignes: debuts.map((m, i) => {
      const n = m[1], bloc = texte.slice(m.index, i + 1 < debuts.length ? debuts[i + 1].index : undefined);
      const adresse = (/^Adresse du bien \d+\s*:([\s\S]*?)Land Registration Number/.exec(bloc) || [])[1] || '';
      const cp = [...adresse.matchAll(/(?<!\d)\d{5}(?!\d)/g)].map((x) => x[0]), jours = [...bloc.matchAll(new RegExp(`Jours loués ${n}\\s*:\\s*(\\S+)`, 'g'))].map((x) => x[1]);
      const sejours = [...bloc.matchAll(/Nombre d['’]activités[^:]*trimestre\s*:\s*(\S+)/g)].map((x) => entier(x[1], 'Relevé annuel Abritel : séjours'));
      if (new Set(cp).size !== 1 || jours.length !== 1 || sejours.length !== 4) throw new Error('Relevé annuel Abritel : bloc d\'un bien illisible');
      return { pos: /** @type {number} */ (m.index), reference: cp[0], nuits: entier(jours[0], 'Relevé annuel Abritel : jours loués'), sejours: sejours.reduce((a, b) => a + b, 0) };
    }) };
  }
};
export const PLATEFORMES_ANNUELLES = Object.keys(ANNUELS);
/** Relevé fiscal annuel d'une plateforme ; pages = texte du PDF (Abritel), null pour un CSV
 * @param {string} plateforme @param {{ octets: Buffer, nom: string, id: string, modifie?: string | null }} f @param {string[] | null} [pages] */
export function faitsReleveAnnuel(plateforme, f, pages = null) {
  if (!Object.hasOwn(ANNUELS, plateforme)) throw new Error('Relevé annuel : plateforme sans lecteur');
  const texte = pages ? pages.join('\n') : texteDesOctets(f.octets), { s, texteSha, doc } = docDe(f, VERSION_RELEVE_ANNUEL, texte, pages ? 'texte' : 'tableur', pages ? pages.length : null);
  const { lignes, periode } = ANNUELS[plateforme](texte);
  if (!lignes.length || lignes.some((l) => !l.reference)) throw new Error('Relevé annuel : aucune ligne, ou ligne sans identifiant');
  return { doc, faits: lignes.map((l) => /** @type {[string, any]} */ ([cleFait({ type: 'releve-annuel', sha: s, position: l.pos, version: VERSION_RELEVE_ANNUEL }),
    { reference: l.reference, periode_imprimee: periode, texte_sha: texteSha, champs: { plateforme, nuits: l.nuits, sejours: l.sejours } }])) };
}
