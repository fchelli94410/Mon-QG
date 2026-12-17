// Mon QG — C152 (15/12/2026, « entre 9 et 11 secondes pour l'ouvrir ») : la dernière lecture des 8 jours, gardée sur l'appareil,
// commune à l'iPhone (jours-tel.js) et à l'ordinateur (huit.js). Elle s'affiche tout de suite à l'ouverture, avec son heure de
// lecture ; la réponse du serveur la remplace. Gardée un jour d'avant (3 jours au plus) : les jours passés sortent, ce qui n'y était
// pas fait passe dans Aujourd'hui avec son retard. Les gestes faits depuis la lecture (accueil.js, noterGeste) sont appliqués.
// Fonctions pures testées sans navigateur : tests/jours-gardes.test.js.
import { gestesNotes, jourParis, dateLongue } from './accueil.js?v=17';

export const CLE_JOURS = 'qg_tel_huit';
const TROIS_JOURS = 3 * 864e5;
const ecart = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
const compter = (j) => { const c = j.cartes.filter((x) => x.genre !== 'rdv'); return { ...j, n: j.cartes.length, faites: c.filter((x) => x.faite).length, cochables: c.length }; };

/** Le Résumé suit les cartes du jour ; un autre jour : les autres périodes ne sont plus connues (« — », jamais le nombre d'hier). */
function majResume(d, autreJour) {
  if (!d.resume) return d;
  const c = d.jours[0].cartes, coch = c.filter((x) => x.genre !== 'rdv');
  const genres = (d.resume.genres || []).map((g) => ({ ...g, valeurs: g.valeurs.map((v, i) => (v == null ? null : i === 0 ? c.filter((x) => x.genre === g.cle).length : autreJour ? null : v)) }));
  return { ...d, resume: { ...d.resume, genres, prevues_jour: coch.length, faites_jour: coch.filter((x) => x.faite).length, retard_jour: coch.filter((x) => x.retard > 0 && !x.faite).length } };
}

/** Les 8 jours gardés, remis au jour `auj` (jour de Paris, comme le serveur) ; null si c'est impossible. */
export function remettreAuJour(d, auj) {
  if (!d || !Array.isArray(d.jours) || !d.jours.length || !d.aujourdhui || d.aujourdhui > auj) return null;
  if (d.aujourdhui === auj) return d;
  const passes = d.jours.filter((j) => j.date < auj), reste = d.jours.filter((j) => j.date >= auj);
  if (d.jours[0].date !== d.aujourdhui || !reste.length || reste[0].date !== auj) return null; // rangement incohérent : rien plutôt qu'un faux jour
  const restees = passes.flatMap((j) => (j.cartes || []).filter((c) => c.genre !== 'rdv' && !c.faite).map((c) => {
    const retard = c.date ? Math.max(0, ecart(c.date, auj)) : Number(c.retard) || 0;
    return { ...c, retard, detail: retard ? `${retard} j de retard` : c.detail, jour: auj };
  }));
  const jours = reste.map((j, i) => ({ ...j, quand: i === 0 ? 'aujourd’hui' : i === 1 ? 'demain' : null }));
  jours[0] = compter({ ...jours[0], cartes: [...restees, ...(jours[0].cartes || [])] });
  return majResume({ ...d, aujourdhui: auj, date: dateLongue(auj), jours }, true);
}

/** Les gestes notés depuis la lecture : fait = carte cochée, sinon elle sort ; jamais une carte cochée qui revient. */
export function avecGestesJours(d, gestes, depuis = 0) {
  const g = new Map((gestes || []).filter((x) => x && Number(x.quand) >= depuis).map((x) => [String(x.id), x]));
  if (!g.size) return d;
  return majResume({ ...d, jours: d.jours.map((j) => (!(j.cartes || []).some((c) => g.has(String(c.id))) ? j
    : compter({ ...j, cartes: j.cartes.filter((c) => !g.has(String(c.id)) || g.get(String(c.id)).fait).map((c) => (g.has(String(c.id)) ? { ...c, faite: true, retard: 0 } : c)) }))) }, false);
}

/** lu = l'heure où la lecture est PARTIE : un geste fait pendant qu'elle revenait compte encore. */
export function garder(d, lu = new Date(), stockage = globalThis.localStorage) {
  try { stockage.setItem(CLE_JOURS, JSON.stringify({ lu: new Date(lu).toISOString(), d })); } catch { /* plein : tant pis */ }
}
/** Quand la vue gardée a été lue (ms) : les gestes notés depuis lui servent encore. */
export function luJours(stockage = globalThis.localStorage) { try { return Date.parse(JSON.parse(stockage.getItem(CLE_JOURS)).lu) || Infinity; } catch { return Infinity; } }
/** Session fermée (401) : la vue gardée part avec elle. */
export const oublierJours = (stockage = globalThis.localStorage) => { try { stockage.removeItem(CLE_JOURS); } catch { /* rien */ } };
/** { lu, d } prêt à afficher aujourd'hui, ou null (rien, illisible, ou plus de 3 jours). */
export function gardee(stockage = globalThis.localStorage, maintenant = new Date()) {
  try {
    const v = JSON.parse(stockage.getItem(CLE_JOURS) || 'null'), lu = v && Date.parse(v.lu);
    if (!v || !v.d || !(maintenant.getTime() - lu < TROIS_JOURS)) return null;
    const d = remettreAuJour(v.d, jourParis(maintenant));
    return d ? { lu: v.lu, d: avecGestesJours(d, gestesNotes(stockage), lu) } : null;
  } catch { return null; }
}

/**
 * La lecture du serveur, prête à remplacer l'écran. Un geste fait pendant qu'elle revenait n'y est pas : on attend qu'il soit parti,
 * puis on relit (3 fois au plus) ; jamais une carte cochée ou glissée qui revient en arrière. null = l'écran n'en veut plus.
 * @param {any} o outils de jour.js (api, gestes) @param {{ valable: () => boolean, occupe: () => boolean, pause?: number, attente?: number }} q
 */
export async function lireJours(o, { valable, occupe, pause = 400, attente = 20000 }) {
  const gestes = () => (o.gestes ? o.gestes() : { enVol: 0, dernier: 0 });
  for (let essai = 0; ; essai++) {
    const t0 = Date.now(), d = await o.api('&vue=huit');
    if (!valable()) return null;
    garder(d, t0);
    const limite = Date.now() + attente; // un envoi qui ne répond jamais ne bloque pas l'écran
    while (occupe() || (gestes().enVol > 0 && Date.now() < limite)) { await new Promise((ok) => setTimeout(ok, pause)); if (!valable()) return null; }
    if (gestes().dernier < t0 && !gestes().enVol) return d;
    if (essai >= 2 || gestes().enVol) return avecGestesJours(d, gestesNotes(), t0);
  }
}
