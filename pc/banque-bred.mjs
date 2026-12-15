// D215 (15/12/2026) : documents de la BRED pris par le robot du PC, après sa connexion. LECTURE SEULE : le « Secur e-coffre »
// (Accéder à mes relevés de compte / coffre-fort), rubrique par rubrique, puis les PDF. Jamais la corbeille, un dépôt ou un envoi.
import fs from 'node:fs';
import path from 'node:path';

const net = (t) => String(t || '').replace(/\s+/g, ' ').trim();
// Rubriques du coffre → ligne de la liste fixe « listeBanque » (durée gardée) ; les impôts d'abord, les relevés ensuite.
// Pas prises : conventions, contrats de service, profil investisseur, propositions de conseil.
export const RUBRIQUES = [['-71', 'fiscal'], ['-63', 'prets'], ['-76', 'dat'], ['-92', 'frais'], ['-101', 'titres'], ['-55', 'litiges'], ['-111', 'prets'], ['-131', 'assurances'], ['-11', 'releves'], ['-51', 'operes']];

/** Documents d'une rubrique à prendre : { cle, nom, idBRED }, assez récents, sans confondre deux documents du même nom et du même jour. */
export function documentsBred(idSite, dossier, regle, an) {
  const vus = {}, out = [];
  for (const f of dossier.files || []) {
    const m = String(f.creation || '').match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    const id = String(f.idBRED || '').trim(); // trois formes vues le 15/12 : longue suite, « GED:n° », identifiant à tirets
    if (!m || !/^[0-9a-z][0-9a-z:-]{7,}$/i.test(id)) continue;
    const jour = `${m[3]}-${m[2]}-${m[1]}`;
    if (regle && regle.annees < 99 && jour < `${an - regle.annees}-01-01`) continue;
    const titre = `${jour} ${net(f.name)} - ${net(dossier.name)}`, n = vus[titre] = (vus[titre] || 0) + 1;
    const nom = `${`${idSite} - ${titre}`.replace(/[\\/:*?"<>|]+/g, '-').slice(0, 165)} (${n}).pdf`;
    out.push({ cle: `${idSite}|${nom}`, idBRED: id, nom }); // clé = nom du fichier : la liste se refait depuis le dossier si elle est perdue
  }
  return out;
}

const lireDossier = (page) => page.evaluate(() => {
  const e = document.querySelector('[ng-repeat*="currentFolder"]'); if (!e) return null;
  const s = window.angular.element(e).scope(), f = (s.data || s.$parent.data).currentFolder;
  return { id: String(f.id), name: f.name, files: (f.files || []).map((x) => ({ name: x.name, creation: String(x.creation || ''), idBRED: x.idBRED })), folders: (f.folders || []).map((x) => String(x.id)) };
}).catch(() => null);
async function ouvrirDossier(page, id, pause) {
  await page.evaluate((i) => { location.hash = `#/safebox/${i}`; }, id);
  for (let i = 0; i < 6; i++) { await page.waitForTimeout(pause); const d = await lireDossier(page); if (d && d.id === String(id)) return d; }
  return null; // rubrique vide : la page n'affiche aucune ligne
}

export async function prendreBred(page, s, b, fin, o) {
  const pause = o.pause ?? 2000, an = Number(o.jour.slice(0, 4));
  if (!/#\/safebox/.test(page.url())) {
    const lien = page.getByText('Accéder à mes relevés de compte / coffre-fort', { exact: true }).first();
    if (!(await lien.waitFor({ state: 'attached', timeout: 30000 }).then(() => true).catch(() => false))) { b.erreur = 'connecté ; coffre des documents introuvable'; return; }
    await lien.evaluate((e) => (e.closest('a') || e).click());
    await page.waitForTimeout(pause * 2);
  }
  await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {}); // sans cela, le coffre reste vide (vu le 15/12)
  await page.waitForTimeout(pause * 4);
  if (!(await ouvrirDossier(page, '-1', pause))) { b.erreur = 'connecté ; coffre des documents illisible'; return; }
  let rates = 0, vus = 0;
  for (const [id, idRegle] of RUBRIQUES) {
    const regle = (o.liste || []).find((r) => r.id === idRegle), file = [id], faits = new Set();
    while (file.length) {
      const x = file.shift(); if (faits.has(x)) continue; faits.add(x);
      const d = await ouvrirDossier(page, x, pause); if (!d) { if (await ouvrirDossier(page, '-1', pause)) continue; b.erreur = 'session fermée par la banque : la suite au prochain passage'; return; } // rubrique vide, ou session tombée : la racine le dit
      file.push(...d.folders);
      const l = documentsBred(s.id, d, regle, an); vus += l.length;
      if (l.length) o.log(`[${s.id}] ${net(d.name).replace(/\d{4,}/g, '#')} : ${l.length} document(s) de la liste`);
      for (const doc of l) {
        if (o.pris[doc.cle]) { b.deja++; continue; }
        if (Date.now() > fin || rates >= 3) { b.erreur = 'arrêt avant la fin : la suite au prochain passage'; return; }
        const t = await page.evaluate(async (i) => {
          const r = await fetch(`services/applications/bank/file/get/${i}`, { credentials: 'include' }); if (!r.ok) return { statut: r.status };
          const o8 = new Uint8Array(await r.arrayBuffer()); let c = ''; for (let k = 0; k < o8.length; k += 32768) c += String.fromCharCode(...o8.subarray(k, k + 32768)); return { statut: r.status, b64: btoa(c) };
        }, doc.idBRED).catch((e) => ({ statut: e.message.split('\n')[0] }));
        const pdf = t.b64 ? Buffer.from(t.b64, 'base64') : null;
        if (!pdf || pdf.subarray(0, 5).toString() !== '%PDF-') { rates++; o.log(`[${s.id}] pas pris : ${doc.nom.replace(/\d{6,}/g, '#')} (réponse ${t.statut})`); continue; }
        fs.writeFileSync(path.join(o.sortie, doc.nom), pdf);
        o.pris[doc.cle] = o.jour; b.pris++; rates = 0; o.garder?.();
        await page.waitForTimeout(pause);
      }
    }
  }
  if (!vus) b.erreur = 'connecté ; aucun document listé dans le coffre';
}
