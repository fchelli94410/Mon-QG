// Lot A22d (action 22) : la raison d'une case « à prouver » est calculée depuis la NATURE de ses écritures au FEC, jamais une phrase par
// défaut. Fonctions pures ; aucun nom, aucune année, aucun montant écrit ici.
// Nature d'une écriture = ses contreparties (clé : journal + numéro, dans l'exercice, hors journaux d'ouverture), montants nets par compte :
//  - apport : débit d'un terrain (211) et d'une autre immobilisation, TOUS les crédits au compte de l'exploitant ou d'un associé (10, 455) : bien
//    entré au bilan ; « apport, ou achat payé hors de l'activité » : le FEC seul ne tranche pas ;
//  - virement : une immobilisation créditée, une autre débitée, sans 28 ni 67 ; sortie : immobilisation créditée avec 28, 67, tiers ou exploitant ;
//  - achat : autre débit d'immobilisation contre un tiers, un prêt, la banque ou l'exploitant ; dotation : 28 crédité, 68 débité ;
//  - non-parvenue : 408 crédité, charge débitée ; tout le reste, écriture sans numéro ou déséquilibrée : « autre », rien n'est deviné.
import { createRequire } from 'node:module';
import { ligneImmobilisation } from '../../api/_liasse_is.js';
import { euros } from './quote-part.js';
const req = createRequire(import.meta.url), RAISONS_IMPOTS = /** @type {Record<string, string>} */ (req('../../config/fin-lmnp.json').impots_taxes.raisons); // liste fermée, déjà en mots simples

/** @typedef {{ natures: Map<string, Map<string, string>>, parCle: Map<string, string>, exploitant: Record<string, number>, sansBanque: boolean }} Natures */

export const liste = (/** @type {string[]} */ ns) => ns.length > 12 ? `${ns.slice(0, 12).join(', ')} et ${ns.length - 12} autres` : ns.join(', ');
const immo = (/** @type {string} */ c) => /^2[0-3]/.test(c), TERRAIN = /^211/, EXPLOITANT = /^(10|455)/, TIERS = /^(10|16|40|45|46|5)/;

/** natures (par ordre d'essai) des écritures du compte de l'exploitant, pour la raison de son solde @param {[string, number][]} ns comptes nets hors 108 */
function natureExploitant(ns) {
  const d = (/** @type {RegExp} */ r) => ns.some(([c, v]) => r.test(c) && v > 0), a = (/** @type {RegExp} */ r) => ns.some(([c]) => r.test(c));
  if (d(TERRAIN) && ns.some(([c, v]) => immo(c) && !TERRAIN.test(c) && v > 0) && !ns.some(([c, v]) => v < 0 && !EXPLOITANT.test(c))) return 'biens entrés au bilan';
  if (ns.some(([c, v]) => immo(c) && v > 0)) return 'achats immobilisés';
  if (d(/^164/)) return 'échéances de prêt';
  if (a(/^165/)) return 'dépôts de garantie';
  if (a(/^16/)) return 'autres mouvements d’emprunts';
  if (a(/^7/)) return 'recettes';
  if (a(/^6/)) return 'charges';
  if (a(/^12/)) return 'affectation du résultat';
  return a(/^4/) ? 'dettes ou créances réglées' : 'autres';
}

/** @param {string} compte @param {number} v net de la ligne @param {[string, number][]} ns comptes nets de l'écriture @returns {string} */
function natureLigne(compte, v, ns) {
  const autres = ns.filter(([c]) => c !== compte), d = (/** @type {(c: string) => boolean} */ f) => autres.some(([c, x]) => f(c) && x > 0), k = (/** @type {(c: string) => boolean} */ f) => autres.some(([c, x]) => f(c) && x < 0);
  const hors = autres.some(([c]) => /^(28|67)/.test(c));
  if (immo(compte) && v > 0) {
    if (k(immo)) return hors ? 'autre' : 'virement';
    const terrain = TERRAIN.test(compte) || d((c) => TERRAIN.test(c)), bati = !TERRAIN.test(compte) || d((c) => immo(c) && !TERRAIN.test(c));
    if (terrain && bati && k((c) => EXPLOITANT.test(c)) && !k((c) => !EXPLOITANT.test(c))) return 'apport';
    return k((c) => TIERS.test(c)) ? 'achat' : 'autre';
  }
  if (immo(compte)) return d(immo) && !hors ? 'virement' : hors || d((c) => TIERS.test(c)) ? 'sortie' : 'autre';
  if (/^28/.test(compte)) return v < 0 && d((c) => /^68/.test(c)) ? 'dotation' : 'correction';
  return /^408/.test(compte) && v < 0 && d((c) => /^6/.test(c)) ? 'non-parvenue' : 'autre';
}

/** natures des écritures de l'exercice @param {any[]} fec @param {number} an @param {string[]} journauxOuverture @returns {Natures} */
export function naturesDuFec(fec, an, journauxOuverture) {
  const ouv = new Set(journauxOuverture), valides = (fec || []).filter((l) => l && String(l.date || '').startsWith(`${an}-`) && Number.isInteger(l.debit) && Number.isInteger(l.credit));
  /** @type {Map<string, any[]>} */ const ecritures = new Map(); let seule = 0;
  for (const l of valides) {
    if (ouv.has(l.journal)) continue;
    const k = l.ecriture == null || l.ecriture === '' ? `sans numéro|${seule++}` : `${l.journal}|${l.ecriture}`, g = ecritures.get(k);
    if (g) g.push(l); else ecritures.set(k, [l]);
  }
  /** @type {Natures} */ const N = { natures: new Map(), parCle: new Map(), exploitant: {}, sansBanque: valides.length > 0 && !valides.some((l) => /^5[13]/.test(String(l.compte))) };
  for (const ls of ecritures.values()) {
    /** @type {Map<string, number>} */ const nets = new Map();
    for (const l of ls) nets.set(String(l.compte), (nets.get(String(l.compte)) || 0) + l.debit - l.credit);
    const ns = [...nets].filter(([, v]) => v !== 0), equilibre = ns.reduce((t, [, v]) => t + v, 0) === 0;
    for (const [c, v] of ns) {
      const n = equilibre ? natureLigne(c, v, ns) : 'autre', m = N.natures.get(c) || new Map();
      m.set(`${n}|${v > 0 ? 'debit' : 'credit'}`, n); N.natures.set(c, m);
      for (const l of ls) if (String(l.compte) === c && l.cle) N.parCle.set(String(l.cle), n);
    }
    if (ns.some(([c]) => /^108/.test(c))) { const n = equilibre ? natureExploitant(ns.filter(([c]) => !/^108/.test(c))) : 'autres'; N.exploitant[n] = (N.exploitant[n] || 0) + 1; }
  }
  return N;
}

const DEPENDENT = 'dépendent de la valeur d’entrée, de la mise en service et de la durée de chaque immobilisation, à prouver une par une';
/** phrase d'une nature @type {[string, (c: string) => string][]} */
const PHRASES = [
  ['apport', (c) => `bien entré au bilan par le compte de l’exploitant ${c.replace(')', ' ; terrain et autres immobilisations dans une même écriture)')}, sans paiement dans ce FEC : apport, ou achat payé hors de l’activité ; à prouver : valeur et date d’entrée (acte, estimation), partage entre terrain et construction, part affectée à la location`],
  ['achat', (c) => `achats de l’exercice ${c} : facture (ou acte) et paiement à prouver un par un`],
  ['virement', (c) => `virements entre comptes d’immobilisations ${c} : pièce de chaque virement à prouver`],
  ['sortie', (c) => `sorties ou reprises de l’exercice ${c} : pièce de chaque sortie à prouver`],
  ['dotation', (c) => `dotations de l’exercice ${c} : ${DEPENDENT} ; pas de paiement propre`],
  ['correction', (c) => `corrections ou reprises d’amortissements de l’exercice ${c} : pièce ou calcul de chacune à prouver ; pas de paiement propre`],
  ['non-parvenue', (c) => `factures non parvenues passées par le cabinet dans l’exercice ${c} : facture et paiement à prouver`],
  ['autre-amortissement', (c) => `écritures de l’exercice au FEC du cabinet ${c} : pièce ou calcul de chacune à prouver ; pas de paiement propre`],
  ['autre', (c) => `écritures de l’exercice au FEC du cabinet ${c} : pièce et paiement à prouver`],
];

/** raisons des écritures de l'exercice de ces comptes, une par nature @param {string[]} comptes @param {Natures} N @param {string} [sens] 'debit' ou 'credit' = ce sens seulement */
export function raisonsExercice(comptes, N, sens) {
  // un amortissement (28) n'a jamais de paiement, même dans une écriture sans nature sûre
  const de = (/** @type {string} */ c) => [...(N.natures.get(c) || new Map())].filter(([k]) => !sens || k.endsWith(`|${sens}`)).map(([, n]) => (n === 'autre' && /^28/.test(c) ? 'autre-amortissement' : n));
  return PHRASES.map(([n, phrase]) => { const cs = comptes.filter((c) => de(c).includes(n)); return cs.length ? { cause: phrase(`(comptes ${liste(cs)})`), nature: n } : null; }).filter(Boolean);
}

/** raison d'une ouverture (à-nouveaux) selon la famille des comptes @param {string[]} comptes @returns {any[]} */
export function raisonsOuverture(comptes) {
  const bruts = comptes.filter(immo), amorts = comptes.filter((c) => /^28/.test(c)), exploitant = comptes.filter((c) => /^108/.test(c)), reste = comptes.filter((c) => !bruts.includes(c) && !amorts.includes(c) && !exploitant.includes(c));
  const partage = bruts.some((c) => /^21[13]/.test(c)) ? ', et partage entre terrain et construction à justifier (le prix d’un acte ne le donne pas à lui seul)' : '';
  return [bruts.length && `valeur d’entrée des immobilisations d’avant l’exercice (comptes ${liste(bruts)}) : reprise du bilan de l’an dernier ; actes d’achat et factures d’origine à prouver${partage}`,
    amorts.length && `amortissements cumulés d’avant l’exercice (comptes ${liste(amorts)}) : repris du bilan de l’an dernier ; à refaire depuis la valeur d’entrée, la mise en service et la durée de chaque immobilisation ; pas de paiement propre`,
    reste.length && `ouverture au 1er janvier (comptes ${liste(reste)}) : reprise du bilan de l’an dernier, pas reconstruite depuis la banque et les pièces`].filter(Boolean).map((cause) => ({ cause }));
}

/** raison du solde du compte de l'exploitant @param {string[]} comptes @param {boolean} ouverture @param {Natures} N @returns {any[]} */
export function raisonExploitant(comptes, ouverture, N) {
  if (!comptes.length) return [];
  const ns = Object.entries(N.exploitant).sort(([a, x], [b, y]) => y - x || a.localeCompare(b)).map(([n, k]) => `${n} (${k})`);
  return [{ cause: [`compte de l’exploitant (comptes ${liste(comptes)}) : contrepartie de ce que le cabinet passe comme payé ou encaissé par l’exploitant, juste seulement quand chacune de ses écritures l’est`,
    ouverture && 'ouverture reprise du bilan de l’an dernier', ns.length && `écritures de l’exercice par nature : ${ns.join(', ')}`, N.sansBanque && 'aucun compte de banque dans ce FEC : ce compte ne prouve aucun paiement ni encaissement'].filter(Boolean).join(' ; ') }];
}

/** factures non parvenues : ouverture reprise en entier, ou non @param {string[]} comptes 408 au solde non nul @param {Record<string, any>} fec @returns {{ reprise: any[], restent: string[] }} */
export function ouvertureNonParvenues(comptes, fec) {
  const net = (/** @type {string} */ c) => fec[c].ouverture.credit - fec[c].ouverture.debit, avec = comptes.filter((c) => fec[c] && net(c) !== 0);
  const entieres = avec.filter((c) => net(c) > 0 && fec[c].debit - fec[c].ouverture.debit === net(c));
  return { reprise: entieres.length ? [{ cause: `provision d’ouverture reprise en entier dans l’exercice (comptes ${liste(entieres)}) : plus rien de l’ouverture dans le solde` }] : [], restent: avec.filter((c) => !entieres.includes(c)) };
}

/** prêt hors du bilan : même phrase pour les cases 156 et 195 @param {any} x prêt dit « hors-bilan » par prets-plus-un-an.js @param {boolean} interets des intérêts de ce prêt sont passés en charges */
export const horsBilan = (x, interets) => ({ ...x, cause: String(x.cause).split(' ; ses intérêts')[0].replace(/, donc hors de cette case : (.*)$/, ' ($1) : aucun montant dans cette case') + (interets ? ' ; des intérêts de ce prêt sont pourtant passés en charges financières (case 294) : part louée à prouver' : '') });

/** case 156 contrôlée prêt par prêt : synthèse, puis prêts non prouvés, hors du bilan, égaux ; null = aucun prêt contrôlé sur un tableau
 * @param {any[]} causes causes de la case @param {any[]} hors prêts hors du bilan (case 195) */
export function raisonsEmprunts(causes, hors) {
  const prets = causes.filter((x) => x && x.pret).map((x) => hors.find((h) => h.pret === x.pret && !(x.comptes || []).length) || x), reste = causes.filter((x) => !x || !x.pret);
  if (!prets.some((x) => Number.isInteger(x.ecart))) return null;
  const est = (/** @type {any} */ x) => (x.statut === 'hors-bilan' ? 1 : x.statut === 'prouvee' ? 2 : 0), de = (/** @type {number} */ r) => prets.filter((x) => est(x) === r);
  const noms = (/** @type {any[]} */ xs) => xs.map((x) => x.pret + (x.ecart ? ` (écart ${euros(x.ecart)} €)` : '')).join(', ');
  const groupes = [de(0).length && `à corriger ou à prouver : ${noms(de(0))}`, de(2).length && `égaux au tableau : ${noms(de(2))}`, de(1).length && `hors du bilan : ${noms(de(1))}`].filter(Boolean);
  return [{ cause: `solde contrôlé prêt par prêt sur le capital restant dû des tableaux de la banque : ${groupes.join(' ; ')}` }, ...reste, ...de(0), ...de(1), ...de(2)];
}

// ---- ajouts lus dans les calculs déjà faits (fin_lmnp, limite_39c) : jamais un second calcul de ces montants ----
const n = (/** @type {any} */ v) => Number.isInteger(v), nb = (/** @type {number} */ k, /** @type {string} */ un, /** @type {string} */ des) => `${k} ${k > 1 ? des : un}`;
const entier = (/** @type {number} */ v) => euros(v * 100).replace(/,00$/, '');
const jours = (/** @type {string} */ a, /** @type {string} */ b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
const MAX_JOURS = 62, MAX_ACHATS = 14;

/** écritures de charge égales, au centime, à la somme d'au moins deux achats immobilisés du même bien @param {any[]} achats @param {any[]} charges lignes de charge du FEC @returns {{ ligne: any, achats: any[] }[]} */
export function chargesGroupees(achats, charges) {
  /** @type {{ ligne: any, achats: any[] }[]} */ const out = [];
  for (const bien of new Set(achats.map((a) => a.bien).filter(Boolean))) {
    const siens = achats.filter((a) => a.bien === bien && n(a.montant) && a.montant > 0);
    /** sommes d'au moins deux achats, calculées une fois par groupe d'achats à portée @type {Map<string, Map<number, any[]>>} */ const connues = new Map();
    for (const l of charges) {
      const xs = siens.filter((a) => jours(a.date, l.date) <= MAX_JOURS), cle = xs.map((a) => siens.indexOf(a)).join();
      if (xs.length < 2 || xs.length > MAX_ACHATS) continue;
      if (!connues.has(cle)) {
        /** @type {Map<number, any[]>} */ const sommes = new Map();
        for (let m = 3; m < 1 << xs.length; m++) { const pris = xs.filter((_, i) => m & (1 << i)), t = pris.reduce((x, a) => x + a.montant, 0); if (pris.length > 1 && !sommes.has(t)) sommes.set(t, pris); }
        connues.set(cle, sommes);
      }
      const pris = /** @type {Map<number, any[]>} */ (connues.get(cle)).get(l.debit - l.credit);
      if (pris) out.push({ ligne: l, achats: pris });
    }
  }
  return out;
}

/** résumé d'un groupe d'achats @param {any[]} xs @param {Set<any>} doubles @param {any} completude */
function resumeAchats(xs, doubles, completude) {
  const a = (/** @type {string} */ r) => xs.filter((x) => (x.raisons || []).includes(r)), sommes = (/** @type {any[]} */ ys) => `(${ys.map((y) => euros(y.montant)).join(' ; ')} €)`;
  const payes = xs.filter((x) => /^prouve-/.test(String((x.verdict_paiement || {}).statut))), prouves = xs.filter((x) => x.statut === 'prouvee');
  const dbl = xs.filter((x) => doubles.has(x)), nonLus = a('montant-non-verifie'), lies = a('remboursement-lie'), charges = xs.filter((x) => ((x.plan || {}).duree_usuelle || {}).statut === 'charge');
  const releves = a('releves-incomplets').length || a('comptes-rendus-incomplets').length, jusqu = /^\d{4}-\d\d-\d\d$/.test(String((completude || {}).exigee)) ? ` jusqu’au ${String(completude.exigee).split('-').reverse().join('/')}` : '';
  const motifs = [releves && `relevés de banque ou comptes rendus de gérance pas prouvés complets${jusqu}`, (a('remboursement-possible').length || a('contre-passation-possible').length) && 'remboursement ou annulation encore possible',
    xs.some((x) => ((x.plan || {}).raisons || []).includes('duree-source-non-lue')) && 'durée sans source lue'].filter(Boolean);
  return [`${nb(xs.length, 'achat', 'achats')} : ${nb(xs.filter((x) => x.piece).length, 'facture reliée', 'factures reliées')}, ${nb(payes.length, 'paiement prouvé', 'paiements prouvés')} (banque ou gérant)`,
    nonLus.length && `${nb(nonLus.length, 'montant non vérifié sur sa facture', 'montants non vérifiés sur leur facture')} ${sommes(nonLus)}`,
    dbl.length && `${nb(dbl.length, 'achat peut-être passé aussi en charge', 'achats peut-être passés aussi en charge')} ${sommes(dbl)}`,
    lies.length && `${nb(lies.length, 'remboursement lié', 'remboursements liés')} ${sommes(lies)}`,
    charges.length && `${charges.length} qui ${charges.length > 1 ? 'peuvent' : 'peut'} être passé${charges.length > 1 ? 's' : ''} en charge (élément non significatif, faculté, PCG art. 212-6) ${sommes(charges)}`,
    `${prouves.length ? nb(prouves.length, 'prouvé en entier', 'prouvés en entier') : 'aucun prouvé en entier'}${motifs.length ? ` : ${motifs.join(', ')}` : ''}`].filter(Boolean).join(' ; ');
}

/** raison d'un impôt à prouver, tirée de la liste fermée du calcul @param {any} x */
const resteImpot = (x) => `${!x.piece && x.raison === 'occupant-a-etablir' ? 'impôt débité sans avis rattaché, ' : x.raison === 'part-non-prouvee' ? 'avis payé, ' : ''}${RAISONS_IMPOTS[x.raison] || 'raison non reconnue par ce calcul'}`;
const CAUSES_39C = /** @type {Record<string, string>} */ ({ 'frais-activite': 'le dépôt retranche des loyers des frais d’activité que le texte ne retranche pas', 'produits-hors-loyers': 'produits hors loyers' });

/** @param {any} t fin_lmnp.impots */
function raisonImpots(t) {
  if (!t || t.erreur || !Array.isArray(t.prouvees) || !Array.isArray(t.a_prouver) || !n(t.prouve_centimes)) return null;
  const c = t.cabinet || {}, ocr = t.prouvees.filter((/** @type {any} */ x) => x.preuve === 'ocr');
  const val = (/** @type {any} */ x) => { const v = n(x.avis) ? x.avis : n(x.debite) ? x.debite : null; return [x.bien, v !== null && `${euros(v)} €`].filter(Boolean).join(', '); };
  const reste = t.a_prouver.map((/** @type {any} */ x) => `${resteImpot(x)}${val(x) ? ` (${val(x)})` : ''}`);
  const sans = (c.ecritures_sans_avis_prouve || []).map((/** @type {any} */ x) => `${x.libelle} (${euros(x.montant)} €)`), absents = (c.avis_sans_ecriture || []).map((/** @type {any} */ x) => { const p = t.prouvees.find((/** @type {any} */ y) => y.piece === x.piece); return `${(p && p.bien) || 'avis'} (${euros(x.montant)} €)`; });
  return [`avis d’impôt prouvés (avis et paiement) : ${t.prouvees.length}${ocr.length ? `, dont ${ocr.length} lu${ocr.length > 1 ? 's' : ''} par OCR seulement (${ocr.map((/** @type {any} */ x) => `${euros(x.montant)} €`).join(' ; ')})` : ''}, soit ${euros(t.prouve_centimes)} €${n(c.total_centimes) ? ` contre ${euros(c.total_centimes)} € au cabinet (écart ${euros(t.prouve_centimes - c.total_centimes)} €)` : ''}`,
    reste.length && `à prouver : ${reste.join(' ; ')}`, sans.length && `écritures du cabinet sans avis payé du même montant : ${sans.join(', ')}`, absents.length && `avis payé d’un montant absent du cabinet : ${absents.join(', ')}`].filter(Boolean).join(' ; ');
}

/**
 * Raisons complétées par ce que d'autres calculs ont déjà établi. Aucun montant de case, statut ni ordre ne change ; un calcul absent, en
 * erreur ou de forme inattendue n'ajoute rien.
 * @param {any[]} cases @param {{ fin: any, limite: any, courus?: any, fec: any[], an: number, journauxOuverture: string[], regles: any }} e @returns {any[]}
 */
export function completerRaisons(cases, { fin, limite, courus, fec, an, journauxOuverture, regles }) {
  const F = fin || {}, out = cases.map((x) => ({ ...x }));
  const cas = (/** @type {string} */ f, /** @type {string} */ k) => out.find((x) => x.formulaire === f && x.case === k && x.statut !== 'prouvee' && Array.isArray(x.causes) && x.causes.length);
  const tete = (/** @type {any} */ x) => /^prouvé à ce jour/.test(String((x.causes[0] || {}).cause)); // écrite par raisonsDesCases, avec le nombre des raisons listées : un ajout ne change pas ce nombre
  /** place une raison après la première qui répond ('fin' = la dernière), sinon en tête, toujours après « prouvé à ce jour » @param {any} x @param {string|null} cause @param {((c: any) => boolean)|'fin'} [apres] */
  const ajouter = (x, cause, apres) => {
    if (!x || !cause) return;
    const t = tete(x), i = Math.max(apres === 'fin' ? x.causes.length - 1 : apres ? x.causes.findIndex(apres) : -1, t ? 0 : -1);
    x.causes = [...x.causes.slice(0, i + 1), { cause }, ...x.causes.slice(i + 1)]; if (!t) x.nb_causes = (x.nb_causes || 0) + 1;
  };
  const sur = (/** @type {() => void} */ f) => { const avant = out.map((x) => ({ causes: x.causes, nb: x.nb_causes })); try { f(); } catch { out.forEach((x, i) => { x.causes = avant[i].causes; if (avant[i].nb !== undefined) x.nb_causes = avant[i].nb; }); } };
  const calcul = (/** @type {any} */ v) => (v && !v.erreur ? v : null);
  sur(() => {
    const A = calcul(F.acquisitions); if (!A || !Array.isArray(A.acquisitions)) return;
    const N = naturesDuFec(fec, an, journauxOuverture), ouv = new Set(journauxOuverture), nat = (/** @type {any} */ a) => N.parCle.get(String(a.cle)), duFec = A.acquisitions.filter((/** @type {any} */ a) => a && a.source === 'fec');
    const achats = duFec.filter((/** @type {any} */ a) => nat(a) === 'achat'), charges = (fec || []).filter((l) => l && /^6[0-5]/.test(String(l.compte)) && !ouv.has(l.journal) && String(l.date || '').startsWith(`${an}-`) && l.debit - l.credit > 0);
    const seuls = achats.filter((/** @type {any} */ a) => (a.raisons || []).includes('double-passage-charge')), groupes = chargesGroupees(achats.filter((/** @type {any} */ a) => !seuls.includes(a)), charges);
    const doubles = new Set([...seuls, ...groupes.flatMap((g) => g.achats)]), estAchat = (/** @type {any} */ c) => c.nature === 'achat';
    const colonne = (/** @type {any} */ a) => ((ligneImmobilisation(String(a.compte), regles.immobilisations || []) || { cases: [] }).cases || [])[1];
    for (const k of new Set(achats.map(colonne).filter(Boolean))) ajouter(cas('2033-C', k), resumeAchats(achats.filter((/** @type {any} */ a) => colonne(a) === k), doubles, A.completude), estAchat);
    const bilan = achats.filter((/** @type {any} */ a) => /^2[1-7]/.test(String(a.compte)) && colonne(a));
    if (bilan.length) ajouter(cas('2033-A', '028'), resumeAchats(bilan, doubles, A.completude), estAchat);
    for (const a of duFec) if (nat(a) === 'apport' && a.terrain && (a.raisons || []).includes('terrain-acte-absent')) ajouter(cas('2033-C', colonne(a)), 'terrain : aucun acte lu ne donne sa valeur', (c) => c.nature === 'apport');
    /** @type {Map<string, string[]>} */ const parCase = new Map();
    const dire = (/** @type {any} */ l, /** @type {any[]} */ xs) => { const r = l && (regles.resultat || []).find((/** @type {any} */ y) => y.p.some((/** @type {string} */ p) => String(l.compte).startsWith(p))); if (!r) return;
      const t = parCase.get(r.case) || []; t.push(xs.length > 1 ? `${xs.map((x) => euros(x.montant)).join(' + ')} €, réunis en une écriture de ${euros(l.debit - l.credit)} € (compte ${l.compte})` : `${euros(xs[0].montant)} € (compte ${l.compte})`); parCase.set(r.case, t); };
    for (const a of seuls) dire((fec || []).find((l) => l && l.cle === a.double_passage), [a]);
    for (const g of groupes) dire(g.ligne, g.achats);
    for (const [k, t] of parCase) ajouter(cas('2033-B', k), `achats immobilisés peut-être passés aussi en charge ici : ${t.join(' ; ')} : à prouver, à ne compter qu’une fois`, 'fin');
  });
  sur(() => {
    const s = (calcul(F.dotations) || {}).sommes, x = cas('2033-B', '254'), i = x ? x.causes.findIndex((/** @type {any} */ c) => /^somme des écritures du cabinet non expliquée/.test(c.cause)) : -1;
    if (!s || !x || ![s.total, s.prouve, s.a_prouver, s.egal_cabinet].every(n)) return;
    const vus = new Set((F.dotations.lignes || []).flatMap((/** @type {any} */ y) => y.raisons || [])), motifs = [vus.has('duree-non-sourcee') && 'durées sans source lue', vus.has('mise-en-service-a-prouver') && 'mises en service sans pièce'].filter(Boolean);
    const cause = `dotations recalculées : ${euros(s.prouve)} € prouvés sur ${euros(s.total)} €${n(F.dotations.cabinet) ? ` (cabinet : ${euros(F.dotations.cabinet)} €)` : ''} ; ${euros(s.egal_cabinet)} € égaux au cabinet sur ses propres valeurs et durées (pas une preuve) ; ${euros(s.a_prouver)} € à prouver${motifs.length ? ` (${motifs.join(', ')})` : ''} ; sortie d’un bien remplacé ou cédé en cours d’exercice : non traitée par ce calcul`;
    if (i >= 0) x.causes = x.causes.map((/** @type {any} */ c, /** @type {number} */ j) => (j === i ? { ...c, cause } : c)); else ajouter(x, cause, () => true);
  });
  sur(() => {
    const d = calcul(F.dettes_cloture), x = cas('2033-A', '166'); if (!d || !x || !Array.isArray(d.comptes)) return;
    const ts = d.comptes.filter((/** @type {any} */ c) => n(c.ecart) && c.ecart !== 0 && n(c.fec) && n(c.calcul)).map((/** @type {any} */ c) => `compte ${c.compte} : ${euros(c.fec)} € au cabinet, ${euros(c.calcul)} € au calcul de l’appli (${[...new Set((c.causes || []).map((/** @type {any} */ y) => String(y.cause)))].join(' ; ')})`);
    if (ts.length) ajouter(x, `${ts.join(' ; ')} ; calcul provisoire : d’autres dettes peuvent manquer`, () => true);
  });
  sur(() => ajouter(cas('2033-B', '244'), raisonImpots(F.impots)));
  sur(() => ajouter(cas('2033-B', '294'), raisonCourus(courus), 'fin'));
  sur(() => {
    const l = calcul(limite); if (!l || !Array.isArray(l.cases)) return;
    for (const c of l.cases) if (n(c.ecart) && c.ecart !== 0 && n(c.selon_texte) && n(c.depose)) {
      const pourquoi = (Array.isArray(c.causes) ? c.causes : []).map((/** @type {string} */ y) => CAUSES_39C[y] || y).join(' ; ');
      ajouter(cas(/^39C/.test(c.case) ? '39C' : '2033-B', c.case), `selon le texte (CGI art. 39 C) : ${entier(c.selon_texte)} € et non ${entier(c.depose)} € déposés, écart ${entier(c.ecart)} € : à trancher${pourquoi ? ` (${pourquoi})` : ''}`, () => true);
    }
  });
  return out;
}

/** lot A26j-9 : mots internes d'une raison, liste fermée de formes [forme, remplacement] ; le reste reste mot pour mot */
const INTERNES = /** @type {[RegExp, string][]} */ ([[/\blot [A-Z]+-?\w+ \(\d\d\/\d\d\/\d{4}\) : /g, ''], [/ \((?:détail hors dépôt : |étape \d+, |compta\/)[^()\s]+\.(?:md|json)\)/g, ''],
  [/ \(config quotesParts › [\w-]+\)/g, ''], [/\(config quotesParts › [\w-]+ : /g, '(']]);
export const enClair = (/** @type {string} */ t) => INTERNES.reduce((s, [forme, par]) => s.replace(forme, par), t);
const clair = (/** @type {any} */ x) => (Array.isArray(x.causes) && x.causes.some((/** @type {any} */ c) => c && typeof c.cause === 'string' && enClair(c.cause) !== c.cause)
  ? { ...x, causes: x.causes.map((/** @type {any} */ c) => (c && typeof c.cause === 'string' ? { ...c, cause: enClair(c.cause) } : c)) } : x);

/** lot A26j-9 : intérêts courus à la clôture (interets-courus.js), dits en 294, jamais ajoutés ; null = rien de sûr à dire @param {any} c */
function raisonCourus(c) {
  if (!c || c.erreur || !n(c.total_lu) || !n(c.fec) || !n(c.ecart) || !Array.isArray(c.manquants) || (c.ecart === 0 && c.complet === true)) return null;
  const incomplet = c.complet === true ? '' : ` ; total incomplet${c.ecart === 0 ? ', égalité provisoire' : ''}${c.manquants.length ? `, à prouver aussi : ${c.manquants.join(', ')}` : ''}`;
  return `intérêts courus au 31 décembre : ${euros(c.total_lu)} € calculés au prorata des jours et de la part du bien d’après les tableaux de prêt, ${euros(c.fec)} € au cabinet (comptes 1648 et 1688)${incomplet} ; ni prouvés ni ajoutés au montant de cette case ; l’effet sur l’année demande aussi les intérêts courus de l’an dernier`;
}

/** la liasse assemblée, avec ses calculs déjà faits (fin_lmnp, limite_39c, interets_courus), avant son rangement en base @param {any} l @param {{ fec: any[], an: number, journauxOuverture: string[], regles: any }} e */
export const completerLiasse = (l, e) => Object.assign(l, { cases: completerRaisons(l.cases, { ...e, fin: l.fin_lmnp, limite: l.limite_39c, courus: l.interets_courus }).map(clair) });
