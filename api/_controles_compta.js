// Contrôles bloquants des déclarations (05/12/2026, lot 2 de l'étape 6 ; docs/SPECIFICATIONS-COMPTA.md RL9, RL10, RL16, RP8).
// Chaque contrôle rend { code, nom, ok, bloquant } : ok = false et bloquant = true empêche la signature de la feuille de contrôle.
// Règles pures, sans réseau (tests/controles-compta.test.js). Montants de la liasse en centimes, cases de la 2042 en euros.

import { SOCIETE_GERANT } from './_config.js';
import { centimesFiscaux, eurosFiscaux, nombreFiscal, valeurFiscale } from './_fiscalite.js';
const euros = (c) => (c / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';

/**
 * L7 : terrain jamais amorti (CP19) ; l'amortissement ne crée pas de déficit, art. 39 C (CP20) ; composants d'un bien = prix
 * d'achat hors terrain (RL9, écart de plus d'1 € bloque ; prix non renseigné = à renseigner, bloquant à la clôture : 06/12, L7).
 * @param {{ dotationsParCategorie?: Record<string, number>, avant: number, apresAmort: number, ard?: { utilise?: number },
 *   composants?: Record<string, number>, prixHorsTerrain?: Record<string, number> }} x
 *   avant : recettes − charges ; apresAmort : résultat fiscal après amortissements de l'année et reports utilisés (352 − 354)
 */
export function controlesAmortissement(x) {
  const res = [];
  const terrain = (x.dotationsParCategorie || {}).Terrains || 0;
  res.push({ code: 'terrain_amorti', nom: terrain ? `Un terrain est amorti (${euros(terrain)}) : un terrain ne s'amortit jamais` : 'Aucun terrain amorti', ok: !terrain, bloquant: true });
  const avant = Number(x.avant) || 0, apres = Number(x.apresAmort) || 0, ardUtilise = Number(x.ard && x.ard.utilise) || 0;
  const okDeficit = avant >= 0 ? apres >= 0 : apres === avant && ardUtilise === 0;
  res.push({ code: 'amortissement_cree_deficit', nom: okDeficit ? 'L\'amortissement ne crée pas de déficit (art. 39 C)' : `L'amortissement crée un déficit : résultat avant amortissement ${euros(avant)}, après ${euros(apres)} (art. 39 C)`, ok: okDeficit, bloquant: true });
  const prix = x.prixHorsTerrain || {};
  for (const [bien, total] of Object.entries(x.composants || {})) {
    if (prix[bien] == null) { res.push({ code: 'prix_a_renseigner', nom: `${bien} : prix d'achat hors terrain à renseigner, composants non vérifiés`, ok: false, bloquant: true }); continue; } // 06/12 (L7) : jamais vert sans prix
    const ecart = total - prix[bien];
    res.push({ code: 'composants_prix', nom: `${bien} : composants ${euros(total)} ${Math.abs(ecart) > 100 ? '≠' : '='} prix hors terrain ${euros(prix[bien])}`, ok: Math.abs(ecart) <= 100, bloquant: true });
  }
  return res;
}

/**
 * P6 : la case 5NA (bénéfice) ou 5NY (déficit) de la 2042 C PRO = résultat de la ligne 7 de la 2031 (avant déficits passés).
 * Les impôts arrondissent à l'euro : un écart d'1 € ou plus bloque.
 * @param {{ benefice: number, deficit: number }} d2031 centimes
 * @param {Record<string, any>} cases cases déclarées (euros)
 */
export function controle2042CPro(d2031, cases) {
  const attendu = (Number(d2031.benefice) || 0) - (Number(d2031.deficit) || 0);
  const declare = ((Number(cases && cases['5NA']) || 0) - (Number(cases && cases['5NY']) || 0)) * 100;
  const ok = Math.abs(declare - attendu) < 100;
  return { code: 'cpro_2031', nom: ok ? `2042 C PRO (5NA/5NY) = 2031 ligne 7 (${euros(attendu)})` : `2042 C PRO ${euros(declare)} ≠ 2031 ligne 7 ${euros(attendu)}`, ok, bloquant: true };
}

/**
 * P5 (CP29) : un compte déclaré sur le 3916 l'an passé qui n'est plus à déclarer cette année doit avoir une preuve de clôture
 * (compte clos avant l'année avec preuveCloture). Sinon alerte bloquante : 1 500 € d'amende par compte oublié (750 € en actifs numériques).
 * @param {string[]|undefined} declaresPrec noms déclarés l'an passé
 * @param {{ nom: string, ouvert?: number, clos?: number, aDeclarer?: boolean, crypto?: boolean, preuveCloture?: string }[]} comptes
 * @param {number} an
 */
export function disparus3916(declaresPrec, comptes, an) {
  const mot = (s) => String(s || '').trim().split(/[\s(]/)[0].toLowerCase();
  const liste = comptes || [];
  return (declaresPrec || []).map((n) => {
    const c = liste.find((x) => mot(x.nom) === mot(n));
    const actif = c && c.aDeclarer && (c.ouvert == null || c.ouvert <= an) && (c.clos == null || c.clos >= an);
    if (actif) return { code: '3916_suivi', nom: `${n} : déclaré en ${an - 1}, toujours sur la liste ${an}`, ok: true, bloquant: true };
    if (c && c.clos != null && c.clos < an && c.preuveCloture) return { code: '3916_clos', nom: `${n} : clos en ${c.clos} (preuve : ${c.preuveCloture})`, ok: true, bloquant: true };
    return { code: '3916_disparu', nom: `${n} : déclaré en ${an - 1}, absent de ${an} sans preuve de clôture (amende ${eurosFiscaux('amendesComptesEtranger', c && c.crypto ? 'compteActifsNumeriques' : 'compteBancaire')} si oublié)`, ok: false, bloquant: true };
  });
}

/**
 * L13 (RL18, CP22, CP23) : seuils de la location meublée.
 * LMP si les recettes meublées du foyer DÉPASSENT 23 000 € ET dépassent les autres revenus d'activité du foyer (CGI art. 155, IV) :
 * passage en LMP = bloquant (autre régime). Relecture du 06/12 (décision G3) : au-dessus de 23 000 €, autres revenus de l'année
 * inconnus = bloquant aussi (« LMP impossible à exclure »). Résidence principale louée : limite par bien (config/lmnp.json ›
 * biens[].nuitsMax, 120 par défaut, la commune peut l'abaisser à 90 : loi du 19/11/2024) ; jusqu'à limite − 20 = ok, au-dessus =
 * alerte mineure, au-delà de la limite = bloquant. Nuits inconnues = à renseigner (ok = false, non bloquant), jamais caché.
 * @param {{ recettesMeublees: number, autresRevenusActivite?: number|null, autresRevenusAnPasse?: number|null, nuitsResidencePrincipale?: number|null, bienRP?: string, nuitsMax?: number, nuitsMaxConfirme?: boolean }} x
 *   recettes et revenus en centimes ; autresRevenusAnPasse : indication seulement (jamais utilisée pour trancher)
 */
const NUITS_MARGE = 20; // alerte 20 nuits avant la limite : choix d'affichage, pas une loi
export function controlesSeuils(x) {
  /** @type {{ code: string, nom: string, ok: boolean, bloquant: boolean, bien?: string }[]} */
  const res = [];
  const r = Number(x.recettesMeublees) || 0, autres = x.autresRevenusActivite == null ? null : Number(x.autresRevenusActivite);
  const lmp = eurosFiscaux('statutLoueurMeuble', 'seuilRecettes'); // jamais seuilAffiliation (cotisations sociales), même montant aujourd'hui
  if (r <= centimesFiscaux('statutLoueurMeuble', 'seuilRecettes')) res.push({ code: 'lmnp', nom: `LMNP : recettes meublées ${euros(r)} ≤ ${lmp}`, ok: true, bloquant: true });
  else if (autres == null || !Number.isFinite(autres)) {
    const prec = x.autresRevenusAnPasse == null ? '' : ` ; l'an passé : ${euros(x.autresRevenusAnPasse)}${r > x.autresRevenusAnPasse ? ', les recettes les dépassent' : ''}`;
    res.push({ code: 'lmp_a_verifier', nom: `Recettes meublées ${euros(r)} > ${lmp} : LMP impossible à exclure : renseigner les autres revenus d'activité du foyer de l'année (LMP si les recettes les dépassent${prec})`, ok: false, bloquant: true });
  }
  else if (r > autres) res.push({ code: 'lmp', nom: `Passage en LMP : recettes meublées ${euros(r)} > ${lmp} et > autres revenus d'activité ${euros(autres)} (CGI art. 155, IV) : autre régime, ne pas déclarer en LMNP`, ok: false, bloquant: true });
  else res.push({ code: 'lmnp', nom: `LMNP : recettes meublées ${euros(r)} > ${lmp} mais ≤ autres revenus d'activité ${euros(autres)}`, ok: true, bloquant: true });
  const bien = x.bienRP || 'la résidence principale', n = x.nuitsResidencePrincipale, avant = res.length;
  const lu = Number(String(x.nuitsMax ?? '').trim()), max = String(x.nuitsMax ?? '').trim() !== '' && Number.isInteger(lu) && lu > 0 ? lu : valeurFiscale('nuitsResidencePrincipale', 'maximum'), alerte = Math.max(0, max - NUITS_MARGE); // « 90 » écrit en texte = 90
  const commune = x.nuitsMaxConfirme ? '' : ` ; à vérifier : la commune a-t-elle abaissé la limite à ${nombreFiscal('nuitsResidencePrincipale', 'minimumCommune')} nuits (loi du 19/11/2024) ?`;
  if (n == null || String(n).trim() === '' || !Number.isFinite(Number(n))) res.push({ code: 'nuits_a_renseigner', nom: `${bien} : nombre de nuits louées de l'année à renseigner (${max} au plus${commune})`, ok: false, bloquant: false });
  else if (n > max) res.push({ code: 'nuits_depassees', nom: `${bien} : ${n} nuits louées, plus de ${max} pour la résidence principale`, ok: false, bloquant: true });
  else if (n > alerte) res.push({ code: 'nuits_alerte', nom: `${bien} : ${n} nuits louées, plus de ${alerte} (maximum ${max}${commune})`, ok: false, bloquant: false });
  else res.push({ code: 'nuits_ok', nom: `${bien} : ${n} nuits louées (${max} au plus${commune})`, ok: true, bloquant: true });
  res.slice(avant).forEach((c) => { c.bien = bien; });
  // CFE (L13) : cotisation minimum non due si recettes ≤ 5 000 € (CGI art. 1647 D, I) ; au-dessus, avis à prendre et charge à compter
  const cfe = eurosFiscaux('cfeMinimum', 'seuilRecettes');
  if (r <= centimesFiscaux('cfeMinimum', 'seuilRecettes')) res.push({ code: 'cfe_exoneree', nom: `CFE : recettes ${euros(r)} ≤ ${cfe}, pas de cotisation minimum (CGI art. 1647 D)`, ok: true, bloquant: false });
  // D106 (B7) : phrase sans signe « > » ; espace normale dans le montant (l'espace fine ne s'affichait pas)
  else res.push({ code: 'cfe_due', nom: `CFE due : recettes de ${euros(r).replace(/\u202f/g, ' ')}, au-dessus du seuil de ${cfe} ; avis de l'année dans l'espace professionnel impots.gouv, à payer avant le 15/12`, ok: false, bloquant: false });
  return res;
}

/**
 * Autres revenus d'activité du foyer (centimes) pour le seuil LMP (art. 155, IV : salaires, rémunérations de gérant, BIC, BNC, BA
 * professionnels ; jamais la location meublée elle-même) : lignes des revenus de l'année (config/perso.json › anneeAAAA.revenus),
 * sinon cases de la 2042. Un montant saisi à 0 vaut 0 ; null seulement si rien n'est connu.
 * @param {any} perso PERSO[`annee${an}`]
 */
const ACTIVITE = /salaire|g[ée]rant|traitements et salaires|\bbic\b|\bbnc\b|\bba\b|b[ée]n[ée]fices? (industriels|non commerciaux|agricoles)/i;
const PAS_ACTIVITE = /meubl|lmnp|\blmp\b|non[- ]pro|\b5n[ay]\b/i; // 2e relecture : BIC non professionnels, 5NA/5NY, meublé exclus
const CASES_ACTIVITE = ['1AJ', '1BJ', '1GB', '1HB', '5KC', '5KO', '5KP', '5HQ', '5QC', '5HC', '5HO']; // cases BIC/BNC/BA à confirmer sur la notice
// 07/12 (L13, DC24 ; relecture M8) : revenus de gérant de FCI CALCULÉS sur le FEC FCI de l'année (perso.fecFCI = { comptes, clos },
// posé par chiffresLMNP), seulement s'il est CLOS (exercice arrêté) : compte 644 seul (rémunération ; les cotisations 646 sont
// déductibles), sauf source fiscale écrite (perso.comptesRevenusGerant = { comptes: ['644', '646'], source }) ; les lignes saisies
// « gérant » de FCI sont alors écartées (même revenu, jamais compté deux fois). 3e relecture (M3) : seules les lignes CONNUES de FCI
// sont écartées (« case 1GB », le mot FCI, ou un libellé de perso.libellesGerantFCI) ; une ligne qui nomme une AUTRE société
// (« gérant SARL Dupont », « Gérant SCI Les Pins ») est gardée ; toute autre ligne « gérant / président / salaire / rémunération »
// est gardée mais « à confirmer » (FCI ou autre activité ?), jamais retirée ni comptée en silence. FEC pas clos : saisie gardée,
// « à confirmer ».
const NOM_G = SOCIETE_GERANT ? SOCIETE_GERANT.court.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : '(?!)'; // 07/12 (T13) : société du gérant (config/gestion.json)
const AUTRE_SOCIETE = new RegExp(`\\b(?:soci[ée]t[ée]|SAS|SASU|SARL|EURL|SCI|SA)\\s+(?:de\\s+|d['’])?(?!${NOM_G}\\b)(?!\\d+\\b)(?!(?:de|du|sa|son|ses|soci[ée]t[ée])\\b)[a-z0-9][\\w&.'-]*`, 'i');
const TYPE_GERANT = /g[ée]rant|pr[ée]sident|salaire|r[ée]mun[ée]ration/i;
/** Ligne de revenu de type gérant : « gerant » (connue de la société du gérant), « autre » (autre société nommée), « douteux », ou null.
 * @param {string} l @param {any} perso */
function classeGerant(l, perso) {
  if (!TYPE_GERANT.test(l)) return null;
  const connus = (perso && Array.isArray(perso.libellesGerantFCI) ? perso.libellesGerantFCI : []).map((x) => String(x).trim().toLowerCase());
  if (/case\s*1GB/i.test(l) || new RegExp(`\\b${NOM_G}\\b`, 'i').test(l) || connus.includes(l.trim().toLowerCase())) return 'gerant';
  return AUTRE_SOCIETE.test(l) ? 'autre' : 'douteux';
}
/** Comptes du revenu de gérant : 644 seul, sauf source fiscale écrite. @param {any} perso */
const comptesGerant = (perso) => { const c = perso && perso.comptesRevenusGerant; return c && Array.isArray(c.comptes) && c.comptes.length && String(c.source || '').trim() ? c.comptes.map(String) : ['644']; };
/** Origine des autres revenus d'activité : « fec » (FEC FCI clos), « saisie », « à confirmer » (FEC pas clos : saisie gardée). @param {any} perso */
export function origineAutresRevenus(perso) {
  const f = perso && perso.fecFCI;
  if (f && f.comptes && f.clos) {
    const douteux = (perso.revenus || []).map((l) => String((l && l.libelle) || '')).filter((l) => ACTIVITE.test(l) && !PAS_ACTIVITE.test(l) && classeGerant(l, perso) === 'douteux');
    if (douteux.length) return { origine: 'à confirmer', comptes: comptesGerant(perso), douteux, raison: `ligne(s) saisie(s) à vérifier (rémunération de ${SOCIETE_GERANT ? SOCIETE_GERANT.court : "la société"}, déjà prise dans le FEC, ou d'une autre activité ?) : ${douteux.map((l) => `« ${l} »`).join(', ')} ; comptée(s) en attendant` };
    return { origine: 'fec', comptes: comptesGerant(perso) };
  }
  if (f && f.comptes) return { origine: 'à confirmer', raison: `FEC ${SOCIETE_GERANT ? SOCIETE_GERANT.court : "la société"} de l'année pas clos : revenus de gérant à confirmer à la clôture (saisie gardée : ${autresRevenusActivite(perso) == null ? 'aucune' : euros(/** @type {number} */ (autresRevenusActivite(perso)))})` };
  return { origine: 'saisie' };
}
export function autresRevenusActivite(perso) {
  if (!perso) return null;
  const nombre = (v) => v !== '' && v != null && Number.isFinite(Number(v));
  const fec = perso.fecFCI && perso.fecFCI.comptes && perso.fecFCI.clos ? perso.fecFCI.comptes : null;
  const cg = comptesGerant(perso);
  const gerant = fec ? Object.entries(fec).filter(([n]) => cg.some((x) => n.startsWith(x))).reduce((s, [, c]) => s + (c.debit - c.credit), 0) : null;
  const lignes = (perso.revenus || []).filter((l) => ACTIVITE.test(l.libelle || '') && !PAS_ACTIVITE.test(l.libelle || '') && nombre(l.montant) && Number(l.montant) >= 0 && !(gerant != null && classeGerant(String(l.libelle || ''), perso) === 'gerant'));
  if (gerant != null) return gerant + lignes.reduce((s, l) => s + Math.round(Number(l.montant) * 100), 0);
  if (lignes.length) return lignes.reduce((s, l) => s + Math.round(Number(l.montant) * 100), 0);
  const c = (perso.cases2042 && perso.cases2042.cases) || {};
  const k = CASES_ACTIVITE.filter((x) => nombre(c[x]));
  return k.length ? k.reduce((s, x) => s + Math.round(Number(c[x]) * 100), 0) : null;
}

/**
 * Nuits louées d'un bien dans l'année, lues dans les lignes de recettes comptées : « 1 nuit », « 12 nuits », « 3 nuitées »,
 * « nuits : 12 » ; tous les nombres d'une ligne s'additionnent (« 5 nuits + 7 nuits » = 12). Une seule ligne comptée du bien sans
 * ses nuits suffit à rendre null (à renseigner) : jamais un total partiel, jamais 0 inventé.
 * @param {any[]} recettes @param {RegExp} bienRe
 */
export function nuitsDuBien(recettes, bienRe) {
  // 2e relecture : l'objet d'abord, sinon la remarque (jamais les deux : le même nombre y est souvent répété) ; « 2026 nuits » ou
  // un nombre de 366 ou plus n'est pas un nombre de nuits ; « Oui (50 %) » est une ligne comptée
  const nombres = (t) => [...String(t || '').matchAll(/(?<![\d.,])(\d{1,4})\s*nuit(?:s|[ée]es?)?(?![a-z])/gi), ...String(t || '').matchAll(/nuit(?:s|[ée]es?)?\s*:\s*(\d{1,4})(?![\d.,])/gi)].map((m) => Number(m[1])).filter((v) => v < 366);
  let n = 0, lignes = 0;
  for (const r of recettes || []) {
    if (!bienRe.test(String(r.Bien || '')) || !/^oui\b/i.test(String(r['Compté'] || '').trim())) continue;
    lignes++;
    const o = nombres(r.Objet), nb = o.length ? o : nombres(r.Remarque);
    if (!nb.length) return null;
    n += nb.reduce((s, v) => s + v, 0);
  }
  return lignes ? n : null;
}

/**
 * Seuils de l'année pour l'outil LMNP (chiffresLMNP) : recettes comptées (centimes), autres revenus de l'année et de l'an passé
 * (config/perso.json), nuits de la résidence principale (bien marqué residencePrincipale dans config/lmnp.json) lues dans les recettes.
 * @param {number} recettesMeublees @param {any[]} recettes lignes du registre @param {any} perso PERSO @param {number} an @param {any[]} [biens]
 */
export function seuilsLMNP(recettesMeublees, recettes, perso, an, biens = []) {
  const p = perso || {}, rp = (biens || []).find((b) => b.residencePrincipale), nom = rp ? rp.nomCourt || rp.nom : 'la résidence principale';
  const re = new RegExp(nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[- ]/g, '[- ]?'), 'i');
  const lignes = (recettes || []).map((r) => ({ ...r, Bien: String(r.Bien || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '') }));
  const res = controlesSeuils({ recettesMeublees, autresRevenusActivite: autresRevenusActivite(p[`annee${an}`]), autresRevenusAnPasse: autresRevenusActivite(p[`annee${an - 1}`]), nuitsResidencePrincipale: nuitsDuBien(lignes, re), bienRP: nom, nuitsMax: rp && rp.nuitsMax, nuitsMaxConfirme: !!(rp && rp.nuitsMaxConfirme) });
  const o = origineAutresRevenus(p[`annee${an}`]); // 07/12 (M8) : FEC FCI pas clos = autres revenus « à confirmer », jamais tranchés en silence
  if (o.origine === 'à confirmer') res.push({ code: 'autres_revenus_a_confirmer', nom: `Autres revenus d'activité ${an} : ${o.raison}`, ok: false, bloquant: false });
  return res;
}
