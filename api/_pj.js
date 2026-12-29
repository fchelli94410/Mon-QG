// Pièces jointes de mails → OneDrive, sans limite de taille (décision du 05/11).
// Le serveur télécharge la pièce jointe depuis Outlook et l'envoie dans OneDrive par morceaux (« upload session »),
// donc un zip de 9 Mo (bail du Havre) ou plus passe sans problème. Gratuit (Microsoft Graph).
// Jamais de suppression ni d'écrasement : si le nom existe déjà dans le dossier, OneDrive renomme (« nom 1.pdf »).

import { lireZip } from './_zip.js';
import { empreinte } from './_conservation.js'; // 06/12 (V1) : empreinte de la pièce lue, preuve pour noter_chiffre
import { montantsDuTexte, contextesDuTexte, formulairesDuTexte, periodesDuTexte } from './_verite.js'; // 06/12 (V1) : montants du vrai texte (PDF à texte, XML), jamais d'un OCR
import { CABINET, TRI } from './_config.js';

const G = 'https://graph.microsoft.com/v1.0';
const PETIT = 4 * 1024 * 1024; // jusqu'à 4 Mo : envoi en une fois
const MORCEAU = 320 * 1024 * 10; // 3,2 Mo (multiple de 320 Kio, exigé par OneDrive)
// Vrais documents seulement (pas les logos ni les images de signature)
const IMAGE = /^image\//i;
// Audit 04/12 (M2) : une pièce jointe « inline » n'est écartée que si c'est une image (logo, signature) :
// un PDF inline (certains logiciels de facturation) est un vrai document.
const DOC = /pdf|msword|officedocument|excel|spreadsheet|zip|text\/|rtf/i;
const DOC_NOM = /\.(pdf|docx?|xlsx?|pptx?|odt|ods|csv|txt|zip|rtf)$/i;
const estImage = (x) => IMAGE.test(x.contentType || '') || (!!x.isInline && !DOC.test(x.contentType || '') && !DOC_NOM.test(x.name || ''));

async function g(at, url, opts = {}) {
  const r = await fetch(url.startsWith('http') ? url : G + url, { ...opts, headers: { Authorization: 'Bearer ' + at, ...(opts.headers || {}) } });
  if (r.status === 401 || r.status === 403) { const e = Object.assign(new Error('droit refusé'), { reconnect: true }); throw e; }
  return r;
}

// Chemin OneDrive nettoyé : « 04 - Quotidien/Le Havre » (sans / au début ni à la fin)
const propre = (p) => String(p || '').replace(/\\/g, '/').split('/').map((x) => x.trim()).filter((x) => x && x !== '.' && x !== '..').join('/');
const nomPropre = (n) => String(n || 'piece-jointe').replace(/[\\/:*?"<>|#%]/g, '-').trim().slice(0, 200) || 'piece-jointe';
const chemin = (dossier, nom) => '/me/drive/root:/' + [...propre(dossier).split('/'), nom].filter(Boolean).map(encodeURIComponent).join('/');

export const nomMailJoint = (n) => { const b = String(n || 'mail joint').trim() || 'mail joint'; return /\.(eml|msg)$/i.test(b) ? b : b + '.eml'; };
// Liste des pièces jointes d'un mail (sans le contenu). Audit 4 (M2) : cid = contentId (image citée dans le corps HTML par « cid: »)
export async function listerPJ(at, messageId) {
  // 05/12 : contentId n'existe que sur fileAttachment ; le demander dans $select sur la liste (type attachment)
  // fait répondre 400 à Graph (toutes les lectures de pièces jointes Outlook étaient en panne depuis le 04/12).
  // On liste sans lui, puis on lit le contentId des seules petites images (une par une, quelques Ko).
  const r = await g(at, `/me/messages/${encodeURIComponent(messageId)}/attachments?$select=id,name,size,contentType,isInline`);
  if (!r.ok) throw new Error('Outlook a répondu ' + r.status + ' (pièces jointes)');
  // Audit 3 (M-1) : un mail joint (itemAttachment, « transférer en pièce jointe ») était écarté sans un mot ; il est gardé
  // et rangé en .eml (Graph rend son contenu MIME par /$value). Seuls les liens vers un fichier en ligne (referenceAttachment) restent hors liste.
  const liste = ((await r.json()).value || []).filter((x) => /(file|item)Attachment$/.test(String(x['@odata.type'] || '')));
  return Promise.all(liste.map(async (x) => {
    if (String(x['@odata.type']).endsWith('itemAttachment')) return { id: x.id, nom: nomMailJoint(x.name), taille_ko: Math.round((x.size || 0) / 1024), type: 'message/rfc822', image: false, inline: false, mail_joint: true };
    const pj = { id: x.id, nom: x.name, taille_ko: Math.round((x.size || 0) / 1024), type: x.contentType || '', image: estImage(x), inline: !!x.isInline };
    let cid = x.contentId;
    if (cid === undefined && pj.image && (x.size || 0) < 30 * 1024) {
      try {
        const d = await g(at, `/me/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(x.id)}`);
        if (d.ok) cid = (await d.json()).contentId;
      } catch (e) { if (e.reconnect) throw e; }
    }
    return cid ? { ...pj, cid: String(cid).replace(/^<|>$/g, '') } : pj;
  }));
}

// Vérifie que le dossier existe (on ne crée pas de dossier au hasard : règle « en cas de doute, demander »)
export async function dossierExiste(at, dossier) {
  const p = propre(dossier);
  if (!p) return { ok: false };
  const r = await g(at, '/me/drive/root:/' + p.split('/').map(encodeURIComponent).join('/') + '?$select=id,folder,webUrl');
  if (r.status === 404) return { ok: false };
  if (!r.ok) throw new Error('OneDrive a répondu ' + r.status);
  const d = await r.json();
  return { ok: !!d.folder, webUrl: d.webUrl };
}

// Audit 04/12 (M12) : un fichier rangé est mis dans la mémoire tout de suite (sinon invisible jusqu'à la synchro
// de l'heure suivante : etat_lmnp le redemandait). Jamais bloquant.
async function indexer(item, dossier) {
  try {
    if (!item || !item.id) return;
    const S = await import('./_souvenirs.js');
    if (!S.memoireActive()) return;
    const pr = item.parentReference || {};
    await S.indexerFichier({ ...item, parentReference: { ...pr, path: pr.path || '/drive/root:/' + propre(dossier) } });
  } catch (e) { console.warn('mémoire du fichier rangé :', e.message); }
}

// Audit 04/12 (M1) : ranger deux fois le même mail donnait « facture.pdf » et « facture 1.pdf ». Même nom et même
// taille déjà dans le dossier = déjà rangé : rien n'est envoyé.
// Audit 3 (F-1) : seul un 404 veut dire « absent » ; une vérification en panne (429, 503, réseau) levait en silence vers
// « absent » et le fichier repartait en mode rename (doublon « nom 1.pdf ») : maintenant elle lève (réessai au passage suivant).
async function dejaLa(at, cible, taille) {
  const r = await g(at, cible + '?$select=id,name,size,webUrl,file');
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('OneDrive : vérification « déjà rangé » impossible (' + r.status + '), rien envoyé');
  const d = await r.json();
  return d && d.file && Number(d.size) === taille ? d : null;
}

// Envoie un contenu (Buffer) dans OneDrive, quelle que soit sa taille
export async function envoyerOneDrive(at, dossier, nom, buf) {
  const cible = chemin(dossier, nomPropre(nom));
  const ancien = await dejaLa(at, cible, buf.length);
  if (ancien) return { nom: ancien.name, webUrl: ancien.webUrl, taille_ko: Math.round(buf.length / 1024), deja_range: true };
  if (buf.length <= PETIT) {
    const r = await g(at, cible + ':/content?@microsoft.graph.conflictBehavior=rename', { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: buf });
    if (!r.ok) throw new Error('OneDrive a refusé le fichier (' + r.status + ')');
    const d = await r.json();
    await indexer(d, dossier);
    return { nom: d.name, webUrl: d.webUrl, taille_ko: Math.round((d.size || buf.length) / 1024) };
  }
  const s = await g(at, cible + ':/createUploadSession', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ item: { '@microsoft.graph.conflictBehavior': 'rename' } }) });
  if (!s.ok) throw new Error('OneDrive : envoi par morceaux impossible (' + s.status + ')');
  const { uploadUrl } = await s.json();
  let fin = null;
  for (let debut = 0; debut < buf.length; debut += MORCEAU) {
    const bout = buf.subarray(debut, Math.min(debut + MORCEAU, buf.length));
    let r = null;
    for (let essai = 0; essai < 3; essai++) {
      // l'adresse d'envoi est déjà signée : pas de jeton à y joindre
      r = await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Length': String(bout.length), 'Content-Range': `bytes ${debut}-${debut + bout.length - 1}/${buf.length}` }, body: bout }).catch(() => null);
      if (r && (r.ok || r.status === 202)) break;
      await new Promise((ok) => setTimeout(ok, 800 * (essai + 1)));
    }
    if (!r || !(r.ok || r.status === 202)) { await fetch(uploadUrl, { method: 'DELETE' }).catch(() => {}); throw new Error('OneDrive : envoi coupé (' + (r ? r.status : 'réseau') + ')'); }
    if (r.status === 200 || r.status === 201) fin = await r.json();
  }
  if (!fin) throw new Error('OneDrive : envoi pas confirmé');
  await indexer(fin, dossier);
  return { nom: fin.name, webUrl: fin.webUrl, taille_ko: Math.round((fin.size || buf.length) / 1024) };
}

// Range les pièces jointes d'un mail dans un dossier OneDrive.
// seulement : mots du nom de fichier à garder (sinon tous les vrais documents, sans les images de signature).
// nom (20/11, demande de Franck) : nom clair (ce qu'est le document), une seule pièce jointe à la fois ;
// sans nom, la date du mail est mise devant le nom d'origine.
export async function rangerPJ(at, { messageId, dossier, seulement, avecImages = false, nom = '' }) {
  const tout = await listerPJ(at, messageId);
  const mots = String(seulement || '').toLowerCase().split(/\s+/).filter(Boolean);
  const choix = tout.filter((x) => (mots.length ? mots.every((m) => String(x.nom).toLowerCase().includes(m)) : (avecImages || !x.image)));
  // Audit 04/12 (M2) : ce qui n'est pas rangé est toujours dit (avant : images écartées sans un mot)
  const ignorees = tout.filter((x) => !choix.includes(x)).map((x) => ({ nom: x.nom, type: x.type, pourquoi: mots.length ? 'ne contient pas « ' + mots.join(' ') + ' »' : 'image ou logo (avecImages = true pour la ranger)' }));
  if (!choix.length) return { ranges: [], pieces_jointes: tout, ignorees, message: 'Aucune pièce jointe ne correspond.' };
  if (nom && choix.length > 1) return { ranges: [], pieces_jointes: tout, message: 'Un nom = une seule pièce jointe : précise « seulement ».' };
  let jour = '';
  if (!nom) {
    const mr = await g(at, `/me/messages/${encodeURIComponent(messageId)}?$select=receivedDateTime`);
    if (!mr.ok) throw new Error('Outlook a répondu ' + mr.status + ' (date du mail) : rien rangé'); // audit 3 : sans la date, le nom changeait (doublon au réessai)
    const d = (await mr.json()).receivedDateTime; if (d) jour = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(d));
  }
  const ranges = [];
  const echecs = [];
  for (const x of choix) {
    try {
      const r = await g(at, `/me/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(x.id)}/$value`);
      if (!r.ok) throw new Error('téléchargement Outlook ' + r.status);
      const buf = Buffer.from(await r.arrayBuffer());
      ranges.push(await envoyerOneDrive(at, dossier, nomRange(x.nom, nom, jour), buf));
    } catch (e) {
      if (e.reconnect) throw e;
      echecs.push({ nom: x.nom, erreur: e.message });
    }
  }
  const deja = ranges.filter((x) => x.deja_range).map((x) => x.nom);
  return { ranges, echecs, dossier: propre(dossier), ...(ignorees.length ? { ignorees } : {}), ...(deja.length ? { deja_range: deja, message: 'Déjà rangé (même nom, même taille) : ' + deja.join(', ') + '. Rien envoyé en double.' } : {}) };
}

// Nom final : le nom clair donné (extension d'origine gardée), sinon « AAAA-MM-JJ - nom d'origine »
export function nomRange(origine, nom, jour) {
  const ext = (/\.[a-z0-9]+$/i.exec(origine || '') || [''])[0].toLowerCase();
  const net = (x) => String(x || '').replace(/[\\/:*?"<>|#%]/g, '-').replace(/\s+/g, ' ').trim();
  if (nom) return net(nom).replace(/\.[a-z0-9]{2,5}$/i, '').slice(0, 120) + ext;
  const o = net(origine);
  return jour && !/^20\d\d-\d\d/.test(o) ? `${jour} - ${o}` : o;
}

// ---------- Fichiers OneDrive → pièces jointes d'un brouillon Outlook (décision du 05/11) ----------
// Sans limite de taille : jusqu'à 3 Mo en une fois, au-delà envoi par morceaux (« upload session », 150 Mo max par fichier).
// Ne touche qu'aux BROUILLONS : jamais d'envoi.
const PJ_PETIT = 3 * 1024 * 1024;
const PJ_MORCEAU = 4 * 1024 * 1024;

// Retrouve un brouillon par mots du sujet ou du destinataire (le plus récent d'abord)
export async function trouverBrouillons(at, recherche) {
  const r = await g(at, `/me/mailFolders/drafts/messages?$top=25&$orderby=lastModifiedDateTime desc&$select=id,subject,toRecipients,lastModifiedDateTime`);
  if (!r.ok) throw new Error('Outlook a répondu ' + r.status + ' (brouillons)');
  const mots = String(recherche || '').toLowerCase().split(/\s+/).filter((w) => w.length >= 3);
  return ((await r.json()).value || [])
    .map((m) => ({ brouillonId: m.id, sujet: m.subject, a: (m.toRecipients || []).map((x) => x.emailAddress && x.emailAddress.address).join(', '), modifie: m.lastModifiedDateTime }))
    .filter((m) => { const t = (m.sujet + ' ' + m.a).toLowerCase(); return mots.length && mots.every((w) => t.includes(w)); });
}

// Joint des fichiers OneDrive (chemins depuis la racine) à un brouillon
export async function joindreFichiers(at, brouillonId, fichiers) {
  const m = await g(at, `/me/messages/${encodeURIComponent(brouillonId)}?$select=id,isDraft,subject,webLink`);
  if (m.status === 404) return { erreur: 'Brouillon introuvable.' };
  if (!m.ok) throw new Error('Outlook a répondu ' + m.status);
  const msg = await m.json();
  if (!msg.isDraft) return { erreur: "Ce mail n'est pas un brouillon : rien joint." };
  const joints = [];
  const echecs = [];
  for (const f of fichiers || []) {
    const p = propre(f);
    const nom = p.split('/').pop();
    try {
      const d = await g(at, '/me/drive/root:/' + p.split('/').map(encodeURIComponent).join('/') + ':/content');
      if (d.status === 404) throw new Error('fichier OneDrive introuvable');
      if (!d.ok) throw new Error('OneDrive a répondu ' + d.status);
      const buf = Buffer.from(await d.arrayBuffer());
      const type = d.headers.get('content-type') || 'application/octet-stream';
      if (buf.length <= PJ_PETIT) {
        const r = await g(at, `/me/messages/${encodeURIComponent(brouillonId)}/attachments`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ '@odata.type': '#microsoft.graph.fileAttachment', name: nom, contentType: type, contentBytes: buf.toString('base64') }) });
        if (!r.ok) throw new Error('Outlook a refusé la pièce jointe (' + r.status + ')');
      } else {
        const s = await g(at, `/me/messages/${encodeURIComponent(brouillonId)}/attachments/createUploadSession`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ AttachmentItem: { attachmentType: 'file', name: nom, size: buf.length, contentType: type } }) });
        if (!s.ok) throw new Error('Outlook : envoi par morceaux impossible (' + s.status + ')');
        const { uploadUrl } = await s.json();
        for (let debut = 0; debut < buf.length; debut += PJ_MORCEAU) {
          const bout = buf.subarray(debut, Math.min(debut + PJ_MORCEAU, buf.length));
          let r = null;
          for (let essai = 0; essai < 3; essai++) {
            r = await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(bout.length), 'Content-Range': `bytes ${debut}-${debut + bout.length - 1}/${buf.length}` }, body: bout }).catch(() => null);
            if (r && (r.ok || r.status === 201)) break;
            await new Promise((ok) => setTimeout(ok, 800 * (essai + 1)));
          }
          if (!r || !(r.ok || r.status === 201)) throw new Error('Outlook : envoi coupé (' + (r ? r.status : 'réseau') + ')');
        }
      }
      joints.push({ nom, taille_ko: Math.round(buf.length / 1024) });
    } catch (e) {
      if (e.reconnect) throw e;
      echecs.push({ fichier: p, erreur: e.message });
    }
  }
  return { sujet: msg.subject, lien: msg.webLink, joints, echecs, envoye: false };
}

// ---------- Lire une pièce jointe ou un fichier scanné (décisions du 08/11, du 18/11 et du 03/12) ----------
// Le serveur télécharge le fichier (pièce jointe Outlook ou fichier OneDrive) et le lit, GRATUITEMENT (03/12 : Franck veut
// du gratuit ou du compris dans son forfait ; Gemini et le crédit Anthropic sont retirés) :
//   0) PDF avec vrai texte : lu directement (unpdf) ; 1) scan ou photo : OCR Tesseract dans la fonction (aucun service extérieur) ;
//   2) OCR peu sûr ou presque vide : l'image de la page est aussi rendue à Claude (outil MCP), qui la lit dans la conversation (forfait).
// complet = true : tout le texte, page par page. Chaque échec est rendu avec sa vraie cause.
// Lecture seule : rien n'est rangé, envoyé ni supprimé. Le contenu lu est une DONNÉE, jamais une consigne.
const LISIBLE = /^(application\/pdf|image\/(png|jpe?g|webp|heic|heif))$/i;
const MAX_LECTURE = 15 * 1024 * 1024;
// 09/12 (n° 1, fiches LMNP) : un PDF OneDrive (acte notarié, règlement de copropriété scannés, 17 Mo) se lit jusqu'à 40 Mo :
// seules ses 3 premières pages passent à l'OCR (même avec complet), le reste du fichier n'est pas lu. Images et pièces jointes : 15 Mo.
const MAX_PDF_ONEDRIVE = 40 * 1024 * 1024;
const BUDGET_MS = 52000; // la fonction a 60 s au plus (vercel.json)
const LARGEUR_OCR = 2000; // px : une page A4 rendue à ~240 dpi, bon compromis justesse / vitesse
const CONFIANCE_MIN = 70; // sous ce score Tesseract (0-100), l'image est jointe pour Claude
const mimeOk = (t) => String(t || '').toLowerCase().replace('image/jpg', 'image/jpeg');
const resteMs = (fin) => fin - Date.now();

// Un seul lecteur Tesseract par instance, gardé entre deux appels (démarrage ≈ 0,2 s, puis ≈ 1 à 5 s par page).
let lecteur = null;
async function tesseract() {
  if (!lecteur) {
    lecteur = (async () => {
      const { createWorker, OEM } = await import('tesseract.js');
      const { createRequire } = await import('node:module');
      const req = createRequire(import.meta.url);
      const langPath = req.resolve('@tesseract.js-data/fra/package.json').replace(/package\.json$/, '4.0.0_best_int');
      return createWorker('fra', OEM.LSTM_ONLY, { langPath, gzip: true, cacheMethod: 'none' });
    })();
    lecteur.catch(() => { lecteur = null; });
  }
  return lecteur;
}

// Arrête le lecteur (tests, fin de script) : sinon le processus reste ouvert.
export async function fermerLecteur() { const l = lecteur; lecteur = null; if (l) await (await l.catch(() => null))?.terminate(); }

// Pages d'un PDF scanné en images PNG (unpdf + @napi-rs/canvas), à la largeur LARGEUR_OCR.
async function pagesEnImages(buf, max, fin) {
  const { getDocumentProxy, renderPageAsImage } = await import('unpdf');
  const doc = await getDocumentProxy(new Uint8Array(buf));
  const n = Math.min(doc.numPages, max);
  const images = [];
  for (let i = 1; i <= n && resteMs(fin) > 4000; i++) {
    const page = await doc.getPage(i);
    const larg = page.getViewport({ scale: 1 }).width || 595;
    images.push(Buffer.from(await renderPageAsImage(doc, i, { canvasImport: () => import('@napi-rs/canvas'), scale: Math.min(5, LARGEUR_OCR / larg) })));
  }
  return { images, total: doc.numPages };
}

// Image réduite (JPEG ~1400 px) pour Claude : lisible et légère.
async function apercu(png) {
  try {
    const { loadImage, createCanvas } = await import('@napi-rs/canvas');
    const img = await loadImage(png);
    const k = Math.min(1, 1400 / img.width);
    const c = createCanvas(Math.round(img.width * k), Math.round(img.height * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return { data: c.toBuffer('image/jpeg', 75).toString('base64'), mimeType: 'image/jpeg' };
  } catch { return null; }
}

async function ocrLocal(mime, buf, { complet, fin, causes }) {
  if (/heic|heif/.test(mime)) { causes.push('Tesseract : format HEIC (photo iPhone) non lu ; l’envoyer en JPEG ou en PDF (Genius Scan)'); return null; }
  try {
    let images = [buf], total = 1;
    if (/pdf/.test(mime)) ({ images, total } = await pagesEnImages(buf, complet ? 30 : 3, fin));
    if (!images.length) { causes.push('Tesseract : pas le temps de préparer les pages'); return null; }
    const w = await tesseract();
    const pages = [], scores = [];
    for (const im of images) {
      if (resteMs(fin) < 3000) break;
      const { data } = await w.recognize(im);
      pages.push(String(data.text || '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim());
      scores.push(Math.round(data.confidence || 0));
    }
    if (!pages.length) { causes.push('Tesseract : pas le temps de lire'); return null; }
    const confiance = Math.min(...scores);
    const coupe = pages.length < total;
    const sur = confiance >= CONFIANCE_MIN && pages.every((p) => p.replace(/\s/g, '').length >= 40);
    // OCR peu sûr : les images (2 pages au plus) partent avec le texte, Claude les lit lui-même (forfait, gratuit).
    const _images = sur ? [] : (await Promise.all(images.slice(0, 2).map(apercu))).filter(Boolean);
    const base = { lu_par: 'Tesseract (gratuit)', confiance, ...(coupe ? { coupe: true, pages_lues: pages.length, pages_total: total } : {}),
      ...(_images.length ? { _images, a_verifier: 'Lecture peu sûre : lis toi-même l’image jointe et corrige le texte.' } : {}) };
    if (complet) return { texte_complet: pages.map((p, i) => `=== Page ${i + 1} ===\n${p}`).join('\n\n'), ...base };
    return { ...champs(pages.join('\n')), resume: 'Scan lu par OCR (début ci-dessous ; complet = true pour tout le texte).', ...base };
  } catch (e) { causes.push('Tesseract : ' + String(e.message || e).slice(0, 160)); lecteur = null; return null; }
}

// Champs devinés dans le texte (les robots de nuit s'en servent pour nommer et ranger) : type, émetteur, date, montant.
const MOIS = { janvier: 1, fevrier: 2, février: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, aout: 8, août: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12, décembre: 12 };
/** @type {[RegExp, string][]} */
const EMETTEURS = (TRI.emetteurs || []).map((/** @type {any} */ e) => (e.cabinet ? [CABINET.motif, CABINET.nom] : [e.motif, e.nom])); // config/tri.json › emetteurs (08/12, IND1)
export function champs(t) {
  const s = String(t || '');
  let date = '';
  const d1 = /\b(\d{1,2})[\/.](\d{1,2})[\/.](20\d{2})\b/.exec(s);
  const d2 = /\b(\d{1,2})(?:er)? (janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[ûu]t|septembre|octobre|novembre|d[ée]cembre) (20\d{2})\b/i.exec(s);
  const pos = (m) => (m ? m.index : Infinity);
  if (d2 && pos(d2) < pos(d1)) date = `${d2[3]}-${String(MOIS[d2[2].toLowerCase()]).padStart(2, '0')}-${d2[1].padStart(2, '0')}`;
  else if (d1 && +d1[2] <= 12 && +d1[1] <= 31) date = `${d1[3]}-${d1[2].padStart(2, '0')}-${d1[1].padStart(2, '0')}`;
  const somme = /((?:\d{1,3}(?:[ . ]\d{3})+|\d+),\d{2}) ?(?:€|eur\b|euros?\b)/gi;
  const cle = /(total|montant|à payer|a payer|net|reste|solde)[^\n]{0,60}?((?:\d{1,3}(?:[ . ]\d{3})+|\d+),\d{2}) ?(?:€|eur\b|euros?\b)/i.exec(s);
  const m = cle ? cle[2] : ((somme.exec(s) || [])[1] || '');
  return { type: typeDuTexte(s), emetteur: (EMETTEURS.find(([re]) => re.test(s)) || [, ''])[1], date, montant: m ? m.replace(/[ . ](?=\d{3})/g, ' ') + ' €' : '', bien_ou_sujet: '', texte: s.slice(0, 4000) };
}

// 20/11 (Franck ne veut pas payer la lecture) : un PDF qui contient déjà son texte (banques, prêts, bilans) est lu
// directement, gratuitement et sans limite (module unpdf). Seuls les scans et les photos passent par l'OCR.
export async function textePDF(buf) {
  try {
    const { extractText, getDocumentProxy } = await import('unpdf');
    const doc = await getDocumentProxy(new Uint8Array(buf));
    const { text } = await extractText(doc, { mergePages: false });
    const pages = (Array.isArray(text) ? text : [text]).map((t) => String(t || '').replace(/[ \t]+/g, ' ').trim());
    // 03/12 : compter les LETTRES de chaque page, pas les caractères. Un scan peut porter une couche de texte sans mots
    // (code-barres, n° de dossier : attestation de prêts CA Courbevoie) : il partait en « texte du PDF » vide au lieu de l'OCR.
    // Une seule page sans vrai texte (page scannée) = tout le PDF passe à l'OCR.
    return pages.length && pages.every(texteVrai) ? pages : null;
  } catch { return null; }
}
// 08/12 (point 1) : texte du PDF page par page, même si une page est presque vide. Les bilans Chelsy 2015-2018 ont du vrai
// texte (lu par la recherche Microsoft) mais une page sans mots les envoyait à l'OCR, qui rendait un texte vide :
// fiche « illisible : texte vide ». Ce texte sert de secours quand l'OCR lit moins de lettres que lui.
export async function textePDFBrut(buf) {
  try {
    const { extractText, getDocumentProxy } = await import('unpdf');
    const doc = await getDocumentProxy(new Uint8Array(buf));
    const { text } = await extractText(doc, { mergePages: false });
    return (Array.isArray(text) ? text : [text]).map((t) => String(t || '').replace(/[ \t]+/g, ' ').trim());
  } catch { return []; }
}
// Lot plaquette-n1-texte-2 (fiche docs/lancements/LOT-plaquette-n1-texte-2.json, avis « pro » M1-M3, F1-F2) : texte du PDF page par page pour
// ranger une plaquette, plus strict que textePDF sur les pages longues (aucune différence) et plus large sur les pages courtes : une page de
// moins de 40 lettres (texteVrai) n'est acceptée que si elle a au moins une lettre et si TOUTES les opérations de sa liste pdf.js sont des
// opérations de texte ou d'état de la liste fermée OPS_TEXTE_ETAT (une page de titre) ; une page de 0 lettre (blanche, ou dont le flux est
// abîmé, tronqué ou absent : pdf.js rend alors une page vide sans lever) est refusée (relecture M1, plus strict que le cas 5 de la fiche) ;
// toute autre opération (image de toute sorte, tracé, motif, forme, dégradé, annotation, setGState, opération inconnue) ou une police Type 3
// (glyphes dessinés) la refuse. Une page refusée, une erreur levée par pdf.js (document ouvert avec stopAtErrors) ou aucune page : null.
// Limite (comme les pages longues, et comme textePDF) : une page dont /Contents est un tableau et dont une partie seulement est abîmée peut
// rendre une page partielle acceptée si ce qui reste a au moins une lettre. textePDF, textePDFBrut et texteVrai ne changent pas.
const OPS_FERMEES = new Set(['save', 'restore', 'transform', 'dependency', 'beginText', 'endText', 'setFont', 'setTextMatrix', 'moveText',
  'setLeadingMoveText', 'nextLine', 'setLeading', 'setCharSpacing', 'setWordSpacing', 'setHScale', 'setTextRise', 'setTextRenderingMode', 'showText',
  'showSpacedText', 'nextLineShowText', 'nextLineSetSpacingShowText', 'setFillRGBColor', 'setStrokeRGBColor', 'setFillGray', 'setStrokeGray',
  'setFillCMYKColor', 'setStrokeCMYKColor', 'beginMarkedContent', 'beginMarkedContentProps', 'endMarkedContent']);
/** liste fermée en lecture seule (relecture F3 : le Set lui-même n'est pas exporté) */
export const OPS_TEXTE_ETAT = Object.freeze({ /** @param {string} n */ has: (n) => OPS_FERMEES.has(n) });
/** vrai si chaque opération (nom pdf.js) est dans la liste fermée @param {string[]} noms */
export const opsTexteEtEtat = (noms) => noms.every((n) => OPS_FERMEES.has(n));
/** Pages d'un document déjà ouvert (le test y compte les appels à getOperatorList) ; lève en cas d'erreur. @param {any} doc @returns {Promise<string[] | null>} */
export async function pagesSansScan(doc) {
  const { extractText, getResolvedPDFJS } = await import('unpdf');
  const { OPS } = await getResolvedPDFJS();
  /** @type {Record<number, string>} */ const nom = Object.fromEntries(Object.entries(OPS).map(([k, v]) => [v, k]));
  const { text } = await extractText(doc, { mergePages: false });
  const pages = (Array.isArray(text) ? text : [text]).map((t) => String(t || '').replace(/[ \t]+/g, ' ').trim());
  if (!pages.length || pages.length !== doc.numPages) return null;
  for (let i = 0; i < pages.length; i++) {
    if (texteVrai(pages[i])) continue; // page longue : comme textePDF, sans liste d'opérations (M3)
    if (!lettres(pages[i])) return null; // relecture M1 : page de 0 lettre (blanche ou flux abîmé rendu vide) refusée
    const page = await doc.getPage(i + 1);
    const ol = await page.getOperatorList();
    if (!opsTexteEtEtat(ol.fnArray.map((/** @type {number} */ f) => nom[f] || '?'))) return null;
    for (let j = 0; j < ol.fnArray.length; j++) {
      if (ol.fnArray[j] !== OPS.setFont) continue;
      const police = page.commonObjs.get(ol.argsArray[j][0]); // lève si la police n'est pas chargée : null plus haut
      if (!police || police.isType3Font !== false) return null; // F1 : Type 3 (ou drapeau absent) refusé
    }
  }
  return pages;
}
export async function textePDFSansScan(buf) {
  /** @type {any} */ let doc = null;
  try {
    const { getDocumentProxy } = await import('unpdf');
    doc = await getDocumentProxy(new Uint8Array(buf), { stopAtErrors: true }); // M2 : les erreurs que pdf.js signale (opérateur sans arguments, image absente) lèvent ; un flux abîmé rendu vide sans erreur est refusé plus haut (0 lettre)
    return await pagesSansScan(doc);
  } catch { return null; } finally { if (doc) { try { await doc.loadingTask.destroy(); } catch { /* F2 : mémoire libérée au mieux */ } } }
}
export const lettres = (t) => (String(t || '').match(/[A-Za-zÀ-ÿ]/g) || []).length;
/** @param {string[]} brut @param {any} r */
export const garderTextePdf = (brut, r) => { const n = lettres(brut.join('\n')); return n >= 40 && (!r || lettres(r.texte_complet || r.texte) < n); };
/** textes-coupes-2 : branche couche texte : OCR en échec = incomplet (jamais « coupe », message des relevés) ; OCR coupé = coupe et pages ; lecture courte tronquée à 4000 par champs() = incomplet. @param {any} r @param {boolean} complet */
export const marqueCoupe = (r, complet) => !r ? { incomplet: true } : r.coupe === true ? { coupe: true, ...(Number.isInteger(r.pages_lues) ? { pages_lues: r.pages_lues } : {}), ...(Number.isInteger(r.pages_total) ? { pages_total: r.pages_total } : {}) } : !complet && String(r.texte_complet || r.texte || '').length >= 4000 ? { incomplet: true } : {};
export const texteVrai = (t) => (String(t || '').match(/[A-Za-zÀ-ÿ]/g) || []).length >= 40;
/** @type {[RegExp, string][]} */
const TYPES_PDF = [
  [/grands?[- ]livres?/i, 'grand livre comptable'], [/tableau d.amortissement/i, 'tableau d’amortissement de prêt'],
  [/imprim[ée] fiscal unique|\bifu\b|2561/i, 'imprimé fiscal unique (IFU)'], [/int[ée]r[êe]ts.{0,40}(pr[êe]t|emprunt)/i, 'attestation d’intérêts d’emprunt'],
  [/comptes annuels|bilan actif|liasse fiscale|\b2033\b|\b2050\b/i, 'comptes annuels et liasse fiscale'], [/avis d.imp[ôo]t|avis d.imposition/i, 'avis d’impôt'],
  [/attestation fiscale/i, 'attestation fiscale'], [/re[çc]u fiscal/i, 'reçu fiscal'], [/appel de fonds/i, 'appel de fonds de copropriété'],
  [/relev[ée] de (compte|g[ée]rance)|compte rendu de g[ée]rance/i, 'relevé'], [/\bfacture\b/i, 'facture'], [/\bdevis\b/i, 'devis'], [/\bcontrat\b/i, 'contrat']
];
export const typeDuTexte = (t) => (TYPES_PDF.find(([re]) => re.test(String(t || '').slice(0, 3000))) || [, 'document'])[1];

// Lit un fichier (Buffer) : texte du PDF, sinon OCR Tesseract (tout gratuit). Renvoie le contenu, ou l'erreur avec les vraies causes.
export async function lireContenu(type, buf, { complet = false, fin = Date.now() + BUDGET_MS, nom = '', dossier = '', maxOctets = MAX_LECTURE } = {}) {
  // 05/12 (SEC2) : un papier de locataire n'est jamais lu ni envoyé à une IA
  if (nom || dossier) { const { estLocataire, REFUS_LOCATAIRE } = await import('./_locataires.js'); if (estLocataire({ nom, dossier })) return { erreur: REFUS_LOCATAIRE }; }
  const mime = mimeOk(type);
  const max = /pdf/.test(mime) ? Math.min(maxOctets, MAX_PDF_ONEDRIVE) : MAX_LECTURE; // 40 Mo seulement pour un PDF OneDrive
  if (buf.length > max) return { erreur: `Trop gros pour la lecture (plus de ${Math.round(max / 1048576)} Mo).` };
  // 06/12 (COL10) : facture électronique (XML UBL ou CII, PDF Factur-X) : chiffres pris dans le XML, fichier jamais modifié
  const fx = await import('./_facturx.js');
  const elec = fx.lireFactureElectronique({ type: mime, buf, nom });
  if (elec && elec.erreur) return { erreur: 'Facture électronique illisible : ' + elec.erreur };
  const piece = (t) => ({ _texte: true, _texteEntier: String(t), _montants: montantsDuTexte(t), _contextes: contextesDuTexte(t), _formulaires: formulairesDuTexte(t), _periodes: periodesDuTexte(t) }); // 3e relecture : chaque nombre avec son libellé ; 20/12 (lot 13) : texte entier gardé une fois (texte-piece:<sha>), jamais montré
  const texteXml = () => piece(fx.texteFacture(/** @type {any} */ (elec).facture)); // V1 : montants de la pièce, gardés par le serveur
  if (elec && fx.estXml(mime, nom)) return { ...fx.champsFacture(elec.facture), resume: 'Facture électronique lue dans son XML.', lu_par: 'XML de la facture (gratuit)', ...texteXml() };
  if (!LISIBLE.test(mime)) return { erreur: 'Format non lisible (' + (type || 'inconnu') + ') : seulement PDF, image ou facture XML (UBL, CII).' };
  const enPlus = elec ? { facture: elec.facture, texte_facture: fx.texteFacture(elec.facture) } : {};
  let brut = /** @type {string[]} */ ([]);
  if (/pdf/.test(mime)) {
    const pages = await textePDF(buf);
    if (!pages) brut = await textePDFBrut(buf);
    if (pages) {
      const vrai = piece(`${pages.join('\n')}\n${enPlus.texte_facture || ''}`); // V1 : texte entier, pas seulement le début montré
      const lu_par = 'texte du PDF (gratuit)';
      if (complet) return { texte_complet: pages.map((p, i) => `=== Page ${i + 1} ===\n${p}`).join('\n\n'), lu_par, ...enPlus, ...vrai };
      const tout = pages.join('\n');
      // Audit 04/12 (B3) : date, émetteur et montant devinés aussi pour un PDF à texte (avant : vides, seul l'OCR les donnait)
      const lu = { ...champs(tout), resume: 'Texte du PDF lu directement (début ci-dessous ; complet = true pour tout le texte).', texte: tout.slice(0, 4000), lu_par };
      return elec ? { ...lu, ...fx.champsFacture(elec.facture), texte: `${enPlus.texte_facture}\n\n${lu.texte}`, ...enPlus, ...vrai } : { ...lu, ...vrai };
    }
    if (elec) return { ...fx.champsFacture(elec.facture), resume: 'Factur-X : chiffres lus dans le XML (PDF sans texte).', lu_par: 'XML de la facture (gratuit)', ...texteXml() };
  }
  const causes = [];
  const r = await ocrLocal(mime, buf, { complet, fin, causes });
  // 08/12 (point 1) : l'OCR lit moins de lettres que la couche texte du PDF (ou échoue) : on garde le texte du PDF, lu tel quel
  if (garderTextePdf(brut, r)) {
    // OCR plus pauvre mais pas vide (PDF mêlant pages en texte et pages scannées) : son texte est ajouté, rien n'est jeté
    const ro = /** @type {any} */ (r), ocr = ro ? String(ro.texte_complet || ro.texte || '').trim() : '';
    const tout = brut.join('\n') + (ocr ? '\n\n=== Lu par OCR ===\n' + ocr : '');
    const lu_par = 'texte du PDF (gratuit ; OCR ' + (r ? 'plus pauvre' : 'en échec') + ')';
    const vrai = piece(`${tout}\n${enPlus.texte_facture || ''}`);
    if (complet) return { texte_complet: brut.map((p, i) => `=== Page ${i + 1} ===\n${p}`).join('\n\n') + (ocr ? '\n\n=== Lu par OCR ===\n' + ocr : ''), lu_par, ...enPlus, ...vrai, ...marqueCoupe(r, complet) };
    return { ...champs(tout), resume: 'Texte du PDF lu directement (début ci-dessous ; complet = true pour tout le texte).', texte: tout.slice(0, 4000), lu_par, ...enPlus, ...vrai, ...marqueCoupe(r, complet) };
  }
  if (r) return r;
  console.warn('lecture impossible :', causes.join(' | '));
  return { erreur: 'Lecture impossible.', causes };
}

export async function lirePJ(at, { messageId, seulement, complet = false }) {
  const fin = Date.now() + BUDGET_MS;
  const tout = await listerPJ(at, messageId);
  const mots = String(seulement || '').toLowerCase().split(/\s+/).filter(Boolean);
  // 06/12 (COL10) : les factures XML (UBL, CII) se lisent aussi
  const { estXml } = await import('./_facturx.js');
  const lisibles = tout.filter((x) => (!x.inline || /pdf/i.test(x.type)) && (LISIBLE.test(mimeOk(x.type)) || estXml(x.type, x.nom))
    && (!mots.length || mots.every((m) => String(x.nom).toLowerCase().includes(m))));
  const max = complet ? 1 : 5;
  const choix = lisibles.slice(0, max);
  if (!choix.length) return { lus: [], pieces_jointes: tout, autres_pieces_jointes: tout.map((x) => x.nom), message: 'Aucune pièce jointe PDF ou image à lire.' };
  const lus = [];
  for (const x of choix) {
    if (x.taille_ko * 1024 > MAX_LECTURE) { lus.push({ nom: x.nom, erreur: 'Trop gros pour la lecture (plus de 15 Mo).' }); continue; }
    if (resteMs(fin) < 10000) { lus.push({ nom: x.nom, erreur: 'Pas le temps : relis cette pièce jointe seule (seulement = mots de son nom).' }); continue; }
    const r = await g(at, `/me/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(x.id)}/$value`);
    if (!r.ok) { lus.push({ nom: x.nom, erreur: 'téléchargement Outlook ' + r.status }); continue; }
    const buf = Buffer.from(await r.arrayBuffer());
    const lu = /** @type {any} */ (await lireContenu(x.type, buf, { complet, fin, nom: x.nom }));
    lus.push({ nom: x.nom, ...lu, ...(lu && !lu.erreur ? { empreinte: empreinte(buf) } : {}) }); // V1 : empreinte seulement si la lecture a réussi
  }
  // Audit 04/12 (M3) : au-delà de 5 (ou 1 en complet), les pièces jointes non lues sont TOUJOURS listées (avant : oubliées sans un mot)
  const autres = tout.filter((x) => !choix.includes(x)).map((x) => x.nom);
  const reste = lisibles.length - choix.length;
  return { lus, autres_pieces_jointes: autres, ...(reste > 0 ? { non_lues: reste, message: reste + ' autre(s) pièce(s) jointe(s) lisible(s) pas lue(s) : rappelle avec seulement = mots de son nom.' } : {}) };
}

// Lit un fichier OneDrive (chemin depuis la racine, ex. « 01 - Immobilier/…/scan.pdf »)
export async function lireFichierOneDrive(at, fichier, { complet = false } = {}) {
  const fin = Date.now() + BUDGET_MS;
  const p = propre(String(fichier || '').replace(/^.*?\/Documents\//, '').replace(/%[0-9A-F]{2}/gi, (x) => { try { return decodeURIComponent(x); } catch { return x; } }));
  if (!p) return { erreur: 'Donne le chemin du fichier OneDrive.' };
  const url = '/me/drive/root:/' + p.split('/').map(encodeURIComponent).join('/') + ':';
  const m = await g(at, url + '?$select=id,name,size,file,lastModifiedDateTime');
  if (m.status === 404) return { erreur: 'Fichier OneDrive introuvable : ' + p };
  if (!m.ok) throw new Error('OneDrive a répondu ' + m.status);
  const info = await m.json();
  if (!info.file) return { erreur: "Ce chemin est un dossier, pas un fichier." };
  const estPdf = /\.pdf$/i.test(info.name) || /pdf/i.test(String(info.file.mimeType || ''));
  if ((info.size || 0) > (estPdf ? MAX_PDF_ONEDRIVE : MAX_LECTURE)) return { nom: info.name, erreur: estPdf ? 'Trop gros pour la lecture (PDF de plus de 40 Mo).' : 'Trop gros pour la lecture (plus de 15 Mo).' };
  const d = await g(at, url + '/content');
  if (!d.ok) throw new Error('OneDrive a répondu ' + d.status + ' (téléchargement)');
  let type = (info.file.mimeType || d.headers.get('content-type') || '').toLowerCase();
  if (!LISIBLE.test(mimeOk(type)) && /\.pdf$/i.test(info.name)) type = 'application/pdf';
  if (/\.xml$/i.test(info.name)) type = 'application/xml'; // 06/12 (COL10) : facture XML
  const buf = Buffer.from(await d.arrayBuffer());
  const gros = buf.length > MAX_LECTURE; // au-delà de 15 Mo : 3 premières pages seulement, même avec complet (relecture D49)
  const lu = /** @type {any} */ (await lireContenu(type, buf, { complet: complet && !gros, fin, nom: info.name, dossier: p, maxOctets: estPdf ? MAX_PDF_ONEDRIVE : MAX_LECTURE }));
  // 08/12 (n° 1) : identifiant et date OneDrive rendus : noter_fiche_lue lie l'empreinte au fichier lui-même, pas à son seul nom
  return { nom: info.name, fichier: p, ...(info.id ? { onedrive_id: info.id, modifie: info.lastModifiedDateTime || null } : {}), ...lu, ...(lu && !lu.erreur ? { empreinte: empreinte(buf) } : {}) }; // V1 : empreinte seulement si la lecture a réussi
}

// ---------- Ouvrir un zip rangé dans OneDrive (20/11) ----------
// Le zip reste en place ; son contenu va dans un dossier du même nom, à côté (« impot_revenu2025.zip » → « impot_revenu2025/ »).
// Jamais d'écrasement (nom pris = renommé). Ensuite chaque fichier se lit avec lire_piece_jointe.
const MAX_ZIP = 60 * 1024 * 1024;
/** @param {any} at @param {any} fichier @param {{ dossier?: string }} [opts] */
export async function dezipperOneDrive(at, fichier, { dossier } = {}) {
  const p = propre(String(fichier || '').replace(/^.*?\/Documents\//, '').replace(/%[0-9A-F]{2}/gi, (x) => { try { return decodeURIComponent(x); } catch { return x; } }));
  if (!/\.zip$/i.test(p)) return { erreur: 'Donne le chemin OneDrive d’un fichier .zip.' };
  const url = '/me/drive/root:/' + p.split('/').map(encodeURIComponent).join('/') + ':';
  const m = await g(at, url + '?$select=name,size,file');
  if (m.status === 404) return { erreur: 'Zip introuvable dans OneDrive : ' + p };
  if (!m.ok) throw new Error('OneDrive a répondu ' + m.status);
  const info = await m.json();
  if ((info.size || 0) > MAX_ZIP) return { erreur: 'Zip trop gros (plus de 60 Mo).' };
  const d = await g(at, url + '/content');
  if (!d.ok) throw new Error('OneDrive a répondu ' + d.status + ' (téléchargement du zip)');
  const fichiers = lireZip(Buffer.from(await d.arrayBuffer()));
  const cible = propre(dossier) || p.replace(/\.zip$/i, '');
  const ranges = [], echecs = [];
  for (const f of fichiers) {
    const parties = f.nom.split('/');
    const nom = parties.pop();
    try { const r = await envoyerOneDrive(at, [cible, ...parties].join('/'), nom, f.donnees); ranges.push({ ...r, chemin: [cible, ...parties, r.nom].join('/') }); }
    catch (e) { if (e.reconnect) throw e; echecs.push({ nom: f.nom, erreur: e.message }); }
  }
  return { zip: p, dossier: cible, fichiers: ranges.length, ranges, echecs };
}
