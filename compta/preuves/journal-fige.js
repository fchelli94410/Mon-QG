// Lot journal-fige-1 (étape 77, e2 ; fiche docs/lancements/LOT-journal-fige-1.json, avis avant code « pro ») : un journal validé est
// figé. Règle : docs/REFERENCE.md règle 15 « Écritures validées non modifiables » (PCG art. 921-3 et 921-4). La fiche de validation
// (clé « journal-valide:<e>:<an> », hors des clés de faits) dit quel jeu « journal-<e> » est validé, quand et par qui ; le rangement
// d'une société (api/_compta_journal_entite.js) la lit au début, avant et après l'écriture, et ne range jamais un autre journal par-dessus.
// Aucune écriture de fiche ici : la route de validation (lot à part) écrira la fiche rendue par validerJournal. Aucun montant ni nom rendu.
import { cleJeu, cleFin } from '../../api/_faits.js';
import { comparerJournaux } from '../faits/validation.js';

export const VERSION_GEL = 'journal-fige-1';
const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;
const objet = (/** @type {any} */ v) => !!v && typeof v === 'object' && !Array.isArray(v);

/** Clé de la fiche de validation : une seule par entité et par exercice (nom de société en minuscules). @param {string} entite @param {number} an */
export const cleValidation = (entite, an) => `journal-valide:${String(entite).toLowerCase()}:${an}`;

/** Empreinte de toutes les écritures rangées (numéro, preuve, lettrage compris), même calcul que la clé d'un jeu. @param {number} an @param {any[]} ecritures */
export const empreinteEcritures = (an, ecritures) => cleJeu('ecritures', an, ecritures).split(':')[3];

/**
 * Fiche lue : seule une clé ABSENTE veut dire « pas validé » ; une clé présente mal formée (null compris) est illisible.
 * @param {boolean} presente @param {any} v @param {string} E entité en majuscules @param {number} an
 * @returns {{ etat: 'absente' } | { etat: 'illisible', erreur: string } | { etat: 'ok', fiche: any }}
 */
export function lireFiche(presente, v, E, an) {
  if (!presente) return { etat: 'absente' };
  const mot = `journal-${String(E).toLowerCase()}`;
  const ok = objet(v) && v.version === VERSION_GEL && v.entite === E && v.an === an && typeof v.jour === 'string' && /^\d{4}-\d\d-\d\d$/.test(v.jour)
    && typeof v.le === 'string' && ISO.test(v.le) && !Number.isNaN(Date.parse(v.le)) && v.auteur === 'utilisateur'
    && typeof v.cle === 'string' && new RegExp(`^jeu:${mot}:${an}:[0-9a-f]{64}$`).test(v.cle)
    && typeof v.empreinte === 'string' && /^[0-9a-f]{64}$/.test(v.empreinte) && Number.isInteger(v.ecritures) && v.ecritures >= 0;
  return ok ? { etat: 'ok', fiche: v } : { etat: 'illisible', erreur: 'fiche de validation illisible' };
}

/**
 * État du gel pour une société : fiche lue par faits.lire (clé exacte), puis jeu validé relu et vérifié en entier (clé recalculée du contenu).
 * @param {{ lire: (c: string[]) => Promise<Map<string, any>> }} faits @param {string} E @param {number} an
 * @returns {Promise<{ etat: 'absente' } | { etat: 'erreur', erreur: string } | { etat: 'ok', fiche: any, valide: any }>}
 */
export async function etatGel(faits, E, an) {
  const k = cleValidation(E, an), m = await faits.lire([k]);
  const f = lireFiche(m.has(k), m.get(k), E, an);
  if (f.etat === 'absente') return f;
  if (f.etat === 'illisible') return { etat: 'erreur', erreur: f.erreur };
  const fiche = f.fiche, lu = await faits.lire([fiche.cle]);
  if (!lu.has(fiche.cle)) return { etat: 'erreur', erreur: 'journal validé absent' };
  const valide = lu.get(fiche.cle);
  const mot = `journal-${String(E).toLowerCase()}`;
  let memeCle = false, memesEcritures = false;
  try { memeCle = cleJeu(mot, an, valide) === fiche.cle; memesEcritures = objet(valide) && Array.isArray(valide.ecritures) && empreinteEcritures(an, valide.ecritures) === fiche.empreinte && valide.ecritures.length === fiche.ecritures; } catch { /* contenu illisible : modifié */ }
  if (!memeCle || !memesEcritures) return { etat: 'erreur', erreur: 'journal validé modifié' };
  return { etat: 'ok', fiche, valide };
}

/**
 * Remet le jeu validé actif s'il ne l'est plus (ajout seul : une fin datée de la plus tardive de maintenant et de la dernière fin + 1 ms).
 * Rien n'est jamais effacé. @param {any} faits @param {string} E @param {number} an @param {any} gel état « ok » d'etatGel @param {Date} maintenant
 * @returns {Promise<'deja' | 'ecrit' | 'futur'>} « futur » : dernière fin à plus de 5 min dans le futur, rien écrit (refus nommé, jamais une exception)
 */
export async function remettreValide(faits, E, an, gel, maintenant) {
  const mot = `journal-${String(E).toLowerCase()}`;
  const actif = await faits.jeuActifDate(mot, an);
  if (actif && actif.cle === gel.fiche.cle) return 'deja';
  const apres = actif ? Date.parse(actif.le) + 1 : 0, t = Math.max(maintenant.getTime(), Number.isNaN(apres) ? 0 : apres);
  if (t > Date.now() + 5 * 60 * 1000) return 'futur'; // même borne que api/_faits.js (fin à plus de 5 min refusée)
  await faits.ajouter([[cleFin(mot, an, new Date(t)), { jeu: gel.fiche.cle, version_code: gel.valide.version_code ?? null, ecritures: gel.valide.ecritures.length }]]);
  return 'ecrit';
}

/**
 * Nouveau calcul face au journal validé : même jeu, mêmes écritures (le reste change), ou réécriture refusée avec ses nombres seuls.
 * comparerJournaux ne sert qu'à compter : s'il répond une erreur, le refus reste et les nombres sont null.
 * @param {number} an @param {any} gel état « ok » @param {string} cleNouveau @param {any} nouveau contenu calculé
 */
export function jugerReecriture(an, gel, cleNouveau, nouveau) {
  if (cleNouveau === gel.fiche.cle) return { identique: true, memesEcritures: true, refuse: false, nombres: null };
  if (empreinteEcritures(an, nouveau.ecritures) === gel.fiche.empreinte) return { identique: false, memesEcritures: true, refuse: false, nombres: null };
  let nombres = null;
  try {
    const c = /** @type {any} */ (comparerJournaux({ an, ecritures: gel.valide.ecritures }, { an, ecritures: nouveau.ecritures }, { an }));
    if (!c.erreur) nombres = { nouvelles: c.nouvelles.length, disparues: c.disparues.length, changees: c.comptable.length + c.descriptif.length + c.preuve.length, preuve: c.preuve.length };
  } catch { nombres = null; }
  return { identique: false, memesEcritures: false, refuse: true, nombres };
}

/**
 * Fiche de validation d'un journal juste (aucune écriture ici : la route la rangera par ajout seul).
 * @param {{ entite: string, an: number, jeu: { cle: string, valeur: any } | null, cleVerifiee: string, jugement: { validable: boolean, raisons: any[] } | null,
 *   auteur: string, maintenant: Date, jour?: string, papiers?: any, ficheLue: { presente: boolean, valeur?: any } }} e
 *   jour : celui de Paris, donné par la route ; papiers : ce que la page dit encore attendu, gardé tel quel dans la fiche (lot valider-societe-3)
 */
export function validerJournal(e) {
  const E = String(e.entite || '').toUpperCase();
  if (E === 'LMNP') return { ok: false, erreur: 'gel pas encore branché' };
  if (!e.ficheLue || typeof e.ficheLue.presente !== 'boolean') return { ok: false, erreur: 'fiche de validation non lue' };
  if (e.ficheLue.presente) { const f = lireFiche(true, e.ficheLue.valeur, E, e.an); return { ok: false, erreur: f.etat === 'ok' ? 'déjà validé' : 'fiche de validation illisible' }; }
  if (e.auteur !== 'utilisateur') return { ok: false, erreur: 'auteur absent ou non permis' };
  if (!(e.maintenant instanceof Date) || Number.isNaN(e.maintenant.getTime())) return { ok: false, erreur: 'date absente' };
  if (!e.jeu || !objet(e.jeu.valeur) || !Array.isArray(e.jeu.valeur.ecritures)) return { ok: false, erreur: 'journal validé absent' };
  if (!e.jugement || typeof e.jugement.validable !== 'boolean') return { ok: false, erreur: 'jugement absent' };
  if (!e.jugement.validable) return { ok: false, raisons: e.jugement.raisons };
  const mot = `journal-${E.toLowerCase()}`;
  let cle; try { cle = cleJeu(mot, e.an, e.jeu.valeur); } catch { return { ok: false, erreur: 'journal validé modifié' }; }
  if (cle !== e.jeu.cle) return { ok: false, erreur: 'journal validé modifié' };
  if (e.cleVerifiee !== e.jeu.cle) return { ok: false, erreur: 'journal vérifié différent du journal lu' };
  const le = e.maintenant.toISOString();
  return { ok: true, cle: cleValidation(E, e.an), fiche: { version: VERSION_GEL, entite: E, an: e.an, jour: e.jour || le.slice(0, 10), le, auteur: 'utilisateur', cle, empreinte: empreinteEcritures(e.an, e.jeu.valeur.ecritures), ecritures: e.jeu.valeur.ecritures.length, ...(e.papiers ? { papiers: e.papiers } : {}) } };
}
