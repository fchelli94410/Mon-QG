// Robot OHM Énergie : se connecte à chaque espace client, télécharge les factures absentes de OneDrive et les dépose dans Mon QG.
// Premier passage = découverte : captures d'écran et adresses de l'API gardées dans les traces (artefact GitHub).
import fs from 'node:fs';
import { chromium } from 'playwright';
import { dejaRanges, deposer, trace, log, moisDe, TRACES, comptesDuCoffre } from './commun.mjs';

// Comptes : saisis par Franck dans l'appli LMNP (« Accès des robots »), ou secret GitHub OHM_COMPTES
let comptes = JSON.parse(process.env.OHM_COMPTES || '[]');
if (!comptes.length) comptes = await comptesDuCoffre('ohm');
if (!comptes.length) { log('Aucun compte OHM : à saisir dans l\'appli LMNP, onglet « Accès des robots ».'); process.exit(1); }
const AN = new Date().getFullYear();
const REF = /\bR\d{9}\b/;
let deposes = 0, deja = 0, erreurs = 0;

const navigateur = await chromium.launch();
for (const c of comptes) {
  const ctx = await navigateur.newContext({ acceptDownloads: true, locale: 'fr-FR' });
  const page = await ctx.newPage();
  const api = [];
  page.on('response', async (r) => {
    const t = r.headers()['content-type'] || '';
    if (/json/.test(t) && !/google|facebook|hotjar|sentry/.test(r.url())) {
      const corps = await r.text().catch(() => '');
      api.push({ url: r.url(), statut: r.status(), extrait: corps.slice(0, 1500) });
    }
  });
  try {
    log(`— ${c.bien} : connexion`);
    await page.goto('https://espace-client.ohm-energie.com/login', { waitUntil: 'networkidle' });
    await page.fill('#email', c.identifiant);
    await page.fill('#password', c.motdepasse);
    await page.getByRole('button', { name: /je me connecte/i }).click();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(3000);
    await trace(page, `${c.bien}-apres-connexion`);
    if (/login/.test(page.url())) throw new Error('connexion refusée (identifiant ou mot de passe ?)');

    // Page des factures : lien du menu, sinon adresses probables
    const lien = page.getByRole('link', { name: /factures|documents/i }).first();
    if (await lien.count()) { await lien.click(); await page.waitForLoadState('networkidle'); }
    else for (const u of ['/factures', '/mes-factures', '/documents']) { await page.goto('https://espace-client.ohm-energie.com' + u, { waitUntil: 'networkidle' }); if (!/login|404/.test(page.url())) break; }
    await page.waitForTimeout(2500);
    await trace(page, `${c.bien}-factures`);

    const noms = await dejaRanges(c.bien, AN);
    const boutons = page.locator('a[href$=".pdf"], a:has-text("PDF"), button:has-text("Télécharger"), a:has-text("Télécharger"), [aria-label*="élécharg"]');
    const n = await boutons.count();
    log(`${c.bien} : ${n} bouton(s) de téléchargement trouvé(s)`);
    for (let i = 0; i < n; i++) {
      const b = boutons.nth(i);
      const ligne = await b.evaluate((el) => (el.closest('tr, li, [class*="row"], [class*="card"]') || el.parentElement).innerText).catch(() => '');
      const refLigne = (REF.exec(ligne) || [])[0];
      if (refLigne && noms.some((x) => x.includes(refLigne))) { deja++; continue; }
      try {
        const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), b.click()]);
        const nomFichier = dl.suggestedFilename();
        const ref = refLigne || (REF.exec(nomFichier) || [])[0] || '';
        if (ref && noms.some((x) => x.includes(ref))) { deja++; continue; }
        const mois = moisDe(ligne) || (ref ? `20${ref.slice(1, 3)}-${ref.slice(3, 5)}` : null);
        if (!mois) { log(`  date introuvable pour « ${nomFichier} » : ignoré`); continue; }
        const contenu = fs.readFileSync(await dl.path()).toString('base64');
        const r = await deposer({ bien: c.bien, type: 'Électricité OHM', date: mois, ref, ext: 'pdf', contenu });
        if (r.deja) deja++; else { deposes++; log(`  rangé : ${r.nom}`); noms.push(r.nom); }
      } catch (e) { erreurs++; log(`  téléchargement ${i + 1} raté : ${e.message}`); }
    }
  } catch (e) {
    erreurs++; log(`${c.bien} : ${e.message}`);
    await trace(page, `${c.bien}-erreur`);
  }
  // adresses de l'API vues (sans mot de passe) : pour rendre le robot plus solide au besoin
  fs.writeFileSync(`${TRACES}/api-${c.bien}.json`, JSON.stringify(api.map((x) => ({ ...x, extrait: x.extrait.replace(/"(password|motdepasse|token|access_token|refresh_token)"\s*:\s*"[^"]*"/gi, '"$1":"***"') })), null, 1));
  await ctx.close();
}
await navigateur.close();
log(`Bilan OHM : ${deposes} facture(s) rangée(s), ${deja} déjà là, ${erreurs} erreur(s).`);
process.exit(erreurs && !deposes && !deja ? 1 : 0);
