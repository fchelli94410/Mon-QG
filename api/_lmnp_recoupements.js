// Recoupements de la liasse LMNP (06/12/2026 ; docs/MATRICE-EXIGENCES.md L2, L7, L8, L14 ; tests/recoupements-lmnp.test.js).
//  - L2 : liasse de l'outil ↔ plaquette du cabinet, case par case, pour n'importe quelle année (config/lmnp.json › plaquettes).
//  - L7 : composants d'un bien (immobilisations du FEC hors terrain) = prix d'achat hors terrain (config : biens[].prixAchatHorsTerrain).
//  - L8 : chaque ligne « Mixte x % » recalculée au centime avec la quote-part du bien (config : biens[].quotePart).
//  - L14 : grand livre ↔ FEC, compte par compte ; un écart non nul doit être expliqué (config : ecartsGrandLivreFEC).
// Jamais de faux vert : sans donnée, l'état est « a_venir », « a_renseigner » ou « inconnu », et ok = false.
// Chaque ligne rendue : { exigence, code, etat, ok, bloquant, nom, … }. etat : ok, explique, ecart, a_renseigner, a_venir, inconnu, sans_objet (07/12, DC24 : plaquette dès 2026, D01).
// Règles pures, sans réseau. Montants de l'outil et du FEC en centimes ; montants de la config en euros.
import { LMNP, COMMUN } from './_config.js';
import { quotePart } from './_controles.js';
import { controlesAmortissement } from './_controles_compta.js';
import { reglesFEC } from './_fec.js';

const euros = (c) => (c / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
// D70 : écart d'arrondi de la liasse (cases en euros entiers) toléré, lu dans config/commun.json › arrondiLiasse (défaut : moins d'1 €)
const TOL_ARRONDI = Number.isFinite(Number(COMMUN && COMMUN.arrondiLiasse && COMMUN.arrondiLiasse.euros)) ? Number(COMMUN.arrondiLiasse.euros) * 100 : 99;
const enCentimes = (e) => (e === null || e === undefined || e === '' || !Number.isFinite(Number(e)) ? null : Math.round(Number(e) * 100));
const sansAcc = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const nomBien = (b) => b.nomCourt || b.nom;
/** Écart expliqué : explication { ecart (euros), raison } du même montant que l'écart (centimes), à `marge` centimes près. */
const explique = (x, ecart, marge = 0) => !!(x && String(x.raison || '').trim() && enCentimes(x.ecart) !== null && Math.abs(ecart - /** @type {number} */ (enCentimes(x.ecart))) <= marge);

// ---------- L2 ----------
/** D01 (03/12/2026) : plus d'expert-comptable dès l'exercice 2026 (ni plaquette, ni grand livre du cabinet). */
// 07/12 (T13) : lue dans config/lmnp.json › cabinet.dernierExercice (+1) ; sans cabinet déclaré : jamais « sans objet »
export const PREMIERE_ANNEE_SANS_CABINET = Number.isInteger(LMNP.cabinet && LMNP.cabinet.dernierExercice) ? LMNP.cabinet.dernierExercice + 1 : Infinity;
const PARTIES = ['a', 'b', 'c', 'd', 'd2031', 'e39C'];
/** Case de la liasse de l'outil (centimes) pour une case de plaquette. Relecture du lot D66 (M4) : « c.dotation » = dotations de la
 * 2033-C (liasse.c.dotations) ; « e39C.B/C/G/H » = total de l'état de suivi 39 C (liasse.e39.total). */
function caseOutil(/** @type {any} */ liasse, /** @type {string} */ partie, /** @type {string} */ k) {
  if (!liasse) return undefined;
  if (partie === 'a') return liasse.a && liasse.a.cases && liasse.a.cases[k];
  if (partie === 'e39C') return liasse.e39 && liasse.e39.total && liasse.e39.total[k];
  if (partie === 'c' && k === 'dotation') return liasse.c && liasse.c.dotations;
  return liasse[partie] && liasse[partie][k];
}
/**
 * Liasse de l'outil ↔ plaquette du cabinet de l'année `an`. Plaquette absente = « à venir » (pas bloquant, jamais vert).
 * Le cabinet arrondit à l'euro, case par case : écart jusqu'à config/commun.json › arrondiLiasse.euros = ok (D70) ; au-delà, bloquant sauf écart expliqué (ecartsExpliques).
 * @param {number} an @param {any} liasse { a: { cases }, b, c, d, d2031 } en centimes @param {Record<string, any>} [plaquettes] config/lmnp.json › plaquettes
 */
export function recouperPlaquette(an, liasse, plaquettes) {
  const p = (plaquettes || {})[String(an)];
  // 07/12 (DC24, D01) : plus de plaquette du cabinet à partir de 2026 : case sans objet, jamais « à venir » à vie ; la liasse
  // 2026 est recoupée par la relecture de l'expert (D07, D15)
  if ((!p || typeof p !== 'object') && an >= PREMIERE_ANNEE_SANS_CABINET) return [{ exigence: 'L2', code: 'plaquette_sans_objet', etat: 'sans_objet', ok: false, bloquant: false, nom: `Plaquette ${an} du cabinet : sans objet (plus d'expert-comptable dès ${PREMIERE_ANNEE_SANS_CABINET}) ; liasse ${an} recoupée par la relecture de l'expert (D07)` }];
  if (!p || typeof p !== 'object') return [{ exigence: 'L2', code: 'plaquette_a_venir', etat: 'a_venir', ok: false, bloquant: false, nom: `Plaquette ${an} du cabinet : à venir, liasse ${an} pas encore recoupée` }];
  const res = [];
  for (const partie of PARTIES) {
    for (const [k, valeur] of Object.entries(p[partie] || {})) {
      const cle = `${partie}.${k}`, attendu = enCentimes(valeur);
      const outil = caseOutil(liasse, partie, k);
      const base = { exigence: 'L2', case: cle, plaquette: attendu, outil: Number.isInteger(outil) ? outil : null, bloquant: true };
      if (!Number.isInteger(outil) || attendu === null) { res.push({ ...base, code: 'plaquette_inconnu', etat: 'inconnu', ok: false, nom: `Plaquette ${an}, case ${cle} : ${attendu === null ? 'valeur illisible dans la config' : 'case non calculée par l\'outil'}, pas recoupée` }); continue; }
      const ecart = outil - attendu;
      if (Math.abs(ecart) <= Math.max(99, TOL_ARRONDI)) { res.push({ ...base, code: 'plaquette_ok', etat: 'ok', ok: true, ecart, nom: `Plaquette ${an}, case ${cle} : outil ${euros(outil)} = plaquette ${euros(attendu)}${Math.abs(ecart) >= 100 ? ' (écart d\'arrondi à l\'euro)' : ''}` }); continue; }
      const x = (p.ecartsExpliques || {})[cle];
      if (explique(x, ecart, 99)) res.push({ ...base, code: 'plaquette_explique', etat: 'explique', ok: true, ecart, nom: `Plaquette ${an}, case ${cle} : écart ${euros(ecart)} expliqué (${x.raison})` });
      else res.push({ ...base, code: 'plaquette_ecart', etat: 'ecart', ok: false, ecart, nom: `Plaquette ${an}, case ${cle} : outil ${euros(outil)} ≠ plaquette ${euros(attendu)} (écart ${euros(ecart)}, non expliqué)` });
    }
  }
  return res;
}

/**
 * Liasse de référence par année (D68) : la liasse CORRIGÉE du cabinet (config/lmnp.json › plaquettesCorrigees, cases lues) remplace
 * celle d'origine (plaquettes) quand elle existe : c'est la version définitive déposée. Cases vides lues = 0 ; « Néant » (2033-D) pas
 * comparé. Relecture du lot D66 (M3, M4) : utilisée aussi par le recoupement L2 ; garde la dotation (2033-C) et l'état 39 C (B, C, H).
 * La liasse d'origine reste lisible telle quelle dans config/lmnp.json › plaquettes (tests/lmnp.mjs).
 * @param {any} cl config/lmnp.json
 */
export function plaquettesDefinitives(cl) {
  const out = { ...((cl && cl.plaquettes) || {}) };
  for (const [an, pc] of Object.entries((cl && cl.plaquettesCorrigees) || {})) {
    if (an.startsWith('_') || !pc || typeof pc !== 'object') continue;
    /** @type {any} */ const x = pc;
    const b = { ...(x.b || {}) };
    for (const k of x.vides || []) b[k] = 0;
    const c = x.c ? Object.fromEntries(['brutFin', 'amortFin', 'dotation'].filter((k) => x.c[k] != null).map((k) => [k, x.c[k]])) : undefined;
    const e39C = x.e39C ? Object.fromEntries(['B', 'C', 'G', 'H'].filter((k) => x.e39C[k] != null).map((k) => [k, x.e39C[k]])) : undefined;
    out[an] = { source: `Liasse ${an} corrigée du cabinet (${String(x.fichier || '').split('/').pop()}, lue le ${x.luLe || '?'})`, ...(x.a ? { a: x.a } : {}), b, ...(c ? { c } : {}), ...(e39C ? { e39C } : {}) };
  }
  return out;
}

// ---------- L7 ----------
/**
 * Composants de chaque bien lus dans un FEC : comptes d'immobilisations (fecComptes.composants.inclure) hors terrain (exclure),
 * rattachés au bien par leur libellé (mêmes règles que les recettes : api/_fec.js reglesFEC). null sans FEC ou sans règle.
 * @param {any} fec parseFEC @param {any[]} biens config/lmnp.json › biens @param {any} fecCfg config/lmnp.json › fecComptes
 * @returns {{ parBien: Record<string, number>, nonRattaches: { num: string, lib: string, solde: number }[] } | null}
 */
export function composantsDepuisFEC(fec, biens, fecCfg) {
  const regle = fecCfg && fecCfg.composants;
  if (!fec || !fec.comptes || !regle || !Array.isArray(regle.inclure)) return null;
  const regles = reglesFEC(biens, fecCfg).recettes, exclure = (regle.exclure || []).map(String);
  /** @type {Record<string, number>} */ const parBien = {};
  const nonRattaches = [];
  for (const [num, v] of Object.entries(fec.comptes)) {
    if (!regle.inclure.some((x) => num.startsWith(String(x))) || exclure.some((x) => num.startsWith(x))) continue;
    const solde = v.debit - v.credit;
    if (!solde) continue;
    const t = `${v.lib} ${sansAcc(v.lib)}`, r = regles.find((x) => x.re.some((re) => re.test(t)));
    if (!r) { nonRattaches.push({ num, lib: v.lib, solde }); continue; }
    parBien[r.bien] = (parBien[r.bien] || 0) + solde;
  }
  return { parBien, nonRattaches };
}

/**
 * Composants = prix d'achat hors terrain, bien par bien (règle de api/_controles_compta.js). Prix non renseigné = « à renseigner »,
 * composants inconnus (pas de FEC) = « inconnu » : les deux bloquants à la clôture, jamais verts.
 * @param {ReturnType<typeof composantsDepuisFEC>} comp @param {any[]} biens
 */
export function controleComposants(comp, biens) {
  const res = [];
  if (comp && comp.nonRattaches.length) res.push({ exigence: 'L7', code: 'composants_non_rattaches', etat: 'inconnu', ok: false, bloquant: true, nom: `Composants : comptes d'immobilisation rattachés à aucun bien (${comp.nonRattaches.map((c) => `${c.num} ${c.lib}`).join(', ')})` });
  for (const b of biens) {
    const nom = nomBien(b), base = { exigence: 'L7', bien: nom, bloquant: true };
    const total = comp ? comp.parBien[nom] : undefined;
    if (!comp || total === undefined) { res.push({ ...base, code: 'composants_inconnus', etat: 'inconnu', ok: false, nom: `${nom} : composants inconnus (${comp ? 'aucun compte d\'immobilisation du bien dans le FEC' : 'pas de FEC lu'}) : composants = prix d'achat hors terrain non vérifié` }); continue; }
    const prix = enCentimes(b.prixAchatHorsTerrain);
    const [c] = controlesAmortissement({ avant: 0, apresAmort: 0, composants: { [nom]: total }, prixHorsTerrain: prix === null ? {} : { [nom]: prix } }).filter((x) => x.code === 'prix_a_renseigner' || x.code === 'composants_prix');
    if (c.code === 'prix_a_renseigner') { res.push({ ...base, code: c.code, etat: 'a_renseigner', ok: false, composants: total, nom: `${nom} : prix d'achat hors terrain à renseigner (config/lmnp.json, acte d'achat) ; composants du FEC ${euros(total)} non vérifiés` }); continue; }
    const ecart = total - /** @type {number} */ (prix);
    if (c.ok) res.push({ ...base, code: 'composants_prix', etat: 'ok', ok: true, composants: total, prix, nom: c.nom });
    else if (explique(b.composantsEcart, ecart, 100)) res.push({ ...base, code: 'composants_explique', etat: 'explique', ok: true, composants: total, prix, ecart, nom: `${c.nom} : écart ${euros(ecart)} expliqué (${b.composantsEcart.raison})` });
    else res.push({ ...base, code: 'composants_prix', etat: 'ecart', ok: false, composants: total, prix, ecart, nom: `${c.nom} (écart ${euros(ecart)}, non expliqué)` });
  }
  return res;
}

// ---------- L8 ----------
const TAUX_ECRIT = /mixte\s*:?\s*(\d{1,3}(?:[,.]\d+)?)\s*%/i;
/**
 * Chaque ligne de charge « mixte » (remarque) d'un bien : déductible = TTC × quote-part du bien (config), arrondi au centime le plus
 * proche (api/_controles.js quotePart). 1 centime d'écart = à noter ; plus = bloquant ; un taux écrit différent de la config bloque ; bien sans
 * quote-part dans la config = « à renseigner », bloquant.
 * @param {any} ch chiffres (biens[].lignesCharges) @param {any[]} biens config/lmnp.json › biens
 */
export function controleQuotesParts(ch, biens) {
  const taux = Object.fromEntries((biens || []).filter((b) => b.quotePart !== null && b.quotePart !== undefined && Number.isFinite(Number(b.quotePart))).map((b) => [nomBien(b), Number(b.quotePart)]));
  const res = [];
  for (const b of (ch && ch.biens) || []) {
    for (const l of b.lignesCharges || []) {
      if (l.traitement !== 'Charge' || !/mixte/i.test(String(l.remarque || ''))) continue;
      const base = { exigence: 'L8', bien: b.nom, date: l.date, objet: l.objet, lu: l.deductible, bloquant: true };
      const qui = `${b.nom}, ${l.date} ${l.fournisseur || ''} « ${l.objet} »`;
      const t = taux[b.nom];
      if (t === undefined) { res.push({ ...base, code: 'quote_part_a_renseigner', etat: 'a_renseigner', ok: false, nom: `${qui} : ligne mixte, quote-part du bien à renseigner (config/lmnp.json › quotePart)` }); continue; }
      const m = TAUX_ECRIT.exec(String(l.remarque || '')), ecrit = m ? Number(m[1].replace(',', '.')) : null;
      if (ecrit !== null && ecrit !== t) { res.push({ ...base, code: 'quote_part_taux', etat: 'ecart', ok: false, nom: `${qui} : « Mixte ${m && m[1]} % » écrit, la quote-part du bien est ${String(t).replace('.', ',')} %` }); continue; }
      const q = quotePart(l.montant, Math.round(t * 100)), attendu = q.part, ecart = l.deductible - attendu, tx = String(t).replace('.', ',');
      if (!ecart) res.push({ ...base, code: 'quote_part_ok', etat: 'ok', ok: true, attendu, nom: `${qui} : ${euros(l.montant)} × ${tx} % = ${euros(attendu)}` });
      // relecture du 06/12 : le registre arrondit au plus proche ; 1 centime d'écart (faute de saisie ou demi-centime exact,
      // ex. 545 × 64,1 % = 349,345) est « à noter », pas bloquant ; au-delà d'1 centime, l'écart bloque
      else if (Math.abs(ecart) <= 1) res.push({ ...base, code: 'quote_part_a_noter', etat: 'a_noter', ok: false, bloquant: false, attendu, ecart, nom: `${qui} : déductible ${euros(l.deductible)}, ${euros(l.montant)} × ${tx} % = ${euros(attendu)} : 1 centime d'écart${Math.abs(q.arrondi) === 5000 ? ' (demi-centime exact)' : ''}, à noter` });
      else res.push({ ...base, code: 'quote_part_ecart', etat: 'ecart', ok: false, attendu, ecart, nom: `${qui} : déductible ${euros(l.deductible)}, attendu ${euros(l.montant)} × ${tx} % = ${euros(attendu)} (écart ${euros(ecart)})` });
    }
  }
  return res;
}

// ---------- L14 ----------
// 06/12 (vrai grand livre Fideliance) : « Compte 706300 LIBELLÉ » peut suivre les titres de colonnes sur la même ligne (« … Jnl Compte 706300 … »)
const EN_TETE = /(?:^|\s)compte\s*:?\s*(\d{3,10})\b\s*[-:]?\s*(.*)$/i;
const EN_TETE_NU = /^\s*([1-8]\d{2,9})\s+([A-Za-zÀ-ÿ][^\d]*)$/;
const TOTAL = /^\s*(totaux|total)\b/i;
const PAS_UN_COMPTE = /g[ée]n[ée]ral|classe|journal|livre|report|page|sous[- ]?total/i;
const MONTANT = /(?<![\d,.])-?\d{1,3}(?:[   .]\d{3})*,\d{2}(?!\d)/g;
const SENS = /^\s*(?:\(\s*)?([DC])(?:[ée]b(?:it(?:eur)?)?|b|r|r[ée]d(?:it(?:eur)?)?)?(?![A-Za-zÀ-ÿ])/i;
const lireMontant = (s) => { const n = s.replace(/[   .]/g, '').replace(',', ''); return Number(n); };
/**
 * Soldes du grand livre (texte d'un PDF ou d'un tableur) compte par compte : en-tête « Compte 606100 LIBELLÉ » (ou « 606100 LIBELLÉ »),
 * puis ligne « Total compte 606100 débit crédit [solde] ». Un seul montant : solde avec son sens s'il est écrit (« D »/« C », « − » =
 * créditeur), sinon sens inconnu (jamais vérifié vert).
 * @param {any} texte @returns {{ lu: boolean, comptes: Record<string, { lib: string, debit?: number, credit?: number, solde?: number }>, erreurs: string[] }}
 */
export function soldesGrandLivre(texte) {
  const t = String(texte || '');
  if (!t.trim()) return { lu: false, comptes: {}, erreurs: [] };
  /** @type {Record<string, any>} */ const comptes = {};
  const erreurs = [];
  // 07/12 (vrai grand livre 2025 « après modifs » du 25/11/2026) : colonne Solde dans l'en-tête (« Crédit Solde ») = chaque total finit
  // par le solde (débit − crédit, signé) ; débit et crédit peuvent être collés par le PDF (« 241 388,01147 556,14 -93 831,87 ») et
  // dans n'importe quel ordre : on garde la seule lecture où débit − crédit = solde, sinon illisible (jamais deviné).
  const avecSolde = /cr[ée]dit\s*solde/i.test(t);
  let num = null, lib = '';
  for (const l of t.split(/\r?\n/)) {
    if (TOTAL.test(l)) {
      if (PAS_UN_COMPTE.test(l)) { num = null; continue; }
      const m = /^\s*totaux?\s*(?:du\s+|de\s+)?(?:compte\s*)?:?\s*(\d{3,10})?/i.exec(l) || ['', undefined];
      const n = m[1] || num;
      if (!n) continue;
      const brut = l.slice(m[0].length), reste = avecSolde ? brut.replace(/(,\d{2})(?=\d)/g, '$1 ') : brut;
      const trouves = [...reste.matchAll(MONTANT)], a = trouves.map((x) => lireMontant(x[0]));
      const nomC = n === num ? lib : '';
      // relecture du 07/12 : solde suivi de « D »/« C » = format à sens écrit (ancien chemin) ; plus de 3 montants = illisible
      const dernier = trouves[trouves.length - 1], sensEcrit = !!dernier && SENS.test(reste.slice(/** @type {number} */ (dernier.index) + dernier[0].length));
      if (avecSolde && !sensEcrit && a.length > 3) { erreurs.push(`compte ${n} : total « ${l.trim()} » illisible (plus de 3 montants)`); num = null; continue; }
      if (avecSolde && !sensEcrit && (a.length === 2 || a.length === 3)) {
        const s = a[a.length - 1], dc = a.slice(0, -1);
        const lecture = dc.length === 1 ? (s === dc[0] ? [dc[0], 0] : s === -dc[0] ? [0, dc[0]] : null)
          : dc[0] - dc[1] === s ? [dc[0], dc[1]] : dc[1] - dc[0] === s ? [dc[1], dc[0]] : null;
        if (lecture && dc.every((x) => x >= 0)) comptes[n] = { lib: nomC, debit: lecture[0], credit: lecture[1] };
        else erreurs.push(`compte ${n} : total « ${l.trim()} » incohérent (débit − crédit ≠ solde)`);
        num = null; continue;
      }
      if (!a.length) erreurs.push(`compte ${n} : total sans montant lisible (« ${l.trim()} »)`);
      else if (a.length === 2 && a[1] < 0) { // Fideliance : « Total crédit solde » (débit vide, solde créditeur signé « − »)
        if (Math.abs(a[1]) === a[0]) comptes[n] = { lib: nomC, debit: 0, credit: a[0] };
        else erreurs.push(`compte ${n} : total « ${l.trim()} » incohérent (crédit et solde différents)`);
      } else if (a.length > 1) comptes[n] = { lib: nomC, debit: a[0], credit: a[1] }; // deux positifs égaux = débit et crédit (« débit et solde » sort en rouge, jamais en faux vert)
      else { // un seul montant : solde signé si le sens est écrit (« D », « C », débiteur, créditeur, « − » = créditeur), sinon sens inconnu
        const x = trouves[0], apres = SENS.exec(reste.slice(/** @type {number} */ (x.index) + x[0].length));
        const sens = a[0] < 0 ? 'C' : apres ? apres[1].toUpperCase() : null;
        comptes[n] = { lib: nomC, solde: sens === 'C' ? -Math.abs(a[0]) : Math.abs(a[0]), sens };
      }
      num = null; continue;
    }
    const h = EN_TETE.exec(l) || (/^\s*(19|20)\d\d\s/.test(l) ? null : EN_TETE_NU.exec(l));
    if (h) { num = h[1]; lib = String(h[2] || '').trim(); }
  }
  return { lu: true, comptes, erreurs };
}

/**
 * 07/12 (audit des données d'entrée) : où trouver la pièce qui manque. Exercice tenu par le cabinet (≤ cabinet.dernierExercice) :
 * mails reçus de Fideliance puis OneDrive, Fideliance seulement si introuvable (case lmnp|fiscal|grandlivre) ; après : produit
 * par Mon QG à partir des écritures, rien à demander. Année ou règle inconnue : source « inconnue », jamais une demande à Fideliance.
 * @param {string[]} pieces 'grandLivre' | 'fec' @param {number | undefined} an @param {any} cabinet config/lmnp.json › cabinet
 */
export function collecteGrandLivreFEC(pieces, an, cabinet = LMNP.cabinet) {
  const dernier = cabinet && Number.isInteger(cabinet.dernierExercice) ? cabinet.dernierExercice : null;
  const nom = (/** @type {string} */ p) => (p === 'fec' ? 'FEC' : 'Grand livre');
  return pieces.map((p) => {
    if (!Number.isInteger(an) || dernier === null) return { piece: nom(p), source: 'inconnue', ou: 'année ou dernier exercice du cabinet inconnus (config/lmnp.json › cabinet) : source à trouver', demander: false };
    if (/** @type {number} */ (an) <= dernier) return { piece: `${nom(p)} ${an}`, source: 'cabinet', case: 'lmnp|fiscal|grandlivre', ou: p === 'fec' ? cabinet.ouFEC : cabinet.ouGrandLivre, demander: 'le cabinet seulement si introuvable dans ses mails et OneDrive' };
    return { piece: `${nom(p)} ${an}`, source: 'Mon QG', ou: 'produit par Mon QG à partir des écritures de l’année (plus de cabinet : décision D01)', demander: false };
  });
}

/**
 * Grand livre ↔ FEC compte par compte (écart = grand livre − FEC, centimes). Écart nul = ok ; non nul = bloquant, sauf explication
 * du même montant au centime ({ compte: { ecart (euros), raison } }). Les deux absents = « à venir » ; un seul = « inconnu », bloquant.
 * Pièce absente : collecte = où la trouver (collecteGrandLivreFEC).
 * @param {ReturnType<typeof soldesGrandLivre> | null} gl @param {any} fec parseFEC @param {Record<string, any>} [explications]
 * @param {{ an?: number, cabinet?: any }} [o] année et règle du cabinet : disent où chercher une pièce absente
 */
export function comparerGrandLivreFEC(gl, fec, explications = {}, { an = undefined, cabinet = LMNP.cabinet } = {}) {
  const glLu = !!(gl && gl.lu);
  const ou = (/** @type {any[]} */ c) => c.map((x) => `${x.piece} : ${x.ou}`).join(' ; ');
  // 07/12 (D01) : exercice après le dernier du cabinet : pas de grand livre du cabinet, comparaison sans objet (jamais bloquante à vie) ;
  // le registre est comparé au FEC produit par l'outil (api/_fec.js comparerFEC, dans chiffresLMNP) ; 07/12 (relecture M5) :
  // comparaison circulaire (même origine), dite telle quelle ; la source indépendante est le pointage bancaire
  const dernier = cabinet && Number.isInteger(cabinet.dernierExercice) ? cabinet.dernierExercice : null;
  if (!glLu && Number.isInteger(an) && dernier !== null && /** @type {number} */ (an) > dernier) {
    const c = collecteGrandLivreFEC(['grandLivre'], an, cabinet);
    return [{ exigence: 'L14', code: 'grand_livre_sans_objet', etat: 'sans_objet', ok: false, bloquant: false, collecte: c, nom: `Grand livre ${an} du cabinet : sans objet (D01, plus de cabinet) ; le registre est comparé au FEC produit par l'outil${fec ? '' : ' (FEC pas encore produit : à la clôture)'}, mais cette comparaison est circulaire (le FEC est fait à partir du registre) : elle ne prouve que la recopie ; le contrôle indépendant est le pointage des relevés bancaires (chaque débit et crédit justifié)` }];
  }
  if (!glLu && !fec) { const c = collecteGrandLivreFEC(['grandLivre', 'fec'], an, cabinet); return [{ exigence: 'L14', code: 'gl_fec_a_venir', etat: 'a_venir', ok: false, bloquant: false, collecte: c, nom: `Grand livre et FEC de l'année : à venir, pas encore comparés (${ou(c)})` }]; }
  if (!glLu || !fec) { const c = collecteGrandLivreFEC([glLu ? 'fec' : 'grandLivre'], an, cabinet); return [{ exigence: 'L14', code: 'gl_fec_inconnu', etat: 'inconnu', ok: false, bloquant: true, collecte: c, nom: `${glLu ? 'FEC' : 'Grand livre'} de l'année absent ou illisible : grand livre ↔ FEC non comparé (${ou(c)})` }]; }
  const res = [];
  if (gl && gl.erreurs.length) res.push({ exigence: 'L14', code: 'gl_illisible', etat: 'inconnu', ok: false, bloquant: true, nom: `Grand livre en partie illisible : ${gl.erreurs.slice(0, 3).join(' ; ')}` });
  const g = /** @type {any} */ (gl).comptes, f = fec.comptes || {};
  for (const num of [...new Set([...Object.keys(g), ...Object.keys(f)])].sort()) {
    const lg = g[num], lf = f[num], sf = lf ? lf.debit - lf.credit : 0;
    if (!lg && !sf) continue;
    // relecture du 06/12 : le sens compte (solde inversé = rouge) ; un solde sans sens écrit ne se compare pas : « inconnu »
    const ecart = !lg ? -sf : 'solde' in lg ? (lg.sens ? lg.solde - sf : Math.abs(lg.solde) - Math.abs(sf)) : lg.debit - lg.credit - sf;
    const lib = (lf && lf.lib) || (lg && lg.lib) || '';
    const base = { exigence: 'L14', compte: num, lib, ecart, bloquant: true };
    const x = (explications || {})[num];
    if (lg && 'solde' in lg && !lg.sens && !ecart && sf) res.push({ ...base, code: 'gl_fec_sens_inconnu', etat: 'inconnu', ok: false, nom: `Compte ${num} ${lib} : même montant que le FEC, mais le sens du solde (débiteur ou créditeur) n'est pas écrit dans le grand livre : non vérifié` });
    else if (!ecart) res.push({ ...base, code: 'gl_fec_ok', etat: 'ok', ok: true, nom: `Compte ${num} ${lib} : grand livre = FEC` });
    else if (explique(x, ecart)) res.push({ ...base, code: 'gl_fec_explique', etat: 'explique', ok: true, nom: `Compte ${num} ${lib} : écart ${euros(ecart)} expliqué (${x.raison})` });
    else res.push({ ...base, code: 'gl_fec_ecart', etat: 'ecart', ok: false, nom: `Compte ${num} ${lib} : grand livre − FEC = ${euros(ecart)}${lg ? '' : ' (compte absent du grand livre)'}, non expliqué` });
  }
  return res;
}

// ---------- Assemblage ----------
/**
 * Tous les recoupements de l'année. Composants lus dans le FEC de l'année, sinon celui de l'an passé (bilan de fin d'année).
 * Année close (la liasse déposée fait foi) : rien de bloquant, tout reste affiché.
 * @param {{ an: number, ch: any, liasse: any, fecPrec?: any, fecAn?: any, grandLivre?: { texte?: string, nonLu?: boolean } | null, cfg?: any, close?: boolean }} x
 */
export function recoupementsLMNP({ an, ch, liasse, fecPrec = null, fecAn = null, grandLivre = null, cfg = LMNP, close = false }) {
  const c = /** @type {any} */ (cfg || {}), biens = (c.biens || []).filter((b) => b.type === 'bien');
  const gl = grandLivre && typeof grandLivre.texte === 'string' ? soldesGrandLivre(grandLivre.texte) : null;
  const res = [
    ...recouperPlaquette(an, liasse, plaquettesDefinitives(c)), // relecture du lot D66 (M3) : liasse corrigée = référence (D68)
    ...controleComposants(composantsDepuisFEC(fecAn || fecPrec, biens, c.fecComptes), biens),
    ...controleQuotesParts(ch, biens),
    ...comparerGrandLivreFEC(gl, fecAn, (c.ecartsGrandLivreFEC || {})[String(an)], { an, cabinet: c.cabinet })
  ];
  return close ? res.map((r) => ({ ...r, bloquant: false })) : res;
}

/**
 * Lignes pour les contrôles de la liasse : par exigence, chaque échec bloquant, ou une ligne « tout vérifié » si aucun.
 * 08/12 (n° 4, écran du grand livre 2025) : année close = tout est non bloquant ; la ligne « tout vérifié » s'affiche quand même
 * si chaque recoupement de l'exigence est juste (sinon rien, comme avant : un échec d'année close n'est pas un contrôle à refaire).
 * Détail « égaux / expliqués » quand il y a des écarts expliqués (L14). @param {any[]} recoupements
 */
export function controlesRecoupements(recoupements) {
  const out = [];
  for (const ex of ['L2', 'L7', 'L8', 'L14']) {
    const tous = recoupements.filter((r) => r.exigence === ex), bloq = tous.filter((r) => r.bloquant);
    const ko = bloq.filter((r) => !r.ok);
    const l = bloq.length ? bloq : tous.length && tous.every((r) => r.ok) ? tous : [];
    const expl = l.filter((r) => r.etat === 'explique').length;
    const detail = expl ? ` (${l.length - expl} égaux, ${expl} écart(s) expliqué(s))` : '';
    if (ko.length) out.push(...ko.map((r) => ({ libelle: r.nom, ok: false })));
    else if (l.length) out.push({ libelle: `${ex} : ${l.length} recoupement(s) vérifié(s) sans écart non expliqué${detail}`, ok: true });
  }
  return out;
}
