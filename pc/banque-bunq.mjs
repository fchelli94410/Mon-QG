// D287 (16/12/2026) : relevés bunq, chemin suivi le 16/12, rejoué par le robot sans IA après la validation de Franck dans son appli
// (pc/connexion-bunq.mjs) : /user/<n>/account/<id>/export-statements, dates du mois, « Exporter » (PDF). Lecture seule. Mois finis
// seulement, un PDF par compte et par mois ; mois déjà rangé = pas redemandé. Comptes : regles.json de OneDrive (« bunqComptes » :
// { depuis: "AAAA-MM", comptes: { nom: id } }, hors GitHub) ; rangement par pc/ranger.mjs (IBAN lu dans le PDF).
import fs from 'node:fs';
import path from 'node:path';
import { moisFinis, anFini } from './fouille.mjs';

const fr = (d) => d.split('-').reverse().join('-');
/** Période couverte par un relevé rangé « AAAA-MM-JJ - Releve bunq X (AAAA-MM-JJ au …) » : [du, au] ; sans période = son seul mois. */
const couvre = (nom, compte, du, au) => { const m = /^(20\d\d-\d\d-\d\d) - Releve bunq (\S+?)(?: \((20\d\d-\d\d-\d\d) au [^)]*\))?(?: \(\d+\))?\.pdf$/.exec(nom); return !!m && m[2] === compte && m[1] >= au && (m[3] || `${m[1].slice(0, 7)}-01`) <= du; };
/** Relevés à prendre : { nom, id, mois, du, au } des mois finis, sauf ceux déjà rangés ou déjà pris. */
export function relevesBunq(conf, { jour, pris, ranges }) {
  const l = [];
  for (const mois of moisFinis(jour)) {
    if (mois < conf.depuis) continue;
    const [a, m] = mois.split('-').map(Number), au = new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
    for (const [nom, id] of Object.entries(conf.comptes || {})) {
      if (!/^\d+$/.test(String(id)) || pris[`bunq|releve|${nom}|${mois}`] || (ranges || []).some((x) => couvre(x, nom, `${mois}-01`, au))) continue;
      l.push({ nom, id: String(id), mois, du: fr(`${mois}-01`), au: fr(au) });
    }
  }
  return l;
}

export async function prendreBunq(page, s, b, fin, o) {
  const conf = (o.prive || {}).bunqComptes, u = /^https:\/\/web\.bunq\.com\/user\/(\d+)\//.exec(page.url());
  if (!conf || !conf.comptes || !/^20\d\d-\d\d$/.test(conf.depuis || '')) { b.erreur = 'connecté ; comptes bunq absents de regles.json'; return; }
  if (!u) { b.erreur = 'connecté ; espace bunq pas reconnu dans l’adresse'; return; }
  const a = anFini(o.jour), ranges = !o.onedrive ? [] : [a - 1, a].flatMap((x) => { const d = path.join(o.onedrive, '03 - Finances personnelles', 'Banques', 'bunq', String(x)); return fs.existsSync(d) ? fs.readdirSync(d) : []; });
  const l = relevesBunq(conf, { jour: o.jour, pris: o.pris, ranges });
  o.log(`[${s.id}] ${l.length} relevé(s) à prendre`);
  for (const r of l) {
    if (Date.now() > fin) { b.erreur = 'arrêt avant la fin : la suite au prochain passage'; return; }
    try {
      await page.goto(`https://web.bunq.com/user/${u[1]}/account/${r.id}/export-statements`, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.locator('input[name=dateFrom]').waitFor({ timeout: 20000 });
      await page.waitForTimeout(o.pause ?? 2500);
      for (const [nom, v] of [['dateFrom', r.du], ['dateTo', r.au]]) {
        const c = page.locator(`input[name=${nom}]`);
        await c.click(); await c.press('Control+a'); await c.pressSequentially(v, { delay: 60 }); await page.keyboard.press('Tab'); await page.waitForTimeout(o.pause ?? 700);
      }
      if (!page.url().includes(`/account/${r.id}/`)) throw new Error('la page affiche un autre compte');
      if ((await page.inputValue('input[name=dateFrom]')) !== r.du || (await page.inputValue('input[name=dateTo]')) !== r.au) throw new Error('dates pas acceptées par la page');
      // Chrome annule l'enregistrement du PDF (vu le 16/12) : le fichier fabriqué par la page est lu dans la page
      await page.evaluate(() => { const w = /** @type {any} */ (window); w.qgPdf = []; if (!w.qgAncien) { w.qgAncien = URL.createObjectURL; URL.createObjectURL = (x) => { w.qgPdf.push(x); return w.qgAncien.call(URL, x); }; } });
      const recu = page.waitForEvent('download', { timeout: 45000 }).catch(() => null);
      await page.getByRole('button', { name: 'Exporter', exact: true }).click({ timeout: 10000 });
      await recu; await page.waitForTimeout(o.pause ?? 1000);
      const b64 = await page.evaluate(() => { const x = /** @type {any} */ (window).qgPdf.find((y) => y.type === 'application/pdf'); return x ? new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(String(f.result).split(',')[1]); f.readAsDataURL(x); }) : null; });
      const pdf = b64 ? Buffer.from(b64, 'base64') : Buffer.alloc(0);
      if (pdf.subarray(0, 5).toString() !== '%PDF-') throw new Error('PDF pas reçu');
      fs.writeFileSync(path.join(o.sortie, `${s.id} - releve ${r.mois} - ${r.nom}.pdf`), pdf);
      o.pris[`bunq|releve|${r.nom}|${r.mois}`] = o.jour; b.pris++; o.garder?.();
    } catch (e) { b.erreur = `relevé ${r.nom} ${r.mois} pas pris`; o.log(`[${s.id}] ${b.erreur} : ${e.message.split('\n')[0].replace(/https?:\S+/g, '(adresse)')}`); }
  }
}
