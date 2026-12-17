// D218 (coordinateur 15/12/2026, pour Franck : « je vais devoir te poser encore beaucoup de questions ») : outil Mon QG en lecture
// seule « chiffres_compta ». Pour une entité, une année et un appartement : la trésorerie et le résultat comptable, chaque montant
// avec ses familles et ses lignes sources (date, libellé, montant, source), et le marqueur « écriture sans argent » (extourne, charge
// à payer, opération diverse… : comptée au résultat, jamais à la trésorerie).
// Rien n'est calculé à part : tout est lu dans la photo de l'écran /compta (api/_compta_etat.js › photo : cashflowLMNP, registre,
// trésorerie et résultat des sociétés), d'abord dans sa copie gardée (réponse en moins d'une seconde), sinon relue en direct.
// Chaque réponse redonne la somme de ses lignes et dit si elle est égale au chiffre (contrôle), jamais un écart caché.

const eur = (/** @type {any} */ c) => (typeof c === 'number' && isFinite(c) ? Math.round(c) / 100 : null);
const liste = (/** @type {any} */ v) => (Array.isArray(v) ? v : []);
const somme = (/** @type {any[]} */ L, /** @type {string} */ k = 'montant') => L.reduce((a, x) => a + (Number(x[k]) || 0), 0);

/**
 * Lignes du résultat comptable d'un appartement, tirées du registre lu (api/_lmnp.js › calculerChiffres : lignesRecettes,
 * lignesCharges, acquisitions), avec les MÊMES règles que ses totaux : loyers « Compté » = Oui, charges « Charge » (part
 * déductible), amortissements = dotations des achats de l'année + le reste (onglet Amortissements, une ligne). Centimes ;
 * charges et amortissements en positif (le signe est dans k). Somme = recettes − charges − amort (contrôlé par l'appelant).
 * @param {any} b bien du registre @param {any[]} acquisitions @param {number} an @param {RegExp} [sansArgent]
 */
export function lignesResultatBien(b, acquisitions, an, sansArgent) {
  const court = (/** @type {any} */ t) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 90);
  const L = [];
  for (const r of liste(b && b.lignesRecettes)) if (r && r.compte) L.push({ k: 'loyers', date: String(r.date || an), libelle: court(`${r.source || ''} ${r.objet || ''}`) || 'loyer', montant: Number(r.montant) || 0, source: `registre ${an}, onglet Recettes`, ...(r.cloture ? { sansArgent: true } : {}) }); // D260 : 418 / 487 sans argent
  for (const c of liste(b && b.lignesCharges)) {
    if (!c || c.traitement !== 'Charge') continue;
    const fam = String(c.categorie || '').trim() || 'Divers', lib = court([c.fournisseur, c.objet].filter(Boolean).join(' · ')) || fam;
    L.push({ k: 'charges', date: String(c.date || an), libelle: lib, montant: Number(c.deductible) || 0, famille: fam, source: `registre ${an}, onglet Charges (${fam})`, ...(sansArgent && sansArgent.test(`${c.categorie || ''} ${c.objet || ''} ${c.fournisseur || ''}`) ? { sansArgent: true } : {}) });
  }
  const acq = liste(acquisitions).filter((a) => a && a.bien === (b && b.nom) && Number(a.dotation));
  for (const a of acq) L.push({ k: 'amort', date: String(a.date || an), libelle: court(`dotation ${an} : ${a.objet || a.categorie || 'achat'}`), montant: Number(a.dotation) || 0, source: `registre ${an}, achat à amortir`, sansArgent: true });
  // lignes de l'onglet Amortissements lues telles quelles (api/_lmnp.js › lignesAmort) ; jamais un « reste » déduit
  for (const x of liste(b && b.lignesAmort)) if (Number(x.montant)) L.push({ k: 'amort', date: String(an), libelle: court(`dotation ${an} : ${x.composant || 'composant'}`), montant: Number(x.montant), source: `registre ${an}, onglet Amortissements`, sansArgent: true });
  return L;
}

/** Une ligne pour la réponse : euros, signe de l'effet sur le chiffre (+ entre, − sort). @param {any} x @param {number} sg */
const ligne = (x, sg) => ({ date: String(x.date || '').slice(0, 10), libelle: x.libelle, montant: eur(sg * (Number(x.montant) || 0)), ...(x.famille ? { famille: x.famille } : {}), source: x.source, ...(x.bloc ? { total_en_bloc_a_decouper: true } : {}), ...(x.sansPiece ? { payee_sans_piece: true } : {}), ...(x.sansArgent ? { ecriture_sans_argent: true } : {}), ...(x.sansDebit ? { [x.nonPaye ? 'pas_payee' : 'aucun_debit_lu']: true } : {}) }); // D222
const SG = /** @type {Record<string, number>} */ ({ loyers: 1, depenses: -1, pret: -1, impots: -1, charges: -1, amort: -1 });
const controle = (/** @type {number} */ tot, /** @type {any} */ v) => (typeof v === 'number' ? { somme_des_lignes: eur(tot), egal: tot === v } : { somme_des_lignes: eur(tot), egal: null });

/**
 * Réponse de l'outil pour la location meublée, à partir d'une photo /compta (copie ou relue). bien = nom (sinon tous).
 * @param {any} p photo @param {{ bien?: string, max?: number }} [o]
 */
export function chiffresLMNP(p, { bien, max = 400 } = {}) {
  const cf = p && p.cashflow || {}, M = Number(cf.dernierMoisClos) || 0;
  const noms = liste(cf.biens).map((b) => b.nom);
  const cherche = String(bien || '').trim().toLowerCase();
  const B = liste(cf.biens).filter((b) => !cherche || String(b.nom).toLowerCase().includes(cherche));
  if (cherche && !B.length) return { erreur: `appartement « ${bien} » inconnu`, appartements: noms };
  let coupe = false;
  const avecLignes = !!cherche; // sans appartement : totaux et familles seulement (réponse courte)
  const lim = (/** @type {any[]} */ L) => { if (L.length > max) { coupe = true; return L.slice(0, max); } return L; };
  const biens = B.map((b) => {
    const tri = liste(b.detail).slice().sort((x, y) => String(x.date).localeCompare(String(y.date)));
    const tot = tri.reduce((a, x) => a + (SG[x.k] || 0) * x.montant, 0);
    const r = liste(p.biens).find((x) => x && x.nom === b.nom) || {};
    const RL = liste(r.lignes).slice().sort((x, y) => String(x.date).localeCompare(String(y.date)));
    const totR = RL.reduce((a, x) => a + (SG[x.k] || 0) * x.montant, 0);
    return {
      appartement: b.nom,
      tresorerie: {
        definition: 'argent réellement passé sur un compte : loyers encaissés − dépenses payées − mensualités de prêt prélevées − impôts',
        periode: M === 12 ? `année ${cf.an}` : M ? `janvier à fin du mois ${M} ${cf.an}` : 'aucun mois fini',
        reste: eur(b.reste), loyers: eur(b.loyers), depenses: eur(b.depenses), pret: eur(b.pret), impots: eur(b.impots), complet: !!b.complet,
        familles_depenses: liste(b.familles).map((f) => ({ famille: f.nom, montant: eur(f.montant) })),
        ...(avecLignes ? { lignes: Array.isArray(b.detail) ? lim(tri.map((x) => ({ composante: x.k, ...ligne(x, SG[x.k] || 1) }))) : null } : {}),
        controle: Array.isArray(b.detail) ? controle(tot, b.reste) : { egal: null, raison: 'lignes non lues dans cette copie' },
        non_comptees_sans_argent_ou_sans_debit: Array.isArray(b.horsTresorerie) ? (avecLignes ? b.horsTresorerie.map((/** @type {any} */ x) => ligne(x, -1)) : b.horsTresorerie.length) : null,
        ...(b.note ? { note: b.note } : {}), ...(liste(b.alertes).length ? { il_manque: liste(b.alertes).map((a) => a.texte) } : {})
      },
      resultat_comptable: {
        definition: 'loyers − charges (intérêts et impôts compris, sans le capital du prêt) − amortissements de l’année',
        montant: eur(r.resultatComptable), loyers: eur(r.recettes), charges: eur(r.charges), amortissements: eur(r.amort),
        ...(Array.isArray(r.lignes) ? { ...(avecLignes ? { lignes: lim(RL.map((x) => ({ composante: x.k, ...ligne(x, SG[x.k] || 1) }))) } : {}), controle: controle(totR, r.resultatComptable) } : { lignes: null, lignes_absentes: 'lignes non lues dans cette copie' })
      }
    };
  });
  return { entite: 'lmnp', an: cf.an || p.an || null, appartements: noms, biens, ...(avecLignes ? {} : { lignes: 'données pour un appartement précis (paramètre bien)' }), ...(coupe ? { lignes_coupees: `plus de ${max} lignes` } : {}) };
}

/** Réponse pour une société à l'IS (trésorerie : lignes des relevés ; résultat : écritures 6 et 7). @param {any} p @param {{ max?: number }} [o] */
export function chiffresSociete(p, { max = 400 } = {}) {
  const T = p.tresorerie || {}, TT = T.total || {}, M = Number(T.dernierMoisClos) || 0, R = p.resultat || {};
  const dans = liste(T.lignes).filter((x) => x.m >= 1 && x.m <= M).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const tot = somme(dans);
  const RL = liste(R.lignes).slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));
  return {
    entite: p.entite || null, an: T.an || p.an || null,
    tresorerie: { definition: 'entrées − sorties d’argent des comptes bancaires, hors virements entre ses comptes et placements', reste: eur(TT.reste), entrees: eur(TT.entrees), sorties: eur(TT.sorties), complet: !!TT.complet,
      familles_sorties: liste(TT.familles).map((f) => ({ famille: f.nomEcran || f.nom, montant: eur(f.montant) })),
      lignes: dans.slice(0, max).map((x) => ({ date: String(x.date).slice(0, 10), libelle: x.libelle, montant: eur(x.montant), famille: x.familleEcran || x.familleNom, compte: x.compte, banque: x.banque })),
      controle: controle(tot, TT.reste), ...(liste(T.alertes).length ? { il_manque: liste(T.alertes).map((a) => a.texte) } : {}) },
    resultat_comptable: { montant: eur(R.resultat), produits: eur(R.produits), charges: eur(R.charges), statut: R.lu ? 'lu (décision signée)' : R.statut || null, source: R.source || null,
      familles_charges: liste(R.familles).map((f) => ({ famille: f.nom, montant: eur(f.montant) })),
      lignes: RL.length ? RL.slice(0, max).map((x) => ({ date: x.date, libelle: x.libelle, compte: x.compte, montant: eur(-x.montant), ...(x.sansArgent ? { ecriture_sans_argent: true } : {}) })) : null,
      ...(RL.length ? { controle: controle(-somme(RL), R.resultat) } : {}),
      ...(liste(R.aVerifier).length ? { a_verifier: liste(R.aVerifier).map((a) => a.texte) } : {}) },
    ...(dans.length > max || RL.length > max ? { lignes_coupees: `plus de ${max} lignes` } : {})
  };
}

/**
 * L'outil : copie gardée de la photo /compta d'abord (rapide) ; absente = lecture en direct (lente, 10 à 40 s).
 * @param {{ entite?: string, an?: number, bien?: string, max_lignes?: number }} a @param {any} [deps] { ce, photo, auj, config }
 */
export async function lireChiffresCompta(a, deps = {}) {
  const s = String(a.entite || 'lmnp').trim().toLowerCase();
  const { IDS_SOCIETES } = deps.config || (await import('./_config.js'));
  if (s !== 'lmnp' && s !== 'perso' && !liste(IDS_SOCIETES).includes(s)) return { erreur: `entité inconnue « ${a.entite} »`, entites: ['lmnp', ...liste(IDS_SOCIETES), 'perso'] };
  const auj = deps.auj || (await import('./_lmnp.js')).aujourdhuiParis();
  const an = Number(a.an) || Number(auj.slice(0, 4));
  if (!(an >= 2000 && an <= 2100)) return { erreur: 'année illisible' };
  const max = Math.min(Math.max(Number(a.max_lignes) || 400, 10), 2000);
  // D420 (lot 5) : d'abord le calcul préparé de la nuit (api/_chiffres_prets.js), avec son état (sûr, incomplet, provisoire, panne)
  let pannePrets = '';
  const prets = await Promise.resolve().then(async () => (deps.lirePrets || (await import('./_chiffres_prets.js')).lirePrets)(s, an)).catch((e) => { pannePrets = String((e && e.message) || e).slice(0, 200); return null; });
  if (prets && !prets.photo && prets.etat === 'panne') pannePrets = String((prets.raisons || [])[0] || 'calcul préparé en panne').replace(/^panne : /, '');
  if (prets && prets.photo) {
    const etat = { etat: prets.etat, etats: prets.etats || {}, raisons: (prets.raisons || []).slice(0, 15), lu: `calcul préparé du ${String(prets.calcule_le).slice(0, 16).replace('T', ' ')} UTC (robot de nuit)` };
    const p0 = prets.photo;
    if (s === 'lmnp') return { ...chiffresLMNP(p0, { bien: a.bien, max }), ...etat };
    if (s === 'perso') return { entite: 'perso', an, impot_sur_le_revenu: p0.impot || null, resultats: p0.resultats || null, ...etat };
    return { ...chiffresSociete({ ...p0, entite: s }, { max }), ...etat };
  }
  const ce = deps.ce || (await import('./_copie_ecran.js'));
  const photo = deps.photo || (await import('./_compta_etat.js')).photo;
  const anEnCours = an === Number(auj.slice(0, 4));
  // L'écran ouvre l'année en cours sans « an » (clé vide) et les autres avec : les deux copies sont essayées, la plus récente gagne
  const cles = [ce.cleCopie('compta-photo', s, String(an)), ...(anEnCours ? [ce.cleCopie('compta-photo', s, '')] : [])];
  const copies = (await Promise.all(cles.map((k) => ce.copieLue(k)))).filter((c) => c && !c.copieAbsente && (s === 'perso' || Number(c.an || (c.cashflow || {}).an || (c.tresorerie || {}).an) === an));
  copies.sort((x, y) => String(y.copie || '').localeCompare(String(x.copie || '')));
  let p = copies[0], lu = p ? `copie de l’écran du ${p.copie || '?'} (relue à chaque ouverture de /compta)` : '';
  if (!p) { p = await photo(s, new URLSearchParams({ s, an: String(an) }), null); lu = 'lu en direct'; }
  // relecture D420 (M6) : sans calcul préparé, l'état le dit (jamais une réponse sans état)
  const sansPret = pannePrets ? { etat: 'panne', raisons: [`panne : ${pannePrets}`] } : { etat: 'non préparé', raisons: ['pas de calcul préparé pour cette année : lu sans contrôle d’état, à ne pas présenter comme sûr'] };
  if (s === 'lmnp') return { ...chiffresLMNP(p, { bien: a.bien, max }), lu, ...sansPret };
  if (s === 'perso') return { entite: 'perso', an, lu, impot_sur_le_revenu: p.impot || null, resultats: p.resultats || null, ...sansPret };
  return { ...chiffresSociete({ ...p, entite: s }, { max }), lu, ...sansPret };
}
