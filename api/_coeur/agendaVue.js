// Cœur de Mon QG — lot 4 de la refonte : vue « agenda » (écrans 09 Agenda et 11 « Une date » de la maquette v4).
// Écran 11 : la maquette l'appelait « Un jour de l'agenda » ; « Un jour » est déjà la liste des tâches SANS date (cahier TAC4,
// TAC5, TAC6, spec § 4.4 « Sans date → Un jour ») : l'écran d'un jour précis s'appelle donc « Une date » (le contraire de
// « sans date »), et son titre affiché est la date elle-même (« Mercredi 10 décembre »), comme dans la maquette.
// Sources : cahier AGE3 (page des rendez-vous du jour et du lendemain, 0 oubli), AGE5 et G58 (jour et heures de Paris),
// DON1 (agenda illisible = « ? » et une ligne « manque », jamais 0), G17 (Calendrier sur l'iPhone, Outlook du bureau sur le PC),
// décision du 08/12 (C59) : l'appli ne supprime ni ne modifie rien dans Outlook. Lecture seule : aucune écriture ici.
// Paramètres : ?vue=agenda[&lundi=AAAA-MM-JJ] (semaine) ou ?vue=agenda&jour=AAAA-MM-JJ (une date). Test : tests/lot4-agenda.test.js.
import { programme, maJournee } from './regles.js';
import { ajouterJours, jourSemaine } from './dates.js';
import { entryIdLocal } from '../_outlookpc.js';

/** Tests : remplace la lecture d'Outlook ((debut, fin) => { evenements, agenda }). */
export const lecteursAgenda = { rdv: /** @type {null | ((debut: string, fin: string) => Promise<any>)} */ (null) };

const JOUR_OK = /^\d{4}-\d{2}-\d{2}$/;
const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const valide = (j) => (typeof j === 'string' && JOUR_OK.test(j) && !Number.isNaN(Date.parse(j + 'T12:00:00Z')) ? j : null);
export const lundiDe = (j) => ajouterJours(j, -jourSemaine(j));
/** « Mercredi 10 décembre » (jour de Paris donné en AAAA-MM-JJ). */
export const dateLongue = (j) => `${JOURS[jourSemaine(j)]} ${Number(j.slice(8, 10))} ${MOIS[Number(j.slice(5, 7)) - 1]}`;
/** Titre d'un jour dans la liste : Aujourd'hui, Demain, le nom du jour dans les 6 jours, sinon la date. */
export function nomDuJour(j, auj) {
  if (j === auj) return 'Aujourd’hui';
  if (j === ajouterJours(auj, 1)) return 'Demain';
  if (j === ajouterJours(auj, -1)) return 'Hier';
  return j > auj && j <= ajouterJours(auj, 6) ? JOURS[jourSemaine(j)] : dateLongue(j);
}

// Décalage de Paris ce jour-là, en minutes (60 l'hiver, 120 l'été)
const decalageMin = (jour) => {
  const t = new Intl.DateTimeFormat('en', { timeZone: 'Europe/Paris', timeZoneName: 'shortOffset' }).format(new Date(`${jour}T12:00:00Z`));
  const m = /GMT([+-]\d+)(?::(\d\d))?/.exec(t);
  return m ? Number(m[1]) * 60 + Math.sign(Number(m[1])) * Number(m[2] || 0) : 60;
};
const REF_APPLE = Date.UTC(2001, 0, 1); // Calendrier de l'iPhone : calshow:<secondes depuis le 1er janvier 2001>
/** Lien « Calendrier » de l'iPhone sur ce moment (heure de Paris « AAAA-MM-JJTHH:MM » ou jour seul à 9 h). */
export function lienCalendrier(debut) {
  const jour = String(debut || '').slice(0, 10);
  if (!valide(jour)) return null;
  const [h, m] = (String(debut).length > 10 ? String(debut).slice(11, 16) : '09:00').split(':').map(Number);
  const utc = Date.parse(`${jour}T00:00:00Z`) + ((h * 60 + m) - decalageMin(jour)) * 60000;
  return `calshow:${Math.round((utc - REF_APPLE) / 1000)}`;
}
/** Lien « Outlook du bureau » d'un rendez-vous (outlook:<EntryID>, lu dans l'id sans appel à Microsoft) ; null sinon. */
export function lienBureau(id) {
  const brut = String(id || '').replace(/^ms_/, '');
  try { const hex = brut.length >= 20 ? entryIdLocal(brut) : null; return hex ? `outlook:${hex}` : null; } catch { return null; }
}
const minutes = (iso) => { const [h, m] = String(iso).slice(11, 16).split(':').map(Number); return h * 60 + m; };

/** Un rendez-vous tel que l'écran le montre (heures de Paris). */
export function formeRdv(e) {
  const journee = !!e.journee || !(String(e.debut || '').length > 10);
  const jour = String(e.debut || '').slice(0, 10);
  const debut = journee ? null : String(e.debut).slice(11, 16);
  const memeJour = !journee && e.fin && String(e.fin).length > 10 && String(e.fin).slice(0, 10) === jour;
  const duree = memeJour ? Math.max(0, minutes(e.fin) - minutes(e.debut)) : null;
  // AGE3 (C92) : dernier jour couvert. Journée entière : jour de fin donné (fin incluse) ; à l'heure : jour de fin, sauf une fin à minuit pile
  const f = String(e.fin || '');
  let jusquau = journee ? (valide(f.slice(0, 10)) && f.length <= 10 ? f : jour) : f.length > 10 ? (f.slice(11, 16) === '00:00' ? ajouterJours(f.slice(0, 10), -1) : f.slice(0, 10)) : jour;
  if (!(jusquau > jour)) jusquau = jour;
  return { id: e.id, titre: String(e.titre || '').trim() || 'Sans titre', jour, debut, fin: memeJour ? String(e.fin).slice(11, 16) : null, duree, journee, lieu: e.lieu || null,
    calendrier: lienCalendrier(e.debut), bureau: lienBureau(e.id), jusquau, fin_heure: !journee && f.length > 10 ? f.slice(11, 16) : null };
}
/** Un rendez-vous de plusieurs jours, vu un jour après son début (AGE3, C92) : toute la journée, ou de 00:00 à sa fin le dernier jour. */
export function suiteRdv(e, j) {
  const dernier = j === e.jusquau && !e.journee && e.fin_heure;
  return { ...e, id: `${e.id}@${j}`, jour: j, journee: !dernier, debut: dernier ? '00:00' : null, fin: dernier ? e.fin_heure : null, duree: dernier ? minutes(`${j}T${e.fin_heure}`) : null, suite: true };
}
const ranger = (a, b) => (a.journee === b.journee ? String(a.debut || '').localeCompare(String(b.debut || '')) || a.titre.localeCompare(b.titre, 'fr') : a.journee ? -1 : 1);

/**
 * @param {any} c le cœur (c.base)
 * @param {{ taches: any[], relances: any[] }} d tâches et relances ouvertes (D3, déjà lues)
 * @param {string} auj jour de Paris
 * @param {{ params?: any, rdv?: (debut: string, fin: string) => Promise<{ evenements: any[], agenda: string }> }} [o]
 */
export async function vueAgenda(c, d, auj, { params = {}, rdv } = {}) {
  const jour = valide(params.jour);
  const base = jour || valide(params.lundi) || auj;
  const lundi = lundiDe(base), dimanche = ajouterJours(lundi, 6);
  const enCours = lundi <= auj && auj <= dimanche;
  // AGE3 : la liste part d'aujourd'hui (semaine en cours) et montre toujours demain, même le dimanche
  const debutListe = enCours ? auj : lundi;
  const finListe = enCours && ajouterJours(auj, 1) > dimanche ? ajouterJours(auj, 1) : dimanche;
  const lecture = lecteursAgenda.rdv || rdv;
  const manque = [];
  /** @type {any} */ let lu = { evenements: [], agenda: 'erreur' };
  try { lu = lecture ? await lecture(lundi < debutListe ? lundi : debutListe, finListe > dimanche ? finListe : dimanche) : lu; } catch { /* agenda pas lu (DON1) */ }
  const ok = lu && lu.agenda === 'ok' && Array.isArray(lu.evenements);
  if (!ok) manque.push({ source: 'D4', texte: 'Agenda pas lu : les rendez-vous ne sont pas affichés.' });
  const tous = ok ? lu.evenements.filter((e) => e && e.debut && !e.annule).map(formeRdv).sort((a, b) => a.jour.localeCompare(b.jour) || ranger(a, b)) : [];
  // AGE3 (C92) : un rendez-vous de plusieurs jours (ou commencé avant la liste) compte chaque jour qu'il couvre : 0 oubli
  const duJour = (j) => tous.flatMap((e) => (e.jour === j ? [e] : e.jour < j && j <= e.jusquau ? [suiteRdv(e, j)] : [])).sort(ranger);
  const semaine = Array.from({ length: 7 }, (_, i) => {
    const j = ajouterJours(lundi, i);
    return { date: j, long: dateLongue(j), lettre: JOURS[i].charAt(0), num: Number(j.slice(8, 10)), rdv: ok ? duJour(j).length : null, auj: j === auj, choisi: j === jour };
  });
  const commun = { aujourdhui: auj, lundi, dimanche, calendrier: lienCalendrier(jour || auj), mois: `${MOIS[Number((jour || (enCours ? auj : lundi)).slice(5, 7)) - 1]} ${(jour || (enCours ? auj : lundi)).slice(0, 4)}`, semaine, agenda: ok ? 'ok' : (lu && lu.agenda) || 'erreur', manque, alertes_robots: [] };
  if (!jour) {
    const jours = [];
    for (let j = debutListe; j <= finListe; j = ajouterJours(j, 1)) { const l = duJour(j); if (l.length) jours.push({ date: j, titre: nomDuJour(j, auj), rendez_vous: l }); }
    return { ...commun, mode: 'semaine', jours: ok ? jours : null, total: ok ? new Set(jours.flatMap((x) => x.rendez_vous.map((e) => (e.suite ? e.id.slice(0, e.id.lastIndexOf('@')) : e.id)))).size : null }; // un rendez-vous de plusieurs jours compte une fois
  }
  // « Une date » : les rendez-vous de ce jour, puis ce qui est à faire ce jour-là (cochable, même carte que l'accueil)
  /** @type {any[] | null} */ let taches = [];
  try {
    taches = jour === auj ? maJournee(d, auj).lignes.filter((l) => !(Number(l.retard) > 0)) // TAC8 : même ordre que l'accueil
      : programme(d, auj, 'tout').groupes.flatMap((g) => g.cartes || []).filter((x) => x.date === jour);
    await (await import('./ligneInfos.js')).avecInfos(taches || [], d, c.base); // heure et dossier (noms retenus, jamais Notion), jamais la description
  } catch {
    taches = null;
    manque.push({ source: 'D3', texte: 'Les tâches de ce jour : je n’arrive pas à les lire pour l’instant.' });
  }
  // 03/12 (règle de l'accueil) : un rendez-vous posé pour une tâche ouverte de ce jour n'est montré qu'une fois (la tâche, avec l'heure)
  const lies = await c.base.etats('rdv-tache:').catch(() => ({}));
  const ids = new Set((taches || []).map((t) => t.id));
  const rendezVous = ok ? duJour(jour).filter((e) => !(lies && lies[e.id] && ids.has(lies[e.id].tache))) : null;
  return { ...commun, mode: 'date', jour, titre: dateLongue(jour), nom: nomDuJour(jour, auj), rendez_vous: rendezVous, taches,
    sections: [{ cle: 'date', titre: 'À faire ce jour-là', lignes: taches || [] }] }; // « sections » : la carte dépliée retrouve la ligne (public/carte.js)
}
