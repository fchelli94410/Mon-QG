// Étape 5 du plan de reconstruction (docs/PLAN-RECONSTRUCTION.md) : fouille des mails Outlook d'une ligne de banque restée
// « sans pièce » dans les dossiers des biens, AVANT la règle de prudence (« charge sans pièce » = non déductible). Lecture seule.
// Une ligne n'est « sans pièce » que si la fouille est FINIE (aucune recherche coupée, aucune pièce jointe illisible) et
// qu'aucun mail de la fenêtre ne porte son montant exact au centime (texte du mail ou PDF joint). La réponse ne contient
// que des nombres de mails (aucun montant, aucun texte, aucun sujet).
import { montantsDuTexte, motsDuLibelle } from '../compta/preuves/relier.js';

const G = 'https://graph.microsoft.com/v1.0';
// fenêtre autour du paiement : la facture arrive avant (jusqu'à 50 j : échéancier, commande), le reçu juste après
export const AVANT = 50, APRES = 10;
const TOP = 50, PAGES = 4, PJ_MAX = 5, PJ_KO = 3000, MOTS_MAX = 3, IMAGE_INLINE_KO = 100;
const plus = (/** @type {string} */ jour, /** @type {number} */ n) => new Date(Date.parse(`${jour}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const jourDe = (/** @type {string} */ iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(iso));
const lettres = (/** @type {string} */ t) => (String(t || '').match(/[A-Za-zÀ-ÿ]/g) || []).length;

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
export function verdictMails(/** @type {number} */ centimes, /** @type {{ textes: string[], illisible?: boolean, causes?: string[] }[]} */ mails, { coupee = false, causes: autres = /** @type {string[]} */ ([]) } = {}) {
  const avec = mails.filter((m) => m.textes.some((t) => montantsDuMail(t).has(centimes)));
  const v = { mails: mails.length, avecMontant: avec.length, complet: !coupee && !mails.some((m) => m.illisible && !avec.includes(m)) };
  if (v.complet) return v;
  // causes de la fouille non finie (mots fixes, aucun contenu) : recherche coupée, temps, pièce jointe non PDF, scan, trop lourde…
  /** @type {Record<string, number>} */ const causes = {};
  for (const c of [...autres, ...(coupee && !autres.length ? ['recherche coupée'] : []), ...mails.filter((m) => m.illisible && !avec.includes(m)).flatMap((m) => m.causes || ['pièce jointe non lue'])]) causes[c] = (causes[c] || 0) + 1;
  return { ...v, causes };
}

/** @param {string} at @param {string} url @param {any} [opts] */
async function g(at, url, opts = {}) {
  const r = await fetch(url.startsWith('http') ? url : G + url, { signal: AbortSignal.timeout(15000), ...opts, headers: { Authorization: `Bearer ${at}`, ...(opts.headers || {}) } });
  if (r.status === 401 || r.status === 403) throw new Error(`Outlook ${r.status} (droit refusé)`);
  return r;
}

/** toutes les pièces jointes d'un mail, liens vers un fichier en ligne compris : [{ id, nom, taille_ko, inline, fichier }] */
export async function listerPJ(/** @type {string} */ at, /** @type {string} */ id) {
  /** @type {any[]} */ const tout = [];
  for (let url = `/me/messages/${encodeURIComponent(id)}/attachments?$select=id,name,size,isInline,contentType`; url;) {
    const r = await g(at, url);
    if (!r.ok) throw new Error(`Outlook ${r.status} (pièces jointes)`);
    const j = await r.json();
    tout.push(...(j.value || []));
    url = j['@odata.nextLink'] || ''; // liste en pages : toutes lues
  }
  return tout.map((/** @type {any} */ x) => ({ id: x.id, nom: String(x.name || ''), taille_ko: Math.round((x.size || 0) / 1024), inline: !!x.isInline, image: /^image\//i.test(String(x.contentType || '')) || /\.(png|jpe?g|gif|bmp|heic|webp)$/i.test(String(x.name || '')), fichier: String(x['@odata.type'] || '').endsWith('fileAttachment') }));
}

/** mails d'une recherche dans la fenêtre ; coupee = il a pu y en avoir d'autres (50 réponses) */
async function chercher(/** @type {string} */ at, /** @type {string} */ mot, /** @type {string} */ du, /** @type {string} */ au, fin = Infinity) {
  const sel = `$select=id,subject,receivedDateTime,hasAttachments,internetMessageId,body&$top=${TOP}`;
  const lire = async (/** @type {string} */ q) => {
    const r = await g(at, `/me/messages?$search=${encodeURIComponent(`"${q}"`)}&${sel}`, { headers: { Prefer: 'outlook.body-content-type="text"' } });
    if (!r.ok) return { ok: false, status: r.status, value: [], suite: false };
    let j = await r.json();
    const value = /** @type {any[]} */ (j.value || []);
    // pages suivantes (4 au plus, 200 mails) : une recherche d'un mot courant n'est plus coupée à 50
    // l'heure est relue avant chaque page : faute de temps, la page reste non lue (j garde son lien : recherche coupée)
    for (let i = 1; i < PAGES && j['@odata.nextLink'] && Date.now() <= fin; i++) {
      const s2 = await g(at, j['@odata.nextLink'], { headers: { Prefer: 'outlook.body-content-type="text"' } });
      if (!s2.ok) break;
      j = await s2.json();
      value.push(...(j.value || []));
    }
    return { ok: true, value, suite: !!j['@odata.nextLink'] };
  };
  const m = mot.replace(/"/g, '');
  let r = await lire(`${m} AND received>=${du} AND received<=${au}`), parDate = true;
  if (!r.ok && r.status !== 400) throw new Error(`Outlook ${r.status}`);
  // la recherche par date peut être refusée (400) ou rendre vide : mot seul, dates relues ici
  if (!r.ok || !r.value.length) {
    if (Date.now() > fin) return { mails: [], coupee: true };
    r = await lire(m); parDate = false; if (!r.ok) throw new Error(`Outlook ${r.status}`);
  }
  const dans = r.value.filter((x) => { const j = jourDe(x.receivedDateTime); return j >= du && j <= au; });
  const plusAncien = r.value.reduce((a, x) => (jourDe(x.receivedDateTime) < a ? jourDe(x.receivedDateTime) : a), '9999');
  // Graph rend les mails du plus récent au plus ancien ; la fenêtre est jugée en heure de Paris (effet de bord d'un jour seulement)
  // coupée : page suivante non lue, ou 200 réponses (plafond de la recherche), ou recherche sans date qui n'atteint pas le début de la fenêtre
  return { mails: dans, coupee: r.suite || r.value.length >= PAGES * TOP || (!parDate && r.value.length >= TOP && !(plusAncien < du)) };
}

/**
 * Fouille d'une ligne : { mails, avecMontant, complet }. Tout ce qui n'a pas pu être lu (temps, pièce jointe trop lourde, scan,
 * erreur) rend la fouille non finie : la ligne reste « à trancher ».
 * @param {string} at @param {{ date: string, montant: number, libelle: string }} l @param {{ fin: number, textePDF: Function, textePDFBrut: Function, listerPJ?: Function }} o
 */
export async function fouillerMails(at, l, { fin, textePDF, textePDFBrut, listerPJ: lister = listerPJ }) {
  const q = requetesMails(l), centimes = Math.abs(l.montant);
  /** @type {Map<string, any>} */ const uniques = new Map();
  let coupee = false;
  for (const mot of q.mots) {
    if (Date.now() > fin) return verdictMails(centimes, [], { coupee: true, causes: ['temps'] });
    const r = await chercher(at, mot, q.du, q.au, fin);
    coupee = coupee || r.coupee;
    for (const m of r.mails) uniques.set(m.internetMessageId || m.id, m);
  }
  /** @type {{ textes: string[], illisible?: boolean, causes?: string[] }[]} */ const lus = [];
  for (const m of uniques.values()) {
    const textes = [`${m.subject || ''}\n${(m.body || {}).content || ''}`];
    let illisible = false;
    /** @type {string[]} */ const causes = [];
    const non = (/** @type {string} */ c) => { illisible = true; causes.push(c); };
    // toujours listées : Graph met hasAttachments à faux quand le mail n'a que des pièces « inline » (un PDF inline est un vrai document)
    {
      try {
        // seules les petites images inline (logos, signatures) sont écartées ; une grande image inline peut être un ticket photographié
        const pjs = (await lister(at, m.id)).filter((/** @type {any} */ x) => !(x.inline && x.image && x.taille_ko < IMAGE_INLINE_KO));
        const pdfs = pjs.filter((/** @type {any} */ x) => x.fichier && /\.pdf$/i.test(x.nom || ''));
        // pièce jointe qui n'est pas un PDF (photo, mail joint, lien vers un fichier en ligne, tableur…) : non lue ici, la fouille n'est pas finie
        if (pdfs.length > PJ_MAX) non('plus de 5 PDF joints');
        for (const x of pjs.filter((/** @type {any} */ y) => !pdfs.includes(y))) non(!x.fichier ? 'mail joint ou lien en ligne' : x.image ? 'image jointe' : 'autre pièce jointe (tableur, zip, docx…)');
        for (const pj of pdfs.slice(0, PJ_MAX)) {
          if (Date.now() > fin) { non('temps'); continue; }
          if (pj.taille_ko >= PJ_KO) { non('PDF trop lourd'); continue; }
          const rb = await g(at, `/me/messages/${encodeURIComponent(m.id)}/attachments/${encodeURIComponent(pj.id)}/$value`);
          if (!rb.ok) { non('PDF injoignable'); continue; }
          const buf = Buffer.from(await rb.arrayBuffer());
          const brut = /** @type {string[]} */ (await textePDFBrut(buf)) || [];
          textes.push(brut.join('\n'));
          // une page sans vrai texte (scan) : le montant peut y être sans être lu
          if (!(await textePDF(buf)) || lettres(brut.join('\n')) < 40) non('PDF scanné');
        }
      } catch { non('pièces jointes injoignables'); }
    }
    lus.push({ textes, illisible, causes });
    if (Date.now() > fin) return verdictMails(centimes, lus, { coupee: true, causes: ['temps'] });
  }
  return verdictMails(centimes, lus, { coupee });
}
