// 05/12 : le dépôt gratuit en ligne (impots.gouv, Déclarer > Résultat) n'existe qu'au réel simplifié.
// Cette règle dit, pour un chiffre d'affaires, si on reste sous le plafond du réel simplifié, si on s'en approche, ou si on le dépasse.
// Plafonds, source et date : config/fiscalite.json (regimeSimplifie). Montants en euros entiers.
import { FISCALITE } from './_config.js';

// activite : services | vente | meuble_tourisme_non_classe | meuble_tourisme_classe ; an : année des revenus.
// Rend { statut: 'simplifie' | 'a_surveiller' | 'depasse', plafond, marge, source }.
// « depasse » : le dépôt gratuit n'est plus acquis (le réel normal impose l'EDI) ; à confirmer avec la règle des deux exercices consécutifs.
export function regimeDepot(chiffreAffaires, activite, an) {
  const cfg = FISCALITE.regimeSimplifie;
  const plafond = cfg.plafonds?.[activite]?.[String(an)];
  if (!Number.isFinite(plafond)) throw new Error(`Plafond du réel simplifié inconnu : ${activite} ${an} (config/fiscalite.json)`);
  const ca = Math.round(Number(chiffreAffaires));
  if (!Number.isFinite(ca) || ca < 0) throw new Error('Chiffre d’affaires invalide');
  const statut = ca > plafond ? 'depasse' : ca * 100 >= plafond * cfg.alertePourcent ? 'a_surveiller' : 'simplifie';
  return { statut, plafond, marge: plafond - ca, source: cfg.source };
}
