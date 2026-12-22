// Lot C2-2c7 (22/12/2026, plan /mnt/project-files/refaire-zero/chelsy/plan-c2-2c7.md) : avenant d'une convention de loyer (bureau mis
// à disposition par une personne à l'entité), lu une fois et rangé en FAITS (api/_faits.js). Texte « pdftotext -layout » ou OCR
// (scan) envoyé par le robot « Journal de banque ». Valeurs IMPRIMÉES seulement :
//   « parties »  : référence de la convention (C + I ou 1 lu par l'OCR + 6 chiffres), bénéficiaire (« La Société « X » »),
//                  prêteur (« Monsieur Prénom NOM, » avant « PRETEUR ») ;
//   « loyer »    : « loyer mensuel … fixé à N € » (montant entier ou à 2 décimales) ;
//   « effet »    : « A partir du jj <mois en lettres> aaaa » (l'OCR lit parfois « A partie ») ;
//   « signe »    : « Fait à …, le jj/mm/aa(aa) ».
// Contrôles (tout échec = document « à prouver ») : « AVENANT » imprimé ; chaque valeur lue UNE seule fois ; référence et
// bénéficiaire = ceux de l'entrée de config (comparés sans casse ni accents) ; empreinte du PDF parmi celles vues signées
// (config › signes : la signature ne se lit pas par programme, elle est vue à l'image et notée avec sa date).
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait } from '../../api/_faits.js';

const req = createRequire(import.meta.url);
export const VERSION_CONVENTION_LOYER = req('../../config/lecteurs.json').conventionloyer;
const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
/** minuscules sans accents, espaces simples */
export const net = (/** @type {string} */ s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();

/** @param {string} texte @param {{ reference?: string, beneficiaire?: string, signes?: string[] } | null} [cfg] @param {string} [octetsSha] */
export function lireConventionLoyer(texte, cfg = null, octetsSha = '') {
  /** @type {string[]} */ const aProuver = [];
  const t = String(texte || '');
  if (!/\bAVENANT\b/.test(t)) return { aProuver: ['format non lu (« AVENANT » absent)'], reference: null, beneficiaire: null, preteur: null, mensuel: null, effet: null, signe: null, pos: {} };
  const une = (/** @type {RegExp} */ re, /** @type {string} */ quoi) => { const m = [...t.matchAll(re)]; if (m.length !== 1) { aProuver.push(`${quoi} non lu une seule fois`); return null; } return m[0]; };
  const r = une(/(?<![A-Za-z0-9])C[I1l](\d{6})(?!\d)/g, 'référence de la convention');
  const b = une(/La Soci[ée]t[ée]\s+[«"]\s*([^»"\n]+?)\s*[»"]/g, 'bénéficiaire');
  const p = /PRETEUR/.test(t) ? une(/Monsieur\s+([A-Za-zÀ-ÿ'-]+\s+[A-ZÀ-Ý'-]{2,})\s*,/g, 'prêteur') : (aProuver.push('prêteur non lu une seule fois'), null);
  const l = une(/loyer mensuel[^\n€]*?fix[ée] [àa]\s+(\d{1,3}(?:[ \u00a0]\d{3})*(?:,\d\d)?)\s*€/g, 'loyer mensuel');
  const e = une(/A parti[re] du (\d{1,2}) ([a-zéèûô]+) (\d{4})/gi, 'date d\'effet');
  const s = une(/Fait [àa] [^\n,]+,\s*[Ll]e (\d\d)\/(\d\d)\/(\d\d(?:\d\d)?)\b/g, 'date de signature');
  const reference = r ? `CI${r[1]}` : null;
  const mensuel = l ? (String(l[1]).includes(',') ? Number(String(l[1]).replace(/[ \u00a0,]/g, '')) : Number(String(l[1]).replace(/[ \u00a0]/g, '')) * 100) : null;
  const mi = e ? MOIS.indexOf(net(e[2])) : -1;
  if (e && mi < 0) aProuver.push('mois de la date d\'effet illisible');
  const effet = e && mi >= 0 ? `${e[3]}-${String(mi + 1).padStart(2, '0')}-${String(e[1]).padStart(2, '0')}` : null;
  const signe = s ? `${s[3].length === 2 ? `20${s[3]}` : s[3]}-${s[2]}-${s[1]}` : null;
  if (cfg && reference && net(reference) !== net(String(cfg.reference || ''))) aProuver.push('référence différente de celle de l\'entrée');
  if (cfg && b && net(b[1]) !== net(String(cfg.beneficiaire || ''))) aProuver.push('bénéficiaire différent de l\'entité de l\'entrée');
  if (cfg && !(Array.isArray(cfg.signes) && cfg.signes.includes(String(octetsSha)))) aProuver.push('signature non vue pour ce PDF (empreinte absente de la config)');
  const pos = (/** @type {RegExpMatchArray | null} */ m) => (m ? /** @type {number} */ (m.index) : 0);
  return { aProuver: [...new Set(aProuver)], reference, beneficiaire: b ? b[1].trim() : null, preteur: p ? p[1].trim() : null, mensuel, effet, signe, pos: { loyer: pos(l), effet: pos(e), signe: pos(s), parties: pos(r) } };
}

/**
 * Doc + faits. @param {{ texte: string, octetsSha: string, nom: string, id: string, modifie?: string | null, origine?: 'texte'|'ocr', cfg?: any }} f
 * @returns {{ doc: [string, any], faits: [string, any][], aProuver: string[] }}
 */
export function faitsConventionLoyer(f) {
  if (!/^[0-9a-f]{64}$/.test(String(f.octetsSha))) throw new Error('convention de loyer : empreinte du PDF invalide');
  const texte = String(f.texte || ''), texteSha = sha(texte), lu = lireConventionLoyer(texte, f.cfg || null, f.octetsSha);
  /** @type {[string, any][]} */ const faits = [];
  const fait = (/** @type {number} */ pos, /** @type {Record<string, any>} */ v) => faits.push([cleFait({ type: 'convention-loyer', sha: f.octetsSha, position: pos, version: VERSION_CONVENTION_LOYER }), { ...v, texte_sha: texteSha }]);
  if (lu.reference || lu.beneficiaire || lu.preteur) fait(lu.pos.parties, { champs: { etiquette: 'parties', reference: lu.reference, beneficiaire: lu.beneficiaire, preteur: lu.preteur } });
  if (lu.mensuel !== null) fait(lu.pos.loyer, { montant: lu.mensuel, champs: { etiquette: 'loyer' } });
  if (lu.effet) fait(lu.pos.effet + 1, { date: lu.effet, champs: { etiquette: 'effet' } });
  if (lu.signe) fait(lu.pos.signe + 2, { date: lu.signe, champs: { etiquette: 'signe' } });
  const doc = /** @type {[string, any]} */ ([cleDoc(f.octetsSha, VERSION_CONVENTION_LOYER), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: (texte.match(/\f/g) || []).length + 1, origine: f.origine === 'ocr' ? 'ocr' : 'texte', version_code: VERSION_CONVENTION_LOYER, texte_sha: texteSha }]);
  return { doc, faits, aProuver: lu.aProuver };
}

/**
 * Lecture tirée des faits : loyer mensuel, date d'effet (= du), date de signature, parties ; au = null (contrat sans fin imprimée).
 * @param {[string, any][]} faits
 */
export function lectureConventionLoyer(faits) {
  const de = (/** @type {string} */ k) => faits.find(([, v]) => v.champs && v.champs.etiquette === k);
  const p = de('parties'), l = de('loyer'), e = de('effet'), s = de('signe');
  return { du: e ? e[1].date : null, au: null, effet: e ? e[1].date : null, signe: s ? s[1].date : null, mensuel: l ? l[1].montant : null,
    reference: p ? p[1].champs.reference : null, beneficiaire: p ? p[1].champs.beneficiaire : null, preteur: p ? p[1].champs.preteur : null };
}
