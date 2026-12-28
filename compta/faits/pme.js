// Lot C2-FG1b-1 (plan refaire-zero/chelsy/plan-c2-fg1b-v5.md, section FG1b-1 v6 relue « pro ») : conditions PME du taux réduit d'IS
// « capital entièrement libéré » et « détention à 75 % au moins par des personnes physiques ».
// Sources : CGI art. 219, I-b ; BOI-IS-LIQ-20-10 (version du 21/06/2023) § 120 et 150 (capital entièrement libéré à la clôture),
// § 120, 160, 200, 230 (75 % du capital, des droits de vote ET des droits aux bénéfices, détention continue pendant l'exercice),
// § 140 (preuve à la charge de la société) ; PCG (règlement ANC 2014-03 modifié, version applicable à 2025) : 109 capital souscrit
// non appelé, 1011 capital souscrit non appelé, 1012 appelé non versé, 4561 apports, 4562 apports appelés non versés, 4566
// actionnaires défaillants.
// Pièces : attestation de détention signée du gérant (capital, parts, vote et bénéfices par associé, pleine propriété, aucun
// mouvement) ET statuts en vigueur au 1er janvier (aucun statut daté dans l'exercice), concordants (capital, parts, associés) ;
// droits aux bénéfices proportionnels aux parts lus sur les statuts ; vote lu sur l'attestation seulement.
// Lot pme-ca-libere-1 (28/12/2026), choix pme-ca-libere : chiffre d'affaires de la société seule (centimes des cases 2033-B, durée de
// douze mois lue sur pièce) ; solde de capital repris des comptes N-1 approuvés admis comme contrôle s'il est égal à l'attestation et aux
// statuts. Le groupe reste toujours à prouver (CE 13/03/2025 n° 481538 : sociétés liées, intégrées fiscalement ou non ; une pièce
// positive est nécessaire, jamais l'absence de titres) : le statut global n'est donc jamais « lue » ici. Aucune valeur de l'utilisateur.
import { VERSIONS } from './pieces-entite.js';
import { net } from './juridique.js';
import { centimesFiscaux, pourcentFiscal, tauxFiscal } from '../../api/_fiscalite.js';
import { FISCALITE } from '../../api/_config.js';
import { REPRIS } from '../preuves/reprise-n1.js';

/** part minimale détenue par des personnes physiques : config/fiscalite.json › impotSocietes */
const partMin = () => tauxFiscal('impotSocietes', 'partPersonnesPhysiques');
const SOURCE_LIB = 'CGI art. 219 I-b ; BOI-IS-LIQ-20-10 § 120, 150 (libéré à la clôture), § 140 (preuve) ; PCG 109, 1011, 1012, 4561, 4562, 4566';
const sourceDetention = () => `CGI art. 219 I-b ; BOI-IS-LIQ-20-10 § 120, 160, 200, 230 (${partMin()} du capital, du vote et des bénéfices, détention continue), § 140 (preuve : attestation signée du gérant)`;
const PREFIXES_NON_LIBERE = ['109', '1011', '1012', '4560', '4561', '4562', '4566']; // 4560 : relecture 1 (capital non versé logé au compte 456 sans subdivision)
const SOURCE_REPRIS = `${SOURCE_LIB} ; capital du bilan repris des comptes de l'exercice précédent approuvés, confirmé par l'attestation et les statuts`;
const SOURCE_CA = 'chiffre d\'affaires de la société seule (sans les sociétés liées ou partenaires, jugées par la condition groupe ; activité financière ou hors de France non lue) ; CGI art. 219 I-b ; BOI-IS-LIQ-20-10 § 30, 40, 70';
const SOURCE_GROUPE = 'CGI art. 219 I-b, 223 A ; CE 13/03/2025 n° 481538 ; BOI-IS-LIQ-20-10 § 50 (groupe intégré) ; sociétés partenaires : choix prudent, au-delà de ces textes';
export const RAISON_GROUPE = 'chiffre d\'affaires à apprécier avec celui des sociétés liées ou partenaires, intégrées fiscalement ou non ; pièce manquante : liste des sociétés qui détiennent un quart ou plus du capital ou des votes de la société ou dont elle en détient un quart ou plus, de celles qui la contrôlent ou qu\'elle contrôle et de celles liées par une même personne physique ou un groupe de personnes agissant de concert, avec leur chiffre d\'affaires de l\'exercice, et absence d\'option d\'intégration fiscale';
const VENTES = ['210', '214', '218'], AUTRES = '230', FINANCIERS = '280';

/** défaut d'une case 2033-B pour un calcul en centimes (juste, centimes entiers, jamais négative) ; null si elle est lisible */
const defautCase = (/** @type {Record<string, { statut: string }>} */ cases, /** @type {Record<string, number>} */ c, /** @type {string} */ k) => {
  const x = cases[`2033-B|${k}`];
  return !x || x.statut !== 'juste' ? `case 2033-B ${k} non juste` : !Number.isInteger(c[k]) ? `case 2033-B ${k} sans montant en centimes` : c[k] < 0 ? `case 2033-B ${k} négative` : null;
};

/**
 * Chiffre d'affaires de la société seule : ventes et services (210, 214, 218) ; les autres produits (230) ne servent que de majorant.
 * Lot liasse-chelsy-ameliorations-1 (choix liasse-2033e-non-a-fournir) : champ distinct borne2033E, présent sur chaque sortie = ventes
 * + 230 + 280 (produits financiers 76, 786, 796 : BOI-CVAE-BASE-40 § 70), en centimes, seulement si les cinq cases sont justes, en
 * centimes entiers et jamais négatives ; sinon centimes null et la raison. Statut et raison du taux réduit inchangés (280 n'y entre pas).
 * @param {{ an?: number, cases: Record<string, { statut: string }>, centimes: Record<string, number> | null, sansDuree: string[] }} o
 */
function chiffreAffaires({ an, cases, centimes, sansDuree }) {
  const c = centimes || {};
  const nonB = [...VENTES, AUTRES, FINANCIERS].map((k) => defautCase(cases, c, k)).filter(Boolean);
  // une seule somme : ventes, puis ventes + 230 (majorant du taux réduit), puis + 280 (borne du 2033-E) ; lues seulement quand leurs cases le sont
  const ventes = VENTES.reduce((t, k) => t + (Number.isInteger(c[k]) ? c[k] : 0), 0), majorant = ventes + (Number.isInteger(c[AUTRES]) ? c[AUTRES] : 0);
  const borne2033E = nonB.length ? { centimes: null, raison: nonB.join(' ; ') } : { centimes: majorant + c[FINANCIERS], raison: null };
  const ap = (/** @type {string} */ raison) => ({ statut: 'a-prouver', raison, source: SOURCE_CA, borne2033E });
  const seuil = centimesFiscaux('impotSocietes', 'chiffreAffairesMax'); // absent = erreur qui nomme la règle
  /** @type {string[]} */ const non = [...sansDuree];
  if (!(FISCALITE.impotSocietes.annees || []).includes(Number(an))) non.push(`seuil de chiffre d'affaires non vérifié pour l'exercice ${an} (config/fiscalite.json › impotSocietes.annees)`);
  for (const k of [...VENTES, AUTRES]) { const d = defautCase(cases, c, k); if (d) non.push(d); }
  if (non.length) return ap(non.join(' ; '));
  if (ventes > seuil) return { statut: 'non-remplie', raison: 'chiffre d\'affaires de la société seule au-dessus du seuil', source: SOURCE_CA, borne2033E };
  if (majorant > seuil) return ap('chiffre d\'affaires sous le seuil, mais au-dessus avec les autres produits (case 2033-B 230) : leur nature est à lire');
  return { statut: 'lue', raison: null, source: SOURCE_CA, borne2033E };
}

/**
 * @param {{ an?: number, cases: Record<string, { statut: string, appli?: number | null }>, centimes?: Record<string, number> | null, jur: any, journal: any }} o
 *   centimes : montants des cases 2033-B en centimes (compta/faits/liasse-entite.js, source unique) ; les cases ne donnent que le statut
 * @returns {{ statut: 'lue' | 'non-remplie' | 'a-prouver', conditions: Record<'ca' | 'groupe' | 'libere' | 'detention', { statut: string, raison: string | null, source: string }>, duree: { mois: number } | null, duree_raison: string | null }}
 */
export function conditionsPme({ an, cases, centimes = null, jur, journal }) {
  const ap = (/** @type {string} */ raison, /** @type {string} */ source) => ({ statut: 'a-prouver', raison, source });
  const groupe = ap(RAISON_GROUPE, SOURCE_GROUPE);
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
  // 2. durée de douze mois (l'attestation lue couvre l'année civile de l'exercice : jeuJur refuse toute autre période) et chiffre d'affaires
  const AN = !!(journal && (journal.ecritures || []).some((/** @type {any} */ e) => e.origine === 'ouverture'));
  const sansDuree = [...pieces];
  if (!pieces.length && jur.statuts.periode_civile !== 'oui') sansDuree.push('exercice du 1er janvier au 31 décembre non lu sur les statuts');
  if (!AN) sansDuree.push('à-nouveaux absents du journal : société existante au 1er janvier non prouvée');
  const ca = chiffreAffaires({ an, cases, centimes, sansDuree: sansDuree.length ? [`durée de l'exercice non lue : ${sansDuree.join(' ; ')}`] : [] });
  // 3. capital libéré : preuve = attestation signée ; les comptes ne servent que de contrôle
  /** @type {string[]} */ const l = [...pieces];
  let repris = false;
  if (!pieces.length) {
    const c120 = cases['2033-A|120'];
    repris = !!c120 && c120.statut === REPRIS;
    if (!c120 || (c120.statut !== 'juste' && !repris) || !Number.isInteger(c120.appli) || /** @type {number} */ (c120.appli) * 100 !== jur.attestation.capital) l.push('case 2033-A 120 non juste ou différente du capital de l\'attestation');
  }
  if (!journal) l.push('journal absent');
  else {
    if (!(journal.controles && journal.controles.ok === true)) l.push('contrôles du journal non vrais');
    if (!AN) l.push('à-nouveaux absents du journal');
    if ((journal.ecritures || []).some((/** @type {any} */ e) => e.origine !== 'ouverture' && (e.lignes || []).some((/** @type {any} */ x) => String(x.compte).startsWith('101')))) l.push('mouvement de l\'exercice sur un compte de capital (101) : libération à relire');
    const bal = journal.balance || {};
    for (const [n, b] of Object.entries(bal)) if (PREFIXES_NON_LIBERE.some((x) => n.startsWith(x)) && (b.solde !== 0 || b.statut !== 'prouve')) l.push(`compte ${n} (capital non appelé, non versé ou apport) non soldé ou non prouvé`);
    if (!pieces.length) {
      const c101 = Object.entries(bal).filter(([n]) => n.startsWith('101'));
      const credit = c101.reduce((t, [, b]) => t - b.solde, 0);
      if (!c101.length || c101.some(([, b]) => b.statut !== 'prouve' && b.statut !== REPRIS) || credit !== jur.attestation.capital) l.push('comptes 101 du journal différents du capital de l\'attestation ou non prouvés');
      repris = repris || c101.some(([, b]) => b.statut === REPRIS);
    }
  }
  const libere = l.length ? ap(l.join(' ; '), SOURCE_LIB) : { statut: 'lue', raison: null, source: repris ? SOURCE_REPRIS : SOURCE_LIB };
  // 4. détention (parts entières et part minimale en pour cent : aucun arrondi)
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
  return { statut: st.includes('non-remplie') ? 'non-remplie' : st.every((x) => x === 'lue') ? 'lue' : 'a-prouver', conditions, duree: sansDuree.length ? null : { mois: 12 }, duree_raison: sansDuree.length ? sansDuree.join(' ; ') : null };
}
