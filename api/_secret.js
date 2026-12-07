// Secret écrit dans un texte (SEC3, V3 du 06/12/2026 ; 2e relecture) : règle unique pour la fiche des sites (api/_sites.js,
// refus) et pour les notes de Claude (retenir, maj_dossier, noter_journal : passage masqué, refus seulement pour le titre).
// Aucun mot de passe ni code n'est gardé : il se range dans un gestionnaire de mots de passe. Le message ne recopie jamais la valeur.
//
// Règle (pas de liste d'exceptions au cas par cas) :
//  1. Mot-clé fort (et pluriels) : mot de passe, mdp, password, passwd, pwd, P@ssw0rd, passphrase, secret, PIN, code PIN, code
//     d'accès, code CB / carte, code wifi, clé wifi, code secret, code confidentiel, codes (de) récupération / secours /
//     vérification / connexion, code d'activation, code à usage unique, digicode, OTP. TOUT le reste de la phrase est masqué
//     (« . », « ; », « ! » ou « ? » suivis d'un blanc, retour à la ligne ; valeur sur la ligne suivante après « : » comprise),
//     sauf s'il n'est qu'une indication sans valeur (voir indication() : rien, lieu, verbe de la liste avec date, façon de se
//     connecter). Les mots avant un séparateur (« mot de passe Free : … ») restent lisibles. « secret » seul n'est un mot-clé
//     que suivi d'un séparateur. Une année n'est jamais exemptée (« PIN 2026 » est un secret).
//  2. « code(s) » seul (ou « code SMS », « codes secours »…) suivi de 4 à 8 chiffres, même groupés, est un secret, sauf code
//     postal, NAF/APE, codes publics (INSEE, banque, SIRET…) et formulaires fiscaux (2042, 2044…). « code : 403 » n'en est pas un.
//  3. Numéro de carte bancaire : 13 à 19 chiffres valides par la clé de Luhn, dit (carte, CB, Visa, Mastercard) ou groupé 4 par 4.
//     Un IBAN n'est pas un secret (il figure sur tout RIB).
//  4. « pass » seul n'est pas un mot-clé (Pass Navigo, pass culture). Une adresse e-mail n'est jamais lue (pin.franck@…).
//  5. (07/12, CON2) Jetons et clés reconnus à leur forme, même sans mot-clé : JWT (même coupé par un retour à la ligne), clés
//     sk-…, AIza…, sb_secret_…, ghp_…, xox…-, AKIA…, clé privée PEM, jetons Microsoft 0.A… et M.C…, « Bearer … » ; valeur d'un
//     champ secret écrit en JSON dans un texte ("password":"…", "access_token":"…") ; paramètre secret d'une adresse
//     (?access_token=, ?client_secret=…) ; ?code= seulement pour un code d'OAuth (adresse de connexion ou valeur de 20 signes
//     et plus) : « ?code=FR-2026-001 » reste lisible. Mots-clés forts en plus : cvv, cvc, cryptogramme.
//
// Objets (sauvegarde, export complet) : nomSecret (nom de champ ENTIER : « accessible », « refresh_le » gardent leur valeur),
// sansSecrets (retrait par nom de champ), masquerObjet (sansSecrets + masquerTexte sur chaque texte), secretsRestants (relecture
// finale : ces règles bloquent ; une recherche large de longues chaînes signale sans bloquer). Ne lit aucune variable d'environnement.

export const MESSAGE_SECRET = 'refusé : le texte contient un mot de passe ou un code (SEC3) ; rien n’a été enregistré. Garde-le dans un gestionnaire de mots de passe et écris seulement où il se trouve.';
export const MASQUE = '••••';

// normalisation qui GARDE la longueur (un caractère UTF-16 → un caractère) : les positions trouvées servent au masquage
const norm1 = (s) => String(s ?? '').split('').map((ch) => { const x = ch.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); return x.length === 1 ? x : (x[0] || ' '); }).join('');
const blanc = (x) => ' '.repeat(x.length);
const RE_MAIL = /[^\s()<>,;:"'[\]]+@[^\s()<>,;:"'[\]]+\.[a-z]{2,}/g;
const RE_IBAN = /(?<![a-z0-9])[a-z]{2}\d{2}(?:\s?[a-z0-9]{4}){2,7}(?:\s?[a-z0-9]{1,4})?(?![a-z0-9])/g;
const AP = '\\s*[\'’]?\\s*';
const MOTS_FORTS = ['mots?[\\s-]*de[\\s-]*passe', 'motdepasse', 'mdps?', 'passwords?', 'passwd', 'pwd', 'p@ssw0rd', 'passw0rd', 'passphrase',
  'codes?\\s*pin', `codes?\\s*d${AP}acces`, `codes?\\s*d${AP}immeuble`, 'codes?\\s*(?:cb|carte(?:\\s+(?:bleue|bancaire))?|wifi|secret|confidentiel|de\\s+la\\s+porte|porte)',
  'codes?\\s+(?:de\\s+)?(?:recuperation|secours|verification|connexion)', `codes?\\s*d${AP}activation`, 'codes?\\s+a\\s+usage\\s+unique',
  'cle\\s+wifi', 'digicode', 'otp', 'pin', 'secret', 'cvv2?', 'cvc', 'cryptogrammes?(?:\\s+visuel)?'];
// « secret » seul n'est un mot-clé que suivi d'un séparateur (« secret bancaire », « secret professionnel » : pas de valeur)
const SEUL_AVEC_SEP = new Set(['secret']);
const RE_FORT = new RegExp(`(?<![a-z0-9_.@-])(?:${MOTS_FORTS.join('|')})(?![a-z0-9_@-])`, 'g');
const RE_SEP = new RegExp(`^((?:\\s*[^\\s:=—–>]+){0,6}?)\\s*(?:=>|->|[:=—–]|\\s-\\s|\\s(?:est|is|was|etait|c${AP}est)(?=\\s))`);
const CODES_PUBLICS = 'postal|naf|ape|insee|commune|banque|guichet|client|promo|article|produit|ean|siret|siren|tva|dossier|contrat|reference|ref|pays';
const RE_CODE = new RegExp(`(?<![a-z0-9_.@-])codes?(?:\\s+(?!(?:${CODES_PUBLICS})(?![a-z]))[a-z0-9]+)?\\s*[:=]?\\s*(\\d(?:[ .-]?\\d){3,7})(?![\\d]|[.,]\\d)`, 'g');
// formulaires fiscaux (« code 2042 C PRO », « formulaire code 2044 ») : numéros publics, jamais des secrets
const FORMULAIRES = new Set(['2031', '2033', '2035', '2042', '2044', '2047', '2061', '2065', '2066', '2069', '2072', '2074', '2079', '2083', '2086', '2573']);
// une valeur qui n'est pas un secret : lieu, action à faire (en entier, sans chiffre)
const LIEU = /^(?:(?:range|note|garde|enregistre|stocke|memorise|mis|se\s+trouve)\s+)?(?:(?:dans|voir|chez|sur)\s+)?(?:(?:le|la|les|l'|l’|mon|ma|mes|un|une|du|de|des|son|sa)\s*)*(?:gestionnaire|coffre|trousseau|bitwarden|keepass\w*|1password|icloud|lastpass|dashlane|proton\s*pass)(?![a-z0-9])[^0-9]*$/;
const A_FAIRE = /^(?:a\s+(?:demander|changer|reinitialiser|refaire|recuperer|creer|definir|mettre\s+a\s+jour|retrouver)|oublie|perdu|change|modifie|expire|reinitialise|bloque|inconnu|perime)(?![a-z])[^0-9]*$/;
// 4e relecture : plus de liste de sites. Après un mot-clé fort, tout le reste de la phrase est masqué, SAUF une indication sans
// valeur : rien ; un lieu (voir…, dans…, chez…, trousseau, Bitwarden, carnet) ; un verbe ou participe de la liste, avec date
// éventuelle (« réinitialisé le 12/11 », « reçu par SMS ») ; ou la façon de se connecter de l'écran des sites (« seul / site »,
// « (code sur mail) », « + 2FA »). Masquer un nom de site par prudence est accepté (« mot de passe •••• »).
const LIEU_G = /^(?:(?:il\s+|elle\s+)?(?:reste|est|range|rangee|note|notee|garde|gardee|stocke|stockee|enregistre|enregistree|memorise|mis|mise|se\s+trouve)\s+)?(?:dans|voir|chez)(?![a-z0-9])[^0-9]*$|^(?:(?:le|la|les|l|mon|ma|mes|un|une|du|de|des|son|sa)\s+)*(?:carnet|trousseau|bitwarden|keepass|coffre|gestionnaire)(?![a-z0-9])[^0-9]*$/;
const VERBES = new Set(['changer', 'change', 'changee', 'changes', 'reinitialiser', 'reinitialise', 'reinitialisee', 'oublie', 'oubliee', 'recu', 'recue', 'envoye', 'envoyee', 'perdu', 'perdue',
  'expire', 'expiree', 'gere', 'geree', 'modifie', 'modifiee', 'renouvele', 'renouvelee', 'bloque', 'bloquee']);
const LIAISON = new Set(['a', 'le', 'la', 'les', 'l', 'par', 'du', 'de', 'des', 'en', 'au', 'sur', 'depuis', 'via', 'et', 'ou', 'sms', 'mail', 'email', 'courrier', 'telephone', 'poste', 'appli', 'application',
  'hier', 'aujourd', 'hui', 'janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre', 'franck', 'moi']);
const MODE = new Set(['seul', 'seule', 'unique', 'site', 'code', 'sur', 'par', 'mail', 'sms', 'email', '2fa', 'double', 'authentification', 'application', 'appli', 'et', 'ou', 'avec']);
const DATE = /^(?:\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|20\d\d|\d{1,2}(?:er)?)$/;
/** Vrai si la valeur n'est qu'une indication sans valeur (règle ci-dessus). @param {string} v */
function indication(v) {
  const mots = v.split(/[\s,;:()+&'’!?«»"“”]+/).filter(Boolean);
  if (!mots.length || v === MASQUE || LIEU_G.test(v) || A_FAIRE.test(v)) return true;
  if (/^(?:rien|aucun|aucune|neant|pas\s+de)(?![a-z])/.test(v) && !/\d/.test(v)) return true;
  if (/^(?:[+&/]|(?:et|ou|avec|puis)\s)/.test(v) && !/\d/.test(v)) return true; // méthode combinée : « mot de passe + Certicode Plus », « et SecurPass »
  if ((VERBES.has(mots[0]) || (mots[0] === 'a' && VERBES.has(mots[1] || ''))) && mots.every((w) => VERBES.has(w) || LIAISON.has(w) || DATE.test(w))) return true;
  return mots.every((w) => MODE.has(w) || w === '/');
}

/** Clé de Luhn d'une suite de chiffres. @param {string} d */
function luhn(d) {
  let s = 0;
  for (let i = 0; i < d.length; i++) { let x = Number(d[d.length - 1 - i]); if (i % 2) { x *= 2; if (x > 9) x -= 9; } s += x; }
  return s % 10 === 0;
}

/** Passages secrets du texte : [{ debut, fin }] (positions dans le texte d'origine), triés. @param {any} t */
export function passagesSecrets(t) {
  const n = norm1(t).replace(RE_MAIL, blanc).replace(RE_IBAN, blanc);
  /** @type {{ debut: number, fin: number, ressemble: boolean }[]} */
  const out = [];
  const finPhrase = (i) => { const e = /[;\n]|[.!?](?=\s|$)/.exec(n.slice(i)); if (!e) return n.length; const f = i + e.index; return /[!?]/.test(n[f]) && f > i && /\S/.test(n[f - 1]) ? f + (/^[!?]+/.exec(n.slice(f)) || [''])[0].length : f; };
  for (const m of n.matchAll(RE_FORT)) {
    const apres = Number(m.index) + m[0].length;
    let fin = finPhrase(apres);
    const seg = n.slice(apres, fin), sep = RE_SEP.exec(seg);
    if (!sep && SEUL_AVEC_SEP.has(m[0])) continue;
    let debutV = apres + (sep ? sep[0].length : 0);
    // « mot de passe : » puis la valeur sur la ligne suivante
    if (sep && !n.slice(debutV, fin).trim() && n[fin] === '\n') { debutV = fin + 1; fin = finPhrase(debutV); }
    const brut = n.slice(debutV, fin);
    const v = brut.trim().replace(/^["'«“(\s]+|["'»”)\s]+$/g, '').trim();
    if (!v || LIEU.test(v) || indication(v)) continue;
    const d = debutV + (brut.length - brut.trimStart().length), f = debutV + brut.trimEnd().length;
    // ressemble : après un séparateur, ou avec chiffre ou symbole (sert à l'écran des sites, où un nom de site seul est un mode)
    out.push({ debut: d, fin: f, ressemble: !!sep || /[^a-z\s'’-]/.test(n.slice(d, f)) });
  }
  for (const m of n.matchAll(RE_CODE)) {
    if (FORMULAIRES.has(m[1])) continue;
    const fin = Number(m.index) + m[0].length; out.push({ debut: fin - m[1].length, fin, ressemble: true });
  }
  // n° de carte : valide par Luhn ET dit comme tel (carte, CB, Visa, Mastercard juste avant) ou 16 chiffres groupés par 4 ;
  // jamais un numéro fiscal (13 chiffres) ni un n° de sécurité sociale
  for (const m of n.matchAll(/\d(?:[ -]?\d){12,22}/g)) {
    const d = m[0].replace(/\D/g, ''), i = Number(m.index);
    const dite = /(?:carte|cb|visa|mastercard|master\s*card|amex|american\s+express)(?![a-z])[^.;\n\d]{0,25}$/.test(n.slice(Math.max(0, i - 40), i));
    const groupee = /^\d{4}([ -])\d{4}\1\d{4}\1\d{4}$/.test(m[0]);
    if (d.length >= 13 && d.length <= 19 && luhn(d) && (dite || groupee)) out.push({ debut: i, fin: i + m[0].length, ressemble: true });
  }
  // 07/12 (CON2) : jetons et clés à leur forme ; valeur d'un champ secret écrit en JSON (prioritaire sur la règle des mots-clés)
  const s = String(t ?? ''), formes = passagesFormes(s);
  return [...formes, ...out.filter((o) => !formes.some((f) => o.debut < f.fin && f.debut < o.fin))].sort((a, b) => a.debut - b.debut);
}

const NOMS_JSON = '[A-Za-z_]*(?:token|password|passwd|pwd|secret|apikey|api_key|mdp|mot_de_passe|authorization|cookie|cvv)[A-Za-z_]*';
const LOGIN = /(?:login\.microsoftonline\.com|login\.live\.com|accounts\.google\.com|\/oauth2?\/|\/authorize|\/callback|\/auth\b)/i;
/** Formes d'un jeton ou d'une clé : [nom, motif, groupe de la valeur (absent = tout)] @type {[string, RegExp, number?][]} */
export const FORMES = [
  ['jeton JWT', /eyJ[\w-]{6,}(?:\r?\n[\w-]+)*\.[\w-]{6,}(?:\r?\n[\w-]+)*(?:\.[\w-]+(?:\r?\n[\w-]+)*)?/g],
  ['clé d’API', /(?<![\w-])(?:sk|rk)-[A-Za-z0-9_-]{16,}/g],
  ['clé Google', /(?<![\w-])AIza[0-9A-Za-z_-]{30,}/g],
  ['clé de la base', /(?<![\w-])sb_secret_[A-Za-z0-9_-]{10,}/g],
  ['jeton GitHub', /(?<![\w-])gh[pousr]_[A-Za-z0-9]{20,}/g],
  ['jeton Slack', /(?<![\w-])xox[abprs]-[A-Za-z0-9-]{10,}/g],
  ['clé AWS', /(?<![\w-])AKIA[0-9A-Z]{16}(?![\w-])/g],
  ['jeton Microsoft', /(?<![\w.-])0\.A[A-Za-z0-9_-]{20,}(?:\.[A-Za-z0-9_-]+)*/g],
  ['jeton Microsoft', /(?<![\w.-])M\.C\d{1,4}_[A-Za-z0-9_.!*$-]{20,}/g],
  ['clé privée', /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g],
  ['jeton Bearer', /\bBearer\s+([A-Za-z0-9._~+/=-]{16,})/gi, 1],
  ['champ secret en JSON', new RegExp(`\\\\?"${NOMS_JSON}\\\\?"\\s*:\\s*\\\\?"((?:[^"\\\\]|\\\\(?!"))+)\\\\?"`, 'gi'), 1],
  ['paramètre secret d’une adresse', /[?&](?:access_token|refresh_token|id_token|token|apikey|api_key|key|sig|signature|client_secret|password|pwd)=([^&\s"'<>]+)/gi, 1],
  ['code d’OAuth', /[?&]code=([^&\s"'<>]+)/gi, 1]
];
/** ?code= : code d'OAuth seulement (adresse de connexion avant, ou valeur de 20 signes et plus). @param {string} s @param {RegExpMatchArray} m */
const codeOAuth = (s, m) => m[1].length >= 20 || LOGIN.test((s.slice(Math.max(0, Number(m.index) - 300), Number(m.index)).split(/[\s"'<>]/).pop() || ''));
/** Passages des formes de jeton dans le texte (positions d'origine) ; une valeur déjà masquée est laissée. @param {string} s */
export function passagesFormes(s) {
  const out = [];
  for (const [nom, re, groupe] of FORMES) for (const m of s.matchAll(re)) {
    if (nom === 'code d’OAuth' && !codeOAuth(s, m)) continue;
    const v = groupe ? m[groupe] : m[0];
    if (!v || v.startsWith(MASQUE) || v === '[retiré]') continue;
    const d = Number(m.index) + (groupe ? m[0].lastIndexOf(v) : 0);
    out.push({ debut: d, fin: d + v.length, ressemble: true, nom });
  }
  return out;
}


/** Vrai si le texte écrit un secret (règle ci-dessus). @param {any} t */
export function contientSecret(t) {
  return passagesSecrets(t).length > 0;
}

/** Écran des sites (champ refusé, pas masqué) : secret seulement si un passage ressemble à une valeur (après « : », « = », « est »…,
 *  ou avec chiffre ou symbole) ; « Mot de passe Google » y décrit le mode de connexion. @param {any} t */
export function secretDeSaisie(t) {
  return passagesSecrets(t).some((p) => p.ressemble);
}

/** Texte avec chaque passage secret remplacé par •••• ; n = nombre de passages masqués. @param {any} t */
export function masquerTexte(t) {
  const s = String(t ?? '');
  const p = passagesSecrets(s);
  let out = '', i = 0, n = 0;
  for (const x of p) { if (x.debut < i) { i = Math.max(i, x.fin); continue; } out += s.slice(i, x.debut) + MASQUE; i = x.fin; n++; }
  return { texte: out + s.slice(i), n };
}

/** Vrai si une chaîne quelconque d'une entrée (objet, liste, texte ; profondeur bornée) écrit un secret. @param {any} v */
export function secretDans(v, profondeur = 0) {
  if (typeof v === 'string') return contientSecret(v);
  if (!v || typeof v !== 'object' || profondeur > 8) return false;
  return (Array.isArray(v) ? v : Object.values(v)).some((x) => secretDans(x, profondeur + 1));
}

/** Copie d'une valeur (texte, liste, objet) avec chaque secret masqué ; compte les passages. @param {any} v @returns {{ v: any, n: number }} */
export function masquerDans(v, profondeur = 0) {
  if (typeof v === 'string') { const m = masquerTexte(v); return { v: m.texte, n: m.n }; }
  if (!v || typeof v !== 'object' || profondeur > 8) return { v, n: 0 };
  let n = 0;
  const un = (x) => { const r = masquerDans(x, profondeur + 1); n += r.n; return r.v; };
  const c = Array.isArray(v) ? v.map(un) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, un(x)]));
  return { v: c, n };
}

/**
 * Entrée d'une note de Claude : tout passage secret est masqué (••••) jusqu'à la fin de la phrase, titre compris (4e relecture) ; le
 * reste est gardé et la réponse le dit. Un champ « refuser » (vide par défaut) garde un refus complet pour qui le demande.
 * @param {any} a @param {{ refuser?: string[] }} [o] @returns {{ erreur: string } | { a: any, masques: number, attention?: string }}
 */
export function preparerNote(a, { refuser = [] } = {}) {
  if (secretDans(refuser.map((k) => a && a[k]))) return { erreur: MESSAGE_SECRET };
  const m = masquerDans(a || {});
  if (!m.n) return { a, masques: 0 };
  return { a: m.v, masques: m.n, attention: `${m.n} passage(s) qui ressemblaient à un mot de passe, un code ou un n° de carte ont été masqués (${MASQUE})${secretDans(a && a.titre) ? ', titre compris' : ''} ; le reste est enregistré.` };
}

/** retenir (mémoire des discussions) : tout est masqué, titre compris, et la réponse le dit. @param {any} a */
export const preparerRetenir = (a) => preparerNote(a, { refuser: [] }); // 4e relecture : titre masqué aussi, plus refusé

/** Enveloppe le run d'un outil de notes : entrée masquée (ou refusée pour un titre), réponse qui le dit.
 * @param {(a: any) => Promise<any>} run @param {{ refuser?: string[] }} [o] */
export function avecSecretsMasques(run, o = {}) {
  return async (/** @type {any} */ a) => {
    const ps = preparerNote(a, o);
    if ('erreur' in ps) return { ok: false, erreur: ps.erreur };
    const r = await run(ps.a);
    return ps.masques && r && typeof r === 'object' ? { ...r, masques: ps.masques, attention: ps.attention } : r;
  };
}

// ---------- Objets : sauvegarde et export complet (07/12, CON2) ----------
export const RETIRE = '[retiré]';
// Champ secret par son NOM entier : mots séparés par _ - . : espace ou majuscule (« refreshToken » → refresh, token)
const MOTS_CHAMP = new Set(['token', 'tokens', 'jeton', 'jetons', 'secret', 'secrets', 'password', 'passwords', 'passwd', 'pwd', 'mdp', 'motdepasse', 'authorization', 'cookie', 'cookies', 'apikey', 'cvv', 'cvc', 'otp', 'digicode', 'passphrase']);
/** Vrai si le nom d'un champ (ou une clé d'état « graph:jeton ») désigne un secret : « accessible », « refresh_le » non. @param {any} k */
export function nomSecret(k) {
  const mots = String(k ?? '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
  return mots.some((w) => MOTS_CHAMP.has(w)) || mots.join('').includes('motdepasse')
    || ((mots.includes('api') || mots.includes('client')) && mots.some((w) => w === 'key' || w === 'cle' || w === 'secret'));
}
/** Retire toute valeur dont le nom de champ est un secret. @param {any} v @param {number} [profondeur] @returns {any} */
export function sansSecrets(v, profondeur = 0) {
  if (profondeur > 8 || v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map((x) => sansSecrets(x, profondeur + 1));
  /** @type {Record<string, any>} */
  const o = {};
  for (const [k, x] of Object.entries(v)) o[k] = nomSecret(k) ? RETIRE : sansSecrets(x, profondeur + 1);
  return o;
}
/** sansSecrets + masquerTexte sur chaque texte (noms de champs compris). @param {any} v @param {number} [profondeur] @returns {any} */
export function masquerObjet(v, profondeur = 0) {
  if (typeof v === 'string') return masquerTexte(v).texte;
  if (profondeur > 12 || v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map((x) => masquerObjet(x, profondeur + 1));
  /** @type {Record<string, any>} */
  const o = {};
  for (const [k, x] of Object.entries(v)) o[masquerTexte(k).texte] = nomSecret(k) ? RETIRE : masquerObjet(x, profondeur + 1);
  return o;
}
// Recherche large (signale sans bloquer) : chaîne sans espace de 24 signes et plus, lettres ET chiffres mêlés ; hors chemins,
// noms de fichiers, clés « a:b », adresses, e-mails, empreintes hexadécimales et identifiants UUID.
const LARGE = /[A-Za-z0-9_\-+/=.:@\\]{24,}/g;
/** @param {string} c */
export function ressembleSecret(c) {
  if (!/[A-Za-z]/.test(c) || !/\d/.test(c) || /[/\\@:]/.test(c) || /\.[A-Za-z][A-Za-z0-9]{1,4}$/.test(c) || /^https?:/i.test(c)) return false;
  return !/^[0-9a-f]{32,}$/i.test(c) && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(c);
}
/**
 * Relecture d'un texte exporté → { bloquants, signalements }. bloquants : passages que les règles de ce fichier masqueraient
 * encore (un seul = export refusé) ; signalements : longues chaînes qui pourraient être un secret inconnu (dites, sans bloquer).
 * formes : seulement les formes de jeton (PDF, où les mots sont codés autrement). @param {string} texte @param {{ formes?: boolean }} [o]
 */
export function secretsRestants(texte, { formes = false } = {}) {
  const s = String(texte ?? '');
  const p = formes ? passagesFormes(s) : passagesSecrets(s);
  const bloquants = [...new Set(p.filter((x) => s.slice(x.debut, x.fin).replace(/[•\s"'»”)}\]]/g, '') !== '').map((x) => /** @type {any} */ (x).nom || 'mot de passe ou code écrit'))];
  const signalements = [...s.matchAll(LARGE)].map((m) => m[0]).filter(ressembleSecret);
  return { bloquants, signalements };
}
