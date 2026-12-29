// Lot journal-fige-lmnp-1 (étape 77, e2, location meublée ; cas : docs/lancements/LOT-journal-fige-lmnp-1.json) : journal validé figé
// (docs/REFERENCE.md règle 15). La location meublée range trois clés toujours écrasées (journal, comparaison, cases, sous un même « calcul ») :
// la validation en garde une copie en ajout seul, jeu « journal-lmnp », que la fiche « journal-valide:lmnp:<an> » désigne. Règle du rangement
// (api/_compta_journal_lmnp.js) : mêmes écritures = rangement habituel ; écritures différentes ou calcul en erreur = rien d'écrit ; journal
// vivant faux = remis depuis la copie. Sans fiche, rien ne change. La copie garde les valeurs en texte : la base des faits refuse certains champs.
import { cleJeu } from '../../api/_faits.js';
import { comparerJournaux } from '../faits/validation.js';
import { VERSION_GEL, cleValidation, empreinteEcritures, lireFiche } from './journal-fige.js';

const E = 'LMNP', MOT = 'journal-lmnp', ILLISIBLE = 'journal-valide-illisible';
const H64 = /^[0-9a-f]{64}$/;
const objet = (/** @type {any} */ v) => !!v && typeof v === 'object' && !Array.isArray(v);
const ecrituresDe = (/** @type {any} */ v) => (objet(v) && !v.erreur && objet(v.journal) && Array.isArray(v.journal.ecritures) ? v.journal.ecritures : null);
/** les trois valeurs sont de l'exercice et du même calcul, le journal porte des écritures (la comparaison peut être en erreur : FEC absent) @param {number} an @param {any[]} trio */
const coherent = (an, trio) => Array.isArray(trio) && trio.length === 3 && trio.every((v) => objet(v) && v.an === an && H64.test(String(v.calcul)) && v.calcul === trio[0].calcul) && !!ecrituresDe(trio[0]);

/** @typedef {{ etat: 'ok', fiche: any, valide: any, trio: any[] }} Gel valide : valeur validée de la clé du journal ; trio : les trois valeurs validées */

/**
 * Fiche puis copie, vérifiées en entier. Une lecture ratée lève : jamais « absente ».
 * @param {{ lire: (c: string[]) => Promise<Map<string, any>> }} faits @param {number} an @param {any} [connu] état déjà lu : la copie, jamais changée, n'est pas relue si la fiche est la même
 * @returns {Promise<{ etat: 'absente' } | { etat: 'erreur', erreur: string } | Gel>}
 */
export async function etatGelLmnp(faits, an, connu) {
  const k = cleValidation(E, an), m = await faits.lire([k]), f = lireFiche(m.has(k), m.get(k), E, an);
  if (f.etat === 'absente') return f;
  const non = /** @type {{ etat: 'erreur', erreur: string }} */ ({ etat: 'erreur', erreur: ILLISIBLE });
  if (f.etat !== 'ok') return non;
  const { fiche } = f;
  if (connu && connu.etat === 'ok' && connu.fiche.cle === fiche.cle && connu.fiche.empreinte === fiche.empreinte && connu.fiche.ecritures === fiche.ecritures) return { ...connu, fiche };
  const c = (await faits.lire([fiche.cle])).get(fiche.cle);
  try {
    if (!objet(c) || cleJeu(MOT, an, c) !== fiche.cle) return non;
    const trio = [c.journal, c.comparaison, c.cases].map((x) => JSON.parse(x)), es = ecrituresDe(trio[0]);
    return coherent(an, trio) && es.length === fiche.ecritures && empreinteEcritures(an, es) === fiche.empreinte ? { etat: 'ok', fiche, valide: trio[0], trio } : non;
  } catch { return non; }
}

/** mêmes écritures que les validées, tout compris (numéro, preuve, lettrage des lignes) @param {number} an @param {Gel} gel @param {any} valeur valeur de la clé du journal */
export const memesEcritures = (an, gel, valeur) => { const es = ecrituresDe(valeur); return !!es && es.length === gel.fiche.ecritures && empreinteEcritures(an, es) === gel.fiche.empreinte; };

/**
 * Rangement demandé pour une année validée : null = permis, sinon la réponse à rendre, rien n'étant écrit.
 * @param {number} an @param {Gel} gel @param {any} valeur nouvelle valeur du journal, ou { erreur } @param {any} reponse réponse du calcul
 */
export function refusLmnp(an, gel, valeur, reponse) {
  if (valeur.erreur) return { ok: false, code: reponse.code, fige: true };
  if (memesEcritures(an, gel, valeur)) return null;
  /** @type {any} */ let n = null;
  try {
    const c = comparerJournaux({ an, ecritures: ecrituresDe(gel.valide) }, { an, ecritures: ecrituresDe(valeur) }, { an });
    if (!c.erreur) n = { nouvelles: c.nouvelles.length, disparues: c.disparues.length, changees: c.comptable.length + c.descriptif.length + c.preuve.length, preuve: c.preuve.length };
  } catch { n = null; }
  return { ok: false, code: 'journal-fige-refuse', fige: true, reecriture: n && n.nouvelles + n.disparues + n.changees ? n : null };
}

/**
 * Journal vivant face au validé : null s'il est juste ; sinon les trois clés sont remises depuis la copie et le code est rendu.
 * Exportée pour la route de validation : une validation arrivée après un rangement relit et remet aussitôt.
 * @param {number} an @param {Gel} gel
 * @param {{ cles: string[], lire: (c: string[]) => Promise<Map<string, any>>, ecrire: (p: [string, any][]) => Promise<any>, porte: () => Promise<any>, maj: string }} d cles : journal, comparaison, cases
 * @returns {Promise<null | 'journal-valide-remis' | 'ecriture-refusee' | 'ecriture-ratee'>}
 */
export async function remettreLmnp(an, gel, d) {
  const juste = async () => { const m = await d.lire(d.cles), t = d.cles.map((k) => m.get(k)); return coherent(an, t) && memesEcritures(an, gel, t[0]); };
  if (await juste()) return null;
  try { await d.porte(); } catch { return 'ecriture-refusee'; }
  try {
    // même ordre que le rangement : coupée après la première écriture, aucune case ne semble juste
    await d.ecrire([[d.cles[2], { an, maj: d.maj, calcul: null }]]);
    await d.ecrire(d.cles.map((k, i) => /** @type {[string, any]} */ ([k, gel.trio[i]])));
    return (await juste()) ? 'journal-valide-remis' : 'ecriture-ratee';
  } catch { return 'ecriture-ratee'; }
}

/**
 * Copie et fiche d'un journal jugé validable. Rien n'est écrit ici : la route rangera la copie, puis la fiche, puis relira (remettreLmnp).
 * @param {{ an: number, trio: any[], calculVerifie: string, jugement: { validable: boolean, raisons: any[] } | null, auteur: string, maintenant: Date, jour?: string, papiers?: any, ficheLue: { presente: boolean, valeur?: any } }} e
 *   jour : celui de Paris, donné par la route ; papiers : ce que la page dit encore attendu, gardé tel quel dans la fiche (lot valider-clic-1)
 *   trio : valeurs lues ensemble (journal, comparaison, cases) ; calculVerifie : « calcul » du journal montré à l'utilisateur
 * @returns {{ ok: true, copie: [string, any], cle: string, fiche: any } | { ok: false, erreur?: string, raisons?: any[] }}
 */
export function validerJournalLmnp(e) {
  const non = (/** @type {string} */ erreur) => /** @type {{ ok: false, erreur: string }} */ ({ ok: false, erreur }), { an } = e;
  if (!e.ficheLue || typeof e.ficheLue.presente !== 'boolean') return non('fiche de validation non lue');
  if (e.ficheLue.presente) return non(lireFiche(true, e.ficheLue.valeur, E, an).etat === 'ok' ? 'déjà validé' : 'fiche de validation illisible');
  if (e.auteur !== 'utilisateur') return non('auteur absent ou non permis');
  if (!(e.maintenant instanceof Date) || Number.isNaN(e.maintenant.getTime())) return non('date absente');
  if (!coherent(an, e.trio)) return non('journal en erreur ou incomplet');
  if (!e.jugement || typeof e.jugement.validable !== 'boolean') return non('jugement absent');
  if (!e.jugement.validable) return { ok: false, raisons: e.jugement.raisons };
  if (e.calculVerifie !== e.trio[0].calcul) return non('journal vérifié différent du journal lu');
  const [journal, comparaison, cases] = e.trio.map((v) => JSON.stringify(v)), copie = { an, calcul: e.calculVerifie, journal, comparaison, cases }, cle = cleJeu(MOT, an, copie);
  const es = ecrituresDe(JSON.parse(journal)), le = e.maintenant.toISOString();
  return { ok: true, copie: [cle, copie], cle: cleValidation(E, an), fiche: { version: VERSION_GEL, entite: E, an, jour: e.jour || le.slice(0, 10), le, auteur: 'utilisateur', cle, empreinte: empreinteEcritures(an, es), ecritures: es.length, ...(e.papiers ? { papiers: e.papiers } : {}) } };
}
