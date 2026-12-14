// D136 (14/12/2026, lot R2, REG6-REG7) : ce que l'écran Réglages LIT sur les sources, au moment de l'ouverture (côté serveur).
// REG6 : IBAN et 4 derniers chiffres des cartes lus sur le dernier relevé PDF de chaque compte (ou de chaque sous-compte), dans le
// dossier des relevés déjà connu des réglages (api/_compta_reglages.js › registre). Méthode (la plus fiable, puis la plus rapide,
// puis la moins chère) : texte du PDF par le lecteur déjà utilisé partout (api/_compta.js › texteDe, unpdf, gratuit, mis en cache),
// 3 lectures à la fois, 15 s au plus ; aucun robot, aucun workflow, aucune API payante. Rien n'est écrit nulle part : les valeurs
// vont seulement dans la réponse de l'écran (connexion exigée). Le dépôt est public : jamais d'IBAN ni de numéro de carte ici, dans
// les tests (données fictives) ni dans les journaux (aucun console.log).
// Règles (rien deviné) : un IBAN n'est gardé que s'il suit le mot « IBAN », que sa clé est juste (api/_formats.js) et qu'il est seul
// de tout le relevé ; une carte seulement écrite masquée après un mot de carte (« CARTE X1234 », « CB ****1234 », « Visa •••• 1234 ») ; jamais une
// valeur prise sur le relevé d'un autre compte. REG7 : dernier passage d'un site du robot du PC (qg_etat « sites:releves »).
import { FORMATS } from './_formats.js';
import { PAS_COMPTE_DEPENSES } from './_lmnp.js';
import { siteParAdresse } from './_sites.js';

const LONGUEURS = { FR: 27, MC: 27, DE: 22, BE: 16, ES: 24, IT: 27, LU: 20, NL: 18, PT: 25, CH: 21, GB: 22, IE: 22, AT: 20, LT: 20 };
const plat = (/** @type {any} */ t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Valeur juste d'un IBAN collé (le texte du PDF colle parfois le mot suivant, « … 606 BIC ») : longueur du pays si connue,
 * sinon la plus longue valeur dont la clé est juste. @param {string} brut @returns {string|null} */
function ibanJuste(brut) {
  const c = String(brut).replace(/\s/g, '').toUpperCase();
  const lg = /** @type {any} */ (LONGUEURS)[c.slice(0, 2)];
  const essais = lg ? [c.slice(0, lg)] : Array.from({ length: Math.max(0, c.length - 14) }, (_, i) => c.slice(0, c.length - i));
  return essais.find((x) => FORMATS.iban(x) === null) || null;
}
const MOTIF_IBAN = /([A-Z]{2}\d{2}(?: ?[A-Z0-9]{1,4}){2,9})/g;
/** Majuscules ASCII seulement : même longueur que le texte d'origine, donc mêmes positions (relecture D160). @param {string} t */
const majAscii = (t) => String(t).replace(/[a-z]/g, (c) => c.toUpperCase());
/** D163 (14/12/2026) : position de la 1re LIGNE D'OPÉRATION ; Infinity s'il n'y en a pas. Une ligne d'opération porte une date
 * en tête ET un mot d'opération (Virement, VIR, Prélèvement, PRLV, CB, Carte, Paiement, Retrait), ou une date et un montant en fin de ligne.
 * Une date seule (période, date d'arrêté, d'édition, compteur de page « 1/2 ») n'est plus une opération : en prod (3cd19aad), le
 * compteur « 1/2 » de bunq et la date d'édition « 2 novembre 2026 » de la BRED coupaient l'en-tête trop tôt. @param {string} t */
const MOIS_COURT = String.raw`(?:janv?|f[eé]vr?|mars?|avr|mai|juin|juil|ao[uû]t?|sept?|oct|nov|d[eé]c|jan|feb|apr|may|jun|jul|aug|dec)[a-zéèûô]*\.?`;
// date en début de ligne (pas suivie de « au » ou de « Solde ») : sert seulement à écarter un bloc IBAN écrit dans une opération
const DATE_DEBUT = new RegExp(String.raw`^[ \t]*(?:\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?|\d{4}-\d{2}-\d{2}|\d{1,2}[ \t]+` + MOIS_COURT + String.raw`(?:[ \t]+\d{4})?)(?=[ \t]*$|[ \t]+\S)(?![ \t]+(?:au|solde)\b)`, 'iu');
// compteur de page « 1/2 », « 1 / 3 » (sans zéro devant, 1er nombre ≤ 2e) : jamais une date
const COMPTEUR_PAGE = /^[ \t]*([1-9]\d?)[ \t]*\/[ \t]*([1-9]\d?)[ \t]*$/;
// D161 : toute ligne qui porte une date ET un mot d'opération est une opération, où que soit la date (« Le 05/11/2026 Virement … »).
const DATE_N_IMPORTE_OU = new RegExp(String.raw`(?:\b\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?\b|\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[ \t]+` + MOIS_COURT + ')', 'iu');
const MOT_OPERATION = /\b(?:virement|vir|pr[eé]l[eè]vement|prlv|cb|carte|paiement|retrait)\b/iu;
const MONTANT_FIN = /\d,\d{2}[ \t]*(?:€|EUR)?[ \t]*\.?[ \t]*$/i;
const MONTANT_SEUL = /^[ \t]*[-+]?[ \t]*\d[\d .]*,\d{2}[ \t]*(?:€|EUR)?[ \t]*$/i;
const DEBUT_OPERATION = /^[ \t]*(?:virement|vir|pr[eé]l[eè]vement|prlvt?|cb|paiement|retrait)\b/iu;
/** D163 : ligne d'opération (règle de position). @param {string} l */
// La date d'une opération est en tête de ligne (« 05.10 Prlv … », « Le 05/11/2026 Virement … ») : une date au bout d'une phrase
// d'information (« … votre carte bancaire évoluent au 01/01/27 », Crédit Agricole) n'en fait pas une opération. Le montant en fin de
// ligne ne compte que sur une ligne datée (la synthèse « Compte Chèque n° … + 2 472,88 » n'est pas une opération).
const ligneOperation = (/** @type {string} */ l) => {
  const d = DATE_N_IMPORTE_OU.exec(l);
  return !!d && (((d.index || 0) <= 12 && MOT_OPERATION.test(l)) || MONTANT_FIN.test(l));
};
/** D163 : ligne qui ressemble à une opération, pour écarter un bloc IBAN + BIC écrit au milieu des opérations (plus large que la
 * règle de position : aussi une ligne qui commence par une date ou par un mot d'opération). @param {string} l */
const ligneDOperationLarge = (l) => {
  if (ligneOperation(l) || DEBUT_OPERATION.test(l)) return true;
  const c = COMPTEUR_PAGE.exec(l);
  if (c && Number(c[1]) <= Number(c[2])) return false;
  return DATE_DEBUT.test(l);
};
function premiereOperation(t) {
  let i = 0;
  for (const ligne of String(t).split('\n')) {
    if (ligneOperation(ligne)) return i;
    i += ligne.length + 1;
  }
  return Infinity;
}
/** Relecture D163 (GRAVE) : position de la 1re ligne qui RESSEMBLE à une opération (règle large, sans compteur de page) ; Infinity sinon.
 * @param {string} t */
function premiereLigneLarge(t) {
  let i = 0;
  for (const ligne of String(t).split('\n')) {
    if (ligneDOperationLarge(ligne)) return i;
    i += ligne.length + 1;
  }
  return Infinity;
}
/** Contre-relecture D160 (GRAVE) : sans début d'opérations repéré, un IBAN n'est gardé que s'il est écrit juste après un repère
 * d'en-tête du compte (« Votre compte », « Informations de compte », « Titulaire », « Votre Code IBAN », « IBAN du compte »). @param {string} t @param {number} i */
const REPERE_ENTETE = /votre\s+compte|informations\s+de\s+compte|titulaire|votre\s+code\s+iban|iban\s+du\s+compte/i;
// D161 : le repère doit être sur la même ligne que l'IBAN ou sur la ligne juste au-dessus (plus de fenêtre de 80 caractères)
const apresRepere = (t, i) => {
  const s = String(t);
  const debut = s.lastIndexOf('\n', Math.max(0, i - 1));
  const avant = debut > 0 ? s.lastIndexOf('\n', debut - 1) : -1;
  const finLigne = s.indexOf('\n', i);
  return REPERE_ENTETE.test(s.slice(avant + 1, finLigne < 0 ? s.length : finLigne));
};

/** IBAN collé sans blancs (retours à la ligne compris), gardé seulement à la longueur exacte du pays et avec une clé juste
 * (D160 : un IBAN coupé sur deux lignes par le PDF est recollé ; rien de coupé ou d'ajouté). @param {string} brut */
function ibanExact(brut) {
  const c = String(brut).replace(/\s/g, '').toUpperCase();
  const lg = /** @type {any} */ (LONGUEURS)[c.slice(0, 2)];
  return lg && c.length === lg && FORMATS.iban(c) === null ? c : null;
}
/** Tous les IBAN à clé juste du texte, avec leur position. @param {string} t */
function toutes(t) {
  const L = [];
  for (const m of majAscii(t).matchAll(MOTIF_IBAN)) { const b = ibanJuste(m[1]); if (b) L.push({ iban: b, i: m.index || 0 }); }
  return L;
}
/** D163 : repère d'un relevé d'identité bancaire imprimé dans le relevé (LCL : « RELEVE D'IDENTITE BANCAIRE », « Références bancaires
 * internationales » puis « IBAN : … » quelques lignes plus bas, sans BIC collé). */
const REPERE_RIB = /relev[eé]\s+d.identit[eé]\s+bancaire|r[eé]f[eé]rences\s+bancaires\s+internationales/i;
const VAL_IBAN = String.raw`([A-Z]{2}\d{2}(?: ?[A-Z0-9]{1,4}){2,9})`;
/** D160 puis D163 : blocs d'identité du compte, ligne par ligne. Formes lues sur les vrais relevés (aucune valeur gardée ici) :
 * (A) « IBAN: <iban> • BIC: … » sur la même ligne (N26), ou « IBAN <iban> » puis « BIC … » à la ligne (bunq, Trade Republic ;
 * 2e morceau d'un IBAN coupé recollé seulement s'il fait 1 à 4 majuscules ou chiffres, relecture D160) ;
 * (B) « Votre Code BIC  Votre Code IBAN » puis « <BIC> <IBAN> » à la ligne (BRED) ;
 * (C) « IBAN : <iban> » seul sur sa ligne, au plus 10 lignes sous « RELEVE D'IDENTITE BANCAIRE » (LCL).
 * Chaque bloc dit s'il est écrit dans les opérations : sa ligne ou l'une des 2 lignes au-dessus ressemble à une opération (date en
 * début de ligne, date + mot d'opération, montant en fin de ligne, mot d'opération en début de ligne), ou la ligne sous le bloc
 * n'est qu'un montant. @param {string} t */
function blocsIdentite(t) {
  const L = String(t).split('\n');
  const deb = [];
  let k = 0;
  for (const l of L) { deb.push(k); k += l.length + 1; }
  /** @type {{ iban: string, i: number, dansOps: boolean, repere: boolean }[]} */
  const blocs = [];
  const ajoute = (/** @type {string} */ v, /** @type {number} */ n, /** @type {number} */ fin, /** @type {boolean} */ rep) => {
    const b = ibanExact(v);
    if (!b) return;
    const autour = [L[n], L[n - 1], L[n - 2]].filter((x) => x !== undefined);
    const dansOps = autour.some((x) => ligneDOperationLarge(String(x))) || MONTANT_SEUL.test(L[fin + 1] || '');
    const repere = rep || L.slice(Math.max(0, n - 1), n + 1).some((x) => REPERE_ENTETE.test(x));
    blocs.push({ iban: b, i: deb[n], dansOps, repere });
  };
  const memeLigne = new RegExp(String.raw`\b[Ii][Bb][Aa][Nn]\b[ \t]*:?[ \t]*` + VAL_IBAN.replace('{2,9})', '{2,9}?)') + String.raw`[ \t]*[•·|,;-]?[ \t]*BIC\b`);
  const seul = new RegExp(String.raw`\b[Ii][Bb][Aa][Nn]\b[ \t]*:?[ \t]*` + VAL_IBAN + String.raw`[ \t]*$`);
  for (let n = 0; n < L.length; n++) {
    const l = L[n];
    const m1 = memeLigne.exec(l);
    if (m1) { ajoute(m1[1], n, n, false); continue; }
    const m2 = seul.exec(l);
    if (m2) {
      const un = m2[1].replace(/\s/g, '');
      const lg = /** @type {any} */ (LONGUEURS)[un.slice(0, 2)];
      if (/^[ \t]*BIC\b/.test(L[n + 1] || '')) { ajoute(un, n, n + 1, false); continue; }
      const suite = /^[ \t]*([A-Z0-9]{1,4})[ \t]*$/.exec(L[n + 1] || '');
      if (suite && lg && un.length < lg && /^[ \t]*BIC\b/.test(L[n + 2] || '')) { ajoute(un + suite[1], n, n + 2, false); continue; }
      if (L.slice(Math.max(0, n - 10), n).some((x) => REPERE_RIB.test(x))) ajoute(un, n, n, true);
      continue;
    }
    if (/\bBIC\s+(?:Votre\s+)?(?:Code\s+)?IBAN[ \t]*$/i.test(l)) {
      const m3 = /^[ \t]*[A-Z0-9]{8,11}[ \t]+([A-Z]{2}\d{2}[A-Z0-9 ]{8,40})/.exec(L[n + 1] || '');
      if (m3) ajoute(m3[1].trim(), n, n + 1, false);
    }
  }
  return blocs;
}

/** REG6 : IBAN écrit après le mot « IBAN » sur un relevé, gardé seulement s'il est le SEUL IBAN à clé juste de tout le relevé
 * (relecture D136 : un IBAN de tiers dans une opération, avec ou sans le mot « IBAN », fait refuser). @param {string} texte
 * @returns {{ iban: string|null, raison?: string }} */
export function ibanDuReleve(texte) {
  const t = String(texte || '');
  const vus = new Set();
  let cleFausse = false;
  let posVu = Infinity;
  for (const m of t.matchAll(/\bIBAN\b\s*:?\s*([A-Z]{2}\d{2}(?: ?[A-Z0-9]{1,4}){2,9})/gi)) {
    const bon = ibanJuste(m[1]);
    if (bon) { vus.add(bon); posVu = Math.min(posVu, m.index || 0); } else cleFausse = true;
  }
  const op = premiereOperation(t);
  // tous les IBAN à clé juste du texte entier (sans le mot « IBAN » devant) : un autre que le candidat = refus
  const partout = new Set();
  for (const m of majAscii(t).matchAll(MOTIF_IBAN)) { const b = ibanJuste(m[1]); if (b) partout.add(b); }
  for (const b of vus) partout.add(b);
  // relecture D160 (GRAVE) : l'IBAN du compte est écrit avant la 1re opération datée ; un « IBAN: » seulement dans les opérations est un tiers
  // D163 : blocs d'identité, ceux écrits dans les opérations (ou après elles sans repère du compte) étant des tiers
  const tous = blocsIdentite(t);
  // relecture D163 (GRAVE) : opération écrite sur plusieurs lignes (date seule « 05.11 », « VIR SEPA RECU », « DE: X »…) ou sans
  // date : sans repère du compte, un bloc n'est gardé que s'il est AVANT la 1re opération ET avant la 1re ligne qui ressemble à une
  // opération ; début des opérations non repéré (op = Infinity) sans repère = refus.
  const large = premiereLigneLarge(t);
  const garde = (/** @type {any} */ b) => !b.dansOps && (b.repere || (op !== Infinity && b.i < op && b.i < large));
  const tiers = new Set(tous.filter((b) => !garde(b)).map((b) => b.iban));
  if (vus.size === 1 && partout.size === 1 && posVu < op && !tiers.has([...vus][0]) && (op !== Infinity || apresRepere(t, posVu))) return { iban: [...vus][0] };
  // D163 : bloc d'identité du compte (IBAN avec son BIC, ou dans le relevé d'identité bancaire imprimé). Gardé s'il n'est pas écrit
  // dans une opération ET s'il est avant la 1re ligne d'opération ou sous un repère du compte (« Votre Code IBAN », RIB imprimé,
  // « Titulaire »…). Les IBAN de contreparties des opérations n'empêchent plus la lecture : le contrôle du code banque (ibanDuCompte)
  // reste le garde-fou indépendant. Deux blocs différents gardés = aucun choisi.
  const blocs = tous.filter(garde);
  const ids = new Set(blocs.map((b) => b.iban));
  if (ids.size === 1) return { iban: [...ids][0] };
  if (ids.size > 1) return { iban: null, raison: `plusieurs IBAN avec un BIC dans le relevé (${ids.size}) : aucun choisi` };
  if (partout.size > 1 && vus.size >= 1) return { iban: null, raison: `plusieurs IBAN dans le relevé (${partout.size}) : aucun choisi` };
  if (vus.size && posVu > op) return { iban: null, raison: 'IBAN seulement dans les opérations (pas en tête du relevé)' };
  // contre-relecture D160 (GRAVE) : début des opérations non repéré et aucun repère d'en-tête : rien n'est gardé
  if (op === Infinity && vus.size) return { iban: null, raison: 'début des opérations non repéré' };
  return { iban: null, raison: cleFausse ? 'IBAN du relevé illisible (clé fausse)' : 'aucun IBAN écrit après « IBAN » sur le relevé' };
}

/** D161 : place du code établissement dans l'IBAN, par pays (normes IBAN nationales : FR/MC code banque 5 chiffres, DE
 * Bankleitzahl 8 chiffres, NL 4 lettres = début du BIC, BE 3, ES 4, LU 3, AT 5, IT ABI après le CIN…). */
const PLACE_CODE = { FR: [4, 9], MC: [4, 9], DE: [4, 12], NL: [4, 8], BE: [4, 7], ES: [4, 8], LU: [4, 7], AT: [4, 9], GB: [4, 8], IE: [4, 8], IT: [5, 10], PT: [4, 8], CH: [4, 9], LT: [4, 9] };
/** « PAYS:CODE » de l'établissement d'un IBAN (code public de la banque, jamais le compte) ; null si le pays n'est pas connu.
 * @param {string} iban */
export function codeEtablissement(iban) {
  const c = String(iban || '').replace(/\s/g, '').toUpperCase();
  const pl = /** @type {any} */ (PLACE_CODE)[c.slice(0, 2)];
  return pl ? `${c.slice(0, 2)}:${c.slice(pl[0], pl[1])}` : null;
}
/** D161 : contrôle fort et indépendant de la position : l'IBAN lu n'est gardé que si son code établissement est un des codes de la
 * banque du compte (config/comptes.json › codesBanques, codes publics sourcés). Codes inconnus = « à renseigner », jamais gardé.
 * @param {string} texte @param {string[]|null|undefined} codes @returns {{ iban: string|null, raison?: string }} */
export function ibanDuCompte(texte, codes) {
  const r = ibanDuReleve(texte);
  if (!r.iban) return r;
  if (!Array.isArray(codes) || !codes.length) return { iban: null, raison: 'code de la banque absent des réglages : IBAN non vérifié' };
  return codes.includes(/** @type {string} */ (codeEtablissement(r.iban))) ? r : { iban: null, raison: 'IBAN d’une autre banque que celle du compte : pas gardé' };
}

/** REG6 : 4 derniers chiffres des cartes écrites masquées sur le relevé, dans l'ordre où elles paraissent. @param {string} texte */
export function cartesDuReleve(texte) {
  const t = String(texte || '');
  const trouve = [];
  // relecture D136 : toujours un mot de carte juste avant (CARTE, CB, Visa, Mastercard) ; un compte masqué « FR76 XXXX 1234 » n'est pas une carte
  const MOT = String.raw`\b(?:CARTE|CB|VISA|MASTERCARD)\b\s*(?:N°|NO|N\.)?\s*`;
  const motifs = [new RegExp(MOT + String.raw`X(\d{4})\b`, 'gi'), new RegExp(MOT + String.raw`(?:[*•X]{2,}[\s-]?){1,4}(\d{4})\b`, 'gi')];
  for (const re of motifs) for (const m of t.matchAll(re)) trouve.push({ i: m.index || 0, fin: m[1] });
  const vus = new Set();
  return trouve.sort((a, b) => a.i - b.i).map((x) => x.fin).filter((f) => !vus.has(f) && vus.add(f));
}

/** Dernier relevé PDF d'une liste OneDrive (nom qui commence par la date), épargne et titres écartés, filtre du sous-compte.
 * @param {any[]} items @param {string|null} [filtre] */
export function choisirReleve(items, filtre = null) {
  const f = filtre ? plat(filtre) : null;
  // relecture D136 : l'écart épargne/titres seulement sans motif de sous-compte (« Releve CA Especes titres » est un vrai compte)
  const ok = (items || []).filter((it) => it && it.file && /\.pdf$/i.test(it.name) && (f ? plat(it.name).includes(f) : !PAS_COMPTE_DEPENSES.test(it.name)));
  return ok.sort((a, b) => String(b.name).localeCompare(String(a.name)))[0] || null;
}

/** Relevés à lire : un par compte, ou un par sous-compte (filtre = son nom ; société : le motif de son relevé dans les réglages).
 * @param {any[]} comptes fiches de registre() @param {{ societes: any[] }} o */
export function cibles(comptes, { societes }) {
  const L = [];
  for (const c of comptes || []) {
    if (!c || !c.dossier) continue;
    const soc = c.societe ? (societes || []).find((s) => s.id === c.societe) : null;
    const motifs = new Map((((soc && soc.releves && soc.releves.comptes) || [])).map((/** @type {any} */ x) => [x.nom || x.compte, x.motif || null]));
    const sous = c.sousComptes || [];
    if (!sous.length) L.push({ compte: c.id, sous: null, filtre: null, dossier: c.dossier, banque: c.banque || null });
    for (const s of sous) L.push({ compte: c.id, sous: s.nom, filtre: soc ? (motifs.get(s.nom) || s.nom) : s.nom, dossier: c.dossier, banque: c.banque || null });
  }
  return L;
}
const cle = (/** @type {{ compte: string, sous: string|null }} */ x) => (x.sous ? `${x.compte}|${x.sous}` : x.compte);

/** REG6 : lecture des relevés (3 à la fois, budget en ms). lister(dossier) → items OneDrive ou null ; texte(item) → texte du PDF.
 * @param {any[]} comptes @param {{ an: number, lister: (d: string) => Promise<any[]|null>, texte: (it: any) => Promise<string>, societes: any[], codesBanques?: Record<string, string[]>, ms?: number }} o */
export async function lireComptes(comptes, { an, lister, texte, societes, codesBanques, ms = 15000 }) {
  const fin = Date.now() + ms;
  const TROP_LONG = 'lecture trop longue : rouvrir l’écran';
  // relecture D136 : chaque appel (OneDrive, texte du PDF) a son propre délai, le reste du budget ; dépassé = « lecture trop longue »
  const borne = (/** @type {Promise<any>} */ p) => Promise.race([p, new Promise((_, ko) => setTimeout(() => ko(Object.assign(new Error(TROP_LONG), { tropLong: true })), Math.max(0, fin - Date.now())))]);
  /** @type {Record<string, any>} */
  const res = {};
  const file = cibles(comptes, { societes });
  const un = async (/** @type {any} */ t) => {
    // dossier rangé par année : l'année du jour, puis la précédente (janvier sans relevé de l'année), puis le dossier lui-même
    const essais = [`${t.dossier}/${an}`, `${t.dossier}/${an - 1}`, t.dossier];
    let it = null, panne = null;
    for (const d of essais) {
      if (Date.now() > fin) break;
      let L = null;
      try { L = await borne(lister(d)); } catch (e) { panne = e; if (/** @type {any} */ (e).tropLong) break; continue; }
      it = choisirReleve(L || [], t.filtre);
      if (it) break;
    }
    if (!it) {
      const raison = Date.now() > fin || (panne && /** @type {any} */ (panne).tropLong) ? TROP_LONG
        : panne ? 'OneDrive indisponible ou à reconnecter : relevés non lus'
          : `aucun relevé PDF${t.filtre ? ` « ${t.filtre} »` : ''} dans ${t.dossier} (${an}, ${an - 1}) : déposer le dernier relevé`;
      res[cle(t)] = { iban: null, cartes: [], releve: null, raison };
      return;
    }
    if (Date.now() > fin) { res[cle(t)] = { iban: null, cartes: [], releve: it.name, raison: TROP_LONG }; return; }
    let tx = '';
    try { tx = await borne(texte(it)); } catch (e) {
      const x = /** @type {any} */ (e);
      const raison = x.tropLong ? TROP_LONG : /scann|sans texte/i.test(x.message || '') ? 'relevé scanné, sans texte'
        : x.reconnect || x.statut ? 'OneDrive indisponible ou à reconnecter : relevé non lu' : 'relevé illisible';
      res[cle(t)] = { iban: null, cartes: [], releve: it.name, raison };
      return;
    }
    // D161 : codes de la banque du compte (config/comptes.json › codesBanques) ; absents = IBAN jamais gardé
    const ib = ibanDuCompte(tx, t.banque && codesBanques ? codesBanques[t.banque] : null);
    res[cle(t)] = { iban: ib.iban, raison: ib.raison || null, cartes: cartesDuReleve(tx), releve: it.name };
  };
  for (let i = 0; i < file.length; i += 3) await Promise.all(file.slice(i, i + 3).map(un));
  return res;
}

/** REG6 : fiches du registre complétées par la lecture. Le registre garde sa valeur ; un écart avec le relevé = « à vérifier ».
 * Compte à sous-comptes : un IBAN par sous-compte, jamais choisi pour le compte. @param {any[]} comptes @param {Record<string, any>} lus */
export function fusionnerLus(comptes, lus) {
  return (comptes || []).map((c) => {
    const sous = c.sousComptes || [];
    if (sous.length) {
      const sc = sous.map((/** @type {any} */ s) => { const l = lus[`${c.id}|${s.nom}`] || {}; return { ...s, iban: l.iban || null, releve: l.releve || null, raison: l.raison || null, cartes: l.cartes || [] }; });
      const cartesLues = sc.flatMap((s) => s.cartes.map((/** @type {string} */ fin) => ({ fin, releve: s.releve })));
      return { ...c, sousComptes: sc, ibanLu: null, ibanRaison: sc.some((s) => s.iban) ? 'un IBAN par compte : voir la liste des comptes' : null, cartesLues };
    }
    const l = lus[c.id];
    if (!l) return { ...c, ibanLu: null, ibanRaison: null, cartesLues: [] };
    const ibanLu = l.iban ? { iban: l.iban, releve: l.releve } : null;
    const ibanAVerifier = c.iban && l.iban && c.iban !== l.iban ? `IBAN du registre différent de celui du relevé ${l.releve}` : null;
    return { ...c, ibanLu, ibanRaison: l.iban ? null : l.raison, ibanAVerifier, cartesLues: (l.cartes || []).map((/** @type {string} */ fin) => ({ fin, releve: l.releve })) };
  });
}

/** REG7 : dernier passage du robot du PC sur un site : seulement la date NOTÉE par le robot (« sites:releves ») ; null si le site
 * n'est pas retrouvé sans doute. Le site est cherché comme le fait le robot : par son champ « qg » s'il en a un, sinon par le domaine
 * de son adresse, et refusé si plusieurs sites du robot partagent ce domaine sans « qg » (relecture D136 : 3 espaces d'une même banque).
 * @param {any} s @param {any[]} liste @param {Record<string, any>} releves @param {any[]} [sitesPc] */
export function passageSite(s, liste, releves, sitesPc = []) {
  if (!s) return null;
  const dom = (/** @type {any} */ u) => { try { return new URL(String(u)).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; } };
  if (!s.qg && (sitesPc || []).filter((x) => x && dom(x.connexion) && dom(x.connexion) === dom(s.connexion)).length > 1) return null;
  const r = siteParAdresse(liste || [], s.connexion, s.qg || null);
  if (!r || !r.id) return null;
  const notes = Array.isArray((releves || {})[r.id]) ? releves[r.id] : [];
  return notes.map((/** @type {any} */ x) => x && x.le).filter(Boolean).sort().pop() || null;
}
