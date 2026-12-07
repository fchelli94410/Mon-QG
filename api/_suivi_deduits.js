// L6 (07/12/2026) : suivi à part des amortissements LMNP, par bien et par année, en centimes. Trois montants distincts :
//   - calculé  = dotation de l'année (ce que la comptabilité amortit) ;
//   - déduit   = ce qui a vraiment réduit le résultat imposable = calculé − ARD né dans l'année (C) + ARD imputé (G) ;
//   - ARD      = amortissement réputé différé (art. 39 C du CGI) : né (C), imputé (G), stock restant (H, B de l'an prochain).
// « Réellement déduit » vérifié = lu dans une liasse DÉPOSÉE (fichier, page, vraie date de dépôt après la fin de l'année et au plus
// tard aujourd'hui, montant du bien) ; sinon « non vérifié » (calcul de l'outil, dont la part par bien de C et G est un prorata).
// Liasse ≠ calcul, ou calcul impossible = « vérifié, écart » : la liasse fait foi, l'écart reste ouvert (constat non masquable) et
// la minoration n'est pas chiffrée. Année absente = « manquant », jamais un chiffre inventé. Biens rapprochés par nom exact ou
// nomCourt de config/lmnp.json › biens ; deux biens sous le même nom = « ambigu », jamais vérifiés.
//
// Règle de la plus-value (vérifiée le 07/12/2026) : art. 150 VB III du CGI, créé par l'art. 84 de la loi n° 2025-127 du 14/02/2025
// (loi de finances 2025), pour les cessions à compter du 15/02/2025 ; rédaction en vigueur depuis le 21/02/2026, article modifié par
// la loi n° 2026-103 du 19/02/2026 (art. 47) : « Le prix d'acquisition est minoré du montant des amortissements admis en déduction
// en application [...] de l'article 39 C, à l'exception de ceux de ces amortissements constitutifs de dépenses prises en compte [...]
// en application de la première phrase du 4° du II » (travaux), et sauf biens en résidence étudiante, seniors, EHPAD (III, 1° à 3°).
// Source : https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000051202577 (lu le 07/12/2026). Conséquences : seul le cumul
// DÉDUIT minore le prix ; l'ARD pas encore imputé (stock H) ne le minore pas ; tant que les travaux ajoutés au prix à la vente ne
// sont pas connus, la minoration chiffrée est un maximum.

import { PRENOM } from './_config.js';
/** @param {any} x */ const entier = (x) => Number.isInteger(x);
/** @param {any} x */ const positif = (x) => entier(x) && x >= 0;
const PLAFOND_EUROS = 1e13; // 1e15 centimes, sous Number.MAX_SAFE_INTEGER (≈ 9e15)
/** Montant d'une liasse ou de la config, en euros → centimes : nombre ≥ 0, sous le plafond, à 2 décimales au plus ; sinon null. @param {any} x */
export const montantEuros = (x) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 && x < PLAFOND_EUROS && Math.abs(x * 100 - Math.round(x * 100)) < 1e-6 ? Math.round(x * 100) : null);

/**
 * Rapprochement des noms de biens (seule fonction) : nom exact, ou nom / nomCourt d'un bien de la config. Nom affiché = nomCourt s'il
 * est à un seul bien, sinon nom complet. Un nomCourt porté par deux biens = ambigu (ces biens et ce nom ne sont jamais vérifiés).
 * @param {{ nom: string, nomCourt?: string }[]} [biens] @returns {{ cle: (n: any) => string, ambigus: Set<string>, groupes: Map<string, string[]> }}
 */
export function rapprocheur(biens = []) {
  const parCourt = new Map();
  for (const b of biens) if (b && b.nomCourt) parCourt.set(b.nomCourt, [...(parCourt.get(b.nomCourt) || []), b.nom]);
  /** @type {Map<string, string>} */ const alias = new Map(); const ambigus = new Set(); /** @type {Map<string, string[]>} */ const groupes = new Map();
  for (const b of biens) {
    if (!b || !b.nom) continue;
    const seul = b.nomCourt && parCourt.get(b.nomCourt).length === 1, canon = seul ? /** @type {string} */ (b.nomCourt) : b.nom;
    alias.set(b.nom, canon); if (seul) alias.set(/** @type {string} */ (b.nomCourt), canon);
  }
  for (const [court, noms] of parCourt) if (noms.length > 1) { ambigus.add(court); groupes.set(court, noms); noms.forEach((/** @type {string} */ n) => ambigus.add(n)); }
  return { cle: (n) => { const s = String(n ?? '').trim(); return alias.get(s) ?? s; }, ambigus, groupes };
}

/** Vraie date AAAA-MM-JJ (le 31/02 est refusé) ; null sinon. @param {any} d */
const vraieDate = (d) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(String(d || '')); if (!m) return null; const t = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return t.getUTCMonth() === +m[2] - 1 && t.getUTCDate() === +m[3] ? String(d) : null; };
const aujourdhui = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
const FORMULAIRES = /(?<!\d)(?:2031|2033|2042)(?:-[A-G](?![A-Za-z])|\s(?:bis|[A-Za-z])(?![A-Za-z]))/gi; // 2033-C, 2042 C PRO, 2031 bis : formulaires, pas des années
/** Nom du fichier : date de rangement en tête (« AAAA-MM-JJ - … ») et années citées ailleurs. @param {string} f */
const lireFichier = (f) => {
  const base = String(String(f).split('/').pop()), m = /^(\d{4}-\d\d-\d\d)\s*-\s*/.exec(base);
  return { tete: m ? m[1] : null, annees: [...base.slice(m ? m[0].length : 0).replace(FORMULAIRES, ' ').matchAll(/(?<!\d)(19|20)\d\d(?!\d)/g)].map((x) => Number(x[0])) };
};
/** Motif de refus d'une preuve de dépôt pour l'année `an` ; null = preuve utilisable. @param {any} p @param {number} an @param {string} [auj] AAAA-MM-JJ */
export function motifRefus(p, an, auj = aujourdhui()) {
  if (!p || typeof p.fichier !== 'string' || !p.fichier.trim()) return 'fichier de la liasse absent';
  if (typeof p.page !== 'string' || !p.page.trim()) return 'page absente';
  if (!entier(an)) return 'année inconnue';
  const d = vraieDate(p.depot), fin = `${an}-12-31`;
  if (!d) return `date de dépôt absente ou fausse (${p.depot ?? ''})`;
  if (d <= fin) return `dépôt du ${d} pas après la fin de ${an}`;
  if (d > auj) return `dépôt du ${d} dans le futur`;
  const { tete, annees } = lireFichier(p.fichier);
  if (tete && (!vraieDate(tete) || tete <= fin || tete > d)) return `date en tête du fichier (${tete}) hors de la période du 01/01/${an + 1} au dépôt (${d})`;
  const autre = annees.find((y) => y !== an);
  return autre ? `le nom du fichier cite ${autre}, pas ${an}` : null;
}
/** @param {any} p @param {number} an @param {string} [auj] */
export const preuveValide = (p, an, auj) => motifRefus(p, an, auj) == null;
/** @param {string} code @param {string} nom @param {number} an @param {string} detail @param {number} [montant] */
const constatDe = (code, nom, an, detail, montant) => ({ code, bien: nom, periode: String(an), ...(montant !== undefined ? { montant } : {}), detail });
const CONNUS = ['verifie', 'verifie_ecart', 'non_verifie'];

/**
 * Une année d'un bien (ligne d'un registre 39 C gardé). Règle : déduit = calculé − C + G ; montants en centimes entiers ≥ 0, sinon inconnu.
 * Liasse déposée valable avec un montant lisible pour ce bien : le déduit retenu est celui de la liasse ; « verifie » si le calcul
 * de l'outil est à moins d'un euro, « verifie_ecart » sinon ou si le calcul est impossible (constats non masquables).
 * Preuve présente mais refusée = constat « preuve_refusee » avec son motif.
 * @param {any} b @param {any} preuve @param {string} nom @param {number} an @param {{ cle?: (n: any) => string, auj?: string }} [o] @returns {{ ligne: any, constats: any[] }}
 */
export function anneeDe(b, preuve, nom, an, { cle = rapprocheur().cle, auj } = {}) {
  const ok = [b.dotations, b.C ?? 0, b.G ?? 0, b.H].every(positif);
  const calcul = ok ? b.dotations - (b.C || 0) + (b.G || 0) : null;
  const ligne = { calcule: ok ? b.dotations : null, ardNe: ok ? b.C || 0 : null, ardImpute: ok ? b.G || 0 : null, ardStock: ok ? b.H : null, B: positif(b.B) ? b.B : null };
  const ks = preuve && preuve.parBien ? Object.keys(preuve.parBien).filter((x) => cle(x) === cle(nom)) : [];
  /** @type {any[]} */ const constats = [];
  if (ks.length > 1) { // nom complet et nomCourt du même bien dans la liasse : doublon, pas de vérification
    constats.push(constatDe('liasse_doublon', nom, an, `${nom} ${an} : la liasse cite ce bien ${ks.length} fois (${ks.join(', ')}) : montant non retenu`));
    return { ligne: { ...ligne, deduit: calcul, statut: calcul == null ? 'inconnu' : 'non_verifie', source: null, preuveRefusee: 'bien cité deux fois dans la liasse' }, constats };
  }
  const brut = ks.length ? preuve.parBien[ks[0]] : undefined, lu = montantEuros(brut);
  if (brut !== undefined && lu == null) constats.push(constatDe('montant_liasse_illisible', nom, an, `${nom} ${an} : montant de liasse refusé (${brut}) : négatif, illisible, trop grand ou à plus de 2 décimales`));
  const motif = preuve ? motifRefus(preuve, an, auj) : null;
  if (motif) constats.push(constatDe('preuve_refusee', nom, an, `${nom} ${an} : preuve de dépôt refusée : ${motif}`));
  if (lu != null && !motif) {
    const source = { fichier: preuve.fichier, page: preuve.page, depot: preuve.depot };
    if (calcul == null) constats.push(constatDe('calcul_impossible', nom, an, `${nom} ${an} : calcul impossible (dotations ou ARD illisibles ou négatifs), liasse seule : ${lu / 100} €`));
    const ecart = calcul != null && Math.abs(lu - calcul) >= 100;
    if (ecart) constats.push(constatDe('deduit_liasse_ecart', nom, an, `${nom} ${an} : déduit calculé ${calcul / 100} €, liasse déposée ${lu / 100} € (${preuve.fichier}, ${preuve.page})`, (calcul - lu) / 100));
    return { ligne: { ...ligne, deduit: lu, statut: ecart || calcul == null ? 'verifie_ecart' : 'verifie', source }, constats };
  }
  return { ligne: { ...ligne, deduit: calcul, statut: calcul == null ? 'inconnu' : 'non_verifie', source: null, ...(motif ? { preuveRefusee: motif } : {}) }, constats };
}

/** Année d'une date AAAA-MM-JJ ; null si inconnue. @param {any} d */
const anDe = (d) => { const v = vraieDate(d); return v ? Number(v.slice(0, 4)) : null; };

/** Ouverture d'un bien (cumul au 31/12/ouvAn, d'un bloc). Déduit et montant de la liasse refusés hors de [0 ; comptabilisé] ; vérifiée
 * seulement si la source est une liasse déposée valable de ouvAn dont le montant (source.deduitLiasse) est égal au déduit.
 * @param {any} o @param {number} ouvAn @param {string} nom @param {any[]} constats @param {string} [auj] @returns {any} */
function ouvertureDe(o, ouvAn, nom, constats, auj) {
  const au = `${ouvAn}-12-31`;
  if (!o) return { au, calcule: null, deduit: null, statut: 'inconnu', source: null, manque: `bien absent du cumul d'ouverture au 31/12/${ouvAn}` };
  const calcule = montantEuros(o.comptabilise), src = o.source || null;
  const borne = (/** @type {any} */ x, /** @type {string} */ quoi) => {
    const v = montantEuros(x);
    if (v != null && (calcule == null || v <= calcule)) return v;
    constats.push(constatDe('deduit_hors_bornes', nom, ouvAn, `${nom} : ${quoi} ${x} € refusé (hors de 0 à ${calcule == null ? '? (comptabilisé inconnu)' : calcule / 100} € comptabilisés)`));
    return null;
  };
  const d = o.deduit == null ? null : borne(o.deduit, 'déduit d\'ouverture');
  const base = { au, calcule, source: src, manque: o.manque || null };
  if (d == null) return { ...base, deduit: null, statut: 'inconnu' };
  const tentee = !!src && (src.depot != null || src.deduitLiasse != null);
  if (!tentee) return { ...base, deduit: d, statut: 'non_verifie' };
  const motif = motifRefus(src, ouvAn, auj) || (src.deduitLiasse == null ? 'montant de la liasse (deduitLiasse) absent' : null);
  const lu = motif ? null : borne(src.deduitLiasse, 'montant de la liasse');
  if (motif) constats.push(constatDe('preuve_refusee', nom, ouvAn, `${nom} : preuve du cumul d'ouverture refusée : ${motif}`));
  if (lu == null) return { ...base, deduit: d, statut: 'non_verifie', preuveRefusee: motif || 'montant de la liasse hors bornes' };
  if (lu === d) return { ...base, deduit: d, statut: 'verifie' };
  constats.push(constatDe('deduit_liasse_ecart', nom, ouvAn, `${nom} : cumul d'ouverture ${d / 100} €, liasse déposée ${lu / 100} € (${src.fichier}, ${src.page})`, (d - lu) / 100));
  return { ...base, deduit: lu, statut: 'verifie_ecart' };
}

/**
 * Suivi par bien jusqu'à l'année `an` incluse.
 * @param {{ an: number, registres: { an: number, biens: any[] }[], ouverture?: any, preuves?: Record<string, any>, debuts?: Record<string, string>, exclus?: string[], biens?: { nom: string, nomCourt?: string }[], auj?: string }} p
 *   ouverture = config/lmnp.json › cumulOuverture (euros, avec source) ; preuves = config/lmnp.json › preuvesDepot (par année) ;
 *   debuts = nom du bien → date de début d'amortissement ; exclus = biens hors art. 150 VB III (résidence étudiante, seniors, EHPAD) ;
 *   biens = config/lmnp.json › biens (nom, nomCourt) pour le rapprochement des noms ; auj = date du jour (tests).
 */
export function suiviDeduits({ an, registres, ouverture = null, preuves = {}, debuts = {}, exclus = [], biens = [], auj }) {
  /** @type {any[]} */ const constats = [];
  const { cle, ambigus, groupes } = rapprocheur(biens);
  for (const [court, noms] of groupes) constats.push(constatDe('bien_ambigu', court, an, `« ${court} » désigne ${noms.length} biens (${noms.join(', ')}) : aucun n'est vérifié tant que les noms ne sont pas distincts`));
  const ouvAn = anDe(ouverture && ouverture.au);
  if (ouverture && ouvAn == null && Object.keys(ouverture.parBien || {}).length) constats.push(constatDe('ouverture_ignoree', '', an, `cumul d'ouverture ignoré : date « au » illisible (${ouverture.au})`));
  const ouvBiens = (ouvAn && ouverture.parBien) || {};
  const regs = [...(registres || [])].filter((r) => r && entier(r.an) && Array.isArray(r.biens)).sort((a, b) => a.an - b.an);
  const noms = [...new Set([...Object.keys(ouvBiens), ...regs.flatMap((r) => r.biens.map((/** @type {any} */ b) => b.nom))].map(cle))];
  const parNom = (/** @type {Record<string, any>} */ o, /** @type {string} */ nom) => { const k = Object.keys(o || {}).find((x) => cle(x) === nom); return k === undefined ? undefined : o[k]; };
  regs.forEach((r, i) => { if (i > 0 && regs[i - 1].an === r.an && (i < 2 || regs[i - 2].an !== r.an)) constats.push(constatDe('registre_doublon', '', r.an, `plusieurs registres 39 C pour ${r.an} : biens cités dans plusieurs registres = incomplets`)); });
  for (const [y, p] of Object.entries(preuves || {})) { // montant de liasse rattaché à aucun bien suivi : constat léger
    for (const k of Object.keys((p && p.parBien) || {})) if (!noms.includes(cle(k))) constats.push(constatDe('liasse_bien_inconnu', k, Number(y), `liasse ${y} : montant pour « ${k} », rattaché à aucun bien suivi`));
  }
  const parBien = Object.fromEntries(noms.map((nom) => {
    const o = parNom(ouvBiens, nom), lignesDe = (/** @type {number} */ y) => regs.filter((r) => r.an === y).flatMap((r) => r.biens.filter((/** @type {any} */ x) => cle(x.nom) === nom));
    const enReg = regs.flatMap((r) => r.biens).find((b) => cle(b.nom) === nom && b.miseEnLocation); // date gardée au registre 39 C (L5)
    const debut = anDe(parNom(debuts, nom) || (o && o.debutAmortissement) || (enReg && enReg.miseEnLocation));
    // Registre ou liasse d'une année avant le début d'amortissement : donnée incohérente, le bien reste incomplet (constat non masquable)
    const avant = debut == null ? [] : [...new Set([...regs.filter((r) => r.an < debut && lignesDe(r.an).length).map((r) => r.an),
      ...Object.entries(preuves || {}).filter(([y, p]) => Number(y) < debut && Object.keys((p && p.parBien) || {}).some((k) => cle(k) === nom)).map(([y]) => Number(y))])].sort();
    if (avant.length) constats.push(constatDe('avant_debut', nom, avant[0], `${nom} : registre ou liasse pour ${avant.join(', ')}, avant le début d'amortissement (${debut}) : à vérifier`));
    const avantOuv = ouvAn != null && (debut == null ? !!o : debut <= ouvAn);
    if (o && !avantOuv) constats.push(constatDe('ouverture_ignoree', nom, /** @type {number} */ (ouvAn), `${nom} : cumul d'ouverture au 31/12/${ouvAn} ignoré (amortissement commencé en ${debut}, après)`));
    const ouv = avantOuv ? ouvertureDe(o, /** @type {number} */ (ouvAn), nom, constats, auj) : null;
    const premier = avantOuv ? /** @type {number} */ (ouvAn) + 1 : debut;
    /** @type {Record<string, any>} */ const parAn = {}; const manquantes = [], sansControle = [];
    let precH = avantOuv ? null : 0; // B de la première année d'un bien nouveau = 0 ; après l'ouverture, ARD par bien inconnu
    for (let y = premier ?? an + 1; y <= an; y++) {
      const ls = lignesDe(y), b = ls[0];
      if (ls.length > 1) { constats.push(constatDe('registre_doublon', nom, y, `${nom} ${y} : ${ls.length} lignes au registre 39 C (même registre ou registres en double) : année non retenue`)); parAn[y] = { statut: 'doublon' }; precH = null; continue; }
      if (!b) { parAn[y] = { statut: 'manquant' }; manquantes.push(y); precH = null; continue; }
      const { ligne, constats: cs } = anneeDe(b, preuves[String(y)], nom, y, { cle, auj });
      constats.push(...cs);
      if (precH == null || ligne.B == null) sansControle.push(y);
      else if (ligne.B !== precH) constats.push(constatDe('ard_chaine_rompue', nom, y, `${nom} ${y} : ARD au début (B) ${ligne.B / 100} € ≠ ARD restant fin ${y - 1} (H) ${precH / 100} €`, (ligne.B - precH) / 100));
      parAn[y] = ligne; precH = ligne.ardStock;
    }
    const lignes = [...(ouv ? [ouv] : []), ...Object.values(parAn)];
    const pasCommence = premier != null && premier > an, ambigu = ambigus.has(nom);
    const connu = premier != null && !pasCommence && !avant.length && lignes.length > 0 && lignes.every((l) => CONNUS.includes(l.statut));
    const cumul = connu ? lignes.reduce((s, l) => s + l.deduit, 0) : null;
    const cumulCalcule = connu && lignes.every((l) => entier(l.calcule)) ? lignes.reduce((s, l) => s + l.calcule, 0) : null; // amorti en comptabilité (≠ déduit)
    const statut = ambigu ? 'ambigu' : premier == null ? 'debut_inconnu' : pasCommence ? 'pas_commence' : !connu ? 'incomplet' : lignes.some((l) => l.statut === 'verifie_ecart') ? 'ecart'
      : lignes.every((l) => l.statut === 'verifie') ? 'verifie' : 'non_verifie';
    const vals = Object.values(parAn), der = vals[vals.length - 1]; // une année manquante après la dernière connue = ARD restant inconnu
    const ans = (/** @type {(l: any) => boolean} */ f) => Object.entries(parAn).filter(([, l]) => f(l)).map(([y, l]) => (l.preuveRefusee ? `${y} (${l.preuveRefusee})` : y));
    const raisons = [ambigu ? `nom « ${nom} » partagé par plusieurs biens : jamais vérifié tant qu'il n'est pas distinct` : '',
      avant.length ? `registre ou liasse avant le début d'amortissement (${debut}) : ${avant.join(', ')}` : '', ans((l) => l.statut === 'doublon').length ? `lignes en double au registre : ${ans((l) => l.statut === 'doublon').join(', ')}` : '', premier == null ? 'date de début d\'amortissement inconnue' : '',
      pasCommence ? `amortissement commencé en ${premier}, après ${an} : rien à suivre pour ${an}` : '', ouv && ouv.statut === 'inconnu' ? `cumul au 31/12/${ouvAn} inconnu pour ce bien` : '',
      ouv && ouv.statut === 'non_verifie' ? (ouv.preuveRefusee ? `cumul au 31/12/${ouvAn} non vérifié : preuve refusée (${ouv.preuveRefusee})` : `cumul au 31/12/${ouvAn} non vérifié (pas de liasse déposée citée)`) : '',
      ouv && ouv.statut === 'verifie' ? `cumul au 31/12/${ouvAn} vérifié par la seule liasse de ${ouvAn} (années d'avant non relues une à une)` : '',
      ouv && ouv.statut === 'verifie_ecart' ? `cumul au 31/12/${ouvAn} : écart avec la liasse déposée, à régler` : '', manquantes.length ? `années manquantes : ${manquantes.join(', ')}` : '',
      ans((l) => l.statut === 'inconnu').length ? `déduit inconnu : ${ans((l) => l.statut === 'inconnu').join(', ')}` : '',
      ans((l) => l.statut === 'non_verifie' && !l.preuveRefusee).length ? `non vérifié (pas de liasse déposée) : ${ans((l) => l.statut === 'non_verifie' && !l.preuveRefusee).join(', ')}` : '',
      ans((l) => l.statut === 'non_verifie' && l.preuveRefusee).length ? `non vérifié, preuve refusée : ${ans((l) => l.statut === 'non_verifie' && l.preuveRefusee).join(', ')}` : '',
      ans((l) => l.statut === 'verifie_ecart').length ? `écart liasse ≠ calcul ouvert (ou calcul impossible) : ${ans((l) => l.statut === 'verifie_ecart').join(', ')}` : '',
      sansControle.length ? `contrôle ARD (B = H de l'an passé) impossible : ${sansControle.join(', ')} (ARD de fin d'année précédente inconnu ou année manquante)` : ''].filter(Boolean);
    const travaux = 'maximum : les amortissements des travaux ajoutés au prix à la vente (1re phrase du 4° du II de l\'art. 150 VB) n\'en sont pas retirés, travaux encore inconnus';
    // Plus-value : minoration du prix d'acquisition = cumul déduit, chiffrée seulement si tout est vérifié sans écart ; ARD restant jamais compté.
    const exclu = !ambigu && exclus.some((x) => cle(x) === nom);
    const plusValue = exclu ? { minoration: 0, raison: 'bien hors art. 150 VB III (résidence étudiante, seniors ou soins) : pas de minoration' }
      : { minoration: statut === 'verifie' ? cumul : null, raison: [statut === 'verifie' ? 'cumul déduit vérifié sur liasses déposées' : '', ...raisons, travaux].filter(Boolean).join(' ; ') };
    return [nom, { debut, ouverture: ouv, parAn, manquantes, cumulCalcule, cumulDeduit: cumul, statut, ardRestant: der && der.statut !== 'manquant' ? der.ardStock ?? null : null, plusValue }];
  }));
  return { an, parBien, constats };
}

const TOL_BIEN = 200, TOL_39C = 0; // 2 € par bien : la plaquette arrondit chaque compte à l'euro (3 comptes par bien) ; état 39 C à l'euro, sans écart
/** Montant signé lisible (euros, 2 décimales au plus) → centimes ; sinon null. @param {any} x */
const signe = (x) => (typeof x === 'number' && x < 0 ? (montantEuros(-x) == null ? null : -(/** @type {number} */ (montantEuros(-x)))) : montantEuros(x));

/**
 * Historique 2019-2025 relevé dans les pièces reçues (config/lmnp.json › deduitsHistorique, 07/12/2026). Ne change aucun calcul du
 * suivi : il le complète (années d'avant l'ouverture au 31/12/2025) et le contrôle. Montants en euros dans la config → centimes ici.
 * Contrôles (un constat chacun, jamais masqué) : cumul N = cumul N-1 + dotation N (à 2 € près par bien), total des biens = cumul de la
 * liasse (à 2 € près par bien), chaîne 39 C (B = H de l'an passé, H = B + C − G), déduit d'un bien dans [0 ; dotation], somme des déduits
 * = dotations − C + G quand tous les biens sont connus, cumul 2025 du bien = comptabilisé de l'ouverture. Déduit null = non trouvé :
 * le cumul déduit du bien reste inconnu à partir de cette année (deduitConnuJusqua = dernière année d'une suite sans trou).
 * @param {any} h config deduitsHistorique @param {{ ouverture?: any, cle?: (n: any) => string }} [o]
 */
export function historiqueDeduits(h, { ouverture = null, cle = rapprocheur().cle } = {}) {
  /** @type {any[]} */ const constats = [];
  if (!h || typeof h !== 'object' || !h.biens) return { parBien: {}, liasse: {}, constats, releveLe: null };
  const liasse = /** @type {Record<string, any>} */ ({});
  for (const [y, l] of Object.entries(h.liasse || {})) {
    const v = { dotations: montantEuros(l.dotations), cumulFin: montantEuros(l.cumulFin), B: montantEuros(l.B), C: montantEuros(l.C), G: montantEuros(l.G), H: montantEuros(l.H), lu39C: l.lu39C !== false, origine: l.origine || null, source: l.source || null };
    liasse[y] = { ...v, statut: v.lu39C ? 'lu' : 'deduit', deduit: [v.dotations, v.C, v.G].every((x) => x != null) ? /** @type {number} */ (v.dotations) - /** @type {number} */ (v.C) + /** @type {number} */ (v.G) : null };
    if ([v.B, v.C, v.G, v.H].some((x) => x == null)) constats.push(constatDe('historique_illisible', '', Number(y), `liasse ${y} : état 39 C illisible`));
    else if (Math.abs(/** @type {number} */ (v.B) + /** @type {number} */ (v.C) - /** @type {number} */ (v.G) - /** @type {number} */ (v.H)) > TOL_39C) constats.push(constatDe('historique_39c_faux', '', Number(y), `état 39 C ${y} : B + C − G ≠ H`));
    const p = liasse[String(Number(y) - 1)];
    if (p && p.H != null && v.B != null && Math.abs(p.H - v.B) > TOL_39C) constats.push(constatDe('ard_chaine_rompue', '', Number(y), `état 39 C ${y} : B ${v.B / 100} € ≠ H ${Number(y) - 1} ${p.H / 100} €`, (v.B - p.H) / 100));
  }
  const parBien = /** @type {Record<string, any>} */ ({}), sommes = /** @type {Record<string, { cumul: number, n: number, deduits: number[], inconnus: number }>} */ ({});
  for (const [nomBrut, ans] of Object.entries(h.biens)) {
    const nom = cle(nomBrut), annees = /** @type {Record<string, any>} */ ({});
    let prec = /** @type {number | null} */ (null), precAn = 0, cumulDeduit = /** @type {number | null} */ (0), jusqua = /** @type {number | null} */ (null), trou = false;
    for (const y of Object.keys(ans || {}).filter((k) => /^\d{4}$/.test(k)).sort()) {
      const e = ans[y], an = Number(y), calcule = montantEuros(e.calcule), cumulFin = montantEuros(e.cumulFin);
      const deduit = e.deduit == null ? null : signe(e.deduit);
      if (calcule == null || cumulFin == null) constats.push(constatDe('historique_illisible', nom, an, `${nom} ${y} : dotation ou cumul illisible`));
      if (deduit != null && (deduit < 0 || (calcule != null && deduit > calcule))) constats.push(constatDe('deduit_hors_bornes', nom, an, `${nom} ${y} : déduit ${e.deduit} € hors de 0 à ${calcule == null ? '?' : calcule / 100} €`));
      const base = prec != null && precAn === an - 1 ? prec : prec == null && precAn === 0 ? 0 : null; // première année du bien : cumul de départ 0
      if (prec != null && precAn !== an - 1) constats.push(constatDe('historique_trou', nom, an, `${nom} : année ${an - 1} absente de l'historique`));
      if (base != null && calcule != null && cumulFin != null && Math.abs(base + calcule - cumulFin) > TOL_BIEN) constats.push(constatDe('historique_cumul_rompu', nom, an, `${nom} ${y} : cumul ${cumulFin / 100} € ≠ cumul ${an - 1} (${base / 100} €) + dotation (${calcule / 100} €)`, (base + calcule - cumulFin) / 100));
      const ok = deduit != null && deduit >= 0 && (calcule == null || deduit <= calcule);
      if (!ok) trou = true;
      if (!trou) { cumulDeduit = /** @type {number} */ (cumulDeduit) + /** @type {number} */ (deduit); jusqua = an; }
      annees[y] = { calcule, cumulFin, deduit: ok ? deduit : null, statut: !ok ? 'non_trouve' : h.liasse && h.liasse[y] && h.liasse[y].lu39C === false ? 'deduit' : 'prouve', source: e.source || null, preuve: e.preuveDeduit || null, manque: ok ? null : e.manque || 'déduit de ce bien non trouvé' };
      const s = (sommes[y] = sommes[y] || { cumul: 0, n: 0, deduits: [], inconnus: 0 });
      s.cumul += cumulFin ?? 0; s.n++; if (ok) s.deduits.push(/** @type {number} */ (deduit)); else s.inconnus++;
      prec = cumulFin; precAn = an;
    }
    const der = Object.keys(annees).pop(), comptabilise = der ? annees[der].cumulFin : null;
    const o = ouverture && ouverture.au === `${der}-12-31` && ouverture.parBien ? Object.entries(ouverture.parBien).find(([k]) => cle(k) === nom) : undefined;
    if (o && montantEuros(/** @type {any} */ (o[1]).comptabilise) !== comptabilise) constats.push(constatDe('historique_ouverture_ecart', nom, Number(der), `${nom} : cumul ${der} de l'historique (${comptabilise == null ? '?' : comptabilise / 100} €) ≠ comptabilisé du cumul d'ouverture (${/** @type {any} */ (o[1]).comptabilise} €)`));
    const fin = jusqua != null ? annees[String(jusqua)].cumulFin : null; // ARD du bien à la fin de la dernière année connue = cumul − déduit
    parBien[nom] = { annees, comptabilise, cumulDeduit: trou ? null : cumulDeduit, deduitConnuJusqua: jusqua, ardFinConnu: fin != null && cumulDeduit != null ? fin - cumulDeduit : null };
  }
  for (const [y, s] of Object.entries(sommes)) {
    const l = liasse[y]; if (!l) { constats.push(constatDe('historique_sans_liasse', '', Number(y), `historique ${y} : totaux de la liasse absents`)); continue; }
    if (l.cumulFin != null && Math.abs(s.cumul - l.cumulFin) > TOL_BIEN * s.n) constats.push(constatDe('historique_total_ecart', '', Number(y), `${y} : total des biens ${s.cumul / 100} € ≠ liasse ${l.cumulFin / 100} €`, (s.cumul - l.cumulFin) / 100));
    if (!s.inconnus && l.deduit != null && Math.abs(s.deduits.reduce((t, x) => t + x, 0) - l.deduit) > TOL_BIEN * s.n) constats.push(constatDe('historique_deduit_ecart', '', Number(y), `${y} : somme des déduits par bien ≠ dotations − C + G de la liasse (${l.deduit / 100} €)`));
  }
  return { parBien, liasse, constats, releveLe: h.releveLe || null };
}

/** Partage d'un total (centimes) au prorata de poids ≥ 0, au plus fort reste : la somme des parts = le total. @param {number} total @param {Record<string, number>} poids */
function partage(total, poids) {
  const cles = Object.keys(poids).filter((k) => poids[k] > 0), somme = cles.reduce((s, k) => s + poids[k], 0);
  /** @type {Record<string, number>} */ const parts = Object.fromEntries(Object.keys(poids).map((k) => [k, 0]));
  if (!somme || !total) return parts;
  const brut = cles.map((k) => ({ k, x: (total * poids[k]) / somme }));
  for (const b of brut) parts[b.k] = Math.floor(b.x);
  let reste = total - cles.reduce((s, k) => s + parts[k], 0);
  for (const b of [...brut].sort((u, v) => (v.x - Math.floor(v.x)) - (u.x - Math.floor(u.x)))) { if (reste <= 0) break; parts[b.k]++; reste--; }
  return parts;
}

/**
 * PROPOSITION (jamais appliquée sans décision de Franck) de répartition par bien du différé art. 39 C des années où l'état 39 C est global
 * (2021-2025) : différé né (C) au prorata des dotations de l'année ; différé imputé (G) au prorata du différé restant de chaque bien
 * (au prorata des dotations, un bien pourrait imputer plus qu'il n'a de côté). Départ : différé par bien à la fin de la dernière année
 * prouvée (ardFinConnu). Rien n'est écrit dans le suivi : c'est un calcul à montrer, à décider (deduitsHistorique.repartitionDecidee).
 * @param {any} hist résultat de historiqueDeduits
 */
export function propositionRepartition(hist) {
  if (!hist || !hist.parBien || !Object.keys(hist.parBien).length) return null;
  const biens = Object.entries(/** @type {Record<string, any>} */ (hist.parBien));
  const ans = [...new Set(biens.flatMap(([, b]) => Object.keys(b.annees).filter((y) => b.annees[y].statut === 'non_trouve')))].sort();
  if (!ans.length) return null;
  /** @type {Record<string, number>} */ const ard = Object.fromEntries(biens.map(([n, b]) => [n, b.ardFinConnu ?? 0]));
  /** @type {Record<string, any>} */ const annees = {};
  for (const y of ans) {
    const l = hist.liasse && hist.liasse[y];
    if (!l || l.C == null || l.G == null) return { statut: 'proposition', appliquee: false, impossible: `liasse ${y} : état 39 C absent ou illisible` };
    const dot = Object.fromEntries(biens.map(([n, b]) => [n, (b.annees[y] && b.annees[y].calcule) || 0]));
    const ne = partage(l.C, dot), impute = partage(l.G, { ...ard });
    annees[y] = Object.fromEntries(biens.filter(([n]) => dot[n] || ard[n]).map(([n]) => {
      ard[n] += ne[n] - impute[n];
      return [n, { calcule: dot[n], differeNe: ne[n], differeImpute: impute[n], deduit: dot[n] - ne[n] + impute[n], ardFin: ard[n] }];
    }));
  }
  const fin = ans[ans.length - 1], hFin = hist.liasse[fin] && hist.liasse[fin].H;
  return {
    statut: 'proposition', appliquee: false, aDeciderPar: `${PRENOM}`, annees, ardFin: { ...ard }, au: `${fin}-12-31`, hLiasse: hFin ?? null,
    ecartLiasse: hFin == null ? null : Object.values(ard).reduce((s, x) => s + x, 0) - hFin, // arrondis à l'euro des plaquettes (1 € fin 2020)
    methode: 'différé né (C) au prorata des dotations de chaque bien dans l’année ; différé imputé (G) au prorata du différé restant de chaque bien ; départ : différé par bien fin 2020 (prouvé)'
  };
}

/** Question « à décider par Franck » (etat_lmnp) tant que deduitsHistorique.repartitionDecidee est vide. @param {any} h config @param {any} hist @param {any} prop */
export function questionRepartition(h, hist, prop) {
  if (!h || h.repartitionDecidee || !prop || prop.impossible) return null;
  const ans = Object.keys(prop.annees), e = (/** @type {number} */ c) => `${(c / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
  return {
    cle: 'lmnp|repartition-differe-39c', a_decider_par: `${PRENOM}`, annees: ans,
    question: `Comment répartir entre les biens l'amortissement différé (art. 39 C) de ${ans[0]} à ${ans[ans.length - 1]} ?`,
    pourquoi: 'Le cabinet a tenu un seul état 39 C pour tous les biens ensemble : aucune pièce ne dit quel bien a différé ou imputé quoi. Sans cette répartition, le déduit par bien (qui baisse le prix d’achat en cas de vente, art. 150 VB III du CGI) reste inconnu.',
    proposition: { methode: prop.methode, deduitParAn: Object.fromEntries(ans.map((y) => [y, Object.fromEntries(Object.entries(prop.annees[y]).map(([n, x]) => [n, e(/** @type {any} */ (x).deduit)]))])), ecartLiasse: prop.ecartLiasse == null ? null : e(prop.ecartLiasse), ardFin: Object.fromEntries(Object.entries(prop.ardFin).map(([n, c]) => [n, e(c)])), au: prop.au, totalLiasse: prop.hLiasse == null ? null : e(prop.hLiasse) },
    consigne: `PROPOSITION seulement : ne rien appliquer sans la décision de ${PRENOM} ; sa réponse s’écrit dans config/lmnp.json › deduitsHistorique.repartitionDecidee (méthode, date, ses mots), puis noter_journal.`
  };
}

/** Questions de l'historique pour etat_lmnp (config réelle). */
export async function questionsHistorique() {
  const { LMNP } = await import('./_config.js');
  const L = /** @type {any} */ (LMNP), hist = historiqueDeduits(L.deduitsHistorique, { ouverture: L.cumulOuverture || null, cle: rapprocheur(Array.isArray(L.biens) ? L.biens : []).cle });
  const q = questionRepartition(L.deduitsHistorique, hist, propositionRepartition(hist));
  return q ? [q] : [];
}

/** Suivi lu avec la config (cumulOuverture, preuvesDepot, biens) ; historique = deduitsHistorique 2019-2025 contrôlé, sans effet sur le calcul. @param {number} an @param {{ an: number, biens: any[] }[]} registres */
export async function suiviAvecConfig(an, registres) {
  const { LMNP } = await import('./_config.js');
  const L = /** @type {any} */ (LMNP), biens = Array.isArray(L.biens) ? L.biens : [];
  const debuts = Object.fromEntries(biens.filter((b) => b.miseEnLocation).map((b) => [b.nom, b.miseEnLocation]));
  const preuves = Object.fromEntries(Object.entries(L.preuvesDepot || {}).filter(([k]) => /^\d{4}$/.test(k)));
  const suivi = suiviDeduits({ an, registres, ouverture: L.cumulOuverture || null, preuves, debuts, biens, exclus: biens.filter((b) => b.horsArt150VBIII === true).map((b) => b.nom) });
  const historique = historiqueDeduits(L.deduitsHistorique, { ouverture: L.cumulOuverture || null, cle: rapprocheur(biens).cle }), proposition = propositionRepartition(historique);
  return { ...suivi, historique: { ...historique, proposition, repartitionDecidee: (L.deduitsHistorique && L.deduitsHistorique.repartitionDecidee) || null } };
}
