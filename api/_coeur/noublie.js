// Cœur de Mon QG — ECR7 : « N'oublie pas », le seul rappel utile donné pour une tâche (champ noublie, comme la colonne
// « N'oublie pas » des fiches Notion : api/_lib.js). Gardé dans qg_etat « noublie:<id de la tâche> » (pas de nouvelle colonne
// dans qg_taches) ; l'écran ne montre que ce champ, jamais le détail de la tâche.

const CLE = 'noublie:';
const net = (t) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 140);

/** Note (ou efface, texte vide) le « N'oublie pas » d'une tâche. @param {any} base @param {string} id @param {string|null|undefined} texte */
export async function noterNoublie(base, id, texte) {
  if (!id || typeof texte !== 'string') return;
  await base.etatEcrire(CLE + id, { texte: net(texte) || null, le: new Date().toISOString() });
}

/** Ajoute « noublie » aux tâches d'une liste (lignes de la journée, cartes du programme). @param {any} base @param {any[]} items */
export async function avecNoublie(base, items) {
  const notes = await base.etats(CLE).catch(() => ({}));
  for (const x of items || []) {
    const n = x && x.genre === 'tache' && notes[x.id];
    if (n && n.texte) x.noublie = n.texte;
  }
  return items;
}
