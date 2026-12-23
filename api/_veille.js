// Veille des règles fiscales (05/12, faille A10) : chaque règle de config/fiscalite.json a sa source, la date de son dernier
// contrôle (verifieLe) et les années de revenus que la source confirme (annees). Ici : la liste de celles à revérifier,
// montrée à l'écran, pour qu'aucune valeur d'une année passée ne serve en silence à l'année en cours.

import { eurosFiscaux, tauxFiscal } from './_fiscalite.js';

const JOUR = 86400000;

// Noms lisibles des règles de config/fiscalite.json (05/12) : l'écran ne montre pas les clés techniques ; un montant ou un taux cité est lu
// dans la règle elle-même, au moment d'afficher (action 53, 23/12)
export const NOMS_REGLES = {
  baremeIR: 'barème de l’impôt', get deduction10() { return `déduction de ${tauxFiscal('deduction10', 'taux')}`; }, revenusFonciers2044: 'déclaration 2044', formulairesRSI: 'formulaires 2033',
  impotSocietes: 'taux de l’IS', reportDeficitsIS: 'report des déficits IS', cotisationsDividendes: 'dividendes du gérant soumis à cotisations', get seuilRecouvrementIR() { return `seuil de ${eurosFiscaux('seuilRecouvrementIR', 'montant')} (impôt)`; }, pfu: 'flat tax (PFU)',
  prelevementsFonciers: 'prélèvements sociaux fonciers', get seuilRecouvrementPS() { return `seuil de ${eurosFiscaux('seuilRecouvrementPS', 'montant')} (prélèvements sociaux)`; }, deficitFoncier: 'déficit foncier',
  amendesComptesEtranger: 'amendes comptes à l’étranger', casesDeficitsLMNP: 'cases des déficits LMNP (5GA à 5GJ)',
  acomptesIS: 'acomptes de l’impôt sur les sociétés', regimeSimplifie: 'plafonds du réel simplifié', prelevementsSociauxLMNP: 'prélèvements sociaux de la location meublée',
  statutLoueurMeuble: 'loueur professionnel ou non', microBIC: 'micro-BIC', plusValueImmo: 'plus-value immobilière', lmp151septies: 'exonération des petites entreprises (loueur professionnel)', majorationsRappel: 'majorations en cas de rappel d’impôt',
  cfeMinimum: 'cotisation minimum de CFE', cfeAcompte: 'acompte de CFE', das2: 'déclaration des honoraires (DAS2)', acomptesTVA: 'acomptes de TVA (régime simplifié)',
  nuitsResidencePrincipale: 'nuits louées dans la résidence principale', mecenat: 'réduction d’impôt mécénat',
};

/**
 * @param {Record<string, any>} fiscalite contenu de config/fiscalite.json
 * @param {number} an année de revenus à déclarer
 * @param {string} aujourdhui AAAA-MM-JJ
 * @param {{ ageMaxJours?: number }} [opts] au-delà, un contrôle est trop ancien (défaut : 365 jours)
 */
export function reglesAVerifier(fiscalite, an, aujourdhui, { ageMaxJours = 365 } = {}) {
  const t = Date.parse(aujourdhui);
  const regles = Object.entries(fiscalite || {}).filter(([nom, v]) => v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length // un objet vide n'est pas une règle
    && !nom.startsWith('loiFinances')); // une loi en discussion a son propre suivi (suiviLoiFinances), ce n'est pas une règle en vigueur
  return regles.map(([nom, v]) => {
    const raisons = [];
    if (!v.source) raisons.push('sans source');
    if (!v.verifieLe) raisons.push('jamais contrôlée');
    else if (!Number.isFinite(Date.parse(v.verifieLe))) raisons.push(`date de contrôle illisible (${v.verifieLe})`);
    else if (Date.parse(v.verifieLe) > t) raisons.push(`date de contrôle dans le futur (${v.verifieLe})`);
    else if ((t - Date.parse(v.verifieLe)) / JOUR > ageMaxJours) raisons.push(`contrôlée il y a plus d’un an (${v.verifieLe})`);
    const annees = Array.isArray(v.annees) ? v.annees : (v.parAnnee ? Object.keys(v.parAnnee).map(Number) : null);
    if (!annees) raisons.push(`années de revenus non dites par la source`);
    else if (!annees.includes(an)) raisons.push(`pas confirmée pour les revenus ${an} (source : ${annees.join(', ')})`);
    return { regle: nom, nom: NOMS_REGLES[nom] || nom, source: v.source || null, verifieLe: v.verifieLe || null, annees, raisons };
  }).filter((r) => r.raisons.length);
}

/**
 * Suivi d'une loi de finances en discussion (05/12, faille A11) : tant qu'elle n'est pas publiée, ses mesures ne s'appliquent pas ;
 * une étape passée sans mise à jour, ou un suivi de plus de 30 jours pendant la discussion, est signalé.
 * @param {{ statut?: string, etape?: string, prochaineEtape?: string, publicationAttendue?: string, verifieLe?: string, source?: string, mesures?: { sujet: string, texte: string, statut?: string, effet?: string }[] }|undefined} lf
 * @param {string} aujourdhui AAAA-MM-JJ
 */
export function suiviLoiFinances(lf, aujourdhui) {
  if (!lf) return { absente: true, alertes: ['Loi de finances de l’an prochain non suivie : à ajouter dans config/fiscalite.json.'], mesures: [] };
  const t = Date.parse(aujourdhui), alertes = [];
  const publiee = lf.statut === 'publiée';
  if (!publiee) {
    if (lf.prochaineEtape && Date.parse(lf.prochaineEtape) < t) alertes.push(`Étape du ${lf.prochaineEtape} passée : vérifier le texte et mettre à jour le suivi.`);
    if (lf.publicationAttendue && Date.parse(lf.publicationAttendue) < t) alertes.push(`Toujours pas publiée au ${lf.publicationAttendue} : vérifier au Journal officiel.`);
    if (!lf.verifieLe || (t - Date.parse(lf.verifieLe)) / JOUR > 30) alertes.push(`Suivi de plus de 30 jours (${lf.verifieLe || 'jamais'}) pendant la discussion : à revérifier.`);
  }
  const mesures = (lf.mesures || []).map((m) => ({ ...m, applicable: publiee && m.statut !== 'projet' }));
  if (publiee) for (const m of mesures) if (m.statut === 'projet') alertes.push(`Loi publiée mais « ${m.sujet} » encore marquée en projet : dire si elle est votée, changée ou retirée.`);
  return { statut: lf.statut || 'inconnu', etape: lf.etape || null, source: lf.source || null, verifieLe: lf.verifieLe || null, alertes, mesures };
}
