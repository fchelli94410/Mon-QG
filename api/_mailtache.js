// 16/11 (flux Mails, étape 1 ; 22 h 15 : la boîte de réception se range vite, l'appli garde la liste)
// - « Plus tard » (glissé à gauche) : le mail devient une tâche (drapeau + catégorie « Tâche Mon QG ») ;
//   l'id du mail est noté dans la colonne « Id Outlook » de la tâche ; cocher la tâche dans l'appli passe le mail « terminé ».
// - « Retirer » : la ligne sort de la liste Mails ; le mail reste rangé dans Outlook. Rien n'est jamais supprimé.
import { notion, withRetry } from './_lib.js';
import { sansNotion, lectureCoeur } from './_coeur/copieNotion.js'; // RET3 (G54, C91) : copie Notion coupée = tâches des mails dans le cœur seul
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { ajouterJours, ecartJours } from './_coeur/dates.js';

// 16/11 23 h : clé courte d'un mail (12 caractères) pour relier « pièce jointe rangée » (Journal) et la ligne du journal des mails
export const cleCourte = (id) => crypto.createHash('sha1').update(String(id || '')).digest('hex').slice(0, 12);
// « Question » de la ligne Journal « Pièces jointes enregistrées » : une ligne « clé|chemin » par fichier
export const liensVersTexte = (liens) => (liens || []).map((l) => cleCourte(l.mid) + '|' + l.chemin).join('\n').slice(0, 1990);
export function texteVersLiens(t, carte = {}) {
  for (const l of String(t || '').split('\n')) { const k = l.indexOf('|'); if (k === 12) { const c = l.slice(0, 12); if (!carte[c]) carte[c] = l.slice(13); } }
  return carte;
}

export const CAT_TACHE = 'Tâche Mon QG';
export const CAT_RETIRE = 'Retiré Mon QG'; // plus posée depuis le 16/11 22 h 15 ; retirée des mails qui deviennent une tâche
const G = 'https://graph.microsoft.com/v1.0/me/messages/';
const MARQUE_ID = /^[A-Za-z0-9_=+\/-]{20,}$/; // id Outlook (jamais un texte libre)

const entetes = (at) => ({ Authorization: `Bearer ${at}`, 'Content-Type': 'application/json', Prefer: 'IdType="ImmutableId"' });

// catégories actuelles du mail + celle à ajouter (Outlook remplace toute la liste à chaque écriture)
export function avecCategorie(actuelles, cat, sans = []) {
  const l = (actuelles || []).filter((c) => c !== cat && !sans.includes(c));
  return [...l, cat];
}

async function categories(at, id) {
  const r = await fetch(G + encodeURIComponent(id) + '?$select=categories', { headers: entetes(at) });
  if (!r.ok) throw new Error('Outlook ' + r.status);
  return (await r.json()).categories || [];
}

async function patch(at, id, corps) {
  const r = await fetch(G + encodeURIComponent(id), { method: 'PATCH', headers: entetes(at), body: JSON.stringify(corps) });
  if (!r.ok) throw new Error('Outlook ' + r.status);
}

// 16/11 22 h 30 : notification « Infos mails » effacée par Franck = catégorie « Vu Mon QG » + lu ; le mail reste là où il est rangé
export const CAT_VU = 'Vu Mon QG';
export async function effacerNotif(at, id) {
  const cats = await categories(at, id);
  await patch(at, id, { isRead: true, categories: avecCategorie(cats, CAT_VU) });
}

// ---------- 16/11 23 h (décision de Franck) : un mail n'est jamais une action ; mail à traiter = TÂCHE ----------
// Le tri crée la tâche (titre = l'action à faire, colonne « Id Outlook » = le mail) ; le mail garde son drapeau
// (il reste dans la boîte de réception). La tâche se coche toute seule quand Franck a répondu (Envoyés) ou a mis
// le drapeau « terminé » dans Outlook ; le mail passe alors « terminé » et part se ranger.
const dayParis = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const liste = () => (process.env.NOTION_DATA_SOURCE_ID || '53bab60e-ece1-4f9e-b5fd-c5f0b4957d0f').trim();
const txtProp = (p) => ((p && (p.title || p.rich_text)) || []).map((t) => t.plain_text || (t.text && t.text.content) || '').join('').trim();
const TITRE_MAX = 120;
export function titreTacheMail(action, de, sujet, max = TITRE_MAX) {
  const qui = String(de || '').replace(/<.*$/, '').replace(/["']/g, '').trim().split(/\s+/).slice(0, 2).join(' ').slice(0, 40);
  const quoi = String(action || '').trim() || ('Traiter le mail « ' + String(sujet || '').replace(/^\s*((re|tr|fw|fwd)\s*:\s*)+/i, '').trim() + ' »');
  // C150 (15/12, ECR9 : un titre ne se coupe jamais en plein mot) : limite du cœur (120, avant : 68) ; objet trop long = coupé entre deux mots, « … »
  const suite = qui && !quoi.toLowerCase().includes(qui.toLowerCase().split(' ')[0]) ? ' (' + qui + ')' : '';
  const net = quoi.replace(/[.\s]+$/, ''), place = max - suite.length, ferme = / »$/.test(net) ? ' »' : '';
  if (net.length <= place) return net + suite;
  const brut = net.slice(0, place - 1 - ferme.length), mot = brut.replace(/\s+\S*$/, '');
  return (mot.length > 40 ? mot : brut).replace(/[\s,;:(«-]+$/, '') + '…' + ferme + suite;
}
// 26/11 (Franck : « 5 ou 6 retours Amazon, c'est très lourd ») : les mails d'une même adresse AUTOMATIQUE
// (retour@amazon.fr, no-reply…) ne font qu'UNE tâche : le 2e mail s'ajoute à la tâche ouverte (titre « Déposer les 3 retours
// Amazon »), son id va à la ligne suivante de la colonne « Id Outlook » (la 1re ligne reste le mail principal).
const ADR_AUTO = /^(no-?reply|noreply|ne-?pas-?repondre|donotreply|do-not-reply|retours?|returns?|notifications?|notify|alertes?|info|infos|service|commande|commandes|orders?|shipment|expedition|livraison|auto|automated|mailer|support)([._+-]|@)/i;
export const adresseAuto = (a) => ADR_AUTO.test(String(a || '').trim());
// TAC1 (08/12/2026, spec technique § 6) : une tâche ne naît d'un mail que s'il vient d'une vraie personne : ni adresse
// « noreply / no-reply / notification… », ni envoi en masse (lien de désabonnement, Precedence bulk), ni robot connu
// (config/organisation.json › expediteursRobots : adresses entières ou « @domaine »). Un drapeau posé à la main ne passe pas ici.
const ADR_MACHINE = /^(no[-_]?reply|ne[-_]?pas[-_]?repondre|do[-_]?not[-_]?reply|notifications?|notify|alertes?|alerts?|mailer-daemon|postmaster|newsletters?|bounces?)([._+-][^@]*)?@/i;
// 08/12 : appel écrit comme api/_config.js (req('../config/…json')) : sous la forme createRequire(…)('…') en une ligne,
// Vercel n'embarquait pas le fichier (production en panne : « Cannot find module '../config/organisation.json' »).
const req = createRequire(import.meta.url);
const ROBOTS_CONNUS = (req('../config/organisation.json').expediteursRobots || []).map((x) => String(x).trim().toLowerCase()).filter(Boolean);
/** @param {any} m mail Outlook @param {{ masse?: Set<string>, robots?: string[] }} [o] */
export function expediteurPersonne(m, { masse = new Set(), robots = ROBOTS_CONNUS } = {}) {
  const a = String((((m || {}).from || {}).emailAddress || {}).address || '').trim().toLowerCase();
  if (!a || ADR_MACHINE.test(a)) return false;
  if (masse.has(m.id) || (m.internetMessageHeaders || []).some((h) => /^list-unsubscribe$/i.test(h.name) || (/^precedence$/i.test(h.name) && /bulk|list|junk/i.test(h.value)))) return false;
  return !robots.some((r) => (r.startsWith('@') ? a.endsWith(r) : a === r));
}
export const idsOutlook = (t) => String(t || '').split(/\s+/).filter((x) => MARQUE_ID.test(x));
const marque = (de) => { const d = String(de.address || '').split('@')[1] || ''; const n = (d.split('.').slice(-2, -1)[0] || de.name || '').replace(/^./, (c) => c.toUpperCase()); return n || 'ce site'; };
export function titreGroupe(n, de, sujets) {
  const m = marque(de);
  if (/retour|return/i.test((de.address || '') + ' ' + sujets.join(' '))) return `Déposer les ${n} retours ${m}`.slice(0, 68);
  return `Traiter les ${n} mails de ${m}`.slice(0, 68);
}
// 03/12 phase 2 : la tâche du mail naît dans le cœur (clé unique = le mail : jamais deux tâches pour un mail, même si deux
// tris tournent en même temps) ; la fiche Notion n'est qu'une copie, faite seulement quand le cœur a vraiment créé ou groupé.
// 03/12 (décision de Franck) : date limite écrite dans le mail (limite = AAAA-MM-JJ lue par le tri, sinon null).
// - à plus de 7 jours : une ÉCHÉANCE (date butoir = la limite) + la tâche datée 7 jours avant ;
// - à 7 jours ou moins : la tâche datée la veille (jamais avant aujourd'hui) ;
// - pas de date claire : la tâche du jour, comme avant.
export function planDuMail(limite, auj = dayParis(new Date())) {
  const l = /^\d{4}-\d{2}-\d{2}$/.test(String(limite || '')) ? String(limite) : null;
  if (!l || l < auj || ecartJours(auj, l) > 400) return { date: auj, echeance: null };
  if (ecartJours(auj, l) > 7) return { date: ajouterJours(l, -7), echeance: l };
  const veille = ajouterJours(l, -1);
  return { date: veille < auj ? auj : veille, echeance: null };
}

/** Lien, adresse ou numéro de compte : jamais repris d'un mail dans un titre ou une explication. */
export const SUSPECT = /https?:|www\.|@|\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,}/i;
/** C153 : l'explication de l'IA, sur une ligne, sans « · » (séparateur du détail). @param {any} p */
export const pourquoiNet = (p) => {
  const s = String(p || '').replace(/[·\s]+/g, ' ').trim();
  if (!s || SUSPECT.test(s)) return ''; // mail piégé : jamais une adresse, un lien ni un compte présentés comme l'explication de l'appli
  return ' · Pourquoi : ' + (s.length > 200 ? s.slice(0, 199).replace(/\s+\S*$/, '') + '…' : s);
};
/** Nom de l'expéditeur écrit dans un détail : il est choisi par l'expéditeur, donc nettoyé comme l'objet. */
const nomNet = (/** @type {any} */ s) => String(s || '').replace(/[·«»<>\s]+/g, ' ').trim().slice(0, 80);
/** Objet du mail écrit dans un détail : sans les signes qui séparent les parties du détail (« · », guillemets). */
const objetNet = (/** @type {any} */ s) => String(s || '').replace(/[·«»\s]+/g, ' ').trim().slice(0, 90);
/** @param {any} m @param {string} action @param {string | null} [limite] @param {any} [pourquoi] */
export async function tacheDuMail(m, action, limite = null, pourquoi = '') {
  const QG = await import('./_coeur/claude.js');
  const de = ((m.from || {}).emailAddress || {});
  const auto = adresseAuto(de.address);
  const plan = auto ? { date: dayParis(new Date()), echeance: null } : planDuMail(limite);
  if (!QG.actif()) return copieNotionDuMail(m, action, plan.date);
  const ligne = '« ' + objetNet(m.subject) + ' »';
  const titre = titreTacheMail(action, de.name || de.address, m.subject);
  const limiteTxt = plan.echeance || (limite && plan.date !== dayParis(new Date()) ? limite : null);
  const r = await QG.k().creerTache({
    titre,
    detail: ('Mail de ' + nomNet(de.name) + ' <' + String(de.address || '').toLowerCase() + '> : ' + ligne + (limiteTxt ? ' · date limite le ' + limiteTxt.slice(8, 10) + '/' + limiteTxt.slice(5, 7) : '') + pourquoiNet(pourquoi)).slice(0, 400),
    date: plan.date, source_id: 'outlook:' + m.id, mail_lien: m.webLink || null,
    ...(auto ? { groupe: 'auto:' + String(de.address).toLowerCase(), titre_groupe: (n) => titreGroupe(n, de, [ligne]) } : {}),
    source: 'tri', forcer: true
  });
  // MAI4 (M-1) : tâche déjà là (ex. « à vérifier » relu plus tard par l'IA) : l'échéance est quand même créée, une seule fois
  // (source_id « echeance:outlook:<id> » : un 2e appel retrouve la même relance)
  let echeance = null;
  if (plan.echeance) {
    const e = await QG.k().creerRelance({ genre: 'echeance', objet: titre, contact: de.name || de.address || null, prochaine: plan.echeance,
      source_id: 'echeance:outlook:' + m.id, mail_lien: m.webLink || null, source: 'tri', forcer: true }).catch((er) => { console.warn('échéance du mail', er.message); return null; });
    echeance = e && e.relance ? e.relance.id : null;
  }
  // relecture C112 (M3) : titre identique à une AUTRE tâche ouverte (clé unique) : la base renvoie l'autre tâche ; ce mail
  // aurait perdu la sienne. Nouvelle tâche, titre complété par le jour du mail (jamais de mail sans tâche).
  if (r.tache && r.raison !== 'groupe' && r.raison !== 'meme_source' && r.tache.source_id !== 'outlook:' + m.id) {
    const jour = String(m.receivedDateTime || new Date().toISOString()).slice(0, 10);
    const duJour = ' (mail du ' + jour.slice(8, 10) + '/' + jour.slice(5, 7) + ')'; // C150 : sa place est réservée, jamais coupée
    const r2 = await QG.k().creerTache({ titre: titreTacheMail(action, de.name || de.address, m.subject, TITRE_MAX - duJour.length) + duJour, detail: ('Mail de ' + nomNet(de.name) + ' <' + String(de.address || '').toLowerCase() + '> : ' + ligne + pourquoiNet(pourquoi)).slice(0, 400),
      date: plan.date, source_id: 'outlook:' + m.id, mail_lien: m.webLink || null, source: 'tri', forcer: true });
    if (r2.tache && r2.tache.source_id === 'outlook:' + m.id) return { id: r2.tache.id, titre_distinct: true, ...(echeance ? { echeance } : {}) };
    throw new Error('tâche du mail non créée (titre déjà pris)');
  }
  if (r.raison === 'meme_source') await preciser(QG.k(), r.tache, action ? titre : '', pourquoiNet(pourquoi), m.receivedDateTime).catch((e) => console.warn('titre du mail', e.message));
  if (r.raison === 'meme_source') return { deja: true, id: r.tache.id, ...(echeance ? { echeance } : {}) };
  const copie = sansNotion() ? null : await copieNotionDuMail(m, action, plan.date).catch((e) => { console.warn('copie Notion du mail', e.message); return null; });
  if (copie && copie.id && r.action === 'cree') await QG.lierNotion('qg_taches', r.tache.id, copie.id);
  return { id: r.tache.id, ...(r.raison === 'groupe' ? { groupe: r.tache.nb_groupe } : {}), ...(echeance ? { echeance } : {}) };
}

/** C153 : mail d'abord « à vérifier » (titre « Traiter le mail… »), compris plus tard : la tâche reçoit l'action et l'explication.
 *  Un titre déjà corrigé n'est jamais touché. La tâche est relue juste avant d'écrire (une note ajoutée pendant la lecture du mail
 *  n'est jamais perdue) et son détail n'est jamais raccourci. Rend true si la carte a son explication.
 *  @param {any} k @param {any} vieille @param {string} titre @param {string} pourquoi @param {string} [recu] date du mail */
export async function preciser(k, vieille, titre, pourquoi, recu = '') {
  const ouvertes = await k.base.lire('qg_taches', { statut: 'ouverte' }), t = ouvertes.find((/** @type {any} */ x) => vieille && x.id === vieille.id);
  if (!t) return false;
  const detail = String(t.detail || '');
  let dite = / · Pourquoi : /.test(detail);
  if (pourquoi && !dite && (detail + pourquoi).length <= 1000) { await k.base.modifier('qg_taches', t.id, { detail: detail + pourquoi }, t.version); dite = true; }
  if (!titre || !/^(Traiter le mail « |Mail pas lu par l’IA)/.test(t.titre) || titre === t.titre) return dite;
  // même titre qu'une autre tâche ouverte : le jour du mail est ajouté (C112 M3 : jamais deux mails réunis sous un seul titre)
  if (ouvertes.some((/** @type {any} */ x) => x.id !== t.id && x.titre === titre)) { const j = String(recu || t.cree_le || t.date || '').slice(0, 10), duJour = ' (mail du ' + j.slice(8, 10) + '/' + j.slice(5, 7) + ')'; titre = titre.slice(0, TITRE_MAX - duJour.length) + duJour; }
  const r = await k.renommerTache(t.id, titre);
  await (await import('./_coeur/miroir.js')).copierTache(r && r.tache, 'renommee', { dominos: false }).catch(() => {});
  return dite;
}

async function copieNotionDuMail(m, action, date = /** @type {string | null} */ (null)) {
  const ds = liste();
  const deja = await withRetry(() => notion(`data_sources/${ds}/query`, 'POST', { page_size: 1, filter: { and: [{ property: 'Id Outlook', rich_text: { contains: String(m.id).slice(0, 1900) } }, { property: 'Archivé', checkbox: { equals: false } }] } })).catch(() => ({ results: [] }));
  if ((deja.results || []).length) return { deja: true, id: deja.results[0].id };
  const de = ((m.from || {}).emailAddress || {});
  const ligne = '« ' + String(m.subject || '').slice(0, 90) + ' »';
  if (adresseAuto(de.address)) {
    const meme = await withRetry(() => notion(`data_sources/${ds}/query`, 'POST', { page_size: 1, filter: { and: [{ property: 'Détail', rich_text: { contains: '<' + String(de.address).toLowerCase() + '>' } }, { property: 'Id Outlook', rich_text: { is_not_empty: true } }, { property: 'Archivé', checkbox: { equals: false } }] } })).catch(() => ({ results: [] }));
    const t = (meme.results || [])[0];
    if (t) {
      const ids = idsOutlook(txtProp(t.properties['Id Outlook']));
      const detail = txtProp(t.properties['Détail']);
      const sujets = [...detail.matchAll(/«[^»]*»/g)].map((x) => x[0]).concat(ligne);
      const tous = [...ids, String(m.id)];
      const props = {
        'Élément': { title: [{ text: { content: titreGroupe(tous.length, de, sujets) } }] },
        'Id Outlook': { rich_text: [{ text: { content: tous.join('\n').slice(0, 1990) } }] },
        'Détail': { rich_text: [{ text: { content: (detail + '\n' + ligne).slice(0, 1990) } }] }
      };
      await withRetry(() => notion('pages/' + t.id, 'PATCH', { properties: props }));
      return { id: t.id, groupe: tous.length };
    }
  }
  const props = {
    'Élément': { title: [{ text: { content: titreTacheMail(action, de.name || de.address, m.subject) } }] },
    Type: { select: { name: 'Tâche' } },
    Date: { date: { start: date || dayParis(new Date()) } },
    'Id Outlook': { rich_text: [{ text: { content: String(m.id).slice(0, 1900) } }] },
    'Détail': { rich_text: [{ text: { content: ('Mail de ' + nomNet(de.name) + ' <' + String(de.address || '').toLowerCase() + '> : ' + ligne).slice(0, 400) } }] }
  };
  const page = await withRetry(() => notion('pages', 'POST', { parent: { type: 'data_source_id', data_source_id: ds }, properties: props }));
  return { id: page.id };
}
// 28/11 : identifiants des mails qui ont une tâche ouverte dans Mon QG (colonne « Id Outlook »)
// 04/12 : lus d'abord dans le cœur (tâches ouvertes nées d'un mail : source « outlook:<id> ») ; la colonne Notion complète
// tant que la copie existe (mails ajoutés à une tâche groupée) ; Notion en panne = le cœur suffit.
export async function mailsAvecTache() {
  const out = new Set();
  const QG = await import('./_coeur/claude.js');
  if (QG.actif()) {
    for (const t of await QG.k().base.lire('qg_taches', { statut: 'ouverte' })) if (String(t.source_id || '').startsWith('outlook:')) out.add(t.source_id.slice(8));
    if (!lectureCoeur()) await mailsAvecTacheNotion(out).catch((e) => console.warn('mails avec tâche (copie Notion)', e.message)); // RET3 : cœur seul
    return out;
  }
  return mailsAvecTacheNotion(out);
}
async function mailsAvecTacheNotion(out) {
  const ds = liste();
  let curseur;
  for (let i = 0; i < 3; i++) {
    const d = await withRetry(() => notion(`data_sources/${ds}/query`, 'POST', { page_size: 100, ...(curseur ? { start_cursor: curseur } : {}), filter: { and: [{ property: 'Id Outlook', rich_text: { is_not_empty: true } }, { property: 'Archivé', checkbox: { equals: false } }] } }));
    for (const r of d.results || []) for (const id of String(txtProp(r.properties['Id Outlook'])).split(/\s+/).filter(Boolean)) out.add(id);
    if (!d.has_more) break;
    curseur = d.next_cursor;
  }
  return out;
}
// Tâches « mail » encore ouvertes : cochées si Franck a répondu dans la conversation ou a terminé le mail dans Outlook
// 03/12 phase 2 : lues et cochées d'abord dans le cœur (tâches nées d'un mail : source « outlook:<id> ») ; la copie Notion suit
async function verifierMail(at, id) {
  const G2 = 'https://graph.microsoft.com/v1.0';
  const h = { Authorization: `Bearer ${at}`, Prefer: 'IdType="ImmutableId"' };
  const r = await fetch(G2 + '/me/messages/' + encodeURIComponent(id) + '?$select=conversationId,receivedDateTime,flag', { headers: h });
  if (!r.ok) return false; // mail introuvable (supprimé) : la tâche reste, Franck décide
  const m = await r.json();
  if (m.flag && m.flag.flagStatus === 'complete') return true;
  if (!m.conversationId) return false;
  const s = await fetch(G2 + '/me/mailFolders/sentitems/messages?$top=5&$select=sentDateTime&$filter=' + encodeURIComponent(`conversationId eq '${String(m.conversationId).replace(/'/g, "''")}'`), { headers: h });
  const fini = s.ok && ((await s.json()).value || []).some((x) => x.sentDateTime > m.receivedDateTime);
  if (fini) await patch(at, id, { flag: { flagStatus: 'complete' } }).catch(() => {});
  return fini;
}
export async function cocherTachesRepondues(at, { max = 15 } = {}) {
  const QG = await import('./_coeur/claude.js');
  if (QG.actif()) {
    const ouvertes = (await QG.k().base.lire('qg_taches', { statut: 'ouverte' }))
      .filter((t) => String(t.source_id || '').startsWith('outlook:') && !t.groupe) // tâche groupée : Franck la coche lui-même
      .sort((a, b) => String(a.cree_le || '').localeCompare(String(b.cree_le || '')));
    // tour à tour : chaque passage reprend où le précédent s'est arrêté (jamais toujours les mêmes 15)
    const base = QG.k().base;
    const depart = ouvertes.length ? (((await base.etats('curseur:repondues'))[''] || {}).n || 0) % ouvertes.length : 0;
    const lot = [...ouvertes.slice(depart), ...ouvertes.slice(0, depart)].slice(0, max);
    if (ouvertes.length) await base.etatEcrire('curseur:repondues', { n: depart + lot.length });
    const faites = [];
    // C170 : mails vérifiés 3 à la fois (avant : un par un) ; les tâches sont cochées ensuite, une par une, dans le même ordre
    const { parTrois } = await import('./_tri_envois.js');
    const regles = await parTrois(lot, (t) => verifierMail(at, t.source_id.slice(8)).catch(() => false));
    for (const [i, t] of lot.entries()) {
      if (!regles[i]) continue;
      await QG.k().terminerTache(t.id, { dominos: false }); // C121 : geste de robot = aucun domino (cœur et Notion)
      if (t.notion_id && !sansNotion()) { const { modifierItem } = await import('./_cascade.js'); await modifierItem(t.notion_id, { archived: true, faitLe: dayParis(new Date()) }, { dominos: false }).catch((e) => console.warn('copie Notion tâche mail', e.message)); }
      faites.push(t.titre);
    }
    return faites;
  }
  const ds = liste();
  const d = await withRetry(() => notion(`data_sources/${ds}/query`, 'POST', { page_size: max, filter: { and: [{ property: 'Id Outlook', rich_text: { is_not_empty: true } }, { property: 'Archivé', checkbox: { equals: false } }] } }));
  const G2 = 'https://graph.microsoft.com/v1.0';
  const h = { Authorization: `Bearer ${at}`, Prefer: 'IdType="ImmutableId"' };
  const faites = [];
  for (const t of d.results || []) {
    const tousIds = idsOutlook(txtProp((t.properties || {})['Id Outlook']));
    if (tousIds.length !== 1) continue; // tâche groupée (retours Amazon…) : Franck la coche lui-même quand tout est déposé
    const id = tousIds[0];
    const r = await fetch(G2 + '/me/messages/' + encodeURIComponent(id) + '?$select=conversationId,receivedDateTime,flag', { headers: h });
    if (!r.ok) continue; // mail introuvable (supprimé) : la tâche reste, Franck décide
    const m = await r.json();
    let fini = !!(m.flag && m.flag.flagStatus === 'complete');
    if (!fini && m.conversationId) {
      const s = await fetch(G2 + '/me/mailFolders/sentitems/messages?$top=5&$select=sentDateTime&$filter=' + encodeURIComponent(`conversationId eq '${String(m.conversationId).replace(/'/g, "''")}'`), { headers: h });
      if (s.ok) fini = ((await s.json()).value || []).some((x) => x.sentDateTime > m.receivedDateTime);
      if (fini) await patch(at, id, { flag: { flagStatus: 'complete' } }).catch(() => {});
    }
    if (!fini) continue;
    const { modifierItem } = await import('./_cascade.js');
    await modifierItem(t.id, { archived: true, faitLe: dayParis(new Date()) }).catch((e) => console.warn('tâche mail cochée', e.message));
    await (await import('./_coeur/pont.js')).tacheModifiee(t.id, { fait: true }); // audit 03/12 : fermée aussi dans le cœur
    faites.push(txtProp((t.properties || {})['Élément']));
  }
  return faites;
}

// « Retirer de la liste » : drapeau enlevé et marqué lu (il ne revient ni dans « Mails à traiter » ni dans « À lire ») ;
// le mail reste là où le tri l'a rangé, rien n'est supprimé
export async function retirerMail(at, id) {
  const cats = (await categories(at, id)).filter((c) => c !== CAT_TACHE);
  await patch(at, id, { flag: { flagStatus: 'notFlagged' }, isRead: true, categories: cats });
}

// « Plus tard » : reste dans la boîte avec drapeau + catégorie Tâche Mon QG ; l'id du mail va dans la colonne « Id Outlook »
// de la tâche (la même colonne que les cartes « Lire la réponse de … » des relances : un seul lien tâche -> mail)
export async function garderMail(at, id, tacheId) {
  const cats = await categories(at, id);
  await patch(at, id, { flag: { flagStatus: 'flagged' }, categories: avecCategorie(cats, CAT_TACHE, [CAT_RETIRE]) });
  if (tacheId && !sansNotion()) { // RET3 : plus de colonne « Id Outlook » écrite dans Notion
    await withRetry(() => notion('pages/' + tacheId, 'PATCH', { properties: { 'Id Outlook': { rich_text: [{ text: { content: String(id).slice(0, 1900) } }] } } }));
  }
}

