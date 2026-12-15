// D215 (15/12/2026) : connexion à Société Générale par le robot du PC. Le pavé est une image (4 × 4 cases, chiffres mélangés à
// chaque fois) : chaque case est comparée au dessin connu des 10 chiffres. Rien n'est tapé si les 10 ne sont pas reconnus, rien
// n'est envoyé si le site ne dit pas « 6 chiffres ». Lecture seule. Ni l'identifiant ni le code ne vont dans le journal.
import crypto from 'node:crypto';
import { validationTelephone } from './seance.mjs';

const LARGEUR = 60; // une case du pavé, en points
const DESSINS = { '8332b038a5': '0', '999fa4f45e': '1', df3ea878a4: '2', '06a1e53ee3': '3', a62bc5cb36: '4', '21b3224863': '5', a2bdae6dcb: '6', b2f020e25c: '7', '3c2db23c7a': '8', '2a47456ab2': '9' };

/** Empreinte du dessin d'une case (suite de 0 et de 1, 60 par ligne), sans ses marges ; null si la case est vide. */
export function empreinte(points) {
  let x0 = LARGEUR, x1 = -1, y0 = Infinity, y1 = -1;
  for (let i = points.indexOf('1'); i >= 0; i = points.indexOf('1', i + 1)) { const x = i % LARGEUR, y = (i - x) / LARGEUR; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0) return null;
  const l = []; for (let y = y0; y <= y1; y++) l.push(points.slice(y * LARGEUR + x0, y * LARGEUR + x1 + 1));
  return crypto.createHash('sha1').update(l.join('/')).digest('hex').slice(0, 10);
}
/** Case de chaque chiffre { '0': 2, … }, ou null si les 10 chiffres ne sont pas tous reconnus, une seule fois chacun. */
export function lirePave(cases, dessins = DESSINS) {
  const ou = {};
  for (const [i, c] of (cases || []).entries()) {
    const e = empreinte(c); if (!e) continue;
    const ch = dessins[e]; if (ch === undefined || ou[ch] !== undefined) return null;
    ou[ch] = i;
  }
  return Object.keys(ou).length === 10 ? ou : null;
}

/** Identifiant gardé par le site, en clair ou masqué (« ******78 ») : même longueur, au moins 2 chiffres lisibles, tous au bon endroit. */
export const memeIdentifiant = (montre, garde) => String(montre).length === String(garde).length && String(montre).replace(/\D/g, '').length >= 2 && [...String(montre)].every((c, i) => c === '*' || c === garde[i]);

const casesDe = (page) => page.evaluate(() => {
  const g = document.querySelector('#img_clavier'), k = document.createElement('canvas'); k.width = g.naturalWidth; k.height = g.naturalHeight;
  const x = k.getContext('2d'); x.drawImage(g, 0, 0); const L = k.width / 4, H = k.height / 4, out = [];
  for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) { const d = x.getImageData(b * L, a * H, L, H).data; let s = ''; for (let q = 0; q < d.length; q += 4) s += d[q + 3] > 128 && (d[q] * 3 + d[q + 1] * 6 + d[q + 2]) / 10 < 140 ? '1' : '0'; out.push(s); }
  return out;
});
/** Connecté = plus de pavé ni d'identifiant à l'écran, et un bouton ou lien de déconnexion sur la page. */
export const connecteSg = async (page) => !(await page.locator('#codeSecret:visible, #user_id:visible').count()) && /d[ée]connexion|se d[ée]connecter/i.test(await page.evaluate(() => `${document.body.innerText} ${[...document.querySelectorAll('[aria-label],[title]')].map((e) => `${e.getAttribute('aria-label') || ''} ${e.title || ''}`).join(' ')}`));

export async function connecterSg(page, s, fin, acces, { refuserCookies, permis }) {
  let mode = 'identifiant et code du coffre, pavé en image lu par le robot';
  await page.goto(s.connexion, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(7000);
  await refuserCookies(page);
  const champ = page.locator('#user_id').first();
  if (!(await champ.isVisible().catch(() => false))) return { resultat: 'page', mode: `${mode} ; champ de l'identifiant introuvable (rien saisi)` };
  if (!/^\d{6}$/.test(acces.motDePasse || '')) return { resultat: 'absent', mode: 'code à 6 chiffres absent du coffre' };
  if (!permis(page.url())) return { resultat: 'page', mode: 'page hors du domaine du site : rien saisi' };
  if (await champ.isDisabled()) { if (!memeIdentifiant(await champ.inputValue(), acces.identifiant)) return { resultat: 'page', mode: 'identifiant gardé par le site différent de celui du coffre (rien saisi)' }; }
  else { await champ.fill(acces.identifiant); await page.locator('#btn-validate').click({ timeout: 10000 }); }
  await page.locator('#img_clavier').waitFor({ timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(1500);
  if (!permis(page.url())) return { resultat: 'page', mode: 'page hors du domaine du site : code pas tapé' };
  const ou = lirePave(await casesDe(page).catch(() => null));
  if (!ou) return { resultat: 'page', mode: 'pavé de chiffres pas reconnu en entier (rien tapé)' };
  for (const ch of acces.motDePasse) { await page.locator(`#hover_touche_${Math.floor(ou[ch] / 4) + 1}_${(ou[ch] % 4) + 1}`).click({ timeout: 5000 }); await page.waitForTimeout(250); }
  acces = null;
  if (!/\b6 chiffres renseign/.test((await page.locator('#codeSecret').getAttribute('aria-label').catch(() => '')) || '')) return { resultat: 'page', mode: 'le site ne compte pas 6 chiffres (rien envoyé)' };
  await page.locator('#btn-authent').click({ timeout: 10000 });
  await page.waitForTimeout(8000);
  if (await connecteSg(page)) return { resultat: 'seul', mode };
  const erreur = (await page.locator('#cv--error, #js-error').allInnerTexts().catch(() => [])).join(' ').replace(/\d{4,}/g, '#').trim().slice(0, 150);
  if (erreur) return { resultat: 'refuse', mode: `${mode} ; message du site : ${erreur}` };
  // pavé encore là sans message : compté comme refusé, jamais retenté chaque jour (trop d'essais bloquent le compte)
  if (await page.locator('#codeSecret:visible').count()) return { resultat: 'refuse', mode: `${mode} ; le pavé est resté à l'écran` };
  mode += ' + validation sur le téléphone de Franck';
  return (await validationTelephone(page, connecteSg, fin)) ? { resultat: 'seul', mode } : { resultat: 'code', mode: `${mode} pas vue en 2 min` };
}
