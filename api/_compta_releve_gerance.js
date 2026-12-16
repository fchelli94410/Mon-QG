// Preuve des loyers LMNP confiés à une agence de gestion : relevé de l'agence + virement bancaire (15/12/2026).
// Deux formats lus sur les vrais relevés 2026 (texte du PDF, lu par unpdf comme par Microsoft 365) :
//  1. « COMPTE-RENDU DE GERANCE » (CRG) d'Immo Baltard : un CRG par compte propriétaire (00433, 00434, 00435 : un compte
//     par lot géré), plus un « Etat récapitulatif de vos comptes » qui donne le virement unique de tous les comptes.
//     Le texte perd les colonnes DEBIT / CREDIT : le sens se lit dans les mots (« Recettes », « Dépenses », « Soit à votre
//     crédit / débit la somme de ») et se contrôle par les deux totaux « Total sur la période D C » (débit, puis crédit).
//     Loyer compté au registre = « LOYERS ENCAISSES DANS LA PERIODE » (réglé, pas appelé : juin 694,13, juillet 692,94).
//  2. « Relevé de gérance » du Cabinet Poulet : un immeuble, des lots ; loyer du lot = Loyer + Provisions Charges + Taxe
//     ordures ménagères (registre d'octobre : 280 + 18,06 + 106,15 = 404,21) ; une autre ligne de la période du lot
//     (« Entretien divers » refacturé) n'est pas un loyer : elle va dans « autres ». Les lignes datées (« Dépenses de
//     l'immeuble », « Autres recettes et dépenses du lot ») n'ont pas de colonne lisible : les honoraires de gestion et
//     leur TVA sont des dépenses ; pour les autres, le sens est celui qui retombe au centime sur « Total immeuble D R ».
//     Le virement du mois est dans « Versements effectués » ; le solde se contrôle par « Total du compte D C ».
// Rien n'est deviné : un sens qui ne se déduit pas d'une seule façon des totaux lus = erreur « à vérifier ».
// Toutes les sommes sont en centimes entiers.

const MOIS = ['JANVIER', 'FEVRIER', 'MARS', 'AVRIL', 'MAI', 'JUIN', 'JUILLET', 'AOUT', 'SEPTEMBRE', 'OCTOBRE', 'NOVEMBRE', 'DECEMBRE'];
const plier = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
const ESP = '[   ]';

/** « 1 321.40 » ou « 1 138,21 » → 132140 ; null si illisible. */
export function centimesGerance(s) {
  const m = new RegExp(`^(\\d{1,3}(?:${ESP}\\d{3})*|\\d+)[.,](\\d{2})$`).exec(String(s || '').trim());
  return m ? Number(m[1].replace(/\D/g, '')) * 100 + Number(m[2]) : null;
}
// Montant au point (CRG) suivi de « € » ; montant à la virgule (relevé Poulet), parfois collé au suivant (« 942,45594,00 »).
// Le nombre ne commence pas au milieu d'un autre (« 15/12/2025 629.93 » : pas « 25 629.93 »), sauf collé après « ,45 ».
const AVANT = '(?<=^|[^\\d/.,]|[.,]\\d\\d)';
const MT_POINT = `${AVANT}(\\d{1,3}(?:${ESP}\\d{3})*\\.\\d{2})${ESP}*€`;
const MT_VIRG = `${AVANT}\\d{1,3}(?:${ESP}\\d{3})*,\\d{2}`;
const montantsVirgule = (s) => (String(s).match(new RegExp(MT_VIRG, 'g')) || []).map(centimesGerance).map(Number);
const somme = (/** @type {number[]} */ l) => l.reduce((a, b) => a + b, 0);
const euros = (c) => (c / 100).toFixed(2).replace('.', ',');
const textePages = (t) => (Array.isArray(t) ? t.join('\n') : String(t || ''));
const lignesDe = (t) => t.split(/\r?\n/).map((l) => l.replace(/[ \t ]+/g, ' ').trim()).filter(Boolean);

/**
 * Sous-ensembles de `montants` dont la somme vaut `cible` (au plus 20 montants ; au-delà : null, « trop de lignes »).
 * @param {number[]} montants @param {number} cible @returns {number[][] | null} listes d'indices
 */
function sousEnsembles(montants, cible) {
  if (montants.length > 20) return null;
  const res = [];
  for (let masque = 0; masque < 1 << montants.length; masque++) {
    let s = 0;
    const ind = [];
    for (let i = 0; i < montants.length; i++) if (masque & (1 << i)) { s += montants[i]; ind.push(i); }
    if (s === cible) res.push(ind);
  }
  return res;
}

// ───────────────────────────── 1. CRG (Immo Baltard) ─────────────────────────────

/** Un CRG d'un compte (un lot). @param {string} t @param {string} fichier */
function lireUnCRG(t, fichier) {
  /** @type {string[]} */
  const erreurs = [];
  const lignes = lignesDe(t);
  const plat = lignes.join('\n');
  const compte = (/\b\d{3}\s*-\s*(\d{5})\b/.exec(plat) || [])[1] || null;
  if (!compte) erreurs.push(`${fichier} : numéro de compte « 001 - 00xxx » illisible`);
  const mm = new RegExp(`\\b(${MOIS.join('|')})\\s+(\\d{4})\\b`).exec(plier(plat).toUpperCase());
  const mois = mm ? `${mm[2]}-${String(MOIS.indexOf(mm[1]) + 1).padStart(2, '0')}` : null;
  if (!mois) erreurs.push(`${fichier} : mois du CRG illisible`);
  const montantLigne = (l) => { const r = [...l.matchAll(new RegExp(MT_POINT, 'g'))]; return r.length ? centimesGerance(r[r.length - 1][1]) : null; };

  // Locataires : « NOM Prénom001 02 » (unpdf colle le n° de lot) ou « NOM Prénom 001 02 », dans « Détail des loyers émis ».
  const locataires = [...new Set(lignes.filter((l) => /^\D+?\s?\d{3} \d{2}$/.test(l)).map((l) => l.replace(/\s?\d{3} \d{2}$/, '').trim()))];

  // Recettes : « LOYERS ENCAISSES DANS LA PERIODE » … « Sous-total sur la période X € ».
  let loyer = 0;
  const iRec = lignes.findIndex((l) => /^LOYERS ENCAISSES DANS LA PERIODE/i.test(l));
  if (iRec >= 0) {
    const iSous = lignes.findIndex((l, i) => i > iRec && /^Sous-total sur la p[ée]riode/i.test(l));
    if (iSous < 0) erreurs.push(`${fichier} : « Sous-total sur la période » des loyers encaissés illisible`);
    else {
      const sousTotal = montantLigne(lignes[iSous]);
      const detail = lignes.slice(iRec + 1, iSous).filter((l) => !/^(Solde interm[ée]diaire|Report\b)/i.test(l)).map(montantLigne).filter((x) => x !== null); // D253 : reports entre folios
      if (sousTotal === null) erreurs.push(`${fichier} : montant du sous-total des loyers illisible`);
      else {
        loyer = sousTotal;
        if (somme(/** @type {number[]} */ (detail)) !== sousTotal) erreurs.push(`${fichier} : loyers encaissés ${euros(somme(/** @type {number[]} */ (detail)))} ≠ sous-total ${euros(sousTotal)}`);
      }
    }
  }

  // Dépenses : de la ligne « Dépenses » à « Total sur la période » ; une ligne de rubrique (« ADMINISTRATION99 ») n'a pas de €.
  const iTot = lignes.findIndex((l) => /^Total sur la p[ée]riode/i.test(l));
  const iDep = lignes.findIndex((l) => /^D[ée]penses$/i.test(l));
  /** @type {{ libelle: string, centimes: number }[]} */
  const retenuesDetail = [];
  if (iDep >= 0 && iTot > iDep) {
    for (const l of lignes.slice(iDep + 1, iTot)) {
      if (/^(Solde interm[ée]diaire|Report\b)/i.test(l)) continue; // D253 : reports entre folios, pas des dépenses
      const c = montantLigne(l);
      if (c !== null) retenuesDetail.push({ libelle: l.replace(new RegExp(`${MT_POINT}\\s*$`), '').trim(), centimes: c });
    }
  }
  const retenues = somme(retenuesDetail.map((x) => x.centimes));

  // Compte précédent : « Solde de votre compte précédent X € » et « REGLEMENT PAR VIREMENT DU … X € » (ou « VIREMENT PAR
  // COMPENSATION »). Leur sens n'est pas écrit (un solde peut être un débit) : il se lit sur les totaux.
  const lu = (re) => { const l = lignes.find((x) => re.test(x)); return l ? (montantLigne(l) || 0) : 0; };
  const soldePrecedent = lu(/^Solde de votre compte pr[ée]c[ée]dent/i);
  const reglementPrecedent = lu(/^(REGLEMENT|VIREMENT) PAR /i);

  // Totaux : « Total sur la période D € C € » (débit, puis crédit), puis « Soit à votre crédit/débit la somme de X € ».
  let debit = null, credit = null, resultat = null;
  const tot = iTot >= 0 ? [...lignes[iTot].matchAll(new RegExp(MT_POINT, 'g'))].map((x) => centimesGerance(x[1])) : [];
  if (tot.length === 2) [debit, credit] = /** @type {number[]} */ (tot);
  else erreurs.push(`${fichier} : « Total sur la période » (débit et crédit) illisible`);
  const suite = iTot >= 0 ? lignes.slice(iTot + 1).join('\n') : '';
  const sens = /Soit à votre (cr[ée]dit|d[ée]bit) la somme de/i.exec(suite);
  const apres = sens ? suite.slice(sens.index) : suite;
  const m = new RegExp(MT_POINT).exec(apres);
  if (m) resultat = /** @type {number} */ (centimesGerance(m[1])) * (sens && /^d/i.test(plier(sens[1])) ? -1 : 1);
  else erreurs.push(`${fichier} : montant final (« Soit à votre crédit la somme de ») illisible`);
  if (!sens && resultat) erreurs.push(`${fichier} : montant final ${euros(resultat)} sans « à votre crédit / débit » : sens à vérifier`);

  // Contrôles au centime : toutes les lignes sont lues (D + C = somme des montants lus) ; C − D = montant final ;
  // loyer − retenues + report du compte précédent = montant final, le report valant ±solde ±règlement.
  /** @type {{ libelle: string, centimes: number, date?: string }[]} */
  const autres = [];
  if (debit !== null && credit !== null) {
    if (debit + credit !== loyer + retenues + soldePrecedent + reglementPrecedent) {
      erreurs.push(`${fichier} : totaux débit ${euros(debit)} + crédit ${euros(credit)} ≠ lignes lues ${euros(loyer + retenues + soldePrecedent + reglementPrecedent)} (une ligne manque)`);
    }
    if (resultat !== null && credit - debit !== resultat) erreurs.push(`${fichier} : crédit − débit = ${euros(credit - debit)} ≠ montant final ${euros(resultat)}`);
    if (resultat !== null) {
      const report = resultat - (loyer - retenues);
      const possibles = [soldePrecedent - reglementPrecedent, reglementPrecedent - soldePrecedent, soldePrecedent + reglementPrecedent, -(soldePrecedent + reglementPrecedent)];
      if (!possibles.includes(report)) erreurs.push(`${fichier} : loyer ${euros(loyer)} − retenues ${euros(retenues)} ≠ montant final ${euros(resultat)} (écart ${euros(report)})`);
      else if (report !== 0) autres.push({ libelle: 'report du compte précédent (solde et règlement)', centimes: report });
    }
  }
  return { compte, mois, locataires, loyer, retenues, retenuesDetail, autres, resultat, erreurs };
}

/** L'« Etat récapitulatif de vos comptes » : une ligne par compte (sans sens lisible) et le virement total. */
function lireRecapCRG(t, fichier) {
  /** @type {string[]} */
  const erreurs = [];
  const plat = lignesDe(t).join('\n');
  const faitLe = /Fait le\s*:\s*(\d{2})\/(\d{2})\/(\d{4})/.exec(plat);
  const comptes = [...plat.matchAll(new RegExp(`^(\\d{5}) (.+?) ${MT_POINT}$`, 'gm'))].map((x) => ({ compte: x[1], adresse: x[2], centimes: /** @type {number} */ (centimesGerance(x[3])) }));
  const v = new RegExp(`R[èe]glement par virement de\\s*${MT_POINT}`, 'i').exec(plat);
  const total = v ? centimesGerance(v[1]) : null;
  if (!comptes.length) erreurs.push(`${fichier} : lignes de l'état récapitulatif illisibles`);
  if (total === null) erreurs.push(`${fichier} : « Règlement par virement de » illisible`);
  return { faitLe: faitLe ? `${faitLe[3]}-${faitLe[2]}-${faitLe[1]}` : null, comptes, total, erreurs };
}

/**
 * CRG Immo Baltard : un ou plusieurs documents d'un même mois (CRG par compte et/ou état récapitulatif).
 * @param {string|string[]} texte texte d'un PDF (pages) ; ou tableau de textes, un par PDF, préfixés par « \f » entre documents
 * @param {string} [fichier]
 */
export function lireCompteRenduGerance(texte, fichier = '') {
  const docs = (Array.isArray(texte) ? texte.map(String) : [String(texte || '')]).flatMap((d) => d.split('\f')).filter((d) => d.trim());
  /** @type {string[]} */
  const erreurs = [];
  const crgs = [], recaps = [];
  // Un PDF de plusieurs pages arrive en tableau de pages : on regroupe les pages qui n'ouvrent pas un nouveau document.
  /** @type {string[]} */
  const groupes = [];
  for (const d of docs) {
    // D253 : un CRG de plusieurs folios répète l'en-tête à chaque page ; la page « Folio 2+ » qui commence par « Report D € C € »
    // continue le CRG d'avant (sinon chaque folio était lu comme un CRG à part, sans total ou sans loyers).
    // Collée seulement au CRG ouvert du MÊME compte et du MÊME mois, pas encore totalisé (relecture D253 : sinon le compte ou le mois
    // de la page collée était perdu sans erreur) ; un folio orphelin reste un document à part, donc en erreur.
    const cle = (x) => [(/\b\d{3}\s*-\s*(\d{5})\b/.exec(x) || [])[1], (new RegExp(`\\b(${MOIS.join('|')})\\s+(\\d{4})\\b`).exec(plier(x).toUpperCase()) || [])[0]].join('|');
    const prec = groupes[groupes.length - 1] || '';
    const suiteFolio = groupes.length && /^Report\b.*€/im.test(d) && /\bFolio\s*([2-9]|[1-9]\d+)\b/.test(d) && !/^Total sur la p[ée]riode/im.test(prec) && cle(d) === cle(prec) && !/\|$|^\|/.test(cle(d));
    if (!groupes.length || (/COMPTE-RENDU DE GERANCE/i.test(d) && !suiteFolio)) groupes.push(d);
    else groupes[groupes.length - 1] += '\n' + d;
  }
  for (const d of groupes) {
    if (/Etat r[ée]capitulatif de vos comptes/i.test(d)) recaps.push(lireRecapCRG(d, fichier));
    else if (/COMPTE-RENDU DE GERANCE/i.test(d)) crgs.push(lireUnCRG(d, fichier));
    else erreurs.push(`${fichier} : document qui n'est ni un CRG ni un état récapitulatif`);
  }
  for (const x of [...crgs, ...recaps]) erreurs.push(...x.erreurs);
  if (recaps.length > 1) erreurs.push(`${fichier} : plusieurs états récapitulatifs dans le même lot`);
  const recap = recaps[0] || null;
  const moisVus = [...new Set(crgs.map((c) => c.mois).filter(Boolean))];
  if (moisVus.length > 1) erreurs.push(`${fichier} : CRG de mois différents (${moisVus.join(', ')})`);
  const mois = moisVus[0] || (recap && recap.faitLe ? recap.faitLe.slice(0, 7) : null);

  const lots = crgs.map((c) => ({ lot: c.compte ? `compte ${c.compte}` : '?', compte: c.compte, locataires: c.locataires, loyer: c.loyer, retenues: c.retenues, retenuesDetail: c.retenuesDetail, autres: c.autres, verse: c.resultat }));
  /** @type {{ date: string|null, centimes: number|null }} */
  let versement = { date: null, centimes: null }, signeInconnu = false;
  if (recap) {
    versement = { date: null, centimes: recap.total };
    // Sens de chaque ligne : celui du CRG du compte quand il est fourni ; sinon positif, et le total le confirme ou non.
    let signe = 0, inconnu = false;
    for (const l of recap.comptes) {
      const c = crgs.find((x) => x.compte === l.compte);
      if (c && c.resultat !== null) {
        if (Math.abs(c.resultat) !== l.centimes) erreurs.push(`${fichier} : compte ${l.compte} : récapitulatif ${euros(l.centimes)} ≠ CRG ${euros(c.resultat)}`);
        signe += c.resultat;
      } else { signe += l.centimes; if (l.centimes) inconnu = true; }
    }
    // D343 (relecture) : état récapitulatif seul dans son fichier, un compte au débit : le sens se lit sur les CRG des autres
    // fichiers du même mois (api/_compta_releves.js normaliserReleves), jamais deviné ici
    if (recap.total !== null && signe !== recap.total && inconnu && !crgs.length) signeInconnu = true;
    else if (recap.total !== null && signe !== recap.total) {
      erreurs.push(inconnu
        ? `${fichier} : somme des comptes ${euros(signe)} ≠ virement ${euros(recap.total)} : un compte est au débit, fournir son CRG pour le lire`
        : `${fichier} : somme des comptes ${euros(signe)} ≠ virement ${euros(recap.total)}`);
    }
  } else if (crgs.length === 1) versement = { date: null, centimes: crgs[0].resultat };
  else if (crgs.length > 1) erreurs.push(`${fichier} : plusieurs CRG sans état récapitulatif : virement total non lu`);
  // Contrôle global : Σ(loyer − retenues ± autres) des lots = virement, quand tous les comptes du récapitulatif sont fournis.
  if (recap && recap.total !== null && recap.comptes.every((l) => crgs.some((c) => c.compte === l.compte))) {
    const net = somme(lots.map((l) => l.loyer - l.retenues + somme(l.autres.map((a) => a.centimes))));
    if (net !== recap.total) erreurs.push(`${fichier} : Σ(loyer − retenues ± autres) ${euros(net)} ≠ virement ${euros(recap.total)}`);
  }
  return { source: 'CRG (compte-rendu de gérance)', fichier, mois, lots, comptes: recap ? recap.comptes : [], faitLe: recap ? recap.faitLe : null, versement, erreurs, ...(signeInconnu ? { signeInconnu: true } : {}) };
}

// ───────────────────────────── 2. Relevé de gérance (Cabinet Poulet) ─────────────────────────────

const ESPACE = (mot) => mot.split('').join('\\s*');

/**
 * Relevé de gérance mensuel du Cabinet Poulet.
 * @param {string|string[]} texte texte du PDF (pages)
 * @param {string} [fichier]
 */
export function lireReleveImmeuble(texte, fichier = '') {
  /** @type {string[]} */
  const erreurs = [];
  const lignes = lignesDe(textePages(texte));
  const plat = lignes.join('\n');
  const per = /P[ée]riode du (\d{2})\/(\d{2})\/(\d{4}) au/.exec(plat);
  const mois = per ? `${per[3]}-${per[2]}` : null;
  if (!mois) erreurs.push(`${fichier} : « Période du … au … » illisible`);

  const iImm = lignes.findIndex((l) => /^IMMEUBLE - /i.test(l));
  const iRecap = lignes.findIndex((l) => /^RECAPITULATIF DU COMPTE/i.test(l));
  const iTotImm = lignes.findIndex((l) => new RegExp(`^${ESPACE('Total')}\\s*${ESPACE('immeuble')}`, 'i').test(l));
  // nom de l'immeuble lu sur la ligne « IMMEUBLE - … » (sans les titres de colonnes) : sert à trouver le bien (config)
  const immeuble = iImm >= 0 ? lignes[iImm].replace(/^IMMEUBLE - /i, '').replace(/\s*[[|]?\s*(D[ée]tail|Recettes|D[ée]penses)\b.*$/i, '').trim() : null;
  if (iImm < 0 || iTotImm < 0 || iRecap < 0) {
    erreurs.push(`${fichier} : structure du relevé illisible (IMMEUBLE, Total immeuble ou RECAPITULATIF manquant)`);
    return { source: 'relevé de gérance', fichier, mois, immeuble, lots: [], autres: [], versement: { date: null, centimes: null }, versements: [], erreurs };
  }
  const derniers = (l) => montantsVirgule(l.replace(/^\d{2}\/\d{2}\/\d{4}/, '').replace(/\(\s*[\d ,.]+\s*x\s*[\d,.]+\s*%\s*\)/, ''));
  const dernier = (l) => { const r = derniers(l); return r.length ? r[r.length - 1] : null; };

  // Lots : « Lot X » … ; période : Loyer / Provisions Charges / Taxe ordures ménagères / autres lignes / « Total période ».
  /** @type {{ lot: string, loyer: number, retenues: number, retenuesDetail: {libelle:string,centimes:number}[], autres: {libelle:string,centimes:number}[], totalPeriode: number }[]} */
  const lots = [];
  /** @type {{ libelle: string, centimes: number, date: string, lot: number|null }[]} */
  const datees = [];
  let lotCourant = null, dansAutresLot = false;
  for (let i = iImm + 1; i < iTotImm; i++) {
    const l = lignes[i];
    const mLot = /^Lot (.+)$/.exec(l);
    if (mLot) { lots.push({ lot: mLot[1].trim(), loyer: 0, retenues: 0, retenuesDetail: [], autres: [], totalPeriode: 0 }); lotCourant = lots.length - 1; dansAutresLot = false; continue; }
    if (/^D[ée]penses de l'immeuble/i.test(l)) { lotCourant = null; dansAutresLot = false; continue; }
    if (/^Autres recettes et d[ée]penses du lot/i.test(l)) { dansAutresLot = true; continue; }
    const date = /^(\d{2})\/(\d{2})\/(\d{4})\s+(.*)$/.exec(l);
    if (date) {
      const c = dernier(l);
      if (c === null) { erreurs.push(`${fichier} : montant illisible : « ${l} »`); continue; }
      datees.push({ libelle: date[4].replace(new RegExp(`\\s*${MT_VIRG}\\s*$`), '').trim(), centimes: c, date: `${date[3]}-${date[2]}-${date[1]}`, lot: dansAutresLot ? lotCourant : null });
      continue;
    }
    if (lotCourant === null || dansAutresLot) continue;
    const lot = lots[lotCourant];
    const c = dernier(l);
    if (c === null || /^P[ée]riode /i.test(l) || /entr[ée] le/i.test(l)) continue;
    if (/^Total p[ée]riode/i.test(l)) lot.totalPeriode = c;
    else if (/^(Loyer|Provisions? (sur )?charges|Taxe ordures m[ée]nag[èe]res)\b/i.test(l)) lot.loyer += c;
    else lot.autres.push({ libelle: l.replace(new RegExp(`\\s*${MT_VIRG}\\s*$`), '').trim(), centimes: c });
  }
  for (const lot of lots) {
    const lu = lot.loyer + somme(lot.autres.map((a) => a.centimes));
    if (lot.totalPeriode !== lu) erreurs.push(`${fichier} : lot ${lot.lot} : lignes de la période ${euros(lu)} ≠ « Total période » ${euros(lot.totalPeriode)}`);
  }

  // « Total immeuble D R » puis « S Solde » : D = dépenses, R = recettes (ordre du texte lu, contrôlé par S = |R − D|).
  const ti = montantsVirgule(lignes[iTotImm].replace(new RegExp(`^${ESPACE('Total')}\\s*${ESPACE('immeuble')}`, 'i'), ''));
  const soldeImm = dernier(lignes[iTotImm + 1] || '');
  if (ti.length !== 2) {
    erreurs.push(`${fichier} : « Total immeuble » illisible`);
    return { source: 'relevé de gérance', fichier, mois, immeuble, lots, autres: [], versement: { date: null, centimes: null }, versements: [], erreurs };
  }
  const [depImm, recImm] = ti;
  if (soldeImm !== Math.abs(recImm - depImm)) erreurs.push(`${fichier} : solde immeuble ${soldeImm === null ? '?' : euros(soldeImm)} ≠ |recettes − dépenses| ${euros(Math.abs(recImm - depImm))}`);

  // Sens des lignes datées. Honoraires de gestion et leur TVA : dépenses. « … payée(s) par vos soins » : écriture pour ordre
  // quand une ligne vaut la somme des autres (taxe payée par le propriétaire : recette = total, dépenses = détail).
  // Les autres : le seul choix qui retombe au centime sur les dépenses lues ; plusieurs choix possibles = à vérifier.
  /** @type {('D'|'R'|null)[]} */
  const sens = datees.map((d) => (/^(TVA sur )?Honoraires de gestion/i.test(d.libelle) ? 'D' : null));
  const vosSoins = datees.map((d, i) => (sens[i] === null && /par vos soins/i.test(d.libelle) ? i : -1)).filter((i) => i >= 0);
  if (vosSoins.length >= 2) {
    const tot = vosSoins.find((i) => datees[i].centimes * 2 === somme(vosSoins.map((j) => datees[j].centimes)));
    if (tot !== undefined) for (const i of vosSoins) sens[i] = i === tot ? 'R' : 'D';
  }
  // D254 : ces lignes « par vos soins » appariées au centime (recette = Σ dépenses) sont une écriture pour ordre : taxe payée par le
  // propriétaire lui-même, rien ne sort du compte du gérant ; elles se comptent dans les totaux mais ne vont ni en dépenses ni en recettes.
  const pourOrdre = new Set(vosSoins.length >= 2 && vosSoins.every((i) => sens[i]) ? vosSoins : []);
  const inconnues = sens.map((s, i) => (s === null ? i : -1)).filter((i) => i >= 0);
  const depConnues = somme(datees.filter((_, i) => sens[i] === 'D').map((d) => d.centimes));
  const choix = sousEnsembles(inconnues.map((i) => datees[i].centimes), depImm - depConnues);
  if (choix === null) erreurs.push(`${fichier} : trop de lignes datées pour retrouver leur sens`);
  else if (choix.length !== 1) erreurs.push(`${fichier} : sens des lignes datées ${choix.length ? 'ambigu (plusieurs choix tombent juste)' : 'introuvable (aucun choix ne retombe sur les dépenses lues)'} : à vérifier`);
  else inconnues.forEach((i, k) => { sens[i] = choix[0].includes(k) ? 'D' : 'R'; });
  const recLues = somme(lots.map((l) => l.totalPeriode)) + somme(datees.filter((_, i) => sens[i] === 'R').map((d) => d.centimes));
  if (sens.every(Boolean) && recLues !== recImm) erreurs.push(`${fichier} : recettes lues ${euros(recLues)} ≠ recettes de l'immeuble ${euros(recImm)}`);

  // Rattachement : honoraires de gestion « (base x 5%) » et leur TVA → le lot dont le « Total période » vaut la base
  // (TVA : celle qui suit) ; lignes « Autres recettes et dépenses du lot » → ce lot ; le reste de l'immeuble → autres.
  /** @type {{ libelle: string, centimes: number, date?: string }[]} */
  const autres = [];
  let lotHonoraires = null;
  datees.forEach((d, i) => {
    if (pourOrdre.has(i)) return; // D254 : écriture pour ordre, nette nulle
    const signe = sens[i] === 'R' ? 1 : -1;
    const base = /Honoraires de gestion.*\(\s*([\d ,.]+?)\s*x\s*[\d,.]+\s*%\s*\)/i.exec(d.libelle);
    let cible = d.lot;
    if (base) {
      const b = Math.round(Number(base[1].replace(/\s/g, '').replace(',', '.')) * 100);
      const trouve = lots.findIndex((l) => l.totalPeriode === b);
      lotHonoraires = trouve >= 0 ? trouve : null;
      cible = lotHonoraires;
      if (trouve < 0) erreurs.push(`${fichier} : honoraires sur ${euros(b)} : aucun lot avec ce total`);
    } else if (/^TVA sur Honoraires de gestion/i.test(d.libelle)) cible = lotHonoraires;
    if (cible !== null && cible !== undefined && signe < 0) {
      lots[cible].retenues += d.centimes;
      lots[cible].retenuesDetail.push({ libelle: d.libelle, centimes: d.centimes });
    } else if (cible !== null && cible !== undefined) lots[cible].autres.push({ libelle: d.libelle, centimes: d.centimes });
    else autres.push({ libelle: d.libelle, centimes: signe * d.centimes, date: d.date });
  });

  // Compte : « Solde précédent X » (sens non écrit), « Versements effectués » (virements au propriétaire), « Total du compte D C ».
  const iSp = lignes.findIndex((l, i) => i > iRecap && /^Solde pr[ée]c[ée]dent/i.test(l));
  const sp = iSp >= 0 ? (dernier(lignes[iSp]) || 0) : 0;
  const iV = lignes.findIndex((l, i) => i > iRecap && /^Versements effectu[ée]s/i.test(l));
  const iTc = lignes.findIndex((l, i) => i > iRecap && new RegExp(`^${ESPACE('Total')}\\s*${ESPACE('du')}\\s*${ESPACE('compte')}`, 'i').test(l));
  /** @type {{ date: string, libelle: string, centimes: number }[]} */
  const versements = [];
  if (iV >= 0) {
    for (const l of lignes.slice(iV + 1, iTc < 0 ? undefined : iTc)) {
      const d = /^(\d{2})\/(\d{2})\/(\d{4})\s+(.*)$/.exec(l);
      const c = d ? dernier(l) : null;
      if (d && c !== null) versements.push({ date: `${d[3]}-${d[2]}-${d[1]}`, libelle: d[4].replace(new RegExp(`\\s*${MT_VIRG}\\s*$`), '').trim(), centimes: c });
      else if (d) erreurs.push(`${fichier} : versement illisible : « ${l} »`);
    }
  }
  const totalVerse = somme(versements.map((v) => v.centimes));
  let soldeFinal = null, soldePrecedent = null;
  const tc = iTc >= 0 ? montantsVirgule(lignes[iTc].replace(new RegExp(`^${ESPACE('Total')}\\s*${ESPACE('du')}\\s*${ESPACE('compte')}`, 'i'), '')) : [];
  if (tc.length !== 2) erreurs.push(`${fichier} : « Total du compte » illisible`);
  else {
    const [dc, cc] = tc;
    const net = recImm - depImm;
    // Le sens du solde précédent est celui qui redonne les deux totaux lus ; sinon erreur (une ligne non lue).
    const essais = [1, -1].filter((s) => dc === totalVerse + Math.max(-net, 0) + (s < 0 ? sp : 0) && cc === Math.max(net, 0) + (s > 0 ? sp : 0));
    if (essais.length === 0) erreurs.push(`${fichier} : total du compte (débit ${euros(dc)}, crédit ${euros(cc)}) ne retombe pas sur les lignes lues`);
    else soldePrecedent = sp === 0 ? 0 : essais[0] * sp;
    soldeFinal = cc - dc;
    const affiche = dernier(lignes[iTc + 1] || '');
    if (affiche !== Math.abs(soldeFinal)) erreurs.push(`${fichier} : solde affiché ${affiche === null ? '?' : euros(affiche)} ≠ |crédit − débit| ${euros(Math.abs(soldeFinal))}`);
    if (soldePrecedent !== null && soldePrecedent + net - totalVerse !== soldeFinal) erreurs.push(`${fichier} : solde précédent + immeuble − versements ≠ solde final`);
  }
  // Contrôle du mois : Σ(loyer − retenues ± autres du lot) + autres de l'immeuble = solde de l'immeuble (recettes − dépenses).
  const net = somme(lots.map((l) => l.loyer - l.retenues + somme(l.autres.map((a) => a.centimes)))) + somme(autres.map((a) => a.centimes));
  if (sens.every(Boolean) && net !== recImm - depImm) erreurs.push(`${fichier} : Σ(loyer − retenues ± autres) ${euros(net)} ≠ solde immeuble ${euros(recImm - depImm)}`);

  return {
    source: 'relevé de gérance',
    fichier,
    mois,
    immeuble,
    lots: lots.filter((l) => l.totalPeriode || l.retenues || l.autres.length),
    autres,
    versement: { date: versements.length === 1 ? versements[0].date : null, centimes: totalVerse },
    versements,
    soldePrecedent,
    soldeFinal,
    erreurs
  };
}
