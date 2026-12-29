#!/usr/bin/env node
// Robot « Journal de banque » (plan de reconstruction, étapes 1, 2A, 2B ; règles 5 bis, 9, 11). Sans IA.
//   node compta/preuves/charger.mjs --an=2025 [--charger] [--entite=FCI]   (lot FCI-30 : comptes suivis de l'entité, LMNP par défaut)
// Pour chaque compte suivi : télécharge chaque relevé de l'année depuis OneDrive (par l'appli, /api/compta), calcule son
// empreinte SHA-256, le lit (pdftotext -layout + compta/preuves/releves.js), le juge (soldes et totaux imprimés au centime,
// enchaînement, couverture du 01/01 au 31/12), puis :
//   - sans --charger : compare la base au relevé (juge rejouable : même nombre de lignes, mêmes date, montant, libellé, rang) ;
//   - avec --charger : ajoute les relevés jugés justes qui ne sont pas encore en base (le serveur refait les contrôles).
// Journal PUBLIC : aucun montant, aucun libellé, aucun numéro ; seulement « OK n/n » ou « ÉCART <compte> relevé <rang> : raison ».
// Code de sortie 1 au moindre écart, PDF injoignable ou relevé changé (jamais « sauté »).

import crypto from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { adresse } from '../../api/_adresse.js';
import { compteur, EN_TETE } from '../../api/_octets.js';
import { lireReleve, jugerReleve, jugerChaine, VERSION_LECTEUR } from './releves.js';
import { couvertureAnnee, couvreFinAnnee, soldeFinAnnee } from './comptes.js';
import { estScan, texteOcrColonnes } from './ocr-colonnes.js';
import { texteOffice } from '../faits/texte-office.js';
import { aJuger, controlerRythmes, fecManquant, jourDuPassage, releveAttendu } from './annee-en-cours.js';
import { bilanFichiers, nouveauCompte, opDirecte, prendreFichier } from './fichier-direct.js';
import { ligneDossiers } from './dossiers.js';
import { memoireJournal } from './memoire-journal.js';
import { plafond } from './plafond.js';

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v === undefined ? true : v]; }));
const AN = Number(args.an);
const ENTITE = typeof args.entite === 'string' && /^[A-Za-z]{2,20}$/.test(args.entite) ? args.entite : 'LMNP';
const ENT = ENTITE === 'LMNP' ? '' : `&entite=${ENTITE}`;
const BASE = adresse();
const lireConfig = createRequire(import.meta.url);
const transfert = compteur({ adresse: BASE });
/** lot arret-compta-2 : le robot s'arrête avant la limite gratuite */
const garde = plafond({ chemin: process.env.GARDE_COMPTA });

async function jeton(/** @type {AbortSignal | undefined} */ signal) {
  const r = await fetch(`${process.env.ACTIONS_ID_TOKEN_REQUEST_URL}&audience=mon-qg`, { headers: { Authorization: `bearer ${process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}` }, signal });
  return (await r.json()).value;
}
/** lot onedrive-direct : fichiers pris sur OneDrive pendant ce passage, bilan (nombres seulement) écrit à la fin */
/** @type {ReturnType<typeof nouveauCompte> | null} */ let fichiers = null;
/** @param {string} q @param {any} [corps] @param {boolean} [seul] true = l'appelant redemande lui-même, jamais deux relances l'une dans l'autre */
export async function appli(q, corps, seul = false) {
  // retour en arrière : VOIE_FICHIERS=appli (variable du dépôt) = contenu servi par l'appli, comme avant
  if (!corps && opDirecte(q) && process.env.VOIE_FICHIERS !== 'appli') {
    if (!fichiers) { const c = fichiers = nouveauCompte(); process.once('exit', () => console.log(bilanFichiers(c))); }
    return prendreFichier(q, { demander: (x, signal) => appliUneFois(x, undefined, signal), compte: fichiers, comparer: Number(process.env.COMPARER_FICHIERS) || 0 });
  }
  // coupure réseau (« fetch failed ») : lectures et calcul d'empreintes relancés 2 fois ; jamais une écriture (op=charger)
  const relancable = !corps || /^op=(empreintes|mailspieces|piecesrobot|scansrobot|cacherobot|fecfaits|plateformefaits|paypalfaits|gerantfaits|relevefaits|relevescabinet|documentsfaits|archive|ouverturelmnp|formefec|ouvertureentite|journalprovisoire|recalculbase|facturesbase|taxefaits|avisfaits|journallmnp)\b/.test(q); // deux lectures ; piecesrobot : rangement qui se rejoue sans dommage (lot 14) ; cacherobot : lecture ou rangement de la mémoire du robot, rejouable ; scansrobot : idem
  for (let essai = 1; ; essai++) {
    try { return await appliUneFois(q, corps); } catch (e) {
      if (seul === true || !relancable || essai >= 3) throw e;
      await new Promise((ok) => setTimeout(ok, essai * 3000));
    }
  }
}
/** garde la mémoire sur place et le dit à l'étape qui la range ; en panne = passage inchangé, phrase fixe @param {{ enregistrer: () => boolean } | null | undefined} m */
export function garderMemoire(m) {
  try { if (m?.enregistrer() && process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, 'memoire=oui\n'); } catch { console.log('mémoire sur place : pas gardée (écriture impossible)'); }
}
/** lot arret-compta-2 : un robot arrêté au plafond garde ce qu'il a lu, le passage suivant va plus loin @param {{ enregistrer: () => boolean } | null | undefined} m */
export const garderAussiALArret = (m) => garde.avantArret(() => garderMemoire(m));
/** @param {string} q @param {any} [corps] @param {AbortSignal} [signal] */
async function appliUneFois(q, corps, signal) {
  const entetes = { Authorization: `Bearer ${await jeton(signal)}`, 'Content-Type': 'application/json' };
  const envoi = corps ? JSON.stringify(corps) : undefined;
  let r, j, erreur;
  await garde.place(signal);
  transfert.depart(envoi);
  try {
    r = envoi
      ? await fetch(`${BASE}/api/compta?${q}`, { method: 'POST', headers: entetes, body: envoi })
      : await fetch(`${BASE}/api/compta?${q}`, { headers: entetes, signal });
    try { j = await r.json(); } catch { j = { ok: false, erreur: `réponse illisible (${r.status})` }; }
  } catch (e) { erreur = e; throw e; } finally { garde.rendre({ ...await transfert.fini(r?.headers?.get?.(EN_TETE)), statut: r?.status, erreur }); }
  // lot passages-secours-1 : secours mis à jour en plein passage ; sans version (page d'erreur de l'hébergeur), traité comme une erreur ordinaire
  const attendue = process.env.SECOURS_VERSION, servie = r.headers?.get?.('x-version');
  if (attendue && servie && servie !== attendue) garde.arreterPassage('l’appli de secours a changé de version pendant le passage ; à relancer quand elle a le code de main');
  if (r.status !== 200 && !j.erreur) j.erreur = `HTTP ${r.status}`;
  return j;
}
/** journal public : un message venu de l'appli ne garde aucun nombre à virgule ni suite de chiffres (montant, numéro) */
export const sansChiffre = (/** @type {any} */ m) => String(m || '').replace(/\d[\d .]*,\d\d/g, '…').replace(/\d{5,}/g, '…').slice(0, 160);
/** texte « pdftotext -layout » d'un PDF (octets) */
export function texteDuPdf(/** @type {Buffer} */ octets) {
  return execFileSync('pdftotext', ['-layout', '-', '-'], { input: octets, maxBuffer: 64 * 1024 * 1024 }).toString('utf8');
}

/**
 * Lot base 4a : valeurs imprimées des relevés lus rangées en faits (op relevefaits, api/_compta_faits_releves.js). 1er appel sans
 * texte : le serveur dit quels relevés ne sont pas encore rangés ; leur texte part ensuite par lots de 10. Erreur = 1 écart
 * (journal : comptes seulement, aucun montant). Retourne le nombre d'écarts (0 ou 1).
 * @param {number} an @param {{ compte: string, id: string, nom: string, empreinte: string, origine?: 'texte'|'ocr' }[]} envoi
 * @param {Map<string, string>} textes texte « -layout » (ou OCR en colonnes) par empreinte @param {typeof appli} [appel] @param {(m: string) => void} [log]
 * @param {string} [ent] « &entite=XXX » (lot FCI-30), vide = LMNP
 */
export async function rangerFaitsReleves(an, envoi, textes, appel = appli, log = console.log, ent = '') {
  const q = `op=relevefaits&an=${an}${ent}`;
  const meta = envoi.map(({ compte, id, nom, empreinte, origine }) => ({ compte, id, nom, empreinte, ...(origine === 'ocr' ? { origine } : {}) }));
  try {
    let r = await appel(q, { releves: meta }), lus = 0, avant = '';
    while (r.ok && Array.isArray(r.aLire) && r.aLire.length) {
      const lot = r.aLire.slice(0, 10);
      if (lot.join() === avant || lot.some((/** @type {string} */ s) => !textes.has(s))) { r = { ok: false, erreur: 'relevé demandé sans texte lu, ou toujours demandé après envoi' }; break; }
      avant = lot.join();
      r = await appel(q, { releves: meta.map((m) => (lot.includes(m.empreinte) ? { ...m, texte: textes.get(m.empreinte) } : m)) });
      lus += lot.length;
    }
    if (!r.ok) { log(`ÉCART faits des relevés : ${sansChiffre(r.erreur)}`); return 1; }
    log(`faits des relevés : ${meta.length} relevé(s), ${lus} lu(s) une fois, ${r.ecrites ?? 0} clé(s) écrite(s)${r.deja ? ' (déjà rangés)' : ''} ; jeu : ${r.aProuver ?? '?'} à prouver, ${r.docsSansFait ?? '?'} relevé(s) sans fait${r.complet ? ', complet' : ''}`);
    return 0;
  } catch (e) { log(`ÉCART faits des relevés : ${sansChiffre(/** @type {Error} */ (e).message)}`); return 1; }
}

/**
 * Lot FCI-78-br-releve-1 (avis M7) : relevés du compte de banque sans relevé lu (réglage banque_cabinet, mode « releve ») rangés en base
 * (op relevescabinet, api/_compta_banque_sans_releve.js). 1er appel sans corps : le serveur liste le dossier et dit les fichiers à lire ;
 * chacun est pris par l'op pdf (paramètre cabinet), extrait en « -layout », puis tous partent ensemble (lots de 10). Réglage absent ou autre mode :
 * rien. Erreur = 1 écart (journal en nombres seulement, aucun montant ni nom). Retourne 0 ou 1.
 * @param {number} an @param {string} entite @param {typeof appli} [appel] @param {(m: string) => void} [log] @param {(o: Buffer) => string} [texteDe]
 */
export async function rangerRelevesCabinet(an, entite, appel = appli, log = console.log, texteDe = texteDuPdf) {
  const q = `op=relevescabinet&an=${an}&entite=${encodeURIComponent(entite)}`;
  try {
    const r = await appel(q, {});
    if (r.ok && r.sansObjet) return 0;
    if (!r.ok || !Array.isArray(r.aLire) || !Array.isArray(r.fichiers)) { log(`ÉCART relevés du compte sans relevé lu : ${sansChiffre(r.erreur || 'réponse illisible')}`); return 1; }
    const compte = String(r.compte || '');
    /** @type {{ id: string, empreinte: string, texte: string }[]} */ const envoi = [];
    let nonPris = 0;
    for (const id of r.aLire) {
      const p = await appel(requetePdf(compte, id, `&cabinet=${encodeURIComponent(entite)}`));
      if (!p.ok) { nonPris++; continue; }
      const octets = Buffer.from(p.pdf, 'base64'), texte = texteDe(octets);
      envoi.push({ id, empreinte: crypto.createHash('sha256').update(octets).digest('hex'), texte });
    }
    let fin = { ok: true, lus: 0, ecrites: 0, nonLus: r.aLire.length, refuses: 0 };
    for (let i = 0; i < envoi.length; i += 10) { fin = await appel(q, { releves: envoi.slice(i, i + 10) }); if (!fin.ok) break; }
    if (!fin.ok) { log(`ÉCART relevés du compte sans relevé lu : ${sansChiffre(/** @type {any} */ (fin).erreur)}`); return 1; }
    log(`relevés du compte sans relevé lu : ${r.fichiers.length} fichier(s), ${envoi.length} envoyé(s), ${nonPris} non pris ; jeu : ${fin.lus ?? 0} lu(s), ${fin.refuses ?? 0} refusé(s), ${fin.nonLus ?? 0} non lu(s), ${fin.ecrites ?? 0} clé(s) écrite(s)`);
    return nonPris ? 1 : 0;
  } catch (e) { log(`ÉCART relevés du compte sans relevé lu : ${sansChiffre(/** @type {Error} */ (e).message)}`); return 1; }
}

/** requête du PDF d'un compte suivi (relevé, copie ou document suivi) */
const requetePdf = (/** @type {string} */ compte, /** @type {string} */ id, suite = '') => `op=pdf&compte=${encodeURIComponent(compte)}&id=${encodeURIComponent(id)}${suite}`;

/**
 * Lot FCI-31b-1 : documents suivis de l'entité rangés en faits (op documentsfaits, api/_compta_faits_documents.js). Lot FCI-31b-2 :
 * une boucle sur les ENTRÉES rendues par op=documents (relevés de factures, relevé annuel DAT, épargne, historique CSV des titres) ;
 * le classement est rangé une seule fois, à la dernière entrée (&classer=non avant). Le serveur liste les fichiers ; seuls ceux qu'il
 * demande (jamais rangés) sont lus et envoyés ensemble : PDF = pdftotext -layout, scan = OCR en colonnes (origine « ocr »), CSV =
 * texte UTF-8. Erreur = 1 écart (journal en nombres seulement, aucun montant). Retourne 0 ou 1.
 * @param {number} an @param {string} entite @param {typeof appli} [appel] @param {(m: string) => void} [log]
 * @param {(octets: Buffer) => string} [texteDe] @param {(octets: Buffer) => string} [ocr]
 */
/** lot FCI-31c-2a : texte d'un ancien document Word (.doc) par catdoc (paquet du robot, gratuit) */
export const texteDuDoc = (/** @type {Buffer} */ octets) => execFileSync('catdoc', ['-w', '-d', 'utf-8'], { input: octets, maxBuffer: 16 * 1024 * 1024 }).toString('utf8');

/**
 * Lot FCI-31c-2a : texte d'un document selon son extension, ou { nonLu } (raison en liste fermée, api/_compta_faits_documents.js
 * NON_LUS) : PDF = pdftotext puis OCR si scan ; CSV = texte ; docx/xlsx/xlsm = XML du zip (compta/faits/texte-office.js) ; doc =
 * catdoc ; autre extension = « format non lu » ; outil absent (ENOENT) = « outil absent » ; échec de lecture = « fichier illisible ».
 * Jamais un texte vide envoyé comme lu.
 * @param {Buffer} octets @param {string} nom @param {{ pdf?: (o: Buffer) => string, ocr?: (o: Buffer) => string, doc?: (o: Buffer) => string }} [outils]
 * @returns {{ texte: string, origine?: 'ocr' } | { nonLu: string }}
 */
export function texteDocument(octets, nom, outils = {}) {
  const ext = ((/\.([a-z0-9]{1,5})$/i.exec(String(nom)) || ['', ''])[1]).toLowerCase();
  try {
    // relecture 1 (MOYEN 2) : texte vide = jamais compté lu
    const plein = (/** @type {string} */ t) => (t.trim() ? { texte: t } : { nonLu: 'fichier illisible' });
    if (ext === 'csv') return plein(octets.toString('utf8'));
    if (ext === 'pdf') { const t = (outils.pdf || texteDuPdf)(octets); return estScan(t) ? { texte: (outils.ocr || texteOcrColonnes)(octets), origine: 'ocr' } : { texte: t }; }
    if (ext === 'docx' || ext === 'xlsx' || ext === 'xlsm') return plein(texteOffice(octets, ext));
    if (ext === 'doc') return plein((outils.doc || texteDuDoc)(octets));
    return { nonLu: 'format non lu' };
  } catch (e) {
    return { nonLu: /** @type {any} */ (e).code === 'ENOENT' ? 'outil absent' : 'fichier illisible' };
  }
}

/**
 * Lot FCI-B2-0 (22/12/2026) : grand livre du cabinet de l'entité en faits (lecteur gl du lot C1, compta/preuves/pieces-entite.mjs ›
 * rangerPieces, réutilisé tel quel) quand l'entité a un réglage pieces.<E>.gl mais pas d'étape « pièces et journal » (fec.<E> absent :
 * sinon cette étape le range déjà, jamais deux fois). Exactement un grand livre trouvé, sinon écart (robot rouge). Journal sans montant.
 * Lot annee-en-cours-1 : exercice pas encore à juger (juger = false) = FEC N-1 seulement (jamais reçu = « manquant », sans écart) ;
 * grand livre et inventaire pas demandés, donc jamais comparés à du vide.
 * @param {number} an @param {string} entite @param {typeof appli} [appel] @param {(m: string) => void} [log] @param {boolean} [juger] @returns {Promise<number>} écarts
 */
export async function rangerGrandLivre(an, entite, appel = appli, log = console.log, juger = true) {
  const J = createRequire(import.meta.url)('../../config/journal-entites.json');
  // lot FCI-B2-2-1 : fec.<E>.journal === false = FEC N-1 rangé ici (ouverture de l'inventaire), sans l'étape « pièces et journal »
  const fecSeul = !!(J.fec && J.fec[entite] && J.fec[entite].journal === false);
  // lot FCI-B3-78a-1b : une entité avec un réglage d'inventaire (classement-entites) garde ici le grand livre et le contrôle de
  // l'inventaire, même avec l'étape « pièces et journal » (rangement idempotent : « déjà rangé, rien relu » au 2e passage)
  const C0 = createRequire(import.meta.url)('../../config/classement-entites.json');
  const inventaire = !!(C0.entites && C0.entites[entite] && C0.entites[entite].inventaire);
  if (!(J.pieces && J.pieces[entite] && J.pieces[entite].gl) || (J.fec && J.fec[entite] && !fecSeul && !inventaire)) return 0;
  if (fecSeul || (J.fec && J.fec[entite] && inventaire)) { // FEC N-1 rangé avant l'inventaire (ouverture), appel idempotent
    const f = await appel(`op=fecfaits&an=${an - 1}&entite=${entite}`, {});
    if (!juger && fecManquant(f)) log(`FEC ${entite} ${an - 1} : manquant (jamais rangé)`);
    else if (!f || !f.ok) { log(`ÉCART FEC ${entite} ${an - 1} : non rangé`); return 1; }
    else log(`FEC ${entite} ${an - 1} : ${f.lignes} lignes${f.deja ? ' (déjà rangé, rien relu)' : ''}`);
  }
  if (!juger) { log(`grand livre et inventaire ${entite} ${an} : pas encore calculés, exercice pas encore à juger`); return 0; }
  const { rangerPieces } = await import('./pieces-entite.mjs');
  // lot FCI-32ter-1 : plaquette N-1 rangée avant l'inventaire (à-nouveaux comparés au bilan 2033-A N-1) ; panne = rouge, pièce absente = « à prouver »
  // relecture code (MOYEN 2) : panne de la plaquette N-1 = rouge à la fin, le grand livre et l'inventaire sont rangés quand même
  const plaquetteN1 = J.pieces[entite].liasse_precedente ? await rangerPieces(an - 1, entite, 'liasse', (q, corps) => appel(`${q}&precedente=1`, corps), log).catch((e) => { log(`plaquette ${entite} ${an - 1} : ${sansChiffre(e && e.message)}`); return 1; }) : 0;
  if (plaquetteN1) log(`ÉCART plaquette ${entite} ${an - 1} : non rangée`);
  /** @type {any} */ let dernier = null;
  const c = await rangerPieces(an, entite, 'gl', async (q, corps) => (dernier = await appel(q, corps)), log);
  if (c || !dernier || !dernier.ok) { log(`ÉCART grand livre ${entite} ${an} : non rangé`); return 1; }
  if (dernier.pieces !== 1) { log(`ÉCART grand livre ${entite} ${an} : ${dernier.pieces} fichier(s) trouvé(s), un seul attendu`); return 1; }
  // relecture code 1 (GRAVE) : un texte sans compte ni écriture lus (scan mal lu, format changé) ne laisse jamais le robot vert
  if (!dernier.comptes || !dernier.ecritures) { log(`ÉCART grand livre ${entite} ${an} : ${dernier.comptes || 0} compte(s), ${dernier.ecritures || 0} écriture(s) lus`); return 1; }
  log(`grand livre ${entite} ${an} : ${dernier.comptes} comptes, ${dernier.ecritures} écritures lues, ${dernier.ecrituresAProuver || 0} à prouver`);
  return bilanInventaire(an, entite, dernier.inventaire, log) || plaquetteN1 ? 1 : 0;
}

/** compte rendu de l'inventaire (nombres seulement) ; aussi pour un passage depuis la base (lot societes-base)
 * @param {number} an @param {string} entite @param {any} inv réponse de rangerInventaireEntite @param {(m: string) => void} log @returns {number} écarts */
export function bilanInventaire(an, entite, inv, log) {
  // lot FCI-B2-1a-1 : inventaire (action 32 bis) attendu si l'entité a son réglage ; absent, en erreur ou avec une pièce sans statut = rouge
  const C = createRequire(import.meta.url)('../../config/classement-entites.json');
  if (!(C.entites && C.entites[entite] && C.entites[entite].inventaire)) return 0;
  if (!inv || !inv.ok || !inv.compteurs || inv.compteurs.sansStatut) { log(`ÉCART inventaire ${entite} ${an} : ${inv ? (inv.erreurs || []).join(' ; ') || 'pièce sans statut' : 'non calculé'}`); return 1; }
  const k = inv.compteurs;
  log(`inventaire ${entite} ${an} : ${k.pieces} pièces du cabinet (${Object.entries(k).filter(([n]) => n.startsWith('journal_')).map(([n, v]) => `${n.slice(8)} ${v}`).join(', ')}), ${k.prouvees} prouvées, ${k.aProuver} à prouver (dont ${k.horsRubrique} hors rubrique, ${k.ouverture} d'ouverture${k.ouvertureConformes !== undefined ? ` dont ${k.ouvertureConformes} conformes au FEC ${an - 1}` : ''}), 0 sans statut`);
  // lot FCI-B2-2-2 : à-nouveaux attendus si le réglage d'inventaire les demande ; compteurs absents = rouge
  if (C.entites[entite].inventaire.aNouveaux) {
    if (k.aNouveaux === undefined) { log(`ÉCART à-nouveaux ${entite} ${an} : non comparés`); return 1; }
    log(`à-nouveaux ${entite} ${an} : ${k.aNouveaux} comptes, ${k.aNouveauxConformes} conformes au FEC ${an - 1}, ${k.aNouveaux - k.aNouveauxConformes} avec écart ou raison ; tous à prouver`);
    if (k.liasseN1 !== undefined) log(k.liasseN1 ? `liasse ${an - 1} (2033-A) : ${k.liasseEgales} case(s) égale(s) à l'euro, ${k.liasseZero} à zéro des deux côtés, ${k.liasseEcarts} écart(s), ${k.liasseNonLues} non lue(s), ${k.liasseNonComparees} non comparée(s)` : `liasse ${an - 1} (2033-A) : non lue (${sansChiffre(String(inv.liasseN1 && inv.liasseN1.raison))})`);
  }
  // lot FCI-B2-3-2 : statut de chaque solde de l'exigence 32 quater si le réglage le demande ; compteurs absents ou solde sans statut = rouge
  if (C.entites[entite].inventaire.soldes) {
    if (!k.soldes || k.soldesSansStatut) { log(`ÉCART soldes ${entite} ${an} : ${!k.soldes ? 'aucun compte calculé' : `${k.soldesSansStatut} sans statut`}`); return 1; }
    log(`soldes ${entite} ${an} : ${k.soldes} comptes (comptes courants, participations, titres), ${k.soldesProuves || 0} prouvés, ${k.soldesNonRetenus} sans solde retenu, 0 sans statut`);
  }
  return 0;
}

/** phrases du journal public, communes au passage complet et au passage depuis la base (lot societes-base) @param {any} c */
export const phraseClassement = (c) => (c.ok && c.provisoire ? `${sansChiffre(String(c.statut))} ; ${c.reliees} reliée(s) dont ${c.relieesParTotal ?? 0} par total annuel, ${c.aProuver} à prouver dont ${c.notesReliees ?? 0} note(s) de frais reliée(s) à leur document, ${c.ventesReliees ?? 0} encaissement(s) relié(s) à une facture émise, documents sans ligne : pas jugés avant la fin de l'exercice` // lot 2026-prov-2
  : c.ok ? `${c.reliees} reliée(s) dont ${c.relieesParTotal ?? 0} par total annuel, ${c.aProuver} à prouver dont ${c.notesReliees ?? 0} note(s) de frais reliée(s) à leur document, ${c.ventesReliees ?? 0} encaissement(s) relié(s) à une facture émise, ${c.sansLigne ?? c.facturesSansLigne} document(s) sans ligne` : sansChiffre(c.erreur));
/** @param {any} t */
export const phraseTva = (t) => (t.sansObjet ? `TVA : ${sansChiffre(t.sansObjet)}` : t.ok ? `TVA par trimestre : ${Object.entries(t.parTrimestre || {}).map(([m, n]) => `${m} ${Object.entries(/** @type {any} */ (n)).map(([s, k]) => `${k} ${s}`).join(', ')}`).join(' ; ')}${t.debitsNonAttribues ? ` ; ${t.debitsNonAttribues} débit(s) de TVA non attribué(s) à un trimestre` : ''}` : `TVA non calculée : ${sansChiffre(t.erreur || '')}`);

/** lot FCI-robot-vert : raisons de non-lecture qui sont une panne du robot (passage rouge) ; « format non lu » = pièce à prouver */
const PANNES = ['outil absent', 'fichier illisible'];
/** @typedef {Awaited<ReturnType<typeof memoireJournal>>} Memoire */
export async function rangerFaitsDocuments(an, entite, appel = appli, log = console.log, texteDe = texteDuPdf, ocr = texteOcrColonnes, doc = texteDuDoc, attente = false, /** @type {Memoire} */ memoire = null) {
  try {
    const l = await appel(`op=documents&an=${an}&entite=${entite}`);
    if (!l.ok) { log(l.erreur === 'entité sans documents suivis' ? 'documents : aucun suivi pour cette entité' : `ÉCART documents : ${sansChiffre(l.erreur)}`); return l.erreur === 'entité sans documents suivis' ? 0 : 1; }
    let ecarts = 0;
    const entrees = /** @type {{ id: string, compte: string, fichiers: import('./memoire-journal.js').Suivi[] }[]} */ (l.entrees || []);
    for (const [n, e] of entrees.entries()) {
      const derniere = n === entrees.length - 1;
      const q = `op=documentsfaits&an=${an}&entite=${entite}&entree=${encodeURIComponent(e.id)}${derniere ? '' : '&classer=non'}`;
      /** @type {{ id: string, empreinte: string, texte?: string, origine?: string }[]} */ const meta = [];
      /** @type {Map<string, { octets: Buffer, nom: string }>} */ const octetsDe = new Map();
      let erreurs = 0, pannes = 0;
      /** prend le fichier sur OneDrive ; null = injoignable ou changé @param {import('./memoire-journal.js').Suivi} f */
      const prendre = async (f) => {
        const p = await appel(requetePdf(e.compte, f.id, `&document=${entite}&entree=${encodeURIComponent(e.id)}&an=${an}`));
        if (!p.ok) return null;
        const octets = Buffer.from(p.pdf, 'base64');
        const empreinte = crypto.createHash('sha256').update(octets).digest('hex');
        if (empreinte !== p.empreinte) return null;
        memoire?.noter(f, p.fichier, octets, { empreinte });
        octetsDe.set(empreinte, { octets, nom: f.nom });
        return empreinte;
      };
      for (const f of e.fichiers) {
        const empreinte = memoire?.prendre(f, false)?.empreinte || await prendre(f);
        if (empreinte) meta.push({ id: f.id, empreinte }); else erreurs++;
      }
      if (erreurs) log(`ÉCART documents ${e.id} : ${erreurs} fichier(s) injoignable(s) ou changé(s) pendant le téléchargement (comptés manquants)`);
      let r = await appel(q, { documents: meta });
      // texte extrait seulement pour les documents que le serveur demande (jamais rangés) : un document n'est lu qu'une fois
      if (r.ok && Array.isArray(r.aLire) && r.aLire.length) {
        const demandes = new Set(r.aLire);
        // lot memoire-journal-1 : texte demandé d'un document dont seule l'empreinte était gardée = pris maintenant ; autre contenu = compté manquant
        for (const m of meta.filter((x) => demandes.has(x.empreinte) && !octetsDe.has(x.empreinte))) {
          if (await prendre(/** @type {any} */ (e.fichiers.find((f) => f.id === m.id))) === m.empreinte) continue;
          meta.splice(meta.indexOf(m), 1); erreurs++;
          log(`ÉCART documents ${e.id} : 1 fichier injoignable ou changé pendant le téléchargement (compté manquant)`);
        }
        r = await appel(q, { documents: meta.map((m) => {
          if (!demandes.has(m.empreinte)) return m;
          const { octets, nom } = /** @type {{ octets: Buffer, nom: string }} */ (octetsDe.get(m.empreinte));
          const t = texteDocument(octets, nom, { pdf: texteDe, ocr, doc });
          if ('nonLu' in t && PANNES.includes(t.nonLu)) pannes++; // lot FCI-robot-vert (relecture 1) : panne du robot, pas une pièce à prouver
          return { ...m, ...t };
        }) });
      }
      if (!r.ok || (Array.isArray(r.aLire) && r.aLire.length)) { log(`ÉCART documents ${e.id} : ${sansChiffre(r.erreur || 'documents toujours demandés après envoi')}`); ecarts = 1; continue; }
      const c = r.classement || {};
      log(`documents ${e.id} : ${r.documents} lu(s) en base, ${r.lus} lu(s) une fois, ${r.aProuver} à prouver, ${r.trous} trou(s), ${r.manquants} manquant(s)${r.nonLus ? `, ${r.nonLus} non lu(s)` : ''}${r.horsMotif ? `, ${r.horsMotif} hors motif${r.autres ? ` dont ${r.autres} autre(s) pièce(s) signalée(s)` : ''}` : ''}${r.introuvables ? `, ${r.introuvables} dossier(s) introuvable(s)` : ''}${r.nomsAVoir ? `, ${r.nomsAVoir} nom(s) à voir dans un dossier partagé` : ''}${r.complet ? ', complet' : ''}${Number.isInteger(r.interets) ? ` ; intérêts : ${r.interets} lu(s), ${r.interetsAProuver} à prouver` : ''}${r.raisons && Object.keys(r.raisons).length ? ` ; raisons : ${Object.entries(r.raisons).map(([m, n]) => `${sansChiffre(m)} ×${n}`).join(' | ')}` : ''}${derniere ? ` ; classement : ${phraseClassement(c)}` : ''}`);
      // lot FCI-robot-vert : « à prouver » et trous listés ci-dessus = passage vert ; rouge seulement pour une vraie erreur (fichier
      // injoignable ou changé, fichier listé non rangé, classement non calculé)
      if (pannes) log(`ÉCART documents ${e.id} : ${pannes} fichier(s) non lu(s) par panne du robot (outil absent ou fichier illisible)`);
      if (!r.complet && !erreurs && !pannes && !(r.manquants > 0)) log(`documents ${e.id} : incomplet : à prouver listé (pas une erreur du robot)`);
      // lot annee-en-cours-1 : classement auquel il ne manque que la fin d'une année dont aucun relevé n'est en retard = pas un écart
      const pasFini = attente && !c.ok && c.code === 'fin-annee';
      if (derniere && pasFini) log(`classement ${entite} ${an} : pas encore calculé, année pas encore finie`);
      else if (derniere && !c.ok) log(`ÉCART classement : ${sansChiffre(c.erreur || 'non calculé')}`);
      // lot FCI-32-1 : cases de TVA par trimestre (statuts comptés, aucun montant au journal public)
      if (derniere && c.ok && c.tva && !c.tva.ok) ecarts = 1; // TVA non calculée = vraie erreur (robot rouge)
      if (derniere && c.ok && c.tva) log(phraseTva(c.tva));
      if (erreurs || pannes || r.manquants > 0 || (derniere && !c.ok && !pasFini)) ecarts = 1;
    }
    return ecarts;
  } catch (e) { log(`ÉCART documents : ${sansChiffre(/** @type {Error} */ (e).message)}`); return 1; }
}

/**
 * Compare une lecture fraîche aux lignes de la base (juge rejouable, règle 11). Raisons SANS montant.
 * @param {any} lecture @param {{ releve: any, lignes: any[] }} base
 */
export function comparerBase(lecture, base) {
  if (!base.releve) return ['absent de la base'];
  const r = [];
  const b = base.releve;
  if (b.operations !== lecture.ops.length || base.lignes.length !== lecture.ops.length) r.push('nombre de lignes différent');
  for (const [k, v] of [['ancien', lecture.ancien], ['nouveau', lecture.nouveau], ['total_debit', lecture.totD], ['total_credit', lecture.totC], ['au', lecture.au], ['du', lecture.du || null], ['compte', lecture.compte]]) if (String(b[k]) !== String(v)) r.push(`${k} différent`);
  if (lecture.fichier && b.fichier !== lecture.fichier) r.push('fichier différent');
  lecture.ops.forEach((/** @type {any} */ o, /** @type {number} */ i) => {
    const l = base.lignes[i];
    if (!l || l.rang !== o.rang || l.page !== o.page || l.date_op !== o.date || Number(l.montant) !== o.montant || l.libelle !== o.libelle || l.compte !== lecture.compte) r.push(`ligne ${i + 1} différente`);
    if (l && l.version_lecteur !== VERSION_LECTEUR) r.push(`ligne ${i + 1} : version du lecteur`);
  });
  return r;
}

/** doublons (règle 9) : même compte, date, montant et libellé lus dans deux relevés différents */
export function doublonsEntreReleves(/** @type {{ empreinte: string, ops: any[] }[]} */ lectures) {
  const vu = new Map(); let n = 0;
  for (const l of lectures) for (const o of l.ops) {
    const k = `${o.date}|${o.montant}|${o.libelle}`;
    const autre = vu.get(k);
    if (autre && autre !== l.empreinte) n++; else if (!autre) vu.set(k, l.empreinte);
  }
  return n;
}

/**
 * Lot Chelsy-35 (règle fixe) : une copie (autre nom, autre PDF, scan lu par OCR) est un DOUBLON d'un relevé lu quand sa lecture
 * passe le juge et dit la même chose : même période (début, fin), mêmes soldes et totaux imprimés, mêmes opérations (date et
 * montant, libellé ignoré : un scan l'imprime autrement). Sinon : null (copie à prouver, jamais ajoutée en silence).
 * @param {Record<string, any>} x lecture de la copie @param {Record<string, any>[]} lectures relevés lus et jugés justes
 * @returns {Record<string, any>|null} le relevé dont la copie est le doublon
 */
export function copieDe(x, lectures) {
  if (!x || x.erreur || !jugerReleve(/** @type {any} */ (x)).ok) return null;
  const ops = (/** @type {any} */ l) => (l.ops || []).map((/** @type {any} */ o) => `${o.date}|${o.montant}`).sort().join(';');
  return lectures.find((l) => l && !l.erreur && ['du', 'au', 'ancien', 'nouveau', 'totD', 'totC'].every((k) => l[k] === x[k] && l[k] !== undefined) && ops(l) === ops(x)) || null;
}

// lot releves-2026-1 : N26 donne un relevé par mois entier ; deux relevés de même début, ou une fin lue différente de la date du nom,
// = un relevé provisoire peut-être non reconnu : jamais chargé (la base est en ajout seul)
/** @param {Record<string, any>} l @param {Record<string, any>[]} lectures relevés du même compte */
export const memeDebut = (l, lectures) => l.banque === 'N26' && lectures.some((x) => x && !x.erreur && !x.preliminaire && x.empreinte !== l.empreinte && x.du === l.du);
/** @param {Record<string, any>} l lecture avec le nom de son fichier */
export const finDuNom = (l) => l.banque !== 'N26' || String(l.nom).slice(0, 10) === l.au;
/** année suivante : faut-il lire le relevé d'après ? (préliminaire = sauté) @param {Record<string, any>} x @param {number} an */
export const aLireEnsuite = (x, an) => !!x.preliminaire || !(x.erreur || !x.au || couvreFinAnnee(x.au, an));

/**
 * Lot annee-en-cours-1 : fin d'année d'un compte. Exercice à juger, ou fin d'année couverte : règle 7 telle quelle (31/12). Sinon, seule
 * l'absence de relevé contenant le 31/12 peut être excusée (releveAttendu) ; tout autre écart de solde reste un écart.
 * @param {{ id: string, debut?: string, fin?: string }} c @param {any[]} tries relevés lus, triés par fin @param {number} an
 * @param {{ juger: boolean, jour: string, rythmes: any, finEnBase: () => Promise<string | null | undefined> }} x
 * @returns {Promise<{ couverte: string[], solde: string[], dit: string | null, prouve: boolean, attente: boolean, retard: boolean }>} écarts, dans l'ordre du journal
 */
export async function finDAnnee(c, tries, an, x) {
  const dernier = tries.length ? String(tries[tries.length - 1].au) : null;
  const couvert = !!dernier && couvreFinAnnee(dernier, an);
  // règle 7 : solde au 31/12 prouvé par deux calculs (jamais imprimé ici : dépôt public)
  const partiel = (c.debut && c.debut > `${an}-01-01`) || (c.fin && c.fin < `${an}-12-31`);
  const s31 = partiel ? { ok: false, ecart: "compte ouvert ou fermé en cours d'année : solde au 31/12 pas encore codé (à prouver)" } : soldeFinAnnee(tries, an);
  const r = { couverte: couvert ? [] : ["fin d'année non couverte"], solde: s31.ok ? [] : [String(s31.ecart)], dit: /** @type {string | null} */ (null), prouve: s31.ok, attente: false, retard: false };
  if (couvert || x.juger || partiel || !dernier) return { ...r, retard: !couvert };
  const a = releveAttendu({ compte: c.id, an, jour: x.jour, dernier, base: await x.finEnBase() }, x.rythmes);
  if (!a.attente) return { ...r, couverte: [a.message], solde: [], retard: true };
  return { ...r, couverte: [], solde: s31.ecart === 'aucun relevé ne contient le 31/12' ? [] : r.solde, dit: a.message, attente: true };
}

/** PDF d'un relevé suivi (ou, lot Chelsy-35, d'une copie : « copie=1 », jamais chargée) par l'appli */
const pdfDe = (/** @type {string} */ compte, /** @type {string} */ id, copie = false) => appli(requetePdf(compte, id, copie ? '&copie=1' : ''));

/** état de la base du journal ; fins : dernière fin de relevé de chaque compte */
const etatBase = (fins = false) => appli(`op=etat${fins ? '&fins=1' : ''}`);

async function main() {
  if (!AN) throw new Error('--an=AAAA manquant');
  // lot annee-en-cours-1 : exercice pas encore à juger = relevés jugés jusqu'au dernier attendu à ce jour
  const jour = jourDuPassage(args.date === true ? '' : args.date), rythmes = lireConfig('../../config/rythmes-releves.json');
  const juger = aJuger(AN, jour, lireConfig('../../config/annees-jugees.json'));
  /** @type {Record<string, string> | null} */ let fins = null; let retards = 0, attentes = 0;
  const finEnBase = async (/** @type {string} */ id) => {
    if (!fins) { const e = await etatBase(true); if (!e.fins) return undefined; fins = e.fins; }
    return /** @type {Record<string, string>} */ (fins)[id] || null;
  };
  // lot memoire-journal-1 : fichiers déjà lus et inchangés, ni repris ni relus ; « comparer » = passage complet de contrôle, sans mémoire
  const memoire = await memoireJournal({ appel: appli, chemin: Number(process.env.COMPARER_FICHIERS) > 0 ? '' : process.env.MEMOIRE_JOURNAL });
  garderAussiALArret(memoire);
  const liste = await appli(`op=releves&an=${AN}${ENT}`);
  if (!liste.ok) { console.log(`::error::liste des relevés : ${sansChiffre(liste.erreur)}`); process.exit(1); }
  console.log(ligneDossiers(liste.comptes));
  const defauts = juger ? [] : controlerRythmes(rythmes, lireConfig('../../config/comptes-suivis.json').comptes.map((/** @type {any} */ c) => c.id));
  if (defauts.length) { console.log(`::error::config/rythmes-releves.json : ${defauts.join(' ; ')}`); process.exit(1); }
  let ecarts = 0, total = 0, charges = 0, ops = 0, scans = 0;
  // lot base 4a : textes lus (jamais envoyés avec op=charger) et relevés à ranger en faits
  /** @type {Map<string, string>} */ const textes = new Map();
  /** @type {{ compte: string, id: string, nom: string, empreinte: string }[]} */ const envoi = [];
  /** @type {any[]} */ const justes = []; // lot Chelsy-35 : relevés lus et jugés justes, toutes les copies leur sont comparées
  for (const c of liste.comptes) {
    /** @type {Map<string, any>} */ const lus = new Map();
    const lire = async (/** @type {import('./memoire-journal.js').Suivi} */ f) => {
      if (lus.has(f.nom)) return lus.get(f.nom);
      const juge = (/** @type {string} */ empreinte, /** @type {string} */ texte, /** @type {'texte'|'ocr'} */ origine, /** @type {string | undefined} */ fichier) => {
        textes.set(empreinte, texte);
        const x = { ...lireReleve(texte, c.banque), empreinte, origine, version_lecteur: VERSION_LECTEUR, id: f.id, nom: f.nom, compte: c.id, fichier };
        lus.set(f.nom, x); return x;
      };
      const g = memoire?.prendre(f, true);
      if (g) { if (g.origine === 'ocr') scans++; return juge(g.empreinte, String(g.texte), g.origine || 'texte', f.fichier); }
      const p = await pdfDe(c.id, f.id);
      if (!p.ok) { lus.set(f.nom, { erreur: `PDF injoignable (${sansChiffre(p.erreur)})` }); return lus.get(f.nom); }
      const octets = Buffer.from(p.pdf, 'base64');
      const empreinte = crypto.createHash('sha256').update(octets).digest('hex');
      if (empreinte !== p.empreinte) { lus.set(f.nom, { erreur: 'PDF changé pendant le téléchargement' }); return lus.get(f.nom); }
      // lot FCI-30 : PDF sans texte (scan) = OCR en colonnes (compta/preuves/ocr-colonnes.js), jugé comme les autres
      let texte = texteDuPdf(octets), origine = /** @type {'texte'|'ocr'} */ ('texte');
      if (estScan(texte)) {
        try { texte = texteOcrColonnes(octets); origine = 'ocr'; scans++; } catch (e) { lus.set(f.nom, { erreur: `scan illisible par l'OCR (${sansChiffre(/** @type {Error} */ (e).message)})` }); return lus.get(f.nom); }
      }
      memoire?.noter(f, p.fichier, octets, { empreinte, texte, origine });
      return juge(empreinte, texte, origine, p.fichier);
    };
    for (const f of c.annee) await lire(f);
    const suite = [];
    // toujours au moins le 1er relevé de l'année suivante (opérations datées de l'année imprimées après), puis jusqu'à la fin d'année
    for (const f of c.suivante) { const x = await lire(f); suite.push(f); if (!aLireEnsuite(x, AN)) break; }
    const noms = couvertureAnnee(c.annee.map((/** @type {any} */ f) => f.nom), suite.map((f) => f.nom), AN, (n) => (lus.get(n) || {}).au || null, (n) => !!(lus.get(n) || {}).preliminaire);
    const lectures = noms.map((n) => lus.get(n));
    for (const n of noms) { const l = lus.get(n); if (l && !l.erreur && !l.preliminaire && !envoi.some((x) => x.empreinte === l.empreinte)) envoi.push({ compte: c.id, id: l.id, nom: n, empreinte: l.empreinte, origine: l.origine }); }
    const tries = [...lectures].filter((l) => !l.erreur && !l.preliminaire).sort((a, b) => String(a.au).localeCompare(String(b.au)));
    const rangDe = (/** @type {any} */ l) => tries.indexOf(l) + 1;
    let okCompte = 0;
    for (const l of lectures) {
      total++;
      if (l.erreur) { ecarts++; console.log(`ÉCART ${c.id} : ${l.erreur}`); continue; }
      if (l.preliminaire) { ecarts++; console.log(`ÉCART ${c.id} : ${jugerReleve(l).ecarts.join(' ; ')}`); continue; }
      const j = jugerReleve(l);
      if (memeDebut(l, lectures)) { j.ok = false; j.ecarts.push('deux relevés de même début (l\'un est peut-être provisoire)'); }
      if (!finDuNom(l)) { j.ok = false; j.ecarts.push('fin de période différente de la date du nom du fichier'); }
      if (!j.ok) { ecarts++; console.log(`ÉCART ${c.id} relevé ${rangDe(l)} : ${j.ecarts.join(' ; ')}`); continue; }
      justes.push(l);
      ops += l.ops.length;
      if (args.charger) {
        const r = await appli('op=charger', { compte: c.id, id: l.id, lecture: { ...l, id: undefined, nom: undefined, origine: undefined, numero: undefined } });
        if (!r.ok) { ecarts++; console.log(`ÉCART ${c.id} relevé ${rangDe(l)} : chargement refusé (${sansChiffre((r.refus || [r.erreur]).join(' ; '))})`); continue; }
        if (!r.deja) charges++;
      }
      const b = await appli(`op=journal&empreinte=${l.empreinte}`);
      const diff = b.ok ? comparerBase(l, b) : [`base illisible (${sansChiffre(b.erreur)})`];
      if (diff.length) { ecarts++; console.log(`ÉCART ${c.id} relevé ${rangDe(l)} : base ≠ relevé (${diff.slice(0, 3).join(' ; ')}${diff.length > 3 ? ` ; +${diff.length - 3}` : ''})`); continue; }
      okCompte++;
    }
    const ch = jugerChaine(tries);
    if (ch.ruptures.length) { ecarts++; console.log(`ÉCART ${c.id} : soldes non enchaînés (relevés ${ch.ruptures.join(', ')})`); }
    if (ch.trous.length) { ecarts++; console.log(`ÉCART ${c.id} : période non continue, relevé manquant avant les relevés ${ch.trous.join(', ')}`); }
    if (tries.length && (!tries[0].du || tries[0].du > `${AN}-01-01`)) { ecarts++; console.log(`ÉCART ${c.id} : début d'année non couvert`); }
    const fa = await finDAnnee(c, tries, AN, { juger, jour, rythmes, finEnBase: () => finEnBase(c.id) });
    for (const m of fa.couverte) { ecarts++; console.log(`ÉCART ${c.id} : ${m}`); }
    if (fa.retard) retards++;
    if (fa.attente) attentes++;
    // règle 9 : pas encore de règle « une seule ligne » codée (aucun cas sur 2025) : un cas = écart à trancher, jamais silencieux
    const dbl = doublonsEntreReleves(tries);
    if (dbl) { ecarts++; console.log(`ÉCART ${c.id} : ${dbl} opération(s) lue(s) dans deux relevés (règle 9 à appliquer)`); }
    for (const m of fa.solde) { ecarts++; console.log(`ÉCART ${c.id} : ${m}`); }
    console.log(`${c.id} : OK ${okCompte}/${lectures.length} relevés${fa.prouve ? ', solde au 31/12 prouvé' : ''}${fa.dit ? ` ; ${fa.dit}` : ''}`);
  }
  // lot Chelsy-35 : copies de l'année (config copies) : chacune doublon d'un relevé lu (même empreinte, ou copieDe), sinon écart
  for (const c of liste.comptes) {
    let exactes = 0, lectures = 0;
    for (const f of c.copies || []) {
      const connue = memoire?.prendre(f, false);
      if (connue && justes.some((l) => l.empreinte === connue.empreinte)) { exactes++; continue; }
      if (connue && connue.texte) { // déjà lue : même comparaison aux relevés de ce passage
        if (connue.origine === 'ocr') scans++;
        if (copieDe(lireReleve(connue.texte, c.banque), justes)) { lectures++; continue; }
        ecarts++; console.log(`ÉCART ${c.id} : copie ${sansChiffre(f.nom)} différente de tout relevé lu (à prouver)`); continue;
      }
      const p = await pdfDe(c.id, f.id, true);
      if (!p.ok) { ecarts++; console.log(`ÉCART ${c.id} : copie injoignable (${sansChiffre(p.erreur)})`); continue; }
      const octets = Buffer.from(p.pdf, 'base64');
      const empreinte = crypto.createHash('sha256').update(octets).digest('hex');
      if (justes.some((l) => l.empreinte === empreinte)) { exactes++; memoire?.noter(f, p.fichier, octets, { empreinte }); continue; }
      let texte = texteDuPdf(octets), origine = /** @type {'texte'|'ocr'} */ ('texte');
      if (estScan(texte)) { try { texte = texteOcrColonnes(octets); origine = 'ocr'; scans++; } catch { texte = ''; } }
      if (texte.trim()) memoire?.noter(f, p.fichier, octets, { empreinte, texte, origine });
      if (copieDe(lireReleve(texte, c.banque), justes)) lectures++;
      else { ecarts++; console.log(`ÉCART ${c.id} : copie ${sansChiffre(f.nom)} différente de tout relevé lu (à prouver)`); }
    }
    if ((c.copies || []).length) console.log(`${c.id} : ${(c.copies || []).length} copie(s), ${exactes} même PDF qu'un relevé lu, ${lectures} même lecture qu'un relevé lu`);
  }
  if (envoi.length) ecarts += await rangerFaitsReleves(AN, envoi, textes, appli, console.log, ENT);
  if (ENT) ecarts += await rangerRelevesCabinet(AN, ENTITE, appli, console.log); // lot FCI-78-br-releve-1 : après les relevés suivis, avant le journal
  if (ENT) ecarts += await rangerFaitsDocuments(AN, ENTITE, appli, console.log, texteDuPdf, texteOcrColonnes, texteDuDoc, !juger && attentes > 0 && !retards, memoire); // lot FCI-31b-1 : après les relevés (le classement les lit)
  if (ENT) ecarts += await rangerGrandLivre(AN, ENTITE, appli, console.log, juger); // lot FCI-B2-0 : grand livre du cabinet en faits (entité sans étape « pièces et journal »)
  // lot memoire-journal-1 : gardé même si le passage finit rouge (écart compta) ; en panne = passage inchangé, phrase fixe
  garderMemoire(memoire);
  const etat = await etatBase();
  console.log(`base : ${etat.tables ? `${etat.releves} relevés, ${etat.lignes} lignes, ${etat.sansReleve} ligne(s) sans relevé connu${etat.attendu !== etat.lignes ? ', lignes ≠ total des relevés' : ''}` : `illisible (${sansChiffre(etat.erreur)})`}`);
  if (!etat.ok) ecarts++;
  console.log(`${AN} ${ENTITE} : ${total} relevés lus dont ${scans} scan(s) lu(s) par OCR, ${ops} opérations${args.charger ? `, ${charges} relevé(s) ajouté(s)` : ''} ; ${ecarts ? `${ecarts} ÉCART(S)` : attentes ? 'OK à ce jour, année pas encore finie' : 'OK'}`);
  process.exit(ecarts ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.log(`::error::journal de banque : ${sansChiffre(e.message)}`); process.exit(1); });
