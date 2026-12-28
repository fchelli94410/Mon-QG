// Lot 28 : liasse déposée (juge de la liasse calculée depuis le journal, compta/preuves/liasse.js). Le serveur n'a pas pdftotext :
// il sert le PDF au robot « Classement » (empreinte des octets), qui renvoie le texte « -layout » de la page 2033-B ; le serveur
// recontrôle l'empreinte et range la page en base (qg_etat base-juge-liasse:<an>). Rien n'est relu si l'empreinte n'a pas changé.
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { depotSupabase } from './_pieces.js';
import { LECTEURS_ATTESTATION } from '../compta/preuves/prets-interets.js';
import { lireEcheances } from '../compta/preuves/prets-bilan.js';
import { LIASSES_BRUT } from './_brut.js';

const req = createRequire(import.meta.url);
export const LIASSES_DEPOSEES = LIASSES_BRUT.lmnp || {};
const GRAPH = 'https://graph.microsoft.com/v1.0/me/drive';
const chemin = (/** @type {string} */ p) => p.split('/').map(encodeURIComponent).join('/');

/** octets d'un fichier OneDrive par son chemin ; null si absent */
async function octetsDe(/** @type {string} */ at, /** @type {string} */ fichier) {
  const r = await fetch(`${GRAPH}/root:/${chemin(fichier)}:/content`, { headers: { Authorization: `Bearer ${at}` } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`OneDrive ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}
/** octets d'un fichier OneDrive par son identifiant ; null si absent */
async function octetsItem(/** @type {string} */ at, /** @type {string} */ id) {
  const r = await fetch(`${GRAPH}/items/${encodeURIComponent(id)}/content`, { headers: { Authorization: `Bearer ${at}` } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`OneDrive ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}
/** lot 30 : signature des tableaux rangés (prêt, document, empreinte ; lot A-4b : version de lecture d'une attestation) : change dès qu'un tableau change @param {Record<string, any>} docs */
export const signaturePrets = (docs) => crypto.createHash('sha256').update(Object.keys(docs).sort().map((k) => `${k}:${docs[k].fichier}:${docs[k].sha256}${docs[k].lecture ? `:${docs[k].lecture}` : ''}`).join('|')).digest('hex');
/**
 * Lot prets-montevrain-1 : tableaux « lcl-avenant » (seule mise en page lisible dans un texte à espaces simples) rangés depuis le texte
 * gardé en base, sans OneDrive (passage « depuis la base ») : fiche base-pieces:lmnp:<an>:<item> → empreinte → texte-piece:<empreinte>.
 * Déjà rangé pour ce document : rien écrit. Jamais une erreur : un code par tableau ; pas rangé = le prêt reste à prouver.
 * @param {number} an @param {any} depot @param {any} [cfg] @returns {Promise<{ pret: string, code: string }[]>}
 */
export async function rangerPretsDepuisBase(an, depot, cfg = LIASSES_DEPOSEES[String(an)] || {}) {
  /** @type {{ pret: string, code: string }[]} */ const out = [];
  for (const t of (cfg.prets || []).filter((/** @type {any} */ x) => x && x.lecteur === 'lcl-avenant' && x.item)) {
    let code = 'lecture-ratee';
    try {
      const cle = `base-juge-prets:${an}`, tous = (await depot.etatLire(cle)) || { docs: {} }, deja = (tous.docs || {})[t.pret];
      if (deja && deja.fichier === t.item) code = 'deja';
      else {
        const fiche = await depot.etatLire(`base-pieces:lmnp:${an}:${t.item}`), sha = fiche && fiche.fichier === t.item && /^[0-9a-f]{64}$/.test(String(fiche.empreinte)) ? fiche.empreinte : null;
        const p = sha ? await depot.etatLire(`texte-piece:${sha}`) : null;
        if (!p) code = 'absent';
        else if (p.complet !== true || p.tronque || typeof p.texte !== 'string' || p.texte.length > 200000 || !lireEcheances(p.texte, t.lecteur).ok) code = 'illisible';
        else {
          const docs = { ...(tous.docs || {}), [t.pret]: { fichier: t.item, sha256: sha, texte: p.texte, le: new Date().toISOString() } };
          await depot.etatEcrire(cle, { docs, sig: signaturePrets(docs) });
          code = 'range';
        }
      }
    } catch { /* base saturée : réessayé au passage suivant */ }
    out.push({ pret: t.pret, code });
  }
  return out;
}
/** noms des plaquettes du même exercice plus récentes (date AAAA-MM-JJ du nom) que celle du juge */
export function plusRecentes(/** @type {string[]} */ noms, /** @type {any} */ cfg) {
  const nomJuge = String(cfg.fichier).split('/').pop() || '', dateJuge = nomJuge.slice(0, 10), motif = String(cfg.motif || '').toLowerCase();
  return noms.filter((n) => n !== nomJuge && n.toLowerCase().includes(motif) && /^\d{4}-\d\d-\d\d/.test(n) && n.slice(0, 10) > dateJuge).sort();
}
async function nomsDuDossier(/** @type {string} */ at, /** @type {string} */ dossier) {
  /** @type {string[]} */ const out = [];
  let url = `${GRAPH}/root:/${chemin(dossier)}:/children?$select=name&$top=200`;
  while (url) {
    const r = await fetch(url, { headers: { Authorization: `Bearer ${at}` } });
    if (!r.ok) throw new Error(`OneDrive ${r.status}`);
    const j = /** @type {any} */ (await r.json());
    out.push(...(j.value || []).map((/** @type {any} */ x) => String(x.name)));
    url = j['@odata.nextLink'] || '';
  }
  return out;
}

// pages de la plaquette jugée rangées en base (lot 29) : repère exigé dans le texte de chaque page
export const PAGES_JUGE = /** @type {Record<string, RegExp[]>} */ ({
  '2033-A': [/2033-A-SD/], '2033-B': [/2033-B-SD/], '2033-C': [/DGFiP N° 2033-C/], '2033-D': [/DGFiP N° 2033-D/],
  '39C': [/39 C/, /suivi/i], reintegrer: [/Divers à réintégrer/, /Totalisation/], deduire: [/Divers à déduire/, /Totalisation/],
});
const pageOk = (/** @type {string} */ k, /** @type {any} */ t) => typeof t === 'string' && t.length <= 60000 && (PAGES_JUGE[k] || []).every((re) => re.test(t));
/** lot AOUV : page 2033-C de la plaquette de l'an dernier (juge de la colonne début) ; absente ou sans son repère = null avec la raison */
const pageN1C = (/** @type {any} */ corps) => (corps.pages && pageOk('2033-C', corps.pages['2033-C']) ? { page_2033c: corps.pages['2033-C'] }
  : { page_2033c: null, raison_2033c: corps.pages && typeof corps.pages['2033-C'] === 'string' ? 'page 2033-C de l’an dernier sans le repère « DGFiP N° 2033-C » ou trop longue' : 'page 2033-C absente de la plaquette de l’an dernier' });
/** mots du motif tous présents dans le nom (sans casse) */
const motifDans = (/** @type {string} */ nom, /** @type {string[]} */ mots) => mots.every((m) => nom.toLowerCase().includes(String(m).toLowerCase()));
/** accusé de dépôt de l'exercice : le plus récent (date AAAA-MM-JJ du nom) des fichiers du dossier dont le nom porte tous les mots du motif */
export function choisirAccuse(/** @type {string[]} */ noms, /** @type {any} */ c) {
  const ok = noms.filter((n) => /^\d{4}-\d\d-\d\d/.test(n) && /\.pdf$/i.test(n) && motifDans(n.slice(10), c.motif || [])).sort();
  return { nom: ok.length ? ok[ok.length - 1] : null, candidats: ok.length };
}

/** range le tableau d'un prêt à côté des autres, avec la signature (elle change dès qu'un tableau change : la liasse calculée avant
 * devient « à vérifier »), puis le relit @param {any} depot @param {string} cle @param {any} tous @param {string} pret @param {any} tableau */
async function rangerTableau(depot, cle, tous, pret, tableau) {
  const docs = { ...(tous.docs || {}), [pret]: tableau };
  await depot.etatEcrire(cle, { docs, sig: signaturePrets(docs) });
  const relu = await depot.etatLire(cle);
  if (!relu || !relu.docs || !relu.docs[pret] || relu.docs[pret].sha256 !== tableau.sha256) throw new Error('tableau non relu après écriture');
}

/**
 * doc = « plaquette » (défaut) : sans corps, rend le PDF à lire (ou « deja » si ses pages sont rangées pour cette empreinte) ;
 * avec { octetsSha, page, pages } : range la page 2033-B et les pages du lot 29 (PAGES_JUGE).
 * doc = « precedente » : plaquette de l'an dernier ; { octetsSha, page, pages } = page 39 C et (lot A-5a-1) page 2033-A, bilan de
 * l'an dernier déposé, juge des à-nouveaux, et (lot AOUV) page 2033-C, juge de la colonne début (base-juge-liasse-prec:<an> ›
 * page, page_2033a, page_2033c ; page sans son repère = null, raison_2033c).
 * doc = « accuse » : accusé de dépôt cherché dans son dossier (motif) ; { octetsSha, texte } (base-juge-accuse:<an>).
 * @param {string} at @param {number} an @param {any} corps @param {any} [depot] @param {string} [doc]
 */
export async function rangerJugeLiasse(at, an, corps, depot = depotSupabase(), doc = 'plaquette', pret = '') {
  const cfg = LIASSES_DEPOSEES[String(an)];
  if (!cfg) return { ok: true, absent: true, raison: 'aucune liasse déposée déclarée pour cet exercice (config/liasses-deposees.json)' };
  const vide = !corps || (!corps.page && !corps.texte);
  if (doc === 'pret') {
    // lot 30 : tableau d'amortissement d'un prêt (texte -layout) rangé dans base-juge-prets:<an> (un document par prêt)
    const t = (cfg.prets || []).find((/** @type {any} */ x) => x && x.pret === pret);
    const ref = t && (t.fichier || t.item); // item = identifiant OneDrive (nom de fichier qui porterait un montant : dépôt public)
    if (!ref) return { ok: true, absent: true, raison: 'tableau non déclaré pour ce prêt' };
    const octets = t.fichier ? await octetsDe(at, t.fichier) : await octetsItem(at, String(t.item));
    if (!octets) return { ok: false, erreur: 'tableau introuvable dans OneDrive' };
    const sha = crypto.createHash('sha256').update(octets).digest('hex'), cle = `base-juge-prets:${an}`, tous = (await depot.etatLire(cle)) || { docs: {} };
    // lot A-4b : attestation d'intérêts : texte lu par le lecteur du robot (OCR compris), rangé avec sa version de lecture (relu si
    // elle change) et le compte des pages OCR ; un texte vide est gardé (scan illisible : statut « illisible » avec la raison)
    const attestation = LECTEURS_ATTESTATION.includes(t.lecteur), lecture = (corps && corps.lecture) || null, d0 = tous.docs && tous.docs[pret];
    // lot prets-2026-3 : même document et mêmes octets que l'an dernier = texte déjà lu, repris tel quel (lu une fois = rangé), jamais
    // une attestation ni un avenant, dont le texte vient d'une autre lecture
    if (vide && !(corps && corps.octetsSha) && !(d0 && d0.sha256 === sha && d0.fichier === ref) && !attestation && t.lecteur !== 'lcl-avenant') {
      const v = await depot.etatLire(`base-juge-prets:${an - 1}`), a = v && v.docs && v.docs[pret];
      if (a && a.fichier === ref && a.sha256 === sha && !a.lecture && typeof a.texte === 'string' && a.texte.length && a.texte.length <= 200000) {
        await rangerTableau(depot, cle, tous, pret, { fichier: ref, sha256: sha, texte: a.texte, le: new Date().toISOString() });
        return { ok: true, deja: true };
      }
    }
    if (vide && !(attestation && corps && typeof corps.texte === 'string')) return d0 && d0.sha256 === sha && d0.fichier === ref && (d0.lecture || null) === lecture ? { ok: true, deja: true } : { ok: true, deja: false, nom: String(ref).split('/').pop(), empreinte: sha, contenu: octets.toString('base64') };
    if (corps.octetsSha !== sha) return { ok: false, erreur: 'empreinte du PDF lu par le robot différente de celle du fichier' };
    if (typeof corps.texte !== 'string' || (!attestation && !corps.texte.length) || corps.texte.length > 200000) return { ok: false, erreur: 'texte du tableau absent ou trop long' };
    const ocr = corps.ocr;
    if (attestation && (typeof lecture !== 'string' || !ocr || !Number.isInteger(ocr.relues) || !Number.isInteger(ocr.nonLues))) return { ok: false, erreur: 'attestation sans version de lecture ni compte des pages OCR' };
    await rangerTableau(depot, cle, tous, pret, { fichier: ref, sha256: sha, texte: corps.texte, ...(attestation ? { lecture, ocr: { relues: ocr.relues, nonLues: ocr.nonLues } } : {}), le: new Date().toISOString() });
    return { ok: true, rangee: true };
  }
  if (doc === 'precedente' || doc === 'accuse') {
    const cle = doc === 'accuse' ? `base-juge-accuse:${an}` : `base-juge-liasse-prec:${an}`;
    let fichier = doc === 'precedente' ? (cfg.precedente && cfg.precedente.fichier) || null : null;
    if (doc === 'accuse') {
      const c = cfg.accuse_cherche;
      if (!c || !c.dossier) return { ok: true, absent: true, raison: 'aucun dossier d’accusé déclaré' };
      const ch = choisirAccuse(await nomsDuDossier(at, c.dossier), c);
      if (!ch.nom) { await depot.etatEcrire(cle, { raison: 'aucun accusé de dépôt de l’exercice dans son dossier', le: new Date().toISOString() }); return { ok: true, absent: true, raison: 'accusé introuvable' }; }
      fichier = `${c.dossier}/${ch.nom}`;
    }
    if (!fichier) return { ok: true, absent: true, raison: 'aucune plaquette de l’an dernier déclarée' };
    const octets = await octetsDe(at, fichier);
    if (!octets) return { ok: false, erreur: 'document introuvable dans OneDrive' };
    const sha = crypto.createHash('sha256').update(octets).digest('hex'), deja = await depot.etatLire(cle);
    // lot A-5a-1 / AOUV : plaquette de l'an dernier rangée sans sa page 2033-A ou 2033-C (version d'avant) = relue une fois
    if (vide) return deja && deja.sha256 === sha && (doc === 'accuse' || ('page_2033a' in deja && 'page_2033c' in deja)) ? { ok: true, deja: true } : { ok: true, deja: false, nom: fichier.split('/').pop(), empreinte: sha, contenu: octets.toString('base64') };
    if (corps.octetsSha !== sha) return { ok: false, erreur: 'empreinte du PDF lu par le robot différente de celle du fichier' };
    const v = doc === 'accuse'
      ? (typeof corps.texte === 'string' && corps.texte.length <= 60000 && /Synth[eè]se de la d[eé]claration/i.test(corps.texte) ? { fichier, sha256: sha, texte: corps.texte, le: new Date().toISOString() } : null)
      : (pageOk('39C', corps.page) ? { fichier, sha256: sha, page: corps.page, page_2033a: corps.pages && pageOk('2033-A', corps.pages['2033-A']) ? corps.pages['2033-A'] : null, ...pageN1C(corps), le: new Date().toISOString() } : null);
    if (!v) return { ok: false, erreur: doc === 'accuse' ? 'texte de l’accusé absent ou trop long' : 'page 39 C absente ou trop longue' };
    await depot.etatEcrire(cle, v);
    const relu = await depot.etatLire(cle);
    if (!relu || relu.sha256 !== sha) throw new Error('document non relu après écriture');
    return { ok: true, rangee: true };
  }
  // lot prets-2026-3 : exercice déclaré pour ses seuls prêts, liasse pas encore déposée
  if (!cfg.fichier) return { ok: true, absent: true, raison: 'aucune liasse déposée déclarée pour cet exercice (config/liasses-deposees.json)' };
  const octets = await octetsDe(at, cfg.fichier);
  if (!octets) return { ok: false, erreur: 'plaquette déposée introuvable dans OneDrive' };
  const sha = crypto.createHash('sha256').update(octets).digest('hex');
  const cle = `base-juge-liasse:${an}`, deja = await depot.etatLire(cle);
  if (vide) {
    if (deja && deja.sha256 === sha && deja.pages) {
      // relecture lot 28 : une plaquette plus récente ajoutée après le rangement est vue à chaque passage
      const recentes = cfg.dossier ? plusRecentes(await nomsDuDossier(at, cfg.dossier), cfg) : [];
      if (JSON.stringify(recentes) !== JSON.stringify(deja.plus_recentes || [])) await depot.etatEcrire(cle, { ...deja, plus_recentes: recentes });
      return { ok: true, deja: true, plus_recentes: recentes.length };
    }
    return { ok: true, deja: false, nom: cfg.fichier.split('/').pop(), empreinte: sha, contenu: octets.toString('base64') };
  }
  if (corps.octetsSha !== sha) return { ok: false, erreur: 'empreinte du PDF lu par le robot différente de celle du fichier' };
  const page = String(corps.page);
  if (!pageOk('2033-B', page)) return { ok: false, erreur: 'page 2033-B absente ou trop longue' };
  /** @type {Record<string, string>} */ const pages = { '2033-B': page };
  const recues = corps.pages && typeof corps.pages === 'object' ? corps.pages : {};
  // une page absente ou sans son repère n'est pas rangée : ses cases seront « illisible »
  for (const k of Object.keys(PAGES_JUGE)) if (k !== '2033-B' && pageOk(k, recues[k])) pages[k] = recues[k];
  const recentes = cfg.dossier ? plusRecentes(await nomsDuDossier(at, cfg.dossier), cfg) : [];
  const v = { fichier: cfg.fichier, version: cfg.version || null, sha256: sha, plus_recentes: recentes, page, pages, le: new Date().toISOString() };
  await depot.etatEcrire(cle, v);
  const relu = await depot.etatLire(cle);
  if (!relu || relu.sha256 !== sha) throw new Error('juge non relu après écriture');
  return { ok: true, rangee: true, plus_recentes: recentes.length, pages: Object.keys(pages).length };
}

const CLASSEMENT = req('../config/classement.json');
const CHOIX = req('../config/decisions-compta.json').choix;
/** lot 30 : entrées du contrôle de la case 156 (compta/preuves/prets-bilan.js) : prêts du classement, tableaux déclarés, textes rangés */
export const pretsPourLiasse = (/** @type {number} */ an, /** @type {any} */ jr) => ({ prets: CLASSEMENT.prets || [], tableaux: (LIASSES_DEPOSEES[String(an)] || {}).prets || [],
  lus: jr && jr.docs && typeof jr.docs === 'object' ? jr.docs : {}, quotesParts: CLASSEMENT.quotesParts || {}, regles: CLASSEMENT.regles || [],
  horsBilan: (LIASSES_DEPOSEES[String(an)] || {}).horsBilan || [], choix: CHOIX }); // lot A27c : prêts hors du bilan déposé ; // lot A-19b : règles → prêt (échéances débitées)
