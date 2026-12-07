// L6 (07/12/2026) : suivi à part des amortissements LMNP, par bien et par année, en centimes. Trois montants distincts :
//   - calculé  = dotation de l'année (ce que la comptabilité amortit) ;
//   - déduit   = ce qui a vraiment réduit le résultat imposable = calculé − ARD né dans l'année (C) + ARD imputé (G) ;
//   - ARD      = amortissement réputé différé (art. 39 C du CGI) : né (C), imputé (G), stock restant (H, B de l'an prochain).
// « Réellement déduit » vérifié = lu dans une liasse DÉPOSÉE (fichier, page, date de dépôt, montant par bien) ; sinon « non vérifié »
// (calcul de l'outil, dont la part par bien de C et G est un prorata). Année absente = « manquant », jamais un chiffre inventé.
//
// Règle de la plus-value (vérifiée le 07/12/2026) : art. 150 VB III du CGI, créé par l'art. 84 de la loi n° 2025-127 du 14/02/2025
// (loi de finances 2025), en vigueur pour les cessions à compter du 15/02/2025, rédaction actuelle (version du 21/02/2026) :
// « Le prix d'acquisition est minoré du montant des amortissements admis en déduction en application [...] de l'article 39 C »,
// sauf ceux des dépenses de travaux déjà retenues au 4° du II, et sauf biens en résidence étudiante, seniors, EHPAD (III, 1° à 3°).
// Source : https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000051202577 (lu le 07/12/2026). Conséquence : seul le cumul
// DÉDUIT minore le prix ; l'ARD pas encore imputé (stock H) n'est pas « admis en déduction » et ne le minore pas.

/** @param {any} x */ const entier = (x) => Number.isInteger(x);
/** Euros (liasse) → centimes ; null si illisible. @param {any} x */
const cts = (x) => (typeof x === 'number' && Number.isFinite(x) ? Math.round(x * 100) : null);
/** Preuve de dépôt utilisable : fichier, page, date de dépôt AAAA-MM-JJ. @param {any} p */
export const preuveValide = (p) => !!p && typeof p.fichier === 'string' && !!p.fichier.trim() && typeof p.page === 'string' && !!p.page.trim() && /^\d{4}-\d\d-\d\d$/.test(String(p.depot || ''));

/**
 * Une année d'un bien (ligne d'un registre 39 C gardé). Règle : déduit = calculé − C + G ; montants en centimes entiers, sinon inconnu.
 * Preuve de l'année (liasse déposée) avec un montant pour ce bien : le déduit retenu est celui de la liasse (statut « verifie ») ;
 * le calcul de l'outil qui s'en écarte d'un euro ou plus = constat. @param {any} b @param {any} preuve @param {string} nom @param {number} an
 */
export function anneeDe(b, preuve, nom, an) {
  const ok = [b.dotations, b.C ?? 0, b.G ?? 0, b.H].every(entier);
  const calcul = ok ? b.dotations - (b.C || 0) + (b.G || 0) : null;
  const ligne = { calcule: ok ? b.dotations : null, ardNe: ok ? b.C || 0 : null, ardImpute: ok ? b.G || 0 : null, ardStock: ok ? b.H : null, B: entier(b.B) ? b.B : null };
  const lu = preuveValide(preuve) && preuve.parBien ? cts(preuve.parBien[nom]) : null;
  if (lu != null) {
    const constat = calcul != null && Math.abs(lu - calcul) >= 100 ? { code: 'deduit_liasse_ecart', bien: nom, periode: String(an), montant: (calcul - lu) / 100, detail: `${nom} ${an} : déduit calculé ${calcul / 100} €, liasse déposée ${lu / 100} € (${preuve.fichier}, ${preuve.page})` } : null;
    return { ligne: { ...ligne, deduit: lu, statut: 'verifie', source: { fichier: preuve.fichier, page: preuve.page, depot: preuve.depot } }, constat };
  }
  return { ligne: { ...ligne, deduit: calcul, statut: calcul == null ? 'inconnu' : 'non_verifie', source: null }, constat: null };
}

/** Année de début d'amortissement d'un bien (AAAA-MM-JJ) ; null si inconnue. @param {any} d */
const anDe = (d) => { const m = /^(\d{4})-\d\d-\d\d$/.exec(String(d || '')); return m ? Number(m[1]) : null; };

/**
 * Suivi par bien jusqu'à l'année `an` incluse.
 * @param {{ an: number, registres: { an: number, biens: any[] }[], ouverture?: any, preuves?: Record<string, any>, debuts?: Record<string, string>, exclus?: string[] }} p
 *   ouverture = config/lmnp.json › cumulOuverture (euros, avec source) ; preuves = config/lmnp.json › preuvesDepot (par année) ;
 *   debuts = nom du bien → date de début d'amortissement ; exclus = biens hors art. 150 VB III (résidence étudiante, seniors, EHPAD).
 */
export function suiviDeduits({ an, registres, ouverture = null, preuves = {}, debuts = {}, exclus = [] }) {
  const ouvAn = anDe(ouverture && ouverture.au);
  const ouvBiens = (ouvAn && ouverture.parBien) || {};
  const regs = [...(registres || [])].filter((r) => r && entier(r.an) && Array.isArray(r.biens)).sort((a, b) => a.an - b.an);
  const noms = [...new Set([...Object.keys(ouvBiens), ...regs.flatMap((r) => r.biens.map((b) => b.nom))])];
  /** @type {any[]} */ const constats = [];
  const parBien = Object.fromEntries(noms.map((nom) => {
    const o = ouvBiens[nom];
    const enReg = regs.flatMap((r) => r.biens).find((b) => b.nom === nom && b.miseEnLocation); // date gardée au registre 39 C (L5)
    const debut = anDe(debuts[nom] || (o && o.debutAmortissement) || (enReg && enReg.miseEnLocation));
    // Ouverture : couvre les années jusqu'au 31/12 de ouvAn, d'un bloc ; vérifiée seulement si sa source porte une date de dépôt.
    const avantOuv = ouvAn != null && (debut == null ? !!o : debut <= ouvAn);
    const ouv = !avantOuv ? null : (() => {
      const d = o ? cts(o.deduit) : null, src = o && o.source;
      return { au: `${ouvAn}-12-31`, calcule: o ? cts(o.comptabilise) : null, deduit: d, statut: d == null ? 'inconnu' : preuveValide(src) ? 'verifie' : 'non_verifie', source: src || null, manque: (o && o.manque) || (o ? null : `bien absent du cumul d'ouverture au 31/12/${ouvAn}`) };
    })();
    const premier = avantOuv ? ouvAn + 1 : debut;
    /** @type {Record<string, any>} */ const parAn = {}; const manquantes = [];
    let precH = avantOuv ? null : 0; // B de la première année d'un bien nouveau = 0
    for (let y = premier ?? an + 1; y <= an; y++) {
      const r = regs.find((x) => x.an === y), b = r && r.biens.find((x) => x.nom === nom);
      if (!b) { parAn[y] = { statut: 'manquant' }; manquantes.push(y); precH = null; continue; }
      const { ligne, constat } = anneeDe(b, preuves[String(y)], nom, y);
      if (constat) constats.push(constat);
      if (precH != null && ligne.B != null && ligne.B !== precH) constats.push({ code: 'ard_chaine_rompue', bien: nom, periode: String(y), montant: (ligne.B - precH) / 100, detail: `${nom} ${y} : ARD au début (B) ${ligne.B / 100} € ≠ ARD restant fin ${y - 1} (H) ${precH / 100} €` });
      parAn[y] = ligne; precH = ligne.ardStock;
    }
    const lignes = [...(ouv ? [ouv] : []), ...Object.values(parAn)];
    const connu = premier != null && lignes.length > 0 && lignes.every((l) => l.statut === 'verifie' || l.statut === 'non_verifie');
    const cumul = connu ? lignes.reduce((s, l) => s + l.deduit, 0) : null;
    const cumulCalcule = premier != null && lignes.length && lignes.every((l) => entier(l.calcule)) ? lignes.reduce((s, l) => s + l.calcule, 0) : null; // amorti en comptabilité (≠ déduit)
    const statut = premier == null ? 'debut_inconnu' : !connu ? 'incomplet' : lignes.every((l) => l.statut === 'verifie') ? 'verifie' : 'non_verifie';
    const dernier = Object.values(parAn).reverse().find((l) => l.statut !== 'manquant');
    const ans = (/** @type {string} */ s) => Object.entries(parAn).filter(([, l]) => l.statut === s).map(([y]) => y);
    const raisons = [premier == null ? 'date de début d\'amortissement inconnue' : '', ouv && ouv.statut === 'inconnu' ? `cumul au 31/12/${ouvAn} inconnu pour ce bien` : '',
      ouv && ouv.statut === 'non_verifie' ? `cumul au 31/12/${ouvAn} non vérifié (pas de liasse déposée citée)` : '', manquantes.length ? `années manquantes : ${manquantes.join(', ')}` : '',
      ans('inconnu').length ? `déduit inconnu : ${ans('inconnu').join(', ')}` : '', ans('non_verifie').length ? `non vérifié (pas de liasse déposée) : ${ans('non_verifie').join(', ')}` : ''].filter(Boolean);
    // Plus-value : minoration du prix d'acquisition = cumul déduit, chiffrée seulement si tout est vérifié ; ARD restant jamais compté.
    const plusValue = exclus.includes(nom) ? { minoration: 0, raison: 'bien hors art. 150 VB III (résidence étudiante, seniors ou soins) : pas de minoration' }
      : { minoration: statut === 'verifie' ? cumul : null, raison: statut === 'verifie' ? 'cumul déduit vérifié sur liasses déposées' : raisons.join(' ; ') };
    return [nom, { debut, ouverture: ouv, parAn, manquantes, cumulCalcule, cumulDeduit: cumul, statut, ardRestant: dernier ? dernier.ardStock ?? null : null, plusValue }];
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
