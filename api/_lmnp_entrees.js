// Banque LMNP : les entrées d'argent aussi (06/12/2026, exigence COL12 ; suite de api/_banque_entrees.js pour FCI et Chelsy).
// Le robot lmnp-pointage ne gardait que les débits. Il dépose maintenant aussi les crédits des comptes des biens (« entrees ») et
// les noms des relevés de versement des plateformes rangés dans LMNP (« versements ») ; ils sont jugés à la lecture, avec le
// registre LMNP du moment (onglet Recettes) et les décisions de Franck :
// - décidée : réponse donnée par decider_lmnp, clé banque|<compte>|<date>|<montant>|c (|c2, |c3 : 2e, 3e entrée identique du
//   jour), libellé gardé (clé libelle|…) : si le relevé dit autre chose, la question revient (même règle que les sociétés) ;
// - classée : recette du registre (même montant, date à ±3 jours ; ligne datée du mois seulement = ce mois à ±3 jours ; ligne
//   « (7 x 799) » = 7 entrées de 799 jusqu'à la fin de son mois), une ligne ne sert qu'une fois et seulement sur un compte qui paie
//   ce bien (config/pointage.json › biensCompte) ; ligne « Compté : Non » (caution, dépôt…) : question obligatoire qui cite la
//   ligne (même montant à ±3 jours ne prouve pas que c'est elle : un loyer du même montant serait passé « hors recettes » sans
//   que personne ne le voie ; relecture du 06/12), marqueur nonComptee ; réponse decider_lmnp (« caution, hors recettes ») ;
//   virement entre tes comptes (même règle que les débits) ; compte mixte (config/pointage.json › comptesMixtes) : entrée de
//   seuilMixte € au plus sans piste LMNP = perso seulement si la personne l'a décidé pour son émetteur (point 6, 07/12 : avant,
//   « perso probable » deviné au montant), sinon question ; au-delà : question ;
// - plateforme (Airbnb, Booking, Abritel, Cleerz : le registre note le brut et les commissions à part, relecture du 06/12) :
//   rapprochée de ses versements seulement, jamais d'une recette directe : ligne de même montant ; versements du mois = brut du
//   mois moins commissions du mois (onglet Charges, au centime) ; versements de l'année = brut moins commissions notées, par bien et
//   par plateforme (au centime) ; relevé de versement rangé dans un bien payé par ce compte (nom : plateforme + montant + date) ;
//   historique annuel des versements rangé (nom : plateforme + année seule + historique/annuel/transactions, sans montant ni
//   date de mois ou de jour, jamais un « relevé de versement ») : couvre les versements de cette plateforme de l'année, seulement
//   sur un compte attitré à ce bien (biensCompte ; compte sans bien attitré : jamais) ; relu depuis le 07/12 (versement par versement, voir 4 bis). Sinon (06/12, COL12 : plus aucune case
//   « à vérifier » à deviner) : « pièce attendue », la pièce exacte est nommée (relevé de versement du mois ou historique
//   annuel) et la réponse possible aussi (decider_lmnp) ; non bloquante jusqu'au 15 du mois M+2 (le registre et le relevé
//   de la plateforme arrivent après le mois), comptée à l'écran (ligne d'arrivée : « pièces de plateforme attendues »),
//   ensuite question obligatoire (bloquante), après les règles du relevé (virement entre tes comptes) ;
// - question : sinon « c'est quoi ? », obligatoire (bloquante) ; une règle connue seulement en débit (prêt, frais, personnel)
//   ne classe pas une entrée. Comptes de FCI et Chelsy : jugés par etat_gestion, pas ici. Pur (tests/banque-lmnp-entrees.test.js).
import { jugerEntrees, cleLibelle } from './_banque_entrees.js';
import { fichierBanque } from './_banque_societe.js';
import { dateRegistre, centimes } from './_lmnp_calculs.js';
import { POINTAGE, LMNP as CONFIG_LMNP, PRENOM } from './_config.js';
import { TOLERANCE_EUROS_CENTIMES } from './_rapprochement.js'; // V5 : aucune tolérance en euros
import { porteEcriture, avecVersion, enFile } from './_porte.js';
import { anValide } from './_lmnp_dates.js';
import { lireHistoriqueVersements, pairesSures } from './_historique_versements.js';
import { cleMarchand, dateDecision } from './_marchands.js'; // point 6 (07/12) : décision par émetteur

export const cleDecisionEmetteur = (/** @type {string} */ em) => `emetteur|${em}`;
/** Émetteur d'une entrée pour une décision groupée, ou null (pur) : clé des marchands (minuscules, sans accents), au moins 2 mots,
 * aucun mot générique ou d'intermédiaire (config/pointage.json › entrees.emetteursGeneriques : PayPal, Lydia, remboursement…) :
 * une telle clé regrouperait des payeurs différents, donc question à l'unité. @param {any} libelle */
export function emetteurEntree(libelle) {
  const m = cleMarchand(libelle);
  if (!m) return null;
  const mots = m.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const gen = /** @type {RegExp|undefined} */ (POINTAGE.entrees && POINTAGE.entrees.emetteursGeneriques);
  if (mots.length < 2 || (gen && mots.some((w) => gen.test(w)))) return null;
  return m;
}
export const raisonEmetteur = (/** @type {string} */ em, /** @type {string} */ d) => `perso (décidé pour les entrées de « ${em} » le ${d.split('-').reverse().join('/')})`;

const E = POINTAGE.entrees;
const plat = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const jour = (d) => Date.parse(`${d}T12:00:00Z`) / 86400000;
const cents = (x) => Math.round(Number(x) * 100);
const fr = (d) => String(d).split('-').reverse().join('/');
const euros = (c) => (c / 100).toFixed(2).replace('.', ',') + ' €';
export const plateformeDe = (s) => (E.plateformes.find(([, re]) => re.test(String(s || ''))) || [null])[0];
// biens payés par ce compte (null = compte sans bien attitré : tous)
const bienDuCompte = (compte) => (POINTAGE.biensCompte.find(([re]) => re.test(compte)) || [null, null])[1];
const MARGE = 3, MARGE_HISTORIQUE = 5;
// 07/12 (COL12) : dossiers des biens payés par ce compte (config/lmnp.json › biens[].dossiers, déjà résolus : le premier sous le
// dossier LMNP) ; compte sans bien attitré : []
export const dossiersDuCompte = (compte) => biensDuCompte(compte).map((b) => (b.dossiers || []).find((d) => typeof d === 'string' && d.startsWith(CONFIG_LMNP.chemins.LMNP + '/'))).filter(Boolean);
// 07/12 (relecture) : biens (config/lmnp.json) payés par ce compte ; bien d'une entrée : le seul bien du compte, sinon le seul
// dont les mots (reconnaitre) sont dans le libellé, sinon aucun ; bien d'un historique : le seul bien nommé dans son chemin
const biensDuCompte = (compte) => { const re = bienDuCompte(compte); return re ? CONFIG_LMNP.biens.filter((b) => b.type === 'bien' && re.test(b.nom)) : []; };
// relecture 2 : mots pris avec leurs limites (« CHARLES » ne nomme pas Arles) ; le nom du bien passe avant les mots de son
// gestionnaire (« Arles … Cleerz » = Arles : Cleerz, gestionnaire de Courbevoie, ne rend pas le texte ambigu)
const motsEntiers = (re) => new RegExp(`(?<![a-z0-9])(?:${re.source})(?![a-z0-9])`, re.flags.includes('i') ? re.flags : re.flags + 'i');
const nomDuBien = (b) => new RegExp(`(?<![a-z0-9])${plat(b.nom).replace(/\(.*\)/, '').trim().replace(/^(le|la|les) /, '').split(/[- ]+/).map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[- ]?')}(?![a-z0-9])`);
const bienNomme = (texte, biens) => {
  const t = plat(texte), parNom = biens.filter((b) => nomDuBien(b).test(t));
  if (parNom.length) return parNom.length === 1 ? parNom[0] : null;
  const parMots = biens.filter((b) => b.reconnaitre && motsEntiers(b.reconnaitre).test(t));
  return parMots.length === 1 ? parMots[0] : null;
};
const bienDeEntree = (l) => { const bs = biensDuCompte(l.compte); if (bs.length === 1) return bs[0].id; const b = bienNomme(String(l.libelle || ''), bs); return b ? b.id : null; };
const bienDuChemin = (chemin) => bienNomme(String(chemin), CONFIG_LMNP.biens.filter((b) => b.type === 'bien'));
// Historiques annuels rangés (nom : plateforme + année seule + historique/annuel/transactions, sans montant ni date de mois ou de jour,
// jamais un « relevé de versement ») → [{ v: chemin, nom, pf, an }]
export const historiquesAnnuels = (versements) => (versements || []).map((v) => { const nom = String(v).split('/').pop() || ''; const an = /(?:^|\D)(20\d\d)(?:\D|$)/.exec(nom); return { v: String(v), nom, pf: plateformeDe(v), an: an && an[1], f: fichierBanque({ nom }) }; })
  .filter((x) => x.pf && x.an && !x.f.montants.length && !x.f.date && /historique|annuel|transactions?/i.test(x.nom) && !/relev[ée]s? de versement/i.test(plat(x.nom))).map(({ v, nom, pf, an }) => ({ v, nom, pf, an: /** @type {string} */ (an) }));
const aujParis = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
// dernier jour où une pièce de plateforme peut encore manquer sans bloquer : le 15 du mois M+2 (M = mois de l'entrée)
export const limitePiece = (date) => { const [a, m] = String(date).slice(0, 7).split('-').map(Number), n = m + 2; return `${a + Math.floor((n - 1) / 12)}-${String(((n - 1) % 12) + 1).padStart(2, '0')}-15`; };

// Lignes de l'onglet Recettes → places à remplir : { de, a, montant, bien, plateforme, lib, mois, unique }
function places(recettes) {
  const out = [];
  (recettes || []).forEach((r, i) => {
    const m = centimes(r.Montant), d = dateRegistre(r.Date);
    if (!m || m < 0 || !d || d.vide || !d.mois) return; // montant ou date illisible : l'écran « Les chiffres » le signale déjà
    const debut = jour(`${d.an}-${String(d.mois).padStart(2, '0')}-${String(d.jour || 1).padStart(2, '0')}`);
    const finMois = jour(`${d.an}-${String(d.mois).padStart(2, '0')}-01`) + new Date(Date.UTC(d.an, d.mois, 0)).getUTCDate() - 1;
    const base = { bien: String(r.Bien || ''), plateforme: plateformeDe(`${r.Source} ${r.Objet}`), lib: `recette du registre : ${r.Source || '?'}, ${r.Objet || '?'} (ligne ${i + 2})`, mois: `${d.an}-${String(d.mois).padStart(2, '0')}`, compte: String(r['Compté'] || ''), src: String(r.Source || '').trim().toLowerCase(), dk: `${d.an}-${d.mois}-${d.jour || 0}` };
    const fois = /\((\d{1,2})\s*x\s*(\d+(?:[.,]\d{1,2})?)\)/i.exec(String(r.Objet || ''));
    const unite = fois ? centimes(fois[2]) : null;
    if (fois && unite && Number(fois[1]) * unite === m) {
      for (let k = 0; k < Number(fois[1]); k++) out.push({ ...base, de: jour(`${d.an}-01-01`) - MARGE, a: finMois + MARGE, montant: unite });
      return;
    }
    out.push({ ...base, unique: !d.jour, jour: d.jour ? debut : null, de: (d.jour ? debut : jour(`${d.an}-${base.mois.slice(5)}-01`)) - MARGE, a: (d.jour ? debut : finMois) + MARGE, montant: m });
  });
  return out;
}
const bienOk = (compte, bien) => { const re = bienDuCompte(compte); return !re || re.test(bien); };

// Commissions notées (onglet Charges) : fournisseur ou objet d'une plateforme, même bien, charge comptée (ni Exclu, ni Perso…)
function commissions(charges) {
  const out = [];
  for (const c of charges || []) {
    const pf = plateformeDe(`${c.Fournisseur} ${c.Objet}`), m = centimes(c['Montant TTC']), d = dateRegistre(c.Date);
    if (!pf || !m || !d || d.vide || /exclu|perso|venir|manquant/i.test(String(c.Traitement || ''))) continue;
    out.push({ pf, bien: String(c.Bien || ''), montant: m, mois: d.mois ? `${d.an}-${String(d.mois).padStart(2, '0')}` : null });
  }
  return out;
}
const somme = (xs, f) => xs.reduce((t, x) => t + f(x), 0);
// V5 (06/12) : somme exacte au centime entre brut moins commissions et versements reçus (avant : ±1 €) ; règle de api/_rapprochement.js
const TOLERANCE = TOLERANCE_EUROS_CENTIMES;

// D311 (15/12) : marchand d'un remboursement lu dans le libellé (premier mot utile après les codes de la banque) ; null = illisible
const CODES_BANQUE = /\bcarte\b|\bx\d{4}\b|\bremb(t|ourst?)\b|\bremboursement\b|\bprlv\b|\bprelevement\b|\beuropeen\b|\brefund\b|\bretour\b|\bvir(ement)?\b|\brecu\b|\bsepa\b|\binst\b|\bde\b|\bref\b|\bope\b|\bori\b|\bcommerce\b|\belectroniq\w*|\binc\b|\bsas?\b|\bsarl\b|\bcb\b|\bdu\b|\bachat\b|\bavoir\b|\bmme?\b|\bmr\b|\bjan\w*|\bfev\w*|\bmars\b|\bavr\w*|\bmai\b|\bjuin\b|\bjuil\w*|\baou\w*|\bsep\w*|\boct\w*|\bnov\w*|\bdec\w*/g;
export const marchandRemboursement = (/** @type {string} */ lib) => plat(lib).replace(/\d+/g, ' ').replace(/[^a-z ]/g, ' ').replace(CODES_BANQUE, ' ').split(/\s+/).find((w) => w.length >= 3) || null;
/** D311 : débits de ce marchand lus sur ce compte dans les 120 jours avant l'entrée. Classée seule seulement s'il y en a au moins
 * un ET que tous sont perso (raison « personnel », perso par défaut d'un compte mixte, ou décidé perso) : sinon question. */
const PERSO_RAISONS = () => new Set(['personnel', String(POINTAGE.sansFactureMixte || '')].filter(Boolean));
/** @param {any} l entrée @param {any[]} debits @param {string} m */
const debitsDuMarchand = (l, debits, m) => (debits || []).filter((d) => d && d.compte === l.compte && d.date <= l.date && jour(l.date) - jour(d.date) <= 120
  && plat(d.libelle).replace(/[^a-z ]/g, ' ').split(/\s+/).includes(m));
/** @param {any[]} ds */
const toutPerso = (ds) => ds.length > 0 && ds.every((d) => (d.statut === 'sans facture' && PERSO_RAISONS().has(String(d.raison || ''))) || (d.statut === 'décidé' && /^perso/i.test(String(d.raison || ''))));
/**
 * @param {{ entrees: any[], recettes?: any[], charges?: any[], versements?: string[], historiques?: Record<string, string|null>, decisions?: Record<string, string>, auj?: string, debits?: any[], releves?: any }} o
 * entrees : crédits des relevés pointés [{ compte, date, libelle, montant, sens }] ; recettes, charges : onglets du registre (objets) ;
 * versements : chemins des relevés de versement des plateformes rangés dans LMNP ; historiques : texte des historiques annuels
 * (chemin → texte, lu par entreesDuPointage ; absent ou null = non lu) ; auj : jour (Europe/Paris) du calcul
 */
export function jugerEntreesLMNP({ entrees, recettes = [], charges = [], versements = [], historiques = {}, decisions = {}, auj = aujParis(), debits = [], releves = null }) {
  const credits = (entrees || []).filter((o) => o && o.sens === 'credit' && !E.societes.test(String(o.compte || '')));
  const base = jugerEntrees({ operations: credits, decisions: decisions || {}, memeReponse: true }); // D387
  const lignes = base.lignes;
  const ouvertes = () => lignes.filter((l) => l.statut === 'question' && !l.libelleChange && !l.libelleNonGarde && !l.nonComptee && !l.horsHistorique); // nonComptee : question « Compté : Non » déjà posée
  const classer = (l, extra) => { lignes[lignes.indexOf(l)] = { ...l, statut: 'classée', question: undefined, ...extra }; };
  // 1) une entrée = une ligne du registre (même plateforme ou aucune des deux, bon bien, même montant, date à ±3 jours) ;
  //    ligne « Compté : Non » : question obligatoire qui cite la ligne (marqueur nonComptee), jamais classée d'office
  const ps = places(recettes), prises = new Set(), couples = [];
  for (const l of ouvertes()) for (const p of ps) {
    const t = jour(l.date);
    if (p.montant === cents(l.montant) && t >= p.de && t <= p.a && p.plateforme === plateformeDe(l.libelle) && bienOk(l.compte, p.bien)) couples.push({ l, p, ecart: p.jour != null ? Math.abs(t - p.jour) : Math.max(0, p.de + MARGE - t, t - (p.a - MARGE)) }); // ligne du mois : dans le mois d'abord, puis premier arrivé
  }
  for (const c of couples.sort((a, b) => a.ecart - b.ecart || a.l.date.localeCompare(b.l.date))) {
    if (prises.has(c.p) || !ouvertes().includes(c.l)) continue;
    prises.add(c.p);
    if (/^non$/i.test(c.p.compte.trim())) lignes[lignes.indexOf(c.l)] = { ...c.l, nonComptee: true, question: `Entrée de ${euros(cents(c.l.montant))} le ${fr(c.l.date)} sur le compte ${c.l.compte} (« ${c.l.libelle} ») : même montant que la ${c.p.lib}, notée « Compté : Non » : est-ce bien elle (hors recettes, ex. caution) ou une recette à compter ? Réponse : decider_lmnp.` };
    else classer(c.l, { lib: c.p.lib, sorte: c.p.plateforme ? 'versement' : 'recette' });
  }
  // 1 bis) D344 (16/12/2026) : recette mixte (ex. indemnité d'assurance d'une résidence mixte) : un crédit = une ligne « Compté :
  //    Oui » + une ou des lignes « Compté : Non » du même jour, même bien, même source, hors plateforme, somme au centime ; le groupe
  //    doit être le seul possible pour ce crédit et ne sert qu'une fois
  const groupes = new Map();
  for (const p of ps) if (!p.plateforme && p.jour != null && p.src && !prises.has(p)) { const k = `${p.bien}|${p.src}|${p.dk}`; if (!groupes.has(k)) groupes.set(k, []); groupes.get(k).push(p); }
  const mixtes = [...groupes.values()].filter((g) => g.some((p) => /^oui$/i.test(p.compte.trim())) && g.some((p) => /^non$/i.test(p.compte.trim())));
  for (const l of ouvertes()) {
    if (plateformeDe(l.libelle)) continue;
    const t = jour(l.date), v = cents(l.montant);
    const ok = mixtes.filter((g) => !g.some((p) => prises.has(p)) && somme(g, (p) => p.montant) === v && t >= g[0].de && t <= g[0].a && bienOk(l.compte, g[0].bien));
    if (ok.length !== 1) continue;
    // relecture D344 : deux crédits possibles pour le même groupe = on ne sait pas lequel : question pour les deux
    const g = ok[0], rivaux = ouvertes().filter((x) => !plateformeDe(x.libelle) && cents(x.montant) === v && jour(x.date) >= g[0].de && jour(x.date) <= g[0].a && bienOk(x.compte, g[0].bien));
    if (rivaux.length !== 1) continue;
    ok[0].forEach((p) => prises.add(p));
    classer(l, { lib: `recette mixte : ${ok[0].map((p) => `${p.lib} ${euros(p.montant)} (Compté : ${p.compte.trim()})`).join(' + ')} = l'entrée au centime`, sorte: 'recette mixte' });
  }
  // Plateformes (Airbnb, Booking, Abritel, Cleerz) : le registre note le brut (nuitées, total encaissé) et les commissions à part
  const coms = commissions(charges), pfDe = (l) => plateformeDe(l.libelle);
  const pfOuvertes = (pf, bien) => ouvertes().filter((l) => pfDe(l) === pf && bienOk(l.compte, bien));
  // 2) même mois : versements du mois = brut du mois moins commissions du mois (au centime)
  const mensuelles = ps.filter((p) => p.plateforme && p.unique && !prises.has(p));
  for (const k of new Set(mensuelles.map((p) => `${p.plateforme}|${p.bien}|${p.mois}`))) {
    const [pf, bien, mois] = k.split('|');
    const ls = pfOuvertes(pf, bien).filter((l) => l.date.slice(0, 7) === mois);
    if (!ls.length) continue;
    const brut = somme(mensuelles.filter((p) => `${p.plateforme}|${p.bien}|${p.mois}` === k), (p) => p.montant), com = somme(coms.filter((c) => c.pf === pf && c.bien === bien && c.mois === mois), (c) => c.montant);
    if (Math.abs(somme(ls, (l) => cents(l.montant)) - (brut - com)) > TOLERANCE) continue;
    for (const l of ls) classer(l, { lib: `versements ${pf} de ${mois} (${bien}) : brut ${euros(brut)}${com ? ` moins commissions ${euros(com)}` : ''} au registre = total des versements du mois`, sorte: 'versement' });
  }
  // 3) période : par bien et par plateforme, puis toutes les lignes de la plateforme : tous ses versements de l'année = brut moins
  //    commissions notées (au centime)
  const toutesPf = ps.filter((p) => p.plateforme);
  const periode = (pf, biens) => {
    const brut = somme(toutesPf.filter((p) => p.plateforme === pf && biens.includes(p.bien)), (p) => p.montant), com = somme(coms.filter((c) => c.pf === pf && biens.includes(c.bien)), (c) => c.montant);
    const recus = lignes.filter((l) => pfDe(l) === pf && biens.some((b) => bienOk(l.compte, b)));
    if (!recus.length || Math.abs(somme(recus, (l) => cents(l.montant)) - (brut - com)) > TOLERANCE) return;
    for (const l of recus) if (ouvertes().includes(l)) classer(l, { lib: `versements ${pf} de l'année (${biens.join(', ')}) : brut ${euros(brut)} moins commissions ${euros(com)} au registre = total des versements`, sorte: 'versement' });
  };
  for (const pf of new Set(toutesPf.map((p) => p.plateforme))) {
    const biens = [...new Set(toutesPf.filter((p) => p.plateforme === pf).map((p) => p.bien))];
    for (const b of biens) periode(pf, [b]);
    if (biens.length > 1) periode(pf, biens);
  }
  // 4) relevé de versement rangé dans le dossier d'un bien payé par ce compte (nom : plateforme + montant, daté du jour à ±3 jours, ou du mois)
  const docs = (versements || []).map((v) => ({ v, f: fichierBanque({ nom: String(String(v).split('/').pop()) }), pf: plateformeDe(v) })).filter((x) => x.pf && x.f.date && x.f.montants.length);
  const servis = new Set();
  for (const l of ouvertes()) {
    const pf = pfDe(l);
    const doc = pf && docs.find((x) => !servis.has(x) && x.pf === pf && bienOk(l.compte, x.v) && x.f.montants.includes(cents(l.montant))
      && (x.f.jourConnu ? Math.abs(jour(String(x.f.date)) - jour(l.date)) <= MARGE : Math.abs(jour(l.date) - jour(`${String(x.f.date).slice(0, 7)}-15`)) <= 15 + MARGE));
    if (doc) { servis.add(doc); classer(l, { lib: `versement ${pf} : relevé de versement rangé (${doc.v})`, sorte: 'versement' }); }
  }
  // 4 ter) D346 (16/12/2026) : versement LU dans un relevé de versements de la plateforme (CSV Booking, Abritel, rapports, CRG : sortie
  //    de api/_compta_releves.js normaliserReleves, déjà prise pour la trésorerie) : même plateforme, montant au centime, date dans la
  //    fenêtre du versement, bien du versement payé par ce compte ; seul versement possible pour l'entrée ET seule entrée possible pour
  //    le versement (sinon rien : la question reste)
  const RV = releves && Array.isArray(releves.versements) ? releves.versements.filter((v) => v && v.id && !v.mandant && v.centimes > 0 && v.du && v.au)
    .map((v) => ({ v, biens: [...new Set((releves.lignes || []).filter((x) => x && x.versement === v.id && x.bien).map((x) => x.bien))] })).filter((x) => x.biens.length) : [];
  const vaRV = (l, x) => !!pfDe(l) && plat(pfDe(l)) === plat(x.v.payeur) && x.v.centimes === cents(l.montant) && l.date >= x.v.du && l.date <= x.v.au && x.biens.some((b) => bienOk(l.compte, b));
  for (const l of ouvertes()) {
    const c = RV.filter((x) => vaRV(l, x));
    if (c.length !== 1 || lignes.filter((y) => vaRV(y, c[0])).length !== 1) continue; // relecture D346 : toutes les entrées, classées comprises
    classer(l, { lib: `versement ${pfDe(l)} lu dans ${c[0].v.fichier} (${c[0].v.id.split('|').slice(1).join('|')}, ${c[0].biens.join(', ')}) : ${euros(c[0].v.centimes)} au centime`, sorte: 'versement' });
  }
  // 4 bis) historique annuel des versements de la plateforme rangé dans le dossier d'un bien payé par ce compte, RELU (07/12, COL12) :
  //    versements lus dans le fichier (api/_historique_versements.js) ; une entrée = un versement de l'historique (même montant au
  //    centime, date à ±5 jours, à cheval sur l'année compris) sans départage et UNIQUE sur tous les historiques et toutes les années (3e et 4e
  //    relectures : sûre seulement si un seul versement possible et ce versement une seule entrée possible ; sinon question) ; entrée sans versement dans un historique lu =
  //    question obligatoire ; compte qui paie plusieurs biens : l'entrée doit être rattachée au bien de l'historique (libellé),
  //    sinon question « quel bien ? » ; total de l'historique ≠ entrées du bien reçues pour l'année = écart signalé, bloquant ;
  //    fichier illisible = « non lu », bloquant, il ne classe rien. Relecture du 06/12 : un relevé de versement du mois n'est
  //    jamais pris pour l'historique de l'année ; compte sans bien attitré (biensCompte) : l'historique d'un bien ne couvre rien
  // 5e relecture : un seul historique par bien, plateforme et année : un CSV (ou classeur) lu écarte le PDF du même historique
  //    (ni bloquant ni doublon) ; deux fichiers lus du même type = non lu, « garde un seul fichier »
  const memeHistorique = (x, y) => !!x.bien && !!y.bien && x.bien.id === y.bien.id && x.pf === y.pf && x.an === y.an;
  const lus0 = historiquesAnnuels(versements).map((x) => {
    const bien = bienDuChemin(x.v);
    if (!bien) return { ...x, nonLu: 'bien du fichier introuvable dans son chemin (aucun ou plusieurs biens)' };
    const autres = CONFIG_LMNP.biens.filter((b) => b.type === 'bien' && b.id !== bien.id).map((b) => b.nom);
    const r = lireHistoriqueVersements((historiques || {})[x.v], { neutres: [bien.nom], autres });
    return 'erreur' in r ? { ...x, bien, nonLu: r.erreur } : { ...x, bien, source: r.source, mentions: r.mentions, versements: r.versements.filter((v) => v.date.slice(0, 4) === x.an) };
  });
  // 6e relecture : un CSV sans aucun versement de l'année n'écarte pas le PDF (lu ou non lu selon ses propres règles) ;
  // 8e : chaque fichier écarté est dit à l'écran (« CSV lu, PDF ignoré »), jamais écarté en silence
  const remplacant = (x) => (x.bien && /\.pdf$/i.test(x.v) && lus0.find((y) => y !== x && y.versements && y.versements.length && y.source === 'csv' && memeHistorique(x, y)))
    || (x.versements && !x.versements.length && lus0.find((y) => y !== x && y.versements && y.versements.length && memeHistorique(x, y))) || null;
  const ignores = [];
  const annuels = lus0.filter((x) => {
    const y = remplacant(x);
    if (y) ignores.push(`${x.v} : ignoré : ${/\.pdf$/i.test(x.v) && y.source === 'csv' ? 'CSV lu' : 'autre fichier lu'} pour le même historique (${y.v})${x.nonLu ? ` ; il était non lu (${x.nonLu})` : ''}`);
    return !y;
  }).map((x, _, tous) => (x.versements && tous.some((y) => y !== x && y.versements && y.source === x.source && memeHistorique(x, y))
      ? { ...x, versements: undefined, nonLu: 'deux fichiers lus pour le même historique (même bien, plateforme et année) : garde un seul fichier' } : x));
  const dansFenetre = (l, x) => jour(l.date) >= jour(`${x.an}-01-01`) - MARGE_HISTORIQUE && jour(l.date) <= jour(`${x.an}-12-31`) + MARGE_HISTORIQUE;
  // candidat : même plateforme, période, fichier rangé dans un bien payé par ce compte ; applicable : entrée rattachée à ce bien
  const candidat = (l, x) => { const re = bienDuCompte(l.compte); return !!re && pfDe(l) === x.pf && dansFenetre(l, x) && re.test(x.v); };
  const vaAvec = (l, x) => candidat(l, x) && !!x.bien && bienDeEntree(l) === x.bien.id;
  // 4e relecture : UN appariement pour tous les historiques et toutes les années (une entrée du 02/01 ne sert jamais deux fichiers) ;
  // par montant au centime, dates à ±5 jours ; deux versements possibles, ou un versement à deux entrées possibles = question
  const tous = annuels.flatMap((x) => (x.versements || []).map((v) => ({ x, v })));
  const sures = new Map(), ambigues = new Set(); // clé : la ligne est remplacée quand elle est classée
  const lsH = lignes.filter((l) => annuels.some((x) => x.versements && vaAvec(l, x)));
  for (const c of new Set(lsH.map((l) => cents(l.montant)))) {
    const le = lsH.filter((l) => cents(l.montant) === c), ve = tous.filter((t) => t.v.centimes === c);
    const r = pairesSures(le.map((l) => jour(l.date)), ve.map((t) => jour(t.v.date)), { marge: MARGE_HISTORIQUE, ok: (i, j) => vaAvec(le[i], ve[j].x) });
    for (const [i, j] of r.sures) sures.set(le[i].cle, ve[j]);
    for (const i of r.ambigues) ambigues.add(le[i].cle);
  }
  for (const l of ouvertes()) {
    const lus = annuels.filter((x) => x.versements && candidat(l, x)), nonLus = annuels.filter((x) => x.nonLu && candidat(l, x));
    const regle = POINTAGE.sansFacture.find(([re]) => re.test(plat(l.libelle)));
    if (regle && /entre tes comptes/.test(regle[1])) continue; // virement de Franck vers lui-même : règle du relevé (6)
    const q = (texte) => { lignes[lignes.indexOf(l)] = { ...l, horsHistorique: true, question: `Entrée de ${euros(cents(l.montant))} le ${fr(l.date)} sur le compte ${l.compte} (« ${l.libelle} ») : ${texte} Réponse : decider_lmnp.` }; };
    const applic = lus.filter((x) => vaAvec(l, x));
    if (lus.length && !applic.length && !bienDeEntree(l)) { q(`le compte paie plusieurs biens (${biensDuCompte(l.compte).map((b) => b.nom).join(', ')}) et rien ne rattache cette entrée au bien de l'historique ${pfDe(l)} rangé (${lus.map((x) => x.v).join(', ')}) : quel bien ?`); continue; }
    const sur = sures.get(l.cle);
    if (sur) { classer(l, { lib: `versement ${sur.x.pf} du ${fr(sur.v.date)} (${euros(sur.v.centimes)}) lu dans l'historique ${sur.x.an} rangé (${sur.x.v})`, sorte: 'versement' }); continue; }
    if (ambigues.has(l.cle)) { q(`plusieurs versements ${pfDe(l)} de ce montant à ±${MARGE_HISTORIQUE} jours dans l'historique relu (${applic.map((x) => x.v).join(', ')}), aucun ne lui revient à coup sûr : lequel est-ce ?`); continue; }
    if (applic.length) { q(`aucun versement ${pfDe(l)} de ce montant à ±${MARGE_HISTORIQUE} jours dans l'historique ${applic[0].an} relu (${applic.map((x) => x.v).join(', ')}) : c'est quoi ?`); continue; }
    if (nonLus.length) lignes[lignes.indexOf(l)] = { ...l, historiqueNonLu: nonLus.map((x) => `${x.v} (${x.nonLu})`).join(' ; ') };
  }
  // total : entrées du bien reçues pour l'année de l'historique (celles de l'année, sauf celles servies par un historique d'une
  // autre année, plus celles d'à côté servies par celui-ci : versement du 30/12 reçu le 03/01)
  const servieAilleurs = (l, x) => { const t = sures.get(l.cle); return !!t && t.x !== x && t.x.an !== x.an; };
  // D397 (relecture) : un historique non lu ne dispense de blocage que si son année n'a AUCUNE entrée jugée (rapports Abritel 2019-2025,
  // Cleerz 2025… rangés dans les dossiers) ; une année qui a des entrées reste bloquée par son historique non lu
  const ansEntrees = new Set(credits.map((o) => String(o.date || '').slice(0, 4)).filter((a) => /^\d{4}$/.test(a)));
  const autreAnnee = (/** @type {any} */ h) => ansEntrees.size > 0 && /^\d{4}$/.test(String(h.an)) && !ansEntrees.has(String(h.an));
  const historiquesLus = annuels.map((x) => {
    if (!x.versements) return { chemin: x.v, plateforme: x.pf, an: x.an, ...(x.bien ? { bien: x.bien.nom } : {}), lu: false, raison: x.nonLu }; // 09/12 : bien dit (contrôle des loyers : « rangé mais pas lu »)
    const recues = lignes.filter((l) => vaAvec(l, x) && ((sures.get(l.cle) || {}).x === x || (l.date.slice(0, 4) === x.an && !servieAilleurs(l, x))));
    const totalHistorique = somme(x.versements, (v) => v.centimes), recu = somme(recues, (l) => cents(l.montant)), comptes = [...new Set(recues.map((l) => l.compte))];
    const sur = comptes.length ? comptes.join(', ') : 'ses comptes';
    const sens = recu > totalHistorique ? 'reçu en trop' : 'versements pas reçus';
    const message = `historique ${x.an} des versements ${x.pf} (${x.v}) : ${euros(totalHistorique)} versés selon le fichier, `
      + `${euros(recu)} reçus pour ${x.bien.nom} sur ${sur} : écart de ${euros(Math.abs(recu - totalHistorique))} (${sens})`;
    return { chemin: x.v, plateforme: x.pf, an: x.an, bien: x.bien.nom, lu: true, versements: x.versements.length, totalHistorique, recu,
      ecart: recu - totalHistorique, comptes, ...(x.mentions && x.mentions.length ? { mentions: x.mentions } : {}), ...(recu !== totalHistorique ? { message } : {}) };
  });
  // 5) plateforme pas rapprochée : « pièce attendue » (pièce nommée), non bloquante jusqu'au 15 du mois M+2 ; ensuite elle
  //    passe par les règles du relevé (6) et, sinon, devient une question obligatoire qui nomme la pièce
  for (const l of ouvertes()) {
    const pf = pfDe(l);
    if (!pf) continue;
    const mois = l.date.slice(0, 7), limite = limitePiece(l.date);
    const piece = `relevé de versement ${pf} de ${mois.slice(5)}/${mois.slice(0, 4)} (nom : « ${l.date} - ${pf} - Relevé de versement - ${euros(cents(l.montant))} ») ou historique ${mois.slice(0, 4)} des versements ${pf}, rangé dans le dossier LMNP du bien payé par ${l.compte}`;
    const raison = `versement ${pf} pas rapproché : ni ligne ${pf} de ce montant, ni total du mois ou de l'année (brut moins commissions notées, au centime), ni relevé de versement rangé${l.historiqueNonLu ? `, historique rangé mais non lu : ${l.historiqueNonLu}` : ''}`;
    // 07/12 (COL12) : pièce listée une à une : nom exact à donner, dossier(s) du bien payé par ce compte, date limite
    const detail = { nom: `${l.date} - ${pf} - Relevé de versement - ${euros(cents(l.montant))}.pdf`, nomHistorique: `${mois.slice(0, 4)} - ${pf} - Historique des versements.pdf`, dossiers: dossiersDuCompte(l.compte) };
    if (String(auj) <= limite) lignes[lignes.indexOf(l)] = { ...l, statut: 'pièce attendue', question: undefined, raison, piece, limite, ...detail };
    else lignes[lignes.indexOf(l)] = { ...l, piece, enRetard: `${raison} ; attendu depuis le ${fr(limite)} : ${piece}. Sinon : c'est quoi ?` };
  }
  // 6) règles du relevé (virement entre tes comptes), puis compte mixte : petite entrée sans piste LMNP = décision par émetteur
  //    ou question (point 6, plus rien de deviné) ; au-delà du seuil, question. Le reste : question.
  for (const l of ouvertes()) {
    const lib = plat(l.libelle), regle = POINTAGE.sansFacture.find(([re]) => re.test(lib));
    if (regle && /entre tes comptes/.test(regle[1])) { classer(l, { lib: regle[1], sorte: 'virement interne', piece: undefined, enRetard: undefined }); continue; }
    // D315 (15/12) : payeur dont la nature est écrite avec sa source (config/pointage.json › entrees.horsLmnp) : pas une recette LMNP
    const hors = (E.horsLmnp || []).find(([re]) => re.test(lib));
    if (!l.enRetard && hors) { classer(l, { lib: `pas une recette LMNP : ${hors[1]}`, sorte: 'hors LMNP' }); continue; }
    // D317 (15/12) : crédit qui annule un achat au centime (robots/pointage.mjs › achatsAnnules a marqué ce débit) : pas une recette
    const annule = (debits || []).find((d) => d && d.compte === l.compte && d.annulePar === `${l.date}|${cents(l.montant)}`);
    const jumeaux = annule ? lignes.filter((x) => x.compte === l.compte && x.date === l.date && cents(x.montant) === cents(l.montant)).length : 0; // relecture : 2 crédits identiques = question
    if (!l.enRetard && annule && jumeaux === 1) { classer(l, { lib: `achat du ${fr(annule.date)} annulé : le marchand a rendu le même montant au centime (pas une recette)`, sorte: 'remboursement' }); continue; }
    // D316 (15/12) : remboursement d'une commande : son n° (config › entrees.numeroCommande) est celui d'UN seul débit du même compte,
    // même montant au centime, avant l'entrée ; classé seulement si ce débit est perso (sinon les règles suivantes, puis question)
    const cmd = !l.enRetard && E.numeroCommande instanceof RegExp ? (lib.match(E.numeroCommande) || [])[0] : null;
    const dCmd = cmd ? (debits || []).filter((d) => d && d.compte === l.compte && d.date <= l.date && plat(d.libelle).includes(cmd) && cents(d.montant) === cents(l.montant)) : [];
    if (dCmd.length === 1 && toutPerso(dCmd)) { classer(l, { lib: `remboursement de la commande ${cmd} (pas une recette) : même n° et même montant que le débit perso du ${fr(dCmd[0].date)} sur ce compte`, sorte: 'remboursement' }); continue; }
    // D311 (15/12) : code de remboursement écrit par la banque (config/pointage.json › entrees.remboursements) = remboursement d'un
    // achat, pas une recette (PCG : avoir = réduction de la charge), le relevé est la pièce ; question si le marchand est illisible
    // ou si une dépense de ce marchand sur ce compte est comptée ou attendue hors perso dans les 120 jours avant
    if (!l.enRetard && E.remboursements instanceof RegExp && E.remboursements.test(lib.split(' / ')[0])) { // code dans la 1re partie du libellé : bunq colle parfois l'opération suivante après « / »
      const m = marchandRemboursement(l.libelle);
      const ds = m ? debitsDuMarchand(l, debits, m) : [];
      if (m && toutPerso(ds)) { classer(l, { lib: `remboursement d’un achat (pas une recette) : remboursement écrit par la banque, marchand « ${m} », ${ds.length} dépense(s) de ce marchand sur ce compte dans les 120 jours avant, toutes perso`, sorte: 'remboursement' }); continue; }
      if (m) { lignes[lignes.indexOf(l)] = { ...l, question: `Entrée de ${euros(cents(l.montant))} le ${fr(l.date)} sur le compte ${l.compte} (« ${l.libelle} ») : remboursement d'un achat de « ${m} » ; ${ds.length ? 'une dépense de ce marchand sur ce compte est comptée ou attendue hors perso dans les 120 jours avant : à déduire de cette dépense ?' : 'aucune dépense de ce marchand lue sur ce compte dans les 120 jours avant : de quel achat ?'} Réponse : decider_lmnp.` }; continue; }
    }
    if (l.enRetard) { lignes[lignes.indexOf(l)] = { ...l, question: `Entrée de ${euros(cents(l.montant))} le ${fr(l.date)} sur le compte ${l.compte} (« ${l.libelle} ») : ${l.enRetard}`, enRetard: undefined }; continue; }
    const mixte = !regle && POINTAGE.comptesMixtes.test(l.compte) && !E.pisteMixte.test(lib);
    // point 6 (07/12) : plus de « perso probable » deviné au montant. Petite entrée d'un compte mixte sans mot LMNP : classée
    // seulement par une décision de la personne pour son émetteur (clé « emetteur|<émetteur> » = « perso|AAAA-MM-JJ », de
    // l'année ou de la précédente) ; sinon question, avec la réponse groupée possible (une fois pour toutes ses entrées).
    const petite = mixte && cents(l.montant) <= E.seuilMixte * 100, em = petite ? emetteurEntree(l.libelle) : null;
    const dEm = em ? dateDecision(decisions[cleDecisionEmetteur(em)], 'perso') : null;
    if (em && dEm) { classer(l, { lib: raisonEmetteur(em, dEm), sorte: 'perso', emetteur: em }); continue; }
    if (petite) {
      lignes[lignes.indexOf(l)] = { ...l, ...(em ? { emetteur: em } : {}), question: `Entrée de ${euros(cents(l.montant))} le ${fr(l.date)} sur le compte ${l.compte} (« ${l.libelle} ») : compte mixte, aucun mot LMNP et aucune recette de ce montant à ±${MARGE} jours dans l'onglet Recettes du registre LMNP : c'est quoi ?${em ? ` Si c'est perso, une seule réponse vaut pour toutes les entrées de « ${em} » de ${E.seuilMixte} € au plus (cle ${cleDecisionEmetteur(em)}).` : ''}` };
      continue;
    }
    const pourquoi = mixte ? `compte mixte, plus de ${E.seuilMixte} € sans mot LMNP, et aucune recette de ce montant à ±${MARGE} jours dans l'onglet Recettes du registre LMNP`
      : regle ? `libellé connu seulement en débit (${regle[1]}) et aucune recette de ce montant à ±${MARGE} jours dans l'onglet Recettes du registre LMNP`
        : `aucune recette de ce montant à ±${MARGE} jours dans l'onglet Recettes du registre LMNP`;
    lignes[lignes.indexOf(l)] = { ...l, question: `Entrée de ${euros(cents(l.montant))} le ${fr(l.date)} sur le compte ${l.compte} (« ${l.libelle} ») : ${pourquoi} : c'est quoi ?` };
  }
  const questions = lignes.filter((l) => l.statut === 'question');
  return {
    total: lignes.length,
    classees: lignes.filter((l) => l.statut === 'classée').length,
    decidees: lignes.filter((l) => l.statut === 'décidée').length,
    questions: questions.map(({ cle, compte, date, montant, libelle, question, piece, nonComptee, emetteur }) => ({ cle, compte, date, montant, libelle, question, ...(piece ? { piece } : {}), ...(nonComptee ? { nonComptee } : {}), ...(emetteur ? { emetteur, cleEmetteur: cleDecisionEmetteur(emetteur) } : {}) })),
    // 06/12 (COL12) : plus de « à vérifier » : chaque entrée de plateforme pas encore rapprochée a sa pièce nommée et sa date limite
    piecesAttendues: lignes.filter((l) => l.statut === 'pièce attendue').map(({ cle, compte, date, montant, libelle, raison, piece, limite, nom, nomHistorique, dossiers }) => ({ cle, compte, date, montant, libelle, raison, piece, limite, nom, nomHistorique, dossiers })),
    // point 6 (07/12) : décisions par émetteur en vigueur, avec le nombre d'entrées qu'elles classent (relecture, annulation possible)
    emetteursDecides: Object.entries(decisions || {}).filter(([k, v]) => /^emetteur\|/.test(k) && dateDecision(v, 'perso')).map(([k, v]) => ({ cle: k, emetteur: k.slice(9), le: dateDecision(v, 'perso'), entrees: lignes.filter((l) => l.emetteur === k.slice(9) && l.statut === 'classée').length })),
    // 07/12 (COL12) : historiques annuels relus : versements lus, total comparé aux entrées reçues ; écart signalé ; non lu dit
    historiques: historiquesLus,
    ecarts: historiquesLus.filter((h) => h.message).map((h) => h.message),
    historiquesNonLus: historiquesLus.filter((h) => !h.lu && !autreAnnee(h)).map((h) => `${h.chemin} : non lu (${h.raison}) : ${ouCSV(h.plateforme)}`),
    historiquesAutresAnnees: historiquesLus.filter((h) => !h.lu && autreAnnee(h)).map((h) => `${h.chemin} : historique ${h.an}, autre année que les entrées jugées : ne bloque pas`), // D397
    // 8e : fichiers écartés parce qu'un autre fichier lu couvre le même historique (« CSV lu, PDF ignoré »), dits à l'écran
    historiquesIgnores: ignores,
    // 7e relecture : lignes ignorées (versement non effectué ou non prouvé), montrées à l'écran
    mentions: historiquesLus.flatMap((h) => (h.mentions || []).map((m) => `${h.chemin} : ${m}`)),
    lignes,
    // 07/12 (relecture) : écart de total ou historique non lu = banque bloquante (pas seulement 99 % à l'écran)
    bloquant: questions.length > 0 || historiquesLus.some((h) => (!h.lu && !autreAnnee(h)) || h.message)
  };
}

export const CONSIGNE_ENTREES_LMNP = `Chaque entrée « c'est quoi ? » : cherche-la (onglet Recettes du registre, relevé de la plateforme, mails) ; sinon demande à ${PRENOM}. Réponse : decider_lmnp avec cle = banque.entrees.questions[].cle, decision = ce que c'est en clair (ex. « caution du locataire, à rendre »), libelle = banque.entrees.questions[].libelle. Si la question a un cleEmetteur et que ${PRENOM} dit que c'est perso : decider_lmnp avec cle = cleEmetteur, decision « perso », libelle = le libellé de l'entrée (vaut pour toutes les petites entrées de cet émetteur, cette année et l'année suivante seulement) ; banque.entrees.emetteursDecides les liste ; « annule » sur la même clé les remet en questions.`;
export const CONSIGNE_PIECES_LMNP = "Chaque entrée de banque.entrees.piecesAttendues : télécharge la pièce nommée (piece) sur le site de la plateforme et range-la dans le dossier LMNP du bien, nom comme indiqué ; ou, si tu sais ce que c'est, decider_lmnp (cle, decision, libelle). Après la date limite, elle devient une question obligatoire.";
// 8e relecture : où télécharger l'export CSV de chaque plateforme (consigne donnée à Franck pour un historique non lu).
// Chemins relevés le 07/12/2026 dans les pages d'aide officielles : Airbnb (airbnb.com/help/article/3632),
// Booking (partner.booking.com, « Recevoir des versements par virement »), Abritel (aide.abritel.fr, « Télécharger votre rapport de versements »).
// Cleerz : aucune aide publique trouvée, donc pas de chemin inventé.
const OU_CSV = {
  Airbnb: 'Airbnb : Revenus > Historique des transactions > Versements effectués > Exporter en CSV, sur l\'année entière',
  Booking: 'Booking : Extranet > Comptabilité > relevés de versement > Télécharger en CSV (ou XLS), sur l\'année entière',
  Abritel: 'Abritel : Espace Propriétaire > Paiements > Relevés et rapports > onglet Versements > télécharger, sur l\'année entière',
  Cleerz: 'Cleerz : demander à Cleerz le tableau des reversements de l\'année (aucun export public connu)'
};
export const ouCSV = (pf) => `télécharge l'export CSV de la plateforme (${OU_CSV[/** @type {keyof typeof OU_CSV} */ (pf)] || `${pf} : export CSV ou tableur des versements de l'année`}) et range-le dans le même dossier`;
export const CONSIGNE_HISTORIQUES_LMNP = "banque.entrees.ecarts : total d'un historique annuel de plateforme différent des entrées reçues : "
  + `cherche le versement manquant ou en trop (autre compte, relevé pas encore pointé) et dis-le à ${PRENOM}. `
  + "banque.entrees.historiquesNonLus : fichier illisible, il ne classe rien : télécharge l'export CSV (ou tableur) de la plateforme et range-le dans le même dossier "
  + "(où le trouver : dit dans chaque ligne ; Airbnb : Revenus > Historique des transactions > Exporter en CSV ; Booking : Extranet > Comptabilité > relevés de versement ; Abritel : Paiements > Relevés et rapports > Versements) ; un PDF ne se lit que si ses montants restent sous 1 000 € (sans milliers) et qu'il annonce son total. "
  + "banque.entrees.historiquesIgnores : fichier écarté parce qu'un autre fichier lu couvre le même historique (ex. CSV lu, PDF ignoré) : rien à faire. "
  + `banque.entrees.mentions : lignes d'historique ignorées (versement non effectué ou non prouvé), à dire à ${PRENOM} si une entrée reste en question.`;
// D346 : relevés de versement lus (lire.releves), une panne de lecture = rien de plus classé (jamais bloquant ni deviné)
const relevesLus = async (/** @type {any} */ lire) => { if (!lire || !lire.releves) return null; try { return await lire.releves(); } catch (e) { if (e && e.reconnect) throw e; return null; } };
/**
 * Entrées du pointage déposé, jugées avec le registre et les décisions du moment (résumé pour l'écran et etat_lmnp).
 * Onglets Recettes et Charges lus une seule fois par calcul (lire.registre). Entrées au-delà de la coupure du dépôt : alerte.
 * @param {any} p contenu de « Pointage bancaire.json »
 * @param {{ registre: () => Promise<{ recettes: any[]|null, charges: any[]|null }>, decisions: () => Promise<any>, texte?: (chemin: string) => Promise<string|null>, releves?: () => Promise<any> }} lire
 * @param {{ close?: boolean }} [o] année close : écarts et historiques non lus ne bloquent pas
 */
export async function entreesDuPointage(p, lire, { close = false } = {}) {
  if (!p || !Array.isArray(p.entrees)) return { absent: true, bloquant: false, questions: [], piecesAttendues: [], consigne: "entrées d'argent pas encore déposées par le robot lmnp-pointage : jugées à son prochain passage" };
  let reg, decisions;
  try { [reg, decisions] = await Promise.all([lire.registre(), lire.decisions()]); } catch (e) {
    if (e && e.reconnect) throw e;
    return { erreur: `entrées d'argent non jugées : ${(e && e.message) || e}`, bloquant: true, questions: [], piecesAttendues: [] };
  }
  if (!reg || !Array.isArray(reg.recettes)) return { erreur: "entrées d'argent non jugées : onglet Recettes du registre LMNP introuvable", bloquant: true, questions: [], piecesAttendues: [] };
  // 07/12 (COL12) : texte de chaque historique annuel rangé (lire.texte) ; une lecture qui échoue = historique « non lu », jamais classé
  const historiques = /** @type {Record<string, string|null>} */ ({});
  await Promise.all(historiquesAnnuels(p.versements || []).map(async (x) => { try { historiques[x.v] = lire.texte ? await lire.texte(x.v) : null; } catch (e) { if (e && e.reconnect) throw e; historiques[x.v] = null; } }));
  const r = jugerEntreesLMNP({ entrees: p.entrees, recettes: reg.recettes, charges: reg.charges || [], versements: p.versements || [], historiques, decisions: decisions || {}, debits: (Array.isArray(p.lignes) ? p.lignes : []).filter((x) => x && x.sens !== 'credit'), releves: await relevesLus(lire) }); // D311, D346
  const coupees = Number(p.entreesCoupees) || 0;
  // relecture 2 : année close : écarts et historiques non lus gardés pour mémoire, sans bloquer ni s'afficher
  if (close && (r.ecarts.length || r.historiquesNonLus.length)) Object.assign(r, { anneeClose: { ecarts: r.ecarts, historiquesNonLus: r.historiquesNonLus }, ecarts: [], historiquesNonLus: [], bloquant: r.questions.length > 0 });
  const histo = r.ecarts.length || r.historiquesNonLus.length;
  const consigne = [r.questions.length ? CONSIGNE_ENTREES_LMNP : '', r.piecesAttendues.length ? CONSIGNE_PIECES_LMNP : '', histo ? CONSIGNE_HISTORIQUES_LMNP : ''].filter(Boolean).join(' ');
  return { ...r, lignes: undefined, ...(coupees ? { alerte: `entrées non jugées : ${coupees} (au-delà de la coupure du dépôt)`, bloquant: true } : {}),
    ...(consigne ? { consigne } : {}) };
}

// 07/12 (relecture) : texte d'un historique rangé, lu avec sa date de modification (mémoire de texteDe invalidée s'il change)
// @param {string} racine dossier LMNP @param {string} chemin relatif @param {{ meta: (p: string) => Promise<any>, texteDe: (f: any) => Promise<string> }} deps
export async function texteHistorique(racine, chemin, { meta, texteDe }) {
  const i = chemin.lastIndexOf('/'), dossier = `${racine}${i > 0 ? '/' + chemin.slice(0, i) : ''}`, nom = chemin.slice(i + 1);
  const m = await meta(`${dossier}/${nom}`);
  if (!m || !m.lastModifiedDateTime) throw new Error('fichier introuvable dans OneDrive');
  return texteDe({ dossier, nom, modifie: m.lastModifiedDateTime, colonnes: /\.xlsx$/i.test(nom) }); // classeur : cellules à leur colonne
}

const CLE_EMETTEUR = /^emetteur\|([^|\n]{2,60})$/;
/**
 * Point 6 (07/12) : « perso » pour toutes les petites entrées (seuilMixte) d'un émetteur sur un compte mixte, décidé par la personne
 * (decider_lmnp, cle banque.entrees.questions[].cleEmetteur, decision « perso »), ou « annule » pour revenir aux questions à
 * l'unité. Gardé « perso|AAAA-MM-JJ » ou « non|AAAA-MM-JJ » dans « Pointage décisions.json » de l'année, avec un libellé
 * d'exemple (clé libelle|emetteur|…) ; vaut aussi l'année suivante (celle de l'année gagne). La clé doit être celle que le
 * moteur produit (emetteurEntree) : clé inventée, mal écrite ou générique refusée. Refusé sans sauvegarde de moins de 26 h.
 */
export async function deciderEmetteurLMNP(at, an, cle, decision, { motif = '', libelle = '', jour = aujParis() } = {}) {
  const m = CLE_EMETTEUR.exec(String(cle || '')), dec = String(decision || '').trim().toLowerCase();
  if (!m || emetteurEntree(m[1]) !== m[1] || !/^(perso|annule)$/.test(dec)) return { erreur: 'décision illisible : cle = questions[].cleEmetteur, decision « perso » ou « annule »' };
  const L = await import('./_lmnp.js');
  if (!(an = anValide(an))) return { erreur: 'année illisible' };
  const { verrou } = await porteEcriture({ periode: { decl: 'lmnp', an }, motif });
  const chemin = L.decisionsChemin(an), d = `${dec === 'perso' ? 'perso' : 'non'}|${jour}`, lib = String(libelle || '').trim().slice(0, 200);
  return enFile(`decisions|${chemin}`, async () => {
    const decisions = await L.lireJsonStrict(at, chemin);
    const avantV = decisions[cle];
    decisions[cle] = d;
    if (lib) decisions[`libelle|${cle}`] = lib;
    const { version } = await avecVersion({ verrou, cle, avant: avantV, apres: d }, async () => {
      const r = await fetch(`https://graph.microsoft.com/v1.0${L.cheminApi(chemin)}:/content`, { method: 'PUT', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' }, body: JSON.stringify(decisions) });
      if (!r.ok) throw new Error('OneDrive a refusé (' + r.status + ')');
    });
    L.oublierEtat();
    return version ? { ok: true, version } : { ok: true };
  });
}

const CLE_ENTREE = /^banque\|[^|]{1,60}\|20\d\d-\d\d-\d\d\|\d+\.\d\d\|c([2-9]|[1-9]\d)?$/;
// Réponse sur une entrée (decider_lmnp, clé …|c) : la raison en clair et le libellé de l'entrée, gardés ensemble dans
// « Pointage décisions.json » de l'année. Rien n'est effacé ; refusé sans sauvegarde de moins de 26 h.
export async function deciderEntreeLMNP(at, an, cle, decision, libelle, { motif = '' } = {}) {
  const d = String(decision || '').trim();
  if (!CLE_ENTREE.test(String(cle || '')) || d.length < 3 || d.length > 160 || /[|\n]/.test(d)) return { erreur: 'décision illisible' };
  const l = String(libelle || '').trim();
  if (!l || l.length > 200) return { erreur: 'libellé de l’entrée obligatoire (banque.entrees.questions[].libelle)' };
  const L = await import('./_lmnp.js');
  if (!(an = anValide(an))) return { erreur: 'année illisible' };
  const { verrou } = await porteEcriture({ periode: { decl: 'lmnp', an }, motif }); // 05/12 (SEC1, ST2) : sauvegarde de moins de 26 h ; 06/12 (V6) : période validée = motif écrit
  const chemin = L.decisionsChemin(an);
  return enFile(`decisions|${chemin}`, async () => { // V6 : même file que deciderDoc et deciderPointage sur ce fichier
    const decisions = await L.lireJsonStrict(at, chemin);
    const avantV = decisions[cle];
    decisions[cle] = d;
    decisions[cleLibelle(cle)] = l;
    const { version } = await avecVersion({ verrou, cle, avant: avantV, apres: d }, async () => { // V6 : l'ancienne décision reste lisible ; confirmée seulement si OneDrive accepte
      const r = await fetch(`https://graph.microsoft.com/v1.0${L.cheminApi(chemin)}:/content`, {
        method: 'PUT',
        headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' },
        body: JSON.stringify(decisions)
      });
      if (!r.ok) throw new Error('OneDrive a refusé (' + r.status + ')');
    });
    L.oublierEtat(); // seul le cache de l'état LMNP (les points réglés restent)
    return version ? { ok: true, version } : { ok: true };
  });
}
