// Lot forme-journaux-1 (action 77, 24/12/2026) : ce qu'il faut lire dans un journal rangé (LMNP, sociétés) et dans sa comparaison au FEC du
// cabinet pour pouvoir le valider. Une seule liste, config/forme-journaux.json : chaque champ rangé est une « donnée » (il ne décide rien
// seul) ou porte une exigence. Règle fermée : champ exigé absent, valeur hors de la liste, champ inconnu, journal pas dit à jour = bloque.
// Fonctions pures, sans lecture ni écriture ; ce qui sort ne porte jamais un montant, un nom, un compte ni un texte libre.
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
/** @type {any} */ export const LISTE = req('../../config/forme-journaux.json');
/** genres d'exigence : chaque champ exigé en porte un, et un seul */
export const GENRES = Object.freeze(['egale', 'plein', 'vide', 'liste', 'entier', 'booleen', 'absent', 'comme', 'attendu', 'nombre', 'valeurs', 'a_trancher']);
const OPTIONS = ['pourquoi', 'facultatif', 'si', 'sauf', 'permanent'], ATTENDUS = ['an', 'entite', 'cloture', 'calcul', 'comptes', 'arretes', 'ventes'];
const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const segments = (/** @type {string} */ c) => c.replace(/\[\]/g, '.[]').split('.').slice(1);
const parTexte = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);
const typeDe = (/** @type {any} */ v) => (v === null ? 'null' : Array.isArray(v) ? 'liste' : typeof v === 'object' ? 'objet' : typeof v === 'string' ? 'texte' : typeof v === 'number' ? 'nombre' : typeof v === 'boolean' ? 'booléen' : 'autre');
/** clé dite telle quelle seulement si elle a la forme d'un nom de champ ; sinon « ? » : une clé peut être un nom de tiers */
export const CLE = '^[a-z][a-z0-9_]{0,39}$';
const cleDite = (/** @type {string} */ k) => (new RegExp(CLE).test(k) ? k : '?');
/** valeur que la liste ne connaît pas : dite seulement si elle a la forme d'un code du programme (« mot-mot ») */
const codeDit = (/** @type {any} */ v) => (v === null ? 'null' : typeof v === 'string' && /^[a-z0-9]+(-[a-z0-9]+)+$/.test(v) && v.length < 60 ? `hors liste (${v})` : 'hors liste');

/** tous les champs d'une valeur rangée : champ → { types, nombre, brutes }, clés des dictionnaires écrites « * » @param {any} valeur @param {any} f forme */
function relever(valeur, f) {
  const connus = new Set([...f.donnees, ...Object.keys(f.exigences)]), dictionnaires = new Set(f.dictionnaires), m = /** @type {Map<string, any>} */ (new Map());
  const voir = (/** @type {any} */ v, /** @type {string} */ champ) => {
    if (champ) { const x = m.get(champ) || { types: new Set(), nombre: 0, brutes: [], connu: connus.has(champ) }; x.types.add(typeDe(v)); x.nombre++; if (f.exigences[champ] && f.exigences[champ].valeurs) x.brutes.push(v); m.set(champ, x); }
    if (Array.isArray(v)) for (const y of v) voir(y, `${champ}[]`);
    else if (objet(v)) for (const k of Object.keys(v)) { const c = `${champ}.${dictionnaires.has(champ) ? '*' : k}`; voir(v[k], dictionnaires.has(champ) || (!/[.[]/.test(k) && connus.has(c)) ? c : `${champ}.${cleDite(k)}`); }
  };
  voir(valeur, '');
  return m;
}

/** chaque endroit où le champ est, ou devrait être : { present, valeur } ; une liste vide n'en donne aucun @param {any} valeur @param {string} champ */
function endroits(valeur, champ) {
  let ici = [{ present: true, valeur }];
  for (const s of segments(champ)) {
    ici = ici.flatMap((x) => {
      if (!x.present) return [x];
      if (s === '[]') return Array.isArray(x.valeur) ? x.valeur.map((/** @type {any} */ v) => ({ present: true, valeur: v })) : [{ present: false, valeur: undefined }];
      if (s === '*') return objet(x.valeur) ? Object.values(x.valeur).map((v) => ({ present: true, valeur: v })) : [{ present: false, valeur: undefined }];
      return objet(x.valeur) && Object.hasOwn(x.valeur, s) ? [{ present: true, valeur: x.valeur[s] }] : [{ present: false, valeur: undefined }];
    });
  }
  return ici;
}
const seul = (/** @type {any} */ valeur, /** @type {string} */ champ) => { const l = endroits(valeur, champ); return l.length === 1 && l[0].present ? l[0].valeur : undefined; };

/** exigence en mots @param {any} r */
export function dire(r) {
  const g = GENRES.find((x) => Object.hasOwn(r, x));
  const base = g === 'egale' ? `vaut ${r.egale}` : g === 'plein' ? 'rempli' : g === 'vide' ? 'vide' : g === 'liste' ? 'une liste' : g === 'entier' ? 'un nombre entier' : g === 'booleen' ? 'vrai ou faux' : g === 'absent' ? 'absent' : g === 'comme' ? `égal à ${r.comme}`
    : g === 'attendu' ? `celui attendu (${r.attendu})` : g === 'nombre' ? `autant d'éléments que de ${r.nombre} suivis` : g === 'a_trancher' ? 'à trancher : bloque dès qu\'il est rempli' : `parmi : ${Object.entries(r.valeurs).filter(([, x]) => x === 'N').map(([k]) => k).join(', ') || 'aucune valeur admise'}`;
  return `${base}${r.facultatif ? ', s\'il est présent' : ''}${r.si ? `, si l'entité a « ${r.si} »` : ''}${r.sauf ? `, sauf si ${r.sauf.champ} vaut ${r.sauf.egale}` : ''}`;
}

/** ce qui empêche, à cet endroit, ou null ; jamais un montant ni un texte libre @param {any} r @param {any} v @param {any} racine @param {any} attendu */
function refus(r, v, racine, attendu) {
  const taille = Array.isArray(v) ? v.length : objet(v) ? Object.keys(v).length : null;
  if (Object.hasOwn(r, 'egale')) return v === r.egale ? null : typeof v === 'boolean' || v === null ? String(v) : 'différent';
  if (r.plein) return (taille !== null ? taille > 0 : typeof v === 'string' ? v !== '' : typeof v === 'number' && v > 0) ? null : v === null ? 'null' : 'vide';
  if (r.vide) return taille === 0 && Array.isArray(v) ? null : Array.isArray(v) ? 'pas vide' : typeDe(v);
  if (r.liste) return Array.isArray(v) ? null : typeDe(v);
  if (r.entier) return Number.isSafeInteger(v) && v >= 0 ? null : typeDe(v);
  if (r.booleen) return typeof v === 'boolean' ? null : typeDe(v);
  if (r.absent) return 'présent';
  if (r.comme) { const x = seul(racine, r.comme); return Number.isSafeInteger(v) && v === x ? null : x === undefined ? 'champ comparé absent' : 'différent'; }
  if (r.attendu) { const x = attendu[r.attendu]; return x === undefined || x === null || x === '' ? 'attendu non fourni' : v === x ? null : 'différent'; }
  if (r.nombre) { const x = attendu[r.nombre]; return !Number.isSafeInteger(x) || x < 1 ? 'attendu non fourni' : Array.isArray(v) && v.length === x ? null : 'nombre différent'; }
  if (r.valeurs) { const k = v === null ? 'null' : typeof v === 'string' ? v : null; return k !== null && Object.hasOwn(r.valeurs, k) ? (r.valeurs[k] === 'N' ? null : k) : codeDit(v); }
  return r.a_trancher && v === null ? null : 'à trancher';
}

/** la liste est bien formée : raisons, vide si oui @param {any} liste @returns {string[]} */
export function controlerListe(liste) {
  /** @type {string[]} */ const e = [];
  if (!objet(liste) || typeof liste.version !== 'string' || !objet(liste.journaux) || !Object.keys(liste.journaux).length) return ['liste sans version ou sans forme'];
  for (const [nom, f] of Object.entries(/** @type {Record<string, any>} */ (liste.journaux))) {
    const ko = (/** @type {string} */ t) => e.push(`${nom} : ${t}`);
    if (!objet(f) || !Array.isArray(f.dictionnaires) || !Array.isArray(f.donnees) || !objet(f.exigences)) { ko('dictionnaires, donnees et exigences demandés'); continue; }
    const champs = [...f.donnees, ...Object.keys(f.exigences)], tous = new Set(champs), simple = (/** @type {any} */ c) => typeof c === 'string' && tous.has(c) && !/\[\]|\*/.test(c);
    if (tous.size !== champs.length) ko(`champ écrit deux fois : ${champs.filter((c, i) => champs.indexOf(c) !== i).join(', ')}`);
    for (const c of champs) if (typeof c !== 'string' || !/^(\.[^.[\]]+(\[\])*)+$/.test(c)) ko(`champ illisible : ${c}`);
    for (const c of f.dictionnaires) if (!tous.has(c)) ko(`dictionnaire inconnu : ${c}`);
    for (const [c, r] of Object.entries(/** @type {Record<string, any>} */ (f.exigences))) {
      const cles = objet(r) ? Object.keys(r) : [], genres = cles.filter((k) => GENRES.includes(k));
      if (genres.length !== 1 || cles.some((k) => !GENRES.includes(k) && !OPTIONS.includes(k))) { ko(`${c} : une exigence connue, et une seule`); continue; }
      const g = genres[0];
      if (!['egale', 'comme', 'attendu', 'nombre', 'valeurs'].includes(g) && r[g] !== true) ko(`${c} : ${g} vaut true`);
      if (g === 'egale' && r.egale !== null && !['boolean', 'number'].includes(typeof r.egale)) ko(`${c} : valeur exigée illisible`);
      if (g === 'valeurs' && (!objet(r.valeurs) || !Object.keys(r.valeurs).length || Object.values(r.valeurs).some((x) => x !== 'B' && x !== 'N'))) ko(`${c} : chaque valeur est B ou N`);
      if (g === 'comme' && !simple(r.comme)) ko(`${c} : champ comparé inconnu ou dans une liste`);
      if ((g === 'attendu' || g === 'nombre') && !ATTENDUS.includes(r[g])) ko(`${c} : attendu inconnu`);
      if (r.si !== undefined && !ATTENDUS.includes(r.si)) ko(`${c} : réglage inconnu`);
      if (r.permanent !== undefined && r.permanent !== true && !(Array.isArray(r.permanent) && r.permanent.length && g === 'valeurs' && r.permanent.every((/** @type {any} */ x) => r.valeurs[x] === 'B'))) ko(`${c} : blocage permanent illisible`);
      if (r.sauf !== undefined && !(objet(r.sauf) && simple(r.sauf.champ) && Object.hasOwn(r.sauf, 'egale'))) ko(`${c} : exception illisible`);
    }
    if (f.arret !== undefined && !(objet(f.arret) && simple(f.arret.champ) && Array.isArray(f.arret.valeurs) && f.arret.valeurs.length && Array.isArray(f.arret.juges) && f.arret.juges.includes(f.arret.champ) && f.arret.juges.every((/** @type {any} */ c) => Object.hasOwn(f.exigences, c)))) ko('arrêt illisible');
  }
  return e;
}

/** liste contrôlée et forme demandée ; lève si l'une est mauvaise : jamais une liste réduite @param {string} nom @param {any} liste @returns {any} */
function formeSure(nom, liste) {
  const e = controlerListe(liste);
  if (e.length) throw new Error(`config/forme-journaux.json : ${e.join(' ; ')}`);
  if (!Object.hasOwn(liste.journaux, nom)) throw new Error('forme inconnue');
  return liste.journaux[nom];
}

/** champs rangés dans une valeur : types, nombre, valeurs dites seulement pour un champ à valeurs fermées
 * @param {any} valeur @param {string} nom forme @param {any} [liste] @returns {{ champ: string, types: string[], nombre: number, connu: boolean, valeurs?: Record<string, number> }[]} */
export function formeDe(valeur, nom, liste = LISTE) {
  const f = formeSure(nom, liste);
  return [...relever(valeur, f)].map(([champ, x]) => {
    const r = f.exigences[champ], /** @type {Record<string, number>} */ valeurs = Object.create(null);
    for (const v of x.brutes) { const k = Object.hasOwn(r.valeurs, String(v)) ? String(v) : codeDit(v); valeurs[k] = (valeurs[k] || 0) + 1; }
    return { champ, types: [...x.types].sort(parTexte), nombre: x.nombre, connu: x.connu, ...(r && r.valeurs ? { valeurs: { ...valeurs } } : {}) };
  }).sort((a, b) => parTexte(a.champ, b.champ));
}

/** ce qu'on attend d'un journal d'après les réglages ; « calcul » (comparaison LMNP) et « a_jour » restent à dire par l'appelant
 * @param {string} entite « LMNP » ou société @param {number} an @param {any} reglages config/journal-entites.json */
export function attenduDe(entite, an, reglages) {
  const E = String(entite || '').toUpperCase(), c = E === 'LMNP' ? reglages && reglages.lmnp : reglages && objet(reglages.entites) && Object.hasOwn(reglages.entites, E) ? reglages.entites[E] : null;
  return { an, entite: E, cloture: `${an}-12-31`, comptes: c && objet(c.comptes) ? Object.keys(c.comptes).length : null, arretes: !!c && c.arretes === true, ventes: !!c && !!c.ventes };
}

/**
 * Le journal rangé (ou sa comparaison) peut-il être validé ? Jamais une exception pour une valeur rangée ; une liste mal formée lève.
 * @param {any} valeur @param {string} nom « lmnp », « fec-lmnp » ou « societe »
 * @param {any} attendu attenduDe() + { calcul } pour « fec-lmnp » + { a_jour: true } quand l'appelant a vérifié jeux et versions
 * @param {any} [liste] @returns {{ valide: boolean, bloquants: { champ: string, exige: string, vu: string, nombre: number, permanent?: true }[], inconnus: string[] }}
 */
export function jugerForme(valeur, nom, attendu, liste = LISTE) {
  const f = formeSure(nom, liste), a = objet(attendu) ? attendu : {}, /** @type {Map<string, any>} */ m = new Map();
  const noter = (/** @type {string} */ champ, /** @type {any} */ r, /** @type {string} */ exige, /** @type {string} */ vu) => { const k = `${champ}|${vu}`, x = m.get(k); if (x) x.nombre++; else m.set(k, { champ, exige, vu, nombre: 1, ...(r && (r.permanent === true || (Array.isArray(r.permanent) && r.permanent.includes(vu))) ? { permanent: true } : {}) }); };
  if (a.a_jour !== true) noter('à jour', null, 'mêmes jeux et mêmes versions du code', a.a_jour === false ? 'périmé' : 'attendu non fourni');
  if (!objet(valeur)) { noter('journal', null, 'rangé et lisible', valeur === null || valeur === undefined ? 'absent' : 'illisible'); return { valide: false, bloquants: [...m.values()], inconnus: [] }; }
  const arrete = !!f.arret && f.arret.valeurs.includes(seul(valeur, f.arret.champ));
  for (const [champ, r] of Object.entries(/** @type {Record<string, any>} */ (f.exigences))) {
    if (arrete && !f.arret.juges.includes(champ)) continue;
    if (r.sauf && seul(valeur, r.sauf.champ) === r.sauf.egale) continue;
    if (r.si && typeof a[r.si] !== 'boolean') { noter(champ, r, dire(r), 'attendu non fourni'); continue; }
    for (const x of endroits(valeur, champ)) {
      const permis = r.facultatif || r.absent || (r.si && !a[r.si]), vu = x.present ? refus(r, x.valeur, valeur, a) : permis ? null : 'absent';
      if (vu !== null) noter(champ, r, dire(r), vu);
    }
  }
  const inconnus = [...relever(valeur, f)].filter(([, x]) => !x.connu).map(([c]) => c).sort(parTexte);
  return { valide: !m.size && !inconnus.length, bloquants: [...m.values()].sort((x, y) => parTexte(x.champ, y.champ) || parTexte(x.vu, y.vu)), inconnus };
}
