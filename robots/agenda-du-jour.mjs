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

const QG = 'https://mon-qg.vercel.app/api/home';
/** Bilans des robots (dernier passage réussi) lus dans Mon QG avec le jeton GitHub ; illisibles = null (une seule relance par passage, panne dite). */
export async function lireBilans() {
  try {
    if (!process.env.ACTIONS_ID_TOKEN_REQUEST_URL) return null;
    const t = await fetch(`${process.env.ACTIONS_ID_TOKEN_REQUEST_URL}&audience=mon-qg`, { headers: { Authorization: 'bearer ' + process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN } });
    const jwt = (await t.json()).value;
    const r = await fetch(`${QG}?op=lmnp-robot-bilan`, { headers: { Authorization: 'Bearer ' + jwt } });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

/** Sortie du jour ; `charger` rend le module de l'agenda, `bilans` les bilans des robots (remplaçables pour les tests). */
export async function sortieDuJour(auj, charger = () => import('../api/_agenda_collecte.js'), bilans = lireBilans) {
  try {
    const { robotsDuJour } = await charger();
    const lus = await bilans();
    const robots = robotsDuJour({ auj, bilans: lus });
    const lignes = robots.map((r) => `${auj} ${r.robot} : ${r.raisons.map((x) => `${x.cle} ${x.periode} (passage ${x.passage})`).join(' ; ')}`);
    if (!robots.length) lignes.push(`${auj} : aucun passage de robot`);
    // bilans illisibles (3e relecture) : une seule relance par passage (robotsDuJour) et la panne est dite (tâche « alerte » en échec)
    const panne = lus ? '' : 'bilans des robots illisibles : une seule relance par passage, sans contrôle des passages réussis';
    if (panne) lignes.push(`::error::${panne}`);
    const sites = robots.map((r) => r.robot).filter((r) => r !== 'ohm');
    return { lignes, sites: sites.join(','), ohm: robots.some((r) => r.robot === 'ohm'), panne };
  } catch (e) {
    // journal public : le type de l'erreur, jamais son message (celui de JSON.parse recopie un morceau du fichier lu)
    const type = e instanceof Error && ['SyntaxError', 'TypeError', 'RangeError', 'ReferenceError', 'Error'].includes(e.name) ? e.name : 'erreur';
    const panne = `agenda de collecte en panne (${type}) : repli sur le passage fixe du ${JOUR_REPLI}`;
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
