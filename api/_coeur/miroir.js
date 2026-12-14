// Cœur de Mon QG — copie vers Notion (cahier des charges S7) de ce qui est fait sur le nouvel écran.
// Tant que l'ancienne appli, l'oral et les robots lisent Notion, chaque changement fait dans le cœur y est recopié,
// avec les mêmes « dominos » que l'ancienne appli (ex. tâche d'un mail cochée = le mail est rangé).
// Une copie qui échoue ne bloque jamais l'écran : elle est signalée dans les journaux et la synchro rattrape.
// RET3 (G54, C91) : copie COUPÉE par défaut (api/_coeur/copieNotion.js) : chaque fonction rend null sans lire ni écrire Notion ;
// le commentaire reste noté dans l'historique de la fiche du dossier (cœur). Les idées naissent dans le cœur (fiches.js).
import { sansNotion, lectureCoeur } from './copieNotion.js';

const prudent = async (fn) => { try { return await fn(); } catch (e) { console.warn('copie Notion :', e.message); return null; } };
const parisJour = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());

// Création d'une fiche dans la base « Liste » (création seulement : toute modification passe par _cascade.js)
async function creerFiche(type, t) {
  const { notion, withRetry, config, toProperties } = await import('../_lib.js');
  return prudent(async () => {
    const props = toProperties({ title: t.titre, type, ...(t.date ? { date: { start: t.date } } : {}), ...(t.detail ? { detail: t.detail } : {}) });
    return withRetry(() => notion('pages', 'POST', { parent: { type: 'data_source_id', data_source_id: config().dataSource }, properties: props }));
  });
}

// C78 (09/12) : une idée dictée (« Idée : … ») devient une fiche « Idée » de la base « Liste », celle que lit la revue
// des idées (IDE1, notion.js lireIdees). Renvoie la page créée ({ id, … }) ou null si Notion ne répond pas.
export async function creerIdee(t) {
  if (lectureCoeur()) return t && t.titre ? (await import('./fiches.js')).creerIdee({ titre: t.titre, detail: t.detail || null }) : null; // RET3 : idée gardée dans le cœur
  return t && t.titre ? creerFiche('Idée', { titre: t.titre, detail: t.detail || null }) : null;
}

// C121 : { dominos: false } = la copie ne refait pas les dominos dans Notion (fusion, « Changer », geste de robot)
export async function copierTache(t, quoi, { dominos = true } = {}) {
  if (sansNotion()) return null;
  // nouvelle tâche du nouvel écran ou de l'oral : créée aussi dans Notion (l'ancienne appli la voit)
  if (t && quoi === 'creee' && !t.notion_id) return creerFiche('Tâche', t);
  if (!t || !t.notion_id) return null;
  const { modifierItem } = await import('../_cascade.js');
  const corps = quoi === 'faite' ? { archived: true, faitLe: parisJour() }
    : quoi === 'supprimee' ? { archived: true, faitLe: null, effacer: true }
    : quoi === 'rouverte' ? { archived: false, faitLe: null }
    : quoi === 'deplacee' ? { date: t.date ? { start: t.date } : null }
    : quoi === 'renommee' ? { title: t.titre } // ECR43 : le titre écrit dans la fiche (par _cascade.modifierItem)
    : null;
  if (!corps) return null;
  return prudent(() => modifierItem(t.notion_id, corps, { dominos }));
}

export async function copierRelance(r, quoi, { dominos = true } = {}) {
  if (!r || sansNotion()) return null;
  if (quoi === 'creee') {
    if (r.notion_id) return null;
    const { creerRelance } = await import('../_relances.js');
    return prudent(() => creerRelance({ dossier: r.objet, contact: r.contact, envoye_le: r.envoye_le, prochaine_relance: r.prochaine, canal: 'Mail', notes: 'Ajoutée depuis le nouvel écran de Mon QG' }));
  }
  if (!r.notion_id) return null;
  const { changerRelance } = await import('../_cascade.js');
  const action = quoi === 'reponse' ? 'repondu' : quoi === 'abandon' ? 'clos' : quoi === 'relancee' ? 'relance' : quoi === 'reportee' ? 'date' : null;
  if (!action) return null;
  return prudent(() => changerRelance(r.notion_id, action, { prochaine: r.prochaine, dominos }));
}

// Commentaire : ajouté en paragraphe daté dans la fiche Notion de la tâche, ou dans les notes de la relance.
export async function copierCommentaire(table, el, texte, jourCourt, { ficheId = null } = {}) {
  const ligne = `${jourCourt} : ${texte}`;
  if (!el) return { fiche: null };
  if (el.notion_id && !sansNotion()) {
    if (table === 'qg_taches') {
      const { notion, withRetry } = await import('../_lib.js');
      await prudent(() => withRetry(() => notion(`blocks/${el.notion_id}/children`, 'PATCH', { children: [{ object: 'block', type: 'paragraph', paragraph: { rich_text: [{ type: 'text', text: { content: ligne.slice(0, 1900) } }] } }] })));
    } else {
      const { changerRelance } = await import('../_cascade.js');
      await prudent(() => changerRelance(el.notion_id, 'notes', { notes: texte })); // la date est ajoutée par changerRelance
    }
  }
  // 03/12 (Franck) : le commentaire sert à dire où en est le sujet, pour que Claude le lise sur la fiche.
  // Il est donc aussi noté dans l'historique de la fiche du sujet (projet parent), lue par mon_dossier.
  const fiche = await prudent(() => noterSurFiche(table, el, texte, ficheId));
  return { fiche: fiche || null };
}

// Fiche du sujet d'une tâche (projet parent) ou d'une relance (texte « Projet », nom exact) ; jamais au hasard.
export async function ficheDe(table, el, ficheId = null) {
  if (ficheId) return ficheId;
  if (el && el.dossier_id && /^[0-9a-f-]{32,36}$/i.test(el.dossier_id)) return el.dossier_id;
  if (!el || !el.notion_id || sansNotion()) return null; // RET3 : jamais de lecture Notion pour trouver la fiche
  const { notion, withRetry, toItem } = await import('../_lib.js');
  const page = await withRetry(() => notion('pages/' + el.notion_id));
  if (table === 'qg_taches') return toItem(page).parent || null;
  const p = page.properties || {};
  const nomProjet = ((p.Projet && p.Projet.rich_text) || []).map((t) => t.plain_text || '').join('').trim();
  const parent = ((p['Projet parent'] && p['Projet parent'].relation) || [])[0];
  if (parent) return parent.id;
  if (!nomProjet) return null;
  const { projetsListe, projetDe } = await import('../_relances.js');
  const pr = projetDe(nomProjet, await projetsListe());
  return pr ? pr.id : null;
}

async function noterSurFiche(table, el, texte, ficheId) {
  const id = await ficheDe(table, el, ficheId);
  if (!id) return null;
  const { versDossier, propsMiseAJour, lirePageFiche, ecrirePageFiche } = await import('../_dossiers.js');
  const d = versDossier(await lirePageFiche(id));
  const quoi = String((table === 'qg_taches' ? el.titre : el.objet) || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  const props = propsMiseAJour(d, { note: `${quoi ? quoi + ' : ' : ''}${texte}` });
  delete props['État projet']; // une note ne change pas l'état du sujet
  await ecrirePageFiche(id, props);
  return d.titre;
}

// 03/12 : rattachement au dossier recopié dans Notion (tâche : « Projet parent » ; attente : texte « Projet »)
export async function copierDossier(table, el, dossierId, titre) {
  if (!el || !el.notion_id || !dossierId || sansNotion()) return null;
  const { notion, withRetry } = await import('../_lib.js');
  const props = table === 'qg_taches'
    ? { 'Projet parent': { relation: [{ id: dossierId }] } }
    : { Projet: { rich_text: titre ? [{ type: 'text', text: { content: String(titre).slice(0, 200) } }] : [] } };
  return prudent(() => withRetry(() => notion('pages/' + el.notion_id, 'PATCH', { properties: props })));
}
