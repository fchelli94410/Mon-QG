// Lot rf-lignes-1 (28/12/2026, fiche docs/lancements/LOT-rf-lignes-1.json, second avis « pro ») : lignes des corrections fiscales
// du cadre B du 2033-B (réintégrations 316 à 251, régimes 997 à 999 et grille 342, déductions de 350 et ses « dont ») tirées des
// comptes vus au journal de l'appli (balance, écritures) OU au grand livre du cabinet (journal.comparaison.lignes). Règles :
// config/liasse_is.json › cadre_b (sources : imprimé 2033-SD 2026, notice 2033-NOT-SD 2026, CGI cité règle par règle).
// Fonction pure, aucune valeur propre à une entité. Jamais un 0 déduit : une ligne à 0 exige le journal ET le grand livre du cabinet
// lus, sans aucun compte des règles de la case ; un compte vu dans une seule source suffit à ouvrir une ligne sans montant ;
// montant seulement pour une règle « chiffre », compte au journal de l'appli, sans aucun crédit. Les écritures déjà prises par un
// motif existant (sources_prises : notaire, don, quote-part de SCI) n'ouvrent aucune ligne ; un compte 69 à solde créditeur reste à
// la ligne « produit-impot » de corrections-fiscales.js (une seule ligne par compte).
// Hors lot : 346, 356, 360 (déficits, lot suivant). Limite : une ligne 695 chiffrée lit l'IS comptabilisé ; un IS calculé plus tard
// depuis 352 devra exclure cette ligne (sinon calcul en rond).
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);

/** @typedef {{ motif: string, prefixes: string[], sauf?: string[], chiffre?: boolean, entree?: boolean, credit?: boolean, dont?: string, hors_mere?: boolean, zero?: boolean, raison: string }} Regle */
/** @typedef {{ case: string, zero?: boolean, bloque_zero?: string[], raison_vide?: string, regles: Regle[], dont?: [string, string][] }} CaseB */
/** @typedef {{ motif: string, case: string, dont?: string, hors_mere?: boolean, centimes: number | null, raison: string, comptes?: string[] }} LigneB */

const okTexte = (/** @type {any} */ t) => typeof t === 'string' && t.trim().length >= 15;
const okPrefixe = (/** @type {any} */ p) => typeof p === 'string' && /^\d{2,6}$/.test(p);

/**
 * Contrôle le réglage (erreur claire au chargement, jamais une liste partielle).
 * @param {any} cb @returns {{ sources_prises: string[], cases: CaseB[] }}
 */
export function verifierCadreB(cb) {
  if (!cb || !Array.isArray(cb.cases) || !cb.cases.length) throw new Error('cadre_b : cases absentes');
  if (!Array.isArray(cb.sources_prises) || cb.sources_prises.some((/** @type {any} */ s) => typeof s !== 'string' || !s)) throw new Error('cadre_b : sources_prises illisibles');
  const vus = new Set(), motifs = new Set();
  for (const c of cb.cases) {
    if (!c || typeof c.case !== 'string' || !/^\d{3}$/.test(c.case)) throw new Error(`cadre_b : case illisible (${c && c.case})`);
    if (vus.has(c.case)) throw new Error(`cadre_b : case en double (${c.case})`);
    vus.add(c.case);
    if (!Array.isArray(c.regles)) throw new Error(`cadre_b : règles absentes (${c.case})`);
    if (c.bloque_zero !== undefined && (!Array.isArray(c.bloque_zero) || !c.bloque_zero.length || c.bloque_zero.some((/** @type {any} */ x) => typeof x !== 'string' || !/^\d+$/.test(x)))) throw new Error(`cadre_b : bloque_zero illisible (${c.case})`);
    if (!c.regles.length && !c.zero && !okTexte(c.raison_vide) && !Array.isArray(c.dont)) throw new Error(`cadre_b : case ${c.case} sans règle ni raison`);
    for (const r of c.regles) {
      if (!r || typeof r.motif !== 'string' || !r.motif) throw new Error(`cadre_b : motif absent (${c.case})`);
      if (motifs.has(r.motif)) throw new Error(`cadre_b : motif en double (${r.motif})`);
      motifs.add(r.motif);
      if (!Array.isArray(r.prefixes) || !r.prefixes.length || !r.prefixes.every(okPrefixe)) throw new Error(`cadre_b : préfixe vide ou illisible (${r.motif})`);
      if (r.sauf !== undefined && (!Array.isArray(r.sauf) || !r.sauf.every(okPrefixe))) throw new Error(`cadre_b : sauf illisible (${r.motif})`);
      if (r.dont !== undefined && !/^\d{3}$/.test(String(r.dont))) throw new Error(`cadre_b : dont illisible (${r.motif})`);
      if (r.hors_mere !== undefined && (r.hors_mere !== true || !r.dont)) throw new Error(`cadre_b : hors_mere sans dont (${r.motif})`);
      if (!okTexte(r.raison)) throw new Error(`cadre_b : raison trop courte (${r.motif})`);
    }
    for (const x of c.dont || []) if (!Array.isArray(x) || !/^\d{3}$/.test(String(x[0])) || !okTexte(x[1])) throw new Error(`cadre_b : dont de régime illisible (${c.case})`);
  }
  return cb;
}

export const CADRE_B = verifierCadreB(req('../../config/liasse_is.json').cadre_b);

/** motifs permis par case (« 2033-B|<case> » et « 2033-B|<dont> ») : une seule source, ce réglage @returns {Record<string, string[]>} */
export function motifsCadreB(cb = CADRE_B) {
  /** @type {Record<string, Set<string>>} */ const m = {};
  const mettre = (/** @type {string} */ k, /** @type {string} */ x) => { (m[`2033-B|${k}`] = m[`2033-B|${k}`] || new Set()).add(x); };
  for (const c of cb.cases) {
    mettre(c.case, 'cadre-b');
    for (const r of c.regles) { mettre(c.case, r.motif); if (r.dont) { mettre(r.dont, r.motif); mettre(r.dont, 'cadre-b'); } }
    for (const [k] of c.dont || []) { mettre(c.case, `regime-${k}`); mettre(k, `regime-${k}`); }
  }
  return Object.fromEntries(Object.entries(m).map(([k, s]) => [k, [...s]]));
}

const debute = (/** @type {string} */ n, /** @type {string[]} */ l) => l.some((p) => n.startsWith(p));

/**
 * @param {{ journal: any, existantes?: { motif: string, case: string | null }[], cb?: { sources_prises: string[], cases: CaseB[] } }} e
 * @returns {LigneB[]}
 */
export function lignesCadreB({ journal, existantes = [], cb = CADRE_B }) {
  /** @type {LigneB[]} */ const out = [];
  const gl = journal && journal.comparaison && Array.isArray(journal.comparaison.lignes) && journal.comparaison.lignes.length ? journal.comparaison.lignes : null;
  const pasLu = !journal ? 'journal de l\'exercice absent' : !gl ? 'grand livre du cabinet non lu : absence des comptes non prouvée' : null;
  const balance = (journal && journal.balance) || {};
  const ecritures = (journal && journal.ecritures) || [];
  const prise = (/** @type {any} */ e) => cb.sources_prises.some((s) => String(e.source || '').startsWith(s));
  // mouvements de chaque compte au journal : tous, hors écritures prises, hors à-nouveaux (débit) ; un compte dont tous les
  // mouvements viennent d'écritures prises n'ouvre rien
  /** @type {Map<string, { tous: number, pris: number, debitHorsOuverture: number }>} */ const mv = new Map();
  for (const e of ecritures) for (const l of e.lignes || []) {
    const n = String(l.compte), x = mv.get(n) || { tous: 0, pris: 0, debitHorsOuverture: 0 };
    x.tous++; if (prise(e)) x.pris++;
    if (e.origine !== 'ouverture' && (l.debit || 0) > 0) x.debitHorsOuverture += l.debit;
    mv.set(n, x);
  }
  const toutPris = (/** @type {string} */ n) => { const x = mv.get(n); return !!x && x.tous > 0 && x.pris === x.tous; };
  /** @type {Map<string, { journal: boolean, gl: boolean, glDebit: number, glCredit: number }>} */ const vus = new Map();
  for (const [n, x] of Object.entries(balance)) if ((x.debit || 0) || (x.credit || 0)) vus.set(n, { journal: true, gl: false, glDebit: 0, glCredit: 0 });
  // grand livre du cabinet : une ligne rangée sous d'autres comptes de l'appli (table de correspondance, champ « appli ») compte
  // pour ces comptes ; son numéro de cabinet est gardé à part (renommes) pour ne jamais rouvrir une écriture déjà prise
  /** @type {Map<string, string[]>} */ const renommes = new Map();
  for (const l of gl || []) {
    const n = String(l.gl || ''); if (!n || !((l.gl_debit || 0) || (l.gl_credit || 0))) continue;
    const appli = Array.isArray(l.appli) && l.appli.length ? l.appli.map(String) : [n];
    if (appli.some((a) => a !== n)) renommes.set(n, appli);
    for (const a of appli) {
      const v = vus.get(a) || { journal: false, gl: false, glDebit: 0, glCredit: 0 }; v.gl = true; v.glDebit += l.gl_debit || 0; v.glCredit += l.gl_credit || 0; vus.set(a, v);
    }
  }
  // compte 69 à solde créditeur : déjà la ligne « produit-impot » (corrections-fiscales.js), jamais une seconde ligne
  const produitImpot = (/** @type {string} */ n) => /^69/.test(n) && !!balance[n] && balance[n].credit - balance[n].debit > 0;
  // compte 69 crédité (au journal ou au grand livre du cabinet) : une seule ligne, en 350 (« produit-impot » si solde créditeur au
  // journal, sinon « produit-impot-cabinet ») ; aucune ligne en 324, même pour la part débitrice (un compte = une ligne)
  const credite69 = (/** @type {string} */ n, /** @type {{ journal: boolean, gl: boolean, glCredit: number }} */ v) => /^69/.test(n) && ((v.journal && (balance[n].credit || 0) > 0) || (v.gl && v.glCredit > 0));

  for (const c of cb.cases) {
    /** @type {Map<string, LigneB[]>} */ const parDont = new Map(); // '' = case mère
    /** @type {Set<string>} */ const trouves = new Set(); // dont ('' = mère) où une règle a vu un compte
    const horsMere = new Set(c.regles.filter((r) => r.hors_mere).map((r) => /** @type {string} */ (r.dont)));
    const ajouter = (/** @type {LigneB} */ l) => { const y = l.dont && horsMere.has(l.dont) ? { ...l, hors_mere: true } : l; out.push(y); const k = y.dont || ''; parDont.set(k, [...(parDont.get(k) || []), y]); };
    for (const r of c.regles) {
      const k = r.dont || '';
      for (const [n, v] of [...vus.entries()].sort(([a], [b]) => a.localeCompare(b))) {
        if (!debute(n, r.prefixes) || (r.sauf && debute(n, r.sauf))) continue;
        if (r.credit && !((v.journal && (balance[n].credit || 0) > 0) || (v.gl && v.glCredit > 0))) continue;
        if (r.entree && !((v.journal && ((mv.get(n) || { debitHorsOuverture: 0 }).debitHorsOuverture > 0)) || (v.gl && v.glDebit > 0))) continue;
        trouves.add(k); trouves.add('');
        if (v.journal && toutPris(n)) continue; // écritures déjà prises par un motif existant (notaire, don, quote-part de SCI)
        if (produitImpot(n) && c.case === '350') continue; // déjà la ligne « produit-impot » de la case 350
        if (credite69(n, v) && c.case !== '350') continue; // sa ligne est en 350
        const ou = v.journal && v.gl ? 'journal de l\'appli et grand livre du cabinet' : v.journal ? 'journal de l\'appli seulement' : 'grand livre du cabinet seulement, absent du journal de l\'appli';
        const b = balance[n];
        const ecart = v.journal && v.gl && b && (b.debit !== v.glDebit || b.credit !== v.glCredit) ? ' ; montants différents entre le journal et le grand livre du cabinet' : '';
        const chiffrable = !!r.chiffre && v.journal && !!b && (b.credit || 0) === 0 && Number.isInteger(b.debit) && b.debit >= 0;
        const pas = r.chiffre && !chiffrable ? (v.journal ? ' ; crédit sur le compte (extourne ou remboursement possible) : montant non calculé' : ' ; montant non calculé (compte absent du journal de l\'appli)') : '';
        ajouter({ motif: r.motif, case: c.case, ...(r.dont ? { dont: r.dont } : {}), centimes: chiffrable ? b.debit : null, raison: `compte ${n} (${ou}) : ${r.raison}${ecart}${pas}`, comptes: [n] });
      }
      for (const [n, appli] of renommes) {
        if (!debute(n, r.prefixes) || (r.sauf && debute(n, r.sauf))) continue;
        trouves.add(k); trouves.add('');
        if (appli.every((x) => toutPris(x)) || appli.some((x) => debute(x, r.prefixes))) continue; // déjà prise, ou déjà vue sous son compte de l'appli
        ajouter({ motif: r.motif, case: c.case, ...(r.dont ? { dont: r.dont } : {}), centimes: null, raison: `compte ${n} du grand livre du cabinet, rangé en ${appli.join(', ')} au journal de l'appli (table de correspondance) : ${r.raison}${r.chiffre ? ' ; montant non calculé' : ''}`, comptes: [n] });
      }
    }
    // « dont » de régime : une ligne sans montant par régime non écrit
    for (const [k, raison] of c.dont || []) ajouter({ motif: `regime-${k}`, case: c.case, dont: k, centimes: null, raison });
    // « dont » à règles sans ligne : 0 prouvé ou sans montant
    const dontRegles = [...new Set(c.regles.filter((r) => r.dont).map((r) => /** @type {string} */ (r.dont)))];
    for (const k of dontRegles) {
      if ((parDont.get(k) || []).length) continue;
      const zero = c.regles.some((r) => r.dont === k && r.zero);
      if (trouves.has(k)) ajouter({ motif: 'cadre-b', case: c.case, dont: k, centimes: null, raison: 'comptes vus, tous pris par une autre ligne : rien à ajouter non prouvé' });
      else if (pasLu) ajouter({ motif: 'cadre-b', case: c.case, dont: k, centimes: null, raison: pasLu });
      else if (zero) ajouter({ motif: 'cadre-b', case: c.case, dont: k, centimes: 0, raison: `aucun compte ${[...new Set(c.regles.filter((r) => r.dont === k).flatMap((r) => r.prefixes))].join(', ')} au journal de l'appli ni au grand livre du cabinet` });
      else {
        const rs = c.regles.filter((r) => r.dont === k);
        ajouter({ motif: 'cadre-b', case: c.case, dont: k, centimes: null, raison: `aucun compte ${[...new Set(rs.flatMap((r) => r.prefixes))].join(', ')} vu, ce qui ne prouve pas l'absence de droit (bien pris en crédit-bail ou en location avec option d'achat compris) ; ${rs[0].raison}` });
      }
    }
    // case mère sans aucune ligne (ni ici ni dans les corrections existantes) : 0 prouvé, ou sans montant avec sa raison
    // case à liste ouverte (raison_vide : 330, 350) : seules ses lignes propres comptent (un « dont » à 0 ne vaut jamais la case) ;
    // grille (342) : ses « dont » ; un « dont » hors_mere (249) ne compte jamais
    if ([...parDont.entries()].some(([k, l]) => (k === '' || !c.raison_vide) && l.some((y) => !y.hors_mere)) || existantes.some((l) => l.case === c.case)) continue;
    if (pasLu) ajouter({ motif: 'cadre-b', case: c.case, centimes: null, raison: c.raison_vide ? `${pasLu} ; ${c.raison_vide}` : pasLu });
    else if (c.bloque_zero && [...vus.keys(), ...renommes.keys()].some((n) => debute(n, /** @type {string[]} */ (c.bloque_zero)))) ajouter({ motif: 'cadre-b', case: c.case, centimes: null, raison: `compte ${[...vus.keys(), ...renommes.keys()].filter((n) => debute(n, /** @type {string[]} */ (c.bloque_zero))).sort().join(', ')} vu : sa contrepartie de l'exercice n'est pas lue, absence non prouvée` });
    else if (trouves.has('')) ajouter({ motif: 'cadre-b', case: c.case, centimes: null, raison: 'comptes vus, tous pris par des lignes existantes (notaire, don, quote-part de SCI, produit d\'impôt en 350) : rien d\'autre trouvé, non prouvé' });
    else if (c.zero) {
      const admis = [...vus.keys()].filter((n) => c.regles.some((r) => !r.dont && debute(n, r.prefixes) && r.sauf && debute(n, r.sauf))).sort();
      const sauf = admis.length ? ` ; seuls des comptes admis par la règle : ${admis.join(', ')}` : '';
      ajouter({ motif: 'cadre-b', case: c.case, centimes: 0, raison: `aucun compte ${[...new Set(c.regles.filter((r) => !r.dont).flatMap((r) => r.prefixes))].join(', ')}${c.regles.some((r) => !r.dont && r.sauf) ? ' non admis' : ''} au journal de l'appli ni au grand livre du cabinet (${c.regles.filter((r) => !r.dont).map((r) => r.motif).join(', ')})${sauf}` });
    }
    else ajouter({ motif: 'cadre-b', case: c.case, centimes: null, raison: /** @type {string} */ (c.raison_vide) });
  }
  return out;
}
