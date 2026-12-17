// Pointage bancaire LMNP (09/11, décision de Franck) : chaque sortie d'argent des comptes des biens doit avoir un justificatif.
// Le robot lit les relevés (texte extrait par pdftotext -layout), trouve les débits, et cherche un justificatif dans OneDrive.
// Résultat : la liste des paiements sans justificatif, affichée dans l'outil LMNP (« Ce qui manque »). Aucune IA : des règles.
import { POINTAGE as CONFIG_POINTAGE, LMNP as CONFIG_LMNP, destinationParDefaut } from '../api/_config.js'; // règles propres aux comptes et fournisseurs : config/pointage.json
import { unPapierPlusieursDebits } from './pointage_plusieurs.mjs'; // 06/12 (COL9) : 1 papier pour plusieurs débits
import { fichierBanque, memePapier } from '../api/_banque_societe.js'; // relecture D353 : .pdf et .msg du même papier
import { ligneMalLue, cleMarchand, cleDecisionMarchand, toutesLesRegles, regleMixte, dateDecision, raisonMarchand, sourceRegle } from '../api/_marchands.js'; // point 3 (07/12)
import { finDesTickets, LOT_DE_TICKETS } from './pointage_regles.mjs'; // D174 : tickets lus dans les PDF de tickets groupés
import { finDuMois, papierCouvrant, nomDansFenetre, periodePiece, ecartJours, tiersConcorde, tiersDuNom, sommeExacteCentimes, dateDuNom, question, echeanceExacte, registrePieces } from '../api/_rapprochement.js'; // V5 : règles uniques du rapprochement

const NB = /(\d{1,3}(?:[ .]\d{3})*,\d{2})/g;
const montant = (s) => Number(String(s).replace(/[ .]/g, '').replace(',', '.'));
const euros = (n) => n.toFixed(2).replace('.', ',');

// Relevé « à colonnes » (LCL, BRED, Crédit Agricole) : débit ou crédit selon la colonne où tombe le montant
export function lireColonnes(texte, an) {
  const lignes = texte.split('\n');
  const ops = [];
  let colDeb = -1, colCre = -1, cur = null, carte = false;
  for (const l of lignes) {
    // D246 : carte à débit différé (Crédit Agricole « … n° 534109xxxxxxxx79 » … « Montant prélevé au 31.12 ») : détail des paiements,
    // déjà débité en un seul « Prlv Dépenses Carte » ; gardé pour relier les factures (detailCarte), hors contrôle des soldes
    if (/n°\s*\d{4,}x{4,}\d{2}\b/i.test(l)) carte = true;
    if (/montant pr[ée]lev[ée] au/i.test(l)) { carte = false; cur = null; continue; }
    if (carte && /RELEVE DE COMPTES|Total des op[ée]rations|Nouveau solde|Ancien solde/i.test(l)) carte = false; // relecture D246 : section jamais ouverte jusqu'à la fin
    const h = /\b(D[ÉEé]BIT|D[ée]bit)\b.*\b(CR[ÉEé]DIT|Cr[ée]dit)\b/.exec(l);
    if (h && !/A DEBITER|perçus|Total/i.test(l)) { colDeb = l.search(/D[ÉEé]BIT|D[ée]bit/) + 5; colCre = l.search(/CR[ÉEé]DIT|Cr[ée]dit/) + 6; continue; }
    // D93 (13/12) : détail en retrait d'un paiement carte en devise (« 15/09 788,74 EUR THAILANDE », Société Générale) :
    // jamais une opération (sinon « 09 788,74 » = débit fantôme de 9 788,74 €) ; il reste dans le libellé de l'opération au-dessus
    const detailDevise = /^\s{8,}\d{2}\/\d{2}\s+\d[\d .]*,\d{2}\s+[A-Z]{3}\b/.test(l);
    const m = detailDevise ? null : /^\s*(\d{2})[./](\d{2})(?:\/(20\d\d))?\s+(?:\d{2}\/\d{2}\/20\d\d\s+)?(.*)$/.exec(l);
    if (m && colDeb > 0) {
      const nums = [...l.matchAll(NB)];
      if (!nums.length || /SOLDE|Solde|Total des mouvements|Nouveau solde|TOTAUX/.test(l)) { cur = null; continue; }
      const dern = nums[nums.length - 1];
      const fin = dern.index + dern[0].length;
      const sens = Math.abs(fin - colDeb) <= Math.abs(fin - colCre) ? 'debit' : 'credit';
      let libelle = l.slice(m.index + m[0].lastIndexOf(m[4]), dern.index).replace(/\d{2}\.\d{2}(\.\d{2})?/g, ' ').replace(/\s{2,}/g, ' ').trim();
      const mois = Number(m[2]);
      cur = { date: `${m[3] || (mois > 10 && an.moisFin < 3 ? an.an - 1 : an.an)}-${m[2]}-${m[1]}`, libelle, montant: montant(dern[1]), sens, ...(carte ? { detailCarte: true } : {}) };
      ops.push(cur);
      continue;
    }
    // ligne de détail sous l'opération (nom du créancier, référence)
    if (cur && /^\s{6,}\S/.test(l) && !/\d{1,3},\d{2}\s*$/.test(l) && cur.libelle.length < 160) {
      const t = l.trim();
      if (t.length > 2 && !/^[¨þ]+$/.test(t) && !/Page|RELEVE|Crédit Lyonnais|BRED Banque/.test(t)) cur.libelle += ' / ' + t.slice(0, 80);
    } else if (!l.trim()) cur = cur && cur.libelle.includes(' / ') ? null : cur;
  }
  return ops;
}

// Relevé bunq : montants signés « - 24,46 € »
export function lireBunq(texte) {
  const ops = [];
  const lignes = texte.split('\n');
  for (let i = 0; i < lignes.length; i++) {
    const m = /^(20\d\d-\d\d-\d\d)\s+20\d\d-\d\d-\d\d\s+(.*?)\s+([+-])\s?(\d{1,3}(?:[ .]\d{3})*,\d{2})\s*€/.exec(lignes[i]);
    if (!m) continue;
    const suite = (lignes[i + 1] || '').trim(), suite2 = (lignes[i + 2] || '').trim();
    ops.push({ date: m[1], libelle: `${m[2]} / ${suite} ${/^[a-z]/i.test(suite2) && !/^20\d\d/.test(suite2) ? suite2 : ''}`.replace(/\s{2,}/g, ' ').trim(), montant: montant(m[4]), sens: m[3] === '-' ? 'debit' : 'credit' });
  }
  return ops;
}

// Relevé N26 : « LIBELLÉ   jj.mm.aaaa   -12,34€ », catégorie sur la ligne suivante
export function lireN26(texte) {
  const ops = [];
  const lignes = texte.split('\n');
  for (let i = 0; i < lignes.length; i++) {
    const m = /^(\S.*?)\s{2,}(\d{2})\.(\d{2})\.(20\d\d)\s+([+-])(\d{1,3}(?:[ .]\d{3})*,\d{2})€/.exec(lignes[i]);
    if (!m) continue;
    const cat = (lignes[i + 1] || '').trim();
    ops.push({ date: `${m[4]}-${m[3]}-${m[2]}`, libelle: `${m[1].trim()} / ${cat}`, montant: montant(m[6]), sens: m[5] === '-' ? 'debit' : 'credit' });
  }
  return ops;
}

// Relevé Trade Republic : date « 08 janv. » (année sur une ligne voisine), colonnes ENTRÉE / SORTIE puis solde
const MOIS_TR = { janv: 1, 'févr': 2, fevr: 2, mars: 3, avr: 4, mai: 5, juin: 6, juil: 7, 'août': 8, aout: 8, sept: 9, oct: 10, nov: 11, 'déc': 12, dec: 12 };
const MOIS_TR_RE = '(janv|f[ée]vr|mars|avr|mai|juin|juil|ao[ûu]t|sept|oct|nov|d[ée]c)(?:\\.|(?=\\s|$))';
const DATE_TR = new RegExp(`^(\\d{2}) ${MOIS_TR_RE}`, 'i');
// mois seul en tête de ligne (date coupée) : en minuscules, suivi d'un point ou de 2 espaces, pour ne jamais retirer un mot de libellé (« Mai Thai »)
const MOIS_SEUL_TR = /^\s*(janv|f[ée]vr|mars|avr|mai|juin|juil|ao[ûu]t|sept|oct|nov|d[ée]c)(?:\.|(?=\s{2,}|$))/;
const DEBUT_DATE_TR = /^\s*\d{2}(\s+(janv|f[ée]vr|mars|avr|mai|juin|juil|ao[ûu]t|sept|oct|nov|d[ée]c)\.?)?\s*(\s{2,}|$)/i;
/** Texte d'une opération Trade Republic écrite sur plusieurs lignes (colonnes à gauche du montant). @param {string[]} lignes @param {number} kDate @param {number} i @param {number} col */
export function libelleSurPlusieursLignes(lignes, kDate, i, col) {
  const morceaux = [];
  const garder = (t) => { const x = t.slice(0, col).replace(/^\s*\d{2}\s+\S+\.(?=\s|$)/, ' ').replace(new RegExp(`^\\s*\\d{2}\\s+${MOIS_TR_RE}`, 'i'), ' ').replace(MOIS_SEUL_TR, ' ').replace(/^\s*\d{2}(?=\s*$)/, ' ').replace(/(^|\s)(20\d\d)(?=\s|$)/g, ' ').replace(/\s{2,}/g, ' ').trim(); if (x) morceaux.push(x); };
  for (let k = kDate; k < i; k++) { if (/\d,\d{2} €/.test(lignes[k])) return ''; garder(lignes[k]); } // ligne d'une autre opération : rien repris (reste « mal lue »)
  garder(lignes[i]);
  for (let k = i + 1; k <= Math.min(lignes.length - 1, i + 2); k++) {
    const t = lignes[k];
    if (/\d,\d{2} €/.test(t) || DEBUT_DATE_TR.test(t) || /ENTR[ÉE]E|SYNTH[ÈE]SE|APER[ÇC]U/.test(t) || !t.trim()) break;
    garder(t);
  }
  const lib = morceaux.join(' ').replace(/\s{2,}/g, ' ').trim();
  return /\p{L}/u.test(lib) ? lib : '';
}
/**
 * 14/12 : contrôle du relevé Trade Republic : la somme des entrées et des sorties lues doit égaler la « SYNTHÈSE DU RELEVÉ »
 * écrite en page 1 (au centime). Sinon des opérations ont été sautées ou mal lues : l'écart est dit, jamais corrigé.
 * @param {string} texte @param {{ montant: number, sens: string }[]} ops @returns {string|null} raison de l'écart (ou synthèse introuvable), ou null si égal
 */
export function ecartSyntheseTR(texte, ops) {
  const m = /^\s*Compte courant\s+(-?\d+(?:[ .]\d{3})*,\d{2}) €\s+(\d+(?:[ .]\d{3})*,\d{2}) €\s+(\d+(?:[ .]\d{3})*,\d{2}) €/m.exec(texte);
  if (!m) return /SYNTH[ÈE]SE DU RELEV[ÉE]/.test(texte) ? 'synthèse du relevé illisible : contrôle du total impossible, à vérifier' : 'synthèse du relevé introuvable : contrôle du total impossible, à vérifier';
  const c = (x) => Math.round(x * 100), somme = (sens) => ops.filter((o) => o.sens === sens).reduce((a, o) => a + c(o.montant), 0);
  const e = c(montant(m[2])), s = c(montant(m[3])), le = somme('credit'), ls = somme('debit');
  if (e === le && s === ls) return null;
  const f = (x) => (x / 100).toFixed(2).replace('.', ',');
  return `opérations lues (entrées ${f(le)} €, sorties ${f(ls)} €) différentes de la synthèse du relevé (entrées ${f(e)} €, sorties ${f(s)} €)`;
}
export function lireTradeRepublic(texte) {
  const ops = [];
  const lignes = texte.split('\n');
  let colE = -1, colS = -1;
  for (let i = 0; i < lignes.length; i++) {
    const l = lignes[i];
    if (/ENTR[ÉE]E\s+SORTIE/.test(l)) { colE = l.search(/ENTR[ÉE]E/); colS = l.search(/SORTIE/); continue; }
    const nums = [...l.matchAll(/(\d+(?:[ .]\d{3})*,\d{2}) €/g)];
    if (colE < 0 || nums.length < 2) continue;
    let d = null, an = null, kDate = i;
    // 14/12 : « mars », « mai », « juin », « août » s'écrivent sans point sur le relevé : avant, ces 4 mois étaient sautés
    // (aucun débit lu, rien signalé). Le point est donc facultatif (mot entier).
    for (let k = i; k >= Math.max(0, i - 2) && !d; k--) { d = DATE_TR.exec(lignes[k]); if (d) kDate = k; }
    // 14/12 : date coupée sur 2 lignes (« 16 » puis « sept. ») : le jour seul, puis le mois en tête d'une des lignes suivantes
    for (let k = i; k >= Math.max(0, i - 3) && !d; k--) {
      const j = /^\s*(\d{2})\s*$/.exec(lignes[k]);
      if (!j) continue;
      for (let m = k + 1; m <= i && !d; m++) { const mo = MOIS_SEUL_TR.exec(lignes[m]); if (mo) { d = [j[0], j[1], mo[1]]; kDate = k; } }
    }
    for (let k = i; k <= Math.min(lignes.length - 1, i + 3) && !an; k++) an = /^(20\d\d)\b/.exec(lignes[k]);
    if (!d || !an) continue;
    const mt = nums[nums.length - 2];
    const sens = Math.abs(mt.index - colE) < Math.abs(mt.index - colS) ? 'credit' : 'debit';
    const mois = MOIS_TR[d[2].toLowerCase().normalize('NFC')] || MOIS_TR[norm(d[2])];
    let libelle = l.slice(0, mt.index).replace(/^\s*\d{2} \S+\.?/, '').replace(MOIS_SEUL_TR, '').replace(/\s{2,}/g, ' ').trim(); // 14/12 : « sept. » seul en tête (date coupée) retiré
    // 09/12 : description sur 2 lignes (« Savings plan execution … quantity: » puis « 1.727533  50,00 € ») : la ligne du
    // montant n'a pas de mot, la ligne s'affichait « mal lue, libellé vide ». On reprend le texte de la même opération
    // (de la ligne de la date jusqu'à la ligne d'après, sans montant ni autre date), lu sur le relevé, rien d'ajouté.
    if (!/\p{L}/u.test(libelle)) libelle = libelleSurPlusieursLignes(lignes, kDate, i, mt.index) || libelle;
    ops.push({ date: `${an[1]}-${String(mois).padStart(2, '0')}-${d[1]}`, libelle, montant: montant(mt[1]), sens });
  }
  return ops;
}

// Sorties qui n'ont pas besoin d'une facture : virements entre tes comptes, échéances de prêt (tableau d'amortissement),
// assurance emprunteur, frais bancaires (le relevé suffit), et opérations clairement personnelles.
const SANS_FACTURE = CONFIG_POINTAGE.sansFacture;

const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Fournisseur reconnu dans le libellé bancaire → mots du justificatif rangé (même fournisseur, date proche)
// 4e valeur « mensualisé » (16/11) : le prélèvement est une mensualité, la facture a un AUTRE montant (EDF 190 € prélevés, facture 227,41 €)
// V5 fin (07/12) : la facture d'un autre montant n'est plus jamais un justificatif de la mensualité (ce n'était qu'« approx ») :
// seul un échéancier ou un contrat LU (option echeanciers : échéances lues dans son texte) justifie chaque prélèvement, au centime ;
// sans échéancier lu, le débit est une question avec la facture en candidat ; la facture de régularisation justifie son propre débit.
const FOURNISSEURS = CONFIG_POINTAGE.fournisseurs;
// D258 : décision qui dit seulement le bien LMNP du débit (« lmnp saintmaurice », « LMNP Courbevoie »), sans autre texte
// D346 : nom de bien en plusieurs mots (« lmnp Le Havre ») admis ; un texte après un tiret (« lmnp Arles - eau ») reste une autre décision
const lmnpBien = (d) => typeof d === 'string' && /^lmnp [a-zà-ÿ]+(?:[ -][a-zà-ÿ]+)*$/i.test(d.trim());
// D353 (16/12/2026) : toute décision qui envoie le débit au LMNP (« lmnp Arles », « lmnp - comptable Fideliance ») ; jamais « hors lmnp »
const lmnpVers = (d) => typeof d === 'string' && /^lmnp\b(?![\s:;,.–—-]*(?:hors|non|pas|perso|à vérifier|a verifier)\b)/i.test(d.trim()) && !d.includes('?'); // relecture D353 : jamais « lmnp hors … », « lmnp non », « lmnp ? »
// Biens payés par chaque compte (un justificatif « fournisseur » doit être rangé dans un de ces biens)
const BIENS_COMPTE = CONFIG_POINTAGE.biensCompte;
const PAS_JUSTIF = CONFIG_POINTAGE.pasJustificatif;
const GROUPES = CONFIG_POINTAGE.groupes;
// enseignes reconnues : un achat chez l'une ne peut pas être justifié par la facture d'une autre
const ENSEIGNES = CONFIG_POINTAGE.enseignes;
// ville dans le libellé de la carte (« BRICORAMA COURBE ») : le justificatif doit être rangé dans ce bien
// ville dans le libellé → le justificatif doit être rangé dans ce bien (config/pointage.json « villes »)
const villeOk = (lib, nj) => CONFIG_POINTAGE.villes.every(([v, b]) => !v.test(lib) || b.test(nj));
const montantNom = (j) => { const m = /(?<![\d,])(\d{1,3}(?:[ .]\d{3})*(?:,\d{2})?|\d{4,6},\d{2})\s*(?:€|EUR)/.exec(j); return m ? montant(m[1].includes(',') ? m[1] : m[1] + ',00') : null; }; // COL19 : « 1840,00 € » sans espace (anciens noms)
// indices d'au plus k montants dont la somme vaut cible (au centime près)
function sousSomme(ms, cible, k) {
  const c = Math.round(cible * 100), v = ms.map((x) => Math.round(x * 100)).slice(0, 40);
  const go = (i, reste, pris) => { if (reste === 0 && pris.length) return sommeExacteCentimes(pris.map((x) => v[x]), c) ? pris : null; if (pris.length === k || i >= v.length || reste < 0) return null; return go(i + 1, reste - v[i], [...pris, i]) || go(i + 1, reste, pris); };
  return go(0, c, []);
}
// relecture du 07/12 (M1) : toutes les sous-sommes exactes (au plus max) : plusieurs groupes qui tombent juste = question
function sousSommes(ms, cible, k, max = 2) {
  const c = Math.round(cible * 100), v = ms.map((x) => Math.round(x * 100)).slice(0, 40), out = [];
  const go = (i, reste, pris) => { if (out.length >= max) return; if (reste === 0 && pris.length) { if (sommeExacteCentimes(pris.map((x) => v[x]), c)) out.push(pris); return; } if (pris.length === k || i >= v.length || reste < 0) return; go(i + 1, reste - v[i], [...pris, i]); go(i + 1, reste, pris); };
  go(0, c, []);
  return out;
}
const jour = (iso) => new Date(iso + 'T12:00:00Z').getTime() / 86400000;
// date du papier : lecteur unique api/_rapprochement.js › dateDuNom (même date que les notes de frais et les sociétés)
const dateNom = (nom) => dateDuNom(nom).date;

// Comptes mixtes (perso + LMNP) : seules les dépenses qui ressemblent à du LMNP sont à justifier, le reste est classé « perso probable »
export const MIXTES = CONFIG_POINTAGE.comptesMixtes;
// D322 (16/12/2026) : la piste LMNP se lit dans le libellé, jamais dans le BIC de la banque du bénéficiaire (« CHEZ: <BIC> »
// en fin de virement émis) : « BOUSFRPP » contenait « sfr » et faisait d'un virement personnel une dépense de location
/** @param {string} lib @returns {string} */
export const libellePiste = (lib) => String(lib || '').replace(/\s*\/\s*CHEZ\s*:\s*[A-Z]{6}[A-Z0-9]{2}(?:[A-Z0-9]{3})?\s*$/i, '');
const PISTE_LMNP = CONFIG_POINTAGE.pisteLmnp;
// point 3 (07/12) : achats en ligne (config/pointage.json › achatsEnLigne) d'un compte mixte ou d'un compte des réglages
// comptesAchatsPerso, sans facture rangée : à rattacher par marchand (avant : « perso probable » écrit dans le code)
const ACHATS_EN_LIGNE = CONFIG_POINTAGE.achatsEnLigne || /(?!)/;
const ACHATS_PERSO = CONFIG_POINTAGE.comptesAchatsPerso || /(?!)/;
// papier d'un AUTRE fournisseur connu (règle fournisseur ou enseigne qui reconnaît le papier mais pas le libellé du débit)
const autreFournisseur = (j, lib) => { const nj = norm(j); return FOURNISSEURS.some(([re, rj]) => !re.test(lib) && rj.test(j)) || ENSEIGNES.some((e) => new RegExp(`\\b${e}`).test(nj) && !new RegExp(`\\b${e}`).test(lib)); };
// justifs : chemins des fichiers OneDrive ; decisions : { clé: "perso" | "LMNP <bien>" | texte } donné par Franck
// echeanciers (V5 fin) : { [chemin du papier]: { echeances: [{ date, mois, centimes }], mensualite } } lus dans le TEXTE des
// échéanciers et contrats (api/_rapprochement.js › lireEcheancier) ; absent = aucun échéancier lu
// D101 (13/12) : montantsLus { [chemin]: euros } = montant lu dans la fiche du papier (robots/pointage_regles.mjs › montantsDesFiches),
// seulement pour un papier dont le nom ne porte pas de montant
// D174 (15/12) : ticketsLus { [chemin]: centimes[] } = totaux des tickets lus dans le texte d'un PDF de tickets groupés
// (robots/pointage_regles.mjs › montantsDesTickets)
export function pointer(ops, justifs, decisions = {}, { echeanciers = {}, montantsLus = {}, ticketsLus = {} } = {}) {
  echeanciers = { ...(echeanciers || {}) }; // relecture du 07/12 : null = aucun échéancier lu
  montantsLus = montantsLus || {};
  ticketsLus = ticketsLus || {};
  // D101 (R1) : montant d'un papier : celui de son nom, sinon celui lu dans sa fiche
  const montantDe = (j) => { const m = montantNom(j); return m != null ? m : (Number.isFinite(montantsLus[j]) ? montantsLus[j] : null); };
  // D101 (R6) : échéancier dont le NOM dit la mensualité (« Échéancier électricité <X> € par mois ») et dont le texte n'a pas été lu :
  // la mensualité du nom vaut pour chaque mois, de la date du papier à un an après (api/_rapprochement.js › echeanceExacte)
  for (const j of justifs) {
    const pm = !echeanciers[j] && papierCouvrant(j) && /(\d{1,3}(?:[ .]\d{3})*,\d{2})\s*(?:€|EUR)\s*(?:par|\/)\s*mois/i.exec(j);
    if (pm) echeanciers[j] = { echeances: [], mensualite: Math.round(montant(pm[1]) * 100), mensualiteDuNom: true };
  }
  // période des échéances lue sur le papier et écrite dans son nom de fichier (« du 2026-04 au 2027-03 ») : elle remplace « date du papier
  // + 1 an », que l'échéancier ait été lu par son texte ou non ; mois 01 à 12, début avant fin, 24 mois au plus, sinon ignorée
  for (const j of justifs) {
    const per = echeanciers[j] && /\bdu (20\d\d)-(0[1-9]|1[0-2]) au (20\d\d)-(0[1-9]|1[0-2])\b/.exec(String(j).split('/').pop());
    const nbMois = per ? (Number(per[3]) - Number(per[1])) * 12 + Number(per[4]) - Number(per[2]) + 1 : 0;
    if (per && nbMois >= 1 && nbMois <= 24) echeanciers[j] = { ...echeanciers[j], du: `${per[1]}-${per[2]}-01`, au: finDuMois(`${per[3]}-${per[4]}`) };
  }
  const parMontant = new Map();
  // relecture D101 (G3) : le montant d'un échéancier « X € par mois » est une mensualité, jamais un paiement unique (sinon un 1er débit
  // le prend sans marquer son mois et un 2e débit du même mois passait aussi)
  const mensuelDuNom = (j) => !!(echeanciers[j] && echeanciers[j].mensualiteDuNom);
  // un avoir (« -12,00 », « moins 26,98 », « avoir ») n'est jamais le justificatif d'un paiement
  for (const j of justifs) if (!/\bavoir\b/i.test(j) && !mensuelDuNom(j)) for (const x of j.matchAll(/(?<![-\d]|moins )(\d{1,3}(?:[ .]\d{3})*[,.]\d{2}|\d{4,6}[,.]\d{2})\s*(€|EUR|eur)/g)) {
    const k = montant(x[1].replace(/\.(\d{2})$/, ',$1'));
    if (!parMontant.has(k)) parMontant.set(k, []);
    parMontant.get(k).push(j);
  }
  // D101 (R1) : papier sans montant dans son nom : montant lu dans sa fiche (jamais un avoir)
  for (const j of justifs) if (!/\bavoir\b/i.test(j) && montantNom(j) == null && Number.isFinite(montantsLus[j])) { const k = montantsLus[j]; if (!parMontant.has(k)) parMontant.set(k, []); parMontant.get(k).push(j); }
  const resultat = [];
  // Un justificatif ne sert qu'à UN paiement, et seulement s'il est daté près du paiement et rangé dans un bien payé par ce compte
  // (16/11 : un abonnement à 9,99 € d'octobre était « justifié » par un chargeur à 9,99 € acheté en mars à Arles).
  const pris = new Set();
  const debits = ops.filter((x) => x.sens === 'debit');
  const cleDe = (o) => `${o.compte}|${o.date}|${euros(o.montant)}`;
  // point 3 (07/12) : plus de « perso probable (compte mixte) » deviné ici : le débit d'un compte mixte sans piste du bien passe par
  // la recherche de papier, puis « à rattacher » (décision par marchand) s'il n'en a pas
  const regleDe = (o, lib) => (/^(FCI|Chelsy)/.test(o.compte || '') ? [null, 'compte d’une société (hors LMNP)'] : null) || SANS_FACTURE.find(([re]) => re.test(lib));
  // point 3 : chaque règle « sans facture » des réglages est validée une fois par la personne (sinon regleAValider, bloquant)
  const cleRegle = new Map(toutesLesRegles(CONFIG_POINTAGE).map((x) => [x.raison, x.cle]));
  const MIXTE_DEFAUT = regleMixte(CONFIG_POINTAGE); // 08/12 : réglage sansFactureMixte (perso par défaut, règle validée une fois)
  // D310 (MAR3) : règle avec sa source écrite (config/pointage.json › reglesSourcees) = pièce non requise, sans validation à l'écran
  const aValider = (raison) => { const src = sourceRegle(CONFIG_POINTAGE, raison); if (src) return { regleSource: src }; const k = cleRegle.get(raison); return k && !dateDecision(decisions[k], 'valide') ? { regleAValider: k } : {}; };
  // D318 (15/12) : une facture rangée dans le dossier des charges communes de l'activité (config/pointage.json › dossierCommun) vaut
  // pour tout compte qui paie des biens : honoraires du comptable, frais communs (avant : refusée sur le compte d'un bien)
  const COMMUN = CONFIG_POINTAGE.dossierCommun instanceof RegExp ? CONFIG_POINTAGE.dossierCommun : null;
  const bienDe = (o) => { const re = (BIENS_COMPTE.find(([r]) => r.test(o.compte)) || [null, /./])[1]; return COMMUN ? { test: (/** @type {string} */ j) => re.test(j) || COMMUN.test(j) } : re; };
  // Montant exact : on attribue d'abord les couples les plus sûrs (même fournisseur dans le nom, date la plus proche), un justificatif par paiement
  const couples = [];
  const platB0 = (t) => norm(String(t)).replace(/[^a-z]/g, '');
  debits.forEach((o, k) => {
    const lib = norm(o.libelle);
    if ((decisions[cleDe(o)] && !lmnpVers(decisions[cleDe(o)])) || ligneMalLue(o.libelle) || destinationParDefaut(o.libelle, o.compte, o.date) || regleDe(o, lib)) return;
    const mots = (lib.match(/[a-z]{4,}/g) || []).filter((w) => !/^(carte|prlv|prelevement|europeen|sepa|commerce|electronique|mastercard|payments|virement|instantane|emis|facture|votre|suite|logement|energie|divers|frais|professionnels)$/.test(w));
    const pourNom = /pour: ?([a-z][a-z' -]{3,40}?)(?: \/|$)/.exec(lib);
    const nomsPour = pourNom ? pourNom[1].split(/[ -]+/).filter((w) => w.length > 3) : [];
    const a = (e, s) => new RegExp(`\\b${e}`).test(s);
    const enseigne = ENSEIGNES.find((e) => a(e, lib));
    for (const j of parMontant.get(o.montant) || []) {
      const nj = norm(j);
      // D347 (relecture) : copie rangée dans un sous-dossier « Doublons » : jamais la pièce d'un paiement (l'original est ailleurs)
      if (/\/doublons?\//.test(nj)) continue;
      // D346 : débit décidé « lmnp <bien> » payé depuis le compte d'un autre bien (taxe foncière du Havre prélevée sur le compte de
      // Courbevoie) : le papier peut être rangé dans le dossier du bien décidé (seul un avis annuel le justifie, passage D258 plus bas)
      const decB = lmnpBien(decisions[cleDe(o)]) ? platB0(String(decisions[cleDe(o)]).replace(/^lmnp\s+/i, '')) : '';
      if ((!bienDe(o).test(j) && !(decB && /^\d{3}-/.test(j) && platB0(j.split('/')[0].replace(/^\d{3}-/, '').split(' - ')[0]) === decB)) || !villeOk(lib, nj)) continue;
      // virement à une personne : seulement sa facture ou son attestation ; achat chez une enseigne : pas la facture d'une autre enseigne
      if (nomsPour.length && !nomsPour.some((w) => nj.includes(w))) continue;
      if (enseigne && ENSEIGNES.some((e) => e !== enseigne && a(e, nj)) && !a(enseigne === 'amzn' ? 'amazon' : enseigne, nj)) continue;
      // V5 : papier daté, débit dans la fenêtre de son type, mesurée depuis la date du paiement si le nom la porte (« PAYEE
      // jj-mm-aaaa ») et sur le mois entier pour un papier daté du mois seul (« 2026-03 - … ») ; reçu PayPal : date du
      // paiement, 10 jours ; même tiers. V5 fin (07/12) : chèque (tiers absent du relevé) et papier sans date lisible (écart de
      // 50 jours, pas PayPal) ne sont plus justifiés : question, avec le papier en candidat
      const pj = periodePiece(j);
      if (pj ? !nomDansFenetre(j, o.libelle, o.date, /paypal/.test(lib) ? 'paye' : undefined) : /paypal/.test(lib)) continue;
      const cheque = /^ch[eè]que\b/.test(lib.trim());
      // tiers : le nom du papier cite le fournisseur du libellé ; papier nommé par sa nature (« Electricité », « Loyer parking »)
      // sans autre fournisseur connu = question (V5 fin) ; papier d'un autre fournisseur connu : refusé
      // la référence de facture du débit (« R123456789 ») écrite dans le nom du papier désigne aussi le tiers
      const refDebit = /\bR\d{9}\b/.exec(o.libelle);
      // D101 (R2) : le fournisseur des réglages (config/pointage.json › fournisseurs) reconnaît le libellé ET le papier : même tiers
      // (syndic nommé par sa référence dans le relevé, papier nommé par le gestionnaire) ; relecture D101 (G1) : seulement si aucun AUTRE
      // fournisseur des réglages ni aucune autre enseigne ne reconnaît aussi le papier
      const tiersReglages = !autreFournisseur(j, lib) && (FOURNISSEURS.some(([re, rj]) => re.test(lib) && rj.test(j)) || (!!enseigne && a(enseigne === 'amzn' ? 'amazon' : enseigne, nj)));
      const tiers = !cheque && (tiersConcorde(tiersDuNom(j), o.libelle) || (!!refDebit && j.includes(refDebit[0])) || tiersReglages);
      // D99 (13/12/2026) : un prélèvement PayPal ne cite jamais le marchand : la facture d'un marchand connu n'est pas refusée
      // pour ça ; elle ne justifie que si elle est la seule possible (fenêtre « paye » de 10 jours, montant au centime), sinon question
      // relecture D99 : prélèvement PayPal sans marchand (pas « PAYPAL *X ») ; papier daté au jour, d'un marchand connu (enseigne
      // ou fournisseur des réglages), jamais un contrat, relevé, devis ou échéancier (PAS_JUSTIF)
      const dj = dateDuNom(j);
      const viaPaypal = /paypal/.test(lib) && !/paypal ?\*/.test(lib) && !!pj && (dj.jourConnu || !!dj.paye) && !PAS_JUSTIF.test(j) && !papierCouvrant(j) && !/relev[ée]|attestation|contrat|[ée]ch[ée]ancier|avis d.[ée]ch|commande|proforma|pro forma|rembours/i.test(j) && autreFournisseur(j, lib)
        // 2e relecture D99 : un seul montant dans le nom (pas « dont livraison 50,00 € ») ; libellé sans enseigne ni fournisseur connu
        && (j.match(/\d[,.]\d{2}\s*(€|EUR|eur)/g) || []).length === 1
        && !ENSEIGNES.some((e) => new RegExp(`\\b${e}`).test(lib)) && !FOURNISSEURS.some(([re]) => re.test(lib))
        // un seul débit de ce montant dans les 10 jours du papier (sur un compte qui paie ce bien), sinon on ne sait pas lequel
        && debits.filter((d) => d.montant === o.montant && bienDe(d).test(j) && nomDansFenetre(j, d.libelle, d.date, 'paye')).length === 1;
      if (!tiers && !cheque && !viaPaypal && autreFournisseur(j, lib)) continue;
      const ecart = pj ? ecartJours(pj, o.date) : 50;
      // D258 (16/12) : avis d'imposition annuel (taxe foncière) nommé par son année seule : pas de jour sur l'avis, mais montant lu au
      // centime dans sa fiche ou son nom, tiers reconnu par les réglages (DGFiP) et TOUTES les années citées = année du débit ; relecture
      // D258 : rangé dans le dossier d'un bien (« 1xx-Bien/4 - Impôts/ » ou « …/3 - Taxe foncière… ») ; plusieurs avis ou débits
      // possibles = doute (jamais un choix au hasard)
      const ansNom = (j.match(/\b20\d\d\b/g) || []);
      // D347 : copie rangée dans un sous-dossier « Doublons » : pas un 2e avis, jamais la pièce
      const avisAnnuel = !pj && !cheque && tiersReglages && /taxe fonci/.test(nj) && !/\/doublons?\//.test(nj) && /(^|\/)\d{3}-[^/]+\/(4 - imp[oô]ts|[^/]*\/\d - taxe fonci[^/]*)\//.test(nj) && ansNom.length > 0 && ansNom.every((x) => x === o.date.slice(0, 4));
      const doute = cheque ? 'chèque : le relevé ne dit pas à qui ; ce papier du même montant est-il le bon ?' : !tiers ? 'le nom du papier ne cite pas le fournisseur du relevé : est-ce bien ce papier ?' : !pj && !avisAnnuel ? 'papier sans date lisible : est-ce bien le paiement de ce papier ?' : null;
      // D101 (R3) : le nom du papier ne cite pas le fournisseur du relevé, mais montant au centime (un seul montant), papier daté au
      // jour à 3 jours au plus du débit, 10 € au moins, ni contrat ni échéancier : levé plus bas s'il est le SEUL possible dans les 2 sens
      // (jamais quand le libellé nomme un fournisseur ou une enseigne connus : le papier doit alors le citer, V5 fin)
      // V4 (4e relecture) : un libellé qui nomme le tiers en partie (« VIR SYNDIC COPRO LE HAVRE » / « Syndic Le Havre ») reste « non
      // vérifiable » : R3 vaut seulement pour un libellé qui ne partage aucun mot avec le tiers du papier (terminal de carte, code)
      // relecture D101 suite : le MOTIF d'un virement est un texte libre écrit par le payeur (« materiel courbevoie ») : il ne nomme pas
      // le bénéficiaire, il n'est pas comparé au tiers du papier ; le reste du libellé (bénéficiaire, références) l'est
      const motsTiers = (norm(tiersDuNom(j) || '').match(/[a-z]{3,}/g) || []);
      const libSansMotif = lib.replace(/motif: ?[^/]*/g, ' ');
      const proche3 = !tiers && !cheque && !enseigne && !/paypal/.test(lib) && !motsTiers.some((w) => new RegExp(`\\b${w}\\b`).test(libSansMotif)) && !FOURNISSEURS.some(([re]) => re.test(lib)) && !!pj && dj.jourConnu && ecartJours(pj, o.date) <= 3 && o.montant >= 10 && !PAS_JUSTIF.test(j) && !papierCouvrant(j)
        && (j.match(/\d[,.]\d{2}\s*(€|EUR|eur)/g) || []).length <= 1;
      couples.push({ k, j, proche3, avis: avisAnnuel, dec: !!decisions[cleDe(o)], doute: viaPaypal && !tiers ? null : doute, paypal: viaPaypal && !tiers, score: ecart + (tiers ? 0 : 300) - (mots.some((w) => norm(j).includes(w)) ? 200 : 0) });
    }
  });
  // D99 : plusieurs papiers possibles pour un même prélèvement PayPal = question (le marchand n'est pas dans le relevé)
  // relecture D99 : « seul possible » dans les deux sens : un seul papier pour ce débit ET aucun autre débit pour ce papier
  const nbParDebit = new Map(), nbParPapier = new Map();
  // relecture D258 : les débits décidés « lmnp … » (D353) sont mis à part (passage plus bas) : ils ne prennent ni ne bloquent rien ici
  const decCouples = couples.filter((c) => c.dec);
  couples.splice(0, couples.length, ...couples.filter((c) => !c.dec));
  for (const c of couples) { nbParDebit.set(c.k, (nbParDebit.get(c.k) || 0) + 1); nbParPapier.set(c.j, (nbParPapier.get(c.j) || 0) + 1); }
  for (const c of couples) if (c.avis && !c.doute && (nbParDebit.get(c.k) > 1 || nbParPapier.get(c.j) > 1)) c.doute = 'avis annuel : plusieurs avis ou plusieurs débits du même montant, lequel est le bon ?';
  for (const c of couples) if (c.proche3 && nbParDebit.get(c.k) === 1 && nbParPapier.get(c.j) === 1) { c.doute = null; c.r3 = true; }
  for (const c of couples) if (c.paypal && (nbParDebit.get(c.k) > 1 || nbParPapier.get(c.j) > 1)) c.doute = 'payé par PayPal (le relevé ne dit pas le marchand) : plusieurs papiers ou plusieurs débits du même montant, lequel est le bon ?';
  const attribue = new Map(), doutes = new Map();
  // V5 fin : échéances d'un échéancier lu déjà prises (une échéance = un débit) ; virements d'une attestation d'artisan en attente
  // de la somme exacte
  const echeancesPrises = registrePieces(), parAttestation = new Map(), cumulAnnuel = new Map();
  // relecture du 06/12 : papier qui porte la référence (« R123456789 ») d'un débit : réservé à ce débit, jamais pris avant par
  // un autre débit du même fournisseur
  const reserve = new Map();
  for (const o of debits) { const r = /\bR\d{9}\b/.exec(o.libelle); const j = r && justifs.find((x) => x.includes(r[0]) && !reserve.has(x)); if (j) reserve.set(j, cleDe(o)); }
  const reserveAutre = (j, cle) => reserve.has(j) && reserve.get(j) !== cle;
  // couples sûrs d'abord (tiers, date) ; un couple douteux (chèque, papier sans date ou sans le fournisseur) ne justifie jamais :
  // il réserve son papier et devient une question
  for (const c of couples.sort((a, b) => Number(!!a.doute) - Number(!!b.doute) || a.score - b.score)) if (!attribue.has(c.k) && !pris.has(c.j)) { attribue.set(c.k, c.j); pris.add(c.j); if (c.doute) doutes.set(c.k, c.doute); }
  // D258 : débit décidé « lmnp <bien> » : seulement un avis annuel (règle ci-dessus), rangé dans le dossier de CE bien, seul candidat dans
  // les deux sens et pas déjà pris par un autre débit
  const platB = (t) => norm(String(t)).replace(/[^a-z]/g, '');
  const avisDec = new Map();
  for (const c of decCouples) if (c.avis && !c.doute && !pris.has(c.j)) { const b = platB(String(decisions[cleDe(debits[c.k])]).replace(/^lmnp\s+/i, '')); if (b && platB(c.j.split('/')[0]).includes(b)) { if (!avisDec.has(c.k)) avisDec.set(c.k, []); avisDec.get(c.k).push(c.j); } }
  const papiersDec = [...avisDec.values()].flat();
  for (const [k, js] of avisDec) if (js.length === 1 && papiersDec.filter((x) => x === js[0]).length === 1) { attribue.set(k, js[0]); pris.add(js[0]); }
  for (const [k, o] of [...debits.entries()].sort((a, b) => a[1].date.localeCompare(b[1].date))) {
    const cle = cleDe(o);
    const lib = norm(o.libelle);
    // D258 : débit décidé « lmnp <bien> » (où il va) dont le papier est trouvé au centime, sans doute : justifié (la décision ne dit
    // que le bien ; le papier est la pièce) ; sinon il reste « décidé » comme avant
    if (decisions[cle] && lmnpBien(decisions[cle]) && attribue.has(k) && !doutes.get(k) && !/hors lmnp/i.test(attribue.get(k))) { resultat.push({ ...o, cle, statut: 'justifié', justif: attribue.get(k), raison: decisions[cle] }); continue; }
    if (decisions[cle]) { resultat.push({ ...o, cle, statut: 'décidé', raison: decisions[cle] }); continue; }
    // point 3 (07/12) : libellé illisible = ligne mal lue du relevé (montant en devise lu comme des euros, suite de ligne) :
    // jamais classée ni rapprochée, question à vérifier sur le relevé
    if (ligneMalLue(o.libelle)) { resultat.push({ ...o, cle, ...question('ligne du relevé mal lue (pas de libellé lisible) : vérifie ce débit sur le relevé', null), malLue: true }); continue; }
    // 06/12 (décision de Franck) : course Bolt ou Uber = FCI par défaut (raison qui le dit) ; le reçu va dans la note de frais FCI
    // (robots/depenses.mjs) ; mois de notes de frais faites à la main : « personnel » comme avant
    const pd = destinationParDefaut(o.libelle, o.compte, o.date);
    if (pd) { resultat.push(pd.destination ? { ...o, cle, statut: 'décidé', raison: pd.raison, destination: pd.destination, parDefaut: true } : { ...o, cle, statut: 'sans facture', raison: pd.avant }); continue; }
    const regle = regleDe(o, lib);
    if (regle) { resultat.push({ ...o, cle, statut: 'sans facture', raison: regle[1], ...(regle[0] ? aValider(regle[1]) : {}) }); continue; }
    const bienRe = bienDe(o);
    // facture rangée dans « Hors LMNP » (Othenys, Nogent…) : le paiement est justifié mais ne compte pas pour le LMNP
    const doute = attribue.has(k) ? doutes.get(k) : null;
    if (attribue.has(k) && !doute) { const j = attribue.get(k); resultat.push(/hors lmnp/i.test(j) ? { ...o, cle, statut: 'sans facture', raison: 'hors LMNP (facture rangée dans Hors LMNP)', justif: j } : { ...o, cle, statut: 'justifié', justif: j }); continue; }
    // V5 fin : rapprochement douteux (chèque, papier sans date, papier sans le fournisseur) : question, jamais justifié
    if (doute) { resultat.push({ ...o, cle, ...question(doute, attribue.get(k)) }); continue; }
    // virement à un artisan (« POUR: Bidjad Bendjeddou ») : son attestation ou sa facture. V5 fin (07/12) : plus jamais « quel qu'en
    // soit le montant » : un virement seul doit valoir le montant du papier au centime (couples ci-dessus) ; plusieurs virements
    // seulement si leur somme vaut EXACTEMENT ce montant (décidé après tous les débits, plus bas) ; sinon question
    const pour = /pour: ?([a-z][a-z' -]{3,40}?)(?: \/|$)/.exec(lib);
    const noms = pour ? pour[1].split(/[ -]+/).filter((w) => w.length > 3 && !/^(chelli|franck)$/.test(w)) : [];
    // relecture du 07/12 (M1) : le papier de l'artisan dont la date est la plus proche du virement (papier sans date en dernier)
    // relecture du 07/12 (F-1) : papier daté à 150 jours au plus ; 151 n'est que la clé de tri d'un papier sans date (en dernier) ;
    // un virement dans la fenêtre de deux papiers datés du même artisan : question, on ne choisit pas
    const ecartNom = (j) => (dateNom(j) ? Math.abs(jour(dateNom(j)) - jour(o.date)) : 151);
    const papiersNom = noms.length ? justifs.filter((j) => !pris.has(j) && noms.some((w) => norm(j).includes(w)) && bienRe.test(j) && !PAS_JUSTIF.test(j) && (!dateNom(j) || ecartNom(j) <= 150)).sort((a, b) => ecartNom(a) - ecartNom(b)) : [];
    const parNom = papiersNom[0];
    if (papiersNom.filter((j) => dateNom(j)).length > 1) { resultat.push({ ...o, cle, ...question(`virement dans la fenêtre de ${papiersNom.filter((j) => dateNom(j)).length} papiers de cet artisan : lequel paie-t-il ?`, parNom) }); continue; }
    if (parNom) { const l = { ...o, cle, statut: 'à justifier', candidat: parNom }; resultat.push(l); parAttestation.set(parNom, [...(parAttestation.get(parNom) || []), l]); continue; }
    const ref = /\bR\d{9}\b/.exec(o.libelle);
    const parRef = ref && justifs.find((j) => !pris.has(j) && j.includes(ref[0]) && !reserveAutre(j, cle)); // V5 : une pièce pour une ligne au plus
    // V5 fin : la référence désigne le débit, mais le montant doit aussi être celui du papier au centime ; sinon question (papier réservé)
    // D101 (R4) : prélèvement qui cite la référence de la facture (« Prelevement Facture R… ») d'un montant au plus égal à
    // celui de la facture (jamais un avoir) : solde de cette facture (mensualités déjà déduites), justifié par elle ; R1 : montant lu
    const f0 = FOURNISSEURS.find(([re]) => re.test(lib)); // relecture D101 (M7) : solde seulement chez un fournisseur des réglages, même tiers
    // D319 (15/12) : la facture (ou l'avoir) porte « prélevé le jj-mm-aaaa X € » dans son nom, recopié de sa ligne « MONTANT PRÉLEVÉ LE … »
    // (reste dû des factures d'avant déduit) : ce montant au centime, prélevé 0 à 7 jours avant le débit, le justifie
    const prel = parRef && /pr[ée]lev[ée] le (\d{2})-(\d{2})-(\d{4}) (\d{1,3}(?:[ .]\d{3})*,\d{2}) ?(?:€|EUR)/i.exec(parRef);
    const ecartPrel = prel ? (Date.parse(`${o.date}T12:00:00Z`) - Date.parse(`${prel[3]}-${prel[2]}-${prel[1]}T12:00:00Z`)) / 864e5 : NaN;
    if (prel && Math.round(montant(prel[4]) * 100) === Math.round(o.montant * 100) && ecartPrel >= 0 && ecartPrel <= 7) { pris.add(parRef); resultat.push({ ...o, cle, statut: 'justifié', justif: parRef, raison: `montant prélevé écrit sur la pièce ${ref[0]} (${prel[4]} € le ${prel[1]}/${prel[2]}/${prel[3]})` }); continue; }
    if (parRef) { pris.add(parRef); const mr = montantDe(parRef); const solde = mr != null && !/\bavoir\b/i.test(parRef) && Math.round(o.montant * 100) < Math.round(mr * 100) && /factur/.test(lib) && !!f0 && f0[1].test(parRef);
      if (solde) { resultat.push({ ...o, cle, statut: 'justifié', justif: parRef, raison: `prélèvement qui cite la facture ${ref[0]} (${euros(mr)} €) : solde de cette facture` }); continue; }
      resultat.push(mr != null && Math.round(mr * 100) === Math.round(o.montant * 100) ? { ...o, cle, statut: 'justifié', justif: parRef } : { ...o, cle, ...question(mr == null ? 'papier qui porte la référence de ce débit, sans montant dans son nom : montant non vérifié' : `papier qui porte la référence de ce débit mais un autre montant (${euros(mr)} €)`, parRef) }); continue; }
    const f = FOURNISSEURS.find(([re]) => re.test(lib));
    // V5 fin : échéancier ou contrat LU (texte de la pièce) du même fournisseur et du même bien : le débit est justifié par SON
    // échéance, au centime, dans la fenêtre « prélèvement » de sa date ; une échéance ne sert qu'à un débit
    let ech = null, dejaPris = null;
    for (const j of justifs) {
      const e = echeanciers[j];
      if (!e || reserveAutre(j, cle) || !bienRe.test(j) || PAS_JUSTIF.test(j) || !(f ? f[1].test(j) : tiersConcorde(tiersDuNom(j), o.libelle))) continue;
      const dn = dateDuNom(j), du = dn.date ? (dn.jourConnu ? dn.date : `${dn.date.slice(0, 7)}-01`) : null;
      const au = du ? new Date(Date.parse(`${du}T12:00:00Z`) + 365 * 864e5).toISOString().slice(0, 10) : null;
      const fen = { ...e, du: e.du || du, au: e.au || au }; // D101 : période écrite dans le nom de l'échéancier
      const x = echeanceExacte(fen, o, j, echeancesPrises);
      if (x) { ech = { j, x }; break; }
      if (!dejaPris && echeanceExacte(fen, o, j, registrePieces())) dejaPris = j; // l'échéance existe mais un autre débit l'a prise
    }
    // relecture du 07/12 : 2e débit sur une échéance déjà prise : prélèvement en double ?
    if (!ech && dejaPris) { resultat.push({ ...o, cle, ...question(`l’échéance de ${euros(o.montant)} € de l’échéancier est déjà justifiée par un autre prélèvement : prélèvement en double ?`, dejaPris) }); continue; }
    if (ech) { resultat.push({ ...o, cle, statut: 'justifié', justif: ech.j, echeance: ech.x.date, raison: echeanciers[ech.j].mensualiteDuNom ? `mensualité ${ech.x.date} de l'échéancier (${euros(ech.x.centimes / 100)} € par mois, écrit dans son nom)` : `échéance ${ech.x.date} lue sur l'échéancier (${euros(ech.x.centimes / 100)} €)` }); continue; }
    // D101 (R7) : cotisation annuelle payée par mois (assurance) : avis de l'année (« <année>-<année+1> » ou « annuel », total dans le nom
    // ou lu), du fournisseur du débit (réglage « couvre plusieurs mois »), même bien ; prélèvement = total / 12 à 1 % près, de 10 jours
    // avant l'avis à 400 jours après ; la somme des prélèvements rattachés ne dépasse jamais le total
    // relecture D101 (G2, M5) : jamais un fournisseur « mensualisé » (énergie : la facture annuelle est une régularisation), jamais un
    // papier déjà pris ni une régularisation ; deux avis possibles = pas de choix (question gardée)
    const ans = !f || !f[4] || f[3] ? [] : justifs.map((j) => ({ j, t: montantDe(j), dn: dateDuNom(j) })).filter(({ j, t, dn }) => {
      if (pris.has(j) || /r[ée]gularisation|\bsolde\b/i.test(j)) return false;
      const p = /\b(20\d\d)\s*[-–/]\s*(20\d\d)\b/.exec(j);
      if (t == null || !dn.date || !dn.jourConnu || !(/annuel/i.test(j) || (p && Number(p[2]) === Number(p[1]) + 1)) || /\bavoir\b|attestation/i.test(j)) return false; // l'attestation n'est pas l'avis de cotisation
      if (reserveAutre(j, cle) || !f[1].test(j) || !bienRe.test(j) || PAS_JUSTIF.test(j)) return false;
      const e = jour(o.date) - jour(dn.date), mois = Math.round(t * 100) / 12, c = Math.round(o.montant * 100);
      return e >= -10 && e <= 400 && Math.abs(c - mois) <= mois * 0.01 && (cumulAnnuel.get(j) || 0) + c <= Math.round(t * 100);
    });
    const an = ans.length === 1 ? ans[0] : null;
    if (an) {
      const c = Math.round(o.montant * 100); cumulAnnuel.set(an.j, (cumulAnnuel.get(an.j) || 0) + c);
      resultat.push({ ...o, cle, statut: 'justifié', justif: an.j, raison: `cotisation annuelle de ${euros(an.t)} € payée par mois (${euros(cumulAnnuel.get(an.j) / 100)} € rattachés sur ${euros(an.t)} €)` });
      continue;
    }
    // même fournisseur, même bien, date proche, et pas un autre montant écrit dans le nom (sinon c'est une autre facture)
    // appel de copro numéroté (« Appel 2 ») : le justificatif doit être celui du même trimestre (« T2 »)
    const tri = /\bappel (\d)\b/.exec(lib);
    const convient = (j) => !reserveAutre(j, cle) && (!tri || new RegExp(`\\bT${tri[1]}\\b`).test(j)) && f[1].test(j) && bienRe.test(j) && !PAS_JUSTIF.test(j) && (f[3] || !/\d,\d{2}\s*(€|EUR)/i.test(j))
      && !j.includes(`LMNP${Number(o.date.slice(2, 4)) - 1}/`) && !new RegExp(`(janv?|f[ée]v|mars|avr|mai|juin|juil|ao[uû]t|sept?|oct|nov|d[ée]c)[a-z]*${Number(o.date.slice(2, 4)) - 1}\\b`, 'i').test(j)
      && dateNom(j) && Math.abs(jour(dateNom(j)) - jour(o.date)) <= f[2];
    // V5 fin : papier du même fournisseur sans le montant du débit (facture d'une mensualité d'un autre montant, papier sans montant,
    // échéancier ou contrat non lu) : jamais justifié, question avec le papier en candidat ; il n'est pas pris (la facture de
    // régularisation garde son propre débit, au centime)
    const proche = f && justifs.filter((j) => !pris.has(j) && convient(j)).sort((a, b) => Math.abs(jour(dateNom(a)) - jour(o.date)) - Math.abs(jour(dateNom(b)) - jour(o.date)))[0];
    if (proche) {
      resultat.push({ ...o, cle, ...question(montantNom(proche) != null
        ? `mensualité : le papier du fournisseur porte un autre montant (${euros(montantNom(proche))} €) ; sans échéancier lu, le montant de ce prélèvement n’est pas vérifié`
        : 'papier du fournisseur sans montant dans son nom (ou échéancier non lu) : le montant de ce prélèvement n’est pas vérifié', proche) });
      continue;
    }
    // achats en ligne ou en magasin : une commande = plusieurs factures (une par article), ou un ticket groupé = plusieurs paiements
    const groupe = GROUPES.find(([re]) => re.test(lib));
    if (groupe) {
      const cands = justifs.filter((j) => !pris.has(j) && groupe[1].test(j) && villeOk(lib, norm(j)) && dateNom(j) && Math.abs(jour(dateNom(j)) - jour(o.date)) <= 6)
        .map((j) => ({ j, m: montantNom(j) })).filter((x) => x.m);
      const somme = sousSomme(cands.map((x) => x.m), o.montant, 4);
      // somme exacte au centime de 2 à 4 papiers de la même enseigne, à 6 jours au plus : règle exacte (V5)
      if (somme) { somme.forEach((i) => pris.add(cands[i].j)); resultat.push({ ...o, cle, statut: 'justifié', justif: somme.map((i) => cands[i].j).join(' + ') }); continue; }
      // V5 fin : ticket groupé d'un montant plus grand que le débit : pas une somme exacte, question
      const ticket = o.montant < 60 && cands.find((x) => /tickets?|lot /i.test(x.j) && x.m >= o.montant);
      if (ticket) { resultat.push({ ...o, cle, ...question('ticket groupé d’un montant plus grand que ce paiement : quelle part le concerne ?', ticket.j) }); continue; }
    }
    // Amazon sur un compte mixte : les achats LMNP 2026 ont été triés commande par commande (26/10) ; ce qui ne correspond à aucune facture rangée est perso
    // point 3 (07/12) : débit sans papier d'un compte mixte (sans piste du bien), ou achat en ligne d'un compte mixte ou perso
    // (réglage comptesAchatsPerso) sans facture rangée : jamais « perso probable » deviné. La personne décide une fois par
    // marchand (écran des marchands) ; sinon « à justifier », à rattacher
    const mixte = MIXTES.test(o.compte || '') && !PISTE_LMNP.test(libellePiste(lib));
    const achatEnLigne = (MIXTES.test(o.compte || '') || ACHATS_PERSO.test(o.compte || '')) && ACHATS_EN_LIGNE.test(lib);
    if (mixte || achatEnLigne) {
      const m = cleMarchand(o.libelle), dm = m ? decisions[cleDecisionMarchand(m)] : null;
      const d = dateDecision(dm, 'perso'), pro = dateDecision(dm, 'pro');
      // 08/12 : marchand dit « pro » par la personne : papier attendu (LMNP, FCI ou Chelsy), jamais perso
      if (pro) { resultat.push({ ...o, cle, statut: 'à justifier', piste: 'papier attendu', marchand: m }); continue; }
      if (d) { resultat.push({ ...o, cle, statut: 'décidé', raison: raisonMarchand(m, d), marchand: m }); continue; }
      // 08/12 (décision de Franck) : défaut des réglages (sansFactureMixte) : perso tant qu'aucune facture n'est rangée ; une facture
      // LMNP rangée plus tard est trouvée ci-dessus au passage suivant, une facture FCI ou Chelsy par robots/depenses.mjs › ventiler
      // D474 (17/12/2026, règle d'expert-comptable, ordre du coordinateur) : D428 ANNULÉE, retour au comptage d'avant (D28) : tout débit
      // d'un compte perso sans facture rangée (achat en ligne compris) est perso par défaut : sans pièce il n'est jamais déductible
      // (CGI art. 39-1 et 54) ; la facture rangée qui prouve l'usage LMNP est cherchée avant (justifié) et le reclasse seule au passage
      // suivant ; « pro » par marchand reste possible. Limite connue (relecture) : une facture Amazon LMNP rangée sans le montant exact
      // ne retient pas le débit (comme avant D428).
      if (MIXTE_DEFAUT) { resultat.push({ ...o, cle, statut: 'sans facture', raison: MIXTE_DEFAUT.raison, parDefautMixte: true, ...(m ? { marchand: m } : {}), ...aValider(MIXTE_DEFAUT.raison) }); continue; }
      resultat.push({ ...o, cle, statut: 'à justifier', piste: 'à rattacher', ...(m ? { marchand: m } : {}) });
      continue;
    }
    resultat.push({ ...o, cle, statut: 'à justifier', fournisseur: f ? 'connu' : null });
  }
  // V5 fin : attestation d'artisan pour plusieurs virements : justifiés seulement si leur somme vaut EXACTEMENT le montant écrit sur
  // le papier (2 à 6 virements) ; sinon question (montant absent du nom, ou somme différente, montants dits)
  for (const [j, ls] of parAttestation) {
    const m = montantNom(j);
    // relecture du 07/12 (M1) : plusieurs groupes de virements qui tombent juste : on ne choisit pas, question
    const groupes = m != null ? sousSommes(ls.map((l) => l.montant), m, 6) : [];
    const idx = groupes.length === 1 ? groupes[0] : null;
    const dans = new Set(idx ? idx.map((i) => ls[i]) : []);
    if (idx) pris.add(j);
    const cles = ls.filter((l) => dans.has(l)).map((l) => l.cle), total = ls.reduce((t, l) => t + Math.round(l.montant * 100), 0);
    for (const l of ls) {
      const { candidat: _c, ...b } = l;
      resultat[resultat.indexOf(l)] = dans.has(l) ? { ...b, statut: 'justifié', justif: j, ...(cles.length > 1 ? { plusieursDebits: cles } : {}) }
        : { ...b, ...question(m == null ? 'attestation ou facture sans montant dans son nom : combien couvre-t-elle ?' : groupes.length > 1 ? `papier de ${euros(m)} € : plusieurs groupes de ces virements font exactement ce montant ; lesquels le paient ?` : `papier de ${euros(m)} € : ${ls.length > 1 ? `ces ${ls.length} virements font ${euros(total / 100)} €` : `ce virement fait ${euros(l.montant)} €`}, pas la somme exacte`, j) };
    }
  }
  ticketsGroupes(resultat, justifs, pris, { montantDe, ticketsLus, accepte: (j, o) => bienDe(o).test(j) && villeOk(norm(o.libelle), norm(j)) });
  // D174 (15/12) : PDF de tickets groupés de la même enseigne, rangé dans un bien payé par ce compte et dans la ville du libellé,
  // dont un ticket LU a le montant du paiement au centime ; paiement du jour de début - 1 à 6 jours après la fin de la période ;
  // un ticket ne sert qu'une fois ; la somme rattachée ne dépasse jamais le total du nom ; deux PDF possibles = on ne choisit pas.
  // 2e relecture D174 (prod 15/12) : passe APRÈS la somme exacte du PDF entier (ticketsGroupes) : un PDF dont tous les tickets ont
  // leur paiement reste justifié en bloc, même si l'OCR n'a pas lu chaque ticket ; seuls les paiements encore à justifier sont repris
  const ticketPris = new Set(), cumulTickets = new Map(), parTicketJ = new Set();
  for (const l of [...resultat].filter((x) => x.statut === 'à justifier' && !x.malLue && !x.regleAValider).sort((x, y) => x.date.localeCompare(y.date))) {
    const lib = norm(l.libelle || ''), groupe = GROUPES.find(([re]) => re.test(lib));
    if (!groupe || ACHATS_EN_LIGNE.test(lib)) continue;
    const c = Math.round(l.montant * 100), nEns = ENSEIGNES.find((e) => new RegExp(`\\b${e}`).test(lib));
    const parTicket = justifs.filter((j) => {
      const lus = ticketsLus[j], dj = dateNom(j), fin = finDesTickets(j), t = montantNom(j);
      if (!Array.isArray(lus) || !lus.includes(c) || !dj || !fin || t == null || !groupe[1].test(j) || !LOT_DE_TICKETS.test(String(j).split('/').pop() || '')) return false;
      if (/\bavoir\b|hors lmnp/i.test(j) || PAS_JUSTIF.test(j) || !bienDe(l).test(j) || !villeOk(lib, norm(j))) return false;
      if (!nEns || !new RegExp(`\\b${nEns}`).test(norm(j))) return false; // même enseigne dans le libellé et dans le papier
      // relecture D174 (G1) : PDF déjà pris par une autre règle (couple au montant, somme de papiers, référence, PDF entier) : jamais repris
      if ((pris.has(j) && !parTicketJ.has(j)) || reserveAutre(j, l.cle)) return false;
      if (ticketPris.has(`${j}|${c}`) || (cumulTickets.get(j) || 0) + c > Math.round(t * 100)) return false;
      return jour(l.date) >= jour(dj) - 1 && jour(l.date) <= jour(fin) + 6;
    });
    if (!parTicket.length) continue;
    const { question: _q, candidat: _c, piste: _p, fournisseur: _f, ...b } = l;
    if (parTicket.length > 1) { resultat[resultat.indexOf(l)] = { ...b, ...question(`ticket de ${euros(l.montant)} € lu dans ${parTicket.length} PDF de tickets groupés : lequel est le bon ?`, parTicket[0]) }; continue; }
    const j = parTicket[0];
    ticketPris.add(`${j}|${c}`); cumulTickets.set(j, (cumulTickets.get(j) || 0) + c); pris.add(j); parTicketJ.add(j);
    resultat[resultat.indexOf(l)] = { ...b, statut: 'justifié', justif: j, parTicket: true, raison: `ticket de ${euros(l.montant)} € lu dans le PDF des tickets groupés` };
  }
  // 06/12 (COL9) : facture payée en plusieurs fois, appel de fonds en 2 prélèvements : jamais plus que le montant du papier
  // point 3 (07/12) : achat en ligne (réglage achatsEnLigne) : des dizaines de petites commandes tombent au centime sur une facture
  // par hasard (essai sur le vrai pointage) : jamais justifié par une somme, il reste à rattacher
  const fin = unPapierPlusieursDebits(resultat, justifs, { echeanciers, groupeOk: (ls) => !ls.some((l) => ACHATS_EN_LIGNE.test(l.libelle || '')), accepte: (j, o) => bienDe(o).test(j) && villeOk(norm(o.libelle), norm(j)), exclu: (j) => /\bavoir\b|hors lmnp/i.test(j) || PAS_JUSTIF.test(j) });
  // D353 (16/12/2026) : débit décidé vers le LMNP (cause des « payées sans pièce » : facture Fideliance 1 032 € rangée dans Commun,
  // jamais cherchée parce que la décision arrêtait tout). Relecture D353 : passe APRÈS toutes les règles des débits non décidés (ils
  // gardent leurs papiers) ; papier trouvé par la règle ordinaire (montant au centime, daté dans sa fenêtre, fournisseur cité, aucun
  // doute, jamais PayPal sans marchand), libre (ni pièce ni candidat d'une autre ligne, ni réservé par sa référence), rangé dans le
  // dossier du bien décidé ou dans Commun si la décision nomme un bien, seul possible dans les deux sens = justifié, décision gardée
  const utilises = new Set([...pris, ...fin.flatMap((l) => [l.justif, l.candidat].filter(Boolean))]);
  const fiche = (/** @type {string} */ j) => fichierBanque({ nom: String(j).split('/').pop() });
  const fichesUtilisees = [...utilises].map(fiche);
  const nomsBiens = ((CONFIG_LMNP && CONFIG_LMNP.biens) || []).map((b) => platB(String(b && b.nom || '').replace(/\(.*?\)/g, ''))).filter((n) => n.length >= 4);
  const parCle = new Map(); for (const l of fin) parCle.set(l.cle, parCle.has(l.cle) ? null : l);
  const decLibres = decCouples.filter((c) => {
    const dec = decisions[cleDe(debits[c.k])], l = parCle.get(cleDe(debits[c.k]));
    if (c.avis || c.doute || c.paypal || utilises.has(c.j) || fichesUtilisees.some((x) => memePapier(fiche(c.j), x)) || /hors lmnp/i.test(c.j) || reserveAutre(c.j, cleDe(debits[c.k])) || !lmnpVers(dec) || !l || l.statut !== 'décidé') return false;
    if (COMMUN && COMMUN.test(c.j)) return true;
    // relecture D353 (GRAVE) : papier rangé dans le dossier d'un bien : si la décision nomme un ou des biens (« lmnp Arles - eau »),
    // seulement le dossier de l'un d'eux ; sinon les biens payés par ce compte (filtre ordinaire des couples)
    const nommes = nomsBiens.filter((n) => platB(dec).includes(n));
    return !nommes.length || nommes.some((n) => platB(c.j.split('/').slice(0, -1).join('/')).includes(n)); // dossiers seuls, jamais le nom du fichier
  });
  for (const c of decLibres) {
    if (decLibres.filter((x) => x.k === c.k).length !== 1 || decLibres.filter((x) => x.j === c.j).length !== 1) continue;
    const l = parCle.get(cleDe(debits[c.k]));
    fin[fin.indexOf(l)] = { ...l, statut: 'justifié', justif: c.j };
  }
  return achatsAnnules(fin, ops);
}

// D101 (R5) : ticket groupé (« <enseigne> - 3 tickets … - <total> € », « Lot A 12 tickets ») = plusieurs paiements carte de la même
// enseigne (réglage groupes), du même compte, à 6 jours au plus de la date du papier, dont la somme tombe AU CENTIME sur son montant ;
// un seul groupe possible (sinon on ne choisit pas) ; jamais pour un achat en ligne (réglage achatsEnLigne : des petites commandes
// tombent juste par hasard) ; le papier ne sert qu'une fois
function ticketsGroupes(resultat, justifs, pris, { montantDe, accepte, ticketsLus = {} }) {
  for (const j of justifs) {
    const g = GROUPES.find(([, rj]) => rj.test(j)), m = montantDe(j), dj = dateNom(j);
    if (!g || m == null || !dj || pris.has(j) || !/\btickets?\b|\blot\b/i.test(j) || /\bavoir\b|hors lmnp/i.test(j) || PAS_JUSTIF.test(j)) continue;
    // relecture D101 (G4) : même enseigne connue dans le libellé et dans le papier (le groupe des réglages en mélange plusieurs)
    const nj = norm(j), memeEnseigne = (l) => { const e = ENSEIGNES.find((x) => new RegExp(`\\b${x}`).test(norm(l.libelle || ''))); return !!e && new RegExp(`\\b${e}`).test(nj); };
    const ls = resultat.filter((l) => l.statut === 'à justifier' && !l.malLue && g[0].test(l.libelle || '') && memeEnseigne(l) && !ACHATS_EN_LIGNE.test(l.libelle || '') && accepte(j, l) && Math.abs(jour(dj) - jour(l.date)) <= 6);
    const groupes = [];
    for (const compte of new Set(ls.map((l) => l.compte))) {
      const lc = ls.filter((l) => l.compte === compte);
      if (lc.length > 20) { groupes.push(null, null); break; } // trop de paiements pour une recherche sûre : on ne choisit pas
      for (const idx of sousSommes(lc.map((l) => l.montant), m, 12, 2)) groupes.push(idx.map((i) => lc[i]));
    }
    if (groupes.length !== 1 || groupes[0].length < 2) continue;
    // 2e relecture D174 (M2) : tickets lus dans le texte du PDF : le bloc doit contenir chacun d'eux, sinon il contredit le papier lu
    const lus = Array.isArray(ticketsLus[j]) ? ticketsLus[j] : [], dansBloc = groupes[0].map((l) => Math.round(l.montant * 100));
    if (lus.some((c) => !dansBloc.includes(c))) continue;
    pris.add(j);
    const cles = groupes[0].map((l) => l.cle);
    for (const l of groupes[0]) { const { question: _q, candidat: _c, piste: _p, fournisseur: _f, ...b } = l; resultat[resultat.indexOf(l)] = { ...b, statut: 'justifié', justif: j, plusieursDebits: cles, raison: `ticket groupé de ${euros(m)} € = somme exacte de ${cles.length} paiements` }; }
  }
}

export { euros };

// V3 : période d'un relevé et jugement d'un relevé lu (lu, 0 opération accepté, non lu) : robots/releves_lecture.mjs
export { periodeDuReleve } from './releves_lecture.mjs';

// D317 (15/12/2026) : achat annulé : débit encore à justifier, puis crédit du MÊME marchand sur le même compte, même montant au
// centime, dans les 60 jours après : le marchand a rendu l'argent, ni charge ni recette, aucune pièce requise (PCG : l'avoir annule
// la charge ; config/pointage.json › reglesSourcees). Un crédit n'annule qu'un débit ; marchand illisible ou ambigu : rien.
export const ACHAT_ANNULE = 'achat annulé (remboursé au centime par le marchand)';
const SANS_CODE_REMB = /\bremb(t|oursement)?\b|\brefund:?|\bretour\b/gi;
/** @param {any[]} resultat @param {any[]} ops */
export function achatsAnnules(resultat, ops) {
  const cts = (x) => Math.round(Number(x) * 100), j = (d) => Date.parse(`${d}T12:00:00Z`) / 864e5;
  // relecture : jamais un virement (« de X » et « vers X » donnent le même marchand) : seulement un crédit écrit par la banque
  // pour un marchand (remboursement carte, Refund, crédit carte bunq)
  const VIREMENT = /\bvir(ement)?\b|\bvir\.|\bsepa\b|\bwero\b|\bremise\b|\bcheque\b|\bchq\b/i;
  const credits = (ops || []).filter((o) => o && o.sens === 'credit' && !VIREMENT.test(String(o.libelle || '').split(' / ')[0])).map((o) => ({ o, m: cleMarchand(String(o.libelle || '').split(' / ')[0].replace(SANS_CODE_REMB, ' ')) }));
  const tousDebits = (ops || []).filter((o) => o && o.sens !== 'credit');
  const pris = new Set();
  for (const l of [...resultat].sort((a, b) => String(a.date).localeCompare(String(b.date)))) {
    if (l.statut !== 'à justifier' || l.malLue) continue;
    const m = cleMarchand(String(l.libelle || '').split(' / ')[0]);
    if (!m) continue;
    const cs = credits.filter((c) => !pris.has(c) && c.m === m && c.o.compte === l.compte && cts(c.o.montant) === cts(l.montant) && j(c.o.date) >= j(l.date) && j(c.o.date) - j(l.date) <= 60);
    if (cs.length !== 1) continue;
    // relecture : UN seul débit du compte (tous statuts) de ce marchand et de ce montant dans les 60 jours avant le crédit ; sinon
    // le crédit rend peut-être une charge déjà justifiée : rien
    const c0 = cs[0].o, memes = tousDebits.filter((o) => o.compte === l.compte && cts(o.montant) === cts(l.montant) && cleMarchand(String(o.libelle || '').split(' / ')[0]) === m && j(o.date) <= j(c0.date) && j(c0.date) - j(o.date) <= 60);
    if (memes.length !== 1) continue;
    pris.add(cs[0]);
    resultat[resultat.indexOf(l)] = { ...l, statut: 'sans facture', raison: ACHAT_ANNULE, regleSource: sourceRegle(CONFIG_POINTAGE, ACHAT_ANNULE) || undefined, annulePar: `${cs[0].o.date}|${cts(cs[0].o.montant)}`, piste: undefined, candidat: undefined, marchand: undefined };
  }
  return resultat;
}

/** D346 (16/12/2026) : un même mouvement lu sur deux relevés qui se chevauchent (bunq « 07-06 au 26-10 » et « 10-01 au 16-12 », exportés
 * dans deux langues ou avec une coupure de ligne différente : « ID de transaction » / « Transaction ID », « ID.61449- 15 » /
 * « ID.6144915 ») : gardé une fois.
 *  1. libellé identique, même compte (n° compatible), jour, montant et sens : une fois (règle d'avant, tous relevés) ;
 *  2. sinon, mouvement d'un autre relevé du même compte (n° de compte lu dans les deux noms et différent = autre compte), même jour,
 *     montant et sens, jour STRICTEMENT dans les deux périodes lues (chaque relevé liste tous les mouvements de ce jour) : apparié un
 *     pour un (on garde au plus le nombre du relevé qui en compte le plus, jamais la somme). Jour d'arrêté ou période inconnue : gardé.
 * ops = [{ compte, date, montant, sens, libelle, releve, releveDu, releveAu }] ; renvoie les ops sans ces 3 champs, dans l'ordre. Pur. */
export function dedoublonner(ops, retires) {
  // D426 (lot 1, A8 ; MAR5 « jamais retiré en silence ») : chaque mouvement écarté comme 2e lecture est noté dans retires (si donné),
  // avec le relevé gardé : la liste est déposée avec le pointage et montrée à l'écran (jamais supprimé sans trace)
  const note = (/** @type {any} */ o, /** @type {any} */ g, /** @type {string} */ raison) => { if (Array.isArray(retires)) retires.push({ compte: o.compte, date: o.date, montant: o.montant, sens: o.sens || '', libelle: String(o.libelle || '').slice(0, 120), releve: o.releve || '', garde: (g && g.releve) || '', raison }); };
  const num = (/** @type {any} */ o) => { const m = /(\d{8,}[A-Z]?)/.exec(String(o.releve || '').replace(/(?:^|\D)20\d{6}(?!\d)/g, ' ')); return m ? m[1] : ''; }; // date AAAAMMJJ ôtée
  const dedans = (/** @type {any} */ o) => !!o.releveDu && !!o.releveAu && o.date > o.releveDu && o.date < o.releveAu;
  const idTx = (/** @type {any} */ o) => { const m = /(?:transaction id|id de transaction)\s*:\s*([A-Za-z0-9+]{10,})/i.exec(String(o.libelle || '')); return m ? m[1] : ''; };
  const parBase = new Map(), out = [], vusFichier = new Map();
  for (const o of ops || []) {
    const base = `${o.compte}|${o.date}|${o.montant}|${o.sens || ''}`;
    const memeCompte = (/** @type {any} */ g) => !num(g.o) || !num(o) || num(g.o) === num(o);
    const gardes = parBase.get(base) || [];
    // D348 : même identifiant de transaction de la banque (« Transaction ID: X » / « ID de transaction : X », export anglais ou
    // français du même compte) = la même opération, même un jour d'arrêté partagé (le texte autour peut différer : « Loyer » ajouté)
    // D361 (16/12/2026 : 3 débits « CARTE X2204 30/03 AMAZON PAYMENTS 45,59 » du même relevé SG gardés une fois) : des lignes identiques
    // d'UN MÊME relevé sont des opérations distinctes ; seul un autre relevé (ou une origine inconnue) est un doublon
    // relecture D361 : on garde au plus le nombre du relevé qui en compte le plus (r1 : 1 ligne, r2 : 3 lignes → 3, dans tout ordre)
    const fichier = o.releveId || o.releve || '';
    const pareil = (/** @type {any} */ g) => (g.o.libelle === o.libelle || (!!idTx(o) && idTx(g.o) === idTx(o))) && memeCompte(g);
    if (!fichier) { const g = gardes.find(pareil); if (g) { note(o, g, 'même mouvement, relevé inconnu'); continue; } }
    else {
      const cle = `${base}|${o.libelle}|${fichier}`; vusFichier.set(cle, (vusFichier.get(cle) || 0) + 1);
      if (vusFichier.get(cle) <= gardes.filter(pareil).length) { note(o, gardes.find((g) => pareil(g) && g.releve !== o.releve) || gardes.find(pareil), 'même mouvement lu sur un autre relevé'); continue; }
    }
    const jumeau = dedans(o) && gardes.find((g) => !pareil(g) && !(g.pris || new Set()).has(o.releve) && g.releve !== o.releve && dedans(g.o) && memeCompte(g)); // relecture D361 : libellé identique = règle 1 seule
    if (jumeau) { (jumeau.pris = jumeau.pris || new Set()).add(o.releve); note(o, jumeau, 'même jour, montant et sens sur deux relevés du même compte'); continue; } // relecture : apparié une fois PAR relevé (3 relevés = 1)
    gardes.push({ o, releve: o.releve }); parBase.set(base, gardes);
    const { releve, releveId, releveDu, releveAu, ...x } = o; out.push(x);
  }
  return out;
}
