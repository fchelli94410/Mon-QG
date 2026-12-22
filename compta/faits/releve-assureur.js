// Lot FCI-31e-1 (21/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-31e.md v3) : relevé annuel de situation ou attestation
// de versements d'un contrat d'assurance (retraite, prévoyance), lu une fois et rangé en FAITS (api/_faits.js). Valeurs IMPRIMÉES :
//   « contrat » : n° imprimé (2 lettres + 12 chiffres, avec ou sans espace ; répété en pied de page) ;
//   « total » : total des versements de l'année (« TOTAL DES VERSEMENTS BRUTS EFFECTUÉS EN AAAA S'ÉLÈVE À … € », ou attestation
//   « période du 01/01/AAAA au 31/12/AAAA » + « TOTAL … euros ») ;
//   « versement » : chaque versement daté (« VERSEMENT [TOTAL] jj/mm/aaaa … € », ou « jj/mm/aaaa … euros »), JAMAIS dédoublonné.
// Contrôles (tout échec = document « à prouver ») : un seul n° de contrat distinct ; total lu une seule fois ; au moins un
// versement ; versements tous datés de l'année imprimée ; somme des versements = total au centime.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait } from '../../api/_faits.js';

const req = createRequire(import.meta.url);
export const VERSION_ASSUREUR = req('../../config/lecteurs.json').releveassureur;
const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
const M = '\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3})*[.,]\\d\\d';
const D = '\\d\\d\\/\\d\\d\\/\\d{4}';
/** n° de contrat imprimé : 2 lettres majuscules + 12 chiffres (espace permis), ni lettre/chiffre avant, ni chiffre après */
export const MOTIF_CONTRAT = '(?<![A-Za-z0-9])([A-Z]{2}) ?(\\d{12})(?!\\d)';
/** n° de contrat dans un libellé de banque : collé à des lettres permis, jamais précédé d'un chiffre ; la suite est jugée par l'appelant */
export const MOTIF_CONTRAT_LIBELLE = '(?<![0-9])([A-Z]{2}) ?(\\d{12})';
const iso = (/** @type {string} */ d) => { const m = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(d); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };
/** montant imprimé (espaces des milliers, virgule ou point décimal, 2 décimales) → centimes entiers */
const cts = (/** @type {string} */ s) => { const m = /^([\d \u00a0\u202f]+)[.,](\d\d)$/.exec(s.trim()); return m ? Number(m[1].replace(/[ \u00a0\u202f]/g, '')) * 100 + Number(m[2]) : NaN; };

/** @param {string} texte */
export function lireReleveAssureur(texte) {
  /** @type {string[]} */ const aProuver = [];
  const t = String(texte || '');
  const numeros = new Set([...t.matchAll(new RegExp(MOTIF_CONTRAT, 'g'))].map((m) => m[1] + m[2]));
  const ra = [...t.matchAll(new RegExp(`TOTAL DES VERSEMENTS BRUTS\\**\\s+EFFECTU[ÉE]S EN\\s+(\\d{4})\\s+S.[ÉE]L[ÈE]VE [ÀA]\\s+(${M})\\s*€`, 'g'))];
  const per = [...t.matchAll(new RegExp(`p[ée]riode du 01\\/01\\/(\\d{4}) au 31\\/12\\/(\\d{4})`, 'g'))];
  const tb = [...t.matchAll(new RegExp(`^[ \\t]*TOTAL[ \\t]+(${M})[ \\t]+euros[ \\t]*$`, 'gm'))];
  if (!ra.length && !per.length && /ATTESTATION DE PAIEMENT DE COTISATION/.test(t)) return { ...lirePaiement(t), nature: null, naturePos: null };
  // lot FCI-B3-33-1c : type du contrat imprimé (« contrat de retraite » / « contrat de prévoyance ») ; les deux ou aucun = inconnu
  const types = [...t.matchAll(/contrat\s+de\s+(retraite|pr[ée]voyance)\b/gi)];
  const ns = new Set(types.map((m) => (/^retraite$/i.test(m[1]) ? 'retraite' : 'prevoyance')));
  const nature = ns.size === 1 ? [...ns][0] : null, naturePos = nature ? /** @type {number} */ (types[0].index) : null;
  if (!numeros.size || (!ra.length && !per.length)) return { aProuver: ['format non lu (n° de contrat ou total des versements de l\'année absent)'], contrat: null, annee: null, total: null, versements: [], nature: null, naturePos: null };
  if (numeros.size !== 1) aProuver.push('plusieurs n° de contrat imprimés');
  /** @type {{ montant: number, pos: number } | null} */ let total = null;
  /** @type {string | null} */ let annee = null;
  let forme = null;
  if (ra.length === 1 && !per.length) { forme = 'releve'; annee = ra[0][1]; total = { montant: cts(ra[0][2]), pos: /** @type {number} */ (ra[0].index) + ra[0][0].lastIndexOf(ra[0][2]) }; }
  else if (!ra.length && per.length === 1 && per[0][1] === per[0][2] && tb.length === 1) { forme = 'attestation'; annee = per[0][1]; total = { montant: cts(tb[0][1]), pos: /** @type {number} */ (tb[0].index) + tb[0][0].lastIndexOf(tb[0][1]) }; }
  else aProuver.push('total des versements non lu une seule fois');
  const re = forme === 'attestation' ? new RegExp(`^[ \\t]*(${D})[ \\t]+(${M})[ \\t]+euros[ \\t]*$`, 'gm') : new RegExp(`VERSEMENT(?: TOTAL)?[ \\t]+(${D})[ \\t]+(${M})[ \\t]*€`, 'g');
  const versements = forme ? [...t.matchAll(re)].map((m) => ({ date: iso(m[1]), montant: cts(m[2]), pos: /** @type {number} */ (m.index) + m[0].lastIndexOf(m[2]) })) : [];
  if (forme && !versements.length) aProuver.push('aucun versement daté lu');
  if (versements.some((v) => !v.date || !annee || !v.date.startsWith(`${annee}-`))) aProuver.push('versement daté hors de l\'année imprimée');
  if (total && versements.length && versements.reduce((s, v) => s + v.montant, 0) !== total.montant) aProuver.push('somme des versements différente du total imprimé');
  return { aProuver: [...new Set(aProuver)], contrat: numeros.size === 1 ? [...numeros][0] : null, annee, total, versements, nature, naturePos };
}

/**
 * Lot FCI-B3-78a5a : 3e forme, « ATTESTATION DE PAIEMENT DE COTISATION » (assureur santé, aucune forme v1 vue).
 * n° d'adhésion = ligne non vide IMMÉDIATEMENT après la ligne « Adhésion », faite de 12 à 20 chiffres (borne basse : le libellé de banque colle d’autres chiffres après le n°) ; un seul n° distinct.
 * total = ligne « Total de(s) cotisation(s) … : M € » lue une seule fois ; versements = lignes entières « jj/mm/aaaa M € »
 * (la date imprimée est la date d'EFFET de la cotisation, pas celle du paiement) ; année = année commune de toutes ces dates.
 * @param {string} t
 */
function lirePaiement(t) {
  /** @type {string[]} */ const aProuver = [];
  const lignes = t.split(/\r?\n/);
  const numeros = new Set();
  for (let i = 0; i < lignes.length; i++) {
    if (!/^[ \t]*Adh[ée]sion[ \t]*$/.test(lignes[i])) continue;
    let j = i + 1;
    while (j < lignes.length && !lignes[j].trim()) j++;
    const m = j < lignes.length ? /^[ \t]*(\d{12,20})[ \t]*$/.exec(lignes[j]) : null;
    if (m) numeros.add(m[1]);
  }
  const tb = [...t.matchAll(new RegExp(`^[ \\t]*Total de\\(s\\) cotisation\\(s\\)[^:\\n]*:[ \\t]*(${M})[ \\t]*€[ \\t]*$`, 'gm'))];
  if (!numeros.size || !tb.length) return { aProuver: ['format non lu (n° d\'adhésion ou total des cotisations absent)'], contrat: null, annee: null, total: null, versements: [] };
  if (numeros.size !== 1) aProuver.push('plusieurs n° de contrat imprimés');
  /** @type {{ montant: number, pos: number } | null} */ let total = null;
  if (tb.length === 1) total = { montant: cts(tb[0][1]), pos: /** @type {number} */ (tb[0].index) + tb[0][0].lastIndexOf(tb[0][1]) };
  else aProuver.push('total des versements non lu une seule fois');
  const versements = [...t.matchAll(new RegExp(`^[ \\t]*(${D})[ \\t]+(${M})[ \\t]*€[ \\t]*$`, 'gm'))].map((m) => ({ date: iso(m[1]), montant: cts(m[2]), pos: /** @type {number} */ (m.index) + m[0].lastIndexOf(m[2]) }));
  if (!versements.length) aProuver.push('aucun versement daté lu');
  const annees = new Set(versements.map((v) => String(v.date || '').slice(0, 4)));
  const annee = annees.size === 1 && versements.every((v) => v.date) ? [...annees][0] : null;
  if (versements.length && !annee) aProuver.push('versements datés de plusieurs années');
  if (total && versements.length && versements.reduce((s, v) => s + v.montant, 0) !== total.montant) aProuver.push('somme des versements différente du total imprimé');
  return { aProuver: [...new Set(aProuver)], contrat: numeros.size === 1 ? [...numeros][0] : null, annee, total, versements };
}

/**
 * Doc + faits. @param {{ texte: string, octetsSha: string, nom: string, id: string, modifie?: string | null, origine?: 'texte'|'ocr' }} f
 * @returns {{ doc: [string, any], faits: [string, any][], aProuver: string[] }}
 */
export function faitsReleveAssureur(f) {
  if (!/^[0-9a-f]{64}$/.test(String(f.octetsSha))) throw new Error('relevé d\'assureur : empreinte du PDF invalide');
  const texte = String(f.texte || ''), texteSha = sha(texte), lu = lireReleveAssureur(texte);
  /** @type {[string, any][]} */ const faits = [];
  const fait = (/** @type {number} */ pos, /** @type {Record<string, any>} */ v) => faits.push([cleFait({ type: 'releve-assureur', sha: f.octetsSha, position: pos, version: VERSION_ASSUREUR }), { ...v, texte_sha: texteSha }]);
  if (lu.contrat) fait(0, { champs: { etiquette: 'contrat', numero: lu.contrat } });
  if (lu.total) fait(lu.total.pos, { montant: lu.total.montant, periode_imprimee: lu.annee, champs: { etiquette: 'total' } });
  for (const v of lu.versements) fait(v.pos, { date: v.date, montant: v.montant, champs: { etiquette: 'versement' } });
  if (lu.nature && typeof lu.naturePos === 'number' && lu.naturePos > 0) fait(/** @type {number} */ (lu.naturePos), { champs: { etiquette: 'type-contrat', type_imprime: lu.nature } }); // lot FCI-B3-33-1c
  const doc = /** @type {[string, any]} */ ([cleDoc(f.octetsSha, VERSION_ASSUREUR), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: (texte.match(/\f/g) || []).length + 1, origine: f.origine === 'ocr' ? 'ocr' : 'texte', version_code: VERSION_ASSUREUR, texte_sha: texteSha }]);
  return { doc, faits, aProuver: lu.aProuver };
}

/**
 * Lecture tirée des faits : contrat, année, total, versements ; période = année imprimée entière.
 * @param {[string, any][]} faits
 * @returns {{ du: string | null, au: string | null, contrat: string | null, annee: string | null, nature: string | null, total: { cle: string, montant: number } | null, versements: { cle: string, date: string, montant: number }[] }}
 */
export function lectureAssureur(faits) {
  const c = faits.find(([, v]) => v.champs && v.champs.etiquette === 'contrat'), t = faits.find(([, v]) => v.champs && v.champs.etiquette === 'total');
  const n = faits.find(([, v]) => v.champs && v.champs.etiquette === 'type-contrat'); // lot FCI-B3-33-1c
  const annee = t ? String(t[1].periode_imprimee) : null;
  return { du: annee ? `${annee}-01-01` : null, au: annee ? `${annee}-12-31` : null, contrat: c ? c[1].champs.numero : null, annee, nature: n ? n[1].champs.type_imprime : null,
    total: t ? { cle: t[0], montant: t[1].montant } : null,
    versements: faits.filter(([, v]) => v.champs && v.champs.etiquette === 'versement').map(([k, v]) => ({ cle: k, date: v.date, montant: v.montant })) };
}
