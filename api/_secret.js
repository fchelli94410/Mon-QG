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

export const MESSAGE_SECRET = 'refusé : le texte contient un mot de passe ou un code (SEC3) ; rien n’a été enregistré. Garde-le dans un gestionnaire de mots de passe et écris seulement où il se trouve.';
export const MASQUE = '••••';

// normalisation qui GARDE la longueur (un caractère UTF-16 → un caractère) : les positions trouvées servent au masquage
const norm1 = (s) => String(s ?? '').split('').map((ch) => { const x = ch.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); return x.length === 1 ? x : (x[0] || ' '); }).join('');
const blanc = (x) => ' '.repeat(x.length);
// 08/12 (n° 14, export de nuit coupé en 504) : longueurs bornées (partie locale 64, domaine 255, RFC 5321). Sans borne, une longue
// suite sans espace ni « @ » (ex. base64 ; cause probable du 504, pas lue sur la vraie ligne) coûtait un temps quadratique : 20 s pour 200 000 caractères.
const RE_MAIL = /[^\s()<>,;:"'[\]@]{1,64}@[^\s()<>,;:"'[\]@]{1,255}\.[a-z]{2,}/g;
const RE_IBAN = /(?<![a-z0-9])[a-z]{2}\d{2}(?:\s?[a-z0-9]{4}){2,7}(?:\s?[a-z0-9]{1,4})?(?![a-z0-9])/g;
const AP = '\\s*[\'’]?\\s*';
const MOTS_FORTS = ['mots?[\\s-]*de[\\s-]*passe', 'motdepasse', 'mdps?', 'passwords?', 'passwd', 'pwd', 'p@ssw0rd', 'passw0rd', 'passphrase',
  'codes?\\s*pin', `codes?\\s*d${AP}acces`, `codes?\\s*d${AP}immeuble`, 'codes?\\s*(?:cb|carte(?:\\s+(?:bleue|bancaire))?|wifi|secret|confidentiel|de\\s+la\\s+porte|porte)',
  'codes?\\s+(?:de\\s+)?(?:recuperation|secours|verification|connexion)', `codes?\\s*d${AP}activation`, 'codes?\\s+a\\s+usage\\s+unique',
  'cle\\s+wifi', 'digicode', 'otp', 'pin', 'secret', 'pass(?=\\s*[:=])'];
// 08/12 (n° 14, 2e relecture) : RE_SEP : un mot finit seulement devant une espace, un séparateur ou la fin (avant : un long mot sans
// « : » pouvait être coupé de toutes les façons, temps polynomial mesuré : 11,5 s pour « mot de passe www.exemple.fr/ » + 100 caractères, minutes au-delà).
// « secret » seul n'est un mot-clé que suivi d'un séparateur (« secret bancaire », « secret professionnel » : pas de valeur)
const SEUL_AVEC_SEP = new Set(['secret']);
const RE_FORT = new RegExp(`(?<![a-z0-9_.@-])(?:${MOTS_FORTS.join('|')})(?![a-z0-9_@-])`, 'g');
const RE_SEP = new RegExp(`^((?:\\s*[^\\s:=—–>]+?(?=[\\s:=—–>]|->|$)){0,6}?)\\s*(?:=>|->|[:=—–]|\\s-\\s|\\s(?:est|is|was|etait|c${AP}est)(?=\\s))`);
const CODES_PUBLICS = 'postal|naf|ape|insee|commune|banque|guichet|client|promo|article|produit|ean|siret|siren|tva|dossier|contrat|reference|ref|pays';
const RE_CODE = new RegExp(`(?<![a-z0-9_.@-])codes?(?:\\s+(?!(?:${CODES_PUBLICS})(?![a-z]))[a-z0-9]+)?\\s*[:=]?\\s*(\\d(?:[ .-]?\\d){3,7})(?![\\d]|[.,]\\d)`, 'g');
// formulaires fiscaux (« code 2042 C PRO », « formulaire code 2044 ») : numéros publics, jamais des secrets
const FORMULAIRES = new Set(['2031', '2033', '2035', '2042', '2044', '2047', '2061', '2065', '2066', '2069', '2072', '2074', '2079', '2083', '2086', '2573']);
// 5e relecture : une indication sans valeur est une LISTE FERMÉE (tout mot de plus = masqué) :
//  - un gestionnaire (Bitwarden, KeePass, 1Password, LastPass, Dashlane, Proton Pass, trousseau iCloud, gestionnaire de mots de
//    passe, coffre-fort, carnet rouge…), précédé ou non de « voir / dans / chez / sur » et d'un verbe de rangement (« reste dans le
//    trousseau iCloud »), suivi ou non de « entrée <nom de site> » ;
//  - un mode de connexion connu (2FA, double authentification, Certicode (Plus), SecurPass, SMS, appli (Authenticator), code sur /
//    par mail ou SMS, seul / site, connexion Google / Apple / FranceConnect, clé de sécurité, Face ID) ; après « + », « et », « ou »,
//    « avec », seul un mode est accepté ;
//  - un verbe ou participe de la liste (changer, changé, réinitialisé, oublié, reçu, envoyé, perdu, expiré, géré, modifié, bloqué,
//    à changer, à réinitialiser, à demander…), suivi ou non de « par SMS / mail / courrier » et d'une date ;
//  - rien (« rien », « rien de spécial », « aucun », « néant »).
const DET = '(?:(?:le|la|les|l|mon|ma|mes|un|une|du|de|des|son|sa|mon)\\s+)*';
const GEST = '(?:gestionnaire(?:\\s+de\\s+mots?\\s+de\\s+passe)?|coffre(?:[\\s-]*fort)?|trousseau(?:\\s+(?:icloud|apple|google))?|bitwarden|keepass(?:xc)?|1password|lastpass|dashlane|proton\\s*pass|icloud|carnet(?:\\s+(?:rouge|noir|bleu|vert|papier|de\\s+mots?\\s+de\\s+passe))?)';
const RANGE = '(?:(?:il\\s+|elle\\s+)?(?:reste|est|range|rangee|note|notee|garde|gardee|stocke|stockee|enregistre|enregistree|memorise|mis|mise|se\\s+trouve)\\s+)?';
// nom d'entrée : un nom de site (lettres, point, tiret ; 2 mots au plus) ; un chiffre = une valeur, masquée (6e relecture)
const RE_GEST = new RegExp(`^${RANGE}(?:(?:voir|dans|chez|sur|sous|(?:gere|geree)\\s+(?:par|dans|avec))\\s+)?${DET}${GEST}(?:\\s*,?\\s*(?:entree|fiche|element)\\s+[a-z][a-z.-]{1,19}(?:\\s+[a-z][a-z.-]{1,19})?)?$`);
const MODE1 = '(?:2fa|double\\s+authentification|authentification\\s+(?:forte|a\\s+deux\\s+facteurs)|certicode(?:\\s+plus)?|securpass|sms|code\\s+(?:(?:sur|par)\\s+)?(?:e-?mail|mail|sms)|(?:l\\s*)?appli(?:cation)?(?:\\s+(?:authenticator|bancaire|mobile))?|authenticator|seule?|site|(?:microsoft|google)\\s+authenticator|par\\s+(?:sms|e-?mail|mail)|(?:connexion\\s+)?(?:google|apple|franceconnect|france\\s+connect)|cle\\s+de\\s+securite|face\\s+id|touch\\s+id|empreinte)';
const RE_MODE = new RegExp(`^(?:(?:\\+|&|et|ou|avec|puis)\\s*)?${MODE1}(?:\\s*(?:\\+|&|\\/|et|ou|avec|puis)\\s*${MODE1})*$`);
const VERBE = '(?:a\\s+(?:changer|reinitialiser|demander|refaire|recuperer|creer|definir|renouveler|mettre\\s+a\\s+jour)|changee?s?|change|reinitialisee?|oubliee?|recue?|envoyee?|perdue?|expiree?|geree?|modifiee?|bloquee?|renouvelee?|inconnue?|perimee?)';
const DATE = '(?:(?:le|du|depuis|en|au)\\s+)?(?:\\d{1,2}\\/\\d{1,2}(?:\\/\\d{2,4})?|\\d{1,2}(?:er)?\\s+(?:janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)(?:\\s+20\\d\\d)?|20\\d\\d|hier|aujourd\\s*[\'’]?\\s*hui)';
const RE_VERBE = new RegExp(`^${VERBE}(?:\\s+${DATE})?(?:\\s+(?:par|via)\\s+(?:sms|e-?mail|mail|courrier|telephone|la\\s+poste|l\\s*appli(?:cation)?))?(?:\\s+${DATE})?$`);
const RE_RIEN = /^(?:rien(?:\s+de\s+(?:special|particulier))?|aucun|aucune|neant)$/;
/** Vrai si la valeur n'est qu'une indication sans valeur (liste fermée ci-dessus). @param {string} v */
function indication(v) {
  const x = v.replace(/[«»"“”()]/g, ' ').replace(/[’']/g, ' ').replace(/\s+/g, ' ').trim().replace(/[.!?,;]+$/, '');
  return !x || v === MASQUE || RE_GEST.test(x) || RE_MODE.test(x) || RE_VERBE.test(x) || RE_RIEN.test(x);
}

// suite gardée après une valeur masquée : verbe d'action courant ou date, après une ponctuation et une espace
const ACTIONS = 'rappeler|rappelle|appeler|appelle|voir|envoyer|envoie|payer|paye|rdv|rendez[\\s-]*vous|relancer|relance|verifier|demander|demande|contacter|ecrire|prevoir|penser|signer|deposer|transmettre|attendre|noter|faire|passer|regler|valider|rappel';
const DATES_SUITE = '\\d{1,2}\\/\\d{1,2}|\\d{1,2}(?:er)?\\s+(?:janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|demain|aujourd|ce\\s+soir|la\\s+semaine|le\\s+\\d{1,2}';
const RE_SUITE = new RegExp(`([.;,!?]+)\\s+(?=(?:${ACTIONS}|${DATES_SUITE})(?![a-z]))`);
// C161 : valeur déjà cachée puis suite gardée exprès au 1er passage (RE_SUITE) : déjà jugée, pas un nouveau secret
const RE_DEJA = new RegExp(`^["'«“(\\s]*${MASQUE}["'»”)]*[.;,!?]*\\s+(?=(?:${ACTIONS}|${DATES_SUITE})(?![a-z]))`);

/** Clé de Luhn d'une suite de chiffres. @param {string} d */
function luhn(d) {
  let s = 0;
  for (let i = 0; i < d.length; i++) { let x = Number(d[d.length - 1 - i]); if (i % 2) { x *= 2; if (x > 9) x -= 9; } s += x; }
  return s % 10 === 0;
}

// C120 : noms des motifs comptés (ni « mot de passe », ni « secret », ni « : » : ils sont écrits dans lecture.txt et le Journal,
// relus par les mêmes règles)
// lot contextes-masques (22/12/2026) : libellé collé au mot précédent dans un texte de PDF (« : » exigé), puis deux libellés l'un
// sous l'autre et leurs deux valeurs dessous
const L_ACCES = "codes?\\s+d['’ ]\\s*acc[eèé]s", L_PASSE = 'mots?\\s+de\\s+passe';
const RE_COLLE = new RegExp(`(?<=[\\p{L}\\d])(?:${L_PASSE}|${L_ACCES})\\s*:\\s*(?!${L_PASSE}|${L_ACCES}|•)(\\S+)`, 'giu');
const RE_COLONNES = new RegExp(`((?:${L_ACCES}|${L_PASSE})\\s*:\\s*(?:${L_ACCES}|${L_PASSE})\\s*:\\s*)(\\S+)(\\s+)(\\S+)`, 'gi');
const CHIFFRE = 'code chiffré';
const MOTIF_SEP = 'valeur après un séparateur';
const MOTIF_UN_MOT = 'valeur après le mot-clé';

// C120 (relectures 1 et 2) : passage après un mot-clé, sans séparateur, qui compte quand même. Dans l'ordre :
//  - une indication entre parenthèses (« (voir le carnet) ») est ôtée ; s'il ne reste qu'un nom (« Free »), rien ne compte ;
//  - un seul mot (« mdp soleil », « PIN 2026 ») ; un mot à forme de valeur : lettres et chiffres mêlés, 3 chiffres ou plus,
//    majuscule au milieu d'un mot AVEC chiffre ou signe ; un chiffre hors année (19xx, 20xx) et date (15/01, 15/01/2026) ;
//  - après PIN, code d'accès, OTP… : rien d'autre ne compte ;
//  - après mot de passe, mdp, pwd, code wifi, digicode… : compte, sauf 1er mot de liaison ou verbe courant (« des sites… »,
//    « en 2026 », « expire bientôt ») ou 2e mot de liaison ou verbe (« iPhone oublié », « Free pour la box ») ; exception :
//    liaison + nom propre + au moins un autre mot (« de Free tigrerouge ») compte. Dans le doute, le passage compte.
const FAMILLE_MDP = /^(?:mots?[\s-]*de[\s-]*passe|motdepasse|mdps?|passwords?|passwd|pwd|p@ssw0rd|passw0rd|passphrase)$|wifi|digicode|immeuble|porte/;
const LIAISON = new Set(['des', 'du', 'de', 'd', 'dans', 'pour', 'sur', 'a', 'au', 'aux', 'en', 'le', 'la', 'les', 'l', 'un', 'une', 'et', 'ou', 'avec', 'chez', 'par', 'sans', 'ni', 'ne', 'n', 'mes', 'mon', 'ma', 'ses', 'son', 'sa', 'nos', 'vos', 'leurs', 'ce', 'cet', 'cette', 'ces', 'qui', 'que', 'quand', 'si',
  'avant', 'apres', 'depuis', 'vers', 'entre', 'selon', 'trop', 'tres', 'bientot', 'deja', 'encore', 'toujours', 'jamais', 'plus', 'moins',
  'range', 'ranges', 'rangee', 'rangees', 'copie', 'copies', 'copiee', 'copiees', 'refuse', 'refuses', 'change', 'changes', 'changee', 'changees', 'oublie', 'oublies', 'oubliee', 'perdu', 'perdus', 'perdue', 'note', 'notes', 'enregistre', 'enregistres', 'mis', 'mise', 'gere', 'geres', 'saisi', 'saisis', 'demande', 'demandes', 'envoye', 'recu',
  'expire', 'expiree', 'expirent', 'refaire', 'voir', 'changer', 'mettre', 'renouveler', 'reinitialiser', 'modifier', 'trouver', 'retrouver', 'demander', 'recuperer', 'creer', 'bloque', 'bloquee', 'faux', 'incorrect', 'court', 'long', 'valide', 'invalide']);
const ANNEE_DATE = /^(?:(?:19|20)\d\d|\d{1,2}\/\d{1,2}(?:\/(?:\d{2}|\d{4}))?)$/;
const net = (/** @type {string} */ w) => w.replace(/^[«"“'(]+|[»"”')]+$|[.,;:!?]+$/g, '');
const chiffreUtile = (/** @type {string} */ w) => /\d/.test(w) && !ANNEE_DATE.test(net(w));
const formeValeur = (/** @type {string} */ w) => { const x = net(w); return !ANNEE_DATE.test(x) && ((/\p{L}/u.test(x) && /\d/.test(x)) || (x.match(/\d/g) || []).length >= 3 || (/\p{Ll}\p{Lu}/u.test(x) && /[^\p{L}]/u.test(x))); };
/** @param {string} cle mot-clé (normalisé) @param {string} brut passage d'origine */
function passageProbable(cle, brut) {
  let b = brut, sansParenthese = false;
  for (const m of brut.matchAll(/\(([^()]*)\)/g)) if (indication(norm1(m[1]))) { b = b.replace(m[0], ' '); sansParenthese = true; }
  const mots = b.split(/\s+/).filter(Boolean), nm = mots.map((w) => norm1(w).replace(/[^a-z0-9@]/g, ''));
  if (sansParenthese && mots.length <= 1) return false;
  if (mots.length <= 1 || mots.some(formeValeur) || mots.some(chiffreUtile)) return true;
  if (!FAMILLE_MDP.test(cle.trim())) return false;
  if (LIAISON.has(nm[0])) return /^\p{Lu}/u.test(mots[1] || '') && nm.slice(2).some((w) => w && !LIAISON.has(w));
  return !LIAISON.has(nm[1]);
}

/** Passages secrets du texte : [{ debut, fin, motif, probable }] (positions dans le texte d'origine), triés. C120 : `probable` dit si le
 *  passage compte pour l'alerte de la sauvegarde (valeur après un séparateur, d'un seul mot, code chiffré, n° de carte) ; le masquage
 *  ne le lit pas (tout passage reste masqué). @param {any} t */
export function passagesSecrets(t) {
  const n = norm1(t).replace(RE_MAIL, blanc).replace(RE_IBAN, blanc);
  /** @type {{ debut: number, fin: number, motif?: string, probable?: boolean }[]} */
  const out = [];
  // 6e relecture : après un mot-clé fort, le masque court jusqu'à la fin de la LIGNE, sauf les phrases de tête reconnues comme
  // indication ; une valeur seule (un mot) à la ligne suivante d'une indication ou d'un mot-clé sans valeur est masquée aussi
  const finLigne = (i) => { const k = n.indexOf('\n', i); return k < 0 ? n.length : k; };
  const valeurSeule = (i) => { const l = n.slice(i, finLigne(i)), v = l.trim(); return v && !/\s/.test(v) && v.length <= 40 && !/[:=]$/.test(v) && !indication(v) ? { debut: i + l.indexOf(v), fin: i + l.indexOf(v) + v.length, motif: MOTIF_UN_MOT, probable: true } : null; };
  for (const m of n.matchAll(RE_FORT)) {
    const apres = Number(m.index) + m[0].length;
    let fin = finLigne(apres);
    const seg = n.slice(apres, fin), sep = RE_SEP.exec(seg);
    if (!sep && SEUL_AVEC_SEP.has(m[0])) continue;
    if (m[0] === 'pass' && (!sep || sep[1].trim())) continue; // « pass : valeur » seulement (Pass Navigo, pass culture : pas des mots de passe)
    let debutV = apres + (sep ? sep[0].length : 0);
    const pv = /^\s*;/.exec(n.slice(debutV, fin)); // « mdp ; valeur »
    if (pv) debutV += pv[0].length;
    if (!n.slice(debutV, fin).trim()) { // « mot de passe : » (ou « mot de passe ») puis la valeur à la ligne suivante
      if (n[fin] !== '\n') continue;
      debutV = fin + 1; fin = finLigne(debutV);
    }
    if (RE_DEJA.test(n.slice(debutV, fin))) continue; // un autre mot-clé plus loin sur la ligne est jugé à part
    // phrases de tête qui ne sont qu'une indication : gardées ; tout le reste de la ligne est masqué, sauf une suite qui commence
    // (après « . », « ; », « , », « ! » ou « ? » et une espace) par un verbe d'action courant ou une date (7e relecture) ;
    // un « . » ne coupe que suivi d'une espace (« free.fr », « impots.gouv.fr » restent d'un seul morceau)
    let k = debutV;
    for (const ph of n.slice(debutV, fin).matchAll(/(?:[^.!?;]|[.!?;](?!\s|$))*(?:[.!?;]+(?=\s|$)|$)/g)) {
      if (!ph[0]) break;
      const v = ph[0].trim().replace(/^["'«“(\s]+|["'»”)\s.!?;]+$/g, '').trim();
      if (v && !indication(v)) break;
      k = debutV + Number(ph.index) + ph[0].length;
    }
    let reste = n.slice(k, fin);
    if (!reste.trim()) { if (n[fin] === '\n') { const vs = valeurSeule(fin + 1); if (vs) out.push(vs); } continue; }
    const suite = RE_SUITE.exec(reste);
    if (suite) reste = reste.slice(0, suite.index + (/^[!?]/.test(suite[1]) && /\S/.test(reste[suite.index - 1] || '') ? suite[1].length : 0)); // « Soleil94! » : le « ! » collé est masqué
    const p = { debut: k + (reste.length - reste.trimStart().length), fin: k + reste.trimEnd().length };
    // C120 : une phrase qui PARLE d'un mot de passe (« mettre les mots de passe des sites dans l'outil ») reste masquée mais ne
    // compte pas ; dans le doute, le passage compte (relecture : mieux une fausse alerte qu'un secret oublié)
    const brut = String(t ?? '').slice(p.debut, p.fin), sepTete = /^[,/→]/.test(String(t ?? '').slice(apres, p.fin).trim()); // « ( » n'en est plus un
    out.push({ ...p, motif: sep || sepTete ? MOTIF_SEP : MOTIF_UN_MOT, probable: !!sep || sepTete || passageProbable(m[0], brut) });
  }
  const brutT = String(t ?? ''), passe = (/** @type {number} */ debut, /** @type {string} */ v) => out.push({ debut, fin: debut + v.length, motif: MOTIF_SEP, probable: true });
  for (const m of brutT.matchAll(RE_COLLE)) passe(Number(m.index) + m[0].length - m[1].length, m[1]);
  for (const m of brutT.matchAll(RE_COLONNES)) { const d = Number(m.index) + m[1].length; passe(d, m[2]); passe(d + m[2].length + m[3].length, m[4]); }
  for (const m of n.matchAll(RE_CODE)) {
    if (FORMULAIRES.has(m[1])) continue;
    const fin = Number(m.index) + m[0].length; out.push({ debut: fin - m[1].length, fin, motif: CHIFFRE, probable: true });
  }
  // n° de carte : valide par Luhn ET dit comme tel (carte, CB, Visa, Mastercard juste avant) ou 16 chiffres groupés par 4 ;
  // jamais un numéro fiscal (13 chiffres) ni un n° de sécurité sociale
  for (const m of n.matchAll(/\d(?:[ -]?\d){12,22}/g)) {
    const d = m[0].replace(/\D/g, ''), i = Number(m.index);
    const dite = /(?:carte|cb|visa|mastercard|master\s*card|amex|american\s+express)(?![a-z])[^.;\n\d]{0,25}$/.test(n.slice(Math.max(0, i - 40), i));
    const groupee = /^\d{4}([ -])\d{4}\1\d{4}\1\d{4}$/.test(m[0]);
    if (d.length >= 13 && d.length <= 19 && luhn(d) && (dite || groupee)) out.push({ debut: i, fin: i + m[0].length, motif: 'numéro de carte', probable: true });
  }
  return out.sort((a, b) => a.debut - b.debut);
}

/** Vrai si le texte écrit un secret (règle ci-dessus). @param {any} t */
export function contientSecret(t) {
  return passagesSecrets(t).length > 0;
}

// écran des sites : « code » seul suivi d'une façon de le recevoir (« code SMS », « code personnel », « code à 6 chiffres »,
// « code envoyé par SMS au 06 », « Code Microsoft » de l'appli d'authentification) ; tout autre mot après « code » y est refusé (5e relecture)
// mots-clés composés (code PIN, code d'accès, codes de secours, code wifi, code secret…) : jugés par contientSecret avec indication()
const COMPOSES = `pin|d${AP}acces|d${AP}immeuble|(?:de\\s+)?(?:recuperation|secours|verification|connexion)|d${AP}activation|a\\s+usage|cb|carte|wifi|secret|confidentiel|de\\s+la\\s+porte|porte`;
const RE_CODE_MOT = new RegExp(`(?<![a-z0-9_.@-])codes?(?![a-z0-9_@-])(?!\\s+(?:${CODES_PUBLICS})(?![a-z]))(?!\\s*(?:${COMPOSES})(?![a-z]))`, 'g');
const RE_CODE_MODE = /^(?:(?:par\s+|via\s+)?(?:sms|e-?mail|mail|appli(?:cation)?|telephone|microsoft|google|apple|authenticator)|personnel(?:\s+a\s+\d{1,2}\s+chiffres)?|perso|unique|temporaire|provisoire|de\s+(?:connexion|verification|confirmation)\s+par\s+(?:sms|e-?mail|mail)|a\s+\d{1,2}\s+chiffres|(?:envoye|recu)\s+par\s+(?:sms|e-?mail|mail|courrier)(?:\s+au\s+(?:0\d(?:[ .-]?\d\d){0,4}|\+33(?:[ .-]?\d){9}))?|(?:sur|par)\s+(?:e-?mail|mail|sms))$/;
/** Écran des sites (champ refusé, pas masqué) : tout ce qui suit « mot de passe / mdp / code » et n'est pas une indication de la
 *  liste fermée est refusé (« Mot de passe soleil » n'est plus enregistré en clair ; « Mot de passe Google » = connexion Google).
 *  @param {any} t */
export function secretDeSaisie(t) {
  if (contientSecret(t)) return true;
  const n = norm1(t).replace(RE_MAIL, blanc);
  for (const m of n.matchAll(RE_CODE_MOT)) {
    const reste = n.slice(Number(m.index) + m[0].length).split(/[;\n]|[.!?](?=\s|$)/)[0].replace(/[«»"“”()]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^[:=]\s*/, '');
    if (reste && !RE_CODE_MODE.test(reste) && !indication(reste) && !/^(?:sur|par)\s+(?:e-?mail|mail|sms)$/.test(reste)) return true;
  }
  return false;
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
 * Entrée d'une note de Claude : après un mot-clé fort, la valeur est masquée (••••) jusqu'à la fin de la LIGNE, titre compris, sauf
 * les indications de tête et une suite qui commence par un verbe d'action ou une date ; une valeur seule à la ligne suivante aussi ;
 * codes chiffrés et n° de carte masqués. Le reste est gardé et la réponse le dit. Un champ « refuser » (vide par défaut) garde un refus complet pour qui le demande.
 * @param {any} a @param {{ refuser?: string[] }} [o] @returns {{ erreur: string } | { a: any, masques: number, attention?: string }}
 */
export function preparerNote(a, { refuser = [] } = {}) {
  if (secretDans(refuser.map((k) => a && a[k]))) return { erreur: MESSAGE_SECRET };
  const m = masquerDans(a || {});
  if (!m.n) return { a, masques: 0 };
  return { a: m.v, masques: m.n, attention: `${m.n} passage(s) qui ressemblaient à un mot de passe, un code ou un n° de carte ont été masqués (${MASQUE}) : après « mot de passe », « mdp », « code »…, jusqu'à la fin de la ligne (sauf une suite qui commence par un verbe d'action ou une date)${secretDans(a && a.titre) ? ', titre compris' : ''} ; le reste est enregistré tel quel.` };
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

/** Numéros de téléphone masqués (« envoyé par SMS au 06 12 34 56 78 » → « au •••• ») : écran des sites, champ mode. @param {string} t */
export const masquerTelephones = (t) => String(t ?? '').replace(/(?<![\d+])(?:\+33[ .-]?[1-9]|0[1-9])(?:[ .-]?\d\d){4}(?!\d)/g, MASQUE);


// ---------- Formes de jetons et objets : sauvegarde et export complet (07/12, CON2) ----------
// Les règles de V3 ci-dessus restent telles quelles ; ce bloc s'y ajoute : formes de jetons et de clés (JWT, AIza, Bearer, champ
// secret en JSON, cryptogramme de carte…), prioritaires sur les passages de V3 quand ils se chevauchent.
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
  ['cryptogramme de carte', /(?<![a-z])(?:cvv2?|cvc|cryptogrammes?(?:\s+visuel)?)\s*[:=]?\s*(\d{3,4})(?!\d)/gi, 1],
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
/** Passages des formes de jeton et des règles de V3, réunis quand ils se chevauchent (rien n'est perdu). @param {any} t @param {boolean} [codes] faux : sans les codes chiffrés */
export function passagesTout(t, codes = true) {
  const s = String(t ?? '');
  /** @type {{ debut: number, fin: number, nom?: string }[]} */
  const out = [];
  for (const x of [...passagesFormes(s), ...passagesSecrets(s).filter((x) => codes || x.motif !== CHIFFRE)].sort((a, b) => a.debut - b.debut || b.fin - a.fin)) {
    const d = out[out.length - 1];
    if (d && x.debut < d.fin) { if (x.fin > d.fin) d.fin = x.fin; } else out.push({ ...x });
  }
  return out;
}
const TOURS = 12;
/** Comme masquerSecrets (V3), formes de jetons comprises → { texte, n }. C161 : une fois une valeur cachée, la suite de la ligne peut
 *  ressortir comme un secret (export de nuit refusé le 16/12) : on recommence tant qu'il en reste ; après 12 tours, chaque ligne
 *  où il en reste est cachée, puis tout le texte (dernier recours). La relecture (secretsRestants) ne trouve donc plus rien. n : passages du 1er tour. @param {any} t */
export function masquerTexte(t) {
  const un = unTour(t);
  let texte = un.texte;
  if (un.n) for (let i = 0; secretsRestants(texte).bloquants.length; i++) texte = i < TOURS ? unTour(texte).texte : i > TOURS ? MASQUE : texte.split('\n').map((l) => (secretsRestants(l).bloquants.length ? MASQUE : l)).join('\n');
  return { texte, n: un.n };
}
/** @param {any} t */
function unTour(t) {
  const s = String(t ?? '');
  let out = '', i = 0, n = 0;
  for (const x of passagesTout(s)) { if (x.debut < i) { i = Math.max(i, x.fin); continue; } out += s.slice(i, x.debut) + MASQUE; i = x.fin; n++; }
  return { texte: out + s.slice(i), n };
}

const POINT = '\uE000'; // signe réservé : les puces « • » d'origine ne sont jamais prises pour un masque
/** Comme masquerTexte, mais chaque signe caché devient UN signe réservé : longueur, espaces et retours à la ligne gardés, donc mêmes
 *  positions que le texte d'origine (contextes des montants, place des lignes d'un scan) ; `reduirePoints` rend ensuite « •••• ».
 *  @param {any} t @param {{ codes?: boolean }} [o] codes faux : les codes chiffrés (« Code 1AJ 45 000 » d'une déclaration) restent lisibles */
export function masquerSurPlace(t, { codes = true } = {}) {
  let s = String(t ?? '');
  for (let i = 0; i < TOURS; i++) {
    let out = '', k = 0;
    for (const x of passagesTout(s, codes)) { out += s.slice(k, x.debut) + s.slice(x.debut, x.fin).replace(/\S/g, POINT); k = x.fin; }
    out += s.slice(k);
    if (out === s) break;
    s = out;
  }
  return s;
}
/** Signes réservés de `masquerSurPlace` → « •••• ». @param {string} t */
export const reduirePoints = (t) => t.replace(/\uE000+(?: \uE000+)*/g, MASQUE);
const LIBELLE_FIN = new RegExp(`(?:${L_PASSE}|mdp|password|digicode|${L_ACCES}|codes?\\s+(?:pin|secret))\\s*[:=]?\\s*$`, 'i');
/** Nombre qui est lui-même un secret (« Mot de passe : 482913 », « PIN : 4829 ») : juste après son libellé, ou dans un passage secret
 *  fait seulement de chiffres. Les codes chiffrés des déclarations n'en sont pas. @param {string} t @returns {(debut: number, fin: number) => boolean} */
export function nombreSecret(t) {
  const l = passagesSecrets(t).filter((x) => x.motif !== CHIFFRE && /^[\d\s.,-]+$/.test(t.slice(x.debut, x.fin)));
  return (debut, fin) => LIBELLE_FIN.test(t.slice(Math.max(0, debut - 60), debut)) || l.some((x) => debut >= x.debut && fin <= x.fin);
}
const RE_ACCES = new RegExp(`((?:${L_PASSE}|${L_ACCES})\\s*:\\s*)(?!•|${L_PASSE}|${L_ACCES})(\\S+?)(?=${L_PASSE}\\s*:|\\s|$)`, 'gi');
/** Accès écrits en toutes lettres (« Code d'accès : X », « Mot de passe : X ») : la valeur seule est cachée, le reste gardé tel quel. @param {any} t */
export const masquerAcces = (t) => String(t ?? '').replace(RE_COLONNES, `$1${MASQUE}$3${MASQUE}`).replace(RE_ACCES, `$1${MASQUE}`);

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
// 16/12 (même sauvegarde refusée) : un texte qui est un JSON (liste d'échanges, fiche) est relu texte par texte (api/_export_tables.js
// relireTout) : « code\n1234 » écrit en JSON (« \\n ») n'était pas vu au masquage mais l'était à la relecture. Chaque texte du JSON
// est donc masqué à part, puis le JSON réécrit ; sans rien à masquer, le texte reste tel quel.
const estJson = (/** @type {string} */ t) => { try { const x = JSON.parse(t); return !!x && typeof x === 'object'; } catch { return false; } };
function jsonMasque(/** @type {string} */ s, /** @type {number} */ profondeur) {
  if (!/^\s*[[{]/.test(s) || profondeur > 12) return s;
  let j;
  try { j = JSON.parse(s); } catch { return s; }
  if (!j || typeof j !== 'object') return s;
  const m = masquerObjet(j, profondeur + 1);
  return JSON.stringify(m) === JSON.stringify(j) ? s : JSON.stringify(m);
}
/** sansSecrets + masquerTexte sur chaque texte (noms de champs compris). @param {any} v @param {number} [profondeur] @returns {any} */
export function masquerObjet(v, profondeur = 0) {
  if (typeof v === 'string') {
    const j = jsonMasque(v, profondeur), m = masquerTexte(j).texte;
    // relecture 16/12 : remasqué en entier, un JSON pouvait perdre sa fin (« "} » mangé) ; on garde alors le JSON masqué texte par texte
    return j !== v || /^\s*[[{]/.test(j) ? (estJson(m) || !estJson(j) ? m : j) : m;
  }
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
// C120 : formats connus qui ne sont pas des secrets : identifiant OneDrive (« 01 » + 32 signes A-Z2-7), identifiant Outlook / Graph
// (AAMk…, AQMk…, AAkA…), chaîne coupée par « _ », « - » ou « . » dont chaque morceau fait 12 signes ou moins (nom de fichier)
const RE_ONEDRIVE = /^01[A-Z2-7]{32}$/;
const RE_OUTLOOK = /^(?:AAMk|AQMk|AAkA)[A-Za-z0-9_=+/-]{96,}$/; // relecture : 100 signes au moins
// relecture : morceaux en lettres seules, dates ou nombres courts (un morceau qui mêle lettres et chiffres reste suspect)
const morceauxCourts = (/** @type {string} */ c) => /[_.-]/.test(c) && c.split(/[_.-]+/).every((x) => /^\p{L}{1,12}$/u.test(x) || /^\d{1,4}$/.test(x) || /^(?:19|20)\d{6}$/.test(x));
export function ressembleSecret(c) {
  if (RE_ONEDRIVE.test(c) || RE_OUTLOOK.test(c) || morceauxCourts(c)) return false;
  if (!/[A-Za-z]/.test(c) || !/\d/.test(c) || /[/\\@:]/.test(c) || /\.[A-Za-z][A-Za-z0-9]{1,4}$/.test(c) || /^https?:/i.test(c)) return false;
  return !/^[0-9a-f]{32,}$/i.test(c) && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(c);
}
// C120 : cvv / cvc + 3 ou 4 chiffres ne comptent pour l'alerte que si une carte est dite à 40 signes ou moins (« CVC 1250 € » =
// chauffage) ; « cryptogramme » compte toujours. Le masquage ne change pas (le passage reste masqué).
const RE_CARTE_PRES = /(?<![a-z])(?:carte|cb|visa|master\s*card|amex|american\s+express)(?![a-z])/i;
const nomMotif = (/** @type {string} */ nom) => nom.replace('champ secret en JSON', 'champ JSON sensible').replace('paramètre secret d’une adresse', 'paramètre d’adresse sensible');
/** C120 : motifs des passages masqués qui comptent comme secret PROBABLE (sauvegarde de nuit) ; [] = rien à signaler. Jamais la
 *  valeur. Une phrase de plusieurs mots sans séparateur après « mot de passe » n'y est pas. @param {any} t @returns {string[]} */
export const secretsProbables = (t) => [...new Set(passagesProbables(t).map((x) => x.motif))];
/** Mêmes passages, avec leur place ; forme : jeton ou clé (jamais relu, api/_secret_relu.js). @param {any} t @returns {{ debut: number, fin: number, motif: string, forme: boolean }[]} */
export function passagesProbables(t) {
  const s = String(t ?? '');
  /** @type {{ debut: number, fin: number, motif: string, forme: boolean }[]} */
  const out = [];
  for (const x of passagesFormes(s)) {
    const d0 = Math.max(0, x.debut - 30), mot = x.nom === 'cryptogramme de carte' ? /(?<![a-z])(?:cvv2?|cvc)\s*[:=]?\s*$/i.exec(s.slice(d0, x.debut)) : null;
    if (mot && !RE_CARTE_PRES.test(s.slice(Math.max(0, d0 + mot.index - 40), d0 + mot.index)) && !RE_CARTE_PRES.test(s.slice(x.fin, x.fin + 40))) continue;
    out.push({ debut: x.debut, fin: x.fin, motif: nomMotif(x.nom), forme: true });
  }
  for (const x of passagesSecrets(s)) if (x.probable && x.motif) out.push({ debut: x.debut, fin: x.fin, motif: x.motif, forme: false });
  return out;
}

/**
 * Relecture d'un texte exporté → { bloquants, signalements }. bloquants : passages que les règles de ce fichier masqueraient
 * encore (un seul = export refusé) ; signalements : longues chaînes qui pourraient être un secret inconnu (dites, sans bloquer).
 * formes : seulement les formes de jeton (PDF, où les mots sont codés autrement). @param {string} texte @param {{ formes?: boolean }} [o]
 */
export function secretsRestants(texte, { formes = false } = {}) {
  const s = String(texte ?? '');
  const p = formes ? passagesFormes(s) : passagesTout(s);
  const bloquants = [...new Set(p.filter((x) => s.slice(x.debut, x.fin).replace(/[•\s"'»”)}\]]/g, '') !== '').map((x) => /** @type {any} */ (x).nom || 'mot de passe ou code écrit'))];
  const signalements = [...s.matchAll(LARGE)].map((m) => m[0]).filter(ressembleSecret);
  return { bloquants, signalements };
}
