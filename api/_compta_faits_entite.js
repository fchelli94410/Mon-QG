// Lot C1 (21/12/2026, plan /mnt/project-files/refaire-zero/chelsy/plan-c1.md v3 relu « pro ») : pièces d'une entité (grand livre
// du cabinet, relevé annuel de DAT) rangées en faits (compta/faits/pieces-entite.js), sur demande du robot « Journal de banque »
// (POST /api/compta?op=piecesentite&entite=E&an=AAAA&sorte=gl|dat|fac|not|liasse|sci|jur|cc, compta/preuves/pieces-entite.mjs). Même échange en deux temps
// que les avis (api/_compta_faits_avis.js) : le serveur choisit les fichiers (config/journal-entites.json › pieces.<E>.<sorte>),
// renvoie les PDF non encore rangés ; le robot renvoie leur texte ; le serveur re-télécharge, refait l'empreinte, range.
// Lu une fois : un PDF déjà rangé (même empreinte, même version du lecteur) n'est ni relu ni réécrit.
// Réponses en comptes seulement (journal public du robot) : aucun montant, aucun nom de fichier.
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { creerFaits, stockageQgEtat, cleDoc } from './_faits.js';
import { faitsPiece, jeuPieces, VERSIONS } from '../compta/faits/pieces-entite.js';
import { enfants } from './_compta_journal.js';
import { telechargerItem } from './_compta_intermediaires.js';
import { rangerInventaireEntite } from './_compta_faits_inventaire.js';

const req = createRequire(import.meta.url);
/** @type {{ pieces?: Record<string, { racine: string } & Record<string, any>> }} */
const JOURNAL = req('../config/journal-entites.json');
const SHA = /^[0-9a-f]{64}$/;
export const MAX_TEXTE = 400000;
const MAX_ENVOI = 2_500_000;
// lot C2-2a4b : un PDF renvoyé en base64 grossit d'un tiers ; au-delà de 3 Mo la réponse dépasserait la limite de Vercel (4,5 Mo)
export const MAX_PDF = 3_000_000;

/** dossier et motif d'une sorte de pièce d'une entité pour l'exercice (null si absents) */
export function reglagesPiece(/** @type {string} */ entite, /** @type {number} */ an, /** @type {string} */ sorte, cfg = JOURNAL, cle = sorte) {
  // lot FCI-32ter-1 : plaquette de l'exercice précédent (sorte « liasse », réglage pieces.<E>.liasse_precedente) ; même lecteur, même jeu
  const e0 = cfg.pieces && cfg.pieces[entite];
  // lot chelsy-cc-sci-3 : relevé du compte courant chez une SCI = réglage pieces.<E>.sci.liste[i].cc ({ racine, dossier, motif, compte }) des SCI qui en ont un
  if (sorte === 'cc') {
    const liste = ((e0 && e0.sci && Array.isArray(e0.sci.liste)) ? e0.sci.liste : []).filter((/** @type {any} */ x) => x && x.cc && typeof x.cc === 'object');
    if (!liste.length) return null;
    const subc = (/** @type {string} */ s) => String(s).replaceAll('{an1}', String(an + 1)).replaceAll('{an}', String(an));
    return { dossier: null, motif: null, liste: liste.map((/** @type {any} */ x) => ({ sci: String(x.id), siren_sci: String(x.siren || ''), compte: String(x.cc.compte || ''), dossier: `${x.cc.racine}/${subc(x.cc.dossier)}`, motif: new RegExp(subc(x.cc.motif)) })) };
  }
  const e = e0, p = e && e[cle];
  if (!e || !p || !Object.hasOwn(VERSIONS, sorte)) return null;
  const sub = (/** @type {string} */ s) => String(s).replaceAll('{an1}', String(an + 1)).replaceAll('{an}', String(an));
  // lot C2-SCI-A : comptes annuels des SCI = un dossier par SCI, chemin complet depuis la racine du OneDrive (hors racine de l'entité)
  if (sorte === 'sci') return { dossier: null, motif: null, siren_entite: String(p.siren_entite), liste: (p.liste || []).map((/** @type {any} */ x) => ({ sci: String(x.id), siren_sci: String(x.siren), dossier: sub(x.chemin), motif: new RegExp(sub(x.motif)) })) };
  // lot C2-FG1a-1 : attestation de détention du capital (dossier juridique de l'entité) ; SIREN et signatures vues passés au jeu
  // lot C2-FG1a-3 : + statuts ; listage = fichiers passant au moins un motif ; motifs passés au jeu (classement par le nom actuel)
  if (sorte === 'jur') {
    // lot C2-AFF : + pv (PV d'AG approuvant N-1) et signes_pv (signatures du PV vues à l'image)
    const motifs = Object.fromEntries(['attestation', 'statuts', 'pv'].filter((k) => typeof p[k] === 'string').map((k) => [k, new RegExp(sub(p[k]))]));
    const ms = Object.values(motifs);
    return { dossier: `${e.racine}/${sub(p.dossier)}`, motif: { test: (/** @type {string} */ nom) => ms.some((m) => m.test(nom)) }, jur: { siren_entite: String(p.siren_entite), signes: Array.isArray(p.signes) ? p.signes : [], signes_pv: Array.isArray(p.signes_pv) ? p.signes_pv : [], ...(p.modele_pv !== undefined ? { modele_pv: typeof p.modele_pv === 'string' ? p.modele_pv : JSON.stringify(p.modele_pv) } : {}), motifs } };
  }
  return { dossier: `${e.racine}/${sub(p.dossier)}`, motif: new RegExp(sub(p.motif)) };
}

/**
 * @param {string} at @param {number} an @param {string} entite @param {string} sorte
 * @param {{ pieces?: { id: string, empreinte: string, texte: string, origine?: string }[] }} corps
 * @param {{ faits?: ReturnType<typeof creerFaits>, lister?: typeof enfants, telecharger?: (at: string, id: string) => Promise<Buffer>, maintenant?: Date, precedente?: boolean, depot?: any, textePDF?: (b: Buffer) => Promise<string[] | null>, reglages?: { dossier: string | null, motif: { test: (s: string) => boolean } | null, siren_entite?: string, liste?: { sci: string, siren_sci: string, dossier: string, motif: RegExp, compte?: string }[], jur?: any } | null }} [d]
 */
export async function rangerPiecesEntite(at, an, entite, sorte, corps = {}, d = {}) {
  if (!Number.isInteger(an) || an < 2000) throw new Error('année illisible');
  const E = String(entite || '').toUpperCase();
  if (!/^[A-Z][A-Z0-9]{1,19}$/.test(E)) return { ok: false, erreur: 'entité illisible' };
  if (!Object.hasOwn(VERSIONS, sorte)) return { ok: false, erreur: 'sorte de pièce inconnue' };
  if (d.precedente && sorte !== 'liasse') return { ok: false, erreur: 'plaquette précédente : sorte liasse seulement' };
  const r = d.reglages === undefined ? reglagesPiece(E, an, sorte, JOURNAL, d.precedente ? 'liasse_precedente' : sorte) : d.reglages;
  if (!r) return { ok: false, erreur: 'réglages de la pièce absents (config/journal-entites.json › pieces)' };
  const t0 = Date.now();
  const faits = d.faits || creerFaits(stockageQgEtat());
  const version = VERSIONS[/** @type {'gl' | 'dat' | 'fac' | 'not' | 'liasse' | 'sci' | 'jur' | 'cc'} */ (sorte)], mot = `${sorte}-${E.toLowerCase()}`;
  const lister = d.lister || enfants;
  /** @type {{ id: string, nom: string, modifie?: string | null, sci?: { sci: string, siren_sci: string, compte?: string } }[]} */ const trouves = r.liste
    ? (await Promise.all(r.liste.map(async (z) => (await lister(at, z.dossier)).filter((x) => z.motif.test(x.nom)).map((x) => ({ ...x, sci: { sci: z.sci, siren_sci: z.siren_sci, ...(z.compte !== undefined ? { compte: z.compte } : {}) } }))))).flat()
    : (await lister(at, /** @type {string} */ (r.dossier))).filter((x) => /** @type {RegExp} */ (r.motif).test(x.nom)).sort((a, b) => a.nom.localeCompare(b.nom));
  // lot chelsy-cc-sci-3 : relevé du compte courant chez une SCI : un seul fichier au motif par SCI (deux copies dans le dossier = rien rangé)
  if (sorte === 'cc' && r.liste && r.liste.some((z) => trouves.filter((x) => x.sci && x.sci.sci === z.sci).length > 1)) return { ok: false, erreur: 'plusieurs pièces au motif du relevé du compte courant chez une SCI : rien écrit' };
  const envoyes = Array.isArray(corps.pieces) ? corps.pieces : [];
  for (const e of envoyes) if (!e || !trouves.some((x) => x.id === e.id) || !SHA.test(String(e.empreinte)) || typeof e.texte !== 'string' || e.texte.length > MAX_TEXTE) return { ok: false, erreur: 'pièce illisible dans l\'envoi (id hors du dossier, empreinte ou texte) : rien écrit' };
  const tele = d.telecharger || telechargerItem;
  const telecharges = await Promise.all(trouves.map(async (x) => { const o = await tele(at, x.id); return { ...x, octets: o, empreinte: crypto.createHash('sha256').update(o).digest('hex') }; }));
  // lot VR-1 : deux copies exactes du grand livre = un seul document (le nombre de fichiers trouvés reste dit au robot)
  const pdfs = sorte === 'gl' ? telecharges.filter((x, i) => telecharges.findIndex((y) => y.empreinte === x.empreinte) === i) : telecharges;
  const cle = (/** @type {string} */ s) => cleDoc(s, version);
  const [existants, actif] = await Promise.all([faits.lire(pdfs.map((p) => cle(p.empreinte))), faits.jeuActif(mot, an)]);
  const aLire = pdfs.filter((x) => !existants.has(cle(x.empreinte)));
  /** @type {Map<string, { doc: [string, any], faits: [string, any][], refus: any[] }>} */ const nouveaux = new Map();
  for (const x of aLire) {
    const e = envoyes.find((y) => y.id === x.id);
    if (!e) continue;
    if (e.empreinte !== x.empreinte) return { ok: false, erreur: 'empreinte envoyée différente du PDF re-téléchargé : rien écrit' };
    nouveaux.set(x.empreinte, faitsPiece(/** @type {'gl' | 'dat' | 'fac' | 'not' | 'liasse' | 'sci' | 'jur' | 'cc'} */ (sorte), { texte: e.texte, nom: x.nom, id: x.id, empreinte: x.empreinte, modifie: x.modifie || null, origine: e.origine === 'ocr' ? 'ocr' : 'texte',
      ...(x.sci ? (sorte === 'cc' ? { cc: { id: x.sci.sci, an, compte: String(x.sci.compte || '') } } : { sci: { id: x.sci.sci, an, siren_entite: String(r.siren_entite), siren_sci: x.sci.siren_sci } }) : {}) }));
  }
  const reste = aLire.filter((x) => !nouveaux.has(x.empreinte));
  if (reste.length) {
    if (reste.some((x) => x.octets.length > MAX_PDF)) return { ok: false, erreur: 'PDF de plus de 3 Mo : non envoyé, rien écrit' };
    let taille = 0;
    const lot = reste.filter((x, i) => (taille += x.octets.length) <= MAX_ENVOI || i === 0);
    const ecrites = nouveaux.size ? (await faits.ajouter([...nouveaux.values()].flatMap((x) => [x.doc, ...x.faits]))).ecrites : 0;
    return { ok: true, deja: false, pieces: trouves.length, lus: nouveaux.size, ecrites, aLire: lot.map((x) => ({ id: x.id, empreinte: x.empreinte, pdf: x.octets.toString('base64') })), ms: Date.now() - t0 };
  }
  const lus = [];
  for (const x of pdfs) {
    const n = nouveaux.get(x.empreinte);
    if (n) { lus.push({ ...n, nom: x.nom }); continue; } // lot C2-FG1a-3 : nom ACTUEL du listage, copie par fichier
    const dv = existants.get(cle(x.empreinte));
    const l = (await faits.faitsDuDoc(sorte, cle(x.empreinte))).filter(([, y]) => y.texte_sha === dv.texte_sha);
    // les refus du grand livre ne sont pas des faits : relus du jeu actif s'il porte ce document (lot VR-1 : les siens seulement, s'il en porte plusieurs)
    const siens = actif && actif.valeur && actif.valeur.refus_par_doc ? actif.valeur.refus_par_doc[cle(x.empreinte)] : null;
    lus.push({ nom: x.nom, doc: /** @type {[string, any]} */ ([cle(x.empreinte), dv]), faits: l, refus: actif && actif.valeur && actif.valeur.docs && actif.valeur.docs.includes(cle(x.empreinte)) && sorte === 'gl' ? (siens || actif.valeur.a_prouver || []).filter((/** @type {string} */ s) => /^total du compte/.test(s)).map((/** @type {string} */ raison) => ({ raison })) : [] });
  }
  const { jeu, fin } = jeuPieces(/** @type {'gl' | 'dat' | 'fac' | 'not' | 'liasse' | 'sci' | 'jur' | 'cc'} */ (sorte), E, an, lus, d.maintenant || new Date(), r.liste ? r.liste.map((z) => z.sci) : [], r.jur || null);
  const deja = !nouveaux.size && actif && actif.cle === jeu[0];
  const paires = [...[...nouveaux.values()].flatMap((x) => [x.doc, ...x.faits]), ...(deja ? [] : actif && actif.cle === jeu[0] ? [jeu] : [jeu, fin])];
  const ecrites = paires.length ? (await faits.ajouter(paires)).ecrites : 0;
  // lot FCI-B2-1a-1 : inventaire de l'entité (si réglé) recalculé depuis les écritures en faits, à chaque passage, « déjà rangé » compris
  /** @type {any} */ let inventaire = null;
  if (sorte === 'gl') { try { inventaire = await rangerInventaireEntite(an, E, { faits, lus, gl: jeu[1], maintenant: d.maintenant }); } catch { inventaire = { ok: false, erreurs: ['inventaire : erreur du serveur'] }; } }
  // lot plaquette-n1-texte-1 : texte de la plaquette rangé APRÈS le jeu (avis M2) ; une panne ne change ni ok, ni deja, ni les écritures
  const textes = sorte === 'liasse' ? await rangerTextesPlaquette(pdfs, (x) => { const n = nouveaux.get(x.empreinte); return n ? n.doc[1] : existants.get(cle(x.empreinte)); }, d) : null;
  return { ok: true, deja: !!deja, pieces: trouves.length, lus: nouveaux.size, faits: lus.reduce((s, x) => s + x.faits.length, 0), aProuver: jeu[1].a_prouver.length, ...(sorte === 'gl' ? { comptes: Object.keys(jeu[1].totaux || {}).length, ecritures: jeu[1].ecritures ? jeu[1].ecritures.lues : 0, ecrituresAProuver: jeu[1].ecritures ? jeu[1].ecritures.a_prouver.length : 0 } : {}), ...(inventaire ? { inventaire } : {}), ...(textes || {}), ecrites, ms: Date.now() - t0 };
}

/**
 * Lot plaquette-n1-texte-1 (fiche docs/lancements/LOT-plaquette-n1-texte-1.json, avis « pro » M1-M5) : texte de chaque PDF de la plaquette
 * gardé UNE fois sous texte-piece:<empreinte> (garderTextes, même forme que lire_piece_jointe), tiré par unpdf (textePDF) des octets déjà
 * re-téléchargés : aucun téléchargement de plus (lot plaquette-n1-texte-2 : par textePDFSansScan). Texte = pages.join('\n') exactement. Jamais rangé : doc lu par OCR (unpdf non appelé), PDF de
 * plus de 3 Mo, PDF refusé par textePDFSansScan (null : page de moins de 40 lettres avec une opération hors de la liste fermée,
 * ou sans aucune lettre ; erreur de lecture), texte que le masquage des secrets changerait (M1). Texte complet déjà là : ni lu ni
 * réécrit. Ne lève jamais ; réponse en nombres seuls (journal public du robot).
 * @param {{ octets: Buffer, empreinte: string, nom: string }[]} pdfs @param {(x: { empreinte: string }) => any} docDe fiche doc:<sha>:<version> rangée
 * @param {{ depot?: any, textePDF?: (b: Buffer) => Promise<string[] | null> }} d
 */
async function rangerTextesPlaquette(pdfs, docDe, d) {
  const n = { textes: 0, textes_deja: 0, textes_non_lus: 0, textes_masques: 0, textes_non_gardes: 0 };
  // un document par empreinte (deux copies exactes = un seul texte)
  const uniques = pdfs.filter((x, i) => pdfs.findIndex((y) => y.empreinte === x.empreinte) === i);
  /** @type {typeof pdfs} */ let candidats = [];
  try {
    const { garderTextes, lireGroupe, CLE_TEXTE } = await import('./_compta_base.js');
    const { masquerTexte } = await import('./_secret.js');
    const lire = d.textePDF || (await import('./_pj.js')).textePDFSansScan; // lot plaquette-n1-texte-2 : page courte acceptée si texte et état seulement
    for (const x of uniques) {
      const doc = docDe(x);
      if (!doc || doc.origine === 'ocr' || x.octets.length > MAX_PDF) n.textes_non_lus++; else candidats.push(x);
    }
    if (!candidats.length) return n;
    const depot = d.depot || (await import('./_pieces.js')).depotSupabase();
    const deja = await lireGroupe(depot, candidats.map((x) => CLE_TEXTE + x.empreinte));
    const restants = candidats.filter((x) => { const v = deja.get(CLE_TEXTE + x.empreinte); return !(v && typeof v.texte === 'string' && v.complet === true); });
    n.textes_deja += candidats.length - restants.length;
    candidats = restants;
    while (candidats.length) {
      const x = /** @type {typeof pdfs[number]} */ (candidats.shift());
      try {
        const pages = await lire(x.octets);
        if (!Array.isArray(pages) || !pages.length) { n.textes_non_lus++; continue; }
        const texte = pages.join('\n');
        if (!texte.trim() || texte.includes('\u0000')) { n.textes_non_lus++; continue; }
        if (masquerTexte(texte).texte !== texte) { n.textes_masques++; continue; }
        const g = await garderTextes({ empreinte: x.empreinte, nom: x.nom, _texte: true, _texteEntier: texte }, depot);
        if (g.erreur) n.textes_non_gardes++; else if (g.gardes) n.textes += g.gardes; else n.textes_deja++;
      } catch { n.textes_non_gardes++; }
    }
  } catch { n.textes_non_gardes += uniques.length - n.textes - n.textes_deja - n.textes_non_lus - n.textes_masques - n.textes_non_gardes; } // panne : chaque PDF pas encore compté
  return n;
}
