// Calendrier des dates limites (05/12, faille A12) : chaque déclaration de Franck, du LMNP, de FCI et de Chelsy a sa date,
// calculée par la règle de la loi quand le calendrier fiscal n'est pas publié (alors marquée « à confirmer »).
// Ce qui est en retard ou à moins de 30 jours sort dans « Ma journée » et sur l'écran perso : c'est le rappel.

const JOUR = 86400000;
const iso = (d) => d.toISOString().slice(0, 10);

/** Dimanche de Pâques (calcul de Meeus), en UTC. @param {number} an */
function paques(an) {
  const a = an % 19, b = Math.floor(an / 100), c = an % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mois = Math.floor((h + l - 7 * m + 114) / 31), jour = ((h + l - 7 * m + 114) % 31) + 1;
  return Date.UTC(an, mois - 1, jour);
}

/** Jours fériés de France métropolitaine. @param {number} an */
export function feries(an) {
  const p = paques(an);
  return new Set([`${an}-01-01`, `${an}-05-01`, `${an}-05-08`, `${an}-07-14`, `${an}-08-15`, `${an}-11-01`, `${an}-11-11`, `${an}-12-25`,
    iso(new Date(p + JOUR)), iso(new Date(p + 39 * JOUR)), iso(new Date(p + 50 * JOUR))]);
}

/**
 * Date limite des liasses (2031, 2065, 2033) d'un exercice clos le 31/12 : 2e jour ouvré après le 1er mai de `an`, + 15 jours en ligne.
 * @param {number} an année du dépôt
 */
export function dateLiasse(an) {
  const f = feries(an);
  let t = Date.UTC(an, 4, 1), ouvres = 0;
  while (ouvres < 2) {
    t += JOUR;
    const d = new Date(t);
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6 && !f.has(iso(d))) ouvres++;
  }
  return iso(new Date(t + 15 * JOUR));
}

/**
 * Échéances datées, triées, avec leur état : en retard, proche (≤ `proche` jours), à venir ; faites à part.
 * Les points du foyer qui ont une échéance (config/perso.json › anneeAAAA.points[].echeance) sont repris.
 * @param {{ echeances: any[] }} cal
 * @param {string} aujourdhui AAAA-MM-JJ
 * @param {{ perso?: Record<string, any>, proche?: number }} [opts]
 */
export function echeances(cal, aujourdhui, { perso, proche = 30 } = {}) {
  const t = Date.parse(aujourdhui);
  const liste = (cal?.echeances || []).map((e) => ({ ...e, date: e.regle === 'liasse' ? dateLiasse(e.annee) : e.date }));
  for (const [k, y] of Object.entries(perso || {})) {
    if (!/^annee\d{4}$/.test(k)) continue;
    for (const p of y.points || []) if (p.echeance && !/^Réglé/.test(String(p.action || ''))) liste.push({ id: `perso-${p.id}`, quoi: `${p.titre} : ${p.action || ''}`.trim(), qui: [p.qui || 'Franck'], date: p.echeance, confirmee: true, source: `config/perso.json › ${k}`, fait: null });
  }
  const res = liste.filter((e) => e.date).map((e) => {
    const jours = Math.round((Date.parse(e.date) - t) / JOUR);
    const etat = e.fait ? 'faite' : jours < 0 ? 'en retard' : jours <= proche ? 'proche' : 'à venir';
    return { id: e.id, quoi: e.quoi, qui: e.qui || [], date: e.date, jours, etat, confirmee: Boolean(e.confirmee), source: e.source || null };
  }).sort((a, b) => a.date.localeCompare(b.date));
  const sansDate = liste.filter((e) => !e.date).map((e) => e.id);
  return { echeances: res, aRappeler: res.filter((e) => e.etat === 'en retard' || e.etat === 'proche'), sansDate };
}
