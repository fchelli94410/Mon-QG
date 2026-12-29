// Lot FCI-78-br-releve-1 (29/12/2026, fiche docs/lancements/LOT-FCI-78-br-releve-1.json, avis avant code « pro » M1 à M10 ; règle
// fci-banque-sans-releve de config/decisions-compta.json) : compte de banque de la société sans relevé lu sur l'exercice
// (config/journal-entites.json › entites.<société>.banque_cabinet, mode « releve »). Critère (a′) de l'étape 78 : AUCUNE écriture tirée du
// grand livre du cabinet ; ses lignes sont listées à part, « à prouver » ; une ligne prouvée par un relevé lu est passée avec cette seule
// preuve. PCG art. 1032-1 et 1032-2 : chaque écriture s'appuie sur une pièce justificative datée ; le grand livre du cabinet n'en est pas une.
// Fonctions pures, aucune valeur propre à une société (tout vient du réglage et des données lues).
import { texteLeve, texteRecherche, rechercheNotee } from './journal-entite.js';

/** raisons d'une ligne listée à part (la première au mot près du critère) ; « perdu » n'est jamais écrit */
export const RAISONS_SANS_RELEVE = Object.freeze({
  ABSENT: 'à prouver : relevé absent',
  NON_LU: 'à prouver : relevé rangé, non lu par le lecteur des relevés',
  DIFFERENT: 'à prouver : relevé lu couvrant le jour, opération absente ou différente',
  JEU_ABSENT: 'à prouver : relevés du compte pas encore cherchés par le robot (jeu des relevés du compte absent)'
});
/** contrepartie d'un jour revenu par son relevé (avis F6) */
export const RAISON_CONTREPARTIE = 'contrepartie lue au grand livre du cabinet seulement : nature à prouver par sa pièce';
/** quoi des statuts posés par ce module */
export const QUOI_SANS_RELEVE = 'banque sans relevé';
/** statut global : grand livre du cabinet non lu (mouvements du compte inconnus, bloquant) */
export const RAISON_GL_NON_LU = 'grand livre du cabinet non lu, mouvements du compte inconnus';
/** premier segment de la raison d'un compte en attente (sans montant ; texte du contexte C-BANQUE-SANS-RELEVE avec « banque sans relevé : ») @param {string} journal */
export const segmentSansReleve = (journal) => `solde en attente : lignes du compte de banque sans relevé lu listées à part (journal ${journal})`;
/** source des écritures gardées (préfixe) */
export const SOURCE_SANS_RELEVE = 'banque-sans-releve-';
/** version du jeu « releves-cabinet-<entité> » (api/_compta_banque_sans_releve.js) ; jeu d'une autre version = jeu absent */
export const VERSION_RELEVES_CABINET = 'releves-cabinet-1';

const plusJours = (/** @type {string} */ d, /** @type {number} */ n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const date = (/** @type {unknown} */ d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);

/**
 * Avis M2 : SEULE fonction de réception d'un virement interne. Chaque jambe { date, m } (m = débit − crédit au compte de virement interne)
 * cherche un candidat { date, m, ref } de sens inverse au centime (m = −jambe.m), daté du jour de la jambe au plus delai jours après ; un
 * candidat ne vaut que pour une jambe. Rend, dans l'ordre des jambes, le candidat retenu ou null. Appelée par controlerBanqueCabinet
 * (mode reprise) et par banqueSansReleve (mode relevé).
 * @param {{ date: string, m: number }[]} jambes @param {{ date: string, m: number, ref?: any }[]} candidats @param {number} delai
 * @returns {({ date: string, m: number, ref?: any } | null)[]}
 */
export function ligneRecue(jambes, candidats, delai) {
  const prises = new Set();
  return jambes.map((v) => {
    const x = candidats.find((c) => !prises.has(c) && c.date >= v.date && c.date <= plusJours(v.date, delai) && c.m === -v.m) || null;
    if (x) prises.add(x);
    return x;
  });
}

/**
 * Jours du journal de banque du cabinet de l'exercice, lus au grand livre, avec les gardes du lot FCI-B3-34-8 (seul calcul, appelé par
 * banqueCabinet et banqueSansReleve) : jour équilibré, chaque jambe = numéro de compte ou auxiliaire client de la table des ventes, chaque
 * compte « égal » au total imprimé du grand livre, au moins une jambe au compte de banque. Jour refusé : raison écrite, lignes jamais inventées.
 * @param {{ an: number, cfg: any, ecrituresGl: any[] | null, gl?: any }} o
 * @returns {{ lu: boolean, jours: { date: string, xs: any[], lignes: { compte: string, aux: string | null }[] }[], refus: string[], total: number }}
 */
export function joursCabinet({ an, cfg, ecrituresGl, gl = null }) {
  const B = cfg.banque_cabinet;
  if (!Array.isArray(ecrituresGl) || !gl) return { lu: false, jours: [], refus: ['grand livre du cabinet non lu'], total: 0 };
  const egaux = new Set(((gl.ecritures && gl.ecritures.egaux) || []).map(String));
  const aux = new Set(Object.keys((cfg.ventes && cfg.ventes.produits) || {}).map(String)); // auxiliaires CLIENTS seulement
  const client = cfg.ventes && cfg.ventes.client ? String(cfg.ventes.client) : null;
  /** @type {Map<string, any[]>} */ const parJour = new Map();
  for (const x of ecrituresGl) {
    if (x.journal !== B.journal || !String(x.date || '').startsWith(`${an}-`)) continue;
    const l = parJour.get(String(x.date)) || []; l.push(x); parJour.set(String(x.date), l);
  }
  const jours = [], refus = [];
  for (const [d, xs] of [...parJour.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const lignes = xs.map((x) => (/^\d{3,}$/.test(String(x.compte)) ? { compte: String(x.compte), aux: null }
      : aux.has(String(x.compte)) && client ? { compte: client, aux: String(x.compte) } : null));
    const db = xs.reduce((s, x) => s + x.debit, 0), cr = xs.reduce((s, x) => s + x.credit, 0);
    if (lignes.some((y) => !y)) { refus.push(`${d} : jambe sur un compte inconnu ou non client`); continue; }
    if (xs.some((x) => !egaux.has(String(x.compte)))) { refus.push(`${d} : compte non égal au total du grand livre (écriture refusée ou en double)`); continue; }
    if (db !== cr || !Number.isInteger(db)) { refus.push(`${d} : jour non équilibré`); continue; }
    if (!xs.some((x) => String(x.compte) === String(B.compte))) { refus.push(`${d} : aucune jambe au compte de banque`); continue; }
    jours.push({ date: d, xs, lignes: /** @type {{ compte: string, aux: string | null }[]} */ (lignes) });
  }
  return { lu: true, jours, refus, total: parJour.size };
}

/** multiensemble égal (montants entiers) @param {number[]} a @param {number[]} b */
const memes = (a, b) => a.length === b.length && JSON.stringify([...a].sort((x, y) => x - y)) === JSON.stringify([...b].sort((x, y) => x - y));
/** date AAAA-MM-JJ en tête d'un nom de fichier (convention du dossier : date de fin du relevé), sinon null @param {unknown} nom */
const dateDuNom = (nom) => { const m = /^(\d{4}-\d{2}-\d{2})(?: - |-)/.exec(String(nom || '')); return m ? m[1] : null; };

/**
 * Relevés lus et jugés bons du jeu « releves-cabinet-<entité> » (rangés par l'op relevescabinet, lus une fois) ; jeu illisible = aucun.
 * @param {any} jeu @returns {{ doc: string, nom: string, du: string, au: string, ancien: number, nouveau: number, ops: { date: string, montant: number, rang: number, page: number }[] }[]}
 */
export function relevesLus(jeu) {
  if (!jeu || !Array.isArray(jeu.releves)) return [];
  return jeu.releves.filter((/** @type {any} */ r) => r && typeof r.doc === 'string' && date(r.du) && date(r.au) && r.du <= r.au && Number.isInteger(r.ancien) && Number.isInteger(r.nouveau)
    && Array.isArray(r.ops) && r.ops.every((/** @type {any} */ o) => o && date(o.date) && Number.isInteger(o.montant) && o.montant !== 0 && Number.isInteger(o.rang)));
}

/**
 * Raison d'un jour sans écriture. Jeu des relevés du compte absent : JEU_ABSENT. Relevé lu couvrant le jour : DIFFERENT. Fichier du compte vu
 * dans son dossier mais non lu (refusé, ou pas encore lu) dont la date en tête du nom (fin du relevé) est le premier ≥ jour : NON_LU (jamais
 * une date ni une preuve : seulement le texte de la raison). Sinon : ABSENT.
 * @param {string} d @param {any} jeu @param {ReturnType<typeof relevesLus>} lus
 */
function raisonDuJour(d, jeu, lus) {
  if (!jeu) return RAISONS_SANS_RELEVE.JEU_ABSENT;
  if (lus.some((r) => r.du <= d && d <= r.au)) return RAISONS_SANS_RELEVE.DIFFERENT;
  const vus = (Array.isArray(jeu.vus) ? jeu.vus : []).map((/** @type {any} */ v) => ({ ...v, fin: dateDuNom(v && v.nom) })).filter((/** @type {any} */ v) => v.fin);
  const lusDocs = new Set(lus.map((r) => r.doc));
  // fichier qui couvre le jour par la convention du nom : le premier dont la date de fin est ≥ jour, après la fin du précédent
  const fins = [...vus].sort((a, b) => a.fin.localeCompare(b.fin));
  const i = fins.findIndex((v) => v.fin >= d);
  // relevé refusé par le lecteur ou le juge : la raison du refus suit (fiche, panne « réponse illisible ») ; jamais une date ni une preuve
  if (i >= 0 && !(fins[i].statut === 'lu' && lusDocs.has(fins[i].doc))) return fins[i].statut === 'refuse' && typeof fins[i].raison === 'string' && fins[i].raison ? `${RAISONS_SANS_RELEVE.NON_LU} (refus : ${fins[i].raison})` : RAISONS_SANS_RELEVE.NON_LU;
  return RAISONS_SANS_RELEVE.ABSENT;
}

/**
 * Mode « releve » (avis M2, M7, M10) : pour chaque jour du journal de banque du cabinet de l'exercice, dans cet ordre :
 *  1. relevé du compte lu et jugé bon qui couvre le jour, dont les opérations du jour égalent au centime, au sens près et en multiensemble les
 *     jambes du compte de banque : écriture du jour, date et date de pièce = date d'opération imprimée, référence = le relevé ; jambe de
 *     banque « prouve » (preuve : le relevé) ; jambe au virement interne « prouve » si sa réception est lue, autre contrepartie « a-prouver » ;
 *  2. virement interne seul (jambes au compte de banque et au virement interne seulement) dont chaque jambe au virement interne a sa ligne
 *     de banque reçue (ligneRecue) sur un compte suivi, toutes du même jour : écriture gardée à la date de la ligne reçue (jamais la date du
 *     cabinet), deux jambes « prouve » (preuve : la ligne de banque) ;
 *  3. sinon aucune écriture : chaque ligne du jour va dans a_part, avec sa raison, le papier et la recherche du réglage. Jamais une moitié
 *     de jour.
 * @param {{ an: number, cfg: any, ecrituresGl: any[] | null, gl?: any, releves?: any, candidats?: { date: string, m: number, ref?: any }[] }} o
 *   releves : jeu « releves-cabinet-<entité> » (null = absent) ; candidats : lignes de banque des comptes suivis au virement interne
 *   ({ date, m = débit − crédit au virement interne, ref = id de la ligne }), calculées par l'appelant avec SA contrepartie (aucun 2e calcul)
 */
export function banqueSansReleve({ an, cfg, ecrituresGl, gl = null, releves = null, candidats = [] }) {
  const B = cfg.banque_cabinet, vi = String(cfg.virement_interne), banque = String(B.compte);
  const delai = Number.isInteger(B.delai_jours) ? B.delai_jours : 5;
  const J = joursCabinet({ an, cfg, ecrituresGl, gl });
  // jeu d'une autre version (ou illisible) : comme absent (raison JEU_ABSENT), jamais lu à moitié
  releves = releves && typeof releves === 'object' && releves.version_code === VERSION_RELEVES_CABINET ? releves : null;
  const lus = relevesLus(releves);
  /** @type {any[]} */ const od = [], aPart = [];
  const papier = texteLeve(B), recherche = texteRecherche(B.recherche);
  const restants = [...candidats];
  for (const { date: d, xs, lignes } of J.jours) {
    const jb = xs.map((x, i) => ({ x, l: lignes[i], m: x.debit - x.credit }));
    const banqueJ = jb.filter((y) => y.l.compte === banque && !y.l.aux), viJ = jb.filter((y) => y.l.compte === vi && !y.l.aux);
    // réception de chaque jambe au virement interne (une ligne reçue ne vaut qu'une fois dans l'exercice)
    const recues = ligneRecue(viJ.map((y) => ({ date: d, m: y.m })), restants, delai);
    const rel = lus.find((r) => r.du <= d && d <= r.au) || null;
    const ops = rel ? rel.ops.filter((o) => o.date === d) : [];
    if (rel && ops.length && memes(ops.map((o) => o.montant), banqueJ.map((y) => y.m))) {
      for (const x of recues) if (x) restants.splice(restants.indexOf(x), 1);
      let k = 0;
      od.push({ journal: B.journal, date: d, pieceDate: d, piece: `${B.journal}-${d}`, piece_ref: { document: rel.doc, page: ops[0].page ?? null, ligne: ops[0].rang }, lib: 'Mouvements du compte de banque lus au relevé',
        source: `${SOURCE_SANS_RELEVE}${d}`, statut: 'a-prouver',
        lignes: jb.map((y) => {
          if (y.l.compte === banque && !y.l.aux) return { ...y.l, debit: y.x.debit, credit: y.x.credit, statut: 'prouve', preuve: `relevé ${rel.doc} (opérations du ${d})` };
          if (y.l.compte === vi && !y.l.aux) { const r = recues[k++]; if (r) return { ...y.l, debit: y.x.debit, credit: y.x.credit, statut: 'prouve', preuve: `ligne de banque ${r.ref}` }; }
          return { ...y.l, debit: y.x.debit, credit: y.x.credit, statut: 'a-prouver', raison: RAISON_CONTREPARTIE };
        }) });
      continue;
    }
    const seulVi = viJ.length > 0 && jb.every((y) => !y.l.aux && (y.l.compte === banque || y.l.compte === vi));
    if (!rel && seulVi && recues.every(Boolean) && new Set(recues.map((r) => /** @type {any} */ (r).date)).size === 1) {
      for (const x of recues) restants.splice(restants.indexOf(/** @type {any} */ (x)), 1);
      const r0 = /** @type {{ date: string, ref?: any }} */ (recues[0]), refs = recues.map((r) => /** @type {any} */ (r).ref).join(' ; ');
      od.push({ journal: B.journal, date: r0.date, pieceDate: r0.date, piece: `${B.journal}-${r0.date}`, piece_ref: { document: `ligne de banque ${refs}`, page: null, ligne: null }, lib: 'Virement interne prouvé par sa réception sur un compte suivi',
        source: `${SOURCE_SANS_RELEVE}${d}`, statut: 'prouve',
        lignes: jb.map((y) => ({ ...y.l, debit: y.x.debit, credit: y.x.credit, statut: 'prouve', preuve: `ligne de banque ${refs}` })) });
      continue;
    }
    const raison = raisonDuJour(d, releves, lus);
    for (const y of jb) aPart.push({ journal: B.journal, date: d, compte: y.l.compte, aux: y.l.aux, gl: String(y.x.compte), debit: y.x.debit, credit: y.x.credit, statut: 'a-prouver', raison, papier, recherche });
  }
  return { od, a_part: aPart, refus: J.refus, jours: J.total, gl_lu: J.lu, releves_lus: lus };
}

/**
 * Lot FCI-34-attente-cg-1 (même calcul, avis M10) : solde du journal d'un compte à une date (écritures datées jusqu'à elle comprise,
 * à-nouveaux compris), débit − crédit en centimes. @param {any} j @param {string} compte @param {string} d @returns {number}
 */
export function soldeAuJour(j, compte, d) {
  return j.ecritures.filter((/** @type {any} */ x) => String(x.date) <= d).reduce((t, /** @type {any} */ x) => t + x.lignes.filter((/** @type {any} */ y) => String(y.compte) === compte).reduce((u, /** @type {any} */ y) => u + y.debit - y.credit, 0), 0);
}

/**
 * Après la construction du journal (avis M5, M6, M10) : j.lignes_sans_releve = lignes à part ; contrôles du compte ; statuts.
 *  - grand livre non lu : un statut SANS compte (cause globale, bloquante) ;
 *  - chaque compte (ou collectif et auxiliaire) dont les lignes à part ont un effet net non nul : un statut AVEC comptes, raison
 *    « segmentSansReleve ; pièce qui la lève : <papier> » (+ « (recherche non notée) »), recalculé à chaque passage, jamais figé ;
 *  - relevé lu dont l'ancien solde (avec les opérations datées avant l'exercice) ou le nouveau solde diffère du journal du compte (à-nouveau
 *    compris) : contrôle faux écrit et statut « à prouver » avec le compte de banque ; jamais un à-nouveau corrigé ni une écriture d'ajustement.
 * @param {any} j journal construit (modifié) @param {ReturnType<typeof banqueSansReleve>} sr @param {any} cfg @param {any[]} statuts @param {number} an
 */
export function statutsSansReleve(j, sr, cfg, statuts, an) {
  const B = cfg.banque_cabinet, banque = String(B.compte);
  j.lignes_sans_releve = sr.a_part;
  if (!sr.gl_lu) { statuts.push({ quoi: QUOI_SANS_RELEVE, statut: 'a-prouver', raison: RAISON_GL_NON_LU }); }
  /** @type {Map<string, { comptes: string[], net: number }>} */ const nets = new Map();
  for (const l of sr.a_part) {
    const k = l.aux ? `${l.compte}|${l.aux}` : l.compte;
    const x = nets.get(k) || { comptes: l.aux ? [String(l.compte), String(l.aux)] : [String(l.compte)], net: 0 };
    x.net += l.debit - l.credit; nets.set(k, x);
  }
  const leve = texteLeve(B);
  const raison = `${segmentSansReleve(B.journal)} ; pièce qui la lève : ${leve === null ? 'non nommée en config' : leve}${rechercheNotee(B.recherche) ? '' : ' (recherche non notée)'}`;
  for (const [, x] of [...nets.entries()].sort((a, b) => a[0].localeCompare(b[0]))) if (x.net !== 0) statuts.push({ quoi: QUOI_SANS_RELEVE, statut: 'a-prouver', raison, comptes: x.comptes });
  // avis M10 : soldes imprimés des relevés lus comparés au journal du compte
  const debut = `${an}-01-01`, veille = `${an - 1}-12-31`;
  const soldes = sr.releves_lus.map((r) => {
    const avant = r.ops.filter((o) => o.date < debut).reduce((t, o) => t + o.montant, 0);
    const ouverture = r.du < debut ? { ok: r.ancien + avant === soldeAuJour(j, banque, veille), texte: 'ancien solde imprimé et opérations avant l\'exercice comparés à l\'à-nouveau du journal' }
      : { ok: r.ancien === soldeAuJour(j, banque, plusJours(r.du, -1)), texte: `ancien solde imprimé comparé au journal au ${plusJours(r.du, -1)}` };
    const fin = r.au < debut ? { ok: null, texte: 'relevé arrêté avant l\'exercice' } : { ok: r.nouveau === soldeAuJour(j, banque, r.au), texte: `nouveau solde imprimé comparé au journal au ${r.au}` };
    return { doc: r.doc, du: r.du, au: r.au, ouverture, fin };
  });
  const faux = soldes.filter((s) => s.ouverture.ok === false || s.fin.ok === false);
  if (faux.length) statuts.push({ quoi: QUOI_SANS_RELEVE, statut: 'a-prouver', raison: `relevé du compte lu : solde imprimé différent du journal du compte (${faux.map((s) => `relevé arrêté au ${s.au}`).join(', ')})`, comptes: [banque] });
  j.controles.banque_sans_releve = { jours: sr.jours, ecritures: j.ecritures.filter((/** @type {any} */ x) => String(x.source).startsWith(SOURCE_SANS_RELEVE)).length, lignes_a_part: sr.a_part.length, refus: sr.refus, releves_lus: sr.releves_lus.length, soldes, ok: !faux.length && !sr.refus.length && sr.gl_lu };
}

/**
 * Avis M3, M4 : cause « sans-releve-lu » d'une ligne de comparaison au grand livre du cabinet : seulement si l'écart débit et crédit (grand
 * livre − appli) vaut au centime la somme des lignes à part de ce compte du grand livre (auxiliaire compris : la ligne garde son compte lu au
 * grand livre, champ gl) ; sinon null (la ligne garde la cause d'aujourd'hui). Rend aussi le nombre de lignes à part du compte (avis M9).
 * @param {string} g compte du grand livre @param {{ debit: number, credit: number }} a appli @param {{ debit: number, credit: number }} c grand livre
 * @param {any[] | null | undefined} aPart @returns {{ cause: string | null, nombre: number }}
 */
export function causeSansReleve(g, a, c, aPart) {
  const ls = (aPart || []).filter((l) => String(l.gl) === g);
  if (!ls.length) return { cause: null, nombre: 0 };
  const d = ls.reduce((t, l) => t + l.debit, 0), k = ls.reduce((t, l) => t + l.credit, 0);
  return { cause: c.debit - a.debit === d && c.credit - a.credit === k ? 'sans-releve-lu' : null, nombre: ls.length };
}
