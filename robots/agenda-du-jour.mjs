// COL13 : quels robots tournent aujourd'hui (heure de Paris), d'après l'agenda de collecte (api/_agenda_collecte.js › robotsDuJour)
// et non plus à date fixe (le 8). Écrit dans GITHUB_OUTPUT : sites=orange,cleerz (robots de robots/sites.mjs), ohm=true|false,
// panne=<message> (vide si tout va bien).
// Sans dépendance : tourne avant « npm install », pour qu'un jour sans passage ne coûte presque rien.
// Repli (relecture du 06/12) : si l'agenda plante (configuration illisible, erreur de code), les robots tournent comme avant
// (tous, le 8 du mois) et la panne est dite : annotation d'erreur ici, puis la tâche « alerte » du workflow échoue, ce qui
// passe le voyant de l'écran Collecte en « En panne ». Ce script ne s'arrête jamais en erreur : un lancement à la main passe
// toujours (le workflow ne regarde l'agenda que pour les passages planifiés).
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const aujParis = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
export const JOUR_REPLI = 8; // ancien passage fixe des robots

/** Sortie du jour ; `charger` rend le module de l'agenda (remplaçable pour les tests). */
export async function sortieDuJour(auj, charger = () => import('../api/_agenda_collecte.js')) {
  try {
    const { robotsDuJour } = await charger();
    const robots = robotsDuJour({ auj });
    const lignes = robots.map((r) => `${auj} ${r.robot} : ${r.raisons.map((x) => `${x.cle} ${x.periode} (passage ${x.passage})`).join(' ; ')}`);
    if (!robots.length) lignes.push(`${auj} : aucun passage de robot`);
    const sites = robots.map((r) => r.robot).filter((r) => r !== 'ohm');
    return { lignes, sites: sites.join(','), ohm: robots.some((r) => r.robot === 'ohm'), panne: '' };
  } catch (e) {
    const panne = `agenda de collecte en panne (${String((e && e.message) || e).replace(/[\r\n]+/g, ' ').slice(0, 200)}) : repli sur le passage fixe du ${JOUR_REPLI}`;
    const repli = Number(auj.slice(8, 10)) === JOUR_REPLI;
    return { lignes: [`::error::${panne}`], sites: repli ? 'tous' : '', ohm: repli, panne };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const auj = process.env.AUJ || aujParis();
  const s = await sortieDuJour(auj);
  for (const l of s.lignes) console.log(l);
  const sortie = `sites=${s.sites}\nohm=${s.ohm}\npanne=${s.panne}\n`;
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, sortie); else process.stdout.write(sortie);
}
