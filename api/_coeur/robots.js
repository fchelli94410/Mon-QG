// Cœur de Mon QG — les robots du tri des mails (api/_tri.js) passent par le cœur (cahier des charges M2, R4, R5, A4).
//   - Un rendez-vous trouvé dans un mail n'est plus posé seul dans l'agenda : il devient une question Oui/Non.
//   - Une réponse ne ferme une relance que si elle est CERTAINE (même fil ET vient d'une personne à qui Franck a écrit) ;
//     sinon (même adresse ou même société, autre fil) : question Oui/Non, jamais de fermeture seule.
//   - Une attente détectée dans un mail envoyé passe par le cœur : jamais en double ; même personne déjà attendue = question.
// Si le cœur ne répond pas, le robot ne fait RIEN de risqué : il réessaie au passage suivant.

import { coeur } from './index.js';
import { baseActive } from './base.js';
import { reponseFerme } from './regles.js';
import { jourParis } from './dates.js';
import { RE_MESSAGERIE_PUBLIQUE } from '../_config.js';
import { ajuster } from './questionsForme.js';

let baseImposee = null; // tests : base en mémoire
export const brancherBase = (b) => { baseImposee = b; };
export const coeurActif = () => (baseImposee || baseActive()) && !process.env.COEUR_SANS_PONT;
const c = () => coeur({ qui: 'tri', ...(baseImposee ? { base: baseImposee } : {}) });
const jj = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const hh = (h) => (h ? ` à ${h.replace(':', ' h ').replace(' h 00', ' h')}` : '');
const court = (s, n = 48) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };

// A4 : « Ajouter RDV dentiste jeudi 15 h ? Oui/Non »
export async function questionRdv(m, r) {
  const quand = `le ${jj(r.jour)}${hh(r.heure)}`;
  const sous = r.etat === 'annule' ? `Annulé ${quand} : le marquer annulé dans l'agenda ?`
    : r.etat === 'deplace' ? `Déplacé ${quand} : mettre à jour l'agenda ?`
    : `Ajouter à l'agenda ${quand} ?`;
  const de = ((m.from || {}).emailAddress || {}).name || ((m.from || {}).emailAddress || {}).address || '';
  return c().poserQuestion({
    cle: `rdv:${m.internetMessageId || m.id}:${r.etat || 'nouveau'}:${r.jour}:${r.heure || ''}`,
    texte: `${r.titre} : ${sous}`,
    action: { type: 'creer_rdv', rdv: r, mail: { subject: m.subject || '', from: m.from || null } },
    contexte: { titre: court(r.titre), sous: `${sous}${de ? ` (mail de ${court(de, 30)})` : ''}`, qui: de || null, objet: m.subject || null, quand: m.receivedDateTime || null, echeance: r.jour || null, mail_id: m.id || null, fil: m.conversationId || null }
  });
}

// 28/11 (Franck) : confirmation précise d'un rendez-vous pris (regles.js, rdvDirect) : posée seule dans l'agenda,
// puis une ligne « Ajouté depuis un mail » avec OK / Annuler sur l'accueil (Annuler = retiré de l'agenda).
// poser(r) pose dans Outlook et renvoie { fait, id }. Renvoie true si c'est posé (ou déjà là), false sinon (→ question).
export async function rdvAjouteSeul(m, r, poser) {
  const k = c();
  const cle = `rdv:${m.internetMessageId || m.id}:${r.etat || 'nouveau'}:${r.jour}:${r.heure || ''}`;
  if ((await k.base.lire('qg_questions', { cle }))[0]) return true; // déjà traité (question ou ajout) : rien de plus
  const p = await poser(r);
  if (!p || p.erreur || !p.fait) return false;
  if (p.fait === 'deja') return true; // déjà dans l'agenda : rien à dire
  await signalerChevauchement(p.chevauchement, r.titre);
  const de = ((m.from || {}).emailAddress || {}).name || ((m.from || {}).emailAddress || {}).address || '';
  const sous = `Ajouté à l'agenda le ${jj(r.jour)}${hh(r.heure)}${de ? ` (mail de ${court(de, 30)})` : ''}`;
  await k.poserQuestion({
    cle,
    texte: `${r.titre} : ${sous}`,
    choix: ['OK', 'Annuler'],
    action: { type: 'rdv_ajoute', evenement: p.id || null, rdv: r },
    contexte: { titre: court(r.titre), sous }
  });
  return true;
}

// Jamais de chevauchement (28/11) : chaque créneau poussé ailleurs = une ligne OK / Annuler (Annuler = remis à sa place) ;
// deux rendez-vous fixés par d'autres en même temps = une question, rien n'est bougé.
const hm = (x) => x.replace(':', 'h').replace(/h00$/, 'h');
const jourSem = (d) => ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'][new Date(d + 'T12:00:00Z').getUTCDay()];
export async function signalerChevauchement(ch, titreRdv, k = c()) {
  if (!ch) return;
  for (const d of ch.deplaces || []) {
    const sous = `Déplacé ${jourSem(d.apres.jour)} ${jj(d.apres.jour)} ${hm(d.apres.heure)}–${hm(d.apres.fin)} (place prise par « ${court(titreRdv, 30)} »)`;
    // 08/12 (QUE5) : le jour du créneau (le plus tôt d'avant ou d'après) est gardé : demain = rang 1, montré aujourd'hui
    const st = (d.avant || {}).start || {}, t0 = new Date(String(st.dateTime || '').slice(0, 19) + (st.timeZone === 'UTC' ? 'Z' : ''));
    const avant = st.dateTime && !isNaN(t0.getTime()) ? (st.timeZone === 'UTC' ? jourParis(t0) : String(st.dateTime).slice(0, 10)) : ''; // jour de Paris
    const jour = [d.apres.jour, avant].filter((x) => /^\d{4}-\d\d-\d\d$/.test(x)).sort()[0] || null;
    await k.poserQuestion({ cle: `deplace:${d.id}:${d.apres.jour}:${d.apres.heure}`, texte: `${d.titre} : ${sous}`, choix: ['OK', 'Annuler'],
      action: { type: 'creneau_deplace', evenement: d.id, avant: d.avant, jour }, contexte: { titre: court(d.titre), sous, echeance: jour } });
  }
  for (const x of ch.conflits || []) {
    const sous = x.sans_place ? `Tombe sur « ${court(titreRdv, 30)} » et aucune place libre dans les 5 jours : à déplacer toi-même` : `En même temps que « ${court(titreRdv, 30)} » : un des deux à déplacer`;
    await k.poserQuestion({ cle: `conflit:${x.id}:${titreRdv}`, texte: `${x.titre} : ${sous}`, choix: ['Vu'],
      action: { type: 'conflit_agenda', evenement: x.id, jour: x.jour || null }, contexte: { titre: court(x.titre), sous, echeance: x.jour || null } });
  }
}

// 28/11 : un mail envoyé ressemble à une tâche ouverte (mots rares communs, cf. _liens.js) → une question sur l'accueil :
// « Ton mail au conciliateur règle-t-il "Consulte le message sur impots.gouv" ? » — jamais cochée seule.
// tacheNotion = tâche lue dans Notion ({ id, titre }) ; le cœur la retrouve par son identifiant Notion.
export async function questionEnvoiTache(m, tacheNotion, pourquoi = '') {
  const k = c();
  // 04/12 : tâche donnée par son id de copie Notion ou par son id du cœur (tâche sans copie Notion)
  const t = (await k.base.lire('qg_taches', { notion_id: tacheNotion.id })).find((x) => x.statut === 'ouverte')
    || (tacheNotion.coeur_id ? await k.base.un('qg_taches', 'id', tacheNotion.coeur_id).then((x) => (x && x.statut === 'ouverte' ? x : null)).catch(() => null) : null);
  if (!t) return null;
  const dest = ((m.toRecipients || [])[0] || {}).emailAddress || {};
  const qui = court(dest.name || dest.address || 'ton contact', 30);
  const adresses = (m.toRecipients || []).map((x) => String(((x || {}).emailAddress || {}).address || '').toLowerCase()).filter(Boolean);
  const sous = `Ton mail à ${qui} (« ${court(m.subject, 40)} ») la règle-t-il ?`;
  const { question } = await k.poserQuestion({
    cle: `envoi-tache:${m.internetMessageId || m.id}:${t.id}`,
    texte: `${t.titre} : ${sous}`,
    choix: ['Oui, j’attends sa réponse', 'Oui', 'Non'],
    action: { type: 'envoi_regle_tache', tache: t.id, pourquoi, relance: {
      objet: m.subject || t.titre, contact: dest.address ? `${dest.name || dest.address} <${dest.address}>` : (dest.name || null), destinataires: adresses,
      envoye_le: new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(m.sentDateTime || Date.now())), envoye_a_instant: m.sentDateTime || null,
      mail_internet_id: m.internetMessageId || null, conversation_id: m.conversationId || null, source: 'envoi'
    } },
    contexte: { titre: court(t.titre), sous, qui: `toi (à ${qui})`, objet: m.subject || null, quand: m.sentDateTime || null, echeance: t.date || null, mail_id: m.internetMessageId || m.id || null, fil: m.conversationId || null }
  });
  return question;
}

// R4/R5 : la réponse rep (mail reçu) ferme-t-elle la relance Notion r ? adresses = destinataires du mail d'origine.
const GENERIQUES = RE_MESSAGERIE_PUBLIQUE; // C88 : config/fermeture.json › generiques
const domaine = (a) => String(a || '').toLowerCase().split('@')[1] || '';
export function certitudeReponse(r, rep, adresses, cid) {
  const de = String(((rep.from || {}).emailAddress || {}).address || '').toLowerCase();
  const v = reponseFerme(
    { statut: 'ouverte', destinataires: adresses, conversation_id: cid || null, mail_internet_id: null },
    { de, conversation_id: rep.conversationId, recu: rep.receivedDateTime }
  );
  if (v !== 'non') return v;
  // même fil mais une autre personne (un collègue répond), ou même société dans un autre fil : probable, jamais certain
  if (cid && rep.conversationId === cid) return 'probable';
  const d = domaine(de);
  if (d && !GENERIQUES.test(d) && (adresses || []).some((a) => domaine(a) === d)) return 'probable';
  return 'non';
}

// R5 : réponse probable → une question Oui/Non (Oui = la relance est fermée), posée une seule fois par mail.
export async function questionReponse(r, rep) {
  const k = c();
  const rc = await relanceDuCoeur(k.base, r.id);
  if (!rc || rc.statut !== 'ouverte') return null;
  const de = ((rep.from || {}).emailAddress || {}).name || ((rep.from || {}).emailAddress || {}).address || 'Ton contact';
  return k.poserQuestion({
    cle: `reponse:${rc.id}:${rep.id}`,
    texte: `${de} a écrit « ${court(rep.subject)} » : c'est la réponse pour « ${court(rc.objet)} » ?`,
    action: { type: 'fermer_relance', relance: rc.id, mail: rep.id },
    contexte: { titre: court(`Mail de ${de}`), sous: `Est-ce la réponse pour « ${court(rc.objet, 40)} » ?`, qui: de, objet: rep.subject || null, quand: rep.receivedDateTime || null, echeance: rc.prochaine || null, mail_id: rep.id || null, fil: rep.conversationId || null }
  });
}

// M2 : attente détectée dans un mail envoyé m (x = avis de l'IA : quoi, contact). Renvoie l'action du cœur.
// REL8 : les mêmes données servent à la question quand l'IA n'est pas sûre (questionAttenteEnvoi).
function donneesEnvoi(m, x) {
  const dest = ((m.toRecipients || [])[0] || {}).emailAddress || {};
  return {
    objet: x.quoi || m.subject,
    contact: x.contact ? `${x.contact}${dest.address ? ` <${dest.address}>` : ''}` : (dest.name || dest.address),
    destinataires: (m.toRecipients || []).map((t) => String(((t || {}).emailAddress || {}).address || '').toLowerCase()).filter(Boolean),
    envoye_le: new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(m.sentDateTime)),
    envoye_a_instant: m.sentDateTime,
    mail_internet_id: m.internetMessageId || null,
    conversation_id: m.conversationId || null,
    mail_lien: m.webLink || null,
    source: 'tri'
  };
}
export async function attenteDepuisEnvoi(m, x) {
  return c().creerRelance(donneesEnvoi(m, x));
}

// REL8 (G38, spec § 4.5 rang 2) : mail envoyé dont l'IA ne sait pas s'il attend une réponse → une question Oui/Non, posée une
// seule fois par mail (clé du mail). Oui = l'attente est créée (action creer_relance du cœur) ; Non = rien n'est suivi.
// 13/12 (C113, règle 8, ECR10) : « Ton mail du JJ/MM à X, “objet” : tu attends sa réponse ? » (jour d'envoi en heure de Paris),
// Oui = « je la suis et je te prépare une relance dans 5 jours ouvrés », Non = « je laisse tomber » (libellés du contexte, ctx.oui / ctx.non).
export const OUI_ATTENTE_ENVOI = 'je la suis et je te prépare une relance dans 5 jours ouvrés';
export const NON_ATTENTE_ENVOI = 'je laisse tomber';
/** @param {string} envoye sentDateTime @param {string} qui @param {string} objet */
export function texteAttenteEnvoi(envoye, qui, objet) {
  const t = new Date(envoye || '');
  const le = isNaN(t.getTime()) ? '' : ` du ${jj(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(t))}`;
  return ajuster(([x, o]) => `Ton mail${le} à ${x}, “${o}” : tu attends sa réponse ?`, [qui, objet]);
}
export async function questionAttenteEnvoi(m, x) {
  const d = donneesEnvoi(m, x);
  const dest = ((m.toRecipients || [])[0] || {}).emailAddress || {};
  const qui = court(x.contact || dest.name || dest.address || 'ton contact', 30);
  const texte = texteAttenteEnvoi(m.sentDateTime, qui, court(m.subject || d.objet, 60));
  const { question } = await c().poserQuestion({
    cle: `envoi-attente:${m.internetMessageId || m.id}`,
    texte,
    action: { type: 'creer_relance', donnees: d },
    contexte: { titre: court(d.objet), sous: texte, oui: OUI_ATTENTE_ENVOI, non: NON_ATTENTE_ENVOI, qui: `toi (à ${qui})`, objet: m.subject || null, quand: m.sentDateTime || null, mail_id: m.internetMessageId || m.id || null, fil: m.conversationId || null }
  });
  return question;
}

export const lierNotion = (relanceId, notionId) => c().base.modifier('qg_relances', relanceId, { notion_id: notionId });

// 03/12 : réponse certaine à une relance Notion → l'IA la lit avant de fermer (voir lecteur.js / reponseLue).
// Renvoie 'fermer' (vraie réponse, ou question de la personne : la tâche est créée) ou 'garder' (accusé de réception, doute,
// IA en panne — audit 11 (M2) : relue au passage suivant, tâche « Réponse à lire à la main » au 10e échec).
// 05/12 (audit 12, M2) : la relance du cœur se retrouve par son notion_id OU par l'alias d'une fiche Notion fusionnée (transfert.js) ;
// sans copie dans le cœur (copie ratée), le mail est LU quand même (même lecteur, mêmes règles d'échec) : jamais « fermer » à l'aveugle.
// Seul cas de « fermer » sans lecture : la relance du cœur est DÉJÀ fermée (Notion est alors aligné sur le cœur).
export async function relanceDuCoeur(base, notionId) {
  const l = await base.lire('qg_relances', { notion_id: notionId });
  if (l.length) return l.find((x) => x.statut === 'ouverte') || l[0];
  const a = (await base.etats('alias:' + notionId))[''];
  return a && a.table === 'qg_relances' ? base.un('qg_relances', 'id', a.id) : null;
}
export async function lireAvantFermer(r, rep) {
  const k = c();
  const rc = await relanceDuCoeur(k.base, r.id);
  const e = (rep.from || {}).emailAddress || {};
  // relecture C86 (F1) : internet_id = internetMessageId, gardé dans ferme_par quand reponseLue ferme (comme mailRecu et recu())
  const mail = { id: rep.id, internet_id: rep.internetMessageId || null, de: e.address, de_nom: e.name, objet: rep.subject, texte: rep.bodyPreview, lien: rep.webLink, lireTexte: rep.lireTexte };
  if (!rc) return lireSansCopie(k, r, mail);
  if (rc.statut !== 'ouverte') return 'fermer';
  const l = await k.reponseLue(rc, mail);
  return l.fait === 'fermee' || l.fait === 'tache' ? 'fermer' : 'garder';
}
// Relance Notion sans copie dans le cœur : lecture par l'IA (lecteur.js) ; accusé, doute ou panne → 'garder' (panne comptée,
// tâche « Réponse à lire à la main » au LECTURE_ESSAIS_MAX-ième échec) ; vraie réponse → 'fermer' ; question → tâche + 'fermer'.
async function lireSansCopie(k, r, mail) {
  const { lireReponse, echecLecture, lectureRatee, titreRepondre, CLE_DOUTE, cleDoute } = await import('./lecteur.js');
  const { jourParis } = await import('./dates.js');
  const att = { id: r.id, objet: r.dossier || r.objet || '', contact: r.contact || '', dossier_id: null };
  const cleMail = String(mail.id || '');
  const echec = await echecLecture(k.base, att, cleMail);
  if (echec.illisible || echec.tache) return 'garder';
  const l = /** @type {{ genre: string, demande?: string }} */ (await lireReponse(att, mail).catch(() => ({ genre: 'inconnu' })));
  const trace = (table, id, action, _a, apres) => k.base.inserer('qg_historique', { table_nom: table, element_id: id, action, avant: null, apres: apres || null, par: 'tri', quand: new Date().toISOString() }).catch(() => {});
  if (!l.genre || l.genre === 'inconnu') { await lectureRatee({ base: k.base, trace, creerTache: k.creerTache, aujourdhui: jourParis }, att, mail, cleMail, echec); return 'garder'; }
  if (l.genre === 'accuse') { if (cleMail) await k.base.etatEcrire('accuse:' + cleMail, { relance: r.id, le: jourParis() }); return 'garder'; }
  if (l.genre === 'doute') { if (cleMail) await k.base.etatEcrire(CLE_DOUTE + cleDoute(r.id, cleMail), { le: jourParis() }); return 'garder'; } // C158
  if (l.genre === 'question') await k.creerTache({ titre: titreRepondre(mail.de_nom || att.contact || mail.de, l.demande, mail.objet), detail: `Réponse à ton attente « ${court(att.objet, 60)} »`, source: 'reponse', source_id: cleMail ? 'mail:' + cleMail : null, mail_lien: mail.lien || null });
  return 'fermer';
}
// Mails déjà lus comme simple accusé de réception : jamais repris pour une réponse.
// 05/12 (audit 9) : une panne lève (avant : {} → un accusé déjà lu redevenait « réponse » et pouvait fermer l'attente)
export const accusesLus = () => c().base.etats('accuse:');
// C158 : réponses déjà lues sans certitude, par attente (clé cleDoute, lecteur.js).
export const doutesLus = () => c().base.etats('doute-lu:');
