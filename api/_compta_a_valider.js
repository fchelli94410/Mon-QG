// Écran « Papiers à valider » (feuille de route, action 14) : routes de /api/home, session connectée de l'utilisateur.
//   GET  ?op=papiers-a-valider&an=&domaine=   → { papiers: [{ cle, vendeur, nom, note, page, deg, ratio, nommees, questions, reponse }],
//        banque: [[date, centimes, libellé]] } ; nommees = rangs des lignes de banque dont le libellé nomme le vendeur du papier
//   POST ?op=papiers-a-valider { an, cle, champ, valeur } | { an, cle, inconnu: true } | { an, cle, champ: 'montant', sans_montant: true } (aucun montant sur ce papier) | { an, cle, annuler: true[, champ] } → réponse gardée, relue ; { an, suite: [...] } = plusieurs à la suite
//   POST ?op=papiers-a-valider { an, terminer: true } → liens pièce ↔ banque recalculés avec les réponses
//   GET  ?op=papier-image&an=&cle=[&page=]     → image de la page notée du papier, ou de la page demandée ; X-Pages = nombre de pages
//        (jamais un fichier hors de cette liste) ; sans page : le ticket seul si deux lecteurs ont donné sa place (lot tickets-1)
// Règles : compta/preuves/a-valider.js. Les réponses sont dans reponses-scans:<an>, posées sur les pièces à la lecture
// (api/_compta_base.js › piecesDeLAnnee) : les fiches notées ne sont jamais réécrites. OneDrive n'est que lu.
import { fileURLToPath } from 'node:url';
import { depotSupabase } from './_pieces.js';
import { DOMAINES } from './_pieces_taux.js';
import { porteEcriture, enFile } from './_porte.js';
import { estLocataire } from './_locataires.js';
import { lireGroupe, LIBELLES_VENDEURS, piecesDeLAnnee, recalculerLiens } from './_compta_base.js';
import { CLE_PLACE, CLE_SCAN } from './_compta_scans.js';
import { lireMarques } from './_compta_places_tickets.js';
import { motsDeBanque, vendeurDans } from '../compta/preuves/joindre.js';
import { avecMarge, montrerTicket } from '../compta/preuves/place-ticket.js';
import { CLE_REPONSES, cleReponse, enDoute, numeroSur, questionsDe, repondue, sansPreuve, valeurOk } from '../compta/preuves/a-valider.js';

const LARGEUR = 1400, ENVOI_MAX = 4_000_000; // octets : l'hébergeur refuse une réponse au-delà de 4,5 Mo
const jourParis = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
const anOk = (/** @type {any} */ a) => (/^20\d\d$/.test(String(a)) ? Number(a) : null);

/** pièces sans preuve de l'année, sans les réponses, avec leur clé de réponse ; deux copies du même papier = une question @param {any} depot @param {number} an @param {string | null} [domaine] */
const lesSansPreuve = async (depot, an, domaine = null) => (await piecesDeLAnnee(depot, an, domaine, { notees: true })).filter(sansPreuve).map((p) => ({ ...p, cle: cleReponse(p) })).filter((p, i, l) => l.findIndex((x) => x.cle === p.cle) === i);
const lireReponses = async (/** @type {any} */ depot, /** @type {number} */ an) => { const x = await depot.etatLire(CLE_REPONSES + an); return x && x.reponses && typeof x.reponses === 'object' ? x.reponses : {}; };

/** papiers de l'écran : ceux en doute, sauf un ticket lu pareil ou dit effacé par deux lecteurs (lot tickets-1), et tout papier déjà répondu, même en
 * partie (relecture 2g : une réponse reste visible et peut être rouverte) @param {any} depot @param {any[]} pieces @param {any} reponses */
async function enQuestion(depot, pieces, reponses) {
  const vus = pieces.filter((p) => enDoute(p) || reponses[p.cle]), marques = await lireMarques(depot, vus.map((p) => String(p.empreinte_fichier)));
  return { marques, pieces: vus.filter((p) => reponses[p.cle] || marques.get(p.cle)?.demander !== false) };
}

/** lignes de banque où chercher le paiement : celles de la société (année et suivante, déjà passées par le robot), sinon celles des biens @param {any} depot @param {number} an @param {string | null} domaine @param {any} [faits] */
async function lignesDeBanque(depot, an, domaine, faits) {
  if (!domaine || domaine === 'lmnp' || domaine === 'perso') { const b = await depot.etatLire(`base-banque:${an}`); return b && Array.isArray(b.lignes) ? b.lignes : []; }
  const f = faits || depot.faits || (!(depot.etat instanceof Map) && process.env.SUPABASE_URL ? await import('./_faits.js').then((m) => m.creerFaits(m.stockageQgEtat())) : null);
  if (!f) return [];
  const { chercherBanqueEntite } = await import('./_compta_faits_releves.js');
  const r = /** @type {any[]} */ (await Promise.all([an, an + 1].map((a) => chercherBanqueEntite(a, domaine.toUpperCase(), {}, '', f))));
  // relevés de l'année du papier pas encore passés : banque dite « pas encore lue », même si l'année suivante l'est (relecture 1)
  return r[0].enPlus && r[0].enPlus.jeu ? r.flatMap((x) => x.lignes || []).filter((l) => l.statut !== 'annulee') : []; // virement rejeté puis annulé : pas un paiement
}

/** papiers à valider d'une année @param {{ an: number, domaine?: string | null }} q @param {{ depot?: any, faits?: any }} [o] */
export async function listePapiers({ an, domaine = null }, { depot = depotSupabase(), faits } = {}) {
  const [notees, reponses, lignes] = await Promise.all([lesSansPreuve(depot, an, domaine), lireReponses(depot, an), lignesDeBanque(depot, an, domaine, faits)]);
  const { pieces, marques } = await enQuestion(depot, notees, reponses), shas = [...new Set(pieces.map((p) => String(p.empreinte_fichier)))];
  /** @type {Map<string, any>} */ const lus = new Map();
  // par petits groupes : chaque valeur porte deux textes entiers
  for (let i = 0; i < shas.length; i += 20) for (const [k, v] of await lireGroupe(depot, shas.slice(i, i + 20).flatMap((s) => [CLE_SCAN + s, CLE_PLACE + s]))) lus.set(k, v);
  const { avec, motsCles } = motsDeBanque(LIBELLES_VENDEURS);
  const papiers = pieces.map((p) => {
    const mots = avec(motsCles(p.vendeur));
    const s = lus.get(CLE_SCAN + p.empreinte_fichier) || null, r = reponses[p.cle] || null;
    return { cle: p.cle, vendeur: p.vendeur || null, nom: p.nom, type: p.type, numero: numeroSur(p, s), theme: p.theme || null, avoir: p.montant < 0 || p.type === 'avoir', note: { montant: p.montant ? Math.abs(p.montant) : null, date: p.date || null }, nommees: mots.length ? lignes.flatMap((/** @type {any} */ l, /** @type {number} */ i) => (vendeurDans(mots, l.libelle) ? [i] : [])) : [], ...montrerTicket(questionsDe(p, s, lus.get(CLE_PLACE + p.empreinte_fichier) || null, r ? r.champs : []), p, lus.get(CLE_PLACE + p.empreinte_fichier) || null, marques.get(p.cle) || null, s), pages: s ? s.pages1.length : null,
      reponse: r ? { ...(r.montant === undefined ? {} : { montant: r.montant }), ...(r.date === undefined ? {} : { date: r.date }), ...(r.inconnu ? { inconnu: true } : {}), ...(r.sans_montant ? { sans_montant: true } : {}), complete: repondue(r) } : null };
  });
  return { an, papiers, banque: lignes.map((/** @type {any} */ l) => [l.date_achat || l.date, l.montant, l.libelle]) };
}

/** nombre de papiers qui attendent une réponse @param {number} an @param {string | null} domaine @param {any} [depot] */
export async function compterPapiers(an, domaine, depot = depotSupabase()) {
  const [notees, reponses] = await Promise.all([lesSansPreuve(depot, an, domaine), lireReponses(depot, an)]), { pieces } = await enQuestion(depot, notees, reponses);
  const valides = pieces.filter((p) => repondue(reponses[p.cle])).length, sans = pieces.filter((p) => (reponses[p.cle] || {}).inconnu).length;
  return { an, attente: pieces.length - valides - sans, sans_reponse: sans, valides };
}

/** réponse de l'utilisateur @param {any} b @param {{ depot?: any, porte?: () => Promise<any>, maintenant?: () => string, aujourdhui?: string }} [o] */
export async function repondrePapier(b, { depot = depotSupabase(), porte = porteEcriture, maintenant = () => new Date().toISOString(), aujourdhui = jourParis() } = {}) {
  const an = anOk(b && b.an);
  if (!an) return { ok: false, erreur: 'année illisible' };
  // page quittée pendant un envoi : les réponses qui restent arrivent ensemble et sont écrites dans l'ordre
  if (Array.isArray(b.suite)) {
    /** @type {any} */ let r = { ok: b.suite.length > 0 && b.suite.length <= 200, erreur: 'suite illisible' };
    for (const x of r.ok ? b.suite : []) r = await repondrePapier({ ...x, an, suite: undefined }, { depot, porte, maintenant, aujourdhui });
    return r;
  }
  if (b.terminer === true) {
    await porte();
    const l = await recalculerLiens(depot, an, maintenant());
    return { ok: true, reliees: l ? l.reliees : null };
  }
  const p = (await lesSansPreuve(depot, an)).find((x) => x.cle === b.cle);
  if (!p) return { ok: false, erreur: 'papier inconnu' };
  const s = (await lireGroupe(depot, [CLE_SCAN + p.empreinte_fichier])).get(CLE_SCAN + p.empreinte_fichier) || null;
  if (b.champ !== undefined && b.champ !== 'montant' && b.champ !== 'date') return { ok: false, erreur: 'réponse illisible' };
  // la question affichée est gardée même si le robot a lu le papier entre-temps
  const poses = [...(((await lireReponses(depot, an))[p.cle] || {}).champs || []), ...(b.champ ? [b.champ] : [])], champs = questionsDe(p, s, null, poses).questions.map((q) => q.champ);
  // une valeur peut arriver avec « inconnu » : papier repris, hors des totaux tant que tout n'est pas revu (une seule écriture)
  const ferme = b.annuler === true || (b.inconnu === true && b.valeur === undefined && b.sans_montant === undefined);
  const sansMontant = b.sans_montant === true && b.champ === 'montant' && b.valeur === undefined && champs.includes('montant');
  if (!ferme && !sansMontant && !(champs.includes(b.champ) && valeurOk(b.champ, b.valeur, aujourdhui))) return { ok: false, erreur: 'réponse illisible' };
  await porte();
  return enFile(CLE_REPONSES + an, async () => {
    const reponses = { ...(await lireReponses(depot, an)) }, avant = reponses[p.cle];
    if (b.annuler === true) {
      // annuler « je ne sais pas » rend les réponses d'avant ; annuler une question garde l'autre réponse du même papier ; envoyé deux
      // fois (réponse du serveur perdue), le résultat est le même
      const r = avant ? { ...avant, inconnu: b.inconnu === true ? true : undefined, ...(b.champ ? { [b.champ]: undefined } : {}), ...(b.champ === 'montant' ? { sans_montant: undefined } : {}) } : null;
      if (r && (r.inconnu || r.sans_montant || champs.some((c) => r[c] !== undefined))) reponses[p.cle] = JSON.parse(JSON.stringify(r)); else delete reponses[p.cle];
    } else reponses[p.cle] = JSON.parse(JSON.stringify({ ...avant, champs, inconnu: b.inconnu === true ? true : undefined, ...(ferme ? {} : sansMontant ? { sans_montant: true, montant: undefined } : { [b.champ]: b.valeur, ...(b.champ === 'montant' ? { sans_montant: undefined } : {}) }), le: maintenant() }));
    await depot.etatEcrire(CLE_REPONSES + an, { maj: maintenant(), reponses });
    const relu = (await lireReponses(depot, an))[p.cle];
    if (reponses[p.cle] ? !memeReponse(relu, reponses[p.cle]) : relu) return { ok: false, erreur: 'réponse non relue après écriture', reessayer: true };
    return { ok: true, complete: repondue(relu) };
  });
}
/** la base peut ranger les champs dans un autre ordre @param {any} a @param {any} b */
const memeReponse = (a, b) => !!a && !!b && ['montant', 'date', 'inconnu', 'sans_montant', 'le'].every((k) => a[k] === b[k]);

// polices libres du paquet pdfjs-dist (gratuit, embarquées par vercel.json) : l'hébergeur n'en a aucune. Sans elles, le texte d'un PDF qui n'apporte pas
// ses polices (Helvetica, Times…) ne se dessine pas et la page paraît blanche. Liberation remplace toute autre police absente.
const POLICES = fileURLToPath(new URL('../node_modules/pdfjs-dist/standard_fonts/', import.meta.url));
let policesPretes = false;
/** @param {any} GlobalFonts */
function chargerPolices(GlobalFonts) {
  if (policesPretes) return;
  for (const f of ['Regular', 'Bold', 'Italic', 'BoldItalic']) if (!GlobalFonts.registerFromPath(`${POLICES}LiberationSans-${f}.ttf`, 'sans-serif')) throw new Error('polices absentes du serveur');
  policesPretes = true;
}

/** image droite d'une page, ou d'une partie de la page d'un PDF (zone, avant redressement) @param {Buffer} octets @param {string} type @param {number} page @param {number} deg @param {number[] | null} [zone] @returns {Promise<{ type: string, octets: Buffer, pages: number }>} */
export async function imageDePage(octets, type, page, deg, zone = null) {
  const pdf = octets.subarray(0, 5).toString('latin1') === '%PDF-';
  // photo : envoyée telle quelle, le navigateur la redresse d'après sa note d'orientation
  if (!pdf && /^image\/(jpeg|png|webp)$/.test(type) && octets.length <= ENVOI_MAX) return { type, octets, pages: 1 };
  const { loadImage, createCanvas, GlobalFonts } = await import('@napi-rs/canvas');
  let source = octets, pages = 1;
  if (pdf) {
    const { getDocumentProxy, renderPageAsImage } = await import('unpdf');
    chargerPolices(GlobalFonts);
    const doc = await getDocumentProxy(new Uint8Array(octets), { standardFontDataUrl: POLICES, useSystemFonts: false });
    pages = doc.numPages;
    if (page > pages) throw new Error('page absente du papier');
    const largeur = (await doc.getPage(page)).getViewport({ scale: 1 }).width || 595;
    source = Buffer.from(await renderPageAsImage(doc, page, { canvasImport: () => import('@napi-rs/canvas'), scale: Math.min(5, LARGEUR / (largeur * (zone ? zone[2] - zone[0] : 1))) }));
  }
  const img = await loadImage(source), [x0, y0, x1, y1] = pdf && zone ? zone : [0, 0, 1, 1], L = (x1 - x0) * img.width, H = (y1 - y0) * img.height, k = Math.min(1, LARGEUR / L), l = Math.round(L * k), h = Math.round(H * k), couche = deg === 90 || deg === 270;
  const c = createCanvas(couche ? h : l, couche ? l : h), x = c.getContext('2d');
  x.translate(c.width / 2, c.height / 2); x.rotate((deg * Math.PI) / 180); x.drawImage(img, x0 * img.width, y0 * img.height, L, H, -l / 2, -h / 2, l, h);
  return { type: 'image/jpeg', octets: c.toBuffer('image/jpeg', 80), pages };
}

/** image d'un papier de la liste @param {string} at @param {{ an: number, cle: string, page?: number }} q @param {{ depot?: any, fetch?: any }} [o] */
export async function imageDuPapier(at, { an, cle, page: demandee = 0 }, { depot = depotSupabase(), fetch: f = fetch } = {}) {
  const p = (await lesSansPreuve(depot, an)).find((x) => x.cle === cle);
  if (!p || !/^[A-Za-z0-9!_-]{1,80}$/.test(p.fichier)) return { erreur: 'papier inconnu', statut: 404 };
  const fiche = (await depot.lire([p.fichier])).get(p.fichier);
  if (fiche && (estLocataire(fiche) || /^quarantaine/.test(String(fiche.erreur || '')))) return { erreur: 'papier protégé', statut: 403 };
  const sha = String(p.empreinte_fichier), lus = await lireGroupe(depot, [CLE_SCAN + sha, CLE_PLACE + sha]);
  const m = demandee ? null : (await lireMarques(depot, [sha])).get(cle), zone = m && m.zone ? avecMarge(m.zone) : null;
  const place = lus.get(CLE_PLACE + sha), page = demandee || (zone && m && m.page) || questionsDe(p, lus.get(CLE_SCAN + sha) || null, null).page || 1;
  const deg = ((place && place.pages) || []).find((/** @type {any} */ x) => x.page === page)?.deg || 0;
  const r = await f(`https://graph.microsoft.com/v1.0/me/drive/items/${encodeURIComponent(p.fichier)}/content`, { headers: { Authorization: 'Bearer ' + at } });
  if (!r.ok) return { erreur: 'OneDrive a répondu ' + r.status, statut: 502 };
  return imageDePage(Buffer.from(await r.arrayBuffer()), String(r.headers.get('content-type') || '').split(';')[0], page, deg, zone);
}

/** Routes de l'écran @param {string} op @param {any} req @param {any} res @param {any} d */
export async function opPapiers(op, req, res, { send, guard, isLoggedIn, jetonServeur, ...o }) {
  if (req.method === 'POST' ? !isLoggedIn(req) : !guard(req, res)) return req.method === 'POST' ? send(res, 401, { error: 'login', message: 'Seule la personne connectée à l’appli peut répondre.' }) : undefined;
  const q = new URL(req.url, 'http://x').searchParams, an = anOk(q.get('an') || jourParis().slice(0, 4)), domaine = q.get('domaine') || null;
  try {
    if (op === 'papiers-a-valider' && req.method === 'POST') {
      const r = await repondrePapier(req.body && typeof req.body === 'object' ? req.body : {}, o);
      return send(res, r.ok ? 200 : /** @type {any} */ (r).reessayer ? 500 : 400, r);
    }
    if (req.method !== 'GET') return send(res, 405, { error: 'GET seulement' });
    if (!an || (domaine && !DOMAINES.includes(domaine))) return send(res, 400, { error: 'demande illisible' });
    if (op === 'papiers-a-valider') return send(res, 200, q.get('compte') === '1' ? await compterPapiers(an, domaine, o.depot) : await listePapiers({ an, domaine }, o));
    const at = await jetonServeur('Files.Read.All offline_access');
    if (!at) return send(res, 503, { error: 'onedrive', message: 'OneDrive ne répond pas, réessaie.' });
    const r = /** @type {any} */ (await imageDuPapier(at, { an, cle: String(q.get('cle') || ''), page: /^[1-9]\d{0,3}$/.test(q.get('page') || '') ? Number(q.get('page')) : 0 }, o));
    if (r.erreur) return send(res, r.statut, { error: 'image', message: r.erreur });
    res.statusCode = 200; res.setHeader('Content-Type', r.type); res.setHeader('Cache-Control', 'private, max-age=3600'); res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('X-Pages', String(r.pages));
    return res.end(r.octets);
  } catch (e) { const x = /** @type {any} */ (e); console.warn(op, x && x.message); return send(res, x && x.status === 423 ? 423 : 500, { error: 'serveur', message: String((x && x.message) || x).slice(0, 200) }); }
}
