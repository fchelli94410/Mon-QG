// Cœur de Mon QG — les règles, écrites une seule fois, sans IA, toutes testées (tests/coeur.test.js).
// Chaque règle répond à une exigence de Franck (cahier des charges du 26/11/2026) rappelée en commentaire.

import { ajouterJours, ajouterJoursOuvres, joursOuvres, jourParis, ecartJours, jourSemaine } from './dates.js';
import { RE_MES_ADRESSES } from '../_config.js';
import { horsListe, attenteDeClaude } from './technique.js';
import { rdvTouche } from './rdvJour.js'; // AGE3 (C92) : même règle que la page Agenda et ma_journee

export const DELAI_RELANCE_JOURS = 5; // « relance sans date : 5 jours par défaut après un mail envoyé »
export const RELANCES_AVANT_DECISION = 2; // « après plusieurs relances sans réponse, Mon QG me demande de décider »
export const JOURS_UN_JOUR = 30; // « une tâche restée plus de 30 jours dans Un jour m'est reproposée : date ou poubelle »

// ---------- Tâches ----------
// Trois états seulement : aujourd'hui, une date précise, « un jour ». Une tâche « aujourd'hui » est une tâche datée du jour :
// non faite, elle reste dans la journée les jours suivants (en retard) jusqu'à ce qu'on la fasse ou la déplace.
export function etatTache(t, aujourdhui) {
  if (t.statut !== 'ouverte') return t.statut; // 'faite' | 'supprimee'
  if (!t.date) return 'un_jour';
  return t.date <= aujourdhui ? 'aujourdhui' : 'date';
}

// Une tâche est soit une action, soit une action liée à un mail (répondre, ou agir suite à un mail) : Franck, 27/11.
export function sorteTache(t) {
  return t.mail_lien || /^(mail|outlook):/.test(String(t.source_id || '')) ? 'mail' : 'action';
}

// 03/12 (Franck) : lien du mail d'une tâche, même quand seul l'identifiant du mail a été gardé (tâches venues de Notion :
// source_id « outlook:<id> »). Lien Outlook web à ItemID : l'écran le convertit (Outlook du PC ou appli du téléphone).
export function lienMail(t) {
  if (t.mail_lien) return t.mail_lien;
  const m = /^(?:mail|outlook):(.+)$/.exec(String(t.source_id || ''));
  if (!m || !/^[A-Za-z0-9_=+\/-]{20,300}$/.test(m[1])) return null;
  return 'https://outlook.office365.com/owa/?ItemID=' + encodeURIComponent(m[1]) + '&exvsurl=1&viewmodel=ReadMessageItem';
}

// TAC8 (spec § 4.1) : l'ordre de LA liste, écrit une seule fois, pour l'accueil, « Tout voir » et Claude (journee, liste).
// 1) ce que Franck a placé à la main ; 2) les retards, du plus ancien au plus récent ; 3) les dates limites (échéances),
// de la plus proche à la plus lointaine ; 4) le reste, dans l'ordre de création.
// Ordre à la main = une INSERTION : seule la tâche déplacée reçoit une place (« ordre » = AAAAMMJJ × 1000 + place, 0 = en tête),
// et cette place ne vaut que le jour où elle a été donnée (le lendemain, la tâche reprend l'ordre automatique).
const limiteDe = (l) => l.echeance_le || null;
const jourNombre = (jour) => Number(String(jour).replace(/-/g, ''));
export const codeOrdre = (jour, place) => jourNombre(jour) * 1000 + Math.max(0, Math.min(999, Math.floor(Number(place) || 0)));
export const placeMain = (l, jour) => (l.ordre != null && Math.floor(Number(l.ordre) / 1000) === jourNombre(jour) ? Number(l.ordre) % 1000 : null);
export function ordreListe(a, b) {
  const ra = Math.max(0, a.retard || 0), rb = Math.max(0, b.retard || 0);
  if ((ra > 0) !== (rb > 0)) return ra > 0 ? -1 : 1;
  if (ra !== rb) return rb - ra;
  const la = limiteDe(a), lb = limiteDe(b);
  if (!!la !== !!lb) return la ? -1 : 1;
  if (la && lb && la !== lb) return la < lb ? -1 : 1;
  return ordreDefaut(a, b);
}
// TAC13 (DC09, C95) : le reste (ni placé à la main, ni en retard, ni à date limite) : d'abord ce qui a une heure, par heure ;
// puis la priorité (haute, normale, basse) ; puis la durée, les plus courtes d'abord ; sans estimation : création, puis titre.
// Priorité et durée sont estimées à la création (api/_coeur/estimations.js) et gardées avec la tâche.
const RANG_PRIORITE = { haute: 0, normale: 1, basse: 2 };
const dureeDe = (l) => (l.duree_min != null && Number(l.duree_min) > 0 ? Number(l.duree_min) : 1e6);
export function ordreDefaut(a, b) {
  const ha = a.heure || '', hb = b.heure || '';
  if (!!ha !== !!hb) return ha ? -1 : 1;
  if (ha !== hb) return ha < hb ? -1 : 1;
  const pa = RANG_PRIORITE[a.priorite] ?? 1, pb = RANG_PRIORITE[b.priorite] ?? 1;
  if (pa !== pb) return pa - pb;
  if (dureeDe(a) !== dureeDe(b)) return dureeDe(a) - dureeDe(b);
  return String(a.cree_le || '').localeCompare(String(b.cree_le || '')) || String(a.titre || '').localeCompare(String(b.titre || ''), 'fr');
}
/** « … Rendez-vous prévu à 15 h 00 (…) » ou « à 15 h 00 (agenda) » → « 15:00 » ; sinon null (jamais une heure inventée). */
export function heureDe(detail) {
  const m = /Rendez-vous prévu à (\d{1,2}) h ?(\d{2})?/.exec(String(detail || '')) || /(?:^|\s)à (\d{1,2}) h (\d{2}) \(agenda\)/.exec(String(detail || ''));
  if (!m || Number(m[1]) > 23) return null;
  return `${m[1].padStart(2, '0')}:${m[2] || '00'}`;
}
// GAR2 (« une tâche due ou en retard reste en tête de la journée ») : une échéance « dernier délai aujourd'hui » ou dépassée
// qui est dans les 3 premières sans ordre à la main n'en est jamais sortie par un ordre à la main.
const protegee = (l, jour) => l.genre === 'echeance' && !!l.echeance_le && l.echeance_le <= jour;
export function trierListe(lignes, jour) {
  const auto = lignes.filter((l) => placeMain(l, jour) == null).sort(ordreListe);
  const tete = auto.slice(0, 3).map((l, i) => [l, i]).filter(([l]) => protegee(l, jour));
  const main = lignes.filter((l) => placeMain(l, jour) != null).sort((a, b) => (placeMain(a, jour) ?? 0) - (placeMain(b, jour) ?? 0) || ordreListe(a, b));
  const res = auto.filter((l) => !tete.some(([p]) => p === l));
  for (const l of main) res.splice(Math.min(placeMain(l, jour) ?? 0, res.length), 0, l);
  for (const [l, i] of tete) res.splice(Math.min(i, res.length), 0, l);
  return res;
}

// Ma journée = une seule liste (TAC7) : tâches du jour (et en retard) + relances et échéances arrivées à date.
// Une chose faite ou effacée n'y figure jamais et n'est jamais comptée.
export function maJournee({ taches = /** @type {any[]} */ ([]), relances = /** @type {any[]} */ ([]), evenements = /** @type {any[]} */ ([]) }, aujourdhui) {
  const lignes = [];
  for (const t of taches) {
    if (t.statut !== 'ouverte' || !t.date || t.date > aujourdhui || horsListe(t)) continue; // C146 : jamais une tâche de robot
    lignes.push({ genre: 'tache', sorte: sorteTache(t), id: t.id, ordre: t.ordre ?? null, titre: t.titre, detail: t.detail || '', date: t.date, retard: ecartJours(t.date, aujourdhui), mail: lienMail(t), nb: t.nb_groupe || 1, cree_le: t.cree_le || null,
      heure: heureDe(t.detail), priorite: t.priorite || null, duree_min: t.duree_min ?? null }); // TAC13
  }
  const demain = ajouterJours(aujourdhui, 1);
  for (const r of relances) {
    if (r.statut !== 'ouverte' || !r.prochaine) continue;
    const echeance = r.genre === 'echeance';
    // E3 : une échéance entre dans la journée la veille de sa date butoir
    if (r.prochaine > (echeance ? demain : aujourdhui)) continue;
    const detail = echeance
      ? (r.prochaine === demain ? 'demain dernier délai' : r.prochaine === aujourdhui ? 'dernier délai aujourd’hui' : `date butoir dépassée (${r.prochaine.slice(8, 10)}/${r.prochaine.slice(5, 7)})`)
      : [r.envoye_le ? `envoyé le ${r.envoye_le.slice(8, 10)}/${r.envoye_le.slice(5, 7)}` : '', r.nb_relances ? `déjà relancé ${r.nb_relances} fois` : ''].filter(Boolean).join(' · ');
    lignes.push({ genre: echeance ? 'echeance' : 'relance', id: r.id, ordre: r.ordre ?? null, titre: titreRelanceDuJour(r), detail, retard: Math.max(0, ecartJours(r.prochaine, aujourdhui)), mail: r.mail_lien || null,
      contact: r.contact ? r.contact.replace(/\s*[(;–,].*$/, '').trim() : '', objet: r.objet || '', echeance_le: echeance ? r.prochaine : null,
      prochaine: r.prochaine, // TAC12 : ordre = place à la main (estimations.js) ; prochaine = la vraie date d'avant, remise telle quelle par « Annuler » de « Plus tard » (écran)
      attente_jours: r.envoye_le ? Math.max(0, ecartJours(r.envoye_le, aujourdhui)) : null, nb_relances: r.nb_relances || 0, cree_le: r.cree_le || null });
  }
  const triees = trierListe(lignes, aujourdhui); // TAC8 : la règle unique (écran et Claude)
  const rdv = evenements
    .filter((e) => rdvTouche(e, aujourdhui)) // un rendez-vous commencé la veille et pas fini compte aussi (C92)
    .sort((a, b) => a.debut.localeCompare(b.debut));
  return { lignes: triees, rendez_vous: rdv, reste: triees.length };
}

export function titreRelanceDuJour(r) {
  if (r.genre === 'echeance') return r.objet;
  const qui = r.contact ? ' ' + r.contact.replace(/\s*\(.*\)\s*/, '').trim() : '';
  return `Relancer${qui} : ${r.objet}`.slice(0, 90);
}

// Cette semaine : tâches et relances des 7 prochains jours, groupées par jour.
export function cetteSemaine(donnees, aujourdhui) {
  const jours = [];
  for (let i = 0; i < 7; i++) {
    const j = ajouterJours(aujourdhui, i);
    const t = (donnees.taches || []).filter((x) => x.statut === 'ouverte' && x.date && (i === 0 ? x.date <= j : x.date === j));
    const r = (donnees.relances || []).filter((x) => x.statut === 'ouverte' && x.prochaine && (i === 0 ? x.prochaine <= j : x.prochaine === j));
    const e = (donnees.evenements || []).filter((x) => rdvTouche(x, j));
    jours.push({ jour: j, taches: t, relances: r, rendez_vous: e });
  }
  return jours;
}

// Vue Mois : un point par jour, une couleur pour les échéances, une autre pour les relances.
export function pointsDuMois(relances, mois /* AAAA-MM */) {
  const points = {};
  for (const r of relances || []) {
    if (r.statut !== 'ouverte' || !r.prochaine || !r.prochaine.startsWith(mois)) continue;
    const p = (points[r.prochaine] = points[r.prochaine] || { echeances: 0, relances: 0 });
    if (r.genre === 'echeance') p.echeances++; else p.relances++;
  }
  return points;
}

// Tâches « Un jour » depuis plus de 30 jours : à reproposer (date ou poubelle), une seule fois par période.
export function unJourAReproposer(taches, aujourdhui) {
  return (taches || []).filter((t) => t.statut === 'ouverte' && !t.date && t.un_jour_depuis && ecartJours(t.un_jour_depuis, aujourdhui) > JOURS_UN_JOUR);
}

// ---------- Relances ----------
// Date de la prochaine relance quand Franck n'en donne pas (REL5) : 5 jours ouvrés après l'envoi ou la relance
// précédente (apresRelanceEnvoyee), week-ends et jours fériés sautés (joursOuvres, dates.js). Jamais null : une date
// d'envoi vide ou illisible compte comme aujourd'hui (jour de Paris), pour qu'aucune attente ne reste sans date de relance.
export function prochaineRelanceParDefaut(envoyeLe) {
  return joursOuvres(envoyeLe, DELAI_RELANCE_JOURS) || joursOuvres(jourParis(), DELAI_RELANCE_JOURS);
}

// Une réponse ferme-t-elle la relance ? « certain » seulement si la preuve est dans le fil du mail :
//   - la réponse cite l'identifiant du mail envoyé (In-Reply-To / References) ;
//   - ou elle est dans la même conversation ET vient d'une personne à qui Franck avait écrit.
// « probable » (même personne, autre fil, après l'envoi) = question Oui/Non, jamais fermeture seule.
export function reponseFerme(relance, mail) {
  if (!relance || !mail || relance.statut !== 'ouverte') return 'non';
  if (relance.envoye_a_instant && mail.recu && mail.recu <= relance.envoye_a_instant) return 'non';
  const de = String(mail.de || '').toLowerCase();
  if (!de || estMoi(de)) return 'non';
  const ids = [mail.in_reply_to, ...(mail.references || [])].filter(Boolean).map(normId);
  if (relance.mail_internet_id && ids.includes(normId(relance.mail_internet_id))) return 'certain';
  const destinataires = (relance.destinataires || []).map((x) => x.toLowerCase());
  if (relance.conversation_id && mail.conversation_id === relance.conversation_id && destinataires.includes(de)) return 'certain';
  if (destinataires.includes(de)) return 'probable';
  return 'non';
}

const normId = (s) => String(s || '').trim().replace(/^<|>$/g, '').toLowerCase();
// 07/12 (T13) : adresses de l'utilisateur lues dans config/profil.json › adresses
export const estMoi = (adr) => RE_MES_ADRESSES.test(String(adr || '').toLowerCase());

// Franck a relancé (nouveau mail dans le même fil, ou au même destinataire après la date prévue) :
// on compte une relance de plus et on repousse au délai par défaut. Après 2 relances : question « on décide ».
export function apresRelanceEnvoyee(relance, envoyeLe) {
  const nb = (relance.nb_relances || 0) + 1;
  return {
    nb_relances: nb,
    prochaine: prochaineRelanceParDefaut(envoyeLe),
    a_decider: nb >= RELANCES_AVANT_DECISION
  };
}

// Relances qui demandent une décision de Franck aujourd'hui (assez relancé, toujours pas de réponse, date arrivée).
export function relancesADecider(relances, aujourdhui) {
  return (relances || []).filter((r) => r.statut === 'ouverte' && r.genre !== 'echeance' && !attenteDeClaude(r) && (r.nb_relances || 0) >= RELANCES_AVANT_DECISION && r.prochaine && r.prochaine <= aujourdhui);
}

// Une relance ne doit jamais porter sur une chose passée ou réglée : une échéance dont la date butoir est passée
// depuis longtemps sans action, ou une relance dont le dossier est clos, sort des listes (et une question est posée).
export function relanceEncoreValable(r, { dossiersClos = new Set() } = {}) {
  if (r.statut !== 'ouverte') return false;
  if (r.dossier_id && dossiersClos.has(r.dossier_id)) return false;
  return true;
}

// ---------- Agenda ----------
// « Un événement seulement s'il a une heure précise. Sans heure, c'est une tâche. »
export function estEvenement({ date, heure }) {
  return !!(date && heure && /^\d{2}:\d{2}$/.test(heure));
}

// Rendez-vous trouvé dans un mail (Franck, 28/11) : posé SEUL dans l'agenda seulement si le mail CONFIRME un rendez-vous
// que Franck a pris (site de rendez-vous ou confirmation de l'organisateur), à un jour ET une heure précis, à venir.
// Proposition, heure absente, déplacement ou annulation : question Oui/Non. Simple rappel « réserve ton créneau » : rien.
export function rdvDirect(r, aujourdhui) {
  if (!r || r.confirme !== true || r.etat !== 'pris') return false;
  if (!/^\d{2}:\d{2}$/.test(r.heure || '') || !/^\d{4}-\d{2}-\d{2}$/.test(r.jour || '')) return false;
  return r.jour >= aujourdhui;
}

// Jamais de chevauchement (Franck, 28/11) : un rendez-vous fixé par d'autres qui tombe sur un créneau de travail de Franck
// pousse ce créneau, même durée, sur la plage libre la plus proche entre 9 h et 19 h : le même jour d'abord (au plus près
// de l'heure d'origine), sinon le premier jour ouvré suivant (au plus tôt), 5 jours ouvrés au plus. Pas de place : null.
// occupes : [{ jour: 'AAAA-MM-JJ', debut: minutes, fin: minutes }] (heure de Paris).
export const OUVERTURE = 9 * 60, FERMETURE = 19 * 60;
export function placerCreneau(occupes, { jour, debut, duree }) {
  const libre = (j, d) => d >= OUVERTURE && d + duree <= FERMETURE && !occupes.some((o) => o.jour === j && d < o.fin && o.debut < d + duree);
  const departs = [];
  for (let d = OUVERTURE; d + duree <= FERMETURE; d += 15) departs.push(d);
  const memeJour = departs.filter((d) => libre(jour, d)).sort((a, b) => Math.abs(a - debut) - Math.abs(b - debut) || a - b);
  if (memeJour.length) return { jour, debut: memeJour[0] };
  let j = jour;
  for (let n = 0; n < 5; n++) {
    j = ajouterJoursOuvres(j, 1);
    const d = departs.find((x) => libre(j, x));
    if (d != null) return { jour: j, debut: d };
  }
  return null;
}

// ---------- Mails : rangement ----------
// Newsletter sûre (Franck, 28/11 : « aucun mail ne se range », 20 pubs non lues) : un lien de désabonnement (en-tête
// List-Unsubscribe) = envoi en masse. Rangée même non lue, SAUF si elle parle d'une commande, facture, billet,
// réservation, rendez-vous, compte, paiement… (le cas SNCF reste dans la boîte). Aucune IA : même mail, même verdict.
export const TRANSACTIONNEL = /(commande|facture|billet|r[ée]servation|rendez-vous|\brdv\b|votre compte|mon compte|espace client|paiement|pay[ée]|virement|pr[ée]l[èe]vement|[ée]ch[ée]ance|avis d|document|s[ée]curit[ée]|\bcode\b|mot de passe|confirm|votre livraison|livraison pr[ée]vue|a [ée]t[ée] livr|colis|exp[ée]di|rembours|contrat|imp[oô]t|dgfip|sinistre|r[ée]clamation|urgent|relance|r[ée]siliation|abonnement arriv)/i;
export function estNewsletter({ entetes = [], sujet = '', apercu = '' } = {}) {
  const h = (n) => entetes.some((x) => String(x.name || '').toLowerCase() === n);
  const masse = h('list-unsubscribe') || entetes.some((x) => String(x.name || '').toLowerCase() === 'precedence' && /bulk|list/i.test(x.value || ''));
  if (!masse) return false;
  return !TRANSACTIONNEL.test(`${sujet} ${String(apercu).slice(0, 300)}`);
}

// 09/12 (Franck) : « tu ne tries plus rien qui soit dans la boîte de réception, sauf consigne contraire (comme les sans
// intérêt) ». Un mail de la boîte, lu ou non, réglé ou non, y reste tant que Franck ne l'a pas mis lui-même dans
// « À ranger » (ce dossier-là est toujours rangé par Mon QG). Seuls les mails sans intérêt sortent seuls.
// Remplace le 28/11 « lu et réglé = rangé au passage suivant ».
// Renvoie true si le mail peut quitter la boîte de réception maintenant.
export function peutRanger(mail, { sansInteret = false } = {}) {
  if (mail.drapeau === 'flagged') return false; // à suivre
  return !!sansInteret; // expéditeur connu sans intérêt (règle permanente) : part tout de suite ; tout le reste reste
}

// ---------- Tableau (façon Trello, demande de Franck du 27/11) ----------
// Des colonnes dans l'ordre du temps. Une chose est dans UNE seule colonne. Glisser une carte d'une colonne à l'autre
// la déplace (Aujourd'hui, Demain, Cette semaine, Plus tard, Un jour). Les relances qui ne sont pas encore à faire
// vivent dans « En attente » ; le jour venu, elles passent dans Aujourd'hui.
export const COLONNES = [
  { cle: 'aujourdhui', titre: 'Aujourd’hui' },
  { cle: 'demain', titre: 'Demain' },
  { cle: 'semaine', titre: 'Cette semaine' },
  { cle: 'plus_tard', titre: 'Plus tard' },
  { cle: 'un_jour', titre: 'Un jour' },
  { cle: 'attente', titre: 'En attente' }
];

export function colonneDe(carte, aujourdhui) {
  const demain = ajouterJours(aujourdhui, 1);
  const finSemaine = ajouterJours(aujourdhui, 6);
  if (carte.genre === 'relance') return carte.prochaine && carte.prochaine <= aujourdhui ? 'aujourdhui' : 'attente';
  const d = carte.genre === 'echeance' ? (carte.prochaine <= demain ? aujourdhui : carte.prochaine) : carte.date; // E3 : la veille
  if (!d) return 'un_jour';
  if (d <= aujourdhui) return 'aujourdhui';
  if (d === demain) return 'demain';
  if (d <= finSemaine) return 'semaine';
  return 'plus_tard';
}

export function tableau({ taches = [], relances = [], evenements = [] }, aujourdhui) {
  const cartes = [];
  for (const t of taches) {
    if (t.statut !== 'ouverte') continue;
    cartes.push({ genre: 'tache', sorte: sorteTache(t), id: t.id, titre: t.titre, detail: t.detail || '', date: t.date || null, ordre: t.ordre ?? null, nb: t.nb_groupe || 1, mail: lienMail(t),
      retard: t.date && t.date < aujourdhui ? ecartJours(t.date, aujourdhui) : 0 });
  }
  for (const r of relances) {
    if (r.statut !== 'ouverte') continue;
    const genre = r.genre === 'echeance' ? 'echeance' : 'relance';
    cartes.push({ genre, id: r.id, titre: genre === 'echeance' ? r.objet : titreRelanceDuJour(r), objet: r.objet, contact: r.contact ? r.contact.replace(/\s*[(;–,].*$/, '').trim() : '',
      prochaine: r.prochaine || null, date: r.prochaine || null, attente_jours: r.envoye_le ? Math.max(0, ecartJours(r.envoye_le, aujourdhui)) : null, nb_relances: r.nb_relances || 0,
      retard: r.prochaine && r.prochaine < aujourdhui ? ecartJours(r.prochaine, aujourdhui) : 0 });
  }
  /** @type {Array<{ cle: string, titre: string, cartes: any[], rendez_vous?: any[] }>} */
  const cols = COLONNES.map((c) => ({ ...c, cartes: [] }));
  const parCle = Object.fromEntries(cols.map((c) => [c.cle, c]));
  for (const c of cartes) parCle[colonneDe(c, aujourdhui)].cartes.push(c);
  const tri = (a, b) => {
    const ma = placeMain(a, aujourdhui) != null, mb = placeMain(b, aujourdhui) != null;
    if (ma && mb) return a.ordre - b.ordre;
    if (ma !== mb) return ma ? -1 : 1;
    return (b.retard - a.retard) || String(a.date || '').localeCompare(String(b.date || '')) || a.titre.localeCompare(b.titre, 'fr');
  };
  for (const c of cols) c.cartes.sort(tri);
  const rdv = (j) => evenements.filter((e) => rdvTouche(e, j)).sort((a, b) => a.debut.localeCompare(b.debut));
  parCle.aujourdhui.rendez_vous = rdv(aujourdhui);
  parCle.demain.rendez_vous = rdv(ajouterJours(aujourdhui, 1));
  return cols;
}

// Date donnée à une carte lâchée dans une colonne. null = « Un jour ». undefined = il faut choisir une date.
export function dateDeColonne(cle, aujourdhui) {
  if (cle === 'aujourdhui') return aujourdhui;
  if (cle === 'demain') return ajouterJours(aujourdhui, 1);
  if (cle === 'un_jour') return null;
  return undefined;
}

// ---------- Programme (onglet « Programme », demande du 27/11) ----------
// Toutes les choses à faire sur une période : actions (tâches, dont celles venues d'un mail), échéances et relances.
// Périodes glissantes à partir d'aujourd'hui : semaine = 7 jours, mois = 30 jours, année = 365 jours ; « sans date » à part.
// Ce qui est en retard est toujours en tête, quelle que soit la période.
export const PERIODES = { semaine: 7, mois: 30, annee: 365 };
const MOIS_COURTS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

export function programme(donnees, aujourdhui, periode = 'semaine') {
  const toutes = tableau(donnees, aujourdhui).flatMap((c) => c.cartes);
  const sansDate = periode === 'sansdate';
  // 03/12 (Franck) : « Tout » = tout ce qui n'est pas fermé, daté ou non, pour vérifier que rien n'est oublié
  const tout = periode === 'tout';
  const fin = sansDate || tout ? null : ajouterJours(aujourdhui, (PERIODES[periode] || 7) - 1);
  const dans = toutes.filter((c) => (tout ? true : sansDate ? !c.date : c.date && c.date <= /** @type {string} */ (fin)));
  const genre = (c) => (c.genre === 'tache' ? 'actions' : c.genre === 'echeance' ? 'echeances' : 'relances');
  const compteurs = { actions: 0, echeances: 0, relances: 0 };
  for (const c of dans) compteurs[genre(c)]++;

  // regroupement : par jour (semaine), par semaine (mois), par mois (année)
  const groupes = new Map();
  const ajouter = (cle, titre, c) => { if (!groupes.has(cle)) groupes.set(cle, { cle, titre, cartes: [] }); groupes.get(cle).cartes.push(c); };
  const tries = [...dans].sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')) || a.titre.localeCompare(b.titre, 'fr'));
  for (const c of tries) {
    if (sansDate || (tout && !c.date)) { ajouter('zz-sansdate', 'Sans date (un jour)', c); continue; }
    if (c.date < aujourdhui) { ajouter('0a-retard', 'En retard', c); continue; }
    if (c.date === aujourdhui) { ajouter('0b-aujourdhui', 'Aujourd’hui', c); continue; }
    if (periode === 'semaine') ajouter(c.date, c.date === ajouterJours(aujourdhui, 1) ? 'Demain' : c.date, c);
    else if (periode === 'mois' && !tout) { const lundi = ajouterJours(c.date, -jourSemaine(c.date)); ajouter('s' + lundi, `Semaine du ${lundi.slice(8, 10)}/${lundi.slice(5, 7)}`, c); }
    else ajouter(c.date.slice(0, 7), `${MOIS_COURTS[Number(c.date.slice(5, 7)) - 1]} ${c.date.slice(0, 4)}`, c);
  }
  const ordre = [...groupes.values()].sort((a, b) => a.cle.localeCompare(b.cle));
  const total = toutes.length;
  return { periode, fin, compteurs, total, groupes: ordre };
}

// ---------- Vue Mois (PC, cahier des charges § 2.2) ----------
// Pour chaque jour du mois : rendez-vous, échéances, relances à faire, tâches. Un appui sur un jour montre le détail.
export function moisDetail(donnees, mois, aujourdhui) {
  const cartes = tableau(donnees, aujourdhui).flatMap((c) => c.cartes);
  const jours = {};
  const jour = (d) => (jours[d] = jours[d] || { rdv: [], echeances: [], relances: [], taches: [] });
  for (const c of cartes) {
    if (!c.date || !c.date.startsWith(mois)) continue;
    const g = c.genre === 'tache' ? 'taches' : c.genre === 'echeance' ? 'echeances' : 'relances';
    jour(c.date)[g].push(c);
  }
  for (const e of donnees.evenements || []) if (!e.annule && e.debut && e.debut.startsWith(mois)) jour(e.debut.slice(0, 10)).rdv.push(e);
  return jours;
}

// ---------- Métriques (PC, cahier des charges § 0 et § 2.2) ----------
const lundiDe = (j) => ajouterJours(j, -jourSemaine(j));
export function metriques({ taches = /** @type {any[]} */ ([]), relances = /** @type {any[]} */ ([]), historique = /** @type {any[]} */ ([]), questions = /** @type {any[]} */ ([]) }, aujourdhui) {
  const jourDe = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(iso));
  // tâches faites par semaine (8 dernières semaines, de la plus ancienne à la plus récente)
  const lundi = lundiDe(aujourdhui);
  const semaines = [];
  for (let i = 7; i >= 0; i--) semaines.push({ debut: ajouterJours(lundi, -7 * i), faites: 0 });
  for (const t of taches) {
    if (t.statut !== 'faite' || !t.fait_le || horsListe(t)) continue; // TAC2 (C85) : une tâche de robot n'est pas « faite »
    const l = lundiDe(jourDe(t.fait_le));
    const s = semaines.find((x) => x.debut === l);
    if (s) s.faites++;
  }
  // relances : réponses reçues ces 30 derniers jours et délai moyen d'attente
  const depuis = ajouterJours(aujourdhui, -30);
  const repondues = relances.filter((r) => r.statut === 'fermee' && r.genre !== 'echeance' && r.ferme_raison === 'reponse' && r.ferme_le && r.ferme_le >= depuis && r.envoye_le);
  const delai = repondues.length ? Math.round(repondues.reduce((n, r) => n + Math.max(0, ecartJours(r.envoye_le, r.ferme_le)), 0) / repondues.length) : null;
  // fiabilité de Mon QG : doublons évités seuls, doublons ratés (réunis à la main par Franck), questions posées
  const compte = (a) => historique.filter((h) => h.action === a).length;
  const creees = compte('creee');
  const rates = compte('reunie');
  return {
    semaines,
    ouvertes: taches.filter((t) => t.statut === 'ouverte').length,
    attentes: relances.filter((r) => r.statut === 'ouverte' && r.genre === 'attente').length,
    reponses_30j: repondues.length,
    delai_moyen_jours: delai,
    doublons_evites: compte('fusionnee') + compte('groupe+1'),
    doublons_rates: rates,
    questions_posees: questions.length,
    questions_ouvertes: questions.filter((q) => q.statut === 'ouverte').length,
    erreurs_pour_100: creees ? Math.round((rates / creees) * 1000) / 10 : 0
  };
}

/** C138 (2) (utilisateur, 14/12 : « tant que la relance existe, tu laisses le mail dans à ranger… pareil avec les échéances ») :
 *  un mail de « À ranger » reste où il est tant qu'une affaire ouverte le cite : tâche ouverte du mail (mailsTache : ids Outlook),
 *  relance ou échéance ouverte de la même conversation ou née de ce mail. relances = null (lecture ratée) : on garde, rien n'est
 *  rangé à l'aveugle. Les ids sont immuables (Prefer ImmutableId) : ils ne changent pas d'un dossier à l'autre. */
/** @param {any} m @param {{ mailsTache?: Set<string>, relances?: any[] | null }} [o] */
export function affaireOuverte(m, { mailsTache = new Set(), relances = [] } = {}) {
  if (!m) return false;
  if (relances === null) return true;
  if (mailsTache.has(m.id)) return true;
  return relances.some((r) => r && (!r.statut || r.statut === 'ouverte')
    && ((m.conversationId && r.conversation_id === m.conversationId) || r.source_id === 'echeance:outlook:' + m.id || r.source_id === 'outlook:' + m.id));
}
