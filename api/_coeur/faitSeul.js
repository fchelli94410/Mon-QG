// Refonte agenda (lot 1a) — REL2 : une attente fermée seule laisse une ligne « Fait seul » (qg_historique) avec sa preuve,
// et « Annuler » la remet comme avant. Sources : cahier des charges agenda REL2 (G36, G34) ; spécifications § 4.3
// (« Réponse sûre → « Répondu », ligne « Fait seul » avec la preuve et Annuler ») ; spec technique § 2 (qg_historique) ;
// DC03 point 2 (Annuler dès le lot 1a, au minimum la ligne au journal ; le bouton vient avec l'écran provisoire).
// Test : tests/relances-fermeture.test.js (fausse base, faux Notion, aucune vraie donnée).
//
// La ligne garde dans `avant` tout ce qu'il faut pour revenir : côté Notion (Statut, Envoyé le, Prochaine relance, Nombre de
// relances, Notes), côté base (id de la copie, éléments avant la fermeture). Annuler :
//   1. Notion : action `retour` de changerRelance (api/_cascade.js) : statut et dates d'avant, tâches rangées avec l'attente
//      remises ; si les éléments vivaient dans les Notes (pas de copie dans la base), les Notes d'avant sont remises
//      (la preuve écrite par la fermeture s'en va) ;
//   2. base : copie rouverte (statut ouverte, ferme_* vidés), éléments d'avant remis (la preuve s'en va) ;
//   3. la preuve refusée est gardée (qg_etat REFUS) : elle ne coche plus jamais cet élément ;
//   4. une ligne « fait_seul_annule » : un second Annuler ne refait rien.
// NON COUVERT : une note écrite à la main dans les Notes Notion entre la fermeture et Annuler (attente sans copie dans la base)
// est perdue au retour des Notes d'avant ; la carte « Lire la réponse » n'existe pas ici (fermeture seule = sans carte).

export const ACTION = 'fait_seul';
export const ANNULE = 'fait_seul_annule';
export const REFUS = 'fermeture:refus:'; // + id Notion de l'attente : [{ libelle, texte }] refusés par Annuler

// Preuves d'une fermeture : les éléments cochés, avec le texte et le lien de ce qui les a cochés.
export const preuvesDe = (elements) => (elements || []).filter((e) => e.etat === 'coche').map((e) => ({
  libelle: e.libelle,
  texte: (e.preuve && e.preuve.texte) || (typeof e.preuve === 'string' ? e.preuve : 'déjà noté'),
  genre: (e.preuve && e.preuve.genre) || null,
  lien: (e.preuve && e.preuve.lien) || null,
  quand: (e.preuve && e.preuve.quand) || null,
  etape: e.etape || null
}));

// r = attente telle qu'avant la fermeture (Notion + rc_id et elements si elle a une copie dans la base).
/** @param {any} base @param {any} r @param {{ resume: string, elements: any[], par?: string }} d */
export async function noterFaitSeul(base, r, { resume, elements, par = 'fermeture' }) {
  const avant = {
    notion: { statut: r.statut, envoye_le: r.envoye_le || null, prochaine_relance: r.prochaine_relance || null, nombre_relances: r.nombre_relances || 0, notes: r.notes || '' },
    rc_id: r.rc_id || null,
    elements: Array.isArray(r.elements_base) ? r.elements_base : Array.isArray(r.elements) ? r.elements : null // brut de la base (pas la liste fusionnée)
  };
  return base.inserer('qg_historique', { table_nom: 'qg_relances', element_id: String(r.id), action: ACTION, avant,
    apres: { statut: 'Répondu', objet: r.dossier || null, resume: String(resume || ''), preuves: preuvesDe(elements) }, par, quand: new Date().toISOString() });
}

// Relecture G2 : la fermeture qui suivait la ligne a échoué (Notion en panne) : la ligne est retirée de la liste (ligne
// « fait_seul_annule », echec), SANS preuve refusée (la même preuve refermera l'attente au passage suivant, une seule ligne).
/** @param {any} base @param {any} h la ligne « Fait seul » @param {string} raison */
export async function annulerSansRefus(base, h, raison) {
  return base.inserer('qg_historique', { table_nom: 'qg_relances', element_id: h.element_id, action: ANNULE, avant: h.apres || null, apres: { de: h.id, echec: String(raison || '').slice(0, 200) }, par: 'fermeture', quand: new Date().toISOString() });
}

// Lignes « Fait seul » pas encore annulées (pour l'écran provisoire et le journal), la plus récente d'abord.
/** @param {any} base */
export async function faitsSeuls(base) {
  const h = await base.lire('qg_historique', { action: [ACTION, ANNULE] });
  const annules = new Set(h.filter((x) => x.action === ANNULE).map((x) => String(x.apres && x.apres.de)));
  return h.filter((x) => x.action === ACTION && !annules.has(String(x.id))).sort((a, b) => String(b.quand).localeCompare(String(a.quand)));
}

// Écran provisoire (lot 1a, DC03 point 2 ; spec É7) : les lignes « Fait seul » d'aujourd'hui et des 7 jours d'avant, en mots
// simples, chacune avec son id pour « Annuler » (action annuler_fait_seul). Affichées sur l'accueil (public/jour.js).
/** @param {any} base @param {string} aujourdhui AAAA-MM-JJ */
export async function faitsSeulsVue(base, aujourdhui) {
  const depuis = new Date(aujourdhui + 'T00:00:00Z'); depuis.setUTCDate(depuis.getUTCDate() - 7);
  const jj = (q) => `${String(q).slice(8, 10)}/${String(q).slice(5, 7)}`;
  return (await faitsSeuls(base)).filter((h) => String(h.quand || '') >= depuis.toISOString()).slice(0, 20).map((h) => {
    const a = h.apres || {}, p = (a.preuves || [])[0] || {};
    if (h.table_nom === 'qg_taches') return { id: h.id, titre: `Mise dans « Un jour » : ${String(a.titre || 'une tâche').slice(0, 90)}`, preuve: a.retard ? `En retard depuis ${a.retard} jours` : '', le: h.quand ? jj(h.quand) : '' }; // TAC4
    return { id: h.id, titre: `Réponse trouvée : ${String(a.objet || 'une attente').slice(0, 90)}`, preuve: p.texte ? `Preuve : ${String(p.texte).slice(0, 120)}` : '', le: h.quand ? jj(h.quand) : '' };
  });
}

/** @param {any} base @param {string|number} id @param {{ changer?: Function, par?: string }} [o] */
export async function annulerFaitSeul(base, id, { changer, par = 'ecran' } = {}) {
  const h = await base.un('qg_historique', 'id', id);
  if (!h || h.action !== ACTION) return { ok: false, message: 'Rien à annuler' };
  if (h.table_nom === 'qg_taches') return (await import('./unJour.js')).annulerUnJour(base, h, { par }); // TAC4 : tâche remise dans « Un jour »
  const deja = (await base.lire('qg_historique', { element_id: h.element_id })).some((x) => x.action === ANNULE && String(x.apres && x.apres.de) === String(h.id));
  if (deja) return { ok: true, deja: true, message: 'Déjà annulé' };
  const a = h.avant || {};
  const chg = changer || (await import('../_cascade.js')).changerRelance;
  // 1. Notion d'abord : s'il échoue, rien n'a bougé ; refaire Annuler est sans dégât (retour = valeurs d'avant)
  // RET3 : attente née dans le cœur (élément = id du cœur) : pas de copie Notion à remettre
  if (String(h.element_id) !== String(a.rc_id || '')) await chg(h.element_id, 'retour', { avant: a.notion || {}, ...(a.rc_id ? {} : { remettreNotes: (a.notion && a.notion.notes) || '' }) });
  // 2. la copie dans la base
  if (a.rc_id) {
    const rc = await base.un('qg_relances', 'id', a.rc_id);
    if (rc) await base.modifier('qg_relances', rc.id, { statut: 'ouverte', ferme_raison: null, ferme_par: null, ferme_le: null, ...(Array.isArray(a.elements) ? { elements: a.elements } : {}) }, rc.version);
    if (rc && rc.statut !== 'ouverte') await (await import('./dominosCoeur.js')).attenteRouverte(base, rc.id); // C121 (D7) : tâches rangées avec elle remises (cœur)
  }
  // 3. la preuve refusée est gardée : le passage suivant ne la reprend plus (relecture du 07/12, GRAVE 1)
  const deja2 = (await base.etats(REFUS + h.element_id))[''] || [];
  await base.etatEcrire(REFUS + h.element_id, [...deja2, ...((h.apres && h.apres.preuves) || []).map((p) => ({ libelle: p.libelle, texte: p.texte, quand: p.quand || null, lien: p.lien || null }))]);
  await base.inserer('qg_historique', { table_nom: 'qg_relances', element_id: h.element_id, action: ANNULE, avant: h.apres || null, apres: { de: h.id }, par, quand: new Date().toISOString() });
  return { ok: true, message: 'Remis : l’attente est de nouveau ouverte' };
}
