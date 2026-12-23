// Montants relus sur impots.gouv après la saisie (06/12/2026, FC3 et P7) : contrôle de ce que l'écran envoie, et
// rangement sans rien écraser. Deux sources gardées côte à côte dans l'état « saisie:<decl>:<an> » :
//   { manuel: { cases, totaux, quand }, pdf: { cases, quand, pdf, nonTrouvees }, quand }
// La saisie manuelle de Franck passe toujours avant la lecture du PDF, case par case (clés normalisées : « 5GF » et
// « 2042 C PRO 5GF » sont la même case). Une lecture du PDF ne remplace jamais une saisie manuelle.
import { cle, aDesDeficits, estCaseDeficit } from './_declaration_controles.js';
import { lireMontantFr } from './_commun.js';
import { PRENOM } from './_config.js';

export const TAILLE_MAX = 50000; // octets du corps JSON accepté par op=saisie
const CLES_MAX = 300;
const court = (k) => cle(k).replace(/^2042CPRO/, ''); // « 2042 C PRO 5GF » et « 5GF » : même case
const err = (status, message) => Object.assign(new Error(message), { status });
const simple = (o) => o != null && typeof o === 'object' && !Array.isArray(o) && Object.getPrototypeOf(o) === Object.prototype;

/** Objet simple de nombres (ou de montants écrits avec un espace de milliers ou des décimales) ; vides retirés. Erreur 400 sinon. */
function nombres(o, nom) {
  if (o == null) return {};
  if (!simple(o)) throw err(400, `${nom} : objet simple attendu`);
  const e = Object.entries(o);
  if (e.length > CLES_MAX) throw err(400, `${nom} : plus de ${CLES_MAX} cases`);
  const out = {};
  for (const [k, v] of e) {
    if (typeof k !== 'string' || k.length > 60) throw err(400, `${nom} : clé trop longue`);
    if (v === '' || v == null) continue;
    if (typeof v !== 'number' && typeof v !== 'string') throw err(400, `${nom} : « ${k} » n'est pas un nombre`);
    const l = lireMontantFr(v);
    if (l.erreur || String(v).length > 30) throw err(400, `${nom} : « ${k} » illisible (${String(v).slice(0, 30)})`);
    out[k] = Number(l.n);
  }
  return out;
}

/** Corps de op=saisie (POST) vérifié : taille, formes, nombres. */
export function validerSaisie(corps, taille = JSON.stringify(corps || {}).length) {
  if (taille > TAILLE_MAX) throw err(413, `saisie trop grosse (${taille} octets, ${TAILLE_MAX} au plus)`);
  if (!simple(corps)) throw err(400, 'corps JSON attendu');
  return { cases: nombres(corps.cases, 'cases'), totaux: nombres(corps.totaux, 'totaux'), depuisPdf: corps.depuisPdf === true };
}

/** Ancienne forme à plat ({ cases, totaux, quand }) = saisie manuelle. */
const deuxSources = (s) => (!s || !s.quand ? {} : s.manuel || s.pdf ? s : { manuel: { cases: s.cases || {}, totaux: s.totaux || {}, quand: s.quand } });

/** Ajoute une saisie manuelle ou une lecture de PDF à ce qui est gardé, sans effacer l'autre source. */
export function fusionnerSaisie(gardee, ajout, quand = new Date().toISOString()) {
  const s = deuxSources(gardee);
  return ajout.pdf ? { ...s, pdf: { ...ajout, quand }, quand } : { ...s, manuel: { cases: ajout.cases || {}, totaux: ajout.totaux || {}, quand }, quand };
}

/** Ce qui vaut pour la comparaison : PDF, puis saisie manuelle par-dessus (même case écrite autrement comprise). */
export function saisieEffective(gardee) {
  const s = deuxSources(gardee);
  if (!s.manuel && !s.pdf) return null;
  const cases = new Map();
  for (const src of [s.pdf, s.manuel]) for (const [k, v] of Object.entries((src && src.cases) || {})) cases.set(court(k), [k, v]);
  const source = [s.manuel ? `recopié par ${PRENOM}` : null, s.pdf ? `PDF ${s.pdf.pdf}` : null].filter(Boolean).join(' + ');
  return { cases: Object.fromEntries([...cases.values()]), totaux: (s.manuel && s.manuel.totaux) || {}, quand: s.quand, source, nonTrouvees: (s.pdf && s.pdf.nonTrouvees) || [] };
}

/**
 * P7 : cases à comparer au registre. Saisie relue avec des déficits : elle remplace les cases 5GA à 5GJ de la déclaration
 * déposée (les autres cases déposées restent) ; sans déficits relus : la déclaration déposée ; rien des deux : null (« rien de relu »).
 * @param {Record<string, any>|null} deposees cases de config/perso.json › anneeAAAA.cases2042.cases @param {any} saisie saisieEffective
 */
export function casesPourDeficits(deposees, saisie) {
  if (saisie && aDesDeficits(saisie.cases)) {
    const relues = new Set(Object.keys(saisie.cases).map(court));
    const autres = Object.fromEntries(Object.entries(deposees || {}).filter(([k]) => !estCaseDeficit(k) && !relues.has(court(k))));
    return { declare: { ...autres, ...saisie.cases }, source: 'relu sur impots.gouv' };
  }
  if (deposees && Object.keys(deposees).length) return { declare: deposees, source: 'déclaration en vigueur, corrective comprise (config/perso.json)' };
  return null;
}
