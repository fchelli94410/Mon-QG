// Lot FCI-B3-34-7a (22/12/2026, liste des cas /mnt/project-files/refaire-zero/fci/cas-B3-34-7.md, périmètre 34-7a relu « pro ») :
// « fait enregistré » (dossier permanent) de la plaquette et du PV d'approbation de l'exercice précédent. Comme un
// expert-comptable, la pièce est REGARDÉE une fois par deux agents séparés et notée en base ; le programme ne relit pas la pièce :
// il vérifie que le fait existe, que l'empreinte du fichier est la même, et que les totaux et le résultat sont égaux aux cases
// lues par le programme (liasse de l'an dernier) et au PV lu par juridique.js. Fichier changé = le fait tombe.
// Fonctions pures, sans réseau, une seule règle pour toutes les entités.
// Statut rendu : « bilan-n1-identifie » ou « a-prouver » ; JAMAIS « prouvee » (consigne 2 : document + banque ; un bilan repris
// n'est pas une preuve).
// LIMITES ÉCRITES :
//  - le programme vérifie deux noms d'agents distincts et deux dates valides ; il ne prouve pas leur indépendance ;
//  - sans lecture du PDF (extraction reportée au lot 34-7b), citations, dates, décision et dénomination reposent sur la
//    concordance des deux lectures ; seuls les totaux et le résultat sont recoupés par le programme (cases lues, PV lu) ;
//  - la dénomination n'est comparée qu'entre plaquette et PV (elle reste en base, jamais dans le dépôt public) ; le SIREN n'est
//    comparé que s'il est donné des deux côtés ;
//  - exercice décalé (autre que 01/01 - 31/12) refusé ; écart d'arrondi d'impression (1 €) refusé par prudence.
// Source : PCG art. 112-2 (bilan d'ouverture = bilan de clôture N-1) ; approbation des comptes par l'associé ou l'assemblée
// (SARL : C. com. L223-31 ; SAS : statuts), lue sur le PV.
import { arrondiEuro } from '../preuves/liasse.js';

export const SORTES_FAIT = /** @type {const} */ (['plaquette', 'pv-approbation', 'recu-don', 'pv-sci', 'pages-vues']);
export const STATUT_IDENTIFIE = 'bilan-n1-identifie';
/** valeurs obligatoires (chacune avec une citation) par sorte */
export const CHAMPS_FAIT = /** @type {Record<string, string[]>} */ ({
  plaquette: ['denomination', 'du', 'au', 'resultat_net', 'total_actif_net', 'total_passif'],
  'pv-approbation': ['denomination', 'exercice_au', 'resultat_net', 'date_decision', 'decision'],
  'recu-don': ['organisme', 'donateur', 'montant', 'date_versement', 'mode'], // lot fait-lu-1
  // lot chelsy-qp-ag : PV de l'AG d'une SCI dont l'entité est associée (denomination = la SCI ; associe = l'entité ; quote_part signée comme imprimée)
  'pv-sci': ['denomination', 'siren', 'exercice_au', 'resultat_net', 'date_decision', 'decision', 'associe', 'parts', 'quote_part', 'attribution'],
  // lot constat-pages-1 : pages d'un fichier vues à l'œil, « rien à lire » (constat sans citation, seule valeur 'rien-a-lire')
  'pages-vues': ['pages'],
});
const MONTANTS = new Set(['resultat_net', 'total_actif_net', 'total_passif', 'montant', 'quote_part']);
const DATES = new Set(['du', 'au', 'exercice_du', 'exercice_au', 'date_decision', 'date_versement']);
const HEX = /^[0-9a-f]{64}$/;
const ISO = /^\d{4}-\d\d-\d\d$/;

/** sorte inconnue ou nom d'une propriété du langage (« constructor ») : aucun champ, jamais une exception @param {any} s */
const champsDe = (s) => (Object.hasOwn(CHAMPS_FAIT, String(s)) ? CHAMPS_FAIT[String(s)] : []);
const estObjet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const dateVraie = (/** @type {any} */ d) => typeof d === 'string' && ISO.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
/** date et heure de lecture : AAAA-MM-JJTHH:MM… réelle */
const instantVrai = (/** @type {any} */ d) => typeof d === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(d) && dateVraie(d.slice(0, 10)) && !Number.isNaN(Date.parse(d));
const jour = (/** @type {Date} */ m) => m.toISOString().slice(0, 10);

/** Dénomination comparable : casse, accents, ponctuation (S.A.R.L. = SARL), apostrophes et espaces (insécables compris). @param {any} s */
export function normaliserNom(s) {
  return String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[\u2018\u2019\u02bc'`]/g, ' ').replace(/[.,;:()«»"\-_/\u2010-\u2015]/g, ' ').replace(/(?<=\b[a-z]) (?=[a-z]\b)/g, '')
    .replace(/[\s\u00a0\u202f]+/g, ' ').trim();
}
const NOMS = new Set(['denomination', 'organisme', 'donateur', 'associe']);
const sansBlanc = (/** @type {any} */ x) => String(x ?? '').replace(/\s/g, '');
/** même valeur pour un champ : nom comparé sans casse ni ponctuation, SIREN sans espaces @param {string} k @param {any} va @param {any} vb */
export const memeValeur = (k, va, vb) => (NOMS.has(k) ? normaliserNom(va) === normaliserNom(vb) : k === 'siren' ? sansBlanc(va) === sansBlanc(vb) : JSON.stringify(va) === JSON.stringify(vb));
/** nom comparé sans casse, ponctuation ni espaces (normaliserNom puis espaces retirés) ; exporté pour le relevé du compte courant chez la SCI
 * (lot chelsy-cc-sci-3 : « SCI LES 9 X » = « SCI LES 9X », aucune seconde normalisation) */
export const nomAgent = (/** @type {any} */ s) => normaliserNom(s).replace(/ /g, '');

/** @param {{ entite: any, exercice: any, sorte: any, empreinte: any }} f @returns {string | null} */
export function cleFaitEnregistre({ entite, exercice, sorte, empreinte }) {
  if (typeof entite !== 'string' || !/^[A-Za-z0-9-]+$/.test(entite)) return null;
  if (!Number.isInteger(exercice) || !SORTES_FAIT.includes(/** @type {any} */ (sorte)) || typeof empreinte !== 'string' || !HEX.test(empreinte)) return null;
  return `enregistre:${entite.toLowerCase()}:${exercice}:${sorte}:${empreinte}`;
}

/** @param {any} cle @returns {{ entite: string, exercice: number, sorte: string, empreinte: string } | null} */
export function lireCle(cle) {
  const m = /^enregistre:([a-z0-9-]+):(\d{4}):(plaquette|pv-approbation|recu-don|pv-sci|pages-vues):([0-9a-f]{64})$/.exec(String(cle ?? ''));
  return m ? { entite: m[1], exercice: Number(m[2]), sorte: m[3], empreinte: m[4] } : null;
}

/** Une lecture d'agent : contrôle de forme. @param {any} l @param {Date} maintenant @returns {string[]} */
function erreursLecture(l, maintenant) {
  if (!estObjet(l)) return ['lecture illisible (objet attendu)'];
  const e = [];
  if (!SORTES_FAIT.includes(l.sorte)) e.push('sorte inconnue');
  if (typeof l.entite !== 'string' || !l.entite) e.push('entité absente');
  if (!Number.isInteger(l.exercice)) e.push('exercice absent');
  if (!estObjet(l.fichier) || typeof l.fichier.empreinte !== 'string' || !HEX.test(l.fichier.empreinte)) e.push('empreinte du fichier absente ou illisible');
  if (!Number.isInteger(l.page) || l.page < 1) e.push('page absente');
  if (!estObjet(l.lu_par) || !nomAgent(l.lu_par.agent)) e.push('agent absent');
  else if (!instantVrai(l.lu_par.date)) e.push('date de lecture illisible');
  else if (Date.parse(l.lu_par.date) > maintenant.getTime()) e.push('date de lecture future');
  if (!estObjet(l.valeurs)) return [...e, 'valeurs absentes'];
  if (l.sorte === 'pages-vues') return [...e, ...erreursPagesVues(l)];
  const cites = new Set((Array.isArray(l.citations) ? l.citations : []).filter((c) => estObjet(c) && typeof c.phrase === 'string' && c.phrase.trim()).map((c) => c.champ));
  for (const k of champsDe(l.sorte)) {
    const v = l.valeurs[k];
    if (v === undefined || v === null || v === '') { e.push(`valeur « ${k} » absente`); continue; }
    if (!cites.has(k)) e.push(`valeur « ${k} » sans phrase citée`);
  }
  for (const [k, v] of Object.entries(l.valeurs)) {
    if (v !== undefined && v !== null && !(champsDe(l.sorte)).includes(k) && !cites.has(k)) e.push(`valeur « ${k} » sans phrase citée`);
    if (MONTANTS.has(k) && !Number.isInteger(v)) e.push(`montant « ${k} » illisible (centimes entiers attendus)`);
    if (DATES.has(k) && v !== undefined && v !== null && !dateVraie(v)) e.push(`date « ${k} » illisible (AAAA-MM-JJ attendu)`);
  }
  if (l.valeurs.denomination !== undefined && (typeof l.valeurs.denomination !== 'string' || !normaliserNom(l.valeurs.denomination))) e.push('dénomination illisible (texte non vide attendu)');
  if ((l.sorte === 'pv-approbation' || l.sorte === 'pv-sci') && l.valeurs.decision !== undefined && l.valeurs.decision !== 'approuve') e.push('décision autre qu\'approbation des comptes');
  if (l.sorte === 'pv-sci') { // lot chelsy-qp-ag
    if (l.valeurs.attribution !== undefined && l.valeurs.attribution !== 'associes') e.push('attribution autre qu\'aux associés');
    if (l.valeurs.parts !== undefined && (!Number.isInteger(l.valeurs.parts) || l.valeurs.parts <= 0)) e.push('parts illisibles (entier positif attendu)');
    if (Number.isInteger(l.valeurs.quote_part) && Number.isInteger(l.valeurs.resultat_net) && l.valeurs.quote_part * l.valeurs.resultat_net < 0) e.push('quote-part de signe contraire au résultat');
  }
  return e;
}

/**
 * Lot constat-pages-1 : phrase d'une page « rien à lire » sans montant ni chiffre, hors numéro de page (« page N », « N/M », « N de M »,
 * « N sur M », avec N ≤ M ≤ 999). Contrôlée à la lecture (fait-lu.js) ET sur le fait relu en base (erreursPagesVues). @param {string} phrase
 */
export function phraseSansMontant(phrase) {
  const t = String(phrase).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[\u00a0\u202f\u2009]/g, ' ');
  if (/€|\$|\d,\d{2}\b|\b(eur|euros?|montant|total|ttc|ht|prix|somme|solde|cent|cents|mille)\b/.test(t)) return false;
  let faux = false;
  const reste = t.replace(/\b(\d{1,3}) ?(\/|de|sur) ?(\d{1,3})\b/g, (_, a, __, b) => { if (Number(a) > Number(b) || Number(a) < 1) faux = true; return ' '; })
    .replace(/\bpages? ?\d{1,3}\b/g, ' ');
  return !faux && !/\d/.test(reste);
}

/** Lot constat-pages-1 : lecture « pages-vues » (une lecture seule, ou le fait fusionné qui porte les citations des deux). @param {any} l */
function erreursPagesVues(l) {
  const e = [], p = l.valeurs.pages;
  const ok = Array.isArray(p) && p.length >= 1 && p.length <= 200 && p.every((/** @type {any} */ x, /** @type {number} */ i) => Number.isInteger(x) && x >= 1 && (i === 0 || x > p[i - 1]));
  if (!ok) return ['pages illisibles (numéros croissants, sans double, 1 à 200)'];
  if (l.valeurs.constat !== 'rien-a-lire') e.push('constat autre que « rien-a-lire »');
  for (const k of Object.keys(l.valeurs)) if (k !== 'pages' && k !== 'constat') e.push(`valeur « ${k} » non prévue pour cette sorte`);
  if (l.page !== p[0]) e.push('page ≠ première page de la liste');
  const cs = (Array.isArray(l.citations) ? l.citations : []).filter((/** @type {any} */ c) => estObjet(c));
  if (cs.some((/** @type {any} */ c) => c.champ !== 'pages' || typeof c.phrase !== 'string' || !c.phrase.trim())) e.push('citation illisible (champ « pages » et phrase attendus)');
  if (cs.some((/** @type {any} */ c) => !p.includes(c.page))) e.push('citation d\'une page hors de la liste');
  if (cs.some((/** @type {any} */ c) => typeof c.phrase === 'string' && !phraseSansMontant(c.phrase))) e.push('montant ou chiffre dans la phrase d\'une page dite « rien à lire »');
  for (const n of p) if (!cs.some((/** @type {any} */ c) => c.page === n)) e.push(`page ${n} sans phrase citée`);
  return e;
}

/**
 * Deux lectures d'agents distincts → fait (accord: true), ou refus nommant le champ. Citations non exigées identiques.
 * @param {any} a @param {any} b @param {Date} [maintenant]
 * @returns {{ ok: true, cle: string, fait: any } | { ok: false, raison: string }}
 */
export function fusionnerLectures(a, b, maintenant = new Date()) {
  const ea = erreursLecture(a, maintenant), eb = erreursLecture(b, maintenant);
  if (ea.length || eb.length) return { ok: false, raison: [...ea.map((x) => `lecture A : ${x}`), ...eb.map((x) => `lecture B : ${x}`)].join(' ; ') };
  if (nomAgent(a.lu_par.agent) === nomAgent(b.lu_par.agent)) return { ok: false, raison: 'deux agents distincts exigés' };
  for (const k of ['sorte', 'entite', 'exercice', 'page']) if (a[k] !== b[k]) return { ok: false, raison: `lectures différentes : ${k}` };
  if (a.fichier.empreinte !== b.fichier.empreinte) return { ok: false, raison: 'lectures différentes : empreinte du fichier' };
  for (const k of new Set([...Object.keys(a.valeurs), ...Object.keys(b.valeurs)])) {
    if (!memeValeur(k, a.valeurs[k], b.valeurs[k])) return { ok: false, raison: `lectures différentes : ${k}` };
  }
  const cle = cleFaitEnregistre({ entite: a.entite, exercice: a.exercice, sorte: a.sorte, empreinte: a.fichier.empreinte });
  if (!cle) return { ok: false, raison: 'clé impossible (entité, exercice, sorte ou empreinte)' };
  return { ok: true, cle, fait: {
    sorte: a.sorte, entite: a.entite, exercice: a.exercice, fichier: { ...a.fichier }, page: a.page,
    citations: [...a.citations, ...b.citations], valeurs: { ...a.valeurs },
    lu_par: [{ agent: a.lu_par.agent, date: a.lu_par.date }, { agent: b.lu_par.agent, date: b.lu_par.date }], accord: true,
  } };
}

/**
 * Le fait de (entité, an − 1, sorte) portant l'empreinte actuelle du fichier, ou la raison.
 * @param {{ cle: string, valeur: any }[]} faits @param {string} entite @param {number} exercice @param {string} sorte @param {any} empreinte @param {Date} maintenant
 */
function trouver(faits, entite, exercice, sorte, empreinte, maintenant) {
  const nom = sorte === 'plaquette' ? 'plaquette' : sorte === 'pv-sci' ? 'PV de la SCI' : sorte === 'recu-don' ? 'reçu du don' : sorte === 'pages-vues' ? 'pages vues à l\'œil' : 'PV d\'approbation';
  const miens = (faits || []).map((f) => ({ f, k: lireCle(f && f.cle) })).filter((x) => x.k && x.k.entite === entite.toLowerCase() && x.k.exercice === exercice && x.k.sorte === sorte);
  if (!miens.length) return { raison: `${nom} : fait enregistré absent` };
  if (typeof empreinte !== 'string' || !HEX.test(empreinte)) return { raison: `${nom} : empreinte actuelle du fichier absente` };
  const memes = miens.filter((y) => /** @type {any} */ (y.k).empreinte === empreinte);
  if (memes.length > 1) return { raison: `${nom} : faits enregistrés en double pour le même fichier` };
  const x = memes[0];
  if (!x) return { raison: `${nom} : fichier changé depuis l'enregistrement` };
  const v = x.f.valeur;
  if (!estObjet(v) || !estObjet(v.valeurs) || !estObjet(v.fichier)) return { raison: `${nom} : fait illisible` };
  if (v.sorte !== sorte || String(v.entite).toLowerCase() !== entite.toLowerCase() || v.exercice !== exercice || v.fichier.empreinte !== empreinte) return { raison: `${nom} : clé et valeur du fait discordantes (entité, exercice, sorte ou empreinte)` };
  if (v.accord !== true) return { raison: `${nom} : lectures non concordantes (accord absent)` };
  const lp = Array.isArray(v.lu_par) ? v.lu_par : [];
  const dates = lp.map((l) => Date.parse(estObjet(l) ? l.date : ''));
  if (lp.length !== 2 || new Set(lp.map((l) => nomAgent(estObjet(l) ? l.agent : ''))).size !== 2 || lp.some((l) => !nomAgent(estObjet(l) ? l.agent : ''))) return { raison: `${nom} : deux agents distincts exigés` };
  if (lp.some((l) => !instantVrai(estObjet(l) ? l.date : '')) || dates.some((d) => d > maintenant.getTime())) return { raison: `${nom} : date de lecture illisible ou future` };
  const e = erreursLecture({ ...v, lu_par: lp[0] }, maintenant);
  if (e.length) return { raison: `${nom} : ${e.join(' ; ')}` };
  return { valeurs: v.valeurs, texte_verifie: v.texte_verifie === true, limite: typeof v.limite === 'string' ? v.limite : null };
}

/**
 * Lot chelsy-qp-ag : fait enregistré d'une sorte, lu par clé exacte, REVALIDÉ (deux agents, accord, dates, champs), sans lecture
 * du fichier. Limite : l'empreinte actuelle du fichier n'est pas relue (un fichier remplacé n'est vu qu'en changeant la config).
 * @param {{ cle: string, valeur: any }[]} faits @param {string} entite @param {number} exercice @param {string} sorte @param {any} empreinte @param {Date} [maintenant]
 * @returns {{ valeurs?: any, texte_verifie?: boolean, limite?: string | null, raison?: string }}
 */
export function faitEnregistre(faits, entite, exercice, sorte, empreinte, maintenant = new Date()) {
  return trouver(faits, entite, exercice, sorte, empreinte, maintenant);
}

/**
 * Identité du bilan de l'exercice précédent : plaquette et PV d'approbation enregistrés, recoupés avec les cases lues de la
 * liasse N-1 et le PV lu par juridique.js.
 * @param {{ entite: string, an: number, faits: { cle: string, valeur: any }[], empreintes: { plaquette?: any, pv?: any },
 *   cases: { empreinte?: any, cases?: Record<string, { etat?: string, centimes?: any }> } | null,
 *   pv: { doc?: any, date_ag?: any, clos?: any, sens?: any, resultat?: any, siren?: any } | null, maintenant?: Date }} e
 *   cases = jeu de la plaquette N-1 (empreinte du fichier, cases « 2033-A|110 »…) ; pv = PV d'approbation lu par juridique.js
 *   (pv_affectation du jeu jur : doc = « doc:<empreinte>:<version> », exigé égal au fait PV ; null si non lu, refusé ou
 *   signature non vue par config › signes_pv ; siren facultatif, comparé s'il est donné)
 * @returns {{ ok: boolean, statut: string, raisons: string[] }}
 */
export function verifierIdentiteBilanN1({ entite, an, faits, empreintes, cases, pv, maintenant = new Date() }) {
  const n1 = an - 1, R = /** @type {string[]} */ ([]);
  const P = trouver(faits, entite, n1, 'plaquette', empreintes && empreintes.plaquette, maintenant);
  const V = trouver(faits, entite, n1, 'pv-approbation', empreintes && empreintes.pv, maintenant);
  if (P.raison) R.push(P.raison);
  if (V.raison) R.push(V.raison);
  const p = /** @type {any} */ (P.valeurs), v = /** @type {any} */ (V.valeurs);
  if (p) {
    if (p.du !== `${n1}-01-01` || p.au !== `${n1}-12-31`) R.push(String(p.au).slice(0, 4) !== String(n1) ? `plaquette : autre exercice (clos le ${p.au}, attendu ${n1}-12-31)` : 'plaquette : exercice décalé non pris en charge');
    if (!cases || cases.empreinte !== (empreintes && empreintes.plaquette)) R.push('plaquette : cases lues dans un autre fichier que le fait enregistré');
    else {
      const lu = (/** @type {string} */ k) => {
        const c = cases.cases ? cases.cases[`2033-A|${k}`] : null;
        return c && (c.etat === 'imprime' || c.etat === 'vide-ancre') && Number.isInteger(c.centimes) ? /** @type {number} */ (c.centimes) : null;
      };
      const [c110, c112, c136, c180] = ['110', '112', '136', '180'].map(lu);
      [['110', c110], ['112', c112], ['136', c136], ['180', c180]].forEach(([k, c]) => { if (c === null) R.push(`plaquette : case 2033-A ${k} non lue`); });
      const eu = (/** @type {number} */ x) => arrondiEuro(x);
      if (c110 !== null && c112 !== null && p.total_actif_net !== c110 - c112) R.push(`plaquette : total actif net ≠ cases 110 − 112 (écart ${eu(p.total_actif_net - (c110 - c112))} €)`);
      if (c180 !== null && p.total_passif !== c180) R.push(`plaquette : total passif ≠ case 180 (écart ${eu(p.total_passif - c180)} €)`);
      if (p.total_actif_net !== p.total_passif) R.push(`plaquette : total actif net ≠ total passif (écart ${eu(p.total_actif_net - p.total_passif)} €)`);
      if (c136 !== null && eu(p.resultat_net) !== eu(c136)) R.push(`plaquette : résultat ≠ case 136 (écart ${eu(p.resultat_net) - eu(c136)} €)`);
    }
  }
  if (v) {
    if (v.exercice_au !== `${n1}-12-31`) R.push(`PV : exercice approuvé (clos le ${v.exercice_au}) ≠ ${n1}-12-31`);
    if (v.exercice_du !== undefined && v.exercice_du !== null && v.exercice_du !== `${n1}-01-01`) R.push('PV : début d\'exercice cité ≠ 01/01');
    if (!(v.date_decision > `${n1}-12-31`) || v.date_decision > jour(maintenant)) R.push('PV : date de décision avant la clôture ou future');
    if (!pv) R.push('PV non signé ou non lu : approbation non prouvée');
    else if (typeof pv.doc !== 'string' || String(pv.doc).split(':')[1] !== (empreintes && empreintes.pv)) R.push('PV lu par le programme dans un autre fichier que le fait enregistré');
    else {
      if (pv.date_ag !== v.date_decision) R.push('PV : date lue par le programme ≠ date du fait');
      if (pv.clos !== n1) R.push('PV : exercice clos lu par le programme ≠ exercice précédent');
      const lu = Number.isInteger(pv.resultat) && pv.resultat >= 0 && (pv.sens === 'benefice' || pv.sens === 'perte') ? (pv.sens === 'perte' ? -1 : 1) * pv.resultat : null;
      if (lu === null) R.push('PV : résultat non lu par le programme');
      else if (arrondiEuro(lu) !== arrondiEuro(v.resultat_net)) R.push('PV : résultat lu par le programme ≠ résultat du fait');
      if (v.siren && pv.siren && String(v.siren).replace(/\s/g, '') !== String(pv.siren)) R.push('PV : SIREN du fait ≠ SIREN lu');
    }
  }
  if (p && v) {
    if (arrondiEuro(v.resultat_net) !== arrondiEuro(p.resultat_net)) R.push('résultat du PV ≠ résultat de la plaquette');
    if (normaliserNom(p.denomination) !== normaliserNom(v.denomination)) R.push('dénomination de la plaquette ≠ dénomination du PV');
    if (p.siren && v.siren && String(p.siren).replace(/\s/g, '') !== String(v.siren).replace(/\s/g, '')) R.push('SIREN de la plaquette ≠ SIREN du PV');
  }
  return { ok: !R.length, statut: R.length ? 'a-prouver' : STATUT_IDENTIFIE, raisons: R };
}
