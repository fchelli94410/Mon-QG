// Lot 26 (étape 5 de la feuille de route, pièces payées par un gérant ; demande du coordinateur du 21/12/2026). Fonction pure,
// sans IA, sans réseau. Une pièce LMNP sans paiement relié en banque est « payée par le gérant » quand le compte rendu du
// gérant (faits « gerant », api/_compta_faits_gerants.js › lignesGerant, source COMPLÈTE seulement) porte la dépense :
//  - lignes prises : contrôlées par le solde imprimé (controlee), section « depense », colonne débit, du bien de la pièce (bien
//    lu sur la pièce, sinon bien du dossier où elle est rangée : jamais deviné), datées (date, sinon 1er jour du mois du compte
//    rendu) de fenetre[0] à fenetre[1] jours autour de la date de la pièce ;
//  - pièce de dépense (facture, ticket, appel de fonds, avis d'impôt) au montant vérifié sur son texte, ou retrouvé avec sa date
//    dans le texte OCR (règle suffixée « +ocr », comme joindre) ;
//  - vendeur : au moins un mot distinctif du vendeur imprimé (4 lettres au moins, ni mot ni nom de métier, ni nom de bien) dans le
//    libellé de la ligne, en mot entier ;
//  - une ligne au montant exact, seule dans les deux sens (aucune autre pièce ne la prend pour candidate) ; sinon toutes les
//    lignes candidates du vendeur pour cette pièce, si leur somme = montant (acompte + solde), aucune candidate d'une autre pièce ;
//  - jamais le montant seul, jamais une ligne pour deux pièces.
// Le lien garde la clé de chaque fait (compte rendu, position) : la preuve se relit sans rouvrir le PDF.
// Lot 27 :
//  - alias sourcé du vendeur (config/classement.json › libellesVendeurs, source écrite obligatoire) : expression entière du libellé ;
//  - unicité de la règle « ligne » : aucune autre pièce candidate AU MÊME MONTANT (une ligne candidate d'autres montants reste sûre) ;
//  - pièces d'un même fichier, même vendeur, payées ensemble : une seule ligne candidate à leur somme, pour ce seul fichier
//    (règle « gerant-1:fichier ») ;
//  - appel de fonds commun à plusieurs lots : part du lot géré IMPRIMÉE sur l'appel (« Total de charges - … (Lot n) : x € », jamais
//    un pourcentage calculé) et mois de l'appel imprimé (« APPEL DE FONDS DU jj/mm/aaaa ») = mois écrit sur la ligne du gérant
//    (« Appel de fonds Fev 25 »), même bien, ligne du gérant qui déclare le lot, une seule ligne et une seule pièce (règle
//    « gerant-1:lot ») ; le lien garde la part payée et le reste (jamais « payée en entier »).
// Lot 35 (action 13 de la feuille de route) :
//  - mois écrit sur la ligne du gérant aussi en « Appel de Fonds Juin 2025 » et « Appel de Fonds 01/07/2025 » ; un trimestre n'est pas un mois ;
//  - part du lot aussi dans la présentation « tableau par lot … Total du lot x € » + « Appel de fonds du 01 <mois> aaaa » ;
//  - règle « gerant-1:periode » : même période imprimée sur la pièce et sur la ligne du gérant, même montant, une ligne et une pièce.
import { motsDuVendeur, net, TYPES_DEPENSE, libellesVendeurs, MOTS_VIDES } from './joindre.js';
import { MOTS_METIER } from './ecarts.js';
import { pieceVerifiee, pieceLueOcr } from './piece-verifiee.js';

export const VERSION_GERANTS = 'gerants-4';
// relecture du lot 26 : noms de métier, jamais seuls la preuve d'un vendeur (en plus des mots de métier du lot 23)
export const METIERS = new Set(['peinture', 'peintre', 'plomberie', 'plombier', 'electricite', 'electricien', 'menage', 'nettoyage', 'chauffage', 'chauffagiste',
  'serrurerie', 'serrurier', 'entretien', 'depannage', 'cuisine', 'cuisines', 'menuiserie', 'menuisier', 'carrelage', 'carreleur', 'maconnerie', 'macon',
  'vitrerie', 'vitrier', 'jardinage', 'jardin', 'demenagement', 'literie', 'ameublement', 'meuble', 'meubles', 'electromenager', 'service', 'services',
  'multiservices', 'facture', 'achat', 'fourniture', 'fournitures', 'materiel', 'equipement', 'renovations', 'sarl', 'france', 'store', 'magasin', 'boutique']);
/** mot distinctif d'un vendeur : 4 lettres au moins, ni mot de métier, ni nom de bien @param {string} m @param {Set<string>} biens */
export const motDistinctif = (m, biens) => m.length >= 4 && !MOTS_METIER.has(m) && !METIERS.has(m) && !biens.has(m);
const cle = (/** @type {any} */ x) => net(x).replace(/ /g, '');
const jours = (/** @type {string} */ a, /** @type {string} */ b) => (Date.parse(a) - Date.parse(b)) / 864e5;
const dateDe = (/** @type {any} */ l) => (/^\d{4}-\d\d-\d\d$/.test(String(l.date || '')) ? l.date : /^\d{4}-\d\d$/.test(String(l.periode || '')) ? `${l.periode}-01` : null);

const MOIS = [['janvier', 1], ['fevrier', 2], ['avril', 4], ['juillet', 7], ['septembre', 9], ['octobre', 10], ['novembre', 11], ['decembre', 12], ['janv', 1], ['jan', 1], ['fevr', 2], ['fev', 2], ['mars', 3], ['mar', 3], ['avr', 4], ['mai', 5], ['juin', 6], ['juill', 7], ['juil', 7],
  ['aout', 8], ['sept', 9], ['sep', 9], ['oct', 10], ['nov', 11], ['dec', 12]];
/**
 * mois écrit sur une ligne de gérant → « aaaa-mm » ; illisible → null. Formes lues (lot 27, puis lot 35) : « Appel de fonds Fev 25 »,
 * « Appel de Fonds Juin 2025 », « Appel de Fonds 01/07/2025 » (1er du mois seulement). Un trimestre (« 2ème Trim 25 ») n'est pas un
 * mois : null (jamais deviné). @param {any} libelle
 */
export function moisDuLibelle(libelle) {
  const t = net(libelle);
  // relecture lot 35 : une période (« 01/09/2025 au 30/11/2025 ») n'est pas un mois ; deux mois sur la ligne : illisible
  const d = /\bappel de fonds (?:du )?01 (\d\d) (20\d\d)\b(?! au\b)/.exec(t);
  // relecture 2 : après le mois lu, un autre mois écrit ou une autre date (jj/mm) rend la ligne illisible
  const autre = (/** @type {string} */ r) => MOIS.some(([n]) => new RegExp(`\\b${n}\\b`).test(r)) || /\b\d\d \d\d\b/.test(r);
  if (d) return Number(d[1]) >= 1 && Number(d[1]) <= 12 && !autre(t.slice(d.index + d[0].length)) ? `${d[2]}-${d[1]}` : null;
  const m = /\bappel de fonds ([a-z]+) (?:(20\d\d)|(\d\d))\b(?! au\b)/.exec(t);
  if (!m || autre(t.slice(m.index + m[0].length))) return null;
  const x = MOIS.find(([n]) => n === m[1]);
  return x ? `${m[2] || `20${m[3]}`}-${String(x[1]).padStart(2, '0')}` : null;
}
const MOIS_LONGS = new Map([['janvier', 1], ['fevrier', 2], ['mars', 3], ['avril', 4], ['mai', 5], ['juin', 6], ['juillet', 7], ['aout', 8], ['septembre', 9], ['octobre', 10], ['novembre', 11], ['decembre', 12]]);
// lot A23d : prépositions, déterminants, mots de travaux et de pièces trop généraux, jamais l'objet d'un acompte ou d'un solde
const MOTS_LIAISON = ['avec', 'dans', 'pour', 'sans', 'chez', 'entre', 'vers', 'sous', 'votre', 'notre', 'cette', 'leur', 'tout', 'toute', 'selon', 'suivant', 'devis', 'date', 'numero', 'montant', 'paiement', 'virement',
  'pose', 'depose', 'repose', 'fourniture', 'fournitures', 'remplacement', 'installation', 'installations', 'reparation', 'reparations', 'intervention', 'interventions', 'travaux', 'prestation', 'prestations', 'livraison', 'achat', 'materiel', 'equipement',
  'salle', 'salles', 'bain', 'bains', 'chambre', 'chambres', 'salon', 'sejour', 'appartement', 'studio', 'logement', 'maison', 'immeuble', 'locataire'];
const MONTANT = '(\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3})*,\\d\\d)\\s*€';
/**
 * part d'un lot imprimée sur un appel de fonds commun à plusieurs lots et mois de l'appel ; un seul montant et un seul mois, sinon null.
 * Deux présentations du syndic : « Total de charges - Appartement (Lot 76) : x € » + « APPEL DE FONDS DU 01/mm/aaaa » (lot 27) ;
 * tableau par lot « 76  Provision … » terminé par « Total du lot x € » + « Appel de fonds du 01 <mois> aaaa » (lot 35 : le lot d'un
 * total est le numéro en tête des lignes de son bloc, tous identiques, sinon le bloc est illisible).
 * @param {any} texte @param {string} lot @returns {{ montant: number, mois: string }|null}
 */
export function partDuLot(texte, lot) {
  const t = String(texte || '');
  if (!/^\d+$/.test(String(lot))) return null;
  const ms = [...t.matchAll(new RegExp(`Total de charges\\s*-\\s*[^()\\n]{1,40}\\(Lot ${lot}\\)\\s*:\\s*${MONTANT}`, 'g'))].map((m) => m[1]);
  // lot 35 : blocs « Total du lot »
  const blocs = t.split(/Total du lot/);
  for (let i = 1; i < blocs.length; i++) {
    const m = new RegExp(`^[ \\t]*${MONTANT}`).exec(blocs[i]);
    // relecture lot 35 : toute ligne « n texte » ou « Lot n texte » du bloc compte (le 1er bloc commence au tableau s'il est titré)
    const bloc = i === 1 && blocs[0].includes('Détails de vos charges') ? blocs[0].slice(blocs[0].indexOf('Détails de vos charges')) : blocs[i - 1];
    // relecture 2 : tout « Lot n » du bloc, et tout numéro en tête de ligne qui n'est pas un montant (« 8 - Cave », « 8. Cave »)
    // relecture 3 : aussi « Lot nº 8 », « Lot : 8 », « Lot-8 », « Box 8 », « n°8 », « (8) » ; une ligne de tantièmes « 7 / 10000 » n'est pas un lot
    const nums = [...bloc.matchAll(/^[ \t]*(?:N\s*[°ºo]\s*)?(\d+)(?![\d,]|[ \t]*\d|\.\d|[ \t]*\/)/gm), ...bloc.matchAll(/(?:\b(?:lots?|box|cave|parking)\b\s*[.:\-]?\s*(?:n\s*[°ºo]\s*)?|\bn\s*[°º]\s*|\()(\d+)\b(?![,.]\d)/gi)].map((x) => x[1]);
    if (m && nums.length && nums.every((n) => n === nums[0]) && nums[0] === String(lot)) ms.push(m[1]);
  }
  const ds = new Set([...t.matchAll(/APPEL DE FONDS\s+DU\s+\d\d\/(\d\d)\/(\d{4})/gi)].map((d) => `${d[2]}-${d[1]}`));
  // relecture 2 : sans tenir compte des majuscules ; un appel daté d'un autre jour que le 1er : illisible
  for (const d of t.matchAll(/Appel de fonds\s+du\s+(\d\d)\s+([a-zéû]+)\s+(\d{4})/gi)) {
    const n = d[1] === '01' ? MOIS_LONGS.get(net(d[2])) : null;
    ds.add(n ? `${d[3]}-${String(n).padStart(2, '0')}` : 'illisible');
  }
  if (ms.length !== 1 || ds.size !== 1 || ds.has('illisible')) return null;
  return { montant: Number(ms[0].replace(/[^\d]/g, '')), mois: [...ds][0] };
}
/**
 * lot 35 : période imprimée sur une pièce (« du 01/09/2025 au 30/11/2025 ») → « 2025-09-01/2025-11-30 » ; aucune ou plusieurs
 * périodes différentes → null. @param {any} texte
 */
export function periodeImprimee(texte) {
  // relecture 2 : toute écriture d'un intervalle de dates compte (« au », « AU », « jusqu'au », « - », « à », coupée par un retour) ;
  // une année sur 2 chiffres n'est pas lue : la période est illisible
  // relecture 3 : dates « 1/09/2025 », « 01.09.2025 », « 01-09-2025 » et « a » sans accent comptent aussi ; début après fin : illisible
  const ps = new Set([...String(texte || '').matchAll(/\b(\d{1,2})([/.-])(\d\d)\2(\d{2,4})\s*(?:au|jusqu.au|-|–|à|a)\s*(\d{1,2})([/.-])(\d\d)\6(\d{2,4})\b/gi)]
    .map((m) => {
      if (m[4].length !== 4 || m[8].length !== 4) return 'illisible';
      const a = `${m[4]}-${m[3]}-${m[1].padStart(2, '0')}`, b = `${m[8]}-${m[7]}-${m[5].padStart(2, '0')}`;
      return a <= b ? `${a}/${b}` : 'illisible';
    }));
  return ps.size === 1 && !ps.has('illisible') ? [...ps][0] : null;
}
/**
 * @param {{ pieces: any[], liens: any[], gerants: { source: string, complet: boolean, lignes: any[] }[], biens?: any[], fenetre?: [number, number], alias?: any[], parts?: Map<string, { montant: number, mois: string, source?: string }>, periodes?: Map<string, string> }} e
 * @returns {any[]} les liens reçus, ceux des pièces payées par un gérant complétés de { gerant: { source, faits }, regle, raison: null }
 */
export function relierGerants({ pieces, liens, gerants, biens = [], fenetre = [-31, 120], alias = [], parts = new Map(), periodes = new Map() }) {
  const al = libellesVendeurs(alias);
  const nomsBiens = new Set((biens || []).flatMap((b) => [b.id, b.nom, b.nomCourt]).filter(Boolean).flatMap((n) => net(n).split(' ')));
  const lignes = (gerants || []).filter((g) => g && g.complet === true).flatMap((g) => (g.lignes || [])
    .filter((l) => l && l.controlee === true && l.classe === 'depense' && l.sens === 'debit' && Number.isInteger(l.montant) && l.fait && dateDe(l))
    .map((l) => ({ ...l, source: g.source, d: dateDe(l), b: cle(l.bien), lib: ` ${net(l.libelle)} ` })));
  const lienDe = new Map((liens || []).map((x) => [x.piece, x]));
  const libres = (pieces || []).filter((p) => p && p.domaine === 'lmnp' && TYPES_DEPENSE.includes(String(p.type)) && (pieceVerifiee(p) || pieceLueOcr(p)) && Number.isInteger(p.montant) && p.montant > 0 && /^\d{4}-\d\d-\d\d$/.test(String(p.date || ''))
    && (p.bien || p.bien_du_dossier) && lienDe.has(p.cle) && !lienDe.get(p.cle).ligne && !lienDe.get(p.cle).refusee); // lot liens-2026-2 : une pièce au lien refusé reste à prouver
  const dansFenetre = (/** @type {any} */ l, /** @type {any} */ p) => jours(l.d, p.date) >= fenetre[0] && jours(l.d, p.date) <= fenetre[1];
  const cands = new Map(libres.map((p) => {
    const tous = motsDuVendeur(String(p.vendeur || ''));
    const ms = motsDuVendeur(String(p.vendeur || '').split('(')[0]).filter((m) => motDistinctif(m, nomsBiens));
    // lot 27 : expressions d'un alias sourcé dont tous les mots du vendeur sont dans celui de la pièce
    const ex = al.filter((a) => { const v = motsDuVendeur(a.vendeur); return v.length > 0 && v.every((m) => tous.includes(m)); }).flatMap((a) => a.libelle);
    const b = cle(p.bien || p.bien_du_dossier);
    const c = ms.length || ex.length ? lignes.filter((l) => l.b === b && dansFenetre(l, p) && (ms.some((m) => l.lib.includes(` ${m} `)) || ex.some((e) => l.lib.includes(` ${e} `)))) : [];
    return [p.cle, c];
  }));
  const pris = new Map(); // fait → nombre de pièces candidates
  for (const c of cands.values()) for (const l of c) pris.set(l.fait, (pris.get(l.fait) || 0) + 1);
  // lot 27 : fait → nombre de pièces candidates au même montant que la ligne
  const prisAuMontant = new Map();
  for (const p of libres) for (const l of /** @type {any[]} */ (cands.get(p.cle))) if (l.montant === p.montant) prisAuMontant.set(l.fait, (prisAuMontant.get(l.fait) || 0) + 1);
  const res = new Map();
  const poser = (/** @type {any} */ p, /** @type {any[]} */ ls, /** @type {string} */ regle, /** @type {number|null} */ part = null) => res.set(p.cle, { gerant: { source: ls[0].source, faits: ls.map((l) => l.fait), ...(part != null ? { part, reste: p.montant - part } : {}) }, regle: pieceVerifiee(p) ? regle : `${regle}+ocr`, raison: null });
  for (const p of libres) {
    const c = /** @type {any[]} */ (cands.get(p.cle));
    if (!c.length) continue;
    // relecture 2 du lot 35 : période imprimée sur la pièce et sur la ligne, différentes : jamais la même dépense
    const per = periodes && periodes.get(p.cle);
    // relecture 3 : la période ne retire jamais une ligne pour en rendre une autre unique ; elle peut seulement refuser la ligne unique
    const ok = (/** @type {any} */ l) => !(per && periodeImprimee(l.libelle) && periodeImprimee(l.libelle) !== per);
    const exact = c.filter((l) => l.montant === p.montant);
    if (exact.length === 1 && prisAuMontant.get(exact[0].fait) === 1 && ok(exact[0])) poser(p, exact, 'gerant-1:ligne');
    else if (!exact.length && c.length <= 4 && c.every((l) => pris.get(l.fait) === 1 && ok(l)) && c.reduce((s, l) => s + l.montant, 0) === p.montant && new Set(c.map((l) => l.source)).size === 1) poser(p, c, 'gerant-1:acomptes');
  }
  // lot 27 : une ligne déjà prise par une pièce ne sert plus à une autre règle
  const utilisee = (/** @type {any} */ l) => [...res.values()].some((r) => r.gerant.faits.includes(l.fait));
  // lot 35 : même période imprimée sur la pièce (« du 01/09/2025 au 30/11/2025 ») et sur la ligne du gérant, au même montant ; une
  // seule ligne et une seule pièce (départage deux appels de même montant que la règle « ligne » laisse)
  /** @type {Map<string, any[]>} */ const parPeriode = new Map();
  for (const p of libres) {
    const per = periodes && periodes.get(p.cle);
    if (!per || res.has(p.cle)) continue;
    parPeriode.set(p.cle, /** @type {any[]} */ (cands.get(p.cle)).filter((l) => l.montant === p.montant && !utilisee(l) && periodeImprimee(l.libelle) === per));
  }
  const prisPeriode = new Map();
  for (const ls of parPeriode.values()) for (const l of ls) prisPeriode.set(l.fait, (prisPeriode.get(l.fait) || 0) + 1);
  for (const [k, ls] of parPeriode) {
    const p = libres.find((x) => x.cle === k);
    // relecture lot 35 : une autre pièce candidate de la ligne au même montant, sans période lue, n'est pas écartée : aucune
    const rivale = ls.length === 1 && libres.some((x) => x.cle !== k && !res.has(x.cle) && x.montant === ls[0].montant && !(periodes && periodes.get(x.cle)) && /** @type {any[]} */ (cands.get(x.cle)).includes(ls[0]));
    if (ls.length === 1 && prisPeriode.get(ls[0].fait) === 1 && !rivale) poser(p, ls, 'gerant-1:periode');
  }
  // lot 27 : pièces d'un même fichier (2 au moins, même vendeur, même bien, aucune encore reliée) payées par une seule ligne à leur somme
  /** @type {Map<string, any[]>} */ const parFichier = new Map();
  for (const p of libres) if (p.fichier && !res.has(p.cle)) parFichier.set(p.fichier, [...(parFichier.get(p.fichier) || []), p]);
  /** @type {{ ps: any[], ls: any[] }[]} */ const groupes = [];
  const nbDuFichier = (/** @type {any} */ f) => (pieces || []).filter((x) => x && x.fichier === f).length;
  for (const ps of parFichier.values()) {
    if (ps.length < 2 || ps.length !== nbDuFichier(ps[0].fichier) || new Set(ps.map((p) => net(p.vendeur))).size !== 1 || new Set(ps.map((p) => cle(p.bien || p.bien_du_dossier))).size !== 1) continue;
    const somme = ps.reduce((s, p) => s + p.montant, 0);
    const communes = /** @type {any[]} */ (cands.get(ps[0].cle)).filter((l) => l.montant === somme && !utilisee(l) && ps.every((p) => /** @type {any[]} */ (cands.get(p.cle)).includes(l)));
    groupes.push({ ps, ls: communes });
  }
  const parLigne = new Map();
  for (const g of groupes) for (const l of g.ls) parLigne.set(l.fait, (parLigne.get(l.fait) || 0) + 1);
  for (const g of groupes) {
    if (g.ls.length !== 1 || parLigne.get(g.ls[0].fait) !== 1 || prisAuMontant.has(g.ls[0].fait)) continue;
    for (const p of g.ps) poser(p, g.ls, 'gerant-1:fichier');
  }
  // lot 27 : part du lot imprimée sur l'appel commun, au mois de l'appel écrit sur la ligne
  /** @type {Map<string, any[]>} */ const parLot = new Map();
  for (const p of libres) {
    const q = parts && parts.get(p.cle);
    if (!q || res.has(p.cle) || p.type !== 'appel-fonds' || !Number.isInteger(q.montant) || q.montant <= 0 || q.montant > p.montant) continue;
    const b = cle(p.bien || p.bien_du_dossier);
    parLot.set(p.cle, lignes.filter((l) => !utilisee(l) && !prisAuMontant.has(l.fait) && (!q.source || l.source === q.source) && l.b === b && dansFenetre(l, p) && l.montant === q.montant && moisDuLibelle(l.libelle) === q.mois));
  }
  const prisLot = new Map();
  for (const ls of parLot.values()) for (const l of ls) prisLot.set(l.fait, (prisLot.get(l.fait) || 0) + 1);
  for (const p of libres) {
    const ls = parLot.get(p.cle);
    if (ls && ls.length === 1 && prisLot.get(ls[0].fait) === 1) poser(p, ls, 'gerant-1:lot', /** @type {any} */ (parts.get(p.cle)).montant);
  }
  // lot A23d (règle 4), en dernier : elle ne prend que ce que les autres règles laissent et ne change aucun de leurs liens.
  // « acompte facture … » et « solde facture … » d'un même gérant et d'un même bien, au même objet, sans nom de vendeur :
  // la somme = la pièce au centime, un mot de l'objet écrit dans la remarque de la pièce ; une seule paire et une seule pièce possibles ;
  // relecture : mots vides, nombres et mois jamais un objet ; toute 3e ligne du même objet (hors fenêtre ou déjà prise) ou une ligne au nom du vendeur au montant entier = aucun lien
  const EXCLUS = new Set(['facture', 'factures', 'acompte', 'accompte', 'solde', ...MOTS_VIDES, ...MOTS_LIAISON, ...MOIS_LONGS.keys()]);
  const objet = (/** @type {string} */ m) => /^[a-z]+$/.test(m) && !EXCLUS.has(m) && motDistinctif(m, nomsBiens);
  const objetDe = (/** @type {any} */ l) => { const m = /^ (ac?compte|solde) (.*\bfacture\b.*) $/.exec(l.lib); return m ? { solde: m[1] === 'solde', objet: m[2].trim() } : null; };
  const versements = lignes.map((l) => ({ l, o: objetDe(l) })).filter((x) => x.o);
  // relecture : toute paire à la somme de la pièce compte pour l'unicité, quel que soit son objet ; seule celle dont l'objet est écrit sur la pièce est reliée
  /** @type {{ p: any, ls: any[], dit: boolean }[]} */ const paires = [];
  for (const p of libres) {
    if (res.has(p.cle) || /** @type {any[]} */ (cands.get(p.cle)).some((l) => l.montant === p.montant)) continue;
    const b = cle(p.bien || p.bien_du_dossier), mots = new Set(net(p.remarque || '').split(' '));
    const vs = versements.filter((x) => x.l.b === b);
    for (const v of vs) {
      const memes = vs.filter((x) => x.l.source === v.l.source && /** @type {any} */ (x.o).objet === /** @type {any} */ (v.o).objet);
      if (/** @type {any} */ (v.o).solde || memes.length !== 2) continue;
      const s = memes.find((x) => /** @type {any} */ (x.o).solde);
      if (s && [v, s].every((x) => dansFenetre(x.l, p) && !utilisee(x.l)) && v.l.montant + s.l.montant === p.montant) paires.push({ p, ls: [v.l, s.l], dit: /** @type {any} */ (v.o).objet.split(' ').some((/** @type {string} */ m) => mots.has(m) && objet(m)) });
    }
  }
  const autrePiece = (/** @type {any} */ l, /** @type {any} */ p) => libres.some((q) => q !== p && /** @type {any[]} */ (cands.get(q.cle)).includes(l));
  for (const x of paires) if (x.dit && !x.ls.some((l) => autrePiece(l, x.p)) && paires.filter((y) => y.p === x.p || y.ls.some((l) => x.ls.includes(l))).length === 1) poser(x.p, x.ls, 'gerant-1:acompte-solde');
  return (liens || []).map((x) => (res.has(x.piece) ? { ...x, ...res.get(x.piece) } : x));
}
