// Robot OHM Énergie : un seul compte (e-mail de Franck) donne accès aux contrats de Courbevoie et de Saint-Maurice.
// Le robot se connecte, passe sur chaque contrat, télécharge les factures absentes de OneDrive et les dépose dans Mon QG.
// Accès : saisis par Franck dans l'appli LMNP (onglet « Accès des robots »), ou secret GitHub OHM_COMPTES.
// Les traces (captures d'écran, adresses de l'API, sans mot de passe) sont gardées 7 jours dans l'artefact GitHub.
import fs from 'node:fs';
import { chromium } from 'playwright';
import { dejaRanges, deposer, trace, log, moisDe, TRACES, comptesDuCoffre } from './commun.mjs';

const SITE = 'https://espace-client.ohm-energie.com';
// Repères d'un contrat (fiche « LMNP - Accès et contacts ») : n° client, n° de contrat, compteur (PDL), adresse
const CONTRATS = [
  { bien: 'Courbevoie', reperes: [/26030544680125/, /2603059932402/, /21470043410650/, /\bpaix\b/i, /courbevoie/i] },
  { bien: 'Saint-Maurice', reperes: [/260217958786883/, /2602179868298/, /22487698879756/, /leclerc/i, /saint[- ]maurice/i] },
  { bien: 'Arles', seul: true, reperes: [/\barles\b/i, /andr[ée] beno[iî]t/i] } // compte OHM à part
];
const REF = /\bR\d{9}\b/;
const AN = new Date().getFullYear();
const bilan = { deposes: 0, deja: 0, erreurs: 0 };

let comptes = JSON.parse(process.env.OHM_COMPTES || '[]');
if (!comptes.length) comptes = await comptesDuCoffre('ohm');
if (!comptes.length) { log("Aucun compte OHM : à saisir dans l'appli LMNP, onglet « Accès des robots »."); process.exit(1); }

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
  const boutons = page.locator('a[href$=".pdf"], a:has-text("PDF"), button:has-text("Télécharger"), a:has-text("Télécharger"), [aria-label*="élécharg"]');
  const n = await boutons.count();
  log(`${bien} : ${n} bouton(s) de téléchargement`);
  for (let i = 0; i < n; i++) {
    const b = boutons.nth(i);
    const ligne = await b.evaluate((el) => (el.closest('tr, li, [class*="row"], [class*="card"]') || el.parentElement).innerText).catch(() => '');
    const refLigne = (REF.exec(ligne) || [])[0];
    if (refLigne && noms.some((x) => x.includes(refLigne))) { bilan.deja++; continue; }
    try {
      const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), b.click()]);
      const nomFichier = dl.suggestedFilename();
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
for (const c of comptes) {
  const ctx = await navigateur.newContext({ acceptDownloads: true, locale: 'fr-FR' });
  const page = await ctx.newPage();
  const api = [];
  page.on('response', async (r) => {
    if (/json/.test(r.headers()['content-type'] || '') && !/google|facebook|hotjar|sentry/.test(r.url())) api.push({ url: r.url(), statut: r.status(), extrait: (await r.text().catch(() => '')).slice(0, 1500) });
  });
  try {
    log(`— connexion OHM (compte « ${c.bien} », identifiant ${String(c.identifiant).replace(/^(.{3}).*(.{4})$/, '$1…$2')})`);
    await page.goto(SITE + '/login', { waitUntil: 'networkidle' });
    // bandeau des cookies (Axeptio) : on le ferme, sinon il bloque les clics
    for (const t of [/continuer sans accepter/i, /tout refuser/i, /refuser/i, /accepter/i, /ok pour moi/i]) {
      const b = page.getByRole('button', { name: t }).first();
      if (await b.count() && await b.isVisible().catch(() => false)) { await b.click().catch(() => {}); break; }
    }
    await page.evaluate(() => document.querySelectorAll('#axeptio_overlay, .axeptio_mount').forEach((e) => e.remove())).catch(() => {});
    const identifiant = /@/.test(c.identifiant) ? String(c.identifiant).trim().toLowerCase() : String(c.identifiant).trim();
    await page.click('#email'); await page.keyboard.type(identifiant, { delay: 25 });
    await page.click('#password'); await page.keyboard.type(c.motdepasse, { delay: 25 });
    await page.waitForTimeout(500);
    await page.getByRole('button', { name: /je me connecte/i }).click({ force: true });
    await page.waitForURL((u) => !/\/login/.test(u.pathname), { timeout: 20000 }).catch(() => {});
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);
    await trace(page, 'apres-connexion');
    if (/login/.test(page.url())) {
      const message = (await page.locator('[role="alert"], .text-red-500, .text-destructive, [class*="error"], [class*="toast"], section[aria-label*="Notifications"]').allInnerTexts().catch(() => [])).join(' | ').slice(0, 300);
      const auth = api.filter((x) => /login|auth|token|signin|session/i.test(x.url)).map((x) => `${x.statut} ${x.url.replace(/\?.*/, '')} ${x.extrait.replace(/"(password|token|access_token|refresh_token)"\s*:\s*"[^"]*"/gi, '').slice(0, 160)}`);
      throw new Error('connexion refusée' + (message ? ' — message du site : ' + message : ' (aucun message affiché)') + (auth.length ? ' — réponses : ' + auth.join(' || ') : ' — aucune réponse de connexion'));
    }

    // compte d'un seul bien (ancien format) : pas de choix de contrat
    const cibles = c.bien && c.bien !== 'Tous' ? CONTRATS.filter((x) => x.bien === c.bien) : CONTRATS.filter((x) => !x.seul);
    for (const contrat of cibles) {
      const accueil = SITE + '/';
      if (cibles.length > 1) {
        await page.goto(accueil, { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
        const ok = await choisirContrat(page, contrat);
        await trace(page, `${contrat.bien}-choix`);
        if (!ok) { log(`${contrat.bien} : contrat introuvable sur la page (voir captures)`); bilan.erreurs++; continue; }
      }
      await allerAuxFactures(page);
      await trace(page, `${contrat.bien}-factures`);
      // sécurité : la page doit montrer ce contrat et pas l'autre, sinon on ne range rien (pas de facture dans le mauvais bien)
      const vus = contratsVisibles(await page.locator('body').innerText().catch(() => ''));
      if (cibles.length > 1 && !(vus.length === 1 && vus[0].bien === contrat.bien)) {
        log(`${contrat.bien} : impossible de confirmer le contrat affiché (${vus.map((v) => v.bien).join(', ') || 'aucun repère'}) : rien rangé`);
        bilan.erreurs++; continue;
      }
      // repérage de la page (adresse, liens, boutons) pour adapter le robot si besoin
      log(`  page : ${page.url()}`);
      const elements = await page.locator('a, button').evaluateAll((els) => els.map((e) => `${e.tagName}:${(e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 40)}${e.getAttribute('href') ? ' → ' + e.getAttribute('href') : ''}`).filter((x) => x.length > 2).slice(0, 60)).catch(() => []);
      log('  éléments : ' + elements.join(' ; '));
      await telechargerFactures(page, contrat.bien);
    }
  } catch (e) {
    bilan.erreurs++; log(`OHM : ${e.message}`);
    await trace(page, 'erreur');
  }
  fs.writeFileSync(`${TRACES}/api-ohm.json`, JSON.stringify(api.map((x) => ({ ...x, extrait: x.extrait.replace(/"(password|motdepasse|token|access_token|refresh_token)"\s*:\s*"[^"]*"/gi, '"$1":"***"') })), null, 1));
  await ctx.close();
}
await navigateur.close();
log(`Bilan OHM : ${bilan.deposes} facture(s) rangée(s), ${bilan.deja} déjà là, ${bilan.erreurs} erreur(s).`);
process.exit(bilan.erreurs && !bilan.deposes && !bilan.deja ? 1 : 0);
