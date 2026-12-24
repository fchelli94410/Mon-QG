// Action 69 (lot 69-tableau-base, 23/12/2026) : métriques 10 à 14 du tableau « travail pro » (docs/TABLEAU-PRO.md), calculées sur la
// base RESTAURÉE par le robot de sauvegarde (10 à 13) et sur l'API GitHub (14). Fonctions pures ; scripts/tableau-nuit.mjs lit et écrit.
// Dépôt et journal publics : nombres, identifiants de compte déjà publics et noms de robots seulement (sortieSure le contrôle).
// Règle : ce qui manque est « absent », ce qui n'a pas la forme attendue est « illisible », ce qui suit une ancienne source est
// « périmé » ; aucun des trois n'est vert, ni compté 0.
import { rejouerJournal } from './juge-restaure.js';
import { VERSION_LECTEUR } from './releves.js';
import { jugerBanqueEntite, reglesDe } from '../faits/banque-entite.js';
import { contenuLiasse, nonRegression } from '../../api/_compta_liasse_suivi.js';
import { suspendu } from '../../api/_departs_robots.js';
import { MASQUE } from '../../api/_secret.js';

export const NOMS = /** @type {Record<string, { nom: string, source: string }>} */ ({
  10: { nom: 'Rapprochement bancaire à 0,00 par compte et par mois', source: 'base restaurée chaque nuit (relevés, juge du journal de banque)' },
  11: { nom: 'Débit = crédit, 0 doublon, réimport = 0 ligne', source: 'base restaurée chaque nuit (journaux, jeux du robot « Journal de banque »)' },
  12: { nom: 'Lignes de banque avec pièce ou « à prouver »', source: 'base restaurée chaque nuit (classement, verdicts)' },
  13: { nom: 'Compteur « justes » non régressif', source: 'base restaurée chaque nuit (historique des liasses, case par case)' },
  14: { nom: 'Production sans erreur, robots verts, restauration < 7 jours', source: 'Vercel, GitHub Actions, sauvegarde' }
});
const PRINCIPALE = 'LMNP'; // comptes partagés avec le perso : tables base-* ; les autres entités ont leurs jeux « …-<entité> »

/** même texte, ou même texte dont une partie est masquée dans la copie (une suite de chiffres d'une empreinte prise pour un secret) */
function meme(/** @type {string} */ a, /** @type {string} */ b) {
  if (a === b) return true;
  const [m, t] = a.includes(MASQUE) ? [a, b] : [b, a];
  return m.includes(MASQUE) && !t.includes(MASQUE) && new RegExp(`^${m.split(MASQUE).map((x) => x.replace(/[^\w:-]/g, '\\$&')).join('.+')}$`).test(t);
}

/** États relus (clé → valeur) rangés par robot et par année ; jeu actif = celui de la dernière fin (api/_faits.js) @param {Map<string, any>} etat */
export function indexer(etat) {
  /** @type {Map<string, { k: string, jeu: string }[]>} */ const fins = new Map();
  for (const [k, v] of etat) {
    const m = /^fin:([^:]+:\d{4}):/.exec(k);
    if (m) { const t = fins.get(m[1]) || []; t.push({ k, jeu: String((v && v.jeu) || '') }); fins.set(m[1], t); }
  }
  for (const t of fins.values()) t.sort((a, b) => (a.k < b.k ? -1 : 1));
  const valeur = (/** @type {string} */ cle) => {
    if (etat.has(cle)) return etat.get(cle);
    const c = cle ? [...etat.keys()].filter((k) => /^jeu:/.test(k) && meme(k, cle)) : [];
    return c.length === 1 ? etat.get(c[0]) : undefined;
  };
  const jeux = (/** @type {string} */ robot, /** @type {number} */ an) => (fins.get(`${robot}:${an}`) || []).map((f) => ({ cle: f.jeu, valeur: valeur(f.jeu) }));
  return {
    jeux, actif: (/** @type {string} */ robot, /** @type {number} */ an) => jeux(robot, an).pop() || null,
    base: (/** @type {string} */ cle) => etat.get(cle),
    annees: (/** @type {string} */ robot) => [...fins.keys()].filter((k) => k.startsWith(`${robot}:`)).map((k) => Number(k.slice(-4)))
  };
}
/** @typedef {ReturnType<typeof indexer>} Etat @typedef {{ t: string, ok: boolean, illisible?: boolean }} Part */

/** nom du premier jeu source qui n'est plus le jeu actif de son robot, sources des sources comprises ; null = à jour */
function perime(/** @type {Etat} */ etat, /** @type {any} */ v, vus = new Set()) {
  const sources = [...Object.values((v && v.sources) || {}), ...Object.values((v && v.documents) || {}), v && v.releves].filter((s) => typeof s === 'string');
  for (const s of sources) {
    const m = /^jeu:([^:]+):(\d{4}):/.exec(s);
    if (!m || vus.has(s)) continue;
    vus.add(s);
    const a = etat.actif(m[1], Number(m[2]));
    if (!a || !meme(a.cle, s)) return m[1];
    const p = perime(etat, a.valeur, vus);
    if (p) return p;
  }
  return null;
}

/** mois de l'année dont chaque jour est couvert par un relevé juste et enchaîné @param {{ du: string, au: string, ok: boolean, suit: boolean }[]} releves @param {number} an */
export function moisRapproches(releves, an) {
  const bons = releves.filter((r) => r.ok && r.suit); let n = 0;
  for (let m = 0; m < 12; m++) {
    let plein = true;
    for (let j = 1; plein; j++) {
      const d = new Date(Date.UTC(an, m, j)); if (d.getUTCMonth() !== m) break;
      const s = d.toISOString().slice(0, 10); plein = bons.some((r) => r.du <= s && r.au >= s);
    }
    if (plein) n++;
  }
  return n;
}

function metrique10(/** @type {any[]} */ detail, /** @type {number} */ an) {
  return detail.map((c) => { const n = moisRapproches(c.releves, an); return { t: `${c.id} ${n}/12${c.ecarts ? ` (${c.ecarts} écart(s))` : ''}`, ok: n === 12 && !c.ecarts }; });
}

/** journal en partie double : ce qui n'est pas juste, sans aucun montant @returns {Part} */
function journalJuste(/** @type {Etat} */ etat, /** @type {string} */ e, /** @type {number} */ an, /** @type {number | null} */ attendues) {
  const j = etat.actif(`journal-${e}`, an);
  if (!j) return { t: 'pas de journal en partie double', ok: false };
  const c = j.valeur && j.valeur.controles, b = c && c.lignes_banque;
  if (!c || typeof c.equilibre !== 'boolean' || !Array.isArray(c.refusees) || !b || !Array.isArray(c.soldes_banque)) return { t: 'journal illisible', ok: false, illisible: true };
  const p = [];
  if (!c.equilibre) p.push('débit ≠ crédit');
  if (!(b.attendu > 0)) p.push('vide');
  if (b.attendu !== b.ecritures || (attendues !== null && b.attendu !== attendues)) p.push('lignes de banque pas toutes écrites');
  if (c.refusees.length) p.push(`${c.refusees.length} écriture(s) refusée(s)`);
  if (!c.soldes_banque.length || c.soldes_banque.some((/** @type {any} */ s) => !s || s.egal !== true)) p.push('soldes de banque pas égaux');
  if (c.virement_interne_solde !== 0) p.push('virements internes pas soldés');
  if (!p.length && c.ok !== true) p.push('contrôles pas tous justes');
  const vieux = perime(etat, j.valeur); if (vieux) p.push(`périmé (${vieux} a changé)`);
  return p.length ? { t: `journal ${p.join(', ')}`, ok: false } : { t: 'journal juste', ok: true };
}

/** réimport : chaque relevé de la base est dans un jeu du robot, avec le même nombre de lignes, et inversement @returns {Part} */
function reimport(/** @type {Etat} */ etat, /** @type {string} */ robot, /** @type {number} */ an, /** @type {any[]} */ releves, /** @type {Map<string, number>} */ nbLignes) {
  const a = etat.actif(robot, an);
  if (!a) return { t: 'réimport absent', ok: false };
  const jeux = [...new Set([...etat.annees(robot), an])].map((x) => etat.actif(robot, x));
  const c = a.valeur && a.valeur.compteurs;
  if (!c || !['lignes', 'lignes_attendues', 'lignes_en_trop', 'releves_incomplets'].every((k) => Number.isInteger(c[k])) || jeux.some((j) => !j || !j.valeur || !Array.isArray(j.valeur.releves))) return { t: 'réimport illisible', ok: false, illisible: true };
  const p = [], vus = jeux.flatMap((j) => /** @type {any} */ (j).valeur.releves);
  const dans = (/** @type {string} */ e) => vus.find((v) => meme(String(v.releve), e));
  const absents = releves.filter((r) => !dans(r.empreinte)).length, perdus = vus.filter((v) => !releves.some((r) => meme(String(v.releve), r.empreinte))).length;
  const autres = releves.filter((r) => { const v = dans(r.empreinte); return v && v.lignes !== (nbLignes.get(r.empreinte) || 0); }).length;
  if (c.lignes_en_trop) p.push(`${c.lignes_en_trop} ligne(s) en trop`);
  if (c.releves_incomplets || c.lignes !== c.lignes_attendues) p.push(`${c.releves_incomplets} relevé(s) incomplet(s)`);
  if (absents) p.push(`${absents} relevé(s) absent(s) du dernier contrôle`);
  if (perdus) p.push(`${perdus} relevé(s) disparu(s) de la base`);
  if (autres) p.push(`${autres} relevé(s) au nombre de lignes changé`);
  return p.length ? { t: p.join(', '), ok: false } : { t: `réimport 0 ligne en trop sur ${c.lignes}`, ok: true };
}

const STATUTS = /** @type {Record<string, string>} */ ({ reliee: 'reliees', annulee: 'annulees', annule: 'annulees', perso: 'perso', 'a-prouver': 'prouver' });
/** statuts d'une ligne de banque : le plus faible de ses achats (une ligne de carte éclatée = une seule ligne) */
const ORDRE = ['sans', 'prouver', 'reliees', 'annulees', 'perso', 'interne'];

/**
 * Lot 51f : lignes annulées retrouvées sur le relevé, rejugées par LA fonction du classement (même montant, même objet imprimé).
 * Libellé masqué dans la copie : le lien écrit n'est pas lisible, la ligne n'est pas retrouvée.
 * @param {any[]} lignes toutes les années de l'entité @param {any} cfg @param {number} an @returns {Set<string>} « relevé|rang »
 */
function annulationsRetrouvees(lignes, cfg, an) {
  const cle = (/** @type {any} */ l) => `${l.releve}|${l.rang}`, masquees = new Set(lignes.filter((l) => String(l.libelle).includes(MASQUE)).map(cle));
  const j = jugerBanqueEntite({ an, cfg, lignes: lignes.map((l) => ({ id: cle(l), compte: l.compte, date: l.date_op, montant: Number(l.montant), libelle: l.libelle })) });
  return new Set(j.lignes.filter((l) => l.statut === 'annulee' && !masquees.has(l.id)).map((l) => l.id));
}

/** @returns {Part} */
function pieces(/** @type {Etat} */ etat, /** @type {{ nom: string, suffixe: string }} */ e, /** @type {number} */ an, /** @type {any[]} */ lignes, /** @type {string[]} */ empreintes, /** @type {() => Set<string>} */ retrouvees) {
  const connu = (/** @type {string} */ r) => { if (!r.includes(MASQUE)) return r; const c = empreintes.filter((x) => meme(r, x)); return c.length === 1 ? c[0] : r; };
  /** @type {Map<string, string>} */ const classees = new Map(); let sansRegle = 0, p = /** @type {string | null} */ (null);
  const poser = (/** @type {string} */ id, /** @type {string} */ s) => {
    const m = /^[^|]+\|([^|]+)\|(\d+)(?:#\d+)?$/.exec(String(id)); if (!m) return false;
    const k = `${connu(m[1])}|${Number(m[2])}`, avant = classees.get(k);
    if (avant === undefined || ORDRE.indexOf(s) < ORDRE.indexOf(avant)) classees.set(k, s);
    return true;
  };
  const illisible = { t: 'classement illisible', ok: false, illisible: true };
  if (e.nom === PRINCIPALE) {
    const b = etat.base(`base-banque:${an}`), v = etat.base(`base-verdicts:${an}`), l = etat.base(`base-liens:${an}`);
    if (!b || !v || !l) return { t: 'classement absent', ok: false };
    if (!Array.isArray(b.lignes) || !Array.isArray(v.verdicts)) return illisible;
    const verdicts = new Map(v.verdicts.map((/** @type {any} */ x) => [x.ligne, x.verdict]));
    // interne et perso n'attendent pas de pièce ; prêt et compte intermédiaire : prouvés ailleurs, pas encore ligne par ligne
    for (const x of b.lignes) if (!poser(x.id, STATUTS[verdicts.get(x.id)] || (x.type === 'interne' || x.type === 'perso' ? x.type : 'sans'))) return illisible;
    if (v.banque_maj !== b.maj || l.maj !== v.maj) p = 'verdicts';
  } else {
    const c = etat.actif(`classement-${e.suffixe}`, an);
    if (!c) return { t: 'classement absent', ok: false };
    const w = c.valeur, col = (/** @type {string} */ n) => (w && Array.isArray(w.colonnes) ? w.colonnes.indexOf(n) : -1), [ci, cs, cr] = [col('id'), col('statut'), col('regle')];
    if (ci < 0 || cs < 0 || cr < 0 || !Array.isArray(w.lignes)) return illisible;
    /** @type {Set<string> | null} */ let annulees = null;
    for (const x of w.lignes) {
      if (!Array.isArray(x) || !poser(x[ci], STATUTS[x[cs]] || 'sans')) return illisible;
      if (x[cr]) continue;
      if (x[cs] === 'annulee') { const [, r, rang] = String(x[ci]).split('|'); annulees ||= retrouvees(); if (annulees.has(`${connu(r)}|${Number(rang)}`)) continue; }
      sansRegle++;
    }
    p = perime(etat, w);
  }
  const banque = new Set(lignes.map((l) => `${l.releve}|${l.rang}`)), n = Object.fromEntries(ORDRE.map((o) => [o, 0]));
  let dehors = 0; for (const k of banque) { const s = classees.get(k); if (s) n[s]++; else dehors++; }
  const enTrop = [...classees.keys()].filter((k) => !banque.has(k)).length;
  const t = [`${banque.size} lignes, ${n.reliees} reliées, ${n.annulees} annulées, ${n.prouver} à prouver${sansRegle ? `, ${sansRegle} sans règle` : ''}`];
  if (n.perso || n.interne) t.push(`${n.perso} perso et ${n.interne} virements internes à part`);
  if (n.sans) t.push(`${n.sans} sans statut`);
  if (dehors) t.push(`${dehors} ligne(s) de banque hors du classement`);
  if (enTrop) t.push(`${enTrop} ligne(s) du classement hors de la banque`);
  if (p) t.push(`périmé (${p})`);
  return { t: t.join(', '), ok: banque.size > 0 && !n.sans && !dehors && !enTrop && !p };
}

/** cases justes d'un jeu de liasse, au format de nonRegression ; null = forme inconnue */
function justes(/** @type {any} */ v) {
  if (v && v.cases && typeof v.cases === 'object' && !Array.isArray(v.cases)) {
    const c = Object.entries(v.cases);
    return { total: c.length, jeu: { version: v.version_code, prouvees_journal: c.filter(([, x]) => x && /** @type {any} */ (x).statut === 'juste').map(([k]) => k) } };
  }
  if (!v || !Array.isArray(v.prouvees_journal) || !Array.isArray(v.prouvees_sans_ecriture) || !v.compteurs) return null;
  return { total: v.compteurs.cases, jeu: { ...v, prouvees_journal: [...v.prouvees_journal, ...v.prouvees_sans_ecriture], prouvees_sans_ecriture: [] } };
}

/** @returns {Part} */
function regression(/** @type {Etat} */ etat, /** @type {{ nom: string, suffixe: string }} */ e, /** @type {number} */ an, /** @type {any[]} */ baisses, /** @type {any[]} */ decisions) {
  const jeux = etat.jeux(e.nom === PRINCIPALE ? 'liasse' : `liasse-appli-${e.suffixe}`, an), actif = jeux[jeux.length - 1];
  if (!actif) return { t: 'liasse absente', ok: false };
  const ici = justes(actif.valeur), avant = [...new Map(jeux.filter((j) => j.cle !== actif.cle).map((j) => [j.cle, j.valeur])).values()].map(justes);
  if (!ici || avant.some((x) => !x)) return { t: 'liasse illisible', ok: false, illisible: true };
  const perdues = new Set(avant.flatMap((x) => nonRegression(/** @type {any} */ (x).jeu, ici.jeu, baisses, decisions).refusees));
  const t = [`${ici.jeu.prouvees_journal.length} justes sur ${ici.total}`];
  let p = perime(etat, actif.valeur);
  if (e.nom === PRINCIPALE) {
    const l = etat.base(`base-liasse:${an}`), b = etat.base(`base-banque:${an}`);
    if (!l || !Array.isArray(l.cases)) return { t: 'liasse illisible', ok: false, illisible: true };
    const jour = /** @type {any} */ (justes(contenuLiasse(l))).jeu.prouvees_journal.sort().join(), rangees = [...ici.jeu.prouvees_journal].sort().join();
    if (jour !== rangees || !b || l.banque_maj !== b.maj) p = 'liasse';
  }
  if (!avant.length) t.push('rien à comparer'); else t.push(`${perdues.size} perdue(s) sur ${avant.length + 1} calculs`);
  if (p) t.push(`périmé (${p})`);
  return { t: t.join(', '), ok: avant.length > 0 && !perdues.size && !p };
}

/**
 * Métriques 10 à 13. @param {{ releves: any[], lignes: any[], etat: Etat, comptes: any[], annees: number[], baisses?: any[], decisions?: any[], regles?: (entite: string) => any }} o
 * @returns {{ id: string, vert: boolean, valeur: string, illisible: boolean }[]}
 */
export function mesurer({ releves, lignes, etat, comptes, annees, baisses = [], decisions = [], regles = reglesDe }) {
  const entites = [...new Set(comptes.map((c) => c.entites[0]))].map((nom) => ({ nom, suffixe: nom.toLowerCase(), comptes: new Set(comptes.filter((c) => c.entites[0] === nom).map((c) => c.id)) }));
  /** @type {Map<string, number>} */ const nb = new Map();
  const actuelles = lignes.filter((l) => l.version_lecteur === VERSION_LECTEUR); for (const l of actuelles) nb.set(l.releve, (nb.get(l.releve) || 0) + 1);
  /** @type {Record<string, Part[]>} */ const parts = { 10: [], 11: [], 12: [], 13: [] };
  for (const an of annees) {
    const { comptes: detail } = rejouerJournal({ releves, lignes, comptes, an });
    parts[10].push(...metrique10(detail, an));
    for (const e of entites) {
      const siens = releves.filter((r) => e.comptes.has(r.compte) && r.version_lecteur === VERSION_LECTEUR), siennes = actuelles.filter((l) => e.comptes.has(l.compte) && String(l.date_op).startsWith(`${an}-`));
      const dit = (/** @type {string} */ id, /** @type {Part} */ p) => parts[id].push({ ...p, t: `${e.nom} ${an} : ${p.t}` });
      const j = journalJuste(etat, e.suffixe, an, e.nom === PRINCIPALE ? null : siennes.length);
      const r = reimport(etat, `journal-banque${e.nom === PRINCIPALE ? '' : `-${e.suffixe}`}`, an, siens, nb);
      const d = detail.filter((c) => e.comptes.has(c.id)), copies = d.reduce((s, c) => s + c.copies, 0), dbl = d.reduce((s, c) => s + c.doublons, 0);
      dit('11', { t: [j.t, copies ? `${copies} relevé(s) en double` : '', dbl ? `${dbl} opération(s) en double` : '', copies || dbl ? '' : '0 doublon', r.t].filter(Boolean).join(', '), ok: j.ok && r.ok && !copies && !dbl, illisible: j.illisible || r.illisible });
      // un relevé ou une opération en double pourrait équilibrer un vrai virement : rien n'est alors retrouvé
      const cfg = copies || dbl ? null : regles(e.nom);
      dit('12', pieces(etat, e, an, siennes, siens.map((x) => x.empreinte), () => (cfg ? annulationsRetrouvees(actuelles.filter((l) => e.comptes.has(l.compte)), cfg, an) : new Set())));
      dit('13', regression(etat, e, an, baisses, decisions));
    }
  }
  return ['10', '11', '12', '13'].map((id) => ({ id, vert: parts[id].length > 0 && parts[id].every((p) => p.ok), valeur: parts[id].map((p) => p.t).join(' ; ') || 'aucun compte ou aucune année à mesurer', illisible: parts[id].some((p) => !!p.illisible) }));
}

const BORNES = [[0, 59], [0, 23], [1, 31], [1, 12], [0, 6]];
/** valeurs d'un champ d'horaire (étoile, listes, intervalles, pas) ; null = pas compris */
function champ(/** @type {string} */ t, /** @type {number[]} */ [min, max]) {
  const out = new Set();
  for (const x of t.split(',')) {
    const m = /^(?:(\*)|(\d+)(?:-(\d+))?)(?:\/(\d+))?$/.exec(x); if (!m) return null;
    const a = m[1] ? min : Number(m[2]), b = m[1] || (m[4] && !m[3]) ? max : Number(m[3] || m[2]), pas = Number(m[4] || 1);
    if (a < min || b > max || a > b || !pas) return null;
    for (let i = a; i <= b; i += pas) out.add(i);
  }
  return out;
}
/** dernier départ prévu (UTC) avant `t`, sur 400 jours ; null si un horaire n'est pas compris @param {string[]} crons @param {number} t */
export function dernierPrevu(crons, t) {
  let der = /** @type {number | null} */ (null);
  for (const c of crons) {
    const f = String(c).trim().split(/\s+/), v = f.length === 5 ? f.map((x, i) => champ(x, BORNES[i])) : [];
    if (v.length !== 5 || v.some((x) => !x)) return null;
    const [mi, he, jo, mo, se] = /** @type {Set<number>[]} */ (v);
    chercher: for (let j = 0; j <= 400; j++) {
      const d = new Date(t - j * 864e5), jourOk = jo.has(d.getUTCDate()), semOk = se.has(d.getUTCDay());
      // règle de cron : jour du mois ET jour de semaine écrits = l'un ou l'autre
      if (!mo.has(d.getUTCMonth() + 1) || !(f[2] !== '*' && f[4] !== '*' ? jourOk || semOk : jourOk && semOk)) continue;
      for (const h of [...he].reverse()) for (const m of [...mi].reverse()) {
        const x = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h, m);
        if (x <= t) { der = Math.max(der ?? 0, x); break chercher; }
      }
    }
  }
  return der;
}

const RETARD_MS = 6 * 3600e3, RESTAURATION_J = 7;
/**
 * Métrique 14. @param {{ robots: { fichier: string, crons: string[], etat?: string, cree?: string, passage?: { quand: string, conclusion: string } | null, erreur?: string }[], production: { deploye: string, pages: number[] }, restauration: { quand: string } | null }} g
 * @param {{ maintenant: number, suspendus?: any }} o
 */
export function metrique14(g, { maintenant, suspendus }) {
  const rouges = /** @type {string[]} */ ([]), dits = /** @type {string[]} */ ([]), susp = /** @type {string[]} */ ([]); let bons = 0;
  if (!g.robots.length) rouges.push('aucun robot lu');
  for (const r of g.robots) {
    const nom = r.fichier.replace(/\.ya?ml$/, '');
    if (r.erreur) { rouges.push(`${nom} non lu (${r.erreur})`); continue; }
    const p = r.passage ? Date.parse(r.passage.quand) : null;
    if (suspendu(r.fichier, p, maintenant, suspendus)) { susp.push(nom); continue; }
    const prevu = dernierPrevu(r.crons, maintenant - RETARD_MS);
    if (r.etat !== 'active') rouges.push(`${nom} arrêté dans GitHub`);
    else if (dernierPrevu(r.crons, maintenant) === null) rouges.push(`${nom} horaire illisible`);
    else if (p === null && (prevu === null || Date.parse(String(r.cree)) > prevu)) dits.push(`${nom} pas encore attendu`);
    else if (p === null || (prevu !== null && p < prevu)) rouges.push(`${nom} pas passé à son dernier horaire`);
    else if (/** @type {any} */ (r.passage).conclusion !== 'success') rouges.push(`${nom} en échec`);
    else bons++;
  }
  const robots = [`${bons} robot(s) verts sur ${g.robots.length}`, ...rouges, ...(susp.length ? [`${susp.length} suspendu(s) exprès (${susp.join(', ')})`] : []), ...dits].join(', ');
  const { deploye, pages } = g.production, repond = pages.length > 0 && pages.every((c) => c >= 200 && c < 400);
  const prod = `mise en ligne ${{ ok: 'réussie', echec: 'en échec' }[deploye] || 'non lue'}, appli ${pages.length ? (repond ? 'répond' : `en erreur (${pages.join(', ')})`) : 'non essayée'}`;
  const age = g.restauration ? Math.floor((maintenant - Date.parse(g.restauration.quand)) / 864e5) : null, fraiche = age !== null && age >= 0 && age < RESTAURATION_J;
  return { id: '14', vert: !rouges.length && !susp.length && deploye === 'ok' && repond && fraiche, valeur: `${prod} ; ${robots} ; restauration ${age === null || Number.isNaN(age) ? 'jamais prouvée' : `prouvée il y a ${age} j`}`, illisible: false };
}

const TEXTE_SUR = /^[\p{L}\d ,.;:()'’≠/-]{1,1400}$/u, DATE_ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{3})?Z$/;
/** schéma fermé de la mesure publique : rien d'autre que cinq états et leur texte, sans montant ni longue suite de chiffres @param {any} m */
export function sortieSure(m) {
  const ids = Object.keys(NOMS), cles = (/** @type {any} */ o, /** @type {string} */ k) => !!o && typeof o === 'object' && Object.keys(o).sort().join() === k;
  return cles(m, 'le,metriques') && DATE_ISO.test(m.le) && !Number.isNaN(Date.parse(m.le)) && Array.isArray(m.metriques) && m.metriques.length === ids.length && JSON.stringify(m).length <= 3900
    && m.metriques.every((/** @type {any} */ x, /** @type {number} */ i) => cles(x, 'id,valeur,vert') && x.id === ids[i] && typeof x.vert === 'boolean' && typeof x.valeur === 'string' && TEXTE_SUR.test(x.valeur) && !/\d[,.]\d\d(?!\d)|\d{6}|\d \d{3}(?!\d)/.test(x.valeur));
}
