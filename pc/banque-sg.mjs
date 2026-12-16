// D215 (15/12/2026) : documents de Société Générale pris par le robot du PC, après sa connexion. LECTURE SEULE : la page
// « Documents », compte par compte et année par année. Jamais un virement, un formulaire ni la déclaration de résidence fiscale.
import fs from 'node:fs';
import path from 'node:path';
import { prendreOperations } from './banque-bred.mjs'; // D289 : même demande et même tableau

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

// D289 (16/12/2026) : opérations d'un compte, LECTURE SEULE : liste des comptes puis liste des opérations, par paquets.
const CBO = '/icd/cbo/data/', SUITE = '&an200_operationsSupplementaires=true';
const chiffres = (n) => String(n ?? '').replace(/\D/g, '');
const jourMs = (v) => (/^\d{12,13}$/.test(String(v ?? '')) ? new Date(Number(v)).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }) : '');
const montantDe = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : /^-?\d+(\.\d{1,2})?$/.test(v) ? Number(v) : null);
const formes = (x) => Object.entries(x || {}).map(([k, v]) => `${k}:${v === null ? 'vide' : typeof v}`).join(' '); // noms et formes seulement, jamais une valeur
const appelerSg = (page, u) => page.evaluate(async (x) => {
  try {
    if (!/(^|\.)sg\.fr$/.test(location.hostname)) return { refus: 'pas sur le site de la banque' };
    const r = await fetch(x, { credentials: 'include', signal: AbortSignal.timeout(30000) }); return r.ok ? await r.json() : { refus: r.status };
  } catch (e) { return { refus: e.name }; }
}, u).catch(() => ({ refus: 'page en cours de changement' }));
const bonne = (r, quoi) => { if (!r || r.refus || r.commun?.statut !== 'OK' || !r.donnees) throw new Error(`connecté ; ${quoi} : réponse illisible (${r?.refus || 'erreur du site'})`); return r.donnees; };
/** Toutes les opérations du compte depuis « du », ou une erreur : jamais une liste partielle ni une valeur devinée. */
export async function lireOperationsSg(page, { compte, du, au }, pause = 3000) {
  let rc = await appelerSg(page, `${CBO}liste-prestation-v2-authsec.json?an200_typePrestations=PRESTATIONS_AVEC_MONTANT`);
  for (let n = 0; n < 4 && rc?.refus; n++) { await page.waitForTimeout(pause); rc = await appelerSg(page, `${CBO}liste-prestation-v2-authsec.json?an200_typePrestations=PRESTATIONS_AVEC_MONTANT`); }
  const groupes = Object.values(bonne(rc, 'liste des comptes').syntheseParGroupeProduit || {}), c = groupes.flatMap((g) => g?.prestations || []).filter((x) => chiffres(compte).length >= 8 && chiffres(x.numeroCompteFormate).endsWith(chiffres(compte)));
  if (c.length !== 1 || c[0].produit !== 'COMPTE_COURANT' || !c[0].idTechnique) throw new Error('connecté ; compte demandé introuvable sur le site');
  const devise = net(c[0].soldes?.devise); if (!devise) throw new Error('connecté ; devise du compte illisible');
  const u = `${CBO}liste-operations-authsec.json?b64e200_prestationIdTechnique=${encodeURIComponent(c[0].idTechnique)}`;
  let lues = [], fini = false; const paquets = [];
  for (let n = 0; n < 40 && !fini; n++) {
    let rep = await appelerSg(page, n ? u + SUITE : u);
    if (/err_tech/.test(rep?.commun?.raison || '')) { await page.waitForTimeout(pause); rep = await appelerSg(page, n ? u + SUITE : u); } // erreur passagère du site : relue une fois
    // vide écrit par le site (null) = plus rien à lire ; champ absent = page inconnue, erreur
    const d = bonne(rep, 'opérations'), p = d.listeOperations === null ? [] : d.listeOperations, q = d.recapitulatifCompte?.chargerPlusOperations, plus = q === null ? false : q;
    if (!Array.isArray(p) || typeof plus !== 'boolean') throw new Error(`connecté ; opérations illisibles (${formes(d)} ; ${formes(d.recapitulatifCompte)})`);
    // le site rend la suite seule, ou tout depuis le début : reconnu en comparant, jamais supposé
    const tout = lues.length > 0 && p.length >= lues.length && lues.every((x, i) => JSON.stringify(x) === JSON.stringify(p[i]));
    if (tout && p.length === lues.length && plus) throw new Error('connecté ; la suite des opérations ne vient pas : rien gardé');
    const neuves = tout ? p.slice(lues.length) : p;
    if (plus && !neuves.length) throw new Error('connecté ; la suite des opérations ne vient pas : rien gardé');
    lues = lues.concat(neuves); paquets.push(neuves); fini = !plus; // lu jusqu'au bout : l'ordre des paquets n'est pas prouvé
  }
  if (!fini) throw new Error('connecté ; trop d’opérations : rien gardé');
  const ids = lues.map((x) => String(x.idOpe ?? '')).filter((x) => /\/.*\//.test(x) && !/^(0|null)\//.test(x));
  if (new Set(ids).size !== ids.length) throw new Error('connecté ; la même opération est revenue deux fois : rien gardé');
  // sans numéro (opération du jour, total de carte) : la même ligne dans deux paquets est peut-être une répétition
  const deja = new Set();
  for (const p of paquets) { const ici = p.map((x) => JSON.stringify([x.dateOpe, x.mnt, x.libOpe, x.libOpeComplet, x.statutOperation])); p.forEach((x, i) => { if (!ids.includes(String(x.idOpe ?? '')) && deja.has(ici[i])) throw new Error('connecté ; la même opération est peut-être revenue deux fois : rien gardé'); }); ici.forEach((x) => deja.add(x)); }
  const toutes = lues.map((x) => {
    const l = { date: jourMs(x.dateOpe), valeur: jourMs(x.dateChargement), libelle: net(x.libOpe), details: net(x.libOpeComplet), montant: montantDe(x.mnt), devise, aVenir: x.statutOperation !== 'COMPTABILISE' };
    const texte = typeof x.libOpe === 'string' && (x.libOpeComplet == null || typeof x.libOpeComplet === 'string'), valeur = x.dateChargement == null || l.valeur;
    if (!texte || !valeur || !['COMPTABILISE', 'INTRADAY'].includes(x.statutOperation) || !l.date || (l.date > au && !l.aVenir) || l.montant === null) throw new Error(`connecté ; une opération pas lisible en entier (${formes(x)}) : rien gardé`);
    return l;
  });
  if (!toutes.some((l) => l.date <= du)) throw new Error('connecté ; le site ne remonte pas jusqu’à la date demandée (historique limité) : rien gardé');
  const carte = lues.reduce((n, x) => n + (x.listeOpeFilles?.length || 0), 0);
  return Object.assign(toutes.filter((l) => l.date >= du), { note: carte ? `détail de carte pas repris : ${carte} achat(s)` : '' });
}

export async function prendreSg(page, s, b, fin, o) {
  if (o.operations) return prendreOperations(page, s, b, o, lireOperationsSg);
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
