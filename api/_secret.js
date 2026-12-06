// Secret écrit dans un texte (SEC3, V3 du 06/12/2026) : règle unique pour la fiche des sites (api/_sites.js) et pour les notes
// de mémoire de Claude (retenir, maj_dossier, noter_journal). Aucun mot de passe ni code n'est gardé : il se range dans un
// gestionnaire de mots de passe. Le message de refus est fixe : il ne recopie jamais la valeur.
//
// Texte libre : un mot-clé (mot de passe, mdp, password, pwd, code, PIN, OTP, secret) suivi d'une valeur QUI RESSEMBLE à un
// secret : chiffres seuls (4 et plus), suite de 4 caractères et plus qui mêle lettres ET chiffres, ou n'importe quel mot juste
// après « : » ou « = » (sauf mot ordinaire : « Code : SMS »).
// Passent : « code personnel », « code à 6 chiffres », « Mot de passe Google », « mot de passe + 2FA », « code envoyé par SMS
// au 06 », « FR-PIN-2026 » (mot-clé collé à un tiret, un point ou @), « mot de passe oublié », « Mot de passe seul » ; « code »
// suivi d'un mot qui dit de quel code il s'agit (code client, code postal, code promo, code APE…) n'est pas un secret. Une
// adresse e-mail n'est jamais passée au contrôle de mots (pin.franck@…, code@…, mdp@…).

export const MESSAGE_SECRET = 'refusé : le texte contient un mot de passe ou un code (SEC3) ; rien n’a été enregistré. Garde-le dans un gestionnaire de mots de passe et écris seulement où il se trouve.';

const MOTS_SECRETS = 'mot\\s*de\\s*passe|motdepasse|password|passwd|mdp|pwd|code|pin|otp|secret';
const MOTS_ORDINAIRES = new Set(['sms', 'mail', 'email', 'courriel', 'application', 'appli', 'telephone', 'oui', 'non', 'aucun', 'aucune', 'unique', 'temporaire', 'personnel', 'perso']);
// « code » + ce mot = un identifiant public, pas un secret (« code client : AB1234 », « code postal 94410 »)
const CODES_PUBLICS = new Set(['client', 'postal', 'promo', 'promotionnel', 'reduction', 'ape', 'naf', 'insee', 'commune', 'banque', 'guichet', 'iban', 'bic', 'swift', 'article', 'produit', 'dossier', 'contrat', 'adherent', 'abonne', 'reference', 'ref', 'tva', 'pays', 'barre', 'barres', 'cadeau', 'parrainage']);
const RE_MOT_CLE = new RegExp(`(?<![a-z0-9_.@-])(?:${MOTS_SECRETS})(?![a-z0-9_.@-])`, 'g');
const RE_MAIL = /[^\s()<>,;:"'[\]]+@[^\s()<>,;:"'[\]]+\.[a-z]{2,}/gi;
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const ressembleSecret = (mot) => /^\d{4,}$/.test(mot) || (mot.length >= 4 && /[a-z]/.test(mot) && /\d/.test(mot));

/** Vrai si le texte écrit un secret (règle ci-dessus). @param {string} t */
export function contientSecret(t) {
  const n = norm(t).replace(RE_MAIL, ' ');
  for (const m of n.matchAll(RE_MOT_CLE)) {
    const reste = n.slice(Number(m.index) + m[0].length);
    const mots = reste.split(/\s+/).map((x) => x.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '')).filter(Boolean).slice(0, 3);
    if (m[0] === 'code' && mots.length && CODES_PUBLICS.has(mots[0])) continue;
    const apresDeuxPoints = /^\s*[:=]\s*([^\s]+)/.exec(reste);
    if (apresDeuxPoints) { const mot = apresDeuxPoints[1].replace(/[.,;)!?]+$/, ''); if (mot && !MOTS_ORDINAIRES.has(mot)) return true; }
    if (mots.some(ressembleSecret)) return true;
  }
  return false;
}

/** Vrai si une chaîne quelconque d'une entrée (objet, liste, texte ; profondeur bornée) écrit un secret. @param {any} v */
export function secretDans(v, profondeur = 0) {
  if (typeof v === 'string') return contientSecret(v);
  if (!v || typeof v !== 'object' || profondeur > 4) return false;
  return (Array.isArray(v) ? v : Object.values(v)).some((x) => secretDans(x, profondeur + 1));
}
