// Cœur de Mon QG — copie vers Notion (cahier des charges S7) de ce qui est fait sur le nouvel écran.
// Tant que l'ancienne appli, l'oral et les robots lisent Notion, chaque changement fait dans le cœur y est recopié,
// avec les mêmes « dominos » que l'ancienne appli (ex. tâche d'un mail cochée = le mail est rangé).
// Une copie qui échoue ne bloque jamais l'écran : elle est signalée dans les journaux et la synchro rattrape.

const prudent = async (fn) => { try { return await fn(); } catch (e) { console.warn('copie Notion :', e.message); return null; } };
const parisJour = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());

export async function copierTache(t, quoi) {
  if (t && quoi === 'creee' && !t.notion_id) {
    // nouvelle tâche du nouvel écran ou de l'oral : créée aussi dans Notion (l'ancienne appli la voit)
    const { notion, withRetry, config, toProperties } = await import('../_lib.js');
    return prudent(async () => {
      const props = toProperties({ title: t.titre, type: 'Tâche', ...(t.date ? { date: { start: t.date } } : {}), ...(t.detail ? { detail: t.detail } : {}) });
      return withRetry(() => notion('pages', 'POST', { parent: { type: 'data_source_id', data_source_id: config().dataSource }, properties: props }));
    });
  }
  if (!t || !t.notion_id) return null;
  const { modifierItem } = await import('../_cascade.js');
  const corps = quoi === 'faite' ? { archived: true, faitLe: parisJour() }
    : quoi === 'supprimee' ? { archived: true, faitLe: null, abandon: true }
    : quoi === 'rouverte' ? { archived: false, faitLe: null }
    : quoi === 'deplacee' ? { date: t.date ? { start: t.date } : null }
    : null;
  if (!corps) return null;
  return prudent(() => modifierItem(t.notion_id, corps));
}

export async function copierRelance(r, quoi) {
  if (!r) return null;
  if (quoi === 'creee') {
    if (r.notion_id) return null;
    const { creerRelance } = await import('../_relances.js');
    return prudent(() => creerRelance({ dossier: r.objet, contact: r.contact, envoye_le: r.envoye_le, prochaine_relance: r.prochaine, canal: 'Mail', notes: 'Ajoutée depuis le nouvel écran de Mon QG' }));
  }
  if (!r.notion_id) return null;
  const { changerRelance } = await import('../_cascade.js');
  const action = quoi === 'reponse' ? 'repondu' : quoi === 'abandon' ? 'clos' : quoi === 'relancee' ? 'relance' : quoi === 'reportee' ? 'date' : null;
  if (!action) return null;
  return prudent(() => changerRelance(r.notion_id, action, { prochaine: r.prochaine }));
}

// Commentaire : ajouté en paragraphe daté dans la fiche Notion de la tâche, ou dans les notes de la relance.
export async function copierCommentaire(table, el, texte, jourCourt) {
  const ligne = `${jourCourt} : ${texte}`;
  if (!el || !el.notion_id) return null;
  if (table === 'qg_taches') {
    const { notion, withRetry } = await import('../_lib.js');
    return prudent(() => withRetry(() => notion(`blocks/${el.notion_id}/children`, 'PATCH', { children: [{ object: 'block', type: 'paragraph', paragraph: { rich_text: [{ type: 'text', text: { content: ligne.slice(0, 1900) } }] } }] })));
  }
  const { changerRelance } = await import('../_cascade.js');
  return prudent(() => changerRelance(el.notion_id, 'notes', { notes: texte })); // la date est ajoutée par changerRelance
}
