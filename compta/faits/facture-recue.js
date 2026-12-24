// Lot achats-fci-lecture-1 (24/12/2026, fiche docs/lancements/LOT-achats-fci-lecture-1.json, relue « pro » avant le code) : facture
// REÇUE par une société (achat) lue une fois et rangée en FAITS (api/_faits.js), sur le texte « pdftotext -layout » envoyé par le robot
// « Journal de banque ». Valeurs IMPRIMÉES seulement ; le nom du fichier n'est jamais une source.
//   1 fait « facture-recue » en position 0 : montant = TTC, date = date de la facture, champs { etiquette facture ou avoir, numero, ht,
//     tva, taux_centiemes, fournisseur_tva, client_tva, mention_tva, mention_imprimee, modele } ; puis 1 fait par ligne (positions
//     1…n) : libellé imprimé, montant H.T., champs { etiquette ligne, au_imprime = date « clôturant au » }.
// Deux modèles lus, reconnus par leurs titres de colonnes : « tableau » (N° facture | Date facture | N° client ; une seule ligne
// chiffrée) et « honoraires » (lignes lues par lireFactureHonoraires, partagée avec la société sœur, jamais modifiée ici).
// Fournisseur et client = n° de TVA derrière l'étiquette propre au modèle (CGI ann. II art. 242 nonies A : les deux n° sont obligatoires),
// clé contrôlée ; jamais le nom (souvent dans l'image du logo). La mention sur la TVA (encaissements, débits) est gardée telle quelle :
// la date de déduction (CGI art. 269-2 et 271) dépend aussi de la nature de l'achat et du paiement, ce module n'en déduit rien.
// Tout échec = document « à prouver », raison en liste fermée, jamais une valeur réparée. Signaux (jeu, non bloquants) : date du nom
// différente, hors exercice, avoir de montants opposés.
// LIMITES : (1) les contrôles d'ensemble ne voient qu'UN dossier : le lot des écritures doit dédoublonner et chercher les avoirs
// d'un exercice à l'autre avant toute charge ou TVA ; (2) un scan qui porte déjà une couche de texte ne se distingue pas d'un PDF ordinaire ;
// (3) un PDF déjà rangé, retiré du dossier plus de deux exercices ou jamais contrôlé, puis remis, dont le texte serait extrait autrement :
// l'ajout seul refuse l'envoi (rien n'est écrit) ; il faut alors une nouvelle version du lecteur.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait } from '../../api/_faits.js';
import { lireFactureHonoraires } from './pieces-entite.js';

const req = createRequire(import.meta.url);
export const VERSION_FACTURE_RECUE = req('../../config/lecteurs.json').facturerecue;
const TYPE = 'facture-recue';
const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');

export const RAISONS_RECUES = {
  modele: 'facture reçue : modèle non reconnu (aucune valeur rangée)',
  scan: 'facture reçue : lue sur un scan',
  pages: 'facture reçue : plusieurs pages',
  numero: 'facture reçue : n° de facture non lu (ou lu plusieurs fois)',
  date: 'facture reçue : date non lue, impossible ou lue plusieurs fois',
  fournisseur: 'facture reçue : n° de TVA du fournisseur absent, faux, ou contredit par un autre n°',
  destinataire: 'facture reçue : n° de TVA du client absent ou d\'une autre société',
  montants: 'facture reçue : HT, TVA ou TTC non lus, nuls ou imprimés avec deux valeurs',
  somme: 'facture reçue : HT + TVA différent du TTC',
  taux: 'facture reçue : taux de TVA absent, multiple, non légal, ou TVA différente de HT × taux',
  lignes: 'facture reçue : lignes non lues, ou différentes du total HT',
  net: 'facture reçue : net à payer différent du TTC (acompte ou solde)',
  avoir: 'facture reçue : avoir ou montant négatif (écriture non prévue)',
  autre: 'facture reçue : rectificative, duplicata, proforma, devis ou bon de commande',
  devise: 'facture reçue : autre devise que l\'euro imprimée',
  mention: 'facture reçue : mention sur la TVA contradictoire ou inconnue',
  nom: 'facture reçue : n° du nom du fichier différent du texte',
  double: 'facture reçue : n° en double chez ce fournisseur (contenus différents)',
  doublon: 'facture reçue : doublon possible (même fournisseur, date, montants et lignes, n° différent)'
};
/** signaux du jeu, jamais bloquants */
export const SIGNAUX_RECUES = { nom: 'date du nom du fichier différente de la date imprimée', exercice: 'datée d\'un autre exercice que le dossier', avoir: 'avoir de montants opposés' };

const ESP = '[ \\u00a0\\u202f]';
// montant français entier : milliers séparés par une espace, virgule, deux décimales ; jamais un morceau d'un nombre plus long
const MT = String.raw`(?<![\d.,])-?\d{1,3}(?:${ESP}\d{3})*,\d\d(?![\d.,])`;
const centimes = (/** @type {string} */ s) => Number(s.replace(/[^\d-]/g, '')) || 0;
const iso = (/** @type {string | null | undefined} */ d) => {
  const m = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(String(d || '')); if (!m) return null;
  const r = `${m[3]}-${m[2]}-${m[1]}`, j = new Date(`${r}T00:00:00Z`);
  return !Number.isNaN(j.getTime()) && j.toISOString().slice(0, 10) === r ? r : null;
};
const uniq = (/** @type {any[]} */ l) => [...new Set(l)];
/** la seule valeur, même imprimée plusieurs fois ; sinon null @template T @param {T[]} l @returns {T | null} */
const seule = (l) => (uniq(l).length === 1 ? l[0] : null);

const TVA_FR = String.raw`FR${ESP}?\d\d${ESP}?\d{3}${ESP}?\d{3}${ESP}?\d{3}(?!\d)`; // ni IBAN (suite plus longue), ni identifiant de prélèvement
// autre n° de TVA de l'Union (ou du Royaume-Uni) : préfixe du pays puis 7 chiffres au moins ; cherché seulement sur une ligne qui dit « TVA »
const TVA_UE = /(?<![A-Za-z0-9])(?:AT|BE|BG|CY|CZ|DE|DK|EE|EL|ES|FI|GB|HR|HU|IE|IT|LT|LU|LV|MT|NL|PL|PT|RO|SE|SI|SK|XI) ?(?!\d\d\.\d\d\.\d{4}(?!\d))[A-Z]?\d(?:[ .]?\d){6,}/;
const compact = (/** @type {string} */ s) => s.replace(/[\s\u00a0\u202f]/g, '');
const cleTvaJuste = (/** @type {string} */ n) => (12 + 3 * (Number(n.slice(4)) % 97)) % 97 === Number(n.slice(2, 4));

/** textes qui suivent CHAQUE étiquette, jusqu'à la fin de la ligne (deux étiquettes sur une ligne = deux textes) @param {string[]} lignes @param {RegExp} etiquette */
const suites = (lignes, etiquette) => lignes.flatMap((l) => [...l.matchAll(new RegExp(etiquette.source, `${etiquette.flags}g`))]
  .map((m) => l.slice(/** @type {number} */ (m.index) + m[0].length).replace(/^[\s:]+/, '')));
/** montant après une étiquette, seul jusqu'à la fin de la ligne ; null si absent, mal formé, ou deux valeurs @param {string[]} lignes @param {RegExp} etiquette */
function total(lignes, etiquette) {
  const vus = suites(lignes, etiquette).map((s) => { const m = new RegExp(`^(${MT})\\s*(?:€|EUR)?\\s*$`).exec(s); return m ? centimes(m[1]) : null; });
  return seule(vus);
}
/** n° de TVA français derrière une étiquette (toujours le même), sans espace ; sinon null @param {string[]} lignes @param {RegExp} etiquette */
const tvaApres = (lignes, etiquette) => seule(suites(lignes, etiquette).map((s) => { const m = new RegExp(`^${TVA_FR}`).exec(s); return m ? compact(m[0]) : null; }));

/** formes connues de la mention sur la TVA */
const MENTIONS = [
  { sorte: 'encaissements', re: /TVA acquitt[ée]e apr[èe]s encaissement|TVA sur les encaissements(?:\s*\/\s*Prestations? de services?)?/gi },
  { sorte: 'debits', re: /TVA (?:acquitt[ée]e )?(?:d['’]apr[èe]s|sur) les d[ée]bits|Option pour le paiement de la taxe d['’]apr[èe]s les d[ée]bits/gi }
];
// une forme connue niée dit le contraire de ses mots : dans sa phrase, ou juste derrière elle, TOUT mot de négation la rend inconnue (jamais
// devinée) ; seule l'absence d'escompte, phrase voisine courante et souvent sans point, est mise de côté avant de chercher
const NIE = /\b(?:pas|sans|aucune?|non|ni|sauf|hors|jamais|plus|n[ée]ant|absence|objet)\b|\b(?:renon[cç]|refus|r[ée]vo[cq]|d[ée]non[cç]|abandon)/i;
const ESCOMPTE = /(?:\bn(?:e |['’])[^.;]{0,25}|\b)(?:pas|sans|aucun|non|ni)\s+(?:d['’]|de |l['’])?escompte(?: (?:accord[ée]|consenti|pour (?:r[èe]glement|paiement) anticip[ée]))?|\bescompte\s*:?\s*(?:n[ée]ant|aucun|non)\b/gi;
function lireMention(/** @type {string} */ t) {
  const plat = t.replace(/\s+/g, ' ');
  let reste = plat, nie = false; /** @type {string[]} */ const sortes = [], textes = [];
  for (const { sorte, re } of MENTIONS) for (const m of plat.matchAll(re)) {
    const i = /** @type {number} */ (m.index);
    // devant : jusqu'au dernier point ou point-virgule suivi d'une majuscule (150 caractères au plus) ; derrière : 40 caractères, sans s'arrêter au point
    const avant = plat.slice(Math.max(0, i - 150), i).split(/[.;] (?=[A-ZÀ-Þ]|$)/).at(-1) || '', apres = plat.slice(i + m[0].length, i + m[0].length + 60);
    if (NIE.test(avant.replace(ESCOMPTE, ' ')) || NIE.test(apres.replace(ESCOMPTE, ' ').slice(0, 40))) nie = true;
    sortes.push(sorte); textes.push(m[0]); reste = reste.replace(m[0], ' ');
  }
  const inconnue = nie || /\bencaissements?\b|\bd[ée]bits\b|\b(?:TVA|taxe)\b[^.]{0,40}\bd[ée]bit\b/i.test(reste), s = uniq(sortes);
  return { sorte: s.length > 1 ? 'contradictoire' : inconnue ? 'inconnue' : s[0] || 'aucune', imprimee: uniq(textes).join(' | ') || null, sure: s.length < 2 && !inconnue };
}

/** @typedef {{ libelle: string, ht: number, au: string | null }} Ligne */
/** nombre isolé dans une colonne (quantité ou prix), avec ou sans décimales */
const NOMBRE_SEUL = /\s{2,}\d+(?:[.,]\d+)?(?=\s|$)/;
/** modèle « tableau » : une seule ligne chiffrée ; tout le texte du tableau est alors le sien @param {string[]} L @returns {{ lignes: Ligne[], taux: number | null } | null} */
function lignesTableau(L) {
  const i0 = L.findIndex((l) => /\bD[ée]signation\b.*\bMontant\s*$/.test(l)), i1 = L.findIndex((l) => /Total EUR HT/.test(l));
  if (i0 < 0 || i1 < i0) return null;
  const col = L[i0].search(/D[ée]signation/), bloc = L.slice(i0 + 1, i1).filter((l) => l.trim());
  const chiffrees = bloc.filter((l) => /\d[.,]\d/.test(l) || NOMBRE_SEUL.test(l.trimStart()));
  if (chiffrees.length !== 1) return null;
  const m = new RegExp(String.raw`\s{2,}(\d{1,6},\d\d)\s+(?:\S+\s+)?(${MT})\s+(\d{1,2}(?:,\d{1,2})?)\s{2,}(${MT})\s*$`).exec(chiffrees[0]);
  if (!m) return null;
  const qte = centimes(m[1]), prix = centimes(m[2]), ht = centimes(m[4]);
  if (Math.round((qte * prix) / 100) !== ht) return null;
  // texte à cheval sur la colonne, même quand la coupe tombe sur une espace : jamais un libellé coupé
  if (bloc.some((l) => [...l.matchAll(/\S+(?:\s\S+)*/g)].some((c) => c.index < col && c.index + c[0].length > col))) return null;
  const libelle = bloc.map((l) => (l === chiffrees[0] ? l.slice(0, m.index) : l).slice(col).trim()).filter((x) => x).join(' ').replace(/\s+/g, ' ');
  return libelle ? { lignes: [{ libelle, ht, au: null }], taux: Math.round(Number(m[3].replace(',', '.')) * 100) } : null;
}
/** tableau « Détail montant TVA » : une seule ligne de taux, base = HT, TVA = total ; absent = rien à dire @param {string[]} L @param {number | null} ht @param {number | null} tva @param {number | null} taux */
function detailTvaJuste(L, ht, tva, taux) {
  const i = L.findIndex((l) => /Base TVA\s+Montant TVA/.test(l));
  if (i < 0) return !L.some((l) => /D[ée]tail montant TVA/i.test(l));
  /** @type {string[]} */ const suite = [];
  for (const l of L.slice(i + 1)) { if (!l.trim()) continue; if (!new RegExp(MT).test(l)) break; suite.push(l); if (/^\s*Total\b/.test(l)) break; }
  const detail = suite.filter((l) => !/^\s*Total\b/.test(l)), tot = suite.filter((l) => /^\s*Total\b/.test(l));
  if (detail.length !== 1 || tot.length > 1) return false;
  const d = new RegExp(String.raw`^\s*\S+\s+(\d{1,2}(?:,\d{1,2})?)\s{2,}(${MT})\s+(${MT})\s+(${MT})\s*$`).exec(detail[0]);
  if (!d || Math.round(Number(d[1].replace(',', '.')) * 100) !== taux || centimes(d[3]) !== ht || centimes(d[4]) !== tva) return false;
  const v = tot.length ? (tot[0].match(new RegExp(MT, 'g')) || []).map(centimes) : null;
  return !v || (v.length === 3 && v[1] === ht && v[2] === tva);
}

/**
 * Modèle « honoraires » : lignes lues par la fonction partagée. Quantité ou Prix remplis (le nombre finirait dans le libellé) ou date
 * « clôturant au » impossible = lignes non lues ; formes = montants écrits comme au total. Seuls les refus qui parlent des lignes
 * comptent : n°, date, taux et totaux ont leur propre contrôle, plus strict. @param {string} t @param {string[]} L
 * @returns {{ lignes: Ligne[] | null, formes: boolean }}
 */
function lignesHonoraires(t, L) {
  const i0 = L.findIndex((l) => /^\s*Libellé\s.*Montant H\.T\./.test(l)), bloc = L.slice(i0 + 1, L.findIndex((l) => /^\s*Base H\.T\./.test(l)));
  const formes = !bloc.some((l) => /\d\.\d{3},\d\d/.test(l));
  const colonnes = bloc.some((l) => NOMBRE_SEUL.test(l.trimStart().replace(new RegExp(`(?:^|\\s{2,})${MT}\\s*$`), '')));
  const f = lireFactureHonoraires(t.replace(/\u202f/g, '\u00a0'));
  const refus = f.refus.some((x) => /ligne de facture|lignes de facture|sans libellé|avant la première/.test(x));
  const propres = f.lignes.length > 0 && f.lignes.every((l) => !/\d[.,]\d/.test(l.libelle.replace(/\d\d\/\d\d\/\d{4}/g, ''))
    && (l.cloture === null || iso(l.cloture.split('-').reverse().join('/')) !== null));
  return { formes, lignes: formes && !colonnes && !refus && propres ? f.lignes.map((l) => ({ libelle: l.libelle, ht: l.ht, au: l.cloture })) : null };
}
/** titre d'avoir : « Avoir… » en tête de ligne ou de colonne, « AVOIR », note d'avoir ou de crédit ; jamais le verbe d'une phrase @param {string} t */
const titreAvoir = (t) => /(?:^\s*|\s{2,})Avoirs?\b(?! (?:une?|des|[ée]t[ée]|acc[èe]s|droit|recours|lieu)\b)|\bAVOIRS?\b/m.test(t) || /(?:note|facture) d['’]avoir|notes? de cr[ée]dit|credit note/i.test(t);
/** net à payer (ou avoir) = TTC partout où il est imprimé, aucun acompte chiffré ; une étiquette sans valeur sur sa ligne est un doute, sauf la
 * case « Acompte » (vide sur le modèle) et « Avoir » (titre) @param {string} t @param {string[]} L @param {number | null} ttc */
function netJuste(t, L, ttc) {
  const nets = [...suites(L, /\b(?:Net|Reste|Solde|Total)\s+[àa]\s+(?:payer|r[ée]gler)\b|(?:^|\s{2,})[AÀ] (?:payer|r[ée]gler)\b|\bMontant (?:total )?d[ûu](?=[\s:]|$)/i),
    // suivie d'un texte sans chiffre (« à réception de facture »), l'étiquette est une phrase
    ...suites(L, /(?:^|\s{2,})[-–•*]?\s?(?:(?:Reste|RESTE|Solde|SOLDE|Montant|MONTANT|Net|NET|Total|TOTAL) (?:(?:restant |RESTANT )?(?:d[ûu]|D[ÛU])|(?:[àa]|[ÀA]) (?:devoir|DEVOIR))|(?:Montant|MONTANT) (?:[àa]|[ÀA]) (?:payer|r[ée]gler|PAYER|R[ÉE]GLER))(?=[\s:]|$)/)
      .filter((s) => !s || /\d/.test(s)).map((s) => s.replace(/^TTC[\s:]+/, '')),
    ...suites(L, /\s{2,}Avoir\b(?!\s+sur)/i).filter((s) => s)];
  // en tête de ligne ou de colonne : tout nombre qui suit compte (montant sans décimales, date), sauf un pourcentage ; ailleurs, un montant seulement
  const chiffre = (/** @type {string} */ s) => /[1-9]/.test(s.replace(/\d+(?:[.,]\d+)?\s*%/g, ''));
  const verses = suites(L, /\bAcomptes?\b|\bAvances?\b|\bArrhes\b|\bD[ée]j[àa] (?:r[ée]gl|pay|vers)[ée]s?/i).some((s) => chiffre(s) && /\d[.,]\d/.test(s))
    || suites(L, /(?:^|\s{2,})[-–•*]?\s?(?:Acomptes?|ACOMPTES?|Avances?|AVANCES?|Arrhes|ARRHES)(?=[\s:]|$)(?! et )/).some(chiffre)
    || suites(L, /(?:^|\s{2,})[-–•*]?\s?(?:Avances? vers[ée]es?|AVANCES? VERS[ÉE]ES?|D[ée]j[àa] (?:r[ée]gl|pay|vers)[ée]s?|D[ÉE]J[ÀA] (?:R[ÉE]GL|PAY|VERS)[ÉE]S?|(?:R[èe]glements?|Paiements?|Versements?) (?:re[çc]us?|effectu[ée]s?))(?=[\s:]|$)/).some((s) => !s || chiffre(s));
  const net = (/** @type {string} */ s) => { const m = new RegExp(`^(${MT})\\s*(?:€|EUR)?\\s*$`).exec(s); return m ? centimes(m[1]) : null; };
  return !verses && nets.every((s) => net(s) === ttc) && !/facture (?:d['’]acompte|de solde)/i.test(t);
}

/** modèle reconnu par ses titres ; deux modèles à la fois = aucun @param {string[]} L */
function modeleDe(L) {
  const a = (/** @type {RegExp} */ re) => L.some((l) => re.test(l));
  const tableau = a(/N° facture\s+Date facture\s+N° client/) && a(/Total EUR HT/) && a(/\bD[ée]signation\b.*\bMontant\s*$/);
  const honoraires = a(/^\s*Libellé\s.*Montant H\.T\./) && a(/^\s*Base H\.T\./) && a(/\bFacture N[°o]/);
  return tableau === honoraires ? null : tableau ? 'tableau' : 'honoraires';
}
const vide = () => ({ modele: /** @type {string | null} */ (null), etiquette: /** @type {string | null} */ (null), numero: /** @type {string | null} */ (null), date: /** @type {string | null} */ (null), dateImprimee: /** @type {string | null} */ (null),
  fournisseurTva: /** @type {string | null} */ (null), clientTva: /** @type {string | null} */ (null), ht: /** @type {number | null} */ (null), tva: /** @type {number | null} */ (null), ttc: /** @type {number | null} */ (null), taux: /** @type {number | null} */ (null),
  mention: /** @type {string | null} */ (null), mentionImprimee: /** @type {string | null} */ (null), lignes: /** @type {Ligne[]} */ ([]) });

/**
 * @param {string} texte @param {{ siren?: string | null, taux?: string[], ocr?: boolean }} [o] siren de la société, taux légaux
 *   (« 20 », « 5.5 »…), texte lu sur un scan
 */
export function lireFactureRecue(texte, o = {}) {
  // suites de plus de 400 espaces ou de 50 lignes vides raccourcies : jamais vues sur une facture, elles rendraient les recherches très lentes
  const t = String(texte || '').normalize('NFC').replace(/[^\S\n\f]{400,}/g, ' '.repeat(400)).replace(/\n(?:[^\S\n\f]*\n){50,}/g, '\n\n'), L = t.split(/\r?\n|\f/), R = RAISONS_RECUES;
  /** @type {string[]} */ const aProuver = [];
  const siren = String(o.siren || '').replace(/\D/g, '');
  if (siren.length !== 9) throw new Error('facture reçue : SIREN de la société absent');
  const lu = vide(), modele = lu.modele = modeleDe(L);
  if (o.ocr) aProuver.push(R.scan);
  if (!modele) return { ...lu, aProuver: [...aProuver, R.modele] };
  if (t.split('\f').filter((p) => p.trim()).length > 1) aProuver.push(R.pages);
  const T = modele === 'tableau';

  // n° et date
  /** @type {string[]} */ let nos, dates;
  if (T) {
    const iE = L.flatMap((l, i) => (/N° facture\s+Date facture\s+N° client/.test(l) ? [i] : []));
    const v = iE.map((i) => /^\s*(\S+)\s+(\S+)\s+(\S+)\s*$/.exec(L.slice(i + 1).find((l) => l.trim()) || ''));
    nos = v.map((m) => (m ? m[1] : '')); dates = v.map((m) => (m ? m[2] : ''));
  } else { nos = suites(L, /\bFacture N[°o]/).map((s) => s.split(/\s/)[0]); dates = suites(L, /\bDate(?: de (?:la )?facture)?\s*:/i).map((s) => s.split(/\s/)[0]); }
  if (nos.length === 1 && /^[A-Z]{0,4}\d{6,8}$/.test(nos[0])) lu.numero = nos[0]; else aProuver.push(R.numero);
  if (dates.length === 1) { lu.dateImprimee = dates[0]; lu.date = iso(dates[0]); }
  if (!lu.date) aProuver.push(R.date);

  // fournisseur et client : étiquettes propres au modèle
  const emetteur = tvaApres(L, T ? /\bCode TVA\b/ : /Notre N° TVA Intracommunautaire/), client = tvaApres(L, T ? /N° TVA Intracom(?!munautaire)/ : /N° TVA client/);
  const tousTva = uniq((t.match(new RegExp(`(?<![A-Za-z0-9])${TVA_FR}`, 'g')) || []).map(compact));
  const etranger = L.some((l) => /\b(?:TVA|VAT)\b/i.test(l) && TVA_UE.test(l));
  // SIRET imprimé = celui du fournisseur, sauf derrière une étiquette « client » (alors celui de la société)
  const sirenDe = (/** @type {RegExp} */ re) => suites(L, re).map((s) => (/^[\d \u00a0]+/.exec(s) || [''])[0].replace(/\D/g, '').slice(0, 9));
  const siretsEmetteur = sirenDe(/\bSIRET\b(?!\s+(?:du )?client)/i), siretsClient = sirenDe(/\bSIRET\s+(?:du )?client\b/i);
  const pasNous = (/** @type {string | null} */ n) => n !== null && n.slice(4) !== siren;
  const seuls = !etranger && tousTva.every((n) => n === emetteur || n === client);
  if (emetteur && cleTvaJuste(emetteur) && pasNous(emetteur) && emetteur !== client && seuls && siretsEmetteur.every((x) => x === emetteur.slice(4))) lu.fournisseurTva = emetteur;
  else aProuver.push(R.fournisseur);
  if (client && cleTvaJuste(client) && !pasNous(client) && siretsClient.every((x) => x === siren)) lu.clientTva = client; else aProuver.push(R.destinataire);

  // montants, taux
  [lu.ht, lu.ttc] = T ? [total(L, /Total EUR HT/), total(L, /Total EUR TTC/)] : [total(L, /Total H\.T\./), total(L, /Total T\.T\.C\./)];
  /** @type {boolean} */ let tauxSur;
  if (T) {
    const v = L.flatMap((l) => { const m = new RegExp(String.raw`^\s*TVA\s+(\d{1,2}(?:,\d{1,2})?)\s*%\s+(${MT})\s*$`).exec(l); return m ? [m] : []; });
    if (v.length === 1) { lu.taux = Math.round(Number(v[0][1].replace(',', '.')) * 100); lu.tva = centimes(v[0][2]); }
    tauxSur = v.length === 1 && detailTvaJuste(L, lu.ht, lu.tva, lu.taux);
  } else {
    lu.tva = total(L, /Total T\.V\.A\./);
    const pourcents = L.slice(L.findIndex((l) => /^\s*Base H\.T\./.test(l))).flatMap((l) => { const m = new RegExp(String.raw`^\s*(${MT})\s+(\d{1,2},\d\d)\s*%\s+(${MT})(?=\s|$)`).exec(l); return m ? [m] : []; });
    if (pourcents.length === 1) lu.taux = centimes(pourcents[0][2]);
    tauxSur = pourcents.length === 1 && centimes(pourcents[0][1]) === lu.ht && centimes(pourcents[0][3]) === lu.tva;
  }
  if (lu.ht === null || lu.tva === null || lu.ttc === null || lu.ttc === 0 || lu.ht === 0) aProuver.push(R.montants);
  else {
    if (lu.ht + lu.tva !== lu.ttc) aProuver.push(R.somme);
    if (lu.taux !== null && Math.round((Math.abs(lu.ht) * lu.taux) / 10000) !== Math.abs(lu.tva)) tauxSur = false;
  }
  if (!tauxSur || !(o.taux || []).some((x) => Math.round(Number(x) * 100) === lu.taux) || /\b293\s*B\b|autoliquidation|auto-liquidation|reverse charge/i.test(t)) aProuver.push(R.taux);

  // lignes
  /** @type {Ligne[] | null} */ let lignes;
  if (T) { const r = lignesTableau(L); lignes = r && r.taux === lu.taux ? r.lignes : null; }
  else { const r = lignesHonoraires(t, L); lignes = r.lignes; if (!r.formes) aProuver.push(R.montants); }
  if (lignes && lu.ht !== null && lignes.reduce((x, l) => x + l.ht, 0) === lu.ht) lu.lignes = lignes; else aProuver.push(R.lignes);

  // avoir (titre, ou montant négatif), net à payer, acompte
  const avoir = titreAvoir(t);
  lu.etiquette = avoir ? 'avoir' : 'facture';
  if (avoir || [lu.ht, lu.tva, lu.ttc, ...lu.lignes.map((l) => l.ht)].some((x) => x !== null && x < 0)) aProuver.push(R.avoir);
  if (!netJuste(t, L, lu.ttc)) aProuver.push(R.net);

  if (/rectificative|annule et remplace|duplicata|pro[- ]?forma|\bdevis\b|bon de commande/i.test(t)) aProuver.push(R.autre);
  if (/[$£¥]|\b(?:USD|GBP|CHF|CAD|JPY|AUD|yens?|dollars?|livres? sterling|francs? suisses?|SEK|DKK|NOK|couronnes? (?:su[ée]d|dan|norv|tch)[a-zéè]*)\b/i.test(t)) aProuver.push(R.devise);
  const m = lireMention(t);
  lu.mention = m.sorte; lu.mentionImprimee = m.imprimee;
  if (!m.sure) aProuver.push(R.mention);
  return { ...lu, aProuver: uniq(aProuver) };
}

/** @param {{ texte: string, octetsSha: string, nom: string, id: string, modifie?: string | null, origine?: string, cfg?: any }} f */
export function faitsFactureRecue(f) {
  if (!/^[0-9a-f]{64}$/.test(String(f.octetsSha))) throw new Error('facture reçue : empreinte du fichier invalide');
  const texte = String(f.texte || ''), ts = sha(texte), cfg = f.cfg || {};
  const lu = lireFactureRecue(texte, { siren: cfg.siren, taux: cfg.taux, ocr: f.origine === 'ocr' });
  const cle = (/** @type {number} */ position) => cleFait({ type: TYPE, sha: f.octetsSha, position, version: VERSION_FACTURE_RECUE });
  /** @type {[string, any][]} */ const faits = [];
  if (lu.modele) {
    const champs = Object.fromEntries(Object.entries({ etiquette: lu.etiquette, modele: lu.modele, numero: lu.numero, ht: lu.ht, tva: lu.tva, taux_centiemes: lu.taux, fournisseur_tva: lu.fournisseurTva, client_tva: lu.clientTva,
      mention_tva: lu.mention, mention_imprimee: lu.mentionImprimee, date_imprimee: lu.date ? null : lu.dateImprimee }).filter(([, v]) => v !== null));
    faits.push([cle(0), { ...(lu.ttc !== null ? { montant: lu.ttc } : {}), ...(lu.date ? { date: lu.date } : {}), texte_sha: ts, champs }]);
    lu.lignes.forEach((l, i) => faits.push([cle(i + 1), { libelle_imprime: l.libelle, montant: l.ht, texte_sha: ts, champs: { etiquette: 'ligne', ...(l.au ? { au_imprime: l.au } : {}) } }]));
  }
  const doc = /** @type {[string, any]} */ ([cleDoc(f.octetsSha, VERSION_FACTURE_RECUE), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: texte.split('\f').filter((p) => p.trim()).length, origine: f.origine === 'ocr' ? 'ocr' : 'texte', version_code: VERSION_FACTURE_RECUE, texte_sha: ts }]);
  return { doc, faits, aProuver: lu.aProuver };
}

/** lecture tirée des faits (sans relire le fichier) ; « cle » = clé du fait des totaux @param {[string, any][]} faits */
export function lectureFactureRecue(faits) {
  const de = (/** @type {string} */ k) => Number((/:o(\d+):[^:]+$/.exec(k) || ['', -1])[1]);
  const tete = faits.find(([k]) => de(k) === 0), base = { du: null, au: null, cle: /** @type {string | null} */ (null) };
  if (!tete) return { ...base, ...vide() };
  const v = tete[1], c = v.champs || {};
  const lignes = faits.filter(([k]) => de(k) > 0).sort((a, b) => de(a[0]) - de(b[0])).map(([, y]) => ({ libelle: y.libelle_imprime, ht: y.montant, au: (y.champs && y.champs.au_imprime) || null }));
  return { ...base, cle: tete[0], modele: c.modele ?? null, etiquette: c.etiquette ?? null, numero: c.numero ?? null, date: v.date ?? null, dateImprimee: c.date_imprimee ?? v.date ?? null, fournisseurTva: c.fournisseur_tva ?? null, clientTva: c.client_tva ?? null,
    ht: c.ht ?? null, tva: c.tva ?? null, ttc: v.montant ?? null, taux: c.taux_centiemes ?? null, mention: c.mention_tva ?? null, mentionImprimee: c.mention_imprimee ?? null, lignes };
}

const simple = (/** @type {string} */ s) => s.replace(/[\s-]/g, '').toUpperCase();
/** contrôle du nom (jamais une source) : n° du nom = n° lu ; n° non lu = déjà dit par la lecture @param {string} nom @param {any} lu */
export function nomFactureRecue(nom, lu) {
  if (!lu.numero) return [];
  const m = /(?:Facture|Avoir) (?:N° |[A-Z][a-z]+ )?([A-Z]{0,4}\d{6,8})\b/.exec(String(nom || ''));
  return m && simple(m[1]) === simple(lu.numero) ? [] : [RAISONS_RECUES.nom];
}

/**
 * Contrôles d'ensemble du dossier (ajoutés à x.a_prouver) et signaux non bloquants (x.signaux). Une copie (même fournisseur, même n°, mêmes
 * valeurs) est comptée une fois ; celle qui est gardée est la moins douteuse.
 * @param {{ x: any, lu: any }[]} lus @param {number} an
 */
export function controlesEnsembleRecues(lus, an) {
  const R = RAISONS_RECUES, id = (/** @type {any} */ l) => (l.fournisseurTva && l.numero ? `${l.fournisseurTva}|${simple(l.numero)}` : null);
  const corps = (/** @type {any} */ l) => JSON.stringify([l.fournisseurTva, l.date, l.ht, l.tva, l.ttc, l.lignes]);
  const valeurs = (/** @type {any} */ l) => JSON.stringify([corps(l), l.etiquette, l.taux, l.clientTva, l.mention]);
  /** @type {Set<string>} */ const copies = new Set();
  /** @type {Map<string, { x: any, lu: any }[]>} */ const groupes = new Map();
  for (const y of lus) { const k = id(y.lu); if (k) { const c = `${k}|${valeurs(y.lu)}`; groupes.set(c, [...(groupes.get(c) || []), y]); } }
  for (const g of groupes.values()) for (const { x } of g.sort((a, b) => a.x.a_prouver.length - b.x.a_prouver.length || a.x.doc.localeCompare(b.x.doc)).slice(1)) { copies.add(x.doc); x.copie = true; }
  const comptes = lus.filter(({ x }) => !copies.has(x.doc));
  for (const { x, lu } of comptes) {
    const autres = comptes.filter((y) => y.x !== x);
    if (id(lu) && autres.some((y) => id(y.lu) === id(lu))) x.a_prouver.push(R.double);
    if (id(lu) && lu.date && lu.ttc !== null && autres.some((y) => id(y.lu) && id(y.lu) !== id(lu) && corps(y.lu) === corps(lu))) x.a_prouver.push(R.doublon);
    const dateNom = (/^\d{4}-\d\d-\d\d(?= )/.exec(String(x.nom)) || [null])[0];
    /** @type {{ signal: string, doc?: string }[]} */ const signaux = [];
    if (dateNom && lu.date && dateNom !== lu.date) signaux.push({ signal: SIGNAUX_RECUES.nom });
    if (lu.date && lu.date.slice(0, 4) !== String(an)) signaux.push({ signal: SIGNAUX_RECUES.exercice });
    // avoir sans fournisseur sûr : signalé aussi (le doute se dit, rien n'est choisi)
    if (lu.ttc > 0) for (const y of autres) if (y.lu.ttc !== null && y.lu.ht === -lu.ht && y.lu.tva === -lu.tva && y.lu.ttc === -lu.ttc && (!y.lu.fournisseurTva || !lu.fournisseurTva || y.lu.fournisseurTva === lu.fournisseurTva)) signaux.push({ signal: SIGNAUX_RECUES.avoir, doc: y.x.doc });
    if (signaux.length) x.signaux = signaux;
  }
  return { copies: [...copies], manquants: [] };
}
