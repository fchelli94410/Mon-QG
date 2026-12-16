// D284 (16/12/2026) : connexion à Trade Republic (app.traderepublic.com) par le robot du PC : numéro de téléphone puis code secret à
// 4 chiffres du coffre, puis validation de Franck sur son téléphone (2 min au plus). Lecture seule. Page du numéro lue le
// 16/12/2026 ; celle du code n'a pas encore été vue : le code n'est tapé que dans 4 cases ou 1 champ, sinon arrêt, rien envoyé.
import { validationTelephone } from './seance.mjs';

export const CHAMP_TR = 'input[name=username][type=tel]';
/** Numéro français sans indicatif (9 chiffres), ou null. */
export const numeroTr = (t) => String(t || '').replace(/[\s.()-]/g, '').match(/^(?:\+33|0033|33|0)([1-9]\d{8})$/)?.[1] || null;
/** Connecté = sur le site, hors de la page de connexion, sans champ du numéro. */
export const connecteTr = async (page) => /^https:\/\/app\.traderepublic\.com\/(?!login)\w/.test(page.url()) && !(await page.locator(CHAMP_TR).count());

export async function connecterTr(page, s, fin, acces, { refuserCookies, permis }) {
  let mode = 'numéro et code du coffre';
  await page.goto(s.connexion, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(10000);
  await refuserCookies(page);
  if (await connecteTr(page)) return { resultat: 'deja', mode: 'session gardée dans le profil du robot' };
  const champ = page.locator(CHAMP_TR).first(), numero = numeroTr(acces.identifiant);
  if (!(await champ.isVisible().catch(() => false))) return { resultat: 'page', mode: `${mode} ; champ du numéro introuvable (rien saisi)` };
  if (!numero || !/^\d{4}$/.test(acces.motDePasse || '')) return { resultat: 'absent', mode: 'numéro de téléphone français ou code à 4 chiffres absent du coffre' };
  if (!(await page.getByText('+33', { exact: true }).count())) return { resultat: 'page', mode: 'indicatif +33 pas affiché (rien saisi)' };
  if (!permis(page.url())) return { resultat: 'page', mode: 'page hors du domaine du site : rien saisi' };
  await champ.fill(numero);
  await page.getByRole('button', { name: 'Continuer', exact: true }).click({ timeout: 10000 });
  await page.waitForTimeout(5000);
  const cases = page.locator(`input:visible:not(${CHAMP_TR})`), n = await cases.count();
  if (!permis(page.url()) || ![1, 4].includes(n)) return { resultat: 'page', mode: `${mode} ; page du code pas reconnue, ${n} champ(s) (code pas tapé)` };
  await cases.first().click({ timeout: 5000 });
  await page.keyboard.type(acces.motDePasse, { delay: 200 });
  acces = null;
  await page.waitForTimeout(5000);
  mode += ' + validation de Franck sur son téléphone';
  return (await validationTelephone(page, connecteTr, fin)) ? { resultat: 'seul', mode } : { resultat: 'code', mode: `${mode} pas vue en 2 min` };
}
