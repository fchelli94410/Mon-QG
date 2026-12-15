// D227 (15/12/2026, règle SEC3 changée par D223) : impots.gouv, espace particulier, LECTURE SEULE. Connexion directe avec le numéro
// fiscal et le mot de passe du coffre ; jamais FranceConnect. Deux verrous :
// - réseau : impots.gouv n'est ouvert que pendant ce site ; une fois connecté, seules les lectures (GET) passent, sauf les adresses
//   de consultation de la liste LECTURES ; toute page de paiement, modification, déclaration, réclamation ou envoi est coupée ;
// - clics : seulement les liens vers les deux pages de CONSULTER et le bouton du filtre d'affichage.
// Un code demandé (mail ou SMS) = arrêt, c'est Franck. Ni le numéro fiscal ni le mot de passe ne vont dans le journal.
import fs from 'node:fs';
import path from 'node:path';

export const ID_IMPOTS = 'impotspart';
const HOTE = /(^|\.)impots\.gouv\.fr$/i;
const HOTE_CONNEXION = 'cfspart-idp.impots.gouv.fr';
const COUPE = /\/stl\/|satelit|payer|paye?ment.?en.?ligne|telepa|t[ée]l[ée]r[eè]gl|telereg|modif|suppr|r[ée]sili|adh[ée]sion|adherer|mandat|valider|confirm|envo[iy]|d[ée]clar|corrig|correct|r[ée]clam|demande|lostpassword|lostspi|monprofil|franceconnect/i;
// consultation seulement : filtre d'affichage du « Récapitulatif de paiement » (impôt, année, résumé ou détaillé)
export const LECTURES = ['cfspart.impots.gouv.fr/cfsu/default/compteENSU/flux.ex'];
export const CONSULTER = ['interpaiements.do', 'paiementimpots.do']; // « Paiements », puis « Récapitulatif de paiement de vos impôts »

let etat = 'ferme'; // ferme, connexion, lecture
let noter = () => {};
export function ouvrirImpots(id, log = () => {}) { etat = id === ID_IMPOTS ? 'connexion' : 'ferme'; noter = log; }
export const lectureImpots = () => { etat = 'lecture'; };

/** Requête permise ? { url, methode, page: vrai si elle ouvre une page } ; etat : ferme, connexion ou lecture. */
export function requetePermise({ url, methode = 'GET', page = false }, e = etat) {
  let u;
  try { u = new URL(url); } catch { return false; }
  if (e === 'ferme' || u.protocol !== 'https:' || /franceconnect/i.test(u.hostname) || !HOTE.test(u.hostname)) return false;
  if (u.hostname === HOTE_CONNEXION && e === 'connexion') return !/lostpassword|lostspi|monprofil/i.test(u.pathname);
  const lecture = /^(GET|HEAD|OPTIONS)$/i.test(methode);
  if (!lecture) return e === 'connexion' ? u.hostname === 'cfspart.impots.gouv.fr' && !COUPE.test(u.pathname) : LECTURES.includes(u.hostname + u.pathname);
  return !(page && COUPE.test(u.pathname));
}
/** Branché sur ctx.route(ADRESSES_INTERDITES) : tout est coupé sauf ce que requetePermise laisse passer. */
export async function gardeImpots(r) {
  const q = r.request(), d = { url: q.url(), methode: q.method(), page: q.resourceType() === 'document' };
  if (requetePermise(d)) return r.continue();
  if (etat !== 'ferme') { try { const u = new URL(d.url); noter(`[${ID_IMPOTS}] coupé (lecture seule) : ${d.methode} ${u.hostname}${u.pathname.replace(/\d{6,}/g, '…')}`); } catch { /* adresse illisible */ } }
  return r.abort();
}

const visible = (page, sel) => page.locator(sel).first().isVisible().catch(() => false);
/** Connecté = page de l'espace particulier, sans champ de connexion. */
export const connecteImpots = async (page) => new URL(page.url()).hostname === 'cfspart.impots.gouv.fr' && !/LoginAccess/i.test(page.url()) && !(await visible(page, '#spi_tmp')) && !(await visible(page, '#pwd_tmp'));

export async function connecterImpots(page, s, fin, acces, { permis }) {
  const mode = 'numéro fiscal et mot de passe du coffre, connexion directe';
  if (!/^\d{13}$/.test(acces.identifiant || '') || !acces.motDePasse) return { resultat: 'absent', mode: 'numéro fiscal (13 chiffres) ou mot de passe absent du coffre' };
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
  return (await visible(page, '#pwd_tmp')) ? { resultat: 'refuse', mode: `${mode} ; toujours sur la page du mot de passe` } : { resultat: 'page', mode: `${mode} ; espace pas atteint` };
}

/** « Récapitulatif de paiement de vos impôts », toutes les années : texte recopié tel qu'affiché, rien de calculé. */
export async function prendreImpots(page, s, b, fin, o) {
  lectureImpots(); // session gardée comprise : lecture seule avant tout clic
  if (Date.now() > fin) return;
  for (const p of CONSULTER) {
    const lien = page.locator(`a[href="${p}"]:visible`).first();
    await lien.waitFor({ timeout: 20000 });
    await lien.click({ timeout: 10000 });
    await page.waitForTimeout(o.pause ?? 5000);
  }
  const cadre = () => page.frames().find((f) => LECTURES.some((l) => f.url().startsWith(`https://${l}`)));
  const lire = async () => { const c = cadre(); return c ? await c.evaluate(() => document.body.innerText) : ''; };
  const c = cadre();
  if (!c) { o.log(`[${s.id}] paiements : récapitulatif introuvable`); return; }
  await c.locator('select[name=annee]').selectOption('all'); // le détaillé ne donne pas la date du débit (vu le 15/12) : résumé gardé
  await c.locator('input[type=button][value="Valider"]').click({ timeout: 10000 });
  await page.waitForTimeout(o.pause ?? 8000);
  const t = await lire();
  if (!/Reste à payer/i.test(t) || !/Total réglé/i.test(t)) { o.log(`[${s.id}] paiements : récapitulatif pas lu`); return; }
  const fichier = `${s.id} - paiements lus le ${o.jour}.txt`;
  fs.writeFileSync(path.join(o.sortie, fichier), t.replace(/\b\d{13}\b/g, '…').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n'));
  o.log(`[${s.id}] paiements : « ${fichier} » écrit`);
}
