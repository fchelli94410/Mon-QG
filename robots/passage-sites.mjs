// Moteur des robots des sites LMNP (robots/sites.mjs : une fiche par site). D482 (23/12/2026) : un site ouvert qui n'a ni pris ni
// reconnu aucun document finit en erreur, et un mot de passe refusé n'est plus essayé avant une nouvelle saisie dans l'appli (ou le
// bouton « Tester » pressé par Franck). Tout ce qui touche au réseau est donné par `outils` : le test passe un faux Mon QG.
import fs from 'node:fs';
import { finDeCompte, accesRefuse } from '../api/_collecte_voyants.js';

// refus écrit en toutes lettres (certains sites cachent alors le champ du mot de passe)
const REFUS = /(identifiants?|mot de passe|e-?mail)[^.\n]{0,40}(incorrects?|erron[ée]s?|invalides?|non reconnus?)|compte (bloqu[ée]|verrouill[ée])/i;
const DOUBLE_AUTH = /code (de v[ée]rification|de s[ée]curit[ée]|à usage unique|re[çc]u)|double authentification|v[ée]rifi(ez|er) votre identit[ée]|saisissez le code|envoy[ée] par sms|captcha|je ne suis pas un robot/i;
const CHAMP_ID = 'input[autocomplete=username], input[type=email], input[name*=login i], input[name*=user i], input[name*=ident i], input[name*=mail i], input[id*=login i], input[id*=user i], input[id*=ident i], input[id*=mail i], input[type=tel], input[type=text]';
const CHAMP_MDP = 'input[type=password]';

// 26/11 : bannières Didomi (Orange, SFR) et OneTrust reconnues par leur identifiant, aussi dans les cadres (iframes)
const REFUS_COOKIES = '#didomi-notice-disagree-button, #onetrust-reject-all-handler, button[id*="reject" i], button[id*="refus" i], [data-testid*="reject" i]';
async function fermerCookies(page) {
  for (const f of [page, ...page.frames()]) {
    const r = f.locator(REFUS_COOKIES).first();
    if (await r.count().catch(() => 0) && await r.isVisible().catch(() => false)) { await r.click({ force: true }).catch(() => {}); await page.waitForTimeout(700); return; }
  }
  for (const t of [/continuer sans accepter/i, /tout refuser/i, /refuser/i, /tout accepter/i, /accepter/i, /j.accepte/i, /ok/i]) {
    const b = page.getByRole('button', { name: t }).first();
    if (await b.count() && await b.isVisible().catch(() => false)) { await b.click({ force: true }).catch(() => {}); await page.waitForTimeout(500); return; }
  }
}
// 26/11 (RED : « locator.fill: Timeout ») : on essaie chaque champ visible et modifiable, le plus précis d'abord,
// dans la page puis dans ses cadres ; un champ qui refuse la saisie est sauté (pas d'attente de 30 s)
async function remplir(page, selecteur, valeur) {
  await page.waitForSelector(selecteur.split(', ').slice(0, 6).join(', '), { timeout: 8000 }).catch(() => {});
  for (const f of [page, ...page.frames()]) {
    const champs = f.locator(selecteur).filter({ visible: true });
    const n = Math.min(await champs.count().catch(() => 0), 6);
    for (let i = 0; i < n; i++) {
      const champ = champs.nth(i);
      if (!(await champ.isEditable().catch(() => false))) continue;
      try { await champ.click({ force: true, timeout: 3000 }); await champ.fill('', { timeout: 3000 }); await champ.type(valeur, { delay: 20, timeout: 15000 }); return true; } catch { /* champ suivant */ }
    }
  }
  return false;
}
// bouton de validation (« Continuer », « Se connecter », « Valider ») plutôt que la touche Entrée, souvent ignorée
async function valider(page) {
  await fermerCookies(page);
  const b = page.getByRole('button', { name: /^(continuer|suivant|se connecter|connexion|valider|je me connecte|m.identifier|s.identifier)$/i }).filter({ visible: true }).first();
  if (await b.count().catch(() => 0)) await b.click({ force: true }).catch(() => page.keyboard.press('Enter'));
  else await page.keyboard.press('Enter');
}
async function reperer(page, site, log) {
  const el = await page.locator('a, button').evaluateAll((els) => els.map((e) => `${(e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 40)}${e.getAttribute('href') ? ' → ' + e.getAttribute('href').slice(0, 80) : ''}`).filter((x) => x.length > 1).slice(0, 70)).catch(() => []);
  log(`  [${site}] page ${page.url()} — ${el.join(' ; ').slice(0, 1500)}`);
}

/**
 * Connexion au site. suivi.traite = vrai dès que le mot de passe part ou qu'un code est demandé : plus de nouvel essai le lendemain ;
 * suivi.code = un code est demandé : pas de nouvel essai avant le prochain passage prévu, même dans une fenêtre de plusieurs jours ;
 * suivi.refus = le site a refusé : plus aucun essai avant une nouvelle saisie (D482).
 */
export async function connexion(page, fiche, c, suivi) {
  await page.goto(fiche.login, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500); await fermerCookies(page);
  if (!(await remplir(page, CHAMP_ID, c.identifiant))) throw new Error("champ identifiant introuvable");
  if (fiche.deuxEtapes || !(await page.locator(CHAMP_MDP).filter({ visible: true }).count())) {
    await valider(page); await page.waitForTimeout(3500);
  }
  await fermerCookies(page);
  if (!(await remplir(page, CHAMP_MDP, c.motdepasse))) {
    if (DOUBLE_AUTH.test(await page.locator('body').innerText().catch(() => ''))) { suivi.traite = suivi.code = true; throw new Error('double authentification demandée : robot impossible pour ce site'); }
    throw new Error('champ mot de passe introuvable');
  }
  suivi.traite = true; // le mot de passe part : cet essai compte
  await valider(page);
  await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(3000);
  const texte = await page.locator('body').innerText().catch(() => '');
  if (DOUBLE_AUTH.test(texte)) { suivi.code = true; throw new Error('double authentification demandée : robot impossible pour ce site'); }
  if (REFUS.test(texte) || await page.locator(CHAMP_MDP).filter({ visible: true }).count()) { suivi.refus = true; throw new Error('connexion refusée (mot de passe ?) — ' + texte.replace(/\s+/g, ' ').slice(0, 200)); }
}

/** Documents d'une page : compte b.ranges, b.deja, b.recus (reçus et gardés par le filtre du site), b.rates (vrai document pas reçu ou pas déposé). */
export async function telecharger(page, site, fiche, noms, b, { log, moisDe, deposer, TRACES }) {
  const boutons = page.locator('a[href$=".pdf" i], a[href*=".pdf?" i], a[href$=".csv" i], a:has-text("PDF"), button:has-text("PDF"), a:has-text("Télécharger"), button:has-text("Télécharger"), [aria-label*="élécharg"], [title*="élécharg"]');
  const n = Math.min(await boutons.count(), 40);
  log(`  [${site}] ${n} document(s) proposé(s)`);
  for (let i = 0; i < n; i++) {
    const bouton = boutons.nth(i);
    if (!(await bouton.isVisible().catch(() => false))) continue; // D482 : bouton caché : un clic échouerait toujours
    const ligne = await bouton.evaluate((el) => (el.closest('tr, li, article, [class*="row"], [class*="card"], [class*="item"]') || el.parentElement).innerText).catch(() => '');
    let recu = false;
    try {
      const quoi = await Promise.race([
        page.waitForEvent('download', { timeout: 20000 }).then((d) => ({ d })),
        page.context().waitForEvent('page', { timeout: 20000 }).then((p) => ({ p })),
        bouton.click({ force: true }).then(() => new Promise(() => {}))
      ]);
      let nom, chemin;
      if (quoi.d) { nom = quoi.d.suggestedFilename(); chemin = await quoi.d.path(); }
      else { await quoi.p.waitForLoadState().catch(() => {}); const u = quoi.p.url(); nom = decodeURIComponent(u.split('/').pop().split('?')[0] || 'document.pdf'); chemin = `${TRACES}/tmp-${site}-${i}`; fs.writeFileSync(chemin, await (await page.context().request.get(u)).body()); await quoi.p.close(); }
      const texte = `${ligne} ${nom}`;
      if (fiche.garder && !fiche.garder.test(texte)) continue;
      recu = true; b.recus++;
      const ext = (/\.([a-z0-9]{2,4})$/i.exec(nom) || [, 'pdf'])[1].toLowerCase();
      const ref = nom.replace(/\.[a-z0-9]+$/i, '').slice(0, 50);
      if (noms.some((x) => x.includes(`(${ref})`))) { b.deja++; continue; }
      const mois = moisDe(ligne) || moisDe(nom);
      const bien = typeof fiche.bien === 'function' ? fiche.bien(texte) : fiche.bien;
      if (!mois || !bien) { log(`  [${site}] « ${nom} » : ${!mois ? 'date' : 'bien'} introuvable, pas rangé`); continue; }
      const r = await deposer({ bien, type: typeof fiche.type === 'function' ? fiche.type(texte) : fiche.type, date: mois, ref, ext, contenu: fs.readFileSync(chemin).toString('base64') });
      if (r.deja) b.deja++; else { b.ranges++; noms.push(r.nom); log(`  [${site}] rangé : ${r.nom}`); }
    } catch (e) {
      // D482 : raté = un document déjà reçu, ou une ligne qui a les mots des documents de ce site ; « Télécharger l'application » ne compte pas
      if (recu || ((fiche.garder || fiche.liens || /(?!)/).test(ligne))) b.rates++;
      log(`  [${site}] document ${i + 1} : ${e.message}`);
    }
  }
}

/**
 * Passe les sites l'un après l'autre et envoie le bilan de chacun. Rend vrai si un site est en échec (le passage finit alors en rouge).
 * Pause, absence d'accès, pièce déjà trouvée ou aucune pièce attendue : pas un échec.
 * @param {{ fiches: Record<string, any>, nouvelleSession: () => Promise<any>, outils: any, parFranck?: boolean, auj: string, an: number, biensSites: string[], connecter?: typeof connexion }} o
 */
export async function passerLesSites({ fiches, nouvelleSession, outils, parFranck = false, auj, an, biensSites, connecter = connexion }) {
  const { dejaRanges, log, comptesDuCoffre, envoyerBilan, lireMarques, verrou } = outils;
  let echec = false, marques;
  const fini = async (site, b, enEchec) => { if (enEchec) echec = true; if (!(await envoyerBilan(site, b))) { echec = true; log(`[${site}] bilan pas enregistré par Mon QG`); } };
  const resume = [];
  for (const [site, fiche] of Object.entries(fiches)) {
    if (fiche.enPause) { log(`[${site}] en pause : ${fiche.enPause}`); await fini(site, { ranges: 0, deja: 0, erreur: `en pause : ${fiche.enPause}` }, false); continue; } // D207 : même au bouton « Tester »
    const v = await verrou(site, auj, dejaRanges, parFranck); // D288 : fouiller avant d'ouvrir
    log(`[${site}] ${v.ouvrir ? 'à ouvrir' : 'SITE PAS OUVERT'} : ${v.erreur || v.raison}`);
    if (!v.ouvrir) { if (v.erreur || v.trouve) await fini(site, { ranges: 0, deja: v.trouve ? 1 : 0, erreur: v.erreur || '' }, !!v.erreur); continue; }
    // D482 : refus déjà notés, relus ici (juste avant la connexion) : vaut aussi quand l'agenda est en panne ou le robot lancé à la main
    if (!parFranck && marques === undefined) marques = await lireMarques();
    if (!parFranck && !marques) { await fini(site, { erreur: 'refus déjà notés illisibles : site pas ouvert' }, true); continue; }
    let comptes, noms;
    try {
      comptes = await comptesDuCoffre(site);
      const biens = typeof fiche.bien === 'string' ? [fiche.bien] : biensSites;
      if (comptes.length) noms = (await Promise.all(biens.map((b) => dejaRanges(b, an)))).flat(); // illisible = erreur, jamais un dossier vide
    } catch (e) { log(`[${site}] pas ouvert : ${e.message}`); await fini(site, { erreur: `site pas ouvert : ${e.message}` }, true); continue; }
    if (!comptes.length) { log(`[${site}] pas d'accès enregistré : sauté`); await fini(site, { sansAcces: true }, false); continue; }
    const b = { ranges: 0, deja: 0, pasRanges: 0, rates: 0, traite: false, code: false, acces: {} }, erreurs = [], refusees = new Set();
    for (const c of comptes) {
      const refuse = parFranck ? null : accesRefuse(((marques || {})[site] || {}).acces, c);
      if (refuse) { b.traite = true; erreurs.push(`mot de passe refusé le ${refuse.slice(0, 10).split('-').reverse().join('/')} : à ressaisir, aucun nouvel essai`); log(`[${site}] refus déjà noté : pas de connexion`); continue; }
      const memes = JSON.stringify([c.identifiant, c.motdepasse]); // jamais écrit ni envoyé
      if (refusees.has(memes)) { b.acces[c.bien] = 'refus'; log(`[${site}] mêmes identifiants que le compte refusé : pas de second essai`); continue; }
      const p = { ranges: 0, deja: 0, recus: 0, rates: 0 }, suivi = { traite: false, code: false, refus: false };
      let ctx = null, erreur = '';
      try {
        ctx = await nouvelleSession();
        const page = await ctx.newPage();
        log(`— ${site} : connexion`);
        await connecter(page, fiche, c, suivi);
        b.acces[c.bien] = 'ok';
        await reperer(page, site, log);
        for (const u of fiche.pages) { await page.goto(u, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {}); await page.waitForTimeout(2500); await reperer(page, site, log); await telecharger(page, site, fiche, noms, p, outils); }
        if (fiche.liens) {
          const liens = page.getByRole('link', { name: fiche.liens });
          const k = Math.min(await liens.count(), 4);
          for (let i = 0; i < k; i++) { await liens.nth(i).click({ force: true }).catch(() => {}); await page.waitForLoadState('networkidle').catch(() => {}); await page.waitForTimeout(2000); await reperer(page, site, log); await telecharger(page, site, fiche, noms, p, outils); }
        }
      } catch (e) { erreur = e.message; }
      if (ctx) await ctx.close().catch(() => {});
      b.traite = b.traite || suivi.traite; b.code = b.code || suivi.code;
      if (suivi.refus) { b.acces[c.bien] = 'refus'; refusees.add(memes); await envoyerBilan(site, { ...b, erreur }); } // noté tout de suite : un passage coupé ensuite ne le perd pas
      erreur = finDeCompte({ ...p, erreur });
      if (erreur) { erreurs.push(erreur); log(`[${site}] ${erreur}`); }
      b.ranges += p.ranges; b.deja += p.deja; b.rates += p.rates; b.pasRanges += Math.max(0, p.recus - p.ranges - p.deja);
    }
    await fini(site, { ...b, erreur: erreurs.join(' ; ') }, erreurs.length > 0);
    resume.push(`${site} ${b.ranges} rangé(s), ${b.deja} déjà là${erreurs.length ? ' — ' + erreurs.join(' ; ').slice(0, 80) : ''}`);
  }
  log('Bilan : ' + (resume.join(' | ') || 'aucun site avec accès'));
  return echec;
}
