// Lot A-4 (21/12/2026, feuille de route LMNP 2025, actions 18 à 20 ; case 294 de la 2033-B) : intérêts et capital de l'exercice
// LUS sur les lignes du tableau d'amortissement de la banque (colonne intérêts des échéances de l'exercice, pauses et reports
// compris ; règle 6 du plan : jamais recalculés par un taux), comparés aux écritures 661 du FEC du cabinet attribuées au prêt.
// Texte « pdftotext -layout » rangé par le robot « Classement » (base-juge-prets:<an>). Fonctions pures, montants en centimes.
//
// Intérêts de l'exercice = Σ colonne intérêts des échéances datées de l'exercice + intérêts différés dus après la dernière
// échéance de l'exercice − intérêts différés dus avant la première (charge de l'exercice : un différé couru en décembre et payé en
// janvier compte dans l'exercice ; un différé de l'an dernier payé cette année n'y compte pas). Capital = Σ colonne capital.
import { NB, cent, colonnes, montantDebloque, DEBUT_NUM, tableauxDuPret, entreeInvalide } from './prets-bilan.js';

/** @typedef {{ date: string, capital: number, interets: number, differes: number, crd: number }} Ligne */
const iso = (/** @type {RegExpExecArray} */ m, /** @type {number} */ j) => `${m[j + 2]}-${m[j + 1]}-${m[j]}`;
const dateReelle = (/** @type {string} */ d) => { const t = Date.parse(`${d}T00:00:00Z`); return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === d; };

/**
 * Lignes d'échéance d'un tableau, contrôlées une à une ; une ligne qui commence comme une échéance sans se lire rend le tableau
 * entier illisible (jamais sautée).
 * ca : « ECHEANCE jj/mm/aaaa taux montant capital intérêts … restant » (montant = capital + intérêts ; la baisse du restant au-delà
 *   du capital rembourse des intérêts différés, au plus ceux dus et au plus les intérêts de la ligne) ; « ECHEANCE DIFFEREE
 *   jj/mm/aaaa taux différé restant » (restant = précédent + différé) ; une ligne à un seul montant (capital OU intérêts) est
 *   tranchée par l'enchaînement du restant : une seule lecture possible, sinon illisible ; « PAUSE » = information.
 * lcl : « ECH jj/mm/aaaa amortissement intérêts assurance frais échéance restant différés total » (échéance = somme des 4 premiers,
 *   total = restant + différés, restant = précédent − amortissement).
 * lcl-num : « NNN jj/mm/aaaa amortissement intérêts assurance frais échéance restant » (sans différés ; 1re ligne enchaînée au
 *   montant débloqué imprimé en tête).
 * @param {string} texte @param {string} lecteur
 * @returns {{ ok: true, lignes: Ligne[], debloque: number|null } | { ok: false, raison: string }}
 */
export function lireEcheances(texte, lecteur) {
  if (!['ca', 'lcl', 'lcl-num'].includes(lecteur)) return { ok: false, raison: 'mise en page de tableau inconnue' };
  /** @type {Ligne[]} */ const lignes = [];
  const debloque = lecteur === 'lcl-num' ? montantDebloque(texte) : null;
  let dus = 0; // ca : intérêts différés dus (somme des différés moins les remboursements)
  const ko = (/** @type {string} */ d, /** @type {string} */ r) => ({ ok: /** @type {false} */ (false), raison: `échéance du ${d} : ${r} : tableau illisible` });
  for (const l of String(texte || '').split('\n')) {
    const prec = lignes.length ? lignes[lignes.length - 1].crd : lecteur === 'lcl-num' ? debloque : null;
    if (lecteur === 'ca') {
      const m = /^\s*ECHEANCE( DIFFEREE)?\s+(\d\d)\/(\d\d)\/(\d{4})\s/.exec(l);
      if (!m) { if (/^\s*ECH/.test(l) && /\d\d\/\d\d\/\d{4}/.test(l)) return { ok: false, raison: 'ligne d’échéance non reconnue : tableau illisible' }; continue; }
      const d = iso(m, 2), n = colonnes(l).slice(2).filter((x) => NB.test(x)).map(cent);
      if (!dateReelle(d)) return ko(d, 'date impossible');
      const crd = n[n.length - 1], mil = n.slice(0, -1);
      if (m[1]) {
        if (mil.length !== 1) return ko(d, 'échéance différée sans un seul montant');
        if (prec !== null && crd !== prec + mil[0]) return ko(d, 'restant ≠ précédent + différé');
        dus += mil[0]; lignes.push({ date: d, capital: 0, interets: 0, differes: dus, crd }); continue;
      }
      /** @type {Array<[number, number]>} */ let lectures;
      if (mil.length === 3) { if (mil[0] !== mil[1] + mil[2]) return ko(d, 'montant ≠ capital + intérêts'); lectures = [[mil[1], mil[2]]]; }
      else if (mil.length === 2 && mil[0] === mil[1]) lectures = [[mil[0], 0], [0, mil[0]]];
      else return ko(d, 'colonnes non reconnues');
      // remboursement de différés = baisse du restant − capital ; sans ligne précédente : aucun différé dû, restant non contrôlé
      const ok = lectures.map(([k, i]) => ({ k, i, r: prec === null ? 0 : prec - crd - k })).filter((x) => x.r >= 0 && x.r <= dus && x.r <= x.i);
      if (ok.length !== 1) return ko(d, ok.length ? 'capital ou intérêts : lecture ambiguë' : 'restant non enchaîné à l’échéance d’avant');
      dus -= ok[0].r; lignes.push({ date: d, capital: ok[0].k, interets: ok[0].i, differes: dus, crd }); continue;
    }
    const m = lecteur === 'lcl' ? /^\s*ECH\s+(\d\d)\/(\d\d)\/(\d{4})\s/.exec(l) : DEBUT_NUM.exec(l);
    if (!m) continue;
    const d = iso(m, lecteur === 'lcl' ? 1 : 2), c = colonnes(l.slice(m[0].length));
    if (!dateReelle(d)) return ko(d, 'date impossible');
    if (c.length !== (lecteur === 'lcl' ? 8 : 6) || !c.every((x) => NB.test(x))) return ko(d, 'montants illisibles (colonnes non séparées)');
    const v = c.map(cent);
    if (v[4] !== v[0] + v[1] + v[2] + v[3]) return ko(d, 'échéance ≠ amortissement + intérêts + assurance + frais');
    const differes = lecteur === 'lcl' ? v[6] : 0;
    if (lecteur === 'lcl' && v[7] !== v[5] + v[6]) return ko(d, 'total ≠ restant + intérêts différés');
    if (prec !== null && v[5] !== prec - v[0]) return ko(d, lignes.length ? 'restant ≠ précédent − amortissement' : 'premier restant ≠ montant débloqué − amortissement');
    if (prec === null && lecteur === 'lcl-num') return ko(d, 'montant débloqué non lu en tête du tableau');
    lignes.push({ date: d, capital: v[0], interets: v[1], differes, crd: v[5] });
  }
  if (!lignes.length) return { ok: false, raison: 'aucune échéance lue sur le tableau' };
  for (let i = 1; i < lignes.length; i++) if (lignes[i].date < lignes[i - 1].date) return { ok: false, raison: 'échéances lues hors de l’ordre des dates' };
  return { ok: true, lignes, debloque };
}

/**
 * Intérêts et capital de l'exercice sur un tableau, dans sa période (tableau remplacé en cours d'année : { du?, au? }).
 * Si la période va jusqu'au 31/12, le tableau doit continuer après (ou le prêt être soldé), sinon il peut s'arrêter avant.
 * @param {string} texte @param {string} lecteur @param {number} an @param {{ du?: string, au?: string }} [periode]
 */
export function interetsTableau(texte, lecteur, an, periode = {}) {
  const r = lireEcheances(texte, lecteur);
  if (!r.ok) return r;
  const debut = [`${an}-01-01`, periode.du || ''].sort()[1], fin = [`${an}-12-31`, periode.au || `${an}-12-31`].sort()[0];
  const idx = r.lignes.map((x, i) => (x.date >= debut && x.date <= fin ? i : -1)).filter((i) => i >= 0);
  if (!idx.length) return { ok: false, raison: `aucune échéance du ${debut} au ${fin} sur le tableau` };
  const der = r.lignes[idx[idx.length - 1]];
  if (fin === `${an}-12-31` && !r.lignes.some((x) => x.date > fin) && der.crd !== 0) return { ok: false, raison: 'tableau arrêté avant la fin de l’exercice (aucune échéance après le 31/12)' };
  const avant = idx[0] > 0 ? r.lignes[idx[0] - 1].differes : 0;
  const sel = idx.map((i) => r.lignes[i]);
  return { ok: true, interets: sel.reduce((t, x) => t + x.interets, 0) + der.differes - avant, capital: sel.reduce((t, x) => t + x.capital, 0), nb: sel.length, du: debut, au: fin };
}

const mots = (/** @type {string} */ s) => new Set(String(s || '').toUpperCase().split(/\s+/).filter((x) => x.length >= 3));
/**
 * Attribue chaque écriture 661 du FEC à un prêt : (1) un seul prêt (comptes 164 de config/classement.json › prets) dans la même
 * écriture (journal + numéro) ; (2) plusieurs : un mot du libellé 661 présent dans les libellés 164 d'un seul de ces prêts (et
 * d'aucun autre) ; (3) aucun : motif libelleFec écrit dans la config du prêt (prêt hors bilan). Sinon non attribuée (jamais devinée).
 * @param {any[]} fec lignes { cle, journal, ecriture, compte, libelle } @param {any[]} prets
 */
export function attribuerInterets(fec, prets) {
  /** @type {Map<string, any[]>} */ const parEcriture = new Map();
  for (const l of fec) if (l.ecriture != null && l.ecriture !== '') { const k = `${l.journal}|${l.ecriture}`; parEcriture.set(k, [...(parEcriture.get(k) || []), l]); }
  /** @type {Map<string, string>} */ const parCle = new Map();
  /** @type {string[]} */ const nonAttribuees = [];
  for (const l of fec.filter((x) => /^661/.test(String(x.compte)))) {
    const autres = l.ecriture != null && l.ecriture !== '' ? parEcriture.get(`${l.journal}|${l.ecriture}`) || [] : [];
    const de = (/** @type {any} */ p) => autres.filter((x) => (p.comptes || []).includes(x.compte));
    const cand = prets.filter((p) => de(p).length);
    /** @type {string[]} */ let ids = [];
    if (cand.length === 1) ids = [cand[0].id];
    else if (cand.length > 1) {
      const m164 = cand.map((p) => ({ id: p.id, m: new Set(de(p).flatMap((x) => [...mots(x.libelle)])) }));
      ids = [...new Set([...mots(l.libelle)].map((w) => m164.filter((x) => x.m.has(w))).filter((x) => x.length === 1).map((x) => x[0].id))];
    } else ids = prets.filter((p) => typeof p.libelleFec === 'string' && p.libelleFec && new RegExp(p.libelleFec, 'i').test(String(l.libelle || ''))).map((p) => p.id);
    if (ids.length === 1) parCle.set(l.cle, ids[0]); else nonAttribuees.push(l.cle);
  }
  return { parCle, nonAttribuees };
}

/**
 * Contrôle de la case 294 prêt par prêt. prets/tableaux/lus/quotesParts : comme controlePrets (prets-bilan.js) ; fec = lignes du FEC
 * ({ cle, journal, ecriture, date, compte, libelle, debit, credit }). Par prêt : intérêts des tableaux de l'exercice × quote-part
 * (arrondi une seule fois sur le total), écritures 661 attribuées, écart = tableau − FEC ; statut prouvee (égal au centime),
 * a-corriger (cause_interets + source écrites dans la config), a-prouver (écart sans cause, tableau non déclaré ou non rangé,
 * quote-part non prouvée), illisible (tableau non lu, changé, mal lu, périodes qui se chevauchent).
 * @param {{ an: number, prets: any[], tableaux: any[], lus: Record<string, any>, quotesParts: Record<string, any>, fec: any[] }} e
 */
export function controleInterets({ an, prets, tableaux, lus, quotesParts, fec }) {
  const lignes = (fec || []).filter((l) => l && String(l.date || '').startsWith(`${an}-`));
  const { parCle, nonAttribuees } = attribuerInterets(lignes, prets || []);
  const res = (prets || []).map((p) => {
    const miennes = lignes.filter((l) => parCle.get(l.cle) === p.id);
    const base = { pret: p.id, fec: miennes.reduce((t, l) => t + (l.debit || 0) - (l.credit || 0), 0), ecritures: miennes.map((l) => l.cle) };
    const ts = tableauxDuPret(tableaux, p.id);
    if (!ts.length) return { ...base, tableau: null, statut: 'a-prouver', cause: 'tableau d’amortissement non déclaré (config/liasses-deposees.json › prets)' };
    for (const t of ts) { const inv = entreeInvalide(t, lus, quotesParts); if (inv) return { ...base, tableau: null, ...inv }; }
    const tri = [...ts].sort((a, b) => String((a.periode || {}).du || '').localeCompare(String((b.periode || {}).du || '')));
    for (let i = 1; i < tri.length; i++) if (!(tri[i - 1].periode || {}).au || !(tri[i].periode || {}).du || tri[i - 1].periode.au >= tri[i].periode.du) return { ...base, tableau: null, statut: 'illisible', cause: 'périodes des tableaux du prêt qui se chevauchent ou sans bornes (config/liasses-deposees.json › prets › periode)' };
    let brut = 0; /** @type {any[]} */ const docs = [];
    for (const t of tri) {
      const r = interetsTableau(lus[t.pret].texte, t.lecteur, an, t.periode || {});
      if (!r.ok || r.interets === undefined) return { ...base, tableau: null, statut: 'illisible', cause: `tableau ${t.pret} : ${'raison' in r ? r.raison : 'intérêts non lus'}` };
      const taux = t.quotePart ? quotesParts[t.quotePart].taux : 1;
      brut += r.interets * taux;
      docs.push({ tableau: t.pret, du: r.du, au: r.au, interets: r.interets, capital: r.capital, echeances: r.nb, taux, sha256: lus[t.pret].sha256 || null });
    }
    const tableau = Math.round(brut), ecart = tableau - base.fec, lu = { ...base, tableau, ecart, docs };
    if (ecart === 0) return { ...lu, statut: 'prouvee', cause: 'intérêts lus sur le tableau = écritures 661 du FEC au centime' };
    const c = ts.find((t) => t.cause_interets && t.source);
    if (c) return { ...lu, statut: 'a-corriger', cause: String(c.cause_interets), source: String(c.source) };
    return { ...lu, statut: 'a-prouver', cause: 'intérêts lus sur le tableau ≠ écritures 661 du FEC, écart sans cause écrite' };
  });
  return { prets: res, non_attribuees: nonAttribuees, tableau_centimes: res.every((x) => Number.isInteger(x.tableau)) ? res.reduce((t, x) => t + (x.tableau || 0), 0) : null };
}
