// Cœur de Mon QG — reconnaître qu'il s'agit de la même chose, même formulée autrement.
// Règle : deux formulations de la même chose donnent la même « empreinte » (mots utiles, sans accents, verbes ramenés
// à un seul mot). La similarité de deux empreintes décide : même chose (on met à jour), doute (question Oui/Non),
// autre chose (on crée). Aucune IA ici : le résultat est toujours le même pour les mêmes mots.

import crypto from 'node:crypto';
import { PRENOM } from '../_config.js';

export const SEUIL_MEME = 0.9; // à partir d'ici : c'est la même chose, on met à jour (TAC3, 08/12/2026 : 0,8 → 0,9)
export const SEUIL_DOUTE = 0.5; // entre les deux : question Oui/Non

const VIDES = new Set(`le la les l un une des du de d au aux et ou a à en est sont pour par sur sous dans avec sans pas plus
que qui quoi ce cet cette ces mon ma mes ton ta tes son sa ses notre nos votre vos leur leurs je j tu il elle on nous vous ils
elles me m te t se s y lui moi toi faut faire fais fait il-faut bien très tres chez vers entre apres après avant aujourd
aujourdhui hui demain soir matin midi aprem semaine prochain prochaine encore deja déjà stp merci svp mr m mme monsieur madame`.split(/\s+/));

// Verbes qui veulent dire la même action → un seul mot. Le premier de chaque liste est le mot retenu.
const SYNONYMES = [
  ['appeler', 'appel', 'appelle', 'telephoner', 'tel', 'phoner', 'joindre', 'rappeler', 'rappel'],
  ['ecrire', 'mail', 'mailer', 'email', 'envoyer', 'envoi', 'repondre', 'reponse', 'message', 'sms', 'texto'],
  ['relancer', 'relance', 'relances', 'redemander', 'recontacter'],
  ['demander', 'demande', 'solliciter', 'questionner'],
  ['payer', 'paiement', 'regler', 'reglement', 'virer', 'virement'],
  ['rdv', 'rendezvous', 'rendez-vous', 'reunion', 'meeting', 'visio', 'call', 'point'],
  ['deposer', 'depot', 'retour', 'retours', 'renvoyer', 'retourner'],
  ['verifier', 'controler', 'checker', 'regarder', 'consulter', 'lire', 'relire'],
  ['signer', 'signature'],
  ['acheter', 'achat', 'commander', 'commande'],
  ['preparer', 'prepa', 'preparation'],
  ['facture', 'factures', 'facturation']
];
// Abréviations courantes de Franck → mots complets (« TH Arles » = « taxe d'habitation Arles »).
const ABREV = { th: 'taxe habitation', tf: 'taxe fonciere', ag: 'assemblee generale', rib: 'rib', ndf: 'note frais' };
const SYN = new Map();
for (const liste of SYNONYMES) for (const m of liste) SYN.set(m, liste[0]);

export function sansAccents(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
}

// Mots utiles d'une phrase, ramenés à une forme unique (pluriel simple retiré, synonymes regroupés).
export function mots(s) {
  const brut = sansAccents(s).toLowerCase()
    .replace(/(^|\s)(re|tr|fw|fwd)\s*:/g, ' ')
    .replace(/[’'`]/g, ' ')
    .replace(/[^a-z0-9@.\-\s]/g, ' ')
    .replace(/\b(th|tf|ag|rib|ndf)\b/g, (a) => ABREV[a])
    .split(/\s+/);
  const out = [];
  for (let m of brut) {
    m = m.replace(/^[.\-]+|[.\-]+$/g, '');
    if (!m || VIDES.has(m)) continue;
    if (/^\d+$/.test(m) && m.length < 2) continue;
    if (SYN.has(m)) m = SYN.get(m);
    else if (m.length > 4 && m.endsWith('s') && !m.endsWith('ss')) m = m.slice(0, -1);
    if (SYN.has(m)) m = SYN.get(m);
    if (m.length < 2) continue;
    if (!out.includes(m)) out.push(m);
  }
  return out;
}

// Empreinte : les mots utiles triés. Même empreinte = même chose, quel que soit l'ordre des mots.
export function empreinte(s) {
  return mots(s).sort().join(' ');
}

export function hash(s, n = 16) {
  return crypto.createHash('sha256').update(String(s)).digest('hex').slice(0, n);
}

// Similarité de deux phrases (0 à 1). Les mots rares (noms propres, numéros) pèsent plus que les verbes.
export function similarite(a, b) {
  const A = new Set(mots(a));
  const B = new Set(mots(b));
  if (!A.size || !B.size) return 0;
  const poids = (m) => (/\d/.test(m) ? 3 : SYNONYMES.some((l) => l[0] === m) ? 0.6 : m.length >= 5 ? 1.5 : 1);
  let commun = 0;
  let total = 0;
  for (const m of new Set([...A, ...B])) {
    const p = poids(m);
    total += p;
    if (A.has(m) && B.has(m)) commun += p;
  }
  // un titre entièrement contenu dans l'autre (« Appeler Fabien » / « Appeler Fabien pour le volet ») compte fort
  const petit = A.size <= B.size ? A : B;
  const grand = petit === A ? B : A;
  const inclus = [...petit].every((m) => grand.has(m)) && petit.size >= 2;
  const j = total ? commun / total : 0;
  return inclus ? Math.max(j, 0.85) : j;
}

// 03/12 : noms propres d'une phrase (Binance, AG2R, GPE, n° de dossier…) : un nom propre en commun suffit à soupçonner
// un doublon même quand le reste est formulé tout autrement (« Retire tes actifs de Binance » / « Vider le compte Binance »).
// Le premier mot n'en est un que s'il est suivi de « : » ou écrit en capitales (sinon c'est un verbe : « Réponds… »).
export function nomsPropres(s) {
  const out = new Set();
  const brut = String(s || '').replace(/[’'`]/g, ' ').split(/\s+/).filter(Boolean);
  brut.forEach((w, i) => {
    const deuxPoints = /:$/.test(w) || brut[i + 1] === ':';
    const m = w.replace(/[^\p{L}\p{N}]/gu, '');
    if (m.length < 3) return;
    const capitales = /^[\p{Lu}\d]+$/u.test(m) && /\p{Lu}/u.test(m);
    const nombre = /^\d{3,}$/.test(m) && !/^(19|20)\d\d$/.test(m);
    const majuscule = /^\p{Lu}/u.test(m);
    if (nombre || capitales || (majuscule && (i > 0 || deuxPoints))) out.add(sansAccents(m).toLowerCase());
  });
  return out;
}
const VIDES_PROPRES = new Set([sansAccents(PRENOM).toLowerCase(), 'mon', 'qg', 'claude', 'eur', 'ttc', 'mail']);
export function nomPropreCommun(a, b) {
  const B = nomsPropres(b);
  return [...nomsPropres(a)].some((m) => B.has(m) && !VIDES_PROPRES.has(m));
}

// 08/12 (relecture G1) : marques qui distinguent deux choses du même nom (« loyer 1 » / « loyer 2 », « SCI A » / « SCI B »,
// « n°1 » / « n°2 ») : nombres et lettres capitales isolées. mots() retire chiffre seul et lettre seule, la similarité ne les voit pas.
export function marques(s) {
  const out = [];
  for (const w of String(s || '').replace(/(^|[^\p{L}])\p{L}[’'`]/gu, '$1 ').split(/[^\p{L}\p{N}]+/u)) {
    if (/\d/.test(w)) out.push(w.toLowerCase().replace(/^0+(?=\d)/, ''));
    else if (/^[A-Z]$/.test(w)) out.push(w.toLowerCase());
  }
  return out.sort().join(' ');
}
export const marquesDifferentes = (a, b) => marques(a) !== marques(b);
// Clé unique d'une tâche ouverte : l'empreinte + les marques (« Payer loyer 2 » ne retombe plus sur « Payer loyer 1 »).
// C85 : empreinte, marques et cleTexte NE lisent PAS formesCommunes : les clés gardées en base ne changent jamais.
export const cleTexte = (s) => [empreinte(s), marques(s)].filter(Boolean).join(' #');

// ---------- C85 : comparaison seulement (comparer, pairesRessemblantes, rattachement des rendez-vous) ----------
// Heures et dates ramenées à une forme commune : 14h, 14 h, 14h00, 14:00 → « 14h00 » ; 05/12, 2026-12-05 → « 5j12 », l'année
// écrite gardée à part (« an2026 ») ; « 1/2 » (deux chiffres seuls, sans année) reste une fraction ; « Appartement 3 : » n'est
// pas une heure ; une durée suivie d'un mot (« 2 heures ») n'est pas touchée.
const AN = (a) => (a ? ` an${a.length === 2 ? '20' + a : a}` : '');
const jourMois = (j, m, a, avecAn) => (Number(j) >= 1 && Number(j) <= 31 && Number(m) >= 1 && Number(m) <= 12 ? ` ${Number(j)}j${Number(m)}${avecAn ? AN(a) : ''} ` : null);
function formes(s, avecAn) {
  return String(s || '')
    .replace(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g, (x, a, m, j) => jourMois(j, m, a, avecAn) || x)
    .replace(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/g, (x, j, m, a) => (!a && j.length === 1 && m.length === 1 ? x : jourMois(j, m, a, avecAn) || x))
    .replace(/\b(\d{1,2}):(\d{2})\b/g, (x, h, mm) => ` ${Number(h)}h${mm} `)
    .replace(/\b(\d{1,2})\s*h\s*(\d{2})?(?![\p{L}\d])/giu, (x, h, mm) => ` ${Number(h)}h${mm || '00'} `);
}
/** Texte à comparer (sans les années des dates : l'année est jugée à part, voir marquesEgales). */
export const formesCommunes = (s) => formes(s, false);
const marquesComparees = (s) => {
  const l = marques(formes(s, true)).split(' ').filter(Boolean);
  return { an: l.filter((x) => /^an\d+$/.test(x)).join(' '), autres: l.filter((x) => !/^an\d+$/.test(x)).join(' ') };
};
/** Mêmes marques ? L'année d'une date ne compte que si les DEUX titres en écrivent une. */
export function marquesEgales(a, b) {
  const A = marquesComparees(a), B = marquesComparees(b);
  return A.autres === B.autres && (!A.an || !B.an || A.an === B.an);
}
// C85 (cahier TAC9, décision du 09/12) : mêmes mots une fois retirés les nombres, les dates et les lettres isolées, mais pas le
// même nombre, la même date ou la même lettre (« Facture EDF 2025 » / « 2026 », « lot 12 » / « lot 14 », « avant le 15/12/2025 » /
// « 15/12/2026 », « SCI A » / « SCI B ») : deux choses DIFFÉRENTES, sans fusion ni question, quel que soit l'avis du juge.
// Seulement si les DEUX titres portent une marque (« 2 photos » / « les photos » reste au juge) ; des mots en plus : rien de décidé.
const motsSansMarques = (s) => mots(formesCommunes(s)).filter((m) => !/\d/.test(m)).sort().join(' ');
export function autreMarque(a, b) {
  const A = marquesComparees(a), B = marquesComparees(b);
  return !!(A.autres || A.an) && !!(B.autres || B.an) && !marquesEgales(a, b) && motsSansMarques(a) === motsSansMarques(b);
}
/** Similarité de deux titres pour la comparaison (heures et dates sous leur forme commune). */
export const similariteComparee = (a, b) => similarite(formesCommunes(a), formesCommunes(b));

// Verdict pour une nouvelle chose face aux choses ouvertes du même genre.
// Renvoie { verdict: 'meme' | 'doute' | 'nouveau', element, score }.
export function comparer(texte, existants, lireTexte = (x) => x.titre) {
  let meilleur = null;
  let score = 0;
  for (const e of existants || []) {
    if (autreMarque(texte, lireTexte(e))) continue; // C85 : une autre chose, jamais comparée
    const s = similariteComparee(texte, lireTexte(e));
    if (s > score) { score = s; meilleur = e; }
  }
  if (meilleur && score >= SEUIL_MEME && marquesEgales(texte, lireTexte(meilleur))) return { verdict: 'meme', element: meilleur, score };
  if (meilleur && score >= SEUIL_DOUTE) return { verdict: 'doute', element: meilleur, score };
  // 03/12 : même nom propre (Binance, AG2R…) : doute, que l'IA tranche (juge.js) avant de déranger Franck
  const parNom = (existants || []).find((e) => nomPropreCommun(texte, lireTexte(e)) && !autreMarque(texte, lireTexte(e)));
  if (parNom) return { verdict: 'doute', element: parNom, score: similariteComparee(texte, lireTexte(parNom)), parNom: true };
  return { verdict: 'nouveau', element: null, score };
}

// Nom court d'un contact pour les clés (« Vanessa Soubrier (Fideliance) » → « vanessa soubrier fideliance »).
export function contactCle(c) {
  const adr = String(c || '').match(/[\w.+-]+@[\w.-]+/);
  if (adr) return adr[0].toLowerCase();
  return mots(c).join(' ');
}

// C150 (15/12) : deux tâches réunies = le texte ajouté est toujours gardé ; trop long, c'est l'ancien texte qui est raccourci
// (avant : coupe à 600 caractères, l'ajout disparaissait quand l'ancien texte était long).
export const DETAIL_REUNI_MAX = 2000;
/** @param {string | null | undefined} ancien @param {string} ajout */
export function joindreDetail(ancien, ajout) {
  const a = String(ancien || '').trim(), b = String(ajout || '').trim().slice(0, DETAIL_REUNI_MAX - 10);
  if (!a) return b;
  const place = DETAIL_REUNI_MAX - b.length - 3;
  return (a.length <= place ? a : a.slice(0, Math.max(0, place - 1)).trimEnd() + '…') + ' · ' + b;
}
