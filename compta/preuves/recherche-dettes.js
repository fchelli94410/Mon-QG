// Lot A77g6a-1 (étape 77, 27/12/2026) : preuve que la recherche des dettes au 31/12 est faite (401, 408), sans rien écrire.
// La recherche n'est « close » que si : chaque compte de banque suivi est lu chaque mois jusqu'au seuil ; les deux listes des fichiers
// suivis (exercice et année suivante) existent, sont faites après le seuil et récentes ; tout fichier lisible qui touche la période est
// rangé, et relu s'il a changé depuis ; aucune pièce regardée n'est illisible. Même close, elle ne rend aucune dette « complète ».
// Pur : la lecture est faite par api/_compta_pieces_suivantes.js. Réglages : config/fin-lmnp.json › dettes_cloture.recherche.
// Vie privée : causes et limites ne portent que des nombres, des comptes suivis, des mois, des dates et des identifiants de fichiers.
import { createRequire } from 'node:module';
import { texteDe } from './charges-avance.js';
import { dateOk } from './ligne-fec.js';

const req = createRequire(import.meta.url);
const DC = req('../../config/fin-lmnp.json').dettes_cloture, CFG = DC.recherche;
/** comptes de banque suivis de l'entité, avec leurs dates d'ouverture et de fermeture */
const COMPTES = /** @type {any[]} */ (req('../../config/comptes-suivis.json').comptes || []).filter((c) => (c.entites || []).includes('LMNP')).map((c) => ({ id: c.id, debut: c.debut || null, fin: c.fin || null }));
export const VERSION_RECHERCHE_DETTES = 'recherche-dettes-1';

const plus = (/** @type {string} */ d, /** @type {number} */ n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const instant = (/** @type {any} */ x) => (typeof x === 'string' && Number.isFinite(Date.parse(x)) ? Date.parse(x) : null);
/** mois AAAA-MM de janvier N+1 jusqu'au mois de d @param {number} an @param {string} d */
function moisJusqua(an, d) {
  /** @type {string[]} */ const out = [];
  for (let m = 1; m <= 12; m++) { const k = `${an + 1}-${String(m).padStart(2, '0')}`; if (k > d.slice(0, 7)) break; out.push(k); }
  return out;
}
/** période imprimée en tête du nom (AAAA, AAAA-MM, AAAA-MM-JJ), sinon null @param {any} nom @returns {{ du: string, au: string } | null} */
export function dateDuNom(nom) {
  const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?(?!\d)/.exec(String(nom || ''));
  if (!m) return null;
  const [, a, mo, j] = m;
  if (!mo) return { du: `${a}-01-01`, au: `${a}-12-31` };
  if (Number(mo) < 1 || Number(mo) > 12) return null;
  if (!j) { const fin = new Date(Date.UTC(Number(a), Number(mo), 0)).toISOString().slice(0, 10); return { du: `${a}-${mo}-01`, au: fin }; }
  const d = `${a}-${mo}-${j}`;
  return dateOk(d) ? { du: d, au: d } : null;
}
/** même pièce rangée sous deux années : même empreinte de fichier, montant, date et vendeur @param {any} a @param {any} b */
export const memePiece = (a, b) => !!a.empreinte_fichier && a.empreinte_fichier === b.empreinte_fichier && a.montant === b.montant && a.date === b.date && String(a.vendeur || '') === String(b.vendeur || '');
/** copie d'un fichier sous un autre identifiant : même empreinte de fichier (présente) et même rang @param {any} a @param {any} b */
export const memeCopie = (a, b) => !!a.empreinte_fichier && a.empreinte_fichier === b.empreinte_fichier && a.rang === b.rang;

/**
 * Pièces de l'année suivante gardées pour les dettes : celles qui doublonnent une pièce de l'exercice (même pièce, ou copie du même fichier)
 * sont retirées ; même clé avec une autre pièce = « clé en double entre années », retirée des dettes et dite par la recherche.
 * @param {any[]} pieces pièces de l'exercice @param {any[]} suivantes pièces rangées sous l'année suivante
 * @returns {{ gardees: any[], doubles: any[] }}
 */
export function piecesSuivantesUtiles(pieces, suivantes) {
  const n = (pieces || []).filter((p) => p && p.domaine === 'lmnp'), parCle = new Map(n.map((p) => [p.cle, p]));
  /** @type {any[]} */ const gardees = [], doubles = [];
  for (const q of suivantes || []) {
    if (!q || q.domaine !== 'lmnp') continue;
    const meme = parCle.get(q.cle);
    if (meme) { if (!memePiece(meme, q)) doubles.push(q); continue; }
    if (n.some((p) => memeCopie(p, q))) continue;
    gardees.push(q);
  }
  return { gardees, doubles };
}

/** nombre de pièces par fichier, dans son année de rangement @param {any[]} ps */
const nbParFichier = (ps) => { /** @type {Map<string, number>} */ const m = new Map(); for (const p of ps) m.set(String(p.fichier), (m.get(String(p.fichier)) || 0) + 1); return m; };

/**
 * @param {{ an: number, maintenant: string, suivantes: any[] | null, listes: Record<string, any> | null, ranges: Record<string, any> | null,
 *   pieces: any[], piecesSuivantes: any[] | null, textes: Map<string, any> | null, dossiers: Record<string, string[]>, lisible: (nom: string) => boolean, comptes?: any[], fenetre?: string,
 *   locataire: (f: any) => boolean, erreur?: string | null }} e
 *   comptes : comptes suivis de l'entité { id, debut, fin } ; suivantes : lignes de banque de N+1 { compte, date } ; listes : { [année]: { valeur, maj } | null } ;
 *   ranges : { [année]: fichiers rangés (clés base-pieces) | null } ; pieces / piecesSuivantes : pièces rangées sous N / N+1 ; textes : textes gardés par empreinte ;
 *   dossiers : { [année]: dossiers annuels de cette année } ; erreur : panne de la lecture (cause dite)
 */
export function rechercheDettes({ an, maintenant, comptes = COMPTES, suivantes, listes, ranges, pieces, piecesSuivantes, textes, dossiers, lisible, locataire, erreur = null, fenetre = CFG.fenetre_banque }) {
  const fin = `${an}-12-31`, debut = `${an}-01-01`, seuil = plus(fin, DC.delai_facture + DC.recul), jour = String(maintenant).slice(0, 10), max = CFG.cles_max;
  /** @type {any[]} */ const causes = [];
  const dire = (/** @type {string} */ code, /** @type {any} */ x = {}) => {
    const { cles, ...reste } = x;
    causes.push({ code, texte: CFG.causes[code], ...reste, ...(Array.isArray(cles) ? { cles: cles.slice(0, max), ...(cles.length > max ? { cles_en_plus: cles.length - max } : {}) } : {}) });
  };
  if (erreur) dire('pieces-suivantes-non-lues', { detail: erreur });
  if (jour < seuil) dire('seuil-pas-passe', { detail: seuil });
  if (seuil > `${an + 1}-${fenetre}`) dire('seuil-apres-fenetre', { detail: `${an + 1}-${fenetre}` });

  // banque : chaque compte suivi attendu, une ligne par mois de janvier jusqu'à min(fin, seuil), lu jusqu'au seuil s'il est ouvert au seuil
  /** @type {Record<string, any>} */ const banque = {};
  if (!Array.isArray(suivantes)) dire('banque-non-lue');
  else {
    for (const c of comptes || []) {
      if (!c || typeof c.id !== 'string') continue;
      if ((c.fin && c.fin < `${an + 1}-01-01`) || (c.debut && c.debut > seuil)) continue;
      const ouvert = !c.fin || c.fin >= seuil, jusqua = ouvert ? seuil : c.fin;
      const ls = suivantes.filter((l) => l && l.compte === c.id && dateOk(l.date) && l.date > fin), dates = new Set(ls.map((l) => String(l.date).slice(0, 7)));
      const lu = ls.reduce((m, l) => (l.date > m ? l.date : m), ''), sans = moisJusqua(an, jusqua).filter((m) => !dates.has(m));
      banque[c.id] = { lu_jusquau: lu || null, mois_sans_ligne: sans };
      if (ouvert && lu < seuil) dire('banque-lue-trop-tot', { detail: `${c.id} : ${lu || 'aucune ligne'}` });
      for (const m of sans) dire('banque-mois-sans-ligne', { detail: `${c.id} : ${m}` });
    }
  }

  // listes des fichiers suivis de l'exercice et de l'année suivante
  const annees = [an, an + 1], dansAnnuel = (/** @type {any} */ f, /** @type {number} */ a) => (dossiers[String(a)] || []).some((d) => f.dossier === d || String(f.dossier || '').startsWith(`${d}/`));
  /** @type {Map<string, any>} */ const fichiers = new Map(); /** @type {Record<string, string | null>} */ const listesDu = {};
  for (const a of annees) {
    const l = listes ? listes[String(a)] : null;
    listesDu[String(a)] = l && typeof l.maj === 'string' ? l.maj : null;
    if (!l) { dire('liste-absente', { detail: String(a) }); continue; }
    const fs = objet(l.valeur) && Array.isArray(l.valeur.fichiers) ? l.valeur.fichiers : null;
    if (!fs || !fs.every((f) => objet(f) && typeof f.id === 'string' && typeof f.nom === 'string' && typeof f.dossier === 'string')) { dire('liste-illisible', { detail: String(a) }); continue; }
    if (!fs.length) { dire('liste-vide', { detail: String(a) }); continue; }
    if (!fs.some((f) => dansAnnuel(f, a))) dire('liste-sans-dossier-annuel', { detail: String(a) });
    const maj = instant(l.maj);
    if (maj === null || new Date(maj).toISOString().slice(0, 10) < seuil) dire('liste-avant-seuil', { detail: `${a} : ${l.maj || 'sans date'}` });
    else if ((Date.parse(`${jour}T12:00:00Z`) - maj) / 864e5 > CFG.liste_jours) dire('liste-trop-vieille', { detail: `${a} : ${String(l.maj).slice(0, 10)}` });
    for (const f of fs) {
      const vu = fichiers.get(f.id), m = instant(f.modifie);
      if (!vu) fichiers.set(f.id, { ...f, m, sansDate: m === null }); // date de modification la plus récente gardée ; une absente = à relire
      else fichiers.set(f.id, { ...vu, m: m !== null && (vu.m === null || m > vu.m) ? m : vu.m, sansDate: vu.sansDate || m === null });
    }
  }

  // fichiers rangés (clés base-pieces) des deux années
  /** @type {Map<string, any>} */ const rangesPar = new Map();
  for (const a of annees) {
    const r = ranges ? ranges[String(a)] : null;
    if (r == null) { dire('cles-rangees-non-lues', { detail: String(a) }); continue; }
    if (!Array.isArray(r) || !r.every((g) => objet(g) && g.fichier != null && Array.isArray(g.pieces))) { dire('cles-rangees-illisibles', { detail: String(a) }); continue; }
    for (const g of r) rangesPar.set(String(g.fichier), g);
  }

  // inventaire : chaque fichier listé, rangé ou à ranger
  const inv = { a_ranger: /** @type {string[]} */ ([]), a_relire: /** @type {string[]} */ ([]), illisibles: /** @type {string[]} */ ([]), sans_piece: 0, apres_seuil: 0, avant_exercice: 0, locataires: 0, formats: 0 };
  for (const [id, f] of [...fichiers.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    if (locataire(f)) { inv.locataires += 1; continue; }
    const g = rangesPar.get(id);
    if (g) {
      const lu = instant(g.lu_le);
      if (f.sansDate || f.m === null || lu === null || f.m > lu) inv.a_relire.push(id);
      if (Array.isArray(g.pieces) && !g.pieces.length) {
        inv.sans_piece += 1;
        if (texteDe({}, textes ? textes.get(String(g.empreinte || '').toLowerCase()) : null, 1).texte === null) inv.illisibles.push(id);
      }
      continue;
    }
    if (!lisible(String(f.nom || ''))) { inv.formats += 1; continue; }
    const d = dateDuNom(f.nom);
    if (dansAnnuel(f, an) || !d || (d.du <= seuil && d.au >= debut)) inv.a_ranger.push(id);
    else if (d.du > seuil) inv.apres_seuil += 1;
    else inv.avant_exercice += 1;
  }
  if (inv.a_ranger.length) dire('fichiers-a-ranger', { nombre: inv.a_ranger.length, cles: inv.a_ranger });
  if (inv.a_relire.length) dire('fichiers-a-relire', { nombre: inv.a_relire.length, cles: inv.a_relire });
  if (inv.illisibles.length) dire('fichiers-illisibles', { nombre: inv.illisibles.length, cles: inv.illisibles });

  // pièces regardées : types suivis, domaine lmnp, datées après le 31/12 et au plus tard au seuil ; date non lue : illisible
  const n = (pieces || []).filter((p) => p && p.domaine === 'lmnp'), { gardees, doubles } = piecesSuivantesUtiles(n, piecesSuivantes || []);
  if (doubles.length) dire('cle-en-double-entre-annees', { nombre: doubles.length, cles: doubles.map((p) => p.cle) });
  const nbN = nbParFichier(n), nbS = nbParFichier((piecesSuivantes || []).filter((p) => p && p.domaine === 'lmnp'));
  let regardees = 0; /** @type {Record<string, string[]>} */ const illisibles = {};
  for (const [p, nb] of [...n.map((p) => [p, nbN]), ...gardees.map((p) => [p, nbS])]) {
    if (!DC.types_suivants.includes(p.type)) continue;
    /** @type {string | null} */ let cause = null;
    if (!dateOk(p.date)) cause = DC.raisons.date;
    else if (p.date <= fin || p.date > seuil) continue;
    else {
      regardees += 1;
      const t = texteDe(p, textes ? textes.get(String(p.empreinte_fichier)) : null, /** @type {Map<string, number>} */ (nb).get(String(p.fichier)) || 1);
      if (t.texte === null) cause = /** @type {string} */ (t.raison);
    }
    if (cause) (illisibles[cause] = illisibles[cause] || []).push(p.cle);
  }
  for (const [cause, cles] of Object.entries(illisibles).sort(([a], [b]) => (a < b ? -1 : 1))) dire('pieces-illisibles', { nombre: cles.length, detail: cause, cles });

  const L = CFG.limites, limites = [...['apres_seuil', 'avant_exercice', 'locataires', 'formats', 'sans_piece'].filter((k) => /** @type {any} */ (inv)[k]).map((k) => `${L[k]} : ${/** @type {any} */ (inv)[k]}`), ...L.fixes];
  return { version: VERSION_RECHERCHE_DETTES, an, seuil, calcule_le: jour, close: causes.length === 0, causes, banque,
    pieces: { regardees, illisibles: Object.values(illisibles).reduce((t, x) => t + x.length, 0) },
    inventaire: { fichiers: fichiers.size, a_ranger: inv.a_ranger.length, a_relire: inv.a_relire.length, illisibles: inv.illisibles.length, sans_piece: inv.sans_piece, apres_seuil: inv.apres_seuil, avant_exercice: inv.avant_exercice, locataires: inv.locataires, formats_non_lus: inv.formats, listes_du: listesDu },
    limites };
}

/** empreintes de textes à lire pour la recherche et le 408 : pièces de N+1 des types suivis datées au plus tard le 31/12/N+1 (ou sans date),
 * pièces de N datées après la clôture, fichiers rangés sans pièce @param {number} an @param {any[]} pieces @param {any} suite */
export function empreintesDeLaRecherche(an, pieces, suite) {
  const fin = `${an}-12-31`, out = new Set();
  for (const p of [...(pieces || []), ...((suite && suite.pieces) || [])]) if (p && p.domaine === 'lmnp' && DC.types_suivants.includes(p.type) && p.empreinte_fichier && (!dateOk(p.date) || (p.date > fin && p.date <= `${an + 1}-12-31`))) out.add(String(p.empreinte_fichier));
  for (const r of Object.values((suite && suite.ranges) || {})) for (const g of Array.isArray(r) ? r : []) if (g && Array.isArray(g.pieces) && !g.pieces.length && g.empreinte) out.add(String(g.empreinte).toLowerCase());
  return [...out].sort();
}
/** recherche impossible : une seule cause @param {string} code @param {string} [detail] */
export const rechercheImpossible = (code, detail) => ({ version: VERSION_RECHERCHE_DETTES, close: false, causes: [{ code, texte: CFG.causes[code], ...(detail ? { detail } : {}) }] });

/** appel de la fin d'année (fin-lmnp.js) : lecture absente = « preuve absente » ; panne du calcul = { erreur } @param {any} e entrées de rechercheDettes, ou null */
export function rechercheDettesSur(e) {
  if (!e) return rechercheImpossible('preuve-absente');
  try { return rechercheDettes(e); } catch (x) { return { version: VERSION_RECHERCHE_DETTES, close: false, erreur: `recherche des dettes en panne : ${String((x && /** @type {any} */ (x).message) || 'sans message').slice(0, 120)}` }; }
}
