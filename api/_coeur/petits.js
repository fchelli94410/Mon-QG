// 03/12 (Franck) : il n'y a que deux choses — des TÂCHES (une chose précise, avec sa vie : date, attente de réponse,
// relances, réglée) et des DOSSIERS (un objectif à atteindre, plusieurs tâches). Les petits dossiers « · » créés pour
// suivre une seule chose deviennent une tâche (ou une attente si on attend quelqu'un). La fiche Notion est archivée
// (case Archivé, rien n'est supprimé), avec la mention de ce qu'elle est devenue.

export const estPetit = (d) => /^\s*·/.test(String((d && d.titre) || ''));
const sansPoint = (t) => String(t || '').replace(/^\s*·\s*/, '').trim();

// c : le cœur ; dossiers : fiches ouvertes (versDossier) ; archiver(d, note) : archive la fiche Notion.
export async function transformerPetitsDossiers(c, dossiers, archiver, aujourdhui) {
  const bilan = [];
  for (const d of (dossiers || []).filter(estPetit)) {
    const f = d.fiche || {};
    const titre = sansPoint(d.titre);
    const detail = [f.ou, f.etape ? `Prochaine étape : ${f.etape}` : ''].filter(Boolean).join(' · ').slice(0, 600) || null;
    const date = (d.echeance || d.prochain || aujourdhui || '').slice(0, 10) || null;
    let devenu;
    if (f.attend) {
      const r = await c.creerRelance({ objet: titre, contact: d.contact || f.attend, prochaine: date && date >= aujourdhui ? date : aujourdhui, source: 'petit-dossier', source_id: 'petit:' + d.id });
      devenu = r.relance ? 'attente' : 'question';
    } else {
      const r = await c.creerTache({ titre, detail, date, source: 'petit-dossier', source_id: 'petit:' + d.id }); // relancé = jamais deux fois
      devenu = r.tache ? 'tâche' : 'question';
    }
    await archiver(d, `Devenu une ${devenu} dans Mon QG (03/12 : une seule chose à suivre = une tâche, pas un dossier)`);
    bilan.push(`${titre} → ${devenu}`);
  }
  return bilan;
}
