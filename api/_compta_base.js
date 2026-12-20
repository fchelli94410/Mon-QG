// Lot 13 (plan de reconstruction, étape 5 ; ordre de Franck : « tout ce qui a été lu une fois est rangé en base, on ne le relit
// jamais ; une question doit répondre en 2 à 3 s, par simple filtre »). Tout est rangé dans qg_etat, écrit seulement par le code
// de l'appli (jamais à la main, règles 5 et 5 bis) :
//   base-pieces:<domaine>:<an>:<id>   pièces lues dans UN fichier OneDrive par Claude (outil noter_pieces) : { fichier, nom, dossier,
//                                     lu_le, empreinte, pieces: [{ rang, type, vendeur, numero, date, montant (centimes signés),
//                                     devise, bien, theme, page, ref_paiement, remarque, preuve, montant_verifie }] }
//   base-pieces-index:<domaine>:<an>  { ids, nb: { id: nombre de pièces }, maj } (paire : rien n'est perdu)
//   texte-piece:<sha256>              texte complet extrait par lire_piece_jointe (MAX_TEXTE caractères au plus, tronque dit)
//   base-banque:<an>                  lignes classées du robot « Classement » (op basebanque de api/compta.js)
//   base-liens:<an>                   liens pièce ↔ ligne (compta/preuves/joindre.js), recalculés à chaque op basebanque ET à chaque
//                                     noter_pieces (si base-banque:<an> existe)
// Lot 13 bis (relecture du 20/12) : rien par défaut (devise non lue = null, bien = celui noté par la lecture, bien du dossier gardé
// à part), date de la pièce écrite dans son texte, signe tenu par le type, tout texte gardé passe par le masquage des secrets
// (api/_secret.js), pièce hors index retrouvée par la liste des clés, toute écriture derrière porteEcriture.
// Contrôles de noter_pieces = ceux de noter_fiche_lue (controlerLecture) : empreinte d'une lecture réussie de CE fichier,
// montant écrit dans le texte de la pièce quand il est connu, jamais une fiche classée à la main ni un papier de locataire.
import { depotSupabase } from './_pieces.js';
import { DOMAINES } from './_pieces_taux.js';
import { controlerLecture } from './_compta_pieces_claude.js';
import { montantsDuTexte } from './_verite.js';
import { porteEcriture, enFile } from './_porte.js';
import { masquerTexte } from './_secret.js';
import { joindre, signeIncoherent } from '../compta/preuves/joindre.js';
import { createRequire } from 'node:module';

/** config/classement.json › paiementsGroupes : vendeurs dont plusieurs factures sont payées en une ligne (règle c de joindre) */
const req = createRequire(import.meta.url);
export const PAIEMENTS_GROUPES = req('../config/classement.json').paiementsGroupes || [];

export const TYPES_PIECE = ['facture', 'ticket', 'avoir', 'devis', 'appel-fonds', 'avis-impot', 'tableau-pret', 'attestation', 'assurance', 'contrat', 'autre'];
export const MAX_PIECES = 60;
export const MAX_TEXTE = 200000;
export const CLE_TEXTE = 'texte-piece:';
export const TABLES = ['pieces', 'banque', 'liens'];
// corps d'une requête Vercel : 4,5 Mo au plus ; une ligne envoyée par le robot fait 450 octets au plus en pratique
export const MAX_LIGNES_BANQUE = 10000;
export const NON_VERIFIE = 'montant non vérifié sur le texte';
const SHA = /^[0-9a-f]{64}$/;
const cleBase = (/** @type {string} */ d, /** @type {number} */ an, /** @type {string} */ id) => `base-pieces:${d}:${an}:${id}`;
const cleIndex = (/** @type {string} */ d, /** @type {number} */ an) => `base-pieces-index:${d}:${an}`;
/** texte gardé : secrets masqués (api/_secret.js) AVANT d'être coupé et écrit */
const masque = (/** @type {any} */ x) => masquerTexte(String(x ?? '')).texte;
const texteCourt = (/** @type {any} */ x, /** @type {number} */ n) => (x == null || String(x).trim() === '' ? null : masque(String(x).replace(/\s+/g, ' ').trim()).slice(0, n));
const cleBaseAn = (/** @type {string} */ d, /** @type {number} */ an) => `base-pieces:${d}:${an}:`;
/** dates de la pièce telles qu'imprimées : JJ/MM/AAAA, JJ.MM.AAAA, AAAA-MM-JJ @param {string} iso */
const datesImprimees = (iso) => { const [a, m, j] = iso.split('-'); return [`${j}/${m}/${a}`, `${j}.${m}.${a}`, iso]; };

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
async function lireGroupe(depot, cles) {
  if (!cles.length) return new Map();
  if (typeof depot.etatPlusieurs === 'function') return depot.etatPlusieurs(cles);
  return new Map(await Promise.all(cles.map(async (c) => /** @type {[string, any]} */ ([c, await depot.etatLire(c)]))));
}
const anOk = (/** @type {any} */ an) => Number.isInteger(Number(an)) && Number(an) >= 2000 && Number(an) <= 2100;

/**
 * Une pièce notée par Claude, contrôlée ; { piece } ou { erreur }.
 * @param {any} p @param {number} rang @param {{ biens: any[], bienDossier: string|null, lue: any, texte: string|null }} c
 */
function pieceControlee(p, rang, { biens, bienDossier, lue, texte }) {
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
  if (date && texte && !datesImprimees(date).some((x) => texte.includes(x))) return { erreur: `${n} : date ${date} absente du texte de la pièce (JJ/MM/AAAA, JJ.MM.AAAA ou AAAA-MM-JJ) : relis-la` };
  // montant écrit dans le texte de la pièce : texte connu = obligatoire ; scan = vérifié par le texte OCR gardé s'il y est
  let verifie = false;
  if (montant != null) {
    const connus = lue && lue.texte === true && Array.isArray(lue.montants) && lue.montants.length ? lue.montants : null;
    if (connus && !connus.includes(Math.abs(montant))) return { erreur: `${n} : montant ${euros(montant)} absent du texte de la pièce : relis-la` };
    verifie = !!connus || (!!texte && montantsDuTexte(texte).includes(Math.abs(montant)));
  }
  return { piece: { rang, type: String(p.type), vendeur, numero: texteCourt(p.numero, 60), date, montant, devise, bien, bien_du_dossier: bienDossier || null, theme: texteCourt(p.theme, 60),
    page, ref_paiement: texteCourt(p.ref_paiement, 80), remarque: texteCourt(p.remarque, 300), preuve, montant_verifie: verifie } };
}

/**
 * Outil noter_pieces : les pièces lues dans un fichier, rangées en base, puis relues ; index tenu.
 * @param {{ domaine?: string, an?: any, id?: string, empreinte?: string, pieces?: any[] }} a
 * @param {{ depot?: any, etat?: { etatLire: (k: string) => Promise<any> }, porte?: () => Promise<any>, maintenant?: () => string }} [o]
 */
export async function noterPieces(a, { depot = depotSupabase(), etat, porte = porteEcriture, maintenant = () => new Date().toISOString() } = {}) {
  const lireEtat = etat ? etat.etatLire.bind(etat) : depot.etatLire.bind(depot);
  if (!Array.isArray(a && a.pieces)) return { erreur: 'pieces : tableau attendu (0 à 60 pièces)' };
  if (/** @type {any[]} */ (a.pieces).length > MAX_PIECES) return { erreur: `${MAX_PIECES} pièces au plus par appel` };
  const c = await controlerLecture(a, { depot, lireEtat });
  if (c.erreur) return { erreur: c.erreur };
  const { domaine, an, id, f, v, piece: lue, emp } = /** @type {any} */ (c);
  const t = await lireEtat(CLE_TEXTE + emp);
  const texte = t && typeof t.texte === 'string' ? t.texte : null;
  /** @type {any[]} */ const pieces = [];
  for (const [i, p] of /** @type {any[]} */ (a.pieces).entries()) {
    const r = pieceControlee(p, i + 1, { biens: v.biens || [], bienDossier: f.bien || null, lue, texte });
    if (r.erreur) return { erreur: r.erreur };
    pieces.push(r.piece);
  }
  const ligne = { fichier: id, nom: f.nom, dossier: f.dossier || null, lu_le: maintenant(), empreinte: emp, pieces };
  await porte();
  const cle = cleBase(domaine, an, id);
  await depot.etatEcrire(cle, ligne);
  const relue = await depot.etatLire(cle);
  if (!relue || relue.lu_le !== ligne.lu_le || !Array.isArray(relue.pieces) || relue.pieces.length !== pieces.length) return { erreur: 'pièces non relues après écriture : réessaie' };
  const idx = await enFile(cleIndex(domaine, an), async () => {
    for (let essai = 0; essai < 3; essai++) {
      const avant = await depot.etatLire(cleIndex(domaine, an));
      const ids = Array.isArray(avant && avant.ids) ? avant.ids.map(String) : [];
      const nb = { ...(avant && avant.nb && typeof avant.nb === 'object' ? avant.nb : {}), [id]: pieces.length };
      await depot.etatEcrire(cleIndex(domaine, an), { ids: ids.includes(id) ? ids : [...ids, id], nb, maj: ligne.lu_le });
      const apres = await depot.etatLire(cleIndex(domaine, an));
      if (apres && Array.isArray(apres.ids) && apres.ids.includes(id) && apres.nb && apres.nb[id] === pieces.length) return apres;
    }
    return null;
  });
  if (!idx) return { erreur: `index non tenu après 3 essais : les pièces sont écrites (fichier ${id}) mais l'id manque à base-pieces-index:${domaine}:${an} ; chercher_base les retrouve par la liste des clés ; relance noter_pieces pour réparer l'index` };
  // liens recalculés avec la banque déjà rangée (sinon au prochain passage du robot « Classement »)
  /** @type {any} */ let liens = null, erreurLiens = null;
  try { liens = await recalculerLiens(depot, an, ligne.lu_le); } catch (e) { erreurLiens = String((e && /** @type {any} */ (e).message) || e).slice(0, 160); }
  return { ok: true, domaine, an, id, pieces: pieces.length, montants_verifies: pieces.filter((p) => p.montant_verifie).length, fichiers_dans_la_base: idx.ids.length,
    liens: erreurLiens ? `pièces écrites, liens non recalculés (${erreurLiens}) : ils le seront au prochain noter_pieces ou passage du robot « Classement »` : liens ? `${liens.reliees} pièce(s) reliée(s) sur ${liens.pieces}` : 'banque pas encore rangée (robot « Classement ») : liens calculés à son passage' };
}

/**
 * Pièces rangées d'une année, tous domaines ou un seul : [{ cle, domaine, fichier, nom, dossier, hors_index?, ...pièce }].
 * Index lu, puis rattrapage par la liste des clés « base-pieces:<domaine>:<an>: » (etatPrefixe : dépôt Supabase et mémoire) :
 * une pièce écrite dont l'id manque à l'index est quand même rendue (hors_index: true).
 * @param {any} depot @param {number} an @param {string|null} [domaine]
 */
export async function piecesDeLAnnee(depot, an, domaine = null) {
  const ds = domaine ? [domaine] : DOMAINES;
  const parListe = typeof depot.etatPrefixe === 'function';
  const [idx, listes] = await Promise.all([lireGroupe(depot, ds.map((d) => cleIndex(d, an))),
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
    for (const p of (Array.isArray(g.pieces) ? g.pieces : [])) out.push({ cle: `${id}#${p.rang}`, domaine: d, fichier: id, nom: g.nom, dossier: g.dossier, ...(hors ? { hors_index: true } : {}), ...p });
  }
  return out;
}

/**
 * Liens pièce ↔ ligne de l'année recalculés (base-liens:<an>) à partir de base-banque:<an> ; null si la banque n'est pas rangée.
 * @param {any} depot @param {number} an @param {string} le @param {any[]|null} [lignesBanque]
 */
export async function recalculerLiens(depot, an, le, lignesBanque = null) {
  return enFile(`base-liens:${an}`, async () => {
  let lignes = lignesBanque;
  if (!lignes) { const b = await depot.etatLire(`base-banque:${an}`); lignes = b && Array.isArray(b.lignes) ? b.lignes : null; }
  if (!lignes) return null;
  const pieces = await piecesDeLAnnee(depot, an);
  const liens = joindre(pieces, lignes, { groupes: PAIEMENTS_GROUPES });
  await depot.etatEcrire(`base-liens:${an}`, { maj: le, liens });
  const relu = await depot.etatLire(`base-liens:${an}`);
  if (!relu || !Array.isArray(relu.liens) || relu.liens.length !== liens.length) throw new Error('liens non relus après écriture');
  return { pieces: pieces.length, reliees: liens.filter((x) => x.ligne).length, liens };
  });
}

/** une ligne envoyée par le robot, contrôlée @param {any} l */
const ligneOk = (l) => l && typeof l === 'object' && typeof l.id === 'string' && l.id.length > 0 && l.id.length <= 200 && typeof l.compte === 'string'
  && /^\d{4}-\d\d-\d\d$/.test(String(l.date)) && (l.date_achat == null || /^\d{4}-\d\d-\d\d$/.test(String(l.date_achat)))
  && Number.isInteger(l.montant) && typeof l.libelle === 'string' && l.libelle.length <= 500
  && ['regle', 'type', 'pcg', 'bien'].every((k) => l[k] == null || (typeof l[k] === 'string' && l[k].length <= 80));

/**
 * Op basebanque (robot « Classement » seulement) : lignes classées de l'année rangées, puis liens calculés avec les pièces
 * rangées. Réponse : des comptes seulement (journal public, règle 11).
 * @param {any} b { an, lignes } @param {{ depot?: any, porte?: () => Promise<any>, maintenant?: () => string }} [o]
 */
export async function rangerBanque(b, { depot = depotSupabase(), porte = porteEcriture, maintenant = () => new Date().toISOString() } = {}) {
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
  await depot.etatEcrire(`base-banque:${an}`, { maj: le, lignes });
  const relu = await depot.etatLire(`base-banque:${an}`);
  if (!relu || !Array.isArray(relu.lignes) || relu.lignes.length !== lignes.length) return { ok: false, erreur: 'base non relue après écriture' };
  /** @type {any} */ let r;
  try { r = await recalculerLiens(depot, an, le, lignes); } catch (e) { return { ok: false, erreur: `banque rangée, liens non calculés : ${String((e && /** @type {any} */ (e).message) || e).slice(0, 80)}` }; }
  return { ok: true, an, lignes: lignes.length, pieces: r.pieces, reliees: r.reliees, sans_lien: r.liens.length - r.reliees };
}

/** contient tous les mots de q @param {string} q @param {any[]} champs */
const contient = (q, champs) => { const t = ` ${champs.map((x) => String(x ?? '')).join(' ').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()}`; return q.split(/\s+/).filter(Boolean).every((m) => t.includes(m)); };

/**
 * Outil chercher_base (lecture seule) : lignes filtrées d'une table, leur nombre, la somme des montants et le temps de calcul.
 * @param {{ table?: string, an?: any, domaine?: string, q?: string, bien?: string, mois?: string, type?: string, theme?: string, max?: any }} a
 * @param {{ depot?: any }} [o]
 */
export async function chercherBase(a = {}, { depot = depotSupabase() } = {}) {
  const t0 = Date.now();
  const table = String(a.table || 'pieces'), an = Number(a.an);
  if (!TABLES.includes(table)) return { erreur: `table inconnue : ${TABLES.join(', ')}` };
  if (!anOk(an)) return { erreur: 'an manquant ou illisible (AAAA)' };
  const domaine = a.domaine ? String(a.domaine) : null;
  if (domaine && !DOMAINES.includes(domaine)) return { erreur: `domaine inconnu : ${DOMAINES.join(', ')}` };
  if (a.mois && !/^\d{4}-\d\d$/.test(String(a.mois))) return { erreur: 'mois illisible (AAAA-MM)' };
  const q = String(a.q || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const max = Math.min(2000, Math.max(1, Number(a.max) || 200));
  const filtre = (/** @type {any} */ x, /** @type {any[]} */ champs, /** @type {string|null} */ date) => (!q || contient(q, champs)) && (!a.bien || x.bien === a.bien)
    && (!a.mois || String(date || '').startsWith(String(a.mois))) && (!a.type || x.type === a.type) && (!a.theme || x.theme === a.theme || x.pcg === a.theme);
  /** @type {any[]} */ let lignes;
  /** @type {Record<string, any>} */ const enPlus = {};
  if (table === 'pieces') {
    const [pieces, liens] = await Promise.all([piecesDeLAnnee(depot, an, domaine), depot.etatLire(`base-liens:${an}`)]);
    const parPiece = new Map((liens && Array.isArray(liens.liens) ? liens.liens : []).map((/** @type {any} */ x) => [x.piece, x]));
    lignes = pieces.filter((p) => filtre(p, [p.vendeur, p.remarque, p.numero, p.nom], p.date)).map((p) => {
      const l = parPiece.get(p.cle);
      return { ...p, reliee: !!(l && l.ligne), ligne_banque: (l && l.ligne) || null, ...(l && l.ligne ? { regle_lien: l.regle } : { raison: l ? l.raison : 'liens pas encore calculés (robot « Classement »)' }) };
    });
  } else if (table === 'banque') {
    const b = await depot.etatLire(`base-banque:${an}`);
    lignes = (b && Array.isArray(b.lignes) ? b.lignes : []).filter((/** @type {any} */ l) => filtre(l, [l.libelle], l.date));
    if (domaine) enPlus.note = 'domaine non appliqué : le journal de banque est rangé par compte (filtrer par type ou bien)';
    if (b && b.maj) enPlus.maj = b.maj;
  } else {
    const [liens, b, pieces] = await Promise.all([depot.etatLire(`base-liens:${an}`), depot.etatLire(`base-banque:${an}`), piecesDeLAnnee(depot, an, domaine)]);
    const lg = new Map((b && Array.isArray(b.lignes) ? b.lignes : []).map((/** @type {any} */ l) => [l.id, l])), pc = new Map(pieces.map((p) => [p.cle, p]));
    lignes = (liens && Array.isArray(liens.liens) ? liens.liens : []).filter((/** @type {any} */ x) => pc.has(x.piece)).map((/** @type {any} */ x) => {
      const p = pc.get(x.piece), l = x.ligne ? lg.get(x.ligne) : null;
      return { ...x, vendeur: p.vendeur, date: p.date, montant: p.montant, montant_verifie: p.montant_verifie, bien: p.bien, type: p.type, theme: p.theme, remarque: p.remarque, ...(p.hors_index ? { hors_index: true } : {}), ...(l ? { date_banque: l.date, libelle: l.libelle, montant_banque: l.montant } : {}) };
    }).filter((/** @type {any} */ x) => filtre(x, [x.vendeur, x.libelle, x.remarque], x.date));
  }
  // pièce au montant non vérifié sur son texte (scan sans texte) : somme à part, et chaque ligne le dit
  const nonVerif = (/** @type {any} */ x) => table !== 'banque' && x.montant_verifie !== true;
  if (table !== 'banque') lignes = lignes.map((x) => (nonVerif(x) && Number.isInteger(x.montant) ? { ...x, verification: NON_VERIFIE } : x));
  const somme = lignes.reduce((s, x) => s + (Number.isInteger(x.montant) && !nonVerif(x) ? x.montant : 0), 0);
  const sommeNV = lignes.reduce((s, x) => s + (Number.isInteger(x.montant) && nonVerif(x) ? x.montant : 0), 0);
  return { table, an, ...(domaine ? { domaine } : {}), nombre: lignes.length, somme: euros(somme), somme_centimes: somme,
    ...(table !== 'banque' ? { somme_non_verifiee: euros(sommeNV), somme_non_verifiee_centimes: sommeNV, nombre_non_verifie: lignes.filter((x) => Number.isInteger(x.montant) && nonVerif(x)).length } : {}),
    ...(table !== 'banque' && lignes.some((x) => x.hors_index) ? { hors_index: lignes.filter((x) => x.hors_index).length } : {}),
    montants: 'centimes signés (pièce : positif = dépense, négatif = avoir ; banque : négatif = débit) ; somme = montants vérifiés sur le texte de la pièce seulement',
    ...enPlus, ...(lignes.length > max ? { coupe: `liste coupée à ${max} lignes (somme et nombre sur toutes)` } : {}), lignes: lignes.slice(0, max), ms: Date.now() - t0 };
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
    const complet = typeof x._texteEntier === 'string' || typeof x.texte_complet === 'string';
    const cle = CLE_TEXTE + String(x.empreinte).toLowerCase();
    try {
      await enFile(cle, async () => {
        const avant = await depot.etatLire(cle);
        if (avant && typeof avant.texte === 'string' && (avant.complet || !complet)) return;
        // secrets masqués AVANT l'écriture (mot de passe imprimé sur un relevé de gérant, code, n° de carte : api/_secret.js)
        const texte = masque(brut.replace(/\u0000/g, ''));
        await depot.etatEcrire(cle, { nom: masque(String(x.nom || '')).slice(0, 200), le, origine: x._texte === true ? 'texte' : 'ocr', complet, texte: texte.slice(0, MAX_TEXTE), tronque: texte.length > MAX_TEXTE, longueur: texte.length });
        gardes++;
      });
    } catch (e) { erreurs.push(String((e && /** @type {any} */ (e).message) || e).slice(0, 80)); }
  }
  return { gardes, ...(erreurs.length ? { erreur: erreurs.join(' ; ') } : {}) };
}
