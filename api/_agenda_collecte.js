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
// Sources à code (« code SMS » écrit dans « ou » d'un de leurs papiers : banques, Booking) : UNE séance mensuelle ; tous leurs passages d'un même mois
// sont regroupés au dernier d'entre eux (chaque papier est sorti ce jour-là). Les passages d'un même jour sont groupés.
// Une case qui n'a pas de date est une ALERTE (jamais un oubli muet). Tout est calculé à la volée, en heure de Paris, sans
// stockage (le cœur des données reste dans Supabase) ; fonctions pures testées par tests/agenda-collecte.test.js ;
// op `sites` de api/home.js, vue « agenda » (écran public/sites.js, onglet « Agenda »).
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
const CONFIG = () => ({ gestion: req('../config/gestion.json'), lmnp: req('../config/lmnp.json') });

const p2 = (n) => String(n).padStart(2, '0');
const iso = (an, mois, jour) => { const d = new Date(Date.UTC(an, mois - 1, jour)); return d.toISOString().slice(0, 10); };
const plus = (j, n) => { const d = new Date(`${j}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const aujourdhuiParis = (t = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(t);
const docDeLAnnee = (doc, an) => (doc && doc.parAn && doc.parAn[an] ? { ...doc, ...doc.parAn[an] } : doc);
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
// « AXA (échéance 1er octobre) » : la date écrite dans « ou » l'emporte pour un papier annuel
const echeanceEcrite = (ou) => {
  const m = /[ée]ch[ée]ance\s+(?:le\s+)?(1er|\d{1,2})\s+([a-zéû]+)/i.exec(String(ou || ''));
  const mois = m ? MOIS.indexOf(sansAccents(m[2])) + 1 : 0;
  return m && mois ? { jour: m[1] === '1er' ? 1 : Number(m[1]), mois } : null;
};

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
  const sansDate = (periode, raison) => ({ periode, sortie: null, passage: null, regle, raison });
  if (doc.freq === 'mois') {
    if (!Array.isArray(doc.mois) || !doc.mois.length) return [sansDate(`${an}-??`, 'mensuel sans liste de mois')];
    return doc.mois.map((m) => {
      const [as, ms] = doc.moisSuivant ? (m === 12 ? [an + 1, 1] : [an, m + 1]) : [an, m];
      // Cleerz : le rapport sort entre le 8 et le 10 : passage le 8, fenêtre jusqu'au 10
      if (regle === 'cleerz') return { periode: `${an}-${p2(m)}`, sortie: iso(as, ms, CLEERZ.debut), passage: iso(as, ms, CLEERZ.debut), fin: iso(as, ms, CLEERZ.fin), regle };
      const sortie = iso(as, ms, Math.min(Number(doc.jour) || 5, 28));
      return { periode: `${an}-${p2(m)}`, sortie, passage: delai(sortie), regle };
    });
  }
  if (doc.freq === 'trimestre') {
    return [1, 2, 3, 4].map((q) => {
      // appel de fonds : échéance = 1er jour du trimestre ; relevé trimestriel : arrêté au dernier jour du trimestre
      const sortie = regle === 'échéance' ? iso(an, q * 3 - 2, 1) : iso(an, q * 3 + 1, 0);
      return { periode: `${an}-T${q}`, sortie, passage: delai(sortie), regle };
    });
  }
  if (doc.freq === 'cumul') { // export sur période (bunq, Trade Republic, PayPal) : un export par mois, le lendemain de la fin du mois
    return Array.from({ length: 12 }, (_, i) => { const sortie = iso(an, i + 2, 0); return { periode: `${an}-${p2(i + 1)}`, sortie, passage: delai(sortie), regle }; });
  }
  let sortie = null;
  if (doc.apres) sortie = iso(an + 1, Number(doc.apres), 1); // revenus de l'année an, reçus l'année suivante
  else if (doc.freq === 'an-1' || doc.cloture) sortie = iso(an + 1, Number(doc.limite) || 6, 1); // exercice an, clôturé en an + 1
  else if (doc.freq === 'an+1') sortie = iso(an + 1, Number(doc.limite) || 3, 1);
  else if (doc.freq === 'an') { const e = echeanceEcrite(doc.ou); sortie = e ? iso(an, e.mois, e.jour) : iso(an, Number(doc.limite) || 12, 1); }
  if (!sortie) return [sansDate(String(an), `fréquence « ${doc.freq} » inconnue`)];
  return [{ periode: String(an), sortie, passage: delai(sortie), regle }];
}

/** Tous les documents de collecte (hors « unique ») avec leur clé unique, au format de api/_sites.js (societe|groupe|doc, lmnp|bien|doc). */
export function documentsCollecte(config = CONFIG()) {
  const l = [];
  for (const [sid, soc] of Object.entries(config.gestion.societes)) {
    for (const gr of /** @type {any} */ (soc).groupes) for (const d of gr.docs) l.push({ cle: `${sid}|${gr.id}|${d.id}`, module: `${/** @type {any} */ (soc).nom} › ${gr.nom}`, doc: d });
  }
  for (const b of config.lmnp.biens) for (const d of b.docs) l.push({ cle: `lmnp|${b.id}|${d.id}`, module: `LMNP › ${b.nom}`, doc: d });
  return l.filter((x) => x.doc.freq !== 'unique');
}

/**
 * Agenda de collecte vu le jour `auj` (AAAA-MM-JJ, heure de Paris) : cases des périodes an - 1, an et an + 1 (un papier de
 * l'exercice précédent passe cette année), séance mensuelle des sources à code, passages groupés par jour à partir d'aujourd'hui
 * (sur `horizon` jours), prochain passage de chaque document et alertes (document sans aucune date).
 * @param {{ auj?: string, config?: any, horizon?: number }} [o]
 */
export function agendaCollecte({ auj = aujourdhuiParis(), config = CONFIG(), horizon = 366 } = {}) {
  const an = Number(auj.slice(0, 4)), fin = plus(auj, horizon);
  const docs = documentsCollecte(config), alertes = [];
  /** @type {any[]} */
  const cases = [];
  // une source est « à code » si l'un de ses documents le dit (« Crédit Agricole Pro (code SMS) » vaut pour ses autres papiers)
  const aCodeSrc = new Set(docs.filter((x) => aCode(x.doc.ou)).map((x) => sansAccents(nomSource(x.doc.ou))));
  for (const x of docs) {
    const code = aCodeSrc.has(sansAccents(nomSource(x.doc.ou)));
    for (const a of [an - 1, an, an + 1]) {
      for (const c of passagesDoc(x.doc, a)) {
        const base = { cle: x.cle, module: x.module, nom: x.doc.nom, ou: x.doc.ou || '', collecte: x.doc.collecte || '', source: nomSource(x.doc.ou), aCode: code, ...c };
        if (!c.passage) alertes.push({ cle: x.cle, nom: x.doc.nom, periode: c.periode, raison: `case sans date de passage : ${c.raison}` });
        cases.push(base);
      }
    }
  }
  // Séance mensuelle des sources à code : tous leurs passages d'un mois au dernier d'entre eux
  const seances = new Map();
  for (const c of cases) if (c.aCode && c.passage) { const m = c.passage.slice(0, 7); if (!seances.has(m) || seances.get(m) < c.passage) seances.set(m, c.passage); }
  for (const c of cases) if (c.aCode && c.passage) { c.passagePropre = c.passage; c.passage = seances.get(c.passage.slice(0, 7)); c.seance = true; }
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
  return { aujourdhui: auj, horizon: fin, total: { documents: suivis.length, dates: datees, sansDate: suivis.length - datees, termines: termines.length, cases: cases.length, casesSansDate: cases.filter((c) => !c.passage).length, jours: jours.length }, prochains, jours, alertes, termines };
}

/**
 * Robots à lancer le jour `auj` (COL13, suite) : les robots des sites (« robot:xxx » dans « collecte ») ne tournent plus à date
 * fixe (le 8) mais le jour de passage d'une de leurs cases ; Cleerz tourne chaque jour de sa fenêtre (du 8 au 10). Une case
 * passée sans robot (GitHub n'a pas tourné ce jour-là) est rattrapée pendant `rattrapage` jours : sans risque, le robot ne
 * range jamais deux fois le même papier (dejaRanges). Jamais de séance à code ici (elle demande Franck).
 * @returns {{ robot: string, raisons: { cle: string, periode: string, passage: string }[] }[]}
 */
export function robotsDuJour({ auj = aujourdhuiParis(), config = CONFIG(), rattrapage = 2 } = {}) {
  const an = Number(auj.slice(0, 4)), depuis = plus(auj, -rattrapage), parRobot = new Map();
  for (const x of documentsCollecte(config)) {
    const m = /^robot:([a-z]+)$/.exec(String(x.doc.collecte || ''));
    if (!m) continue;
    for (const a of [an - 1, an]) for (const c of passagesDoc(x.doc, a)) {
      if (!c.passage) continue;
      const finFenetre = c.fin || c.passage;
      if (!(c.passage <= auj && finFenetre >= depuis)) continue;
      if (!parRobot.has(m[1])) parRobot.set(m[1], []);
      parRobot.get(m[1]).push({ cle: x.cle, periode: c.periode, passage: c.passage });
    }
  }
  return [...parRobot.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([robot, raisons]) => ({ robot, raisons }));
}
