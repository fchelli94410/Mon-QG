// Lots valider-clic-1 et valider-societe-3 (étape 48, docs/lancements/LOT-valider-clic-1.json) : POST /api/home?op=valider-annee, corps { e, an, calcul }. Enregistre
// la validation d'une année (location meublée ou société), demandée par la personne connectée depuis la page. Seul critère : l'état « pret » que la
// page montre, relu au clic puis juste avant la fiche. Copie d'abord (société : le jeu rangé en tient lieu), fiche ensuite, toutes deux par ajout sans écrasement, puis tout est
// relu : « validée » n'est dit que de ce qui a été relu juste. Journal du serveur : année et code seulement.
import { CLES } from './_compta_journal_lmnp.js';
import { jourParis } from './_compta_veille.js';
import { depotSupabase } from './_pieces.js';
import { creerFaits, stockageQgEtat } from './_faits.js';
import { ecrireGroupe, lireGroupe } from './_compta_base.js';
import { enFile, porteEcriture } from './_porte.js';
import { copierEtat } from './_reglages_copie.js';
import { calculDe, ENTITES, meuble, MESSAGES as LUS, societe } from './_compta_valider.js';
import { etatGel, remettreValide, validerJournal } from '../compta/preuves/journal-fige.js';
import { etatGelLmnp, remettreLmnp, validerJournalLmnp } from '../compta/preuves/journal-fige-lmnp.js';

const LMNP = 'LMNP', TAILLE_MAX = 1024;
const MESSAGES = /** @type {Record<string, string>} */ ({ ...LUS, login: 'Seule la personne connectée peut valider.', 'autre-site': 'Demande refusée : elle ne vient pas de l’appli.', 'demande-illisible': 'Demande illisible, rien n’est enregistré.', entite: 'Entité inconnue.',
  'pas-pret': 'Des points bloquent encore cette année, rien n’est enregistré.', 'journal-change': 'Le journal a changé depuis l’affichage, rien n’est enregistré.', 'deja-autre-calcul': 'Cette année est déjà validée, avec un autre calcul que celui affiché.', 'journal-incomplet': 'Le journal est incomplet, rien n’est enregistré.',
  'copie-masquee': 'La sauvegarde ne garderait pas ce journal exactement, rien n’est enregistré.', sauvegarde: 'La sauvegarde est trop vieille ou non vérifiable, rien n’est enregistré.', base: 'La base ne répond pas, réessayez.', 'ecriture-ratee': 'La validation n’a pas pu être enregistrée, réessayez.', 'a-verifier': 'La validation n’a pas pu être vérifiée. Rouvrez la page pour voir son état.', calcul: 'L’appli n’a pas pu préparer la validation, rien n’est enregistré.' });
const STATUTS = /** @type {Record<string, number>} */ ({ login: 401, 'autre-site': 403, 'demande-illisible': 400, entite: 400, sauvegarde: 423, base: 503, 'ecriture-ratee': 503, 'a-verifier': 503, calcul: 500 });
const refus = (/** @type {string} */ code) => ({ code });

/** la demande vient d'une page de l'appli : même hôte, dit par le navigateur @param {any} h */
function memeSite(h) {
  if (h['sec-fetch-site'] !== undefined && h['sec-fetch-site'] !== 'same-origin') return false;
  try { return !!h.host && new URL(String(h.origin)).host === h.host; } catch { return false; }
}
/** corps { e, an, calcul } et rien d'autre, 1 Ko au plus ; null = illisible @param {any} requete */
async function demandeLue(requete) {
  if (!/^application\/json(?:\s*;|$)/i.test(String(requete.headers['content-type'] || '')) || Number(requete.headers['content-length'] || 0) > TAILLE_MAX) return null;
  /** @type {any} */ let b;
  try {
    b = requete.body; // sur Vercel, accesseur qui lève quand le JSON est cassé
    if (b === undefined) { const l = []; let n = 0; for await (const c of requete) { n += c.length; if (n > TAILLE_MAX) return null; l.push(Buffer.from(c)); } b = Buffer.concat(l).toString('utf8'); }
    if (Buffer.byteLength(typeof b === 'string' ? b : JSON.stringify(b) || '') > TAILLE_MAX) return null;
    if (typeof b === 'string') b = JSON.parse(b);
  } catch { return null; }
  return b && typeof b === 'object' && !Array.isArray(b) && Object.keys(b).sort().join() === 'an,calcul,e' && typeof b.e === 'string' && Number.isInteger(b.an) && b.an >= 2000 && b.an <= 2099 && typeof b.calcul === 'string' && /^[0-9a-f]{64}$/.test(b.calcul) ? b : null;
}

/** la sauvegarde de nuit rendrait-elle ces lignes à l'identique ? (elle masque ce qui ressemble à un secret) @param {[string, any][]} paires */
const gardeesExactes = (paires) => paires.every(([cle, valeur]) => JSON.stringify(copierEtat({ cle, valeur })) === JSON.stringify({ cle, valeur }));

/** @param {number} an @param {string} calcul celui affiché @param {any} o */
async function valider(an, calcul, o) {
  const depot = o.depot || depotSupabase(), stockage = o.stockage || stockageQgEtat(), faits = o.faits || creerFaits(stockage), porte = o.porte || porteEcriture, { maintenant } = o;
  /** ce que la base dit de la validation : seule source de « validée » @param {string | null} nouvelle date de la fiche qu'on vient d'écrire */
  const conclure = async (nouvelle) => {
    let g; try { g = await etatGelLmnp(faits, an); } catch { return refus('a-verifier'); }
    if (g.etat === 'absente') return refus('ecriture-ratee');
    if (g.etat !== 'ok') return refus('a-verifier');
    if (g.valide.calcul !== calcul) return refus('deja-autre-calcul');
    const remis = await remettreLmnp(an, g, { cles: CLES(an), lire: (c) => lireGroupe(depot, c), ecrire: (p) => ecrireGroupe(depot, p), porte, maj: maintenant.toISOString() }).catch(() => 'ecriture-ratee');
    if (remis && remis !== 'journal-valide-remis') return refus('a-verifier');
    return { code: null, deja: g.fiche.le !== nouvelle, valide_le: jourParis(new Date(g.fiche.le)), papiers: g.fiche.papiers ?? null };
  };
  /** lecture entière, comme la page : ce qui s'écrirait, ou pourquoi non */
  const preparer = async () => {
    let lire; try { lire = await meuble(an, { ...o, depot, faits }, maintenant); } catch { return refus('base'); }
    if (lire.gel.etat === 'ok') return { valide: true };
    const r = /** @type {any} */ (lire()), { journal, comparaison, cases } = lire.lus;
    if (r.code) return refus(r.code);
    if (journal.calcul !== calcul) return refus('journal-change');
    if (r.etat !== 'pret') return refus('pas-pret');
    const f = validerJournalLmnp({ an, trio: [journal, comparaison, cases], calculVerifie: calcul, jugement: { validable: true, raisons: [] }, auteur: 'utilisateur', maintenant, jour: jourParis(maintenant), papiers: r.papiers, ficheLue: { presente: false } });
    return f.ok ? f : refus('journal-incomplet');
  };
  const a = /** @type {any} */ (await preparer());
  if (a.valide) return conclure(null);
  if (a.code) return a;
  if (!gardeesExactes([a.copie, [a.cle, a.fiche]])) return refus('copie-masquee');
  try { await porte(); } catch { return refus('sauvegarde'); }
  try { await faits.ajouter([a.copie]); } catch { return refus('ecriture-ratee'); }
  const b = /** @type {any} */ (await preparer()); // un rangement de nuit a pu passer entre-temps
  if (b.valide) return conclure(null);
  if (b.code) return b;
  if (b.copie[0] !== a.copie[0]) return refus('journal-change');
  if (!gardeesExactes([[b.cle, b.fiche]])) return refus('copie-masquee');
  try { await stockage.inserer([[b.cle, b.fiche]]); } catch { /* réponse perdue ? la relecture dit si la fiche existe */ }
  return conclure(b.fiche.le);
}

/**
 * Société : même ordre. Le jeu affiché est déjà en base, sous l'empreinte de son contenu : aucune copie, la fiche dit lequel est validé.
 * @param {string} E @param {number} an @param {string} calcul empreinte du jeu affiché @param {any} o
 */
async function validerSociete(E, an, calcul, o) {
  const stockage = o.stockage || stockageQgEtat(), faits = o.faits || creerFaits(stockage), porte = o.porte || porteEcriture, { maintenant } = o;
  const conclure = async (/** @type {string | null} */ nouvelle) => {
    try {
      const g = await etatGel(faits, E, an);
      if (g.etat === 'absente') return refus('ecriture-ratee');
      if (g.etat !== 'ok') return refus('a-verifier');
      if (calculDe(g.fiche.cle) !== calcul) return refus('deja-autre-calcul');
      const mot = `journal-${E.toLowerCase()}`;
      if (await faits.cleActive(mot, an) !== g.fiche.cle) { // le robot a rangé un autre journal : le validé redevient l'actif, puis c'est relu
        await porte(); await remettreValide(faits, E, an, g, maintenant);
        if (await faits.cleActive(mot, an) !== g.fiche.cle) return refus('a-verifier');
      }
      return { code: null, deja: g.fiche.le !== nouvelle, valide_le: jourParis(new Date(g.fiche.le)), papiers: g.fiche.papiers ?? null };
    } catch { return refus('a-verifier'); }
  };
  const preparer = async () => {
    let lire; try { lire = await societe(E, an, { ...o, faits }, maintenant); } catch { return refus('base'); }
    const { actif, gel } = lire;
    if (gel.etat === 'ok') return { valide: true };
    const r = /** @type {any} */ (lire());
    if (r.code) return refus(r.code);
    if (calculDe(actif.cle) !== calcul) return refus('journal-change');
    if (r.etat !== 'pret') return refus('pas-pret');
    const f = /** @type {any} */ (validerJournal({ entite: E, an, jeu: actif, cleVerifiee: actif.cle, jugement: { validable: true, raisons: [] }, auteur: 'utilisateur', maintenant, jour: jourParis(maintenant), papiers: r.papiers, ficheLue: { presente: false } }));
    if (!f.ok) return refus('journal-incomplet');
    return gardeesExactes([[actif.cle, actif.valeur], [f.cle, f.fiche]]) ? f : refus('copie-masquee');
  };
  const a = /** @type {any} */ (await preparer());
  if (a.valide) return conclure(null);
  if (a.code) return a;
  try { await porte(); } catch { return refus('sauvegarde'); }
  const b = /** @type {any} */ (await preparer()); // un rangement de nuit a pu passer entre-temps
  if (b.valide) return conclure(null);
  if (b.code) return b;
  try { await stockage.inserer([[b.cle, b.fiche]]); } catch { /* réponse perdue ? la relecture dit si la fiche existe */ }
  return conclure(b.fiche.le);
}

/** @param {any} requete @param {any} res @param {any} d */
export async function enregistrer(requete, res, { send, isLoggedIn, maintenant, ...o }) {
  const rendre = (/** @type {string} */ code) => send(res, STATUTS[code] || 409, { ok: false, code, message: MESSAGES[code] || MESSAGES.calcul });
  let personne = false; try { personne = typeof isLoggedIn === 'function' && isLoggedIn(requete) === true; } catch { /* cookie abîmé */ }
  if (!personne) return rendre('login');
  if (!memeSite(requete.headers)) return rendre('autre-site');
  const q = await demandeLue(requete);
  if (!q) return rendre('demande-illisible');
  const E = q.e.toUpperCase(), meublee = E === LMNP;
  if (!meublee && !Object.hasOwn(ENTITES, E)) return rendre('entite');
  /** @type {any} */ let r;
  try { r = await enFile(`valider:${E}:${q.an}`, () => (meublee ? valider(q.an, q.calcul, { ...o, maintenant }) : validerSociete(E, q.an, q.calcul, { ...o, maintenant }))); } catch { r = refus('calcul'); }
  console.log('valider-annee', 'valider', ...(meublee ? [] : [E]), q.an, r.code || (r.deja ? 'deja' : 'ok'));
  if (r.code) return rendre(r.code);
  return send(res, 200, { ok: true, code: null, deja: r.deja, valide_le: r.valide_le, papiers: r.papiers });
}
