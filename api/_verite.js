// Règle de vérité (V1, V2 du cahier des charges compta ; DC17 du 06/12/2026). Fonctions pures, sans réseau.
// V1 : toute information affichée est un ENREGISTREMENT : valeur, source, date, méthode. Sans ces 4 champs l'écriture est
//      refusée. Une source est une preuve qu'on peut relire : une ligne de relevé, une pièce avec son empreinte SHA-256, ou une
//      lecture de site datée. Une note libre (texte seul : « avis 2025 », « noté par Claude ») n'est jamais une preuve : elle
//      peut être gardée (pour ne rien redemander) mais elle ne fait passer aucune case en vert : elle reste « non vérifié ».
// V2 : les statuts sont posés UNIQUEMENT par le code de contrôle fixe ci-dessous (statutDeControle), jamais par Claude ni à la
//      main : un champ « statut » ou « vérifié » dans une saisie est refusé (refuserStatutSaisi). Seul « vérifié » est vert.
//      Source en panne, lecture vide ou échouée = « contrôle impossible » : ni vert ni rouge, alerte au-delà de 7 jours.
//      « aucun document attendu » exige une liste vide LUE et DATÉE.
// Branchée aux points d'écriture existants : api/_sites.js (saisie et passage du robot des sites), api/_gestion.js
// (noter_chiffre → qg_etat « chiffres_connus », et le passage au vert d'une case par un chiffre connu).
// Banque (V3, api/_banque_juge.js) : « justifié » sans papier ni décision = « à justifier », banque attendue vide = « contrôle
// impossible » : mêmes règles, gardées là-bas (pas doublées ici). Secrets écrits : api/_secret.js.

export const STATUTS = /** @type {const} */ (['vérifié', 'à revérifier', 'non vérifiable', 'contrôle impossible', 'non vérifié', 'compte clos', 'aucun document attendu']);
export const STATUT_DEFAUT = 'non vérifié';
export const JOURS_ALERTE = 7; // « contrôle impossible » depuis plus de 7 jours = alerte

/** Seul « vérifié » est vert. @param {string} statut */
export const estVert = (statut) => statut === 'vérifié';
/** Couleur d'un statut : vert (vérifié), rouge (écart vu : à revérifier), gris pour tout le reste (jamais vert ni rouge). */
export const couleur = (/** @type {string} */ statut) => (statut === 'vérifié' ? 'vert' : statut === 'à revérifier' ? 'rouge' : 'gris');

const DATE = /^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:\d{2})?)?$/;
const dateValide = (d) => typeof d === 'string' && DATE.test(d) && !Number.isNaN(Date.parse(d.slice(0, 10) + 'T12:00:00Z'));
const plein = (v) => v != null && String(v).trim() !== '';

/**
 * Contrôle d'une source (V1). Renvoie null si c'est une preuve, sinon la raison du refus.
 *  - { type: 'releve', releve, ligne } : une ligne d'un relevé nommé ;
 *  - { type: 'piece', empreinte } : une pièce avec son empreinte SHA-256 (64 caractères hexadécimaux) ;
 *  - { type: 'site', site, lu_le } : une lecture de site datée.
 * Tout le reste (texte libre, objet sans type) est une note libre : refusée comme preuve.
 * @param {any} s
 */
export function raisonSource(s) {
  if (!plein(s)) return 'écriture sans source refusée (V1)';
  if (typeof s !== 'object' || Array.isArray(s)) return 'une note libre n’est pas une preuve (V1) : source = ligne de relevé, pièce avec empreinte ou lecture de site datée';
  if (s.type === 'releve') return plein(s.releve) && plein(s.ligne) ? null : 'ligne de relevé incomplète : il faut le relevé et la ligne';
  if (s.type === 'piece') return /^[0-9a-f]{64}$/i.test(String(s.empreinte || '')) ? null : 'pièce sans empreinte SHA-256 : pas une preuve';
  if (s.type === 'site') return plein(s.site) && dateValide(s.lu_le) ? null : 'lecture de site sans site ou sans date';
  return `type de source « ${String(s.type || '').slice(0, 30)} » inconnu (releve, piece ou site)`;
}

/**
 * Refuse toute saisie qui pose elle-même un statut (V2) : un « vérifié » posé à la main est refusé.
 * @param {any} entree @returns {string | null} la raison du refus, ou null
 */
export function refuserStatutSaisi(entree) {
  if (!entree || typeof entree !== 'object') return null;
  for (const k of Object.keys(entree)) if (/statut|verifi|vérifi|clos/i.test(k)) return 'le statut est posé par l’outil seulement (code de contrôle fixe, V2), jamais à la main';
  return null;
}

/**
 * Contrôle d'un enregistrement (V1) : valeur, source (preuve), date, méthode ; aucun statut saisi (V2).
 * @param {any} e @returns {{ erreur: string } | { enregistrement: { valeur: any, source: any, date: string, methode: string } }}
 */
export function controlerEnregistrement(e) {
  if (!e || typeof e !== 'object' || Array.isArray(e)) return { erreur: 'enregistrement illisible' };
  const statut = refuserStatutSaisi(e);
  if (statut) return { erreur: statut };
  const manquent = ['valeur', 'source', 'date', 'methode'].filter((k) => !plein(e[k]));
  if (manquent.length) return { erreur: `écriture refusée (V1) : il manque ${manquent.join(', ')}` };
  const src = raisonSource(e.source);
  if (src) return { erreur: src };
  if (!dateValide(e.date)) return { erreur: 'date illisible (AAAA-MM-JJ)' };
  return { enregistrement: { valeur: e.valeur, source: e.source, date: e.date, methode: String(e.methode).trim().slice(0, 120) } };
}

/** Vrai si l'enregistrement est complet et prouvé (la seule chose qui peut faire passer une case en vert). @param {any} e */
export const estPreuve = (e) => 'enregistrement' in controlerEnregistrement(e);

const norm = (v) => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

/**
 * LE code de contrôle fixe (V2) : le seul endroit qui pose un statut.
 * @param {null | { ok?: boolean, erreur?: string, valeur?: any, liste?: any[], lu_le?: string }} lecture résultat de la lecture de la source
 * @param {{ attendu?: any, clos?: boolean, verifiable?: boolean, listeAttendue?: boolean }} [o]
 *   attendu : valeur de la fiche à comparer ; clos : compte fermé ; verifiable = faux : aucune source lisible n'existe ;
 *   listeAttendue : on contrôle une liste de documents (vide, lue et datée = « aucun document attendu »).
 * @returns {typeof STATUTS[number]}
 */
export function statutDeControle(lecture, { attendu, clos = false, verifiable = true, listeAttendue = false } = {}) {
  if (clos) return 'compte clos';
  if (!verifiable) return 'non vérifiable';
  if (!lecture) return STATUT_DEFAUT;
  if (lecture.erreur || lecture.ok === false) return 'contrôle impossible'; // source en panne : ni vert ni rouge
  if (listeAttendue) {
    if (!Array.isArray(lecture.liste) || !dateValide(lecture.lu_le)) return 'contrôle impossible';
    return lecture.liste.length ? STATUT_DEFAUT : 'aucun document attendu';
  }
  if (!plein(lecture.valeur)) return 'contrôle impossible'; // lecture vide
  if (!plein(attendu)) return STATUT_DEFAUT; // rien sur la fiche à comparer
  return norm(lecture.valeur) === norm(attendu) ? 'vérifié' : 'à revérifier';
}

/** Alerte quand le contrôle est impossible depuis plus de 7 jours (dates AAAA-MM-JJ ou ISO). */
export function alerteControleImpossible(depuis, auj) {
  if (!dateValide(depuis) || !dateValide(auj)) return false;
  const j = (Date.parse(String(auj).slice(0, 10) + 'T12:00:00Z') - Date.parse(String(depuis).slice(0, 10) + 'T12:00:00Z')) / 864e5;
  return j > JOURS_ALERTE;
}

// ---------- Pièces lues : empreinte et montants (V1, relectures du 06/12) ----------
// lire_piece_jointe rend l'empreinte SHA-256 d'une pièce SEULEMENT quand la lecture a réussi ; le serveur garde, une clé par
// pièce dans qg_etat (« piece_lue:<sha256> » : { noms, le, texte, montants }) : les noms sous lesquels elle a été lue, si elle a
// un vrai texte (PDF à texte ou XML ; un scan lu par OCR n'en a pas) et les montants trouvés dans ce texte (en centimes).
// noter_chiffre n'accepte qu'une empreinte connue, lue sous le nom donné en source, et ne dit « prouvé » que si le montant noté
// figure parmi les montants de la pièce : taper deux fois le même nombre ne suffit plus. Scan sans texte : jamais prouvé.
export const PREFIXE_PIECE = 'piece_lue:';
export const clePiece = (/** @type {string} */ sha) => PREFIXE_PIECE + String(sha).toLowerCase();
const SHA = /^[0-9a-f]{64}$/;
/** Nom de base d'une pièce, sans dossier ni extension, sans accents, casse ni ponctuation. @param {any} s */
export const nomDePiece = (s) => String(String(s ?? '').split(/[\\/]/).pop()).replace(/\.[a-z0-9]{1,5}$/i, '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');

// Montant écrit « 2 604 », « 2604,00 », « 2.604 », « 2 604,5 », « 26749 » → centimes (valeur absolue).
const RE_MONTANT = /(?<![\d,.])(\d{1,3}(?:[   .]\d{3})+|\d+)(?:[,.](\d{1,2}))?(?!\d)/g;
/** Montants (centimes, sans signe, sans doublon) trouvés dans un texte. @param {any} texte @returns {number[]} */
export function montantsDuTexte(texte) {
  const s = new Set();
  for (const m of String(texte ?? '').matchAll(RE_MONTANT)) {
    const entier = Number(m[1].replace(/[   .]/g, ''));
    const cents = m[2] ? Number(m[2].padEnd(2, '0')) : 0;
    if (Number.isFinite(entier) && entier < 1e10) s.add(entier * 100 + cents);
  }
  return [...s].sort((a, b) => a - b);
}
/** Montant noté → centimes sans signe. @param {any} montant */
export const centimes = (montant) => Math.round(Math.abs(Number(montant)) * 100);

/** Pièces lues avec succès dans une réponse de lire_piece_jointe : [{ nom, empreinte, texte, montants }] (jamais un échec). @param {any} r */
export function empreintesDe(r) {
  if (!r || typeof r !== 'object') return [];
  const l = [r, ...(Array.isArray(r.lus) ? r.lus : [])];
  return l.filter((x) => x && !x.erreur && SHA.test(String(x.empreinte || '')) && plein(x.nom))
    .map((x) => ({ nom: String(x.nom).slice(0, 200), empreinte: x.empreinte, texte: x._texte === true, montants: x._texte === true && Array.isArray(x._montants) ? x._montants : [] }));
}
/** Réponse montrée à Claude : sans les champs internes (_texte, _montants). @param {any} r */
export function sansInterne(r) {
  if (!r || typeof r !== 'object') return r;
  const net = (x) => { if (!x || typeof x !== 'object') return x; const { _texte, _montants, ...reste } = x; return reste; };
  const sortie = net(r);
  return Array.isArray(sortie.lus) ? { ...sortie, lus: sortie.lus.map(net) } : sortie;
}

/** Fiche d'une pièce mise à jour (pure) : noms ajoutés (20 au plus), texte et montants de la dernière lecture. */
export function fusionPiece(avant, lue, le) {
  const a = avant && typeof avant === 'object' && !Array.isArray(avant) ? avant : {};
  const noms = [...new Set([...(Array.isArray(a.noms) ? a.noms : []), lue.nom])].slice(-20);
  return { noms, le, texte: lue.texte, montants: lue.montants };
}

/** Raison du refus d'une empreinte pour une source nommée, ou null si la pièce est connue sous ce nom. @param {any} fiche lue sous clePiece(empreinte) */
export function raisonEmpreinte(fiche, empreinte, source) {
  if (!SHA.test(String(empreinte || '').trim().toLowerCase())) return 'empreinte illisible (64 caractères hexadécimaux)';
  if (!fiche || !Array.isArray(fiche.noms) || !fiche.noms.length) return 'empreinte inconnue : elle doit venir d’une lecture réussie par lire_piece_jointe';
  const n = nomDePiece(source);
  if (!n || !fiche.noms.some((x) => nomDePiece(x) === n)) return `cette empreinte est celle de « ${fiche.noms.join(' », « ')} », pas de « ${String(source).slice(0, 120)} » : source = nom de la pièce lue`;
  return null;
}
/** Le montant figure-t-il dans la pièce ? 'oui', 'non', ou 'sans texte' (scan : jamais prouvé). */
export function montantDansPiece(fiche, montant) {
  if (!fiche || fiche.texte !== true) return 'sans texte';
  return (fiche.montants || []).includes(centimes(montant)) ? 'oui' : 'non';
}

// File d'attente par nom : une écriture après l'autre dans ce serveur (pure, testable) ; utilisée aussi par api/_gestion.js.
const files = new Map();
/** @param {string} nom @param {() => Promise<any>} fn @returns {Promise<any>} */
export function enFile(nom, fn) {
  const p = (files.get(nom) || Promise.resolve()).then(fn, fn);
  files.set(nom, p.catch(() => {}));
  return p;
}

/**
 * Garde chaque pièce d'une réponse de lire_piece_jointe (lectures réussies seulement) : une clé par pièce, lue et écrite seule,
 * en file d'attente puis relue (3 essais) comme chiffres_connus. Ne lève jamais : un échec rend la raison.
 * @param {any} r @param {{ etatLire: Function, etatEcrire: Function }} depot
 */
export async function retenirEmpreintesLues(r, depot, le = new Date().toISOString()) {
  const lues = empreintesDe(r);
  /** @type {string[]} */
  const erreurs = [];
  let gardees = 0;
  await Promise.all(lues.map((x) => enFile(clePiece(x.empreinte), async () => {
    try {
      for (let essai = 0; essai < 3; essai++) {
        await depot.etatEcrire(clePiece(x.empreinte), fusionPiece(await depot.etatLire(clePiece(x.empreinte)), x, le));
        const relue = await depot.etatLire(clePiece(x.empreinte));
        if (relue && Array.isArray(relue.noms) && relue.noms.includes(x.nom)) { gardees++; return; }
      }
      erreurs.push(`${x.nom} : pas gardée (écritures en même temps)`);
    } catch (e) { erreurs.push(`${x.nom} : ${(e && /** @type {any} */ (e).message) || 'écriture impossible'}`); }
  })));
  return { gardees, ...(erreurs.length ? { erreur: erreurs.join(' ; ') } : {}) };
}

// ---------- Chiffres notés (noter_chiffre → qg_etat « chiffres_connus ») et chiffres de config/perso.json (V1, relectures) ----------
export const noteProuvee = (n) => !!n && n.relu === true && !!n.preuve && n.preuve.texte === true && n.preuve.montant_trouve === true
  && estPreuve({ valeur: n.montant, source: n.preuve, date: n.date, methode: n.methode });
/** Note d'un scan sans texte : décision « illisible, à faire voir à Franck » (n'est plus relancée). */
export const noteAFaireVoir = (n) => !!n && n.a_faire_voir === true;
// Chiffres de config/perso.json d'une année (revenus et montants de l'avis ; ni taux ni date) : à prouver comme les autres
export function chiffresDePerso(a) {
  if (!a || typeof a !== 'object') return [];
  const avis = a.avis && typeof a.avis === 'object' ? a.avis : {};
  return [...(Array.isArray(a.revenus) ? a.revenus : []).filter((x) => x && Number.isFinite(x.montant)).map((x) => ({ libelle: String(x.libelle), montant: x.montant })),
    ...Object.entries(avis).filter(([c, v]) => Number.isFinite(v) && c !== 'tmi').map(([c, v]) => ({ cle: `avis.${c}`, libelle: `avis.${c}`, montant: v }))];
}
export const traiteParNote = (notes, montant) => (notes || []).some((n) => n && n.montant === montant && (noteProuvee(n) || noteAFaireVoir(n)));
// 06/12 (V1, relectures) : à relire = toute note non prouvée (sauf scan décidé « à faire voir ») et, si perso est donné, tout
// chiffre de perso.json sans note prouvée du même montant.
/** @param {any} notes @param {any} [perso] config/perso.json (ses chiffres non prouvés sont listés aussi) */
export function chiffresARelire(notes, perso = null) {
  const out = [];
  for (const [k, l] of Object.entries(notes || {})) if (/^annee20\d\d$/.test(k) && Array.isArray(l)) {
    for (const x of l) if (x && !noteProuvee(x) && !noteAFaireVoir(x)) out.push({ an: Number(k.slice(5)), libelle: x.libelle, montant: x.montant, source: x.source || '' });
  }
  for (const [k, a] of Object.entries(perso || {})) if (/^annee20\d\d$/.test(k)) {
    const ns = Array.isArray((notes || {})[k]) ? notes[k] : [];
    for (const c of chiffresDePerso(a)) if (!traiteParNote(ns, c.montant)) out.push({ an: Number(k.slice(5)), libelle: c.libelle, montant: c.montant, source: 'config/perso.json' });
  }
  return out;
}
/** Notes de scans sans texte : décision proposée « illisible, à faire voir à Franck ». */
export const chiffresAFaireVoir = (notes) => Object.entries(notes || {}).filter(([k, l]) => /^annee20\d\d$/.test(k) && Array.isArray(l))
  .flatMap(([k, l]) => l.filter(noteAFaireVoir).map((x) => ({ an: Number(k.slice(5)), libelle: x.libelle, montant: x.montant, source: x.source || '', decision: 'illisible, à faire voir à Franck' })));
