// Pointage bancaire LMNP (09/11, décision de Franck) : chaque sortie d'argent des comptes des biens doit avoir un justificatif.
// Le robot lit les relevés (texte extrait par pdftotext -layout), trouve les débits, et cherche un justificatif dans OneDrive.
// Résultat : la liste des paiements sans justificatif, affichée dans l'outil LMNP (« Ce qui manque »). Aucune IA : des règles.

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
const SANS_FACTURE = [
  [/vir(ement)?( inst)?( sepa)?( vers| emis| émis)? .*(franck chelli|chelli franck|m\.? franck|f\.?s\.? chelli|chelli sg)|^f\.?s\.? chelli|^franck\b|vir inst f\.s\./i, 'virement entre tes comptes'],
  [/^franck chelli \/.*(echeance pret|pret immobilier|assurance pret|prelvt sepa recu)/i, 'virement entre tes comptes'],
  [/pour: (lcl|bred|bunq|sg|n26) chelli|pour: (m\.? )?franck chelli|vers chelli/i, 'virement entre tes comptes'],
  [/pour: cabinet poulet/i, 'apport au gestionnaire (dans le relevé de gérance)'],
  [/pret immobilier|ech(é|e)?ance pr[êe]t|ech pr[êe]t|echeance impayee|pret personnel habitat/i, 'échéance de prêt (tableau d\'amortissement)'],
  [/caae pr[êe]t|multi impact|caci non life|assurance de pret/i, 'assurance emprunteur (relevé + tableau)'],
  [/tenue de compte|incidents? fonctionnement|int[ée]r[êe]ts d[ée]biteurs|^int[ée]r[êe]ts i |bredconnect|offre compte|cotisation carte|frais(?! professionnels)|bunq bv.{0,3}invoice|^prlv floa|^floa/i, 'frais bancaires (le relevé suffit)'],
  [/basic fit|bourse direct|contribution sociale|pr[ée]l[èe]vement solidarit|servant d.acompte|dette sociale|cpam|uber|bolt|sncf|tam montpellier|naia lab|sahagun|playtomic|ret dab|ovh sas|wise avenue/i, 'personnel']
];

const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Fournisseur reconnu dans le libellé bancaire → mots du justificatif rangé (même fournisseur, date proche)
// 4e valeur « mensualisé » (16/11) : le prélèvement est une mensualité, la facture a un AUTRE montant (EDF 190 € prélevés, facture 227,41 €)
// → une facture du même fournisseur et du même bien sur la période suffit, même si son nom porte un autre montant.
const FOURNISSEURS = [
  [/sdc 26 blvd|l.?adb/, /appel.{0,12}provisions|l.?adb|r[ée]gularisation.*courbevoie/i, 45],
  [/sdc 144 mal leclerc|c0381/, /etc gestion|\bAF T\d/i, 45],
  [/matera|citya/, /matera|citya|appel de fonds.*mont[ée]vrain/i, 45, true],
  [/edf|electricite de france/, /\bedf\b/i, 70, true],
  [/ohm energie/, /\bohm\b/i, 70, true],
  [/canal\+|canal abonnement/, /canal/i, 45],
  [/accm/, /accm/i, 200, true],
  [/\baxa\b/, /\baxa\b/i, 200],
  [/fideliance/, /fideliance.*(facture|honoraires)/i, 120],
  [/dkair/, /dkair/i, 45],
  [/orange/, /\borange\b/i, 45],
  [/\bsfr\b/, /\bsfr\b|red by sfr/i, 45],
  [/free telecom|freebox/, /\bfree\b/i, 45],
  [/assurance lcl|pacifica/, /assurance.*(lcl|pacifica|pno)|pno/i, 365],
  [/cleerz/, /cleerz/i, 45]
];
// Biens payés par chaque compte (un justificatif « fournisseur » doit être rangé dans un de ces biens)
const BIENS_COMPTE = [[/^BRED/, /saint[- ]maurice|stmaurice|\bSTM\b/i], [/^LCL/, /havre|mont[ée]vrain|\bMTV\b|\bLH\b/i], [/^Cr[ée]dit Agricole/, /courbevoie|arles|saint[- ]maurice|stmaurice|\bCBV\b|\bARL\b|\bSTM\b/i],
  [/^bunq Arles/, /arles|\bARL\b/i], [/^bunq Courbevoie/, /courbevoie|\bCBV\b/i], [/^bunq LeHavre/, /havre/i], [/^bunq Montevrain/, /mont[ée]vrain/i]];
const PAS_JUSTIF = /\bpv\b|pouvoir|proc[èe]s.verbal|pas une facture|relev[ée] compteur|\bperso\b|devis|historique/i;
const GROUPES = [[/amazon|amzn/i, /amazon/i], [/brico|mr bricolage|leroy|castorama/i, /brico|leroy|castorama/i], [/ikea/i, /ikea/i], [/boulanger/i, /boulanger/i]];
// enseignes reconnues : un achat chez l'une ne peut pas être justifié par la facture d'une autre
const ENSEIGNES = ['amazon', 'amzn', 'ikea', 'boulanger', 'bricorama', 'mr bricolage', 'bricomarche', 'leroy', 'castorama', 'cdiscount', 'darty', 'monoprix', 'auchan', 'carrefour', 'intermarche', 'gifi', 'action', 'foir', 'marche aux affaires', 'coffee', 'sfr', 'orange', 'free', 'edf', 'ohm', 'axa'];
// ville dans le libellé de la carte (« BRICORAMA COURBE ») : le justificatif doit être rangé dans ce bien
const villeOk = (lib, nj) => (/courbe/.test(lib) ? /courbevoie|cbv/.test(nj) : true) && (/arles|tarascon|beaucaire/.test(lib) ? /arles|arl\b/.test(nj) : true);
const montantNom = (j) => { const m = /(?<![\d,])(\d{1,3}(?:[ .]\d{3})*(?:,\d{2})?)\s*(?:€|EUR)/.exec(j); return m ? montant(m[1].includes(',') ? m[1] : m[1] + ',00') : null; };
// indices d'au plus k montants dont la somme vaut cible (au centime près)
function sousSomme(ms, cible, k) {
  const c = Math.round(cible * 100), v = ms.map((x) => Math.round(x * 100)).slice(0, 40);
  const go = (i, reste, pris) => { if (reste === 0 && pris.length) return pris; if (pris.length === k || i >= v.length || reste < 0) return null; return go(i + 1, reste - v[i], [...pris, i]) || go(i + 1, reste, pris); };
  return go(0, c, []);
}
const jour = (iso) => new Date(iso + 'T12:00:00Z').getTime() / 86400000;
const dateNom = (nom) => { const m = /(?:^|\/)(20\d\d)-(\d\d)(?:-(\d\d))?/.exec(nom); return m ? `${m[1]}-${m[2]}-${m[3] || '15'}` : null; };

// Comptes mixtes (perso + LMNP) : seules les dépenses qui ressemblent à du LMNP sont à justifier, le reste est classé « perso probable »
export const MIXTES = /^(N26|Soci[ée]t[ée] G[ée]n[ée]rale|Trade Republic|FCI)/;
const PISTE_LMNP = /amazon|amzn|ikea|leroy|brico|castorama|boulanger|darty|gedimat|point p|conforama|maisons du monde|but |alloVoisins|yoojo|cleerz|conciergerie|airbnb|abritel|smoobu|edf|ohm|orange|sfr|free|accm|axa|matera|citya|sdc |syndic|cabinet poulet|baltard|fideliance|impots|dgfip|taxe|vir(ement)? (emis|instantane|sepa|web|inst)|virement (vers|emis)|^vir |plomb|serrur|electric|menage|linge|pressing/i;
// justifs : chemins des fichiers OneDrive ; decisions : { clé: "perso" | "LMNP <bien>" | texte } donné par Franck
export function pointer(ops, justifs, decisions = {}) {
  const parMontant = new Map();
  // un avoir (« -12,00 », « moins 26,98 », « avoir ») n'est jamais le justificatif d'un paiement
  for (const j of justifs) if (!/\bavoir\b/i.test(j)) for (const x of j.matchAll(/(?<![-\d]|moins )(\d{1,3}(?:[ .]\d{3})*[,.]\d{2})\s*(€|EUR|eur)/g)) {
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
    if (decisions[cleDe(o)] || regleDe(o, lib)) return;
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
      const ecart = dateNom(j) ? Math.abs(jour(dateNom(j)) - jour(o.date)) : 50;
      if (ecart > (/paypal/.test(lib) ? 10 : 100)) continue;
      couples.push({ k, j, score: ecart - (mots.some((w) => norm(j).includes(w)) ? 200 : 0) });
    }
  });
  const attribue = new Map(), cumulNom = new Map();
  for (const c of couples.sort((a, b) => a.score - b.score)) if (!attribue.has(c.k) && !pris.has(c.j)) { attribue.set(c.k, c.j); pris.add(c.j); }
  for (const [k, o] of [...debits.entries()].sort((a, b) => a[1].date.localeCompare(b[1].date))) {
    const cle = cleDe(o);
    const lib = norm(o.libelle);
    if (decisions[cle]) { resultat.push({ ...o, cle, statut: 'décidé', raison: decisions[cle] }); continue; }
    const regle = regleDe(o, lib);
    if (regle) { resultat.push({ ...o, cle, statut: 'sans facture', raison: regle[1] }); continue; }
    const bienRe = bienDe(o);
    // facture rangée dans « Hors LMNP » (Othenys, Nogent…) : le paiement est justifié mais ne compte pas pour le LMNP
    if (attribue.has(k)) { const j = attribue.get(k); resultat.push(/hors lmnp/i.test(j) ? { ...o, cle, statut: 'sans facture', raison: 'hors LMNP (facture rangée dans Hors LMNP)', justif: j } : { ...o, cle, statut: 'justifié', justif: j }); continue; }
    // virement à un artisan (« POUR: Bidjad Bendjeddou ») : son attestation ou sa facture couvre tous ses paiements, quel qu'en soit le montant
    const pour = /pour: ?([a-z][a-z' -]{3,40}?)(?: \/|$)/.exec(lib);
    const noms = pour ? pour[1].split(/[ -]+/).filter((w) => w.length > 3 && !/^(chelli|franck)$/.test(w)) : [];
    // … dans la limite du total écrit sur l'attestation (attestation de 170 € = paiements de 100 + 70, pas un 3e paiement)
    const parNom = noms.length && justifs.find((j) => noms.some((w) => norm(j).includes(w)) && bienRe.test(j) && !PAS_JUSTIF.test(j) && (!dateNom(j) || Math.abs(jour(dateNom(j)) - jour(o.date)) <= 150)
      && (montantNom(j) == null || (cumulNom.get(j) || 0) + o.montant <= montantNom(j) + 0.01));
    if (parNom) { cumulNom.set(parNom, (cumulNom.get(parNom) || 0) + o.montant); resultat.push({ ...o, cle, statut: 'justifié', justif: parNom, approx: true }); continue; }
    const ref = /\bR\d{9}\b/.exec(o.libelle);
    const parRef = ref && justifs.find((j) => j.includes(ref[0]));
    if (parRef) { resultat.push({ ...o, cle, statut: 'justifié', justif: parRef }); continue; }
    const f = FOURNISSEURS.find(([re]) => re.test(lib));
    // même fournisseur, même bien, date proche, et pas un autre montant écrit dans le nom (sinon c'est une autre facture)
    // appel de copro numéroté (« Appel 2 ») : le justificatif doit être celui du même trimestre (« T2 »)
    const tri = /\bappel (\d)\b/.exec(lib);
    const proche = f && justifs.find((j) => (!tri || new RegExp(`\\bT${tri[1]}\\b`).test(j)) && f[1].test(j) && bienRe.test(j) && !PAS_JUSTIF.test(j) && (f[3] || !/\d,\d{2}\s*(€|EUR)/i.test(j))
      && !j.includes(`LMNP${Number(o.date.slice(2, 4)) - 1}/`) && !new RegExp(`(janv?|f[ée]v|mars|avr|mai|juin|juil|ao[uû]t|sept?|oct|nov|d[ée]c)[a-z]*${Number(o.date.slice(2, 4)) - 1}\\b`, 'i').test(j)
      && dateNom(j) && Math.abs(jour(dateNom(j)) - jour(o.date)) <= f[2]);
    if (proche) { resultat.push({ ...o, cle, statut: 'justifié', justif: proche, approx: true }); continue; }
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
  return resultat;
}

export { euros };
