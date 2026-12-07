// Suivi des sujets de Franck (décision du 11/11) : une fiche par sujet = la carte « Projet » de la base Liste.
// - Détail        : la fiche (Où on en est / On attend / Prochaine étape / historique daté), écrasée à chaque mise à jour.
// - Contact       : qui on attend (nom + adresse mail si on l'a : le robot des mails s'en sert).
// - Date          : la vraie échéance (imposée par quelqu'un d'autre), vide sinon.
// - Reporté au    : le prochain point, CALCULÉ ICI selon l'urgence (jamais par l'IA).
// - Question de Claude : la question que le Coach posera (Oui / Non / Autre chose).
// - Nombre de relances : nombre de « Non » d'affilée ; Envoyé le : date du dernier fait nouveau.
// Jamais de suppression : un sujet clos = case Archivé cochée.
import { notion, withRetry, config, DEFAULT_JOURNAL } from './_lib.js';
import { GESTION, LMNP, PRENOM, SIGNATURE } from './_config.js';
import * as F from './_coeur/fiches.js'; // 04/12 : fiches lues et écrites dans le cœur, copie Notion ensuite

const TZ = 'Europe/Paris';
export const MARQUE = 'dossier:';
export const MAX_COACH = 5;
const journalDs = () => (process.env.NOTION_JOURNAL_ID || DEFAULT_JOURNAL).trim();
export const dayParis = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
export function plusJours(day, n) { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
const ecart = (a, b) => Math.round((new Date(b + 'T12:00:00Z').getTime() - new Date(a + 'T12:00:00Z').getTime()) / 86400000);
const jjmm = (day) => day.slice(8, 10) + '/' + day.slice(5, 7);
const rich = (arr) => (arr || []).map((t) => t.plain_text || '').join('').trim();
const txt = (p) => rich(p && (p.title || p.rich_text));
const sansAcc = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const rt = (s) => ({ rich_text: s ? [{ type: 'text', text: { content: String(s).slice(0, 1990) } }] : [] });
const MOTS_VIDES = new Set(['des', 'les', 'une', 'aux', 'par', 'sur', 'est', 'pdf', 'doc', 'docx', 'xlsx', 'pour', 'avec', 'dans', 'sans', 'apres', 'avant', 'recevoir', 'recu', 'recue', 'attend', 'attendu', 'attendus', 'document', 'documents', 'fichier', 'perso', 'compta', 'copie', 'scan', 'piece', 'pieces', 'jointe', 'jointes', 'mail', 'leur', 'elle', 'votre', 'notre', 'reponse', 'retour', 'page', 'pages']);
export const MAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/ig;

// ---------- Rythme des relances du Coach (code fixe) ----------
// Échéance ≤ 2 j : chaque jour ; ≤ 14 j : tous les 2 jours ; ≤ 60 j : chaque semaine ; plus loin : toutes les 3 semaines.
// On attend quelqu'un : 4 jours, puis 7, puis 14 (puis chaque semaine, avec la proposition d'appeler).
// Objectif long (anglais…) : toutes les 3 semaines. Sinon : chaque semaine. Jamais après la veille de l'échéance.
export function prochainPoint({ aujourdhui = dayParis(), echeance = /** @type {string | null} */ (null), attente = false, relances = 0, long = false } = {}) {
  const jours = [];
  if (echeance) {
    const d = ecart(aujourdhui, echeance.slice(0, 10));
    jours.push(d <= 2 ? 1 : d <= 14 ? 2 : d <= 60 ? 7 : 21);
  }
  if (attente) jours.push(relances <= 0 ? 4 : relances === 1 ? 7 : relances === 2 ? 14 : 7);
  if (!jours.length) jours.push(long ? 21 : 7);
  let p = plusJours(aujourdhui, Math.min(...jours));
  if (echeance) {
    const veille = plusJours(echeance.slice(0, 10), -1);
    if (veille > aujourdhui && p > veille) p = veille;
    if (echeance.slice(0, 10) <= aujourdhui) p = plusJours(aujourdhui, 1);
  }
  return p;
}

// ---------- La fiche (champ Détail) ----------
const ETIQ = { ou: 'Où on en est', attend: 'On attend', etape: 'Prochaine étape' };
const HISTO = '— Historique —';
// 23/11 (objectif de Franck : savoir à 100 % quels documents on a) : liste cochable dans la fiche, une ligne par document.
//   ☐ libellé | mots: a b c | depuis AAAA-MM-JJ
//   ☑ libellé | mots: a b c | depuis AAAA-MM-JJ | reçu AAAA-MM-JJ | nom du fichier
// Coché = le fichier existe (son nom est gardé comme preuve). Pas coché = pas reçu, ou pas encore reconnu.
// Le robot coche seul quand un fichier porte TOUS les mots de la ligne et date d'après « depuis » (jamais un vieux document).
export function motsForts(s) {
  return new Set(sansAcc(s).replace(/\.[a-z0-9]{2,4}$/, '').split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !MOTS_VIDES.has(w)));
}
export function lireDoc(l) {
  const recu = l.startsWith('☑');
  const parts = l.slice(1).split(' | ').map((x) => x.trim());
  const doc = { libelle: parts[0] || '', mots: /** @type {string[]} */ ([]), depuis: '', recu, quand: '', fichier: '' };
  for (const x of parts.slice(1)) {
    if (x.startsWith('mots:')) doc.mots = x.slice(5).trim().split(/\s+/).filter(Boolean);
    else if (x.startsWith('depuis ')) doc.depuis = x.slice(7).trim();
    else if (x.startsWith('reçu ')) doc.quand = x.slice(5).trim();
    else if (recu && !doc.fichier) doc.fichier = x;
  }
  if (!doc.mots.length) doc.mots = [...motsForts(doc.libelle)];
  return doc;
}
export function ecrireDoc(d) {
  return [(d.recu ? '☑ ' : '☐ ') + d.libelle, 'mots: ' + d.mots.join(' '), d.depuis && 'depuis ' + d.depuis, d.recu && d.quand && 'reçu ' + d.quand, d.recu && d.fichier && String(d.fichier).slice(0, 90)].filter(Boolean).join(' | ');
}
export function lireFiche(detail) {
  const f = { ou: '', attend: '', etape: '', documents: /** @type {any[]} */ ([]), histo: /** @type {string[]} */ ([]) };
  let dansHisto = false;
  for (const ligne of String(detail || '').split('\n')) {
    const l = ligne.trim();
    if (!l) continue;
    if (l === HISTO) { dansHisto = true; continue; }
    if (dansHisto) { f.histo.push(l); continue; }
    if (l.startsWith('☐') || l.startsWith('☑')) { f.documents.push(lireDoc(l)); continue; }
    const k = Object.keys(ETIQ).find((x) => l.startsWith(ETIQ[x] + ' :'));
    if (k) f[k] = l.slice(ETIQ[k].length + 2).trim();
    else if (!f.ou) f.ou = l; // ancien Détail libre : devient « Où on en est »
  }
  return f;
}
export function ecrireFiche(f) {
  const tete = Object.keys(ETIQ).filter((k) => f[k]).map((k) => ETIQ[k] + ' : ' + f[k]);
  for (const d of f.documents || []) tete.push(ecrireDoc(d));
  // l'historique garde les lignes les plus récentes (en haut) dans la limite de Notion (2 000 caractères)
  let out = tete.join('\n');
  const h = (f.histo || []).filter(Boolean);
  if (h.length) {
    out += '\n' + HISTO;
    for (const l of h) { if ((out + '\n' + l).length > 1980) break; out += '\n' + l; }
  }
  return out.slice(0, 1990);
}
// Liste lisible pour Claude et Franck
export function etatDocuments(f) {
  const docs = (f && f.documents) || [];
  return { recus: docs.filter((d) => d.recu).map((d) => ({ document: d.libelle, recu_le: d.quand, fichier: d.fichier })), manquants: docs.filter((d) => !d.recu).map((d) => d.libelle) };
}
// Audit 04/12 (M7) : sociétés et biens de Franck. « Attestation Urssaf 2025 - Chelsy Invest.pdf » cochait aussi la ligne
// « Attestation Urssaf FCI » d'une autre fiche (mêmes mots « attestation urssaf »).
// 07/12 (T13) : liste lue dans les réglages : sociétés tenues par un comptable (config/gestion.json) et dernier mot du nom court de chaque bien (config/lmnp.json).
export const ENTITES = [
  ...Object.values(GESTION.societes || {}).filter((x) => x && x.comptable).map((x) => [String(x.id)]),
  ...(LMNP.biens || []).filter((b) => b.type === 'bien' && b.nomCourt).map((b) => [sansAcc(b.nomCourt).split(/[^a-z0-9]+/).filter(Boolean).pop()])
];
export const entitesDe = (s) => { const t = ' ' + sansAcc(s).replace(/[^a-z0-9]+/g, ' ') + ' '; return ENTITES.filter((e) => e.some((w) => t.includes(' ' + w + ' '))).map((e) => e[0]); };
// Un fichier coche une ligne s'il porte tous ses mots et n'est pas plus vieux que « depuis ».
// Société ou bien nommé dans la ligne (ex. « … FCI ») : le fichier (nom ou dossier) doit le nommer aussi.
// Société ou bien nommé seulement dans le titre de la fiche (contexte) : refus si le fichier en nomme un AUTRE et pas celui-là.
export function fichierCoche(doc, fichier, contexte = '') {
  if (doc.recu || !doc.mots.length) return false;
  const quand = String(fichier.quand || '').slice(0, 10);
  if (doc.depuis && quand && quand < doc.depuis) return false;
  const m = motsForts(fichier.nom);
  if (!doc.mots.every((w) => m.has(sansAcc(w)))) return false;
  const duFichier = entitesDe(String(fichier.nom || '') + ' ' + String(fichier.dossier || ''));
  const voulues = entitesDe(doc.libelle);
  if (voulues.length) return voulues.some((e) => duFichier.includes(e));
  const deLaFiche = entitesDe(contexte);
  if (deLaFiche.length && duFichier.length) return deLaFiche.some((e) => duFichier.includes(e));
  return true;
}
export function cocherDocuments(f, fichiers, aujourdhui = dayParis(), contexte = '') {
  const coches = [];
  const documents = (f.documents || []).map((d) => {
    const x = (fichiers || []).find((fi) => fichierCoche(d, fi, contexte));
    if (!x) return d;
    coches.push(d.libelle);
    return { ...d, recu: true, quand: String(x.quand || aujourdhui).slice(0, 10), fichier: x.nom };
  });
  return { fiche: { ...f, documents }, coches };
}
export const noter = (f, jour, texte) => ({ ...f, histo: [jjmm(jour) + ' ' + texte, ...(f.histo || [])] });

// ---------- Lecture des fiches ----------
export function versDossier(page) {
  const p = page.properties || {};
  const d = (k) => (p[k] && p[k].date && p[k].date.start) || null;
  return {
    id: page.id, url: page.url, titre: txt(p['Élément']) || 'Sans titre',
    domaine: (p.Domaine && p.Domaine.select && p.Domaine.select.name) || null,
    etat: (p['État projet'] && p['État projet'].select && p['État projet'].select.name) || 'À lancer',
    fiche: lireFiche(txt(p['Détail'])), contact: txt(p.Contact) || '',
    echeance: d('Date'), prochain: d('Reporté au'), dernierFait: d('Envoyé le'),
    question: txt(p['Question de Claude']) || '', relances: (p['Nombre de relances'] && p['Nombre de relances'].number) || 0,
    archive: !!(p['Archivé'] && p['Archivé'].checkbox), edite: page.last_edited_time
  };
}
export async function dossiersOuverts({ archives = false } = {}) {
  // 04/12 : fiches lues dans le cœur ; Notion seulement si la base n'est pas branchée ou ne répond pas
  const duCoeur = await F.liste({ archives }).catch((e) => { console.warn('fiches du cœur', e.message); return null; });
  if (duCoeur) return duCoeur.map(versDossier);
  const { dataSource } = config();
  const out = [];
  let cursor, n = 0;
  do {
    const r = await withRetry(() => notion(`data_sources/${dataSource}/query`, 'POST', {
      page_size: 100,
      filter: { and: [{ property: 'Type', select: { equals: 'Projet' } }, { property: 'Archivé', checkbox: { equals: archives } }] },
      ...(cursor ? { start_cursor: cursor } : {})
    }));
    for (const pg of r.results || []) if (!pg.in_trash) out.push(versDossier(pg));
    cursor = r.has_more ? r.next_cursor : null;
  } while (cursor && ++n < 10);
  return out;
}
// 04/12 : une fiche (cœur d'abord) et son écriture (cœur, puis copie Notion)
export const lirePageFiche = (id) => F.page(id);
export const ecrirePageFiche = (id, props) => F.modifier(id, props);

// Une ligne par sujet, pour le démarrage d'une discussion (court : lu à chaque fois).
export function ligneSommaire(d, aujourdhui = dayParis()) {
  const f = d.fiche;
  const morceaux = [d.titre];
  if (f.ou) morceaux.push(f.ou);
  if (f.attend) morceaux.push('attend : ' + f.attend);
  const docs = f.documents || [];
  if (docs.length) morceaux.push(`documents ${docs.filter((x) => x.recu).length}/${docs.length} reçus`);
  if (d.echeance) morceaux.push('échéance ' + jjmm(d.echeance.slice(0, 10)));
  const aFaire = !f.ou && !f.etape ? 'fiche vide : à remplir (maj_dossier)'
    : !d.question ? 'pas de question du Coach : à définir (maj_dossier)'
      : d.prochain && d.prochain <= aujourdhui ? 'point dû' : null;
  if (aFaire) morceaux.push('⚠ ' + aFaire);
  return morceaux.join(' · ').slice(0, 260);
}
export function sommaire(dossiers, aujourdhui = dayParis()) {
  const lancés = dossiers.filter((d) => d.etat !== 'À lancer' || d.fiche.ou || d.question);
  const pasLances = dossiers.filter((d) => !lancés.includes(d));
  return {
    en_cours: lancés.sort((a, b) => String(a.prochain || '9').localeCompare(String(b.prochain || '9'))).map((d) => ({ id: d.id, ligne: ligneSommaire(d, aujourdhui), prochain_point: d.prochain })),
    pas_lances: pasLances.map((d) => d.titre)
  };
}

// ---------- Écriture d'une fiche ----------
// champs : ou, attend, etape, question, contact, echeance ('' = retirer), long, note (une ligne d'historique), clos
export function propsMiseAJour(d, champs, aujourdhui = dayParis()) {
  let f = { ...d.fiche };
  for (const k of ['ou', 'attend', 'etape']) if (typeof champs[k] === 'string') f[k] = champs[k].trim();
  if (champs.note) f = noter(f, aujourdhui, String(champs.note).trim());
  // 23/11 : liste de documents attendus (ajout, coche manuelle avec le nom du fichier en preuve, retrait)
  f.documents = [...(f.documents || [])];
  const meme = (a, b) => sansAcc(a).trim() === sansAcc(b).trim();
  // 23/11 : certains clients envoient les listes en texte JSON (raté : chaque lettre devenait un document)
  const liste = (v) => {
    if (Array.isArray(v)) return v;
    if (v && typeof v === 'object') return [v];
    if (typeof v !== 'string' || !v.trim()) return [];
    try { const j = JSON.parse(v); return Array.isArray(j) ? j : [j]; } catch { return v.split('\n').map((x) => x.trim()).filter(Boolean); }
  };
  for (const x of liste(champs.documents_attendus)) {
    const lib = String((x && x.libelle) || x || '').trim();
    if (!lib || f.documents.some((d) => meme(d.libelle, lib))) continue;
    const mots = x && x.mots ? String(x.mots).split(/[\s,]+/).map(sansAcc).filter(Boolean) : [...motsForts(lib)];
    // document déjà en main (audit du passé) : ajouté coché, avec le fichier en preuve
    const fichier = x && x.fichier ? String(x.fichier).split('/').pop() : '';
    f.documents.push({ libelle: lib, mots, depuis: (x && x.depuis) || aujourdhui, recu: !!fichier, quand: fichier ? ((x && x.quand) || aujourdhui) : '', fichier });
  }
  for (const x of liste(champs.cocher)) {
    const i = f.documents.findIndex((d) => meme(d.libelle, (x && x.libelle) || x));
    if (i >= 0 && x && x.fichier) f.documents[i] = { ...f.documents[i], recu: true, quand: x.quand || aujourdhui, fichier: String(x.fichier).split('/').pop() };
  }
  for (const lib of liste(champs.retirer_documents)) f.documents = f.documents.filter((d) => !meme(d.libelle, lib));
  // 23/11 : tout_retirer = vider la liste (réparation)
  if (champs.vider_documents === true || champs.vider_documents === 'true') f.documents = [];
  const contact = typeof champs.contact === 'string' ? champs.contact.trim() : d.contact;
  const echeance = champs.echeance === '' ? null : (champs.echeance || d.echeance);
  const question = typeof champs.question === 'string' ? champs.question.trim() : d.question;
  const attente = !!f.attend;
  // un fait nouveau (nouvel état, nouvelle attente, nouvelle question) remet le compteur à zéro
  const neuf = ['ou', 'attend', 'etape', 'question'].some((k) => typeof champs[k] === 'string') || !!(liste(champs.documents_attendus).length || liste(champs.cocher).length);
  const relances = neuf ? 0 : d.relances;
  const props = /** @type {Record<string, any>} */ ({
    'Détail': rt(ecrireFiche(f)),
    Contact: rt(contact),
    'Question de Claude': rt(question),
    'Nombre de relances': { number: relances },
    'Envoyé le': { date: { start: neuf ? aujourdhui : (d.dernierFait || aujourdhui) } },
    Date: { date: echeance ? { start: echeance } : null },
    'Reporté au': { date: { start: prochainPoint({ aujourdhui, echeance, attente, relances, long: !!champs.long }) } }
  });
  props['État projet'] = { select: { name: champs.etat || (attente ? 'En attente' : 'En cours') } };
  // 12/11 : simple ajout (références ou note) -> le prochain point du Coach ne bouge pas
  const change = neuf || ['contact', 'echeance', 'long', 'clos'].some((k) => champs[k] !== undefined);
  if (!change) { delete props['Reporté au']; delete props['Envoyé le']; delete props.Date; }
  if (champs.clos) props['Archivé'] = { checkbox: true };
  return props;
}

// ---------- Questions du Coach (chaque matin) ----------
async function coachEnCours() {
  const r = await withRetry(() => notion(`data_sources/${journalDs()}/query`, 'POST', {
    page_size: 100,
    filter: { and: [{ property: 'Type', select: { equals: 'Coach' } }, { property: 'Statut', select: { equals: 'À valider' } }] }
  }));
  return r.results || [];
}
export function texteQuestion(d) {
  if (d.relances >= 3 && d.contact) return `${d.titre} : toujours rien après ${d.relances} fois. Tu appelles ${d.contact.replace(MAIL_RE, '').replace(/[()<>,;]/g, ' ').trim() || 'la personne'} ?`;
  return `${d.titre} : ${d.question}`;
}
export function aPoser(dossiers, dejaPosees, aujourdhui = dayParis(), max = MAX_COACH) {
  return dossiers
    .filter((d) => d.question && d.prochain && d.prochain <= aujourdhui && !dejaPosees.has(d.id.replace(/-/g, '')))
    .sort((a, b) => String(a.echeance || '9').localeCompare(String(b.echeance || '9')) || String(a.prochain).localeCompare(String(b.prochain)))
    .slice(0, max);
}
// 04/12 (règle A) : la question du matin sur un sujet passe par le guichet unique (api/_coeur/guichet.js) : réponse déjà écrite
// (journal, fiche « RÉGLÉ », sujet clos) → pas de question ; sinon elle entre dans la file (une seule question à la fois).
// Plus aucune question « Coach » écrite dans le Journal Notion.
export async function questionsDuJour({ k = null } = {}) {
  const aujourdhui = dayParis();
  const { baseActive } = await import('./_coeur/base.js');
  if (!k && !baseActive()) return { posees: 0, en_attente: 0 };
  const c = k || (await import('./_coeur/index.js')).coeur({ qui: 'coach' });
  const dossiers = await dossiersOuverts();
  const ouvertes = await c.base.lire('qg_questions', { statut: 'ouverte' });
  const deja = new Set(ouvertes.filter((q) => (q.action || {}).type === 'coach_dossier').map((q) => String(q.action.dossier).replace(/-/g, '')));
  const liste = aPoser(dossiers, deja, aujourdhui, Math.max(0, MAX_COACH - deja.size));
  let posees = 0;
  for (const d of liste) {
    const r = await c.poserQuestion({
      cle: `coach:${d.id.replace(/-/g, '')}:${d.prochain}`,
      texte: texteQuestion(d),
      action: { type: 'coach_dossier', dossier: d.id },
      contexte: { dossier_id: d.id, titre: d.titre, sous: d.relances >= 3 && d.contact ? texteQuestion(d).slice(d.titre.length + 3) : d.question, qui: d.contact ? d.contact.replace(MAIL_RE, '').replace(/[()<>,;]/g, ' ').trim() : null, echeance: d.echeance || null, source: 'coach' }
    });
    if (r.nouvelle) posees++;
  }
  return { posees, en_attente: deja.size };
}

// ---------- Réponse de Franck à une question du Coach ----------
// Oui : étape franchie, notée dans l'historique ; la prochaine étape et la nouvelle question sont à définir (Claude, dès le lendemain).
// Non : on reprogramme selon le rythme d'attente ; à partir de la 3e fois, le Coach propose d'appeler.
//       17/11 (Franck) : plus AUCUN brouillon créé tout seul. Le robot ne sait pas qui doit agir (Franck ou l'autre) ni ce qui a été
//       décidé (ex. « j'attends la réponse de Vanessa avant d'envoyer ») : une relance se prépare avec Claude, qui lit la fiche, sur demande.
// Autre chose : Franck en parle à Claude ; la fiche revient demain si rien n'a changé.
export function texteRelance(d) {
  const quoi = d.fiche.attend || d.titre;
  return `Bonjour,\n\nJe reviens vers vous au sujet de : ${quoi}.\nPouvez-vous me dire où en est ce dossier ?\n\nMerci par avance.\n\nSincères salutations.\n\n${SIGNATURE}`;
}
export function effetReponse(d, reponse, aujourdhui = dayParis()) {
  let f = { ...d.fiche };
  const props = {};
  let brouillon = null;
  if (reponse === 'Oui') {
    f = noter(f, aujourdhui, '✓ ' + (d.question || 'étape faite'));
    // la prochaine étape écrite dans la fiche devient la question suivante ; sinon Claude la définit (sommaire : « à définir »)
    const suite = f.etape && !sansAcc(d.question).includes(sansAcc(f.etape)) ? f.etape + ' : c’est fait ?' : '';
    props['Question de Claude'] = rt(suite);
    props['Nombre de relances'] = { number: 0 };
    props['Envoyé le'] = { date: { start: aujourdhui } };
    props['Reporté au'] = { date: { start: suite ? prochainPoint({ aujourdhui, echeance: d.echeance, attente: !!f.attend }) : plusJours(aujourdhui, 1) } };
  } else if (reponse === 'Non') {
    const n = (d.relances || 0) + 1;
    f = noter(f, aujourdhui, '✗ pas encore (' + n + (n === 1 ? 're' : 'e') + ' fois)' + (n >= 3 && d.contact ? ' : proposer d’appeler' : ''));
    props['Nombre de relances'] = { number: n };
    props['Reporté au'] = { date: { start: prochainPoint({ aujourdhui, echeance: d.echeance, attente: true, relances: n }) } };
  } else {
    f = noter(f, aujourdhui, '… à voir avec Claude');
    props['Reporté au'] = { date: { start: plusJours(aujourdhui, 1) } };
  }
  props['Détail'] = rt(ecrireFiche(f));
  return { props, brouillon };
}
/**
 * @param {any} dossierId
 * @param {any} reponse
 * @param {{ creerBrouillon?: (brouillon: any) => Promise<any> }} [opts]
 */
export async function repondreDossier(dossierId, reponse, { creerBrouillon } = {}) {
  const page = await F.page(dossierId);
  const d = versDossier(page);
  const { props, brouillon } = effetReponse(d, reponse);
  let lien = null;
  if (brouillon && creerBrouillon) {
    const r = await creerBrouillon(brouillon).catch((e) => { console.warn('brouillon relance dossier', e.message); return null; });
    lien = (r && r.lien) || null;
  }
  await F.modifier(dossierId, props);
  return { ok: true, brouillon: lien };
}

// ---------- Mails reçus : un fait nouveau sur un sujet ----------
// Mail reçu d'une adresse écrite dans le Contact d'une fiche, après le dernier fait noté : ligne dans l'historique,
// et le Coach en reparle dès le lendemain (rythme remis à zéro). Règles fixes, pas d'IA.
export function mailsPourDossiers(dossiers, recus) {
  const out = [];
  for (const d of dossiers) {
    const adr = new Set((d.contact.match(MAIL_RE) || []).map((a) => a.toLowerCase()));
    if (!adr.size) continue;
    const depuis = d.dernierFait ? d.dernierFait + 'T23:59:59Z' : (d.edite || '');
    const m = (recus || []).filter((x) => adr.has(String(((x.from || {}).emailAddress || {}).address || '').toLowerCase()) && String(x.receivedDateTime) > depuis)
      .sort((a, b) => String(b.receivedDateTime).localeCompare(String(a.receivedDateTime)))[0];
    if (m) out.push([d, m]);
  }
  return out;
}
// 16/11 23 h 45 (demande de Franck : suivre aussi ce qu'il ENVOIE) : mail envoyé à une adresse du Contact d'une fiche,
// après le dernier fait noté -> ligne dans l'historique ; on attend maintenant la réponse (le Coach repose la question dans 4 jours).
export function envoisPourDossiers(dossiers, envoyes) {
  const out = [];
  for (const d of dossiers) {
    const adr = new Set((d.contact.match(MAIL_RE) || []).map((a) => a.toLowerCase()));
    if (!adr.size) continue;
    const depuis = d.dernierFait ? d.dernierFait + 'T23:59:59Z' : (d.edite || '');
    const m = (envoyes || []).filter((x) => (x.toRecipients || []).some((t) => adr.has(String(((t || {}).emailAddress || {}).address || '').toLowerCase())) && String(x.sentDateTime) > depuis)
      .sort((a, b) => String(b.sentDateTime).localeCompare(String(a.sentDateTime)))[0];
    if (m) out.push([d, m]);
  }
  return out;
}
export async function suivreEnvoisDossiers(envoyes) {
  const touches = envoisPourDossiers(await dossiersOuverts(), envoyes);
  for (const [d, m] of touches.slice(0, 10)) {
    const a = ((m.toRecipients || [])[0] || {}).emailAddress || {};
    const jour = dayParis(new Date(m.sentDateTime));
    const f = noter(d.fiche, jour, `mail envoyé à ${a.name || a.address || 'contact'} : « ${String(m.subject || '').slice(0, 80)} »`);
    const dans4 = dayParis(new Date(new Date(m.sentDateTime).getTime() + 4 * 86400000));
    await F.modifier(d.id, {
      'Détail': rt(ecrireFiche(f)), 'Envoyé le': { date: { start: jour } },
      'Nombre de relances': { number: 0 }, 'Reporté au': { date: { start: dans4 } }
    });
  }
  return touches.length;
}
// ---------- Documents rangés : ce qu'une fiche attendait est peut-être arrivé ----------
// 23/11 (raté BRED : attestation rangée le 19/11, fiche Fideliance toujours « à recevoir ») : chaque fichier rangé est
// comparé au « On attend » des fiches ouvertes ; au moins 2 mots forts en commun -> ligne dans l'historique et le Coach
// en reparle aujourd'hui. Le « On attend » n'est pas effacé seul (un mot commun ne prouve pas que tout est arrivé).
export function documentsPourDossiers(dossiers, chemins) {
  const out = [];
  for (const d of dossiers) {
    if (!d.fiche || !d.fiche.attend) continue;
    const att = new Set([...motsForts(d.fiche.attend)].filter((w) => w.length >= 4 && !/^\d+$/.test(w)));
    for (const c of chemins || []) {
      const nom = String(c).split('/').pop();
      const communs = [...motsForts(nom)].filter((w) => att.has(w));
      if (communs.length >= 2) { out.push([d, nom, communs]); break; }
    }
  }
  return out;
}
export async function suivreDocumentsDossiers(chemins) {
  if (!(chemins || []).length) return 0;
  const aujourdhui = dayParis();
  const fichiers = chemins.map((c) => ({ nom: String(c).split('/').pop(), dossier: String(c), quand: aujourdhui })); // audit 2 (M2) : le dossier compte pour la garde société/bien
  const ouverts = await dossiersOuverts();
  let n = 0;
  const dejaTouches = new Set();
  // 1. Liste cochable : coche sûre (tous les mots)
  for (const d of ouverts) {
    const { fiche, coches } = cocherDocuments(d.fiche, fichiers, aujourdhui, d.titre || '');
    if (!coches.length) continue;
    let f = noter(fiche, aujourdhui, '☑ reçu : ' + coches.join(', ').slice(0, 120));
    if (f.documents.every((x) => x.recu)) f = noter(f, aujourdhui, 'tous les documents attendus sont reçus');
    await F.modifier(d.id, { 'Détail': rt(ecrireFiche(f)), 'Reporté au': { date: { start: aujourdhui } } });
    dejaTouches.add(d.id); n++;
  }
  // 2. Fiches sans liste : simple signalement si le nom ressemble au « On attend »
  for (const [d, nom] of documentsPourDossiers(ouverts.filter((x) => !dejaTouches.has(x.id) && !(x.fiche.documents || []).length), chemins).slice(0, 10)) {
    const f = noter(d.fiche, aujourdhui, `document reçu : « ${nom.slice(0, 90)} » → vérifier « On attend »`);
    await F.modifier(d.id, { 'Détail': rt(ecrireFiche(f)), 'Reporté au': { date: { start: aujourdhui } } });
    n++;
  }
  return n;
}
// Rattrapage : documents arrivés autrement (scan, copie à la main) -> cherchés dans la liste des fichiers OneDrive de la mémoire.
// Audit 3 (M-2) : une recherche en panne était lue « 0 trouvé » (.catch(() => [])) et le tri notait le passage fait : elle lève
// maintenant. Le budget de recherches (20 par passage) repartait toujours des mêmes fiches : les fiches sont prises à tour de rôle
// (etat.docsCurseur = id de la dernière fiche vérifiée), une fiche entière ou rien ; tourFini = toutes vues depuis le début du tour.
/** @param {(q: string) => Promise<any[]>} chercherFichiers @param {any} [etat] @param {{ budget?: number }} [o] */
export async function verifierDocumentsDossiers(chercherFichiers, etat = {}, { budget = Infinity } = {}) {
  const aujourdhui = dayParis();
  let n = 0, reste = budget;
  const aVoir = (await dossiersOuverts()).filter((d) => (d.fiche.documents || []).some((x) => !x.recu)).sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const depart = etat.docsCurseur ? aVoir.filter((d) => String(d.id) > etat.docsCurseur) : aVoir;
  for (const d of depart) {
    const manquants = (d.fiche.documents || []).filter((x) => !x.recu).slice(0, 6);
    if (manquants.length > reste) return { cochees: n, tourFini: false, vues: aVoir.length - depart.length + depart.indexOf(d) };
    const fichiers = [];
    for (const m of manquants) { reste--; fichiers.push(...(await chercherFichiers(m.mots.join(' ')))); }
    const { fiche, coches } = cocherDocuments(d.fiche, fichiers, aujourdhui, d.titre || '');
    if (coches.length) {
      const f = noter(fiche, aujourdhui, '☑ trouvé dans OneDrive : ' + coches.join(', ').slice(0, 120));
      await F.modifier(d.id, { 'Détail': rt(ecrireFiche(f)) });
      n++;
    }
    etat.docsCurseur = String(d.id);
  }
  delete etat.docsCurseur;
  return { cochees: n, tourFini: true, vues: aVoir.length };
}
export async function suivreMailsDossiers(recus) {
  const aujourdhui = dayParis();
  const touches = mailsPourDossiers(await dossiersOuverts(), recus);
  for (const [d, m] of touches.slice(0, 10)) {
    const de = ((m.from || {}).emailAddress || {}).name || 'contact';
    const f = noter(d.fiche, dayParis(new Date(m.receivedDateTime)), `mail reçu de ${de} : « ${String(m.subject || '').slice(0, 80)} »`);
    await F.modifier(d.id, {
      'Détail': rt(ecrireFiche(f)), 'Envoyé le': { date: { start: dayParis(new Date(m.receivedDateTime)) } },
      'Nombre de relances': { number: 0 }, 'Reporté au': { date: { start: aujourdhui } }
    });
  }
  return touches.length;
}
