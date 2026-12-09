// Cœur de Mon QG — lot 6 de la refonte : vue « reponses » (écran Réponses prêtes, maquette v4 « Réponse prête »).
// Sources : cahier ECR11 (Réponses prêtes = brouillons Outlook liés à une tâche encore ouverte, lus dans le cœur, l'ancien
// circuit Notion n'est plus compté), DON1 (jamais un faux 0, une source illisible est dite en clair), MAI1 (le mail s'ouvre
// dans l'appli Outlook), spec É3 (Mon QG ne supprime jamais un brouillon : Franck seul supprime).
// Règles absolues : l'appli n'envoie JAMAIS rien (aucune demande d’envoi à Outlook) ; elle n'efface jamais rien dans Outlook
// (aucun DELETE) ; aucune écriture Notion. Elle lit les brouillons, et « Modifier » réécrit seulement le texte de la réponse
// dans le brouillon (le reste du brouillon, historique du mail compris, reste tel quel).
// Les liens « brouillon:<id Outlook> » → { tache, titre, cree, traite?, abandonne? } sont écrits par brouillons.js.
// « Pas de réponse » = le lien est marqué « abandonne » (par: ecran) : la réponse sort de la liste et du compteur ; la tâche et
// le brouillon ne bougent pas. « Annuler » retire la marque. Test : tests/lot6.test.js (faux Outlook, aucune vraie donnée).
import { enHtml, idDuMail, POLICE_BROUILLON, CLASSE_REPONSE } from './relanceBrouillon.js';
import { reponsesPretes } from './accueilVue.js';
import { avantDelai } from './toutVue.js';

const G = 'https://graph.microsoft.com/v1.0';
const PREFIXE = 'brouillon:';
export const LIMITE_OUTLOOK_MS = 4000;
export const MAX_REPONSES = 20;

const court = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };
const entites = (s) => String(s).replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const norme = (s) => String(s || '').replace(/\r/g, '').replace(/[ \t\u00a0]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
const sansObjetRe = (s) => String(s || '').replace(/^\s*((re|tr|fw|fwd)\s*:\s*)+/i, '').trim();

// Le bloc écrit par Mon QG en tête du brouillon (enHtml, relanceBrouillon.js) : il est la « réponse ». Le reste du brouillon
// (signature, historique) n'est jamais touché. Le texte doit être le PREMIER contenu du corps : sinon Franck l'a changé dans
// Outlook et Mon QG ne le réécrit plus (il le dit et propose d'ouvrir Outlook).
// Repère du bloc : la classe « monqg-reponse » posée par enHtml ; pour les brouillons faits avant elle, la police réglée dans
// config/organisation.json (famille puis taille dans le style, Outlook pouvant réécrire guillemets et espaces). Rien en dur.
const echapRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** @param {{ famille: string, taille: string }} [p] police des brouillons */
export function blocRe(p = POLICE_BROUILLON) {
  const reperes = [`class="[^"]*\\b${CLASSE_REPONSE}\\b[^"]*"`];
  if (p && p.famille && p.taille) reperes.push(`style="[^"]*${echapRe(p.famille)}[^"]*${echapRe(p.taille)}(?:\\.0)?pt[^"]*"`);
  return new RegExp(`(<body[^>]*>\\s*)?<div(?=[^>]*(?:${reperes.join('|')}))[^>]*>([\\s\\S]*?)<\\/div>\\s*<br\\s*\\/?>`, 'i');
}
const BLOC = blocRe();

/** Le texte de la réponse écrite par Mon QG dans le corps HTML d'un brouillon, ou null (changé dans Outlook). */
export function texteReponse(html) {
  const h = String(html || '');
  const m = BLOC.exec(h);
  if (!m) return null;
  const avant = h.slice(0, m.index + (m[1] ? m[1].length : 0)).replace(/<head[\s\S]*?<\/head>/i, '').replace(/<[^>]+>/g, '').trim();
  if (avant || (/<body/i.test(h) && !m[1])) return null; // du texte avant le bloc : la réponse a été changée dans Outlook
  if (/<\/?div/i.test(m[2])) return null; // des blocs dans la réponse : elle a été mise en forme dans Outlook
  return entites(m[2].replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''));
}

/** Le corps HTML avec la nouvelle réponse à la place de l'ancienne ; null si la réponse n'est plus reconnue. */
export function remplacerReponse(html, texte) {
  const h = String(html || '');
  if (texteReponse(h) === null) return null;
  return h.replace(BLOC, (tout, corps) => `${corps || ''}${enHtml(texte)}`);
}

/** Liens encore « prêts » : tâche ouverte, ni envoyés, ni supprimés, ni « Pas de réponse ». Le plus ancien d'abord. */
export function liensPrets(liens, tachesOuvertes) {
  const ouvertes = new Map((tachesOuvertes || []).filter((t) => t && (t.statut || 'ouverte') === 'ouverte').map((t) => [t.id, t]));
  return Object.entries(liens || {}).filter(([, l]) => l && l.tache && !l.traite && !l.abandonne && ouvertes.has(l.tache))
    .map(([id, l]) => ({ id, lien: l, tache: ouvertes.get(l.tache) }))
    .sort((a, b) => String(a.lien.cree || '').localeCompare(String(b.lien.cree || '')));
}

/** Lecture Outlook par défaut (jeton du serveur ; jamais d'écriture ici). */
async function outlookParDefaut() {
  const { jetonServeur } = await import('../_tri.js');
  const at = await jetonServeur();
  if (!at) throw new Error('Outlook pas connecté');
  return {
    lire: async (chemin) => {
      const r = await fetch(G + chemin, { headers: { Authorization: 'Bearer ' + at, Prefer: 'IdType="ImmutableId"' } });
      if (!r.ok) return { statut: r.status };
      return { statut: 200, json: await r.json() };
    },
    ecrire: async (chemin, corps) => {
      const r = await fetch(G + chemin, { method: 'PATCH', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json', Prefer: 'IdType="ImmutableId"' }, body: JSON.stringify(corps) });
      return { statut: r.ok ? 200 : r.status };
    }
  };
}

// Une réponse : le brouillon (texte, lien, destinataire) et le mail reçu (de qui, en bref). Une lecture ratée n'efface rien :
// la ligne reste, avec le titre de la tâche, et `lu: false`.
async function lireUne(o, { id, lien, tache }) {
  /** @type {any} */
  const base = { id, tache_id: tache.id, titre: court(lien.titre || tache.titre || 'Réponse', 120), cree: lien.cree || null, de: null, objet: null, en_bref: null, reponse: null, modifiable: false, lien: null, lu: false };
  const b = await o.lire(`/me/messages/${encodeURIComponent(id)}?$select=subject,body,bodyPreview,toRecipients,webLink,isDraft`);
  if (b.statut === 404) return { ...base, absent: true }; // supprimé par Franck : brouillons.js le notera au prochain passage
  if (b.statut !== 200) return base;
  const m = b.json || {};
  if (m.isDraft === false) return { ...base, envoye: true }; // déjà parti : brouillons.js coche la tâche au prochain passage
  const dest = ((m.toRecipients || [])[0] || {}).emailAddress || {};
  const texte = texteReponse(m.body && m.body.content);
  /** @type {any} */
  const r = { ...base, lu: true, lien: m.webLink || null, objet: court(sansObjetRe(m.subject), 120) || null, de: court(dest.name || dest.address || '', 80) || null,
    reponse: texte === null ? null : texte.slice(0, 6000), modifiable: texte !== null, apercu: texte === null ? court(m.bodyPreview, 255) || null : null };
  const mid = idDuMail(tache);
  if (mid) {
    const recu = await o.lire(`/me/messages/${encodeURIComponent(mid)}?$select=from,subject,bodyPreview,receivedDateTime`).catch(() => ({ statut: 0 }));
    if (recu.statut === 200 && recu.json) {
      const de = (recu.json.from || {}).emailAddress || {};
      r.de = court(de.name || de.address || r.de || '', 80) || r.de;
      r.en_bref = court(recu.json.bodyPreview, 220) || null;
      r.recu_le = recu.json.receivedDateTime || null;
    }
  }
  if (!r.en_bref && tache.detail) r.en_bref = court(String(tache.detail).replace(/https?:\/\/\S+/g, ''), 220) || null;
  return r;
}

/**
 * Vue « reponses ».
 * @param {any} c le cœur (c.base)
 * @param {{ taches: any[] }} d données D3 déjà lues (tâches ouvertes)
 * @param {string} auj jour de Paris
 * @param {{ outlook?: (() => Promise<any>) | null, limite?: number }} [opt]
 */
export async function vueReponses(c, d, auj, { outlook = null, limite = LIMITE_OUTLOOK_MS } = {}) {
  const manque = [];
  const liens = await c.base.etats(PREFIXE).catch(() => null);
  if (!liens) return { aujourdhui: auj, total: null, reponses: null, manque: [{ source: 'D3', texte: 'Réponses prêtes : je n’arrive pas à les lire pour l’instant.' }] };
  const tous = liensPrets(liens, d.taches);
  const prets = tous.slice(0, MAX_REPONSES);
  let o = null;
  if (prets.length) {
    try { o = await (outlook || outlookParDefaut)(); } catch { manque.push({ source: 'D1', texte: 'Outlook ne répond pas : le texte des réponses n’est pas lu pour l’instant.' }); }
  }
  const lues = await Promise.all(prets.map((p) => (o ? avantDelai(lireUne(o, p), limite).catch(() => null) : Promise.resolve(null))
    .then((r) => r || { id: p.id, tache_id: p.tache.id, titre: court(p.lien.titre || p.tache.titre || 'Réponse', 120), cree: p.lien.cree || null, de: null, objet: null, en_bref: null, reponse: null, modifiable: false, lien: null, lu: false })));
  if (o && lues.some((r) => !r.lu && !r.absent && !r.envoye)) manque.push({ source: 'D1', texte: 'Outlook n’a pas tout donné : certaines réponses sont montrées sans leur texte.' });
  const reponses = lues.filter((r) => !r.absent && !r.envoye);
  // total = toutes les réponses prêtes (même compte que l'accueil), pas seulement les 20 montrées
  const total = tous.length - (lues.length - reponses.length);
  return { aujourdhui: auj, total, montrees: reponses.length, reponses, manque };
}

// ---------- Gestes (action du cœur) ----------
async function lienPret(c, id) {
  const l = (await c.base.etats(PREFIXE + id))[''];
  if (!l || !l.tache) return { l: null, message: 'Cette réponse n’existe plus' };
  if (l.traite) return { l: null, message: 'Cette réponse est déjà partie' };
  return { l };
}

/**
 * « Modifier » : le texte de la réponse est réécrit dans le brouillon Outlook. Jamais envoyé, rien d'effacé.
 * @param {any} c @param {string} id @param {string} texte @param {{ outlook?: (() => Promise<any>) | null, avant?: string }} [opt]
 */
export async function modifierReponse(c, id, texte, { outlook = null, avant = undefined } = {}) {
  const t = String(texte || '').replace(/\r/g, '').trim().slice(0, 6000);
  if (!t) return { ok: false, message: 'La réponse est vide' };
  const { l, message } = await lienPret(c, String(id || ''));
  if (!l) return { ok: false, message };
  let o;
  try { o = await (outlook || outlookParDefaut)(); } catch { return { ok: false, message: 'Outlook ne répond pas, réessaie dans un moment' }; }
  const b = await o.lire(`/me/messages/${encodeURIComponent(id)}?$select=body,isDraft`);
  if (b.statut === 404) return { ok: false, message: 'Brouillon introuvable dans Outlook (supprimé ?)' };
  if (b.statut !== 200) return { ok: false, message: `Outlook ne répond pas (${b.statut}), réessaie dans un moment` };
  if (b.json && b.json.isDraft === false) return { ok: false, message: 'Cette réponse est déjà partie' };
  const actuel = b.json && b.json.body && b.json.body.content;
  // ce que l'écran montrait (texte_avant) doit être encore ce qu'il y a dans Outlook : sinon on n'écrase pas une modification faite là-bas
  if (typeof avant === 'string' && texteReponse(actuel) !== null && norme(texteReponse(actuel)) !== norme(avant)) return { ok: false, change: true, message: 'Changée dans Outlook entre-temps : actualise pour voir la nouvelle version' };
  const html = remplacerReponse(actuel, t);
  if (html === null) return { ok: false, message: 'Cette réponse a été changée dans Outlook : corrige-la là-bas' };
  const p = await o.ecrire(`/me/messages/${encodeURIComponent(id)}`, { body: { contentType: 'HTML', content: html } });
  if (p.statut !== 200) return { ok: false, message: `Outlook refuse la modification (${p.statut})` };
  await c.base.etatEcrire(PREFIXE + id, { ...l, modifie: new Date().toISOString() });
  return { ok: true, message: 'Réponse modifiée dans le brouillon Outlook (rien n’est parti)', reponse: t };
}

/**
 * « Pas de réponse » (ou « Annuler » : annuler = true). La tâche et le brouillon Outlook ne bougent pas.
 * @param {any} c @param {string} id @param {{ annuler?: boolean }} [opt]
 */
export async function pasDeReponse(c, id, { annuler = false } = {}) {
  const { l, message } = await lienPret(c, String(id || ''));
  if (!l) return { ok: false, message };
  if (annuler) {
    if (!l.abandonne) return { ok: true, message: 'Remise' };
    const { abandonne, abandonne_par, ...reste } = l;
    await c.base.etatEcrire(PREFIXE + id, reste);
    return { ok: true, message: 'Remise dans les réponses prêtes' };
  }
  if (l.abandonne) return { ok: true, deja: true, message: 'Déjà retirée' };
  await c.base.etatEcrire(PREFIXE + id, { ...l, abandonne: new Date().toISOString(), abandonne_par: 'ecran' });
  return { ok: true, message: 'Retirée des réponses prêtes. Le brouillon reste dans Outlook.' };
}

/** Le même compte que le compteur de l'accueil (accueilVue.reponsesPretes), pour vérifier l'accord des deux. */
export const compteAccueil = reponsesPretes;
