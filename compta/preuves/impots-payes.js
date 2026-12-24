// Lot foncier-prouve-1 (étape 26, 24/12/2026) : taxe foncière de la case 244 prouvée au journal par son avis et son prélèvement.
// Le juge des avis (impots-taxes.js, rangé dans fin_lmnp.impots) a déjà dit : montant retrouvé dans le texte, égal au débit au centime, bien
// loué en entier. Ici, on relit le texte gardé de l'avis pour les réserves du journal : une seule adresse (donc un seul lot), total et somme à
// prélever égaux au montant, aucune majoration, dates de l'exercice. Taxe déductible l'année de sa mise en recouvrement (CGI art. 39, 1, 4° ;
// BOI-BIC-CHG-40-30), majoration jamais (CGI art. 39, 2). Un dégrèvement reçu ensuite est un produit de l'exercice où l'exploitant en est
// avisé : il ne change pas cette charge. Tout ce qui n'est pas reconnu laisse « à prouver » ; aucun montant ne bouge.
// Même redevable, aucune vente, preuves de l'exercice regardées et déclarées à la main : jugement des immeubles (immeubles-cedes.js), pour cet
// avis précis. Un seul local, loué ou proposé en meublé toute l'année : liste fermée par exercice et par bien, avec sa source lue
// (config/journal-entites.json › lmnp.taxes_foncieres) ; un bien ou un exercice absent n'est jamais prouvé ici.
// Limite : le nom du redevable n'est comparé qu'entre avis et syndic, pas à l'exploitant (rien de personnel dans le code) ; la déclaration le couvre. Fonctions pures, centimes. Cas : docs/lancements/LOT-foncier-prouve-1.json.
import { VERSION_IMMEUBLES } from './immeubles-cedes.js';
import { dateOk } from './ligne-fec.js';
import { VERSION_IMPOTS } from './impots-taxes.js';
import { pieceVerifiee } from './piece-verifiee.js';

const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const sansAccent = (/** @type {any} */ s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const net = (/** @type {any} */ s) => sansAccent(s).replace(/[^a-z0-9]+/g, '');
/** mots qui disent autre chose que la taxe de l'année, cherchés dans le texte réduit à ses lettres : ni accent, ni tiret visible ou non, ni saut de ligne ne les cache */
const ARRETS = /major(?:a|e)|penalite|amende|degrev|rappel|deretard|fraisde(?:poursuite|relance)|rectificati|gracieu|(?:role|imposition|cotisation)s?(?:particulier|(?:suppl|compl)ementaire)|(?:annee|exercice)s?(?:anterieur|precedent)|indivis|usufrui|nue?s?propri|demembre/;
/** un lot nommé : l'avis peut en couvrir plusieurs */
const LOTS = /\blots? ?(?:n ?[°o]s? ?)?\d/;
/** compte de l'État, ou tiers nommé comme lui : une dette ou une créance ouverte peut être ce que le débit solde */
const ETAT = /^44/, TIERS_ETAT = /impot|taxe|tresor|financespubliques|dgfip|fisc|foncier/;
/** raisons du juge des avis qui empêchent de savoir quelle taxe est corrigée ou payée deux fois */
const INEXPLIQUES = new Set(['credit-impot', 'degrevement', 'debit-sans-avis', 'numero-en-conflit', 'debit-partage', 'releves-incomplets']);

/** une adresse sûre : un numéro, puis des capitales, sans autre chiffre, ni « ET », ni tiret isolé, ni seconde voie ; toute autre écriture laisse à prouver */
const ADRESSE = /^\d+ ?(?:BIS|TER|QUATER|[A-Z])? \p{Lu}[\p{Lu}'’ -]*$/u;
const TYPES_VOIE = 'rue|r|avenue|av|boulevard|bd|allees?|all|place|pl|chemin|che|route|rte|quai|impasse|imp|cours|square|sq|passage|pas|sentier|villa|residence|res|hameau|lotissement|lot|cite|lieu[ -]?dit|ld';
const VOIE = new RegExp(`\\b\\d+ ?(?:bis|ter|quater|[a-z])?,? (?:${TYPES_VOIE})\\b|\\blieu[ -]?dit\\b`), VOIES = new RegExp(`\\b(?:${TYPES_VOIE})\\b`, 'g');
/** première phrase imprimée sous la grille : tout ce qui porte des lettres avant elle est une adresse */
const PHRASE = /^Pour assurer la compensation\b/, BAS = /^Références administratives\b/;
/** ligne d'avis la plus longue lue : au-delà, ce n'en est pas une */
const LIGNE_MAX = 300;
/** texte mêlé à une lecture d'image */
const MARQUE_OCR = /===\s*Lu par OCR/;
const MOIS = 'janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre';
/** tirets de toute sorte et espaces de toute sorte ramenés à un seul signe ; le tiret invisible disparaît */
const TIRETS = /[\u00ac\u2010-\u2015\u2212\ufe58\ufe63\uff0d]/g;
const DATES = new RegExp(`(?<!\\d)\\d{1,2} ?[/.-] ?\\d{1,2} ?[/.-] ?(\\d{4}|\\d{2})(?!\\d)|\\b(?:${MOIS}|annees?|exercices?|pour) (\\d{4}|\\d{2})(?!\\d)|\\b(?:foncieres?|impots?|cotisations?|de|du|et|en|a|au) ((?:19|20)\\d{2})(?!\\d| ?€)`, 'g');

/** une ligne : espaces de bord et insécables ôtées, tirets ramenés au même signe */
const ligne = (/** @type {string} */ l) => l.replace(/[\u00a0\u202f\u2009]/g, ' ').replace(/\u00ad/g, '-').replace(TIRETS, '-').trim();
const uneAdresse = (/** @type {string} */ l) => !/\s\s|\t| -|- /.test(l) && ADRESSE.test(l) && !/ ET /.test(l) && (sansAccent(l).match(VOIES) || []).length <= 1;

/** pourquoi le texte d'un avis ne suffit pas, ou null @param {any} t texte gardé @param {number} montant @param {number} an @param {string} commune @returns {string | null} */
export function refusAvis(t, montant, an, commune) {
  if (!objet(t) || typeof t.texte !== 'string' || t.complet !== true || t.tronque !== false || t.origine !== 'texte' || MARQUE_OCR.test(t.texte)) return 'texte de l\'avis absent, incomplet ou lu par OCR';
  const lignes = t.texte.split(/[\n\f]/).map(ligne).filter(Boolean), detail = lignes.flatMap((/** @type {string} */ l, /** @type {number} */ i) => (/\bPROPRIETAIRE\b/.test(l) ? [i] : []));
  if (detail.length !== 1) return 'page de détail de l\'avis absente ou en double';
  const premiere = lignes.slice(0, detail[0]), page = lignes.slice(detail[0] + 1), proprietaire = lignes[detail[0]].split('PROPRIETAIRE')[1];
  const fin = page.findIndex((/** @type {string} */ l) => PHRASE.test(l)), suite = page.slice(fin + 1), adresses = page.slice(0, Math.max(fin, 0)).filter((/** @type {string} */ l) => /\p{L}/u.test(l));
  if (fin < 0 || adresses.length !== 1 || !uneAdresse(adresses[0]) || /\d|\p{Ll}/u.test(proprietaire) || suite.some((/** @type {string} */ l) => (/\p{L}{3,}/u.test(l) && !/\p{Ll}/u.test(l)) || VOIE.test(sansAccent(l).replace(/\s+/g, ' '))) || LOTS.test(sansAccent(lignes.join(' ')).replace(/\s+/g, ' '))) return 'l\'avis n\'imprime pas une seule adresse : plusieurs lots possibles';
  // somme à prélever : une seule somme en euros et centimes sur la première page, précédée au plus de la commune taxée ; total du détail juste au-dessus des références
  const bas = page.flatMap((/** @type {string} */ l, /** @type {number} */ i) => (BAS.test(l) ? [i] : [])), total = bas.length === 1 && bas[0] > 0 ? page[bas[0] - 1] : '';
  const sommes = premiere.filter((/** @type {string} */ l) => /\d,\d{2} ?€$/.test(l)), m = (sommes[0] && sommes[0].length <= LIGNE_MAX ? sommes[0] : '').match(/(?:^| )(\d{1,3}(?: \d{3})*|\d+),(\d{2}) ?€$/), avant = m ? sommes[0].slice(0, m.index).trim() : '';
  if (!/^\d[\d ]*$/.test(total) || Number(total.replace(/ /g, '')) * 100 !== montant || sommes.length !== 1 || !m || Number(m[1].replace(/ /g, '') + m[2]) !== montant || !/^[\p{Lu}'’ -]*$/u.test(avant)) return 'total du détail ou somme à prélever absent, ou différent du montant';
  if (!net(commune) || net(avant) !== net(commune)) return 'commune du bien absente de l\'avis';
  const annees = [...sansAccent(lignes.join(' ')).replace(/\s+/g, ' ').matchAll(DATES)].map((d) => d[1] || d[2] || d[3]);
  if (!annees.length || annees.some((d) => d !== String(an) && d !== String(an).slice(2))) return 'date imprimée absente ou d\'un autre exercice';
  return ARRETS.test(sansAccent(lignes.join('')).replace(/[^a-z]/g, '')) ? 'majoration, dégrèvement, rappel ou indivision nommé sur l\'avis' : null;
}

/** clés des avis fonciers que le juge dit prouvés : leur texte est à lire @param {any} impots @returns {string[]} */
export const avisFonciers = (impots) => (objet(impots) && Array.isArray(impots.prouvees) ? impots.prouvees : []).filter((/** @type {any} */ x) => objet(x) && x.nature === 'fonciere' && x.piece).map((/** @type {any} */ x) => String(x.piece));

/** tous les avis d'impôt rangés pour l'année, tous domaines, réduits à ce qui montre un double @param {any[]} pieces @returns {any[]} */
export const avisRanges = (pieces) => pieces.filter((p) => objet(p) && p.type === 'avis-impot').map((p) => ({ cle: String(p.cle), empreinte: p.empreinte_fichier ?? null, numero: p.numero ?? null, montant: p.montant ?? null, date: p.date ?? null, bien: p.bien ?? null }))
  .sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1));

/**
 * @param {{ an: number, declares: any, taxes: any, pieces: any, ouvertures: any[], deja: Set<number>, unites: any[], biensConnus: any }} e
 *   declares : cfg.taxes_foncieres ; taxes : { impots, immeubles } de fin_lmnp (liasse à jour), avis (avisRanges), textes gardés par empreinte ; pieces : contextePieces ;
 *   deja : montants déjà en charge ou en dette
 * @returns {Map<string, string | null>} débit jugé → null (prouvé) ou la raison ; un débit absent n'est pas jugé ici
 */
export function impotsPayes({ an, declares, taxes, pieces, ouvertures, deja, unites, biensConnus }) {
  const { impots: t, immeubles, avis, textes } = objet(taxes) ? taxes : /** @type {any} */ ({});
  /** @type {Map<string, string | null>} */ const out = new Map();
  if (!objet(t) || t.version !== VERSION_IMPOTS || t.an !== an || !Array.isArray(t.prouvees) || !Array.isArray(t.a_prouver) || !Array.isArray(avis) || !pieces.parCle || !pieces.biens) return out;
  const fonciers = t.prouvees.filter((/** @type {any} */ x) => objet(x) && x.nature === 'fonciere' && Array.isArray(x.debits)), parId = new Map(unites.map((u) => [String(u.id), u]));
  const communes = new Map((Array.isArray(biensConnus) ? biensConnus : []).filter(objet).map((b) => [String(b.id), String(b.nomCourt || '')]));
  const juges = [...t.prouvees, ...t.a_prouver], inexplique = t.a_prouver.some((/** @type {any} */ x) => !objet(x) || INEXPLIQUES.has(x.raison));
  const etat = ouvertures.some((o) => o && (ETAT.test(String(o.compte)) || (/^(?:4|1688)/.test(String(o.compte)) && TIERS_ETAT.test(net([o.aux, o.auxLib, o.lib, o.compteLib].filter(Boolean).join(' '))))));
  const bien = (/** @type {any} */ n) => pieces.biens.get(net(n));
  const tenus = objet(immeubles) && immeubles.version === VERSION_IMMEUBLES && immeubles.an === an && Array.isArray(immeubles.immeubles) ? immeubles.immeubles.filter(objet) : [];
  for (const x of fonciers) for (const id of x.debits.map(String)) if (parId.has(id)) out.set(id, out.has(id) ? 'débit cité par deux avis' : juger(x, parId.get(id)));
  return out;

  /** bien déclaré à la main pour cet exercice, avec sa source et sa date de lecture @param {string} b */
  function declare(b) {
    const d = objet(declares) && objet(declares.par_exercice) && Object.hasOwn(declares.par_exercice, String(an)) ? declares.par_exercice[String(an)] : null, k = objet(d) ? Object.keys(d).filter((n) => bien(n) === b) : [];
    const x = k.length === 1 && objet(d[k[0]]) ? d[k[0]] : null, annees = x && typeof x.source === 'string' ? x.source.match(/(?<!\d)(?:19|20)\d{2}(?!\d)/g) || [] : [];
    // la source nomme l'exercice et lui seul ; lue une fois l'année finie : avant, « toute l'année » ne peut pas être su
    return annees.length > 0 && annees.every((/** @type {string} */ y) => y === String(an)) && dateOk(x.lu_le) && x.lu_le >= `${an}-12-31`;
  }

  /** un autre avis rangé peut être le même impôt ; seule la copie exacte, sans débit à elle, est sans effet : la charge vient du seul débit @param {any} x @param {any} p */
  function enDouble(x, p) {
    if (juges.some((y) => objet(y) && y !== x && y.piece && !['cfe', 'habitation'].includes(y.nature) && !!bien(y.bien) && bien(y.bien) === bien(p.bien))) return true; // jugé, même s'il n'est plus rangé
    return avis.filter(objet).some((/** @type {any} */ q) => {
      if (q.cle === String(x.piece)) return false;
      const siens = juges.filter((y) => objet(y) && String(y.piece) === q.cle), memeNumero = !!net(p.numero) && net(q.numero) === net(p.numero), memeBien = !!bien(q.bien) && bien(q.bien) === bien(p.bien);
      if (memeNumero && memeBien && q.montant === p.montant && q.date === p.date && !siens.length && (Array.isArray(t.doublons) ? t.doublons : []).some((/** @type {any} */ d) => objet(d) && String(d.piece) === q.cle)) return false;
      if (memeNumero || q.empreinte === p.empreinte_fichier || q.montant === p.montant) return true;
      return memeBien && !(siens.length === 1 && ['cfe', 'habitation'].includes(siens[0].nature)); // nature inconnue (avis sans débit, autre domaine) : peut être foncière
    });
  }

  /** @param {any} x avis prouvé par le juge @param {any} u ligne de banque entière @returns {string | null} */
  function juger(x, u) {
    if (x.part) return 'avis de plusieurs lots : la part non louée n\'est pas encore sortie du journal';
    if (x.debits.length !== 1) return 'avis payé en plusieurs débits';
    if (x.preuve !== 'texte') return 'montant de l\'avis pas lu dans son texte';
    if (!(String(u.date) >= String(x.date))) return 'débit antérieur à l\'avis';
    if (x.avis !== -u.montant || x.montant !== x.avis) return 'montant de l\'avis différent du débit';
    const ps = pieces.parCle.get(String(x.piece)) || [], p = ps[0], siennes = (Array.isArray(u.pieces) ? u.pieces : []).map(String);
    if (ps.length !== 1 || siennes.length !== 1 || siennes[0] !== String(x.piece) || p.domaine !== 'lmnp' || p.montant !== x.avis || !pieceVerifiee(p) || p.date !== x.date || !p.empreinte_fichier) return 'pièce ou lien changé depuis le calcul de la liasse';
    const b = bien(x.bien);
    if (!b || bien(p.bien) !== b) return 'avis d\'un autre bien';
    // seule réserve admise : pas de copropriété, sans effet sur la taxe
    const m = tenus.filter((/** @type {any} */ y) => bien(y.bien) === b), lus = m.length === 1 && objet(m[0].preuves) ? m[0].preuves.avis : null;
    if (!Array.isArray(lus) || lus.length !== 1 || lus[0] !== p.empreinte_fichier || !Array.isArray(m[0].raisons) || m[0].raisons.some((/** @type {any} */ r) => r !== 'sans-copropriete')) return 'immeuble pas établi comme gardé toute l\'année par le même redevable';
    if (!declare(b)) return 'avis pas déclaré comme limité au seul local loué en meublé toute l\'année';
    if (enDouble(x, p)) return 'deux avis pour le même bien ou le même papier : double possible';
    if (inexplique) return 'crédit, dégrèvement ou débit d\'impôt inexpliqué dans l\'exercice';
    if (etat) return 'dette ou créance ouverte envers l\'État';
    if (deja.has(x.avis)) return 'même montant déjà en charge ou en dette dans une autre écriture';
    return refusAvis(objet(textes) ? textes[p.empreinte_fichier] : null, x.avis, an, communes.get(b) || '');
  }
}
