// 05/12 : le dépôt gratuit en ligne (impots.gouv, Déclarer > Résultat) n'existe qu'au réel simplifié.
// Cette règle dit, pour un chiffre d'affaires, si on reste sous le plafond du réel simplifié, si on s'en approche, ou si on le dépasse.
// Plafonds, source et date : config/fiscalite.json (regimeSimplifie). Montants en euros (centimes acceptés, jamais arrondis avant comparaison).
import { FISCALITE } from './_config.js';

// 04/12 (audit 6) : chiffre d'affaires vide, null, blanc, [] ou false = erreur, jamais 0 (Number('') vaut 0 → « simplifie » à tort)
function caLu(v) {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v.replace(/[\s\u00a0\u202f€]/g, '').replace(',', '.')) : NaN;
  if (!Number.isFinite(n) || n < 0) throw new Error(`Chiffre d’affaires invalide (« ${v ?? ''} »)`);
  return n;
}

// activite : services | vente | meuble_tourisme_non_classe | meuble_tourisme_classe ; an : année des revenus.
// Rend { statut: 'simplifie' | 'a_surveiller' | 'depasse', plafond, marge, source }.
// « depasse » : le dépôt gratuit n'est plus acquis (le réel normal impose l'EDI) ; à confirmer avec la règle des deux exercices consécutifs.
export function regimeDepot(chiffreAffaires, activite, an) {
  const cfg = FISCALITE.regimeSimplifie;
  const plafond = cfg.plafonds?.[activite]?.[String(an)];
  if (!Number.isFinite(plafond)) throw new Error(`Plafond du réel simplifié inconnu : ${activite} ${an} (config/fiscalite.json)`);
  const ca = caLu(chiffreAffaires); // 04/12 (audit 6) : pas d'arrondi (286 000,40 € dépasse 286 000 €)
  const statut = ca > plafond ? 'depasse' : ca * 100 >= plafond * cfg.alertePourcent ? 'a_surveiller' : 'simplifie';
  return { statut, plafond, marge: Math.round((plafond - ca) * 100) / 100, source: cfg.source };
}

// 05/12 : la 2033-E (effectifs et valeur ajoutée) n'est exigée qu'au-dessus de 152 500 € de chiffre d'affaires (notice officielle).
// La durée de l'exercice est ramenée à 12 mois. Source : config/fiscalite.json (formulairesRSI).
/** @param {any} chiffreAffaires @param {number|string} [moisExercice] */
export function exige2033E(chiffreAffaires, moisExercice = 12) {
  // 04/12 (audit 6) : pas d'arrondi avant le prorata (76 250,40 € sur 6 mois = 152 500,80 € sur 12 mois, au-dessus du seuil)
  const ca = caLu(chiffreAffaires), mois = typeof moisExercice === 'number' || (typeof moisExercice === 'string' && moisExercice.trim()) ? Number(moisExercice) : NaN;
  if (!Number.isFinite(mois) || mois < 1 || mois > 24) throw new Error('Durée d’exercice invalide');
  // lot liasse-chelsy-ameliorations-1 : seuil absent ou illisible = erreur, jamais « non exigé » (une comparaison à undefined vaut faux)
  const seuil = FISCALITE.formulairesRSI && FISCALITE.formulairesRSI.seuil2033E;
  if (typeof seuil !== 'number' || !Number.isFinite(seuil) || seuil <= 0) throw new Error('Seuil du tableau 2033-E absent ou illisible (config/fiscalite.json › formulairesRSI.seuil2033E)');
  return (ca * 12) / mois > seuil;
}
