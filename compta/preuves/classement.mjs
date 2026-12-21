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
import { VERSION_CLASSEMENT, controlerConfig, ecartsClassement, jugerClassement, sansPied, unites, bienDuLibelle } from './classement.js';
import { VERSION_RELIER, fenetreDuNom, horsAnneeFichier, jugerPieces, montantsDExport, montantsDuTexte, relierPieces, relireParOcr, texteDExport } from './relier.js';
import { extDe, jugerPiecesJointes, lirePieceJointe, porteMontant } from './pj.js';
import { montantsDuMail } from '../../api/_compta_mails.js';

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v === undefined ? true : v]; }));
const AN = Number(args.an);
const RACINE = new URL('../../', import.meta.url);
const DEBUT = Date.now();
// le robot a 100 min (compta-classement.yml) : l'OCR des pièces rangées s'arrête à 24 min, la recherche des mails à 55 min,
// la lecture de leurs pièces jointes à 85 min
const FIN_ROBOT = DEBUT + 24 * 60 * 1000;
const FIN_MAILS = DEBUT + 55 * 60 * 1000;
const FIN_PJ = DEBUT + 85 * 60 * 1000;
const PJ_MAX_KO = 30 * 1024; // au-delà, l'appli refuse la pièce jointe (parts de 3 Mo)
const OCR_PAGES_MAX = 8;
const PART_EXCEPTIONS_MAX = 0.05;
const TEXTE_MAX = 200000; // texte gardé par le serveur (api/_compta_base.js › MAX_TEXTE)
const LOT_FICHIERS = 400; // fichiers par envoi piecesrobot (serveur : 500 au plus, api/_compta_pieces_robot.js)
const ENVOI_MAX = 3.5e6; // corps d'un envoi piecesrobot (Vercel : 4,5 Mo au plus)

/** nombre de pages d'un PDF (pdfinfo) ; null si illisible */
function pagesDuPdf(/** @type {Buffer} */ octets) {
  const d = mkdtempSync(join(tmpdir(), 'pg-'));
  try {
    writeFileSync(join(d, 'p.pdf'), octets);
    const m = /^Pages:\s+(\d+)/m.exec(execFileSync('pdfinfo', [join(d, 'p.pdf')], { timeout: 10000, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8'));
    return m ? Number(m[1]) : null;
  } catch { return null; } finally { rmSync(d, { recursive: true, force: true }); }
}

/** texte OCR d'une page d'un PDF (pdftoppm puis tesseract, français) ; '' si l'outil manque ou échoue */
function ocrPage(/** @type {Buffer} */ octets, /** @type {number} */ i) {
  const d = mkdtempSync(join(tmpdir(), 'ocr-'));
  try {
    writeFileSync(join(d, 'p.pdf'), octets);
    execFileSync('pdftoppm', ['-r', '200', '-f', String(i + 1), '-l', String(i + 1), '-png', join(d, 'p.pdf'), join(d, 'i')], { timeout: 20000, stdio: ['ignore', 'ignore', 'ignore'] });
    return readdirSync(d).filter((f) => f.endsWith('.png')).map((f) => execFileSync('tesseract', [join(d, f), '-', '-l', 'fra'], { timeout: 20000, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8').replace(/\f/g, '')).join('\n');
  } catch { return ''; } finally { rmSync(d, { recursive: true, force: true }); }
}

/** texte OCR d'une image (tesseract, français) ; '' si l'outil manque ou échoue */
function ocrImage(/** @type {Buffer} */ octets, /** @type {string} */ ext) {
  if (Date.now() > FIN_PJ) return ''; // faute de temps : image non lue (jamais « lue en entier »)
  const d = mkdtempSync(join(tmpdir(), 'img-'));
  try {
    writeFileSync(join(d, `i.${ext}`), octets);
    return execFileSync('tesseract', [join(d, `i.${ext}`), '-', '-l', 'fra'], { timeout: 60000, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8').replace(/\f/g, '');
  } catch { return ''; } finally { rmSync(d, { recursive: true, force: true }); }
}
/** texte d'un PDF joint à un mail : pdftotext, puis OCR des pages sans vrai texte (OCR_PAGES_MAX au plus) ; complet = toutes les pages lues */
function lirePdfJoint(/** @type {Buffer} */ octets) {
  let texte;
  try { texte = texteDuPdf(octets); } catch { return { texte: '', complet: false }; }
  const tard = Date.now() > FIN_PJ;
  const r0 = relireParOcr(texte, pagesDuPdf(octets), (i) => (tard ? '' : ocrPage(octets, i)), OCR_PAGES_MAX);
  return { texte: r0.texte, complet: !r0.nonLues, ocr: r0.relues > 0 };
}
/** pièce jointe d'un mail, réunie depuis ses parts de 3 Mo et vérifiée par son empreinte : { octets } ou { erreur } (mots fixes) */
async function telechargerPJ(/** @type {{ m: string, pj: string, ko: number }} */ a) {
  if (!(a.ko < PJ_MAX_KO)) return { erreur: 'pièce jointe trop lourde' };
  /** @type {Buffer[]} */ const parts = [];
  let empreinte = '', n = 1;
  for (let i = 0; i < n; i++) {
    const q = await Promise.race([appli(`op=mailpj&m=${encodeURIComponent(a.m)}&pj=${encodeURIComponent(a.pj)}&partie=${i}`), new Promise((ok) => setTimeout(() => ok({ ok: false, erreur: 'délai du robot' }), 90000))]).catch(() => ({ ok: false, erreur: 'délai du robot' }));
    // cause en mots fixes avec le code HTTP lu dans l'erreur (jamais le texte de l'erreur au journal)
    if (!q.ok || typeof q.contenu !== 'string') return { erreur: q.erreur === 'pièce jointe trop lourde' ? q.erreur :  `pièce jointe injoignable (${((x) => (x ? x[1] || x[2] : ''))(/(?:Outlook|HTTP) ([1-5]\d\d)\b|\(([1-5]\d\d)\)/.exec(String(q.erreur || ''))) || (/délai|time|abort/i.test(String(q.erreur || '')) ? 'délai' : 'autre')})` };
    if (empreinte && q.empreinte !== empreinte) return { erreur: 'pièce jointe injoignable' };
    empreinte = String(q.empreinte); n = Number(q.parties) || 1;
    parts.push(Buffer.from(q.contenu, 'base64'));
  }
  const o = Buffer.concat(parts);
  return crypto.createHash('sha256').update(o).digest('hex') === empreinte ? { octets: o } : { erreur: 'pièce jointe injoignable' };
}

/**
 * Lot 14 : PDF des biens lus ici (texte, OCR) rangés en base par l'op piecesrobot, en envois de moins de 3,5 Mo ; une lecture sans
 * date de modification OneDrive n'est pas envoyée. Journal : des comptes seulement.
 * @param {{ id: string, nom: string, modifie?: string, texte: string, octets: Buffer, ocr?: boolean, complet?: boolean }[]} xs
 */
async function rangerLues(xs) {
  const c = { envoyees: 0, rangees: 0, refusees: 0, textes: 0, sansDate: 0, erreurs: 0 };
  /** @type {any[][]} */ const lots = [[]];
  let taille = 0;
  for (const x of xs) {
    if (!x.modifie) { c.sansDate++; continue; }
    const l = { id: x.id, nom: x.nom, modifie: x.modifie, sha256: crypto.createHash('sha256').update(x.octets).digest('hex'), texte: String(x.texte || '').slice(0, TEXTE_MAX), ocr: !!x.ocr, complet: x.complet !== false };
    const n = Buffer.byteLength(JSON.stringify(l));
    if ((taille + n > ENVOI_MAX || lots[lots.length - 1].length >= LOT_FICHIERS) && lots[lots.length - 1].length) { lots.push([]); taille = 0; }
    lots[lots.length - 1].push(l); taille += n;
  }
  for (const lot of lots.filter((l) => l.length)) {
    c.envoyees += lot.length;
    const r = await appli('op=piecesrobot', { fichiers: lot }).catch(() => null);
    if (!r || typeof r.rangees !== 'number') { c.erreurs++; continue; }
    c.rangees += r.rangees; c.refusees += (Number(r.refusees) || 0) + (Number(r.non_relues) || 0); c.textes += Number(r.textes_gardes) || 0;
  }
  return c;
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
  // lot 13 : lignes classées de l'année rangées en base (qg_etat base-banque) et liens aux pièces notées (base-liens) ; mesure,
  // jamais bloquant ; journal : des comptes seulement
  const enBase = j.classees.map((/** @type {any} */ u) => ({ id: `${u.id}#${u.part}`, compte: String(u.compte), date: u.date, ...(u.dateAchat ? { date_achat: u.dateAchat } : {}), montant: u.montant,
    libelle: sansPied(u.libelle).slice(0, 500), regle: u.regle || null, type: u.categorie?.type || null, pcg: u.categorie?.compte || null,
    // lot 16 : versement de plateforme → bien lu sur le n° de propriété du libellé (Abritel, Booking) ; Airbnb n'en imprime aucun
    bien: u.categorie?.bien || (u.categorie?.type === 'intermediaire' ? bienDuLibelle(u.libelle, inter.sources.find((/** @type {any} */ s) => s.id === u.categorie.source)) : null) || null }));
  // lot 28-29 : liasse déposée (juge de la liasse calculée depuis le journal) : pages de la plaquette jugée (2033-A à D, 39 C,
  // annexes), état 39 C de la plaquette de l'an dernier et accusé de dépôt, lus « -layout » et rangés avant le calcul en base
  // (basebanque recalcule la liasse) ; rien relu si l'empreinte n'a pas changé ; jamais bloquant
  const REPERES = /** @type {Record<string, RegExp[]>} */ ({ '2033-A': [/2033-A-SD/], '2033-B': [/2033-B-SD/], '2033-C': [/DGFiP N° 2033-C/], '2033-D': [/DGFiP N° 2033-D/],
    '39C': [/39 C/, /suivi/i], reintegrer: [/Divers à réintégrer/, /Totalisation/], deduire: [/Divers à déduire/, /Totalisation/] });
  const pageDe = (/** @type {string[]} */ pp, /** @type {string} */ k) => pp.find((p) => REPERES[k].every((re) => re.test(p))) || null;
  for (const doc of ['plaquette', 'precedente', 'accuse']) {
    try {
      let lj = await appli(`op=liassejuge&an=${AN}&doc=${doc}`, {});
      if (lj.ok && !lj.deja && !lj.absent) {
        const octets = Buffer.from(lj.contenu, 'base64'), sha = crypto.createHash('sha256').update(octets).digest('hex');
        if (sha !== lj.empreinte) lj = { ok: false, erreur: 'empreinte fausse' };
        else {
          const texte = texteDuPdf(octets), pp = texte.split('\f');
          /** @type {any} */ let corps = null;
          if (doc === 'accuse') corps = { octetsSha: sha, texte: texte.slice(0, 60000) };
          else if (doc === 'precedente') { const page = pageDe(pp, '39C'); corps = page ? { octetsSha: sha, page } : null; }
          else {
            const page = pageDe(pp, '2033-B');
            corps = page ? { octetsSha: sha, page, pages: Object.fromEntries(Object.keys(REPERES).map((k) => [k, pageDe(pp, k)]).filter(([, v]) => v)) } : null;
          }
          lj = corps ? await appli(`op=liassejuge&an=${AN}&doc=${doc}`, corps) : { ok: false, erreur: 'page attendue absente du document' };
        }
      }
      console.log(lj.ok ? `liasse déposée (${doc}) : ${lj.absent ? 'aucune déclarée ou introuvable' : lj.deja ? 'déjà rangée, rien relu' : `rangée${lj.pages ? ` (${lj.pages} pages)` : ''}`}` : `liasse déposée (${doc}) : non rangée (${sansChiffre(lj.erreur)})`);
    } catch (e) { console.log(`liasse déposée (${doc}) : non rangée (${sansChiffre(/** @type {any} */ (e).message)})`); }
  }
  // lot 30 : tableaux d'amortissement des prêts déclarés (case 156) : texte -layout envoyé avec l'empreinte des octets
  const cfgLiasse = (JSON.parse(readFileSync(new URL('config/liasses-deposees.json', RACINE), 'utf8')).lmnp || {})[String(AN)] || {};
  for (const t of (cfgLiasse.prets || []).filter((/** @type {any} */ x) => x && (x.fichier || x.item))) {
    try {
      const q = `op=liassejuge&an=${AN}&doc=pret&pret=${encodeURIComponent(t.pret)}`;
      let lp = await appli(q, {});
      if (lp.ok && !lp.deja && !lp.absent) {
        const octets = Buffer.from(lp.contenu, 'base64'), sha = crypto.createHash('sha256').update(octets).digest('hex');
        const texte = sha === lp.empreinte ? texteDuPdf(octets) : '';
        lp = sha !== lp.empreinte ? { ok: false, erreur: 'empreinte fausse' } : texte.length > 200000 ? { ok: false, erreur: 'texte du tableau trop long' } : await appli(q, { octetsSha: sha, texte });
      }
      console.log(lp.ok ? `tableau de prêt (${t.pret}) : ${lp.absent ? 'non déclaré' : lp.deja ? 'déjà rangé, rien relu' : 'rangé'}` : `tableau de prêt (${t.pret}) : non rangé (${sansChiffre(lp.erreur)})`);
    } catch (e) { console.log(`tableau de prêt (${t.pret}) : non rangé (${sansChiffre(/** @type {any} */ (e).message)})`); }
  }
  const bb = await appli('op=basebanque', { an: AN, lignes: enBase }).catch((e) => ({ ok: false, erreur: e.message }));
  console.log(bb.ok ? `base : ${bb.lignes} lignes rangées, ${bb.pieces} pièces notées, ${bb.reliees} reliées, ${bb.sans_lien} sans lien` : `base : non rangée (${sansChiffre(bb.erreur)})`);
  // étape 5 (relevé, pas encore bloquant) : chaque ligne « pièce attendue » cherchée dans les pièces rangées des biens
  const attendues = j.classees.filter((/** @type {any} */ u) => u.categorie?.type === 'piece').map((/** @type {any} */ u) => ({ id: `${u.id}#${u.part}`, date: u.date, montant: u.montant, libelle: sansPied(u.libelle), regle: u.regle }));
  const lp = await Promise.race([appli(`op=piecesbiens&an=${AN}`), new Promise((ok) => setTimeout(() => ok({ ok: false, erreur: 'liste trop longue (3 min)' }), 180000))]).catch((e) => ({ ok: false, erreur: e.message }));
  if (!lp.ok) console.log(`pièces des biens : liste indisponible (${sansChiffre(lp.erreur)})`);
  else {
    /** @type {any[]} */ const lues = [];
    let injoignables = 0;
    // budget de temps : le classement reste dans les 45 min du robot ; une pièce injoignable, abîmée ou trop lourde ne fait jamais rouge
    const fin = Date.now() + 11 * 60 * 1000;
    let horsTemps = 0;
    // seules les pièces dont la fenêtre du nom touche l'année jugée (et le 1er trimestre suivant) sont téléchargées
    const utiles = lp.pieces.filter((/** @type {any} */ x) => { const f = fenetreDuNom(x.nom); return f && f.fin >= `${AN}-01-01` && f.debut <= `${AN + 1}-03-31`; });
    // faute de temps, ce sont les pièces de l'année suivante qui restent non lues, jamais celles de l'année jugée
    utiles.sort((/** @type {any} */ a, /** @type {any} */ b) => Number(fenetreDuNom(a.nom)?.debut > `${AN}-12-31`) - Number(fenetreDuNom(b.nom)?.debut > `${AN}-12-31`));
    const telecharger = async (/** @type {any} */ x) => {
      try {
        // parts de 3 Mo réunies, vérifiées par l'empreinte de la pièce entière
        /** @type {Buffer[]} */ const parts = [];
        let empreinte = '', n = 1;
        for (let i = 0; i < n; i++) {
          const q = await Promise.race([appli(`op=piecebien&id=${encodeURIComponent(x.id)}&partie=${i}`), new Promise((ok) => setTimeout(() => ok({ ok: false }), 60000))]);
          if (!q.ok || typeof q.contenu !== 'string' || (empreinte && q.empreinte !== empreinte)) return null;
          empreinte = String(q.empreinte); n = Number(q.parties) || 1;
          parts.push(Buffer.from(q.contenu, 'base64'));
        }
        const o = Buffer.concat(parts);
        return crypto.createHash('sha256').update(o).digest('hex') === empreinte ? o : null;
      } catch { return null; }
    };
    for (const x of utiles) {
      if (Date.now() > fin) { horsTemps++; continue; }
      const o = await telecharger(x);
      if (!o) { injoignables++; continue; }
      lues.push({ dossier: x.dossier, nom: x.nom, id: x.id, modifie: x.modifie, texte: texteDuPdf(o), octets: o });
    }
    // fichiers rangés hors du motif des noms (règle 2) : hors de l'année par les dates de leur nom = ignorés ; PDF et textes (csv,
    // txt) lus pour savoir si le montant d'une ligne sans pièce y est écrit (jamais reliés : pas de fenêtre de date) ; autres
    // formats lus comme les pièces jointes des mails (compta/preuves/pj.js : images par OCR, tableurs, documents, zip, mails) :
    // le montant trouvé compte ; une lecture non complète (OCR, format non lu) laisse le fichier « non lu »
    /** @type {any[]} */ const horsNomLus = [];
    let horsNomAnnee = 0, horsNomIllisibles = 0;
    /** @type {Record<string, number>} */ const causesHorsNom = {};
    for (const x of lp.horsNom || []) {
      if (horsAnneeFichier(x, AN)) { horsNomAnnee++; continue; }
      if (Date.now() > fin) { horsTemps++; continue; }
      const o = await telecharger(x);
      if (!o) { injoignables++; continue; }
      if (!/\.(pdf|csv|txt)$/i.test(x.nom)) {
        const lu = lirePieceJointe(o, extDe(x.nom), { pdf: lirePdfJoint, image: ocrImage });
        horsNomLus.push({ dossier: x.dossier, nom: x.nom, id: x.id, lu });
        if (!lu.complet) { horsNomIllisibles++; for (const c of new Set(lu.causes)) causesHorsNom[c] = (causesHorsNom[c] || 0) + 1; }
        continue;
      }
      const pdf = /\.pdf$/i.test(x.nom), texte = pdf ? texteDuPdf(o) : texteDExport(o);
      if (texte === null) { horsNomIllisibles++; continue; } // export dans un encodage non lu
      horsNomLus.push({ dossier: x.dossier, nom: x.nom, id: x.id, modifie: x.modifie, texte, octets: pdf ? o : null });
    }
    // pages sans vrai texte : OCR (tesseract, français, OCR_PAGES_MAX pages au plus par pièce), budget de temps séparé
    const finOcr = Math.min(Date.now() + 10 * 60 * 1000, FIN_ROBOT);
    let ocr = 0;
    // pages sans vrai texte (moins de 40 lettres) relues par OCR page par page, chacune à sa place (relier.js › relireParOcr) ;
    // une page restée sans texte, ou non relue faute de temps (au plus OCR_PAGES_MAX par pièce), rend la pièce « non lue en entier »
    let ocrPartiels = 0, sansVraiTexte = 0;
    for (const x of [...lues, ...horsNomLus.filter((y) => y.octets && !y.lu)]) {
      const n = pagesDuPdf(x.octets);
      const tard = Date.now() > finOcr;
      const r0 = relireParOcr(x.texte, n, (i) => (tard ? '' : ocrPage(x.octets, i)), OCR_PAGES_MAX);
      if (r0.relues) { x.texte = r0.texte; ocr++; }
      // lot 14 : texte de PDF seulement si aucune page n'a été relue par OCR ni n'est restée sans texte
      x.ocr = r0.relues > 0 || r0.nonLues > 0; x.complet = !r0.nonLues;
      if (r0.nonLues) { if (r0.relues) ocrPartiels++; else sansVraiTexte++; }
    }
    // lot 14 : chaque PDF lu rangé en base comme une lecture (op piecesrobot) : plus jamais rouvert par lire_piece_jointe
    const rb = await rangerLues([...lues, ...horsNomLus.filter((y) => y.octets && !y.lu)]);
    console.log(`pièces lues rangées en base (lot 14) : ${rb.envoyees} envoyées, ${rb.rangees} rangées, ${rb.refusees} refusées, ${rb.textes} textes gardés, ${rb.sansDate} sans date de modification, ${rb.erreurs} envoi(s) en erreur`);
    const r = relierPieces(attendues, lues, inter.piecesBiens?.paiements);
    const parDossier = Object.entries(r.reliees.reduce((/** @type {Record<string, number>} */ a, x) => ({ ...a, [x.dossier]: (a[x.dossier] || 0) + 1 }), {})).map(([k, n]) => `${k} ${n}`).join(', ');
    const regleDe = new Map(attendues.map((x) => [x.id, x.regle]));
    /** @type {Record<string, number[]>} */ const parRegle = {};
    for (const x of attendues) parRegle[x.regle] = parRegle[x.regle] || [0, 0];
    for (const x of attendues) parRegle[x.regle][1]++;
    for (const x of r.reliees) parRegle[String(regleDe.get(x.ligne))][0]++;
    console.log(`  reliées par règle : ${Object.entries(parRegle).sort((a, b) => b[1][1] - a[1][1]).map(([k, [n, t]]) => `${k} ${n}/${t}`).join(', ')}`);
    // fouille des mails Outlook des lignes sans pièce rangée (avant la prudence) : 2 lignes par appel, 3 appels à la fois (une boîte Outlook accepte 4 appels à la fois)
    /** @type {Map<string, { complet: boolean, avecMontant: number }>} */ const mails = new Map();
    /** @type {Map<string, any>} */ const bruts = new Map();
    const aFouiller = r.sansPiece.map((/** @type {any} */ x) => attendues.find((a) => a.id === x.ligne)).filter(Boolean);
    const paquets = [];
    for (let i = 0; i < aFouiller.length; i += 2) paquets.push(aFouiller.slice(i, i + 2));
    let erreursMails = 0;
    /** @type {Record<string, number>} */ const causesMails = {}, causesNonFinies = {};
    /** @type {any[][]} */ const aRejouer = [];
    // un appel en erreur est rejoué une fois, ligne par ligne, après les autres (délai, coupure, 504)
    const ouvrier = async (/** @type {any[][]} */ file, /** @type {boolean} */ dernier) => {
      for (let p = file.shift(); p; p = file.shift()) {
        if (Date.now() > FIN_MAILS) continue;
        const q = await Promise.race([appli('op=mailspieces', { lignes: p.map((/** @type {any} */ a) => ({ id: a.id, date: a.date, montant: a.montant, libelle: a.libelle })) }), new Promise((ok) => setTimeout(() => ok({ ok: false, erreur: 'délai du robot' }), 150000))]).catch((e) => ({ ok: false, erreur: e.message }));
        if (!q.ok || !Array.isArray(q.resultats)) {
          if (dernier) { erreursMails++; const c = sansChiffre(String(q.erreur || 'réponse illisible')).slice(0, 60); causesMails[c] = (causesMails[c] || 0) + 1; } else for (const a of p) aRejouer.push([a]);
          continue;
        }
        for (const x of q.resultats) bruts.set(String(x.id), x);
      }
    };
    await Promise.all([ouvrier(paquets, false), ouvrier(paquets, false), ouvrier(paquets, false)]);
    await Promise.all([ouvrier(aRejouer, true), ouvrier(aRejouer, true), ouvrier(aRejouer, true)]);
    // pièces jointes des mails (aLire du serveur) lues ici : PDF et scans (OCR), images (OCR), tableurs, documents, zip, mails
    // joints ; une pièce lue une fois sert à toutes les lignes ; les lignes à peu de pièces d'abord (plus de lignes finies)
    const outilsPJ = { pdf: lirePdfJoint, image: ocrImage };
    const montantDe = new Map(attendues.map((a) => [a.id, Math.abs(a.montant)]));
    const cachePJ = await jugerPiecesJointes([...bruts.values()], montantDe, async (a) => {
      const t = await telechargerPJ(a);
      return t.octets ? lirePieceJointe(t.octets, String(a.ext || ''), outilsPJ) : { textes: [], complet: false, causes: [String(t.erreur)] };
    }, () => Date.now() > FIN_PJ, new Map(), montantsDuMail);
    const pjLues = [...cachePJ.values()];
    /** @type {Record<string, number>} */ const causesPJ = {};
    for (const lu of pjLues) for (const c of new Set(lu.causes)) causesPJ[c] = (causesPJ[c] || 0) + 1;
    for (const x of bruts.values()) {
      mails.set(String(x.id), { complet: x.complet === true, avecMontant: Number(x.avecMontant) || 0 });
      // causes d'une fouille non finie (mots fixes du serveur et du robot), comptées par ligne
      if (x.complet !== true && !(Number(x.avecMontant) > 0)) for (const c of Object.keys(x.causes || { 'cause non dite': 1 })) causesNonFinies[sansChiffre(c).slice(0, 50)] = (causesNonFinies[sansChiffre(c).slice(0, 50)] || 0) + 1;
    }
    const mailsAvec = [...mails.values()].filter((m) => m.avecMontant > 0).length, mailsNonFinis = [...mails.values()].filter((m) => !m.avecMontant && !m.complet).length;
    // « sans pièce » seulement si toutes les pièces rangées ont été lues (règle 2) ; une pièce rangée sans date dans le nom n'est jamais lue
    // non lus : fichiers hors du motif (sans date dans le nom, pas un PDF), sous-dossiers trop profonds, scans sans vrai texte,
    // pages sans texte au-delà des 3 relues par OCR. Une pièce dont la date du nom est hors de l'année jugée et du 1er trimestre
    // suivant n'est pas une pièce de l'année (fenêtre du nom, plan étape 5).
    const nomsSansFenetre = lp.pieces.filter((/** @type {any} */ x) => !fenetreDuNom(x.nom)).length; // ex. mois impossible
    const dossiersComplets = !nomsSansFenetre && lp.dossiersEnErreur === 0 && Array.isArray(lp.horsNom) && !horsNomIllisibles && lp.dossiersNonLus === 0 && !horsTemps && !injoignables && !sansVraiTexte && !ocrPartiels;
    // montant d'une ligne sans pièce écrit dans un fichier au nom non daté : jamais « sans pièce »
    const montantsHorsNom = horsNomLus.filter((x) => !x.lu).map((x) => (x.octets ? montantsDuTexte(x.texte) : montantsDExport(x.texte)));
    const presents = new Set(r.sansPiece.map((/** @type {any} */ x) => x.ligne).filter((/** @type {string} */ id) => { const a = attendues.find((y) => y.id === id); return a && (montantsHorsNom.some((m) => m.has(Math.abs(a.montant))) || horsNomLus.some((y) => y.lu && porteMontant(y.lu, Math.abs(a.montant), montantsDuMail))); }));
    const jp = jugerPieces(attendues, r, { mails, quotePartAProuver: inter.piecesBiens?.quotePartAProuver || [], dossiersComplets, presents });
    /** @type {Record<string, number>} */ const raisons = {};
    for (const x of jp.verdicts) if (x.raison) raisons[x.raison] = (raisons[x.raison] || 0) + 1;
    console.log(`juge des lignes « pièce » (étape 5) : reliées ${jp.compte.reliee}, charge sans pièce après fouille des dossiers et des mails (prudence : non déductible) ${jp.compte.sansPiece}, à trancher ${jp.compte.aTrancher} (${Object.entries(raisons).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ') || 'aucune'}) ; pièces rangées toutes lues : ${dossiersComplets ? 'oui' : `non (${horsNomIllisibles} fichier(s) au nom non daté dans un format non lu, ${nomsSansFenetre} à date de nom impossible, ${lp.dossiersNonLus ?? '?'} sous-dossier(s) non lus, ${sansVraiTexte} sans vrai texte (OCR vide ou faute de temps), ${ocrPartiels} scan(s) lus en partie, ${horsTemps} faute de temps, ${injoignables} injoignables, ${lp.dossiersEnErreur ?? '?'} dossier(s) en erreur)`} ; fichiers au nom non daté : ${(lp.horsNom || []).length} (${horsNomAnnee} hors de l'année par leur nom, ${horsNomLus.length} lus, ${horsNomIllisibles} non lus en entier${Object.keys(causesHorsNom).length ? ` : ${Object.entries(causesHorsNom).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${sansChiffre(k).slice(0, 50)} ${n}`).join(', ')}` : ''}) ; mails fouillés pour ${mails.size}/${aFouiller.length} ligne(s) sans pièce rangée (montant trouvé ${mailsAvec}, fouille non finie ${mailsNonFinis}${mailsNonFinis ? ` (lignes par cause : ${Object.entries(causesNonFinies).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')})` : ''} ; ${erreursMails} appel(s) en erreur après reprise${erreursMails ? ` : ${Object.entries(causesMails).map(([k, n]) => `${k} ${n}`).join(', ')}` : ''} ; pièces jointes lues par le robot : ${pjLues.length}, en entier ${pjLues.filter((x) => x.complet).length}${Object.keys(causesPJ).length ? ` (non lues en entier, par cause : ${Object.entries(causesPJ).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${sansChiffre(k).slice(0, 50)} ${n}`).join(', ')})` : ''})`);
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
