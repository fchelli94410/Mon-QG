// Lot A77g6a-1 (étape 77, 27/12/2026) : preuve que la recherche des dettes au 31/12 est faite (401, 408), sans rien écrire.
// La recherche n'est « close » que si : chaque compte de banque suivi est lu chaque mois jusqu'au seuil ; les deux listes des fichiers
// suivis (exercice et année suivante) existent, sont faites après le seuil et récentes ; tout fichier lisible qui touche la période est
// rangé, et relu s'il a changé depuis ; aucune pièce regardée n'est illisible. Même close, elle ne rend aucune dette « complète ».
// Pur : la lecture est faite par api/_compta_pieces_suivantes.js. Réglages : config/fin-lmnp.json › dettes_cloture.recherche.
// Vie privée : causes et limites ne portent que des nombres, des comptes suivis, des mois, des dates et des identifiants de fichiers.
import { createRequire } from 'node:module';
import { texteDe } from './charges-avance.js';
import { dateOk } from './ligne-fec.js';
import { IDS_SOCIETES } from '../../api/_config.js';

const req = createRequire(import.meta.url);
const DC = req('../../config/fin-lmnp.json').dettes_cloture, CFG = DC.recherche;
/** comptes de banque suivis de l'entité, avec leurs dates d'ouverture et de fermeture (lot A77g6a-4 : rendus tels quels, contrôlés au calcul) */
const COMPTES = /** @type {any[]} */ (req('../../config/comptes-suivis.json').comptes || []).filter((c) => c && (c.entites || []).includes('LMNP')).map((c) => ({ id: c.id, debut: c.debut ?? null, fin: c.fin ?? null }));
export const VERSION_RECHERCHE_DETTES = 'recherche-dettes-2';
/** types de pièce de l'appli (copie de api/_compta_base.js › TYPES_PIECE, égalité tenue par un test) et liste fermée des domaines
 * (même définition que api/_pieces_taux.js › DOMAINES) : lus sans charger la base */
export const TYPES_PIECE = /** @type {string[]} */ (CFG.types_piece);
export const DOMAINES = ['lmnp', ...IDS_SOCIETES, 'perso'];
/** domaine du préfixe des clés lues (base-pieces:lmnp:…) */
const PREFIXE = 'lmnp';
/** champs posés par la lecture à partir de la clé : une pièce rangée qui les porte elle-même est illisible (lot A77g6a-4, cas 57) */
const CHAMPS_DE_CLE = ['cle', 'fichier', 'nom', 'dossier'];

const plus = (/** @type {string} */ d, /** @type {number} */ n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const ISO = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})$/;
/** instant ISO daté strict (jamais « 1/5/2027 »), sinon null @param {any} x */
export const instantIso = (x) => { const m = typeof x === 'string' ? ISO.exec(x) : null; return m && dateOk(m[1]) && Number.isFinite(Date.parse(x)) ? Date.parse(x) : null; };
const entierPositif = (/** @type {any} */ x) => Number.isSafeInteger(x) && x > 0;
/** dossier en forme normalisée : barres finales et doubles retirées, casse ignorée (cas 60) @param {any} d */
const normal = (d) => String(d).replace(/\/+/g, '/').replace(/\/$/, '').toLowerCase();
/** mois AAAA-MM de janvier N+1 jusqu'au mois de d @param {number} an @param {string} d */
function moisJusqua(an, d) {
  /** @type {string[]} */ const out = [];
  for (let m = 1; m <= 12; m++) { const k = `${an + 1}-${String(m).padStart(2, '0')}`; if (k > d.slice(0, 7)) break; out.push(k); }
  return out;
}
/** période imprimée en tête du nom (AAAA, AAAA-MM, AAAA-MM-JJ), sinon null ; année hors de [min, max] = sans date (cas 66)
 * @param {any} nom @param {{ min?: number, max?: number }} [b] @returns {{ du: string, au: string } | null} */
export function dateDuNom(nom, { min = -Infinity, max = Infinity } = {}) {
  const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?(?!\d)/.exec(String(nom || ''));
  if (!m) return null;
  const [, a, mo, j] = m;
  if (Number(a) < min || Number(a) > max) return null;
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
/** copie identique : même type, date, montant et vendeur (lot A77g6a-4, cas 62) @param {any} a @param {any} b */
const copieIdentique = (a, b) => memeCopie(a, b) && a.type === b.type && a.date === b.date && a.montant === b.montant && String(a.vendeur || '') === String(b.vendeur || '');

/**
 * Pièces de l'année suivante gardées pour les dettes : celles qui doublonnent une pièce de l'exercice (même pièce, ou copie identique du même
 * fichier) sont retirées ; même clé avec une autre pièce = « clé en double entre années » ; copie du même fichier (même empreinte, même rang)
 * sous un autre identifiant avec une autre pièce = « copie différente » ; ces deux-là sont retirées des dettes et dites par la recherche.
 * @param {any[]} pieces pièces de l'exercice @param {any[]} suivantes pièces rangées sous l'année suivante
 * @returns {{ gardees: any[], doubles: any[], copies: any[] }}
 */
export function piecesSuivantesUtiles(pieces, suivantes) {
  const n = (pieces || []).filter((p) => p && p.domaine === 'lmnp'), parCle = new Map(n.map((p) => [p.cle, p]));
  /** @type {any[]} */ const gardees = [], doubles = [], copies = [];
  for (const q of suivantes || []) {
    if (!q || q.domaine !== 'lmnp') continue;
    const meme = parCle.get(q.cle);
    if (meme) { if (!memePiece(meme, q)) doubles.push(q); continue; }
    const cs = n.filter((p) => memeCopie(p, q));
    if (cs.length) { if (!cs.some((p) => copieIdentique(p, q))) copies.push(q); continue; }
    gardees.push(q);
  }
  return { gardees, doubles, copies };
}

/** réglages de la recherche lisibles, sinon null (cas 53, 59) @param {any} rg */
function reglagesLus(rg) {
  const t = rg.types_suivants;
  const ok = typeof rg.fenetre_banque === 'string' && /^\d{2}-\d{2}$/.test(rg.fenetre_banque) && dateOk(`2000-${rg.fenetre_banque}`)
    && Array.isArray(t) && t.length > 0 && t.every((x) => TYPES_PIECE.includes(x))
    && ['liste_jours', 'cles_max', 'delai_facture', 'recul'].every((k) => entierPositif(rg[k])) && Number.isSafeInteger(rg.an_min);
  return ok ? rg : null;
}
/** comptes suivis lisibles : tableau non vide d'objets { id texte non vide, debut et fin nulles ou datées } (cas 44) @param {any} cs */
const comptesLus = (cs) => Array.isArray(cs) && cs.length > 0 && cs.every((c) => objet(c) && typeof c.id === 'string' && c.id.trim() !== '' && [c.debut, c.fin].every((d) => d == null || dateOk(d)));
/** dossiers annuels lisibles : tableau non vide de textes non vides (cas 49) @param {any} ds */
const dossiersLus = (ds) => Array.isArray(ds) && ds.length > 0 && ds.every((d) => typeof d === 'string' && d.trim() !== '' && normal(d) !== '');
/** pièce d'un fichier rangé lisible : objet, sans champ posé par la clé, type de la liste de l'appli, domaine absent ou de la liste fermée, rang entier (cas 40, 46, 48, 57)
 * @param {any} p */
const pieceRangeeLue = (p) => objet(p) && !CHAMPS_DE_CLE.some((k) => k in p) && TYPES_PIECE.includes(p.type) && (p.domaine === undefined || (typeof p.domaine === 'string' && DOMAINES.includes(p.domaine)))
  && Number.isSafeInteger(p.rang) && p.rang >= 1;

/**
 * @param {{ an: number, maintenant: string, suivantes: any[] | null, listes: Record<string, any> | null, ranges: Record<string, any> | null,
 *   pieces: any[], piecesSuivantes: any[] | null, textes: Map<string, any> | null, dossiers: Record<string, any>, lisible: (nom: string) => boolean, comptes?: any, fenetre?: string,
 *   reglages?: any, releves?: any, locataire: (f: any) => boolean, erreur?: string | null }} e
 *   comptes : comptes suivis de l'entité { id, debut, fin } ; suivantes : lignes de banque de N+1 { compte, date } ; listes : { [année]: { valeur, maj } | null } ;
 *   ranges : { [année]: fichiers rangés (clés base-pieces) | null } ; pieces / piecesSuivantes : pièces rangées sous N / N+1 ; textes : textes gardés par empreinte ;
 *   dossiers : { [année]: dossiers annuels de cette année } ; releves : valeur du jeu « releves » de N+1 (null = absent) ; reglages : réglages (tests) ;
 *   erreur : panne de la lecture (cause dite)
 */
export function rechercheDettes({ an, maintenant, comptes = COMPTES, suivantes, listes, ranges, pieces, piecesSuivantes, textes, dossiers, lisible, locataire, erreur = null, fenetre, reglages = null, releves = undefined }) {
  /** @type {any[]} */ const causes = [];
  const rg0 = { fenetre_banque: CFG.fenetre_banque, liste_jours: CFG.liste_jours, cles_max: CFG.cles_max, an_min: CFG.an_min, types_suivants: DC.types_suivants, delai_facture: DC.delai_facture, recul: DC.recul, ...(reglages || {}), ...(fenetre !== undefined ? { fenetre_banque: fenetre } : {}) };
  const max = entierPositif(rg0.cles_max) ? rg0.cles_max : 50;
  const dire = (/** @type {string} */ code, /** @type {any} */ x = {}) => {
    const { cles, ...reste } = x;
    causes.push({ code, texte: CFG.causes[code], ...reste, ...(Array.isArray(cles) ? { cles: cles.slice(0, max), ...(cles.length > max ? { cles_en_plus: cles.length - max } : {}) } : {}) });
  };
  const vide = () => ({ version: VERSION_RECHERCHE_DETTES, an, close: false, causes, limites: [] });
  if (erreur) dire('pieces-suivantes-non-lues', { detail: erreur });
  // date du calcul et exercice (cas 43, 59) : sans eux, rien n'est jugé
  const tCalcul = instantIso(maintenant);
  if (!Number.isSafeInteger(an) || an < 1000 || an > 9998 || tCalcul === null) { dire('date-calcul-illisible'); return vide(); }
  const rg = reglagesLus(rg0);
  if (!rg) { dire('reglages-illisibles'); return vide(); }
  const fin = `${an}-12-31`, debut = `${an}-01-01`, seuil = plus(fin, rg.delai_facture + rg.recul), jour = new Date(tCalcul).toISOString().slice(0, 10);
  const instant = (/** @type {any} */ x) => { const t = instantIso(x); return t !== null && t <= tCalcul ? t : null; }; // instant futur = illisible (cas 47)
  if (jour < seuil) dire('seuil-pas-passe', { detail: seuil });
  if (seuil > `${an + 1}-${rg.fenetre_banque}`) dire('seuil-apres-fenetre', { detail: `${an + 1}-${rg.fenetre_banque}` });

  // banque : chaque compte suivi attendu, une ligne par mois de janvier jusqu'à min(fin, seuil), lu jusqu'au seuil s'il est ouvert au seuil
  /** @type {Record<string, any>} */ const banque = {};
  const fenetreFin = `${an + 1}-${rg.fenetre_banque}`;
  /** @type {any[]} */ const attendus = [];
  if (!comptesLus(comptes)) dire('comptes-illisibles');
  else for (const c of comptes) { if ((c.fin && c.fin < `${an + 1}-01-01`) || (c.debut && c.debut > seuil)) continue; attendus.push(c); }
  if (!Array.isArray(suivantes)) dire('banque-non-lue');
  else {
    for (const c of attendus) {
      const ouvert = !c.fin || c.fin >= seuil, jusqua = ouvert ? seuil : c.fin;
      // cas 54 : une ligne datée après la fenêtre ou illisible ne compte jamais
      const ls = suivantes.filter((l) => l && l.compte === c.id && dateOk(l.date) && l.date > fin && l.date <= fenetreFin), dates = new Set(ls.map((l) => String(l.date).slice(0, 7)));
      const lu = ls.reduce((m, l) => (l.date > m ? l.date : m), ''), sans = moisJusqua(an, jusqua).filter((m) => !dates.has(m));
      banque[c.id] = { lu_jusquau: lu || null, mois_sans_ligne: sans };
      if (ouvert && lu < seuil) dire('banque-lue-trop-tot', { detail: `${c.id} : ${lu || 'aucune ligne'}` });
      for (const m of sans) dire('banque-mois-sans-ligne', { detail: `${c.id} : ${m}` });
    }
  }
  // relevés de N+1 enchaînés compte par compte du 01/01 jusqu'au seuil (cas 67) ; le jeu n'est jamais exigé complet (année N+1 en cours)
  if (releves !== undefined) {
    const jc = objet(releves) && Array.isArray(releves.comptes) ? releves.comptes : null;
    if (!jc) dire('banque-releve-manquant', { detail: 'jeu des relevés de l\'année suivante absent' });
    else for (const c of attendus) {
      const x = jc.filter((/** @type {any} */ y) => objet(y) && y.compte === c.id), aus = x.length === 1 && Array.isArray(x[0].releves) ? x[0].releves.map((/** @type {any} */ r) => (objet(r) ? r.au : null)) : [];
      const jusqua = !c.fin || c.fin >= seuil ? seuil : c.fin;
      const ok = x.length === 1 && x[0].chaine === true && x[0].debut_couvert === true && aus.length > 0 && aus.every(dateOk) && [...aus].sort().at(-1) >= jusqua;
      if (banque[c.id]) banque[c.id].releves_chaines = ok;
      if (!ok) dire('banque-releve-manquant', { detail: c.id });
    }
  }

  // dossiers annuels des deux années (cas 49, 60)
  const annees = [an, an + 1];
  /** @type {Record<string, string[]>} */ const annuels = {};
  for (const a of annees) {
    const ds = dossiers ? dossiers[String(a)] : null;
    if (!dossiersLus(ds)) { dire('dossiers-annuels-illisibles', { detail: String(a) }); annuels[String(a)] = []; } else annuels[String(a)] = ds.map(normal);
  }
  const dansDossier = (/** @type {any} */ f, /** @type {string} */ d) => { const x = normal(f.dossier); return x === d || x.startsWith(`${d}/`); };
  const dansAnnuel = (/** @type {any} */ f, /** @type {number} */ a) => annuels[String(a)].some((d) => dansDossier(f, d));

  // listes des fichiers suivis de l'exercice et de l'année suivante ; un fichier garde chacune de ses versions (cas 56)
  /** @type {Map<string, any[]>} */ const fichiers = new Map(); /** @type {Record<string, string | null>} */ const listesDu = {};
  for (const a of annees) {
    const l = listes ? listes[String(a)] : null;
    listesDu[String(a)] = l && typeof l.maj === 'string' ? l.maj : null;
    if (!l) { dire('liste-absente', { detail: String(a) }); continue; }
    const fs = objet(l) && objet(l.valeur) && Array.isArray(l.valeur.fichiers) ? l.valeur.fichiers : null;
    const lue = fs && fs.every((f) => objet(f) && typeof f.id === 'string' && f.id.trim() !== '' && typeof f.nom === 'string' && f.nom.trim() !== '' && typeof f.dossier === 'string');
    const noms = new Map(); let deuxNoms = false;
    if (lue) for (const f of fs) { if (noms.has(f.id) && noms.get(f.id) !== f.nom) deuxNoms = true; noms.set(f.id, f.nom); }
    const maj = instant(l.maj);
    if (!lue || deuxNoms || maj === null) { dire('liste-illisible', { detail: String(a) }); continue; }
    if (!fs.length) { dire('liste-vide', { detail: String(a) }); continue; }
    if (!fs.some((f) => dansAnnuel(f, a))) dire('liste-sans-dossier-annuel', { detail: String(a) });
    annuels[String(a)].forEach((d, i) => { if (!fs.some((f) => dansDossier(f, d))) dire('dossier-annuel-sans-fichier', { detail: `${a} : dossier annuel n° ${i + 1}` }); });
    if (new Date(maj).toISOString().slice(0, 10) < seuil) dire('liste-avant-seuil', { detail: `${a} : ${l.maj}` });
    else if ((Date.parse(`${jour}T12:00:00Z`) - maj) / 864e5 > rg.liste_jours) dire('liste-trop-vieille', { detail: `${a} : ${String(l.maj).slice(0, 10)}` });
    for (const f of fs) { const m = instant(f.modifie); fichiers.set(f.id, [...(fichiers.get(f.id) || []), { ...f, m }]); }
  }

  // fichiers rangés (clés base-pieces) des deux années, jugés par (année, fichier) (cas 55)
  /** @type {Map<string, { a: number, g: any }[]>} */ const rangesPar = new Map(); /** @type {Record<string, any[] | null>} */ const rangesLus = {};
  for (const a of annees) {
    const r = ranges ? ranges[String(a)] : null;
    rangesLus[String(a)] = null;
    if (r == null) { dire('cles-rangees-non-lues', { detail: String(a) }); continue; }
    const lue = Array.isArray(r) && r.every((g) => objet(g) && (typeof g.fichier === 'string' || Number.isSafeInteger(g.fichier)) && String(g.fichier) !== '' && Array.isArray(g.pieces)
      && g.pieces.every(pieceRangeeLue) && new Set(g.pieces.map((/** @type {any} */ p) => p.rang)).size === g.pieces.length)
      && new Set(r.map((g) => String(g.fichier))).size === r.length;
    if (!lue) { dire('cles-rangees-illisibles', { detail: String(a) }); continue; }
    rangesLus[String(a)] = r;
    for (const g of r) rangesPar.set(String(g.fichier), [...(rangesPar.get(String(g.fichier)) || []), { a, g }]);
  }

  // inventaire : chaque fichier listé, rangé ou à ranger
  const bornes = { min: rg.an_min, max: an + 1 };
  const inv = { a_ranger: /** @type {string[]} */ ([]), a_relire: /** @type {string[]} */ ([]), illisibles: /** @type {string[]} */ ([]), sans_piece: 0, apres_seuil: 0, avant_exercice: 0, locataires: 0, formats: 0 };
  for (const [id, vs] of [...fichiers.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    if (vs.every((f) => locataire(f))) { inv.locataires += 1; continue; } // locataire seulement si toutes ses versions le sont
    const gs = rangesPar.get(id);
    if (gs) {
      const sansDate = vs.some((f) => f.m === null), mMax = Math.max(...vs.map((f) => (f.m === null ? -Infinity : f.m)));
      let relire = false, illisible = false;
      for (const { g } of gs) {
        const lu = instant(g.lu_le);
        if (sansDate || lu === null || mMax > lu) relire = true;
        if (!g.pieces.length) {
          inv.sans_piece += 1;
          if (texteDe({}, textes ? textes.get(String(g.empreinte || '').toLowerCase()) : null, 1).texte === null) illisible = true;
        }
      }
      if (relire) inv.a_relire.push(id);
      if (illisible) inv.illisibles.push(id);
      continue;
    }
    // une version bloque : le fichier bloque (cas 56)
    const genre = vs.map((f) => {
      if (!lisible(String(f.nom || ''))) return 'formats';
      const d = dateDuNom(f.nom, bornes);
      if (dansAnnuel(f, an) || !d || (d.du <= seuil && d.au >= debut)) return 'a_ranger';
      return d.du > seuil ? 'apres_seuil' : 'avant_exercice';
    });
    const k = genre.includes('a_ranger') ? 'a_ranger' : genre.find((x) => x !== 'formats') || 'formats';
    if (k === 'a_ranger') inv.a_ranger.push(id); else /** @type {any} */ (inv)[k] += 1;
  }
  if (inv.a_ranger.length) dire('fichiers-a-ranger', { nombre: inv.a_ranger.length, cles: inv.a_ranger });
  if (inv.a_relire.length) dire('fichiers-a-relire', { nombre: inv.a_relire.length, cles: inv.a_relire });
  if (inv.illisibles.length) dire('fichiers-illisibles', { nombre: inv.illisibles.length, cles: inv.illisibles });

  // pièces passées au calcul (cas 50) et rangement changé pendant le calcul (cas 61)
  const pN = Array.isArray(pieces) ? pieces : null, pS = Array.isArray(piecesSuivantes) ? piecesSuivantes : null;
  if (!pN) dire('pieces-suivantes-non-lues', { detail: 'pièces de l\'exercice non passées au calcul' });
  if (!pS) dire('pieces-suivantes-non-lues', { detail: 'pièces de l\'année suivante non passées au calcul' });
  /** @type {string[]} */ const changes = [];
  for (const [a, ps] of /** @type {[number, any[] | null][]} */ ([[an, pN], [an + 1, pS]])) {
    const r = rangesLus[String(a)];
    if (!r || !ps) continue;
    for (const g of r) {
      const id = String(g.fichier), attendu = new Set(g.pieces.map((/** @type {any} */ p) => `${id}#${p.rang}`));
      const passees = ps.filter((p) => p && String(p.fichier) === id).map((p) => String(p.cle));
      if (passees.length !== attendu.size || !passees.every((k) => attendu.has(k)) || [...attendu].some((k) => !passees.includes(k))) changes.push(id);
    }
  }
  if (changes.length) dire('rangement-change-pendant-calcul', { nombre: changes.length, cles: [...new Set(changes)].sort() });

  // pièces regardées : types suivis, domaine lmnp, datées après le 31/12 et au plus tard au seuil ; date non lue : illisible
  const n = (pN || []).filter((p) => p && p.domaine === 'lmnp'), s = (pS || []).filter((p) => p && p.domaine === 'lmnp'), { gardees, doubles, copies } = piecesSuivantesUtiles(n, s);
  if (doubles.length) dire('cle-en-double-entre-annees', { nombre: doubles.length, cles: doubles.map((p) => p.cle) });
  if (copies.length) dire('cles-rangees-illisibles', { detail: 'copie d\'un fichier de l\'exercice avec une autre pièce', nombre: copies.length, cles: copies.map((p) => p.cle) });
  // pièces par fichier : toutes celles du fichier rangé, tous domaines (cas 63) ; à défaut celles passées au calcul
  /** @param {number} a @param {any[]} ps */
  const nbDe = (a, ps) => { /** @type {Map<string, number>} */ const m = new Map(); for (const p of ps) if (p) m.set(String(p.fichier), (m.get(String(p.fichier)) || 0) + 1);
    for (const g of rangesLus[String(a)] || []) m.set(String(g.fichier), Math.max(g.pieces.length, m.get(String(g.fichier)) || 0)); return m; };
  const nbN = nbDe(an, pN || []), nbS = nbDe(an + 1, pS || []);
  let regardees = 0; /** @type {Record<string, string[]>} */ const illisibles = {};
  for (const [p, nb] of [...n.map((p) => [p, nbN]), ...gardees.map((p) => [p, nbS])]) {
    if (!rg.types_suivants.includes(p.type)) continue;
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

  // limites comptées (cas 41, 42, 65) : types non cherchés de N+1 dans la période, autres domaines des fichiers rangés LMNP, pièces de N après le seuil
  const nonCherches = TYPES_PIECE.filter((t) => !rg.types_suivants.includes(t)), parType = new Map();
  for (const p of s) if (nonCherches.includes(p.type) && dateOk(p.date) && p.date > fin && p.date <= seuil) parType.set(p.type, (parType.get(p.type) || 0) + 1);
  const rangesIds = new Set([...rangesPar.keys()]);
  const autres = [...(pN || []), ...(pS || [])].filter((p) => p && rangesIds.has(String(p.fichier)) && typeof p.domaine === 'string' && p.domaine !== 'lmnp').length;
  const nApres = n.filter((p) => rg.types_suivants.includes(p.type) && dateOk(p.date) && p.date > seuil).length;
  const L = CFG.limites, limites = [...['apres_seuil', 'avant_exercice', 'locataires', 'formats', 'sans_piece'].filter((k) => /** @type {any} */ (inv)[k]).map((k) => `${L[k]} : ${/** @type {any} */ (inv)[k]}`),
    ...[...parType.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([t, k]) => `${L.types_non_cherches} : ${t} ${k}`),
    ...(autres ? [`${L.autres_domaines} : ${autres}`] : []), ...(nApres ? [`${L.pieces_apres_seuil} : ${nApres}`] : []), ...L.fixes];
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
  try { return rechercheDettes({ ...e, releves: e.releves === undefined ? null : e.releves }); } /* lot A77g6a-4 : jeu des relevés jamais sauté au vrai chemin */ catch (x) { return { version: VERSION_RECHERCHE_DETTES, close: false, erreur: `recherche des dettes en panne : ${String((x && /** @type {any} */ (x).message) || 'sans message').slice(0, 120)}` }; }
}
