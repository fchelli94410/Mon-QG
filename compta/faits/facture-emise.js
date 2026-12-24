// Lot FCI-31d-1 (21/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-31d.md v2.1 relu « pro ») : facture ÉMISE par une
// entité (vente) lue une fois et rangée en FAITS (api/_faits.js). Texte « pdftotext -layout », ou OCR en colonnes pour un scan,
// envoyé par le robot « Journal de banque ». Valeurs IMPRIMÉES seulement, lues dans le TEXTE (jamais dans le nom du fichier,
// qui est fait d'après la date imprimée) :
//   1 fait « facture » : montant = Total TTC, date = date de la facture (jj/mm/aaaa, ou une seule lecture possible), reference = « Votre référence »,
//     tiers_imprime = client (1re ligne du bloc du destinataire), champs { etiquette "facture", numero, ht, tva, taux_centiemes,
//     siren_ok 0/1 }.
// v2 (lot ventes-lecture-1, 22/12/2026) : date sans deux chiffres lue si une seule lecture existe au calendrier, référence en plusieurs
// mots (les deux jamais sur un scan) ; Total HT contredit par tout le reste de la facture = Base HT imprimée (Total HT lu gardé : ht_bas_de_page, non bloquant).
// Deux modèles lus : tableur (en-tête « Date | Numéro de facture | Votre référence » puis la ligne des valeurs ; « Total HT »,
// « Total TVA », « Total TTC » ; taux sous « Taux TVA ») et « FACTURE N°n » (« Date d'émission : », « Référence client : »,
// « Facturé à : », « TVA (t%) », « Total TTC » ; HT = la seule valeur de la colonne « Montant HT » quand une seule ligne est imprimée).
// Contrôles (tout échec = document « à prouver », raison fermée) : SIREN de l'entité imprimé (CGI art. 242 nonies A : mentions
// obligatoires) ; n° et date lus une seule fois ; date jj/mm/aaaa (« 2/3/2025 » = ambiguë, « 1/31/2025 » = lue) ; client lu ; HT + TVA = TTC au
// centime ; TVA = HT × taux imprimé à 1 centime près ; taux légal (taux de la configuration de l'entité).
// Contrôles d'ensemble de l'exercice (controlesEnsemble) : copie (tout identique : un seul document compté), n° en double (contenus
// différents), doublon possible (n° différents, tout le reste identique), autre exercice, séquence (n° manquants, n° décroissant).
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait } from '../../api/_faits.js';

const req = createRequire(import.meta.url);
export const VERSION_FACTURE_EMISE = req('../../config/lecteurs.json').factureemise;
const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');

export const RAISONS_FACTURES = {
  siren: 'facture émise : SIREN de l\'entité non imprimé',
  numero: 'facture émise : n° de facture non lu (ou lu plusieurs fois)',
  date: 'facture émise : date de la facture non lue (ou lue plusieurs fois)',
  ambigue: 'facture émise : date ambiguë (jour et mois sans deux chiffres)',
  client: 'facture émise : client non lu',
  montants: 'facture émise : Total HT, TVA ou TTC non lus',
  somme: 'facture émise : HT + TVA différent du TTC',
  taux: 'facture émise : TVA différente de HT × taux imprimé, ou taux non légal',
  avoir: 'facture émise : avoir ou montant négatif imprimé (pas une facture de vente)',
  nom: 'facture émise : n° ou date du nom du fichier différents du texte',
  double: 'facture émise : n° en double (contenus différents)',
  doublon: 'facture émise : doublon possible (même client, date, référence et montants qu\'une autre facture de n° différent)',
  autre: 'facture émise : facture d\'un autre exercice que le dossier lu',
  ordre: 'facture émise : n° plus petit qu\'une facture plus ancienne (séquence non chronologique)',
  sansDate: 'facture émise : autre version du même n° sans date certaine (aucune version choisie)' // lot FCI-72b : posée par marquerSansDate, jamais par le lecteur
};

/**
 * Lot FCI-72b (fiche docs/lancements/LOT-FCI-72b.json, avis « pro ») : règle unique, appelée par ventesDuJeu (journal) et ventesControlees
 * (classement). Une version DATÉE d'un n° dont une autre version (de toute entrée de l'entité) n'a pas de date certaine reçoit
 * RAISONS_FACTURES.sansDate dans raisons (ajout) et dans aProuver (gardé s'il est déjà posé) : jamais créance, jamais désignée par un
 * encaissement (hors des raisons de version du lot 72a), jamais écrite.
 * @param {{ numero: string, date: string | null, aProuver: string | null, raisons?: string[] }[]} factures @param {Set<string>} sansDate
 */
export function marquerSansDate(factures, sansDate) {
  for (const f of factures) {
    if (!f.date || !sansDate.has(String(f.numero))) continue;
    f.raisons = [...(f.raisons || []).filter((r) => r !== RAISONS_FACTURES.sansDate), RAISONS_FACTURES.sansDate];
    f.aProuver = f.aProuver || RAISONS_FACTURES.sansDate;
  }
  return factures;
}

/** montant imprimé → centimes : milliers séparés par espace, virgule ou point (ou rien), décimale point ou virgule ; le séparateur
 * suivi de 2 chiffres en fin est la décimale, les autres séparent les milliers ; null si illisible @param {string} s */
export function montantImprime(s) {
  const t = String(s || '').replace(/[\s\u00a0\u202f€]|EUR/g, '');
  const m = /^(\d{1,3}(?:[.,]?\d{3})*|\d+)[.,](\d\d)$/.exec(t);
  if (!m) return /^\d+$/.test(t) ? Number(t) * 100 : null;
  return Number(m[1].replace(/[.,]/g, '')) * 100 + Number(m[2]);
}
const MT = String.raw`(?<![\d.,])\d{1,3}(?:[ \u00a0.,]?\d{3})*[.,]\d\d(?!\d)`; // jamais un préfixe d'un nombre plus long
/** montant imprimé juste après une étiquette sur la même ligne (une seule fois dans le texte), sinon null */
function apres(/** @type {string[]} */ lignes, /** @type {RegExp} */ etiquette) {
  const vus = [];
  for (const l of lignes) { const i = l.search(etiquette); if (i < 0) continue; const m = new RegExp(`(${MT})\\s*(?:€|EUR)?`).exec(l.slice(i)); if (m) vus.push(montantImprime(m[1])); }
  return vus.length === 1 ? vus[0] : null;
}
const iso = (/** @type {string} */ d) => {
  const m = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(d); if (!m) return null;
  const j = new Date(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]))); // date du calendrier, sinon non lue
  return j.getUTCFullYear() === Number(m[3]) && j.getUTCMonth() === Number(m[2]) - 1 && j.getUTCDate() === Number(m[1]) ? `${m[3]}-${m[2]}-${m[1]}` : null;
};
const chiffres = (/** @type {string} */ s) => String(s || '').replace(/\D/g, '');
/** date « a/b/aaaa » sans deux chiffres (lot ventes-lecture-1) : jour/mois et mois/jour essayés au calendrier ; les dates possibles,
 * différentes : une seule = date certaine, deux = ambiguë ; null si ce n'est pas cette forme @param {string | null} d */
const lecturesDate = (d) => {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(d || '')); if (!m || (m[1].length === 2 && m[2].length === 2)) return null;
  const [a, b] = [m[1].padStart(2, '0'), m[2].padStart(2, '0')];
  return [...new Set([iso(`${a}/${b}/${m[3]}`), iso(`${b}/${a}/${m[3]}`)].filter((x) => x !== null))];
};
/** année certaine d'une date imprimée « a/b/aaaa » dont le jour et le mois restent douteux (lot ventes-portee-1) : au moins une lecture
 * existe au calendrier ; sinon null @param {string | null} d */
export const anneeImprimee = (d) => { const l = lecturesDate(d); return l && l.length ? String(d).slice(-4) : null; };
/** la suite du n° est bien une référence, pas un morceau de n° coupé (lot ventes-lecture-1). Un seul mot :
 * tout, sauf un chiffre collé à des lettres (« 1REF ») ou un mot de moins de 4 signes qui commence par un chiffre. Plusieurs mots : le
 * premier a au moins deux lettres au début, 40 caractères au plus, ni montant ni €, et la date est en chiffres
 * @param {string} r @param {string} date */
const referenceSure = (r, date) => (!r.includes(' ')
  ? !/^\d+\.?\p{L}/u.test(r) && !(/^\d/.test(r) && r.length < 4)
  : /^\p{L}{2}/u.test(r) && r.length <= 40 && !/€/.test(r) && !new RegExp(MT).test(r) && /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(date));
/** Base HT imprimée, si toute la facture la confirme contre un Total HT qui ne tombe pas juste (lot ventes-lecture-1) : tableau de TVA
 * à une ligne, une seule ligne de prestation chiffrée, dont le montant = base ; base + TVA = TTC ; TVA du tableau = Total TVA ;
 * TVA = base × taux à 1 centime près. Une condition fausse = null @param {string[]} lignes @param {number} tva @param {number} ttc */
function baseConfirmee(lignes, tva, ttc) {
  const indices = (/** @type {RegExp} */ re) => lignes.flatMap((l, i) => (re.test(l) ? [i] : []));
  const ib = indices(/Base HT\s+Taux TVA\s+Montant TVA/i), id = indices(/D[ée]signation.*Montant HT/i);
  if (ib.length !== 1 || id.length !== 1 || id[0] > ib[0]) return null;
  const valeurs = new RegExp(String.raw`^\s*(${MT})\s*€?\s+(\d{1,2}[.,]\d\d)\s*%?\s+(${MT})`);
  const suite = lignes.slice(ib[0] + 1).filter((l) => l.trim()), v = suite.map((l) => valeurs.exec(l)).filter((m) => m);
  if (v.length !== 1 || !valeurs.test(suite[0])) return null; // une 2e ligne de même forme = deux taux
  const m = /** @type {RegExpExecArray} */ (v[0]), base = montantImprime(m[1]), taux = Math.round(Number(m[2].replace(',', '.')) * 100);
  const prestations = lignes.slice(id[0] + 1, ib[0]).map((l) => [...l.matchAll(new RegExp(MT, 'g'))]).filter((x) => x.length);
  if (base === null || prestations.length !== 1 || montantImprime(prestations[0][prestations[0].length - 1][0]) !== base) return null;
  return base + tva === ttc && montantImprime(m[3]) === tva && Math.abs(Math.round((base * taux) / 10000) - tva) <= 1 ? base : null;
}

/**
 * @param {string} texte @param {{ siren?: string, taux?: string[], ocr?: boolean }} [o] siren de l'entité, taux légaux (« 20 », « 5.5 »…) ; ocr : texte lu
 *   sur un scan, un chiffre peut manquer : ni date sans deux chiffres, ni référence en plusieurs mots
 */
export function lireFactureEmise(texte, o = {}) {
  const t = String(texte || ''), lignes = t.split(/\r?\n/), aProuver = [];
  /** @type {{ numero: string | null, date: string | null, client: string | null, reference: string | null, ht: number | null, tva: number | null, ttc: number | null, taux: number | null, pos: number, htBasDePage: number | null }} */
  const lu = { numero: null, date: null, client: null, reference: null, ht: null, tva: null, ttc: null, taux: null, pos: 0, htBasDePage: null };
  // SIREN imprimé en un seul nombre (9 chiffres, groupés ou non), jamais pris dans une suite de chiffres plus longue
  const sr = chiffres(o.siren || ''), sirenRe = sr.length === 9 ? new RegExp(String.raw`(?<!\d)${sr.slice(0, 3)}[ \u00a0]?${sr.slice(3, 6)}[ \u00a0]?${sr.slice(6)}(?!\d)`) : null;
  if (!sirenRe || !sirenRe.test(t)) aProuver.push(RAISONS_FACTURES.siren);
  let dateBrute = null;
  const nos = [...t.matchAll(/FACTURE\s+N[°o]\s*(\d+)(.*)/gi)]; // n° suivi d'une fin de mot et d'aucune autre valeur, sinon non lu
  if (nos.length) {
    // modèle « FACTURE N°n »
    if (nos.length === 1 && nos[0][1].length <= 6 && /^(?![A-Za-z0-9])(?!\s+\d)/.test(nos[0][2])) { lu.numero = nos[0][1]; lu.pos = /** @type {number} */ (nos[0].index); }
    const ds = [...t.matchAll(/Date d.\s*[ée]mission\s*:?\s*(\S+)/gi)];
    if (ds.length === 1) dateBrute = ds[0][1];
    const rf = [...t.matchAll(/R[ée]f[ée]rence client\s*:?\s*(\S+)/gi)];
    if (rf.length === 1) lu.reference = rf[0][1];
    const ia = lignes.findIndex((l) => /Factur[ée] [àa]\s*:/i.test(l));
    if (ia >= 0) { const c = lignes.slice(ia + 1).find((l) => l.trim()); if (c && /[A-Z]{2}/.test(c) && c.trim() === c.trim().toUpperCase()) lu.client = c.trim().replace(/\s{2,}.*/, ''); }
    const tv = [...t.matchAll(new RegExp(String.raw`TVA\s*\((\d{1,2}(?:[.,]\d{1,2})?)\s*%\)\s*(${MT})`, 'g'))];
    if (tv.length === 1) { lu.taux = Math.round(Number(tv[0][1].replace(',', '.')) * 100); lu.tva = montantImprime(tv[0][2]); }
    lu.ht = apres(lignes, /Total\s+HT/i);
    if (lu.ht === null) {
      // HT = la seule valeur imprimée de la colonne « Montant HT » (une seule ligne de désignation)
      const ih = lignes.findIndex((l) => /Montant HT/i.test(l)), it = lignes.findIndex((l, i) => i > ih && /TVA\s*\(/.test(l));
      if (ih >= 0 && it > ih) { const vs = lignes.slice(ih + 1, it).flatMap((l) => { const m = [...l.matchAll(new RegExp(MT, 'g'))]; return m.length ? [m[m.length - 1][0]] : []; }); if (vs.length === 1) lu.ht = montantImprime(vs[0]); }
    }
  } else {
    // modèle tableur : ligne d'en-tête « Date  Numéro de facture  Votre référence » puis ligne des valeurs
    const ie = lignes.findIndex((l) => /\bDate\b.*Num[ée]ro de facture/i.test(l));
    if (ie >= 0 && lignes.slice(ie + 1).filter((l) => /\bDate\b.*Num[ée]ro de facture/i.test(l)).length === 0) {
      const v = lignes.slice(ie + 1).find((l) => l.trim());
      // 3 valeurs (date, n°, référence) : sinon n° non lu
      const m = v && /^\s*(\S+)\s+(\d{1,6})\s+(\S+(?: \S+)*)\s*$/.exec(v);
      if (m && referenceSure(m[3], m[1]) && !(o.ocr && m[3].includes(' '))) { dateBrute = m[1]; lu.numero = m[2]; lu.reference = m[3]; lu.pos = t.indexOf(/** @type {string} */ (v)); }
      // client : 1re ligne en majuscules entre la ligne de l'émetteur (1re ligne non vide) et le titre « FACTURE »
      const i0 = lignes.findIndex((l) => l.trim()), it = lignes.findIndex((l) => /^\s*\|?\s*FACTURE\s*\|?\s*$/.test(l));
      const c = lignes.slice(i0 + 1, it > i0 ? it : ie).map((l) => l.trim()).find((l) => /[A-Z]{2}/.test(l) && l === l.toUpperCase() && !/\d{5}/.test(l));
      if (c) lu.client = c;
    }
    lu.ht = apres(lignes, /Total\s+HT/i); lu.tva = apres(lignes, /Total\s+TVA/i);
    const ib = lignes.findIndex((l) => /Base HT\s+Taux TVA/i.test(l));
    if (ib >= 0) { const v = lignes.slice(ib + 1).find((l) => l.trim()); const m = v && new RegExp(String.raw`^\s*${MT}\s*€?\s+(\d{1,2}[.,]\d\d)\s`).exec(v); if (m) lu.taux = Math.round(Number(m[1].replace(',', '.')) * 100); }
  }
  lu.ttc = apres(lignes, /Total\s+TTC/i);
  if (!nos.length && lu.ht !== null && lu.tva !== null && lu.ttc !== null && lu.ht + lu.tva !== lu.ttc) {
    const base = baseConfirmee(lignes, lu.tva, lu.ttc);
    if (base !== null) { lu.htBasDePage = lu.ht; lu.ht = base; } // le Total HT lu reste gardé dans le fait et signalé dans le jeu
  }
  // avoir : mot imprimé, ou signe moins devant un montant des lignes de totaux
  if (/\bAVOIR\b/i.test(t) || lignes.some((l) => /Total|TVA|Montant/i.test(l) && /[-\u2212]\s?\d/.test(l))) aProuver.push(RAISONS_FACTURES.avoir);
  if (!lu.numero) aProuver.push(RAISONS_FACTURES.numero);
  const possibles = lecturesDate(dateBrute);
  const ambigue = !!possibles && (possibles.length === 2 || (!!o.ocr && possibles.length === 1)); // scan : un chiffre a pu être perdu
  if (ambigue) aProuver.push(RAISONS_FACTURES.ambigue);
  else lu.date = possibles ? possibles[0] || null : dateBrute ? iso(dateBrute) : null;
  if (!lu.date && !ambigue) aProuver.push(RAISONS_FACTURES.date);
  if (!lu.client) aProuver.push(RAISONS_FACTURES.client);
  if (lu.ht === null || lu.tva === null || lu.ttc === null) aProuver.push(RAISONS_FACTURES.montants);
  else {
    if (lu.ht + lu.tva !== lu.ttc) aProuver.push(RAISONS_FACTURES.somme);
    const legaux = (o.taux || []).map((x) => Math.round(Number(x) * 100));
    if (lu.taux === null || !legaux.includes(lu.taux) || Math.abs(Math.round((lu.ht * lu.taux) / 10000) - lu.tva) > 1) aProuver.push(RAISONS_FACTURES.taux);
  }
  return { ...lu, dateBrute, aProuver };
}

/** n° et date du nom « AAAA-MM-JJ - Facture N … » (contrôle seulement, jamais une source) @param {string} nom */
const nomLu = (nom) => { const m = /^(?:(\d{4}-\d\d-\d\d)|(\d{4})) - Facture (\d+)/.exec(String(nom || '')); return m ? { date: m[1] || null, annee: m[2] || null, numero: m[3] } : null; };

/** @param {{ texte: string, octetsSha: string, nom: string, id: string, modifie?: string | null, origine?: string, cfg?: any }} f */
export function faitsFactureEmise(f) {
  if (!/^[0-9a-f]{64}$/.test(String(f.octetsSha))) throw new Error('facture émise : empreinte du fichier invalide');
  const texte = String(f.texte || ''), texteSha = sha(texte), cfg = f.cfg || {};
  const lu = lireFactureEmise(texte, { siren: cfg.siren, taux: cfg.taux, ocr: f.origine === 'ocr' });
  /** @type {[string, any][]} */ const faits = [];
  if (lu.numero) faits.push([cleFait({ type: 'facture-emise', sha: f.octetsSha, position: lu.pos, version: VERSION_FACTURE_EMISE }), {
    ...(lu.ttc !== null ? { montant: lu.ttc } : {}), ...(lu.date ? { date: lu.date } : {}), ...(lu.reference ? { reference: lu.reference } : {}),
    ...(lu.client ? { tiers_imprime: lu.client } : {}), texte_sha: texteSha,
    champs: { etiquette: 'facture', numero: lu.numero, ...(lu.ht !== null ? { ht: lu.ht } : {}), ...(lu.tva !== null ? { tva: lu.tva } : {}), ...(lu.taux !== null ? { taux_centiemes: lu.taux } : {}), ...(lu.htBasDePage !== null ? { ht_bas_de_page: lu.htBasDePage } : {}), ...(lu.dateBrute && (!lu.date || !iso(lu.dateBrute)) ? { date_imprimee: lu.dateBrute } : {}) } }]);
  const doc = /** @type {[string, any]} */ ([cleDoc(f.octetsSha, VERSION_FACTURE_EMISE), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: (texte.match(/\f/g) || []).length + 1, origine: f.origine === 'ocr' ? 'ocr' : 'texte', version_code: VERSION_FACTURE_EMISE, texte_sha: texteSha }]);
  return { doc, faits, aProuver: [...new Set(lu.aProuver)] };
}

/** lecture tirée des faits (sans relire le fichier) @param {[string, any][]} faits */
export function lectureFactureEmise(faits) {
  const f = faits.find(([, v]) => v.champs && v.champs.etiquette === 'facture');
  if (!f) return { du: null, au: null, numero: null, date: null, client: null, reference: null, ht: null, tva: null, ttc: null, taux: null, htBasDePage: null, dateImprimee: null };
  const v = f[1], c = v.champs;
  return { du: null, au: null, cle: f[0], numero: c.numero, date: v.date ?? null, client: v.tiers_imprime ?? null, reference: v.reference ?? null, ht: c.ht ?? null, tva: c.tva ?? null, ttc: v.montant ?? null, taux: c.taux_centiemes ?? null, htBasDePage: c.ht_bas_de_page ?? null, dateImprimee: c.date_imprimee ?? null };
}

/** contrôle du nom (le nom n'est jamais une source) @param {string} nom @param {any} lu */
export function nomFactureEmise(nom, lu) {
  const n = nomLu(nom);
  if (!n) return [RAISONS_FACTURES.nom];
  const annee = n.annee && lu.date && n.annee !== String(lu.date).slice(0, 4);
  return n.numero !== lu.numero || (n.date && n.date !== lu.date) || annee ? [RAISONS_FACTURES.nom] : [];
}

/**
 * Contrôles d'ensemble des documents de l'exercice (ajoutés à x.a_prouver) ; rend les clés des copies (comptées une fois).
 * @param {{ x: any, lu: any }[]} lus @param {number} an
 */
export function controlesEnsemble(lus, an) {
  const cle = (/** @type {any} */ l) => [l.numero, l.date, l.client, l.reference, l.ht, l.tva, l.ttc, l.taux].join('|');
  const lisibles = lus.filter(({ lu }) => lu.numero && lu.date);
  /** @type {Set<string>} */ const copies = new Set();
  for (const a of lisibles) for (const b of lisibles) if (a !== b && cle(a.lu) === cle(b.lu) && !copies.has(a.x.doc)) copies.add(b.x.doc);
  const comptes = lisibles.filter(({ x }) => !copies.has(x.doc));
  // n° douteux (différent du nom du fichier, ou non lu) : hors séquence (ordre et n° manquants), jamais deviné
  const douteux = (/** @type {any} */ x) => x.a_prouver.includes(RAISONS_FACTURES.nom) || x.a_prouver.includes(RAISONS_FACTURES.numero);
  const sequence = comptes.filter(({ x }) => !douteux(x));
  for (const { x, lu } of comptes) {
    if (lu.date.slice(0, 4) !== String(an)) { x.a_prouver.push(RAISONS_FACTURES.autre); continue; }
    const exercice = comptes.filter((o) => o.x !== x && o.lu.date.slice(0, 4) === String(an));
    if (exercice.some((o) => o.lu.numero === lu.numero)) x.a_prouver.push(RAISONS_FACTURES.double);
    const reste = (/** @type {any} */ l) => [l.date, l.client, l.reference, l.ht, l.tva, l.ttc].join('|');
    if (exercice.some((o) => o.lu.numero !== lu.numero && reste(o.lu) === reste(lu))) x.a_prouver.push(RAISONS_FACTURES.doublon);
    if (!douteux(x) && sequence.some((o) => o.x !== x && o.lu.date < lu.date && Number(o.lu.numero) > Number(lu.numero))) x.a_prouver.push(RAISONS_FACTURES.ordre);
  }
  for (const { x } of lisibles) if (copies.has(x.doc)) x.copie = true;
  const nums = [...new Set(sequence.filter(({ lu }) => lu.date.slice(0, 4) === String(an)).map(({ lu }) => Number(lu.numero)))].sort((a, b) => a - b);
  const manquants = [];
  // lot ventes-portee-1 : un n° de la séquence porté par un document présent n'est pas manquant ; ce document reste « à prouver » :
  // (a) document sans date certaine, d'année certaine, dont le n° lu est celui du nom ; (b) n° déformé par le scan : un seul document non
  // copie a ce n° dans son nom (même exercice), son n° lu commence par lui et est plus long que tous ceux de la séquence, sa date est lue
  // dans l'exercice, et aucun document n'a ce n° lu
  const presents = lus.filter(({ x }) => !copies.has(x.doc)).map(({ x, lu }) => ({ lu, nom: nomLu(x.nom) }));
  const chiffresMax = Math.max(0, ...sequence.map(({ lu }) => String(lu.numero).length));
  const porte = (/** @type {string} */ n) => {
    if (presents.some(({ lu, nom }) => lu.numero === n && !lu.date && anneeImprimee(lu.dateImprimee) === String(an) && nom && nom.numero === n)) return true;
    const memes = presents.filter(({ nom }) => nom && nom.numero === n);
    if (memes.length !== 1 || presents.some(({ lu }) => lu.numero === n)) return false;
    const { lu, nom } = memes[0], anNom = String((nom && (nom.date || nom.annee)) || '').slice(0, 4), numero = String(lu.numero || '');
    return anNom === String(an) && String(lu.date || '').slice(0, 4) === String(an) && numero.startsWith(n) && numero.length > Math.max(n.length, chiffresMax);
  };
  for (let i = 1; i < nums.length; i++) for (let k = nums[i - 1] + 1; k < nums[i]; k++) if (!porte(String(k))) manquants.push(String(k));
  return { copies: [...copies], manquants };
}
