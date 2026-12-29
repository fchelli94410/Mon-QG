// Lot chelsy-cc-sci-3 (29/12/2026, fiche docs/lancements/LOT-chelsy-cc-sci-3.json, avis avant code M1 à M4) : relevé du compte courant
// de la société chez une SCI (extrait du grand livre de la SCI) : lecture (lireReleveCc, sorte « cc » de pieces-entite.js) et SEULE
// fonction de rapprochement (rapprocherCc), appelée par od-fin.js (quote-part) et journal-entite.js (banque famille 10).
// AUCUNE RÈGLE NOUVELLE : aucun statut ne change, seules des raisons (règle 2 des 8 règles : document ET banque ; le relevé est le
// document, pas le paiement). Rien n'est déduit du libellé : montant, sens (solde progressif imprimé) et date seulement.
// LIMITES ÉCRITES : la dénomination est le premier bloc (avant deux espaces) de la première ligne non vide du texte ; la forme du texte
// « -layout » du vrai relevé n'est pas vérifiée ici (tests sur textes inventés). Élargissement du 29/12/2026 (essai réel) : tête
// « <code du dossier> - <forme> <nom> » : segment après le dernier « - » entouré d'espaces, puis une forme de la LISTE FERMÉE
// od.sci.cc.formes_tete retirée en tête (des deux côtés, au plus une) ; associé : préfixe de la LISTE FERMÉE od.sci.cc.formes_associe
// retiré avant « contient ». Rien d'autre retiré. Fonctions pures.
import { lireGrandLivre, lireEcrituresGrandLivre } from './pieces-entite.js';
import { faitEnregistre, nomAgent, normaliserNom } from './fait-enregistre.js';

const ISO = /^\d{4}-\d\d-\d\d$/;
const dateStricte = (/** @type {unknown} */ d) => typeof d === 'string' && ISO.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
const iso = (/** @type {string} */ s) => { const m = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(s); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };
const jour = (/** @type {string} */ d) => Date.parse(`${d}T12:00:00Z`) / 864e5;

/**
 * Relevé du compte courant chez la SCI : dénomination en tête, période imprimée « du jj/mm/aaaa au jj/mm/aaaa » (une seule, égale à
 * l'exercice), un seul bloc « Compte X » (X = compte réglé), écritures lues par lireEcrituresGrandLivre (sens par le solde progressif),
 * Total lu par lireGrandLivre (jamais relu ici, avis M2) ; Total = somme des lignes au centime, dernier solde progressif = solde du Total.
 * Un contrôle en échec = refus du relevé entier (jamais un total réparé).
 * @param {string} texte @param {{ an: number, compte: string }} reg
 */
export function lireReleveCc(texte, reg) {
  const t = String(texte || ''), refus = /** @type {string[]} */ ([]);
  const L = t.split('\n'), iCompte = L.findIndex((l) => /^\s*Compte\s+[0-9A-Z]{2,12}\b/.test(l));
  const tete = (iCompte < 0 ? L : L.slice(0, iCompte));
  const premiere = tete.find((l) => l.trim()) || '';
  const denomination = premiere.trim().split(/\s{2,}/)[0] || null;
  if (!denomination) refus.push('dénomination non imprimée en tête');
  const periodes = [...new Set(tete.flatMap((l) => [...l.matchAll(/\bdu\s+(\d\d\/\d\d\/\d{4})\s+au\s+(\d\d\/\d\d\/\d{4})/gi)].map((m) => `${iso(m[1])}|${iso(m[2])}`)))];
  const [du, au] = periodes.length === 1 ? periodes[0].split('|') : [null, null];
  if (periodes.length !== 1) refus.push(periodes.length ? 'plusieurs périodes imprimées' : 'période non imprimée');
  else if (du !== `${reg.an}-01-01` || au !== `${reg.an}-12-31`) refus.push(`période imprimée ≠ exercice ${reg.an}`);
  const gl = lireGrandLivre(t), ec = lireEcrituresGrandLivre(t);
  for (const r of gl.refus) refus.push(r.raison);
  for (const r of ec.refus) refus.push(`ligne refusée : ${r.raison}`);
  if (!gl.comptes.length && !gl.refus.length) refus.push('bloc « Compte » ou Total absent');
  if (gl.comptes.length > 1 || new Set(ec.ecritures.map((x) => x.compte)).size > 1) refus.push('un seul compte attendu dans le relevé');
  const c = gl.comptes.length === 1 ? gl.comptes[0] : null;
  if (!reg.compte) refus.push('compte de la SCI non réglé');
  else if (c && c.compte !== String(reg.compte)) refus.push('compte imprimé ≠ compte réglé');
  const es = c ? ec.ecritures.filter((x) => x.compte === c.compte) : [];
  if (c) {
    if (es.reduce((s, x) => s + x.debit, 0) !== c.debit || es.reduce((s, x) => s + x.credit, 0) !== c.credit) refus.push('Total imprimé ≠ somme des lignes');
    else if (!es.length || es[es.length - 1].solde !== c.solde) refus.push('solde du Total ≠ dernier solde progressif imprimé');
  }
  return { denomination, du, au, compte: c ? c.compte : null, lib: c ? String(c.lib || '').replace(/\(\s*Suite\s*\)\s*$/i, '').replace(/\s+/g, ' ').trim() : null,
    total: c ? { debit: c.debit, credit: c.credit, solde: c.solde } : null,
    ecritures: es.map((x) => ({ date: x.date, piece: x.piece, journal: x.journal, libelle: x.libelle, debit: x.debit, credit: x.credit, solde: x.solde, position: x.position })), refus: [...new Set(refus)] };
}

/** liste fermée de formes lue en config : absente = vide ; sinon tableau de textes non vides, normalisés (null si illisible) @param {unknown} l */
const listeFormes = (l) => l === undefined ? [] : Array.isArray(l) && l.every((x) => typeof x === 'string' && normaliserNom(x)) ? l.map((x) => normaliserNom(x)) : null;
/** retire en tête une seule forme de la liste (mots entiers, après normaliserNom) puis rend la forme sans espaces @param {unknown} s @param {string[]} formes */
const sansForme = (s, formes) => { const n = normaliserNom(s), f = formes.find((x) => n.startsWith(`${x} `)); return (f ? n.slice(f.length + 1) : n).replace(/ /g, ''); };
/** dénomination imprimée en tête : segment après le dernier « - » entouré d'espaces (code du dossier du cabinet retiré) @param {unknown} s */
const segmentTete = (s) => String(s ?? '').split(/\s+-\s+/).pop();

const MARQUE = '\u0000';
/** segment « relevé lu » de la raison d'une quote-part : SEULE construction (od-fin.js l'utilise, lireSegmentReleveCc le reconnaît)
 * @param {string} date @param {string} piece */
export function segmentReleveCc(date, piece) {
  return `relevé du compte courant de la société chez la SCI lu : inscription du ${date}, pièce « ${piece} », même montant au centime en sens opposé`;
}
const PIECE = /^[A-Za-z0-9][A-Za-z0-9 ./_-]{0,40}$/;
/** reconnaît un segment rendu par segmentReleveCc : date réelle, pièce sans séparateur, texte reconstruit égal. @param {unknown} seg */
export function lireSegmentReleveCc(seg) {
  if (typeof seg !== 'string') return null;
  const [a, b, c] = segmentReleveCc(MARQUE, MARQUE).split(MARQUE);
  if (!seg.startsWith(a) || !seg.endsWith(c) || seg.length < a.length + b.length + c.length) return null;
  const milieu = seg.slice(a.length, seg.length - c.length), i = milieu.indexOf(b);
  if (i < 0 || milieu.indexOf(b, i + 1) >= 0) return null;
  const date = milieu.slice(0, i), piece = milieu.slice(i + b.length);
  if (!dateStricte(date) || !PIECE.test(piece) || piece !== piece.trim()) return null;
  return segmentReleveCc(date, piece) === seg ? { date, piece } : null;
}
/** raison d'une ligne de banque famille 10 rapprochée du relevé (statut inchangé) @param {string} date @param {string} piece */
export const raisonFamille10Lue = (date, piece) => `mouvement lu au relevé du compte courant chez la SCI (${date}, pièce ${piece}) ; à fournir : convention d'avance en compte courant signée`;
/** segment ajouté à la raison actuelle quand le rapprochement est ambigu */
export const PLUSIEURS_CC = 'plusieurs écritures de même montant au relevé du compte courant chez la SCI';

/**
 * Rapprochement au centime des lignes du journal (candidats) avec les écritures du relevé de LA MÊME SCI. Identité par valeurs LUES
 * (avis M3 : fait pv-sci du PV listé en config pour la SCI, le même que preuvePvSci) : dénomination imprimée = dénomination du fait
 * (nomAgent : normaliserNom puis espaces retirés), libellé du compte imprimé contenant l'associé du fait, SIREN du fait = SIREN de la
 * SCI ; dénominations des SCI de la liste distinctes ; un contrôle manquant ou en échec = relevé refusé, rien rapproché.
 * Candidat : compte = compte courant de la SCI ou un de ses sous-comptes ; sens opposé (débit chez la société = crédit chez la SCI) ;
 * même montant ; date égale (quote-part) ou écart ≤ reglage.ecart_jours jours calendaires (banque ; N illisible : aucune banque).
 * Écritures exclues : journal imprimé dans la liste FERMÉE reglage.journaux_a_nouveau, ou déjà prises (exclues). Ligne datée du premier
 * jour de la période sans journal lu : relevé refusé (« à-nouveau non identifié »). Unicité des deux côtés, sinon « ambigu ».
 * @param {{ an: number, releves: { releves: any[], a_prouver?: string[] } | null, sci: any[], pvSci: { cle: string, valeur: any }[], entite: string, maintenant: Date,
 *   reglage: { ecart_jours?: any, journaux_a_nouveau?: any, formes_tete?: any, formes_associe?: any } | null, candidats: { cle: string, sorte: 'qp' | 'banque', compte: string, date: string, debit: number, credit: number }[], exclues?: string[] }} e
 * @returns {{ releves: Record<string, { etat: 'lu' | 'absent' | 'refuse', raison: string | null }>, resultats: Record<string, { etat: 'lu', date: string, piece: string | null, ecriture: string, montant: number } | { etat: 'ambigu' }>, prises: string[], notes: string[] }}
 */
export function rapprocherCc({ an, releves, sci, pvSci, entite, maintenant, reglage, candidats, exclues = [] }) {
  /** @type {Record<string, any>} */ const etats = {};
  /** @type {Record<string, any>} */ const resultats = {};
  /** @type {string[]} */ const prises = [], notes = [];
  const R = reglage || {}, N = R.ecart_jours;
  const nOk = Number.isInteger(N) && N >= 0;
  if (!nOk && candidats.some((c) => c.sorte === 'banque')) notes.push('écart de jours du relevé (od.sci.cc.ecart_jours) absent ou illisible : aucune ligne de banque rapprochée');
  const fTete = listeFormes(R.formes_tete), fAssocie = listeFormes(R.formes_associe);
  const an_ = Array.isArray(R.journaux_a_nouveau) && R.journaux_a_nouveau.length && R.journaux_a_nouveau.every((/** @type {any} */ j) => typeof j === 'string' && j) ? new Set(R.journaux_a_nouveau) : null;
  // identité : fait pv-sci du PV listé de chaque SCI
  /** @type {Map<string, any>} */ const pv = new Map();
  for (const s of sci) {
    const liste = s.pv && Array.isArray(s.pv[String(an - 1)]) ? s.pv[String(an - 1)] : [];
    if (liste.length !== 1) { pv.set(s.id, { raison: liste.length ? 'plusieurs PV listés pour l\'exercice' : `aucun PV sur les comptes ${an - 1} listé en config` }); continue; }
    const f = faitEnregistre(pvSci, entite, an - 1, 'pv-sci', liste[0] && liste[0].sha256, maintenant);
    pv.set(s.id, f.raison ? { raison: f.raison } : { v: f.valeurs });
  }
  const formes = [...pv.values()].filter((x) => x.v).map((x) => sansForme(x.v.denomination, fTete || []));
  for (const s of sci) {
    const non = (/** @type {string} */ r) => { etats[s.id] = { etat: 'refuse', raison: `identité de la SCI non contrôlée : ${r}` }; };
    const rel = releves && Array.isArray(releves.releves) ? releves.releves.filter((x) => x && x.sci === s.id) : [];
    if (rel.length !== 1) { etats[s.id] = { etat: 'absent', raison: rel.length ? 'plusieurs relevés rangés' : 'relevé du compte courant chez la SCI non rangé' }; continue; }
    const r = rel[0], p = pv.get(s.id);
    if (!p.v) { non(p.raison); continue; }
    const v = p.v, forme = sansForme(v.denomination, fTete || []);
    if (!forme || formes.filter((x) => x === forme).length > 1) { non('dénominations des SCI de la liste non distinctes (erreur de config)'); continue; }
    if (!s.siren || String(v.siren ?? '').replace(/\s/g, '') !== String(s.siren)) { non('SIREN du PV ≠ SIREN de la SCI'); continue; }
    if (!fTete || !fAssocie) { non('liste fermée de formes illisible (od.sci.cc.formes_tete, od.sci.cc.formes_associe)'); continue; }
    const nomPv = sansForme(v.denomination, fTete), associe = sansForme(v.associe, fAssocie);
    if (!nomPv || sansForme(segmentTete(r.denomination), fTete) !== nomPv) { non('dénomination imprimée ≠ dénomination du PV'); continue; }
    if (!associe || !nomAgent(r.lib).includes(associe)) { non('libellé du compte sans le nom de l\'associé du PV'); continue; }
    if (r.au !== `${an}-12-31` || r.du !== `${an}-01-01`) { etats[s.id] = { etat: 'refuse', raison: 'période du relevé ≠ exercice' }; continue; }
    if (!an_) { etats[s.id] = { etat: 'refuse', raison: 'journaux d\'à-nouveau non réglés (od.sci.cc.journaux_a_nouveau)' }; continue; }
    const ecritures = Array.isArray(r.ecritures) ? r.ecritures : [];
    if (ecritures.some((/** @type {any} */ x) => x.date === r.du && !x.journal)) { etats[s.id] = { etat: 'refuse', raison: 'à-nouveau non identifié (journal illisible sur une ligne du premier jour)' }; continue; }
    etats[s.id] = { etat: 'lu', raison: null };
    const comptes = new Set([s.compte_courant, ...Object.values(s.sous_comptes || {})].filter(Boolean).map(String));
    const libres = ecritures.filter((/** @type {any} */ x) => !an_.has(String(x.journal)) && !exclues.includes(x.fait));
    const cs = candidats.filter((c) => comptes.has(String(c.compte)) && (c.sorte === 'qp' || nOk));
    const ok = (/** @type {any} */ c, /** @type {any} */ x) => ((c.debit > 0 && x.credit === c.debit) || (c.credit > 0 && x.debit === c.credit))
      && dateStricte(c.date) && Math.abs(jour(c.date) - jour(x.date)) <= (c.sorte === 'qp' ? 0 : N);
    /** @type {Map<any, any[]>} */ const parCand = new Map(cs.map((c) => [c, libres.filter((/** @type {any} */ x) => ok(c, x))]));
    for (const [c, xs] of parCand) {
      if (!xs.length) continue;
      const x = xs[0], autres = cs.filter((d) => d !== c && /** @type {any[]} */ (parCand.get(d)).includes(x));
      if (xs.length > 1 || autres.length) { resultats[c.cle] = { etat: 'ambigu' }; continue; }
      resultats[c.cle] = { etat: 'lu', date: x.date, piece: x.piece || null, ecriture: x.fait, montant: c.debit > 0 ? x.credit : x.debit }; // montant LU de l'écriture du relevé (lot chelsy-qp-prouve-1)
      prises.push(x.fait);
    }
  }
  return { releves: etats, resultats, prises, notes };
}
