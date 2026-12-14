// D114 (lot F3, 14/12/2026) : onglet « Bilan comptable » d'une société à l'IS, sorti de api/_compta_bilan.js (plafond de 700 lignes,
// tests/garde-fous.test.js) lors de la relecture du 14/12. Mêmes états et mêmes aides que la location meublée (api/_compta_bilan.js).
import { ETATS, euros, pluriel, dateValide, etape, DELAI_MS, avecDelai } from './_compta_bilan.js';
import { anneesClosesSociete, resultatSociete } from './_compta_tresorerie_societe.js';
import { tvaSociete } from './_societes_suivi.js';
import { balanceVersComptes } from './_liasse_is.js';
import { rapprocherTVA } from './_tva_declarations.js';

// ---------- D114 (lot F3, 14/12/2026) : société à l'IS (typeCompta « societeIS ») ----------
// Parcours du bilan en 8 étapes (docs/DECISIONS.md D114, plan FCI § 2.4), même forme que la location meublée : état parmi ETATS,
// phrase courte (10 mots au plus), source lue dans le dépliant « Sources ». Rien n'est recalculé : décision signée, grand livre et
// liasse du cabinet (réglages de la société), declarationSociete (api/_liasse_is.js : écritures, FEC, TVA, déficits, greffe) et
// l'état des papiers (etat_gestion, comme l'onglet Papiers). Année close = décision d'affectation signée lue (anneesClosesSociete,
// même règle que les onglets Accueil et Résultats) : étapes « fait » avec la pièce du cabinet, sauf le dépôt au greffe sans
// certificat lu (« à vérifier », même règle que D88). Aucune pièce lue = jamais « fait ». Relecture F3 (D114) : année « établie par le
// cabinet » (liasse lue, décision signée pas lue) = mêmes règles, approbation « à vérifier » (« En retard » après l'échéance) ;
// TVA « fait » seulement avec les déclarations chargées et égales ; clôture « fait » seulement avec les écritures de fin d'année lues.
const TITRES_SOC = {
  papiers: 'Papiers et relevés de banque',
  ecritures: 'Registre des écritures', // D115 (F5, B5) : le FEC va dans « Fichiers pour le cabinet »
  coupure: 'Clôture : chaque dépense rangée dans la bonne année',
  tva: 'TVA',
  is: 'Impôt sur les sociétés',
  liasse: 'Déclaration des comptes',
  approbation: 'Approbation des comptes et affectation du résultat',
  greffe: 'Dépôt des comptes au greffe'
};
const jjmmaaaa = (/** @type {string} */ d) => String(d || '').slice(0, 10).split('-').reverse().join('/');
/** Nom du PDF cité dans une source (dossier retiré, D102), sinon null. @param {any} s */
const nomPdf = (s) => { const m = /([^/]*?\.pdf)/i.exec(String(s || '').split(' ; ')[0]); return m ? m[1].trim() : null; };
/** Chemin OneDrive complet d'un PDF cité en tête d'une source (pour le lien), sinon null. @param {any} s */
const cheminPdf = (s) => { const m = /^(.*?\.pdf)/i.exec(String(s || '').split(' ; ')[0]); return m && m[1].includes('/') ? m[1].trim() : null; };
const centimes = (/** @type {any} */ v) => (typeof v === 'number' && isFinite(v) ? Math.round(v * 100) : null);
/** @param {any} cfg */
const organeDe = (cfg) => { const o = cfg && cfg.approbation && cfg.approbation.organe; return o === 'associeUnique' ? 'de l’associé unique' : o === 'associes' ? 'des associés' : o === 'ago' ? 'de l’assemblée des associés' : null; };
/** @param {string} id @param {string} etat @param {string} detail @param {string} source */
const etapeSoc = (id, etat, detail, source) => etape(id, TITRES_SOC[/** @type {keyof typeof TITRES_SOC} */ (id)], etat, detail, source);

/** Échéance d'approbation de l'année an (réglages : approbation › echeance « MM-JJ »), AAAA-MM-JJ, sinon null. @param {any} cfg @param {number} an */
const echeanceApprobation = (cfg, an) => { const e = cfg && cfg.approbation && cfg.approbation.echeance; return /^\d{2}-\d{2}$/.test(String(e || '')) && dateValide(`${an + 1}-${e}`) ? `${an + 1}-${e}` : null; };

/** Étape 8 (toutes années) : dossier du greffe des réglages et dépôt LU (config › greffe › depotsLus). @param {any} cfg @param {number} an @param {boolean} close */
function etapeGreffe(cfg, an, close) {
  const g = cfg && cfg.greffe;
  if (!g) return etapeSoc('greffe', ETATS.aVerifier, 'Règle du greffe absente des réglages.', 'réglages de la société : bloc « greffe » absent');
  // D119 (C2, T-2) : état « sans objet » (gris), plus « fait » ; raison et source des réglages
  if (g.depotObligatoire === false) {
    const raison = [g.raison, g.source].filter((x) => String(x || '').trim()).join(' (') + (g.raison && g.source ? ')' : '');
    return raison ? etapeSoc('greffe', ETATS.sansObjet, `${(g.forme || 'société').charAt(0).toUpperCase()}${(g.forme || 'société').slice(1)} : pas de dépôt des comptes.`, `réglages de la société (greffe › depotObligatoire : non) : ${raison}`)
      : etapeSoc('greffe', ETATS.aVerifier, 'Dépôt non obligatoire : raison absente des réglages.', 'réglages de la société : greffe › depotObligatoire sans raison ni source');
  }
  const lu = g.depotsLus && g.depotsLus[String(an)];
  const indice = !!(lu && lu.etat === 'indice'); // relecture F3 (FAIBLE 4) : un indice n'est pas un dépôt lu
  const src = lu && lu.source ? `${indice ? 'indice' : 'dépôt lu'} : ${lu.source}` : `réglages de la société (greffe) : ${g.source || 'dépôt dans le mois qui suit l’approbation'}`;
  if (lu && lu.source && !indice && lu.certificat && dateValide(lu.date)) return etapeSoc('greffe', ETATS.fait, `Comptes déposés le ${jjmmaaaa(lu.date)}.`, `${src} ; certificat : ${lu.certificat}`);
  if (indice) return etapeSoc('greffe', ETATS.aVerifier, 'Certificat de dépôt au greffe à fournir.', /* D115 (F5, B10) : plus de « probable » */ `${src} ; à fournir : certificat de dépôt (infogreffe.fr, espace de la société)`);
  if (lu && lu.source) return etapeSoc('greffe', ETATS.aVerifier, 'Certificat de dépôt du greffe pas encore reçu.', src);
  if (close) return etapeSoc('greffe', ETATS.aVerifier, 'Aucune preuve de dépôt lue.', `${src} ; à fournir : certificat de dépôt (infogreffe.fr, espace de la société)`);
  // relecture F3 (FAIBLE 8) : délai lu dans les réglages, jamais une valeur par défaut
  const d = g.delaiDepot || {}, ok = (/** @type {any} */ v) => typeof v === 'number' && v > 0;
  const vaut = g.depotVautApprobation === true ? ` ; le dépôt des comptes signés${g.approbationAvant ? ` avant le ${String(g.approbationAvant).split('-').reverse().join('/')}` : ''} vaut approbation${g.depotVautApprobationNote ? ` (${g.depotVautApprobationNote})` : ''}` : '';
  if (!ok(d.mois) || !ok(d.moisEnLigne)) return etapeSoc('greffe', ETATS.aVerifier, 'Délai de dépôt au greffe absent des réglages.', `${src} ; à fournir dans les réglages : greffe › delaiDepot (mois, moisEnLigne)${vaut}`);
  return etapeSoc('greffe', ETATS.aFaire, 'Déposer les comptes au greffe après l’approbation.', `${src} ; délai : ${d.mois} mois après l’approbation (${d.moisEnLigne} en ligne)${vaut}`);
}

/**
 * Année close (décision signée lue) ou établie par le cabinet (liasse de l'année lue, décision signée pas lue, relecture F3 MOYEN 1) :
 * chaque étape « fait » seulement avec une pièce lue dans les réglages ; sinon « à vérifier » avec ce qu'il faut fournir.
 * rapprochementTVA = rapprocherTVA (déclarations de TVA chargées comparées aux comptes), null = pas lu.
 * @param {number} an @param {any} cfg @param {{ auj: string, rapprochementTVA?: any }} o
 */
function etapesSocieteClose(an, cfg, { auj, rapprochementTVA = null }) {
  const dec = ((cfg.approbation && cfg.approbation.decisionsLues) || {})[String(an)] || null;
  const signee = !!anneesClosesSociete(cfg)[an];
  const gl = cfg.liasse && cfg.liasse.annees && cfg.liasse.annees[String(an)];
  const balance = gl && Array.isArray(gl.balance) && gl.balance.length ? gl.balance : null;
  const lia = cfg[`annee${an}`] || null, liasseLue = lia && lia.source ? lia : null;
  const srcGL = balance ? `grand livre ${an} du cabinet « ${nomPdf(gl.source) || 'grand livre'} » (soldes de chaque compte)` : `grand livre ${an} absent des réglages`;
  const srcLiasse = liasseLue ? `liasse ${an} du cabinet (2065 / 2033) « ${nomPdf(liasseLue.source) || liasseLue.source} », lue` : `liasse ${an} du cabinet (2065 / 2033) absente des réglages`;
  const out = [];
  out.push(balance ? etapeSoc('papiers', ETATS.fait, 'Grand livre du cabinet lu.', srcGL)
    : etapeSoc('papiers', ETATS.aVerifier, 'Grand livre du cabinet pas lu.', srcGL));
  if (!balance) out.push(etapeSoc('ecritures', ETATS.aVerifier, 'Grand livre du cabinet pas lu.', srcGL));
  else if (!signee) out.push(etapeSoc('ecritures', ETATS.aVerifier, 'Grand livre lu, décision signée pas lue pour comparer.', `${srcGL} ; à fournir : décision d’approbation ${an} signée, pour comparer son résultat au grand livre`));
  else {
    const R = resultatSociete({ an, cfg }); // même contrôle que l'onglet Résultats : décision signée = grand livre
    if (!R.controle || !R.controle.egal) out.push(etapeSoc('ecritures', ETATS.aVerifier, 'Grand livre différent de la décision signée.', `${srcGL} ; ${(R.aVerifier || []).map((x) => `${x.texte} : ${x.detail}`).join(' ; ')}`));
    else out.push(etapeSoc('ecritures', ETATS.fait, 'Comptes tenus par le cabinet, égaux à la décision.', `${srcGL} ; résultat du grand livre égal au centime à la décision signée (${dec.source})`));
  }
  // relecture F3 (MOYEN 3) : « fait » seulement si les écritures de fin d'année sont lues (source)
  const cp = gl && gl.coupure;
  if (!balance) out.push(etapeSoc('coupure', ETATS.aVerifier, 'Grand livre du cabinet pas lu.', srcGL));
  else if (cp && String(cp.source || '').trim()) out.push(etapeSoc('coupure', ETATS.fait, 'Écritures de fin d’année du cabinet lues.', `écritures de fin d’année lues ligne par ligne : ${nomPdf(cp.source) || cp.source}`));
  else out.push(etapeSoc('coupure', ETATS.aVerifier, 'Écritures de fin d’année pas lues.', `${srcGL} ; à fournir : écritures de fin d’année ${an} (factures non parvenues, charges d’avance) lues dans le grand livre`));
  // relecture F3 (MOYEN 2) : comptes 445 = balance ne prouve rien seul ; « fait » = déclarations chargées et égales (même règle que l'année ouverte)
  const T = balance ? tvaSociete(cfg, /** @type {any} */ (balanceVersComptes(balance).comptes)) : null;
  const nonAss = cfg.tva && cfg.tva.assujettie === false ? rapprocherTVA(cfg, null, [], { an }) : null;
  const RT = nonAss || rapprochementTVA;
  const ptsT = (/** @type {any} */ x) => ((x && x.points) || []).map((/** @type {any} */ p) => `${p.titre}${p.detail ? ` : ${p.detail}` : ''}`).join(' ; ');
  if (!T) out.push(etapeSoc('tva', ETATS.aVerifier, 'Grand livre du cabinet pas lu.', srcGL));
  else if (!T.ok) out.push(etapeSoc('tva', ETATS.aVerifier, 'Comptes de TVA à vérifier.', `${srcGL} ; ${ptsT(T)}`));
  else if (RT && RT.etat === 'non_assujettie') out.push(etapeSoc('tva', ETATS.fait, 'Pas soumise à la TVA (confirmé).', `${srcGL} : aucun compte de TVA mouvementé ; ${String((cfg.tva.confirmationSIE || {}).source || '')}`));
  else if (RT && RT.etat === 'non_assujettie_a_confirmer') out.push(etapeSoc('tva', ETATS.aVerifier, 'Pas soumise à la TVA : à confirmer aux impôts.', `${srcGL} : aucun compte de TVA mouvementé ; ${ptsT(RT)}`));
  else if (RT && RT.etat === 'egal') out.push(etapeSoc('tva', ETATS.fait, 'Déclarations de TVA égales aux comptes.', `${srcGL} : comptes 445 en ordre ; déclarations de TVA ${an} chargées dans Mon QG, égales aux comptes`));
  else if (RT && RT.etat !== 'inconnu') out.push(etapeSoc('tva', ETATS.aVerifier, 'Écart entre déclarations et comptes de TVA.', `${srcGL} ; ${ptsT(RT)}`));
  else out.push(etapeSoc('tva', ETATS.aVerifier, `Copies des déclarations de TVA ${an} à ajouter (à vérifier).`, 'comptes 445 du grand livre en ordre ; à fournir : les déclarations de TVA de l’année'));
  const F = liasseLue && liasseLue.fiscal, rf = F ? centimes(F.resultat) : null, imp = F ? centimes(F.impot) : null;
  if (rf === null) out.push(etapeSoc('is', ETATS.aVerifier, 'Résultat fiscal de la liasse pas lu.', srcLiasse));
  else out.push(etapeSoc('is', ETATS.fait, `${imp === 0 ? 'Aucun impôt : résultat' : 'Résultat'} fiscal ${rf < 0 ? '−' : ''}${euros(Math.abs(rf))}.`, `${srcLiasse} : résultat fiscal (2033-B)${imp === null ? '' : `, impôt ${euros(imp)}`}`));
  out.push(liasseLue ? etapeSoc('liasse', ETATS.fait, 'Déclaration établie par le cabinet et lue.', srcLiasse) : etapeSoc('liasse', ETATS.aVerifier, 'Liasse du cabinet pas lue.', srcLiasse));
  const org = organeDe(cfg);
  if (signee) out.push(etapeSoc('approbation', ETATS.fait, `Décision${org ? ` ${org}` : ''} signée${dateValide(dec.date) ? ` le ${jjmmaaaa(dec.date)}` : ' (date non lue)'}.`, String(dec.source)));
  else {
    const ech = echeanceApprobation(cfg, an), retard = !!(ech && String(auj) > ech);
    const src = `${ech ? `échéance : ${jjmmaaaa(ech)}` : 'échéance absente des réglages'} (${String((cfg.approbation && cfg.approbation.source) || 'réglages de la société : approbation')}) ; à fournir : décision${org ? ` ${org}` : ''} signée (approbation des comptes ${an} et affectation du résultat)`;
    out.push(etapeSoc('approbation', ETATS.aVerifier, retard ? 'En retard : décision signée pas lue, à fournir.' : 'Décision signée pas lue : à fournir.', src));
  }
  out.push(etapeGreffe(cfg, an, true));
  return out;
}

/** Année établie par le cabinet (relecture F3, MOYEN 1) : liasse de l'année lue (config › annee<an> › source), décision signée pas lue. @param {any} cfg @param {number} an */
export const anneeEtablieSociete = (cfg, an) => !!(cfg && !anneesClosesSociete(cfg)[an] && cfg[`annee${an}`] && String(cfg[`annee${an}`].source || '').trim());

/**
 * Les 8 étapes d'une société à l'IS. Entrées toutes LUES :
 * @param {{ an: number, auj: string, cfg: any, decl?: any, declErreur?: string|null, papiers?: any, papiersErreur?: string|null, rapprochementTVA?: any }} o
 *  cfg = réglages de la société (config/<id>.json) ; decl = declarationSociete (api/_liasse_is.js) de l'année, null = pas lue ;
 *  papiers = état etat_gestion (même lecture que l'onglet Papiers), null = pas lu ; rapprochementTVA = déclarations de TVA chargées
 *  comparées aux comptes (rapprocherTVA), année close ou établie seulement, null = pas lues.
 */
export function etapesBilanSociete({ an, auj, cfg, decl = null, declErreur = null, papiers = null, papiersErreur = null, rapprochementTVA = null }) {
  // année close (même règle que les onglets Accueil et Résultats) ou établie par le cabinet (liasse de l'année lue) : pièces du cabinet
  if (cfg && (anneesClosesSociete(cfg)[an] || anneeEtablieSociete(cfg, an))) return etapesSocieteClose(an, cfg, { auj, rapprochementTVA });
  const enCours = String(auj) < `${an + 1}-01-01`;
  // année pas finie : rien de manquant = « en cours » ; manque ou panne = « à vérifier » ; année finie : manque = « à faire »
  // D115 (F5, B2) : papiers manquants et écritures à corriger = « à faire » même en cours d’année (plus de variable « ouvert »)
  const out = [];
  // 1. Papiers et relevés : mêmes nombres que l'onglet Papiers (etat_gestion) et relevés lus (écritures de l'année)
  {
    const src = `onglet Papiers (papiers attendus, relevés manquants, dépenses sans papier)${decl && decl.releves && decl.releves.jusquau ? ` ; relevés de banque lus jusqu’au ${jjmmaaaa(decl.releves.jusquau)} (compte lu le moins loin)` : ''}`;
    if (!papiers) out.push(etapeSoc('papiers', ETATS.aVerifier, 'État des papiers pas lu.', `${src}${papiersErreur ? ` ; ${papiersErreur}` : ''}`));
    else {
      const b = papiers.banque || {}, n = (/** @type {any} */ v) => (Array.isArray(v) ? v.length : typeof v === 'number' ? v : 0);
      const releves = (Array.isArray(b.comptesManquants) ? b.comptesManquants : []).reduce((a, x) => a + n(x && x.mois), 0);
      const manque = n(papiers.total && papiers.total.manque), aJ = n(b.aJustifier), pannes = n(papiers.erreurs_lecture);
      const parts = [releves ? `${pluriel(releves, 'relevé')} manquant${releves > 1 ? 's' : ''}` : '', manque ? `${pluriel(manque, 'papier')} manquant${manque > 1 ? 's' : ''}` : '', aJ ? `${pluriel(aJ, 'dépense')} sans papier` : ''].filter(Boolean);
      if (pannes) out.push(etapeSoc('papiers', ETATS.aVerifier, `${pluriel(pannes, 'fichier')} pas lu${pannes > 1 ? 's' : ''} : à regarder.`, `${src} ; ${(papiers.erreurs_lecture || []).slice(0, 2).join(' ; ')}`));
      else if (parts.length) out.push(etapeSoc('papiers', ETATS.aFaire, `${parts.join(', ')}.`, src)); // D115 (F5, B2) : la vraie chose à faire, même en cours d'année
      else out.push(etapeSoc('papiers', enCours ? ETATS.enCours : ETATS.fait, enCours ? 'Rien ne manque à ce jour.' : 'Papiers et relevés complets.', src));
    }
  }
  // 2. Écritures et FEC : écritures de l'année (relevés lus, ou FEC du cabinet), erreurs, opérations à classer, conformité du FEC
  const srcDecl = decl && decl.source ? `${decl.source.type === 'fec' ? 'FEC du cabinet' : decl.source.type === 'balance' ? 'balance des réglages' : 'écritures tirées des relevés par Mon QG'} « ${decl.source.nom || ''} »` : 'écritures de l’année (déclaration de la société)';
  let e2;
  if (!decl) e2 = etapeSoc('ecritures', ETATS.aVerifier, 'Écritures de l’année pas lues.', `${srcDecl}${declErreur ? ` ; ${declErreur}` : ''}`);
  else if (decl.absent || decl.nonLu || decl.erreur) e2 = etapeSoc('ecritures', ETATS.aVerifier, 'Écritures de l’année introuvables ou illisibles.', `${srcDecl} ; ${decl.raison || decl.alerte || decl.erreur || ''}`);
  else {
    const err = [...(decl.erreurs || []), ...((decl.annuel && decl.annuel.bloquants) || [])];
    const ac = (decl.releves && Array.isArray(decl.releves.aClasser) ? decl.releves.aClasser.length : 0);
    const fecOk = decl.annuel && decl.annuel.fec ? decl.annuel.fec.ok : null;
    // D115 (F5, B2, B6) : erreurs et opérations à ranger dites ensemble (ce sont deux choses), « à faire »
    // D117 (B-2) : une seule erreur de forme connue = dite en mots courts (lue dans le texte de l'erreur, rien déduit)
    const motErr = err.length === 1 ? motsErreur(err[0]) : null;
    const quoi = [err.length ? `${pluriel(err.length, 'erreur')} à corriger${motErr ? ` : ${motErr}` : ''}` : '', ac ? `${pluriel(ac, 'opération')} à ranger` : ''].filter(Boolean).join(', ');
    if (err.length || ac) e2 = etapeSoc('ecritures', ETATS.aFaire, `${quoi.charAt(0).toUpperCase()}${quoi.slice(1)}.`, `${srcDecl}${err.length ? ` ; ${err.slice(0, 3).join(' ; ')}` : ''}`);
    else if (enCours) e2 = etapeSoc('ecritures', ETATS.enCours, 'Écritures tirées des relevés, sans erreur.', `${srcDecl}${fecOk ? ' ; FEC conforme au contrôle de Mon QG' : ''}`);
    else if (fecOk === true || decl.source.type === 'fec') e2 = etapeSoc('ecritures', ETATS.fait, decl.source.type === 'fec' ? 'FEC du cabinet lu sans erreur.' : 'FEC de l’année complet et conforme.', srcDecl);
    else e2 = etapeSoc('ecritures', ETATS.aVerifier, 'FEC de l’année à contrôler.', `${srcDecl} ; ${(decl.annuel && decl.annuel.fec && decl.annuel.fec.raison) || 'contrôle du FEC non fait'}`);
  }
  out.push(e2);
  const amont = !decl || decl.absent || decl.nonLu || decl.erreur ? 'Dépend des écritures (étape 2).' : null;
  // 3. Coupure et clôture : reprise au 1er janvier des écritures de fin d'année d'avant (D111), écritures de fin d'année à passer
  {
    const c = decl && decl.coupure;
    const src = c ? `reprise au 1er janvier ${an} des écritures de fin ${an - 1} lues dans le grand livre du cabinet${c.source ? ` (${nomPdf(c.source) || c.source})` : ''} : ${(c.repris || []).length} compte(s) repris${(c.nonRepris || []).length ? ` ; pas repris : ${c.nonRepris.map((/** @type {any} */ x) => `${x.compte} (${x.raison || 'à vérifier'})`).join(' ; ')}` : ''} ; écritures de fin ${an} : à passer après le 31/12/${an}` : `écritures de fin d’année (factures non parvenues, charges d’avance, intérêts courus)`;
    if (amont) out.push(etapeSoc('coupure', ETATS.aVerifier, amont, src));
    else if (!c) out.push(etapeSoc('coupure', ETATS.aVerifier, 'Écritures de fin d’année : pas encore contrôlées.', `${src} ; ${srcDecl}${decl.source && decl.source.type !== 'tenue' ? ' : ce fichier ne dit pas si les écritures de fin de l’année d’avant ont été reprises au 1er janvier' : ''}`));
    else if ((c.nonRepris || []).length || (c.erreurs || []).length) out.push(etapeSoc('coupure', ETATS.aVerifier, 'Reprise du 1er janvier incomplète : voir la source.', `${src}${(c.erreurs || []).length ? ` ; ${c.erreurs.join(' ; ')}` : ''}`));
    else out.push(etapeSoc('coupure', enCours ? ETATS.enCours : ETATS.aFaire, 'Reprise du 1er janvier faite ; fin d’année à passer.', src));
  }
  // 4. TVA : comptes 445 = postes (balance) et déclarations chargées comparées aux écritures (rapprocherTVA)
  {
    const T = decl && decl.suivi && decl.suivi.tva, R = decl && decl.annuel && decl.annuel.tva;
    const pts = [...((T && T.points) || []), ...((R && R.points) || [])].map((/** @type {any} */ x) => `${x.titre}${x.detail ? ` : ${x.detail}` : ''}`);
    const src = `comptes de TVA (445) de l’année et déclarations de TVA chargées dans Mon QG${pts.length ? ` ; ${pts.slice(0, 3).join(' ; ')}` : ''}`;
    if (amont) out.push(etapeSoc('tva', ETATS.aVerifier, amont, src));
    else if (!T || !R) out.push(etapeSoc('tva', ETATS.aVerifier, 'Suivi de la TVA pas lu.', src));
    else if (R.etat === 'non_assujettie') out.push(etapeSoc('tva', ETATS.fait, 'Pas soumise à la TVA (confirmé).', src));
    else if (R.etat === 'non_assujettie_a_confirmer') out.push(etapeSoc('tva', ETATS.aVerifier, 'Pas soumise à la TVA : à confirmer aux impôts.', src));
    else if (T.ok === false) out.push(etapeSoc('tva', ETATS.aVerifier, 'Comptes de TVA à vérifier.', src));
    else if (R.etat === 'egal') out.push(etapeSoc('tva', enCours ? ETATS.enCours : ETATS.fait, 'Déclarations de TVA égales aux comptes.', src));
    else if (R.etat === 'inconnu') out.push(etapeSoc('tva', ETATS.aVerifier, 'Copies des déclarations de TVA à ajouter (à vérifier).', src)); // D115 (F5, I5) ; D117 (B-1) : « ajouter » une copie, pas « déposer » aux impôts
    else out.push(etapeSoc('tva', ETATS.aVerifier, 'Écart entre déclarations et comptes de TVA.', src));
  }
  // 5. IS : déficits des années d'avant suivis (S3) ; impôt calculé par la liasse après le 31/12
  {
    const D = decl && decl.suivi && decl.suivi.deficits;
    const src = `déficits des années d’avant (réglages, liasses du cabinet)${D && (D.points || []).length ? ` ; ${D.points.slice(0, 3).map((/** @type {any} */ x) => `${x.titre}${x.detail ? ` : ${x.detail}` : ''}`).join(' ; ')}` : ''} ; impôt de l’année : calculé avec la liasse (étape 6)`;
    if (amont) out.push(etapeSoc('is', ETATS.aVerifier, amont, src));
    else if (!D) out.push(etapeSoc('is', ETATS.aVerifier, 'Suivi des déficits pas lu.', src));
    else if (D.ok === false) out.push(etapeSoc('is', ETATS.aVerifier, 'Pertes des années passées à reporter : à vérifier.', src));
    else out.push(etapeSoc('is', enCours ? ETATS.enCours : ETATS.aFaire, enCours ? 'Résultat de l’année pas encore arrêté.' : 'Impôt à calculer avec la liasse.', src));
  }
  // 6 à 8 : après la fin de l'année
  // D115 (F5, B2, B4) : en cours d'année, les étapes 6 à 8 ne sont pas encore ouvertes : « plus tard », avec la date
  out.push(etapeSoc('liasse', enCours ? ETATS.plusTard : ETATS.aFaire, enCours ? `Après le 31/12/${an} : déclaration préparée par l’appli.` : 'Relire la feuille de contrôle, puis déposer.', `liasse 2065 / 2033 calculée par Mon QG depuis les écritures et feuille de contrôle (page de la société) ; ${srcDecl}`));
  const ap = cfg && cfg.approbation, org = organeDe(cfg), ech = echeanceApprobation(cfg, an);
  out.push(ech && org ? etapeSoc('approbation', enCours ? ETATS.plusTard : ETATS.aFaire, String(auj) > ech ? `En retard : décision ${org}, échéance ${jjmmaaaa(ech)}.` : `Décision ${org} avant le ${jjmmaaaa(ech)}.`, String(ap.source || 'réglages de la société (approbation)'))
    : etapeSoc('approbation', enCours ? ETATS.plusTard : ETATS.aFaire, 'Approuver les comptes et décider de l’affectation.', 'réglages de la société : règle d’approbation incomplète (organe ou échéance absents)'));
  const g8 = etapeGreffe(cfg, an, false);
  out.push(enCours && g8.etat === ETATS.aFaire ? { ...g8, etat: ETATS.plusTard } : g8);
  return out;
}

/** Résumé d'une année close : résultat de la décision signée et lignes LUES dans la liasse du cabinet (absentes = non montrées). @param {number} an @param {any} cfg */
export function resumeSocieteClose(an, cfg) {
  const dec = cfg && cfg.approbation && cfg.approbation.decisionsLues && cfg.approbation.decisionsLues[String(an)];
  const r = dec ? centimes(dec.resultat) : null;
  if (r === null) return null;
  const lia = cfg[`annee${an}`] || null, F = (lia && lia.fiscal) || {}, B = (lia && lia.bilan) || {};
  const L = [
    ['reintegre', 'Ajouté pour l’impôt (charges non déductibles)', F.reintegre], ['deduit', 'Retiré pour l’impôt (déjà imposé)', F.deduit === undefined ? undefined : -F.deduit],
    ['resultatFiscal', 'Résultat fiscal', F.resultat], ['impot', 'Impôt sur les sociétés', F.impot],
    ['deficitsAvant', 'Pertes des années d’avant encore déductibles (au 1er janvier)', F.deficitsAvant], ['capitauxPropres', 'Capitaux propres à la fin de l’année', B.capitauxPropres]
  ].filter(([, , v]) => typeof v === 'number' && isFinite(v)).map(([id, libelle, v]) => ({ id: String(id), libelle: String(libelle), montant: /** @type {number} */ (centimes(v)) }));
  const R = resultatSociete({ an, cfg });
  return { an, resultat: r, source: String(dec.source || ''), date: dec.date || null, controleGrandLivre: R.controle ? R.controle.egal : null,
    liasse: lia && lia.source && L.length ? { source: `${nomPdf(lia.source) || lia.source} (liasse du cabinet, lue)`, lignes: L } : null };
}

/**
 * Vue « comptable » d'une société à l'IS. Année close : rien n'est relu sur OneDrive (pièces du cabinet dans les réglages) ;
 * année ouverte : declarationSociete et état des papiers lus en même temps, chacun avec un délai (panne = « à vérifier »).
 * @param {string} s @param {URLSearchParams} q @param {any} deps tests : configSociete, at, declaration, papiers, ce, auj, delaiMs, lien
 */
export async function etatBilanSociete(s, q, deps = {}) {
  const ce = deps.ce || (await import('./_copie_ecran.js'));
  const cfg = deps.configSociete || (await import('./_config.js')).chiffresSociete(s);
  if (!cfg) return { entite: s, erreur: 'chiffres de la société absents de la configuration' };
  const auj = deps.auj || (await import('./_lmnp.js')).aujourdhuiParis();
  const an = Number(q.get('an')) || Number(auj.slice(0, 4));
  const cle = ce.cleCopie('compta-bilan', s, String(an));
  if (q.get('copie') === '1') return ce.copieLue(cle);
  const close = !!anneesClosesSociete(cfg)[an], etabli = anneeEtablieSociete(cfg, an); // établie : pièces du cabinet, rien relu sur OneDrive
  const ms = deps.delaiMs || DELAI_MS;
  let decl = null, declErreur = null, papiers = null, papiersErreur = null, at = null;
  if (!close && !etabli) {
    at = deps.at !== undefined ? deps.at : await (await import('./_tri.js')).jetonServeur('Files.Read.All offline_access');
    if (!at) return { entite: s, an, erreur: 'Connexion OneDrive indisponible : reconnecte Outlook dans Mon QG.' };
    const [rd, rp] = await Promise.allSettled([
      avecDelai((deps.declaration || (async () => (await import('./_liasse_is.js')).declarationSociete(s, String(an), async () => at)))(), ms),
      avecDelai((deps.papiers || (async () => { const { OUTILS } = await import('./_outils_notes.js'); const o = /** @type {any} */ (OUTILS.find((x) => x.name === 'etat_gestion')); return o.run({ societe: s, an }); }))(), ms)
    ]);
    if (rd.status === 'fulfilled') decl = rd.value; else declErreur = String(rd.reason && rd.reason.message || rd.reason);
    if (rp.status === 'fulfilled') papiers = rp.value && !rp.value.erreur ? rp.value : null; else papiersErreur = String(rp.reason && rp.reason.message || rp.reason);
    if (rp.status === 'fulfilled' && rp.value && rp.value.erreur) papiersErreur = String(rp.value.erreur);
    if (decl && decl.erreur && !decl.a) { declErreur = String(decl.erreur); decl = null; }
  }
  // Documents du cabinet d'une année close : liasse, grand livre, décision (nom lu dans les réglages ; lien OneDrive si le chemin est écrit)
  const cabinet = [];
  if (close || etabli) {
    /** @type {any} */ let jeton;
    const lien = deps.lien || (async (/** @type {string} */ c) => {
      const J = await import('./_jsonsur.js');
      if (jeton === undefined) jeton = await (await import('./_tri.js')).jetonServeur('Files.Read.All offline_access');
      if (!jeton) return null;
      const m = await avecDelai(J.g(jeton, J.cheminApi(c) + '?$select=webUrl'), ms); return (m && m.webUrl) || null;
    });
    const gl = cfg.liasse && cfg.liasse.annees && cfg.liasse.annees[String(an)], lia = cfg[`annee${an}`], dec = close ? cfg.approbation.decisionsLues[String(an)] : null;
    for (const [id, titre, src] of [['liasse', `Liasse et comptes ${an} du cabinet`, lia && lia.source], ['grandLivre', `Grand livre ${an} du cabinet`, gl && gl.source], ['decision', `Décision d’approbation et d’affectation ${an}, signée`, dec && dec.source]]) {
      if (!src) continue;
      const ch = cheminPdf(src); let url = null;
      if (ch) { try { url = await lien(ch); } catch { url = null; } }
      cabinet.push({ id, titre, sous: `${nomPdf(src) || 'PDF'} · du cabinet`, lien: url, source: String(src) });
    }
  }
  const out = {
    entite: s, type: 'societeIS', an, close, ...(close ? { definitif: true } : {}), ...(etabli ? { etabli: true } : {}),
    etapes: etapesBilanSociete({ an, auj, cfg, decl, declErreur, papiers, papiersErreur }),
    resume: close ? resumeSocieteClose(an, cfg) : null,
    documents: { cabinet }
  };
  if (close || etabli || (decl && papiers)) await ce.copieGardee(cle, out);
  return out;
}

/** D117 (B-2) : texte court d'une erreur d'écritures connue ; null si la forme n'est pas reconnue (alors seul le nombre est dit). @param {unknown} e */
export function motsErreur(e) {
  const t = String(e || '');
  if (/hors exercice/.test(t)) return 'une opération datée d’une autre année';
  if (/déséquilibrés/.test(t)) return 'ouverture de l’année déséquilibrée';
  if (/aucune case prévue/.test(t)) return 'un compte sans case dans la déclaration';
  if (/^affectation/.test(t)) return 'affectation du résultat trop forte';
  if (/ligne \d+.*illisible/.test(t)) return 'une ligne illisible'; // relecture F7 : « FEC absent ou illisible » n'est pas une ligne
  return null;
}
