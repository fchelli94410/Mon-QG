// Règles du robot des factures qui se connecte seul aux sites (DC20, SEC4, 06/12/2026). Fonctions pures, sans navigateur
// ni Windows, testées par tests/sites-factures.test.js ; utilisées par pc/factures.mjs.
// - liste des sites : pc/sites-factures.json (pas dans le code), vérifiée par validerConfig ;
// - téléchargement prudent : seulement des liens ou boutons de PDF, jamais Payer, Valider, Virement, Signer, Modifier, Supprimer ;
// - code SMS, double authentification, captcha : arrêt pour ce site, une seule demande à Franck à la fois (la plus ancienne) ;
// - passage de relevé (--passage) : texte des pages masqué avant écriture (mot de passe, code, cryptogramme, carte, IBAN).

import path from 'node:path';

// États d'un site dans le bilan (en plus de ceux de pc/seance.mjs : restée ouverte, fermée, reconnexion, erreur).
export const ETATS = {
  seul: 'connecté seul',
  code: 'code à donner par Franck',
  absent: 'mot de passe absent du coffre',
  page: 'page à régler'
};

// Champs permis dans une fiche de site : aucun champ de secret (identifiant, mot de passe, code, numéro de compte).
const CHAMPS = ['n', 'id', 'nom', 'type', 'connexion', 'documents', 'paiement', 'profil', 'deconnecte', 'selecteurs', 'deuxEtapes', 'connexionSeule', 'domaines', 'remarque', 'source', 'qg']; // qg (V8) : id du site dans Mon QG, si plusieurs sites y partagent le domaine
const SELECTEURS = ['identifiant', 'motDePasse', 'bouton', 'suivant'];
const TYPES = ['operateur', 'energie', 'plateforme', 'copropriete', 'assurance', 'administration', 'logiciel', 'banque'];
const EXCLUS_TOUJOURS = /impots\.gouv|franceconnect/i; // SEC3
export const ADRESSES_INTERDITES = /franceconnect\.gouv\.fr|impots\.gouv\.fr/i; // SEC3 : aucune navigation vers ces sites

// Vérifie la configuration ; renvoie la liste des problèmes (vide = bonne).
export function validerConfig(conf) {
  const pb = [];
  if (!conf || !Array.isArray(conf.sites) || !conf.sites.length) return ['aucun site dans la configuration'];
  const vus = new Set();
  for (const s of conf.sites) {
    const n = s.id || '(sans id)';
    if (!/^[a-z0-9]+$/.test(s.id || '')) pb.push(`${n} : id en minuscules et chiffres seulement`);
    if (vus.has(s.id)) pb.push(`${n} : id en double`);
    if (s.id === 'clepc') pb.push(`${n} : id réservé (case du coffre de la clé du PC, MonQG:clepc)`);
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
    if (EXCLUS_TOUJOURS.test(`${s.id} ${s.nom} ${(s.domaines || []).join(' ')}`)) pb.push(`${n} : impots.gouv et FranceConnect sont exclus (SEC3)`);
    if (s.domaines !== undefined && (!Array.isArray(s.domaines) || !s.domaines.every((d) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d)))) pb.push(`${n} : domaines = liste de noms de domaine`);
    if (s.qg !== undefined && !/^s-[a-z0-9-]{1,60}$/.test(String(s.qg))) pb.push(`${n} : qg = id d'un site de Mon QG (s-…)`);
    if (s.deconnecte) { try { new RegExp(s.deconnecte, 'i'); } catch { pb.push(`${n} : motif « déconnecté » illisible`); } }
    for (const [k, v] of Object.entries(s.selecteurs || {})) {
      if (!SELECTEURS.includes(k)) pb.push(`${n} : sélecteur « ${k} » non permis`);
      if (typeof v !== 'string' || !/[[#.:=]|^[a-z]+$/i.test(v)) pb.push(`${n} : sélecteur « ${k} » n'est pas un sélecteur CSS`);
    }
  }
  return pb;
}

// Domaine de base d'une adresse (deux derniers morceaux : login.orange.fr → orange.fr).
export const domaineDe = (url) => new URL(url).hostname.split('.').slice(-2).join('.');
// Adresse sur laquelle le robot a le droit de remplir un champ : https, domaine permis (égal ou sous-domaine), jamais SEC3.
export function adressePermise(url, domaines = []) {
  let u;
  try { u = new URL(url); } catch { return false; }
  if (u.protocol !== 'https:' || ADRESSES_INTERDITES.test(u.hostname)) return false;
  return domaines.some((d) => u.hostname === d || u.hostname.endsWith(`.${d}`));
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
  return { ...s, banque: s.type === 'banque', connexionSeule: s.connexionSeule !== false, domaines: s.domaines || [domaineDe(s.connexion)], selecteurs: { identifiant: sel.identifiant, motDePasse: sel.motDePasse, bouton: sel.bouton, suivant: sel.suivant || sel.bouton }, deconnecte: new RegExp(s.deconnecte || DEFAUTS.deconnecte, 'i') };
}

// Mots qui interdisent un clic (lecture seule, banques comprises).
export const INTERDIT = /payer|\bpay\b|paiement|r[ée]gler|valider|confirmer|\bconfirm|virement|virer|signer|signature|modifier|supprimer|\bdelete|r[ée]silier|annuler|\bcancel|commander|acheter|souscrire|s'inscrire|ajouter|transf[ée]rer|envoyer|\bsubmit|recevoir|d[ée]sactiver|activer|demander|duplicata|contester|[ée]chelonner|enregistrer/i;
// Connexion par un autre compte (Google, Apple, Facebook, Microsoft, FranceConnect) : jamais.
export const TIERS = /google|apple|facebook|microsoft|franceconnect/i;
const HREF_INTERDIT = /payer|\/pay\b|virement|sign|supprim|delete|cancel|annul|r[ée]sili|franceconnect|impots\.gouv/i;
const PDF_TEXTE = /t[ée]l[ée]charg|download|\bpdf\b/i;

// Lien ou bouton de PDF permis : { texte, href } lus sur la page.
export function lienPermis({ texte = '', href = '' } = {}) {
  const t = String(texte).replace(/\s+/g, ' ').trim();
  if (INTERDIT.test(t) || TIERS.test(t) || HREF_INTERDIT.test(String(href || '').replace(/\.pdf.*$/i, ''))) return false;
  // liste blanche : le lien dit « télécharger », « download » ou « PDF », ou pointe vers un fichier .pdf ; rien d'autre
  return /\.pdf([?#;]|$)/i.test(href || '') || PDF_TEXTE.test(t);
}

// Bouton de connexion : jamais Google, Apple, Facebook, Microsoft, FranceConnect ; jamais un mot interdit sur une banque
// (« Valider » compris) ; ailleurs, « Valider » permis mais jamais payer, virement…
export function boutonPermis(texte, banque) {
  const t = String(texte || '');
  if (TIERS.test(t)) return false;
  if (banque) return !INTERDIT.test(t);
  return !INTERDIT.test(t.replace(/valider/ig, ''));
}

// Ce que montre la page APRÈS l'envoi du formulaire : code (SMS, double authentification), captcha, ou rien de bloquant.
// Les lignes « mot de passe oublié ? recevez un code par SMS » et « protégé par reCAPTCHA » ne comptent pas.
const CODE = /code (de v[ée]rification|de s[ée]curit[ée]|de confirmation|à usage unique|re[çc]u|envoy[ée])|double authentification|authentification forte|v[ée]rifi(ez|er|cation de) votre identit[ée]|saisissez le code|entrez le code|par sms|envoy[ée] par sms|one-time|two-factor|2fa|verification code|(validez|confirmez) (la connexion|depuis|sur)[^.\n]{0,30}(appli|t[ée]l[ée]phone)/i;
const CAPTCHA = /je ne suis pas un robot|i'?m not a robot|v[ée]rifi(ez|cation) que vous [êe]tes (un )?humain|are you human|checking your browser|r[ée]solvez le captcha|saisissez les caract[èe]res|complete the captcha/i;
const SANS_IMPORTANCE = /oubli|forgot|prot[ée]g[ée] par recaptcha|protected by recaptcha|recaptcha.{0,40}(confidentialit|privacy|conditions|terms)/i;
export function blocage(texte = '') {
  const t = String(texte).split('\n').filter((l) => !SANS_IMPORTANCE.test(l)).join('\n');
  if (CAPTCHA.test(t)) return 'captcha';
  if (CODE.test(t)) return 'code';
  return null;
}
// Captcha visible sur la page (case à cocher ou défi), pas le badge invisible de reCAPTCHA.
export const CAPTCHA_VISIBLE = visible(['iframe[src*="recaptcha"][src*="anchor"]:not([src*="size=invisible"])', 'iframe[src*="recaptcha"][src*="bframe"]', 'iframe[src*="hcaptcha"]', 'iframe[src*="challenges.cloudflare.com"]', 'input[name*=captcha i]', 'img[src*=captcha i]']);
// Champ d'un code d'appli d'authentification (jamais un code postal).
export const CHAMP_CODE = visible(['input[autocomplete=one-time-code]', 'input[name*=otp i]', 'input[name*=totp i]', 'input[id*=otp i]', 'input[name*=code i]', 'input[id*=code i]'].map((x) => `${x}:not([name*=postal i]):not([id*=postal i]):not([name*=zip i]):not([id*=zip i]):not([autocomplete*=postal i])`));
// Code demandé par SMS ou téléphone : jamais de code TOTP tapé, c'est Franck.
export const codeParSms = (texte = '') => /sms|t[ée]l[ée]phone|\bphone\b|text message|mobile/i.test(String(texte).split('\n').filter((l) => !SANS_IMPORTANCE.test(l)).join('\n'));

// Une seule demande à Franck à la fois : la plus ancienne d'abord. demandes : { idSite: { nom, depuis, raison } }.
export function prochaineDemande(demandes = {}) {
  const l = Object.entries(demandes).map(([id, d]) => ({ id, ...d })).sort((a, b) => String(a.depuis).localeCompare(String(b.depuis)) || a.id.localeCompare(b.id));
  if (!l.length) return null;
  const d = l[0];
  const nom = d.nom || d.id;
  const texte = d.raison === 'refuse' ? `Franck : ${nom} mot de passe refusé ? (le ranger de nouveau par pc/ranger-mot-de-passe.bat)` : `Franck : ${nom} demande un code${d.raison === 'captcha' ? ' (captcha)' : ''}`;
  return { ...d, texte, enAttente: l.length - 1 };
}

// Adresse sans requête ni fragment (les jetons de session n'y restent jamais).
export const sansRequete = (texte = '') => String(texte).replace(/(https?:\/\/[^\s?#;"'<>]+)[;?#][^\s"'<>]*/gi, '$1');

// Somme de Luhn (numéros de carte) : sert à ne pas prendre deux numéros de téléphone qui se suivent pour une carte.
const luhn = (n) => { let s = 0; for (let i = 0; i < n.length; i++) { let c = Number(n[n.length - 1 - i]); if (i % 2) { c *= 2; if (c > 9) c -= 9; } s += c; } return s % 10 === 0; };
const SEP = '[\\s.-]{1,3}'; // séparateurs quelconques : espaces (même multiples), points, tirets, retour à la ligne

// --- Passage de relevé (--passage) : texte des pages de paiement et de profil, masqué avant écriture.
// E-mail et téléphone restent visibles (utiles au tableau des sites).
export function masquer(texte = '') {
  let t = sansRequete(String(texte).replace(/[   ]/g, ' '));
  // IBAN (majuscules ou minuscules, coupé ou sur deux lignes) : pays + 4 derniers caractères seulement.
  // Chaque morceau contient un chiffre : un mot qui suit (« Clé », « Code ») n'est jamais avalé.
  t = t.replace(new RegExp(`\\b([a-z]{2})\\d{2}(?:${SEP}?(?=[a-z]{0,3}\\d)[a-z0-9]{1,4}){3,9}\\b`, 'gi'), (m, pays) => {
    const c = m.replace(/[\s.-]/g, '');
    return c.length >= 14 && c.length <= 34 && /\d{6}/.test(c) ? `${pays.toUpperCase()} •••• ${c.slice(-4).toUpperCase()}` : m;
  });
  // RIB en tableau (banque 5, guichet 5, compte 11, clé 2) : 4 derniers caractères du compte seulement
  t = t.replace(/\b\d{5}[\s.]+\d{5}[\s.]+([a-z0-9]{11})[\s.]+\d{2}\b/gi, (m, compte) => `RIB •••• ${compte.slice(-4).toUpperCase()}`);
  // carte (13 à 19 chiffres, séparateurs quelconques) : 4 derniers seulement, si c'est un vrai numéro de carte (somme de Luhn)
  // ou la forme habituelle 4 × 4 chiffres, ou le mot « carte » juste avant ; deux numéros de téléphone qui se suivent restent visibles
  t = t.replace(new RegExp(`\\b(?:\\d(?:${SEP})?){12,18}\\d\\b`, 'g'), (m, ou, tout) => {
    const n = m.replace(/\D/g, '');
    const carte = luhn(n) || /^\d{4}([ .-]?)\d{4}\1\d{4}\1\d{4}$/.test(m) || /carte|card|\bcb\b|visa|mastercard/i.test(tout.slice(Math.max(0, ou - 25), ou));
    return n.length >= 13 && n.length <= 19 && carte ? `•••• •••• •••• ${n.slice(-4)}` : m;
  });
  // numéro de compte, RIB : sur la même ligne ou la ligne sous le titre ; 4 derniers caractères seulement
  t = t.replace(/((?:num[ée]ro|n[°o]\.?)\s*(?:de\s+)?compte(?: bancaire)?|\bcompte(?: bancaire)?|account(?: number)?|\brib\b)([^\n\w]{0,6}(?:\n[ \t]*)?)([a-z0-9][a-z0-9 \t]{4,30}[a-z0-9])\b/gi, (m, l, sep, v) => (/\d{4}/.test(v) ? `${l}${sep}•••• ${v.replace(/\s/g, '').slice(-4).toUpperCase()}` : m));
  // cryptogramme : la valeur est effacée
  t = t.replace(/(cryptogramme(?: visuel)?|cvv2?|cvc|code de s[ée]curit[ée])([^\d\n]{0,15})\d{3,4}\b/gi, '$1$2•••');
  // mot de passe : la valeur est effacée, même à la ligne suivante (jamais « oublié », « modifier »…) ; un seul ••••••
  t = t.replace(/(mot de passe|password|mdp|passcode)([ \t]*[:=]?[ \t]*\n?[ \t]*)(?!oubli|forgot|modifier|changer|perdu|actuel|nouveau)([^\s•]+)/gi, '$1$2••••••');
  t = t.replace(/(mot de passe|password|mdp|passcode)([ \t]*[:=]?[ \t]*\n?[ \t]*)•+(?:[ \t]+•+)*/gi, '$1$2••••••');
  // code, OTP, PIN (jamais le code postal)
  t = t.replace(/\b(code|otp|pin)\b(?![\s:]*(postal|zip))([^\n\d]{0,25}?[:=]?\s*)\d{4,8}\b/gi, '$1$3••••');
  return t;
}

export function heureParis(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value]));
  return { jour: `${p.year}-${p.month}-${p.day}`, texte: `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute} (heure de Paris)` };
}

// En-tête d'un fichier de passage : date et heure de Paris, site, adresse, résultat et mode de connexion.
/** @param {{ quand?: Date, site?: any, url?: string, connexion?: string, mode?: string }} [o] */
export function enTetePassage({ quand = new Date(), site = {}, url = '', connexion = '', mode = '' } = {}) {
  return [`Passage du ${heureParis(quand).texte}`, `Site : ${site.nom || site.id} (${site.id})`, `Adresse : ${sansRequete(url) || 'aucune'}`, `Connexion : ${connexion}`, `Mode de connexion constaté : ${mode || 'inconnu'}`, '---', ''].join('\n');
}

// Dossier OneDrive « 00 - Claude » du PC (QG_ONEDRIVE, puis OneDriveCommercial, puis OneDrive), ou null s'il n'existe pas.
/** @param {Record<string, string | undefined>} [env] @param {(p: string) => boolean} [existe] */
export function dossierOneDrive(env = {}, existe = () => false) {
  for (const racine of [env.QG_ONEDRIVE, env.OneDriveCommercial, env.OneDrive]) {
    if (racine && existe(path.join(racine, '00 - Claude'))) return path.join(racine, '00 - Claude');
  }
  return null;
}

// --- 07/12 (point 38, B1) : passage normal (téléchargement des factures), fonctions testées dans tests/robot-factures-pc.test.js
export const horsPassageNormal = (s) => s.banque || s.connexionSeule === false;
// 07/12 (B1) : jamais d'écrasement : « nom (2).pdf », « nom (3).pdf »… si le nom existe déjà dans le dossier
export function nomLibre(dossier, nom, existe) {
  const ext = path.extname(nom), base = ext ? nom.slice(0, -ext.length) : nom;
  for (let i = 1; i <= 99; i++) { const n = i === 1 ? nom : `${base} (${i})${ext}`; if (!existe(path.join(dossier, n))) return path.join(dossier, n); }
  throw new Error(`plus de nom libre pour ${nom}`);
}
// 07/12 (B1) : clé « déjà prise » = ligne entière + adresse sans requête ni fragment (jeton de session) ; sans adresse, rang du lien en plus
// base = adresse de la page : une adresse relative (« /dl?id=1&token=… ») est d'abord rendue complète, puis sa requête retirée
export function clePris(id, ligne, href, rang, base = 'https://site.invalid/') {
  let a = '';
  if (href && !/^(javascript:|#)/i.test(href)) {
    try {
      // paramètres de session retirés (jeton, signature, expiration…) ; les autres (id de facture) gardés : deux factures ne se
      // confondent jamais, et la même facture garde sa clé d'un mois à l'autre
      const u = new URL(href, base); u.hash = '';
      for (const k of [...u.searchParams.keys()]) if (/token|session|sid|jwt|sig|expir|auth|nonce|key|amz|state|^t$|^ts$/i.test(k)) u.searchParams.delete(k);
      a = u.href;
    } catch { a = ''; }
  }
  // ligne : un bloc trop long (toute la liste des factures) changerait à chaque nouvelle facture : alors seulement l'adresse
  const l = String(ligne || '');
  return `${id}|${l.length <= 300 ? masquer(l) : ''}|${a || `#${rang}`}`;
}
export function resumeFactures(bilan) {
  // 07/12 (3e relecture) : un site en captcha, mot de passe refusé, code demandé ou sans page des documents (etat non vide)
  // compte comme une erreur, même si b.erreur est vide : jamais « 0 pris, rien à dire »
  const lignes = Object.entries(bilan).map(([id, b]) => ({ site: id, pris: b.pris, deja: b.deja, etat: b.etat || '', erreur: masquer(b.erreur || (b.etat ? `${b.etat} : ${b.connexion || ''} ${b.mode || ''}`.trim() : '')) }));
  return { pris: lignes.reduce((n, l) => n + l.pris, 0), erreurs: lignes.filter((l) => l.erreur).length, sites: lignes };
}

/**
 * 07/12 (point 8) : sites du PC à visiter selon la liste lue dans Mon QG (sites où le robot peut aller seul). Un site du PC
 * est visité seulement s'il correspond à UN site de Mon QG : par son champ qg (id Mon QG), sinon par le domaine de l'adresse
 * de connexion. Rien n'est deviné : plusieurs sites de Mon QG sur le même domaine sans qg = site non visité, dit.
 * @param {any[]} pc sites du PC (avecDefauts) @param {{ id: string, nom: string, connexion: string }[]} qg
 * @returns {{ visiter: any[], horsListe: string[], ambigus: string[], sansReglage: string[] }}
 */
export function sitesAVisiter(pc, qg) {
  const visiter = [], horsListe = [], ambigus = [], pris = new Set();
  for (const s of pc) {
    // sans qg : même hôte EXACT que l'adresse de connexion du PC (jamais un domaine parent : un autre site du même groupe
    // classé « robot » ne fait jamais visiter un site que Mon QG garde pour Franck)
    const hote = (u) => { try { return new URL(u).hostname.toLowerCase(); } catch { return ''; } };
    const t = s.qg ? qg.filter((q) => q.id === s.qg) : qg.filter((q) => hote(q.connexion) && hote(q.connexion) === hote(s.connexion));
    if (t.length === 1) { visiter.push(s); pris.add(t[0].id); } else if (t.length > 1) ambigus.push(s.id); else horsListe.push(s.id);
  }
  return { visiter, horsListe, ambigus, sansReglage: qg.filter((q) => !pris.has(q.id)).map((q) => q.nom || q.id) };
}
