#!/usr/bin/env node
// Robot « Journal de banque », étape « avis d'impôt » (action 39, 21/12/2026, feuille de route refaire-zero section D). Sans IA.
//   node compta/preuves/avis.mjs --an=2025
// Demande à l'appli l'avis d'impôt de l'exercice (op=avisfaits) ; si l'appli ne l'a pas encore rangé, elle renvoie le PDF ;
// le robot le lit (pdftotext -layout) et renvoie le texte ; l'appli refait l'empreinte, range les faits et le jeu « avis ».
// Action 41a : puis la déclaration déposée de l'exercice (op=avisfaits&sorte=declaration, jeu « declaration »), même échange.
// Journal PUBLIC : comptes seulement (champs lus, contrôles justes ou faux, écarts, à prouver), aucun montant ni nom.
// Code de sortie 1 si l'appli refuse, si un contrôle interne de l'avis est faux ou s'il reste un point à prouver.
import crypto from 'node:crypto';
import { appli, sansChiffre, texteDuPdf } from './charger.mjs';

const NOMS = /** @type {Record<string, string>} */ ({ avis: 'Avis d\'impôt', declaration: 'Déclaration déposée' });

/** @param {number} an @param {typeof appli} [appel] @param {(m: string) => void} [log] @param {(o: Buffer) => string} [lire] @param {string} [sorte] */
export async function rangerAvis(an, appel = appli, log = console.log, lire = texteDuPdf, sorte = 'avis') {
  const q = `op=avisfaits&an=${an}${sorte === 'avis' ? '' : `&sorte=${sorte}`}`;
  let r = await appel(q, {});
  if (r.ok && r.aLire && r.aLire.length) {
    const avis = [];
    for (const x of r.aLire) {
      const octets = Buffer.from(String(x.pdf), 'base64');
      if (crypto.createHash('sha256').update(octets).digest('hex') !== x.empreinte) { log(`::error::${sorte} : empreinte du PDF reçu différente`); return 1; }
      avis.push({ id: x.id, empreinte: x.empreinte, texte: lire(octets) });
    }
    r = await appel(q, { avis });
    if (r.ok && r.aLire && r.aLire.length) { log(`::error::${NOMS[sorte] || sorte} ${an} : texte envoyé mais papier toujours à lire`); return 1; }
  }
  if (!r.ok) { log(`::error::${NOMS[sorte] || sorte} ${an} : ${sansChiffre(r.erreur)}`); return 1; }
  log(`${NOMS[sorte] || sorte} ${an} : ${r.avis} document(s), ${r.champsLus} champs lus (exigés ${r.attendusLus}/${r.attendus}), contrôles internes ${r.controlesJustes} justes / ${r.controlesFaux} faux, ${r.ecartsAncienne} écarts avec l'ancienne saisie, ${r.aProuver} à prouver${r.deja ? ' (déjà rangé, rien relu)' : `, ${r.ecrites} clé(s) écrite(s)`}`);
  return r.controlesFaux || r.aProuver || r.attendusLus !== r.attendus ? 1 : 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const an = Number((process.argv.find((a) => a.startsWith('--an=')) || '').slice(5));
  if (!Number.isInteger(an)) { console.log('::error::--an=AAAA obligatoire'); process.exit(1); }
  // action 39 puis action 41a : chaque papier est tenté même si le précédent échoue ; code 1 si l'un échoue
  (async () => { let c = 0; for (const sorte of ['avis', 'declaration']) c = Math.max(c, await rangerAvis(an, appli, console.log, texteDuPdf, sorte)); return c; })().then((c) => process.exit(c)).catch((e) => { console.log(`::error::papiers fiscaux : ${sansChiffre(e.message)}`); process.exit(1); });
}
