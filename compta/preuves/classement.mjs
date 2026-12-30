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
import { appendFileSync, readFileSync } from 'node:fs';
import { appli, garderAussiALArret, sansChiffre, texteDuPdf, placeDuPassage } from './charger.mjs';
import { lireCartesDifferees, jugerCartesDifferees } from './releves.js';
import { ecartsDeLAnnee } from './annees.js';
import { lireFec, priseParSource } from './intermediaires.js';
import { texteBrut, inscritsOrphelins } from './intermediaires.mjs';
import { VERSION_CLASSEMENT, controlerConfig, ecartsClassement, jugerClassement, sansPied, unites } from './classement.js';
import { messageJeu, ligneEnBase, ecartsBase } from '../faits/classement.js';
import { messageTaxeTva } from '../faits/taxe-tva.js';
import { messageJournalLmnp, journalRange } from './journal-message.js';
import { formeFec } from './pieces-entite.mjs';
import { messageOuverture } from './ouverture-suivante.js';
import { lirePieceJointe } from './pj.js';
import { etapeScans, rejugerAvant } from './scans.mjs';
import { lireDoc, lireMsg, lirePdf, lirePdfJoint, lireXls, ocrImage, reemploiLecture, versionFouille, versionLecture, versionTexte } from './lecture.mjs';
import { creerCache } from './cache-robot.js';
import { memoireSurPlace } from './memoire-fichier.js';
import { ecartsJugePieces, etapePieces, placeFacultative } from './pieces-classement.mjs';
import { etapeListeSuivie } from './liste-suivie.js';
import { etapeRechercheImmo } from './recherche-immo.js';
import { LECTEURS_ATTESTATION, corpsDocumentPret } from './prets-interets.js';
import { ligneCompteur } from './raisons.js';
import { messageCompteurLignes } from './compteur-lignes.js';
import { SANS_CABINET, fecNonCompare, sansCabinet, texteFin, texteJustes } from './annee-en-cours.js';

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v === undefined ? true : v]; }));
const AN = Number(args.an);
const RACINE = new URL('../../', import.meta.url);
const DEBUT = Date.now();
// lot « robot incrémental » : plus aucune coupure à l'horloge (le résultat ne dépend plus du temps) ; seul plafond : timeout-minutes
// du job (compta-classement.yml) ; un passage coupé reprend au suivant grâce à la mémoire rangée en base (op cacherobot)
const SANS_CACHE = args['sans-cache'] === true; // --sans-cache : passage complet de contrôle (rien n'est lu en mémoire, tout est relu)
const PART_EXCEPTIONS_MAX = 0.05;

/** une ligne de bilan par étape : durée en secondes et comptes (journal public : aucun montant, aucun libellé) */
const bilan = (/** @type {string} */ etape, /** @type {number} */ t0, /** @type {Record<string, number>} */ c) => console.log(`bilan ${etape} : ${Math.round((Date.now() - t0) / 1000)} s${Object.keys(c).length ? ', ' : ''}${Object.entries(c).map(([k, n]) => `${k} ${n}`).join(', ')}`);

async function main() {
  if (!AN) throw new Error('--an=AAAA manquant');
  const cfg = JSON.parse(readFileSync(new URL('config/classement.json', RACINE), 'utf8'));
  const inter = JSON.parse(readFileSync(new URL('config/intermediaires.json', RACINE), 'utf8'));
  const inscrits = ecartsDeLAnnee(JSON.parse(readFileSync(new URL('compta/ecarts-acceptes.json', RACINE), 'utf8')).ecarts || [], AN).filter((/** @type {any} */ e) => e.source === 'classement');
  let bloquants = 0;
  const defauts = controlerConfig(cfg);
  for (const d of defauts) { bloquants++; console.log(`ÉCART règles : ${d}`); }
  await etapeListeSuivie({ an: AN, appel: appli }); // lot liste-suivie-1 : en premier, avant tout ce que le plafond d'octets peut couper
  let t0 = Date.now();
  const lignes = await appli(`op=lignes&an=${AN}`);
  if (!lignes.ok) { console.log(`::error::journal de banque : ${sansChiffre(lignes.erreur)}`); process.exit(1); }
  const f = await appli(`op=fec&an=${AN}`);
  const octetsFec = f.ok ? Buffer.from(f.contenu, 'base64') : null;
  const fec = octetsFec && crypto.createHash('sha256').update(octetsFec).digest('hex') === f.empreinte ? lireFec(texteBrut(octetsFec)) : null;
  // lot annee-sans-cabinet-1 : aucun cabinet cette année = comptes non comparés ; op=fecfaits n'écrit rien ces années-là
  const hors = sansCabinet(AN, JSON.parse(readFileSync(new URL('config/lmnp.json', RACINE), 'utf8')).cabinet);
  const ff = hors ? await appli(`op=fecfaits&an=${AN}`, {}) : null, nonCompare = fecNonCompare(f, ff);
  if (nonCompare) console.log(`FEC ${AN} : ${SANS_CABINET}`);
  else if (hors) { bloquants++; console.log(`ÉCART FEC ${AN} d'une année sans cabinet, à vérifier (${sansChiffre((ff && ff.erreur) || 'lectures contradictoires')})`); }
  else if (!fec) { bloquants++; console.log(`ÉCART FEC ${AN} absent (${f.ok ? 'empreinte fausse' : sansChiffre(f.erreur)})`); }
  bilan('journal et FEC', t0, { lignes: lignes.lignes.length });
  t0 = Date.now();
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
  bilan('relevés (cartes à débit différé)', t0, { relevés: releves.comptes.reduce((/** @type {number} */ n, /** @type {any} */ c) => n + c.annee.length + Math.min(1, c.suivante.length), 0), prélèvements: nbCartes });
  t0 = Date.now();
  const us = unites(lignes.lignes.map((/** @type {any} */ l) => ({ ...l, libelle: String(l.libelle).normalize('NFC') })), ventilations);
  const j = jugerClassement({ unites: us, fec, cfg, an: AN, prisParSource: priseParSource(inter.sources) });
  console.log(`${AN} : ${j.unites} lignes à classer (dont ${nbAchats} achats de ${nbCartes} prélèvement(s) de carte ventilés), règles ${VERSION_CLASSEMENT} (${cfg.regles.length})`);
  console.log(`par catégorie : ${Object.entries(j.parType).map(([k, n]) => `${k} ${n}`).join(', ')}`);
  if (j.aClasser.length) { bloquants++; console.log(`ÉCART ${j.aClasser.length} ligne(s) sans règle (« à classer », règle 2)`); }
  // « pièce attendue » : la règle est écrite mais la catégorie se lit sur la pièce (étape 5) : la ligne n'est PAS finie
  console.log(`lignes dont la catégorie attend sa pièce (étape 5, non finies) : ${j.parType.piece || 0}`);
  // lot 13 : lignes classées de l'année rangées en base (qg_etat base-banque) et liens aux pièces notées (base-liens) ; mesure,
  // jamais bloquant ; journal : des comptes seulement
  // lot 16 : versement de plateforme → bien lu sur le n° de propriété du libellé (Abritel, Booking) ; Airbnb n'en imprime aucun ;
  // lot base 4b relecture 1 (F1) : bien lu sur le libellé SANS pied, comme le serveur (compta/faits/classement.js › ligneEnBase)
  const enBase = j.classees.map((/** @type {any} */ u) => ligneEnBase(u, inter.sources));
  // lot 28-29 : liasse déposée (juge de la liasse calculée depuis le journal) : pages de la plaquette jugée (2033-A à D, 39 C,
  // annexes), état 39 C de la plaquette de l'an dernier et accusé de dépôt, lus « -layout » et rangés avant le calcul en base
  // (basebanque recalcule la liasse) ; rien relu si l'empreinte n'a pas changé ; jamais bloquant
  bilan('classement', t0, { lignes: j.unites });
  t0 = Date.now();
  const REPERES = /** @type {Record<string, RegExp[]>} */ ({ '2033-A': [/2033-A-SD/], '2033-B': [/2033-B-SD/], '2033-C': [/DGFiP N° 2033-C/], '2033-D': [/DGFiP N° 2033-D/],
    '39C': [/39 C/, /suivi/i], reintegrer: [/Divers à réintégrer/, /Totalisation/], deduire: [/Divers à déduire/, /Totalisation/] });
  const pageDe = (/** @type {string[]} */ pp, /** @type {string} */ k) => pp.find((p) => REPERES[k].every((re) => re.test(p))) || null;
  /** documents confirmés dans ce passage (étape 66 : jamais une ancienne page prise pour la dernière) @type {Record<string, boolean>} */ const confirmes = {};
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
          // lot A-5a-1 : + page 2033-A de la plaquette de l'an dernier (bilan déposé, juge des à-nouveaux) ; lot AOUV : + page 2033-C
          else if (doc === 'precedente') { const page = pageDe(pp, '39C'), a = pageDe(pp, '2033-A'), c = pageDe(pp, '2033-C'); corps = page ? { octetsSha: sha, page, pages: { ...(a ? { '2033-A': a } : {}), ...(c ? { '2033-C': c } : {}) } } : null; }
          else {
            const page = pageDe(pp, '2033-B');
            corps = page ? { octetsSha: sha, page, pages: Object.fromEntries(Object.keys(REPERES).map((k) => [k, pageDe(pp, k)]).filter(([, v]) => v)) } : null;
          }
          lj = corps ? await appli(`op=liassejuge&an=${AN}&doc=${doc}`, corps) : { ok: false, erreur: 'page attendue absente du document' };
        }
      }
      confirmes[doc] = lj.ok === true && !lj.absent;
      console.log(lj.ok ? `liasse déposée (${doc}) : ${lj.absent ? 'aucune déclarée ou introuvable' : lj.deja ? 'déjà rangée, rien relu' : `rangée${lj.pages ? ` (${lj.pages} pages)` : ''}`}` : `liasse déposée (${doc}) : non rangée (${sansChiffre(lj.erreur)})`);
    } catch (e) { console.log(`liasse déposée (${doc}) : non rangée (${sansChiffre(/** @type {any} */ (e).message)})`); }
  }
  const versions = { lecture: versionLecture(), texte: versionTexte(), fouille: versionFouille() };
  // lot 30 : tableaux d'amortissement des prêts déclarés (case 156) : texte -layout envoyé avec l'empreinte des octets
  const cfgLiasse = (JSON.parse(readFileSync(new URL('config/liasses-deposees.json', RACINE), 'utf8')).lmnp || {})[String(AN)] || {};
  for (const t of (cfgLiasse.prets || []).filter((/** @type {any} */ x) => x && (x.fichier || x.item))) {
    try {
      const q = `op=liassejuge&an=${AN}&doc=pret&pret=${encodeURIComponent(t.pret)}`;
      // lot A-4b : attestation d'intérêts : lue par le lecteur du robot (OCR des pages scannées), relue si sa version change
      const lecture = LECTEURS_ATTESTATION.includes(t.lecteur) ? versions.lecture : null;
      let lp = await appli(q, lecture ? { lecture } : {});
      if (lp.ok && !lp.deja && !lp.absent) {
        const octets = Buffer.from(lp.contenu, 'base64'), sha = crypto.createHash('sha256').update(octets).digest('hex');
        const corps = sha === lp.empreinte ? corpsDocumentPret(t, octets, sha, { texteDuPdf, lirePdf, lecture: String(lecture) }) : null;
        lp = !corps ? { ok: false, erreur: 'empreinte fausse' } : corps.texte.length > 200000 ? { ok: false, erreur: 'texte du tableau trop long' } : await appli(q, corps);
      }
      console.log(lp.ok ? `tableau de prêt (${t.pret}) : ${lp.absent ? 'non déclaré' : lp.deja ? 'déjà rangé, rien relu' : 'rangé'}` : `tableau de prêt (${t.pret}) : non rangé (${sansChiffre(lp.erreur)})`);
    } catch (e) { console.log(`tableau de prêt (${t.pret}) : non rangé (${sansChiffre(/** @type {any} */ (e).message)})`); }
  }
  bilan('liasse déposée et tableaux de prêt', t0, {});
  t0 = Date.now();
  if (hors) console.log(await rejugerAvant(AN, appli, sansChiffre));
  const bb = await appli('op=basebanque', { an: AN, lignes: enBase }).catch((e) => ({ ok: false, erreur: e.message }));
  console.log(bb.ok ? `base : ${bb.lignes} lignes rangées, ${bb.pieces} pièces notées, ${bb.reliees} reliées, ${bb.sans_lien} sans lien` : `base : non rangée (${sansChiffre(bb.erreur)})`);
  if (bb.ok) { const cl = messageCompteurLignes(bb.compteur_lignes); if (cl.ecart) bloquants++; for (const t of cl.textes) console.log(t); }
  if (bb.ok) console.log(ligneCompteur(bb.compteur)); // lot A-13 : factures de gérants, compteur avant/après et raisons (liste fermée)
  const mj = messageJeu(bb, sansChiffre); // lot base 4b : jeu « classement » (erreur = ÉCART, sans chiffre)
  if (mj) { if (mj.ecart) bloquants++; console.log(mj.texte); }
  // lot A-5a-3 : base non rangée, acquisitions de l'exercice non calculées ou non contrôlées (étapes écarts ou liasse en échec
  // comprises) = ÉCART bloquant ; texte sans chiffre
  const eb = ecartsBase(bb, sansChiffre); bloquants += eb.bloquants; for (const t of eb.textes) console.log(t);
  // lot A-3a : taxe de séjour et TVA (jeu « taxe-tva ») depuis les jeux qu'on vient de ranger ; 706 ou 445 en écart = bloquant
  const tt = await appli(`op=taxefaits&an=${AN}`, {}).catch((e) => ({ ok: false, erreur: e.message }));
  const mt = messageTaxeTva(tt, sansChiffre);
  if (mt.ecart) bloquants++;
  console.log(mt.texte);
  // lot A77d : journal LMNP et comparaison au FEC du cabinet ; jamais sur un jeu « classement » d'un autre passage
  const rjl = bb.ok && !bb.erreur_jeu ? await appli(`op=journallmnp&an=${AN}`, {}).catch(() => ({ ok: false, code: 'lecture-ratee' })) : null;
  const mjl = messageJournalLmnp(rjl);
  if (mjl.ecart) bloquants++;
  for (const t of mjl.textes) console.log(t);
  // lot lmnp-fec-controle-2 (étape 77, f1 et f2) : forme du FEC de contrôle LMNP, jamais transmissible ; seulement si le journal vient d'être rangé
  // (sinon l'ÉCART est déjà compté par l'étape du journal) ; erreurs de forme dites, panne = ÉCART
  if (journalRange(rjl)) bloquants += await formeFec(AN, 'LMNP', appli, console.log);
  else console.log(`forme du FEC LMNP ${AN} non calculée : journal pas rangé juste à ce passage`);
  // étape 66 : ouverture de l'année suivante = bilan déposé de l'exercice, sans retouche
  const mo = messageOuverture(await appli(`op=ouverturelmnp&an=${AN}`, { plaquette: confirmes.plaquette === true, accuse: confirmes.accuse === true }).catch(() => ({ ok: false, code: 'lecture-ratee' })));
  if (mo.ecart) bloquants++;
  for (const t of mo.textes) console.log(t);
  bilan('base', t0, {});
  // étape 5 (relevé, pas encore bloquant) : chaque ligne « pièce attendue » cherchée dans les pièces rangées des biens
  const attendues = j.classees.filter((/** @type {any} */ u) => u.categorie?.type === 'piece').map((/** @type {any} */ u) => ({ id: `${u.id}#${u.part}`, date: u.date, montant: u.montant, libelle: sansPied(u.libelle), regle: u.regle }));
  const surPlace = SANS_CACHE ? null : await memoireSurPlace({ appel: appli, chemin: process.env.MEMOIRE_CLASSEMENT }); // lot memoire-classement-1 : seulement le nouveau
  garderAussiALArret(surPlace);
  const place = placeFacultative({ appel: appli, place: placeDuPassage }); // lot pj-gardees-1
  const cache = creerCache({ appel: place.appelMemoire, sansCache: SANS_CACHE, reemploi: reemploiLecture({ texte: versions.texte }), surPlace }); // lot A-3b-1 : lectures sans OCR gardées
  console.log(`mémoire du robot : ${SANS_CACHE ? 'ignorée (--sans-cache, tout est relu)' : 'lue en base'} ; version de lecture ${versions.lecture}, version des requêtes ${versions.fouille}`);
  const outilsPJ = { pdf: lirePdfJoint, image: ocrImage, xls: lireXls, doc: lireDoc, msg: lireMsg };
  const ep = await etapePieces({ an: AN, attendues, inter, appel: appli, cache, place, versions, lecteurs: { pdf: lirePdf, pj: (o, ext) => lirePieceJointe(o, ext, outilsPJ) } });
  try { if (surPlace?.enregistrer() && process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, 'memoire=oui\n'); } catch { console.log('mémoire sur place : fichier non écrit, le passage suivant relira la base'); }
  // lot recherche-immo-2 : papiers d'achat par bien, d'après la liste de l'étape (chemin et nom, fichiers jamais ouverts) ; un échec
  // ou une erreur de lecture de la configuration est écrit au journal et ne change aucun jugement
  try { await etapeRechercheImmo({ an: AN, lp: ep.lp, appel: appli }); } catch { console.log('recherche des papiers d\'achat non rangée en base (configuration illisible)'); }
  if (ep.recherche && !ep.recherche.ok) { bloquants++; console.log(`ÉCART recherche des papiers non rangée en base (${ep.recherche.code})`); } // lot SJ-2b
  // lot A-3b-2 : une ligne « pièce » ni reliée par une règle écrite, ni « à prouver » avec une raison de la liste fermée = bloquant ;
  // liste des pièces indisponible = bloquant aussi (relecture, MOYEN 1)
  for (const m of ecartsJugePieces(ep, attendues.length)) { bloquants++; console.log(`ÉCART juge des pièces : ${m}`); }
  console.log(`mémoire du robot : ${cache.compte.lus} clés lues (${cache.compte.trouves} trouvées), ${cache.compte.ecrits} rangées (dont ${cache.compte.chiffrees} chiffrées : secret ou texte long), ${cache.compte.refuses} refusées, ${cache.compte.secrets} à secret, ${cache.compte.erreurs} appel(s) en erreur ; motifs de non-rangement : ${Object.entries(cache.compte.motifs).map(([k, n]) => `${k} ${n}`).join(', ') || 'aucun'}`);
  t0 = Date.now();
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
  console.log(texteJustes(j, nonCompare));
  for (const o of inscritsOrphelins(inscrits, { classement: vus })) { bloquants++; console.log(`ÉCART registre : écart inscrit classement › ${o.cle} disparu (à retirer de compta/ecarts-acceptes.json)`); }
  bilan('écarts', t0, { écarts: ecarts.length });
  // action 14 : scans lus par un second lecteur, en dernier (un passage coupé reprend au suivant, scan par scan)
  t0 = Date.now();
  if (ep.scans && ep.telecharger) {
    const es = await etapeScans({ an: AN, scans: ep.scans, appel: appli, telecharger: ep.telecharger });
    if (es.erreur) { bloquants++; console.log(`ÉCART ${sansChiffre(es.erreur)}`); }
    bilan('second lecteur des scans', t0, { lus: es.lus });
  }
  bilan('total', DEBUT, {});
  console.log(texteFin(AN, bloquants, nonCompare));
  process.exit(bloquants ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.log(`::error::classement : ${sansChiffre(e.message)}`); process.exit(1); });
