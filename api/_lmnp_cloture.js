/**
 * D260 (15/12/2026, audit expert-comptable G3) : écritures de fin d'année de la location meublée, comme un expert-comptable.
 * Au régime simplifié, la comptabilité suit l'argent pendant l'année, mais les créances et les dettes sont constatées à la
 * clôture (C. com. art. L123-25 ; BOI-BIC-DECLA-30-20-20 § 70 et 110), et un loyer est rattaché à l'année où il court
 * (CGI art. 38-2 bis). Écritures passées au 31/12 (journal OD) et extournées au 01/01 suivant :
 *  - 408 charge à payer : facture de l'année, due, pas payée (traitement « À venir » + pièce dans « Justificatif ») ;
 *  - 418 produit à recevoir : loyer couru dans l'année, versé l'année suivante (registre de l'année suivante, période écrite) ;
 *  - 486 / 487 : part d'une charge payée ou d'un loyer encaissé qui court sur l'année suivante (période écrite) ;
 *  - 1688 intérêts courus : intérêts de la 1re échéance de l'année suivante × jours courus au 31/12 (tableau de la banque) ;
 *  - extournes au 01/01 : fin d'année d'avant passée par l'appli, ou factures non parvenues du cabinet (FEC N-1).
 * Une facture due et non payée sort de la trésorerie mais reste au résultat : ces écritures n'ont aucun argent (fournisseur
 * « OD de clôture », date JJ/MM/AAAA : la trésorerie, api/_compta_cashflow.js, ne les compte jamais, test bloquant).
 * Rien n'est deviné : sans période écrite (dates ou mois avec l'année), rien n'est réparti ; sans pièce, le montant est
 * « à prouver » et n'entre dans aucun total. Calcul pur, centimes entiers ; comptes dans config/plan-comptable-lmnp.json › cloture.
 */
import { createRequire } from 'node:module';
import { centimes, dateRegistre, ligneLiasse, traitementDe, compteDe } from './_lmnp_calculs.js';

const req = createRequire(import.meta.url);
const PLAN = req('../config/plan-comptable-lmnp.json');
const COMPTES = PLAN.cloture || {};

const p2 = (/** @type {number} */ n) => String(n).padStart(2, '0');
const jour = (/** @type {string} */ iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5;
const iso = (/** @type {number} */ j) => new Date(j * 864e5).toISOString().slice(0, 10);
const fr = (/** @type {string} */ i) => `${i.slice(8, 10)}/${i.slice(5, 7)}/${i.slice(0, 4)}`;
const sansAcc = (/** @type {any} */ s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const MOIS = ['janv', 'fevr', 'mars', 'avr', 'mai', 'juin', 'juil', 'aout', 'sept', 'oct', 'nov', 'dec'];
const MOIS_RE = String.raw`(?<!\p{L})(janv(?:ier)?|f[ée]vr(?:ier)?|mars|avr(?:il)?|mai|juin|juil(?:let)?|ao[ûu]t|sept(?:embre)?|oct(?:obre)?|nov(?:embre)?|d[ée]c(?:embre)?)\.?`;
const NUITS = /s[ée]jour|nuit|r[ée]servation/i;
const PREVISION = /pr[ée]vision|estimation|estim[ée]e?\b|devis/i;
const finMois = (/** @type {number} */ a, /** @type {number} */ m) => `${a}-${p2(m)}-${p2(new Date(Date.UTC(a, m, 0)).getUTCDate())}`;
const numMois = (/** @type {string} */ s) => MOIS.indexOf(sansAcc(s).replace('.', '').slice(0, 4).replace(/^(mai|mars|juin|juil|aout|sept|janv|fevr|avr|oct|nov|dec).*/, '$1')) + 1;

/**
 * Période de service écrite en clair. Dans l'Objet ou la Remarque, seule la forme « du JJ/MM/AAAA au JJ/MM/AAAA » compte
 * (relecture D260 : une date de facture ou de réservation n'est jamais prise pour une période). Dans la colonne « Période »
 * (colonne: true), aussi « JJ/MM/AAAA - JJ/MM/AAAA », « décembre 2031 », « juil. 2031 - juin 2032 ». Mois sans année, ou fin
 * avant début = null (jamais devinée). nuits : séjour (jour de départ exclu).
 * @param {any} texte @param {{ colonne?: boolean, nuits?: boolean }} [o] @returns {{ debut: string, fin: string, nuits: boolean } | null}
 */
export function periodeDe(texte, { colonne = false, nuits: n0 = false } = {}) {
  const t = String(texte == null ? '' : texte);
  const nuits = n0 || NUITS.test(t);
  const D = String.raw`(\d{1,2})\/(\d{1,2})\/(20\d\d)`;
  let m = new RegExp(colonne ? String.raw`${D}\s*(?:au|à|-|–)\s*${D}` : String.raw`(?<!\p{L})du\s+${D}\s+au\s+${D}`, 'iu').exec(t);
  /** @type {[string, string] | null} */ let p = null;
  if (m) {
    const a = dateRegistre(`${m[1]}/${m[2]}/${m[3]}`), b = dateRegistre(`${m[4]}/${m[5]}/${m[6]}`);
    if (!a || !b || a.vide || b.vide) return null;
    p = [`${a.an}-${p2(a.mois)}-${p2(a.jour)}`, `${b.an}-${p2(b.mois)}-${p2(b.jour)}`];
  } else if (!colonne) return null;
  else if ((m = new RegExp(String.raw`${MOIS_RE}\s+(20\d\d)\s*(?:au|à|-|–)\s*${MOIS_RE}\s+(20\d\d)`, 'iu').exec(t))) {
    const m1 = numMois(m[1]), m2 = numMois(m[3]);
    if (!m1 || !m2) return null;
    p = [`${m[2]}-${p2(m1)}-01`, finMois(+m[4], m2)];
  } else if ((m = new RegExp(String.raw`${MOIS_RE}\s+(20\d\d)`, 'iu').exec(t))) {
    const m1 = numMois(m[1]);
    if (!m1) return null;
    p = [`${m[2]}-${p2(m1)}-01`, finMois(+m[2], m1)];
  }
  if (!p || p[1] < p[0] || (nuits && p[1] === p[0])) return null;
  return { debut: p[0], fin: p[1], nuits };
}

/**
 * Montant réparti au jour près sur avant l'année / l'année / après (séjour : nuits, jour de départ exclu). Somme exacte.
 * @param {number} montant centimes @param {{ debut: string, fin: string, nuits: boolean }} p @param {number} an
 */
export function repartirPeriode(montant, p, an) {
  const d = jour(p.debut), f = jour(p.fin) - (p.nuits ? 1 : 0), a = jour(`${an}-01-01`), z = jour(`${an}-12-31`);
  const total = f - d + 1;
  const n = (/** @type {number} */ x, /** @type {number} */ y) => Math.max(0, Math.min(y, f) - Math.max(x, d) + 1);
  const jAvant = n(-1e9, a - 1), jApres = n(z + 1, 1e9), jN = total - jAvant - jApres;
  const avant = Math.round(montant * jAvant / total), apres = Math.round(montant * jApres / total);
  return { avant, dansN: montant - avant - apres, apres, jours: { avant: jAvant, n: jN, apres: jApres, total } };
}

/** Prêts à suivre pour les intérêts courus : biens de config/lmnp.json, prêt fini avant le 31/12 ou commencé après janvier exclu.
 *  quotePart « bien » = quote-part du bien (pourcentage de config), sinon 1 ; « bien » sans pourcentage = null (à prouver).
 * @param {any[]} biens @param {number} an */
export function pretsDeConfig(biens, an) {
  const out = [];
  for (const b of Array.isArray(biens) ? biens : []) {
    for (const p of Array.isArray(b && b.prets) ? b.prets : []) {
      if (!p || !p.numero) continue;
      if (p.fin && String(p.fin) <= `${an}-12`) continue;
      if (p.debut && String(p.debut) > `${an + 1}-01`) continue;
      const qp = p.quotePart === 'bien' ? (typeof b.quotePart === 'number' ? Math.round(b.quotePart * 100) / 10000 : null) : 1;
      out.push({ bien: b.nomCourt || b.nom, numero: String(p.numero), quotePart: qp });
    }
  }
  return out;
}

const datePapier = (/** @type {any} */ f) => { const m = /(?:^|\/)(\d{4}-\d{2}(?:-\d{2})?)[ _-][^/]*$/.exec(String(f || '')); return m ? m[1] : ''; };
const memeNumero = (/** @type {any} */ a, /** @type {any} */ b) => { const n = (/** @type {any} */ x) => String(x == null ? '' : x).replace(/\s+/g, '').toUpperCase().replace(/^0+/, ''); return !!n(a) && n(a) === n(b); };
/** Période d'une ligne du registre : colonne « Période » d'abord (toutes les formes), sinon « du … au … » de l'Objet ou de la Remarque. @param {any} l */
const periodeLigne = (l) => periodeDe(l['Période'], { colonne: true, nuits: NUITS.test(`${l.Objet || ''} ${l.Source || ''}`) }) || periodeDe(`${l.Objet || ''} ${l.Remarque || ''}`);
// Pièce d'une charge à payer : une vraie référence (numéro ou fichier), jamais « À venir », « en attente », « manquant »…
const PIECE_VIDE = /^\s*$|[àa] venir|attend|attente|manquant|[àa] recevoir|demand|relanc|pas encore|re[çc]ue?s?\b|n[ée]ant|\baucune?\b|inconnu|pas de facture|sans facture|^\W+$/i;
// 2e relecture D260 : une date seule n'est pas une pièce ; il faut un fichier (extension) ou un numéro de facture (mot « facture », « n° »,
// « réf », « avis »… suivi d'un numéro, ou référence d'au moins 4 signes avec un chiffre), dates et années retirées avant de chercher
export const vraiePiece = (/** @type {any} */ v) => {
  const t = String(v == null ? '' : v).trim();
  if (PIECE_VIDE.test(t)) return false;
  if (/\.(pdf|jpe?g|png|xlsx?|docx?|eml|msg)\b/i.test(t)) return true;
  const u = t.replace(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g, ' ').replace(/\b(?:19|20)\d\d\b/g, ' ');
  return (/factures?|fact\.|n°|\bno\b|num[ée]ro|r[ée]f|avis|ticket|quittance/i.test(u) && /\d/.test(u)) || /\b(?=[A-Z0-9-]*\d)[A-Z0-9-]{4,}\b/i.test(u);
};
const texteCharge = (/** @type {any} */ c) => `${c.Fournisseur || ''} ${c.Objet || ''} ${c.Remarque || ''}`;
// 2e relecture D260 : mots en clair sans casse, sigles en MAJUSCULES seulement (« payée par prélèvement » n'est pas un PAR)
const DEJA_MOTS = /extourne|charges? (?:à|a) payer|non parvenue|constat[ée]+s? d.avance|int[ée]r[êe]ts courus|produits? (?:à|a) recevoir|OD de cl[ôo]ture/i, DEJA_SIGLES = /\b(?:FNP|CCA|PCA|PAR|OD)\b/;
const DEJA_ECRITE = { test: (/** @type {string} */ t) => DEJA_MOTS.test(t) || DEJA_SIGLES.test(t) };

/**
 * Écritures de fin d'année d'une année.
 * @param {{ an: number, charges?: any[], recettes?: any[], recettesSuivantes?: any[]|null, papiersPret?: any[]|null,
 *   prets?: { bien: string, numero: string, quotePart: number|null }[], provisionsN1?: any[], clotureN1?: any, superSimplifiee?: boolean|null,
 *   comptes?: any }} o
 *  charges / recettes : onglets du registre de l'année ; recettesSuivantes : onglet Recettes de l'année suivante (null = pas encore
 *  ouvert) ; papiersPret : papiers de prêt lus (Pointage bancaire.json) ; provisionsN1 : factures non parvenues du cabinet au 31/12
 *  d'avant ({ fournisseur, montant en euros, compte, source }) ; clotureN1 : écritures de fin d'année d'avant passées par l'appli.
 */
export function ecrituresCloture({ an, charges = [], recettes = [], recettesSuivantes = null, papiersPret = null, prets = [], provisionsN1 = [], clotureN1 = null, superSimplifiee = null, comptes = COMPTES }) {
  an = Number(an);
  const ecritures = [], aProuver = [], infos = [];
  const fin = `31/12/${an}`, ext = `01/01/${an + 1}`;
  const C = (/** @type {string} */ k) => ({ compte: String((comptes[k] || {}).compte || ''), lib: String((comptes[k] || {}).lib || '') });
  const deLAn = (/** @type {any} */ v) => { const d = dateRegistre(v); return !!d && !d.vide && d.an === an; };
  /** @param {string} type @param {string} k @param {'charge'|'recette'} sens @param {any} x */
  const ecrire = (type, k, sens, x) => { if (x.montant) ecritures.push({ type, ...C(k), sens, date: fin, extourne: ext, ...x }); };
  let dispense = 0, regleGenerale = 0;
  // Charges : 408 (À venir de l'année avec pièce) et 486 (part de l'année suivante d'une charge payée)
  charges.forEach((c, i) => {
    const t = traitementDe(c.Traitement), m = centimes(c['Montant TTC']);
    const d = c['Déductible'] === '' || c['Déductible'] == null ? m : centimes(c['Déductible']);
    if (d === null || !d || !deLAn(c.Date) || (t !== 'À venir' && t !== 'Charge')) return;
    const bien = String(c.Bien || '').trim(), categorie = String(c['Catégorie'] || 'Divers').trim(), objet = String(c.Objet || '');
    const p = periodeLigne(c), r = p ? repartirPeriode(d, p, an) : null;
    const base = { bien, categorie, fournisseurOrigine: String(c.Fournisseur || ''), objet, ligne: ligneLiasse(categorie, objet), source: `registre ${an}, onglet Charges, ligne ${i + 2}` };
    if (t === 'À venir') {
      if (PREVISION.test(`${objet} ${c.Remarque || ''}`)) { aProuver.push({ bien, montant: d, motif: `prévision, pas une facture due : pas une charge de ${an}`, source: base.source }); return; }
      const piece = String(c.Justificatif || '').trim();
      if (d < 0) { aProuver.push({ bien, montant: d, motif: `avoir de ${an} à recevoir : à vérifier (compte 4098, pas une charge à payer)`, source: base.source }); return; }
      if (!vraiePiece(piece)) { aProuver.push({ bien, montant: d, motif: `facture de ${an} pas payée sans pièce (Justificatif « ${piece || 'vide'} » : il faut le numéro de la facture ou le fichier rangé) : hors du résultat`, source: base.source }); return; }
      if (r && !r.dansN) { infos.push(`${base.fournisseurOrigine} (${objet}) : facture de ${an} pour un service de ${an + 1} : pas une charge de ${an}.`); return; }
      ecrire('charge_a_payer', 'chargesAPayer', 'charge', { ...base, montant: r ? r.dansN : d, piece, libelle: `Charge à payer : facture de ${an} due et pas payée au 31/12${r && r.apres ? ` (part ${an} seulement)` : ''}` });
      return;
    }
    if (!p || !r || !r.apres) return;
    if (superSimplifiee === true && r.jours.total <= 366) { dispense++; return; }
    if (superSimplifiee !== true) regleGenerale++;
    ecrire('charge_constatee', 'chargesConstatees', 'charge', { ...base, montant: -r.apres, piece: String(c.Justificatif || '').trim() || base.source, libelle: `Charge constatée d'avance : part ${an + 1} (${r.jours.apres} j sur ${r.jours.total}, du ${fr(p.debut)} au ${fr(p.fin)})` });
  });
  if (dispense) infos.push(`${dispense} charge(s) à cheval sur ${an + 1} sans compte de régularisation : dispense de la comptabilité super-simplifiée (BOI-BIC-DECLA-30-20-20 § 260-270).`);
  if (regleGenerale && superSimplifiee == null) infos.push(`Option pour la comptabilité super-simplifiée pas connue (config/lmnp.json › cloture) : règle générale appliquée, ${regleGenerale} charge(s) constatée(s) d'avance passée(s).`);
  // Recettes de l'année : 487 (part de l'année suivante d'un loyer encaissé)
  recettes.forEach((x, i) => {
    const m = centimes(x.Montant);
    if (m === null || !m || compteDe(x['Compté']) !== true || !deLAn(x.Date)) return;
    const p = periodeLigne(x), r = p ? repartirPeriode(m, p, an) : null;
    if (!p || !r || !r.apres) return;
    if (m < 0) { aProuver.push({ bien: String(x.Bien || '').trim(), montant: -r.apres, motif: `avoir ou remboursement à cheval sur ${an + 1} : à vérifier`, source: `registre ${an}, onglet Recettes, ligne ${i + 2}` }); return; }
    ecrire('produit_constate', 'produitsConstates', 'recette', { bien: String(x.Bien || '').trim(), objet: String(x.Objet || ''), montant: -r.apres, piece: `${x.Source || ''} ${x.Date || ''}`.trim(), source: `registre ${an}, onglet Recettes, ligne ${i + 2}`, libelle: `Produit constaté d'avance : part ${an + 1} (${r.jours.apres} j sur ${r.jours.total})` });
  });
  // Registre de l'année suivante : 418 (loyer couru dans l'année, versé l'année suivante)
  if (!Array.isArray(recettesSuivantes)) infos.push(`Registre ${an + 1} pas encore ouvert : loyers de ${an} versés en ${an + 1} (produits à recevoir) cherchés dès qu'il existe.`);
  else recettesSuivantes.forEach((x, i) => {
    const m = centimes(x.Montant), d = dateRegistre(x.Date);
    if (m === null || !m || compteDe(x['Compté']) !== true || !d || d.vide || d.an !== an + 1) return;
    const p = periodeLigne(x), r = p ? repartirPeriode(m, p, an) : null;
    if (!p || !r || !r.dansN) return;
    const source = `registre ${an + 1}, onglet Recettes, ligne ${i + 2}`, bien = String(x.Bien || '').trim();
    if (m < 0) { aProuver.push({ bien, montant: r.dansN, motif: `remboursement versé en ${an + 1} pour ${an} : à vérifier`, source }); return; }
    if (!String(x.Source || '').trim()) { aProuver.push({ bien, montant: r.dansN, motif: `loyer couru en ${an} sans source (colonne Source vide) : hors du résultat`, source }); return; }
    ecrire('produit_a_recevoir', 'produitsARecevoir', 'recette', { bien, objet: String(x.Objet || ''), montant: r.dansN, piece: `${x.Source} ${x.Date || ''}`.trim(), source, libelle: `Produit à recevoir : couru en ${an} (${r.jours.n} ${p.nuits ? 'nuit(s)' : 'j'} sur ${r.jours.total}), versé en ${an + 1}` });
  });
  // Intérêts courus : 1re échéance après le 31/12 et la précédente, du même papier de la banque, jour lu
  for (const pr of Array.isArray(prets) ? prets : []) {
    const source = `prêt ${pr.numero}`;
    if (!Array.isArray(papiersPret)) { aProuver.push({ bien: pr.bien, montant: null, motif: `intérêts courus au 31/12 du prêt ${pr.numero} : papiers de prêt pas lus (pointage bancaire)`, source }); continue; }
    if (pr.quotePart == null) { aProuver.push({ bien: pr.bien, montant: null, motif: `intérêts courus du prêt ${pr.numero} : quote-part du bien absente de config/lmnp.json`, source }); continue; }
    const papiers = papiersPret.filter((x) => x && memeNumero(x.numero, pr.numero)).sort((a, b) => datePapier(b.fichier).localeCompare(datePapier(a.fichier)));
    let trouve = null;
    for (const pa of papiers) {
      const e = (pa.echeances || []).filter((x) => x && /^\d{4}-\d{2}$/.test(String(x.mois))).sort((a, b) => String(a.mois).localeCompare(String(b.mois)));
      const suiv = e.find((x) => x.mois > `${an}-12`), prec = [...e].reverse().find((x) => x.mois <= `${an}-12`);
      if (suiv && prec) { trouve = { pa, suiv, prec }; break; }
    }
    if (!trouve) { aProuver.push({ bien: pr.bien, montant: null, motif: `intérêts courus du prêt ${pr.numero} : tableau d'amortissement de la banque sans échéance avant et après le 31/12/${an}`, source }); continue; }
    const { pa, suiv, prec } = trouve;
    if (!Number.isInteger(suiv.jour) || !Number.isInteger(prec.jour) || !Number.isInteger(suiv.interets)) { aProuver.push({ bien: pr.bien, montant: null, motif: `intérêts courus du prêt ${pr.numero} : jour ou intérêts de l'échéance pas lus dans le tableau (${pa.fichier || 'papier de la banque'})`, source }); continue; }
    const dPrec = `${prec.mois}-${p2(prec.jour)}`, dSuiv = `${suiv.mois}-${p2(suiv.jour)}`;
    const jN = jour(`${an}-12-31`) - jour(dPrec), jT = jour(dSuiv) - jour(dPrec);
    if (!(jT > 0) || jN <= 0) continue;
    ecrire('interets_courus', 'interetsCourus', 'charge', { bien: pr.bien, categorie: 'Prêt', objet: `Intérêts courus prêt ${pr.numero}`, ligne: 294, montant: Math.round(suiv.interets * pr.quotePart * jN / jT), piece: String(pa.fichier || 'tableau d\'amortissement'), source,
      libelle: `Intérêts courus du ${fr(dPrec)} au 31/12/${an} : ${jN} j sur ${jT} de l'échéance du ${fr(dSuiv)}${pr.quotePart !== 1 ? ` × quote-part ${Math.round(pr.quotePart * 10000) / 100} %` : ''}` });
  }
  // Extournes au 01/01 de cette année
  const debut = `01/01/${an}`;
  if (clotureN1 && Array.isArray(clotureN1.ecritures)) {
    for (const e of clotureN1.ecritures) ecritures.push({ ...e, type: 'extourne', origine: e.type, date: debut, extourne: null, montant: -e.montant, libelle: `Extourne au ${debut} : ${e.libelle}` });
  }
  const prises = new Set(); // une ligne du registre écrite à la main ne sert qu'une fois (reprise de provision ou écriture déjà écrite)
  const aLaMain = { charges: 0, recettes: 0 }; // D386 : écritures de fin d'année écrites à la main dans le registre (sans argent : flux de l'exploitant)
  const repris = []; // provisions reprises (ou déjà extournées à la main) : les autres restent au contrôle « provision redéduite »
  for (const pv of Array.isArray(provisionsN1) ? provisionsN1 : []) {
    const cts = Math.round(Number(pv.montant) * 100), f = sansAcc(pv.fournisseur);
    if (!cts || !f) continue;
    const lignes = /** @type {{ c: any, i: number, d: number }[]} */ (charges.map((c, i) => ({ c, i, d: c['Déductible'] === '' || c['Déductible'] == null ? centimes(c['Montant TTC']) : centimes(c['Déductible']) }))
      .filter((/** @type {any} */ x) => x.d !== null && deLAn(x.c.Date) && traitementDe(x.c.Traitement) === 'Charge' && sansAcc(texteCharge(x.c)).includes(f)));
    const ext = lignes.find((x) => x.d === -cts && DEJA_ECRITE.test(texteCharge(x.c)) && !prises.has(`charge${x.i}`));
    if (ext) { prises.add(`charge${ext.i}`); repris.push(pv); aLaMain.charges -= cts; /* D386 : ligne du registre sans argent */ infos.push(`Facture non parvenue ${an - 1} de ${pv.fournisseur} (${(cts / 100).toFixed(2)} €) : extourne déjà écrite dans le registre.`); continue; }
    const memes = lignes.filter((x) => x.d === cts);
    if (memes.length > 1) { aProuver.push({ bien: String(memes[0].c.Bien || '').trim(), montant: -cts, motif: `facture non parvenue ${an - 1} de ${pv.fournisseur} : ${memes.length} lignes ${an} du même montant, laquelle la solde ? extourne pas passée, double déduction possible, à vérifier`, source: pv.source || 'FEC du cabinet' }); continue; } // reste au contrôle bloquant « provision redéduite »
    const choisie = memes[0];
    if (!choisie && lignes.length) { aProuver.push({ bien: String(lignes[0].c.Bien || '').trim(), montant: -cts, motif: `facture non parvenue ${an - 1} de ${pv.fournisseur} : aucune ligne ${an} du même montant (montant ou appartement différent) : extourne pas passée, à vérifier`, source: pv.source || 'FEC du cabinet' }); continue; }
    if (!choisie) { infos.push(`Facture non parvenue ${an - 1} de ${pv.fournisseur} (${(cts / 100).toFixed(2)} €, ${pv.source || 'FEC du cabinet'}) : facture pas encore dans le registre ${an}, extourne passée quand elle y sera.`); continue; }
    const c = choisie.c, categorie = String(c['Catégorie'] || 'Divers').trim(); repris.push(pv);
    ecritures.push({ type: 'extourne', origine: 'charge_a_payer', compte: String(pv.compte || C('chargesAPayer').compte), lib: C('chargesAPayer').lib, sens: 'charge', date: debut, extourne: null, bien: String(c.Bien || '').trim(), categorie, objet: String(c.Objet || ''), ligne: ligneLiasse(categorie, String(c.Objet || '')), montant: -cts, piece: String(pv.source || 'FEC du cabinet'), source: `registre ${an}, onglet Charges, ligne ${choisie.i + 2}`, libelle: `Extourne au ${debut} de la facture non parvenue ${an - 1} (${pv.fournisseur}) : la facture payée en ${an} est une charge de ${an - 1}` });
  }
  // Écriture déjà passée à la main dans le registre (même bien, même montant, libellé de fin d'année) : jamais deux fois
  // (relecture D260 : extournes comprises, charges et recettes ; une ligne manuelle ne sert qu'une fois)
  const gardees = ecritures.filter((e) => {
    const k = (e.sens === 'charge' ? charges : recettes).findIndex((l, j) => !prises.has(`${e.sens}${j}`) && String(l.Bien || '').trim() === e.bien && DEJA_ECRITE.test(e.sens === 'charge' ? texteCharge(l) : `${l.Source || ''} ${l.Objet || ''} ${l.Remarque || ''}`)
      && (e.sens === 'charge' ? traitementDe(l.Traitement) === 'Charge' && (l['Déductible'] === '' || l['Déductible'] == null ? centimes(l['Montant TTC']) : centimes(l['Déductible'])) === e.montant : compteDe(l['Compté']) === true && centimes(l.Montant) === e.montant));
    const deja = k >= 0; if (deja) { prises.add(`${e.sens}${k}`); aLaMain[e.sens === 'charge' ? 'charges' : 'recettes'] += e.montant; }
    if (deja) infos.push(`${e.libelle} (${e.bien}, ${(e.montant / 100).toFixed(2)} €) : déjà écrite à la main dans le registre.`);
    return !deja;
  });
  const effet = { recettes: gardees.filter((e) => e.sens === 'recette').reduce((s, e) => s + e.montant, 0), charges: gardees.filter((e) => e.sens === 'charge').reduce((s, e) => s + e.montant, 0) };
  if (gardees.length) infos.push(`Bilan ${an} (2033-A) : les soldes de fin d'année (408, 418, 486, 487, 1688) ne sont pas encore reportés seuls dans le bilan : à reporter dans l'onglet « Bilan N ».`);
  return { an, ecritures: gardees, aProuver, infos, effet, effetALaMain: aLaMain, provisionsReprises: repris };
}

/**
 * Porte les écritures dans les biens de calculerChiffres (api/_lmnp.js) : une ligne de plus dans lignesRecettes / lignesCharges
 * (« OD de clôture », date JJ/MM/AAAA, cloture = compte de contrepartie), totaux du bien, lignes 242/244/294, catégories.
 * Bien inconnu = erreur (jamais une écriture perdue en silence). Rend clo avec l'effet réellement porté.
 * @param {Map<string, any>} biens @param {Record<number, number>} parLigne @param {any} clo @param {string[]} erreurs
 */
export function appliquerCloture(biens, parLigne, clo, erreurs) {
  const portees = [];
  for (const e of clo.ecritures) {
    const b = biens.get(e.bien);
    if (!b) { erreurs.push(`Écriture de fin d'année (${e.libelle}) : bien inconnu « ${e.bien} »`); continue; }
    const cloture = { type: e.type, compte: e.compte, lib: e.lib, piece: e.piece, source: e.source, ...(e.extourne ? { extourne: e.extourne } : {}) };
    const fournisseur = `OD de clôture (${e.compte} ${e.libelle.split(' :')[0].toLowerCase()})`;
    if (e.sens === 'recette') {
      b.recettes += e.montant; b.clotureRecettes = (b.clotureRecettes || 0) + e.montant;
      b.lignesRecettes.push({ date: e.date, source: fournisseur, objet: e.objet, montant: e.montant, compte: true, remarque: `${e.libelle} ; pièce : ${e.piece}`, cloture });
    } else {
      b.charges += e.montant; parLigne[e.ligne] = (parLigne[e.ligne] || 0) + e.montant;
      b.parCategorie[e.categorie] = (b.parCategorie[e.categorie] || 0) + e.montant;
      b.lignesCharges.push({ date: e.date, categorie: e.categorie, fournisseur, objet: e.objet, montant: e.montant, deductible: e.montant, traitement: 'Charge', remarque: `${e.libelle} ; pièce : ${e.piece}`, justificatif: e.piece, ligne: e.ligne, cloture });
    }
    portees.push(e);
  }
  const effet = { recettes: portees.filter((e) => e.sens === 'recette').reduce((s, e) => s + e.montant, 0), charges: portees.filter((e) => e.sens === 'charge').reduce((s, e) => s + e.montant, 0) };
  return { ...clo, ecritures: portees, effet, provisionsReprises: clo.provisionsReprises || [] };
}

/**
 * Sources lues pour la fin d'année (chiffresLMNP) : registre suivant (Recettes), papiers de prêt (pointage), fin d'année d'avant.
 * Lecteurs injectés (pas d'import circulaire). Absent (null) ≠ en panne : une panne va dans sourcesNonLues, jamais un « vide ».
 * @param {{ an: number, lire: (an: number, onglet: string) => Promise<any[]|null>, pointage: (an: number) => Promise<any>,
 *   biens: any[], reglage?: any, provisionsN1?: any[], recettesAn?: any[]|null, sourcesNonLues: string[] }} o
 */
export async function entreesCloture({ an, lire, pointage, biens, reglage = {}, provisionsN1 = [], recettesAn = null, sourcesNonLues }) {
  const essai = async (/** @type {() => Promise<any>} */ f, /** @type {string} */ quoi) => { try { return await f(); } catch (e) { if (e && /** @type {any} */ (e).reconnect) throw e; sourcesNonLues.push(`${quoi} non lu (${(e && /** @type {any} */ (e).message) || e}) : écritures de fin d'année incomplètes`); return undefined; } };
  const recettesSuivantes = await essai(() => lire(an + 1, 'Recettes'), `Registre ${an + 1} (Recettes)`);
  const pt = await essai(() => pointage(an), `Pointage bancaire ${an}`);
  const papiersPret = pt && Array.isArray(pt.papiersPret) ? pt.papiersPret : null;
  const premiere = Number(reglage.premiereAnnee) || Infinity, superSimplifiee = reglage.superSimplifiee === true ? true : reglage.superSimplifiee === false ? false : null;
  let clotureN1 = null;
  if (an - 1 >= premiere) {
    const [ch1, re1, pt1] = [await essai(() => lire(an - 1, 'Charges'), `Registre ${an - 1} (Charges)`), await essai(() => lire(an - 1, 'Recettes'), `Registre ${an - 1} (Recettes)`), await essai(() => pointage(an - 1), `Pointage bancaire ${an - 1}`)];
    const recN = recettesAn;
    if (Array.isArray(ch1) && Array.isArray(re1)) clotureN1 = ecrituresCloture({ an: an - 1, charges: ch1, recettes: re1, recettesSuivantes: Array.isArray(recN) ? recN : null, papiersPret: pt1 && Array.isArray(pt1.papiersPret) ? pt1.papiersPret : null, prets: pretsDeConfig(biens, an - 1), superSimplifiee });
  }
  return { recettesSuivantes: Array.isArray(recettesSuivantes) ? recettesSuivantes : null, papiersPret, prets: pretsDeConfig(biens, an), provisionsN1: an - 1 >= premiere ? [] : provisionsN1, clotureN1, superSimplifiee };
}
