// Robot OHM Énergie : un seul compte (e-mail de Franck) donne accès aux contrats de Courbevoie et de Saint-Maurice.
// Le robot se connecte, passe sur chaque contrat, télécharge les factures absentes de OneDrive et les dépose dans Mon QG.
// Accès : saisis par Franck dans l'appli LMNP (onglet « Accès des robots »), ou secret GitHub OHM_COMPTES.
// Les traces (captures d'écran, adresses de l'API, journal, sans mot de passe) sont gardées 7 jours dans l'artefact GitHub,
// CHIFFRÉES (D104, dépôt public) ; le journal public du passage ne dit que « fini » ou « en échec », sans aucune donnée.
import fs from 'node:fs';
import { chromium } from 'playwright';
import { dejaRanges, deposer, trace, log, journalPublic, moisDe, TRACES, comptesDuCoffre, envoyerBilan } from './commun.mjs';
import { LMNP as CONFIG_LMNP } from '../api/_config.js';

const SITE = 'https://espace-client.ohm-energie.com';
// Repères d'un contrat (fiche « LMNP - Accès et contacts ») : n° client, n° de contrat, compteur (PDL), adresse
const CONTRATS = CONFIG_LMNP.robots.ohm; // repères de chaque contrat : config/lmnp.json
const REF = /\bR\d{9}\b/;
const AN = new Date().getFullYear();
const bilan = { deposes: 0, deja: 0, erreurs: 0 };

let comptes;
// D104 : un secret mal formé ferait recopier un morceau du texte (mot de passe) dans le message d'erreur : jamais affiché
try { comptes = JSON.parse(process.env.OHM_COMPTES || '[]'); } catch { journalPublic('Robot OHM : accès mal formés.'); process.exit(1); }
if (!comptes.length) comptes = await comptesDuCoffre('ohm');
if (!comptes.length) { log("Aucun compte OHM : à saisir dans l'appli LMNP, onglet « Accès des robots »."); journalPublic('Robot OHM : aucun compte enregistré.'); process.exit(1); }

const contratsVisibles = (texte) => CONTRATS.filter((c) => c.reperes.some((r) => r.test(texte)));

async function allerAuxFactures(page) {
  // « Mes factures & paiements » (/mes-paiements) ; « Documents & Contrats » ne contient pas les factures
  const lien = page.getByRole('link', { name: /mes factures/i }).first();
  if (await lien.count()) { await lien.click(); await page.waitForLoadState('networkidle'); }
  else await page.goto(SITE + '/mes-paiements', { waitUntil: 'networkidle' });
  await page.waitForTimeout(3000);
}

async function telechargerFactures(page, bien) {
  const noms = await dejaRanges(bien, AN);
  const boutons = page.locator('a[href$=".pdf"], a:has-text("PDF"), button:has-text("PDF"), button:has-text("Télécharger"), a:has-text("Télécharger"), [aria-label*="élécharg"]');
  const n = await boutons.count();
  log(`${bien} : ${n} bouton(s) de téléchargement`);
  for (let i = 0; i < n; i++) {
    const b = boutons.nth(i);
    const ligne = await b.evaluate((el) => (el.closest('tr, li, [class*="row"], [class*="card"]') || el.parentElement).innerText).catch(() => '');
    const refLigne = (REF.exec(ligne) || [])[0];
    if (refLigne && noms.some((x) => x.includes(refLigne))) { bilan.deja++; continue; }
    try {
      // le PDF arrive soit en téléchargement, soit dans un nouvel onglet
      const quoi = await Promise.race([
        page.waitForEvent('download', { timeout: 20000 }).then((d) => ({ d })),
        page.context().waitForEvent('page', { timeout: 20000 }).then((p) => ({ p })),
        b.click({ force: true }).then(() => new Promise(() => {}))
      ]);
      let nomFichier, chemin;
      if (quoi.d) { nomFichier = quoi.d.suggestedFilename(); chemin = await quoi.d.path(); }
      else {
        await quoi.p.waitForLoadState().catch(() => {});
        const u = quoi.p.url(); const rep = await page.context().request.get(u);
        nomFichier = decodeURIComponent(u.split('/').pop().split('?')[0] || 'facture.pdf'); chemin = `${TRACES}/tmp-${i}.pdf`;
        fs.writeFileSync(chemin, await rep.body()); await quoi.p.close();
      }
      const dl = { path: async () => chemin };
      const ref = refLigne || (REF.exec(nomFichier) || [])[0] || '';
      if (ref && noms.some((x) => x.includes(ref))) { bilan.deja++; continue; }
      const mois = moisDe(ligne) || (ref ? `20${ref.slice(1, 3)}-${ref.slice(3, 5)}` : null);
      if (!mois) { log(`  date introuvable pour « ${nomFichier} » : ignoré`); continue; }
      const contenu = fs.readFileSync(await dl.path()).toString('base64');
      const r = await deposer({ bien, type: 'Électricité OHM', date: mois, ref, ext: 'pdf', contenu });
      if (r.deja) bilan.deja++; else { bilan.deposes++; log(`  rangé : ${r.nom}`); noms.push(r.nom); }
    } catch (e) { bilan.erreurs++; log(`  téléchargement ${i + 1} raté : ${e.message}`); }
  }
}

// Choisit un contrat dans l'espace client (carte, liste ou menu déroulant contenant un de ses repères)
async function choisirContrat(page, contrat) {
  for (const r of contrat.reperes) {
    const sel = page.locator('select').filter({ has: page.locator('option', { hasText: r }) }).first();
    if (await sel.count()) {
      const valeur = await sel.locator('option', { hasText: r }).first().getAttribute('value');
      await sel.selectOption(valeur); await page.waitForLoadState('networkidle'); return true;
    }
    const el = page.getByText(r).first();
    if (await el.count() && await el.isVisible().catch(() => false)) {
      await el.click().catch(() => {}); await page.waitForLoadState('networkidle'); await page.waitForTimeout(1500); return true;
    }
  }
  // menu de choix du contrat fermé : on l'ouvre puis on réessaie une fois
  const menu = page.getByRole('button', { name: /contrat|compte|logement|changer/i }).first();
  if (await menu.count()) { await menu.click().catch(() => {}); await page.waitForTimeout(800); for (const r of contrat.reperes) { const el = page.getByText(r).first(); if (await el.count()) { await el.click().catch(() => {}); await page.waitForLoadState('networkidle'); return true; } } }
  return false;
}

const navigateur = await chromium.launch();
// Une session par contrat : avec un compte e-mail à plusieurs contrats, OHM demande de choisir le compte client juste après la connexion
const sessions = [];
for (const c of comptes) {
  if (c.bien && c.bien !== 'Tous') sessions.push({ c, contrat: CONTRATS.find((x) => x.bien === c.bien), choisir: false });
  else for (const contrat of CONTRATS.filter((x) => !x.seul)) sessions.push({ c, contrat, choisir: true });
}
for (const { c, contrat, choisir } of sessions) {
  if (!contrat) continue;
  const ctx = await navigateur.newContext({ acceptDownloads: true, locale: 'fr-FR' });
  const page = await ctx.newPage();
  const api = [];
  page.on('response', async (r) => {
    if (/json/.test(r.headers()['content-type'] || '') && !/google|facebook|hotjar|sentry/.test(r.url())) api.push({ url: r.url(), statut: r.status(), extrait: (await r.text().catch(() => '')).slice(0, 1500) });
  });
  try {
    log(`— ${contrat.bien} : connexion (identifiant ${String(c.identifiant).replace(/^(.{3}).*(.{4})$/, '$1…$2')})`);
    await page.goto(SITE + '/login', { waitUntil: 'networkidle' });
    // bandeau des cookies (Axeptio) : on le ferme, sinon il bloque les clics
    for (const t of [/continuer sans accepter/i, /tout refuser/i, /refuser/i, /accepter/i, /ok pour moi/i]) {
      const b = page.getByRole('button', { name: t }).first();
      if (await b.count() && await b.isVisible().catch(() => false)) { await b.click().catch(() => {}); break; }
    }
    await page.evaluate(() => document.querySelectorAll('#axeptio_overlay, .axeptio_mount').forEach((e) => e.remove())).catch(() => {});
    // connexion toujours avec l'e-mail ; OHM affiche ensuite « Veuillez sélectionner votre contrat » (une carte par contrat, bouton « Sélectionner »)
    const identifiant = /@/.test(c.identifiant) ? String(c.identifiant).trim().toLowerCase() : String(c.identifiant).trim();
    await page.click('#email'); await page.keyboard.type(identifiant, { delay: 25 });
    await page.click('#password'); await page.keyboard.type(c.motdepasse, { delay: 25 });
    await page.waitForTimeout(500);
    await page.getByRole('button', { name: /je me connecte/i }).click({ force: true });
    await page.waitForURL((u) => !/\/login/.test(u.pathname), { timeout: 12000 }).catch(() => {});
    if (/\/login/.test(page.url())) {
      const SEL = { name: /s[ée]lectionner/i };
      await page.getByRole('button', SEL).first().waitFor({ timeout: 10000 }).catch(() => {});
      const n = await page.getByRole('button', SEL).count();
      await trace(page, `${contrat.bien}-choix-contrat`);
      if (n) {
        let cible = null;
        if (n === 1) cible = page.getByRole('button', SEL).first();
        else for (const r of [contrat.cm ? new RegExp(contrat.cm) : null, ...contrat.reperes].filter(Boolean)) {
          // carte la plus intérieure qui contient le repère et un bouton « Sélectionner »
          const carte = page.locator('div, li, article, section').filter({ hasText: r }).filter({ has: page.getByRole('button', SEL) }).last();
          if (await carte.count()) { cible = carte.getByRole('button', SEL).first(); break; }
        }
        if (!cible) throw new Error(`contrat ${contrat.cm || contrat.bien} absent de l'écran de choix`);
        log(`  contrat choisi (${n} proposé(s))`);
        await cible.click();
        // la sélection reconnecte : on attend la sortie de /login avant d'aller plus loin
        await page.waitForURL((u) => !/\/login/.test(u.pathname), { timeout: 25000 }).catch(() => {});
      }
    }
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);
    await trace(page, `${contrat.bien}-apres-connexion`);
    if (/login/.test(page.url())) {
      log('  appels API vus : ' + api.map((x) => `${x.statut} ${x.url.replace(/\?.*/, '').replace(SITE, '')}`).join(' ; ').slice(0, 800));
      const corpsLogin = (api.find((x) => /\/api\/login/.test(x.url)) || {}).extrait || '';
      log('  comptes proposés : ' + (corpsLogin.match(/CM-\d+/g) || []).join(', ') + ' — champs : ' + [...new Set((corpsLogin.match(/"([a-z_]+)":/gi) || []))].join(' ').slice(0, 400));
      const auth = api.filter((x) => /login|auth|token|signin|session/i.test(x.url)).map((x) => `${x.statut} ${x.url.replace(/\?.*/, '')} ${x.extrait.replace(/"(password|token|access_token|refresh_token)"\s*:\s*"[^"]*"/gi, '').slice(0, 160)}`);
      const texte = (await page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300);
      throw new Error('connexion pas aboutie — réponses : ' + (auth.join(' || ') || 'aucune') + ' — page : ' + texte);
    }
    await allerAuxFactures(page);
    await trace(page, `${contrat.bien}-factures`);
    log(`  page : ${page.url()}`);
    const elements = await page.locator('a, button').evaluateAll((els) => els.map((e) => `${e.tagName}:${(e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 40)}`).filter((x) => x.length > 2).slice(10, 70)).catch(() => []);
    log('  éléments : ' + elements.join(' ; '));
    await telechargerFactures(page, contrat.bien);
  } catch (e) {
    bilan.erreurs++; log(`${contrat.bien} : ${e.message}`);
    await trace(page, `${contrat.bien}-erreur`);
  }
  fs.writeFileSync(`${TRACES}/api-${contrat.bien}.json`, JSON.stringify(api.map((x) => ({ ...x, extrait: x.extrait.replace(/"(password|motdepasse|token|access_token|refresh_token)"\s*:\s*"[^"]*"/gi, '"$1":"***"') })), null, 1));
  await ctx.close();
}
await navigateur.close();
log(`Bilan OHM : ${bilan.deposes} facture(s) rangée(s), ${bilan.deja} déjà là, ${bilan.erreurs} erreur(s).`);
await envoyerBilan('ohm', { ranges: bilan.deposes, deja: bilan.deja, erreur: bilan.erreurs ? `${bilan.erreurs} erreur(s) pendant le passage` : '' });
const echec = bilan.erreurs && !bilan.deposes && !bilan.deja;
journalPublic(echec ? 'Robot OHM : passage en échec (détail dans l’artefact chiffré « traces-ohm »).' : 'Robot OHM : passage terminé (bilan dans l’onglet Collecte de l’appli).');
process.exit(echec ? 1 : 0);
