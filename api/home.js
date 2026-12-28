// GET /api/home -> ce que Claude a noté pour l'écran d'accueil (mails à valider, activité, tâches automatiques,
// bilan, objectif). Tout vient du tableau Notion « Journal Mon QG » : une ligne par élément. + les relances en cours (base Notion « Relances ») pour le bloc « Mes relances ». Lecture seule.
import { guard, send, notion, notionErrorMessage, DEFAULT_JOURNAL, avantCoupure, isLoggedIn } from './_lib.js';
import { openRelances } from './_relances.js';
import { trierMails, ligneEtat, ecrireEtat, jetonMail, dejaRepondus, AUTO, MOI_MAIL, estConnexion, inventaireDossiers, regrouperTout, jetonServeur, lignesDesMails, apprendreImportant } from './_tri.js';
import { clientState, vientDeGithub, mailsPourClaude, enregistrerReponses } from './_direct.js';
import { OPS_ROBOTS, opRobot } from './_home_ops.js';
import { waitUntil } from '@vercel/functions';
import { synchroniser, apresEnvoi, apresReception, memoireActive, filsCartes } from './_souvenirs.js';
import { sansBalises, dernierMessage } from './journal.js';
import { regrouper, resumer } from './_resume.js';
import { reponsesSecours, briefSecours } from './_secours.js';
import { retirerMail, garderMail, effacerNotif, CAT_VU, cleCourte, texteVersLiens } from './_mailtache.js';
import { etatLMNP, chiffresLMNP, projeter, deciderPointage, lireDepenses, deciderDoc, etatCollecte, lancerAutomatisme, enregistrerBilanRobot, modifierReglages, anValide, contenuJson, bilansChemin } from './_lmnp.js';
import { existants, deposer } from './_lmnp_mails.js';
import { resumeCoffre, enregistrerCoffre, comptesPourRobot } from './_lmnp_coffre.js';
import { etatGestion, deciderGestion, verifierLotGestion } from './_gestion.js';
import { etatPerso, estimerAnnee, anneeEstimee, SEUIL_RECOUVREMENT_PS } from './_perso.js';
import { BASE as BASE_COMMUNE, baseAffichee, lireCommun, modifierCommun, vueCommun } from './_commun.js';
import { etatSociete } from './_societes_modules.js';
import { ouvrirMail } from './_outlookpc.js';
import { SOCIETES_TENUES, GESTION } from './_config.js';

// Jeton Outlook du tri (gardé chiffré côté serveur), pour les routes appelées par GitHub
// 05/11 : le jeton Outlook est gardé 40 min (il vaut environ 1 h) : plus de renouvellement à chaque ouverture,
// donc Outlook répond plus vite et ne dépasse plus le délai (« Outlook ne répond pas »)
let jetonP = null, jetonT = 0;
function jetonTri() {
  if (!jetonP || Date.now() - jetonT > 40 * 60000) {
    jetonT = Date.now();
    jetonP = jetonTri0().then((at) => { if (!at) { console.warn('outlook : pas de jeton'); jetonP = null; } return at; }, (e) => { console.warn('outlook : jeton', e.message); jetonP = null; return null; });
  }
  return jetonP;
}
async function jetonTri0() {
  const t0 = Date.now();
  const L = await ligneEtat();
  const t1 = Date.now();
  const j = L.etat.rt ? await jetonMail(L.etat.rt) : null;
  console.log('outlook jeton : notion', t1 - t0, 'ms, microsoft', Date.now() - t1, 'ms');
  if (!j || !j.at) return null;
  if (j.rt && j.rt !== L.etat.rt) { L.etat.rt = j.rt; waitUntil(ecrireEtat(L, L.etat).catch(() => {})); } // 05/11 : écrit après, sans faire attendre l'accueil
  return j.at;
}

// 16/11 22 h 30 (décision de Franck) : Mon QG = second cerveau. « Infos mails » = TOUS les mails reçus (hors pubs, codes de connexion,
// mails de Franck, conversations où il a déjà répondu), lus ou non, où qu'ils soient rangés, sans drapeau (ceux-là sont dans
// « Mails à traiter »), jusqu'à ce que Franck efface la notification (catégorie « Vu Mon QG »). Le plus récent en haut.
export function mailsALire(infos, avecDrapeau) {
  return infos.filter((m) => !avecDrapeau.has(m.id)).slice(0, 50)
    .map((m) => ({ id: m.id, de: m.de, adresse: m.adresse, sujet: m.sujet, recu: m.recu, msgid: m.msgid, lien: m.lien, apercu: String(m.apercu || '').slice(0, 160), lu: m.lu, rangeDans: m.rangeDans || '' }));

}
// Mails importants pour la bande du coach : encore dans la Réception, avec un vrai document joint (PDF, zip, Word…),
// drapeau pas « terminé », reçus ces 7 derniers jours. Les pubs sont déjà parties dans « Sans intérêt ». Lecture seule.
async function mailsImportants() {
  const at = await jetonTri();
  if (!at) return [];
  const depuis = new Date(Date.now() - 7 * 86400000).toISOString();
  const url = 'https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages?$top=15'
    + '&$select=subject,from,receivedDateTime,internetMessageId,flag,webLink,bodyPreview'
    + '&$filter=' + encodeURIComponent(`receivedDateTime ge ${depuis} and hasAttachments eq true`)
    + '&$orderby=receivedDateTime desc&$expand=' + encodeURIComponent('attachments($select=name,isInline)');
  const r = await fetch(url, { headers: { Authorization: `Bearer ${at}` } });
  if (!r.ok) throw new Error('Outlook ' + r.status);
  const d = await r.json();
  const vraiDoc = (a) => a && !a.isInline && !/\.(png|jpe?g|gif|bmp|ics|vcf)$/i.test(a.name || '');
  return (d.value || [])
    .filter((m) => !(m.flag && m.flag.flagStatus === 'complete') && (m.attachments || []).some(vraiDoc))
    .slice(0, 6)
    .map((m) => {
      const doc = (m.attachments || []).find(vraiDoc);
      const de = (m.from && m.from.emailAddress && (m.from.emailAddress.name || m.from.emailAddress.address)) || '';
      return { de, sujet: m.subject || '(sans objet)', doc: doc ? doc.name : '', recu: m.receivedDateTime || '', msgid: m.internetMessageId || '', lien: m.webLink || '' };
    });
}

// Adresses des dossiers fixes : [inbox, sentitems, drafts, deleteditems, junkemail, outbox, archive, « Sans intérêt »].
// Lues 3 par 3 (limite Outlook : 4 demandes à la fois), gardées 6 h en mémoire.
const DOSSIERS = { le: 0, ids: /** @type {any[] | null} */ (null), noms: {} };
const DOSSIERS_INBOX = () => (DOSSIERS.ids || [])[0] || '';
const NOMS_FIXES = ['inbox', 'sentitems', 'drafts', 'deleteditems', 'junkemail', 'outbox', 'archive'];
async function dossiersFixes(h) {
  if (DOSSIERS.ids && Date.now() - DOSSIERS.le < 6 * 3600000) return DOSSIERS.ids;
  const G = 'https://graph.microsoft.com/v1.0';
  const un = (url, lire) => graphUneFoisDePlus(() => fetch(G + url, { headers: h })).then((r) => (r.ok ? r.json() : {})).then(lire).catch(() => null);
  const taches = [...NOMS_FIXES.map((n) => () => un('/me/mailFolders/' + n + '?$select=id', (d) => d.id || null)),
    () => un('/me/mailFolders?$top=100&$select=id,displayName&$filter=' + encodeURIComponent("displayName eq 'Sans intérêt'"), (d) => ((d.value || [])[0] || {}).id || null)];
  const ids = [];
  for (let i = 0; i < taches.length; i += 3) ids.push(...await Promise.all(taches.slice(i, i + 3).map((t) => t())));
  // 16/11 23 h : noms des dossiers (journal des mails : « Rangé dans Outlook : Immobilier »)
  const noms = await un('/me/mailFolders?$top=100&$select=id,displayName', (d) => Object.fromEntries((d.value || []).map((f) => [f.id, f.displayName])));
  if (ids[0] && ids[1] && ids[3]) { DOSSIERS.ids = ids; DOSSIERS.noms = noms || {}; DOSSIERS.le = Date.now(); } // gardé seulement si l'essentiel a répondu
  return ids;
}
// Outlook refuse parfois (429 trop de demandes, 503 occupé) : une seconde chance après la pause demandée (2 s au plus)
export async function graphUneFoisDePlus(appel) {
  const r = await appel();
  if (r && (r.status === 429 || r.status === 503 || r.status === 504)) {
    const att = Math.min(2000, Math.max(300, (Number(r.headers && r.headers.get && r.headers.get('retry-after')) || 1) * 1000));
    console.warn('outlook', r.status, ': nouvel essai dans', att, 'ms');
    await new Promise((ok) => setTimeout(ok, att));
    return appel();
  }
  return r;
}

// 04/11 22 h 48 (décision de Franck) : l'accueil montre TOUS les mails en cours, lus directement dans la Réception Outlook,
// sans passer par le tri ni l'IA (qui peuvent rater ou planter). En cours = Réception, 14 derniers jours, drapeau pas « terminé »,
// pas une notification automatique, et Franck n'a pas encore répondu dans la même conversation. Lecture seule.
async function mailsEnCours() {
  const tDebut = Date.now();
  const at = await jetonTri();
  if (!at) return null;
  const G = 'https://graph.microsoft.com/v1.0';
  const depuis = new Date(Date.now() - 14 * 86400000).toISOString();
  const h = { Authorization: `Bearer ${at}`, Prefer: 'IdType="ImmutableId"' };
  // 05/11 : le tri range les mails dans des dossiers (Immobilier, Sociétés…) -> on lit TOUTE la boîte,
  // sauf Envoyés, Brouillons, Supprimés, Courrier indésirable, Archives et « Sans intérêt »
  // 16/11 (« Outlook ne répond pas » trop souvent) : Outlook n'accepte que 4 demandes à la fois par boîte ; les adresses
  // des dossiers (fixes) sont gardées en mémoire au lieu de 8 demandes en même temps à chaque ouverture
  const [, ...exclus] = await dossiersFixes(h);
  // 08/11 (décision de Franck) : le compteur Mails = EXACTEMENT les mails avec drapeau rouge dans Outlook (posé par Franck ou par le robot).
  // 16/11 22 h 15 : la boîte de réception se range vite -> les drapeaux sont lus dans TOUS les dossiers (sauf Envoyés, Brouillons,
  // Supprimés, Indésirable, « Sans intérêt ») ; la ligne reste dans l'appli jusqu'à ce que Franck la retire (traité, plus tard ou Retirer)
  const rf = graphUneFoisDePlus(() => fetch(G + '/me/messages?$top=100&$select=id,subject,from,receivedDateTime,internetMessageId,webLink,flag,isRead,conversationId,bodyPreview,parentFolderId,categories'
    + '&$filter=' + encodeURIComponent("flag/flagStatus eq 'flagged'"), { headers: h }));
  const [ri, rs] = await Promise.all([
    graphUneFoisDePlus(() => fetch(G + '/me/messages?$top=150&$select=id,subject,from,receivedDateTime,lastModifiedDateTime,internetMessageId,webLink,flag,isRead,conversationId,bodyPreview,internetMessageHeaders,parentFolderId,categories'
      + '&$filter=' + encodeURIComponent(`receivedDateTime ge ${depuis}`) + '&$orderby=receivedDateTime desc', { headers: h })),
    fetch(G + '/me/mailFolders/sentitems/messages?$top=100&$select=conversationId,sentDateTime'
      + '&$filter=' + encodeURIComponent(`sentDateTime ge ${depuis}`) + '&$orderby=sentDateTime desc', { headers: h })
  ]);
  // jamais montrés : Envoyés, Brouillons, Supprimés, Indésirable, Boîte d'envoi, « Sans intérêt » (Archive reste lisible pour « À lire »)
  const jamais = new Set([exclus[0], exclus[1], exclus[2], exclus[3], exclus[4], exclus[6]].filter(Boolean));
  const envoi = {};
  if (rs.ok) for (const e of (await rs.json()).value || []) if (!envoi[e.conversationId] || e.sentDateTime > envoi[e.conversationId]) envoi[e.conversationId] = e.sentDateTime;
  const tous = (await ri.json()).value || [];
  // 06/11 10 h 09 (décision de Franck) : mails traités AUJOURD'HUI par Franck = comptés « réglés » dans la jauge.
  // Traité aujourd'hui = réponse envoyée aujourd'hui dans la conversation, ou drapeau « terminé » posé aujourd'hui
  // (glissé à droite, ou marqué par Claude), ou archivé / supprimé aujourd'hui. Les mails rangés la nuit ne comptent pas. Une conversation = 1.
  const jourP = dayParis(new Date()), ajd = (iso) => !!iso && dayParis(new Date(/Z$|[+-]\d\d:\d\d$/.test(iso) ? iso : iso + 'Z')) === jourP;
  const deQui = (m) => (m.from && m.from.emailAddress && m.from.emailAddress.address) || '';
  const convTraitees = new Set(tous
    .filter((m) => !MOI_MAIL.test(deQui(m)) && !AUTO.test(deQui(m)))
    .filter((m) => !(m.internetMessageHeaders || []).some((x) => /^list-unsubscribe$/i.test(x.name) || (/^precedence$/i.test(x.name) && /bulk|list/i.test(x.value))))
    // 06/11 10 h 13 : n'importe quelle façon compte, y compris archivé ou supprimé dans Outlook aujourd'hui
    // (le rangement de nuit tourne à 23 h 47, donc la veille : il ne compte pas)
    // 16/11 : « archivé » ne compte plus (le tri range maintenant la boîte toute la journée) ; supprimé aujourd'hui compte toujours
    .filter((m) => (m.parentFolderId === exclus[2] && ajd(m.lastModifiedDateTime))
      || (m.flag && m.flag.flagStatus === 'complete' && ajd(m.flag.completedDateTime && m.flag.completedDateTime.dateTime))
      || (envoi[m.conversationId] && envoi[m.conversationId] > m.receivedDateTime && ajd(envoi[m.conversationId])))
    .map((m) => m.conversationId || m.id));
  const brut = tous
    .filter((m) => !jamais.has(m.parentFolderId)) // 16/11 : rangé (dossier, Archive) ne veut pas dire traité
    .filter((m) => !(m.flag && m.flag.flagStatus === 'complete'))
    .filter((m) => !(m.categories || []).includes('Tâche Mon QG')) // 14/11 : mail devenu tâche, gardé dans la boîte mais déjà suivi par sa tâche
    // 05/11 15 h 39 (définition fixée avec Franck) : un mail compte tant qu'il n'est pas TRAITÉ. Lu ou non lu ne compte pas.
    // Traité = répondu dans la même conversation (filtre plus bas), ou drapeau « terminé » (glissé à droite, ou marqué par Claude)
    .filter((m) => !MOI_MAIL.test((m.from && m.from.emailAddress && m.from.emailAddress.address) || ''))
    .filter((m) => !AUTO.test((m.from && m.from.emailAddress && m.from.emailAddress.address) || ''))
    // pubs et envois en masse : marqueurs standard posés par l'expéditeur lui-même (règle fixe, pas d'IA)
    .filter((m) => !(m.internetMessageHeaders || []).some((h) => /^list-unsubscribe$/i.test(h.name) || (/^precedence$/i.test(h.name) && /bulk|list/i.test(h.value))))
    .filter((m) => !(envoi[m.conversationId] && envoi[m.conversationId] > m.receivedDateTime))
    .map((m) => ({
      id: m.id, de: (m.from && m.from.emailAddress && (m.from.emailAddress.name || m.from.emailAddress.address)) || '',
      sujet: m.subject || '(sans objet)', recu: m.receivedDateTime || '', msgid: m.internetMessageId || '', lien: m.webLink || '',
      apercu: String(m.bodyPreview || '').replace(/\s+/g, ' ').trim().slice(0, 260), drapeau: !!(m.flag && m.flag.flagStatus === 'flagged'), lu: !!m.isRead,
      conv: m.conversationId || '', adresse: (m.from && m.from.emailAddress && m.from.emailAddress.address) || '', dossier: m.parentFolderId || ''
    }));
  // 05/11 19 h 14 (décision de Franck) : une ligne par conversation + une phrase de l'IA « qui : quoi faire » ;
  // ce qui ne demande rien sort du compteur et passe en info du coach. L'IA attend au plus jusqu'à 8 s après le début.
  const rfr = await rf.catch(() => null);
  if (!rfr || !rfr.ok) { console.warn('drapeaux outlook :', rfr ? rfr.status : 'réseau'); return null; } // Outlook ne répond pas : l'appli le dit (jamais « 0 » faux)
  const versLigne = (m) => ({
    id: m.id, de: (m.from && m.from.emailAddress && (m.from.emailAddress.name || m.from.emailAddress.address)) || '',
    sujet: m.subject || '(sans objet)', recu: m.receivedDateTime || '', msgid: m.internetMessageId || '', lien: m.webLink || '',
    apercu: String(m.bodyPreview || '').replace(/\s+/g, ' ').trim().slice(0, 260), drapeau: true, lu: !!m.isRead, conv: m.conversationId || ''
  });
  const drapeaux = ((await rfr.json()).value || []).filter((m) => !jamais.has(m.parentFolderId))
    .filter((m) => !(m.categories || []).includes('Tâche Mon QG')) // mail devenu tâche : suivi par sa tâche, pas compté deux fois
    .map(versLigne)
    .sort((a, b) => String(b.recu).localeCompare(String(a.recu)));
  const avecDrapeau = new Set(drapeaux.map((m) => m.id));
  // une ligne par mail avec drapeau (pas de regroupement : le chiffre = le nombre de drapeaux qu'il voit dans Outlook) ; phrase de l'IA si dispo
  const { groupes: gd, suite } = await resumer(drapeaux.map((m) => ({ ...m, ids: [m.id], nb: 1, _l: [m] })), envoi, 6500 - (Date.now() - tDebut)); // 16/11 : 6,5 s au plus (les 2 résumés suivants tournent ensemble, 1,2 s) : l'accueil reste sous 9 s
  if (suite) waitUntil(suite);
  const aFaire = gd.map((g) => { const x = { ...g, afaire: true }; delete x.conv; x.apercu = String(x.apercu || '').slice(0, 160); return x; });
  // 16/11 22 h 30 : « Infos mails » (voir mailsALire) ; hors chiffre ; effacer = vu, drapeau = monte dans les mails à traiter
  const adr = (m) => (m.from && m.from.emailAddress && m.from.emailAddress.address) || '';
  const infos = tous
    .filter((m) => !jamais.has(m.parentFolderId))
    .filter((m) => !(m.flag && m.flag.flagStatus !== 'notFlagged'))
    .filter((m) => !(m.categories || []).some((c) => c === CAT_VU || c === 'Tâche Mon QG'))
    .filter((m) => !MOI_MAIL.test(adr(m)) && !estConnexion(m))
    .filter((m) => !(m.internetMessageHeaders || []).some((x) => /^list-unsubscribe$/i.test(x.name) || (/^precedence$/i.test(x.name) && /bulk|list/i.test(x.value))))
    .filter((m) => !(envoi[m.conversationId] && envoi[m.conversationId] > m.receivedDateTime))
    .map((m) => ({ id: m.id, de: (m.from && m.from.emailAddress && (m.from.emailAddress.name || m.from.emailAddress.address)) || '', adresse: adr(m),
      sujet: m.subject || '(sans objet)', recu: m.receivedDateTime || '', msgid: m.internetMessageId || '', lien: m.webLink || '',
      apercu: String(m.bodyPreview || '').replace(/\s+/g, ' ').trim().slice(0, 260), lu: !!m.isRead,
      rangeDans: m.parentFolderId && m.parentFolderId !== DOSSIERS_INBOX() ? ((DOSSIERS.noms || {})[m.parentFolderId] || 'un dossier') : '' }));
  const aLire = mailsALire(infos, avecDrapeau);
  // 16/11 23 h 55 (demande de Franck : « conciergerie · Re: franck » ne dit rien) : une phrase de l'IA par info, « ce qui se passe »
  // (même cache que les mails à traiter ; ce qui n'est pas prêt arrive à l'ouverture suivante)
  // infos du coach (mails sans drapeau « rien à faire ») et phrases du journal, en même temps, 1,2 s au plus
  const [{ groupes: gi }, { groupes: gl, suite: suiteL }] = await Promise.all([
    resumer(regrouper(brut.filter((m) => !avecDrapeau.has(m.id))), envoi, 1200).catch(() => ({ groupes: [] })),
    resumer(aLire.slice(0, 25).map((m) => ({ ...m, conv: m.id, ids: [m.id], nb: 1, _l: [m] })), envoi, 1200).catch(() => /** @type {any} */ ({ groupes: [] }))
  ]);
  if (suiteL) waitUntil(suiteL);
  const phrases = Object.fromEntries((gl || []).filter((g) => g.resume).map((g) => [g.id, String(g.resume).replace(/^[^:]{1,40}:\s*/, '')]));
  for (const m of aLire) if (phrases[m.id]) m.resume = phrases[m.id];
  const dejaLa = new Set(aLire.map((m) => m.id));
  const info = gi.filter((g) => !g.afaire && !(g.ids || [g.id]).some((i) => dejaLa.has(i))).map((g) => { delete g.conv; g.apercu = String(g.apercu || '').slice(0, 160); return g; });
  return { aFaire, info, aLire, traitesAuj: convTraitees.size };
}

const TZ = 'Europe/Paris';

// 16/11 23 h : « ce que j'ai fait de ce mail » : pièce jointe enregistrée (par la clé du mail, sinon par le sujet dans le nom
// du fichier, pour les lignes d'avant), puis dossier Outlook où il est rangé
const simple = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^\s*((re|tr|fw|fwd)\s*:\s*)+/i, '').replace(/[^a-z0-9]+/g, '');
// 16/11 23 h 10 (demande de Franck) : une facture (ou avoir, relevé, devis, appel de fonds) rangée seulement dans
// « Pièces jointes reçues » = Claude n'a pas compris à quoi elle correspond -> la ligne le dit et pose la question
export function douteFacture(m, fait) {
  return /Pièces jointes reçues/.test(fait || '') && /factur|avoir|relev|devis|appel de fonds|quittance|échéancier/i.test((m.sujet || '') + ' ' + (fait || ''));
}
export function ceQuiAEteFait(m, pjParMail = {}, pjChemins = []) {
  let pj = pjParMail[cleCourte(m.id)] || '';
  if (!pj) { const s = simple(m.sujet).slice(0, 24); if (s.length >= 12) pj = (pjChemins.find((c) => simple(c).includes(s)) || '').replace(/^OneDrive\//, ''); }
  // 16/11 23 h 05 : factures renommées (« Facture Fideliance 00406529 - FCI.pdf ») -> retrouvées par leur numéro (6 chiffres ou plus)
  if (!pj) { const nums = String(m.sujet || '').match(/\d{6,}/g) || []; if (nums.length) pj = (pjChemins.find((c) => nums.some((n) => c.includes(n))) || '').replace(/^OneDrive\//, ''); }
  const morceaux = [];
  if (pj) morceaux.push('Pièce jointe rangée : ' + pj.split('/').slice(-3).join('/'));
  if (m.rangeDans) morceaux.push('Mail rangé dans ' + m.rangeDans);
  return morceaux.join(' · ');
}

// 16/11 (brief Franck) : journal de bord des mails traités dans l'appli — reçu quand, rangé où, reste à faire
export function ligneMailTraite({ de = '', sujet = '', recu = '' } = {}) {
  const q = String(de || 'Mail').replace(/\s+/g, ' ').trim().slice(0, 60);
  const o = String(sujet || '').replace(/^\s*((re|tr|fw|fwd)\s*:\s*)+/i, '').replace(/\s+/g, ' ').trim().slice(0, 110);
  const d = recu && !Number.isNaN(new Date(recu).getTime()) ? new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(recu)).replace(' ', ' à ') : '';
  return { titre: 'Mail traité : ' + q + (o ? ' · ' + o : ''), resume: (d ? 'Reçu le ' + d + '. ' : '') + 'Marqué « Traité » dans Mon QG : drapeau terminé, rangé au prochain passage du tri. Reste à faire : rien.' };
}
async function noterMailTraite(c) {
  const l = ligneMailTraite(c);
  await notion('pages', 'POST', { parent: { type: 'data_source_id', data_source_id: (process.env.NOTION_JOURNAL_ID || DEFAULT_JOURNAL).trim() }, properties: {
    Titre: { title: [{ text: { content: l.titre.slice(0, 200) } }] }, 'Résumé': { rich_text: [{ text: { content: l.resume } }] },
    Type: { select: { name: 'Activité' } }, Quand: { date: { start: new Date().toISOString() } } } });
}

const txt = (p) => ((p && (p.title || p.rich_text)) || []).map((t) => t.plain_text || '').join('').trim();
const sel = (p) => (p && p.select && p.select.name) || '';
const date = (p) => (p && p.date && p.date.start) || null;
const num = (p) => (p && typeof p.number === 'number' ? p.number : null);
const dayParis = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const hourParis = (iso) => (iso && iso.length > 10
  ? new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
  : '');

// 20/11 (contre-audit) : erreur d'une route OneDrive → réponse. Une lecture en échec avant écriture (e.lecture : rien n'a été
// écrit, pour ne rien effacer) donne un 503 avec son message, comme les routes gestion et lmnp-decision ; sinon 500 et le message par défaut.
export function reponseErreur(e, defaut) {
  return e && e.lecture ? { status: 503, corps: { error: 'serveur', message: e.message } } : { status: 500, corps: { error: 'serveur', message: defaut } };
}

export default avantCoupure(handler, { ms: 290000 }); async function handler(req, res) { // 04/12 : réponse propre avant la coupure de Vercel à 60 s
  const op = String((req.query && req.query.op) || new URL(req.url, 'http://x').searchParams.get('op') || '');
  // /api/notif : Outlook signale un nouveau mail (ou vérifie l'adresse à la création de l'abonnement)
  // 17/11 : mail ENVOYÉ par Franck (abonnement « Éléments envoyés ») -> mémoire, fiche, tâche cochée, dans la minute
  if (op === 'notif-envoyes') {
    const vt = new URL(req.url, 'http://x').searchParams.get('validationToken');
    if (vt) { res.statusCode = 200; res.setHeader('Content-Type', 'text/plain'); return res.end(vt); }
    const corps = (req.body && typeof req.body === 'object') ? req.body : {};
    const ids = (corps.value || []).filter((n) => n && n.clientState === clientState()).map((n) => (n.resourceData || {}).id).filter(Boolean);
    console.log('notif envoyés :', ids.length);
    for (const id of ids.slice(0, 5)) waitUntil(apresEnvoi(id).then((r) => console.log('envoi', JSON.stringify(r).slice(0, 300))).catch((e) => console.warn('envoi :', e.message)));
    res.statusCode = 202;
    return res.end();
  }
  // 28/11 : Siri (raccourci iPhone « Mon QG ») : la phrase dictée part ici, l'appli fait le travail comme le micro,
  // et la réponse (texte simple) est lue par Siri. Clé personnelle tirée du mot de passe de l'appli (aucun réglage en plus).
  if (op === 'siri') {
    const { cleSiri } = await import('./_coeur/siri.js');
    const u = new URL(req.url, 'http://x');
    const corps = req.method === 'POST' ? ((req.body && typeof req.body === 'object') ? req.body : JSON.parse((typeof req.body === 'string' && req.body) || await new Promise((ok) => { let t = ''; req.on('data', (c) => { t += c; }); req.on('end', () => ok(t || '{}')); }) || '{}')) : {};
    const cle = String(corps.cle || u.searchParams.get('cle') || '');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8'); res.setHeader('Cache-Control', 'no-store');
    if (!cleSiri() || cle !== cleSiri()) { res.statusCode = 401; return res.end('Clé Mon QG refusée : recopie la clé du raccourci depuis la page Siri de l’appli.'); }
    const texte = String(corps.texte || u.searchParams.get('texte') || '').trim();
    if (!texte) { res.statusCode = 200; return res.end('Je n’ai rien entendu.'); }
    try {
      const { agir } = await import('./_coeur/api.js');
      const r = await agir({ action: 'ajouter', texte });
      res.statusCode = 200; return res.end(String(r.message || 'C’est noté.').replace(/ · /g, '. '));
    } catch (e) { res.statusCode = 200; return res.end('Mon QG ne répond pas pour l’instant : rien n’a été fait.'); }
  }
  if (op === 'siri-cle') {
    if (!guard(req, res)) return;
    const { cleSiri } = await import('./_coeur/siri.js');
    return send(res, 200, { cle: cleSiri(), url: 'https://mon-qg.vercel.app/api/home?op=siri' });
  }
  if (op === 'notif') {
    const vt = new URL(req.url, 'http://x').searchParams.get('validationToken');
    if (vt) { res.statusCode = 200; res.setHeader('Content-Type', 'text/plain'); return res.end(vt); }
    const corps = (req.body && typeof req.body === 'object') ? req.body : {};
    const ok = (corps.value || []).some((n) => n && n.clientState === clientState());
    console.log('notif outlook :', (corps.value || []).length, ok ? 'ok' : 'refusée');
    if (ok) waitUntil(trierMails({ direct: true }).catch((e) => console.warn('direct :', e.message)));
    if (ok) for (const n of (corps.value || []).filter((x) => x && x.clientState === clientState() && x.resourceData && x.resourceData.id).slice(0, 5)) waitUntil(apresReception(n.resourceData.id).catch((e) => console.warn('mémoire reçu :', e.message)));
    res.statusCode = 202;
    return res.end();
  }
  // 06/12 : ops des robots GitHub (fiches et empreintes des pièces, pointage LMNP) : api/_home_ops.js
  if (OPS_ROBOTS.includes(op)) return opRobot(op, req, res, { send, vientDeGithub, jetonServeur });
  // Robots des sites LMNP (GitHub Actions, jeton GitHub vérifié) : liste des fichiers déjà rangés, puis dépôt d'une facture
  if (op === 'lmnp-existants' || op === 'lmnp-depot' || op === 'lmnp-identifiants') {
    if (!(await vientDeGithub(req))) return send(res, 401, { error: 'refusé' });
    try {
      if (op === 'lmnp-identifiants') return send(res, 200, await comptesPourRobot(new URL(req.url, 'http://x').searchParams.get('site')));
      const at = await jetonServeur('Files.ReadWrite offline_access');
      if (!at) return send(res, 503, { error: 'onedrive' });
      if (op === 'lmnp-existants') { const q = new URL(req.url, 'http://x').searchParams; return send(res, 200, await existants(at, q.get('bien'), Number(q.get('an')))); }
      const corps = (req.body && typeof req.body === 'object') ? req.body : {};
      return send(res, 200, await deposer(at, corps));
    } catch (e) { console.warn(op, e.message); return send(res, 500, { error: 'serveur', message: e.message }); }
  }
  // Coffre des accès des robots : l'appli enregistre, ne relit jamais un mot de passe
  if (op === 'lmnp-coffre') {
    if (!guard(req, res)) return;
    try {
      if (req.method === 'POST') { const b = (req.body && typeof req.body === 'object') ? req.body : {}; return send(res, 200, await enregistrerCoffre(b.site, b.comptes)); }
      return send(res, 200, await resumeCoffre());
    } catch (e) { console.warn('coffre', e.message); return send(res, 500, { error: 'serveur', message: 'Enregistrement impossible, réessaie.' }); }
  }
  // Onglet « Collecte » de l'outil LMNP : état des automatismes, bouton « Tester », réglages (mot de passe Mon QG)
  if (op === 'lmnp-collecte') {
    if (!guard(req, res)) return;
    try {
      const at = await jetonServeur('Files.ReadWrite offline_access');
      if (!at) return send(res, 503, { error: 'onedrive', message: 'Connexion OneDrive indisponible.' });
      const q = new URL(req.url, 'http://x').searchParams;
      const an = Number(q.get('an')) || new Date().getFullYear();
      if (req.method === 'POST') {
        const b = (req.body && typeof req.body === 'object') ? req.body : {};
        if (b.action === 'tester') return send(res, 200, await lancerAutomatisme(b.id, b.site));
        return send(res, 200, await modifierReglages(at, an, b.action, b));
      }
      return send(res, 200, await etatCollecte(at, an));
    } catch (e) { console.warn('collecte', e.message); const r = reponseErreur(e, 'OneDrive ou GitHub ne répond pas, réessaie.'); return send(res, r.status, r.corps); }
  }
  // Bilan d'un robot à la fin de son passage (robots GitHub de Franck seulement)
  if (op === 'lmnp-robot-bilan') {
    if (!(await vientDeGithub(req))) return send(res, 401, { error: 'refusé' });
    try {
      const at = await jetonServeur('Files.ReadWrite offline_access');
      if (!at) return send(res, 503, { error: 'onedrive' });
      if (req.method === 'GET') return send(res, 200, await (await import('./_collecte_voyants.js')).bilansFusionnes((a) => contenuJson(at, bilansChemin(a)), new Date().getFullYear())); // COL13 : bilans lus par l'agenda (rattrapage)
      const b = (req.body && typeof req.body === 'object') ? req.body : {};
      return send(res, 200, await enregistrerBilanRobot(at, Number(b.an) || new Date().getFullYear(), b.site, b));
    } catch (e) { console.warn('bilan robot', e.message); const r = reponseErreur(e, 'Enregistrement impossible.'); return send(res, r.status, r.corps); }
  }
  // Arbitrage d'un paiement sans justificatif (outil LMNP, mot de passe Mon QG)
  if (op === 'lmnp-decision') {
    if (!guard(req, res)) return;
    // 20/11 (audit) : l'année est obligatoire (entier 2015..2100), sinon le fichier de décisions visé n'a pas de sens
    const b = (req.body && typeof req.body === 'object') ? req.body : {};
    if (!anValide(b.an)) return send(res, 400, { erreur: 'année illisible' });
    try {
      const at = await jetonServeur('Files.ReadWrite offline_access');
      if (!at) return send(res, 503, { error: 'onedrive', message: 'Connexion OneDrive indisponible.' });
      const r = /\|c\d*$/.test(String(b.cle || '')) ? await (await import('./_lmnp_entrees.js')).deciderEntreeLMNP(at, b.an, b.cle, b.decision, b.libelle, { motif: b.motif }) // D208 : entrée d'argent répondue depuis la revue unique
        : /^(doc|fic|dbl)\|/.test(String(b.cle || '')) ? await deciderDoc(at, b.an, b.cle, b.decision, { motif: b.motif }) : await deciderPointage(at, b.an, b.cle, b.decision, { motif: b.motif }); // 06/12 (V6) : année validée = motif écrit
      return send(res, r.erreur ? 400 : 200, r);
    } catch (e) {
      console.warn('decision', e.message);
      return send(res, e.verrou ? 423 : e.lecture ? 503 : 500, { error: e.verrou ? 'verrou' : 'serveur', message: e.lecture || e.verrou ? e.message : 'Enregistrement impossible, réessaie.' }); // 06/12 (V6) : année validée sans motif
    }
  }
  // Outil « Mes comptes perso » (page /perso) : impôt 2025 vérifié, estimation 2026 (calculs écrits dans _perso.js, sans réseau)
  if (op === 'perso') {
    if (!guard(req, res)) return;
    // les chiffres partagés viennent de la base commune (corrections de Franck comprises) ; sans OneDrive, valeurs de départ
    // 04/12 (audit M3) : l'état de la lecture (horsLigne / incomplet / corrections écartées) part avec la réponse, l'écran l'affiche
    const { base, etat } = await baseAffichee(() => jetonServeur('Files.Read.All offline_access'));
    const g = new URL(req.url, 'http://x').searchParams.get('gerant');
    if (g == null) return send(res, 200, { ...etatPerso(base), ...etat, seuilRecouvrementPS: SEUIL_RECOUVREMENT_PS });
    // 04/12 (audit M5) : montant illisible ou ambigu : refusé avec un message, jamais calculé comme 0 €
    try { return send(res, 200, { ...estimerAnnee(g, anneeEstimee(base)), ...etat }); } catch (e) { if (e.illisible) return send(res, 400, { erreur: e.message }); throw e; }
  }
  // Outil Chelsy Invest (page /chelsy, 20/11) : bilan 2025 vérifié, estimation 2026 (chiffres partagés lus dans la base commune)
  // 26/11 : dépenses du mois et note de frais d'une société (onglet « Dépenses du mois » de FCI et de Chelsy)
  const societeOutil = SOCIETES_TENUES.find((x) => x.id === op) || null; // 07/12 (T13) : sociétés de config/gestion.json
  if (societeOutil && new URL(req.url, 'http://x').searchParams.get('vue') === 'depenses') {
    if (!guard(req, res)) return;
    try {
      const at = await jetonServeur('Files.Read.All offline_access');
      if (!at) return send(res, 503, { error: 'onedrive', message: 'Connexion OneDrive indisponible.' });
      const an = anValide(new URL(req.url, 'http://x').searchParams.get('an')) || new Date().getFullYear();
      const lienFraisKm = ((GESTION.societes[societeOutil.id] || {}).ecran || {}).lienFraisKm || null; // lot 72h : lien privé, donné après connexion
      return send(res, 200, { ...await lireDepenses(at, an, societeOutil.court), lienFraisKm });
    } catch (e) { const r = reponseErreur(e, 'Lecture impossible.'); return send(res, r.status, r.corps); }
  }
  if (societeOutil && new URL(req.url, 'http://x').searchParams.get('vue') === 'declaration') { if (!guard(req, res)) return; try { return send(res, 200, await (await import('./_liasse_is.js')).declarationSociete(op, new URL(req.url, 'http://x').searchParams.get('an'), () => jetonServeur('Files.Read.All offline_access'))); } catch (e) { const r = reponseErreur(e, 'Lecture impossible.'); return send(res, r.status, r.corps); } } // 05/12 (A02, A04) : liasse 2033/2065 case par case
  // Outil d'une société tenue (pages /fci et /chelsy, 20/11) : bilan vérifié de l'année close, estimation (chiffres partagés lus dans la base commune)
  // 07/12 (T13) : sociétés lues dans config/gestion.json, calculs par api/_societes_modules.js
  if (societeOutil) {
    if (!guard(req, res)) return;
    const { base, etat } = await baseAffichee(() => jetonServeur('Files.Read.All offline_access')); // 04/12 (audit M3)
    const e = await etatSociete(op, base);
    if (!e) return send(res, 404, { erreur: `calculs non disponibles pour ${societeOutil.nom}` });
    return send(res, 200, { ...e, ...etat });
  }
  // Base commune des 4 outils (20/11) : lire les chiffres partagés, ou en corriger un (tous les outils suivent)
  if (op === 'commun') {
    if (!guard(req, res)) return;
    try {
      const ecrit = req.method === 'POST';
      const at = await jetonServeur(ecrit ? 'Files.ReadWrite offline_access' : 'Files.Read.All offline_access');
      if (!at) return send(res, ecrit ? 503 : 200, ecrit ? { error: 'onedrive', message: 'Connexion OneDrive indisponible.' } : { ...vueCommun(BASE_COMMUNE), horsLigne: true });
      if (ecrit) {
        const b = (req.body && typeof req.body === 'object') ? req.body : {};
        const r = await modifierCommun(at, b.chemin, b.valeur, b.note);
        return send(res, r.erreur ? 400 : 200, r);
      }
      // lecture en échec : base par défaut affichée, signalée « incomplet » (les corrections de Franck n'ont pas pu être lues)
      // 04/12 (audit B8) : une correction illisible ou ambiguë (« 6.392 ») est écartée ET signalée (ignorees)
      const { base, modifs, incomplet, ignorees } = await lireCommun(at);
      return send(res, 200, { ...vueCommun(base), modifs, ...(incomplet ? { incomplet: true } : {}), ...(ignorees ? { ignorees } : {}) });
    } catch (e) { console.warn('commun', e.message); const r = reponseErreur(e, 'OneDrive ne répond pas, réessaie.'); return send(res, r.status, r.corps); }
  }
  // Outils de gestion FCI, Chelsy Invest et Compta perso (page /gestion) : documents attendus vs OneDrive, réponses de Franck
  if (op === 'lmnp-marchands') return (await import('./_marchands_op.js')).opMarchands(req, res, { send, guard, isLoggedIn, jetonServeur }); // point 3 : décision par marchand, session connectée seulement
  if (op === 'registre-ligne') return (await import('./_compta_registre_op.js')).opRegistreLigne(req, res, { send, guard, jetonServeur }); // D241 : recette ajoutée / ligne corrigée depuis l'appli, session connectée
  if (op === 'point-regle' || op === 'ouvrir-registre') return (await import('./_compta_points.js')).opPoints(op, req, res, { send, guard, jetonServeur }); // D216 : boutons des points à vérifier
  if (op === 'pieces-recherche' || op === 'pieces-ouvrir') return (await import('./_compta_pieces.js')).opPieces(op, req, res, { send, guard, jetonServeur }); // 08/12 (étude indexation, « go » de Franck) : écran /pieces, lecture seule
  if (op === 'papiers-a-valider' || op === 'papier-image') return (await import('./_compta_a_valider.js')).opPapiers(op, req, res, { send, guard, isLoggedIn, jetonServeur }); // 22/12 (action 14) : papiers mal lus, validés par l'utilisateur
  if (op === 'sans-justificatif') return (await import('./_compta_sans_justificatif.js')).opSansJustificatif(req, res, { send, guard, isLoggedIn }); // 23/12 (lots SJ-2c, SJ-2d) : dépenses sans justificatif à trancher ; choix de l'utilisateur connecté
  if (op === 'ecarts-constates') return (await import('./_compta_ecarts.js')).opEcarts(req, res, { send, guard, isLoggedIn }); // 23/12 (lot EC-1) : écarts des comptes déclarés ; choix de l'utilisateur connecté
  if (op === 'attestation-hors-suivis') return (await import('./_compta_attestation.js')).opAttestation(req, res, { send, guard, isLoggedIn }); // 24/12 (lot A77g5) : comptes non suivis, réponse de la personne connectée
  if (op === 'fec-causes') return (await import('./_compta_fec_causes.js')).opFecCauses(req, res, { send, guard, isLoggedIn }); // 24/12 (lot 63h) : causes d'écart avec le cabinet, proposées puis validées par la personne connectée
  if (op === 'grand-livre-lmnp') return (await import('./_compta_grand_livre.js')).opGrandLivre(req, res, { send, guard }); // 24/12 (lot A77gm) : grand livre de la location meublée, lecture seule, calculé à la demande
  if (op === 'grand-livre-entite') return (await import('./_compta_grand_livre.js')).opGrandLivreEntite(req, res, { send, guard }); // 28/12 (lot grand-livre-entite-1) : grand livre d'une société, lecture seule, calculé à la demande
  if (op === 'valider-annee') return (await import('./_compta_valider.js')).opValider(req, res, { send, guard, isLoggedIn }); // 28/12 (lot valider-lecture-2) : ce qui empêche encore de valider une année, lecture seule
  if (op === 'trancher') return (await import('./_trancher.js')).opTrancher(req, res, { send, guard, isLoggedIn }); // 8e relecture V1 : conflit levé par le seul clic de Franck (session connectée)
  if (op === 'gestion' || op === 'gestion-decision') {
    if (!guard(req, res)) return;
    const q0 = new URL(req.url, 'http://x').searchParams, ce = await import('./_copie_ecran.js');
    const copieGestion = ce.cleCopie('gestion', q0.get('s') || '', anValide(q0.get('an')) ? q0.get('an') : '');
    if (op === 'gestion' && q0.get('copie') === '1') return send(res, 200, await ce.copieLue(copieGestion)); // 09/12 (D43) : dernière lecture, tout de suite
    try {
      const at = await jetonServeur(op === 'gestion' ? 'Files.Read.All offline_access' : 'Files.ReadWrite offline_access');
      if (!at) return send(res, 503, { error: 'onedrive', message: 'Connexion OneDrive indisponible : reconnecte Outlook dans Mon QG.' });
      if (op === 'gestion-decision') {
        const b = (req.body && typeof req.body === 'object') ? req.body : {};
        if (!anValide(b.an)) return send(res, 400, { erreur: 'année illisible' });
        const cles = Array.isArray(b.cles) ? b.cles.slice(0, 24) : [b.cle];
        const libelles = b.libelles && typeof b.libelles === 'object' && !Array.isArray(b.libelles) ? b.libelles : {}; // D208 : entrées d'argent répondues depuis la revue unique
        const lot = await verifierLotGestion(b.societe, b.an, cles, b.decision, { motif: b.motif, libelles }); // V6 : tout le lot vérifié avant la 1re écriture
        if (lot.erreur) return send(res, 400, lot);
        for (const cle of cles) { const r = await deciderGestion(at, b.societe, b.an, cle, b.decision, { motif: b.motif, libelle: String(libelles[cle] || '') }); if (r.erreur) return send(res, 400, r); } // 06/12 (V6) : année validée = motif écrit
        return send(res, 200, { ok: true });
      }
      const q = new URL(req.url, 'http://x').searchParams;
      if (q.get('an') != null && !anValide(q.get('an'))) return send(res, 400, { erreur: 'année illisible' });
      const d = await etatGestion(at, { societe: /** @type {any} */ (q.get('s')), an: /** @type {any} */ (q.get('an')), frais: q.get('frais') === '1' });
      if (!d.erreur && !d.depuisCache) await ce.copieGardee(copieGestion, d); // 09/12 (D43) : gardée pour l'ouverture suivante
      return send(res, d.erreur ? 400 : 200, d);
    } catch (e) {
      console.warn(op, e.message);
      return send(res, e.verrou ? 423 : e.reconnect || e.lecture ? 503 : 500, { error: e.verrou ? 'verrou' : 'serveur', message: e.reconnect ? 'Accès OneDrive refusé : reconnecte Outlook dans Mon QG.' : e.lecture || e.verrou ? e.message : 'OneDrive ne répond pas, réessaie dans une minute.' }); // gestion ; 06/12 (V6)
    }
  }
  if (op === 'compta-etat') return (await import('./_compta_etat.js')).opComptaEtat(req, res, { send, guard }); // D47 : page /compta, lecture seule
  // /api/lmnp : outil LMNP (page /lmnp, séparée de l'accueil) — documents attendus vs OneDrive. Lecture seule.
  if (op === 'lmnp') {
    // lecture seule : l'appli (mot de passe) ou un robot GitHub de Franck (point des documents manquants)
    if (!(await vientDeGithub(req)) && !guard(req, res)) return;
    const q0 = new URL(req.url, 'http://x').searchParams;
    const ce = await import('./_copie_ecran.js');
    if (q0.get('copie') === '1' && !q0.get('vue')) return send(res, 200, await ce.copieLue(ce.cleCopie('lmnp', anValide(q0.get('an')) || (await import('./_lmnp.js')).aujourdhuiParis().slice(0, 4)))); // 09/12 (D43) : dernière lecture, tout de suite
    try {
      const at = await jetonServeur('Files.Read.All offline_access');
      if (!at) return send(res, 503, { error: 'onedrive', message: 'Connexion OneDrive indisponible : reconnecte Outlook dans Mon QG.' });
      const q = new URL(req.url, 'http://x').searchParams;
      const opts = { an: q.get('an'), frais: q.get('frais') === '1' };
      if (q.get('vue') === 'nuits') return send(res, 200, await (await import('./_lmnp_nuits.js')).nuitsLMNP(at, { an: q.get('an') })); // point 19 (L17) : compteur de nuits
      if (q.get('vue') === 'impot') {
        const ch = await chiffresLMNP(at, opts);
        if (ch.absent) return send(res, 200, ch);
        // 04/12 (audit 2) : onglet du registre illisible = pas d'impôt calculé sur des données partielles
        if (ch.liasseBloquee) return send(res, 200, { an: ch.an, registre: ch.registre, bloque: ch.liasseBloquee, erreur: `Impôt non calculé : ${ch.liasseBloquee.join(' ; ')}` });
        // 04/12 (audit LMNP-B5) : montants saisis en euros (« 1.234,56 » compris) → centimes ; une saisie illisible est dite, jamais ignorée
        const { plus, illisibles } = (await import('./_lmnp.js')).saisiesProjection(q.get('plus'));
        return send(res, 200, { an: ch.an, registre: ch.registre, actuel: ch.fiscal, ...projeter(ch, { tmi: q.get('tmi'), plus }), saisiesIllisibles: illisibles });
      }
      if (q.get('vue') === 'chiffres') return send(res, 200, await chiffresLMNP(at, opts));
      const etat = await etatLMNP(at, opts);
      if (!etat.depuisCache) await ce.copieGardee(ce.cleCopie('lmnp', etat.an), etat); // 09/12 (D43) : gardée pour l'ouverture suivante, sous l'année lue
      return send(res, 200, etat);
    } catch (e) {
      console.warn('lmnp', e.message);
      return send(res, e.reconnect ? 503 : 500, { error: 'serveur', message: e.reconnect ? 'Accès OneDrive refusé : reconnecte Outlook dans Mon QG.' : 'OneDrive ne répond pas, réessaie dans une minute.' });
    }
  }
  // Routes réservées au workflow GitHub de Franck (jeton GitHub vérifié) : mails à préparer, puis réponses de Claude
  if (op === 'amails' || op === 'reponses') {
    if (!(await vientDeGithub(req))) return send(res, 401, { error: 'refusé' });
    try {
      const at = await jetonTri();
      if (!at) return send(res, 503, { error: 'outlook', message: 'Connexion Outlook du tri indisponible.' });
      if (op === 'amails') return send(res, 200, { mails: await mailsPourClaude(at) });
      const corps = (req.body && typeof req.body === 'object') ? req.body : {};
      return send(res, 200, { ok: true, faits: await enregistrerReponses(at, corps.reponses) });
    } catch (e) {
      console.warn(op, e.message);
      return send(res, 500, { error: 'serveur' });
    }
  }
  // Maintenance (robot GitHub de nuit) : GET = erreurs relevées dans l'appli sur les dernières heures demandées (8 jours max) ; POST = une ligne de bilan au Journal
  if (op === 'maint') {
    if (!(await vientDeGithub(req))) return send(res, 401, { error: 'refusé' });
    const ds = (process.env.NOTION_JOURNAL_ID || DEFAULT_JOURNAL).trim();
    try {
      if (req.method === 'POST') {
        const c = (req.body && typeof req.body === 'object') ? req.body : {};
        const titre = String(c.titre || '').trim().slice(0, 300);
        if (!titre) return send(res, 400, { error: 'titre' });
        await notion('pages', 'POST', { parent: { type: 'data_source_id', data_source_id: ds }, properties: {
          Titre: { title: [{ text: { content: 'Maintenance : ' + titre } }] },
          'Résumé': { rich_text: [{ text: { content: String(c.resume || '').slice(0, 1900) } }] },
          Type: { select: { name: 'Activité' } }, Quand: { date: { start: new Date().toISOString() } } } });
        return send(res, 200, { ok: true });
      }
      const h = Math.min(192, Math.max(1, Number(new URL(req.url, 'http://x').searchParams.get('heures')) || 192));
      const depuis = new Date(Date.now() - h * 3600000).toISOString();
      const d = await notion(`data_sources/${ds}/query`, 'POST', { page_size: 50,
        filter: { and: [{ property: 'Titre', title: { starts_with: 'Erreur appli' } }, { property: 'Quand', date: { on_or_after: depuis } }] },
        sorts: [{ property: 'Quand', direction: 'descending' }] });
      return send(res, 200, { erreurs: (d.results || []).map((r) => ({ quand: date(r.properties.Quand), titre: txt(r.properties.Titre), detail: txt(r.properties['Résumé']) })) });
    } catch (e) {
      console.warn('maint', e.message);
      return send(res, 500, { error: 'serveur' });
    }
  }
  // Regroupement des anciens dossiers mails (workflow GitHub lancé à la main, décision du 08/11) : GET = inventaire seul ;
  // POST { carte, supprimer } = déplace un lot de mails selon la carte, puis supprime les dossiers vides si demandé
  // Secours Gemini quand la limite Claude est atteinte (décision du 08/11) : workflows GitHub seulement
  if (op === 'secours-mails' || op === 'secours-brief') {
    if (!(await vientDeGithub(req))) return send(res, 401, { error: 'refusé' });
    try {
      if (op === 'secours-brief') return send(res, 200, await briefSecours());
      const at = await jetonTri();
      if (!at) return send(res, 503, { error: 'outlook' });
      return send(res, 200, await reponsesSecours(at));
    } catch (e) {
      console.warn(op, e.message);
      return send(res, 500, { error: 'serveur', message: e.message });
    }
  }
  if (op === 'drapeaux') {
    if (!(await vientDeGithub(req))) return send(res, 401, { error: 'refusé' });
    const v = await mailsEnCours().catch((e) => /** @type {any} */ ({ erreur: e.message }));
    return send(res, 200, v ? { nb: (v.aFaire || []).length, mails: (v.aFaire || []).map((m) => ({ de: m.de, sujet: m.sujet, resume: m.resume || '' })) } : { erreur: 'outlook' });
  }
  if (op === 'regrouper') {
    if (!(await vientDeGithub(req))) return send(res, 401, { error: 'refusé' });
    try {
      const at = await jetonTri();
      if (!at) return send(res, 503, { error: 'outlook' });
      if (req.method !== 'POST') return send(res, 200, { dossiers: (await inventaireDossiers(at)).map(({ chemin, total, nonLus, enfants, systeme }) => ({ chemin, total, nonLus, enfants, systeme })) });
      const c = (req.body && typeof req.body === 'object') ? req.body : {};
      return send(res, 200, await regrouperTout(at, { carte: c.carte || {}, supprimer: c.supprimer === true, budget: Math.min(400, Number(c.budget) || 300) }));
    } catch (e) {
      console.warn('regrouper', e.message);
      return send(res, 500, { error: 'serveur', message: e.message });
    }
  }
  // 17/11 : mémoire totale (mails, Notion, OneDrive -> base cherchable), appelée toutes les 10 min par GitHub Actions
  // 27/11 refonte : écran « Ma journée » branché sur le cœur (lecture et écriture par le point d'écriture unique)
  if (op === 'coeur') {
    if (!guard(req, res)) return;
    try {
      const { lireVue, agir } = await import('./_coeur/api.js');
      if (req.method === 'POST') {
        const corps = req.body && typeof req.body === 'object' ? req.body : JSON.parse(await new Promise((ok) => { let t = ''; req.on('data', (c) => { t += c; }); req.on('end', () => ok(t || '{}')); }));
        return send(res, 200, await agir(corps));
      }
      const q = new URL(req.url, 'http://x').searchParams;
      return send(res, 200, await lireVue(q.get('vue') || 'jour', { mois: q.get('mois'), periode: q.get('periode'), id: q.get('id'), attendre: waitUntil }));
    } catch (e) { return send(res, e.manque ? 503 : 500, { ok: false, message: e.message, ...(e.manque ? { manque: e.manque } : {}) }); } // DON1 (D3) : base illisible = message clair, jamais une liste vide
  }
  // 26/11 refonte : transfert unique Notion → cœur (Supabase). « essai=1 » montre seulement ce qui serait fait.
  if (op === 'coeur-transfert') {
    if (!guard(req, res)) return;
    try {
      const { lireNotionPourTransfert } = await import('./_coeur/notion.js');
      const { planifierTaches, planifierRelances, transferer } = await import('./_coeur/transfert.js');
      const { coeur } = await import('./_coeur/index.js');
      const { synchroniser } = await import('./_coeur/transfert.js');
      const donnees = await lireNotionPourTransfert();
      if (/[?&]essai=1/.test(req.url || '')) {
        const p = planifierTaches(donnees.items);
        return send(res, 200, { essai: true, taches: p.taches.map((t) => `${t.date || 'Un jour'} · ${t.titre}`), rendezVous: p.rendezVous.map((r) => `${r.debut.slice(0, 16)} · ${r.titre} (${r.type})`), ignores: p.ignores.length, relances: planifierRelances(donnees.relances).map((r) => `${r.prochaine || '-'} · ${r.objet}`) });
      }
      return send(res, 200, await synchroniser(coeur({ qui: 'transfert' }), donnees));
    } catch (e) { return send(res, 500, { ok: false, message: e.message }); }
  }
  if (op === 'memoire') {
    if (!(await vientDeGithub(req))) return send(res, 401, { error: 'refusé' });
    try { return send(res, 200, await synchroniser({ budgetMs: 38000 }) /* 26/11 : 50 s + dernier paquet de mails dépassait les 60 s de Vercel */); }
    catch (e) { console.warn('mémoire', e.message); return send(res, 500, { ok: false, message: e.message }); }
  }
  // 04/12 : fermeture automatique des attentes (api/_fermeture.js), juste après chaque mise à jour de la mémoire (robot GitHub, toutes les heures)
  if (op === 'attentes') {
    if (!(await vientDeGithub(req))) return send(res, 401, { error: 'refusé' });
    try { const { passerAttentes } = await import('./_fermeture.js'); return send(res, 200, await passerAttentes({ max: 12, journal: true, budgetMs: 45000, revue: new URL(req.url, 'http://x').searchParams.get('mode') === 'revue' /* REL4 */ })); }
    catch (e) { console.warn('attentes réglées', e.message); return send(res, 500, { ok: false, message: e.message }); }
  }
  if (op === 'a-toi') return (await import('./_a_toi_op.js')).opAToi(req, res); // D225 (15/12) : « À toi de faire », seul canal vers l'utilisateur
  if (op === 'push') return (await import('./_push.js')).opPush(req, res); // point 34 (07/12) : résumé du jour sur le téléphone
  if (op === 'sites') return (await import('./_sites.js')).traiterSites(req, res, { guard, send, vientDeGithub, jetonServeur }); // 06/12 (COL14, V7) : tableau des sites, onglet « Ce qu'on va chercher », extraction Word
  if (['feux', 'feuille', 'signer', 'saisie', 'deficits', 'archives', 'planb', 'suivi'].includes(op)) return (await import('./_ops_compta.js')).traiter(op, req, res); // 05/12 (SUI4, FC1, SUI1) feux, feuille, « Je signe », avancement ; 06/12 (FC3, P7, P9, FC4) saisie relue, déficits, archives, plan B (api/_ops_compta.js)
  if (op === 'garde') { // 04/12 : sauvegarde de la base et alerte robot (api/_garde.js), seulement pour les robots GitHub
    if (!(await vientDeGithub(req))) return send(res, 401, { error: 'refusé' });
    const g = await import('./_garde.js'), u = new URL(req.url, 'http://x').searchParams; try { return send(res, 200, u.get('quoi') === 'sauvegarde-faite' ? await g.sauvegardeFaite() : u.get('quoi') === 'mails-controle' ? await (await import('./_mails_controle.js')).mailsControle(u) : u.get('quoi') === 'mails-retrait' ? await (await import('./_mails_retrait.js')).mailsRetrait(u, req) : u.get('quoi') === 'migration-elements' ? await (await import('./_coeur/ecrire2.js')).migrationServeur({ mode: u.get('mode') || 'essai', porte: async () => (await import('./_porte.js')).porteEcriture() }) : u.get('quoi') === 'bilan-nuit' ? await (await import('./_bilan_nuit.js')).bilanNuit() : u.get('quoi') === 'chiffres-prets' ? await (await import('./_chiffres_prets.js')).preparerServeur(u.get('s'), u.get('an')) : u.get('quoi') === 'mesures' ? await (await import('./_mesures.js')).mesuresServeur() :u.get('quoi') === 'alerte' ? await g.alerte({ robot: u.get('robot'), lien: u.get('lien') }) : u.get('quoi') === 'retabli' ? await g.retabli({ robot: u.get('robot') }) : u.get('quoi') === 'controle' ? await g.controle({ partie: Number(u.get('partie')) || 0 }) : u.get('quoi') === 'papiers' ? await g.papiers({ annee: u.get('an') }) : u.get('quoi') === 'boite' ? await g.boiteNuit({ societe: u.get('societe'), annee: u.get('an') }) : u.get('quoi') === 'controle-du-controle' ? await (await import('./_controle_controle.js')).controleDuControleServeur() : u.get('quoi') === 'imap' ? await (await import('./_compta_imap.js')).imapNuit() : u.get('quoi') === 'cibler' ? await (await import('./_compta_cibler.js')).ciblerNuit() : u.get('quoi') === 'robots-pc' ? await (await import('./_robots_pc.js')).robotsPcServeur() : u.get('quoi') === 'seance' ? await (await import('./_seance_code.js')).seanceNuit() : u.get('quoi') === 'rib' ? await (await import('./_moyen_paiement.js')).ribServeur() : u.get('quoi') === 'schema' ? await g.schemaEnLigne() : u.get('quoi') === 'definitions' ? await g.definitionsEnLigne() : u.get('quoi') === 'export' ? await g.pageExport(u.get('table'), u.get('apres') || '') : u.get('quoi') === 'compte' ? await g.compteTable(String(u.get('table'))) : u.get('quoi') === 'signaler' ? await g.signaler({ sujet: u.get('sujet'), detail: u.get('detail') }) : await g.pageSauvegarde(String(u.get('table')), u.get('apres') || '')); } catch (e) { return send(res, 500, { ok: false, message: e.message }); }
  }
  if (op === 'tri') return (await import('./_tri_route.js')).opTri(req, res); // D7 (22/12) : session connectée ou robot GitHub ; horaires : api/tri-horloge.js
  if (!guard(req, res)) return;
  // 03/12 (Franck) : entretien de la liste lancé à la main (sans attendre la nuit) : doublons, petits dossiers, rattachement
  if (op === 'entretien') {
    // la réponse part tout de suite ; le travail continue derrière (au plus 60 s, le reste se fait la nuit)
    const { entretienListe } = await import('./_tri.js');
    waitUntil(entretienListe({ max: 15 }).then((b) => console.log('entretien :', JSON.stringify(b))).catch((e) => console.warn('entretien', e.message)));
    return send(res, 200, { ok: true, message: 'Lancé. Dans 1 minute, ouvre Mon QG : doublons réunis, petits dossiers devenus tâches, tâches rattachées à leur dossier, et les questions s’il y a un doute.' });
  }
  // Erreur relevée dans l'appli de Franck (limitée côté appli : 5 par jour, une fois par message) -> une ligne au Journal pour la maintenance
  if (op === 'erreur' && req.method === 'POST') {
    try {
      const c = (req.body && typeof req.body === 'object') ? req.body : {};
      const msg = String(c.msg || 'inconnue').replace(/\s+/g, ' ').slice(0, 160);
      await notion('pages', 'POST', { parent: { type: 'data_source_id', data_source_id: (process.env.NOTION_JOURNAL_ID || DEFAULT_JOURNAL).trim() }, properties: {
        Titre: { title: [{ text: { content: 'Erreur appli : ' + msg } }] },
        'Résumé': { rich_text: [{ text: { content: JSON.stringify({ ou: c.ou, ecran: c.ecran, v: c.v, pile: String(c.pile || '').slice(0, 1200) }).slice(0, 1900) } }] },
        Type: { select: { name: 'Activité' } }, Quand: { date: { start: new Date().toISOString() } } } });
    } catch (e) { console.warn('erreur appli', e.message); }
    return send(res, 200, { ok: true });
  }
  // Carte mail réglée ou « jamais » sur l'accueil : drapeau « terminé » dans Outlook (le mail ne revient plus, rien supprimé)
  // 10/11 : liste « À lire » — « vu » = marqué lu (il partira se ranger la nuit), « drapeau » = monte dans les mails à traiter
  // et l'expéditeur est appris comme important pour le tri
  if ((op === 'mailvu' || op === 'maildrapeau') && req.method === 'POST') {
    const c = (req.body && typeof req.body === 'object') ? req.body : {};
    const id = String(c.id || '');
    if (!id || id.length > 300) return send(res, 400, { error: 'input' });
    try {
      const at = await jetonTri();
      if (!at) return send(res, 503, { error: 'outlook', message: 'Connexion Outlook indisponible.' });
      // 16/11 22 h 30 : « vu » = notification effacée (catégorie « Vu Mon QG » + lu) ; le mail reste là où il est rangé
      if (op === 'mailvu') await effacerNotif(at, id);
      else {
        const r = await fetch('https://graph.microsoft.com/v1.0/me/messages/' + encodeURIComponent(id), { method: 'PATCH', headers: { Authorization: `Bearer ${at}`, 'Content-Type': 'application/json', Prefer: 'IdType="ImmutableId"' }, body: JSON.stringify({ flag: { flagStatus: 'flagged' } }) });
        if (!r.ok) return send(res, 502, { error: 'outlook', message: 'Outlook ' + r.status });
      }
      if (op === 'maildrapeau' && c.adresse) waitUntil(apprendreImportant(c.adresse, c.sujet).catch((e) => console.warn('apprendre', e.message)));
      return send(res, 200, { ok: true });
    } catch (e) { return send(res, 502, { error: 'outlook', message: e.message }); }
  }
  // 16/11 (flux Mails, étape 1) : « Retirer » = la ligne sort de la liste, le mail reste dans la boîte ;
  // « Plus tard » = le mail devient une tâche et reste dans la boîte jusqu'à ce que la tâche soit cochée. Rien supprimé.
  if ((op === 'mailretire' || op === 'mailgarde') && req.method === 'POST') {
    const c = (req.body && typeof req.body === 'object') ? req.body : {};
    const id = String(c.id || ''), tache = String(c.tache || '');
    if (!id || id.length > 300 || (tache && !/^[0-9a-f-]{32,36}$/i.test(tache))) return send(res, 400, { error: 'input' });
    try {
      const at = await jetonTri();
      if (!at) return send(res, 503, { error: 'outlook', message: 'Connexion Outlook indisponible.' });
      if (op === 'mailretire') await retirerMail(at, id); else await garderMail(at, id, tache || null);
      return send(res, 200, { ok: true });
    } catch (e) { return send(res, 502, { error: 'outlook', message: e.message }); }
  }
  if (op === 'mailfini' && req.method === 'POST') {
    const c = (req.body && typeof req.body === 'object') ? req.body : {};
    // 05/11 : une ligne = une conversation -> tous ses mails passent en traité
    const ids = (Array.isArray(c.ids) && c.ids.length ? c.ids : [c.id]).map((x) => String(x || '')).slice(0, 20);
    if (!ids.length || ids.some((id) => !id || id.length > 300)) return send(res, 400, { error: 'input' });
    try {
      const at = await jetonTri();
      if (!at) return send(res, 503, { error: 'outlook', message: 'Connexion Outlook indisponible.' });
      const rs = await Promise.all(ids.map((id) => fetch('https://graph.microsoft.com/v1.0/me/messages/' + encodeURIComponent(id), { method: 'PATCH', headers: { Authorization: `Bearer ${at}`, 'Content-Type': 'application/json', Prefer: 'IdType="ImmutableId"' }, body: JSON.stringify({ flag: { flagStatus: 'complete' }, isRead: true }) })));
      const ko = rs.find((r) => !r.ok);
      if (ko) return send(res, 502, { error: 'outlook', message: 'Outlook ' + ko.status });
      // domino (10/11) : la ligne « Mail » du Journal de ce même mail passe « Traité » (plus de double carte)
      // 16/11 : journal de bord, une ligne par mail traité (reçu, rangé, reste à faire) — sauf si ce mail a déjà
      // sa ligne « Mail » au Journal (elle vient de passer « Traité ») : pas de doublon
      waitUntil(lignesDesMails(ids).then((faits) => (!faits.length && (c.sujet || c.de) ? noterMailTraite(c) : null)).catch((e) => console.warn('lignes mail', e.message)));
      return send(res, 200, { ok: true });
    } catch (e) { return send(res, 502, { error: 'outlook', message: e.message }); }
  }
  // 16/11 23 h 55 : lire un mail en entier dans l'appli (journal des mails) : marche même si le mail est rangé. Lecture seule.
  if (op === 'lirmail' && req.method === 'GET') {
    const id = String(new URL(req.url, 'http://x').searchParams.get('id') || '');
    if (!/^[A-Za-z0-9_=+\/-]{20,300}$/.test(id)) return send(res, 400, { error: 'input' });
    try {
      const at = await jetonTri();
      if (!at) return send(res, 503, { error: 'outlook', message: 'Connexion Outlook indisponible.' });
      const r = await graphUneFoisDePlus(() => fetch('https://graph.microsoft.com/v1.0/me/messages/' + encodeURIComponent(id) + '?$select=subject,from,receivedDateTime,body,webLink,internetMessageId,hasAttachments', { headers: { Authorization: `Bearer ${at}`, Prefer: 'IdType="ImmutableId"' } }));
      if (!r.ok) return send(res, r.status === 404 ? 404 : 502, { error: 'outlook', message: 'Outlook ' + r.status });
      const m = await r.json();
      const e = (m.from && m.from.emailAddress) || {};
      return send(res, 200, { de: e.name || e.address || '', adresse: e.address || '', sujet: m.subject || '', recu: m.receivedDateTime || '', pj: !!m.hasAttachments,
        texte: dernierMessage(sansBalises(m.body && m.body.content)).slice(0, 8000), lien: m.webLink || null, msgid: m.internetMessageId || null });
    } catch (e) { return send(res, 502, { error: 'outlook', message: e.message }); }
  }
  // 16/11 : « Ouvrir le mail » d'une tâche venue d'un mail. MAI1 (08/12) : l'appli Outlook (iPhone ms-outlook://, PC outlook:EntryID), jamais Outlook web ni l'appli Mail ; msgid = numéro <…@…> (QUE6). Lecture seule.
  if (op === 'ouvrirmail' && req.method === 'GET') {
    try {
      const r = await ouvrirMail(new URL(req.url, 'http://x').searchParams, { ua: String(req.headers['user-agent'] || ''), at: await jetonTri().catch(() => null), appel: (u, o) => graphUneFoisDePlus(() => fetch(u, o)) });
      if (!r.page) return send(res, r.statut || 400, { error: 'input' });
      res.statusCode = 200; res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.setHeader('Cache-Control', 'no-store');
      return res.end(r.page);
    } catch (e) { return send(res, 502, { error: 'outlook', message: e.message }); }
  }
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return send(res, 405, { error: 'method' });
  }
  // 05/11 (bug « 0 alors que le mail d’un contact attendait ») : Outlook est lu dès le début, en même temps que Notion,
  // avec 9 s au lieu de 4 s ; si Outlook ne répond pas, enCours = null et l'appli le dit (jamais « tout est réglé »)
  const delai = (p, ms, v) => Promise.race([p, new Promise((r) => setTimeout(() => r(v), ms))]);
  const t0 = Date.now();
  const enCoursP = delai(mailsEnCours(), 9000, null).then((v) => { if (v === null) console.warn('en cours : pas de réponse d’Outlook en', Date.now() - t0, 'ms'); return v; }).catch((e) => { console.warn('en cours :', e.message); return null; });
  const importantsP = delai(mailsImportants(), 9000, []).catch(() => []);
  // 17/11 : dernier point de chaque fil de carte (bouton Claude = la discussion reprend où elle s'était arrêtée)
  const filsP = memoireActive() ? delai(filsCartes(), 4000, {}).catch(() => ({})) : Promise.resolve({});
  const ds = (process.env.NOTION_JOURNAL_ID || DEFAULT_JOURNAL).trim();
  const now = new Date();
  const today = dayParis(now);
  const since = dayParis(new Date(now.getTime() - 8 * 86400000));
  const is = (type) => ({ property: 'Type', select: { equals: type } });
  // les relances sont lues en même temps ; si la base ne répond pas, le reste de l'accueil s'affiche quand même
  const relP = openRelances().then((all) => {
    const dues = all.filter((r) => r.prochaine_relance && r.prochaine_relance.slice(0, 10) <= today);
    return {
      dues: dues.slice(0, 8).map((r) => ({ id: r.id, dossier: r.dossier, contact: r.contact, canal: r.canal, statut: r.statut,
        envoye_le: r.envoye_le, prochaine_relance: r.prochaine_relance, nombre_relances: r.nombre_relances, projet: r.projet, lien: r.lien, lienQG: r.lienQG })),
      nb_dues: dues.length,
      attente: all.length - dues.length,
      // J'attends (V2) : tout ce qu'on doit à Franck, le plus ancien en haut
      toutes: all.slice().sort((a, b) => String(a.envoye_le || '9').localeCompare(String(b.envoye_le || '9'))).slice(0, 60)
        .map((r) => ({ id: r.id, dossier: r.dossier, contact: r.contact, statut: r.statut, envoye_le: r.envoye_le, prochaine_relance: r.prochaine_relance, nombre_relances: r.nombre_relances, projet: r.projet, lien: r.lien, lienQG: r.lienQG }))
    };
  }).catch(() => null);
  try {
    const d = await notion(`data_sources/${ds}/query`, 'POST', {
      page_size: 100,
      sorts: [{ property: 'Quand', direction: 'descending' }],
      filter: {
        or: [
          { and: [is('Mail'), { property: 'Statut', select: { equals: 'À valider' } }] },
          { and: [is('Coach'), { property: 'Statut', select: { equals: 'À valider' } }] },
          is('Tâche auto'),
          { and: [is('Objectif'), { property: 'Statut', select: { equals: 'En cours' } }] },
          { and: [is('Bilan'), { property: 'Quand', date: { on_or_after: since } }] },
          { and: [is('Activité'), { property: 'Quand', date: { on_or_after: since } }] }
        ]
      }
    });
    const rows = (d.results || []).map((r) => Object.assign(r.properties || {}, { __id: r.id }));
    const pjParMail = {}, pjChemins = [];
    const home = { maj: rows.length ? true : null, mails: { liste: /** @type {any[]} */ ([]) }, coach: /** @type {any[]} */ ([]), activite: /** @type {any[]} */ ([]), routines: {}, bilan: {}, objectif: {} };
    for (const p of rows) {
      const type = sel(p.Type);
      const quand = date(p.Quand);
      if (type === 'Mail' && home.mails.liste.length < 8) {
        // « Réponse prête : … » = réponse gardée dans Mon QG (pas encore dans Outlook), ce n'est pas une question
        const q = txt(p.Question);
        const prete = /^Réponse prête/.test(q);
        home.mails.liste.push({
          rowId: p.__id, de: txt(p.De), heure: hourParis(quand), sujet: txt(p.Titre), question: prete ? null : (q || null), prete,
          etiquettes: txt(p['Étiquettes']).split(',').map((s) => s.trim()).filter(Boolean),
          brouillon: (p.Brouillon && p.Brouillon.url) || null
        });
      } else if (type === 'Coach') {
        // question ou anticipation du coach, posée à Franck (Oui / Non) ; la plus ancienne d'abord
        home.coach.unshift({ rowId: p.__id, texte: txt(p.Titre), detail: txt(p['Résumé']) || null, quand, dossier: /^dossier:/.test(txt(p.Question)) });
      } else if (type === 'Activité') {
        home.activite.push({ quand, texte: txt(p.Titre) });
        if (/^Pièces jointes enregistrées/.test(txt(p.Titre))) { texteVersLiens(txt(p.Question), pjParMail); pjChemins.push(...txt(p['Résumé']).split('\n').map((l) => l.replace(/^•\s*/, '').trim()).filter(Boolean)); }
      } else if (type === 'Tâche auto') {
        const nom = txt(p.Titre);
        if (nom && !home.routines[nom]) home.routines[nom] = { rowId: p.__id, dernier: quand, ok: sel(p.Statut) !== 'Raté', masquee: sel(p.Statut) === 'Masquée', resume: txt(p['Résumé']), prochain: date(p.Prochain) };
      } else if (type === 'Bilan' && !home.bilan.pour_aujourdhui && quand && quand.slice(0, 10) <= today) {
        // le bilan d'hier soir s'affiche aujourd'hui (Quand = jour d'affichage)
        if (quand.slice(0, 10) === today) home.bilan = { pour_aujourdhui: txt(p.Titre), reponse: txt(p['Résumé']), affilee: num(p['Série']) };
      } else if (type === 'Objectif') {
        const o = { id: p.__id, titre: txt(p.Titre), etape: num(p['Étape']), tour: num(p.Tour), note: txt(p['Résumé']), quand };
        if (!home.objectif.titre) home.objectif = o;
        (home.objectifs = home.objectifs || []).push(o);
      }
    }
    // mails déjà répondus par Franck ailleurs (Outlook, iPhone) : retirés tout de suite, au plus 9 s d'attente
    if (home.mails.liste.length) {
      const ids = {};
      const faits = await Promise.race([dejaRepondus(home.mails.liste.map((m) => m.rowId), ids), new Promise((r) => setTimeout(() => r([]), 9000))]);
      if (faits.length) home.mails.liste = home.mails.liste.filter((m) => !faits.includes(m.rowId));
      for (const m of home.mails.liste) if (ids[m.rowId]) m.msgid = ids[m.rowId]; // ouvre ce mail précis dans Mail
    }
    home.relances = await relP;
    // tous les mails en cours, lus en direct dans Outlook (null = Outlook pas joint : l'appli le dit au lieu d'afficher 0)
    const ec = await enCoursP;
    home.enCours = ec ? ec.aFaire : null;
    home.mailsInfo = ec ? ec.info : [];
    home.aLire = ec ? ec.aLire || [] : null; // null = Outlook pas joint
    // 16/11 23 h (demande de Franck) : chaque ligne du journal des mails dit ce que Claude en a fait
    if (home.aLire) home.aLire = home.aLire.map((m) => { const fait = ceQuiAEteFait(m, pjParMail, pjChemins); return { ...m, fait, doute: douteFacture(m, fait) }; });
    home.mailsTraitesAuj = ec ? ec.traitesAuj || 0 : 0; // 06/11 : comptés « réglés » dans la jauge
    if (Array.isArray(home.enCours)) home.enCoursLu = new Date().toISOString(); // « Outlook vérifié il y a X min »
    // 04/11 : mails importants pas encore traités (bande du coach) = vrai document joint, encore dans la Réception, 7 derniers jours
    home.importants = await importantsP;
    home.fils = await filsP;
    return send(res, 200, { home });
  } catch (e) {
    return send(res, 502, { error: 'notion', message: notionErrorMessage(e) });
  }
}
