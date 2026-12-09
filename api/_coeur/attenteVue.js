// Cœur de Mon QG — lot 3 de la refonte : vue « attente » (écrans J'attends, fiche d'une attente, fiche d'une échéance ;
// maquette v4 écrans 08, 12 et 13 ; spec É3 « Relance due » et « Échéance », § 4.2, § 4.3).
// Sources : cahier REL5 (relance due 5 jours ouvrés après l'envoi), REL6 (brouillon prêt, « Documents non vérifiés depuis… »
// écrit au-dessus du bouton), REL9 (« Reçu » = recu() de api/_coeur/recu.js, action relance_reponse, jamais un PATCH direct),
// ECR11 / DON1 (jamais un faux 0 : illisible = null et dit dans « manque »), DOS5 (nom du dossier), décision C66 (style Things).
// Lecture seule : la base Relances du cœur (qg_relances, copie de la base Notion « Relances »), son historique (qg_historique)
// et la marque du brouillon (qg_etat « relance-brouillon:<id> », api/_coeur/relancesDues.js). Rien n'est écrit ici.
//   GET ?op=coeur&vue=attente          → { aujourdhui, total, pretes, attentes: [...] } (la plus ancienne en haut)
//   GET ?op=coeur&vue=attente&id=<id>  → la fiche (genre 'relance' ou 'echeance'), ou { introuvable, message }
// Test : tests/lot3-attente.test.js (base en mémoire, aucune vraie donnée).
import { ecartJours } from './dates.js';
import { CLE as CLE_BROUILLON, relanceDue } from './relancesDues.js';
import { cleDossier } from './dossiersVue.js';
import { creeParMonQG } from './raisons.js';
import { nomsDesFiches } from './ligneInfos.js';

export const INTROUVABLE_ATTENTE = 'Cette attente n’existe plus';
const ouverte = (r) => !!r && (r.statut || 'ouverte') === 'ouverte';
/** « Société X (via le site) ; autre » → « Société X » : le nom seul, comme la liste du jour (regles.js tableau). */
export const nomContact = (c) => String(c || '').replace(/<[^>]*>/g, '').replace(/\s*[(;–,].*$/, '').trim();
const jour = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(String(iso || '')) ? String(iso).slice(0, 10) : null);

/** Les éléments attendus (« A, B et C ») : reçu (coche), devenu une tâche, ou encore attendu. */
export function elementsLisibles(r) {
  return (Array.isArray(r && r.elements) ? r.elements : []).filter((e) => e && e.libelle).map((e) => ({
    libelle: String(e.libelle).slice(0, 160),
    etat: e.etat === 'coche' ? 'recu' : (e.etat === 'tache' || e.etat === 'a_envoyer') ? 'tache' : 'attendu',
    preuve: e.etat === 'coche' && e.preuve ? String(e.preuve).slice(0, 200) : null,
    le: jour(e.le)
  }));
}

/** Le brouillon de relance encore valable : préparé pour la date de relance actuelle (sinon il est périmé). */
export function brouillonDe(r, marques) {
  const m = marques && r && marques[r.id];
  if (!m || !r || m.prochaine !== r.prochaine) return null;
  return { le: jour(m.le), lien: m.lien || null, avertissement: m.avertissement || null };
}

/** Une ligne de « J'attends » (une seule sous-ligne courte, façon Things : contact · dossier ; le reste dans la carte). */
export function ligneAttente(r, auj, { marques = {}, noms = {} } = {}) {
  const els = elementsLisibles(r);
  const b = brouillonDe(r, marques);
  return {
    id: r.id,
    genre: 'relance',
    titre: String(r.objet || '').trim() || 'Sans objet',
    contact: nomContact(r.contact) || null,
    dossier: (r.dossier_id && noms[cleDossier(r.dossier_id)]) || null,
    dossier_id: r.dossier_id || null,
    envoye_le: jour(r.envoye_le),
    jours: r.envoye_le ? Math.max(0, ecartJours(jour(r.envoye_le), auj)) : null,
    prochaine: r.prochaine || null,
    due: relanceDue(r, auj),
    nb_relances: Number(r.nb_relances) || 0,
    relance_prete: !!b,
    brouillon: b,
    elements: els,
    recus: els.filter((e) => e.etat === 'recu').length,
    mail: r.mail_lien || null
  };
}

/** La plus ancienne en haut (date d'envoi, puis titre) ; une attente sans date d'envoi va en bas. */
export const trierAttentes = (l) => [...l].sort((a, b) => String(a.envoye_le || '9999').localeCompare(String(b.envoye_le || '9999')) || a.titre.localeCompare(b.titre, 'fr'));

const lireMarques = async (base, manque) => {
  try { return (await base.etats(CLE_BROUILLON)) || {}; } catch { manque.push({ source: 'D3', texte: 'Relances prêtes : je n’arrive pas à les lire.' }); return null; }
};
const lireNoms = async (base) => { try { return await nomsDesFiches(base); } catch { return {}; } };

/**
 * Écran 08 « J'attends » : les attentes ouvertes (jamais les échéances), la plus ancienne en haut.
 * @param {any} c le cœur @param {{ relances: any[] }} d données D3 (ouvertes) @param {string} auj jour de Paris
 */
export async function vueAttends(c, d, auj) {
  const manque = [];
  const relances = Array.isArray(d && d.relances) ? d.relances : null;
  if (!relances) return { aujourdhui: auj, total: null, pretes: null, attentes: null, manque: [{ source: 'D3', texte: 'Je n’arrive pas à lire tes attentes.' }] };
  const [marques, noms] = await Promise.all([lireMarques(c.base, manque), lireNoms(c.base)]);
  const attentes = trierAttentes(relances.filter((r) => ouverte(r) && r.genre !== 'echeance').map((r) => ligneAttente(r, auj, { marques: marques || {}, noms })));
  return { aujourdhui: auj, total: attentes.length, pretes: marques ? attentes.filter((a) => a.relance_prete).length : null, attentes, manque };
}

// L'historique de l'attente en mots simples (seulement ce qui aide à comprendre où on en est)
const RECITS = {
  creee: () => 'Mon QG a noté l’attente',
  relancee: () => 'Relance envoyée',
  reportee: (h) => (h.apres && h.apres.prochaine ? `Relance prévue le ${jjmm(h.apres.prochaine)}` : 'Relance déplacée'),
  'accuse-reception': () => 'Accusé de réception (l’attente reste ouverte)',
  fusionnee: () => 'Même demande retrouvée dans un autre mail',
  fermee: (h) => (h.apres && h.apres.statut === 'fermee' ? 'Attente fermée' : null)
};
const jjmm = (j) => `${String(j).slice(8, 10)}/${String(j).slice(5, 7)}`;

/** Ce qui s'est passé : l'envoi, les traces de l'historique, le brouillon ; puis la prochaine relance (à venir). */
export function histoire(r, historique, brouillon, auj) {
  const l = [];
  if (r.envoye_le) l.push({ texte: r.genre === 'echeance' ? 'Échéance notée' : 'Demande envoyée', jour: jour(r.envoye_le) });
  for (const h of [...(historique || [])].sort((a, b) => String(a.quand || '').localeCompare(String(b.quand || '')))) {
    const f = RECITS[h.action];
    const texte = f ? f(h) : null;
    if (texte && !(h.action === 'creee' && r.genre === 'echeance')) l.push({ texte, jour: jour(h.quand) });
  }
  if (brouillon) l.push({ texte: 'Relance prête dans Outlook', jour: brouillon.le });
  if (ouverte(r) && r.genre !== 'echeance' && r.prochaine && !brouillon) l.push({ texte: r.prochaine <= auj ? 'Relance à préparer' : 'Prochaine relance', jour: r.prochaine, a_venir: true });
  return l.slice(-8);
}

/**
 * Écrans 12 et 13 : la fiche d'une attente ou d'une échéance.
 * @param {any} c le cœur @param {string} id @param {string} auj
 */
export async function vueFicheAttente(c, id, auj) {
  const manque = [];
  const r = id ? await c.base.un('qg_relances', 'id', id) : null;
  if (!r) return { id, introuvable: true, message: INTROUVABLE_ATTENTE };
  const [marques, noms, historique] = await Promise.all([
    lireMarques(c.base, manque), lireNoms(c.base),
    c.base.lire('qg_historique', { element_id: r.id }).catch(() => { manque.push({ source: 'D3', texte: 'Historique de l’attente : illisible pour l’instant.' }); return []; })
  ]);
  const dossier = r.dossier_id ? { id: r.dossier_id, nom: noms[cleDossier(r.dossier_id)] || null } : null;
  const commun = { id: r.id, titre: String(r.objet || '').trim() || 'Sans objet', ouverte: ouverte(r), ferme_raison: r.ferme_raison || null, dossier, contact: nomContact(r.contact) || null,
    mail: r.mail_lien || null, cree_par_monqg: creeParMonQG(r), aujourdhui: auj, manque };
  if (r.genre === 'echeance') {
    const ecart = r.prochaine ? ecartJours(auj, r.prochaine) : null; // > 0 : dans N jours ; < 0 : dépassée
    return { ...commun, genre: 'echeance', date_limite: r.prochaine || null, dans: ecart, histo: histoire(r, historique, null, auj) };
  }
  const l = ligneAttente(r, auj, { marques: marques || {}, noms });
  return { ...commun, genre: 'relance', envoye_le: l.envoye_le, jours: l.jours, prochaine: l.prochaine, due: l.due, nb_relances: l.nb_relances,
    elements: l.elements, brouillon: l.brouillon, histo: histoire(r, historique, l.brouillon, auj) };
}
