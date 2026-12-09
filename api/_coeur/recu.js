// Refonte agenda (lot 1a) — REL9 : UN seul mécanisme « reçu ». Le bouton « Réponse reçue » de l'écran (api/_coeur/api.js,
// action relance_reponse), le tri des mails (même fil, api/_tri_envois.js), la réponse trouvée seule (api/_fermeture.js passerAttentes, REL2), le Oui à une question de doute
// (api/_coeur/api.js, action repondre) et l'outil Claude modifier_relance « repondu » (api/_outils_dossiers.js) appellent tous
// recu() : même état final (copie Notion « Répondu » avec ses dominos, attente de la base fermée « reponse »).
// Sources : cahier des charges agenda REL9 (G47) ; spécifications É3 (« Reçu » est le même mécanisme que la réponse trouvée
// seule) ; plan de tests REL9. Test : tests/recu-unique.test.js (faux Notion, fausse base, aucune vraie donnée).
//
// Ordre : 1. ligne « Fait seul » (seulement pour une fermeture seule : sans elle, pas de fermeture, REL2) ; 2. Notion
// (api/_cascade.js changerRelance « recu » : jamais de PATCH direct) ; 3. base (fermerRelance du cœur). Déjà fermée = rien refait.
// Une panne de Notion arrête une fermeture seule (elle sera refaite au passage suivant) ; pour un geste de l’utilisateur ou de Claude,
// la base est fermée quand même et la panne est dite dans `note` (comme avant : la copie Notion est rattrapée par la synchro).
// Le tri des mails (api/_tri_envois.js recuDuTri : réponse certaine dans le même fil) appelle aussi recu() depuis le 09/12 (C86).
// Reste à part : une attente qui n'existe que dans le cœur (copie Notion ratée) est fermée par mailRecu → reponseLue (index.js).

// même règle que public/dominos.js OUVERTE : un statut vide compte comme ouvert
const ouverte = (r) => !!r && (r.statut === 'En attente' || r.statut === 'Relancé' || !r.statut);

/**
 * @param {any} k cœur (api/_coeur/index.js) ou null si le cœur n'est pas branché
 * @param {{ id?: string|null, notionId?: string|null, row?: any, par?: string, mail?: string|null,
 *   faitSeul?: { resume: string, elements: any[] } | null, changer?: Function, lireNotion?: Function }} o
 */
export async function recu(k, { id = null, notionId = null, row = null, par = 'bouton', mail = null, faitSeul = null, changer, lireNotion } = {}) {
  const base = k && k.base;
  let rc = null;
  if (base && id) rc = await base.un('qg_relances', 'id', id);
  if (base && !rc && notionId) rc = await (await import('./robots.js')).relanceDuCoeur(base, notionId);
  // id du cœur passé comme « notionId » (attente née dans le cœur, RET3) : jamais pris pour un id Notion
  const nid0 = (notionId && !(rc && String(notionId) === String(rc.id)) ? notionId : null) || (rc && rc.notion_id) || null;
  if (!rc && !nid0) return { ok: false, message: 'Attente introuvable' };
  // RET3 (G54, C91) : copie Notion coupée = ni relue ni écrite (sauf lecteur / écrivain donnés par un test)
  const nid = (await import('./copieNotion.js')).sansNotion() && !changer && !lireNotion ? null : nid0;
  if (!rc && !nid) return { ok: false, message: 'Attente introuvable dans Mon QG' };
  const res = /** @type {any} */ ({ ok: true, par, effets: [] });
  let r0 = row;
  // RET3 (C91) : organisation lue dans le cœur = l'attente d'avant vient du cœur (forme d'une ligne Notion), jamais relue dans Notion
  if (nid && !r0 && rc && !lireNotion && (await import('./copieNotion.js')).lectureCoeur()) {
    const l = (await import('./ecrire2.js')).ligneDuCoeur(rc);
    r0 = { ...l, id: nid, statut: rc.statut === 'ouverte' ? l.statut : 'Répondu' };
  }
  if (nid && !r0) {
    const lire = lireNotion || (await import('../_relances.js')).getRelance;
    r0 = await lire(nid).catch((e) => { if (faitSeul || !rc) throw e; res.note = `Copie Notion pas lue (${e.message})`; return null; });
  }
  // 1. REL2 : la ligne « Fait seul » avec la preuve et de quoi revenir en arrière (Annuler), avant toute écriture
  if (faitSeul && base && r0) res.faitSeul = await (await import('./faitSeul.js')).noterFaitSeul(base, { ...r0, rc_id: r0.rc_id || (rc && rc.id) || null }, faitSeul);
  // 2. Notion : statut « Répondu » et dominos (tâche « relancer X » rangée), seulement si elle est encore ouverte
  // relecture G2 : Notion en panne pendant une fermeture seule → la ligne est marquée annulée SANS preuve refusée (rien ne
  // s'affiche, le passage suivant écrit une seule nouvelle ligne) ; l'erreur remonte, l'attente reste ouverte partout
  if (nid && r0 && ouverte(r0)) {
    const chg = changer || (await import('../_cascade.js')).changerRelance;
    try { res.effets = (await chg(nid, 'recu', { row: r0 })).effets || []; }
    catch (e) {
      if (res.faitSeul) await (await import('./faitSeul.js')).annulerSansRefus(base, res.faitSeul, e.message).catch((x) => console.error('fait seul : ligne non retirée', x.message));
      if (faitSeul || !rc) throw e;
      res.note = `Copie Notion pas mise à jour (${e.message}) : rattrapée à la prochaine synchro`; }
  }
  // 3. la base : attente fermée, raison « reponse » (le mail qui l'a fermée gardé s'il est connu)
  if (rc && rc.statut === 'ouverte') res.relance = (await k.fermerRelance(rc.id, 'reponse', mail)).relance;
  else res.relance = rc;
  res.deja = !!(rc ? rc.statut !== 'ouverte' : r0 && !ouverte(r0));
  return res;
}
