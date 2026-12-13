// Pointage bancaire LMNP (09/11, décision de Franck) : chaque sortie d'argent des comptes des biens doit avoir un justificatif.
// Le robot lit les relevés (texte extrait par pdftotext -layout), trouve les débits, et cherche un justificatif dans OneDrive.
// Résultat : la liste des paiements sans justificatif, affichée dans l'outil LMNP (« Ce qui manque »). Aucune IA : des règles.
import { POINTAGE as CONFIG_POINTAGE, destinationParDefaut } from '../api/_config.js'; // règles propres aux comptes et fournisseurs : config/pointage.json
import { unPapierPlusieursDebits } from './pointage_plusieurs.mjs'; // 06/12 (COL9) : 1 papier pour plusieurs débits
import { ligneMalLue, cleMarchand, cleDecisionMarchand, toutesLesRegles, regleMixte, dateDecision, raisonMarchand } from '../api/_marchands.js'; // point 3 (07/12)
import { papierCouvrant, nomDansFenetre, periodePiece, ecartJours, tiersConcorde, tiersDuNom, sommeExacteCentimes, dateDuNom, question, echeanceExacte, registrePieces } from '../api/_rapprochement.js'; // V5 : règles uniques du rapprochement

const NB = /(\d{1,3}(?:[ .]\d{3})*,\d{2})/g;
const montant = (s) => Number(String(s).replace(/[ .]/g, '').replace(',', '.'));
const euros = (n) => n.toFixed(2).replace('.', ',');

// Relevé « à colonnes » (LCL, BRED, Crédit Agricole) : débit ou crédit selon la colonne où tombe le montant
export function lireColonnes(texte, an) {
  const lignes = texte.split('\n');
  const ops = [];
  let colDeb = -1, colCre = -1, cur = null;
  for (const l of lignes) {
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
      cur = { date: `${m[3] || (mois > 10 && an.moisFin < 3 ? an.an - 1 : an.an)}-${m[2]}-${m[1]}`, libelle, montant: montant(dern[1]), sens };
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
const DEBUT_DATE_TR = /^\s*\d{2}(\s+(janv|f[ée]vr|mars|avr|mai|juin|juil|ao[ûu]t|sept|oct|nov|d[ée]c)\.?)?\s*(\s{2,}|$)/i;
/** Texte d'une opération Trade Republic écrite sur plusieurs lignes (colonnes à gauche du montant). @param {string[]} lignes @param {number} kDate @param {number} i @param {number} col */
export function libelleSurPlusieursLignes(lignes, kDate, i, col) {
  const morceaux = [];
  const garder = (t) => { const x = t.slice(0, col).replace(/^\s*\d{2}\s+\S+\.(?=\s|$)/, ' ').replace(/(^|\s)(20\d\d)(?=\s|$)/g, ' ').replace(/\s{2,}/g, ' ').trim(); if (x) morceaux.push(x); };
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
    for (let k = i; k >= Math.max(0, i - 2) && !d; k--) { d = /^(\d{2}) (janv|f[ée]vr|mars|avr|mai|juin|juil|ao[ûu]t|sept|oct|nov|d[ée]c)\./i.exec(lignes[k]); if (d) kDate = k; }
    for (let k = i; k <= Math.min(lignes.length - 1, i + 2) && !an; k++) an = /^(20\d\d)\b/.exec(lignes[k]);
    if (!d || !an) continue;
    const mt = nums[nums.length - 2];
    const sens = Math.abs(mt.index - colE) < Math.abs(mt.index - colS) ? 'credit' : 'debit';
    const mois = MOIS_TR[d[2].toLowerCase().normalize('NFC')] || MOIS_TR[norm(d[2])];
    let libelle = l.slice(0, mt.index).replace(/^\s*\d{2} \S+\.?/, '').replace(/\s{2,}/g, ' ').trim();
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
export function pointer(ops, justifs, decisions = {}, { echeanciers = {} } = {}) {
  echeanciers = echeanciers || {}; // relecture du 07/12 : null = aucun échéancier lu
  const parMontant = new Map();
  // un avoir (« -12,00 », « moins 26,98 », « avoir ») n'est jamais le justificatif d'un paiement
  for (const j of justifs) if (!/\bavoir\b/i.test(j)) for (const x of j.matchAll(/(?<![-\d]|moins )(\d{1,3}(?:[ .]\d{3})*[,.]\d{2}|\d{4,6}[,.]\d{2})\s*(€|EUR|eur)/g)) {
    const k = montant(x[1].replace(/\.(\d{2})$/, ',$1'));
    if (!parMontant.has(k)) parMontant.set(k, []);
    parMontant.get(k).push(j);
  }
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
  const aValider = (raison) => { const k = cleRegle.get(raison); return k && !dateDecision(decisions[k], 'valide') ? { regleAValider: k } : {}; };
  const bienDe = (o) => (BIENS_COMPTE.find(([re]) => re.test(o.compte)) || [null, /./])[1];
  // Montant exact : on attribue d'abord les couples les plus sûrs (même fournisseur dans le nom, date la plus proche), un justificatif par paiement
  const couples = [];
  debits.forEach((o, k) => {
    const lib = norm(o.libelle);
    if (decisions[cleDe(o)] || ligneMalLue(o.libelle) || destinationParDefaut(o.libelle, o.compte, o.date) || regleDe(o, lib)) return;
    const mots = (lib.match(/[a-z]{4,}/g) || []).filter((w) => !/^(carte|prlv|prelevement|europeen|sepa|commerce|electronique|mastercard|payments|virement|instantane|emis|facture|votre|suite|logement|energie|divers|frais|professionnels)$/.test(w));
    const pourNom = /pour: ?([a-z][a-z' -]{3,40}?)(?: \/|$)/.exec(lib);
    const nomsPour = pourNom ? pourNom[1].split(/[ -]+/).filter((w) => w.length > 3) : [];
    const a = (e, s) => new RegExp(`\\b${e}`).test(s);
    const enseigne = ENSEIGNES.find((e) => a(e, lib));
    for (const j of parMontant.get(o.montant) || []) {
      const nj = norm(j);
      if (!bienDe(o).test(j) || !villeOk(lib, nj)) continue;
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
      const tiers = !cheque && (tiersConcorde(tiersDuNom(j), o.libelle) || (!!refDebit && j.includes(refDebit[0])));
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
      const doute = cheque ? 'chèque : le relevé ne dit pas à qui ; ce papier du même montant est-il le bon ?' : !tiers ? 'le nom du papier ne cite pas le fournisseur du relevé : est-ce bien ce papier ?' : !pj ? 'papier sans date lisible : est-ce bien le paiement de ce papier ?' : null;
      couples.push({ k, j, doute: viaPaypal && !tiers ? null : doute, paypal: viaPaypal && !tiers, score: ecart + (tiers ? 0 : 300) - (mots.some((w) => norm(j).includes(w)) ? 200 : 0) });
    }
  });
  // D99 : plusieurs papiers possibles pour un même prélèvement PayPal = question (le marchand n'est pas dans le relevé)
  // relecture D99 : « seul possible » dans les deux sens : un seul papier pour ce débit ET aucun autre débit pour ce papier
  const nbParDebit = new Map(), nbParPapier = new Map();
  for (const c of couples) { nbParDebit.set(c.k, (nbParDebit.get(c.k) || 0) + 1); nbParPapier.set(c.j, (nbParPapier.get(c.j) || 0) + 1); }
  for (const c of couples) if (c.paypal && (nbParDebit.get(c.k) > 1 || nbParPapier.get(c.j) > 1)) c.doute = 'payé par PayPal (le relevé ne dit pas le marchand) : plusieurs papiers ou plusieurs débits du même montant, lequel est le bon ?';
  const attribue = new Map(), doutes = new Map();
  // V5 fin : échéances d'un échéancier lu déjà prises (une échéance = un débit) ; virements d'une attestation d'artisan en attente
  // de la somme exacte
  const echeancesPrises = registrePieces(), parAttestation = new Map();
  // relecture du 06/12 : papier qui porte la référence (« R123456789 ») d'un débit : réservé à ce débit, jamais pris avant par
  // un autre débit du même fournisseur
  const reserve = new Map();
  for (const o of debits) { const r = /\bR\d{9}\b/.exec(o.libelle); const j = r && justifs.find((x) => x.includes(r[0]) && !reserve.has(x)); if (j) reserve.set(j, cleDe(o)); }
  const reserveAutre = (j, cle) => reserve.has(j) && reserve.get(j) !== cle;
  // couples sûrs d'abord (tiers, date) ; un couple douteux (chèque, papier sans date ou sans le fournisseur) ne justifie jamais :
  // il réserve son papier et devient une question
  for (const c of couples.sort((a, b) => Number(!!a.doute) - Number(!!b.doute) || a.score - b.score)) if (!attribue.has(c.k) && !pris.has(c.j)) { attribue.set(c.k, c.j); pris.add(c.j); if (c.doute) doutes.set(c.k, c.doute); }
  for (const [k, o] of [...debits.entries()].sort((a, b) => a[1].date.localeCompare(b[1].date))) {
    const cle = cleDe(o);
    const lib = norm(o.libelle);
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
    if (parRef) { pris.add(parRef); const mr = montantNom(parRef); resultat.push(mr != null && Math.round(mr * 100) === Math.round(o.montant * 100) ? { ...o, cle, statut: 'justifié', justif: parRef } : { ...o, cle, ...question(mr == null ? 'papier qui porte la référence de ce débit, sans montant dans son nom : montant non vérifié' : `papier qui porte la référence de ce débit mais un autre montant (${euros(mr)} €)`, parRef) }); continue; }
    const f = FOURNISSEURS.find(([re]) => re.test(lib));
    // V5 fin : échéancier ou contrat LU (texte de la pièce) du même fournisseur et du même bien : le débit est justifié par SON
    // échéance, au centime, dans la fenêtre « prélèvement » de sa date ; une échéance ne sert qu'à un débit
    let ech = null, dejaPris = null;
    for (const j of justifs) {
      const e = echeanciers[j];
      if (!e || reserveAutre(j, cle) || !bienRe.test(j) || PAS_JUSTIF.test(j) || !(f ? f[1].test(j) : tiersConcorde(tiersDuNom(j), o.libelle))) continue;
      const dn = dateDuNom(j), du = dn.date ? (dn.jourConnu ? dn.date : `${dn.date.slice(0, 7)}-01`) : null;
      const au = du ? new Date(Date.parse(`${du}T12:00:00Z`) + 365 * 864e5).toISOString().slice(0, 10) : null;
      const x = echeanceExacte({ ...e, du, au }, o, j, echeancesPrises);
      if (x) { ech = { j, x }; break; }
      if (!dejaPris && echeanceExacte({ ...e, du, au }, o, j, registrePieces())) dejaPris = j; // l'échéance existe mais un autre débit l'a prise
    }
    // relecture du 07/12 : 2e débit sur une échéance déjà prise : prélèvement en double ?
    if (!ech && dejaPris) { resultat.push({ ...o, cle, ...question(`l’échéance de ${euros(o.montant)} € de l’échéancier est déjà justifiée par un autre prélèvement : prélèvement en double ?`, dejaPris) }); continue; }
    if (ech) { resultat.push({ ...o, cle, statut: 'justifié', justif: ech.j, echeance: ech.x.date, raison: `échéance ${ech.x.date} lue sur l'échéancier (${euros(ech.x.centimes / 100)} €)` }); continue; }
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
    const mixte = MIXTES.test(o.compte || '') && !PISTE_LMNP.test(lib);
    const achatEnLigne = (MIXTES.test(o.compte || '') || ACHATS_PERSO.test(o.compte || '')) && ACHATS_EN_LIGNE.test(lib);
    if (mixte || achatEnLigne) {
      const m = cleMarchand(o.libelle), dm = m ? decisions[cleDecisionMarchand(m)] : null;
      const d = dateDecision(dm, 'perso'), pro = dateDecision(dm, 'pro');
      // 08/12 : marchand dit « pro » par la personne : papier attendu (LMNP, FCI ou Chelsy), jamais perso
      if (pro) { resultat.push({ ...o, cle, statut: 'à justifier', piste: 'papier attendu', marchand: m }); continue; }
      if (d) { resultat.push({ ...o, cle, statut: 'décidé', raison: raisonMarchand(m, d), marchand: m }); continue; }
      // 08/12 (décision de Franck) : défaut des réglages (sansFactureMixte) : perso tant qu'aucune facture n'est rangée ; une facture
      // LMNP rangée plus tard est trouvée ci-dessus au passage suivant, une facture FCI ou Chelsy par robots/depenses.mjs › ventiler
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
  // 06/12 (COL9) : facture payée en plusieurs fois, appel de fonds en 2 prélèvements : jamais plus que le montant du papier
  // point 3 (07/12) : achat en ligne (réglage achatsEnLigne) : des dizaines de petites commandes tombent au centime sur une facture
  // par hasard (essai sur le vrai pointage) : jamais justifié par une somme, il reste à rattacher
  return unPapierPlusieursDebits(resultat, justifs, { echeanciers, groupeOk: (ls) => !ls.some((l) => ACHATS_EN_LIGNE.test(l.libelle || '')), accepte: (j, o) => bienDe(o).test(j) && villeOk(norm(o.libelle), norm(j)), exclu: (j) => /\bavoir\b|hors lmnp/i.test(j) || PAS_JUSTIF.test(j) });
}

export { euros };

// V3 : période d'un relevé et jugement d'un relevé lu (lu, 0 opération accepté, non lu) : robots/releves_lecture.mjs
export { periodeDuReleve } from './releves_lecture.mjs';
