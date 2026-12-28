#!/usr/bin/env node
// Robot « Classement », passage « depuis la base » (lot recalcul-base, 24/12/2026), lancé à la main, ou la nuit (lot nuit-legere-1) :
//   node compta/preuves/classement-base.mjs --an=2025
// Quand OneDrive n'est pas joignable (appli de secours) : reclasse les lignes déjà rangées, refait liens, liasse, factures, taxe et journal LMNP
// depuis la base. N'est PAS un passage complet : ni relevé, ni papier, ni FEC, ni liasse déposée relus ; il le dit et ne ferme pas
// l'alerte du passage complet (run-name de compta-classement.yml). Journal PUBLIC : des comptes et des codes, aucun montant ni libellé.
import { readFileSync } from 'node:fs';
import { appli, sansChiffre } from './charger.mjs';
import { controlerConfig } from './classement.js';
import { ecartsBase, messageJeu } from '../faits/classement.js';
import { messageTaxeTva } from '../faits/taxe-tva.js';
import { messageJournalLmnp } from './journal-message.js';
import { empreinteDuCode } from './empreinte-code.js';
import { messageCompteurLignes } from './compteur-lignes.js';
import { sansCabinet } from './annee-en-cours.js';
import { rejugerAvant } from './scans.mjs';

export const PART_EXCEPTIONS_MAX = 0.05; // règle 3, même seuil que classement.mjs
const ATTENTES = [30e3, 60e3];
const NON_FAIT = 'non relus par ce passage : relevés de banque, relevés de taxe des plateformes, cartes à débit différé, papiers, scans, FEC du cabinet, liasse déposée ; non rejugés : comptes face au FEC, virements internes, registre des écarts ; ouverture de l’année suivante inchangée';

/** Journal LMNP : une réponse perdue (appli relancée par l'hébergeur, délai dépassé, coupure) ne dit pas si tout est rangé. On redemande :
 * l'appli recalcule, compare avec l'identifiant de calcul rangé et répond « deja » avec les nombres (lot calcul-a-part). Un refus lisible n'est pas redemandé.
 * @param {(q: string, corps?: any) => Promise<any>} appel @param {number} an @param {(ms: number) => Promise<any>} attendre @param {(t: string) => void} dire */
async function journalConfirme(appel, an, attendre, dire) {
  for (let essai = 0; ; essai++) {
    const r = await appel(`op=journallmnp&an=${an}`, {}).catch(() => null);
    if (r && typeof r === 'object' && !/^réponse illisible/.test(String(r.erreur))) return r; // texte de charger.mjs
    if (essai >= ATTENTES.length) return { ok: false, code: 'lecture-ratee' };
    dire(`journal LMNP : réponse illisible, nouvelle demande dans ${ATTENTES[essai] / 1000} s`);
    await attendre(ATTENTES[essai]);
  }
}

/** @param {number} an @param {{ attendre?: (ms: number) => Promise<any>, appel?: (q: string, corps?: any) => Promise<any>, dire?: (t: string) => void, code?: string, cfg?: any }} [d] @returns {Promise<number>} nombre d'écarts bloquants */
export async function passageDepuisLaBase(an, d = {}) {
  const appel = d.appel || appli, dire = d.dire || console.log;
  const cfg = d.cfg || JSON.parse(readFileSync(new URL('../../config/classement.json', import.meta.url), 'utf8'));
  let bloquants = 0;
  const ecart = (/** @type {string} */ t) => { bloquants++; dire(`ÉCART ${t}`); };
  dire(`${an} : passage DEPUIS LA BASE, incomplet. ${NON_FAIT}`);
  for (const t of controlerConfig(cfg)) ecart(`règles : ${t}`);
  const rejuges = sansCabinet(an, JSON.parse(readFileSync(new URL('../../config/lmnp.json', import.meta.url), 'utf8')).cabinet);
  if (rejuges) dire(await rejugerAvant(an, appel, sansChiffre));
  const bb = await appel('op=recalculbase', { an, code: d.code || empreinteDuCode() }).catch((/** @type {any} */ e) => ({ ok: false, erreur: e.message }));
  if (!bb.ok) {
    ecart(`recalcul depuis la base pas abouti (${sansChiffre(bb.erreur)})${bb.code === 'journal-change' ? ` : ${bb.differentes} ligne(s) différente(s), ${bb.nouvelles} nouvelle(s), passage complet nécessaire` : ''}`);
    dire('taxe de séjour et journal LMNP : pas lancés');
    if (rejuges) dire('scans retrouvés plus haut : gardés, liens refaits avec le classement déjà en base');
    return bloquants;
  }
  dire(`base : ${bb.lignes} lignes reclassées, ${bb.pieces} pièces notées, ${bb.reliees} reliées, ${bb.sans_lien} sans lien ; relevés lus le ${String(bb.releves_lus_le).slice(0, 10)}`);
  for (const t of bb.tableaux || []) if (t.code !== 'deja') { if (t.code === 'range') dire(`tableau de prêt (${t.pret}) : rangé depuis la base`); else ecart(`tableau de prêt (${t.pret}) : pas rangé (${t.code}), prêt à prouver`); }
  const cl = messageCompteurLignes(bb.compteur_lignes);
  if (cl.ecart) bloquants++;
  for (const t of cl.textes) dire(t);
  if (bb.sans_regle) ecart(`${bb.sans_regle} ligne(s) sans règle (« à classer », règle 2)`);
  if (bb.exceptions > PART_EXCEPTIONS_MAX * bb.lignes) ecart('plus de 5 % d’exceptions (règle 3)');
  for (const k of ['erreur_liasse', 'erreur_fin', 'erreur_ecarts']) if (bb[k]) ecart(`${k.slice(7)} : ${sansChiffre(bb[k])}`);
  const mj = messageJeu(bb, sansChiffre);
  if (mj) { if (mj.ecart) bloquants++; dire(mj.texte); }
  const eb = ecartsBase(bb, sansChiffre);
  bloquants += eb.bloquants;
  for (const t of eb.textes) dire(t);
  if (bb.erreur_jeu) { dire('taxe de séjour et journal LMNP : pas lancés'); return bloquants; }
  // avant la taxe : la taxe de séjour et le journal visent le jeu de factures actif ; en cas d'échec, l'ancien jeu sert et la suite passe
  const rf = await appel(`op=facturesbase&an=${an}`, {}).catch(() => ({ ok: false }));
  if (!rf.ok) bloquants++;
  for (const x of rf.sources || [{ source: 'factures', code: 'lecture-ratee' }]) dire(`${rf.ok ? '' : 'ÉCART '}factures relues depuis la base : ${x.source} ${x.code}${x.factures ? `, ${x.factures} facture(s)` : ''}${x.ecartees ? `, ${x.ecartees} sans texte sûr` : ''}`);
  const rt = await appel(`op=taxefaits&base=1&an=${an}`, {}).catch((/** @type {any} */ e) => ({ ok: false, erreur: e.message })), mt = messageTaxeTva(rt, sansChiffre);
  // taxe pas rangée = elle peut viser l'ancien jeu de factures : un journal refait maintenant perdrait des écritures ; celui en place reste
  if (!rt || !rt.ok) { dire(mt.texte); dire('journal LMNP : pas refait, celui en place reste'); return bloquants + 1; }
  if (mt.ecart) bloquants++;
  dire(mt.texte);
  const ml = messageJournalLmnp(await journalConfirme(appel, an, d.attendre || ((ms) => new Promise((ok) => setTimeout(ok, ms))), dire));
  if (ml.ecart) bloquants++;
  for (const t of ml.textes) dire(t);
  return bloquants;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const an = Number((process.argv.find((a) => a.startsWith('--an=')) || '').slice(5));
  if (!an) { console.log('::error::--an=AAAA manquant'); process.exit(1); }
  passageDepuisLaBase(an).then((n) => {
    console.log(`${an} : ${n ? `${n} ÉCART(S)` : 'recalcul depuis la base fini'} ; un passage complet reste à faire`);
    process.exit(n ? 1 : 0);
  }).catch((e) => { console.log(`::error::classement depuis la base : ${sansChiffre(e.message)}`); process.exit(1); });
}
