// Pointage bancaire LMNP (09/11, décision de Franck) : chaque sortie d'argent des comptes des biens doit avoir un justificatif.
// Le robot lit les relevés (texte extrait par pdftotext -layout), trouve les débits, et cherche un justificatif dans OneDrive.
// Résultat : la liste des paiements sans justificatif, affichée dans l'outil LMNP (« Ce qui manque »). Aucune IA : des règles.
import { POINTAGE as CONFIG_POINTAGE, destinationParDefaut } from '../api/_config.js'; // règles propres aux comptes et fournisseurs : config/pointage.json
import { unPapierPlusieursDebits } from './pointage_plusieurs.mjs'; // 06/12 (COL9) : 1 papier pour plusieurs débits
import { nomDansFenetre, periodePiece, ecartJours, tiersConcorde, tiersDuNom, sommeExacteCentimes, dateDuNom, papierCouvrant } from '../api/_rapprochement.js'; // V5 : règles uniques du rapprochement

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
    const m = /^\s*(\d{2})[./](\d{2})(?:\/(20\d\d))?\s+(?:\d{2}\/\d{2}\/20\d\d\s+)?(.*)$/.exec(l);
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
export function lireTradeRepublic(texte) {
  const ops = [];
  const lignes = texte.split('\n');
  let colE = -1, colS = -1;
  for (let i = 0; i < lignes.length; i++) {
    const l = lignes[i];
    if (/ENTR[ÉE]E\s+SORTIE/.test(l)) { colE = l.search(/ENTR[ÉE]E/); colS = l.search(/SORTIE/); continue; }
    const nums = [...l.matchAll(/(\d+(?:[ .]\d{3})*,\d{2}) €/g)];
    if (colE < 0 || nums.length < 2) continue;
    let d = null, an = null;
    for (let k = i; k >= Math.max(0, i - 2) && !d; k--) d = /^(\d{2}) (janv|f[ée]vr|mars|avr|mai|juin|juil|ao[ûu]t|sept|oct|nov|d[ée]c)\./i.exec(lignes[k]);
    for (let k = i; k <= Math.min(lignes.length - 1, i + 2) && !an; k++) an = /^(20\d\d)\b/.exec(lignes[k]);
    if (!d || !an) continue;
    const mt = nums[nums.length - 2];
    const sens = Math.abs(mt.index - colE) < Math.abs(mt.index - colS) ? 'credit' : 'debit';
    const mois = MOIS_TR[d[2].toLowerCase().normalize('NFC')] || MOIS_TR[norm(d[2])];
    const libelle = l.slice(0, mt.index).replace(/^\s*\d{2} \S+\.?/, '').replace(/\s{2,}/g, ' ').trim();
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
// → une facture du même fournisseur et du même bien sur la période suffit, même si son nom porte un autre montant.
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
const jour = (iso) => new Date(iso + 'T12:00:00Z').getTime() / 86400000;
// date du papier : lecteur unique api/_rapprochement.js › dateDuNom (même date que les notes de frais et les sociétés)
const dateNom = (nom) => dateDuNom(nom).date;

// Comptes mixtes (perso + LMNP) : seules les dépenses qui ressemblent à du LMNP sont à justifier, le reste est classé « perso probable »
export const MIXTES = CONFIG_POINTAGE.comptesMixtes;
const PISTE_LMNP = CONFIG_POINTAGE.pisteLmnp;
// papier d'un AUTRE fournisseur connu (règle fournisseur ou enseigne qui reconnaît le papier mais pas le libellé du débit)
const autreFournisseur = (j, lib) => { const nj = norm(j); return FOURNISSEURS.some(([re, rj]) => !re.test(lib) && rj.test(j)) || ENSEIGNES.some((e) => new RegExp(`\\b${e}`).test(nj) && !new RegExp(`\\b${e}`).test(lib)); };
// justifs : chemins des fichiers OneDrive ; decisions : { clé: "perso" | "LMNP <bien>" | texte } donné par Franck
export function pointer(ops, justifs, decisions = {}) {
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
  const regleDe = (o, lib) => (/^(FCI|Chelsy)/.test(o.compte || '') ? [null, 'compte d’une société (hors LMNP)'] : null) || SANS_FACTURE.find(([re]) => re.test(lib)) || (MIXTES.test(o.compte || '') && !PISTE_LMNP.test(lib) ? [null, 'perso probable (compte mixte)'] : null);
  const bienDe = (o) => (BIENS_COMPTE.find(([re]) => re.test(o.compte)) || [null, /./])[1];
  // Montant exact : on attribue d'abord les couples les plus sûrs (même fournisseur dans le nom, date la plus proche), un justificatif par paiement
  const couples = [];
  debits.forEach((o, k) => {
    const lib = norm(o.libelle);
    if (decisions[cleDe(o)] || destinationParDefaut(o.libelle, o.compte, o.date) || regleDe(o, lib)) return;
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
      // paiement, 10 jours ; même tiers (chèque : tiers absent du relevé, justifié « approx » seulement)
      // relecture du 06/12 : papier sans date lisible = écart de 50 jours comme avant V5 (pas PayPal), « approx » à confirmer
      const pj = periodePiece(j);
      if (pj ? !nomDansFenetre(j, o.libelle, o.date, /paypal/.test(lib) ? 'paye' : undefined) : /paypal/.test(lib)) continue;
      const cheque = /^ch[eè]que\b/.test(lib.trim());
      // tiers : le nom du papier cite le fournisseur du libellé ; papier nommé par sa nature (« Electricité », « Loyer parking »)
      // sans autre fournisseur connu = « approx » à confirmer (relecture du 06/12) ; papier d'un autre fournisseur connu : refusé
      const tiers = cheque || tiersConcorde(tiersDuNom(j), o.libelle);
      if (!tiers && autreFournisseur(j, lib)) continue;
      const ecart = pj ? ecartJours(pj, o.date) : 50;
      couples.push({ k, j, approx: !tiers || !pj, score: ecart + (tiers ? 0 : 300) - (mots.some((w) => norm(j).includes(w)) ? 200 : 0) });
    }
  });
  const attribue = new Map(), cumulNom = new Map(), parApprox = new Set();
  // V5, exception écrite (config/pointage.json › noteFournisseurs, 5e élément d'une règle fournisseur) : contrat d'assurance,
  // échéancier ou facture de mensualisation qui couvre plusieurs prélèvements du même fournisseur ; jamais un papier déjà pris
  // pour un montant exact ou une référence
  const couvrant = new Set();
  // relecture du 06/12 : papier qui porte la référence (« R123456789 ») d'un débit : réservé à ce débit, jamais pris avant par
  // un autre débit « même fournisseur, approx »
  const reserve = new Map();
  for (const o of debits) { const r = /\bR\d{9}\b/.exec(o.libelle); const j = r && justifs.find((x) => x.includes(r[0]) && !reserve.has(x)); if (j) reserve.set(j, cleDe(o)); }
  const reserveAutre = (j, cle) => reserve.has(j) && reserve.get(j) !== cle;
  for (const c of couples.sort((a, b) => a.score - b.score)) if (!attribue.has(c.k) && !pris.has(c.j)) { attribue.set(c.k, c.j); pris.add(c.j); if (c.approx) parApprox.add(c.k); }
  for (const [k, o] of [...debits.entries()].sort((a, b) => a[1].date.localeCompare(b[1].date))) {
    const cle = cleDe(o);
    const lib = norm(o.libelle);
    if (decisions[cle]) { resultat.push({ ...o, cle, statut: 'décidé', raison: decisions[cle] }); continue; }
    // 06/12 (décision de Franck) : course Bolt ou Uber = FCI par défaut (raison qui le dit) ; le reçu va dans la note de frais FCI
    // (robots/depenses.mjs) ; mois de notes de frais faites à la main : « personnel » comme avant
    const pd = destinationParDefaut(o.libelle, o.compte, o.date);
    if (pd) { resultat.push(pd.destination ? { ...o, cle, statut: 'décidé', raison: pd.raison, destination: pd.destination, parDefaut: true } : { ...o, cle, statut: 'sans facture', raison: pd.avant }); continue; }
    const regle = regleDe(o, lib);
    if (regle) { resultat.push({ ...o, cle, statut: 'sans facture', raison: regle[1] }); continue; }
    const bienRe = bienDe(o);
    // facture rangée dans « Hors LMNP » (Othenys, Nogent…) : le paiement est justifié mais ne compte pas pour le LMNP
    if (attribue.has(k)) { const j = attribue.get(k); resultat.push(/hors lmnp/i.test(j) ? { ...o, cle, statut: 'sans facture', raison: 'hors LMNP (facture rangée dans Hors LMNP)', justif: j } : { ...o, cle, statut: 'justifié', justif: j, ...(parApprox.has(k) ? { approx: true } : {}) }); continue; }
    // virement à un artisan (« POUR: Bidjad Bendjeddou ») : son attestation ou sa facture couvre tous ses paiements, quel qu'en soit le montant
    const pour = /pour: ?([a-z][a-z' -]{3,40}?)(?: \/|$)/.exec(lib);
    const noms = pour ? pour[1].split(/[ -]+/).filter((w) => w.length > 3 && !/^(chelli|franck)$/.test(w)) : [];
    // … dans la limite du total écrit sur l'attestation (attestation de 170 € = paiements de 100 + 70, pas un 3e paiement)
    const parNom = noms.length && justifs.find((j) => noms.some((w) => norm(j).includes(w)) && bienRe.test(j) && !PAS_JUSTIF.test(j) && (!dateNom(j) || Math.abs(jour(dateNom(j)) - jour(o.date)) <= 150)
      && (montantNom(j) == null || (cumulNom.get(j) || 0) + o.montant <= montantNom(j) + 0.01));
    if (parNom) { cumulNom.set(parNom, (cumulNom.get(parNom) || 0) + o.montant); resultat.push({ ...o, cle, statut: 'justifié', justif: parNom, approx: true }); continue; }
    const ref = /\bR\d{9}\b/.exec(o.libelle);
    const parRef = ref && justifs.find((j) => !pris.has(j) && j.includes(ref[0]) && !reserveAutre(j, cle)); // V5 : une pièce pour une ligne au plus
    if (parRef) { pris.add(parRef); resultat.push({ ...o, cle, statut: 'justifié', justif: parRef }); continue; }
    const f = FOURNISSEURS.find(([re]) => re.test(lib));
    // même fournisseur, même bien, date proche, et pas un autre montant écrit dans le nom (sinon c'est une autre facture)
    // appel de copro numéroté (« Appel 2 ») : le justificatif doit être celui du même trimestre (« T2 »)
    const tri = /\bappel (\d)\b/.exec(lib);
    const couvre = !!(f && f[4] === true);
    const convient = (j) => !reserveAutre(j, cle) && (!tri || new RegExp(`\\bT${tri[1]}\\b`).test(j)) && f[1].test(j) && bienRe.test(j) && !PAS_JUSTIF.test(j) && (f[3] || !/\d,\d{2}\s*(€|EUR)/i.test(j))
      && !j.includes(`LMNP${Number(o.date.slice(2, 4)) - 1}/`) && !new RegExp(`(janv?|f[ée]v|mars|avr|mai|juin|juil|ao[uû]t|sept?|oct|nov|d[ée]c)[a-z]*${Number(o.date.slice(2, 4)) - 1}\\b`, 'i').test(j)
      && dateNom(j) && Math.abs(jour(dateNom(j)) - jour(o.date)) <= f[2];
    // d'abord un papier encore libre ; sinon, pour un fournisseur « couvrant », un papier qui couvre déjà d'autres prélèvements
    //   relecture du 06/12 : seulement un contrat, un échéancier ou une mensualisation (papierCouvrant, d'après son nom) ;
    //   une simple facture du même fournisseur ne justifie qu'un prélèvement
    const proche = f && (justifs.find((j) => !pris.has(j) && convient(j)) || (couvre && justifs.find((j) => couvrant.has(j) && convient(j))));
    if (proche) {
      const deja = couvrant.has(proche);
      pris.add(proche); if (couvre && papierCouvrant(proche)) couvrant.add(proche);
      resultat.push({ ...o, cle, statut: 'justifié', justif: proche, approx: true, ...(deja ? { raison: 'papier qui couvre plusieurs prélèvements (contrat, échéancier ou mensualisation) : à confirmer' } : {}) });
      continue;
    }
    // achats en ligne ou en magasin : une commande = plusieurs factures (une par article), ou un ticket groupé = plusieurs paiements
    const groupe = GROUPES.find(([re]) => re.test(lib));
    if (groupe) {
      const cands = justifs.filter((j) => !pris.has(j) && groupe[1].test(j) && villeOk(lib, norm(j)) && dateNom(j) && Math.abs(jour(dateNom(j)) - jour(o.date)) <= 6)
        .map((j) => ({ j, m: montantNom(j) })).filter((x) => x.m);
      const somme = sousSomme(cands.map((x) => x.m), o.montant, 4);
      if (somme) { somme.forEach((i) => pris.add(cands[i].j)); resultat.push({ ...o, cle, statut: 'justifié', justif: somme.map((i) => cands[i].j).join(' + '), approx: true }); continue; }
      if (o.montant < 60 && cands.some((x) => /tickets?|lot /i.test(x.j) && x.m >= o.montant)) { resultat.push({ ...o, cle, statut: 'justifié', justif: cands.find((x) => /tickets?|lot /i.test(x.j) && x.m >= o.montant).j, approx: true }); continue; }
    }
    // Amazon sur un compte mixte : les achats LMNP 2026 ont été triés commande par commande (26/10) ; ce qui ne correspond à aucune facture rangée est perso
    if ((MIXTES.test(o.compte || '') || /^Cr[ée]dit Agricole/.test(o.compte || '')) && /amazon|amzn/.test(lib)) { resultat.push({ ...o, cle, statut: 'sans facture', raison: 'perso probable (Amazon : achats LMNP déjà triés le 26/10)' }); continue; }
    resultat.push({ ...o, cle, statut: 'à justifier', fournisseur: f ? 'connu' : null });
  }
  // 06/12 (COL9) : facture payée en plusieurs fois, appel de fonds en 2 prélèvements : jamais plus que le montant du papier
  return unPapierPlusieursDebits(resultat, justifs, { accepte: (j, o) => bienDe(o).test(j) && villeOk(norm(o.libelle), norm(j)), exclu: (j) => /\bavoir\b|hors lmnp/i.test(j) || PAS_JUSTIF.test(j) });
}

export { euros };

// V3 (4e relecture du 07/12) : période couverte par un relevé ou un export cumulé (bunq, N26, Trade Republic), lue dans son texte
// (« du 28/04/2026 au 27/05/2026 », « du 1 janvier 2026 au 30 juin 2026 », « 2026-01-01 - 2026-06-30 ») sinon dans son nom ;
// null : pas de période (le mois du nom fera foi). Jamais déduite des dates de la première et de la dernière ligne.
const MOIS_FR = ['janv', 'fev', 'mars', 'avr', 'mai', 'juin', 'juil', 'aout', 'sept', 'oct', 'nov', 'dec'];
const MOIS_EN = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const an4 = (a) => (String(a).length === 2 ? `20${a}` : String(a));
const iso = (a, m, j) => `${an4(a)}-${String(m).padStart(2, '0')}-${String(j).padStart(2, '0')}`;
const moisMot = (w) => { const x = String(w).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\.$/, ''); const i = MOIS_FR.findIndex((p) => x.startsWith(p)); return i >= 0 ? i + 1 : MOIS_EN.findIndex((p) => x.startsWith(p)) + 1; };
/** @param {string} nom @param {string} texte @returns {{ du: string, au: string } | null} */
export function periodeDuReleve(nom, texte = '') {
  const ok = (du, au) => (/^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(du) && /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(au) && du <= au ? { du, au } : null);
  const t = String(texte || '').slice(0, 20000);
  let m = /\b(?:du|from|p[ée]riode\s*:?)\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\s*(?:au|to|-|–|—)\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/i.exec(t);
  if (m) return ok(iso(m[3], m[2], m[1]), iso(m[6], m[5], m[4]));
  m = /(?<![\d/.-])(\d{2})[/.](\d{2})[/.](20\d\d)\s+(?:au|to|-|–|—)\s+(\d{2})[/.](\d{2})[/.](20\d\d)(?![\d/.])/i.exec(t); // export N26 « 01.01.2026 - 30.06.2026 »
  if (m) return ok(iso(m[3], m[2], m[1]), iso(m[6], m[5], m[4]));
  m = /\b(?:du|from|p[ée]riode\s*:?)?\s*(\d{1,2})(?:er)?\s+([a-zéû]{3,9}\.?)\s+(20\d\d)\s*(?:au|to|-|–|—)\s*(\d{1,2})(?:er)?\s+([a-zéû]{3,9}\.?)\s+(20\d\d)/i.exec(t);
  if (m && moisMot(m[2]) && moisMot(m[5])) return ok(iso(m[3], moisMot(m[2]), m[1]), iso(m[6], moisMot(m[5]), m[4]));
  m = /(20\d\d)-(\d\d)-(\d\d)\s*(?:au|to|-|–|—|_)\s*(20\d\d)-(\d\d)-(\d\d)/.exec(t) || /(20\d\d)-?(\d\d)-?(\d\d)\D{1,5}(20\d\d)-?(\d\d)-?(\d\d)/.exec(String(nom || ''));
  if (m) return ok(iso(m[1], m[2], m[3]), iso(m[4], m[5], m[6]));
  m = /(\d\d)[-.](\d\d)[-.](20\d\d)\D{1,5}(\d\d)[-.](\d\d)[-.](20\d\d)/.exec(String(nom || ''));
  return m ? ok(iso(m[3], m[2], m[1]), iso(m[6], m[5], m[4])) : null;
}
