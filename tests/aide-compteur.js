// Lot A51d (action 51, 23/12/2026) : compteur gelé. Lit la copie de la mesure de nuit (docs/tableau-nuit.json, métriques 12 et 13 de
// compta/preuves/tableau-nuit.js) et la compare à celle du point de départ commun avec origin/main. Aucun deuxième compteur : les nombres
// sont ceux de la nuit. Limites : la baisse est vue quand la copie qui la porte entre au dépôt ; une ligne reliée perdue et une autre
// gagnée se compensent. L'année est écrite par la mesure de nuit, jamais déduite. Aucun réseau. Une phrase est reconnue en entier ou refusée : un nombre non lu ne vaut jamais 0.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

export const COPIE = 'docs/tableau-nuit.json', CONFIG_TABLEAU = 'config/tableau-pro.json';
const RAISON_MIN = 20;
// Phrase changée dans tableau-nuit.js : ajouter la forme nouvelle et garder l'ancienne, sinon la copie déjà en ligne devient illisible.
const PERIME = '(?:, périmé \\([^()]+\\))?$';
const FORMES = /** @type {Record<string, { re: RegExp, noms: string[], non: RegExp }>} */ ({
  12: {
    re: new RegExp(`^(\\d+) lignes, (\\d+) reliées, \\d+ annulées, \\d+ à prouver(?:(?: \\(|, )(\\d+) sans règle\\)?)?(?:, \\d+ perso et \\d+ virements internes à part)?(?:, (\\d+) sans statut)?(?:, (\\d+) ligne\\(s\\) de banque hors du classement)?(?:, (\\d+) ligne\\(s\\) du classement hors de la banque)?${PERIME}`),
    noms: ['lignes', 'lignes reliées', 'lignes sans règle', 'lignes sans statut', 'lignes de banque hors du classement', 'lignes du classement hors de la banque'], non: /^classement (?:absent|illisible)$/
  },
  13: { re: new RegExp(`^(\\d+) justes sur (\\d+), (?:(\\d+) perdue\\(s\\) sur \\d+ calculs|rien à comparer)${PERIME}`), noms: ['cases justes', 'cases', 'cases perdues'], non: /^liasse (?:absente|illisible)$/ }
});
const MONTE = new Set(['lignes', 'lignes reliées', 'cases justes', 'cases']); // les autres ne doivent pas monter
const BLOC = `${CONFIG_TABLEAU} › compteur`, estAnnee = (/** @type {any} */ x) => Number.isInteger(x) && x >= 2000 && x <= 2999;
const METRIQUE_NON_LUE = /^(?:non lue, .+|aucun compte ou aucune année à mesurer)$/;

/** année écrite dans la config pour les copies d'avant ce lot, mesurées sans année ; jamais par défaut @param {any} s @param {string} le @returns {number} */
function anneeAncienne(s, le) {
  if (!s || typeof s !== 'object' || !estAnnee(s.annee) || typeof s.jusqu_au !== 'string' || Number.isNaN(Date.parse(s.jusqu_au)) || typeof s.source !== 'string' || s.source.trim().length < RAISON_MIN) throw new Error(`copie de la mesure sans année, et ${BLOC}.sans_annee absent ou mal formé (annee, jusqu_au, source)`);
  if (Date.parse(le) > Date.parse(s.jusqu_au)) throw new Error(`copie de la mesure sans année, mesurée le ${le}, après ${BLOC}.sans_annee.jusqu_au (${s.jusqu_au}) : la mesure de nuit doit écrire l'année`);
  return s.annee;
}

/**
 * Compteurs d'une copie : « entité année » → compteur → nombre ; compteur absent = non mesuré.
 * @param {any} copie @param {any} [sansAnnee] année des copies mesurées sans année (config) @returns {{ le: string, textes: string, valeurs: Map<string, Record<string, number>> }}
 */
export function lireCompteurs(copie, sansAnnee) {
  const m = copie && typeof copie === 'object' ? copie.mesure : null;
  if (!m || typeof m.le !== 'string' || Number.isNaN(Date.parse(m.le)) || !Array.isArray(m.metriques)) throw new Error('copie de la mesure illisible');
  /** @type {Map<string, Record<string, number>>} */ const valeurs = new Map();
  const textes = Object.entries(FORMES).map(([id, f]) => {
    const x = m.metriques.filter((/** @type {any} */ y) => y && y.id === id);
    if (x.length !== 1 || typeof x[0].valeur !== 'string') throw new Error(`copie de la mesure illisible : métrique ${id} absente ou en double`);
    const texte = x[0].valeur, vus = new Set();
    if (!METRIQUE_NON_LUE.test(texte)) for (const part of texte.split(' ; ')) {
      const p = /^([A-Z][\w-]*)(?: (\d{4}))? : (.+)$/.exec(part), r = p && f.re.exec(p[3]);
      if (!p || (!r && !f.non.test(p[3]))) throw new Error(`copie de la mesure illisible : métrique ${id}, morceau inconnu « ${part} »`);
      const nom = `${p[1]} ${p[2] || anneeAncienne(sansAnnee, m.le)}`;
      if (vus.has(nom)) throw new Error(`copie de la mesure illisible : métrique ${id}, ${nom} écrit deux fois`);
      vus.add(nom);
      const v = valeurs.get(nom) || {}; valeurs.set(nom, v);
      // un compteur non écrit vaut 0 (phrase reconnue en entier), sauf « rien à comparer » : cases perdues non mesurées
      if (r) f.noms.forEach((c, i) => { if (r[i + 1] !== undefined || id === '12') v[c] = Number(r[i + 1] || 0); });
    }
    return texte;
  });
  return { le: new Date(m.le).toISOString(), textes: JSON.stringify(textes), valeurs };
}

/** raison écrite : compteur, nombres, date réelle non future, texte @param {any} b @param {string} aujourdhui */
function raisonValable(b, aujourdhui) {
  const d = b && typeof b.date === 'string' && /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(b.date), iso = d ? `${d[3]}-${d[2]}-${d[1]}` : '', t = Date.parse(`${iso}T00:00:00Z`);
  return !!d && !Number.isNaN(t) && new Date(t).toISOString().startsWith(iso) && iso <= aujourdhui && Number.isInteger(b.de) && Number.isInteger(b.a) && typeof b.raison === 'string' && b.raison.trim().length >= RAISON_MIN;
}
/** une suite de raisons mène-t-elle de l'ancien nombre au nouveau ? @param {any[]} raisons @param {number} de @param {number} a */
function chaine(raisons, de, a) {
  const atteints = new Set([de]);
  for (const n of atteints) for (const r of raisons) if (r.de === n) atteints.add(r.a);
  return atteints.has(a);
}

/**
 * @param {{ avant: any, apres: any, reglage: any, reglageAvant: any, aujourdhui: string }} e avant : null = copie absente du point de départ ;
 *   reglage : config/tableau-pro.json › compteur de la copie de travail ; reglageAvant : le même au point de départ (absent avant ce lot)
 * @returns {{ etat: string, refus: string[] }}
 */
export function comparerCopies({ avant, apres, reglage, reglageAvant, aujourdhui }) {
  const refuser = (/** @type {string} */ r) => ({ etat: 'refusee', refus: [r] });
  const g = reglage && reglage.annees_gelees, gAvant = (reglageAvant && reglageAvant.annees_gelees) || [];
  if (!Array.isArray(g) || !g.length || !g.every(estAnnee) || !Array.isArray(reglage.baisses)) return refuser(`${BLOC} absent ou mal formé (annees_gelees, baisses)`);
  const degelees = gAvant.filter((/** @type {number} */ x) => !g.includes(x));
  if (degelees.length) return refuser(`exercice ${degelees.join(', ')} retiré de ${BLOC}.annees_gelees : un exercice gelé le reste`);
  const sans = reglage.sans_annee, sansAvant = reglageAvant && reglageAvant.sans_annee;
  if (sansAvant && sans && estAnnee(sans.annee) && sans.annee !== sansAvant.annee) return refuser(`${BLOC}.sans_annee.annee changée (${sansAvant.annee} vers ${sans.annee}) : les copies d'avant changeraient d'exercice`);
  const cleRaison = (/** @type {any} */ x) => JSON.stringify(x ? [x.compteur, x.de, x.a, x.date] : x); // le texte retouché ne fait pas une raison nouvelle
  const anciennes = reglageAvant && Array.isArray(reglageAvant.baisses) ? reglageAvant.baisses : [], gardees = new Set(reglage.baisses.map(cleRaison));
  const retiree = anciennes.find((/** @type {any} */ x) => !gardees.has(cleRaison(x)));
  if (retiree) return refuser(`raison (${retiree.compteur}, ${retiree.de} vers ${retiree.a}, ${retiree.date}) retirée de ${BLOC}.baisses : elle a servi, la garder`);
  if (apres === null) return refuser(`${COPIE} retirée du dépôt : le compteur ne serait plus gelé`);
  /** @type {ReturnType<typeof lireCompteurs>} */ let b, a;
  try { b = lireCompteurs(apres, sans); } catch (x) { return refuser(`${/** @type {Error} */ (x).message} (copie du lot)`); }
  if (avant === null) return { etat: 'premier-passage', refus: [] };
  try { a = lireCompteurs(avant, sans); } catch (x) { return refuser(`${/** @type {Error} */ (x).message} (copie du point de départ)`); }
  if (b.le < a.le) return refuser('copie plus ancienne que celle du point de départ : garder la plus récente');
  if (b.le === a.le) return b.textes === a.textes ? { etat: 'inchangee', refus: [] } : refuser('même mesure, nombres différents : copie retouchée à la main');
  const deja = new Set(anciennes.map(cleRaison)), neuves = reglage.baisses.filter((/** @type {any} */ x) => !deja.has(cleRaison(x)) && raisonValable(x, aujourdhui));
  /** @type {string[]} */ const refus = [];
  for (const [nom, v] of a.valeurs) {
    if (!g.includes(Number(nom.slice(-4)))) continue; // un exercice en cours bouge à chaque relevé : lu, pas gelé
    const w = b.valeurs.get(nom) || {};
    for (const [c, de] of Object.entries(v)) {
      const n = w[c], cle = `${nom}, ${c}`;
      if (n === undefined) refus.push(`${cle} : ${de} vers non mesuré ; aucune raison ne l'admet, garder la copie d'avant`);
      else if ((MONTE.has(c) ? n < de : n > de) && !chaine(neuves.filter((/** @type {any} */ x) => x.compteur === cle), de, n)) refus.push(`${cle} : ${de} vers ${n}, sans raison nouvelle. Si c'est voulu : une seule ligne de l'ancien nombre au nouveau dans ${BLOC}.baisses`);
    }
  }
  return { etat: refus.length ? 'refusee' : 'comparee', refus };
}

/**
 * Copie de travail contre celle du point de départ commun de HEAD et d'origin/main.
 * @param {{ dossier: string, env: Record<string, string | undefined>, aujourdhui?: string }} o @returns {{ etat: string, refus: string[] }}
 */
export function controlerDepot({ dossier, env, aujourdhui = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date()) }) {
  const git = (/** @type {string[]} */ ...a) => execFileSync('git', a, { cwd: dossier, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26 });
  const disque = (/** @type {string} */ f) => { const p = path.join(dossier, f); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; };
  /** texte d'un fichier à un commit ; null seulement si l'arbre du commit ne le porte pas */
  const au = (/** @type {string} */ c, /** @type {string} */ f) => (git('ls-tree', '--name-only', c, '--', f).trim() ? git('show', `${c}:${f}`) : null);
  const lire = (/** @type {string | null} */ t) => { if (t === null) return null; try { return JSON.parse(t) ?? undefined; } catch { return undefined; } };
  const reglageDe = (/** @type {string | null} */ t) => { const j = lire(t); return j ? j.compteur : undefined; };
  const tete = git('rev-parse', 'HEAD').trim();
  let depart;
  try { depart = git('merge-base', 'HEAD', 'refs/remotes/origin/main').trim(); } catch {
    if (env.GITHUB_REF_NAME === 'main' && env.GITHUB_SHA === tete) return { etat: 'deja-en-ligne', refus: [] };
    return ['recette', 'main'].includes(String(env.GITHUB_REF_NAME)) ? { etat: 'refusee', refus: ['origin/main introuvable : compteur gelé non contrôlé'] } : { etat: 'non-faite', refus: [] };
  }
  const travail = disque(COPIE), avant = au(depart, COPIE), config = disque(CONFIG_TABLEAU), configAvant = au(depart, CONFIG_TABLEAU);
  if (tete === depart && travail === avant && travail !== null && config === configAvant) return { etat: 'deja-en-ligne', refus: [] };
  const r = comparerCopies({ avant: lire(avant), apres: lire(travail), reglage: reglageDe(config), reglageAvant: reglageDe(configAvant), aujourdhui });
  if (r.refus.length && avant !== null) r.refus.push(`Si ce lot n'a pas à changer la copie, la remettre avec le tableau : git checkout ${depart} -- ${COPIE} docs/TABLEAU-PRO.md. Si le lot change une autre métrique, régénérer ensuite le tableau sans relire la nuit : GITHUB_REPOSITORY=aucun GH_TOKEN= GITHUB_TOKEN= node scripts/tableau-pro.mjs`);
  return r;
}
