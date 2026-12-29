// Lot 13 (plan de reconstruction, étape 5 ; ordre de Franck : « tout ce qui a été lu une fois est rangé en base, on ne le relit
// jamais ; une question doit répondre en 2 à 3 s, par simple filtre »). Tout est rangé dans qg_etat, écrit seulement par le code
// de l'appli (jamais à la main, règles 5 et 5 bis) :
//   base-pieces:<domaine>:<an>:<id>   pièces lues dans UN fichier OneDrive par Claude (outil noter_pieces) : { fichier, nom, dossier,
//                                     lu_le, empreinte, pieces: [{ rang, type, vendeur, numero, date, montant (centimes signés),
//                                     devise, bien, theme, page, ref_paiement, remarque, preuve, montant_verifie,
//                                     montant_ocr (lot 18 : montant et date retrouvés dans le texte OCR gardé),
//                                     preleve_le, montant_preleve (lot 19), ref_contrat, periode_du, periode_au, mensualites (lot 21) }] }
//   base-pieces-index:<domaine>:<an>  { ids, nb: { id: nombre de pièces }, maj } (paire : rien n'est perdu)
//   texte-piece:<sha256>              texte complet extrait par lire_piece_jointe (MAX_TEXTE caractères au plus, tronque dit)
//   base-banque:<an>                  lignes classées du robot « Classement » (op basebanque de api/compta.js)
//   base-liens:<an>                   liens pièce ↔ ligne (compta/preuves/joindre.js), recalculés à chaque op basebanque ET à chaque
//                                     noter_pieces (si base-banque:<an> existe)
//   base-verdicts:<an>                lot 20 (étape 6) : verdict de chaque ligne « pièce attendue » (compta/preuves/verdicts.js),
//                                     { maj, version, compte, verdicts: [{ ligne, verdict, raison, pieces }] }, écrit avec les liens
//   base-ecarts:<an>                  lot 22 (étape 7) : écarts avec le FEC du cabinet (compta/preuves/ecarts.js), écrits avec les
//                                     liens : { maj, banque_maj, fec_jeu, version, compte, comptes, ecarts: [{ cle, sens, compte,
//                                     date, montant, libelle, piece?, statut, cause }] }
//   base-fin:<an>                     lot 25 (fin d'année) : dotations recalculées ligne par ligne contre le tableau du cabinet, FEC
//                                     6811/28 (compta/preuves/fin-annee.js), écrit avec les écarts ; acquisitions de l'exercice :
//                                     base-liasse:<an> › fin_lmnp.acquisitions seulement (lot A-5a-3, une seule source)
// Lot 13 bis (relecture du 20/12) : rien par défaut (devise non lue = null, bien = celui noté par la lecture, bien du dossier gardé
// à part), date de la pièce écrite dans son texte, signe tenu par le type, tout texte gardé passe par le masquage des secrets
// (api/_secret.js), pièce hors index retrouvée par la liste des clés, toute écriture derrière porteEcriture.
// Contrôles de noter_pieces = ceux de noter_fiche_lue (controlerLecture) : empreinte d'une lecture réussie de CE fichier,
// montant écrit dans le texte de la pièce quand il est connu, jamais une fiche classée à la main ni un papier de locataire.
import { depotSupabase } from './_pieces.js';
import { DOMAINES } from './_pieces_taux.js';
import { controlerLecture } from './_compta_pieces_claude.js';
import { montantsDuTexte, clePiece } from './_verite.js';
import { porteEcriture, enFile } from './_porte.js';
import { masquerTexte } from './_secret.js';
import { joindre, signeIncoherent, net } from '../compta/preuves/joindre.js';
import { CLE_REPONSES, avecReponse } from '../compta/preuves/a-valider.js';
import { VERDICTS } from '../compta/preuves/verdicts.js'; import { OPTIONS_LIENS, verdictsEtReportees } from './_compta_reportees.js';
import { ecartsFec, STATUTS_ECARTS } from '../compta/preuves/ecarts.js';
import { finAnnee } from '../compta/preuves/fin-annee.js';
import { IMMOS_LMNP, EMPREINTE_IMMOS, DECISIONS_ECARTS } from './_brut.js'; // lot 25 : tableau des amortissements du cabinet, lu ligne à ligne
import { BIENS_LMNP as BIENS_CFG, QUOTE_PART_A_PROUVER, biensAQuotePart } from '../compta/preuves/config-lmnp.js'; // lot A-5a-3 (M1) : définition partagée
import { liasse2033B, ORDRE_STATUTS } from '../compta/preuves/liasse.js'; import { ecartsPourLiasse } from '../compta/preuves/annees.js';
import { chercherFin, liasseFraiche, STATUTS_FIN } from './_compta_fin_table.js'; // lot A-5a-3 : table « fin » et fraîcheur de la liasse
import { liasseEntiere, lectureDuJuge, fusionnerLiasse, etatDesSources } from '../compta/preuves/liasse-entiere.js'; import { completerLiasse } from '../compta/preuves/liasse-natures.js';
import { pretsPourLiasse } from './_compta_liasse_juge.js';
import { relierGerants, partDuLot, periodeImprimee } from '../compta/preuves/gerants.js'; import { avecCodes, compterLiens } from '../compta/preuves/raisons.js'; import { compterLignes } from '../compta/preuves/compteur-lignes.js'; // lot A-13
import { lignesGerant } from './_compta_faits_gerants.js';
import { creerFaits, stockageQgEtat } from './_faits.js'; import { brancher2031 } from '../compta/faits/f2031.js';
import { memeBien } from './_meme_bien.js'; // lot 31 : déplacé dans un module commun (aussi utilisé par le jeu « nuits »)
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { historiqueLiasse } from './_compta_liasse_suivi.js'; // lot 38 : fraîcheur partagée, historique de la liasse
const req = createRequire(import.meta.url);
export const PAIEMENTS_GROUPES = req('../config/classement.json').paiementsGroupes || []; // vendeurs dont plusieurs factures sont payées en une ligne (règle c de joindre)
export const LIBELLES_VENDEURS = req('../config/classement.json').libellesVendeurs || []; // lot 19 : libellé de banque d'un vendeur écrit autrement que son nom
/** lot 22 : config du juge du classement (fenêtre, journaux hors juge, comptes exclus) et sources de l'étape 3 */
const CFG_CLASSEMENT = req('../config/classement.json'), CFG_LMNP = req('../config/journal-entites.json').lmnp;
const SOURCES_INTER = req('../config/intermediaires.json').sources || [];
const BIENS_LMNP = BIENS_CFG; // lot 23 (relecture 1) : noms des biens, jamais pris pour le nom d'un vendeur
// lot 25 : journaux d'à-nouveaux, biens à quote-part non prouvée
const JOURNAUX_OUVERTURE = req('../config/liasse_is.json').journauxOuverture || [];
// lot 28 : règles comptes → cases du 2033-B (formulaire 2033-SD) et écarts inscrits des sources de l'étape 3
const REGLES_LIASSE = req('../config/liasse_is.json');
const REGLES_RESULTAT = REGLES_LIASSE.resultat || [];
/** @type {any[]} */ const ECARTS_ACCEPTES = req('../compta/ecarts-acceptes.json').ecarts || [], ANNEES_JUGEES = req('../config/annees-jugees.json');
const biensQuotePart = () => biensAQuotePart(BIENS_LMNP, QUOTE_PART_A_PROUVER); // liste absente : tout bien à prouver

export const TYPES_PIECE = ['facture', 'ticket', 'avoir', 'devis', 'appel-fonds', 'avis-impot', 'tableau-pret', 'attestation', 'assurance', 'contrat', 'autre'];
export const MAX_PIECES = 60;
export const MAX_TEXTE = 200000;
export const CLE_TEXTE = 'texte-piece:';
export const TABLES = ['pieces', 'banque', 'liens', 'plateformes', 'ecarts', 'fin', 'liasse', 'soldes', 'classement', 'nuits']; // nuits : lot 31 (jeu « nuits », api/_compta_faits_nuits.js) ; plateformes : lot base 3 (jeu actif des faits, api/_compta_faits_plateformes.js) ; soldes : lot base 4a (jeu « releves ») ; classement : lot base 4b (jeu « classement »)
// corps d'une requête Vercel : 4,5 Mo au plus ; une ligne envoyée par le robot fait 450 octets au plus en pratique
export const MAX_LIGNES_BANQUE = 10000;
export const NON_VERIFIE = 'montant non vérifié sur le texte';
// lot 14 : noter_pieces par lot (80 fichiers au plus) ; lecture du robot « Classement » retrouvée par l'id (api/_compta_pieces_robot.js)
export const MAX_FICHIERS_LOT = 80;
export const CLE_ROBOT = 'piece-robot:';
const SHA = /^[0-9a-f]{64}$/;
const cleBase = (/** @type {string} */ d, /** @type {number} */ an, /** @type {string} */ id) => `base-pieces:${d}:${an}:${id}`;
const cleIndex = (/** @type {string} */ d, /** @type {number} */ an) => `base-pieces-index:${d}:${an}`;
/** texte gardé : secrets masqués (api/_secret.js) AVANT d'être coupé et écrit */
const masque = (/** @type {any} */ x) => masquerTexte(String(x ?? '')).texte;
const texteCourt = (/** @type {any} */ x, /** @type {number} */ n) => (x == null || String(x).trim() === '' ? null : masque(String(x).replace(/\s+/g, ' ').trim()).slice(0, n));
const cleBaseAn = (/** @type {string} */ d, /** @type {number} */ an) => `base-pieces:${d}:${an}:`;
/** dates de la pièce telles qu'imprimées : JJ/MM/AAAA, JJ.MM.AAAA, AAAA-MM-JJ @param {string} iso */
const datesImprimees = (iso) => { const [a, m, j] = iso.split('-'); return [`${j}/${m}/${a}`, `${j}.${m}.${a}`, iso]; };
// lot 16 (20/12/2026) : 58 pièces (Amazon, Free, Cleerz…) impriment la date en lettres ; elles étaient refusées puis rangées
// sans date, donc jamais reliées. Mois en français, anglais, allemand ; jour avec ou sans zéro, « 1er » ; casse et accents ignorés.
const MOIS = [['janvier', 'january', 'januar', 'jan'], ['fevrier', 'february', 'februar', 'feb', 'fev', 'fevr'], ['mars', 'march', 'marz', 'mar'],
  ['avril', 'april', 'avr', 'apr'], ['mai', 'may'], ['juin', 'june', 'juni', 'jun'], ['juillet', 'july', 'juli', 'jul', 'juil'],
  ['aout', 'august', 'aug'], ['septembre', 'september', 'sept', 'sep'], ['octobre', 'october', 'oktober', 'oct', 'okt'],
  ['novembre', 'november', 'nov'], ['decembre', 'december', 'dezember', 'dec', 'dez']];
const sansAccent = (/** @type {string} */ s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ');
/** la date AAAA-MM-JJ est-elle imprimée dans le texte (chiffres ou lettres) ? @param {string} iso @param {string} texte */
export function dateDansTexte(iso, texte) {
  if (datesImprimees(iso).some((x) => texte.includes(x))) return true;
  const [a, m, j] = iso.split('-').map(Number);
  // lot 21 : tickets OCR « 24-08-25 », « 30/09/25 », « 30.09.25 » (jour et mois sur 2 chiffres, même séparateur) ; « 5/11/2025 »
  // (jour ou mois sur 1 chiffre, année sur 4 chiffres) ; jamais un chiffre collé
  const d2 = (/** @type {number} */ n) => String(n).padStart(2, '0');
  const num = new RegExp(`(?<![0-9A-Za-z]|[0-9A-Za-z][/.-])(?:${d2(j)}([/.-])${d2(m)}\\1(?:${a}|${String(a).slice(2)})|0?${j}([/.-])0?${m}\\2(?:${a}))(?![/.-]?[0-9])`);
  if (num.test(texte)) return true;
  const noms = MOIS[m - 1];
  if (!noms) return false;
  const t = sansAccent(texte), mo = `(?:${noms.join('|')})\\.?`, jj = j === 1 ? '(?:0?1|1er)' : `0?${j}`;
  // « 20 octobre 2025 », « 20. Oktober 2025 », « October 20, 2025 » ; jamais un chiffre collé (12 ≠ 2)
  return new RegExp(`(?:^|[^0-9])${jj}\\.? ?${mo} ?,? ${a}(?![0-9])`).test(t) || new RegExp(`(?:^|[^a-z])${mo} ${jj},? ${a}(?![0-9])`).test(t);
}

/** lot 19 (relecture 1) : mots qui désignent un prélèvement, cherchés à 80 caractères au plus d'une valeur */
const MOTS_PRELEVEMENT = /prelev|debit|abbuchung|lastschrift|direct debit/;
/** la valeur (texte exact) est-elle imprimée près d'un mot de prélèvement ? @param {string} t texte sans accents @param {string[]} formes */
function presDunPrelevement(t, formes) {
  for (const f of formes) {
    for (let i = t.indexOf(f); i >= 0; i = t.indexOf(f, i + 1)) {
      const avant = t[i - 1], apres = t[i + f.length];
      if ((avant && /[0-9]/.test(avant)) || (apres && /[0-9]/.test(apres))) continue; // jamais un chiffre collé
      if (MOTS_PRELEVEMENT.test(t.slice(Math.max(0, i - 80), i + f.length + 80))) return true;
    }
  }
  return false;
}
/** date de prélèvement (chiffres) et montant prélevé imprimés près d'un mot de prélèvement @param {string} iso @param {number|null} mp @param {string} texte */
export function prelevementDansTexte(iso, mp, texte) {
  const t = sansAccent(texte);
  if (!presDunPrelevement(t, datesImprimees(iso))) return false;
  if (mp == null) return true;
  const e = euros(mp);
  return presDunPrelevement(t, [e, e.replace(',', '.')]);
}

/** « 12,34 », « 1 234,50 », « -7,00 », « 8 » → centimes signés ; un nombre JSON ou un texte illisible → null @param {any} m */
export function montantEnCentimes(m) {
  if (typeof m !== 'string') return null;
  const s = m.replace(/[\s\u00a0\u202f€]/g, '');
  const x = /^(-?)(\d+)(?:[,.](\d{1,2}))?$/.exec(s);
  if (!x) return null;
  const c = Number(x[2]) * 100 + Number((x[3] || '').padEnd(2, '0'));
  return Number.isSafeInteger(c) ? (x[1] ? -c : c) : null;
}
/** centimes → « -1234,56 » @param {number} c */
export const euros = (c) => `${c < 0 ? '-' : ''}${Math.floor(Math.abs(c) / 100)},${String(Math.abs(c) % 100).padStart(2, '0')}`;

/** lectures groupées : une requête pour toutes les clés quand le dépôt le permet @param {any} depot @param {string[]} cles @returns {Promise<Map<string, any>>} */
export async function lireGroupe(depot, cles) {
  if (!cles.length) return new Map();
  if (typeof depot.etatPlusieurs === 'function') return depot.etatPlusieurs(cles);
  return new Map(await Promise.all(cles.map(async (c) => /** @type {[string, any]} */ ([c, await depot.etatLire(c)]))));
}
/** écritures groupées quand le dépôt le permet (Supabase, lot 14), sinon une par une @param {any} depot @param {[string, any][]} paires */
export async function ecrireGroupe(depot, paires) {
  if (!paires.length) return;
  if (typeof depot.etatEcrirePlusieurs === 'function') return depot.etatEcrirePlusieurs(paires);
  for (const [c, v] of paires) await depot.etatEcrire(c, v);
}
const anOk = (/** @type {any} */ an) => Number.isInteger(Number(an)) && Number(an) >= 2000 && Number(an) <= 2100;

/**
 * Une pièce notée par Claude, contrôlée ; { piece } ou { erreur }.
 * Lot 14 : un texte lu par OCR seul ne vérifie ni le montant ni la date (texteReel = texte d'un PDF ou d'un fichier texte).
 * @param {any} p @param {number} rang @param {{ biens: any[], bienDossier: string|null, lue: any, texte: string|null, texteReel: boolean }} c
 */
function pieceControlee(p, rang, { biens, bienDossier, lue, texte, texteReel }) {
  const n = `pièce ${rang}`;
  if (!p || typeof p !== 'object') return { erreur: `${n} : objet attendu` };
  if (!TYPES_PIECE.includes(String(p.type))) return { erreur: `${n} : type hors liste (${TYPES_PIECE.join(', ')})` };
  const vendeur = texteCourt(p.vendeur, 120);
  if (!vendeur || vendeur.length < 2) return { erreur: `${n} : vendeur manquant (émetteur écrit sur la pièce)` };
  const preuve = texteCourt(p.preuve, 300);
  if (!preuve || preuve.length < 10) return { erreur: `${n} : preuve manquante (mots recopiés de la pièce)` };
  const date = p.date == null || p.date === '' ? null : String(p.date);
  if (date && !(/^\d{4}-\d\d-\d\d$/.test(date) && new Date(`${date}T12:00:00Z`).toISOString().slice(0, 10) === date)) return { erreur: `${n} : date illisible (AAAA-MM-JJ) : ${String(p.date).slice(0, 20)}` };
  let montant = null;
  if (p.montant != null && p.montant !== '') {
    montant = montantEnCentimes(p.montant);
    if (montant == null) return { erreur: `${n} : montant illisible : texte « 12,34 » attendu (négatif pour un avoir)` };
  }
  // rien par défaut (règle 2) : devise non lue = null ; bien = celui noté par la lecture, le bien du dossier est gardé à part
  const devise = p.devise == null || p.devise === '' ? null : String(p.devise).toUpperCase();
  if (devise !== null && !/^[A-Z]{3}$/.test(devise)) return { erreur: `${n} : devise illisible (code à 3 lettres)` };
  const bien = p.bien == null || p.bien === '' ? null : String(p.bien);
  if (bien && !biens.some((b) => b && b.id === bien)) return { erreur: `${n} : bien inconnu : ${bien}` };
  const page = p.page == null || p.page === '' ? null : Number(p.page);
  if (page !== null && !(Number.isInteger(page) && page >= 1 && page <= 10000)) return { erreur: `${n} : page illisible` };
  if (montant != null) { const s = signeIncoherent({ type: String(p.type), montant }); if (s) return { erreur: `${n} : ${s} (avoir négatif, dépense positive)` }; }
  // date écrite dans le texte de la pièce quand il est connu
  if (date && texte && texteReel && !dateDansTexte(date, texte)) return { erreur: `${n} : date ${date} absente du texte de la pièce (JJ/MM/AAAA, JJ.MM.AAAA, AAAA-MM-JJ ou en lettres) : relis-la` };
  // montant écrit dans le texte de la pièce : texte connu = obligatoire ; scan lu par OCR seul = jamais vérifié (lot 14)
  let verifie = false, ocr = false;
  if (montant != null) {
    const connus = lue && lue.texte === true && Array.isArray(lue.montants) && lue.montants.length ? lue.montants : null;
    if (connus && !connus.includes(Math.abs(montant))) return { erreur: `${n} : montant ${euros(montant)} absent du texte de la pièce : relis-la` };
    verifie = !!connus || (!!texte && texteReel && montantsDuTexte(texte).includes(Math.abs(montant)));
    // lot 18 : montant ET date retrouvés dans le texte OCR gardé : non vérifié, mais relié par la banque seulement (compta/preuves/joindre.js)
    ocr = !verifie && !!texte && !texteReel && montantsDuTexte(texte).includes(Math.abs(montant)) && !!date && dateDansTexte(date, texte);
  }
  // lot 19 : prélèvement imprimé (« prélevé le », « net à prélever ») gardé seulement si sa date, et son montant s'il est donné,
  // sont écrits dans le texte gardé de la pièce (texte réel ou OCR) ; sinon null (jamais deviné)
  let preleveLe = null, montantPreleve = null;
  const dp = p.preleve_le == null || p.preleve_le === '' ? null : String(p.preleve_le);
  if (dp && /^\d{4}-\d\d-\d\d$/.test(dp) && new Date(`${dp}T12:00:00Z`).toISOString().slice(0, 10) === dp && texte && dateDansTexte(dp, texte)) {
    const mp = p.montant_preleve == null || p.montant_preleve === '' ? null : montantEnCentimes(p.montant_preleve);
    // relecture 1 du lot 19 (MOYEN) : la date (et le montant) doivent être imprimés près d'un mot de prélèvement
    if (mp == null && (p.montant_preleve == null || p.montant_preleve === '')) { if (prelevementDansTexte(dp, null, texte)) preleveLe = dp; }
    else if (mp != null && mp > 0 && montantsDuTexte(texte).includes(mp) && prelevementDansTexte(dp, mp, texte)) { preleveLe = dp; montantPreleve = mp; }
  }
  // lot 21 : contrat à échéances (avis d'échéance d'assurance…) : référence du contrat, période et mensualités gardées
  // seulement si TOUTES sont écrites dans le texte gardé (référence en mot entier, dates, montants) ; sinon toutes null
  const contrat = contratControle(p, texte);
  return { piece: { rang, type: String(p.type), vendeur, numero: texteCourt(p.numero, 60), date, montant, devise, bien, bien_du_dossier: bienDossier || null, theme: texteCourt(p.theme, 60),
    page, ref_paiement: texteCourt(p.ref_paiement, 80), remarque: texteCourt(p.remarque, 300), preuve, montant_verifie: verifie, montant_ocr: ocr, preleve_le: preleveLe, montant_preleve: montantPreleve, ...contrat } };
}
const SANS_CONTRAT = { ref_contrat: null, periode_du: null, periode_au: null, mensualites: null };
const dateIso = (/** @type {any} */ d) => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && new Date(`${d}T12:00:00Z`).toISOString().slice(0, 10) === d;
/** lot 21 : { ref_contrat, periode_du, periode_au, mensualites } contrôlés sur le texte gardé, sinon tous null @param {any} p @param {string|null} texte */
export function contratControle(p, texte) {
  // relecture 3 (MOYEN) : jamais sur un avoir (une pièce créditrice ne prouve pas des débits)
  if (!texte || p.ref_contrat == null || p.ref_contrat === '' || p.type === 'avoir' || String(p.montant ?? '').trim().startsWith('-')) return SANS_CONTRAT;
  const ref = String(p.ref_contrat).trim();
  if (!/^[A-Za-z0-9]{5,40}$/.test(ref) || !/[0-9]/.test(ref)) return SANS_CONTRAT;
  if (!new RegExp(`(?<![A-Za-z0-9])${ref}(?![A-Za-z0-9])`, 'i').test(texte)) return SANS_CONTRAT;
  const du = p.periode_du, au = p.periode_au;
  // relecture 1 (MOYEN) : période de 366 jours au plus (jamais une date d'effet du contrat prise pour son début)
  if (!dateIso(du) || !dateIso(au) || du >= au || (Date.parse(au) - Date.parse(du)) / 864e5 > 366 || !dateDansTexte(du, texte) || !dateDansTexte(au, texte)) return SANS_CONTRAT;
  if (!Array.isArray(p.mensualites) || !p.mensualites.length || p.mensualites.length > 12) return SANS_CONTRAT;
  const ms = p.mensualites.map(montantEnCentimes), lus = montantsDuTexte(texte);
  if (!ms.every((m) => m != null && m > 0 && lus.includes(m))) return SANS_CONTRAT;
  return { ref_contrat: ref, periode_du: du, periode_au: au, mensualites: [...new Set(/** @type {number[]} */ (ms))] };
}

/** date de modification ACTUELLE d'un fichier relue dans OneDrive par le serveur (jamais celle de l'appelant) @param {string} id */
async function modifieOneDrive(id) {
  const { jetonServeur } = await import('./_tri.js');
  const at = await jetonServeur('Files.Read.All offline_access');
  if (!at) throw new Error('connexion OneDrive indisponible');
  const r = await fetch(`https://graph.microsoft.com/v1.0/me/drive/items/${encodeURIComponent(id)}?$select=lastModifiedDateTime`, { headers: { Authorization: `Bearer ${at}` } });
  if (!r.ok) throw new Error(`OneDrive ${r.status}`);
  return String((await r.json()).lastModifiedDateTime || '');
}
const anDe = (/** @type {any} */ an) => Number(an) || Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date()).slice(0, 4));
const SANS_EMPREINTE = 'empreinte manquante et fichier pas encore lu par le robot « Classement » : lis-le avec lire_piece_jointe et envoie l\'empreinte rendue';

/**
 * Outil noter_pieces : les pièces lues dans un fichier (id, empreinte, pieces), ou dans un lot de fichiers (lot 14 : fichiers:
 * [{ id, empreinte?, pieces }], MAX_FICHIERS_LOT au plus), rangées en base puis relues ; index tenu.
 * Empreinte absente (lot 14) : seulement si le robot « Classement » a lu CE fichier (piece-robot:<id> → piece_lue:<sha>) dans sa
 * version ACTUELLE : date de modification de la liste suivie (pieces-liste), sinon relue dans OneDrive par le serveur ; jamais
 * une date envoyée par l'appelant. Tous les autres contrôles restent (controlerLecture, montant et date dans le texte).
 * Lot : une erreur sur un fichier n'arrête pas le lot ; écriture groupée, index écrit une fois, liens recalculés une fois.
 * @param {{ domaine?: string, an?: any, id?: string, empreinte?: string, pieces?: any[], fichiers?: any[] }} a
 * @param {{ depot?: any, etat?: { etatLire: (k: string) => Promise<any> }, porte?: () => Promise<any>, maintenant?: () => string, relireModifie?: (id: string) => Promise<string> }} [o]
 */
export async function noterPieces(a, { depot = depotSupabase(), etat, porte = porteEcriture, maintenant = () => new Date().toISOString(), relireModifie = modifieOneDrive } = {}) {
  const t0 = Date.now();
  const lot = Array.isArray(a && a.fichiers);
  const fichiers = lot ? /** @type {any[]} */ (/** @type {any} */ (a).fichiers) : [{ id: a && a.id, empreinte: a && a.empreinte, pieces: a && a.pieces }];
  if (lot && !fichiers.length) return { erreur: `fichiers : 1 à ${MAX_FICHIERS_LOT} fichiers` };
  if (fichiers.length > MAX_FICHIERS_LOT) return { erreur: `${MAX_FICHIERS_LOT} fichiers au plus par appel` };
  const domaine = String((a && a.domaine) || 'lmnp'), an = anDe(a && a.an);
  // lectures mémorisées pour tout le lot (liste suivie, lectures du robot, pièces lues, textes : une requête groupée chacune)
  const lireBase = etat ? etat.etatLire.bind(etat) : depot.etatLire.bind(depot);
  /** @type {Map<string, Promise<any>>} */ const memo = new Map();
  const lireEtat = (/** @type {string} */ k) => { if (!memo.has(k)) memo.set(k, lireBase(k)); return /** @type {Promise<any>} */ (memo.get(k)); };
  const precharger = async (/** @type {string[]} */ cles) => {
    const manque = [...new Set(cles)].filter((k) => !memo.has(k));
    if (!manque.length) return;
    const m = etat ? null : await lireGroupe(depot, manque);
    for (const k of manque) memo.set(k, m ? Promise.resolve(m.get(k) ?? null) : lireBase(k));
  };
  const ids = fichiers.map((f) => String((f && f.id) || ''));
  const fiches = await depot.lire(ids.filter(Boolean));
  const vue = Object.create(depot, { etatLire: { value: lireEtat }, lire: { value: async (/** @type {string[]} */ l) => new Map(l.filter((i) => fiches.has(i)).map((i) => [i, fiches.get(i)])) } });
  await precharger([`pieces-liste:${domaine}:${an}`, ...ids.filter(Boolean).map((id) => CLE_ROBOT + id)]);
  const liste = await lireEtat(`pieces-liste:${domaine}:${an}`);
  /** empreinte envoyée, ou celle de la lecture du robot de la version actuelle du fichier @param {any} fx @param {string} id */
  const empreinte = async (fx, id) => {
    const e = String((fx && fx.empreinte) || '').trim().toLowerCase();
    if (e || !id) return { emp: e };
    const r = await lireEtat(CLE_ROBOT + id);
    const p = r && SHA.test(String(r.sha || '')) ? await lireEtat(clePiece(r.sha)) : null;
    const vu = p && p.robot && typeof p.robot === 'object' ? p.robot[id] : null;
    if (!vu) return { erreur: SANS_EMPREINTE };
    const fl = liste && Array.isArray(liste.fichiers) ? liste.fichiers.find((/** @type {any} */ x) => x && x.id === id) : null;
    if (!fl) return { erreur: `fichier hors de la liste suivie ${domaine} ${an}` };
    let actuelle = fl.modifie ? String(fl.modifie) : '';
    if (!actuelle) { try { actuelle = await relireModifie(id); } catch (x) { return { erreur: `date de modification actuelle illisible (${String((x && /** @type {any} */ (x).message) || x).slice(0, 60)}) : envoie l'empreinte de lire_piece_jointe` }; } }
    const tA = Date.parse(actuelle), tR = Date.parse(String(vu));
    if (!isFinite(tA) || !isFinite(tR) || tA !== tR) return { erreur: 'fichier modifié depuis la lecture du robot (ou date inconnue) : relis-le avec lire_piece_jointe et envoie l\'empreinte rendue' };
    return { emp: String(r.sha) };
  };
  const emps = await Promise.all(fichiers.map((fx, i) => empreinte(fx, ids[i])));
  await precharger(emps.flatMap((e) => (e.emp && SHA.test(e.emp) ? [clePiece(e.emp), CLE_TEXTE + e.emp] : [])));
  const le = maintenant();
  /** @type {Set<string>} */ const vus = new Set();
  /** @param {any} fx @param {string} id @param {any} e @returns {Promise<{ erreur: string } | { ligne: any }>} */
  const preparer = async (fx, id, e) => {
    if (!Array.isArray(fx && fx.pieces)) return { erreur: `pieces : tableau attendu (0 à ${MAX_PIECES} pièces)` };
    if (fx.pieces.length > MAX_PIECES) return { erreur: `${MAX_PIECES} pièces au plus par appel` };
    if (id && vus.has(id)) return { erreur: 'fichier en double dans le lot' };
    vus.add(id);
    if (e.erreur) return { erreur: e.erreur };
    const c = await controlerLecture({ domaine, an, id, empreinte: e.emp }, { depot: vue, lireEtat });
    if (c.erreur) return { erreur: c.erreur };
    const { f, v, piece: lue, emp } = /** @type {any} */ (c);
    const t = await lireEtat(CLE_TEXTE + emp);
    const texte = t && typeof t.texte === 'string' ? t.texte : null;
    /** @type {any[]} */ const pieces = [];
    for (const [i, p] of /** @type {any[]} */ (fx.pieces).entries()) {
      const r = pieceControlee(p, i + 1, { biens: v.biens || [], bienDossier: f.bien || null, lue, texte, texteReel: !!t && t.origine === 'texte' });
      if (r.erreur) return { erreur: r.erreur };
      pieces.push(r.piece);
    }
    return { ligne: { fichier: id, nom: f.nom, dossier: f.dossier || null, lu_le: le, empreinte: emp, pieces } };
  };
  /** @type {any[]} */ const resultats = [];
  for (const [i, fx] of fichiers.entries()) resultats.push({ id: ids[i], ...(await preparer(fx, ids[i], emps[i])) });
  const prets = resultats.filter((r) => r.ligne);
  /** @type {any} */ let idx = null, liens = null, erreurLiens = null;
  if (prets.length) {
    await porte();
    await ecrireGroupe(depot, prets.map((r) => /** @type {[string, any]} */ ([cleBase(domaine, an, r.id), r.ligne])));
    const relues = await lireGroupe(depot, prets.map((r) => cleBase(domaine, an, r.id)));
    for (const r of prets) {
      const x = relues.get(cleBase(domaine, an, r.id));
      if (!x || x.lu_le !== le || !Array.isArray(x.pieces) || x.pieces.length !== r.ligne.pieces.length) { r.erreur = 'pièces non relues après écriture : réessaie'; delete r.ligne; }
    }
    const ecrits = prets.filter((r) => r.ligne);
    if (ecrits.length) {
      // index écrit une seule fois pour tout le lot, puis relu (3 essais)
      idx = await enFile(cleIndex(domaine, an), async () => {
        for (let essai = 0; essai < 3; essai++) {
          const avant = await depot.etatLire(cleIndex(domaine, an));
          const anciens = Array.isArray(avant && avant.ids) ? avant.ids.map(String) : [];
          const nb = { ...(avant && avant.nb && typeof avant.nb === 'object' ? avant.nb : {}), ...Object.fromEntries(ecrits.map((r) => [r.id, r.ligne.pieces.length])) };
          const tous = [...anciens, ...ecrits.map((r) => r.id).filter((id) => !anciens.includes(id))];
          await depot.etatEcrire(cleIndex(domaine, an), { ids: tous, nb, maj: le });
          const apres = await depot.etatLire(cleIndex(domaine, an));
          if (apres && Array.isArray(apres.ids) && ecrits.every((r) => apres.ids.includes(r.id) && apres.nb && apres.nb[r.id] === r.ligne.pieces.length)) return apres;
        }
        return null;
      });
      // liens recalculés une seule fois, avec la banque déjà rangée (sinon au prochain passage du robot « Classement »)
      if (idx) { try { liens = await recalculerLiens(depot, an, le); } catch (x) { erreurLiens = String((x && /** @type {any} */ (x).message) || x).slice(0, 160); } }
    }
  }
  const ecrits = resultats.filter((r) => r.ligne);
  const erreurIndex = ecrits.length && !idx ? `index non tenu après 3 essais : les pièces sont écrites (fichier${ecrits.length > 1 ? 's' : ''} ${ecrits.map((r) => r.id).join(', ').slice(0, 200)}) mais l'id manque à base-pieces-index:${domaine}:${an} ; chercher_base les retrouve par la liste des clés ; relance noter_pieces pour réparer l'index` : null;
  const texteLiens = erreurLiens ? `pièces écrites, liens non recalculés (${erreurLiens}) : ils le seront au prochain noter_pieces ou passage du robot « Classement »` : liens ? `${liens.reliees} pièce(s) reliée(s) sur ${liens.pieces}` : 'banque pas encore rangée (robot « Classement ») : liens calculés à son passage';
  if (!lot) {
    const r = resultats[0];
    if (r.erreur) return { erreur: r.erreur };
    if (erreurIndex) return { erreur: erreurIndex };
    return { ok: true, domaine, an, id: r.id, pieces: r.ligne.pieces.length, montants_verifies: r.ligne.pieces.filter((/** @type {any} */ p) => p.montant_verifie).length, fichiers_dans_la_base: idx.ids.length, liens: texteLiens, ms: Date.now() - t0 };
  }
  return { ok: true, domaine, an, fichiers: resultats.length, acceptes: ecrits.length, refuses: resultats.length - ecrits.length,
    resultats: resultats.map((r) => (r.ligne ? { id: r.id, ok: true, pieces: r.ligne.pieces.length, montants_verifies: r.ligne.pieces.filter((/** @type {any} */ p) => p.montant_verifie).length } : { id: r.id, ok: false, raison: r.erreur })),
    ...(erreurIndex ? { erreur_index: erreurIndex } : {}), ...(idx ? { fichiers_dans_la_base: idx.ids.length } : {}), ...(ecrits.length ? { liens: texteLiens } : {}), ms: Date.now() - t0 };
}

/**
 * Pièces rangées d'une année, tous domaines ou un seul : [{ cle, domaine, fichier, nom, dossier, hors_index?, ...pièce }].
 * Index lu, puis rattrapage par la liste des clés « base-pieces:<domaine>:<an>: » (etatPrefixe : dépôt Supabase et mémoire) :
 * une pièce écrite dont l'id manque à l'index est quand même rendue (hors_index: true). Réponses de l'utilisateur posées dessus, sauf notees.
 * @param {any} depot @param {number} an @param {string|null} [domaine] @param {{ notees?: boolean }} [o]
 */
export async function piecesDeLAnnee(depot, an, domaine = null, { notees = false } = {}) {
  const ds = domaine ? [domaine] : DOMAINES;
  const parListe = typeof depot.etatPrefixe === 'function';
  const [idx, listes] = await Promise.all([lireGroupe(depot, [...ds.map((d) => cleIndex(d, an)), CLE_REPONSES + an]),
    parListe ? Promise.all(ds.map((d) => depot.etatPrefixe(cleBaseAn(d, an)))) : Promise.resolve(null)]);
  /** @type {Map<string, { d: string, id: string, g: any, hors: boolean }>} */ const fichiers = new Map();
  /** @type {Set<string>} */ const indexes = new Set();
  for (const d of ds) { const x = idx.get(cleIndex(d, an)); for (const id of (x && Array.isArray(x.ids) ? x.ids : [])) indexes.add(cleBase(d, an, String(id))); }
  if (listes) ds.forEach((d, i) => { for (const g of (Array.isArray(listes[i]) ? listes[i] : [])) if (g && g.fichier != null) { const k = cleBase(d, an, String(g.fichier)); fichiers.set(k, { d, id: String(g.fichier), g, hors: !indexes.has(k) }); } });
  const manquent = [...indexes].filter((k) => !fichiers.has(k));
  const lus = await lireGroupe(depot, manquent);
  for (const k of manquent) { const g = lus.get(k); if (g) { const [, d, , id] = /^base-pieces:([^:]+):(\d+):(.*)$/.exec(k) || []; fichiers.set(k, { d, id, g, hors: false }); } }
  /** @type {any[]} */ const out = [];
  for (const { d, id, g, hors } of [...fichiers.values()].sort((a, b) => a.d.localeCompare(b.d) || a.id.localeCompare(b.id))) {
    for (const p of (Array.isArray(g.pieces) ? g.pieces : []).filter((/** @type {any} */ y) => y && typeof y === 'object')) out.push({ cle: `${id}#${p.rang}`, domaine: d, fichier: id, nom: g.nom, dossier: g.dossier, ...(hors ? { hors_index: true } : {}), ...p, ...(SHA.test(String(g.empreinte || '').toLowerCase()) ? { empreinte_fichier: String(g.empreinte).toLowerCase() } : {}) });
  }
  return notees ? out : out.map((p) => avecReponse(p, (idx.get(CLE_REPONSES + an) || {}).reponses || {}));
}

/**
 * Liens pièce ↔ ligne de l'année recalculés (base-liens:<an>) à partir de base-banque:<an> ; null si la banque n'est pas rangée.
 * @param {any} depot @param {number} an @param {string} le @param {any[]|null} [lignesBanque]
 */
export async function recalculerLiens(depot, an, le, lignesBanque = null) {
  return enFile(`base-liens:${an}`, async () => {
  let lignes = lignesBanque, banqueMaj = le;
  if (!lignes) { const b = await depot.etatLire(`base-banque:${an}`); lignes = b && Array.isArray(b.lignes) ? b.lignes : null; banqueMaj = b ? b.maj : null; }
  if (!lignes) return null;
  const pieces = await piecesDeLAnnee(depot, an);
  // lot 26 : pièces sans paiement en banque payées par un gérant (comptes rendus contrôlés, source complète seulement)
  const g = await gerantsDe(depot, an);
  const periodes = new Map(), parts = await partsDesLots(depot, pieces, SOURCES_INTER, periodes); // lot 35 : périodes imprimées des appels
  const avant = avecCodes(joindre(pieces, lignes, OPTIONS_LIENS)), liens = avecCodes(relierGerants({ pieces, liens: avant, gerants: g, biens: BIENS_LMNP, alias: LIBELLES_VENDEURS, parts, periodes })), compteur = compterLiens(avant, liens); // lot A-13 : raison_code (liste fermée), compteur avant/après gérants
  // lot 20 : verdict de chaque ligne « pièce attendue », calculé avec les liens (jamais l'un sans l'autre) ; lot A26d : loyers prouvés par leur contrat ; lot virements-2026-1 : virements rendus, factures de N-1 payées en N
  const { verdicts: v, reportees } = await verdictsEtReportees(an, { pieces, lignes, liens, faits: faitsDe(depot), lire: (c) => depot.etatLire(c), lirePieces: (a) => piecesDeLAnnee(depot, a) });
  await depot.etatEcrire(`base-liens:${an}`, { maj: le, liens, compteur, gerants: Object.fromEntries(g.map((x) => [x.source, x.jeu])), ...(reportees.length ? { reportees } : {}) });
  const relu = await depot.etatLire(`base-liens:${an}`);
  if (!relu || !Array.isArray(relu.liens) || relu.liens.length !== liens.length) throw new Error('liens non relus après écriture');
  await depot.etatEcrire(`base-verdicts:${an}`, { maj: le, banque_maj: banqueMaj, ...v });
  const rv = await depot.etatLire(`base-verdicts:${an}`);
  if (!rv || !Array.isArray(rv.verdicts) || rv.verdicts.length !== v.verdicts.length) throw new Error('verdicts non relus après écriture');
  // lot 22 : écarts avec le FEC du cabinet (faits « fec », jeu actif) recalculés avec les liens ; FEC absent ou illisible :
  // aucun écart écrit (les anciens restent, marqués périmés par leurs dates), la raison est rendue
  let ecarts = null, erreurEcarts = null, fin = null, erreurFin = null, liasse = null, erreurLiasse = null, historique = /** @type {any} */ (null), acq = /** @type {string | null | undefined} */ (undefined);
  try {
    const fec = await lignesFec(depot, an);
    if (!fec) erreurEcarts = 'FEC de l\'année pas encore rangé en faits (robot « Comptes intermédiaires »)';
    else {
      const e = ecartsFec({ fec: fec.lignes, lignes, pieces, liens, cfg: CFG_CLASSEMENT, an, sources: SOURCES_INTER, biens: BIENS_LMNP, decisions: DECISIONS_ECARTS });
      await depot.etatEcrire(`base-ecarts:${an}`, { maj: le, banque_maj: banqueMaj, fec_jeu: fec.jeu, ...e });
      const re = await depot.etatLire(`base-ecarts:${an}`);
      if (!re || !Array.isArray(re.ecarts) || re.ecarts.length !== e.ecarts.length) throw new Error('écarts non relus après écriture');
      ecarts = e.compte;
      // lot 25 : fin d'année, seulement pour l'exercice du tableau du cabinet
      if (IMMOS_LMNP && String(IMMOS_LMNP.au || '').startsWith(`${an}-`)) try {
        const f = finAnnee({ an, immos: IMMOS_LMNP, fec: fec.lignes, journauxOuverture: JOURNAUX_OUVERTURE }); // dotations seules (lot A-5a-3)
        await depot.etatEcrire(`base-fin:${an}`, { maj: le, banque_maj: banqueMaj, fec_jeu: fec.jeu, immos_sha: EMPREINTE_IMMOS, ...f });
        const rf = await depot.etatLire(`base-fin:${an}`);
        if (!rf || !Array.isArray(rf.dotations) || rf.dotations.length !== f.dotations.length) throw new Error('fin d\'année non relue après écriture');
        fin = f.compte;
      } catch (x) { erreurFin = String((x && /** @type {any} */ (x).message) || x).slice(0, 160); }
      // lot 28 : liasse 2033-B depuis le journal (écarts, verdicts, sources), jugée sur la liasse déposée lue par le robot
      try {
        const [jg, jp, ja, jr] = await Promise.all([depot.etatLire(`base-juge-liasse:${an}`), depot.etatLire(`base-juge-liasse-prec:${an}`), depot.etatLire(`base-juge-accuse:${an}`), depot.etatLire(`base-juge-prets:${an}`)]);
        const { acc, pages, fiscalLu } = lectureDuJuge({ an, jg, jp, ja }); // lot 29 : accusé lu, 39 C de l'an dernier, annexes du juge
        const etatSources = await etatDesSources(faitsDe(depot), SOURCES_INTER, an); // sources de l'étape 3 (liasse-entiere.js)
        const l = liasse2033B({ an, fec: fec.lignes, ecarts: e, verdicts: v.verdicts, lignes, pieces, acceptes: ecartsPourLiasse(ECARTS_ACCEPTES, an, ANNEES_JUGEES),
          juge: jg ? { texte: jg.page, fichier: jg.fichier, sha256: jg.sha256, accuse: acc.ok ? `dépôt du ${/** @type {any} */ (acc).depot}, compte-rendu positif du destinataire` : null, plus_recentes: jg.plus_recentes } : null,
          biensQuotePart: biensQuotePart(), journauxOuverture: JOURNAUX_OUVERTURE, regles: REGLES_RESULTAT, sources: etatSources, fiscal: fiscalLu, prets: pretsPourLiasse(an, jr) });
        const ent = liasseEntiere({ an, fec: fec.lignes, journauxOuverture: JOURNAUX_OUVERTURE, regles: REGLES_LIASSE, b: l, pages, prec39c: jp ? jp.page : null, accuseOk: acc.ok, plusRecentes: jg ? jg.plus_recentes || [] : [], precN1: jp, prets: pretsPourLiasse(an, jr) }); // AOUV : precN1 = 2033-C N-1
        l.f2031_jeu = await brancher2031(faitsDe(depot), an, ent, { b: l.cases, accuse: acc, plusRecentes: jg ? jg.plus_recentes || [] : [], jugeSha: jg ? jg.sha256 : null }); fusionnerLiasse(l, ent, acc); // lot A-5c-2 : cases de la 2031 déposée
        // lot A-5a-1 : actions 57, 58, 25 (erreur à part, la liasse reste rangée) ; A-5a-3 : acquisitions (action 23)
        const plus = { plusRecentes: jg ? jg.plus_recentes || [] : [], lireTextes: async (/** @type {string[]} */ es) => { const m = await lireGroupe(depot, es.map((x) => CLE_TEXTE + x)); return new Map(es.map((x) => [x, m.get(CLE_TEXTE + x)])); }, lireSuivantes: async () => (await import('./_compta_lignes_suivantes.js')).lignesSuivantes(an) }; /* lot A24g */ const FL = await import('../compta/preuves/fin-lmnp.js'), pa = jp ? jp.page_2033a || null : null; l.interets_courus = (await import('../compta/preuves/interets-courus.js')).interetsCourusSur({ an, fec: fec.lignes, journauxOuverture: JOURNAUX_OUVERTURE, ...pretsPourLiasse(an, jr) }); /* lot A24a1 (action 24) */ l.limite_39c = (await import('../compta/preuves/limite-39c.js')).limite39cSur({ an, fec: fec.lignes, fecJeu: fec.jeu, journauxOuverture: JOURNAUX_OUVERTURE, cases: l.cases }); // lot A59 (action 59)
        l.fin_lmnp = await FL.finLmnpSur({ fx: faitsDe(depot), an, fec: fec.lignes, lignes, pieces, liens, precA: pa, pages, ...plus, journauxOuverture: JOURNAUX_OUVERTURE, reglesBilan: REGLES_LIASSE.bilan });
        completerLiasse(l, { fec: fec.lignes, an, journauxOuverture: JOURNAUX_OUVERTURE, regles: { ...REGLES_LIASSE, resultat: REGLES_RESULTAT } }); /* lot A22d (action 22) */ await depot.etatEcrire(`base-liasse:${an}`, { maj: le, banque_maj: banqueMaj, fec_jeu: fec.jeu, ecarts_version: e.version, juge_sha: jg ? jg.sha256 : null, prec_sha: jp ? jp.sha256 : null, accuse_sha: ja ? ja.sha256 || null : null, prets_sig: jr ? jr.sig || null : null, ...l });
        const rl = await depot.etatLire(`base-liasse:${an}`);
        if (!rl || !Array.isArray(rl.cases) || rl.cases.length !== l.cases.length) throw new Error('liasse non relue après écriture');
        acq = FL.erreurAcquisitions(rl.fin_lmnp); // A-5a-3 : contrôle lu sur ce qui est RANGÉ
        liasse = l.compte; historique = await historiqueLiasse(faitsDe(depot), an, rl); // lot 38 : après base-liasse, erreur à part
      } catch (x) { erreurLiasse = String((x && /** @type {any} */ (x).message) || x).slice(0, 160); }
    }
  } catch (x) { erreurEcarts = String((x && /** @type {any} */ (x).message) || x).slice(0, 160); }
  return { pieces: pieces.length, reliees: liens.filter((x) => x.ligne).length, liens, compteur, verdicts: v.compte, base_verdicts: rv, ecarts, ...(fin ? { fin } : {}), ...(erreurFin ? { erreur_fin: erreurFin } : {}), ...(liasse ? { liasse } : {}), ...(historique && historique.erreur_historique ? { erreur_historique: historique.erreur_historique } : {}), ...(erreurLiasse ? { erreur_liasse: erreurLiasse } : {}), ...(erreurEcarts ? { erreur_ecarts: erreurEcarts } : {}),
    // correction G2 : liasse jamais rangée (FEC absent, exception, relecture ratée) = acquisitions non calculées, bloquant pour le robot
    ...(acq === undefined ? { erreur_acquisitions: `acquisitions non rangées : ${erreurLiasse || erreurEcarts || 'fin d\'année LMNP non calculée'}`.slice(0, 200) } : acq ? { erreur_acquisitions: acq } : {}) };
  });
}

/** lot 22 : faits de la base (dépôt en mémoire des tests sans faits : jamais la vraie base) @param {any} depot */
export const faitsDe = (depot) => depot.faits || (!(depot.etat instanceof Map) && process.env.SUPABASE_URL ? creerFaits(stockageQgEtat()) : null);
/** lot 26 : lignes des comptes rendus de gérant (sources de config/intermediaires.json avec faits.bien), jeu actif ; aucune
 * base de faits : [] @param {any} depot @param {number} an */
async function gerantsDe(depot, an) {
  const faits = faitsDe(depot);
  if (!faits) return [];
  const out = [];
  for (const s of SOURCES_INTER.filter((/** @type {any} */ x) => x.faits && x.faits.bien)) {
    const r = await lignesGerant(s.id, an, faits);
    if (r.jeu) out.push({ source: s.id, jeu: r.jeu, complet: r.complet === true, lignes: r.lignes || [] });
  }
  return out;
}
/**
 * lot 27 : part du lot géré imprimée sur chaque appel de fonds commun (config/intermediaires.json › source.lotCopro { bien, lot, source }),
 * lue dans le texte gardé de la pièce (texte-piece:<empreinte>) ; jamais un pourcentage calculé. @param {any} depot @param {any[]} pieces
 */
export async function partsDesLots(depot, pieces, sources = SOURCES_INTER, /** @type {Map<string, string>|null} */ periodes = null) {
  /** @type {Map<string, { montant: number, mois: string, source: string }>} */ const out = new Map();
  const lots = (sources || []).filter((/** @type {any} */ x) => x && x.lotCopro).map((/** @type {any} */ x) => ({ ...x.lotCopro, src: x.id })).filter((/** @type {any} */ x) => x && x.bien && /^\d+$/.test(String(x.lot)) && typeof x.source === 'string' && x.source.trim().length >= 20);
  for (const p of pieces || []) {
    const l = lots.find((/** @type {any} */ x) => net(x.bien) === net(p.bien || p.bien_du_dossier));
    if ((!l && !periodes) || p.type !== 'appel-fonds' || !p.empreinte_fichier) continue;
    const t = await depot.etatLire(CLE_TEXTE + p.empreinte_fichier), complet = t && t.complet === true && typeof t.texte === 'string';
    // relecture 1 : texte complet seulement (un texte coupé ne prouve ni « un seul montant » ni « un seul mois », ni une seule période)
    const per = periodes && complet ? periodeImprimee(t.texte) : null; if (per && periodes) periodes.set(p.cle, per);
    const q = l && complet ? partDuLot(t.texte, String(l.lot)) : null;
    if (q) out.set(p.cle, { ...q, source: l.src });
  }
  return out;
}
/**
 * lot 22 : lignes du FEC de l'exercice lues dans les faits « fec » du jeu actif (api/_faits.js), jamais dans un rapport ;
 * null si aucun jeu actif. Faits : depot.faits (tests) sinon la base Mon QG.
 * @param {any} depot @param {number} an
 */
export async function lignesFec(depot, an) {
  const faits = faitsDe(depot);
  if (!faits) return null;
  const actif = await faits.jeuActif('fec', an);
  if (!actif || !actif.valeur || !actif.valeur.doc) return null;
  const fs = await faits.faitsDuDoc('fec', actif.valeur.doc, { max: 50000 });
  if (Number.isInteger(actif.valeur.lignes) && fs.length !== actif.valeur.lignes) throw new Error(`FEC : ${fs.length} faits lus pour ${actif.valeur.lignes} lignes du jeu`);
  return { jeu: actif.cle, lignes: fs.map(([cle, v]) => ({ cle, journal: v.journal_fec, date: v.date, compte: v.compte_fec, libelle: v.libelle_imprime, debit: v.champs.debit, credit: v.champs.credit, piece_date: v.champs.piece_date, piece_ref: v.reference ?? null, ecriture: v.champs.ecriture_num ?? null })) };
}

/** une ligne envoyée par le robot, contrôlée @param {any} l */
const ligneOk = (l) => l && typeof l === 'object' && typeof l.id === 'string' && l.id.length > 0 && l.id.length <= 200 && typeof l.compte === 'string'
  && /^\d{4}-\d\d-\d\d$/.test(String(l.date)) && (l.date_achat == null || /^\d{4}-\d\d-\d\d$/.test(String(l.date_achat)))
  && Number.isInteger(l.montant) && typeof l.libelle === 'string' && l.libelle.length <= 500
  && ['regle', 'type', 'pcg', 'bien'].every((k) => l[k] == null || (typeof l[k] === 'string' && l[k].length <= 80));

/**
 * Op basebanque (robot « Classement » seulement) : lignes classées de l'année rangées, puis liens calculés avec les pièces
 * rangées. Réponse : des comptes seulement (journal public, règle 11).
 * @param {any} b { an, lignes } @param {{ depot?: any, porte?: () => Promise<any>, maintenant?: () => string, relevesLusLe?: string }} [o]
 *   relevesLusLe : date du dernier passage complet, donnée par un recalcul depuis la base (api/_compta_recalcul.js) ; sinon maintenant
 */
export async function rangerBanque(b, { depot = depotSupabase(), porte = porteEcriture, maintenant = () => new Date().toISOString(), relevesLusLe } = {}) {
  const an = Number(b && b.an);
  if (!anOk(an)) return { ok: false, erreur: 'année illisible' };
  const ls = Array.isArray(b && b.lignes) ? b.lignes : null;
  if (!ls) return { ok: false, erreur: 'lignes : tableau attendu' };
  if (ls.length > MAX_LIGNES_BANQUE) return { ok: false, erreur: `trop de lignes : ${ls.length} reçues, ${MAX_LIGNES_BANQUE} au plus par envoi (corps de requête Vercel limité à 4,5 Mo) ; rien n'est rangé` };
  const mauvaise = ls.findIndex((l) => !ligneOk(l));
  if (mauvaise >= 0) return { ok: false, erreur: `ligne ${mauvaise + 1} illisible` };
  const lignes = ls.map((/** @type {any} */ l) => ({ id: l.id, compte: l.compte, date: l.date, ...(l.date_achat ? { date_achat: l.date_achat } : {}), montant: l.montant, libelle: l.libelle,
    regle: l.regle ?? null, type: l.type ?? null, pcg: l.pcg ?? null, bien: l.bien ?? null }));
  const le = maintenant();
  await porte();
  await depot.etatEcrire(`base-banque:${an}`, { maj: le, releves_lus_le: relevesLusLe || le, lignes });
  const relu = await depot.etatLire(`base-banque:${an}`);
  if (!relu || !Array.isArray(relu.lignes) || relu.lignes.length !== lignes.length) return { ok: false, erreur: 'base non relue après écriture' };
  /** @type {any} */ let r = null, er = null; try { r = await recalculerLiens(depot, an, le, lignes); } catch (e) { er = `banque rangée, liens ou verdicts non calculés : ${String((e && /** @type {any} */ (e).message) || e).slice(0, 80)}`; }
  // lot base 4b, A-16 : jeu « classement » rangé APRÈS les verdicts de CE passage (liens en échec : sans verdict, repli prudent) ; ne lève jamais
  const jc = await import('./_compta_faits_classement.js').then((m) => m.rangerClassement(an, lignes, { faits: faitsDe(depot), ...(depot.journalBanque ? { journal: depot.journalBanque } : {}), verdicts: r ? r.base_verdicts : null, banqueMaj: le, liensMaj: le })).catch((e) => ({ erreur_jeu: String((e && e.message) || e).slice(0, 120) }));
  if (!r) return { ok: false, erreur: er || 'banque rangée, liens non calculés', ...jc };
  return { ok: true, an, ...jc, lignes: lignes.length, pieces: r.pieces, reliees: r.reliees, sans_lien: r.liens.length - r.reliees, compteur: r.compteur, compteur_lignes: compterLignes(lignes, r.base_verdicts.verdicts), verdicts: r.verdicts, ecarts: r.ecarts, ...(r.fin ? { fin: r.fin } : {}), ...(r.erreur_fin ? { erreur_fin: r.erreur_fin } : {}), ...(r.erreur_ecarts ? { erreur_ecarts: r.erreur_ecarts } : {}),
    ...(r.erreur_liasse ? { erreur_liasse: r.erreur_liasse } : {}), ...(r.erreur_acquisitions ? { erreur_acquisitions: r.erreur_acquisitions } : {}) };
}

/** contient tous les mots de q @param {string} q @param {any[]} champs */
const contient = (q, champs) => { const t = ` ${champs.map((x) => String(x ?? '')).join(' ').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()}`; return q.split(/\s+/).filter(Boolean).every((m) => t.includes(m)); };

/**
 * Outil chercher_base (lecture seule) : lignes filtrées d'une table, leur nombre, la somme des montants et le temps de calcul.
 * Lot 20 : table banque, chaque ligne « pièce attendue » porte son verdict et sa raison (base-verdicts) ; filtre verdict.
 * @param {{ table?: string, an?: any, domaine?: string, q?: string, bien?: string, mois?: string, type?: string, theme?: string, verdict?: string, statut?: string, max?: any }} a
 * @param {{ depot?: any, faits?: any }} [o]
 */
export async function chercherBase(a = {}, { depot = depotSupabase(), faits = undefined } = {}) {
  const t0 = Date.now();
  const table = String(a.table || 'pieces'), an = Number(a.an);
  if (!TABLES.includes(table)) return { erreur: `table inconnue : ${TABLES.join(', ')}` };
  if (!anOk(an)) return { erreur: 'an manquant ou illisible (AAAA)' };
  const domaine = a.domaine ? String(a.domaine) : null;
  if (domaine && !DOMAINES.includes(domaine)) return { erreur: `domaine inconnu : ${DOMAINES.join(', ')}` };
  if (a.mois && !/^\d{4}-\d\d$/.test(String(a.mois))) return { erreur: 'mois illisible (AAAA-MM)' };
  if (a.verdict && !VERDICTS.includes(String(a.verdict))) return { erreur: `verdict inconnu : ${VERDICTS.join(', ')}` };
  const statutsPermis = a.table === 'liasse' ? ORDRE_STATUTS : a.table === 'fin' ? STATUTS_FIN : STATUTS_ECARTS, liasseEntite = table === 'liasse' && !!domaine && !['lmnp', 'perso'].includes(domaine); // lot C2-2b2b-1 : statuts R1 contrôlés par le renvoi
  if (a.statut && !liasseEntite && !statutsPermis.includes(String(a.statut))) return { erreur: `statut inconnu : ${statutsPermis.join(', ')}` };
  const q = String(a.q || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const max = Math.min(2000, Math.max(1, Number(a.max) || 200));
  const filtre = (/** @type {any} */ x, /** @type {any[]} */ champs, /** @type {string|null} */ date) => (!q || contient(q, champs)) && (!a.bien || memeBien(x.bien, a.bien))
    && (!a.mois || String(date || '').startsWith(String(a.mois))) && (!a.type || x.type === a.type) && (!a.theme || x.theme === a.theme || x.pcg === a.theme);
  /** @type {any[]} */ let lignes;
  /** @type {Record<string, any>} */ const enPlus = {};
  if (table === 'pieces') {
    const [pieces, liens] = await Promise.all([piecesDeLAnnee(depot, an, domaine), depot.etatLire(`base-liens:${an}`)]);
    const parPiece = new Map((liens && Array.isArray(liens.liens) ? liens.liens : []).map((/** @type {any} */ x) => [x.piece, x]));
    lignes = pieces.filter((p) => filtre(p, [p.vendeur, p.remarque, p.numero, p.nom], p.date)).map((p) => {
      const l = parPiece.get(p.cle);
      return { ...p, reliee: !!(l && l.ligne), ligne_banque: (l && l.ligne) || null, ...(l && Array.isArray(l.lignes) ? { lignes_banque: l.lignes } : {}), ...(l && l.ligne ? { regle_lien: l.regle } : { raison: l ? l.raison : 'liens pas encore calculés (robot « Classement »)' }) };
    });
  } else if (table === 'banque' && domaine && !['lmnp', 'perso'].includes(String(domaine))) { const r = await (await import('./_compta_faits_releves.js')).chercherBanqueEntite(an, String(domaine).toUpperCase(), a, q, faits || faitsDe(depot), { provisoire: true }); /* lot 2026-prov-2 : jeu provisoire montré ici seulement */ if (r.erreur) return { table, an, erreur: r.erreur, ms: Date.now() - t0 }; lignes = /** @type {any[]} */ (r.lignes); Object.assign(enPlus, r.enPlus); // lot FCI-31a : jeu « classement-<entité> »
  } else if (table === 'banque') {
    const [b, vs, li] = await Promise.all([depot.etatLire(`base-banque:${an}`), depot.etatLire(`base-verdicts:${an}`), depot.etatLire(`base-liens:${an}`)]);
    // relecture 1 (MOYEN) : verdicts rendus seulement s'ils ont été calculés avec CES lignes et CES liens ; relecture 2 (GRAVE) :
    // noter_pieces recalcule liens et verdicts sans toucher la banque : la banque utilisée est gardée à part (banque_maj)
    const frais = !!(vs && Array.isArray(vs.verdicts) && b && li && vs.banque_maj === b.maj && vs.maj === li.maj);
    if (!frais) enPlus.note_verdicts = vs ? 'verdicts à vérifier : calculés avant les dernières lignes ou les derniers liens (robot « Classement » à relancer)' : 'verdicts pas encore calculés (robot « Classement »)';
    const pv = new Map((frais ? vs.verdicts : []).map((/** @type {any} */ x) => [x.ligne, x]));
    lignes = (b && Array.isArray(b.lignes) ? b.lignes : []).map((/** @type {any} */ l) => { const x = pv.get(l.id);
      return x ? { ...l, verdict: x.verdict, raison: x.raison, pieces: x.pieces } : l; })
      .filter((/** @type {any} */ l) => filtre(l, [l.libelle], l.date) && (!a.verdict || l.verdict === a.verdict));
    if (frais) { /** @type {Record<string, number>} */ const cv = Object.fromEntries(VERDICTS.map((v) => [v, 0])); for (const l of lignes) if (l.verdict) cv[l.verdict]++; enPlus.compte_verdicts = cv; }
    if (domaine) enPlus.note = 'domaine non appliqué : le journal de banque LMNP est rangé par compte (filtrer par type ou bien)'; if (b && b.maj) Object.assign(enPlus, { maj: b.maj, releves_lus_le: b.releves_lus_le || b.maj });
  } else if (table === 'plateformes') {
    // lot base 3 : vue à plat du jeu actif (faits rangés en ajout seul), aucun calcul ici ; q = nom de la plateforme
    // lot base 3g : noms connus = sources de la config rangées en faits (export ou factures), par id ou nom de lecteur
    const { lignesPlateforme, nomsPlateformes } = await import('./_compta_faits_plateformes.js');
    const noms = nomsPlateformes();
    const connues = Object.keys(noms);
    const nom = connues.find((x) => q.split(/\s+/).includes(x));
    if (!nom) return { erreur: `plateforme à donner dans q (${connues.join(', ')})` };
    const plateforme = noms[nom];
    const r = await lignesPlateforme(plateforme, an, faits);
    // autres mots de q : l'année de l'exercice (ignorée), le bien (« abritel arles », « abritel saint maurice ») ou un n° de
    // réservation ; un mot non reconnu = erreur dite, jamais « 0 € » en silence
    const mots = q.split(/\s+/).filter((w) => w && w !== nom && w !== String(an));
    const reste = mots.join(' ');
    // biens connus = ceux de la config gardée dans le jeu (un bien sans ligne dans l'exercice reste reconnu)
    const biens = [...new Set([...r.biens.map(String), ...r.lignes.map((/** @type {any} */ x) => x.bien)])];
    if (r.jeu && a.bien && !biens.some((b) => memeBien(b, a.bien))) return { erreur: `bien inconnu pour cette plateforme : ${a.bien} (biens : ${biens.join(', ')})` };
    if (a.mois && !String(a.mois).startsWith(`${an}-`)) return { erreur: `mois ${a.mois} hors de l'exercice ${an}` };
    const parBien = !!reste && biens.some((b) => memeBien(b, reste));
    const parResa = !parBien && mots.length > 0 && mots.every((w) => r.lignes.some((/** @type {any} */ x) => String(x.reservation || '').toLowerCase() === w));
    if (r.jeu && mots.length && !parBien && !parResa) return { erreur: `mot non reconnu dans q (ni bien, ni n° de réservation) : ${reste}` };
    const ignores = ['domaine', 'type', 'theme'].filter((k) => /** @type {any} */ (a)[k]);
    if (ignores.length) enPlus.filtres_ignores = ignores;
    const sansQ = (/** @type {any} */ x) => (!parBien || memeBien(x.bien, reste)) && (!parResa || mots.includes(String(x.reservation || '').toLowerCase()))
      && (!a.bien || memeBien(x.bien, a.bien)) && (!a.mois || String(x.mois || x.periode || x.date || '').startsWith(String(a.mois)));
    // montant = revenu lu (brut d'un export, chiffre d'affaires, ventes ou montant perçu d'une facture) : dit par le jeu
    lignes = r.lignes.filter(sansQ).map((/** @type {any} */ l) => ({ ...l, montant: r.revenu && r.revenu !== 'brut' ? l.montant : l.brut, montant_verifie: true }));
    Object.assign(enPlus, { plateforme, jeu: r.jeu, montant_est: r.libelle_revenu || 'revenu brut de la plateforme (exercice = date de paiement)', comparaison_fec: r.comparaison, a_prouver: r.a_prouver,
      complet: r.complet, ...(r.jeu && !r.complet ? { incomplet: `${r.a_prouver.length} à prouver, hors de la somme (raisons : ${[...new Set(r.a_prouver.map((/** @type {any} */ x) => String(x.raison || 'raison non dite')))].join(' ; ')})` } : {}),
      ...(r.jeu ? {} : { note: 'aucun passage complet du robot « Comptes intermédiaires » pour cet exercice' }) });
  } else if (table === 'soldes') {
    // lot base 4a : solde au 31/12 de chaque compte suivi, lu dans le jeu actif « releves » (faits imprimés des relevés), aucun calcul ici
    const fx = faits || faitsDe(depot);
    if (!fx) return { table, an, erreur: 'base des faits pas branchée', ms: Date.now() - t0 };
    const r = await (await import('./_compta_faits_releves.js')).lignesSoldes(an, fx, a.domaine && a.domaine !== 'lmnp' ? (a.domaine === 'perso' ? 'perso' : String(a.domaine).toUpperCase()) : 'LMNP'), ignores = ['type', 'theme', 'bien', 'mois', 'verdict', 'statut'].filter((k) => /** @type {any} */ (a)[k]);
    lignes = r.lignes.filter((/** @type {any} */ x) => !q || contient(q, [x.compte, x.banque])); if (ignores.length) enPlus.filtres_ignores = ignores;
    Object.assign(enPlus, { jeu: r.jeu, complet: r.complet, compteurs: r.compteurs, a_prouver: r.a_prouver, montant_est: 'solde au 31/12 du compte (centimes, règle 7 : relevé qui contient le 31/12 − mouvements datés après, recoupé au centime) ; statut a-prouver = hors de la somme, même si un solde est calculé (raisons de la ligne)',
      ...(r.jeu ? (r.complet ? {} : { incomplet: `${r.a_prouver.length} à prouver (raisons : ${[...new Set(r.a_prouver.map((/** @type {any} */ x) => String(x.raison)))].slice(0, 8).join(' ; ')})` }) : { note: 'aucun passage complet du robot « Journal de banque » pour cet exercice (faits des relevés)' }) });
  } else if (table === 'nuits') { // lot 31 : nuits par bien et par mois du jeu actif « nuits » (complet ou incomplet), aucun calcul ici
    const r = await (await import('./_compta_faits_nuits.js')).chercherNuits(an, a, faits || faitsDe(depot)); if (r.erreur) return { table, an, erreur: r.erreur, ms: Date.now() - t0 }; lignes = /** @type {any[]} */ (r.lignes); Object.assign(enPlus, r.enPlus);
  } else if (table === 'classement') { // lot base 4b : lignes du jeu actif « classement » (api/_compta_faits_classement.js), aucun calcul ici
    const r = await (await import('./_compta_faits_classement.js')).chercherClassement(an, a, q, faits || faitsDe(depot), depot); if (r.erreur) return { table, an, erreur: r.erreur, ms: Date.now() - t0 }; lignes = /** @type {any[]} */ (r.lignes); Object.assign(enPlus, r.enPlus);
  } else if (table === 'ecarts') {
    // lot 22 : écarts avec le FEC du cabinet (base-ecarts), rendus seulement s'ils suivent la banque et les liens en base
    const [e, b, li] = await Promise.all([depot.etatLire(`base-ecarts:${an}`), depot.etatLire(`base-banque:${an}`), depot.etatLire(`base-liens:${an}`)]);
    // relecture 1 (MOYEN) : un nouveau FEC rangé (jeu actif changé) rend les écarts périmés
    const fx = faitsDe(depot), jeuFec = fx ? await fx.jeuActif('fec', an) : null;
    if (e && jeuFec && e.fec_jeu !== jeuFec.cle) return { table, an, erreur: 'écarts à vérifier : FEC du cabinet changé depuis le calcul (noter_pieces ou robot « Classement » à relancer)', ms: Date.now() - t0 };
    const frais = !!(e && Array.isArray(e.ecarts) && b && li && e.banque_maj === b.maj && e.maj === li.maj);
    if (!frais) return { table, an, erreur: e ? 'écarts à vérifier : calculés avant les dernières lignes ou les derniers liens (noter_pieces ou robot « Classement » à relancer)' : 'écarts pas encore calculés (FEC rangé en faits, puis noter_pieces ou robot « Classement »)', ms: Date.now() - t0 };
    lignes = e.ecarts.filter((/** @type {any} */ x) => (!q || contient(q, [x.libelle, x.cause, x.compte])) && (!a.theme || x.compte === a.theme)
      && (!a.mois || String(x.date || '').startsWith(String(a.mois))) && (!a.statut || x.statut === a.statut)).map((/** @type {any} */ x) => ({ ...x, montant_verifie: true }));
    /** @type {Record<string, number>} */ const ce = Object.fromEntries(STATUTS_ECARTS.map((v) => [v, 0])); for (const x of lignes) ce[x.statut]++;
    Object.assign(enPlus, { compte_ecarts: ce, comptes: a.theme ? e.comptes.filter((/** @type {any} */ c) => c.compte === a.theme) : e.comptes, fec_jeu: e.fec_jeu, maj: e.maj,
      montant_est: 'écart signé comme le FEC : débit − crédit (charge positive, produit négatif)' });
    const ignores = ['domaine', 'type', 'bien', 'verdict'].filter((k) => /** @type {any} */ (a)[k]);
    if (ignores.length) enPlus.filtres_ignores = ignores;
  } else if (table === 'fin') { // lot 25 (dotations, base-fin) ; lot A-5a-3 : acquisitions de fin_lmnp seulement (api/_compta_fin_table.js)
    const r = await chercherFin({ depot, an, a, q, faitsDe, contient, empreinteImmos: EMPREINTE_IMMOS });
    if ('erreur' in r) return { table, an, erreur: r.erreur, ms: Date.now() - t0 }; lignes = r.lignes; Object.assign(enPlus, r.enPlus);
  } else if (liasseEntite) { const r = await (await import('./_compta_liasse_entite.js')).chercherLiasseEntite(an, String(domaine).toUpperCase(), a, q, faits || faitsDe(depot)); if (r.erreur) return { table, an, erreur: r.erreur, ms: Date.now() - t0 }; lignes = /** @type {any[]} */ (r.lignes); Object.assign(enPlus, r.enPlus); } else if (table === 'liasse') { // lot C2-2b2b-1 : liasse IS d'une entité (jeu liasse-appli-<e>)
    // lot 28 : liasse 2033-B depuis le journal (base-liasse), rendue seulement si elle suit la banque, les liens et le FEC en base
    const { l, fr } = await liasseFraiche(depot, an, faitsDe); // lot 38 : même règle que les mesures ; A-5a-1 : sources de fin_lmnp (api/_compta_fin_table.js)
    if (!fr.ok) return { table, an, erreur: fr.raison === 'absente' ? 'liasse pas encore calculée pour cet exercice (FEC rangé et robot « Classement » requis)' : 'liasse à vérifier : calculée avant les dernières lignes, les derniers liens, le dernier FEC ou la dernière liasse déposée (noter_pieces ou robot « Classement » à relancer)', ms: Date.now() - t0 };
    lignes = l.cases.filter((/** @type {any} */ x) => (!a.statut || x.statut === a.statut) && (!a.theme || x.case === a.theme || x.formulaire === a.theme))
      .map((/** @type {any} */ x) => { const { prouve_centimes: pc, ...y } = x; const ok = x.statut === 'prouvee' && Number.isInteger(pc); return { ...y, montant: ok ? pc : null, montant_verifie: ok }; });
    const jo = await (await import('./_compta_cases_lmnp.js')).joindreCases(depot, an, l, lignes); lignes = jo.lignes; enPlus.cases_journal = jo.cases_journal; // lot A26j-1 : cases lues au journal, à côté
    Object.assign(enPlus, { compte_liasse: l.compte, ordre_statuts: ORDRE_STATUTS, juge: l.juge, accuse: l.accuse || null, pages_illisibles: l.pages_illisibles || null, hors_lot: l.hors_lot, non_classes: l.non_classes, fec_jeu: l.fec_jeu, maj: l.maj,
      fin_lmnp: l.fin_lmnp || null, interets_courus: l.interets_courus || null, limite_39c: l.limite_39c || null, // lots A24a1, A59 ; lot A-5a-1 : ouverture, cessions, part privée
      montant_est: 'case prouvée seulement (centimes) ; « cabinet » = case du FEC du cabinet arrondie à l\'euro, « juge » = case lue sur la liasse déposée (euros)' });
  } else {
    const [liens, b, pieces] = await Promise.all([depot.etatLire(`base-liens:${an}`), depot.etatLire(`base-banque:${an}`), piecesDeLAnnee(depot, an, domaine)]);
    const lg = new Map((b && Array.isArray(b.lignes) ? b.lignes : []).map((/** @type {any} */ l) => [l.id, l])), pc = new Map(pieces.map((p) => [p.cle, p]));
    lignes = (liens && Array.isArray(liens.liens) ? liens.liens : []).filter((/** @type {any} */ x) => pc.has(x.piece)).map((/** @type {any} */ x) => {
      const p = pc.get(x.piece), l = x.ligne ? lg.get(x.ligne) : null;
      return { ...x, vendeur: p.vendeur, date: p.date, montant: p.montant, montant_verifie: p.montant_verifie, montant_ocr: p.montant_ocr === true, bien: p.bien, type: p.type, theme: p.theme, remarque: p.remarque, ...(p.hors_index ? { hors_index: true } : {}), ...(l ? { date_banque: l.date, libelle: l.libelle, montant_banque: l.montant } : {}) };
    }).filter((/** @type {any} */ x) => filtre(x, [x.vendeur, x.libelle, x.remarque], x.date));
  }
  // pièce au montant non vérifié sur son texte (scan sans texte) : somme à part, et chaque ligne le dit
  const nonVerif = (/** @type {any} */ x) => table !== 'banque' && x.montant_verifie !== true;
  if (table !== 'banque') lignes = lignes.map((x) => (nonVerif(x) && Number.isInteger(x.montant) ? { ...x, verification: x.verification || NON_VERIFIE } : x));
  const somme = lignes.reduce((s, x) => s + (Number.isInteger(x.montant) && !nonVerif(x) ? x.montant : 0), 0);
  const sommeNV = lignes.reduce((s, x) => s + (Number.isInteger(x.montant) && nonVerif(x) ? x.montant : 0), 0);
  return { table, an, ...(domaine ? { domaine } : {}), nombre: lignes.length, somme: euros(somme), somme_centimes: somme,
    ...(table !== 'banque' ? { somme_non_verifiee: euros(sommeNV), somme_non_verifiee_centimes: sommeNV, nombre_non_verifie: lignes.filter((x) => Number.isInteger(x.montant) && nonVerif(x)).length } : {}),
    ...(table !== 'banque' && lignes.some((x) => x.hors_index) ? { hors_index: lignes.filter((x) => x.hors_index).length } : {}),
    montants: table === 'ecarts' ? 'centimes signés comme le FEC : débit − crédit (charge positive, produit négatif ; lignes de banque inversées)' : 'centimes signés (pièce : positif = dépense, négatif = avoir ; banque : négatif = débit) ; somme = montants vérifiés sur le texte de la pièce seulement',
    ...enPlus, ...(lignes.length > max ? { coupe: enPlus.coupe || `liste coupée à ${max} lignes (somme et nombre sur toutes)` } : {}), lignes: lignes.slice(0, max), ms: Date.now() - t0 };
}

/**
 * Texte complet de chaque pièce lue avec succès (réponse de lire_piece_jointe, pièces jointes comprises), gardé UNE fois sous
 * texte-piece:<sha256> : la pièce n'est jamais rouverte. Texte d'un PDF (_texteEntier) ; sinon texte lu par OCR (complet ou
 * début seulement : un texte complet remplace plus tard un début). Ne lève jamais.
 * @param {any} r @param {{ etatLire: Function, etatEcrire: Function }} depot @param {string} [le]
 */
export async function garderTextes(r, depot, le = new Date().toISOString()) {
  if (!r || typeof r !== 'object') return { gardes: 0 };
  let gardes = 0;
  /** @type {string[]} */ const erreurs = [];
  for (const x of [r, ...(Array.isArray(r.lus) ? r.lus : [])]) {
    if (!x || typeof x !== 'object' || x.erreur || !SHA.test(String(x.empreinte || ''))) continue;
    const brut = typeof x._texteEntier === 'string' ? x._texteEntier : typeof x.texte_complet === 'string' ? x.texte_complet : typeof x.texte === 'string' ? x.texte : null;
    if (brut == null || !brut.trim()) continue;
    const coupe = x.coupe === true || x.incomplet === true, complet = (typeof x._texteEntier === 'string' || typeof x.texte_complet === 'string') && !coupe, pages = x.coupe === true && Number.isInteger(x.pages_lues) && Number.isInteger(x.pages_total) ? { pages_lues: x.pages_lues, pages_total: x.pages_total } : {}; // textes-coupes-2 : lecture coupée ou incomplète = jamais complète
    const cle = CLE_TEXTE + String(x.empreinte).toLowerCase();
    try {
      await enFile(cle, async () => {
        const avant = await depot.etatLire(cle);
        if (avant && typeof avant.texte === 'string' && (avant.complet || !complet)) { if (avant.complet && avant.origine === 'ocr' && !avant.par && avant.tronque === false && x.coupe === true && Number.isInteger(x.pages_total) && (avant.texte.match(/^=== Page \d+ ===$/gm) || []).length < x.pages_total) { await depot.etatEcrire(cle, { ...avant, complet: false, pages_total: x.pages_total }); gardes++; } return; } // textes-coupes-2 : OCR rangé complet contredit par une lecture coupée (moins d'en-têtes de page que son total) : incomplet, texte gardé
        // secrets masqués AVANT l'écriture (mot de passe imprimé sur un relevé de gérant, code, n° de carte : api/_secret.js)
        const texte = masque(brut.replace(/\u0000/g, ''));
        await depot.etatEcrire(cle, { nom: masque(String(x.nom || '')).slice(0, 200), le, origine: x._texte === true ? 'texte' : 'ocr', complet, ...pages, texte: texte.slice(0, MAX_TEXTE), tronque: texte.length > MAX_TEXTE, longueur: texte.length });
        gardes++;
      });
    } catch (e) { erreurs.push(String((e && /** @type {any} */ (e).message) || e).slice(0, 80)); }
  }
  return { gardes, ...(erreurs.length ? { erreur: erreurs.join(' ; ') } : {}) };
}
