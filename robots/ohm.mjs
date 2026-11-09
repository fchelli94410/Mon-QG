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
  { bien: 'Courbevoie', cm: 'CM-26030544680125', reperes: [/26030544680125/, /2603059932402/, /21470043410650/, /\bpaix\b/i, /courbevoie/i] },
  { bien: 'Saint-Maurice', cm: 'CM-260217958786883', reperes: [/260217958786883/, /2602179868298/, /22487698879756/, /leclerc/i, /saint[- ]maurice/i] },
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
    // compte à plusieurs contrats : on se connecte directement avec la référence client du contrat (même mot de passe), ce qui évite l'écran de choix
    const identifiant = choisir && contrat.cm ? contrat.cm : /@/.test(c.identifiant) ? String(c.identifiant).trim().toLowerCase() : String(c.identifiant).trim();
    await page.click('#email'); await page.keyboard.type(identifiant, { delay: 25 });
    await page.click('#password'); await page.keyboard.type(c.motdepasse, { delay: 25 });
    await page.waitForTimeout(500);
    await page.getByRole('button', { name: /je me connecte/i }).click({ force: true });
    await page.waitForURL((u) => !/\/login/.test(u.pathname), { timeout: 12000 }).catch(() => {});
    // plusieurs comptes clients : on clique celui du contrat (n° CM-… ou adresse)
    if (/\/login/.test(page.url()) && choisir) {
      await page.waitForTimeout(1500);
      await trace(page, `${contrat.bien}-choix-compte`);
      let choisi = false;
      for (const r of contrat.reperes) {
        const el = page.getByText(r).first();
        if (await el.count() && await el.isVisible().catch(() => false)) {
          // on clique la carte du compte (bouton, case ou ligne qui contient le n° client), pas seulement le texte
          const carte = el.locator('xpath=ancestor-or-self::*[self::button or self::label or self::a or @role="button" or @role="radio" or @role="option" or self::li][1]');
          const cible = (await carte.count()) ? carte.first() : el;
          log(`  clic sur « ${(await cible.innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 80)} »`);
          await cible.click({ force: true }).catch(() => {});
          await page.waitForTimeout(1500);
          const radio = cible.locator('input[type=radio], input[type=checkbox]');
          if (await radio.count()) await radio.first().check({ force: true }).catch(() => {});
          choisi = true; break;
        }
      }
      if (!choisi) {
        const texte = (await page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 400);
        throw new Error('choix du compte client introuvable — page : ' + texte);
      }
      const valider = page.getByRole('button', { name: /valider|continuer|acc[ée]der|confirmer|je me connecte/i }).first();
      await page.waitForTimeout(800);
      if (/\/login/.test(page.url()) && await valider.count()) await valider.click({ force: true }).catch(() => {});
      await page.waitForURL((u) => !/\/login/.test(u.pathname), { timeout: 15000 }).catch(() => {});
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
process.exit(bilan.erreurs && !bilan.deposes && !bilan.deja ? 1 : 0);
