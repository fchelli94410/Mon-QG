// Lot FCI-78-br-releve-1 (avis avant code M7) : relevés du compte de banque de la société sans relevé lu (config/journal-entites.json ›
// banque_cabinet, mode « releve », bloc « releves ») rangés en base, lus une fois, sur demande du robot « Journal de banque »
// (POST /api/compta?op=relevescabinet&an=AAAA&entite=XXX, compta/preuves/charger.mjs › rangerRelevesCabinet, après relevefaits).
// Même échange en deux temps que api/_compta_faits_releves.js (le serveur n'a pas pdftotext) :
//   corps {} : le serveur liste le dossier du compte (dossiers AAAA et AAAA+1 du compte suivi nommé par releves.compte_dossier, motif
//     releves.motif) et rend { fichiers: [{ id, nom }], aLire: [ids] } : fichiers jamais vus par le jeu actif « releves-cabinet-<entité> » ;
//   corps { releves: [{ id, empreinte, texte }] } (texte « -layout ») : chaque PDF est re-téléchargé (empreinte différente = rien écrit),
//     lu par lireReleve, jugé par jugerReleve, la fin du numéro imprimé sous « N° de compte » comparée à releves.fin_compte ; bon : doc et
//     faits rangés par faitsReleve (jamais réécrits) et opérations gardées dans le jeu ; sinon « refuse » avec sa raison. Même empreinte
//     sous deux noms : un seul relevé. Le jeu et sa fin ne sont écrits que s'ils changent.
// api/_compta_faits_releves.js n'est pas touché (jeu des relevés et classement de la société inchangés).
// Réponses en nombres seulement (journal public du robot), jamais un montant ni un nom de fichier.
import { creerFaits, stockageQgEtat, cleJeu, cleFin } from './_faits.js';
import { faitsReleve } from '../compta/faits/releves.js';
import { lireReleve, jugerReleve, VERSION_LECTEUR } from '../compta/preuves/releves.js';
import { compteSuivi, dossierDe, lireDossier, telechargerReleve } from './_compta_journal.js';
import { journalDe } from '../compta/faits/journal.js';
import { MAX_TEXTE } from './_compta_faits_releves.js';
import { VERSION_RELEVES_CABINET } from '../compta/faits/banque-sans-releve.js';

export { VERSION_RELEVES_CABINET };

const SHA = /^[0-9a-f]{64}$/;
/** jeu des relevés lus du compte de banque sans relevé lu @param {string} entite */
export const nomJeuCabinet = (entite) => `releves-cabinet-${String(entite).toLowerCase()}`;

/** réglage du mode relevé de l'entité, ou null @param {string} entite */
export function reglageCabinet(entite) {
  const c = journalDe(entite), b = c && c.banque_cabinet;
  return b && b.mode === 'releve' && b.releves ? b : null;
}

/**
 * Fin du numéro de compte imprimé sous l'en-tête « N° de compte » (même colonne, ligne suivante), sur chaque page ; toutes les places doivent
 * dire les mêmes chiffres. @param {string} texte @returns {string | null} chiffres lus, ou null (absent, illisible ou différent d'une page à l'autre)
 */
export function numeroImprime(texte) {
  const lignes = String(texte || '').replace(/\f/g, '\n').split('\n'), vus = new Set();
  for (let i = 0; i < lignes.length - 1; i++) {
    const p = lignes[i].search(/N° de compte/i);
    if (p < 0) continue;
    // mot de la ligne suivante qui chevauche la colonne de l'en-tête (« N° de compte » : 12 signes)
    const mots = [...lignes[i + 1].matchAll(/\S+/g)].filter((m) => (m.index ?? 0) < p + 12 && (m.index ?? 0) + m[0].length > p);
    const chiffres = mots.length === 1 ? mots[0][0].replace(/[.-]/g, '') : '';
    if (!/^\d{6,}$/.test(chiffres)) return null;
    vus.add(chiffres);
  }
  return vus.size === 1 ? [...vus][0] : null;
}

/**
 * Jugement d'un relevé envoyé (fonction pure) : lu par lireReleve, bon par jugerReleve, fin du numéro imprimé = fin_compte du réglage.
 * @param {string} texte @param {{ banque: string, fin_compte: string }} R
 * @returns {{ ok: true, lu: any } | { ok: false, raison: string }}
 */
export function jugerReleveCabinet(texte, R) {
  const n = numeroImprime(texte);
  if (!n) return { ok: false, raison: 'numéro de compte imprimé illisible' };
  if (!n.endsWith(String(R.fin_compte))) return { ok: false, raison: 'relevé d\'un autre compte (fin du numéro différente du réglage)' };
  const lu = lireReleve(texte, R.banque), j = jugerReleve(lu);
  if (!j.ok) return { ok: false, raison: `relevé non jugé bon : ${j.ecarts.length} écart(s)` };
  if (!lu.du || !lu.au) return { ok: false, raison: 'période du relevé illisible' };
  return { ok: true, lu };
}

/** contenu canonique du jeu (ordre fixe) @param {any[]} vus @param {any[]} releves @param {string} compte */
const contenuJeu = (vus, releves, compte) => ({
  version_code: VERSION_RELEVES_CABINET, lecteur: VERSION_LECTEUR, compte,
  vus: [...vus].sort((a, b) => a.empreinte.localeCompare(b.empreinte) || a.ids[0].localeCompare(b.ids[0])),
  releves: [...releves].sort((a, b) => a.au.localeCompare(b.au) || a.doc.localeCompare(b.doc))
});

/**
 * @param {string} at @param {number} an @param {{ releves?: { id: string, empreinte: string, texte?: string }[] }} corps @param {string} entite
 * @param {{ faits?: ReturnType<typeof creerFaits>, lister?: (at: string, dossier: string) => Promise<{ trouve: boolean, fichiers: { id: string, nom: string }[] }>,
 *   telecharger?: (at: string, compte: string, id: string, copie: boolean, motif: string) => Promise<{ empreinte: string }>, maintenant?: Date,
 *   juger?: typeof jugerReleveCabinet, ranger?: typeof faitsReleve }} [d] juger : essais seulement (texte inventé), le vrai lecteur par défaut
 */
export async function rangerRelevesCabinet(at, an, corps, entite, d = {}) {
  if (!Number.isInteger(an) || an < 2000) throw new Error('année illisible');
  const B = reglageCabinet(entite);
  if (!B) return { ok: true, sansObjet: true };
  if (!(B.exercices || []).includes(an)) return { ok: true, sansObjet: true };
  const R = B.releves, c = compteSuivi(R.compte_dossier);
  if (!c) return { ok: false, erreur: 'réglage releves : dossier de compte inconnu' };
  const faits = d.faits || creerFaits(stockageQgEtat()), nom = nomJeuCabinet(entite), re = new RegExp(R.motif);
  const base = dossierDe(c), lister = d.lister || lireDossier;
  const [l1, l2] = await Promise.all([lister(at, `${base}/${an}`), lister(at, `${base}/${an + 1}`)]);
  const fichiers = [...l1.fichiers, ...l2.fichiers].filter((f) => re.test(f.nom)).map((f) => ({ id: f.id, nom: f.nom })).sort((a, b) => a.nom.localeCompare(b.nom));
  const actif = await faits.jeuActif(nom, an);
  const v = actif && actif.valeur && actif.valeur.version_code === VERSION_RELEVES_CABINET && actif.valeur.lecteur === VERSION_LECTEUR ? actif.valeur : null;
  // vu = lu ou refusé (jamais relu) ; « non-lu » (listé, pas encore envoyé) est redemandé
  const idsVus = new Set((v ? v.vus : []).filter((/** @type {any} */ x) => x.statut === 'lu' || x.statut === 'refuse').flatMap((/** @type {any} */ x) => x.ids));
  const envoyes = corps && Array.isArray(corps.releves) ? corps.releves : [];
  if (!envoyes.length) return { ok: true, compte: R.compte_dossier, fichiers, aLire: fichiers.filter((f) => !idsVus.has(f.id)).map((f) => f.id), ecrites: 0 };
  for (const e of envoyes) if (!e || typeof e.id !== 'string' || !SHA.test(String(e.empreinte)) || typeof e.texte !== 'string' || !fichiers.some((f) => f.id === e.id)) return { ok: false, erreur: 'relevé illisible ou hors du dossier du compte : rien écrit' };
  if (envoyes.some((e) => /** @type {string} */ (e.texte).length > MAX_TEXTE)) return { ok: false, erreur: 'texte d\'un relevé trop long : rien écrit' };
  const pdfs = await Promise.all(envoyes.map((e) => (d.telecharger || telechargerReleve)(at, R.compte_dossier, e.id, false, R.motif)));
  if (pdfs.some((p, i) => p.empreinte !== envoyes[i].empreinte)) return { ok: false, erreur: 'empreinte envoyée différente du PDF re-téléchargé : rien écrit' };
  /** @type {Map<string, any>} */ const vus = new Map((v ? v.vus : []).filter((/** @type {any} */ x) => x.statut !== 'non-lu').map((/** @type {any} */ x) => [x.empreinte, x]));
  /** @type {Map<string, any>} */ const releves = new Map((v ? v.releves : []).map((/** @type {any} */ r) => [r.doc, r]));
  /** @type {[string, any][]} */ const paires = [];
  for (const e of envoyes) {
    const f = /** @type {{ id: string, nom: string }} */ (fichiers.find((x) => x.id === e.id));
    const deja = vus.get(e.empreinte);
    if (deja) { if (!deja.ids.includes(e.id)) vus.set(e.empreinte, { ...deja, ids: [...deja.ids, e.id].sort() }); continue; } // même PDF sous un autre nom : un seul relevé
    const j = (d.juger || jugerReleveCabinet)(/** @type {string} */ (e.texte), R);
    if (!j.ok) { vus.set(e.empreinte, { empreinte: e.empreinte, ids: [e.id], nom: f.nom, statut: 'refuse', raison: j.raison }); continue; }
    const r = (d.ranger || faitsReleve)({ texte: /** @type {string} */ (e.texte), banque: R.banque, octetsSha: e.empreinte, nom: f.nom, id: e.id });
    if (!paires.some(([k]) => k === r.doc[0])) paires.push(r.doc, ...r.faits);
    const lu = j.lu;
    vus.set(e.empreinte, { empreinte: e.empreinte, ids: [e.id], nom: f.nom, statut: 'lu', doc: r.doc[0] });
    releves.set(r.doc[0], { doc: r.doc[0], nom: f.nom, du: lu.du, au: lu.au, ancien: lu.ancien, nouveau: lu.nouveau,
      ops: lu.ops.map((/** @type {any} */ o) => ({ date: o.date, montant: o.montant, rang: o.rang, page: o.page ?? null })) });
  }
  // fichiers listés jamais envoyés : vus « non lus » (raison du jour : relevé rangé, non lu), jamais pris pour absents
  const envoyesIds = new Set([...vus.values()].flatMap((x) => x.ids));
  const attente = fichiers.filter((f) => !envoyesIds.has(f.id)).map((f) => ({ empreinte: '', ids: [f.id], nom: f.nom, statut: 'non-lu' }));
  const nonLus = attente.length;
  const contenu = contenuJeu([...vus.values(), ...attente], [...releves.values()], B.compte);
  const cle = cleJeu(nom, an, contenu);
  if (actif && actif.cle === cle) return { ok: true, deja: true, lus: 0, ecrites: 0, nonLus };
  const fin = /** @type {[string, any]} */ ([cleFin(nom, an, d.maintenant || new Date()), { jeu: cle, version_code: VERSION_RELEVES_CABINET, releves: contenu.releves.length }]);
  const { ecrites } = await faits.ajouter([...paires, [cle, contenu], fin]);
  return { ok: true, deja: false, lus: contenu.releves.length, refuses: contenu.vus.filter((x) => x.statut === 'refuse').length, nonLus, ecrites };
}
