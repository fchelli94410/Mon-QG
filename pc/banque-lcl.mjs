// D220 (15/12/2026) : documents de LCL pris par le robot du PC, après sa connexion. LECTURE SEULE : page « Mes documents », dont le
// site lit deux listes (relevés des comptes ; crédits, fiscalité, assurances, frais), puis les PDF. Rien de cliqué, rien d'envoyé.
import fs from 'node:fs';
import path from 'node:path';

const net = (t) => String(t || '').replace(/\s+/g, ' ').trim();
const LISTES = /\/api\/user\/documents\/(accounts_statements|documents)\?/;

/** Ligne de la liste fixe « listeBanque » pour un titre de LCL, ou null (conventions, rendez-vous, garantie des dépôts). */
export function regleLcl(titre) {
  if (/imprim[ée] fiscal|attestation fiscale|\bifu\b/i.test(titre)) return 'fiscal';
  if (/int[ée]r[êe]ts sur pr[êe]t/i.test(titre)) return 'interets';
  if (/tableau d.amortissement|capitaux restant dus|assurance des emprunteurs|offre de pr[êe]t|contrat de pr[êe]t/i.test(titre)) return 'prets';
  if (/relev[ée] de frais/i.test(titre)) return 'frais';
  if (/contrat d.assurance/i.test(titre)) return 'assurances';
  if (/avis d.op[ée]r|coupon/i.test(titre)) return 'operes';
  return null;
}

/** Documents à prendre : { cle, nom, jeton }. Papiers d'abord (fiscaux, prêts), relevés ensuite, du plus récent au plus ancien. */
export function documentsLcl(idSite, { releves = [], papiers = [] }, { liste, an }) {
  const vus = {}, out = [], hors = new Set(), assez = (id, jour) => { const r = (liste || []).find((x) => x.id === id); return !!r && (r.annees >= 99 || jour >= `${an - r.annees}-01-01`); };
  const ajouter = (jour, texte, jeton) => {
    const t = `${jour} ${texte}`, n = vus[t] = (vus[t] || 0) + 1;
    const nom = `${`${idSite} - ${t}`.replace(/[\\/:*?"<>|]+/g, '-').slice(0, 165)} (${n}).pdf`;
    out.push({ cle: `${idSite}|${nom}`, nom, jeton });
  };
  const tri = (l) => l.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d.datprddoccli || '') && d.downloadToken).sort((a, b) => b.datprddoccli.localeCompare(a.datprddoccli));
  for (const d of tri(papiers)) {
    const titre = net(d.liblg_typdoc), id = regleLcl(titre);
    if (!id) { hors.add(titre); continue; }
    if (assez(id, d.datprddoccli)) ajouter(d.datprddoccli, titre, d.downloadToken);
  }
  for (const d of tri(releves)) if (assez('releves', d.datprddoccli)) ajouter(d.datprddoccli, `Releve de compte - ${net(d.numageclicl)}${net(d.numcptclicl)}${net(d.codlccpt)}`, d.downloadToken);
  return { docs: out, hors: [...hors] };
}

export async function prendreLcl(page, s, b, fin, o) {
  const pause = o.pause ?? 1500;
  // les deux listes sont lues quand la page les demande elle-même ; son en-tête d'accès ne sort jamais de la mémoire du robot
  const attendre = (nom) => page.waitForResponse((r) => r.request().method() === 'GET' && LISTES.exec(r.url())?.[1] === nom, { timeout: 60000 }).catch(() => null);
  const [rr, rp] = await Promise.all([attendre('accounts_statements'), attendre('documents'), page.goto('https://monespace.lcl.fr/mes-documents/derniers-documents', { waitUntil: 'domcontentloaded', timeout: 45000 })]);
  const releves = rr?.ok() ? await rr.json().catch(() => null) : null, papiers = rp?.ok() ? await rp.json().catch(() => null) : null;
  if (!Array.isArray(releves) || !Array.isArray(papiers)) { b.erreur = 'connecté ; liste des documents illisible'; return; }
  const acces = (await rr.request().allHeaders())['x-authorization'] || '';
  const { docs, hors } = documentsLcl(s.id, { releves, papiers }, { liste: o.liste, an: Number(o.jour.slice(0, 4)) });
  o.log(`[${s.id}] ${releves.length + papiers.length} document(s) à la banque, ${docs.length} dans la liste à prendre${hors.length ? ` ; titres hors liste, laissés : ${hors.join(', ')}` : ''}`);
  let rates = 0;
  for (const d of docs) {
    if (o.pris[d.cle]) { b.deja++; continue; }
    if (Date.now() > fin || rates >= 3) { b.erreur = 'arrêt avant la fin : la suite au prochain passage'; return; }
    const t = await page.evaluate(async ([jeton, a]) => {
      const r = await fetch(`/api/user/documents/download?downloadToken=${encodeURIComponent(jeton)}`, { credentials: 'include', headers: { 'x-authorization': a } }); if (!r.ok) return { statut: r.status };
      const o8 = new Uint8Array(await r.arrayBuffer()); let c = ''; for (let k = 0; k < o8.length; k += 32768) c += String.fromCharCode(...o8.subarray(k, k + 32768)); return { statut: r.status, b64: btoa(c) };
    }, [d.jeton, acces]).catch(() => ({ statut: 'page fermée' }));
    if (t.statut === 401 || t.statut === 403) { b.erreur = 'session fermée par la banque : la suite au prochain passage'; return; }
    const pdf = t.b64 ? Buffer.from(t.b64, 'base64') : null;
    if (!pdf || pdf.subarray(0, 5).toString() !== '%PDF-') { rates++; o.log(`[${s.id}] pas pris : ${d.nom.replace(/\d{6,}/g, '#')} (réponse ${t.statut})`); continue; }
    fs.writeFileSync(path.join(o.sortie, d.nom), pdf);
    o.pris[d.cle] = o.jour; b.pris++; rates = 0; o.garder?.();
    await page.waitForTimeout(pause);
  }
}
