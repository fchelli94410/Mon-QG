// Lot base 1 (20/12/2026, plan de la base v4 jugé « pro », hors dépôt : cause-profonde/plan-base/plan-v4.md).
// Faits prouvés de la compta, rangés en AJOUT SEUL, indépendamment du stockage (qg_etat aujourd'hui ; tables SQL de
// docs/schema-compta-faits.sql si elles sont appliquées un jour : même interface { inserer, lire, tranche }).
//   doc:<sha>:<version_lecteur>                       document lu (le texte intégral reste dans texte-piece:<sha>)
//   fait:<type>:<sha>:<p<page>r<rang> | o<position>>:<version_lecteur>   UNE valeur IMPRIMÉE, recopiée telle quelle
//   jeu:<robot>:<exercice>:<empreinte du contenu>     tout ce qu'un robot CALCULE ou TRANCHE (règle + entrées)
//   fin:<robot>:<exercice>:<horodatage ISO>           écrite en dernier par un passage complet ({ jeu, version_code, compteurs })
// Règles : une clé écrite n'est jamais remplacée (même contenu = rien ; autre contenu = erreur, contrôlée AVANT toute écriture) ;
// un fait ne porte que des champs imprimés (liste blanche ; entité, bien, nature, exercice... sont des sorties du jeu) ;
// montants en centimes entiers ; fins écrites en dernier ;
// une lecture par tranche qui atteint son plafond lève une erreur (jamais de coupure silencieuse).
// Seul ce module écrit ces préfixes (test anti-contournement : tests/compta-faits.test.js).
import { createHash } from 'node:crypto';

export const PREFIXES_FAITS = ['doc:', 'fait:', 'jeu:', 'fin:'];
const SHA = /^[0-9a-f]{64}$/;
const MOT = /^[a-z][a-z0-9-]{0,39}$/;
const VERSION = /^[A-Za-z0-9._-]{1,40}$/;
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

// Un fait ne garde que des valeurs IMPRIMÉES : liste BLANCHE de champs (relecture 2 : une liste noire laissait passer
// « annee », « societe », « bien_id »...). Tout autre champ imprimé va dans « champs » (texte, nombre entier ou date).
// Tout champ dont le nom contient « montant » est en centimes entiers. Aucune valeur undefined, NaN ou fonction.
const CHAMPS_FAIT = new Set(['libelle_imprime', 'tiers_imprime', 'reference', 'date', 'periode_imprimee', 'montant', 'devise', 'compte_fec', 'sens_fec', 'journal_fec', 'champs', 'texte_sha']);
const CHAMPS_DOC = new Set(['nom', 'sources', 'modifie', 'pages', 'origine', 'version_code', 'texte_sha']);
// objets simples et tableaux seulement (une Map, une Date ou une classe sont refusées : rangées vides en JSON)
const JSON_SUR = (o) => o === null || typeof o === 'string' || typeof o === 'boolean' || (typeof o === 'number' && Number.isFinite(o)) || (typeof o === 'object' && (Array.isArray(o) || Object.getPrototypeOf(o) === Object.prototype) && Object.values(o).every(JSON_SUR));
// noms de champs déduits, refusés aussi dans « champs » (relecture 3), quelle que soit l'écriture
const MOTS_DEDUITS = ['entite', 'bien', 'exercice', 'annee', 'societe', 'nature', 'intermediaire', 'comptepcg', 'categorie', 'classement', 'logement', 'proprietaire', 'year', 'property', 'company', 'entity', 'category', 'owner', 'lot'];
const nomSimple = (k) => String(k).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
const dateVraie = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;
// relecture 4 : chaque champ permis a son TYPE (un objet glissé dans « reference » portait des valeurs déduites)
const TEXTE = (x) => x === null || typeof x === 'string';
const TYPES_FAIT = { libelle_imprime: TEXTE, tiers_imprime: TEXTE, reference: TEXTE, date: TEXTE, periode_imprimee: TEXTE, montant: () => true /* contrôlé par montantsEntiers */, devise: TEXTE, compte_fec: TEXTE, sens_fec: TEXTE, journal_fec: TEXTE, texte_sha: (x) => typeof x === 'string' && SHA.test(x), champs: (x) => x !== null && typeof x === 'object' && !Array.isArray(x) };
const TYPES_DOC = { nom: (x) => typeof x === 'string', sources: (x) => Array.isArray(x) && x.every((y) => typeof y === 'string'), modifie: TEXTE, pages: (x) => x === null || (Number.isInteger(x) && x >= 0), origine: (x) => typeof x === 'string', version_code: TEXTE, texte_sha: (x) => x === null || (typeof x === 'string' && /^[0-9a-f]{64}$/.test(x)) };
const typer = (v, types, quoi) => { for (const [k, x] of Object.entries(v)) verifier(types[k](x), `${quoi} : « ${k} » de type invalide`); };
function champsListe(v, permis, quoi) {
  verifier(v && typeof v === 'object' && !Array.isArray(v), `${quoi} : valeur = objet`);
  for (const k of Object.keys(v)) verifier(permis.has(k), `${quoi} : champ « ${k} » refusé (liste blanche ; un champ déduit va dans le jeu du robot)`);
}
// jeu et fin : TOUT nombre est entier (centimes, taux en dix-millièmes) ; fait : les champs « montant* » en centimes
const toutEntier = (o, quoi) => { for (const [k, x] of Object.entries(o || {})) { if (/montant|total|debit|credit|solde/i.test(k) && x !== null && typeof x !== 'object') verifier(Number.isInteger(x), `${quoi} : « ${k} » en centimes entiers (jamais en texte)`); if (typeof x === 'number') verifier(Number.isInteger(x), `${quoi} : « ${k} » nombre entier (centimes) attendu`); if (x && typeof x === 'object') toutEntier(x, quoi); } };
const montantsEntiers = (o, quoi) => { for (const [k, x] of Object.entries(o || {})) { if (/montant/i.test(k) && x !== null) verifier(Number.isInteger(x), `${quoi} : « ${k} » en centimes entiers`); if (x && typeof x === 'object') montantsEntiers(x, quoi); } };
export function valeurFait(v) {
  champsListe(v, CHAMPS_FAIT, 'fait'); typer(v, TYPES_FAIT, 'fait');
  if (v.champs !== undefined) {
    verifier(v.champs && typeof v.champs === 'object' && !Array.isArray(v.champs), 'fait : champs = objet');
    for (const [c, x] of Object.entries(v.champs)) {
      verifier(!MOTS_DEDUITS.some((m) => nomSimple(c).includes(m)), `fait : champs.« ${c} » est déduit, il va dans le jeu du robot`);
      verifier(x === null || typeof x === 'string' || Number.isInteger(x), 'fait : champs = textes ou entiers imprimés');
    }
  }
  montantsEntiers(v, 'fait');
  if (v.date !== undefined && v.date !== null) verifier(dateVraie(v.date), 'fait : date AAAA-MM-JJ réelle');
  return { ...v };
}
export function valeurDoc(v) {
  champsListe(v, CHAMPS_DOC, 'doc'); typer(v, TYPES_DOC, 'doc');
  verifier(typeof v.nom === 'string' && v.nom.length > 0, 'doc : nom obligatoire');
  verifier(['texte', 'ocr', 'tableur'].includes(v.origine), 'doc : origine = texte, ocr ou tableur');
  return { ...v };
}
export const FORME = {
  doc: /^doc:[0-9a-f]{64}:[A-Za-z0-9._-]{1,40}$/,
  fait: /^fait:[a-z][a-z0-9-]{0,39}:[0-9a-f]{64}:(p[1-9]\d*r[1-9]\d*|o\d+):[A-Za-z0-9._-]{1,40}$/,
  jeu: /^jeu:([a-z][a-z0-9-]{0,39}):(\d{4}):[0-9a-f]{64}$/,
  fin: /^fin:[a-z][a-z0-9-]{0,39}:\d{4}:\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/
};
// contrôle complet d'une paire avant écriture : forme de la clé, contenu du fait, empreinte du jeu, jeu de la fin
function controlerPaire([k, v]) {
  const p = String(k).split(':')[0];
  verifier(FORME[p] && FORME[p].test(k), `clé ${String(k).slice(0, 60)} : forme refusée (préfixe non réservé aux faits ou source absente)`);
  verifier(JSON_SUR(v), `clé ${String(k).slice(0, 40)} : valeur non JSON (undefined, NaN, fonction) refusée`);
  if (p === 'fait') { valeurFait(v); if (/:o\d+:[^:]+$/.test(k)) verifier(v.texte_sha, 'fait par position : empreinte du texte (texte_sha) obligatoire'); }
  if (p === 'doc') valeurDoc(v);
  if (p === 'jeu' || p === 'fin') toutEntier(v, p);
  if (p === 'jeu') { const [, robot, ex] = /** @type {RegExpExecArray} */ (FORME.jeu.exec(k)); verifier(cleJeu(robot, Number(ex), v) === k, `jeu ${k.slice(0, 40)} : empreinte différente du contenu`); }
  if (p === 'fin') {
    verifier(v && FORME.jeu.test(String(v.jeu)), 'fin : clé de jeu absente ou invalide');
    // relecture 2 : une fin vise un jeu du MÊME robot et du MÊME exercice, jamais datée dans le futur
    const [, robot, ex, quand] = /** @type {RegExpExecArray} */ (/^fin:([^:]+):(\d{4}):(.+)$/.exec(k));
    verifier(String(v.jeu).startsWith(`jeu:${robot}:${ex}:`), 'fin : le jeu visé est d’un autre robot ou d’un autre exercice');
    verifier(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{3})?Z$/.test(quand) && dateVraie(quand.slice(0, 10)) && !Number.isNaN(Date.parse(quand)), 'fin : horodatage ISO réel obligatoire');
    verifier(Date.parse(quand) <= Date.now() + 5 * 60000, 'fin : date dans le futur refusée');
  }
}

// Garde commune (relecture 5) : tout autre écrivain de qg_etat l'appelle avant d'écrire ; une clé de fait n'est écrite que par ajouter()
export function refuserClesFaits(cles) {
  for (const c of cles || []) if (PREFIXES_FAITS.some((p) => String(c).startsWith(p))) throw new Error(`clé ${String(c).slice(0, 40)} : réservée à api/_faits.js (ajout seul)`);
}
/** Écriture PostgREST dans qg_etat (POST, PATCH, DELETE) : clés du corps et filtre sur « cle » contrôlés.
 * Filtres permis : cle=eq.<clé>, cle=in.(<clés>), cle=like.<préfixe>* (préfixe qui ne peut toucher aucune clé de fait) ; tout autre refusé. */
export function garderEcritureEtat(chemin, methode, corps) {
  const c = String(chemin).replace(/^\/+/, '');
  if (!/^qg_etat(\?|$)/i.test(c) || String(methode || 'GET').toUpperCase() === 'GET') return;
  const meth = String(methode).toUpperCase();
  // relecture 7 (MOYEN) : barre oblique inverse refusée (échappement PostgREST) ; corps objet contrôlé ; PATCH et DELETE filtrés par « cle »
  verifier(!c.includes('\\') && !decodeURIComponent(c).includes('\\'), 'qg_etat : barre oblique inverse refusée dans le chemin');
  const cles = (Array.isArray(corps) ? corps : corps && typeof corps === 'object' && 'cle' in corps ? [corps] : []).map((x) => x && x.cle);
  const filtre = new URLSearchParams(c.split('?')[1] || '').get('cle');
  if (filtre !== null) {
    if (filtre.startsWith('eq.')) cles.push(filtre.slice(3));
    else if (filtre.startsWith('in.(') && filtre.endsWith(')')) cles.push(...filtre.slice(4, -1).split(',').map((x) => x.trim().replace(/^"(.*)"$/, '$1')));
    else if (filtre.startsWith('like.')) {
      const debut = filtre.slice(5).split(/[*%_]/)[0];
      verifier(debut.length > 0 && !PREFIXES_FAITS.some((p) => p.startsWith(debut) || debut.startsWith(p)), 'qg_etat : « like » qui peut toucher une clé de fait refusé');
    } else verifier(false, 'qg_etat : filtre de clé non permis (eq, in ou like seulement)');
  } else verifier(meth === 'POST' && cles.length > 0 && cles.every((x) => typeof x === 'string'), 'qg_etat : écriture sans clé nommée refusée (PATCH et DELETE filtrés par « cle »)');
  refuserClesFaits(cles);
}
// début de toutes les clés de jeu d'un robot pour un exercice (lecture)
/** @param {string} robot @param {number} exercice @returns {string} */
export const prefixeJeu = (robot, exercice) => `jeu:${robot}:${exercice}:`;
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
    verifier(PREFIXES_FAITS.some((p) => String(prefixe).startsWith(p)) && Number.isInteger(max) && max > 0, 'tranche : préfixe de faits et plafond entier obligatoires');
    const l = await stockage.tranche(prefixe, max + 1);
    verifier(l.length <= max && l.every((x) => String(x.cle).startsWith(prefixe)), `tranche ${prefixe} : plafond de ${max} lignes atteint (lecture incomplète, rien n'est rendu)`);
    return l;
  };
  /** dernière marque de fin, sans lire son jeu @param {string} robot @param {number} exercice @returns {Promise<{ cle: string, valeur: any } | null>} */
  const derniereFin = async (robot, exercice) => {
    verifier(MOT.test(String(robot)) && Number.isInteger(exercice), 'jeuActif : robot et exercice invalides');
    const fins = await tranche(`fin:${robot}:${exercice}:`, { max: 5000 });
    return fins.length ? fins.reduce((a, b) => (a.cle > b.cle ? a : b)) : null;
  };
  // lot societes-base : jeu actif et moment où il a été rangé (dans la clé de sa fin)
  /** @type {(robot: string, exercice: number) => Promise<{ cle: string, valeur: any, le: string } | null>} */
  const jeuActifDate = async (robot, exercice) => {
    const der = await derniereFin(robot, exercice);
    if (!der) return null;
    const cle = der.valeur && der.valeur.jeu;
    const v = (await stockage.lire([cle])).get(cle);
    verifier(v !== undefined, `fin ${der.cle} : jeu ${String(cle).slice(0, 40)} introuvable`);
    return { cle, valeur: v, le: der.cle.split(':').slice(3).join(':') };
  };
  return {
    /** @param {[string, any][]} paires */
    async ajouter(paires) {
      for (const paire of paires) controlerPaire(paire);
      verifier(new Set(paires.map(([k]) => k)).size === paires.length, 'ajout : clé en double dans le même envoi');
      // relecture 3 : tout est contrôlé AVANT la moindre écriture (contenu existant différent = rien n'est écrit) ;
      // puis docs, faits et jeux ; les fins en dernier, seulement si le reste est écrit sans conflit
      const existant = await stockage.lire(paires.map(([k]) => k));
      for (const [k, v] of paires) verifier(!existant.has(k) || canonique(existant.get(k)) === canonique(v), `ajout seul : ${k.slice(0, 60)} existe déjà avec un autre contenu (une correction = nouvelle version ou nouveau jeu) : rien n'est écrit`);
      const finsJeux = paires.filter(([k]) => k.startsWith('fin:')).map(([, v]) => v.jeu).filter((j) => !paires.some(([k]) => k === j));
      if (finsJeux.length) { const lu = await stockage.lire(finsJeux); for (const j of finsJeux) verifier(lu.has(j), `fin : jeu ${j.slice(0, 40)} introuvable`); }
      const envoyer = async (lot) => {
        if (!lot.length) return 0;
        const ecrites = await stockage.inserer(lot);
        const deja = lot.filter(([k]) => !ecrites.has(k));
        // course avec un autre écrivain entre la lecture et l'écriture : relu et comparé
        if (deja.length) { const lu = await stockage.lire(deja.map(([k]) => k)); for (const [k, v] of deja) verifier(lu.has(k) && canonique(lu.get(k)) === canonique(v), `ajout seul : ${k.slice(0, 60)} écrit entre-temps avec un autre contenu`); }
        return ecrites.size;
      };
      const n = (await envoyer(paires.filter(([k]) => !k.startsWith('fin:')))) + (await envoyer(paires.filter(([k]) => k.startsWith('fin:'))));
      return { ecrites: n, deja: paires.length - n };
    },
    lire: (cles) => stockage.lire(cles),
    tranche,
    // faits d'un document (clé doc:<sha>:<version>) lus par la même version de lecteur, en [clé, valeur]
    async faitsDuDoc(type, cleDocument, { max = PLAFOND } = {}) {
      const m = /^doc:([^:]+):([^:]+)$/.exec(String(cleDocument));
      if (!m || !MOT.test(String(type)) || !SHA.test(m[1]) || !VERSION.test(m[2])) throw new Error('faitsDuDoc : type ou clé de document invalide');
      const [, sha, version] = m;
      const l = await tranche(`fait:${type}:${sha}:`, { max });
      return l.filter((x) => x.cle.endsWith(`:${version}`)).map((x) => /** @type {[string, any]} */ ([x.cle, x.valeur]));
    },
    // jeu actif = celui de la fin la plus récente ; un passage sans fin n'est jamais lu
    async jeuActif(robot, exercice) {
      const x = await jeuActifDate(robot, exercice);
      return x && { cle: x.cle, valeur: x.valeur };
    },
    jeuActifDate,
    // lot valider-societe-1 : clé du jeu actif seulement, son contenu n'est pas téléchargé
    /** @param {string} robot @param {number} exercice @returns {Promise<string | null>} */
    async cleActive(robot, exercice) { const f = await derniereFin(robot, exercice); return f ? (f.valeur && f.valeur.jeu) || null : null; },
    // lot jeu-neuf-societes-1 : un jeu de ce robot et de cet exercice est encore en base, même sans sa marque de fin (lu seulement quand la marque manque)
    /** @param {string} robot @param {number} exercice @returns {Promise<boolean>} */
    async jeuEnBase(robot, exercice) {
      verifier(MOT.test(String(robot)) && Number.isInteger(exercice), 'jeuEnBase : robot et exercice invalides');
      const prefixe = prefixeJeu(robot, exercice), l = await stockage.tranche(prefixe, 1);
      verifier(l.every((x) => String(x.cle).startsWith(prefixe)), 'jeuEnBase : lecture hors du préfixe');
      return l.length > 0;
    },
    // lot 74b : jeu désigné par la dernière fin de CHAQUE robot de l'exercice, et toutes les fiches de documents (lecture seule)
    /** @param {number} exercice @returns {Promise<Map<string, string>>} robot → clé du jeu */
    async derniersJeux(exercice) {
      const fins = /** @type {Map<string, { cle: string, jeu: string }>} */ (new Map());
      for (const { cle, valeur } of await tranche('fin:')) {
        const [, robot, an] = cle.split(':'), a = fins.get(robot);
        if (Number(an) === exercice && (!a || cle > a.cle)) fins.set(robot, { cle, jeu: String(valeur && valeur.jeu) });
      }
      return new Map([...fins].map(([robot, x]) => [robot, x.jeu]));
    },
    /** @returns {Promise<{ cle: string, valeur: any }[]>} */
    fichesDocuments: () => tranche('doc:')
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
// reviennent) ; lecture par tranche « like » sur le préfixe, pagination par clé (cle=gt.), par pages de 1 000 ; lots de 40 clés.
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
        // relecture 2 : « like » sur le préfixe (juste quel que soit le classement de la base ; gte/lt rendait 0 ligne avec un
        // classement non C) ; préfixes de faits = [a-z0-9:-] seulement, donc sans joker ; pagination par clé dans le même ordre
        verifier(/^[a-z0-9:.TZ-]+$/.test(prefixe), 'tranche : préfixe invalide');
        const apresQ = apres === null ? '' : `&cle=gt.${encodeURIComponent(apres)}`;
        const l = (await appel(`qg_etat?select=cle,valeur&cle=like.${encodeURIComponent(prefixe)}*${apresQ}&order=cle&limit=1000`)) || [];
        if (!l.length) break;
        out.push(...l);
        apres = l[l.length - 1].cle;
      }
      return out.slice(0, max);
    }
  };
}
