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
const CHAMPS = ['attendu', 'attenduExport', 'cohote', 'comptetitres', 'pasPret', 'lectureSeule', 'rangement', 'telephone', 'titulaire', 'codeMail', 'parcours', 'parMail', 'sms', 'lienDocuments', 'lienFacture', 'lienDirect', 'n', 'id', 'nom', 'type', 'connexion', 'documents', 'paiement', 'profil', 'deconnecte', 'selecteurs', 'deuxEtapes', 'connexionSeule', 'domaines', 'remarque', 'source', 'qg', 'clavierVirtuel', 'identifiantMotif']; // qg (V8) : id du site dans Mon QG, si plusieurs sites y partagent le domaine ; identifiantMotif (D198) : forme exigée de l'identifiant du coffre (Free : fbx…)
const SELECTEURS = ['identifiant', 'motDePasse', 'bouton', 'suivant'];
// D94 (13/12/2026) : pavé de chiffres du site (Crédit Agricole). Noms exacts des boutons : suivant (après l'identifiant),
// bouton (envoi du code), appareil (« sécuriser ce nouvel appareil » : validation sur le téléphone de Franck),
// apres (fin de cette validation), autres (passer à un autre espace de la même banque sans fermer le navigateur).
export const CLAVIER = ['suivant', 'bouton', 'appareil', 'apres', 'autres'];
// Code du coffre → un bouton par chiffre ; autre chose qu'un code de 4 à 12 chiffres : rien tapé.
export function touchesDuCode(code) {
  return typeof code === 'string' && /^\d{4,12}$/.test(code) ? code.split('') : null;
}
const TYPES = ['operateur', 'energie', 'plateforme', 'copropriete', 'assurance', 'administration', 'logiciel', 'banque'];
const EXCLUS_TOUJOURS = /impots\.gouv|franceconnect/i; // SEC3
// D227 : seule exception, la fiche de l'espace particulier d'impots.gouv, en lecture seule (pc/site-impots.mjs), jamais la nuit, jamais FranceConnect
const impotsPermis = (s) => s.id === 'impotspart' && s.lectureSeule === true && s.telephone === true && String(s.domaines) === 'impots.gouv.fr' && !/franceconnect/i.test(JSON.stringify([s.connexion, s.documents, s.paiement, s.profil]));
export const ADRESSES_INTERDITES = /franceconnect\.gouv\.fr|impots\.gouv\.fr/i; // SEC3 : coupées, sauf impots.gouv particulier en lecture seule (gardeImpots, D227)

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
      else if (EXCLUS_TOUJOURS.test(u) && !impotsPermis(s)) pb.push(`${n} : ${k} vers impots.gouv ou FranceConnect interdit (SEC3)`);
    }
    if (s.lectureSeule !== undefined && !impotsPermis(s)) pb.push(`${n} : lectureSeule réservé à impots.gouv particulier`);
    if (!impotsPermis(s) && EXCLUS_TOUJOURS.test(`${s.id} ${s.nom} ${(s.domaines || []).join(' ')}`)) pb.push(`${n} : impots.gouv et FranceConnect sont exclus (SEC3)`);
    if (s.domaines !== undefined && (!Array.isArray(s.domaines) || !s.domaines.every((d) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d)))) pb.push(`${n} : domaines = liste de noms de domaine`);
    if (s.qg !== undefined && !/^s-[a-z0-9-]{1,60}$/.test(String(s.qg))) pb.push(`${n} : qg = id d'un site de Mon QG (s-…)`);
    if (s.deconnecte) { try { new RegExp(s.deconnecte, 'i'); } catch { pb.push(`${n} : motif « déconnecté » illisible`); } }
    if (s.lienFacture !== undefined) { const f = s.lienFacture || {}; try { if (!f.texte || INTERDIT.test(f.texte)) throw new Error(); new RegExp(f.texte, 'i'); } catch { pb.push(`${n} : motif lienFacture illisible ou interdit`); } if (!/^[a-z0-9.-]+\.[a-z]+$/.test(f.domaine || '')) pb.push(`${n} : domaine lienFacture illisible`); } // D206
    // D483 : lienDirect = motif de l'adresse d'un PDF lue sans clic (Free) ; groupes « mois » (AAAAMM) et « numero » (clé stable) ; « attendu » dit les mois déjà rangés
    if (s.lienDirect !== undefined) { try { if (typeof s.lienDirect !== 'string' || INTERDIT.test(s.lienDirect) || !s.attendu || ['mois', 'numero'].some((g) => !(g in new RegExp(`${s.lienDirect}|`).exec('').groups))) throw new Error(); } catch { pb.push(`${n} : motif lienDirect illisible, interdit, ou sans mois, numéro ou « attendu »`); } }
    for (const k of ['attendu', 'attenduExport']) if (s[k] !== undefined) { try { if (!String(s[k]).trim()) throw new Error(); new RegExp(s[k], 'i'); } catch { pb.push(`${n} : motif ${k} vide ou illisible`); } } // D286 : noms des documents déjà rangés
    if (s.cohote !== undefined && !(s.cohote && s.cohote.dossier && s.cohote.nom)) pb.push(`${n} : cohote = { dossier, nom }`); // D287
    if (s.lienDocuments !== undefined) { try { new RegExp(s.lienDocuments, 'i'); } catch { pb.push(`${n} : motif lienDocuments illisible`); } }
    if (s.rangement !== undefined && !(s.rangement.dossier && (s.rangement.releve || (s.rangement.motif && s.rangement.nom) || (s.rangement.banque && s.rangement.entite)))) pb.push(`${n} : rangement = dossier, puis releve, ou motif et nom, ou banque et entite`);
    if (s.telephone !== undefined && s.telephone !== true) pb.push(`${n} : telephone = true seulement (validation dans l'appli du téléphone)`);
    if (s.titulaire !== undefined) { try { if (!String(s.titulaire).trim()) throw new Error(); new RegExp(s.titulaire, 'i'); } catch { pb.push(`${n} : motif titulaire vide ou illisible`); } }
    // D200 : codeMail = motif de l'expéditeur du mail qui porte le code (lu dans Outlook du PC) ; jamais pour une banque
    if (s.codeMail !== undefined) { try { new RegExp(s.codeMail, 'i'); } catch { pb.push(`${n} : motif codeMail illisible`); } if (s.banque || /banque/.test(String(s.type))) pb.push(`${n} : codeMail interdit pour une banque`); }
    // D196 : parcours = boutons à cliquer pour un rapport (Airbnb) : { ouvrir, lignes, etapes[], fermer } ; motifs lisibles, jamais un mot interdit
    if (s.parcours !== undefined) {
      const pc = s.parcours, motifs = [pc.ouvrir, pc.lignes, pc.fermer, ...(Array.isArray(pc.etapes) ? pc.etapes : [])];
      if (!pc.lignes || !Array.isArray(pc.etapes) || !pc.etapes.length) pb.push(`${n} : parcours sans lignes ou sans étapes`);
      for (const m of motifs.filter(Boolean)) { try { new RegExp(m, 'i'); } catch { pb.push(`${n} : motif de parcours illisible`); } if (INTERDIT.test(String(m).replace(/\\./g, ''))) pb.push(`${n} : parcours avec un mot interdit (« ${m} »)`); }
    }
    // D196 : parMail = les documents du site arrivent par mail (règle de config/lmnp.json › collecteMails) : le robot n'y télécharge plus rien
    if (s.parMail !== undefined && s.parMail !== true) pb.push(`${n} : parMail vaut true ou est absent`);
    // 14/12 : sms = motif du nom du site dans le texte du SMS lu sur le PC (pc/sms-pc.mjs) ; jamais pour une banque (lecture seule, validation dans son appli)
    if (s.sms !== undefined) { if (typeof s.sms !== 'string' || !s.sms.trim() || s.type === 'banque') pb.push(`${n} : sms = motif du nom du site (pas de banque)`); else { try { new RegExp(s.sms, 'i'); } catch { pb.push(`${n} : motif sms illisible`); } } }
    if (s.clavierVirtuel !== undefined) {
      const cv = s.clavierVirtuel;
      if (!cv || typeof cv !== 'object' || Array.isArray(cv)) pb.push(`${n} : clavierVirtuel = noms des boutons du pavé`);
      else for (const [k, v] of Object.entries(cv)) {
        if (!CLAVIER.includes(k)) pb.push(`${n} : clavierVirtuel « ${k} » non permis`);
        // « Valider » est permis ici seulement (bouton nommé dans la fiche, écran de l'identifiant) ; jamais payer, virement…
        else if (typeof v !== 'string' || !v.trim() || v.length > 40 || TIERS.test(v) || INTERDIT.test(k === 'suivant' ? v.replace(/^valider$/i, '') : v)) pb.push(`${n} : clavierVirtuel « ${k} » : nom de bouton interdit ou illisible`);
      }
    }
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
  if (u.protocol !== 'https:' || (ADRESSES_INTERDITES.test(u.hostname) && !(domaines.includes('impots.gouv.fr') && !/franceconnect/i.test(u.hostname)))) return false;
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
const HREF_INTERDIT = /apps\.apple\.com|play\.google\.com|appgallery|payer|\/pay\b|virement|sign|supprim|delete|cancel|annul|r[ée]sili|franceconnect|impots\.gouv/i;
const PDF_TEXTE = /t[ée]l[ée]charg|download|\bpdf\b/i;

// Lien ou bouton de PDF permis : { texte, href } lus sur la page.
export function lienPermis({ texte = '', href = '' } = {}) {
  const t = String(texte).replace(/\s+/g, ' ').trim();
  if (INTERDIT.test(t) || TIERS.test(t) || /^(print|imprimer)\b|\bcsv\b/i.test(t) || HREF_INTERDIT.test(String(href || '').replace(/\.pdf.*$/i, ''))) return false;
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
const CAPTCHA = /je ne suis pas un robot|make sure you'?re human|assurer que vous [êe]tes (un )?humain|i'?m not a robot|v[ée]rifi(ez|cation) que vous [êe]tes (un )?humain|are you human|checking your browser|r[ée]solvez le captcha|saisissez les caract[èe]res|complete the captcha/i;
const SANS_IMPORTANCE = /oubli|forgot|prot[ée]g[ée] par recaptcha|protected by recaptcha|recaptcha.{0,40}(confidentialit|privacy|conditions|terms)/i;
export function blocage(texte = '') {
  const t = String(texte).split('\n').filter((l) => !SANS_IMPORTANCE.test(l)).join('\n');
  if (CAPTCHA.test(t)) return 'captcha';
  if (CODE.test(t)) return 'code';
  return null;
}
// Captcha visible sur la page (case à cocher ou défi), pas le badge invisible de reCAPTCHA.
export const CAPTCHA_VISIBLE = visible(['iframe[src*="recaptcha"][src*="anchor"]:not([src*="size=invisible"])', 'iframe[src*="recaptcha"][src*="bframe"]', 'iframe[src*="hcaptcha"]', 'iframe[src*="challenges.cloudflare.com"]', 'input[name*=captcha i]', 'img[src*=captcha i]', 'input[placeholder*="texte de l\'image" i]', 'img[alt*=captcha i]', 'iframe[src*="captcha-delivery.com"]']); // 15/12 : anti-robot DataDome (AXA) // 14/12 : captcha image de RED (« Saisir le texte de l'image »)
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

// Adresse sans requête ni fragment (les jetons de session n'y restent jamais). D483 : adresses relatives aussi (Free met sa session dans « home.pl?id=…&idt=… »).
export const sansRequete = (texte = '') => String(texte).replace(/(https?:\/\/[^\s?#;"'<>]+)[;?#][^\s"'<>]*/gi, '$1')
  .replace(/(\.(?:pl|php\d?|html?|aspx?|jsp|cgi|do))[;?#][^\s"'<>]*/gi, '$1').replace(/[;?#][\w%.[\]-]+=[^\s"'<>]*/g, '');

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

// D196 (15/12) : clé d'un rapport choisi dans une liste de boutons (« janvier 2026 2 160,13 € » ou titre « janvier 2026 ») :
// le mois et l'année seulement (le montant peut changer) ; montant nul = rien à prendre ; sans mois lisible = null
const MOIS_FR = 'janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[uû]t|septembre|octobre|novembre|d[ée]cembre';
export function moisDuBouton(texte) {
  const t = String(texte || '').replace(/\s+/g, ' ').trim();
  const m = new RegExp(`(${MOIS_FR}) (\\d{4})`, 'i').exec(t);
  if (!m) return null;
  const montant = /(\d[\d\s ]*,\d{2})\s*€/.exec(t.slice(m.index + m[0].length)); // après le mois et l'année
  return { cle: `${m[1].toLowerCase()} ${m[2]}`, nul: !!montant && /^0+,00$/.test(montant[1].replace(/[\s ]/g, '')) };
}

// Page de connexion reconnue à son TEXTE, pas à son adresse (15/12/2026, D200) : Société Générale garde la même adresse
// (index-authsec.html) connecté ou non ; sa page de connexion n'a ni « se connecter » ni champ mot de passe classique
// (clavier virtuel) mais « Identifiant Client », « code secret », « clavier sonore ». Une page avec « déconnexion » est connectée.
export const pageDeconnectee = (texte) => !/se d[ée]connecter|d[ée]connexion|log ?out|sign ?out/i.test(texte)
  && /identifiez-vous|connectez-vous|se connecter|sign ?in|log ?in|identifiant client|code secret|mot de passe oubli|clavier (virtuel|sonore)|num[ée]ro client|code personnel|code d'acc[èe]s/i.test(texte);

/**
 * D483 (audit PC-2) : ce site est-il en panne (code de fin 1) ? Une attente de Franck (code, mot de passe, reconnexion), une prise pas
 * encore faite par le robot, une page des documents pas encore connue (rien essayé) ou une suite prévue au prochain passage ne sont pas des
 * pannes. @param {{ erreur?: string, etat?: string, pasEssaye?: boolean }} b
 */
export const siteEnPanne = ({ erreur = '', etat = '', pasEssaye = false } = {}) => etat === 'erreur' || (etat === ETATS.page && !pasEssaye)
  || (!!erreur && ![ETATS.code, ETATS.absent, 'reconnexion', 'par mail'].includes(etat) && !/^reconnexion|pas encore fait par le robot|la suite au prochain passage/.test(erreur));
