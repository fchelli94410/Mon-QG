// Cœur de Mon QG — LE point de passage unique de toute question posée à Franck (décision du 04/12/2026, règles A à G).
// Coach (sujets du matin), Mon QG (doublons, attentes, rendez-vous), revue du dimanche, liens mail → fiche, « même attente que »,
// échéances, relances, questions écrites par Claude : tout passe par poser(). Aucun autre module n'écrit une question
// (tests/guichet.test.js échoue si un module écrit dans qg_questions ou crée une question « Coach » dans Notion sans lui).
//
// Avant de créer une question, on cherche si la réponse existe déjà, dans cet ordre :
//   1. le journal (décisions, activités) ;  2. la fiche du sujet (close, ou point marqué « RÉGLÉ jj/mm ») ;
//   3. un mail envoyé ou une tâche cochée liée au même mail ou au même fil ;  4. la même question déjà répondue.
// Réponse trouvée → la question n'est pas créée ; une question déjà ouverte est passée « Traité » avec une ligne au journal.
// Deux questions pour le même mail, le même fil ou la même attente → une seule (les autres lui sont rattachées).
// Une seule question à l'écran, rangée par urgence ; chaque question dit qui a écrit, l'objet, la date et l'heure,
// et ce que « Oui » et « Non » déclenchent. Une réponse (écran, Claude, discussion) est notée au journal et sur la fiche.

import { classerDemande } from '../_bilan_nuit.js';
import { empreinte, sansAccents } from './texte.js';
import { MOTS_UTILISATEUR, MOTS_COURANTS, PRENOM, RE_MES_ADRESSES } from '../_config.js';
import { texteAppel, texteUnJour, texteEtape } from './questionsForme.js';
import { planDuJour, PAS_CLAIRE, sujetUnique } from './questionsFile.js';
import { lienAOuvrir } from './lienQuestion.js';

// ---------- Branchements (production par défaut ; remplacés dans les tests) ----------
const PROD = {
  // fiches des sujets : [{ id, titre, clos, texte }] (texte = où on en est + attend + étape + historique)
  fiches: async () => (await import('./guichetProd.js')).fiches(),
  // lignes du journal depuis une date : [{ id, titre, texte, quand, fiche_id, type }]
  journal: async (depuis) => (await import('./guichetProd.js')).journal(depuis),
  // le fil du mail a-t-il avancé (un autre mail, reçu ou envoyé, après « apres ») ? true / false / null (inconnu)
  filAvance: async (fil, apres, mail) => (await import('./guichetProd.js')).filAvance(fil, apres, mail),
  // mail retrouvé par son objet (questions anciennes) : { id, fil, envoye (par Franck), quand, de } | null
  mailParObjet: async (objet) => (await import('./guichetProd.js')).mailParObjet(objet),
  // question ancienne sans mail noté : le mail de cette personne le plus proche avant « autour » : { id, fil, quand } | null
  mailDeLaPersonne: async (personne, autour, plus) => (await import('./guichetProd.js')).mailDeLaPersonne(personne, autour, plus),
  // une ligne au journal (Type Activité ou Décision)
  noterJournal: async (ligne) => (await import('./guichetProd.js')).noterJournal(ligne),
  // fiche du sujet : « RÉGLÉ jj/mm : … », étape retirée, ligne d'historique
  noterFiche: async (ficheId, effet) => (await import('./guichetProd.js')).noterFiche(ficheId, effet),
  // anciennes questions du Coach (Journal Notion) encore « À valider », et celles déjà traitées
  coachNotion: async () => (await import('./guichetProd.js')).coachNotion(),
  coachNotionTraiter: async (id, raison) => (await import('./guichetProd.js')).coachNotionTraiter(id, raison),
  // réponse à une question du Coach sur un sujet (fiche Notion) : Oui = étape franchie, Non = reprogrammée
  repondreDossier: async (dossierId, choix) => (await import('../_dossiers.js')).repondreDossier(dossierId, choix),
  lierFiche: async (mailId, ficheId) => (await import('./guichetProd.js')).lierFiche(mailId, ficheId)
};
let B = { ...PROD };
export const brancheCoach = async () => B;
export function brancherGuichet(b = /** @type {any} */ (null)) { B = b ? { ...PROD, ...b } : { ...PROD }; CACHE.clear(); }

// petites mémoires de quelques minutes (fiches, journal) : l'accueil reste rapide
const CACHE = new Map();
async function enCache(cle, ms, fn) {
  const c = CACHE.get(cle);
  if (c && Date.now() - c.at < ms) return c.v;
  const v = await fn();
  CACHE.set(cle, { at: Date.now(), v });
  return v;
}
export const viderCache = () => CACHE.clear();

// ---------- Textes ----------
const court = (s, n = 48) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };
const nomSeul = (c) => String(c || '').replace(/<[^>]*>/g, '').replace(/\s*[(;–,].*$/, '').replace(/["«»]/g, '').trim();
const ADRESSE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
/**
 * Qui chercher dans les mails : nom entier (« Dupont, Jean » reste entier) et adresse si elle est sûre : celle du contact, sinon
 * l'unique destinataire qui n'est pas l'utilisateur. complet = le contact tel qu'écrit, accepté aussi. Nom noté différent du contact : le nom seul, sans adresse.
 * @param {any} note @param {any} don
 */
export function personneCherchee(note, don = {}) {
  const contact = String(don.contact || ''), seul = nomSeul(contact);
  if (note && nomSeul(note) !== seul) return { qui: nomSeul(note), adresse: null, complet: '' };
  const entier = contact.replace(/<[^>]*>/g, '').replace(/\s*[(;–].*$/, '').replace(/["«»]/g, '').trim();
  const autres = [...new Set((don.destinataires || []).map((/** @type {any} */ x) => String(x).trim().toLowerCase()))].filter((x) => ADRESSE.test(x) && !RE_MES_ADRESSES.test(x));
  const ecrite = (ADRESSE.exec(contact) || [''])[0].toLowerCase();
  // « Paul Alpha, Agence Bravo » : ce qui suit la virgule n'est pas le nom si l'on a déjà deux mots avant
  return { qui: seul.split(/\s+/).length > 1 ? seul : entier || ecrite, adresse: (ecrite && !RE_MES_ADRESSES.test(ecrite) ? ecrite : '') || (autres.length === 1 ? autres[0] : null), complet: contact.replace(/<[^>]*>/g, '').trim() };
}
const norm = (s) => sansAccents(String(s || '')).toLowerCase();
export const jjmm = (d) => `${String(d).slice(8, 10)}/${String(d).slice(5, 7)}`;
// date et heure de Paris lisibles : « 03/12 à 14 h 05 »
export function quandLisible(iso) {
  if (!iso) return '';
  const s = String(iso);
  if (s.length <= 10) return jjmm(s);
  const d = new Date(s);
  if (isNaN(d.getTime())) return jjmm(s);
  const f = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d);
  const p = Object.fromEntries(f.map((x) => [x.type, x.value]));
  return `${p.day}/${p.month} à ${p.hour} h ${p.minute}`;
}

// Mots qui portent le sens d'une question (sans les mots vides, les chiffres, les mots de question)
const NEUTRES = new Set(('avec sans pour dans chez vers depuis avant apres encore toujours deja fait faite faits faites est sont etait '
  + 'question questions reponse repondu repondre attente attend attends mail mails ton tes mon mes son ses leur leurs cette celui '
  + 'concerne concernent sujet regle reglee regler tu il elle vous nous ils rien nouveau meme chose quoi quand comment').split(' '));
export function motsSens(s, retirer = []) {
  const sans = new Set(retirer.flatMap((x) => [...motsSens(x)]));
  return new Set(norm(s).replace(/[^a-z0-9]+/g, ' ').split(' ')
    .filter((w) => w.length >= 4 && !/^\d+$/.test(w) && !NEUTRES.has(w) && !sans.has(w)));
}
// aucun mot de sens commun (racines de 5 lettres) entre deux textes
// mots trop généraux pour relier deux choses (le nom d'un outil ou un verbe d'action)
const GENERAUX = new Set([...MOTS_UTILISATEUR, ...'lmnp perso outil outils mettre faire decider envoyer envoie valider verifier demander reponse objet message'.split(' '), ...MOTS_COURANTS]); // 07/12 (T13) : noms des sociétés et de l'utilisateur lus dans les réglages
export function sansRapport(a, b) {
  const r = (x) => new Set([...motsSens(String(x || '').replace(/^\s*((re|tr|fwd?)\s*:\s*)+/i, ''))].filter((w) => !GENERAUX.has(w)).map((w) => w.slice(0, 5)));
  const ra = r(a), rb = r(b);
  return ra.size > 0 && rb.size > 0 && ![...ra].some((w) => rb.has(w));
}
const CONCLU = /(?<![A-Za-zÀ-ÿ])(r[ée]gl[ée]e?s?|fait|faite|re[çc]ue?|confirm[ée]e?|r[ée]pondu|termin[ée]e?|vid[ée]|pay[ée]e?|envoy[ée]e?|clos|close|abandonn[ée]e?|annul[ée]e?|oui|non)(?![A-Za-zÀ-ÿ])/i;

// Un texte (fiche, journal, phrase de Claude) règle-t-il ce thème ? ≥ 2 mots du thème et au moins la moitié d'entre eux.
// strict (aucun sujet connu) : ≥ 3 mots et 60 % du thème.
export function couvre(texte, theme, { strict = false } = {}) {
  const t = [...theme];
  if (!t.length) return false;
  const m = motsSens(texte);
  const n = t.filter((w) => m.has(w)).length;
  if (strict) return t.length >= 3 && n >= 3 && n >= Math.ceil(t.length * 0.6);
  return n >= Math.min(2, t.length) && n >= Math.ceil(t.length / 2);
}
// Les morceaux « RÉGLÉ … » d'une fiche (jusqu'au prochain « OUVERT », « EN COURS » ou fin de ligne) et les morceaux ouverts.
export function morceauxFiche(texte) {
  const regles = [], ouverts = [];
  for (const ligne of String(texte || '').split('\n')) {
    const parts = ligne.split(/(?=(?:R[ÉE]GL[ÉE]|OUVERTS?|EN COURS|RESTE)(?![A-Za-zÀ-ÿ]))/);
    for (const p of parts) {
      if (/^R[ÉE]GL[ÉE]/.test(p)) regles.push(p);
      else if (/^(OUVERTS?|EN COURS|RESTE)(?![A-Za-zÀ-ÿ])/.test(p)) ouverts.push(p);
    }
  }
  return { regles, ouverts };
}

// ---------- Ce que vise une question ----------
// Mail, fil, attente, tâche, dossier : lus dans l'action (chaque générateur garde ses champs) et le contexte.
export function liens(action = {}, contexte = {}) {
  const a = action || {}, d = a.donnees || {}, ctx = contexte || {};
  const rel = a.relance && typeof a.relance === 'object' ? a.relance : null;
  const l = { relances: [], taches: [], mails: [], fils: [], dossier: null };
  const ajouter = (k, v) => { if (v && !l[k].includes(String(v))) l[k].push(String(v)); };
  if (a.type === 'meme_relance') ajouter('relances', a.existant);
  if (typeof a.relance === 'string') ajouter('relances', a.relance);
  if (a.element) l.element = String(a.element); // REL3 : une question par élément d'une attente
  if (a.type === 'reunir_relances') { ajouter('relances', a.garder); ajouter('relances', a.retirer); }
  if (a.type === 'meme_tache') ajouter('taches', a.existant);
  if (a.type === 'reunir_taches') { ajouter('taches', a.garder); ajouter('taches', a.retirer); }
  if (a.tache) ajouter('taches', a.tache);
  if (a.type === 'rattacher') ajouter(a.table === 'qg_relances' ? 'relances' : 'taches', a.id);
  ajouter('mails', typeof a.mail === 'string' ? a.mail : null);
  ajouter('mails', d.mail_internet_id); ajouter('mails', rel && rel.mail_internet_id); ajouter('mails', ctx.mail_id);
  ajouter('fils', d.conversation_id); ajouter('fils', rel && rel.conversation_id); ajouter('fils', ctx.fil);
  l.dossier = ctx.dossier_id || a.dossier || d.dossier_id || null;
  return l;
}

// Types dont deux questions sur le même mail, le même fil ou la même attente sont la même question (C).
const FUSIONNABLES = new Set(['meme_relance', 'fermer_relance', 'creer_relance', 'envoi_regle_tache', 'decider_relance', 'coach_lien']);
export function clesFusion(type, l) {
  if (!FUSIONNABLES.has(type)) return [];
  return [...l.relances.map((x) => 'attente:' + x + (l.element ? ':' + l.element : '')), ...l.mails.map((x) => 'mail:' + norm(x)), ...l.fils.map((x) => 'fil:' + x)];
}
// Thème : la même question sur le même sujet et le même mail (règle B4 : déjà répondue = jamais reposée)
export function themeDe(q) {
  const ctx = q.contexte || {};
  if (ctx.theme) return ctx.theme;
  const l = ctx.lien || liens(q.action, ctx);
  const sujet = empreinte(String(q.texte || '')) || '';
  return `${(q.action && q.action.type) || 'q'}:${l.dossier || ''}:${l.mails[0] || l.fils[0] || ''}:${sujet}`.slice(0, 400);
}

const AGENDA = new Set(['creer_rdv', 'rdv_ajoute', 'creneau_deplace', 'conflit_agenda']);
// D166 (14/12, point 2) : « c'est quoi ? » d'un fichier de la boîte : seule la réponse de l'utilisateur (bouton, ou question nommée
// à Claude) la ferme ; jamais « déjà répondu » par ressemblance de texte (le 08/12, une note sans rapport avait fermé la
// question d'un fichier, resté à classer pour toujours). Close ainsi sans réponse : reposée au passage suivant.
export const SANS_RESSEMBLANCE = new Set(['boite_quoi']);
const GARDE_PAS_CLAIRE = new Set(['meme_tache', 'meme_relance', 'creer_rdv', 'adresse_relance']); // « pas claire » garde la chose (pasClaire) : jamais reposée
const PERIODIQUES = new Set(['adresse_relance', 'decider_relance', 'un_jour', 'etape_dossier', 'creer_rdv', 'rdv_ajoute', 'creneau_deplace', 'conflit_agenda']);

// Ce que déclenchent « Oui » et « Non » (E), en une phrase simple, par sorte de question.
export const EFFETS = {
  meme_tache: ['je n’ajoute rien', 'j’ajoute une nouvelle tâche'],
  meme_relance: ['je n’ajoute rien', 'je surveille aussi cette nouvelle réponse'],
  reunir_taches: ['je garde une seule tâche', 'je garde les deux tâches'],
  reunir_relances: ['je garde un seul suivi', 'je garde les deux suivis'],
  fermer_relance: ['c’est fait, je ne surveille plus ce dossier', 'je continue de surveiller sa réponse'],
  creer_relance: ['je te rappellerai de relancer s’il ne répond pas', 'je ne surveille rien'],
  creer_rdv: ['je mets le rendez-vous dans ton agenda', 'je ne mets rien dans l’agenda'],
  envoi_regle_tache: ['je coche la tâche', 'la tâche reste à faire'],
  coach_dossier: ['je note que c’est fait', 'je note que ce n’est pas encore fait'],
  coach_lien: ['je range le mail dans ce dossier', 'je ne le range pas'],
  coach_claude: ['Claude s’en occupe', 'je note, sans rien faire de plus'],
  regle_expediteur: ['ses prochains mails seront rangés tout seuls', 'ils resteront dans ta boîte'],
  objectif_projet: ['je garde ce but', 'tu l’écriras toi-même'],
  rdv_ajoute: ['il reste dans l’agenda', 'je l’enlève de l’agenda'],
  creneau_deplace: ['il reste à la nouvelle heure', 'il revient à l’heure d’avant'],
  conflit_agenda: ['tu déplaces toi-même l’un des deux', 'rien ne bouge'],
  rattacher: ['je la range dans ce dossier', 'elle reste sans dossier'],
  adresse_relance: ['elle devient une tâche du jour, l’attente est close', 'je te redemande dans 7 jours']
};
// Oui / Non seulement (Franck, 04/12) : chaque question à plusieurs boutons devient une question fermée, claire,
// dont Oui et Non mènent à l'un des choix d'origine (le plus prudent pour Non : rien n'est jeté ni supprimé).
// Renvoie { question, vrai: { Oui, Non }, oui, non } ou null (déjà Oui / Non).
export function ouiNon(q) {
  const a = q.action || {}, ctx = q.contexte || {}, ch = q.choix || ['Oui', 'Non'];
  if (ctx.vrai) return { question: ctx.question_oui_non || null, vrai: ctx.vrai, oui: ctx.oui || null, non: ctx.non || null };
  if (ch.length === 2 && ch[0] === 'Oui' && ch[1] === 'Non') return null;
  const titre = court(ctx.titre || String(q.texte || '').split(' : ')[0], 70);
  const sous = String(ctx.sous || '').replace(/\s*\(.*?\)\s*$/, '');
  switch (a.type) {
    case 'envoi_regle_tache':
      return { question: `Ton mail à ${nomSeul((a.relance || {}).contact) || 'ton contact'} (« ${court((a.relance || {}).objet, 50)} ») règle la tâche « ${titre} » ?`,
        vrai: { Oui: ch.find((c) => /attends/.test(c)) || 'Oui', Non: 'Non' }, oui: 'la tâche est cochée et j’attends sa réponse', non: 'la tâche reste à faire' };
    case 'rdv_ajoute':
      return { question: `« ${titre} » : ${sous || 'ajouté à ton agenda'}. Je le garde dans l’agenda ?`, vrai: { Oui: 'OK', Non: 'Annuler' }, oui: 'il reste dans l’agenda', non: 'il est retiré de l’agenda' };
    case 'creneau_deplace':
      return { question: `« ${titre} » : ${sous || 'déplacé'}. Je le laisse à sa nouvelle place ?`, vrai: { Oui: 'OK', Non: 'Annuler' }, oui: 'il reste à sa nouvelle place', non: 'il revient à sa place d’avant' };
    case 'conflit_agenda':
      return { question: `« ${titre} » : ${sous || 'deux rendez-vous en même temps'}. Tu as vu ?`, vrai: { Oui: 'Vu', Non: 'Vu' }, oui: 'je ne bouge rien, tu t’en occupes', non: 'je ne bouge rien' };
    // QUE2 (08/12) : textes des modèles de la spec § 4.10 (20 mots au plus) ; Non = le choix prudent, rien n'est jeté ni fermé
    case 'decider_relance':
      return { question: texteAppel(a.qui, a.objet),
        vrai: { Oui: 'Appeler', Non: 'Attendre 2 semaines' }, oui: 'je mets « Appeler » dans ta liste du jour', non: 'rien ne change, je te redemande dans 2 semaines' };
    case 'un_jour':
      return { question: texteUnJour(titre),
        vrai: { Oui: 'Dans une semaine', Non: 'Garder' }, oui: 'elle revient dans ta liste dans 7 jours', non: 'elle reste dans « Un jour »' };
    case 'etape_dossier':
      return { question: texteEtape(a.titre || titre),
        vrai: { Oui: 'Autre action', Non: 'Rien' }, oui: 'je mets « Choisir la prochaine action » dans ta liste de demain', non: 'rien ne change' };
    // C119 : attente sans adresse ; une adresse mail donnée à Claude (repondre_question) est notée comme contact
    case 'adresse_relance':
      return { question: `Pas d’adresse pour relancer « ${court(a.objet || titre, 40)} ». Tu t’en occupes toi-même ?`,
        vrai: { Oui: 'Je m’en occupe', Non: 'Plus tard' }, oui: 'elle devient une tâche du jour, l’attente est close', non: 'je te redemande dans 7 jours' };
    case 'rattacher': {
      const d = Object.keys(a.options || {})[0];
      if (!d) break;
      return { question: `« ${titre} » : je la range dans le dossier « ${d} » ?`, vrai: { Oui: d, Non: 'Aucun dossier' }, oui: `rangée dans « ${d} »`, non: 'elle reste sans dossier' };
    }
    default: break;
  }
  // autre question à deux boutons : le premier = Oui, le dernier = Non
  return { question: null, vrai: { Oui: ch[0], Non: ch[ch.length - 1] }, oui: null, non: null };
}
// La réponse Oui / Non de Franck → le choix d'origine que l'action comprend
export function choixReel(q, choix) {
  const on = ouiNon(q);
  return on && (choix === 'Oui' || choix === 'Non') ? on.vrai[choix] : choix;
}

export function effets(q) {
  const ctx = q.contexte || {};
  const choix = q.choix || ['Oui', 'Non'];
  const e = EFFETS[(q.action || {}).type] || [];
  const oui = ctx.oui || e[0] || 'c’est noté';
  const non = ctx.non || e[1] || 'c’est noté';
  return { oui, non, premier: choix[0], second: choix[1] || null };
}

// Plusieurs vérifications à la fois (chaque lecture de la mémoire prend ~1 s) ; aucune ne démarre après « fin »,
// et une vérification encore en cours à « fin » est laissée de côté (la question reste ouverte, revue au tri suivant).
async function enParallele(items, n, fin, fn) {
  const out = new Array(items.length).fill(undefined);
  let i = 0;
  const reste = () => Math.max(0, fin - Date.now());
  const borne = (p) => Promise.race([p, new Promise((r) => setTimeout(() => r(undefined), reste()))]);
  const ouvrier = async () => {
    while (i < items.length && Date.now() < fin) {
      const k = i++;
      out[k] = await borne(Promise.resolve().then(() => fn(items[k], k)).catch((e) => { console.warn('guichet', e.message); return undefined; }));
    }
  };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, ouvrier));
  return out;
}

// ---------- Le guichet ----------
// k = le cœur ({ base, trace, aujourdhui, inserer (écriture brute, réservée au guichet), executer })
export function guichet(k) {
  const { base, trace, aujourdhui } = k;

  // la fiche du sujet : dossier écrit sur la question, ou dossier de la tâche / de l'attente, ou titre de fiche en tête du texte
  async function ficheDe(q, l) {
    const fiches = await enCache('fiches', 5 * 60000, () => B.fiches()).catch(() => []);
    const par = (id) => fiches.find((f) => String(f.id).replace(/-/g, '') === String(id).replace(/-/g, ''));
    if (l.dossier && par(l.dossier)) return par(l.dossier);
    for (const t of l.taches) { const x = await base.un('qg_taches', 'id', t).catch(() => null); if (x && x.dossier_id && par(x.dossier_id)) return par(x.dossier_id); }
    for (const r of l.relances) { const x = await base.un('qg_relances', 'id', r).catch(() => null); if (x && x.dossier_id && par(x.dossier_id)) return par(x.dossier_id); }
    const t = norm(q.texte);
    const tete = fiches.filter((f) => f.titre && t.startsWith(norm(f.titre).trim()) && norm(f.titre).trim().length >= 6)
      .sort((a, b) => b.titre.length - a.titre.length)[0];
    return tete || null;
  }

  // Le thème de sens : les mots de la question, sans ceux du titre de la fiche ni le nom de la personne.
  const themeSens = (q, fiche) => motsSens(`${q.texte} ${(q.contexte || {}).sous || ''}`, [fiche ? fiche.titre : '', (q.contexte || {}).qui || '']);

  // B : la réponse existe-t-elle déjà ? → { raison, preuve } ou null
  async function reponseExistante(q, { questions = null } = {}) {
    const ctx = q.contexte || {};
    const l = ctx.lien || liens(q.action, ctx);
    const type = (q.action || {}).type;
    // l'agenda Outlook fait foi pour les rendez-vous : jamais « déjà répondu » par ressemblance de texte
    if (AGENDA.has(type)) return null;
    // D166 : fichier de la boîte : seule la même question déjà répondue par l'utilisateur (pas « Traité ») l'évite, jamais le journal
    if (SANS_RESSEMBLANCE.has(type)) {
      // même fichier(s), même société, même proposition : jamais le texte seul (deux noms coupés à 60 signes se ressemblent)
      const sig = (x) => { const a = x.action || {}; return JSON.stringify([a.type, a.societe || null, a.groupe || null, a.doc || null, [...(a.fichiers || [])].sort(), themeDe(x)]); };
      const t = sig(q), toutes = questions || await base.lire('qg_questions', { statut: 'repondue' });
      const deja = toutes.find((x) => x.id !== q.id && x.statut === 'repondue' && x.reponse !== PAS_CLAIRE && x.reponse !== 'Traité' && sig(x) === t);
      return deja ? { raison: 'même question déjà répondue', preuve: `${court(deja.texte, 60)} → ${deja.reponse}` } : null;
    }
    // « Ton mail à X règle-t-il cette tâche ? » sans aucun mot commun (objet, personne) : rapprochement absurde, jamais posé
    if (type === 'envoi_regle_tache') {
      const rel = (q.action || {}).relance || {};
      const t = await base.un('qg_taches', 'id', (q.action || {}).tache).catch(() => null);
      const titre = (t && t.titre) || String(q.texte || '').split(' : Ton mail')[0];
      if (!sansRapport(titre, `${rel.objet || ctx.objet || ''} ${nomSeul(rel.contact || '')} ${String(rel.contact || '').replace(/[<>@.]/g, ' ')}`)) {
        /* au moins un mot commun : la question a un sens */
      } else return { raison: 'rapprochement sans rapport (le mail ne parle pas de cette tâche)', preuve: `${court(titre, 50)} ≠ « ${court(rel.objet || ctx.objet, 50)} »` };
    }
    // « même chose que… ? », « réunir… ? », « est-ce la réponse pour… ? » entre deux éléments sans aucun mot commun :
    // rapprochement absurde, jamais posé (fermé = rien ne bouge : les deux restent séparés, l'attente reste suivie)
    {
      const a = q.action || {};
      const titre = async (table, id, champ) => { const x = id ? await base.un(table, 'id', id).catch(() => null) : null; return x ? x[champ] : null; };
      let x = null, y = null;
      if (type === 'meme_tache') { x = (a.donnees || {}).titre; y = await titre('qg_taches', a.existant, 'titre'); }
      else if (type === 'reunir_taches') { x = await titre('qg_taches', a.garder, 'titre'); y = await titre('qg_taches', a.retirer, 'titre'); }
      else if (type === 'reunir_relances') { x = await titre('qg_relances', a.garder, 'objet'); y = await titre('qg_relances', a.retirer, 'objet'); }
      // (« est-ce la réponse ? » et « même attente ? » viennent de la même personne : un objet différent peut être la vraie réponse)
      if (x && y && sansRapport(x, y)) return { raison: 'rapprochement sans rapport (aucun mot commun)', preuve: `« ${court(x, 45)} » ≠ « ${court(y, 45)} »` };
    }
    // 04/12 (fermeture automatique, api/_fermeture.js) : l'attente visée est déjà fermée → la question n'a plus lieu d'être
    if (['fermer_relance', 'decider_relance', 'reunir_relances', 'adresse_relance'].includes(type) || (type === 'rattacher' && (q.action || {}).table === 'qg_relances')) {
      for (const id of l.relances) {
        const x = await base.un('qg_relances', 'id', id).catch(() => null);
        if (x && x.statut !== 'ouverte') return { raison: 'attente déjà fermée', preuve: court(x.objet, 80) };
      }
    }
    const fiche = await ficheDe(q, l).catch(() => null);
    const theme = themeSens(q, fiche);
    const depuis = String(q.posee_le || q.cree_le || aujourdhui()).slice(0, 10);

    // 1. Journal : une ligne qui cite la question, ou une décision / activité du même sujet qui la règle
    const journal = await enCache('journal:' + depuis, 5 * 60000, () => B.journal(depuis)).catch(() => []);
    for (const j of journal) {
      const tx = `${j.titre || ''}\n${j.texte || ''}`;
      if (q.id && tx.includes(String(q.id))) return { raison: 'réglée au journal', preuve: court(j.titre, 90) };
      if (/^(Coach|Mail)$/.test(j.type || '')) continue;
      const memeSujet = fiche && j.fiche_id && String(j.fiche_id).replace(/^notion:/, '').replace(/-/g, '') === String(fiche.id).replace(/-/g, '');
      if ((memeSujet || !fiche) && CONCLU.test(tx) && couvre(tx, theme, { strict: !memeSujet })) return { raison: 'réponse déjà au journal', preuve: court(j.titre, 90) };
    }
    // 2. Fiche du sujet : close, ou le point est marqué « RÉGLÉ » (et pas encore ouvert ailleurs dans la fiche)
    if (fiche) {
      if (fiche.clos) return { raison: 'dossier clos', preuve: court(fiche.titre, 70) };
      const { regles, ouverts } = morceauxFiche(fiche.texte);
      const r = regles.find((x) => couvre(x, theme));
      if (r && !ouverts.some((x) => couvre(x, theme))) return { raison: 'marqué RÉGLÉ sur la fiche', preuve: court(r, 90) };
    }
    // 3. Mail envoyé ou tâche cochée liée au même mail ou au même fil
    if (['meme_relance', 'creer_relance', 'envoi_regle_tache', 'coach_lien', 'meme_tache'].includes(type)) {
      for (const t of l.taches) {
        const x = await base.un('qg_taches', 'id', t).catch(() => null);
        if (x && x.statut !== 'ouverte' && type !== 'meme_tache') return { raison: 'tâche déjà cochée', preuve: court(x.titre, 70) };
      }
      for (const m of l.mails) {
        const x = (await base.lire('qg_taches', { source_id: 'mail:' + m }).catch(() => []))[0];
        if (x && x.statut !== 'ouverte') return { raison: 'tâche du mail déjà cochée', preuve: court(x.titre, 70) };
      }
      if (type === 'coach_lien' && ctx.mail_envoye) return { raison: 'mail envoyé par toi : déjà traité', preuve: court(ctx.objet, 70) };
      for (const f of l.fils) {
        const av = await B.filAvance(f, ctx.quand || q.cree_le, l.mails[0]).catch(() => null);
        if (av) return { raison: 'mail déjà répondu (le fil a avancé)', preuve: court(ctx.objet || q.texte, 70) };
      }
      // question ancienne sans mail ni fil noté : le mail de la personne qui l'a fait naître est retrouvé dans la mémoire
      if (!l.fils.length && !l.mails.length && ['meme_relance', 'creer_relance'].includes(type) && q.cree_le) {
        const don = (q.action || {}).donnees || {};
        const { qui, ...plus } = personneCherchee(ctx.qui, don);
        const m = qui.length >= 4 ? await B.mailDeLaPersonne(qui, q.cree_le, plus).catch(() => null) : null;
        if (m && m.fil) {
          const av = await B.filAvance(m.fil, m.quand || q.cree_le, m.id).catch(() => null);
          if (av) return { raison: 'mail déjà répondu (le fil a avancé)', preuve: court(m.objet || q.texte, 70) };
        }
      }
    }
    // 4. La même question (même sujet + même mail) a déjà une réponse. Sauf les rendez-vous et les décisions qui reviennent
    //    exprès après un délai (R5 : attente relancée 2 fois, revue « Un jour », dossier immobile) : leur clé porte la date.
    //    QUE3 (08/12) : la réponse « pas claire » ne compte pas (la question peut être reposée une fois, voir poser).
    //    Pour le sujet, « Traité » (fermée seule, jamais vue) ne compte pas non plus ; sans date de réponse = ancienne.
    //    QUE3 : même sujet (même tâche « Un jour », même dossier, même paire, même attente relancée 2 fois) déjà répondu :
    //    jamais reposé, quelle que soit la clé (spec § 4.10, colonne « Revient ? »)
    const su = sujetUnique(q, aujourdhui());
    if (!su && PERIODIQUES.has(type)) return null;
    const toutes = questions || await base.lire('qg_questions', { statut: 'repondue' }); // 05/12 (audit 9) : panne ≠ « jamais répondue »
    const repondue = (x) => x.id !== q.id && x.statut === 'repondue' && x.reponse !== PAS_CLAIRE;
    const memeSujet = su && toutes.find((x) => repondue(x) && x.reponse !== 'Traité' && (sujetUnique(x, aujourdhui()) || {}).cle === su.cle && (!su.depuis || (!!x.repondu_le && String(x.repondu_le) >= su.depuis)));
    if (memeSujet) return { raison: 'même sujet déjà répondu', preuve: `${court(memeSujet.texte, 60)} → ${memeSujet.reponse}` };
    if (PERIODIQUES.has(type)) return null;
    const theme4 = themeDe(q);
    const deja = toutes.find((x) => repondue(x) && themeDe(x) === theme4);
    if (deja) return { raison: 'même question déjà répondue', preuve: `${court(deja.texte, 60)} → ${deja.reponse}` };
    return null;
  }

  // Contexte affiché (E) et clés de passage, calculés une fois à la création
  function preparer(d) {
    const action = d.action || { type: 'info' };
    const ctx = { ...(d.contexte || {}) };
    const l = liens(action, ctx);
    ctx.lien = l;
    const don = action.donnees || {};
    const rel = action.relance && typeof action.relance === 'object' ? action.relance : {};
    if (!ctx.qui) ctx.qui = nomSeul(d.qui || don.contact || rel.contact || '') || null;
    if (!ctx.objet) ctx.objet = d.objet || don.objet || (action.mail && action.mail.subject) || rel.objet || null;
    if (!ctx.quand) ctx.quand = d.quand || don.envoye_a_instant || rel.envoye_a_instant || don.envoye_le || null;
    if (d.oui) ctx.oui = d.oui;
    if (d.non) ctx.non = d.non;
    if (d.echeance || !ctx.echeance) ctx.echeance = d.echeance || (action.rdv && action.rdv.jour) || don.prochaine || null;
    if (d.source) ctx.source = d.source;
    const lo = lienAOuvrir(action, ctx); if (lo) { ctx.lien_ouvrir = lo.url; ctx.lien_genre = lo.genre; } // QUE6 : lien de l'appli, jamais Outlook web
    ctx.fusion = clesFusion(action.type, l);
    const q = { cle: d.cle, texte: d.texte, action, choix: d.choix || ['Oui', 'Non'], contexte: ctx };
    const on = ouiNon(q);
    if (on) { ctx.vrai = on.vrai; if (on.question) ctx.question_oui_non = on.question; if (on.oui) ctx.oui = on.oui; if (on.non) ctx.non = on.non; q.choix = ['Oui', 'Non']; }
    ctx.theme = themeDe({ ...q, contexte: { ...ctx, theme: null } });
    const cl = classerDemande(q); // 05/12 (SUI3) : H1 à H4 ou « défaut », gardé avec la question
    ctx.classe = cl.classe; if (cl.cause) ctx.cause_defaut = cl.cause;
    return q;
  }

  // A : la seule porte d'entrée. Renvoie { question, nouvelle, evitee?, fusionnee? }.
  async function poser(d, { verifiee = false } = {}) {
    if (!d || !d.cle || !d.texte) throw new Error('question sans clé ou sans texte');
    // même clé = même question, jamais posée deux fois (la base le garantit aussi)
    const deja = (await base.lire('qg_questions', { cle: d.cle }))[0];
    // QUE4 (08/12) : une question répondue « pas claire » ne bloque pas sa clé : elle est reposée (texte du nouveau passage)
    // au passage suivant, une seule fois de plus (contexte.reposee), pour ne jamais tourner en boucle. Sauf « même tâche ? »,
    // « même attente ? » et un rendez-vous trouvé dans un mail : « pas claire » y a déjà gardé la chose (pasClaire).
    const sansReponse = !!deja && SANS_RESSEMBLANCE.has((d.action || {}).type) && deja.statut === 'repondue' && deja.reponse === 'Traité'; // D166 : close seule, sans réponse
    const redemander = sansReponse || (!!deja && deja.statut === 'repondue' && deja.reponse === PAS_CLAIRE && !(deja.contexte || {}).reposee && !GARDE_PAS_CLAIRE.has((deja.action || {}).type));
    if (deja && !redemander) return { question: deja, nouvelle: false };
    const q = preparer(d);
    // B : réponse déjà connue → pas de question
    // 05/12 (audit 9) : réponses illisibles (base en panne) → la question n'est pas posée (sinon Franck répond deux fois) : l'erreur remonte
    const r = verifiee ? null : await reponseExistante({ ...q, ...(deja ? { id: deja.id } : {}), posee_le: aujourdhui() }).catch((e) => { throw new Error(`question pas posée, réponses déjà données illisibles : ${e.message}`); });
    if (deja && !r) {
      const contexte = { ...q.contexte, reposee: aujourdhui(), pas_claire_avant: (deja.contexte || {}).pas_claire || deja.repondu_le || null };
      let ligne;
      try { ligne = await base.modifier('qg_questions', deja.id, { texte: q.texte, choix: q.choix, action: q.action, contexte, statut: 'ouverte', reponse: null, repondu_le: null, posee_le: aujourdhui() }, deja.version); }
      catch (e) { // un autre passage l'a rouverte entre-temps : la question telle qu'elle est, sans échouer
        if (!e.concurrence) throw e;
        return { question: (await base.un('qg_questions', 'id', deja.id).catch(() => null)) || deja, nouvelle: false };
      }
      await trace('qg_questions', deja.id, 'reposee', null, { texte: d.texte, raison: sansReponse ? 'close sans réponse (D166)' : 'réponse « pas claire »' });
      return { question: ligne, nouvelle: true, reposee: true };
    }
    if (deja) return { question: deja, nouvelle: false, evitee: r };
    if (r) {
      await trace('qg_questions', d.cle, 'evitee', null, { texte: d.texte, raison: r.raison, preuve: r.preuve });
      return { question: null, nouvelle: false, evitee: r };
    }
    // C : même mail, même fil ou même attente → une seule question
    if (q.contexte.fusion.length) {
      const ouvertes = await base.lire('qg_questions', { statut: 'ouverte' });
      const sœur = ouvertes.find((x) => (x.action || {}).type === q.action.type && ((x.contexte || {}).fusion || clesFusion(x.action.type, liens(x.action, x.contexte))).some((c) => q.contexte.fusion.includes(c)));
      if (sœur) {
        // la nouvelle est gardée (clé jamais reposée) mais rangée sous la première : une réponse vaut pour les deux
        const { ligne } = await k.inserer({ ...q, statut: 'expiree', posee_le: aujourdhui(), contexte: { ...q.contexte, fusionnee_dans: sœur.id } });
        const autres = [...((sœur.contexte || {}).autres || []), { id: ligne.id, action: q.action }];
        await base.modifier('qg_questions', sœur.id, { contexte: { ...(sœur.contexte || {}), autres } }, sœur.version).catch(() => {});
        await trace('qg_questions', sœur.id, 'fusionnee', null, { avec: ligne.id, texte: d.texte });
        return { question: sœur, nouvelle: false, fusionnee: true };
      }
    }
    const { ligne, cree } = await k.inserer({ ...q, statut: 'ouverte', posee_le: aujourdhui() });
    if (cree) await trace('qg_questions', ligne.id, 'posee', null, { texte: d.texte, classe: q.contexte.classe });
    if (cree && q.contexte.classe === 'défaut' && typeof k.noterDefaut === 'function') await k.noterDefaut({ quand: aujourdhui(), cause: q.contexte.cause_defaut, texte: String(d.texte).slice(0, 120) }).catch(() => {});
    return { question: ligne, nouvelle: cree };
  }

  // Une question passe « Traité » toute seule (réponse trouvée) : jamais montrée, une ligne au journal dit pourquoi.
  async function traiter(q, r, { journal = true } = {}) {
    try {
      await base.modifier('qg_questions', q.id, { statut: 'repondue', reponse: 'Traité', repondu_le: aujourdhui(), contexte: { ...(q.contexte || {}), traitee: r } }, q.version);
    } catch (e) { if (e.concurrence) return false; throw e; }
    await trace('qg_questions', q.id, 'traitee', null, r);
    if (journal) await B.noterJournal({ type: 'Activité', titre: `Question close seule : ${court(q.texte, 120)}`, resume: `${r.raison}${r.preuve ? ' — ' + r.preuve : ''}. (question ${q.id})` }).catch((e) => console.warn('journal question', e.message));
    return true;
  }

  // Ordre de la file (D) : échéance la plus proche d'abord, puis la plus ancienne.
  const urgence = (q) => String((q.contexte || {}).echeance || '9999-12-31');
  const rang = (a, b) => urgence(a).localeCompare(urgence(b)) || String(a.cree_le || a.posee_le).localeCompare(String(b.cree_le || b.posee_le));

  // B + C sur tout ce qui est ouvert ; anciennes questions du Coach (Journal Notion) vérifiées puis reprises ici.
  // Renvoie { fermees, fusionnees, reprises, ouvertes } (ouvertes = la file, dans l'ordre).
  async function trier({ notion = true, budgetMs = 20000, presenter = /** @type {Function | null} */ (null) } = {}) {
    const fin = Date.now() + budgetMs;
    const bilan = { fermees: /** @type {any[]} */ ([]), fusionnees: /** @type {any[]} */ ([]), reprises: 0, ouvertes: /** @type {any[]} */ ([]) };
    if (notion) {
      const anciennes = await B.coachNotion().catch((e) => { console.warn('coach notion', e.message); return null; });
      if (anciennes) {
        const traitees = anciennes.filter((x) => x.statut !== 'À valider');
        const repondues0 = await base.lire('qg_questions', { statut: 'repondue' }).catch((e) => { console.warn('réponses illisibles', e.message); return null; });
        // audit 9 : réponses illisibles → rien n'est repris (les questions restent « À valider », reprises au prochain passage)
        if (repondues0) await enParallele(anciennes.filter((y) => y.statut === 'À valider'), 4, fin - 3000, async (x) => {
          const d = /** @type {any} */ (depuisCoach(x));
          // B4 pour l'ancien Coach : la même question (même titre) a déjà été traitée
          const meme = traitees.find((t) => t.id !== x.id && empreinte(t.titre) === empreinte(x.titre));
          let r = meme ? { raison: 'même question déjà traitée', preuve: `${court(meme.titre, 60)} (${jjmm(String(meme.quand || '').slice(0, 10))})` } : null;
          if (!r && d.action.type === 'coach_lien') {
            const m = await B.mailParObjet(d.objet_mail).catch(() => null);
            if (m) { d.contexte.fil = m.fil; d.contexte.mail_id = m.id; d.contexte.quand = m.quand; d.contexte.mail_envoye = !!m.envoye; if (m.de) d.contexte.qui = nomSeul(m.de); }
          }
          let panne = false; // audit 9 : vérification en panne → reprise au prochain passage, jamais reposée à l'aveugle
          if (!r) r = await reponseExistante({ ...preparer(d), posee_le: String(x.quand || '').slice(0, 10) }, { questions: repondues0 }).catch(() => { panne = true; return null; });
          if (panne) return;
          if (r) {
            await Promise.all([
              B.coachNotionTraiter(x.id, `Close seule : ${r.raison}`).catch(() => {}),
              B.noterJournal({ type: 'Activité', titre: `Question close seule : ${court(x.titre, 120)}`, resume: `${r.raison}${r.preuve ? ' — ' + r.preuve : ''}.` }).catch(() => {})
            ]);
            bilan.fermees.push({ texte: x.titre, ...r });
            return;
          }
          // pas de réponse écrite : la question est reprise dans la file unique (le Journal Notion n'en garde aucune ouverte)
          const p = await poser(d, { verifiee: true }).catch((e) => { console.warn('reprise coach', e.message); return null; });
          if (p) { await B.coachNotionTraiter(x.id, 'Reprise sur l’accueil (une seule question à la fois)').catch(() => {}); bilan.reprises++; if (p.evitee) bilan.fermees.push({ texte: x.titre, ...p.evitee }); }
        });
      }
    }
    const toutes = await base.lire('qg_questions');
    const repondues = toutes.filter((x) => x.statut === 'repondue');
    let ouvertes = toutes.filter((x) => x.statut === 'ouverte').sort(rang);
    // B en parallèle (lectures), puis C dans l'ordre de la file (la plus urgente est gardée, les doublons s'y rangent)
    const verdicts = await enParallele(ouvertes, 6, fin, async (q) => {
      if (presenter && presenter(q).inutile) { await base.modifier('qg_questions', q.id, { statut: 'expiree' }, q.version).catch(() => {}); return { fait: 'inutile' }; }
      const r = await reponseExistante(q, { questions: repondues }).catch(() => null);
      if (r && await traiter(q, r)) { bilan.fermees.push({ id: q.id, texte: q.texte, ...r }); return { fait: 'fermee' }; }
      return { fait: 'ouverte' };
    });
    const vues = new Map();
    for (const [i, q] of ouvertes.entries()) {
      const v = verdicts[i];
      if (v && v.fait !== 'ouverte') continue;
      if (!v) { bilan.ouvertes.push(q); continue; }
      // C : doublon d'une question déjà gardée (même type + même mail / fil / attente)
      const fus = (q.contexte || {}).fusion || clesFusion((q.action || {}).type, liens(q.action, q.contexte));
      const type = (q.action || {}).type;
      const sœur = fus.map((c) => vues.get(type + '|' + c)).find(Boolean);
      if (sœur) {
        await base.modifier('qg_questions', q.id, { statut: 'expiree', contexte: { ...(q.contexte || {}), fusionnee_dans: sœur.id } }, q.version).catch(() => {});
        const frais = await base.un('qg_questions', 'id', sœur.id);
        const autres = [...((frais.contexte || {}).autres || []), { id: q.id, action: q.action }];
        await base.modifier('qg_questions', sœur.id, { contexte: { ...(frais.contexte || {}), autres } }, frais.version).catch(() => {});
        await trace('qg_questions', sœur.id, 'fusionnee', null, { avec: q.id });
        bilan.fusionnees.push(q.id);
        continue;
      }
      for (const c of fus) vues.set(type + '|' + c, q);
      bilan.ouvertes.push(q);
    }
    bilan.ouvertes.sort(rang);
    return bilan;
  }

  // F : la réponse de Franck est enregistrée tout de suite (journal + fiche « RÉGLÉ jj/mm » + étape retirée), et vaut
  // pour les questions fusionnées avec elle. Appelé par le cœur après repondre().
  async function apresReponse(q, choix, { par = `${PRENOM}` } = {}) {
    const ctx = q.contexte || {};
    // questions rattachées (même mail / fil / attente) : la même réponse s'applique
    for (const a of ctx.autres || []) {
      await k.executer(a.action, choix).catch((e) => console.warn('question rattachée', e.message));
      const x = await base.un('qg_questions', 'id', a.id).catch(() => null);
      if (x) await base.modifier('qg_questions', x.id, { statut: 'repondue', reponse: choix, repondu_le: aujourdhui() }, x.version).catch(() => {});
    }
    const l = ctx.lien || liens(q.action, ctx);
    const fiche = await ficheDe(q, l).catch(() => null);
    const negatif = /^(Non|Annuler)\b/i.test(choix);
    const e = effets(q);
    const effet = choix === e.premier ? e.oui : choix === e.second ? e.non : choix;
    await B.noterJournal({ type: 'Décision', titre: `${court(q.texte, 120)} → ${choix}`, resume: `Réponse de ${par} : ${choix} (${effet}).${fiche ? ' Dossier : ' + fiche.titre + '.' : ''} (question ${q.id})` }).catch((x) => console.warn('journal réponse', x.message));
    if (fiche && !fiche.clos) {
      const ligne = `${negatif ? '' : 'RÉGLÉ '}${jjmm(aujourdhui())} : ${court(q.texte, 110)} → ${choix}`;
      await B.noterFiche(fiche.id, { ligne, regle: !negatif, theme: [...themeSens(q, fiche)] }).catch((x) => console.warn('fiche réponse', x.message));
      CACHE.delete('fiches');
    }
    return { fiche: fiche ? fiche.titre : null };
  }

  // F : une réponse donnée à Claude dans une discussion (retenir, maj_dossier, noter_journal) ferme la question correspondante.
  // texte = ce que Claude a noté ; dossier = fiche touchée (facultatif) ; ids = questions nommées explicitement.
  async function fermerParClaude({ texte = '', dossier = null, ids = [], reponse = null, clos = false } = {}) {
    const fermees = [];
    const ouvertes = await base.lire('qg_questions', { statut: 'ouverte' });
    const id = (x) => String(x || '').replace(/-/g, '');
    for (const q of ouvertes) {
      const nomme = ids.some((x) => id(x) === id(q.id));
      let raison = null;
      if (nomme) raison = 'réglée dans une discussion avec Claude';
      else if ((texte || clos) && !SANS_RESSEMBLANCE.has((q.action || {}).type)) { // D166 : nommée seulement
        const l = (q.contexte || {}).lien || liens(q.action, q.contexte);
        const fiche = await ficheDe(q, l).catch(() => null);
        const memeSujet = dossier && fiche && id(fiche.id) === id(dossier);
        if (memeSujet && clos) raison = 'dossier clos dans une discussion avec Claude';
        // « ne plus demander » sur ce sujet (Franck, 04/12) : toutes ses questions se ferment
        else if (memeSujet && /ne plus (me )?(le )?(demander|poser)|plus (aucune|de) question/i.test(norm(texte).replace(/[̀-ͯ]/g, ''))) raison = `${PRENOM} : ne plus demander sur ce dossier`;
        else if ((memeSujet || !dossier) && CONCLU.test(texte) && couvre(texte, themeSens(q, fiche), { strict: !memeSujet })) raison = 'réponse donnée à Claude';
      }
      if (!raison) continue;
      if (nomme && reponse && (q.choix || []).includes(reponse)) {
        const r = await k.repondre(q.id, reponse).catch(() => null);
        if (r) { fermees.push({ id: q.id, texte: q.texte, reponse }); continue; }
      }
      if (await traiter(q, { raison, preuve: court(texte, 90) })) fermees.push({ id: q.id, texte: q.texte, raison });
    }
    return fermees;
  }

  // QUE4 (08/12) : « pas claire » : la question est retirée (statut repondue, réponse « pas claire ») ; la donnée reste sur la
  // question et dans l'historique pour le compte de MES2 ; le générateur la repose une fois (poser).
  // Rien de ce que Franck a dicté n'est perdu (spec § 4.10 « Non = le choix prudent, rien n'est jeté ») : « même tâche ? » et
  // « même attente ? » = comme Non (la chose est ajoutée à part, un doublon vaut mieux qu'une perte) ; un rendez-vous trouvé
  // dans un mail = une tâche du jour « Vérifier le rendez-vous … » (rien n'est mis dans l'agenda sans Oui).
  async function pasClaire(id) {
    const q = await base.un('qg_questions', 'id', id);
    if (!q) throw new Error('question introuvable');
    if (q.statut !== 'ouverte') return { deja: true, question: q };
    let prise;
    try { prise = await base.modifier('qg_questions', q.id, { statut: 'repondue', reponse: PAS_CLAIRE, repondu_le: aujourdhui(), contexte: { ...(q.contexte || {}), pas_claire: aujourdhui() } }, q.version); }
    catch (e) { if (e.concurrence) return { deja: true, question: q }; throw e; }
    try {
      const actions = [q.action || {}, ...((q.contexte || {}).autres || []).map((x) => x.action || {})];
      for (const a of actions) if (['meme_tache', 'meme_relance', 'adresse_relance'].includes(a.type)) await k.executer(a, 'Non'); // C119 (M3) : « À qui envoyer… ? » pas claire = Plus tard
      const r = (q.action || {}).type === 'creer_rdv' ? q.action.rdv || {} : null;
      if (r && typeof k.creerTache === 'function') {
        const m = q.action.mail || {}, de = (m.from && m.from.emailAddress) || {};
        const quand = r.jour ? ` du ${String(r.jour).slice(8, 10)}/${String(r.jour).slice(5, 7)}${r.heure ? ' à ' + String(r.heure).replace(':', ' h ').replace(' h 00', ' h') : ''}` : '';
        await k.creerTache({ titre: `Vérifier le rendez-vous « ${court(r.titre || m.subject || 'du mail', 50)} »${quand}`, date: aujourdhui(), forcer: true,
          detail: `Trouvé dans le mail « ${court(m.subject || '', 80)} »${de.name || de.address ? ' de ' + (de.name || de.address) : ''} ; question jugée pas claire, rien n'a été mis dans l'agenda.` });
      }
    } catch (e) { // la chose n'a pas pu être gardée : la question est rendue, Franck pourra répondre à nouveau
      await base.modifier('qg_questions', q.id, { statut: 'ouverte', reponse: null, repondu_le: null, contexte: q.contexte || {} }, prise.version).catch(() => {});
      throw e;
    }
    await trace('qg_questions', q.id, 'pas_claire', null, { texte: q.texte });
    const t = (q.action || {}).type;
    const message = t === 'meme_tache' ? 'Merci, je l’ajoute à part dans ta liste' : t === 'meme_relance' ? 'Merci, je la surveille à part'
      : t === 'creer_rdv' ? 'Merci, je te mets une tâche pour vérifier ce rendez-vous' : null;
    return { question: prise, pas_claire: true, message };
  }

  // QUE5 (08/12) : 5 questions par jour de Paris au plus, toutes sources, dans l'ordre du § 4.5 (questionsFile.js).
  // Une question entre dans la journée (contexte.posee_jour) quand elle est montrée ou donnée à Claude ; le reste attend demain.
  async function planifier(ouvertes) {
    const jour = aujourdhui();
    const toutes = await base.lire('qg_questions').catch(() => null);
    // 08/12 : lecture en panne = file vide (le plafond de 5 ne peut pas être vérifié ; les questions attendent le passage suivant)
    if (!toutes) return [];
    const p = planDuJour({ ouvertes, toutes, jour, ordre: rang });
    const pasNotees = new Set();
    for (const { id, posee_jour, reportee_le, reservee_jour } of p.changements) {
      const x = ouvertes.find((y) => y.id === id);
      if (!x) continue;
      const contexte = { ...(x.contexte || {}), posee_jour, ...(reservee_jour ? { reservee_jour } : {}) }; // D171
      if (reportee_le) contexte.reportee_le = reportee_le;
      const m = await base.modifier('qg_questions', id, { contexte }, x.version).catch(() => null);
      if (m) Object.assign(x, m); else if (posee_jour) pasNotees.add(id); // pas notée dans la journée : pas montrée (sinon une 6e passe)
      if (!m) continue;
      if (reportee_le) await trace('qg_questions', id, 'reportee', null, { au: 'lendemain', raison: 'plafond de 5 questions, place prise par une question urgente' }).catch(() => {});
    }
    const file = p.file.filter((x) => !pasNotees.has(x.id));
    // D170 : combien attendent demain (plafond de 5 du jour atteint) : dit à l'écran, sinon une file vide fait croire qu'il n'y a rien
    Object.defineProperty(file, 'demain', { value: p.demain.length, enumerable: false });
    return file;
  }

  return { poser, trier, traiter, reponseExistante, apresReponse, fermerParClaude, preparer, rang, pasClaire, planifier };
}

// Ancienne question du Coach (ligne du Journal Notion) → demande au guichet.
// « dossier:<id> » dans Question = question du matin sur un sujet ; « … concerne-t-il … » = lien mail → fiche.
export function depuisCoach(x) {
  const titre = String(x.titre || '').trim();
  const lienM = /^(?:Ton mail )?« (.+?) » concerne-t-il (?:le (?:sujet|dossier) )?« (.+?) » \?/.exec(titre);
  const dossier = /^dossier:/.test(x.question || '') ? x.question.slice(8).trim() : (x.dossier || null);
  const base = { cle: 'coach-notion:' + String(x.id).replace(/-/g, ''), texte: titre, source: 'coach' };
  if (lienM) {
    const envoye = /^Ton mail/.test(titre);
    return { ...base, objet_mail: lienM[1].replace(/…$/, ''), action: { type: 'coach_lien', fiche_titre: lienM[2] },
      contexte: { titre: court(`Mail « ${lienM[1]} »`, 80), sous: `Ce mail concerne-t-il le dossier « ${court(lienM[2], 50)} » ?`, objet: lienM[1], mail_envoye: envoye, ...(envoye ? { qui: 'toi' } : {}), quand: x.quand || null } };
  }
  if (dossier) return { ...base, action: { type: 'coach_dossier', dossier }, contexte: { dossier_id: dossier, titre: court(titre, 80), sous: x.resume ? court(x.resume, 140) : '', quand: x.quand || null, source: 'coach' } };
  return { ...base, action: { type: 'coach_claude', notion_id: x.id }, contexte: { titre: court(titre, 80), sous: x.resume ? court(x.resume, 140) : '', quand: x.quand || null, source: 'coach' } };
}
