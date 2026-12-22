// Lot tickets-1 (écran « Papiers à valider ») : marques posées par deux lecteurs sur les tickets d'une page qui en porte plusieurs.
// places-tickets:<empreinte du fichier> = { maj, marques: { <clé de réponse>: { demander, page, zone, lectures, le } } }
// Rien d'autre n'est écrit : ni pièce, ni preuve, ni lien. Règles : compta/preuves/place-ticket.js.
import { depotSupabase } from './_pieces.js';
import { porteEcriture, enFile } from './_porte.js';
import { lireGroupe, montantEnCentimes, piecesDeLAnnee } from './_compta_base.js';
import { CLE_SCAN } from './_compta_scans.js';
import { cleReponse, sansPreuve } from '../compta/preuves/a-valider.js';
import { CLE_PLACES, EFFACE, marqueLisible, memePlace, resteDemande, seRecouvrent, zoneOk } from '../compta/preuves/place-ticket.js';

const jourParis = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
const marquesDe = (/** @type {any} */ x) => (x && x.marques && typeof x.marques === 'object' && !Array.isArray(x.marques) ? x.marques : {});

/** marques des fichiers donnés, par clé de réponse ; marque illisible = absente (écran comme avant) @param {any} depot @param {string[]} shas @returns {Promise<Map<string, import('../compta/preuves/place-ticket.js').Marque>>} */
export async function lireMarques(depot, shas) {
  const r = new Map(), uniques = [...new Set(shas)];
  for (let i = 0; i < uniques.length; i += 40) for (const x of (await lireGroupe(depot, uniques.slice(i, i + 40).map((s) => CLE_PLACES + s))).values()) for (const [k, v] of Object.entries(marquesDe(x))) { const m = marqueLisible(v); if (m) r.set(k, m); }
  return r;
}

/** un ticket de l'envoi → { p, marque } (marque null = retirée) ou { erreur } @param {any} t @param {any[]} pieces @param {any} scan @param {string} le @param {string} aujourdhui @returns {{ erreur: string } | { p: any, marque: any }} */
function lireTicket(t, pieces, scan, le, aujourdhui) {
  const non = (/** @type {string} */ x) => ({ erreur: x });
  if (!t || typeof t !== 'object' || !Number.isInteger(t.rang) || typeof t.demander !== 'boolean') return non('rang et demander (vrai ou faux) sont obligatoires');
  const ps = pieces.filter((p) => p.rang === t.rang), p = ps[0];
  if (!p) return non('pièce inconnue dans ce fichier, ou déjà prouvée');
  if (ps.some((x) => cleReponse(x) !== cleReponse(p))) return non('plusieurs pièces notées à ce rang : note à refaire');
  if (t.lectures === undefined) return t.demander ? { p, marque: null } : non('deux lectures obligatoires pour ne plus demander un ticket');
  if (!Array.isArray(t.lectures) || t.lectures.length !== 2 || t.lectures.some((/** @type {any} */ l) => !l || typeof l !== 'object')) return non('deux lectures attendues');
  const noms = t.lectures.map((/** @type {any} */ l) => String(l.lecteur || '').trim());
  if (noms.some((/** @type {string} */ n) => !n) || noms[0].toLowerCase() === noms[1].toLowerCase()) return non('deux lecteurs différents attendus');
  const lectures = t.lectures.map((/** @type {any} */ l, /** @type {number} */ i) => ({ lecteur: noms[i].slice(0, 60), montant: l.montant === EFFACE ? EFFACE : montantEnCentimes(l.montant), date: l.date }));
  if (!t.demander) { const r = resteDemande(p, lectures, aujourdhui); if (r) return non(`reste demandé, ${r}`); }
  const [a, b] = t.lectures.map((/** @type {any} */ l) => l.place), net = lectures.map((/** @type {any} */ l) => ({ lecteur: l.lecteur, ...(l.montant === null ? {} : { montant: l.montant }), ...(typeof l.date === 'string' && l.date.length <= 10 ? { date: l.date } : {}) }));
  if (a === undefined && b === undefined) return t.demander ? non('place du ticket attendue des deux lecteurs') : { p, marque: { demander: false, page: null, zone: null, lectures: net, le } };
  if (!zoneOk(a) || !zoneOk(b)) return non('place attendue des deux lecteurs : [gauche, haut, droite, bas], de 0 à 1, 3 % de la page au moins de chaque côté');
  if (!memePlace(a, b)) return non('les deux lecteurs ne montrent pas le même endroit');
  if (!/\.pdf$/i.test(String(p.nom || ''))) return non('place refusée : photo, son sens dépend du navigateur');
  const page = t.lectures[0].page;
  if (page !== t.lectures[1].page) return non('les deux lecteurs ne donnent pas la même page');
  if (!Number.isInteger(page) || page < 1 || !scan || !Array.isArray(scan.pages1) || page > scan.pages1.length) return non('page absente du fichier, ou fichier pas encore lu par le robot');
  if (Number.isInteger(p.page) && p.page !== page) return non('page différente de la note');
  // la place gardée contient les deux : le total n'est jamais coupé
  return { p, marque: { demander: t.demander, page, zone: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])], lectures: net, le } };
}

/**
 * Outil noter_places_tickets : tout l'envoi ou rien.
 * @param {any} b { an, empreinte, tickets: [{ rang, demander, lectures: [{ lecteur, montant, date, page, place }] }] }
 * @param {{ depot?: any, porte?: () => Promise<any>, maintenant?: () => string, aujourdhui?: string }} [o]
 */
export async function noterPlacesTickets(b, { depot = depotSupabase(), porte = porteEcriture, maintenant = () => new Date().toISOString(), aujourdhui = jourParis() } = {}) {
  const an = /^20\d\d$/.test(String(b && b.an)) ? Number(b.an) : null, sha = String((b && b.empreinte) || '');
  if (!an || !/^[0-9a-f]{64}$/.test(sha) || !Array.isArray(b.tickets) || !b.tickets.length || b.tickets.length > 20) return { erreur: 'année, empreinte du fichier et 1 à 20 tickets attendus ; rien écrit' };
  return enFile(CLE_PLACES + sha, async () => {
    const pieces = (await piecesDeLAnnee(depot, an, null, { notees: true })).filter((p) => p.empreinte_fichier === sha && sansPreuve(p));
    const lus = await lireGroupe(depot, [CLE_SCAN + sha, CLE_PLACES + sha]), le = maintenant(), marques = { ...marquesDe(lus.get(CLE_PLACES + sha)) }, faits = /** @type {string[]} */ ([]);
    for (const t of b.tickets) {
      const r = lireTicket(t, pieces, lus.get(CLE_SCAN + sha) || null, le, aujourdhui), nom = `ticket ${t && t.rang}`;
      if ('erreur' in r) return { erreur: `${nom} : ${r.erreur} ; rien écrit` };
      const cle = cleReponse(r.p);
      if (faits.includes(cle)) return { erreur: `${nom} : deux fois dans l'envoi ; rien écrit` };
      faits.push(cle);
      if (r.marque) marques[cle] = r.marque; else delete marques[cle];
    }
    // une ancienne marque (pièce notée autrement depuis) ne compte plus
    const actives = pieces.filter((p, i, l) => l.findIndex((x) => cleReponse(x) === cleReponse(p)) === i).map((p) => ({ rang: p.rang, cle: cleReponse(p), m: marqueLisible(marques[cleReponse(p)]) })).filter((x) => x.m && x.m.zone);
    for (const x of actives) for (const y of actives) if (x.cle < y.cle && faits.some((c) => c === x.cle || c === y.cle) && x.m?.page === y.m?.page && seRecouvrent(/** @type {any} */ (x.m).zone, /** @type {any} */ (y.m).zone)) return { erreur: `tickets ${x.rang} et ${y.rang} : même endroit de la page ; rien écrit` };
    await porte();
    await depot.etatEcrire(CLE_PLACES + sha, { maj: le, marques });
    const relu = marquesDe(await depot.etatLire(CLE_PLACES + sha));
    if (faits.some((c) => (marques[c] ? !relu[c] || relu[c].le !== marques[c].le || relu[c].demander !== marques[c].demander : relu[c]))) return { erreur: 'écriture non relue : à refaire' };
    return { ok: true, tickets: faits.length, encore_demandes: b.tickets.filter((/** @type {any} */ t) => t.demander).length };
  });
}
