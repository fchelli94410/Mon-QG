// Cœur de Mon QG — un rendez-vous et les jours qu'il touche (AGE3, décision C92) : UNE seule règle pour la page Agenda
// (agendaVue.js), l'accueil (regles.js maJournee, compteur « Agenda (n) ») et Claude (ma_journee, api/_outils_journee.js).
// Heures de Paris (AGE5). Test : tests/age3-appareil.test.js.
import { jourParis, ajouterJours } from './dates.js';

/** « AAAA-MM-JJTHH:MM » à l'heure de Paris d'un instant ISO. */
export function heureParis(iso) {
  const d = new Date(iso);
  const j = jourParis(d);
  const h = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
  return `${j}T${h}`;
}

/** Un événement lu dans Outlook (api/_ms.js toEvent), à l'heure de Paris ; journée entière : jours seuls, fin incluse. */
export function evenementParis(e) {
  const d = e.date || {}, journee = !!(d.start && d.start.length <= 10);
  return {
    id: e.id,
    titre: e.title,
    debut: d.start && d.start.length > 10 ? heureParis(d.start) : d.start || '', // l'heure affichée est celle de Paris
    fin: d.end && d.end.length > 10 ? heureParis(d.end) : journee ? d.end || null : null, // journée entière sur plusieurs jours : son dernier jour
    journee,
    lieu: e.lieu || null // lot 4 : écran Agenda (lecture seule)
  };
}

/**
 * Dernier jour touché par un rendez-vous (heures de Paris) : journée entière = jour de fin donné (fin incluse) ;
 * à l'heure = jour de sa fin, sauf une fin à minuit pile (le lendemain n'est pas touché).
 * @param {{ debut?: string, fin?: string | null, journee?: boolean }} e
 */
export function dernierJourRdv(e) {
  const debut = String(e.debut || ''), jour = debut.slice(0, 10), f = String(e.fin || '');
  const journee = !!e.journee || debut.length <= 10;
  const dernier = journee ? (/^\d{4}-\d{2}-\d{2}$/.test(f) ? f : jour) : f.length > 10 ? (f.slice(11, 16) === '00:00' ? ajouterJours(f.slice(0, 10), -1) : f.slice(0, 10)) : jour;
  return dernier > jour ? dernier : jour;
}

/** Ce rendez-vous touche-t-il ce jour (de Paris) ? Commencé ce jour-là, ou commencé avant et pas encore fini. */
export function rdvTouche(e, j) {
  if (!e || e.annule || !e.debut) return false;
  const jour = String(e.debut).slice(0, 10);
  return jour === j || (jour < j && j <= dernierJourRdv(e));
}
