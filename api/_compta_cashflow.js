// D61 (09/12/2026, demande de Franck : « est-ce que mon LMNP me fait gagner de l'argent ou m'en fait perdre ? … il manque
// le remboursement de prêt ») : ce que la location meublée rapporte VRAIMENT, mois par mois, en total et par appartement.
// Argent qui reste = loyers encaissés − dépenses payées − mensualités de prêt complètes − impôts (taxe foncière, CFE).
// Pur et testé (tests/compta-cashflow.test.js). Montants en CENTIMES entiers. Rien n'est deviné :
// - loyers, dépenses, impôts : lignes du registre (onglets Recettes et Charges, lues par calculerChiffres de api/_lmnp.js) ;
// - prêts : débits LUS sur les relevés (« Pointage bancaire.json » du robot de pointage), reliés à leur appartement par le
//   numéro du prêt écrit dans le libellé (config/lmnp.json › biens[].prets, chaque prêt cite le papier où son numéro est lu).
// - un prêt sans débit lu pour un mois = mois « incomplet » (jamais un faux 0) ; un appartement sans prêts dans les réglages
//   = « prêt à vérifier » ; le total n'est donné que si tout est lu, sinon « incomplet » avec ce qu'il faut fournir.
// - jamais deux fois : quand les mensualités viennent du relevé, les intérêts du registre (ligne 294 de la 2033-B) et,
//   si la mensualité les contient (assuranceIncluse), les assurances du prêt du registre ne sont plus comptés en dépenses.
// - impôts = lignes du registre classées « impôts et taxes » (ligne 244 : taxe foncière, CFE…), sorties des dépenses.

const p2 = (n) => String(n).padStart(2, '0');
const enCentimes = (v) => { const n = Number(v); return Number.isFinite(n) ? Math.round(n * 100) : null; };

/** Dernier mois fini de l'année an à la date aujourdhui (AAAA-MM-JJ) : 12 pour une année passée, 0 si rien n'est fini. */
export function dernierMoisClos(an, aujourdhui) {
  const a = Number(String(aujourdhui || '').slice(0, 4)), m = Number(String(aujourdhui || '').slice(5, 7));
  if (!a || !m) return 0;
  if (a > an) return 12;
  if (a < an) return 0;
  return m - 1;
}

/** Mois (1-12) d'une date du registre ou du relevé dans l'année an ; null = pas de mois (année seule) ; -1 = autre année ou illisible. */
function moisDe(date, an) {
  const s = String(date || '');
  const r = /^(\d{4})(?:-(\d{2}))?/.exec(s);
  if (!r) return -1;
  if (Number(r[1]) !== an) return -1;
  return r[2] ? Number(r[2]) : null;
}

/** Les prêts d'un appartement, lus dans les réglages : undefined = rien d'écrit (prêt à vérifier), [] = aucun prêt écrit avec sa source. */
function pretsDe(cfg) {
  if (!cfg || !Array.isArray(cfg.prets)) return undefined;
  return cfg.prets.filter((p) => p && p.numero && p.libelle instanceof RegExp && p.compte && p.source);
}

/**
 * @param {{ an: number, aujourdhui: string, biens: any[], acquisitions?: any[], pointage?: any, config?: any[], moisMax?: number }} o
 *  biens : biens de calculerChiffres (nom, lignesRecettes, lignesCharges) ; acquisitions : achats à amortir de l'année (base, bien, date) ;
 *  pointage : contenu de « Pointage bancaire.json » (null = non lu) ; config : biens de config/lmnp.json (nomCourt, quotePart, prets) ;
 *  moisMax : arrêter à ce mois (comparaison avec l'année d'avant sur les mêmes mois).
 */
export function cashflowLMNP({ an, aujourdhui, biens, acquisitions = [], pointage = null, config = [], moisMax }) {
  an = Number(an);
  const M = Math.min(dernierMoisClos(an, aujourdhui), moisMax == null ? 12 : Number(moisMax));
  const lignesBanque = pointage && Array.isArray(pointage.lignes) ? pointage.lignes : null;
  const manques = [], sources = [];
  if (!lignesBanque) manques.push(`Relevés pointés ${an} non lus (« Pointage bancaire.json ») : mensualités de prêt inconnues`);
  const vide = () => ({ loyers: 0, depenses: 0, pret: 0, impots: 0 });
  const moisTot = Array.from({ length: M }, (_, i) => ({ mois: `${an}-${p2(i + 1)}`, ...vide(), complet: true, manques: /** @type {string[]} */ ([]) }));
  const sortie = (biens || []).map((b) => {
    const cfg = (config || []).find((c) => c && (c.nomCourt === b.nom || c.nom === b.nom)) || null;
    const prets = pretsDe(cfg);
    const qp = cfg && typeof cfg.quotePart === 'number' ? cfg.quotePart : null;
    const parMois = Array.from({ length: M }, () => ({ ...vide(), complet: true, manques: /** @type {string[]} */ ([]) }));
    const finAn = vide(); // lignes datées de l'année seule : comptées seulement quand l'année entière est close
    const bm = [];
    const ajoute = (m, cle, v) => { if (m === null) finAn[cle] += v; else if (m >= 1 && m <= M) parMois[m - 1][cle] += v; };
    for (const r of b.lignesRecettes || []) {
      if (!r || !r.compte) continue;
      const m = moisDe(r.date, an);
      if (m === -1) continue; // autre année ou date illisible : déjà signalé par le registre (erreurs)
      ajoute(m, 'loyers', Number(r.montant) || 0);
    }
    const sansInterets = Array.isArray(prets) && prets.length > 0; // les mensualités du relevé contiennent les intérêts
    const sansAssurance = sansInterets && prets.some((p) => p.assuranceIncluse === true);
    const reAssur = cfg && cfg._assurancePret instanceof RegExp ? cfg._assurancePret : null;
    for (const c of b.lignesCharges || []) {
      if (!c || c.traitement !== 'Charge') continue; // À amortir : par les achats ci-dessous ; Perso, Exclu, Manquant, À venir : pas payé par la location
      const m = moisDe(c.date, an);
      if (m === -1) continue;
      const v = Number(c.deductible) || 0;
      if (c.ligne === 294 && sansInterets) continue; // intérêts : déjà dans la mensualité lue sur le relevé
      if (sansAssurance && reAssur && reAssur.test(`${c.categorie || ''} ${c.objet || ''}`)) continue; // assurance déjà dans la mensualité
      ajoute(m, c.ligne === 244 ? 'impots' : 'depenses', v);
    }
    for (const a of acquisitions || []) {
      if (!a || a.bien !== b.nom) continue;
      const m = moisDe(a.date, an);
      if (m === -1) continue;
      ajoute(m, 'depenses', Number(a.montant) || 0);
    }
    const infoPrets = [];
    if (prets === undefined) bm.push(`prêt à vérifier : aucun prêt écrit dans les réglages pour ${b.nom} (fournir le tableau d'amortissement)`);
    else for (const p of prets) {
      const lus = (lignesBanque || []).filter((l) => l && l.sens !== 'credit' && l.compte === p.compte && p.libelle.test(String(l.libelle || '')) && (moisDe(l.date, an) || 0) >= 1);
      let total = 0;
      for (let m = 1; m <= M; m++) {
        const du = lus.filter((l) => moisDe(l.date, an) === m);
        if (!du.length) { parMois[m - 1].complet = false; parMois[m - 1].manques.push(`${p.banque} n° ${p.numero} : aucune échéance lue (${an}-${p2(m)})`); continue; }
        let s = 0;
        for (const l of du) { const c = enCentimes(l.montant); if (c != null) s += Math.abs(c); }
        const part = p.quotePart === 'bien' && qp != null ? Math.round(s * qp / 100) : s;
        parMois[m - 1].pret += part; total += part;
      }
      const absents = parMois.filter((x, i) => x.manques.some((t) => t.startsWith(`${p.banque} n° ${p.numero} `)) && i < M).length;
      infoPrets.push({ banque: p.banque, numero: p.numero, source: p.source, ...(p.quotePart === 'bien' && qp != null ? { quotePart: qp } : {}), montant: total, moisLus: M - absents, moisAttendus: M });
      sources.push(`${b.nom} : prêt ${p.banque} n° ${p.numero} (${p.source})`);
    }
    if (prets !== undefined && !lignesBanque) parMois.forEach((x) => { x.complet = false; });
    const somme = vide();
    parMois.forEach((x) => { for (const k of Object.keys(somme)) somme[k] += x[k]; });
    if (M === 12) for (const k of Object.keys(somme)) somme[k] += finAn[k];
    const finAnNote = (finAn.loyers || finAn.depenses || finAn.impots) ? (M === 12 ? 'lignes datées de l’année seule comptées' : 'lignes datées de l’année seule : comptées quand l’année sera close') : null;
    const complet = prets !== undefined && parMois.every((x) => x.complet) && !!lignesBanque;
    const nonLus = parMois.map((x, i) => (x.complet ? null : `${an}-${p2(i + 1)}`)).filter(Boolean);
    if (prets !== undefined && lignesBanque && nonLus.length) bm.push(`mensualités de prêt non lues sur le relevé : ${nonLus.join(', ')}`);
    parMois.forEach((x, i) => {
      const t = moisTot[i];
      for (const k of ['loyers', 'depenses', 'pret', 'impots']) t[k] += x[k];
      if (!x.complet || prets === undefined) { t.complet = false; t.manques.push(...(prets === undefined ? [`${b.nom} : prêt à vérifier`] : x.manques.map((s) => `${b.nom} : ${s}`))); }
    });
    manques.push(...bm.map((s) => `${b.nom} : ${s}`));
    return { nom: b.nom, ...somme, reste: somme.loyers - somme.depenses - somme.pret - somme.impots, complet, prets: infoPrets, ...(prets === undefined ? { pretAVerifier: true } : {}), manques: bm, ...(finAnNote ? { note: finAnNote } : {}) };
  });
  const total = vide();
  sortie.forEach((x) => { for (const k of Object.keys(total)) total[k] += x[k]; });
  const mois = moisTot.map((t) => ({ ...t, reste: t.loyers - t.depenses - t.pret - t.impots }));
  return {
    an, dernierMoisClos: M,
    total: { ...total, reste: total.loyers - total.depenses - total.pret - total.impots, complet: M > 0 && sortie.length > 0 && sortie.every((x) => x.complet) },
    biens: sortie, mois, manques, sources
  };
}

/** Réglages des prêts pour cashflowLMNP : biens de config/lmnp.json, avec le motif « assurance du prêt » de config/lmnp.json › cashflow. */
export function configPrets(lmnp) {
  const re = lmnp && lmnp.cashflow && lmnp.cashflow.assurancePret instanceof RegExp ? lmnp.cashflow.assurancePret : null;
  return ((lmnp && lmnp.biens) || []).filter((b) => b && b.type === 'bien').map((b) => ({ ...b, _assurancePret: re }));
}
