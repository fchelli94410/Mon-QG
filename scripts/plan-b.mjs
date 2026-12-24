// Plan B hors ligne (06/12/2026, exigence FC4) : écrit le mode d'emploi manuel d'une déclaration sans Vercel ni Supabase,
// depuis une copie du dépôt Mon QG. Usage :
//   node scripts/plan-b.mjs perso 2025                 → feuille perso recalculée depuis config/perso.json et son jeu privé (étape 72) : lancer avant, avec les clés de la base, node scripts/reglages-prives.mjs ; base perdue : donner la feuille gardée, comme pour lmnp
//   node scripts/plan-b.mjs lmnp 2026 feuille.json     → feuille gardée (téléchargée de l'écran ou de la mémoire « feuille:… »)
//   node scripts/plan-b.mjs fci 2026                   → sans feuille : le mode d'emploi seul, à remplir depuis les pièces
import { readFileSync } from 'node:fs';
import { exporterPlanB, declarationsPlanB } from '../api/_plan_b.js';

export async function planBHorsLigne(decl, an, fichierFeuille = '') {
  if (!declarationsPlanB().includes(decl)) throw new Error(`déclaration inconnue : ${decl} (${declarationsPlanB().join(', ')})`);
  let feuille = null;
  if (fichierFeuille) { const j = JSON.parse(readFileSync(fichierFeuille, 'utf8')); feuille = j.feuille || j; }
  else if (decl === 'perso') feuille = await (await import('../api/_signature.js')).feuillePerso(an);
  return exporterPlanB(decl, feuille, { an });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [decl, an, fichier] = process.argv.slice(2);
  if (!decl || !Number(an)) { console.error(`Usage : node scripts/plan-b.mjs <${(await import('../api/_signature.js')).DECLARATIONS.join('|')}> <année> [feuille.json]`); process.exit(1); }
  planBHorsLigne(decl, Number(an), fichier).then((t) => process.stdout.write(t), (e) => { console.error(e.message); process.exit(1); });
}
