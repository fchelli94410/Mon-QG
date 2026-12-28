// Lot fait-lu-1 (22/12/2026, docs/lancements/LOT-fait-lu-1.json) : contrôle d'une lecture d'agent AVANT de la ranger comme
// « fait enregistré » (compta/faits/fait-enregistre.js). Fonctions pures, sans réseau, une seule règle pour toutes les entités.
// Le programme ne cherche aucune valeur dans la mise en page du document (deux versions refusées pour cela) : le lecteur recopie la
// phrase et, dedans, la valeur telle qu'imprimée (« imprime ») ; le programme la convertit et exige l'égalité avec la valeur
// déclarée. Doute = refus nommant le champ, jamais une valeur devinée.
// LIMITES ÉCRITES :
//  - l'indépendance des deux lecteurs n'est pas prouvée ; la page dite n'est pas contrôlée ;
//  - colonne : une phrase à plusieurs montants est marquée plusieurs_montants ; seul le recoupement avec les cases lues
//    (verifierIdentiteBilanN1) dit si la bonne année a été prise ;
//  - un mot qui change le sens (« projet ») laissé hors de la phrase recopiée n'est pas vu ;
//  - texte du fichier absent en base (scan) : texte_verifie = false ; un tel fait ne sert à aucun calcul sans recoupement.
import { normaliserNom } from './fait-enregistre.js';

const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const TIRETS = '\\-\\u2010-\\u2015\\u2212';
const ESPACE = ' \\u00a0\\u202f\\u2009';
const MODES = /** @type {Record<string, RegExp>} */ ({ cheque: /\bcheque\b/, virement: /\bvirement\b/, especes: /\bespeces\b/, carte: /\bcarte\b/, prelevement: /\bprelevement\b/ });
const PHRASE_MAX = 400;
const sansIncise = (/** @type {string} */ s) => s.replace(/,[^,.;:]*,/g, ' '); // « n'a pas, à la majorité requise, approuvé » → « n'a pas approuvé »
// phrase affirmative qui porte sur les comptes, et sur rien d'autre (« approuve les conventions » n'en est pas une)
const APPROUVE = /\bapprouve(nt)?( (les|le|l|dans|leur|ensemble|integralite|sans|aucune|reserve|a|unanimite|expressement|bilan|inventaire|et|etats|financiers|operations|rapport|de|du|des|gestion)){0,10} comptes\b|\bcomptes( annuels| sociaux)?( de l exercice( clos( le [a-z0-9 ]{6,20})?)?)? sont (expressement )?approuves\b/;
const PAS_APPROUVE = /\bn approuve|\b(pas|non|jamais) (ete )?approuve|\b(non|pas|ni) adopte|repouss|rejet|refus|projet|ordre du jour|\bsi\b|\bpropose(nt|r)?\b|demand|invit|souhait|\bavant que\b/;

/** @typedef {{ genre: 'montant' | 'date' | 'nom' | 'siren' | 'decision' | 'mode' | 'articles' | 'signature' | 'nombre' | 'attribution' | 'page' | 'constat', mot?: RegExp, sauf?: RegExp, avant?: RegExp, signe?: boolean, entite?: boolean, phraseEntite?: boolean }} Regle */
// lot chelsy-qp-ag : attribution du résultat aux associés liée à SON vote (phrases contiguës citées ensemble) ; jamais un projet ou un rejet
const ATTRIBUE = /\battribu[a-z]*\b.*\bassocies\b|\bassocies\b.*\battribu[a-z]*\b|\bcomptes courants des associes\b/;
const ADOPTEE = /\bresolution est adoptee\b/;
const PAS_ATTRIBUE = /\bn est pas adoptee\b|\b(non|pas|ni) adopte|rejet|repouss|refus|projet|\bpropos|report a nouveau|\breserves?\b|\bsi\b|\?/;
// lot chelsy-qp-ag2 (MOYEN 1 de la relecture chelsy-qp-ag) : toute négation, ajournement ou rémunération refusé ; « différentes » n'est pas un refus
const NEGATION_ATTRIBUTION = /\b(ne|n|pas|plus|aucune?|jamais|nul(le)?)\b|ajourn|\bdiffere(e|es|s)?\b|sursis|ulterieure?(ment)?\b|\breport|remuner|suspend|annul|\brenvo|renonc|\battente\b|nouvelle decision/;
// placement des sommes attribuées exigé (portées, inscrites, affectées, créditées, versées, distribuées)
const PLACEMENT_ATTRIBUTION = /\b(port|inscri|affect|credit|vers|distribu)/;
const EXERCICE = /\bexercice\b|\bclos\b|\barretes?\b|\bperiode\b|\bdu\b.*\bau\b/;
/** champs permis par sorte ; mot = mot attendu dans la phrase, sauf = mot qui désigne une autre ligne (texte normalisé) @type {Map<string, Record<string, Regle>>} */
export const CHAMPS_PERMIS = new Map(Object.entries(/** @type {Record<string, Record<string, Regle>>} */ ({
  plaquette: {
    denomination: { genre: 'nom', entite: true }, siren: { genre: 'siren' },
    du: { genre: 'date', mot: EXERCICE }, au: { genre: 'date', mot: EXERCICE },
    resultat_net: { genre: 'montant', signe: true, mot: /\bresultat\b|\bbenefice\b|\bperte\b|\bdeficit\b/, sauf: /exploitation|avant impot|fiscal|financier|exceptionnel|courant|\bbrut\b|precedent|chiffre d affaires/ },
    total_actif_net: { genre: 'montant', mot: /\btotal\b.*\b(actif|general|bilan)\b/, sauf: /\bpassif\b|circulant|immobilise|\bbrut\b/ },
    total_passif: { genre: 'montant', mot: /\btotal\b.*\b(passif|general|bilan)\b/, sauf: /\bactif\b|capitaux propres|dettes/ },
  },
  'pv-approbation': {
    denomination: { genre: 'nom', entite: true }, siren: { genre: 'siren' },
    exercice_du: { genre: 'date', mot: EXERCICE }, exercice_au: { genre: 'date', mot: EXERCICE },
    resultat_net: { genre: 'montant', signe: true, mot: /\bresultat\b|\bbenefice\b|\bperte\b|\bdeficit\b/, sauf: /exploitation|avant impot|fiscal|financier|exceptionnel|courant|\bbrut\b|precedent|chiffre d affaires/, avant: /report a nouveau|reserve/ },
    date_decision: { genre: 'date', mot: /\bdecisions?\b|\bassemblee\b|\bseance\b|\bproces\b|\breunis?e?s?\b/, sauf: /convo|\bexercice\b|\bclos\b/ },
    decision: { genre: 'decision' },
  },
  // lot chelsy-qp-ag : PV de l'AG d'une SCI dont l'entité est associée ; denomination = la SCI (jamais l'entité) ; la ligne de
  // l'entité (parts, quote-part) doit nommer l'entité dans la phrase citée
  'pv-sci': {
    denomination: { genre: 'nom' }, siren: { genre: 'siren' },
    exercice_du: { genre: 'date', mot: EXERCICE }, exercice_au: { genre: 'date', mot: EXERCICE },
    resultat_net: { genre: 'montant', signe: true, mot: /\bresultat\b|\bbenefice\b|\bperte\b|\bdeficit\b/, sauf: /exploitation|avant impot|fiscal|financier|exceptionnel|courant|\bbrut\b|precedent|chiffre d affaires/, avant: /report a nouveau|reserve/ },
    date_decision: { genre: 'date', mot: /\bdecisions?\b|\bassemblee\b|\bseance\b|\bproces\b|\breunis?e?s?\b/, sauf: /convo|\bexercice\b|\bclos\b|presence/ },
    decision: { genre: 'decision' },
    associe: { genre: 'nom', entite: true, mot: /\bparts?\b/ },
    parts: { genre: 'nombre', mot: /\bparts?\b/, phraseEntite: true },
    quote_part: { genre: 'montant', signe: true, mot: /\bparts?\b/, phraseEntite: true },
    attribution: { genre: 'attribution' },
  },
  // lot constat-pages-1 : pages vues à l'œil « rien à lire » ; constat sans citation (seule valeur 'rien-a-lire')
  'pages-vues': { pages: { genre: 'page' }, constat: { genre: 'constat' } },
  'recu-don': {
    organisme: { genre: 'nom' }, donateur: { genre: 'nom', entite: true },
    montant: { genre: 'montant', mot: /\bsomme\b|\bmontant\b|\beuros?\b|\beur\b|€/ }, date_versement: { genre: 'date', mot: /\bversement\b|\bdon\b/, sauf: /signature/ },
    mode: { genre: 'mode' }, articles: { genre: 'articles' }, signe: { genre: 'signature' },
  },
})));

/** Montant imprimé à la française → centimes signés ; null si un doute (point de milliers, k€, groupe de chiffres incomplet). @param {any} t @returns {number | null} */
export function montantImprime(t) {
  const m = new RegExp(`^(\\(|[${TIRETS}])?[${ESPACE}]?(\\d{1,3}(?:[${ESPACE}]\\d{3})+|\\d+)(?:,(\\d{2}))?[${ESPACE}]?(\\))?$`).exec(typeof t === 'string' ? t.trim().replace(/[\s]*(€|eur|euros?)$/i, '') : '');
  if (!m || (m[1] === '(') !== (m[4] === ')')) return null;
  const c = Number(m[2].replace(/\D/g, '')) * 100 + Number(m[3] || 0);
  return Number.isSafeInteger(c) ? (m[1] && c ? -c : c) : null;
}

/** Date imprimée JJ/MM/AAAA ou « 23 juin 2025 », « 1er janvier 2024 », « premier juin 2025 » → AAAA-MM-JJ ; null sinon (jamais devinée). @param {any} t @returns {string | null} */
export function dateImprimee(t) {
  const s = (typeof t === 'string' ? t : '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[\s\u00a0\u202f]+/g, ' ').trim();
  const n = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/.exec(s), l = /^(\d{1,2}|1 ?er) ([a-z]+) (\d{4})$/.exec(s.replace(/^premier /, '1er '));
  const [j, mo, a] = n ? [Number(n[1]), Number(n[2]), n[3]] : l ? [parseInt(l[1], 10), MOIS.indexOf(l[2]) + 1, l[3]] : [0, 0, ''];
  if (!j || !mo) return null;
  const iso = `${a}-${String(mo).padStart(2, '0')}-${String(j).padStart(2, '0')}`, d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null;
}

/** « imprime » est un nombre ou une date ENTIER de la phrase, à toutes ses places : aucun chiffre collé, aucun signe ni parenthèse laissé dehors. @param {string} phrase @param {string} imprime @param {boolean} montant @returns {string | null} raison du refus */
function bornes(phrase, imprime, montant) {
  if (!imprime || !phrase.includes(imprime)) return 'valeur imprimée absente de la phrase citée';
  for (let i = phrase.indexOf(imprime); i >= 0; i = phrase.indexOf(imprime, i + 1)) {
    const av = phrase.slice(0, i), ap = phrase.slice(i + imprime.length);
    if (new RegExp(`\\d[${ESPACE}.,/]?$`).test(av) || new RegExp(`^[${ESPACE}.,/]?\\d`).test(ap)) return 'valeur imprimée qui n\'est qu\'un morceau d\'un nombre (séparer deux colonnes par « | »)';
    if (!montant) continue;
    // la parenthèse fermante seule est un signe seulement si le nombre commence la phrase : « (bénéfice de 12) » n'en est pas un
    if (new RegExp(`[${TIRETS}(<][\\s|]*$`).test(av) || new RegExp(`^[\\s|]*[${TIRETS}>]`).test(ap) || (!av.trim() && /^[\s|]*\)/.test(ap))) return 'signe ou parenthèse laissé hors de la valeur imprimée';
    if (/(n\s?[°º]|\bno\.?|num[ée]ro|\bart(\.|icles?))\s*$/i.test(av)) return 'numéro, pas un montant';
    if (new RegExp(`^[${ESPACE}]*(%|k\\b|k€|m€|milliers|millions)`, 'i').test(ap)) return 'montant en milliers, en millions ou en pourcentage';
  }
  return null;
}

/** Lot constat-pages-1 : phrase d'une page « rien à lire » sans montant ni chiffre (hors « page N », « N/M », « N de M », « N sur M »). @param {string} phrase */
export function phraseSansMontant(phrase) {
  const t = phrase.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[\u00a0\u202f\u2009]/g, ' ');
  if (/€|\$|\d,\d{2}\b|\b(eur|euros?|montant|total|ttc|ht|prix|somme|solde)\b/.test(t)) return false;
  const reste = t.replace(/\bpages? ?\d{1,4}( ?(\/|de|sur) ?\d{1,4})?\b/g, ' ').replace(/\b\d{1,4} ?(\/|de|sur) ?\d{1,4}\b/g, ' ');
  return !/\d/.test(reste);
}

/** Une citation contre la valeur déclarée. @param {Regle} r @param {any} v @param {any} c @param {string} entite @returns {string | null} raison du refus */
function erreurCitation(r, v, c, entite) {
  if (typeof c.phrase !== 'string' || !c.phrase.trim() || c.phrase.length > PHRASE_MAX) return `phrase absente ou trop longue (${PHRASE_MAX} caractères au plus)`;
  if (!Number.isInteger(c.page) || c.page < 1) return 'page de la phrase absente';
  const p = normaliserNom(c.phrase), imprime = typeof c.imprime === 'string' ? c.imprime.trim() : '';
  if (r.mot && !r.mot.test(p)) return 'la phrase citée ne nomme pas cette valeur';
  if (r.phraseEntite && (!normaliserNom(entite) || !` ${p} `.includes(` ${normaliserNom(entite)} `))) return 'la phrase citée ne nomme pas l\'entité (ligne d\'un autre associé ?)';
  if (r.sauf && r.sauf.test(p)) return 'la phrase citée parle d\'une autre valeur';
  if (r.genre === 'page') return !Array.isArray(v) || !v.includes(c.page) ? 'citation d\'une page hors de la liste' : phraseSansMontant(c.phrase) ? null : 'montant ou chiffre dans la phrase d\'une page dite « rien à lire »';
  if (r.genre === 'montant') {
    if (r.avant && r.avant.test(normaliserNom(c.phrase.slice(0, Math.max(0, c.phrase.indexOf(imprime)))))) return 'la phrase citée parle d\'une autre valeur';
    const b = bornes(c.phrase, imprime, true);
    if (b) return b;
    if (/\bmilliers\b|\bmillions\b|\bk ?€/.test(p)) return 'montant en milliers, en millions ou en pourcentage';
    const m = montantImprime(imprime);
    if (m === null) return 'montant imprimé illisible';
    if (!r.signe) return m < 0 ? 'montant négatif inattendu' : m === v ? null : 'valeur déclarée ≠ valeur imprimée';
    const gain = /\bbenefices?\b|\bbeneficiaire\b/.test(p), perte = /\bpertes?\b|\bdeficits?\b|\bdeficitaire\b|\bnegatif\b|\bnegative\b/.test(p);
    if (/\bmoins\b/.test(p) && m >= 0) return 'signe ambigu (« moins ») : citer une phrase qui donne le sens';
    if (gain && perte && m >= 0) return 'signe ambigu (« bénéfice ou perte ») : citer une phrase qui donne le sens';
    if (gain && !perte && m < 0) return 'signe contradictoire (« bénéfice » et montant négatif)';
    return (perte && m > 0 ? -m : m) === v ? null : 'valeur déclarée ≠ valeur imprimée';
  }
  if (r.genre === 'date') {
    const b = bornes(c.phrase, imprime, false);
    if (b) return b;
    const d = dateImprimee(imprime);
    return d === null ? 'date imprimée illisible (JJ/MM/AAAA ou « 23 juin 2025 »)' : d === v ? null : 'valeur déclarée ≠ valeur imprimée';
  }
  if (r.genre === 'nom') {
    const n = normaliserNom(v);
    if (!n || !` ${p} `.includes(` ${n} `)) return 'nom déclaré absent de la phrase citée';
    return r.entite && !` ${n} `.includes(` ${normaliserNom(entite)} `) ? 'nom imprimé ≠ entité demandée' : null;
  }
  if (r.genre === 'siren') {
    const s = String(v ?? '').replace(/\s/g, ''), b = bornes(c.phrase, imprime, false);
    return !/^\d{9}$/.test(s) ? 'SIREN illisible (9 chiffres)' : b || (imprime.replace(/\s/g, '') === s ? null : 'valeur déclarée ≠ valeur imprimée');
  }
  if (r.genre === 'decision') return v === 'approuve' && !c.phrase.includes('?') && [p, normaliserNom(sansIncise(c.phrase))].some((x) => APPROUVE.test(x)) && ![p, normaliserNom(sansIncise(c.phrase))].some((x) => PAS_APPROUVE.test(x)) ? null : 'approbation des comptes non affirmée par la phrase citée';
  if (r.genre === 'nombre') { // lot chelsy-qp-ag : entier imprimé sans séparateur
    const b = bornes(c.phrase, imprime, false);
    if (b) return b;
    return !/^\d{1,9}$/.test(imprime) ? 'nombre imprimé illisible' : Number(imprime) === v ? null : 'valeur déclarée ≠ valeur imprimée';
  }
  if (r.genre === 'attribution') return v === 'associes' && ATTRIBUE.test(p) && ADOPTEE.test(p) && PLACEMENT_ATTRIBUTION.test(p) && !PAS_ATTRIBUE.test(p) && !NEGATION_ATTRIBUTION.test(p) && !c.phrase.includes('?') ? null : 'attribution aux associés adoptée non affirmée par la phrase citée (attribution, placement des sommes et « résolution est adoptée » dans la même citation, sans négation, rejet, ajournement ni projet)';
  if (r.genre === 'mode') {
    const lus = Object.keys(MODES).filter((k) => MODES[k].test(p)); // plusieurs modes imprimés (cases à cocher) : lequel est coché ne se lit pas dans le texte
    return lus.length === 1 && lus[0] === v ? null : 'mode de versement non lu, ou plusieurs modes, dans la phrase citée';
  }
  if (r.genre === 'articles') return Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'string' && /^\d{1,4}( bis| ter)?$/.test(x) && new RegExp(`(^|\\D)${x}(?! bis| ter|\\d)`).test(p)) ? null : 'article non lu dans la phrase citée';
  return v === true && /\bsignee?s?\b|\b(signature|cachet|tampon|paraphe)s?\b.*\b(vue?s?|presente?s?|apposee?s?|manuscrite?s?)\b/.test(p) && !/\bnon\b|\bpas\b|\bsans\b|\baucune?\b|absen|manqu/.test(p) ? null : 'signature : vrai seulement, avec ce qui est vu';
}

/** Deux nombres voisins qui ne peuvent pas en former un seul : centimes avant, plus de trois chiffres avant, ou groupe suivant qui n'a pas trois chiffres. @param {string} av @param {string} ap */
const separes = (av, ap) => /,\d{2}$/.test(av) || /\d{4}$/.test(av) || !/^\d{3}(?!\d)/.test(ap);

/** Phrase retrouvée dans le texte rangé : casse et accents ignorés, blancs libres entre les mots ; entre deux chiffres, un seul blanc au plus ; « | » entre deux chiffres = deux colonnes, donc séparées par un seul blanc (texte de PDF) si les deux nombres ne peuvent pas en faire un seul (« 60 000 | 10 000 »), sinon deux blancs ou une ligne. large : un seul blanc accepté même alors (« 12 345 | 987 » : colonnes douteuses, voir colonnesSures). montant : le signe laissé dehors est refusé. @param {string} phrase @param {string} texte @param {boolean} [montant] @param {boolean} [large] */
export function phraseDansTexte(phrase, texte, montant = false, large = false) {
  const net = (/** @type {string} */ s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[\u2018\u2019\u02bc]/g, "'").replace(/[\u00a0\u202f\u2009]/g, ' ').replace(/[\u2010-\u2015\u2212]/g, '-');
  const t = net(texte), car = [...net(phrase).replace(/\s+/g, ' ').replace(/ ?\| ?/g, '|').trim()];
  let re = '', avant = '';
  for (let i = 0; i < car.length; i++) {
    const c = car[i];
    if (c === ' ') continue;
    if (c === '|') { re += /\d/.test(avant) && /\d/.test(car[i + 1] || '') ? (large || separes(car.slice(0, i).join(''), car.slice(i + 1).join('')) ? '\\s+' : '(?:\\s{2,}|[\\n\\t])') : '\\s*'; avant = ''; continue; }
    if (avant) re += /\d/.test(avant) && /\d/.test(c) ? (car[i - 1] === ' ' ? ' ' : '') : '\\s*';
    re += c.replace(/[.*+?^${}()[\]\\/]/g, '\\$&'); avant = c;
  }
  if (!re) return false;
  const debut = /^\d/.test(car[0]) ? `(?<![\\d.,${montant ? '\\-(<' : ''}] ?)` : '', fin = /\d/.test(car[car.length - 1]) ? `(?! ?\\d|[.,]\\d${montant ? '|[^\\S\\n]{0,6}-(?! ?[a-z])| ?>' : ''})` : '';
  return new RegExp(debut + re + fin).test(t);
}

/**
 * Une lecture d'agent contre ses phrases citées, et contre le texte rangé du fichier s'il existe.
 * @param {any} l lecture (forme de fait-enregistre.js ; citations : { champ, page, phrase, imprime }) @param {string | null} texte
 * @returns {string[]} raisons du refus (vide = contrôlée)
 */
export function controlerLectureCitee(l, texte) {
  const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
  if (!objet(l) || !objet(l.valeurs)) return ['lecture illisible (objet attendu)'];
  const permis = CHAMPS_PERMIS.get(l.sorte);
  if (!permis) return ['sorte inconnue'];
  const e = /** @type {string[]} */ ([]), citations = Array.isArray(l.citations) ? l.citations : [];
  if (citations.some((/** @type {any} */ c) => !objet(c) || typeof c.champ !== 'string' || !Object.hasOwn(l.valeurs, c.champ))) e.push('citation illisible ou sans valeur déclarée');
  for (const [k, v] of Object.entries(l.valeurs)) {
    if (!Object.hasOwn(permis, k)) { e.push(`champ « ${k} » non prévu pour cette sorte`); continue; }
    if (permis[k].genre === 'constat') { if (v !== 'rien-a-lire') e.push('constat autre que « rien-a-lire »'); continue; } // lot constat-pages-1 : sans citation
    const miennes = citations.filter((/** @type {any} */ c) => objet(c) && c.champ === k);
    if (!miennes.length) e.push(`valeur « ${k} » sans phrase citée`);
    for (const c of miennes) {
      const r = erreurCitation(permis[k], v, c, String(l.entite ?? ''));
      if (r) e.push(`« ${k} » : ${r}`);
      else if (texte !== null && permis[k].genre !== 'signature' && permis[k].genre !== 'page' && !phraseDansTexte(c.phrase, texte, permis[k].genre === 'montant', true)) e.push(`« ${k} » : phrase citée absente du texte du fichier`);
    }
  }
  if (l.sorte === 'pages-vues') { // lot constat-pages-1 : une citation par page, chaque page citée ; pas d'année imprimée
    const pages = Array.isArray(l.valeurs.pages) ? l.valeurs.pages : [], vues = citations.filter((/** @type {any} */ c) => objet(c) && c.champ === 'pages').map((/** @type {any} */ c) => c.page);
    for (const n of pages) { const k = vues.filter((/** @type {any} */ x) => x === n).length; if (k === 0) e.push(`page ${n} sans phrase citée`); else if (k > 1) e.push(`page ${n} citée deux fois`); }
    return e;
  }
  // exercice de la clé = année des dates lues ; bilan équilibré
  const an = l.valeurs[l.sorte === 'plaquette' ? 'au' : l.sorte === 'recu-don' ? 'date_versement' : 'exercice_au'];
  if (String(an ?? '').slice(0, 4) !== String(l.exercice)) e.push('exercice demandé ≠ année imprimée');
  if (l.sorte === 'plaquette' && l.valeurs.total_actif_net !== l.valeurs.total_passif) e.push('total actif net ≠ total passif');
  for (const k of ['reste_a_prouver', 'limite']) if (l[k] !== undefined && l[k] !== null && (typeof l[k] !== 'string' || l[k].length > 1000)) e.push(`« ${k} » : texte de 1000 caractères au plus`);
  return e;
}

/** toutes les phrases retrouvées avec des colonnes sûres (sinon le fait est « texte non vérifié ») @param {any} l @param {string} texte */
export const colonnesSures = (l, texte) => l.citations.every((/** @type {any} */ c) => CHAMPS_PERMIS.get(l.sorte)?.[c.champ]?.genre === 'signature' || phraseDansTexte(c.phrase, texte, CHAMPS_PERMIS.get(l.sorte)?.[c.champ]?.genre === 'montant'));

/** phrase où plusieurs montants sont imprimés : la colonne choisie reste à recouper @param {any[]} citations */
export const marquerColonnes = (citations) => citations.map((c) => {
  const n = (String(c.phrase).match(/\d{1,3}(?:[ \u00a0\u202f\u2009]\d{3})+(?:,\d{2})?|\d+(?:,\d{2})?/g) || []).length;
  return { champ: c.champ, page: c.page, phrase: c.phrase, ...(typeof c.imprime === 'string' ? { imprime: c.imprime.trim() } : {}), ...(n > 1 && montantImprime(c.imprime) !== null ? { plusieurs_montants: true } : {}) };
});
