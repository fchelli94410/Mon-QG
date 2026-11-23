// Suivi des sujets de Franck (décision du 11/11) : une fiche par sujet = la carte « Projet » de la base Liste.
// - Détail        : la fiche (Où on en est / On attend / Prochaine étape / historique daté), écrasée à chaque mise à jour.
// - Contact       : qui on attend (nom + adresse mail si on l'a : le robot des mails s'en sert).
// - Date          : la vraie échéance (imposée par quelqu'un d'autre), vide sinon.
// - Reporté au    : le prochain point, CALCULÉ ICI selon l'urgence (jamais par l'IA).
// - Question de Claude : la question que le Coach posera (Oui / Non / Autre chose).
// - Nombre de relances : nombre de « Non » d'affilée ; Envoyé le : date du dernier fait nouveau.
// Jamais de suppression : un sujet clos = case Archivé cochée.
import { notion, withRetry, config, DEFAULT_JOURNAL } from './_lib.js';

const TZ = 'Europe/Paris';
export const MARQUE = 'dossier:';
export const MAX_COACH = 5;
const journalDs = () => (process.env.NOTION_JOURNAL_ID || DEFAULT_JOURNAL).trim();
export const dayParis = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
export function plusJours(day, n) { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
const ecart = (a, b) => Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 86400000);
const jjmm = (day) => day.slice(8, 10) + '/' + day.slice(5, 7);
const rich = (arr) => (arr || []).map((t) => t.plain_text || '').join('').trim();
const txt = (p) => rich(p && (p.title || p.rich_text));
const sansAcc = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const rt = (s) => ({ rich_text: s ? [{ type: 'text', text: { content: String(s).slice(0, 1990) } }] : [] });
export const MAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/ig;

// ---------- Rythme des relances du Coach (code fixe) ----------
// Échéance ≤ 2 j : chaque jour ; ≤ 14 j : tous les 2 jours ; ≤ 60 j : chaque semaine ; plus loin : toutes les 3 semaines.
// On attend quelqu'un : 4 jours, puis 7, puis 14 (puis chaque semaine, avec la proposition d'appeler).
// Objectif long (anglais…) : toutes les 3 semaines. Sinon : chaque semaine. Jamais après la veille de l'échéance.
export function prochainPoint({ aujourdhui = dayParis(), echeance = null, attente = false, relances = 0, long = false } = {}) {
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
export function lireFiche(detail) {
  const f = { ou: '', attend: '', etape: '', histo: [] };
  let dansHisto = false;
  for (const ligne of String(detail || '').split('\n')) {
    const l = ligne.trim();
    if (!l) continue;
    if (l === HISTO) { dansHisto = true; continue; }
    if (dansHisto) { f.histo.push(l); continue; }
    const k = Object.keys(ETIQ).find((x) => l.startsWith(ETIQ[x] + ' :'));
    if (k) f[k] = l.slice(ETIQ[k].length + 2).trim();
    else if (!f.ou) f.ou = l; // ancien Détail libre : devient « Où on en est »
  }
  return f;
}
export function ecrireFiche(f) {
  const tete = Object.keys(ETIQ).filter((k) => f[k]).map((k) => ETIQ[k] + ' : ' + f[k]);
  // l'historique garde les lignes les plus récentes (en haut) dans la limite de Notion (2 000 caractères)
  let out = tete.join('\n');
  const h = (f.histo || []).filter(Boolean);
  if (h.length) {
    out += '\n' + HISTO;
    for (const l of h) { if ((out + '\n' + l).length > 1980) break; out += '\n' + l; }
  }
  return out.slice(0, 1990);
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

// Une ligne par sujet, pour le démarrage d'une discussion (court : lu à chaque fois).
export function ligneSommaire(d, aujourdhui = dayParis()) {
  const f = d.fiche;
  const morceaux = [d.titre];
  if (f.ou) morceaux.push(f.ou);
  if (f.attend) morceaux.push('attend : ' + f.attend);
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
  const contact = typeof champs.contact === 'string' ? champs.contact.trim() : d.contact;
  const echeance = champs.echeance === '' ? null : (champs.echeance || d.echeance);
  const question = typeof champs.question === 'string' ? champs.question.trim() : d.question;
  const attente = !!f.attend;
  // un fait nouveau (nouvel état, nouvelle attente, nouvelle question) remet le compteur à zéro
  const neuf = ['ou', 'attend', 'etape', 'question'].some((k) => typeof champs[k] === 'string');
  const relances = neuf ? 0 : d.relances;
  const props = {
    'Détail': rt(ecrireFiche(f)),
    Contact: rt(contact),
    'Question de Claude': rt(question),
    'Nombre de relances': { number: relances },
    'Envoyé le': { date: { start: neuf ? aujourdhui : (d.dernierFait || aujourdhui) } },
    Date: { date: echeance ? { start: echeance } : null },
    'Reporté au': { date: { start: prochainPoint({ aujourdhui, echeance, attente, relances, long: !!champs.long }) } }
  };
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
export async function questionsDuJour() {
  const aujourdhui = dayParis();
  const [dossiers, ouvertes] = await Promise.all([dossiersOuverts(), coachEnCours()]);
  const deja = new Set(ouvertes.map((r) => txt(r.properties.Question)).filter((q) => q.startsWith(MARQUE)).map((q) => q.slice(MARQUE.length).replace(/-/g, '')));
  const place = Math.max(0, MAX_COACH - deja.size);
  const liste = aPoser(dossiers, deja, aujourdhui, place);
  for (const d of liste) {
    await withRetry(() => notion('pages', 'POST', { parent: { type: 'data_source_id', data_source_id: journalDs() }, properties: {
      Titre: { title: [{ text: { content: texteQuestion(d).slice(0, 200) } }] },
      Type: { select: { name: 'Coach' } }, Statut: { select: { name: 'À valider' } },
      Quand: { date: { start: new Date().toISOString() } },
      Question: rt(MARQUE + d.id),
      'Résumé': rt([d.fiche.ou, d.fiche.attend && 'On attend : ' + d.fiche.attend].filter(Boolean).join(' · ') || null)
    } }));
  }
  return { posees: liste.length, en_attente: deja.size };
}

// ---------- Réponse de Franck à une question du Coach ----------
// Oui : étape franchie, notée dans l'historique ; la prochaine étape et la nouvelle question sont à définir (Claude, dès le lendemain).
// Non : on reprogramme selon le rythme d'attente ; à partir de la 3e fois, le Coach propose d'appeler.
//       17/11 (Franck) : plus AUCUN brouillon créé tout seul. Le robot ne sait pas qui doit agir (Franck ou l'autre) ni ce qui a été
//       décidé (ex. « j'attends la réponse de Vanessa avant d'envoyer ») : une relance se prépare avec Claude, qui lit la fiche, sur demande.
// Autre chose : Franck en parle à Claude ; la fiche revient demain si rien n'a changé.
export function texteRelance(d) {
  const quoi = d.fiche.attend || d.titre;
  return `Bonjour,\n\nJe reviens vers vous au sujet de : ${quoi}.\nPouvez-vous me dire où en est ce dossier ?\n\nMerci par avance.\n\nSincères salutations.\n\nFranck CHELLI\n06.50.86.95.10`;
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
export async function repondreDossier(dossierId, reponse, { creerBrouillon } = {}) {
  const page = await withRetry(() => notion('pages/' + dossierId));
  const d = versDossier(page);
  const { props, brouillon } = effetReponse(d, reponse);
  let lien = null;
  if (brouillon && creerBrouillon) {
    const r = await creerBrouillon(brouillon).catch((e) => { console.warn('brouillon relance dossier', e.message); return null; });
    lien = (r && r.lien) || null;
  }
  await withRetry(() => notion('pages/' + dossierId, 'PATCH', { properties: props }));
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
    await withRetry(() => notion('pages/' + d.id, 'PATCH', { properties: {
      'Détail': rt(ecrireFiche(f)), 'Envoyé le': { date: { start: jour } },
      'Nombre de relances': { number: 0 }, 'Reporté au': { date: { start: dans4 } }
    } }));
  }
  return touches.length;
}
// ---------- Documents rangés : ce qu'une fiche attendait est peut-être arrivé ----------
// 23/11 (raté BRED : attestation rangée le 19/11, fiche Fideliance toujours « à recevoir ») : chaque fichier rangé est
// comparé au « On attend » des fiches ouvertes ; au moins 2 mots forts en commun -> ligne dans l'historique et le Coach
// en reparle aujourd'hui. Le « On attend » n'est pas effacé seul (un mot commun ne prouve pas que tout est arrivé).
const MOTS_VIDES = new Set(['pour', 'avec', 'dans', 'sans', 'apres', 'avant', 'recevoir', 'recu', 'recue', 'attend', 'attendu', 'attendus', 'document', 'documents', 'fichier', 'perso', 'compta', 'copie', 'scan', 'piece', 'pieces', 'jointe', 'jointes', 'mail', 'leur', 'elle', 'votre', 'notre', 'reponse', 'retour', 'page', 'pages']);
export function motsForts(s) {
  return new Set(sansAcc(s).replace(/\.[a-z0-9]{2,4}$/, '').split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !/^\d+$/.test(w) && !MOTS_VIDES.has(w)));
}
export function documentsPourDossiers(dossiers, chemins) {
  const out = [];
  for (const d of dossiers) {
    if (!d.fiche || !d.fiche.attend) continue;
    const att = motsForts(d.fiche.attend);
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
  const touches = documentsPourDossiers(await dossiersOuverts(), chemins);
  for (const [d, nom] of touches.slice(0, 10)) {
    const f = noter(d.fiche, aujourdhui, `document reçu : « ${nom.slice(0, 90)} » → vérifier « On attend »`);
    await withRetry(() => notion('pages/' + d.id, 'PATCH', { properties: {
      'Détail': rt(ecrireFiche(f)), 'Reporté au': { date: { start: aujourdhui } }
    } }));
  }
  return touches.length;
}
export async function suivreMailsDossiers(recus) {
  const aujourdhui = dayParis();
  const touches = mailsPourDossiers(await dossiersOuverts(), recus);
  for (const [d, m] of touches.slice(0, 10)) {
    const de = ((m.from || {}).emailAddress || {}).name || 'contact';
    const f = noter(d.fiche, dayParis(new Date(m.receivedDateTime)), `mail reçu de ${de} : « ${String(m.subject || '').slice(0, 80)} »`);
    await withRetry(() => notion('pages/' + d.id, 'PATCH', { properties: {
      'Détail': rt(ecrireFiche(f)), 'Envoyé le': { date: { start: dayParis(new Date(m.receivedDateTime)) } },
      'Nombre de relances': { number: 0 }, 'Reporté au': { date: { start: aujourdhui } }
    } }));
  }
  return touches.length;
}
