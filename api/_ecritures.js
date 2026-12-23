// Faille A01 (FCI) et A03 (Chelsy) : l'outil passe lui-même les écritures en partie double, sans cabinet.
// Chaîne : bilan de clôture de l'an dernier → à-nouveaux avant répartition → affectation (décision d'AG, écriture OD du 01/01, lot A51m) → écritures de l'année
// → FEC conforme (genererFEC) → relu par parseFEC → liasse (liasseIS). Tout en centimes entiers.
// Jamais de valeur inventée : un compte illisible, un montant illisible ou une écriture déséquilibrée = erreur signalée.
import { genererFEC, parseFEC } from './_fec.js';
import { FISCALITE, chiffresSociete } from './_config.js';
import { valeurFiscale } from './_fiscalite.js';
import { moduleSociete } from './_societes_modules.js';
import { ventilerTVA, ecrituresVentes } from './_compta_tva_ventes.js';
import { createRequire } from 'node:module';

// Lot F4 (D111) : comptes de coupure du plan comptable général (règle générale, config/plan-comptable-societe.json › coupure)
const req = createRequire(import.meta.url);
const COUPURE_PCG = /** @type {string[]} */ (req('../config/plan-comptable-societe.json').coupure || []);

const cts = (/** @type {any} */ v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) : null);
const eur = (/** @type {number} */ c) => c / 100;

/**
 * Résultat d'une balance (soldes en euros, débit +, crédit −) : classes 6 et 7 plus les comptes 12 déjà là.
 * Négatif = bénéfice (solde créditeur), positif = perte.
 * @param {{ num: string, solde: number }[]} balance
 */
/**
 * D421 : rapprochement bancaire du FEC : solde de chaque compte 512 lu (débit − crédit, à-nouveaux compris) = solde du dernier relevé.
 * @param {any} comptesFec t.fec.comptes @param {Array<{compte: string, solde: number, jusquau?: string}>} lus @returns {string[]} erreurs
 */
export function rapprochement512(comptesFec, lus) {
  return (lus || []).flatMap((c) => {
    const x = comptesFec && comptesFec[c.compte];
    const fec = x ? x.debit - x.credit : 0, rel = Math.round(Number(c.solde) * 100);
    return fec === rel ? [] : [`Rapprochement ${c.compte} : FEC ${(fec / 100).toFixed(2)} € ≠ relevé du ${c.jusquau || '?'} ${(rel / 100).toFixed(2)} €`];
  });
}

export function resultatDe(balance) {
  return (balance || []).filter((x) => /^(6|7|12)/.test(String(x.num))).reduce((s, x) => s + (cts(x.solde) || 0), 0);
}

/**
 * Affectation du résultat (décision de l'assemblée, art. L232-10 et L232-11 du Code de commerce).
 * Bénéfice : apure d'abord le report à nouveau débiteur (119), puis la réserve légale (5 % tant qu'elle est sous 10 % du
 * capital : montant décidé, alerte s'il manque), puis les dividendes, le reste en « reste » (106800 autres réserves par défaut,
 * ou 110000 report à nouveau). Perte : au report à nouveau débiteur (119000), sauf « reste » imposé.
 * Comme les cabinets de FCI et Chelsy (2024 → 2025) : sans décision écrite, tout le bénéfice restant va aux autres réserves.
 * aNouveaux, lui, ne passe aucune écriture d'affectation d'un bénéfice sans compte « reste » écrit (erreur dite, lot A51m).
 * @param {{ num: string, lib?: string, solde: number }[]} balance soldes de clôture en euros (avec les classes 6 et 7)
 * @param {{ reserveLegale?: number, dividendes?: number, reste?: string, apurerReportANouveau?: boolean }} [decision]
 */
/**
 * 08/12 (S5) : décision d'affectation qui ouvre l'exercice an = celle de l'exercice an − 1 lue dans le document signé
 * (config › approbation › decisionsLues, source obligatoire), sinon celle de l'estimation de la configuration.
 * @param {any} cfg @param {number} an
 */
export function decisionOuverture(cfg, an) {
  const lue = cfg && cfg.approbation && cfg.approbation.decisionsLues && cfg.approbation.decisionsLues[String(an - 1)];
  if (lue && String(lue.source || '').trim()) return lue;
  return (cfg && cfg.estimation && cfg.estimation.ecritures && cfg.estimation.ecritures.affectation) || {};
}

export function affecter(balance, decision = {}) {
  const erreurs = [], points = [];
  const r = resultatDe(balance); // centimes, négatif = bénéfice
  const soldes = new Map();
  for (const x of balance || []) {
    const n = String(x.num);
    if (!/^[1-5]/.test(n) || n.startsWith('12')) continue;
    const c = cts(x.solde);
    if (c === null) { erreurs.push(`compte ${n} : solde illisible`); continue; }
    soldes.set(n, { num: n, lib: x.lib || '', c: (soldes.get(n)?.c || 0) + c });
  }
  const ajoute = (/** @type {string} */ n, /** @type {string} */ lib, /** @type {number} */ c) => { const o = soldes.get(n) || { num: n, lib, c: 0 }; o.c += c; soldes.set(n, o); };
  const capital = [...soldes.values()].filter((x) => x.num.startsWith('101')).reduce((s, x) => s - x.c, 0);
  const legale = [...soldes.values()].filter((x) => x.num.startsWith('1061')).reduce((s, x) => s - x.c, 0);
  const lignes = [];
  if (r < 0) {
    let reste = -r;
    const ran = [...soldes.values()].filter((x) => x.num.startsWith('119') && x.c > 0);
    if (decision.apurerReportANouveau !== false) for (const x of ran) { const m = Math.min(reste, x.c); if (m) { x.c -= m; reste -= m; lignes.push({ vers: x.num, montant: eur(m), libelle: 'Apurement du report à nouveau débiteur' }); } }
    const rl = cts(decision.reserveLegale || 0) || 0, div = cts(decision.dividendes || 0) || 0;
    const due = Math.max(0, Math.min(Math.round(reste * 0.05), Math.round(capital / 10) - legale));
    if (rl < due) points.push({ titre: 'Réserve légale à doter', detail: `5 % du bénéfice tant que la réserve légale est sous 10 % du capital (art. L232-10 du Code de commerce) : ${eur(due)} € dus, ${eur(rl)} € décidés. À trancher en assemblée.` });
    if (rl + div > reste) erreurs.push(`affectation : réserve légale et dividendes (${eur(rl + div)} €) dépassent le bénéfice à affecter (${eur(reste)} €)`);
    else {
      if (rl) { ajoute('106100', 'Réserve légale', -rl); lignes.push({ vers: '106100', montant: eur(rl), libelle: 'Réserve légale' }); }
      if (div) { ajoute('457000', 'Associés, dividendes à payer', -div); lignes.push({ vers: '457000', montant: eur(div), libelle: 'Dividendes' }); }
      const dest = decision.reste || '106800', m = reste - rl - div;
      if (m) { ajoute(dest, dest.startsWith('110') ? 'Report à nouveau (créditeur)' : 'Autres réserves', -m); lignes.push({ vers: dest, montant: eur(m), libelle: dest.startsWith('110') ? 'Report à nouveau' : 'Autres réserves' }); }
    }
  } else if (r > 0) {
    const dest = decision.reste || '119000';
    const ran = dest.startsWith('119'); ajoute(dest, ran ? 'Report à nouveau (débiteur)' : dest.startsWith('1068') ? 'Autres réserves' : `Compte ${dest}`, r); if (dest.startsWith('106') && (soldes.get(dest)?.c || 0) > 0) points.push({ titre: `Réserves insuffisantes (${dest})`, detail: `La perte rend le compte ${dest} débiteur de ${eur(soldes.get(dest).c)} € : à vérifier avant de signer.` }); lignes.push({ vers: dest, montant: eur(r), libelle: ran ? 'Perte au report à nouveau' : dest.startsWith('106') ? 'Perte imputée sur les réserves' : `Perte imputée sur le compte ${dest}` }); // 08/12 (S5) : libellé selon le compte choisi
  }
  return { resultat: eur(-r), lignes, soldes: [...soldes.values()].filter((x) => x.c !== 0).map((x) => ({ num: x.num, lib: x.lib, solde: eur(x.c) })), erreurs, points };
}

/**
 * Lot A51m (choix « a-nouveaux-bilan-cloture », PCG art. 112-2 et 1211-12) : écriture d'à-nouveaux au 1er janvier = bilan de
 * clôture de l'an dernier AVANT répartition : classes 1 à 5 telles quelles (un compte 12 déjà là gardé tel quel), le résultat des
 * classes 6 et 7 en 120000 (bénéfice) ou 129000 (perte). Puis affectationEcriture : écriture distincte du 1er janvier (journal OD,
 * pièce AFF<an-1>) = soldes après affectation (affecter) moins soldes avant, par compte ; null si le résultat est nul, si
 * l'affectation ou l'à-nouveau rend une erreur, ou si le compte de destination du reste du bénéfice manque dans la décision
 * (erreur dite : plus de 106800 supposé sur ce chemin). Soldes finaux (AN + AFF) = ceux de l'ancienne écriture unique.
 * @param {{ num: string, lib?: string, solde: number }[]} balance clôture de l'an dernier
 * @param {{ an: number, decision?: any }} opts
 */
export function aNouveaux(balance, { an, decision = {} }) {
  const aff = affecter(balance, decision);
  const erreurs = [...aff.erreurs];
  /** @type {Map<string, { num: string, lib: string, c: number }>} */ const avant = new Map();
  const ajoute = (/** @type {string} */ n, /** @type {string} */ lib, /** @type {number} */ c) => { const o = avant.get(n) || { num: n, lib, c: 0 }; o.c += c; avant.set(n, o); };
  let r67 = 0; // centimes, négatif = bénéfice (même lecture que resultatDe)
  for (const x of balance || []) {
    const n = String(x.num), c = cts(x.solde);
    if (/^[67]/.test(n)) { r67 += c || 0; continue; }
    if (!/^[1-5]/.test(n)) continue;
    if (c === null) { if (n.startsWith('12')) erreurs.push(`compte ${n} : solde illisible`); continue; } // les autres : erreur déjà dite par affecter
    ajoute(n, x.lib || '', c);
  }
  if (r67 < 0) ajoute('120000', 'Résultat de l’exercice (bénéfice)', r67);
  if (r67 > 0) ajoute('129000', 'Résultat de l’exercice (perte)', r67);
  const ligne = (/** @type {{ num: string, lib: string, c: number }} */ x) => ({ compte: x.num, compteLib: x.lib, debit: x.c > 0 ? x.c : 0, credit: x.c < 0 ? -x.c : 0 });
  const lignes = [...avant.values()].filter((x) => x.c !== 0).map(ligne);
  const ecriture = { journal: 'AN', journalLib: 'A-nouveaux', num: 'AN1', date: `${an}-01-01`, piece: `AN${an}`, lib: `A-nouveaux ${an} (bilan de clôture ${an - 1} avant affectation du résultat)`, lignes };
  const d = lignes.reduce((s, l) => s + l.debit, 0), k = lignes.reduce((s, l) => s + l.credit, 0);
  if (d !== k) erreurs.push(`à-nouveaux ${an} déséquilibrés : ${eur(d)} € au débit, ${eur(k)} € au crédit (balance de clôture fausse ?)`);
  // bénéfice dont le reste irait au compte par défaut d'affecter, sans compte choisi dans la décision : rien n'est supposé
  const sansDestination = aff.resultat > 0 && !(decision && decision.reste) && aff.lignes.some((l) => l.vers === '106800');
  if (sansDestination) erreurs.push(`affectation du résultat ${an - 1} : compte de destination du reste du bénéfice absent de la décision (reste) : écriture d'affectation non passée, résultat laissé en 120000`);
  let affectationEcriture = null;
  if (!erreurs.length) {
    const apres = new Map(aff.soldes.map((x) => [x.num, { num: x.num, lib: x.lib || '', c: Math.round(x.solde * 100) }]));
    const nums = [...new Set([...avant.keys(), ...apres.keys()])];
    const L = nums.map((n) => ({ num: n, lib: (avant.get(n) || apres.get(n) || { lib: '' }).lib, c: (apres.get(n)?.c || 0) - (avant.get(n)?.c || 0) })).filter((x) => x.c !== 0).map(ligne);
    const da = L.reduce((s, l) => s + l.debit, 0), ka = L.reduce((s, l) => s + l.credit, 0);
    if (da !== ka) erreurs.push(`affectation du résultat ${an - 1} déséquilibrée : ${eur(da)} € au débit, ${eur(ka)} € au crédit`);
    else if (L.length) affectationEcriture = { journal: 'OD', journalLib: 'Opérations diverses', num: 'OD1', date: `${an}-01-01`, piece: `AFF${an - 1}`, lib: `Affectation du résultat ${an - 1}`, lignes: L };
  }
  return { ecriture, affectationEcriture, affectation: aff, erreurs, points: aff.points };
}

/**
 * Opérations de l'année → écritures. Une opération : { date, libelle, montant (€, > 0), debit, credit, journal?, piece? } ;
 * debit et credit = numéros de compte. Un compte ou un montant illisible = opération refusée avec la raison.
 * @param {any[]} operations
 * @param {{ an: number }} opts
 */
export function passer(operations, { an }) {
  const ecritures = [], erreurs = [];
  (operations || []).forEach((o, i) => {
    const qui = `opération ${i + 1} « ${o && o.libelle} »`;
    const c = cts(o && o.montant);
    if (c === null || c <= 0) { erreurs.push(`${qui} : montant illisible`); return; }
    if (!/^\d{3,}$/.test(String(o.debit)) || !/^\d{3,}$/.test(String(o.credit))) { erreurs.push(`${qui} : compte illisible`); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(o.date || '') || Number(o.date.slice(0, 4)) !== an) { erreurs.push(`${qui} : date hors exercice ${an}`); return; }
    ecritures.push({ journal: o.journal || 'OD', journalLib: o.journalLib || o.journal || 'Opérations diverses', num: `${o.journal || 'OD'}${i + 1}`, date: o.date, piece: o.piece || '', lib: o.libelle,
      lignes: [{ compte: String(o.debit), compteLib: o.debitLib || '', debit: c, credit: 0 }, { compte: String(o.credit), compteLib: o.creditLib || '', debit: 0, credit: c }] });
  });
  return { ecritures, erreurs };
}

/**
 * Lot F4 (D111, 14/12/2026) : reprise au 1er janvier an des écritures de coupure du 31/12 an−1 (règle d'expert-comptable :
 * charges à payer, factures non parvenues, avoirs à établir, charges et produits constatés d'avance, produits à recevoir, TVA à
 * régulariser sont contrepassés à l'ouverture vers leur compte d'origine ; le cabinet de FCI l'a fait au 01/01/2025, grand livre).
 * L'origine est LUE : écritures an−1 recopiées du grand livre (config › liasse › annees › an−1 › coupure › ecritures, avec la
 * source). Chaque écriture lue est contrepassée ligne à ligne (journal EXT, daté du 01/01). Un solde de coupure de la balance
 * an−1 que les écritures lues (et les soldes « anciens » lus, d'avant an−1) n'expliquent pas au centime n'est jamais deviné :
 * il est rendu dans nonRepris, « à vérifier ». Centimes entiers ; montant des opérations en euros (passer).
 * @param {{ an: number, balancePrec: any[], comptes: string[], coupure: any }} p comptes = préfixes des comptes de coupure
 */
export function extournesCoupure({ an, balancePrec, comptes, coupure }) {
  const operations = [], erreurs = [], repris = [], nonRepris = [], anciens = [];
  const estCoupure = (/** @type {string} */ n) => (comptes || []).some((p) => String(n).startsWith(String(p)));
  const lues = new Map(); // compte → mouvement net lu (débit +)
  let effetResultat = 0;
  for (const e of (coupure && Array.isArray(coupure.ecritures) ? coupure.ecritures : [])) {
    const qui = `écriture ${e && e.piece} « ${e && e.libelle} »`;
    const L = (e && Array.isArray(e.lignes) ? e.lignes : []).map((/** @type {any} */ l) => ({ compte: String(l.compte || ''), lib: String(l.lib || ''), d: cts(l.debit || 0), k: cts(l.credit || 0) }));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(e && e.date)) || Number(String(e.date).slice(0, 4)) !== an - 1) { erreurs.push(`${qui} : date hors exercice ${an - 1}`); continue; }
    if (!L.length || L.some((l) => !/^\d{3,}$/.test(l.compte) || l.d === null || l.k === null || l.d < 0 || l.k < 0 || (l.d > 0) === (l.k > 0))) { erreurs.push(`${qui} : ligne illisible`); continue; }
    const D = L.reduce((a, l) => a + /** @type {number} */ (l.d), 0), K = L.reduce((a, l) => a + /** @type {number} */ (l.k), 0);
    if (D !== K) { erreurs.push(`${qui} : déséquilibrée (${eur(D)} € au débit, ${eur(K)} € au crédit)`); continue; }
    for (const l of L) lues.set(l.compte, (lues.get(l.compte) || 0) + /** @type {number} */ (l.d) - /** @type {number} */ (l.k));
    // contrepassation : les crédits d'origine passent au débit, les débits au crédit ; appariés dans l'ordre (montants exacts)
    const deb = L.filter((l) => /** @type {number} */ (l.k) > 0).map((l) => ({ ...l, r: /** @type {number} */ (l.k) }));
    const cre = L.filter((l) => /** @type {number} */ (l.d) > 0).map((l) => ({ ...l, r: /** @type {number} */ (l.d) }));
    let i = 0, j = 0;
    while (i < deb.length && j < cre.length) {
      const m = Math.min(deb[i].r, cre[j].r);
      operations.push({ date: `${an}-01-01`, libelle: `Extourne ${an - 1} : ${e.libelle}`, montant: eur(m), debit: deb[i].compte, debitLib: deb[i].lib, credit: cre[j].compte, creditLib: cre[j].lib, journal: 'EXT', journalLib: 'Extournes', piece: `EXT-${String(e.piece || '')}` }); // FAIBLE 6 (relecture F4) : pièce de reprise, pas la pièce 2025
      if (/^[67]/.test(cre[j].compte)) effetResultat += m; // un compte 6 ou 7 crédité : le résultat monte
      if (/^[67]/.test(deb[i].compte)) effetResultat -= m;
      deb[i].r -= m; cre[j].r -= m;
      if (!deb[i].r) i++;
      if (!cre[j].r) j++;
    }
  }
  const anc = new Map();
  for (const a of (coupure && Array.isArray(coupure.anciens) ? coupure.anciens : [])) {
    const c = cts(a && a.montant);
    if (c === null) { erreurs.push(`solde ancien ${a && a.compte} : montant illisible`); continue; }
    anc.set(String(a.compte), (anc.get(String(a.compte)) || 0) + c);
    anciens.push({ compte: String(a.compte), montant: c, libelle: String(a.libelle || ''), pages: String(a.pages || '') });
  }
  for (const b of balancePrec || []) {
    const n = String(b.num), s = cts(b.solde);
    if (!estCoupure(n) || !s) continue;
    const reste = s - (lues.get(n) || 0) - (anc.get(n) || 0);
    const x = { compte: n, lib: String(b.lib || ''), solde: s };
    if (reste === 0) repris.push(x);
    else nonRepris.push({ ...x, reste, raison: lues.has(n) ? `écritures de fin ${an - 1} lues pour ${eur(s - reste)} € seulement : reste à vérifier` : `origine pas lue (écritures de fin ${an - 1} du cabinet) : à vérifier` });
  }
  return { operations, repris, nonRepris, anciens, effetResultat, source: coupure ? String(coupure.source || '') : '', erreurs };
}

// 06/12 (2e relecture, M8) : une opération de décembre N-1 lue sur le relevé de janvier N est sur le relevé (et dans le solde
// du 512) mais hors exercice : refusée par passer, elle cassait le solde. Elle est gardée, datée du 01/01/N, avec sa date réelle
// dans le libellé (et dans dateReelle), et dite dans les points.
export function dansExercice(operations, an) {
  const decalees = [];
  const ops = (operations || []).map((o) => {
    if (!o || !/^\d{4}-\d{2}-\d{2}$/.test(o.date || '') || Number(o.date.slice(0, 4)) !== an - 1) return o;
    const x = { ...o, date: `${an}-01-01`, dateReelle: o.date, libelle: `${o.libelle} (opération du ${o.date.split('-').reverse().join('/')})` };
    decalees.push(x);
    return x;
  });
  return { operations: ops, decalees };
}

/**
 * Numérotation continue et chronologique par journal (S1) : écritures triées par date (ordre gardé à date égale), puis
 * <journal>1, <journal>2… Rend de nouvelles écritures, sans toucher aux lignes.
 * @param {any[]} ecritures
 */
export function numeroter(ecritures) {
  const n = new Map();
  return [...ecritures].map((e, i) => ({ e, i })).sort((a, b) => (a.e.date < b.e.date ? -1 : a.e.date > b.e.date ? 1 : a.i - b.i))
    .map(({ e }) => { const k = (n.get(e.journal) || 0) + 1; n.set(e.journal, k); return { ...e, num: `${e.journal}${k}` }; });
}

/**
 * Comptabilité d'une année tenue par l'outil : à-nouveaux + opérations → FEC → relu.
 * @param {{ an: number, balancePrecedente: any[], decision?: any, operations?: any[] }} p
 */
export function tenirAnnee({ an, balancePrecedente, decision = {}, operations = [] }) {
  const ouv = aNouveaux(balancePrecedente, { an, decision });
  const ops = passer(operations, { an });
  // 06/12 (S1) : libellé de compte repris de la balance de l'an dernier quand l'opération n'en porte pas ; numéros continus
  // par journal, dans l'ordre des dates (Test Compta Demat refuse les trous) ; un compte sans libellé reste vide (signalé)
  const libs = new Map((balancePrecedente || []).map((x) => [String(x.num), x.lib || '']));
  // 08/12 (relecture 2e agent, GRAVE) : UN libellé par compte : celui de la balance d'abord (lu), sinon le premier libellé
  // donné pour ce compte (règle de classement, plan comptable) ; jamais le libellé d'une opération à la place de celui du compte
  for (const e of ops.ecritures) for (const l of e.lignes) if (!libs.get(l.compte) && l.compteLib) libs.set(l.compte, l.compteLib);
  for (const e of ops.ecritures) for (const l of e.lignes) if (libs.get(l.compte)) l.compteLib = libs.get(l.compte);
  // lot A51m : l'affectation du résultat de l'an dernier, au 01/01 juste après l'à-nouveau (premier numéro OD de l'année)
  const fec = genererFEC(numeroter([ouv.ecriture, ...(ouv.affectationEcriture ? [ouv.affectationEcriture] : []), ...ops.ecritures]), { an });
  const lu = parseFEC(fec.texte);
  const erreurs = [...ouv.erreurs, ...ops.erreurs, ...fec.erreurs, ...(lu.erreurs || [])];
  return { an, texte: fec.texte, fec: { ...lu, nom: `FEC ${an} tenu par Mon QG`, annee: an }, affectation: ouv.affectation, points: ouv.points, erreurs };
}

/**
 * Opérations d'une année estimée (config estimation) : chaque ligne porte son compte ; contrepartie = la banque
 * (ou « contrepartie » de la ligne). Les lignes « fiscal » (parts de SCI) ne sont pas des écritures : elles vont aux
 * réintégrations (case 330), comme le cabinet en 2025.
 * @param {{ charges: any[], produits: any[] }} estimation sortie de estimerAnnee
 * @param {{ charges: any[], produits: any[] }} config bloc estimation de la configuration (comptes)
 * @param {{ an: number, banque: string }} opts
 */
export function operationsEstimees(estimation, config, { an, banque }) {
  const operations = [], reintegrations = [], erreurs = [];
  const une = (/** @type {any} */ x, /** @type {any} */ c, /** @type {boolean} */ charge) => {
    if (!x.montant) return;
    if (c.fiscal) { reintegrations.push({ case: c.fiscal, libelle: x.libelle, montant: x.montant }); return; }
    if (!c.compte) { erreurs.push(`« ${x.libelle} » : aucun compte dans la configuration`); return; }
    const autre = c.contrepartie || banque;
    operations.push({ date: `${an}-12-31`, libelle: x.libelle, montant: x.montant, journal: 'EST', piece: `Estimation ${an}`, debit: charge ? c.compte : autre, credit: charge ? autre : c.compte });
  };
  estimation.charges.forEach((x, i) => une(x, config.charges[i] || {}, true));
  estimation.produits.forEach((x, i) => une(x, config.produits[i] || {}, false));
  return { operations, reintegrations, erreurs };
}

// 06/12 (S4, CP24) : acomptes d'IS dus seulement si l'impôt de référence (IS de l'exercice précédent) DÉPASSE 3 000 €
// (art. 1668, 1 du CGI) : 3 000 € pile = pas d'acompte ; 3 001 € = acomptes dus. Impôt inconnu = null (rien n'est supposé).
// Seuil lu dans config/fiscalite.json › acomptesIS (règle sourcée et datée, T2), jamais écrit dans le code.
export const SEUIL_ACOMPTES_IS = FISCALITE.acomptesIS?.seuil;
/** @param {any} impotReference IS de référence en euros @returns {boolean | null} */
export function acomptesDus(impotReference) {
  if (typeof impotReference !== 'number' || !Number.isFinite(impotReference)) return null;
  return impotReference > valeurFiscale('acomptesIS', 'seuil');
}

// 08/12 (S1) : libellés du plan comptable général (règlement ANC 2014-03) pour les comptes que Mon QG crée lui-même ; règle
// générale, pas une donnée de Franck. PieceRef d'une opération de relevé = nom du fichier sans extension (sa source lue).
const PCG = { '767': 'Produits nets sur cessions de valeurs mobilières de placement' };
/** @param {any} nom */
const pieceReleve = (nom) => String(nom || '').replace(/\.(pdf|txt|csv)$/i, '').replace(/[\t\r\n|]/g, ' ').trim() || RELEVE_SANS_NOM;
const RELEVE_SANS_NOM = 'relevé sans nom (à vérifier)';
/** dernière date de relevé lue, tous comptes confondus @param {any[]} c */
const derniere0 = (c) => c.map((x) => x.jusquau).sort().slice(-1)[0];

/**
 * Comptabilité de l'année en cours (année estimée) tenue par l'outil pour FCI ou Chelsy : balance de clôture de l'an
 * dernier (config liasse) + opérations de l'estimation. Provisoire tant que les opérations réelles ne sont pas saisies.
 * null si l'année n'est pas l'année estimée ou si la clôture de l'an dernier manque.
 * @param {string} op identifiant d'une société de config/gestion.json
 * @param {number} an
 */
/** pieces (G4, G5, 15/12) : async ({ op, an, cfg, operations }) → pièces lues (api/_compta_tva_pieces.js › piecesTVA) ; absent = aucune pièce lue */
export async function comptaTenue(op, an, { releves = /** @type {any} */ (null), pieces = /** @type {any} */ (null) } = {}) {
  const cfg = /** @type {any} */ (chiffresSociete(op)); // 07/12 (T13) : chiffres et module de la société lus par son identifiant
  if (!cfg) return null;
  const mod = await moduleSociete(op);
  if (!mod) return null;
  const prec = cfg.liasse && cfg.liasse.annees && cfg.liasse.annees[String(an - 1)];
  if (!prec || !prec.balance || mod.ANNEE_ESTIMEE !== an || !cfg.estimation.ecritures) return null;
  const est = mod.estimerAnnee();
  const banque = cfg.estimation.ecritures.banque;
  const ops = operationsEstimees(est, cfg.estimation, { an, banque });
  // Faille A17 : relevés réels lus → les opérations de banque viennent des relevés ; de l'estimation ne restent que les
  // lignes hors banque (amortissements, intérêts courus des avances).
  const rcfg = /** @type {any} */ (cfg).releves;
  let operations = ops.operations, sourceReleves = null;
  const supposees = []; // MOYEN 4 (relecture F1+F4) : écritures supposées, jamais passées au FEC, listées « à vérifier »
  const pointsReleves = [], erreursReleves = [];
  let tvaVentes = /** @type {any} */ (null); // G4 + G5 (15/12) : TVA séparée, ventes, lettrage, liste « à prouver »
  // Faille A18 : un compte bancaire par entrée de « comptes » (compte courant, compte excédent…) ; releves = tableau (premier
  // compte) ou { [compte]: tableau | { nonLu } }. Les virements entre comptes passent par 580000 : il revient à 0 si chaque côté est lu.
  const comptes = rcfg ? (rcfg.comptes || [{ compte: rcfg.compte, motif: rcfg.motif }]) : [];
  const parCompte = Array.isArray(releves) ? { [comptes[0] && comptes[0].compte]: releves } : (releves && !releves.nonLu ? releves : {});
  const lusOk = comptes.filter((c) => Array.isArray(parCompte[c.compte]) && parCompte[c.compte].length);
  if (rcfg && lusOk.length) {
    const { lireReleveCA, enchainer, classerOperations } = await import('./_releves.js');
    const reels = [], aClasser = [], comptesLus = [];
    for (const c of lusOk) {
      const lus = parCompte[c.compte].map((/** @type {any} */ r) => ({ nom: r.nom, ...lireReleveCA(r.texte, { an }) }));
      for (const l of lus) for (const e of l.erreurs) erreursReleves.push(`${l.nom} : ${e}`);
      const depart = (prec.balance.find((/** @type {any} */ x) => x.num === c.compte) || {}).solde;
      const ch = enchainer(lus.filter((l) => !l.erreurs.length), { soldeDepart: depart });
      erreursReleves.push(...ch.erreurs.map((e) => `compte ${c.compte} : ${e}`));
      for (const d of ch.doublons || []) pointsReleves.push({ titre: `Compte ${c.compte} : relevé du ${String(d.au).split('-').reverse().join('/')} déposé ${d.noms.length} fois, compté une fois`, detail: `Mêmes dates, soldes et totaux : ${d.noms.join(' ; ')}. Un des fichiers peut être retiré de OneDrive.` }); // D118 (C1)
      const cl = classerOperations(ch.releves.flatMap((r) => r.operations.map((/** @type {any} */ o) => ({ ...o, releve: pieceReleve(r.nom) }))), c.regles || rcfg.regles, { banque: c.compte });
      const sansNom = ch.releves.filter((/** @type {any} */ r) => pieceReleve(r.nom) === RELEVE_SANS_NOM).length;
      if (sansNom) pointsReleves.push({ titre: `Compte ${c.compte} : ${sansNom} relevé(s) sans nom de fichier`, detail: `Pièce du FEC « ${RELEVE_SANS_NOM} » : retrouver le fichier du relevé dans OneDrive.` });
      const dx = dansExercice(cl.operations, an);
      reels.push(...dx.operations); aClasser.push(...cl.aClasser);
      if (dx.decalees.length) pointsReleves.push({ titre: `Compte ${c.compte} : ${dx.decalees.length} opération(s) de décembre ${an - 1} sur le relevé de janvier`, detail: `Passées au 01/01/${an} (date réelle dans le libellé), pour que le solde du relevé tombe juste : ${dx.decalees.map((o) => o.libelle.slice(0, 60)).join(' ; ')}.` });
      comptesLus.push({ compte: c.compte, nombre: ch.releves.length, jusquau: ch.jusquau, solde: ch.solde });
      pointsReleves.push({ titre: `Relevés du compte ${c.compte} lus jusqu’au ${String(ch.jusquau).split('-').reverse().join('/')}`, detail: `${ch.releves.length} relevé(s), solde ${ch.solde} € retrouvé au centime.` });
    }
    const lusSet = new Set(comptesLus.map((c) => c.compte));
    const manquants = comptes.filter((c) => !lusSet.has(c.compte)).map((c) => c.compte);
    if (rcfg.autres) pointsReleves.push({ titre: 'Comptes pas encore lus', detail: `${[...manquants, ...rcfg.autres].join(', ')} : leurs mouvements ${an} restent ceux de l’estimation (ou manquent).` });
    // G4 + G5 (audit expert-comptable du 15/12) : société assujettie à la TVA : chaque charge payée est séparée en HT + TVA
    // déductible d'après SA facture lue au centime (CGI art. 271), sinon gardée TTC et listée « à prouver » ; chiffre d'affaires
    // et clients d'après les factures émises lues (411 / 706 / 4457x), encaissements lettrés (api/_compta_tva_ventes.js)
    const tcfg = /** @type {any} */ (cfg).tva, vcfg = /** @type {any} */ (cfg).ventes;
    const ventesLues = { oui: false };
    if (tcfg && tcfg.assujettie === true && tcfg.comptes) {
      /** @type {any} */
      let lu = { achats: {}, ventes: [], anterieures: [], illisibles: [], erreurs: ['pièces non lues (pas de connexion OneDrive) : rien n’est séparé'], ventesCompletes: false };
      // relecture (MOYEN 7) : échéance de 25 s ; au-delà, rien n'est séparé ni vendu (tout « à prouver »), jamais un chiffre à moitié lu
      if (pieces) {
        let fin = /** @type {any} */ (null);
        const echeance = new Promise((_, ko) => { fin = setTimeout(() => ko(new Error('lecture plus longue que 25 s, reprise au prochain calcul')), 25000); });
        try { lu = await Promise.race([pieces({ op, an, cfg, operations: reels }), echeance]); } catch (e) { if (/** @type {any} */ (e).reconnect) throw e; lu = { ...lu, erreurs: [`pièces non lues : ${/** @type {any} */ (e).message}`] }; } finally { clearTimeout(fin); }
      }
      const vt = ventilerTVA(reels, { pieces: lu.achats || {}, comptes: tcfg.comptes });
      reels.splice(0, reels.length, ...vt.operations);
      let ve = null;
      if (vcfg) {
        const enc = reels.filter((o) => o.credit === vcfg.compteClient && /^(512|53)/.test(String(o.debit)));
        const ouv = Math.round(((prec.balance.find((/** @type {any} */ x) => x.num === vcfg.compteClient) || {}).solde || 0) * 100);
        // relecture (GRAVE 1) : ventes écrites seulement si le dossier des factures émises de l'année est lu EN ENTIER (présent,
        // sans erreur, aucune facture illisible) ; sinon aucune vente écrite, estimation gardée et « incomplet » dit
        ventesLues.oui = !!lu.ventesCompletes;
        if (!ventesLues.oui) pointsReleves.push({ titre: `Ventes ${an} incomplètes : factures émises pas toutes lues`, detail: `${(lu.illisibles || []).map((/** @type {any} */ x) => `${x.nom} : ${x.raison}`).concat(lu.ventesRaison ? [lu.ventesRaison] : []).join(' ; ') || 'dossier des factures émises non lu'} : aucune vente n’est écrite d’après les factures tant que le dossier n’est pas lu en entier.` });
        ve = ecrituresVentes({ factures: ventesLues.oui ? lu.ventes || [] : [], anterieures: lu.anterieures || [], encaissements: enc, an, comptes: tcfg.comptes, cfg: vcfg, ouverture: Math.max(ouv, 0) });
        reels.push(...ve.operations);
      }
      const aProuver = [...vt.aProuver.map((x) => ({ ...x, quoi: 'TVA' })), ...(ve ? ve.aProuver.map((/** @type {any} */ x) => ({ quoi: 'vente', ...x })) : []), ...(lu.illisibles || []).map((/** @type {any} */ x) => ({ libelle: x.nom, raison: x.raison, quoi: 'facture émise' }))];
      tvaVentes = { emises: (lu.ventes || []).filter((/** @type {any} */ f) => f && !f.erreur && String(f.date).slice(0, 4) === String(an)).map((/** @type {any} */ f) => ({ numero: String(f.numero), date: String(f.date), piece: f.nom })), separees: vt.separees, tvaDeductible: vt.tvaDeductible / 100, chiffreAffaires: ve ? ve.chiffreAffaires / 100 : null, tvaCollectee: ve ? ve.tvaCollectee / 100 : null, lettrage: ve ? ve.lettrage : [], creances: ve ? ve.creances.map((/** @type {any} */ c) => ({ ...c, ttc: c.ttc / 100, restant: c.restant / 100 })) : [], aProuver, erreurs: lu.erreurs || [] };
      const e2 = (/** @type {number} */ x) => x.toFixed(2).replace('.', ',');
      pointsReleves.push({ titre: `TVA : ${vt.separees} paiement(s) séparé(s) en HT + TVA d’après leur facture`, detail: `TVA déductible ${e2(vt.tvaDeductible / 100)} € (facture lue, HT + TVA = TTC = relevé au centime).` });
      if (vt.aProuver.length) pointsReleves.push({ titre: `À prouver : ${vt.aProuver.length} paiement(s) gardé(s) TTC, facture non lue`, detail: `Sans facture lue au centime, la TVA n’est pas déduite (CGI art. 271) : ${vt.aProuver.slice(0, 25).map((x) => `${String(x.date).split('-').reverse().join('/')} ${e2(x.montant)} € ${String(x.libelle).slice(0, 50)}`).join(' ; ')}${vt.aProuver.length > 25 ? ' …' : ''}.` });
      if (ve) {
        pointsReleves.push({ titre: `Ventes ${an} : ${e2(ve.chiffreAffaires / 100)} € HT d’après ${(lu.ventes || []).filter((/** @type {any} */ f) => String(f.date).slice(0, 4) === String(an)).length} facture(s) émise(s) lue(s)`, detail: `TVA collectée ${e2(ve.tvaCollectee / 100)} € ; ${ve.lettrage.length} encaissement(s) lettré(s) sur leur facture${ve.creances.length ? ` ; reste dû par les clients : ${ve.creances.map((/** @type {any} */ c) => `facture ${c.numero} ${e2(c.restant / 100)} €`).join(', ')}` : ''}.` });
        if (ve.aProuver.length) pointsReleves.push({ titre: `À prouver : ${ve.aProuver.length} vente(s) ou encaissement(s) sans facture émise lue`, detail: ve.aProuver.map((/** @type {any} */ x) => `${String(x.date).split('-').reverse().join('/')} ${e2(Number(x.montant))} € ${String(x.libelle).slice(0, 50)} : ${x.raison}`).join(' ; ') });
      }
      for (const e of lu.erreurs || []) pointsReleves.push({ titre: 'Pièces de TVA ou de ventes non lues', detail: e });
    }
    // « remplace » : comptes que les relevés donnent déjà (intérêts) : leur estimation est retirée, jamais comptée deux fois
    const remplace = new Set(rcfg.remplace || []);
    if (ventesLues.oui && vcfg) { remplace.add(vcfg.compteClient); remplace.add(vcfg.compteProduit); } // G5 : ventes lues = plus d'estimation des missions
    const banques = new Set([banque, ...lusSet]);
    operations = [...reels, ...ops.operations.filter((o) => !banques.has(o.debit) && !banques.has(o.credit) && !remplace.has(o.debit) && !remplace.has(o.credit))];
    // intérêts courus au 31/12 de l'an dernier : extournés au 1er janvier (les relevés de l'année portent leur versement)
    const courus = (prec.balance.find((/** @type {any} */ x) => x.num === '518000') || {}).solde;
    if (remplace.has('768000') && courus > 0) {
      operations.push({ date: `${an}-01-01`, libelle: `Extourne des intérêts courus au 31/12/${an - 1}`, montant: courus, debit: '768000', credit: '518000', journal: 'OD', piece: `Bilan ${an - 1}` });
      pointsReleves.push({ titre: 'Intérêts courus extournés', detail: `${courus} € courus au 31/12/${an - 1} repris au 1er janvier ; ceux du 31/12/${an} restent à passer à la clôture.` });
    }
    // titres vendus plus cher qu'achetés : le compte de titres finit créditeur → plus-value en 767000 (titres tous vendus)
    const titres = new Map();
    for (const o of reels) { if (/^503/.test(o.debit)) titres.set(o.debit, (titres.get(o.debit) || 0) + Math.round(o.montant * 100)); if (/^503/.test(o.credit)) titres.set(o.credit, (titres.get(o.credit) || 0) - Math.round(o.montant * 100)); }
    for (const [num, net] of titres) {
      const ouvT = Math.round(((prec.balance.find((/** @type {any} */ x) => x.num === num) || {}).solde || 0) * 100);
      if (ouvT + net < 0) {
        const pv = -(ouvT + net) / 100;
        // GRAVE 1 (relecture F1, 14/12) : valeur SUPPOSÉE (tous les titres vendus) : marquée « suppose », jamais comptée dans un résultat affiché
        const suppose = 'Ventes − achats − valeur au bilan, en supposant tous les titres vendus : à vérifier avec le relevé de titres de fin d’année.';
        // MOYEN 4 (relecture F1+F4) : hors du FEC (comme les estimations du résultat affiché) : un seul résultat, écran et liasse
        supposees.push({ date: String(derniere0(comptesLus)), libelle: `Plus-value de cession des titres ${num}`, montant: pv, debit: num, credit: '767000', creditLib: PCG['767'], journal: 'OD', piece: `Relevés ${num} ${an} (à vérifier)`, suppose });
        pointsReleves.push({ titre: `Plus-value sur titres ${num} : ${pv} € non passée (à vérifier)`, detail: `${suppose} Écriture non passée dans les comptes ${an} tant que le relevé de titres ne la confirme pas : en attendant, ${num} reste créditeur de ${pv} € et la liasse le porte en autres dettes (case 175).` });
      }
    }
    const derniere = comptesLus.map((c) => c.jusquau).sort()[0];
    sourceReleves = { nombre: comptesLus.reduce((x, c) => x + c.nombre, 0), jusquau: derniere, solde: comptesLus[0].solde, comptes: comptesLus, aClasser };
    if (aClasser.length) pointsReleves.push({ titre: `${aClasser.length} opération(s) à classer (compte d’attente 471000)`, detail: aClasser.map((o) => `${o.date.split('-').reverse().join('/')} ${o.sens === 'debit' ? '−' : '+'}${o.montant} € ${o.libelle.slice(0, 70)}`).join(' ; ') });
  }
  // Lot F4 (D111) : écritures de coupure de fin an−1 (lues dans le grand livre, config) contrepassées au 1er janvier
  const coupure = extournesCoupure({ an, balancePrec: prec.balance, comptes: [...COUPURE_PCG, ...(((cfg.coupureAutres || {}).comptes) || [])], coupure: prec.coupure || null });
  operations = [...coupure.operations, ...operations];
  for (const c of comptes) { const r = parCompte[c.compte] || (releves && releves.nonLu ? releves : null); if (r && r.nonLu) pointsReleves.push({ titre: `Relevés du compte ${c.compte} non lus (OneDrive)`, detail: `${r.erreur} : chiffres tirés de l’estimation.` }); }
  const t = tenirAnnee({ an, balancePrecedente: prec.balance, decision: decisionOuverture(cfg, an), operations });
  // virements internes : 580000 revient à 0 quand les deux comptes sont lus ; sinon un côté manque
  const vi = t.fec && t.fec.comptes && t.fec.comptes['580000'];
  if (sourceReleves && vi && vi.debit !== vi.credit) pointsReleves.push({ titre: 'Virements internes non soldés (580000)', detail: `écart ${((vi.debit - vi.credit) / 100).toFixed(2)} € : un virement entre comptes n’a été lu que d’un côté (relevé de l’autre compte manquant ou pas encore lu).` });
  // D421 (lot 2 audit « outil pro », A13) : rapprochement bancaire : chaque compte 512 lu = solde de son dernier relevé, au centime
  const ecarts512 = sourceReleves ? rapprochement512(t.fec && t.fec.comptes, sourceReleves.comptes) : [];
  // Acomptes d'IS : dus seulement si l'impôt de l'an dernier dépasse 3 000 € (art. 1668 du CGI) ; sinon 0.
  const clos = cfg[`annee${an - 1}`]; // 07/12 (T13) : bilan de l'année d'avant, plus « annee2025 » écrit en dur
  const impotAvant = clos && clos.fiscal && clos.fiscal.impot;
  const fiscal = { reintegrations: ops.reintegrations, deficitsAvant: est.deficitsReportes, acomptes: acomptesDus(impotAvant) === false ? 0 : null, distributions: 0 };
  // 08/12 (déclaration perso préparée) : opérations RÉELLES seulement (relevés lus), null sans relevés lus. GRAVE 1 (relecture
  // F1+F4, 14/12) : hors estimation « EST » ET hors reprise de la coupure « EXT » (écritures 2025 du cabinet, pas des relevés 2026 :
  // elles gonflaient les cotisations de gérant de la déclaration perso). La reprise reste dans le FEC (t.fec, coupure).
  // D422 : factures émises lues de l'année (numéro, date) pour la révision ; [] sans pièces lues
  return { ventesEmises: (tvaVentes && tvaVentes.emises) || [], tva: tvaVentes, reelles: sourceReleves ? operations.filter((o) => o.journal !== 'EST' && o.journal !== 'EXT') : null, supposees, fec: t.fec, texte: t.texte, fiscal, affectation: t.affectation, releves: sourceReleves, coupure, points: [...pointsReleves, ...t.points], erreurs: [...ops.erreurs, ...erreursReleves, ...coupure.erreurs, ...t.erreurs, ...ecarts512] };
}
