// Compteur de failles : lit docs/AUDIT-FAILLES.md et affiche le nombre de failles ouvertes par classe (objectif : 0).
import { readFileSync } from 'node:fs';

export function lireFailles(texte) {
  return texte.split('\n').filter((l) => /^\| [A-Z]\d+ \|/.test(l)).map((l) => {
    const c = l.split('|').slice(1, -1).map((x) => x.trim());
    return { ref: c[0], faille: c[1], classe: c[2], exigence: c[3], etat: c[4], preuve: c[5] };
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const f = lireFailles(readFileSync(new URL('../docs/AUDIT-FAILLES.md', import.meta.url), 'utf8'));
  const ouvertes = f.filter((x) => x.etat === 'ouverte');
  const parClasse = {};
  for (const x of ouvertes) parClasse[x.classe] = (parClasse[x.classe] || 0) + 1;
  console.log(`Failles ouvertes : ${ouvertes.length} sur ${f.length}`);
  for (const [k, v] of Object.entries(parClasse)) console.log(`  ${k} : ${v}`);
}
