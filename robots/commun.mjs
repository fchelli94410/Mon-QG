// Outils communs aux robots : jeton GitHub → Mon QG, liste des fichiers déjà rangés, dépôt d'une facture, traces.
import fs from 'node:fs';
const QG = 'https://mon-qg.vercel.app/api/home';
export const TRACES = 'traces';
fs.mkdirSync(TRACES, { recursive: true });

let jwt = null;
async function jeton() {
  if (jwt) return jwt;
  const r = await fetch(`${process.env.ACTIONS_ID_TOKEN_REQUEST_URL}&audience=mon-qg`, { headers: { Authorization: 'bearer ' + process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN } });
  jwt = (await r.json()).value;
  return jwt;
}
export async function dejaRanges(bien, an) {
  const r = await fetch(`${QG}?op=lmnp-existants&bien=${encodeURIComponent(bien)}&an=${an}`, { headers: { Authorization: 'Bearer ' + await jeton() } });
  if (!r.ok) throw new Error('Mon QG (liste) ' + r.status);
  return (await r.json()).noms || [];
}
export async function deposer(doc) {
  const r = await fetch(`${QG}?op=lmnp-depot`, { method: 'POST', headers: { Authorization: 'Bearer ' + await jeton(), 'Content-Type': 'application/json' }, body: JSON.stringify(doc) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.erreur) throw new Error('Mon QG (dépôt) ' + r.status + ' ' + (d.erreur || d.message || ''));
  return d;
}
let n = 0;
export async function trace(page, nom) {
  n++;
  const base = `${TRACES}/${String(n).padStart(2, '0')}-${nom}`;
  await page.screenshot({ path: base + '.png', fullPage: true }).catch(() => {});
  fs.writeFileSync(base + '.html', await page.content().catch(() => ''));
}
export const log = (...a) => { console.log(...a); fs.appendFileSync(`${TRACES}/journal.txt`, a.join(' ') + '\n'); };
// « 21/08/2026 » ou « 2026-08-21 » → « 2026-08 »
export function moisDe(texte) {
  let m = /(\d{2})\/(\d{2})\/(20\d\d)/.exec(texte || ''); if (m) return `${m[3]}-${m[2]}`;
  m = /(20\d\d)-(\d{2})-\d{2}/.exec(texte || ''); if (m) return `${m[1]}-${m[2]}`;
  return null;
}
export async function comptesDuCoffre(site) {
  const r = await fetch(`${QG}?op=lmnp-identifiants&site=${site}`, { headers: { Authorization: 'Bearer ' + await jeton() } });
  if (!r.ok) throw new Error('Mon QG (accès) ' + r.status);
  return (await r.json()).comptes || [];
}
