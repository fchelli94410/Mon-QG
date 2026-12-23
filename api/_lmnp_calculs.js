// Outil LMNP — règles de calcul pures du registre (04/12/2026, sorti de _lmnp.js : fichier trop gros).
// Montants en centimes entiers, dates du registre, durée et dotation des achats, listes fermées (traitement, compté),
// fiscalité au réel (art. 39 C, déficits 10 ans). Aucun réseau (tests/calcul-reference.test.js, tests/audit-lmnp-0412.test.js).
import { dateDuNom } from './_lmnp_dates.js';
import { ansReportLmnp } from './_fiscalite.js';
import { memePret } from './_pret_papier.js'; // D270 : même numéro de prêt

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
  const expire = (x) => an != null && x.an != null && x.an <= an - ansReportLmnp();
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

// Répartit un total (centimes) au prorata de poids entiers, au centime près (méthode du plus fort reste) : la somme des parts
// vaut toujours le total (05/12/2026, état 39 C par bien). Poids tous nuls : tout reste « non réparti » (parts à 0).
export function repartirProrata(total, poids) {
  const somme = poids.reduce((s, p) => s + Math.max(0, p || 0), 0);
  if (!total || somme <= 0) return { parts: poids.map(() => 0), nonReparti: total || 0 };
  const brutes = poids.map((p) => (total * Math.max(0, p || 0)) / somme);
  const parts = brutes.map(Math.floor);
  let reste = total - parts.reduce((s, x) => s + x, 0);
  brutes.map((b, i) => ({ i, f: b - Math.floor(b) })).sort((x, y) => y.f - x.f || x.i - y.i).forEach(({ i }) => { if (reste > 0) { parts[i] += 1; reste -= 1; } });
  return { parts, nonReparti: 0 };
}

// État de suivi des amortissements dont la déduction est écartée (art. 39 C, II du CGI), modèle de la liasse 2025 de Fideliance :
// A % de détention, B non déduits des exercices antérieurs, C non déduits de l'exercice, D = B + C, F limite (loyers − autres
// charges), G imputés sur le résultat de l'exercice, H restant à déduire (= D − G, à reporter en B l'an prochain).
// La limite s'apprécie sur l'ensemble de l'activité de loueur en meublé (un seul résultat BIC) : la colonne « total » donne les
// chiffres de la liasse. Le formulaire demande un état par bien : C est réparti au prorata des dotations de chaque bien,
// B au prorata des reports par bien (colonne « Bien » de l'onglet Reports) sinon au prorata des dotations, G au prorata de B.
// Toute répartition est signalée « au prorata » (à confirmer avec l'expert qui relit 2026).
// D98 (13/12/2026) : sans reports par bien lus (onglet Reports ou registre 39 C de l'an dernier), B suit la répartition décidée (config/lmnp.json › deduitsHistorique.repartitionDecidee : stock de chaque bien au 31/12, prorata), poidsB en centimes.
export function etat39C(biens, { B, C, G, ardParBien = {}, sourceArd = null, poidsB = null, sourcePoids = null }) {
  const noms = biens.map((b) => b.nom);
  const dot = biens.map((b) => b.amort || 0);
  const connusB = noms.map((n) => ardParBien[n] || 0);
  const sommeConnus = connusB.reduce((s, x) => s + x, 0);
  const poids = poidsB ? noms.map((n) => poidsB[n] || 0) : null;
  // Relecture D98 : la décision ne s'applique que si chacun de ses biens est retrouvé (sinon un stock serait partagé en silence)
  // et si aucune colonne Bien n'a été lue en partie (une valeur lue qui ne colle pas reste « à vérifier », jamais remplacée).
  const sommePoids = poidsB ? Object.values(poidsB).reduce((s, x) => s + x, 0) : 0;
  const poidsComplets = !!poids && sommePoids > 0 && poids.reduce((s, x) => s + x, 0) === sommePoids;
  const luEnPartie = sommeConnus > 0 && sommeConnus !== B;
  const bParBien = sommeConnus === B && B > 0 ? { parts: connusB, nonReparti: 0, source: sourceArd || 'onglet Reports (colonne Bien)', decide: true }
    : luEnPartie ? { ...repartirProrata(B, dot), source: `colonne Bien lue en partie (${sommeConnus / 100} € sur ${B / 100} €) : à vérifier ; prorata des dotations en attendant`, decide: false }
    : poidsComplets ? { ...repartirProrata(B, poids), source: sourcePoids || 'répartition décidée (stock de chaque bien au 31/12 de l\'an dernier, au prorata)', decide: true }
    : poids ? { ...repartirProrata(B, dot), source: 'répartition décidée illisible (un bien de la décision introuvable) : à vérifier ; prorata des dotations en attendant', decide: false }
    : { ...repartirProrata(B, dot), source: 'prorata des dotations (pas de colonne Bien dans l\'onglet Reports)', decide: !B };
  const cParBien = repartirProrata(C, dot);
  const gParBien = repartirProrata(G, bParBien.parts);
  const lignes = biens.map((b, i) => {
    const Bb = bParBien.parts[i], Cb = cParBien.parts[i], Gb = gParBien.parts[i];
    return { nom: b.nom, detention: 100, loyers: b.recettes, autresCharges: b.charges, limite: Math.max(0, b.recettes - b.charges), dotations: dot[i], B: Bb, C: Cb, D: Bb + Cb, G: Gb, H: Bb + Cb - Gb };
  });
  const loyers = biens.reduce((s, b) => s + b.recettes, 0), charges = biens.reduce((s, b) => s + b.charges, 0);
  const total = { detention: 100, loyers, autresCharges: charges, limite: Math.max(0, loyers - charges), dotations: dot.reduce((s, x) => s + x, 0), B, C, D: B + C, G, H: B + C - G };
  const nonReparti = { B: bParBien.nonReparti, C: cParBien.nonReparti, G: gParBien.nonReparti };
  return { total, biens: lignes, sourceB: bParBien.source, decide: bParBien.decide, nonReparti, prorata: true };
}

/** D98 : poids (centimes, par nom de bien) des reports de l'année `an` = stock décidé au 31/12 de an − 1 ; null si absent ou illisible. */
export function poidsReportsDecides(dec, an) {
  const m = dec && dec[`differeFin${an - 1}`];
  if (!m || typeof m !== 'object') return null;
  const out = {};
  for (const [n, v] of Object.entries(m)) { if (typeof v !== 'number' || !isFinite(v) || v < 0) return null; out[n] = Math.round(v * 100); }
  return Object.keys(out).length ? out : null;
}

/** D98 : libellé de source de la répartition décidée, date lue dans la décision (jamais écrite dans le code). */
export function sourcePoidsDecides(dec) {
  const d = dec && typeof dec.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dec.date) ? dec.date.split('-').reverse().join('/') : null;
  return `répartition décidée${d ? ` le ${d}` : ''} (stock de chaque bien au 31/12 de l'an dernier, au prorata)`;
}

// Bilan de fin d'exercice (onglet « Bilan N » du registre : Poste, Montant, Remarque) → montants en centimes.
// Plusieurs lignes du même poste s'additionnent (une ligne par prêt : « Emprunt LCL Le Havre »…). Un poste absent vaut null
// (« à compléter »), jamais 0 ; un montant illisible est une erreur.
// D234 (15/12/2026, audit expert G2) : l'onglet sert d'INVENTAIRE (relevés au 31/12, tableaux de prêt, factures dues) quand
// l'année n'a pas encore d'écritures complètes ; il porte aussi les apports et prélèvements de l'exploitant de l'année, qui font
// le capital (case 120 = capital d'ouverture + apports − prélèvements), jamais un solde de calage.
/** @typedef {'emprunts'|'disponibilites'|'fournisseurs'|'apports'|'prelevements'} PosteBilan */
/** @param {any[]} lignes @returns {{ emprunts: number|null, disponibilites: number|null, fournisseurs: number|null, apports: number|null, prelevements: number|null, detailEmprunts: { poste: string, montant: number }[], inconnus: string[], erreurs: string[] }} */
export function postesBilan(lignes) {
  /** @type {{ emprunts: number|null, disponibilites: number|null, fournisseurs: number|null, apports: number|null, prelevements: number|null, detailEmprunts: { poste: string, montant: number }[], inconnus: string[], erreurs: string[] }} */
  const out = { emprunts: null, disponibilites: null, fournisseurs: null, apports: null, prelevements: null, detailEmprunts: [], inconnus: /** @type {string[]} */ ([]), erreurs: [] };
  /** @type {[PosteBilan, RegExp][]} */
  const regles = [['apports', /\bapports?\b/i], ['prelevements', /pr[ée]l[èe]vements?/i], ['emprunts', /emprunt|pr[êe]t\b|capital restant/i], ['disponibilites', /disponibilit|banque|tr[ée]sorerie/i], ['fournisseurs', /fournisseur/i]];
  (lignes || []).forEach((r, i) => {
    const poste = String(r.Poste || '');
    const k = (regles.find(([, re]) => re.test(poste)) || [])[0];
    if (!k) { if (poste.trim()) out.inconnus.push(poste.trim()); return; } // D234 : dit, jamais ignoré en silence
    const m = montantObligatoire(r.Montant);
    if (m === null) { out.erreurs.push(`Bilan N ligne ${i + 2} : montant illisible ou vide pour « ${poste} »`); return; }
    out[k] = (out[k] || 0) + /** @type {number} */ (m);
    if (k === 'emprunts') out.detailEmprunts.push({ poste, montant: /** @type {number} */ (m) });
  });
  return out;
}

/**
 * D234 (G2) : capital de l'exploitant à l'ouverture de l'année (centimes, au crédit = positif), lu dans les écritures de l'an
 * dernier : soldes des comptes 10 (capital, compte de l'exploitant), 11 (report) et 12 (résultat) au 31/12 de N-1, plus le
 * résultat de N-1 (classes 6 et 7), affecté au compte de l'exploitant à l'ouverture (bilan d'ouverture = bilan de clôture,
 * C. com. art. L123-19). null sans écritures de N-1 lisibles.
 * @param {any} fecPrec parseFEC du FEC de N-1 @returns {number|null}
 */
export function capitalOuverture(fecPrec) {
  if (!fecPrec || !fecPrec.comptes || !Number.isInteger(fecPrec.resultatComptable)) return null;
  let cap = 0;
  for (const [num, c] of Object.entries(fecPrec.comptes)) if (/^1[012]/.test(num)) cap += /** @type {any} */ (c).credit - /** @type {any} */ (c).debit;
  return cap + fecPrec.resultatComptable;
}

/**
 * D270 (15/12/2026, audit G2) : emprunts restant dus au 31/12 de `an` (centimes), LUS dans les tableaux d'amortissement de la banque
 * (pointage.papiersPret, colonne « capital restant dû » lue par api/_pret_papier.js), prêt par prêt (config/lmnp.json › biens[].prets).
 * Pour chaque prêt : le papier le plus récent qui porte un capital restant dû à une échéance ≤ décembre de `an`, puis sa dernière
 * échéance ≤ décembre (pause ou report compris : c'est le papier de la banque qui le dit). Prêt commun (quotePart « bien ») : part du
 * bien (biens[].quotePart, %). Prêt fini avant décembre (fin) ou pas commencé (debut) : hors du total. Rien n'est supposé : un prêt sans
 * capital restant dû lisible rend centimes null et sa raison dans manque. Intérêts différés ou franchise restant dus : rendus à part
 * (differe), jamais ajoutés au capital.
 * @param {any[]} biens config/lmnp.json › biens @param {any[]|null|undefined} papiers @param {number} an
 * @returns {{ centimes: number|null, differe: number, detail: { bien: string, numero: string, mois: string, capital: number, part: number, differe: number, source: string }[], manque: string[] }}
 */
export function empruntsFinAnnee(biens, papiers, an) {
  const fin = `${an}-12`, detail = [], manque = [];
  let total = 0, differe = 0;
  const dateP = (/** @type {any} */ p) => { const m = /(?:^|\/)(\d{4}-\d{2}(?:-\d{2})?)[ _-][^/]*$/.exec(String(p.fichier || '')); const a = m ? m[1] : '', b = p.modifie ? String(p.modifie) : ''; return a > b ? a : b; };
  for (const b of biens || []) {
    for (const p of (b && b.prets) || []) {
      if (!p || !p.numero) continue;
      if ((p.fin && String(p.fin) < fin) || (p.debut && String(p.debut) > fin)) continue;
      const nom = `${b.nomCourt || b.nom} (${p.banque || 'banque'} ${p.numero})`;
      const P = (Array.isArray(papiers) ? papiers : []).filter((x) => x && memePret(x.numero, p.numero))
        .map((x) => ({ x, e: (x.echeances || []).filter((/** @type {any} */ e) => e && e.mois <= fin && e.mois >= `${an}-01` && Number.isInteger(e.capital)).sort((/** @type {any} */ u, /** @type {any} */ v) => v.mois.localeCompare(u.mois))[0] }))
        .filter((y) => y.e).sort((u, v) => dateP(v.x).localeCompare(dateP(u.x)));
      if (!P.length) { manque.push(`${nom} : aucun tableau d'amortissement lu avec le capital restant dû d'une échéance de ${an}`); continue; }
      // un papier plus récent du même prêt sans capital lisible (lettre de pause…) peut changer le tableau : à vérifier, jamais l'ancien pris en silence
      const recent = (Array.isArray(papiers) ? papiers : []).filter((x) => x && memePret(x.numero, p.numero) && dateP(x) > dateP(P[0].x) && (x.echeances || []).some((/** @type {any} */ e) => e && e.mois >= `${an}-01` && e.mois <= fin));
      if (recent.length) { manque.push(`${nom} : papier plus récent sans capital restant dû lisible (${recent.map((x) => x.fichier).join(', ')}) : tableau à jour à lire`); continue; }
      const { x, e } = P[0];
      let part = e.capital, dif = Number.isInteger(e.differe) ? e.differe : 0;
      if (p.quotePart === 'bien') {
        if (typeof b.quotePart !== 'number') { manque.push(`${nom} : prêt commun sans quote-part du bien (config/lmnp.json › quotePart)`); continue; }
        part = Math.round(e.capital * b.quotePart / 100); dif = Math.round(dif * b.quotePart / 100);
      }
      total += part; differe += dif;
      detail.push({ bien: String(b.nomCourt || b.nom), numero: String(p.numero), mois: e.mois, capital: e.capital, part, differe: dif, source: String(x.fichier || 'tableau de la banque') });
    }
  }
  return { centimes: manque.length ? null : total, differe, detail, manque };
}
