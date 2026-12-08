// Cœur de Mon QG — lot 2 de la refonte : vue « tout » (écran Tout voir, spec É2, maquette v4 écran 03).
// Sources : cahier TAC8 (ordre de la journée = celui de l'accueil), DON1 (jamais un faux 0), ECR5 (Idées derrière un lien),
// décisions C29 (Demain / Cette semaine rangés par date), Q2 (Idées lues 1,5 s au plus), Q3 (total = retard + aujourd'hui,
// égal au « reste » de l'accueil), Q7 (4 sections), Q8 (« Cette semaine » jusqu'au dimanche, jour de Paris, sans demain).
// Lecture seule. Test : tests/lot2-tout.test.js (base en mémoire, faux Notion des idées).
import { maJournee, programme } from './regles.js';
import { ajouterJours, jourSemaine } from './dates.js';

export const LIMITE_IDEES_MS = 1500;

/** La promesse, ou une erreur « délai » passé ms (la lecture lente continue sans être attendue). */
export function avantDelai(promesse, ms) {
  return new Promise((ok, ko) => {
    const t = setTimeout(() => ko(Object.assign(new Error('délai dépassé'), { delai: true })), ms);
    Promise.resolve(promesse).then((v) => { clearTimeout(t); ok(v); }, (e) => { clearTimeout(t); ko(e); });
  });
}

/** Dernier jour de « Cette semaine » : le dimanche de la semaine du jour de Paris (lundi = 0 … dimanche = 6). */
export const dimancheDe = (auj) => ajouterJours(auj, 6 - jourSemaine(auj));

/**
 * @param {any} c le cœur (c.base)
 * @param {{ taches: any[], relances: any[] }} d données D3 déjà lues (tâches et relances ouvertes)
 * @param {string} auj jour de Paris AAAA-MM-JJ
 * @param {{ idees?: (() => Promise<any[]>) | null, limite?: number, faitsSeuls?: (base: any, auj: string) => Promise<any[]> }} [o]
 */
export async function vueTout(c, d, auj, { idees = null, limite = LIMITE_IDEES_MS, faitsSeuls } = {}) {
  const manque = [];
  // les idées partent tout de suite (lentes), en même temps que le reste
  const ideesP = idees ? avantDelai(idees(), limite).then((l) => (Array.isArray(l) ? l.length : null), () => null) : Promise.resolve(null);
  const j = maJournee(d, auj); // TAC8 : même règle (et même ordre) que l'accueil
  const retard = j.lignes.filter((l) => Number(l.retard) > 0);
  const jour = j.lignes.filter((l) => !(Number(l.retard) > 0));
  const dejaVues = new Set(j.lignes.map((l) => `${l.genre}:${l.id}`));
  const demain = ajouterJours(auj, 1), dimanche = dimancheDe(auj);
  /** @type {any[] | null} */ let demainL = [];
  /** @type {any[] | null} */ let semaineL = [];
  try {
    // C29 : rangées par date puis titre (programme), sans ce qui est déjà dans la journée
    const cartes = programme(d, auj, 'tout').groupes.flatMap((g) => g.cartes || []).filter((x) => x.date && x.date > auj && !dejaVues.has(`${x.genre}:${x.id}`));
    demainL = cartes.filter((x) => x.date === demain);
    semaineL = cartes.filter((x) => x.date > demain && x.date <= dimanche);
  } catch (e) {
    demainL = null; semaineL = null;
    manque.push({ source: 'D3', texte: 'Demain et cette semaine : je n’arrive pas à les lire pour l’instant.' });
  }
  const unJour = (d.taches || []).filter((t) => t.statut === 'ouverte' && !t.date).length;
  let faitSeul = null;
  try {
    const lire = faitsSeuls || (await import('./faitSeul.js')).faitsSeulsVue;
    faitSeul = (await lire(c.base, auj)).length;
  } catch {
    manque.push({ source: 'D5', texte: 'Fait seul : je n’arrive pas à compter ce que Mon QG a fait seul.' });
  }
  await (await import('./ligneInfos.js')).avecInfos([...j.lignes, ...(demainL || []), ...(semaineL || [])], d, c.base); // heure, dossier (noms retenus, jamais Notion), jamais la description
  const nIdees = await ideesP; // Q2 : nombre seulement s'il arrive à temps ; sinon « Idées » sans nombre (aucune phrase)
  const section = (cle, titre, lignes) => ({ cle, titre, lignes });
  return {
    aujourdhui: auj,
    sections: [section('retard', 'En retard', retard), section('jour', 'Aujourd’hui', jour), section('demain', 'Demain', demainL), section('semaine', 'Cette semaine', semaineL)],
    ailleurs: { un_jour: unJour, idees: nIdees, fait_seul: faitSeul },
    total: j.reste, // Q3 : retard + aujourd'hui = « reste » de l'accueil
    lignes: j.lignes, // forme de la vue « jour » (lignes du jour), gardée pour l'écran
    manque,
    alertes_robots: []
  };
}
