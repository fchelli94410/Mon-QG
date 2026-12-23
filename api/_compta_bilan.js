// Onglet « Bilan comptable » de /compta (D64, demandes de Franck du 09/12/2026) : le parcours du bilan de la location meublée en
// 6 étapes (papiers complets, écritures, amortissements, liasse 2031/2033, 2042 C PRO, dépôt), chacune « fait », « à faire »,
// « bloqué » ou « à vérifier » avec la source lue qui le prouve ; le tableau des amortissements par appartement ; le contrôle des
// loyers du registre contre les récapitulatifs des plateformes ; les documents à éditer (pages et opérations EXISTANTES) et la
// façon de les modifier (feuille signée : rectification tracée avec motif, règle V6 de api/_porte.js ; année close mais pas signée :
// dit tel quel, les outils écrivent encore sans motif).
// Rien n'est recalculé ici : chiffres du moteur (chiffresLMNP, etatLMNP de api/_lmnp.js), seules des comparaisons et des sommes
// de lignes lues. Source absente ou douteuse = « à vérifier », jamais un faux « fait ». Montants en centimes.
// Branché par une ligne dans api/_compta_etat.js (vue=comptable). Fonctions pures testées : tests/compta-bilan-comptable.test.js.
import { plateformeDe } from './_lmnp_entrees.js';
import { TOLERANCE_EUROS_CENTIMES } from './_rapprochement.js';
import { eurosFiscaux, valeurFiscale } from './_fiscalite.js';
import { controle2042CPro } from './_controles_compta.js';
import { casesEnVigueur } from './_comparer_cases.js';
import { deduitDe } from './_registre39c.js';
import { anneeDefinitive } from './_porte.js';

// D106 (B3) : « en cours » = rien à corriger, l'année n'est pas finie (écran : « en cours jusqu'au 31/12 »)
export const ETATS = { fait: 'fait', aFaire: 'à faire', bloque: 'bloqué', aVerifier: 'à vérifier', enCours: 'en cours', plusTard: 'plus tard', sansObjet: 'sans objet', attendu: 'attendu' }; // D115 (F5) : « plus tard » = étape pas encore ouverte (après le 31/12) ; D124 : « attendu » = pièce attendue d'un tiers (avis corrigé)
export const euros = (/** @type {number} */ c) => `${(c / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/ /g, ' ')} €`;
export const pluriel = (/** @type {number} */ n, /** @type {string} */ mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
export const dateValide = (/** @type {any} */ d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) && !isNaN(Date.parse(String(d)));
/** @param {string} id @param {string} titre @param {string} etat @param {string} detail @param {string} source */
export const etape = (id, titre, etat, detail, source) => ({ id, titre, etat, detail, source });

/**
 * Les 3 chiffres de l'onglet Papiers (relecture du 09/12, M1) : MÊME calcul que public/compta-papiers.js › papiersListes (le
 * navigateur ne peut pas importer ce fichier serveur, et inversement) ; tests/compta-bilan-comptable.test.js compare les deux sur
 * les mêmes états. d = résumé etat_lmnp (resumeEtatLMNP). null = donnée absente (« à vérifier », jamais 0).
 *  - manquants : cases du catalogue en manque sans débit + relevés manquants (banque.comptesManquants, un par compte et par mois ;
 *    banque.moisManquants sans compte nommé ; mois fini non couvert de banque.generique.mois) + relevés mal lus (banque.nonLus) ;
 *  - doublons : d.doublons au statut « doublon possible » ; - depenses : débits du relevé à justifier.
 * @param {any} d
 */
export function chiffresPapiers(d) {
  d = d && typeof d === 'object' ? d : {};
  const liste = (/** @type {any} */ v) => (Array.isArray(v) ? v : []);
  const b = d.banque && typeof d.banque === 'object' ? d.banque : null, bq = b || {};
  const cases = Array.isArray(d.manquants) ? d.manquants.filter((m) => m && !liste(m.debits).length) : null;
  const nommes = new Set(); let releves = 0;
  for (const c of liste(bq.comptesManquants)) { if (!c || !c.compte) continue; for (const k of liste(c.mois)) { releves++; nommes.add(k); } }
  for (const k of liste(bq.moisManquants)) if (!nommes.has(k)) { releves++; nommes.add(k); }
  const gm = bq.generique && bq.generique.mois && typeof bq.generique.mois === 'object' ? bq.generique.mois : {};
  const lu = String(d.calcule_le || bq.maj || ''), ref = /^\d{4}-\d{2}-\d{2}/.test(lu) ? new Date(lu) : new Date();
  for (const k of Object.keys(gm).filter((x) => /^\d{4}-\d{2}$/.test(x)).sort()) {
    const g = gm[k];
    if (!g || g.couvert !== false || nommes.has(k) || new Date(Number(k.slice(0, 4)), Number(k.slice(5, 7)), 1) > ref) continue;
    releves += Math.max(1, liste(g.nonCouverts).filter(Boolean).length);
  }
  const malLus = liste(bq.nonLus).filter(Boolean).length;
  const manquants = cases && b && Array.isArray(bq.moisManquants) ? cases.length + releves + malLus : null;
  const doublons = Array.isArray(d.doublons) ? d.doublons.filter((x) => x && x.statut === 'doublon possible').length : (d.total && typeof d.total === 'object' ? 0 : null);
  const ligne = (/** @type {any} */ x) => (Array.isArray(x) ? { date: x[0], montant: x[1], libelle: x[2] || '', compte: '' } : x && typeof x === 'object' ? x : null);
  const lignes = (/** @type {any} */ a) => (Array.isArray(a) ? a.map(ligne).filter((x) => x && x.date) : []);
  let aj = null;
  if (Array.isArray(bq.aJustifier)) aj = lignes(bq.aJustifier).filter((x) => !x.sens || x.sens === 'debit').length;
  else if (Array.isArray(bq.aJustifierListe)) aj = lignes(bq.aJustifierListe).filter((x) => !x.sens || x.sens === 'debit').length; // D102 : même liste que Papiers
  else {
    const vus = new Set();
    for (const m of liste(d.manquants)) for (const x of lignes(m && m.debits)) vus.add(x.cle || `${x.compte}|${x.date}|${x.montant}|${x.libelle}`);
    if (vus.size) aj = vus.size;
    else if (Array.isArray(bq.enRetard)) aj = lignes(bq.enRetard).filter((x) => !x.statut || x.statut === 'à justifier').length;
    else aj = Object.keys(bq).length ? 0 : null;
  }
  const vl = bq.voirLmnp && typeof bq.voirLmnp === 'object' && typeof bq.voirLmnp.aJustifier === 'number' ? bq.voirLmnp.aJustifier : null;
  const depenses = aj === 0 && vl != null ? vl : aj;
  return { manquants, doublons, depenses, close: !b && !!d.annee_close };
}

/**
 * D88 (Franck, 09/12/2026 : « dans parcours bilan 2025 il y a du à faire, à vérifier, bloqué, ce n'est pas possible » ; règle « comme un
 * expert-comptable ») : année close dont la liasse corrigée du cabinet est déposée = les 6 étapes « fait », chacune avec la pièce
 * déposée qui le prouve (config/lmnp.json › plaquettesCorrigees.<an>.fichier ; déclaration des revenus : config/perso.json › cases2042).
 * @param {number} an @param {any} close @param {{ fichier: string, luLe?: string }} def @param {any} c2042
 */
function etapesDefinitives(an, close, def, c2042) {
  const src = `liasse corrigée du cabinet « ${String(def.fichier).split('/').pop()} »${def.luLe ? `, lue le ${def.luLe}` : ''}`; // D102 : nom seul
  const cor = c2042 && c2042.corrective, decl = c2042 && (c2042.source || (cor && cor.source));
  const src2042 = decl ? `déclaration des revenus : ${c2042.source || ''}${cor && cor.source ? `${c2042.source ? ' ; ' : ''}corrective : ${cor.source}` : ''}` : src;
  return [
    etape('papiers', 'Papiers complets', ETATS.fait, `Année close : papiers remis au cabinet, plus rien à demander.`, `réglages : année ${an} close`),
    etape('ecritures', 'Registre des recettes et dépenses', ETATS.fait, 'Tenues par le cabinet ; la liasse corrigée fait foi.', src),
    etape('amortissements', 'Amortissements', ETATS.fait, 'Dotations et amortissements reportés : ceux de la liasse corrigée (état de suivi 39 C).', src),
    etape('liasse', 'Déclaration des comptes (liasse 2031 / 2033)', ETATS.fait, 'Liasse corrigée déposée par le cabinet.', src),
    // Relecture (G2) : sans déclaration des revenus lue, 2042 C PRO et dépôt restent « à vérifier » (jamais un faux « fait »)
    decl ? etape('2042cpro', 'Report sur ta déclaration de revenus (2042 C PRO)', ETATS.fait, `Déclarée${cor ? ', puis corrigée (déclaration corrective)' : ''}.`, src2042)
      : etape('2042cpro', 'Report sur ta déclaration de revenus (2042 C PRO)', ETATS.aVerifier, 'Déclaration des revenus de l’année non lue.', 'cases de la déclaration des revenus'),
    decl ? etape('depot', 'Dépôt', ETATS.fait, 'Liasse corrigée établie par le cabinet ; déclaration des revenus déposée.', `${src} ; ${src2042}`)
      : etape('depot', 'Dépôt', ETATS.aVerifier, 'Déclaration des revenus de l’année non lue.', src)
  ];
}

/**
 * Étape 1 « Papiers complets » : les 3 chiffres de l'onglet Papiers (chiffresPapiers, même calcul), donnée absente = « à vérifier ».
 * Lot 49-3 : seule fonction qui l'écrit ; aussi envoyée avec l'état de la page (api/_compta_etat.js), pour que l'Accueil et le Bilan
 * comptable montrent les papiers de la même lecture. Introuvables : dits, jamais redemandés, l'état de l'étape n'en dépend pas.
 * @param {any} papiers résumé etat_lmnp @param {string|null} [papiersErreur]
 */
export function etapePapiers(papiers, papiersErreur = null) {
  const src = 'les 3 chiffres de l’onglet Papiers (papiers manquants, papiers peut-être en double, dépenses sans papier)';
  const faire = (/** @type {string} */ etat, /** @type {string} */ detail) => etape('papiers', 'Papiers complets', etat, detail, src);
  if (!papiers) return faire(ETATS.aVerifier, `État des papiers non lu${papiersErreur ? ` (${papiersErreur})` : ''} : réessaie dans une minute.`);
  const k = chiffresPapiers(papiers);
  const pannes = [...(papiers.erreurs_lecture || []), ...(papiers.sources_non_lues || [])];
  if (pannes.length) return faire(ETATS.aVerifier, `Lecture incomplète (${pannes.length} source${pannes.length > 1 ? 's' : ''} non lue${pannes.length > 1 ? 's' : ''}) : ${pannes.slice(0, 2).join(' ; ')}`);
  const absents = [k.manquants == null ? 'papiers manquants' : '', k.doublons == null ? 'doublons' : '', k.depenses == null ? 'dépenses sans papier' : ''].filter(Boolean);
  const aFaire = [k.manquants ? `${pluriel(k.manquants, 'papier')} manquant${k.manquants > 1 ? 's' : ''}` : '', k.doublons ? `${pluriel(k.doublons, 'papier')} peut-être en double` : '', k.depenses ? `${pluriel(k.depenses, 'dépense')} sans papier` : ''].filter(Boolean);
  // année close : le total compte aussi les papiers à clore (api/_lmnp.js › resumeEtatLMNP), donc « plus demandés » et non « déjà tranchés »
  const n = Number(papiers.total && papiers.total.introuvable) || 0, s = n > 1 ? 's' : '';
  const fin = n ? ` ; ${n} introuvable${s}, ${papiers.annee_close ? `plus demandé${s}` : `déjà tranché${s}`}.` : '.';
  if (aFaire.length) return faire(ETATS.aFaire, aFaire.join(', ') + (absents.length ? ` ; à vérifier : ${absents.join(', ')}` : '') + fin);
  if (absents.length && k.close) return faire(ETATS.aVerifier, `Année close dans les réglages : relevés et papiers ne sont plus demandés ; non recomptés (${absents.join(', ')})${fin}`);
  if (absents.length) return faire(ETATS.aVerifier, `État non reçu : ${absents.join(', ')}${fin}`);
  return faire(ETATS.fait, `Aucun papier manquant, aucun papier en double, aucune dépense sans papier${fin}`);
}

/**
 * Les 6 étapes. Entrées toutes LUES (aucune n'est devinée) :
 * @param {{ an: number, auj: string, close?: any, definitif?: any, papiers?: any, papiersErreur?: string|null, ch?: any, chErreur?: string|null,
 *   signature?: string|null, c2042?: any, preuve?: any, archives?: any, archivesErreur?: string|null, registreChemin?: string }} o
 *  papiers = résumé etat_lmnp (resumeEtatLMNP : comptés par chiffresPapiers comme l’onglet Papiers ; erreurs_lecture, sources_non_lues) ;
 *  ch = chiffresLMNP (registre, liasse, feuille, état 39 C, cumul) ; signature = état de la feuille LMNP (« signée », « à resigner »,
 *  « non signée », api/_signature.js) ; c2042 = config/perso.json › anneeAAAA.cases2042 (cases relues dans la déclaration déposée) ;
 *  preuve = config/lmnp.json › preuvesDepot[an] (accusé de réception de la liasse) ; archives = archivesIR (PDF de la déclaration
 *  des revenus rangé, op archives).
 */
export function etapesBilan({ an, auj, close = null, definitif = null, papiers = null, papiersErreur = null, ch = null, chErreur = null, signature = null, c2042 = null, preuve = null, archives = null, archivesErreur = null, registreChemin = '' }) {
  if (definitif && definitif.fichier) return etapesDefinitives(an, close, definitif, c2042);
  const enCours = String(auj) < `${an + 1}-01-01`; // l'année n'est pas finie : écritures et liasse ne peuvent pas être finales
  const out = [];
  out.push(etapePapiers(papiers, papiersErreur)); // 1. Papiers complets
  // 2. Écritures : registre de l'année (onglets Recettes, Charges), lu et contrôlé par le moteur
  const nomReg = String(registreChemin || (ch && ch.registre) || '').split('/').pop(); // D102 : nom du fichier seul, jamais son chemin
  const srcReg = `registre${nomReg ? ` « ${nomReg} »` : ''} (onglets Recettes, Charges), contrôlé par Mon QG`;
  let e2;
  if (!ch) e2 = etape('ecritures', 'Registre des recettes et dépenses', ETATS.aVerifier, `Registre non lu${chErreur ? ` (${chErreur})` : ''} : réessaie dans une minute.`, srcReg);
  else if (ch.absent) e2 = etape('ecritures', 'Registre des recettes et dépenses', ETATS.bloque, `Registre de l’année introuvable : ${ch.registre || ''}.`, srcReg);
  else if (ch.liasseBloquee) e2 = etape('ecritures', 'Registre des recettes et dépenses', ETATS.bloque, ch.liasseBloquee.join(' ; '), srcReg);
  else if ((ch.erreurs || []).length) e2 = etape('ecritures', 'Registre des recettes et dépenses', ETATS.aFaire, `${pluriel(ch.erreurs.length, 'erreur')} du registre à corriger : ${ch.erreurs.slice(0, 2).join(' ; ')}${ch.erreurs.length > 2 ? '…' : ''}`, srcReg);
  else if ((ch.sourcesNonLues || []).length) e2 = etape('ecritures', 'Registre des recettes et dépenses', ETATS.aVerifier, `Contrôle incomplet : ${ch.sourcesNonLues.slice(0, 2).join(' ; ')}`, srcReg);
  else if (ch.autocontrole && ch.autocontrole.ok === false) e2 = etape('ecritures', 'Registre des recettes et dépenses', ETATS.aFaire, `${pluriel((ch.autocontrole.anomalies || []).length, 'point')} du contrôle automatique à régler (feuille de contrôle).`, srcReg);
  else if (enCours) e2 = etape('ecritures', 'Registre des recettes et dépenses', ETATS.enCours, `Registre sans erreur à ce jour ; l’année se termine le 31/12/${an}.`, srcReg);
  else e2 = etape('ecritures', 'Registre des recettes et dépenses', ETATS.fait, 'Registre lu sans erreur ni point ouvert.', srcReg);
  out.push(e2);
  const amont = e2.etat === ETATS.bloque || e2.etat === ETATS.aVerifier ? e2.etat : null; // les étapes suivantes en dépendent
  const liasse = ch && !ch.absent ? ch.liasse : null;
  // 3. Amortissements : état 39 C (l'amortissement ne crée jamais de déficit), cumul déduit par bien, dates de mise en location
  {
    const src = 'état 39 C calculé par Mon QG (art. 39 C du CGI) depuis le registre : onglets Amortissements, Reports, Immobilisations';
    const e39 = ch && ch.e39;
    if (amont) out.push(etape('amortissements', 'Amortissements', amont, 'Dépend des écritures (étape 2).', src));
    else if (!e39) out.push(etape('amortissements', 'Amortissements', ETATS.aVerifier, 'État 39 C absent des chiffres lus.', src));
    else {
      const constats = ((ch.cumulAmortissements && ch.cumulAmortissements.constats) || []).map((c) => c.detail);
      const dml = ((ch.controles && ch.controles.a_verifier) || []).filter((a) => a.code === 'date_mise_en_location');
      const bloquants = dml.filter((a) => a.bloquant).map((a) => a.detail);
      const prorata = !e39.decide && (e39.total.B || e39.total.C); // D98 : règle décidée = plus « à confirmer »
      if (bloquants.length) out.push(etape('amortissements', 'Amortissements', ETATS.bloque, bloquants.slice(0, 2).join(' ; '), src));
      else if (constats.length || dml.length) out.push(etape('amortissements', 'Amortissements', ETATS.aVerifier, [...constats, ...dml.map((a) => a.detail)].slice(0, 2).join(' ; '), src));
      else if (prorata) out.push(etape('amortissements', 'Amortissements', ETATS.aVerifier, 'Total sûr ; répartition par appartement des amortissements reportés faite au prorata des dotations, à confirmer (question à trancher).', src));
      else if (enCours) out.push(etape('amortissements', 'Amortissements', ETATS.enCours, `Amortissements de l’année calculés à ce jour ; à revoir au 31/12/${an} (achats de l’année).`, src));
      else out.push(etape('amortissements', 'Amortissements', ETATS.fait, 'Dotations, reports et cumul par appartement lus sans écart.', src));
    }
  }
  // 4. Liasse 2031 / 2033 : générée par le moteur depuis le registre ; « fait » = contrôles tous verts ET feuille signée
  let e4;
  {
    const src = 'liasse 2031 / 2033 calculée par Mon QG et feuille de contrôle « Je signe »';
    const rouges = liasse ? (liasse.controles || []).filter((c) => !c.ok).map((c) => c.libelle) : [];
    const f = ch && ch.feuille;
    if (amont) e4 = etape('liasse', 'Déclaration des comptes (liasse 2031 / 2033)', amont, 'Dépend des écritures (étape 2).', src);
    else if (!liasse) e4 = etape('liasse', 'Déclaration des comptes (liasse 2031 / 2033)', ETATS.bloque, 'Liasse non générée : registre illisible.', src);
    else if (rouges.length) e4 = etape('liasse', 'Déclaration des comptes (liasse 2031 / 2033)', ETATS.bloque, `${pluriel(rouges.length, 'contrôle')} rouge${rouges.length > 1 ? 's' : ''} : ${rouges.slice(0, 2).join(' ; ')}`, src);
    // D103 (note de forme du 13/12) : raison dite en mots simples ; le texte du contrôle reste dans la source repliée
    else if (f && f.signable === false) {
      const R = (f.raisons || []).map((r) => String(r).replace(/^contrôle rouge : /, ''));
      // D106 (B4) : le statut à confirmer dit en mots de tous les jours
      const LMP = 'le cabinet doit confirmer si tu es loueur professionnel ou non';
      const simple = [...new Set(R.map((r) => (/LMP impossible à exclure/.test(r) ? LMP : r)))].slice(0, 2);
      e4 = etape('liasse', 'Déclaration des comptes (liasse 2031 / 2033)', ETATS.bloque, simple.length === 1 && simple[0] === LMP ? `Bloqué : ${LMP}.` : `Feuille de contrôle pas encore signable : ${simple.join(' ; ')}.`, `${src} ; détail : ${R.join(' ; ')}`);
    }
    else if (signature === 'signée') e4 = etape('liasse', 'Déclaration des comptes (liasse 2031 / 2033)', ETATS.fait, 'Contrôles verts, feuille de contrôle signée.', src);
    else if (close && !signature) e4 = etape('liasse', 'Déclaration des comptes (liasse 2031 / 2033)', ETATS.aVerifier, 'Année close : la liasse déposée fait foi ; aucune signature dans Mon QG pour cette année.', src);
    else if (signature === null || signature === undefined) e4 = etape('liasse', 'Déclaration des comptes (liasse 2031 / 2033)', ETATS.aVerifier, 'État de la signature non lu.', src);
    else if (enCours) e4 = etape('liasse', 'Déclaration des comptes (liasse 2031 / 2033)', ETATS.aFaire, `Contrôles verts à ce jour ; à relire et signer après le 31/12/${an}.`, src);
    else e4 = etape('liasse', 'Déclaration des comptes (liasse 2031 / 2033)', ETATS.aFaire, signature === 'à resigner' ? 'Un chiffre a changé depuis la signature : relire et signer à nouveau.' : 'Contrôles verts : relire la feuille de contrôle et signer.', src);
  }
  out.push(e4);
  // 5. 2042 C PRO : résultat de la liasse (ligne 7 de la 2031) à reporter en 5NA / 5NY ; déclarée = cases relues dans la déclaration
  let e5;
  {
    const src = `liasse (2031 ligne 7, cases 5NA / 5NY)${c2042 ? ` ; cases déclarées : ${c2042.source || 'déclaration des revenus'}` : ' ; déclaration des revenus pas encore relue'}`;
    const d = liasse && liasse.d2042;
    if (amont) e5 = etape('2042cpro', 'Report sur ta déclaration de revenus (2042 C PRO)', amont, 'Dépend des écritures (étape 2).', src);
    else if (!d) e5 = etape('2042cpro', 'Report sur ta déclaration de revenus (2042 C PRO)', ETATS.bloque, 'Cases non calculées : liasse absente.', src);
    else {
      const aReporter = `bénéfice ${euros(d['5NA'] || 0)} (case 5NA), déficit ${euros(d['5NY'] || 0)} (case 5NY)`; // D103 : en mots, la case entre parenthèses
      const cases = c2042 ? casesEnVigueur(c2042) : null;
      const declare = cases && ('5NA' in cases || '5NY' in cases);
      if (declare) {
        const c = controle2042CPro(liasse.d2031, cases);
        e5 = c.ok ? etape('2042cpro', 'Report sur ta déclaration de revenus (2042 C PRO)', ETATS.fait, `Déclarée et égale à la liasse (${aReporter}).`, src)
          : etape('2042cpro', 'Report sur ta déclaration de revenus (2042 C PRO)', ETATS.bloque, `Écart : ${c.nom}. Correction par une déclaration rectificative.`, src);
      // D106 (B4) : sans les numéros de cases (ils restent dans la feuille de contrôle)
      } else if (e4.etat === ETATS.bloque) e5 = etape('2042cpro', 'Report sur ta déclaration de revenus (2042 C PRO)', ETATS.bloque, `En attente de la liasse (étape 4). À ce jour : bénéfice ${euros(d['5NA'] || 0)}, déficit ${euros(d['5NY'] || 0)}.`, src);
      else e5 = etape('2042cpro', 'Report sur ta déclaration de revenus (2042 C PRO)', ETATS.aFaire, `À reporter sur la déclaration des revenus : ${aReporter}.`, src);
    }
  }
  out.push(e5);
  // 6. Dépôt : accusé de réception de la liasse (config/lmnp.json › preuvesDepot) et PDF de la déclaration des revenus rangé (op archives)
  {
    const src = 'accusé de réception de la liasse ; PDF de la déclaration des revenus rangé dans OneDrive';
    const accuse = preuve && dateValide(preuve.depot) && String(preuve.depot) > `${an}-12-31` ? String(preuve.depot) : null;
    const pdf = archives && Array.isArray(archives.declarations) && archives.declarations.length ? archives.declarations[0] : null;
    const manque = [accuse ? '' : 'accusé de réception de la liasse non lu', pdf ? '' : archives ? 'PDF de la déclaration des revenus non rangé' : `déclaration des revenus non cherchée${archivesErreur ? ` (${archivesErreur})` : ''}`].filter(Boolean);
    const fr = (/** @type {string} */ x) => x.split('-').reverse().join('/');
    if (accuse && pdf) out.push(etape('depot', 'Dépôt', ETATS.fait, `Liasse déposée le ${fr(accuse)} ; déclaration des revenus rangée (${pdf.split('/').pop()}).`, src));
    else if (close) out.push(etape('depot', 'Dépôt', ETATS.aVerifier, `Année close, preuve à ranger : ${manque.join(' ; ')}.`, src));
    else if (e4.etat === ETATS.bloque || e5.etat === ETATS.bloque) out.push(etape('depot', 'Dépôt', ETATS.bloque, 'Bloqué tant que les étapes 4 et 5 le sont.', src));
    else if (e4.etat !== ETATS.fait) out.push(etape('depot', 'Dépôt', e4.etat === ETATS.aVerifier ? ETATS.aVerifier : ETATS.aFaire, 'Après la signature de la liasse (étape 4) : tu déposes toi-même sur impots.gouv (Mon QG n’envoie rien).', src));
    else out.push(etape('depot', 'Dépôt', ETATS.aFaire, `Tu déposes sur impots.gouv ; puis ranger : ${manque.join(' ; ')}.`, src));
  }
  return out;
}

/**
 * Tableau des amortissements par appartement (lu, jamais recalculé) : dotation de l'année, déduite cette année (dotations − C + G,
 * registre 39 C), reportés au début (B) et à la fin (H, art. 39 C), cumul déduit depuis le début du suivi, amortissements comptabilisés
 * au 31/12 de l'année d'avant (cumul d'ouverture de config/lmnp.json, seulement l'année qui suit l'ouverture).
 * @param {any} ch chiffresLMNP @param {any} [ouverture] config/lmnp.json › cumulOuverture (euros)
 */
export function tableauAmortissements(ch, ouverture = null) {
  const e39 = ch && ch.e39;
  if (!e39 || !Array.isArray(e39.biens)) return null;
  const cumul = (ch.cumulAmortissements && ch.cumulAmortissements.parBien) || {};
  const dml = /** @type {Record<string, any>} */ (ch.datesMiseEnLocation || {});
  const ouvAn = ouverture && /^(\d{4})-12-31$/.exec(String(ouverture.au || '')), avecOuv = !!ouvAn && Number(ouvAn[1]) === Number(ch.an) - 1;
  const cts = (/** @type {any} */ x) => (typeof x === 'number' && isFinite(x) ? Math.round(x * 100) : null);
  const lignes = e39.biens.map((/** @type {any} */ b) => {
    const c = cumul[b.nom] || null, o = avecOuv && ouverture.parBien ? ouverture.parBien[b.nom] : null;
    const m = dml[b.nom] || null; // D141 (point 14, L5) : date lue par api/_registre39c.js › datesMiseEnLocationDe (tableau des dotations), jamais devinée
    return { nom: b.nom, miseEnLocation: m && m.date ? m.date : null, miseEnLocationSource: m && m.date ? m.source || null : null, miseEnLocationAVerifier: !!(m && m.date && m.recoupement === 'écart'), dotation: b.dotations, deduite: deduitDe(b), reportDebut: b.B, reportFin: b.H,
      cumulDeduit: c ? c.cumul : null, cumulComplet: !!(c && c.complet), cumulDepuis: c ? c.depuis ?? null : null,
      comptabiliseAvant: o ? cts(o.comptabilise) : null };
  });
  const t = e39.total, net = ch.liasse && ch.liasse.a && ch.liasse.c && ch.liasse.c.brutFin > 0 && !(ch.liasse.erreurs || []).length ? ch.liasse.a.net : null;
  return {
    an: ch.an, lignes,
    total: { dotation: t.dotations, deduite: t.dotations - t.C + t.G, reportDebut: t.B, reportFin: t.H },
    resteAAmortir: net, // 2033-A : valeur nette des immobilisations au 31/12 (brut − amortissements) ; par appartement : non tenu
    prorata: !e39.decide && !!(t.B || t.C),
    sourceB: e39.sourceB,
    ouverture: avecOuv ? ouverture.au : null
  };
}

/**
 * D95 (13/12/2026) : statut fiscal de l'année (LMNP ou LMP), repris tel quel du contrôle L13 du moteur (chiffresLMNP › controles.seuils,
 * api/_controles_compta.js › controlesSeuils, CGI art. 155, IV). Aucun calcul ici. null = contrôle non lu.
 * Année close (liasse déposée) : le statut lu est montré « à confirmer avec le cabinet », jamais « ne pas déclarer » (déjà déposée).
 * @param {any} ch chiffresLMNP @param {boolean} [close]
 */
export function blocStatut(ch, close = false) {
  const s = ch && ch.controles && Array.isArray(ch.controles.seuils) ? ch.controles.seuils : null;
  const c = s && s.find((/** @type {any} */ x) => ['lmnp', 'lmp', 'lmp_a_verifier'].includes(x.code));
  if (!c) return null;
  const statut = c.code === 'lmp' ? 'LMP' : c.code === 'lmnp' ? 'LMNP' : 'à vérifier';
  const texte = close ? String(c.nom || '').replace(/\s*:\s*autre régime, ne pas déclarer en LMNP\s*$/, '') : String(c.nom || '');
  const aConfirmer = statut === 'LMNP' ? null : close ? 'Année déjà déclarée : statut à confirmer avec le cabinet.' : 'À confirmer par le cabinet avant la déclaration.';
  return { statut, ok: !!c.ok, texte, ...(aConfirmer ? { aConfirmer } : {}), seuil: valeurFiscale('statutLoueurMeuble', 'seuilRecettes'),
    regle: `LMP si les loyers meublés du foyer dépassent ${eurosFiscaux('statutLoueurMeuble', 'seuilRecettes')} ET dépassent les autres revenus d\u2019activité (salaires, gérance, BIC, BNC) : CGI art. 155, IV` };
}

/**
 * D95 : prix d'achat hors terrain = composants du FEC, une ligne par bien, repris des recoupements L7 (api/_lmnp_recoupements.js).
 * Source du prix et raison d'un écart lues dans config/lmnp.json › biens (prixAchatSource, composantsEcart). Aucune ligne L7 = null (« à vérifier »).
 * @param {any} ch chiffresLMNP (recoupements de la liasse) @param {any[]} [biens]
 */
export function blocComposants(ch, biens = []) {
  const r = ch && Array.isArray(ch.recoupements) ? ch.recoupements : null;
  if (!r) return null;
  const deB = (/** @type {string} */ n) => (biens || []).find((b) => (b.nomCourt || b.nom) === n) || {};
  const l = r.filter((/** @type {any} */ x) => x.exigence === 'L7' && x.bien).map((/** @type {any} */ x) => {
    const b = deB(x.bien), s = b.prixAchatSource || null;
    return { bien: x.bien, ok: !!x.ok, etat: x.etat, composants: x.composants ?? null, prix: x.prix ?? null, ecart: x.ecart ?? null, texte: String(x.nom || ''),
      raison: (b.composantsEcart && b.composantsEcart.raison) || null, source: s ? String(s.document || '') : null, nature: s ? String(s.nature || 'acte') : null, aConfirmer: s && s.aConfirmer ? String(s.aConfirmer) : null };
  });
  return l.length ? l : null;
}

/**
 * Contrôle des loyers (L16) : pour chaque appartement et chaque plateforme, loyers du registre (recettes comptées de la plateforme,
 * brut) moins commissions notées (onglet Charges, même plateforme, ni Exclu, ni Perso, ni À venir, ni Manquant) = versements du
 * récapitulatif annuel de la plateforme (historique des versements relu, api/_historique_versements.js), au centime (V5).
 * Même règle que le rapprochement des entrées (api/_lmnp_entrees.js, étape 3). Récapitulatif absent ou non lu = « non vérifié ».
 * @param {any} ch chiffresLMNP @param {any[]|null} historiques banque.entrees.historiques (null = pointage non lu)
 * @param {{ nom: string, nomCourt?: string, type?: string }[]} biens config/lmnp.json › biens (nom du dossier → nom du registre)
 */
export function controleLoyers(ch, historiques, biens = []) {
  if (!ch || !Array.isArray(ch.biens)) return null;
  const court = (/** @type {string} */ n) => { const b = biens.find((x) => x.nom === n || x.nomCourt === n); return b ? b.nomCourt || b.nom : n; };
  /** @type {Map<string, { bien: string, plateforme: string, brut: number, commissions: number }>} */
  const reg = new Map();
  const cle = (/** @type {string} */ b, /** @type {string} */ p) => `${b}|${p}`;
  for (const b of ch.biens) {
    for (const r of b.lignesRecettes || []) {
      const pf = plateformeDe(`${r.source || ''} ${r.objet || ''}`);
      if (!pf || !r.compte || r.cloture || typeof r.montant !== 'number') continue; // D260 : écriture de fin d'année hors versements
      const k = cle(b.nom, pf), x = reg.get(k) || { bien: b.nom, plateforme: pf, brut: 0, commissions: 0 };
      x.brut += r.montant; reg.set(k, x);
    }
    for (const c of b.lignesCharges || []) {
      const pf = plateformeDe(`${c.fournisseur || ''} ${c.objet || ''}`);
      if (!pf || !c.date || c.cloture || typeof c.montant !== 'number' || /exclu|perso|venir|manquant/i.test(String(c.traitement || ''))) continue;
      const k = cle(b.nom, pf), x = reg.get(k) || { bien: b.nom, plateforme: pf, brut: 0, commissions: 0 };
      x.commissions += c.montant; reg.set(k, x);
    }
  }
  const an = String(ch.an), lus = (historiques || []).filter((h) => h && String(h.an) === an);
  const sansBien = lus.filter((h) => !h.lu && !h.bien); // rangé mais pas lu, appartement non dit : jamais « pas encore rangé » (M5)
  const lignes = [];
  for (const x of reg.values()) {
    const net = x.brut - x.commissions;
    const h = lus.filter((y) => y.plateforme === x.plateforme && court(y.bien) === x.bien);
    const base = { bien: x.bien, plateforme: x.plateforme, brut: x.brut, commissions: x.commissions, registre: net };
    const lu = h.find((y) => y.lu);
    if (lu) {
      const ecart = net - lu.totalHistorique;
      lignes.push({ ...base, recapitulatif: lu.totalHistorique, ecart, etat: Math.abs(ecart) <= TOLERANCE_EUROS_CENTIMES ? 'ok' : 'ecart', fichier: lu.chemin });
    } else if (h.length) lignes.push({ ...base, recapitulatif: null, ecart: null, etat: 'non vérifié', raison: `récapitulatif rangé mais pas lu : ${h[0].raison || 'illisible'}`, fichier: h[0].chemin });
    else if (sansBien.some((y) => y.plateforme === x.plateforme)) { const y = sansBien.find((z) => z.plateforme === x.plateforme); lignes.push({ ...base, recapitulatif: null, ecart: null, etat: 'non vérifié', raison: `récapitulatif rangé mais pas lu : ${y.raison || 'appartement du fichier introuvable'}`, fichier: y.chemin }); }
    else lignes.push({ ...base, recapitulatif: null, ecart: null, etat: 'non vérifié', raison: historiques ? `récapitulatif pas encore rangé (nom attendu : « ${an} - ${x.plateforme} - Historique des versements », dossier de l’appartement)` : 'pointage bancaire de l’année non lu : récapitulatifs non relus' });
  }
  // récapitulatif lu sans aucune ligne de cette plateforme au registre : écart = tout le récapitulatif
  for (const y of lus.filter((y) => y.lu && !reg.has(cle(court(y.bien), y.plateforme)))) {
    lignes.push({ bien: court(y.bien), plateforme: y.plateforme, brut: 0, commissions: 0, registre: 0, recapitulatif: y.totalHistorique, ecart: -y.totalHistorique, etat: y.totalHistorique ? 'ecart' : 'ok', fichier: y.chemin });
  }
  lignes.sort((a, b) => a.bien.localeCompare(b.bien) || a.plateforme.localeCompare(b.plateforme));
  return { an: ch.an, lignes, ecarts: lignes.filter((l) => l.etat === 'ecart').length, nonVerifies: lignes.filter((l) => l.etat === 'non vérifié').length };
}

/**
 * Documents à éditer (pages et opérations EXISTANTES de Mon QG, rien de nouveau côté serveur) et façon de les modifier.
 * verrou = feuille signée (signature:lmnp:AAAA, seule clé lue par api/_porte.js) : toute modification = rectification tracée (V6).
 * Année close dans les réglages (anneesCloses) sans signature : rien n'est verrouillé, l'écran le dit.
 * @param {number} an @param {{ close?: any, signee?: boolean, definitif?: boolean, registre?: string, anEnCours?: number|null }} o
 */
export function documentsBilan(an, { close = null, signee = false, definitif = false, registre = '', anEnCours = null } = {}) {
  const a = encodeURIComponent(String(an));
  // D88 : année définitive (liasse corrigée déposée) = signée : verrou V6 actif, aucun bloc « Modification » ni outil d'édition
  // à l'écran (Franck, 09/12 22 h 05 : « je n'ai pas compris ») ; les pièces du cabinet sont listées à part (documentsCabinet).
  // remarque 8 de Franck (09/12 22 h 05) : sur une année définitive, ni ce bloc ni la phrase « Ces pages s'ouvrent sur l'année en cours… »
  if (definitif) return { docs: [], verrou: true, rectification: null, absents: [] };
  const verrou = !!signee; // seule la signature verrouille (api/_porte.js › verrouPeriode lit signature:lmnp:AAAA) ; anneesCloses n'est pas lu par la porte
  // D107 (K1) : titres et sous-titres en mots simples (bloc « Documents de l'année ») ; id = la ligne où l'écran joint la pièce téléchargeable
  // de même nature (api/_lmnp_pieces.js : liasse, amortissements, 2042) ; numéro de formulaire gardé seulement s'il est le nom officiel
  const docs = [
    // D108 (L9) : plus de ligne « Papiers de l'année » : c'est l'onglet Papiers (menu et étape 1 du parcours, bouton « Aller aux papiers »)
    { id: 'registre', etape: 'ecritures', titre: 'Registre des recettes et dépenses', detail: 'Loyers, dépenses, achats à amortir', lien: '/lmnp?o=chiffres', modifier: `Registre OneDrive${registre ? ` « ${registre.split('/').pop()} »` : ''} (onglets Recettes, Charges), ou le demander à Claude` },
    { id: 'amortissements', etape: 'amortissements', titre: 'Amortissements par appartement', detail: 'Part déduite chaque année et part reportée', lien: '/lmnp?o=declaration', modifier: 'Onglets Amortissements, Immobilisations et Reports du registre, ou le demander à Claude ; répartition par appartement : à décider avec Claude' },
    { id: 'liasse', etape: 'liasse', titre: 'Liasse fiscale (2031 et 2033)', detail: 'Préparée par l’appli à partir du registre', lien: '/lmnp?o=declaration', modifier: 'Jamais à la main : corriger le registre (étapes 2 et 3), la liasse se régénère ; bilan 2033-A : onglet « Bilan N » du registre' },
    { id: 'feuille', etape: 'liasse', titre: 'Feuille de contrôle et « Je signe »', detail: 'Cases à recopier sur impots.gouv avec leur pièce', lien: '/lmnp', modifier: 'Se recalcule seule ; un chiffre changé annule la signature (à resigner)' },
    { id: 'd2042', etape: '2042cpro', titre: 'Déclaration 2042 C PRO', detail: 'Cases à reporter et impôt estimé avec ta tranche', lien: '/lmnp?o=impot', modifier: 'Reprise de la liasse ; cases déclarées relues dans la déclaration des revenus' },
    { id: 'planb', etape: 'depot', titre: 'Mode d’emploi sans l’appli', detail: 'Cases et pièces en un fichier', lien: `/api/home?op=planb&decl=lmnp&an=${a}`, modifier: 'Téléchargé à la demande, toujours à jour du registre' }
    // D109 (M6) : plus de ligne « Tableau d'avancement de l'année » : elle redit le parcours ; la page /suivi reste ouverte depuis « Mes comptes » (public/comptes.js)
  ];
  // Relecture du 09/12 (G3) : ce que fait VRAIMENT la porte d'écriture (api/_porte.js, règle V6) : verrou après la signature seulement.
  const rectification = signee
    ? `Feuille ${an} signée : toute modification est une rectification tracée : une nouvelle version avec un motif écrit (10 caractères au moins), l’ancienne reste visible. Claude demande ce motif avant tout changement.`
    : close ? `Année ${an} close dans les réglages, mais pas encore signée dans Mon QG : les changements s’écrivent encore sans motif (le verrou vient avec la signature de la feuille de contrôle).` : null;
  // M6 : /lmnp ne lit pas l'année dans son adresse (public/lmnp.js) : ses pages s'ouvrent sur l'année en cours (gardé hors année définitive)
  const noteAnnee = anEnCours != null && Number(anEnCours) !== Number(an) ? `Ces pages s’ouvrent sur l’année en cours (${anEnCours}) : choisis ${an} en haut de chacune. Le mode d’emploi sans l’appli, lui, est celui de ${an}.` : null;
  return { docs, verrou, rectification, ...(noteAnnee ? { noteAnnee } : {}), absents: [] }; // D66 : le FEC est produit par Mon QG (pièces de l'année, api/_lmnp_pieces.js)
}

/** Délai de lecture : au-delà, la source est « à vérifier » (la fonction du serveur est coupée à 55 s, api/_lib.js avantCoupure). */
export const DELAI_MS = 40000;
/**
 * D74 (Franck, 09/12/2026 : « je ne vois pas le bilan ni la déclaration … on a ceux de Fideliance, il faut les ajouter ») : année
 * close = documents définitifs DU CABINET, listés avec les pièces de l'année : la liasse et le bilan corrigés (config/lmnp.json ›
 * plaquettesCorrigees.<an>.fichier, lien OneDrive lu) et la déclaration corrective (config/perso.json › annee<an>.cases2042.corrective,
 * PDF seulement sur impots.gouv : pas de lien, source dite). Année ouverte : rien (les pièces sont produites par Mon QG).
 * @param {number} an @param {{ close: any, lmnp: any, perso: any, lien: (chemin: string) => Promise<string|null> }} o
 */
export async function documentsCabinet(an, { close, lmnp, perso, lien }) {
  if (!close) return [];
  /** @type {any[]} */ const out = [];
  const pc = ((lmnp || {}).plaquettesCorrigees || {})[an];
  if (pc && pc.fichier) {
    let url = null; try { url = await lien(pc.fichier); } catch { url = null; }
    const nom = String(pc.fichier).split('/').pop();
    out.push({ id: 'cabinet-bilan', titre: `Bilan et liasse ${an} du cabinet (version corrigée)`, lien: url, cabinet: true,
      format: url ? 'PDF dans OneDrive' : `PDF introuvable dans OneDrive : « ${nom} »`, source: `réglages : liasse corrigée ${an}${pc.luLe ? `, lue le ${pc.luLe}` : ''}` });
  }
  const c = ((perso || {})[`annee${an}`] || {}).cases2042 || null;
  const cor = c && c.corrective;
  if (c && (cor || c.source)) {
    out.push({ id: 'cabinet-2042', titre: `Déclaration de revenus ${an}${cor ? ' (corrective)' : ''}`, lien: null, cabinet: true,
      format: 'pas de lien : PDF sur l’espace particulier impots.gouv (voir la source)', source: String((cor && cor.source) || c.source) });
  }
  return out;
}

export const avecDelai = (/** @type {Promise<any>} */ p, /** @type {number} */ ms) => { let t; return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error('lecture trop longue')), ms); })]).finally(() => clearTimeout(t)); };

/**
 * Vue « comptable » de /api/compta-etat (une ligne dans api/_compta_etat.js). Location meublée : parcours complet ; autres entités :
 * rien de calculé (l'écran garde ses liens). Copie datée gardée comme les autres vues (D43, D52). Lecture seule.
 * @param {string} s entité @param {URLSearchParams} q @param {any} [deps] tests : at, chiffres, etat, resume, signature, archives, ce, config, auj, delaiMs
 */
export async function etatBilan(s, q, deps = {}) {
  // D114 (lot F3) : société à l'IS (type lu en config, jamais par le nom) : parcours en 8 étapes (etatBilanSociete)
  const typeS = s !== 'lmnp' ? await (await import('./_compta_etat.js')).typeEntite(s, deps) : null;
  if (typeS === 'societeIS') return (await import('./_compta_bilan_societe.js')).etatBilanSociete(s, q, deps); // fichier à part (plafond de 700 lignes)
  // D124 (lot P2) : perso (« foyer ») : parcours de la déclaration de revenus en 7 étapes (api/_compta_bilan_perso.js)
  if (typeS === 'foyer') return (await import('./_compta_bilan_perso.js')).etatBilanPerso(s, q, deps);
  if (s !== 'lmnp') return { entite: s, parcours: null, message: 'Parcours en 6 étapes : d’abord pour la location meublée.' };
  const ce = deps.ce || (await import('./_copie_ecran.js'));
  const L = deps.lmnp || (await import('./_lmnp.js'));
  const cfg = deps.config || (await import('./_config.js'));
  const auj = deps.auj || L.aujourdhuiParis();
  const an = Number(q.get('an')) || Number(auj.slice(0, 4));
  const cle = ce.cleCopie('compta-bilan', s, String(an));
  if (q.get('copie') === '1') return ce.copieLue(cle);
  const closes = cfg.LMNP.anneesCloses || {}, close = closes[an] || null;
  const at = deps.at !== undefined ? deps.at : await (await import('./_tri.js')).jetonServeur('Files.Read.All offline_access');
  if (!at) return { entite: s, an, erreur: 'Connexion OneDrive indisponible : reconnecte Outlook dans Mon QG.' };
  const ms = deps.delaiMs || DELAI_MS;
  const [rch, ret] = await Promise.allSettled([
    avecDelai((deps.chiffres || L.chiffresLMNP)(at, { an }), ms),
    avecDelai((deps.etat || L.etatLMNP)(at, { an }), ms) // copie de 5 min du moteur : déjà lue par l'onglet Accueil
  ]);
  const ch = rch.status === 'fulfilled' ? rch.value : null, chErreur = rch.status === 'rejected' ? String(rch.reason && rch.reason.message || rch.reason) : null;
  const etat = ret.status === 'fulfilled' ? ret.value : null, papiersErreur = ret.status === 'rejected' ? String(ret.reason && ret.reason.message || ret.reason) : null;
  const papiers = etat ? (deps.resume || L.resumeEtatLMNP)(etat) : null;
  let signature = null;
  if (ch && ch.feuille) {
    try { const f = await (deps.signature || (async (/** @type {any} */ x) => (await import('./_signature.js')).avecSignature(x, 'lmnp', an)))(ch.feuille); signature = (f && f.signature && f.signature.etat) || null; } catch { signature = null; }
  }
  let archives = null, archivesErreur = null;
  try { archives = await avecDelai((deps.archives || (async () => (await import('./_declaration_archives.js')).archivesIR(at, an, { calendrier: cfg.CALENDRIER, aujourdhui: auj })))(), ms); } catch (e) { archivesErreur = String(/** @type {any} */ (e).message || e); }
  const persoAn = cfg.PERSO && cfg.PERSO[`annee${an}`];
  const preuve = (cfg.LMNP.preuvesDepot || {})[String(an)] || null;
  // null = pointage non lu (« pointage non lu ») ; [] seulement si le pointage a été lu et ne cite aucun récapitulatif (M5)
  const ent = etat && etat.pointage && etat.pointage.juge && etat.pointage.juge.entrees;
  const historiques = ent && Array.isArray(ent.historiques) ? ent.historiques : null;
  const chOk = ch && !ch.absent ? ch : null;
  const def = anneeDefinitive(cfg.LMNP, an); // D88 : liasse corrigée déposée = année signée (même règle que la porte V6)
  if (def && signature !== 'signée') signature = 'signée';
  const amortB = chOk ? tableauAmortissements(chOk, cfg.LMNP.cumulOuverture) : null, statutB = chOk ? blocStatut(chOk, !!close || !!def) : null;
  const S = deps.simulations || (await import('./_simulations.js'));
  // D102 (audit du 13/12, chiffre « à vérifier ») : année signée, le tableau vient du registre et la liasse du cabinet fait foi (D74) :
  // le total reporté LU dans la liasse (état 39 C, colonne H) et l'écart avec le registre sont donnés, jamais recalculés à l'écran.
  // relecture (M6) : une seule lecture, celle de fiscalDefinitif (api/_compta_etat.js › amortReportesCumul, centimes)
  let hCab = null;
  if (def) { try { const FD = await (await import('./_compta_etat.js')).fiscalDefinitif(an, { configLmnp: cfg.LMNP, configPerso: cfg.PERSO || {} }); const v = FD && FD.fiscalDefinitif && FD.fiscalDefinitif.amortReportesCumul; hCab = typeof v === 'number' ? v : null; } catch { hCab = null; } }
  if (amortB && amortB.total && hCab != null) amortB.cabinet = { reportFin: hCab, ecart: typeof amortB.total.reportFin === 'number' ? amortB.total.reportFin - hCab : null };
  const out = {
    entite: s, an, close: close ? String(close) : null, lu_le: (chOk && chOk.maj) || null, ...(def ? { definitif: true } : {}),
    etapes: etapesBilan({ an, auj, close, definitif: def, papiers, papiersErreur, ch, chErreur, signature, c2042: persoAn && persoAn.cases2042, preuve, archives, archivesErreur }),
    amortissements: amortB,
    loyers: chOk ? controleLoyers(chOk, historiques, cfg.LMNP.biens || []) : null,
    statut: statutB, // D95
    composants: chOk ? blocComposants(chOk, cfg.LMNP.biens || []) : null, // D95
    simulations: chOk ? { micro: S.simulationMicro(chOk, cfg.LMNP.biens || [], (cfg.FISCALITE || {}).microBIC), cfe: S.cfeAnnee(chOk),
      plusValue: S.departPlusValue(chOk, cfg.LMNP.biens || [], amortB, statutB, cfg.FISCALITE || {}) } : null, // D96 (point 5)
    plans: (await import('./_compta_plan_amortissement.js')).resumePlans(cfg.LMNP.immobilisations, cfg.LMNP.biens || []), // D97 (point 6)
    documents: documentsBilan(an, { close, signee: signature === 'signée', definitif: !!def, registre: (ch && ch.registre) || '', anEnCours: Number(auj.slice(0, 4)) }),
    pieces: (deps.pieces || (await import('./_lmnp_pieces.js'))).piecesAnnee(an, auj), // D66 : pièces produites par Mon QG (liens), comparaison lue à part
    piecesCabinet: await documentsCabinet(an, { close, lmnp: cfg.LMNP, perso: cfg.PERSO, lien: deps.lien || (async (/** @type {string} */ c) => {
      const J = await import('./_jsonsur.js'); const m = await avecDelai(J.g(at, J.cheminApi(c) + '?$select=webUrl'), ms); return (m && m.webUrl) || null; }) })
  };
  const complet = chOk && etat && !chErreur && !papiersErreur && !(chOk.sourcesNonLues || []).length;
  if (complet) await ce.copieGardee(cle, out);
  return out;
}
