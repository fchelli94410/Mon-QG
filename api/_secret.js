// Secret écrit dans un texte (SEC3, V3 du 06/12/2026 ; 2e relecture) : règle unique pour la fiche des sites (api/_sites.js,
// refus) et pour les notes de Claude (retenir, maj_dossier, noter_journal : passage masqué, refus seulement pour le titre).
// Aucun mot de passe ni code n'est gardé : il se range dans un gestionnaire de mots de passe. Le message ne recopie jamais la valeur.
//
// Règle (pas de liste d'exceptions au cas par cas) :
//  1. Mot-clé fort : mot de passe, mdp, password, passwd, pwd, P@ssw0rd, passphrase, secret, PIN, code PIN, code d'accès,
//     code CB / carte, code wifi, clé wifi, code secret, code confidentiel, code de la porte, digicode, OTP.
//     La valeur est TOUT ce qui suit jusqu'à la fin de la phrase (« . », « ; », « ! », « ? », retour à la ligne), quel que soit
//     le séparateur (« : », « = », « — », « -> », « est », « is », « c'est », ou aucun). Elle n'est pas un secret seulement si
//     c'est, en entier : une indication de lieu (« dans Bitwarden », « voir le trousseau iCloud », « Keepass »), une action à
//     faire (« à demander », « à changer », « oublié par mail »), ou, sans séparateur, une description (« Google », « + 2FA »,
//     « professionnel »). Une année n'est jamais exemptée (« PIN 2026 » est un secret).
//  2. « code » seul (ou « code SMS », « code fiscal »…) suivi de 4 à 8 chiffres est un secret, sauf code postal, NAF/APE et
//     autres codes publics (INSEE, banque, guichet, client, promo, SIRET…). « code : 403 » (3 chiffres) n'en est pas un.
//  3. Numéro de carte bancaire : 13 à 19 chiffres (sauf 14 : SIRET) valides par la clé de Luhn, même avec espaces.
//     Un IBAN n'est pas un secret (il figure sur tout RIB).
//  4. « pass » seul n'est pas un mot-clé (Pass Navigo, pass culture). Une adresse e-mail n'est jamais lue (pin.franck@…).

export const MESSAGE_SECRET = 'refusé : le texte contient un mot de passe ou un code (SEC3) ; rien n’a été enregistré. Garde-le dans un gestionnaire de mots de passe et écris seulement où il se trouve.';
export const MASQUE = '••••';

// normalisation qui GARDE la longueur (un caractère UTF-16 → un caractère) : les positions trouvées servent au masquage
const norm1 = (s) => String(s ?? '').split('').map((ch) => { const x = ch.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); return x.length === 1 ? x : (x[0] || ' '); }).join('');
const blanc = (x) => ' '.repeat(x.length);
const RE_MAIL = /[^\s()<>,;:"'[\]]+@[^\s()<>,;:"'[\]]+\.[a-z]{2,}/g;
const RE_IBAN = /(?<![a-z0-9])[a-z]{2}\d{2}(?:\s?[a-z0-9]{4}){2,7}(?:\s?[a-z0-9]{1,4})?(?![a-z0-9])/g;
const AP = '\\s*[\'’]?\\s*';
const MOTS_FORTS = ['mot[\\s-]*de[\\s-]*passe', 'motdepasse', 'mdp', 'password', 'passwd', 'pwd', 'p@ssw0rd', 'passw0rd', 'passphrase',
  'code\\s*pin', `code\\s*d${AP}acces`, `code\\s*d${AP}immeuble`, 'code\\s*(?:cb|carte(?:\\s+(?:bleue|bancaire))?|wifi|secret|confidentiel|de\\s+la\\s+porte|porte)',
  'codes?\\s+de\\s+(?:recuperation|secours|verification|connexion)', `codes?\\s*d${AP}activation`, 'codes?\\s+a\\s+usage\\s+unique',
  'cle\\s+wifi', 'digicode', 'otp', 'pin', 'secret'];
// « secret » seul n'est un mot-clé que suivi d'un séparateur (« secret bancaire », « secret professionnel » : pas de valeur)
const SEUL_AVEC_SEP = new Set(['secret']);
const RE_FORT = new RegExp(`(?<![a-z0-9_.@-])(?:${MOTS_FORTS.join('|')})(?![a-z0-9_@-])`, 'g');
const RE_SEP = new RegExp(`^((?:\\s*[^\\s:=—–>]+){0,6}?)\\s*(?:=>|->|[:=—–]|\\s-\\s|\\s(?:est|is|was|etait|c${AP}est)(?=\\s))`);
const CODES_PUBLICS = 'postal|naf|ape|insee|commune|banque|guichet|client|promo|article|produit|ean|siret|siren|tva|dossier|contrat|reference|ref|pays';
const RE_CODE = new RegExp(`(?<![a-z0-9_.@-])code(?:\\s+(?!(?:${CODES_PUBLICS})(?![a-z]))[a-z0-9]+)?\\s*[:=]?\\s*(\\d(?:[ .-]?\\d){3,7})(?![\\d]|[.,]\\d)`, 'g');
// formulaires fiscaux (« code 2042 C PRO », « formulaire code 2044 ») : numéros publics, jamais des secrets
const FORMULAIRES = new Set(['2031', '2033', '2035', '2042', '2044', '2047', '2061', '2065', '2066', '2069', '2072', '2074', '2079', '2083', '2086', '2573']);
// une valeur qui n'est pas un secret : lieu, action à faire (en entier, sans chiffre)
const LIEU = /^(?:(?:range|note|garde|enregistre|stocke|memorise|mis|se\s+trouve)\s+)?(?:(?:dans|voir|chez|sur)\s+)?(?:(?:le|la|les|l'|l’|mon|ma|mes|un|une|du|de|des|son|sa)\s*)*(?:gestionnaire|coffre|trousseau|bitwarden|keepass\w*|1password|icloud|lastpass|dashlane|proton\s*pass)(?![a-z0-9])[^0-9]*$/;
const A_FAIRE = /^(?:a\s+(?:demander|changer|reinitialiser|refaire|recuperer|creer|definir|mettre\s+a\s+jour|retrouver)|oublie|perdu|change|modifie|expire|reinitialise|bloque|inconnu|perime)(?![a-z])[^0-9]*$/;
// sans séparateur : description du moyen de connexion (« Mot de passe Google », « mot de passe + 2FA », « secret professionnel »)
const DESCRIPTION = new Set(['google', 'apple', 'icloud', 'microsoft', 'outlook', 'hotmail', 'facebook', 'franceconnect', 'france', 'connect', 'amazon', 'free', 'orange', 'sfr', 'bouygues', 'ameli', 'impots', 'netflix', 'paypal',
  'wifi', 'box', 'windows', 'banque', 'bancaire', 'compte', 'session', 'mail', 'du', 'de', 'la', 'le', 'l', 'des', 'en', 'ligne', 'mon', 'ma', 'seul', 'unique', 'fort', 'faible', 'provisoire', 'temporaire',
  'site', 'sites', 'internet', 'web', 'code', 'qonto', 'airbnb', 'booking', 'leboncoin', 'linkedin', 'instagram', 'whatsapp', 'gmail', 'yahoo', 'laposte', 'edf', 'engie', 'urssaf', 'caf', 'bred', 'lcl', 'bnp', 'boursorama', 'n26', 'bunq', 'revolut', 'shine', 'vercel', 'github', 'notion', 'onedrive', 'dropbox', 'doctolib', 'navigo', 'sncf', 'uber', 'spotify', 'deezer', 'canal', 'disney', 'ovh', 'stripe', 'swile', 'alan', 'mutuelle', 'credit', 'agricole', 'societe', 'generale', 'caisse', 'epargne', 'postale', 'banquepopulaire', 'popular', 'cic', 'axa', 'maif', 'macif', 'matmut',
  'habituel', 'actuel', 'nouveau', 'ancien', 'perso', 'personnel', 'professionnel', 'defense', 'medical', 'affaires', 'trop', 'court', 'long', 'valide', 'invalide', 'incorrect', 'errone', 'refuse', 'sms', 'application', 'appli']);
// sans séparateur : verbes, participes et mots de liaison qui disent ce qu'on fait du mot de passe, pas sa valeur
const VERBES = /^(?:changer|change|changes|changee|modifier|modifie|modifiee|renouveler|renouvele|reinitialiser|reinitialise|recevoir|recu|recue|envoyer|envoye|envoyee|reste|restera|est|sera|etait|oublie|oubliee|perdu|perdue|bloque|bloquee|expire|expiree|demander|demande|retrouver|retrouve|creer|cree|definir|defini|saisir|saisi|taper|tape|entrer|entre|noter|note|range|garde|stocke|enregistre|mis|mettre|utiliser|utilise|partager|partage|donner|donne|fournir|fourni|valide|invalide|requis|obligatoire|necessaire|incorrect|errone|refuse|faux|dans|par|pour|sur|voir|chez|via|avec|sans|de|du|des|a|au|aux|en|le|la|les|l|et|ou|qui|que|ne|n|pas|plus|deja|toujours|encore|il|elle|on|je|tu|nous|vous|ils|doit|faut|peut|va|vient|a|ont|avoir|etre|trop|tres|bien|mal)$/;
const description = (v) => /^[+&/]|^(?:et|ou|avec|par|via|puis)\s/.test(v) || v.split(/[^a-z0-9]+/).filter(Boolean).every((w) => DESCRIPTION.has(w));

/** Clé de Luhn d'une suite de chiffres. @param {string} d */
function luhn(d) {
  let s = 0;
  for (let i = 0; i < d.length; i++) { let x = Number(d[d.length - 1 - i]); if (i % 2) { x *= 2; if (x > 9) x -= 9; } s += x; }
  return s % 10 === 0;
}

/** Passages secrets du texte : [{ debut, fin }] (positions dans le texte d'origine), triés. @param {any} t */
export function passagesSecrets(t) {
  const n = norm1(t).replace(RE_MAIL, blanc).replace(RE_IBAN, blanc);
  /** @type {{ debut: number, fin: number }[]} */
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
    if (!v || v === MASQUE || LIEU.test(v) || A_FAIRE.test(v)) continue;
    if (!sep) {
      // sans séparateur : la suite n'est une valeur que si elle ressemble à un mot de passe (chiffre, symbole, ou mot unique hors
      // dictionnaire) ; les mots de description (Google, Free, site…) qui la précèdent ne sont pas masqués
      if (description(v)) continue;
      const mots = [...brut.matchAll(/[^\s,;()\/+&«»"“”]+/g)];
      let k = 0;
      while (k < mots.length && DESCRIPTION.has(mots[k][0].replace(/[^a-z0-9]/g, ''))) k++;
      const reste = mots.slice(k);
      if (!reste.length || VERBES.test(reste[0][0].replace(/[^a-z0-9]/g, ''))) continue;
      const motPasse = /[^a-z]/.test(reste[0][0]) || (reste.length === 1 && !VERBES.test(reste[0][0]));
      if (!motPasse) continue;
      out.push({ debut: debutV + Number(reste[0].index), fin: debutV + brut.trimEnd().length });
      continue;
    }
    const d = debutV + (brut.length - brut.trimStart().length);
    out.push({ debut: d, fin: debutV + brut.trimEnd().length });
  }
  for (const m of n.matchAll(RE_CODE)) {
    if (FORMULAIRES.has(m[1])) continue;
    const fin = Number(m.index) + m[0].length; out.push({ debut: fin - m[1].length, fin });
  }
  // n° de carte : valide par Luhn ET dit comme tel (carte, CB, Visa, Mastercard juste avant) ou 16 chiffres groupés par 4 ;
  // jamais un numéro fiscal (13 chiffres) ni un n° de sécurité sociale
  for (const m of n.matchAll(/\d(?:[ -]?\d){12,22}/g)) {
    const d = m[0].replace(/\D/g, ''), i = Number(m.index);
    const dite = /(?:carte|cb|visa|mastercard|master\s*card|amex|american\s+express)(?![a-z])[^.;\n\d]{0,25}$/.test(n.slice(Math.max(0, i - 40), i));
    const groupee = /^\d{4}([ -])\d{4}\1\d{4}\1\d{4}$/.test(m[0]);
    if (d.length >= 13 && d.length <= 19 && luhn(d) && (dite || groupee)) out.push({ debut: i, fin: i + m[0].length });
  }
  return out.sort((a, b) => a.debut - b.debut);
}

/** Vrai si le texte écrit un secret (règle ci-dessus). @param {any} t */
export function contientSecret(t) {
  return passagesSecrets(t).length > 0;
}

/** Texte avec chaque passage secret remplacé par •••• ; n = nombre de passages masqués. @param {any} t */
export function masquerSecrets(t) {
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
  if (typeof v === 'string') { const m = masquerSecrets(v); return { v: m.texte, n: m.n }; }
  if (!v || typeof v !== 'object' || profondeur > 8) return { v, n: 0 };
  let n = 0;
  const un = (x) => { const r = masquerDans(x, profondeur + 1); n += r.n; return r.v; };
  const c = Array.isArray(v) ? v.map(un) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, un(x)]));
  return { v: c, n };
}

/**
 * Entrée d'une note de Claude : un secret dans un champ « refuser » (le titre d'une fiche ou d'une discussion) = refus complet ;
 * ailleurs, la valeur entière est masquée (••••) jusqu'à la fin de la phrase, le reste est gardé et la réponse le dit.
 * @param {any} a @param {{ refuser?: string[] }} [o] @returns {{ erreur: string } | { a: any, masques: number, attention?: string }}
 */
export function preparerNote(a, { refuser = ['titre'] } = {}) {
  if (secretDans(refuser.map((k) => a && a[k]))) return { erreur: MESSAGE_SECRET };
  const m = masquerDans(a || {});
  if (!m.n) return { a, masques: 0 };
  return { a: m.v, masques: m.n, attention: `${m.n} passage(s) qui ressemblaient à un mot de passe, un code ou un n° de carte ont été masqués (${MASQUE}) ; le reste est enregistré.` };
}

/** retenir (mémoire des discussions) : titre refusé, tout le reste masqué. @param {any} a */
export const preparerRetenir = (a) => preparerNote(a, { refuser: ['titre'] });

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
