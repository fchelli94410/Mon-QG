// Lot nuits-booking-mois-1 (28/12/2026, étape 76) : depuis 2026, les réservations Booking arrivent en relevés MENSUELS, un classeur par
// mois de départ pour tous les biens (config/papiers-annee.json › nuits). Rangés à part (type de fait « booking-mois », liste
// « releves_mois » du jeu des nuits) : la taxe de séjour et les années d'avant ne les voient pas.
//  - faitsBookingMois : une ligne par réservation, valeurs IMPRIMÉES seulement ; voyageur, montants et adresse jamais gardés ; colonne
//    absente, ligne incomplète, autre format ou deux feuilles remplies = relevé entier refusé (erreur), jamais une ligne perdue ;
//  - etatMois : à CHAQUE calcul (un fichier peut être renommé sans être relu), un relevé sert seulement si tous ses départs sont dans le
//    mois de son nom ; deux versions différentes d'un mois = à vérifier ; ligne sans n° de facture = mois pas encore arrêté ;
//  - sourceMois : pour un bien, les mois prouvés sont ceux dont le relevé porte au moins une ligne de ce bien. Un relevé sans ligne du
//    bien ne prouve pas 0 nuit : c'est dit.
// Limites dites : un séjour de plus de 30 nuits et plus long que tous ceux déjà lus ne se voit pas tant que le relevé de son mois de départ
// n'est pas là ; un relevé manquant au milieu des autres rend donc incomplets tous les mois d'avant. Un séjour de plus de 90 nuits demande
// un relevé que le dossier de l'année suivante ne donne pas (mois_suivants) : les derniers mois restent incomplets.
// Fonctions pures.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait } from '../../api/_faits.js';
import { ecartJours, moisBesoin, MOYENNE_DUREE } from '../../api/_lmnp_nuits.js';
import { texteTableur } from './texte-office.js';

const req = createRequire(import.meta.url);
export const TYPE_BOOKING_MOIS = 'booking-mois', VERSION_BOOKING_MOIS = req('../../config/lecteurs.json')[TYPE_BOOKING_MOIS];
const sha = (/** @type {string | Buffer} */ x) => createHash('sha256').update(x).digest('hex');
const MOIS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** « 2026-03 » → « mars 2026 » @param {string} p */
const dire = (p) => `${MOIS_FR[Number(p.slice(5, 7)) - 1]} ${p.slice(0, 4)}`;

const COLONNES = { numero: 'Booking number', facture: 'Invoice number', arrivee: 'Check-in', depart: 'Check-out', nuits: 'Room nights', statut: 'Status', etablissement: 'Hotel id' };
const refus = (/** @type {string} */ m) => new Error(`Relevé Booking du mois : ${m}`);

/** n° écrit en texte ou en nombre par le tableur ; remis en chiffres seulement s'il est exact @param {string} s */
function numero(s) {
  if (/^\d+$/.test(s)) return s;
  const n = /^\d+(\.\d+)?(E\+?\d+)?$/i.test(s) ? Number(s) : NaN;
  if (!Number.isSafeInteger(n)) throw refus('numéro illisible');
  return String(n);
}
/** date imprimée (AAAA-MM-JJ, heure admise) ou jour du tableur (calendrier 1900 seulement) @param {string} s @param {boolean} d1904 */
function jour(s, d1904) {
  const t = /^(\d{4}-\d\d-\d\d)(?:[T ]\d\d:\d\d(?::\d\d(?:\.\d+)?)?Z?)?$/.exec(s);
  let d = t ? t[1] : null;
  if (!t && /^\d{5}(\.\d+)?$/.test(s)) {
    if (d1904) throw refus('dates en nombre dans un classeur au calendrier 1904');
    d = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(s)) * 86400000).toISOString().slice(0, 10);
  }
  const ms = d ? Date.parse(`${d}T00:00:00Z`) : NaN;
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== d) throw refus('dates du séjour illisibles');
  return /** @type {string} */ (d);
}

/** Relevé mensuel des réservations Booking. @param {{ octets: Buffer, nom: string, id: string, modifie?: string | null }} f */
export function faitsBookingMois(f) {
  // l'extension ment (« .xls ») : seul le contenu compte
  if (f.octets.length < 4 || f.octets.readUInt32LE(0) !== 0x04034b50) throw refus('pas un classeur lisible');
  const texte = texteTableur(f.octets), [tete1904, ...reste] = texte.split('\n');
  const d1904 = tete1904 === '#date1904=1';
  /** @type {string[][]} */ const feuilles = [];
  for (const l of reste) { if (l.startsWith('#feuille ')) feuilles.push([]); else feuilles[feuilles.length - 1].push(l); }
  const remplies = feuilles.filter((l) => l.length);
  if (remplies.length !== 1) throw refus(remplies.length ? 'plusieurs feuilles remplies' : 'classeur vide');
  const lignes = remplies[0].map((l) => new Map(l.split('\t').map((c) => { const m = /^([A-Z]+)\d+=([\s\S]*)$/.exec(c); if (!m) throw refus('cellule illisible'); return /** @type {[string, string]} */ ([m[1], m[2].trim()]); })));
  const tete = [.../** @type {Map<string, string>} */ (lignes.shift())];
  const col = Object.fromEntries(Object.entries(COLONNES).map(([k, nom]) => {
    const l = tete.filter(([, v]) => v === nom);
    if (l.length !== 1) throw refus(`colonne absente ou en double (${nom})`);
    return [k, l[0][0]];
  }));
  const connues = new Set(tete.map(([c]) => c)), s = sha(f.octets), texteSha = sha(texte);
  const faits = lignes.map((l, i) => {
    if ([...l.keys()].some((c) => !connues.has(c))) throw refus('ligne décalée');
    const lire = (/** @type {string} */ k) => l.get(col[k]) || '';
    const statut = lire('statut'), nuits = lire('nuits');
    if (!statut || !lire('numero') || !lire('etablissement')) throw refus('n°, statut ou établissement vide');
    if (!/^\d{1,4}(\.0+)?$/.test(nuits)) throw refus('nuits illisibles');
    const arrivee = jour(lire('arrivee'), d1904), depart = jour(lire('depart'), d1904);
    if (ecartJours(arrivee, depart) <= 0) throw refus('départ avant l\'arrivée');
    return /** @type {[string, any]} */ ([cleFait({ type: TYPE_BOOKING_MOIS, sha: s, position: i + 1, version: VERSION_BOOKING_MOIS }),
      { reference: numero(lire('numero')), texte_sha: texteSha, champs: { etablissement: numero(lire('etablissement')), statut, arrivee, depart, nuits: Number(nuits), facture: /[1-9]/.test(lire('facture')) ? 1 : 0 } }]);
  });
  return { doc: /** @type {[string, any]} */ ([cleDoc(s, VERSION_BOOKING_MOIS), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: null, origine: 'tableur', version_code: VERSION_BOOKING_MOIS, texte_sha: texteSha }]), faits };
}

/** mois « AAAA-MM » lu dans le nom ; null = illisible, dit @param {any} source @param {string} nom */
const moisDuNom = (source, nom) => { const m = new RegExp(source.mois).exec(nom); return m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m[1]) ? m[1] : null; };
/** lecteur donné à api/_compta_pieces_nuits.js (lister, lire une fois, ranger) @type {import('../../api/_compta_pieces_nuits.js').Lecteur} */
export const LECTEUR_MOIS = { sortes: ['mois'], typeDe: () => TYPE_BOOKING_MOIS, versionDe: () => VERSION_BOOKING_MOIS, lire: (_f, fichier) => faitsBookingMois(fichier), garder: (source, nom) => ({ mois: moisDuNom(source, nom) }) };
/** relevés qui peuvent servir à l'année : ses mois et les premiers de l'année d'après ; nom sans mois gardé (il est dit) @param {any[]} liste @param {number} an @param {number} apres */
export const relevesUtiles = (liste, an, apres) => liste.filter((f) => f.mois === null || (f.mois >= `${an}-01` && f.mois <= `${an + 1}-${String(apres).padStart(2, '0')}`));

const ligne = (/** @type {any} */ v) => JSON.stringify([v.reference, ...['etablissement', 'statut', 'arrivee', 'depart', 'nuits', 'facture'].map((k) => v.champs[k])]);
/**
 * État de chaque mois et lignes utilisables. etat : ok | non-facture | vide | versions | refuse | illisible
 * @param {number} an @param {any[]} pieces relevés du jeu (mois, doc, illisible, faits) @param {Record<string, string>} statuts
 */
export function etatMois(an, pieces, statuts) {
  /** @type {Record<string, { etat: string, etablissements: string[] }>} */ const mois = {};
  /** @type {[string, any][]} */ const lignes = [];
  /** @type {{ mois: string | null, raison: string }[]} */ const raisons = [];
  if (pieces.some((p) => p.mois === null)) raisons.push({ mois: null, raison: 'Booking : relevé des réservations sans mois lisible dans son nom' });
  for (const p of [...new Set(pieces.map((x) => x.mois).filter(Boolean))].sort()) {
    const siens = pieces.filter((x) => x.mois === p), dit = (/** @type {string} */ etat, /** @type {string} */ r) => { mois[p] = { etat, etablissements: [] }; raisons.push({ mois: p, raison: `Booking : relevé des réservations de ${dire(p)} ${r}` }); };
    if (siens.some((x) => x.illisible)) { dit('illisible', 'illisible, à redéposer'); continue; }
    // départ hors du mois du nom : relevé d'un autre mois, ou mal nommé
    if (siens.some((x) => x.faits.some((/** @type {[string, any]} */ [, v]) => !v.champs.depart.startsWith(`${p}-`)))) { dit('refuse', 'refusé : un départ n\'est pas dans ce mois'); continue; }
    const versions = new Map(siens.map((x) => [x.faits.map((/** @type {[string, any]} */ [, v]) => ligne(v)).sort().join('\n'), x]));
    const tous = [...versions.values()].map((x) => x.faits), partout = (/** @type {any} */ v) => tous.every((l) => l.some((/** @type {[string, any]} */ [, w]) => ligne(w) === ligne(v)));
    if (versions.size > 1) dit('versions', 'en deux versions différentes : une seule à garder');
    // relevé sans aucune ligne : aucun n° de facture ne montre que le mois est arrêté (il a pu être pris le 1er du mois)
    else mois[p] = { etat: !tous[0].length ? 'vide' : tous[0].every((/** @type {[string, any]} */ [, v]) => v.champs.facture) ? 'ok' : 'non-facture', etablissements: [] };
    mois[p].etablissements = [...new Set(tous.flat().map(([, v]) => v.champs.etablissement))].sort();
    for (const [cle, v] of tous.flat()) {
      // statut hors de la liste fermée = nuits à vérifier ; 0 nuit écrite pour un séjour maintenu : dates et nuits ne se confirment pas
      const doute = !partout(v) ? 'absent d\'une autre version du relevé' : statuts[v.champs.statut] !== 'annulee' && v.champs.nuits === 0 ? '0 nuit écrite' : null;
      lignes.push([cle, doute ? { ...v, champs: { ...v.champs, statut: `${v.champs.statut} (${doute})` } } : v]);
    }
  }
  const durees = lignes.filter(([, v]) => statuts[v.champs.statut] !== 'annulee').map(([, v]) => ecartJours(v.champs.arrivee, v.champs.depart));
  const plusLong = Math.max(MOYENNE_DUREE, ...durees);
  const dernier = /** @type {string} */ (moisBesoin(an, 12, plusLong).at(-1)), ok = (/** @type {string} */ p) => !!mois[p] && mois[p].etat === 'ok';
  // relevés à lire pour toute l'année : ses douze mois et ceux qui portent encore un séjour de décembre
  const utiles = [...new Set(Array.from({ length: 12 }, (_, i) => moisBesoin(an, i + 1, plusLong)).flat())].sort();
  // trou : relevé qui manque avant un plus récent, ou présent mais inutilisable, même après les mois utiles (un long séjour peut y être écrit) ;
  // après eux, un relevé pas encore facturé est normal
  const lus = Object.keys(mois).sort(), fin = lus.at(-1) || '', trous = [];
  for (let a = an, m = 1; `${a}-${String(m).padStart(2, '0')}` <= fin; m === 12 ? (a++, m = 1) : m++) {
    const p = `${a}-${String(m).padStart(2, '0')}`, apres = p < fin;
    if (utiles.includes(p) ? !ok(p) && apres : mois[p] ? ['illisible', 'refuse', 'versions'].includes(mois[p].etat) : apres) trous.push(p);
  }
  return { mois, lignes, plusLong, raisons: raisons.filter((r) => r.mois === null || r.mois <= dernier).map((r) => r.raison),
    // tous lus et arrêtés (attendus = []) : leurs séjours peuvent être comparés au relevé fiscal annuel, qui dit les mois à 0 ; il compte par
    // date de départ : sans le relevé de janvier suivant, un séjour du Nouvel An manquerait sans être vu
    attendus: [...new Set([...utiles.filter((p) => !ok(p)), ...trous])].sort(), trous };
}

/** relevés attendus, en clair @param {ReturnType<typeof etatMois>} e */
export const direAttendus = (e) => (e.attendus.length ? ` ; relevés Booking des réservations à lire en entier : ${e.attendus.map(dire).join(', ')}` : '');
const DIRE = /** @type {Record<string, string>} */ ({ vide: 'aucune ligne, rien ne montre que le mois est arrêté ; à reprendre', illisible: 'illisible, à redéposer', refuse: 'à redéposer (un départ n\'est pas dans ce mois)', versions: 'une seule version à garder', 'non-facture': 'à reprendre une fois le mois facturé (ligne sans n° de facture)' });
/** source « booking-mois » d'un bien pour api/_lmnp_nuits.js › moisCouvert @param {ReturnType<typeof etatMois>} e @param {string[]} etablissements @param {number} an */
export function sourceMois(e, etablissements, an) {
  const duBien = (/** @type {string} */ p) => e.mois[p].etablissements.some((x) => etablissements.includes(x));
  const prouves = Object.keys(e.mois).filter((p) => e.mois[p].etat === 'ok' && duBien(p));
  const manque = (/** @type {string} */ p) => `relevé Booking des réservations de ${dire(p)}${!e.mois[p] ? '' : e.mois[p].etat !== 'ok' ? ` : ${DIRE[e.mois[p].etat]}` : ` : aucune ligne de ce bien, ce qui ne prouve pas 0 nuit ; relevé fiscal annuel Booking ${p.slice(0, 4)}`}`;
  return { type: 'booking-mois', nom: 'Booking', prouves, plusLong: e.plusLong, trous: e.trous,
    aFournir: (/** @type {number} */ m) => [...new Set([...moisBesoin(an, m, e.plusLong).filter((p) => !prouves.includes(p)), ...e.trous.filter((p) => p >= `${an}-${String(m).padStart(2, '0')}`)])].sort().map(manque).join(' ; ') };
}
