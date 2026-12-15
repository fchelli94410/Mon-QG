// D227 (15/12/2026, règle SEC3 changée par D223) : impots.gouv, espace particulier, LECTURE SEULE. Connexion directe avec le numéro
// fiscal et le mot de passe du coffre ; jamais FranceConnect. Deux verrous :
// - réseau : impots.gouv n'est ouvert que pendant ce site ; une fois connecté, seules les lectures (GET) passent, sauf les adresses
//   de consultation de la liste LECTURES ; toute page de paiement, modification, déclaration, réclamation ou envoi est coupée ;
//   une redirection ne repasse pas par ce verrou : l'adresse d'arrivée est contrôlée aussi, page fermée si elle n'est pas permise ;
// - clics : seulement les liens vers les deux pages de CONSULTER et le bouton du filtre d'affichage.
// La session n'est gardée ni dans un fichier ni dans le profil du robot. Un code demandé (mail ou SMS) = arrêt, c'est Franck. Ni le numéro fiscal ni le mot de passe ne vont dans le journal.
import fs from 'node:fs';
import path from 'node:path';
import { masquer } from './sites.mjs';

export const ID_IMPOTS = 'impotspart';
const HOTE = /(^|\.)impots\.gouv\.fr$/i;
const HOTE_CONNEXION = 'cfspart-idp.impots.gouv.fr';
const COUPE = /\/stl\/|satelit|payer|paye?ment.?en.?ligne|telepa|t[ée]l[ée]r[eè]gl|telereg|modif|suppr|r[ée]sili|adh[ée]sion|adherer|mandat|valider|confirm|envo[iy]|d[ée]clar|corrig|correct|r[ée]clam|demande|lostpassword|lostspi|monprofil|franceconnect/i;
// consultation seulement : filtre d'affichage du « Récapitulatif de paiement » (impôt, année, résumé ou détaillé)
export const LECTURES = ['cfspart.impots.gouv.fr/cfsu/default/compteENSU/flux.ex'];
export const CONSULTER = ['interpaiements.do', 'paiementimpots.do']; // « Paiements », puis « Récapitulatif de paiement de vos impôts »

const ESPACE = (url) => { const u = new URL(url); return u.hostname === 'cfspart.impots.gouv.fr' && u.pathname.startsWith('/enp/'); };
let etat = 'ferme'; // ferme, connexion, lecture
let noter = () => {};
export function ouvrirImpots(id, log = () => {}) { etat = id === ID_IMPOTS ? 'connexion' : 'ferme'; noter = log; }
export const lectureImpots = () => { etat = 'lecture'; };
export const etatImpots = () => etat;
// seul envoi permis : le formulaire du filtre (son événement « redirection »), jamais un autre
const FILTRE = (corps) => new URLSearchParams(String(corps || '')).get('_eventId') === 'redirection';

/** Requête permise ? { url, methode, page: vrai si elle ouvre une page } ; etat : ferme, connexion ou lecture. */
export function requetePermise({ url, methode = 'GET', page = false, corps = '' }, e = etat) {
  let u;
  try { u = new URL(url); } catch { return false; }
  if (e === 'ferme' || u.protocol !== 'https:' || /franceconnect/i.test(u.hostname) || !HOTE.test(u.hostname)) return false;
  if (u.hostname === HOTE_CONNEXION && e === 'connexion') return !/lostpassword|lostspi|monprofil/i.test(u.pathname);
  const lecture = /^(GET|HEAD|OPTIONS)$/i.test(methode);
  if (!lecture) return e === 'connexion' ? u.hostname === 'cfspart.impots.gouv.fr' && !COUPE.test(u.pathname) : LECTURES.includes(u.hostname + u.pathname) && FILTRE(corps);
  return !/\/stl\/|satelit|payer/i.test(u.pathname + u.search) && !(page && COUPE.test(u.pathname + u.search));
}
/** Branché sur ctx.route(ADRESSES_INTERDITES) : tout est coupé sauf ce que requetePermise laisse passer. */
export async function gardeImpots(r) {
  const q = r.request(), d = { url: q.url(), methode: q.method(), page: q.resourceType() === 'document', corps: q.postData() || '' };
  if (requetePermise(d)) {
    if (etat === 'connexion' && d.page && ESPACE(d.url)) lectureImpots(); // espace atteint (session déjà ouverte comprise) : plus aucun envoi
    return r.continue();
  }
  if (etat !== 'ferme') { try { const u = new URL(d.url); noter(`[${ID_IMPOTS}] coupé (lecture seule) : ${d.methode} ${u.hostname}${u.pathname.replace(/\d{6,}/g, '…')}`); } catch { /* adresse illisible */ } }
  return r.abort();
}

/** Adresse d'arrivée (après redirection) de chaque cadre : hors d'impots.gouv ou interdite = page fermée aussitôt. */
export function surveillerImpots(page) {
  page.on('framenavigated', (cadre) => {
    const url = cadre.url();
    if (!/^https?:/i.test(url)) return;
    if (requetePermise({ url, page: true })) return;
    noter(`[${ID_IMPOTS}] page fermée (lecture seule) : arrivée sur ${new URL(url).hostname}`);
    page.close().catch(() => {});
  });
}

const visible = (page, sel) => page.locator(sel).first().isVisible().catch(() => false);
/** Connecté = page de l'espace particulier, sans champ de connexion. */
export const connecteImpots = async (page) => ESPACE(page.url()) && !(await visible(page, '#spi_tmp')) && !(await visible(page, '#pwd_tmp'));

export async function connecterImpots(page, s, fin, acces, { permis, modeRefus = async (_, m) => m }) {
  const mode = 'numéro fiscal et mot de passe du coffre, connexion directe';
  if (!/^\d{13}$/.test(acces.identifiant || '') || !acces.motDePasse) return { resultat: 'absent', mode: 'numéro fiscal (13 chiffres) ou mot de passe absent du coffre' };
  surveillerImpots(page);
  await page.goto(s.connexion, { waitUntil: 'domcontentloaded', timeout: 45000 });
  const voir = async (sel, ms) => page.locator(sel).first().waitFor({ state: 'visible', timeout: Math.max(1, Math.min(ms, fin - Date.now())) }).then(() => true).catch(() => false);
  const bonnePage = () => permis(page.url()) && new URL(page.url()).hostname === HOTE_CONNEXION;
  if (!(await voir('#spi_tmp', 20000)) || !bonnePage()) return { resultat: 'page', mode: `${mode} ; champ du numéro fiscal introuvable (rien saisi)` };
  await page.locator('#spi_tmp').fill(acces.identifiant);
  await page.locator('#btnAction').click({ timeout: 10000 });
  if (!(await voir('#pwd_tmp', 15000)) || !bonnePage()) return { resultat: 'page', mode: `${mode} ; champ du mot de passe introuvable (mot de passe pas saisi)` };
  await page.locator('#pwd_tmp').fill(acces.motDePasse);
  acces = null;
  await page.locator('#btnAction').click({ timeout: 10000 });
  for (const lim = Math.min(fin, Date.now() + 40000); Date.now() < lim; await page.waitForTimeout(1000)) {
    if (await visible(page, '#code_tmp')) return { resultat: 'code', mode: `${mode} ; code de sécurité demandé (Franck)` };
    if (await connecteImpots(page).catch(() => false)) { lectureImpots(); return { resultat: 'seul', mode: `${mode} ; lecture seule` }; }
  }
  // « refusé » seulement si le site l'écrit : sinon cause inconnue, le mot de passe n'est pas mis en doute
  const lu = await modeRefus(page, `${mode} ; espace pas atteint`);
  return /mot de passe[^.]{0,40}(incorrect|erron|invalide)|(incorrect|erron|invalide)[^.]{0,40}mot de passe|compte[^.]{0,30}bloqu/i.test(lu) ? { resultat: 'refuse', mode: lu } : { resultat: 'page', mode: lu };
}

/** « Récapitulatif de paiement de vos impôts », toutes les années : texte recopié tel qu'affiché, rien de calculé. */
export async function prendreImpots(page, s, b, fin, o) {
  if (etatImpots() !== 'lecture') { lectureImpots(); surveillerImpots(page); } // session gardée : lecture seule avant tout clic
  if (Date.now() > fin) return;
  for (const p of CONSULTER) {
    const lien = page.locator(`a[href="${p}"]:visible`).first();
    await lien.waitFor({ timeout: 20000 });
    await lien.click({ timeout: 10000 });
    await page.waitForTimeout(o.pause ?? 5000);
  }
  const cadre = () => page.frames().find((f) => LECTURES.some((l) => f.url().startsWith(`https://${l}`)));
  const lire = async () => { const c = cadre(); return c ? await c.evaluate(() => document.body.innerText) : ''; };
  const rate = (m) => { b.erreur = `paiements : ${m}`; o.log(`[${s.id}] ${b.erreur}`); };
  const c = cadre();
  if (!c) return rate('récapitulatif introuvable');
  const avant = await lire();
  await c.locator('select[name=annee]').selectOption('all'); // le détaillé ne donne pas la date du débit (vu le 15/12) : résumé gardé
  await c.locator('input[type=button][value="Valider"]').click({ timeout: 10000 });
  // la page du filtre a bien changé (toutes les années), sinon rien n'est écrit : jamais l'ancienne vue prise pour la nouvelle
  let t = avant;
  for (let n = 0; n < 20 && (!t || t === avant || !/Total réglé/i.test(t)); n++) { await page.waitForTimeout(o.pause ?? 1500); t = await lire().catch(() => ''); }
  if (!t || t === avant || !/Reste à payer/i.test(t) || !/Total réglé/i.test(t)) return rate('récapitulatif de toutes les années pas lu');
  const fichier = `${s.id} - paiements lus le ${o.jour}.txt`;
  fs.writeFileSync(path.join(o.sortie, fichier), masquer(t).replace(/\b\d(?:[ .\u00a0\u202f]?\d){12}\b/g, '…').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n'));
  o.log(`[${s.id}] paiements : « ${fichier} » écrit`);
}
