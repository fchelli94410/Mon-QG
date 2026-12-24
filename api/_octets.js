// Octets vraiment reçus du réseau, compressés, par hôte (lot mesure-compta-1, 24/12/2026) : ce que les offres gratuites comptent. Mesure
// de Node (« resource », encodedBodySize), plus 1 ko par requête pour les en-têtes. Mesure seulement : jamais une erreur, jamais une attente
// longue. Pas vu : un corps de réponse jamais lu. L'entrée arrive APRÈS la lecture : lire() attend un tour, puis vide l'observateur.
// « base au plus » : des appels en même temps se comptent l'un l'autre (quatre ensemble : jusqu'à 4 fois).
import { PerformanceObserver } from 'node:perf_hooks';

const EN_TETES = 1000;
/** @type {Map<string, { octets: number, requetes: number }>} */ const totaux = new Map();

/** @param {any[]} entrees */
function ajouter(entrees) {
  for (const e of entrees) {
    let hote; try { hote = new URL(e.name).host; } catch { continue; }
    const t = totaux.get(hote) || { octets: 0, requetes: 0 };
    totaux.set(hote, { octets: t.octets + (Number(e.encodedBodySize) || 0) + EN_TETES, requetes: t.requetes + 1 });
  }
}
/** @type {PerformanceObserver | null} */ let observateur = null;
try { observateur = new PerformanceObserver((l) => ajouter(l.getEntries())); observateur.observe({ type: 'resource' }); } catch { observateur = null; }

/** Total reçu d'un hôte depuis le départ du programme ; null = adresse absente ou illisible. @param {string | undefined} adresse */
export async function lire(adresse) {
  try {
    const hote = new URL(String(adresse || '').trim()).host;
    await new Promise((ok) => setImmediate(ok));
    if (observateur) ajouter(observateur.takeRecords());
    return totaux.get(hote) || { octets: 0, requetes: 0 };
  } catch { return null; }
}

export const EN_TETE = 'x-qg-base-octets';
/** « octets;requêtes » de l'en-tête ; null = absent ou illisible. @param {any} texte */
export function lireEnTete(texte) {
  const m = /^(\d{1,12});(\d{1,9})$/.exec(String(texte ?? ''));
  return m ? { octets: Number(m[1]), requetes: Number(m[2]) } : null;
}

/**
 * Enveloppe d'une fonction de l'appli : la fonction répond à un tampon ; on mesure ce que la base a envoyé pendant la demande, puis la
 * vraie réponse part avec l'en-tête (jamais sur un refus 401). Si le serveur a déjà répondu lui-même (délai dépassé), rien de plus.
 * Demandes en même temps : comptées l'une chez l'autre, donc trop, jamais trop peu.
 * @param {(req: any, res: any) => Promise<any>} faire @param {() => string | undefined} base
 */
export function avecMesure(faire, base) {
  return async (/** @type {any} */ req, /** @type {any} */ res) => {
    const avant = await lire(base());
    /** @type {[string, any][]} */ const entetes = [];
    /** @type {any[] | null} */ let retenu = null;
    const tampon = { statusCode: 200, setHeader(/** @type {string} */ k, /** @type {any} */ v) { entetes.push([k, v]); }, end(/** @type {any[]} */ ...a) { retenu ||= a; } };
    await faire(req, tampon);
    const apres = avant && tampon.statusCode !== 401 ? await lire(base()) : null;
    if (!retenu || res.headersSent) return;
    res.statusCode = tampon.statusCode;
    for (const [k, v] of entetes) res.setHeader(k, v);
    if (avant && apres) { try { res.setHeader(EN_TETE, `${apres.octets - avant.octets};${apres.requetes - avant.requetes}`); } catch { /* la réponse part sans la mesure */ } }
    res.end(.../** @type {any[]} */ (retenu));
  };
}

/** Compte d'un programme, imprimé à sa sortie et tous les 200 appels (un travail annulé n'a pas de sortie propre).
 * @param {{ adresse: string, dire?: (m: string) => void }} o */
export function compteur({ adresse, dire = console.log }) {
  const c = { envoye: 0, recu: 0, base: 0, appels: 0, finis: 0, sansMesure: 0, sansLecture: 0 };
  const mo = (/** @type {number} */ o) => (o / 1e6).toFixed(1);
  const bilan = () => `transfert par l’appli : hébergement ${mo(c.recu + c.envoye)} Mo, base au plus ${mo(c.base)} Mo, ${c.appels} appels, dont ${c.sansMesure} sans mesure de la base, ${c.sansLecture} sans lecture de la base vue, ${c.appels - c.finis} interrompus`;
  return {
    bilan,
    /** @param {string | undefined} corps */
    depart(corps) {
      if (!c.appels) process.once('exit', () => dire(bilan()));
      c.appels++; c.envoye += corps ? Buffer.byteLength(corps) : 0;
    },
    /** rend la mesure de cet appel et le total du programme, pour le plafond @param {string | null | undefined} enTete */
    async fini(enTete) {
      const b = lireEnTete(enTete), t = await lire(adresse);
      c.finis++; if (t) c.recu = Math.max(c.recu, t.octets);
      if (!b) c.sansMesure++; else { c.base += b.octets; if (!b.requetes) c.sansLecture++; }
      if (c.finis % 200 === 0) dire(`${bilan()} (en cours)`);
      return { mesure: b ? b.octets : null, hebergement: c.recu + c.envoye };
    }
  };
}
