// Lot base 3b (21/12/2026, plan de la base v4) : comptes rendus des gérants (PDF) rangés en FAITS (api/_faits.js).
// Le robot « Comptes intermédiaires » extrait le texte du PDF (pdftotext -layout, compta/preuves/charger.mjs) et l'envoie au
// serveur avec l'empreinte des octets du PDF. Lecture : seulement la zone du tableau (à partir de la 1re ligne d'en-tête de
// colonnes). Un montant placé sous un titre de colonne imprimé (« Recettes », « Dépenses », « DEBIT », « CREDIT »…) = un fait
// (position = celle du montant dans le texte, libellé imprimé de la ligne, date imprimée en tête de ligne, titre de colonne
// le plus proche). Une ligne sans montant de colonne = un fait « titre » (sans montant), pour retrouver la section imprimée.
// Les lignes d'identifiants (mot de passe, code d'accès) ne sont JAMAIS gardées ; tout libellé passe par masquerTexte.
// Le jeu (un par source et par exercice) porte ce que le robot CALCULE à partir des règles de config/intermediaires.json
// (source.faits) : exercice = période du nom de fichier, classe de chaque montant (section, solde, exclu), sens (colonne).
// Lot base 3c (21/12/2026) : mot de passe imprimé à la ligne suivant son étiquette jamais gardé ; milliers à point
// (« 1.234,56 ») lus ; montant à égale distance de deux colonnes = colonne ambiguë (sans sens, jamais rangé au hasard) ;
// contrôle de chaque document par ses SOLDES IMPRIMÉS (crédits − débits depuis le solde précédent = solde imprimé), mois
// absents et mois en double « à prouver » (frequence « mensuelle » en config), période AAAA-MM réelle.
// Lot base 3d (21/12/2026, relecture de 3c, plusieurs relectures) : étiquettes d'identifiant élargies ; toute étiquette masque sa
// ligne et les 3 lignes non vides suivantes (en-tête compris, dont seules les positions de titres sont lues) ; montant hors
// colonne (sauf base d'un %), nombre illisible (même sur une ligne d'en-tête), ligne masquée = compté
// (hors_colonne), jamais jeté en silence ; 2e compte rendu d'un même mois non compté.
// Fonctions pures.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait, cleJeu, cleFin } from '../../api/_faits.js';
import { masquerTexte } from '../../api/_secret.js';
import { montant, periodeDuNom } from '../preuves/pieces.js';

const req = createRequire(import.meta.url);
const LECTEURS = req('../../config/lecteurs.json');
export const VERSION_GERANT = LECTEURS.gerant;
const sha = (/** @type {string | Buffer} */ x) => createHash('sha256').update(x).digest('hex');

// titres de colonnes imprimés reconnus (vocabulaire des comptes rendus, pas des valeurs de l'utilisateur)
const TITRES = /DEBIT|CREDIT|Débit|Crédit|Appelé|A reverser|Réglé|Détail|Recettes|Dépenses/g;
// montant imprimé : « 1 247.93 », « 4 368,42 », « 7.61 » ; jamais un pourcentage
// lot 3d : « 1234,56 » lu aussi ; « 2025.12 » (4 chiffres, point, sans séparateur) n'est PAS lu comme montant : compté illisible
const MONTANT = /(?<![\d.,])-?((?:\d{1,3}(?:[ \u00a0.]\d{3})+|\d{1,3})[.,]\d{2}|\d{4,},\d{2})(?![\d.,])(?!\s*%)/g;
// étiquettes d'identifiant (espaces insécables compris) ; lot 3d : sans « : », « - », « MDP »
const SECRET = new RegExp(String.raw`(?<![A-Za-zÀ-ÿ0-9])(?:mots?[\s\u00a0-]*(?:de|2)[\s\u00a0-]*passe|m\.?d\.?p|pwd|pswd|pw|codes?[\s\u00a0]+(?:d.)?(?:acc[eè]s|entr[ée]e)|codes?[\s\u00a0]+(?:de[\s\u00a0]+connexion|confidentiel|personnel|secret|client|pin|porte|wifi|wi-fi|immeuble)|code[\s\u00a0]*:|pin|digicode|alarmes?|s[ée]sames?|interphone|identifiants?|password|passcode|passphrase|passe?|secret|login|utilisateurs?|user(?:name)?|wifi|wi-fi|cl[ée]f?s?|acc[eéè]s|e-?mail[\s\u00a0]+de[\s\u00a0]+connexion|passwd|codes?[\s\u00a0]+(?:du[\s\u00a0]+)?(?:portail|b[aâ]timent|alarme|bo[iî]te)|bo[iî]te[\s\u00a0]+[àa][\s\u00a0]+cl[ée]f?s?|usr|id|ssid|cadenas|key|badge|combinaison|keybox|r[ée]seau)(?![A-Za-zÀ-ÿ0-9])|(?<![A-Za-zÀ-ÿ0-9])codes?(?:[\s\u00a0]+[^\s\d:]+){0,6}[\s\u00a0]*(?::|\d)`, 'gi'); // bornes de mot avec lettres accentuées (« passé » n'est pas « passe »)
// étiquette coupée sur deux lignes (« Mot de » puis « passe : »)
const SECRET_DEBUT = /mots?(?:[\s\u00a0-]*de)?[\s\u00a0-]*$/i, SECRET_SUITE = /^[\s\u00a0]*(?:de[\s\u00a0-]*)?passe\b/i;
// nombre que MONTANT ne lit pas (« 1.234,567 », « 75 € ») : compté illisible, jamais jeté en silence
const SUSPECT = /(?<![\d.,\/])\d[\d .\u00a0]*(?:[.,]\d+)?(?:\s*€|[.,]\d{3,})(?![\d\/])(?!\s*%)|(?<![\d.,\/])\d{4,}\.\d{2}(?![\d.,\/])|(?<![\d.,\/])\d[\d \u00a0.]*,\d(?![\d.,\/])(?!\s*%)|(?<![\d.,\/])\d[\d \u00a0]*\.\d(?![\d.,\/])(?!\s*%)|\d[ \u00a0]+[.,]\d|(?<![\d.,\/])\d+,-+/g; // faux « illisible » possibles (prudent : jamais un faux complet)
const CACHER_APRES = 3; // après toute étiquette d'identifiant, les 3 lignes non vides suivantes ne sont jamais gardées (montants comptés)
const ECART_COLONNE = 8; // un montant à plus de 8 signes de tout titre de colonne n'est pas dans une colonne
const AMBIGU = 2; // deux titres de colonne à 2 signes ou moins d'écart du même montant : colonne ambiguë (même au-delà de 8 : prudence)
const PERIODE = /^\d{4}-(0[1-9]|1[0-2])$/;
// base d'un pourcentage imprimée hors colonne (« 100,00 x 4% », « 4.00 % sur 100.00 ») : pas un montant du compte
const BASE_APRES = /^\s*[x×*]\s*\d+(?:[.,]\d+)?\s*%/;
const BASE_AVANT = /%\s*sur\s*$/;
const DATE = /^(\d\d)\/(\d\d)\/(\d{4})\b/;
// signe imprimé : « -12,00 », « (12,00) » ou « 12,00- » (lot 3d ter)
// signe douteux : un tiret isolé par des espaces juste avant ou juste après le montant (« - 50,00 », « 50,00 - ») : séparateur
// de libellé ou signe moins ? jamais tranché : le montant est compté illisible
const signeDouteux = (/** @type {string} */ ligne, /** @type {RegExpMatchArray} */ m) => {
  // lot 3d septies (règle générale, pas une liste de formes) : seuls les entourages reconnus sont lus ; tout autre signe collé au
  // montant (tiret, deux-points, tabulation, espace spéciale, « € » devant, apostrophe, suffixe DB/DR…) = montant illisible, compté
  const a = /** @type {number} */ (m.index), b = a + m[0].length;
  const gauche = /** @type {RegExpExecArray} */ (/[^A-Za-zÀ-ÿ0-9]*$/.exec(ligne.slice(0, a)))[0];
  const droite = /** @type {RegExpExecArray} */ (/^[^A-Za-zÀ-ÿ0-9]*/.exec(ligne.slice(b)))[0];
  const g = gauche.replace(/^ *€/, ''); // « € » de l'unité du montant précédent sur la même ligne
  // libellé ponctué puis au moins 2 espaces (écart de colonne) : la ponctuation est celle du libellé, sauf « - ( : = » collés
  // chiffre à moins de 4 espaces avant le montant : milliers coupés possibles (« 1  234,56 ») = jamais lu
  const chiffreAvant = /\d[^A-Za-zÀ-ÿ0-9 ]? {0,3}$/.test(ligne.slice(0, a)); // « 1  234 », « 1.  234 », « 1'  234 »
  const gaucheOk = !chiffreAvant && (/^ *$/.test(g) || (/^ *\($/.test(g) && /^\)/.test(droite)) || (/ {2,}$/.test(g) && !/[-(=:]/.test(g) && /^[\x20-\x7e€«»°]*$/.test(g)));
  const droiteOk = /^ *(€ *)?$/.test(droite) || (!m[0].startsWith('-') && /^-( |$)/.test(droite)) || (/\($/.test(g) && /^\)( |$)/.test(droite));
  const suffixe = /^ *(?:€ *)?(?:d[ée]b|cr[ée]d|(?:DB|DR|CR|DT|CT|D|C)(?![A-Za-zÀ-ÿ0-9]))/i.test(ligne.slice(b));
  return !gaucheOk || !droiteOk || suffixe;
};
const negatif = (/** @type {string} */ ligne, /** @type {RegExpMatchArray} */ m) => { const a = /** @type {number} */ (m.index), b = a + m[0].length; return m[0].startsWith('-') || /^-/.test(ligne.slice(b)) || (/\(\s*$/.test(ligne.slice(0, a)) && /^\s*\)/.test(ligne.slice(b))); };
// lot 3f : texte imprimé autour d'un montant hors colonne (espaces réduites, 60 signes avant, 20 après) et place du montant dans
// ce texte : une règle « mention » de la config ne reconnaît que CE montant, à CETTE place (jamais un autre de même valeur)
const entourage = (/** @type {string} */ ligne, /** @type {RegExpMatchArray} */ m) => {
  const avant = ligne.slice(0, /** @type {number} */ (m.index) + m[0].indexOf(m[1])).replace(/\s+/g, ' ').slice(-60);
  const apres = ligne.slice(/** @type {number} */ (m.index) + m[0].indexOf(m[1]) + m[1].length).replace(/\s+/g, ' ').slice(0, 20);
  const texte = avant + m[1] + apres;
  // relecture 2 : un secret dans ce texte = rien gardé (le montant reste hors colonne, prudent ; la base est en ajout seul)
  // relecture 3 : contrôle sur la LIGNE ENTIÈRE (un secret coupé par la fenêtre n'est plus reconnaissable), puis sur le texte gardé
  // relecture 4 : même forme que le libellé (« € » en espace) : l'entourage n'est gardé que si le libellé n'a rien masqué
  const brut = ligne.replace(/€/g, ' ').replace(/\s+/g, ' ').trim(), garde = texte.replace(/€/g, ' ');
  const masque = masquerTexte(garde);
  if (propre(ligne) !== brut || masque.n || masque.texte !== garde) return {};
  return { entourage: texte, debut_valeur: avant.length, fin_valeur: avant.length + m[1].length };
};
const propre = (/** @type {string} */ t) => masquerTexte(t.replace(/€/g, ' ').replace(/\s+/g, ' ').trim()).texte;

/** même longueur que le texte reçu : les positions restent justes @param {string} texte */
const normaliser = (texte) => texte.replace(/[\u202f\u2009\u2007\u200a]/g, ' ').replace(/(?<=\d)['’](?=\d{3}(?!\d))/g, ' ').replace(/[\p{Pd}\u2212\uFE63\uFF0D\u2796\u02D7\u2043\u00AD]/gu, '-');

/** montant écrit exactement à une position du texte gardé (centimes, sans signe), ou null : même lecture que faitsGerant @param {string} texte @param {number} position */
export function montantEcritA(texte, position) {
  const lu = normaliser(texte), re = new RegExp(MONTANT.source, 'g'); re.lastIndex = position;
  const m = re.exec(lu), v = m && m.index === position ? montant(m[1]) : null;
  return v != null && Number.isInteger(v) ? v : null;
}

/** @param {{ texte: string, octetsSha: string, nom: string, id: string, modifie?: string | null }} f */
export function faitsGerant(f) {
  if (!/^[0-9a-f]{64}$/.test(String(f.octetsSha))) throw new Error('compte rendu : empreinte du PDF invalide');
  const texte = String(f.texte || '');
  if (!texte.trim()) throw new Error('compte rendu : texte vide (scan sans texte ?)');
  const texteSha = sha(texte);
  /** @type {[string, any][]} */ const faits = [];
  /** @type {{ titre: string, fin: number }[] | null} */ let colonnes = null; // titres de colonnes vus et fin de chaque titre
  let debut = 0, cacher = 0, avant = '';
  // ligne jamais gardée : seul le nombre de montants qu'elle portait est rangé (compté hors colonne par le jeu)
  // lot 3d quater : une ligne masquée avec des lettres (titre de section possible) est comptée aussi : le jeu n'est plus « complet »
  const masquer = (/** @type {number} */ pos, /** @type {string} */ ligne) => { const n = [...ligne.matchAll(MONTANT)].length + [...ligne.matchAll(SUSPECT)].length; const lettres = /[A-Za-zÀ-ÿ]/.test(ligne) ? 1 : 0; if ((n || lettres) && colonnes) faits.push([cleFait({ type: 'gerant', sha: f.octetsSha, position: pos, version: VERSION_GERANT }), { champs: { nombres_masques: n, lignes_masquees: lettres }, texte_sha: texteSha }]); };
  // lot 3d : espaces fines et apostrophes de milliers = espace ; signes moins typographiques = « - » (même longueur : les
  // positions restent celles du texte reçu)
  const lu = normaliser(texte);
  for (const ligne of lu.split('\n')) {
    const pos = debut; debut += ligne.length + 1;
    // étiquette d'identifiant (lot 3d ter) : sa ligne et les CACHER_APRES lignes non vides suivantes ne sont jamais gardées
    const etiquettes = [...ligne.matchAll(SECRET)];
    const coupee = SECRET_SUITE.test(ligne) && SECRET_DEBUT.test(avant);
    if (ligne.trim()) avant = ligne;
    const titres = [...ligne.matchAll(TITRES)];
    // en-têtes cumulés sur le document (un en-tête « pour mémoire » ne remplace pas « DEBIT CREDIT ») ; même titre = dernier vu
    // (une ligne masquée, étiquette comprise, donne ses positions de titres, jamais son texte)
    if (titres.length >= 2) { const m = new Map((colonnes || []).map((c) => [c.titre, c.fin])); for (const t of titres) m.set(t[0], /** @type {number} */ (t.index) + t[0].length); colonnes = [...m].map(([titre, fin]) => ({ titre, fin })); }
    if (etiquettes.length || coupee) {
      // lot 3d ter : quoi qu'il y ait après l'étiquette, les lignes suivantes sont masquées (jamais « devinées » sans valeur)
      cacher = CACHER_APRES; masquer(pos, ligne); continue;
    }
    if (cacher && ligne.trim()) { cacher--; masquer(pos, ligne); continue; }
    if (!colonnes || !ligne.trim()) continue;
    const dans = [], hors = [];
    // nombres que MONTANT ne lit pas (toute ligne, en-tête compris) : faits « illisible » (comptés hors_colonne par le jeu)
    const lus = [...ligne.matchAll(MONTANT)].map((m) => [/** @type {number} */ (m.index), /** @type {number} */ (m.index) + m[0].length]);
    for (const x of ligne.matchAll(SUSPECT)) { const a = /** @type {number} */ (x.index), b = a + x[0].length; if (!lus.some(([u, v]) => u < b && a < v) && !BASE_APRES.test(ligne.slice(b))) faits.push([cleFait({ type: 'gerant', sha: f.octetsSha, position: pos + a, version: VERSION_GERANT }), { libelle_imprime: propre(ligne), champs: { illisible: 1 }, texte_sha: texteSha }]); }
    for (const m of ligne.matchAll(MONTANT)) {
      const fin = /** @type {number} */ (m.index) + m[0].length;
      const proches = [...colonnes].sort((a, b) => Math.abs(a.fin - fin) - Math.abs(b.fin - fin));
      const c = proches[0];
      // titres à égale distance (2 signes ou moins d'écart) : tous gardés, le jeu tranche par la section (config) ou n'en retient aucun
      const ambigus = proches.filter((x) => Math.abs(x.fin - fin) - Math.abs(c.fin - fin) <= AMBIGU).map((x) => x.titre);
      if (Math.abs(c.fin - fin) <= ECART_COLONNE && titres.length < 2) dans.push({ m, c, ambigus });
      else if (!BASE_APRES.test(ligne.slice(fin)) && !BASE_AVANT.test(ligne.slice(0, m.index))) hors.push(m);
    }
    // lot 3d : montant imprimé hors de toute colonne (ou sur une ligne d'en-tête) = fait « hors_colonne », compté par le jeu
    for (const m of hors) { const v = signeDouteux(ligne, m) ? null : montant(m[1]); const neg = negatif(ligne, m); faits.push([cleFait({ type: 'gerant', sha: f.octetsSha, position: pos + /** @type {number} */ (m.index), version: VERSION_GERANT }), { libelle_imprime: propre(ligne), ...(v != null && Number.isInteger(v) ? { montant: neg ? -v : v } : {}), champs: { hors_colonne: 1, ...entourage(ligne, m) }, texte_sha: texteSha }]); }
    const d = DATE.exec(ligne.trim());
    const date = d ? `${d[3]}-${d[2]}-${d[1]}` : null;
    if (!dans.length) {
      // lot 3d bis : le titre est rangé à la position de FIN de ligne (jamais celle d'un montant de la ligne, qui commence avant)
      if (/[A-Za-zÀ-ÿ]/.test(ligne)) faits.push([cleFait({ type: 'gerant', sha: f.octetsSha, position: pos + ligne.length, version: VERSION_GERANT }), { libelle_imprime: propre(ligne), champs: { titre: 1 }, texte_sha: texteSha }]);
      continue;
    }
    // libellé = la ligne sans ses montants de colonne
    let libelle = ligne;
    for (const { m } of [...dans].reverse()) libelle = libelle.slice(0, m.index) + libelle.slice(/** @type {number} */ (m.index) + m[0].length);
    for (const { m, c, ambigus } of dans) {
      const v = signeDouteux(ligne, m) ? null : montant(m[1]);
      // lot 3d : nombre illisible ou signe douteux (« 1.234.56 ») = fait « illisible » compté, le document n'est plus refusé en entier
      if (v == null || !Number.isInteger(v)) { faits.push([cleFait({ type: 'gerant', sha: f.octetsSha, position: pos + /** @type {number} */ (m.index), version: VERSION_GERANT }), { libelle_imprime: propre(libelle), champs: { illisible: 1 }, texte_sha: texteSha }]); continue; }
      faits.push([cleFait({ type: 'gerant', sha: f.octetsSha, position: pos + /** @type {number} */ (m.index), version: VERSION_GERANT }), {
        libelle_imprime: propre(libelle), montant: negatif(ligne, m) ? -v : v, ...(date ? { date } : {}), champs: ambigus.length > 1 ? { colonnes_ambigues: ambigus.join('|') } : { colonne: c.titre }, texte_sha: texteSha
      }]);
    }
  }
  if (!colonnes) throw new Error('compte rendu : aucune ligne d\'en-tête de colonnes (mise en page inconnue)');
  const doc = /** @type {[string, any]} */ ([cleDoc(f.octetsSha, VERSION_GERANT), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: null, origine: 'texte', version_code: VERSION_GERANT, texte_sha: texteSha }]);
  return { doc, faits };
}

/**
 * Jeu d'une source de gérant pour l'exercice. Règles lues dans config (source.faits) : bien, annee (« periode » = période
 * AAAA-MM du nom de fichier), sections (classe → motif du titre imprimé), cloture et ignorer (motifs du libellé d'un montant :
 * classe « solde » ou montant écarté), colonnes ([titre imprimé, sens] ; tableau : le jeu refuse une clé « debit » en texte). Rien n'est deviné : un montant hors de toute section ou sous une colonne sans sens est compté
 * à part (hors_section, sans_sens), un document sans période lisible est « à prouver ».
 * @param {number} an @param {{ doc: string, id: string, modifie: string | null, nom: string, texte_sha?: string | null, faits: [string, any][] }[]} docs
 * @param {any} source config/intermediaires.json › sources[i] @param {Date} maintenant
 * @param {{ regles: any, ecartes: any[] } | null} [papiers] lot papiers-gerants-2026-1 : papiers triés par ce qui est imprimé ; la
 *   période est alors periode_imprimee de chaque document, jamais le nom ; ecartes : papiers lus mais pas comptés, avec leur raison
 */
export function jeuGerant(an, docs, source, maintenant, papiers = null) {
  const r = source.faits || {};
  if (r.annee !== 'periode' || !r.bien || !r.sections || !Array.isArray(r.colonnes)) throw new Error(`${source.id} : règles des faits absentes de la configuration (annee, bien, sections, colonnes)`);
  const re = (/** @type {string} */ x, f = '') => new RegExp(x, 'i' + f);
  const sensDe = new Map(/** @type {[string, string][]} */ (r.colonnes));
  const sections = Object.entries(/** @type {Record<string, string>} */ (r.sections)).map(([k, v]) => [k, re(v)]);
  const lignes = [], aProuver = [];
  let horsSection = 0, sansSens = 0, exclus = 0, horsExercice = 0, horsColonne = 0, mentions = 0;
  const tries = [...docs].sort((a, b) => a.nom.localeCompare(b.nom) || a.doc.localeCompare(b.doc));
  const vus = new Set();
  /** @type {Map<string, string>} */ const mois = new Map(); // période → 1er document lu
  for (const d of tries) {
    if (vus.has(d.doc)) continue; // même PDF rangé sous deux noms : une seule fois
    vus.add(d.doc);
    const periode = papiers ? /** @type {any} */ (d).periode_imprimee : periodeDuNom(d.nom);
    if (!periode || !PERIODE.test(periode)) { aProuver.push({ doc: d.doc, raison: papiers ? 'période imprimée absente' : 'période AAAA-MM absente ou illisible dans le nom du fichier' }); continue; }
    if (!periode.startsWith(`${an}-`)) { horsExercice++; continue; }
    // mois en double : signalé, et ses lignes ne sont pas prises (jamais un total doublé)
    if (mois.has(periode)) { aProuver.push({ doc: d.doc, periode, raison: 'deux comptes rendus pour le même mois (doublon ou rectificatif à trancher), le 2e non compté' }); continue; }
    mois.set(periode, d.doc);
    /** @type {string | null} */ let classe = null;
    // contrôle par les soldes imprimés : crédits − débits lus depuis le solde précédent = solde imprimé (signe = sa colonne)
    let bloc = 0, soldes = 0, apres = 0;
    const nAvant = aProuver.length;
    /** @type {any[]} */ const duDoc = [];
    const parPosition = [...d.faits].sort(([a], [b]) => Number(/:o(\d+):/.exec(a)?.[1]) - Number(/:o(\d+):/.exec(b)?.[1]));
    for (const [cle, v] of parPosition) {
      // lot 3d : montants hors colonne, illisibles ou sur une ligne masquée (identifiant) : comptés, le jeu n'est plus « complet »
      // lot 3f : montant hors colonne qui est, à sa place imprimée, le groupe 1 d'une mention (motif config « mention », ex. solde
      // du compte d'un locataire) : compté à part (mentions), jamais une ligne ni un mouvement ; tout autre montant reste hors_colonne
      if (v.champs && v.champs.hors_colonne && r.mention && typeof v.champs.entourage === 'string' && [...v.champs.entourage.matchAll(re(r.mention, 'gd'))].some((x) => x.indices && x.indices[1] && x.indices[1][0] === v.champs.debut_valeur && x.indices[1][1] === v.champs.fin_valeur)) { mentions++; continue; }
      if (v.champs && (v.champs.hors_colonne || v.champs.illisible)) { horsColonne++; continue; }
      if (v.champs && (v.champs.nombres_masques !== undefined || v.champs.lignes_masquees !== undefined)) { horsColonne += (v.champs.nombres_masques || 0) + (v.champs.lignes_masquees || 0); continue; }
      if (v.champs && v.champs.titre) { const s = sections.find(([, x]) => /** @type {RegExp} */ (x).test(v.libelle_imprime)); if (s) classe = /** @type {string} */ (s[0]); continue; }
      if (r.ignorer && re(r.ignorer).test(v.libelle_imprime)) { exclus++; continue; }
      const c = r.ouverture && re(r.ouverture).test(v.libelle_imprime) ? 'report' : r.cloture && re(r.cloture).test(v.libelle_imprime) ? 'solde' : classe;
      if (!c) { horsSection++; continue; }
      // sens = celui de la colonne imprimée ; colonne ambiguë : seulement si un seul sens est permis dans la section (config
      // sens_par_section), sinon aucun (compté sans_sens, jamais choisi au hasard)
      const candidats = v.champs.colonne ? [v.champs.colonne] : String(v.champs.colonnes_ambigues || '').split('|');
      const permis = r.sens_par_section && r.sens_par_section[c];
      const sensPossibles = [...new Set(candidats.map((t) => sensDe.get(t)).filter((x) => x && (!permis || permis.includes(x))))];
      const sens = sensPossibles.length === 1 ? sensPossibles[0] : null;
      if (!sens) { sansSens++; continue; }
      lignes.push({ fait: cle, bien: r.bien, periode, date: v.date || null, classe: c, sens, libelle: v.libelle_imprime, montant: v.montant, controlee: false });
      if (sens !== 'credit' && sens !== 'debit') continue; // « detail », « memoire » : aucun solde imprimé ne les contrôle
      duDoc.push(lignes[lignes.length - 1]);
      const signe = sens === 'credit' ? v.montant : -v.montant;
      if (c === 'solde') {
        if (bloc !== signe) aProuver.push({ doc: d.doc, periode, raison: 'solde imprimé différent des lignes lues', ecart: bloc - signe });
        bloc = 0; soldes++; apres = 0;
      } else { bloc += signe; apres++; }
    }
    if (!soldes) aProuver.push({ doc: d.doc, periode, raison: 'aucun solde imprimé reconnu (contrôle impossible)' });
    else if (apres) aProuver.push({ doc: d.doc, periode, raison: 'montants après le dernier solde imprimé (non contrôlés)' });
    // contrôlée = débit ou crédit d'un compte rendu dont chaque solde imprimé égale les lignes lues
    if (aProuver.length === nAvant) for (const l of duDoc) l.controlee = true;
  }
  if (papiers) for (const x of papiers.ecartes) if (x.nature === 'illisible') aProuver.push({ doc: null, periode: null, raison: x.raison });
  if (r.frequence === 'mensuelle') for (let m = 1; m <= 12; m++) { const p = `${an}-${String(m).padStart(2, '0')}`; if (!mois.has(p)) aProuver.push({ doc: null, periode: p, raison: 'mois absent (aucun compte rendu lu dans les dossiers de l\'exercice, de l\'année précédente et suivante)' }); }
  /** @type {Record<string, Record<string, number>>} */ const totaux = {};
  for (const l of lignes) { const t = totaux[l.classe] || (totaux[l.classe] = {}); t[l.sens] = (t[l.sens] || 0) + l.montant; }
  // totaux des seules lignes contrôlées par un solde imprimé (les seuls qui valent preuve)
  /** @type {Record<string, Record<string, number>>} */ const totauxControles = {};
  for (const l of lignes) if (l.controlee) { const t = totauxControles[l.classe] || (totauxControles[l.classe] = {}); t[l.sens] = (t[l.sens] || 0) + l.montant; }
  const contenu = {
    regle: `compte rendu de gérant : exercice = période ${papiers ? 'imprimée sur le papier' : 'AAAA-MM du nom du fichier'} ; classe = dernier titre imprimé qui correspond à une section de la config (ou « report » / « solde » / exclu selon le libellé) ; sens = titre de la colonne imprimée (config) ; un même PDF compté une fois ; chaque solde imprimé = crédits − débits lus depuis le précédent, sinon à prouver ; mois absent ou en double = à prouver ; montant hors colonne, illisible ou masqué = compté (hors_colonne), sauf le montant qui est, à sa place imprimée, le groupe 1 du motif « mention » de la config (compté mentions, jamais une ligne) ; ligne « controlee » = débit ou crédit d'un compte rendu dont les soldes imprimés égalent les lignes lues`,
    version_code: VERSION_GERANT, source: source.id, config: papiers ? { faits: r, papier: papiers.regles } : { faits: r },
    docs: tries.map((d) => ({ doc: d.doc, id: d.id, modifie: d.modifie, texte_sha: d.texte_sha || null, ...(papiers ? { nom_sha: /** @type {any} */ (d).nom_sha, periode_imprimee: /** @type {any} */ (d).periode_imprimee } : {}) })), ...(papiers ? { ecartes: papiers.ecartes } : {}),
    lignes, totaux, totaux_controles: totauxControles, a_prouver: aProuver, hors_section: horsSection, sans_sens: sansSens, hors_colonne: horsColonne, mentions, exclus, hors_exercice: horsExercice
  };
  const jeu = /** @type {[string, any]} */ ([cleJeu(source.id, an, contenu), contenu]);
  const fin = /** @type {[string, any]} */ ([cleFin(source.id, an, maintenant), { jeu: jeu[0], version_code: VERSION_GERANT, lignes: lignes.length }]);
  return { jeu, fin };
}
