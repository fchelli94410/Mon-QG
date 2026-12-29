// Lot FCI-78-achats-1 (29/12/2026, fiche docs/lancements/LOT-FCI-78-achats-1.json, avis avant code « pro » : M1 à M6, F1) : journal
// des achats d'une société, à la date de FACTURE (engagement), depuis les factures d'achat lues en base (jeu de l'entrée « achats »,
// chargeur api/_compta_achats_journal.js). Fonctions pures ; aucune donnée réelle dans ce fichier : comptes, journaux, tiers et
// motifs de lignes viennent du réglage « achats » de l'entité (config/journal-entites.json).
//   - une écriture AC par facture saine de l'exercice : charge par ligne imprimée (table fermée motif → compte du fournisseur, jambe
//     « à prouver » tant que ce classement n'est pas jugé, M3), TVA imprimée au compte d'attente (subdivision de 4458), 401 du
//     fournisseur au crédit, auxiliaire pris dans la même table que la ligne de banque (aux_libelle, M5) ; TVA et 401 « à prouver »
//     tant que la règle citée par A.regle (config/decisions-compta.json) n'a pas le verdict « pro » ;
//   - aucune écriture (statut « à prouver ») : jeu absent, non lu ou incomplet, facture avec raison du lecteur, avoir, autre exercice,
//     n° lu deux fois, montant ou ligne non lus, sommes fausses, fournisseur ou motif de ligne sans réglage ; copie : comptée une fois ;
//   - lignes de banque gardées par journal-entite.js (débit relié pour la TVA seulement) : levées seulement si toutes leurs factures
//     sont écrites (ici ou par le chemin fnp-tva, M4), au même auxiliaire, et si la ligne est encore dans l'état de la garde (M1) ;
//     écriture fnp-tva reconnue par son n° ET son fournisseur (auxiliaire et TTC de sa jambe 401) ; sa TVA n'est jamais virée d'ici :
//     elle est au compte d'attente du chemin fnp-tva, pas à celui des achats (relecture « non », GRAVE 1) ;
//   - TVA virée de l'attente vers le déductible à la date de la ligne levée, si la règle de déduction de la case de TVA l'accepte
//     (ca3-entite.js › achatRefus, seul calcul, M2) ; toujours « à prouver » tant que CGI 269-2-c et 271-I-2 ne sont pas recopiés ;
//   - aucun règlement écrit ici : la ligne de banque débite déjà le 401 du fournisseur (règle de classement de l'entité).
// Lot FCI-78-achats-2 (29/12/2026, fiche docs/lancements/LOT-FCI-78-achats-2.json, avis avant code « pro » M1 à M6 ; règle 2 de
// l'utilisateur du 28/12/2026 : prouvé = document ET paiement en banque au centime) :
//   - une ligne gardée n'est levée que si |montant| = somme des TTC de ses factures, au centime (M3, revérifié ici) ;
//   - jambes 401 et TVA en attente posées « à prouver », puis, APRÈS la boucle des lignes de banque, « prouve » seulement si la règle
//     est « pro », sans avoir douteux, et si la facture est SEULE payée par une ligne levée (condition d'entite-achat-paye-1,
//     journal-entite.js › achatsPayes, reprise sans la recoder : une ligne de banque par écriture AC, débit = crédit) ; sinon la
//     raison dit ce que le code voit : aucun paiement relié dans l'exercice, ligne <id> non levée, ou ligne <id> pour plusieurs
//     factures ; jamais « non payée » ;
//   - écritures AC à la source « achat-<n°> » (SOURCE_AC) : achatsPayes les juge après relierReglements et peut seulement retirer un
//     « prouvé » (ligne non reliée, autre auxiliaire, autre montant).
import { empreinteTva } from './achats-entite.js';
import { CHOIX_CONFIG } from './don-fait.js';

export const VERSION_ACHATS_JOURNAL = 'achats-journal-2'; // 2 : prouvé seulement si payée et reliée au centime (FCI-78-achats-2)
/** source des écritures AC de ce module (« achat-<n°> ») : reconnue par journal-entite.js › achatsPayes */
export const SOURCE_AC = 'achat-';
export const RAISONS_AC = {
  nonLus: 'factures d\'achat non lues : aucune écriture AC',
  incomplet: 'jeu des factures d\'achat incomplet : aucune écriture AC',
  charge: 'à prouver : compte choisi comme le cabinet, règle de classement non jugée',
  avant: 'prestation d\'une période close avant le premier jour de l\'exercice : à rapprocher du 408 de l\'ouverture extourné',
  apres: 'prestation d\'une période finissant après la clôture : charge constatée d\'avance possible',
  cgi: 'TVA virée au paiement : CGI art. 269-2-c et 271-I-2 non recopiés, à prouver',
  tiers: 'fournisseur sans réglage achats.tiers (n° de TVA lu hors des fournisseurs de l\'entrée « achats »)',
  alias: 'code auxiliaire du fournisseur absent de la table aux_libelle',
  motif: 'libellé de ligne non réglé (aucun motif ou plusieurs motifs de la table du fournisseur)',
  lecture: 'n°, date, montants ou lignes de la facture non lus',
  somme: 'lignes différentes du HT, ou HT + TVA différent du TTC',
  exercice: 'facture datée d\'un autre exercice',
  avoir: 'avoir du fournisseur : aucune écriture (lot suivant)',
  avoirTouche: 'avoir du même fournisseur et du même total rangé : la facture peut être annulée',
  double: 'n° de facture lu deux fois chez ce fournisseur : aucune écriture',
  dette: 'dette au 31/12 à prouver : un débit du même fournisseur reste à prouver dans l\'exercice',
  tvaAttente: 'TVA de facture(s) sans paiement relié dans l\'exercice gardée au compte d\'attente au 31/12 ; le cabinet la déduit à la facture : écart avec son grand livre, à comparer',
  fnp: 'facture écrite par le chemin des factures à recevoir : sa TVA est restée au compte d\'attente de ce chemin, rien n\'est viré depuis l\'attente des achats',
  sansPaiement: 'aucun paiement relié dans l\'exercice' // lot FCI-78-achats-2 (M2) : aucune ligne de banque de l'exercice ne porte la facture dans ses clés de preuve
};
/** lot FCI-78-achats-2 (M2) : une ligne de banque porte la facture dans ses clés de preuve mais n'est pas levée @param {string} id */
export const raisonNonLevee = (id) => `paiement non relié : ligne de banque ${id} non levée`;
/** lot FCI-78-achats-2 : ligne levée qui paie plusieurs factures : aucune n'est payée seule au centime (achatsPayes) @param {string} id */
export const raisonPlusieurs = (id) => `paiement relié par la ligne de banque ${id} pour plusieurs factures : aucun paiement de cette seule facture au centime`;
const regleEnAttente = (/** @type {string} */ id) => `règle ${id} en attente (verdict d'un expert-comptable)`;
const num = (/** @type {any} */ x) => typeof x === 'string' && /^\d{6,}$/.test(x);
const entier = (/** @type {any} */ x) => Number.isSafeInteger(x);
const sansAccents = (/** @type {any} */ t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/**
 * Réglage « achats » d'une entité bien formé : liste vide = valide.
 * @param {any} A réglage @param {any} aux table aux_libelle de l'entité @param {any[]} fournisseurs entrée « achats » du classement
 * @returns {string[]}
 */
export function controlerReglageAchats(A, aux, fournisseurs) {
  /** @type {string[]} */ const err = [];
  if (!A || typeof A !== 'object') return ['réglage achats absent'];
  for (const k of ['journal', 'journal_tva']) if (!/^[A-Z0-9]{2,6}$/.test(String(A[k] || ''))) err.push(`achats.${k} : code de journal attendu`);
  for (const k of ['fournisseur', 'tva_attente', 'tva_deductible']) if (!num(A[k])) err.push(`achats.${k} : numéro de compte attendu`);
  if (num(A.tva_attente) && !/^4458/.test(A.tva_attente)) err.push('achats.tva_attente : subdivision de 4458 attendue');
  if (typeof A.regle !== 'string' || !A.regle) err.push('achats.regle : identifiant de règle attendu');
  const ids = new Set((fournisseurs || []).map((f) => f.id));
  if (!A.tiers || typeof A.tiers !== 'object' || !Object.keys(A.tiers).length) err.push('achats.tiers : au moins un fournisseur attendu');
  for (const [id, t] of Object.entries(/** @type {Record<string, any>} */ (A.tiers || {}))) {
    if (!ids.has(id)) err.push(`achats.tiers.${id} : fournisseur absent de l'entrée « achats » du classement`);
    if (!t || !aux || !aux.alias || !Object.hasOwn(aux.alias, t.alias)) err.push(`achats.tiers.${id} : alias absent de la table aux_libelle`);
    const ch = t && t.charges;
    if (!ch || typeof ch !== 'object' || !Object.keys(ch).length) err.push(`achats.tiers.${id}.charges : table motif → compte attendue`);
    else for (const [m, c] of Object.entries(ch)) {
      try { new RegExp(m, 'iu'); } catch { err.push(`achats.tiers.${id}.charges : motif illisible`); }
      if (!num(c) || !String(c).startsWith('6')) err.push(`achats.tiers.${id}.charges : compte de charge attendu`);
    }
  }
  return err;
}

/**
 * @param {{ an: number, A: any, alias: Record<string, string>, achats: any, lignes: any[], gardees: Map<string, { statut: string, raison: string | null }>,
 *   od: any[], aDeduire: (fs: any[], cles: string[], o: { fournisseurs: any[], comptees: Set<string> }) => string | null, choix?: any[],
 *   raisonGarde?: string, contre?: (l: any) => string }} e
 *   lignes : lignes de banque après options (contrepartie, auxiliaire) ; gardees : lignes mises « à prouver » par la garde de
 *   journal-entite.js (statut et raison du classement gardés) ; od : écritures déjà calculées (sources fnp-tva-<n°>) ;
 *   raisonGarde : raison posée par la garde (la ligne doit l'avoir encore pour être levée) ; contre : compte de contrepartie d'une ligne
 * @returns {{ od: any[], statuts: any[], levees: Set<string>, controle: { lu: boolean, factures: number, exercice: number, ecrites: number, a_prouver: number, reglees: number, tva_viree: number, dettes: number } }}
 */
export function ecrituresAchats({ an, A, alias, achats, lignes, gardees, od, aDeduire, choix = CHOIX_CONFIG, raisonGarde, contre = (l) => String(l.contre ?? '') }) {
  /** @type {any[]} */ const sortie = []; /** @type {any[]} */ const statuts = []; /** @type {Set<string>} */ const levees = new Set();
  const controle = { lu: false, factures: 0, exercice: 0, ecrites: 0, a_prouver: 0, reglees: 0, tva_viree: 0, dettes: 0 };
  const comptesTiers = (/** @type {any} */ t) => [String(A.fournisseur), ...new Set(Object.values((t && t.charges) || {}).map(String)), String(A.tva_attente)];
  const tous = [String(A.fournisseur), ...new Set(Object.values(A.tiers || {}).flatMap((t) => Object.values(/** @type {any} */ (t).charges || {}).map(String))), String(A.tva_attente)];
  if (!achats || !achats.lu) { statuts.push({ quoi: 'factures d\'achat', statut: 'a-prouver', raison: RAISONS_AC.nonLus, comptes: tous }); return { od: sortie, statuts, levees, controle }; }
  controle.lu = true;
  const factures = /** @type {any[]} */ (achats.factures || []).filter((f) => !f.copie);
  const dansAn = (/** @type {any} */ d) => typeof d === 'string' && d.startsWith(`${an}-`);
  controle.factures = factures.length;
  controle.exercice = factures.filter((f) => dansAn(f.date) && !f.autreExercice).length;
  if (!achats.complet) {
    statuts.push({ quoi: 'factures d\'achat', statut: 'a-prouver', raison: `${RAISONS_AC.incomplet}${achats.raison ? ` (${achats.raison})` : ''}`, comptes: tous });
    controle.a_prouver = controle.exercice;
    return { od: sortie, statuts, levees, controle };
  }
  const pro = (choix || []).some((c) => c && c.id === A.regle && c.verdict === 'pro');
  const parTva = new Map(/** @type {any[]} */ (achats.fournisseurs || []).map((f) => [f.tva_sha256, f.id]));
  // écritures du chemin fnp-tva : n° de la source ET fournisseur (auxiliaire et TTC de la jambe 401 au crédit), jamais le n° seul
  const deja = od.filter((x) => String(x.source || '').startsWith('fnp-tva-')).map((x) => ({ numero: String(x.source).slice('fnp-tva-'.length),
    tiers: /** @type {any[]} */ (x.lignes || []).filter((y) => String(y.compte) === String(A.fournisseur) && entier(y.credit) && y.credit > 0).map((y) => ({ aux: String(y.aux ?? ''), ttc: y.credit })) }));
  const parFnp = (/** @type {any} */ f, /** @type {string} */ aux) => deja.some((x) => x.numero === String(f.numero) && x.tiers.some((y) => y.aux === aux && y.ttc === f.ttc));
  /** @type {Set<string>} */ const fnpCles = new Set();
  const estAvoir = (/** @type {any} */ f) => /avoir/i.test(String(f.etiquette || '')) || (f.raisons || []).some((/** @type {string} */ r) => /\bavoir\b/.test(r)) || [f.ht, f.tva, f.ttc].some((x) => entier(x) && x < 0);
  const avoirs = factures.filter(estAvoir);
  const touchee = (/** @type {any} */ f) => avoirs.some((a) => a !== f && a.fournisseurTva === f.fournisseurTva && entier(a.ttc) && Math.abs(a.ttc) === f.ttc);
  /** @type {Map<string, number>} */ const numeros = new Map();
  for (const f of factures) { const k = `${f.fournisseurTva}|${f.numero}`; numeros.set(k, (numeros.get(k) || 0) + 1); }
  /** @type {Map<string, string>} */ const ecrites = new Map(); // clé du fait de la facture → auxiliaire (facture écrite, sans doute d'avoir)
  const parCle = new Map(factures.map((f) => [f.cle, f]));
  /** @type {{ f: any, aux: string, sur: boolean, jambes: any[] }[]} */ const posees = [];
  const pasEcrite = (/** @type {any} */ f, /** @type {string} */ raison, /** @type {any} */ t = null) => {
    if (dansAn(f.date) && !f.autreExercice) controle.a_prouver++;
    statuts.push({ quoi: `facture d'achat ${f.numero || '(n° non lu)'}`, statut: 'a-prouver', raison, comptes: t ? comptesTiers(t) : tous });
  };
  for (const f of factures) {
    const id = parTva.get(empreinteTva(f.fournisseurTva)), t = id ? (A.tiers || {})[id] : null;
    if (estAvoir(f)) { pasEcrite(f, RAISONS_AC.avoir, t); continue; }
    if ((f.raisons || []).length) { pasEcrite(f, (f.raisons || []).join(' ; '), t); continue; }
    if (f.autreExercice || (typeof f.date === 'string' && !dansAn(f.date))) { pasEcrite(f, RAISONS_AC.exercice, t); continue; }
    if (!f.numero || typeof f.date !== 'string' || ![f.ht, f.tva, f.ttc].every(entier) || !Array.isArray(f.lignes) || !f.lignes.length
      || !f.lignes.every((/** @type {any} */ l) => entier(l.ht) && typeof l.libelle === 'string')) { pasEcrite(f, RAISONS_AC.lecture, t); continue; }
    if (f.lignes.reduce((s, /** @type {any} */ l) => s + l.ht, 0) !== f.ht || f.ht + f.tva !== f.ttc) { pasEcrite(f, RAISONS_AC.somme, t); continue; }
    if (!t) { pasEcrite(f, RAISONS_AC.tiers); continue; }
    if (!alias || !Object.hasOwn(alias, t.alias)) { pasEcrite(f, RAISONS_AC.alias, t); continue; }
    if (/** @type {number} */ (numeros.get(`${f.fournisseurTva}|${f.numero}`)) > 1) { pasEcrite(f, RAISONS_AC.double, t); continue; }
    const aux = String(alias[t.alias]);
    if (parFnp(f, aux)) { ecrites.set(f.cle, aux); fnpCles.add(f.cle); continue; } // écrite par le chemin fnp-tva : jamais deux écritures (M4)
    const motifs = Object.entries(/** @type {Record<string, string>} */ (t.charges || {}));
    const comptes = f.lignes.map((/** @type {any} */ l) => { const ms = motifs.filter(([m]) => new RegExp(m, 'iu').test(sansAccents(l.libelle))); return ms.length === 1 ? String(ms[0][1]) : null; });
    if (comptes.some((/** @type {any} */ c) => c === null)) { pasEcrite(f, RAISONS_AC.motif, t); continue; }
    const douteuse = touchee(f), sur = pro && !douteuse;
    // lot FCI-78-achats-2 : jamais « prouve » ici ; le statut des jambes 401 et TVA est posé après la boucle des lignes de banque
    const rJambe = douteuse ? RAISONS_AC.avoirTouche : sur ? RAISONS_AC.sansPaiement : regleEnAttente(A.regle);
    const lignesEcr = f.lignes.map((/** @type {any} */ l, /** @type {number} */ i) => {
      const r = [douteuse ? RAISONS_AC.avoirTouche : RAISONS_AC.charge];
      if (typeof l.au === 'string' && l.au < `${an}-01-01`) r.push(`${RAISONS_AC.avant} (${l.au})`);
      if (typeof l.au === 'string' && l.au > `${an}-12-31`) r.push(`${RAISONS_AC.apres} (${l.au})`);
      return { compte: comptes[i], debit: l.ht, credit: 0, statut: 'a-prouver', raison: r.join(' ; '), preuve: f.cle };
    });
    /** @type {any[]} */ const jambes = [];
    if (f.tva) { const y = { compte: String(A.tva_attente), debit: f.tva, credit: 0, statut: 'a-prouver', raison: rJambe, preuve: f.cle }; lignesEcr.push(y); jambes.push(y); }
    const y401 = { compte: String(A.fournisseur), aux, debit: 0, credit: f.ttc, statut: 'a-prouver', raison: rJambe, preuve: f.cle };
    lignesEcr.push(y401); jambes.push(y401);
    posees.push({ f, aux, sur, jambes });
    sortie.push({ journal: String(A.journal), date: f.date, pieceDate: f.date, piece: String(f.numero), lib: 'Facture d\'achat (lue)', source: `${SOURCE_AC}${f.numero}`, statut: 'a-prouver', lignes: lignesEcr });
    controle.ecrites++;
    if (douteuse) statuts.push({ quoi: `facture d'achat ${f.numero}`, statut: 'a-prouver', raison: RAISONS_AC.avoirTouche, comptes: comptesTiers(t) });
    else ecrites.set(f.cle, aux);
  }
  // lignes de banque gardées : levées si toutes leurs factures sont écrites, au même auxiliaire, et la ligne encore dans l'état de la garde
  /** @type {Set<string>} */ const comptees = new Set();
  /** @type {Map<string, { id: string, factures: number }>} */ const payees = new Map(); // clé de facture → ligne levée qui la paie
  for (const l of lignes) {
    const id = String(l.id);
    if (!gardees.has(id) || l.statut !== 'a-prouver' || (raisonGarde !== undefined && l.raison !== raisonGarde)) continue;
    const cles = [...new Set(String(l.preuve || '').split(' ').filter(Boolean))];
    if (!cles.length || !cles.every((k) => ecrites.has(k) && ecrites.get(k) === String(l.aux || ''))) continue;
    const fs = cles.map((k) => parCle.get(k));
    // lot FCI-78-achats-2 (M3) : paiement au centime revérifié ici, sans se fier au seul classement
    if (!entier(l.montant) || Math.abs(l.montant) !== fs.reduce((s, /** @type {any} */ f) => s + f.ttc, 0)) continue;
    levees.add(id);
    for (const k of cles) payees.set(k, { id, factures: cles.length });
    controle.reglees += cles.length;
    const r = aDeduire(fs, cles, { fournisseurs: achats.fournisseurs || [], comptees });
    if (r) { statuts.push({ quoi: `TVA déductible de la ligne de banque ${id}`, statut: 'a-prouver', raison: `TVA déductible : ${r}`, comptes: [String(A.tva_attente), String(A.tva_deductible)] }); continue; }
    for (const k of cles) comptees.add(k);
    for (const f of fs) if (f.tva && fnpCles.has(f.cle)) {
      // TVA portée par l'écriture fnp-tva à son propre compte d'attente (montant éventuellement réduit de la part du 408) : jamais virée d'ici
      statuts.push({ quoi: `TVA de la facture d'achat ${f.numero} (ligne de banque ${id})`, statut: 'a-prouver', raison: RAISONS_AC.fnp, comptes: [String(A.tva_attente), String(A.tva_deductible)] });
    } else if (f.tva) {
      sortie.push({ journal: String(A.journal_tva), date: l.date, pieceDate: l.date, piece: String(f.numero), lib: 'TVA déductible au paiement (facture d\'achat)', source: `achat-tva-${f.numero}`, statut: 'a-prouver',
        lignes: [{ compte: String(A.tva_deductible), debit: f.tva, credit: 0, statut: 'a-prouver', raison: RAISONS_AC.cgi, preuve: `${f.cle} ${id}` },
          { compte: String(A.tva_attente), debit: 0, credit: f.tva, statut: 'a-prouver', raison: RAISONS_AC.cgi, preuve: `${f.cle} ${id}` }] });
      controle.tva_viree++;
    }
  }
  // lot FCI-78-achats-2 : statut des jambes 401 et TVA en attente posé APRÈS la boucle des lignes de banque (règle 2 : payée ET reliée
  // au centime) ; raison = ce que le code voit (ligne qui porte la facture dans ses clés de preuve, levée ou non), jamais « non payée »
  const porteuse = (/** @type {string} */ cle) => lignes.find((l) => !levees.has(String(l.id)) && String(l.preuve || '').split(' ').includes(cle));
  for (const { f, sur, jambes } of posees) {
    if (!sur) continue;
    const paye = payees.get(f.cle), autre = paye ? null : porteuse(f.cle);
    const raison = paye && paye.factures === 1 ? null
      : paye ? raisonPlusieurs(paye.id) : autre ? raisonNonLevee(String(autre.id)) : RAISONS_AC.sansPaiement;
    for (const y of jambes) { y.statut = raison === null ? 'prouve' : 'a-prouver'; y.raison = raison; }
  }
  // factures écrites sans paiement relié dans le journal : dette au 31/12 ; « à prouver » si un débit du même fournisseur reste à prouver
  const fourn = String(A.fournisseur);
  const douteux = lignes.filter((l) => l.montant < 0 && !levees.has(String(l.id)) && l.statut === 'a-prouver' && contre(l) === fourn);
  let tvaAttente = false;
  for (const { f, aux } of posees) {
    if (payees.has(f.cle)) continue;
    controle.dettes++;
    if (f.tva) tvaAttente = true;
    if (douteux.some((l) => !l.aux || String(l.aux) === aux)) statuts.push({ quoi: `dette fournisseur au 31/12 (facture ${f.numero})`, statut: 'a-prouver', raison: RAISONS_AC.dette, comptes: [fourn] });
  }
  if (tvaAttente) statuts.push({ quoi: 'TVA des achats en attente au 31/12', statut: 'a-prouver', raison: RAISONS_AC.tvaAttente, comptes: [String(A.tva_attente), String(A.tva_deductible)] });
  return { od: sortie, statuts, levees, controle };
}
