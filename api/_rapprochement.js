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
import { LMNP as CONFIG_LMNP, MOTS_UTILISATEUR } from './_config.js';
import { PriveNonLu } from './_prive.js';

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

export const finDuMois = (ym) => { const [a, m] = ym.split('-').map(Number); return `${ym}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, '0')}`; };
/** Date du paiement écrite dans le nom d'une pièce (« PAYEE 27-10-2026 » → « 2026-10-27 »), sinon null. */
export const payeDuNom = (nom) => { const m = /pay[ée]e?\s*(\d\d)[-_. ](\d\d)[-_. ](20\d\d)/i.exec(String(nom || '')); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };
// Relecture du 06/12 (V5) : UN seul lecteur de la date écrite dans un nom de papier, utilisé par le pointage LMNP
// (robots/pointage.mjs, robots/pointage_plusieurs.mjs), les notes de frais (robots/depenses.mjs) et les sociétés
// (api/_banque_societe.js › fichierBanque) : le même papier a la même date partout.
// Date n'importe où dans le nom : « aaaa-mm-jj », « aaaa_mm_jj », « aaaa.mm.jj », « aaaammjj » « aaaa mm jj » (même signe entre les trois
// parties), ou le mois seul « aaaa-mm ». Jamais un montant : « 2026-06 12,50 € » = juin entier (pas le 12) ; « 2026.12 € » = rien.
const RE_DATE = /(?<!\d)(20\d\d)([-_. ]?)(0[1-9]|1[0-2])(?:\2(0[1-9]|[12]\d|3[01])(?!\d|[,.]\d|\s*(?:€|eur\b))|(?!\d|[,.]\d|\s*(?:€|eur\b)))/i;
const lireDate = (s) => { const m = RE_DATE.exec(s); return m ? { an: m[1], mois: m[3], jour: m[4] || null } : null; };
/**
 * Date écrite dans le nom d'un papier : d'abord dans le nom du fichier, sinon dans le dossier le plus proche (« …/2026-03/facture.pdf »).
 * @param {string} nom @returns {{ date: string | null, jourConnu: boolean, paye: string | null }}
 * date : « aaaa-mm-jj » (le 15 si seul le mois est écrit) ; jourConnu : le jour est écrit ; paye : date « PAYEE jj-mm-aaaa ».
 */
export function dateDuNom(nom) {
  const parts = String(nom || '').split('/').reverse();
  let d = null;
  for (const p of parts) if ((d = lireDate(p))) break;
  return { date: d ? `${d.an}-${d.mois}-${d.jour || '15'}` : null, jourConnu: !!(d && d.jour), paye: payeDuNom(nom) };
}
/**
 * Date de référence d'une pièce d'après son nom de fichier, pour dansFenetre (dateDuNom, même lecture partout) :
 * « PAYEE jj-mm-aaaa » → la date du paiement (pas la date de la facture) ; jour écrit → ce jour ; mois seul → le mois entier
 * { du, au } ; sans date → null (l'appelant décide : le pointage LMNP garde son écart par défaut, voir robots/pointage.mjs).
 * @param {string} nom @returns {string | { du: string, au: string } | null}
 */
export function periodePiece(nom) {
  const d = dateDuNom(nom);
  if (d.paye) return d.paye;
  if (!d.date) return null;
  return d.jourConnu ? d.date : { du: `${d.date.slice(0, 7)}-01`, au: finDuMois(d.date.slice(0, 7)) };
}
/**
 * Papier qui peut couvrir plusieurs prélèvements (exception écrite de config/pointage.json › noteFournisseurs, 5e élément) :
 * contrat, échéancier ou mensualisation, reconnu par son nom ; jamais une simple facture.
 */
export const papierCouvrant = (nom) => /contrat|[ée]ch[ée]ancier|mensualis/i.test(String(nom || ''));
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
// V4 (4e relecture du 07/12) : mots de catégorie ou de paiement, jamais un nom de tiers (« Assureur du prêt » ≠ « ECHEANCE PRET »,
// « Loyer parking » ≠ « LOYER GARAGE DUPONT »). Repris de api/_banque_societe.js › MOTS_VIDES et MOTS_CATEGORIE (qui importe ce
// fichier : pas d'import en sens inverse), plus taxe, foncière, travaux, copro, échéance, charges, mois, parking, garage.
const BRUIT_CATEGORIE_FIXES = /^(carte|prlv|prelevement|europeen|sepa|virement|vers|inst|instantane|web|facture|frais|paiement|cb|achat|from|pour|sarl|sas|ste|des|les|the|com|prl|vir|gs|sg|eur|ech|pret|prets|avec|sur|paypal|france|mobile|services|service|payments|payment|europe|online|store|recu|pdf|msg|assurance|assurances|abonnement|abonnements|loyer|loyers|commande|cotisation|cotisations|echeance|echeances|mensualite|mensualites|factures|ttc|location|charges|charge|reglement|janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre|jan|janv|fev|fevr|avr|juil|aou|sep|sept|oct|nov|dec|taxe|taxes|fonciere|foncieres|travaux|copro|copropriete|mois|parking|garage|immo|immobilier|immobiliere)$/;
const BRUIT_CATEGORIE = { test: (/** @type {string} */ w) => BRUIT_CATEGORIE_FIXES.test(w) || MOTS_UTILISATEUR.has(w) }; // 07/12 (T13) : mots de l'utilisateur et de ses sociétés lus dans les réglages
// alias d'UNE même entreprise : libellé bancaire ↔ fournisseur de la facture (repris des entreprises seules de FOURNISSEURS_FCI,
// robots/depenses.mjs, qui ne peut pas être importé ici : il entrerait dans la vérification des types de api/)
/** @type {[RegExp, RegExp][]} */
const ALIAS = [[/anthropic|claude\.ai/, /anthropic|claude/i], [/openai|chatgpt/, /openai|chatgpt/i], [/microsoft|msft/, /microsoft/i], [/amzn|amazon/, /amazon/i]];
// V4 (3e relecture du 06/12) : les noms des biens ne disent rien du tiers. Les vrais noms de pièces finissent par l'entité
// (« 2026-05-10 - Castorama - 80,00 € - Arles.pdf », api/_nom_range.js) et les libellés citent la ville du magasin
// (« CASTORAMA ARLES ») : « Arles » ne fait jamais concorder deux tiers. Mots retirés : ceux des noms courts des biens
// (config/lmnp.json › biens › nomCourt : « havre », « saint », « maurice »…) et les mots collés reconnus par `reconnaitre` qui
// contiennent l'un d'eux (« saintmaurice », « lehavre »). « St Maurice » est coupé en « st » (trop court) et « maurice » (retiré).
// Les fournisseurs listés dans `reconnaitre` (Citya, Cleerz…) restent des tiers : ce sont de vrais fournisseurs.
const MOTS_BIENS = new Set((CONFIG_LMNP.biens || []).filter((b) => b.type === 'bien').flatMap((b) => plat(b.nomCourt).split(/[^a-z0-9]+/)).filter((w) => w.length >= 3));
// Lot 72i : robot sans jeu privé : le nom court du bien suffit, seuls comptent ici les mots qui le contiennent (motDeBien).
export const reDuBien = (b) => { try { return b.reconnaitre; } catch (e) { if (!(e instanceof PriveNonLu)) throw e; return new RegExp(plat(b.nomCourt).replace(/[^a-z0-9]+/g, '.?'), 'i'); } };
const RE_BIENS = (CONFIG_LMNP.biens || []).filter((b) => b.type === 'bien').map(reDuBien).filter(Boolean);
/** Mot qui nomme un bien (« arles », « courbevoie », « stmaurice »…). @param {string} w */
export const motDeBien = (w) => MOTS_BIENS.has(w) || (RE_BIENS.some((re) => re.test(w)) && [...MOTS_BIENS].some((m) => w.includes(m)));
const motsTiers = (s) => (normFournisseur(s) || '').split(' ').filter((w) => w.length >= 3 && !BRUIT_TIERS.test(w) && !BRUIT_CATEGORIE.test(plat(w)) && !motDeBien(plat(w)));
/** Le fournisseur a-t-il au moins un mot qui désigne un tiers (pas seulement des mots de catégorie ou de bien) ? */
export const aUnTiers = (fournisseur) => motsTiers(fournisseur).length > 0 || ALIAS.some(([, justif]) => justif.test(plat(fournisseur)));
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

// ---------- V5, fin (07/12/2026) : plus aucun rapprochement « approx » ----------
// Un rapprochement qui n'est pas exact n'est jamais vert : le débit reste « à justifier » avec la question à poser à Franck et le
// papier candidat (jamais « justifié » à confirmer). Règles exactes qui remplacent les anciens cas « approx » :
// - mensualités (eau, énergie, assurance, contrat payé chaque mois) : un échéancier ou un contrat LU (texte de la pièce, lireEcheancier)
//   donne le montant de chaque prélèvement ; chaque débit est rapproché de SON échéance, au centime, dans la fenêtre « prelevement »
//   de la date de l'échéance (mois entier si seul le mois est écrit) ; une échéance ne sert qu'à un débit. La facture de
//   régularisation se rapproche de son propre débit (montant au centime). Sans échéancier lu : question ;
// - échéances en cours (2/3) : la somme exacte des échéances payées est comparée au total de la pièce, le reste dû est dit ;
// - attestation d'artisan : plusieurs débits seulement si leur somme est exacte ;
// - chèque (tiers absent du relevé), papier sans date, papier sans montant, papier nommé par sa nature, ticket qui couvre un
//   montant plus petit, facture rangée chez une société sans le tiers du débit : question.

/** Débit non rapproché exactement : reste « à justifier », avec la question et le papier candidat. @param {string} texte @param {string|null} [candidat] */
export { lireEcheancier } from './_echeancier_texte.js'; // V5 fin : échéances lues dans le texte d'un échéancier ou d'un contrat
export const question = (texte, candidat) => ({ statut: 'à justifier', question: texte, ...(candidat ? { candidat } : {}) });

/**
 * Échéance d'un échéancier lu qui rapproche EXACTEMENT un débit : même montant au centime, débit dans la fenêtre « prelevement » de
 * la date de l'échéance (mois entier si seul le mois est écrit) ; une échéance déjà prise (registre, clé `cle#n`) ne sert plus.
 * Mensualité d'un contrat : débit au centime, daté entre `du` et `au` (validité du contrat), une par mois.
 * @param {{ echeances?: { date: string|null, mois: string, centimes: number }[], mensualite?: number|null, du?: string|null, au?: string|null }|null|undefined} ech
 * @param {{ date: string, montant: number }} ligne @param {string} cle clé du papier @param {ReturnType<typeof registrePieces>} registre
 * @returns {{ cle: string, date: string, centimes: number } | null}
 */
export function echeanceExacte(ech, ligne, cle, registre) {
  if (!ech) return null;
  const c = centimes(ligne.montant);
  const cands = (ech.echeances || []).map((e, n) => ({ e, k: `${cle}#${n}` }))
    .filter(({ e, k }) => e.centimes === c && !registre.pris(k) && dansFenetre('prelevement', e.date || { du: `${e.mois}-01`, au: finDuMois(e.mois) }, ligne.date))
    .sort((a, b) => ecartJours(a.e.date || { du: `${a.e.mois}-01`, au: finDuMois(a.e.mois) }, ligne.date) - ecartJours(b.e.date || { du: `${b.e.mois}-01`, au: finDuMois(b.e.mois) }, ligne.date));
  if (cands.length) { registre.prendre(cands[0].k); return { cle: cands[0].k, date: cands[0].e.date || cands[0].e.mois, centimes: c }; }
  if (ech.mensualite && ech.mensualite === c && ech.du && ech.au && ligne.date >= ech.du && ligne.date <= ech.au) {
    const k = `${cle}#${ligne.date.slice(0, 7)}`;
    if (registre.prendre(k)) return { cle: k, date: ligne.date.slice(0, 7), centimes: c };
  }
  return null;
}
