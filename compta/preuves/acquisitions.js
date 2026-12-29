// Lots A-5a-2a1 (inventaire) et A-5a-2a2 (preuve), action 23 (feuille de route LMNP 2025 : acquisitions de l'exercice, case 028/182,
// par composants ; docs/PLAN-RECONSTRUCTION.md, étape 6). Fonction pure, sans réseau ni IA ; non branchée.
// Règles et LISTE FERMÉE des raisons : config/fin-lmnp.json › acquisitions ; toute raison du code passe par la fonction R (test config ↔ code
// dans les deux sens). Le FEC du cabinet sert de comparaison (écart avec cause), jamais de juge recopié.
//  - acquisition = ligne du FEC de l'exercice au débit d'un compte 20/21, HORS journaux d'ouverture (les à-nouveaux ne sont jamais des
//    acquisitions : piège de l'ancienne case 182 ; journaux d'ouverture inconnus = raison, aucun compte égal), lue par
//    compta/preuves/ligne-fec.js ; tout crédit 20/21 est listé « à prouver » ; écriture = clé journal|numéro (comme
//    compta/preuves/prets-interets.js › attribuerInterets), jamais le numéro seul : transfert (l'écriture crédite 20/21/23) et apport
//    (108 au crédit dans l'écriture) listés « à prouver » ; débit sans numéro d'écriture = contrepartie non lue ;
//  - terrain (comptes_terrain) : jamais amorti ; valeur = valeur de l'acte × part du terrain, lues dans l'acte (actes, fichier exigé),
//    arrondi écrit (terrain_arrondi) ; plan « à prouver » tant que la source du non-amortissement n'est pas lue ;
//  - composant et durée : UNE règle de config ; plusieurs = à prouver ; source de la durée non lue = plan « à prouver » ;
//  - même montant en charge sans contre-écriture, avec le nom du bien ou un mot distinctif de l'achat : double-passage-charge ;
//  - 1re relecture du lot A-5a-2a1 : FEC sans ligne lisible datée de l'exercice = fec-vide, ligne datée hors exercice =
//    ligne-hors-exercice (jamais filtrée en silence, même règle que compta/preuves/cessions.js) ; montant négatif ou somme hors des
//    entiers sûrs = montant-hors-bornes ; journal d'ouverture déclaré absent du FEC alors qu'un autre journal ressemble à un
//    à-nouveau (acquisitions.ressemble_a_nouveau) = journal-ouverture-absent, aucun journal choisi ; quote-part non fournie =
//    quote-part-non-fournie ; ligne 20/21 au débit et au crédit = ligne-debit-et-credit ; terrain : SOMME des débits 211 du bien
//    comparée à acte × part ; entrées lues une seule fois (copie figée : accesseur ou Proxy = entree-illisible) ;
//  - lot A-5a-2a1b (2e relecture) : bien lu (depuis le lot A-5a-6 : libellé de la ligne ET des autres lignes de la même écriture, voir
//    plus bas) seulement si le libellé contient son id, son nom complet ou son nom court en mots entiers
//    consécutifs, et seulement si ce nom a un mot distinctif (3 caractères ou plus, une lettre, ni mot de métier MOTS_METIER, ni mot
//    vide MOTS_VIDES de compta/preuves/joindre.js) ; FEC prouvé complet exigé (fecComplet === true, sinon fec-non-complet, comme
//    compta/preuves/cessions.js) ; ligne d'un journal non déclaré d'ouverture dont le code ou le libellé ressemble à un à-nouveau =
//    ligne-ressemble-a-nouveau ; autre ligne 211 sans bien lu = terrain-ligne-sans-bien ; Proxy révoqué = entree-illisible ou
//    manquement, jamais TypeError ; libellé non texte = ligne illisible (fec-illisible) ;
//  - contrôle bloquant : RECALCULE le résultat complet depuis les entrées et exige l'égalité stricte (statuts, raisons, comptes,
//    totaux, terrain, plans), puis vérifie les invariants (liste fermée, terrain non amorti, durée sourcée) ;
//  - lot A-5a-2a2, « prouvee » seulement sans aucune raison de l'inventaire et par : UNE facture (types_facture) au même montant au
//    centime, datée dans la fenêtre, TOUS les mots du nom de son vendeur dans le libellé dont un distinctif (règle unique de
//    compta/preuves/ecarts.js › motDuVendeurDans), candidate d'une seule acquisition, montant vérifié ; bien = celui de la ligne
//    (libellé, et depuis le lot A-5a-6 l'écriture), sinon celui de la facture RETENUE (jamais d'un devis ni d'un autre document), bien de la facture inconnu = bien-inconnu ; UN seul lien
//    de paiement pour la facture ; payée au centime : lignes de banque = débits LMNP hors 108 du même bien, datés dans
//    paiement_fenetre_jours, somme signée = −montant, aucune ligne présente dans liens (ou un acte) pour une autre pièce ; ou faits d'un
//    gérant payés en entier dont la somme = la somme des pièces qui partagent ces faits, au centime. Terrain : lignes de l'acte.
//    Le contrôle refait tout depuis les entrées (règles communes ci-dessous) ;
//  - lot A-5a-2a2b (2e relecture du lot A-5a-2a2) : groupe d'un fait de gérant partagé prouvé seulement si CHAQUE pièce du groupe est
//    lmnp, de type dépense (TYPES_DEPENSE de joindre.js : ni devis ni avoir), de montant > 0 vérifié, du même bien, sinon tout le groupe
//    paiement-gerant-groupe-non-prouve ; mot vide (MOTS_VIDES de joindre.js complétés par acquisitions.mots_vides_en_plus) jamais
//    distinctif, tous les mots restant exigés ; avoir d'un vendeur qui partage un mot distinctif avec celui de la facture (nom plus long
//    ou plus court) = avoir-vendeur, sans vendeur lisible = avoir-vendeur-inconnu, hors fenêtre mais dans l'exercice = avoir-hors-fenetre ;
//    crédit FEC 20/21 du même compte ou au nom du vendeur, ligne de banque au crédit du même compte ou au nom du vendeur, quel que soit
//    son montant = contre-passation-possible / remboursement-possible ;
//  - correction de la 1re relecture du lot A-5a-2a2b (acquisitions-9) : facture retenue hors de l'exercice de la ligne =
//    facture-hors-exercice ; ligne de banque au crédit au nom du vendeur ou au même compte datée dans l'exercice (même portée que
//    l'avoir et le crédit FEC) = remboursement-possible, montant entier en texte lu, sinon remboursement-montant-illisible ; mot
//    distinctif (vendeur ou bien) : 4 lettres au moins, ni mot vide, ni type de bien (acquisitions.types_bien) ; double passage cherché
//    aussi sur les mots du vendeur de la facture retenue (mots courts compris) ; autre pièce du même vendeur sans date lisible ou au
//    montant non entier = facture-similaire-illisible ; avoir daté après le 31/12 dans la fenêtre comptée depuis le 31/12 =
//    avoir-hors-fenetre ; accesseur sur l'objet d'entrée = entree-illisible ; somme du terrain nette des crédits 211 du bien ;
//  - lot A-5a-2a2c (acquisitions-10) : lien dont ligne et lignes divergent (ou lignes non tableau) = paiement-lien-illisible ; « œ » et
//    « æ » lus « oe » et « ae » avant la découpe des mots ; correction de sa 1re relecture « non » (acquisitions-11) : RÈGLE DE PRUDENCE
//    GÉNÉRALE, une seule fonction (mouvementsInverses, remplace les cas épars de banque, avoirs et crédits FEC) : aucun mouvement inverse
//    (crédit de banque, fait de gérant au crédit ou négatif, crédit FEC 20/21 ou de charge, avoir) daté de la facture moins la fenêtre
//    jusqu'à la fenêtre après le 31/12 n'est « possiblement lié » ; écarté seulement s'il porte un AUTRE bien lu, aucun mot distinctif
//    du vendeur même collé (sous-chaîne) et hors de la racine 20/21 de l'achat ; loyers et recettes du même bien (config) écartés ;
//    double passage cherché de même en sous-chaîne.
//  - lot A-5a-2a2e (acquisitions-13, MOYEN et FAIBLE de la relecture du lot A-5a-2a2d), même règle mouvementsInverses étendue : mots
//    d'annulation complétés (config) et cherchés en sous-chaîne dans le libellé net sans espaces (1re relecture « non ») ; motifs de loyer (mots, plateformes) en mots entiers ;
//    plateforme = champ dédié de config/intermediaires.json ; ligne de paiement classée en charge = paiement-ligne-en-charge ; crédit FEC
//    758/775 au nom du vendeur = contre-passation-possible ; relevés et comptes rendus prouvés complets jusqu'au 31/12 + fenetre_jours.
//  - lot A-5a-4 (acquisitions-14), règles sourcées en config : (1) contrepartie_exploitant : FEC sans compte de banque, crédit 108 net = débits
//    20/21 nets de l'écriture : pas un apport si le paiement est prouvé par des lignes de banque d'un compte suivi, au centime, reliées à la
//    facture (ou à l'acte) sans raison de paiement, sinon apport-paiement-a-prouver ; (2) ouverture_prouvee : ouverture de l'exercice
//    (a-nouveaux.js) prouvée égale à la clôture de l'an dernier = plus de journal-ouverture-absent, ligne sous la tolérance du statut =
//    a-nouveau-sous-tolerance ; (3) sans gérant : déclaration positive sourcée par bien, jamais déduite d'une absence (complétude lue par completude.js).
//  - correction de la 1re relecture « non » (acquisitions-15) : (G1) contrepartie 108 limitée aux comptes couverts par une source lue
//    (contrepartie_exploitant.comptes_couverts : 21, achat d'une immobilisation corporelle réglé personnellement = débit 2183, crédit 108) ;
//    comptes 20 = apport-exploitant ; compte suivi = id d'un compte de l'entité (completude.js › comptesSuivisEntite, seule définition),
//    jamais le nom de la banque ; (M3) ouverture prouvée sans compte jugé par case (acquisitions-preuves.js › ouverturePrise) ;
//    (M4) preuves : complétude et ouverture recalculées depuis les preuves (acquisitions-preuves.js › entreesDesPreuves) par le calcul
//    et par le contrôle ; preuves ET dates (ou ouverture) toutes faites = entree-illisible.
//  - lot A-5a-5c (acquisitions-17) : seuls les mouvements de l'exercice sont lus (lignes de banque et faits des gérants reçus) ; aucun
//    mouvement de N+1 (extension des lots A-5a-5 / A-5a-5b retirée) ; relevés prouvés au plus tard jusqu'au 31/12 (completude.js), donc
//    releves-incomplets restait posé tant que le 31/12 + fenetre_jours n'était pas prouvable (remplacé au lot A23c : fenêtre par achat).
//  - lot A-5a-6 (acquisitions-18) : bien d'une ligne du FEC lu par UNE fonction (acquisitions-biens.js › lecteurBienFec) : libellé ET autres
//    lignes de la même écriture (journal + n°), en mots entiers ; abréviations St/Ste = Saint/Sainte des deux côtés (abreviations_noms) ;
//    plusieurs biens = inconnu ; aucun montant ni proximité. Intitulé du compte (CompteLib) non lu : le lecteur fec-v1 ne le range pas.
//    Correction de la 1re relecture : écriture récapitulative (dates, dates de pièce ou PieceRef différentes) = rien propagé ; un crédit
//    n'est ÉCARTÉ des mouvements inverses que par le bien de SON libellé (BF.seul) ; vendeur collé cherché aussi St/Ste développés.
import { createRequire } from 'node:module';
import { types, isDeepStrictEqual } from 'node:util';
import { lireLigneFec, codeJournal, dateOk } from './ligne-fec.js';
import { net as netJoindre, MOTS_VIDES, TYPES_DEPENSE, pieceVerifiee, pieceLueOcr } from './joindre.js';
import { MOTS_METIER } from './ecarts.js';
import { METIERS } from './gerants.js';
import { figer, elements, proprietes, ecartsAuRecalcul, moisHorsFenetre } from './acquisitions-outils.js';
import { comptesSuivisEntite } from './completude.js';
import { ouverturePrise, entreesDesPreuves } from './acquisitions-preuves.js';
import { lesBiens as lesBiensLus, lecteurBienFec } from './acquisitions-biens.js';
import { dureeUsuelle } from './durees-usuelles.js';
import { sommeSure, paiementAchat, totauxPaiements, ecartsPaiement, lignePrise } from './acquisitions-paiement.js';
import { fenetreAchat } from './acquisitions-fenetre.js';
export { figer };
const req = createRequire(import.meta.url);
const CFG = req('../../config/fin-lmnp.json').acquisitions;
//  - lot A23b (acquisitions-19) : paiement de chaque achat dit à part (verdict_paiement, acquisitions-paiement.js) ; aucun achat ne devient prouvé.
//  - lot A23d (acquisitions-20) : facture du même jour reconnue sur un mot distinctif, bien du dossier de rangement, montant OCR confirmé par le paiement, ligne de gérant datée par son mois. Lot A23e (acquisitions-21) : plan.duree_usuelle, indicative (durees-usuelles.js). Lot A23c (acquisitions-23) : complétude exigée au 31/12, fenêtre de chaque achat (acquisitions-fenetre.js).
export const VERSION_ACQUISITIONS = 'acquisitions-24'; // lot acquisitions-banque-prise-1 : ligne de paiement d'un verdict prouve-banque prise (24) ;
export { ouverturePrise, lignePrise };
/** texte net de joindre.js, « œ »/« æ » lus « oe »/« ae » avant la découpe des mots (lot A-5a-2a2c, FAIBLE ; joindre.js inchangé) @param {any} x */
const net = (x) => netJoindre(typeof x === 'string' ? x.replace(/[œŒ]/g, 'oe').replace(/[æÆ]/g, 'ae') : x);
/** raison de la liste fermée (repérée par le test config ↔ code) @param {string} x */
const R = (x) => x;
/** jours de a à b (signé) ; NaN si une date n'est pas AAAA-MM-JJ réelle @param {any} a @param {any} b */
const ecartJ = (a, b) => (dateOk(a) && dateOk(b) ? (Date.parse(b) - Date.parse(a)) / 864e5 : NaN);
const dansFenetre = (/** @type {any} */ a, /** @type {any} */ b, /** @type {number} */ n) => { const j = ecartJ(a, b); return Number.isFinite(j) && Math.abs(j) <= n; };
const commence = (/** @type {any} */ c, /** @type {string[]} */ ps) => ps.some((p) => String(c || '').startsWith(p));
const partOk = (/** @type {any} */ p) => p && Number.isSafeInteger(p.numerateur) && Number.isSafeInteger(p.denominateur) && p.denominateur > 0 && p.numerateur >= 0 && p.numerateur <= p.denominateur;
/** valeur du terrain lue dans l'acte (règle écrite : acquisitions.terrain_arrondi) @param {any} ac */
const terrainDe = (ac) => Math.round(ac.valeur_acte * ac.part_terrain.numerateur / ac.part_terrain.denominateur);
const acteLu = (/** @type {any} */ ac) => ac.lu === true && typeof ac.fichier === 'string' && ac.fichier.trim() !== '' && Number.isSafeInteger(ac.valeur_acte) && ac.valeur_acte > 0
  && partOk(ac.part_terrain) && Number.isSafeInteger(ac.valeur_acte * ac.part_terrain.numerateur);
/** clé d'écriture journal|numéro ; null si le numéro manque @param {any} l */
const cleEcriture = (l) => { const e = l.ecriture == null ? '' : String(l.ecriture).trim(); return e && l.journal ? `${l.journal}|${e}` : null; };
/** lot A-5a-2a2e : suite des mots de x (texte net) dans le texte net de t, mots consécutifs ; debut : le dernier mot de x peut être le début
 * d'un mot de t (radical), jamais le milieu ; sinon mots entiers seulement @param {any} t @param {any} x @param {boolean} debut */
const motsDans = (t, x, debut) => { const ws = net(t).split(' '), ms = net(x).split(' ').filter(Boolean);
  return ms.length > 0 && ws.some((_, i) => ms.every((m, k) => { const w = ws[i + k]; return w != null && (w === m || (debut && k === ms.length - 1 && w.startsWith(m))); })); };
/** texte net sans espaces (mots d'annulation en sous-chaîne, 1re relecture « non » du lot A-5a-2a2e) @param {any} t */
const colle = (t) => net(t).replace(/ /g, '');
/** date AAAA-MM-JJ lue en JJ/MM (texte de complétude) @param {string} d */
const jjmm = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
/** mots vides : MOTS_VIDES de joindre.js complétés par acquisitions.mots_vides_en_plus (articles, possessifs, points cardinaux… ; lot A-5a-2a2b) */
const VIDES = new Set([...MOTS_VIDES, ...(CFG.mots_vides_en_plus || [])]);
/** types de bien (studio, maison, lot…) : jamais distinctifs, complètent MOTS_METIER localement (correction de la 1re relecture du lot A-5a-2a2b) */
const TYPES_BIEN = new Set(CFG.types_bien);
/** mot distinctif d'un nom : 4 caractères ou plus (lot A-5a-2a2b, 1re relecture : 3 auparavant), une lettre, ni mot de métier, ni mot vide,
 * ni type de bien @param {string} m */
const distinctif = (m) => m.length >= 4 && /[a-z]/.test(m) && !MOTS_METIER.has(m) && !VIDES.has(m) && !TYPES_BIEN.has(m);
/** montant lu en centimes : entier sûr, ou texte d'un entier (« 5000 ») ; sinon null (jamais deviné) @param {any} x */
const montantLu = (x) => (Number.isSafeInteger(x) ? x : typeof x === 'string' && /^-?\d+$/.test(x) && Number.isSafeInteger(Number(x)) ? Number(x) : null);
/** biens (lot A-5a-6 : définition dans acquisitions-biens.js, abréviations St/Ste de acquisitions.abreviations_noms) @param {any[]} biens */
export const lesBiens = (biens) => lesBiensLus(biens, { net, distinctif, abreviations: CFG.abreviations_noms });
/** ligne qui ressemble à un à-nouveau (acquisitions.ressemble_a_nouveau : indice, jamais une décision) @param {any} l @param {number} an @param {any} cfg */
const ressembleANouveau = (l, an, cfg) => ressembleParTexte(l, cfg) || ((cfg.ressemble_a_nouveau || {}).premier_jour === true && l.date === `${an}-01-01`);
/** code de journal ou libellé qui ressemble à un à-nouveau (sans la date : indice porté sur la ligne, lot A-5a-2a1b) @param {any} l @param {any} cfg */
const ressembleParTexte = (l, cfg) => { const x = cfg.ressemble_a_nouveau || {};
  return (!!x.journal && new RegExp(x.journal).test(String(l.journal))) || (!!x.libelle && new RegExp(x.libelle).test(net(l.libelle))); };

/**
 * Lit le FEC : lignes de l'exercice hors ouverture, débits et crédits 20/21, écritures de transfert et d'apport (clé journal|numéro).
 * Règle unique, reprise par le contrôle (par le recalcul). @param {any[]} fec @param {any} journauxOuverture @param {number} an @param {any} cfg
 */
export function lireFecAcquisitions(fec, journauxOuverture, an, cfg = CFG, fecComplet = false, ouverture = null) {
  const ouv0 = ouverturePrise(ouverture, an, cfg);
  /** @type {string[]} */ const raisons = [];
  const jo = Array.isArray(journauxOuverture) ? journauxOuverture : [];
  const ouv = new Set(jo.map(codeJournal));
  const ouvInconnus = !jo.length || ouv.has(null);
  if (ouvInconnus) raisons.push(R('journaux-ouverture-inconnus'));
  // lot A-5a-2a1b (MOYEN) : comme compta/preuves/cessions.js, FEC prouvé complet exigé (défaut false)
  if (fecComplet !== true) raisons.push(R('fec-non-complet'));
  // libellé non texte (FEC : EcritureLib obligatoire) = ligne illisible (lot A-5a-2a1b, FAIBLE)
  const lues = fec.map(lireLigneFec).map((x) => (x.ligne && typeof x.ligne.libelle !== 'string' ? { ligne: null, raisons: ['ligne-fec-illisible'] } : x));
  if (lues.some((x) => x.raisons.length)) raisons.push(R('fec-illisible'));
  const lisibles = lues.filter((x) => !x.raisons.length).map((x) => /** @type {any} */ (x.ligne));
  // montants bornés : débit et crédit entiers sûrs (lireLigneFec) et jamais négatifs
  const bornees = lisibles.filter((l) => l.debit >= 0 && l.credit >= 0);
  if (bornees.length !== lisibles.length) raisons.push(R('montant-hors-bornes'));
  // même règle que compta/preuves/cessions.js : aucune ligne datée de l'exercice = fec-vide ; ligne hors exercice = raison, jamais filtrée en silence
  const dansAn = (/** @type {any} */ l) => l.date.startsWith(`${an}-`);
  if (!bornees.some(dansAn)) raisons.push(R('fec-vide'));
  if (bornees.some((l) => !dansAn(l))) raisons.push(R('ligne-hors-exercice'));
  // journal d'ouverture déclaré absent du FEC alors qu'un autre journal ressemble à un à-nouveau : raison, aucun journal choisi
  const presents = new Set(bornees.map((l) => l.journal));
  // lot A-5a-4 : ouverture prouvée égale à la clôture de l'an dernier = aucun à-nouveau hors des journaux déclarés (ouverture_prouvee)
  if (!ouvInconnus && !ouv0.prouve && [...ouv].some((j) => !presents.has(j)) && bornees.some((l) => !ouv.has(l.journal) && ressembleANouveau(l, an, cfg))) raisons.push(R('journal-ouverture-absent'));
  const ex = bornees.filter((l) => dansAn(l) && !ouv.has(l.journal));
  const immo = (/** @type {any} */ l) => commence(l.compte, cfg.comptes_immobilisation);
  const debits = ex.filter((l) => immo(l) && l.debit - l.credit > 0);
  const credits = ex.filter((l) => immo(l) && l.debit - l.credit < 0);
  const nuls = ex.filter((l) => immo(l) && l.debit === l.credit && l.debit > 0);
  const transferts = new Set(ex.filter((l) => l.credit - l.debit > 0 && (immo(l) || commence(l.compte, cfg.comptes_en_cours))).map(cleEcriture).filter(Boolean));
  const apports = new Set(ex.filter((l) => commence(l.compte, [cfg.compte_apport]) && l.credit - l.debit > 0).map(cleEcriture).filter(Boolean));
  const charges = ex.filter((l) => commence(l.compte, cfg.comptes_charge));
  // lot A-5a-4 (contrepartie_exploitant) : FEC sans aucune ligne d'un compte de banque et règle active ; écriture dont le crédit 108 net = les
  // débits 20/21 nets de l'écriture : apport « à prouver par son paiement » (apport108), jamais une contrepartie mixte
  const c108 = cfg.contrepartie_exploitant || {};
  const sansBanque = c108.actif === true && Array.isArray(c108.comptes_banque) && c108.comptes_banque.length > 0 && !lisibles.some((l) => commence(l.compte, c108.comptes_banque));
  /** @type {Map<string, number[]>} */ const nets = new Map();
  const couverts = Array.isArray(c108.comptes_couverts) ? c108.comptes_couverts.filter((/** @type {any} */ x) => typeof x === 'string' && x) : [];
  for (const l of ex) { const k = cleEcriture(l); if (!k) continue; const x = nets.get(k) || [0, 0];
    if (commence(l.compte, [cfg.compte_apport])) x[0] += l.credit - l.debit; else if (immo(l)) { x[1] += l.debit - l.credit; if (!commence(l.compte, couverts)) x[2] = 1; } nets.set(k, x); }
  // correction de la 1re relecture (G1) : toutes les lignes 20/21 de l'écriture dans les comptes couverts par la source lue (comptes_couverts)
  const apport108 = new Set(sansBanque ? [...apports].filter((k) => { const x = nets.get(/** @type {string} */ (k)); return !!x && !x[2] && x[0] > 0 && x[0] === x[1] && Number.isSafeInteger(x[0]); }) : []);
  return { raisons, ouvInconnus, debits, credits, nuls, transferts, apports, apport108, charges, exercice: ex, an, ouverture: ouv0 };
}

/** ids des lignes de paiement d'un lien : lignes, plus ligne si elle n'y est pas (une ligne divergente compte aussi pour le partage)
 * @param {any} x @returns {string[]} */
const idsDuLien = (x) => { if (!x) return []; const ls = Array.isArray(x.lignes) ? x.lignes : []; return x.ligne && !ls.includes(x.ligne) ? [...ls, x.ligne] : ls; };
/** lien illisible (lot A-5a-2a2c, FAIBLE, comme compta/preuves/regularisation.js) : lignes non tableau, ou ligne hors de lignes @param {any} x */
const lienIllisible = (x) => !!x && ((x.lignes != null && !Array.isArray(x.lignes)) || (Array.isArray(x.lignes) && x.lignes.length > 0 && !!x.ligne && !x.lignes.includes(x.ligne)));
/** gérant qui a payé en entier (aucune part), sinon null @param {any} x */
const gerantDuLien = (x) => (x && x.gerant && Array.isArray(x.gerant.faits) && x.gerant.faits.length && x.gerant.part == null ? x.gerant : null);
// relecture 1 du lot A-5a-2a2 (MOYEN) : bien ÉCRIT sur la pièce seulement ; il reste seul lu pour les avoirs et les remboursements (lot A23d : bienAchat ailleurs)
const bienPiece = (/** @type {any} */ p) => p.bien || null;
/** lot A23d (décision du 22/12/2026) : bien de l'achat = celui écrit sur la facture, sinon celui du dossier où elle est rangée @param {any} p */
const bienAchat = (p) => bienPiece(p) || p.bien_du_dossier || null;

/**
 * Règle du vendeur PROPRE aux acquisitions (relecture 1 du lot A-5a-2a2, GRAVE ; compta/preuves/ecarts.js › ecartsFec inchangé) :
 * TOUS les mots du nom (avant une parenthèse), sigles courts et nombres compris, seules les formes juridiques retirées
 * (acquisitions.formes_juridiques), sont dans le libellé en mots entiers ; rend le premier mot distinctif : 3 lettres au moins, ni mot
 * de métier (MOTS_METIER d'ecarts.js, METIERS de gerants.js, acquisitions.mots_metier, au singulier comme au pluriel, ni finissant
 * par un suffixe de métier acquisitions.suffixes_metier), ni nom d'un bien ; sinon null.
 * @param {any} vendeur @param {any} lib @param {any} B @param {any} cfg @returns {string | null}
 */
export function vendeurAcquisition(vendeur, lib, B, cfg = CFG) {
  const ms = motsVendeur(vendeur, cfg);
  const t = ` ${net(lib)} `;
  if (!ms.length || !ms.every((m) => t.includes(` ${m} `))) return null;
  return ms.find((m) => distinctifVendeur(m, B, cfg)) || null;
}
/** mots d'un nom de vendeur (avant une parenthèse), formes juridiques retirées @param {any} vendeur @param {any} cfg @returns {string[]} */
const motsVendeur = (vendeur, cfg) => { const fj = new Set(cfg.formes_juridiques); return net(String(vendeur ?? '').split('(')[0]).split(' ').filter((m) => m && !fj.has(m)); };
/** mot distinctif d'un vendeur : 4 lettres au moins (correction de la 1re relecture du lot A-5a-2a2b), ni mot vide, ni type de bien, ni mot de
 * métier (singulier ou pluriel, suffixe), ni nom d'un bien @param {string} m @param {any} B @param {any} cfg */
const distinctifVendeur = (m, B, cfg) => { const sing = m.replace(/[sx]$/, ''), metier = new Set(cfg.mots_metier);
  return m.length >= 4 && /[a-z]/.test(m) && ![m, sing].some((x) => VIDES.has(x) || TYPES_BIEN.has(x) || MOTS_METIER.has(x) || METIERS.has(x) || metier.has(x) || B.pasVendeur.has(x))
    && !cfg.suffixes_metier.some((/** @type {string} */ x) => sing.endsWith(x)); };
/** mots distinctifs d'un vendeur (lot A-5a-2a2b : un avoir au nom plus long ou plus court partage un de ces mots) @param {any} v @param {any} B @param {any} cfg */
const distinctifsVendeur = (v, B, cfg) => new Set(motsVendeur(v, cfg).filter((m) => distinctifVendeur(m, B, cfg)));
/** mot distinctif du vendeur de la facture (4 lettres au moins) dans un texte, y compris collé à autre chose : recherche en
 * sous-chaîne dans le texte net sans espaces (« VIR ZORGLUBSAS », « ZORGLUB123 ») ; sans facture : false (correction de la 1re relecture
 * du lot A-5a-2a2c, règle de prudence générale) @param {any} texte @param {any} facture @param {any} B @param {any} cfg */
const vendeurColleDans = (texte, facture, B, cfg) => { if (!facture) return false; const ts = [net(texte), B.developpe(texte)].map((x) => x.replace(/ /g, ''));
  // lot A-5a-2a2d (FAIBLE) : nom tronqué, les 5 premières lettres d'un mot distinctif suffisent (« VIR ZORGL ») ; lot A-5a-6 (FAIBLE) :
  // texte lu tel quel ET St/Ste développés (jamais moins trouvé)
  return [...distinctifsVendeur(facture.vendeur, B, cfg)].some((m) => ts.some((t) => t.includes(m.slice(0, 5)))); };
/** même compte ou sous-compte 20/21 que l'achat : même racine à 3 chiffres @param {any} c @param {any} compte @param {any} cfg */
const memeRacine = (c, compte, cfg) => commence(c, cfg.comptes_immobilisation) && String(c).slice(0, 3) === String(compte).slice(0, 3);
/** mots d'un vendeur cherchés pour le double passage : mots courts compris, ni mot vide, ni mot de métier, ni nom d'un bien (MOYEN)
 * @param {any} v @param {any} B @param {any} cfg */
const motsDoublePassage = (v, B, cfg) => { const metier = new Set(cfg.mots_metier);
  return motsVendeur(v, cfg).filter((m) => /[a-z]/.test(m) && ![m, m.replace(/[sx]$/, '')].some((x) => VIDES.has(x) || MOTS_METIER.has(x) || METIERS.has(x) || metier.has(x) || B.pasVendeur.has(x))); };

/**
 * Contexte de preuve, commun au module et au contrôle : pièces, liens, lignes, actes, faits des gérants.
 * @param {{ an: number, pieces?: any[], liens?: any[], lignes?: any[], actes?: any[], lignesGerant?: any[], B: any, BF: any, cfg: any }} e
 */
function contextePreuve({ an, pieces = [], liens = [], lignes = [], actes = [], lignesGerant = [], B, BF, cfg }) {
  const ps = (pieces || []).filter((p) => p && p.cle);
  const pieceDe = new Map(ps.map((p) => [p.cle, p]));
  const lmnp = ps.filter((p) => p.domaine === 'lmnp' && Number.isSafeInteger(p.montant) && dateOk(p.date));
  const ls = (liens || []).filter((x) => x && x.piece);
  /** @type {Map<string, any[]>} */ const liensDe = new Map();
  for (const x of ls) liensDe.set(x.piece, [...(liensDe.get(x.piece) || []), x]);
  /** @type {Map<string, any>} */ const ligneDe = new Map((lignes || []).filter((l) => l && l.id).map((l) => [l.id, l]));
  // relecture 1 du lot A-5a-2a2 (FAIBLE) : deux lignes de banque de même id = aucune des deux ne prouve un paiement
  const idsVus = (lignes || []).filter((l) => l && l.id).map((l) => l.id);
  const enDouble = new Set(idsVus.filter((i, k) => idsVus.indexOf(i) !== k));
  // G2 : propriétaires de chaque ligne de banque (pièces de base-liens, quelles qu'elles soient, et actes) ; plus d'un = réutilisée
  /** @type {Map<string, Set<string>>} */ const proprios = new Map();
  const noter = (/** @type {string} */ i, /** @type {string} */ o) => proprios.set(i, new Set([...(proprios.get(i) || []), o]));
  for (const x of ls) for (const i of idsDuLien(x)) noter(i, `piece:${x.piece}`);
  (actes || []).forEach((ac, k) => { for (const i of (ac && Array.isArray(ac.lignes) ? ac.lignes : [])) noter(i, `acte:${k}`); });
  const reutilisee = (/** @type {string[]} */ ids) => new Set(ids).size !== ids.length || ids.some((i) => /** @type {Set<string>} */ (proprios.get(i) || new Set()).size > 1);
  // faits des gérants : fait lu (montant entier > 0) ; deux faits de même id différents = non lu (null)
  /** @type {Map<string, any>} */ const faitDe = new Map();
  for (const g of lignesGerant || []) {
    if (!g || g.fait == null) continue;
    const f = Number.isSafeInteger(g.montant) && g.montant > 0 ? g : null;
    faitDe.set(g.fait, faitDe.has(g.fait) && !isDeepStrictEqual(faitDe.get(g.fait), f) ? null : f);
  }
  const f = cfg.paiement_fenetre_jours;
  const horsFenetre = (/** @type {any} */ dateRef, /** @type {any} */ d) => { const j = ecartJ(dateRef, d); return !Number.isFinite(j) || j < -f.avant || j > f.apres; };
  /** M : paiement par un gérant ; les pièces qui partagent un fait forment un groupe (de proche en proche) ; relecture 1 (GRAVE) :
   * chaque fait contrôlé par le solde imprimé (controlee), dépense, débit, du bien de l'acquisition, daté dans la fenêtre depuis la facture
   * @param {string} pc @param {string | null} bien @param {any} dateRef */
  const raisonsGerant = (pc, bien, dateRef) => {
    const groupe = new Set([pc]), faits = new Set();
    for (let fini = false; !fini;) {
      fini = true;
      for (const [cle, xs] of liensDe) for (const x of xs) {
        const fs = x.gerant && Array.isArray(x.gerant.faits) ? x.gerant.faits : [];
        if (groupe.has(cle)) { for (const f of fs) if (!faits.has(f)) { faits.add(f); fini = false; } }
        else if (fs.some((/** @type {any} */ f) => faits.has(f))) { groupe.add(cle); fini = false; }
      }
    }
    // lot A-5a-2a2b (GRAVE 1) : chaque pièce du groupe est une dépense LMNP (ni devis ni avoir) de montant > 0 vérifié, du même bien
    const sain = [...groupe].every((c) => { const p = pieceDe.get(c);
      return !!p && p.domaine === 'lmnp' && TYPES_DEPENSE.includes(p.type) && Number.isSafeInteger(p.montant) && p.montant > 0 && (pieceVerifiee(p) || (pieceLueOcr(p) && groupe.size === 1))
        && !!bien && B.idDe(bienAchat(p)) === bien; });
    /** @type {string[]} */ const r = sain ? [] : [R('paiement-gerant-groupe-non-prouve')];
    const lus = [...faits].map((x) => (faitDe.has(x) ? faitDe.get(x) : null));
    if (lus.some((x) => x == null)) return [...r, R('paiement-gerant-non-lu')];
    if (lus.some((x) => x.controlee !== true || x.classe !== 'depense' || x.sens !== 'debit')) r.push(R('paiement-gerant-non-controle'));
    if (lus.some((x) => !bien || B.idDe(x.bien) !== bien)) r.push(R('paiement-autre-bien'));
    if (lus.some((x) => x.date == null ? moisHorsFenetre(dateRef, x.periode, f) : horsFenetre(dateRef, x.date))) r.push(R('paiement-hors-fenetre'));
    const montants = lus.map((x) => x.montant);
    const memeLien = [...groupe].every((c) => (liensDe.get(c) || []).length === 1 && gerantDuLien((liensDe.get(c) || [])[0]));
    const sp = [...groupe].map((c) => pieceDe.get(c)).reduce((s, p) => (s == null || !p || !Number.isSafeInteger(p.montant) ? null : s + p.montant), /** @type {number | null} */ (0));
    if (!(memeLien && sp != null && sp === sommeSure(montants))) r.push(R('paiement-gerant-different'));
    return r;
  };
  /** paiement par la banque : débits, somme signée = −montant, LMNP hors 108, même bien, fenêtre depuis dateRef, aucune ligne réutilisée
   * @param {string[]} ids @param {number} montant @param {string | null} bien @param {any} dateRef */
  const raisonsBanque = (ids, montant, bien, dateRef) => {
    /** @type {string[]} */ const r = [];
    if (reutilisee(ids)) r.push(R('paiement-ligne-reutilisee'));
    if (ids.some((i) => enDouble.has(i))) r.push(R('banque-ligne-en-double'));
    const ys = ids.map((i) => ligneDe.get(i));
    if (ys.some((y) => !y || !Number.isSafeInteger(y.montant))) return [...r, R('paiement-different')];
    if (ys.some((y) => y.montant >= 0)) r.push(R('paiement-non-debit'));
    else if (ys.reduce((s, y) => s + y.montant, 0) !== -montant) r.push(R('paiement-different'));
    if (ys.some((y) => y.type !== 'lmnp' || commence(y.pcg, [cfg.compte_apport]))) r.push(R('paiement-non-lmnp'));
    // lot A-5a-2a2e (MOYEN) : ligne classée en charge (classe 6, comptes_charge) : jamais la preuve d'un achat immobilisé
    if (ys.some((y) => commence(y.pcg, cfg.comptes_charge))) r.push(R('paiement-ligne-en-charge'));
    if (ys.some((y) => !bien || B.idDe(y.bien) !== bien)) r.push(R('paiement-autre-bien'));
    if (ys.some((y) => horsFenetre(dateRef, y.date))) r.push(R('paiement-hors-fenetre'));
    return r;
  };
  /** factures et pièces candidates d'un débit : même montant, fenêtre, tous les mots du vendeur (dont un distinctif), bien compatible
   * @param {any} l */
  const candidates = (l) => { const v = l.debit - l.credit, bl = BF(l);
    return lmnp.filter((p) => {
      if (p.montant !== v || !dansFenetre(p.date, l.date, cfg.fenetre_jours)) return false;
      const bp = B.idDe(bienAchat(p));
      if (bp && bl && bp !== bl) return false;
      // lot A23d (règle 1) : facture du même jour que l'écriture = un mot distinctif du vendeur, entier dans le libellé, suffit
      return !!vendeurAcquisition(p.vendeur, l.libelle, B, cfg)
        || (p.date === l.date && [...distinctifsVendeur(p.vendeur, B, cfg)].some((m) => ` ${net(l.libelle)} `.includes(` ${m} `)));
    }); };
  const estFacture = (/** @type {any} */ p) => cfg.types_facture.includes(p.type);
  const MI = cfg.mouvements_inverses;
  /** motifs des plateformes : banque.libelle des sources au sens crédit dont le champ dédié (plateformes.champ) vaut true, lus dans leur
   * config (jamais en dur ; lot A-5a-2a2e, FAIBLE : repère lu dans un champ, plus dans le nom de l'intermédiaire), en mots entiers */
  const PL = MI.motifs_loyer.plateformes;
  const plateformes = (req(`../../${PL.fichier}`).sources || [])
    .filter((/** @type {any} */ s) => s && s[PL.champ] === true && s.banque && s.banque.sens === PL.banque_sens && typeof s.banque.libelle === 'string')
    .map((/** @type {any} */ s) => new RegExp(`(?:^| )(?:${s.banque.libelle})(?: |$)`, 'i'));
  /** loyer ou recette de location (lot A-5a-2a2d, GRAVE) : libellé non vide qui porte une plateforme ou un mot de location EN MOTS ENTIERS
   * (lot A-5a-2a2e, MOYEN), aucun mot d'annulation ou de remboursement (cherché en sous-chaîne dans le libellé net sans espaces : 1re relecture « non » du lot A-5a-2a2e), montant différent
   * de l'achat et de la facture @param {any} t @param {any} m @param {number} achat @param {any} facture */
  const loyer = (t, m, achat, facture) => { const n = net(t);
    return typeof t === 'string' && n !== '' && (plateformes.some((x) => x.test(n)) || MI.motifs_loyer.mots.some((/** @type {string} */ x) => motsDans(n, x, false)))
      && !MI.mots_annulation.some((/** @type {string} */ x) => colle(n).includes(colle(x))) && Math.abs(m) !== achat && !(facture && Math.abs(m) === Math.abs(facture.montant)); };
  /**
   * RÈGLE DE PRUDENCE GÉNÉRALE (correction de la 1re relecture « non » du lot A-5a-2a2c ; remplace les cas épars des lots A-5a-2a2 à
   * A-5a-2a2c) : un achat n'est « prouvee » que si AUCUN mouvement inverse n'est possiblement lié. Mouvement inverse : ligne de banque
   * au crédit (ou au montant illisible), fait de gérant au crédit ou négatif, crédit FEC d'un compte 20/21 ou de charge, avoir (type
   * avoir ou montant négatif, tout domaine) ; daté de la date de la facture (sinon de l'achat) moins fenetre_jours jusqu'à fenetre_jours
   * après le 31/12, ou non daté. Écarté SEULEMENT s'il porte un bien lu DIFFÉRENT de celui de l'achat ET aucun mot distinctif du vendeur,
   * même collé, ET hors de la racine 20/21 de l'achat, ET ne nomme pas le bien de l'achat (lot A-5a-2a2d) ; loyers et recettes du même
   * bien classés en produits (mouvements_inverses) écartés s'ils ne portent aucun mot du vendeur ET un motif de loyer, aucun mot
   * d'annulation, un montant différent de l'achat et de la facture (lot A-5a-2a2d) ; totaux du gérant jamais. Raison selon la source.
   * @param {any} l @param {any} facture @param {string | null} bien @param {any} F @returns {string[]}
   */
  function mouvementsInverses(l, facture, bien, F) {
    const debut = facture && dateOk(facture.date) ? facture.date : l.date;
    const porte = (/** @type {any} */ d) => !dateOk(d) || (ecartJ(debut, d) >= -cfg.fenetre_jours && ecartJ(`${an}-12-31`, d) <= cfg.fenetre_jours);
    const vendeur = (/** @type {any} */ t) => vendeurColleDans(t, facture, B, cfg);
    // lot A-5a-2a2d (MOYEN) : un texte qui nomme le bien de l'achat n'est jamais écarté, même classé sur un autre bien
    const ecarte = (/** @type {any} */ bm, /** @type {any} */ t, /** @type {any} */ c) => !!bien && !!bm && bm !== bien && !vendeur(t) && !memeRacine(c, l.compte, cfg)
      && !B.nommes(t).includes(bien);
    const achat = l.debit - l.credit;
    const produit = (/** @type {any} */ bm, /** @type {any} */ t, /** @type {boolean} */ classe, /** @type {any} */ m) => classe && !!bien && bm === bien && !vendeur(t)
      && loyer(t, m, achat, facture);
    /** @type {Set<string>} */ const r = new Set();
    for (const b of lignes || []) {
      // lot A23c : part de carte ventilée dans la fenêtre par sa date de prélèvement OU sa date d'achat (illisible = dedans)
      if (!b || !(porte(b.date) || (b.date_achat != null && porte(b.date_achat)))) continue;
      const m = montantLu(b.montant), bm = B.idDe(b.bien);
      if ((m != null && m <= 0) || ecarte(bm, b.libelle, b.pcg) || produit(bm, b.libelle, m != null && commence(b.pcg, MI.produits_comptes), m)) continue;
      r.add(m == null ? R('remboursement-montant-illisible') : R('remboursement-possible'));
    }
    for (const g of lignesGerant || []) {
      // lot A-5a-2a2d (MOYEN) : totaux du compte rendu (classes de totaux du lecteur gerant.js) jamais des mouvements
      if (!g || !porte(g.date) || MI.classes_totaux_gerant.includes(g.classe)) continue;
      const m = Number.isSafeInteger(g.montant) ? g.montant : null, bm = B.idDe(g.bien);
      // positif : inverse au crédit ; hors débit et crédit (absent, detail, memoire) seulement au nom du vendeur (FAIBLE)
      const inverse = m == null || m < 0 || (m > 0 && (g.sens === 'credit' || (g.sens !== 'debit' && vendeur(g.libelle))));
      if (!inverse || ecarte(bm, g.libelle, null)
        || produit(bm, g.libelle, m != null && m > 0 && MI.produits_classes_gerant.includes(g.classe), m)) continue;
      r.add(R('remboursement-gerant-possible'));
    }
    for (const c of [...F.credits, ...F.charges.filter((/** @type {any} */ x) => x.credit - x.debit > 0)]) {
      if (porte(c.date) && !ecarte(BF.seul(c), c.libelle, c.compte)) r.add(R('contre-passation-possible'));
    }
    // lot A-5a-2a2e (MOYEN) : crédit FEC 758 ou 775 (comptes_credit_vendeur) au nom du vendeur = lié, même règle d'écart
    for (const c of F.exercice.filter((/** @type {any} */ x) => commence(x.compte, MI.comptes_credit_vendeur) && x.credit - x.debit > 0)) {
      if (porte(c.date) && vendeur(c.libelle) && !ecarte(BF.seul(c), c.libelle, c.compte)) r.add(R('contre-passation-possible'));
    }
    for (const p of ps) {
      if (!(cfg.types_avoir.includes(p.type) || (typeof p.montant === 'number' && p.montant < 0)) || !porte(p.date) || ecarte(B.idDe(bienPiece(p)), p.vendeur, null)) continue;
      const proche = !dateOk(p.date) || dansFenetre(p.date, l.date, cfg.fenetre_jours) || (!!facture && dansFenetre(p.date, facture.date, cfg.fenetre_jours));
      r.add(!distinctifsVendeur(p.vendeur, B, cfg).size ? R('avoir-vendeur-inconnu') : proche ? R('avoir-vendeur') : R('avoir-hors-fenetre'));
    }
    return [...r];
  }
  /** autre pièce LMNP du même vendeur (tous ses mots dans le libellé) sans date lisible ou au montant non entier, qui peut être la vraie
   * facture (correction de la 1re relecture du lot A-5a-2a2b, FAIBLE) @param {any} l */
  const similairesIllisibles = (l) => { const v = l.debit - l.credit;
    return ps.filter((p) => p.domaine === 'lmnp' && !!vendeurAcquisition(p.vendeur, l.libelle, B, cfg)
      && (dateOk(p.date) ? !Number.isSafeInteger(p.montant) && dansFenetre(p.date, l.date, cfg.fenetre_jours) : !Number.isSafeInteger(p.montant) || p.montant === v)); };
  return { pieceDe, liensDe, ligneDe, raisonsGerant, raisonsBanque, candidates, estFacture, reutilisee, mouvementsInverses, similairesIllisibles };
}

/** bien d'une acquisition (G1) : libellé et écriture (BF), sinon facture RETENUE ; bien de la facture inconnu = null
 * @param {any} l @param {any} facture @param {any} BF lecteurBienFec @param {any} B */
function bienDe(l, facture, BF, B) {
  // relecture 1 du lot A-5a-2a2 (MOYEN) : libellé qui nomme plusieurs biens = bien inconnu, même avec une facture
  // lot A-5a-6 : libellé ET autres lignes de la même écriture (lecteurBienFec, une seule fonction) ; plusieurs biens = inconnu
  if (BF.nommes(l).length > 1) return null;
  const bl = BF(l);
  if (!facture) return bl;
  const brut = bienAchat(facture);
  if (brut == null) return bl;
  const bp = B.idDe(brut);
  if (!bp && !bienPiece(facture)) return bl; // lot A23d : dossier qui n'est pas celui d'un bien (« commun ») = libellé seul, comme avant
  return bp && (!bl || bl === bp) ? bp : null;
}

/** même montant en charge, sans contre-écriture, avec le nom du bien, un mot distinctif de l'achat ou (correction de la 1re relecture du
 * lot A-5a-2a2b, MOYEN) un mot du vendeur de la facture retenue, court compris @param {any} l @param {any} bien @param {any} F @param {any} B
 * @param {any} cfg @param {any} [retenue] */
function doublesPassages(l, bien, F, B, cfg, retenue = null) {
  const v = l.debit - l.credit;
  const nb = (/** @type {string} */ compte, /** @type {(r: any) => boolean} */ f) => F.charges.filter((/** @type {any} */ r) => r.compte === compte && f(r)).length;
  const motsAchat = [...net(l.libelle).split(' ').filter((m) => m.length >= 4 && !MOTS_METIER.has(m) && !B.noms.has(m)), ...(retenue ? motsDoublePassage(retenue.vendeur, B, cfg) : [])];
  const nomBien = bien ? [.../** @type {Set<string>} */ (B.mots.get(bien) || new Set())] : [];
  // correction de la 1re relecture du lot A-5a-2a2c : mot de 4 lettres ou plus cherché en sous-chaîne dans le libellé sans espaces
  // (« ZORGLUBRENO »), même recherche que mouvementsInverses ; mot plus court en mot entier
  const trouve1 = (/** @type {string} */ m, /** @type {any} */ lib) => (m.replace(/ /g, '').length >= 4 ? net(lib).replace(/ /g, '').includes(m.replace(/ /g, '')) : ` ${net(lib)} `.includes(` ${m} `));
  // lot A-5a-6 : libellé lu tel quel ET abréviations St/Ste développées (B.developpe) : jamais moins de doubles passages trouvés
  const trouve = (/** @type {string} */ m, /** @type {any} */ lib) => trouve1(m, lib) || trouve1(m, B.developpe(lib));
  return F.charges.filter((/** @type {any} */ c) => c.debit - c.credit === v && dansFenetre(c.date, l.date, cfg.fenetre_jours)
    && [...motsAchat, ...nomBien].some((m) => trouve(m, c.libelle))
    && nb(c.compte, (r) => r.debit - r.credit === v) > nb(c.compte, (r) => r.credit - r.debit === v));
}

/** raisons de l'inventaire d'un débit (communes au module et au recalcul du contrôle) ; toute raison globale reprise
 * @param {any} l @param {any} bien @param {any} F @param {any} qp @param {any} B @param {any} cfg @param {any} [retenue] */
function raisonsInventaire(l, bien, F, qp, B, cfg, retenue = null) {
  /** @type {string[]} */ const raisons = [...F.raisons];
  const ke = cleEcriture(l);
  if (l.debit > 0 && l.credit > 0) raisons.push(R('ligne-debit-et-credit'));
  if (!bien) raisons.push(R('bien-inconnu'));
  if (qp.nonFournie) raisons.push(R('quote-part-non-fournie'));
  else if ((bien && qp.ids.has(bien)) || qp.inconnue) raisons.push(R('quote-part-a-prouver'));
  if (!ke) raisons.push(R('ecriture-inconnue'));
  if (ressembleParTexte(l, cfg)) raisons.push(R('ligne-ressemble-a-nouveau'));
  if (ke && F.transferts.has(ke)) raisons.push(R('transfert-entre-immobilisations'));
  // lot A-5a-4 : apport108 = paiement par l'exploitant, jugé après le paiement (apport-paiement-a-prouver), sinon apport-exploitant
  if (ke && F.apports.has(ke) && !F.apport108.has(ke)) raisons.push(R('apport-exploitant'));
  // lot A-5a-4 : ouverture égale à la tolérance près : une ligne qui ressemble à un à-nouveau sous la tolérance n'est pas exclue
  if (F.ouverture.prouve && ressembleANouveau(l, F.an, cfg) && Math.abs(l.debit - l.credit) < /** @type {number} */ (F.ouverture.tolerance)) raisons.push(R('a-nouveau-sous-tolerance'));
  const dbl = doublesPassages(l, bien, F, B, cfg, retenue);
  if (dbl.length) raisons.push(R('double-passage-charge'));
  return { raisons, dbl };
}
/** quote-part : non fournie (undefined) = quote-part-non-fournie ; liste illisible ou bien inconnu = quote-part-a-prouver @param {any} quotePart @param {any} B */
const quoteParts = (quotePart, B) => { const q = Array.isArray(quotePart) ? quotePart : [null];
  return { nonFournie: quotePart === undefined, inconnue: q.some((x) => !B.idDe(x)), ids: new Set(q.map(B.idDe).filter(Boolean)) }; };
const actesDuBien = (/** @type {any[]} */ actes, /** @type {any} */ bien, /** @type {any} */ B) => (actes || []).filter((x) => x && bien && B.idDe(x.bien) === bien);

/**
 * @param {{ an: number, fec: any[] | null, journauxOuverture: string[], lignes?: any[], pieces?: any[], liens?: any[], lignesGerant?: any[],
 *   biens?: any[], quotePart?: string[], actes?: any[], fecComplet?: boolean, relevesCompletsJusquau?: any, comptesRendusCompletsJusquau?: any, sansGerant?: any,
 *   ouverture?: any, preuves?: any, cfg?: any }} e
 *   sansGerant : true seulement si aucune source de gérant n'existe (lot A-5a-4) ; ouverture : fin_lmnp.ouverture de l'exercice (a-nouveaux.js)
 *   fecComplet : true seulement si le FEC de l'exercice est prouvé complet (défaut false = fec-non-complet, comme cessions.js)
 *   relevesCompletsJusquau, comptesRendusCompletsJusquau : date AAAA-MM-JJ jusqu'à laquelle les relevés bancaires (chaînage des soldes,
 *   étape 1) et les comptes rendus des gérants sont prouvés complets ; avant le 31/12 + fenetre_jours, absente ou illisible = raison
 *   (lot A-5a-2a2e)
 *   lignes : lignes de banque classées (id, date, montant signé, pcg, type, bien) ; pieces : pièces rangées (cle) ; liens : base-liens
 *   (piece, ligne | lignes, gerant { source, faits, part }) ; lignesGerant : faits des comptes rendus { fait, montant } ; actes :
 *   acquisitions.actes[an] par défaut
 */
export function acquisitionsLmnp(e) {
  const vide = { total: 0, prouvees: 0, a_prouver: 0, plans_a_prouver: 0 };
  // lot A-5a-2a1b (FAIBLE) : Proxy (révoqué ou non) reconnu AVANT toute lecture : entree-illisible, jamais TypeError
  if (types.isProxy(e)) return { version: VERSION_ACQUISITIONS, an: null, raisons: [R('entree-illisible')], acquisitions: [], comptes: [], compte: vide };
  // correction de la 1re relecture du lot A-5a-2a2b (FAIBLE) : accesseur (qui lève ou non) sur l'objet d'entrée = entree-illisible
  /** @type {any} */ let src;
  try { src = proprietes(e); } catch { return { version: VERSION_ACQUISITIONS, an: null, raisons: [R('entree-illisible')], acquisitions: [], comptes: [], compte: vide }; }
  const { an, fec: fecBrut, journauxOuverture: joBrut, lignes: lignesBrut = [], pieces: piecesBrut = [], liens: liensBrut = [], lignesGerant: gerantBrut = [],
    biens: biensBrut = [], quotePart: qpBrut, actes: actesBrut, preuves, cfg = CFG } = src;
  let { fecComplet = false, relevesCompletsJusquau, comptesRendusCompletsJusquau, sansGerant, ouverture: ouvBrut } = src;
  const base = { version: VERSION_ACQUISITIONS, an };
  if (types.isProxy(fecBrut)) return { ...base, raisons: [R('entree-illisible')], acquisitions: [], comptes: [], compte: vide };
  if (!Array.isArray(fecBrut)) return { ...base, raisons: [R('fec-absent')], acquisitions: [], comptes: [], compte: vide };
  // entrées lues une seule fois (copie figée) ; accesseur ou Proxy = entree-illisible (prudent : rien n'est prouvé)
  let illisible = false;
  const lire = (/** @type {any} */ v, /** @type {any} */ defaut) => { try { return figer(v); } catch { illisible = true; return defaut; } };
  /** @type {any[]} */ let fec = [];
  try { fec = elements(fecBrut); } catch { illisible = true; }
  const journauxOuverture = lire(joBrut, []), biens = lire(biensBrut, []), quotePart = qpBrut === undefined ? undefined : lire(qpBrut, [null]), actes = lire(actesBrut, []);
  const lignes = lire(lignesBrut, []), pieces = lire(piecesBrut, []), liens = lire(liensBrut, []), lignesGerant = lire(gerantBrut, []);
  // M4 et lot A23a : preuves données = complétude (FEC compris : fecComplet reçu ignoré) et ouverture recalculées ici ; preuves ET entrées toutes faites = ambigu (entree-illisible)
  const ambigu = preuves !== undefined && [relevesCompletsJusquau, comptesRendusCompletsJusquau, sansGerant, ouvBrut].some((v) => v !== undefined);
  /** @type {any} */ let detail = null; const pv = preuves === undefined ? null : lire(preuves, null);
  if (preuves !== undefined) ({ relevesCompletsJusquau, comptesRendusCompletsJusquau, sansGerant, ouverture: ouvBrut, fecComplet, completude: detail } = entreesDesPreuves(pv, { an, fec, journauxOuverture }));
  const F = lireFecAcquisitions(fec, journauxOuverture, an, cfg, fecComplet, lire(ouvBrut, null));
  if (ambigu) F.raisons.push(R('entree-illisible'));
  if (illisible) F.raisons.push(R('entree-illisible'));
  // lot A23c : relevés et comptes rendus de TOUS les gérants prouvés complets jusqu'au 31/12 (raison globale, texte « … incomplets
  // jusqu'au JJ/MM ») ; la fenêtre de chaque achat (acquisitions-fenetre.js) doit finir au 31/12 et être couverte par les cartes lues
  const exigee = Number.isSafeInteger(an) && an > 0 && an < 10000 ? `${an}-12-31` : null;
  const couvre = (/** @type {any} */ d) => !!exigee && typeof d === 'string' && dateOk(d) && d >= exigee;
  const jusqua = exigee ? jjmm(exigee) : '31/12 + délai (exercice ou délai illisible)';
  // lot A-5a-4 : aucune source de gérant (sansGerant === true) = aucun compte rendu exigé
  const completude = { exigee, releves: relevesCompletsJusquau ?? null, comptes_rendus: sansGerant === true ? 'sans-gerant' : comptesRendusCompletsJusquau ?? null, textes: /** @type {string[]} */ ([]) };
  if (!couvre(relevesCompletsJusquau)) { F.raisons.push(R('releves-incomplets')); completude.textes.push(`relevés incomplets jusqu'au ${jusqua}`); }
  if (sansGerant !== true && !couvre(comptesRendusCompletsJusquau)) { F.raisons.push(R('comptes-rendus-incomplets')); completude.textes.push(`comptes rendus incomplets jusqu'au ${jusqua}`); }
  const lesActes = Array.isArray(actes) ? actes : ((cfg.actes || {})[String(an)] || []);
  const B = lesBiens(biens), qp = quoteParts(quotePart, B), BF = lecteurBienFec(F.exercice, B, cleEcriture);
  // terrain : somme des débits 211 de l'exercice par bien (comparée à acte × part)
  /** @type {Map<string, number[]>} */ const terrainsDu = new Map();
  // correction de la 1re relecture du lot A-5a-2a2b (report) : somme NETTE des crédits 211 du bien
  for (const l of [...F.debits, ...F.credits]) if (commence(l.compte, cfg.comptes_terrain)) { const b = BF(l); if (b) terrainsDu.set(b, [...(terrainsDu.get(b) || []), l.debit - l.credit]); }
  const P = contextePreuve({ an, pieces, liens, lignes, actes: lesActes, lignesGerant, B, BF, cfg });
  // lot A-5a-4 : comptes suivis de l'entité ouverts pendant l'exercice (contrepartie_exploitant.comptes_suivis, lus en config, jamais en dur)
  const cs108 = (cfg.contrepartie_exploitant || {}).comptes_suivis || {};
  // correction de la 1re relecture (FAIBLE) : id du compte (compta_lignes.compte), jamais le nom de la banque (partagé entre entités)
  const BANQUES = new Set(cs108.fichier ? comptesSuivisEntite(req(`../../${cs108.fichier}`).comptes, cs108.entite, an).map((/** @type {any} */ c) => c.id) : []);
  const ctxF = { an, cfg, lignes, lignesGerant, BANQUES, releves: pv && pv.releves, pieceDe: P.pieceDe, ligneDe: P.ligneDe, o: { dateOk } };
  const cands = new Map(F.debits.map((l) => [l.cle, P.candidates(l)]));
  const factures = new Map(F.debits.map((l) => [l.cle, /** @type {any[]} */ (cands.get(l.cle)).filter(P.estFacture)]));
  const usages = (/** @type {string} */ pc) => [...factures.values()].filter((xs) => xs.some((p) => p.cle === pc)).length;

  const evaluer = (/** @type {any} */ l) => {
    const v = l.debit - l.credit, terrain = commence(l.compte, cfg.comptes_terrain);
    const cs = /** @type {any[]} */ (cands.get(l.cle)), fs = /** @type {any[]} */ (factures.get(l.cle));
    const retenue = !terrain && fs.length === 1 && usages(fs[0].cle) === 1 ? fs[0] : null;
    const bien = bienDe(l, retenue, BF, B);
    const { raisons, dbl } = raisonsInventaire(l, bien, F, qp, B, cfg, retenue);
    const a = { cle: l.cle, source: 'fec', compte: l.compte, date: l.date, montant: v, libelle: l.libelle ?? null, bien, terrain, plan: { ...planDe(l, cfg), ...(terrain ? {} : { duree_usuelle: dureeUsuelle(net(l.libelle), cfg.durees_usuelles, v) }) },
      piece: /** @type {string | null} */ (null), paiement: /** @type {any} */ (null), statut: 'a-prouver', raisons };
    if (retenue && bien && !BF(l) && !bienPiece(retenue)) /** @type {any} */ (a).bien_source = 'dossier';
    if (dbl.length) /** @type {any} */ (a).double_passage = dbl.length === 1 ? dbl[0].cle : null;
    // correction de la 1re relecture du lot A-5a-2a2c : règle de prudence générale (mouvementsInverses), pour tout achat
    raisons.push(...P.mouvementsInverses(l, retenue, bien, F));
    if (P.similairesIllisibles(l).length) raisons.push(R('facture-similaire-illisible'));
    // lot A-5a-4 : paiement par la banque sans aucune raison de paiement, lignes d'un compte suivi de l'entité (contrepartie_exploitant)
    let payeBanque = false;
    const banque = (/** @type {string[]} */ ids, /** @type {number} */ m, /** @type {any} */ d) => { const rb = P.raisonsBanque(ids, m, bien, d); raisons.push(...rb);
      payeBanque = !rb.length && ids.length > 0 && ids.every((i) => { const y = P.ligneDe.get(i); return !!y && typeof y.compte === 'string' && BANQUES.has(y.compte); }); };
    if (terrain) {
      const ac = actesDuBien(lesActes, bien, B);
      if (!ac.length) raisons.push(R('terrain-acte-absent'));
      else if (ac.length > 1 || !acteLu(ac[0])) raisons.push(R('terrain-acte-non-lu'));
      else {
        const t = terrainDe(ac[0]);
        /** @type {any} */ (a).terrain_acte = t; /** @type {any} */ (a).acte = ac[0].fichier;
        // relecture 1 du lot A-5a-2a1 (MOYEN) : SOMME des débits terrain du bien = acte × part, au centime
        // lot A-5a-2a1b (FAIBLE) : une autre ligne 211 de l'exercice sans bien lu peut appartenir à ce bien : pas de concordance
        if ([...F.debits, ...F.credits].some((/** @type {any} */ y) => commence(y.compte, cfg.comptes_terrain) && !BF(y))) raisons.push(R('terrain-ligne-sans-bien'));
        if (sommeSure(/** @type {number[]} */ (terrainsDu.get(/** @type {string} */ (bien))) || []) !== t) raisons.push(R('terrain-ecart-acte'));
        const ids = Array.isArray(ac[0].lignes) ? ac[0].lignes : [];
        if (!ids.length) raisons.push(R('terrain-paiement-absent'));
        else { a.paiement = { lignes: ids, gerant: null }; banque(ids, ac[0].valeur_acte, l.date); }
      }
    } else if (!fs.length) raisons.push(cs.length ? R('piece-non-facture') : R('facture-absente'));
    else if (fs.length > 1) raisons.push(R('plusieurs-factures'));
    else if (!retenue) raisons.push(R('facture-partagee'));
    else {
      a.piece = retenue.cle;
      // correction de la 1re relecture du lot A-5a-2a2b (GRAVE 1) : facture datée dans l'exercice de la ligne (comme ecartsFec)
      if (!String(retenue.date).startsWith(`${an}-`)) raisons.push(R('facture-hors-exercice'));
      let paye = false; // lot A23d (règle 3) : montant OCR admis si le paiement relié ne porte aucune raison
      const xs = P.liensDe.get(retenue.cle) || [];
      if (xs.length > 1) raisons.push(R('plusieurs-liens-paiement'));
      else if (!xs.length) raisons.push(R('paiement-absent'));
      else {
        const ids = idsDuLien(xs[0]), g = gerantDuLien(xs[0]);
        // lot A-5a-2a2c (FAIBLE) : ligne et lignes qui divergent = lien illisible, jamais une des deux prise
        if (lienIllisible(xs[0])) raisons.push(R('paiement-lien-illisible'));
        // relecture 1 du lot A-5a-2a2 (MOYEN) : un lien qui porte des lignes ET un gérant ne dit pas qui a payé
        else if (ids.length && xs[0].gerant) raisons.push(R('paiement-lien-ambigu'));
        else if (ids.length) { a.paiement = { lignes: ids, gerant: null }; banque(ids, v, retenue.date); paye = !P.raisonsBanque(ids, v, bien, retenue.date).length; }
        else if (g) { a.paiement = { lignes: [], gerant: g.source, faits: g.faits }; const rg = P.raisonsGerant(retenue.cle, bien, retenue.date); raisons.push(...rg); paye = !rg.length; }
        else raisons.push(R('paiement-absent'));
      }
      if (!pieceVerifiee(retenue) && !(pieceLueOcr(retenue) && paye)) raisons.push(R('montant-non-verifie'));
    }
    // lot A-5a-4 : contrepartie 108 sans compte de banque au FEC : pas un apport seulement si payé par la banque d'un compte suivi
    const ke = cleEcriture(l);
    if (ke && F.apport108.has(ke) && !payeBanque) raisons.push(R('apport-paiement-a-prouver'));
    /** @type {any} */ (a).fenetre = fenetreAchat(a, ctxF);
    if (/** @type {any} */ (a).fenetre.raison !== null && !raisons.includes(R('releves-incomplets'))) raisons.push(R('releves-incomplets'));
    return a;
  };
  const acquisitions = F.debits.map(evaluer);
  // crédits 20/21 de l'exercice : jamais un achat ; lignes au débit = crédit : jamais rien ; listés à prouver
  for (const l of [...F.credits, ...F.nuls]) {
    const raisons = [...F.raisons, ...(l.debit - l.credit < 0 ? [R('credit-immobilisation')] : []), ...(l.debit > 0 && l.credit > 0 ? [R('ligne-debit-et-credit')] : [])];
    acquisitions.push({ cle: l.cle, source: 'fec', compte: l.compte, date: l.date, montant: l.debit - l.credit, libelle: l.libelle ?? null, bien: BF(l),
      terrain: commence(l.compte, cfg.comptes_terrain), plan: planDe(l, cfg), piece: null, paiement: null, statut: 'a-prouver', raisons });
  }
  // une ligne de banque ne prouve qu'un achat (filet : deux acquisitions sur la même ligne)
  /** @type {Map<string, number>} */ const usage = new Map();
  for (const a of acquisitions) for (const i of new Set((a.paiement && a.paiement.lignes) || [])) usage.set(i, (usage.get(i) || 0) + 1);
  for (const a of acquisitions) {
    if (((a.paiement && a.paiement.lignes) || []).some((/** @type {string} */ i) => /** @type {number} */ (usage.get(i)) > 1) && !a.raisons.includes(R('paiement-ligne-reutilisee'))) a.raisons.push(R('paiement-ligne-reutilisee'));
    // lot A23b : verdict de paiement, après le filet ; ses raisons sont aussi celles de l'achat (seul durcissement)
    /** @type {any} */ (a).verdict_paiement = paiementAchat(a, { an, cfg, F, B, BANQUES, pieceDe: P.pieceDe, ligneDe: P.ligneDe, lignes, lignesGerant, pieces, illisible: illisible || ambigu,
      relevesJusquau: relevesCompletsJusquau, crJusquau: comptesRendusCompletsJusquau, sansGerant, releves: pv && pv.releves,
      o: { net, dateOk, ecartJ, commence, montantLu, motsVendeur, vendeurColleDans, motsDoublePassage, bienPiece } });
    a.statut = a.raisons.length ? 'a-prouver' : 'prouvee';
  }
  // lignes de banque en immobilisation hors achat prouvé ou paiement « prouve-banque » du même compte (acquisitions-banque-prise-1) : rien n'est déduit
  const achats = [...acquisitions];
  for (const b of lignes || []) {
    if (!b || !String(b.date || '').startsWith(`${an}-`) || b.type !== 'lmnp' || !commence(b.pcg, cfg.comptes_immobilisation) || lignePrise(achats, b)) continue;
    const m = Number.isSafeInteger(b.montant) ? -b.montant : null;
    acquisitions.push({ cle: b.id, source: 'banque', compte: b.pcg, date: b.date, montant: /** @type {any} */ (m), libelle: b.libelle ?? null, bien: B.idDe(b.bien),
      terrain: commence(b.pcg, cfg.comptes_terrain), plan: planDe({ compte: b.pcg, libelle: b.libelle }, cfg), piece: null, paiement: { lignes: [b.id], gerant: null },
      verdict_paiement: null, statut: 'a-prouver', raisons: m != null && m < 0 ? [R('banque-non-reliee'), R('banque-credit-immobilisation')] : [R('banque-non-reliee')] });
  }
  const comptes = comparerComptes(acquisitions, F.raisons);
  const n = (/** @type {string} */ s) => acquisitions.filter((x) => x.statut === s).length;
  return { ...base, raisons: F.raisons, completude, journal_ouverture: F.ouverture, acquisitions, comptes, paiements: totauxPaiements(acquisitions),
    compte: { total: acquisitions.length, prouvees: n('prouvee'), a_prouver: n('a-prouver'), plans_a_prouver: acquisitions.filter((x) => x.plan.statut !== 'sourcee').length } };
}

/** comparaison au FEC compte par compte : fec = débits, credits = crédits, appli = prouvées ; égal seulement au centime et sans cause ;
 * somme hors des entiers sûrs = null et montant-hors-bornes @param {any[]} acquisitions @param {string[]} raisonsGlobales */
function comparerComptes(acquisitions, raisonsGlobales) {
  return [...new Set(acquisitions.map((x) => x.compte))].sort().map((c) => {
    const xs = acquisitions.filter((x) => x.compte === c);
    const somme = (/** @type {any[]} */ ys) => sommeSure(ys.map((x) => x.montant));
    const f = somme(xs.filter((x) => x.source === 'fec' && x.montant > 0)), credits = somme(xs.filter((x) => x.source === 'fec' && x.montant < 0));
    const appli = somme(xs.filter((x) => x.statut === 'prouvee'));
    const causes = [...new Set([...raisonsGlobales, ...xs.flatMap((x) => x.raisons), ...(f == null || credits == null || appli == null ? [R('montant-hors-bornes')] : [])])];
    return { compte: c, fec: f, credits, appli, egal: f != null && f === appli && !causes.length, causes };
  });
}

/** composant, durée et source d'une ligne : UNE règle qui convient (plusieurs = à prouver) ; terrain jamais amorti @param {any} l @param {any} cfg */
export function planDe(l, cfg = CFG) {
  const lib = net(l.libelle), terrain = commence(l.compte, cfg.comptes_terrain);
  const rs = (cfg.composants || []).filter((/** @type {any} */ c) => commence(l.compte, c.comptes) && (!c.motif || new RegExp(c.motif).test(lib)));
  const src = cfg.composants_source || {}, srcT = cfg.comptes_terrain_source || {};
  const vide = { composant: null, amortissable: terrain ? false : null, duree_ans: null, source: null, source_lue: false, statut: 'a-prouver' };
  if (!rs.length) return { ...vide, raisons: [R('composant-sans-regle')] };
  if (rs.length > 1) return { ...vide, raisons: [R('composant-plusieurs-regles')] };
  const r = rs[0];
  // terrain : jamais de durée, jamais amorti ; plan sourcé seulement si la source du non-amortissement est lue
  if (terrain || r.amortissable !== true) {
    const lue = srcT.lue === true;
    return { composant: r.id, amortissable: false, duree_ans: null, source: srcT.texte || null, source_lue: lue, statut: lue ? 'sourcee' : 'a-prouver', raisons: lue ? [] : [R('terrain-source-non-lue')] };
  }
  const plan = { composant: r.id, amortissable: true, duree_ans: r.duree_ans ?? null, source: src.texte || null, source_lue: src.lue === true };
  return plan.duree_ans != null && plan.source_lue ? { ...plan, statut: 'sourcee', raisons: [] } : { ...plan, statut: 'a-prouver', raisons: [R('duree-source-non-lue')] };
}

/**
 * Test bloquant (action 23, lots A-5a-2a1 et A-5a-2a2) : RECALCULE le résultat complet depuis les entrées (an, fec, journaux
 * d'ouverture, biens, quote-part, actes, pièces, liens, lignes de banque, faits des gérants) et exige l'égalité stricte avec le
 * résultat fourni (statuts, raisons, pièces, paiements, comptes, totaux, terrain, plans, crédits, lignes de banque, doublons), puis
 * vérifie les invariants : chaque « à prouver » a une raison de la liste fermée, une « prouvee » n'en a aucune ; terrain jamais amorti ;
 * durée seulement avec sa source lue ; clé unique des lignes 20/21. Le résultat est lu une seule fois (copie figée : accesseur ou
 * Proxy = manquement). Rend la liste des manquements (vide = conforme).
 * @param {any} r résultat d'acquisitionsLmnp
 * @param {{ an?: number, fec?: any[] | null, journauxOuverture?: string[], pieces?: any[], lignes?: any[], liens?: any[], lignesGerant?: any[],
 *   biens?: any[], quotePart?: string[], actes?: any[], fecComplet?: boolean, relevesCompletsJusquau?: any, comptesRendusCompletsJusquau?: any, sansGerant?: any,
 *   ouverture?: any, preuves?: any, cfg?: any }} [o]  preuves : voir acquisitions-preuves.js › entreesDesPreuves (M4)
 */
export function controlerAcquisitions(r, o) {
  /** @type {any} */ let x;
  try { x = figer(r); } catch { return ['résultat illisible (accesseur, Proxy ou objet non simple)']; }
  if (!x || typeof x !== 'object' || Array.isArray(x)) return ['résultat absent ou illisible'];
  if (types.isProxy(o)) return ['entrées du contrôle illisibles (Proxy)'];
  /** @type {any} */ let src;
  try { src = proprietes(o); } catch { return ['entrées du contrôle illisibles (accesseur)']; }
  const { an, fec = null, journauxOuverture, pieces, lignes, liens, lignesGerant, biens, quotePart, actes, fecComplet = false, relevesCompletsJusquau, comptesRendusCompletsJusquau, sansGerant, ouverture, preuves, cfg = CFG } = src;
  /** @type {string[]} */ const err = [];
  if (!Number.isSafeInteger(an)) return ['exercice non fourni au contrôle'];
  if (x.an !== an) err.push('exercice du résultat différent de celui du contrôle');
  // M4 : avec des preuves, complétude et ouverture recalculées depuis elles (jamais reprises du résultat ni d'entrées toutes faites)
  const att = acquisitionsLmnp({ an, fec, journauxOuverture, pieces, lignes, liens, lignesGerant, biens, quotePart, actes, fecComplet, relevesCompletsJusquau, comptesRendusCompletsJusquau, sansGerant, ouverture, ...(preuves !== undefined ? { preuves } : {}), cfg });
  err.push(...ecartsAuRecalcul(x, att));
  const cles = att.acquisitions.filter((a) => a.source === 'fec').map((a) => a.cle);
  if (cles.some((c) => typeof c !== 'string' || !c) || new Set(cles).size !== cles.length) err.push('ligne 20/21 du FEC sans clé unique');
  // relecture 1 du lot A-5a-2a2 (FAIBLE) : deux entrées de même clé (pièces, lignes de banque, faits des gérants) = manquement
  for (const [nom, xs, k] of /** @type {[string, any, string][]} */ ([['pièces', pieces, 'cle'], ['lignes de banque', lignes, 'id'], ['faits des gérants', lignesGerant, 'fait']])) {
    let ys; try { ys = figer(xs); } catch { continue; } // illisible : déjà entree-illisible au recalcul
    if (!Array.isArray(ys)) continue;
    const vs = ys.filter((y) => y && typeof y === 'object' && y[k] != null).map((y) => y[k]);
    if (new Set(vs).size !== vs.length) err.push(`${nom} : deux entrées de même clé`);
  }
  // invariants (sur le résultat fourni, identique au recalcul s'il est conforme)
  for (const a of Array.isArray(x.acquisitions) ? x.acquisitions : []) {
    if (!a || typeof a !== 'object') continue;
    const plan = a.plan || {}, rs = Array.isArray(a.raisons) ? a.raisons : [], prs = Array.isArray(plan.raisons) ? plan.raisons : [];
    for (const y of [...rs, ...prs]) if (!(y in cfg.raisons)) err.push(`${a.cle} : raison hors liste fermée (${y})`);
    if (a.terrain && (plan.amortissable !== false || plan.duree_ans != null)) err.push(`${a.cle} : terrain amorti`);
    if (plan.duree_ans != null && (cfg.composants_source || {}).lue !== true) err.push(`${a.cle} : durée sans source lue`);
    if (plan.statut !== 'sourcee' && !prs.length) err.push(`${a.cle} : plan à prouver sans raison`);
    err.push(...ecartsPaiement(a, cfg));
    if (a.statut === 'prouvee') { if (rs.length) err.push(`${a.cle} : prouvée avec des raisons`); continue; }
    if (a.statut !== 'a-prouver') { err.push(`${a.cle} : statut inconnu ${a.statut}`); continue; }
    if (!rs.length) err.push(`${a.cle} : à prouver sans raison`);
  }
  return err;
}
