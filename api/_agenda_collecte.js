// Agenda 1 de la collecte (COL13, DC6 du 06/12/2026) : chaque case de collecte de config/lmnp.json et config/gestion.json
// (hors fréquence « unique ») a une DATE DE PASSAGE calculée, au lieu des deux dates fixes d'avant (le 8, le 10).
// Date de passage = date de sortie du papier + délai propre à sa source :
//  - « banque »      : relevé (dossier {BANQUES}, ou relevé mensuel / trimestriel / export d'une banque) : le LENDEMAIN du relevé ;
//  - « cleerz »      : robot Cleerz : du 8 au 10 du mois où sort le rapport (passage le 8, fenêtre jusqu'au 10) ;
//  - « fournisseur » : facture ou relevé d'un fournisseur (mensuel avec son jour d'émission « jour ») : le lendemain de la facture ;
//  - « échéance »    : papier annuel, de clôture, des revenus (« apres ») ou appel de fonds : le 1er jour du mois où il est dû
//                      (« limite » / « apres »), ou la date écrite « échéance 1er <mois> » dans « ou » ; le 1er jour du trimestre
//                      pour un appel de fonds de copropriété (même règle que api/_lmnp_dates.js).
// Date de sortie d'un mensuel : même règle que les cases (api/_lmnp.js, date habituelle) : jour « jour » (5 par défaut, 28 au
// plus) du mois couvert, ou du mois suivant si « moisSuivant ».
// 06/12 (relecture) : les PÉRIODES et la LIMITE de chaque case viennent du moteur des cases lui-même (api/_gestion.js ›
// casesGestion, qui appelle api/_lmnp.js › cases) : plus aucun découpage recopié ici. Sortie d'un mensuel ou d'un trimestriel
// = limite du moteur moins sa marge (« marge » du document en jours, 7 par défaut, la même que lit cases()) ; papier annuel =
// 1er jour du mois de sa limite (ou date « échéance » écrite, « échéance 1er mai » ou « échéance au 1er mai » ; illisible =
// alerte). Papier annuel ramené par un ROBOT : le relevé de l'année N n'existe qu'une fois l'année finie. Les exports Airbnb,
// Abritel, le décompte ETC et l'électricité OHM Saint-Maurice ont leur limite en janvier N + 1 (« limiteAnSuivant », lu par
// cases()) : passage le 2 janvier N + 1, avant leur limite, sans faux rouge. Plus de repli « robot » au 2 janvier (3e
// relecture) : un autre robot annuel suit la règle commune. Tout passage qui tomberait après la limite de sa case =
// case sans date et alerte. Ces robots gardent en plus un passage mensuel (config/lmnp.json › robots.passageMensuel).
// Sources à code (« code SMS » écrit dans « ou » d'un de leurs papiers : banques, Booking) : séances groupées. Une séance
// réunit les passages qui se suivent tant qu'elle tombe AU PLUS TARD à la limite la plus proche des cases qu'elle couvre (une
// case n'est jamais relevée après sa limite pour attendre les autres) ; elle a lieu au dernier passage du groupe (chaque
// papier est sorti ce jour-là). Avec la marge propre du Crédit Agricole Pro (11 jours) et de la Société Générale (17 jours),
// cela donne une seule séance par mois, le 6, quelques jours avant la plus proche des limites. Les passages d'un même jour
// sont groupés.
// Une case qui n'a pas de date est une ALERTE (jamais un oubli muet). Tout est calculé à la volée, en heure de Paris, sans
// stockage (le cœur des données reste dans Supabase) ; fonctions pures testées par tests/agenda-collecte.test.js ;
// op `sites` de api/home.js, vue « agenda » (écran public/sites.js, onglet « Agenda »).
import { createRequire } from 'node:module';
import { casesGestion } from './_gestion.js';
import { BIENS, cases } from './_lmnp.js';
import { docDeLAnnee } from './_doc_annee.js';

const req = createRequire(import.meta.url);
const CONFIG = () => ({ gestion: req('../config/gestion.json'), lmnp: req('../config/lmnp.json') });

const p2 = (n) => String(n).padStart(2, '0');
const iso = (an, mois, jour) => { const d = new Date(Date.UTC(an, mois - 1, jour)); return d.toISOString().slice(0, 10); };
const plus = (j, n) => { const d = new Date(`${j}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const aujourdhuiParis = (t = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(t);
// 07/12 (relecture F7) : une seule règle docDeLAnnee, partagée (api/_doc_annee.js)
export { docDeLAnnee } from './_doc_annee.js';
const sansAccents = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export const DELAIS = { banque: 1, fournisseur: 1, cleerz: 0, 'échéance': 0 };
export const CLEERZ = { debut: 8, fin: 10 };
const BANQUES = /^(?:cr[ée]dit agricole|lcl|bred|soci[ée]t[ée] g[ée]n[ée]rale|n26|bunq|trade republic|paypal)\b/i;
const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
/** Nom de la source lu dans « ou » (ce qui précède une parenthèse, une virgule ou un tiret), comme api/_sites.js. */
export const nomSource = (ou) => String(ou || '').split(/\s*[([,;·—–]\s*|\s+-\s+/)[0].trim();
/** Source à code : « code SMS » écrit dans « ou ». */
export const aCode = (ou) => /\bcode\s*sms\b/i.test(String(ou || ''));
/** Appel de fonds (copropriété) : sa date propre est le 1er jour du trimestre appelé. */
const appelDeFonds = (doc) => !!(doc.exigibilitePropre ?? (doc.id === 'copro' || /appels?\s+de\s+(?:fonds|provisions?|charges)/i.test(String(doc.nom || ''))));

/** Règle de délai d'un document : banque, cleerz, fournisseur ou échéance. */
export function regleDe(doc) {
  if (String(doc.collecte || '') === 'robot:cleerz') return 'cleerz';
  const periodique = ['mois', 'trimestre', 'cumul'].includes(doc.freq);
  if (periodique && (String(doc.dossier || '').startsWith('{BANQUES}') || (BANQUES.test(nomSource(doc.ou)) && !(doc.freq === 'trimestre' && appelDeFonds(doc))))) return 'banque';
  if (doc.freq === 'mois') return 'fournisseur';
  return 'échéance';
}
// « AXA (échéance 1er octobre) » : la date écrite dans « ou » l'emporte pour un papier annuel. Date impossible pour l'année
// (« 29 février » une année non bissextile, « 31 avril », mois inconnu) : { impossible } (case sans date, alerte), jamais un
// glissement muet au jour suivant.
export const echeanceEcrite = (ou, an) => {
  const t = String(ou || '');
  const m = /[ée]ch[ée]ance\s+(?:(?:le|au|du)\s+)?(1er|\d{1,2})\s+([a-zéû]+)/i.exec(t);
  if (!m) return /[ée]ch[ée]ance/i.test(t) ? { impossible: `échéance illisible dans « ${t.slice(0, 80)} »` } : null;
  const mois = MOIS.indexOf(sansAccents(m[2])) + 1, jour = m[1] === '1er' ? 1 : Number(m[1]);
  const texte = `${m[1]} ${m[2]}`;
  if (!mois) return { impossible: `échéance « ${texte} » illisible` };
  if (jour < 1 || jour > new Date(Date.UTC(an, mois, 0)).getUTCDate()) return { impossible: `échéance « ${texte} » impossible en ${an}` };
  return { jour, mois };
};
const MARGE_JOURS = 7; // marge du moteur des cases (api/_lmnp.js) : limite d'un mensuel ou d'un trimestriel = sortie + 7 jours
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const FREQS = ['mois', 'trimestre', 'an', 'an-1', 'an+1', 'cumul'];
/** Robots à passage mensuel (config/lmnp.json › robots.passageMensuel). */
export const robotsMensuels = (config = CONFIG()) => new Set(((config.lmnp.robots && config.lmnp.robots.passageMensuel) || {}).robots || []);

/**
 * Cases d'un document pour la période `an` (même découpage que api/_lmnp.js › cases) avec leur date de sortie et de passage
 * (avant regroupement). Aucune case pour « unique » (pas un papier de l'année) ni pour une année « absent ».
 * Une fréquence inconnue ou un mensuel sans mois donne une case SANS date (alerte).
 * @returns {{ periode: string, sortie: string|null, passage: string|null, fin?: string, regle: string, raison?: string }[]}
 */
export function passagesDoc(doc0, an) {
  const doc = docDeLAnnee(doc0, an);
  if (!doc || doc.absent || doc.freq === 'unique') return [];
  const regle = regleDe(doc), delai = (s) => plus(s, DELAIS[regle] || 0);
  const sansDate = (periode, raison) => ({ periode, sortie: null, passage: null, limite: null, regle, raison });
  if (!FREQS.includes(doc.freq)) return [sansDate(String(an), `fréquence « ${doc.freq} » inconnue`)];
  if (doc.freq === 'mois' && (!Array.isArray(doc.mois) || !doc.mois.length)) return [sansDate(`${an}-??`, 'mensuel sans liste de mois')];
  if (doc.freq === 'cumul') { // export sur période (bunq, Trade Republic, PayPal) : un export par mois, le lendemain de la fin du mois (pas de limite au moteur)
    return Array.from({ length: 12 }, (_, i) => { const sortie = iso(an, i + 2, 0); return { periode: `${an}-${p2(i + 1)}`, sortie, passage: delai(sortie), limite: null, regle }; });
  }
  // périodes et limites : moteur des cases, sans aucun fichier et « aujourd'hui » très tôt (chaque case revient « à venir »)
  const moteur = /** @type {any[]} */ (casesGestion(doc0, [], an, '0000-01-01'));
  return moteur.map((k) => {
    const periode = String(k.periode), limite = ISO.test(String(k.limite || '')) ? String(k.limite) : null;
    if (!limite) return sansDate(periode, 'pas de limite au moteur des cases');
    const marge = Number.isFinite(doc.marge) ? doc.marge : MARGE_JOURS; // même marge que cases()
    const r = passageDeCase(doc, an, periode, limite, marge, regle, delai);
    if (r.passage && r.passage > limite) return sansDate(periode, `passage le ${r.passage} après la limite du ${limite}`);
    return r;
  });
}
// Passage d'une case (avant le contrôle « jamais après la limite » fait par passagesDoc)
function passageDeCase(doc, an, periode, limite, marge, regle, delai) {
  const sansDate = (raison) => ({ periode, sortie: null, passage: null, limite: null, regle, raison });
  if (doc.freq === 'mois') {
    const sortie = plus(limite, -marge);
    // Cleerz : le rapport sort entre le 8 et le 10 : passage le 8, fenêtre jusqu'au 10
    if (regle === 'cleerz') { const m = sortie.slice(0, 8); return { periode, sortie: `${m}${p2(CLEERZ.debut)}`, passage: `${m}${p2(CLEERZ.debut)}`, fin: `${m}${p2(CLEERZ.fin)}`, limite, regle }; }
    return { periode, sortie, passage: delai(sortie), limite, regle };
  }
  if (doc.freq === 'trimestre') {
    // appel de fonds : échéance = 1er jour du trimestre ; autre trimestriel : date habituelle du moteur (limite − marge)
    const q = Number(periode.slice(-1));
    const sortie = regle === 'échéance' && appelDeFonds(doc) ? iso(an, q * 3 - 2, 1) : plus(limite, -marge);
    return { periode, sortie, passage: delai(sortie), limite, regle };
  }
  // papier annuel (an, an-1, an+1, clôture, « apres ») : 1er jour du mois de la limite du moteur, ou échéance écrite
  if (doc.freq === 'an' && !doc.cloture) {
    const e = echeanceEcrite(doc.ou, an);
    if (e && 'impossible' in e) return sansDate(String(e.impossible));
    if (e) return { periode, sortie: iso(an, e.mois, e.jour), passage: delai(iso(an, e.mois, e.jour)), limite, regle };
    // plus de repli « robot » au 2 janvier N+1 (3e relecture) : un relevé annuel pris une fois l'année finie a limiteAnSuivant
    // (limite en janvier N+1, donc passage le 2 janvier AVANT la limite) ; sinon il suit la règle commune ci-dessous
  }
  const sortie = `${limite.slice(0, 8)}01`;
  return { periode, sortie, passage: delai(sortie), limite, regle };
}

/** Tous les documents de collecte (hors « unique ») avec leur clé unique, au format de api/_sites.js (societe|groupe|doc, lmnp|bien|doc). */
export function documentsCollecte(config = CONFIG()) {
  const l = [];
  for (const [sid, soc] of Object.entries(config.gestion.societes)) {
    for (const gr of /** @type {any} */ (soc).groupes) for (const d of gr.docs) l.push({ cle: `${sid}|${gr.id}|${d.id}`, module: `${/** @type {any} */ (soc).nom} › ${gr.nom}`, doc: d });
  }
  for (const b of config.lmnp.biens) for (const d of b.docs) l.push({ cle: `lmnp|${b.id}|${d.id}`, module: `LMNP › ${b.nom}`, doc: d });
  // 07/12 (S6) : document absent toutes les années (ex. dépôt au greffe d'une société civile) : rien à collecter, hors agenda
  return l.filter((x) => x.doc.freq !== 'unique' && x.doc.absent !== true);
}

/**
 * Séances des sources à code (pur) : groupes de cases { passage, limite } dont la date (dernier passage du groupe) ne dépasse
 * aucune limite du groupe. @param {any[]} cases @returns {{ date: string, borne: string|null, cases: any[] }[]}
 */
export function seancesACode(cases) {
  const l = cases.filter((c) => c.aCode && c.passage).sort((a, b) => a.passage.localeCompare(b.passage) || String(a.cle).localeCompare(String(b.cle)));
  /** @type {{ date: string, borne: string|null, cases: any[] }[]} */
  const groupes = [];
  /** @type {{ date: string, borne: string|null, cases: any[] } | null} */
  let g = null;
  for (const c of l) {
    const borne = !g ? c.limite || null : [g.borne, c.limite].filter(Boolean).sort()[0] || null;
    if (g && (!borne || c.passage <= borne)) { g.cases.push(c); g.date = c.passage; g.borne = borne; continue; }
    g = { date: c.passage, borne: c.limite || null, cases: [c] };
    groupes.push(g);
  }
  return groupes;
}

/**
 * Cases sans date de passage encore attendues (période de l'année `an` ou après) : seul compte des écrans Agenda et Sites.
 * @param {any[]} cases cases de agendaCollecte @param {number} an @returns {any[]}
 */
export function casesSansDate(cases, an) {
  return cases.filter((c) => !c.passage && Number(String(c.periode).slice(0, 4)) >= an);
}

/**
 * Agenda de collecte vu le jour `auj` (AAAA-MM-JJ, heure de Paris) : cases des périodes an - 1, an et an + 1 (un papier de
 * l'exercice précédent passe cette année), séances groupées des sources à code (jamais après une limite), passages groupés par jour à partir d'aujourd'hui
 * (sur `horizon` jours), prochain passage de chaque document et alertes (document sans aucune date).
 * @param {{ auj?: string, config?: any, horizon?: number }} [o]
 */
export function agendaCollecte({ auj = aujourdhuiParis(), config = CONFIG(), horizon = 366 } = {}) {
  const an = Number(auj.slice(0, 4)), fin = plus(auj, horizon);
  const docs = documentsCollecte(config), alertes = [];
  /** @type {any[]} */
  const cases = [];
  // une source est « à code » si l'un de ses documents le dit (« Crédit Agricole Pro (code SMS) » vaut pour ses autres papiers)
  const aCodeSrc = new Set(docs.filter((x) => aCode(x.doc.ou) || x.doc.collecte === 'seance').map((x) => sansAccents(nomSource(x.doc.ou))));
  for (const x of docs) {
    const code = aCodeSrc.has(sansAccents(nomSource(x.doc.ou)));
    for (const a of [an - 1, an, an + 1]) {
      for (const c of passagesDoc(x.doc, a)) {
        const da = docDeLAnnee(x.doc, a); // 07/12 (relecture M1) : « où » et méthode de l'exercice a (aPartirDe, parAn)
        const base = { cle: x.cle, module: x.module, nom: da.nom, ou: da.ou || '', collecte: da.collecte || '', source: nomSource(da.ou), aCode: code, ...c };
        cases.push(base);
      }
    }
  }
  // cases sans date (3e relecture : la même fonction compte pour l'onglet Agenda, ses alertes et l'écran Sites)
  for (const c of casesSansDate(cases, an)) alertes.push({ cle: c.cle, nom: c.nom, periode: c.periode, raison: `case sans date de passage : ${c.raison}` });
  // Séances des sources à code : passages pris dans l'ordre ; un passage rejoint la séance en cours tant qu'il tombe au plus
  // tard à la plus proche des limites du groupe (sa propre limite comprise) ; la séance a lieu au dernier passage du groupe
  for (const g of seancesACode(cases)) for (const c of g.cases) { c.passagePropre = c.passage; c.passage = g.date; c.seance = true; }
  // Prochain passage de chaque document (au plus tôt aujourd'hui) ; aucun = alerte
  const prochains = {};
  for (const c of cases) if (c.passage && c.passage >= auj && (!prochains[c.cle] || c.passage < prochains[c.cle].date)) prochains[c.cle] = { date: c.passage, periode: c.periode, regle: c.regle, ...(c.seance ? { seance: true } : {}) };
  // document encore attendu (une case en an ou an + 1) sans passage à venir : alerte ; document arrêté (cases des années passées
  // seulement, ex. box payée par FCI depuis août 2025) : « terminé », sans alerte
  const attendu = (cle) => cases.some((c) => c.cle === cle && Number(c.periode.slice(0, 4)) >= an);
  const termines = docs.filter((x) => !attendu(x.cle)).map((x) => ({ cle: x.cle, nom: x.doc.nom }));
  const suivis = docs.filter((x) => attendu(x.cle));
  for (const x of suivis) if (!prochains[x.cle] && !alertes.some((a) => a.cle === x.cle)) alertes.push({ cle: x.cle, nom: x.doc.nom, periode: null, raison: 'aucun passage à venir' });
  // Passages groupés par jour, d'aujourd'hui à l'horizon
  const parJour = new Map();
  for (const c of cases) if (c.passage && c.passage >= auj && c.passage <= fin) { if (!parJour.has(c.passage)) parJour.set(c.passage, []); parJour.get(c.passage).push(c); }
  const jours = [...parJour.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, l]) => ({
    date, seance: l.some((c) => c.seance), sources: [...new Set(l.map((c) => c.source))].sort((a, b) => a.localeCompare(b, 'fr')),
    passages: l.sort((a, b) => a.cle.localeCompare(b.cle) || a.periode.localeCompare(b.periode)).map((c) => ({ cle: c.cle, module: c.module, nom: c.nom, ou: c.ou, collecte: c.collecte, periode: c.periode, regle: c.regle, sortie: c.sortie, ...(c.fin ? { fin: c.fin } : {}), ...(c.seance ? { seance: true, passagePropre: c.passagePropre } : {}) }))
  }));
  const datees = suivis.filter((x) => prochains[x.cle]).length;
  return { aujourdhui: auj, horizon: fin, total: { documents: suivis.length, dates: datees, sansDate: suivis.length - datees, termines: termines.length, cases: cases.length, casesSansDate: casesSansDate(cases, an).length, jours: jours.length }, prochains, jours, alertes, termines };
}

/**
 * Premier passage des papiers de l'année `an` (colonne « Prochain passage » d'une autre année que l'année en cours, &an=) :
 * { cle: { date, periode } }, séances à code comprises. @param {number} an
 */
export function premiersPassagesDeLAnnee(an, config = CONFIG()) {
  const a = agendaCollecte({ auj: `${an}-01-01`, config, horizon: 800 });
  /** @type {Record<string, { date: string, periode: string }>} */
  const r = {};
  for (const j of a.jours) for (const p of j.passages) if (String(p.periode).startsWith(String(an)) && !r[p.cle]) r[p.cle] = { date: j.date, periode: p.periode };
  return r;
}

/**
 * Prochain passage de chaque site ouvert (COL14) : le plus tôt des prochains passages de ses cases rattachées.
 * @param {any[]} liste sites (api/_sites.js) @param {Record<string, any>} prochains (agendaCollecte › prochains)
 * @param {any[]} cases cases avec cle, collecte, ou (api/_sites.js › casesDeCollecte) @param {(c: any) => any} siteDe site d'une case ou null
 * @returns {Record<string, string | null>}
 */
export function prochainsPassagesParSite(liste, prochains, cases, siteDe) {
  /** @type {Record<string, string | null>} */
  const r = Object.fromEntries(liste.filter((s) => !s.clos).map((s) => [s.id, null]));
  for (const c of cases) {
    const p = prochains[c.cle], site = p ? siteDe(c) : null;
    if (site && site.id in r && (!r[site.id] || p.date < /** @type {string} */ (r[site.id]))) r[site.id] = p.date;
  }
  return r;
}

/**
 * Robots à lancer le jour `auj` (COL13, suite) : les robots des sites (« robot:xxx » dans « collecte ») ne tournent plus à date
 * fixe (le 8) mais le jour de passage d'une de leurs cases ; Cleerz tourne chaque jour de sa fenêtre (du 8 au 10). Une case
 * passée sans robot (GitHub n'a pas tourné ce jour-là) est rattrapée pendant `rattrapage` jours : sans risque, le robot ne
 * range jamais deux fois le même papier (dejaRanges). Jamais de séance à code ici (elle demande Franck).
 * @param {{ auj?: string, config?: any, rattrapage?: number, bilans?: Record<string, any> | null }} [o]
 * @returns {{ robot: string, raisons: { cle: string, periode: string, passage: string }[] }[]}
 */
export function robotsDuJour({ auj = aujourdhuiParis(), config = CONFIG(), rattrapage = 2, bilans = null } = {}) {
  const an = Number(auj.slice(0, 4)), depuis = plus(auj, -rattrapage), parRobot = new Map();
  // relecture du 06/12 : rattrapage seulement si le robot n'a eu AUCUN passage réussi (bilan envoyé par envoyerBilan, date de
  // Paris) depuis le passage prévu ; le jour même (et la fenêtre Cleerz) il tourne toujours. Bilans illisibles (null, 3e relecture) :
  // une seule relance par passage prévu (le lendemain de la fin de sa fenêtre), jamais 3 ; robots/agenda-du-jour.mjs le signale.
  // D482 : un essai allé jusqu'au bout sans document, refusé ou arrêté par un code n'est pas rattrapé non plus (une connexion, pas trois)
  const reussiDepuis = (robot, passage) => { const b = bilans && bilans[robot]; return !!b && [b.reussi, b.traite].some((d) => d && aujourdhuiParis(new Date(d)) >= passage); };
  // code demandé depuis le passage prévu : plus d'essai, même dans la fenêtre (Cleerz) ; 0 document : la fenêtre continue, le papier peut sortir le lendemain
  const codeDepuis = (robot, passage) => { const b = bilans && bilans[robot]; return !!(b && b.code && aujourdhuiParis(new Date(b.code)) >= passage); };
  const garder = (robot, passage, finFenetre) => !codeDepuis(robot, passage) && (auj <= finFenetre || (bilans ? !reussiDepuis(robot, passage) : auj === plus(finFenetre, 1)));
  for (const x of documentsCollecte(config)) {
    const m = /^robot:([a-z]+)$/.exec(String(x.doc.collecte || ''));
    if (!m) continue;
    for (const a of [an - 1, an]) for (const c of passagesDoc(x.doc, a)) {
      if (!c.passage) continue;
      const finFenetre = c.fin || c.passage;
      if (!(c.passage <= auj && finFenetre >= depuis)) continue;
      if (!garder(m[1], c.passage, finFenetre)) continue;
      if (!parRobot.has(m[1])) parRobot.set(m[1], []);
      parRobot.get(m[1]).push({ cle: x.cle, periode: c.periode, passage: c.passage });
    }
  }
  // passage mensuel des robots dont les papiers sortent chaque mois (config/lmnp.json › robots.passageMensuel) : le « jour » de
  // chaque mois, rattrapage compris, en plus de l'agenda (leur case annuelle seule ne les ferait tourner qu'une fois par an)
  const pm = (config.lmnp.robots && config.lmnp.robots.passageMensuel) || null;
  if (pm && Array.isArray(pm.robots)) {
    const passage = `${auj.slice(0, 8)}${p2(Math.min(Number(pm.jour) || 8, 28))}`;
    if (passage <= auj && passage >= depuis) for (const r of pm.robots) {
      if (!garder(r, passage, passage)) continue;
      if (!parRobot.has(r)) parRobot.set(r, []);
      parRobot.get(r).push({ cle: `robot:${r}`, periode: auj.slice(0, 7), passage, mensuel: true });
    }
  }
  return [...parRobot.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([robot, raisons]) => ({ robot, raisons }));
}

// D288 (16/12/2026) : les robots GitHub n'ouvrent plus un site sans avoir cherché la pièce avant (même règle que pc/fouille.mjs, D286).
// Le moteur des cases de l'appli (api/_lmnp.js › cases) dit si la pièce attendue est déjà rangée, sur les vrais noms de fichiers.
// Liste illisible = site pas ouvert. Aucun mail lu ici : les pièces reçues par mail sont déjà rangées dans ces dossiers par l'appli.
const moisAvant = (auj) => { const [a, m] = auj.split('-').map(Number); return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`; };
// « AXA habitation - Avis 2026-05-01.pdf » : le moteur lit la date en tête du nom ; une date écrite plus loin y est recopiée
const dateEnTete = (nom) => { const m = /^20\d\d-/.test(nom) ? null : /20\d\d-(?:0[1-9]|1[0-2])-\d\d/.exec(nom); return m ? `${m[0]} - ${nom}` : nom; };
// Relecture du 16/12 : preuve plus stricte que les mots du catalogue (un PV d'assemblée n'est pas un appel de fonds, une indemnité
// n'est pas un avis d'échéance). Nom ambigu = pièce manquante, donc site ouvert, jamais un faux « déjà rangé ».
const PREUVE = {
  copro: (n) => /appel|provision|\bAF T[1-4]\b/i.test(n) && !/\bpv\b|assembl|d[ée]compte/i.test(n),
  decompte: (n) => /d[ée]compte/i.test(n),
  assu: (n) => /\baxa\b/i.test(n) && /[ée]ch[ée]ance/i.test(n) && !/attestation|emprunteur|indemnit|sinistre|virement/i.test(n)
};
// Relevé d'une plateforme : le mois fini est prouvé par un relevé fait après sa fin (date au jour en tête), ou par le rapport de ce mois
const RELEVE = /versement|paiement|montant pay[ée]|transaction|rapport de revenus/i;
const prouveLeMois = (n, mois) => RELEVE.test(n) && !/commission|facture/i.test(n) && ((/^20\d\d-\d\d-\d\d\b/.test(n) && n.slice(0, 7) > mois) || (n.startsWith(`${mois} - `) && /rapport de revenus/i.test(n)));

/**
 * Pièces encore à prendre sur un site, parmi celles dont la date de passage est arrivée depuis un an au plus.
 * @param {string} site @param {string} auj AAAA-MM-JJ
 * @param {(bien: string, an: number) => Promise<string[]>} lire noms des fichiers rangés (lève si illisible)
 * @returns {Promise<{ connu: boolean, manquent: string[] }>} connu = false : aucune pièce attendue n'est décrite pour ce site
 */
export async function piecesQuiManquent(site, auj, lire) {
  const an = Number(auj.slice(0, 4)), depuis = `${an - 1}${auj.slice(4)}`, vus = new Map(), manquent = [];
  const noms = (bien, a) => { const c = `${bien}|${a}`; if (!vus.has(c)) vus.set(c, lire(bien, a)); return vus.get(c); };
  const docs = BIENS.flatMap((b) => b.docs.filter((d) => d.collecte === `robot:${site}`).map((d) => ({ b, d })));
  let connu = false;
  const releve = docs.length && robotsMensuels().has(site) && docs.every(({ d }) => d.freq === 'an'); // Airbnb, Abritel
  for (const { b, d } of releve ? [] : docs) {
    for (const a of [an - 1, an]) {
      const dus = passagesDoc(d, a).filter((p) => p.passage && p.passage <= auj && p.passage > depuis).map((p) => p.periode);
      if (!dus.length) continue;
      connu = true;
      const fichiers = (await noms(b.nomCourt, a)).filter((n) => !PREUVE[d.id] || PREUVE[d.id](n.normalize('NFC'))).map((nom) => ({ nom: dateEnTete(nom) }));
      for (const c of cases(d, fichiers, a, auj)) if (dus.includes(String(c.periode)) && c.etat !== 'ok') manquent.push(`${b.nomCourt} ${d.id} ${c.periode}`);
    }
  }
  // Airbnb, Abritel : case annuelle, mais un relevé chaque mois (robots.passageMensuel) ; celui de janvier couvre toute l'année finie
  if (releve) {
    connu = true;
    const mois = moisAvant(auj), a = Number(mois.slice(0, 4)), tous = [];
    for (const bien of [...new Set([...docs.map(({ b }) => b.nomCourt), 'Commun', 'Recettes'])]) for (const x of new Set([a, an])) tous.push(...await noms(bien, x));
    if (!tous.some((n) => docs[0].d.mots.test(n) && prouveLeMois(n.normalize('NFC'), mois))) manquent.push(`${site} ${mois}`);
  }
  return { connu, manquent };
}

/** Faut-il ouvrir ce site ? `parFranck` : bouton « Tester » de l'appli (PAR_FRANCK=oui), pressé par Franck, jamais par Claude. */
export async function verrou(site, auj, lire, parFranck = false) {
  if (parFranck) return { ouvrir: true, raison: 'bouton « Tester » pressé par l’utilisateur' };
  try {
    const { connu, manquent } = await piecesQuiManquent(site, auj, lire);
    if (!connu) return { ouvrir: false, raison: 'aucune pièce attendue à cette date' };
    return manquent.length ? { ouvrir: true, raison: `manque : ${manquent.join(', ')}` } : { ouvrir: false, trouve: true, raison: 'pièces déjà rangées' };
  } catch (e) { return { ouvrir: false, erreur: `fouille impossible, site pas ouvert : ${e.message}` }; }
}
