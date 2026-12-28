// Lot chelsy-don-fait (27/12/2026, fiche docs/lancements/LOT-chelsy-don-fait.json v3, avis avant code « pro » ; règle d'année du don
// de config (od.don.regle_annee) jugée « pro » par un expert-comptable dans config/decisions-compta.json) : le don d'une entité lu
// par DEUX agents (fait « enregistre:<e>:<an>:recu-don:<empreinte> », compta/faits/fait-enregistre.js) remplace la fiche remplie par
// IA. L'OD du don (charge / dette au compte de tiers, auxiliaire du don) passe « prouve » seulement si TOUT tient :
//   - un seul reçu de l'exercice (faits + fiches IA d'autres fichiers), fait revalidé (deux agents distincts, accord, champs), clé et
//     date de versement du même exercice, montant en centimes entiers > 0 ;
//   - règle d'année « pro » ; reste_a_prouver vide, ou clos par l'empreinte EXACTE de son texte listée en config (reste_clos) vers une
//     règle « pro » ;
//   - donateur égal (normaliserNom, jamais « contient ») à un nom de la liste fermée od.don.donateurs, lu par référence de config ;
//   - reçu signé, art. 238 bis, versement par chèque ;
//   - fichier du reçu sous la racine (fiche qg_pieces), date de modification égale (instants, Date.parse) à celle de sa lecture
//     (piece_lue:<empreinte>.fichiers[id]) ; fiche et fait d'accord (montant, date) ;
//   - un seul débit de chèque (motif ANCRÉ de config) du même montant au centime, lignes non annulées de N et lignes du 1er trimestre
//     de N+1 (version du lecteur en vigueur), daté du jour du reçu ou après ; relevés rangés sans trou du lendemain du reçu au 31/03 de
//     N+1 sur CHAQUE compte qui peut tirer un chèque (config od.don.comptes_cheques, absente ou vide = tous les comptes de l'entité) et
//     sur celui du débit ; aucun crédit du même montant après lui sur le même compte ; aucune autre fiche ni autre dette au compte de
//     tiers du même montant ; débit de N : ligne classée au compte de tiers, non reliée, sans autre auxiliaire ;
//   - exercice au moins égal à la première année (premiere_annee) de la règle d'année.
// Sinon « a-prouver » avec la raison exacte de la fiche (RAISONS_DON) ; l'OD reste passée dès que le montant et la date sont lus.
// LIMITES ÉCRITES (champ limite) : date de remise du chèque = date imprimée par l'organisme ; un chèque n'imprime pas son bénéficiaire ; un
// rejet après le 31/03 de N+1 n'est pas vu ; chèques cherchés seulement sur les comptes de od.don.comptes_cheques ; donateur lu dans la
// config désignée par od.don.donateurs (absent : à prouver).
// Fonctions pures ; aucun nom ni montant réel ici : les noms viennent de la base et de config.
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { faitEnregistre, lireCle, normaliserNom } from './fait-enregistre.js';

const req = createRequire(import.meta.url);
/** règles comptables jugées (lecture seule) */
export const CHOIX_CONFIG = req('../../config/decisions-compta.json').choix;
/** taille des lectures du serveur : une réponse de cette taille = lecture partielle */
export const LIMITES_DON = { suivants: 1000, fiches: 2000, releves: 1000 };

export const RAISONS_DON = {
  /** @param {string} regle */
  prouve: (regle) => `reçu lu par deux agents (image), montant recoupé au centime par un seul débit de chèque de la banque ; année = date du versement imprimée sur le reçu (règle ${regle})`,
  /** @param {string} regle */
  annee: (regle) => `année du don non tranchée : règle ${regle} absente ou non « pro »`,
  /** @param {string} t */
  reste: (t) => `le fait garde un point à prouver non clos par une règle : ${t}`,
  DONATEUR: 'donateur du reçu différent des noms de config od.don.donateurs',
  CHAMPS: 'reçu non signé, sans art. 238 bis, ou mode autre que chèque',
  FICHIER: 'fichier du reçu introuvable sous la racine, ou changé depuis la lecture (date de modification différente)',
  DESACCORD: 'fait et fiche du même fichier en désaccord (montant ou date)',
  PLUSIEURS: 'plusieurs reçus de l\'exercice : un par un à relier',
  BANQUE_0: 'paiement non vu en banque (aucun débit de chèque du même montant jusqu\'au 31/03 de N+1)',
  /** @param {number} n */
  banqueN: (n) => `${n} débits de chèque du même montant : lequel paie le don n'est pas prouvé`,
  AVANT: 'chèque débité avant la date du versement imprimée',
  REJET: 'un crédit du même montant suit le débit sur le même compte (rejet ou annulation possible)',
  AUTRE: 'une autre pièce ou dette de l\'entité porte le même montant (fiche de N-1, N ou N+1, ou crédit 401 d\'un autre tiers : à-nouveau, hors journal, attendue) : le chèque peut la payer',
  PLAFOND: 'lecture incomplète (plafond de lignes, de fiches ou de faits atteint)',
  /** @param {string} r */
  fait: (r) => `fait refusé à la lecture : ${r}`,
  COUVERTURE: 'relevés de la banque non rangés sur toute la période du débit au 31/03 de N+1 (version du lecteur en vigueur) : rejet ou second chèque non vérifiable'
};
/** papier qui manque, par cas */
const PAPIERS = /** @type {Record<string, string>} */ ({
  'plusieurs-recus': 'un reçu fiscal par don, relié un par un',
  'fait-refuse': 'reçu fiscal du don relu par deux agents (signé, art. 238 bis, versement par chèque)',
  donateur: 'reçu au nom de l\'entité',
  annee: 'règle de l\'année du don jugée « pro » par un expert-comptable',
  reste: 'pièce qui clôt le point à prouver du fait',
  fichier: 'reçu rangé sous la racine de l\'entité, relu après sa dernière modification',
  desaccord: 'fiche du reçu égale au reçu lu (montant et date)',
  'banque-0': 'relevé de banque montrant le débit du chèque',
  'banque-n': 'copie ou talon du chèque reliant un seul débit au don',
  'banque-avant': 'relevé ou reçu expliquant un débit avant la date du versement',
  'banque-rejet': 'relevé montrant que le chèque n\'a pas été rejeté',
  'banque-autre-piece': 'copie ou talon du chèque (bénéficiaire) reliant le débit au don',
  'banque-plafond': 'lecture complète des lignes, fiches et faits',
  'banque-couverture': 'relevés de banque du débit au 31/03 de N+1',
  'fiche-ia': 'reçu fiscal du don lu par deux agents (fait « recu-don »)',
  'aucun-recu': 'reçu fiscal du don de l\'exercice'
});
/** lot chelsy-c1 : même papier quand finirDon (journal-entite.js) fait repasser le don « à prouver » */
export const PAPIERS_DON = PAPIERS;
export const LIMITES_LOT = 'date de remise du chèque = date imprimée par l\'organisme ; chèque sans bénéficiaire imprimé ; rejet après le 31/03 de N+1 non vu ; chèques cherchés seulement sur les comptes de config od.don.comptes_cheques';
/** limite du don : celles du lot, puis d'où vient le nom du donateur (références de config, jamais le nom) @param {any} C */
export function limiteDon(C) {
  const refs = (Array.isArray(C && C.donateurs) ? C.donateurs : []).map((/** @type {any} */ x) => /^([a-z0-9-]+\.json):(.+)$/.exec(String(objet(x) ? x.ref ?? '' : ''))).filter(Boolean)
    .map((/** @type {any} */ m) => `config/${m[1]} (${m[2]})`);
  return `${LIMITES_LOT} ; donateur lu dans ${refs.length ? refs.join(' ou ') : 'aucune config (od.don.donateurs vide)'} ; absent : à prouver (R-DONATEUR)`;
}
const EFFET = { borne_is: 'inchangée (charge réintégrée, CGI art. 238 bis, 8)', reduction: 'non calculée par ce lot (report possible, BOI-BIC-RICI-20-30-30 § 10)', impot_etabli: false };

const vraieDate = (/** @type {any} */ d) => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(`${d}T12:00:00Z`)) && new Date(`${d}T12:00:00Z`).toISOString().slice(0, 10) === d;
const plusJours = (/** @type {string} */ d, /** @type {number} */ n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const sha = (/** @type {string} */ t) => createHash('sha256').update(t, 'utf8').digest('hex');
const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);

/**
 * Valeur de config désignée par « <fichier>.json:<chemin.pointé> » (dossier config/), texte non vide ; sinon null.
 * @param {any} ref @returns {string | null}
 */
export function refConfig(ref) {
  const m = /^([a-z0-9-]+\.json):([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)$/.exec(String(ref ?? ''));
  if (!m) return null;
  let v;
  try { v = req(`../../config/${m[1]}`); } catch { return null; }
  for (const k of m[2].split('.')) v = objet(v) && Object.hasOwn(v, k) ? v[k] : undefined;
  return typeof v === 'string' && v.trim() ? v : null;
}

/** noms normalisés de la liste fermée (références de config seulement, jamais un nom écrit) @param {any} liste @param {(r: any) => string | null} resoudre */
const donateurs = (liste, resoudre) => (Array.isArray(liste) ? liste : []).map((x) => (objet(x) ? resoudre(x.ref) : null)).filter((x) => x !== null).map((x) => normaliserNom(x)).filter(Boolean);

/** chaque jour de [du, au] est dans un relevé du compte @param {any[]} releves @param {string} compte @param {string} du @param {string} au */
function couvert(releves, compte, du, au) {
  const ps = releves.filter((r) => r && r.compte === compte && vraieDate(r.du) && vraieDate(r.au) && r.du <= r.au).sort((a, b) => a.du.localeCompare(b.du));
  let jour = du;
  for (const r of ps) {
    if (r.du > jour) break;
    if (r.au >= jour) jour = plusJours(r.au, 1);
    if (jour > au) return true;
  }
  return jour > au;
}

/**
 * Entrée « don » des statuts sans fait lu (chemin de la fiche remplie par IA, ou aucun reçu) : mêmes champs que le chemin du fait, pour
 * l'écran de validation (lecture seule) ; toujours « à prouver ».
 * @param {{ C: any, raison: string, cas: string, montant?: number | null, date?: string | null, source?: string | null, paye?: any, candidats?: number, choix?: any[] }} e
 */
export function entreeSansFait({ C, raison, cas, montant = null, date = null, source = null, paye = null, candidats = 0, choix = CHOIX_CONFIG }) {
  const regle = String(C.regle_annee || '');
  return { quoi: 'don', statut: 'a-prouver', raison, cas, comptes: [String(C.charge), String(C.dette)], montant, date, ecriture: source ? { num: null, source } : null, fait: null,
    banque: paye ? { id: String(paye.id), compte: paye.compte, date: paye.date, montant: paye.montant } : null, banque_candidats: candidats,
    regle: { id: regle, verdict: !!regle && choix.some((c) => c && c.id === regle && c.verdict === 'pro') ? 'pro' : 'en attente' }, reste_a_prouver: null, limite: limiteDon(C),
    effet_impot: { case_330: source ? montant : null, ...EFFET }, piece_manque: { cas, papier: PAPIERS[cas] } };
}

/** fiche remplie par IA d'un reçu de l'exercice (même filtre que le chemin « fiche ») @param {any} f @param {any} C @param {number} an */
export const ficheRecu = (f, C, an) => f && f.type_doc === C.type_doc && String(f.source).startsWith('contenu') && Number.isInteger(f.montant_centimes) && f.date_piece && String(f.date_piece).startsWith(`${an}-`);

/**
 * Don d'une entité tiré du fait lu par deux agents.
 * @param {{ an: number, C: any, entite: string, dons: { faits: { cle: string, valeur: any }[], plafond?: boolean, pieces?: Record<string, any>, releves?: any[], limites?: Partial<typeof LIMITES_DON> },
 *   fiches: any[], lignes: any[], suivants: any[], autres: { compte: string, montant: number }[], contre: (l: any) => string, choix?: any[], resoudre?: (r: any) => string | null, maintenant?: Date, comptes?: string[] }} e
 *   lignes : lignes de banque NON annulées de N (objets du classement) ; suivants : lignes du 1er trimestre de N+1 ; autres : crédits du compte de
 *   tiers déjà connus (à-nouveaux, OD, hors journal, attendus), hors cette OD ; contre : compte de contrepartie d'une ligne de banque ;
 *   comptes : identifiants des comptes de banque de l'entité (couverture quand od.don.comptes_cheques est absente ou vide)
 * @returns {{ od: any[], statut: any, payeEnN: { id: string } | null }}
 */
export function donParFait(e) {
  const { an, C, dons } = e, choix = e.choix || CHOIX_CONFIG, resoudre = e.resoudre || refConfig;
  const L = { ...LIMITES_DON, ...(dons.limites || {}) };
  const regle = String(C.regle_annee || ''), pro = (/** @type {string} */ id) => !!id && choix.some((c) => c && c.id === id && c.verdict === 'pro');
  const faits = (dons.faits || []).filter((x) => x && typeof x.cle === 'string');
  const comptes = [String(C.charge), String(C.dette)];
  /** @type {{ cle: string | null, montant: number | null, date: string | null, id: string | null, reste: string | null, limite: string | null }} */
  const lu = { cle: null, montant: null, date: null, id: null, reste: null, limite: null };
  let banque = /** @type {any} */ (null), candidats = 0;
  // lot chelsy-c1 (77 c) : don « prouve » = date de pièce = date de versement imprimée sur le reçu (fait recu-don lu, égale à la date de la fiche
  // du même fichier) ; « à prouver » (ici, ou repassé « à prouver » par la banque dans finirDon de journal-entite.js) : aucune date de
  // pièce, l'écriture porte la pièce qui manque (pieceManque)
  /** OD du don ; statut et raison sur chaque jambe @param {string} statut @param {string} raison @param {string} cas @param {string | null} [lettrage] @param {string | null} [preuve] */
  const ecriture = (statut, raison, cas, lettrage = null, preuve = null) => {
    if (lu.montant === null || lu.date === null || !lu.date.startsWith(`${an}-`)) return [];
    const id = String(lu.id || (lu.cle || '').split(':').pop());
    const y = { statut, raison, preuve };
    return [{ journal: 'OD', date: lu.date, piece: id, lib: 'Don (reçu fiscal)', source: `don-${id}`, statut, raison, ...(statut !== 'prouve' ? { pieceManque: { cas, papier: PAPIERS[cas] } } : vraieDate(lu.date) ? { pieceDate: lu.date } : {}),
      lignes: [{ compte: String(C.charge), debit: lu.montant, credit: 0, ...y }, { compte: String(C.dette), ...(C.aux ? { aux: String(C.aux) } : {}), debit: 0, credit: lu.montant, ...y, ...(lettrage ? { lettrage } : {}) }] }];
  };
  /** @param {string} statut @param {string} raison @param {string} cas @param {any} [o] */
  const fin = (statut, raison, cas, o = {}) => {
    const od = ecriture(statut, raison, cas, o.lettrage || null, o.preuve || null);
    const reste = lu.reste ? (o.clos ? `${lu.reste} (clos par ${o.clos})` : lu.reste) : null;
    return { od, payeEnN: o.payeEnN || null, statut: {
      quoi: 'don', statut, raison, cas, comptes, montant: lu.montant, date: lu.date, ecriture: od.length ? { num: null, source: od[0].source } : null,
      fait: lu.cle, banque, banque_candidats: candidats, regle: { id: regle, verdict: pro(regle) ? 'pro' : 'en attente' }, reste_a_prouver: reste,
      limite: [lu.limite, limiteDon(C)].filter(Boolean).join(' ; '), effet_impot: { case_330: od.length ? lu.montant : null, ...EFFET },
      ...(statut === 'prouve' ? {} : { piece_manque: { cas, papier: PAPIERS[cas] } }) } };
  };
  const non = (/** @type {string} */ raison, /** @type {string} */ cas) => fin('a-prouver', raison, cas);
  const fiches = Array.isArray(e.fiches) ? e.fiches : [];
  // lecture des faits ou des fiches coupée : rien ne se juge
  if (dons.plafond || (Number.isInteger(C.max_faits) && faits.length >= C.max_faits) || !Number.isInteger(C.max_faits) || fiches.length >= L.fiches) return non(RAISONS_DON.PLAFOND, 'banque-plafond');
  // un seul reçu de l'exercice : faits + fiches IA d'autres fichiers
  const idsFaits = new Set(faits.map((f) => (objet(f.valeur) && objet(f.valeur.fichier) ? String(f.valeur.fichier.id ?? '') : '')).filter(Boolean));
  const autresFiches = fiches.filter((f) => ficheRecu(f, C, an) && !idsFaits.has(String(f.id)));
  if (faits.length + autresFiches.length > 1) return non(RAISONS_DON.PLUSIEURS, 'plusieurs-recus');
  const f = faits[0], v = objet(f.valeur) ? f.valeur : {}, fid = objet(v.fichier) && v.fichier.id !== undefined && v.fichier.id !== null && String(v.fichier.id) !== '' ? String(v.fichier.id) : null;
  const fiche = fid ? fiches.find((x) => x && String(x.id) === fid) || null : null;
  // fait refusé : montant et date de la fiche IA du même fichier s'il y en a une (OD « à prouver »)
  const refuse = (/** @type {string} */ r) => {
    if (fiche && ficheRecu(fiche, C, an)) Object.assign(lu, { montant: fiche.montant_centimes, date: String(fiche.date_piece), id: fid });
    return non(RAISONS_DON.fait(r), 'fait-refuse');
  };
  const k = lireCle(f.cle);
  lu.cle = f.cle;
  if (!k || k.sorte !== 'recu-don' || k.exercice !== an || k.entite !== String(e.entite || '').toLowerCase()) return refuse('clé illisible ou d\'une autre entité');
  const r = faitEnregistre([f], k.entite, an, 'recu-don', k.empreinte, e.maintenant || new Date());
  if (r.raison) return refuse(r.raison);
  const val = /** @type {any} */ (r.valeurs);
  if (!Number.isInteger(val.montant) || val.montant <= 0) return refuse('montant illisible');
  if (!vraieDate(val.date_versement) || !val.date_versement.startsWith(`${an}-`)) return refuse('clé et date discordantes');
  Object.assign(lu, { montant: val.montant, date: val.date_versement, id: fid, reste: typeof v.reste_a_prouver === 'string' && v.reste_a_prouver.trim() ? v.reste_a_prouver : null, limite: r.limite || null });
  // année : règle « pro » ; reste à prouver clos seulement par l'empreinte exacte de son texte, vers une règle « pro »
  const r1 = choix.find((c) => c && c.id === regle), premiere = r1 && /^\d{4}$/.test(String(r1.premiere_annee ?? '')) ? Number(r1.premiere_annee) : NaN;
  if (!pro(regle) || !(an >= premiere)) return non(RAISONS_DON.annee(regle), 'annee'); // exercice avant la première année de la règle : non tranché
  const close = lu.reste ? (objet(C.reste_clos) && Object.hasOwn(C.reste_clos, sha(lu.reste)) ? String(C.reste_clos[sha(lu.reste)]) : null) : null;
  if (lu.reste && !(close && pro(close))) return non(RAISONS_DON.reste(lu.reste), 'reste');
  const o = close ? { clos: close } : {};
  // donateur : liste fermée, égalité stricte après normalisation
  const noms = donateurs(C.donateurs, resoudre), d = normaliserNom(val.donateur);
  if (!noms.includes(d)) return fin('a-prouver', RAISONS_DON.DONATEUR, 'donateur', o);
  if (val.signe !== true || !Array.isArray(val.articles) || !val.articles.includes('238 bis') || val.mode !== 'cheque') return fin('a-prouver', RAISONS_DON.CHAMPS, 'fait-refuse', o);
  // fichier sous la racine, inchangé depuis la lecture (instants comparés, jamais le texte)
  const lus = objet(dons.pieces) ? /** @type {Record<string, any>} */ (dons.pieces)[k.empreinte] : null, quand = /* NaN (date illisible ou absente) n'est égal à rien */ fid && objet(lus) && Object.hasOwn(lus, fid) ? Date.parse(String(lus[fid])) : NaN;
  if (!fiche || !fid || Date.parse(String(fiche.modifie)) !== quand) return fin('a-prouver', RAISONS_DON.FICHIER, 'fichier', o);
  if (fiche.montant_centimes !== lu.montant || String(fiche.date_piece) !== lu.date) return fin('a-prouver', RAISONS_DON.DESACCORD, 'desaccord', o);
  // banque : lignes non annulées de N et 1er trimestre de N+1, motif ancré, même montant au centime
  if (e.suivants.length >= L.suivants || (dons.releves || []).length >= L.releves) return fin('a-prouver', RAISONS_DON.PLAFOND, 'banque-plafond', o);
  let motif;
  try { motif = new RegExp(String(C.libelle || '^$'), 'i'); } catch { motif = /^$/; }
  const fin1T = `${an + 1}-03-31`, m = /** @type {number} */ (lu.montant), date = /** @type {string} */ (lu.date);
  const toutes = [...e.lignes.filter((l) => l && String(l.date).startsWith(`${an}-`)).map((l) => ({ l, n: true })), ...e.suivants.filter((l) => l && l.date >= `${an + 1}-01-01` && l.date <= fin1T).map((l) => ({ l, n: false }))];
  const cand = toutes.filter(({ l }) => l.montant === -m && motif.test(String(l.libelle || '')));
  candidats = cand.length;
  if (!cand.length) return fin('a-prouver', RAISONS_DON.BANQUE_0, 'banque-0', o);
  if (cand.length > 1) return fin('a-prouver', RAISONS_DON.banqueN(cand.length), 'banque-n', o);
  const { l: b, n: enN } = cand[0];
  banque = { id: String(b.id), compte: b.compte, date: b.date, montant: b.montant };
  if (b.date < date) return fin('a-prouver', RAISONS_DON.AVANT, 'banque-avant', o);
  // couverture : du lendemain du reçu au 31/03 de N+1, chaque compte qui peut tirer un chèque (liste fermée de config, sinon tous ceux de
  // l'entité) et celui du débit : un second chèque ou un rejet sur un mois non rangé ne se voit pas
  const cheques = Array.isArray(C.comptes_cheques) && C.comptes_cheques.length ? C.comptes_cheques.map(String) : (e.comptes || []).map(String);
  if (![...new Set([...cheques, String(b.compte)])].every((c) => couvert(dons.releves || [], c, plusJours(date, 1), fin1T))) return fin('a-prouver', RAISONS_DON.COUVERTURE, 'banque-couverture', o);
  if (toutes.some(({ l }) => l !== b && l.compte === b.compte && l.montant === m && l.date >= b.date)) return fin('a-prouver', RAISONS_DON.REJET, 'banque-rejet', o);
  // autre pièce (fiche d'un autre fichier, toute date) ou autre dette au compte de tiers du même montant ; débit de N déjà pris ailleurs
  const autre = fiches.some((x) => x && String(x.id) !== fid && x.montant_centimes === m) || e.autres.some((x) => String(x.compte) === String(C.dette) && x.montant === m)
    || (enN && (e.contre(b) !== String(C.dette) || b.statut === 'reliee' || (b.aux && b.aux !== C.aux)));
  if (autre) return fin('a-prouver', RAISONS_DON.AUTRE, 'banque-autre-piece', o);
  const preuve = `${lu.cle} ligne-banque:${banque.id}`;
  return fin('prouve', RAISONS_DON.prouve(regle), 'prouve', { ...o, preuve, lettrage: enN ? String(lu.id) : null, payeEnN: enN ? { id: banque.id } : null });
}
