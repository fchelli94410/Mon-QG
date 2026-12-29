// 04/12 : compare le texte des fonctions de la vraie base (fichier JSON de qg_definitions) à docs/fonctions-memoire.sql.
// Lancé chaque nuit par .github/workflows/controles-nuit.yml (sorti de sauvegarde.yml le 07/12). Écart = échec du robot = tâche « Robot en panne » pour Franck.
// 22/12 (lot journaux-filtre-1) : journal public ; ni le texte venu de la base, ni un nom que le dépôt ne connaît pas (avant, une réponse
// « ok: false » y faisait écrire son message). Pour recopier une fonction dans le dépôt, la lire dans la base.
import { readFileSync } from 'node:fs';
import { ecartsFonctions, blocsFonctions, blocsProcedures } from '../api/_schema.js';
let vu = null;
try { vu = JSON.parse(readFileSync(process.argv[2], 'utf8')); } catch { /* dit juste dessous */ }
if (!vu || typeof vu !== 'object' || Array.isArray(vu) || 'ok' in vu || !Object.keys(vu).length || Object.values(vu).some((t) => typeof t !== 'string')) {
  console.log('fonctions : réponse illisible'); process.exit(1);
}
const sql = readFileSync(new URL('../docs/fonctions-memoire.sql', import.meta.url), 'utf8');
const connus = { ...blocsFonctions(sql), ...blocsProcedures(sql) }, inconnues = Object.keys(vu).filter((f) => !Object.hasOwn(connus, f)).length;
const e = ecartsFonctions(Object.fromEntries(Object.entries(vu).filter(([f]) => Object.hasOwn(connus, f))), sql);
if (inconnues) e.push(`${inconnues} fonction(s) de la base absente(s) de docs/fonctions-memoire.sql`);
if (!e.length) { console.log(`fonctions : ${Object.keys(vu).length} identiques à docs/fonctions-memoire.sql`); process.exit(0); }
console.log('fonctions : ÉCART\n- ' + e.join('\n- '));
process.exit(1);
