// Cœur de Mon QG — lot 5 de la refonte : écran Dossiers (maquette v4 écran 07, spec É5) et nombre de dossiers de l'accueil
// (DOS1, ECR11, décision C34 : « en cours » = au moins une tâche ouverte rattachée, tirets ignorés).
// Les fiches dossiers sont lues SEULEMENT dans le cœur (qg_etat « fiche:<id> », tenues à jour par api/_coeur/fiches.js) :
// jamais dans Notion, ni ici ni dans la vue « jour » (DOS1). Fiches pas encore copiées dans le cœur, ou cœur illisible :
// null, l'écran affiche « ? » et le dit (DON1), jamais un faux 0.
//   - nombreEnCours : le chiffre de l'accès « Dossiers » de l'accueil ;
//   - vueDossiers : les 3 groupes (À toi = en cours, En attente, Pas encore lancé), chaque dossier avec son anneau
//     (étapes faites / prévues, DOS3) et la prochaine chose ;
//   - vueDossier : la fiche d'un dossier (objectif, note, prochaine étape, tâches à faire, attentes, dernières étapes faites) ;
//   - finir : « Dossier fini » (règle M3 : attentes ouvertes fermées et copiées vers Notion par _cascade, tâches encore
//     ouvertes montrées, jamais fermées en silence).
// Tests : tests/lot5-dossiers.test.js.
import { cartesVisibles } from './carteClaire.js'; // C153
import { cleDossier, etapesDossier, barre, groupeDe } from './dossiersVue.js';
import { ecartJours } from './dates.js';
import { heureDe } from './ligneInfos.js';
import { lienMail } from './regles.js';

const props = (v) => (v && v.properties) || {};
const texteDe = (p) => ((p && (p.title || p.rich_text)) || []).map((x) => x.plain_text ?? ((x.text && x.text.content) || '')).join('').trim();
const choixDe = (p) => (p && p.select && p.select.name) || '';
const estDossier = (v) => choixDe(props(v).Type) === 'Projet' && !(props(v)['Archivé'] || {}).checkbox;
const termine = (etat) => /termin|clos|archiv|abandon/i.test(etat || '');
const nomSeul = (c) => String(c || '').replace(/<[^>]*>/g, '').replace(/\s*[(;–,].*$/, '').trim();
const jourDe = (iso) => (iso ? String(iso).slice(0, 10) : null);
export const INTROUVABLE = 'Ce dossier n’existe plus dans Mon QG';
export const PAS_COPIEES = 'Tes dossiers ne sont pas encore copiés dans Mon QG. Réessaie dans un moment.';
export const ILLISIBLES = 'Je n’arrive pas à lire tes dossiers. Réessaie dans un moment.';

/** Une fiche du cœur (forme page Notion) → { id, titre, etat, detail, lien, cree }. */
export function ficheEnDossier(v) {
  const p = props(v);
  return { id: v.id, titre: texteDe(p['Élément']) || 'Sans titre', etat: choixDe(p['État projet']), detail: texteDe(p['Détail']), lien: v.url || null, cree: v.cree || null };
}

/**
 * Fiches dossiers du cœur (ouvertes, ni archivées, ni finies), avec la raison quand elles manquent : PAS_COPIEES (import
 * jamais fait, même s'il traîne des fiches : pas de faux nombre) ou ILLISIBLES (lecture en panne). Jamais une liste vide à la
 * place. @param {any} base @param {{ avecFinis?: boolean }} [o] @returns {Promise<{ fiches: any[] | null, erreur: string | null }>}
 */
export async function lireFiches(base, { avecFinis = false } = {}) {
  try {
    const [fiches, imp, finis] = await Promise.all([base.etats('fiche:'), base.etats('fiches:import'), base.etats('dossier-fini:').catch(() => ({}))]);
    if (!(imp || {})['']) return { fiches: null, erreur: PAS_COPIEES }; // jamais copiées : inconnu, pas « 0 dossier »
    const valeurs = Object.values(fiches || {}).filter((v) => v && v.id);
    const fini = new Set(Object.keys(finis || {}).map(cleDossier));
    const liste = valeurs.filter(estDossier).map((v) => ({ ...ficheEnDossier(v), fini: fini.has(cleDossier(v.id)) }))
      .filter((d) => avecFinis || (!d.fini && !termine(d.etat)));
    return { fiches: liste, erreur: null };
  } catch { return { fiches: null, erreur: ILLISIBLES }; }
}

/** Les fiches seules ; null = pas copiées ou illisibles. @param {any} base @param {{ avecFinis?: boolean }} [o] */
export async function fichesDuCoeur(base, o = {}) { return (await lireFiches(base, o)).fiches; }

/** DOS1 / ECR11 : nombre de dossiers en cours (au moins une tâche ouverte rattachée) ; illisible : null. */
export async function nombreEnCours(base, tachesOuvertes) {
  if (!Array.isArray(tachesOuvertes)) return null;
  const fiches = await fichesDuCoeur(base);
  if (!fiches) return null;
  const avecTache = new Set(tachesOuvertes.filter((t) => t && (t.statut || 'ouverte') === 'ouverte' && t.dossier_id).map((t) => cleDossier(t.dossier_id)));
  return fiches.filter((f) => avecTache.has(cleDossier(f.id))).length;
}

// La première tâche à faire (retard puis date, sans date en dernier) et l'attente la plus ancienne
const parDate = (a, b) => String(a.date || '9999').localeCompare(String(b.date || '9999')) || (a.ordre ?? 1e9) - (b.ordre ?? 1e9) || String(a.titre || '').localeCompare(String(b.titre || ''), 'fr');
const depuisAttente = (r) => jourDe(r.envoye_le || r.cree_le);
const parAnciennete = (a, b) => String(depuisAttente(a) || '9999').localeCompare(String(depuisAttente(b) || '9999'));
const joursDepuis = (r, auj) => { const d = depuisAttente(r); return d ? Math.max(0, ecartJours(d, auj)) : null; };

/** La prochaine chose d'un dossier : { genre: 'tache', titre } ou { genre: 'attente', qui, jours }, ou null. */
export function prochaineDe(e, auj) {
  const t = [...e.taches].sort(parDate)[0];
  if (t) return { genre: 'tache', id: t.id, titre: t.titre, retard: t.date && t.date < auj ? ecartJours(t.date, auj) : 0 }; // C122 (D3) : le retard se voit dans la liste
  const r = [...e.attentes].sort(parAnciennete)[0];
  return r ? { genre: 'attente', id: r.id, qui: nomSeul(r.contact) || null, objet: r.objet || '', jours: joursDepuis(r, auj) } : null;
}

/**
 * La page Dossiers. @param {any} c le cœur @param {string} auj (jour de Paris)
 * @returns {Promise<{ aujourdhui: string, groupes: null | Record<string, any[]>, en_cours: number | null, erreur?: string, manque: any[] }>}
 */
export async function vueDossiers(c, auj) {
  const [lu, taches, relances, objectifs] = await Promise.all([lireFiches(c.base), c.base.lire('qg_taches').then(cartesVisibles).catch(() => null), c.base.lire('qg_relances').catch(() => null), c.base.etats('objectif:').catch(() => ({}))]);
  const fiches = lu.fiches;
  if (!fiches || !taches || !relances) {
    const erreur = !fiches ? (lu.erreur || ILLISIBLES) : 'Je n’arrive pas à lire tes tâches et tes attentes.';
    return { aujourdhui: auj, groupes: null, en_cours: null, erreur, manque: [{ source: 'D3', texte: erreur }] };
  }
  const obj = Object.fromEntries(Object.entries(objectifs || {}).map(([k, v]) => [cleDossier(k), v && v.texte]));
  /** @type {Record<string, any[]>} */
  const groupes = { en_cours: [], en_attente: [], pas_commences: [] };
  for (const f of fiches) {
    const e = etapesDossier(f.id, taches, relances);
    const p = prochaineDe(e, auj);
    groupes[groupeDe(e)].push({ id: f.id, titre: f.titre, objectif: obj[cleDossier(f.id)] || null, barre: barre(e), prochaine: p,
      date: p && p.genre === 'tache' ? String((e.taches.find((t) => t.id === p.id) || {}).date || '9999') : '9999' });
  }
  // À toi : la prochaine tâche la plus pressée d'abord ; En attente : l'attente la plus ancienne d'abord ; sinon par nom
  const nom = (a, b) => a.titre.localeCompare(b.titre, 'fr');
  const tri = { en_cours: (a, b) => a.date.localeCompare(b.date) || nom(a, b), en_attente: (a, b) => (b.prochaine?.jours || 0) - (a.prochaine?.jours || 0) || nom(a, b), pas_commences: nom };
  for (const k of Object.keys(groupes)) groupes[k] = groupes[k].sort(tri[k]).map(({ date, ...x }) => x);
  return { aujourdhui: auj, groupes, en_cours: groupes.en_cours.length, manque: [] };
}

/** Une tâche du dossier à la forme d'une ligne de l'accueil (case, carte dépliée, fiche). */
const ligneDe = (t, f, auj) => ({ genre: 'tache', id: t.id, titre: t.titre, detail: t.detail || '', date: t.date || null, ordre: t.ordre ?? null,
  retard: t.date && t.date < auj ? ecartJours(t.date, auj) : 0, heure: heureDe(t.detail), mail: lienMail(t), dossier: f.titre, dossier_id: f.id, cree_le: t.cree_le || null });
const initiales = (qui) => (String(qui || '').match(/[A-Za-zÀ-ÿ0-9]+/g) || []).slice(0, 2).map((m) => m[0].toUpperCase()).join('') || '?';

/** C146 : la 1re chose écrite après « Prochaine étape : » dans les notes (texte recopié, rien d'inventé) ; null sinon. @param {any} note */
export const etapeEcrite = (note) => { const m = /Prochaine étape\s*:\s*([^\n;]+)/.exec(String(note || '')); return (m && m[1].trim()) || null; };

/** La fiche d'un dossier. @param {any} c @param {string} id @param {string} auj */
export async function vueDossier(c, id, auj) {
  const lu = await lireFiches(c.base, { avecFinis: true });
  const fiches = lu.fiches;
  if (!fiches) return { introuvable: true, message: lu.erreur };
  const f = fiches.find((x) => cleDossier(x.id) === cleDossier(id));
  if (!id || !f) return { introuvable: true, message: INTROUVABLE };
  const [taches, relances, objectifs] = await Promise.all([c.base.lire('qg_taches').then(cartesVisibles), c.base.lire('qg_relances'), c.base.etats('objectif:').catch(() => ({}))]);
  const e = etapesDossier(f.id, taches, relances);
  const k = cleDossier(f.id);
  const objectif = Object.entries(objectifs || {}).find(([x]) => cleDossier(x) === k);
  const faites = taches.filter((t) => cleDossier(t.dossier_id) === k && t.statut === 'faite' && t.fait_le).sort((a, b) => String(b.fait_le).localeCompare(String(a.fait_le)));
  return {
    aujourdhui: auj, id: f.id, titre: f.titre, note: f.detail || '', objectif: (objectif && objectif[1] && objectif[1].texte) || null, fini: !!f.fini || termine(f.etat),
    groupe: groupeDe(e), barre: barre(e), prochaine: prochaineDe(e, auj), etape: f.fini ? null : etapeEcrite(f.detail),
    lignes: [...e.taches].sort((a, b) => ((b.date && b.date < auj) ? 1 : 0) - ((a.date && a.date < auj) ? 1 : 0) || parDate(a, b)).map((t) => ligneDe(t, f, auj)),
    attentes: [...e.attentes].sort(parAnciennete).map((r) => ({ id: r.id, genre: r.genre === 'echeance' ? 'echeance' : 'relance', qui: nomSeul(r.contact) || null, initiales: initiales(nomSeul(r.contact)),
      objet: r.objet || '', jours: joursDepuis(r, auj), prochaine: r.prochaine || null })),
    faites: faites.slice(0, 5).map((t) => ({ id: t.id, titre: t.titre, le: jourDe(t.fait_le) })), nb_faites: faites.length
  };
}

/**
 * « Dossier fini » (M3, D7) : l'état dossier-fini, les attentes ouvertes du dossier fermées (copie Notion par _cascade,
 * jamais un PATCH direct), les tâches encore ouvertes renvoyées pour être montrées. @param {any} c @param {string} id
 * @param {{ copier?: ((r: any, quoi: string, o?: { dominos?: boolean }) => Promise<any>) | null }} [o]
 */
export async function finir(c, id, { copier = null } = {}) {
  const lu = await lireFiches(c.base, { avecFinis: true });
  const fiches = lu.fiches;
  const f = fiches && fiches.find((x) => cleDossier(x.id) === cleDossier(id));
  if (!f) return { ok: false, message: fiches ? INTROUVABLE : lu.erreur };
  const k = cleDossier(f.id);
  const ouvertesDe = async () => cartesVisibles(await c.base.lire('qg_taches', { statut: 'ouverte' })).filter((t) => cleDossier(t.dossier_id) === k).map((t) => ({ id: t.id, titre: t.titre }));
  if (f.fini) return { ok: true, deja: true, message: 'Ce dossier est déjà fini', fini: true, attentes_fermees: 0, taches_ouvertes: await ouvertesDe() }; // 2e envoi : rien réécrit
  const ouvertes = (await c.base.lire('qg_relances', { statut: 'ouverte' })).filter((r) => cleDossier(r.dossier_id) === k);
  const r = await c.finirDossier(f.id, f.titre);
  // id écrit autrement (sans tirets) : finirDossier compare l'id tel quel, les autres attentes du dossier sont fermées ici
  const restent = (await c.base.lire('qg_relances', { statut: 'ouverte' })).filter((x) => cleDossier(x.dossier_id) === k);
  for (const x of restent) await c.fermerRelance(x.id, 'dossier_fini', null, { dominos: false }); // C121 : D4 inchangé
  const copie = copier || (await import('./miroir.js')).copierRelance;
  for (const x of ouvertes) await copie(x, 'abandon', { dominos: false }).catch((e) => { console.warn('dossier fini : copie Notion de l’attente ratée', x.id, e && e.message); return null; }); // « Clos » par _cascade.changerRelance
  const taches = await ouvertesDe();
  const n = ouvertes.length;
  return { ok: true, message: `Dossier fini${n ? ` : ${n} attente${n > 1 ? 's' : ''} fermée${n > 1 ? 's' : ''}` : ''}`, fini: r && r.action === 'fini', attentes_fermees: n, taches_ouvertes: taches };
}
