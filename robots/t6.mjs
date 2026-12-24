// MES2, compteur T6 (« écran pas chargé » : 0 tâche cachée sur l'accueil ; cadrage § 5, ECR2 ; décision C93).
// Job « ecran-t6 » du robot de nuit memoire.yml (après les compteurs), PAS un nouveau robot : ouvre l'accueil EN LIGNE dans
// Chromium, téléphone 390 × 844, texte à 100, 150 et 200 % (réglage de l'appli qg_reglages, ECR15), et compare les tâches de la
// vue jour aux lignes visibles et entières, après avoir déplié « En retard (n) » et « Voir les N autres » par leur bouton
// visible (un pli annoncé par un bouton n'est pas caché ; un pli sans bouton l'est).
// Lecture pure : la vue jour vient de l'op robot « vue-jour-lecture » (jeton GitHub OIDC, aucun secret ; ni synchro, ni tri ni
// planifier des questions côté serveur) et elle est servie à la page ; toute autre requête de la page vers le serveur reçoit
// « {} » (rien n'y part), toute requête autre que GET vers un autre site est coupée. Sortie : un JSON de COMPTES seulement
// (jamais un titre ni un identifiant), écrit dans le fichier donné en argument, puis déposé par l'op mesures-nuit.
// Sans jeton, sans vue, sans écran ou sans taille appliquée : { erreur } → T6 reste « non mesuré » (ok null), jamais un faux zéro.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export const TAILLES_T6 = [100, 150, 200];

/**
 * Comptage pur : tâches de la vue jour face aux lignes de l'écran.
 * @param {Array<string|number>} ids identifiants des tâches de la vue jour (lignes)
 * @param {Array<{ id: string, visible: boolean, entiere: boolean, titreReplie?: boolean }>} lignes lignes jugées par etatLigne
 * @returns {{ taches: number, cachees: number, coupees: number, titres_replies: number }}
 *   cachees = absente de l'écran ou invisible même dépliée ; coupees = visible mais en partie hors de l'écran ou d'un cadre ;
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

const inter = (a, b) => ({ l: Math.max(a.l, b.l), t: Math.max(a.t, b.t), r: Math.min(a.r, b.r), b: Math.min(a.b, b.b) });
/**
 * Jugement pur d'une ligne d'après sa géométrie relevée dans la page (G1 de la relecture : jamais « visible » par défaut).
 * @param {{ id: string, montre: boolean, rect: any, cadres: any[], touche: boolean, toucheTitre: boolean, titre: any }} m
 *   montre : la ligne et tous ses parents affichés, visibles, opacité > 0,05 ; rect : boîte de la ligne ; cadres : boîtes des
 *   parents qui coupent ce qui dépasse (overflow non visible) et de la fenêtre ; touche / toucheTitre : le point au centre de la
 *   ligne et du titre tombe bien sur la ligne (rien par-dessus, pas de clip-path) ; titre : { r, sw, cw, sh, ch }.
 */
export function etatLigne(m) {
  const non = { id: m && m.id, visible: false, entiere: false, titreReplie: false };
  if (!m || !m.montre || !m.titre || !m.rect) return non;
  const vu = (m.cadres || []).reduce(inter, m.rect);
  if (vu.r - vu.l <= 1 || vu.b - vu.t <= 1 || !m.touche || !m.toucheTitre) return non;
  const entier = Math.abs(vu.l - m.rect.l) <= 0.5 && Math.abs(vu.r - m.rect.r) <= 0.5 && Math.abs(vu.t - m.rect.t) <= 0.5 && Math.abs(vu.b - m.rect.b) <= 0.5;
  const t = m.titre;
  return { id: m.id, visible: true, entiere: entier && t.sw <= t.cw + 1 && t.r <= (m.cadres || []).reduce((x, c) => Math.min(x, c.r), Infinity) + 0.5, titreReplie: t.sh > t.ch + 1 };
}

/** Relevé dans la page (exécuté par Chromium) : chaque ligne amenée au milieu de la FENÊTRE (jamais un cadre qui coupe). */
export function releverLignes() {
  const larg = innerWidth, haut = innerHeight;
  const boite = (r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom });
  const montre = (el) => {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (e.hidden || s.display === 'none' || s.visibility === 'hidden' || s.visibility === 'collapse' || Number(s.opacity) <= 0.05 || s.contentVisibility === 'hidden') return false;
    }
    return el.getClientRects().length > 0;
  };
  // limite (C93) : un calque en pointer-events:none n'est pas vu (elementsFromPoint l'ignore aussi)
  const tombeSur = (el, r) => {
    const x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2;
    if (x < 0 || y < 0 || x > larg || y > haut) return false;
    const h = document.elementFromPoint(x, y);
    return !!h && (h === el || el.contains(h));
  };
  return [...document.querySelectorAll('.a4 .afaire-liste > .tache[data-id]')].map((el) => {
    // un cadre qui défile (overflow auto/scroll) peut être défilé par l'utilisateur : on le défile ; un cadre qui coupe (hidden, clip) jamais
    for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (/(auto|scroll)/.test(s.overflowX + s.overflowY)) e.scrollTo({ top: e.scrollTop + el.getBoundingClientRect().top - e.getBoundingClientRect().top - (e.clientHeight - el.offsetHeight) / 2, behavior: 'instant' });
    }
    const r0 = el.getBoundingClientRect();
    window.scrollTo({ top: window.scrollY + r0.top - (haut - r0.height) / 2, behavior: 'instant' });
    const r = el.getBoundingClientRect(), t = el.querySelector('.t');
    const cadres = [{ l: 0, t: 0, r: larg, b: haut }];
    for (let e = el.parentElement; e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.overflowX !== 'visible' || s.overflowY !== 'visible') cadres.push(boite(e.getBoundingClientRect()));
    }
    const rt = t ? t.getBoundingClientRect() : null;
    return {
      id: el.dataset.id, montre: montre(el) && !!t && montre(t), rect: boite(r), cadres,
      touche: tombeSur(el, r), toucheTitre: !!t && tombeSur(el, rt),
      titre: t ? { r: rt.right, sw: t.scrollWidth, cw: t.clientWidth, sh: t.scrollHeight, ch: t.clientHeight } : null
    };
  });
}

/** Jeton GitHub (OIDC) masqué dans le journal. */
async function jetonGithub() {
  if (!process.env.ACTIONS_ID_TOKEN_REQUEST_URL) return '';
  const r = await fetch(process.env.ACTIONS_ID_TOKEN_REQUEST_URL + '&audience=mon-qg', { headers: { Authorization: 'bearer ' + process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN } });
  const v = (await r.json()).value || '';
  if (v) console.log('::add-mask::' + v);
  return v;
}

/** Attend que les lignes ne bougent plus (nombre et hauteur de page stables 1 s), 10 s au plus (F1). */
async function stable(p) {
  let avant = '', depuis = Date.now();
  const fin = Date.now() + 10000;
  while (Date.now() < fin) {
    const e = await p.evaluate(() => `${document.querySelectorAll('.a4 .afaire-liste > .tache').length}:${document.scrollingElement.scrollHeight}:${document.querySelectorAll('.a4 .arrive:not(.vu), .a4 .charge').length}`);
    if (e !== avant) { avant = e; depuis = Date.now(); } else if (Date.now() - depuis >= 1000) return;
    await p.waitForTimeout(200);
  }
}

/** Une taille de texte : l'accueil avec la vue donnée, déplié, relevé. */
async function uneTaille(navigateur, BASE, vue, taille) {
  const ctx = await navigateur.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'fr-FR', timezoneId: 'Europe/Paris', serviceWorkers: 'block' });
  try {
    await ctx.addInitScript((t) => { localStorage.setItem('qg_reglages', JSON.stringify(t > 100 ? { taille: t } : {})); }, taille);
    let servie = 0;
    await ctx.route('**/*', (route) => {
      const req = route.request(), u = req.url();
      if (req.method() !== 'GET' && req.method() !== 'HEAD') return route.abort(); // lecture seule, ici et vers les autres sites (F7)
      if (!u.startsWith(BASE + '/api/')) return route.continue();
      if (/[?&]op=coeur\b/.test(u) && /[?&]vue=jour\b/.test(u)) { servie++; return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(vue) }); }
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }); // rien d'autre ne part vers le serveur
    });
    const p = await ctx.newPage();
    await p.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 45000 });
    await p.waitForSelector('#contenu .a4 .journee', { timeout: 45000 }).catch(() => {});
    if (!servie || !(await p.$('#contenu .a4 .journee'))) throw new Error('accueil pas affiché');
    await stable(p);
    // déplier comme l'utilisateur : seulement par un bouton visible (un pli sans bouton reste caché, donc compté)
    if (await p.$('.a4 .retard-liste[hidden]')) await p.click('.a4 [data-retard-bascule]', { timeout: 5000 }).catch(() => {});
    if (await p.$('.a4 [data-voir-plus]')) await p.click('.a4 [data-voir-plus]', { timeout: 5000 }).catch(() => {});
    await stable(p);
    const releves = await p.evaluate(releverLignes);
    const base = await p.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    return { base, compte: compterT6(vue.lignes.map((l) => l.id), releves.map(etatLigne)) };
  } finally { await ctx.close(); }
}

/** Ce que le journal public de GitHub a le droit de dire (22/12, lot journaux-filtre-3) : le jour, des nombres, ou « pas mesuré ». Le
 * message d'erreur (il peut contenir un bout de la vue du jour) part seulement dans le fichier envoyé à Mon QG. @param {any} r */
export function journalT6(r) {
  if (!r || r.erreur) return 'pas mesuré (cause envoyée à l’appli, non affichée ici)';
  const n = (/** @type {any} */ x) => (Number.isInteger(x) ? x : '?'), p = r.par_taille || {};
  return `${/^\d{4}-\d\d-\d\d$/.test(String(r.jour)) ? r.jour : 'jour illisible'} ; ${TAILLES_T6.map((t) => { const c = p[t] || {}; return `${t} % : ${n(c.taches)} tâches, ${n(c.cachees)} cachées, ${n(c.coupees)} coupées, ${n(c.titres_replies)} titres repliés`; }).join(' ; ')}`;
}

/** Les 3 tailles ; résultat prêt pour le serveur (comptes seulement). */
export async function mesurerT6({ BASE = process.env.QG_SITE || 'https://mon-qg.vercel.app', lireVue = null } = {}) {
  let vue;
  try {
    if (lireVue) vue = await lireVue();
    else {
      const j = await jetonGithub();
      if (!j) return { erreur: 'jeton GitHub absent : accueil pas ouvert' };
      const r = await fetch(`${BASE}/api/home?op=vue-jour-lecture`, { headers: { Authorization: 'Bearer ' + j } });
      if (!r.ok) return { erreur: `vue jour pas lue (code ${r.status})` };
      vue = await r.json();
    }
  } catch (e) { return { erreur: `vue jour pas lue : ${String(e.message || e).slice(0, 120)}` }; }
  if (!vue || !Array.isArray(vue.lignes) || !/^\d{4}-\d\d-\d\d$/.test(String(vue.aujourdhui || ''))) return { erreur: 'vue jour illisible' };
  let pw;
  try { pw = await import('playwright'); } catch { return { erreur: 'navigateur (Playwright) absent du robot' }; }
  const navigateur = await pw.chromium.launch();
  try {
    const par_taille = {}, bases = [];
    for (const taille of TAILLES_T6) {
      const m = await uneTaille(navigateur, BASE, vue, taille);
      par_taille[taille] = m.compte; bases.push(m.base);
    }
    // le réglage de taille doit avoir agi, sinon les 3 mesures n'en font qu'une (faux vert interdit)
    if (!(bases[1] > bases[0] && bases[2] > bases[1])) return { erreur: `taille du texte pas appliquée (base ${bases.join(', ')} px)` };
    return { jour: vue.aujourdhui, ecran: '390x844', par_taille }; // le jour est celui de la vue mesurée (F2)
  } catch (e) {
    return { erreur: `mesure d’écran impossible : ${String(e.message || e).slice(0, 160)}` };
  } finally { await Promise.race([navigateur.close(), new Promise((ok) => setTimeout(ok, 10000).unref())]); } // fermeture bornée (vue bloquée sous Windows)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = await mesurerT6().catch((e) => ({ erreur: `mesure d’écran impossible : ${String((e && e.message) || e).slice(0, 160)}` }));
  fs.writeFileSync(process.argv[2] || 't6.json', JSON.stringify(r));
  console.log('T6 : ' + journalT6(r));
  process.exit(0);
}
