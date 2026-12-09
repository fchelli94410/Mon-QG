// MES2, compteur T6 (« écran pas chargé » : 0 tâche cachée sur l'accueil ; cadrage § 5, ECR2 ; décision C93).
// Étape du robot de nuit memoire.yml (dernier passage du jour), PAS un nouveau robot : ouvre l'accueil EN LIGNE dans Chromium,
// téléphone 390 × 844, texte à 100, 150 et 200 % (réglage de l'appli qg_reglages, ECR15), compare les tâches de la vue jour
// (réponse /api/home?op=coeur&vue=jour lue par la page elle-même) aux lignes visibles et entières, après avoir déplié
// « En retard (n) » et « Voir les N autres » comme le ferait l'utilisateur (un pli annoncé par un bouton visible n'est pas caché).
// Lecture seule : session robot qg_lecture (secret ROBOT_LECTURE, jamais affiché ; le serveur refuse toute écriture) ; ici,
// toute requête autre que GET est coupée et le tri des mails n'est jamais lancé. Sortie : un JSON de COMPTES seulement
// (jamais un titre ni un identifiant), écrit dans le fichier donné en argument, puis transmis à op=garde&quoi=mesures&t6=….
// Sans secret, sans écran ou sans taille appliquée : { erreur } → T6 reste « non mesuré » (ok null), jamais un faux zéro.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

export const TAILLES_T6 = [100, 150, 200];

/**
 * Comptage pur : tâches de la vue jour face aux lignes de l'écran.
 * @param {Array<string|number>} ids identifiants des tâches de la vue jour (lignes)
 * @param {Array<{ id: string, visible: boolean, entiere: boolean, titreReplie?: boolean }>} lignes lignes mesurées à l'écran
 * @returns {{ taches: number, cachees: number, coupees: number, titres_replies: number }}
 *   cachees = absente de l'écran ou invisible même dépliée ; coupees = visible mais qui sort de l'écran (ligne ou titre) ;
 *   titres_replies = titre sur 1 ou 2 lignes qui se lit en entier en touchant la ligne (ECR9, modèle Things) : compté à part, pas dans T6.
 */
export function compterT6(ids, lignes) {
  const vues = new Map();
  for (const l of lignes || []) if (l && l.id != null && !vues.has(String(l.id))) vues.set(String(l.id), l);
  const uniques = [...new Set((ids || []).map(String))];
  let cachees = 0, coupees = 0, replies = 0;
  for (const id of uniques) {
    const l = vues.get(id);
    if (!l || !l.visible) { cachees++; continue; }
    if (!l.entiere) coupees++;
    if (l.titreReplie) replies++;
  }
  return { taches: uniques.length, cachees, coupees, titres_replies: replies };
}

/** Mesure dans la page (exécutée par Chromium) : chaque ligne de tâche, amenée à l'écran une à une. */
function mesurerLignes() {
  const larg = innerWidth, haut = innerHeight;
  return [...document.querySelectorAll('.a4 .afaire-liste > .tache[data-id]')].map((el) => {
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect(), s = getComputedStyle(el), t = el.querySelector('.t');
    const rt = t ? t.getBoundingClientRect() : null;
    const visible = el.getClientRects().length > 0 && !el.closest('[hidden]') && s.visibility !== 'hidden' && Number(s.opacity) > 0.05 && r.height > 1 && !!t && rt.height > 1;
    const entiere = visible && r.left >= -0.5 && r.right <= larg + 0.5 && r.height <= haut && rt.right <= larg + 0.5 && t.scrollWidth <= t.clientWidth + 1;
    return { id: el.dataset.id, visible, entiere, titreReplie: !!t && t.scrollHeight > t.clientHeight + 1 };
  });
}

/** Une taille de texte : ouvre l'accueil, déplie, mesure. @returns {Promise<{ jour: string, base: number, compte: ReturnType<typeof compterT6> }>} */
async function uneTaille(navigateur, BASE, cookie, taille) {
  const ctx = await navigateur.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'fr-FR', timezoneId: 'Europe/Paris', serviceWorkers: 'block' });
  try {
    await ctx.addCookies([{ name: 'qg_lecture', value: cookie, url: BASE }]);
    await ctx.addInitScript((t) => { localStorage.setItem('qg_reglages', JSON.stringify(t > 100 ? { taille: t } : {})); }, taille);
    await ctx.route('**/*', (route) => {
      const req = route.request();
      if (!req.url().startsWith(BASE)) return route.continue();
      if (req.method() !== 'GET' && req.method() !== 'HEAD') return route.abort(); // lecture seule
      if (/\/api\/tri\b/.test(req.url())) return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }); // le tri écrit : jamais
      return route.continue();
    });
    const p = await ctx.newPage();
    let vue = null, code = 0;
    p.on('response', async (r) => {
      const u = r.url();
      if (!u.startsWith(BASE + '/api/home') || !/[?&]op=coeur\b/.test(u) || !/[?&]vue=jour\b/.test(u) || r.request().method() !== 'GET') return;
      code = r.status();
      if (r.ok()) vue = await r.json().catch(() => null); // la dernière vue lue par la page fait foi
    });
    await p.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 45000 });
    await p.waitForSelector('#contenu .a4 .journee', { timeout: 45000 }).catch(() => {});
    await p.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
    await p.waitForTimeout(1500);
    if (!vue || !Array.isArray(vue.lignes)) throw new Error(`vue jour pas lue par l’accueil (code ${code || 'aucun'})`);
    if (!(await p.$('#contenu .a4 .journee'))) throw new Error('accueil pas affiché');
    // déplier comme l'utilisateur : seulement par un bouton visible (un pli sans bouton reste caché, donc compté)
    const retardFerme = await p.$('.a4 .retard-liste[hidden]');
    if (retardFerme) await p.click('.a4 [data-retard-bascule]', { timeout: 5000 }).catch(() => {});
    if (await p.$('.a4 [data-voir-plus]')) await p.click('.a4 [data-voir-plus]', { timeout: 5000 }).catch(() => {});
    await p.waitForTimeout(500);
    const lignes = await p.evaluate(mesurerLignes);
    const base = await p.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    return { jour: String(vue.aujourdhui || ''), base, compte: compterT6(vue.lignes.map((l) => l.id), lignes) };
  } finally { await ctx.close(); }
}

/** Les 3 tailles ; résultat prêt pour le serveur (comptes seulement). */
export async function mesurerT6({ BASE = process.env.QG_URL || 'https://mon-qg.vercel.app', secret = process.env.ROBOT_LECTURE || '' } = {}) {
  if (secret.length < 32) return { erreur: 'secret ROBOT_LECTURE absent du robot GitHub : accueil pas ouvert' };
  let pw;
  try { pw = await import('playwright'); } catch { return { erreur: 'navigateur (Playwright) absent du robot' }; }
  const cookie = crypto.createHmac('sha256', secret).update('mon-qg-lecture-v1').digest('hex');
  const navigateur = await pw.chromium.launch();
  try {
    const par_taille = {}, jours = new Set(), bases = [];
    for (const taille of TAILLES_T6) {
      const m = await uneTaille(navigateur, BASE, cookie, taille);
      par_taille[taille] = m.compte; jours.add(m.jour); bases.push(m.base);
    }
    // le réglage de taille doit avoir agi, sinon les 3 mesures n'en font qu'une (faux vert interdit)
    if (!(bases[1] > bases[0] && bases[2] > bases[1])) return { erreur: `taille du texte pas appliquée (base ${bases.join(', ')} px)` };
    if (jours.size !== 1) return { erreur: 'la journée a changé pendant la mesure' };
    return { jour: [...jours][0], ecran: '390x844', par_taille };
  } catch (e) {
    return { erreur: `mesure d’écran impossible : ${String(e.message || e).slice(0, 160)}` };
  } finally { await Promise.race([navigateur.close(), new Promise((ok) => setTimeout(ok, 10000).unref())]); } // fermeture bornée (vue bloquée sous Windows)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = await mesurerT6();
  const sortie = process.argv[2] || 't6.json';
  fs.writeFileSync(sortie, JSON.stringify(r));
  console.log('T6 : ' + JSON.stringify(r)); // comptes seulement, jamais un titre
  process.exit(0);
}
