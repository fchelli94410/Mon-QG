// Robot des factures des sites, sur le PC de Franck (26/11/2026 ; connexion seule le 06/12/2026, DC20, SEC4).
// Méthode décidée par Franck (docs/AUDIT-CONNEXION-SITES-2026-12-06.md), seulement des outils gratuits :
// A. un vrai Chrome lancé par le robot (profil à lui : ~/IndexDocs/navigateur-factures), piloté par Playwright branché
//    dessus (connectOverCDP), sans le drapeau d'automatisation de Playwright ; fermé à la fin. Chrome introuvable : bilan clair, rien d'autre.
// B. mots de passe dans le coffre de Windows (pc/coffre.mjs, rangés par pc/ranger-mot-de-passe.bat), jamais ailleurs ;
// C. site déconnecté : le robot remplit identifiant et mot de passe du coffre et clique « se connecter », UN essai par site
//    et par jour ; code SMS, double authentification, captcha ou refus : arrêt, « Franck : <site> demande un code »
//    (une demande à la fois, la plus ancienne d'abord), jamais de nouvel essai. Banques : lecture seule.
// D. code d'appli d'authentification calculé (pc/totp.mjs) si le coffre a « MonQG:<site>:totp ».
// E. liste des sites : pc/sites-factures.json. F. seulement des PDF, au plus 12 par site, temps limité. G. bilan.json.
// Les PDF pris vont dans ~/IndexDocs/Factures sites ; le robot de rangement (pc/ranger.mjs) les range ensuite.
// Usage : node pc/factures.mjs --connecter   (Chrome visible sur tous les sites : réglage ou connexion à la main)
//         node pc/factures.mjs               (passage normal, fenêtre hors de l'écran)
//         node pc/factures.mjs --voir        (passage visible, pour régler)
//         node pc/factures.mjs --passage     (relevé : connexion, texte des pages paiement et profil, masqué ; identifiant
//                                             et mode vus envoyés à Mon QG, signés par la clé du PC : pc/LISEZ-MOI.txt)
//         option --seul=<idSite>
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { unEssai, essaiDuJour, bilanSeance, optionsPassage, validationTelephone, attente, CAUSE, adresseCourte } from './seance.mjs';
import { siteEnPanne, validerConfig, avecDefauts, touchesDuCode, lienPermis, boutonPermis, INTERDIT, blocage, CHAMP_CODE, CAPTCHA_VISIBLE, codeParSms, adressePermise, ADRESSES_INTERDITES, sansRequete, dossierOneDrive, prochaineDemande, masquer, heureParis, enTetePassage, ETATS, moisDuBouton, pageDeconnectee } from './sites.mjs';
import { lireCoffre, caseNumero, saisieNouvelle, dateTapee, noterEssaye } from './coffre.mjs';
import { totp } from './totp.mjs';
import { attendreCodeSms } from './sms-pc.mjs';
import { attendreCodeMail } from './code-mail.mjs'; // D200 : code envoyé par mail (Abritel) lu dans Outlook du PC // 14/12 : code SMS lu sur le PC (Lien avec Windows), jamais écrit nulle part
import { garderSessions, sauverCookiesSession, lireCookiesSession } from './profil-session.mjs'; // D196 : sessions gardées d'une nuit à l'autre
import { tourAFaire, lireDernier, noterTour } from './tour-nuit.mjs'; // D196 : tour de téléchargement seul, la nuit
import { prendreCragr } from './banque-cragr.mjs'; // D209
import { moisManquants, sitesPermis, noterVisite, inventaireRecent, reglesPrivees, racineOneDrive } from './fouille.mjs'; import { prendreCohote } from './site-airbnb.mjs'; import { bookingDemande, prendreBooking } from './site-booking.mjs'; import { prendreBunq } from './banque-bunq.mjs'; import { prendreN26 } from './banque-n26.mjs'; import { prendreBred } from './banque-bred.mjs'; import { connecterBunq } from './connexion-bunq.mjs'; import { connecterTr } from './connexion-tr.mjs'; import { connecterSg } from './connexion-sg.mjs'; import { prendreSg } from './banque-sg.mjs'; import { prendreLcl } from './banque-lcl.mjs'; import { prendreAbritel } from './site-abritel.mjs'; import { connecterImpots, gardeImpots, ouvrirImpots, prendreImpots } from './site-impots.mjs'; // D209
import { prendreLiens, suivreFactures, prendreDirects } from './telecharger.mjs'; // D206
import { finDeCompte } from '../api/_collecte_voyants.js'; import { lireClePc, vuDuPassage, envoyerPassage, doitEnvoyer, pasEssaye } from './passage-qg.mjs'; import { preveneur } from './a-toi-qg.mjs'; // V8 : passage signé envoyé à Mon QG ; D228 : demandes

const ICI = path.dirname(fileURLToPath(import.meta.url));
const INDEX = path.join(os.homedir(), 'IndexDocs');
const PROFIL = path.join(INDEX, 'navigateur-factures');
const SORTIE = path.join(INDEX, 'Factures sites');
const JOURNAL = path.join(INDEX, 'factures-journal.txt');
const PRIS_F = path.join(SORTIE, 'deja-pris.json');
const ESSAIS_F = path.join(SORTIE, 'essais-connexion.json'); // un essai par site et par jour
const DEMANDES_F = path.join(SORTIE, 'demandes-franck.json'), A_TOI_F = path.join(SORTIE, 'a-toi-ouvertes.json'); // codes à donner par Franck, la plus ancienne d'abord ; D280 : demandes à clore
const PASSAGES = path.join(INDEX, 'Passages sites');
const MAX_PAR_SITE = 12;
const TEMPS_MAX_SITE = (process.argv.includes('--voir') ? 8 : 4) * 60 * 1000; // par site, connexion comprise (visible : temps du captcha fait par Franck)
const CONNECTER = process.argv.includes('--connecter');
const APPRENDRE = process.argv.includes('--apprendre'); // Franck montre les pages, le robot note leurs adresses
const PASSAGE = process.argv.includes('--passage');
const { frais: FRAIS, fraisSeuls: FRAIS_SEULS, sauf: SAUF } = optionsPassage(process.argv, PASSAGE); // D198 (pc/seance.mjs)
const VOIR = process.argv.includes('--voir') || CONNECTER || APPRENDRE;
const SEUL = (process.argv.find((a) => a.startsWith('--seul=')) || '').slice(7) || null; const BOOKING = bookingDemande(process.argv); // D477

const CONF = JSON.parse(fs.readFileSync(path.join(ICI, 'sites-factures.json'), 'utf8'));
const PB = validerConfig(CONF);
if (PB.length) { console.log(`Configuration des sites à corriger (pc/sites-factures.json) : ${PB.join(' ; ')}`); process.exit(1); }
// Pages apprises sur ce PC (pc/apprendre-sites.bat) : complètent les adresses vides de la configuration.
const APPRISES_F = path.join(INDEX, 'pages-apprises.json');
const APPRISES = fs.existsSync(APPRISES_F) ? JSON.parse(fs.readFileSync(APPRISES_F, 'utf8')) : {};
for (const s of CONF.sites) for (const k of ['documents', 'paiement', 'profil']) if (!s[k] && APPRISES[s.id]?.[k]) s[k] = APPRISES[s.id][k];
export const SITES = Object.fromEntries(CONF.sites.map((s) => [s.id, avecDefauts(s)]));
const LISTE = Object.values(SITES).filter((s) => !s.pasPret && (SEUL ? s.id === SEUL : !s.telephone) && !SAUF.includes(s.id)); // D209 : « telephone » : seulement nommé (--seul), jamais la nuit

fs.mkdirSync(SORTIE, { recursive: true });
const log = (...a) => { const l = `${new Date().toISOString().slice(0, 16).replace('T', ' ')} ${a.join(' ')}`; console.log(l); fs.appendFileSync(JOURNAL, l + '\n'); };
// D196 : --si-du=N (tâche de nuit) : téléchargement seulement si le dernier tour date d'au moins N jours
const SI_DU = Number((process.argv.find((a) => a.startsWith('--si-du=')) || '').slice(8)) || 0;
const TOUR_F = path.join(INDEX, 'tour-telechargement.json');
const COOKIES_F = path.join(INDEX, 'cookies-session-robot.json'); // D196 : cookies de session gardés par le robot (PC seulement)
if (SI_DU && !CONNECTER && !APPRENDRE && !PASSAGE) {
  const t = tourAFaire(lireDernier(TOUR_F), Date.now(), SI_DU);
  log(`Tour de nuit : ${t.raison}${t.faire ? ' : téléchargement lancé' : ''}`);
  if (!t.faire) process.exit(0);
}
const lireJson = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {});
const pris = lireJson(PRIS_F), garderPris = () => fs.writeFileSync(PRIS_F, JSON.stringify(Object.assign(pris, { ...lireJson(PRIS_F), ...pris }), null, 1)); // relu avant d'écrire : deux robots ensemble ne s'effacent plus leurs lignes (D215)
const essais = lireJson(ESSAIS_F), demandes = lireJson(DEMANDES_F);
const propre = (s) => String(s).replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 90);
const JOUR = heureParis().jour; LISTE.splice(0, LISTE.length, ...sitesPermis(LISTE, { argv: process.argv, log, tapee: dateTapee, coffre: (id) => { try { return !!lireCoffre(id); } catch { return false; } } })); if (PASSAGE) fs.mkdirSync(path.join(PASSAGES, JOUR), { recursive: true }); // D286 : fouiller avant d'ouvrir
if (SI_DU && !CONNECTER && !APPRENDRE && !PASSAGE && inventaireRecent()) noterTour(TOUR_F, Date.now()); // inventaire illisible : tour refait la nuit suivante
// V8 : clé du PC (coffre de Windows « MonQG:clepc ») lue une fois, seulement pour le passage ; jamais écrite ni affichée
const CLE_PC = lireClePc();
if (PASSAGE && !CLE_PC) log('Mon QG : contrôle impossible : clé du PC absente (double-clic sur pc\\cle-pc.bat, pc/LISEZ-MOI.txt) ; relevé fait quand même');
const ecrireBilan = (contenu) => fs.writeFileSync(path.join(SORTIE, 'bilan.json'), JSON.stringify({ quand: new Date().toISOString(), ...contenu }, null, 1));
if (!LISTE.length) { log('Aucun site à ouvrir : Chrome pas lancé.'); ecrireBilan({ info: 'aucun site à ouvrir', bilan: {}, seance: bilanSeance({}) }); if (PASSAGE) { log(copierOneDrive()); try { log((await import('./releve-word.mjs')).ecrireReleveWord()); } catch (e) { log(`relevé du Word pas fait : ${String(e.message).split('\n')[0]}`); } } process.exit(SEUL || CONNECTER ? 1 : 0); }
// --- A. Vrai Chrome du robot
function trouverChrome() {
  const env = process.env;
  const candidats = [env.CHROME,
    env.ProgramFiles && path.join(env.ProgramFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    env['ProgramFiles(x86)'] && path.join(env['ProgramFiles(x86)'], 'Google', 'Chrome', 'Application', 'chrome.exe'),
    env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', '/usr/bin/google-chrome'];
  return candidats.find((c) => c && fs.existsSync(c)) || null;
}
const portLibre = () => new Promise((ok, ko) => { const s = net.createServer(); s.on('error', ko); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
function lancerChrome(exe, { visible, port = null, urls = [] }) {
  const g = garderSessions(PROFIL); // D196 : cookies de session gardés d'un lancement à l'autre (« Continuer là où je me suis arrêté »)
  if (g.change || g.erreur) log(g.erreur || 'Profil du robot : reprise de session activée.');
  const args = [`--user-data-dir=${PROFIL}`, '--no-first-run', '--no-default-browser-check', '--disable-features=Translate', '--lang=fr-FR']; // 14/12 : pas de Google Traduction sur les pages
  if (port) args.push(`--remote-debugging-port=${port}`);
  if (!visible) args.push('--window-position=-32000,-32000', '--window-size=1280,900'); // vrai Chrome, hors de l'écran
  // 07/12 : Chrome garde dans le profil la dernière place de sa fenêtre (hors écran après un passage caché) : visible = remis à l'écran
  else args.push('--window-position=0,0', '--start-maximized');
  return spawn(exe, [...args, ...urls], { stdio: 'ignore' });
}
async function attendreChrome(port, ms = 30000) {
  for (const fin = Date.now() + ms; Date.now() < fin; await new Promise((r) => setTimeout(r, 500))) {
    try { if ((await fetch(`http://127.0.0.1:${port}/json/version`)).ok) return true; } catch { /* pas encore prêt */ }
  }
  return false;
}
// Fermeture sûre : Chrome est toujours fermé, même après une panne (arbre de processus compris sous Windows).
async function fermerChrome(navigateur, proc) {
  // D196 : cookies de session gardés par le robot avant la fermeture (remis au lancement suivant)
  if (navigateur) { try { const c = navigateur.contexts()[0]; if (c) sauverCookiesSession(COOKIES_F, await c.cookies()); } catch { /* Chrome déjà fermé */ } }
  if (navigateur) { try { const s = await navigateur.newBrowserCDPSession(); await s.send('Browser.close'); } catch { /* déjà fermé */ } }
  const fini = proc.exitCode !== null || await Promise.race([new Promise((ok) => proc.once('exit', () => ok(true))), new Promise((ok) => setTimeout(() => ok(false), 8000))]);
  if (fini) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
  else proc.kill('SIGKILL');
}

const chrome = trouverChrome();
if (!chrome) {
  const erreur = 'Chrome introuvable sur ce PC (ni la variable CHROME, ni le chemin standard de Windows) : rien fait.';
  ecrireBilan({ erreur, bilan: {}, seance: bilanSeance({}) });
  log(erreur);
  process.exit(1);
}

if (CONNECTER) {
  // Chrome visible sur tous les sites : Franck règle ou se connecte lui-même ; le robot ne capture rien. Puis il ferme Chrome.
  const proc = lancerChrome(chrome, { visible: true, urls: LISTE.map((s) => s.documents || s.connexion) });
  log(`Chrome ouvert sur ${LISTE.length} site(s) : Franck se connecte puis ferme Chrome.`);
  await new Promise((ok) => proc.on('exit', ok));
  log('Chrome fermé : connexions gardées dans le profil du robot.');
  process.exit(0);
}

// --- C. Connexion
const REFUS_COOKIES = '#popin_tc_privacy_button_2:has-text("Refuser"), #didomi-notice-disagree-button, #onetrust-reject-all-handler, button[id*="reject" i], button[id*="refus" i], [data-testid*="reject" i]';
const attendre = async (page, ms = 3000) => { await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {}); await page.waitForTimeout(ms); };
const texteDe = (page) => page.evaluate(() => (document.body ? document.body.innerText : '')).catch(() => ''); // innerText : jamais la valeur des champs
const visiblePremier = async (page, sel) => { const l = page.locator(sel).first(); return (await l.count()) ? l : null; };
// Avant chaque saisie : la page doit être en https sur un domaine permis du site (jamais une autre page, jamais SEC3).
const horsDomaine = (page, s) => !adressePermise(page.url(), s.domaines);
const HORS_DOMAINE = { resultat: 'page', mode: 'page de connexion hors du domaine du site : rien saisi' };
const TEMPS = { resultat: 'page', mode: 'temps maximum du site dépassé' };
async function refuserCookies(page) {
  for (const f of page.frames()) { const b = f.locator(REFUS_COOKIES).first(); if (await b.isVisible().catch(() => false)) await b.click({ timeout: 3000 }).catch(() => {}); }
}
// Page publique qui invite à se connecter (ex. Canal+ « IDENTIFIEZ-VOUS / SE CONNECTER ») et aucun lien de déconnexion : pas connecté.
const surPageConnectee = async (page, s) => /* D198 : page en cours, sans y naviguer, hors de la connexion */ !s.deconnecte.test(page.url()) && !(await visiblePremier(page, s.selecteurs.motDePasse)) && !pageDeconnectee(await texteDe(page));
async function estConnecte(page, url, s) { await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 }); await attendre(page); return surPageConnectee(page, s); }
// Premier bouton permis parmi ceux qui correspondent : jamais Google, Apple, Facebook, Microsoft, FranceConnect ;
// banques : jamais « Valider ». Aucun bouton permis = rien cliqué.
async function cliquerConnexion(page, s, sel) {
  const l = page.locator(sel);
  for (let i = 0, n = Math.min(await l.count(), 10); i < n; i++) {
    const b = l.nth(i);
    const t = await b.evaluate((e) => `${e.innerText || ''} ${e.value || ''} ${e.getAttribute('aria-label') || ''} ${e.getAttribute('title') || ''}`).catch(() => '');
    if (!boutonPermis(t, s.banque)) continue;
    await b.click({ timeout: 10000 });
    await attendre(page);
    return true;
  }
  return false;
}
// Après l'envoi : code ou captcha visible, ou texte qui le demande.
async function bloqueApresEnvoi(page) {
  if (await visiblePremier(page, CAPTCHA_VISIBLE)) return 'captcha';
  return blocage(await texteDe(page));
}

// D94 (13/12/2026) : site à pavé de chiffres (Crédit Agricole). Le robot tape l'identifiant du coffre, clique « suivant »,
// puis un bouton par chiffre du code du coffre (boutons nommés par le chiffre, placés au hasard), puis « bouton ».
// Nouvel appareil : « appareil » envoie la demande sur le téléphone de Franck ; attente de sa validation (2 min au plus),
// sinon « code » (une seule demande). Code refusé : « refuse » (plus d'essai). Aucun identifiant ni code dans le journal.
async function premierVisibleDe(l) {
  for (let i = 0, n = Math.min(await l.count().catch(() => 0), 10); i < n; i++) { const e = l.nth(i); if (await e.isVisible().catch(() => false)) return e; }
  return null;
}
const texteExact = (nom) => new RegExp(`^\\s*${nom.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`); // D198 : « Se connecter » du Crédit Agricole = <mds-button> au nom lu d'aide : cherché aussi par son texte exact
const boutonNomme = async (page, nom) => nom ? (await premierVisibleDe(page.getByRole('button', { name: nom, exact: true }))) || (await premierVisibleDe(page.getByRole('link', { name: nom, exact: true }))) || (await premierVisibleDe(page.locator('button, mds-button, [role=button]').filter({ hasText: texteExact(nom) }))) : null;
async function connecterClavier(page, s, fin, acces) {
  const cv = s.clavierVirtuel;
  let mode = 'identifiant et code du coffre, pavé de chiffres du site';
  let touches = null;
  try {
    await page.goto(s.connexion, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await attendre(page);
    await refuserCookies(page);
    if (await visiblePremier(page, CAPTCHA_VISIBLE)) return { resultat: 'captcha', mode };
    let champ = await premierVisibleDe(page.getByRole('textbox'));
    if (!champ && cv.autres) {
      // espace d'un autre compte de la même banque encore ouvert : « Autres comptes » ramène à l'écran de l'identifiant (vu le 13/12)
      const a = (await boutonNomme(page, cv.autres)) || (await premierVisibleDe(page.getByText(cv.autres, { exact: true })));
      if (a) {
        await a.click({ timeout: 10000 });
        await attendre(page);
        await page.getByRole('textbox').first().waitFor({ timeout: 15000 }).catch(() => {});
        champ = await premierVisibleDe(page.getByRole('textbox'));
        mode += ` ; espace suivant par « ${cv.autres} »`;
      }
    }
    // D200 : identifiant déjà gardé par le site (LCL : pavé affiché d'emblée, « Changer d'utilisateur ») : seulement le code
    const garde = !champ && await premierVisibleDe(page.getByRole('button', { name: '0', exact: true }));
    if (!champ && !garde) return { resultat: 'page', mode: `${mode} ; champ identifiant introuvable (rien saisi)` };
    // jamais une zone de texte d'un espace déjà ouvert (recherche…) : seulement sur la page de connexion (motif « déconnecté » de la fiche)
    if (!s.deconnecte.test(page.url())) return { resultat: 'page', mode: `${mode} ; pas sur la page de connexion (rien saisi)` };
    if (!acces.identifiant && !garde) return { resultat: 'absent', mode: 'identifiant absent du coffre', pasEssaye: true };
    if (horsDomaine(page, s)) return HORS_DOMAINE;
    const identifiant = garde ? '' : acces.identifiant;
    if (garde) mode += ' ; identifiant gardé par le site';
    else { await champ.fill(acces.identifiant); const suivant = await boutonNomme(page, cv.suivant);
      if (!suivant) return { resultat: 'page', mode: `bouton « ${cv.suivant} » introuvable (code pas tapé)` }; await suivant.click({ timeout: 10000 }); }
    await page.getByRole('button', { name: '0', exact: true }).first().waitFor({ timeout: 20000 }).catch(() => {});
    if (Date.now() > fin) return TEMPS;
    if (horsDomaine(page, s)) return HORS_DOMAINE;
    touches = touchesDuCode(acces.motDePasse);
    acces = null;
    if (!touches) return { resultat: 'page', mode: 'code du coffre : pas un code de 4 à 12 chiffres (rien tapé)' };
    for (const ch of touches) {
      const t = await premierVisibleDe(page.getByRole('button', { name: ch, exact: true }));
      if (!t) return { resultat: 'page', mode: 'pavé de chiffres introuvable (rien envoyé)' };
      await t.click({ timeout: 5000 });
    }
    touches = null;
    const envoi = s.deconnecte.test(page.url()) ? await boutonNomme(page, cv.bouton || cv.suivant) : null; // D200 : LCL = « Valider » (suivant), seulement sur la page de connexion
    if (!envoi) return { resultat: 'page', mode: `bouton « ${cv.bouton || cv.suivant} » introuvable (rien envoyé)` };
    await envoi.click({ timeout: 10000 });
    await attendre(page);
    // nouvel appareil : seulement si la page parle de sécuriser la connexion (« Sécurisation de votre connexion », vu le 13/12)
    const appareil = /s[ée]curis/i.test(await texteDe(page)) ? await boutonNomme(page, cv.appareil) : null;
    if (appareil) {
      await appareil.click({ timeout: 10000 });
      mode += ' + validation sur le téléphone de Franck (nouvel appareil)';
      const attente = Math.min(120000, fin - Date.now());
      if (attente < 1000) return { resultat: 'code', mode }; // jamais waitFor({ timeout: 0 }) = attente sans fin
      const fini = cv.apres ? await page.getByRole('button', { name: cv.apres, exact: true }).first().waitFor({ state: 'visible', timeout: attente }).then(() => true).catch(() => false) : false;
      if (!fini) return { resultat: 'code', mode };
      await (await boutonNomme(page, cv.apres))?.click({ timeout: 10000 });
      await attendre(page);
    }
    const b = await bloqueApresEnvoi(page);
    if (b) return { resultat: b, mode };
    // toujours sur la page de connexion (ou pavé encore là) : code refusé ou écran inconnu, plus d'essai jusqu'au nouveau rangement
    if (s.deconnecte.test(page.url()) || (await boutonNomme(page, cv.bouton || cv.suivant))) return { resultat: 'refuse', mode };
    return { resultat: 'seul', mode, identifiant };
  } finally { acces = null; touches = null; }
}

// 14/12 : robot visible (--voir) et captcha à l'écran : le robot ne le résout jamais ; il attend que Franck le fasse
// (au plus 3 min, ou l'heure limite du site), puis reprend. Robot caché : arrêt comme avant.
async function captchaAffiche(page) {
  if (await visiblePremier(page, CAPTCHA_VISIBLE)) return true;
  for (const f of page.frames()) { const t = await f.evaluate(() => (document.body ? document.body.innerText : '')).catch(() => ''); if (blocage(t) === 'captcha') return true; }
  return false;
}
async function attendreFranckCaptcha(page, s, fin) {
  if (!VOIR || !(await captchaAffiche(page))) return false;
  log(`[${s.id}] captcha à l'écran : Franck le fait, le robot attend (3 min au plus)`); attente.prevenir?.('captcha', { enDirect: true }).catch(() => {});
  for (const limite = Math.min(fin, Date.now() + 180000); Date.now() < limite; await page.waitForTimeout(2000)) {
    if (!(await captchaAffiche(page))) { await attendre(page); return true; }
  }
  return false;
}

// 14/12 : refus du mot de passe : le message d'erreur du site (texte visible seulement, masqué) va dans le journal.
async function modeRefus(page, mode) {
  const msg = (await texteDe(page)).split('\n').map((l) => l.trim()).filter((l) => /incorrect|invalid|erron|wrong|refus|bloqu|locked|essayez|try again/i.test(l)).slice(0, 3).join(' | ');
  return `${mode} ; ${msg ? `message du site : ${masquer(msg).slice(0, 200)}` : 'aucun message d’erreur affiché'}`;
}

// Code par SMS lu sur le PC (pc/sms-pc.mjs) : choisir « SMS » si le site propose plusieurs moyens, attendre la notification
// de Lien avec Windows qui nomme le site (au plus 2 min), taper le code, cliquer « continuer ». Le code n'est jamais journalisé.
const CHOIX_SMS = 'button, a, [role=button], [role=radio], label';
async function codeParSmsPc(page, s, fin, depuis) {
  let champ = await visiblePremier(page, CHAMP_CODE);
  if (!champ) {
    if (horsDomaine(page, s)) return HORS_DOMAINE;
    if (Date.now() > fin) return TEMPS;
    let choisi = false;
    const l = page.locator(CHOIX_SMS).filter({ hasText: /\bsms\b|text message|texto/i });
    for (let i = 0, n = Math.min(await l.count(), 5); i < n; i++) {
      const t = await l.nth(i).innerText().catch(() => '');
      if (!boutonPermis(t, s.banque) || !(await l.nth(i).isVisible().catch(() => false))) continue;
      choisi = await l.nth(i).click({ timeout: 10000 }).then(() => true).catch(() => false);
      await attendre(page);
      break;
    }
    champ = await visiblePremier(page, CHAMP_CODE);
    // bouton principal seulement après le choix « SMS » (sinon le site pourrait choisir un autre moyen)
    if (!champ && choisi && await cliquerConnexion(page, s, s.selecteurs.bouton)) champ = await page.locator(CHAMP_CODE).first().waitFor({ timeout: 15000 }).then(() => visiblePremier(page, CHAMP_CODE)).catch(() => null);
  }
  if (!champ) return { resultat: 'code', mode: 'code SMS demandé, champ du code introuvable' };
  const attente = Math.max(0, Math.min(120000, fin - Date.now()));
  const codeSms = await attendreCodeSms(new RegExp(s.sms, 'i'), { depuis, attente });
  if (!codeSms) return (await visiblePremier(page, CHAMP_CODE).then((c) => c && c.isVisible()).catch(() => true)) || !(await surPageConnectee(page, s).catch(() => false)) ? { resultat: 'code', mode: 'code SMS pas reçu sur le PC en 2 min (téléphone relié par Lien avec Windows ?)' } : { resultat: null, mode: 'code SMS tapé par Franck dans le Chrome du robot' }; // D360
  if (horsDomaine(page, s)) return HORS_DOMAINE;
  await champ.fill(codeSms);
  if (!(await cliquerConnexion(page, s, s.selecteurs.bouton))) return { resultat: 'page', mode: 'code SMS lu, bouton de validation introuvable ou interdit' };
  await attendre(page);
  return { resultat: null, mode: 'code SMS lu sur le PC (Lien avec Windows)' };
}

// D200 : code envoyé par mail, lu dans Outlook du PC (jamais journalisé) ; resultat null = code tapé et envoyé.
async function codeParMailPc(page, s, fin, envoi, mode) {
  const champ = await visiblePremier(page, CHAMP_CODE);
  if (!champ) return { resultat: 'code', mode: `${mode} + code par mail : champ du code introuvable` };
  const codeM = await attendreCodeMail(new RegExp(s.codeMail, 'i'), { depuis: envoi, attente: Math.max(0, Math.min(120000, fin - Date.now())) });
  if (!codeM) return { resultat: 'code', mode: `${mode} + code par mail pas reçu dans Outlook du PC en 2 min` };
  if (horsDomaine(page, s)) return HORS_DOMAINE;
  await champ.fill(codeM);
  if (!(await cliquerConnexion(page, s, s.selecteurs.bouton))) return { resultat: 'page', mode: `${mode} + code par mail lu, bouton de validation introuvable` };
  await attendre(page);
  return { resultat: null, mode: `${mode} + code par mail lu dans Outlook du PC` };
}

// Renvoie { resultat, mode } ; resultat : seul, code, captcha, refuse, absent, franck, page. fin : heure limite du site.
async function connecterSeul(page, s, fin) {
  if (!s.connexionSeule) return { resultat: 'franck', mode: s.remarque || 'connexion par Franck' };
  const tapee = dateTapee(s.id); if (saisieNouvelle(s.id)) { delete demandes[s.id]; delete essais[s.id]; const f = lireJson(DEMANDES_F); delete f[s.id]; fs.writeFileSync(DEMANDES_F, JSON.stringify(f, null, 1)); } // D480 : saisie faite depuis dans le tableau : un essai de nouveau permis, un seul
  // D94 : validation sur le téléphone pas faite à temps (pavé) = nouvel essai le jour suivant permis (aucun risque de blocage du compte)
  if (demandes[s.id] && !(s.clavierVirtuel && demandes[s.id].raison === 'code')) return { resultat: demandes[s.id].raison, mode: 'demande déjà faite à Franck : aucun nouvel essai' };
  const bon = (a) => (a && (!s.identifiantMotif || new RegExp(s.identifiantMotif, 'i').test(a.identifiant || '')) ? a : null); // D198 : Free veut l'identifiant « fbx… », pas l'adresse mail
  const numero = caseNumero(s, Object.keys(SITES)); // D480 : la case « n26 » est à la banque N26, jamais au site n° 26
  let acces = bon(lireCoffre(s.id)) || (numero ? bon(lireCoffre(numero)) : null);
  if (!acces) return { resultat: 'absent', mode: s.identifiantMotif ? 'identifiant de la bonne forme absent du coffre' : 'mot de passe pas encore rangé', pasEssaye: true };
  let identifiant = ''; // V8 : identifiant TAPÉ dans un champ trouvé (envoyé à Mon QG si le site l'accepte, jamais dans le journal)
  if (!essai(s.id) || !essaiDuJour(essais, s.id, JOUR)) { acces = null; return { resultat: 'franck', mode: 'essai du jour déjà fait', pasEssaye: true }; }
  noterEssaye(s.id, tapee); fs.writeFileSync(ESSAIS_F, JSON.stringify(essais, null, 1));
  let mode = 'identifiant et mot de passe du coffre';
  try {
    const propre = { bunq: connecterBunq, traderepublic: connecterTr, sg: connecterSg, impotspart: connecterImpots }[s.id]; if (propre) return await propre(page, s, fin, acces, { refuserCookies, modeRefus, permis: (u) => adressePermise(u, s.domaines) }); // D209 : page de connexion particulière
    if (s.clavierVirtuel) return await connecterClavier(page, s, fin, acces); // D94 : pavé de chiffres
    await page.goto(s.connexion, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await attendre(page);
    await refuserCookies(page);
    if (await visiblePremier(page, CAPTCHA_VISIBLE)) return { resultat: 'captcha', mode };
    let champMdp = await visiblePremier(page, s.selecteurs.motDePasse);
    const champId = await visiblePremier(page, s.selecteurs.identifiant);
    if (champId && acces.identifiant) {
      if (horsDomaine(page, s)) return HORS_DOMAINE;
      await champId.fill(acces.identifiant);
      identifiant = acces.identifiant;
    }
    if (!champMdp || s.deuxEtapes) {
      mode = 'identifiant puis mot de passe (deux écrans)';
      if (Date.now() > fin) return TEMPS;
      const envoiId = Date.now();
      if (!(await cliquerConnexion(page, s, s.selecteurs.suivant))) return (await visiblePremier(page, CAPTCHA_VISIBLE)) ? { resultat: 'captcha', mode } : { resultat: 'page', mode: 'bouton « suivant » introuvable ou interdit' }; // D285 : captcha venu après coup (AXA)
      await page.locator(s.selecteurs.motDePasse).first().waitFor({ timeout: 10000 }).catch(() => {});
      champMdp = await visiblePremier(page, s.selecteurs.motDePasse);
      if (!champMdp && await attendreFranckCaptcha(page, s, fin)) {
        await page.locator(s.selecteurs.motDePasse).first().waitFor({ timeout: 15000 }).catch(() => {});
        champMdp = await visiblePremier(page, s.selecteurs.motDePasse);
      }
      // D206 : Espace Propriétaire Abritel : code par mail demandé juste après l'identifiant, sans mot de passe
      if (!champMdp && s.codeMail && (await visiblePremier(page, CHAMP_CODE))) { acces = null; const r = await codeParMailPc(page, s, fin, envoiId, 'identifiant du coffre'), bl = r.resultat ? null : await bloqueApresEnvoi(page); return r.resultat ? r : bl ? { resultat: bl, mode: r.mode } : { resultat: 'seul', mode: r.mode, identifiant }; }
    }
    if (!champMdp) { const b = await bloqueApresEnvoi(page); return b ? { resultat: b, mode } : { resultat: 'page', mode: 'champ mot de passe introuvable' }; }
    if (Date.now() > fin) return TEMPS;
    if (horsDomaine(page, s)) return HORS_DOMAINE;
    await champMdp.fill(acces.motDePasse);
    // 14/12 : la page Booking (auth.booking.com) se redessine après son chargement et vide le champ : on vérifie la longueur
    // (jamais la valeur) et on remplit une 2e fois si besoin
    for (let i = 0; i < 2 && !(await champMdp.evaluate((e) => e.value.length).catch(() => 0)); i++) {
      await page.waitForTimeout(2000);
      if (horsDomaine(page, s)) return HORS_DOMAINE;
      await champMdp.fill(acces.motDePasse);
    }
    acces = null;
    await refuserCookies(page); if (await visiblePremier(page, CAPTCHA_VISIBLE)) return { resultat: 'captcha', mode }; // D198 : cookies venus après coup (RED), captcha image = Franck
    const envoi = Date.now(); // un SMS éventuel part dès cet envoi
    if (!(await cliquerConnexion(page, s, s.selecteurs.bouton))) return { resultat: 'page', mode: 'bouton de connexion introuvable ou interdit' };
    let b = await bloqueApresEnvoi(page);
    if (b === 'captcha' && await attendreFranckCaptcha(page, s, fin)) b = await bloqueApresEnvoi(page);
    if (b === 'code') {
      const texte = await texteDe(page);
      const champCode = await visiblePremier(page, CHAMP_CODE);
      // code par SMS ou téléphone : jamais de code d'appli tapé, c'est Franck
      const secret = champCode && !codeParSms(texte) ? lireCoffre(s.id, true) : null;
      if (!secret && s.codeMail) {
        // D200 : code envoyé par mail, lu dans Outlook du PC (jamais journalisé)
        const r = await codeParMailPc(page, s, fin, envoi, mode); if (r.resultat) return r;
        mode = r.mode; b = await bloqueApresEnvoi(page);
      } else if (!secret && s.sms) {
        // 14/12 (décision de Franck) : SMS lu par le PC lui-même dans les notifications de Lien avec Windows
        const r = await codeParSmsPc(page, s, fin, envoi);
        if (r.resultat) return { resultat: r.resultat, mode: `${mode} + ${r.mode}` };
        mode += ` + ${r.mode}`;
        b = await bloqueApresEnvoi(page);
      } else if (!secret) return { resultat: 'code', mode: `${mode} + code demandé (SMS ou double authentification)` };
      else {
        if (Date.now() > fin) return TEMPS;
        if (horsDomaine(page, s)) return HORS_DOMAINE;
        const codeTotp = totp(secret.motDePasse);
        await champCode.fill(codeTotp);
        mode += ' + code d’appli calculé (TOTP)';
        await cliquerConnexion(page, s, s.selecteurs.bouton);
        b = await bloqueApresEnvoi(page);
      }
    }
    if (s.telephone && b !== 'captcha') { const v = await validationTelephone(page, (p) => surPageConnectee(p, s), fin); return v ? { resultat: 'seul', mode: `${mode} + validation sur le téléphone de Franck`, identifiant } : { resultat: 'code', mode: `${mode} + validation sur le téléphone pas vue en 2 min ; ${(await modeRefus(page, 'écran')).slice(0, 200)}` }; }
    if (b) return { resultat: b, mode };
    // resté sur la page de connexion (adresse de connexion ET champ mot de passe visible) : mot de passe refusé, plus d'essai jusqu'au nouveau rangement
    if (s.deconnecte.test(page.url()) && (await visiblePremier(page, s.selecteurs.motDePasse))) return { resultat: 'refuse', mode: await modeRefus(page, mode) };
    return { resultat: 'seul', mode, identifiant };
  } finally { acces = null; }
}

const RESULTATS = { seul: 'connecté seul', deja: 'déjà connecté (session gardée)', code: 'code SMS ou double authentification demandé', captcha: 'captcha', refuse: 'mot de passe refusé', absent: 'mot de passe absent du coffre', franck: 'connexion par Franck', page: 'page à régler' };
const ETAT_DE = { seul: ETATS.seul, code: ETATS.code, captcha: ETATS.code, refuse: ETATS.code, absent: ETATS.absent, franck: 'reconnexion', page: ETATS.page };

// --- F. Téléchargement prudent des PDF de la page des documents
// D196 : rapport choisi dans une liste de boutons puis exporté (Airbnb : Rapports › mois › Exporter en PDF › Télécharger) ; bouton
// toujours passé par boutonPermis ; clé site + mois (jamais repris), mois à 0,00 € sauté ; téléchargement annulé = relu à son adresse.
async function telechargerParcours(page, s, b, fin) {
  const pc = s.parcours;
  const bouton = (motif) => page.getByRole('button', { name: new RegExp(motif, 'i') }).filter({ visible: true }).first();
  const cliquer = async (motif) => { const el = bouton(motif), t = await el.innerText({ timeout: 10000 }).catch(() => '');
    if (!boutonPermis(t, false)) throw new Error(`bouton « ${t.slice(0, 40)} » non permis`);
    await el.click({ timeout: 10000 }); await page.waitForTimeout(3000); };
  if (pc.ouvrir) await cliquer(pc.ouvrir);
  const lignes = (await page.getByRole('button').filter({ visible: true }).allInnerTexts().catch(() => []))
    .map((t) => t.replace(/\s+/g, ' ').trim()).filter((t) => new RegExp(pc.lignes, 'i').test(t));
  log(`[${s.id}] ${lignes.length} rapport(s) dans la liste`);
  for (const ligne of lignes) {
    if (b.pris >= MAX_PAR_SITE || Date.now() > fin) break;
    const mb = moisDuBouton(ligne); if (mb && mb.nul) continue;
    if (mb && pris[`${s.id}|rapport|${mb.cle}`]) { b.deja++; continue; }
    try {
      await cliquer(`^${ligne.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
      const titre = (await page.locator('h1').allInnerTexts().catch(() => [])).map(moisDuBouton).filter(Boolean).pop() || mb; // titre de la fenêtre du rapport
      if (!titre) { log(`[${s.id}] rapport « ${ligne.slice(0, 30)} » : mois illisible, rien pris`); continue; }
      const cle = `${s.id}|rapport|${titre.cle}`;
      if (pris[cle]) { b.deja++; continue; }
      for (const e of pc.etapes.slice(0, -1)) await cliquer(e);
      const [d] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), cliquer(pc.etapes[pc.etapes.length - 1])]);
      const nom = propre(`${s.id} - rapport ${titre.cle} - ${d.suggestedFilename()}`).replace(/(\.pdf)?$/i, '.pdf');
      const f = path.join(SORTIE, nom);
      try { await d.saveAs(f); } catch {
        const r = await ctx.request.get(d.url()).catch(() => null);
        if (!r || !r.ok() || !/pdf/i.test(r.headers()['content-type'] || '')) throw new Error('téléchargement annulé et adresse illisible');
        fs.writeFileSync(f, await r.body());
      }
      pris[cle] = JOUR; b.pris++; log(`[${s.id}] pris : ${nom}`);
    } catch (e) { log(`[${s.id}] rapport « ${ligne.slice(0, 30)} » : ${sansRequete(e.message.split('\n')[0])}`); }
    finally {
      if (pc.fermer) await page.locator('body').press('Escape').catch(() => {});
      await page.goto(s.documents, { waitUntil: 'domcontentloaded', timeout: 45000 }).then(() => attendre(page)).catch(() => {});
      if (pc.ouvrir) await cliquer(pc.ouvrir).catch(() => {});
    }
  }
}

async function telecharger(page, s, b, fin) {
  if (s.parcours) return telechargerParcours(page, s, b, fin);
  // 14/12 : page des documents atteinte seulement par un lien du menu (Booking : l'adresse porte un jeton de session) :
  // le robot suit le premier lien dont le texte correspond à « lienDocuments », sur le domaine du site, jamais un mot interdit
  if (s.lienDocuments) {
    const motif = new RegExp(s.lienDocuments, 'i');
    const liens = await page.locator('a[href]').evaluateAll((l) => l.map((e) => ({ texte: (e.innerText || '').trim().replace(/\s+/g, ' '), href: e.href }))).catch(() => []);
    const lien = liens.find((x) => motif.test(x.texte) && !INTERDIT.test(x.texte) && adressePermise(x.href, s.domaines));
    if (!lien) { b.erreur = `lien « ${s.lienDocuments} » introuvable sur la page`; log(`[${s.id}] ${b.erreur}`); return; }
    await page.goto(lien.href, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await attendre(page);
  }
  // D206 : clic, visionneuse, retour à la liste et factures derrière un lien : pc/telecharger.mjs
  const o = { log, pris, jour: JOUR, sortie: SORTIE, propre, max: MAX_PAR_SITE, attendre, ctx, domaines: s.domaines }, inv = s.lienDirect && inventaireRecent();
  return s.lienDirect ? prendreDirects(page, s, b, fin, { ...o, manquants: inv ? moisManquants(s.attendu, inv, JOUR) : null }) : s.lienFacture ? suivreFactures(page, s, b, fin, o) : prendreLiens(page, s, b, fin, o);
}

// --apprendre : pour chaque site à qui il manque une page, le robot se connecte seul et cherche les pages dans les liens
// et menus du site ; seule l'adresse est notée (sans paramètres), jamais le contenu ; il n'attend jamais Franck.
// Mots qui désignent chaque page, cherchés dans le texte et l'adresse des liens du site connecté.
const MOTS_PAGES = {
  documents: /factur|invoice|billing|relev|mes documents|documents|attestation|ech[ée]ancier|re[çc]us|receipts|historique des (commandes|paiements)|orders/i,
  paiement: /paiement|payment|pr[ée]l[èe]vement|iban|\brib\b|moyens? de|carte bancaire|wallet|mandat|coordonn[ée]es bancaires/i,
  profil: /profil|profile|mes informations|informations personnelles|mes coordonn[ée]es|donn[ée]es personnelles|identit[ée]|account settings|param[èe]tres du compte/i,
};
const MOTS_ESPACE = /mon compte|mon espace|espace client|my account|account|compte/i;

// Liens visibles de la page, dans le domaine du site : [{texte, href}]
async function liensDuSite(page, s) {
  const l = await page.$$eval('a[href]', (as) => as.map((a) => ({ texte: (a.innerText || a.getAttribute('aria-label') || a.title || '').trim().slice(0, 80), href: a.href }))).catch(() => []);
  return l.filter((x) => /^https?:/.test(x.href) && adressePermise(x.href, s.domaines));
}

// Le robot cherche seul les pages factures / paiement / profil : liens de la page d'accueil du compte,
// puis ceux des pages « mon compte / espace client ». Franck n'intervient que si la connexion demande un code.
const SANS_EFFET = /payer|r[ée]gler|supprimer|r[ée]silier|valider|confirmer|envoyer|commander|souscrire|d[ée]connex|logout|sign ?out/i;
// adresse notée sans requête ; le # est gardé s'il porte une page d'appli (#/factures)
const adresseNette = (href) => { const u = new URL(href); u.search = ''; if (!u.hash.startsWith('#/')) u.hash = ''; return u.href; };
async function trouverPages(page, s, manque) {
  const trouve = {};
  const vus = new Set();
  const regarder = async () => {
    const liens = await liensDuSite(page, s);
    for (const x of liens) {
      const u = new URL(x.href);
      for (const k of manque) if (!trouve[k] && (MOTS_PAGES[k].test(x.texte) || MOTS_PAGES[k].test(decodeURIComponent(u.pathname + u.hash).replace(/[-_/#]/g, ' ')))) trouve[k] = adresseNette(x.href);
    }
    return liens.length;
  };
  const n0 = await regarder();
  log(`[${s.id}] ${n0} lien(s) du site sur ${sansRequete(page.url())}`);
  const espaces = (await liensDuSite(page, s)).filter((x) => MOTS_ESPACE.test(x.texte) || MOTS_ESPACE.test(x.href)).slice(0, 4);
  for (const e of espaces) {
    if (manque.every((k) => trouve[k]) || vus.has(e.href)) continue;
    vus.add(e.href);
    await page.goto(e.href, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(2500);
    await regarder();
  }
  // menus d'appli (boutons, onglets) : clic seulement sur un libellé de page, jamais sur une action
  const depart = page.url();
  for (const k of manque) {
    if (trouve[k]) continue;
    const els = page.locator('button, [role="menuitem"], [role="link"], [role="tab"], nav li, [class*="menu" i] li');
    const n = Math.min(await els.count().catch(() => 0), 80);
    for (let i = 0; i < n && !trouve[k]; i++) {
      const el = els.nth(i);
      const tx = ((await el.innerText({ timeout: 1000 }).catch(() => '')) || '').trim().slice(0, 60);
      if (!tx || !MOTS_PAGES[k].test(tx) || SANS_EFFET.test(tx) || !(await el.isVisible().catch(() => false))) continue;
      await el.click({ timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(3000);
      if (page.url() !== depart && adressePermise(page.url(), s.domaines)) trouve[k] = adresseNette(page.url());
      if (page.url() !== depart) { await page.goto(depart, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {}); await page.waitForTimeout(2000); }
    }
  }
  return trouve;
}

async function apprendreLesSites() {
  {
    // un onglet vide reste toujours ouvert : fermer le dernier onglet ferme Chrome (« Failed to open a new tab » au site suivant)
    const garde = ctx.pages()[0] || (await ctx.newPage());
    const fermerSaufGarde = async () => { for (const p of ctx.pages()) if (p !== garde) await p.close().catch(() => {}); };
    for (const s of LISTE) {
      const manque = ['documents', 'paiement', 'profil'].filter((k) => !s[k]);
      if (!manque.length) continue;
      const page = await ctx.newPage();
      await page.goto(s.connexion, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
      const r = s.documents && (await estConnecte(page, s.documents, s).catch(() => false)) ? { resultat: 'deja' } : await connecterSeul(page, s, Date.now() + TEMPS_MAX_SITE).catch(() => ({ resultat: 'erreur' }));
      if (!pasEssaye(r)) noterVisite(s.id); if (!['seul', 'deja'].includes(r.resultat)) {
        // jamais d'attente de Franck : site non connecté seul = passé, noté dans le journal
        log(`[${s.id}] ${s.nom} : pas de connexion seul — ${CAUSE[r.resultat] || r.resultat || 'erreur'} (${r.mode || '-'}) sur ${adresseCourte(page.url())}, site passé.`); // D361
        await fermerSaufGarde();
        continue;
      }
      await page.waitForTimeout(3000);
      const active = ctx.pages().filter((p) => !p.isClosed() && p !== garde).pop() || page;
      const trouve = await trouverPages(active, s, manque);
      for (const k of manque) {
        if (trouve[k]) { (APPRISES[s.id] ||= {})[k] = trouve[k]; log(`[${s.id}] ${k} trouvé : ${trouve[k]}`); }
        else log(`[${s.id}] ${k} : pas trouvé`);
      }
      fs.writeFileSync(APPRISES_F, JSON.stringify(APPRISES, null, 1));
      await fermerSaufGarde();
    }
  }
  fs.writeFileSync(APPRISES_F, JSON.stringify(APPRISES, null, 1));
  const d = dossierOneDrive(process.env, fs.existsSync);
  if (d) { fs.mkdirSync(path.join(d, 'Passages sites'), { recursive: true }); fs.copyFileSync(APPRISES_F, path.join(d, 'Passages sites', 'pages-apprises.json')); log('pages apprises copiées dans OneDrive : 00 - Claude/Passages sites/pages-apprises.json'); }
}

// --- Passage de relevé : texte visible des pages paiement et profil, masqué, dans ~/IndexDocs/Passages sites/<jour>/
// Lecture seule stricte : seulement des ouvertures de pages ; innerText ne contient jamais la valeur d'un champ.
// masquer() enlève aussi requête et fragment des adresses (jetons de session).
async function releve(page, s, connexion, mode, connecte) {
  const dossier = path.join(PASSAGES, JOUR);
  fs.mkdirSync(dossier, { recursive: true });
  let texteProfil = '';
  const morceaux = [enTetePassage({ site: s, url: page.url() === 'about:blank' ? s.connexion : page.url(), connexion, mode })];
  for (const [nom, url] of [['Moyen de paiement / prélèvement / RIB', s.paiement], ['Profil / identifiant', s.profil]]) {
    if (!url) { morceaux.push(`## ${nom}\n(adresse inconnue dans pc/sites-factures.json)\n`); continue; }
    if (!connecte) { morceaux.push(`## ${nom}\n(pas lue : pas connecté)\n`); continue; }
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
    await attendre(page);
    const texte = await texteDe(page);
    if (nom.startsWith('Profil')) texteProfil = texte;
    morceaux.push(`## ${nom}\nAdresse : ${page.url()}\n${texte}\n`);
  }
  fs.writeFileSync(path.join(dossier, `${s.id}.txt`), masquer(morceaux.join('\n')));
  return { texteProfil }; // gardé en mémoire seulement : sert à voir si l'identifiant est écrit sur le profil (V8)
}

// Tous les sites, puis bilan. Appelé dans le try/finally qui ferme Chrome.
async function passerLesSites() {
  const bilan = {};
  for (const s of LISTE) {
    const b = bilan[s.id] = { pris: 0, deja: 0, erreur: '', etat: '', connexion: '', mode: '', ...(PASSAGE ? { qg: '' } : {}) };
    const fin = Date.now() + TEMPS_MAX_SITE; // délai global du site : connexion comprise
    const avant = new Set(ctx.pages());
    const prevenir = attente.prevenir = preveneur({ cle: CLE_PC, site: s, log, fichier: A_TOI_F }), frais = FRAIS && s.connexionSeule === true && !s.clavierVirtuel && (!FRAIS_SEULS || FRAIS_SEULS.includes(s.id)); let ctxFrais = null, page = null;
    try {
      if (frais) { ctxFrais = await navigateur.newContext(); await ctxFrais.route(ADRESSES_INTERDITES, gardeImpots); } ouvrirImpots(s.id, log); page = await (ctxFrais || ctx).newPage(); // SEC3 avant toute page
      const url = PASSAGE ? (s.documents || s.paiement || s.profil) : s.documents;
      let r = { resultat: 'page', mode: 'page des documents inconnue', pasEssaye: true }; // D293 : rien tenté tant que pas remplacé
      // D196 : documents reçus par mail (ex. factures Booking, PDF joint) : pas de connexion au site pour télécharger
      if (!PASSAGE && s.parMail && !(BOOKING && s.id === 'booking')) { b.connexion = 'par mail'; b.mode = 'documents pris dans les mails (collecte des mails de Mon QG)'; b.etat = 'par mail'; log(`[${s.id}] ${b.mode} : site non ouvert`); await page.close().catch(() => {}); continue; }
      if (url || frais || s.clavierVirtuel || s.telephone) { // D200 : site à pavé (LCL) sans page des documents connue : connexion seule, prouvée sur la page
        // D94 : site à pavé : la session ouverte peut être celle d'un autre espace de la même banque, jamais réutilisée (l'appareil reste reconnu)
        if (!frais && !s.clavierVirtuel && (await estConnecte(page, url || s.connexion, s))) r = { resultat: 'deja', mode: 'session gardée dans le profil du robot' };
        else {
          r = await connecterSeul(page, s, fin);
          const lienVu = s.lienDocuments && (await page.locator('a[href]').filter({ hasText: new RegExp(s.lienDocuments, 'i') }).count().catch(() => 0)); // Free : le lien est déjà là, l'adresse directe ferme la session
          if (r.resultat === 'seul' && url && !lienVu && !(await estConnecte(page, url, s))) r = { resultat: 'page', mode: `${r.mode} ; page des documents pas atteinte` };
          else if (r.resultat === 'seul' && !url && !(await surPageConnectee(page, s))) r = { resultat: 'page', mode: `${r.mode} ; connexion pas prouvée sur la page` };
        }
      }
      b.connexion = RESULTATS[r.resultat] || r.resultat;
      b.mode = r.mode; if (pasEssaye(r)) b.pasEssaye = true;
      b.etat = r.resultat === 'deja' ? '' : ETAT_DE[r.resultat];
      if (['seul', 'deja'].includes(r.resultat)) { delete demandes[s.id]; await prevenir.clore(); } // D280 : geste fait = demande close dans l'appli
      if (['code', 'captcha', 'refuse'].includes(r.resultat) && !demandes[s.id]) demandes[s.id] = { nom: s.nom, depuis: new Date().toISOString(), raison: r.resultat }; if (demandes[s.id]) await prevenir(r.resultat, { depuis: demandes[s.id].depuis });
      if (r.resultat === 'franck') b.erreur = `reconnexion : ${r.mode} (pc/connecter-sites.bat)`;
      if (!pasEssaye(r)) noterVisite(s.id); log(`[${s.id}] connexion : ${b.connexion} — ${b.mode}`);
      const prendre = { n26: prendreN26, bred: prendreBred, sg: prendreSg, lcl: prendreLcl, abritel: prendreAbritel, booking: BOOKING ? prendreBooking : null, airbnb: prendreCohote, bunq: prendreBunq, impotspart: prendreImpots }[s.id]; // D209, D215, D217, D220 : prise propre à la banque
      if (PASSAGE) {
        const connecte = ['seul', 'deja'].includes(r.resultat);
        const lu = await releve(page, s, b.connexion, b.mode, connecte);
        // V8 : identifiant et mode vus envoyés à Mon QG (signé, action « passage » seulement) ; pas connecté = envoi quand même,
        // identifiant et mode vides : le site passe en « contrôle impossible », jamais vert. Site « à faire par Franck »
        // (connexionSeule false) : envoi seulement si quelque chose a été vu pendant sa séance, sinon rien (état gardé)
        let coffre = '';
        if (connecte && lu.texteProfil) { try { coffre = (lireCoffre(s.id) || lireCoffre(caseNumero(s, Object.keys(SITES)) || s.id) || {}).identifiant || ''; } catch { coffre = ''; } }
        const vu = vuDuPassage({ resultat: r.resultat, mode: r.mode, identifiantTape: r.identifiant, identifiantCoffre: coffre, texteProfil: lu.texteProfil });
        coffre = '';
        const gardee = r.resultat === 'deja' && s.connexionSeule !== false, nonEssaye = pasEssaye(r), e = doitEnvoyer({ aFaireParFranck: s.connexionSeule === false, sessionGardee: gardee, nonEssaye, vu }) ? await envoyerPassage({ cle: CLE_PC, connexion: s.connexion, id: s.qg, vu }) : { etat: 'gardé' };
        b.qg = e.etat === 'gardé' ? (gardee ? 'rien envoyé : session gardée, rien de prouvé (D202, état gardé dans Mon QG)' : nonEssaye ? `rien envoyé : site pas essayé ou page à régler (${b.connexion}), rien de prouvé (D293, état gardé dans Mon QG)` : 'rien envoyé : site à faire par Franck, rien vu pendant sa séance (état gardé dans Mon QG)')
          : e.etat !== 'noté' ? `contrôle impossible : ${e.raison}` : connecte ? 'passage noté dans Mon QG' : 'passage noté dans Mon QG : pas connecté, rien de lu (contrôle impossible)';
        log(`[${s.id}] Mon QG : ${b.qg}`);
      }
      // D94 : espaces d'une même banque sur la même page : rien n'est téléchargé tant que le bon espace n'est pas prouvé (jamais les relevés d'un compte sous un autre)
      else if (['seul', 'deja'].includes(r.resultat) && s.clavierVirtuel) { if (!s.titulaire && !prendre) b.erreur = 'connecté ; téléchargement des relevés pas encore fait par le robot (espace à prouver sur la page)'; if (b.erreur) log(`[${s.id}] ${b.erreur}`); }
      else if (['seul', 'deja'].includes(r.resultat) && !s.telephone && s.id !== 'booking') { await telecharger(page, s, b, fin); if (!b.erreur && !prendre && !s.titulaire && (b.erreur = finDeCompte({ ranges: b.pris, deja: b.deja }))) { b.etat = 'erreur'; log(`[${s.id}] ${b.erreur}`); } } // D482 : connecté sans aucun document pris ni reconnu = erreur
      // D209 : Crédit Agricole, au téléchargement comme au passage (une seule connexion par jour) : titulaire prouvé sur chaque document, liste fixe, 25 min au plus
      const prise = { log, pris, jour: JOUR, an: (process.argv.find((a) => a.startsWith('--an=')) || '').slice(5), sortie: SORTIE, liste: CONF.listeBanque, prive: reglesPrivees(), onedrive: racineOneDrive(), garder: () => garderPris() };
      if (r.resultat === 'seul' && s.titulaire) await prendreCragr(page, s, b, Date.now() + 25 * 60000, prise);
      if (['seul', 'deja'].includes(r.resultat) && prendre) await prendre(page, s, b, Date.now() + 10 * 60000, prise);
    } catch (e) { b.erreur = e.message.split('\n')[0]; b.etat = b.etat || 'erreur'; log(`[${s.id}] ${sansRequete(b.erreur)}`); } finally { if (s.lectureSeule) await ctx.clearCookies({ domain: /impots\.gouv\.fr$/i }).catch(() => {}); if (ctxFrais) await ctxFrais.close().catch(() => {}); } // fenêtre neuve oubliée : rien n'est gardé de ce passage
    for (const p of ctx.pages()) if (!avant.has(p)) await p.close().catch(() => {}); // onglets du site, ceux ouverts par target=_blank compris
  }
  garderPris();
  fs.writeFileSync(DEMANDES_F, JSON.stringify(demandes, null, 1));
  return bilan;
}

// Copie du relevé dans OneDrive « 00 - Claude/Passages sites/<jour>/ », seulement si le dossier « 00 - Claude » existe
// (QG_ONEDRIVE, puis OneDriveCommercial, puis OneDrive).
function copierOneDrive() {
  const d = dossierOneDrive(process.env, fs.existsSync);
  if (!d) return 'dossier OneDrive « 00 - Claude » introuvable sur ce PC : relevé gardé dans IndexDocs\\Passages sites seulement';
  fs.cpSync(path.join(PASSAGES, JOUR), path.join(d, 'Passages sites', JOUR), { recursive: true });
  // fin du journal du robot (aucun mot de passe n'y est écrit) : Claude voit pourquoi un site n'a pas marché
  if (fs.existsSync(JOURNAL)) fs.writeFileSync(path.join(d, 'Passages sites', JOUR, 'journal-robot.txt'), fs.readFileSync(JOURNAL, 'utf8').split('\n').slice(-400).join('\n'));
  return `relevé copié dans OneDrive : 00 - Claude/Passages sites/${JOUR}`;
}

// --- A. Lancement de Chrome ; tout le travail est dans try/finally : Chrome est toujours fermé.
const port = await portLibre();
const proc = lancerChrome(chrome, { visible: VOIR, port });
let navigateur = null;
let ctx = null;
const essai = unEssai();
try {
  if (!(await attendreChrome(port))) throw new Error('Chrome du robot ne répond pas (déjà ouvert ? le fermer puis relancer) : rien fait.');
  navigateur = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  ctx = navigateur.contexts()[0] || await navigateur.newContext();
  await ctx.route(ADRESSES_INTERDITES, gardeImpots); // SEC3 : jamais FranceConnect ; impots.gouv coupé, sauf l'espace particulier en lecture seule (D227)
  { const c = lireCookiesSession(COOKIES_F); if (c.length) await ctx.addCookies(c).then(() => log(`Sessions remises : ${c.length} cookie(s) de session.`)).catch((e) => log(`Sessions non remises : ${String(e.message).split('\n')[0]}`)); }
  if (APPRENDRE) await apprendreLesSites();
  else {
  const bilan = await passerLesSites();
  const onedrive = PASSAGE ? copierOneDrive() : null;
  if (onedrive) log(onedrive);
  // COL14 : Word de Franck relu sans mot de passe ni Description ; import à part : une panne ici n'arrête jamais le passage
  if (PASSAGE) { try { log((await import('./releve-word.mjs')).ecrireReleveWord()); } catch (e) { log(`relevé du Word pas fait : ${String(e.message).split('\n')[0]}`); } }
  // G. Bilan : états de séance + une seule demande à Franck (la plus ancienne)
  const seance = bilanSeance(Object.fromEntries(Object.entries(bilan).map(([id, b]) => [id, { nom: SITES[id].nom, erreur: b.erreur, etat: b.etat || undefined, ouverte: !b.erreur }])));
  const demande = prochaineDemande(demandes);
  ecrireBilan({ bilan, seance, demandeFranck: demande ? demande.texte : null, ...(onedrive ? { onedrive } : {}) });
  log('Séance : ' + seance.texte); if (Object.values(bilan).some(siteEnPanne)) process.exitCode = 1; // D483 : Windows voit la panne
  if (demande) log(demande.texte + (demande.enAttente ? ` (${demande.enAttente} autre(s) ensuite)` : ''));
  log('Bilan : ' + Object.entries(bilan).map(([s, b]) => `${s} ${b.pris} pris, ${b.deja} déjà pris${b.erreur ? ' — ' + b.erreur : ''}`).join(' | '));
  }
} catch (e) {
  const erreur = e.message.split('\n')[0];
  ecrireBilan({ erreur, bilan: {}, seance: bilanSeance({}) });
  log(erreur);
  process.exitCode = 1;
} finally {
  await fermerChrome(navigateur, proc);
}
