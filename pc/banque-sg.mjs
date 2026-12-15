// D215 (15/12/2026) : documents de Société Générale pris par le robot du PC, après sa connexion. LECTURE SEULE : la page
// « Documents », compte par compte et année par année. Jamais un virement, un formulaire ni la déclaration de résidence fiscale.
import fs from 'node:fs';
import path from 'node:path';

export const DOCUMENTS_SG = 'https://particuliers.sg.fr/icd/epe/index-authsec.html#/sg/pri/e-document';
const net = (t) => String(t || '').replace(/\s+/g, ' ').trim();
const jourFr = (j) => j.split('-').reverse().join('/');

/** Ligne de la liste fixe « listeBanque » pour un document, d'après le titre écrit par la banque ; null = pas dans la liste. */
export function regleSg(titre) {
  if (/imprim[ée] fiscal|attestation fiscale|\bifu\b/i.test(titre)) return 'fiscal';
  if (/frais/i.test(titre)) return 'frais';
  if (/[ée]ch[ée]ance/i.test(titre)) return 'assurances';
  if (/avis (de (rachat|versement|arbitrage)|d.op[ée]r)/i.test(titre)) return 'operes';
  if (/situation/i.test(titre)) return 'titres';
  return /relev[ée] de compte/i.test(titre) ? 'releves' : null;
}

/** Documents d'une réponse du site : { cle, nom, regle, ref, jour }. Sans date lue sur le site, le document est laissé. */
export function documentsSg(idSite, compte, donnees, liste, an) {
  const e = donnees?.edocumentDto || {}, fin4 = String(compte.numero || '').replace(/\D/g, '').slice(-4), vus = {}, out = [];
  const tous = [
    ...(e.listCleReleveDto || []).map((d) => ({ d, jour: d.dateArrete ? new Date(Number(d.dateArrete)).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }) : null, arrete: true })),
    ...(e.listCleRelevesAnnuellesDto || []).map((d) => { const m = net(d.labelReleve).match(/(\d{2})\/(\d{2})\/(\d{4})\s*$/); return { d, jour: m ? `${m[3]}-${m[2]}-${m[1]}` : null, arrete: false }; }),
  ];
  for (const { d, jour, arrete } of tous) {
    const titre = net(d.labelReleve), regle = (liste || []).find((r) => r.id === regleSg(titre));
    if (!jour || !d.referenceTechniqueEncode || !regle || (regle.annees < 99 && jour < `${an - regle.annees}-01-01`)) continue;
    const t = net(`${jour} ${titre} - ${compte.libelle}${fin4 ? ` ${fin4}` : ''}`), n = vus[t] = (vus[t] || 0) + 1;
    const nom = `${`${idSite} - ${t}`.replace(/[\\/:*?"<>|]+/g, '-').slice(0, 165)} (${n}).pdf`;
    out.push({ cle: `${idSite}|${nom}`, nom, jour, arrete, regle: regle.id, ref: d.referenceTechniqueEncode, prestation: d.idTechniquePrestation });
  }
  return out;
}

const lire = (page, u) => page.evaluate(async (x) => { const r = await fetch(x, { credentials: 'include' }); return r.ok ? r.json() : null; }, u).catch(() => null);

export async function prendreSg(page, s, b, fin, o) {
  const pause = o.pause ?? 1500, an = Number(o.jour.slice(0, 4)), q = encodeURIComponent;
  await page.goto(DOCUMENTS_SG, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(pause * 4);
  const ab = (await lire(page, 'data/get-all-abonnements-authsec.json'))?.donnees?.listAbonnementEDocumentDto;
  if (!ab?.length) { b.erreur = 'connecté ; liste des documents illisible'; return; }
  const transverse = (a) => /transverses/i.test(a.libellePrestation), vus = new Set(), hors = new Set();
  let rates = 0;
  for (const a of [...ab].sort((x, y) => transverse(y) - transverse(x))) for (let y = an; y >= an - 5; y--) { // les impôts d'abord ; le site garde 72 mois au plus
    const de = `${y}-01-01`, a1 = y === an ? o.jour : `${y}-12-31`;
    // une année entière rend l'IFU mais pas le rapport de situation de fin d'année : il faut le demander sur trois mois
    const periodes = transverse(a) && `${y}-10-01` <= a1 ? [[de, a1], [`${y}-10-01`, a1]] : [[de, a1]];
    for (const [d1, d2] of periodes) {
      const r = await lire(page, `data/get-all-releves-authsec.json?b64e200_prestationIdTechnique=${q(a.prestationIdTechnique)}&dt10_dateDebut=${q(jourFr(d1))}&dt10_dateFin=${q(jourFr(d2))}`);
      if (!r || Date.now() > fin) { b.erreur = r ? 'arrêt avant la fin : la suite au prochain passage' : 'session fermée par la banque : la suite au prochain passage'; return; }
      for (const d of r.donnees?.edocumentDto?.listCleReleveDto || []) if (!regleSg(net(d.labelReleve))) hors.add(net(d.labelReleve));
      if (r.commun?.statut !== 'OK') { b.erreur = `connecté ; ${net(a.libellePrestation)} ${y} illisible`; o.log(`[${s.id}] ${b.erreur}`); continue; }
      // la référence d'un PDF ne vaut que jusqu'à la liste suivante (vu le 15/12) : chaque liste est prise avant d'ouvrir la suivante
      for (const d of documentsSg(s.id, { libelle: net(a.libellePrestation), numero: a.numeroCompteFormate }, r.donnees, o.liste, an)) {
        if (vus.has(d.cle)) continue; vus.add(d.cle);
        if (o.pris[d.cle]) { b.deja++; continue; }
        if (Date.now() > fin || rates >= 3) { b.erreur = 'arrêt avant la fin : la suite au prochain passage'; return; }
        const t = await page.evaluate(async (x) => {
          const p = await fetch(x, { credentials: 'include' }); if (!p.ok) return { statut: p.status };
          const o8 = new Uint8Array(await p.arrayBuffer()); let c = ''; for (let k = 0; k < o8.length; k += 32768) c += String.fromCharCode(...o8.subarray(k, k + 32768)); return { statut: p.status, b64: btoa(c) };
        }, `pdf/edocument-authsec.pdf?b64e200_prestationIdTechnique=${q(d.prestation)}&b64e200_refTechnique=${q(d.ref)}&b64e200_actionRequise=attachment&dt10_dateDebut=${q(jourFr(d1))}&dt10_dateFin=${q(jourFr(d2))}${d.arrete ? `&dt10_dateArrete=${q(jourFr(d.jour))}` : ''}&an200_webView=false`).catch((e) => ({ statut: e.message.split('\n')[0] }));
        const pdf = t.b64 ? Buffer.from(t.b64, 'base64') : null;
        await page.waitForTimeout(pause);
        if (!pdf || pdf.subarray(0, 5).toString() !== '%PDF-') { rates++; o.log(`[${s.id}] pas pris : ${d.nom} (réponse ${t.statut})`); continue; }
        fs.writeFileSync(path.join(o.sortie, d.nom), pdf);
        o.pris[d.cle] = o.jour; b.pris++; rates = 0; o.garder?.();
      }
    }
  }
  if (!vus.size) b.erreur ||= 'connecté ; aucun document de la liste';
  else o.log(`[${s.id}] ${vus.size} document(s) de la liste${hors.size ? ` ; titres hors liste, laissés : ${[...hors].join(', ')}` : ''}`);
}
