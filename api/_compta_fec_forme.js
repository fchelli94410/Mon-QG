// Lot fec-forme-1 (étape 71, 23/12/2026) : forme du FEC d'une société, tirée de son journal rangé (jeu « journal-<e> »).
// POST /api/compta?op=formefec&an=N&entite=E, robot « Journal de banque » après journalentite. Lit deux jeux par clé (journal de N, FEC de
// N-1 pour les libellés) ; aucun document relu. Calcul : compta/preuves/forme-fec.js. Écrit une clé, toujours écrasée :
// base-fec-forme:<e>:<N> { calcul, sources, erreur? | forme } : codes et nombres seulement, jamais une ligne, un compte ni un montant ; seule exception
// (lot FCI-71j) : forme.pieces_a_relier, liste fermée { journal, num, cas, papier } (ni source, ni compte, ni tiers, ni montant).
// Jeu déclaré mais introuvable = l'erreur remplace l'ancien résultat ; panne de lecture = rien d'écrit. Cas : docs/lancements/LOT-fec-forme-1.json.
// Lot lmnp-fec-controle-2 (étape 77, f1 et f2, 24/12/2026) : entite=LMNP = location meublée. Journal lu dans le groupe de clés du journal LMNP
// (api/_compta_journal_lmnp.js › CLES, trois clés sous le même calcul non nul, sinon « journal-incomplet ») ; FEC N-1 = jeu « fec » de l'an - 1
// (version fec-v1 : aucun libellé de compte, le manque est compté, jamais emprunté : refaire-zero/preparation/lmnp-fec-libelles-choix.md).
// Même calcul de forme (brouillard, jamais transmissible). Tout lecteur de base-fec-forme:lmnp:<an> compare sources.journal au calcul actuel
// de base-journal-lmnp:<an> et refuse la forme si c'est différent (forme d'un ancien journal). Cas : docs/lancements/LOT-lmnp-fec-controle-2.json.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { creerFaits, stockageQgEtat } from './_faits.js';
import { depotSupabase } from './_pieces.js';
import { porteEcriture } from './_porte.js';
import { chiffresSociete } from './_config.js';
import { journalDe } from '../compta/faits/journal.js';
import { VERSION_FORME_FEC, formeFec } from '../compta/preuves/forme-fec.js';
import { lireGroupe } from './_compta_base.js';
import { CLES as CLES_JOURNAL_LMNP } from './_compta_journal_lmnp.js';
import { SOURCES_PRETS } from '../compta/preuves/journal-prets.js';
import { MOT_FEC_LIBELLES, libellesLisibles, sirenDesFec } from '../compta/faits/fec.js';
import { cfgSelonJournal } from '../compta/faits/compte-sci.js'; // lot chelsy-sci-compte-2 : comptes courants des SCI décidés au journal

const req = createRequire(import.meta.url);
/** @type {any} */ const REG_LMNP = req('../config/fin-lmnp.json').regularisation;
const COMMUNS = req('../config/journal-entites.json').journaux_communs;
const LMNP = req('../config/journal-entites.json').lmnp;
const PLAN_LMNP = req('../config/plan-comptable-lmnp.json');
const PCG = req('../config/journal-entites.json').libelles_pcg;
const LECTEURS = req('../config/lecteurs.json');
export const VERSION_BRANCHE_LMNP = 'forme-lmnp-2'; // lot fec-libelles-lmnp-4 : jeu fec-libelles N-1 lu
export const CLE_FORME = (/** @type {string} */ entite, /** @type {number} */ an) => `base-fec-forme:${entite.toLowerCase()}:${an}`;

const canon = (/** @type {any} */ v) => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
const sha = (/** @type {any} */ v) => createHash('sha256').update(canon(v) ?? 'null').digest('hex');
const empreinte = (/** @type {any} */ v) => sha([v.sources ?? null, v.erreur ?? null, v.forme ?? null]);

/**
 * lot FCI-71b : du jeu gl-<e>:N rangé, seulement les libellés des comptes. Illisible, sans totaux ou d'une autre version du lecteur = null.
 * Compte imprimé deux fois (a_prouver « compte X imprimé deux fois ») = deux libellés possibles : { lib: null, double: true }.
 * @param {any} jeu @param {string} [version] @returns {{ totaux: Record<string, { lib: string | null, double?: true }> } | null}
 */
export function glPourForme(jeu, version = LECTEURS['gl-entite']) {
  const v = jeu && jeu.valeur, t = v && v.totaux;
  if (!t || typeof t !== 'object' || Array.isArray(t) || v.version_code !== version || (v.a_prouver !== undefined && !Array.isArray(v.a_prouver))) return null;
  const doubles = new Set((v.a_prouver || []).map((x) => /^compte (\S+) imprimé deux fois$/.exec(String(x))).filter(Boolean).map((m) => /** @type {RegExpExecArray} */ (m)[1]));
  /** @type {Record<string, { lib: string | null, double?: true }>} */ const totaux = {};
  for (const [c, x] of Object.entries(t)) if (doubles.has(c)) totaux[c] = { lib: null, double: true }; else if (x && typeof x.lib === 'string') totaux[c] = { lib: x.lib };
  for (const c of doubles) totaux[c] = { lib: null, double: true };
  return { totaux };
}

/** jeu actif ; introuvable = { perdu: true } ; une panne de lecture lève @param {any} faits @param {string} mot @param {number} an */
async function jeuDe(faits, mot, an) {
  try { return { jeu: await faits.jeuActif(mot, an), perdu: false }; } catch (e) {
    if (/: jeu .* introuvable$/.test(String(e && /** @type {any} */ (e).message))) return { jeu: null, perdu: true };
    throw e;
  }
}

/**
 * Calcule et range ; réponse { ok, code?, deja?, statut?, ecritures?, lignes?, erreurs?, alertes?, dits? } ; jamais une exception.
 * @param {number} an @param {string} entite @param {{ depot?: any, faits?: any, porte?: () => Promise<any>, maintenant?: () => string, siren?: string | null }} [d] @returns {Promise<any>}
 */
export async function rangerFormeFec(an, entite, d = {}) {
  try { return await ranger(an, entite, d); } catch { return { ok: false, code: 'lecture-ratee' }; }
}

/**
 * Copie profonde de la config du journal LMNP pour la forme : libellés des journaux de passage, de carte et de prêts ; « reprise » = comptes
 * que cette config numérote elle-même (comptes suivis, intermédiaires, carte) : leur libellé chez le cabinet peut désigner autre chose.
 * @param {any} [cfg] config/journal-entites.json › lmnp
 */
export function cfgFormeLmnp(cfg = LMNP, an = 0) {
  const c = structuredClone(cfg);
  c.journaux = { ...(c.journaux || {}) };
  for (const [k, j] of /** @type {[string, any][]} */ ([['_passage', c.passage], ['_carte', c.journal_carte], ['_prets', c.journal_prets], ['_intermediaires', c.journal_intermediaires]])) if (j && j.code) c.journaux[k] = j;
  // lot lmnp-date-piece-1 : liste fermée des pièces sans date rangée (date conventionnelle = date d'écriture, dite) ; débuts exacts des sources
  // écrites par journal-fin-annee.js (dotations l. 58, régularisations reprises 1648 et 418 l. 221), journal-lmnp.js (passage l. 195) et journal-prets.js
  c.natures_pieces = [
    { nature: 'interne', journal: null, debuts: [`dotation-${an}-`, 'regul-1648-', 'regul-418-'] },
    { nature: 'interne', journal: c.passage && c.passage.code ? String(c.passage.code) : '?', debuts: ['passage-ouverture|', 'passage-cloture|'] },
    // lot fec-forme-2025-1 : affectation du résultat N-1 (affectation.js, égalité exacte) et extournes au 1er janvier des charges à payer de N-1
    // (extournes-ouverture.js), toutes deux au journal des OD de la config ; entreprise individuelle : pas d'assemblée, la pièce est l'écriture
    { nature: 'interne', journal: String(REG_LMNP.journal_od), exacts: [`affectation|${an}`], debuts: [`extourne-ouverture-${an - 1}-`] },
    { nature: 'echeancier', journal: c.journal_prets && c.journal_prets.code ? String(c.journal_prets.code) : '?', debuts: [...SOURCES_PRETS] }
  ];
  // lot fec-libelles-lmnp-1 : libellé que Mon QG donne lui-même à ses comptes (banque = libellé de son journal, intermédiaire = libellé du journal
  // des intermédiaires et clé, carte = libellé du journal carte) ; vide ou deux libellés pour un numéro = aucun (libelle-a-verifier)
  c.libelles_propres = libellesPropres(c);
  // lot fec-libelles-lmnp-4 : le compte non_rattache (créé par Mon QG) n'est jamais nommé par le cabinet ; PCG d'abord pour attente et virement interne
  const nr = c.non_rattache && typeof c.non_rattache === 'object' && !Array.isArray(c.non_rattache) && /^\d{3,}$/.test(String(c.non_rattache.compte || '')) ? [String(c.non_rattache.compte)] : [];
  c.pcg_d_abord = true;
  const nums = [...Object.values(c.comptes || {}), ...Object.values(c.intermediaires || {}), ...(c.carte ? [c.carte] : []), ...nr].map(String);
  c.reprise = Object.fromEntries(nums.map((n) => [n, n]));
  return c;
}

/** @param {any} c config de la location meublée @returns {Record<string, string>} */
function libellesPropres(c) {
  const t = (/** @type {any} */ x) => (typeof x === 'string' ? x.trim() : '');
  /** @type {[string, string][]} */ const l = [];
  for (const [k, n] of Object.entries(c.comptes || {})) l.push([String(n), t(((c.journaux || {})[k] || {}).lib)]);
  const ji = t((c.journal_intermediaires || {}).lib);
  for (const [k, n] of Object.entries(c.intermediaires || {})) l.push([String(n), ji && t(k) ? `${ji} - ${t(k)}` : '']);
  if (c.carte) l.push([String(c.carte), t((c.journal_carte || {}).lib)]);
  /** @type {Map<string, Set<string>>} */ const m = new Map();
  for (const [n, lib] of l) { const s = m.get(n) || new Set(); s.add(lib); m.set(n, s); }
  return Object.fromEntries([...m].filter(([n, s]) => /^\d{3,}$/.test(n) && s.size === 1 && [...s][0] !== '').map(([n, s]) => [n, [...s][0]]));
}

/** @param {number} an @param {string} entite @param {any} d */
async function ranger(an, entite, d) {
  if (!Number.isInteger(an) || an < 2000 || an > 2100) return { ok: false, code: 'annee-illisible' };
  const E = String(entite || '').toUpperCase();
  if (E === 'LMNP') return rangerLmnp(an, d);
  const cfg = /^[A-Z][A-Z0-9]{1,19}$/.test(E) ? journalDe(E) : null;
  if (!cfg) return { ok: false, code: 'societe-inconnue' };
  const depot = d.depot || depotSupabase(), faits = d.faits || depot.faits || creerFaits(stockageQgEtat()), e = E.toLowerCase(), cle = CLE_FORME(E, an);
  const [j, f, g, ancien] = await Promise.all([jeuDe(faits, `journal-${e}`, an), jeuDe(faits, `fec-${e}`, an - 1), jeuDe(faits, `gl-${e}`, an), depot.etatLire(cle)]);
  if (!j.jeu && !j.perdu && !ancien) return { ok: true, code: 'journal-absent' };
  const v = j.jeu && j.jeu.valeur, doc = f.jeu && f.jeu.valeur && f.jeu.valeur.doc;
  const avant = doc ? (await faits.faitsDuDoc('fec', doc, { max: 50000 })).map((/** @type {[string, any]} */ [, x]) => x) : [];
  const erreur = !lisible(v) ? 'journal-illisible' : f.perdu || (f.jeu && !avant.length) ? 'fec-avant-illisible' : null;
  const soc = chiffresSociete(e), siren = d.siren !== undefined ? d.siren : (soc && soc.identite && soc.identite.siren) || null;
  const gl = glPourForme(g.jeu); // grand livre ignoré (autre version, illisible) = sources.gl null
  const sources = { journal: j.jeu ? j.jeu.cle : null, fec_avant: f.jeu ? f.jeu.cle : null, gl: gl ? /** @type {any} */ (g.jeu).cle : null, config_sha: sha([cfg, COMMUNS, siren, PCG]), version: VERSION_FORME_FEC };
  const contenu = erreur ? { sources, erreur } : { sources, forme: formeFec({ an, journal: v, cfg: cfgSelonJournal(cfg, v), communs: COMMUNS, fecAvant: avant, siren, gl, libellesPcg: PCG }) };
  return ecrire({ an, E, cle, contenu, ancien, depot, d });
}

const objet = (/** @type {any} */ x) => !!x && typeof x === 'object';
/** journal rangé lisible : des écritures, chacune avec des lignes @param {any} v */
const lisible = (v) => objet(v) && Array.isArray(v.ecritures) && v.ecritures.length > 0 && v.ecritures.every((/** @type {any} */ x) => objet(x) && Array.isArray(x.lignes) && x.lignes.every(objet));

/** lot siren-fec-1 : SIREN de la location meublée, lu dans le nom des FEC du cabinet de N-1 (jeu déjà lu), N-2 et N-3 @param {any} faits @param {number} an @param {{ jeu: any, perdu: boolean }} f */
async function sirenLu(faits, an, f) {
  const jeux = [f, ...await Promise.all([an - 2, an - 3].map((y) => jeuDe(faits, 'fec', y)))].map((x, i) => ({ an: an - 1 - i, perdu: x.perdu, doc: x.jeu ? String((x.jeu.valeur || {}).doc) : '' })).filter((x) => x.perdu || x.doc);
  const cles = jeux.filter((x) => x.doc).map((x) => x.doc), fiches = cles.length ? await faits.lire(cles) : new Map();
  return sirenDesFec(jeux.map((x) => ({ ...x, nom: (fiches.get(x.doc) || {}).nom })), PLAN_LMNP.siren);
}

/** location meublée @param {number} an @param {any} d */
async function rangerLmnp(an, d) {
  const depot = d.depot || depotSupabase(), faits = d.faits || depot.faits || creerFaits(stockageQgEtat()), cle = CLE_FORME('LMNP', an), cles = CLES_JOURNAL_LMNP(an);
  const [g, f, ancien, fl] = await Promise.all([lireGroupe(depot, cles), jeuDe(faits, 'fec', an - 1), depot.etatLire(cle), jeuDe(faits, MOT_FEC_LIBELLES, an - 1)]);
  const vals = cles.map((k) => g.get(k) ?? null), j = vals[0];
  if (vals.every((x) => !x) && !ancien) return { ok: true, code: 'journal-absent' };
  // groupe : trois clés présentes, même calcul non nul ; toutes absentes = journal effacé
  const complet = vals.every((x) => objet(x) && typeof x.calcul === 'string' && x.calcul && x.calcul === vals[0].calcul);
  const fv = f.jeu && f.jeu.valeur, doc = fv && fv.doc;
  /** @type {any[] | null} */ let avant = [];
  if (f.jeu) {
    const fs = doc && Number.isInteger(fv.lignes) ? await faits.faitsDuDoc('fec', doc, { max: 50000 }) : [];
    const bons = fs.length > 0 && fs.length === fv.lignes && fs.every((/** @type {[string, any]} */ [, x]) => x && x.champs && Number.isSafeInteger(x.champs.debit) && Number.isSafeInteger(x.champs.credit));
    avant = bons ? fs.map((/** @type {[string, any]} */ [, x]) => x) : null;
  }
  const v = complet ? j.journal : null;
  const erreur = vals.every((x) => !x) ? 'journal-illisible' : !complet ? 'journal-incomplet' : !lisible(v) ? 'journal-illisible' : f.perdu || !avant ? 'fec-avant-illisible' : null;
  const lu = d.siren !== undefined ? { siren: d.siren, docs: [], dits: [] } : await sirenLu(faits, an, f), siren = lu.siren, cfg = cfgFormeLmnp(LMNP, an);
  const sources = { journal: objet(j) && typeof j.calcul === 'string' ? j.calcul : null, fec_avant: f.jeu ? f.jeu.cle : null, config_sha: sha([cfg, COMMUNS, siren, PCG]), version: VERSION_FORME_FEC, branche: VERSION_BRANCHE_LMNP, fec_libelles: /** @type {string | null} */ (null), siren_de: lu.docs };
  // lot fec-libelles-lmnp-4 : libellés du FEC N-1 pris seulement s'ils viennent du même contenu (même doc) que le jeu fec N-1 lu
  const lv = fl.jeu && fl.jeu.valeur, libs = lv ? libellesLisibles(lv) : null;
  const libellesAvant = libs && fv && lv.doc === fv.doc ? libs : undefined;
  if (libellesAvant) sources.fec_libelles = /** @type {any} */ (fl.jeu).cle;
  /** @type {any} */ let contenu = { sources, erreur };
  if (!erreur) {
    const forme = formeFec({ an, journal: v, cfg, communs: COMMUNS, fecAvant: /** @type {any[]} */ (avant), siren, libellesPcg: PCG, libellesAvant });
    if ((fl.jeu && !libs) || fl.perdu) forme.dits['libelles-illisibles'] = 1;
    else if (fl.jeu && !libellesAvant) forme.dits['libelles-autre-fichier'] = 1;
    for (const x of lu.dits) forme.dits[x] = 1;
    // FEC N-1 lu maintenant différent de celui des à-nouveaux du journal : dit, les libellés ne viennent pas du même FEC
    if (((j.sources && j.sources.fec_precedent) ?? null) !== (f.jeu ? f.jeu.cle : null)) forme.dits['fec-avant-change'] = 1;
    contenu = { sources, forme };
  }
  return ecrire({ an, E: 'LMNP', cle, contenu, ancien, depot, d });
}

/** range sous une empreinte (même calcul = rien d'écrit), relit ; réponse de l'op @param {{ an: number, E: string, cle: string, contenu: any, ancien: any, depot: any, d: any }} o */
async function ecrire({ an, E, cle, contenu, ancien, depot, d }) {
  const erreur = contenu.erreur || null, calcul = empreinte(contenu);
  const juste = (/** @type {any} */ x) => !!x && x.calcul === calcul && empreinte(x) === calcul, deja = juste(ancien);
  if (!deja) {
    try { await (d.porte || porteEcriture)(); } catch { return { ok: false, code: 'ecriture-refusee' }; }
    try {
      await depot.etatEcrire(cle, { an, entite: E, maj: (d.maintenant || (() => new Date().toISOString()))(), calcul, ...contenu });
      if (!juste(await depot.etatLire(cle))) return { ok: false, code: 'ecriture-ratee' };
    } catch { return { ok: false, code: 'ecriture-ratee' }; }
  }
  if (erreur) return { ok: false, code: erreur };
  return { ok: true, deja, .../** @type {any} */ (contenu).forme };
}
