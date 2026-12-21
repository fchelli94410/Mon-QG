// Lot FCI-32-1 (21/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-32-1.md v1 relu « pro », feuille de route action 32) :
// cases de TVA par trimestre d'un exercice ANTÉRIEUR à fec.premierExercice (les exercices tenus par Mon QG ont leur TVA dans
// api/_compta_tva_ventes.js : jamais deux calculs du même exercice). Sources = jeu « classement-<entité> » (lignes et preuves),
// factures émises lues (HT, TVA imprimés) et relevés de factures de frais bancaires lus (TVA imprimée). Aucun document relu.
// Règles (sources écrites en config) :
//   - collectée (CGI art. 269-2-c, exigibilité lue à config/<entité>.json › ventes.exigibilite) : « encaissements » seulement ;
//     facture comptée dans T si TOUTES ses lignes reliées sont datées dans T et que leur somme = TTC imprimé ; sinon à prouver ;
//   - déductible (CGI art. 271 et 269-2) : services (frais bancaires) à la date du débit, TVA imprimée sur la facture ; avoir en négatif ;
//   - aucun zéro prouvé par absence : relevés incomplets, compte hors suivi actif dans T, ou ligne bloquante (config › tva) = à prouver ;
//   - statut maximum « a-comparer » sans périodicité lue pour l'exercice (config › tva.periodiciteLue) ; nette due et crédit :
//     « a-comparer » au plus tant que la règle d'arrondi n'est pas sourcée (lot 32-2).
// Fonction pure, aucune lecture réseau.

export const VERSION_CA3 = 'ca3-entite-2'; // lot FCI-32-2 : 7e case « paiement », débits 3310CA3 non attribués, OD du cabinet
export const STATUTS_CA3 = ['prouvee', 'a-comparer', 'a-prouver'];
export const CASES = ['base_ht', 'collectee', 'deductible', 'credit_reporte', 'nette_due', 'credit_a_reporter', 'paiement'];
export const RAISONS_CA3 = {
  periodicite: 'périodicité de l\'exercice non lue dans une pièce (trimestres civils pris par défaut)',
  mensuelle: 'périodicité mensuelle : non traitée',
  exigibilite: 'exigibilité de la TVA collectée non écrite en config avec sa source',
  debits: 'option pour les débits : non traitée',
  releves: 'relevés de l\'exercice incomplets',
  partiel: 'facture encaissée en partie ou sur plusieurs trimestres (prorata non imprimé)',
  factureInconnue: 'encaissement relié à une facture sans HT ou TVA lus',
  encaissement: 'encaissement non relié à une facture',
  credit: 'crédit de nature non prouvée',
  fraisInconnus: 'frais bancaires reliés à une facture sans TVA lue',
  debit: 'débit sans facture reliée (TVA non lue)',
  creditT1: 'crédit du dernier trimestre de l\'exercice précédent non lu (CA3 introuvable)',
  composante: 'composante à prouver',
  arrondi: 'règle d\'arrondi des cases de la CA3 non sourcée',
  liasse: 'à comparer : liasse non lue (2033-D cases 374 et 378 ; jeu liasse-<entité> absent)',
  vide: 'aucune ligne prouvée dans le trimestre : zéro non prouvé par une pièce',
  premier: 'fec.premierExercice absent de la config de la société',
  option: 'mention « option pour les débits » non lue sur les factures émises : exigibilité de chaque facture non contrôlée',
  rattachement: 'périodicité non lue : rattachement d\'un débit de TVA au trimestre non prouvé',
  motif: 'motif de la référence de paiement absent de la config',
  netteAProuver: 'nette due à prouver',
  enCredit: 'trimestre en crédit : à comparer au grand livre (non lu, action 78a)',
  nulle: 'nette due nulle : aucun débit attendu, à comparer au grand livre (non lu, action 78a)',
  horsExercice: 'débit de TVA déposé le mois suivant la fin de l\'exercice : relevé hors de l\'exercice',
  aucunPaiement: 'aucun débit de TVA imprimant la référence du mois de dépôt',
  plusieurs: 'plusieurs débits de TVA imprimant la référence du mois de dépôt',
  montantPaye: 'montant payé différent de la nette due',
  ca3NonLue: 'CA3 déposée non lue : montant payé comparé à la nette due recalculée, jamais prouvé par la seule banque'
};

const rang = (/** @type {string} */ s) => STATUTS_CA3.indexOf(s);
const pire = (/** @type {string[]} */ ss) => ss.reduce((a, b) => (rang(b) > rang(a) ? b : a), 'prouvee');
/** @typedef {{ valeur: number | null, statut: string, raisons: string[], preuves: string[] }} Case */
const aProuver = (/** @type {string[]} */ raisons) => /** @type {Case} */ ({ valeur: null, statut: 'a-prouver', raisons: [...new Set(raisons)], preuves: [] });

/** trimestres civils de l'exercice */
export function trimestres(/** @type {number} */ an) {
  return [['01-01', '03-31'], ['04-01', '06-30'], ['07-01', '09-30'], ['10-01', '12-31']].map(([d, a], i) => ({ t: i + 1, du: `${an}-${d}`, au: `${an}-${a}` }));
}

/** famille d'une ligne pour les listes de config (« sans-regle » si aucune règle) */
const fam = (/** @type {any} */ l) => (l.famille === null || l.famille === undefined ? 'sans-regle' : l.famille);

/**
 * @param {{ an: number, lignes: any[], ventes: { cle: string, ht: number | null, tva: number | null, ttc: number | null }[],
 *   factures: { cle: string, tva: number | null, avoir: boolean }[], societe: any, tvaCfg: any,
 *   horsSuivi?: { id: string, debut: string | null, fin: string | null, raison: string, source: string }[], relevesComplet: boolean,
 *   creditInitial?: Case | null, deposee?: string | null, liasse?: { collectee: number, deductible: number } | null }} e
 */
export function calculerCa3(e) {
  const { an, lignes, ventes, factures, societe, tvaCfg } = e;
  const premier = societe && societe.fec && Number(societe.fec.premierExercice);
  if (!premier) return { erreur: RAISONS_CA3.premier };
  if (an >= premier) return { erreur: `exercice tenu par Mon QG (fec.premierExercice) : TVA calculée par api/_compta_tva_ventes.js` };
  const lue = societe && societe.tva && societe.tva.periodiciteLue ? societe.tva.periodiciteLue[an] : null;
  const periodicite = lue && lue.valeur === 'trimestrielle' && lue.source ? { valeur: 'trimestrielle', statut: 'prouvee', raison: null, source: lue.source }
    : lue && lue.valeur === 'mensuelle' && lue.source ? { valeur: 'mensuelle', statut: 'a-prouver', raison: RAISONS_CA3.mensuelle, source: lue.source }
    : { valeur: null, statut: 'a-prouver', raison: RAISONS_CA3.periodicite, source: null };
  const mensuelle = periodicite.valeur === 'mensuelle';
  const plafond = periodicite.statut === 'prouvee' ? 'prouvee' : 'a-comparer';
  const rPlafond = plafond === 'prouvee' ? [] : [RAISONS_CA3.periodicite];
  const plafondNette = tvaCfg && tvaCfg.arrondi && tvaCfg.arrondi.source ? plafond : 'a-comparer';
  const rNette = plafondNette === plafond ? rPlafond : [...rPlafond, RAISONS_CA3.arrondi];
  const exig = societe && societe.ventes && societe.ventes.exigibiliteSource ? societe.ventes.exigibilite : null;
  const dans = (/** @type {any} */ l, /** @type {any} */ q) => String(l.date) >= q.du && String(l.date) <= q.au;
  const vivantes = lignes.filter((l) => l.statut !== 'annulee');
  const collFam = new Set(tvaCfg.collectee), dedFam = new Set(tvaCfg.deductible);
  const bloqueC = new Set(tvaCfg.bloquentCollectee), bloqueD = new Set(tvaCfg.bloquentDeductible);
  // lignes reliées de chaque facture émise sur l'exercice (pour « toutes dans T » et « somme = TTC »)
  /** @type {Map<string, any[]>} */ const parFacture = new Map();
  for (const l of vivantes) if (collFam.has(l.famille) && l.statut === 'reliee' && l.preuve) parFacture.set(String(l.preuve), [...(parFacture.get(String(l.preuve)) || []), l]);
  // lot FCI-32-2 : débits de TVA lus (famille 5, référence imprimée « TVA1-MMAAAA-… », motif en config), non annulés
  const motif = tvaCfg.motifPaiement ? new RegExp(tvaCfg.motifPaiement) : null;
  const debits = motif ? vivantes.filter((l) => l.famille === 5 && l.montant < 0 && motif.test(String(l.libelle || ''))).map((l) => {
    const m = /** @type {RegExpExecArray} */ (motif.exec(String(l.libelle)));
    return { id: l.id, date: l.date, reference: m[0], mois: m[1], annee: m[2], montant: l.montant };
  }) : [];
  /** @type {Set<string>} */ const attribues = new Set();
  /** rattachement au trimestre q : mois de dépôt imprimé = mois suivant la fin de q (forme de la CA3 T1 2024, config › tva.periodiciteLue) */
  const payer = (/** @type {any} */ q, /** @type {Case} */ nette, /** @type {Case} */ credit) => {
    if (!motif) return aProuver([RAISONS_CA3.motif]);
    if (periodicite.valeur !== 'trimestrielle') return aProuver([RAISONS_CA3.rattachement]);
    if (q.t === 4) return aProuver([RAISONS_CA3.horsExercice]);
    const mm = String(q.t * 3 + 1).padStart(2, '0');
    const cands = debits.filter((d) => d.mois === mm && d.annee === String(an));
    for (const d of cands) attribues.add(d.id);
    // relecture 1 du lot : un débit rattaché garde sa clé dans les preuves de la case, même « à prouver » (jamais perdu du jeu)
    const ap = (/** @type {string} */ r) => ({ ...aProuver([r]), preuves: cands.map((d) => d.id) });
    if (nette.statut === 'a-prouver') return ap(RAISONS_CA3.netteAProuver);
    if (nette.valeur === 0 && !cands.length) return ap(credit.valeur ? RAISONS_CA3.enCredit : RAISONS_CA3.nulle);
    if (!cands.length) return ap(RAISONS_CA3.aucunPaiement);
    if (cands.length > 1) return ap(RAISONS_CA3.plusieurs);
    const paye = -cands[0].montant;
    if (paye !== nette.valeur) return ap(`${RAISONS_CA3.montantPaye} (${RAISONS_CA3.arrondi})`);
    return { valeur: paye, statut: pire([nette.statut, plafondNette, 'a-comparer']), raisons: [...new Set([...nette.raisons, ...rNette, RAISONS_CA3.ca3NonLue])], preuves: [cands[0].id] };
  };
  const out = [];
  /** @type {Case | null} */ let precedent = e.creditInitial || null;
  for (const q of trimestres(an)) {
    const ici = vivantes.filter((l) => dans(l, q));
    /** @type {string[]} */ const communs = [];
    if (!e.relevesComplet) communs.push(RAISONS_CA3.releves);
    if (mensuelle) communs.push(RAISONS_CA3.mensuelle);
    for (const h of e.horsSuivi || []) if ((!h.debut || h.debut <= q.au) && (!h.fin || h.fin >= q.du)) communs.push(`compte ${h.id} non couvert (${h.raison})`);
    // collectée
    /** @type {string[]} */ const rc = [...communs];
    if (!exig) rc.push(RAISONS_CA3.exigibilite); else if (exig !== 'encaissements') rc.push(RAISONS_CA3.debits);
    for (const l of ici) {
      if (collFam.has(l.famille) && l.statut !== 'reliee') rc.push(`${RAISONS_CA3.encaissement} le ${l.date}`);
      else if (l.montant > 0 && bloqueC.has(fam(l))) rc.push(`${RAISONS_CA3.credit} le ${l.date}`);
    }
    let ht = 0, tc = 0; /** @type {string[]} */ const pc = [];
    for (const cle of new Set(ici.filter((l) => collFam.has(l.famille) && l.statut === 'reliee' && l.preuve).map((l) => String(l.preuve)))) {
      const ls = /** @type {any[]} */ (parFacture.get(cle)), f = ventes.find((v) => v.cle === cle);
      if (!f || f.ht === null || f.tva === null || f.ttc === null) { rc.push(RAISONS_CA3.factureInconnue); continue; }
      if (!ls.every((l) => dans(l, q)) || ls.reduce((s, l) => s + l.montant, 0) !== f.ttc) { rc.push(RAISONS_CA3.partiel); continue; }
      ht += f.ht; tc += f.tva; pc.push(cle, ...ls.map((l) => l.id));
    }
    const ok = (/** @type {number} */ v, /** @type {string[]} */ p) => /** @type {Case} */ (p.length ? { valeur: v, statut: plafond, raisons: rPlafond, preuves: p }
      : { valeur: v, statut: pire([plafond, 'a-comparer']), raisons: [...rPlafond, RAISONS_CA3.vide], preuves: p });
    // lot FCI-32-1a (relecture 2) : la mention d'option pour les débits n'est pas encore lue sur les factures (lot 32-1b) :
    // collectée et base HT au plus « a-comparer », raison écrite
    const okC = (/** @type {number} */ v) => { const c = ok(v, pc); return { ...c, statut: pire([c.statut, 'a-comparer']), raisons: [...c.raisons, RAISONS_CA3.option] }; };
    const collectee = rc.length ? aProuver(rc) : okC(tc), base_ht = rc.length ? aProuver(rc) : okC(ht);
    // déductible
    /** @type {string[]} */ const rd = [...communs];
    let td = 0; /** @type {string[]} */ const pd = [];
    for (const l of ici) {
      if (dedFam.has(l.famille)) {
        if (l.statut !== 'reliee' || !l.preuve) { rd.push(`${RAISONS_CA3.debit} le ${l.date}`); continue; }
        const f = factures.find((x) => x.cle === String(l.preuve).split(' ')[0]);
        if (!f || f.tva === null || f.tva === undefined) { rd.push(RAISONS_CA3.fraisInconnus); continue; }
        td += Math.sign(-l.montant) * Math.abs(f.tva); pd.push(f.cle, l.id);
      } else if (bloqueD.has(fam(l)) && (l.montant < 0 || fam(l) === 'sans-regle')) rd.push(`${RAISONS_CA3.debit} le ${l.date}`);
    }
    if (tvaCfg.odCabinet) rd.push(String(tvaCfg.odCabinet)); // lot FCI-32-2 : OD « TVA sur frais » / « régul » non lues : déductible jamais complète
    const deductible = rd.length ? aProuver(rd) : ok(td, pd);
    // crédit reporté, nette due, crédit à reporter
    const credit_reporte = q.t === 1 ? (precedent || aProuver([RAISONS_CA3.creditT1])) : /** @type {Case} */ (precedent);
    const comp = [collectee, deductible, credit_reporte];
    let nette_due, credit_a_reporter;
    const rOd = tvaCfg.odCabinet ? [String(tvaCfg.odCabinet)] : [];
    if (comp.some((c) => c.statut === 'a-prouver')) { nette_due = aProuver([RAISONS_CA3.composante, ...rOd]); credit_a_reporter = aProuver([RAISONS_CA3.composante, ...rOd]); } else {
      const d = /** @type {number} */ (collectee.valeur) - /** @type {number} */ (deductible.valeur) - /** @type {number} */ (credit_reporte.valeur);
      const s = pire([...comp.map((c) => c.statut), plafondNette]), r = [...new Set([...comp.flatMap((c) => c.raisons), ...rNette])];
      nette_due = { valeur: d > 0 ? d : 0, statut: s, raisons: r, preuves: [] };
      credit_a_reporter = { valeur: d < 0 ? -d : 0, statut: s, raisons: r, preuves: [] };
    }
    precedent = { ...credit_a_reporter, preuves: [] };
    const paiement = payer(q, /** @type {Case} */ (nette_due), /** @type {Case} */ (credit_a_reporter));
    out.push({ t: q.t, du: q.du, au: q.au, deposee: e.deposee || null, cases: { base_ht, collectee, deductible, credit_reporte, nette_due, credit_a_reporter, paiement } });
  }
  const total = (/** @type {'collectee' | 'deductible'} */ c) => {
    const cs = out.map((q) => q.cases[c]);
    const comparaison = e.liasse ? `liasse : ${e.liasse[c]}` : RAISONS_CA3.liasse;
    if (cs.some((x) => x.statut === 'a-prouver')) return { ...aProuver([RAISONS_CA3.composante, ...(c === 'deductible' && tvaCfg.odCabinet ? [String(tvaCfg.odCabinet)] : [])]), comparaison };
    return { valeur: cs.reduce((s, x) => s + /** @type {number} */ (x.valeur), 0), statut: pire(cs.map((x) => x.statut)), raisons: [...new Set(cs.flatMap((x) => x.raisons))], preuves: [], comparaison };
  };
  /** @type {Record<string, number>} */ const compteurs = Object.fromEntries(STATUTS_CA3.map((s) => [s, 0]));
  for (const q of out) for (const c of CASES) compteurs[/** @type {any} */ (q.cases)[c].statut]++;
  const debits_3310ca3_non_attribues = debits.filter((d) => !attribues.has(d.id)).map(({ id, date, reference, montant }) => ({ id, date, reference, montant }));
  return { version: VERSION_CA3, an, periodicite, exigibilite: exig, trimestres: out, debits_3310ca3_non_attribues, totaux: { collectee: total('collectee'), deductible: total('deductible') }, compteurs };
}
