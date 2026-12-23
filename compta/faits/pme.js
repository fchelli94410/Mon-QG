// Lot C2-FG1b-1 (plan refaire-zero/chelsy/plan-c2-fg1b-v5.md, section FG1b-1 v6 relue « pro ») : conditions PME du taux réduit d'IS
// « capital entièrement libéré » et « détention à 75 % au moins par des personnes physiques ».
// Sources : CGI art. 219, I-b ; BOI-IS-LIQ-20-10 (version du 21/06/2023) § 120 et 150 (capital entièrement libéré à la clôture),
// § 120, 160, 200, 230 (75 % du capital, des droits de vote ET des droits aux bénéfices, détention continue pendant l'exercice),
// § 140 (preuve à la charge de la société) ; PCG (règlement ANC 2014-03 modifié, version applicable à 2025) : 109 capital souscrit
// non appelé, 1011 capital souscrit non appelé, 1012 appelé non versé, 4561 apports, 4562 apports appelés non versés, 4566
// actionnaires défaillants.
// Pièces : attestation de détention signée du gérant (capital, parts, vote et bénéfices par associé, pleine propriété, aucun
// mouvement) ET statuts en vigueur au 1er janvier (aucun statut daté dans l'exercice), concordants (capital, parts, associés) ;
// droits aux bénéfices proportionnels aux parts lus sur les statuts ; vote lu sur l'attestation seulement. Les conditions CA et
// groupe intégré restent à prouver (lot FG1b-2) : le statut global n'est jamais « lue » ici. Aucune valeur de l'utilisateur.
import { VERSIONS } from './pieces-entite.js';
import { net } from './juridique.js';
import { pourcentFiscal, tauxFiscal } from '../../api/_fiscalite.js';

/** part minimale détenue par des personnes physiques : config/fiscalite.json › impotSocietes */
const partMin = () => tauxFiscal('impotSocietes', 'partPersonnesPhysiques');
const SOURCE_LIB = 'CGI art. 219 I-b ; BOI-IS-LIQ-20-10 § 120, 150 (libéré à la clôture), § 140 (preuve) ; PCG 109, 1011, 1012, 4561, 4562, 4566';
const sourceDetention = () => `CGI art. 219 I-b ; BOI-IS-LIQ-20-10 § 120, 160, 200, 230 (${partMin()} du capital, du vote et des bénéfices, détention continue), § 140 (preuve : attestation signée du gérant)`;
const PREFIXES_NON_LIBERE = ['109', '1011', '1012', '4560', '4561', '4562', '4566']; // 4560 : relecture 1 (capital non versé logé au compte 456 sans subdivision)

/**
 * @param {{ cases: Record<string, { statut: string, appli?: number | null }>, jur: any, journal: any }} o
 * @returns {{ statut: 'lue' | 'non-remplie' | 'a-prouver', conditions: Record<'ca' | 'groupe' | 'libere' | 'detention', { statut: string, raison: string | null, source: string }> }}
 */
export function conditionsPme({ cases, jur, journal }) {
  const ap = (/** @type {string} */ raison, /** @type {string} */ source) => ({ statut: 'a-prouver', raison, source });
  const ca = ap('chiffre d\'affaires et durée de l\'exercice : lot FG1b-2', 'CGI art. 219 I-b ; BOI-IS-LIQ-20-10 § 30, 40, 70');
  const groupe = ap('appartenance à un groupe (CA apprécié au niveau du groupe) : lot FG1b-2', 'CGI art. 219 I-b, 223 A ; BOI-IS-GPE-10-20-10');
  // 1. pièces
  /** @type {string[]} */ const p = [];
  if (!jur) p.push('jeu jur absent');
  else {
    if (jur.version_code !== VERSIONS.jur) p.push(`jeu jur d'une autre version du lecteur (${jur.version_code})`);
    if (!jur.attestation) p.push('attestation de détention non lue');
    if (!jur.statuts) p.push('statuts en vigueur non lus (absents, modifiés dans l\'exercice ou refusés)');
    const a = jur.attestation, s = jur.statuts;
    if (a && s) {
      const cle = (/** @type {any[]} */ l) => l.map((x) => `${x.forme}|${net(String(x.nom)).trim()}|${x.parts}`).sort().join('\n');
      if (a.capital !== s.capital || a.parts !== s.parts || cle(a.associes || []) !== cle(s.associes || [])) p.push('statuts et attestation divergent (capital, parts ou associés)');
      if (s.droits_egaux !== 'oui') p.push('droits aux bénéfices proportionnels aux parts non lus sur les statuts');
    }
    for (const x of jur.a_prouver || []) if (!/^PV/.test(x)) p.push(x); // relecture 1 : toutes les raisons du jeu (sauf PV d'affectation)
  }
  const pieces = [...new Set(p)];
  // 2. capital libéré
  /** @type {string[]} */ const l = [...pieces];
  if (!pieces.length) {
    const c120 = cases['2033-A|120'];
    if (!c120 || c120.statut !== 'juste' || !Number.isInteger(c120.appli) || /** @type {number} */ (c120.appli) * 100 !== jur.attestation.capital) l.push('case 2033-A 120 non juste ou différente du capital de l\'attestation');
  }
  if (!journal) l.push('journal absent');
  else {
    if (!(journal.controles && journal.controles.ok === true)) l.push('contrôles du journal non vrais');
    if (!(journal.ecritures || []).some((/** @type {any} */ e) => e.origine === 'ouverture')) l.push('à-nouveaux absents du journal');
    const bal = journal.balance || {};
    for (const [n, b] of Object.entries(bal)) if (PREFIXES_NON_LIBERE.some((x) => n.startsWith(x)) && (b.solde !== 0 || b.statut !== 'prouve')) l.push(`compte ${n} (capital non appelé, non versé ou apport) non soldé ou non prouvé`);
    if (!pieces.length) {
      const c101 = Object.entries(bal).filter(([n]) => n.startsWith('101'));
      const credit = c101.reduce((t, [, b]) => t - b.solde, 0);
      if (!c101.length || c101.some(([, b]) => b.statut !== 'prouve') || credit !== jur.attestation.capital) l.push('comptes 101 du journal différents du capital de l\'attestation ou non prouvés');
    }
  }
  const libere = l.length ? ap(l.join(' ; '), SOURCE_LIB) : { statut: 'lue', raison: null, source: SOURCE_LIB };
  // 3. détention (parts entières et part minimale en pour cent : aucun arrondi)
  const SOURCE_DET = sourceDetention();
  let detention;
  if (pieces.length) detention = ap(pieces.join(' ; '), SOURCE_DET);
  else {
    const a = jur.attestation, phys = a.associes.filter((/** @type {any} */ x) => x.forme === 'physique').reduce((t, /** @type {any} */ x) => t + x.parts, 0);
    if (100 * phys >= pourcentFiscal('impotSocietes', 'partPersonnesPhysiques') * a.parts) detention = { statut: 'lue', raison: null, source: SOURCE_DET };
    else if (!a.associes.some((/** @type {any} */ x) => x.forme === 'morale')) detention = { statut: 'non-remplie', raison: `personnes physiques sous ${partMin()} des parts, aucun associé personne morale`, source: SOURCE_DET };
    else detention = ap(`personnes physiques sous ${partMin()} des parts : détention de la société associée non lue (§ 160)`, SOURCE_DET);
  }
  const conditions = { ca, groupe, libere, detention };
  const st = Object.values(conditions).map((x) => x.statut);
  return { statut: st.includes('non-remplie') ? 'non-remplie' : st.every((x) => x === 'lue') ? 'lue' : 'a-prouver', conditions };
}
