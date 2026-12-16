// Contrôles lus sur chaque facture d'une société (06/12/2026, COL21, DC14 de docs/AUDIT-PROMPT-COLLECTE-2026-12-06.md).
// Trois questions, sur le texte de la facture (PDF lu ou OCR, ou XML d'une facture électronique) :
//  1. au nom de qui ? FCI Consulting (ou Chelsy Invest) attendu ; Altedis, un nom perso ou une autre société clairement nommée =
//     « à refaire au nom de la société » (la TVA n'est déductible que sur une facture au nom de l'assujetti) ; les deux cités =
//     « à vérifier » ; nom illisible, adresse ou en-tête de tableau = « client non lu », jamais une fausse alarme ;
//  2. en quelle devise ? dollars (ou autre) : rapprochée du débit en euros par le pointage bancaire des sociétés (rapprocherDevise,
//     ±3 % en config, au taux moyen BCE de l'année : config/taux-bce.json ; année en cours = taux estimé, jamais sûr) ;
//  3. fournisseur hors UE sans TVA = « TVA autoliquidée à vérifier » ; pays non lu = information « pays non lu », pas d'alerte.
// Listes (noms, étiquettes, formes de société, pays, taux, tolérance) : config/factures.json. Pur et testable sans réseau, sauf
// lireControles (qg_etat) et controlerAnciennes (relecture légère des pièces déjà lues, sans IA, op pieces-controle).
import { createRequire } from 'node:module';
import { lireEcheancier } from './_echeancier_texte.js'; // V5 fin : échéancier ou contrat lu (montant de chaque prélèvement)
import { IDS_SOCIETES } from './_config.js';
const req = createRequire(import.meta.url);
/** @type {any} */
export const CONFIG = req('../config/factures.json');
/** @type {any} */
export const BCE = req('../config/taux-bce.json'); // 07/12 (COL21) : moyennes annuelles officielles, datées, avec leur source
export const CLE_CONTROLE = 'controle:'; // détail gardé dans qg_etat (clé controle:<id OneDrive>), à côté de la fiche qg_pieces

const plat = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const echapper = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// un nom cherché en mot entier (« FCI » ne prend pas « FCIX »), sans tenir compte des accents ni des majuscules
const reNom = (n) => new RegExp(`(?<![a-z0-9])${echapper(plat(n)).replace(/\\ /g, '\\s+')}(?![a-z0-9])`);
// une marque de pays : un nom simple (« Canada ») sans tenir compte des majuscules ; un sigle ou un motif (« UK », États US) tel quel
const reMarque = (m) => new RegExp(`(?<![\\p{L}\\d])(?:${m})(?![\\p{L}\\d])`, /^[\p{L} '-]+$/u.test(m) && /\p{Ll}/u.test(m) ? 'iu' : 'u');
const lignesDe = (t) => String(t || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

/** Société attendue d'après le bien de la fiche (« fci:frais » → fci). Perso, LMNP ou inconnu → null (pas contrôlé). */
export function societeDuBien(bien, cfg = CONFIG) {
  const id = String(bien || '').split(':')[0];
  return cfg.societes[id] ? id : null;
}

/** Le texte est-il une facture (ou un reçu) ? Un relevé, un contrat ou une lettre n'est pas contrôlé. */
export const estFacture = (texte, cfg = CONFIG) => new RegExp(`(?<![a-z])(?:${cfg.motsFacture.join('|')})(?![a-z])`, 'i').test(plat(texte));

// ---------- 1. Nom du client ----------
const ADRESSE = /@|\+?\d[\d .-]{7,}\d|\b\d{5}\b|\b\d{1,4}(?:\s?(?:bis|ter))?,?\s+(?:rue|avenue|av\.?|bd|boulevard|all[ée]e|chemin|impasse|place|quai|route|street|st\.?|road|rd\.?|ave\.?|lane|drive)\b|^(?:rue|avenue|bd|boulevard|cedex|suite|bp)\b|\bcedex\b/i;
const EN_TETE = /^(?:description|d[ée]signation|qty|quantit[ée]|qt[ée]|amount|montant|prix|price|unit|total|subtotal|date|invoice|facture|item|article|tva|vat|tax|page)\b/i;
/** @returns {{ statut: 'ok' | 'a_refaire' | 'a_verifier' | 'non_lu', nom: string | null, attendu: string, etiquette: boolean }} */
export function lireClient(texte, societe, { fournisseur = null, cfg = CONFIG } = {}) {
  const attendu = cfg.societes[societe];
  const res = (statut, nom, etiquette) => ({ statut, nom, attendu: attendu.nom, etiquette });
  const autresSoc = Object.entries(cfg.societes).filter(([id]) => id !== societe).map(([, s]) => s);
  // ce que dit un morceau de texte : la bonne société, un nom à refaire (ancien nom, nom perso), une autre des nôtres, ou rien
  const juger = (zone, etiquette) => {
    const z = plat(zone);
    const bon = attendu.noms.some((n) => reNom(n).test(z));
    const ancien = cfg.autresClients.find((n) => reNom(n).test(z));
    if (bon && ancien) return res('a_verifier', ancien, etiquette); // les deux cités : jamais « ok » d'office
    if (bon) return res('ok', attendu.nom, etiquette);
    if (ancien) return res('a_refaire', ancien, etiquette);
    const autre = autresSoc.find((s) => s.noms.some((n) => reNom(n).test(z)));
    return autre ? res('a_refaire', autre.nom, etiquette) : null;
  };
  const forme = new RegExp(`(?<![\\p{L}])(?:${cfg.formesSociete.map(echapper).join('|')})\\.?(?![\\p{L}])`, 'u');
  const fourn = plat(fournisseur).split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
  const lignes = lignesDe(texte);
  const etiquette = new RegExp(`^(?:${cfg.etiquettesClient.join('|')})\\s*(?::|$)\\s*(.*)$`, 'i');
  for (let i = 0; i < lignes.length; i++) {
    const m = etiquette.exec(lignes[i].replace(/\s+/g, ' '));
    if (!m) continue;
    const reste = m[1].trim();
    if (/^(?:n[°o]|no\b|num|number|id\b|#|code|r[ée]f)/i.test(reste)) continue; // « Client : n° 4567 » = numéro, pas un nom
    const zone = [reste, ...lignes.slice(i + 1, i + 4)].filter(Boolean);
    const j = juger(zone.join('\n'), true);
    if (j) return j;
    // un autre nom sous l'étiquette compte seulement si c'est clairement une société (SAS, Ltd…) qui n'est pas le fournisseur
    const noms = zone.filter((l) => !ADRESSE.test(l) && !EN_TETE.test(l) && (l.match(/\p{L}/gu) || []).length >= 3);
    const soc = noms.find((l) => forme.test(l) && !fourn.some((w) => plat(l).includes(w)));
    if (soc) return res('a_refaire', soc.slice(0, 80), true);
  }
  // pas d'étiquette lisible : le nom attendu n'importe où suffit (sauf nom à refaire cité aussi : « à vérifier »)
  return juger(texte, false) || res('non_lu', null, false);
}

// ---------- 2. Devise et montant ----------
/** Montant écrit (« $1,234.56 », « 1 234,56 € », « 1234.56 ») → nombre, ou null */
export function lireMontant(s) {
  let t = String(s || '').replace(/[\s  ]/g, '');
  if (!/\d/.test(t)) return null;
  if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.'); else t = t.replace(/,/g, '');
  const n = Number(t);
  return isFinite(n) ? n : null;
}
// un nombre lu en entier : jamais coupé au milieu (« 1234.56 » n'est pas « 123 »)
export const NOMBRE = String.raw`(?<![\d.,])(?:\d{1,3}(?:[   .,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?!\d|[.,]\d)`;
const marquesDe = (d, cfg) => cfg.devises.marques[d].join('|');
// montants d'une ligne écrits avec la marque de la devise, avant ou après le nombre
function montantsDevise(ligne, d, cfg) {
  const m = marquesDe(d, cfg);
  const re = new RegExp(`(?:(${m})\\s?(${NOMBRE}))|(?:(${NOMBRE})\\s?(${m}))`, 'g');
  // D374 : un signe seul ($, £, ฿…) devant ou après un nombre SANS centimes n'est pas un montant (« $ 91100 Corbeil » = code postal
  // lu par l'OCR, pris pour 91 100 USD) ; les codes en lettres (USD, EUR, THB) restent lus avec ou sans centimes
  return [...ligne.matchAll(re)].filter((x) => /[A-Za-z]/.test(x[1] || x[4] || '') || /[.,]\d{1,2}$/.test(x[2] || x[3] || '')).map((x) => lireMontant(x[2] || x[3])).filter((n) => n != null);
}

/** Devise lue (celle qui revient le plus souvent à côté d'un montant ; XML d'abord) et montant total dans cette devise.
 * @param {string} texte @param {{ facture?: any, cfg?: any }} [o] */
export function lireDevise(texte, { facture = null, cfg = CONFIG } = {}) {
  if (facture && facture.devise) return { devise: String(facture.devise).toUpperCase(), montant: facture.ttc != null ? Math.abs(Number(facture.ttc)) / 100 : null, source: 'xml' };
  const t = String(texte || '');
  /** @type {[string, number][]} */
  const compte = Object.keys(cfg.devises.marques).map((d) => /** @type {[string, number]} */ ([d, montantsDevise(t, d, cfg).length])).sort((a, b) => b[1] - a[1]);
  if (!compte[0][1] || (compte[1] && compte[1][1] === compte[0][1])) return { devise: null, montant: null, source: 'texte' };
  const devise = compte[0][0];
  const lignes = t.split(/\r?\n/).filter((l) => !/excluding|excl\.?\s|hors tax|\bHT\b|before tax|subtotal|sous-total/i.test(l));
  const total = (re) => lignes.filter((l) => re.test(l)).flatMap((l) => montantsDevise(l, devise, cfg).slice(-1));
  const forts = total(/amount (?:paid|due)|grand total|total (?:ttc|due|paid)|net [àa] payer|montant (?:pay[ée]|d[ûu]|ttc)/i);
  const tous = forts.length ? forts : total(/total|montant|amount/i);
  const montant = tous.length ? Math.max(...tous) : (montantsDevise(t, devise, cfg).sort((a, b) => b - a)[0] ?? null);
  return { devise, montant, source: 'texte' };
}

const anParis = () => Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date()).slice(0, 4));
/**
 * Taux d'une devise vers l'euro pour une année, et sa nature (07/12, COL21) : moyenne officielle BCE (config/taux-bce.json,
 * 1 € = x devise, taux = 1/x sans arrondi) seulement pour une année FINIE et publiée ; sinon taux estimé de config/factures.json
 * (estime: true) ; null si inconnu.
 * @param {string|null} devise @param {any} annee @param {{ cfg?: any, bce?: any, anCourant?: number }} [o]
 * @returns {{ taux: number|null, estime: boolean, source: string|null }}
 */
export function tauxInfo(devise, annee, { cfg = CONFIG, bce = BCE, anCourant = anParis() } = {}) {
  if (!devise || devise === 'EUR') return { taux: 1, estime: false, source: 'euro' };
  const a = String(annee || ''), q = Number(bce && bce.annees && bce.annees[a] && bce.annees[a][devise]);
  if (q > 0 && Number(a) < anCourant) return { taux: 1 / q, estime: false, source: `moyenne BCE ${a} (relevée le ${bce.releveLe})` };
  const t = cfg.devises.taux[devise], v = t ? (t[a] ?? t.defaut ?? null) : null;
  return { taux: v, estime: v != null, source: v != null ? `taux estimé ${a || 'sans année'} (config/factures.json)` : null };
}
/** Taux d'une devise vers l'euro pour une année (tauxInfo), 1 pour l'euro, null si inconnu. */
export const tauxEuro = (devise, annee, cfg = CONFIG) => tauxInfo(devise, annee, { cfg }).taux;

/**
 * Montant d'une facture en devise rapproché d'un débit en euros : convertit au taux de l'année (ou au taux donné) et accepte
 * l'écart de config › devises.toleranceRapprochement (taux du jour, frais de change). 20 $ en 2024 (0,924) = 18,48 € ↔ 18,40 €.
 * @param {{ montant: number, devise: string, annee?: number|string|null, taux?: number|null }} piece @param {number} debitEuros
 */
export function rapprocherDevise(piece, debitEuros, cfg = CONFIG) {
  const ti = piece.taux ? { taux: piece.taux, estime: false, source: 'taux donné' } : tauxInfo(piece.devise, piece.annee, { cfg });
  const taux = ti.taux, debit = Math.abs(Number(debitEuros));
  if (!taux || !(piece.montant > 0) || !(debit > 0)) return { ok: false, taux: taux || null, attendu: null, ecart: null, raison: !taux ? `taux ${piece.devise} inconnu` : 'montant manquant' };
  const attendu = Math.round(piece.montant * taux * 100) / 100;
  const ecart = (debit - attendu) / attendu; // jugé sur l'écart exact ; arrondi seulement pour l'affichage
  return { ok: Math.abs(ecart) <= cfg.devises.toleranceRapprochement, taux, attendu, ecart: Math.round(ecart * 10000) / 10000, estime: ti.estime, source: ti.source };
}

/** Parmi des débits ({ montant, date, ... } en euros), ceux qui collent à la facture en devise, le plus proche d'abord. */
export function debitsPourFacture(piece, debits, cfg = CONFIG) {
  return debits.map((d) => ({ d, r: rapprocherDevise(piece, d.montant, cfg) })).filter((x) => x.r.ok)
    .sort((a, b) => Math.abs(Number(a.r.ecart)) - Math.abs(Number(b.r.ecart))).map((x) => ({ ...x.d, rapprochement: x.r }));
}

// ---------- 3. Pays du fournisseur et TVA ----------
/**
 * Pays du fournisseur : liste connue d'abord (nom du fournisseur reconnu par début de mot : « ovh » → « OVHcloud »), sinon un pays
 * écrit dans l'EN-TÊTE du fournisseur (lignes avant l'étiquette du client, 15 au plus). Un pays cité ailleurs ne compte pas.
 */
export function lirePays(texte, fournisseur, cfg = CONFIG) {
  const lignes = lignesDe(texte);
  const etiquette = new RegExp(`^(?:${cfg.etiquettesClient.join('|')})\\s*(?::|$)`, 'i');
  const fin = lignes.findIndex((l) => etiquette.test(l.replace(/\s+/g, ' ')));
  const tete = lignes.slice(0, Math.min(fin < 0 ? 15 : fin, 15)).join('\n');
  const noms = plat(`${fournisseur || ''}\n${lignes.slice(0, 5).join('\n')}`);
  const connu = Object.entries(cfg.fournisseursPays).find(([n]) => new RegExp(`(?<![a-z0-9])${echapper(plat(n))}`).test(noms));
  if (connu) return { pays: connu[1], ue: Object.hasOwn(cfg.paysUE, connu[1]), source: 'liste' };
  const trouve = (liste) => Object.entries(liste).filter(([, ms]) => ms.some((m) => reMarque(m).test(tete))).map(([p]) => p);
  const hors = trouve(cfg.paysHorsUE), ue = trouve(cfg.paysUE);
  // un seul pays dans l'en-tête : c'est celui du fournisseur ; plusieurs (ou aucun) : pays non lu
  if (hors.length === 1 && !ue.length) return { pays: hors[0], ue: false, source: 'texte' };
  if (ue.length && !hors.length) return { pays: ue.find((x) => x !== 'FR') || ue[0], ue: true, source: 'texte' }; // UE (France + autre pays de l'UE : UE)
  return { pays: null, ue: null, source: 'texte' };
}

// ligne de MONTANT de TVA (« Tax 0% », « TVA 20 % 2,00 € », « Total TVA ») ; jamais un numéro de TVA ni un total hors taxe
const LIGNE_TVA = /^(?:total\s+|montant\s+(?:de\s+(?:la\s+)?)?)?(?:tva|vat|tax(?:e|es)?|sales tax|gst)(?![a-z])/i;
const PAS_MONTANT_TVA = /excluding|excl\.?\s|hors tax|\bHT\b|before tax|pre-tax|(?:vat|tax|tva)\s*(?:number|id|no\.?|n[°o]|reg|registration|intra)|n[°o]\s*(?:de\s*)?tva|num[ée]ro de tva|\b[A-Z]{2}\s?[0-9A-Z]{2}\s?\d{9}\b|\bEU\d{9}\b/i;
/** TVA lue : 'positive', 'nulle' (0 ou autoliquidation écrite) ou null (aucune ligne de montant de TVA). XML d'abord.
 * @param {string} texte @param {any} [facture] */
export function lireTva(texte, facture = null) {
  if (facture && facture.tva != null) return Number(facture.tva) > 0 ? 'positive' : 'nulle';
  const t = String(texte || '');
  if (/reverse[- ]charge|autoliquid|\bart(?:icle|\.)?\s*(?:283|196)\b/i.test(t)) return 'nulle';
  let vu = false, positive = false;
  for (const l of lignesDe(t).filter((x) => LIGNE_TVA.test(x) && !PAS_MONTANT_TVA.test(x))) {
    const sansBase = l.replace(/\([^)]*\)/g, ' '); // « (20% on €16.67) » : la base n'est pas la TVA
    const pourcents = [...sansBase.matchAll(new RegExp(`(${NOMBRE})\\s?%`, 'g'))].map((m) => lireMontant(m[1]));
    const montants = [...sansBase.replace(new RegExp(`${NOMBRE}\\s?%`, 'g'), ' ').matchAll(new RegExp(NOMBRE, 'g'))].map((m) => lireMontant(m[0]));
    const nums = montants.length ? montants : pourcents;
    if (!nums.length) continue;
    vu = true;
    if (nums.some((n) => n != null && n > 0)) positive = true;
  }
  return vu ? (positive ? 'positive' : 'nulle') : null;
}

// ---------- Contrôle complet d'une pièce ----------
/**
 * Contrôles d'une facture de société. null si la pièce n'est pas d'une société (FCI, Chelsy) ou n'est pas une facture.
 * @param {{ texte: string, bien?: string|null, facture?: any, fournisseur?: string|null, annee?: number|string|null, periode?: string|null }} p
 */
export function controlerFacture({ texte, bien, facture = null, fournisseur = null, annee = null, periode = null }, cfg = CONFIG) {
  const societe = societeDuBien(bien, cfg);
  if (!societe || (!facture && !estFacture(texte, cfg))) return null;
  const fourn = fournisseur || (facture && facture.fournisseur) || null;
  const client = lireClient(texte, societe, { fournisseur: fourn, cfg });
  const dv = lireDevise(texte, { facture, cfg });
  const pays = lirePays(texte, fourn, cfg);
  const tva = lireTva(texte, facture);
  const an = annee || (facture && facture.date ? String(facture.date).slice(0, 4) : null);
  const alertes = [], infos = [];
  if (client.statut === 'a_refaire') alertes.push(`à refaire au nom de ${client.attendu} (facture au nom de ${client.nom})`);
  if (client.statut === 'a_verifier') alertes.push(`client à vérifier : ${client.attendu} et ${client.nom} cités sur la facture`);
  if (client.statut === 'non_lu') infos.push('client non lu');
  if (dv.devise && dv.devise !== 'EUR') {
    // 07/12 : rapprochée du débit en euros par le pointage bancaire de la société (api/_banque_societe.js › rapprocherFacturesDevise)
    const { taux, estime } = tauxInfo(dv.devise, an, { cfg });
    const conv = dv.montant != null && taux ? `, environ ${(Math.round(dv.montant * taux * 100) / 100).toFixed(2).replace('.', ',')} €${estime ? ' (taux estimé)' : ' (moyenne BCE)'}` : '';
    infos.push(`facture en ${dv.devise}${dv.montant != null ? ` (${dv.montant} ${dv.devise}${conv})` : ''} : rapprochée du débit en euros à ${Math.round(cfg.devises.toleranceRapprochement * 100)} % près par le pointage bancaire`);
  }
  if (!dv.devise) infos.push('devise non lue');
  if (pays.ue == null) infos.push('pays du fournisseur non lu');
  if (pays.ue === false && tva !== 'positive') alertes.push(`TVA autoliquidée à vérifier (fournisseur ${pays.pays} hors UE, sans TVA sur la facture)`);
  // 07/12 : fournisseur, date (XML) et période (fiche) gardés pour le rapprochement bancaire de la facture en devise
  const date = facture && /^\d{4}-\d\d-\d\d/.test(String(facture.date || '')) ? String(facture.date).slice(0, 10) : null;
  return { societe, client, devise: dv.devise, montant_devise: dv.montant, pays: pays.pays, pays_ue: pays.ue, tva, annee: an ? Number(an) : null, fournisseur: fourn, date, periode: /^\d{4}-\d\d$/.test(String(periode || '')) ? periode : null, alertes, infos };
}

/** Contrôle gardé pour une pièce de société : le contrôle, ou une marque « pas une facture » (pas relue). null hors société.
 * @param {any} f @param {string} texte @param {{ facture?: any, fournisseur?: string|null, annee?: string|number|null, periode?: string|null }} [o] */
export function controleDePiece(f, texte, { facture = null, fournisseur = null, annee = null, periode = null } = {}) {
  const societe = societeDuBien(f.bien);
  if (!societe) return null;
  // V5 fin (07/12) : contrat, échéancier, mensualisation, attestation annuelle, bail ou convention : échéances lues dans le texte,
  // seul justificatif exact des prélèvements mensuels (api/_banque_societe.js › jugerDebitsSociete, r.annuel et r.contrat)
  const e = /contrat|[ée]ch[ée]ancier|mensualis|attestation|convention|\bbail\b/i.test(String(f.nom || '')) ? lireEcheancier(texte) : null;
  const base = { id: f.id, nom: f.nom, modifie: f.modifie || null, ...(e && (e.echeances.length || e.mensualite) ? { echeancier: e } : {}) };
  try {
    const c = controlerFacture({ texte, bien: f.bien, facture, fournisseur, annee, periode });
    return { ...(c || { societe, alertes: [], infos: ['pas une facture'], annee: annee ? Number(annee) : null }), ...base };
  } catch (e) { return { societe, alertes: [], infos: ['contrôle impossible : ' + String((e && e.message) || e).slice(0, 120)], ...base, erreur: true }; }
}

/** Contrôles gardés (qg_etat) d'une société, pour etat_gestion : pièces avec une alerte, de l'année demandée (sans année : toutes). */
export async function lireControles(societe, depot, an = null) {
  try {
    const d = depot || (await import('./_pieces.js')).depotSupabase();
    const tous = await d.etatPrefixe(CLE_CONTROLE);
    return tous.filter((c) => c && c.societe === societe && c.alertes && c.alertes.length && (!an || c.annee == null || Number(c.annee) === Number(an)))
      .map((c) => ({ id: c.id || null, fichier: c.nom, alertes: c.alertes }));
  } catch (e) { return [{ fichier: null, alertes: ['contrôles des factures non lus : ' + String((e && e.message) || e).slice(0, 120)] }]; }
}

/** Tous les contrôles gardés d'une société (qg_etat), pour le pointage bancaire (factures en devise, fichiers disparus). Lève en cas d'échec. */
export async function controlesDeSociete(societe, depot = null) {
  const d = depot || (await import('./_pieces.js')).depotSupabase();
  return (await d.etatPrefixe(CLE_CONTROLE)).filter((c) => c && c.id && c.societe === societe);
}

/**
 * 07/12 (COL21, relecture) : factures de l'année dont le fichier n'est trouvé NULLE PART : ni par son identifiant dans les dossiers
 * lus de l'année, ni par son nom dans ces dossiers ni dans la recherche partout (tous les dossiers d'années, Archive comprise :
 * une facture de décembre 2024 rangée dans 2025 est trouvée). Jugé seulement si tout a été lu : un dossier absent ou renommé
 * (absent), une lecture en erreur, une recherche partout en échec ou coupée = « non jugé », personne déclaré disparu. Les pièces
 * marquées « pas une facture » sont ignorées ; un doublon retiré de la liste (autresIds) n'est pas disparu. controles = null (non lus) : non jugé.
 * @param {any[]|null|undefined} controles @param {{ lus: Map<string, any>, partout?: any, partoutErreur?: string|null, an: number|string, autresIds?: string[] }} o
 * @returns {{ facturesDisparues?: { id: string, nom: string }[], facturesDisparuesNonJugees?: string }}
 */
export function facturesDisparues(controles, { lus, partout = [], partoutErreur = null, an, autresIds = [] }) {
  if (controles === undefined) return {};
  if (controles === null) return { facturesDisparuesNonJugees: 'fichiers disparus non jugés : contrôles des factures non lus' };
  const ctl = controles.filter((c) => c && c.id && Number(c.annee) === Number(an) && !(c.infos || []).includes('pas une facture'));
  if (!ctl.length) return {};
  const trou = [...lus.entries()].find(([, v]) => !v || v.erreur || v.absent);
  const pas = trou ? `dossier ${trou[1] && trou[1].absent ? 'absent ou renommé' : 'non lu'} : ${trou[0]}` : partoutErreur ? `recherche partout en échec (${partoutErreur})` : !Array.isArray(partout) || /** @type {any} */ (partout).coupee || /** @type {any} */ (partout).pas_branchee ? 'recherche partout incomplète' : null;
  if (pas) return { facturesDisparuesNonJugees: `fichiers disparus non jugés : ${pas}` };
  const fs = [...lus.values()].flatMap((v) => v.fichiers || []), ids = new Set([...fs.map((f) => f.id), ...autresIds]), // autresIds : doublons sortis des dossiers (même contenu), pas disparus
    // 2e relecture : un homonyme d'une AUTRE société ne cache pas une facture disparue : dans la recherche partout, seul un fichier
    // rangé sous un dossier racine de la société (2 premiers niveaux des dossiers lus : « 02 - …/21.FCI ») compte
    racines = [...new Set([...lus.keys()].map((k) => plat(String(k).split('/').slice(0, 2).join('/'))))],
    chezSoi = (f) => racines.some((r) => plat(f && f.dossier).startsWith(r)),
    noms = new Set([...fs, ...partout.filter(chezSoi)].map((f) => plat(f && f.nom)));
  const d = ctl.filter((c) => !ids.has(c.id) && !noms.has(plat(c.nom))).map((c) => ({ id: c.id, nom: c.nom }));
  return d.length ? { facturesDisparues: d } : {};
}

/**
 * 07/12 (COL21, 2e relecture) : rappel daté : à partir du 1er janvier, tant que la moyenne BCE de l'année écoulée n'est pas dans
 * config/taux-bce.json, etat_gestion le dit (les rapprochements en devise de cette année restent « à confirmer »).
 * @param {string} aujourdhui AAAA-MM-JJ (Paris) @param {any} [bce]
 */
export function rappelTauxBce(aujourdhui, bce = BCE) {
  const an = Number(String(aujourdhui || '').slice(0, 4)) - 1;
  if (!(an > 2000) || (bce.annees && bce.annees[String(an)])) return null;
  return `moyenne BCE ${an} à ajouter dans config/taux-bce.json (série EXR A.<devise>.EUR.SP00.A, publiée début janvier ${an + 1} ; le robot taux-bce.yml l’ajoute sur une branche les 6, 12 et 20 janvier, à mettre en ligne après « validé ») : d'ici là, les débits rapprochés d'une facture en devise de ${an} restent « à confirmer (taux estimé) »`;
}

/**
 * 07/12 (COL21) : une facture dont le fichier n'existe plus n'est plus listée comme contrôlée : retirée des contrôles et
 * rendue à part avec le statut « fichier disparu ». disparues = [{ id, nom }] (pointage bancaire, api/_banque_societe.js).
 * @param {any[]} controles @param {{ id: string, nom: string }[] | null | undefined} disparues
 */
export function marquerDisparus(controles, disparues) {
  const ids = new Set((disparues || []).map((x) => x.id));
  if (!ids.size) return { controles, disparues: [] };
  return { controles: controles.filter((c) => !c.id || !ids.has(c.id)), disparues: (disparues || []).map((x) => ({ fichier: x.nom, statut: 'fichier disparu' })) };
}

/**
 * Relecture légère des pièces de société déjà lues avant COL21 (ou changées depuis leur contrôle) : texte relu, AUCUN appel à
 * l'IA, lot borné en temps et en nombre (robot pieces.yml, op pieces-controle). fin = true quand toutes ont leur contrôle.
 * Texte illisible à la relecture : marqué « texte non relu » (pas relu en boucle ; relu si le fichier change).
 * @param {any[]} fichiers @param {{ depot: any, lire: (f: any) => Promise<any>, budgetMs?: number, max?: number, horloge?: () => number }} o
 */
export async function controlerAnciennes(fichiers, { depot, lire, budgetMs = 40000, max = 20, horloge = Date.now }) {
  const debut = horloge();
  const { LISIBLE } = await import('./_pieces.js');
  const soc = fichiers.filter((f) => f.id && societeDuBien(f.bien) && LISIBLE.test(String(f.nom || '')));
  const fiches = await depot.lire(soc.map((f) => f.id));
  const faits = new Map((await depot.etatPrefixe(CLE_CONTROLE)).filter((c) => c && c.id).map((c) => [c.id, c]));
  // seulement les pièces qui ont une fiche lue sans erreur et pas de contrôle à jour
  const afaire = soc.filter((f) => { const fi = fiches.get(f.id), c = faits.get(f.id); return fi && !fi.erreur && (!c || (c.modifie || null) !== (f.modifie || null)); });
  const ecrits = [];
  let erreurs = 0;
  for (let i = 0; i < afaire.length && ecrits.length < max && horloge() - debut < budgetMs; i += 4) {
    const lot = afaire.slice(i, Math.min(i + 4, i + max - ecrits.length));
    const lus = await Promise.all(lot.map(async (f) => {
      try {
        const lu = await lire(f);
        const texte = String((lu && (lu.texte_complet || lu.texte)) || '');
        const fi = fiches.get(f.id);
        if (!lu || lu.erreur || texte.replace(/\s/g, '').length < 20) {
          erreurs++;
          return { id: f.id, facture: { societe: societeDuBien(f.bien), id: f.id, nom: f.nom, modifie: f.modifie || null, alertes: [], infos: ['texte non relu'] } };
        }
        const c = controleDePiece(f, texte, { facture: lu.facture, fournisseur: fi.fournisseur, annee: String(fi.periode || '').slice(0, 4) || null, periode: fi.periode || null });
        return c ? { id: f.id, facture: c } : null;
      } catch (e) { if (e && e.reconnect) throw e; erreurs++; return null; }
    }));
    const ok = /** @type {any[]} */ (lus.filter((x) => x != null));
    if (ok.length) await depot.facturesEcrire(ok, CLE_CONTROLE);
    ecrits.push(...ok);
  }
  return { suivis: soc.length, restants: afaire.length - ecrits.length, controles: ecrits.length, alertes: ecrits.filter((x) => x.facture.alertes.length).length, erreurs, fin: afaire.length === ecrits.length };
}

/** Passage du robot (op pieces-controle) : un lot de relecture pour une société et une année (liste des fichiers en cache 30 min).
 * @param {any} at @param {{ domaine?: string, an?: any }} [o] */
export async function passerControles(at, { domaine = IDS_SOCIETES[0], an } = {}) {
  if (!CONFIG.societes[domaine]) throw new Error('société inconnue : ' + domaine);
  const P = await import('./_pieces.js');
  await (await import('./_porte.js')).porteEcriture();
  const annee = Number(an) || Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date()).slice(0, 4));
  const depot = P.depotSupabase();
  let fichiers = null;
  try { const v = await depot.listeLire(`pieces-liste:${domaine}:${annee}`); if (v) fichiers = v.fichiers; } catch { fichiers = null; }
  if (!fichiers) fichiers = await P.SOURCES[domaine](at, annee);
  return { domaine, an: annee, ...(await controlerAnciennes(fichiers, { depot, lire: (f) => P.lireFichierParId(at, f) })) };
}
