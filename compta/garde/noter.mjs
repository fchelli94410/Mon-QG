#!/usr/bin/env node
// Lot noter-secours-1 (27/12/2026) : range en base, par l'appli de secours, un envoi de pièces déjà lues (api/_compta_noter_attente.js).
//   node compta/garde/noter.mjs --mode=essayer --an=2026 --lot=1                 épreuve : rien n'est écrit ; donne l'empreinte de l'envoi
//   node compta/garde/noter.mjs --mode=ranger  --an=2026 --lot=1 --envoi=<16>    écrit par ajout, si l'envoi n'a pas changé depuis l'essai
// Lancé par .github/workflows/compta-noter.yml. Journal PUBLIC : nombres entiers, codes des listes fermées et empreinte courte seulement.
import { pathToFileURL } from 'node:url';
import { adresse } from '../../api/_adresse.js';

// Mêmes listes que le serveur (égalité essayée dans tests/noter-attente.test.js) : ce robot tourne sans installer les bibliothèques de l'appli.
export const ARRETS = Object.freeze(['demande-inconnue', 'rien-a-ranger', 'envoi-invalide', 'envoi-tronque', 'envoi-change', 'liste-absente', 'onedrive-muet', 'sauvegarde', 'base-muette', 'index-illisible', 'index-non-tenu']);
export const REFUS = Object.freeze(['jamais-lu', 'hors-liste', 'modifie', 'date-illisible', 'autre-annee', 'different', 'copie', 'copie-possible', 'concurrent', 'montant', 'date-piece', 'bien', 'autre']);
export const NOMBRES = Object.freeze(['fichiers', 'pieces', 'prets', 'pieces_pretes', 'ranges', 'pieces_rangees', 'deja', 'montants_verifies', 'sans_numero', 'sans_date', 'index_completes']);
const PANNES = ['onedrive-muet', 'base-muette', 'secours-muet'], ESSAIS = 3;
const ecrire = (/** @type {string} */ l) => console.log(l);
const entier = (/** @type {any} */ x) => Number.isInteger(x) && x >= 0 && x < 1e6;

/** Un appel, avec un laissez-passer GitHub neuf. @param {any} corps @returns {Promise<{ statut: number, version: string, corps: any }>} */
export async function appelReel(corps) {
  const j = await fetch(`${process.env.ACTIONS_ID_TOKEN_REQUEST_URL}&audience=mon-qg`, { headers: { Authorization: `bearer ${process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}` }, signal: AbortSignal.timeout(30e3) });
  const laissez = (await j.json()).value;
  if (typeof laissez !== 'string') throw new Error('laissez-passer absent');
  const r = await fetch(`${adresse()}/api/compta?op=noterattente`, { method: 'POST', headers: { Authorization: `Bearer ${laissez}`, 'Content-Type': 'application/json' }, body: JSON.stringify(corps), signal: AbortSignal.timeout(280e3) });
  return { statut: r.status, version: r.headers.get('x-version') || '', corps: await r.json().catch(() => null) };
}

/** @param {{ mode: string, an: string, lot: string, envoi?: string }} o @param {{ appel?: typeof appelReel, log?: (l: string) => void, pause?: (ms: number) => Promise<any>, attendue?: string }} [p] @returns {Promise<number>} code de sortie */
export async function passage({ mode, an, lot, envoi = '' }, { appel = appelReel, log = ecrire, pause = (ms) => new Promise((ok) => setTimeout(ok, ms)), attendue = process.env.SECOURS_VERSION || '' } = {}) {
  const refus = (/** @type {string} */ mot) => { log(`refus : ${mot}`); return 1; };
  if (!['essayer', 'ranger'].includes(mode) || !/^20\d\d$/.test(an) || !/^[1-9]\d?$/.test(lot) || (mode === 'ranger' && !/^[0-9a-f]{16}$/.test(envoi))) return refus('demande-inconnue');
  if (!/^[0-9a-f]{40}$/.test(attendue)) return refus('secours-pas-pret'); // posée par scripts/secours.mjs --pret, jamais devinée
  for (let essai = 1; ; essai++) {
    let r; try { r = await appel({ mode, an: Number(an), lot: Number(lot), ...(mode === 'ranger' ? { envoi } : {}) }); } catch { r = { statut: 0, version: '', corps: null }; }
    if (r.version && r.version !== attendue) return refus('version-changee');
    if (r.statut === 400) return refus('secours-pas-a-jour');
    if (r.statut === 403) return refus('robot-refuse');
    const c = r.statut === 200 && r.version ? r.corps : null;
    const mot = !c ? 'secours-muet' : ARRETS.includes(c.etat) ? c.etat : '';
    if (PANNES.includes(mot) && essai < ESSAIS) { await pause(essai * 20e3); continue; } // sans danger : une pièce rangée n'est jamais réécrite
    if (mot) return refus(mot);
    // réponse d'une autre forme : jamais « rangé », jamais recopiée
    const n = c.nombres, parCode = c.refus && typeof c.refus === 'object' ? Object.entries(c.refus) : null;
    if (c.etat !== (mode === 'ranger' ? 'range' : 'essai') || !/^[0-9a-f]{16}$/.test(String(c.envoi)) || !n || !NOMBRES.every((k) => entier(n[k])) || !parCode || !parCode.every(([, v]) => entier(v))) return refus('reponse-inconnue');
    log(`${mode === 'ranger' ? 'range' : 'essai, rien d’écrit'} : envoi ${c.envoi}, ${NOMBRES.map((k) => `${k} ${n[k]}`).join(', ')}`);
    let total = 0;
    for (const [k, v] of parCode) { total += v; log(`refuses ${REFUS.includes(k) ? k : 'autre'} : ${v}`); }
    if (n.sans_date) log('pieces sans date : jamais reliees a la banque');
    log('liens et verdicts : refaits au prochain Classement');
    const faits = (mode === 'ranger' ? n.ranges : n.prets) + n.deja;
    if (c.ok === true && !total && faits === n.fichiers) return 0;
    return refus('fichiers-refuses');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const lu = (/** @type {string} */ nom) => (process.argv.find((a) => a.startsWith(`--${nom}=`)) || '').slice(nom.length + 3);
  process.exitCode = await passage({ mode: lu('mode'), an: lu('an'), lot: lu('lot'), envoi: lu('envoi') }).catch(() => { ecrire('refus : reponse-inconnue'); return 1; });
}
