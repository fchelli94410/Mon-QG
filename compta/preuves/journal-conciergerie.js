// Lot A77L (action 77, 23/12/2026) : factures mensuelles de la conciergerie dans le journal LMNP, contre leur compte 467 ; lot conciergerie-annuelle-1 :
// aussi la facture annuelle d'une conciergerie qui encaisse les loyers (règle lmnp-facture-conciergerie-annuelle : 622 au TTC contre son 467, à prouver).
// Règle : config/decisions-compta.json › lmnp-facture-conciergerie-mensuelle. Le jeu de faits (compta/faits/factures.js) est lu, jamais recalculé ;
// le chiffre « encaissé » de la facture n'est jamais un loyer. Une facture déjà au 401 (journal-fin-annee.js), reliée à une ligne de banque ou
// dont le double compte n'est pas exclu n'est pas écrite : elle est dans « ecartees » avec sa raison. Fonctions pures, montants en centimes.
// Cas : docs/lancements/LOT-A77L.json.
import { createRequire } from 'node:module';
import { memeBien } from '../../api/_meme_bien.js';
import { lecteurFacture } from '../faits/factures.js';
import { CONFIG_CAUSES, DETAIL_NON_LU, DOCUMENT_INCONNU, causesDe } from './causes.js';
import { compteDette, contextePieces } from './compte-piece.js';
import { finDeMois, motifDe } from './journal-plateformes.js';
import { dateOk } from './ligne-fec.js';
import { CONFIG_LIGNES, emissionDe, lireLignes, preuveFacture } from './lignes-conciergerie.js';
import { dateLue, documentEntier, nomDuBien, pieceDite } from './piece-ecriture.js';

const req = createRequire(import.meta.url);
// lot conciergerie-annuelle-1 : aussi la facture annuelle d'une conciergerie qui encaisse les loyers (règle lmnp-facture-conciergerie-annuelle)
const SOURCES = req('../../config/intermediaires.json').sources.filter((/** @type {any} */ s) => s.faits && ((s.faits.lecteur === 'cleerz' && s.faits.frequence === 'mensuelle') || (s.faits.lecteur === 'conciergerie' && s.faits.frequence === 'annuelle')));
const REGLES = req('../../config/classement.json').regles;
// lot A77n : écritures au journal des intermédiaires (code et libellé lus à un seul endroit)
const PG = req('../../config/journal-entites.json').lmnp.journal_intermediaires;
export const VERSION_CONCIERGERIE = 'journal-conciergerie-10'; // lot dates-papiers-2 : date imprimée de la facture (10) ; lot soldes-tiers-1 : bien d'une facture annuelle prouvé par le total perçu (9) ; lot restes-plateformes-1 : facture annuelle et autres mouvements dits (8) ; lot dette-reglee-2 : paiement d'une dette de l'exercice précédent jamais rapproché (7) ; lot conciergerie-annuelle-1 : facture annuelle (6) ; lot A77lc : factures réglées et leur ligne de banque
/** jeux lus par le branchement, et la part de la configuration qui décide des écritures */
export const JEUX_CONCIERGERIE = Object.freeze(SOURCES.map((/** @type {any} */ s) => String(s.id)));
const reglesDe = (/** @type {string} */ id) => REGLES.filter((/** @type {any} */ r) => r.categorie && r.categorie.source === id);
export const CONFIG_CONCIERGERIE = [SOURCES, JEUX_CONCIERGERIE.map((id) => reglesDe(id)), CONFIG_LIGNES, CONFIG_CAUSES, PG.code, PG.lib];
/** compte d'honoraires de la configuration (nature « conciergerie ») ; un autre compte jugé sur la pièce = facture listée @param {any} b */
const honorairesDe = (b) => { const c = (b && Array.isArray(b.couples) ? b.couples : []).filter((/** @type {any} */ x) => x && net(x.nature) === 'conciergerie'); return c.length === 1 && /^622\d{3}$/.test(String(c[0].compte)) ? String(c[0].compte) : null; };
const PAIEMENT = 'facture de la conciergerie, paiement à prouver', ACHAT = 'achat ou ligne hors de la liste des services de la conciergerie, ou débours isolé : nature et compte à juger';
// facture annuelle (lot conciergerie-annuelle-1) : la conciergerie encaisse les loyers et se paie dessus ; rien de cela n'est prouvé par la banque
const RETENUE = 'honoraires retenus sur les loyers : compensation non prouvée', FLUX = 'loyers encaissés par la conciergerie et net reversé à l\'exploitant : à prouver';
const COMMISSIONS = 'commissions des plateformes peut-être comprises dans la facture : double compte possible avec les commissions déjà au 622', ANNEE = 'année imprimée sur la facture : prestations du détail non datées';
/** réserve de la règle lmnp-facture-conciergerie-annuelle (lot soldes-tiers-1) ; même texte dans causes.js */
const BIEN_DEDUIT = 'bien non imprimé sur la facture : prouvé par le total perçu, égal aux versements des plateformes pour ce bien';
const DEJA = 'déjà au 401 : dette de clôture', NON_LU = 'contenu de la facture non lu : avoir, caution, ménage, fournitures, travaux, achats à immobiliser et sommes avancées ou reversées à sortir';
/** réserves levées par la lecture du détail (lignes-conciergerie.js) ; l'avoir d'après la clôture devient une limite écrite @param {any} b */
const leveesPar = (b) => [NON_LU, ...b.couples.filter((/** @type {any} */ x) => net(x.nature) === 'conciergerie').map((/** @type {any} */ x) => x.reserve), 'période non lue : charge d\'un autre exercice possible', 'devise non lue', 'avoir ou remboursement après la clôture non vérifié'];

const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const entier = (/** @type {any} */ n) => Number.isSafeInteger(n);
const jours = (/** @type {string} */ de, /** @type {string} */ a) => (Date.parse(a) - Date.parse(de)) / 86400000;
const mots = (/** @type {any} */ s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(), net = (/** @type {any} */ s) => mots(s).replace(/ /g, '');
/** mots d'un texte, sans accents ni ponctuation */
const motsDe = (/** @type {any} */ s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
/** motif d'une source : facture annuelle = premier mot distinctif du nom de l'intermédiaire (6 lettres au moins), reconnu comme un mot entier du
 * libellé ou son début tronqué d'au moins 6 lettres, jamais le seul mot « concierg » qui attrape les autres conciergeries ; sans tel mot : « vide »,
 * la famille est refusée ; facture mensuelle = motif de la banque et des règles @param {any} s */
export const motifSource = (/** @type {any} */ s) => {
  if (!annuelle(s)) return motifDe(String(s.id));
  const nom = motsDe(s.intermediaire).find((m) => m.length >= 6 && !/^concierg/.test(m)) || '';
  return { vide: !nom, test: (/** @type {any} */ t) => !!nom && motsDe(t).some((w) => (w.length >= 6 && nom.startsWith(w)) || w.startsWith(nom)) };
};
const annuelle = (/** @type {any} */ s) => s.faits.frequence === 'annuelle';
const parTexte = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);
const somme = (/** @type {any[]} */ l, /** @type {(x: any) => number} */ f) => l.reduce((s, x) => s + f(x), 0);
/** empreinte du PDF portée par la clé « doc:<sha256>:<lecteur> » */
const empreinteDe = (/** @type {any} */ doc) => (/^doc:([0-9a-f]{64}):/.exec(String(doc)) || [])[1] || null;
const fichierDe = (/** @type {any} */ cle) => String(cle).split('#')[0];
/** ce qu'une lecture a noté sur la pièce : deux copies d'un même PDF doivent dire la même chose */
const notes = (/** @type {any} */ p) => JSON.stringify(['domaine', 'type', 'theme', 'bien', 'bien_du_dossier', 'vendeur', 'remarque', 'date', 'montant', 'montant_verifie', 'devise', 'periode_du', 'periode_au'].map((k) => p[k] ?? null));

/** noms nets des biens à quote-part, ou null @param {any} l */
const partsDe = (l) => (Array.isArray(l) ? new Set(l.map(net)) : null);

/** lignes de banque au nom de la conciergerie (libellé imprimé) ou classées par sa règle @param {string} id @param {any} e @param {{ test: (t: string) => boolean }} motif */
function banqueDe(id, e, motif) {
  const regles = new Set(reglesDe(id).map((/** @type {any} */ r) => r.id)), libelles = new Map(e.banque.map((/** @type {any} */ l) => [`${l.compte}|${l.releve}|${l.rang}`, String(l.libelle || '')]));
  // lot dette-reglee-2 : une ligne qui règle une dette de l'exercice précédent n'est plus un paiement de la conciergerie de l'exercice
  const reglees = e.dettesAvant ? e.dettesAvant.lignes : new Map();
  const us = e.classement.filter((/** @type {any} */ u) => u && !reglees.has(String(u.id)) && entier(u.montant) && dateOk(u.date) && u.date.startsWith(`${e.an}-`) && (regles.has(u.regle) || motif.test(libelles.get(String(u.id).replace(/#\d+$/, '')) || '')));
  const paiement = (/** @type {any} */ u) => u.montant < 0 && u.type === 'intermediaire' && u.statut === 'classee' && regles.has(u.regle);
  return { paiements: us.filter(paiement), ailleurs: us.filter((/** @type {any} */ u) => u.montant < 0 && !paiement(u)), recus: us.filter((/** @type {any} */ u) => u.montant > 0) };
}

/** pourquoi la famille entière ne peut pas être écrite sans risque de double compte, ou null @param {string} id @param {any} e @param {any} motif */
export function refus(id, e, motif) {
  if (!Object.hasOwn(e.comptes || {}, id)) return 'compte intermédiaire absent de la configuration';
  if (motif && motif.vide) return 'nom de la conciergerie trop court pour reconnaître ses lignes'; // lot conciergerie-annuelle-1
  if (!honorairesDe(e.comptesPieces)) return 'compte d\'honoraires de la conciergerie absent de la configuration';
  if (!Array.isArray(e.classement) || !Array.isArray(e.banque)) return 'classement de la banque non fourni';
  if (!Array.isArray(e.piecesReliees)) return 'pièces reliées non lues : charge peut-être déjà en banque';
  if (!Array.isArray(e.pieces)) return 'pièces des factures non lues';
  if (!Array.isArray(e.od)) return 'liasse périmée ou écritures de fin d\'année absentes : double compte avec le 401 possible';
  if (banqueDe(id, e, motif).ailleurs.some((/** @type {any} */ u) => /^6/.test(String(u.pcg)))) return 'paiement de la conciergerie déjà classé en charge : facture comptée deux fois';
  return null;
}

/** paiements rapprochés : même montant, dans les jours qui suivent la facture, seul candidat dans les deux sens
 * @param {any[]} factures { doc, date, ttc } @param {any[]} paiements @param {number} delai @returns {Map<string, any>} document → ligne de banque */
function rapprocher(factures, paiements, delai) {
  const va = (/** @type {any} */ f, /** @type {any} */ u) => f.ttc === -u.montant && jours(f.date, u.date) >= 0 && jours(f.date, u.date) <= delai;
  /** @type {Map<string, any>} */ const par = new Map();
  for (const f of factures) { const us = paiements.filter((u) => va(f, u)); if (us.length === 1 && factures.filter((g) => va(g, us[0])).length === 1) par.set(f.doc, us[0]); }
  return par;
}

/** @param {any} source @param {any} e */
function famille(source, e) {
  const { an } = e, id = String(source.id), jeu = (e.jeux || {})[id], biens = Array.isArray(e.biensConnus) ? e.biensConnus : [], fin = `${an}-12-31`;
  const idBien = String((biens.find((/** @type {any} */ b) => b && memeBien(b.id, source.faits.bien)) || { id: source.faits.bien }).id);
  /** @type {any} */ const f = { famille: id, conciergerie: true, etat: 'complete', raisons: [], lignes: 0, ttc: 0, ecrites: 0, ttc_ecrit: 0, ecartees: 0, ttc_ecarte: 0, deja_au_401: 0, paiements: 0, paiements_sans_facture: [], factures_sans_paiement: [], reglees: [], attendu: null, causes: [], biens: [idBien] };
  /** @type {any[]} */ const od = [], ecartees = [];
  const fermer = (/** @type {string} */ etat, /** @type {string} */ raison) => ({ f: { ...f, etat, raisons: [raison], causes: ['factures de la conciergerie non écrites'] }, od: [], ecartees: [] });
  const incomplet = (/** @type {string} */ r) => { f.etat = 'incomplete'; if (!f.raisons.includes(r)) f.raisons.push(r); };
  if (jeu === null || jeu === undefined) return fermer('absente', 'jeu de faits absent');
  const v = jeu.valeur;
  if (!objet(v) || !Array.isArray(v.lignes) || !v.lignes.every((/** @type {any} */ l) => objet(l) && objet(l.montants)) || !Array.isArray(v.docs) || !v.docs.every(objet) || !Array.isArray(v.a_prouver)) return fermer('refusee', 'jeu de faits illisible');
  if (v.version_code !== /** @type {any} */ (lecteurFacture(source.faits.lecteur)).version) return fermer('refusee', 'jeu de faits d\'une autre version que le lecteur');
  const an1 = annuelle(source), motif = motifSource(source), non = refus(id, e, motif);
  if (non) return fermer('refusee', non);

  /** débits qui peuvent régler une dette de l'exercice précédent : jamais rapprochés d'une facture de l'exercice, listés */
  const douteux = new Set(e.dettesAvant ? [...e.dettesAvant.attente.keys(), ...e.dettesAvant.doutes.keys()] : []);
  const quotes = partsDe(e.biensQuotePart), honoraires = String(honorairesDe(e.comptesPieces)), bq = banqueDe(id, e, motif), contexte = (/** @type {any[]} */ pieces) => contextePieces({ an, cfg: e.comptesPieces, pieces, biensConnus: biens, quotes, credits: [] }), ctx = contexte(e.pieces);
  const au401 = new Set(e.od.map((/** @type {any} */ o) => String(o && o.source)).filter((/** @type {string} */ s) => s.startsWith(`dette-${an}-`)).map((/** @type {string} */ s) => s.slice(`dette-${an}-`.length))), reliees = new Set(e.piecesReliees.map(String));
  const docs = v.docs.map((/** @type {any} */ d) => ({ id: String(d.id), doc: d.doc, sha: empreinteDe(d.doc) }));
  const estDuDoc = (/** @type {any} */ p, /** @type {any[]} */ ds) => ds.some((d) => d.id === fichierDe(p.cle) || (!!d.sha && d.sha === p.empreinte_fichier));
  // pièce au nom de la conciergerie, hors des documents du jeu, déjà en charge ailleurs : la facture du même montant peut être la même
  const autres = e.pieces.filter((/** @type {any} */ p) => p && motif.test(`${p.vendeur || ''} ${p.nom || ''}`) && !estDuDoc(p, docs) && (au401.has(String(p.cle)) || reliees.has(String(p.cle)))).map((/** @type {any} */ p) => p.montant);
  const sansMontant = autres.some((/** @type {any} */ m) => !entier(m)); // montant non lu : il peut être celui de n'importe quelle facture
  if (sansMontant) incomplet('pièce de la conciergerie déjà en charge ailleurs, montant non lu');
  const parMois = new Map(), parDoc = new Map();
  for (const l of v.lignes) { parMois.set(l.periode, (parMois.get(l.periode) || 0) + 1); parDoc.set(l.doc, (parDoc.get(l.doc) || 0) + 1); }
  for (const a of v.a_prouver) if (a && a.doc && a.periode) parMois.set(a.periode, (parMois.get(a.periode) || 0) + 1); // la 2e facture d'un mois n'est que là

  const autresBiens = biens.filter((/** @type {any} */ b) => b && !memeBien(b.id, idBien)).flatMap((/** @type {any} */ b) => [b.id, b.nom, b.nomCourt]).filter(Boolean);
  /** facture annuelle : total perçu positif, contrôlé sur ce jeu pour ce bien, et texte gardé qui ne nomme aucun autre bien (lot soldes-tiers-1) @param {any} l @param {any[]} ds */
  const bienProuve = (l, ds) => {
    const t = (e.textes || {})[String(ds[0].sha)], dit = ` ${mots(t && t.texte)} `;
    return an1 && entier(l.montants.percu) && l.montants.percu > 0 && Array.isArray(e.biensPercu) && e.biensPercu.some((/** @type {any} */ x) => objet(x) && x.jeu === id && !!x.cle && x.cle === jeu.cle && memeBien(x.bien, idBien))
      && !!t && typeof t.texte === 'string' && !!t.texte.trim() && t.complet === true && t.tronque !== true && t.origine === 'texte'
      && !autresBiens.some((/** @type {any} */ b) => dit.includes(` ${mots(b)} `));
  };
  /** raison de ne pas écrire, ou réserves @param {any} l @returns {{ non: string } | { non?: undefined, reserves: string[], lue: boolean }} */
  const juger = (l) => {
    // facture annuelle : période = l'année de l'exercice, du 1er janvier au 31 décembre (jamais un mois)
    const ttc = l.montants.ttc, dernier = an1 ? (String(l.periode) === String(an) ? fin : null) : finDeMois(l.periode), debut = an1 ? `${an}-01-01` : `${l.periode}-01`, ds = docs.filter((/** @type {any} */ d) => d.doc === l.doc);
    if (an1 && !dernier) return { non: 'année facturée illisible ou hors de l\'exercice' };
    if (!dernier || (!String(l.periode).startsWith(`${an}-`) && !an1)) return { non: 'mois facturé illisible ou hors de l\'exercice' };
    if (!entier(ttc) || ttc <= 0) return { non: 'total absent, illisible, nul ou négatif' };
    if (parDoc.get(l.doc) > 1 || parMois.get(l.periode) > 1) return { non: an1 ? 'plusieurs factures pour l\'année : à trancher' : 'plusieurs factures ou document en double pour ce mois : à trancher' };
    if (!dateOk(l.date) || l.date < debut) return { non: 'date de la facture illisible ou avant le mois facturé' };
    if (l.date > fin) return { non: 'facture non parvenue à la clôture (408) : hors de ce lot' };
    if (!ds.length || !ds[0].sha) return { non: 'document de la facture absent du jeu : double compte non exclu' };
    if (!memeBien(l.bien, idBien)) return { non: 'bien de la facture différent de celui de la conciergerie' };
    const siennes = e.pieces.filter((/** @type {any} */ p) => p && estDuDoc(p, ds)), porte = (/** @type {Set<string>} */ s) => siennes.some((/** @type {any} */ p) => s.has(String(p.cle))) || [...s].some((k) => ds.some((/** @type {any} */ d) => d.id === fichierDe(k)));
    if (porte(au401)) return { non: DEJA };
    if (porte(reliees)) return { non: 'pièce reliée à une ligne de banque : charge déjà écrite ailleurs' };
    if (sansMontant || autres.includes(ttc) || bq.ailleurs.some((/** @type {any} */ u) => u.montant === -ttc)) return { non: 'pièce ou paiement de la conciergerie du même montant ailleurs : double compte non exclu' };
    if (!siennes.length) return { reserves: [NON_LU, !quotes ? 'biens à quote-part non fournis' : biens.some((/** @type {any} */ b) => b && memeBien(b.id, idBien) && [b.id, b.nom, b.nomCourt].some((n) => n && quotes.has(net(n)))) ? 'part privée à retirer au 31/12' : ''], lue: false };
    if (new Set(siennes.map((/** @type {any} */ p) => fichierDe(p.cle))).size !== siennes.length) return { non: 'plusieurs pièces notées pour le document : à trancher' };
    if (new Set(siennes.map(notes)).size > 1) return { non: 'copies du même document notées différemment : à trancher' };
    // lot soldes-tiers-1 : bien non imprimé, prouvé par le total perçu de cette facture ; une copie de la pièce est jugée en entier avec ce bien
    const deduit = !siennes[0].bien && bienProuve(l, ds), p = deduit ? { ...siennes[0], bien: idBien } : siennes[0];
    const j = compteDette(p.cle, ttc, deduit ? contexte(e.pieces.map((/** @type {any} */ q) => (q === siennes[0] ? p : q))) : ctx);
    if (j.raison !== undefined) return { non: j.raison };
    if (j.compte !== honoraires) return { non: 'compte jugé sur la pièce autre que les honoraires' };
    if (!memeBien(p.bien, idBien)) return { non: 'bien de la pièce différent de celui de la facture' };
    if (dateOk(p.periode_du) && dateOk(p.periode_au) && (p.periode_du > dernier || p.periode_au < debut)) return { non: 'période de la pièce hors du mois lu dans le nom du fichier' };
    return { reserves: [.../** @type {string[]} */ (j.reserves), p.date !== l.date ? 'date de la pièce différente de celle de la facture' : '', deduit ? BIEN_DEDUIT : ''], lue: true };
  };

  const payables = v.lignes.filter((/** @type {any} */ l) => dateOk(l.date) && entier(l.montants.ttc) && l.montants.ttc > 0).map((/** @type {any} */ l) => ({ doc: l.doc, date: l.date, ttc: l.montants.ttc }));
  const paye = rapprocher(payables, bq.paiements.filter((/** @type {any} */ u) => !douteux.has(String(u.id))), source.banque.apresJours), /** @type {Set<any>} */ regles = new Set();
  // détail imprimé de chaque facture (lot A26j-5) : lu dans le texte gardé, jamais dans le PDF
  const lus = new Map(v.docs.map((/** @type {any} */ d) => [d.doc, lireLignes(source.faits.lecteur, (e.textes || {})[String(empreinteDe(d.doc))])])), titres = new Set([...lus.values()].map((x) => x.titre).filter((x) => x !== null)), levees = leveesPar(e.comptesPieces);
  for (const l of v.lignes) {
    const ttc = entier(l.montants.ttc) ? l.montants.ttc : null, r = juger(l);
    f.lignes += 1; f.ttc += ttc || 0;
    if (r.non !== undefined) {
      f.ecartees += 1; f.ttc_ecarte += ttc || 0; if (r.non === DEJA) f.deja_au_401 += 1; else incomplet('factures listées, non écrites : voir la liste');
      ecartees.push({ famille: id, source: String(l.doc || '?'), periode: l.periode ?? null, montant: ttc, raison: r.non, ...(r.non === DEJA ? {} : { causes: causesDe([r.non], l.doc) }) }); continue;
    }
    const u = paye.get(l.doc), reserves = an1 ? [RETENUE, FLUX, COMMISSIONS, ANNEE, ...r.reserves] : v.config && v.config.papier ? [PAIEMENT, ...r.reserves] : [PAIEMENT, 'mois lu dans le nom du fichier', ...r.reserves]; // lot papiers-factures-2026-1 : dès 2026 le mois est imprimé
    // facture annuelle : la conciergerie se paie sur les loyers ; jamais « 401 à établir », jamais un paiement attendu
    if (an1) incomplet(RETENUE); else if (u) regles.add(u); else { reserves.push('paiement non trouvé ou non unique en banque : dette fournisseur (401) à établir'); f.factures_sans_paiement.push({ source: l.doc, periode: l.periode, montant: ttc }); incomplet('factures écrites sans paiement rapproché dans l\'exercice'); }
    if (!r.lue) incomplet('contenu d\'une facture non lu : aucune pièce notée');
    const p = an1 ? null : preuveFacture({ facture: l, paiement: u, lu: lus.get(l.doc) || null, titres, emission: emissionDe(source.faits.lecteur), banque: e.banque, classement: e.classement, delai: e.comptesPieces.delai_remboursement_jours, recus: bq.recus.length, ouvertures: e.ouvertures, autresBiens, reserves: r.reserves.filter((x) => x && !levees.includes(x)) });
    const ref = documentEntier('facture', v.docs, l.doc), raisons = [...(p ? p.raisons : reserves.filter(Boolean)), ...(ref ? [] : [DOCUMENT_INCONNU])], raison = raisons.join(' ; ') || (p ? null : '');
    // paiement trouvé, détail non lu : ce n'est pas le paiement qui manque
    const causes = causesDe(raisons.map((y) => (u && y === PAIEMENT ? DETAIL_NON_LU : y)), l.doc), x = { statut: raison ? 'a-prouver' : 'reliee', raison, ...(raison ? { causes } : {}) }, charge = (/** @type {number} */ m, /** @type {any} */ y) => ({ compte: honoraires, debit: m, credit: 0, ...y });
    // facture sûre : services reliés, toute autre ligne à prouver pour son montant ; le paiement couvre le tout
    const charges = !p || raison || !p.autres ? [charge(ttc || 0, x)] : [...(p.services ? [charge(p.services, x)] : []), charge(p.autres, { statut: 'a-prouver', raison: ACHAT, causes: causesDe([ACHAT], l.doc) })];
    od.push({ journal: PG.code, journalLib: PG.lib, date: an1 ? fin : finDeMois(l.periode), piece: an1 && ref ? `Facture annuelle de la conciergerie, année ${l.periode}, ${nomDuBien(biens, idBien)}` : pieceDite(ref, 'Facture de la conciergerie', l.periode, nomDuBien(biens, idBien)), ...(ref ? dateLue(l.date) : {}), piece_ref: ref, source: `conciergerie|${an}|${l.doc}`, lib: `Facture de la conciergerie ${l.periode}`, statut: charges.every((c) => c.statut === 'reliee') ? 'reliee' : 'a-prouver',
      lignes: [...charges, { compte: e.comptes[id], debit: 0, credit: ttc, ...x }] });
    // lot A77lc : facture sûre et la ligne de banque qui la règle, pour le lettrage (lettrage-lmnp.js) ; jamais une facture encore à prouver
    if (u && !raison) f.reglees.push({ source: String(l.doc), ligne: String(u.id), date: u.date });
    f.ecrites += 1; f.ttc_ecrit += ttc || 0;
  }

  f.paiements = bq.paiements.length; f.autres_mouvements = bq.recus.length + bq.ailleurs.length;
  f.paiements_sans_facture = bq.paiements.filter((/** @type {any} */ u) => !regles.has(u)).map((/** @type {any} */ u) => ({ ligne: String(u.id), date: u.date, montant: -u.montant }));
  if (f.paiements_sans_facture.length) f.causes.push('facture de l\'exercice précédent payée dans l\'exercice, ou paiement sans facture écrite');
  if (ecartees.some((x) => x.raison !== DEJA)) f.causes.push('facture listée, non écrite');
  if (f.factures_sans_paiement.length) f.causes.push('facture écrite, non payée au 31/12 ou paiement non reconnu');
  // reste attendu : prouve seulement qu'aucune écriture ne manque ni n'est en double ; les listes disent de quoi il est fait
  const ouvert = (/** @type {RegExp} */ r) => e.ouvertures.some((/** @type {any} */ o) => o && r.test(String(o.compte)) && (o.debit || 0) !== (o.credit || 0));
  if (!Array.isArray(e.ouvertures)) { incomplet('à-nouveaux absents : une charge déjà comptée l\'an dernier est possible'); f.causes.push('ouverture du compte non lue : reste attendu non calculé'); }
  else {
    if (ouvert(/^(401|408|467)/)) incomplet('dette ou créance ouverte dans les à-nouveaux : une charge déjà comptée l\'an dernier est possible');
    if (ouvert(new RegExp(`^${e.comptes[id]}$`))) f.causes.push('ouverture à reprendre des à-nouveaux : reste attendu non calculé');
    // facture annuelle : le reste vient de flux non prouvés (loyers encaissés, net reversé), jamais un reste « juste »
    else if (an1) { f.annuelle = true; f.causes.push('loyers encaissés et net reversé non prouvés : reste attendu non calculé'); }
    else f.attendu = somme(f.paiements_sans_facture, (x) => x.montant) - somme(f.factures_sans_paiement, (x) => x.montant);
  }
  if (bq.recus.length) incomplet(`somme reçue de la conciergerie : loyers reversés ou remboursement, à trancher : ${bq.recus.length}`);
  if (bq.ailleurs.length) incomplet(`débits de la conciergerie hors de son compte : ${bq.ailleurs.length}`);
  if (v.a_prouver.length) incomplet(`lignes ou complétude à prouver dans le jeu : ${v.a_prouver.length}`);
  return { f, od, ecartees };
}

/**
 * Écritures des factures mensuelles de conciergerie ; jamais une exception ({ od: [], erreur }).
 * @param {{ an: number, comptes: Record<string, string>, comptesPieces: any, biensConnus: any[] | null, biensQuotePart: string[] | null, jeux: Record<string, { cle: string, valeur: any } | null>, od: any[] | null,
 *   classement: any[], banque: any[], pieces: any[] | null, piecesReliees: string[] | null, ouvertures: any[] | null, textes?: Record<string, any> | null, dettesAvant?: any, biensPercu?: any[] | null }} e
 *   comptes, comptesPieces : config/journal-entites.json › lmnp ; od : écritures de fin d'année gardées (null = liasse périmée ou absente) ; pieces : pièces des documents du jeu, au nom de la conciergerie, reliées ou en dette, avec
 *   leur empreinte ; piecesReliees : clés reliées par le classement ou un verdict tranché (null = non lues), jamais base-liens ;
 *   biensPercu : biens prouvés par le total perçu d'une facture annuelle (journal-autre-profil.js › biensDuPercu)
 *   textes : texte gardé de chaque facture, par empreinte du PDF (null ou absent = détail non lu)
 * @returns {{ version: string, od: any[], familles: any[], ecartees: any[], erreur?: string }}
 */
export function ecrituresConciergerie(e) {
  try {
    const r = SOURCES.map((/** @type {any} */ s) => famille(s, e));
    return { version: VERSION_CONCIERGERIE, od: r.flatMap((/** @type {any} */ x) => x.od).sort((/** @type {any} */ a, /** @type {any} */ b) => parTexte(a.source, b.source)), familles: r.map((/** @type {any} */ x) => x.f), ecartees: r.flatMap((/** @type {any} */ x) => x.ecartees) };
  } catch (x) { return { version: VERSION_CONCIERGERIE, od: [], familles: [], ecartees: [], erreur: String((x && /** @type {any} */ (x).message) || x) }; }
}

/** pièces utiles à la conciergerie : celles des documents de ses jeux (identifiant ou empreinte) et celles à son nom
 * @param {any[]} pieces @param {({ valeur: any } | null)[]} jeux @returns {any[]} */
export function piecesConciergerie(pieces, jeux) {
  const docs = jeux.flatMap((j) => (j && j.valeur && Array.isArray(j.valeur.docs) ? j.valeur.docs : [])).filter(objet), ids = new Set(docs.map((d) => String(d.id))), shas = new Set(docs.map((d) => empreinteDe(d.doc)).filter(Boolean)), motifs = SOURCES.map(motifSource);
  return pieces.filter((p) => p && (ids.has(fichierDe(p.cle)) || shas.has(p.empreinte_fichier) || motifs.some((m) => m.test(`${p.vendeur || ''} ${p.nom || ''}`))));
}

/** empreintes des PDF des jeux de la conciergerie, triées : leur texte gardé est lu par le branchement @param {({ valeur: any } | null)[]} jeux @returns {string[]} */
export function empreintesConciergerie(jeux) {
  return [...new Set(jeux.flatMap((j) => (j && j.valeur && Array.isArray(j.valeur.docs) ? j.valeur.docs : [])).filter(objet).map((d) => String(empreinteDe(d.doc) || '')).filter(Boolean))].sort();
}
