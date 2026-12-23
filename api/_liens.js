// Lien automatique fiche ↔ tâches ↔ relances ↔ mails ↔ journal (décision de Franck du 17/11, 1 h).
// Calculé au moment où l'info arrive (mail reçu ou envoyé, tâche créée, fiche modifiée), jamais au moment de la question.
// Seuils : 80 % et plus = lien automatique ; de 50 à 80 % = question du Coach ; moins de 50 % = rien.
// Règles fixes, sans IA : adresse mail du contact (100 %), référence commune (n° de dossier, facture, réservation : 90 %),
// nom et prénom du contact (85 %), mots du titre de la fiche (75 % au plus).
import { RE_MES_ADRESSES, MOTS_UTILISATEUR_PLIES } from './_config.js';
export const SEUIL_AUTO = 0.8;
export const SEUIL_COACH = 0.5;
export const QUESTION_UTILE = /^(adresse|nom|destinataire)/;

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const STOP = new Set([...MOTS_UTILISATEUR_PLIES, ...('avec pour dans sans sous chez votre notre vous nous leur leurs elle elles mais donc alors cette tout tous toute toutes plus moins tres bien fait faire faite mail mails message objet bonjour merci cordialement suite demande dossier sujet point reponse reponses envoi envoye envoyer recu recus nouveau nouvelle prochaine etape attend attente rendez vous facture factures document documents contact contacts info infos question questions relance relances tache taches projet projets ' +
  'janvier fevrier mars avril juin juillet aout septembre octobre novembre decembre lundi mardi mercredi jeudi vendredi samedi dimanche entre depuis avant apres encore deja aussi comme quand quoi celui celle ceux etre avoir sont sera seront peut doit').split(/\s+/)]);

export function mots(s) {
  return new Set(norm(s).split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !STOP.has(w) && !/^\d+$/.test(w)));
}
// 26/11 : les adresses de Franck lui-même (config/boites.json : la principale et ses alias +ranger/+justif, la personnelle,
// celle de la société) ne relient jamais rien : elles sont dans TOUS ses mails. Une fiche qui les citait dans ses
// références (Product Builder) attrapait toutes les pubs et posait des dizaines de questions au Coach.
export const A_MOI = RE_MES_ADRESSES; // 07/12 (T13) : lues dans config/profil.json › adresses
export function adresses(s) {
  return new Set((String(s || '').match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/ig) || []).map((a) => a.toLowerCase()).filter((a) => !A_MOI.test(a)));
}
// Références : nombres d'au moins 5 chiffres (espaces internes retirés : « 037 005 2920 » -> 0370052920)
// et codes lettres+chiffres (« F-1084892 », « C-2327525-V0P9 »). Les dates et montants ne comptent pas.
export function references(s) {
  const t = String(s || '');
  const out = new Set();
  for (const m of t.matchAll(/\b[A-Z]{1,4}-?\d{4,}(?:-[A-Z0-9]+)?\b/gi)) out.add(norm(m[0]).replace(/-/g, ''));
  for (const m of t.matchAll(/(?<!\d|\d[,.])\d(?:[  ]?\d){4,}(?!\d|[,.]\d)/g)) {
    const n = m[0].replace(/\D/g, '');
    // 17/11 soir : 5 chiffres tout seuls = code postal (94410 relié à des newsletters), jamais une référence
    if (n.length >= 6 && n.length <= 20) out.add(n);
  }
  return out;
}
// Personnes nommées dans un champ Contact : « Prénom Nom <p.nom@…> », « Autre Personne » -> [['prenom','nom']]
export function noms(s) {
  const out = [];
  for (const bout of String(s || '').replace(/<[^>]*>/g, ',').replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/ig, ',').split(/[,;/()\n]| et | ou /)) {
    const w = norm(bout).split(/[^a-z-]+/).filter((x) => x.length >= 3 && !STOP.has(x) && !['mme', 'mrs', 'monsieur', 'madame', 'service', 'support', 'equipe', 'immo', 'gestion'].includes(x));
    if (w.length >= 2 && w.length <= 4) out.push(w.slice(0, 3));
  }
  return out;
}
const contientNom = (texte, n) => { const t = ' ' + norm(texte).replace(/[^a-z-]+/g, ' ') + ' '; return n.every((w) => t.includes(' ' + w + ' ')); };

// Profil d'une fiche (calculé une fois par passage)
export function profilFiche(f) {
  const d = f.dossier || {};
  const fiche = d.fiche || {};
  const contact = d.contact || f.contact || '';
  return {
    id: f.id, titre: f.titre, clos: !!f.clos,
    adr: adresses(contact + '\n' + (f.refs || '')),
    refs: references([f.titre, contact, f.refs || '', fiche.ou || '', fiche.attend || '', fiche.etape || ''].join('\n')),
    noms: noms(contact),
    motsTitre: mots(String(f.titre || '').replace(/^·\s*/, ''))
  };
}

// el : { titre, texte, personnes } (mail, tâche, relance, ligne du journal)
export function scoreLien(el, p) {
  const tout = [el.titre, el.personnes, el.texte].join('\n');
  let s = 0, pourquoi = '';
  const prend = (v, r) => { if (v > s) { s = v; pourquoi = r; } };
  const adrEl = adresses(el.personnes || '');
  if (p.adr.size && [...adrEl].some((a) => p.adr.has(a))) prend(1, 'adresse du contact');
  const refsEl = references([el.titre, el.texte].join('\n'));
  const refCommune = [...refsEl].find((r) => p.refs.has(r));
  if (refCommune) prend(0.9, 'référence ' + refCommune);
  if (p.noms.some((n) => contientNom(tout, n))) prend(0.85, 'nom du contact');
  if (p.motsTitre.size) {
    const m = mots([el.titre, el.texte && String(el.texte).slice(0, 600)].join(' '));
    const communs = [...p.motsTitre].filter((w) => m.has(w)).length;
    const v = Math.min(0.75, (communs / Math.min(p.motsTitre.size, 3)) * 0.75);
    if (communs) prend(Math.round(v * 100) / 100, 'mots du titre');
  }
  return { score: s, pourquoi };
}

// Relance : son champ « Projet » porte le nom du sujet (« Suffren », « AG2R : PER + baisse prévoyance ») -> 90 % si une seule fiche colle
export function ficheDuProjet(projet, profils) {
  const p = norm(projet).replace(/[^a-z0-9]+/g, ' ').trim();
  if (p.length < 4) return null;
  const l = profils.filter((f) => { const t = norm(f.titre).replace(/[^a-z0-9]+/g, ' ').trim(); return t === p || t.startsWith(p + ' ') || (p.length >= 8 && t.includes(p)); });
  const ouverts = l.filter((f) => !f.clos);
  const c = ouverts.length ? ouverts : l;
  return c.length === 1 ? c[0] : null;
}

// Meilleure fiche pour un élément. Deux fiches au-dessus de 80 % à égalité = doute -> Coach.
export function meilleureFiche(el, profils) {
  const notes = profils.map((p) => ({ p, ...scoreLien(el, p) })).filter((x) => x.score >= SEUIL_COACH)
    .sort((a, b) => b.score - a.score || (a.p.clos ? 1 : 0) - (b.p.clos ? 1 : 0));
  if (!notes.length) return { fiche_id: null, score: 0, mode: null };
  const [a, b] = notes;
  let mode = a.score >= SEUIL_AUTO ? 'auto' : 'coach';
  if (mode === 'auto' && b && b.score === a.score && !a.p.clos && !b.p.clos) mode = 'coach';
  return { fiche_id: a.p.id, titre: a.p.titre, score: a.score, mode, pourquoi: a.pourquoi, ...(b ? { second: { fiche_id: b.p.id, titre: b.p.titre, score: b.score } } : {}) };
}

// ---------- Mail envoyé par Franck -> tâche réglée ? ----------
// Une tâche « mail » (✉️, Mail…, Répondre…, Écrire…, Relancer…) est réglée par un mail envoyé APRÈS sa création :
// - même conversation que le mail de la tâche : 100 % ;
// - nom et prénom du destinataire dans le titre de la tâche : 85 % (90 % avec une référence commune) ;
// - seulement une référence commune : 70 % (question du Coach).
// 18/11 (cas DNI espagnol) : Outlook peut ranger la réponse dans une AUTRE conversation. Alors on compare l'objet
// (sans « RE: », « TR: »…) au mail de la tâche, quel que soit le titre de la tâche (« Vérifie… ») :
// - même objet ET envoyé à l'expéditeur de ce mail : 95 % ; même objet seul : 70 % (question du Coach).
export function objetNu(s) {
  let t = String(s || '').trim();
  for (let i = 0; i < 6; i++) { const u = t.replace(/^\s*(re|tr|fw|fwd|aw|wg|rv|r|ré|réf)\s*(\[\d+\])?\s*:\s*/i, ''); if (u === t) break; t = u; }
  return norm(t).replace(/[^a-z0-9]+/g, ' ').trim();
}
// objet du mail d'une tâche : celui de l'index, sinon celui écrit dans le détail (« Mail de X : « objet » »)
function objetTache(tache) {
  if (tache.mail_objet) return tache.mail_objet;
  const m = String(tache.detail || '').match(/«\s*([^»]{6,})\s*»?/);
  return m ? m[1] : '';
}
// mots rares d'un texte (5 lettres et plus, hors verbes et mots courants) : « impots », « reclamation », « arles »…
const COURANTS = new Set('consulte consulter concernant message messages verifier regarder faire envoyer repondre reponse demande demander bonjour merci cordialement votre notre cette suite depuis apres avant entre leurs autre autres toute toutes celui celle avoir etre sujet objet'.split(' '));
function motsRares(t) {
  return [...new Set(norm(t).split(/[^a-z0-9]+/).map((w) => (w.length > 5 && w.endsWith('s') ? w.slice(0, -1) : w)).filter((w) => w.length >= 5 && !COURANTS.has(w) && !/^\d+$/.test(w)))];
}
const TACHE_MAIL = /^\s*(✉️|📧|mail\b|e-?mail\b|repondre|répondre|réponse|reponse|ecrire|écrire|envoyer|renvoyer|relancer|traiter le mail|contacter|demander)/i;
export function tacheRegleeParEnvoi(tache, envoi) {
  if (envoi.sentDateTime && tache.cree && String(envoi.sentDateTime) < String(tache.cree)) return { score: 0, pourquoi: 'mail envoyé avant la tâche' };
  if (tache.conv && envoi.conversationId && tache.conv === envoi.conversationId) return { score: 1, pourquoi: 'réponse dans la conversation du mail' };
  const oT = objetNu(objetTache(tache)), oE = objetNu(envoi.subject);
  if (oT.length >= 8 && oT === oE) {
    const exp = adresses(tache.mail_de || '');
    const aLui = (envoi.toRecipients || []).concat(envoi.ccRecipients || []).some((r) => exp.has(String(((r && r.emailAddress) || {}).address || '').toLowerCase()));
    if (aLui) return { score: 0.95, pourquoi: 'réponse au mail de la tâche (même objet, même personne)' };
    if (!exp.size) return { score: 0.7, pourquoi: 'même objet que le mail de la tâche' };
  }
  // 28/11 (Franck : mail au conciliateur fiscal, tâche « Consulte le message sur impots.gouv » restée ouverte) :
  // les mots rares du titre de la tâche retrouvés dans le mail envoyé → au plus une QUESTION, jamais cochée seule
  const contenu = motsRares(tache.titre), dansMail = new Set(motsRares([envoi.subject, envoi.texte].join(' ')));
  const trouves = contenu.filter((w) => dansMail.has(w));
  const parContenu = contenu.length >= 2 && trouves.length >= 2 && trouves.length / contenu.length >= 0.5;
  if (!TACHE_MAIL.test(tache.titre || '')) return parContenu ? { score: 0.6, pourquoi: `mots communs : ${trouves.join(', ')}` } : { score: 0, pourquoi: '' };
  const dest = (envoi.toRecipients || []).map((r) => (r && r.emailAddress) || {}).filter((e) => e.name || e.address);
  const titre = tache.titre + ' ' + (tache.detail || '');
  const parNom = dest.some((e) => noms(e.name || '').some((n) => contientNom(titre, n)));
  const parAdresse = dest.some((e) => e.address && adresses(titre).has(String(e.address).toLowerCase()));
  const refsT = references(titre);
  const refsE = references([envoi.subject, envoi.texte].join('\n'));
  const ref = [...refsT].some((r) => refsE.has(r));
  if ((parNom || parAdresse) && ref) return { score: 0.9, pourquoi: 'destinataire et référence' };
  if (parNom || parAdresse) return { score: 0.85, pourquoi: 'destinataire nommé dans la tâche' };
  if (ref) return { score: 0.7, pourquoi: 'référence commune' };
  return { score: 0, pourquoi: '' };
}
