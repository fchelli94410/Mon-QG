// D215 (15/12/2026) : connexion à bunq (web.bunq.com) par le robot du PC. Pas de bouton sur la page : l'adresse se valide par
// Entrée, puis le code à 6 chiffres du coffre est tapé dans un champ caché ; bunq demande ensuite la validation de Franck dans
// son appli (2 min au plus). Lecture seule. Ni l'adresse ni le code ne vont dans le journal.
import { validationTelephone } from './seance.mjs';

export const CHAMP_BUNQ = '#sessionCreate__input--pointer';
/** Connecté = adresse d'un espace (« /user/ ») et plus aucun champ de connexion. */
export const connecteBunq = async (page) => /\/user\//.test(page.url()) && !(await page.locator(`${CHAMP_BUNQ}, input[name=code]`).count());

export async function connecterBunq(page, s, fin, acces, { refuserCookies, permis }) {
  let mode = 'adresse et code du coffre';
  await page.goto(s.connexion, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(6000);
  await refuserCookies(page);
  await page.getByRole('button', { name: /^Rejeter les cookies/i }).first().click({ timeout: 3000 }).catch(() => {});
  if (await connecteBunq(page)) return { resultat: 'deja', mode: 'session gardée dans le profil du robot' };
  // D281 : « Tu te connectes depuis un nouvel appareil » : bunq veut un selfie ; le robot ne clique pas, c'est à Franck
  if (await page.getByText(/V[ée]rifier mon identit[ée]/i).first().isVisible().catch(() => false)) return { resultat: 'code', mode: 'bunq demande un selfie (« Vérifier mon identité ») : rien saisi, rien cliqué' };
  const champ = page.locator(CHAMP_BUNQ).first();
  if (!(await champ.isVisible().catch(() => false))) return { resultat: 'page', mode: `${mode} ; champ de l'adresse introuvable (rien saisi)` };
  if (!/^\d{6}$/.test(acces.motDePasse || '')) return { resultat: 'absent', mode: 'code à 6 chiffres absent du coffre' };
  if (!permis(page.url())) return { resultat: 'page', mode: 'page hors du domaine du site : rien saisi' };
  await champ.fill(acces.identifiant);
  await champ.press('Enter');
  await page.waitForTimeout(4000);
  if (!permis(page.url()) || !(await page.locator('input[name=code]').count())) return { resultat: 'page', mode: `${mode} ; champ du code introuvable (code pas tapé)` };
  await page.locator('input[name=code]').first().evaluate((e) => e.focus());
  await page.keyboard.type(acces.motDePasse, { delay: 150 });
  acces = null;
  await page.waitForTimeout(5000);
  mode += ' + validation de Franck dans l’appli bunq';
  return (await validationTelephone(page, connecteBunq, fin)) ? { resultat: 'seul', mode } : { resultat: 'code', mode: `${mode} pas vue en 2 min` };
}
