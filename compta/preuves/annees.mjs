#!/usr/bin/env node
// Année jugée par les robots de nuit de la compta (lot C3-1) : config/annees-jugees.json, jamais la date du jour. Sans réseau.
//   node compta/preuves/annees.mjs [--an=AAAA] [--date=AAAA-MM-JJ] >> "$GITHUB_OUTPUT"   → « an=AAAA »
//   node compta/preuves/annees.mjs --limite [--date=…]   → code 1 si un exercice clos n'est toujours pas jugé après son jour limite
// --date : essai seulement (jour simulé). Sortie d'erreur = journal public du robot : années et dates seulement.
import { readFileSync } from 'node:fs';
import { anneeAJuger, exercicesNonJuges } from './annees.js';
import { jourDuPassage } from './annee-en-cours.js';

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v === undefined ? true : v]; }));
try {
  const jour = jourDuPassage(args.date === true ? '' : args.date);
  const cfg = JSON.parse(readFileSync(new URL('../../config/annees-jugees.json', import.meta.url), 'utf8'));
  const an = anneeAJuger(cfg, args.an), non = exercicesNonJuges(cfg, jour);
  // lot annee-en-cours-1 : une année pas commencée n'est pas une année en cours
  if (an > Number(jour.slice(0, 4))) throw new Error('année pas encore commencée');
  for (const x of non) console.error(`::${args.limite && x.depassee ? 'error' : 'warning'}::${x.an} non jugé (à juger au plus tard le ${x.limite})`);
  if (args.limite) process.exitCode = non.some((x) => x.depassee) ? 1 : 0;
  else process.stdout.write(`an=${an}\n`);
} catch (e) {
  console.error(`::error::année à juger : ${/** @type {Error} */ (e).message}`);
  process.exitCode = 1;
}
