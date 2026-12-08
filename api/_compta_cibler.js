// 08/12/2026 (go de Franck, étude « collecter toutes les factures ») : partir de chaque paiement pour chercher SA facture.
// Pour chaque débit « à justifier » du pointage (LMNP et sociétés), une recherche ciblée dans Outlook : le marchand du
// libellé, des mails reçus de 50 jours avant à 10 jours après le paiement ; la pièce doit porter le montant EXACT au centime
// juste après un libellé de total (« Total TTC », « Montant payé », « Amount paid »…) et une date lue dont le nom passe la
// fenêtre du pointage (api/_rapprochement.js › nomDansFenetre) : texte du PDF gratuit, jamais d'IA. Rien n'est deviné :
// - une seule pièce trouvée : rangée dans le dossier sûr (dossier du bien quand le compte n'en paie qu'un, frais du mois de
//   la société), nommée « date - marchand - Facture - montant - entité » pour que le prochain pointage la relie ;
// - le compte paie plusieurs biens : « Justificatifs à classer » (revue finale) ;
// - plusieurs pièces possibles : rien rangé, les pistes sont gardées pour la revue finale ;
// - un mail sans PDF ne compte que s'il porte vendeur, date, montant et numéro (mentionsPiece).
// Étape de nuit op=garde&quoi=cibler (controles-nuit.yml), bornée à 35 s, quelques débits par passage, état dans qg_etat.
import { cleMarchand } from './_marchands.js';
import { nomRange } from './_nom_range.js';
import { LMNP as CONFIG_LMNP, POINTAGE, SOCIETES_TENUES } from './_config.js';
import { nomDansFenetre, tiersConcorde, tiersDuNom } from './_rapprochement.js';

const G = 'https://graph.microsoft.com/v1.0';
const COMPTA = (an) => CONFIG_LMNP.chemins.COMPTA.replace('{aa}', String(an).slice(2));
export const AVANT = 50, APRES = 10; // mails reçus autour du paiement (la date LUE dans la pièce décide ensuite, fenêtres du pointage)
export const PAR_PASSAGE = 8, ESSAIS_MAX = 4, ATTENTE_JOURS = 7;
const sansAcc = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const jourDe = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(iso));
const plus = (jour, n) => new Date(Date.parse(`${jour}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

// ---------- Lecture d'un texte (fonctions pures) ----------
// montant : 2 décimales ; tout séparateur avant elles est un séparateur de milliers (« 1 234,56 », « 1.234,56 », « 1,234.56 »)
const NOMBRE = /(?<![\d.,])(\d{1,3}(?:[ \u00a0\u202f.,]\d{3})+[,.]\d{2}|\d{1,6}[,.]\d{2})(?!\d|[.,/-]\d)/g; // pas une date « 03.12.2026 »
/** Tous les montants écrits dans un texte, en centimes. @param {string} texte */
export function centimesDans(texte) {
  const s = new Set();
  for (const m of String(texte || '').matchAll(NOMBRE)) s.add(Number(m[1].replace(/\D/g, '')));
  return s;
}
/** Numéro de facture, de reçu, de commande ou de transaction écrit dans le texte (avec au moins un chiffre), ou null. */
export function numeroDans(texte) {
  const re = /(?:facture|invoice|re[çc]u|receipt|commande|order|transaction|r[ée]f[ée]rence|\bref\b\.?)\s*(?:n[°o]\.?|no\.?|num[ée]ro|number|#|id)?\s*[:.]?\s*#?\s*([A-Z0-9][A-Z0-9\-/_.]{3,40})/gi;
  for (const m of String(texte || '').matchAll(re)) {
    const n = m[1].replace(/[.\-/_]+$/, '');
    if (/\d/.test(n) && n.length >= 4 && !/^(?:19|20)\d\d$/.test(n) && !/^\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}$/.test(n)) return n; // relecture : jamais une année ni une date
  }
  return null;
}
// Montant d'un total : montant écrit après un libellé de total, sur la même ligne (jamais un HT, une TVA, un taux, un sous-total,
// un en-tête de colonne, un avoir ou un remboursement)
const LIB_TOTAL = /(?<!sous[- ])\btotal(?:\s+(?:ttc|pay[ée]e?|r[ée]gl[ée]|d[ûu]|due|charged|paid|[àa]\s+payer|g[ée]n[ée]ral))?\b(?!\s*(?:\(?\s*H\.?T\.?\b|HTVA|hors|excl|net\b|tva\b|vat\b|tax|des\b|du\s+rembours|articles?|items?|rembours|avoir|refund|credit))|\bmontant\s+(?:pay[ée]|ttc|total|[àa]\s+payer|d[ûu]|r[ée]gl[ée]|d[ée]bit[ée])|\bnet\s+[àa]\s+payer|\bamount\s+(?:paid|charged|due)|\bvous\s+avez\s+(?:pay[ée]|envoy[ée]\s+un\s+paiement\s+de)/gi;
const NOMBRES = new RegExp(NOMBRE.source, 'g');
/** Montants de total (centimes) : le dernier montant de la ligne après un libellé de total, jusqu'au libellé suivant. @param {string} texte */
export function totauxDans(texte) {
  const t = String(texte || ''), s = new Set();
  for (const l of t.matchAll(LIB_TOTAL)) {
    let apres = t.slice(l.index + l[0].length).split(/\r?\n/)[0].slice(0, 60);
    const suivant = /\btotal\b/i.exec(apres); if (suivant) apres = apres.slice(0, suivant.index);
    const nombres = [...apres.matchAll(NOMBRES)].filter((m) => !/^\s*%/.test(apres.slice(m.index + m[0].length)));
    const m = nombres[nombres.length - 1];
    if (!m || /[-−]\s*(?:€|eur)?\s*$/i.test(apres.slice(0, m.index)) || /\bHT\b/i.test(apres.slice(m.index + m[0].length, m.index + m[0].length + 6))) continue;
    s.add(Number(m[1].replace(/\D/g, '')));
  }
  return s;
}
// relecture : un avoir, un remboursement ou une note de crédit n'est jamais la pièce d'un paiement
export const AVOIR = /\bavoirs?\b|credit\s+note|\brembours|\brefund|note\s+de\s+cr[ée]dit/i;
/** Total de la pièce : le plus grand total lu (TTC ≥ HT ≥ lignes), ou null ; null aussi pour un avoir. @param {string} texte */
export function totalDe(texte) {
  if (AVOIR.test(String(texte || ''))) return null;
  const t = [...totauxDans(texte)];
  return t.length ? Math.max(...t) : null;
}
const MOIS = 'janv|f[ée]vr?|mars|avr|mai|juin|juil|ao[uû]t|sept?|oct|nov|d[ée]c|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec';
/** Une date écrite dans le texte (31/12/2026, 2026-12-31, 31 déc. 2026, Dec 31, 2026). */
export function dateDans(texte) {
  const t = String(texte || '');
  return /\b\d{1,2}[/.-]\d{1,2}[/.-](?:20)?\d\d\b/.test(t) || /\b20\d\d-\d\d-\d\d\b/.test(t)
    || new RegExp(`\\b\\d{1,2}(?:er)?\\s+(?:${MOIS})[a-zéû]*\\.?\\s+20\\d\\d\\b`, 'i').test(t) || new RegExp(`\\b(?:${MOIS})[a-z]*\\.?\\s+\\d{1,2},?\\s+20\\d\\d\\b`, 'i').test(t);
}
const MOIS_NUM = [['janv', 'jan'], ['f[ée]v', 'feb'], ['mars', 'mar'], ['avr', 'apr'], ['mai', 'may'], ['juin', 'jun'], ['juil', 'jul'], ['ao[uû]t', 'aug'], ['sept?', 'sep'], ['oct', 'oct'], ['nov', 'nov'], ['d[ée]c', 'dec']];
const moisDe = (w) => { const x = sansAcc(w); const i = MOIS_NUM.findIndex(([f, e]) => new RegExp(`^(?:${sansAcc(f)}|${e})`).test(x)); return i < 0 ? null : i + 1; };
const p2 = (n) => String(n).padStart(2, '0');
const iso = (a, m, j) => (m >= 1 && m <= 12 && j >= 1 && j <= 31 ? `${a}-${p2(m)}-${p2(j)}` : null);
/** Dates écrites dans un texte (AAAA-MM-JJ), chacune avec ce qui la précède (pour reconnaître « date de facture »). */
export function datesDans(texte) {
  const t = String(texte || '').slice(0, 20000), out = [];
  const pousse = (/** @type {string|null} */ d, /** @type {number} */ i, /** @type {string|null} */ autre = null) => { if (d) out.push({ date: d, avant: sansAcc(t.slice(Math.max(0, i - 40), i)), ...(autre ? { autre } : {}) }); };
  // relecture : « 11/10/2026 » se lit aussi 10 novembre (mois/jour anglais) : l'autre lecture est gardée pour dire « à vérifier »
  for (const m of t.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](20\d\d)\b/g)) pousse(iso(m[3], +m[2], +m[1]), m.index, +m[1] <= 12 && +m[2] <= 12 && m[1] !== m[2] ? iso(m[3], +m[1], +m[2]) : null);
  for (const m of t.matchAll(/\b(20\d\d)-(\d\d)-(\d\d)\b/g)) pousse(iso(m[1], +m[2], +m[3]), m.index);
  for (const m of t.matchAll(/\b(\d{1,2})(?:er)?\s+([a-zéû]{3,9})\.?\s+(20\d\d)\b/gi)) pousse(moisDe(m[2]) ? iso(m[3], Number(moisDe(m[2])), +m[1]) : null, m.index);
  for (const m of t.matchAll(/\b([a-z]{3,9})\.?\s+(\d{1,2}),?\s+(20\d\d)\b/gi)) pousse(moisDe(m[1]) ? iso(m[3], Number(moisDe(m[1])), +m[2]) : null, m.index);
  return out;
}
const LIB_DATE = /(?:date\s*(?:de\s*(?:la\s*)?)?(?:facture|facturation|d.?emission|du\s+recu|de\s+paiement|d.?achat|de\s+commande)?|factur[ée]e?\s+le|facture\s+du|emise?\s+le|invoice\s+date|date\s+of\s+issue|date\s+paid|paid\s+on|paye\s+le|regle\s+le)\s*:?\s*$/;
/**
 * Date de la pièce LUE dans son texte, retenue seulement si le nom rangé passe la fenêtre du pointage pour ce débit :
 * d'abord une date précédée d'un libellé (« Date de facture », « Facture du », « Invoice date »…), sinon la seule date du
 * texte qui passe la fenêtre. Plusieurs possibles ou aucune : null (« à vérifier », rien rangé).
 * @param {string} texte @param {(date: string) => boolean} passe
 */
export function dateDeLaPiece(texte, passe) {
  const ds = datesDans(texte).filter((d) => !/(?:due|echeance|livraison|delivery|expir|limite|valable|valid|prochain|next)[^:]{0,20}:?\s*$/.test(d.avant));
  const choisir = (liste) => {
    const ok = liste.filter((d) => passe(d.date));
    const dates = [...new Set(ok.map((d) => d.date))];
    if (dates.length !== 1) return dates.length ? null : undefined;
    return ok.some((d) => d.autre && passe(d.autre)) ? null : dates[0]; // les deux lectures passent : à vérifier
  };
  const etiquetee = choisir(ds.filter((d) => LIB_DATE.test(d.avant)));
  if (etiquetee !== undefined) return etiquetee;
  return choisir(ds) || null;
}
const SIREN_TVA = /\b(?:siren|siret|rcs|tva intracom|vat (?:no|number|id)|n[°o] tva|FR\s?\d{2}\s?\d{9})\b/i;
/**
 * Un mail (ou un texte) n'est une pièce comptable que s'il porte vendeur, date, montant et numéro (étude du 08/12).
 * vendeur : nom connu (liste fermée des fournisseurs, expéditeur reconnu) ; sinon un SIREN, SIRET ou n° de TVA écrit.
 * @param {string} texte @param {{ vendeur?: string }} [o] Retour : { ok, manque, numero, centimes }
 */
export function mentionsPiece(texte, { vendeur = '' } = {}) {
  const t = String(texte || '').slice(0, 20000);
  const centimes = centimesDans(t), numero = numeroDans(t);
  const manque = [];
  if (!String(vendeur).trim() && !SIREN_TVA.test(t)) manque.push('vendeur');
  if (!dateDans(t)) manque.push('date');
  if (!centimes.size) manque.push('montant');
  if (!numero) manque.push('numéro');
  return { ok: !manque.length, manque, numero, centimes };
}

// ---------- Quels débits chercher ----------
const MOTS_VIDES = /^(sas|sarl|sa|eurl|sasu|ltd|limited|inc|gmbh|bv|srl|spa|the|les|des|and|com|www|fr|eu|europe|france|paris|payments?|pay|services?|sepa|prlv|carte|cb|vir|virement|prelevement|facture|abonnement|online|store|shop|mkt|mktp|marketplace)$/;
/** Mot cherché dans Outlook pour un marchand (premier mot utile, 3 lettres au moins ; abrégé bancaire traduit par config/pointage.json › rechercheMails), ou null. */
export function motDeRecherche(marchand, alias = POINTAGE.rechercheMails || {}) {
  const mots = sansAcc(marchand).split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && /[a-z]/.test(w) && !MOTS_VIDES.test(w));
  return mots.length ? alias[mots[0]] || mots[0] : null; // le premier mot utile (« leroy merlin » → leroy)
}
/**
 * Débit justifié par un contrat, un échéancier ou un avis, pas par une facture de mail (Franck, 08/12) : fournisseur à contrat
 * (config/pointage.json › fournisseurs, 5e élément true : EDF, AXA, Pacifica/LCL…) ou libellé de rechercheMailsSans (impôts,
 * taxes, prêts, assurances…). Le pointage le relie à l'échéancier LU quand il existe ; sinon il reste « à justifier ».
 * @param {string} libelle
 */
export function parContrat(libelle, { fournisseurs = POINTAGE.fournisseurs, sans = POINTAGE.rechercheMailsSans } = {}) {
  const lib = sansAcc(libelle);
  // relecture : mot entier seulement (« redfox » n'est pas EDF, « saccman » n'est pas ACCM)
  const motEntier = (re) => { const m = new RegExp(re.source, re.flags.replace('g', '') + 'g'); for (const x of lib.matchAll(m)) { const av = lib[x.index - 1] || ' ', ap = lib[x.index + x[0].length] || ' '; if (!/[a-z0-9]/.test(av) && !/[a-z0-9]/.test(ap)) return true; } return false; };
  return (fournisseurs || []).some((f) => f[4] === true && motEntier(f[0])) || !!(sans && (sans.test(lib) || sans.test(String(libelle || ''))));
}
// relecture : deux débits identiques (même compte, jour, montant, libellé) gardent chacun leur clé (rang)
const cleLigne = (l, rang) => `${l.cle || `${l.compte}|${l.date}|${l.montant}`}|${String(l.libelle || '').slice(0, 40)}${rang ? `|${rang}` : ''}`; // relecture : la clé du pointage (compte|date|montant) ne suffit pas
/**
 * Débits à chercher : « à justifier » du pointage LMNP (lignes) et des sociétés payés par la société (depenses.lignes),
 * avec un marchand lisible ; jamais un débit « perso par défaut », décidé ou déjà justifié. Les moins essayés d'abord,
 * pas réessayés avant ATTENTE_JOURS, au plus ESSAIS_MAX fois. Avec tous = true : aussi ceux qui attendent (compte du reste).
 * @param {any} pointage @param {Record<string, any>} etat @param {{ auj?: string, max?: number, tous?: boolean }} [o]
 */
export function cibles(pointage, etat = {}, { auj = jourDe(Date.now()), max = PAR_PASSAGE, tous = false } = {}) {
  const out = [], vus = new Map();
  const voir = (l, entite) => {
    if (!l || l.statut !== 'à justifier' || !(Number(l.montant) > 0) || !/^\d{4}-\d\d-\d\d$/.test(String(l.date || ''))) return;
    if (parContrat(l.libelle)) return; // 08/12 (Franck) : contrat, échéancier ou avis : jamais cherché dans les mails
    const marchand = l.marchand || cleMarchand(l.libelle);
    const mot = marchand && motDeRecherche(marchand);
    if (!mot) return;
    const base = cleLigne(l, 0), rang = vus.get(base) || 0; vus.set(base, rang + 1);
    const cle = cleLigne(l, rang), e = etat[cle] || {};
    if (e.range || (e.n || 0) >= ESSAIS_MAX || (!tous && e.le && e.le > plus(auj, -ATTENTE_JOURS))) return;
    out.push({ cle, date: l.date, montant: Number(l.montant), compte: l.compte || '', libelle: String(l.libelle || ''), marchand, mot, entite, n: e.n || 0, enCours: e.encours ? 1 : 0 });
  };
  for (const l of (pointage && pointage.lignes) || []) voir(l, 'LMNP');
  for (const l of ((pointage && pointage.depenses) || {}).lignes || []) if (l.paye === 'société' && l.societe && !/\?$/.test(l.societe)) voir(l, l.societe);
  return out.sort((a, b) => b.enCours - a.enCours || a.n - b.n || b.date.localeCompare(a.date)).slice(0, max); // un débit commencé finit d'abord
}

// ---------- Où ranger ----------
const biensLmnp = () => CONFIG_LMNP.biens.filter((b) => b.type === 'bien' && b.nomCourt);
/**
 * Bien payé par un compte d'après config/pointage.json › biensCompte (règle lue, jamais devinée) : le bien seulement si le
 * compte n'en paie qu'un ; null si le compte en paie plusieurs, est mixte ou inconnu. @param {string} compte
 */
export function bienDuCompte(compte, { biensCompte = POINTAGE.biensCompte, mixtes = POINTAGE.comptesMixtes } = {}) {
  if (!compte || (mixtes && mixtes.test(compte))) return null;
  const regle = (biensCompte || []).find(([re]) => re.test(compte));
  if (!regle) return null;
  const biens = biensLmnp().filter((b) => regle[1].test(sansAcc(b.nomCourt)) || regle[1].test(b.nomCourt));
  return biens.length === 1 ? biens[0].nomCourt : null;
}
// relecture : le pointage nomme la société par son nom court (« Chelsy ») ; les dossiers sont rangés sous son nom (« Chelsy Invest »)
const nomSociete = (x) => { const s = SOCIETES_TENUES.find((t) => [t.id, t.nom, t.court].some((v) => String(v || '').toLowerCase() === String(x || '').toLowerCase())); return s ? s.nom : x; };
/** Dossier et entité où ranger la pièce trouvée pour un débit. @param {any} c @param {(soc: string, jour: string) => string|null} fraisDu */
export function dossierPour(c, fraisDu) {
  if (c.entite !== 'LMNP') { const soc = nomSociete(c.entite), d = fraisDu(soc, c.date); return d ? { dossier: d, entite: soc, sur: true } : null; }
  const an = Number(c.date.slice(0, 4));
  let bien = bienDuCompte(c.compte);
  // relecture : même règle des villes que le pointage (config/pointage.json › villes) : un achat à Arles payé par le compte d'un
  // autre bien n'est pas rangé chez ce bien, il va dans « à classer »
  if (bien && (POINTAGE.villes || []).some(([v, b]) => v.test(sansAcc(c.libelle)) && !b.test(sansAcc(bien)))) bien = null;
  return bien ? { dossier: `${COMPTA(an)}/${bien}`, entite: bien, sur: true } : { dossier: `${COMPTA(an)}/Justificatifs à classer`, entite: 'LMNP', sur: false };
}
/** Nom de la pièce rangée : date LUE dans la pièce, marchand du libellé, montant du total lu (= débit au centime). */
export function nomPiece(c, date, { corps = false, ext = '.pdf', entite = '' } = {}) {
  const emetteur = String(c.marchand).replace(/\b\w/g, (x) => x.toUpperCase());
  return nomRange({ date, emetteur, type: corps ? 'Reçu (mail)' : 'Facture', centimes: Math.round(c.montant * 100), devise: 'EUR', entite: entite || c.entite, ext });
}
/** Le nom qu'aurait la pièce passe-t-il les règles du pointage pour ce débit (fenêtre de date et tiers) ? */
export const nomPasse = (c, nom) => nomDansFenetre(nom, c.libelle, c.date) && tiersConcorde(tiersDuNom(nom), c.libelle) && !(POINTAGE.pasJustificatif && POINTAGE.pasJustificatif.test(nom));

// ---------- Recherche dans Outlook ----------
async function g(at, url, opts = {}) {
  const r = await fetch(url.startsWith('http') ? url : G + url, { signal: AbortSignal.timeout(12000), ...opts, headers: { Authorization: 'Bearer ' + at, ...(opts.headers || {}) } });
  if (r.status === 401 || r.status === 403) throw Object.assign(new Error('droit refusé'), { reconnect: true });
  return r;
}
const TOP = 50;
// dossiers jamais lus : envoyés, brouillons, courrier indésirable (une copie transférée n'est pas une 2e pièce ; même mail = même internetMessageId)
async function dossiersExclus(at) {
  const ids = await Promise.all(['sentitems', 'drafts', 'junkemail'].map((d) => g(at, `/me/mailFolders/${d}?$select=id`).then((r) => (r.ok ? r.json() : {})).then((/** @type {any} */ x) => x.id).catch((e) => { if (e.reconnect) throw e; return null; })));
  return new Set(ids.filter(Boolean));
}
/** Mails du marchand dans la fenêtre : { mails, complet } (complet = false si la liste a pu être coupée). */
async function mailsDe(at, c, exclus) {
  const du = plus(c.date, -AVANT), au = plus(c.date, APRES);
  const sel = `$select=id,subject,from,receivedDateTime,hasAttachments,webLink,internetMessageId,parentFolderId&$top=${TOP}`;
  const lire = async (q) => { const r = await g(at, `/me/messages?$search=${encodeURIComponent(`"${q}"`)}&${sel}`); if (!r.ok) return { ok: false, status: r.status }; return { ok: true, value: (await r.json()).value || [] }; };
  let r = await lire(`${c.mot} AND received>=${du} AND received<=${au}`), parDate = true;
  // relecture : la recherche par date peut être refusée (400) ou rendre vide sans raison : mot seul, dates relues ici
  if (!r.ok && r.status !== 400) throw new Error('Outlook ' + r.status);
  if (!r.ok || !r.value.length) { r = await lire(c.mot); parDate = false; if (!r.ok) throw new Error('Outlook ' + r.status); }
  const dans = r.value.filter((m) => { const j = jourDe(m.receivedDateTime); return j >= du && j <= au && !exclus.has(m.parentFolderId); });
  const uniques = [...new Map(dans.map((m) => [m.internetMessageId || m.id, m])).values()];
  // coupée : 50 réponses (il peut y en avoir d'autres), ou recherche sans date dont la plus ancienne réponse est encore dans la fenêtre
  const plusAncien = r.value.reduce((a, m) => (jourDe(m.receivedDateTime) < a ? jourDe(m.receivedDateTime) : a), '9999');
  const complet = r.value.length < TOP || (!parDate && plusAncien < du);
  return { mails: uniques, complet };
}
const deDe = (m) => `${((m.from || {}).emailAddress || {}).name || ''} ${((m.from || {}).emailAddress || {}).address || ''}`;

// empreinte courte d'un id de mail (suivi des mails déjà lus d'un débit, d'un passage à l'autre)
const court = (id) => { let h = 5381; for (const ch of String(id)) h = ((h * 33) ^ (ch.codePointAt(0) || 0)) >>> 0; return h.toString(36); };
/**
 * Pièces d'un débit trouvées dans ses mails : PDF ou corps de mail dont le TOTAL vaut le montant au centime, avec une date
 * lue qui passe la fenêtre du pointage ; le marchand doit être dans l'expéditeur, le sujet ou le texte ; un corps de mail
 * doit en plus être une vraie pièce (mentionsPiece). Reprend là où le passage précédent s'est arrêté (deja.vus, deja.trouve) :
 * mails les plus proches du paiement d'abord. → { trouve: [{ id, pj?, corps, date, sujet, recu, lien }], vus: string[], complet, coupee }
 */
/** @param {string} at @param {any} c @param {{ fin: number, textePDF: Function, listerPJ: Function, exclus?: Set<string>, deja?: any }} o */
export async function chercher(at, c, { fin, textePDF, listerPJ, exclus = new Set(), deja = {} }) {
  const cts = Math.round(c.montant * 100), trouve = [...(deja.trouve || [])], vus = new Set(deja.vus || []);
  const echecs = { ...(deja.echecs || {}) }, illisibles = [...(deja.illisibles || [])];
  const { mails, complet: listeComplete } = await mailsDe(at, c, exclus);
  const ecart = (m) => Math.abs(Date.parse(m.receivedDateTime) - Date.parse(`${c.date}T12:00:00Z`));
  let complet = true;
  const date = (texte, corps) => dateDeLaPiece(texte, (d) => nomPasse(c, nomPiece(c, d, { corps, ext: corps ? '.eml' : '.pdf' })));
  const ref = (m, x) => ({ id: m.id, sujet: String(m.subject || '').slice(0, 80), recu: m.receivedDateTime, lien: m.webLink, ...x });
  for (const m of mails.filter((x) => !vus.has(court(x.internetMessageId || x.id))).sort((x, y) => ecart(x) - ecart(y))) {
    if (Date.now() > fin) { complet = false; break; }
    const entete = sansAcc(`${deDe(m)} ${m.subject || ''}`);
    let lu = true, pris = false;
    const ici = []; // pièces de ce mail : gardées seulement si le mail a été lu en entier (jamais deux fois la même)
    if (m.hasAttachments) {
      for (const pj of (await listerPJ(at, m.id)).filter((x) => !x.inline && /\.pdf$/i.test(x.nom || '') && x.taille_ko < 3000).slice(0, 3)) {
        if (Date.now() > fin) { lu = false; break; }
        const rb = await g(at, `/me/messages/${encodeURIComponent(m.id)}/attachments/${encodeURIComponent(pj.id)}/$value`);
        if (!rb.ok) { lu = false; continue; }
        const texte = ((await textePDF(Buffer.from(await rb.arrayBuffer()))) || []).join('\n');
        if (!texte || totalDe(texte) !== cts || !(entete.includes(c.mot) || sansAcc(texte).includes(c.mot))) continue;
        ici.push(ref(m, { pj: pj.id, corps: false, date: date(texte, false) })); pris = true;
      }
    }
    if (!pris && lu && Date.now() > fin) lu = false;
    else if (!pris && lu) {
      const rc = await g(at, `/me/messages/${encodeURIComponent(m.id)}?$select=body`, { headers: { Prefer: 'outlook.body-content-type="text"' } });
      if (!rc.ok) lu = false;
      else {
        const texte = `${m.subject || ''}\n${String(((await rc.json()).body || {}).content || '')}`;
        const p = mentionsPiece(texte, { vendeur: entete.includes(c.mot) ? c.marchand : '' });
        if (p.ok && totalDe(texte) === cts) ici.push(ref(m, { corps: true, date: date(texte, true) }));
      }
    }
    const h = court(m.internetMessageId || m.id);
    if (lu) { vus.add(h); trouve.push(...ici); continue; }
    complet = false; // mal lu : relu au prochain passage ; 3 échecs du même mail : il est dit illisible (piste), jamais rangé
    echecs[h] = (echecs[h] || 0) + 1;
    if (echecs[h] >= 3) { vus.add(h); illisibles.push(ref(m, { illisible: true })); complet = true; }
    if (Date.now() > fin) break;
  }
  return { trouve, vus: [...vus], complet: complet && mails.every((m) => vus.has(court(m.internetMessageId || m.id))), coupee: !listeComplete, echecs, illisibles }; // coupée : plus de mails que la recherche n'en rend
}

/**
 * Étape de nuit : quelques débits par passage, recherche ciblée, rangement de la pièce seulement quand elle est seule,
 * complète (liste non coupée), datée par sa propre date et pas déjà rangée. Chaque débit est traité à part (une panne
 * n'arrête pas les autres) et l'état est écrit après chaque rangement. Dépendances injectables (tests).
 * Retour : { ok, an, cherches, ranges[], pistes[], rien, reportes, reste }.
 */
export async function ciblerNuit(o = {}) {
  const finA = Date.now() + (o.budget || 35000);
  const an = o.an || Number(jourDe(Date.now()).slice(0, 4));
  const souv = o.souvenirs || await import('./_souvenirs.js');
  const jeton = o.jeton || (async () => (await import('./_tri.js')).jetonServeur('Mail.ReadWrite Files.ReadWrite offline_access'));
  const at = await jeton();
  if (!at) return { ok: false, erreur: 'connexion Outlook/OneDrive absente (reconnecter le tri)' };
  const L = o.lmnp || await import('./_lmnp.js');
  const pj = o.pj || await import('./_pj.js');
  const fraisDu = o.fraisDu || (await import('./_boite.js')).dossierFraisDu;
  const pointage = await L.contenuJson(at, L.pointageChemin(an));
  if (!pointage) return { ok: true, an, message: `pas de pointage ${an}` };
  const cleEtat = `cibler:${an}`;
  const etat = { ...(await souv.etatLire(cleEtat)) }; delete etat._maj;
  const ecrire = () => souv.etatEcrire(cleEtat, etat);
  const exclus = await dossiersExclus(at);
  const liste = cibles(pointage, etat, { max: o.max || PAR_PASSAGE });
  const ranges = [], pistes = [], erreurs = []; let rien = 0, cherches = 0, reportes = 0;
  const essai = (c) => ({ ...(etat[c.cle] || {}), n: ((etat[c.cle] || {}).n || 0) + 1, le: jourDe(Date.now()) });
  for (const c of liste) {
    if (Date.now() > finA - 6000) { reportes++; continue; }
    cherches++;
    try {
      // 1er essai en production (08/12) : un seul débit lisait tous ses mails en 30 s ; chaque débit a maintenant sa part du
      // temps et reprend au passage suivant là où il s'est arrêté (mails déjà lus gardés)
      const avant = etat[c.cle] || {};
      const { trouve, vus, complet, coupee, echecs, illisibles } = await chercher(at, c, { fin: Math.min(finA - 6000, Date.now() + 10000), textePDF: pj.textePDF, listerPJ: pj.listerPJ, exclus, deja: avant.encours || {} });
      const passes = ((avant.encours || {}).passes || 0) + 1;
      // relecture : un débit qui ne finit jamais (5 passages) est arrêté : piste « à vérifier », jamais rangé
      if (!complet && passes < 5) { etat[c.cle] = { ...avant, encours: { vus, trouve, echecs, illisibles, passes } }; reportes++; continue; }
      const { encours, ...sans } = avant; void encours;
      etat[c.cle] = sans;
      if (complet && !trouve.length && !illisibles.length && !coupee) { rien++; etat[c.cle] = essai(c); continue; }
      const dest = dossierPour({ ...c, date: c.entite !== 'LMNP' && trouve[0] && trouve[0].date ? trouve[0].date : c.date }, fraisDu); // société : frais du mois de la pièce
      const x = trouve[0] || illisibles[0];
      const pourquoi = !complet ? 'recherche jamais finie en 5 passages : à vérifier' : illisibles.length ? `${illisibles.length} mail(s) illisible(s) : à vérifier` : coupee ? 'recherche coupée (plus de 50 mails) : à vérifier' : trouve.length > 1 ? 'plusieurs pièces possibles' : !x.date ? 'date de la pièce à vérifier (aucune ou plusieurs dans la fenêtre)' : !dest ? 'dossier de la société inconnu' : null;
      if (pourquoi) {
        const p = { debit: `${c.date} ${c.montant.toFixed(2)} € ${c.marchand}`, compte: c.compte, pourquoi, mails: [...trouve, ...illisibles].map((t) => ({ sujet: t.sujet, recu: t.recu, lien: t.lien, ...(t.illisible ? { illisible: true } : {}) })) };
        pistes.push(p); etat[c.cle] = { ...essai(c), pistes: p.mails, pourquoi };
        continue;
      }
      if (!dest) continue; // (déjà écarté ci-dessus : pourquoi)
      if (Date.now() > finA - 4000) { etat[c.cle] = { ...avant, encours: { vus, trouve, echecs, illisibles, passes } }; reportes++; continue; } // rangé au prochain passage
      const r = await g(at, x.corps ? `/me/messages/${encodeURIComponent(x.id)}/$value` : `/me/messages/${encodeURIComponent(x.id)}/attachments/${encodeURIComponent(x.pj)}/$value`);
      if (r.status === 404) { reportes++; continue; } // mail déplacé depuis : son id a changé, nouvelle recherche au prochain passage (pas un essai)
      if (!r.ok) throw new Error((x.corps ? 'mail ' : 'pièce jointe ') + r.status);
      const buf = Buffer.from(await r.arrayBuffer());
      // relecture : la même pièce déjà rangée dans ce dossier sous un autre nom (même taille) n'est pas copiée une 2e fois
      const dossierApi = `/me/drive/root:/${dest.dossier.split('/').map(encodeURIComponent).join('/')}:/children?$select=name,size&$top=999`;
      const deja = await g(at, dossierApi).then((r) => (r.ok ? r.json() : { value: [] }));
      const meme = (deja.value || []).find((f) => f.size === buf.length);
      const nom = nomPiece(c, /** @type {string} */ (x.date), { corps: x.corps, ext: x.corps ? '.eml' : '.pdf', entite: dest.entite });
      const envoye = meme ? { nom: meme.name, webUrl: '', deja_range: true } : await pj.envoyerOneDrive(at, dest.dossier, nom, buf);
      ranges.push({ debit: `${c.date} ${c.montant.toFixed(2)} € ${c.marchand}`, nom: envoye.nom, dossier: dest.dossier, lien: envoye.webUrl, deja: !!envoye.deja_range, aClasser: !dest.sur });
      etat[c.cle] = { ...essai(c), range: `${dest.dossier}/${envoye.nom}`, ...(dest.sur ? {} : { aClasser: true }), ...(meme ? { deja: true } : {}) };
      await ecrire();
    } catch (err) {
      if (err.reconnect) { await ecrire().catch(() => {}); throw err; }
      erreurs.push(`${c.date} ${c.marchand} : ${String(err.message).slice(0, 120)}`);
      etat[c.cle] = { ...essai(c), erreur: String(err.message).slice(0, 120) };
    }
  }
  await ecrire();
  return { ok: true, an, cherches, ranges, pistes, rien, reportes, erreurs, reste: cibles(pointage, etat, { max: 9999, tous: true }).length };
}
