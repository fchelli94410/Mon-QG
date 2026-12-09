// Cœur de Mon QG — lot 6 de la refonte : vue « faitseul » (écran « Fait tout seul », spec É7, maquette v4 « Mon QG a fait ça
// tout seul », cahier ECR18, REL2, TAC4). Ce que Mon QG a fait sans Franck aujourd'hui et les 7 jours d'avant, le plus récent en
// haut, rangé par jour (jour de Paris), avec l'heure de Paris et ce qu'il faut pour « Annuler » (action annuler_fait_seul,
// faitSeul.js, inchangée). Les tâches des robots n'y sont jamais (TAC2 : journal technique à part).
// Lecture seule. Une base illisible donne null + une entrée dans `manque`, jamais une liste vide (DON1).
// Test : tests/lot6.test.js (base en mémoire, aucune vraie donnée).
import { faitsSeuls } from './faitSeul.js';
import { jourParis, ajouterJours } from './dates.js';

export const JOURS_GARDES = 7;
export const MAX_LIGNES = 60;
const HEURE = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hour12: false });
const court = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

/** Une ligne « Fait seul » en mots simples : titre, sous-titre, détail de la carte (preuves) et lien éventuel. */
export function ligneLisible(h) {
  const a = h.apres || {};
  const quand = h.quand ? new Date(h.quand) : null;
  const base = { id: String(h.id), heure: quand && !Number.isNaN(+quand) ? HEURE.format(quand) : '', jour: quand && !Number.isNaN(+quand) ? jourParis(quand) : null };
  if (h.table_nom === 'qg_taches') { // TAC4 : tâche en retard mise dans « Un jour »
    return { ...base, genre: 'un_jour', titre: 'Mis une tâche dans « Un jour »', sous: court(a.titre || 'une tâche', 90),
      details: [a.retard ? `Elle était en retard depuis ${pluriel(Number(a.retard), 'jour')}.` : 'Elle était en retard.', 'Annuler la remet à faire, à sa date d’avant.'], lien: null };
  }
  const preuves = (Array.isArray(a.preuves) ? a.preuves : []).filter((x) => x && typeof x === 'object'); // une preuve null ne casse plus la vue
  const p = preuves[0] || {};
  return { ...base, genre: 'reponse', titre: 'Fermé une attente : réponse trouvée', sous: court(a.objet || 'une attente', 90),
    details: [...preuves.slice(0, 3).map((x) => court(`${x.libelle ? `${x.libelle} : ` : ''}${x.texte || 'déjà noté'}`, 200)), 'Annuler rouvre l’attente ; cette preuve ne la refermera plus.'],
    lien: /^https?:\/\//.test(String(p.lien || '')) ? String(p.lien) : null };
}

/** Titre d'un jour : Aujourd'hui, Hier, sinon la date en toutes lettres (« mardi 8 décembre »). */
export function titreJour(jour, auj) {
  if (jour === auj) return 'Aujourd’hui';
  if (jour === ajouterJours(auj, -1)) return 'Hier';
  const d = new Date(jour + 'T12:00:00Z');
  const t = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(d);
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/**
 * Vue « faitseul ».
 * @param {any} c le cœur (c.base) @param {string} auj jour de Paris AAAA-MM-JJ
 * @param {{ lire?: (base: any) => Promise<any[]> }} [o]
 */
export async function vueFaitSeul(c, auj, { lire = faitsSeuls } = {}) {
  let lignes;
  try { lignes = await lire(c.base); } catch {
    return { aujourdhui: auj, total: null, jours: null, manque: [{ source: 'D5', texte: 'Fait tout seul : je n’arrive pas à lire ce que Mon QG a fait seul pour l’instant.' }] };
  }
  const depuis = ajouterJours(auj, -JOURS_GARDES);
  const vues = lignes.map(ligneLisible).filter((l) => l.jour && l.jour >= depuis && l.jour <= auj).slice(0, MAX_LIGNES);
  const jours = [];
  for (const l of vues) {
    let j = jours[jours.length - 1];
    if (!j || j.cle !== l.jour) { j = { cle: l.jour, titre: titreJour(l.jour, auj), lignes: [] }; jours.push(j); }
    j.lignes.push(l);
  }
  return { aujourdhui: auj, total: vues.length, jours, manque: [] };
}
