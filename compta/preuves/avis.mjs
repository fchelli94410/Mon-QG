#!/usr/bin/env node
// Robot « Journal de banque », étape « avis d'impôt » (action 39, 21/12/2026, feuille de route refaire-zero section D). Sans IA.
//   node compta/preuves/avis.mjs --an=2025
// Demande à l'appli l'avis d'impôt de l'exercice (op=avisfaits) ; si l'appli ne l'a pas encore rangé, elle renvoie le PDF ;
// le robot le lit (pdftotext -layout) et renvoie le texte ; l'appli refait l'empreinte, range les faits et le jeu « avis ».
// Action 41a : puis la déclaration déposée de l'exercice (op=avisfaits&sorte=declaration, jeu « declaration »), même échange.
// Action 41b : puis les IFU des banques (sorte=ifu, jeu « ifu ») ; un PDF scanné est lu par l'OCR en colonnes (origine « ocr »).
// Pour les IFU, écarts et « à prouver » sont des constats du jeu : code 1 seulement si l'appli refuse.
// Journal PUBLIC : comptes seulement (champs lus, contrôles justes ou faux, écarts, à prouver), aucun montant ni nom.
// Lot A-5c : puis la 2031 déposée (sorte=f2031, page à page contre l'imprimé) et le jeu « statutbic » (déficits, statut du loueur).
// Code de sortie 1 si l'appli refuse, si un contrôle interne de l'avis ou de la déclaration est faux ou s'il y reste un point à prouver.
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { appli, sansChiffre, texteDuPdf } from './charger.mjs';
import { jourDuPassage, papierPasEncoreSorti } from './annee-en-cours.js';
import { estScan, texteOcrColonnes } from './ocr-colonnes.js';

const NOMS = /** @type {Record<string, string>} */ ({ avis: 'Avis d\'impôt', declaration: 'Déclaration déposée', ifu: 'IFU des banques', f2044: 'Déclaration 2044 déposée', f2031: 'Déclaration 2031 déposée' });
export const SORTES = ['avis', 'declaration', 'ifu', 'f2044', 'f2031'];

/** @param {number} an @param {typeof appli} [appel] @param {(m: string) => void} [log] @param {(o: Buffer) => string} [lire] @param {string} [sorte] @param {(o: Buffer) => string} [ocr]
 * @param {string | null} [plusTard] lot annee-en-cours-1 : avis ou déclaration absent (zéro document) pas encore attendu : son jour au plus tard ; null = attendu */
export async function rangerAvis(an, appel = appli, log = console.log, lire = texteDuPdf, sorte = 'avis', ocr = texteOcrColonnes, plusTard = null) {
  const q = `op=avisfaits&an=${an}${sorte === 'avis' ? '' : `&sorte=${sorte}`}`;
  let r = await appel(q, {});
  if (r.ok && r.absent) { log(`${NOMS[sorte] || sorte} ${an} : ${sansChiffre(r.raison)}`); return 0; }
  // relecture 41b : l'appli envoie les PDF par lots bornés ; le robot lit et renvoie chaque lot (10 tours au plus)
  for (let tour = 0; tour < 10 && r.ok && r.aLire && r.aLire.length; tour++) {
    const avis = [];
    for (const x of r.aLire) {
      const octets = Buffer.from(String(x.pdf), 'base64');
      if (crypto.createHash('sha256').update(octets).digest('hex') !== x.empreinte) { log(`::error::${sorte} : empreinte du PDF reçu différente`); return 1; }
      // action 41b : PDF sans texte (scan, ex. IFU) = OCR en colonnes, comme les relevés (lot FCI-30)
      let texte = lire(octets), origine = 'texte';
      if (estScan(texte)) { texte = ocr(octets); origine = 'ocr'; }
      avis.push({ id: x.id, empreinte: x.empreinte, texte, ...(origine === 'ocr' ? { origine } : {}) });
    }
    const avant = new Set(r.aLire.map((/** @type {{ id: string }} */ x) => x.id));
    r = await appel(q, { avis });
    if (r.ok && r.aLire && r.aLire.some((/** @type {{ id: string }} */ x) => avant.has(x.id))) { log(`::error::${NOMS[sorte] || sorte} ${an} : texte envoyé mais papier toujours à lire`); return 1; }
  }
  if (r.ok && r.aLire && r.aLire.length) { log(`::error::${NOMS[sorte] || sorte} ${an} : papiers encore à lire après 10 lots`); return 1; }
  if (!r.ok) { log(`::error::${NOMS[sorte] || sorte} ${an} : ${sansChiffre(r.erreur)}`); return 1; }
  log(`${NOMS[sorte] || sorte} ${an} : ${r.avis} document(s), ${r.champsLus} champs lus (exigés ${r.attendusLus}/${r.attendus}), contrôles internes ${r.controlesJustes} justes / ${r.controlesFaux} faux, ${r.ecartsAncienne} écarts avec l'ancienne saisie, ${r.aProuver} à prouver${r.deja ? ' (déjà rangé, rien relu)' : `, ${r.ecrites} clé(s) écrite(s)`}`);
  // IFU et 2044 : les écarts et « à prouver » sont des constats du jeu (pièce absente, IFU muet), pas une panne du robot
  if (sorte === 'ifu' || sorte === 'f2044' || sorte === 'f2031') return 0;
  if (plusTard && r.avis === 0 && !r.controlesFaux) { log(`${NOMS[sorte] || sorte} ${an} : pas encore sorti (attendu au plus tard le ${plusTard})`); return 0; }
  return r.controlesFaux || r.aProuver || r.attendusLus !== r.attendus ? 1 : 0;
}

/** action 41c : statut de chaque case de l'action 41 (jeu « cases41 ») ; « à prouver » et écarts sont des constats : code 1 si l'appli refuse */
export async function jugerCases41(/** @type {number} */ an, appel = appli, log = console.log) {
  const r = await appel(`op=avisfaits&an=${an}&sorte=cases41`, {});
  if (!r.ok) { log(`::error::Cases de l'action 41 ${an} : ${sansChiffre(r.erreur)}`); return 1; }
  log(`Cases de l'action 41 ${an} : ${r.cases} case(s), ${r.justes} justes, ${r.ecarts} écarts, ${r.aProuver} à prouver${r.deja ? ' (inchangé)' : `, ${r.ecrites} clé(s) écrite(s)`}`);
  return 0;
}

/** lot A-5c (actions 60 et 61) : déficits et statut du loueur (jeu « statutbic ») ; code 1 si l'appli refuse, si un déficit est sans source ou un statut vide */
export async function jugerStatut(/** @type {number} */ an, appel = appli, log = console.log) {
  const r = await appel(`op=avisfaits&an=${an}&sorte=statutbic`, {});
  if (!r.ok) { log(`::error::Déficits et statut du loueur ${an} : ${sansChiffre(r.erreur)}`); return 1; }
  if (r.absent) { log(`Déficits et statut du loueur ${an} : ${sansChiffre(r.raison)}`); return 0; }
  log(`Déficits et statut du loueur ${an} : ${r.deficits} ligne(s) de déficit, ${r.sansSource} sans source, ${r.statutsVides} statut vide, ${r.ecarts} écarts avec le déposé, ${r.aProuver} à prouver${r.deja ? ' (inchangé)' : `, ${r.ecrites} clé(s) écrite(s)`}`);
  return r.sansSource || r.statutsVides ? 1 : 0;
}

/** action 40 (lot e40-1) : statut de chaque case de l'action 40 (jeu « cases40 »), après « statutbic » ; « à prouver » et écarts sont
 * des constats ; code 1 si l'appli refuse ou si une case reste sans statut */
export async function jugerCases40(/** @type {number} */ an, appel = appli, log = console.log) {
  const r = await appel(`op=avisfaits&an=${an}&sorte=cases40`, {});
  if (!r.ok) { log(`::error::Cases de l'action 40 ${an} : ${sansChiffre(r.erreur)}`); return 1; }
  const rel = r.releves === null || r.releves === undefined ? 'relevés DAC7 non lus' : `${r.releves} relevé(s) DAC7 dont ${r.relevesIllisibles || 0} illisible(s), ${r.telecharges || 0} téléchargé(s)`;
  log(`Cases de l'action 40 ${an} : ${r.cases} case(s) dont ${r.eco} bloc(s) d'économie collaborative (${r.ecoJustes ?? 0} juste(s) ; ${rel}), ${r.justes} justes, ${r.ecarts} écarts, ${r.aProuver} à prouver (dont ${r.attente29} en attente de l'étape 29), ${r.sansStatut} sans statut${r.deja ? ' (inchangé)' : `, ${r.ecrites} clé(s) écrite(s)`}`);
  return r.sansStatut ? 1 : 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const an = Number((process.argv.find((a) => a.startsWith('--an=')) || '').slice(5));
  if (!Number.isInteger(an)) { console.log('::error::--an=AAAA obligatoire'); process.exit(1); }
  // action 39 puis action 41a : chaque papier est tenté même si le précédent échoue ; code 1 si l'un échoue
  // action 41c : l'avis de l'an passé (6DE) est rangé aussi, sans bloquer (constat dans le jeu « cases41 »), puis les cases
  (async () => {
    const plusTard = papierPasEncoreSorti(an, jourDuPassage((process.argv.find((a) => a.startsWith('--date=')) || '').slice(7)), createRequire(import.meta.url)('../../config/rythmes-releves.json'));
    let c = 0; for (const sorte of SORTES) c = Math.max(c, await rangerAvis(an, appli, console.log, texteDuPdf, sorte, texteOcrColonnes, plusTard));
    await rangerAvis(an - 1, appli, console.log, texteDuPdf, 'avis');
    const c41 = await jugerCases41(an), cs = await jugerStatut(an);
    return Math.max(c, c41, cs, await jugerCases40(an));
  })().then((c) => process.exit(c)).catch((e) => { console.log(`::error::papiers fiscaux : ${sansChiffre(e.message)}`); process.exit(1); });
}
