// Lot base 1 (20/12/2026, plan de la base v4 jugé « pro », hors dépôt : cause-profonde/plan-base/plan-v4.md).
// Faits prouvés de la compta, rangés en AJOUT SEUL, indépendamment du stockage (qg_etat aujourd'hui ; tables SQL de
// docs/schema-compta-faits.sql si elles sont appliquées un jour : même interface { inserer, lire, tranche }).
//   doc:<sha>:<version_lecteur>                       document lu (le texte intégral reste dans texte-piece:<sha>)
//   fait:<type>:<sha>:<p<page>r<rang> | o<position>>:<version_lecteur>   UNE valeur IMPRIMÉE, recopiée telle quelle
//   jeu:<robot>:<exercice>:<empreinte du contenu>     tout ce qu'un robot CALCULE ou TRANCHE (règle + entrées)
//   fin:<robot>:<exercice>:<horodatage ISO>           écrite en dernier par un passage complet ({ jeu, version_code, compteurs })
// Règles : une clé écrite n'est jamais remplacée (même contenu = rien ; autre contenu = erreur) ; un fait ne porte aucun
// champ déduit (entité, bien, nature, exercice, intermédiaire : ce sont des sorties du jeu) ; montants en centimes entiers ;
// une lecture par tranche qui atteint son plafond lève une erreur (jamais de coupure silencieuse).
// Seul ce module écrit ces préfixes (test anti-contournement : tests/compta-faits.test.js).
import { createHash } from 'node:crypto';

export const PREFIXES_FAITS = ['doc:', 'fait:', 'jeu:', 'fin:'];
const SHA = /^[0-9a-f]{64}$/;
const MOT = /^[a-z][a-z0-9-]{0,39}$/;
const VERSION = /^[A-Za-z0-9._-]{1,40}$/;
const DEDUITS = ['entite', 'bien', 'nature', 'exercice', 'intermediaire', 'compte_pcg'];
const PLAFOND = 50000;

// JSON à clés triées : même contenu = même texte = même empreinte
const canonique = (v) => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
const empreinte = (v) => createHash('sha256').update(canonique(v)).digest('hex');
const verifier = (ok, m) => { if (!ok) throw new Error(m); };

export function cleDoc(sha, version) {
  verifier(SHA.test(String(sha)), 'doc : sha invalide'); verifier(VERSION.test(String(version)), 'doc : version du lecteur invalide');
  return `doc:${sha}:${version}`;
}

/** @param {{ type: string, sha: string, page?: number, rang?: number, position?: number, version: string }} f */
export function cleFait({ type, sha, page, rang, position, version }) {
  verifier(MOT.test(String(type)), 'fait : type invalide (minuscules, chiffres, tirets)');
  verifier(SHA.test(String(sha)), 'fait : sha invalide');
  verifier(VERSION.test(String(version)), 'fait : version du lecteur invalide');
  const entier = (n) => Number.isInteger(n) && n > 0;
  let lieu;
  if (entier(page) && entier(rang)) lieu = `p${page}r${rang}`;
  else if (typeof position === 'number' && Number.isInteger(position) && position >= 0) lieu = `o${position}`;
  else throw new Error('fait sans source : page + rang, ou position dans le texte gardé, obligatoires');
  return `fait:${type}:${sha}:${lieu}:${version}`;
}

// Un fait ne garde que des valeurs imprimées ; un champ déduit est refusé (il appartient au jeu du robot), à toute profondeur,
// quelle que soit l'écriture (majuscules, accents) ; montant en centimes entiers ; aucune valeur undefined (perdue en JSON)
const nomSimple = (k) => String(k).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
const DEDUITS_SIMPLES = new Set(DEDUITS.map(nomSimple));
export function valeurFait(v) {
  verifier(v && typeof v === 'object' && !Array.isArray(v), 'fait : valeur = objet');
  const parcourir = (o) => {
    if (o === undefined) throw new Error('fait : valeur undefined refusée');
    if (!o || typeof o !== 'object') return;
    for (const [k, x] of Object.entries(o)) {
      verifier(!Array.isArray(o) ? !DEDUITS_SIMPLES.has(nomSimple(k)) : true, `fait : « ${k} » est déduit, il va dans le jeu du robot, jamais dans le fait`);
      parcourir(x);
    }
  };
  parcourir(v);
  if ('montant' in v && v.montant !== null) verifier(Number.isInteger(v.montant), 'fait : montant en centimes entiers');
  return { ...v };
}
const FORME = {
  doc: /^doc:[0-9a-f]{64}:[A-Za-z0-9._-]{1,40}$/,
  fait: /^fait:[a-z][a-z0-9-]{0,39}:[0-9a-f]{64}:(p[1-9]\d*r[1-9]\d*|o\d+):[A-Za-z0-9._-]{1,40}$/,
  jeu: /^jeu:([a-z][a-z0-9-]{0,39}):(\d{4}):[0-9a-f]{64}$/,
  fin: /^fin:[a-z][a-z0-9-]{0,39}:\d{4}:\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/
};
// contrôle complet d'une paire avant écriture : forme de la clé, contenu du fait, empreinte du jeu, jeu de la fin
function controlerPaire([k, v]) {
  const p = String(k).split(':')[0];
  verifier(FORME[p] && FORME[p].test(k), `clé ${String(k).slice(0, 60)} : forme refusée (préfixe non réservé aux faits ou source absente)`);
  const sansUndefined = (o) => o !== undefined && (!o || typeof o !== 'object' || Object.values(o).every(sansUndefined));
  verifier(sansUndefined(v), `clé ${String(k).slice(0, 40)} : valeur undefined refusée (perdue en JSON)`);
  if (p === 'fait') valeurFait(v);
  if (p === 'jeu') { const [, robot, ex] = /** @type {RegExpExecArray} */ (FORME.jeu.exec(k)); verifier(cleJeu(robot, Number(ex), v) === k, `jeu ${k.slice(0, 40)} : empreinte différente du contenu`); }
  if (p === 'fin') verifier(v && FORME.jeu.test(String(v.jeu)), 'fin : clé de jeu absente ou invalide');
}

export const cleJeu = (robot, exercice, contenu) => {
  verifier(MOT.test(String(robot)), 'jeu : robot invalide'); verifier(Number.isInteger(exercice), 'jeu : exercice invalide');
  return `jeu:${robot}:${exercice}:${empreinte(contenu)}`;
};

export const cleFin = (robot, exercice, quand = new Date()) => {
  verifier(MOT.test(String(robot)), 'fin : robot invalide'); verifier(Number.isInteger(exercice), 'fin : exercice invalide');
  return `fin:${robot}:${exercice}:${quand.toISOString()}`;
};

/**
 * @param {{ inserer: (p: [string, any][]) => Promise<Set<string>>, lire: (c: string[]) => Promise<Map<string, any>>, tranche: (prefixe: string, max: number) => Promise<{ cle: string, valeur: any }[]> }} stockage
 */
export function creerFaits(stockage) {
  const tranche = async (prefixe, { max = PLAFOND } = {}) => {
    const l = await stockage.tranche(prefixe, max + 1);
    verifier(l.length <= max, `tranche ${prefixe} : plafond de ${max} lignes atteint (lecture incomplète, rien n'est rendu)`);
    return l;
  };
  return {
    /** @param {[string, any][]} paires */
    async ajouter(paires) {
      for (const paire of paires) controlerPaire(paire);
      verifier(new Set(paires.map(([k]) => k)).size === paires.length, 'ajout : clé en double dans le même envoi');
      // une fin ne vise qu'un jeu déjà écrit ou écrit dans le même envoi (jeux d'abord, fin ensuite)
      const finsJeux = paires.filter(([k]) => k.startsWith('fin:')).map(([, v]) => v.jeu).filter((j) => !paires.some(([k]) => k === j));
      if (finsJeux.length) { const lu = await stockage.lire(finsJeux); for (const j of finsJeux) verifier(lu.has(j), `fin : jeu ${j.slice(0, 40)} introuvable`); }
      const ordre = [...paires].sort(([a], [b]) => (a.startsWith('fin:') ? 1 : 0) - (b.startsWith('fin:') ? 1 : 0));
      const ecrites = await stockage.inserer(ordre);
      const deja = paires.filter(([k]) => !ecrites.has(k));
      if (deja.length) {
        const lu = await stockage.lire(deja.map(([k]) => k));
        for (const [k, v] of deja) verifier(lu.has(k) && canonique(lu.get(k)) === canonique(v), `ajout seul : ${k.slice(0, 60)} existe déjà avec un autre contenu (une correction = nouvelle version ou nouveau jeu)`);
      }
      return { ecrites: ecrites.size, deja: deja.length };
    },
    lire: (cles) => stockage.lire(cles),
    tranche,
    // jeu actif = celui de la fin la plus récente ; un passage sans fin n'est jamais lu
    async jeuActif(robot, exercice) {
      const fins = await tranche(`fin:${robot}:${exercice}:`, { max: 5000 });
      if (!fins.length) return null;
      const der = fins.reduce((a, b) => (a.cle > b.cle ? a : b));
      const cle = der.valeur && der.valeur.jeu;
      const v = (await stockage.lire([cle])).get(cle);
      verifier(v !== undefined, `fin ${der.cle} : jeu ${String(cle).slice(0, 40)} introuvable`);
      return { cle, valeur: v };
    }
  };
}

// Stockage en mémoire (tests) : même contrat que les autres
export function stockageMemoire() {
  const m = new Map();
  return {
    async inserer(paires) { const out = new Set(); for (const [k, v] of paires) if (!m.has(k)) { m.set(k, JSON.parse(JSON.stringify(v))); out.add(k); } return out; },
    async lire(cles) { const out = new Map(); for (const k of cles) if (m.has(k)) out.set(k, m.get(k)); return out; },
    async tranche(prefixe, max) { return [...m].filter(([k]) => k.startsWith(prefixe)).sort(([a], [b]) => (a < b ? -1 : 1)).slice(0, max).map(([cle, valeur]) => ({ cle, valeur })); }
  };
}

// Stockage qg_etat (PostgREST) : POST ignore-duplicates + return=representation (seules les lignes vraiment insérées
// reviennent) ; lecture par tranche gte/lt sur la clé primaire (jamais de « like »), par pages de 1 000 ; lots de 40 clés.
export function stockageQgEtat(opts = {}) {
  const url = () => (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const cle = () => (process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim();
  const appel = async (chemin, init = {}) => {
    if (!url() || !cle()) throw new Error('base pas branchée (SUPABASE_URL / SUPABASE_SERVICE_KEY)');
    const r = await (opts.fetch || fetch)(`${url()}/rest/v1/${chemin}`, { ...init, headers: { apikey: cle(), Authorization: 'Bearer ' + cle(), 'Content-Type': 'application/json', ...(init.headers || {}) } });
    const t = await r.text();
    if (!r.ok) throw new Error(`base ${r.status} ${t.slice(0, 160)}`);
    return t ? JSON.parse(t) : null;
  };
  // borne haute d'une tranche : le préfixe dont le dernier caractère est augmenté d'un cran
  const fin = (p) => p.slice(0, -1) + String.fromCharCode(p.charCodeAt(p.length - 1) + 1);
  return {
    async inserer(paires) {
      const out = new Set(), maj = new Date().toISOString();
      for (let i = 0; i < paires.length; i += 200) {
        const lot = paires.slice(i, i + 200).map(([c, valeur]) => ({ cle: c, valeur, maj }));
        const r = await appel('qg_etat?on_conflict=cle', { method: 'POST', body: JSON.stringify(lot), headers: { Prefer: 'resolution=ignore-duplicates,return=representation' } });
        for (const l of r || []) out.add(l.cle);
      }
      return out;
    },
    async lire(cles) {
      const out = new Map(), liste = [...new Set(cles.filter(Boolean))];
      const lots = [];
      for (let i = 0; i < liste.length; i += 40) lots.push(liste.slice(i, i + 40).map((x) => `"${String(x).replace(/["\\]/g, '')}"`).join(','));
      const res = await Promise.all(lots.map((lot) => appel(`qg_etat?select=cle,valeur&cle=in.(${encodeURIComponent(lot)})`)));
      for (const r of res) for (const l of r || []) out.set(l.cle, l.valeur);
      return out;
    },
    // pagination par clé (cle > dernière lue), arrêt sur une page vide seulement : une page courte (limite du serveur)
    // ne coupe jamais la lecture
    async tranche(prefixe, max) {
      const out = [];
      let apres = null;
      while (out.length < max) {
        const bas = apres === null ? `cle=gte.${encodeURIComponent(prefixe)}` : `cle=gt.${encodeURIComponent(apres)}`;
        const l = (await appel(`qg_etat?select=cle,valeur&${bas}&cle=lt.${encodeURIComponent(fin(prefixe))}&order=cle&limit=1000`)) || [];
        if (!l.length) break;
        out.push(...l);
        apres = l[l.length - 1].cle;
      }
      return out.slice(0, max);
    }
  };
}
