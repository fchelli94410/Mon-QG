// Cœur de Mon QG — ce que l'écran « Ma journée » lit et écrit (route /api/home?op=coeur).
// Lecture : GET ?op=coeur&vue=jour|semaine|attente|echeances|unjour|mois[&mois=AAAA-MM]
// Écriture : POST ?op=coeur { action, ... } — toujours par le point d'écriture unique (index.js).

import { coeur, preparerRendezVous, verifierRendezVous } from './index.js';
import { jourParis, lirePhraseRapide, ajouterJours } from './dates.js';
import { tableau, programme, maJournee, pointsDuMois, unJourAReproposer, relancesADecider, prochaineRelanceParDefaut } from './regles.js';

// Synchronisation de transition avec Notion, en arrière-plan, au plus une fois toutes les 10 minutes par serveur.
let derniereSynchro = 0;
async function synchroNotion(c) {
  const { lireNotionPourTransfert } = await import('./notion.js');
  const { synchroniser } = await import('./transfert.js');
  const bilan = await synchroniser(c, await lireNotionPourTransfert());
  // filet de sécurité : brouillons de Claude liés à une tâche et envoyés sans que l'alerte d'Outlook soit arrivée
  try {
    const { jetonServeur } = await import('../_tri.js');
    const at = await jetonServeur().catch(() => null);
    if (at) bilan.brouillons = await (await import('./brouillons.js')).verifierBrouillons(c, at);
  } catch (e) { console.warn('brouillons', e.message); }
  return bilan;
}
export function synchroSiBesoin(c, { attendre = (p) => p } = {}) {
  if (process.env.COEUR_SANS_SYNCHRO || Date.now() - derniereSynchro < 10 * 60000) return null;
  derniereSynchro = Date.now();
  const p = synchroNotion(c).catch((e) => { derniereSynchro = 0; console.warn('synchro Notion', e.message); });
  attendre(p);
  return 'lancee';
}

const MAX_QUESTIONS = 3; // Q5 : 3 questions visibles au plus

// Lecture des projets et idées (Notion). Remplaçables dans les tests.
export const lecteurs = {
  projets: async () => (await import('./notion.js')).lireProjets(),
  idees: async () => (await import('./notion.js')).lireIdees()
};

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
      fin: e.date && e.date.end && e.date.end.length > 10 ? heureParis(e.date.end) : null,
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

// Une question en deux lignes (Franck, 27/11) : le sujet en gras, et dessous ce que Mon QG demande, en court.
const court = (s, n = 48) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };
const nom = (c) => String(c || '').replace(/\s*[(;–,].*$/, '').trim();
export function presenter(q, { taches = [], relances = [] } = {}) {
  const a = q.action || {};
  const parId = (liste, id) => liste.find((x) => x.id === id);
  if (a.type === 'meme_tache') {
    const autre = parId(taches, a.existant);
    return { titre: court(a.donnees && a.donnees.titre), sous: autre ? `Même chose que « ${court(autre.titre, 40)} » ?` : 'Déjà dans ta liste ?' };
  }
  if (a.type === 'meme_relance') {
    const autre = parId(relances, a.existant);
    const qui = nom(a.donnees && a.donnees.contact);
    return { titre: court(`${qui ? qui + ' · ' : ''}${a.donnees && a.donnees.objet}`), sous: autre ? `Même attente que « ${court(autre.objet, 40)} » ?` : 'Déjà suivie ?' };
  }
  if (a.type === 'fermer_relance') {
    const r = parId(relances, a.relance);
    return { titre: court(q.texte.split(' a écrit ')[0] ? `Mail de ${q.texte.split(' a écrit ')[0]}` : 'Nouveau mail'), sous: r ? `Est-ce la réponse pour « ${court(r.objet, 40)} » ?` : 'Est-ce la réponse attendue ?' };
  }
  if (q.contexte && q.contexte.titre) return { titre: court(q.contexte.titre), sous: q.contexte.sous || '' };
  return { titre: court(q.texte, 60), sous: '' };
}

export async function lireVue(vue, params = {}, c = coeur({ qui: 'ecran' })) {
  const auj = jourParis();
  const synchro = vue === 'jour' && params.attendre ? synchroSiBesoin(c, { attendre: params.attendre }) : null;
  const d = await donnees(c);
  const questions = d.questions.sort((a, b) => String(a.cree_le).localeCompare(String(b.cree_le)));
  const q = { questions: questions.slice(0, MAX_QUESTIONS).map((x) => ({ id: x.id, texte: x.texte, choix: x.choix, ...presenter(x, d) })), questions_en_attente: Math.max(0, questions.length - MAX_QUESTIONS) };
  if (vue === 'notes') return { aujourdhui: auj, notes: params.id ? await c.commentaires(params.id) : [] };
  if (vue === 'mois') {
    const mois = /^\d{4}-\d{2}$/.test(params.mois || '') ? params.mois : auj.slice(0, 7);
    return { aujourdhui: auj, mois, points: pointsDuMois(d.relances, mois) };
  }
  if (vue === 'programme') {
    return { aujourdhui: auj, ...programme(d, auj, params.periode || 'semaine') };
  }
  if (vue === 'projets') {
    let erreur = null;
    const [projets, genres] = await Promise.all([(lecteurs.projets)().catch((e) => { erreur = `Notion : ${e.message}`; return null; }), c.base.etats('dossier:').catch(() => ({}))]);
    // Projets (vrais projets, objectif de fin) ou Suivis (un problème à régler) : choisi une fois par Franck
    return { aujourdhui: auj, projets: projets && projets.map((p) => ({ ...p, genre: (genres[p.id] && genres[p.id].genre) || null })), erreur };
  }
  if (vue === 'idees') {
    let erreur = null;
    const idees = await (lecteurs.idees)().catch((e) => { erreur = `Notion : ${e.message}`; return null; });
    return { aujourdhui: auj, idees, erreur };
  }
  // vue « jour » (accueil) : rendez-vous, à faire, projets en cours, puis questions (Franck, 27/11)
  const [rv, faites, projets] = await Promise.all([rendezVous(auj, ajouterJours(auj, 1)), c.base.lire('qg_taches', { statut: 'faite' }), (lecteurs.projets)().catch(() => [])]);
  const j = maJournee({ ...d, evenements: rv.evenements }, auj);
  const demain = ajouterJours(auj, 1);
  const rdvDemain = rv.evenements.filter((e) => e.debut && e.debut.slice(0, 10) === demain).sort((a, b) => a.debut.localeCompare(b.debut));
  const faitAujourdhui = faites.filter((t) => t.fait_le && jourParis(new Date(t.fait_le)) === auj).length;
  return {
    aujourdhui: auj,
    lignes: j.lignes,
    rendez_vous: j.rendez_vous,
    rendez_vous_demain: rdvDemain,
    synchro,
    agenda: rv.agenda,
    reste: j.reste,
    fait: faitAujourdhui,
    a_decider: relancesADecider(d.relances, auj).length,
    un_jour_a_revoir: unJourAReproposer(d.taches, auj).length,
    projets: projets.filter((p) => p.etat === 'En cours'),
    ...q
  };
}

// Une action venue de l'écran. Renvoie toujours { ok, message } en mots simples.
export async function agir(corps, c = coeur({ qui: 'ecran' })) {
  const a = corps || {};
  const auj = jourParis();
  const { copierTache, copierRelance } = await import('./miroir.js');
  const tache = async (fn, quoi) => { const r = await fn(); await copierTache(r && r.tache, quoi); return r; };
  const rel = async (fn, quoi) => { const r = await fn(); await copierRelance(r && r.relance, quoi); return r; };
  switch (a.action) {
    case 'faite': await tache(() => c.terminerTache(a.id), 'faite'); return { ok: true, message: 'Fait' };
    // « Fait, j'attends une réponse » : la tâche est faite et une relance prend le relais (5 jours ouvrés)
    case 'faite_attente': {
      const t = (await tache(() => c.terminerTache(a.id), 'faite')).tache;
      const qui = contactDe(t.detail);
      const r = await c.creerRelance({ objet: t.titre, contact: qui.contact, destinataires: qui.adresses, envoye_le: auj, mail_lien: t.mail_lien, source: 'ecran' });
      if (r.action === 'cree') await copierRelance(r.relance, 'creee').then(async (n) => { if (n && n.id) await c.base.modifier('qg_relances', r.relance.id, { notion_id: n.id }); });
      return r.action === 'question' ? { ok: true, message: 'Fait. Une question t’attend en haut', question: true } : { ok: true, message: `Fait. Relance le ${fmt(r.relance.prochaine)}` };
    }
    case 'annuler': await tache(() => c.rouvrirTache(a.id), 'rouverte'); return { ok: true, message: 'Remis' };
    case 'effacer': await tache(() => c.supprimerTache(a.id), 'supprimee'); return { ok: true, message: 'Effacé' };
    case 'deplacer': {
      const date = a.date === 'demain' ? ajouterJours(auj, 1) : a.date || null;
      await tache(() => c.deplacerTache(a.id, date), 'deplacee');
      return { ok: true, message: date ? `Déplacé au ${date.slice(8, 10)}/${date.slice(5, 7)}` : 'Rangé dans « Un jour »' };
    }
    case 'ordonner': await c.ordonnerTache(a.id, a.ordre); return { ok: true, message: '' };
    // la liste des tâches dans l'ordre choisi à la main (T11) : 1, 2, 3…
    case 'ordonner_liste': {
      const ids = (a.ids || []).slice(0, 200);
      for (let i = 0; i < ids.length; i++) await c.ordonnerTache(ids[i], i + 1);
      return { ok: true, message: '' };
    }
    case 'repondre': {
      // A4 : un rendez-vous trouvé dans un mail n'est posé dans l'agenda qu'après le Oui de Franck
      const q = await c.base.un('qg_questions', 'id', a.id);
      let message = 'Noté';
      if (q && q.statut === 'ouverte' && q.action && q.action.type === 'creer_rdv' && a.choix === 'Oui') {
        const { jetonServeur } = await import('../_tri.js');
        const { poserRdv } = await import('../_rdvmail.js');
        const at = await jetonServeur('Calendars.ReadWrite offline_access').catch(() => null);
        if (!at) return { ok: false, message: 'Agenda Outlook injoignable, réessaie plus tard' };
        const p = await poserRdv(at, q.action.rdv, q.action.mail);
        if (p.erreur) return { ok: false, message: `Outlook a refusé (${p.erreur})` };
        message = p.fait === 'deja' ? 'Déjà dans l’agenda' : p.fait === 'annule' ? 'Marqué annulé dans l’agenda' : p.fait === 'deplace' ? 'Déplacé dans l’agenda' : 'Ajouté à l’agenda';
      }
      const r = await c.repondre(a.id, a.choix);
      // une relance née de la réponse est recopiée dans Notion (l'ancienne appli la voit aussi)
      const res = r && r.resultat;
      if (res && res.relance && res.action === 'cree') await copierRelance(res.relance, 'creee').then(async (n) => { if (n && n.id) await c.base.modifier('qg_relances', res.relance.id, { notion_id: n.id }); });
      if (res && res.relance && res.action === 'fermee') await copierRelance(res.relance, 'reponse');
      return { ok: true, message };
    }
    // lignes « relance » de la journée
    case 'relance_reponse': await rel(() => c.fermerRelance(a.id, 'reponse'), 'reponse'); return { ok: true, message: 'Relance fermée' };
    case 'relance_faite': await rel(() => c.relanceEnvoyee(a.id, auj), 'relancee'); return { ok: true, message: `Prochaine relance le ${fmt(prochaineRelanceParDefaut(auj))}` };
    case 'relance_reporter': {
      const date = a.date === 'demain' ? ajouterJours(auj, 1) : a.date;
      if (!date) return { ok: false, message: 'Date manquante' };
      await rel(() => c.reporterRelance(a.id, date), 'reportee');
      return { ok: true, message: `Reportée au ${fmt(date)}` };
    }
    case 'relance_abandon': await rel(() => c.fermerRelance(a.id, 'abandon'), 'abandon'); return { ok: true, message: 'Relance abandonnée' };
    // Commentaire écrit ou dicté (suivi, compréhension du dossier), recopié dans Notion (fiche de la tâche ou notes de la relance)
    case 'commentaire': {
      const table = a.genre === 'tache' ? 'qg_taches' : 'qg_relances';
      const { element } = await c.commenter(table, a.id, a.texte);
      const { copierCommentaire } = await import('./miroir.js');
      await copierCommentaire(table, element, String(a.texte).trim(), fmt(auj));
      return { ok: true, message: 'Commentaire noté' };
    }
    case 'genre_dossier': await c.base.etatEcrire('dossier:' + a.id, { genre: a.genre === 'projet' ? 'projet' : 'suivi' }); return { ok: true, message: a.genre === 'projet' ? 'Rangé dans Projets' : 'Rangé dans Suivis' };
    case 'ajouter': return ajouter(c, String(a.texte || ''), auj);
    default: return { ok: false, message: 'Action inconnue' };
  }
}

// « Amazon (retour@amazon.fr) : 3 colis… » → contact « Amazon <retour@amazon.fr> », adresse retour@amazon.fr
export function contactDe(detail) {
  const t = String(detail || '');
  const adresses = [...new Set((t.match(/[\w.+-]+@[\w-]+\.[\w.-]+/g) || []).map((x) => x.toLowerCase()))];
  const m = t.match(/^\s*([^:(]{2,60}?)\s*\(([^)]*@[^)]*)\)/);
  return { contact: m ? `${m[1].trim()} <${m[2].trim()}>` : (adresses[0] || null), adresses };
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
      if (!ex.events) return { ok: false, message: 'Outlook ne répond pas, rien n’a été ajouté' };
      const existants = ex.events.map((e) => ({ titre: e.title, debut: e.date && e.date.start && e.date.start.length > 10 ? heureParis(e.date.start) : '', fin: e.date && e.date.end && e.date.end.length > 10 ? heureParis(e.date.end) : null }));
      const v = verifierRendezVous(existants, p);
      const h = (x) => x.replace(':', ' h ').replace(' h 00', ' h');
      if (v.action === 'existe') return { ok: true, message: `Déjà dans l'agenda : ${v.evenement.titre}` };
      // jamais deux rendez-vous qui se chevauchent : on propose le premier créneau libre
      if (v.action === 'chevauchement') return { ok: false, message: `Pas ajouté : « ${v.evenement.titre} » occupe déjà ce créneau.${v.libre ? ` Libre à ${h(v.libre)}.` : ''}` };
      const r = await fetch('https://graph.microsoft.com/v1.0/me/events', { method: 'POST', headers: { Authorization: `Bearer ${at}`, 'Content-Type': 'application/json' }, body: JSON.stringify(prep.graph) });
      if (!r.ok) return { ok: false, message: `Outlook a refusé (${r.status})` };
      return { ok: true, message: `C'est fait : ${prep.titre}, ${fmt(p.date)} à ${h(p.heure)}. Rappel la veille à 19 h.` };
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
