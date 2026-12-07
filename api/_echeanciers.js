// V5 fin (07/12/2026) : échéanciers et contrats LMNP LUS pour le pointage bancaire (robots/pointage.mjs › pointer, option echeanciers).
// Une mensualité (eau, énergie, assurance) n'est justifiée que par SON échéance, lue dans le texte de l'échéancier ou du contrat,
// au centime (api/_rapprochement.js › lireEcheancier, echeanceExacte). Ici : choisir les papiers à lire (contrat, échéancier,
// mensualisation d'après leur nom : papierCouvrant ; les plus récents d'abord, années an et an - 1), les lire (lire(f) : { texte }),
// garder ceux où une échéance ou une mensualité est lue. Un papier non lu, illisible ou sans échéance n'est pas gardé : ses
// prélèvements restent des questions, jamais verts. Borné : max papiers, ms millisecondes en tout.
import { papierCouvrant, lireEcheancier, dateDuNom } from './_rapprochement.js';

/**
 * @param {{ nom: string, dossier?: string }[]} fichiers @param {(f: any) => string} chemin chemin du papier tel que le pointage le voit
 * @param {(f: any) => Promise<any>} lire @param {{ an?: number, max?: number, ms?: number }} [o]
 * @returns {Promise<{ echeanciers: Record<string, { echeances: any[], mensualite: number|null }>, lus: number, nonLus: string[] }>}
 */
export async function echeanciersLus(fichiers, chemin, lire, { an = new Date().getFullYear(), max = 12, ms = 15000 } = {}) {
  const annee = (f) => Number(String(dateDuNom(`${f.dossier || ''}/${f.nom}`).date || '').slice(0, 4)) || 0;
  const cibles = (fichiers || []).filter((f) => f && papierCouvrant(f.nom) && annee(f) >= an - 1 && annee(f) <= an + 1)
    .sort((a, b) => annee(b) - annee(a)).slice(0, max);
  const echeanciers = {};
  const travail = Promise.all(cibles.map(async (f) => {
    try {
      const lu = await lire(f);
      const e = lireEcheancier(String((lu && (lu.texte_complet || lu.texte)) || ''));
      if (e.echeances.length || e.mensualite) echeanciers[chemin(f)] = e;
    } catch { /* non lu : aucune échéance, les prélèvements restent des questions */ }
  }));
  let minuterie;
  await Promise.race([travail, new Promise((r) => { minuterie = setTimeout(r, ms); })]);
  clearTimeout(minuterie);
  return { echeanciers: { ...echeanciers }, lus: Object.keys(echeanciers).length, nonLus: cibles.filter((f) => !echeanciers[chemin(f)]).map((f) => f.nom) };
}
