// D209 (15/12/2026) : relevés N26 pris par le robot du PC, après sa connexion et la validation de Franck dans l'appli du téléphone.
// LECTURE SEULE : page « Téléchargements » du compte, puis chaque relevé mensuel (lien direct vers un PDF). Le mois en cours n'est
// pas pris (pas fini) ; les boutons « Demander » et « Télécharger » (formulaires) ne sont jamais cliqués.
import fs from 'node:fs';
import path from 'node:path';

const RELEVE = /^https:\/\/app\.n26\.com\/download-statement\/([a-z_]*statement)-(\d{4}-\d{2})$/;

/** Relevés à prendre : mois finis, depuis janvier de (année - annees), du plus récent au plus ancien, sans doublon. */
export function relevesN26(adresses, { jour, annees }) {
  const debut = `${Number(jour.slice(0, 4)) - annees}-01`, vus = new Set(), l = [];
  for (const u of adresses || []) {
    const m = String(u).match(RELEVE);
    if (!m || vus.has(u) || m[2] < debut || m[2] >= jour.slice(0, 7)) continue;
    vus.add(u); l.push({ url: u, mois: m[2], nom: `${m[1]}-${m[2]}` });
  }
  return l.sort((a, b) => b.mois.localeCompare(a.mois) || a.nom.localeCompare(b.nom));
}

export async function prendreN26(page, s, b, fin, o) {
  const releves = page.locator('a[href*="/download-statement/"]'), lien = page.locator('a[href*="/downloads/"]').first();
  const la = (l, ms) => l.first().waitFor({ state: 'attached', timeout: ms }).then(() => true).catch(() => false);
  if (!(await la(releves, 2000))) {
    if (!(await la(lien, 20000))) { b.erreur = 'connecté ; page « Téléchargements » introuvable'; return; }
    await lien.evaluate((e) => e.click());
    await la(releves, 20000);
  }
  const regle = (o.liste || []).find((r) => r.id === 'releves');
  const l = relevesN26(await releves.evaluateAll((x) => x.map((e) => e.href)), { jour: o.jour, annees: regle ? regle.annees : 3 });
  if (!l.length) { b.erreur = 'connecté ; aucun relevé listé'; return; }
  o.log(`[${s.id}] ${l.length} relevé(s) mensuel(s) dans la liste à prendre`);
  let rates = 0;
  for (const r of l) {
    const cle = `${s.id}|releve|${r.nom}`;
    if (o.pris[cle]) { b.deja++; continue; }
    if (Date.now() > fin || rates >= 3) { b.erreur = 'arrêt avant la fin : la suite au prochain passage'; break; }
    const demander = () => page.evaluate(async (u) => {
      const x = await fetch(u, { credentials: 'include' }); if (!x.ok) return { statut: x.status };
      const o8 = new Uint8Array(await x.arrayBuffer()); let c = ''; for (let i = 0; i < o8.length; i += 32768) c += String.fromCharCode(...o8.subarray(i, i + 32768)); return { statut: x.status, b64: btoa(c) };
    }, r.url).catch((e) => ({ statut: e.message.split('\n')[0] }));
    const lire = async () => { const t = await demander(), c = t.b64 ? Buffer.from(t.b64, 'base64') : null; return { statut: t.statut, pdf: c && c.subarray(0, 5).toString() === '%PDF-' ? c : null }; };
    // après une dizaine de relevés, N26 répond une autre page pendant un moment (vu le 15/12) : pause, puis le même relevé
    let { statut, pdf } = await lire();
    for (let i = 0; i < 3 && !pdf && Date.now() < fin; i++) { await page.waitForTimeout(20000); ({ statut, pdf } = await lire()); }
    if (!pdf) { rates++; o.log(`[${s.id}] pas pris : ${r.nom} (réponse ${statut})`); continue; }
    fs.writeFileSync(path.join(o.sortie, `${s.id} - releve ${r.mois} - ${r.nom}.pdf`), pdf);
    o.pris[cle] = o.jour; b.pris++; o.garder?.();
    await page.waitForTimeout(o.pause ?? 3000);
  }
}
