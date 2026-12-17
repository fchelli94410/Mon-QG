// D61 (09/12/2026, demande de Franck : « est-ce que mon LMNP me fait gagner de l'argent ou m'en fait perdre ? … il manque
// le remboursement de prêt ») : ce que la location meublée rapporte VRAIMENT, mois par mois, en total et par appartement.
// Argent qui reste = loyers encaissés − dépenses payées − mensualités de prêt complètes − impôts (taxe foncière, CFE).
// Pur et testé (tests/compta-cashflow.test.js). Montants en CENTIMES entiers. Rien n'est deviné :
// - loyers, dépenses, impôts : lignes du registre (onglets Recettes et Charges, lues par calculerChiffres de api/_lmnp.js) ;
// - prêts : débits LUS sur les relevés (« Pointage bancaire.json » du robot de pointage), reliés à leur appartement par le
//   numéro du prêt écrit dans le libellé (config/lmnp.json › biens[].prets, chaque prêt cite le papier où son numéro est lu).
// - un prêt sans débit lu pour un mois = mois « incomplet » (jamais un faux 0) ; un appartement sans prêts dans les réglages
//   = « prêt à vérifier » ; le total n'est donné que si tout est lu, sinon « incomplet » avec ce qu'il faut fournir.
// - jamais deux fois : quand les mensualités viennent du relevé, les intérêts du registre (ligne 294 de la 2033-B) et,
//   si la mensualité les contient (assuranceIncluse), les assurances du prêt du registre ne sont plus comptés en dépenses.
// - impôts = lignes du registre classées « impôts et taxes » (ligne 244 : taxe foncière, CFE…), sorties des dépenses.
// Relecture du 09/12 : prêt « aVerifier » dans les réglages (raison écrite) ou mal décrit = appartement « à vérifier », jamais complet ;
// début / fin du prêt (« AAAA-MM », seulement s'ils sont lus dans la source) : pas d'échéance demandée hors période ; mois d'un débit
// = date d'échéance écrite dans le libellé si lisible, sinon date du débit ; deux débits pour un mois ou montant négatif = signalé ;
// ligne 294 qui mêle intérêts et assurance (assurance hors mensualité) : rien retiré, « à séparer » ; achats à amortir dits à part
// (achats) car leur paiement (compte ou déblocage du prêt) n'est pas lu ; total = somme des mois + horsMois (lignes datées de l'année seule).

// Lot D66 (Franck, 09/12/2026) : B3 un doute de prêt ne vaut que pour SON année (aVerifierAnnees) et seulement s'il touche le
// montant (aVerifierBloquant false = doute sur l'identité du prêt, débits lus quand même : dit en « à vérifier » replié, jamais
// « incomplet ») ; C1 mois sans aucune ligne de loyer au registre (année ouverte) = « loyers pas encore saisis », jamais 0,00 € ;
// C2 chaque manque est une puce courte (alertes : { texte ≤ 10 mots, detail replié : numéro, fichier, source }), mois regroupés
// par la brique commune de l'écran (public/compta-ui.js › moisGroupes).
import { suspendusDe, interetsAnnee } from './_pret_papier.js';
import '../public/compta-ui.js';
import { couvertureDesReleves, moisCouverts, comptesAttendus } from './_banque_juge.js';
import { empreinte } from './_reglees.js';
import { relierPaiements, rapprocherLoyers, cleLigne, pieceAchatNommee } from './_compta_paiements.js';
import { aLireEnLigne } from './_compta_lecture_en_ligne.js'; // D372
import { piecesRelues } from './_compta_pieces_relues.js'; // D383
import { cleMouvement, debitDAchat } from './_compta_banque_reliee.js'; import { directsGestionnaires, gestionnaireDe, fraisAjoute, fraisDuBien } from './_compta_frais_gestionnaire.js'; // D400 ; D410, D411
import { REGISTRE } from './_compta_reglages.js'; // D373 : site et numéro du compte pour la commande du robot
import { POINTAGE, LMNP } from './_config.js'; // D229 : comptes attitrés à un bien (biensCompte)
/** D242 (G6, audit du 15/12/2026 : « une ligne = une pièce ») : ligne du registre qui couvre plusieurs mois sans détail « (N x M) »
 * (ex. « Commissions janv.-sept. », « Ménage (janv.-oct.) ») : un total en bloc, jamais une preuve (pur). */
// D242 (G6) : un mois = un mot entier (« Marseille », « Decor » ne sont pas des mois) ; bloc = 2 mois ou plus cités, sauf « (N x M) » (N lignes égales).
const MOIS_MOT = /\b(janv(?:ier)?|jan|f[ée]vr?(?:ier)?|mars?|avr(?:il)?|mai|juin|juil(?:let)?|jul|ao[ûu]t|sept(?:embre)?(?=\.|embre|\s*[-–/à)]|$)|oct(?:obre)?|nov(?:embre)?|d[ée]c(?:embre)?)\b\.?/gi;
const NUM_MOIS = (/** @type {string} */ m) => { const t = m.toLowerCase().normalize('NFD').replace(/[̀-ͯ.]/g, ''); return t.startsWith('juil') || t === 'jul' ? 7 : t.startsWith('juin') ? 6 : ['jan', 'fev', 'mar', 'avr', 'mai', '', '', 'aou', 'sep', 'oct', 'nov', 'dec'].indexOf(t.slice(0, 3)) + 1; };
const PIECE_NOMMEE = /relev|rapport|compte[- ]rendu|\bcrg\b|factur|d[ée]compte|ticket|re[çc]u|avis|\.pdf\b/i, PIECE_ABSENTE = /manquant|introuvable|[àa] trouver|\?|[àa] faire|[àa] demander|\bpas d|non re[çc]u/i;
const EXPORT_NOMME = /\bexport\b|\.csv\b/i; // D357 : retenue d'une plateforme lue dans son export (jamais pour un bouton)
/** D245 (G7, audit du 15/12 ; MAR3) : statut de la pièce d'une charge payée : « jointe » (papier relié au débit par le pointage, ou nommé
 * au registre pour une retenue ou un bouton), « non requise » (débit classé « sans facture » par une règle : prêt, frais de la banque…),
 * sinon « manquante ». Jamais supposée : un débit « à justifier » ou « décidé » sans papier = manquante.
 * @param {any} c ligne du registre @param {any} pay paiement relié @param {any[]} debits lignes de banque passées à relierPaiements
 * @returns {{ statut: 'jointe' | 'non requise' | 'manquante', source?: string, nommee?: boolean }} */
export function pieceDe(c, pay, debits) {
  const nommee = String((c && c.justificatif) || '').trim();
  if (pay && pay.detail === 'montant nul : rien à payer') return { statut: 'non requise', source: 'montant nul' };
  if (pay && (pay.comment === 'debit' || pay.comment === 'somme')) {
    const L = (pay.debits || []).map((/** @type {any} */ d) => (debits || [])[d.i]).filter(Boolean);
    // relecture D250 : débit lu sur le relevé du compte du gérant = le relevé est la pièce (dépense de l'agence, détail sur le relevé)
    if (L.length && L.every((l) => /^compte du g[ée]rant\b/.test(String(l.compte || '')) && l.fichier)) return { statut: 'jointe', source: L.map((l) => `relevé du compte du gérant : ${l.fichier}`).join(' + ') };
    if (L.length && L.every((l) => l.statut === 'justifié' && l.justif)) return { statut: 'jointe', source: L.map((l) => String(l.justif)).join(' + ') };
    // D350 : débit « perso par défaut » (aucune facture rangée sous son montant) : la pièce est celle que la ligne nomme au registre
    if (L.length && L.every((l) => l.defaut)) return pieceAchatNommee(c) ? { statut: 'jointe', source: `nommée au registre, pas encore relue : ${nommee}`, nommee: true } : { statut: 'manquante' };
    // relecture D245 : règle « sans facture » validée seulement ; débit rangé « hors LMNP » jamais « non requise » pour une charge LMNP
    if (L.length && L.every((l) => l.statut === 'sans facture' && !l.regleAValider && !/hors\s+lmnp/i.test(String(l.raison || '')))) return { statut: 'non requise', source: L.map((l) => String(l.raison || 'règle sans facture')).join(' ; ') };
    // D354 : avoir relié à un crédit lu : la pièce est celle que la ligne nomme au registre (avoir, facture, PDF)
    if (L.length && L.every((l) => l.entree)) return pieceAchatNommee(c) ? { statut: 'jointe', source: `nommée au registre, pas encore relue : ${nommee}`, nommee: true } : { statut: 'manquante' };
    // D351 : débit relié (décidé, sans papier au pointage) d'une ligne qui nomme sa pièce d'achat : pièce nommée, pas encore relue
    if (L.length && L.every((l) => l.statut === 'décidé' && !/hors\s+lmnp|perso/i.test(String(l.raison || ''))) && pieceAchatNommee(c)) return { statut: 'jointe', source: `nommée au registre, pas encore relue : ${nommee}`, nommee: true };
    // D362 : débits cités au registre de natures mêlées (l'un justifié par son papier, l'autre décidé ou perso par défaut) : chacun a sa pièce
    if (pay.comment === 'somme' && /cité au registre/.test(String(pay.detail || '')) && L.length && L.every((l) => (l.statut === 'justifié' && l.justif) || ((l.defaut || (l.statut === 'décidé' && !/hors\s+lmnp|perso/i.test(String(l.raison || '')))) && pieceAchatNommee(c)))) return { statut: 'jointe', source: L.map((l) => (l.statut === 'justifié' && l.justif ? String(l.justif) : `nommée au registre, pas encore relue : ${nommee}`)).join(' + '), nommee: true };
    return { statut: 'manquante' };
  }
  // relecture D245 : retenue ou bouton : la colonne Justificatif doit NOMMER un papier (relevé, rapport, facture…), jamais « manquant » ou « ? » ;
  // pièce nommée mais pas encore relue (fichier et montant) : dite comme telle (nommee: true), à vérifier par le rapprochement loyers ↔ versements
  if (pay && (pay.comment === 'retenu' || pay.comment === 'bouton')) {
    // D367 : retenue déduite d'un versement relié, Justificatif « Rangé… » et objet qui nomme sa pièce avec son numéro ou sa date
    // (« facture 1665699978 », « export … du 08/12/2026 ») = nommée ; pièce dite absente, attendue ou à fournir : manquante
    const o = String((c && c.objet) || ''), absente = /\bsans\b|perdu|absent|\baucun|non fourni|pas re[çc]u|[àa] fournir|attendu|en attente|[àa] venir|manque/i;
    if (pay.comment === 'retenu' && /^rang[ée](?![a-z])/i.test(nommee) && !PIECE_ABSENTE.test(nommee) && !absente.test(nommee) && (/\bfacture\s*(n[°o]\s*)?[A-Z0-9-]*\d{3,}/i.test(o) || /\bexport\b[^()]*\d{2}\/\d{2}\/\d{4}/i.test(o)) && !PIECE_ABSENTE.test(o) && !absente.test(o)) return { statut: 'jointe', source: `nommée au registre, pas encore relue : ${o}`, nommee: true };
    return nommee && (PIECE_NOMMEE.test(nommee) || (pay.comment === 'retenu' && EXPORT_NOMME.test(nommee))) && !PIECE_ABSENTE.test(nommee)
      ? { statut: 'jointe', source: `nommée au registre, pas encore relue : ${nommee}`, nommee: true } : { statut: 'manquante' };
  }
  return { statut: 'manquante' };
}
/** D350 (16/12/2026) : débits que relierPaiements peut prendre : hors prêts ; un débit « perso » décidé reste exclu ; un débit
 * rangé « perso par défaut » par le pointage (drapeau parDefautMixte : compte mixte, aucune facture rangée) est gardé, marqué
 * defaut (pris seulement s'il nomme le fournisseur d'une ligne qui nomme sa pièce d'achat). @param {any[]} lignes pointage.lignes
 * @param {RegExp[]} libPrets @returns {any[]} */
export function debitsPourPaiements(lignes, libPrets) {
  const defaut = (/** @type {any} */ l) => l.parDefautMixte === true && l.sens !== 'credit'; // relecture D350 : drapeau du pointage, débits seuls
  return (lignes || []).filter((l) => l && !(libPrets || []).some((r) => r.test(String(l.libelle || ''))) && (!/^perso\b/i.test(String(l.raison || '')) || defaut(l)))
    .map((l) => (defaut(l) ? { ...l, defaut: true } : l));
}
/** D379 (16/12/2026, alerte Accueil « Le Havre : 86 € payés par l'agence, refacturés au locataire ») : le remboursement est lu quand
 * un relevé du même gérant, même bien, dans le mois ou les 2 suivants, porte une recette de lot (hors loyer et provisions) au même montant au
 * centime, et une seule. Ex. : relevé Poulet février, lot 2 « Entretien divers 86,00 ».
 * @param {any} d dépense payée par l'agence (debitsMandant) @param {any[]|undefined} recettesLot recettes de lot lues @param {any[]} [debits] toutes les dépenses de l'agence @returns {boolean} */
export function remboursementLu(d, recettesLot, debits) {
  const c = Math.round(Number(d && d.montant) * 100), v = String(d && d.versement || '').split('|'), mois = v[v.length - 1], gerant = v[0];
  if (!Number.isFinite(c) || c <= 0 || !/^\d{4}-\d\d$/.test(mois)) return false;
  const [a, m] = mois.split('-').map(Number), fin = `${a + Math.floor((m + 1) / 12)}-${String(((m + 1) % 12) + 1).padStart(2, '0')}`; // relecture D379 : mois de la dépense et les 2 suivants
  // relecture D379 : une seule dépense de ce montant pour ce bien chez ce gérant, et une seule recette qui lui répond
  if ((Array.isArray(debits) ? debits : [d]).filter((x) => x && x.bien === d.bien && Math.round(Number(x.montant) * 100) === c && String(x.versement || '').split('|')[0] === gerant).length !== 1) return false;
  return (Array.isArray(recettesLot) ? recettesLot : []).filter((x) => x && x.gerant === gerant && x.bien === d.bien && x.centimes === c && String(x.mois) >= mois && String(x.mois) <= fin).length === 1;
}
/** D357 (16/12/2026, coordinateur 15 h 52 : relevé Poulet janvier) : dépenses payées par l'agence sur le compte du gérant (debitsMandant)
 * que le registre classe « Exclu » (refacturées au locataire, pas une charge) : même bien, même mois que le relevé, même montant au
 * centime, une seule ligne possible et une seule dépense pour cette ligne = expliquées (le mois du relevé n'est plus bloqué).
 * @param {any[]} debitsMandant @param {any[]} exclus lignes du registre (bien, date, montant en centimes, traitement) @returns {Set<number>} index expliqués */
export function depensesAgenceExpliquees(debitsMandant, exclus) {
  // relecture D357 : « Exclu » sert aussi aux doublons : seulement une ligne dite refacturée, dont le fournisseur est nommé par la dépense
  const sa = (/** @type {any} */ t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const mot = (/** @type {any} */ f) => sa(f).split(/[^a-z0-9]+/).filter((m) => m.length >= 4).sort((a, b) => b.length - a.length)[0] || null;
  const E = (exclus || []).filter((e) => e && e.traitement === 'Exclu' && typeof e.montant === 'number' && e.montant > 0 && /refactur/.test(sa(`${e.objet || ''} ${e.remarque || ''}`)) && mot(e.fournisseur));
  const cand = (debitsMandant || []).map((x) => {
    const mois = String(x && x.versement || '').split('|').pop(), c = Math.round(Number(x && x.montant) * 100);
    return E.map((e, k) => ({ e, k })).filter(({ e }) => e.bien === x.bien && sa(x && x.libelle).includes(String(mot(e.fournisseur))) && String(e.date).slice(0, 7) === mois && Math.round(e.montant) === c).map(({ k }) => k);
  });
  const vise = new Map();
  cand.forEach((ks) => ks.forEach((k) => vise.set(k, (vise.get(k) || 0) + 1)));
  return new Set(cand.map((ks, j) => (ks.length === 1 && vise.get(ks[0]) === 1 ? j : -1)).filter((j) => j >= 0));
}
/** D354 (16/12/2026) : crédits lus (pointage › entrees) offerts à relierPaiements pour les AVOIRS du registre seulement (montant
 * négatif : relierPaiements ne relie un crédit qu'à une ligne négative) ; crédit d'un payeur de loyers (gérant, plateforme : exclus)
 * jamais pris. entree: true, k = index dans entrees. @param {any[]} entrees @param {RegExp[]} [exclus] @returns {any[]} */
export function creditsPourAvoirs(entrees, exclus = []) {
  return (entrees || []).map((e, k) => ({ e, k })).filter(({ e }) => e && e.sens === 'credit' && Number.isFinite(Number(e.montant)) && Number(e.montant) !== 0
    && !(exclus || []).some((r) => r instanceof RegExp && r.test(String(e.libelle || ''))))
    .map(({ e, k }) => ({ ...e, montant: Math.abs(Number(e.montant)), entree: true, k }));
}
/** D346 (16/12/2026, points 47 et 50) : bien auquel le pointage rattache un débit, lu et jamais deviné : décision « lmnp <bien> »
 * (le nom du bien seul, comme D258) ou papier « justifié » rangé dans le dossier du bien (« 1xx-<Bien>…/… »). Un seul bien possible,
 * sinon null. @param {any} l ligne du pointage @param {string[]} noms biens @returns {string|null} */
export function bienDuDebit(l, noms) {
  // relecture D346 (GRAVE) : seulement un prélèvement de taxe foncière (libellé lu), jamais un autre débit du bien
  if (!/\bimpot tf\b|taxe fonci/i.test(sansAccents(String((l && l.libelle) || '')))) return null;
  const plat = (/** @type {any} */ t) => sansAccents(String(t || '')).toLowerCase().replace(/[^a-z]/g, '');
  const r = /^lmnp ([a-zà-ÿ]+(?:[ -][a-zà-ÿ]+)*)$/i.exec(String((l && l.raison) || '').trim());
  if (r) { const t = (noms || []).filter((n) => plat(n) === plat(r[1])); if (t.length === 1) return t[0]; }
  const seg = l && l.statut === 'justifié' && /^\d{3}-/.test(String(l.justif || '')) ? plat(String(l.justif).split('/')[0].replace(/^\d{3}-/, '').split(' - ')[0]) : ''; // « 115-Arles - André Benoît » → arles
  const t = seg ? (noms || []).filter((n) => plat(n) && seg === plat(n)) : [];
  return t.length === 1 ? t[0] : null;
}
export const estBloc = (/** @type {any} */ objet) => { const t = String(objet || ''); return new Set((t.match(MOIS_MOT) || []).map(NUM_MOIS).filter((n) => n > 0)).size >= 2 && !/\(\s*\d+\s*[x×]\s*[\d\s.,]+\s*€?\s*\)/i.test(t); };
// D255 : mois cités par un total en bloc, dans l'ordre ; « janv.-sept. » (deux mois reliés par un tiret ou « à ») = tous les mois entre
export const moisDuBloc = (/** @type {any} */ objet) => {
  const t = String(objet || ''), ms = [...t.matchAll(MOIS_MOT)];
  const n = ms.map((x) => NUM_MOIS(x[0])).filter((x) => x > 0);
  const plage = (/** @type {number} */ k) => /^\s*(?:[-–]|à)\s*$/.test(t.slice((ms[k].index || 0) + ms[k][0].length, ms[k + 1].index));
  if (ms.length === 2 && n.length === 2 && plage(0)) return n[0] < n[1] ? Array.from({ length: n[1] - n[0] + 1 }, (_, k) => n[0] + k) : []; // « déc.-mars » (2 années) : pas sûr
  if (ms.some((_, k) => k < ms.length - 1 && plage(k))) return []; // relecture D255 : plage parmi 3 mois ou plus (« janv.-mars et juin ») : pas dépliée, reste un bloc
  return [...new Set(n)];
};
// D255 : payeur qui se paie sur ce qu'il reverse (dernier mot du motif « retenue », comme api/_compta_paiements.js › rapprocherLoyers)
const payeurRetenu = (/** @type {RegExp|null} */ re, /** @type {string} */ t) => { if (!re) return null; const m = new RegExp(re.source, 'i').exec(String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()); return m ? (m[0].split(/\s+/).pop() || null) : null; };
const UI = /** @type {any} */ (globalThis).ComptaUI;

const p2 = (n) => String(n).padStart(2, '0');
const enCentimes = (v) => { const n = Number(v); return Number.isFinite(n) ? Math.round(n * 100) : null; };
// D216 (Franck, 15/12/2026 : « l'appli doit être autonome, je ne dois pas repasser par Claude ») : chaque point de la trésorerie
// porte ses boutons (actions) ou sa règle automatique (auto). Un bouton « réglé » écrit le point dans le registre « Points réglés.json »
// de l'année (api/_reglees_ecrire.js, route /api/point-regle) avec une empreinte par mois : le mois répondu n'est plus incomplet.
export const empreintePoint = (/** @type {string} */ bien, /** @type {string} */ code, /** @type {string|number} */ periode) => empreinte({ bien, document: 'tresorerie', periode, code });
export const SANS_ARGENT = /\bextourne|\bcharges? (?:à|a) payer\b|\bFNP\b|factures? non parvenues?|\b(?:charges?|produits?) constat[ée]+s? d.avance|\bCCA\b|\bPCA\b|\bécriture d.OD\b|\bOD\b|\bdotations? aux\b|\bavoir non remboursable \(bon d.achat\)/i; // D360 : avoir non remboursable (bon d'achat) = aucun mouvement bancaire
// D359 (Franck 16/12/2026 : « relevé Abritel manquant » dit alors que le relevé était lu) : cause lue d'un loyer hors trésorerie =
// l'erreur d'un relevé de versement lu qui cite son montant au centime (« 638,21 € ») ; sinon null (aucun relevé lu ne le cite).
/** n° d'annonce des relevés de versement du bien (config/lmnp.json › nuits.versements.<clé>.biens.<id>). @param {any} b */
export const refsAnnonces = (b) => { const nom = String((b && b.nom) || ''), x = (LMNP.biens || []).find((y) => y.id === (b && b.id) || y.nom === nom || String(y.nom).startsWith(`${nom} `)); const V = (LMNP.nuits && LMNP.nuits.versements) || {}; return x ? Object.values(V).flatMap((v) => (v && v.biens && Array.isArray(v.biens[x.id]) ? v.biens[x.id].map(String) : [])) : []; };
// relecture D359 : erreur « bien N » d'un relevé : seulement si N est un n° d'annonce du bien (refs) ; jamais une dépense de l'agence.
export const causeLoyer = (/** @type {any} */ x, /** @type {any[]} */ erreurs, /** @type {string[]} */ refs = []) => { const m = `${(Math.abs(Number(x && x.montant) || 0) / 100).toFixed(2).replace('.', ',')} €`; const re = new RegExp(`(^|[^0-9,])${m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`); return (erreurs || []).map(String).find((e) => re.test(e) && !/payé par l'agence/.test(e) && (!/ : bien [^ :]+ : /.test(e) || refs.some((r) => e.includes(` : bien ${r} : `)))) || null; };
export const TOUS = 'tous les appartements';
export const LIEN_REGISTRE = (/** @type {number} */ an) => `/api/home?op=ouvrir-registre&an=${an}`;
/** Bouton qui note le point réglé (mois listés) ; decision = phrase gardée dans le registre des points réglés. */
const regler = (/** @type {string} */ libelle, /** @type {string[]} */ empreintes, /** @type {string} */ sujet, /** @type {string} */ decision) => ({ libelle, regle: { empreintes, sujet, decision } });

/** D73 : mois couverts par les relevés lus, compte par compte. @param {any[]} releves @returns {Map<string, Set<string>>} */
function moisLusParCompte(releves) {
  const out = new Map();
  for (const c of couvertureDesReleves(releves)) {
    if (!c || !c.du || !c.au) continue;
    const k = String(c.compte || '');
    if (!out.has(k)) out.set(k, new Set());
    for (const m of moisCouverts([c])) out.get(k).add(m);
  }
  return out;
}

/** Dernier mois fini de l'année an à la date aujourdhui (AAAA-MM-JJ) : 12 pour une année passée, 0 si rien n'est fini. */
export function dernierMoisClos(an, aujourdhui) {
  const a = Number(String(aujourdhui || '').slice(0, 4)), m = Number(String(aujourdhui || '').slice(5, 7));
  if (!a || !m) return 0;
  if (a > an) return 12;
  if (a < an) return 0;
  return m - 1;
}

/** Mois (1-12) d'une date du registre ou du relevé dans l'année an ; null = pas de mois (année seule) ; -1 = autre année ou illisible. */
function moisDe(date, an) {
  const s = String(date || '');
  const r = /^(\d{4})(?:-(\d{2}))?/.exec(s);
  if (!r) return -1;
  if (Number(r[1]) !== an) return -1;
  return r[2] ? Number(r[2]) : null;
}

/** Les prêts d'un appartement, lus dans les réglages : prets undefined = rien d'écrit (prêt à vérifier), [] = aucun prêt écrit
 * avec sa source ; malDecrits = prêts écrits mais incomplets (numéro, motif, compte, source, ou début/fin « AAAA-MM » illisible) :
 * jamais retirés en silence, l'appartement est « à vérifier » (relecture du 09/12, M4). */
const MOIS_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
function pretsDe(cfg) {
  if (!cfg || !Array.isArray(cfg.prets)) return { prets: undefined, malDecrits: 0 };
  const ok = cfg.prets.filter((p) => p && p.numero && p.libelle instanceof RegExp && p.compte && p.source
    && (p.debut == null || MOIS_RE.test(String(p.debut))) && (p.fin == null || MOIS_RE.test(String(p.fin)))
    && (p.aVerifierAnnees == null || (Array.isArray(p.aVerifierAnnees) && p.aVerifierAnnees.every((a) => Number.isInteger(a))))
    && (p.aVerifierBloquant == null || typeof p.aVerifierBloquant === 'boolean')
    // D77 : suspension d'échéances accordée par la banque (mois « AAAA-MM » à 0 €), toujours avec le papier de la banque en source
    && (p.suspensions == null || (Array.isArray(p.suspensions) && p.suspensions.every((x) => x && x.source && Array.isArray(x.mois) && x.mois.every((m) => MOIS_RE.test(String(m)))))));
  return { prets: ok, malDecrits: cfg.prets.length - ok.length };
}

/** Mois rattaché à un débit de prêt : date d'échéance écrite dans le libellé (« ECH 05/01/26 », « Echéance 05/01/2026 ») si
 * lisible, sinon date du débit (relecture du 09/12, M2 : échéance débitée le 1er du mois suivant). */
function moisDuDebit(l, an) {
  // D73 : échéance impayée reprise plus tard (« Prelevement echeance impayee / du 05 10 ») : mois de l'échéance ; année du débit,
  // ou celle d'avant si ce mois est après le mois du débit (échéance de décembre reprise en janvier)
  const imp = /impay[ée]e?s?[\s/]*du\s+(\d{2})[\s/.](\d{2})(?:[\s/.](\d{4}|\d{2}))?(?!\d)/i.exec(String(l.libelle || ''));
  if (imp && Number(imp[2]) >= 1 && Number(imp[2]) <= 12) {
    const d = /^(\d{4})-(\d{2})/.exec(String(l.date || ''));
    const a = imp[3] ? (imp[3].length === 2 ? 2000 + Number(imp[3]) : Number(imp[3])) : d ? Number(d[1]) - (Number(imp[2]) > Number(d[2]) ? 1 : 0) : null;
    return a === an ? Number(imp[2]) : -1;
  }
  const m = /(?<![a-zà-ÿ0-9])[ée]ch(?:[ée]ance)?\b\.?[^0-9\n]{0,12}(\d{2})[/.](\d{2})[/.](\d{4}|\d{2})(?!\d)/i.exec(String(l.libelle || ''));
  if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12) {
    const a = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    return a === an ? Number(m[2]) : -1;
  }
  return moisDe(l.date, an);
}

const ACHATS = 'Achats à amortir';
/** DC41 : additionne des tables famille → centimes ; plus gros montant d'abord (nom en cas d'égalité) ; familles à 0 retirées. */
function triFamilles(/** @type {Map<string, number>[]} */ tables) {
  const t = new Map();
  for (const x of tables) for (const [k, v] of x) t.set(k, (t.get(k) || 0) + v);
  return [...t].filter(([, v]) => v !== 0).map(([nom, montant]) => ({ nom, montant })).sort((a, b) => b.montant - a.montant || a.nom.localeCompare(b.nom, 'fr'));
}

/** D229 (G1, audit du 15/12/2026) : relevés des comptes attitrés à CE seul bien (config/pointage.json › biensCompte), avec leur
 * contrôle de soldes (robots/releves_lecture.mjs › controleSoldes). Compte partagé entre plusieurs biens : pas compté ici (pur). */
export function soldesDuBien(releves, bien, tousBiens, an, biensCompte = POINTAGE.biensCompte) {
  // D246 : compte attitré OU partagé (Crédit Agricole Arles + Courbevoie, LCL Le Havre + Montévrain) : un relevé faux d'un compte
  // partagé rend « non arrêtés » tous les biens qui le partagent (l'argent de chacun y passe)
  const attitre = (compte) => { const r = (biensCompte || []).find(([rc]) => rc instanceof RegExp && rc.test(String(compte || ''))); if (!r || !(r[1] instanceof RegExp)) return false; return (tousBiens || []).filter((b) => r[1].test(sansAccents(b))).includes(bien); };
  const dans = (x) => String(x.mois || x.au || x.du || '').startsWith(String(an)) || String(x.du || '').startsWith(String(an));
  const R = (Array.isArray(releves) ? releves : []).filter((x) => x && !x.couvre && !x.enLigne && attitre(x.compte) && dans(x)); // D385 : opérations en ligne = sans soldes ; relevé partiel : ne couvre aucun mois (dit ailleurs)
  const ecarts = R.filter((x) => x.soldes && x.soldes.ecart !== 0).map((x) => ({ compte: x.compte, nom: x.nom, ecart: x.soldes.ecart }));
  // D246 : suite des relevés d'un même compte : clôture de l'un = ouverture du suivant (sinon des opérations entre les deux ne sont pas lues)
  const fin = (/** @type {any} */ x) => String(x.au || (x.mois ? `${x.mois}-31` : '') || '');
  const trous = /** @type {{ compte: string, nom: string, ecart: number, trou?: boolean }[]} */ ([]);
  for (const c of new Set(R.map((x) => x.compte))) {
    // relecture D246 : relevés aux soldes non lus gardés dans la suite (jamais comparés par-dessus) ; relevés qui se chevauchent pas comparés
    // relecture D246 (vu en prod) : plusieurs comptes de la même banque (LCL 00518021110 et 00518207399Z) : une suite par numéro lu dans le nom
    const num = (/** @type {any} */ x) => { const m = /(\d{8,}[A-Z]?)/.exec(String(x.nom || '')); return m ? m[1] : ''; };
    for (const n of new Set(R.filter((x) => x.compte === c).map(num))) {
      // même relevé déposé deux fois sous deux noms (« COMPTEDEDEPOTS_…_20260205.pdf » et « 2026-02-05 - Releve LCL … ») :
      // mêmes soldes d'ouverture et de clôture = un seul relevé dans la suite (vu en prod 15/12)
      const vus = new Set();
      const L = R.filter((x) => x.compte === c && num(x) === n).sort((a, b) => fin(a).localeCompare(fin(b)))
        .filter((x) => { if (!x.soldes) return true; const k = `${x.soldes.ouverture}|${x.soldes.cloture}`; if (vus.has(k)) return false; vus.add(k); return true; });
      for (let k = 1; k < L.length; k++) {
      const p = L[k - 1], q = L[k], a = p.soldes, b = q.soldes;
      if (!a || !b || fin(p) === fin(q) || (q.du && p.au && q.du <= p.au)) continue;
      // D346 : trou couvert par un autre relevé du même compte, aux soldes justes, qui commence au plus tard à la fin du premier et
      // finit au plus tôt au début du second (relevé de toute la période redemandé à la banque) : les opérations entre les deux sont lues
      if (p.au && q.du && R.some((r) => r !== p && r !== q && r.compte === c && num(r) === n && r.soldes && r.soldes.ecart === 0 && r.du && r.au && r.du <= p.au && r.au >= q.du)) continue;
      if ((a.postes || 1) !== (b.postes || 1)) continue; // poste annexe présent sur un seul des deux : pas comparable
      if (a.cloture !== b.ouverture) trous.push({ compte: c, nom: `entre « ${p.nom} » et « ${q.nom} »`, ecart: b.ouverture - a.cloture, trou: true });
    }

    }
  }
  return { controles: R.filter((x) => x.soldes && x.soldes.ecart === 0).length, ecarts: [...ecarts, ...trous], nonLus: R.filter((x) => !x.soldes).map((x) => x.nom), comptes: [...new Set(R.map((x) => x.compte))] };
}
/**
 * D244 (pour le bilan, fil « bilan LMNP sans solde de calage ») : disponibilités au 31/12 = solde de clôture LU sur le relevé qui
 * couvre décembre, pour chaque compte de la location meublée (config/pointage.json › biensCompte), contrôlé au centime (D229).
 * Le relevé de décembre arrive souvent en janvier (BRED « 2027-01-02 … n01 ») : passer les relevés des années an ET an + 1.
 * Jamais deviné : un compte sans relevé de décembre, aux soldes non lus ou faux = inventaire null, avec la raison.
 * @param {any[]} releves « Pointage bancaire.json » › releves (an et an + 1) @param {number|string} an @param {any[]} [biensCompte] @param {any[]} [attendus]
 * @returns {{ inventaire: { centimes: number, source: string } | null, raison: string | null, comptes: { compte: string, nom: string | null, cloture: number | null }[] }}
 */
export function disponibilitesLMNP(releves, an, biensCompte = POINTAGE.biensCompte, attendus = comptesAttendus(LMNP.comptesPointes, biensCompte)) {
  const fin = `${an}-12-31`;
  const dansLMNP = (/** @type {string} */ c) => (biensCompte || []).some(([rc]) => rc instanceof RegExp && rc.test(String(c || '')));
  // relecture D244 : comptes ATTENDUS (ouverts au 31/12, pas fermés avant), pas seulement ceux dont un relevé est arrivé
  const comptes = (attendus || []).filter((a) => a && dansLMNP(a.compte) && (!a.ouvert || a.ouvert <= fin) && (!a.ferme || a.ferme >= fin)).map((a) => String(a.compte)).sort();
  const R = (Array.isArray(releves) ? releves : []).filter((x) => x && !x.couvre && !x.enLigne && comptes.includes(String(x.compte))); // D385
  // relecture D244 : seul un relevé dont la fin LUE est le 31/12 donne le solde du 31/12 ; « mois » seul ou fin au 02/01 = date de clôture pas au 31/12
  const lignes = comptes.map((c) => {
    const juste = R.filter((x) => x.compte === c && x.au === fin && x.soldes && x.soldes.ecart === 0);
    const vals = [...new Set(juste.map((x) => x.soldes.cloture))];
    const autre = R.some((x) => x.compte === c && (x.mois === `${an}-12` || (x.du && x.au && x.du <= fin && x.au >= fin)));
    const pb = vals.length > 1 ? 'deux relevés du 31/12 aux soldes différents' : vals.length ? null : !autre ? 'relevé de décembre pas lu'
      : R.some((x) => x.compte === c && x.au === fin) ? 'soldes du relevé de décembre non lus ou faux au centime' : 'solde du 31/12 non imprimé (relevé clos un autre jour)';
    return { compte: c, nom: vals.length === 1 ? juste[0].nom : null, cloture: vals.length === 1 ? vals[0] : null, pb };
  });
  const sortie = lignes.map(({ pb, ...l }) => l);
  if (!comptes.length) return { inventaire: null, raison: 'aucun compte de la location meublée ouvert au 31/12', comptes: [] };
  const manque = lignes.filter((l) => l.pb).map((l) => `${l.compte} : ${l.pb}`);
  if (manque.length) return { inventaire: null, raison: manque.join(' ; '), comptes: sortie };
  return { inventaire: { centimes: sortie.reduce((a, l) => a + /** @type {number} */ (l.cloture), 0), source: `soldes de clôture au 31/12/${an} lus sur : ${sortie.map((l) => l.nom).join(', ')}` }, raison: null, comptes: sortie };
}
const sansAccents = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/**
 * @param {{ an: number, aujourdhui: string, biens: any[], acquisitions?: any[], pointage?: any, config?: any[], moisMax?: number, close?: boolean, regles?: any[], biensCompte?: any[], releves?: any, fichesLues?: any[] | null }} o
 *  biens : biens de calculerChiffres (nom, lignesRecettes, lignesCharges) ; acquisitions : achats à amortir de l'année (base, bien, date) ;
 *  pointage : contenu de « Pointage bancaire.json » (null = non lu) ; config : biens de config/lmnp.json (nomCourt, quotePart, prets) ;
 *  moisMax : arrêter à ce mois (comparaison avec l'année d'avant sur les mêmes mois) ; close : année close (config/lmnp.json ›
 *  anneesCloses : registre fourni en entier, un mois sans loyer y est un vrai mois sans loyer).
 * Sortie : alertes (manques qui rendent incomplet) et doutes (« à vérifier » sans effet sur le chiffre) = [{ texte, detail }] ;
 * manques = leurs textes (compatibilité) ; chaque mois porte loyersSaisis.
 */
export function cashflowLMNP({ an, aujourdhui, biens, acquisitions = [], pointage = null, config = [], moisMax, close = false, regles = [], biensCompte = POINTAGE.biensCompte, releves = null, fichesLues = null }) {
  an = Number(an); const relues = piecesRelues(biens, fichesLues); // D383 : pièces nommées relues par le montant lu
  const reglees = new Set((Array.isArray(regles) ? regles : []).filter((e) => e && e.empreinte && ['regle', 'clos'].includes(e.statut || 'regle')).map((e) => e.empreinte));
  const dejaRegle = (/** @type {string} */ bien, /** @type {string} */ code, /** @type {number} */ m) => reglees.has(empreintePoint(bien, code, `${an}-${p2(m)}`));
  const ym = (/** @type {number[]} */ l) => l.map((m) => `${an}-${p2(m)}`);
  const M = Math.min(dernierMoisClos(an, aujourdhui), moisMax == null ? 12 : Number(moisMax));
  const lignesBanque = pointage && Array.isArray(pointage.lignes) ? pointage.lignes : null;
  const alertes = /** @type {{texte: string, detail?: string, actions?: any[], auto?: string}[]} */ ([]), doutes = /** @type {{texte: string, detail?: string, actions?: any[], auto?: string}[]} */ ([]), sources = [];
  const grp = (l) => UI.moisGroupes(l, an);
  // Relecture du lot D66 (F1, F2) : puce avec des mois : mois regroupés tant qu'il y a 2 groupes au plus ET 10 mots au plus ;
  // sinon « N mois » et la liste dans le détail. fabrique(« de février à mars » | « d’avril » | « de 6 mois », avecDe) → texte.
  const avecMois = (/** @type {number[]} */ l, /** @type {(m: string) => string} */ fabrique) => {
    const g = UI.groupesMois(l, an), long = grp(l);
    const t = fabrique(long);
    if (g.groupes <= 2 && UI.mots(t) <= 10) return { texte: t, liste: long };
    return { texte: fabrique(`${g.mois} mois`), liste: long };
  };
  // D73 : année close, mois dont le relevé du compte est lu (pointage › releves) : plusieurs débits du même prêt = argent sorti, additionnés.
  // Un mois lu SANS débit reste « non lu » : le FEC 2025 du cabinet passe des échéances ces mois-là (Le Havre juin-juillet, Courbevoie
  // juillet-décembre) : payées depuis un autre compte, jamais un 0 supposé.
  const relLus = close && pointage && Array.isArray(pointage.releves) ? moisLusParCompte(pointage.releves) : null;
  const releveLu = (/** @type {string} */ compte, /** @type {number} */ m) => { const x = relLus && relLus.get(String(compte)); return !!(x && x.has(`${an}-${p2(m)}`)); };
  if (!lignesBanque) alertes.push({ texte: `Relevés ${an} à pointer : prêts inconnus`, detail: `fichier « Pointage bancaire.json » ${an} non lu : mensualités de prêt inconnues`, auto: 'le robot du pointage lit les relevés déposés (le 10 du mois)', actions: [{ libelle: 'Déposer les relevés', action: 'deposer' }] });
  // D222 : chaque charge du registre reliée à l'argent qui l'a payée (api/_compta_paiements.js) ; année ouverte et relevés pointés lus
  const retenu = ((config || []).find((c) => c && c._retenu instanceof RegExp) || {})._retenu || null;
  const nommes = ((config || []).find((c) => c && c._nommes instanceof RegExp) || {})._nommes || null; // D251
  const parReleve = ((config || []).find((c) => c && c._parReleve instanceof RegExp) || {})._parReleve || null; // D257
  const ecartGerant = ((config || []).find((c) => c && c._ecartGerant instanceof RegExp) || {})._ecartGerant || null; // D369
  const paye = (/** @type {string} */ code, /** @type {string} */ k, /** @type {string} */ bien) => reglees.has(empreintePoint(bien, `${code} ${k}`, String(an)));
  // Relecture D222 : débits des prêts jamais pris pour une facture ; intérêts (294) et assurance de prêt pas reliés (dans la mensualité)
  const libPrets = (config || []).flatMap((c) => (c && Array.isArray(c.prets) ? c.prets : [])).map((p) => p && p.libelle).filter((r) => r instanceof RegExp);
  const reAssurP = ((config || []).find((c) => c && c._assurancePret instanceof RegExp) || {})._assurancePret || null;
  // D380 : l'assurance d'un prêt n'est retirée du lien charge → débit que si la mensualité lue la contient (assuranceIncluse) ;
  // sinon elle a son propre débit (ex. CAAE Courbevoie 50,82 €/mois sur le relevé CA) : reliée comme une autre charge
  const assurDansMensualite = (/** @type {string} */ nom) => { const cf = (config || []).find((c) => c && (c.nomCourt === nom || c.nom === nom)); return !!(cf && Array.isArray(cf.prets) && cf.prets.some((/** @type {any} */ p) => p && p.assuranceIncluse === true)); };
  const debitsLus = debitsPourPaiements(lignesBanque || [], libPrets)
    .map((l) => { const pour = bienDuDebit(l, (biens || []).map((b) => b.nom)); return pour ? { ...l, pour } : l; }); // D346
  // D250 : débits du compte du gérant à la suite des débits bancaires (mêmes index pour relierPaiements et pieceDe)
  const debitsAvecMandant = [...debitsLus, ...(releves && Array.isArray(releves.debitsMandant) ? releves.debitsMandant : [])];
  // D354 : crédits lus à la suite (mêmes index pour pieceDe), pour les avoirs seulement ; payeurs de loyers exclus
  const debitsTous = [...debitsAvecMandant, ...creditsPourAvoirs(pointage && Array.isArray(pointage.entrees) ? pointage.entrees : [], [nommes, parReleve, retenu].filter((r) => r instanceof RegExp))]; // relecture D354 : gérants (retenu) exclus aussi
  const paiements = !close && lignesBanque ? relierPaiements({ an, retenu, estPaye: (k, b) => paye('paye_autrement', k, b), estNonPaye: (k, b) => paye('pas_paye', k, b),
    debits: debitsTous,
    persos: (biens || []).flatMap((b) => (b.lignesCharges || []).filter((c) => c && c.traitement === 'Perso' && !estBloc(c.objet)).map((c) => ({ ...c, bien: b.nom }))), // D341
    couverture: pointage && Array.isArray(pointage.releves) ? moisLusParCompte(pointage.releves) : null,
    lignes: (biens || []).flatMap((b) => (b.lignesCharges || []).map((c, i) => ({ ...c, id: `${b.nom}|${i}`, bien: b.nom })).filter((c) => c && !(estBloc(c.objet) && !(Number(c.montant) === 0 && Number(c.deductible || 0) === 0)) && c.traitement === 'Charge' && c.ligne !== 294 && !(reAssurP && assurDansMensualite(c.bien) && reAssurP.test(`${c.categorie || ''} ${c.objet || ''}`)) && !SANS_ARGENT.test(`${c.categorie || ''} ${c.objet || ''} ${c.fournisseur || ''}`))) }) : null;
  // D247 : chaque loyer relié au crédit lu qui l'a encaissé (versement d'un gérant = loyers − ses retenues)
  // relecture D247 : crédits = entrées du pointage seules (jamais les lignes de dépenses) ; compte attitré à d'autres biens = refusé
  const nomsBiens = (biens || []).map((b) => b.nom);
  const biensDe = (/** @type {string} */ compte) => { const r = (biensCompte || []).find(([rc]) => rc instanceof RegExp && rc.test(String(compte || ''))); return r && r[1] instanceof RegExp ? nomsBiens.filter((n) => r[1].test(sansAccents(n))) : null; };
  // D250 relecture : dépense payée par l'agence (débit du compte du gérant) reliée à aucune charge du registre : le mois du relevé ne
  // prouve aucun loyer (sinon une sortie d'argent manquerait en trésorerie)
  const mandantLibres = new Set();
  if (paiements && releves && Array.isArray(releves.debitsMandant) && releves.debitsMandant.length) {
    if (!Array.isArray(releves.erreurs)) releves.erreurs = [];
    const pris = new Set([...paiements.values()].flatMap((x) => (x && Array.isArray(x.debits) ? x.debits.map((/** @type {any} */ d) => d.i) : [])));
    const expliquees = depensesAgenceExpliquees(releves.debitsMandant, (biens || []).flatMap((b) => (b.lignesCharges || []).map((c) => ({ ...c, bien: b.nom })))); // D357
    // D379 : dépense refacturée dont le remboursement est lu sur un relevé suivant du même gérant (recette du lot, même bien, même
    // montant au centime, mois égal ou après, une seule possible) = remboursée : plus d'alerte « à suivre »
    const remboursee = (/** @type {any} */ d) => remboursementLu(d, releves.recettesLotMandant, releves.debitsMandant);
    releves.debitsMandant.forEach((d, j) => { if (expliquees.has(j) && !remboursee(d)) alertes.push({ texte: `${d.bien} : ${String(d.montant).replace('.', ',')} € payés par l'agence, refacturés au locataire : remboursement à suivre`, detail: `${d.fichier} : « ${d.libelle} » ; ligne « Exclu » du registre (refacturée), hors trésorerie tant que le remboursement n'est pas lu` }); if (!pris.has(debitsLus.length + j) && !expliquees.has(j)) { mandantLibres.add(d.versement); releves.erreurs.push(`${d.fichier} : « ${d.libelle} » ${String(d.montant).replace('.', ',')} € payé par l'agence, relié à aucune charge du registre : mois non prouvé`); } });
  }
  const relevesSurs = releves && mandantLibres.size ? { ...releves, versements: releves.versements.map((v) => (mandantLibres.has(v.id) ? { ...v, bloque: true } : v)) } : releves;
  // D354 : un crédit pris pour un avoir n'est plus offert aux loyers
  const avoirsPris = new Set(paiements ? [...paiements.values()].flatMap((x) => (x && Array.isArray(x.debits) ? x.debits.map((/** @type {any} */ d) => debitsTous[d.i]).filter((l) => l && l.entree).map((l) => l.k) : [])) : []);
  const creditsLoyers = (pointage && Array.isArray(pointage.entrees) ? pointage.entrees : []).filter((_, k) => !avoirsPris.has(k));
  // D400 (TRE2, sens banque → trésorerie) : mouvements bancaires pris par un calcul (paiement d'une charge, avoir, échéance de prêt,
  // loyer encaissé), en multiensemble de clés cleMouvement : api/_compta_banque_reliee.js liste ceux de la location qui ne sont dans aucun
  // relecture D400 : un mouvement pris par plusieurs lignes n'est compté qu'une fois (MOYEN 3) ; charges du mois compté seulement (MOYEN 2)
  const banqueReliee = new Map(), vusBanque = new Set(), relie = (/** @type {any} */ l) => { if (!l || l.versement || vusBanque.has(l)) return; vusBanque.add(l); const k = cleMouvement(l); banqueReliee.set(k, (banqueReliee.get(k) || 0) + 1); };
  const moisCompte = (/** @type {any} */ date) => { const m = moisDe(date, an); return m === null ? M === 12 : m >= 1 && m <= M; };
  if (paiements) for (const b of biens || []) (b.lignesCharges || []).forEach((c, ic) => { const x = paiements.get(`${b.nom}|${ic}`); if (x && Array.isArray(x.debits) && c && moisCompte(c.date)) for (const d of x.debits) relie(debitsTous[d.i]); });
  const encaisses = !close && lignesBanque ? rapprocherLoyers({ an, retenu, nommes, parReleve, ecartGerant, biensDe, releves: relevesSurs, credits: creditsLoyers, // crédits : « entrees » du pointage (robots/pointage-run.mjs)
    loyers: (biens || []).flatMap((b) => (b.lignesRecettes || []).map((r, i) => ({ ...r, id: `${b.nom}|${i}`, bien: b.nom })).filter((r) => r && r.compte && !estBloc(r.objet))),
    persos: (biens || []).flatMap((b) => (b.lignesRecettes || []).filter((r) => r && r.compte === false).map((r) => ({ ...r, bien: b.nom }))), // D355 : parts « Non » d'une recette mixte
    retenues: (biens || []).flatMap((b) => (b.lignesCharges || []).map((c, i) => ({ ...c, id: `${b.nom}|${i}`, bien: b.nom, pay: paiements && paiements.get(`${b.nom}|${i}`) })).filter((c) => c.pay && c.pay.comment === 'retenu')) }) : null;
  if (encaisses) for (const x of encaisses.values()) for (const k of (x && Array.isArray(x.credits) ? x.credits : [])) relie(creditsLoyers[k.i]); // D400
  // D248 : fichier, dossier ou ligne de relevé de versement illisible (le versement concerné ne prouve rien) : dites, relues seules au prochain calcul
  // D377 : erreur d'un versement d'une autre année (toutes ses dates hors de l'année et de janvier suivant) = sans effet sur l'année ; réservation annulée déjà tranchée au registre (une recette qui nomme sa référence, à 0 €, avec la raison) = réglée, plus redite
  const controles = /** @type {any[]} */ ([]), { directs, fraisRe } = directsGestionnaires({ config, paiements, debitsTous, nomsBiens, releves, moisDe, an, alertes }); // D410, D411 : virements directs au gestionnaire, contrôle des frais
  const refsTranchees = new Set((biens || []).flatMap((b) => (b.lignesRecettes || []).filter((r) => r && r.montant !== '' && r.montant != null && Number(r.montant) === 0 && /annul|rembours/i.test(`${r.objet || ''} ${r.remarque || ''} ${r.justificatif || ''}`)).flatMap((r) => String(`${r.objet || ''} ${r.remarque || ''} ${r.justificatif || ''}`).match(/\b[A-Z]{2}-[A-Z0-9]{5,}\b/g) || [])));
  const deLAnnee = (/** @type {string} */ t) => { const ds = String(t).match(/\b\d{4}-\d\d-\d\d\b/g) || []; return !ds.length || ds.some((d) => d >= `${an}-01-01` && d <= `${Number(an) + 1}-01-31`); };
  const erreursAn = releves && Array.isArray(releves.erreurs) ? releves.erreurs.filter((t) => deLAnnee(t) && !((/** @type {string[]} */ (String(t).match(/\b[A-Z]{2}-[A-Z0-9]{5,}\b/g) || [])).every((r) => refsTranchees.has(r)) && /\b[A-Z]{2}-[A-Z0-9]{5,}\b/.test(String(t)))) : [];
  if (encaisses && erreursAn.length) doutes.push({ texte: `${erreursAn.length} erreur(s) de lecture des relevés de versement`, detail: erreursAn.slice(0, 8).join(' ; '), auto: 'leurs loyers restent hors trésorerie ; relus au prochain dépôt de relevé' });
  const vide = () => ({ loyers: 0, depenses: 0, pret: 0, impots: 0 });
  const moisTot = Array.from({ length: M }, (_, i) => ({ mois: `${an}-${p2(i + 1)}`, ...vide(), complet: true, loyersSaisis: false, manques: /** @type {string[]} */ ([]) }));
  const horsMois = vide(); // lignes datées de l'année seule, comptées quand l'année entière est close : total = somme des mois + horsMois
  const sortie = (biens || []).map((b) => {
    const cfg = (config || []).find((c) => c && (c.nomCourt === b.nom || c.nom === b.nom)) || null;
    const { prets, malDecrits } = pretsDe(cfg);
    const qp = cfg && typeof cfg.quotePart === 'number' ? cfg.quotePart : null;
    const parMois = Array.from({ length: M }, () => ({ ...vide(), complet: true, manques: /** @type {string[]} */ ([]) }));
    const finAn = vide(); // lignes datées de l'année seule : comptées seulement quand l'année entière est close
    const al = /** @type {{texte: string, detail?: string, actions?: any[], auto?: string}[]} */ ([]), dt = /** @type {{texte: string, detail?: string, actions?: any[], auto?: string}[]} */ ([]);
    const aVerifier = /** @type {string[]} */ ([]); // doutes bloquants (raison longue des réglages)
    let achats = 0;
    // D91 (Franck, 09/12 et go du 13/12/2026) : chaque montant s'ouvre sur ses lignes. detail = les lignes EXACTEMENT comptées
    // (mêmes conditions que le chiffre), k = composante, m = mois (null = datée de l'année seule) ; somme des lignes = chiffre (testé).
    const detail = /** @type {{k: string, m: number|null, date: string, libelle: string, montant: number, source: string, famille?: string, ecartGerant?: boolean, piece?: string, paiement?: string}[]} */ ([]);
    const compte = (/** @type {number|null} */ m) => (m === null ? M === 12 : m >= 1 && m <= M);
    const court = (/** @type {any} */ t) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 90);
    const ajoute = (m, cle, v) => { if (m === null) finAn[cle] += v; else if (m >= 1 && m <= M) parMois[m - 1][cle] += v; };
    // DC41 (Franck, 09/12/2026) : dépenses par famille = colonne « Catégorie » du registre telle qu'écrite (vide = « Divers », comme
    // api/_lmnp.js) ; achats à amortir à part ; mêmes mois que les dépenses (somme des familles = dépenses, testé).
    const famMois = Array.from({ length: M }, () => new Map()), famAn = new Map();
    const ajouteFam = (m, nom, v) => { const t = m === null ? famAn : m >= 1 && m <= M ? famMois[m - 1] : null; if (t) t.set(nom, (t.get(nom) || 0) + v); };
    const moisLoyer = new Set(); // relecture du lot D66 (M6) : mois (1-12) où CE bien a au moins une ligne de loyer
    const horsTreso = /** @type {{date: string, libelle: string, montant: number, source: string, sansArgent?: true, sansDebit?: boolean, nonPaye?: boolean, cle?: string, bloc?: boolean, dejaCompte?: boolean}[]} */ ([]); // D218
    const blocs = /** @type {any[]} */ ([]); // D242
    let loyersRelies = 0, relevesRetenues = 0; const loyersARapprocher = /** @type {any[]} */ ([]); const ecartsGerant = /** @type {any[]} */ ([]); // D247, D369
    const loyersDuPayeur = new Set(); // D256 : payeur|mois (1-12) où le registre a au moins un loyer de ce payeur (bloc : tous ses mois)
    const retenuesLues = new Map(), fraisTre = new Map(); // D411 : gestionnaire|AAAA-MM → frais en trésorerie (centimes) ; D255 : payeur|mois (1-12) → retenues lues sur les relevés de versement reliés (centimes)
    for (const [ir, r] of (b.lignesRecettes || []).entries()) {
      if (!r) continue;
      { // D256 (relecture) : mois où le registre a un loyer de ce payeur, AVANT tout filtre (Compté = Non, date illisible ou année seule =
        // tous les mois) ; payeur non nommé = « ? » (aucun mois ne vaut alors 0 pour personne) ; ligne d'une autre année ignorée
        const m0 = moisDe(r.date, an), autreAn = m0 === -1 && /^\d{4}/.test(String(r.date || ''));
        const p = payeurRetenu(retenu, `${r.source || ''} ${r.objet || ''}`) || '?', mb0 = estBloc(r.objet) ? moisDuBloc(r.objet) : [];
        if (!autreAn) for (const k of (typeof m0 === 'number' && m0 > 0 && !estBloc(r.objet) ? [m0] : mb0.length ? mb0 : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])) loyersDuPayeur.add(`${p}|${k}`);
      }
      if (!r.compte) continue;
      const m = moisDe(r.date, an);
      if (m === -1) continue; // autre année ou date illisible : déjà signalé par le registre (erreurs)
      if (estBloc(r.objet)) { if (compte(m)) { const x = { date: String(r.date || an), libelle: court(`${r.source || ''} ${r.objet || ''}`) || 'loyer', montant: -(Number(r.montant) || 0), source: `registre ${an}, onglet Recettes`, bloc: true }; horsTreso.push(x); blocs.push(x); } continue; } // D242
      // D247 (Franck 15/12 12 h 21, rappel coordinateur 17 h 24) : loyer sans crédit lu = hors trésorerie, « à prouver », bouton
      // « encaissé autrement » (espèces, compte non lu) ; reste au résultat comptable (onglet Recettes)
      if (encaisses && Number(r.montant) > 0 && !encaisses.has(`${b.nom}|${ir}`)) {
        const cle = cleLigne({ date: r.date, fournisseur: r.source, objet: r.objet, montant: r.montant });
        if (!paye('encaisse_autrement', cle, b.nom)) {
          if (compte(m)) { const x = { date: String(r.date || an), libelle: court(`${r.source || ''} ${r.objet || ''}`) || 'loyer', montant: -(Number(r.montant) || 0), source: `registre ${an}, onglet Recettes`, sansCredit: true, cle }; horsTreso.push(x); loyersARapprocher.push({ ...x, montant: Number(r.montant) || 0 }); }
          if (m) moisLoyer.add(m);
          if (m && m >= 1 && m <= M) moisTot[m - 1].loyersSaisis = true;
          continue;
        }
      } else if (encaisses && compte(m) && Number(r.montant) > 0) loyersRelies++;
      // D248 : retenues lues sur le relevé de versement (pièce) et déduites d'un versement lu (banque), quand le registre ne les a pas
      // au mois : dépense prouvée de ce mois (le registre en bloc reste hors trésorerie)
      const rr = encaisses && encaisses.get(`${b.nom}|${ir}`);
      if (rr && rr.retenuesReleve > 0) {
        { const p = payeurRetenu(retenu, `${r.source || ''} ${r.objet || ''}`), mm = String(rr.moisReleve || '').slice(0, 4) === String(an) ? Number(String(rr.moisReleve).slice(5, 7)) : 0; if (p && mm && compte(m)) retenuesLues.set(`${p}|${mm}`, (retenuesLues.get(`${p}|${mm}`) || 0) + rr.retenuesReleve); }
        ajoute(m, 'depenses', rr.retenuesReleve); ajouteFam(m, 'Commissions', rr.retenuesReleve); fraisAjoute(fraisTre, gestionnaireDe(fraisRe, `${r.source || ''} ${r.objet || ''}`), String(rr.moisReleve || '').slice(0, 4) === String(an) ? Number(String(rr.moisReleve).slice(5, 7)) : m, rr.retenuesReleve, an, M); // D411 : mois du rapport
        if (compte(m)) { relevesRetenues++; detail.push({ k: 'depenses', m, date: String(r.date || an), libelle: court(`retenues ${r.source || ''} lues sur le relevé de versement`), montant: rr.retenuesReleve, source: rr.mandant ? 'relevé du compte du gérant (pièce et mouvement)' : 'relevé de versement (pièce) + crédit lu (banque)' }); }
      }
      ajoute(m, 'loyers', Number(r.montant) || 0);
      if (compte(m)) detail.push({ k: 'loyers', m, date: String(r.date || an), libelle: court(`${r.source || ''} ${r.objet || ''}`) || 'loyer', montant: Number(r.montant) || 0, source: `registre ${an}, onglet Recettes${rr && Array.isArray(rr.arrondis) && rr.arrondis.length ? ` ; ${rr.arrondis.join(' ; ')}` : ''}` }); // D360 : mention de l'arrondi lu
      // D369 : écart gérant (versement reçu − versement du relevé), compté en trésorerie avec son détail, hors « à prouver »
      if (rr && typeof rr.ecartGerant === 'number' && rr.ecartGerant !== 0) {
        ajoute(m, 'loyers', rr.ecartGerant);
        if (compte(m)) { ecartsGerant.push({ date: String(r.date || an), montant: rr.ecartGerant }); detail.push({ k: 'loyers', m, date: String(r.date || an), libelle: court(`écart gérant ${r.source || ''} : reçu ${(rr.ecartDetail || []).map((/** @type {any} */ e) => e.credits.join(' + ')).join(' ; ')} au lieu de ${(rr.ecartDetail || []).map((/** @type {any} */ e) => (e.releve / 100).toFixed(2).replace('.', ',')).join(' + ')} € au relevé`), montant: rr.ecartGerant, ecartGerant: true, source: `relevé de versement (pièce) ${(rr.ecartDetail || []).map((/** @type {any} */ e) => e.fichier).filter(Boolean).join(' ; ')} + crédits lus (banque) ; écart à expliquer par le gérant (D369)` }); }
      }
      if (m) moisLoyer.add(m);
      if (m && m >= 1 && m <= M) moisTot[m - 1].loyersSaisis = true;
    }
    const sansInterets = Array.isArray(prets) && prets.length > 0; // les mensualités du relevé contiennent les intérêts
    const sansAssurance = sansInterets && prets.some((p) => p.assuranceIncluse === true);
    const reAssur = cfg && cfg._assurancePret instanceof RegExp ? cfg._assurancePret : null;
    const melanges = [];
    const sansDebit = /** @type {any[]} */ ([]); let aLire = 0; const aLireLignes = /** @type {any[]} */ ([]); const nonVerifLignes = /** @type {any[]} */ ([]); // D222, D372, D376
    let prouvees = relevesRetenues, nonVerifiees = 0; const sansPiece = /** @type {any[]} */ ([]); let piecesNommees = 0; const ecartsLus = /** @type {any[]} */ ([]); // D224 : dépenses comptées reliées à leur argent (débit, retenue, bouton) ou pas vérifiées
    for (const [ic, c] of (b.lignesCharges || []).entries()) {
      if (!c || c.traitement !== 'Charge') continue; // À amortir : par les achats ci-dessous ; Perso, Exclu, Manquant, À venir : pas payé par la location
      const m = moisDe(c.date, an);
      if (m === -1) continue;
      const v = Number(c.deductible) || 0;
      const texte = `${c.categorie || ''} ${c.objet || ''}`;
      // D216 (Franck 15/12 : « la trésorerie ne prend pas en compte les dépenses par famille ? ») : une extourne (annulation au 1er
      // janvier d'une charge à payer ou facture non parvenue de l'an passé) est une écriture comptable sans mouvement d'argent :
      // comptée au résultat comptable, jamais dans la trésorerie (la facture réellement payée y est déjà, à sa date).
      // Même règle pour toute écriture purement comptable (charge à payer, facture non parvenue, charge ou produit constaté d'avance,
      // opération diverse, dotation) : la trésorerie ne compte que l'argent passé sur un compte.
      // D218 : ces lignes sont gardées à part (horsTresorerie), montrées « écriture sans argent, non comptée » à l'écran et par chiffres_compta
      if (SANS_ARGENT.test(`${texte} ${c.fournisseur || ''}`)) { if (compte(m)) horsTreso.push({ date: String(c.date || an), libelle: court([c.fournisseur, c.objet].filter(Boolean).join(' · ')) || String(c.categorie || 'écriture'), montant: v, source: `registre ${an}, onglet Charges (${String(c.categorie || '').trim() || 'Divers'})`, sansArgent: true }); continue; }
      if (c.ligne === 294 && sansInterets) {
        // intérêts : déjà dans la mensualité lue sur le relevé. Ligne qui mêle intérêts et assurance alors que l'assurance n'est pas
        // dans la mensualité : rien n'est retiré (pas sûr), l'appartement est « à vérifier » (relecture du 09/12, M9)
        if (!/assurance/i.test(texte) || sansAssurance) continue;
        melanges.push(`${c.date || an} ${String(c.objet || c.categorie || '').trim()}`.trim());
      } else if (sansAssurance && reAssur && reAssur.test(texte)) continue; // assurance déjà dans la mensualité
      // D242 : total en bloc (plusieurs mois sans détail) : jamais compté, à découper ligne par ligne
      if (estBloc(c.objet) && !(Number(c.montant) === 0 && Number(c.deductible || 0) === 0)) { // D351 : bloc déjà découpé (mis à 0 €) : plus un bloc
        // D255 : bloc de retenues d'un gérant ou d'une plateforme dont CHAQUE mois cité a ses retenues lues sur un relevé relié, et dont le
        // total = leur somme au centime : déjà dans la trésorerie (retenues lues, pièce + versement) ; ni compté une 2e fois ni « à découper »
        const pb = payeurRetenu(retenu, `${c.fournisseur || ''} ${c.justificatif || ''}`), mb = moisDuBloc(c.objet);
        if (pb && mb.length >= 2 && mb.every((k) => retenuesLues.has(`${pb}|${k}`) || (!loyersDuPayeur.has(`${pb}|${k}`) && !loyersDuPayeur.has(`?|${k}`))) && mb.some((k) => retenuesLues.has(`${pb}|${k}`)) && mb.reduce((a, k) => a + (retenuesLues.get(`${pb}|${k}`) || 0), 0) === v) { if (compte(m)) horsTreso.push({ date: String(c.date || an), libelle: court([c.fournisseur, c.objet].filter(Boolean).join(' · ')) || String(c.categorie || 'charge'), montant: v, source: `registre ${an}, onglet Charges : = retenues lues sur les relevés de versement des mêmes mois (déjà comptées)${mb.some((k) => !retenuesLues.has(`${pb}|${k}`)) ? ` ; ${mb.filter((k) => !retenuesLues.has(`${pb}|${k}`)).length} mois sans aucun loyer de ce payeur au registre : 0` : ''}`, dejaCompte: true }); continue; }
        if (compte(m)) { const x = { date: String(c.date || an), libelle: court([c.fournisseur, c.objet].filter(Boolean).join(' · ')) || String(c.categorie || 'charge'), montant: v, source: `registre ${an}, onglet Charges (${String(c.categorie || '').trim() || 'Divers'})`, bloc: true }; horsTreso.push(x); blocs.push(x); }
        continue;
      }
      // D222 : la trésorerie ne compte que l'argent parti : sans débit lu, retenue ni bouton, la ligne reste au résultat seulement
      let pay = paiements && paiements.get(`${b.nom}|${ic}`);
      // relecture D247 (GRAVE 4) : retenue d'un gérant prouvée seulement si elle est déduite d'un versement lu et relié ; sinon comme une
      // dépense sans débit (hors trésorerie, boutons « payées autrement » / « pas payées »)
      // D248 (relecture 2) : retenue du registre remplacée par les retenues lues sur le relevé de versement (déjà déduites) : ni
      // comptée ni « à prouver » (sinon le bouton « payées autrement » la compterait une 2e fois)
      if (pay && pay.comment === 'retenu' && encaisses && encaisses.retenuesCouvertes && encaisses.retenuesCouvertes.has(`${b.nom}|${ic}`)) continue;
      if (pay && pay.comment === 'retenu' && encaisses && encaisses.retenuesPrises && !encaisses.retenuesPrises.has(`${b.nom}|${ic}`)) pay = { ...pay, comment: paye('paye_autrement', pay.cle, b.nom) ? 'bouton' : 'aucun' };
      if (pay && (pay.comment === 'aucun' || pay.comment === 'nonpaye')) {
        if (compte(m)) { const x = { date: String(c.date || an), libelle: court([c.fournisseur, c.objet].filter(Boolean).join(' · ')) || String(c.categorie || 'charge'), montant: v, source: `registre ${an}, onglet Charges (${String(c.categorie || '').trim() || 'Divers'})`, sansDebit: true, ...(pay.comment === 'nonpaye' ? { nonPaye: true } : {}), cle: pay.cle };
          horsTreso.push(x); if (pay.comment === 'aucun') sansDebit.push(x); }
        continue;
      }
      // D245 (G7) : payée mais sans pièce = hors trésorerie, « à prouver » (Franck 15/12 12 h 21 : pièce ET mouvement bancaire)
      let piece = pay && pay.comment !== 'a_lire' && lignesBanque ? pieceDe(c, pay, debitsTous) : null; const rl = piece && piece.nommee ? relues.get(c) : null; // D383
      if (rl && rl.relue) piece = { statut: 'jointe', source: `relue : ${rl.nom} (montant lu ${(rl.lu / 100).toFixed(2).replace('.', ',')} €)` }; else if (rl && compte(m)) ecartsLus.push({ date: String(c.date || an), libelle: court([c.fournisseur, c.objet].filter(Boolean).join(' · ')), montant: Number(c.montant) || 0, lu: rl.lu, registre: rl.registre, fichier: rl.nom });
      if (piece && piece.nommee && compte(m)) piecesNommees++;
      if (piece && piece.statut === 'manquante') {
        if (compte(m)) { const x = { date: String(c.date || an), libelle: court([c.fournisseur, c.objet].filter(Boolean).join(' · ')) || String(c.categorie || 'charge'), montant: v, source: `registre ${an}, onglet Charges (${String(c.categorie || '').trim() || 'Divers'})`, sansPiece: true }; horsTreso.push(x); sansPiece.push(x); }
        continue;
      }
      if (pay && pay.comment === 'a_lire' && compte(m)) { aLire++; aLireLignes.push({ date: String(c.date || an), libelle: court([c.fournisseur, c.objet].filter(Boolean).join(' · ')), montant: v }); } // relevé pas encore lu : gardée ; D372 : opérations lues en ligne par le robot du PC
      else if (compte(m)) { if (pay && /^(retenu|debit|somme|bouton)$/.test(pay.comment)) prouvees++; else { nonVerifiees++; nonVerifLignes.push({ date: String(c.date || an), libelle: court([c.fournisseur, c.objet].filter(Boolean).join(' · ')), montant: v, lien: pay ? String(pay.comment || '') : 'aucun lien' }); } } // D376 : chaque « à vérifier » nommé
      ajoute(m, c.ligne === 244 ? 'impots' : 'depenses', v); if (c.ligne !== 244) fraisAjoute(fraisTre, gestionnaireDe(fraisRe, `${c.fournisseur || ''} ${c.justificatif || ''}`), m, v, an, M); // D411
      const fam = String(c.categorie || '').trim() || 'Divers';
      if (c.ligne !== 244) ajouteFam(m, fam, v);
      const banqueDe /* D401 : pièce et paiement lus de la ligne, pour le tableau des preuves */ = pay && Array.isArray(pay.debits) ? pay.debits.map((/** @type {any} */ d) => debitsTous[d.i]).filter(Boolean).map((/** @type {any} */ l) => `${String(l.date || '').slice(0, 10)} ${l.compte || ''} ${Number(l.montant).toFixed(2).replace('.', ',')} € « ${court(l.libelle)} »`).join(' + ') : '';
      const preuveLigne = { piece: court(String((piece && piece.source) || c.justificatif || '')), paiement: banqueDe || (pay ? String(pay.comment || '') : '') };
      if (compte(m)) detail.push({ k: c.ligne === 244 ? 'impots' : 'depenses', m, date: String(c.date || an), libelle: court([c.fournisseur, c.objet].filter(Boolean).join(' · ')) || fam, montant: v, source: `registre ${an}, onglet Charges (${fam})`, ...(c.ligne !== 244 ? { famille: fam } : {}), ...preuveLigne });
    }
    if (loyersARapprocher.length) { const t = loyersARapprocher.reduce((x, y) => x + y.montant, 0); dt.push({ texte: `${b.nom} : ${loyersARapprocher.length} loyer${loyersARapprocher.length > 1 ? 's' : ''} sans versement lu, hors trésorerie`, detail: `${(t / 100).toFixed(2).replace('.', ',')} € au registre (comptés au résultat, pas en trésorerie) sans crédit lu qui les prouve : même montant sur le compte du bien, ou versement nommé du gérant ou de la plateforme = loyers − retenues (versement après le dernier relevé lu : opérations lues en ligne par le robot du PC, D372) : ${loyersARapprocher.slice(0, 6).map((x) => { const ca = causeLoyer(x, (releves && releves.erreurs) || [], refsAnnonces(b)); return `${String(x.date).slice(0, 10)} ${x.libelle} ${(x.montant / 100).toFixed(2).replace('.', ',')} € (${ca ? `relevé lu : ${ca}` : 'aucun relevé lu ne le cite'})`; }).join(' ; ')}${loyersARapprocher.length > 6 ? '…' : ''}`, auto: 'le robot du pointage lit les relevés et les rapports de gérance déposés', actions: [regler('Encaissés autrement : les compter', loyersARapprocher.slice(0, 24).map((x) => empreintePoint(b.nom, `encaisse_autrement ${x.cle}`, String(an))), `${b.nom} : ${loyersARapprocher.length} loyer(s) sans versement lu`, 'encaissés autrement (espèces, compte non lu) : comptés en trésorerie'), { libelle: 'Ouvrir le registre', lien: LIEN_REGISTRE(an) }] }); } // D247
    if (sansPiece.length) { const t = sansPiece.reduce((a, x) => a + x.montant, 0); dt.push({ texte: `${b.nom} : ${sansPiece.length} dépense${sansPiece.length > 1 ? 's' : ''} payée${sansPiece.length > 1 ? 's' : ''} sans pièce, hors trésorerie`, detail: `${(t / 100).toFixed(2).replace('.', ',')} € débités sans facture ni ticket relié : comptés quand la pièce est reliée par le pointage : ${sansPiece.slice(0, 6).map((x) => `${String(x.date).slice(0, 10)} ${x.libelle} ${(x.montant / 100).toFixed(2).replace('.', ',')} €`).join(' ; ')}${sansPiece.length > 6 ? '…' : ''}`, auto: 'le robot du pointage relie chaque nuit les papiers reçus (mails, OneDrive, sites)', actions: [{ libelle: 'Voir les dépenses à justifier', lien: `/compta.html?e=lmnp&o=papiers&an=${an}` }] }); }
    if (aLire) dt.push({ texte: `${b.nom} : ${aLire} dépense${aLire > 1 ? 's' : ''} à vérifier au prochain relevé`, detail: 'pas de débit du même montant sur les relevés lus, mais les relevés des 30 jours qui suivent ne sont pas encore tous lus : gardées dans la trésorerie jusque-là', auto: 'le robot du PC lit en ligne les opérations après le dernier relevé (lecture seule, D372) ; le pointage tranche seul' });
    if (sansDebit.length) { const tot = sansDebit.reduce((a, x) => a + x.montant, 0), lot = sansDebit.slice(0, 24) /* api/_compta_points.js › MAX_EMPREINTES */, emp = lot.map((x) => empreintePoint(b.nom, `paye_autrement ${x.cle}`, String(an))), emp2 = lot.map((x) => empreintePoint(b.nom, `pas_paye ${x.cle}`, String(an)));
      dt.push({ texte: `${b.nom} : ${sansDebit.length} dépense${sansDebit.length > 1 ? 's' : ''} sans débit lu, hors trésorerie`, detail: `${(tot / 100).toFixed(2).replace('.', ',')} € au registre sans débit du même montant sur les relevés lus (ni retenue d’un gérant) : comptées au résultat, pas en trésorerie : ${sansDebit.slice(0, 6).map((x) => `${String(x.date).slice(0, 10)} ${x.libelle} ${(x.montant / 100).toFixed(2).replace('.', ',')} €`).join(' ; ')}${sansDebit.length > 6 ? '…' : ''}`,
        ...(sansDebit.length > 24 ? { auto: 'boutons : les 24 premières lignes ; les suivantes ensuite' } : {}), actions: [regler('Payées autrement : les compter', emp, `${b.nom} : ${sansDebit.length} dépense(s) sans débit lu`, 'payées autrement (espèces, compte non lu) : comptées en trésorerie'), regler('Pas payées : hors trésorerie', emp2, `${b.nom} : ${sansDebit.length} dépense(s) sans débit lu`, 'pas payées : laissées hors trésorerie, au résultat seulement')] }); }
    if (melanges.length) {
      aVerifier.push('ligne intérêts + assurance à séparer dans le registre');
      al.push({ texte: `${b.nom} : séparer intérêts et assurance au registre`, detail: `ligne 294 comptée en entier en dépenses : ${melanges.slice(0, 3).join(' ; ')}${melanges.length > 3 ? '…' : ''}`, actions: [{ libelle: 'Ouvrir le registre', lien: LIEN_REGISTRE(an) }] });
    }
    for (const a of acquisitions || []) {
      if (!a || a.bien !== b.nom) continue;
      const m = moisDe(a.date, an);
      if (m === -1) continue;
      const v = Number(a.montant) || 0;
      ajoute(m, 'depenses', v);
      ajouteFam(m, ACHATS, v);
      if (compte(m)) detail.push({ k: 'depenses', m, date: String(a.date || an), libelle: court(a.objet || a.categorie || 'achat à amortir'), montant: v, source: `registre ${an}, achats à amortir`, famille: ACHATS });
      if (compte(m) && lignesBanque) relie(debitDAchat(a, b.nom, debitsTous, vusBanque)); // relecture D400 (GRAVE 1) : débit de l'achat à amortir
      if (m === null ? M === 12 : m >= 1 && m <= M) achats += v;
    }
    const infoPrets = []; { const f = fraisDuBien({ b, an, M, directs, fraisRe, lignesReleves: releves && Array.isArray(releves.lignes) ? releves.lignes : [], controler: !close && !!lignesBanque, paye, compte, moisDe, ajoute, ajouteFam, detail, al, dt, court, regler, empreintePoint, sansArgent: SANS_ARGENT, fraisTre, estBloc }); prouvees += f.prouvees; controles.push(...f.controles); } // D410, D411
    if (prets === undefined) al.push({ texte: `${b.nom} : tableau du prêt à fournir`, detail: 'aucun prêt écrit dans les réglages (config/lmnp.json › biens[].prets) : fournir le tableau d’amortissement', actions: [{ libelle: 'Déposer le tableau du prêt', action: 'deposer' }] });
    if (malDecrits) { aVerifier.push('prêt mal décrit dans les réglages'); al.push({ texte: `${b.nom} : prêt mal décrit dans les réglages`, detail: `${malDecrits} prêt(s) : numéro, motif du libellé, compte, source, dates ou portée du doute à corriger dans config/lmnp.json`, actions: [{ libelle: 'Ouvrir les réglages', lien: '/reglages-compta' }] }); }
    for (const p of prets || []) {
      const nom = `${p.banque} n° ${p.numero}`;
      // B3 : un doute ne vaut que pour ses années (aVerifierAnnees), et ne rend incomplet que s'il touche le montant
      const empPret = empreintePoint(b.nom, `pret_a_verifier ${p.numero}`, an);
      // relecture D216 (MINEUR 3) : « C'est le bon prêt » ne lève qu'un doute sans effet sur le montant (aVerifierBloquant false)
      if (p.aVerifier && (!p.aVerifierAnnees || p.aVerifierAnnees.includes(an)) && !(p.aVerifierBloquant === false && reglees.has(empPret))) {
        const d = { texte: `${b.nom} : ${p.aVerifierCourt ? String(p.aVerifierCourt) : `prêt ${p.banque} à vérifier`}`, detail: `prêt ${nom} : ${p.aVerifier}`,
          actions: p.aVerifierBloquant === false ? [regler('C’est le bon prêt', [empPret], `${b.nom} : prêt ${p.banque} n° ${p.numero} ${an}`, 'prêt confirmé à l’écran : les débits lus sont bien ceux de ce prêt')] : [{ libelle: 'Déposer le tableau du prêt', action: 'deposer' }, { libelle: 'Ouvrir les réglages', lien: '/reglages-compta' }] };
        if (p.aVerifierBloquant === false) dt.push(d); else { aVerifier.push(String(p.aVerifier)); al.push(d); }
      }
      const debut = p.debut ? String(p.debut) : null, fin = p.fin ? String(p.fin) : null;
      // D78 : mois suspendus lus dans les papiers de la banque (pointage.papiersPret, api/_pret_papier.js), même numéro de prêt
      const lusPapiers = suspendusDe(pointage && pointage.papiersPret, p.numero);
      const suspendus = new Set([...(p.suspensions || []).flatMap((x) => x.mois.map(String)), ...lusPapiers.map((x) => x.mois)]);
      const suspAn = lusPapiers.filter((x) => x.mois.startsWith(`${an}-`));
      // D77 : mois suspendu par la banque = échéance de 0 € (papier lu), rien n'est attendu ; un débit lu ce mois-là reste compté
      const attendu = (m) => { const k = `${an}-${p2(m)}`; return (!debut || k >= debut) && (!fin || k <= fin) && !suspendus.has(k); };
      const lus = (lignesBanque || []).filter((l) => l && l.sens !== 'credit' && l.compte === p.compte && p.libelle.test(String(l.libelle || '')));
      // Relecture D73 (M7) : un débit rejeté puis représenté laisse un crédit (rejet, impayé) : plusieurs débits ce mois-là ne
      // s'additionnent alors jamais sans contrôle (« à vérifier », comme en année ouverte)
      const rejets = (lignesBanque || []).filter((l) => l && l.sens === 'credit' && l.compte === p.compte && (p.libelle.test(String(l.libelle || '')) || /rejet|impay/i.test(String(l.libelle || ''))));
      let total = 0, attendus = 0, absents = 0;
      const sansDebit = [], negatifs = [], doubles = [], doublesClos = [];
      // D378 : montants d'échéance lus les mois à un seul débit ; plusieurs débits dont la somme est l'une d'elles = une échéance en 2 lignes (ex. « Echéance » + « Capital »), pas un double paiement
      const seuls = Array.from({ length: M }, (_, i) => ({ m: i + 1, du: lus.filter((l) => moisDuDebit(l, an) === i + 1) })).filter((x) => x.du.length === 1 && attendu(x.m) && !rejets.some((l) => moisDuDebit(l, an) === x.m)).map((x) => enCentimes(x.du[0].montant)).filter((c) => c != null && c > 0);
      const freq = new Map(); for (const c of seuls) freq.set(c, (freq.get(c) || 0) + 1);
      const top = [...freq.entries()].sort((a, b2) => b2[1] - a[1]);
      // relecture D378 : seulement l'échéance habituelle (montant le plus fréquent, lu au moins 2 mois, sans ex æquo), jamais un rattrapage ponctuel
      const echeancesSeules = new Set(top.length && top[0][1] >= 2 && (top.length === 1 || top[1][1] < top[0][1]) ? [top[0][0]] : []);
      for (let m = 1; m <= M; m++) {
        const du = lus.filter((l) => moisDuDebit(l, an) === m);
        if (!attendu(m)) { if (!du.length) continue; }
        else attendus++;
        const pm = parMois[m - 1];
        if (!du.length && dejaRegle(b.nom, `pret_sans_echeance ${p.numero}`, m)) { attendus--; continue; } // D216 : « pas d'échéance ce mois-là » répondu à l'écran (plus attendu, jamais « lu »)
        if (!du.length) { absents++; if (lignesBanque) { pm.complet = false; sansDebit.push(m); pm.manques.push(`${b.nom} : échéance ${p.banque} non lue`); } continue; }
        du.forEach(relie); // D400 : échéances lues = argent compté (prêt)
        let s = 0, negatif = false;
        for (const l of du) { const c = enCentimes(l.montant); if (c == null) continue; if (c < 0) negatif = true; else s += c; }
        // relecture D216 (MOYEN 1) : sans aucun débit positif, l'échéance n'est pas lue : le bouton « remboursement » ne la rend pas complète
        if (negatif && (!dejaRegle(b.nom, `pret_rembourse ${p.numero}`, m) || s === 0)) { pm.complet = false; negatifs.push(m); pm.manques.push(`${b.nom} : remboursement ${p.banque} à vérifier`); }
        if (du.length > 1 && close && !negatif && releveLu(p.compte, m) && !rejets.some((l) => moisDuDebit(l, an) === m)) doublesClos.push(m);
        else if (du.length > 1 && !(!negatif && echeancesSeules.has(s) && !rejets.some((l) => moisDuDebit(l, an) === m)) && !dejaRegle(b.nom, `pret_plusieurs ${p.numero}`, m)) { pm.complet = false; doubles.push(m); pm.manques.push(`${b.nom} : plusieurs débits ${p.banque} à vérifier`); }
        const part = p.quotePart === 'bien' && qp != null ? Math.round(s * qp / 100) : s;
        pm.pret += part; total += part;
        detail.push({ k: 'pret', m, date: `${an}-${p2(m)}`, libelle: court(`${part !== s ? `${p.partLibelle || 'part retenue'} ${String(qp).replace('.', ',')} % de ${(s / 100).toFixed(2).replace('.', ',')} € · ` : ''}${du.filter((l) => { const c = enCentimes(l.montant); return c != null && c >= 0; }).map((l) => `${l.libelle || 'échéance'} ${String(l.date || '').slice(0, 10)}`).join(' + ')}`), montant: part, source: `relevé ${p.compte}, prêt ${p.banque} n° ${p.numero}` });
      }
      if (sansDebit.length) { const x = avecMois(sansDebit, (t) => `${b.nom} : échéances ${p.banque} ${UI.de(t)} non lues`); al.push({ texte: x.texte, detail: `prêt ${nom} : aucun débit lu sur les relevés pointés (${x.liste} : ${sansDebit.map((m) => `${an}-${p2(m)}`).join(', ')}) ; source du numéro : ${p.source}`, actions: [{ libelle: 'Déposer le relevé', action: 'deposer' }, regler('Pas d’échéance ces mois-là', ym(sansDebit).map((k) => empreintePoint(b.nom, `pret_sans_echeance ${p.numero}`, k)), `${b.nom} : prêt ${p.banque} n° ${p.numero}, ${x.liste}`, 'aucune échéance prélevée ces mois-là (dit à l’écran)')] }); }
      if (negatifs.length) { const x = avecMois(negatifs, (t) => `${b.nom} : remboursement ${p.banque} en ${t} à vérifier`); al.push({ texte: x.texte, detail: `prêt ${nom} : montant négatif lu sur le relevé (${x.liste}), non compté`, actions: [regler('C’est un remboursement de la banque', ym(negatifs).map((k) => empreintePoint(b.nom, `pret_rembourse ${p.numero}`, k)), `${b.nom} : prêt ${p.banque} n° ${p.numero}, ${x.liste}`, 'remboursement de la banque, non compté en mensualité (dit à l’écran)')] }); }
      if (doubles.length) { const x = avecMois(doubles, (t) => `${b.nom} : plusieurs débits ${p.banque} en ${t} à vérifier`); al.push({ texte: x.texte, detail: `prêt ${nom} : plus d’un débit lu pour le même mois (${x.liste} ; échéance d’un autre mois ?)`, actions: [regler('C’est normal : tout compter', ym(doubles).map((k) => empreintePoint(b.nom, `pret_plusieurs ${p.numero}`, k)), `${b.nom} : prêt ${p.banque} n° ${p.numero}, ${x.liste}`, 'plusieurs débits du prêt le même mois : tous comptés, argent réellement sorti (dit à l’écran)')] }); }
      if (doublesClos.length) { const x = avecMois(doublesClos, (t) => `${b.nom} : plusieurs débits ${p.banque} en ${t}`); dt.push({ texte: x.texte, detail: `prêt ${nom} : plus d’un débit lu pour le même mois (${x.liste}) : tous additionnés (argent réellement sorti, année close)`, auto: 'année close : débits du relevé lu additionnés (argent réellement sorti)' }); }
      infoPrets.push({ banque: p.banque, numero: p.numero, source: p.source, ...(p.quotePart === 'bien' && qp != null ? { quotePart: qp, ...(p.partLibelle ? { partLibelle: String(p.partLibelle) } : {}) } : {}),
        ...(p.aVerifier ? { aVerifier: String(p.aVerifier) } : {}), montant: total, moisLus: attendus - absents, moisAttendus: attendus,
        ...(suspAn.length ? { suspendus: suspAn.map((x) => x.mois), suspendusSource: [...new Set(suspAn.map((x) => x.source))] } : {}),
        // D84 : intérêts de l'année lus dans le tableau de la banque à jour (report compris), part du bien appliquée
        ...(() => { const it = interetsAnnee(pointage && pointage.papiersPret, p.numero, an, { debut, fin, jusqua: `${an}-${p2(M)}` }); if (!it.lus) return {};
          const part = p.quotePart === 'bien' && qp != null ? Math.round(it.centimes * qp / 100) : it.centimes;
          return { interetsTableau: { centimes: part, complet: it.complet, ...(it.manquants.length ? { manquants: it.manquants } : {}), sources: it.sources } }; })() });
      if (suspAn.length) sources.push(`${b.nom} : prêt ${nom}, échéances suspendues par la banque (${[...new Set(suspAn.map((x) => x.source))].join(', ')})`);
      sources.push(`${b.nom} : prêt ${nom} (${p.source})`);
    }
    if (prets !== undefined && !lignesBanque) parMois.forEach((x) => { x.complet = false; });
    // Relecture du lot D66 (M6) : année ouverte, bien qui a au moins un loyer daté d'un mois dans l'année : un mois fini sans SON
    // loyer est incomplet pour lui (« à vérifier » : vacance possible, rien n'est supposé). Bien sans aucun loyer daté dans l'année :
    // règle non appliquée (peut être vide ou non loué, ni le registre ni les réglages ne le disent). Les mois sans AUCUN loyer
    // (tous biens) sont dits une seule fois plus bas (« Loyers de … à saisir »), pas ici.
    const sansLoyer = [];
    if (!close && moisLoyer.size) for (let m = 1; m <= M; m++) if (!moisLoyer.has(m)) sansLoyer.push(m);
    const moisSansLoyer = sansLoyer.map((m) => `${an}-${p2(m)}`);
    const somme = vide();
    parMois.forEach((x) => { for (const k of Object.keys(somme)) somme[k] += x[k]; });
    if (M === 12) for (const k of Object.keys(somme)) { somme[k] += finAn[k]; horsMois[k] += finAn[k]; }
    const finAnNote = (finAn.loyers || finAn.depenses || finAn.impots) ? (M === 12 ? 'lignes datées de l’année seule comptées' : 'lignes datées de l’année seule : comptées quand l’année sera close') : null;
    const familles = triFamilles([...famMois, ...(M === 12 ? [famAn] : [])]);
    let complet = prets !== undefined && !aVerifier.length && parMois.every((x) => x.complet) && !!lignesBanque; // loyers manquants : ajoutés après (M6)
    parMois.forEach((x, i) => {
      const t = moisTot[i];
      for (const k of ['loyers', 'depenses', 'pret', 'impots']) t[k] += x[k];
      if (!x.complet || prets === undefined || aVerifier.length || !lignesBanque) {
        t.complet = false;
        t.manques.push(...(prets === undefined ? [`${b.nom} : tableau du prêt à fournir`] : [...x.manques, ...al.filter((a) => !/échéances|remboursement|plusieurs débits/.test(a.texte)).map((a) => a.texte)]));
      }
    });
    // D242 (G6) : totaux en bloc hors trésorerie, dits avec le lien du registre (une ligne = une pièce)
    if (blocs.length) { const t = blocs.reduce((a, x) => a + Math.abs(x.montant), 0); dt.push({ texte: `${b.nom} : ${blocs.length} ${blocs.length > 1 ? 'totaux' : 'total'} en bloc à découper`, detail: `${(t / 100).toFixed(2).replace('.', ',')} € saisis en une ligne pour plusieurs mois, hors trésorerie jusqu’au découpage (une ligne par facture ou par relevé) : ${blocs.slice(0, 6).map((x) => `${x.libelle} ${(Math.abs(x.montant) / 100).toFixed(2).replace('.', ',')} €`).join(' ; ')}${blocs.length > 6 ? '…' : ''}`, actions: [{ libelle: 'Ouvrir le registre pour découper', lien: LIEN_REGISTRE(an) }] }); }
    // D229 : la banque est le seul juge : un relevé dont ouverture + mouvements ≠ clôture rend l'appartement « non arrêté »
    const soldes = lignesBanque ? soldesDuBien(pointage && pointage.releves, b.nom, (biens || []).map((x) => x.nom), an, biensCompte) : null;
    if (soldes && soldes.ecarts.length) {
      complet = false;
      al.push({ texte: `${b.nom} : non arrêté, soldes de la banque faux sur ${soldes.ecarts.length} relevé${soldes.ecarts.length > 1 ? 's' : ''} ou suite${soldes.ecarts.length > 1 ? 's' : ''} de relevés`, detail: soldes.ecarts.map((/** @type {any} */ x) => x.trou ? `${x.compte} : ${x.nom}, la clôture de l’un ≠ l’ouverture du suivant (opérations entre les deux pas lues, relevé manquant), écart ${(x.ecart / 100).toFixed(2).replace('.', ',')} €` : `${x.nom} (${x.compte}) : solde d’ouverture + mouvements lus ≠ solde de clôture, écart ${(x.ecart / 100).toFixed(2).replace('.', ',')} €`).join(' ; '), auto: 'une opération est mal lue ou manque : le robot du pointage relit le relevé à son prochain passage', actions: [{ libelle: 'Déposer le relevé à nouveau', action: 'deposer' }] });
    } else if (soldes && soldes.nonLus.length && !close && (complet = false, true)) dt.push({ /* D427 (A10) : solde non lu = bien incomplet */  texte: `${b.nom} : soldes non lus sur ${soldes.nonLus.length} relevé${soldes.nonLus.length > 1 ? 's' : ''}`, detail: `ligne « ancien solde / nouveau solde » introuvable : ${soldes.nonLus.slice(0, 6).join(' ; ')}${soldes.nonLus.length > 6 ? '…' : ''} ; contrôle au centime impossible pour ces relevés`, auto: 'lu au prochain passage du robot du pointage' });
    // D372 : versement ou paiement attendu après le dernier relevé lu des comptes du bien : lecture en ligne demandée au robot du PC
    const enLigne = lignesBanque && !close ? aLireEnLigne({ attendus: [...loyersARapprocher, ...sansDebit, ...aLireLignes], releves: pointage && pointage.releves, bien: b.nom, tousBiens: (biens || []).map((x) => x.nom), biensCompte, auj: String(aujourdhui || '').slice(0, 10), registre: REGISTRE.comptes }) : [];
    if (enLigne.length) dt.push({ texte: `${b.nom} : ${enLigne.reduce((a, x) => a + x.pour.length, 0)} opération(s) attendue(s) après le dernier relevé lu`, detail: enLigne.map((x) => `${x.compte} lu jusqu'au ${x.luJusquAu.split('-').reverse().join('/')} : opérations du ${x.depuis.split('-').reverse().join('/')} à aujourd'hui demandées au robot du PC, en lecture seule (${x.pour.slice(0, 4).join(' ; ')}${x.pour.length > 4 ? '…' : ''})${x.commande ? ` : ${x.commande}` : ` : ${x.manque}`}`).join(' ; '), auto: 'le robot du PC lit les opérations en ligne de la banque (lecture seule) ; la ligne est comptée dès que l’opération est lue' });
    alertes.push(...al); doutes.push(...dt);
    // D224 (Franck 15/12 : « tout chiffre écrit doit avoir une preuve ») : sur quoi le chiffre est arrêté ; loyers pas encore rapprochés
    const preuve = { depensesProuvees: prouvees, depensesAVerifier: aLire + nonVerifiees, aVerifierLignes: [...aLireLignes.map((x) => ({ ...x, lien: 'relevé pas encore lu' })), ...nonVerifLignes], aProuver: sansDebit.reduce((a, x) => a + x.montant, 0), lignesAProuver: sansDebit.length, sansPiece: sansPiece.length, piecesNommees, ...(ecartsLus.length ? { piecesEcartLu: ecartsLus } : {}), aProuverPiece: sansPiece.reduce((a, x) => a + x.montant, 0), blocs: blocs.length, enBloc: blocs.reduce((a, x) => a + Math.abs(x.montant), 0), loyersRapproches: !!encaisses && !loyersARapprocher.length, ...(encaisses ? { loyersRelies, loyersARapprocher: loyersARapprocher.length, montantARapprocher: loyersARapprocher.reduce((a, x) => a + x.montant, 0) } : {}), ...(soldes ? { soldes: { justes: soldes.controles, ecarts: soldes.ecarts.length, nonLus: soldes.nonLus.length } } : {}), ...(ecartsGerant.length ? { ecartsGerant: ecartsGerant.length, montantEcartsGerant: ecartsGerant.reduce((a, x) => a + x.montant, 0) } : {}) };
    return { nom: b.nom, ...somme, familles, detail, horsTresorerie: horsTreso, preuve, lectureEnLigne: enLigne, reste: somme.loyers - somme.depenses - somme.pret - somme.impots, complet, prets: infoPrets, achats, _sansLoyer: sansLoyer, moisSansLoyer,
      ...(prets === undefined ? { pretAVerifier: true } : {}), ...(aVerifier.length ? { aVerifier } : {}), alertes: al, doutes: dt, manques: al.map((a) => a.texte), ...(finAnNote ? { note: finAnNote } : {}) };
  });
  // C1 : année ouverte, mois fini sans AUCUNE ligne de loyer au registre (tous biens) = « loyers pas encore saisis », jamais un 0 sûr.
  // Année close : registre fourni en entier (anneesCloses), un mois sans loyer y est un vrai mois sans loyer.
  if (!close && sortie.length) {
    // D216 : mois « aucun appartement loué » répondu à l'écran = loyers vus (0 sûr, dit par la personne) ; jamais repris par bien (M6)
    const sansLocTous = new Set(moisTot.map((t, i) => (!t.loyersSaisis && dejaRegle(TOUS, 'sans_loyer', i + 1) ? i + 1 : 0)).filter(Boolean));
    for (const m of sansLocTous) moisTot[m - 1].loyersSaisis = true;
    const vides = moisTot.filter((t) => !t.loyersSaisis).map((t) => t.mois);
    for (const t of moisTot) if (!t.loyersSaisis) { t.complet = false; t.manques.push('loyers pas encore saisis'); }
    if (vides.length) { const nums = vides.map((v) => Number(v.slice(5, 7))), x = avecMois(nums, (t) => `Loyers ${UI.de(t)} à saisir au registre`); alertes.push({ texte: x.texte, detail: `aucune ligne de loyer dans l’onglet Recettes du registre ${an} pour ${x.liste} (${vides.join(', ')})`,
      actions: [{ libelle: 'Ouvrir le registre pour saisir les loyers', lien: LIEN_REGISTRE(an) }, regler('Aucun appartement loué ces mois-là', vides.map((k) => empreintePoint(TOUS, 'sans_loyer', k)), `loyers ${x.liste} ${an}`, 'aucun appartement loué ces mois-là (dit à l’écran)')] }); }
    // M6 : mois où un autre bien a un loyer mais pas celui-ci (mois sans aucun loyer : déjà dit au-dessus)
    for (const x of sortie) {
      const L = x._sansLoyer.filter((m) => moisTot[m - 1].loyersSaisis && !sansLocTous.has(m) && !dejaRegle(x.nom, 'sans_loyer', m));
      x.moisSansLoyer = L.map((m) => `${an}-${p2(m)}`);
      if (!L.length) continue;
      for (const m of L) { const t = moisTot[m - 1]; t.complet = false; t.manques.push(`loyers de ${x.nom} pas encore saisis`); }
      const a = avecMois(L, (t) => `${x.nom} : loyers ${UI.de(t)} à vérifier au registre`);
      const al = { texte: a.texte, detail: `aucune ligne de loyer de ${x.nom} dans l’onglet Recettes du registre ${an} pour ${a.liste} (${x.moisSansLoyer.join(', ')}) alors qu’il a des loyers d’autres mois : à saisir, ou mois sans location à confirmer`,
        actions: [{ libelle: 'Ouvrir le registre pour saisir les loyers', lien: LIEN_REGISTRE(an) }, regler('Pas loué ces mois-là', x.moisSansLoyer.map((k) => empreintePoint(x.nom, 'sans_loyer', k)), `${x.nom} : loyers ${a.liste} ${an}`, 'appartement pas loué ces mois-là (dit à l’écran)')] };
      x.complet = false; x.alertes = [...x.alertes, al]; x.manques = x.alertes.map((y) => y.texte); alertes.push(al);
    }
  } else for (const t of moisTot) t.loyersSaisis = t.loyersSaisis || !!close;
  for (const x of sortie) delete /** @type {any} */ (x)._sansLoyer;
  const total = vide();
  sortie.forEach((x) => { for (const k of Object.keys(total)) total[k] += x[k]; });
  const achats = sortie.reduce((s, x) => s + x.achats, 0);
  const mois = moisTot.map((t) => ({ ...t, reste: t.loyers - t.depenses - t.pret - t.impots }));
  const avecHorsMois = horsMois.loyers || horsMois.depenses || horsMois.pret || horsMois.impots;
  return {
    an, dernierMoisClos: M,
    total: { ...total, reste: total.loyers - total.depenses - total.pret - total.impots, achats, preuve: ['depensesProuvees', 'depensesAVerifier', 'aProuver', 'lignesAProuver', 'sansPiece', 'piecesNommees', 'aProuverPiece', 'blocs', 'enBloc', ...(encaisses ? ['loyersRelies', 'loyersARapprocher', 'montantARapprocher'] : [])].reduce((o, k) => ({ ...o, [k]: sortie.reduce((a, x) => a + ((x.preuve && x.preuve[k]) || 0), 0) }), { loyersRapproches: !!encaisses && sortie.every((x) => x.preuve && x.preuve.loyersRapproches), ...(sortie.some((x) => x.preuve && x.preuve.soldes) ? { soldes: ['justes', 'ecarts', 'nonLus'].reduce((o, k) => ({ ...o, [k]: sortie.reduce((a, x) => a + ((x.preuve && x.preuve.soldes && x.preuve.soldes[k]) || 0), 0) }), {}) } : {}) }), familles: triFamilles(sortie.map((x) => new Map(x.familles.map((f) => [f.nom, f.montant])))), complet: M > 0 && sortie.length > 0 && sortie.every((x) => x.complet) && mois.every((t) => t.complet) },
    banqueReliee: [...banqueReliee.entries()], // D400
    biens: sortie, mois, ...(avecHorsMois ? { horsMois: { ...horsMois, reste: horsMois.loyers - horsMois.depenses - horsMois.pret - horsMois.impots } } : {}),
    alertes, doutes, manques: alertes.map((a) => a.texte), sources, ...(controles.length ? { controleFrais: controles } : {})
  };
}

/** Réglages des prêts pour cashflowLMNP : biens de config/lmnp.json, avec le motif « assurance du prêt » de config/lmnp.json › cashflow. */
export function configPrets(lmnp) {
  const cf = (lmnp && lmnp.cashflow) || {}, re = cf.assurancePret instanceof RegExp ? cf.assurancePret : null, ret = cf.retenuSurVersement instanceof RegExp ? cf.retenuSurVersement : null, nom = cf.payeursNommes instanceof RegExp ? cf.payeursNommes : null, rel = cf.payeursParReleve instanceof RegExp ? cf.payeursParReleve : null, eg = cf.ecartGerant instanceof RegExp ? cf.ecartGerant : null, fg = cf.fraisGestionnaire instanceof RegExp ? cf.fraisGestionnaire : null; // D222, D251, D257, D369, D410
  return ((lmnp && lmnp.biens) || []).filter((b) => b && b.type === 'bien').map((b) => ({ ...b, _assurancePret: re, _retenu: ret, _nommes: nom, _parReleve: rel, _ecartGerant: eg, _fraisGestionnaire: fg }));
}
