#!/usr/bin/env node
// Robot « Comptes intermédiaires » (plan de reconstruction, étape 3 ; règles 4, 6, 11). Sans IA. Lecture seule.
//   node compta/preuves/intermediaires.mjs --an=2025
// Pour chaque source de config/intermediaires.json (un intermédiaire, un ou plusieurs biens) : télécharge ses pièces depuis
// OneDrive par l'appli (/api/compta, dossiers LMNP<aa> et LMNP<aa-1> ; export cumulé : LMNP<aa> ou LMNP<aa+1>), les lit
// (compta/preuves/pieces.js), prend les lignes du journal de banque déjà chargées (étape 2B) et le FEC du cabinet de l'année
// (OneDrive, jamais le dépôt public),
// puis juge (compta/preuves/intermediaires.js) : chaque mouvement d'une pièce = une opération de banque au centime, chaque
// opération de l'intermédiaire a sa pièce, totaux de l'année = FEC, solde au 31/12 expliqué. Un écart ne bloque plus s'il est
// inscrit dans compta/ecarts-acceptes.json avec la même empreinte.
// Journal PUBLIC : aucun montant, aucun libellé de banque, aucun nom de fichier ; « OK » ou « ÉCART <source> : raison ».
// Code de sortie 1 au moindre écart non inscrit, pièce injoignable ou FEC absent (sauf année sans cabinet : totaux dits non comparés).

import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import { appli, sansChiffre, texteDuPdf } from './charger.mjs';
import { LECTEURS, VERSION_PIECES } from './pieces.js';
import { ecartsDeLAnnee } from './annees.js';
import { couvertureFec, jugerSource, lireFec } from './intermediaires.js';
import { ligneDossiers } from './dossiers.js';
import { papiersDuJuge, reglesPapier } from './papier.js';
import { SANS_CABINET, fecNonCompare, texteFin, texteTotaux } from './annee-en-cours.js';

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v === undefined ? true : v]; }));
const AN = Number(args.an);
const RACINE = new URL('../../', import.meta.url);

/** texte en UTF-8, sinon Windows-1252 (FEC du cabinet : export Windows, « à » sur un octet) ; jamais de caractère perdu en silence */
/** message du rangement du FEC : déjà rangé, libellés rangés (lot fec-libelles-lmnp-4) @param {any} f */
export function dejaOuLibelles(f) {
  const lib = f.libelles === 'range' ? ', libellés rangés' : f.libelles === 'contenu-different' ? ', libellés non rangés (contenu différent)' : '';
  return (f.deja ? (f.telecharge ? 'déjà rangé' : 'déjà rangé, rien relu') : 'rangé') + lib;
}

export function texteBrut(/** @type {Buffer} */ octets) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(octets); } catch { return new TextDecoder('windows-1252').decode(octets); }
}
/** texte d'une pièce : PDF lu par pdftotext -layout, CSV ou texte en UTF-8 (sinon Windows-1252) */
export const texteDePiece = (/** @type {string} */ nom, /** @type {Buffer} */ octets) => (/\.pdf$/i.test(nom) ? texteDuPdf(octets) : texteBrut(octets));

/** lot papiers-gerants-2026-1 : texte d'un papier trié par ce qui est imprimé ; PDF cassé = '' (illisible, dit) ; outil de lecture absent = erreur */
export function textePapier(/** @type {Buffer} */ octets, lire = texteDuPdf) {
  try { return lire(octets); } catch (e) { if (/** @type {any} */ (e).code === 'ENOENT') throw e; return ''; }
}

/**
 * écarts inscrits qui ne correspondent plus à aucun écart du juge (à retirer du registre : jamais silencieux)
 * @param {{ source: string, cle: string }[]} inscrits @param {Record<string, { cle: string }[]>} vus clés inscrites retrouvées par source
 */
export function inscritsOrphelins(inscrits, vus) {
  return inscrits.filter((i) => vus[i.source] && !vus[i.source].some((c) => c.cle === i.cle));
}

async function main() {
  if (!AN) throw new Error('--an=AAAA manquant');
  const cfg = JSON.parse(readFileSync(new URL('config/intermediaires.json', RACINE), 'utf8'));
  const inscrits = ecartsDeLAnnee(JSON.parse(readFileSync(new URL('compta/ecarts-acceptes.json', RACINE), 'utf8')).ecarts || [], AN);
  const f = await appli(`op=fec&an=${AN}`);
  const octetsFec = f.ok ? Buffer.from(f.contenu, 'base64') : null;
  const fec = octetsFec && crypto.createHash('sha256').update(octetsFec).digest('hex') === f.empreinte ? lireFec(texteBrut(octetsFec)) : null;
  const lignes = await appli(`op=lignes&an=${AN}`);
  if (!lignes.ok) { console.log(`::error::journal de banque : ${sansChiffre(lignes.erreur)}`); process.exit(1); }
  const pieces = await appli(`op=pieces&an=${AN}`);
  if (!pieces.ok) { console.log(`::error::pièces des intermédiaires : ${sansChiffre(pieces.erreur)}`); process.exit(1); }
  console.log(`${AN} : ${lignes.lignes.length} lignes de banque, FEC ${fec ? 'lu' : `ABSENT (${f.ok ? 'empreinte fausse' : sansChiffre(f.erreur)})`}, lecteurs ${VERSION_PIECES}`);
  console.log(ligneDossiers(pieces.sources));
  let bloquants = 0;
  // lot base 2 : FEC rangé en faits (ajout seul) ; rien de téléchargé ni d'écrit s'il l'est déjà (2e passage = 0 lecture)
  const ff = await appli(`op=fecfaits&an=${AN}`, {});
  // lot annee-sans-cabinet-1 : aucun cabinet cette année (dit par le serveur) = totaux non comparés, pas un écart ; toute panne en reste un
  const nonCompare = fecNonCompare(f, ff);
  if (nonCompare) console.log(`FEC ${AN} : ${SANS_CABINET}`);
  else if (!ff.ok) { bloquants++; console.log(`::error::FEC en faits : ${sansChiffre(ff.erreur)}`); }
  else console.log(`FEC en faits : ${dejaOuLibelles(ff)} — ${ff.lignes} lignes, ${ff.ecrites} clés écrites, ${ff.ms} ms`);
  // lot A-5a-6 : FEC de l'exercice précédent, même lecteur et même config (année en paramètre), juge de l'ouverture (a-nouveaux.js) ;
  // absent = avertissement (l'ouverture reste jugée sans lui, « à prouver ») ; toute autre erreur = bloquant
  const fp = await appli(`op=fecfaits&an=${AN - 1}`, {});
  if (!fp.ok && fp.absent) console.log(`::warning::FEC ${AN - 1} absent : ouverture ${AN} jugée sans lui`);
  else if (!fp.ok) { bloquants++; console.log(`::error::FEC ${AN - 1} en faits : ${sansChiffre(fp.erreur)}`); }
  else console.log(`FEC ${AN - 1} en faits : ${dejaOuLibelles(fp)} — ${fp.lignes} lignes, ${fp.ecrites} clés écrites, ${fp.ms} ms`);
  // lot base 3 : exports des plateformes qui ont un lecteur en faits (config/lecteurs.json), après le FEC (ils s'en servent)
  for (const id of cfg.sources.filter((/** @type {any} */ s) => s.faits && s.faits.type === 'plateforme').map((/** @type {any} */ s) => s.id)) {
    const fa = await appli(`op=plateformefaits&source=${encodeURIComponent(id)}&an=${AN}`, {});
    if (!fa.ok) { bloquants++; console.log(`::error::${id} en faits : ${sansChiffre(fa.erreur)}`); }
    else console.log(`${id} en faits : ${fa.deja ? 'déjà rangé, rien relu' : 'rangé'} — ${fa.fichiers} fichier(s), ${fa.lignes} lignes${fa.deja ? '' : `, ${fa.doublons} doublon(s), ${fa.aProuver} à prouver, ${fa.horsExercice} hors exercice, ${texteTotaux(nonCompare, fa.totauxEgauxFec, fa.totaux, fa.fecAbsent)}`}, ${fa.ecrites} clés écrites, ${fa.ms} ms`);
  }
  // lot PP1 : versements Airbnb reçus sur PayPal, après le jeu « airbnb » ; pas de relevé = avertissement (compte facultatif)
  const pp = await appli(`op=paypalfaits&an=${AN}`, {});
  if (!pp.ok && pp.absent) console.log(`::warning::relevé PayPal ${AN} absent : versements reçus sur PayPal non reliés${pp.nomsNonReconnus ? ` ; ${pp.nomsNonReconnus} fichier(s) CSV dont le nom ne dit pas la période` : ''}`);
  else if (!pp.ok) { bloquants++; console.log(`::error::paypal en faits : ${sansChiffre(pp.erreur)}`); }
  else console.log(`paypal en faits : ${pp.deja ? 'déjà rangé, rien relu' : 'rangé'} — ${pp.versements} versement(s) relié(s), ${pp.nonRetrouves} non retrouvé(s) sur PayPal, ${pp.aProuver} à prouver, ${pp.virementsBanque} virement(s) avec la banque dont ${pp.virementsAProuver} raison(s) à prouver, ${pp.nomsNonReconnus} nom(s) de fichier non reconnu(s), ${pp.complet ? 'complet' : 'pas complet'}, ${pp.ecrites} clés écrites, ${pp.ms} ms`);
  // lot 31 : nuits par bien et par mois depuis les jeux des plateformes qu'on vient de ranger (faits seulement, aucun CSV relu)
  const nu = await appli(`op=nuitsfaits&an=${AN}`, {});
  if (!nu.ok) { bloquants++; console.log(`::error::nuits en faits : ${sansChiffre(nu.erreur)}`); }
  else console.log(`nuits en faits : ${nu.deja ? 'déjà rangé, rien relu' : 'rangé'} — ${nu.biens} bien(s)${nu.mois !== undefined ? `, ${nu.moisComplets}/${nu.mois} mois complets, ${nu.aProuver} à prouver, ${nu.pieces} pièce(s) dont ${nu.piecesIllisibles} illisible(s)${nu.relevesMois !== undefined ? `, ${nu.relevesMois} relevé(s) Booking mensuel(s) dont ${nu.relevesMoisIllisibles} illisible(s)` : ''}` : ''}, ${nu.ecrites} clés écrites, ${nu.ms} ms`);
  // lot base 3b : comptes rendus des gérants en faits ; lot base 3g : factures (Cleerz, Booking, conciergerie) aussi ; le serveur
  // dit quels fichiers lire (jamais deux fois), le robot envoie leur texte « -layout » et l'empreinte des octets (le serveur n'a
  // pas pdftotext)
  for (const s of cfg.sources.filter((/** @type {any} */ x) => x.faits && (x.faits.type === 'gerant' || x.faits.type === 'facture'))) {
    const facture = s.faits.type === 'facture';
    const q = `op=${facture ? 'facturefaits' : 'gerantfaits'}&source=${encodeURIComponent(s.id)}&an=${AN}`;
    let g = await appli(q, {});
    if (g.ok && !g.deja && g.aLire.length) {
      /** @type {any[]} */ const fichiers = [];
      for (const f of g.aLire) {
        const p = await appli(`op=piece&source=${encodeURIComponent(s.id)}&id=${encodeURIComponent(f.id)}`);
        const octets = p.ok ? Buffer.from(p.contenu, 'base64') : null;
        const octetsSha = octets ? crypto.createHash('sha256').update(octets).digest('hex') : null;
        if (!octets || octetsSha !== p.empreinte) { g = { ok: false, erreur: `${facture ? 'facture' : 'compte rendu'} injoignable ou empreinte fausse` }; break; }
        fichiers.push({ id: f.id, nom: f.nom, modifie: f.modifie, octetsSha, texte: reglesPapier(s.id, AN) ? textePapier(octets) : texteDuPdf(octets) });
      }
      if (g.ok) g = await appli(q, { fichiers });
    }
    if (!g.ok) { bloquants++; console.log(`::error::${s.id} en faits : ${sansChiffre(g.erreur)}`); continue; }
    // journal public : comptes seulement (aucun montant, aucun nom)
    const tri = g.papiers ? `, ${g.papiers.autres} autre(s) papier(s), ${g.papiers.illisibles} illisible(s), ${g.papiers.copies} copie(s), ${g.papiers.horsExercice} d'une autre année` : '';
    const detail = g.deja ? '' : facture ? `, ${g.lus} lu(s), ${g.relus} déjà en base, ${g.aProuver} à prouver, ${g.horsExercice} hors exercice, ${texteTotaux(nonCompare, g.totauxEgauxFec, g.totaux, g.fecAbsent)}${tri}`
      : `, ${g.lus} lu(s), ${g.relus} déjà en base, ${g.aProuver} à prouver, ${g.horsSection} hors section, ${g.sansSens} sans sens, ${g.horsColonne} hors colonne ou illisible, ${g.mentions} mention(s)${tri}`;
    console.log(`${s.id} en faits : ${g.deja ? 'déjà rangé, rien relu' : 'rangé'} — ${g.fichiers} fichier(s)${detail}, ${g.lignes} lignes, ${g.ecrites} clés écrites, ${g.ms} ms`);
  }
  /** @type {Record<string, { cle: string }[]>} */ const vus = {};
  for (const s of cfg.sources) {
    const lire = LECTEURS[s.lecteur];
    if (!lire) { bloquants++; console.log(`ÉCART ${s.id} : lecteur inconnu`); continue; }
    /** @type {any[]} */ const docs = [], /** @type {any[]} */ papiers = [], P = reglesPapier(s.id, AN, s.proprietes);
    let illisibles = 0, nb = 0;
    const liste = pieces.sources.find((/** @type {any} */ x) => x.id === s.id) || { annee: [], precedente: [] };
    for (const [f, precedente] of [...liste.precedente.map((/** @type {any} */ x) => [x, true]), ...liste.annee.map((/** @type {any} */ x) => [x, false])]) {
      const p = await appli(`op=piece&source=${encodeURIComponent(s.id)}&id=${encodeURIComponent(f.id)}`);
      const octets = p.ok ? Buffer.from(p.contenu, 'base64') : null;
      if (!octets || crypto.createHash('sha256').update(octets).digest('hex') !== p.empreinte) { illisibles++; continue; }
      nb++;
      // lot papiers-gerants-2026-1 : chaque dossier garde les règles de son année
      if (reglesPapier(s.id, precedente ? AN - 1 : AN)) { papiers.push({ id: f.id, nom: f.nom, precedente, texte: textePapier(octets) }); continue; }
      // pièce du dossier de l'année d'avant : sert seulement à relier un paiement de janvier (jamais jugée ici)
      try { docs.push(...lire(texteDePiece(f.nom, octets), f.nom, s).map((d) => (precedente ? { ...d, precedente: true } : d))); } catch { illisibles++; }
    }
    if (P) {
      const t = papiersDuJuge(papiers, AN, P, s.motif, (x, n) => lire(x, n, s));
      docs.push(...t.docs);
      console.log(`  ${s.id} : papiers triés par leur en-tête : ${t.autres} autre(s), ${t.illisibles} à prouver, ${t.copies} copie(s)`);
    }
    if (!liste.annee.length || (P && !docs.some((d) => !d.precedente && (d.periode.startsWith(`${AN}-`) || d.aProuver)))) { bloquants++; console.log(`ÉCART ${s.id} : aucune pièce ${AN} rangée`); continue; }
    if (illisibles) { bloquants++; console.log(`ÉCART ${s.id} : ${illisibles} pièce(s) injoignable(s) ou illisible(s)`); }
    // 1er passage : relever les valeurs des écarts ; le serveur les signe (HMAC, clé gardée chez lui) ; 2e passage : juger
    /** @type {{ source: string, cle: string, valeur: string|number }[]} */ const valeurs = [];
    jugerSource(s, docs, lignes.lignes, fec, AN, [], (c, v) => { valeurs.push({ source: s.id, cle: c, valeur: v }); return '0000000000000000'; }, nonCompare);
    const sig = valeurs.length ? await appli('op=empreintes', { valeurs }) : { ok: true, empreintes: [] };
    if (!sig.ok || !Array.isArray(sig.empreintes) || sig.empreintes.length !== valeurs.length || sig.empreintes.some((e) => !/^[0-9a-f]{16}$/.test(String(e)))) { bloquants++; console.log(`ÉCART ${s.id} : empreintes des écarts indisponibles (${sansChiffre(sig.erreur)})`); continue; }
    const table = new Map(valeurs.map((v, i) => [JSON.stringify([v.cle, v.valeur]), sig.empreintes[i]]));
    const j = jugerSource(s, docs, lignes.lignes, fec, AN, inscrits, (c, v) => /** @type {string} */ (table.get(JSON.stringify([c, v]))), nonCompare);
    vus[s.id] = j.inscrits;
    // raisons et notes du juge : sans montant par construction (périodes, nombres de lignes, empreintes)
    for (const e of j.ecarts) { bloquants++; console.log(`ÉCART ${s.id} : ${e}`); }
    for (const n of j.notes) console.log(`  ${s.id} : ${n}`);
    console.log(`${s.id} : ${j.ok && !illisibles ? 'OK' : 'ÉCART'} — ${nb} fichier(s), ${j.pieces} pièce(s) ${AN}, mouvements reliés ${j.relies}/${j.attendus}, ${texteTotaux(nonCompare, j.totauxOk, j.totaux)}, écarts inscrits ${j.inscrits.length}`);
  }
  if (fec) {
    const c = couvertureFec(fec, cfg.sources, AN);
    for (const d of c.doubles) { bloquants++; console.log(`ÉCART couverture du FEC : ${d}`); }
    console.log(`couverture du FEC : écritures hors des sources de l'étape 3 (classement jugé à l'étape 4) : ${Object.entries(c.horsSources).map(([k, n]) => `${k} ${n}`).join(', ') || 'aucune'}`);
  }
  for (const o of inscritsOrphelins(inscrits, vus)) { bloquants++; console.log(`ÉCART registre : écart inscrit ${o.source} › ${o.cle} disparu (à retirer de compta/ecarts-acceptes.json)`); }
  console.log(texteFin(AN, bloquants, nonCompare));
  process.exit(bloquants ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.log(`::error::comptes intermédiaires : ${sansChiffre(e.message)}`); process.exit(1); });
