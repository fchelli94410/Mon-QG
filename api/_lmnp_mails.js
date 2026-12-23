// Outil LMNP — collecte automatique (09/11) : les pièces jointes des mails des gestionnaires, syndics et fournisseurs
// des biens LMNP sont rangées toutes seules dans OneDrive (LMNPaa/<bien>), sous le nom « AAAA-MM-JJ - Document - Bien ».
// Règles fixes : l'expéditeur (et, si besoin, un numéro de contrat lu dans le mail) donne le bien. Pas d'IA.
// En cas de doute : « LMNPaa/Justificatifs à classer » (rien n'est perdu, rien n'est jamais supprimé ni écrasé).
import crypto from 'node:crypto';
import { listerPJ, envoyerOneDrive, lireContenu, textePDFBrut } from './_pj.js';
import { nomRange } from './_nom_range.js'; // 07/12 (COL19) : nom unique « AAAA-MM-JJ - Émetteur - Type - 12,34 EUR - Entité »
import { LMNP as CONFIG_LMNP, BOITES, CABINET, dossierProfil, PROFIL, SOCIETES_TENUES, SOCIETE_ABONNEMENTS } from './_config.js'; import { siLu } from './_prive.js';
import { racineFrais, dossierFraisDu } from './_boite.js'; import { mentionsPiece } from './_compta_cibler.js'; // 08/12 : mail = pièce seulement avec vendeur, date, montant, numéro
// empreinte courte d'un mail (l'état du tri est gardé dans Notion : il doit rester petit)
const cleMail = (m) => crypto.createHash('sha1').update(String(m.internetMessageId || m.id)).digest('base64').slice(0, 10);

const G = 'https://graph.microsoft.com/v1.0';
// 04/12 : gestionnaires, syndics, fournisseurs, n° de contrat et dossiers : config/lmnp.json (« collecteMails », champs des biens)
const CM = CONFIG_LMNP.collecteMails;
const LMNP = CONFIG_LMNP.chemins.LMNP;
const dossierAn = (an) => CONFIG_LMNP.chemins.COMPTA.replace('{aa}', String(an).slice(2));
const PINEL = CM.pinel.dossier;
export const DEBUT_COLLECTE = CM.debut; // avant : déjà rangé à la main

// Numéros de contrat / compteur (fiche « LMNP - Accès et contacts ») → bien
const CONTRATS = CM.contrats;
const parContrat = (texte) => { for (const [re, bien] of CONTRATS) if (re.test(texte)) return bien; return null; };

// Une règle : expéditeur (adresse ou nom) → type de document et bien (fixe, ou lu dans le texte)
// 15/12 (D196) : { parIdentifiant: { motif, plateforme } } : le numéro lu par le motif (1er groupe) donne le bien dont
// « nuits › <plateforme> » le contient (ex. « Identifiant de l'hébergement : 6526564 » d'une facture Booking) ; inconnu = null
// (relecture D196) tous les numéros du texte sont lus : un seul bien trouvé = ce bien ; aucun, inconnu ou plusieurs = null
export const bienParIdentifiant = (p) => (t) => {
  const tous = new RegExp(p.motif.source, p.motif.flags.includes('g') ? p.motif.flags : p.motif.flags + 'g');
  const ids = [...new Set([...String(t || '').matchAll(tous)].map((x) => x[1]))];
  if (!ids.length) return null;
  const biens = ids.map((id) => CONFIG_LMNP.biens.find((y) => (((y.nuits || {})[p.plateforme]) || []).map(String).includes(id)));
  if (biens.some((b) => !b)) return null;
  const noms = [...new Set(biens.map((b) => b.nomCourt))];
  return noms.length === 1 ? noms[0] : null;
};
const bienDeRegle = (b) => (b === 'parContrat' ? parContrat : b && typeof b === 'object' && b.parIdentifiant ? bienParIdentifiant(b.parIdentifiant) : b && typeof b === 'object' && b.siTexte ? (t) => (b.siTexte.test(t) ? b.alors : null) : b);
export const REGLES = siLu(() => CM.regles.map((r) => ({ ...r, bien: bienDeRegle(r.bien) }))); // lot 72g : deux expéditeurs privés, arrêt à l'usage sans eux

const BIEN_DOSSIER = { ...Object.fromEntries(CONFIG_LMNP.biens.filter((b) => b.type === 'bien').map((b) => [b.nomCourt, b.nomCourt])), Commun: 'Commun' }; // « Commun » : relevés de plateformes qui couvrent plusieurs biens
// 09/11 (décision de Franck) : TOUTES les pièces jointes reçues sont rangées, quel que soit l'expéditeur.
// Hors règles LMNP : « 04 - Quotidien/Pièces jointes reçues/AAAA-MM » (photos de tickets comprises, pas les logos ni signatures)
// Audit 3 (M-1) : plus de liste d'extensions, tout est rangé sauf les logos et les fichiers techniques.
// Audit 4 (M2) : une photo « incrustée » de 2 Mo (Apple Mail) ou un ticket de 25 Ko étaient écartés sans trace. Un logo est
// maintenant une image CITÉE dans le corps HTML (« cid: ») ET petite (< 30 Ko). (F2) Fichiers techniques écartés : signature
// S/MIME (.p7s, .p7m de signature seule), winmail.dat, invitation .ics, carte .vcf. Tout ce qui est écarté est dit (ignores).
const TECHNIQUE = (pj) => {
  const n = String(pj.nom || '').toLowerCase(), t = String(pj.type || '').toLowerCase();
  if (/\.p7s$/.test(n) || /pkcs7-signature/.test(t)) return 'signature électronique (S/MIME)';
  if (n === 'winmail.dat' || /ms-tnef/.test(t)) return 'winmail.dat (fichier technique Outlook)';
  if (/\.ics$/.test(n) || /text\/calendar/.test(t)) return 'invitation agenda (.ics)';
  if (/\.vcf$/.test(n) || /vcard/.test(t)) return 'carte de visite (.vcf)';
  return '';
};
const petiteCitee = (pj) => !!(pj.image && pj.cid && (pj.taille_ko || 0) < 30);
export const cidsDuCorps = (html) => new Set([...String(html || '').matchAll(/cid:([^"'\s>)]+)/gi)].map((x) => x[1].toLowerCase()));
export function trierPJ(toutes, cids = new Set()) {
  const gardees = [], ignores = [];
  for (const pj of toutes) {
    const pourquoi = TECHNIQUE(pj) || (petiteCitee(pj) && cids.has(String(pj.cid).toLowerCase()) ? 'logo ou image de signature (citée dans le mail, moins de 30 Ko)' : '');
    if (pourquoi) ignores.push({ nom: pj.nom, pourquoi }); else gardees.push(pj);
  }
  return { gardees, ignores };
}
export const ESSAIS_MAX = 10; // audit 4 (M1) : essais ratés d'un mail avant abandon compté et dit (jamais de sortie par l'âge)
export const RECUES = dossierProfil('recues'); // 07/12 (T13) : config/profil.json › dossiers
export const DEBUT_TOUT = CM.debutTout || CM.debut; // 07/12 (T13) : config/lmnp.json › collecteMails.debutTout
const adresse = (m) => `${((m.from || {}).emailAddress || {}).address || ''} ${((m.from || {}).emailAddress || {}).name || ''}`;
const jourParis = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(iso));

// 18/11 : les comptables (Fideliance, Panda Services) écrivent sur plusieurs sujets à la fois (LMNP, FCI, Chelsy Invest, impôts perso) :
// le sujet du mail ne suffit pas. Chaque PDF est LU (Gemini, puis Claude) et rangé selon son contenu.
export const COMPTABLE = CM.comptables;
export const DOSSIERS_COMPTA = CM.dossiersCompta; // config/lmnp.json
const MARQUES = [
  ['LMNP', new RegExp(CM.motsLmnp, 'gi')], // mots qui désignent le LMNP et ses biens : config/lmnp.json
  ...CM.marquesCompta.map(([nom, re, f]) => [nom, new RegExp(re, f + 'g')])
];
// Le sujet qui revient le plus dans le texte ; null si aucun ou ex aequo (rien n'est deviné)
export function sujetCompta(texte) {
  const t = String(texte || '');
  const sc = MARQUES.map(([nom, re]) => [nom, (t.match(re) || []).length]).sort((a, b) => b[1] - a[1]);
  return sc[0][1] > 0 && sc[0][1] > sc[1][1] ? sc[0][0] : null;
}

// Décide où va un mail (sans réseau) : { regle, bien, dossier } ou null si le mail n'est pas un mail LMNP
// 18/11 : expéditeur inconnu mais « LMNP » dans le sujet ou le nom d'une pièce jointe -> dossier LMNP quand même
// (le bien si un seul bien est nommé, sinon « Justificatifs à classer »). Le corps du mail n'est pas lu : trop de faux positifs.
const NOMS_BIENS = CONFIG_LMNP.biens.filter((b) => b.nomDansMail).map((b) => [b.nomDansMail, b.nomCourt]);
const MOT_LMNP = { de: /./, type: 'Document LMNP' };
export function destination(m, texte = '', nomsPJ = '', pdf = '') { // pdf (D281) : texte de la pièce, seul lu par une règle « parPiece »
  const de = adresse(m);
  const r = REGLES.find((x) => x.de.test(de));
  const parMot = () => {
    const vu = `${m.subject || ''} ${nomsPJ}`;
    if (!/lmnp/i.test(vu)) return null;
    const an = Number(jourParis(m.receivedDateTime).slice(0, 4));
    const biens = NOMS_BIENS.filter(([re]) => re.test(vu)).map(([, b]) => b);
    if (biens.length === 1) return { regle: MOT_LMNP, bien: biens[0], dossier: `${dossierAn(an)}/${BIEN_DOSSIER[biens[0]]}` };
    return { regle: MOT_LMNP, bien: null, dossier: `${dossierAn(an)}/Justificatifs à classer` };
  };
  if (!r) return parMot();
  if (r.sujet && !r.sujet.test(m.subject || '')) return null;
  const tout = `${m.subject || ''} ${texte}`;
  const an = Number(jourParis(m.receivedDateTime).slice(0, 4));
  if (r.pinel && r.pinel.test(tout) && !CM.pinel.sauf.test(tout)) return { regle: r, bien: CM.pinel.bien, dossier: PINEL };
  const lu = r.parPiece ? pdf : tout; // jamais le corps du mail : il peut citer une autre année ou un autre prêt
  const bien = typeof r.bien === 'function' ? r.bien(lu) : r.bien;
  // D281 : « parPiece » (attestation BRED) : pièce non reconnue = tri habituel ; l'année écrite dans le PDF va dans le nom et
  // choisit le dossier (jamais la date du mail) ; année pas lue = à classer
  if (!bien && r.parPiece) return parMot();
  if (bien && r.annee) {
    const a = r.annee.exec(lu);
    return a ? { regle: { ...r, type: `${r.type} ${a[1]}` }, bien, dossier: `${dossierAn(Number(a[1]))}/${BIEN_DOSSIER[bien]}` } : { regle: r, bien: null, dossier: `${dossierAn(an)}/Justificatifs à classer` };
  }
  if (!bien && r.sinonIgnorer) return null; // ex. une assurance AXA perso (voiture) : pas un document LMNP
  // D196 : « typeSelonTexte » : type plus précis si le texte (PDF compris) le dit (« Commission » d'une facture Booking du mois)
  const rt = r.typeSelonTexte && r.typeSelonTexte.motif.test(tout) ? { ...r, type: r.typeSelonTexte.type } : r;
  if (!bien) return { regle: rt, bien: null, dossier: `${dossierAn(an)}/Justificatifs à classer` };
  return { regle: rt, bien, dossier: `${dossierAn(an)}/${BIEN_DOSSIER[bien]}` };
}

// 04/12 (audit LMNP-H2) : le type de la règle (« Relevé de gérance Poulet ») n'est mis dans le nom que si le nom de la pièce jointe
// est bien ce document (mêmes mots qu'un document attendu du bien que ce type reconnaîtrait) ; sinon (« Devis plomberie » envoyé par
// l'agence) le fichier est nommé « Pièce jointe à classer » : il ne valide aucun document et Franck dit ce que c'est.
const DOCS_DU_BIEN = Object.fromEntries(CONFIG_LMNP.biens.filter((b) => b.type === 'bien').map((b) => [b.nomCourt, b.docs || []]));
export function typeConfirme(type, bien, nomPj) {
  const docs = (DOCS_DU_BIEN[bien] || []).filter((d) => d.mots && d.freq !== 'unique' && d.mots.test(String(type || '')));
  if (!docs.length) return true; // le type ne valide aucun document attendu : sans risque
  const n = String(nomPj || '').normalize('NFC');
  if (docs.some((d) => d.mots.test(n))) return true;
  // ou un mot du type lui-même dans le nom de la pièce jointe (« releve 10-2026 » envoyé par l'agence = « Relevé de gérance »)
  const mots = (t) => new Set(String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 4));
  const deType = mots(type);
  return [...mots(n)].some((w) => deType.has(w));
}
export function nomFichier(m, dest, pj) {
  const ext = (/\.[a-z0-9]+$/i.exec(pj.nom || '') || ['.pdf'])[0].toLowerCase();
  const base = String(pj.nom || '').replace(/\.[a-z0-9]+$/i, '').replace(/[\\/:*?"<>|#%]/g, '-').slice(0, 60);
  // 15/12 (D196) : règle « typeSur » (facture Booking) : expéditeur, sujet et bien lu dans le PDF suffisent, le nom
  // technique de la pièce (« invoice-1670173451 ») ne fait pas tomber le type
  const type = !dest.bien || dest.regle.typeSur || typeConfirme(dest.regle.type, dest.bien, base) ? dest.regle.type : 'Pièce jointe à classer';
  return `${jourParis(m.receivedDateTime)} - ${type} (${base}) - ${dest.bien || 'à classer'}${ext}`;
}

// Audit 4 (M1) : un mail avec pièce jointe est à collecter dès le début de la collecte (plus de fenêtre de 14 jours d'où il
// sortait en silence) ; il ne sort de la liste que collecté ou abandonné (compté, dit). Même règle pour la garde du tri.
const debutDe = (m) => (REGLES.some((r) => r.de.test(adresse(m))) ? DEBUT_COLLECTE : DEBUT_TOUT);
export const aCollecter = (m) => !!(m && m.hasAttachments && Date.parse(m.receivedDateTime) >= Date.parse(debutDe(m)));
const hPj = (pj) => crypto.createHash('sha1').update(String(pj.id)).digest('base64').slice(0, 6);
// Audit 4 (M3) : deux pièces d'un mail au même nom (« RE: Charges.eml » x 2) : la 2e prend « (n) » (n = rang de la pièce), pas
// le « nom 1 » de OneDrive qui devenait « nom 2 », « nom 3 » à chaque réessai. Toujours le même nom pour la même pièce.
export function nomsDistincts(cibles) {
  const vus = new Set();
  return cibles.map((c, i) => {
    const k = (c.dossier + '/' + c.nom).toLowerCase();
    if (!vus.has(k)) { vus.add(k); return c; }
    const ext = (/\.[a-z0-9]+$/i.exec(c.nom) || [''])[0];
    return { ...c, nom: `${c.nom.slice(0, c.nom.length - ext.length)} (${i + 1})${ext}` };
  });
}

// mails : messages Outlook (id, subject, from, receivedDateTime, hasAttachments, internetMessageId, bodyPreview)
// etat : objet persistant du tri (garde la liste des mails déjà rangés)
export async function rangerMailsLMNP(at, mails, etat, { debutTri = Date.now() } = {}) {
  const faits = new Set(etat.lmnpFaits || []);
  const ranges = [], aClasser = [], autres = [], echecs = [], chemins = []; // chemins : « dossier/nom » de chaque fichier déposé (écrit au journal)
  const liens = []; // 16/11 23 h : { mid, chemin } -> le journal des mails de l'appli dit où la pièce jointe de CE mail a été rangée
  const ignores = [], abandonnes = []; // audit 4 : pièces écartées (logo, fichier technique) et mails abandonnés après ESSAIS_MAX essais
  // Audit 4 (M1) : essais ratés comptés par mail ; au 10e, le mail est abandonné (noté fait, dit dans « abandonnes » et le résumé du tri)
  const essais = { ...(etat.lmnpEssais || {}) };
  const rater = (m, msg) => {
    const c = cleMail(m), n = (essais[c] || 0) + 1, quoi = `${String(m.subject || '').slice(0, 40)} : ${msg}`;
    if (n < ESSAIS_MAX) { essais[c] = n; echecs.push(quoi); return; }
    delete essais[c]; faits.add(c); abandonnes.push(`${quoi} (abandonné après ${n} essais)`);
  };
  const reussi = (m) => { delete essais[cleMail(m)]; };
  const vus = new Set();
  // 18/11 : lecture des PDF des comptables seulement en début de passage (la fonction a 60 s en tout)
  const finLecture = debutTri + 15000;
  const comptaFaits = new Set(etat.comptaFaits || []);
  const comptaEssais = etat.comptaEssais || {};
  const pjFaites = new Set(etat.pjFaites || []); // audit 4 (M3) : pièces déjà rangées d'un mail pas fini (mail + pièce), sautées au réessai
  let reportes = 0, lectures = 0;
  const parDate = (a, b) => String(a.receivedDateTime).localeCompare(String(b.receivedDateTime)); // les plus anciens d'abord
  // 12/11 : frais connus (reçus Navigo…) : le justificatif EST le mail (la pièce jointe n'est qu'un logo) ->
  // le mail entier (.eml) va dans « FRAIS AAAA/MMAA » de la société, une seule fois par mail
  const fraisFaits = new Set(etat.fraisFaits || []);
  const fraisCands = mails.filter((x) => fraisConnu(x) && !fraisFaits.has(cleMail(x)) && !faits.has(cleMail(x)) && Date.parse(x.receivedDateTime) >= Date.parse(DEBUT_TOUT)).sort(parDate);
  for (const m of fraisCands.slice(0, 10)) {
    try {
      const r = await fetch(`${G}/me/messages/${encodeURIComponent(m.id)}/$value`, { headers: { Authorization: 'Bearer ' + at } });
      if (!r.ok) throw new Error('mail ' + r.status);
      const f = /** @type {any} */ (fraisConnu(m)); // non nul : filtré juste au-dessus
      // 20/11 (audit) : abonnements de FCI (Anthropic, OpenAI, OVH, Microsoft, Hostinger) : la facture PDF jointe si elle existe,
      // sinon le mail entier (.eml), comme Navigo
      // 04/12 (audit 5, M3) : plus de plafond silencieux (3 PDF) : chaque PDF est rangé une seule fois (pjFaites, réessai sans doublon) ;
      // pièce non PDF (CSV…) ou technique : dite dans « ignores » avec la raison ; temps de la fonction dépassé : le reste est reporté
      // (« reportes ») et le mail n'est pas noté fait. Le mail n'est fait que si tout est rangé ou tracé.
      const liste = f.pj && m.hasAttachments ? await listerPJ(at, m.id) : [];
      const tri = trierPJ(liste.filter((pj) => !pj.inline));
      const pdfs = tri.gardees.filter((pj) => /\.pdf$/i.test(pj.nom || ''));
      if (pdfs.length) {
        const sujet = String(m.subject || '').slice(0, 60);
        for (const x of tri.ignores) ignores.push({ mail: sujet, ...x });
        for (const pj of tri.gardees.filter((x) => !pdfs.includes(x))) ignores.push({ mail: sujet, nom: pj.nom, pourquoi: 'frais : seule la facture PDF est rangée, pièce non PDF laissée dans le mail' });
        let reste = 0;
        for (const pj of pdfs) {
          const cle = cleMail(m) + hPj(pj);
          if (pjFaites.has(cle)) continue;
          if (Date.now() > debutTri + 40000) { reste++; continue; }
          const d = await fetch(`${G}/me/messages/${encodeURIComponent(m.id)}/attachments/${encodeURIComponent(pj.id)}/$value`, { headers: { Authorization: 'Bearer ' + at } });
          if (!d.ok) throw new Error('téléchargement ' + d.status);
          const nom = nomFrais(m, pj, f, pdfs.length > 1 ? pj : null);
          await envoyerOneDrive(at, dossierFrais(m, f), nom, Buffer.from(await d.arrayBuffer()));
          chemins.push(`${dossierFrais(m, f)}/${nom}`); liens.push({ mid: m.id, chemin: chemins[chemins.length - 1] });
          autres.push(nom); pjFaites.add(cle);
        }
        if (reste) { reportes += reste; continue; }
        for (const pj of pdfs) pjFaites.delete(cleMail(m) + hPj(pj));
      } else {
        // 08/12 (go de Franck) : abonnement sans PDF joint : le mail n'est gardé comme pièce que s'il porte vendeur, date, montant
        // et numéro (« votre facture est disponible » = notification, écartée et dite ; avant : rangée comme facture, ex. Hostinger)
        if (f.pj) {
          const rc = await fetch(`${G}/me/messages/${encodeURIComponent(m.id)}?$select=body`, { headers: { Authorization: 'Bearer ' + at, Prefer: 'outlook.body-content-type="text"' } });
          if (!rc.ok) throw new Error('corps du mail ' + rc.status);
          const p = mentionsPiece(`${m.subject || ''}\n${((await rc.json()).body || {}).content || ''}`, { vendeur: f.libelle });
          if (!p.ok) {
            ignores.push({ mail: String(m.subject || '').slice(0, 60), nom: 'mail', pourquoi: `notification, pas une facture (manque ${p.manque.join(', ')})` });
            fraisFaits.add(cleMail(m)); vus.add(cleMail(m)); faits.add(cleMail(m)); reussi(m);
            continue;
          }
        }
        const nom = nomFrais(m, { nom: 'mail.eml' }, f);
        await envoyerOneDrive(at, dossierFrais(m, f), nom, Buffer.from(await r.arrayBuffer()));
        chemins.push(`${dossierFrais(m, f)}/${nom}`); liens.push({ mid: m.id, chemin: chemins[chemins.length - 1] });
        autres.push(nom);
      }
      fraisFaits.add(cleMail(m)); vus.add(cleMail(m)); faits.add(cleMail(m)); reussi(m);
    } catch (e) { if (e.reconnect) throw e; rater(m, 'frais : ' + e.message); }
  }
  etat.fraisFaits = [...fraisFaits].slice(-200);
  const cands = mails.filter((m) => {
    if (!aCollecter(m) || faits.has(cleMail(m)) || vus.has(cleMail(m))) return false;
    if (fraisConnu(m)) return false; // rangé par la boucle des frais (réessayé au passage suivant si elle a échoué)
    vus.add(cleMail(m));
    return true;
  }).sort(parDate);
  for (const m of cands.slice(0, 20)) {
    const pjsDuMail = []; // clés des pièces rangées ce passage (oubliées quand le mail est fini)
    try {
      let texte = String(m.bodyPreview || '');
      const r = await fetch(`${G}/me/messages/${encodeURIComponent(m.id)}?$select=body`, { headers: { Authorization: 'Bearer ' + at, Prefer: 'outlook.body-content-type="text"' } });
      if (!r.ok) throw new Error('texte du mail ' + r.status); // audit 3 : texte illisible ≠ texte vide (le bien se lit parfois dans le corps)
      texte = (((await r.json()).body || {}).content || texte).slice(0, 20000);
      const liste = await listerPJ(at, m.id);
      // audit 4 (M2) : petite image avec un contentId → le corps HTML dit si elle y est citée (logo) ou non (vraie pièce)
      let cids = new Set();
      if (liste.some(petiteCitee)) {
        const h = await fetch(`${G}/me/messages/${encodeURIComponent(m.id)}?$select=body`, { headers: { Authorization: 'Bearer ' + at, Prefer: 'outlook.body-content-type="html"' } });
        if (!h.ok) throw new Error('corps HTML du mail ' + h.status);
        cids = cidsDuCorps((((await h.json()).body || {}).content || ''));
      }
      const tri = trierPJ(liste, cids);
      for (const x of tri.ignores) ignores.push({ mail: String(m.subject || '').slice(0, 60), ...x });
      const toutes = tri.gardees;
      const pjsLmnp = toutes.filter((pj) => !pj.image); // documents (pas les photos) : lus par les comptables, cités pour la règle LMNP
      const nomsPJ = pjsLmnp.map((p) => p.nom).join(' ');
      const facC = factureConnue(m, texte);
      if (!facC && COMPTABLE.test(adresse(m)) && pjsLmnp.length) {
        // une pièce jointe lue par passage au plus (lire un PDF prend 10 à 30 s) ; les autres aux passages suivants
        // après 3 passages sans pouvoir lire : rangée d'après son nom, le sujet et le texte du mail (jamais en boucle)
        let reste = 0;
        for (const pj of toutes) { // audit 3 : toutes les pièces du mail (photos comprises), pas seulement les documents
          const cle = cleMail(m) + hPj(pj);
          if (comptaFaits.has(cle)) continue;
          const nEssais = comptaEssais[cle] || 0;
          const peutLire = lectures < 1 && Date.now() < finLecture;
          if (!peutLire && nEssais < 3) { comptaEssais[cle] = nEssais + 1; reste++; continue; }
          const d = await fetch(`${G}/me/messages/${encodeURIComponent(m.id)}/attachments/${encodeURIComponent(pj.id)}/$value`, { headers: { Authorization: 'Bearer ' + at } });
          if (!d.ok) throw new Error('téléchargement ' + d.status);
          const buf = Buffer.from(await d.arrayBuffer());
          let lu = '', typeLu = '';
          const pdf = /\.pdf$/i.test(pj.nom || '') || /pdf/i.test(pj.type || '');
          const xml = /\.xml$/i.test(pj.nom || ''); // 06/12 (COL10) : facture électronique UBL ou CII, lue dans son XML
          if (peutLire && (pdf || xml || /^image\//i.test(pj.type || ''))) {
            lectures++;
            const r2 = /** @type {any} */ (await lireContenu(pdf ? 'application/pdf' : xml ? 'application/xml' : pj.type, buf, { fin: Date.now() + 40000, nom: pj.nom || '' }));
            if (!r2.erreur) { lu = [r2.type, r2.emetteur, r2.bien_ou_sujet, r2.resume, r2.texte].join(' '); typeLu = r2.type || ''; }
          }
          // le contenu du document d'abord ; s'il ne tranche pas : le nom du fichier, le sujet, puis le texte du mail
          const quoi = sujetCompta(lu) || sujetCompta(pj.nom) || sujetCompta(m.subject) || sujetCompta(texte);
          const dossier = quoi ? DOSSIERS_COMPTA[quoi] : `${RECUES}/${jourParis(m.receivedDateTime).slice(0, 7)}`;
          const nom = typeLu ? nomCompta(m, pj, typeLu, quoi) : nomRecu(m, pj);
          await envoyerOneDrive(at, dossier, nom, buf);
          (quoi ? ranges : autres).push(nom);
          chemins.push(`${dossier}/${nom}`); liens.push({ mid: m.id, chemin: chemins[chemins.length - 1] });
          comptaFaits.add(cle); delete comptaEssais[cle];
        }
        if (reste) reportes += reste; else { faits.add(cleMail(m)); reussi(m); }
        continue;
      }
      // 15/12 (D196) : règle « lirePdf » (facture Booking) : le texte des PDF joints (couche texte, gratuit, sans IA) est ajouté
      // au texte du mail pour y lire le bien ; PDF sans texte : le bien reste inconnu (« Justificatifs à classer »)
      const regleDe = REGLES.find((x) => x.de.test(adresse(m)));
      // (relecture D196) seulement si le sujet de la règle est bon ; temps de la fonction compté ; PDF gardé pour l'envoi
      let textePdfs = '';
      const pdfLus = new Map(), textes = new Map(); // D281 : texte de chaque PDF (règle « parPiece »)
      if (regleDe && regleDe.lirePdf && (!regleDe.sujet || regleDe.sujet.test(m.subject || ''))) {
        if (Date.now() > debutTri + 40000) { reportes++; continue; } // lu au passage suivant (mail pas noté fait)
        for (const pj of pjsLmnp.filter((x) => /\.pdf$/i.test(x.nom || '') || /pdf/i.test(x.type || ''))) {
          const d = await fetch(`${G}/me/messages/${encodeURIComponent(m.id)}/attachments/${encodeURIComponent(pj.id)}/$value`, { headers: { Authorization: 'Bearer ' + at } });
          if (!d.ok) throw new Error('lecture du PDF ' + d.status);
          const buf = Buffer.from(await d.arrayBuffer());
          pdfLus.set(pj.id, buf);
          const lu = (await textePDFBrut(buf)).join('\n');
          textePdfs += ' ' + lu; textes.set(pj.id, lu);
        }
      }
      const dest = destination(m, texte + ' ' + nomsPJ + textePdfs, nomsPJ, textePdfs);
      const fac = dest ? null : facC;
      // audit 3 : mail LMNP aussi : toutes ses pièces (photos comprises). Audit 4 (M3) : dossier et nom de chaque pièce choisis
      // d'abord (sans réseau), noms rendus distincts dans le mail, puis chaque pièce rangée une seule fois (pjFaites).
      const destMail = dest;
      const cibles = nomsDistincts(toutes.map((pj) => {
        const dest = regleDe && regleDe.parPiece ? destination(m, texte, nomsPJ, textes.get(pj.id) || '') : destMail;
        const fp = !dest && !fac ? fiscalPerso(m, pj) : null;
        if (dest) return { pj, dossier: dest.dossier, nom: nomFichier(m, dest, pj), liste: dest.bien ? ranges : aClasser };
        if (fac) return { pj, dossier: fac.dossier, nom: nomFacture(m, fac, pj), liste: ranges };
        if (fp) return { pj, dossier: fp.dossier, nom: nomFiscal(m, pj, fp), liste: ranges };
        return { pj, dossier: `${RECUES}/${jourParis(m.receivedDateTime).slice(0, 7)}`, nom: nomRecu(m, pj), liste: autres };
      }));
      for (const c of cibles) {
        const cle = cleMail(m) + hPj(c.pj);
        if (pjFaites.has(cle)) continue;
        let buf = pdfLus.get(c.pj.id); // D196 : PDF déjà téléchargé pour sa lecture
        if (!buf) {
          const d = await fetch(`${G}/me/messages/${encodeURIComponent(m.id)}/attachments/${encodeURIComponent(c.pj.id)}/$value`, { headers: { Authorization: 'Bearer ' + at } });
          if (!d.ok) throw new Error('téléchargement ' + d.status);
          buf = Buffer.from(await d.arrayBuffer());
        }
        await envoyerOneDrive(at, c.dossier, c.nom, buf);
        c.liste.push(c.nom);
        chemins.push(`${c.dossier}/${c.nom}`); liens.push({ mid: m.id, chemin: chemins[chemins.length - 1] });
        pjFaites.add(cle); pjsDuMail.push(cle);
      }
      faits.add(cleMail(m)); reussi(m);
      for (const c of cibles) pjFaites.delete(cleMail(m) + hPj(c.pj)); // mail fini : ses pièces n'ont plus besoin d'être retenues
    } catch (e) {
      if (e.reconnect) throw e;
      rater(m, e.message); // réessayé au prochain passage (pièces déjà rangées sautées), abandonné au 10e essai
      if (faits.has(cleMail(m))) for (const k of pjsDuMail) pjFaites.delete(k);
    }
  }
  const restants = Math.max(0, cands.length - 20) + Math.max(0, fraisCands.length - 10);
  if (!echecs.length && !restants && !reportes) etat.lmnpDernierOk = new Date(debutTri).toISOString();
  etat.lmnpFaits = [...faits].slice(-400);
  etat.comptaFaits = [...comptaFaits].slice(-200);
  etat.comptaEssais = Object.fromEntries(Object.entries(comptaEssais).slice(-50));
  if (pjFaites.size) etat.pjFaites = [...pjFaites].slice(-300); else delete etat.pjFaites;
  if (Object.keys(essais).length) etat.lmnpEssais = essais; else delete etat.lmnpEssais;
  // depuis : le plus ancien mail encore à collecter (la « fenêtre » part de lui)
  const enAttente = [...fraisCands, ...cands].filter((m) => !faits.has(cleMail(m))).sort(parDate);
  return { ranges, aClasser, autres, echecs, chemins, liens, reportes, restants, ignores, abandonnes, depuis: new Date(enAttente.length ? enAttente[0].receivedDateTime : debutTri).toISOString() };
}

// Frais connus : expéditeur -> société et libellé. Rangés dans « FRAIS AAAA/MMAA » de la société (habitude de Franck).
// 20/11 (audit) : + abonnements de FCI dont la facture arrive par mail (Anthropic, OpenAI, OVH, Microsoft, Hostinger),
// envoyés par le fournisseur ou par PayPal (reçu de paiement à l'un de ces fournisseurs).
// 20/11 (contre-audit) : le tri reçoit TOUTE la boîte (même sans pièce jointe) : seuls les vrais factures et reçus de paiement
// réussis sont pris. Relances, échecs de paiement, alertes, promos, remboursements, commandes sans facture : jamais.
const S_ABO = SOCIETE_ABONNEMENTS ? SOCIETE_ABONNEMENTS.court : '', FCI_214 = SOCIETE_ABONNEMENTS ? racineFrais(SOCIETE_ABONNEMENTS.nom) : null; // 07/12 (T13) : société des abonnements (config/gestion.json), dossier dans config/boites.json
// 20/11 (3e relecture) : « facture(s) » mais pas « facturation » ; reçus de paiement réussis (« payment successful », « a été payée », PayPal « paiement à »)
const VRAIE_FACTURE = /factures?\b|invoice|receipt|votre re[çc]u|re[çc]u (?:de |du |pour )?(?:votre |ton )?paiement|payment received|paiement re[çc]u|payment (?:was )?successful|paiement (?:r[ée]ussi|effectu[ée]|accept[ée])|a [ée]t[ée] pay[ée]e?|paiement (?:de [^à]{1,25})?(?:à|a)\s|payment (?:of [^\s]{1,15}(?: [A-Z]{3})? )?to\s/i;
const PAS_FACTURE = /[ée]chec|[ée]chou|failed|\bfail|declined|refus|action requise|action required|expir|renew now|relance|rappel|reminder|alerte|\balert|threshold|seuil|black friday|cyber monday|promo|(?<![\w#])-\s?\d+\s?%(?!\s*discount applied)|\d+\s?% de r[ée]duction|rembours|refund|vous avez re[çc]u|you(?:'ve| have) received|bon de commande|probl[èe]me de paiement|impay|overdue|past due|en attente de paiement|unpaid|upcoming|[àa] venir|informations? de facturation|adresse de facturation|pas pu [êe]tre pay|rejet|[ée]ch[ée]ance d[ée]pass[ée]e|travaux|perturbation|interrompu|newsletter|(?:annul|cancel)(?!.*(?:final invoice|facture finale|derni[èe]re facture))|en attente|\bpending\b|litige|dispute|en cours de traitement|(?<!pr[ée]l[èe]vement )autoris|pro.?forma|\bdevis\b|\bdue in\b(?! full)|arrive [àa] [ée]ch[ée]ance|free trial|\bpreview\b(?! features)|aper[çc]u de (?:votre |la )?facture|\d+\s?%\s?off|gr[èe]ve|concours|achetez|payez moins|[ée]conomisez|save up|introducing|nouveaut[ée]s?|(?:facturation|offre|d[ée]marche)s? (?:simplifi|all[ée]g)|factures? all[ée]g[ée]e|invoice your|impossible|suspendu|n'a pas pu|n’a pas pu|augment(?!ation de licences)|[ée]volu|gratuit|inscription|souscri(?:vez|re|bez)\b|mandat (?:[àa] signer|manquant|expir)|mode d'emploi|va changer|ce qui change|change de format|sondage|survey|webinar|votre avis|\barrive\b|devient|sera(?:nt)? (?:envoy|disponible|pr[ée]lev)|will (?:be charged|look)|is (?:changing|moving)|nouveau format|explained|\btips\b|heads up|coming soon|action needed|(?:billing |update your |email )address|contient une erreur|prochaine facture|next invoice|estimation|estimate|simulation|aper[çc]u/i;
const INFO_FACTURE = /^\W*(?:info(?:rmation)?s?|important|attention)\b|tarif|changes? to your|mise [àa] jour|modification|conditions|\bterms\b|politique|policy|\boffre|\boffer/i;
const UNE_FACTURE = /^\W*(?:\[[^\]]*\]\s*)?(?:facture|invoice|receipt|re[çc]u)\b|^\W*(?:\[[^\]]*\]\s*)?(?:(?![^:|–-]*(?:offre|offer|tarif|change|modif|mise [àa] jour|terms|conditions|plan|nouveau|new|info|important|attention|sondage|survey)\b)[^:|–-]{0,60}[:|–-]\s*)?(?:votre|your|la|the)\s+(?:facture|invoice|re[çc]u|receipt)\b|\b(?:votre|your)\s+(?:facture|invoice)\s+(?:est|is)\s+(?:disponible|pr[êe]te|ready|available)|\b(?:modification|rectification|correction) de votre facture|\b(?:facture|invoice)\s*(?:n[°o]\s*)?[A-Z_#-]*\d{3,}|re[çc]u (?:de |pour )?votre paiement|receipt for your payment|payment to\s/i;
const estFacture = (sujet) => VRAIE_FACTURE.test(sujet) && !PAS_FACTURE.test(sujet) && (!INFO_FACTURE.test(sujet) || UNE_FACTURE.test(sujet));
// Microsoft : seul l'abonnement Microsoft 365 Business / Entreprise de FCI (jamais Famille, Personnel, Store, Xbox, Minecraft, Rewards…)
const MS_PERSO = /famille|family|personnel|personal|\bstore\b|xbox|minecraft|rewards|surface|game ?pass|ebay|bing|skype/i;
const msPro = (vu) => /365|office/i.test(vu) && /\b(?:business|entreprises?|enterprise|E[35])\b/i.test(vu) && !MS_PERSO.test(vu);
// de : adresse de l'expéditeur (domaine du fournisseur, pas son nom affiché) ; marchand : nom du bénéficiaire dans un reçu PayPal
const DOMAINE = (d) => new RegExp(`@(?:[\\w-]+\\.)*(?:${d})(?![\\w.-])`, 'i'); // fin d'adresse : pas « ovh.com.phish.ru »
export const FRAIS = [
  { de: DOMAINE('iledefrance-mobilites\\.fr|ratp\\.fr'), sujet: /re[çc]u|justificatif|attestation|facture|rechargement.{0,25}(?:effectu|valid|confirm|r[ée]ussi)|^\W*votre rechargement\b|relev[ée] de consommation|avis de pr[ée]l[èe]vement|pr[ée]l[èe]vement.{0,25}(?:effectu|du \d|de \d|mensuel)|^\W*votre pr[ée]l[èe]vement (?:navigo|du|de)\b(?!.{0,30}augment)|^\W*votre (?:achat|forfait)\b.{0,40}(?:effectu|valid|confirm|enregistr|pay|r[ée]gl)|confirmation d(?:e (?:votre |l')?|'|’)(?:achat|paiement|commande)|achat.{0,25}(?:effectu|valid|confirm)|paiement.{0,20}(?:accept|effectu|valid|confirm)|commande.{0,35}(?:enregistr|confirm|valid)/i, societe: S_ABO, libelle: 'Navigo', dossier: FCI_214 },
  { de: DOMAINE('anthropic\\.com'), marchand: 'anthropic', societe: S_ABO, libelle: 'Anthropic (abonnement Claude)', dossier: FCI_214, pj: true },
  { de: DOMAINE('openai\\.com'), marchand: 'openai', societe: S_ABO, libelle: 'OpenAI (ChatGPT)', dossier: FCI_214, pj: true },
  { de: DOMAINE('ovh(?:cloud)?\\.(?:com|net|fr|ca|eu)'), marchand: 'ovh', societe: S_ABO, libelle: 'OVH', dossier: FCI_214, pj: true },
  { de: DOMAINE('microsoft\\.com|microsoftonline\\.com'), marchand: 'microsoft', verifie: msPro, societe: S_ABO, libelle: 'Microsoft 365', dossier: FCI_214, pj: true },
  { de: DOMAINE('hostinger\\.(?:com|fr)'), marchand: 'hostinger', societe: S_ABO, libelle: 'Hostinger', dossier: FCI_214, pj: true }
];
// COL15 (contre-relecture 1) : seulement les vrais domaines PayPal (liste fermée, config/boites.json › domainesPaypal) et leurs
// sous-domaines (e.paypal.com) ; plus jamais « paypal.<n'importe quelle fin> ». Lu sur l'adresse seule, jamais le nom affiché.
const PAYPAL = new RegExp(`@(?:[\\w-]+\\.)*(?:${BOITES.domainesPaypal.map((d) => d.replace(/\./g, '\\.')).join('|')})(?![\\w.-])`, 'i');
const adresseSeule = (m) => String(((m && m.from) || {}).emailAddress?.address || '').trim();
export const fraisConnu = (m) => {
  const de = adresse(m);
  const sujet = String(m.subject || '');
  const vu = `${sujet} ${m.bodyPreview || ''}`;
  const direct = FRAIS.find((f) => f.de.test(de));
  if (direct) {
    if (!direct.pj) return /** @type {RegExp} */ (direct.sujet).test(sujet) && !PAS_FACTURE.test(sujet) && (!INFO_FACTURE.test(sujet) || /justificatif|attestation|re[çc]u/i.test(sujet)) ? direct : null; // Navigo : le mail est le justificatif (pas les infos trafic)
    return estFacture(sujet) && (!direct.verifie || direct.verifie(vu)) ? direct : null;
  }
  // PayPal : un reçu de paiement ENVOYÉ à l'un des 5 fournisseurs (« … à OVH SAS »), jamais un remboursement
  if (!PAYPAL.test(adresseSeule(m)) || !estFacture(sujet) || /rembours|refund/i.test(vu)) return null;
  return FRAIS.find((f) => f.marchand && new RegExp(`(?:^|\\s)(?:à|a|to)\\s+(?:la soci[ée]t[ée]\\s+)?${f.marchand}\\b`, 'i').test(vu) && (!f.verifie || f.verifie(vu))) || null;
};
// COL15 (06/12, relecture G1 et contre-relecture) : mails des Indésirables. Jamais le nom affiché (« AXA » depuis x@evil.ru) :
// le DOMAINE de l'adresse doit être confirmé par un motif d'une source connue qui finit exactement le domaine (le domaine
// lui-même ou un vrai sous-domaine : orange.fr.secure-login.ru n'est pas orange.fr), et TOUS les en-têtes Authentication-Results
// doivent dire SPF « pass », DKIM « pass » signé par le domaine de l'expéditeur, et DMARC ou compauth « pass » (deux en-têtes
// qui se contredisent, ou un faux en-tête ajouté au-dessus : « a_verifier »). Mail reconnu seulement par l'ancien motif (morceau
// de nom : cleerz, egiweb, ys-immobilier, fideliance… ou nom affiché) sans domaine confirmé : « a_verifier », jamais ignoré.
// « a_verifier » = rien n'est rangé, aucune case ne devient verte, dit dans le résumé du tri ; inconnu : null (ignoré).
export const domaineDe = (m) => { const x = /^[^@\s]+@([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/.exec(adresseSeule(m).toLowerCase()); return x ? x[1] : null; };
const finitLeDomaine = (re, d) => { for (const x of d.matchAll(new RegExp(re.source, re.flags.replace('g', '') + 'g'))) if (x[0] && (x.index === 0 || d[x.index - 1] === '.') && x.index + x[0].length === d.length) return true; return false; };
export const domaineConnu = (d) => !!d && (FRAIS.some((f) => f.de.test('@' + d)) || PAYPAL.test('@' + d) || REGLES.some((r) => finitLeDomaine(r.de, d)) || finitLeDomaine(COMPTABLE, d));
const ancienMotif = (m) => { const a = adresse(m); return FRAIS.some((f) => f.de.test(a)) || PAYPAL.test(a) || REGLES.some((r) => r.de.test(a)) || COMPTABLE.test(a); };
const passe = (v, d) => {
  const signe = /\bdkim=pass\b[^;]*?\bheader\.d=([a-z0-9.-]+)/.exec(v);
  return /\bspf=pass\b/.test(v) && /\b(dmarc|compauth)=pass\b/.test(v) && !!signe && (d === signe[1] || d.endsWith('.' + signe[1]) || signe[1].endsWith('.' + d));
};
export function authentifie(m, d) {
  const hs = ((m && m.internetMessageHeaders) || []).filter((x) => /^authentication-results$/i.test(String(x.name || ''))).map((x) => String(x.value || '').toLowerCase());
  return hs.length > 0 && hs.every((v) => passe(v, d));
}
export function classerIndesirable(m) {
  const d = domaineDe(m);
  if (!domaineConnu(d)) return ancienMotif(m) ? 'a_verifier' : null;
  return authentifie(m, /** @type {string} */ (d)) ? 'collecte' : 'a_verifier';
}
export function dossierFrais(m, f) {
  const j = jourParis(m.receivedDateTime);
  return `${f.dossier}/FRAIS ${j.slice(0, 4)}/${j.slice(5, 7)}${j.slice(2, 4)}`;
}
// Montant lu dans le sujet ou l'aperçu du mail : « 21,60 EUR », « 20,00 USD » ; null si rien de sûr
// 20/11 (contre-audit) : séparateur de milliers espace, point ou virgule (« 1 234,56 », « 1.234,56 », « 1,234.56 ») :
// les 2 derniers chiffres sont les centimes, tout séparateur avant eux est un séparateur de milliers.
const NOMBRE = '(\\d{1,3}(?:[ \\u00a0\\u202f.,]\\d{3})+[,.]\\d{2}|\\d{1,6}[,.]\\d{2})(?!\\d)';
const MONTANT_EUR = new RegExp(`(?<![\\d.,])${NOMBRE}\\s*(?:€|eur\\b)|(?:€|eur)\\s*${NOMBRE}`, 'i');
const MONTANT_USD = new RegExp(`(?:US)?\\$\\s*${NOMBRE}|(?<![\\d.,])${NOMBRE}\\s*(?:usd|\\$)`, 'i');
export function montantMail(texte) {
  const t0 = String(texte || '').slice(0, 5000); // le sujet et l'aperçu suffisent (et pas de texte géant à parcourir)
  // Ordre (relectures 5 à 7 du 20/11) : 1) libellé écrit « total TTC / montant payé / montant TTC / amount paid »,
  // puis un « = » après lui (« Total payé : 3 x 40,00 € = 120,00 € ») ; 2) le dernier « X € TTC » (pas une remise) ;
  // 3) le dernier « = » valable (pas dans un lien, pas après HT, TVA, taxe, sous-total, remise, et pas suivi d'un montant HT) ;
  // 4) « TTC » ou « Total » (pas « Total HT ») ; sinon le premier montant venu.
  const suivi = (i) => MONTANT_EUR.test(t0.slice(i)) || MONTANT_USD.test(t0.slice(i));
  const net = (v) => `${v.slice(0, -3).replace(/\D/g, '')},${v.slice(-2)}`;
  const lire = (t) => { const e = MONTANT_EUR.exec(t); if (e) return `${net(e[1] || e[2])} EUR`; const u = MONTANT_USD.exec(t); return u ? `${net(u[1] || u[2])} USD` : null; };
  const egaux = (debut) => [...t0.matchAll(new RegExp(`(?<![\\w?&/#])=\\s*(?=(?:US)?[€$]?\\s*\\d)(?!\\s*(?:US)?[€$]?\\s*${NOMBRE}\\s*(?:€|eur\\b)?\\s*HT\\b)`, 'gi'))]
    .filter((x) => x.index >= debut && !/(?:\bHT|TVA|\btax(?:e|es)?|VAT|IVA|GST|MwSt|solde|balance|sous-total|subtotal|remise|[ée]conomie|discount)[^=]{0,15}$/i.test(t0.slice(0, x.index)) && suivi(x.index));
  const lib = /total (?:TTC|pay[ée]|due|charged)|montant (?:pay[ée]|total(?!\s*(?:HT|des\b))|TTC)|amount (?:paid|charged)/i.exec(t0);
  if (lib && suivi(lib.index)) { const fin = lib.index + lib[0].length; const e = egaux(fin).filter((x) => /^(?:[\s:\d.,€$x×*\u00a0\u202f]|\b(?:en|fois|mois|eur|usd|US|TTC)\b)*$/i.test(t0.slice(fin, x.index))); return lire(t0.slice(e.length ? e[e.length - 1].index : lib.index)); }
  const ttc = [...t0.matchAll(new RegExp(`(?<![\\d.,])${NOMBRE}\\s*(?:€|eur\\b)\\s*TTC\\b(?!\\s*:?\\s*(?:€|eur)?\\s*\\d)`, 'gi'))] // « 4,79 € TTC (3,99 € HT) »
    .filter((x) => !/(?:-|au lieu de\s*|(?:remise|r[ée]duction|discount|rabais|promo)[^\d€]{0,20}-\s*)$/i.test(t0.slice(0, x.index))); // pas une remise « -1,00 € TTC » ni un ancien prix
  if (ttc.length) return `${net(ttc[ttc.length - 1][1])} EUR`;
  const e = egaux(0);
  if (e.length) {
    const der = e[e.length - 1].index, tot = /\btotal\b(?!\s*HT)/gi; tot.lastIndex = der; const apresEgal = tot.exec(t0); // « 1 × 20,00 € = 20,00 € … Total 24,00 € »
    return lire(t0.slice(apresEgal && suivi(apresEgal.index) ? apresEgal.index : der));
  }
  const apres = /\bTTC\b|\btotal\b(?!\s*HT)/i.exec(t0);
  return lire(apres && suivi(apres.index) ? t0.slice(apres.index) : t0);
}
// 07/12 (COL19) : nom unique (api/_nom_range.js) : « AAAA-MM-JJ - Navigo - Justificatif d'achat - FCI.eml » ;
// abonnements : « AAAA-MM-JJ - OVH - Facture - 4,79 EUR - FCI.pdf » (devise gardée : « 20,00 USD »). Montant illisible dans le
// mail : pas de montant dans le nom (jamais un montant deviné). Anciens noms (« AAAA-MM-JJ - OVH - 4,79 EUR - FCI.pdf ») lus par lireNomRange.
const extDe = (pj) => (/\.[a-z0-9]+$/i.exec(pj.nom || '') || ['.pdf'])[0].toLowerCase();
const sansExt = (nom) => String(nom || '').replace(/\.[a-z0-9]+$/i, '');
export function nomFrais(m, pj, f, detail = /** @type {any} */ (null)) {
  const date = jourParis(m.receivedDateTime), ext = extDe(pj);
  if (!f.pj) return nomRange({ date, emetteur: f.libelle, type: "Justificatif d'achat", entite: f.societe, ext });
  const montant = montantMail(`${m.subject || ''} ${m.bodyPreview || ''}`);
  const d = detail ? ` (${sansExt(detail.nom).slice(0, 30)})` : '';
  return nomRange({ date, emetteur: f.libelle, type: 'Facture' + d, montant, entite: f.societe, ext });
}

// 14/11 : factures de fournisseurs connus rangées directement chez la bonne société (plus de passage par « Pièces jointes reçues »).
// Fideliance : la société est dans le sujet (« Facture n°00406342 … pour FCI / CHELLI / CHELSY INVEST »).
export const FACTURES = [
  { de: CABINET.motif, fournisseur: CABINET.nom, sujet: /facture\s*n[°o]?\s*(\d{5,})/i,
    // 07/12 (T13) : sociétés du sujet lues dans config/profil.json › cabinet.factures ; dossier des frais de la société (config/boites.json)
    societes: ((PROFIL.cabinet || {}).factures || []).map((f) => {
      const soc = SOCIETES_TENUES.find((x) => x.id === f.societe);
      return soc ? { re: f.motif, societe: soc.nom, dossier: (j) => dossierFraisDu(soc.nom, j) } : { re: f.motif, societe: 'LMNP', dossier: (j) => `${dossierAn(Number(j.slice(0, 4)))}/Commun` };
    }) }
];
// { fournisseur, numero, societe, dossier } ou null
export function factureConnue(m, texte = '') {
  const f = FACTURES.find((x) => x.de.test(adresse(m)));
  if (!f) return null;
  const sujet = String(m.subject || '');
  const n = f.sujet.exec(sujet);
  if (!n) return null;
  const s = f.societes.find((x) => x.re.test(sujet)) || f.societes.find((x) => x.re.test(texte));
  if (!s) return null;
  return { fournisseur: f.fournisseur, numero: n[1], societe: s.societe, dossier: s.dossier(jourParis(m.receivedDateTime)) };
}
// 07/12 (COL19) : « AAAA-MM-JJ - Fideliance - Facture 00406342 - FCI.pdf ». Montant dans le nom SEULEMENT s'il est dit
// « TTC », « total », « montant à payer » ou « net à payer » dans le mail (relecture du 07/12 : jamais un HT, une TVA, une pénalité).
export function montantExplicite(texte) {
  const t = String(texte || '').slice(0, 5000);
  const apres = new RegExp(`(?:\\btotal\\b(?!\\s*(?:HT|hors))(?:\\s*TTC)?|montant\\s+(?:TTC|[àa]\\s+payer)|net\\s+[àa]\\s+payer|\\bTTC\\b)\\s*:?\\s*${NOMBRE}\\s*(?:€|eur\\b)`, 'i').exec(t);
  const avant = new RegExp(`(?<![\\d.,])${NOMBRE}\\s*(?:€|eur\\b)\\s*TTC\\b`, 'i').exec(t);
  const x = apres || avant;
  return x ? `${x[1].slice(0, -3).replace(/\D/g, '')},${x[1].slice(-2)} EUR` : null;
}
export function nomFacture(m, fac, pj) {
  const montant = montantExplicite(`${m.subject || ''} ${m.bodyPreview || ''}`);
  return nomRange({ date: jourParis(m.receivedDateTime), emetteur: fac.fournisseur, type: `Facture ${fac.numero}`, montant, entite: fac.societe, ext: extDe(pj) });
}

// Nom d'une pièce jointe hors LMNP (07/12, COL19, nom unique) : « AAAA-MM-JJ - Expéditeur - Sujet (nom d'origine).ext ».
// Entité inconnue (pièce à classer) : pas d'entité, jamais une entité devinée ; pas de montant (pièce pas encore lue).
const morceau = (x, n) => String(x || '').replace(/[\\/:*?"<>|#%]/g, '-').replace(/\s+-+\s+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n).trim();
const expediteur = (m, adresseAussi) => ((m.from || {}).emailAddress || {}).name || (adresseAussi && ((m.from || {}).emailAddress || {}).address) || 'Inconnu';
export function nomRecu(m, pj) {
  const sujet = morceau(String(m.subject || '').replace(/^((re|tr|fwd?)\s*:\s*)+/i, ''), 40) || 'Sans objet';
  return nomRange({ date: jourParis(m.receivedDateTime), emetteur: morceau(expediteur(m, true), 30), type: `${sujet} (${morceau(sansExt(pj.nom), 26)})`, ext: extDe(pj) });
}

// 20/11 (Franck) : un document lu est nommé d'après ce qu'il EST, pas d'après le nom abrégé choisi par l'expéditeur, pour être
// retrouvé ensuite avec des mots de tous les jours. 07/12 (COL19, nom unique) : « gd livre.pdf » →
// « AAAA-MM-JJ - Expéditeur - Grand livre comptable (gd livre) - LMNP.pdf » (le sujet lu, LMNP, FCI…, en dernier comme entité).
export function nomCompta(m, pj, typeLu, quoi) {
  const t = morceau(String(typeLu).replace(/-/g, ' '), 40);
  return nomRange({ date: jourParis(m.receivedDateTime), emetteur: morceau(expediteur(m, false), 30), type: `${t.charAt(0).toUpperCase() + t.slice(1)} (${morceau(sansExt(pj.nom), 26)})`, entite: quoi || '', ext: extDe(pj) });
}

// 20/11 — « Mes comptes perso », étape 3 (accord de Franck) : les papiers utiles à la déclaration de revenus
// (IFU, attestations fiscales, intérêts d'emprunt, reçus de dons, PER) vont tout seuls dans « 31 - Impôts/Revenus AAAA »,
// avec un nom clair. Reçus de janvier à juin : revenus de l'année précédente ; ensuite : revenus de l'année en cours.
/** @type {[RegExp, string][]} */
const FISCAL = [
  [/\bifu\b|imprim[ée] fiscal unique|revenus mobiliers|2561/i, 'IFU (relevé fiscal)'],
  [/int[ée]r[êe]ts.{0,40}(pr[êe]t|emprunt|immobilier)|releveannueldinterets/i, 'Attestation intérêts d’emprunt'],
  [/re[çc]u fiscal|re[çc]u.{0,20}don/i, 'Reçu fiscal (don)'],
  [/[ée]pargne retraite|\bper\b.{0,30}(fiscal|attestation)|attestation fiscale.{0,40}(retraite|ag2r|mondiale)/i, 'Attestation fiscale PER'],
  [/attestation fiscale|imprim[ée] fiscal|r[ée]capitulatif fiscal|relev[ée] fiscal/i, 'Attestation fiscale']
];
export function fiscalPerso(m, pj, auj = new Date()) {
  const vu = `${m.subject || ''} ${pj.nom || ''}`;
  const t = FISCAL.find(([re]) => re.test(vu));
  if (!t || !/\.(pdf|jpe?g|png|heic)$/i.test(pj.nom || '')) return null;
  const jour = jourParis(m.receivedDateTime || auj.toISOString());
  const an = Number(jour.slice(0, 4)), mois = Number(jour.slice(5, 7));
  const revenus = mois <= 6 ? an - 1 : an;
  return { type: t[1], revenus, dossier: dossierProfil('impots', revenus) };
}
export function nomFiscal(m, pj, fp) {
  const net = (x, n) => String(x || '').replace(/[\\/:*?"<>|#%]/g, '-').replace(/\s+/g, ' ').trim().slice(0, n);
  const ext = (/\.[a-z0-9]+$/i.exec(pj.nom || '') || ['.pdf'])[0].toLowerCase();
  const de = ((m.from || {}).emailAddress || {}).name || 'Inconnu';
  return `${jourParis(m.receivedDateTime)} - ${fp.type} revenus ${fp.revenus} - ${net(de, 30)} (${net(String(pj.nom || '').replace(/\.[a-z0-9]+$/i, ''), 40)})${ext}`;
}

// ---------- Dépôt par les robots des sites (GitHub Actions) ----------
const BIENS_OK = new Set(Object.keys(BIEN_DOSSIER));
const propreNom = (s) => String(s || '').replace(/[\\/:*?"<>|#%]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 80);

// Noms des fichiers déjà présents pour un bien et une année (le robot saute les factures déjà rangées)
export async function existants(at, bien, an) {
  if (!BIENS_OK.has(bien) && bien !== 'Recettes') return { erreur: 'bien inconnu' }; // D288 : « Recettes » lu par le verrou des robots, jamais écrit
  const chemin = `${dossierAn(an)}/${BIEN_DOSSIER[bien] || bien}`;
  const r = await fetch(`${G}/me/drive/root:/${chemin.split('/').map(encodeURIComponent).join('/')}:/children?$top=999&$select=name`, { headers: { Authorization: 'Bearer ' + at } });
  if (r.status === 404) return { noms: [] };
  if (!r.ok) throw new Error('OneDrive ' + r.status);
  return { noms: ((await r.json()).value || []).map((x) => x.name) };
}

// Un document téléchargé par un robot : rangé sous « AAAA-MM - Type (réf) - Bien.pdf », jamais écrasé
export async function deposer(at, { bien, type, date, ref, ext = 'pdf', contenu }) {
  if (!BIENS_OK.has(bien)) return { erreur: 'bien inconnu' };
  if (!/^20\d\d-(0[1-9]|1[0-2])(-\d\d)?$/.test(String(date || ''))) return { erreur: 'date illisible' };
  const buf = Buffer.from(String(contenu || ''), 'base64');
  if (buf.length < 500 || buf.length > 4 * 1024 * 1024) return { erreur: 'fichier vide ou trop gros' };
  if (/^pdf$/i.test(ext) && buf.subarray(0, 4).toString() !== '%PDF') return { erreur: "ce n'est pas un PDF" };
  const nom = `${date} - ${propreNom(type)}${ref ? ' (' + propreNom(ref) + ')' : ''} - ${bien}.${String(ext).toLowerCase().replace(/[^a-z0-9]/g, '') || 'pdf'}`;
  const chemin = `${dossierAn(Number(date.slice(0, 4)))}/${BIEN_DOSSIER[bien]}/${nom}`;
  const r = await fetch(`${G}/me/drive/root:/${chemin.split('/').map(encodeURIComponent).join('/')}:/content?@microsoft.graph.conflictBehavior=fail`, { method: 'PUT', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/octet-stream' }, body: buf });
  if (r.status === 409) return { deja: true, nom };
  if (!r.ok) throw new Error('OneDrive a refusé (' + r.status + ')');
  return { ok: true, nom };
}
