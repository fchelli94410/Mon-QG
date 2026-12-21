// Lot base 3b (21/12/2026, plan de la base v4) : comptes rendus des gérants (PDF) rangés en FAITS (api/_faits.js).
// Le robot « Comptes intermédiaires » extrait le texte du PDF (pdftotext -layout, compta/preuves/charger.mjs) et l'envoie au
// serveur avec l'empreinte des octets du PDF. Lecture : seulement la zone du tableau (à partir de la 1re ligne d'en-tête de
// colonnes). Un montant placé sous un titre de colonne imprimé (« Recettes », « Dépenses », « DEBIT », « CREDIT »…) = un fait
// (position = celle du montant dans le texte, libellé imprimé de la ligne, date imprimée en tête de ligne, titre de colonne
// le plus proche). Une ligne sans montant de colonne = un fait « titre » (sans montant), pour retrouver la section imprimée.
// Les lignes d'identifiants (mot de passe, code d'accès) ne sont JAMAIS gardées ; tout libellé passe par masquerTexte.
// Le jeu (un par source et par exercice) porte ce que le robot CALCULE à partir des règles de config/intermediaires.json
// (source.faits) : exercice = période du nom de fichier, classe de chaque montant (section, solde, exclu), sens (colonne).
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
const MONTANT = /(?<![\d.,])-?(\d{1,3}(?:[ \u00a0]\d{3})*[.,]\d{2})(?![\d.,])(?!\s*%)/g;
const SECRET = /mot de passe|code d'acc[eè]s|identifiant|password/i;
const ECART_COLONNE = 8; // un montant à plus de 8 signes de tout titre de colonne n'est pas dans une colonne (ex. base d'un %)
const DATE = /^(\d\d)\/(\d\d)\/(\d{4})\b/;
const propre = (/** @type {string} */ t) => masquerTexte(t.replace(/€/g, ' ').replace(/\s+/g, ' ').trim()).texte;

/** @param {{ texte: string, octetsSha: string, nom: string, id: string, modifie?: string | null }} f */
export function faitsGerant(f) {
  if (!/^[0-9a-f]{64}$/.test(String(f.octetsSha))) throw new Error('compte rendu : empreinte du PDF invalide');
  const texte = String(f.texte || '');
  if (!texte.trim()) throw new Error('compte rendu : texte vide (scan sans texte ?)');
  const texteSha = sha(texte);
  /** @type {[string, any][]} */ const faits = [];
  /** @type {{ titre: string, fin: number }[] | null} */ let colonnes = null; // titres de colonnes vus et fin de chaque titre
  let debut = 0;
  for (const ligne of texte.split('\n')) {
    const pos = debut; debut += ligne.length + 1;
    const titres = [...ligne.matchAll(TITRES)];
    // en-têtes cumulés sur le document (un en-tête « pour mémoire » ne remplace pas « DEBIT CREDIT ») ; même titre = dernier vu
    if (titres.length >= 2) { const m = new Map((colonnes || []).map((c) => [c.titre, c.fin])); for (const t of titres) m.set(t[0], /** @type {number} */ (t.index) + t[0].length); colonnes = [...m].map(([titre, fin]) => ({ titre, fin })); }
    if (!colonnes || !ligne.trim() || SECRET.test(ligne)) continue;
    const dans = [];
    for (const m of ligne.matchAll(MONTANT)) {
      const fin = /** @type {number} */ (m.index) + m[0].length;
      const c = colonnes.reduce((a, b) => (Math.abs(b.fin - fin) < Math.abs(a.fin - fin) ? b : a));
      if (Math.abs(c.fin - fin) <= ECART_COLONNE && titres.length < 2) dans.push({ m, c });
    }
    const d = DATE.exec(ligne.trim());
    const date = d ? `${d[3]}-${d[2]}-${d[1]}` : null;
    if (!dans.length) {
      if (/[A-Za-zÀ-ÿ]/.test(ligne)) faits.push([cleFait({ type: 'gerant', sha: f.octetsSha, position: pos, version: VERSION_GERANT }), { libelle_imprime: propre(ligne), champs: { titre: 1 }, texte_sha: texteSha }]);
      continue;
    }
    // libellé = la ligne sans ses montants de colonne
    let libelle = ligne;
    for (const { m } of [...dans].reverse()) libelle = libelle.slice(0, m.index) + libelle.slice(/** @type {number} */ (m.index) + m[0].length);
    for (const { m, c } of dans) {
      const v = montant(m[1]);
      if (v == null || !Number.isInteger(v)) throw new Error('compte rendu : montant illisible');
      faits.push([cleFait({ type: 'gerant', sha: f.octetsSha, position: pos + /** @type {number} */ (m.index), version: VERSION_GERANT }), {
        libelle_imprime: propre(libelle), montant: m[0].startsWith('-') ? -v : v, ...(date ? { date } : {}), champs: { colonne: c.titre }, texte_sha: texteSha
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
 * @param {number} an @param {{ doc: string, id: string, modifie: string | null, nom: string, faits: [string, any][] }[]} docs
 * @param {any} source config/intermediaires.json › sources[i] @param {Date} maintenant
 */
export function jeuGerant(an, docs, source, maintenant) {
  const r = source.faits || {};
  if (r.annee !== 'periode' || !r.bien || !r.sections || !Array.isArray(r.colonnes)) throw new Error(`${source.id} : règles des faits absentes de la configuration (annee, bien, sections, colonnes)`);
  const re = (/** @type {string} */ x) => new RegExp(x, 'i');
  const sensDe = new Map(/** @type {[string, string][]} */ (r.colonnes));
  const sections = Object.entries(/** @type {Record<string, string>} */ (r.sections)).map(([k, v]) => [k, re(v)]);
  const lignes = [], aProuver = [];
  let horsSection = 0, sansSens = 0, exclus = 0, horsExercice = 0;
  const tries = [...docs].sort((a, b) => a.nom.localeCompare(b.nom) || a.doc.localeCompare(b.doc));
  const vus = new Set();
  for (const d of tries) {
    if (vus.has(d.doc)) continue; // même PDF rangé sous deux noms : une seule fois
    vus.add(d.doc);
    const periode = periodeDuNom(d.nom);
    if (!periode) { aProuver.push({ doc: d.doc, raison: 'période absente du nom du fichier' }); continue; }
    if (!periode.startsWith(`${an}-`)) { horsExercice++; continue; }
    /** @type {string | null} */ let classe = null;
    const parPosition = [...d.faits].sort(([a], [b]) => Number(/:o(\d+):/.exec(a)?.[1]) - Number(/:o(\d+):/.exec(b)?.[1]));
    for (const [cle, v] of parPosition) {
      if (v.champs && v.champs.titre) { const s = sections.find(([, x]) => /** @type {RegExp} */ (x).test(v.libelle_imprime)); if (s) classe = /** @type {string} */ (s[0]); continue; }
      if (r.ignorer && re(r.ignorer).test(v.libelle_imprime)) { exclus++; continue; }
      const c = r.cloture && re(r.cloture).test(v.libelle_imprime) ? 'solde' : classe;
      if (!c) { horsSection++; continue; }
      const sens = sensDe.get(v.champs.colonne) || null;
      if (!sens) { sansSens++; continue; }
      lignes.push({ fait: cle, bien: r.bien, periode, date: v.date || null, classe: c, sens, libelle: v.libelle_imprime, montant: v.montant });
    }
  }
  /** @type {Record<string, Record<string, number>>} */ const totaux = {};
  for (const l of lignes) { const t = totaux[l.classe] || (totaux[l.classe] = {}); t[l.sens] = (t[l.sens] || 0) + l.montant; }
  const contenu = {
    regle: 'compte rendu de gérant : exercice = période AAAA-MM du nom du fichier ; classe = dernier titre imprimé qui correspond à une section de la config (ou « solde » / exclu selon le libellé) ; sens = titre de la colonne imprimée (config) ; un même PDF compté une fois',
    version_code: VERSION_GERANT, source: source.id, config: { faits: r }, docs: tries.map((d) => ({ doc: d.doc, id: d.id, modifie: d.modifie })),
    lignes, totaux, a_prouver: aProuver, hors_section: horsSection, sans_sens: sansSens, exclus, hors_exercice: horsExercice
  };
  const jeu = /** @type {[string, any]} */ ([cleJeu(source.id, an, contenu), contenu]);
  const fin = /** @type {[string, any]} */ ([cleFin(source.id, an, maintenant), { jeu: jeu[0], version_code: VERSION_GERANT, lignes: lignes.length }]);
  return { jeu, fin };
}
