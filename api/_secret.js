// Secret écrit dans un texte (SEC3, V3 du 06/12/2026) : règle unique pour la fiche des sites (api/_sites.js) et pour les notes
// de mémoire de Claude (retenir, maj_dossier, noter_journal). Aucun mot de passe ni code n'est gardé : il se range dans un
// gestionnaire de mots de passe. Le message de refus est fixe : il ne recopie jamais la valeur.
//
// Règle (relecture du 06/12) :
//  1. Mot de passe (mot de passe, mot-de-passe, motdepasse, mdp, password, passwd, pwd, pass) suivi d'une valeur :
//     - après « : », « = », « est » ou « c'est » (au plus 3 mots entre le mot-clé et « : », ex. « mot de passe Free : Soleil ») :
//       toute valeur est un secret, même sans chiffre, SAUF une phrase de lieu (« dans Bitwarden », « voir trousseau iCloud »,
//       « à demander », « gestionnaire… », « coffre… », « Keepass »…) ou un mot ordinaire (« non », « oublié », « SMS »…) ;
//     - collée au mot-clé (« mdp Azerty12 ») : secret si elle mêle lettres et chiffres, ou si c'est le dernier mot après un
//       identifiant (« identifiant franck94, mot de passe Soleil ») ; « Mot de passe Google », « mot de passe + 2FA » passent.
//  2. Code : seulement « code d'accès / code PIN / code confidentiel / code SMS… », « digicode », « PIN » ou « OTP » suivi de
//     4 à 8 chiffres seuls (une année 19xx/20xx n'en est pas un). « code : 403 sur le robot », « code civil art. 1240 »,
//     « code SIRET … », « pin 2026 », « secret professionnel » passent.
//  3. « login franck / Soleil2026 » (identifiant / valeur) est un secret.
// Une adresse e-mail n'est jamais passée au contrôle de mots (pin.franck@…, code@…, mdp@…).

export const MESSAGE_SECRET = 'refusé : le texte contient un mot de passe ou un code (SEC3) ; rien n’a été enregistré. Garde-le dans un gestionnaire de mots de passe et écris seulement où il se trouve.';
export const MASQUE = '••••';

// normalisation qui GARDE la longueur (un caractère UTF-16 → un caractère) : les positions trouvées servent au masquage
const norm1 = (s) => String(s || '').split('').map((ch) => { const x = ch.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); return x.length === 1 ? x : (x[0] || ' '); }).join('');
const RE_MAIL = /[^\s()<>,;:"'[\]]+@[^\s()<>,;:"'[\]]+\.[a-z]{2,}/gi;
const BORD_AVANT = '(?<![a-z0-9_.@-])', BORD_APRES = '(?![a-z0-9_.@])';
const RE_MDP = new RegExp(`${BORD_AVANT}(?:mot[\\s-]*de[\\s-]*passe|motdepasse|mdp|password|passwd|pwd|pass)${BORD_APRES}`, 'g');
const RE_CODE = new RegExp(`${BORD_AVANT}(?:code\\s*(?:d\\s*['’]?\\s*acces|pin|confidentiel|secret|sms|otp|2fa|de\\s+connexion|de\\s+verification|de\\s+securite|porte|carte)|digicode|pin|otp)${BORD_APRES}\\s*[:=]?\\s*([a-z0-9]+)`, 'g');
const RE_LOGIN = new RegExp(`${BORD_AVANT}(?:login|identifiant)\\s*:?\\s*[^\\s/]+\\s*/\\s*([^\\s,;]+)`, 'g');
const RE_IDENTIFIANT = /(?<![a-z0-9_.@-])(?:identifiant|login|utilisateur|user)(?![a-z0-9_.@-])/;
// phrase de lieu (où se trouve le mot de passe) ou mot ordinaire : jamais un secret
const LIEUX = new Set(['dans', 'voir', 'chez', 'a', 'demander', 'gestionnaire', 'coffre', 'trousseau', 'bitwarden', 'keepass', 'keepassxc', '1password', 'icloud', 'lastpass', 'dashlane', 'range', 'note', 'enregistre', 'memorise', 'sur', 'au', 'en', 'le', 'la', 'les', 'mon', 'ma', 'mes', 'son', 'sa', 'ses', 'idem']);
const ORDINAIRES = new Set(['sms', 'mail', 'email', 'courriel', 'application', 'appli', 'telephone', 'oui', 'non', 'aucun', 'aucune', 'unique', 'temporaire', 'personnel', 'perso', 'oublie', 'perdu', 'inconnu', 'change', 'modifie', 'expire', 'reinitialise', 'envoye', 'recu', 'bloque', 'vide', 'requis', 'obligatoire', 'seul', 'habituel', 'communique', 'transmis']);
const ressembleSecret = (mot) => /^\d{4,}$/.test(mot) || (mot.length >= 4 && /[a-z]/.test(mot) && /\d/.test(mot));
const annee = (x) => /^(19|20)\d\d$/.test(x);
const libre = (mot) => !mot || LIEUX.has(mot) || ORDINAIRES.has(mot) || /^(?:gestionnaire|coffre|trousseau|bitwarden|keepass|1password|icloud)/.test(mot);

/** Valeur (un mot) qui commence à la position i de n : { debut, fin, mot nettoyé } ou null. @param {string} n @param {number} i */
function valeurA(n, i) {
  const m = /^\s*(\S+)/.exec(n.slice(i));
  if (!m) return null;
  const brut = m[1].replace(/[.,;)»"]+$/, '');
  const debut = i + m[0].length - m[1].length;
  return { debut, fin: debut + Math.max(brut.length, 1), mot: brut.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '') };
}

/** Passages secrets du texte : [{ debut, fin }] (positions dans le texte d'origine). @param {string} t */
export function passagesSecrets(t) {
  const n = norm1(t).replace(RE_MAIL, (x) => ' '.repeat(x.length));
  /** @type {{ debut: number, fin: number }[]} */
  const out = [];
  for (const m of n.matchAll(RE_MDP)) {
    const apres = Number(m.index) + m[0].length, reste = n.slice(apres);
    const sep = /^((?:\s*[^\s:=]+){0,3}?)\s*(?:[:=]|\s(?:est|c\s*['’]?\s*est|etait)(?=\s))/.exec(reste);
    if (sep) {
      const v = valeurA(n, apres + sep[0].length);
      if (v && v.mot && !libre(v.mot)) out.push(v);
      continue;
    }
    const v = valeurA(n, apres);
    if (!v || !v.mot) continue;
    const dernier = !/\S/.test(n.slice(v.fin).replace(/^[.,;)!?»"]+/, ''));
    if (ressembleSecret(v.mot) || (dernier && !libre(v.mot) && RE_IDENTIFIANT.test(n.slice(0, Number(m.index))))) out.push(v);
  }
  for (const m of n.matchAll(RE_CODE)) {
    const x = m[1];
    const ok = /^\d{4,8}$/.test(x) ? !annee(x) : /^digicode/.test(m[0]) && /^[a-z0-9]{4,8}$/.test(x) && /\d/.test(x);
    if (ok) { const debut = Number(m.index) + m[0].length - x.length; out.push({ debut, fin: debut + x.length }); }
  }
  for (const m of n.matchAll(RE_LOGIN)) {
    const x = m[1].replace(/[.,;)!?]+$/, '');
    if (x && !libre(x.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, ''))) { const debut = Number(m.index) + m[0].length - m[1].length; out.push({ debut, fin: debut + x.length }); }
  }
  return out.sort((a, b) => a.debut - b.debut);
}

/** Vrai si le texte écrit un secret (règle ci-dessus). @param {string} t */
export function contientSecret(t) {
  return passagesSecrets(t).length > 0;
}

/** Texte avec chaque passage secret remplacé par •••• ; n = nombre de passages masqués. @param {any} t */
export function masquerSecrets(t) {
  const s = String(t ?? '');
  const p = passagesSecrets(s);
  let out = '', i = 0;
  for (const x of p) { if (x.debut < i) continue; out += s.slice(i, x.debut) + MASQUE; i = x.fin; }
  return { texte: out + s.slice(i), n: p.length };
}

/** Vrai si une chaîne quelconque d'une entrée (objet, liste, texte ; profondeur bornée) écrit un secret. @param {any} v */
export function secretDans(v, profondeur = 0) {
  if (typeof v === 'string') return contientSecret(v);
  if (!v || typeof v !== 'object' || profondeur > 8) return false;
  return (Array.isArray(v) ? v : Object.values(v)).some((x) => secretDans(x, profondeur + 1));
}

/**
 * Entrée de retenir (mémoire des discussions) : titre, résumé, sujets ou faits avec un secret = refus ; dans les échanges
 * (franck, claude), seul le passage suspect est masqué (••••), le reste est gardé et la réponse le dit.
 * @param {any} a @returns {{ erreur: string } | { a: any, masques: number, attention?: string }}
 */
export function preparerRetenir(a) {
  if (secretDans([a.titre, a.resume, a.sujets, a.faits])) return { erreur: MESSAGE_SECRET };
  const mf = masquerSecrets(a.franck || ''), mc = masquerSecrets(a.claude || ''), masques = mf.n + mc.n;
  if (!masques) return { a, masques: 0 };
  return { a: { ...a, ...(a.franck ? { franck: mf.texte } : {}), ...(a.claude ? { claude: mc.texte } : {}) }, masques,
    attention: `${masques} passage(s) qui ressemblaient à un mot de passe ou un code ont été masqués (${MASQUE}) dans l’échange ; le reste est retenu.` };
}
