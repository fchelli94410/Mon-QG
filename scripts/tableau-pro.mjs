// Tableau « travail pro » (demande de Franck du 21/12/2026 10 h 35 : preuve à tout moment que le projet est conduit comme par un
// chef de projet et un développeur seniors). 14 métriques, chacune verte, rouge ou non mesurée (= rouge), avec sa valeur et sa
// source. Une métrique rouge doit avoir une raison écrite dans config/tableau-pro.json (test bloquant tests/tableau-pro.test.js).
// Usage : node scripts/tableau-pro.mjs (écrit docs/TABLEAU-PRO.md).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const RACINE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FEUILLE = 'docs/FEUILLE-DE-ROUTE.md';
const ETAT = /^(\d+)\. (✅|🔶|🔁|⬜)/;

/** actions de la feuille : numéro, état, a « Fini quand », a une date (jj/mm) dans l'intitulé ou ses lignes @param {string} t */
export function actions(t) {
  const out = [];
  for (const l of String(t).split('\n')) {
    const m = ETAT.exec(l);
    if (m) out.push({ n: Number(m[1]), etat: m[2], texte: l, fini: /Fini quand/.test(l), date: /\b\d\d\/\d\d\b/.test(l) });
    else if (out.length && /^\s+- .*Fini quand/.test(l)) { const a = out[out.length - 1]; a.fini = true; a.texte += `\n${l}`; if (/\b\d\d\/\d\d\b/.test(l)) a.date = true; }
  }
  return out;
}
/** actions ✅ dont le texte a changé après avoir été cochées, d'après l'historique git du fichier ; null si pas d'historique */
export function rouvertes(git = (/** @type {string[]} */ a) => execFileSync('git', a, { cwd: RACINE, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })) {
  let shas;
  try { shas = git(['log', '--format=%H', '--reverse', '--', FEUILLE]).split('\n').filter(Boolean); } catch { return null; }
  if (!shas.length) return null;
  const gel = new Map(), res = new Set();
  for (const s of shas) {
    let t; try { t = git(['show', `${s}:${FEUILLE}`]); } catch { continue; }
    const vus = new Map(actions(t).map((a) => [a.n, a]));
    for (const [n, txt] of gel) if (!vus.has(n) || vus.get(n).texte !== txt) res.add(n);
    for (const a of vus.values()) if (a.etat === '✅' && !gel.has(a.n)) gel.set(a.n, a.texte);
  }
  return [...res].sort((a, b) => a - b);
}
/** fiches de lot : toutes « pro », 0 grave */
export function fiches(dir = path.join(RACINE, 'docs/lots')) {
  const fs_ = fs.readdirSync(dir).filter((f) => /^LOT-[A-Za-z0-9-]+\.json$/.test(f));
  const mauvaises = fs_.filter((f) => { const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); return j.verdict !== 'pro' || j.graves !== 0; });
  return { n: fs_.length, mauvaises };
}
/** les 14 métriques @returns {{ id: string, nom: string, vert: boolean, valeur: string, source: string }[]} */
export function metriques() {
  const t = fs.existsSync(path.join(RACINE, FEUILLE)) ? fs.readFileSync(path.join(RACINE, FEUILLE), 'utf8') : '';
  const as = actions(t);
  // actions ✅ : finies avec leur preuve, gelées (jamais réécrites) ; la mesure porte sur les actions ouvertes
  const ouvertes = as.filter((a) => a.etat !== '✅');
  const sansFini = ouvertes.filter((a) => !a.fini).map((a) => a.n), sansDate = ouvertes.filter((a) => !a.date).map((a) => a.n);
  const relu = /^Relecture ?: pro \(\d\d\/\d\d\/\d{4}, [^)]+\)/m.test(t);
  const rv = rouvertes();
  const f = fiches();
  const nm = (/** @type {string} */ id, /** @type {string} */ nom, /** @type {string} */ source) => ({ id, nom, vert: false, valeur: 'non mesuré', source });
  return [
    { id: '1', nom: 'Actions ouvertes avec « fini quand », état et date prévue', vert: as.length > 0 && !sansFini.length && !sansDate.length, valeur: `${as.length} actions dont ${ouvertes.length} ouvertes ; sans « fini quand » : ${sansFini.length}${sansFini.length ? ` (${sansFini.join(', ')})` : ''} ; sans date : ${sansDate.length}`, source: FEUILLE },
    { id: '2', nom: 'Plan relu « pro » (ligne « Relecture : pro (date, relecteur) »)', vert: relu, valeur: relu ? 'oui' : 'non', source: FEUILLE },
    { id: '3', nom: '0 action ✅ rouverte', vert: Array.isArray(rv) && rv.length === 0, valeur: rv === null ? 'non mesuré (pas d’historique git)' : `${rv.length}${rv.length ? ` (${rv.join(', ')})` : ''}`, source: `historique git de ${FEUILLE}` },
    nm('4', 'Écart durée prévue / réelle ≤ 30 %', 'journal des actions (à créer)'),
    nm('5', 'Avance sur les échéances fiscales', 'échéances par action (à créer)'),
    nm('6', '0 question hors liste, 0 changement sans ordre écrit', 'journal du coordinateur'),
    nm('7', '0 chiffre sans lien vers sa preuve', 'rapports de relecture'),
    nm('8', 'Tests 0 échec et chaque règle compta testée', 'recette + tableau règle ↔ test (à créer)'),
    { id: '9', nom: 'Aucune mise en ligne sans « pro »', vert: f.n > 0 && !f.mauvaises.length, valeur: `${f.n} fiches de lot, ${f.mauvaises.length} sans « pro »`, source: 'docs/lots/*.json + scripts/controle-lot.mjs (recette)' },
    nm('10', 'Rapprochement bancaire à 0,00 par compte et par mois', 'base (soldes)'),
    nm('11', 'Débit = crédit, 0 doublon, réimport = 0 ligne', 'base (journal)'),
    nm('12', 'Lignes de banque avec pièce ou « à prouver »', 'base (liens)'),
    nm('13', 'Compteur « justes » non régressif', 'base (liasse)'),
    nm('14', 'Production sans erreur, robots verts, restauration < 7 jours', 'Vercel, GitHub Actions, sauvegarde')
  ];
}
/** texte du tableau @param {ReturnType<typeof metriques>} ms @param {Record<string, string>} raisons */
export function tableau(ms, raisons) {
  const v = ms.filter((m) => m.vert).length;
  return ['# Tableau « travail pro »', '', `Généré par scripts/tableau-pro.mjs. Vert : ${v} sur ${ms.length}.`, '',
    '| N° | Métrique | État | Valeur | Source | Raison si rouge |', '|---|---|---|---|---|---|',
    ...ms.map((m) => `| ${m.id} | ${m.nom} | ${m.vert ? 'vert' : 'rouge'} | ${m.valeur} | ${m.source} | ${m.vert ? '' : raisons[m.id] || '**SANS RAISON**'} |`), ''].join('\n');
}
export const RAISONS = () => JSON.parse(fs.readFileSync(path.join(RACINE, 'config/tableau-pro.json'), 'utf8')).raisons || {};
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  fs.writeFileSync(path.join(RACINE, 'docs/TABLEAU-PRO.md'), tableau(metriques(), RAISONS()));
  console.log(tableau(metriques(), RAISONS()));
}
