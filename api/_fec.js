// Lecteur de FEC (fichier des écritures comptables, art. A.47 A-1 LPF) : n'importe quelle année, n'importe quel cabinet.
// Tout en centimes entiers. Aucune valeur inventée : une colonne ou un montant illisible = erreur signalée, pas un zéro silencieux.
import { datesLettrage } from '../compta/faits/lettrage-dates.js';

export const COLONNES_FEC = ['JournalCode', 'JournalLib', 'EcritureNum', 'EcritureDate', 'CompteNum', 'CompteLib', 'CompAuxNum', 'CompAuxLib', 'PieceRef', 'PieceDate', 'EcritureLib', 'Debit', 'Credit', 'EcritureLet', 'DateLet', 'ValidDate', 'Montantdevise', 'Idevise'];
const OBLIGATOIRES = ['JournalCode', 'EcritureNum', 'EcritureDate', 'CompteNum', 'CompteLib', 'PieceRef', 'PieceDate', 'EcritureLib', 'Debit', 'Credit'];
export const SEP_NON_REGLEMENTAIRE = 'FEC séparé par « ; » : format non réglementaire (art. A47 A-1 du LPF : tabulation ou « | ») ; chiffres lus et contrôlés, mais redemande au cabinet un FEC conforme avant tout envoi à l’administration';

export function montantCentimes(v) {
  const s = String(v == null ? '' : v).replace(/[\s  ]/g, '').replace(',', '.');
  if (s === '') return 0;
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) return null;
  const neg = s.startsWith('-'); const [e, d = ''] = s.replace('-', '').split('.');
  const c = Number(e) * 100 + Number((d + '00').slice(0, 2));
  return neg ? -c : c;
}

/** @param {string} texte @param {{ journauxOuverture?: string[] }} [opts] */
/** @param {any} texte @param {{ journauxOuverture?: string[], details?: boolean }} [opts] */
export function parseFEC(texte, { journauxOuverture = ['AN', 'RAN', 'ANO', 'ANX'], details = false } = {}) {
  const erreurs = [];
  const brut = String(texte || '').replace(/^﻿/, '');
  const lignes = brut.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (!lignes.length) return { erreurs: ['FEC vide'], lignes: 0 };
  // 05/12 (audit 11, M3) : « ; » toléré AVEC une remarque, seulement si l'en-tête porte toutes les colonnes obligatoires.
  // L'art. A47 A-1 du LPF n'admet que la tabulation ou « | » : un FEC en « ; » (export CSV du logiciel du cabinet) n'est pas
  // réglementaire, mais ses chiffres sont ceux du cabinet et passent les mêmes contrôles (colonnes, montants, équilibre ;
  // un « ; » dans un libellé fait une colonne de trop → ligne refusée). Le refuser renverrait sur la balance de la config,
  // moins sûre. La remarque reste visible (contrôle « format réglementaire » en échec) : à redemander au cabinet avant
  // tout envoi à l'administration (FEC non conforme = amende, art. 1729 D du CGI).
  const pv = !/[\t|]/.test(lignes[0]) && OBLIGATOIRES.every((k) => lignes[0].split(';').map((x) => x.trim()).includes(k));
  const sep = lignes[0].includes('\t') ? '\t' : lignes[0].includes('|') ? '|' : pv ? ';' : null;
  if (!sep) return { erreurs: ['séparateur introuvable (tabulation ou barre verticale attendues)'], lignes: 0 };
  const remarques = pv ? [SEP_NON_REGLEMENTAIRE] : [];
  const en = lignes[0].split(sep).map((x) => x.trim());
  const ix = Object.fromEntries(en.map((k, i) => [k, i]));
  const manque = OBLIGATOIRES.filter((k) => !(k in ix));
  if (manque.length) return { erreurs: [`colonnes manquantes : ${manque.join(', ')}`], lignes: 0 };
  const comptes = {}; const ecritures = {}; const ans = {}; let debit = 0, credit = 0, n = 0, derniere = '';
  const detail = /** @type {{ journal: string, date: string, compte: string, lib: string, debit: number, credit: number }[]} */ ([]); // D74 : lignes gardées sur demande (rapprochement)
  lignes.slice(1).forEach((l, i) => {
    const c = l.split(sep);
    if (c.length < en.length - 2) { erreurs.push(`ligne ${i + 2} : ${c.length} colonnes au lieu de ${en.length}`); return; }
    // 04/12 (audit) : un « | » dans un libellé décale les colonnes → montants faux acceptés ; une colonne de trop = ligne refusée
    if (c.length > en.length) { erreurs.push(`ligne ${i + 2} : ${c.length} colonnes au lieu de ${en.length} (séparateur dans un libellé ?)`); return; }
    const d = montantCentimes(c[ix.Debit]), k = montantCentimes(c[ix.Credit]);
    if (d === null || k === null) { erreurs.push(`ligne ${i + 2} : montant illisible`); return; }
    const num = String(c[ix.CompteNum] || '').trim();
    if (!/^\d{3,}$/.test(num)) { erreurs.push(`ligne ${i + 2} : numéro de compte illisible « ${num} »`); return; }
    if (d && k) erreurs.push(`ligne ${i + 2} : débit et crédit renseignés ensemble`);
    n++; debit += d; credit += k;
    const dt = 'EcritureDate' in ix ? String(c[ix.EcritureDate] || '').trim() : '', y = dt.slice(0, 4); if (/^20\d\d$/.test(y)) { ans[y] = (ans[y] || 0) + 1; if (dt > derniere) derniere = dt; } // 04/12 : exercice du FEC
    const o = comptes[num] || (comptes[num] = { lib: c[ix.CompteLib] || '', debit: 0, credit: 0, ouverture: { debit: 0, credit: 0 } }); o.debit += d; o.credit += k;
    // 05/12 (liasse IS) : à-nouveaux à part, pour le tableau des immobilisations (début, augmentations, diminutions)
    if (journauxOuverture.includes(String(c[ix.JournalCode] || '').trim().toUpperCase())) { o.ouverture.debit += d; o.ouverture.credit += k; }
    if (details) detail.push({ journal: String(c[ix.JournalCode] || '').trim(), date: dt, compte: num, lib: String(c[ix.EcritureLib] || '').trim(), debit: d, credit: k });
    const cle = `${c[ix.JournalCode]}|${c[ix.EcritureNum]}`; const e = ecritures[cle] || (ecritures[cle] = { debit: 0, credit: 0 }); e.debit += d; e.credit += k;
  });
  const desequilibrees = Object.entries(ecritures).filter(([, e]) => e.debit !== e.credit).map(([cle, e]) => ({ ecriture: cle, ecart: e.debit - e.credit }));
  const somme = (pref, sens, exclure = []) => Object.entries(comptes).filter(([num]) => num.startsWith(pref) && !exclure.some((x) => num.startsWith(x))).reduce((s, [, v]) => s + (sens === 'D' ? v.debit - v.credit : v.credit - v.debit), 0);
  const amort = somme('68', 'D');
  const produits = somme('7', 'C');
  const chargesHorsAmort = somme('6', 'D', ['68']);
  const fnp = comptes['408100'] || null;
  return {
    // 04/12 (audit) : exercice = année de la dernière écriture (un exercice juillet-juin a autant de lignes sur 2 années)
    lignes: n, erreurs, remarques, annee: Number(derniere.slice(0, 4)) || null,
    equilibre: { debit, credit, ok: debit === credit },
    ecrituresDesequilibrees: desequilibrees,
    comptes,
    produits, chargesHorsAmort, amort,
    resultatComptable: produits - chargesHorsAmort - amort,
    resultatAvantAmort: produits - chargesHorsAmort,
    fnp: fnp ? { debit: fnp.debit, credit: fnp.credit, solde: fnp.credit - fnp.debit } : null,
    detail: details ? detail : undefined
  };
}

// Contrôle de conformité : tout ce qu'un vérificateur regarde en premier. → anomalies[]
export function controleFEC(r) {
  const a = [];
  if (!r.equilibre) return r.erreurs.map((d) => ({ code: 'fec_illisible', detail: d }));
  for (const e of r.erreurs || []) a.push({ code: 'fec_ligne_illisible', detail: e });
  if (!r.equilibre.ok) a.push({ code: 'fec_desequilibre', detail: `débit ${r.equilibre.debit} c ≠ crédit ${r.equilibre.credit} c` });
  for (const e of r.ecrituresDesequilibrees) a.push({ code: 'fec_ecriture_desequilibree', detail: `écriture ${e.ecriture} : écart ${e.ecart} c` });
  return a;
}

// Compare les totaux du FEC à ceux de l'outil (centimes). Écart zéro exigé.
/** @param {any} r @param {{ amort?: number, recettes?: number, charges?: number }} [opts] */
export function comparerAvecOutil(r, { amort, recettes, charges } = {}) {
  const ecarts = [];
  const cmp = (nom, fec, outil) => { if (outil != null && fec !== outil) ecarts.push({ code: 'fec_ecart_outil', detail: `${nom} : FEC ${fec} c, outil ${outil} c (écart ${fec - outil} c)` }); };
  cmp('amortissements', r.amort, amort); cmp('recettes', r.produits, recettes); cmp('charges hors amortissements', r.chargesHorsAmort, charges);
  return ecarts;
}

// Provisions (comptes 408 : factures non parvenues) lues dans le FEC : solde créditeur par compte, en euros, pour provisionsRededuites.
// Aucun montant codé en dur : tout vient des lignes du FEC de l'année N-1.
/** @param {any} r @param {{ an?: number | string }} [opts] */
export function provisionsDepuisFEC(r, { an } = {}) {
  if (!r || !r.comptes) return [];
  return Object.entries(r.comptes)
    .filter(([num]) => num.startsWith('408'))
    .map(([num, v]) => ({ num, lib: v.lib, solde: v.credit - v.debit }))
    .filter((x) => x.solde > 0)
    .map((x) => ({ fournisseur: String(x.lib).replace(/^(FNP|Factures? non parvenues?)\s*/i, '').trim() || x.lib, montant: x.solde / 100, compte: x.num, source: `FEC ${an || ''} : compte ${x.num} ${x.lib}`.trim() }));
}

// Export FEC conforme (A.47 A-1 LPF) : 18 colonnes dans l'ordre, tabulation, dates AAAAMMJJ, virgule décimale, une écriture = débit total = crédit total.
// ecritures : [{ journal, journalLib, num, date:'AAAA-MM-JJ', piece, pieceDate, lib, lignes:[{compte, compteLib, debit, credit}] }] (montants en centimes entiers)
// Lot fec-forme-1 : brouillard = aucune valeur de remplacement (libellé de journal, date de pièce) et ValidDate vide : rien n'est encore validé.
/** @param {any[]} ecritures @param {{ an?: number | string, brouillard?: boolean }} [opts] */
export function genererFEC(ecritures, { an, brouillard = false } = {}) {
  const erreurs = [];
  const d8 = (s) => String(s || '').replace(/-/g, '');
  const eur = (c) => { const n = Math.abs(c); return (c < 0 ? '-' : '') + Math.floor(n / 100) + ',' + String(n % 100).padStart(2, '0'); };
  const L = [COLONNES_FEC.join('\t')];
  /** @type {{ e: any, l: any }[]} */ const ecrites = [];
  for (const e of ecritures || []) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date || '')) { erreurs.push(`écriture ${e.num} : date illisible`); continue; }
    if (an && Number(e.date.slice(0, 4)) !== Number(an)) { erreurs.push(`écriture ${e.num} : date hors exercice ${an}`); continue; }
    const d = e.lignes.reduce((s, l) => s + (l.debit || 0), 0), c = e.lignes.reduce((s, l) => s + (l.credit || 0), 0);
    if (!Number.isInteger(d) || !Number.isInteger(c) || d !== c) { erreurs.push(`écriture ${e.num} : déséquilibrée (${d} / ${c} c)`); continue; }
    for (const l of e.lignes) {
      if (!/^\d{3,}$/.test(String(l.compte))) { erreurs.push(`écriture ${e.num} : compte illisible`); continue; }
      ecrites.push({ e, l });
    }
  }
  // lot FCI-71g : FEC définitif : code de lettrage écrit seulement avec sa date (groupe soldé, calculé sur les lignes écrites) ;
  // brouillard : aucune date (lot 71d, les codes y sont retirés en amont)
  const dl = brouillard ? new Map() : datesLettrage(ecrites.map(({ e, l }) => ({ ...l, date: e.date })));
  for (const { e, l } of ecrites) {
    const k = l.lettrage ? dl.get(`${l.compte}|${l.aux || ''}|${l.lettrage}`) : undefined;
    const lettre = brouillard ? (l.lettrage || '') : (k ? l.lettrage : ''), date = brouillard || !k ? '' : d8(k);
    L.push([e.journal, e.journalLib || (brouillard ? '' : e.journal), e.num, d8(e.date), l.compte, l.compteLib || '', l.aux || '', l.aux ? (l.auxLib || '') : '', e.piece || '', d8(e.pieceDate || (brouillard ? '' : e.date)), e.lib || '', eur(l.debit || 0), eur(l.credit || 0), lettre, date, brouillard ? '' : d8(e.date), '', ''].map((x) => String(x).replace(/[\t\r\n]/g, ' ')).join('\t'));
  }
  return { texte: L.join('\n') + '\n', erreurs };
}

// Fusion : le FEC donne le compte et le montant, pas toujours le fournisseur (« FACTURES NON PARVENUES »). Une provision connue avec nom
// (même compte, même montant) garde son nom ; une provision du FEC non connue est ajoutée ; une provision connue absente du FEC reste (jamais perdue en silence).
export function fusionProvisions(depuisFEC = [], connues = []) {
  const cle = (p) => `${p.compte}|${Math.round(p.montant * 100)}`;
  const nommees = new Map(connues.map((p) => [cle(p), p]));
  const sortie = depuisFEC.map((p) => nommees.get(cle(p)) || p);
  const dejà = new Set(sortie.map(cle));
  return [...sortie, ...connues.filter((p) => !dejà.has(cle(p)))];
}

// Comparaison avec tolérance d'arrondi TRACÉE : un poste que l'outil arrondit à l'euro par ligne (amortissements) peut différer du FEC
// (au centime) d'au plus 0,50 € par ligne ; cet écart n'est pas une erreur mais il est toujours écrit (arrondis), jamais perdu.
// tolerances : { amort: nb de lignes arrondies à l'euro }. Hors tolérance → anomalie fec_ecart_outil.
// 04/12 (audit 3, double contrôle avec Fideliance) : outil.recettesParBien / outil.chargesParLigne + regles (reglesFEC) donnés →
// chaque écart de recettes ou de charges dit OÙ il naît (« ou » : bien par bien, ligne de liasse par ligne, avec les comptes du FEC).
/** @param {any} r @param {any} [outil] @param {any} [tolerances] @param {any} [regles] */
export function comparerFEC(r, outil = {}, tolerances = {}, regles = null) {
  const ecarts = [], arrondis = [];
  const det = regles ? detailFEC(r, outil, regles) : null;
  const ou = (type) => (det ? det[type].filter((x) => x.ecart) : []);
  const eur = (c) => `${c > 0 ? '+' : ''}${(c / 100).toFixed(2).replace('.', ',')} €`;
  const dont = (l) => (l.length ? ` — dont ${l.map((x) => `${x.poste} ${eur(x.ecart)} (FEC ${eur(x.fec)} : ${x.comptes.map((k) => k.num).join(', ') || 'aucun compte'})`).join(' ; ')}` : '');
  const cmp = (nom, fec, val, lignes = 0, type = '') => {
    if (val == null) return;
    const d = fec - val; if (d === 0) return;
    if (lignes && Math.abs(d) <= lignes * 50) { arrondis.push({ poste: nom, fec, outil: val, ecart: d, trace: `arrondi à l'euro sur ${lignes} lignes : écart ${d} c (≤ ${lignes * 50} c)` }); return; }
    const l = type ? ou(type) : [];
    ecarts.push({ code: 'fec_ecart_outil', detail: `${nom} : FEC ${fec} c, outil ${val} c (écart ${d} c)${dont(l)}`, ...(type && det ? { ou: l } : {}) });
  };
  cmp('amortissements', r.amort, outil.amort, tolerances.amort || 0);
  cmp('recettes', r.produits, outil.recettes, 0, 'recettes');
  cmp('charges hors amortissements', r.chargesHorsAmort, outil.charges, 0, 'charges');
  return { ecarts, arrondis, ...(det ? { detail: det } : {}) };
}

// Règles de rattachement des comptes du FEC (04/12, audit 3) : recettes → bien (règle « fecComptes.recettes » du bien dans
// config/lmnp.json, sinon son champ « reconnaitre », sinon son nom) ; charges → ligne de liasse par début de numéro de compte
// (« fecComptes.charges », le plus long gagne) ; « fecComptes.horsCharges » (68 : dotations) hors charges. Rien en dur ici.
const sansAcc = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** @param {any[]} biens @param {any} cfg */
export function reglesFEC(biens = [], cfg = {}) {
  const c = cfg || {};
  const echap = (s) => sansAcc(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return {
    recettes: (biens || []).filter((b) => b.type === 'bien').map((b) => ({ bien: b.nomCourt || b.nom, re: [(c.recettes || {})[b.id], b.reconnaitre, new RegExp(echap(b.nomCourt || b.nom), 'i')].filter((x) => x instanceof RegExp) })),
    charges: [...(c.charges || [])].map((x) => ({ prefixe: String(x.prefixe), ligne: Number(x.ligne) })).sort((a, b) => b.prefixe.length - a.prefixe.length),
    horsCharges: (c.horsCharges || ['68']).map(String)
  };
}
// Détail FEC / outil : recettes bien par bien, charges ligne de liasse par ligne, avec les comptes du FEC de chaque poste (centimes).
// La somme des postes redonne les totaux de comparerFEC (produits = classe 7, charges = classe 6 hors 68).
/** @param {any} r @param {{ recettesParBien?: Record<string, number>, chargesParLigne?: Record<string, number> }} outil @param {any} regles */
export function detailFEC(r, outil = {}, regles = {}) {
  const comptes = Object.entries((r && r.comptes) || {});
  /** @returns {any} */
  const poste = (nom, val, ligne) => ({ poste: nom, ...(ligne !== undefined ? { ligne } : {}), comptes: [], fec: 0, outil: val || 0 });
  const rec = new Map((regles.recettes || []).map((x) => [x.bien, poste(x.bien, (outil.recettesParBien || {})[x.bien])]));
  const autres = poste('produits rattachés à aucun bien', 0);
  for (const [num, v] of comptes) {
    if (!num.startsWith('7')) continue;
    const t = `${v.lib} ${sansAcc(v.lib)}`;
    const rg = (regles.recettes || []).find((x) => x.re.some((re) => re.test(t)));
    const o = rg ? rec.get(rg.bien) : autres;
    const m = v.credit - v.debit; o.fec += m; o.comptes.push({ num, lib: v.lib, montant: m });
  }
  const lignes = new Map(Object.entries(outil.chargesParLigne || {}).map(([l, mt]) => [String(l), poste(`ligne ${l}`, mt, Number(l))]));
  const hors = regles.horsCharges || ['68'];
  for (const [num, v] of comptes) {
    if (!num.startsWith('6') || hors.some((h) => num.startsWith(h))) continue;
    const rg = (regles.charges || []).find((x) => num.startsWith(x.prefixe));
    const cle = rg ? String(rg.ligne) : 'aucune';
    if (!lignes.has(cle)) lignes.set(cle, poste(rg ? `ligne ${cle}` : 'charges sans ligne de liasse', 0, rg ? rg.ligne : null));
    const o = /** @type {any} */ (lignes.get(cle));
    const m = v.debit - v.credit; o.fec += m; o.comptes.push({ num, lib: v.lib, montant: m });
  }
  const avecEcart = (o) => ({ ...o, ecart: o.fec - o.outil });
  const recettes = [...rec.values(), ...(autres.comptes.length ? [autres] : [])].map(avecEcart);
  const charges = [...lignes.values()].map(avecEcart);
  return { recettes, charges, ecarts: [...recettes.filter((x) => x.ecart).map((x) => ({ type: 'recettes', ...x })), ...charges.filter((x) => x.ecart).map((x) => ({ type: 'charges', ...x }))] };
}
