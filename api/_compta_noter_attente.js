// Lot noter-secours-1 (27/12/2026) : range en base des pièces déjà lues, déposées dans qg_etat sous « a-noter:<domaine>:<an>:<lot> »
// ({ domaine, an, nb_fichiers, nb_pieces, fichiers: [{ id, pieces }] }). Op « noterattente » (api/compta.js), robot compta-noter.yml.
// Tous les contrôles d'une pièce restent ceux de noterPieces (api/_compta_base.js), appelée telle quelle avec un dépôt fermé :
// - ajout seulement : une clé de pièces est créée si elle n'existe pas, l'index est écrit sous condition de sa date ; toute autre écriture lève une erreur ;
// - liens et verdicts jamais touchés : la banque est rendue absente à noterPieces, le robot « Classement » les refait à son passage ;
// - une épreuve en mémoire passe toujours avant ; « essayer » s'arrête là.
// Réponse : nombres et codes d'une liste fermée (CODES), jamais un nom, un montant, un id ni un message (journal GitHub public).
import { createHash } from 'node:crypto';
import { noterPieces, MAX_FICHIERS_LOT, MAX_PIECES } from './_compta_base.js';
import { depotSupabase } from './_pieces.js';
import { porteEcriture } from './_porte.js';

export const CLE_ATTENTE = 'a-noter:';
const DOMAINE = 'lmnp', LOT_MAX = 50, ESSAIS = 3;
/** Arrêts de l'envoi entier. */
export const ARRETS = Object.freeze(['demande-inconnue', 'rien-a-ranger', 'envoi-invalide', 'envoi-tronque', 'envoi-change', 'liste-absente', 'onedrive-muet', 'sauvegarde', 'base-muette', 'index-illisible', 'index-non-tenu']);
/** Raisons de refus d'un fichier. */
export const REFUS = Object.freeze(['jamais-lu', 'hors-liste', 'modifie', 'date-illisible', 'autre-annee', 'different', 'copie', 'copie-possible', 'concurrent', 'montant', 'date-piece', 'bien', 'autre']);
/** Nombres rendus. */
export const NOMBRES = Object.freeze(['fichiers', 'pieces', 'prets', 'pieces_pretes', 'ranges', 'pieces_rangees', 'deja', 'montants_verifies', 'sans_numero', 'sans_date', 'index_completes']);

/** Texte de refus de noterPieces → code ; un texte inconnu devient « autre », jamais recopié. @param {any} raison */
export function codeRefus(raison) {
  const r = String(raison || '');
  if (/^(cette )?empreinte /.test(r)) return 'jamais-lu';
  if (/^fichier hors de la liste suivie/.test(r)) return 'hors-liste';
  if (/^fichier (modifié|changé) depuis/.test(r)) return 'modifie';
  if (/^pièces non relues après écriture/.test(r)) return 'concurrent';
  const m = /^pièce \d+ : (montant|date|bien) /.exec(r);
  return m ? ({ montant: 'montant', date: 'date-piece', bien: 'bien' })[/** @type {'montant'|'date'|'bien'} */ (m[1])] : 'autre';
}

/** Texte JSON à clés triées : la base ne garde pas l'ordre des clés. @param {any} x @returns {string} */
const canonique = (x) => JSON.stringify(x, (_c, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
/** Empreinte courte de l'envoi : l'essai la rend, la vraie écriture l'exige. @param {any} v */
export const empreinteEnvoi = (v) => createHash('sha256').update(canonique(v)).digest('hex').slice(0, 16);

class Arret extends Error { /** @param {string} code */ constructor(code) { super(code); this.code = code; } }
const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);

/** L'envoi déposé, contrôlé en entier avant tout le reste. @param {any} v @param {number} an */
function controlerEnvoi(v, an) {
  if (v == null) throw new Arret('rien-a-ranger');
  if (!objet(v) || v.domaine !== DOMAINE || v.an !== an || !Array.isArray(v.fichiers)) throw new Arret('envoi-invalide');
  const f = /** @type {any[]} */ (v.fichiers);
  if (!f.every((x) => objet(x) && Array.isArray(x.pieces) && x.pieces.every(objet))) throw new Arret('envoi-invalide');
  if (!f.length || f.length !== v.nb_fichiers || f.reduce((n, x) => n + x.pieces.length, 0) !== v.nb_pieces) throw new Arret('envoi-tronque');
  if (f.length > MAX_FICHIERS_LOT || new Set(f.map((x) => x.id)).size !== f.length) throw new Arret('envoi-invalide');
  // une empreinte donnée à la main est refusée : seule la lecture du robot, relue en base, fait foi
  if (f.some((x) => typeof x.id !== 'string' || !/^[A-Za-z0-9!_-]+$/.test(x.id) || !x.pieces.length || x.pieces.length > MAX_PIECES || 'empreinte' in x)) throw new Arret('envoi-invalide');
  return f;
}

/** Date de modification dans OneDrive ; fichier absent = '' ; toute autre erreur est une panne. @param {string} id */
async function dateOneDrive(id) {
  const { jetonServeur } = await import('./_tri.js');
  const at = await jetonServeur('Files.Read.All offline_access');
  if (!at) throw new Error('jeton absent');
  const r = await fetch(`https://graph.microsoft.com/v1.0/me/drive/items/${encodeURIComponent(id)}?$select=lastModifiedDateTime`, { headers: { Authorization: `Bearer ${at}` }, signal: AbortSignal.timeout(15e3) });
  if (r.status === 404) return '';
  if (!r.ok) throw new Error(`OneDrive ${r.status}`);
  return String((await r.json()).lastModifiedDateTime || '');
}

/** Dates de tous les fichiers, quatre à la fois ; une panne qui dure arrête l'envoi avant toute écriture.
 * @param {string[]} ids @param {(id: string) => Promise<string>} lireDate @param {(ms: number) => Promise<any>} pause */
async function datesActuelles(ids, lireDate, pause) {
  const dates = new Map(), file = [...ids];
  const suivant = async () => {
    for (let id = file.shift(); id !== undefined; id = file.shift()) {
      for (let essai = 1; ; essai++) {
        try { dates.set(id, await lireDate(id)); break; } catch { if (essai === ESSAIS) { file.length = 0; throw new Arret('onedrive-muet'); } await pause(essai * 3000); }
      }
    }
  };
  await Promise.all([suivant(), suivant(), suivant(), suivant()]);
  return dates;
}

/**
 * Dépôt fermé donné à noterPieces : lectures réelles, liste suivie aux dates relues dans OneDrive, banque absente ; écritures en
 * mémoire (épreuve) ou par ajout. Liste blanche de méthodes : aucune autre écriture de la base n'est atteignable.
 * @param {any} base @param {{ an: number, dates: Map<string, string>, reel: boolean }} o
 */
function depotFerme(base, { an, dates, reel }) {
  const prefixe = `base-pieces:${DOMAINE}:${an}:`, index = `base-pieces-index:${DOMAINE}:${an}`, banque = `base-banque:${an}`, liste = `pieces-liste:${DOMAINE}:${an}`;
  /** @type {Map<string, any>} */ const memoire = new Map();
  /** @type {string|null} */ let majIndex = null;
  const vue = (/** @type {string} */ c, /** @type {any} */ v) => {
    if (c === banque) return null;
    if (c !== liste || !v || !Array.isArray(v.fichiers)) return v;
    return { ...v, fichiers: v.fichiers.map((/** @type {any} */ f) => (f && dates.has(f.id) ? { ...f, modifie: dates.get(f.id) } : f)) };
  };
  const lire = async (/** @type {string} */ c) => {
    if (memoire.has(c)) return memoire.get(c);
    if (c === banque) return null;
    if (c !== index) return vue(c, await base.etatLire(c));
    const l = await base.etatLireMaj(c);
    if (l && !Array.isArray(l.valeur?.ids)) throw new Arret('index-illisible'); // sans quoi il serait écrit par-dessus
    majIndex = l ? l.maj : null;
    return l ? l.valeur : null;
  };
  const ecrire = async (/** @type {string} */ c, /** @type {any} */ v) => {
    if (c !== index && !(c.startsWith(prefixe) && c.length > prefixe.length)) throw new Error('écriture hors des clés permises');
    if (!reel) return void memoire.set(c, v);
    // faux = la clé existe ou l'index a changé : rien n'est écrit, noterPieces relit et le voit (fichier refusé, ou index relu puis complété)
    await base.etatEcrireSi(c, v, c === index ? majIndex : null);
  };
  return {
    memoire, etatLire: lire, etatEcrire: ecrire,
    lire: (/** @type {string[]} */ ids) => base.lire(ids),
    async etatPlusieurs(/** @type {string[]} */ cles) {
      const l = [...new Set(cles)], reste = l.filter((c) => !memoire.has(c) && c !== index && c !== banque);
      const lus = reste.length ? (typeof base.etatPlusieurs === 'function' ? await base.etatPlusieurs(reste) : new Map(await Promise.all(reste.map(async (c) => /** @type {[string, any]} */ ([c, await base.etatLire(c)]))))) : new Map();
      const out = new Map();
      for (const c of l) out.set(c, lus.has(c) ? vue(c, lus.get(c)) : await lire(c));
      return out;
    },
    async etatEcrirePlusieurs(/** @type {[string, any][]} */ paires) { for (const [c, v] of paires) await ecrire(c, v); }
  };
}

const reduit = (/** @type {any} */ n) => String(n ?? '').normalize('NFD').replace(/[^A-Za-z0-9]/g, '').toLowerCase();
/** Même facture sous deux fichiers : même date et même montant, sauf deux numéros présents et différents. @param {any} a @param {any} b */
const memeFacture = (a, b) => !!a.date && !!a.montant && a.date === b.date && a.montant === b.montant && !(reduit(a.numero) && reduit(b.numero) && reduit(a.numero) !== reduit(b.numero));

/** Fichiers rangés mais absents de l'index : ajoutés avec leur vrai nombre de pièces, sans rien retirer. @param {any} base @param {number} an @param {Map<string, number>} nombres @param {string} le */
async function completerIndex(base, an, nombres, le) {
  const cle = `base-pieces-index:${DOMAINE}:${an}`;
  for (let essai = 0; essai < ESSAIS; essai++) {
    const l = await base.etatLireMaj(cle), avant = l ? l.valeur : { ids: [], nb: {} };
    if (!Array.isArray(avant?.ids)) throw new Arret('index-illisible');
    const manquent = [...nombres].filter(([id]) => !avant.ids.includes(id));
    if (!manquent.length) return 0;
    const apres = { ...avant, ids: [...avant.ids, ...manquent.map(([id]) => id)], nb: { ...(avant.nb || {}), ...Object.fromEntries(manquent) }, maj: le };
    if (await base.etatEcrireSi(cle, apres, l ? l.maj : null)) return manquent.length;
  }
  throw new Arret('index-non-tenu');
}

/**
 * @param {any} demande { mode: 'essayer'|'ranger', an, lot, envoi? } ; envoi = empreinte courte rendue par l'essai, exigée pour ranger
 * @param {{ depot?: any, porte?: () => Promise<any>, lireDate?: (id: string) => Promise<string>, pause?: (ms: number) => Promise<any>, maintenant?: () => string }} [o]
 */
export async function noterAttente(demande, { depot, porte = porteEcriture, lireDate = dateOneDrive, pause = (ms) => new Promise((ok) => setTimeout(ok, ms)), maintenant = () => new Date().toISOString() } = {}) {
  try {
    const { mode, an, lot, envoi } = objet(demande) ? demande : /** @type {any} */ ({});
    const reel = mode === 'ranger';
    if (!['essayer', 'ranger'].includes(mode) || !Number.isInteger(an) || an < 2000 || an > 2100 || !Number.isInteger(lot) || lot < 1 || lot > LOT_MAX || (reel && !/^[0-9a-f]{16}$/.test(String(envoi)))) throw new Arret('demande-inconnue');
    const base = depot || depotSupabase(), valeur = await base.etatLire(`${CLE_ATTENTE}${DOMAINE}:${an}:${lot}`), fichiers = controlerEnvoi(valeur, an), empreinte = empreinteEnvoi(valeur);
    if (reel && envoi !== empreinte) throw new Arret('envoi-change');
    try { await porte(); } catch { throw new Arret('sauvegarde'); }
    const liste = await base.etatLire(`pieces-liste:${DOMAINE}:${an}`);
    if (!liste || !Array.isArray(liste.fichiers) || !liste.fichiers.length) throw new Arret('liste-absente');
    const dates = await datesActuelles(fichiers.map((f) => f.id), lireDate, pause);

    /** @type {Map<string, string>} */ const refus = new Map(); // id → code
    const lisibles = fichiers.filter((f) => Number.isFinite(Date.parse(String(dates.get(f.id)))) || (refus.set(f.id, 'date-illisible'), false));
    // épreuve en mémoire de tous les fichiers : les pièces telles qu'elles seraient rangées
    const epreuve = depotFerme(base, { an, dates, reel: false });
    /** @type {Map<string, any>} */ const lignes = new Map();
    /** @type {Map<string, number>} */ const verifies = new Map(); // montants retrouvés dans le texte, comptés par noterPieces
    if (lisibles.length) {
      const r = /** @type {any} */ (await noterPieces({ domaine: DOMAINE, an, fichiers: lisibles }, { depot: epreuve, porte: async () => {}, maintenant, relireModifie: async (id) => String(dates.get(id)) }));
      if (r.erreur || !Array.isArray(r.resultats) || r.erreur_index) throw new Error('épreuve refusée');
      for (const x of r.resultats) { if (x.ok) { lignes.set(x.id, epreuve.memoire.get(`base-pieces:${DOMAINE}:${an}:${x.id}`)); verifies.set(x.id, x.montants_verifies); } else refus.set(x.id, codeRefus(x.raison)); }
    }
    // déjà rangé (même année ou années voisines), puis copies
    const [avant, meme, apres] = await Promise.all([an - 1, an, an + 1].map((a) => base.etatPrefixe(`base-pieces:${DOMAINE}:${a}:`)));
    const voisins = new Set([...avant, ...apres].map((g) => String(g?.fichier))), ici = new Map(meme.map((/** @type {any} */ g) => [String(g?.fichier), g]));
    const connus = [...avant, ...meme, ...apres].filter(objet), deja = new Map(), neufs = [];
    const pieces = (/** @type {any} */ g) => (Array.isArray(g.pieces) ? g.pieces : []).filter(objet);
    for (const f of lisibles) {
      const g = lignes.get(f.id), la = ici.get(f.id);
      if (!g) continue;
      if (la) {
        if (la.empreinte === g.empreinte && canonique(la.pieces) === canonique(g.pieces)) deja.set(f.id, g.pieces.length); else refus.set(f.id, 'different');
      } else if (voisins.has(f.id)) refus.set(f.id, 'autre-annee');
      else if (connus.some((c) => c.empreinte === g.empreinte)) refus.set(f.id, 'copie');
      else if (connus.some((c) => pieces(c).some((/** @type {any} */ a) => g.pieces.some((/** @type {any} */ b) => memeFacture(a, b))))) refus.set(f.id, 'copie-possible');
      else { neufs.push(f); connus.push(g); }
    }

    /** @type {Record<string, any>} */ const n = Object.fromEntries(NOMBRES.map((k) => [k, 0]));
    if (reel) {
      const le = maintenant();
      if (neufs.length) {
        const r = /** @type {any} */ (await noterPieces({ domaine: DOMAINE, an, fichiers: neufs }, { depot: depotFerme(base, { an, dates, reel: true }), porte, maintenant: () => le, relireModifie: async (id) => String(dates.get(id)) }));
        if (r.erreur || !Array.isArray(r.resultats)) throw new Error('écriture refusée');
        for (const x of r.resultats) if (!x.ok) { refus.set(x.id, codeRefus(x.raison)); lignes.delete(x.id); }
      }
      // relu dans la vraie base ; l'index est complété pour les fichiers déjà rangés qui y manquent (passage coupé)
      const ecrits = neufs.filter((f) => lignes.has(f.id)), relus = await base.etatPrefixe(`base-pieces:${DOMAINE}:${an}:`);
      const vrais = new Map(relus.map((/** @type {any} */ g) => [String(g?.fichier), pieces(g).length]));
      n.ranges = ecrits.filter((f) => vrais.get(f.id) === f.pieces.length).length;
      n.pieces_rangees = ecrits.reduce((s, f) => s + (vrais.get(f.id) || 0), 0);
      if (n.ranges !== ecrits.length) throw new Error('pièces non relues');
      n.index_completes = await completerIndex(base, an, new Map([...deja, ...ecrits.map((f) => /** @type {[string, number]} */ ([f.id, f.pieces.length]))]), le);
    }
    const prets = neufs.filter((f) => lignes.has(f.id)), vues = prets.flatMap((f) => lignes.get(f.id).pieces);
    Object.assign(n, { fichiers: fichiers.length, pieces: valeur.nb_pieces, prets: prets.length, pieces_pretes: vues.length, deja: deja.size,
      montants_verifies: prets.reduce((s, f) => s + (verifies.get(f.id) || 0), 0), sans_numero: vues.filter((p) => !reduit(p.numero)).length, sans_date: vues.filter((p) => !p.date).length });
    /** @type {Record<string, number>} */ const parCode = {};
    for (const c of refus.values()) parCode[c] = (parCode[c] || 0) + 1;
    return { ok: !refus.size, etat: reel ? 'range' : 'essai', envoi: empreinte, nombres: n, refus: parCode };
  } catch (e) {
    return { ok: false, etat: e instanceof Arret ? e.code : 'base-muette' };
  }
}
