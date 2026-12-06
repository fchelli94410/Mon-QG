// Règles du rapprochement relevé ↔ pièce (06/12/2026, exigence V5 du cahier, DC19 ; docs/CAHIER-DES-CHARGES-COMPTA.md).
// UN seul module, utilisé partout où une ligne de relevé est rapprochée d'une pièce (rien en trop api/_rien_en_trop.js,
// débits des sociétés api/_banque_societe.js, pointage LMNP robots/pointage.mjs et robots/pointage_plusieurs.mjs) :
// - le montant en EUROS du relevé fait foi : une pièce en euros se rapproche AU CENTIME (centimes entiers, aucune tolérance) ;
// - une pièce en devise garde sa devise et son montant d'origine : rapprochée au taux de l'année à ±3 % (COL21,
//   config/factures.json › devises.toleranceRapprochement ; rapprocherDevise de api/_facture_controle.js) ;
// - le tiers doit correspondre (tiersConcorde : un vrai mot du fournisseur retrouvé entier dans le libellé, ou un alias connu) ;
// - fenêtre de date écrite ici par type de pièce (FENETRES) ;
// - plusieurs pièces pour une ligne, ou une pièce pour plusieurs lignes : seulement si la somme est exacte (sommeExacte) ;
// - une pièce ne justifie jamais deux lignes (registre : utiliser une 2e fois = refusé).
// Aussi : versements des plateformes LMNP ↔ registre (api/_lmnp_entrees.js), somme au centime (TOLERANCE_EUROS_CENTIMES).
// Pur, sans réseau (tests/rapprochement-strict.test.js).
import { rapprocherDevise } from './_facture_controle.js';
import { normFournisseur } from './_boite_arrivee.js';

/** Tolérance d'un rapprochement en euros : zéro centime (V5). */
export const TOLERANCE_EUROS_CENTIMES = 0;
/** Centimes entiers d'un montant en euros (« 12.3 » → 1230). */
export const centimes = (x) => Math.round(Math.abs(Number(x)) * 100);
const jour = (iso) => Date.parse(String(iso).slice(0, 10) + 'T12:00:00Z') / 864e5;

/**
 * Fenêtres de date par type de pièce, en jours : la ligne du relevé est datée au plus `avant` jours AVANT la date de la pièce
 * et au plus `apres` jours APRÈS (pièce sur un mois : du 1er jour moins `avant` au dernier jour plus `apres`).
 * - facture : payée au plus 7 jours avant sa date (carte, prépaiement) et 45 jours après (délai de paiement courant) ;
 * - loyer : quittance ou appel de loyer, réglé 10 jours avant à 35 jours après ;
 * - prelevement : facture « prélevée le », échéancier, avis de prélèvement : 3 jours avant à 35 jours après ;
 * - paye : pièce qui porte sa date de paiement (« PAYEE 27-10-2026 ») : 10 jours autour de cette date ;
 * - travaux : facture de travaux, de chantier, d'acompte ou appel de fonds (copro), payée de 100 jours avant (acompte) à 100 jours après ;
 * - groupe : plusieurs lignes pour une pièce : chaque ligne à 45 jours au plus de la pièce.
 */
export const FENETRES = Object.freeze({
  facture: Object.freeze({ avant: 7, apres: 45 }),
  loyer: Object.freeze({ avant: 10, apres: 35 }),
  prelevement: Object.freeze({ avant: 3, apres: 35 }),
  paye: Object.freeze({ avant: 10, apres: 10 }),
  travaux: Object.freeze({ avant: 100, apres: 100 }),
  groupe: Object.freeze({ avant: 45, apres: 45 })
});

/** Type de pièce (clé de FENETRES) : d'après le nom de la pièce et le libellé de la ligne. */
export function typePiece(nom, libelle = '') {
  const n = plat(nom), l = plat(libelle);
  if (/pay[ée]e?\s*\d\d[-_. ]\d\d[-_. ]20\d\d/.test(n)) return 'paye';
  if (/\bloyers?\b|quittance/.test(n)) return 'loyer';
  if (/travaux|chantier|acompte|appel de fonds|r[ée]novation|devis sign/.test(n)) return 'travaux';
  if (/pr[ée]lev|[ée]ch[ée]ancier|mensualis/.test(n) || /^(prlv|prelevement)\b/.test(l)) return 'prelevement';
  return 'facture';
}

/**
 * La date de la ligne est-elle dans la fenêtre du type de pièce ? piece = date « aaaa-mm-jj » ou { du, au } (pièce sur un mois).
 * @param {string} type @param {string | { du: string, au: string }} piece @param {string} dateLigne
 */
export function dansFenetre(type, piece, dateLigne) {
  const f = FENETRES[type];
  if (!f) throw new Error(`fenêtre inconnue : ${type}`);
  const du = typeof piece === 'string' ? piece : piece && piece.du, au = typeof piece === 'string' ? piece : piece && piece.au;
  if (!du || !au || !dateLigne) return false;
  const t = jour(dateLigne);
  return t >= jour(du) - f.avant && t <= jour(au) + f.apres;
}

const finDuMois = (ym) => { const [a, m] = ym.split('-').map(Number); return `${ym}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, '0')}`; };
/** Date du paiement écrite dans le nom d'une pièce (« PAYEE 27-10-2026 » → « 2026-10-27 »), sinon null. */
export const payeDuNom = (nom) => { const m = /pay[ée]e?\s*(\d\d)[-_. ](\d\d)[-_. ](20\d\d)/i.exec(String(nom || '')); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };
/**
 * Date de référence d'une pièce d'après son nom de fichier, pour dansFenetre (mêmes règles que api/_banque_societe.js) :
 * « PAYEE jj-mm-aaaa » → la date du paiement (pas la date de la facture) ; « aaaa-mm-jj » en tête du nom → ce jour ;
 * « aaaa-mm » seul → le mois entier { du, au } ; sans date → null (jamais rapprochée).
 * @param {string} nom @returns {string | { du: string, au: string } | null}
 */
export function periodePiece(nom) {
  const paye = payeDuNom(nom);
  if (paye) return paye;
  const m = /(?:^|\/)(20\d\d)-(\d\d)(?:-(\d\d))?/.exec(String(nom || ''));
  if (!m) return null;
  return m[3] ? `${m[1]}-${m[2]}-${m[3]}` : { du: `${m[1]}-${m[2]}-01`, au: finDuMois(`${m[1]}-${m[2]}`) };
}
/** Écart en jours entre une ligne et la période d'une pièce (0 si la ligne tombe dedans). */
export function ecartJours(piece, dateLigne) {
  const du = typeof piece === 'string' ? piece : piece.du, au = typeof piece === 'string' ? piece : piece.au, t = jour(dateLigne);
  return t < jour(du) ? jour(du) - t : t > jour(au) ? t - jour(au) : 0;
}
/**
 * Une pièce connue par son seul nom de fichier rapproche-t-elle, côté date, la ligne du relevé ? Type d'après le nom
 * (« PAYEE » → fenêtre « paye » autour de la date du paiement), ou `type` imposé (reçu PayPal : « paye »).
 * @param {string} nom @param {string} libelle @param {string} dateLigne @param {string} [type]
 */
export function nomDansFenetre(nom, libelle, dateLigne, type) {
  const p = periodePiece(nom);
  return !!p && dansFenetre(payeDuNom(nom) ? 'paye' : type || typePiece(nom, libelle), p, dateLigne);
}

/**
 * Le montant de la ligne (euros du relevé) rapproche-t-il la pièce ? Euros : au centime. Devise : ±3 % au taux de l'année (COL21).
 * @param {{ euros?: number|null, centimes?: number|null, devise?: { montant: number, devise: string, annee?: any, taux?: number|null } | null }} piece
 * @param {number} ligneEuros
 */
export function montantRapproche(piece, ligneEuros) {
  if (piece && piece.devise && piece.devise.devise && piece.devise.devise !== 'EUR') {
    const r = rapprocherDevise(piece.devise, ligneEuros);
    return { ok: r.ok, devise: true, ecart: r.ecart, attendu: r.attendu, ...(r.raison ? { raison: r.raison } : {}) };
  }
  const c = piece && piece.centimes != null ? Math.round(Number(piece.centimes)) : piece && piece.euros != null ? centimes(piece.euros) : null;
  if (c === null || !Number.isFinite(c) || c <= 0) return { ok: false, raison: 'montant de la pièce manquant' };
  const e = centimes(ligneEuros);
  return { ok: Math.abs(e - c) <= TOLERANCE_EUROS_CENTIMES, ecart: (e - c) / 100 };
}

/** Somme exacte en centimes entiers (plusieurs pièces pour une ligne, ou plusieurs lignes pour une pièce). */
export function sommeExacte(montantsEuros, cibleEuros) {
  const xs = (montantsEuros || []).map(centimes);
  return xs.length > 0 && xs.every((x) => x > 0) && xs.reduce((t, x) => t + x, 0) === centimes(cibleEuros);
}
/** Même règle, montants déjà en centimes entiers. */
export const sommeExacteCentimes = (cs, cible) => cs.length > 0 && cs.every((x) => Number.isInteger(x) && x > 0) && cs.reduce((t, x) => t + x, 0) === cible;

const plat = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
// mots qui ne disent rien du tiers (forme juridique, moyen de paiement, banque)
// et mots génériques qui ne désignent personne seuls (« Orange Mobile » ≠ « FREE MOBILE », « Veolia Eau » ≠ « EAU DE PARIS »)
const BRUIT_TIERS = /^(sas|sasu|sarl|eurl|sa|sca|ltd|llc|inc|gmbh|bv|pty|plc|the|les|des|and|de|du|la|le|et|france|europe|european|international|services?|company|limited|paypal|prlv|sepa|carte|cb|vir|virement|facture|payment|payments|www|com|net|fr|mobile|mobiles|eau|eaux|societe|generale|general|assurances?|group|groupe|invest|investissement|telecom|energie|energy|banque|bank|credit|paris|holding|solutions?|hotel|hotels|restaurant|resto|pharmacie|mairie|cabinet|syndic|agence|taxi|parking|garage|boulangerie|cafe|bar|brasserie|centre|clinique|laboratoire|eats|digital|online|store|shop|market|gestion|conseil|immobilier|distribution|systems?|technologies|software|cloud|pro)$/;
// alias d'UNE même entreprise : libellé bancaire ↔ fournisseur de la facture (repris des entreprises seules de FOURNISSEURS_FCI,
// robots/depenses.mjs, qui ne peut pas être importé ici : il entrerait dans la vérification des types de api/)
/** @type {[RegExp, RegExp][]} */
const ALIAS = [[/anthropic|claude\.ai/, /anthropic|claude/i], [/openai|chatgpt/, /openai|chatgpt/i], [/microsoft|msft/, /microsoft/i], [/amzn|amazon/, /amazon/i]];
const motsTiers = (s) => (normFournisseur(s) || '').split(' ').filter((w) => w.length >= 3 && !BRUIT_TIERS.test(w));
/** Le tiers de la ligne (libellé bancaire ou nom PayPal) est-il le fournisseur de la pièce (V5 : tiers concordant) ?
 *  Un mot significatif du fournisseur (ni forme juridique ni mot générique) retrouvé ENTIER dans le libellé, ou un alias connu
 *  (ALIAS : libellé « CLAUDE.AI » ↔ fournisseur « Anthropic »). */
export function tiersConcorde(fournisseur, libelle) {
  if (!normFournisseur(fournisseur)) return false;
  const lib = plat(libelle);
  if (ALIAS.some(([re, justif]) => re.test(lib) && justif.test(plat(fournisseur)))) return true;
  const a = motsTiers(fournisseur);
  if (!a.length) return false;
  const mots = new Set(lib.split(/[^a-z0-9]+/)); // « BOLT.EU/O » → bolt, eu, o
  // service distinct d'une même marque (« UBER EATS » = repas, pas la course Uber) : il doit être dans le nom du fournisseur
  if (['eats'].some((m) => mots.has(m) && !a.includes(m) && !plat(fournisseur).includes(m))) return false;
  return a.some((w) => mots.has(w));
}
/** Tiers d'une pièce connue par son seul nom de fichier (dossier, date, montants, chiffres et extension retirés). */
export const tiersDuNom = (nom) => String(String(nom || '').split('/').pop() || '').replace(/\.\w{2,4}$/, '')
  .replace(/(?<![\d,.-])(\d{1,3}(?:[  .]\d{3})*|\d+)(?:[,.]\d{2})?\s*(?:€|eur\b)/gi, ' ').replace(/\d+/g, ' ');

/**
 * Registre des pièces déjà utilisées : une pièce ne justifie jamais deux lignes (un groupe à somme exacte compte pour un seul
 * rapprochement). prendre(cle) rend false si la pièce sert déjà.
 * @param {Iterable<string>} [deja]
 */
export function registrePieces(deja = []) {
  const pris = new Set(deja);
  return { pris: (cle) => pris.has(cle), prendre: (cle) => (pris.has(cle) ? false : (pris.add(cle), true)), taille: () => pris.size };
}

/**
 * Verdict complet d'un rapprochement ligne ↔ pièce, toutes les règles V5 à la fois.
 * @param {{ cle: string, date: string | { du: string, au: string }, fournisseur?: string|null, nom?: string, type?: string,
 *   euros?: number|null, centimes?: number|null, devise?: any }} piece
 * @param {{ date: string, montant: number, libelle: string }} ligne
 * @param {ReturnType<typeof registrePieces>} [registre]
 * @returns {{ ok: boolean, raisons: string[] }}
 */
export function verifierRapprochement(piece, ligne, registre) {
  const raisons = [];
  const type = piece.type || typePiece(piece.nom || '', ligne.libelle);
  const m = montantRapproche(piece, ligne.montant);
  if (!m.ok) raisons.push(m.raison || ('devise' in m && m.devise ? 'montant hors des 3 % (devise)' : 'montant différent (au centime)'));
  if (!dansFenetre(type, piece.date, ligne.date)) raisons.push(`date hors de la fenêtre « ${type} »`);
  const tiers = piece.fournisseur || tiersDuNom(piece.nom);
  if (!tiersConcorde(tiers, ligne.libelle)) raisons.push('tiers différent');
  if (registre && registre.pris(piece.cle)) raisons.push('pièce déjà utilisée pour une autre ligne');
  return { ok: raisons.length === 0, raisons };
}
