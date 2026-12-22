// Lot FCI-B2-3-3a-2 puis -4 et -6 (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B2-3-3.md v2, relu « pro ») : rapport spécial sur les
// conventions réglementées d'une société liée (rapport du président ou de la gérance, seul ou dans le document d'AG), lu une fois et
// rangé en FAITS (api/_faits.js). Valeurs IMPRIMÉES, rien de déduit :
//   « denomination » : EN-TÊTE seulement = 1re ligne non vide (hors « Docusign Envelope ID »), suivie d'une ligne de forme juridique
//   (liste fermée FORMES) puis d'une ligne « au capital de … » ; sinon non lue (jamais une ligne du corps du texte) ;
//   « solde » : chaque PHRASE ENTIÈRE (texte remis à plat, coupé aux « . » et « ; ») au format PHRASE ; titulaire, sens et montant
//   gardés tels quels, aucun nom en code ni en config.
// Contrôles (tout échec = document « à prouver ») : dénomination lue ; au moins une phrase ; chaque « est titulaire d'un compte
// courant d'associé » ou « présentant un solde » est lue entière au format PHRASE (relectures 1 et 2, GRAVE : solde d'un tiers) ;
// toutes les phrases datées de la même année.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait } from '../../api/_faits.js';

const req = createRequire(import.meta.url);
export const VERSION_CONVENTIONS = req('../../config/lecteurs.json').rapportconventions;
const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
/** formes juridiques imprimées sous la dénomination (liste fermée, ligne entière) */
export const FORMES = /^(soci[ée]t[ée] civile immobili[èe]re|soci[ée]t[ée] civile|soci[ée]t[ée] par actions simplifi[ée]e(?: unipersonnelle)?|soci[ée]t[ée] [àa] responsabilit[ée] limit[ée]e(?: unipersonnelle)?|entreprise unipersonnelle [àa] responsabilit[ée] limit[ée]e|soci[ée]t[ée] anonyme)$/i;
const M = '\\d{1,3}(?:[\\u0020\\u00a0\\u202f]\\d{3})*,\\d\\d';
const F = '(?:soci[ée]t[ée]|SARLU|SARL|EURL|SASU|SAS|SCI|SC)';
/** phrase ENTIÈRE (de son début à son point) : « [- ][Avec <associé>, associé(e)|actionnaire ]<associé> est titulaire d'un compte courant
 * d'associé [non rémunéré | rémunéré au taux de X%], présentant un solde créditeur|débiteur [de] <M> euros[ au 31 décembre AAAA]. » ;
 * <associé> = « La <forme> <nom> » ou « Monsieur|Madame <nom> » (lot B2-3-3a-6 : associé personne physique ; phrase sans date = lue, sans
 * solde retenu). Relectures du lot B2-3-3a-2, GRAVE : jamais une recherche dans le texte, toujours la phrase complète. */
const NOM = '[^,;.\\n]{1,80}';
/** un nom d'associé ne contient jamais un autre associé (relecture 1 du lot B2-3-3a-6, GRAVE : « Monsieur X <saut> La SARLU Y » ou
 * « Madame X pour la SARLU Y ») : forme juridique, civilité, article « La/la » en minuscules ou liaison « et / pour » = hors format */
const MELANGE = /\b(?:soci[ée]t[ée]|SARLU|SARL|EURL|SASU|SAS|SCI|SC|Monsieur|Madame|La|la|et|pour)\b/;
const PHRASE = new RegExp(`^(?:- )?(?:Avec (?:la ${F} (?<s1>${NOM})|(?<p1>(?:Monsieur|Madame) ${NOM})), (?:associ[ée]e?|actionnaire) )?(?:La ${F} (?<s>${NOM}?)|(?<p>(?:Monsieur|Madame) ${NOM}?)) est titulaire d['’]un compte courant d['’]associ[ée](?: non r[ée]mun[ée]r[ée]| r[ée]mun[ée]r[ée] au taux de \\d{1,2}(?:,\\d{1,3})? ?%)?, pr[ée]sentant un solde (?<sens>cr[ée]diteur|d[ée]biteur) (?:de )?(?<m>MONTANT) euros(?: au 31 d[ée]cembre (?<an>\\d{4}))?\\.$`
  // blanc entre deux mots = espace OU saut de ligne (phrase coupée sur deux lignes) ; dans le montant : espace seulement (relecture 2 du
  // lot B2-3-3a-2, GRAVE : un numéro de page entre « de » et le montant ne devient jamais un groupe de milliers)
  .replace(/ /g, '\\s').replace('MONTANT', M));
/** une phrase qui parle d'un solde de compte courant : elle doit être lue entière, sinon le document est à prouver */
const SUJET = /comptes? courants? d['’]associ|compte[- ]courant\b|pr[ée]sentant un solde|solde (?:cr[ée]diteur|d[ée]biteur)|\ble solde d[eu]\b/i;
const cts = (/** @type {string} */ s) => { const m = /^([\d \u00a0\u202f]+),(\d\d)$/.exec(s.trim()); return m ? Number(m[1].replace(/[ \u00a0\u202f]/g, '')) * 100 + Number(m[2]) : NaN; };

/** @param {string} texte */
export function lireRapportConventions(texte) {
  /** @type {string[]} */ const aProuver = [];
  const t = String(texte || '');
  const lignes = t.split(/\r?\n|\f/).map((l) => l.trim());
  /** @type {{ texte: string, pos: number } | null} */ let denomination = null;
  let pos = 0;
  const debuts = lignes.map((l) => { const p = pos; pos += l.length + 1; return p; });
  const tete = lignes.map((l, i) => i).filter((i) => lignes[i] && !/^docusign envelope id/i.test(lignes[i])).slice(0, 3);
  if (tete.length === 3 && FORMES.test(lignes[tete[1]]) && /^au capital de\b/i.test(lignes[tete[2]])) denomination = { texte: lignes[tete[0]].replace(/\s+/g, ' '), pos: debuts[tete[0]] };
  if (!denomination) aProuver.push('dénomination de la société émettrice non lue (en-tête : dénomination, forme juridique, capital)');
  // texte remis à plat SANS perdre les sauts de ligne : blancs d'une ligne = une espace, blancs contenant un saut de ligne ou de page = un
  // seul « \n » ; mentions de signature électronique retirées ; découpé en phrases (« . » ou « ; » suivi d'un blanc, « : » suivi d'une puce)
  const plat = t.replace(/Docusign Envelope ID: \S+/gi, ' ').replace(/[^\S\r\n\f\u00a0\u202f]*[\r\n\f]\s*/g, '\n').replace(/[^\S\n\u00a0\u202f]+/g, ' ');
  /** @type {{ titulaire: string, sens: string, montant: number, annee: string, pos: number }[]} */ const soldes = [];
  /** @type {string[]} */ const titulaires = [];
  let horsFormat = 0, sansDate = 0, at = 0;
  for (const ph of plat.split(/(?<=[.;])\s|(?<=:)\s(?=-\s)/)) {
    const p = at; at += ph.length + 1;
    if (!SUJET.test(ph.replace(/\s+/g, ' '))) continue;
    const m = PHRASE.exec(ph.trim()), g = m && /** @type {Record<string, string | undefined>} */ (m.groups);
    const nom = (/** @type {string | undefined} */ x) => String(x || '').replace(/\s+/g, ' ').trim();
    if (!m || !g) { horsFormat++; continue; }
    const tit = nom(g.s || g.p), avec = g.s1 !== undefined || g.p1 !== undefined ? nom(g.s1 || g.p1) : null;
    // seul le 1er mot peut être une civilité ou une forme juridique (« SC X » est un nom de société imprimé)
    if (MELANGE.test(tit.replace(/^(?:Monsieur|Madame|SARLU|SARL|EURL|SASU|SAS|SCI|SC) /, ''))) { horsFormat++; continue; }
    // « Avec X » doit nommer le même associé, de la même façon (société ↔ société, personne ↔ personne)
    if (avec !== null && (avec !== tit || (g.s1 === undefined) !== (g.s === undefined))) { horsFormat++; continue; }
    titulaires.push(tit.toUpperCase());
    if (!g.an) { sansDate++; continue; }
    soldes.push({ titulaire: tit, sens: /^cr/i.test(String(g.sens)) ? 'crediteur' : 'debiteur', montant: cts(String(g.m)), annee: g.an, pos: p });
  }
  if (new Set(titulaires).size !== titulaires.length) aProuver.push('plusieurs phrases de solde pour un même titulaire');
  if (!soldes.length) aProuver.push('format non lu (aucune phrase de solde de compte courant d\'associé)');
  if (horsFormat) aProuver.push('phrase de compte courant non lue en entier (hors format : solde, sens, date ou titulaire)');
  if (soldes.some((s) => !Number.isInteger(s.montant))) aProuver.push('montant de solde illisible');
  const annees = new Set(soldes.map((s) => s.annee));
  if (annees.size > 1) aProuver.push('soldes datés de plusieurs années');
  return { aProuver: [...new Set(aProuver)], denomination, sansDate, soldes: soldes.filter((s) => Number.isInteger(s.montant)), annee: annees.size === 1 ? [...annees][0] : null };
}

/**
 * Doc + faits. @param {{ texte: string, octetsSha: string, nom: string, id: string, modifie?: string | null, origine?: 'texte'|'ocr' }} f
 * @returns {{ doc: [string, any], faits: [string, any][], aProuver: string[] }}
 */
export function faitsRapportConventions(f) {
  if (!/^[0-9a-f]{64}$/.test(String(f.octetsSha))) throw new Error('rapport des conventions : empreinte du PDF invalide');
  const texte = String(f.texte || ''), texteSha = sha(texte), lu = lireRapportConventions(texte);
  /** @type {[string, any][]} */ const faits = [];
  const fait = (/** @type {number} */ p, /** @type {Record<string, any>} */ v) => faits.push([cleFait({ type: 'rapport-conventions', sha: f.octetsSha, position: p, version: VERSION_CONVENTIONS }), { ...v, texte_sha: texteSha }]);
  // positions : dénomination = début de sa ligne dans le texte ; phrase = rang dans le texte remis à plat + longueur du texte (jamais la même)
  if (lu.denomination) fait(lu.denomination.pos, { libelle_imprime: lu.denomination.texte, champs: { etiquette: 'denomination' } });
  for (const s of lu.soldes) fait(texte.length + 1 + s.pos, { libelle_imprime: s.titulaire, montant: s.montant, periode_imprimee: `31/12/${s.annee}`, champs: { etiquette: 'solde', sens: s.sens } });
  const doc = /** @type {[string, any]} */ ([cleDoc(f.octetsSha, VERSION_CONVENTIONS), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: (texte.match(/\f/g) || []).length + 1, origine: f.origine === 'ocr' ? 'ocr' : 'texte', version_code: VERSION_CONVENTIONS, texte_sha: texteSha }]);
  return { doc, faits, aProuver: lu.aProuver };
}

/**
 * Lecture tirée des faits : dénomination, année, soldes (titulaire, sens, montant).
 * @param {[string, any][]} faits
 * @returns {{ du: string | null, au: string | null, denomination: string | null, annee: string | null, soldes: { cle: string, titulaire: string, sens: string, montant: number }[] }}
 */
export function lectureConventions(faits) {
  const d = faits.find(([, v]) => v.champs && v.champs.etiquette === 'denomination');
  const s = faits.filter(([, v]) => v.champs && v.champs.etiquette === 'solde');
  const annees = new Set(s.map(([, v]) => String(v.periode_imprimee).slice(6)));
  const annee = annees.size === 1 ? [...annees][0] : null;
  return { du: annee ? `${annee}-01-01` : null, au: annee ? `${annee}-12-31` : null, denomination: d ? String(d[1].libelle_imprime) : null, annee,
    soldes: s.map(([k, v]) => ({ cle: k, titulaire: String(v.libelle_imprime), sens: v.champs.sens, montant: v.montant })) };
}
