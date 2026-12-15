// G4 et G5 (audit expert-comptable du 15/12, docs/DECISIONS.md) : règles pures, sans réseau (tests/tva-ventes.test.js).
//
// G4 — TVA d'une société assujettie séparée du hors-taxe D'APRÈS LA FACTURE (CGI art. 271, II, 1-a : la TVA ne se déduit que
// sur une facture ; PCG comptes 4456 « TVA déductible » et 4457 « TVA collectée ») :
//  - un débit (ou un remboursement) de la banque passé en charge (classe 6) ou en immobilisation (classe 2) est séparé en
//    hors-taxe + TVA SEULEMENT si sa facture a été lue et que HT + TVA = TTC = montant du relevé, au centime ;
//  - sinon il reste toutes taxes comprises (aucune déduction sans facture) et part dans la liste « à prouver » avec sa raison ;
//  - une ligne dont la règle du relevé dit « hors TVA » (assurance exonérée, cotisation sociale, avance…) n'est jamais touchée.
//
// G5 — Chiffre d'affaires et clients d'après les FACTURES ÉMISES (CGI art. 289 ; PCG 411, 706, 4457 ; C. com. art. L123-12) :
//  - chaque facture émise de l'année, lue au centime (HT + TVA = TTC, taux légal retrouvé), passe 411 au débit, 706 (HT) et
//    4457x (TVA, selon le taux) au crédit, journal des ventes ;
//  - chaque encaissement client du relevé est lettré sur la facture ouverte la plus ancienne du même client (payeur du
//    virement retrouvé dans la facture) dont le reste dû le couvre (imputation sur la dette la plus ancienne, C. civ.
//    art. 1342-10) ; sans facture qui le couvre : « à prouver », jamais lettré au hasard ;
//  - facture non payée en fin d'année = créance client (reste dû, listée).
// Montants en centimes entiers ; rien de deviné : ce qui ne tombe pas juste au centime n'est pas écrit.

const NOMBRE = String.raw`(?<![\d.,])(?:\d{1,3}(?:[   .,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?!\d|[.,]\d)`;
const plat = (/** @type {any} */ s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** « 1 234,56 », « 1,234.56 », « 40,90 » → centimes ; null si illisible @param {string} s */
const centimes = (s) => {
  let t = String(s || '').replace(/[\s  ]/g, '');
  if (!/\d/.test(t)) return null;
  if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.'); else t = t.replace(/,/g, '');
  const n = Number(t);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
};
const cts = (/** @type {number} */ e) => Math.round(Number(e) * 100);
const eur = (/** @type {number} */ c) => (c / 100).toFixed(2).replace('.', ',');

const HT = /(?:total|montant|sous[- ]total|subtotal|net)\s*(?:h\.?\s?t\.?(?![a-z])|hors\s*tax|excl)|^h\.?t\.?(?![a-z])/i;
const TTC = /t\.?\s?t\.?\s?c\.?(?![a-z])|toutes\s+taxes|incl\.?\s*(?:vat|tax)|(?:net|total|montant)\s*[àa]\s*payer|^total(?![a-z])(?!.*(?:h\.?t(?![a-z])|hors|excl|tva|vat))/i;
const TVA = /^(?:total\s+|montant\s+(?:de\s+(?:la\s+)?)?)?(?:tva|t\.v\.a\.?|vat|taxe)(?![a-z])/i;
const PAS_MONTANT = /n[°o]|num[ée]ro|number|intra|\b[A-Z]{2}\s?[0-9A-Z]{2}\s?\d{9}\b|non applicable|exon[ée]r/i;
const FRANCHISE = /293\s*B|franchise en base/i;
/** dernier montant de la ligne, pourcentages ôtés @param {string} l */
const dernier = (l) => { const m = [...l.replace(new RegExp(`${NOMBRE}\\s?%`, 'g'), ' ').matchAll(new RegExp(NOMBRE, 'g'))]; return m.length ? centimes(m[m.length - 1][0]) : null; };

/**
 * Montants d'une facture lus dans son texte : { ht, tva, ttc } en centimes, seulement si UNE seule lecture tombe juste
 * (HT + TVA = TTC au centime). Franchise en base écrite (art. 293 B) sans ligne de TVA : TVA 0, HT = TTC. Sinon null.
 * @param {string} texte
 */
export function lireMontantsFacture(texte) {
  const lignes = String(texte || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const H = new Set(), T = new Set(), C = new Set();
  for (const l of lignes) {
    const v = dernier(l);
    if (v == null) continue;
    if (HT.test(l)) H.add(v);
    else if (TTC.test(l)) C.add(v);
    else if (TVA.test(l) && !PAS_MONTANT.test(l)) T.add(v);
  }
  const sols = [];
  for (const c of C) for (const h of H) for (const t of T) if (c > 0 && h + t === c) sols.push({ ht: h, tva: t, ttc: c });
  if (sols.length === 1) return sols[0];
  if (!sols.length && !T.size && FRANCHISE.test(String(texte)) && C.size === 1) { const c = [...C][0]; return c > 0 ? { ht: c, tva: 0, ttc: c } : null; }
  return null;
}

const BANQUE = /^(512|53)/;
/** clé d'une ligne de banque (compte, date, montant) @param {string} banque @param {string} date @param {number} montant */
export const cleLigne = (banque, date, montant) => `${banque}|${date}|${Number(montant).toFixed(2)}`;
/** côté non bancaire d'une écriture de relevé à ventiler (charge ou immobilisation), ou null @param {any} o */
export function aVentiler(o) {
  if (o.sansTVA) return null;
  if (BANQUE.test(String(o.credit)) && /^[62]/.test(String(o.debit))) return { compte: String(o.debit), banque: String(o.credit), sens: 'debit' };
  if (BANQUE.test(String(o.debit)) && /^6/.test(String(o.credit))) return { compte: String(o.credit), banque: String(o.debit), sens: 'credit' };
  return null;
}

/**
 * @param {any[]} operations écritures de relevé (classerOperations), en euros
 * @param {{ pieces: Record<string, { ht: number, tva: number, ttc: number, nom: string }>, comptes: any }} o pièces lues par clé de ligne
 */
export function ventilerTVA(operations, { pieces = {}, comptes }) {
  const out = [], aProuver = [];
  let separees = 0, tvaDeductible = 0;
  for (const o of operations || []) {
    const v = aVentiler(o);
    if (!v) { out.push(o); continue; }
    const cle = cleLigne(v.banque, o.date, o.montant), p = pieces[cle], m = cts(o.montant);
    const juste = p && p.ttc === m && p.ht + p.tva === p.ttc && p.ht >= 0 && p.tva >= 0;
    if (!juste) {
      out.push(o);
      aProuver.push({ cle, date: o.date, libelle: o.libelle, montant: o.montant, compte: v.compte,
        raison: p ? `facture lue (${p.nom}) : TTC ${eur(p.ttc)} € ≠ ${v.sens === 'debit' ? 'débit' : 'crédit'} ${eur(m)} € : TVA non séparée` : 'facture non lue, ou HT + TVA ≠ TTC au centime : TVA non déduite (CGI art. 271), montant gardé TTC' });
      continue;
    }
    if (!p.tva) { out.push(o); continue; } // TVA 0 lue sur la facture (franchise, exonération) : rien à séparer
    const compteTVA = /^2/.test(v.compte) ? comptes.immobilisations : comptes.deductible;
    const ht = { ...o, montant: p.ht / 100, piece: p.nom }, tva = { ...o, montant: p.tva / 100, piece: p.nom, libelle: `TVA déductible (${String(o.libelle).slice(0, 80)})` };
    if (v.sens === 'debit') { tva.debit = compteTVA; delete tva.debitLib; } else { tva.credit = compteTVA; delete tva.creditLib; }
    out.push(ht, tva);
    separees++; tvaDeductible += v.sens === 'debit' ? p.tva : -p.tva;
  }
  return { operations: out, aProuver, separees, tvaDeductible };
}

/** payeur d'un virement reçu, lu dans son libellé (texte entre parenthèses d'abord) @param {string} libelle */
export function payeurDe(libelle) {
  const l = String(libelle || ''), x = /\(([^()]*)\)\s*$/.exec(l), s = x ? x[1] : l;
  const m = /\bde\s+(.+?)(?:\s*\/|$)/i.exec(s) || /^Virement\s+(?:Vir\s+Inst\s+|Web\s+)?(.+?)(?:\s*\/|$)/i.exec(s);
  return m ? plat(m[1]).replace(/\s+/g, ' ').trim() : null;
}

/** facture émise lue : { numero, date, ht, tva, ttc, nom, texte } ou { erreur } @param {{ nom: string, texte: string }} f */
export function lireFactureEmise({ nom, texte }) {
  const d = /^(\d{4})-(\d\d)-(\d\d)\b/.exec(String(nom || '')) || null;
  const dt = /\bdate[^\n\d]{0,30}(\d\d)[/.](\d\d)[/.](\d{4})/i.exec(String(texte || ''));
  const date = d ? `${d[1]}-${d[2]}-${d[3]}` : dt ? `${dt[3]}-${dt[2]}-${dt[1]}` : null;
  const m = lireMontantsFacture(texte);
  if (!date || !m) return { nom, erreur: `facture émise illisible (${!date ? 'date' : 'montants HT + TVA = TTC'} non lus au centime)` };
  const n = /factu?r?e?\s*(?:n[°o]\.?|num[ée]ro)?\s*:?\s*([A-Z]{0,4}-?\d[\w-]{0,15})/i.exec(String(texte || '')) || /fact(?:ure)?\s*(?:n[°o]\s*)?([\w-]*\d[\w-]*)/i.exec(String(nom || ''));
  return { numero: n ? n[1] : String(nom), date, ...m, nom, texte: plat(`${nom} ${texte}`) };
}

/**
 * @param {{ factures: any[], anterieures?: any[], encaissements: any[], an: number, comptes: any, cfg: { compteProduit: string, compteClient: string }, ouverture?: number | null }} o
 * factures : émises de l'année (lireFactureEmise) ; anterieures : émises avant (créances d'ouverture possibles, aucune vente
 * réécrite) ; encaissements : écritures du relevé créditant le compte client ; ouverture : solde débiteur du compte client au
 * 1er janvier (centimes), plafond des lettrages sur les factures d'avant.
 */
export function ecrituresVentes({ factures = [], anterieures = [], encaissements = [], an, comptes, cfg, ouverture = null }) {
  const operations = [], aProuver = [], lettrage = [], ouvertes = [];
  let chiffreAffaires = 0, tvaCollectee = 0, surAnterieures = 0;
  for (const f of factures) {
    if (String(f.date).slice(0, 4) !== String(an)) continue;
    let compteTVA = null;
    if (f.tva) {
      const taux = Object.keys(comptes.collectee || {}).find((t) => Math.abs(f.tva - Math.round((f.ht * Number(t)) / 100)) <= 1);
      if (!taux) { aProuver.push({ date: f.date, libelle: `Facture ${f.numero}`, montant: f.ttc / 100, raison: `taux de TVA non légal (${eur(f.tva)} € sur ${eur(f.ht)} € HT) : vente non écrite`, piece: f.nom }); continue; }
      compteTVA = comptes.collectee[taux];
    }
    operations.push({ date: f.date, libelle: `Facture ${f.numero}`, montant: f.ht / 100, debit: cfg.compteClient, credit: cfg.compteProduit, journal: 'VT', piece: f.nom });
    if (compteTVA) operations.push({ date: f.date, libelle: `TVA collectée facture ${f.numero}`, montant: f.tva / 100, debit: cfg.compteClient, credit: compteTVA, journal: 'VT', piece: f.nom });
    chiffreAffaires += f.ht; tvaCollectee += f.tva;
    ouvertes.push({ ...f, restant: f.ttc, anterieure: false });
  }
  for (const f of anterieures) if (String(f.date).slice(0, 4) < String(an)) ouvertes.push({ ...f, restant: f.ttc, anterieure: true });
  ouvertes.sort((a, b) => String(a.date).localeCompare(String(b.date)));
  for (const e of [...encaissements].sort((a, b) => String(a.date).localeCompare(String(b.date)))) {
    const m = cts(e.montant), payeur = e.payeur || payeurDe(e.libelle);
    const f = payeur && payeur.length >= 3 ? ouvertes.find((x) => x.restant >= m && String(x.texte || '').includes(payeur) && String(x.date) <= String(e.date) && (!x.anterieure || ouverture == null || surAnterieures + m <= ouverture)) : null;
    if (!f) { aProuver.push({ date: e.date, libelle: e.libelle, montant: e.montant, raison: payeur ? `encaissement de « ${payeur} » : aucune facture émise lue de ce client ne le couvre (reste dû)` : 'payeur non lu dans le libellé : encaissement non lettré' }); continue; }
    f.restant -= m; if (f.anterieure) surAnterieures += m;
    lettrage.push({ date: e.date, montant: e.montant, facture: f.numero, piece: f.nom, reste: f.restant / 100 });
  }
  const creances = ouvertes.filter((f) => f.restant > 0).map((f) => ({ numero: f.numero, date: f.date, ttc: f.ttc, restant: f.restant, piece: f.nom, anterieure: f.anterieure }));
  return { operations, aProuver, lettrage, creances, chiffreAffaires, tvaCollectee };
}
