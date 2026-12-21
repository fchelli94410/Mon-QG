// Lot 26 (étape 5 de la feuille de route, pièces payées par un gérant ; demande du coordinateur du 21/12/2026). Fonction pure,
// sans IA, sans réseau. Une pièce LMNP sans paiement relié en banque est « payée par le gérant » quand le compte rendu du
// gérant (faits « gerant », api/_compta_faits_gerants.js › lignesGerant, source COMPLÈTE seulement) porte la dépense :
//  - lignes prises : contrôlées par le solde imprimé (controlee), section « depense », colonne débit, du bien de la pièce (bien
//    lu sur la pièce, sinon bien du dossier où elle est rangée : jamais deviné), datées (date, sinon 1er jour du mois du compte
//    rendu) de fenetre[0] à fenetre[1] jours autour de la date de la pièce ;
//  - pièce de dépense (facture, ticket, appel de fonds, avis d'impôt) au montant vérifié sur son texte, ou retrouvé avec sa date
//    dans le texte OCR (règle suffixée « +ocr », comme joindre) ;
//  - vendeur : au moins un mot distinctif du vendeur imprimé (4 lettres au moins, ni mot ni nom de métier, ni nom de bien) dans le
//    libellé de la ligne, en mot entier ;
//  - une ligne au montant exact, seule dans les deux sens (aucune autre pièce ne la prend pour candidate) ; sinon toutes les
//    lignes candidates du vendeur pour cette pièce, si leur somme = montant (acompte + solde), aucune candidate d'une autre pièce ;
//  - jamais le montant seul, jamais une ligne pour deux pièces.
// Le lien garde la clé de chaque fait (compte rendu, position) : la preuve se relit sans rouvrir le PDF.
import { motsDuVendeur, net, TYPES_DEPENSE } from './joindre.js';
import { MOTS_METIER } from './ecarts.js';

export const VERSION_GERANTS = 'gerants-1';
// relecture du lot 26 : noms de métier, jamais seuls la preuve d'un vendeur (en plus des mots de métier du lot 23)
export const METIERS = new Set(['peinture', 'peintre', 'plomberie', 'plombier', 'electricite', 'electricien', 'menage', 'nettoyage', 'chauffage', 'chauffagiste',
  'serrurerie', 'serrurier', 'entretien', 'depannage', 'cuisine', 'cuisines', 'menuiserie', 'menuisier', 'carrelage', 'carreleur', 'maconnerie', 'macon',
  'vitrerie', 'vitrier', 'jardinage', 'jardin', 'demenagement', 'literie', 'ameublement', 'meuble', 'meubles', 'electromenager', 'service', 'services',
  'multiservices', 'facture', 'achat', 'fourniture', 'fournitures', 'materiel', 'equipement', 'renovations', 'sarl', 'france', 'store', 'magasin', 'boutique']);
/** mot distinctif d'un vendeur : 4 lettres au moins, ni mot de métier, ni nom de bien @param {string} m @param {Set<string>} biens */
export const motDistinctif = (m, biens) => m.length >= 4 && !MOTS_METIER.has(m) && !METIERS.has(m) && !biens.has(m);
const cle = (/** @type {any} */ x) => net(x).replace(/ /g, '');
const jours = (/** @type {string} */ a, /** @type {string} */ b) => (Date.parse(a) - Date.parse(b)) / 864e5;
const dateDe = (/** @type {any} */ l) => (/^\d{4}-\d\d-\d\d$/.test(String(l.date || '')) ? l.date : /^\d{4}-\d\d$/.test(String(l.periode || '')) ? `${l.periode}-01` : null);

/**
 * @param {{ pieces: any[], liens: any[], gerants: { source: string, complet: boolean, lignes: any[] }[], biens?: any[], fenetre?: [number, number] }} e
 * @returns {any[]} les liens reçus, ceux des pièces payées par un gérant complétés de { gerant: { source, faits }, regle, raison: null }
 */
export function relierGerants({ pieces, liens, gerants, biens = [], fenetre = [-31, 120] }) {
  const nomsBiens = new Set((biens || []).flatMap((b) => [b.id, b.nom, b.nomCourt]).filter(Boolean).flatMap((n) => net(n).split(' ')));
  const lignes = (gerants || []).filter((g) => g && g.complet === true).flatMap((g) => (g.lignes || [])
    .filter((l) => l && l.controlee === true && l.classe === 'depense' && l.sens === 'debit' && Number.isInteger(l.montant) && l.fait && dateDe(l))
    .map((l) => ({ ...l, source: g.source, d: dateDe(l), b: cle(l.bien), lib: ` ${net(l.libelle)} ` })));
  const lienDe = new Map((liens || []).map((x) => [x.piece, x]));
  const libres = (pieces || []).filter((p) => p && p.domaine === 'lmnp' && TYPES_DEPENSE.includes(String(p.type)) && (p.montant_verifie === true || p.montant_ocr === true) && Number.isInteger(p.montant) && p.montant > 0 && /^\d{4}-\d\d-\d\d$/.test(String(p.date || ''))
    && (p.bien || p.bien_du_dossier) && lienDe.has(p.cle) && !lienDe.get(p.cle).ligne);
  const cands = new Map(libres.map((p) => {
    const ms = motsDuVendeur(String(p.vendeur || '').split('(')[0]).filter((m) => motDistinctif(m, nomsBiens));
    const b = cle(p.bien || p.bien_du_dossier);
    const c = ms.length ? lignes.filter((l) => l.b === b && jours(l.d, p.date) >= fenetre[0] && jours(l.d, p.date) <= fenetre[1] && ms.some((m) => l.lib.includes(` ${m} `))) : [];
    return [p.cle, c];
  }));
  const pris = new Map(); // fait → nombre de pièces candidates
  for (const c of cands.values()) for (const l of c) pris.set(l.fait, (pris.get(l.fait) || 0) + 1);
  const res = new Map();
  for (const p of libres) {
    const c = /** @type {any[]} */ (cands.get(p.cle));
    if (!c.length) continue;
    const exact = c.filter((l) => l.montant === p.montant);
    let choisies = null, regle = null;
    if (exact.length === 1 && pris.get(exact[0].fait) === 1) { choisies = exact; regle = 'gerant-1:ligne'; }
    else if (!exact.length && c.length <= 4 && c.every((l) => pris.get(l.fait) === 1) && c.reduce((s, l) => s + l.montant, 0) === p.montant && new Set(c.map((l) => l.source)).size === 1) { choisies = c; regle = 'gerant-1:acomptes'; }
    if (choisies) res.set(p.cle, { gerant: { source: choisies[0].source, faits: choisies.map((l) => l.fait) }, regle: p.montant_verifie === true ? regle : `${regle}+ocr`, raison: null });
  }
  return (liens || []).map((x) => (res.has(x.piece) ? { ...x, ...res.get(x.piece) } : x));
}
