// Point 38 (V9, D184) : liste des papiers attendus et de leur moyen de récupération ; « trou » = à la main alors qu'un robot
// sait faire, ou moyen inconnu. Usage : node scripts/audit-collecte.mjs [--json]
import fs from 'node:fs';
import { casesDe, auditCollecte } from '../api/_collecte_audit.js';

export function lireAudit(racine = new URL('..', import.meta.url)) {
  const dir = new URL('config/', racine);
  const cases = fs.readdirSync(dir).filter((f) => f.endsWith('.json') && !f.includes('exemple')).sort()
    .flatMap((f) => casesDe(JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8')), f.replace(/\.json$/, '')));
  const sites = JSON.parse(fs.readFileSync(new URL('pc/sites-factures.json', racine), 'utf8')).sites;
  const robotsGithub = fs.readdirSync(new URL('.github/workflows/', racine)).map((f) => /^robot-([a-z0-9-]+)\.yml$/.exec(f)).filter(Boolean).map((m) => m[1]);
  return auditCollecte(cases, { sites, robotsGithub });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = lireAudit();
  if (process.argv.includes('--json')) console.log(JSON.stringify(a.filter((x) => x.etat === 'trou').map((x) => x.cle), null, 1));
  else {
    const t = a.filter((x) => x.etat === 'trou');
    console.log(`${a.length} papiers attendus, ${a.length - t.length} avec un moyen écrit, ${t.length} trous`);
    for (const x of t) console.log(`TROU | ${x.cle} | ${x.nom} | ${x.ou} | ${x.pourquoi}`);
  }
}
