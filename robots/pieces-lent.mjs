// Voie lente des fiches des pièces (07/12/2026, point 1 de docs/LISTE-100.md, exigence COL2 ; robot pieces.yml, job « lent »).
// Les longs scans (actes, règlements de copropriété, offres de prêt) dépassent les 20 s de lecture d'une fonction Vercel : ils
// finissaient en quarantaine pour toujours. Ici, sur la machine GitHub, sans limite de 20 s :
//   1. pile des fichiers à lire (op pieces-lent-liste : jamais un papier de locataire, SEC2) ;
//   2. lien OneDrive de courte durée de chaque fichier (op pieces-lent-url), téléchargement, empreinte SHA-256 du fichier entier ;
//   3. texte : texte du PDF (pdftotext), sinon OCR français des 3 premières pages (pdftoppm + tesseract) ; image : OCR ;
//   4. le texte seul part au serveur (op pieces-lent-fiche), qui fait la fiche avec la même consigne et la même IA.
// Le journal est public : des compteurs et des phrases fixes, par scripts/public.sh (jamais un texte reçu, un nom ni un contenu). Fichiers temporaires effacés à chaque tour.
// IA refusée : même pièce reprise 2 fois (75 s puis 2 min 30), texte gardé, rien n'est relu ; pause de 30 s ; 2 pièces refusées de suite = arrêt de toute la voie lente, sans rouge (la suite la nuit suivante, rien n'est perdu).
// 08/12 (étude indexation) : avant, 6 refus de suite par outil puis outil suivant : des minutes GitHub payées à attendre l'IA.
import { execFile, spawnSync } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appelQG } from './qg.mjs';

export const PAGES_OCR = 3, TEXTE_MAX = 30000, MIN_TEXTE = 200, REFUS_MAX = 2, PAUSE_IA_MS = 30000;
// 22/12 (lot reprise-2) : même pièce renvoyée après chaque pause (le serveur met l'IA gratuite en pause 60 s) ; liens OneDrive essayés
export const PAUSES_REPRISE_MS = [75000, 150000], ESSAIS_LIEN = 3;
const run = promisify(execFile), PUBLIER = fileURLToPath(new URL('../scripts/public.sh', import.meta.url));

/** Texte entier d'une réponse en échec : gardé en mémoire, jamais écrit tel quel (voir ligneJournal). @param {any} r */
export const texteErreur = (r) => String((r && (r.erreur || r.message || r.error)) || (r ? 'réponse sans lien' : 'réponse vide'));

/** Ligne de compteurs pour le journal public : la règle d'affichage est celle des robots (scripts/public.jq, voie_lente), jamais un
 * second tri ici. Affichage raté = « réponse illisible », sans rien changer au travail fait. @param {any} c */
export function ligneJournal(c) {
  const r = spawnSync('bash', [PUBLIER, 'voie_lente'], { input: JSON.stringify(c), encoding: 'utf8' });
  return (!r.error && r.status === 0 && String(r.stdout || '').trim()) || 'réponse illisible';
}
/** Nom de l'outil au journal : un identifiant simple, sinon rien de ce qui a été tapé. @param {string} d */
const nomOutil = (d) => (/^[a-z]{2,12}$/.test(d) ? d : 'outil');

/** Mode de reprise d'un appel : liste et lien = lecture ; fiche = une fois (réponse perdue en route = erreur comptée, jamais une 2e fiche). @param {string} op @returns {'lecture' | 'une-fois'} */
export const modeDe = (op) => (/^pieces-lent-(liste|url)$/.test(op) ? 'lecture' : 'une-fois');

/** L'IA a refusé cette pièce (saturée). @param {any} r */
const refusIA = (r) => !(r && r.ok) && /^ia indisponible/.test(String((r && (r.erreur || r.message)) || ''));

/** Texte d'un fichier téléchargé (pdftotext, sinon OCR des premières pages). @param {string} fichier @param {string} ext */
export async function texteDuFichier(fichier, ext, { exec = run, dossier } = {}) {
  const e = String(ext || '').toLowerCase();
  const ocr = async (img) => String((await exec('tesseract', [img, '-', '-l', 'fra+eng'], { maxBuffer: 50e6, timeout: 180e3 })).stdout || '');
  if (e === 'pdf') {
    let texte = '';
    try { texte = String((await exec('pdftotext', ['-layout', '-l', '10', fichier, '-'], { maxBuffer: 50e6, timeout: 120e3 })).stdout || ''); } catch { texte = ''; }
    if (texte.replace(/\s/g, '').length >= MIN_TEXTE) return { texte: texte.slice(0, TEXTE_MAX), lu_par: 'texte du PDF' };
    const base = path.join(dossier || path.dirname(fichier), 'page');
    await exec('pdftoppm', ['-r', '200', '-gray', '-f', '1', '-l', String(PAGES_OCR), '-png', fichier, base], { timeout: 180e3 });
    const pages = (await fs.readdir(path.dirname(base))).filter((n) => /^page-\d+\.png$/.test(n)).sort();
    let t = '';
    for (const p of pages) t += (await ocr(path.join(path.dirname(base), p))) + '\n';
    return { texte: t.slice(0, TEXTE_MAX), lu_par: 'OCR des premières pages' };
  }
  if (/^(jpe?g|png|webp)$/.test(e)) return { texte: (await ocr(fichier)).slice(0, TEXTE_MAX), lu_par: 'OCR de l’image' };
  return { texte: '', lu_par: 'format non lu (' + (e || 'inconnu') + ')' };
}

/**
 * Passage complet pour un outil. deps remplaçables (tests) : appel(op, params, corps) → réponse JSON du serveur ;
 * telecharger(url) → Buffer ; lireTexte(fichier, ext) ; dormir(ms) ; ecrireJournal(ligne).
 */
export async function passerLent(domaine, { an = '', appel, telecharger, lireTexte = texteDuFichier, dormir = (ms) => new Promise((ok) => setTimeout(ok, ms)), ecrireJournal = console.log, finA = Infinity, maintenant = Date.now }) {
  const P = an ? { domaine, an: String(an) } : { domaine };
  const c = { domaine, ...(an ? { an: Number(an) } : {}), pile: 0, lus: 0, fiches: 0, illisibles: 0, refusIA: 0, reprisesIA: 0, erreurs: 0, raisonsIA: {}, raisonsErreurs: {} };
  // 08/12 : chaque erreur comptée par sa raison (nuit du 07-08/12 : 253 erreurs, cause inconnue faute de raison au journal) ; le texte reste en mémoire
  const erreur = (etape, r) => { c.erreurs++; const k = `${etape} : ${texteErreur(r)}`; c.raisonsErreurs[k] = (c.raisonsErreurs[k] || 0) + 1; };
  const liste = await appel('pieces-lent-liste', P);
  if (!liste || !Array.isArray(liste.fichiers)) { ecrireJournal(`${nomOutil(domaine)} : pile illisible`); erreur('liste', liste); return c; }
  c.pile = liste.total;
  let refusDeSuite = 0;
  for (const f of liste.fichiers) {
    if (maintenant() > finA) { ecrireJournal(`${nomOutil(domaine)} : temps écoulé, la suite au prochain tour`); break; }
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'piece-'));
    try {
      let buf = null, rate = null;
      for (let essai = 1; !buf && essai <= ESSAIS_LIEN && (essai === 1 || maintenant() < finA); essai++) { // lien de courte durée : redemandé à chaque essai
        const l = await appel('pieces-lent-url', { ...P, id: f.id });
        if (!l || !l.url) { rate = ['lien', l]; break; }
        try { buf = await telecharger(l.url); } catch (e) { rate = ['robot', { erreur: e && e.name === 'TimeoutError' ? 'délai dépassé' : String((e && e.code) || (e && e.cause && e.cause.code) || (e && e.name) || 'inconnue') }]; if (essai < ESSAIS_LIEN) await dormir(5000); }
      }
      if (!buf) { erreur(rate[0], rate[1]); continue; }
      const fichier = path.join(dir, 'piece.' + (f.ext || 'bin'));
      await fs.writeFile(fichier, buf);
      let lu;
      try { lu = await lireTexte(fichier, f.ext, { dossier: dir }); } catch (e) { lu = { texte: '', lu_par: 'lecture en échec (' + String((e && e.code) || 'erreur') + ')' }; }
      c.lus++;
      const envoi = { id: f.id, texte: lu.texte, lu_par: lu.lu_par, sha256: createHash('sha256').update(buf).digest('hex'), taille: buf.length };
      let r = await appel('pieces-lent-fiche', P, envoi);
      for (const ms of PAUSES_REPRISE_MS) {
        if (!refusIA(r) || maintenant() + ms > finA) break;
        c.reprisesIA++; await dormir(ms);
        r = await appel('pieces-lent-fiche', P, envoi);
      }
      if (r && r.ok) { c.fiches++; refusDeSuite = 0; continue; }
      const e = String((r && (r.erreur || r.message)) || 'réponse vide');
      if (/^illisible/.test(e)) { c.illisibles++; refusDeSuite = 0; continue; }
      if (refusIA(r)) {
        c.refusIA++; refusDeSuite++;
        const raison = (/: ([^)]*)\)/.exec(e) || [])[1] || 'sans raison';
        c.raisonsIA[raison] = (c.raisonsIA[raison] || 0) + 1;
        if (refusDeSuite >= REFUS_MAX) { c.arretIA = true; ecrireJournal(`${nomOutil(domaine)} : ${REFUS_MAX} refus de l'IA de suite : arrêt, la suite au prochain tour`); break; }
        await dormir(PAUSE_IA_MS);
        continue;
      }
      erreur('fiche', r); refusDeSuite = 0;
    } catch (e) { erreur('robot', { erreur: String((e && e.code) || (e && e.cause && e.cause.code) || (e && e.name) || 'inconnue') }); }
    finally { await fs.rm(dir, { recursive: true, force: true }); }
  }
  return c;
}

// Lancement par le robot (pieces.yml) : DOMAINES (« lmnp fci chelsy perso »), ANS (« 2026 » ou « 2025 2026 »), MINUTES (budget total).
async function principal() {
  const appel = (/** @type {string} */ op, /** @type {Record<string, string>} */ params, /** @type {any} */ corps) => appelQG(op, params, corps, { mode: modeDe(op), delai: 90, budget: 300 });
  const telecharger = async (url) => { const r = await fetch(url, { signal: AbortSignal.timeout(300e3) }); if (!r.ok) throw Object.assign(new Error('téléchargement'), { code: 'HTTP ' + r.status }); return Buffer.from(await r.arrayBuffer()); };
  const finA = Date.now() + (Number(process.env.MINUTES) || 100) * 60e3;
  let rouge = false, arretIA = false;
  const ans = String(process.env.ANS || '').split(/\s+/).filter(Boolean);
  tous: for (const d of String(process.env.DOMAINES || 'lmnp fci chelsy perso').split(/\s+/).filter(Boolean)) for (const an of (ans.length ? ans : [''])) {
    if (Date.now() > finA) { console.log(`${nomOutil(d)} : temps écoulé, la suite au prochain tour`); break tous; }
    const c = await passerLent(d, { an, appel, telecharger, finA });
    console.log(ligneJournal(c));
    if (c.erreurs) rouge = true;
    if (c.arretIA) { arretIA = true; break tous; }
  }
  // 08/12 : un refus de l'IA n'est pas une panne du robot : avertissement seulement (le taux de fiches le montre à l'écran)
  if (arretIA) console.log('::warning::voie lente : l’IA refuse, arrêt pour ne pas payer de minutes à attendre ; la suite la nuit suivante');
  if (rouge) { console.log('voie lente : erreurs (compteurs ci-dessus) : alerte'); process.exitCode = 1; }
}
if (process.argv[1] && import.meta.url === new URL('file://' + path.resolve(process.argv[1])).href) {
  // un plantage ne laisse au journal public ni son message ni sa pile
  const plantage = () => { console.log('voie lente : plantage du robot : alerte'); process.exit(1); };
  process.on('uncaughtException', plantage); process.on('unhandledRejection', plantage);
  await principal().catch(plantage);
}
