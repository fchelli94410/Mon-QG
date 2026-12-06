// Règles du robot des factures qui se connecte seul aux sites (DC20, SEC4, 06/12/2026). Fonctions pures, sans navigateur
// ni Windows, testées par tests/sites-factures.test.js ; utilisées par pc/factures.mjs.
// - liste des sites : pc/sites-factures.json (pas dans le code), vérifiée par validerConfig ;
// - téléchargement prudent : seulement des liens ou boutons de PDF, jamais Payer, Valider, Virement, Signer, Modifier, Supprimer ;
// - code SMS, double authentification, captcha : arrêt pour ce site, une seule demande à Franck à la fois (la plus ancienne) ;
// - passage de relevé (--passage) : texte des pages masqué avant écriture (mot de passe, code, cryptogramme, carte, IBAN).

// États d'un site dans le bilan (en plus de ceux de pc/seance.mjs : restée ouverte, fermée, reconnexion, erreur).
export const ETATS = {
  seul: 'connecté seul',
  code: 'code à donner par Franck',
  absent: 'mot de passe absent du coffre',
  page: 'page à régler'
};

// Champs permis dans une fiche de site : aucun champ de secret (identifiant, mot de passe, code, numéro de compte).
const CHAMPS = ['id', 'nom', 'type', 'connexion', 'documents', 'paiement', 'profil', 'deconnecte', 'selecteurs', 'deuxEtapes', 'connexionSeule', 'remarque', 'source'];
const SELECTEURS = ['identifiant', 'motDePasse', 'bouton', 'suivant'];
const TYPES = ['operateur', 'energie', 'plateforme', 'copropriete', 'assurance', 'administration', 'logiciel', 'banque'];
const EXCLUS_TOUJOURS = /impots\.gouv|franceconnect/i; // SEC3

// Vérifie la configuration ; renvoie la liste des problèmes (vide = bonne).
export function validerConfig(conf) {
  const pb = [];
  if (!conf || !Array.isArray(conf.sites) || !conf.sites.length) return ['aucun site dans la configuration'];
  const vus = new Set();
  for (const s of conf.sites) {
    const n = s.id || '(sans id)';
    if (!/^[a-z0-9]+$/.test(s.id || '')) pb.push(`${n} : id en minuscules et chiffres seulement`);
    if (vus.has(s.id)) pb.push(`${n} : id en double`);
    vus.add(s.id);
    for (const k of Object.keys(s)) if (!CHAMPS.includes(k)) pb.push(`${n} : champ « ${k} » non permis`);
    if (!s.nom) pb.push(`${n} : nom manquant`);
    if (!TYPES.includes(s.type)) pb.push(`${n} : type « ${s.type} » inconnu`);
    if (!s.source) pb.push(`${n} : source manquante`);
    for (const k of ['connexion', 'documents', 'paiement', 'profil']) {
      const u = s[k];
      if (u === null || (u === undefined && k !== 'connexion')) continue;
      if (typeof u !== 'string' || !/^https:\/\/[^\s]+$/.test(u)) pb.push(`${n} : ${k} doit être une adresse https (ou null)`);
      else if (EXCLUS_TOUJOURS.test(u)) pb.push(`${n} : ${k} vers impots.gouv ou FranceConnect interdit (SEC3)`);
    }
    if (EXCLUS_TOUJOURS.test(`${s.id} ${s.nom}`)) pb.push(`${n} : impots.gouv et FranceConnect sont exclus (SEC3)`);
    if (s.deconnecte) { try { new RegExp(s.deconnecte, 'i'); } catch { pb.push(`${n} : motif « déconnecté » illisible`); } }
    for (const [k, v] of Object.entries(s.selecteurs || {})) {
      if (!SELECTEURS.includes(k)) pb.push(`${n} : sélecteur « ${k} » non permis`);
      if (typeof v !== 'string' || !/[[#.:=]|^[a-z]+$/i.test(v)) pb.push(`${n} : sélecteur « ${k} » n'est pas un sélecteur CSS`);
    }
  }
  return pb;
}

// Valeurs par défaut sûres : champ mot de passe, champ e-mail ou identifiant visible, bouton d'envoi du formulaire.
const visible = (liste) => liste.map((x) => `${x}:visible`).join(', ');
export const DEFAUTS = {
  identifiant: visible(['input[autocomplete=username]', 'input[type=email]', 'input[name*=login i]', 'input[name*=user i]', 'input[name*=ident i]', 'input[name*=mail i]', 'input[id*=login i]', 'input[id*=user i]', 'input[id*=ident i]', 'input[id*=mail i]', 'input[type=text]']),
  motDePasse: visible(['input[type=password]']),
  bouton: visible(['button[type=submit]', 'input[type=submit]', 'button:has-text("Se connecter")', 'button:has-text("Connexion")', 'button:has-text("Continuer")', 'button:has-text("Suivant")']),
  deconnecte: 'login|connexion|signin|sign-in|identifi|authentif|/auth'
};
export function avecDefauts(s) {
  const sel = { ...DEFAUTS, ...(s.selecteurs || {}) };
  return { ...s, banque: s.type === 'banque', connexionSeule: s.connexionSeule !== false, selecteurs: { identifiant: sel.identifiant, motDePasse: sel.motDePasse, bouton: sel.bouton, suivant: sel.suivant || sel.bouton }, deconnecte: new RegExp(s.deconnecte || DEFAUTS.deconnecte, 'i') };
}

// Mots qui interdisent un clic (lecture seule, banques comprises).
export const INTERDIT = /payer|paiement en ligne|r[ée]gler|valider|virement|virer|signer|signature|modifier|supprimer|r[ée]silier|commander|acheter|souscrire|ajouter|transf[ée]rer|envoyer/i;
const PDF_TEXTE = /t[ée]l[ée]charg|\bpdf\b|facture|relev[ée]/i;

// Lien ou bouton de PDF permis : { texte, href, download } lus sur la page.
export function lienPermis({ texte = '', href = '', download = null } = {}) {
  const t = String(texte).replace(/\s+/g, ' ').trim();
  if (INTERDIT.test(t) || INTERDIT.test(String(href || '').replace(/\.pdf.*$/i, ''))) return false;
  if (/^\s*javascript:\s*(void|$)/i.test(href || '') && !PDF_TEXTE.test(t)) return false;
  return /\.pdf(\?|#|$)/i.test(href || '') || download !== null && download !== undefined || PDF_TEXTE.test(t);
}

// Bouton de connexion : jamais un mot interdit sur une banque (« Valider » compris) ; ailleurs, jamais payer, virement…
export function boutonPermis(texte, banque) {
  const t = String(texte || '');
  if (banque) return !INTERDIT.test(t);
  return !INTERDIT.test(t.replace(/valider/ig, ''));
}

// Ce que montre la page après l'envoi : code (SMS, double authentification), captcha, ou rien de bloquant.
const CODE = /code (de v[ée]rification|de s[ée]curit[ée]|de confirmation|à usage unique|re[çc]u|envoy[ée])|double authentification|authentification forte|v[ée]rifi(ez|er|cation de) votre identit[ée]|saisissez le code|entrez le code|par sms|envoy[ée] par sms|one-time|two-factor|2fa|verification code|(validez|confirmez) (la connexion|depuis|sur)[^.\n]{0,30}(appli|t[ée]l[ée]phone)/i;
const CAPTCHA = /captcha|je ne suis pas un robot|i'?m not a robot|v[ée]rifi(ez|cation) que vous [êe]tes (un )?humain|are you human|cloudflare|hcaptcha|recaptcha/i;
export function blocage(texte = '') {
  if (CAPTCHA.test(texte)) return 'captcha';
  if (CODE.test(texte)) return 'code';
  return null;
}
// Le champ de code est-il un champ d'appli d'authentification (où un code TOTP calculé peut être mis) ?
export const CHAMP_CODE = visible(['input[autocomplete=one-time-code]', 'input[name*=otp i]', 'input[name*=totp i]', 'input[id*=otp i]', 'input[name*=code i]', 'input[id*=code i]']);

// Une seule demande à Franck à la fois : la plus ancienne d'abord. demandes : { idSite: { nom, depuis, raison } }.
export function prochaineDemande(demandes = {}) {
  const l = Object.entries(demandes).map(([id, d]) => ({ id, ...d })).sort((a, b) => String(a.depuis).localeCompare(String(b.depuis)) || a.id.localeCompare(b.id));
  if (!l.length) return null;
  const d = l[0];
  return { ...d, texte: `Franck : ${d.nom || d.id} demande un code${d.raison && d.raison !== 'code' ? ` (${d.raison})` : ''}`, enAttente: l.length - 1 };
}

// --- Passage de relevé (--passage) : texte des pages de paiement et de profil, masqué avant écriture.
export function masquer(texte = '') {
  let t = String(texte);
  // IBAN : pays + 4 derniers caractères seulement
  t = t.replace(/\b([A-Z]{2})\d{2}(?:[ -]?[A-Z0-9]{2,4}){3,8}\b/g, (m, pays) => { const c = m.replace(/[ -]/g, ''); return c.length >= 14 ? `${pays} •••• ${c.slice(-4)}` : m; });
  // carte (13 à 19 chiffres) : 4 derniers seulement
  t = t.replace(/\b(?:\d[ -]?){12,18}\d\b/g, (m) => `•••• •••• •••• ${m.replace(/\D/g, '').slice(-4)}`);
  // cryptogramme, mot de passe, code, PIN : la valeur après le mot est effacée
  t = t.replace(/(cryptogramme|cvv2?|cvc|code de s[ée]curit[ée])(\s*[:=]?\s*)\d{3,4}\b/gi, '$1$2•••');
  t = t.replace(/(mot de passe|password|mdp|passcode)(\s*[:=]\s*)\S+/gi, '$1$2••••••');
  t = t.replace(/\b(code|otp|pin)\b([^\n\d]{0,25}?[:=]?\s*)\d{4,8}\b/gi, '$1$2••••');
  return t;
}

export function heureParis(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value]));
  return { jour: `${p.year}-${p.month}-${p.day}`, texte: `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute} (heure de Paris)` };
}

// En-tête d'un fichier de passage : date et heure de Paris, site, adresse, résultat et mode de connexion.
export function enTetePassage({ quand = new Date(), site = {}, url = '', connexion = '', mode = '' } = {}) {
  return [`Passage du ${heureParis(quand).texte}`, `Site : ${site.nom || site.id} (${site.id})`, `Adresse : ${url || 'aucune'}`, `Connexion : ${connexion}`, `Mode de connexion constaté : ${mode || 'inconnu'}`, '---', ''].join('\n');
}
