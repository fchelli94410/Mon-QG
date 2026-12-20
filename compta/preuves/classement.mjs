#!/usr/bin/env node
// Robot « Classement » (plan de reconstruction, étape 4 ; règles 1, 2, 3, 4, 6, 11). Sans IA. Lecture seule.
//   node compta/preuves/classement.mjs --an=2025
// Prend les lignes du journal de banque (étape 2B), ventile chaque prélèvement de carte à débit différé en ses achats lus sur
// le même relevé (compta/preuves/releves.js › lireCartesDifferees), classe chaque ligne par la première règle écrite de
// config/classement.json, puis juge : 0 ligne à classer, exceptions ≤ 5 %, et pour chaque compte du plan comptable (et chaque
// prêt) les lignes classées = les écritures du FEC du cabinet (hors écritures déjà jugées à l'étape 3). Un écart ne bloque
// plus s'il est inscrit dans compta/ecarts-acceptes.json (source « classement ») avec la même empreinte.
// Journal PUBLIC : aucun montant, aucun libellé de banque, aucun nom de fichier.

import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { appli, sansChiffre, texteDuPdf } from './charger.mjs';
import { lireCartesDifferees, jugerCartesDifferees } from './releves.js';
import { lireFec, priseParSource } from './intermediaires.js';
import { texteBrut, inscritsOrphelins } from './intermediaires.mjs';
import { VERSION_CLASSEMENT, controlerConfig, ecartsClassement, jugerClassement, sansPied, unites } from './classement.js';
import { VERSION_RELIER, fenetreDuNom, relierPieces } from './relier.js';

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v === undefined ? true : v]; }));
const AN = Number(args.an);
const RACINE = new URL('../../', import.meta.url);
const DEBUT = Date.now();
// le robot a 20 min (compta-classement.yml) : l'OCR s'arrête 5 min avant
const FIN_ROBOT = DEBUT + 15 * 60 * 1000;
const PART_EXCEPTIONS_MAX = 0.05;

/** texte d'un scan par OCR (pdftoppm puis tesseract, 3 pages au plus) ; '' si l'outil manque ou échoue */
function ocrDuPdf(/** @type {Buffer} */ octets) {
  const d = mkdtempSync(join(tmpdir(), 'ocr-'));
  try {
    writeFileSync(join(d, 'p.pdf'), octets);
    execFileSync('pdftoppm', ['-r', '200', '-l', '3', '-png', join(d, 'p.pdf'), join(d, 'i')], { timeout: 20000, stdio: ['ignore', 'ignore', 'ignore'] });
    return readdirSync(d).filter((f) => f.endsWith('.png')).sort().map((f) => execFileSync('tesseract', [join(d, f), '-', '-l', 'fra'], { timeout: 20000, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8')).join('\n');
  } catch { return ''; } finally { rmSync(d, { recursive: true, force: true }); }
}

async function main() {
  if (!AN) throw new Error('--an=AAAA manquant');
  const cfg = JSON.parse(readFileSync(new URL('config/classement.json', RACINE), 'utf8'));
  const inter = JSON.parse(readFileSync(new URL('config/intermediaires.json', RACINE), 'utf8'));
  const inscrits = (JSON.parse(readFileSync(new URL('compta/ecarts-acceptes.json', RACINE), 'utf8')).ecarts || []).filter((/** @type {any} */ e) => e.source === 'classement');
  let bloquants = 0;
  const defauts = controlerConfig(cfg);
  for (const d of defauts) { bloquants++; console.log(`ÉCART règles : ${d}`); }
  const lignes = await appli(`op=lignes&an=${AN}`);
  if (!lignes.ok) { console.log(`::error::journal de banque : ${sansChiffre(lignes.erreur)}`); process.exit(1); }
  const f = await appli(`op=fec&an=${AN}`);
  const octetsFec = f.ok ? Buffer.from(f.contenu, 'base64') : null;
  const fec = octetsFec && crypto.createHash('sha256').update(octetsFec).digest('hex') === f.empreinte ? lireFec(texteBrut(octetsFec)) : null;
  if (!fec) { bloquants++; console.log(`ÉCART FEC ${AN} absent (${f.ok ? 'empreinte fausse' : sansChiffre(f.erreur)})`); }
  // cartes à débit différé : le détail est imprimé sur le relevé lui-même (la pièce de la ventilation)
  const releves = await appli(`op=releves&an=${AN}`);
  if (!releves.ok) { console.log(`::error::liste des relevés : ${sansChiffre(releves.erreur)}`); process.exit(1); }
  /** @type {any[]} */ const ventilations = [];
  let nbCartes = 0, nbAchats = 0;
  for (const c of releves.comptes) {
    for (const fi of [...c.annee, ...c.suivante.slice(0, 1)]) {
      const p = await appli(`op=pdf&compte=${encodeURIComponent(c.id)}&id=${encodeURIComponent(fi.id)}`);
      if (!p.ok) { bloquants++; console.log(`ÉCART ${c.id} : relevé injoignable (${sansChiffre(p.erreur)})`); continue; }
      const octets = Buffer.from(p.pdf, 'base64');
      const empreinte = crypto.createHash('sha256').update(octets).digest('hex');
      if (empreinte !== p.empreinte) { bloquants++; console.log(`ÉCART ${c.id} : relevé changé pendant le téléchargement`); continue; }
      const blocs = lireCartesDifferees(texteDuPdf(octets));
      if (!blocs.length) continue;
      const ops = lignes.lignes.filter((/** @type {any} */ l) => l.releve === empreinte);
      const jc = jugerCartesDifferees(blocs, ops);
      for (const e of jc.ecarts) { bloquants++; console.log(`ÉCART ${c.id} carte à débit différé : ${e}`); }
      blocs.forEach((b, i) => {
        const r = jc.ventilees[i];
        if (r === null || r === undefined) return;
        const l = ops.find((/** @type {any} */ o) => o.rang === r);
        ventilations.push({ ligne: { compte: l.compte, releve: empreinte, rang: r }, parts: b.ops });
        nbCartes++; nbAchats += b.ops.length;
      });
    }
  }
  const us = unites(lignes.lignes.map((/** @type {any} */ l) => ({ ...l, libelle: String(l.libelle).normalize('NFC') })), ventilations);
  const j = jugerClassement({ unites: us, fec, cfg, an: AN, prisParSource: priseParSource(inter.sources) });
  console.log(`${AN} : ${j.unites} lignes à classer (dont ${nbAchats} achats de ${nbCartes} prélèvement(s) de carte ventilés), règles ${VERSION_CLASSEMENT} (${cfg.regles.length})`);
  console.log(`par catégorie : ${Object.entries(j.parType).map(([k, n]) => `${k} ${n}`).join(', ')}`);
  if (j.aClasser.length) { bloquants++; console.log(`ÉCART ${j.aClasser.length} ligne(s) sans règle (« à classer », règle 2)`); }
  // « pièce attendue » : la règle est écrite mais la catégorie se lit sur la pièce (étape 5) : la ligne n'est PAS finie
  console.log(`lignes dont la catégorie attend sa pièce (étape 5, non finies) : ${j.parType.piece || 0}`);
  // étape 5 (relevé, pas encore bloquant) : chaque ligne « pièce attendue » cherchée dans les pièces rangées des biens
  const attendues = j.classees.filter((/** @type {any} */ u) => u.categorie?.type === 'piece').map((/** @type {any} */ u) => ({ id: `${u.id}#${u.part}`, date: u.date, montant: u.montant, libelle: sansPied(u.libelle), regle: u.regle }));
  const lp = await Promise.race([appli(`op=piecesbiens&an=${AN}`), new Promise((ok) => setTimeout(() => ok({ ok: false, erreur: 'liste trop longue (3 min)' }), 180000))]).catch((e) => ({ ok: false, erreur: e.message }));
  if (!lp.ok) console.log(`pièces des biens : liste indisponible (${sansChiffre(lp.erreur)})`);
  else {
    /** @type {any[]} */ const lues = [];
    let injoignables = 0;
    // budget de temps : le classement reste dans les 20 min du robot ; une pièce injoignable, abîmée ou trop lourde ne fait jamais rouge
    const fin = Date.now() + 8 * 60 * 1000;
    let horsTemps = 0;
    // seules les pièces dont la fenêtre du nom touche l'année jugée (et le 1er trimestre suivant) sont téléchargées
    const utiles = lp.pieces.filter((/** @type {any} */ x) => { const f = fenetreDuNom(x.nom); return f && f.fin >= `${AN}-01-01` && f.debut <= `${AN + 1}-03-31`; });
    // faute de temps, ce sont les pièces de l'année suivante qui restent non lues, jamais celles de l'année jugée
    utiles.sort((/** @type {any} */ a, /** @type {any} */ b) => Number(fenetreDuNom(a.nom)?.debut > `${AN}-12-31`) - Number(fenetreDuNom(b.nom)?.debut > `${AN}-12-31`));
    for (const x of utiles) {
      if (Date.now() > fin) { horsTemps++; continue; }
      try {
        const q = await Promise.race([appli(`op=piecebien&id=${encodeURIComponent(x.id)}`), new Promise((ok) => setTimeout(() => ok({ ok: false }), 60000))]);
        const o = q.ok ? Buffer.from(q.contenu, 'base64') : null;
        if (!o || crypto.createHash('sha256').update(o).digest('hex') !== q.empreinte) { injoignables++; continue; }
        lues.push({ dossier: x.dossier, nom: x.nom, id: x.id, texte: texteDuPdf(o), octets: o });
      } catch { injoignables++; }
    }
    // scans sans texte : OCR (tesseract, français, 3 premières pages), budget de temps séparé ; un échec laisse la pièce sans texte
    const finOcr = Math.min(Date.now() + 7 * 60 * 1000, FIN_ROBOT);
    let ocr = 0;
    for (const x of lues) {
      if (String(x.texte).trim() || Date.now() > finOcr) continue;
      const t = ocrDuPdf(x.octets);
      if (t.trim()) { x.texte = t; ocr++; }
    }
    const r = relierPieces(attendues, lues, inter.piecesBiens?.paiements);
    const parDossier = Object.entries(r.reliees.reduce((/** @type {Record<string, number>} */ a, x) => ({ ...a, [x.dossier]: (a[x.dossier] || 0) + 1 }), {})).map(([k, n]) => `${k} ${n}`).join(', ');
    const regleDe = new Map(attendues.map((x) => [x.id, x.regle]));
    /** @type {Record<string, number[]>} */ const parRegle = {};
    for (const x of attendues) parRegle[x.regle] = parRegle[x.regle] || [0, 0];
    for (const x of attendues) parRegle[x.regle][1]++;
    for (const x of r.reliees) parRegle[String(regleDe.get(x.ligne))][0]++;
    console.log(`  reliées par règle : ${Object.entries(parRegle).sort((a, b) => b[1][1] - a[1][1]).map(([k, [n, t]]) => `${k} ${n}/${t}`).join(', ')}`);
    console.log(`pièces des biens (${VERSION_RELIER}) : ${lp.pieces.length} rangées (${lp.dossiersEnErreur || 0} dossier(s) en erreur), ${utiles.length} datées de l'année, ${lues.length} lues (${ocr} lues par OCR, ${r.sansTexte} encore sans texte, ${r.sansDate} sans date dans le nom, ${r.aPaiements} à factures datées dans le texte, ${injoignables} injoignables ou trop lourdes, ${horsTemps} non lues faute de temps) ; lignes « pièce » reliées ${r.reliees.length}/${attendues.length} (${parDossier || 'aucune'} ; dont ${r.reliees.filter((/** @type {any} */ x) => x.plusieurs).length} à plusieurs pièces du même bien, ${r.reliees.filter((/** @type {any} */ x) => x.par === 'facture' || x.par === 'somme').length} par les factures datées dans le texte, dont ${r.reliees.filter((/** @type {any} */ x) => x.hors > 0).length} avec une part hors bien lue sur l'en-tête des factures et ${r.reliees.filter((/** @type {any} */ x) => (x.par === 'facture' || x.par === 'somme') && x.hors === null).length} à en-tête non lu), ambiguës ${r.ambigues.length}, candidates par le montant seul (non reliées) ${r.candidats.length}, sans pièce ${r.sansPiece.length}`);
  }
  for (const c of j.horsJuge) { bloquants++; console.log(`ÉCART compte ${c} du FEC jugé nulle part (ajouter à comptesJuges ou comptesExclus avec sa raison)`); }
  console.log(`exceptions d'une ligne : ${j.exceptions} (${(j.partExceptions * 100).toFixed(1)} %)`);
  if (j.partExceptions > PART_EXCEPTIONS_MAX) { bloquants++; console.log('ÉCART plus de 5 % d\'exceptions (règle 3)'); }
  // écarts par compte : le serveur signe les valeurs (HMAC, clé chez lui) ; inscrits = non bloquants
  const ecarts = ecartsClassement(j);
  const sig = ecarts.length ? await appli('op=empreintes', { valeurs: ecarts.map((e) => ({ source: 'classement', cle: e.cle, valeur: e.valeur })) }) : { ok: true, empreintes: [] };
  if (!sig.ok || !Array.isArray(sig.empreintes) || sig.empreintes.length !== ecarts.length) { console.log(`::error::empreintes des écarts indisponibles (${sansChiffre(sig.erreur)})`); process.exit(1); }
  /** @type {{ cle: string }[]} */ const vus = [];
  ecarts.forEach((e, i) => {
    const a = inscrits.find((/** @type {any} */ x) => x.cle === e.cle && x.empreinte === sig.empreintes[i]);
    if (a) { vus.push({ cle: e.cle }); console.log(`  ${e.raison} : écart inscrit (${a.statut})`); } else { bloquants++; console.log(`ÉCART ${e.raison} (empreinte ${sig.empreintes[i]})`); }
  });
  const justes = j.parCompte.filter((c) => !c.fecSeul.length && !c.banqueSeule.length).map((c) => c.compte);
  console.log(`comptes justes au centime : ${justes.length}/${j.parCompte.length} (${justes.join(', ') || 'aucun'})`);
  for (const o of inscritsOrphelins(inscrits, { classement: vus })) { bloquants++; console.log(`ÉCART registre : écart inscrit classement › ${o.cle} disparu (à retirer de compta/ecarts-acceptes.json)`); }
  console.log(`${AN} : ${bloquants ? `${bloquants} ÉCART(S) non inscrit(s)` : 'OK, tous les écarts sont inscrits'}`);
  process.exit(bloquants ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.log(`::error::classement : ${sansChiffre(e.message)}`); process.exit(1); });
