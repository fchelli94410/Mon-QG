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
  const d = await r.json();
  if (!Array.isArray(d.noms)) throw new Error('Mon QG (liste) ' + (d.erreur || 'illisible')); // D288 : une erreur n'est pas un dossier vide
  return d.noms;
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
// 13/12/2026 (D104) : le dépôt est public, donc le journal GitHub d'un passage est lisible par tous. Le détail (biens, noms de
// fichiers, textes de page) va SEULEMENT dans traces/journal.txt, envoyé chiffré (scripts/verrouiller.sh) ; rien sur la console.
export const log = (...a) => { fs.appendFileSync(`${TRACES}/journal.txt`, a.join(' ') + '\n'); };
// Seule ligne autorisée dans le journal public : un message fixe, sans donnée (aucun bien, montant, nom ni texte d'écran).
export const journalPublic = (message) => console.log(message);
// « 21/08/2026 » ou « 2026-08-21 » → « 2026-08 »
const MOIS = ['janv', 'f[ée]v', 'mars', 'avr', 'mai', 'juin', 'juil', 'ao[ûu]', 'sept', 'oct', 'nov', 'd[ée]c'];
export function moisDe(texte) {
  const t = String(texte || '');
  let m = /(\d{2})\/(\d{2})\/(20\d\d)/.exec(t); if (m) return `${m[3]}-${m[2]}`;
  m = /(20\d\d)-(\d{2})(-\d{2})?/.exec(t); if (m) return `${m[1]}-${m[2]}`;
  for (let i = 0; i < 12; i++) { const r = new RegExp(MOIS[i] + '[a-zéû.]*\\s+(20\\d\\d)', 'i').exec(t); if (r) return `${r[1]}-${String(i + 1).padStart(2, '0')}`; }
  m = /\b(0[1-9]|1[0-2])[-_/](20\d\d)\b/.exec(t); if (m) return `${m[2]}-${m[1]}`;
  return null;
}
export async function comptesDuCoffre(site) {
  const r = await fetch(`${QG}?op=lmnp-identifiants&site=${site}`, { headers: { Authorization: 'Bearer ' + await jeton() } });
  if (!r.ok) throw new Error('Mon QG (accès) ' + r.status);
  const d = await r.json();
  if (d.erreur) throw new Error('Mon QG (accès) ' + d.erreur); // D482 : coffre illisible n'est pas « aucun accès »
  return d.comptes || [];
}

// Bilan de fin de passage, affiché dans l'onglet « Collecte » de l'outil LMNP (jamais bloquant) ; rend faux si Mon QG ne l'a pas enregistré (D482)
export async function envoyerBilan(site, b) {
  try {
    const r = await fetch(`${QG}?op=lmnp-robot-bilan`, { method: 'POST', headers: { Authorization: 'Bearer ' + await jeton(), 'Content-Type': 'application/json' }, body: JSON.stringify({ site, an: new Date().getFullYear(), ...b }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.ok) throw new Error(`Mon QG ${r.status} ${d.erreur || d.error || ''}`);
    return true;
  } catch (e) { log('bilan non envoyé : ' + e.message); return false; }
}
