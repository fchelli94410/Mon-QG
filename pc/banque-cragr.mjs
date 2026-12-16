// D209 (15/12/2026) : documents du Crédit Agricole pris par le robot du PC, après sa connexion. LECTURE SEULE :
// menu « Documents » › « Accéder à mes documents », liste du hub documentaire, puis les PDF de la liste fixe « listeBanque »
// (pc/sites-factures.json, faite comme un expert-comptable, relue le 15/12). Jamais un formulaire.
// L'espace est prouvé par le titulaire écrit par la banque sur CHAQUE document (FCI, perso, Chelsy partagent la même page).
import fs from 'node:fs';
import path from 'node:path';
import { prendreTitres } from './titres-cragr.mjs';

const HUB = 'https://hubdocumentaire.credit-agricole.fr/';
const net = (t) => String(t || '').replace(/\s+/g, ' ').trim();

/**
 * Documents à prendre, d'après la liste fixe : premier motif trouvé dans « catégorie | type | libellé », et assez récent
 * (annees = années gardées avant l'année en cours, 99 = toutes). Autre titulaire = jamais pris. Hors liste = compté, dit au journal.
 */
export function aPrendre(documents, { liste, titulaire, an }) {
  const motif = new RegExp(titulaire, 'i'), regles = liste.map((r) => ({ ...r, re: new RegExp(r.motif, 'i') }));
  const bons = [], autres = [], hors = [];
  for (const d of documents || []) {
    if (!d || !d.id || !d.key || !/pdf/i.test(d.formatDocument || '')) continue;
    if (!motif.test(net(d.titulaire?.libelle))) { autres.push(d); continue; }
    const r = regles.find((x) => x.re.test(`${net(d.libelleCategorie)} | ${net(d.libelleTypeDocument)} | ${net(d.libelle)}`));
    if (!r) hors.push(d);
    else if (r.annees >= 99 || String(d.dateCreation || '') >= `${an - r.annees}-01-01`) bons.push({ ...d, regle: r.id });
  }
  // la banque ferme la session au bout d'environ 10 minutes (vu le 15/12) : impôts, prêts et placements d'abord, les relevés ensuite, du plus récent au plus ancien
  const rang = (d) => { const i = ['fiscal', 'interets', 'prets', 'dat', 'operes', 'titres', 'frais', 'litiges', 'courriers', 'assurances'].indexOf(d.regle); return i < 0 ? 99 : i; };
  bons.sort((a, b) => rang(a) - rang(b) || String(b.dateCreation).localeCompare(String(a.dateCreation)));
  return { bons, autres, hors };
}
/** Nom du fichier : date de création, libellé et compte tels que la banque les écrit. */
export const nomDocument = (idSite, d) => `${idSite} - ${d.dateCreation} ${net(d.libelle)}${net(d.contrat?.libelle) ? ` - ${net(d.contrat.libelle)}` : ''} (${d.id})`.replace(/[\\/:*?"<>|]+/g, '-').slice(0, 170) + '.pdf';
/** Adresse du PDF, comme la page de la banque la demande. */
export function adresseDocument(base, d) {
  const q = new URLSearchParams({ document_id: d.id, key_id: d.key, origine: d.origine || '', format: d.formatDocument, categorie_id: d.idCategorie || '' });
  return `${base}bff/api/hub/download_document/${encodeURIComponent(`${net(d.libelle).replace(/\//g, '-')}.pdf`)}?${q}`;
}

async function ouvrirDocuments(page) {
  const cadre = () => page.frames().find((f) => f.url().startsWith(HUB) && !/erreur/.test(f.url()));
  if (!cadre()) {
    const lien = page.getByText(/^\s*Accéder à (mes|vos) documents\s*$/); // « vos » chez les professionnels (FCI, Chelsy)
    const visible = async () => { for (let i = 0, n = await lien.count(); i < n; i++) if (await lien.nth(i).isVisible().catch(() => false)) return lien.nth(i); return null; };
    let l = await visible();
    if (!l) { await page.getByRole('button', { name: 'Documents', exact: true }).first().click({ timeout: 10000 }); await page.waitForTimeout(2000); l = await visible(); }
    if (!l) return null;
    await l.click({ timeout: 8000 }).catch(() => l.evaluate((e) => (e.closest('a, button') || e).click())); // vrai clic d'abord : chez les professionnels, l'autre n'ouvre pas toujours
  }
  // l'écran final seulement (« …/home/documents ») : demander plus tôt fait sortir la banque en erreur (vu le 15/12)
  for (let i = 0; i < 60 && !/\/home\/documents/.test(cadre()?.url() || ''); i++) await page.waitForTimeout(1000);
  await page.waitForTimeout(6000);
  return cadre() || null;
}

/** Souris déplacée et page un peu défilée, sans aucun clic : la page de la banque ne se croit pas abandonnée pendant la prise (D209). */
const signeDeVie = async (page, n) => { try { await page.mouse.move(300 + (n % 20) * 10, 400); await page.mouse.wheel(0, n % 2 ? 40 : -40); } catch { /* page d'essai sans souris, ou fermée : la prise s'arrête d'elle-même */ } };

/** Prend les documents de l'espace ouvert. b = { pris, deja, erreur } ; o = { log, pris, jour, sortie, liste, garder }. */
export async function prendreCragr(page, s, b, fin, o) {
  if (s.comptetitres) await prendreTitres(page, s, b, fin, o); // D282 : historique des opérations du compte-titres, avant la longue prise des PDF
  const cadre = await ouvrirDocuments(page);
  if (!cadre) { b.erreur = 'connecté ; rubrique « Accéder à mes documents » introuvable'; return; }
  const base = `${HUB}${new URL(cadre.url()).pathname.split('/')[1]}/`;
  const lu = await cadre.evaluate(async (u) => { const r = await fetch(u, { credentials: 'include' }); return r.ok ? r.json() : null; }, `${base}bff/api/hub/documents?texte=&date_debut=&date_fin=`);
  if (!Array.isArray(lu?.listeDocument)) { b.erreur = 'connecté ; liste des documents illisible'; return; }
  const { bons, autres, hors } = aPrendre(lu.listeDocument, { liste: o.liste, titulaire: s.titulaire, an: Number(o.jour.slice(0, 4)) });
  o.log(`[${s.id}] ${lu.listeDocument.length} document(s) à la banque, ${bons.length} dans la liste à prendre, ${hors.length} hors liste (conventions, publicité)${autres.length ? `, ${autres.length} laissé(s), autre titulaire : ${[...new Set(autres.map((d) => net(d.titulaire?.libelle)))].slice(0, 5).join(', ')}` : ''}`);
  if (!bons.length && autres.length) { b.erreur = 'titulaire différent de celui attendu : rien pris'; return; }
  let rates = 0;
  for (const d of bons) {
    const cle = `${s.id}|hub|${d.id}`;
    if (o.pris[cle]) { b.deja++; continue; }
    if (Date.now() > fin || rates >= 5) { b.erreur = rates >= 5 ? '5 documents refusés : arrêt' : 'temps dépassé : la suite au prochain passage'; break; }
    const demander = () => cadre.evaluate(async (u) => {
      const r = await fetch(u, { credentials: 'include' }); if (!r.ok) return { statut: r.status };
      const o8 = new Uint8Array(await r.arrayBuffer()); let x = ''; for (let i = 0; i < o8.length; i += 32768) x += String.fromCharCode(...o8.subarray(i, i + 32768)); return { statut: r.status, b64: btoa(x) };
    }, adresseDocument(base, d)).catch((e) => ({ statut: e.message.split('\n')[0] }));
    // la banque limite le rythme (réponse 429, vu le 15/12) : une minute de pause, puis le même document
    let t = await demander();
    for (let i = 0; i < 4 && t.statut === 429 && Date.now() < fin; i++) { await page.waitForTimeout(60000); t = await demander(); }
    if (cadre.isDetached?.() || /detached|closed/i.test(String(t.statut))) { b.erreur = 'session fermée par la banque : la suite au prochain passage'; break; }
    const pdf = t.b64 ? Buffer.from(t.b64, 'base64') : null;
    if (!pdf || pdf.subarray(0, 5).toString() !== '%PDF-') { rates++; o.log(`[${s.id}] pas pris : ${nomDocument(s.id, d)} (réponse ${t.statut})`); continue; }
    fs.writeFileSync(path.join(o.sortie, nomDocument(s.id, d)), pdf);
    o.pris[cle] = o.jour; b.pris++; o.garder?.(); // gardé tout de suite : une coupure ne fait rien reprendre
    await page.waitForTimeout(o.pause ?? 3000);
    await signeDeVie(page, b.pris); // la page principale se ferme si rien n'y bouge pendant 10 minutes
  }
}
