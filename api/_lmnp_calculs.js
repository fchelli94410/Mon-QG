// Outil LMNP — règles de calcul pures du registre (04/12/2026, sorti de _lmnp.js : fichier trop gros).
// Montants en centimes entiers, dates du registre, durée et dotation des achats, listes fermées (traitement, compté),
// fiscalité au réel (art. 39 C, déficits 10 ans). Aucun réseau (tests/calcul-reference.test.js, tests/audit-lmnp-0412.test.js).
import { dateDuNom } from './_lmnp_dates.js';

const p2 = (n) => String(n).padStart(2, '0');
// Montant Excel (nombre, ou texte « 1 234,56 € ») → centimes entiers ; null si illisible
export function centimes(v) {
  if (typeof v === 'number' && isFinite(v)) return Math.round(v * 100);
  const s = String(v == null ? '' : v).replace(/[\s  €]/g, '').replace(',', '.');
  if (!s) return 0;
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

// Ligne de la liasse 2033-B pour une charge déductible : 244 impôts et taxes, 294 intérêts d'emprunt, 242 tout le reste
// 04/12 (audit LMNP-M10) : classée d'après la catégorie ET l'objet (« Intérêts » rangés dans « Banque » → 294 ; « CFE » ou « taxe » → 244)
export function ligneLiasse(categorie, objet) {
  const c = String(categorie || '').trim(), o = String(objet || '');
  // 04/12 (audit 2, F1) : catégorie « Intérêts » → 294 ; une taxe ne se lit dans l'objet que s'il COMMENCE par elle
  // (« Honoraires … déclaration impôts », « Commission Booking (dont taxe de séjour) », « Box, toutes taxes comprises » → 242)
  if (/^imp[ôo]ts?|^taxes?\b|\bcfe\b/i.test(c)) return 244;
  const penalite = /retard|moratoire|p[ée]nalit/i.test(o);
  if (/int[ée]r[êe]ts?/i.test(c) && !penalite) return 294;
  if (/int[ée]r[êe]ts?/i.test(o) && !penalite) return 294;
  if (/^\s*(taxes?\b|cfe\b|imp[ôo]ts?\b|cotisation fonci[èe]re)/i.test(o)) return 244;
  return 242;
}
// Catégorie d'immobilisation (tableau 2033-C) d'après le nom du composant
// 04/12 (audit LMNP-M10) : un « Équipement » (électroménager, canapé…) est du mobilier, pas une construction
export function categorieImmo(texte) {
  const t = String(texte || '');
  if (/mobilier|meuble/i.test(t)) return 'Mobilier';
  if (/agencement|install|chauffe|ballon|volet|travaux/i.test(t)) return 'Agencements';
  if (/terrain/i.test(t)) return 'Terrains';
  if (/[ée]quipement|[ée]lectrom[ée]nager|literie|canap[ée]|lave-|r[ée]frig[ée]rateur|t[ée]l[ée]vis/i.test(t)) return 'Mobilier';
  return 'Constructions';
}
// Date d'une ligne du registre (04/12, audit LMNP-H9 / M1 / B8) : « 2026-11-20 », « 2026-11 », « 20/11/2026 » ou nombre de série
// Excel (46346 = 20/11/2026). → { an, mois, jour|null } ; { vide: true } si la case est vide ; null si illisible ou date impossible.
const joursDuMois = (an, mois) => new Date(Date.UTC(an, mois, 0)).getUTCDate();
// 04/12 (audit 2, régression du registre 2025) : « 2025 » (année seule, nombre ou texte) → { an, mois: null, jour: null } ;
// « 2025-Q4 » / « 2025-T4 » → dernier jour du trimestre (coupure de l'exercice), trimestre gardé dans { trimestre }
export function dateRegistre(v) {
  if (v === '' || v == null) return { vide: true };
  const s = String(v).trim();
  if (/^20\d\d$/.test(s)) return { an: Number(s), mois: null, jour: null };
  const q = /^(20\d\d)\s*-?\s*[QT]([1-4])$/i.exec(s);
  if (q) { const an = +q[1], mois = 3 * +q[2]; return { an, mois, jour: joursDuMois(an, mois), trimestre: +q[2] }; }
  if (typeof v === 'number' || /^\d{5}(\.\d+)?$/.test(s)) {
    const n = Math.floor(Number(v));
    if (!(n >= 36526 && n <= 73051)) return null; // 2000-01-01 … 2099-12-31
    const d = new Date(Date.UTC(1899, 11, 30) + n * 86400000);
    return { an: d.getUTCFullYear(), mois: d.getUTCMonth() + 1, jour: d.getUTCDate() };
  }
  let m = /^(20\d\d)-(\d\d)(?:-(\d\d))?(?:T[\d:.]+Z?)?$/.exec(s);
  const verifie = (an, mois, jour) => (mois >= 1 && mois <= 12 && (jour == null || (jour >= 1 && jour <= joursDuMois(an, mois))) ? { an, mois, jour } : null);
  if (m) return verifie(+m[1], +m[2], m[3] ? +m[3] : null);
  m = /^(\d{1,2})\/(\d{1,2})\/(20\d\d)$/.exec(s);
  if (m) return verifie(+m[3], +m[2], +m[1]);
  return null;
}
export const isoRegistre = (d) => (d && !d.vide ? (d.mois ? `${d.an}-${p2(d.mois)}${d.jour ? '-' + p2(d.jour) : ''}` : String(d.an)) : '');
// Durée d'amortissement : colonne « Durée » du registre, sinon « amorti(e) (sur) N ans » écrit dans la remarque ou le traitement,
// sinon 10 ans (04/12, audit LMNP-H9 : « garantie 2 ans, amorti 5 ans » = 5 ans, jamais 2)
// 04/12 (audit 2, G1) : le traitement « À amortir (5 ans) » est lu à part (avant, collé derrière la remarque, il était ignoré
// dès que la remarque était remplie → 10 ans)
export function dureeAmortissement(remarque, colonne, traitement = '') {
  const c = Number(String(colonne ?? '').replace(',', '.').replace(/\s*ans?$/i, ''));
  if (colonne !== '' && colonne != null && Number.isInteger(c) && c > 0 && c <= 50) return c;
  const t = /^\s*[àa] amortir\s*\(\s*(?:sur\s+)?(\d+)\s*ans?\s*\)\s*$/i.exec(String(traitement || ''));
  if (t && Number(t[1]) > 0 && Number(t[1]) <= 50) return Number(t[1]);
  const m = /amortie?s?\s+(?:sur\s+)?(\d+)\s*ans?\b|^\s*[àa] amortir\s*\(\s*(?:sur\s+)?(\d+)\s*ans?\s*\)/i.exec(String(remarque || ''));
  const n = m ? Number(m[1] || m[2]) : 0;
  return n > 0 && n <= 50 ? n : 10;
}
// « déjà compté » dans la remarque d'une ligne À amortir : sa dotation est dans l'onglet Amortissements (la ligne n'entre pas
// dans les totaux) ; même condition pour le moteur et pour l'exemption « hors de l'année » (04/12, audit 3)
export const dejaCompte = (remarque) => /d[ée]j[àa] compt/i.test(String(remarque || ''));
// 04/12 (audit 4, C) : règle unique « la ligne de charge n'entre dans aucun total » (date d'une autre année permise, pas d'achat
// de l'année, rien dans la 2033-C) : Exclu, Perso, ou À amortir « déjà compté » daté d'une autre année (achat d'une année passée,
// déjà dans les immobilisations de début). Un « déjà compté » de l'année reste une augmentation de la 2033-C (dotation 0).
export function horsTotaux(traitement, remarque, date, an) {
  if (traitement === 'Exclu' || traitement === 'Perso') return true;
  if (traitement !== 'À amortir' || !dejaCompte(remarque)) return false;
  const d = dateRegistre(date);
  // 04/12 (audit 5, G3) : date vide ou illisible ≠ « cette année » : la ligne sort des totaux (erreur « date manquante » posée
  // par calculerChiffres), jamais une augmentation de la 2033-C en silence
  return !d || d.vide || d.an !== an;
}
// 04/12 (audit 5, G3) : case date vide (null = illisible, traité à part) : une ligne comptée sans date est toujours une erreur
export const dateVide = (date) => { const d = dateRegistre(date); return !!d && !!d.vide; };
// Dotation de la première année d'un achat à amortir (prorata au jour près à partir de la date d'achat)
// 04/12 (audit LMNP-H9) : date « 20/11/2026 » ou nombre de série Excel lue ; date illisible ou hors de l'année : erreur (dotation 0)
/** @returns {{ duree: number, jours: number, dotation: number, erreur?: string }} */
export function dotationAchat(montant, date, remarque, an, dureeCol, traitement = '') {
  const duree = dureeAmortissement(remarque, dureeCol, traitement);
  if (dejaCompte(remarque)) return { duree, jours: 0, dotation: 0 }; // dotation déjà dans l'onglet Amortissements
  const d = dateRegistre(date);
  if (!d || d.vide) return { duree, jours: 0, dotation: 0, erreur: `date d'achat ${d ? 'absente' : `illisible « ${date} »`}` };
  if (d.an !== an) return { duree, jours: 0, dotation: 0, erreur: `date d'achat ${isoRegistre(d)} hors de l'année ${an}` };
  if (!d.mois) return { duree, jours: 0, dotation: 0, erreur: `date d'achat « ${date} » sans mois : le prorata ne se calcule pas` };
  const debut = Date.UTC(an, d.mois - 1, d.jour || 1);
  const fin = Date.UTC(an, 11, 31);
  const nbJours = Math.round((fin - debut) / 86400000) + 1;
  const jAn = (Date.UTC(an + 1, 0, 1) - Date.UTC(an, 0, 1)) / 86400000;
  return { duree, jours: nbJours, dotation: Math.round(montant * nbJours / (jAn * duree)) };
}
// Quote-part professionnelle d'une ligne (bien à usage mixte, 04/12 audit LMNP-H10) : « Mixte 64,1 % » dans la remarque,
// sinon Déductible / TTC quand le déductible est entre 0 et le TTC ; sinon 100 %
export function quotePartLigne(remarque, deductible, ttc) {
  const m = /mixte\s*:?\s*(\d{1,3}(?:[,.]\d+)?)\s*%/i.exec(String(remarque || ''));
  if (m) { const t = Number(m[1].replace(',', '.')); if (t > 0 && t <= 100) return t / 100; }
  if (Number.isInteger(deductible) && Number.isInteger(ttc) && ttc > 0 && deductible > 0 && deductible < ttc) return deductible / ttc;
  return 1;
}
// Listes fermées du registre (04/12, audit LMNP-H6) : comparées sans majuscules ni accents ; toute autre valeur est une erreur
const cleListe = (v) => String(v == null ? '' : v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
export const TRAITEMENTS = { 'charge': 'Charge', 'a amortir': 'À amortir', 'perso': 'Perso', 'exclu': 'Exclu', 'a venir': 'À venir', 'manquant': 'Manquant' };
export function traitementDe(v) {
  const k = cleListe(v);
  if (TRAITEMENTS[k]) return TRAITEMENTS[k];
  if (/^a amortir\s*\(\s*(sur\s+)?\d+\s*ans?\s*\)$/.test(k)) return 'À amortir'; // « À amortir (5 ans) » : durée explicite
  return null;
}
export function compteDe(v) { const k = cleListe(v); return k === 'oui' ? true : k === 'non' ? false : null; }
// Colonne du montant de l'année dans l'onglet Amortissements (04/12, audit 2, G3) : « Montant AAAA » de l'année, sinon « Montant »
// sans année ; null s'il n'y a que des colonnes d'autres années (registre recopié de l'an passé : jamais la dotation d'une autre année)
export function colonneMontantAn(ligne, an) {
  const ks = Object.keys(ligne || {});
  return ks.find((k) => cleListe(k) === `montant ${an}`) || ks.find((k) => cleListe(k) === 'montant') || null;
}
// Onglet Immobilisations (fin N-1) → valeurs de début du 2033-C par catégorie (04/12, audit 2, G5) : catégorie hors des quatre
// du 2033-C ou valeur illisible = erreur (la ligne n'est pas comptée), jamais 0 ni « Constructions » par défaut
export function immobilisationsDebut(lignes, categories) {
  const parCategorie = Object.fromEntries(categories.map((c) => [c, { brutDebut: 0, amortDebut: 0 }]));
  const erreurs = [];
  (lignes || []).forEach((r, i) => {
    const ou = `Immobilisations ligne ${i + 2}`;
    const c = categories.find((x) => cleListe(x) === cleListe(r['Catégorie']));
    if (!c) { erreurs.push(`${ou} : catégorie inconnue « ${r['Catégorie'] ?? ''} » (${categories.join(', ')})`); return; }
    const brut = centimes(r['Valeur brute début']), amort = centimes(r['Amortissements début']);
    if (brut === null || amort === null) { erreurs.push(`${ou} : valeur illisible (« ${brut === null ? r['Valeur brute début'] : r['Amortissements début']} »)`); return; }
    parCategorie[c].brutDebut += brut; parCategorie[c].amortDebut += amort;
  });
  return { parCategorie, erreurs };
}
// Montant obligatoire (Reports, Amortissements) : une case vide ou illisible (« 7.841 », « 23 361 euros ») est une erreur, jamais 0
export const montantObligatoire = (v) => (v === '' || v == null ? null : centimes(v));

// Encaissé par mois : chaque recette comptée est rangée dans son mois.
// Ligne « N x M » (ex. « Loyers janv.-sept. (9 x 620) ») : M chaque mois, calcul exact.
// Ligne qui couvre plusieurs mois sans détail (ex. « Booking janv.-sept. ») : pas inventée, rangée dans « à détailler ».
const MOIS_RE = [/janv/i, /f[ée]vr/i, /mars/i, /avr/i, /\bmai\b/i, /juin/i, /juil/i, /ao[ûu]t/i, /sept/i, /\boct/i, /\bnov/i, /d[ée]c/i];
export function moisCites(texte) {
  const t = String(texte || ''); const vus = [];
  MOIS_RE.forEach((re, i) => { const m = re.exec(t); if (m) vus.push({ mois: i + 1, pos: m.index }); });
  return vus.sort((a, b) => a.pos - b.pos).map((x) => x.mois);
}
export function repartirParMois(date, objet, montant) {
  const d = dateDuNom(String(date || '')); const fin = d && d.mois ? d.mois : null;
  const cites = moisCites(objet);
  const nxm = /\((\d+)\s*x\s*([\d\s.,]+)\)/i.exec(String(objet || ''));
  if (nxm && fin) {
    const n = Number(nxm[1]); const m = centimes(nxm[2].trim());
    const debut = cites.length >= 2 ? cites[0] : fin - n + 1;
    if (m !== null && n >= 1 && n * m === montant && debut >= 1 && debut + n - 1 <= 12) return { mois: Array.from({ length: n }, (_, k) => ({ mois: debut + k, montant: m })) };
  }
  if (fin && (cites.length === 1 ? cites[0] === fin : (cites.length === 0 && d?.jour))) return { mois: [{ mois: fin, montant }] };
  return { mois: [], periode: cites.length >= 2 ? `${cites[0]}-${cites[cites.length - 1]}` : null };
}

// Règles LMNP au réel (une seule activité pour tous les biens), en centimes :
// 1) l'amortissement ne peut pas créer de déficit (art. 39 C du CGI) : il est limité au résultat avant amortissement ;
// 2) les amortissements reportés des années passées s'utilisent ensuite, dans la même limite (sans limite de durée) ;
// 3) les déficits des années passées (10 ans) s'imputent sur le bénéfice qui reste.
// 04/12 (audit LMNP-H7) : deficits peut être une liste [{ an, montant }] (an = année d'origine, null si inconnue) : imputés du plus
// ancien au plus récent (ceux qui vont expirer d'abord), le reste est gardé par année. Un nombre seul garde l'ancien calcul.
/** @param {number} avant @param {number} A @param {number | { an: number|null, montant: number }[]} deficits @param {number} ard @param {number|null} [an] */
export function fiscalite(avant, A, deficits, ard, an = null) {
  const liste = Array.isArray(deficits) ? deficits.map((x) => ({ an: x.an ?? null, montant: x.montant || 0 })) : [{ an: null, montant: deficits || 0 }];
  liste.sort((x, y) => (x.an ?? 9999) - (y.an ?? 9999)); // années inconnues en dernier
  const totalDef = liste.reduce((s, x) => s + x.montant, 0);
  const etapes = [];
  let res = avant;
  const amortDeduit = Math.max(0, Math.min(A, res)); res -= amortDeduit;
  etapes.push({ libelle: "Amortissements de l'année déduits", montant: -amortDeduit || 0 });
  const ardUtilise = Math.max(0, Math.min(ard, res)); res -= ardUtilise;
  etapes.push({ libelle: 'Amortissements reportés utilisés', montant: -ardUtilise || 0 });
  let defUtilise = 0;
  const restants = liste.map((x) => ({ ...x }));
  if (res > 0) for (const x of restants) { const u = Math.min(x.montant, res); x.montant -= u; res -= u; defUtilise += u; if (res <= 0) break; }
  etapes.push({ libelle: 'Déficits passés utilisés', montant: -defUtilise || 0 });
  const nouveauDeficit = avant < 0 ? -avant : 0;
  const ardFin = ard - ardUtilise + (A - amortDeduit);
  // 04/12 (audit 2, M4) : un déficit de N-10 (ou plus ancien) encore là en fin d'année ne passe pas en N+1 : il est perdu,
  // hors du « restant à reporter » (2033-D ligne 870), montré à part (perdus)
  const expire = (x) => an != null && x.an != null && x.an <= an - 10;
  const perdus = restants.filter((x) => x.montant > 0 && expire(x)).reduce((s, x) => s + x.montant, 0);
  const deficitsFin = totalDef - defUtilise + nouveauDeficit - perdus;
  const parAnFin = [...restants.filter((x) => x.montant > 0 && !expire(x)), ...(nouveauDeficit ? [{ an, montant: nouveauDeficit }] : [])];
  return {
    etapes, imposable: Math.max(0, res),
    reportsDebut: { deficits: totalDef, ard },
    reportsFin: { deficits: deficitsFin, ard: ardFin },
    deficitsParAn: { debut: liste, fin: parAnFin },
    deficitsPerdus: perdus,
    // Bénéfice (recettes − charges) qu'il est encore possible de faire sans résultat imposable (les déficits qui expirent
    // en fin d'année servent encore cette année)
    marge: res > 0 ? 0 : ardFin + deficitsFin + perdus
  };
}

// Montant saisi en euros (« 1 234,56 », « 1.234,56 », « 1234.56 », « 1234 ») → centimes ; null si illisible (04/12, audit LMNP-B5)
export function eurosSaisis(v) {
  if (typeof v === 'number') return isFinite(v) ? Math.round(v * 100) : null;
  let t = String(v == null ? '' : v).replace(/[\s\u00a0\u202f€]/g, '');
  if (!t) return null;
  if (/^-?\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(t)) t = t.replace(/,/g, '');
  else t = t.replace(',', '.');
  return /^-?\d+(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : null;
}
// Saisies de la projection (paramètre « plus » de l'écran Impôt) → { plus: { [bien]: { recettes, charges } } en centimes, illisibles[] }
export function saisiesProjection(json) {
  const plus = {}, illisibles = [];
  let brut = {};
  try { brut = JSON.parse(json || '{}') || {}; } catch { return { plus, illisibles: ['saisies illisibles'] }; }
  for (const [nom, v] of Object.entries(brut)) {
    plus[nom] = {};
    for (const k of ['recettes', 'charges']) {
      if (!v || v[k] === '' || v[k] == null) continue;
      const c = eurosSaisis(v[k]);
      if (c === null) illisibles.push(`${nom} ${k} : « ${v[k]} »`); else plus[nom][k] = c;
    }
  }
  return { plus, illisibles };
}
