// Lot 13 (plan de reconstruction, étape 5 ; ordre de Franck : « tout ce qui a été lu une fois est rangé en base, on ne le relit
// jamais ; une question doit répondre en 2 à 3 s, par simple filtre »). Tout est rangé dans qg_etat, écrit seulement par le code
// de l'appli (jamais à la main, règles 5 et 5 bis) :
//   base-pieces:<domaine>:<an>:<id>   pièces lues dans UN fichier OneDrive par Claude (outil noter_pieces) : { fichier, nom, dossier,
//                                     lu_le, empreinte, pieces: [{ rang, type, vendeur, numero, date, montant (centimes signés),
//                                     devise, bien, theme, page, ref_paiement, remarque, preuve, montant_verifie }] }
//   base-pieces-index:<domaine>:<an>  { ids, nb: { id: nombre de pièces }, maj } (paire : rien n'est perdu)
//   texte-piece:<sha256>              texte complet extrait par lire_piece_jointe (MAX_TEXTE caractères au plus, tronque dit)
//   base-banque:<an>                  lignes classées du robot « Classement » (op basebanque de api/compta.js)
//   base-liens:<an>                   liens pièce ↔ ligne (compta/preuves/joindre.js), calculés à chaque op basebanque
// Contrôles de noter_pieces = ceux de noter_fiche_lue (controlerLecture) : empreinte d'une lecture réussie de CE fichier,
// montant écrit dans le texte de la pièce quand il est connu, jamais une fiche classée à la main ni un papier de locataire.
import { depotSupabase } from './_pieces.js';
import { DOMAINES } from './_pieces_taux.js';
import { controlerLecture } from './_compta_pieces_claude.js';
import { montantsDuTexte } from './_verite.js';
import { porteEcriture, enFile } from './_porte.js';
import { joindre } from '../compta/preuves/joindre.js';

export const TYPES_PIECE = ['facture', 'ticket', 'avoir', 'devis', 'appel-fonds', 'avis-impot', 'tableau-pret', 'attestation', 'assurance', 'contrat', 'autre'];
export const MAX_PIECES = 60;
export const MAX_TEXTE = 200000;
export const CLE_TEXTE = 'texte-piece:';
export const TABLES = ['pieces', 'banque', 'liens'];
const SHA = /^[0-9a-f]{64}$/;
const cleBase = (/** @type {string} */ d, /** @type {number} */ an, /** @type {string} */ id) => `base-pieces:${d}:${an}:${id}`;
const cleIndex = (/** @type {string} */ d, /** @type {number} */ an) => `base-pieces-index:${d}:${an}`;
const texteCourt = (/** @type {any} */ x, /** @type {number} */ n) => (x == null || String(x).trim() === '' ? null : String(x).replace(/\s+/g, ' ').trim().slice(0, n));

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
  const devise = p.devise == null || p.devise === '' ? 'EUR' : String(p.devise).toUpperCase();
  if (!/^[A-Z]{3}$/.test(devise)) return { erreur: `${n} : devise illisible (code à 3 lettres)` };
  const bien = p.bien == null || p.bien === '' ? bienDossier : String(p.bien);
  if (bien && !biens.some((b) => b && b.id === bien)) return { erreur: `${n} : bien inconnu : ${bien}` };
  const page = p.page == null || p.page === '' ? null : Number(p.page);
  if (page !== null && !(Number.isInteger(page) && page >= 1 && page <= 10000)) return { erreur: `${n} : page illisible` };
  // montant écrit dans le texte de la pièce : texte connu = obligatoire ; scan = vérifié par le texte OCR gardé s'il y est
  let verifie = false;
  if (montant != null) {
    const connus = lue && lue.texte === true && Array.isArray(lue.montants) && lue.montants.length ? lue.montants : null;
    if (connus && !connus.includes(Math.abs(montant))) return { erreur: `${n} : montant ${euros(montant)} absent du texte de la pièce : relis-la` };
    verifie = !!connus || (!!texte && montantsDuTexte(texte).includes(Math.abs(montant)));
  }
  return { piece: { rang, type: String(p.type), vendeur, numero: texteCourt(p.numero, 60), date, montant, devise, bien: bien || null, theme: texteCourt(p.theme, 60),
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
  if (!idx) return { erreur: 'pièces écrites mais index non relu : réessaie' };
  return { ok: true, domaine, an, id, pieces: pieces.length, montants_verifies: pieces.filter((p) => p.montant_verifie).length, fichiers_dans_la_base: idx.ids.length };
}

/** pièces rangées d'une année, tous domaines ou un seul : [{ cle, domaine, fichier, nom, dossier, ...pièce }] @param {any} depot @param {number} an @param {string|null} [domaine] */
export async function piecesDeLAnnee(depot, an, domaine = null) {
  const ds = domaine ? [domaine] : DOMAINES;
  const idx = await lireGroupe(depot, ds.map((d) => cleIndex(d, an)));
  /** @type {[string, string, string][]} */ const cles = [];
  for (const d of ds) { const x = idx.get(cleIndex(d, an)); for (const id of (x && Array.isArray(x.ids) ? x.ids : [])) cles.push([cleBase(d, an, String(id)), d, String(id)]); }
  const lus = await lireGroupe(depot, cles.map((x) => x[0]));
  /** @type {any[]} */ const out = [];
  for (const [k, d, id] of cles) {
    const g = lus.get(k);
    for (const p of (g && Array.isArray(g.pieces) ? g.pieces : [])) out.push({ cle: `${id}#${p.rang}`, domaine: d, fichier: id, nom: g.nom, dossier: g.dossier, ...p });
  }
  return out;
}

/** une ligne envoyée par le robot, contrôlée @param {any} l */
const ligneOk = (l) => l && typeof l === 'object' && typeof l.id === 'string' && l.id.length > 0 && l.id.length <= 200 && typeof l.compte === 'string'
  && /^\d{4}-\d\d-\d\d$/.test(String(l.date)) && (l.date_achat == null || /^\d{4}-\d\d-\d\d$/.test(String(l.date_achat)))
  && Number.isInteger(l.montant) && typeof l.libelle === 'string' && l.libelle.length <= 500
  && ['regle', 'type', 'pcg', 'bien'].every((k) => l[k] == null || (typeof l[k] === 'string' && l[k].length <= 80));

/**
 * Op basebanque (robot « Classement » seulement) : lignes classées de l'année rangées, puis liens calculés avec les pièces
 * rangées. Réponse : des comptes seulement (journal public, règle 11).
 * @param {any} b { an, lignes } @param {{ depot?: any, maintenant?: () => string }} [o]
 */
export async function rangerBanque(b, { depot = depotSupabase(), maintenant = () => new Date().toISOString() } = {}) {
  const an = Number(b && b.an);
  if (!anOk(an)) return { ok: false, erreur: 'année illisible' };
  const ls = Array.isArray(b && b.lignes) ? b.lignes : null;
  if (!ls || ls.length > 20000) return { ok: false, erreur: 'lignes : tableau attendu (20 000 au plus)' };
  const mauvaise = ls.findIndex((l) => !ligneOk(l));
  if (mauvaise >= 0) return { ok: false, erreur: `ligne ${mauvaise + 1} illisible` };
  const lignes = ls.map((/** @type {any} */ l) => ({ id: l.id, compte: l.compte, date: l.date, ...(l.date_achat ? { date_achat: l.date_achat } : {}), montant: l.montant, libelle: l.libelle,
    regle: l.regle ?? null, type: l.type ?? null, pcg: l.pcg ?? null, bien: l.bien ?? null }));
  const le = maintenant();
  await depot.etatEcrire(`base-banque:${an}`, { maj: le, lignes });
  const pieces = await piecesDeLAnnee(depot, an);
  const liens = joindre(pieces, lignes);
  await depot.etatEcrire(`base-liens:${an}`, { maj: le, liens });
  const relu = await depot.etatLire(`base-banque:${an}`), reluL = await depot.etatLire(`base-liens:${an}`);
  if (!relu || !Array.isArray(relu.lignes) || relu.lignes.length !== lignes.length || !reluL || !Array.isArray(reluL.liens) || reluL.liens.length !== liens.length) return { ok: false, erreur: 'base non relue après écriture' };
  const reliees = liens.filter((x) => x.ligne).length;
  return { ok: true, an, lignes: lignes.length, pieces: pieces.length, reliees, sans_lien: liens.length - reliees };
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
      return { ...x, vendeur: p.vendeur, date: p.date, montant: p.montant, bien: p.bien, type: p.type, theme: p.theme, remarque: p.remarque, ...(l ? { date_banque: l.date, libelle: l.libelle, montant_banque: l.montant } : {}) };
    }).filter((/** @type {any} */ x) => filtre(x, [x.vendeur, x.libelle, x.remarque], x.date));
  }
  const somme = lignes.reduce((s, x) => s + (Number.isInteger(x.montant) ? x.montant : 0), 0);
  return { table, an, ...(domaine ? { domaine } : {}), nombre: lignes.length, somme: euros(somme), somme_centimes: somme, montants: 'centimes signés (pièce : positif = dépense, négatif = avoir ; banque : négatif = débit)',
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
        const texte = brut.replace(/\u0000/g, '');
        await depot.etatEcrire(cle, { nom: String(x.nom || '').slice(0, 200), le, origine: x._texte === true ? 'texte' : 'ocr', complet, texte: texte.slice(0, MAX_TEXTE), tronque: texte.length > MAX_TEXTE, longueur: texte.length });
        gardes++;
      });
    } catch (e) { erreurs.push(String((e && /** @type {any} */ (e).message) || e).slice(0, 80)); }
  }
  return { gardes, ...(erreurs.length ? { erreur: erreurs.join(' ; ') } : {}) };
}
