// COL13 : quels robots tournent aujourd'hui (heure de Paris), d'après l'agenda de collecte (api/_agenda_collecte.js › robotsDuJour)
// et non plus à date fixe (le 8). Écrit dans GITHUB_OUTPUT : sites=orange,cleerz (robots de robots/sites.mjs), ohm=true|false.
// Sans dépendance : tourne avant « npm install », pour qu'un jour sans passage ne coûte presque rien.
import fs from 'node:fs';
import { robotsDuJour, aujourdhuiParis } from '../api/_agenda_collecte.js';

const auj = process.env.AUJ || aujourdhuiParis();
const robots = robotsDuJour({ auj });
for (const r of robots) console.log(`${auj} ${r.robot} : ${r.raisons.map((x) => `${x.cle} ${x.periode} (passage ${x.passage})`).join(' ; ')}`);
if (!robots.length) console.log(`${auj} : aucun passage de robot`);
const sites = robots.map((r) => r.robot).filter((r) => r !== 'ohm');
const sortie = `sites=${sites.join(',')}\nohm=${robots.some((r) => r.robot === 'ohm')}\n`;
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, sortie); else process.stdout.write(sortie);
