// Étape 2B du plan de reconstruction (docs/PLAN-RECONSTRUCTION.md, règles 1, 5 bis, 8, 9, 11) : journal de banque.
// Le serveur ne lit pas lui-même le texte des PDF (pas de poppler sur Vercel) : le robot GitHub (compta/preuves/charger.mjs)
// télécharge le relevé ici, le lit avec « pdftotext -layout » et compta/preuves/releves.js, puis renvoie sa lecture.
// Le serveur RE-TÉLÉCHARGE le PDF, recalcule son empreinte SHA-256, refuse une lecture dont l'empreinte diffère ou dont
// les totaux ne tombent pas juste (jugerReleve), puis AJOUTE (jamais de mise à jour) dans compta_releves / compta_lignes.
// Seuls les relevés des comptes suivis (config/comptes-suivis.json) sous la racine des banques sont servis.
// Réponses et erreurs sans montant (journal public des robots, règle 11).

import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { jugerReleve, VERSION_LECTEUR } from '../compta/preuves/releves.js';
import { lienFichier, urlFiche } from './_onedrive_lien.js';

const req = createRequire(import.meta.url);
/** @type {{ racine: string, comptes: { id: string, banque: string, dossier: string, motif: string, debut: string, fin: string|null, entites: string[], racine?: string, numeros?: boolean, annees?: boolean, copies?: string }[] }} */
export const SUIVIS = req('../config/comptes-suivis.json');
// lot FCI-30 : chaque compte suivi sert une ou plusieurs entités (config entites) ; sans entité dite = LMNP (robots et jeu d'avant)
export const ENTITES = [...new Set(SUIVIS.comptes.flatMap((c) => c.entites || []))];
export const comptesDe = (/** @type {string} */ entite = 'LMNP') => SUIVIS.comptes.filter((c) => (c.entites || []).includes(entite));
/** dossier des relevés d'un compte : sa racine (lot FCI-30 : comptes d'une société rangés ailleurs) ou celle des banques */
export const dossierDe = (/** @type {{ racine?: string, dossier: string }} */ c) => `${c.racine || SUIVIS.racine}/${c.dossier}`;
const GRAPH = 'https://graph.microsoft.com/v1.0/me/drive';
const chemin = (/** @type {string} */ c) => c.split('/').map(encodeURIComponent).join('/');

export const compteSuivi = (/** @type {string} */ id) => SUIVIS.comptes.find((c) => c.id === id) || null;

/** @typedef {{ nom: string, id: string, modifie?: string, fichier?: string, taille?: number, quickXor?: string }} FichierListe */
/** dossier d'un fichier, sans la racine du disque @param {any} x fiche OneDrive */
const parentDe = (x) => decodeURIComponent(String(x.parentReference && x.parentReference.path || '')).replace(/^\/drive\/root:\/?/, '');
/** ce que OneDrive annonce d'un fichier ; {} s'il en manque une partie (chemin illisible compris) : la liste, elle, reste entière @param {any} x */
function annonce(x) {
  const quickXor = x.file.hashes && x.file.hashes.quickXorHash;
  let parent = '';
  try { parent = parentDe(x).replace(/^\/drives\/[^/]+\/root:\/?/, ''); } catch { /* chemin mal encodé */ }
  return parent && Number.isInteger(x.size) && typeof quickXor === 'string' && quickXor ? { fichier: `${parent}/${x.name}`, taille: x.size, quickXor } : {};
}

/**
 * Lot C3-2-a0 : fichiers (nom + id OneDrive) d'un dossier, et s'il a été trouvé : introuvable (404) n'est pas vide.
 * Réponse anormale (sans liste, illisible, page suivante perdue) = erreur, jamais une liste vide ou coupée.
 * Lot memoire-journal-1 : chemin réel, taille et empreinte quickXorHash annoncés par OneDrive, quand ils y sont tous (compta/preuves/memoire-journal.js).
 * @param {string} at @param {string} dossier @returns {Promise<{ trouve: boolean, fichiers: FichierListe[] }>}
 */
export async function lireDossier(at, dossier) {
  const debut = `${GRAPH}/root:/${chemin(dossier)}:/children?$select=name,id,file,lastModifiedDateTime,size,parentReference&$top=200`;
  /** @type {FichierListe[]} */ const fichiers = [];
  for (let url = debut; url;) {
    const r = await fetch(url, { headers: { Authorization: `Bearer ${at}` } });
    if (r.status === 404 && url === debut) return { trouve: false, fichiers };
    if (!r.ok) throw new Error(`OneDrive ${r.status} (liste ${dossier.split('/').slice(-2).join('/')})`);
    // texte fixe : le message d'un JSON illisible cite la réponse (noms de fichiers), et le journal des robots est public
    const j = await r.json().catch(() => null);
    if (!j || !Array.isArray(j.value)) throw new Error('OneDrive : réponse illisible (liste d\'un dossier)');
    for (const x of j.value) if (x.file) fichiers.push({ nom: x.name, id: x.id, ...(x.lastModifiedDateTime ? { modifie: x.lastModifiedDateTime } : {}), ...annonce(x) }); // lot base 2 : date de modification (lu une fois)
    url = j['@odata.nextLink'] || '';
  }
  return { trouve: true, fichiers };
}

/** fichiers d'un dossier ; dossier absent = liste vide (pour le savoir : lireDossier) */
export const enfants = async (/** @type {string} */ at, /** @type {string} */ dossier) => (await lireDossier(at, dossier)).fichiers;

/** lot C3-2-a0 : mots des dossiers introuvables, dans l'ordre donné @param {Record<string, { trouve: boolean }>} lus */
export const introuvables = (lus) => Object.keys(lus).filter((m) => !lus[m].trouve);

/** lot annee-en-cours-1 : le dossier existe-t-il ? (enfants et sousDossiers rendent [] sur un 404) @param {string} at @param {string} dossier */
export async function dossierExiste(at, dossier) {
  const r = await fetch(`${GRAPH}/root:/${chemin(dossier)}?$select=id,folder`, { headers: { Authorization: `Bearer ${at}` } });
  if (r.status === 404) return false;
  if (!r.ok) throw new Error(`OneDrive ${r.status} (dossier)`);
  return !!(await r.json()).folder;
}

/** lot FCI-31c-2a : noms des SOUS-DOSSIERS d'un dossier (un niveau), triés ; dossier absent = [] */
export async function sousDossiers(/** @type {string} */ at, /** @type {string} */ dossier) {
  /** @type {string[]} */ const out = [];
  const debut = `${GRAPH}/root:/${chemin(dossier)}:/children?$select=name,folder&$top=200`;
  for (let url = debut; url;) {
    const r = await fetch(url, { headers: { Authorization: `Bearer ${at}` } });
    if (r.status === 404 && url === debut) return out;
    if (!r.ok) throw new Error(`OneDrive ${r.status} (liste ${dossier.split('/').slice(-2).join('/')})`);
    // lot achats-fci-dossiers-1 : comme lireDossier, une réponse anormale est une erreur, jamais une liste vide ou coupée
    const j = await r.json().catch(() => null);
    if (!j || !Array.isArray(j.value)) throw new Error('OneDrive : réponse illisible (liste des sous-dossiers)');
    for (const x of j.value) if (x.folder && x.name !== '.' && x.name !== '..' && !x.name.includes('/')) out.push(x.name);
    url = j['@odata.nextLink'] || '';
  }
  return out.sort();
}

/**
 * Relevés de chaque compte suivi de l'entité dans les dossiers <an> et <an+1> ; introuvables : dossiers que OneDrive ne trouve pas.
 * @param {string} at jeton OneDrive
 * @param {number} an
 * @param {string} [entite] LMNP par défaut (lot FCI-30)
 */
export async function listerReleves(at, an, entite = 'LMNP') {
  if (!ENTITES.includes(entite)) return { ok: false, erreur: 'entité sans compte suivi' };
  const comptes = [];
  for (const c of comptesDe(entite)) {
    const re = new RegExp(c.motif);
    const base = dossierDe(c);
    const garder = (/** @type {{nom:string,id:string}[]} */ l) => l.filter((x) => re.test(x.nom)).sort((x, y) => x.nom.localeCompare(y.nom));
    // lot Chelsy-35 : compte sans sous-dossier d'année (config annees: false) : un seul dossier, l'année est celle de la date
    // en tête du nom de fichier (« AAAA-MM-JJ - … », date de fin du relevé) ; un nom sans cette date n'est d'aucune année
    // lot Chelsy-35 : copies (config copies : autre nom du même relevé, scan) listées à part, jamais lues comme relevés : le robot
    // prouve que chacune est un doublon d'un relevé lu (même PDF, ou même lecture) ou la dit « à prouver »
    const copies = (/** @type {{nom:string,id:string}[]} */ l) => (c.copies ? { copies: l.filter((x) => new RegExp(String(c.copies)).test(x.nom) && !re.test(x.nom)).sort((x, y) => x.nom.localeCompare(y.nom)) } : {});
    if (c.annees === false) {
      const dossier = await lireDossier(at, base), tous = dossier.fichiers;
      const de = (/** @type {number} */ a) => tous.filter((x) => new RegExp(`^${a}(-| - )`).test(String(x.nom)));
      comptes.push({ id: c.id, banque: c.banque, annee: garder(de(an)), suivante: garder(de(an + 1)), ...copies(de(an)), introuvables: introuvables({ dossier }) });
      continue;
    }
    const [annee, suivante] = await Promise.all([lireDossier(at, `${base}/${an}`), lireDossier(at, `${base}/${an + 1}`)]);
    comptes.push({ id: c.id, banque: c.banque, annee: garder(annee.fichiers), suivante: garder(suivante.fichiers), ...copies(annee.fichiers), introuvables: introuvables({ annee, suivante }) });
  }
  return { ok: true, an, entite, comptes };
}

/** dossier d'une entrée de documents, relatif à la racine du compte ; sousDossiers = ses sous-dossiers directs aussi @typedef {{ chemin: string, sousDossiers?: boolean }} DossierEntree */
/** chemin relatif simple : ni vide, ni absolu, ni « . » ni « .. » @param {unknown} x */
export const cheminSimple = (x) => typeof x === 'string' && !!x && !x.startsWith('/') && x.split('/').every((y) => y && y !== '..' && y !== '.');

/** télécharge un relevé d'un compte suivi (refus si le fichier n'est pas sous la racine des banques ou ne suit pas le motif) */
// lot FCI-31b-1 : motif = autre document suivi du même dossier (config/classement-entites.json › documents), au lieu du motif des relevés
export async function telechargerReleve(/** @type {string} */ at, /** @type {string} */ compteId, /** @type {string} */ itemId, copie = false, /** @type {string | null} */ motif = null, /** @type {string | DossierEntree[] | null} */ dossier = null, unNiveau = false, lien = false) {
  const c = compteSuivi(compteId);
  // lot FCI-31c-1 : dossier d'une entrée de documents (config, relatif à la racine du compte) : le fichier doit être DANS ce dossier
  // exactement (ni sous-dossier, ni dossier des relevés) ; chemin relatif simple seulement
  // lot achats-fci-dossiers-1 : plusieurs dossiers permis, chacun avec ou sans ses sous-dossiers directs
  const permis = dossier === null ? null : Array.isArray(dossier) ? dossier : [{ chemin: dossier, sousDossiers: unNiveau }];
  if (permis && (!permis.length || !permis.every((x) => x && cheminSimple(x.chemin)))) throw new Error('dossier de documents invalide');
  // lot Chelsy-35 : une copie (config copies) se télécharge seulement à la demande explicite (op=pdf&copie=1), jamais pour charger
  if (copie && !(c && c.copies)) throw new Error('compte sans copies suivies');
  if (!c) throw new Error('compte non suivi');
  const m = await fetch(urlFiche(itemId, lien, 'name,parentReference'), { headers: { Authorization: `Bearer ${at}` } });
  if (!m.ok) throw new Error(`OneDrive ${m.status} (relevé)`);
  const meta = await m.json();
  const parent = parentDe(meta);
  // lot FCI-31c-2a : unNiveau = le dossier ou UN de ses sous-dossiers directs (segment non vide, ni « . » ni « .. »)
  const dans = (/** @type {DossierEntree} */ x) => {
    const base = `${c.racine || SUIVIS.racine}/${x.chemin}`, sous = x.sousDossiers && parent.startsWith(`${base}/`) ? parent.slice(base.length + 1) : null;
    return parent === base || (!!sous && !sous.includes('/') && sous !== '.' && sous !== '..');
  };
  const dansDossier = permis ? permis.some(dans) : (parent.startsWith(`${dossierDe(c)}/`) || (c.annees === false && parent === dossierDe(c)));
  if (!dansDossier || !new RegExp(copie ? String(c.copies) : motif || c.motif).test(meta.name)) throw new Error('fichier hors des relevés du compte suivi');
  if (lien) return { nom: meta.name, fichier: `${parent}/${meta.name}`, octets: Buffer.alloc(0), empreinte: '', ...(await lienFichier(at, itemId, meta)) }; // lot onedrive-direct : mêmes contrôles, contenu jamais lu ici
  const r = await fetch(`${GRAPH}/items/${encodeURIComponent(itemId)}/content`, { headers: { Authorization: `Bearer ${at}` } });
  if (!r.ok) throw new Error(`OneDrive ${r.status} (contenu du relevé)`);
  const octets = Buffer.from(await r.arrayBuffer());
  return { nom: meta.name, fichier: `${parent}/${meta.name}`, octets, empreinte: crypto.createHash('sha256').update(octets).digest('hex') };
}

// ---------- base (clé du serveur, tables en ajout seul : docs/schema-compta-journal.sql) ----------
const urlBase = () => (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const cleBase = () => (process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim();
/** @param {string} c @param {{ method?: string, body?: any, prefer?: string }} [o] */
export async function rest(c, { method = 'GET', body, prefer } = {}) {
  if (!urlBase() || !cleBase()) throw new Error('base pas branchée');
  const r = await fetch(`${urlBase()}/rest/v1/${c}`, {
    method,
    headers: { apikey: cleBase(), Authorization: `Bearer ${cleBase()}`, 'Content-Type': 'application/json', ...(prefer ? { Prefer: prefer } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });
  const t = await r.text();
  /** jamais un morceau du corps dans un message (il peut citer un montant ou un libellé) */
  const lu = () => { try { return t ? JSON.parse(t) : null; } catch { throw new Error(`base ${r.status} : réponse illisible`); } };
  if (!r.ok) {
    // jamais le corps de la réponse (il peut citer une valeur) : seulement le code et le code Postgres
    let code = ''; try { code = JSON.parse(t).code || ''; } catch { /* corps illisible */ }
    throw new Error(`base ${r.status}${code ? ' ' + code : ''}${code === '42P01' || code === 'PGRST205' ? ' (table du journal absente : docs/schema-compta-journal.sql)' : ''}`);
  }
  return lu();
}

/**
 * Contrôle d'une lecture envoyée par le robot, SANS la base : forme des lignes et juge des totaux.
 * @param {any} lecture
 * @returns {string[]} raisons du refus (vide = acceptée)
 */
export function controlerLecture(lecture) {
  const raisons = [];
  if (!lecture || typeof lecture !== 'object' || !Array.isArray(lecture.ops)) return ['lecture illisible'];
  if (lecture.version_lecteur !== VERSION_LECTEUR) raisons.push('version du lecteur différente de celle du serveur');
  if (!/^[0-9a-f]{64}$/.test(String(lecture.empreinte || ''))) raisons.push('ligne sans empreinte de relevé');
  lecture.ops.forEach((/** @type {any} */ o, /** @type {number} */ i) => {
    if (!Number.isInteger(o.montant) || o.montant === 0) raisons.push(`opération ${i + 1} : montant illisible`);
    if (!/^\d{4}-\d\d-\d\d$/.test(String(o.date))) raisons.push(`opération ${i + 1} : date illisible`);
    if (o.rang !== i + 1) raisons.push(`opération ${i + 1} : rang`);
    if (typeof o.libelle !== 'string') raisons.push(`opération ${i + 1} : libellé`);
    if (!Number.isInteger(o.page) || o.page < 1) raisons.push(`opération ${i + 1} : page`);
  });
  const j = jugerReleve(lecture);
  if (!j.ok) raisons.push(...j.ecarts);
  return raisons;
}

/**
 * Ajoute un relevé lu par le robot. Refus si l'empreinte du PDF re-téléchargé diffère, si la lecture ne passe pas le juge.
 * Rien n'est réécrit : un relevé déjà là ne reçoit que ses lignes MANQUANTES (reprise d'un chargement coupé entre l'en-tête
 * et les lignes ; l'index unique (relevé, version, rang) empêche tout doublon), après contrôle que l'en-tête en base est le même.
 * @param {{ at: string, compte: string, id: string, lecture: any, versionCode: string, base?: typeof rest }} o
 */
export async function chargerReleve({ at, compte, id, lecture, versionCode, base = rest }) {
  const raisons = controlerLecture(lecture);
  if (raisons.length) return { ok: false, refus: raisons };
  const pdf = await telechargerReleve(at, compte, id);
  if (pdf.empreinte !== lecture.empreinte) return { ok: false, refus: ['PDF changé depuis la lecture (empreinte différente)'] };
  const c = /** @type {NonNullable<ReturnType<typeof compteSuivi>>} */ (compteSuivi(compte));
  const v = encodeURIComponent(VERSION_LECTEUR);
  const entete = { empreinte: pdf.empreinte, version_lecteur: VERSION_LECTEUR, compte: c.id, banque: c.banque, fichier: pdf.fichier,
    du: lecture.du || null, au: lecture.au, ancien: lecture.ancien, nouveau: lecture.nouveau, total_debit: lecture.totD, total_credit: lecture.totC, operations: lecture.ops.length };
  const deja = await base(`compta_releves?empreinte=eq.${pdf.empreinte}&version_lecteur=eq.${v}&select=compte,fichier,du,au,ancien,nouveau,total_debit,total_credit,operations`);
  let rangsLa = new Set();
  if (deja && deja.length) {
    const d = deja[0];
    const autre = Object.keys(d).filter((k) => String(d[k]) !== String(/** @type {any} */ (entete)[k] ?? null));
    if (autre.length) return { ok: false, refus: [`en-tête déjà en base différent (${autre.join(', ')})`] };
    rangsLa = new Set(((await base(`compta_lignes?releve=eq.${pdf.empreinte}&version_lecteur=eq.${v}&select=rang&limit=10000`)) || []).map((/** @type {any} */ x) => x.rang));
  } else {
    // lot releves-2026-1 : N26 donne un relevé par mois : même début sous une autre empreinte = l'un des deux est provisoire ; la base
    // est en ajout seul, le mois serait compté deux fois
    if (c.banque === 'N26') {
      const memes = await base(`compta_releves?compte=eq.${c.id}&version_lecteur=eq.${v}&du=eq.${lecture.du}&select=empreinte`);
      if ((memes || []).some((/** @type {any} */ x) => x.empreinte !== pdf.empreinte)) return { ok: false, refus: ['autre relevé de même début déjà en base'] };
    }
    await base('compta_releves', { method: 'POST', prefer: 'return=minimal', body: [{ ...entete, version_code: versionCode }] });
  }
  const manquent = lecture.ops.filter((/** @type {any} */ o) => !rangsLa.has(o.rang));
  for (let i = 0; i < manquent.length; i += 500) {
    await base('compta_lignes', { method: 'POST', prefer: 'return=minimal', body: manquent.slice(i, i + 500).map((/** @type {any} */ o) => ({
      releve: pdf.empreinte, version_lecteur: VERSION_LECTEUR, version_code: versionCode, compte: c.id, page: o.page, rang: o.rang, date_op: o.date, montant: o.montant, libelle: o.libelle
    })) });
  }
  return { ok: true, deja: !!(deja && deja.length) && !manquent.length, ajoutees: manquent.length, operations: lecture.ops.length };
}

/** lignes chargées d'un relevé (pour le juge rejouable) */
export async function journalDuReleve(/** @type {string} */ empreinte, base = rest) {
  if (!/^[0-9a-f]{64}$/.test(empreinte)) throw new Error('empreinte illisible');
  const v = encodeURIComponent(VERSION_LECTEUR);
  const [r, l] = await Promise.all([
    base(`compta_releves?empreinte=eq.${empreinte}&version_lecteur=eq.${v}&select=compte,fichier,au,du,ancien,nouveau,total_debit,total_credit,operations,version_lecteur`),
    base(`compta_lignes?releve=eq.${empreinte}&version_lecteur=eq.${v}&select=compte,page,rang,date_op,montant,libelle,version_lecteur&order=rang&limit=10000`)
  ]);
  return { ok: true, releve: r && r[0] || null, lignes: l || [] };
}

/** état de la base du journal : tables présentes, nombre de relevés et de lignes, lignes sans relevé connu */
// lot annee-en-cours-1 : fins = true ajoute la dernière fin de relevé de chaque compte (toutes versions du lecteur, ajout seul)
export async function etatJournal(base = rest, fins = false) {
  try {
    const tout = async (/** @type {string} */ c) => { const out = []; for (let o = 0; ; o += 1000) { const p = await base(`${c}&order=${c.startsWith('compta_lignes') ? 'id' : 'empreinte,version_lecteur'}&limit=1000&offset=${o}`) || []; out.push(...p); if (p.length < 1000) return out; } };
    const r = await tout(`compta_releves?select=empreinte,operations${fins ? ',compte,au' : ''}`);
    const l = await tout('compta_lignes?select=releve');
    const connus = new Set((r || []).map((/** @type {any} */ x) => x.empreinte));
    const sansReleve = (l || []).filter((/** @type {any} */ x) => !connus.has(x.releve)).length;
    const attendu = (r || []).reduce((s, /** @type {any} */ x) => s + x.operations, 0);
    return { ok: sansReleve === 0 && attendu === (l || []).length, tables: true, releves: (r || []).length, lignes: (l || []).length, sansReleve, attendu, ...(fins ? { fins: (r || []).reduce((/** @type {Record<string, string>} */ m, /** @type {any} */ x) => { if (x.au && !(m[x.compte] >= x.au)) m[x.compte] = x.au; return m; }, {}) } : {}) };
  } catch (e) { return { ok: false, tables: false, erreur: String(/** @type {Error} */ (e).message) }; }
}
