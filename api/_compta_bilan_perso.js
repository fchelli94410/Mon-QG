// D124 (lot P2, 14/12/2026) : onglet « Bilan comptable » perso (typeCompta « foyer ») = parcours de la déclaration de revenus en
// 7 étapes (plan /mnt/project-files/audit-forme-perso/etat-des-lieux-perso.md § 1.5), même forme que le parcours des sociétés
// (api/_compta_bilan_societe.js) : état parmi ETATS, phrase courte, source lue (dépliant « Sources »). Rien n'est recalculé :
// déclaration, corrective et avis lus dans config/perso.json (anneeAAAA), contrôle avant dépôt et avis rejoué repris de etatPerso
// (api/_perso.js, D72 : un chiffre = une source). Année close = avis lu (même règle que l'Accueil, D123). Rien deviné : pièce
// absente = « à vérifier » avec ce qu'il faut fournir ; année absente des réglages = pas d'étapes.
import { ETATS, etape } from './_compta_bilan.js';
import { LIBELLES_2042 } from './_verite.js';

const TITRES = {
  papiers: 'Papiers de l’année',
  revenus: 'Revenus repris des sociétés et des biens',
  cases: 'Cases de la déclaration',
  controle: 'Contrôle avant dépôt',
  depot: 'Déclaration déposée',
  avis: 'Avis d’impôt lu', // D133 (P11, C2) : « vérifié » retiré : seul l'impôt est recalculé (acomptes, avance, remboursement, RFR restent à relire)
  rectification: 'Correction de la déclaration'
};
/** @param {keyof typeof TITRES} id @param {string} etat @param {string} detail @param {string} source */
const et = (id, etat, detail, source) => etape(id, TITRES[id], etat, detail, source);
const nomFichier = (/** @type {any} */ s) => String(s || '').split('/').pop() || '';
const eur = (/** @type {number} */ n) => `${Math.round(n).toLocaleString('fr-FR').replace(/[  ]/g, ' ')} €`;
const fr = (/** @type {string} */ d) => String(d || '').slice(0, 10).split('-').reverse().join('/');
// Cases de revenus repris des entités (gérance, foncier, LMNP) : liste fermée, lue sur la 2042 déposée
// D128 (P6, B11) : chaque case dite avec son libellé officiel de la 2042 (api/_verite.js › LIBELLES_2042), jamais un sigle seul
const CASES_REVENUS = ['1GB', '4BA', '4BE', '5NA', '5NY', '5ND', '5NK'];

/**
 * D131 (P9, A13, G5, A20) : dates de l'année close lues dans les réglages, une seule fonction (D72) pour le Bilan, l'Accueil et
 * l'Agenda : dépôt = date du nom de fichier de la déclaration déposée ; corrective = date écrite dans sa source. Rien deviné : date
 * absente = pas de ligne. @param {any} a réglages de l'année (config/perso.json › anneeAAAA)
 * @returns {{ date: string, quoi: string, source: string }[]}
 */
export function datesAnneePerso(a) {
  const c = (a && a.cases2042) || null, out = [];
  const d = /^(\d{4}-\d{2}-\d{2})/.exec(nomFichier(c && c.source));
  if (d) out.push({ date: d[1], quoi: 'Déclaration déposée', source: `date du fichier « ${nomFichier(c.source)} »` });
  const k = c && c.corrective ? /\b(\d{2})\/(\d{2})\/(\d{4})\b/.exec(String(c.corrective.source || '')) : null;
  if (k) out.push({ date: `${k[3]}-${k[2]}-${k[1]}`, quoi: 'Déclaration corrective déposée', source: String(c.corrective.source) });
  return out;
}

/** Contrôle avant dépôt lu (etatPerso.avantDepot) : blocs non verts nommés. @param {any} c */
const blocsOuverts = (c) => (c && Array.isArray(c.blocs) ? c.blocs.filter((b) => b.feu !== 'vert') : []);

/**
 * Étapes du parcours de la déclaration de l'année an. null si l'année n'est pas dans les réglages (rien d'inventé).
 * @param {{ an: number, cfg: any, e: any, auj: string }} o cfg = config/perso.json ; e = etatPerso() ; auj AAAA-MM-JJ (Paris)
 */
export function etapesPerso({ an, cfg, e, auj }) {
  const a = cfg && cfg[`annee${an}`];
  if (!a) return null;
  const c2042 = a.cases2042 || null, cases = (c2042 && c2042.cases) || {}, cor = c2042 && c2042.corrective;
  const sources = Array.isArray(a.sources) ? a.sources : [];
  const fichierAvis = sources.find((x) => /avis/i.test(nomFichier(x)));
  const ctrl = ((e && e.avantDepot) || []).find((x) => x.annee === an) || null;
  const out = [];
  if (a.avis) {
    // ---------- année close : avis d'impôt lu ----------
    const decl = c2042 && c2042.source ? `déclaration déposée « ${nomFichier(c2042.source)} »` : null;
    const aFournir = 'à fournir : PDF de la déclaration déposée (espace particulier impots.gouv), recopié dans les réglages (cases2042)';
    out.push(decl ? et('papiers', ETATS.fait, 'Papiers utilisés pour la déclaration déposée.', decl)
      : et('papiers', ETATS.aVerifier, 'Déclaration déposée pas recopiée.', aFournir));
    const rev = CASES_REVENUS.filter((k) => cases[k] !== undefined && Number(cases[k]) !== 0); // D127 (P5, B) : une case à 0 n'est pas citée (Résultats ne la montre pas)
    // D131 (P9, B14) : noms simples des réglages (nomsCases2042, mêmes que Résultats) ; libellé officiel de la 2042 gardé dans la source
    const NC = (cfg && cfg.nomsCases2042) || {}, nom = (k) => NC[k] || LIBELLES_2042[k] || `case ${k}`;
    const off = rev.filter((k) => LIBELLES_2042[k]).map((k) => `${k} : ${LIBELLES_2042[k]}`).join(' ; ');
    out.push(decl ? et('revenus', ETATS.fait, rev.length ? `Repris dans la déclaration : ${rev.map((k) => `${nom(k)} (${k})`).join(', ')}.` : 'Aucune case de revenus d’entité déclarée.', off ? `${decl} ; libellés de la 2042 : ${off}` : decl)
      : et('revenus', ETATS.aVerifier, 'Cases de revenus pas recopiées.', aFournir));
    const n = Object.keys(cases).length;
    out.push(decl && n ? et('cases', ETATS.fait, `${n} cases lues sur la déclaration déposée.`, decl)
      : et('cases', ETATS.aVerifier, 'Cases de la déclaration pas recopiées.', aFournir));
    const ouv = blocsOuverts(ctrl);
    // Relecture D124 (règle de Franck du 09/12, comme LMNP D88) : déclaration déposée = contrôle fait ; les points encore ouverts
    // du contrôle lu restent écrits dans la source (note), jamais en « à vérifier » sur une année close déposée.
    const dd = datesAnneePerso(a).find((x) => x.quoi === 'Déclaration déposée'), dateDepot = dd ? [dd.date, dd.date] : null; // D131 : même lecture que les dates de l'année
    const note = ouv.length ? ` ; note : ${ouv.flatMap((b) => b.points.map((p) => `${b.nom} : ${p.texte}`)).join(' ; ')}` : ' : tout vert';
    if (decl) out.push(et('controle', ETATS.fait, dateDepot ? `Fait avant le dépôt du ${fr(dateDepot[1])}.` : 'Fait avant le dépôt.', `${decl}${dateDepot ? ' (date du fichier)' : ''} ; contrôle avant dépôt ${an} (2042, 2044, DRI, 3916, règles)${ctrl ? note : ' : pas relu par l’appli'}`));
    else if (!ctrl) out.push(et('controle', ETATS.aVerifier, 'Contrôle de l’année pas lu.', `contrôle avant dépôt ${an} absent de l’état perso`));
    else out.push(et('controle', ouv.length ? ETATS.aVerifier : ETATS.fait, ouv.length ? `${ouv.length > 1 ? `${ouv.length} points` : '1 point'} à vérifier : ${ouv.map((b) => String(b.nom).split(' : ')[0]).join(', ')}.` : 'Rien à redire.', `contrôle avant dépôt ${an}${note}`));
    out.push(decl ? et('depot', ETATS.fait, cor ? 'Déclaration déposée, corrective enregistrée.' : 'Déclaration déposée.', [decl, cor ? `corrective : ${cor.source}${cor.lueLe ? ` (lue le ${fr(cor.lueLe)})` : ''}` : ''].filter(Boolean).join(' ; '))
      : et('depot', ETATS.aVerifier, 'Déclaration déposée pas lue.', aFournir));
    const srcAvis = fichierAvis ? `avis « ${nomFichier(fichierAvis)} »` : 'avis recopié dans les réglages (config/perso.json), fichier non nommé';
    const rejoue = Number(e && e.anneeCloturee) === an && e.anClos ? e.anClos : null;
    const impot = typeof a.avis.impot === 'number' ? `impôt ${eur(a.avis.impot)}` : 'impôt non recopié';
    if (!rejoue) out.push(et('avis', typeof a.avis.impot === 'number' ? ETATS.fait : ETATS.aVerifier, `Avis lu : ${impot}.`, `${srcAvis} ; recalcul de l’appli fait seulement pour la dernière année close`));
    else if (rejoue.controleOk === true) out.push(et('avis', ETATS.fait, `Avis lu : ${impot} ; impôt recalculé sans écart.`, `${srcAvis} ; recalcul de l’appli (page Mes comptes perso) : impôt recalculé depuis le revenu imposable de l’avis (barème), égal à l’avis${rejoue.rejoue && Array.isArray(rejoue.rejoue.ecarts) && !rejoue.rejoue.ecarts.length ? ' ; refait aussi depuis les cases de la déclaration : sans écart' : ''}`));
    else out.push(et('avis', ETATS.aVerifier, `Avis lu : ${impot}, recalcul différent.`, `${srcAvis} ; recalcul de l’appli : ${((rejoue.rejoue && rejoue.rejoue.ecarts) || []).join(', ') || 'écart non détaillé'}`));
    if (!cor) out.push(et('rectification', ETATS.sansObjet, 'Aucune correction déposée.', `réglages (annee${an}.cases2042) : pas de déclaration corrective`));
    else if (a.avisCorrige && a.avisCorrige.source) out.push(et('rectification', ETATS.fait, 'Avis corrigé reçu.', `corrective : ${cor.source} ; avis corrigé : ${a.avisCorrige.source}`));
    else {
      const mc = /\b(\d{2}\/\d{2})\/\d{4}\b/.exec(String(cor.source || '')), corDate = mc ? mc[1] : ''; // date lue dans la source de la corrective
      const pt = (Array.isArray(a.points) ? a.points : []).find((p) => /avis d.imp[ôo]t corrig/i.test(String(p.action || '')) && !p.regle);
      out.push(et('rectification', ETATS.attendu, `Avis corrigé attendu (corrective${corDate ? ` du ${corDate}` : ''}).`, `corrective : ${cor.source}${cor.lueLe ? ` (lue le ${fr(cor.lueLe)})` : ''}${pt ? ` ; ${pt.action}` : ' ; avis corrigé pas encore recopié dans les réglages'}`));
    }
    return out;
  }
  // ---------- année pas close (pas d'avis lu) ----------
  const enCours = String(auj) < `${an + 1}-01-01`;
  out.push(enCours ? et('papiers', ETATS.enCours, 'Papiers reçus au fil de l’année.', `année ${an} en cours ; IFU des banques, CSG déductible et acomptes connus début ${an + 1} (déclaration préparée : cases 2TR, 6DE, 8HW)`)
    : et('papiers', ETATS.aVerifier, 'Papiers de l’année à réunir.', `à fournir : IFU des banques, attestations et reçus ${an}`));
  out.push(enCours ? et('revenus', ETATS.plusTard, `Après le 31/12/${an} : comptes des sociétés et location meublée.`, `rémunération de gérant (comptes des sociétés), résultat LMNP (liasse ${an}) et revenus fonciers (2044) connus après la fin de l’année`)
    : et('revenus', ETATS.aVerifier, 'Revenus des sociétés et des biens à reprendre.', `à reprendre : comptes ${an} des sociétés, liasse LMNP ${an}, 2044 ${an}`));
  const b2042 = ctrl && Array.isArray(ctrl.blocs) ? ctrl.blocs.find((b) => /^2042/.test(String(b.nom))) : null;
  const pasPrete = !!(b2042 && b2042.points.some((p) => /pas encore préparées/.test(p.texte)));
  out.push(pasPrete || !ctrl ? et('cases', enCours ? ETATS.plusTard : ETATS.aFaire, 'Cases pas encore préparées.', b2042 ? `contrôle avant dépôt ${an} : ${b2042.points.map((p) => p.texte).join(' ; ')}` : `contrôle avant dépôt ${an} absent de l’état perso`)
    : et('cases', ETATS.enCours, 'Cases préparées : voir la feuille de contrôle.', `contrôle avant dépôt ${an} : cases comparées à ${an - 1}`));
  const ouv = blocsOuverts(ctrl);
  out.push(pasPrete || !ctrl ? et('controle', ETATS.plusTard, 'Après la préparation des cases.', `contrôle avant dépôt ${an} : fait sur les cases préparées`)
    : et('controle', ouv.length ? ETATS.aVerifier : ETATS.fait, ouv.length ? `${ouv.length > 1 ? `${ouv.length} points` : '1 point'} à vérifier avant le dépôt.` : 'Rien à redire avant le dépôt.', ouv.flatMap((b) => b.points.map((p) => `${b.nom} : ${p.texte}`)).join(' ; ') || `contrôle avant dépôt ${an} : tout vert`));
  const lim = ctrl && ctrl.limite && ctrl.limite.date ? ctrl.limite : null;
  out.push(lim ? et('depot', ETATS.plusTard, `À déposer avant le ${fr(lim.date)}${lim.confirmee ? '' : ' (date estimée)'}.`, `calendrier fiscal (config/calendrier.json, échéance revenus-${an})${lim.confirmee ? '' : ' : date estimée, à confirmer'}`)
    : et('depot', ETATS.aVerifier, 'Date limite du dépôt pas lue.', `calendrier fiscal : échéance revenus-${an} absente`));
  out.push(et('avis', ETATS.plusTard, 'Après le dépôt, quand l’avis arrive.', `avis d’impôt ${an + 1} sur les revenus ${an} : pas encore reçu`));
  out.push(et('rectification', ETATS.plusTard, 'Seulement si une erreur est trouvée.', 'déclaration corrective en ligne après l’avis, si besoin'));
  return out;
}

/**
 * Vue « comptable » de /api/compta-etat pour le perso (appelée par etatBilan, api/_compta_bilan.js). Lecture seule, sans OneDrive :
 * tout est dans les réglages et dans etatPerso. @param {string} s @param {URLSearchParams} q @param {any} [deps] tests : config, perso, auj
 */
export async function etatBilanPerso(s, q, deps = {}) {
  const C = deps.config || (await import('./_config.js'));
  const PE = deps.perso || (await import('./_perso.js'));
  const auj = deps.auj || (await import('./_lmnp.js')).aujourdhuiParis();
  const an = Number(q.get('an')) || Number(auj.slice(0, 4));
  const cfg = C.PERSO || {};
  const etapes = etapesPerso({ an, cfg, e: PE.etatPerso(), auj });
  if (!etapes) return { entite: s, type: 'foyer', an, erreur: `Année ${an} absente des réglages perso (config/perso.json).` };
  const a = cfg[`annee${an}`];
  return { entite: s, type: 'foyer', an, close: !!(a && a.avis), ...(a && a.avis ? { definitif: true } : {}), etapes };
}
