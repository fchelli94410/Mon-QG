// Lot 22 (étape 7 de la feuille de route : « comparer, compte par compte, nos lignes au FEC du cabinet » ; demande du
// coordinateur du 21/12/2026). Fonction pure, sans IA, sans réseau. Entrées : le FEC de l'exercice (faits « fec » rangés par
// api/_compta_faits_fec.js), les lignes de banque classées (base-banque), les pièces rangées (base-pieces) et leurs liens
// (base-liens). Pour chaque compte de classe 2, 6 ou 7 du FEC de l'année (journaux hors juge de la config retirés) :
//  1. écriture = ligne de banque classée sur ce compte (type lmnp, pcg = compte), même montant au centime, dates à au plus
//     cfg.fenetreJours jours, les paires les plus proches d'abord (compta/preuves/classement.js › apparier) : égal ;
//  2. sinon écriture = pièce du domaine LMNP au même montant (signé : dépense positive, avoir négatif) datée du jour de
//     l'écriture ou de sa date de pièce (le FEC du cabinet est daté à la facture), chaque pièce une fois : égal si la pièce est
//     reliée à une ligne de banque (base-liens), sinon écart « a-prouver » (pièce sans paiement relié) ;
//  3. sinon écart « a-prouver » : écriture du cabinet sans ligne de banque ni pièce ;
//  4. ligne de banque classée sur un compte sans écriture du cabinet : écart « a-prouver » ;
//  5. écriture d'un compte exclu par la config (raison écrite) ou prise par une source de l'étape 3 (config/intermediaires.json,
//     comptes et libellé du FEC de la source) : écart « explique » avec sa cause, jamais compté à prouver ;
//  6. pièce LMNP reliée à un débit et prise par aucune écriture : écart « a-prouver » (le cabinet ne l'a pas passée).
// Aucune écriture n'est rapprochée par le montant seul d'une pièce d'une autre date ni d'un autre domaine (rien n'est deviné).
import { apparier } from './classement.js';

export const VERSION_ECARTS = 'ecarts-1';
export const STATUTS_ECARTS = ['explique', 'a-prouver'];

const euros = (/** @type {number} */ c) => `${c < 0 ? '-' : ''}${(Math.abs(c) / 100).toFixed(2).replace('.', ',')} €`;
const isoDe = (/** @type {any} */ d) => (/^\d{8}$/.test(String(d || '')) ? `${String(d).slice(0, 4)}-${String(d).slice(4, 6)}-${String(d).slice(6, 8)}` : (/^\d{4}-\d\d-\d\d$/.test(String(d || '')) ? String(d) : null));

/**
 * @param {{ fec: { cle: string, journal?: string|null, date: string, compte: string, libelle?: string|null, debit: number, credit: number, piece_date?: string|null }[],
 *   lignes: any[], pieces: any[], liens: { piece: string, ligne: string|null, lignes?: string[] }[], cfg: any, an: number, sources?: any[] }} e
 */
export function ecartsFec({ fec, lignes, pieces, liens, cfg, an, sources = [] }) {
  const aDe = (/** @type {string} */ d) => String(d || '').startsWith(`${an}-`);
  const horsJuge = new Set(cfg.journauxHorsJuge || []), exclus = cfg.comptesExclus || {};
  const filtres = [];
  for (const s of sources || []) for (const g of Object.values((s && s.fec && s.fec.totaux) || {})) {
    filtres.push({ id: s.id, comptes: /** @type {any} */ (g).comptes || [], re: new RegExp(/** @type {any} */ (g).libelle ?? s.fec.libelle ?? '', 'i') });
  }
  const source = (/** @type {any} */ l) => filtres.find((f) => f.comptes.includes(l.compte) && f.re.test(String(l.libelle || '')));
  const ecr = (fec || []).filter((l) => l && aDe(l.date) && /^[267]/.test(String(l.compte)) && !horsJuge.has(l.journal) && Number.isInteger(l.debit) && Number.isInteger(l.credit));
  /** @type {any[]} */ const ecarts = [];
  const ecart = (/** @type {any} */ x) => ecarts.push(x);
  /** @type {any[]} */ const juges = [];
  for (const l of ecr) {
    const m = l.debit - l.credit;
    if (exclus[l.compte]) { ecart({ cle: l.cle, sens: 'fec', compte: l.compte, date: l.date, montant: m, libelle: l.libelle || null, statut: 'explique', cause: `compte exclu : ${exclus[l.compte]}` }); continue; }
    const s = source(l);
    if (s) { ecart({ cle: l.cle, sens: 'fec', compte: l.compte, date: l.date, montant: m, libelle: l.libelle || null, statut: 'explique', cause: `étape 3 : source ${s.id} (versements et frais jugés sur son relevé ou son compte rendu)` }); continue; }
    juges.push({ ...l, montant: m });
  }
  const ban = (lignes || []).filter((b) => b && b.type === 'lmnp' && b.pcg && aDe(b.date) && Number.isInteger(b.montant));
  const comptes = [...new Set([...juges.map((l) => l.compte), ...ban.map((b) => b.pcg)])].sort();
  const lmnp = (pieces || []).filter((p) => p && p.domaine === 'lmnp' && Number.isInteger(p.montant) && p.montant !== 0 && p.date);
  /** @type {Map<string, any>} */ const lienDe = new Map((liens || []).filter((x) => x && x.piece).map((x) => [x.piece, x]));
  const paye = (/** @type {any} */ p) => { const x = lienDe.get(p.cle); return !!(x && (x.ligne || (Array.isArray(x.lignes) && x.lignes.length))); };
  const prises = new Set();
  const parCompte = [];
  for (const c of comptes) {
    const e = juges.filter((l) => l.compte === c), b = ban.filter((l) => l.pcg === c).map((l) => ({ ...l, montant: -l.montant }));
    const p = /** @type {{ gauche: any[], droite: any[] }} */ (apparier(e, b, cfg.fenetreJours || 120));
    let egal = e.reduce((t, x) => t + x.montant, 0) - p.gauche.reduce((t, x) => t + x.montant, 0);
    for (const l of p.gauche) {
      const dates = [l.date, isoDe(l.piece_date)].filter(Boolean);
      const pc = lmnp.find((q) => !prises.has(q.cle) && q.montant === l.montant && dates.includes(String(q.date)));
      if (pc) {
        prises.add(pc.cle);
        if (paye(pc)) { egal += l.montant; continue; }
        ecart({ cle: l.cle, sens: 'fec', compte: c, date: l.date, montant: l.montant, libelle: l.libelle || null, piece: pc.cle, statut: 'a-prouver', cause: `pièce ${pc.vendeur} du ${pc.date} (${euros(pc.montant)}) sans paiement relié : ${(lienDe.get(pc.cle) || {}).raison || 'liens pas encore calculés'}` });
        continue;
      }
      ecart({ cle: l.cle, sens: 'fec', compte: c, date: l.date, montant: l.montant, libelle: l.libelle || null, statut: 'a-prouver', cause: 'écriture du cabinet sans ligne de banque ni pièce LMNP au même montant (pièce datée du jour de l\'écriture)' });
    }
    for (const l of p.droite) ecart({ cle: l.id, sens: 'banque', compte: c, date: l.date, montant: l.montant, libelle: l.libelle || null, statut: 'a-prouver', cause: `ligne de banque classée ${c} (règle ${l.regle || '?'}) sans écriture du cabinet au même montant` });
    parCompte.push({ compte: c, fec: e.reduce((t, x) => t + x.montant, 0), banque: b.reduce((t, x) => t + x.montant, 0), egal });
  }
  // 6. pièce LMNP payée qu'aucune écriture du cabinet ne prend (pièces de dépense ou avoirs de l'année)
  for (const pc of lmnp) {
    if (prises.has(pc.cle) || !aDe(pc.date) || !paye(pc)) continue;
    ecart({ cle: pc.cle, sens: 'piece', compte: null, date: pc.date, montant: pc.montant, libelle: pc.vendeur || null, piece: pc.cle, statut: 'a-prouver', cause: `pièce ${pc.vendeur} reliée à la banque, absente du FEC (aucune écriture au même montant datée du jour de la pièce)` });
  }
  /** @type {Record<string, number>} */ const compte = Object.fromEntries(STATUTS_ECARTS.map((s) => [s, 0]));
  for (const x of ecarts) compte[x.statut]++;
  return { version: VERSION_ECARTS, compte, comptes: parCompte, ecarts };
}
