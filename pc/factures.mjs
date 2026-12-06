// Robot des factures des sites (26/11/2026, demande de Franck) : RED by SFR (Arles) et Orange/Sosh (Courbevoie).
// Ces sites refusent les robots « en ligne » (GitHub). Ici, sur le PC de Franck, avec SA connexion : Franck se connecte
// lui-même une fois dans la fenêtre du robot (node pc/factures.mjs --connecter) ; la connexion est gardée sur le PC
// (profil dans ~/IndexDocs/navigateur-factures), comme Chrome qui se souvient de lui. Aucun mot de passe n'est tapé par le robot.
// Passage normal (tâche Windows, invisible) : ouvre chaque page de factures, télécharge les PDF pas encore pris dans
// ~/IndexDocs/Factures sites ; le robot de rangement (pc/ranger.mjs) les range ensuite d'après leur contenu (règles redsfr, orange).
// Si un site a déconnecté Franck : le dit dans le journal et dans le bilan (« reconnexion »), sans rien casser.
// Usage : node pc/factures.mjs --connecter   (fenêtre visible : Franck se connecte, puis ferme la fenêtre)
//         node pc/factures.mjs               (passage normal, invisible)
//         node pc/factures.mjs --voir        (passage visible, pour régler)
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { chromium } from 'playwright';
import { unEssai, bilanSeance } from './seance.mjs'; // SEC4 : un essai par site, bilan « restée ouverte » / « reconnexion »

const PROFIL = path.join(os.homedir(), 'IndexDocs', 'navigateur-factures');
const SORTIE = path.join(os.homedir(), 'IndexDocs', 'Factures sites');
const JOURNAL = path.join(os.homedir(), 'IndexDocs', 'factures-journal.txt');
const PRIS_F = path.join(SORTIE, 'deja-pris.json');
const CONNECTER = process.argv.includes('--connecter');
const VOIR = process.argv.includes('--voir') || CONNECTER;
const SEUL = (process.argv.find((a) => a.startsWith('--seul=')) || '').slice(7) || null;

export const SITES = {
  redsfr: { nom: 'RED by SFR', connexion: 'https://www.sfr.fr/cas/login?red=true', factures: 'https://espace-client-red.sfr.fr/facture-fixe/consultation', deconnecte: /\/cas\/login|connexion|identifiez-vous/i },
  orange: { nom: 'Orange / Sosh', connexion: 'https://login.orange.fr/', factures: 'https://espace-client.orange.fr/facture-paiement', deconnecte: /login\.orange\.fr|identifiez-vous/i }
};

fs.mkdirSync(SORTIE, { recursive: true });
const log = (...a) => { const l = `${new Date().toISOString().slice(0, 16).replace('T', ' ')} ${a.join(' ')}`; console.log(l); fs.appendFileSync(JOURNAL, l + '\n'); };
const pris = fs.existsSync(PRIS_F) ? JSON.parse(fs.readFileSync(PRIS_F, 'utf8')) : {};
const propre = (s) => String(s).replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 90);

const ctx = await chromium.launchPersistentContext(PROFIL, { channel: 'chrome', headless: !VOIR, acceptDownloads: true, locale: 'fr-FR', viewport: VOIR ? null : { width: 1280, height: 900 } });

if (CONNECTER) {
  // Une page par site : Franck se connecte lui-même (et coche « rester connecté »), puis ferme la fenêtre
  const premiere = ctx.pages()[0] || await ctx.newPage();
  let i = 0;
  for (const [id, s] of Object.entries(SITES)) {
    if (SEUL && id !== SEUL) continue;
    const p = i++ ? await ctx.newPage() : premiere;
    await p.goto(s.factures, { waitUntil: 'domcontentloaded' }).catch(() => {});
  }
  log('Fenêtre de connexion ouverte : Franck se connecte puis ferme la fenêtre.');
  await new Promise((ok) => ctx.on('close', ok));
  log('Fenêtre fermée : connexion gardée.');
  process.exit(0);
}

const bilan = {};
const essai = unEssai();
for (const [id, s] of Object.entries(SITES)) {
  if (SEUL && id !== SEUL) continue;
  if (!essai(id)) continue; // jamais un 2e essai de connexion dans la même séance
  bilan[id] = { pris: 0, deja: 0, erreur: '' };
  const page = await ctx.newPage();
  try {
    await page.goto(s.factures, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(3000);
    if (s.deconnecte.test(page.url())) throw new Error('reconnexion : Franck doit relancer « node pc/factures.mjs --connecter »');
    // repérage (sert à régler la fiche) : liens et boutons de la page
    const el = await page.locator('a, button').evaluateAll((els) => els.map((e) => `${(e.innerText || e.getAttribute('aria-label') || e.getAttribute('title') || '').trim().replace(/\s+/g, ' ').slice(0, 50)}${e.getAttribute('href') ? ' → ' + e.getAttribute('href').slice(0, 100) : ''}`).filter((x) => x.length > 1)).catch(() => []);
    log(`[${id}] page ${page.url()} — ${el.slice(0, 80).join(' ; ').slice(0, 2500)}`);
    const boutons = page.locator('a[href*=".pdf" i], a[href*="pdf" i], a:has-text("PDF"), button:has-text("PDF"), a:has-text("Télécharger"), button:has-text("Télécharger"), [aria-label*="élécharg" i], [title*="élécharg" i]');
    const n = Math.min(await boutons.count(), 40);
    log(`[${id}] ${n} bouton(s) de téléchargement`);
    for (let i = 0; i < n; i++) {
      const b = boutons.nth(i);
      const ligne = (await b.evaluate((e) => (e.closest('tr, li, article, [class*="row" i], [class*="card" i], [class*="item" i], [class*="facture" i]') || e.parentElement).innerText).catch(() => '')).replace(/\s+/g, ' ').trim();
      const cle = `${id}|${ligne.slice(0, 80)}|${await b.getAttribute('href').catch(() => '')}`;
      if (pris[cle]) { bilan[id].deja++; continue; }
      try {
        const [d] = await Promise.all([page.waitForEvent('download', { timeout: 25000 }), b.click({ force: true })]);
        const nom = propre(`${id} - ${ligne.slice(0, 40)} - ${d.suggestedFilename()}`).replace(/(\.pdf)?$/i, '.pdf');
        await d.saveAs(path.join(SORTIE, nom));
        pris[cle] = new Date().toISOString().slice(0, 10);
        bilan[id].pris++;
        log(`[${id}] pris : ${nom}`);
      } catch (e) { log(`[${id}] bouton ${i + 1} (${ligne.slice(0, 40)}) : ${e.message.split('\n')[0]}`); }
    }
  } catch (e) { bilan[id].erreur = e.message; log(`[${id}] ${e.message}`); }
  await page.close();
}
fs.writeFileSync(PRIS_F, JSON.stringify(pris, null, 1));
// La connexion est gardée exprès dans le profil du robot (Franck ne retape rien) : chaque site connecté est listé « restée ouverte ».
const seance = bilanSeance(Object.fromEntries(Object.entries(bilan).map(([id, b]) => [id, { nom: SITES[id].nom, erreur: b.erreur, ouverte: !b.erreur }])));
fs.writeFileSync(path.join(SORTIE, 'bilan.json'), JSON.stringify({ quand: new Date().toISOString(), bilan, seance }, null, 1));
await ctx.close();
log('Séance : ' + seance.texte);
log('Bilan : ' + Object.entries(bilan).map(([s, b]) => `${s} ${b.pris} pris, ${b.deja} déjà pris${b.erreur ? ' — ' + b.erreur : ''}`).join(' | '));
