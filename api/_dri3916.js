// Déclaration des revenus des indépendants (DRI) et comptes à l'étranger (3916) du foyer (05/12, faille A07).
// DRI : cases DSAE, DSEC, DSAA de la déclaration en ligne (gérant majoritaire de FCI, affilié aux indépendants).
// 3916 : chaque compte ouvert, utilisé ou clos à l'étranger dans l'année est déclaré, et la case 8UU cochée (CGI art. 1649 A).
// Les montants viennent de config/perso.json (anneeAAAA.dri, anneeAAAA.d3916, anneeAAAA la plus récente.comptesEtranger) ; rien n'est inventé :
// un montant absent est signalé « à remplir ».

/** @typedef {{ nom: string, ok: boolean }} Controle */
/** @typedef {{ titre: string, detail: string }} Point */
import { tauxFiscal } from './_fiscalite.js';
import { disparus3916 } from './_controles_compta.js'; // 05/12 (P5, CP29) : compte de l'an passé disparu = bloquant
import { SOCIETE_GERANT, nomsSocietes, chiffresSociete } from './_config.js';
/** Config de la société qui rémunère le gérant (config/gestion.json › remunereGerant). */
const configGerant = () => /** @type {any} */ (SOCIETE_GERANT ? chiffresSociete(SOCIETE_GERANT.id) : null);
/** 08/12 (P4) : balance de clôture de l'année (config de cette société › liasse.annees.<an>.balance), sinon null. @param {number} an */
export const balanceCloture = (an) => { const c = configGerant(); return (c && c.liasse && c.liasse.annees && c.liasse.annees[String(an)] && c.liasse.annees[String(an)].balance) || null; };
/** @param {any} d @param {{ nom: string, ok: boolean }[]} ds */
const avecDisparus = (d, ds) => ({ ...d, controles: [...d.controles, ...ds.map((c) => ({ nom: c.nom, ok: c.ok }))] });
// 07/12 (P4) : d'où viennent DSEC et DSAA. FCI : SARL à gérant majoritaire, affilié aux indépendants, sans fiche de paie
// (docs/CONFIGURATION.md) ; plus de comptable dès 2026 (décision D01) : rien n'est demandé à Fideliance.
const G = SOCIETE_GERANT ? SOCIETE_GERANT.court : 'la société', GID = SOCIETE_GERANT ? SOCIETE_GERANT.id : 'societe'; // 07/12 (T13) : config/gestion.json
export const SOURCES_DRI = {
  DSEC: [
    { case: 'perso|justificatifs|gerant', quoi: `rémunération de gérant et cotisations payées par ${G}`, ou: `comptes ${G} de l’année tenus par Mon QG (salaire et cotisations payés par ${G})` },
    { case: `${GID}|social|attestation`, quoi: 'cotisations du gérant versées dans l’année', ou: 'attestation annuelle des cotisations (urssaf.fr, compte indépendant)' }
  ],
  DSAA: [
    { case: null, quoi: `dividendes versés par ${nomsSocietes('court')} dans l’année`, ou: `décisions d’affectation du résultat de ${nomsSocietes('nom', 'et de')} (écran Déclaration des sociétés, S5) et relevés bancaires` }
  ]
};
/**
 * 08/12 (P4, n° 4 « rejouer 2025 ») : DSEC recalculée sur la balance de clôture de la société qui rémunère le gérant.
 * Règle lue (config de cette société › regleDSEC, source écrite) : comptes sûrs (inclus) et comptes douteux (douteux : la notice
 * n'en dit rien de sûr, ex. contrats facultatifs) ; le calcul rend une FOURCHETTE (sans et avec les douteux), jamais un chiffre
 * unique à reporter tant que la règle n'est pas validée (regle.validee). Balance au signe débit positif (charges).
 * Règle sans source, pas de balance, ou aucun compte de la règle dans la balance = null : rien n'est supposé (jamais 0 sans le dire).
 * @param {{ num: string, solde: number }[]|null|undefined} balance @param {any} regle
 */
export function dsecCalculee(balance, regle) {
  if (!Array.isArray(balance) || !balance.length || !regle || !String(regle.source || '').trim() || !Array.isArray(regle.inclus) || !regle.inclus.length) return null;
  const dans = (/** @type {string} */ n, /** @type {string[]} */ l) => (l || []).some((p) => String(n).startsWith(String(p)));
  const ligne = (/** @type {any} */ x) => ({ compte: String(x.num), montant: Math.round(Number(x.solde) * 100) / 100 });
  const lignes = balance.filter((x) => dans(x.num, regle.inclus) && !dans(x.num, regle.douteux)).map(ligne);
  const douteux = balance.filter((x) => dans(x.num, regle.douteux)).map(ligne);
  if (!lignes.length) return null;
  const somme = (/** @type {{ montant: number }[]} */ l) => l.reduce((t, x) => t + x.montant, 0);
  const bas = Math.round(somme(lignes)), haut = Math.round(somme(lignes) + somme(douteux));
  const negatifs = [...lignes, ...douteux].filter((x) => x.montant < 0).map((x) => x.compte);
  return { bas, haut, lignes, douteux, negatifs, validee: Boolean(regle.validee), source: String(regle.source) };
}
const detailDSEC = (/** @type {any} */ c) => `${c.lignes.map((x) => `${x.compte} : ${x.montant} €`).join(' ; ')}${c.douteux.length ? ` ; douteux : ${c.douteux.map((x) => `${x.compte} : ${x.montant} €`).join(' ; ')}` : ''}${c.negatifs.length ? ` ; solde créditeur (remboursement ?) sur ${c.negatifs.join(', ')}` : ''}`;
const fourchette = (/** @type {any} */ c) => (c.bas === c.haut ? `${c.bas} €` : `entre ${c.bas} € et ${c.haut} €`);
const premierMot = (s) => String(s || '').trim().split(/[\s(]/)[0].toLowerCase();

/**
 * Comptes à déclarer pour l'année : ouverts au plus tard cette année et pas clos avant, et marqués « aDeclarer ».
 * @param {{ nom: string, ouvert?: number, clos?: number, aDeclarer?: boolean, crypto?: boolean }[]} comptes
 * @param {number} an
 * @param {{ declares?: string[], '8UU'?: boolean }} [declare] ce qui a été déposé, pour contrôle
 */
export function comptes3916(comptes, an, declare) {
  const actifs = (comptes || []).filter((c) => c.aDeclarer && (c.ouvert == null || c.ouvert <= an) && (c.clos == null || c.clos >= an));
  const liste = actifs.map((c) => ({ nom: c.nom, type: c.crypto ? 'compte d’actifs numériques' : 'compte bancaire', ouvert: c.ouvert ?? null }));
  const res = { annee: an, comptes: liste, case8UU: liste.length > 0, controles: /** @type {Controle[]} */ ([]), points: /** @type {Point[]} */ ([]) };
  if ((comptes || []).some((c) => c.aDeclarer && c.ouvert == null)) res.points.push({ titre: 'Date d’ouverture', detail: 'Un compte à l’étranger n’a pas d’année d’ouverture : à compléter pour savoir à partir de quand le déclarer.' });
  if (declare) {
    const dits = new Set((declare.declares || []).map(premierMot));
    for (const c of liste) res.controles.push({ nom: `${c.nom} déclaré sur le 3916 ${an}`, ok: dits.has(premierMot(c.nom)) });
    for (const n of declare.declares || []) if (!liste.some((c) => premierMot(c.nom) === premierMot(n))) res.controles.push({ nom: `${n} déclaré mais absent de la liste des comptes`, ok: false });
    res.controles.push({ nom: `case 8UU ${res.case8UU ? 'cochée' : 'vide'}`, ok: Boolean(declare['8UU']) === res.case8UU });
  }
  return res;
}

/**
 * DRI : DSAE (affilié aux indépendants), DSEC (rémunération de gérant brute de cotisations), DSAA (dividendes soumis à cotisations).
 * @param {{ DSAE?: boolean, DSEC?: number|null, DSAA?: number|null, source?: string, autresGerances?: any[] }|undefined} dri
 * @param {{ revenuGerant1GB?: number, distributions?: number|null, calcul?: any, tolerance?: number }} reperes 1GB de la 2042, dividendes versés par les sociétés, DSEC recalculée sur la balance de clôture
 */
export function caseDRI(dri, { revenuGerant1GB, distributions, calcul = null, tolerance = 1 } = {}) {
  // 07/12 (P4, audit des données d'entrée) : DRI pas encore remplie = DSAE inconnue (null, « à remplir »), jamais une case décochée
  const res = { cases: { DSAE: dri ? Boolean(dri.DSAE) : null, DSEC: dri?.DSEC ?? null, DSAA: dri?.DSAA ?? null }, source: dri?.source || null, controles: /** @type {Controle[]} */ ([]), points: /** @type {Point[]} */ ([]), aCollecter: /** @type {any[]} */ ([]) };
  if (!dri || res.cases.DSEC == null) res.aCollecter.push(...SOURCES_DRI.DSEC);
  if (distributions == null) res.aCollecter.push(...SOURCES_DRI.DSAA);
  if (!dri && calcul) res.points.push({ titre: calcul.validee ? 'DRI : DSEC calculée' : 'DRI : DSEC à vérifier', detail: `${fourchette(calcul)} d’après la balance de clôture ${G} (${detailDSEC(calcul)}).${calcul.validee ? ` À reporter sur la DRI, case DSEC, en ajoutant les autres gérances de l’année s’il y en a (la case les couvre toutes).` : ' Règle pas encore validée : ce n’est pas un chiffre à déclarer.'} Règle : ${calcul.source}.` });
  if (!dri) { /** @type {any} */ (res).dsecCalculee = calcul; res.points.push({ titre: 'DRI', detail: `Pas encore remplie : DSEC = rémunération de gérant brute de cotisations (${SOURCES_DRI.DSEC.map((x) => x.ou).join(' ; ')}), DSAA = dividendes au-delà de ${tauxFiscal('cotisationsDividendes', 'partCapital')} du capital (${SOURCES_DRI.DSAA.map((x) => x.ou).join(' ; ')}).` }); return res; }
  if (res.cases.DSEC == null) res.points.push({ titre: 'DRI : case DSEC', detail: 'Rémunération brute de cotisations à remplir (jamais 0 sans le dire).' });
  if (res.cases.DSEC != null && revenuGerant1GB != null) res.controles.push({ nom: 'DSEC (brut de cotisations) ≥ revenu de gérant 1GB', ok: res.cases.DSEC >= revenuGerant1GB });
  // 08/12 (P4) : DSEC déposée comparée à la fourchette calculée sur la balance de clôture ; hors fourchette = rouge, jamais corrigé
  /** @type {any} */ (res).dsecCalculee = calcul;
  // 08/12 (P4) : la case DSEC est UNE seule case pour toutes les gérances du déclarant (déclaration 2025 : une ligne DSEC).
  // Autres gérances de l'année (dri.autresGerances : société, rémunération, cotisations ou null, source écrite) ajoutées au calcul ;
  // cotisations inconnues = haut inconnu : « incomplet », jamais un chiffre supposé. Entrée sans montant ou sans source = ignorée et dit.
  const autres = Array.isArray(dri.autresGerances) ? dri.autresGerances : [];
  const lus = autres.filter((a) => a && String(a.societe || '').trim() && Number.isFinite(a.remuneration) && a.remuneration > 0 && String(a.source || '').trim() && (a.cotisations == null || (Number.isFinite(a.cotisations) && a.cotisations >= 0 && String(a.sourceCotisations || '').trim())));
  for (const a of autres) if (!lus.includes(a)) res.points.push({ titre: 'DRI : autre gérance ignorée', detail: `${(a && a.societe) || 'Société sans nom'} : rémunération (positive), cotisations (avec leur propre source) ou source manquante ou illisible ; pas comptée dans le calcul de la DSEC.` });
  const plus = lus.reduce((t, a) => t + a.remuneration + (a.cotisations || 0), 0), manque = lus.filter((a) => a.cotisations == null);
  const total = calcul && lus.length ? { bas: Math.round(calcul.bas + plus), haut: manque.length ? null : Math.round(calcul.haut + plus), autres: lus.map((a) => ({ societe: a.societe, remuneration: a.remuneration, cotisations: a.cotisations ?? null, source: a.source })) } : null;
  /** @type {any} */ (res).dsecTotal = total;
  const noms = lus.map((a) => a.societe).join(', ');
  const detailAutres = lus.map((a) => `${a.societe} : ${a.remuneration} € (${a.source}), cotisations ${a.cotisations == null ? 'inconnues' : `${a.cotisations} € (${a.sourceCotisations})`}`).join(' ; ');
  const hautRef = total ? total.haut : calcul ? calcul.haut : null;
  if (hautRef != null && revenuGerant1GB != null && hautRef < revenuGerant1GB) res.points.push({ titre: 'DRI : règle de calcul de la DSEC à revoir', detail: `Même avec les comptes douteux, le calcul (${hautRef} €) est sous le revenu de gérant 1GB (${revenuGerant1GB} €) : la règle oublie des comptes.` });
  if (calcul && res.cases.DSEC != null && total && total.haut == null) {
    const D = res.cases.DSEC, connuBas = total.bas, connuHaut = Math.round(calcul.haut + plus);
    if (D < connuBas - tolerance) {
      res.controles.push({ nom: `DSEC déposée (${D} €) au moins égale à la part connue (${connuBas} € : comptes ${G} + ${noms})`, ok: false });
      res.points.push({ titre: 'DRI : DSEC à vérifier', detail: `Déposé ${D} €, sous la part connue ${connuBas} € (comptes ${G} ${fourchette(calcul)} ; ${detailAutres}).` });
    } else {
      const r1 = Math.max(0, Math.round(D - connuHaut)), r2 = Math.max(0, Math.round(D - connuBas));
      res.points.push({ titre: 'DRI : DSEC incomplète', detail: `Déposé ${D} € pour toutes les gérances : comptes ${G} ${fourchette(calcul)} (${detailDSEC(calcul)}) + ${detailAutres}. Reste ${r1 === r2 ? `${r1} €` : `entre ${r1} € et ${r2} €`} non justifiés, à vérifier : on ne sait pas si le montant de ${manque.map((a) => a.societe).join(', ')} comprend les cotisations de gérant, ni combien elles font (à fournir : attestation Urssaf ou grand livre de l’année). Règle : ${calcul.source}.` });
    }
  } else if (calcul && res.cases.DSEC != null) {
    const f = total || calcul, quoi = total ? `comptes ${G} + ${noms}` : `comptes ${G}`;
    const ok = res.cases.DSEC >= f.bas - tolerance && res.cases.DSEC <= f.haut + tolerance;
    res.controles.push({ nom: `DSEC déposée (${res.cases.DSEC} €) dans le calcul sur les ${quoi} (${fourchette(f)})`, ok });
    if (!ok) res.points.push({ titre: 'DRI : DSEC à vérifier', detail: `Déposé ${res.cases.DSEC} €, ${quoi} ${fourchette(f)} (${detailDSEC(calcul)}${total ? ` ; ${detailAutres}` : ''}). Écart d’au moins ${Math.round(res.cases.DSEC > f.haut ? res.cases.DSEC - f.haut : f.bas - res.cases.DSEC)} € sans explication écrite trouvée. Règle : ${calcul.source}.` });
  }
  if (!calcul && res.cases.DSEC != null) res.points.push({ titre: 'DRI : DSEC non recalculée', detail: `Pas de balance de clôture ${G} pour l’année (ou règle sans source, ou aucun de ses comptes dans la balance) : la DSEC n’est pas comparée aux comptes${lus.length ? ` (${noms} non comptés non plus)` : ''}.` });
  if (distributions === 0 && res.cases.DSAA != null) res.controles.push({ nom: `DSAA = 0 : aucun dividende versé par ${nomsSocietes('court', 'ni')}`, ok: res.cases.DSAA === 0 });
  if (distributions == null) res.points.push({ titre: 'DRI : dividendes', detail: `Dividendes versés par ${nomsSocietes('court')} inconnus : la case DSAA ne peut pas être contrôlée (${SOURCES_DRI.DSAA[0].ou}).` });
  if (!res.cases.DSAE) res.controles.push({ nom: 'DSAE cochée (gérant majoritaire affilié aux indépendants)', ok: false });
  return res;
}

/**
 * DRI et 3916 de chaque année de config/perso.json.
 * @param {Record<string, any>} perso
 * @param {(an: number) => number|null} [distributions] dividendes versés à Franck par ses sociétés dans l'année (par défaut : dri.dividendesSocietes)
 */
export function etatDri3916(perso, distributions = (an) => perso[`annee${an}`]?.dri?.dividendesSocietes ?? null, balanceGerant = balanceCloture, regleGerant = (configGerant() || {}).regleDSEC) {
  // 07/12 (T13) : année la plus récente des réglages et celle d'avant, plus 2025 ni 2026 écrits en dur
  const ans = Object.keys(perso).filter((k) => /^annee\d{4}$/.test(k)).map((k) => Number(k.slice(5))), dernier = ans.length ? Math.max(...ans) : 0;
  const comptes = (perso[`annee${dernier}`] && perso[`annee${dernier}`].comptesEtranger) || [];
  return Object.keys(perso).filter((k) => /^annee\d{4}$/.test(k) && Number(k.slice(5)) >= dernier - 1).map((k) => {
    const an = Number(k.slice(5)), y = perso[k];
    const g = (y.revenus || []).find((r) => /1GB/.test(r.libelle));
    return { annee: an, dri: caseDRI(y.dri, { revenuGerant1GB: g ? g.montant : undefined, distributions: distributions(an), calcul: dsecCalculee(balanceGerant(an), regleGerant) }), d3916: avecDisparus({ source: y.d3916?.source || null, ...comptes3916(comptes, an, y.d3916) }, disparus3916(perso[`annee${an - 1}`]?.d3916?.declares, comptes, an)) };
  });
}
