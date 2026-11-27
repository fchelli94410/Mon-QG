// Cœur de Mon QG — ce que l'écran « Ma journée » lit et écrit (route /api/home?op=coeur).
// Lecture : GET ?op=coeur&vue=jour|semaine|attente|echeances|unjour|mois[&mois=AAAA-MM]
// Écriture : POST ?op=coeur { action, ... } — toujours par le point d'écriture unique (index.js).

import { coeur, preparerRendezVous, verifierRendezVous } from './index.js';
import { jourParis, lirePhraseRapide, ajouterJours } from './dates.js';
import { tableau, maJournee, cetteSemaine, pointsDuMois, unJourAReproposer, relancesADecider, prochaineRelanceParDefaut } from './regles.js';

const MAX_QUESTIONS = 3; // Q5 : 3 questions visibles au plus

// Rendez-vous Outlook du jour (ou de la semaine). Sans connexion Outlook (version de test), la liste est vide
// et l'écran le dit : jamais d'erreur qui bloque la journée.
async function rendezVous(debut, fin) {
  try {
    const { jetonServeur } = await import('../_tri.js');
    const { getMsEvents } = await import('../_ms.js');
    const at = await jetonServeur('Calendars.ReadWrite offline_access').catch(() => null);
    if (!at) return { evenements: [], agenda: 'absent' };
    const r = await getMsEvents(at, `${debut}T00:00:00${decalage(debut)}`, `${fin}T23:59:59${decalage(fin)}`);
    if (!r.events) return { evenements: [], agenda: 'erreur' };
    const evenements = r.events.map((e) => ({
      id: e.id,
      titre: e.title,
      // l'heure affichée est celle de Paris
      debut: e.date && e.date.start && e.date.start.length > 10 ? heureParis(e.date.start) : (e.date && e.date.start) || '',
      journee: !!(e.date && e.date.start && e.date.start.length <= 10)
    }));
    return { evenements, agenda: 'ok' };
  } catch {
    return { evenements: [], agenda: 'erreur' };
  }
}

// Décalage horaire de Paris ce jour-là (+01:00 l'hiver, +02:00 l'été).
export function decalage(jour) {
  const t = new Intl.DateTimeFormat('en', { timeZone: 'Europe/Paris', timeZoneName: 'shortOffset' }).format(new Date(`${jour}T12:00:00Z`));
  const h = Number((t.match(/GMT([+-]\d+)/) || [])[1] || 1);
  return `${h >= 0 ? '+' : '-'}${String(Math.abs(h)).padStart(2, '0')}:00`;
}

export function heureParis(iso) {
  const d = new Date(iso);
  const j = jourParis(d);
  const h = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
  return `${j}T${h}`;
}

async function donnees(c) {
  const [taches, relances, questions] = await Promise.all([
    c.base.lire('qg_taches', { statut: 'ouverte' }),
    c.base.lire('qg_relances', { statut: 'ouverte' }),
    c.base.lire('qg_questions', { statut: 'ouverte' })
  ]);
  return { taches, relances, questions };
}

export async function lireVue(vue, params = {}, c = coeur({ qui: 'ecran' })) {
  const auj = jourParis();
  const d = await donnees(c);
  const questions = d.questions.sort((a, b) => String(a.cree_le).localeCompare(String(b.cree_le)));
  const q = { questions: questions.slice(0, MAX_QUESTIONS).map((x) => ({ id: x.id, texte: x.texte, choix: x.choix })), questions_en_attente: Math.max(0, questions.length - MAX_QUESTIONS) };
  if (vue === 'tableau') {
    const [rv, faites] = await Promise.all([rendezVous(auj, ajouterJours(auj, 1)), c.base.lire('qg_taches', { statut: 'faite' })]);
    const colonnes = tableau({ ...d, evenements: rv.evenements }, auj);
    const fait = faites.filter((t) => t.fait_le && jourParis(new Date(t.fait_le)) === auj).length;
    const reste = colonnes[0].cartes.length;
    return { aujourdhui: auj, colonnes, agenda: rv.agenda, fait, reste, questions: questions.map((x) => ({ id: x.id, texte: x.texte, choix: x.choix })) };
  }
  if (vue === 'semaine') {
    const rv = await rendezVous(auj, ajouterJours(auj, 6));
    return { aujourdhui: auj, jours: cetteSemaine({ ...d, evenements: rv.evenements }, auj), agenda: rv.agenda, ...q };
  }
  if (vue === 'attente') return { aujourdhui: auj, relances: d.relances.filter((r) => r.genre === 'attente').sort((a, b) => String(a.prochaine).localeCompare(String(b.prochaine))) };
  if (vue === 'echeances') return { aujourdhui: auj, echeances: d.relances.filter((r) => r.genre === 'echeance').sort((a, b) => String(a.prochaine).localeCompare(String(b.prochaine))) };
  if (vue === 'unjour') return { aujourdhui: auj, taches: d.taches.filter((t) => !t.date).sort((a, b) => String(a.un_jour_depuis).localeCompare(String(b.un_jour_depuis))) };
  if (vue === 'mois') {
    const mois = /^\d{4}-\d{2}$/.test(params.mois || '') ? params.mois : auj.slice(0, 7);
    return { aujourdhui: auj, mois, points: pointsDuMois(d.relances, mois) };
  }
  // vue « jour » (accueil)
  const [rv, faites] = await Promise.all([rendezVous(auj, auj), c.base.lire('qg_taches', { statut: 'faite' })]);
  const j = maJournee({ ...d, evenements: rv.evenements }, auj);
  const faitAujourdhui = faites.filter((t) => t.fait_le && jourParis(new Date(t.fait_le)) === auj).length;
  return {
    aujourdhui: auj,
    lignes: j.lignes,
    rendez_vous: j.rendez_vous,
    agenda: rv.agenda,
    reste: j.reste,
    fait: faitAujourdhui,
    a_decider: relancesADecider(d.relances, auj).length,
    un_jour_a_revoir: unJourAReproposer(d.taches, auj).length,
    ...q
  };
}

// Une action venue de l'écran. Renvoie toujours { ok, message } en mots simples.
export async function agir(corps, c = coeur({ qui: 'ecran' })) {
  const a = corps || {};
  const auj = jourParis();
  switch (a.action) {
    case 'faite': await c.terminerTache(a.id); return { ok: true, message: 'Fait' };
    case 'annuler': await c.rouvrirTache(a.id); return { ok: true, message: 'Remis' };
    case 'effacer': await c.supprimerTache(a.id); return { ok: true, message: 'Effacé' };
    case 'deplacer': {
      const date = a.date === 'demain' ? ajouterJours(auj, 1) : a.date || null;
      await c.deplacerTache(a.id, date);
      return { ok: true, message: date ? `Déplacé au ${date.slice(8, 10)}/${date.slice(5, 7)}` : 'Rangé dans « Un jour »' };
    }
    case 'ordonner': await c.ordonnerTache(a.id, a.ordre); return { ok: true, message: '' };
    // la liste des tâches dans l'ordre choisi à la main (T11) : 1, 2, 3…
    case 'ordonner_liste': {
      const ids = (a.ids || []).slice(0, 200);
      for (let i = 0; i < ids.length; i++) await c.ordonnerTache(ids[i], i + 1);
      return { ok: true, message: '' };
    }
    case 'repondre': await c.repondre(a.id, a.choix); return { ok: true, message: 'Noté' };
    // lignes « relance » de la journée
    case 'relance_reponse': await c.fermerRelance(a.id, 'reponse'); return { ok: true, message: 'Relance fermée' };
    case 'relance_faite': await c.relanceEnvoyee(a.id, auj); return { ok: true, message: `Prochaine relance le ${fmt(prochaineRelanceParDefaut(auj))}` };
    case 'relance_reporter': {
      const date = a.date === 'demain' ? ajouterJours(auj, 1) : a.date;
      if (!date) return { ok: false, message: 'Date manquante' };
      await c.reporterRelance(a.id, date);
      return { ok: true, message: `Reportée au ${fmt(date)}` };
    }
    case 'relance_abandon': await c.fermerRelance(a.id, 'abandon'); return { ok: true, message: 'Relance abandonnée' };
    case 'ajouter': return ajouter(c, String(a.texte || ''), auj);
    default: return { ok: false, message: 'Action inconnue' };
  }
}

const fmt = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

// « Ajouter » : la phrase est lue sans IA quand c'est sûr ; sinon elle devient une tâche du jour avec ce texte.
async function ajouter(c, texte, auj) {
  texte = texte.trim();
  if (!texte) return { ok: false, message: 'Rien à ajouter' };
  const p = lirePhraseRapide(texte, auj);
  if (p && p.type === 'rdv') {
    const prep = preparerRendezVous({ titre: p.titre, date: p.date, heure: p.heure });
    try {
      const { jetonServeur } = await import('../_tri.js');
      const { getMsEvents } = await import('../_ms.js');
      const at = await jetonServeur('Calendars.ReadWrite offline_access').catch(() => null);
      if (!at) return { ok: false, message: 'Agenda Outlook non branché ici' };
      const ex = await getMsEvents(at, `${p.date}T00:00:00${decalage(p.date)}`, `${p.date}T23:59:59${decalage(p.date)}`);
      const existants = (ex.events || []).map((e) => ({ titre: e.title, debut: e.date && e.date.start ? heureParis(e.date.start) : '' }));
      const v = verifierRendezVous(existants, p);
      if (v.action === 'existe') return { ok: true, message: `Déjà dans l'agenda : ${v.evenement.titre}` };
      if (v.action === 'question') return { ok: false, message: `Il y a déjà « ${v.evenement.titre} » à ${p.heure.replace(':', ' h ')}. Dis « ajoute quand même » pour le garder aussi.` };
      const r = await fetch('https://graph.microsoft.com/v1.0/me/events', { method: 'POST', headers: { Authorization: `Bearer ${at}`, 'Content-Type': 'application/json' }, body: JSON.stringify(prep.graph) });
      if (!r.ok) return { ok: false, message: `Outlook a refusé (${r.status})` };
      return { ok: true, message: `C'est fait : ${p.titre}, ${fmt(p.date)} à ${p.heure.replace(':', ' h ')}` };
    } catch (e) {
      return { ok: false, message: 'Outlook injoignable' };
    }
  }
  if (p && p.type === 'relance') {
    const r = await c.creerRelance({ objet: p.titre, contact: p.titre, prochaine: p.date || undefined, source: 'ecran' });
    return r.action === 'question' ? { ok: true, message: 'Question ajoutée en haut', question: true } : { ok: true, message: r.action === 'cree' ? 'Relance ajoutée' : 'Déjà suivi' };
  }
  const titre = p && p.type === 'tache' ? p.titre : texte.replace(/^./, (x) => x.toUpperCase());
  const date = p && p.date ? p.date : auj;
  const r = await c.creerTache({ titre, date, source: 'ecran' });
  if (r.action === 'question') return { ok: true, message: 'Question ajoutée en haut', question: true };
  return { ok: true, message: r.action === 'cree' ? 'Ajouté' : 'Déjà dans ta liste, mise à jour' };
}
