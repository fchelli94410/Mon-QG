// Adresse de rangement (26/11/2026, demande de Franck) : config/boites.json › rangement.adresse (ou +justif, +docs).
// Franck s'envoie une photo, un scan ou un PDF (facture, ticket, lettre de la banque, avis d'impôt…), avec un mot dans le mail
// (« LMNP Saint-Maurice », « Repas S. Mirault - Panda Services », « lettre BRED perso »). À chaque passage du tri :
// chaque pièce jointe est lue (texte du PDF, sinon Gemini), renommée « AAAA-MM-JJ - Émetteur - Objet - montant - Entité »
// et rangée dans le bon dossier OneDrive. Le mail est marqué « Rangé Mon QG » ; le Journal dit où est chaque fichier.
// Jamais de doute rangé au hasard : sans entité reconnue, le fichier va dans « 00 - Claude/À classer » avec une question.
import { siLu, LMNP as CONFIG_LMNP, COMMUN, BOITES, SOCIETES_TENUES, NOM_COMPLET, RE_MES_ADRESSES } from './_config.js'; import { nomRange } from './_nom_range.js'; import { mentionsPiece } from './_compta_cibler.js'; // 06/12 (COL19)

const G = 'https://graph.microsoft.com/v1.0';
// 07/12 (T13) : adresse et arborescence lues dans config/boites.json › rangement (jamais écrites ici)
const R = BOITES.rangement || {};
export const ADRESSE = siLu(() => R.adresse || ''); // lot 72h : privée, comme son motif
export const ADRESSE_RE = siLu(() => (R.adresseMotif ? new RegExp(R.adresseMotif, 'i') : /(?!)/));
const ENTITES = (R.entites || []).map((e) => ({ ...e, re: new RegExp(e.motif, 'i') }));
const PERSO_R = R.perso ? { ...R.perso, re: new RegExp(R.perso.motif, 'i') } : null;
const gabarit = (t, v) => String(t || '').replace(/<(an|aa|mm|bien|dossier)>/g, (m, k) => (v[k] == null ? '' : String(v[k])));
const dossierDe = (e, nat, v) => `${e.racine}/${gabarit((e.natures || {})[nat] || e.autre, v)}`;
/** Dossier racine des frais d'une entité (« FCI ») et dossier des frais d'un jour (AAAA-MM-JJ), lus dans config/boites.json. */
export const racineFrais = (entite) => { const e = ENTITES.find((x) => x.entite === entite); return e && e.frais ? `${e.racine}/${e.frais}` : null; };
export const dossierFraisDu = (entite, jour) => { const e = ENTITES.find((x) => x.entite === entite); return e ? dossierDe(e, 'frais', { an: jour.slice(0, 4), aa: jour.slice(2, 4), mm: jour.slice(5, 7) }) : null; };
export const CATEGORIE = 'Rangé Mon QG';
// 07/12 (T13) : mots d'entité ôtés d'un commentaire : sociétés de config/gestion.json (nom puis id, plus long d'abord), lmnp, perso, pour
const MOTS_ENTITES = new RegExp(`\\b(${['lmnp', 'perso', 'pour', ...new Set(SOCIETES_TENUES.flatMap((x) => [x.nom.toLowerCase(), x.id]))].sort((a, b) => b.length - a.length).map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'gi');

const sansAcc = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
const p2 = (n) => String(n).padStart(2, '0');

// Entités : mots du commentaire (ou du document) → dossier racine
const BIENS = CONFIG_LMNP.boite.ordre.map((id) => CONFIG_LMNP.biens.find((b) => b.id === id)).map((b) => [b.nomCourt, b.motsBoite]); // config/lmnp.json
const SOCIETES_CONTROLE = CONFIG_LMNP.boite.societesControle.map(([nom, re, dossier]) => [nom, new RegExp(re, 'i'), dossier]); // config/lmnp.json

// Nature du document : décide le sous-dossier (une facture de FCI va dans les frais du mois, une lettre de la banque dans Banque…)
// C88 (IND1) : mots courants ici ; noms des fournisseurs de l'utilisateur lus dans config/boites.json › rangement.fournisseursNature
const FN = R.fournisseursNature || {};
// motif du réglage illisible : écarté avec un avertissement (sans sa valeur), jamais de chargement planté ; casse ignorée
export const motifReglage = (/** @type {any} */ m, /** @type {string} */ ou) => {
  if (m == null || m === '') return null;
  try { new RegExp(String(m), 'i'); return String(m); } catch { console.warn(`config/boites.json › rangement.${ou} : motif illisible, écarté`); return null; }
};
const motsNature = (/** @type {string} */ courants, /** @type {string} */ cle) => new RegExp([courants, motifReglage(FN[cle], `fournisseursNature.${cle}`)].filter(Boolean).join('|'), 'i');
const NATURES = /** @type {[string, RegExp][]} */ ([
  ['banque', motsNature('banque|bancaire|releve de compte|\\brib\\b|pret|emprunt|carte bancaire', 'banque')],
  ['impots', motsNature('impot|dgfip|avis d.imposition|taxe|cfe|tva|declaration', 'impots')],
  ['assurance', motsNature('assurance|mutuelle|prevoyance|sinistre', 'assurance')],
  ['frais', motsNature('facture|ticket|note|repas|resto|restaurant|achat|courses|recu|abonnement|frais|peage|taxi|train|essence|parking', 'frais')]
]);
// LMNP nommé, location, ou une plateforme de location du réglage (config/boites.json › rangement.motsLocation)
const LOCATION = new RegExp(['\\blmnp\\b|location|locataire', motifReglage(R.motsLocation, 'motsLocation')].filter(Boolean).join('|'), 'i');
export function nature(t) {
  const x = sansAcc(t).toLowerCase();
  const n = NATURES.find(([, re]) => re.test(x));
  return n ? n[0] : 'courrier';
}

// Entité et dossier OneDrive d'après le commentaire de Franck d'abord, puis le texte du document
export function destination(commentaire, texteDoc, jour) {
  const an = jour.slice(0, 4), aa = jour.slice(2, 4), mm = jour.slice(5, 7);
  const tout = `${commentaire} ${texteDoc}`;
  const c = sansAcc(commentaire);
  const nat = nature(`${commentaire} ${String(texteDoc).slice(0, 600)}`);
  const nommee = ENTITES.some((e) => e.re.test(c)) || (PERSO_R && PERSO_R.re.test(c)) || /\blmnp\b/i.test(c); // une entité est déjà nommée dans le commentaire
  const dans = (re) => re.test(c) || (!nommee && re.test(sansAcc(texteDoc).slice(0, 1500)));
  const bien = BIENS.find(([, re]) => re.test(c)) || null;
  // 1. sociétés de l'utilisateur (mot du commentaire)
  const soc = ENTITES.find((e) => e.re.test(c));
  if (soc) return { entite: soc.entite, dossier: dossierDe(soc, nat, { an, aa, mm }), nature: nat };
  // 2. sociétés suivies en contrôle
  const sc = SOCIETES_CONTROLE.find(([, re]) => re.test(c));
  if (sc) return { entite: sc[0], dossier: gabarit(R.sciControle, { dossier: sc[2] }), nature: nat };
  // 3. LMNP : un bien nommé, ou « lmnp » seul (dossier Commun)
  if (bien || LOCATION.test(c)) {
    const b = bien ? bien[0] : (BIENS.find(([, re]) => re.test(sansAcc(texteDoc).slice(0, 1500))) || [null])[0];
    return { entite: b || 'LMNP', dossier: gabarit(R.lmnp, { aa, bien: b || 'Commun' }), nature: nat };
  }
  // 4. perso
  if (PERSO_R && PERSO_R.re.test(c)) return { entite: PERSO_R.entite, dossier: dossierDe(PERSO_R, nat, { an, aa, mm }), nature: nat };
  // 5. rien dans le commentaire : un bien ou une société reconnu dans le document lui-même
  const scDoc = SOCIETES_CONTROLE.find(([, re]) => dans(re));
  const socDoc = ENTITES.find((e) => e.re.test(sansAcc(texteDoc).slice(0, 1500)));
  if (socDoc) return { entite: socDoc.entite, dossier: dossierDe(socDoc, nat, { an, aa, mm }), nature: nat };
  if (scDoc) return destination(scDoc[0] + ' ' + commentaire, texteDoc, jour);
  void tout;
  return { entite: null, dossier: COMMUN.dossierArrivee, nature: nat }; // dossier d'arrivée unique (config/commun.json, COL19)
}

// Date du document : celle lue dans le document (JJ/MM/AAAA ou AAAA-MM-JJ), sinon le jour d'envoi
export function dateDoc(lu, recu) {
  const t = String((lu && lu.date) || '');
  let m = /(\d{1,2})[/.-](\d{1,2})[/.-](20\d\d)/.exec(t);
  if (m) return `${m[3]}-${p2(m[2])}-${p2(m[1])}`;
  m = /(20\d\d)-(\d\d)-(\d\d)/.exec(t);
  if (m) return m[0];
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(recu || Date.now()));
}

// Nom selon la règle de Franck : « AAAA-MM-JJ - Émetteur - Objet - 12,34 EUR - Entité.ext » (06/12, COL19 : nom unique nomRange)
export const nomDoc = ({ jour, emetteur, objet, montant, entite, ext }) => nomRange({ date: jour, emetteur, type: objet, montant, entite: entite || 'à classer', ext });

// Objet = le commentaire de Franck sans les mots qui ne servent qu'à dire l'entité
export function objetDe(commentaire, lu) {
  const o = String(commentaire || '').replace(MOTS_ENTITES, ' ').replace(/[,;:]+/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^(-\s*)+|(\s*-)+$/g, '').trim();
  const sansBien = BIENS.reduce((s, [, re]) => s.replace(re, ''), o).replace(/\s+/g, ' ').trim().replace(/^(-\s*)+|(\s*-)+$/g, '').trim();
  const r = sansBien || (lu && (lu.type || lu.resume) ? String(lu.type || lu.resume).slice(0, 60) : 'document');
  return r.charAt(0).toUpperCase() + r.slice(1);
}

// Le mot de Franck : l'objet du mail (sans « TR : », « Fwd : ») et le début du texte, sans signature ni mail transféré
// (essai du 26/11 : « Sincères Salutations. Franck CHELLI De … Envoyé … » était entré dans le nom du fichier)
// 07/12 (T13) : la signature de l'utilisateur (config/profil.json › nomComplet) coupe aussi le texte
const FIN_TEXTE = new RegExp(['sinc[èe]res salutations', 'cordialement', '(?:^|\\s)--(?:\\s|$)', 'envoy[ée] (de|avec)', 'de\\s*:', 'from\\s*:', NOM_COMPLET && String(NOM_COMPLET).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, ' ')].filter(Boolean).join('|'), 'i');
export function commentaireDe(sujet, texte) {
  const s = String(sujet || '').replace(/^\s*((tr|fwd?|re|transf[ée]r[ée])\s*:\s*)+/i, '').replace(/^\[scan\][\d\s:-]*/i, '').trim();
  const t = String(texte || '').split(FIN_TEXTE)[0].replace(/\s+/g, ' ').trim();
  return `${s} ${t}`.replace(/\s+/g, ' ').trim().slice(0, 200);
}

async function g(at, url, opts = {}) {
  const r = await fetch(url.startsWith('http') ? url : G + url, { ...opts, headers: { Authorization: 'Bearer ' + at, ...(opts.headers || {}) } });
  if (r.status === 401 || r.status === 403) { throw Object.assign(new Error('droit refusé'), { reconnect: true }); }
  return r;
}

// En-tête Authentication-Results du mail : true si SPF, DMARC ou l’authentification composite d’Exchange a échoué net
async function authentEchouee(at, id) {
  const r = await g(at, `/me/messages/${encodeURIComponent(id)}?$select=internetMessageHeaders`);
  if (!r.ok) throw new Error('en-têtes du mail ' + r.status); // relecture : jamais « de Franck » sans avoir pu vérifier (repris au passage suivant)
  const h = ((await r.json()).internetMessageHeaders || []).filter((x) => /^authentication-results$/i.test(x.name)).map((x) => x.value).join(' ');
  return /\b(?:spf|dmarc|compauth)=fail\b/i.test(h); // « softfail » (scanner, relais) ne suffit pas à refuser
}

// Un passage : les mails envoyés à l'adresse de rangement, pas encore rangés (au plus 4 pièces jointes par passage)
export async function rangerEnvoisAMoi(at, { max = 4 } = {}) {
  const { listerPJ, lireContenu, envoyerOneDrive, textePDF } = await import('./_pj.js');
  const r = await g(at, '/me/mailFolders/inbox/messages?$select=id,subject,from,toRecipients,ccRecipients,receivedDateTime,hasAttachments,categories,bodyPreview&$orderby=receivedDateTime desc&$top=60');
  if (!r.ok) throw new Error('Outlook ' + r.status);
  const mails = ((await r.json()).value || []).filter((m) => !(m.categories || []).includes(CATEGORIE)
    && [...(m.toRecipients || []), ...(m.ccRecipients || [])].some((x) => ADRESSE_RE.test(((x || {}).emailAddress || {}).address || '')));
  const ranges = [], questions = [], ecartes = [];
  let reste = max;
  for (const m of mails) {
    if (reste <= 0) break;
    // 08/12 (go de Franck) : l'adresse sert aussi d'adresse de facturation donnée aux fournisseurs. Mail de Franck (ses adresses,
    // config/profil.json) : son mot décide du dossier, comme avant. Mail de quelqu'un d'autre : son sujet ne décide jamais
    // de rien, et seul un PDF dont le texte porte vendeur, date, montant et numéro est gardé (dans « À classer ») (le reste est écarté, dit).
    const de = String(((m.from || {}).emailAddress || {}).address || '');
    // relecture du 08/12 : l'adresse devient publique ; un expéditeur imité (« de Franck » refusé par SPF, DKIM ou DMARC) est
    // traité comme un inconnu (en-tête Authentication-Results lu, jamais deviné)
    const deMoi = RE_MES_ADRESSES.test(de) && !(await authentEchouee(at, m.id));
    const commentaire = deMoi ? commentaireDe(m.subject, m.bodyPreview) : '';
    const pjs = m.hasAttachments ? (await listerPJ(at, m.id)).filter((x) => !(x.image && x.taille_ko < 30) && (deMoi || !x.image)) : [];
    if (!deMoi && !pjs.length) ecartes.push(`${de} « ${String(m.subject || '').slice(0, 60)} » : pas de facture PDF jointe`);
    let faits = 0;
    for (const x of pjs) {
      if (reste <= 0) break;
      reste--; faits++;
      const rb = await g(at, `/me/messages/${encodeURIComponent(m.id)}/attachments/${encodeURIComponent(x.id)}/$value`);
      if (!rb.ok) continue;
      const buf = Buffer.from(await rb.arrayBuffer());
      const lu = /** @type {any} */ (await lireContenu(x.type, buf, { fin: Date.now() + 25000, nom: x.nom || x.name || '' }).catch(() => ({})));
      const texte = [lu.emetteur, lu.bien_ou_sujet, lu.resume, lu.texte].filter(Boolean).join(' ');
      // relecture du 08/12 : pour un inconnu, les mentions sont lues dans le TEXTE BRUT du PDF (jamais les champs devinés), le
      // vendeur par un SIREN, SIRET ou n° de TVA écrit ; la pièce va toujours dans le dossier d'arrivée (« À classer ») avec la
      // question : un inconnu ne range jamais rien lui-même dans la compta
      if (!deMoi) {
        const brut = /pdf/i.test(String(x.type || '')) || /\.pdf$/i.test(x.nom || '') ? ((await textePDF(buf)) || []).join('\n') : '';
        const p = mentionsPiece(brut);
        if (!p.ok) { ecartes.push(`${de} « ${x.nom || ''} » : pas une facture lisible (manque ${p.manque.join(', ')})`); continue; }
      }
      const jour = dateDoc(lu, m.receivedDateTime);
      const d = deMoi ? destination(commentaire, texte, jour) : { entite: null, dossier: COMMUN.dossierArrivee, nature: nature(texte) };
      const ext = (/\.[a-z0-9]{2,5}$/i.exec(x.nom || '') || [''])[0].toLowerCase();
      const nom = nomDoc({ jour, emetteur: lu.emetteur || '', objet: objetDe(commentaire, lu), montant: lu.montant, entite: d.entite, ext });
      // même document déjà rangé (envoyé puis transféré) : même taille dans le dossier = doublon, pas de 2e copie
      const deja = await g(at, '/me/drive/root:/' + d.dossier.split('/').map(encodeURIComponent).join('/') + ':/children?$select=name,size&$top=999').then((x) => (x.ok ? x.json() : { value: [] })).catch(() => ({ value: [] }));
      if ((deja.value || []).some((f) => f.size === buf.length)) continue;
      const envoye = await envoyerOneDrive(at, d.dossier, nom, buf);
      ranges.push({ nom: envoye.nom, dossier: d.dossier, lien: envoye.webUrl, entite: d.entite });
      if (!d.entite) questions.push(`${envoye.nom} : c'est pour quoi (${SOCIETES_TENUES.map((x) => x.court).join(', ')}, un bien LMNP, perso) ?`);
    }
    // rangé (ou sans pièce jointe) : catégorie + lu, le mail reste retrouvable ; pas fini (trop de pièces jointes) : suite au prochain passage
    if (faits < pjs.length) break;
    await g(at, `/me/messages/${m.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ categories: [...(m.categories || []), CATEGORIE], isRead: true }) }).catch(() => {});
  }
  return { ranges, questions, ecartes, mails: mails.length };
}
