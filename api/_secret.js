// Secrets jamais copiés hors de la base (07/12/2026, exigence CON2 ; avant : seulement dans api/_garde.js).
// - sansSecrets : retire toute valeur dont le NOM de champ ressemble à un secret (jeton, mot de passe, clé) : sauvegarde de nuit.
// - masquerSecrets : en plus, masque dans les TEXTES ce qui ressemble à un secret (jeton JWT, clé d'API, « mot de passe : x »,
//   paramètre ?access_token= d'une adresse) : export complet (mémoire, mails, discussions), où un texte libre peut en contenir.
// - secretsRestants : relecture finale d'un fichier exporté ; un seul motif trouvé = export refusé.
// Pur : ne lit jamais les variables d'environnement.

export const SECRET = /token|jeton|secret|password|mot_?de_?passe|refresh|access|cle_?api|apikey|authorization|cookie/i;
export const RETIRE = '[retiré]';

/** Retire toute valeur dont le nom de champ ressemble à un secret. @param {any} v @param {number} [profondeur] @returns {any} */
export function sansSecrets(v, profondeur = 0) {
  if (profondeur > 8 || v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map((x) => sansSecrets(x, profondeur + 1));
  /** @type {Record<string, any>} */
  const o = {};
  for (const [k, x] of Object.entries(v)) o[k] = SECRET.test(k) ? RETIRE : sansSecrets(x, profondeur + 1);
  return o;
}

// Motifs d'un secret dans un texte : [nom, motif, remplacement]
/** @type {[string, RegExp, string][]} */
const MOTIFS = [
  ['jeton JWT', /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}(?:\.[A-Za-z0-9_-]+)?/g, RETIRE],
  ['clé d’API', /\b(?:sk|rk)-[A-Za-z0-9_-]{16,}/g, RETIRE],
  ['jeton GitHub', /\bgh[pousr]_[A-Za-z0-9]{20,}/g, RETIRE],
  ['jeton Slack', /\bxox[abprs]-[A-Za-z0-9-]{10,}/g, RETIRE],
  ['clé AWS', /\bAKIA[0-9A-Z]{16}\b/g, RETIRE],
  ['clé privée', /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, RETIRE],
  ['jeton Bearer', /\bBearer\s+(?!\[retiré\])[A-Za-z0-9._~+/=-]{16,}/gi, `Bearer ${RETIRE}`],
  ['paramètre secret d’une adresse', /([?&](?:access_token|refresh_token|id_token|token|code|key|apikey|api_key|sig|signature|client_secret|password|pwd)=)(?!\[retiré\]|%5Bretir)[^&\s"'<>]+/gi, `$1${RETIRE}`],
  ['mot de passe écrit', /\b(mot de passe|mots de passe|password|passwd|mdp|pwd|code secret)(\s*[:=]\s*)(?!\[retiré\])[^\s,;]+/gi, `$1$2${RETIRE}`]
];

/** Masque dans un texte tout ce qui ressemble à un secret. @param {string} s */
export function masquerTexte(s) {
  let t = String(s);
  for (const [, m, r] of MOTIFS) t = t.replace(m, r);
  return t;
}

/** sansSecrets + masquerTexte sur chaque texte (clés comprises). @param {any} v @param {number} [profondeur] @returns {any} */
export function masquerSecrets(v, profondeur = 0) {
  if (typeof v === 'string') return masquerTexte(v);
  if (profondeur > 12 || v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map((x) => masquerSecrets(x, profondeur + 1));
  /** @type {Record<string, any>} */
  const o = {};
  for (const [k, x] of Object.entries(v)) o[masquerTexte(k)] = SECRET.test(k) ? RETIRE : masquerSecrets(x, profondeur + 1);
  return o;
}

/** Secrets encore présents dans un texte exporté → liste des motifs trouvés (vide = propre). @param {string} texte */
export function secretsRestants(texte) {
  const s = String(texte), trouves = [];
  for (const [nom, m] of MOTIFS) { m.lastIndex = 0; if (m.test(s)) trouves.push(nom); m.lastIndex = 0; }
  return trouves;
}
