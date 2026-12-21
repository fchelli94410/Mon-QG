// Étape 5 du plan de reconstruction (docs/PLAN-RECONSTRUCTION.md) : fouille des mails Outlook d'une ligne de banque restée
// « sans pièce » dans les dossiers des biens, AVANT la règle de prudence (« charge sans pièce » = non déductible). Lecture seule.
// Une ligne n'est « sans pièce » que si la fouille est FINIE (aucune recherche coupée, aucune pièce jointe illisible) et
// qu'aucun mail de la fenêtre ne porte son montant exact au centime (texte du mail ou pièce jointe). Le serveur lit le texte des
// mails ; les pièces jointes sont lues par le robot (op mailpj, parts de 3 Mo). La réponse de mailspieces ne contient que des
// nombres de mails et des identifiants de pièces jointes avec leur extension (aucun montant, aucun texte, aucun sujet).
import { createHash } from 'node:crypto';
import { montantsDuTexte, motsDuLibelle } from '../compta/preuves/relier.js';

const G = 'https://graph.microsoft.com/v1.0';
// fenêtre autour du paiement : la facture arrive avant (jusqu'à 50 j : échéancier, commande), le reçu juste après
export const AVANT = 50, APRES = 10;
const TOP = 50, PAGES = 4, MOTS_MAX = 3, IMAGE_INLINE_KO = 100;
const plus = (/** @type {string} */ jour, /** @type {number} */ n) => new Date(Date.parse(`${jour}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const jourDe = (/** @type {string} */ iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(iso));

/** recherches d'une ligne : mots du libellé (3 au plus) puis le montant écrit à la française ; fenêtre de dates */
export function requetesMails(/** @type {{ date: string, montant: number, libelle: string }} */ l) {
  const c = Math.abs(l.montant), e = Math.floor(c / 100), d = String(c % 100).padStart(2, '0');
  const mil = (/** @type {string} */ sep) => String(e).replace(/\B(?=(\d{3})+$)/g, sep);
  // écritures française et anglaise (reçus en ligne : « 45.95 », « 1,234.56 »)
  const montants = [`${e},${d}`, `${e}.${d}`, ...(e >= 1000 ? [`${mil(' ')},${d}`, `${mil('.')},${d}`, `${mil(',')}.${d}`] : [])];
  return { mots: [...motsDuLibelle(l.libelle).slice(0, MOTS_MAX), ...montants], du: plus(l.date, -AVANT), au: plus(l.date, APRES) };
}

// montants écrits à l'anglaise avec séparateur de milliers (« 1,234.56 », « $1,234.56 ») : non lus par montantsDuTexte
const MT_ANGLAIS = /(?<![\d.,])(\d{1,3}(?:,\d{3})+)\.(\d{2})(?![\d]|[.,]\d)/g;
export function montantsDuMail(/** @type {string} */ t) {
  const s = montantsDuTexte(t);
  for (const m of String(t || '').matchAll(MT_ANGLAIS)) s.add(Number(m[1].replace(/,/g, '')) * 100 + Number(m[2]));
  return s;
}

/** verdict de la fouille : mails lus, mails qui portent le montant exact, fouille finie ou non */
export function verdictMails(/** @type {number} */ centimes, /** @type {{ textes: string[], avec?: boolean, illisible?: boolean, causes?: string[] }[]} */ mails, { coupee = false, causes: autres = /** @type {string[]} */ ([]) } = {}) {
  // avec : montant déjà cherché dans le texte du mail (fouille reprise, lot robot-cache-2 : le texte ne quitte jamais le serveur)
  const avec = mails.filter((m) => m.avec === true || m.textes.some((t) => montantsDuMail(t).has(centimes)));
  const v = { mails: mails.length, avecMontant: avec.length, complet: !coupee && !mails.some((m) => m.illisible && !avec.includes(m)) };
  if (v.complet) return v;
  // causes de la fouille non finie (mots fixes, aucun contenu) : recherche coupée, temps, pièce jointe non PDF, scan, trop lourde…
  /** @type {Record<string, number>} */ const causes = {};
  for (const c of [...autres, ...(coupee && !autres.length ? ['recherche coupée'] : []), ...mails.filter((m) => m.illisible && !avec.includes(m)).flatMap((m) => m.causes || ['pièce jointe non lue'])]) causes[c] = (causes[c] || 0) + 1;
  return { ...v, causes };
}

/** @param {string} at @param {string} url @param {any} [opts] */
async function g(at, url, opts = {}) {
  // boîte trop sollicitée (429, 503) : Graph dit combien attendre (Retry-After) ; 2 nouvelles tentatives au plus, 10 s d'attente au plus
  for (let essai = 0; ; essai++) {
    const r = await fetch(url.startsWith('http') ? url : G + url, { signal: AbortSignal.timeout(15000), ...opts, headers: { Authorization: `Bearer ${at}`, ...(opts.headers || {}) } });
    if (r.status === 401 || r.status === 403) throw new Error(`Outlook ${r.status} (droit refusé)`);
    if ((r.status !== 429 && r.status !== 503) || essai >= 2) return r;
    await r.body?.cancel().catch(() => {}); // réponse refusée : connexion rendue tout de suite
    await new Promise((ok) => setTimeout(ok, Math.min(10, Math.max(1, Number(r.headers?.get?.('retry-after')) || 2 * (essai + 1))) * 1000));
  }
}
/** cause d'une erreur Outlook en mots fixes, avec le code HTTP (jamais de contenu) : « erreur Outlook (429) », « (délai) », « (autre) » */
export function causeErreur(/** @type {any} */ e) {
  const m = String(e && e.message || e || '');
  const c = /(?:Outlook|HTTP) ([1-5]\d\d)\b|\(([1-5]\d\d)\)/.exec(m); // code HTTP écrit par le serveur, jamais un autre nombre
  return `erreur Outlook (${c ? c[1] || c[2] : /time|abort|délai/i.test(`${m} ${e && e.name}`) ? 'délai' : 'autre'})`;
}

/** toutes les pièces jointes d'un mail : [{ id, nom, taille_ko, inline, image, fichier, genre }] ; genre = fichier, mail (mail joint) ou lien (fichier en ligne) */
export async function listerPJ(/** @type {string} */ at, /** @type {string} */ id) {
  /** @type {any[]} */ const tout = [];
  for (let url = `/me/messages/${encodeURIComponent(id)}/attachments?$select=id,name,size,isInline,contentType`; url;) {
    const r = await g(at, url);
    if (!r.ok) throw new Error(`Outlook ${r.status} (pièces jointes)`);
    const j = await r.json();
    tout.push(...(j.value || []));
    url = j['@odata.nextLink'] || ''; // liste en pages : toutes lues
  }
  return tout.map((/** @type {any} */ x) => {
    const t = String(x['@odata.type'] || '');
    return { id: x.id, nom: String(x.name || ''), taille_ko: Math.round((x.size || 0) / 1024), inline: !!x.isInline, image: /^image\//i.test(String(x.contentType || '')) || /\.(png|jpe?g|gif|bmp|heic|webp|tiff?)$/i.test(String(x.name || '')), fichier: t.endsWith('fileAttachment'), genre: t.endsWith('fileAttachment') ? 'fichier' : t.endsWith('itemAttachment') ? 'mail' : 'lien' };
  });
}

// une pièce jointe passe par l'appli en parts de 3 Mo (réponse Vercel limitée à 4,5 Mo, base64 compris) ; 30 Mo au plus
export const PART_OCTETS = 3 * 1024 * 1024, PJ_MAX_OCTETS = 30 * 1024 * 1024;
/**
 * Une part d'une pièce jointe (fichier, ou mail joint au format MIME) pour le robot « Classement » : { empreinte, parties, contenu }.
 * L'empreinte (SHA-256) est celle de la pièce entière : le robot la vérifie une fois les parts réunies.
 * @param {string} at @param {string} m @param {string} pj @param {number} partie
 */
export async function partiePJ(at, m, pj, partie) {
  if (!m || !pj || !Number.isInteger(partie) || partie < 0) throw new Error('pièce jointe : paramètres illisibles');
  const r = await g(at, `/me/messages/${encodeURIComponent(m)}/attachments/${encodeURIComponent(pj)}/$value`, { signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`Outlook ${r.status} (pièce jointe)`);
  const o = Buffer.from(await r.arrayBuffer());
  if (o.length > PJ_MAX_OCTETS) return { ok: false, erreur: 'pièce jointe trop lourde' };
  return decouper(o, partie);
}
/** une part de 3 Mo d'une pièce (base64) et l'empreinte SHA-256 de la pièce entière ; part inexistante = erreur */
export function decouper(/** @type {Buffer} */ o, /** @type {number} */ partie) {
  const parties = Math.max(1, Math.ceil(o.length / PART_OCTETS));
  if (!Number.isInteger(partie) || partie < 0 || partie >= parties) throw new Error('part inexistante');
  return { ok: true, empreinte: createHash('sha256').update(o).digest('hex'), parties, contenu: o.subarray(partie * PART_OCTETS, (partie + 1) * PART_OCTETS).toString('base64') };
}

/** mails d'une recherche dans la fenêtre ; coupee = il a pu y en avoir d'autres (trop de réponses) ; temps = recherche arrêtée par
 * l'heure (lot robot-cache-2 : jamais confondue avec « coupée », la recherche est refaite à la reprise) */
async function chercher(/** @type {string} */ at, /** @type {string} */ mot, /** @type {string} */ du, /** @type {string} */ au, fin = Infinity) {
  const sel = `$select=id,subject,receivedDateTime,hasAttachments,internetMessageId,body&$top=${TOP}`;
  const lire = async (/** @type {string} */ q) => {
    const r = await g(at, `/me/messages?$search=${encodeURIComponent(`"${q}"`)}&${sel}`, { headers: { Prefer: 'outlook.body-content-type="text"' } });
    if (!r.ok) return { ok: false, status: r.status, value: [], suite: false };
    let j = await r.json();
    const value = /** @type {any[]} */ (j.value || []);
    // pages suivantes (4 au plus, 200 mails) : une recherche d'un mot courant n'est plus coupée à 50
    // l'heure est relue avant chaque page : faute de temps, la page reste non lue (j garde son lien : recherche coupée)
    let temps = false;
    for (let i = 1; i < PAGES && j['@odata.nextLink']; i++) {
      if (Date.now() > fin) { temps = true; break; }
      const s2 = await g(at, j['@odata.nextLink'], { headers: { Prefer: 'outlook.body-content-type="text"' } });
      // lot robot-cache-2 : page suivante en erreur = erreur Outlook (passagère), jamais « recherche coupée » (stable, rangée)
      if (!s2.ok) throw new Error(`Outlook ${s2.status}`);
      j = await s2.json();
      value.push(...(j.value || []));
    }
    return { ok: true, value, suite: !!j['@odata.nextLink'], temps };
  };
  const m = mot.replace(/"/g, '');
  let r = await lire(`${m} AND received>=${du} AND received<=${au}`), parDate = true;
  if (!r.ok && r.status !== 400) throw new Error(`Outlook ${r.status}`);
  // la recherche par date peut être refusée (400) ou rendre vide : mot seul, dates relues ici
  if (r.ok && r.temps) return { mails: [], coupee: false, temps: true };
  if (!r.ok || !r.value.length) {
    if (Date.now() > fin) return { mails: [], coupee: false, temps: true };
    r = await lire(m); parDate = false; if (!r.ok) throw new Error(`Outlook ${r.status}`);
    if (r.temps) return { mails: [], coupee: false, temps: true };
  }
  const dans = r.value.filter((x) => { const j = jourDe(x.receivedDateTime); return j >= du && j <= au; });
  const plusAncien = r.value.reduce((a, x) => (jourDe(x.receivedDateTime) < a ? jourDe(x.receivedDateTime) : a), '9999');
  // Graph rend les mails du plus récent au plus ancien ; la fenêtre est jugée en heure de Paris (effet de bord d'un jour seulement)
  // coupée : page suivante non lue, ou 200 réponses (plafond de la recherche), ou recherche sans date qui n'atteint pas le début de la fenêtre
  return { temps: false, mails: dans, coupee: r.suite || r.value.length >= PAGES * TOP || (!parDate && r.value.length >= TOP && !(plusAncien < du)) };
}

// état d'une fouille coupée par le temps (lot robot-cache-2, 3e passage : 48 lignes « temps » refaites à chaque passage) : rendu
// au robot, renvoyé tel quel à l'appel suivant ; ne contient que des identifiants, des booléens et des causes en mots fixes
const ETAT_MAILS = 2000;
const txt = (/** @type {any} */ x, /** @type {number} */ n) => typeof x === 'string' && x.length > 0 && x.length <= n;
/** état renvoyé par le robot, contrôlé champ par champ ; null = illisible (la fouille repart de zéro, jamais un résultat faux) */
function etatLisible(/** @type {any} */ e, /** @type {number} */ nMots) {
  const objet = (/** @type {any} */ o, /** @type {string[]} */ k) => o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === k.length && k.every((x) => Object.hasOwn(o, x));
  if (!objet(e, ['mots', 'coupee', 'mails', 'lus', 'aLire']) || !Number.isInteger(e.mots) || e.mots < 0 || e.mots > nMots || typeof e.coupee !== 'boolean') return null;
  if (!Array.isArray(e.mails) || e.mails.length > ETAT_MAILS || !e.mails.every((/** @type {any} */ m) => objet(m, ['cle', 'id', 'avec']) && txt(m.cle, 1000) && txt(m.id, 1000) && typeof m.avec === 'boolean')) return null;
  if (new Set(e.mails.map((/** @type {any} */ m) => m.cle)).size !== e.mails.length || (e.lus.length && e.mots < nMots)) return null;
  if (!Array.isArray(e.lus) || e.lus.length > e.mails.length || !e.lus.every((/** @type {any} */ l) => objet(l, ['illisible', 'causes']) && typeof l.illisible === 'boolean' && Array.isArray(l.causes) && l.causes.length <= 20 && l.causes.every((/** @type {any} */ c) => txt(c, 80)))) return null;
  if (!Array.isArray(e.aLire) || e.aLire.length > 10 * ETAT_MAILS || !e.aLire.every((/** @type {any} */ a) => objet(a, ['m', 'pj', 'ext', 'ko', 'genre']) && txt(a.m, 1000) && txt(a.pj, 1000) && /^[a-z0-9]{0,5}$/.test(String(a.ext)) && Number.isInteger(a.ko) && a.ko >= 0 && ['fichier', 'mail'].includes(a.genre))) return null;
  return structuredClone(e);
}

/**
 * Fouille d'une ligne : { mails, avecMontant, complet, causes?, aLire?, completSiLues? }. Le serveur lit le texte des mails ; les
 * pièces jointes (fichiers et mails joints) sont rendues dans aLire pour être lues par le robot (PDF et scans par OCR, images,
 * tableurs, documents, zip, mails joints). Ce qui ne peut pas être lu (lien vers un fichier en ligne, recherche coupée, erreur)
 * rend la fouille non finie : la ligne reste « à trancher ». completSiLues = la fouille sera finie si toutes les pièces
 * de aLire sont lues en entier (sans le montant).
 * Lot robot-cache-2 : faute de temps, rien n'est perdu ni jugé : { mails: 0, avecMontant: 0, complet: false, suite: état } ; le
 * robot rappelle avec etat = suite, la fouille reprend où elle s'était arrêtée (recherches faites et pièces jointes listées gardées).
 * Le résultat final est celui d'une fouille d'un seul tenant.
 * @param {string} at @param {{ date: string, montant: number, libelle: string }} l @param {{ fin: number, listerPJ?: Function, etat?: any }} o
 */
export async function fouillerMails(at, l, { fin, listerPJ: lister = listerPJ, etat = null }) {
  const q = requetesMails(l), centimes = Math.abs(l.montant);
  const e = etatLisible(etat, q.mots.length) || { mots: 0, coupee: false, mails: [], lus: [], aLire: [] };
  /** @type {Map<string, { cle: string, id: string, avec: boolean }>} */ const uniques = new Map(e.mails.map((/** @type {any} */ m) => [m.cle, m]));
  const suite = () => ({ mails: 0, avecMontant: 0, complet: false, suite: { ...e, mails: [...uniques.values()] } });
  for (; e.mots < q.mots.length; e.mots++) {
    if (Date.now() > fin) return suite();
    const r = await chercher(at, q.mots[e.mots], q.du, q.au, fin);
    if (r.temps) return suite();
    e.coupee = e.coupee || r.coupee;
    // un même mail trouvé deux fois garde sa place (ordre de la 1re trouvaille) et prend l'id de la dernière, comme avant
    for (const m of r.mails) { const cle = createHash('sha256').update(String(m.internetMessageId || m.id)).digest('hex').slice(0, 32); uniques.set(cle, { cle, id: String(m.id), avec: montantsDuMail(`${m.subject || ''}\n${(m.body || {}).content || ''}`).has(centimes) }); }
  }
  const liste = [...uniques.values()];
  while (e.lus.length < liste.length) {
    if (Date.now() > fin) return suite();
    const m = liste[e.lus.length];
    /** @type {string[]} */ const causes = [];
    /** @type {any[]} */ const pjs = [];
    // toujours listées : Graph met hasAttachments à faux quand le mail n'a que des pièces « inline » (un PDF inline est un vrai document)
    try {
      // seules les petites images inline (logos, signatures) sont écartées ; une grande image inline peut être un ticket photographié
      for (const x of (await lister(at, m.id)).filter((/** @type {any} */ y) => !(y.inline && y.image && y.taille_ko < IMAGE_INLINE_KO))) {
        const genre = x.genre || (x.fichier ? 'fichier' : 'lien');
        if (genre === 'lien') { causes.push('mail joint ou lien en ligne'); continue; } // fichier en ligne : hors de la boîte, non lu
        pjs.push({ m: m.id, pj: x.id, ext: genre === 'mail' ? 'eml' : (/\.([a-z0-9]{1,5})$/i.exec(x.nom || '') || ['', ''])[1].toLowerCase(), ko: x.taille_ko, genre });
      }
    } catch { causes.push('pièces jointes injoignables'); }
    e.aLire.push(...pjs);
    e.lus.push({ illisible: causes.length > 0, causes });
  }
  const v = verdictMails(centimes, liste.map((m, k) => ({ textes: [], avec: m.avec, ...e.lus[k] })), { coupee: e.coupee });
  // montant déjà lu dans le texte d'un mail, ou fouille déjà non finie : pièces jointes inutiles
  if (v.avecMontant || !v.complet || !e.aLire.length) return v;
  return { ...v, complet: false, completSiLues: true, aLire: e.aLire };
}
