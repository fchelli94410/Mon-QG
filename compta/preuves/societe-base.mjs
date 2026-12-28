#!/usr/bin/env node
// Robot « Journal de banque », passage « depuis la base » d'une société (lot societes-base, 24/12/2026), lancé à la main, ou la nuit (lot nuit-legere-1) :
//   node compta/preuves/societe-base.mjs --an=2025 --entite=E
// Quand OneDrive n'est pas joignable (appli de secours) : jeux contrôlés, inventaire et classement refaits (op societebase), puis ouverture, journal,
// forme du FEC et liasse, comme au passage complet. N'est PAS un passage complet : ni relevé, ni papier, ni FEC, ni avis relus ; il le dit
// et ne ferme pas l'alerte du passage complet (run-name de compta-journal.yml). Journal PUBLIC : nombres et codes, aucun montant ni libellé.
// Exercice commencé et pas encore à juger (lot provisoire-depuis-base-2) : journal provisoire seulement, une seule demande (op journalprovisoire).
import { createRequire } from 'node:module';
import { appli, bilanInventaire, phraseClassement, phraseTva, sansChiffre } from './charger.mjs';
import { calculsEntite, journalProvisoire } from './pieces-entite.mjs';
import { aJuger, jourDuPassage } from './annee-en-cours.js';
import { empreinteDuCode } from './empreinte-code.js';

const req = createRequire(import.meta.url);
const ATTENTES = [30e3, 60e3];
const NON_FAIT = 'non relus par ce passage : relevés de banque, documents, papiers, FEC et grand livre du cabinet, plaquette, avis d’impôt ; un dossier, un motif de nom, une signature ou une liste de SCI changés dans les réglages ne sont pas vus : passage complet nécessaire';
const PROVISOIRE = 'exercice pas encore à juger, journal provisoire seulement ; relevés de banque, papiers et FEC ni relus ni refaits, papiers repris de la base, version non contrôlée ; classement jamais refait';

/** Chaque demande porte l'empreinte du code. Une réponse perdue (appli relancée par l'hébergeur, coupure) ne dit pas si tout est rangé : on redemande,
 * les rangements sont en ajout seul et repérés par leur contenu. Un refus lisible n'est jamais redemandé.
 * @param {(q: string, corps?: any) => Promise<any>} appel @param {string} code @param {(ms: number) => Promise<any>} attendre @param {(t: string) => void} dire */
const confirme = (appel, code, attendre, dire) => async (/** @type {string} */ q) => {
  for (let essai = 0; ; essai++) {
    const r = await appel(q, { code }).catch(() => null);
    if (r && typeof r === 'object' && !/^réponse illisible/.test(String(r.erreur))) return r; // texte de charger.mjs
    if (essai >= ATTENTES.length) return { ok: false, code: 'lecture-ratee', erreur: 'réponse illisible' };
    dire(`${String(q).slice(3).split('&')[0]} : réponse illisible, nouvelle demande dans ${ATTENTES[essai] / 1000} s`);
    await attendre(ATTENTES[essai]);
  }
};

/** Raison de ne rien lancer, ou null. @param {{ an: number, entite: string, charger?: string, date?: string }} o @param {{ journal?: any, annees?: any, jour?: string }} [d] */
export function refusDeLancer(o, d = {}) {
  const J = d.journal || req('../../config/journal-entites.json');
  if (!Number.isInteger(o.an)) return 'année illisible';
  if (!o.entite || o.entite === 'LMNP') return 'société obligatoire ; la location meublée passe par le robot « Classement », case « depuis la base »';
  if (!/^[A-Z][A-Z0-9]{1,19}$/.test(o.entite) || !(J.fec || {})[o.entite] || J.fec[o.entite].journal === false) return 'société sans journal réglé (config/journal-entites.json)';
  if (o.charger === 'oui') return 'rien ne peut être chargé depuis la base : « charger » doit rester sur non';
  if (o.date) return 'pas de jour simulé depuis la base';
  if (o.an > Number((d.jour || jourDuPassage('')).slice(0, 4))) return 'exercice pas encore commencé';
  return null;
}

/** demande sans relance propre : celles de « confirme » suffisent @param {string} q @param {any} [corps] */
export const appelReseau = (q, corps) => appli(q, corps, true);

/** pièces réglées et jamais rangées (lot jeu-neuf-societes-1) : dites, sans rougir le passage @param {string} titre @param {any} noms */
export const phraseNeufs = (titre, noms) => (Array.isArray(noms) ? noms : []).map((n) => `::warning::RÉSERVE ${titre} : ${n} pas encore lu, à prouver ; calculs faits sans lui ; passage complet nécessaire`);

/** @param {number} an @param {string} entite @param {number} n code de sortie @param {boolean} juger */
export const phraseDeFin = (an, entite, n, juger) => `${entite} ${an} : ${n ? 'ÉCART(S)' : juger ? 'recalcul depuis la base fini' : 'passage provisoire depuis la base fini'} ; un passage complet reste à faire`;

/** @param {number} an @param {string} entite
 * @param {{ appel?: (q: string, corps?: any) => Promise<any>, dire?: (t: string) => void, attendre?: (ms: number) => Promise<any>, code?: string, cfg?: any, juger?: boolean }} [d]
 * juger : false = exercice en cours, journal provisoire seulement @returns {Promise<number>} 0 ou 1 */
export async function passageSociete(an, entite, d = {}) {
  const dire = d.dire || console.log, titre = `${entite} ${an}`;
  const appel = confirme(d.appel || appelReseau, d.code || empreinteDuCode(), d.attendre || ((ms) => new Promise((ok) => setTimeout(ok, ms))), dire);
  if (d.juger === false) { dire(`${titre} : passage DEPUIS LA BASE, incomplet : ${PROVISOIRE}`); return journalProvisoire(an, entite, appel, dire, true); }
  dire(`${titre} : passage DEPUIS LA BASE, incomplet. ${NON_FAIT}`);
  const p = await appel(`op=societebase&an=${an}&entite=${entite}`);
  if (!p.ok && p.inventaire) bilanInventaire(an, entite, p.inventaire, dire); // la cause, avec les mots du passage complet
  if (!p.ok) { dire(`ÉCART préparation ${titre} : ${sansChiffre(p.erreur)} ; rien d’autre n’est lancé, le journal en place reste`); return 1; }
  dire(`préparation ${titre} : ${p.jeux} jeux repris tels quels ; rangés le : ${Object.entries(p.ranges || {}).map(([k, v]) => `${k} (${v})`).join(', ')}`);
  for (const t of phraseNeufs(titre, p.neufs)) dire(t);
  let c = bilanInventaire(an, entite, p.inventaire, dire) ? 1 : 0;
  const cl = p.classement || {};
  if (!cl.ok) { dire(`ÉCART classement : ${sansChiffre(cl.erreur || 'non calculé')} ; le journal en place reste`); return 1; }
  dire(`classement ${titre} : ${phraseClassement(cl)}`);
  if (cl.tva) { dire(phraseTva(cl.tva)); if (!cl.tva.ok) c = 1; }
  dire(`journal et liasse ${titre} : calculés sur pièces reprises (jours ci-dessus), jamais rejugées`);
  c = Math.max(c, await calculsEntite(an, entite, appel, dire, d.cfg || req('../../config/journal-entites.json')));
  if (p.neufs && p.neufs.length) dire(`${titre} : ${p.neufs.length} réserve(s), papier(s) pas encore lu(s), à prouver`);
  return c;
}

/** Sociétés qui ont un journal réglé. @param {any} [J] config/journal-entites.json @returns {string[]} */
export const societesReglees = (J = req('../../config/journal-entites.json')) => Object.keys((J && J.fec) || {}).filter((e) => J.fec[e] && J.fec[e].journal !== false);

/** La nuit (lot nuit-legere-1) : chaque société l'une après l'autre ; un écart ou une panne n'empêche pas la suivante, mais rend le passage rouge.
 * Sans société = rouge : jamais un vert sans calcul. « restantes » dit ce qui n'est pas fait quand le programme est arrêté faute de place.
 * @param {number} an @param {{ journal?: any, annees?: any, jour?: string, dire?: (t: string) => void, passer?: (an: number, entite: string, d: { juger: boolean }) => Promise<number>, restantes?: string[] }} [d] @returns {Promise<number>} */
export async function toutesLesSocietes(an, d = {}) {
  const dire = d.dire || console.log, jour = d.jour || jourDuPassage(''), passer = d.passer || passageSociete, reste = d.restantes || [];
  const J = d.journal || req('../../config/journal-entites.json'), liste = societesReglees(J);
  if (!liste.length) { dire('::error::aucune société avec un journal réglé (config/journal-entites.json) : rien calculé'); return 1; }
  reste.splice(0, reste.length, ...liste);
  dire('passage de NUIT depuis la base : location meublée (robot « Classement »), relevés, papiers et avis d’impôt non jugés ici');
  let c = 0;
  for (const entite of liste) {
    const non = refusDeLancer({ an, entite }, { journal: J, jour });
    if (non) { dire(`::error::${entite} ${an} : passage depuis la base refusé : ${non}`); c = 1; } else {
      const juger = aJuger(an, jour, d.annees || req('../../config/annees-jugees.json'));
      const n = await passer(an, entite, { juger }).catch((/** @type {any} */ e) => { dire(`::error::${entite} ${an} : ${sansChiffre(e.message)}`); return 1; });
      if (n) c = 1;
      dire(phraseDeFin(an, entite, n, juger));
    }
    reste.shift();
  }
  return c;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (/** @type {string} */ n) => (process.argv.find((a) => a.startsWith(`--${n}=`)) || '').slice(n.length + 3);
  if (process.argv.includes('--toutes')) {
    /** @type {string[]} */ const restantes = [];
    // plus de place gratuite = arrêt immédiat du programme (plafond.js) : dire ce qui n'est pas fait
    process.on('exit', (c) => { if (restantes.length) { console.log(`::error::pas fini : ${restantes.join(', ')}`); process.exitCode = c || 1; } });
    process.exit(await toutesLesSocietes(Number(arg('an') || NaN), { restantes }));
  }
  const an = Number(arg('an') || NaN), entite = arg('entite').toUpperCase(), non = refusDeLancer({ an, entite, charger: arg('charger'), date: arg('date') });
  if (non) { console.log(`::error::passage depuis la base refusé : ${non}`); process.exit(1); }
  const juger = aJuger(an, jourDuPassage(''), req('../../config/annees-jugees.json'));
  passageSociete(an, entite, { juger }).then((n) => {
    console.log(phraseDeFin(an, entite, n, juger));
    process.exit(n);
  }).catch((e) => { console.log(`::error::société depuis la base : ${sansChiffre(e.message)}`); process.exit(1); });
}
