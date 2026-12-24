// Lot 74a-archive (étape 74, 23/12/2026) : copie de sécurité de chaque pièce notée d'un exercice (base-pieces, toutes sociétés), liée
// ou non, dans un dossier OneDrive par exercice. L'appli ne transporte aucun contenu : OneDrive copie lui-même, le robot « Archive des
// pièces » (compta/archive/archive.mjs) lit l'original puis la copie sur un lien temporaire et recalcule l'empreinte SHA-256.
//   GET  /api/compta?op=archive&an=AAAA&quoi=original|copie&sha=…[&rang=N]&lien=1   lien temporaire (rang : même contenu rangé à plusieurs endroits)
//   POST /api/compta?op=archive&an=AAAA  { mode: 'etat' } | { mode: 'copier', sha, taille, quickXor } | { mode: 'noter', copies: [...] }
// Le robot n'envoie qu'une empreinte, une taille et l'empreinte Microsoft lues par lui : jamais un identifiant, un nom ni un dossier.
// Écrit une seule clé : archive-pieces:<an> { garder_jusqu_au, copies: { <sha>: { taille, quickXor, le } }, maj }. Rien n'est jamais supprimé.
// Lot 74b : s'y ajoute tout document (fiche doc:) cité par le dernier jeu de chaque robot de l'exercice : sociétés, relevés de banque.
// Copie de sécurité dans le même OneDrive, pas un archivage légal. Cas : docs/lancements/LOT-74a-archive.json et LOT-74b-archive-societes.json.
import { createRequire } from 'node:module';
import { dossierProfil } from './_config.js';
import { nomArchive, empreinteDuNom } from './_archive_nom.js';
import { g, cheminApi } from './_jsonsur.js';
import { lienFichier } from './_onedrive_lien.js';
import { piecesDeLAnnee, faitsDe } from './_compta_base.js';
import { depotSupabase } from './_pieces.js';

const req = createRequire(import.meta.url);
const CFG = req('../config/archive.json');
const CLASSEMENTS = Object.keys(req('../config/classement-entites.json').entites).map((e) => `classement-${e.toLowerCase()}`);
const VIREMENT_INTERNE = 8; // famille de preuve (config/classement-entites.json) : prouvé par les relevés des deux comptes
const G = 'https://graph.microsoft.com/v1.0';
const SHA = /^[0-9a-f]{64}$/;
export const cleArchive = (/** @type {number} */ an) => `archive-pieces:${an}`;
const dossierDe = (/** @type {number} */ an) => `${dossierProfil('claude')}/${CFG.dossier}/${an}`;
const annee = (/** @type {any} */ an) => Number.isInteger(an) && an >= 2000 && an <= 2100;

/** erreur à code fixe (journal public) */
class Arret extends Error {}
const CODES = ['aucune-piece', 'aucun-jeu', 'jeu-absent', 'liens-absents', 'dossier-partage', 'liste-incomplete', 'dossier-non-cree', 'acces-refuse'];
/** @param {any} e @returns {string} */
const codeDe = (e) => (e instanceof Arret && CODES.includes(e.message) ? e.message : e && e.reconnect ? 'acces-refuse' : 'injoignable');

const dormirVrai = (/** @type {number} */ ms) => new Promise((ok) => setTimeout(ok, ms));
/** POST Graph : 3 essais sur 429 et 5xx (sauf stockage plein), avec l'attente demandée (10 s au plus)
 * @param {string} at @param {string} url @param {any} corps @param {(ms: number) => Promise<any>} dormir @returns {Promise<Response>} */
async function poster(at, url, corps, dormir) {
  for (let essai = 1; ; essai++) {
    const r = await fetch(G + url, { method: 'POST', headers: { Authorization: `Bearer ${at}`, 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
    if (essai >= 3 || r.status === 507 || (r.status !== 429 && r.status < 500)) return r;
    const s = Number(r.headers.get('retry-after'));
    await dormir(s > 0 ? Math.min(s * 1000, 10000) : essai * 600);
  }
}

/** un passage demande un lien par fichier : la base n'est relue qu'à chaque « etat », sinon gardée 5 minutes en mémoire
 * @type {WeakMap<object, { an: number, le: number, v: Promise<any> }>} */
const GARDEES = new WeakMap();
const GARDE_MS = 300000;
/** @type {any} */ let depotCommun = null;
const depotParDefaut = () => (depotCommun ||= depotSupabase());
/** @param {any} depot @param {number} an @param {boolean} [relire] @returns {ReturnType<typeof lirePieces>} */
function piecesNotees(depot, an, relire = false) {
  const a = GARDEES.get(depot);
  if (!relire && a && a.an === an && Date.now() - a.le < GARDE_MS) return a.v;
  const v = lirePieces(depot, an);
  GARDEES.set(depot, { an, le: Date.now(), v });
  v.catch(() => GARDEES.delete(depot)); // une lecture ratée n'est jamais gardée
  return v;
}
/** pièces notées de l'exercice : empreinte → fichiers d'origine (tous gardés) @param {any} depot @param {number} an */
async function lirePieces(depot, an) {
  const pieces = await piecesDeLAnnee(depot, an, null, { notees: true });
  if (!pieces.length) throw new Arret('aucune-piece');
  /** @type {Map<string, Map<string, string>>} */ const parSha = new Map();
  /** @type {Set<string>} */ const sans = new Set();
  for (const p of pieces) {
    if (!p.empreinte_fichier) { sans.add(`${p.domaine}:${p.fichier}`); continue; }
    if (!parSha.has(p.empreinte_fichier)) parSha.set(p.empreinte_fichier, new Map());
    /** @type {Map<string, string>} */ (parSha.get(p.empreinte_fichier)).set(p.fichier, String(p.nom || ''));
  }
  const jeux = await documentsDesJeux(depot, an);
  for (const [sha, { nom, ids }] of jeux.docs) {
    if (!ids.size) { sans.add(`fiche ${sha}`); continue; }
    const m = parSha.get(sha) || new Map();
    for (const id of ids) if (!m.has(id)) m.set(id, nom);
    parSha.set(sha, m);
  }
  return { pieces, parSha, sans: sans.size, jeux: { documents: jeux.docs.size, reliees: jeux.reliees, docSansFiche: jeux.docSansFiche, relieesSansDoc: jeux.relieesSansDoc, sansClassement: jeux.sansClassement } };
}

/** documents cités par le dernier jeu de chaque robot de l'exercice : empreinte → { nom, ids OneDrive }. Un document = une empreinte qui a
 * une fiche doc: ; écrite « doc:<empreinte> » ou « compte|<empreinte>|rang » (relevé d'une ligne) sans fiche = comptée, jamais tue.
 * @param {any} depot @param {number} an */
async function documentsDesJeux(depot, an) {
  const faits = faitsDe(depot);
  if (!faits) throw new Arret('aucun-jeu');
  const [derniers, fiches] = await Promise.all([faits.derniersJeux(an), faits.fichesDocuments()]);
  if (!derniers.size) throw new Arret('aucun-jeu');
  const lus = await faits.lire([...derniers.values()]);
  /** @type {Map<string, { nom: string, ids: Set<string> }>} */ const connus = new Map(), docs = new Map();
  for (const { cle, valeur } of fiches) {
    const sha = cle.split(':')[1], d = connus.get(sha) || { nom: String((valeur && valeur.nom) || ''), ids: new Set() };
    for (const id of (valeur && valeur.sources) || []) if (id) d.ids.add(String(id));
    connus.set(sha, d);
  }
  /** @type {Set<string>} */ const sansFiche = new Set();
  for (const jeu of derniers.values()) {
    const v = lus.get(jeu);
    if (!v || typeof v !== 'object') throw new Arret('jeu-absent');
    for (const m of JSON.stringify(v).matchAll(/(doc:|\||(?<![0-9a-f]))([0-9a-f]{64})(?![0-9a-f])(\|)?/g)) {
      const d = connus.get(m[2]);
      if (d) docs.set(m[2], d); else if (m[1].startsWith('doc') || (m[1] === '|' && m[3])) sansFiche.add(m[2]);
    }
    identifiants(v, connus);
  }
  let reliees = 0, relieesSansDoc = 0, sansClassement = 0;
  for (const robot of CLASSEMENTS) {
    const v = lus.get(String(derniers.get(robot)));
    if (!v || !Array.isArray(v.lignes) || !Array.isArray(v.colonnes)) { sansClassement++; continue; }
    const [statut, famille, preuve] = ['statut', 'famille', 'preuve'].map((c) => v.colonnes.indexOf(c));
    if (statut < 0 || famille < 0 || preuve < 0) { sansClassement++; continue; }
    for (const l of v.lignes) {
      if (l[statut] !== 'reliee') continue;
      reliees++;
      if (Number(l[famille]) !== VIREMENT_INTERNE && !(String(l[preuve] ?? '').match(/[0-9a-f]{64}/g) || []).some((s) => docs.has(s))) relieesSansDoc++;
    }
  }
  return { docs, docSansFiche: sansFiche.size, reliees, relieesSansDoc, sansClassement };
}
/** un original redéposé a un nouvel identifiant, écrit seulement dans le jeu à côté du document ({ doc, id }) : ajouté aux sources
 * @param {any} v @param {Map<string, { ids: Set<string> }>} connus */
function identifiants(v, connus) {
  if (!v || typeof v !== 'object') return;
  const d = typeof v.doc === 'string' && typeof v.id === 'string' && /^[A-Z0-9!]{10,}$/.test(v.id) && connus.get(v.doc.split(':')[1]);
  if (d) d.ids.add(v.id);
  for (const x of Object.values(v)) identifiants(x, connus);
}
/** nom d'une nouvelle copie : extension du premier original ; une copie présente se reconnaît à son empreinte, pas à son extension @param {string} sha @param {Map<string, string>} sources */
const nomDe = (sha, sources) => nomArchive(sha, sources.get([...sources.keys()].sort()[0]));

/** dossier d'archive de l'exercice : { id, disque } ou null s'il n'existe pas ; lui ou un dossier parent partagé = arrêt
 * @param {string} at @param {number} an */
async function dossierArchive(at, an) {
  const noms = dossierDe(an).split('/');
  const niveaux = await Promise.all(noms.map((_, i) => g(at, `${cheminApi(noms.slice(0, i + 1).join('/'))}?$select=id,folder,shared,parentReference`)));
  if (niveaux.some((x) => x && x.shared)) throw new Arret('dossier-partage');
  const d = niveaux[niveaux.length - 1];
  if (!d) return null;
  return { id: String(d.id), disque: d.parentReference && d.parentReference.driveId };
}
/** copies présentes, par empreinte écrite dans leur nom ; une page manquante = arrêt, jamais une liste partielle @param {string} at @param {string} id */
async function listerCopies(at, id) {
  /** @type {Map<string, { id: string, taille: number, quickXor: string | null }>} */ const out = new Map();
  let url = `/me/drive/items/${encodeURIComponent(id)}/children?$select=id,name,size,file&$top=200`;
  while (url) {
    const r = await g(at, url);
    if (!r || !Array.isArray(r.value)) throw new Arret('liste-incomplete');
    for (const f of r.value) { const sha = f.file && empreinteDuNom(f.name); if (sha) out.set(sha, { id: String(f.id), taille: f.size, quickXor: (f.file.hashes && f.file.hashes.quickXorHash) || null }); }
    url = r['@odata.nextLink'] || '';
  }
  return out;
}
/** liste gardée 5 minutes pour relire les copies seulement : jamais avant une demande de copie ni une note, oubliée à chaque état
 * @type {WeakMap<object, { an: number, le: number, v: Promise<Map<string, { id: string }>> }>} */
const LISTES = new WeakMap();
/** @param {any} depot @param {string} at @param {number} an @returns {Promise<Map<string, { id: string }>>} */
function copiesGardees(depot, at, an) {
  const a = LISTES.get(depot);
  if (a && a.an === an && Date.now() - a.le < GARDE_MS) return a.v;
  const v = dossierArchive(at, an).then((d) => (d ? listerCopies(at, d.id) : new Map()));
  LISTES.set(depot, { an, le: Date.now(), v });
  v.catch(() => LISTES.delete(depot));
  return v;
}
/** crée le dossier, niveau par niveau ; un niveau déjà là (409) est gardé @param {string} at @param {number} an @param {(ms: number) => Promise<any>} dormir */
async function creerDossier(at, an, dormir) {
  let parent = '';
  for (const nom of dossierDe(an).split('/')) {
    const r = await poster(at, `${parent ? cheminApi(parent) + ':' : '/me/drive/root'}/children`, { name: nom, folder: {}, '@microsoft.graph.conflictBehavior': 'fail' }, dormir);
    if (!r.ok && r.status !== 409) throw new Arret('dossier-non-cree');
    parent += (parent ? '/' : '') + nom;
  }
  const d = await dossierArchive(at, an);
  if (!d) throw new Arret('dossier-non-cree');
  return d;
}

/**
 * Lien temporaire de l'original (rang : 1er, 2e… endroit où ce contenu est rangé) ou de la copie. Erreurs : codes fixes.
 * @param {string | null} quoi @param {string | null} sha @param {number} an @param {{ at: string, depot?: any, rang?: number }} d
 */
export async function lienArchive(quoi, sha, an, { at, depot = depotParDefaut(), rang = 0 }) {
  if (!annee(an) || !SHA.test(String(sha)) || !['original', 'copie'].includes(String(quoi)) || !Number.isInteger(rang) || rang < 0) return { ok: false, erreur: 'demande-illisible' };
  try {
    const sources = (await piecesNotees(depot, an)).parSha.get(String(sha));
    if (!sources) return { ok: false, erreur: 'empreinte-inconnue' };
    let id;
    if (quoi === 'original') {
      id = [...sources.keys()].sort()[rang];
      if (!id) return { ok: false, erreur: 'plus-de-source' };
    } else {
      const c = (await copiesGardees(depot, at, an)).get(String(sha));
      if (!c) return { ok: false, erreur: 'introuvable' };
      id = c.id;
    }
    const meta = await g(at, `/me/drive/items/${encodeURIComponent(id)}`);
    if (!meta) return { ok: false, erreur: 'introuvable' };
    return { ok: true, ...(await lienFichier(at, id, meta)) };
  } catch (e) { return { ok: false, erreur: codeDe(e) }; }
}

/** @param {any} corps @param {number} an @param {{ at: string, depot?: any, maintenant?: () => string, dormir?: (ms: number) => Promise<any> }} d @returns {Promise<any>} */
export async function repondreArchive(corps, an, { at, depot = depotParDefaut(), maintenant = () => new Date().toISOString(), dormir = dormirVrai }) {
  if (!annee(an) || !corps || !['etat', 'copier', 'noter'].includes(corps.mode)) return { ok: false, code: 'demande-illisible' };
  try {
    if (corps.mode === 'etat') LISTES.delete(depot);
    const { pieces, parSha, sans, jeux } = await piecesNotees(depot, an, corps.mode === 'etat');
    if (corps.mode === 'etat') return await etat({ at, depot, an, pieces, parSha, sans, jeux });
    if (corps.mode === 'copier') return await copier({ at, an, parSha, demande: corps, dormir });
    return await noter({ at, depot, an, parSha, copies: corps.copies, maintenant });
  } catch (e) { return { ok: false, code: codeDe(e) }; }
}

/** @param {{ at: string, depot: any, an: number, pieces: any[], parSha: Map<string, Map<string, string>>, sans: number, jeux: Record<string, number> }} p */
async function etat({ at, depot, an, pieces, parSha, sans, jeux }) {
  const [l, reg] = await Promise.all([depot.etatLire(`base-liens:${an}`), depot.etatLire(cleArchive(an))]);
  if (!l || !Array.isArray(l.liens) || !l.liens.length) throw new Arret('liens-absents');
  const d = await dossierArchive(at, an), copies = d ? await listerCopies(at, d.id) : new Map(), notees = (reg && reg.copies) || {};
  const cles = new Set(pieces.map((p) => p.cle));
  // même règle que compta/preuves/raisons.js › relie : ligne de banque OU compte rendu de gérant
  const liees = new Set(l.liens.filter((/** @type {any} */ x) => x && (x.ligne || x.gerant)).map((/** @type {any} */ x) => String(x.piece)));
  return { ok: true, pieces: pieces.length, liees: liees.size, lieesSansPiece: [...liees].filter((c) => !cles.has(c)).length, sansEmpreinte: sans, ...jeux,
    fichiers: [...parSha.keys()].map((sha) => ({ sha, copie: copies.has(sha), notee: Object.hasOwn(notees, sha) })) };
}

/** demande à OneDrive la copie d'un original que le robot vient de relire ; différée : 202 ne prouve rien
 * @param {{ at: string, an: number, parSha: Map<string, Map<string, string>>, demande: any, dormir: (ms: number) => Promise<any> }} p */
async function copier({ at, an, parSha, demande, dormir }) {
  const sources = parSha.get(String(demande.sha));
  if (!sources) return { ok: false, code: 'empreinte-inconnue' };
  let id = '', sansXor = false;
  for (const s of [...sources.keys()].sort()) {
    const m = await g(at, `/me/drive/items/${encodeURIComponent(s)}?$select=id,size,file`);
    if (!m || m.size !== demande.taille) continue;
    const x = m.file && m.file.hashes && m.file.hashes.quickXorHash;
    if (!x) { sansXor = true; continue; }
    if (x === demande.quickXor) { id = s; break; }
  }
  if (!id) return { ok: false, code: sansXor ? 'sans-empreinte-microsoft' : 'original-change' };
  const d = (await dossierArchive(at, an)) || (await creerDossier(at, an, dormir));
  if ((await listerCopies(at, d.id)).has(String(demande.sha))) return { ok: true, deja: true };
  const r = await poster(at, `/me/drive/items/${encodeURIComponent(id)}/copy?@microsoft.graph.conflictBehavior=fail`,
    { name: nomDe(String(demande.sha), sources), parentReference: { id: d.id, ...(d.disque ? { driveId: d.disque } : {}) } }, dormir);
  if (r.ok) return { ok: true };
  return { ok: false, code: r.status === 507 ? 'stockage-plein' : r.status === 401 || r.status === 403 ? 'acces-refuse' : 'injoignable' };
}

/** note des copies relues justes par le robot, si OneDrive annonce encore la même taille et la même empreinte
 * @param {{ at: string, depot: any, an: number, parSha: Map<string, Map<string, string>>, copies: any, maintenant: () => string }} p */
async function noter({ at, depot, an, parSha, copies, maintenant }) {
  const d = await dossierArchive(at, an), la = d ? await listerCopies(at, d.id) : new Map();
  const liste = Array.isArray(copies) ? copies : [];
  const conforme = (/** @type {any} */ c) => { const f = c && parSha.has(String(c.sha)) && la.get(String(c.sha)); return !!f && !!f.quickXor && f.taille === c.taille && f.quickXor === c.quickXor; };
  if (!liste.length || !liste.every(conforme)) return { ok: false, code: 'copie-non-conforme' };
  const reg = (await depot.etatLire(cleArchive(an))) || {}, avant = reg.copies || {}, le = maintenant();
  const nouvelles = liste.filter((/** @type {any} */ c) => !Object.hasOwn(avant, c.sha));
  if (!nouvelles.length) return { ok: true, notees: 0 };
  const suite = { ...avant, ...Object.fromEntries(nouvelles.map((/** @type {any} */ c) => [c.sha, { taille: c.taille, quickXor: c.quickXor, le }])) };
  await depot.etatEcrire(cleArchive(an), { garder_jusqu_au: `${an + CFG.annees}-12-31`, copies: suite, maj: le });
  const relu = await depot.etatLire(cleArchive(an));
  if (!relu || Object.keys(relu.copies || {}).length !== Object.keys(suite).length) return { ok: false, code: 'note-non-relue' };
  return { ok: true, notees: nouvelles.length };
}
