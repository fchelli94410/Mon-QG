#!/usr/bin/env node
// Robot « Journal de banque », choix « FEC seul » (lot fec-seul-1, 27/12/2026, fiche docs/lancements/LOT-fec-seul-1.json). Sans IA.
//   node compta/preuves/fec-seul.mjs --controle                       (étape de refus : FEC_SEUL, ENTITE, AUTRE_CHOIX lus par env)
//   node compta/preuves/fec-seul.mjs --entite=CHELSY --annees=2016-2022
// Range en base les FEC du cabinet d'une entité (config/journal-entites.json › fec) sur une plage d'années : pour chaque année, dans
// l'ordre croissant, UN appel POST op=fecfaits&seul=1 par appli() de charger.mjs (garde-fou, octets comptés, relances comprises),
// comme pieces-entite.mjs › journalEntite. Ajout seul : le serveur refuse de remplacer un jeu déjà actif (api/_compta_faits_fec.js).
// Une réponse 504 ou une coupure de délai arrête la plage (années suivantes « non tentées »). Toute année non rangée = rouge.
// Journal PUBLIC : année, nombre de lignes, phrases fixes ; jamais un montant, un nom, ni la saisie recopiée.
import { createRequire } from 'node:module';
import { appli, sansChiffre } from './charger.mjs';
import { jourDuPassage } from './annee-en-cours.js';

const JOURNAL = createRequire(import.meta.url)('../../config/journal-entites.json');
/** au plus 10 années par passage (constante du code, fiche › bornes) */
export const MAX_ANNEES = 10;
const PLAGE = /^\d{4}(-\d{4})?$/; // forme fixe, avant tout autre contrôle (saisie piégée refusée ici)

/** Plage « AAAA » ou « AAAA-AAAA » : 2000 ≤ début ≤ fin ≤ année du jour − 1, au plus MAX_ANNEES. Message fixe, saisie jamais recopiée.
 * @param {any} texte @param {number} anDuJour @returns {{ annees: number[], erreur?: undefined } | { erreur: string, annees?: undefined }} */
export function lirePlage(texte, anDuJour) {
  const t = String(texte ?? '');
  if (!PLAGE.test(t)) return { erreur: 'plage illisible (AAAA ou AAAA-AAAA attendu)' };
  const [debut, fin = debut] = t.split('-').map(Number);
  if (debut < 2000) return { erreur: 'plage refusée : année avant 2000' };
  if (fin < debut) return { erreur: 'plage refusée : fin avant le début' };
  if (fin > anDuJour - 1) return { erreur: 'plage refusée : seulement des exercices clos (avant l’année du jour)' };
  if (fin - debut + 1 > MAX_ANNEES) return { erreur: `plage refusée : plus de ${MAX_ANNEES} années` };
  return { annees: Array.from({ length: fin - debut + 1 }, (_, i) => debut + i) };
}

/** Saisie du robot : plage, entité (clé de config/journal-entites.json › fec, à la lettre près), aucun autre choix du robot.
 * @param {{ plage: any, entite: any, autre?: any }} s @param {number} [anDuJour] @param {any} [cfg]
 * @returns {{ entite: string, annees: number[], erreur?: undefined } | { erreur: string }} */
export function controlerSaisie({ plage, entite, autre = 'non' }, anDuJour = Number(jourDuPassage('').slice(0, 4)), cfg = JOURNAL) {
  if (autre !== 'non') return { erreur: 'FEC seul : aucun autre choix du robot (secours, depuis la base, charger, date, année, comparer)' };
  const e = String(entite ?? '');
  if (!/^[A-Z][A-Z0-9]{1,19}$/.test(e) || !Object.hasOwn(cfg.fec || {}, e)) return { erreur: 'entité sans source de FEC en config (à la lettre près)' };
  const p = lirePlage(plage, anDuJour);
  return p.erreur ? { erreur: p.erreur } : { entite: e, annees: /** @type {number[]} */ (p.annees) };
}

/** coupure de délai (fonction coupée, en-têtes jamais reçus) : la plage s'arrête @param {any} e */
const coupure = (e) => ['TimeoutError', 'AbortError'].includes(e?.name) || /TIMEOUT/.test(String(e?.cause?.code || ''));
const entier = (/** @type {any} */ n) => Number.isInteger(n) && n >= 0;

/** Range la plage, année par année. 0 = toutes rangées ou déjà rangées ; 1 sinon.
 * @param {string} entite @param {number[]} annees @param {typeof appli} [appel] @param {(m: string) => void} [log] */
export async function rangerPlage(entite, annees, appel = appli, log = console.log) {
  let ranges = 0, deja = 0, echecs = 0, nonTentees = 0, arret = false;
  for (const an of annees) {
    if (arret) { nonTentees++; log(`::error::FEC ${entite} ${an} : non tentée`); continue; }
    /** @type {any} */ let r;
    try { r = await appel(`op=fecfaits&an=${an}&entite=${entite}&seul=1`, {}); } catch (e) {
      echecs++;
      if (coupure(e)) { arret = true; log(`::error::FEC ${entite} ${an} : coupé (délai dépassé), plage arrêtée`); }
      else log(`::error::FEC ${entite} ${an} : non rangée : ${sansChiffre(/** @type {Error} */ (e)?.message)}`);
      continue;
    }
    if (r && r.ok === true && entier(r.lignes)) {
      if (r.deja === true) deja++; else ranges++;
      log(`FEC ${entite} ${an} : ${r.lignes} lignes${r.deja === true ? ' (déjà rangé, rien relu)' : ''}`);
      continue;
    }
    echecs++;
    if (r && r.ok === false && /\b504\b/.test(String(r.erreur))) { arret = true; log(`::error::FEC ${entite} ${an} : coupé (réponse 504), plage arrêtée`); }
    else if (r && r.ok === false && r.absent === true) log(`::error::FEC ${entite} ${an} : absent du dossier`);
    else if (r && r.ok === false && typeof r.erreur === 'string') log(`::error::FEC ${entite} ${an} : non rangée : ${sansChiffre(r.erreur)}`);
    else log(`::error::FEC ${entite} ${an} : non rangée : réponse illisible`);
  }
  if (!echecs && !nonTentees) return 0;
  log(`::error::FEC seul ${entite} : ${ranges} rangée(s), ${deja} déjà rangée(s), ${echecs} en échec, ${nonTentees} non tentée(s)`);
  return 1;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.length ? v.join('=') : true]; }));
  const s = args.controle
    ? controlerSaisie({ plage: process.env.FEC_SEUL, entite: process.env.ENTITE, autre: process.env.AUTRE_CHOIX })
    : controlerSaisie({ plage: args.annees, entite: args.entite });
  if (s.erreur) { console.log(`::error::FEC seul : saisie refusée : ${s.erreur}`); process.exit(1); }
  else if (args.controle) console.log(`FEC seul : saisie acceptée (${/** @type {any} */ (s).annees.length} année(s))`);
  else rangerPlage(/** @type {any} */ (s).entite, /** @type {any} */ (s).annees).then((c) => { process.exitCode = c; }, (e) => { console.log(`::error::FEC seul : ${sansChiffre(e && e.message)}`); process.exit(1); });
}
