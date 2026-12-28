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

// Lot FCI-32-4 (27/12/2026, fiche docs/lancements/LOT-FCI-32-4.json, nouveau critère de l'étape 32) : chaque case garde la valeur
// de sa part lue (lignes manquantes écrites dans « manque »), périodicité reconstituée d'après les prélèvements « 3310CA3 »
// (« a-comparer », jamais prouvée), paiements rattachés par le mois du motif, dernier trimestre lu dans le classement de l'exercice
// suivant, contrôle annuel au centime (collectée − déductible − crédit d'ouverture + crédit final = prélèvements rattachés).
export const VERSION_CA3 = 'ca3-entite-4'; // lot FCI-32-achats-2 (ca3-entite-3 : lot FCI-32-4 ; ca3-entite-2 : lot FCI-32-2)
// Lot FCI-32-achats-2 (fiche docs/lancements/LOT-FCI-32-achats-2.json, avis « pro ») : familles de l'entrée « achats » (e.achats.familles)
// reliées à une ou plusieurs factures d'achat (preuve « clé1 clé2 … », clés de faits sans doublon) : TVA imprimée de CHAQUE facture
// additionnée, chacune une fois, à la date du débit seulement si la mention « encaissements » est lue ET la nature « services » prouvée
// (nature lue sur la facture si le lecteur la donne, sinon fournisseurs[].nature = « services » avec une source doc:… en config) ;
// sinon toute la ligne dans « manque » avec la raison (CGI art. 269-2-a et c, 271-I-2). Famille 2 (preuve « clé doc ») inchangée.
import { createHash } from 'node:crypto';
const empreinte = (/** @type {string | null | undefined} */ n) => (n ? createHash('sha256').update(String(n).replace(/\s/g, '').toUpperCase()).digest('hex') : null);
export const STATUTS_CA3 = ['prouvee', 'a-comparer', 'a-prouver'];
export const CASES = ['base_ht', 'collectee', 'deductible', 'credit_reporte', 'nette_due', 'credit_a_reporter', 'paiement'];
export const RAISONS_CA3 = {
  periodicite: 'périodicité de l\'exercice non lue dans une pièce (trimestres civils pris par défaut)',
  reconstituee: 'périodicité trimestrielle reconstituée d\'après les prélèvements « 3310CA3 » (janvier, avril, juillet, octobre), jamais lue',
  periodiciteDouteuse: 'prélèvement « 3310CA3 » hors de janvier, avril, juillet, octobre, ou hors de la famille impôts : périodicité non reconstituée',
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
  partLue: 'part lue : 0, aucune pièce',
  composante: 'composante à prouver',
  calculPartiel: 'calculée sur des parts lues : composante à prouver',
  arrondi: 'règle d\'arrondi des cases de la CA3 non sourcée',
  liasse: 'à comparer : liasse non lue (2033-D cases 374 et 378 ; jeu liasse-<entité> absent)',
  vide: 'aucune ligne prouvée dans le trimestre : zéro non prouvé par une pièce',
  premier: 'fec.premierExercice absent de la config de la société',
  option: 'mention « option pour les débits » non lue sur les factures émises : exigibilité de chaque facture non contrôlée',
  rattachement: 'périodicité non lue : rattachement d\'un débit de TVA au trimestre non prouvé',
  motif: 'motif de la référence de paiement absent de la config',
  aucunPrelevement: 'aucun prélèvement « 3310CA3 » lu au mois de dépôt : trimestre en crédit ou à zéro, CA3 introuvable',
  plusieurs: 'plusieurs prélèvements de TVA au même mois de dépôt',
  suivantAbsent: 'banque de l\'exercice suivant non lue (aucun classement de l\'exercice suivant)',
  moisNonCouvert: 'mois de dépôt non couvert par les relevés lus de l\'exercice suivant (jusqu\'à la date du débit)',
  ca3NonLue: 'CA3 déposée introuvable : montant lu en banque, jamais prouvé par la seule banque',
  centimes: 'montant non entier : les montants sont en centimes entiers',
  causeHorsSuivi: 'compte hors suivi : mouvements de TVA possibles non lus',
  causeOd: 'OD « TVA sur frais » et « régul » du cabinet non lues',
  causeLigne29: 'taxes assimilées de la déclaration (ligne 29) non lues',
  causeNonDeclaree: 'facture comptée par l\'appli mais non déclarée ou déclarée un autre trimestre (CA3 introuvable)',
  causePenalite: 'pénalité ou majoration possible sous le même motif',
  achatInconnu: 'débit relié à une facture d\'achat sans TVA lue',
  achatMention: 'facture d\'achat sans mention « encaissements » lue (TVA des débits, ou mention absente) : date de déduction non prouvée',
  achatBiens: 'nature biens lue sur la facture : TVA déduite à la livraison, pas au paiement',
  achatNature: 'nature « services » du fournisseur non prouvée en config (source doc:…) : date de déduction non prouvée',
  achatDouble: 'facture d\'achat déjà comptée sur une autre ligne'
};

const rang = (/** @type {string} */ s) => STATUTS_CA3.indexOf(s);
const pire = (/** @type {string[]} */ ss) => ss.reduce((a, b) => (rang(b) > rang(a) ? b : a), 'prouvee');
/** @typedef {{ id: string, date: string, montant: number, raison: string }} Manque */
/** @typedef {{ valeur: number | null, statut: string, raisons: string[], preuves: string[], manque?: Manque[] }} Case */
const aProuver = (/** @type {string[]} */ raisons, /** @type {number | null} */ valeur = null, /** @type {Manque[]} */ manque = []) =>
  /** @type {Case} */ ({ valeur, statut: 'a-prouver', raisons: [...new Set(raisons)], preuves: [], manque });

/** trimestres civils de l'exercice */
export function trimestres(/** @type {number} */ an) {
  return [['01-01', '03-31'], ['04-01', '06-30'], ['07-01', '09-30'], ['10-01', '12-31']].map(([d, a], i) => ({ t: i + 1, du: `${an}-${d}`, au: `${an}-${a}` }));
}

/** famille d'une ligne pour les listes de config (« sans-regle » si aucune règle) */
const fam = (/** @type {any} */ l) => (l.famille === null || l.famille === undefined ? 'sans-regle' : l.famille);
const finMois = (/** @type {string} */ aaaa, /** @type {string} */ mm) => new Date(Date.UTC(Number(aaaa), Number(mm), 0)).toISOString().slice(0, 10);
const MOIS_TRIM = new Set(['01', '04', '07', '10']);

/**
 * @param {{ an: number, lignes: any[], ventes: { cle: string, ht: number | null, tva: number | null, ttc: number | null }[],
 *   factures: { cle: string, tva: number | null, avoir: boolean }[], societe: any, tvaCfg: any,
 *   horsSuivi?: { id: string, debut: string | null, fin: string | null, raison: string, source: string }[], relevesComplet: boolean,
 *   creditInitial?: Case | null, deposee?: string | null, liasse?: { collectee: number, deductible: number } | null,
 *   suivant?: { cle: string, lignes: any[], couvertJusqu: string | null } | null,
 *   achats?: { familles: number[], factures: { cle: string, tva: number | null, mention: string | null, fournisseurTva: string | null, nature?: string | null }[], fournisseurs: { tva_sha256: string, nature?: string, nature_source?: string }[] } | null }} e
 */
export function calculerCa3(e) {
  const { an, lignes, ventes, factures, societe, tvaCfg } = e;
  const premier = societe && societe.fec && Number(societe.fec.premierExercice);
  if (!premier) return { erreur: RAISONS_CA3.premier };
  if (an >= premier) return { erreur: `exercice tenu par Mon QG (fec.premierExercice) : TVA calculée par api/_compta_tva_ventes.js` };
  const suivant = e.suivant || null;
  for (const l of [...lignes, ...(suivant ? suivant.lignes : [])]) if (!Number.isInteger(l.montant)) return { erreur: `${RAISONS_CA3.centimes} (${l.id})` };
  const vivantes = lignes.filter((l) => l.statut !== 'annulee');
  const vivantesSuiv = suivant ? suivant.lignes.filter((l) => l.statut !== 'annulee') : [];
  // prélèvements « 3310CA3 » : motif complet (mois et année de dépôt) ou partiel, cherchés dans toutes les familles
  const motif = tvaCfg.motifPaiement ? new RegExp(tvaCfg.motifPaiement) : null;
  const lireDebit = (/** @type {any} */ l) => {
    const lib = String(l.libelle || ''), m = motif ? motif.exec(lib) : null;
    if (m) return { id: l.id, date: l.date, reference: m[0], mois: m[1], annee: m[2], montant: l.montant, famille: fam(l), complet: true };
    if (/3310CA3/i.test(lib)) return { id: l.id, date: l.date, reference: '3310CA3', mois: null, annee: null, montant: l.montant, famille: fam(l), complet: false };
    return null;
  };
  const tous = motif ? vivantes.map(lireDebit).filter((d) => d !== null) : [];
  const tousSuiv = motif ? vivantesSuiv.map(lireDebit).filter((d) => d !== null) : [];
  const horsFamille = [...tous, ...tousSuiv].filter((d) => /** @type {any} */ (d).famille !== 5);
  const debits = /** @type {any[]} */ (tous.filter((d) => /** @type {any} */ (d).famille === 5 && /** @type {any} */ (d).complet));
  const debitsSuiv = /** @type {any[]} */ (tousSuiv.filter((d) => /** @type {any} */ (d).famille === 5 && /** @type {any} */ (d).complet));
  const precedent0 = debits.filter((d) => d.mois === '01' && d.annee === String(an));
  // périodicité : lue en config, sinon reconstituée d'après les prélèvements de l'exercice et le premier de l'exercice suivant
  const lue = societe && societe.tva && societe.tva.periodiciteLue ? societe.tva.periodiciteLue[an] : null;
  const recon = debits.filter((d) => !precedent0.includes(d));
  const douteux = horsFamille.length > 0 || tous.some((d) => !(/** @type {any} */ (d).complet)) || recon.some((d) => !MOIS_TRIM.has(d.mois));
  const periodicite = lue && lue.valeur === 'trimestrielle' && lue.source ? { valeur: 'trimestrielle', statut: 'prouvee', raison: null, source: lue.source }
    : lue && lue.valeur === 'mensuelle' && lue.source ? { valeur: 'mensuelle', statut: 'a-prouver', raison: RAISONS_CA3.mensuelle, source: lue.source }
    : recon.length && !douteux ? { valeur: 'trimestrielle', statut: 'a-comparer', raison: RAISONS_CA3.reconstituee, source: null }
    : { valeur: null, statut: 'a-prouver', raison: recon.length || douteux ? RAISONS_CA3.periodiciteDouteuse : RAISONS_CA3.periodicite, source: null };
  const mensuelle = periodicite.valeur === 'mensuelle';
  const plafond = periodicite.statut === 'prouvee' ? 'prouvee' : 'a-comparer';
  const rPlafond = plafond === 'prouvee' ? [] : [/** @type {string} */ (periodicite.raison)];
  const plafondNette = tvaCfg && tvaCfg.arrondi && tvaCfg.arrondi.source ? plafond : 'a-comparer';
  const rNette = plafondNette === plafond ? rPlafond : [...rPlafond, RAISONS_CA3.arrondi];
  const exig = societe && societe.ventes && societe.ventes.exigibiliteSource ? societe.ventes.exigibilite : null;
  const dans = (/** @type {any} */ l, /** @type {any} */ q) => String(l.date) >= q.du && String(l.date) <= q.au;
  const collFam = new Set(tvaCfg.collectee), dedFam = new Set(tvaCfg.deductible);
  const bloqueC = new Set(tvaCfg.bloquentCollectee), bloqueD = new Set(tvaCfg.bloquentDeductible);
  /** @type {Map<string, any[]>} */ const parFacture = new Map();
  for (const l of vivantes) if (collFam.has(l.famille) && l.statut === 'reliee' && l.preuve) parFacture.set(String(l.preuve), [...(parFacture.get(String(l.preuve)) || []), l]);
  const horsSuiviSur = (/** @type {string} */ du, /** @type {string} */ au) => (e.horsSuivi || []).filter((h) => (!h.debut || h.debut <= au) && (!h.fin || h.fin >= du)).map((h) => `compte ${h.id} non couvert (${h.raison})`);
  /** @type {Set<string>} */ const attribues = new Set();
  /** paiement du trimestre q : prélèvements imprimant le mois qui suit la fin de q (dernier trimestre : exercice suivant) */
  const payer = (/** @type {any} */ q) => {
    if (!motif) return aProuver([RAISONS_CA3.motif]);
    const mm = q.t === 4 ? '01' : String(q.t * 3 + 1).padStart(2, '0'), aaaa = String(q.t === 4 ? an + 1 : an);
    const source = q.t === 4 ? debitsSuiv : debits;
    const cands = source.filter((d) => d.mois === mm && d.annee === aaaa);
    const valeur = cands.reduce((s, d) => s - d.montant, 0), preuves = cands.map((d) => d.id);
    const ap = (/** @type {string[]} */ r) => ({ ...aProuver(r, valeur), preuves });
    if (periodicite.valeur !== 'trimestrielle') return ap([periodicite.raison || RAISONS_CA3.rattachement]);
    for (const d of cands) attribues.add(d.id);
    const fin = cands.reduce((m, d) => (String(d.date) > m ? String(d.date) : m), finMois(aaaa, mm));
    /** @type {string[]} */ const r = horsSuiviSur(`${aaaa}-${mm}-01`, fin);
    if (q.t === 4 && !suivant) r.push(RAISONS_CA3.suivantAbsent);
    else if (q.t === 4 && (!suivant || !suivant.couvertJusqu || suivant.couvertJusqu < fin)) r.push(RAISONS_CA3.moisNonCouvert);
    if (cands.length > 1) r.push(RAISONS_CA3.plusieurs);
    if (r.length) return ap(r);
    return { valeur, statut: pire([plafond, 'a-comparer']), raisons: [...new Set([...rPlafond, cands.length ? RAISONS_CA3.ca3NonLue : RAISONS_CA3.aucunPrelevement])], preuves, manque: [] };
  };
  // lot FCI-32-achats-2 : factures d'achat reliées (famille de l'entrée « achats ») ; une facture comptée une fois sur l'exercice
  const achats = e.achats || { familles: [], factures: [], fournisseurs: [] };
  const achatsFam = new Set(achats.familles || []);
  /** @type {Set<string>} */ const comptees = new Set();
  const achatRefus = (/** @type {any[]} */ fs, /** @type {string[]} */ cles) => {
    if (fs.some((f) => !f || f.tva === null || f.tva === undefined)) return RAISONS_CA3.achatInconnu;
    if (cles.some((k) => comptees.has(k))) return RAISONS_CA3.achatDouble;
    if (fs.some((f) => f.mention !== 'encaissements')) return RAISONS_CA3.achatMention;
    if (fs.some((f) => f.nature && f.nature !== 'services')) return RAISONS_CA3.achatBiens;
    const prouvee = (/** @type {any} */ f) => f.nature === 'services' || (achats.fournisseurs || []).some((x) => x.tva_sha256 === empreinte(f.fournisseurTva) && x.nature === 'services' && /^doc:[0-9a-f]{64}:/.test(String(x.nature_source || '')));
    if (!fs.every(prouvee)) return RAISONS_CA3.achatNature;
    return null;
  };
  const out = [];
  /** @type {Case} */ let precedent = e.creditInitial || aProuver([RAISONS_CA3.creditT1, RAISONS_CA3.partLue], 0);
  for (const q of trimestres(an)) {
    const ici = vivantes.filter((l) => dans(l, q));
    /** @type {string[]} */ const communs = [];
    if (!e.relevesComplet) communs.push(RAISONS_CA3.releves);
    if (mensuelle) communs.push(RAISONS_CA3.mensuelle);
    communs.push(...horsSuiviSur(q.du, q.au));
    // collectée : part lue = factures reliées entières dans T ; le reste écrit dans « manque »
    /** @type {string[]} */ const rc = [...communs]; /** @type {Manque[]} */ const mc = [];
    if (!exig) rc.push(RAISONS_CA3.exigibilite); else if (exig !== 'encaissements') rc.push(RAISONS_CA3.debits);
    const manqueC = (/** @type {any} */ l, /** @type {string} */ r) => { rc.push(`${r} le ${l.date}`); mc.push({ id: l.id, date: l.date, montant: l.montant, raison: r }); };
    for (const l of ici) {
      if (collFam.has(l.famille) && l.statut !== 'reliee') manqueC(l, RAISONS_CA3.encaissement);
      else if (l.montant > 0 && bloqueC.has(fam(l))) manqueC(l, RAISONS_CA3.credit);
    }
    let ht = 0, tc = 0; /** @type {string[]} */ const pc = [];
    for (const cle of new Set(ici.filter((l) => collFam.has(l.famille) && l.statut === 'reliee' && l.preuve).map((l) => String(l.preuve)))) {
      const ls = /** @type {any[]} */ (parFacture.get(cle)), f = ventes.find((v) => v.cle === cle);
      if (!f || f.ht === null || f.tva === null || f.ttc === null) { for (const l of ls.filter((x) => dans(x, q))) manqueC(l, RAISONS_CA3.factureInconnue); continue; }
      if (!ls.every((l) => dans(l, q)) || ls.reduce((s, l) => s + l.montant, 0) !== f.ttc) { for (const l of ls.filter((x) => dans(x, q))) manqueC(l, RAISONS_CA3.partiel); continue; }
      ht += f.ht; tc += f.tva; pc.push(cle, ...ls.map((l) => l.id));
    }
    const ok = (/** @type {number} */ v, /** @type {string[]} */ p) => /** @type {Case} */ (p.length ? { valeur: v, statut: plafond, raisons: rPlafond, preuves: p, manque: [] }
      : { valeur: v, statut: pire([plafond, 'a-comparer']), raisons: [...rPlafond, RAISONS_CA3.vide], preuves: p, manque: [] });
    const okC = (/** @type {number} */ v) => { const c = ok(v, pc); return { ...c, statut: pire([c.statut, 'a-comparer']), raisons: [...c.raisons, RAISONS_CA3.option] }; };
    const collectee = rc.length ? { ...aProuver(rc, tc, mc), preuves: pc } : okC(tc), base_ht = rc.length ? { ...aProuver(rc, ht, mc), preuves: pc } : okC(ht);
    // déductible : part lue = TVA imprimée des frais reliés ; débits bloquants écrits dans « manque »
    /** @type {string[]} */ const rd = [...communs]; /** @type {Manque[]} */ const md = [];
    const manqueD = (/** @type {any} */ l, /** @type {string} */ r) => { rd.push(`${r} le ${l.date}`); md.push({ id: l.id, date: l.date, montant: l.montant, raison: r }); };
    let td = 0; /** @type {string[]} */ const pd = [];
    for (const l of ici) {
      if (dedFam.has(l.famille) && achatsFam.has(l.famille)) {
        if (l.statut !== 'reliee' || !l.preuve) { manqueD(l, RAISONS_CA3.debit); continue; }
        const cles = [...new Set(String(l.preuve).split(' ').filter(Boolean))];
        const fs = cles.map((k) => achats.factures.find((x) => x.cle === k));
        const r = achatRefus(fs, cles);
        if (r) { manqueD(l, r); continue; }
        for (const k of cles) comptees.add(k);
        td += Math.sign(-l.montant) * fs.reduce((t, f) => t + Math.abs(Number(/** @type {any} */ (f).tva)), 0); pd.push(...cles, l.id);
      } else if (dedFam.has(l.famille)) {
        if (l.statut !== 'reliee' || !l.preuve) { manqueD(l, RAISONS_CA3.debit); continue; }
        const f = factures.find((x) => x.cle === String(l.preuve).split(' ')[0]);
        if (!f || f.tva === null || f.tva === undefined) { manqueD(l, RAISONS_CA3.fraisInconnus); continue; }
        td += Math.sign(-l.montant) * Math.abs(f.tva); pd.push(f.cle, l.id);
      } else if (bloqueD.has(fam(l)) && (l.montant < 0 || fam(l) === 'sans-regle')) manqueD(l, RAISONS_CA3.debit);
    }
    if (tvaCfg.odCabinet) rd.push(String(tvaCfg.odCabinet));
    const deductible = rd.length ? { ...aProuver(rd, td, md), preuves: pd } : ok(td, pd);
    // crédit reporté, nette due, crédit à reporter : même calcul sur les parts lues, « a-prouver » si une composante l'est
    const credit_reporte = precedent;
    const comp = [collectee, deductible, credit_reporte];
    const d = /** @type {number} */ (collectee.valeur) - /** @type {number} */ (deductible.valeur) - Number(credit_reporte.valeur || 0);
    const rOd = tvaCfg.odCabinet ? [String(tvaCfg.odCabinet)] : [];
    let nette_due, credit_a_reporter;
    if (comp.some((c) => c.statut === 'a-prouver')) {
      nette_due = aProuver([RAISONS_CA3.calculPartiel, ...rOd], d > 0 ? d : 0);
      credit_a_reporter = aProuver([RAISONS_CA3.calculPartiel, ...rOd], d < 0 ? -d : 0);
    } else {
      const s = pire([...comp.map((c) => c.statut), plafondNette]), r = [...new Set([...comp.flatMap((c) => c.raisons), ...rNette])];
      nette_due = { valeur: d > 0 ? d : 0, statut: s, raisons: r, preuves: [], manque: [] };
      credit_a_reporter = { valeur: d < 0 ? -d : 0, statut: s, raisons: r, preuves: [], manque: [] };
    }
    precedent = { ...credit_a_reporter, preuves: [], manque: [] };
    const paiement = payer(q);
    const cases = { base_ht, collectee, deductible, credit_reporte, nette_due, credit_a_reporter, paiement };
    const ap = CASES.filter((c) => /** @type {any} */ (cases)[c].statut === 'a-prouver');
    out.push({ t: q.t, du: q.du, au: q.au, deposee: e.deposee || null, statut: ap.length ? 'a-prouver' : 'a-comparer : CA3 introuvable', a_prouver: ap,
      ecart_paiement: paiement.valeur === null ? null : paiement.valeur - /** @type {number} */ (nette_due.valeur), cases });
  }
  const total = (/** @type {'collectee' | 'deductible'} */ c) => {
    const cs = out.map((q) => q.cases[c]);
    const comparaison = e.liasse ? `liasse : ${e.liasse[c]}` : RAISONS_CA3.liasse;
    const valeur = cs.reduce((s, x) => s + Number(x.valeur || 0), 0);
    if (cs.some((x) => x.statut === 'a-prouver')) return { ...aProuver([RAISONS_CA3.composante, ...(c === 'deductible' && tvaCfg.odCabinet ? [String(tvaCfg.odCabinet)] : [])], valeur), comparaison };
    return { valeur, statut: pire(cs.map((x) => x.statut)), raisons: [...new Set(cs.flatMap((x) => x.raisons))], preuves: [], comparaison };
  };
  const totaux = { collectee: total('collectee'), deductible: total('deductible') };
  /** @type {Record<string, number>} */ const compteurs = Object.fromEntries(STATUTS_CA3.map((s) => [s, 0]));
  for (const q of out) for (const c of CASES) compteurs[/** @type {any} */ (q.cases)[c].statut]++;
  const cle = (/** @type {any} */ x) => ({ id: x.id, date: x.date, reference: x.reference, montant: x.montant });
  const debits_3310ca3_non_attribues = [...tous, ...tousSuiv].filter((x) => !attribues.has(/** @type {any} */ (x).id) && !precedent0.includes(x) && /** @type {any} */ (x).famille === 5)
    .filter((x) => tous.includes(x) || /** @type {any} */ (x).mois === null).map(cle);
  // contrôle annuel (critère de l'étape 32, 27/12/2026)
  const ouverture = out[0].cases.credit_reporte, final = out[3].cases.credit_a_reporter, paiements = out.map((q) => q.cases.paiement);
  const entrees = [...out.map((q) => q.cases.collectee), ...out.map((q) => q.cases.deductible), ouverture, final, ...paiements];
  const lisible = entrees.every((x) => x.valeur !== null);
  const gauche = lisible ? totaux.collectee.valeur - totaux.deductible.valeur - Number(ouverture.valeur) + Number(final.valeur) : null;
  const droite = lisible ? paiements.reduce((s, x) => s + Number(x.valeur), 0) : null;
  const ecart = lisible ? /** @type {number} */ (gauche) - /** @type {number} */ (droite) : null;
  /** @type {string[]} */ const rCtl = [];
  if (periodicite.statut === 'a-prouver') rCtl.push(/** @type {string} */ (periodicite.raison));
  if (horsFamille.length) rCtl.push(RAISONS_CA3.periodiciteDouteuse);
  const sCtl = !lisible || ecart !== 0 || horsFamille.length ? 'a-prouver' : pire([...entrees.map((x) => x.statut), periodicite.statut]);
  const possibles = [...((e.horsSuivi || []).length ? [RAISONS_CA3.causeHorsSuivi] : []), ...(tvaCfg.odCabinet ? [RAISONS_CA3.causeOd] : []),
    RAISONS_CA3.causeLigne29, RAISONS_CA3.causeNonDeclaree, RAISONS_CA3.causePenalite];
  const controle_annuel = { regle: 'collectée − déductible − crédit reporté d\'ouverture + crédit à reporter final = somme des prélèvements « 3310CA3 » rattachés à l\'exercice',
    gauche, droite, ecart, statut: sCtl, raisons: [...new Set([...rCtl, ...entrees.filter((x) => x.statut === 'a-prouver').flatMap((x) => x.raisons)])],
    causes: { lignes: out.flatMap((q) => [...(q.cases.collectee.manque || []), ...(q.cases.deductible.manque || [])]), non_attribues: debits_3310ca3_non_attribues, possibles } };
  return { version: VERSION_CA3, an, periodicite, exigibilite: exig, trimestres: out, debits_3310ca3_non_attribues,
    paiements_exercice_precedent: precedent0.map(cle), hors_famille_impots: horsFamille.map(cle), paiement_suivant_cle: suivant ? suivant.cle : null,
    totaux, controle_annuel, compteurs };
}
