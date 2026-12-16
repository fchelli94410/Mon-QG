// Robots des sites LMNP (hors OHM, qui a son propre robot) : même moteur pour tous, une fiche par site.
// Accès saisis par Franck dans l'appli LMNP (onglet « Accès des robots »). Un site sans accès est sauté.
// Chaque passage écrit dans le journal la page vue (adresse, liens, boutons) : sert à régler une fiche la première fois.
// Sécurité : jamais de facture rangée sans bien sûr (sinon « Commun » pour les relevés de plateformes multi-biens).
import fs from 'node:fs';
import { chromium } from 'playwright';
import { dejaRanges, deposer, log, moisDe, TRACES, comptesDuCoffre, envoyerBilan } from './commun.mjs';
import { aujourdhuiParis, verrou } from '../api/_agenda_collecte.js';
import { LMNP as CONFIG_LMNP } from '../api/_config.js'; // biens et n° de contrat : config/lmnp.json

const AN = new Date().getFullYear();
const AXA_CONTRATS = CONFIG_LMNP.robots.axaContrats; // config/lmnp.json

// login : page de connexion ; deuxEtapes : identifiant puis mot de passe sur deux écrans ; pages : où sont les documents ;
// garder : texte de la ligne ou du fichier à garder ; type : nom du document ; bien : fixe, ou fonction du texte de la ligne
export const FICHES = {
  orange: { login: 'https://login.orange.fr/', deuxEtapes: true, pages: ['https://espace-client.orange.fr/facture-paiement'], garder: /facture/i, type: 'Box Orange', bien: CONFIG_LMNP.robots.sites.orange },
  redsfr: { login: 'https://www.sfr.fr/cas/login?red=true', enPause: 'compte bloqué par RED le 15/12/2026 (D207) : aucun essai avant que Franck le débloque', pages: ['https://espace-client-red.sfr.fr/facture-fixe/consultation'], garder: /facture/i, type: 'Box RED by SFR', bien: CONFIG_LMNP.robots.sites.redsfr },
  cleerz: { login: 'https://app.cleerz.com/login', pages: ['https://app.cleerz.com/'], liens: /factures?|rapports?|documents?|relev[ée]s?/i, type: (t) => (/rapport/i.test(t) ? 'Rapport gestion Cleerz' : /facture/i.test(t) ? 'Facture Cleerz' : 'Cleerz'), bien: CONFIG_LMNP.robots.sites.cleerz },
  airbnb: { login: 'https://www.airbnb.fr/login', pages: ['https://www.airbnb.fr/users/transaction_history'], garder: /versement|frais|facture|csv|pdf/i, type: 'Airbnb', bien: CONFIG_LMNP.robots.sites.airbnb },
  abritel: { login: 'https://www.abritel.fr/login', pages: ['https://www.abritel.fr/p/pmc/payments'], garder: /paiement|commission|facture|relev/i, type: 'Abritel', bien: CONFIG_LMNP.robots.sites.abritel },
  etcgestion: { login: 'https://www.orchestrav2.egiweb.net/', pages: [], liens: /documents?|appels? de fonds|comptes?/i, garder: /appel|fonds|d[ée]compte|r[ée]partition|pv|assembl/i, type: 'Copropriété ETC Gestion', bien: CONFIG_LMNP.robots.sites.etcgestion },
  axa: { login: 'https://connect.axa.fr/', pages: ['https://espaceclient.axa.fr/'], liens: /documents?|contrats?/i, garder: /[ée]ch[ée]ance|attestation|cotisation/i, type: 'Assurance AXA', bien: (t) => { for (const [r, b] of AXA_CONTRATS) if (r.test(t)) return b; return null; } }
};
const DOUBLE_AUTH = /code (de v[ée]rification|de s[ée]curit[ée]|à usage unique|re[çc]u)|double authentification|v[ée]rifi(ez|er) votre identit[ée]|saisissez le code|envoy[ée] par sms|captcha|je ne suis pas un robot/i;
const CHAMP_ID = 'input[autocomplete=username], input[type=email], input[name*=login i], input[name*=user i], input[name*=ident i], input[name*=mail i], input[id*=login i], input[id*=user i], input[id*=ident i], input[id*=mail i], input[type=tel], input[type=text]';
const CHAMP_MDP = 'input[type=password]';
const bilan = {};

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
async function reperer(page, site) {
  const el = await page.locator('a, button').evaluateAll((els) => els.map((e) => `${(e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 40)}${e.getAttribute('href') ? ' → ' + e.getAttribute('href').slice(0, 80) : ''}`).filter((x) => x.length > 1).slice(0, 70)).catch(() => []);
  log(`  [${site}] page ${page.url()} — ${el.join(' ; ').slice(0, 1500)}`);
}

async function connexion(page, site, fiche, c) {
  await page.goto(fiche.login, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500); await fermerCookies(page);
  if (!(await remplir(page, CHAMP_ID, c.identifiant))) throw new Error("champ identifiant introuvable");
  if (fiche.deuxEtapes || !(await page.locator(CHAMP_MDP).filter({ visible: true }).count())) {
    await valider(page); await page.waitForTimeout(3500);
  }
  await fermerCookies(page);
  if (!(await remplir(page, CHAMP_MDP, c.motdepasse))) {
    if (DOUBLE_AUTH.test(await page.locator('body').innerText().catch(() => ''))) throw new Error('double authentification demandée : robot impossible pour ce site');
    throw new Error('champ mot de passe introuvable');
  }
  await valider(page);
  await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(3000);
  const texte = await page.locator('body').innerText().catch(() => '');
  if (DOUBLE_AUTH.test(texte)) throw new Error('double authentification demandée : robot impossible pour ce site');
  if (await page.locator(CHAMP_MDP).filter({ visible: true }).count()) throw new Error('connexion refusée (mot de passe ?) — ' + texte.replace(/\s+/g, ' ').slice(0, 200));
}

async function telecharger(page, site, fiche, noms) {
  const boutons = page.locator('a[href$=".pdf" i], a[href*=".pdf?" i], a[href$=".csv" i], a:has-text("PDF"), button:has-text("PDF"), a:has-text("Télécharger"), button:has-text("Télécharger"), [aria-label*="élécharg"], [title*="élécharg"]');
  const n = Math.min(await boutons.count(), 40);
  log(`  [${site}] ${n} document(s) proposé(s)`);
  for (let i = 0; i < n; i++) {
    const b = boutons.nth(i);
    const ligne = await b.evaluate((el) => (el.closest('tr, li, article, [class*="row"], [class*="card"], [class*="item"]') || el.parentElement).innerText).catch(() => '');
    try {
      const quoi = await Promise.race([
        page.waitForEvent('download', { timeout: 20000 }).then((d) => ({ d })),
        page.context().waitForEvent('page', { timeout: 20000 }).then((p) => ({ p })),
        b.click({ force: true }).then(() => new Promise(() => {}))
      ]);
      let nom, chemin;
      if (quoi.d) { nom = quoi.d.suggestedFilename(); chemin = await quoi.d.path(); }
      else { await quoi.p.waitForLoadState().catch(() => {}); const u = quoi.p.url(); nom = decodeURIComponent(u.split('/').pop().split('?')[0] || 'document.pdf'); chemin = `${TRACES}/tmp-${site}-${i}`; fs.writeFileSync(chemin, await (await page.context().request.get(u)).body()); await quoi.p.close(); }
      const texte = `${ligne} ${nom}`;
      if (fiche.garder && !fiche.garder.test(texte)) continue;
      const ext = (/\.([a-z0-9]{2,4})$/i.exec(nom) || [, 'pdf'])[1].toLowerCase();
      const ref = nom.replace(/\.[a-z0-9]+$/i, '').slice(0, 50);
      if (noms.some((x) => x.includes(`(${ref})`))) { bilan[site].deja++; continue; }
      const mois = moisDe(ligne) || moisDe(nom);
      const bien = typeof fiche.bien === 'function' ? fiche.bien(texte) : fiche.bien;
      if (!mois || !bien) { log(`  [${site}] « ${nom} » : ${!mois ? 'date' : 'bien'} introuvable, pas rangé`); continue; }
      const r = await deposer({ bien, type: typeof fiche.type === 'function' ? fiche.type(texte) : fiche.type, date: mois, ref, ext, contenu: fs.readFileSync(chemin).toString('base64') });
      if (r.deja) bilan[site].deja++; else { bilan[site].ranges++; noms.push(r.nom); log(`  [${site}] rangé : ${r.nom}`); }
    } catch (e) { log(`  [${site}] document ${i + 1} : ${e.message}`); }
  }
}

const navigateur = await chromium.launch();
const SEUL = (process.env.SITE || '').trim(); // bouton « Tester » de l'appli : un seul site
// COL13 : passage planifié = seulement les sites du jour d'après l'agenda de collecte (robots/agenda-du-jour.mjs) ; vide = tous
const DU_JOUR = (process.env.SITES || '').split(',').map((x) => x.trim()).filter((x) => x && x !== 'tous'); // « tous » : repli quand l'agenda est en panne
for (const [site, fiche] of Object.entries(FICHES)) {
  if (SEUL ? site !== SEUL : DU_JOUR.length && !DU_JOUR.includes(site)) continue;
  if (fiche.enPause) { log(`[${site}] en pause : ${fiche.enPause}`); await envoyerBilan(site, { ranges: 0, deja: 0, erreur: `en pause : ${fiche.enPause}` }); continue; } // D207 : même au bouton « Tester »
  const v = await verrou(site, aujourdhuiParis(), dejaRanges, !!SEUL && process.env.PAR_FRANCK === 'oui'); // D288 : fouiller avant d'ouvrir
  log(`[${site}] ${v.ouvrir ? 'à ouvrir' : 'SITE PAS OUVERT'} : ${v.erreur || v.raison}`);
  if (!v.ouvrir) { if (v.erreur || v.trouve) await envoyerBilan(site, { ranges: 0, deja: v.trouve ? 1 : 0, erreur: v.erreur || '' }); continue; }
  let comptes = [];
  try { comptes = await comptesDuCoffre(site); } catch (e) { log(`[${site}] accès illisibles : ${e.message}`); continue; }
  if (!comptes.length) { log(`[${site}] pas d'accès enregistré : sauté`); await envoyerBilan(site, { sansAcces: true }); continue; }
  bilan[site] = { ranges: 0, deja: 0, erreur: '' };
  for (const c of comptes) {
    const ctx = await navigateur.newContext({ acceptDownloads: true, locale: 'fr-FR', userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' });
    const page = await ctx.newPage();
    try {
      log(`— ${site} : connexion`);
      await connexion(page, site, fiche, c);
      await reperer(page, site);
      const biens = typeof fiche.bien === 'string' ? [fiche.bien] : CONFIG_LMNP.robots.biensSites;
      const noms = (await Promise.all(biens.map((b) => dejaRanges(b, AN).catch(() => [])))).flat();
      for (const u of fiche.pages) { await page.goto(u, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {}); await page.waitForTimeout(2500); await reperer(page, site); await telecharger(page, site, fiche, noms); }
      if (fiche.liens) {
        const liens = page.getByRole('link', { name: fiche.liens });
        const k = Math.min(await liens.count(), 4);
        for (let i = 0; i < k; i++) { await liens.nth(i).click({ force: true }).catch(() => {}); await page.waitForLoadState('networkidle').catch(() => {}); await page.waitForTimeout(2000); await reperer(page, site); await telecharger(page, site, fiche, noms); }
      }
    } catch (e) { bilan[site].erreur = e.message; log(`[${site}] ${e.message}`); }
    await ctx.close();
  }
  await envoyerBilan(site, bilan[site]);
}
await navigateur.close();
log('Bilan : ' + (Object.entries(bilan).map(([s, b]) => `${s} ${b.ranges} rangé(s), ${b.deja} déjà là${b.erreur ? ' — ' + b.erreur.slice(0, 80) : ''}`).join(' | ') || 'aucun site avec accès'));
