// Lot FCI-34-portefeuille-1 (28/12/2026, fiche docs/lancements/LOT-FCI-34-portefeuille-1.json, avis avant code « pro ») : relevé de
// portefeuille titres de la banque du compte-titres, lu une fois et rangé en FAITS (api/_faits.js) par le module « lire puis ranger »
// (api/_compta_faits_documents.js, lecteur releve-portefeuille-ca). Texte « pdftotext -layout » seulement : un texte issu d'OCR est à
// prouver (jamais lu). Valeurs IMPRIMÉES seulement :
//   - date d'arrêté « Votre position arrêtée au jj/mm/aaaa » (une seule, vraie date) ;
//   - type de contrat : le mot qui suit « COMPTE » sur la ligne « COMPTE <type> n° … » (une seule) ; le n° est contrôlé (chiffres seuls)
//     mais JAMAIS gardé, ni son empreinte (décision du 29/12/2026 : une empreinte sans sel d'un n° de 11 chiffres se retrouve en essayant
//     toutes les valeurs ; aucun réglage privé n'atteint le robot du journal) ;
//   - titulaire : la ligne juste au-dessus du titre « RELEVE DE PORTEFEUILLE », dans la colonne de droite (blancs en tête), seule sur
//     sa ligne ; gardé tel qu'imprimé (dénomination), comparé par le journal au nom de l'entité déjà en config (avis de règle du
//     28/12/2026, M1 : rattachement par des valeurs lues, jamais par le seul nom du fichier) ;
//   - position vide : la phrase exacte « Pas de ligne pour ce contrat » une fois ET la ligne « TOTAUX 0,00 0,00 0,00 » une fois.
// Toute autre ligne entre la ligne du contrat et les totaux = « ligne de position non lue (format jamais vu) » : aucun relevé non vide
// n'a été vu, son format n'est pas deviné. « Page 1 sur 1 » exigée (une seule mention de page). Adresse du titulaire : jamais gardée.
// Tout échec = document « à prouver », aucun fait de position (jamais « vide » par défaut).
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait } from '../../api/_faits.js';

const req = createRequire(import.meta.url);
export const VERSION_PORTEFEUILLE = req('../../config/lecteurs.json').releveportefeuille;
const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
export const TITRE_PORTEFEUILLE = 'RELEVE DE PORTEFEUILLE';
export const PHRASE_VIDE = 'Pas de ligne pour ce contrat';
export const RAISONS_PORTEFEUILLE = {
  format: `format non lu (titre « ${TITRE_PORTEFEUILLE} » absent ou répété)`,
  ocr: 'texte issu d\'OCR : relevé de portefeuille non lu (texte du PDF exigé)',
  date: 'date d\'arrêté « Votre position arrêtée au … » absente, répétée ou impossible',
  contrat: 'ligne du contrat « COMPTE <type> n° » absente ou répétée',
  numero: 'n° du compte illisible sur la ligne du contrat (chiffres seuls attendus)',
  titulaire: `titulaire illisible (ligne seule de la colonne de droite juste au-dessus du titre « ${TITRE_PORTEFEUILLE} » attendue)`,
  vide: `phrase d'absence de ligne « ${PHRASE_VIDE} » absente ou répétée`,
  totaux: 'ligne des totaux à zéro « TOTAUX 0,00 0,00 0,00 » absente, répétée ou non nulle',
  ligne: 'ligne de position non lue (format jamais vu)',
  pages: 'pages : « Page 1 sur 1 » attendue (autres pages non reçues ou mention absente)'
};

/** jj/mm/aaaa → AAAA-MM-JJ si vraie date, sinon null @param {string} d */
const iso = (d) => {
  const m = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(d); if (!m) return null;
  const x = `${m[3]}-${m[2]}-${m[1]}`, t = Date.parse(`${x}T12:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === x ? x : null;
};

/**
 * Exercice dont la clôture précède (ou est) la date d'arrêté : arrêté au 31/12/N = N ; arrêté du 01/01/N+1 au 30/12/N+1 = N.
 * Le délai accepté après la clôture est jugé par le journal (réglage od.inventaire.titres.cloture.delai_jours), jamais ici.
 * @param {string | null | undefined} arrete AAAA-MM-JJ @returns {string | null}
 */
export const exerciceDeArrete = (arrete) => (typeof arrete === 'string' && /^\d{4}-\d\d-\d\d$/.test(arrete) ? String(Number(arrete.slice(0, 4)) - (arrete.slice(5) === '12-31' ? 0 : 1)) : null);

/**
 * @param {string} texte @param {'texte'|'ocr'} [origine]
 * @returns {{ aProuver: string[], arrete: string | null, contrat: string | null, titulaire: string | null, position: 'vide' | null, arretePos: number | null, contratPos: number | null, videPos: number | null }}
 */
export function lireRelevePortefeuille(texte, origine = 'texte') {
  const t = String(texte || '');
  /** @type {string[]} */ const aProuver = [];
  const rien = { arrete: null, contrat: null, titulaire: null, position: /** @type {null} */ (null), arretePos: null, contratPos: null, videPos: null };
  if (origine === 'ocr') return { aProuver: [RAISONS_PORTEFEUILLE.ocr], ...rien };
  if (t.split(TITRE_PORTEFEUILLE).length - 1 !== 1) return { aProuver: [RAISONS_PORTEFEUILLE.format], ...rien };
  const dates = [...t.matchAll(/Votre position arr[êe]t[ée]e au (\d\d\/\d\d\/\d{4})/g)];
  const arrete = dates.length === 1 ? iso(dates[0][1]) : null;
  if (!arrete) aProuver.push(RAISONS_PORTEFEUILLE.date);
  const lignes = t.split('\n'), debuts = [];
  let p = 0; for (const l of lignes) { debuts.push(p); p += l.length + 1; }
  const iContrat = lignes.map((l, i) => (/^\s*COMPTE\s+\S/.test(l) ? i : -1)).filter((i) => i >= 0);
  const mContrat = iContrat.length === 1 ? /^\s*COMPTE\s+([A-Z][A-Z0-9]*)\s+n[°o]/.exec(lignes[iContrat[0]]) : null;
  if (!mContrat) aProuver.push(RAISONS_PORTEFEUILLE.contrat);
  const mNumero = mContrat ? /^\s*COMPTE\s+[A-Z][A-Z0-9]*\s+n[°o]\s*(\d(?:[\d ]*\d)?)\s*$/.exec(lignes[iContrat[0]]) : null;
  if (mContrat && !mNumero) aProuver.push(RAISONS_PORTEFEUILLE.numero);
  // titulaire : ligne juste au-dessus du titre (une seule ligne de titre, vérifié plus haut), blancs en tête (colonne de droite), texte seul
  const iTitre = lignes.findIndex((l) => l.includes(TITRE_PORTEFEUILLE));
  const lTit = iTitre > 0 ? lignes[iTitre - 1] : '';
  const titulaire = /^\s{2,}\S/.test(lTit) && !/\S\s{2,}\S/.test(lTit.trim()) ? lTit.trim() : null;
  if (!titulaire) aProuver.push(RAISONS_PORTEFEUILLE.titulaire);
  const iVide = lignes.map((l, i) => (l.trim() === PHRASE_VIDE ? i : -1)).filter((i) => i >= 0);
  if (iVide.length !== 1 || t.split(PHRASE_VIDE).length - 1 !== 1) aProuver.push(RAISONS_PORTEFEUILLE.vide);
  const iTot = lignes.map((l, i) => (/^\s*TOTAUX\b/.test(l) ? i : -1)).filter((i) => i >= 0);
  const totOk = iTot.length === 1 && /^\s*TOTAUX\s+0,00\s+0,00\s+0,00\s*$/.test(lignes[iTot[0]]);
  if (!totOk) aProuver.push(RAISONS_PORTEFEUILLE.totaux);
  // toute ligne non vide entre le contrat et les totaux, autre que la phrase d'absence de ligne : position non lue
  if (iContrat.length === 1 && iTot.length === 1) for (let i = iContrat[0] + 1; i < iTot[0]; i++) if (lignes[i].trim() && lignes[i].trim() !== PHRASE_VIDE) { aProuver.push(RAISONS_PORTEFEUILLE.ligne); break; }
  if (iTot.length >= 1) for (let i = iTot[iTot.length - 1] + 1; i < lignes.length; i++) if (lignes[i].trim() && !/^\s*Page \d+ sur \d+\s*$/.test(lignes[i]) && lignes[i].trim() !== '\f') { aProuver.push(RAISONS_PORTEFEUILLE.ligne); break; }
  const pages = [...t.matchAll(/Page (\d+) sur (\d+)/g)];
  if (pages.length !== 1 || pages[0][1] !== '1' || pages[0][2] !== '1' || (t.match(/\f/g) || []).length > 1) aProuver.push(RAISONS_PORTEFEUILLE.pages);
  const r = [...new Set(aProuver)];
  return { aProuver: r, arrete, contrat: mContrat ? mContrat[1] : null, titulaire, position: r.length ? null : 'vide',
    arretePos: arrete ? /** @type {number} */ (dates[0].index) : null, contratPos: mContrat ? debuts[iContrat[0]] : null, videPos: iVide.length === 1 ? debuts[iVide[0]] : null };
}

/**
 * Doc + faits. @param {{ texte: string, octetsSha: string, nom: string, id: string, modifie?: string | null, origine?: 'texte'|'ocr' }} f
 * @returns {{ doc: [string, any], faits: [string, any][], aProuver: string[] }}
 */
export function faitsRelevePortefeuille(f) {
  if (!/^[0-9a-f]{64}$/.test(String(f.octetsSha))) throw new Error('relevé de portefeuille : empreinte du PDF invalide');
  const texte = String(f.texte || ''), texteSha = sha(texte), origine = f.origine === 'ocr' ? 'ocr' : 'texte', lu = lireRelevePortefeuille(texte, origine);
  /** @type {[string, any][]} */ const faits = [];
  const fait = (/** @type {number} */ pos, /** @type {Record<string, any>} */ v) => faits.push([cleFait({ type: 'releve-portefeuille', sha: f.octetsSha, position: pos, version: VERSION_PORTEFEUILLE }), { ...v, texte_sha: texteSha }]);
  if (lu.arrete && lu.arretePos !== null) fait(lu.arretePos, { periode_imprimee: lu.arrete, champs: { etiquette: 'arrete' } });
  if (lu.contrat && lu.contratPos !== null) fait(lu.contratPos, { libelle_imprime: lu.contrat, champs: { etiquette: 'contrat', ...(lu.titulaire ? { titulaire: lu.titulaire } : {}) } });
  // fait de position seulement si TOUS les contrôles passent
  if (lu.position === 'vide' && lu.videPos !== null) fait(lu.videPos, { libelle_imprime: PHRASE_VIDE, montant: 0, champs: { etiquette: 'position', position: 'vide' } });
  const doc = /** @type {[string, any]} */ ([cleDoc(f.octetsSha, VERSION_PORTEFEUILLE), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: (texte.match(/\f/g) || []).length || 1, origine, version_code: VERSION_PORTEFEUILLE, texte_sha: texteSha }]);
  return { doc, faits, aProuver: lu.aProuver };
}

/**
 * Lecture tirée des faits (sans relire le PDF). @param {[string, any][]} faits
 * @returns {{ arrete: string | null, du: string | null, au: string | null, contrat: string | null, titulaire: string | null, position: 'vide' | null }}
 */
export function lecturePortefeuille(faits) {
  const de = (/** @type {string} */ e) => faits.filter(([, v]) => v.champs && v.champs.etiquette === e);
  const a = de('arrete'), c = de('contrat'), p = de('position');
  const arrete = a.length === 1 && /^\d{4}-\d\d-\d\d$/.test(String(a[0][1].periode_imprimee)) ? String(a[0][1].periode_imprimee) : null;
  return { arrete, du: arrete, au: arrete, contrat: c.length === 1 ? String(c[0][1].libelle_imprime) : null,
    titulaire: c.length === 1 && typeof c[0][1].champs.titulaire === 'string' && c[0][1].champs.titulaire.trim() ? c[0][1].champs.titulaire : null, position: p.length === 1 && p[0][1].champs.position === 'vide' ? 'vide' : null };
}
