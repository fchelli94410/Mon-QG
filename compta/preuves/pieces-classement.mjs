// Lot « robot incrémental » (21/12/2026) : étape « pièces » du robot « Classement » (plan de reconstruction, étape 5), sortie de
// compta/preuves/classement.mjs pour être testée sans réseau. Chaque ligne « pièce attendue » est cherchée dans les pièces
// rangées des biens, puis dans les mails Outlook et leurs pièces jointes. Lu une fois = rangé en base (compta/preuves/cache-robot.js,
// op cacherobot) : au passage suivant, une pièce à la même date de modification n'est pas retéléchargée, un contenu déjà lu
// (même empreinte, même version de lecture) n'est pas relu, une fouille de fenêtre close n'est pas refaite.
// Aucune coupure à l'horloge : le résultat ne dépend pas du temps ; le seul plafond est celui du job.
// Journal PUBLIC : des comptes et des durées seulement (aucun montant, libellé, nom de fichier).
import { fenetreDuNom, horsAnneeFichier, jugerPieces, montantsDExport, montantsDuTexte, relierPieces, texteDExport, VERSION_RELIER } from './relier.js';
import { extDe, jugerPiecesJointes, lirePieceJointe, porteMontant } from './pj.js';
import { montantsDuMail, requetesMails } from '../../api/_compta_mails.js';
import { causesNonRangement, cleFouille, cleLecture, clePJ, ID_ONEDRIVE, sha256 } from './cache-robot.js';
import { construireRecherche, envoyerRecherche } from './recherche-papier.js';
import { pieceCouverte } from './pages-vues.js';
import { readFileSync } from 'node:fs';

// lot A-3b-2 : règles de lien et liste fermée des raisons « à prouver » du juge des lignes « pièce »
export const JUGE_PIECES = JSON.parse(readFileSync(new URL('../../config/pieces-juge.json', import.meta.url), 'utf8'));

const TEXTE_MAX = 200000; // texte gardé par le serveur (api/_compta_base.js › MAX_TEXTE)
const LOT_FICHIERS = 400; // fichiers par envoi piecesrobot (serveur : 500 au plus)
const ENVOI_MAX = 3.5e6; // corps d'un envoi piecesrobot (Vercel : 4,5 Mo au plus)
const PJ_MAX_KO = 30 * 1024, SHA256 = /^[0-9a-f]{64}$/;
const PARALLELE = 3; // téléchargements à la fois (mesuré : 3 sur Vercel gratuit, skill fabrication-appli)
const SUITES_MAX = 6; // reprises d'une fouille coupée par le temps du serveur (lot robot-cache-2) ; au-delà : cause « temps », refaite au passage suivant
const PAQUET = 60; // pièces des biens par paquet : lues, rangées (piecesrobot) puis notées en mémoire, avant le paquet suivant
const sansChiffre = (/** @type {any} */ m) => String(m || '').replace(/\d[\d .]*,\d\d/g, '…').replace(/\d{5,}/g, '…').slice(0, 160);
const jourParis = (/** @type {number} */ t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(t));

/** applique fn à chaque élément, n à la fois, résultats dans l'ordre @template T, R @param {T[]} xs @param {number} n @param {(x: T) => Promise<R>} fn */
export async function enParallele(xs, n, fn) {
  /** @type {R[]} */ const out = new Array(xs.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, xs.length) }, async () => { for (let k = i++; k < xs.length; k = i++) out[k] = await fn(xs[k]); }));
  return out;
}

/** lot pj-gardees-1 : raison d'une pièce jointe laissée au passage suivant ; passagère : la ligne n'est jamais « aucune pièce » */
export const PLACE = 'place du passage', PANNE = 'mémoire en erreur';
/**
 * Lot pj-gardees-1 : la place du passage (plafond.js) pour ce qui peut attendre. À partir de debut() (étape des pièces jointes), la mémoire du
 * robot n'est plus lue en base quand la place manque : null, comme un appel en erreur ; les écritures passent toujours. Une lecture n'est jamais
 * relancée par le robot (la place serait vérifiée une fois pour trois appels). nonLues : clé pas lue → sa cause ; jamais « absente ».
 * @param {{ appel: (q: string, corps?: any, seul?: boolean) => Promise<any>, place: { permet: (octets: number) => boolean, dit: () => string | null, piecePlusGrosse: () => number } }} o
 */
export function placeFacultative({ appel, place }) {
  let depuis = false;
  /** @type {Map<string, string>} */ const nonLues = new Map();
  return {
    ...place, nonLues, debut() { depuis = true; },
    /** @param {string} q @param {any} corps */
    async appelMemoire(q, corps) {
      if (!depuis || corps?.mode !== 'lire') return appel(q, corps);
      const libre = place.permet(0), r = libre ? await appel(q, corps, true).catch(() => null) : null;
      // un lot en erreur est redécoupé jusqu'à une clé (cache-robot.js) : seule celle qui échoue vraiment est notée
      if (corps.cles?.length === 1) { const k = `${corps.genre}:${corps.cles[0]}`; if (r?.ok) nonLues.delete(k); else nonLues.set(k, libre ? PANNE : PLACE); }
      return r;
    }
  };
}
const SANS_LIMITE = { permet: () => true, dit: () => null, piecePlusGrosse: () => Infinity, debut() {}, nonLues: /** @type {Map<string, string>} */ (new Map()) };

/**
 * @param {{ an: number, attendues: any[], inter: any, appel: (q: string, corps?: any, seul?: boolean) => Promise<any>, cache: ReturnType<typeof import('./cache-robot.js').creerCache>,
 *   place?: { permet: (octets: number) => boolean, dit: () => string | null, piecePlusGrosse: () => number, debut: () => void, nonLues: Map<string, string> }, versions: { lecture: string, texte?: string, fouille: string }, lecteurs: { pdf: (o: Buffer) => { texte: string, relues: number, nonLues: number, vierges?: number }, pj: (o: Buffer, ext: string) => ReturnType<typeof lirePieceJointe> },
 *   log?: (l: string) => void, horloge?: () => number, delais?: { liste?: number, part?: number, mails?: number, pj?: number, recherche?: { essai?: number, pauses?: number[] } } }} o
 */
export async function etapePieces({ an, attendues, inter, appel, cache, place = SANS_LIMITE, versions, lecteurs, log = (l) => console.log(l), horloge = Date.now, delais = {} }) {
  const D = { liste: 180000, part: 60000, mails: 150000, pj: 90000, ...delais };
  const course = (/** @type {Promise<any>} */ p, /** @type {number} */ ms, /** @type {any} */ sinon) => Promise.race([p, new Promise((ok) => { const t = setTimeout(() => ok(sinon), ms); t.unref?.(); })]).catch((e) => ({ ...sinon, erreur: sinon.erreur || e.message }));
  const bilan = (/** @type {string} */ etape, /** @type {number} */ t0, /** @type {Record<string, number>} */ c) => log(`bilan ${etape} : ${Math.round((horloge() - t0) / 1000)} s, ${Object.entries(c).map(([k, n]) => `${k} ${n}`).join(', ')}`);
  let t0 = horloge();
  const lp = await course(appel(`op=piecesbiens&an=${an}`), D.liste, { ok: false, erreur: 'liste trop longue (3 min)' });
  if (!lp.ok) {
    // relecture du lot A-3b-2 (MOYEN 1) : sans liste, chaque ligne « à prouver » (liste-pieces-indisponible) et écart bloquant
    log(`pièces des biens : liste indisponible (${sansChiffre(lp.erreur)})`);
    const jp = jugerPieces(attendues, null, { juge: JUGE_PIECES });
    for (const m of ecartsJugePieces({ lp, jp }, attendues.length)) log(`::error::juge des pièces : ${m}`);
    return { lp, jp, r: null };
  }
  /** pièce d'un bien en parts de 3 Mo, vérifiée par l'empreinte de la pièce entière ; null si injoignable */
  const telecharger = async (/** @type {any} */ x) => {
    try {
      /** @type {Buffer[]} */ const parts = [];
      let empreinte = '', n = 1;
      for (let i = 0; i < n; i++) {
        const q = await course(appel(`op=piecebien&id=${encodeURIComponent(x.id)}&partie=${i}`), D.part, { ok: false });
        if (!q.ok || typeof q.contenu !== 'string' || (empreinte && q.empreinte !== empreinte)) return null;
        empreinte = String(q.empreinte); n = Number(q.parties) || 1;
        parts.push(Buffer.from(q.contenu, 'base64'));
      }
      const o = Buffer.concat(parts);
      return sha256(o) === empreinte ? { octets: o, sha: empreinte } : null;
    } catch { return null; }
  };
  const lisible = (/** @type {any} */ x) => ID_ONEDRIVE.test(String(x.id || ''));
  const cp = { listes: 0, enBase: 0, telecharges: 0, relus: 0, ocr: 0, injoignables: 0 };
  /**
   * Un fichier rangé : lecture en mémoire (même date de modification, même version) ou téléchargée puis lue.
   * @param {any} x @param {'pdf'|'export'|'pj'} sorte @param {(o: Buffer) => any} lire
   * @returns {Promise<null | { lec: any, sha: string, neuf: boolean, lectureNeuve: boolean }>}
   */
  const lireFichier = async (x, sorte, lire) => {
    cp.listes++;
    const f = lisible(x) ? cache.obtenir('fichier', x.id) : null;
    if (f && x.modifie && f.modifie === x.modifie) {
      const lec = cache.lecture(cleLecture(sorte, f.sha, extDe(x.nom)), versions.lecture);
      if (lec) { cp.enBase++; return { lec, sha: f.sha, neuf: false, lectureNeuve: false }; }
    }
    const t = await telecharger(x);
    if (!t) { cp.injoignables++; return null; }
    cp.telecharges++;
    await cache.precharger('lecture', [cleLecture(sorte, t.sha, extDe(x.nom))]);
    let lec = cache.lecture(cleLecture(sorte, t.sha, extDe(x.nom)), versions.lecture);
    const lectureNeuve = !lec;
    if (!lec) {
      try { lec = { v: versions.lecture, ...(versions.texte ? { vt: versions.texte } : {}), ...lire(t.octets) }; } catch { cp.injoignables++; return null; } // PDF abîmé : non lu
      cp.relus++; if (lec.relues > 0) cp.ocr++;
    }
    return { lec, sha: t.sha, neuf: true, lectureNeuve };
  };
  /** lecture et correspondance id → contenu notées en mémoire (rangées au prochain vider) */
  const noter = (/** @type {any} */ x, /** @type {string} */ sorte, /** @type {{ lec: any, sha: string, neuf: boolean, lectureNeuve: boolean }} */ l) => {
    if (l.lectureNeuve) cache.noter('lecture', cleLecture(sorte, l.sha, extDe(x.nom)), l.lec);
    if (l.neuf && x.modifie && lisible(x)) cache.noter('fichier', x.id, { sha: l.sha, modifie: x.modifie });
  };
  // seules les pièces dont la fenêtre du nom touche l'année jugée (et le 1er trimestre suivant) sont lues ; celles de l'année d'abord
  const utiles = lp.pieces.filter((/** @type {any} */ x) => { const f = fenetreDuNom(x.nom); return f && f.fin >= `${an}-01-01` && f.debut <= `${an + 1}-03-31`; });
  utiles.sort((/** @type {any} */ a, /** @type {any} */ b) => Number(fenetreDuNom(a.nom)?.debut > `${an}-12-31`) - Number(fenetreDuNom(b.nom)?.debut > `${an}-12-31`));
  const horsNomATraiter = (lp.horsNom || []).filter((/** @type {any} */ x) => !horsAnneeFichier(x, an));
  const horsNomAnnee = (lp.horsNom || []).length - horsNomATraiter.length;
  // lot scans-2h : fichier d'une autre année par son nom, mais dont une pièce notée de l'année attend sa preuve (ticket de 2025 dans un scan
  // nommé 2026) : lu pour le second lecteur seulement, il ne change ni le juge des lignes de banque ni ses compteurs
  const att = await course(appel('op=scansrobot', { attendus: true, an }), D.part, { ok: false }), attendus = new Set(att && att.ok && Array.isArray(att.fichiers) ? att.fichiers.map(String) : []);
  if (!att || !att.ok) log('scans en doute d\'une autre année par leur nom : liste indisponible, non lus cette fois');
  const deja = new Set([...utiles, ...horsNomATraiter].map((x) => x.id));
  const autreAnnee = [...lp.pieces, ...(lp.horsNom || [])].filter((/** @type {any} */ x) => attendus.has(String(x.id)) && !deja.has(x.id) && /\.pdf$/i.test(x.nom));
  await cache.precharger('fichier', [...utiles, ...horsNomATraiter, ...autreAnnee].filter(lisible).map((x) => x.id));
  await cache.precharger('lecture', [...utiles, ...horsNomATraiter, ...autreAnnee].filter(lisible).map((x) => {
    const f = cache.obtenir('fichier', x.id), s = /\.pdf$/i.test(x.nom) ? 'pdf' : /\.(csv|txt)$/i.test(x.nom) ? 'export' : 'pj';
    return f && x.modifie && f.modifie === x.modifie ? cleLecture(s, f.sha, extDe(x.nom)) : null;
  }).filter((/** @type {string|null} */ c) => c !== null));
  // lot constat-pages-1 : pages vues à l'œil (deux agents, fait rangé) ; panne = comme sans fait
  const pv = await course(appel(`op=pagesvues&an=${an}`), D.part, { ok: false });
  const vues = pv && pv.ok && Array.isArray(pv.faits) ? new Map(pv.faits.filter((/** @type {any} */ f) => f && typeof f.empreinte === 'string').map((/** @type {any} */ f) => [f.empreinte, f.pages])) : null;
  if (!vues) log('constats de pages non lus (pages vues à l\'œil ignorées cette fois)');
  let vuesOeil = 0;
  /** @type {any[]} */ const lues = [], horsNomLus = [], autreAnneeLus = [];
  let autresInjoignables = 0, horsNomIllisibles = 0, ocrPartiels = 0, sansVraiTexte = 0, ocr = 0, vierges = 0, piecesBlanches = 0, sansOrientation = 0;
  /** @type {Record<string, number>} */ const causesHorsNom = {};
  const rb = { envoyees: 0, rangees: 0, refusees: 0, textes: 0, sansDate: 0, erreurs: 0 };
  const taches = [...utiles.map((x) => ({ x, horsNom: false })), ...horsNomATraiter.map((x) => ({ x, horsNom: true })), ...autreAnnee.map((x) => ({ x, horsNom: false, autre: true }))];
  for (let p = 0; p < taches.length; p += PAQUET) {
    const paquet = taches.slice(p, p + PAQUET);
    const res = await enParallele(paquet, PARALLELE, async ({ x, horsNom, autre }) => {
      const sorte = !horsNom || /\.pdf$/i.test(x.nom) ? 'pdf' : /\.(csv|txt)$/i.test(x.nom) ? 'export' : 'pj';
      const lire = sorte === 'pdf' ? lecteurs.pdf : sorte === 'export' ? (/** @type {Buffer} */ o) => ({ texte: texteDExport(o) }) : (/** @type {Buffer} */ o) => {
        const lu = lecteurs.pj(o, extDe(x.nom));
        return { textes: lu.textes, complet: lu.complet, causes: lu.causes };
      };
      return { x, horsNom, autre, sorte, l: await lireFichier(x, sorte, lire) };
    });
    /** @type {any[]} */ const aRanger = [];
    for (const { x, horsNom, autre, sorte, l } of res) {
      if (!l) { if (autre) { cp.injoignables--; autresInjoignables++; } continue; }
      if (sorte === 'pj') {
        const lu = { textes: l.lec.textes, complet: l.lec.complet, causes: l.lec.causes };
        horsNomLus.push({ dossier: x.dossier, nom: x.nom, id: x.id, lu });
        if (!lu.complet) { horsNomIllisibles++; for (const c of new Set(lu.causes)) causesHorsNom[c] = (causesHorsNom[c] || 0) + 1; }
        noter(x, sorte, l);
        continue;
      }
      if (sorte === 'export') {
        noter(x, sorte, l);
        if (l.lec.texte === null) { horsNomIllisibles++; continue; } // export dans un encodage non lu
        horsNomLus.push({ dossier: x.dossier, nom: x.nom, id: x.id, modifie: x.modifie, texte: l.lec.texte, pdf: false });
        continue;
      }
      // PDF : pages sans vrai texte relues par OCR ; une page restée sans texte rend la pièce « non lue en entier »
      const y = { dossier: x.dossier, nom: x.nom, id: x.id, modifie: x.modifie, sha: l.sha, texte: l.lec.texte, ocr: l.lec.relues > 0 || l.lec.nonLues > 0 || l.lec.vierges > 0, complet: !l.lec.nonLues, pdf: true };
      // lot 14 : PDF lu (téléchargé) rangé comme une lecture (op piecesrobot) ; noté en mémoire seulement une fois rangé
      if (l.neuf) aRanger.push({ y, sha: l.sha, x, l }); else noter(x, sorte, l);
      if (autre) { autreAnneeLus.push(y); continue; }
      if (l.lec.relues) ocr++;
      if (l.lec.sansOrientation) sansOrientation += l.lec.sansOrientation; // lot A-3b-2 : détection d'orientation en échec
      if (vues && pieceCouverte(l.lec, vues.get(l.sha))) vuesOeil++; // lot constat-pages-1 : chaque page en cause vue à l'œil ; y inchangé
      else {
        if (l.lec.vierges) { vierges += l.lec.vierges; piecesBlanches++; } // lot A-3b-1 : pages blanches ; lot A-3b-2 : jamais une preuve d'absence
        if (l.lec.nonLues) { if (l.lec.relues) ocrPartiels++; else sansVraiTexte++; }
      }
      (horsNom ? horsNomLus : lues).push(y);
    }
    const r = await rangerLues(aRanger.map((a) => ({ ...a.y, sha256: a.sha })), appel);
    for (const k of Object.keys(rb)) rb[/** @type {keyof typeof rb} */ (k)] += r.compte[/** @type {keyof typeof rb} */ (k)];
    for (const a of aRanger) if (r.rangees.has(a.y.id) || !a.y.modifie) noter(a.x, 'pdf', a.l);
    await cache.vider();
  }
  await reparerDepuisMemoire(versions.lecture, appel, log); // lot textes-complets-1 : après le dernier cache.vider
  log(`pièces lues rangées en base (lot 14) : ${rb.envoyees} envoyées, ${rb.rangees} rangées, ${rb.refusees} refusées, ${rb.textes} textes gardés, ${rb.sansDate} sans date de modification, ${rb.erreurs} envoi(s) en erreur`);
  bilan('pièces des biens', t0, { listées: cp.listes, 'déjà en base': cp.enBase, téléchargées: cp.telecharges, relues: cp.relus, OCR: cp.ocr, injoignables: cp.injoignables });
  if (attendus.size) log(`scans en doute d'une autre année par leur nom : ${autreAnnee.length} listé(s), ${autreAnneeLus.length} lu(s), ${autresInjoignables} injoignable(s)`);
  const injoignables = cp.injoignables;
  // lot A-3b-2a : seules les pièces datées par leur nom sont rapprochées (règle des PDF au nom non daté reportée au lot A-3b-2b)
  const r = relierPieces(attendues, lues, inter.piecesBiens?.paiements);
  const parDossier = Object.entries(r.reliees.reduce((/** @type {Record<string, number>} */ a, x) => ({ ...a, [x.dossier]: (a[x.dossier] || 0) + 1 }), {})).map(([k, n]) => `${k} ${n}`).join(', ');
  const regleDe = new Map(attendues.map((x) => [x.id, x.regle]));
  /** @type {Record<string, number[]>} */ const parRegle = {};
  for (const x of attendues) parRegle[x.regle] = parRegle[x.regle] || [0, 0];
  for (const x of attendues) parRegle[x.regle][1]++;
  for (const x of r.reliees) parRegle[String(regleDe.get(x.ligne))][0]++;
  log(`  reliées par règle : ${Object.entries(parRegle).sort((a, b) => b[1][1] - a[1][1]).map(([k, [n, t]]) => `${k} ${n}/${t}`).join(', ')}`);

  // fouille des mails Outlook des lignes sans pièce rangée : 1 ligne par appel (lot robot-cache-2 : 2 lignes partageaient les 40 s du
  // serveur, la 2e finissait « temps »), 3 appels à la fois ; une fouille coupée par le temps est reprise où elle s'était arrêtée (état
  // { suite } rendu par le serveur) ; une fouille rangée (fenêtre close, sans cause passagère, même version des requêtes) n'est pas refaite
  t0 = horloge();
  /** @type {Map<string, { complet: boolean, avecMontant: number }>} */ const mails = new Map();
  /** @type {Map<string, any>} */ const bruts = new Map();
  const jourFouille = jourParis(horloge());
  const aFouiller = r.sansPiece.map((/** @type {any} */ x) => attendues.find((a) => a.id === x.ligne)).filter(Boolean);
  const cleDe = new Map(aFouiller.map((a) => [a.id, cleFouille(a)]));
  await cache.precharger('fouille', [...cleDe.values()]);
  /** @type {any[]} */ const aFaire = [];
  for (const a of aFouiller) {
    const v = cache.obtenir('fouille', /** @type {string} */ (cleDe.get(a.id)));
    if (v && v.v === versions.fouille) { const { v: _v, le: _le, au: _au, ...x } = v; bruts.set(String(a.id), structuredClone({ id: String(a.id), ...x })); } else aFaire.push(a);
  }
  const fouillesEnBase = aFouiller.length - aFaire.length;
  const paquets = aFaire.map((a) => [a]);
  let erreursMails = 0, fouillesRangees = 0, reprises = 0;
  /** @type {Record<string, number>} */ const causesMails = {}, causesNonFinies = {}, nonRangees = {};
  /** @type {any[][]} */ const aRejouer = [];
  const parId = new Map(aFouiller.map((a) => [String(a.id), a]));
  /** @type {Map<string, any>} */ const etats = new Map();
  /** @type {Map<string, number>} */ const suites = new Map();
  // un appel en erreur est rejoué une fois, ligne par ligne, après les autres (délai, coupure, 504)
  const ouvrier = async (/** @type {any[][]} */ file, /** @type {boolean} */ dernier) => {
    for (let p = file.shift(); p; p = file.shift()) {
      const q = await course(appel('op=mailspieces', { lignes: p.map((/** @type {any} */ a) => ({ id: a.id, date: a.date, montant: a.montant, libelle: a.libelle, ...(etats.has(String(a.id)) ? { etat: etats.get(String(a.id)) } : {}) })) }), D.mails, { ok: false, erreur: 'délai du robot' });
      if (!q.ok || !Array.isArray(q.resultats)) {
        if (dernier) {
          erreursMails++; const c = sansChiffre(String(q.erreur || 'réponse illisible')).slice(0, 60); causesMails[c] = (causesMails[c] || 0) + 1;
          nonRangees['appel en erreur'] = (nonRangees['appel en erreur'] || 0) + p.length;
        } else for (const a of p) aRejouer.push([a]);
        continue;
      }
      const aujourdhui = jourParis(horloge());
      for (const y of q.resultats) {
        let x = y;
        const a = parId.get(String(x.id));
        // fouille coupée par le temps du serveur : reprise avec son état (même résultat qu'une fouille d'un seul tenant)
        if (a && x && x.suite && typeof x.suite === 'object') {
          const n = (suites.get(String(a.id)) || 0) + 1;
          suites.set(String(a.id), n);
          if (n <= SUITES_MAX) { reprises++; etats.set(String(a.id), x.suite); file.push([a]); continue; }
          x = { id: String(a.id), mails: 0, avecMontant: 0, complet: false, causes: { temps: 1 } }; // reprises épuisées : passagère
        }
        bruts.set(String(x.id), x);
        if (!a) continue;
        const au = requetesMails(a).au;
        const non = causesNonRangement(x, au, aujourdhui, { coupeeStable: q.coupes === 'taille' });
        if (!non.length) { const { id: _id, ...reste } = structuredClone(x); cache.noter('fouille', /** @type {string} */ (cleDe.get(a.id)), { v: versions.fouille, le: new Date(horloge()).toISOString(), au, ...reste }); fouillesRangees++; }
        for (const c of new Set(non)) nonRangees[c] = (nonRangees[c] || 0) + 1;
      }
    }
  };
  await Promise.all([ouvrier(paquets, false), ouvrier(paquets, false), ouvrier(paquets, false)]);
  await Promise.all([ouvrier(aRejouer, true), ouvrier(aRejouer, true), ouvrier(aRejouer, true)]);
  await cache.vider();
  bilan('fouille des mails', t0, { lignes: aFouiller.length, 'déjà en base': fouillesEnBase, fouillées: aFaire.length, rangées: fouillesRangees, reprises, 'appels en erreur': erreursMails });
  // lot robot-cache-2 : pourquoi une fouille n'est pas rangée (mots fixes, aucun contenu) ; chaque ligne compte une fois par cause
  log(`fouilles non rangées par cause : ${Object.entries(nonRangees).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${sansChiffre(k).slice(0, 50)} ${n}`).join(', ') || 'aucune'}`);

  // pièces jointes des mails : PDF et scans (OCR), images (OCR), tableurs, documents, zip, mails joints ; une pièce lue une fois
  // (même contenu, même version de lecture) n'est jamais relue
  // lot pj-gardees-1 : rangée dès qu'elle est lue ; même pièce à plusieurs mails : reconnue à son empreinte, jamais reprise ; place du passage
  // presque prise : le reste attend le passage suivant, celui-ci va au bout
  t0 = horloge();
  place.debut();
  const cj = { listees: 0, enBase: 0, telechargees: 0, relues: 0, reconnues: 0 };
  const tous = [...new Map([...bruts.values()].filter((x) => x.completSiLues === true && Array.isArray(x.aLire)).flatMap((x) => x.aLire).map((a) => [clePJ(a), a])).values()];
  await cache.precharger('pj', tous.map(clePJ));
  const lectureDe = (/** @type {any} */ a, /** @type {string} */ sha) => cleLecture('pj', sha, String(a.ext || ''));
  await cache.precharger('lecture', tous.map((a) => { const m = cache.obtenir('pj', clePJ(a)); return m ? lectureDe(a, m.sha) : null; }).filter((/** @type {string|null} */ c) => c !== null));
  // même taille et même extension qu'une pièce déjà connue : peut-être la même, son empreinte est demandée avant son contenu
  const allure = (/** @type {any} */ a) => `${a.ko}|${a.ext}`;
  const connues = new Set(tous.filter((a) => cache.obtenir('pj', clePJ(a))).map(allure));
  const octetsDe = (/** @type {any} */ a) => Number(a.ko) * 1024 * 4 / 3; // base64
  /** @type {Map<string, { a: any, cause: string }>} */ const reportees = new Map();
  /** pièce jointe d'un mail, réunie depuis ses parts et vérifiée par son empreinte : { octets } ou { erreur } (mots fixes) ; recue : première part déjà rendue
   * @param {any} a @param {any} [recue] */
  const telechargerPJ = async (a, recue = null) => {
    if (!(a.ko < PJ_MAX_KO)) return { erreur: 'pièce jointe trop lourde' };
    const total = octetsDe(a);
    let pris = 0;
    /** @type {Buffer[]} */ const parts = [];
    let empreinte = '', n = 1;
    for (let i = 0; i < n; i++) {
      const deja = i === 0 && typeof recue?.contenu === 'string';
      if (!deja && !place.permet(Math.max(0, total - pris))) return { erreur: PLACE };
      const q = deja ? recue : await course(appel(`op=mailpj&m=${encodeURIComponent(a.m)}&pj=${encodeURIComponent(a.pj)}&partie=${i}`, undefined, true), D.pj, { ok: false, erreur: 'délai du robot' });
      if (!q.ok || typeof q.contenu !== 'string') return { erreur: q.erreur === 'pièce jointe trop lourde' ? q.erreur : `pièce jointe injoignable (${((x) => (x ? x[1] || x[2] : ''))(/(?:Outlook|HTTP) ([1-5]\d\d)\b|\(([1-5]\d\d)\)/.exec(String(q.erreur || ''))) || (/délai|time|abort/i.test(String(q.erreur || '')) ? 'délai' : 'autre')})` };
      if (empreinte && q.empreinte !== empreinte) return { erreur: 'pièce jointe injoignable' };
      empreinte = String(q.empreinte); n = Number(q.parties) || 1;
      parts.push(Buffer.from(q.contenu, 'base64')); pris += q.contenu.length;
    }
    const o = Buffer.concat(parts);
    return sha256(o) === empreinte ? { octets: o, sha: empreinte } : { erreur: 'pièce jointe injoignable' };
  };
  const montantDe = new Map(attendues.map((a) => [a.id, Math.abs(a.montant)]));
  const cachePJ = await jugerPiecesJointes([...bruts.values()], montantDe, async (a) => {
    cj.listees++;
    const k = clePJ(a), nonLue = (/** @type {string} */ cause) => ({ textes: [], complet: false, causes: [cause] }); // passagère : jamais rangée
    const enBase = (/** @type {string} */ sha) => cache.lecture(lectureDe(a, sha), versions.lecture);
    const rendre = (/** @type {any} */ l) => ({ textes: l.textes, complet: l.complet, causes: l.causes });
    const reporter = (/** @type {string} */ cause) => { reportees.set(k, { a, cause }); return nonLue(cause); };
    let sha = cache.obtenir('pj', k)?.sha ?? null, recue = null;
    const pasLu = (/** @type {string} */ cle) => place.nonLues.get(cle);
    if (!sha && pasLu(`pj:${k}`)) return reporter(String(pasLu(`pj:${k}`)));
    if (!sha && connues.has(allure(a)) && place.permet(0)) {
      const q = await course(appel(`op=mailpj&m=${encodeURIComponent(a.m)}&pj=${encodeURIComponent(a.pj)}&partie=0&empreinte=1`, undefined, true), D.pj, { ok: false });
      if (q.ok && SHA256.test(String(q.empreinte))) {
        sha = String(q.empreinte); recue = q; cache.noter('pj', k, { sha });
        await cache.precharger('lecture', [lectureDe(a, sha)]);
        if (enBase(sha)) { cj.reconnues++; await cache.vider(); return rendre(enBase(sha)); }
      }
    }
    if (sha) {
      if (enBase(sha)) { cj.enBase++; return rendre(enBase(sha)); }
      const cause = pasLu(`lecture:${lectureDe(a, sha)}`);
      if (cause) return reporter(cause);
    }
    const t = await telechargerPJ(a, recue);
    if (!t.octets) return t.erreur === PLACE ? reporter(PLACE) : nonLue(String(t.erreur));
    cj.telechargees++;
    await cache.precharger('lecture', [lectureDe(a, t.sha)]);
    let lec = enBase(t.sha);
    if (!lec) { const lu = lecteurs.pj(t.octets, String(a.ext || '')); lec = { v: versions.lecture, ...(versions.texte ? { vt: versions.texte } : {}), textes: lu.textes, complet: lu.complet, causes: lu.causes }; cache.noter('lecture', lectureDe(a, t.sha), lec); cj.relues++; }
    if (t.sha !== sha) cache.noter('pj', k, { sha: t.sha });
    connues.add(allure(a));
    await cache.vider(); // un passage coupé garde tout ce qu'il a lu
    return rendre(lec);
  }, () => false, new Map(), montantsDuMail);
  await cache.vider();
  bilan('pièces jointes des mails', t0, { listées: cj.listees, 'déjà en base': cj.enBase, téléchargées: cj.telechargees, relues: cj.relues, reconnues: cj.reconnues });
  const attendent = [...reportees.values()].filter((x) => x.cause === PLACE).map((x) => x.a), enPanne = reportees.size - attendent.length, grosses = attendent.filter((a) => octetsDe(a) > place.piecePlusGrosse());
  if (attendent.length) log(`pièces jointes pas encore lues, faute de place dans ce passage : ${attendent.length} (${Math.ceil(attendent.reduce((n, a) => n + Number(a.ko) / 1024, 0))} Mo), dont trop lourdes pour un passage : ${grosses.length} ; leurs lignes restent à prouver, suite au passage suivant`);
  if (enPanne) log(`pièces jointes laissées au passage suivant, mémoire du robot en erreur : ${enPanne}`);
  if (place.dit()) log(`place après les pièces jointes : ${place.dit()}`);
  const pjLues = [...cachePJ.values()];
  /** @type {Record<string, number>} */ const causesPJ = {};
  for (const lu of pjLues) for (const c of new Set(lu.causes)) causesPJ[c] = (causesPJ[c] || 0) + 1;
  for (const x of bruts.values()) {
    mails.set(String(x.id), { complet: x.complet === true, avecMontant: Number(x.avecMontant) || 0 });
    if (x.complet !== true && !(Number(x.avecMontant) > 0)) for (const c of Object.keys(x.causes || { 'cause non dite': 1 })) causesNonFinies[sansChiffre(c).slice(0, 50)] = (causesNonFinies[sansChiffre(c).slice(0, 50)] || 0) + 1;
  }
  const mailsAvec = [...mails.values()].filter((m) => m.avecMontant > 0).length, mailsNonFinis = [...mails.values()].filter((m) => !m.avecMontant && !m.complet).length;
  // « sans pièce » seulement si toutes les pièces rangées ont été lues (règle 2) ; plus de « faute de temps » : 0 par construction
  const horsTemps = 0;
  const nomsSansFenetre = lp.pieces.filter((/** @type {any} */ x) => !fenetreDuNom(x.nom)).length;
  const dossiersComplets = !nomsSansFenetre && lp.dossiersEnErreur === 0 && Array.isArray(lp.horsNom) && !horsNomIllisibles && lp.dossiersNonLus === 0 && !horsTemps && !injoignables && !sansVraiTexte && !ocrPartiels;
  // montant d'une ligne sans pièce écrit dans un fichier au nom non daté : jamais « sans pièce »
  const montantsHorsNom = horsNomLus.filter((x) => !x.lu).map((x) => (x.pdf ? montantsDuTexte(x.texte) : montantsDExport(x.texte)));
  const presents = new Set(r.sansPiece.map((/** @type {any} */ x) => x.ligne).filter((/** @type {string} */ id) => { const a = attendues.find((y) => y.id === id); return a && (montantsHorsNom.some((m) => m.has(Math.abs(a.montant))) || horsNomLus.some((y) => y.lu && porteMontant(y.lu, Math.abs(a.montant), montantsDuMail))); }));
  const jp = jugerPieces(attendues, r, { mails, quotePartAProuver: inter.piecesBiens?.quotePartAProuver || [], dossiersComplets, presents, pagesBlanches: piecesBlanches, juge: JUGE_PIECES });
  // lot SJ-2b : résultat final rangé (recherche-papier:<an>) ; un échec est un écart compté par classement.mjs, le jugement ne change pas
  const closes = new Set(aFouiller.filter((/** @type {any} */ a) => bruts.has(String(a.id)) && jourFouille > requetesMails(a).au).map((/** @type {any} */ a) => a.id));
  const recherche = await envoyerRecherche({ an, juge: JUGE_PIECES, appel, delais: delais.recherche, resultat: construireRecherche({ attendues, verdicts: jp.verdicts, mails, dossiersComplets, pagesBlanches: piecesBlanches, requetes: versions.fouille, closes }) });
  log(recherche.ok ? `recherche des papiers rangée en base : ${attendues.length} ligne(s)` : `recherche des papiers non rangée en base (${recherche.code})`);
  /** @type {Record<string, number>} */ const raisons = {}, regles = {};
  for (const x of jp.verdicts) if (x.raison) raisons[x.raison] = (raisons[x.raison] || 0) + 1; else if (x.regle) regles[x.regle] = (regles[x.regle] || 0) + 1;
  const liste = (/** @type {Record<string, number>} */ o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${sansChiffre(k).slice(0, 50)} ${n}`).join(', ');
  // lot A-3b-2 : 0 ligne classée hors règle, sinon erreur bloquante (ids seulement, jamais de montant ni de libellé)
  for (const m of ecartsJugePieces({ lp, jp }, attendues.length)) log(`::error::juge des pièces : ${m}`);
  log(`juge des lignes « pièce » (étape 5, ${JUGE_PIECES.version}) : reliées ${jp.compte.reliee} (par règle : ${liste(regles) || 'aucune'}), à prouver ${jp.compte.aProuver} (par raison : ${liste(raisons) || 'aucune'} ; « aucune-piece » = prudence, non déductible) ; hors règle ${jp.horsRegle ? jp.horsRegle.length : '?'} ; OCR : ${piecesBlanches} pièce(s) à page blanche, ${sansOrientation} page(s) à orientation indisponible ; pièces rangées toutes lues : ${dossiersComplets ? 'oui' : `non (${horsNomIllisibles} fichier(s) au nom non daté dans un format non lu, ${nomsSansFenetre} à date de nom impossible, ${lp.dossiersNonLus ?? '?'} sous-dossier(s) non lus, ${sansVraiTexte} sans vrai texte (OCR vide), ${ocrPartiels} scan(s) lus en partie, ${injoignables} injoignables, ${lp.dossiersEnErreur ?? '?'} dossier(s) en erreur)`} ; fichiers au nom non daté : ${(lp.horsNom || []).length} (${horsNomAnnee} hors de l'année par leur nom, ${horsNomLus.length} lus, ${horsNomIllisibles} non lus en entier${Object.keys(causesHorsNom).length ? ` : ${liste(causesHorsNom)}` : ''}) ; mails fouillés pour ${mails.size}/${aFouiller.length} ligne(s) sans pièce rangée (montant trouvé ${mailsAvec}, fouille non finie ${mailsNonFinis}${mailsNonFinis ? ` (lignes par cause : ${Object.entries(causesNonFinies).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')})` : ''} ; ${erreursMails} appel(s) en erreur après reprise${erreursMails ? ` : ${Object.entries(causesMails).map(([k, n]) => `${k} ${n}`).join(', ')}` : ''} ; pièces jointes lues par le robot : ${pjLues.length}, en entier ${pjLues.filter((x) => x.complet).length}${Object.keys(causesPJ).length ? ` (non lues en entier, par cause : ${liste(causesPJ)})` : ''})`);
  log(`pièces des biens (${VERSION_RELIER}) : ${lp.pieces.length} rangées (${lp.dossiersEnErreur || 0} dossier(s) en erreur), ${utiles.length} datées de l'année, ${lues.length} lues (${ocr} lues par OCR, ${vierges} page(s) blanche(s), ${vuesOeil} pièce(s) dont les pages non lues ont été vues à l'œil (constat rangé), ${vues ? (Number.isInteger(pv.refuses) ? pv.refuses : 0) : '?'} fait(s) refusé(s), ${r.sansTexte} encore sans texte, ${r.sansDate} sans date dans le nom, ${r.aPaiements} à factures datées dans le texte, ${injoignables} injoignables ou trop lourdes) ; lignes « pièce » reliées ${r.reliees.length}/${attendues.length} (${parDossier || 'aucune'} ; dont ${r.reliees.filter((/** @type {any} */ x) => x.plusieurs).length} à plusieurs pièces du même bien, ${r.reliees.filter((/** @type {any} */ x) => x.par === 'facture' || x.par === 'somme').length} par les factures datées dans le texte, dont ${r.reliees.filter((/** @type {any} */ x) => x.hors > 0).length} avec une part hors bien lue sur l'en-tête des factures et ${r.reliees.filter((/** @type {any} */ x) => (x.par === 'facture' || x.par === 'somme') && x.hors === null).length} à en-tête non lu), ambiguës ${r.ambigues.length}, candidates par le montant seul (non reliées) ${r.candidats.length}, sans pièce ${r.sansPiece.length}`);
  // action 14 : PDF à pages scannées, comparés ensuite par un second lecteur (compta/preuves/scans.mjs)
  const scans = [...lues, ...horsNomLus, ...autreAnneeLus].filter((y) => y.pdf && y.ocr);
  return { lp, jp, r, scans, telecharger, recherche, compte: { pieces: cp, pj: cj, fouilles: { enBase: fouillesEnBase, faites: aFaire.length, rangees: fouillesRangees } } };
}

/**
 * Écarts bloquants du juge des pièces (lot A-3b-2), comptés par le robot « Classement » (mots fixes, aucun montant ni libellé) :
 * liste des pièces indisponible (aucune ligne jugée sur pièces), ou lignes classées hors règle (ni règle de lien écrite, ni raison
 * de la liste fermée config/pieces-juge.json). Sans juge rendu, ou sans liste fermée lue : toutes les lignes hors règle.
 * @param {any} ep résultat d'etapePieces @param {number} n nombre de lignes « pièce » @returns {string[]}
 */
export function ecartsJugePieces(ep, n) {
  /** @type {string[]} */ const e = [];
  if (ep?.lp && !ep.lp.ok) e.push(`liste des pièces des biens indisponible : ${n} ligne(s) « pièce » à prouver sans recherche`);
  const h = ep?.jp?.horsRegle;
  if (!Array.isArray(h) || h.length) e.push(`${Array.isArray(h) ? h.length : n} ligne(s) classée(s) hors règle (ni règle de lien écrite, ni raison de la liste fermée config/pieces-juge.json)`);
  return e;
}

/**
 * Lot textes-complets-1 : textes rangés incomplets réparés par l'appli depuis les lectures complètes que ce robot a déjà gardées (même
 * version de lecture) ; panne (402, délai, base) écrite au journal, le passage continue. Journal : nombres seulement.
 * @param {string} version @param {(q: string, corps?: any) => Promise<any>} appel @param {(l: string) => void} log
 */
export async function reparerDepuisMemoire(version, appel, log) {
  const r = await appel('op=piecesrobot', { fichiers: [], version_lecture: version }).catch(() => null), x = r && r.reparation;
  if (!x || x.ok !== true) { log(`réparation des textes non faite (${x && typeof x.raison === 'string' ? x.raison.slice(0, 40) : 'appel en panne'}) : refaite au passage suivant`); return null; }
  log(`textes réparés depuis la mémoire : ${x.repares} ; non réparés : ${x.non_repares} (autre version ${x.autre_version}, pages non lues ${x.pages_non_lues}, sans lecture gardée ${x.sans_lecture}) ; déjà complets : ${x.deja_complets} ; restants : ${x.restants}`);
  return x;
}

/**
 * Lot 14 : PDF des biens lus ici rangés en base par l'op piecesrobot, en envois de moins de 3,5 Mo ; une lecture sans date de
 * modification OneDrive n'est pas envoyée. Retourne les comptes et les ids rangés.
 * @param {{ id: string, nom: string, modifie?: string, texte: string, sha256: string, ocr?: boolean, complet?: boolean }[]} xs
 * @param {(q: string, corps?: any) => Promise<any>} appel
 */
export async function rangerLues(xs, appel) {
  const compte = { envoyees: 0, rangees: 0, refusees: 0, textes: 0, sansDate: 0, erreurs: 0 };
  /** @type {Set<string>} */ const rangees = new Set();
  /** @type {any[][]} */ const lots = [[]];
  let taille = 0;
  for (const x of xs) {
    if (!x.modifie) { compte.sansDate++; continue; }
    const l = { id: x.id, nom: x.nom, modifie: x.modifie, sha256: x.sha256, texte: String(x.texte || '').slice(0, TEXTE_MAX), ocr: !!x.ocr, complet: x.complet !== false };
    const n = Buffer.byteLength(JSON.stringify(l));
    if ((taille + n > ENVOI_MAX || lots[lots.length - 1].length >= LOT_FICHIERS) && lots[lots.length - 1].length) { lots.push([]); taille = 0; }
    lots[lots.length - 1].push(l); taille += n;
  }
  for (const lot of lots.filter((l) => l.length)) {
    compte.envoyees += lot.length;
    const r = await appel('op=piecesrobot', { fichiers: lot }).catch(() => null);
    if (!r || typeof r.rangees !== 'number') { compte.erreurs++; continue; }
    compte.rangees += r.rangees; compte.refusees += (Number(r.refusees) || 0) + (Number(r.non_relues) || 0); compte.textes += Number(r.textes_gardes) || 0;
    if (r.ok) for (const l of lot) rangees.add(l.id);
  }
  return { compte, rangees };
}
