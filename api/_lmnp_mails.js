// Outil LMNP — collecte automatique (09/11) : les pièces jointes des mails des gestionnaires, syndics et fournisseurs
// des biens LMNP sont rangées toutes seules dans OneDrive (LMNPaa/<bien>), sous le nom « AAAA-MM-JJ - Document - Bien ».
// Règles fixes : l'expéditeur (et, si besoin, un numéro de contrat lu dans le mail) donne le bien. Pas d'IA.
// En cas de doute : « LMNPaa/Justificatifs à classer » (rien n'est perdu, rien n'est jamais supprimé ni écrasé).
import crypto from 'node:crypto';
import { listerPJ, envoyerOneDrive } from './_pj.js';
// empreinte courte d'un mail (l'état du tri est gardé dans Notion : il doit rester petit)
const cleMail = (m) => crypto.createHash('sha1').update(String(m.internetMessageId || m.id)).digest('base64').slice(0, 10);

const G = 'https://graph.microsoft.com/v1.0';
const LMNP = '01 - Immobilier/11.LMNP';
const dossierAn = (an) => `${LMNP}/116-Comptabilité & Fiscalité LMNP/LMNP${String(an).slice(2)}`;
const PINEL = '01 - Immobilier/12.Loi Robien/121.Montévrain - F2 Pinel';
export const DEBUT_COLLECTE = '2026-11-09T00:00:00Z'; // avant : déjà rangé à la main

// Numéros de contrat / compteur (fiche « LMNP - Accès et contacts ») → bien
const CONTRATS = [
  [/21470043410650|CT-2603059932402|CM-26030544680125/, 'Courbevoie'],
  [/22487698879756|CT-2602179868298|CM-260217958786883/, 'Saint-Maurice'],
  [/20958680504/, 'Courbevoie'], [/21136031504/, 'Montévrain'], [/10473214904/, 'Arles'], [/20938360204/, 'Saint-Maurice']
];
const parContrat = (texte) => { for (const [re, bien] of CONTRATS) if (re.test(texte)) return bien; return null; };

// Une règle : expéditeur (adresse ou nom) → type de document et bien (fixe, ou lu dans le texte)
export const REGLES = [
  { de: /pouletimmobilier\.fr/i, type: 'Relevé de gérance Poulet', bien: 'Le Havre' },
  { de: /immobaltard\.com/i, type: 'CRG Baltard', bien: 'Montévrain', pinel: /\b00435\b/ },
  { de: /ys-immobilier|hdelwal|orpi\.com/i, type: 'Copropriété YS', bien: 'Le Havre' },
  { de: /etcgestion\.fr|egiweb/i, type: 'Copropriété ETC Gestion', bien: 'Saint-Maurice' },
  { de: /citya\.com|matera\.eu/i, type: 'Copropriété', bien: 'Montévrain' },
  { de: /l-adb\.fr/i, type: 'Copropriété L\'ADB', bien: 'Courbevoie' },
  { de: /cleerz/i, type: 'Cleerz', bien: 'Courbevoie' },
  { de: /conciergeriearlesienne\.com/i, type: 'Conciergerie arlésienne', bien: 'Arles' },
  { de: /agglo-accm|\baccm\b/i, type: 'Eau ACCM', bien: 'Arles' },
  { de: /lehavremetro|le havre seine m[ée]tropole|lehavre\.fr/i, type: 'Eau', bien: 'Le Havre' },
  { de: /ohm-energie\.com/i, type: 'Électricité OHM', bien: parContrat },
  { de: /\baxa\b|axa\.fr/i, type: 'Assurance AXA', bien: parContrat, sinonIgnorer: true, sujet: /avis d.[ée]ch[ée]ance|attestation|cotisation|contrat/i },
  { de: /redbysfr|red by sfr/i, type: 'Box RED by SFR', bien: 'Arles' },
  { de: /orange\.(fr|com)/i, type: 'Box Orange', bien: (t) => (/9078470130/.test(t) ? 'Courbevoie' : null), sinonIgnorer: true, sujet: /facture/i }
];

const BIEN_DOSSIER = { 'Le Havre': 'Le Havre', 'Montévrain': 'Montévrain', 'Saint-Maurice': 'Saint-Maurice', 'Arles': 'Arles', 'Courbevoie': 'Courbevoie' };
const VRAI_DOC = (pj) => !pj.inline && !pj.image && /\.(pdf|docx?|xlsx?|csv|msg|zip)$/i.test(pj.nom || '');
const adresse = (m) => `${((m.from || {}).emailAddress || {}).address || ''} ${((m.from || {}).emailAddress || {}).name || ''}`;
const jourParis = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(iso));

// Décide où va un mail (sans réseau) : { regle, bien, dossier } ou null si le mail n'est pas un mail LMNP
export function destination(m, texte = '') {
  const de = adresse(m);
  const r = REGLES.find((x) => x.de.test(de));
  if (!r) return null;
  if (r.sujet && !r.sujet.test(m.subject || '')) return null;
  const tout = `${m.subject || ''} ${texte}`;
  const an = Number(jourParis(m.receivedDateTime).slice(0, 4));
  if (r.pinel && r.pinel.test(tout) && !/\b00433\b/.test(tout)) return { regle: r, bien: 'Montévrain F2 (Pinel, hors LMNP)', dossier: PINEL };
  const bien = typeof r.bien === 'function' ? r.bien(tout) : r.bien;
  if (!bien && r.sinonIgnorer) return null; // ex. une assurance AXA perso (voiture) : pas un document LMNP
  if (!bien) return { regle: r, bien: null, dossier: `${dossierAn(an)}/Justificatifs à classer` };
  return { regle: r, bien, dossier: `${dossierAn(an)}/${BIEN_DOSSIER[bien]}` };
}

export function nomFichier(m, dest, pj) {
  const ext = (/\.[a-z0-9]+$/i.exec(pj.nom || '') || ['.pdf'])[0].toLowerCase();
  const base = String(pj.nom || '').replace(/\.[a-z0-9]+$/i, '').replace(/[\\/:*?"<>|#%]/g, '-').slice(0, 60);
  return `${jourParis(m.receivedDateTime)} - ${dest.regle.type} (${base}) - ${dest.bien || 'à classer'}${ext}`;
}

// mails : messages Outlook (id, subject, from, receivedDateTime, hasAttachments, internetMessageId, bodyPreview)
// etat : objet persistant du tri (garde la liste des mails déjà rangés)
export async function rangerMailsLMNP(at, mails, etat) {
  const faits = new Set(etat.lmnpFaits || []);
  const ranges = [], aClasser = [], echecs = [];
  const depuis = Math.max(new Date(DEBUT_COLLECTE).getTime(), Date.now() - 14 * 86400000);
  const cands = mails.filter((m) => m.hasAttachments && new Date(m.receivedDateTime).getTime() >= depuis
    && !faits.has(cleMail(m)) && REGLES.some((r) => r.de.test(adresse(m))));
  for (const m of cands.slice(0, 10)) {
    try {
      let texte = String(m.bodyPreview || '');
      const r = await fetch(`${G}/me/messages/${encodeURIComponent(m.id)}?$select=body`, { headers: { Authorization: 'Bearer ' + at, Prefer: 'outlook.body-content-type="text"' } });
      if (r.ok) texte = (((await r.json()).body || {}).content || texte).slice(0, 20000);
      const pjs = (await listerPJ(at, m.id)).filter(VRAI_DOC);
      const dest = destination(m, texte + ' ' + pjs.map((p) => p.nom).join(' '));
      faits.add(cleMail(m));
      if (!dest || !pjs.length) continue;
      for (const pj of pjs) {
        const d = await fetch(`${G}/me/messages/${encodeURIComponent(m.id)}/attachments/${encodeURIComponent(pj.id)}/$value`, { headers: { Authorization: 'Bearer ' + at } });
        if (!d.ok) throw new Error('téléchargement ' + d.status);
        const nom = nomFichier(m, dest, pj);
        await envoyerOneDrive(at, dest.dossier, nom, Buffer.from(await d.arrayBuffer()));
        (dest.bien ? ranges : aClasser).push(nom);
      }
    } catch (e) {
      if (e.reconnect) throw e;
      faits.delete(cleMail(m)); // réessayé au prochain passage
      echecs.push(`${String(m.subject || '').slice(0, 40)} : ${e.message}`);
    }
  }
  etat.lmnpFaits = [...faits].slice(-200);
  return { ranges, aClasser, echecs };
}
