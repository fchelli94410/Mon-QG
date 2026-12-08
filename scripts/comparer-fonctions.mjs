// 04/12 : compare le texte des fonctions de la vraie base (fichier JSON de qg_definitions) à docs/fonctions-memoire.sql.
// Lancé chaque nuit par .github/workflows/controles-nuit.yml (sorti de sauvegarde.yml le 07/12). Écart = échec du robot = tâche « Robot en panne » pour Franck,
// et le texte de la base est affiché pour être recopié dans le dépôt.
import { readFileSync } from 'node:fs';
import { ecartsFonctions, blocsFonctions } from '../api/_schema.js';
const vu = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const sql = readFileSync(new URL('../docs/fonctions-memoire.sql', import.meta.url), 'utf8');
const e = ecartsFonctions(vu, sql);
if (!e.length) { console.log(`fonctions : ${Object.keys(vu).length} identiques à docs/fonctions-memoire.sql`); process.exit(0); }
console.log('fonctions : ÉCART\n- ' + e.join('\n- '));
const connus = blocsFonctions(sql);
for (const [f, t] of Object.entries(vu)) if (!connus[f] || e.some((x) => x.includes(` ${f} `))) console.log(`\n----- texte de ${f} dans la base -----\n${t}`);
process.exit(1);
