// L6 (07/12/2026) : suivi à part des amortissements LMNP, par bien et par année, en centimes. Trois montants distincts :
//   - calculé  = dotation de l'année (ce que la comptabilité amortit) ;
//   - déduit   = ce qui a vraiment réduit le résultat imposable = calculé − ARD né dans l'année (C) + ARD imputé (G) ;
//   - ARD      = amortissement réputé différé (art. 39 C du CGI) : né (C), imputé (G), stock restant (H, B de l'an prochain).
// « Réellement déduit » vérifié = lu dans une liasse DÉPOSÉE (fichier, page, vraie date de dépôt après la fin de l'année, montant
// du bien) ; sinon « non vérifié » (calcul de l'outil, dont la part par bien de C et G est un prorata). Liasse ≠ calcul = « vérifié,
// écart » : la liasse fait foi, l'écart reste ouvert (constat non masquable) et la minoration n'est pas chiffrée. Année absente =
// « manquant », jamais un chiffre inventé.
//
// Règle de la plus-value (vérifiée le 07/12/2026) : art. 150 VB III du CGI, créé par l'art. 84 de la loi n° 2025-127 du 14/02/2025
// (loi de finances 2025), pour les cessions à compter du 15/02/2025 ; rédaction en vigueur depuis le 21/02/2026, article modifié par
// la loi n° 2026-103 du 19/02/2026 (art. 47) : « Le prix d'acquisition est minoré du montant des amortissements admis en déduction
// en application [...] de l'article 39 C, à l'exception de ceux de ces amortissements constitutifs de dépenses prises en compte [...]
// en application de la première phrase du 4° du II » (travaux), et sauf biens en résidence étudiante, seniors, EHPAD (III, 1° à 3°).
// Source : https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000051202577 (lu le 07/12/2026). Conséquences : seul le cumul
// DÉDUIT minore le prix ; l'ARD pas encore imputé (stock H) ne le minore pas ; tant que les travaux ajoutés au prix à la vente ne
// sont pas connus, la minoration chiffrée est un maximum.

/** @param {any} x */ const entier = (x) => Number.isInteger(x);
/** Montant d'une liasse ou de la config, en euros → centimes : nombre ≥ 0 à 2 décimales au plus ; sinon null. @param {any} x */
export const montantEuros = (x) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 && Math.abs(x * 100 - Math.round(x * 100)) < 1e-6 ? Math.round(x * 100) : null);
/** Clé de rapprochement des noms de biens : « Montévrain (studio) » = « montevrain ». Seule fonction de rapprochement. @param {any} n */
export const cleBien = (n) => String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\([^)]*\)/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** Valeur d'un objet par nom de bien rapproché. @param {Record<string, any>|undefined} o @param {string} nom */
const parNom = (o, nom) => { const k = Object.keys(o || {}).find((x) => cleBien(x) === cleBien(nom)); return k === undefined ? undefined : /** @type {any} */ (o)[k]; };
/** Vraie date AAAA-MM-JJ (le 31/02 est refusé) ; null sinon. @param {any} d */
const vraieDate = (d) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(String(d || '')); if (!m) return null; const t = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return t.getUTCMonth() === +m[2] - 1 && t.getUTCDate() === +m[3] ? String(d) : null; };
/** Années citées dans le nom du fichier, hors date de rangement en tête (« AAAA-MM-JJ - … »). @param {string} f */
const anneesDuFichier = (f) => [...String(String(f).split('/').pop()).replace(/^\d{4}-\d\d-\d\d\s*-\s*/, '').matchAll(/(?<!\d)(19|20)\d\d(?!\d)/g)].map((m) => Number(m[0]));
/** Preuve de dépôt utilisable pour l'année `an` : fichier, page, vraie date de dépôt après le 31/12/an, aucune autre année dans le nom du fichier.
 * @param {any} p @param {number} an */
export const preuveValide = (p, an) => {
  if (!p || typeof p.fichier !== 'string' || !p.fichier.trim() || typeof p.page !== 'string' || !p.page.trim() || !entier(an)) return false;
  const d = vraieDate(p.depot);
  return !!d && d > `${an}-12-31` && anneesDuFichier(p.fichier).every((y) => y === an);
};
/** @param {string} code @param {string} nom @param {number} an @param {string} detail @param {number} [montant] */
const constatDe = (code, nom, an, detail, montant) => ({ code, bien: nom, periode: String(an), ...(montant !== undefined ? { montant } : {}), detail });
const CONNUS = ['verifie', 'verifie_ecart', 'non_verifie'];

/**
 * Une année d'un bien (ligne d'un registre 39 C gardé). Règle : déduit = calculé − C + G ; montants en centimes entiers, sinon inconnu.
 * Liasse déposée valable avec un montant lisible pour ce bien : le déduit retenu est celui de la liasse ; « verifie » si le calcul
 * de l'outil est à moins d'un euro, « verifie_ecart » sinon (constat non masquable) ; calcul impossible = « verifie » + constat.
 * @param {any} b @param {any} preuve @param {string} nom @param {number} an @returns {{ ligne: any, constats: any[] }}
 */
export function anneeDe(b, preuve, nom, an) {
  const ok = [b.dotations, b.C ?? 0, b.G ?? 0, b.H].every(entier);
  const calcul = ok ? b.dotations - (b.C || 0) + (b.G || 0) : null;
  const ligne = { calcule: ok ? b.dotations : null, ardNe: ok ? b.C || 0 : null, ardImpute: ok ? b.G || 0 : null, ardStock: ok ? b.H : null, B: entier(b.B) ? b.B : null };
  const brut = preuve && preuve.parBien ? parNom(preuve.parBien, nom) : undefined, lu = montantEuros(brut);
  /** @type {any[]} */ const constats = [];
  if (brut !== undefined && lu == null) constats.push(constatDe('montant_liasse_illisible', nom, an, `${nom} ${an} : montant de liasse refusé (${brut}) : négatif, illisible ou à plus de 2 décimales`));
  if (lu != null && preuveValide(preuve, an)) {
    const source = { fichier: preuve.fichier, page: preuve.page, depot: preuve.depot };
    if (calcul == null) constats.push(constatDe('calcul_impossible', nom, an, `${nom} ${an} : calcul impossible (dotations ou ARD illisibles), liasse seule : ${lu / 100} €`));
    const ecart = calcul != null && Math.abs(lu - calcul) >= 100;
    if (ecart) constats.push(constatDe('deduit_liasse_ecart', nom, an, `${nom} ${an} : déduit calculé ${calcul / 100} €, liasse déposée ${lu / 100} € (${preuve.fichier}, ${preuve.page})`, (calcul - lu) / 100));
    return { ligne: { ...ligne, deduit: lu, statut: ecart ? 'verifie_ecart' : 'verifie', source }, constats };
  }
  return { ligne: { ...ligne, deduit: calcul, statut: calcul == null ? 'inconnu' : 'non_verifie', source: null }, constats };
}

/** Année d'une date AAAA-MM-JJ ; null si inconnue. @param {any} d */
const anDe = (d) => { const v = vraieDate(d); return v ? Number(v.slice(0, 4)) : null; };

/** Ouverture d'un bien (cumul au 31/12/ouvAn, d'un bloc). Déduit refusé hors de [0 ; comptabilisé] ; vérifiée seulement si la source
 * est une liasse déposée valable dont le montant (source.deduitLiasse) est égal au déduit. @param {any} o @param {number} ouvAn @param {string} nom @param {any[]} constats */
function ouvertureDe(o, ouvAn, nom, constats) {
  const au = `${ouvAn}-12-31`;
  if (!o) return { au, calcule: null, deduit: null, statut: 'inconnu', source: null, manque: `bien absent du cumul d'ouverture au 31/12/${ouvAn}` };
  const calcule = montantEuros(o.comptabilise), src = o.source || null;
  let d = o.deduit == null ? null : montantEuros(o.deduit);
  if (o.deduit != null && (d == null || (calcule != null && d > calcule))) {
    constats.push(constatDe('deduit_hors_bornes', nom, ouvAn, `${nom} : déduit d'ouverture ${o.deduit} € refusé (hors de 0 à ${calcule == null ? '?' : calcule / 100} € comptabilisés)`));
    d = null;
  }
  const base = { au, calcule, source: src, manque: o.manque || null };
  if (d == null) return { ...base, deduit: null, statut: 'inconnu' };
  const lu = src ? montantEuros(src.deduitLiasse) : null;
  if (lu == null || !preuveValide(src, ouvAn)) return { ...base, deduit: d, statut: 'non_verifie' };
  if (lu === d) return { ...base, deduit: d, statut: 'verifie' };
  constats.push(constatDe('deduit_liasse_ecart', nom, ouvAn, `${nom} : cumul d'ouverture ${d / 100} €, liasse déposée ${lu / 100} € (${src.fichier}, ${src.page})`, (d - lu) / 100));
  return { ...base, deduit: lu, statut: 'verifie_ecart' };
}

/**
 * Suivi par bien jusqu'à l'année `an` incluse.
 * @param {{ an: number, registres: { an: number, biens: any[] }[], ouverture?: any, preuves?: Record<string, any>, debuts?: Record<string, string>, exclus?: string[] }} p
 *   ouverture = config/lmnp.json › cumulOuverture (euros, avec source) ; preuves = config/lmnp.json › preuvesDepot (par année) ;
 *   debuts = nom du bien → date de début d'amortissement ; exclus = biens hors art. 150 VB III (résidence étudiante, seniors, EHPAD).
 */
export function suiviDeduits({ an, registres, ouverture = null, preuves = {}, debuts = {}, exclus = [] }) {
  /** @type {any[]} */ const constats = [];
  const ouvAn = anDe(ouverture && ouverture.au);
  if (ouverture && ouvAn == null && Object.keys(ouverture.parBien || {}).length) constats.push(constatDe('ouverture_ignoree', '', an, `cumul d'ouverture ignoré : date « au » illisible (${ouverture.au})`));
  const ouvBiens = (ouvAn && ouverture.parBien) || {};
  const regs = [...(registres || [])].filter((r) => r && entier(r.an) && Array.isArray(r.biens)).sort((a, b) => a.an - b.an);
  /** @type {Map<string, string>} */ const noms = new Map(); // clé rapprochée → nom affiché (celui de l'ouverture d'abord)
  [...Object.keys(ouvBiens), ...regs.flatMap((r) => r.biens.map((b) => b.nom))].forEach((n) => { if (!noms.has(cleBien(n))) noms.set(cleBien(n), n); });
  const parBien = Object.fromEntries([...noms.values()].map((nom) => {
    const o = parNom(ouvBiens, nom), duBien = (/** @type {any} */ r) => r.biens.find((/** @type {any} */ x) => cleBien(x.nom) === cleBien(nom));
    const enReg = regs.map(duBien).find((b) => b && b.miseEnLocation); // date gardée au registre 39 C (L5)
    const debut = anDe(parNom(debuts, nom) || (o && o.debutAmortissement) || (enReg && enReg.miseEnLocation));
    const avantOuv = ouvAn != null && (debut == null ? !!o : debut <= ouvAn);
    if (o && !avantOuv) constats.push(constatDe('ouverture_ignoree', nom, /** @type {number} */ (ouvAn), `${nom} : cumul d'ouverture au 31/12/${ouvAn} ignoré (amortissement commencé en ${debut}, après)`));
    const ouv = avantOuv ? ouvertureDe(o, /** @type {number} */ (ouvAn), nom, constats) : null;
    const premier = avantOuv ? /** @type {number} */ (ouvAn) + 1 : debut;
    /** @type {Record<string, any>} */ const parAn = {}; const manquantes = [], sansControle = [];
    let precH = avantOuv ? null : 0; // B de la première année d'un bien nouveau = 0 ; après l'ouverture, ARD par bien inconnu
    for (let y = premier ?? an + 1; y <= an; y++) {
      const r = regs.find((x) => x.an === y), b = r && duBien(r);
      if (!b) { parAn[y] = { statut: 'manquant' }; manquantes.push(y); precH = null; continue; }
      const { ligne, constats: cs } = anneeDe(b, preuves[String(y)], nom, y);
      constats.push(...cs);
      if (precH == null || ligne.B == null) sansControle.push(y);
      else if (ligne.B !== precH) constats.push(constatDe('ard_chaine_rompue', nom, y, `${nom} ${y} : ARD au début (B) ${ligne.B / 100} € ≠ ARD restant fin ${y - 1} (H) ${precH / 100} €`, (ligne.B - precH) / 100));
      parAn[y] = ligne; precH = ligne.ardStock;
    }
    const lignes = [...(ouv ? [ouv] : []), ...Object.values(parAn)];
    const pasCommence = premier != null && premier > an;
    const connu = premier != null && !pasCommence && lignes.length > 0 && lignes.every((l) => CONNUS.includes(l.statut));
    const cumul = connu ? lignes.reduce((s, l) => s + l.deduit, 0) : null;
    const cumulCalcule = connu && lignes.every((l) => entier(l.calcule)) ? lignes.reduce((s, l) => s + l.calcule, 0) : null; // amorti en comptabilité (≠ déduit)
    const statut = premier == null ? 'debut_inconnu' : pasCommence ? 'pas_commence' : !connu ? 'incomplet' : lignes.some((l) => l.statut === 'verifie_ecart') ? 'ecart'
      : lignes.every((l) => l.statut === 'verifie') ? 'verifie' : 'non_verifie';
    const vals = Object.values(parAn), der = vals[vals.length - 1]; // une année manquante après la dernière connue = ARD restant inconnu
    const ans = (/** @type {string} */ s) => Object.entries(parAn).filter(([, l]) => l.statut === s).map(([y]) => y);
    const raisons = [premier == null ? 'date de début d\'amortissement inconnue' : '', pasCommence ? `amortissement commencé en ${premier}, après ${an} : rien à suivre pour ${an}` : '',
      ouv && ouv.statut === 'inconnu' ? `cumul au 31/12/${ouvAn} inconnu pour ce bien` : '', ouv && ouv.statut === 'non_verifie' ? `cumul au 31/12/${ouvAn} non vérifié (pas de liasse déposée au même montant)` : '',
      ouv && ouv.statut === 'verifie_ecart' ? `cumul au 31/12/${ouvAn} : écart avec la liasse déposée, à régler` : '', manquantes.length ? `années manquantes : ${manquantes.join(', ')}` : '',
      ans('inconnu').length ? `déduit inconnu : ${ans('inconnu').join(', ')}` : '', ans('non_verifie').length ? `non vérifié (pas de liasse déposée) : ${ans('non_verifie').join(', ')}` : '',
      ans('verifie_ecart').length ? `écart liasse ≠ calcul ouvert : ${ans('verifie_ecart').join(', ')}` : '',
      sansControle.length ? `contrôle ARD (B = H de l'an passé) impossible : ${sansControle.join(', ')} (ARD de fin d'année précédente inconnu ou année manquante)` : ''].filter(Boolean);
    const travaux = 'maximum : les amortissements des travaux ajoutés au prix à la vente (1re phrase du 4° du II de l\'art. 150 VB) n\'en sont pas retirés, travaux encore inconnus';
    // Plus-value : minoration du prix d'acquisition = cumul déduit, chiffrée seulement si tout est vérifié sans écart ; ARD restant jamais compté.
    const plusValue = exclus.some((x) => cleBien(x) === cleBien(nom)) ? { minoration: 0, raison: 'bien hors art. 150 VB III (résidence étudiante, seniors ou soins) : pas de minoration' }
      : { minoration: statut === 'verifie' ? cumul : null, raison: [statut === 'verifie' ? 'cumul déduit vérifié sur liasses déposées' : '', ...raisons, travaux].filter(Boolean).join(' ; ') };
    return [nom, { debut, ouverture: ouv, parAn, manquantes, cumulCalcule, cumulDeduit: cumul, statut, ardRestant: der && der.statut !== 'manquant' ? der.ardStock ?? null : null, plusValue }];
  }));
  return { an, parBien, constats };
}

/** Suivi lu avec la config (cumulOuverture, preuvesDepot, biens). @param {number} an @param {{ an: number, biens: any[] }[]} registres */
export async function suiviAvecConfig(an, registres) {
  const { LMNP } = await import('./_config.js');
  const L = /** @type {any} */ (LMNP), biens = Array.isArray(L.biens) ? L.biens : [];
  const debuts = Object.fromEntries(biens.filter((b) => b.miseEnLocation).map((b) => [b.nom, b.miseEnLocation]));
  const preuves = Object.fromEntries(Object.entries(L.preuvesDepot || {}).filter(([k]) => /^\d{4}$/.test(k)));
  return suiviDeduits({ an, registres, ouverture: L.cumulOuverture || null, preuves, debuts, exclus: biens.filter((b) => b.horsArt150VBIII === true).map((b) => b.nom) });
}
