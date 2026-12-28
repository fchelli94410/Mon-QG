// Matrice exigence → code → test (docs/MATRICE-EXIGENCES.md, v2 du 05/12) : chaque ligne a un numéro unique, un état connu, et ne
// cite que des tests et des fichiers de code qui existent ; mêmes numéros que le cahier des charges compta (exigence DOC3).
import { readFileSync } from 'node:fs';

const lignes = readFileSync(new URL('../docs/MATRICE-EXIGENCES.md', import.meta.url), 'utf8').split('\n')
  .filter((l) => /^\| [A-Z]+\d+ \|/.test(l)).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));

