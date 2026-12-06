// Contrôles lus sur chaque facture d'une société (06/12/2026, COL21, DC14 de docs/AUDIT-PROMPT-COLLECTE-2026-12-06.md).
// Trois questions, sur le texte de la facture (PDF lu ou OCR, ou XML d'une facture électronique) :
//  1. au nom de qui ? FCI Consulting (ou Chelsy Invest) attendu ; Altedis, un nom perso ou une autre société = « à refaire au nom
//     de la société » (la TVA n'est déductible que sur une facture au nom de l'assujetti) ; nom illisible = « client non lu »,
//     jamais une fausse alarme ;
//  2. en quelle devise ? dollars (ou autre) : le montant se rapproche du débit en euros à 3 % près (rapprocherDevise) ;
//  3. fournisseur hors UE sans TVA = « TVA autoliquidée à vérifier ».
// Listes (noms, étiquettes, pays UE et hors UE, taux, tolérance) : config/factures.json. Pur et testable, sans réseau, sauf
// lireControles (lecture qg_etat). Branché dans le robot des pièces (lireUneFiche de _pieces.js) et dans l'outil etat_gestion.
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);
/** @type {any} */
export const CONFIG = req('../config/factures.json');
export const CLE_CONTROLE = 'controle:'; // détail gardé dans qg_etat (clé controle:<id OneDrive>), à côté de la fiche qg_pieces

const plat = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const echapper = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// un nom cherché en mot entier (« FCI » ne prend pas « FCIX »), sans tenir compte des accents ni des majuscules
const reNom = (n) => new RegExp(`(?<![a-z0-9])${echapper(plat(n)).replace(/\\ /g, '\\s+')}(?![a-z0-9])`);
// une marque de pays : sigle en majuscules (« UK », « USA ») lu tel quel, nom de pays sans tenir compte des majuscules
const reMarque = (m) => new RegExp(`(?<![\\p{L}\\d])(?:${m})(?![\\p{L}\\d])`, /^[A-Z\\.]+$/.test(m) ? 'u' : 'iu');

/** Société attendue d'après le bien de la fiche (« fci:frais » → fci). Perso, LMNP ou inconnu → null (pas contrôlé). */
export function societeDuBien(bien, cfg = CONFIG) {
  const id = String(bien || '').split(':')[0];
  return cfg.societes[id] ? id : null;
}

/** Le texte est-il une facture (ou un reçu) ? Un relevé, un contrat ou une lettre n'est pas contrôlé. */
export const estFacture = (texte, cfg = CONFIG) => new RegExp(`(?<![a-z])(?:${cfg.motsFacture.join('|')})(?![a-z])`, 'i').test(plat(texte));

// ---------- 1. Nom du client ----------
/** @returns {{ statut: 'ok' | 'a_refaire' | 'non_lu', nom: string | null, attendu: string, etiquette: boolean }} */
export function lireClient(texte, societe, cfg = CONFIG) {
  const attendu = cfg.societes[societe];
  const res = (statut, nom, etiquette) => ({ statut, nom, attendu: attendu.nom, etiquette });
  const autresSoc = Object.entries(cfg.societes).filter(([id]) => id !== societe).map(([, s]) => s);
  // ce que dit un morceau de texte : la bonne société, une autre des nôtres, un ancien nom connu, ou rien
  const juger = (zone) => {
    const z = plat(zone);
    if (attendu.noms.some((n) => reNom(n).test(z))) return res('ok', attendu.nom, true);
    const autre = autresSoc.find((s) => s.noms.some((n) => reNom(n).test(z)));
    if (autre) return res('a_refaire', autre.nom, true);
    const ancien = cfg.autresClients.find((n) => reNom(n).test(z));
    return ancien ? res('a_refaire', ancien, true) : null;
  };
  const lignes = String(texte || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const etiquette = new RegExp(`^(?:${cfg.etiquettesClient.join('|')})\\s*(?::|$)\\s*(.*)$`, 'i');
  for (let i = 0; i < lignes.length; i++) {
    const m = etiquette.exec(lignes[i].replace(/\s+/g, ' '));
    if (!m) continue;
    const reste = m[1].trim();
    if (/^(?:n[°o]|no\b|num|number|id\b|#|code|r[ée]f)/i.test(reste)) continue; // « Client : n° 4567 » = numéro, pas un nom
    const zone = [reste, ...lignes.slice(i + 1, i + 3)].filter(Boolean);
    const j = juger(zone.join('\n'));
    if (j) return j;
    // un autre nom lisible sous l'étiquette (lettres, pas une adresse ni un numéro) : facture au nom de quelqu'un d'autre
    const nom = zone.find((l) => (l.match(/\p{L}/gu) || []).length >= 3 && !/\d{3,}|@|^(?:rue|avenue|bd|boulevard|street|st\.?)\b/i.test(l));
    if (nom) return res('a_refaire', nom.slice(0, 80), true);
  }
  // pas d'étiquette lisible : le nom attendu n'importe où suffit ; un nom à refaire seul aussi ; sinon le client n'est pas lu
  const partout = juger(texte);
  return partout ? { ...partout, etiquette: false } : res('non_lu', null, false);
}

// ---------- 2. Devise et montant ----------
/** Montant écrit (« $1,234.56 », « 1 234,56 € », « 20.00 ») → nombre, ou null */
export function lireMontant(s) {
  let t = String(s || '').replace(/[\s  ]/g, '');
  if (!/\d/.test(t)) return null;
  if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.'); else t = t.replace(/,/g, '');
  const n = Number(t);
  return isFinite(n) ? n : null;
}
const NOMBRE = String.raw`\d{1,3}(?:[   .,]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?`;
const marquesDe = (d, cfg) => cfg.devises.marques[d].join('|');
// montants d'une ligne écrits avec la marque de la devise, avant ou après le nombre
function montantsDevise(ligne, d, cfg) {
  const m = marquesDe(d, cfg);
  const re = new RegExp(`(?:(?:${m})\\s?(${NOMBRE}))|(?:(${NOMBRE})\\s?(?:${m}))`, 'g');
  return [...ligne.matchAll(re)].map((x) => lireMontant(x[1] || x[2])).filter((n) => n != null);
}

/** Devise lue (celle qui revient le plus souvent à côté d'un montant ; XML d'abord) et montant total dans cette devise.
 * @param {string} texte @param {{ facture?: any, cfg?: any }} [o] */
export function lireDevise(texte, { facture = null, cfg = CONFIG } = {}) {
  if (facture && facture.devise) return { devise: String(facture.devise).toUpperCase(), montant: facture.ttc != null ? Math.abs(Number(facture.ttc)) / 100 : null, source: 'xml' };
  const t = String(texte || '');
  // « US$ » et « $ » sont comptés une fois chacun pour USD ; « € » pour l'euro
  /** @type {[string, number][]} */
  const compte = Object.keys(cfg.devises.marques).map((d) => /** @type {[string, number]} */ ([d, montantsDevise(t, d, cfg).length])).sort((a, b) => b[1] - a[1]);
  if (!compte[0][1] || (compte[1] && compte[1][1] === compte[0][1])) return { devise: null, montant: null, source: 'texte' };
  const devise = compte[0][0];
  const lignes = t.split(/\r?\n/);
  const total = (re) => lignes.filter((l) => re.test(l)).flatMap((l) => montantsDevise(l, devise, cfg).slice(-1));
  const forts = total(/amount (?:paid|due)|grand total|total (?:ttc|due|paid)|net [àa] payer|montant (?:pay[ée]|d[ûu]|ttc)/i);
  const tous = forts.length ? forts : total(/total|montant|amount/i);
  const montant = tous.length ? Math.max(...tous) : (montantsDevise(t, devise, cfg).sort((a, b) => b - a)[0] ?? null);
  return { devise, montant, source: 'texte' };
}

/** Taux d'une devise vers l'euro pour une année (config/factures.json › devises.taux), 1 pour l'euro, null si inconnu. */
export function tauxEuro(devise, annee, cfg = CONFIG) {
  if (!devise || devise === 'EUR') return 1;
  const t = cfg.devises.taux[devise];
  if (!t) return null;
  return t[String(annee)] ?? t.defaut ?? null;
}

/**
 * Montant d'une facture en devise rapproché d'un débit en euros : convertit au taux de l'année (ou au taux donné) et accepte
 * un écart de ±3 % (config › devises.toleranceRapprochement). 20 $ en 2024 (taux 0,924) = 18,48 € : un débit de 18,40 € colle.
 * @param {{ montant: number, devise: string, annee?: number|string|null, taux?: number|null }} piece @param {number} debitEuros
 */
export function rapprocherDevise(piece, debitEuros, cfg = CONFIG) {
  const taux = piece.taux || tauxEuro(piece.devise, piece.annee, cfg);
  const debit = Math.abs(Number(debitEuros));
  if (!taux || !(piece.montant > 0) || !(debit > 0)) return { ok: false, taux: taux || null, attendu: null, ecart: null, raison: !taux ? `taux ${piece.devise} inconnu` : 'montant manquant' };
  const attendu = Math.round(piece.montant * taux * 100) / 100;
  const ecart = (debit - attendu) / attendu;
  return { ok: Math.abs(ecart) <= cfg.devises.toleranceRapprochement, taux, attendu, ecart: Math.round(ecart * 10000) / 10000 };
}

/** Parmi des débits ({ montant, date, ... } en euros), ceux qui collent à la facture en devise, le plus proche d'abord. */
export function debitsPourFacture(piece, debits, cfg = CONFIG) {
  return debits.map((d) => ({ d, r: rapprocherDevise(piece, d.montant, cfg) })).filter((x) => x.r.ok)
    .sort((a, b) => Math.abs(Number(a.r.ecart)) - Math.abs(Number(b.r.ecart))).map((x) => ({ ...x.d, rapprochement: x.r }));
}

// ---------- 3. Pays du fournisseur et TVA ----------
/** Pays du fournisseur : liste connue d'abord (config › fournisseursPays), sinon une marque de pays hors UE dans le texte. */
export function lirePays(texte, fournisseur, cfg = CONFIG) {
  const f = plat(fournisseur);
  const connu = Object.entries(cfg.fournisseursPays).find(([n]) => f && reNom(n).test(f));
  if (connu) return { pays: connu[1], ue: Object.hasOwn(cfg.paysUE, connu[1]), source: 'liste' };
  const t = String(texte || '');
  const trouve = (liste) => Object.entries(liste).filter(([, ms]) => ms.some((m) => reMarque(m).test(t))).map(([p]) => p);
  // la société cliente est en France : un pays hors UE écrit sur la facture est celui du fournisseur ; deux pays hors UE = douteux
  const hors = trouve(cfg.paysHorsUE);
  if (hors.length === 1) return { pays: hors[0], ue: false, source: 'texte' };
  if (hors.length > 1) return { pays: null, ue: null, source: 'texte' };
  const ue = trouve(cfg.paysUE).filter((p) => p !== 'FR');
  return ue.length === 1 ? { pays: ue[0], ue: true, source: 'texte' } : { pays: null, ue: null, source: 'texte' };
}

/** TVA lue : 'positive', 'nulle' (0 ou autoliquidation écrite) ou null (aucune ligne de TVA). XML d'abord.
 * @param {string} texte @param {any} [facture] */
export function lireTva(texte, facture = null) {
  if (facture && facture.tva != null) return Number(facture.tva) > 0 ? 'positive' : 'nulle';
  const t = String(texte || '');
  if (/reverse[- ]charge|autoliquid|art(?:icle|\.)?\s*(?:283|196)/i.test(t)) return 'nulle';
  const lignes = t.split(/\r?\n/).filter((l) => /(?<![a-z])(?:tva|vat|tax|sales tax|gst)(?![a-z])/i.test(l));
  const montants = lignes.flatMap((l) => [...l.replace(/\d+(?:[.,]\d+)?\s?%/g, '').matchAll(new RegExp(NOMBRE, 'g'))].map((m) => lireMontant(m[0])));
  const nums = montants.filter((n) => n != null);
  if (!nums.length) return null;
  return nums.some((n) => n > 0) ? 'positive' : 'nulle';
}

// ---------- Contrôle complet d'une pièce ----------
/**
 * Contrôles d'une facture de société. null si la pièce n'est pas d'une société (FCI, Chelsy) ou n'est pas une facture.
 * @param {{ texte: string, bien?: string|null, facture?: any, fournisseur?: string|null, annee?: number|string|null }} p
 */
export function controlerFacture({ texte, bien, facture = null, fournisseur = null, annee = null }, cfg = CONFIG) {
  const societe = societeDuBien(bien, cfg);
  if (!societe || (!facture && !estFacture(texte, cfg))) return null;
  const client = lireClient(texte, societe, cfg);
  const dv = lireDevise(texte, { facture, cfg });
  const pays = lirePays(texte, fournisseur || (facture && facture.fournisseur), cfg);
  const tva = lireTva(texte, facture);
  const an = annee || (facture && facture.date ? String(facture.date).slice(0, 4) : null);
  const alertes = [], infos = [];
  if (client.statut === 'a_refaire') alertes.push(`à refaire au nom de ${client.attendu} (facture au nom de ${client.nom})`);
  if (client.statut === 'non_lu') infos.push('client non lu');
  if (dv.devise && dv.devise !== 'EUR') {
    const taux = tauxEuro(dv.devise, an, cfg);
    alertes.push(`facture en ${dv.devise}${dv.montant != null ? ` (${dv.montant} ${dv.devise}${taux ? `, environ ${(Math.round(dv.montant * taux * 100) / 100).toFixed(2).replace('.', ',')} €` : ''})` : ''} : rapprocher du débit en euros à ${Math.round(cfg.devises.toleranceRapprochement * 100)} % près`);
  }
  if (!dv.devise) infos.push('devise non lue');
  if (pays.ue === false && tva !== 'positive') alertes.push(`TVA autoliquidée à vérifier (fournisseur ${pays.pays} hors UE, sans TVA sur la facture)`);
  return { societe, client, devise: dv.devise, montant_devise: dv.montant, pays: pays.pays, pays_ue: pays.ue, tva, annee: an ? Number(an) : null, alertes, infos };
}

/** Contrôles gardés (qg_etat) d'une société, pour l'outil etat_gestion : seulement les pièces qui ont une alerte. */
export async function lireControles(societe, depot) {
  try {
    const d = depot || (await import('./_pieces.js')).depotSupabase();
    const tous = await d.etatPrefixe(CLE_CONTROLE);
    return tous.filter((c) => c && c.societe === societe && c.alertes && c.alertes.length).map((c) => ({ fichier: c.nom, alertes: c.alertes }));
  } catch (e) { return [{ fichier: null, alertes: ['contrôles des factures non lus : ' + String((e && e.message) || e).slice(0, 120)] }]; }
}
