// Pièces jointes de mails → OneDrive, sans limite de taille (décision du 05/11).
// Le serveur télécharge la pièce jointe depuis Outlook et l'envoie dans OneDrive par morceaux (« upload session »),
// donc un zip de 9 Mo (bail du Havre) ou plus passe sans problème. Gratuit (Microsoft Graph).
// Jamais de suppression ni d'écrasement : si le nom existe déjà dans le dossier, OneDrive renomme (« nom 1.pdf »).

const G = 'https://graph.microsoft.com/v1.0';
const PETIT = 4 * 1024 * 1024; // jusqu'à 4 Mo : envoi en une fois
const MORCEAU = 320 * 1024 * 10; // 3,2 Mo (multiple de 320 Kio, exigé par OneDrive)
// Vrais documents seulement (pas les logos ni les images de signature)
const IMAGE = /^image\//i;

async function g(at, url, opts = {}) {
  const r = await fetch(url.startsWith('http') ? url : G + url, { ...opts, headers: { Authorization: 'Bearer ' + at, ...(opts.headers || {}) } });
  if (r.status === 401 || r.status === 403) { const e = new Error('droit refusé'); e.reconnect = true; throw e; }
  return r;
}

// Chemin OneDrive nettoyé : « 04 - Quotidien/Le Havre » (sans / au début ni à la fin)
const propre = (p) => String(p || '').replace(/\\/g, '/').split('/').map((x) => x.trim()).filter((x) => x && x !== '.' && x !== '..').join('/');
const nomPropre = (n) => String(n || 'piece-jointe').replace(/[\\/:*?"<>|#%]/g, '-').trim().slice(0, 200) || 'piece-jointe';
const chemin = (dossier, nom) => '/me/drive/root:/' + [...propre(dossier).split('/'), nom].filter(Boolean).map(encodeURIComponent).join('/');

// Liste des pièces jointes d'un mail (sans le contenu)
export async function listerPJ(at, messageId) {
  const r = await g(at, `/me/messages/${encodeURIComponent(messageId)}/attachments?$select=id,name,size,contentType,isInline`);
  if (!r.ok) throw new Error('Outlook a répondu ' + r.status + ' (pièces jointes)');
  return ((await r.json()).value || [])
    .filter((x) => String(x['@odata.type'] || '').endsWith('fileAttachment'))
    .map((x) => ({ id: x.id, nom: x.name, taille_ko: Math.round((x.size || 0) / 1024), type: x.contentType || '', image: IMAGE.test(x.contentType || '') || !!x.isInline, inline: !!x.isInline }));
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

// Envoie un contenu (Buffer) dans OneDrive, quelle que soit sa taille
export async function envoyerOneDrive(at, dossier, nom, buf) {
  const cible = chemin(dossier, nomPropre(nom));
  if (buf.length <= PETIT) {
    const r = await g(at, cible + ':/content?@microsoft.graph.conflictBehavior=rename', { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: buf });
    if (!r.ok) throw new Error('OneDrive a refusé le fichier (' + r.status + ')');
    const d = await r.json();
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
  return { nom: fin.name, webUrl: fin.webUrl, taille_ko: Math.round((fin.size || buf.length) / 1024) };
}

// Range les pièces jointes d'un mail dans un dossier OneDrive.
// seulement : mots du nom de fichier à garder (sinon tous les vrais documents, sans les images de signature).
export async function rangerPJ(at, { messageId, dossier, seulement, avecImages = false }) {
  const tout = await listerPJ(at, messageId);
  const mots = String(seulement || '').toLowerCase().split(/\s+/).filter(Boolean);
  const choix = tout.filter((x) => (mots.length ? mots.every((m) => String(x.nom).toLowerCase().includes(m)) : (avecImages || !x.image)));
  if (!choix.length) return { ranges: [], pieces_jointes: tout, message: 'Aucune pièce jointe ne correspond.' };
  const ranges = [];
  const echecs = [];
  for (const x of choix) {
    try {
      const r = await g(at, `/me/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(x.id)}/$value`);
      if (!r.ok) throw new Error('téléchargement Outlook ' + r.status);
      const buf = Buffer.from(await r.arrayBuffer());
      ranges.push(await envoyerOneDrive(at, dossier, x.nom, buf));
    } catch (e) {
      if (e.reconnect) throw e;
      echecs.push({ nom: x.nom, erreur: e.message });
    }
  }
  return { ranges, echecs, dossier: propre(dossier) };
}
