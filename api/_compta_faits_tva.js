// Lot FCI-32-1 (21/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-32-1.md v1 relu « pro ») : jeu « tva-<entité> » = cases
// de TVA par trimestre (compta/faits/ca3-entite.js), calculé après le jeu « classement-<entité> », depuis ses lignes et preuves,
// les factures émises et les relevés de factures déjà lus en faits (aucun document relu). Exercice antérieur à fec.premierExercice.
import { cleJeu, cleFin } from './_faits.js';
import { calculerCa3, VERSION_CA3, CASES } from '../compta/faits/ca3-entite.js';
import { reglesDe, COLONNES, nomJeuClassement, nomJeuClassementProvisoire, entreeAchats } from '../compta/faits/banque-entite.js';
import { empreinteConfig } from '../compta/faits/classement.js';
import { chiffresSociete } from './_config.js';
import { ecrituresGlDe } from './_compta_journal_entite.js';
import { grandsLivresEnDoute, VERSIONS } from '../compta/faits/pieces-entite.js';
import { liasseLue } from '../compta/faits/liasse-lue.js';

export const nomJeuTva = (/** @type {string} */ entite) => `tva-${String(entite).toLowerCase()}`;

/**
 * @param {number} an @param {string} entite
 * @param {{ faits: any, classement: [string, any], ventes: any[], factures: any[], achats?: any[], maintenant?: Date }} d
 *   achats : factures d'achat lues (lot FCI-32-achats-2, api/_compta_faits_documents.js achatsControles)
 * @returns {Promise<{ ok: boolean, erreur?: string, sansObjet?: string, jeu?: string, parTrimestre?: Record<string, Record<string, number>>, debitsNonAttribues?: number, controle?: { statut: string, ecart: number | null }, ecrites?: number }>}
 */
export async function rangerTvaEntite(an, entite, d) {
  const cfg = reglesDe(entite);
  if (!cfg || !cfg.tva) return { ok: false, erreur: 'entité sans règles de TVA' };
  const societe = chiffresSociete(String(entite).toLowerCase());
  const premier = societe && societe.fec && Number(societe.fec.premierExercice);
  if (premier && an >= premier) return { ok: true, sansObjet: 'exercice tenu par Mon QG : TVA calculée par api/_compta_tva_ventes.js' };
  const [cle, c] = d.classement;
  const lignes = /** @type {any[][]} */ (c.lignes).map((l) => Object.fromEntries(COLONNES.map((k, i) => [k, l[i]])));
  // lot FCI-32-4 : banque de l'exercice suivant (paiement du dernier trimestre) : classement définitif, sinon provisoire ;
  // couverture = jour du dernier relevé lu du compte le moins avancé (provisoire), 31/12 (définitif) ; jamais le drapeau « complet »
  const suivant = await lireSuivant(d.faits, entite, an + 1);
  const ea = entreeAchats(cfg); // lot FCI-32-achats-2 : familles, factures et fournisseurs de l'entrée « achats »
  const achats = ea ? { familles: ea.familles, factures: d.achats || [], fournisseurs: ea.fournisseurs || [] } : null;
  const cabinet = await lireCabinet(d.faits, cfg, entite, an); // lot FCI-32-od-3 : OD de TVA du grand livre du cabinet
  const jeuLiasse = await d.faits.jeuActif(`liasse-${String(entite).toLowerCase()}`, an); // lot FCI-32-5 : liasse de l'exercice seulement
  const liasse = liasseTva(jeuLiasse, `liasse-${String(entite).toLowerCase()}`);
  const r = calculerCa3({ an, lignes, ventes: d.ventes, factures: d.factures, achats, societe, tvaCfg: cfg.tva, horsSuivi: cfg.comptesHorsSuivi || [], relevesComplet: true, // le classement n'est calculé que sur un jeu de relevés complet (api/_compta_faits_releves.js)
    deposee: (cfg.tva.deposees || {})[String(an)] || null, suivant, cabinet, liasse });
  if ('erreur' in r) return { ok: false, erreur: r.erreur };
  const nom = nomJeuTva(entite);
  const contenu = {
    regle: 'cases de TVA par trimestre (base HT, collectée, déductible, crédit reporté, nette due, crédit à reporter, paiement) : collectée à l\'encaissement (facture comptée si toutes ses lignes reliées sont dans le trimestre et Σ = TTC imprimé), déductible = TVA imprimée des frais bancaires reliés à la date du débit, avoir en négatif ; débits fournisseurs reliés aux factures d\'achat lues : TVA imprimée de chaque facture, une fois, à la date du débit si mention « encaissements » lue et nature « services » prouvée, sinon dans « manque » ; à prouver si relevés incomplets, compte hors suivi actif ou ligne bloquante (config › tva) ; statut maximum « a-comparer » sans périodicité lue, nette due et crédit « a-comparer » au plus sans règle d\'arrondi sourcée ; débit d\'une famille de tva.horsChamp (texte officiel obligatoire) : « hors champ ou exonéré possible, non prouvé : nature (texte), pièce en attente », jamais prouvé dans ce lot (bloc hors_champ, statut non-prouve, preuve null), gardé dans « manque » et les causes ; famille des notes de frais (tva.notesFrais) : forme lue dans un ordre fixe (reliée d\'après le document, motif lu en face = forme non lue, sinon libellé lu comme le classement, sans mot repère = forme non lue), indemnité kilométrique sans TVA déductible, note : TVA des tickets en attente ; comparaison_ca3 « à comparer : CA3 introuvable » par trimestre ; déductible à prouver avec la raison « OD du cabinet » (config › tva.odCabinetTextes : grand livre non lu, ou OD hors liquidation avec date et pièce ; grand livre lu sans OD hors liquidation : aucune raison) ; totaux collectée et déductible comparés aux cases 374 et 378 de la liasse lue de l\'exercice (écart appli − liasse et causes possibles sans montant ; comparaison seulement, jamais reprise ni statut relevé ; case non lisible : sa raison, jamais 0) ; liquidation du cabinet = seule pièce OD au code tva.pieceLiquidation, comparée trimestre par trimestre contre la part lue de l\'appli (comparaison_cabinet, montants lu-cabinet jamais repris), paiements du cabinet rattachés à la liquidation payée et appariés au prélèvement de même date et montant ; paiement : débit de famille 5 imprimant la référence du mois de dépôt (config › tva.motifPaiement), rattaché seulement si la périodicité est lue (ses clés gardées dans les preuves de la case, même « à prouver »), montant payé = nette due au centime, « a-comparer » au plus tant que la CA3 déposée n\'est pas lue ; sans périodicité, débits listés « non attribués » ; chaque case garde la valeur de sa part lue, lignes manquantes dans « manque » ; périodicité reconstituée d\'après les prélèvements « 3310CA3 » (« a-comparer ») ; paiement = prélèvements lus du mois qui suit le trimestre, dernier trimestre dans le classement de l\'exercice suivant (définitif, sinon provisoire, couverture par les relevés) ; contrôle annuel au centime : collectée − déductible − crédit d\'ouverture + crédit final = prélèvements rattachés',
    version_code: VERSION_CA3, entite, classement: cle, config_sha: empreinteConfig({ tva: cfg.tva, horsSuivi: cfg.comptesHorsSuivi || [], suivant: suivant ? suivant.cle : null, cabinet: cabinet.source || cabinet.etat, liasse: jeuLiasse && jeuLiasse.valeur ? jeuLiasse.cle : null, ...(ea ? { achats: { familles: ea.familles, fournisseurs: ea.fournisseurs || [] } } : {}) }), ...r
  };
  const actif = await d.faits.jeuActif(nom, an);
  const jeu = /** @type {[string, any]} */ ([cleJeu(nom, an, contenu), contenu]);
  const ecrites = actif && actif.cle === jeu[0] ? 0 : (await d.faits.ajouter([jeu, [cleFin(nom, an, d.maintenant || new Date()), { jeu: jeu[0], version_code: VERSION_CA3, compteurs: r.compteurs, controle: { statut: r.controle_annuel.statut, ecart: r.controle_annuel.ecart } }]])).ecrites;
  const parTrimestre = Object.fromEntries(r.trimestres.map((q) => {
    /** @type {Record<string, number>} */ const n = {};
    for (const k of CASES) { const s = /** @type {any} */ (q.cases)[k].statut; n[s] = (n[s] || 0) + 1; }
    return [`T${q.t}`, n];
  }));
  return { ok: true, jeu: nom, parTrimestre, debitsNonAttribues: r.debits_3310ca3_non_attribues.length, controle: { statut: r.controle_annuel.statut, ecart: r.controle_annuel.ecart }, ecrites };
}

/**
 * Lot FCI-32-5 : cases 2033-D 374 (TVA collectée) et 378 (TVA déductible sur biens et services) du jeu « liasse-<e> » de l'exercice, lu par
 * la règle partagée liasseLue. Case lue = « imprime » avec ses centimes ; sinon sa raison (jamais 0, jamais déduite de l'autre case).
 * Contrôles faux sur d'autres pages : dits (info) sans bloquer. Comparaison seulement (compta/faits/ca3-entite.js).
 * @param {{ cle: string, valeur: any } | null} actif @param {string | null} [nom] nom du jeu (liasse-<e>)
 * @returns {Record<'collectee' | 'deductible', { valeur?: number, raison?: string, source: string | null, case: string, info?: string }>}
 */
export function liasseTva(actif, nom = null) {
  const v = actif && actif.valeur ? actif.valeur : null, l0 = liasseLue(v), source = v && actif ? actif.cle : null;
  // relecture du 28/12/2026 (FAIBLE 1) : jeu absent nommé avec l'entité quand l'appelant la donne
  const l = !v && nom ? { ...l0, raison: String(l0.raison).replace('liasse-<entité>', nom) } : l0;
  const faux = l.lue && (Number(v.nb_erreurs) > 0 || (Array.isArray(v.a_prouver) && v.a_prouver.length > 0)) ? 'contrôles faux sur d\'autres pages de la liasse (pour information, sans bloquer la comparaison)' : null;
  const une = (/** @type {string} */ code) => {
    const id = `2033-D|${code}`;
    if (!l.lue) return { raison: `à comparer : ${v ? `liasse non lue (${l.raison})` : l.raison}`, source, case: id };
    const x = v.cases[id], info = faux ? { info: faux } : {};
    if (!x || x.etat !== 'imprime' || !Number.isInteger(x.centimes)) {
      const pourquoi = !x ? 'case absente' : [x.etat || 'état non lu', x.raison, Number.isInteger(x.centimes) ? null : 'sans centimes'].filter(Boolean).join(' : ');
      return { raison: `à comparer : case ${code} de la liasse lue non lisible (${pourquoi})`, source, case: id, ...info };
    }
    return { valeur: x.centimes, source, case: id, ...info };
  };
  return { collectee: une('374'), deductible: une('378') };
}

/** lot FCI-32-4 : classement de l'exercice suivant pour le paiement du dernier trimestre (définitif, sinon provisoire) */
async function lireSuivant(/** @type {any} */ faits, /** @type {string} */ entite, /** @type {number} */ an) {
  const def = await faits.jeuActif(nomJeuClassement(entite), an);
  const prov = def && def.valeur ? null : await faits.jeuActif(nomJeuClassementProvisoire(entite), an);
  const j = def && def.valeur ? def : prov && prov.valeur ? prov : null;
  if (!j || !Array.isArray(j.valeur.lignes)) return null;
  const lignes = /** @type {any[][]} */ (j.valeur.lignes).map((l) => Object.fromEntries(COLONNES.map((k, i) => [k, l[i]])));
  const comptes = j === def ? null : (j.valeur.provisoire && j.valeur.provisoire.comptes) || [];
  const couvertJusqu = comptes === null ? `${an}-12-31` : comptes.length ? comptes.map((/** @type {any} */ c) => String(c.dernier || '')).sort()[0] || null : null;
  return { cle: j.cle, lignes, couvertJusqu };
}

/**
 * lot FCI-32-od-3 : grand livre du cabinet de l'exercice (jeu gl-<entité>) : un seul document de la version attendue du lecteur,
 * sinon « doute » (plusieurs grands livres) ou « non-lu » (absent, autre version, écritures illisibles). Panne de base : exception.
 */
async function lireCabinet(/** @type {any} */ faits, /** @type {any} */ cfg, /** @type {string} */ entite, /** @type {number} */ an) {
  if (!cfg.tva.odCabinetTextes) return { etat: 'non-lu' };
  const gl = await faits.jeuActif(`gl-${String(entite).toLowerCase()}`, an);
  if (!gl || !gl.valeur) return { etat: 'non-lu' };
  if (grandsLivresEnDoute(gl.valeur)) return { etat: 'doute' };
  if (gl.valeur.version_code !== VERSIONS.gl || !Array.isArray(gl.valeur.docs) || gl.valeur.docs.length !== 1) return { etat: 'non-lu' };
  const ecritures = await ecrituresGlDe(cfg, gl.valeur, faits, { tous: true, piece: true });
  if (!ecritures || !ecritures.length) return { etat: 'non-lu' };
  return { etat: 'lu', source: gl.cle, ecritures, egaux: (gl.valeur.ecritures && gl.valeur.ecritures.egaux) || [] };
}
