// Lot arret-compta-2 (24/12/2026) : un robot compta s'arrête AVANT de dépasser la place accordée à son passage par « garde-fou.mjs
// debut-compta » (plafonds : config/transfert.json, jamais ici). Fichier d'accord partagé par les programmes du passage, nombres seulement.
//   - pris = le plus grand des deux : octets par l'hébergement, octets sortis de la base (réponse sans mesure = la place d'un appel)
//   - avant chaque appel : pris + une place par appel en vol + la sienne doivent tenir ; sinon il attend un appel en vol de CE programme ;
//     plus aucun en vol = fin du programme, code 1 (rouge = alerte, surveillance.yml)
// Pas d'accord écrit, ou fichier abîmé = aucun appel. Sans GARDE_COMPTA (PC, essais) : rien ne change.
import { readFileSync, renameSync, writeFileSync } from 'node:fs';

const mo = (/** @type {number} */ o) => (o / 1e6).toFixed(1);
const nombre = (/** @type {any} */ x) => Number.isFinite(x) && x >= 0;
/** connexion jamais ouverte : rien n'est parti, rien à compter */
const PAS_PARTIE = ['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'UND_ERR_CONNECT_TIMEOUT'];

/** @typedef {{ accorde: number, appel: number, hebergement: number, base: number, enVol: number, nuit: boolean, arret?: boolean }} Accord */
/** Contenu du fichier d'accord ; lève s'il est abîmé. @param {string} texte @returns {Accord} */
export function lireAccord(texte) {
  const a = JSON.parse(texte);
  if (!a || !(a.accorde > 0) || !(a.appel > 0) || ![a.accorde, a.appel, a.hebergement, a.base, a.enVol].every(nombre)) throw new Error('accord illisible');
  return a;
}
/** ce que le passage a pris, appels sans réponse compris @param {Accord} a */
export const pris = (a) => Math.max(a.hebergement, a.base + a.enVol * a.appel);

/**
 * Octets de base à compter pour un appel fini : mesurés, 0 si la base n'a pas pu être lue, sinon la place d'un appel.
 * @param {{ mesure: number | null, statut?: number, erreur?: any, appel: number }} o
 */
export function coutBase({ mesure, statut, erreur, appel }) {
  if (mesure !== null) return mesure;
  if (statut === 401 || statut === 402 || PAS_PARTIE.includes(erreur?.cause?.code)) return 0; // refus avant l'appli, ou jamais parti
  return appel;
}

/** @param {{ chemin?: string, dire?: (m: string) => void, sortir?: (code: number) => any }} o */
export function plafond({ chemin, dire = console.log, sortir = (code) => process.exit(code) }) {
  /** @type {Accord | null} */ let a = null;
  let enVol = 0, sansMesure = 0, depart = 0;
  /** @type {(() => void)[]} */ let attentes = [];
  /** @type {(() => void)[]} */ const avant = [];
  const arreter = (/** @type {string} */ phrase) => {
    for (const f of avant) { try { f(); } catch { /* l'arrêt passe d'abord */ } }
    dire(`::error::${phrase}`);
    sortir(1);
    throw new Error('arrêt du robot'); // jamais atteint en vrai : le programme est sorti
  };
  const ecrire = () => {
    try { writeFileSync(`${chemin}.tmp`, JSON.stringify({ ...a, enVol })); renameSync(`${chemin}.tmp`, String(chemin)); } catch { arreter('garde-fou : compte du passage impossible à écrire, aucun appel de plus'); }
  };
  return {
    /** arrêt rouge du passage entier, pour une autre raison que le plafond : ses programmes suivants (étapes always()) ne demandent plus rien ;
     * mémoire gardée @param {string} phrase */
    arreterPassage(phrase) { if (a) { a = { ...a, arret: true }; ecrire(); } arreter(phrase); },
    /** à faire juste avant l'arrêt (mémoire sur place) ; synchrone @param {() => void} f */
    avantArret(f) { avant.push(f); },
    /** attend une place, ou arrête le programme @param {AbortSignal} [signal] */
    async place(signal) {
      if (!chemin) return;
      if (!a) {
        let lu; try { lu = lireAccord(readFileSync(chemin, 'utf8')); } catch { return arreter('garde-fou : aucune place accordée à ce passage, aucun appel à l’appli'); }
        if (lu.arret) return arreter('passage déjà arrêté par un programme précédent, aucun appel de plus à l’appli');
        a = { ...lu, base: lu.base + lu.enVol * lu.appel, enVol: 0 }; // appels d'un programme précédent restés sans réponse : comptés, jamais attendus
        depart = a.hebergement;
      }
      for (;;) {
        signal?.throwIfAborted();
        const dejaPris = Math.max(a.hebergement, a.base);
        if (dejaPris + (enVol + 1) * a.appel <= a.accorde) break;
        if (!enVol) return arreter(`arrêt avant la limite gratuite : ${mo(dejaPris)} Mo pris sur ${mo(a.accorde)} accordés à ce passage, dont ${sansMesure} réponse(s) sans mesure ; rien de plus n’est demandé à l’appli (config/transfert.json)`);
        await new Promise((ok) => { attentes.push(() => ok(null)); });
      }
      enVol++;
      ecrire();
    },
    /** lot pj-gardees-1 : un appel facultatif qui rapporte ces octets tient-il, une place d'appel restant gardée pour la suite du passage ? Sans fichier
     * d'accord (PC, essais) : toujours. @param {number} [octets] */
    permet(octets = 0) { return !chemin || !a || Math.max(a.hebergement + octets, a.base) + (enVol + 2) * a.appel <= a.accorde; },
    /** Mo pris et accordés, pour le journal ; null = aucune mesure */
    dit() { return !chemin || !a ? null : `${mo(Math.max(a.hebergement, a.base))} Mo pris sur ${mo(a.accorde)}`; },
    /** place d'une pièce facultative dans un passage entier, en octets */
    piecePlusGrosse() { return !chemin || !a ? Infinity : a.accorde - 2 * a.appel; },
    /** @param {{ mesure: number | null, statut?: number, erreur?: any, hebergement: number }} o hebergement : total de ce programme */
    rendre({ mesure, statut, erreur, hebergement }) {
      if (!a) return;
      const cout = coutBase({ mesure, statut, erreur, appel: a.appel });
      if (mesure === null && cout) sansMesure++;
      enVol--; a.base += cout; a.hebergement = Math.max(a.hebergement, depart + hebergement);
      ecrire();
      // après l'appelant de cet appel : un arrêt ne coupe jamais le traitement d'une réponse déjà reçue
      const l = attentes; attentes = []; if (l.length) setImmediate(() => { for (const f of l) f(); });
    }
  };
}
