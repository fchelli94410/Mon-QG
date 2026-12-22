// Cœur de Mon QG — ce que l'écran « Ma journée » lit et écrit (route /api/home?op=coeur).
// Lecture : GET ?op=coeur&vue=jour|semaine|attente|echeances|unjour|mois[&mois=AAAA-MM]
// Écriture : POST ?op=coeur { action, ... } — toujours par le point d'écriture unique (index.js).

import { coeur, verifierRendezVous } from './index.js';
import { effets, quandLisible, ouiNon } from './guichet.js';
import { texteMemesTaches } from './questionsForme.js';
import { cartesVisibles } from './carteClaire.js'; // C146, C153
import { horsListe, attentesVisibles } from './technique.js'; // C157
import { PAS_CLAIRE } from './questionsFile.js';
import { jourParis, lirePhraseRapide, ajouterJours } from './dates.js';
import { texteDoute, estMoi } from '../_fermeture.js';
import { estMonNom } from '../_config.js';
import { lienAOuvrir } from './lienQuestion.js';
import { lectureCoeur as lectureCoeurSync } from './copieNotion.js';
import { evenementParis, heureParis } from './rdvJour.js';
import { tableau, programme, codeOrdre, pointsDuMois, moisDetail, metriques, prochaineRelanceParDefaut } from './regles.js';

// Synchronisation de transition avec Notion, en arrière-plan, au plus une fois toutes les 10 minutes par serveur.
let derniereSynchro = 0;
async function synchroNotion(c) {
  // RET3 (C91, G1 de la 2e relecture) : temps 1 = synchro Notion → cœur EXACTEMENT comme avant (les dominos de _cascade et de
  // public/dominos.js, écrits dans Notion, reviennent ainsi dans le cœur) ; arrêtée seulement en temps 2 (copie coupée), quand le
  // cœur appliquera lui-même les dominos. Le filet des brouillons ci-dessous continue toujours.
  const { sansNotion, COUPEE } = await import('./copieNotion.js');
  /** @type {any} */
  let bilan = { notion: COUPEE };
  if (!sansNotion()) {
    const { lireNotionPourTransfert } = await import('./notion.js');
    const { synchroniser } = await import('./transfert.js');
    bilan = await synchroniser(c, await lireNotionPourTransfert());
  }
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

// F4 (2e relecture RET3) : l'erreur nomme la source vraiment lue (cœur en lecture du cœur, Notion sinon)
const source = () => (lectureCoeurSync() ? 'Cœur' : 'Notion');
const SANS_DOMINOS = { dominos: false }; // C121 : copie Notion sans domino (fusion, attente devenue tâche)
const MAX_QUESTIONS = 1; // 03/12 (Franck) : UNE seule question à la fois sur l'accueil (remplace Q5 « 3 au plus »)

// Lecture des projets et idées (Notion). Remplaçables dans les tests.
export const lecteurs = {
  projets: async () => (await import('./notion.js')).lireProjets(),
  idees: async () => (await import('./notion.js')).lireIdees(),
  ia: null, // tests : remplace l'appel au modèle qui comprend les phrases
  nouvelleIdee: /** @type {(t: any) => Promise<any>} */ (async (t) => (await import('./miroir.js')).creerIdee(t)), // C78 : fiche « Idée » de Notion (faux Notion dans les tests)
  rdv: undefined, cascade: /** @type {null | ((id: string, body: any) => Promise<any>)} */ (null), // tests : faux Graph de poserRendezVous (lot 2), faux _cascade.modifierItem (changement de dossier)
  fiche: /** @type {null | ((id: string) => Promise<any>)} */ (null), // tests : fiche Notion relue avant la revue des idées (lot 7)
  documents: /** @type {null | ((q: string) => Promise<any[]>)} */ (async (q) => { const [{ chercher }, { ligneFichier }] = await Promise.all([import('../_souvenirs.js'), import('../_chercher.js')]); return (await chercher(q, { sources: ['document'], limite: 10 })).map(ligneFichier); }), // DC09 (ECR27) : fichiers OneDrive de la mémoire
  agenda: /** @type {null | (() => Promise<any>)} */ (null), // tests : clé d'accès d'un faux Outlook pour l'agenda de la vue « jour » (C118)
  outlook: /** @type {null | (() => Promise<any>)} */ (null) // tests : faux Outlook des réponses prêtes (lot 6 : lecture et réécriture du brouillon, jamais d'envoi)
};

// Rendez-vous Outlook du jour (ou de la semaine). Sans connexion Outlook (version de test), la liste est vide
// et l'écran le dit : jamais d'erreur qui bloque la journée.
export async function rendezVous(debut, fin) {
  try {
    const { jetonServeur } = await import('../_tri.js');
    const { getMsEvents } = await import('../_ms.js');
    const at = await (lecteurs.agenda || (() => jetonServeur('Calendars.ReadWrite offline_access')))().catch(() => null);
    if (!at) return { evenements: [], agenda: 'absent' };
    const r = await getMsEvents(at, `${debut}T00:00:00${decalage(debut)}`, `${fin}T23:59:59${decalage(fin)}`);
    if (!r.events) return { evenements: [], agenda: 'erreur' };
    return { evenements: r.events.map(evenementParis), agenda: 'ok' };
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

export { heureParis, evenementParis } from './rdvJour.js'; // AGE3 (C92) : sortis vers rdvJour.js (une seule règle des jours d'un rendez-vous)

async function donnees(c) {
  const [taches, relances, questions] = await Promise.all([
    c.base.lire('qg_taches', { statut: 'ouverte' }),
    c.base.lire('qg_relances', { statut: 'ouverte' }),
    c.base.lire('qg_questions', { statut: 'ouverte' })
  ]);
  return (await import('./estimations.js')).avecRangs(c.base, { taches: cartesVisibles(taches), relances: attentesVisibles(relances), questions }); // TAC12, TAC13 : place à la main, priorité, durée
}
// DON1 (D3, 08/12) : base illisible = « je n'arrive pas à lire tes données » (écran entier), jamais une liste vide
export const lireDonnees = (c) => donnees(c).catch((e) => { throw Object.assign(new Error('Je n’arrive pas à lire tes données. Réessaie dans un moment.'), { manque: [{ source: 'D3', texte: 'Je n’arrive pas à lire tes données.' }], cause: e }); });

// Une question en deux lignes (Franck, 27/11) : le sujet en gras, et dessous ce que Mon QG demande, en court.
const court = (s, n = 48) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };
const nom = (c) => String(c || '').replace(/\s*[(;–,<].*$/, '').trim();
const jjmmCourt = (d) => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(d || '')); return m ? `${m[3]}/${m[2]}` : (/^\d\d\/\d\d$/.test(String(d)) ? String(d) : ''); };
// Le document que cite une question « est-ce la réponse ? » : noté à la création, sinon relu dans son texte (anciennes questions).
export function documentQuestion(q) {
  const ctx = q.contexte || {};
  if (ctx.document && ctx.document.genre && (ctx.document.nom || ctx.document.de)) return ctx.document;
  const t = String(q.texte || '');
  let m = /^(.*?) a écrit « (.*?) »/.exec(t);
  if (m && nom(m[1])) return { genre: 'mail', de: m[1], objet: m[2], quand: ctx.quand || null, lien: ctx.mail_lien || null };
  m = /^Fichier « (.*?) »(?: le (\d\d\/\d\d))?/i.exec(t);
  if (m) return { genre: 'fichier', nom: m[1], quand: m[2] || null, lien: null };
  m = /^Mail de (.*?) « (.*?) »(?: le (\d\d\/\d\d))?/i.exec(t);
  if (m) return { genre: 'mail', de: m[1], objet: m[2], quand: m[3] || null, lien: null };
  return null;
}
// 04/12 (règle E) : chaque question dit qui a écrit, l'objet du mail, la date et l'heure, et ce que « Oui » et « Non » déclenchent.
/** @returns {any} */
export function presenter(q, d = {}) {
  const p = presenterBase(q, d);
  if (p.inutile) return p;
  const ctx = q.contexte || {};
  const a = q.action || {};
  const m = /^(.*?) a écrit « (.*?) »/.exec(q.texte || '');
  const qui = ctx.qui || nom(m ? m[1] : '') || (a.mail && a.mail.from && a.mail.from.emailAddress && (a.mail.from.emailAddress.name || a.mail.from.emailAddress.address)) || null;
  const objet = ctx.objet || (m ? m[2] : null) || (a.mail && a.mail.subject) || null;
  const e = effets(q);
  const on = ouiNon(q);
  // Oui / Non seulement (04/12) : la question fermée remplace l'ancienne phrase à plusieurs boutons
  const fr = a.type === 'fermer_relance'; // la question cite un document : qui / objet / date = ceux du document
  const r = { ...p, sous: (on && on.question) || p.sous, qui: fr ? p.qui : (qui || null), objet: fr ? p.objet : (objet ? court(objet, 90) : null),
    quand: fr ? (String(p.quand_doc || '').length > 10 ? quandLisible(p.quand_doc) : (jjmmCourt(p.quand_doc) || null)) : quandLisible(ctx.quand || q.cree_le || q.posee_le),
    oui: (on && on.oui) || p.oui || e.oui, non: (on && on.non) || p.non || e.non, choix: ['Oui', 'Non'], choix_oui: 'Oui', choix_non: 'Non' };
  const lo = lienAOuvrir(a, ctx) || lienAOuvrir(a, { document: documentQuestion(q) }); // QUE6 : le mail ou le document cité, à un appui
  if (lo) Object.assign(r, { lien_ouvrir: lo.url, lien_genre: lo.genre });
  // 04/12 (Franck) : « un enfant de 10 ans doit comprendre la question, sinon ne la pose pas »
  if (!questionClaire(r)) return { titre: '', sous: '', inutile: true, pas_claire: true };
  // DON2 (C82, relecture) : champ à part, hors du calcul de clarté ; calculé à l'affichage (d.documents = état lu une fois par vue)
  if (fr && d.documents && d.documents.perime && d.documents.texte) r.avertissement = d.documents.texte;
  return r;
}
// Mots de la machine que Franck ne doit jamais lire dans une question (ni dans ce que Oui / Non déclenchent).
const JARGON = /\b(attentes?|clos(e|es)?|cl[ôo]tur\w*|guichet|fusionn\w*|rattach\w*|coach|relances? (fermée|ouverte)s?|question close|id|null|undefined)\b|\(Oui ?=|\(Non ?=/i;
export function questionClaire(r) {
  const s = String(r.sous || '').trim();
  if (!s) return !!String(r.titre || '').trim() && !JARGON.test(String(r.titre || '')); // question en une ligne : le titre doit être clair
  if (s.length > 200) return false;
  return ![s, r.oui, r.non].some((x) => JARGON.test(String(x || '')));
}
/** @returns {any} */
function presenterBase(q, { taches = [], relances = [] } = {}) {
  const a = q.action || {};
  const parId = (liste, id) => liste.find((x) => x.id === id);
  const ouverte = (liste, id) => !!parId(liste, id); // donnees() ne lit que ce qui est ouvert
  const INUTILE = { titre: '', sous: '', inutile: true };
  const le = q.cree_le ? ` (${String(q.cree_le).slice(8, 10)}/${String(q.cree_le).slice(5, 7)})` : '';
  // 03/12 (Franck) : jamais une question dont la réponse n'a plus d'objet (l'élément visé est fermé ou déjà réglé)
  if ((a.type === 'reunir_taches') && !(ouverte(taches, a.garder) && ouverte(taches, a.retirer))) return INUTILE;
  if ((a.type === 'reunir_relances') && !(ouverte(relances, a.garder) && ouverte(relances, a.retirer))) return INUTILE;
  if (a.type === 'rattacher' && !ouverte(a.table === 'qg_relances' ? relances : taches, a.id)) return INUTILE;
  if (a.type === 'un_jour') { const t = parId(taches, a.tache); if (!t || t.date) return INUTILE; }
  if ((a.type === 'decider_relance') && !ouverte(relances, a.relance)) return INUTILE;
  if (a.type === 'envoi_regle_tache' && !ouverte(taches, a.tache)) return INUTILE;
  // 04/12 : rendez-vous déjà passé (OK / Annuler, créneau déplacé, conflit) : plus rien à décider
  if (['creer_rdv', 'rdv_ajoute', 'creneau_deplace', 'conflit_agenda'].includes(a.type)) {
    const jour = (a.rdv && a.rdv.jour) || a.jour || null;
    const auj = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
    if (jour && String(jour).slice(0, 10) < auj) return INUTILE;
  }
  // QUE2 (08/12) : modèle TAC9 de la spec § 4.10 (20 mots au plus)
  if (a.type === 'reunir_taches') {
    const x = parId(taches, a.garder), y = parId(taches, a.retirer);
    return { titre: court(y.titre, 70), sous: texteMemesTaches(y.titre, x.titre), oui: 'je garde une seule tâche', non: 'je garde les deux tâches' };
  }
  if (a.type === 'meme_tache') {
    const autre = parId(taches, a.existant);
    return { titre: court(a.donnees && a.donnees.titre), sous: autre ? `Tu as déjà la tâche « ${court(autre.titre, 50)} ». C’est la même chose ?` : 'Tu as déjà cette tâche dans ta liste ?', oui: 'je n’ajoute rien', non: 'j’ajoute une nouvelle tâche' };
  }
  if (a.type === 'meme_relance') {
    const autre = parId(relances, a.existant);
    const qui = nom(a.donnees && a.donnees.contact);
    return { titre: court(`${qui ? qui + ' · ' : ''}${a.donnees && a.donnees.objet}`), sous: autre ? `Tu attends déjà une réponse${qui ? ' de ' + qui : ''} sur « ${court(autre.objet, 50)} ». C’est la même chose ?` : `Tu attends déjà une réponse${qui ? ' de ' + qui : ''} sur ce dossier ?`, oui: 'je n’ajoute rien', non: 'je surveille aussi cette nouvelle réponse' };
  }
  if (a.type === 'fermer_relance') {
    // 04/12 (Franck) : la question cite LE document trouvé (fichier ou mail), avec SA date — jamais « un contact »
    // ni l'heure à laquelle la question a été créée. Document inconnu = question pas posée.
    const r = parId(relances, a.relance);
    if (!r) return INUTILE;
    const doc = documentQuestion(q);
    if (!doc) return INUTILE;
    const deMoi = (x) => estMoi(x) || estMonNom(x); // adresse, ou nom affiché gardé dans les questions déjà posées
    if (deMoi((q.contexte || {}).qui) || (doc.genre === 'mail' && deMoi(doc.de))) return INUTILE; // 08/12 : un mail de l'utilisateur lui-même n'est jamais « la réponse » (revue REL4)
    const attendu = court((q.contexte && q.contexte.attendu) || r.objet, 70);
    const sous = texteDoute({ attendu: String(attendu).replace(/^[^:]{1,60}:\s*/, ''), contact: r.contact, preuve: doc.genre === 'fichier' ? { genre: 'fichier' } : { genre: 'mail', de: doc.de, quand: doc.quand } }); // REL3 (spec § 4.10)
    const jour = doc.quand ? jjmmCourt(doc.quand) : '';
    const le = jour ? ` le ${jour}` : '';
    const oui = a.element ? `je coche « ${court(a.element, 40)} », je surveille le reste` : 'c’est réglé, je ne surveille plus ce dossier', non = 'je continue de surveiller';
    if (doc.genre === 'fichier') {
      return { titre: court(`Fichier reçu${le}`, 80), sous,
        oui, non, qui: null, objet: court(doc.nom, 90), quand_doc: doc.quand, lien: doc.lien || null };
    }
    const qui = nom(doc.de);
    return { titre: court(`Mail de ${qui}${le}`, 80), sous,
      oui, non, qui, objet: doc.objet ? court(doc.objet, 90) : null, quand_doc: doc.quand, lien: doc.lien || null };
  }
  if (q.contexte && q.contexte.titre) return { titre: court(q.contexte.titre, 70), sous: q.contexte.sous || '' };
  return { titre: court(q.texte, 90), sous: '' };
}

// La file des questions : vérifiée par le guichet (au plus toutes les 5 minutes en entier ; sinon simple rangement).
// C118 (14/12) : la date du dernier tri est aussi gardée dans qg_etat (guichet:dernier_tri) : une instance neuve (démarrage à
// froid) ne refait plus le tri complet si une autre (écran, tri des mails) l'a fait il y a moins de 5 minutes.
// Relecture C118 : un seul tri à la fois par instance (promesse partagée, date notée avant tout await) ; date écrite après un
// tri réussi seulement ; une date gardée « dans le futur » (plus de 60 s) est ignorée.
let dernierTri = 0, forcerTri = false, triEnCours = /** @type {Promise<any> | null} */ (null);
const CLE_TRI = 'guichet:dernier_tri', TRI_MS = 5 * 60000;
async function dateTriRecente(c) {
  const v = (await Promise.resolve().then(() => c.base.etats(CLE_TRI)).catch(() => ({})))[''];
  const t = Date.parse(String(v || '')), n = Date.now();
  if (Number.isNaN(t) || n - t > TRI_MS || t > n + 60000) return false;
  dernierTri = t; return true;
}
/** null = pas de tri à faire ; sinon la promesse du bilan (null si qg_etat dit qu'il vient d'être fait). */
function lancerTri(c, force, o) {
  if (triEnCours && !force) return triEnCours;
  const garde = !force && !forcerTri;
  if (garde && Date.now() - dernierTri <= TRI_MS) return null;
  const avant = triEnCours;
  dernierTri = Date.now(); forcerTri = false;
  const p = (async () => {
    if (avant) await avant.catch(() => {});
    if (garde && await dateTriRecente(c)) return null;
    const b = await c.guichet().trier(o);
    Promise.resolve().then(() => c.base.etatEcrire(CLE_TRI, new Date().toISOString())).catch(() => {}); // sans attendre
    return b;
  })();
  triEnCours = p;
  p.catch(() => {}).finally(() => { if (triEnCours === p) triEnCours = null; });
  return p;
}
// QUE5 (08/12) : plan = true (écran, Claude) → la file du jour, 5 questions par jour de Paris au plus (guichet.planifier) ;
// plan = false (tri des mails) → toute la file vérifiée, sans rien compter.
// C93 (MES2 T6) : lecture = true (robot d'écran de nuit) → la file rangée telle quelle, sans tri du guichet ni planifier (aucune écriture,
// aucune question comptée comme montrée : QUE5 et T4 ne sont pas touchés).
export async function fileQuestions(c, d = /** @type {any} */ (null), { force = false, notion = false, budgetMs = 4000, plan = false, lecture = false } = {}) {
  const dd = d || await donnees(c);
  const pres = (x) => presenter(x, dd);
  if (lecture) return (await c.base.lire('qg_questions', { statut: 'ouverte' })).filter((x) => !pres(x).inutile).sort(c.guichet().rang);
  const fin = (file) => (plan ? c.guichet().planifier(file) : file);
  // DOS4 (spec § 4.6) : au tri des mails, une fois par jour, « On ajoute une étape ? » pour les dossiers sans étape depuis le 8e jour
  if (force && notion && !plan) await (await import('./dossiersVue.js')).poserQuestionsEtape(c, { projets: lecteurs.projets }).catch((e) => console.warn('dossiers sans étape', e.message));
  const tri = lancerTri(c, force, { notion, budgetMs, presenter: pres });
  if (tri) {
    try {
      const b = await tri;
      if (b) return fin(b.ouvertes.filter((x) => !pres(x).inutile));
    } catch (e) { console.warn('tri des questions', e.message); }
  }
  const ouvertes = (await c.base.lire('qg_questions', { statut: 'ouverte' })).filter((x) => !pres(x).inutile);
  return fin(ouvertes.sort(c.guichet().rang));
}
export const remettreTriAZero = () => { dernierTri = 0; forcerTri = true; };

// 04/12 (règles B, C, D) : le guichet vérifie chaque question ouverte (réponse déjà écrite → « Traité », doublons réunis)
// puis la file est rangée par urgence ; UNE seule question est montrée, la suivante vient après la réponse.
/** @param {any} c @param {any} d @param {{ lecture?: boolean, docs?: Promise<any> | null }} [o] docs : état des documents déjà demandé */
export async function questionsDe(c, d, { lecture = false, docs = null } = {}) {
  const inv = await import('./inventaireDocs.js');
  const pDocs = docs || inv.etatEnCache(); // DON2 : en parallèle de la file, gardé 10 min (jamais une attente de Graph à chaque geste)
  pDocs.catch(() => {}); // lu seulement si une question cite un document
  const file = await fileQuestions(c, d, { plan: true, lecture });
  const montrees = file.slice(0, MAX_QUESTIONS), dq = { ...d, documents: await inv.documentsPourVue(montrees, { lire: () => pDocs }) };
  return { questions: montrees.map((x) => ({ id: x.id, texte: x.texte, choix: x.choix, ...presenter(x, dq) })), questions_en_attente: Math.max(0, file.length - MAX_QUESTIONS), ...(file.demain ? { questions_demain: file.demain } : {}) };
}
/** @param {string} vue @param {any} [params] @param {any} [c] @param {{ lecture?: boolean }} [o] lecture : robot d'écran (C93), sans tri ni planifier des questions */
export async function lireVue(vue, params = {}, c = coeur({ qui: 'ecran' }), { lecture = false } = {}) {
  const auj = jourParis();
  const synchro = vue === 'jour' && params.attendre && !lecture ? synchroSiBesoin(c, { attendre: params.attendre }) : null;
  if (vue === 'reglages') return { aujourdhui: auj }; // lot 7 (ECR20) : la page Réglages lit seulement l'appareil (qg_reglages)
  const accueil = () => import('./vueJour.js').then((J) => J.vueJour(c, auj, { synchro, lecture })); // C118 : lectures en parallèle
  const CONNUES = ['tout', 'agenda', 'attente', 'dossiers4', 'dossier', 'fiche8', 'fiche', 'reponses', 'faitseul', 'questions', 'huit', 'notes', 'mois', 'metriques', 'programme', 'projets', 'dossiers', 'idees'];
  if (vue === 'jour' || !CONNUES.includes(vue)) return accueil(); // vue inconnue = accueil, comme avant (relecture C118, F1)
  if (vue === 'huit') { // DC09 : iPhone et ordinateur. C152 : tout part en même temps ; plus de file des questions ici (C130 : aucune question à l'écran ; si QUESTIONS_A_L_ECRAN revient dans public/accueil.js, remettre q: questionsDe)
    const [H, J, A] = await Promise.all([import('./huitJours.js'), import('./vueJour.js'), import('./agendaVue.js')]), cp = { ...c, base: J.prelu(c.base, J.ETATS) };
    return H.vueHuit(cp, lireDonnees(cp), auj, { rdv: A.lecteursAgenda.rdv || rendezVous, sources: () => sourcesSures(cp), q: {}, idees: lecteurs.idees, ch: J.chrono('vue huit') });
  }
  const d = await lireDonnees(c);
  // lot 2 : Tout voir (toutVue.js) et fiche d'une tâche (ficheVue.js), sans la file des questions
  // DON1 (C90) : Tout voir dit aussi les sources communes de l'accueil (D1 mails, D6 robots, alertes MES4) ; J'attends dit celles
  // dont ses attentes dépendent (tri des mails et robot Mémoire, qui ferment les attentes seuls) : jamais une liste qui passerait pour « à jour »
  if (vue === 'tout') { const [v, s] = await Promise.all([(await import('./toutVue.js')).vueTout(c, d, auj, { idees: lecteurs.idees }), sourcesSures(c)]); return { ...v, manque: [...v.manque, ...s.manque], alertes_robots: s.alertes }; }
  if (vue === 'agenda') return (await import('./agendaVue.js')).vueAgenda(c, d, auj, { params, rdv: rendezVous }); // lot 4 : Agenda et Une date
  if (vue === 'attente') { const A = await import('./attenteVue.js'); if (params.id) return A.vueFicheAttente(c, String(params.id), auj); const [v, s] = await Promise.all([A.vueAttends(c, d, auj), sourcesSures(c).then(pourAttentes)]); return { ...v, manque: [...(v.manque || []), ...s.manque], alertes_robots: s.alertes }; } // lot 3 : J'attends, fiche d'une attente ou d'une échéance
  if (vue === 'dossiers4' || vue === 'dossier') { const D = await import('./dossiersCoeur.js'); return vue === 'dossier' ? D.vueDossier(c, String(params.id || ''), auj) : D.vueDossiers(c, auj); } // lot 5 : fiches du cœur, jamais Notion
  if (vue === 'fiche8') { const p = (await (await import('./rdvPreparation.js')).preparationsGardees(c.base).catch(() => ({})))[String(params.id || '')]; if (p) return { id: params.id, titre: `Préparé par Claude · ${p.sujet || 'Rendez-vous'}`, prep: true, rubriques: p.rubriques || [], aujourdhui: auj }; } // AGE14 : la préparation gardée d'une réunion
  if (vue === 'fiche8') return (await import('./ficheClaude.js')).ficheClaude(c, String(params.id || ''), auj, { chercher: lecteurs.documents, etatDocs: async () => (await import('./inventaireDocs.js')).etatEnCache() }); // DC09 : fiche remplie par Claude (ECR27)
  if (vue === 'fiche') return (await import('./ficheVue.js')).vueFiche(c, d, String(params.id || ''), auj, { projets: lecteurs.projets, nOubliePas: (await import('../_reglages_ecran.js')).nOubliePas() });
  // lot 6 : Réponses prêtes (reponsesVue.js) et Fait tout seul (faitSeulVue.js), sans la file des questions
  if (vue === 'reponses') return (await import('./reponsesVue.js')).vueReponses(c, d, auj, { outlook: lecteurs.outlook });
  if (vue === 'faitseul') return (await import('./faitSeulVue.js')).vueFaitSeul(c, auj);
  const sansQuestions = ['notes', 'mois', 'metriques', 'programme', 'projets', 'dossiers', 'idees'].includes(vue);
  const q = sansQuestions ? null : await questionsDe(c, d, { lecture });
  if (vue === 'questions') return { aujourdhui: auj, ...q };
  if (vue === 'notes') return { aujourdhui: auj, notes: params.id ? await c.commentaires(params.id) : [] };
  if (vue === 'mois') {
    const mois = /^\d{4}-\d{2}$/.test(params.mois || '') ? params.mois : auj.slice(0, 7);
    const [a, m] = mois.split('-').map(Number);
    const dernier = new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
    const rv = await rendezVous(`${mois}-01`, dernier);
    return { aujourdhui: auj, mois, jours: moisDetail({ ...d, evenements: rv.evenements }, mois, auj), agenda: rv.agenda };
  }
  if (vue === 'metriques') {
    const [taches, relances, historique, questions] = await Promise.all([c.base.lire('qg_taches'), c.base.lire('qg_relances').then(attentesVisibles), c.base.lire('qg_historique'), c.base.lire('qg_questions')]);
    return { aujourdhui: auj, ...metriques({ taches, relances, historique, questions }, auj) };
  }
  if (vue === 'programme') {
    const p = programme(d, auj, params.periode || 'semaine');
    await (await import('./noublie.js')).avecNoublie(c.base, (p.groupes || []).flatMap((g) => g.cartes || [])); // ECR7
    return { aujourdhui: auj, ...p, n_oublie_pas: (await import('../_reglages_ecran.js')).nOubliePas() };
  }
  if (vue === 'projets' || vue === 'dossiers') {
    let erreur = null;
    const [projets, objectifs, taches, relances] = await Promise.all([(lecteurs.projets)().catch((e) => { erreur = `${source()} : ${e.message}`; return null; }), c.base.etats('objectif:').catch(() => ({})), c.base.lire('qg_taches').then(cartesVisibles), c.base.lire('qg_relances')]);
    // DOS2, DOS3 (spec É5, § 4.6) : 3 groupes, une barre par dossier ; « projets » (liste simple) gardé pour les anciens appels
    const { grouperDossiers } = await import('./dossiersVue.js');
    if (projets) await (await import('./ligneInfos.js')).retenirNoms(c.base, projets); // noms des dossiers sur les lignes de l'accueil
    return { aujourdhui: auj, groupes: projets && grouperDossiers(projets, taches, relances, auj, objectifs), projets: projets && projets.map((p) => ({ ...p, objectif: (objectifs[p.id] && objectifs[p.id].texte) || null })), erreur };
  }
  if (vue === 'idees') {
    let erreur = null;
    const idees = await (lecteurs.idees)().catch((e) => { erreur = `${source()} : ${e.message}`; return null; });
    return { aujourdhui: auj, idees, erreur };
  }
  return accueil(); // vue « jour » (accueil) et toute vue inconnue : api/_coeur/vueJour.js
}

// DON1 (D1, D6) et MES4 : lus dans qg_etat (tri:dernier, robots:etat), écrits à chaque passage du tri (api/_orga_robots.js)
async function etatSources(c, maintenant = Date.now()) {
  const R = await import('../_orga_robots.js');
  const [tri, rob] = await Promise.all([c.base.etats('tri:').catch(() => null), c.base.etats('robots:').catch(() => null)]);
  // C90 (F-b) : chaque partie a son filet : un état des robots abîmé ne fait jamais dire que les mails ne sont pas lus, et l'inverse
  const r = await (async () => (rob ? R.lectureRobots(rob.etat || null, maintenant) : { alertes: [], manque: D6_INCONNU }))().catch(() => ({ alertes: [], manque: D6_INCONNU }));
  const m = await (async () => (tri ? R.manqueMails(tri.dernier || null, maintenant) : D1_ILLISIBLE))().catch(() => D1_ILLISIBLE);
  const retard = tri ? await import('../_tri_secours.js').then((T) => T.alerteRetard(tri.retard || null, maintenant)).catch(() => null) : null; // MAI4 : mails pas lus par l'IA depuis plus d'1 h
  // D398 : pannes des robots (journal technique) pour le bandeau rouge ; illisible = null et dit en clair (jamais « aucune panne »)
  const pannes = await import('./technique.js').then((J) => J.pannesEcran(c.base)).catch(() => null);
  // pannes null = illisible : l'écran le dit une fois, en rouge (bandeauPannes) ; pas une 2e fois dans « manque »
  return { alertes: r.alertes, pannes, manque: [m, retard, r.manque].filter(Boolean) };
}
const D6_INCONNU = { source: 'D6', texte: 'État des robots inconnu : à faire vérifier par Claude.' };
const D1_ILLISIBLE = { source: 'D1', texte: 'Mails non lus : état du tri illisible. Rien n’est fermé ni créé depuis les mails.' };
// C90 (F3) : un état abîmé (lecture qui plante) n'empêche jamais la vue de s'afficher ; les deux sources sont alors dites inconnues
const SOURCES_INCONNUES = () => ({ alertes: [], pannes: null, manque: [D1_ILLISIBLE, D6_INCONNU] });
export const sourcesSures = (c) => etatSources(c).catch((e) => { console.warn('état des sources', e && e.message); return SOURCES_INCONNUES(); });
// C90 (M1) : J'attends dépend du tri des mails (D1) et du robot Mémoire (memoire.yml → op=attentes → _fermeture) ; leur alerte et
// leur état inconnu y sont dits, pas ceux des autres robots (copie de la sauvegarde, rangement de nuit)
const LIES_ATTENTES = ['tri', 'memoire'];
async function pourAttentes(s) {
  const D = await import('../_departs_robots.js'); // 22/12 : « Tri des mails : ne part plus » compte aussi
  const noms = [...(await import('../_orga_robots.js')).ROBOTS.filter((r) => LIES_ATTENTES.includes(r.id)).map((r) => r.nom), ...['tri-mails.yml'].filter((f) => D.DEPARTS[f]).map((f) => D.nomDepart(D.DEPARTS[f].nom))];
  const lie = (m) => m && (m.source !== 'D6' || !/\(([^)]*)\)/.test(m.texte) || noms.some((n) => m.texte.includes(n)));
  return { manque: s.manque.filter(lie), alertes: s.alertes.filter((a) => noms.includes(a.robot)) };
}
/**
 * C90 (M2, F-a) : avertissement pour Claude (ma_journee, mes_relances) quand une source dont la liste dépend est en panne : D1 (tri
 * des mails) et les robots qui la remplissent (tri, Mémoire) ; jamais pour les autres (copie de la sauvegarde, rangement de nuit),
 * qui ne rendent pas la liste fausse. D3 illisible fait déjà échouer l'outil ; D4 (agenda) est dit par la note de ma_journee. null si tout va bien.
 * @param {'jour' | 'attente'} pour @param {any} [c]
 */
export async function avertissementSources(pour = 'jour', c = coeur({ qui: 'claude' })) {
  const s = await pourAttentes(await sourcesSures(c)); // même filtre pour « jour » et « attente » (F-a)
  const textes = [...s.manque.filter(Boolean).map((m) => m.texte), ...s.alertes.map((a) => a.texte)].filter(Boolean);
  return textes.length ? `Attention, cette liste n’est peut-être pas à jour : ${textes.join(' ')} Dis-le en clair avant la liste.` : null;
}

// Une action venue de l'écran. Renvoie toujours { ok, message } en mots simples.
export async function agir(corps, c = coeur({ qui: 'ecran' })) {
  const a = corps || {};
  const auj = jourParis();
  const { copierTache, copierRelance } = await import('./miroir.js');
  // audit 03/12 : une tâche ou attente créée ici garde l'id de sa copie Notion (sinon la fiche Notion ne se fermait jamais)
  const lier = (table, el) => async (x) => { if (x && x.id && el && el.id && !el.notion_id) { await c.base.modifier(table, el.id, { notion_id: x.id }).catch(() => {}); el.notion_id = x.id; } };
  const tache = async (fn, quoi) => { const r = await fn(); await copierTache(r && r.tache, quoi).then(quoi === 'creee' ? lier('qg_taches', r && r.tache) : null); return r; };
  const rel = async (fn, quoi) => { const r = await fn(); await copierRelance(r && r.relance, quoi).then(quoi === 'creee' ? lier('qg_relances', r && r.relance) : null); return r; };
  // MES1 : après Effacer, Abandonner, Reçu ou Fait (élément créé par Mon QG) : « non classé » écrit, raisons proposées 10 s
  const raisons = async (table, id, geste, element) => (await import('./raisons.js')).apresGeste(c.base, { table, id, geste, element }).then((l) => (l ? { raisons: l } : {})).catch(() => ({}));
  // ECR4 : la tâche finie était la dernière étape ouverte de son dossier (barre pleine) → l'écran dit « Dossier fini »
  const finDossier = async (t) => { if (!t || !t.dossier_id) return {}; const { dossierFini, formesId } = await import('./dossiersVue.js'); const lireTout = async (table) => (await Promise.all(formesId(t.dossier_id).map((d) => c.base.lire(table, { dossier_id: d })))).flat(); const f = dossierFini(t.dossier_id, cartesVisibles(await lireTout('qg_taches')), await lireTout('qg_relances')); return f ? { dossier_fini: true } : {}; }; // id avec ou sans tirets
  switch (a.action) {
    // 03/12 (Franck) : « Préparer la relance (brouillon) » : l'IA l'écrit, elle est rangée en brouillon dans Outlook (jamais envoyée)
    case 'brouillon_relance': {
      const r = await c.base.un('qg_relances', 'id', a.id);
      if (!r) return { ok: false, message: 'Attente introuvable' };
      const { jetonServeur } = await import('../_tri.js');
      const at = await jetonServeur().catch(() => null);
      if (!at) return { ok: false, message: 'Outlook ne répond pas, réessaie dans un moment' };
      const { preparerRelance } = await import('./relanceBrouillon.js'); // relecture G1 : marque de l'échéance (pas de 2e brouillon seul)
      const b = await (await import('./relancesDues.js')).preparerAvecMention(c, r, { prep: preparerRelance, jeton: at, aujourdhui: auj, par: 'bouton' }); // DON2 : même mention
      if (!b.ok) return b;
      return { ok: true, message: 'Relance prête dans tes brouillons Outlook', lien: b.lien };
    }
    // 03/12 (Franck) : « Préparer la réponse (brouillon) » sur une tâche venue d'un mail ; le brouillon est lié à la tâche
    case 'brouillon_reponse': {
      const t = await c.base.un('qg_taches', 'id', a.id);
      if (!t) return { ok: false, message: 'Tâche introuvable' };
      const { jetonServeur } = await import('../_tri.js');
      const at = await jetonServeur().catch(() => null);
      if (!at) return { ok: false, message: 'Outlook ne répond pas, réessaie dans un moment' };
      const { preparerReponse } = await import('./relanceBrouillon.js');
      const b = await preparerReponse(at, t, a.texte);
      if (!b.ok) return b;
      const { lierBrouillon } = await import('./brouillons.js');
      await lierBrouillon(c, at, { brouillonId: b.id, tache: t.id, repondreA: b.repondreA }).catch((e) => console.warn('lien brouillon', e.message));
      return { ok: true, message: 'Réponse prête dans tes brouillons Outlook (la tâche se cochera quand tu l’enverras)', lien: b.lien };
    }
    case 'faite': { const t = (await tache(() => c.terminerTache(a.id), 'faite') || {}).tache; return { ok: true, message: 'Fait', ...(await raisons('qg_taches', a.id, 'faite', t)), ...(await finDossier(t)) }; }
    // « Fait, j'attends une réponse » : la tâche est faite et une relance prend le relais (5 jours ouvrés)
    case 'faite_attente': {
      const t = (await tache(() => c.terminerTache(a.id), 'faite')).tache;
      const qui = contactDe(t.detail);
      const r = await c.creerRelance({ objet: t.titre, contact: qui.contact, destinataires: qui.adresses, envoye_le: auj, mail_lien: t.mail_lien, source: 'ecran' });
      if (r.action === 'cree') await copierRelance(r.relance, 'creee').then(async (n) => { if (n && n.id) await c.base.modifier('qg_relances', r.relance.id, { notion_id: n.id }); });
      return r.action === 'question' ? { ok: true, message: 'Fait. Une question t’attend en haut', question: true } : { ok: true, message: `Fait. Relance le ${fmt(r.relance.prochaine)}` };
    }
    case 'annuler': await tache(() => c.rouvrirTache(a.id), 'rouverte'); return { ok: true, message: 'Remis' };
    // REL2 : « Annuler » d'une attente fermée seule (ligne « Fait seul » de qg_historique) : rouverte comme avant, preuve retirée
    case 'annuler_fait_seul': return (await import('./faitSeul.js')).annulerFaitSeul(c.base, a.id);
    case 'effacer': await tache(() => c.supprimerTache(a.id), 'supprimee'); return { ok: true, message: 'Effacée', ...(await raisons('qg_taches', a.id, 'effacer')) };
    // MES1 : l'appui facultatif sur une raison (une seule par élément)
    case 'raison': return (await import('./raisons.js')).noterRaison(c.base, { table: a.genre === 'tache' ? 'qg_taches' : 'qg_relances', id: a.id, raison: String(a.raison || '') });
    case 'deplacer': {
      const date = a.date === 'demain' ? ajouterJours(auj, 1) : a.date || null;
      await tache(() => c.deplacerTache(a.id, date), 'deplacee');
      return { ok: true, message: date ? `Déplacé au ${date.slice(8, 10)}/${date.slice(5, 7)}` : 'Rangé dans « Un jour »' };
    }
    case 'ordonner': await c.ordonnerTache(a.id, a.ordre); return { ok: true, message: '' };
    case 'glisser': case 'archiver': case 'desarchiver': return (await import('./huitJours.js')).agirHuit(c, a, auj); // DC09 : 8 jours (TAC11, TAC12, ECR25)
    case 'mot': return (await import('./ficheClaude.js')).noterMot(c.base, String(a.id || ''), a.texte); // ECR40
    case 'titre': case 'description': return (await import('./ficheClaude.js')).agirFiche(c, a); // ECR43 : écrire sur place dans la fiche (cœur, puis _cascade)
    // la liste des tâches dans l'ordre choisi à la main (T11) : 1, 2, 3…
    // TAC8 : seule la tâche déplacée reçoit une place (son rang dans la liste après le glissement), valable aujourd'hui seulement
    case 'ordonner_liste': {
      const place = (a.ids || []).slice(0, 200).indexOf(a.id);
      if (!a.id || place < 0) return { ok: true, message: '' };
      const t = await c.base.un('qg_taches', 'id', a.id).catch(() => null);
      if (!t) return { ok: true, message: 'Seules les tâches se rangent à la main' };
      await c.ordonnerTache(a.id, codeOrdre(auj, place));
      return { ok: true, message: '' };
    }
    case 'repondre': {
      // QUE4 (08/12) : « pas claire » retire la question sans rien exécuter (guichet.pasClaire)
      if (a.choix === PAS_CLAIRE) { const r = await c.guichet().pasClaire(a.id); return { ok: true, message: r.deja ? 'Déjà répondu' : r.message || 'Merci, je te la reposerai plus tard' }; }
      // A4 : un rendez-vous trouvé dans un mail n'est posé dans l'agenda qu'après le Oui de Franck.
      // La question est prise d'abord (deux appuis rapides n'agissent qu'une fois), puis le rendez-vous est posé.
      const poser = async (q, choix) => {
        // 28/11 : rendez-vous ajouté seul depuis un mail : « Annuler » le retire de l'agenda
        if (q.action && q.action.type === 'rdv_ajoute' && choix === 'Annuler') {
          if (!q.action.evenement) return 'rien';
          const { jetonServeur } = await import('../_tri.js');
          const { retirerRdv } = await import('../_rdvmail.js');
          const at = await jetonServeur('Calendars.ReadWrite offline_access').catch(() => null);
          if (!at) throw new Error('Agenda Outlook injoignable, réessaie plus tard');
          const p = await retirerRdv(at, q.action.evenement);
          if (p.erreur) throw new Error(`Outlook a refusé (${p.erreur})`);
          return p.fait === 'rien' ? 'garde' : 'retire';
        }
        // 28/11 : créneau poussé ailleurs pour éviter un chevauchement : « Annuler » le remet à sa place
        if (q.action && q.action.type === 'creneau_deplace' && choix === 'Annuler') {
          const { jetonServeur } = await import('../_tri.js');
          const { remettreCreneau } = await import('../_rdvmail.js');
          const at = await jetonServeur('Calendars.ReadWrite offline_access').catch(() => null);
          if (!at) throw new Error('Agenda Outlook injoignable, réessaie plus tard');
          const p = await remettreCreneau(at, q.action.evenement, q.action.avant);
          if (p.erreur) throw new Error(`Outlook a refusé (${p.erreur})`);
          return p.fait === 'remis' ? 'remis' : 'rien';
        }
        if (!(q.action && q.action.type === 'creer_rdv' && choix === 'Oui')) return null;
        const { jetonServeur } = await import('../_tri.js');
        const { poserRdv } = await import('../_rdvmail.js');
        const at = await jetonServeur('Calendars.ReadWrite offline_access').catch(() => null);
        if (!at) throw new Error('Agenda Outlook injoignable, réessaie plus tard');
        const p = await poserRdv(at, q.action.rdv, q.action.mail);
        if (p.erreur) throw new Error(`Outlook a refusé (${p.erreur})`);
        if (p.chevauchement) await (await import('./robots.js')).signalerChevauchement(p.chevauchement, q.action.rdv.titre, c).catch((e) => console.warn('chevauchement', e.message));
        return p.fait;
      };
      const r = await c.repondre(a.id, a.choix, { avant: poser });
      if (r.deja) return { ok: true, message: 'Déjà répondu' };
      const fait = r.avant;
      const message = !fait ? 'Noté' : fait === 'retire' ? 'Retiré de l’agenda' : fait === 'remis' ? 'Remis à sa place' : fait === 'garde' ? 'Modifié dans Outlook : laissé tel quel' : fait === 'deja' ? 'Déjà dans l’agenda' : fait === 'rien' ? 'Rien à annuler dans l’agenda' : fait === 'annule' ? 'Marqué annulé dans l’agenda' : fait === 'deplace' ? 'Déplacé dans l’agenda' : 'Ajouté à l’agenda';
      // une relance née de la réponse est recopiée dans Notion (l'ancienne appli la voit aussi)
      const res = r.resultat;
      // 28/11 : tâche cochée par une réponse (ex. mail envoyé qui la règle) → recopiée dans Notion
      if (res && res.tache && res.action === 'faite') await copierTache(res.tache, 'faite').catch(() => {});
      if (res && res.relance && res.relance_action === 'cree') await copierRelance(res.relance, 'creee').then(async (n) => { if (n && n.id) await c.base.modifier('qg_relances', res.relance.id, { notion_id: n.id }); }).catch(() => {});
      if (res && res.relance && res.action === 'cree') await copierRelance(res.relance, 'creee').then(async (n) => { if (n && n.id) await c.base.modifier('qg_relances', res.relance.id, { notion_id: n.id }); });
      // REL9 : Oui à un doute = le même « reçu » (copie Notion) ; REL6 : Non à un doute sur une relance due = son brouillon, et lui seul
      if (res && res.relance && res.action === 'fermee') await (res.relance.ferme_raison === 'reponse' ? (await import('./recu.js')).recu(c, { id: res.relance.id, par: 'question' }) : copierRelance(res.relance, ['abandon', 'tache'].includes(res.relance.ferme_raison) ? 'abandon' : 'reponse', res.relance.ferme_raison === 'tache' ? SANS_DOMINOS : {})); // C119 (F4) : devenue tâche = « clos » ; C121 : sans domino (la tâche neuve reste)
      if (res && res.brouillon_relance) return { ok: true, message: (await (await import('./relancesDues.js')).brouillonApresNon(c, res.brouillon_relance, { aujourdhui: auj }).catch((e) => ({ message: `Noté. Relance pas préparée (${e.message})` }))).message || message };
      return { ok: true, message };
    }
    // lignes « relance » de la journée
    case 'relance_reponse': {
      const r0 = await c.base.un('qg_relances', 'id', a.id); // REL9 : le même « reçu » que la réponse trouvée et l'outil Claude
      const x = await (await import('./recu.js')).recu(c, { id: a.id, par: 'bouton' });
      if (!x.ok) return x;
      if (r0 && r0.genre === 'echeance') return { ok: true, message: 'Échéance réglée' };
      return { ok: true, message: 'Réponse reçue : attente fermée', ...(await raisons('qg_relances', a.id, 'recu')) };
    }
    case 'relance_faite': await rel(() => c.relanceEnvoyee(a.id, auj), 'relancee'); return { ok: true, message: `Prochaine relance le ${fmt(prochaineRelanceParDefaut(auj))}` };
    case 'relance_reporter': {
      const date = a.date === 'demain' ? ajouterJours(auj, 1) : a.date;
      if (!date) return { ok: false, message: 'Date manquante' };
      await rel(() => c.reporterRelance(a.id, date), 'reportee');
      return { ok: true, message: `Reportée au ${fmt(date)}` };
    }
    // 03/12 (Franck) : à une échéance, « Continuer » = choisir comment on avance ; l'échéance revient dans 7 jours si rien ne bouge
    case 'continuer': {
      const r = await c.base.un('qg_relances', 'id', a.id);
      if (!r) return { ok: false, message: 'Introuvable' };
      const objet = String(r.objet || '').trim();
      if (a.comment === 'attendre') {
        const n = await c.creerRelance({ objet, contact: r.contact, destinataires: r.destinataires || [], envoye_le: auj, mail_lien: r.mail_lien, dossier_id: r.dossier_id, source: 'ecran', forcer: true });
        if (n.relance) await copierRelance(n.relance, 'creee').then(async (x) => { if (x && x.id) await c.base.modifier('qg_relances', n.relance.id, { notion_id: x.id }); }).catch(() => {});
        // audit 03/12 : l'échéance n'est fermée que si l'attente existe vraiment (sinon question en haut, échéance gardée)
        if (!n.relance) return { ok: true, message: 'Une question t’attend en haut' };
        await rel(() => c.fermerRelance(r.id, 'suite'), 'reponse');
        return { ok: true, message: `J’attends la réponse. Relance le ${fmt(n.relance.prochaine)}` };
      }
      const verbe = { mail: 'Écrire un mail', appel: 'Appeler', deplacer: 'Me déplacer', action: String(a.texte || '').trim() }[a.comment];
      if (!verbe) return { ok: false, message: 'Dis ce que tu vas faire' };
      const date = a.date || ajouterJours(auj, 1);
      const titre = a.comment === 'action' ? `${verbe} (${objet})` : `${verbe}${r.contact ? ' à ' + String(r.contact).replace(/<[^>]*>/g, '').trim() : ''} : ${objet}`;
      await tache(() => c.creerTache({ titre: titre.slice(0, 160), date, dossier_id: r.dossier_id || null, mail_lien: r.mail_lien || null, source: 'ecran', forcer: true }), 'creee');
      await rel(() => c.reporterRelance(r.id, ajouterJours(auj, 7)), 'reportee');
      return { ok: true, message: `Tâche pour le ${fmt(date)} : ${titre.slice(0, 60)}` };
    }
    case 'relance_abandon': await rel(() => c.fermerRelance(a.id, 'abandon'), 'abandon'); return { ok: true, message: 'Relance abandonnée', ...(await raisons('qg_relances', a.id, 'abandon')) };
    // Commentaire écrit ou dicté (suivi, compréhension du dossier), recopié dans Notion (fiche de la tâche ou notes de la relance)
    case 'commentaire': {
      const table = a.genre === 'tache' ? 'qg_taches' : 'qg_relances';
      const { element } = await c.commenter(table, a.id, a.texte);
      const { copierCommentaire } = await import('./miroir.js');
      const { fiche } = await copierCommentaire(table, element, String(a.texte).trim(), fmt(auj));
      return { ok: true, message: fiche ? `Noté sur la fiche « ${fiche} »` : 'Noté sur la tâche (aucun dossier relié)' };
    }
    case 'reunir': {
      const { garde, retiree } = await c.reunirTaches(a.avec, a.id);
      await copierTache(retiree, 'supprimee', SANS_DOMINOS); // C121 : une fusion ne fait aucun domino, ni dans le cœur ni dans Notion
      if (garde.notion_id && garde.date) await copierTache(garde, 'deplacee', SANS_DOMINOS);
      return { ok: true, message: `Réunies en une seule : ${garde.titre}` };
    }
    case 'objectif': {
      const r = await c.objectifDossier(a.id, a.texte);
      return r.action === 'refus' ? { ok: false, message: 'Objectif vide' } : { ok: true, message: 'Objectif noté' };
    }
    case 'ajouter': return ajouter(c, String(a.texte || ''), auj, { comprendreAvec: lecteurs.ia, fuseau: fuseauDe(a.fuseau), jour: /^\d{4}-\d{2}-\d{2}$/.test(String(a.jour || '')) && a.jour >= auj ? a.jour : null }); // ECR26 : ajout dans la colonne d'un jour
    // lot 2 (feuille Ajouter) : les puces « Je le range ainsi », sans rien écrire ; changer de dossier (Q6, par _cascade, carte et fiche)
    case 'comprendre': return (await import('./comprendreVue.js')).comprendrePhrase(String(a.texte || ''), auj, { ia: lecteurs.ia, fuseau: fuseauDe(a.fuseau), projets: lecteurs.projets });
    case 'dossier_tache': return (await import('./ligneInfos.js')).changerDossier(c, a.id, a.dossier_id || null, { modifier: lecteurs.cascade, nom: a.nom ? String(a.nom).slice(0, 120) : null });
    case 'dossier_fini': return (await import('./dossiersCoeur.js')).finir(c, String(a.id || '')); // lot 5 : M3, Annuler 4 s côté écran
    // lot 6 : Réponses prêtes. « Modifier » réécrit le texte dans le brouillon Outlook (jamais d'envoi) ; « Pas de réponse » la retire de la liste
    case 'reponse_modifier': return (await import('./reponsesVue.js')).modifierReponse(c, String(a.id || ''), String(a.texte || ''), { outlook: lecteurs.outlook, avant: typeof a.texte_avant === 'string' ? a.texte_avant : undefined });
    case 'reponse_pas': return (await import('./reponsesVue.js')).pasDeReponse(c, String(a.id || ''), { annuler: !!a.annuler });
    // lot 7 (IDE1, C76) : revue des idées ; écritures Notion par _cascade.modifierItem seulement (api/_coeur/ideesRevue.js)
    case 'idee_decider': return (await import('./ideesRevue.js')).deciderIdee(c, a, { modifier: lecteurs.cascade, lire: lecteurs.fiche });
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

// « Ajouter » ou « Parler » : la phrase est comprise (règles fixes, sinon un seul appel à l'IA qui propose des actions),
// puis chaque action passe par les règles du cœur. Réponse courte : « C'est fait : … », ou ce qui n'a pas été fait et pourquoi.
async function outlook() {
  const { jetonServeur } = await import('../_tri.js');
  return jetonServeur('Calendars.ReadWrite offline_access').catch(() => null);
}
async function evenementsDu(at, de, a) {
  const { getMsEvents } = await import('../_ms.js');
  const ex = await getMsEvents(at, `${de}T00:00:00${decalage(de)}`, `${a}T23:59:59${decalage(a)}`);
  if (!ex.events) return null;
  return ex.events.map((e) => ({ id: String(e.id).replace(/^ms_/, ''), titre: e.title, debut: e.date && e.date.start && e.date.start.length > 10 ? heureParis(e.date.start) : '', fin: e.date && e.date.end && e.date.end.length > 10 ? heureParis(e.date.end) : null }));
}
const hh = (x) => x.replace(':', ' h ').replace(' h 00', ' h');

// AGE1 (lot 2) : le fuseau de l'appareil (« Asia/Bangkok »…), sinon l'heure dite est celle de Paris
const fuseauDe = (f) => (typeof f === 'string' && /^[A-Za-z0-9_+/-]{1,64}$/.test(f) ? f : null);

async function deplacerRdv(a, auj) {
  const at = await outlook();
  if (!at) return 'Agenda Outlook injoignable : rien déplacé';
  const evs = await evenementsDu(at, auj, ajouterJours(auj, 120));
  if (!evs) return 'Outlook ne répond pas : rien déplacé';
  const { comparer } = await import('./texte.js');
  const futurs = evs.filter((e) => e.debut);
  const v = comparer(a.cible, futurs, (e) => e.titre);
  const candidats = futurs.filter((e) => e !== v.element && comparer(a.cible, [e], (x) => x.titre).score >= Math.max(0.5, v.score - 0.05));
  if (v.verdict === 'nouveau') return `Je ne trouve pas de rendez-vous « ${a.cible} » : rien déplacé`;
  if (candidats.length) return `Plusieurs rendez-vous possibles (${[v.element, ...candidats].slice(0, 3).map((e) => `${e.titre} le ${fmt(e.debut.slice(0, 10))}`).join(', ')}) : dis lequel`;
  const ev = v.element;
  const heure = a.heure || ev.debut.slice(11, 16);
  const duree = ev.fin ? Math.round((new Date(ev.fin).getTime() - new Date(ev.debut).getTime()) / 60000) : 60;
  const autres = (await evenementsDu(at, a.date, a.date) || []).filter((e) => e.id !== ev.id);
  const libre = verifierRendezVous(autres, { titre: ev.titre + ' déplacé', date: a.date, heure, duree_min: duree });
  if (libre.action === 'chevauchement') return `Pas déplacé : « ${libre.evenement.titre} » occupe déjà ce créneau.${libre.libre ? ` Libre à ${hh(libre.libre)}.` : ''}`;
  const [an, mo, j] = a.date.split('-').map(Number);
  const [h, m] = heure.split(':').map(Number);
  const fin = new Date(Date.UTC(an, mo - 1, j, h, m + duree)).toISOString().slice(0, 16);
  const r = await fetch(`https://graph.microsoft.com/v1.0/me/events/${encodeURIComponent(ev.id)}`, { method: 'PATCH', headers: { Authorization: `Bearer ${at}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ start: { dateTime: `${a.date}T${heure}:00`, timeZone: 'Europe/Paris' }, end: { dateTime: `${fin}:00`, timeZone: 'Europe/Paris' } }) });
  if (!r.ok) return `Outlook a refusé (${r.status}) : rien déplacé`;
  return `C'est fait : ${ev.titre} déplacé au ${fmt(a.date)} à ${hh(heure)}`;
}

/**
 * @param {any} c
 * @param {string} texte
 * @param {string} auj
 * @param {{ comprendreAvec?: any, fuseau?: string | null, jour?: string | null }} [opts]
 */
async function ajouter(c, texte, auj, { comprendreAvec, fuseau = null, jour = null } = {}) {
  texte = String(texte || '').trim();
  if (!texte) return { ok: false, message: 'Rien à ajouter' };
  const C = await import('./comprendreVue.js');
  const { copierTache, copierRelance } = await import('./miroir.js');
  const [{ actions }, projets] = await Promise.all([C.comprendreVite(texte, auj, { ia: comprendreAvec }), lecteurs.projets().catch(() => null)]); // rien compris : une tâche
  const dossier = C.dossierDe(texte, projets), range = [];
  const dits = [];
  let question = false;
  for (const a of actions) {
    if (a.genre === 'rdv') { const r = await C.rdvDicte(c, a, { fuseau, deps: lecteurs.rdv, copier: copierTache }); dits.push(r.message); if (r.range) range.push(r.range); if (r.question) question = true; }
    else if (a.genre === 'deplacer_rdv') dits.push(await deplacerRdv(a, auj));
    else if (a.genre === 'idee') { const r = await C.ideeDictee(c, a, { idees: lecteurs.idees, creer: lecteurs.nouvelleIdee, copier: copierTache }); dits.push(r.message); if (r.range) range.push(r.range); if (r.question) question = true; } // C78
    else if (a.genre === 'tache') {
      const r = await c.creerTache({ titre: a.titre.replace(/^./, (x) => x.toUpperCase()), date: a.date || jour || null, detail: a.detail, source: 'oral', ...(dossier ? { dossier_id: dossier.id } : {}), ...(a.priorite ? { estimation: { priorite: a.priorite, duree_min: a.duree_min, par: 'ia' } } : {}) }); // ECR26 : sans date dite, le jour de la colonne ; TAC13
      if (r.action === 'cree') range.push({ genre: 'tache', titre: r.tache.titre, date: r.tache.date || null, id: r.tache.id, dossier: dossier && dossier.nom });
      if (r.action === 'question') { question = true; dits.push(`Question en haut : « ${a.titre} » existe peut-être déjà`); }
      else if (r.action === 'cree') { await copierTache(r.tache, 'creee').then(async (n) => { if (n && n.id) await c.base.modifier('qg_taches', r.tache.id, { notion_id: n.id }); }); dits.push(`C'est fait : ${a.titre}${a.date && a.date !== auj ? `, le ${fmt(a.date)}` : a.date ? '' : ', un jour'}`); }
      else dits.push(`Déjà dans ta liste : ${r.tache.titre}`);
    } else if (a.genre === 'relance') {
      const r = await c.creerRelance({ objet: a.objet, contact: a.contact, prochaine: a.date || jour || undefined, source: 'oral' });
      if (r.action === 'question') { question = true; dits.push('Question en haut : cette attente existe peut-être déjà'); }
      else if (r.action === 'cree') { await copierRelance(r.relance, 'creee').then(async (n) => { if (n && n.id) await c.base.modifier('qg_relances', r.relance.id, { notion_id: n.id }); }); dits.push(`C'est fait : relance ${a.contact ? a.contact + ' ' : ''}le ${fmt(r.relance.prochaine)}`); }
      else dits.push('Déjà suivi');
    } else if (a.genre === 'faite') {
      const { comparer } = await import('./texte.js');
      const ouvertes = (await c.base.lire('qg_taches', { statut: 'ouverte' })).filter((t) => !horsListe(t)), v0 = comparer(a.cible, cartesVisibles(ouvertes)), v = v0.verdict === 'meme' ? v0 : comparer(a.cible, ouvertes); // C153 : le titre vu à l'écran, sinon le titre gardé
      if (v.verdict === 'meme') { const r = await c.terminerTache(v.element.id); await copierTache(r.tache, 'faite'); dits.push(`C'est fait : « ${v.element.titre} » cochée`); }
      else dits.push(v.element ? `Pas sûr : c'est « ${v.element.titre} » ? Coche-la dans la liste` : `Je ne trouve pas « ${a.cible} »`);
    } else if (a.genre === 'pour_claude') {
      const r = await c.demanderAClaude(a.demande);
      dits.push(r.action === 'cree' ? 'C\'est noté pour Claude : il le fera à ta prochaine discussion avec lui' : 'Déjà demandé à Claude');
    } else dits.push(`Pas compris (${a.raison}) : rien n'a été fait`);
  }
  const ok = dits.some((d) => d.startsWith("C'est fait") || d.startsWith("C'est noté") || d.startsWith('Déjà') || d.startsWith('Gardé en tâche')) || !!question; // une question ouverte est une réussite : la feuille se ferme, pas de doublon
  return { ok, message: dits.join(' · ') || 'Rien compris', question, range };
}
