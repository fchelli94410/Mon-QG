// D206 (15/12/2026) : prise des PDF d'une page de documents (sorti de pc/factures.mjs). Causes lues sur les vrais sites :
// Orange ouvre la facture dans une visionneuse (réponse PDF du site, aucun « téléchargement ») et quitte la liste, si bien
// que les liens suivants n'étaient plus trouvés ; OpenAI met chaque facture derrière un lien « View » vers invoice.stripe.com.
// Lecture seule : seuls les liens permis (lienPermis : télécharger, PDF, jamais un mot interdit) sont cliqués.
import fs from 'node:fs';
import path from 'node:path';
import { lienPermis, adressePermise, INTERDIT, sansRequete } from './sites.mjs';

const DATE_EN_LETTRES = /\d{1,2}(er)? (janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre) \d{4}/i;
const net = (t) => String(t || '').replace(/\s+/g, ' ').trim();

/** Facture déjà prise ? Clé exacte, ou même site et même texte daté (le numéro « #533 » et la fin de ligne d'Orange changent). */
export function dejaPris(pris, { id, cle, texte = '' }) {
  if (pris[cle]) return true;
  const t = net(texte);
  return DATE_EN_LETTRES.test(t) && Object.keys(pris).some((k) => k.startsWith(`${id}|${t}`));
}

/** Nom de fichier annoncé par le site ; absent = « facture.pdf ». @param {string | undefined} entete */
export function nomAnnonce(entete) {
  const m = /filename\*?=(?:UTF-8'')?"?([^";]+)/i.exec(String(entete || ''));
  return m ? path.basename(m[1].trim()) : 'facture.pdf';
}
const estPdf = (b) => !!b && b.subarray(0, 5).toString('latin1') === '%PDF-';

const lireLiens = (page) => page.locator('a, button').evaluateAll((l) => l.map((e) => ({ texte: (e.innerText || e.getAttribute('aria-label') || e.getAttribute('title') || '').trim().replace(/\s+/g, ' ').slice(0, 120), href: e.getAttribute('href') || '' }))).catch(() => []);

/**
 * Prend les PDF de la page ouverte. o : { log, pris, jour, sortie, propre, max, attendre, ctx, domaines, cleFixe }.
 * cleFixe : facture suivie depuis une liste (un seul PDF attendu, clé stable donnée par la liste).
 */
export async function prendreLiens(page, s, b, fin, o) {
  const liste = page.url();
  const els = await lireLiens(page);
  // facture suivie (Stripe) : son adresse ouvre la facture sans mot de passe, jamais écrite au journal
  o.log(`[${s.id}] page ${o.cleFixe ? new URL(liste).hostname : sansRequete(liste)} — ${els.slice(0, 20).map((e) => `${e.texte.slice(0, 50)}${e.href ? ' → ' + sansRequete(e.href).slice(0, 100) : ''}`).join(' ; ').slice(0, 1500)}`);
  let candidats = els.map((e, i) => ({ ...e, i })).filter(lienPermis);
  if (o.cleFixe) candidats = candidats.slice(0, 1);
  o.log(`[${s.id}] ${candidats.length} lien(s) de PDF permis`);
  for (const c of candidats) {
    if (b.pris >= o.max || Date.now() > fin) break;
    // la page a pu changer : le lien est retrouvé par son texte et son adresse, jamais par son seul numéro
    const ici = await lireLiens(page);
    const i = ici[c.i] && ici[c.i].texte === c.texte ? c.i : ici.findIndex((x) => x.texte === c.texte && x.href === c.href);
    if (i < 0) { o.log(`[${s.id}] lien « ${c.texte.slice(0, 40)} » introuvable sur la page`); continue; }
    const el = page.locator('a, button').nth(i);
    const ligne = o.cleFixe || net(await el.evaluate((e) => (e.closest('tr, li, article, [class*="row" i], [class*="card" i], [class*="item" i], [class*="facture" i]') || e.parentElement || e).innerText).catch(() => ''));
    const cle = `${s.id}|${ligne.slice(0, 80)}|${o.cleFixe ? '' : c.href}`;
    if (dejaPris(o.pris, { id: s.id, cle, texte: c.texte })) { b.deja++; continue; }
    const cheminDe = (nomSite) => path.join(o.sortie, o.propre(`${s.id} - ${ligne.slice(0, 40)} - ${nomSite}`).replace(/(\.pdf)?$/i, '.pdf'));
    const noter = (f) => { o.pris[cle] = o.jour; b.pris++; o.log(`[${s.id}] pris : ${path.basename(f)}`); };
    // PDF affiché dans une visionneuse : lu dans la réponse du site lui-même (domaines du site seulement)
    const vu = page.waitForResponse((r) => /application\/pdf/i.test(r.headers()['content-type'] || '') && adressePermise(r.url(), o.domaines), { timeout: 25000 })
      .then(async (r) => ({ corps: await r.body(), nom: nomAnnonce(r.headers()['content-disposition']) })).catch(() => null);
    const telecharge = page.waitForEvent('download', { timeout: 25000 }).catch(() => null);
    try {
      await el.click({ timeout: 10000 });
      const premier = await Promise.race([telecharge.then((d) => d || vu), vu.then((v) => (v && estPdf(v.corps) ? v : telecharge))]);
      if (premier && 'suggestedFilename' in premier) {
        const f = cheminDe(premier.suggestedFilename());
        try { await premier.saveAs(f); } catch { // téléchargement annulé par Chrome (Airbnb, Stripe) : relu à son adresse, avec les cookies du profil
          const r = await o.ctx.request.get(premier.url()).catch(() => null), corps = r && r.ok() ? await r.body().catch(() => null) : null;
          if (!estPdf(corps)) throw new Error('téléchargement annulé et adresse illisible');
          fs.writeFileSync(f, corps);
        }
        noter(f);
      }
      else if (premier && estPdf(premier.corps)) { const f = cheminDe(premier.nom); fs.writeFileSync(f, premier.corps); noter(f); }
      else throw new Error('aucun PDF reçu après le clic');
    } catch (e) {
      // repli : lien direct vers un PDF, lu avec les cookies du profil
      const r = /\.pdf(\?|#|$)/i.test(c.href) ? await o.ctx.request.get(new URL(c.href, liste).href).catch(() => null) : null;
      const corps = r && r.ok() ? await r.body().catch(() => null) : null;
      if (estPdf(corps)) { const f = cheminDe(path.basename(new URL(c.href, liste).pathname)); fs.writeFileSync(f, corps); noter(f); }
      else o.log(`[${s.id}] lien ${c.i} (${ligne.slice(0, 40)}) : ${sansRequete(e.message.split('\n')[0])}`);
    }
    if (page.url() !== liste) await page.goto(liste, { waitUntil: 'domcontentloaded', timeout: 45000 }).then(() => o.attendre(page)).catch(() => {});
  }
}

/**
 * D483 : PDF dont l'adresse est lue sans clic (s.lienDirect : motif avec le mois et le numéro ; Free, où le clic ne donne rien).
 * Seulement les mois finis absents de l'inventaire (o.manquants) : jamais un double d'une facture déjà rangée.
 * Même lecture seule que le clic : liens permis, domaines du site, aucune redirection suivie, gardé seulement si c'est un PDF.
 */
export async function prendreDirects(page, s, b, fin, o) {
  if (!o.manquants) { b.erreur = 'inventaire des documents illisible : aucune facture prise (risque de doubles)'; return; }
  const motif = new RegExp(s.lienDirect), vues = new Set();
  const liens = (await page.locator('a[href]').evaluateAll((l) => l.map((e) => ({ texte: (e.innerText || e.getAttribute('aria-label') || e.getAttribute('title') || '').trim().replace(/\s+/g, ' ').slice(0, 120), href: e.href, ligne: ((e.closest('tr, li, [role=row]') || e.parentElement || e).innerText || '').replace(/\s+/g, ' ').trim() }))).catch(() => [])).filter(lienPermis);
  o.log(`[${s.id}] page ${sansRequete(page.url())} : ${liens.length} lien(s) de PDF permis`);
  for (const l of liens) {
    if (b.pris >= o.max || Date.now() > fin) break;
    const { mois = '', numero } = (motif.exec(l.href) || {}).groups || {}, m = mois.replace(/(\d{4})(\d\d)/, '$1-$2'), cle = `${s.id}|n° ${numero}`;
    if (!numero) { o.log(`[${s.id}] ${net(l.ligne).slice(0, 40)} : adresse sans numéro de facture, pas pris`); continue; }
    if (vues.has(numero)) continue;
    vues.add(numero);
    if (o.pris[cle] || !o.manquants.includes(m)) { b.deja++; continue; }
    if (!adressePermise(l.href, o.domaines)) { o.log(`[${s.id}] facture ${numero} : adresse hors du site, jamais lue`); b.erreur = `facture ${m} pas prise`; continue; }
    const r = await page.context().request.get(l.href, { maxRedirects: 0, timeout: 25000 }).catch(() => null);
    const corps = r && r.ok() ? await r.body().catch(() => null) : null;
    if (!estPdf(corps)) { o.log(`[${s.id}] facture ${numero} : pas de PDF à son adresse (réponse ${r ? r.status() : 'absente'})`); b.erreur = `facture ${m} pas prise`; continue; }
    const f = path.join(o.sortie, `${o.propre(`${s.id} - facture ${m} - n° ${numero}`)}.pdf`);
    fs.writeFileSync(f, corps); o.pris[cle] = o.jour; b.pris++; o.log(`[${s.id}] pris : ${path.basename(f)}`);
  }
}

/** Factures derrière un lien (s.lienFacture : { texte, domaine }) : chaque page est ouverte, un PDF pris, clé = ligne de la liste. */
export async function suivreFactures(page, s, b, fin, o) {
  const { texte, domaine } = s.lienFacture, motif = new RegExp(texte, 'i');
  const lignes = await page.locator('a[href]').evaluateAll((l) => l.map((e) => ({ texte: (e.innerText || '').trim(), href: e.href, ligne: ((e.closest('tr, li, [role=row]') || e.parentElement || e).innerText || '').replace(/\s+/g, ' ').trim() }))).catch(() => []);
  const factures = lignes.filter((x) => motif.test(x.texte) && !INTERDIT.test(x.texte) && adressePermise(x.href, [domaine]));
  o.log(`[${s.id}] ${factures.length} facture(s) à ouvrir sur ${domaine}`);
  for (const f of factures) {
    if (b.pris >= o.max || Date.now() > fin) break;
    if (o.pris[`${s.id}|${f.ligne.slice(0, 80)}|`]) { b.deja++; continue; }
    await page.goto(f.href, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await o.attendre(page);
    await prendreLiens(page, s, b, fin, { ...o, cleFixe: f.ligne, domaines: [...o.domaines, domaine] });
  }
}
