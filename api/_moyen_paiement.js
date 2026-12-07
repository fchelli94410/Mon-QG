// Moyen de paiement d'aujourd'hui de chaque abonnement ou paiement récurrent (06/12/2026, exigence COL17, DC10 ;
// docs/AUDIT-PROMPT-COLLECTE-2026-12-06.md). Décision de Franck : « payé avec un moyen FCI (compte, carte, PayPal FCI) = FCI ».
// - Sources (rien n'est relu ni rejugé) : le pointage bancaire de l'année et de la précédente (« Pointage bancaire.json » :
//   débits de TOUS les comptes lus par le robot, perso, LMNP, FCI, Chelsy ; ses dépenses ventilées par société) et les
//   dépenses PayPal perso jugées (api/_gestion.js › paypalJugees). Le prélèvement « PayPal » d'une banque n'est pas un
//   marchand : la dépense PayPal le remplace (son « via » dit quel compte a payé PayPal).
// - Paiement récurrent : même marchand payé au moins 2 mois différents, ou abonnement annuel connu (catalogue « Factures et
//   notes de frais » de FCI, config/gestion.json). Virements, retraits, prêts et frais bancaires : pas des abonnements.
// - Pour chacun : le dernier moyen de paiement (compte, carte ou PayPal, et sa date) et la société qui doit payer :
//   décision du pointage (« fci: … », « perso », « LMNP … »), sinon destination par défaut (Bolt/Uber FCI), sinon catalogue
//   des abonnements de FCI, sinon dépense ventilée FCI/Chelsy par le robot des dépenses (PayPal compris), sinon compte de la
//   société, sinon LMNP (justifié sur un compte des biens), sinon perso (« personnel », « perso probable »), sinon « à trancher ».
//   Catalogue FCI contredit par une décision « perso » ou par la règle « personnel » du pointage (« ovh sas ») = « à trancher ».
// - FCI doit payer et le dernier paiement n'est pas un moyen FCI = « RIB à changer : <marchand> payé par <moyen> » : UNE
//   tâche par marchand dans la liste de Franck (H4, tâches du robot « garde »), fermée toute seule au premier débit par un
//   moyen FCI. Destination « par défaut » (Bolt/Uber) : jamais de « RIB à changer » (la note de frais FCI suffit, COL16).
//   Vraie panne d'une source : aucune tâche fermée ; source pas encore là (pointage ou export PayPal « à venir ») : rien bloqué.
// - Étape de nuit séparée (op garde, quoi=rib, .github/workflows/controles-nuit.yml) : pointage des 2 années lu en parallèle,
//   PayPal jugé avec ce pointage (pas relu). La table est gardée (qg_etat « moyens-paiement ») et rendue par etat_gestion,
//   filtrée par société (futur tableau des sites, COL14).
// Règles pures + robot à dépendances injectables (tests/moyen-paiement.test.js).
import { POINTAGE, SOCIETES_TENUES, SOCIETE_ABONNEMENTS, RE_DEBUT_SOCIETE, societeDuCompte, PRENOM } from './_config.js';
import { fournisseurDuLibelle } from './_papiers_demandes.js';
import { valeurEtat } from './_etat.js';
import { statutJuge } from './_banque_juge.js';

const plat = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const fr = (d) => String(d || '').slice(0, 10).split('-').reverse().join('/');
const euros = (n) => Number(n).toFixed(2).replace('.', ',');
const moisIndex = (d) => Number(String(d).slice(0, 4)) * 12 + Number(String(d).slice(5, 7)) - 1;
export const CLE_ETAT = 'moyens-paiement';

// Abonnements de FCI connus (catalogue « Ce qui manque » de FCI, groupe des factures et frais) : nom, mots, fréquence
export const CATALOGUE = (() => {
  // 07/12 (T13) : société qui paie les abonnements lue dans config/gestion.json (payeAbonnements)
  const s = SOCIETE_ABONNEMENTS, g = ((s && s.groupes) || []).find((x) => x.id === 'frais');
  return ((g && g.docs) || []).filter((d) => d.mots instanceof RegExp && String(d.mots) !== '/./' && /^(mois|an)$/.test(d.freq))
    .map((d) => ({ id: d.id, nom: d.nom, re: d.mots, freq: d.freq, societe: s ? s.court : '' }));
})();

// Société lue dans une décision ou une destination du pointage
/** @param {string} t @returns {string|null} nom court d'une société tenue (config), 'LMNP', 'perso' ou null */
export function societeDe(t) {
  const s = plat(t);
  const debut = (m) => new RegExp(`^${plat(m).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(s);
  const soc = SOCIETES_TENUES.find((x) => debut(x.id) || debut(x.court)); // 07/12 (T13) : sociétés lues dans config/gestion.json
  if (soc) return soc.court;
  if (/^lmnp\b/.test(s)) return 'LMNP';
  if (/^(perso|personnel)\b/.test(s)) return 'perso';
  return null;
}
export const estCompteFci = (compte) => { const s = societeDuCompte(compte); return !!s && s === SOCIETE_ABONNEMENTS; }; // compte de la société qui paie les abonnements (config)

// Moyen de paiement d'un débit : « carte Trade Republic », « prélèvement BRED », « PayPal (prélevé sur Crédit Agricole) »…
/** @param {any} l @returns {{ moyen: string, compte: string, fci: boolean }} */
export function moyenDe(l) {
  if (l.compte === 'PayPal') {
    const via = l.via ? String(l.via).split('|')[0] : '';
    const f = l.financement && l.financement.type;
    return { moyen: `PayPal${via ? ` (prélevé sur ${via})` : f === 'carte' ? ' (carte)' : f === 'solde' ? ' (solde)' : ''}`, compte: via ? `PayPal/${via}` : 'PayPal', fci: estCompteFci(via) };
  }
  const lib = plat(l.libelle), compte = String(l.compte || '?');
  const carte = /^(cb|carte|paiement par carte|facture carte|achat)\b|\bcarte x?\d{4}\b|\b(transaction|card|kartenzahlung)\b/.test(lib) || /^Trade Republic/.test(compte);
  const prlv = /^(prlv|prelevement|prelvt)\b/.test(lib);
  return { moyen: `${carte ? 'carte' : prlv ? 'prélèvement' : 'compte'} ${compte}`, compte, fci: estCompteFci(compte) };
}

// virements, retraits, frais et prêts : règles « sans facture » du pointage (mêmes raisons) et libellés du relevé de FCI
const RAISON_NON = /virement entre|ch[ée]ance de pr[êe]t|frais bancaires|assurance emprunteur|apport au gestionnaire/i;
const NON_ABONNEMENT = [/\bvir(ement)?\b|\bvir inst\b|ret(rait)? dab|\bretrait\b|\bcotis(ation)? (offre|carte)|offre (compte|pro)|commission|\binterets?\b|\bech(eance)? pret|\bpret \d|ristourne|tenue de compte|\bfrais\b/,
  ...(POINTAGE.sansFacture || []).filter(([, r]) => RAISON_NON.test(r)).map(([re]) => re)];
const MOT_BRUIT = /^(transaction|kartenzahlung|card|paiement|carte|cb|prlv|sepa|achat|ste|societe)$/;
/** Le débit est-il un paiement à un marchand (pas un virement, un retrait, un prêt, des frais, ni le prélèvement PayPal) ? */
export function estPaiement(l) {
  if (!l || l.sens === 'credit' || typeof l.montant !== 'number' || !/^20\d\d-\d\d-\d\d$/.test(String(l.date || ''))) return false;
  const lib = plat(l.libelle || l.nom);
  if (l.compte !== 'PayPal' && /paypal/.test(lib)) return false;
  return !NON_ABONNEMENT.some((re) => re.test(lib)) && !RAISON_NON.test(String(l.raison || ''));
}

// Marchand d'un débit : abonnement du catalogue (nom du catalogue), sinon premier mot utile du fournisseur lu dans le libellé
/** @param {any} l @returns {{ cle: string, nom: string, cat: any } | null} */
export function marchandDe(l) {
  const t = l.compte === 'PayPal' ? l.nom || l.libelle : l.libelle;
  const mot = String(fournisseurDuLibelle(t) || '').split(' ').find((w) => w.length >= 2 && !MOT_BRUIT.test(w));
  if (!mot) return null;
  // le mot du catalogue doit être celui du marchand (« Prlv URSSAF D'ile De France » n'est pas un Navigo « Île-de-France »)
  const cat = CATALOGUE.find((c) => { const m = c.re.exec(plat(t)); return m && plat(m[0]).includes(mot); });
  if (cat) return { cle: `${SOCIETE_ABONNEMENTS ? plat(SOCIETE_ABONNEMENTS.id) : 'societe'}-${cat.id}`, nom: cat.nom, cat }; // clé gardée « fci-… » pour FCI (table de la nuit)
  return { cle: mot, nom: mot.charAt(0).toUpperCase() + mot.slice(1), cat: null };
}

function frequence(paiements, cat) {
  if (cat && cat.freq === 'an') return 'annuel';
  const m = [...new Set(paiements.map((p) => moisIndex(p.date)))].sort((a, b) => a - b);
  if (m.length < 2) return 'une fois';
  const ecarts = m.slice(1).map((x, i) => x - m[i]).sort((a, b) => a - b), med = ecarts[Math.floor(ecarts.length / 2)];
  return med <= 1 ? 'mensuel' : med >= 11 ? 'annuel' : `irrégulier (${m.length} mois)`;
}

// Société qui doit payer (voir l'ordre en tête de fichier) : { societe, pourquoi }
function doitPayer(paiements, cat, depParCle) {
  const recents = [...paiements].reverse(), soc = (p) => societeDe(p.destination || p.raison);
  const dec = recents.find((p) => p.statut === 'décidé' && soc(p) && !p.parDefaut), defaut = recents.find((p) => p.statut === 'décidé' && soc(p) && p.parDefaut);
  const regle = recents.find((p) => /^personnel/i.test(String(p.raison || '')));
  if (cat && (dec ? soc(dec) === 'perso' : regle)) return { societe: 'à trancher', pourquoi: `contradiction : ${dec ? `décision « ${String(dec.raison).slice(0, 60)} » du ${fr(dec.date)}` : `règle du pointage « ${regle.raison} »`} contre l'abonnement de ${cat.societe} « ${cat.nom} »` };
  if (dec) return { societe: soc(dec), pourquoi: `décision du ${fr(dec.date)} : ${String(dec.raison || dec.destination).slice(0, 80)}` };
  if (defaut) return { societe: soc(defaut), pourquoi: String(defaut.raison || defaut.destination).slice(0, 80), parDefaut: true };
  if (cat) return { societe: cat.societe, pourquoi: `abonnement de ${cat.societe} connu (« ${cat.nom} »)` };
  const dep = recents.map((p) => depParCle.get(p.cle)).find((d) => d && SOCIETES_TENUES.some((x) => x.court === d.societe));
  if (dep) return { societe: dep.societe, pourquoi: `dépense ${dep.societe} (robot des dépenses, ${dep.statut || '?'})`, ...(dep.parDefaut ? { parDefaut: true } : {}) };
  for (const x of SOCIETES_TENUES) if (paiements.every((p) => societeDuCompte(p.compte) === x)) return { societe: x.court, pourquoi: `toujours payé par le compte de ${x.nom}` };
  if (paiements.some((p) => statutJuge(p) === 'justifié' && p.compte !== 'PayPal' && !RE_DEBUT_SOCIETE.test(String(p.compte)))) return { societe: 'LMNP', pourquoi: 'justifié par une facture des biens LMNP' };
  if (paiements.some((p) => /^perso\b|personnel|perso probable/i.test(String(p.raison || '')))) return { societe: 'perso', pourquoi: 'dépense personnelle (règle du pointage)' };
  return { societe: 'à trancher', pourquoi: 'aucune décision ni règle : à trancher (decider_lmnp ou decider_gestion)' };
}

/**
 * Table des paiements récurrents, tous comptes confondus.
 * @param {{ lignes?: any[], depenses?: any[], paypal?: any[] }} s lignes : débits du pointage ; depenses : lignes ventilées
 *   (Pointage bancaire.json › depenses.lignes) ; paypal : dépenses PayPal jugées
 */
export function moyensDePaiement({ lignes = [], depenses = [], paypal = [] } = {}) {
  const depParCle = new Map((depenses || []).filter((d) => d && d.cle).map((d) => [d.cle, d]));
  const vus = new Set(), groupes = new Map();
  // dépenses PayPal classées FCI ou Chelsy par le robot des dépenses (déposées avec le pointage) : vues même sans export PayPal lu
  const depPaypal = (depenses || []).filter((x) => x && x.compte === 'PayPal').map((x) => ({ ...x, nom: x.libelle, sens: 'debit' }));
  for (const l of [...(lignes || []), ...(paypal || []).map((p) => ({ ...p, compte: 'PayPal' })), ...depPaypal]) {
    if (!estPaiement(l)) continue;
    const cle = l.cle || `${l.compte}|${l.date}|${euros(l.montant)}|${l.libelle}`;
    if (vus.has(cle)) continue; // pointage de deux années : un débit n'est compté qu'une fois
    vus.add(cle);
    const m = marchandDe(l);
    if (!m) continue;
    if (!groupes.has(m.cle)) groupes.set(m.cle, { ...m, paiements: [] });
    groupes.get(m.cle).paiements.push({ ...l, cle });
  }
  const table = [];
  for (const g of groupes.values()) {
    const p = g.paiements.sort((a, b) => a.date.localeCompare(b.date) || (a.heure || '').localeCompare(b.heure || ''));
    const mois = new Set(p.map((x) => x.date.slice(0, 7))).size;
    if (mois < 2 && !(g.cat && g.cat.freq === 'an')) continue;
    const der = p[p.length - 1], mo = moyenDe(der), d = doitPayer(p, g.cat, depParCle);
    table.push({ cle: g.cle, marchand: g.nom, moyen: mo.moyen, moyen_fci: mo.fci, doit_payer: d.societe, pourquoi: d.pourquoi, ...(d.parDefaut ? { par_defaut: true } : {}),
      dernier: { date: der.date, montant: der.montant, libelle: String(der.libelle || der.nom || '').slice(0, 80) }, frequence: frequence(p, g.cat), paiements: p.length, mois });
  }
  return table.sort((a, b) => a.marchand.localeCompare(b.marchand, 'fr'));
}

/** Lignes « RIB à changer » : FCI doit payer, dernier paiement hors moyen FCI. Une par marchand. */
export const ribAChanger = (table) => (table || []).filter((r) => SOCIETE_ABONNEMENTS && r.doit_payer === SOCIETE_ABONNEMENTS.court && !r.moyen_fci && !r.par_defaut)
  .map((r) => ({ cle: r.cle, marchand: r.marchand, moyen: r.moyen, dernier: r.dernier, texte: `RIB à changer : ${r.marchand} payé par ${r.moyen}` }));

/** Tâche de la liste de Franck (H4) pour une ligne « RIB à changer » ; titre coupé à 120 comme le cœur (api/_coeur/index.js). */
const S_ABO = SOCIETE_ABONNEMENTS ? SOCIETE_ABONNEMENTS.court : 'la société';
export const cleTacheRib = (cle) => `rib:${encodeURIComponent(cle)}:`;
export function tacheRib(r) {
  return {
    titre: r.texte.slice(0, 120),
    detail: `Doit être payé par ${S_ABO}. Dernier paiement le ${fr(r.dernier.date)} : ${euros(r.dernier.montant)} € par ${r.moyen}. Mets la carte ou le RIB de ${S_ABO} sur ce site (et le nom de facturation ${S_ABO}) ; la ligne disparaît au premier paiement par un moyen ${S_ABO}.`.slice(0, 400),
    source_id: `${cleTacheRib(r.cle)}${r.dernier.date}`
  };
}

/**
 * Tâches à créer, mettre à jour (détail : nouveau paiement par le même moyen) et fermer. ouvertes : tâches ouvertes (toutes) ;
 * une tâche « rib:<marchand encodé>:<date> » du robot garde est fermée si le marchand n'est plus à changer ou si son titre a changé
 * (autre moyen) ; fermer = false (vraie panne d'une source) : aucune fermeture. Le cœur refuse un source_id déjà vu : une tâche
 * remplacée reprend la date du dernier paiement, toujours nouvelle.
 * @param {any[]} liste lignes de ribAChanger @param {any[]} ouvertes @param {{ fermer?: boolean }} [o]
 */
export function synchroRib(liste, ouvertes, { fermer = true } = {}) {
  const voulues = new Map((liste || []).map((r) => [r.cle, tacheRib(r)]));
  const deTache = (t) => [...voulues.keys()].find((c) => String(t.source_id).startsWith(cleTacheRib(c)));
  const rib = (ouvertes || []).filter((t) => t && t.statut !== 'faite' && t.source === 'garde' && /^rib:/.test(String(t.source_id || '')));
  const gardees = new Set(), aFermer = [], maj = [];
  for (const t of rib) {
    const cle = deTache(t), v = cle && voulues.get(cle);
    if (v && v.titre === t.titre && !gardees.has(cle)) { gardees.add(cle); if (v.detail !== t.detail) maj.push({ tache: t, detail: v.detail }); }
    else if (fermer || (v && gardees.has(cle))) aFermer.push(t);
    else if (cle) gardees.add(cle); // vraie panne : la tâche reste telle quelle
  }
  return { creer: [...voulues.entries()].filter(([c]) => !gardees.has(c)).map(([, t]) => t), maj, fermer: aFermer };
}

// « pas encore là » (relevé ou pointage de l'année pas encore déposé) : jamais une panne ; le reste en est une
const PAS_ENCORE = /non jug[ée] \((à venir|à fournir|relevé absent)\)|pas encore d[ée]pos/;
/**
 * Lit les sources (pointage de l'année et de la précédente en parallèle, PayPal jugé avec ce pointage) et calcule la table.
 * erreurs : vraies pannes (bloquent les fermetures) ; manques : sources pas encore là (ne bloquent rien).
 * @param {{ at?: any, an: number, lirePointage?: (an: number) => Promise<any>, lirePaypal?: (an: number, pointage: any) => Promise<{ lignes: any[], erreur?: string | null }>, aujourdhui?: string }} o
 */
export async function calculerMoyens({ at, an, lirePointage, lirePaypal, aujourdhui }) {
  const auj = aujourdhui || new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
  const lp = lirePointage || (async (a) => { const L = await import('./_lmnp.js'); return L.contenuJson(at, L.pointageChemin(a)); });
  const lpp = /** @type {(a: number, p: any) => Promise<any>} */ (lirePaypal || (async (a, p) => {
    const [G, L, bp] = await Promise.all([import('./_gestion.js'), import('./_lmnp.js'), import('./_banque_perso.js')]);
    const etat = () => bp.etatPaypal(a, { ...bp.paypalOneDrive(at, a), aujourdhui: auj });
    return G.paypalJugees(at, a, /** @type {any} */ (async () => p), { paypal: () => bp.paypalPartage(a, etat), decisionsLmnp: () => L.contenuJson(at, L.decisionsChemin(a)), recusDons: () => bp.recusDonsOneDrive(at, a), aujourdhui: auj }); // relecture 06/12 : reçus des dons lus ici aussi
  }));
  const erreurs = [], manques = [], ans = [an - 1, an];
  const pointages = await Promise.all(ans.map((a) => Promise.resolve().then(() => lp(a)).catch((e) => { if (e.reconnect) throw e; erreurs.push(`pointage ${a} non lu (${e.message})`); return undefined; })));
  const lus = ans.map((a, i) => ({ a, p: pointages[i] })).filter(({ a, p }) => {
    if (p === undefined) return false;
    if (!p || !Array.isArray(p.lignes)) { manques.push(`pointage ${a} pas encore déposé (robot lmnp-pointage)`); return false; }
    return true;
  });
  const paypals = await Promise.all(lus.map(({ a, p }) => Promise.resolve().then(() => lpp(a, p)).catch((e) => { if (e.reconnect) throw e; return { lignes: [], erreur: e.message }; })));
  paypals.forEach((pp, i) => { if (pp.erreur) (PAS_ENCORE.test(pp.erreur) ? manques : erreurs).push(`PayPal ${lus[i].a} : ${pp.erreur}`); });
  const table = moyensDePaiement({ lignes: lus.flatMap(({ p }) => p.lignes), depenses: lus.flatMap(({ p }) => (p.depenses && p.depenses.lignes) || []), paypal: paypals.flatMap((x) => x.lignes || []) });
  return { quand: new Date().toISOString(), an, table, rib_a_changer: ribAChanger(table), erreurs, manques };
}

/**
 * Robot de nuit : calcule, garde la table dans qg_etat et met la liste de Franck à jour (une tâche par marchand).
 * @param {{ at?: any, an: number, lirePointage?: any, lirePaypal?: any, ecrire?: (k: string, v: any) => Promise<any>, coeur?: any, aujourdhui?: string }} o
 */
export async function ribNuit({ at, an, lirePointage, lirePaypal, ecrire, coeur, aujourdhui }) {
  const t0 = Date.now(), r = await calculerMoyens({ at, an, lirePointage, lirePaypal, aujourdhui });
  // 07/12 (2e relecture) : écriture de l'état en échec = dite dans erreurs (avant : avalée) ; les fermetures restent permises
  const erreursEcriture = await (ecrire || (await import('./_souvenirs.js')).etatEcrire)(CLE_ETAT, r).then(() => [], (e) => [`état « ${CLE_ETAT} » non écrit : ${String((e && e.message) || e).slice(0, 120)}`]);
  let k = coeur;
  if (k === undefined) { const { coeurActif } = await import('./_coeur/robots.js'); k = coeurActif() ? (await import('./_coeur/index.js')).coeur({ qui: 'garde' }) : null; }
  // 07/12 (relecture) : une lecture en panne (erreurs) ou un cœur inactif (aucune tâche possible) = ok: false, robot de nuit
  // rouge (.github/workflows/controles-nuit.yml) ; « manques » (pointage pas encore déposé, à venir) ne sont pas des pannes
  const erreurs = [...r.erreurs, ...erreursEcriture];
  const base = { ok: !erreurs.length, rib: r.rib_a_changer.length, liste: r.rib_a_changer.map((x) => x.texte), erreurs, manques: r.manques };
  if (!k) return { ...base, ok: false, erreur: 'cœur inactif : tâches « RIB à changer » ni créées ni fermées', creees: 0, majs: 0, fermees: 0, ms: Date.now() - t0 };
  const s = synchroRib(r.rib_a_changer, await k.base.lire('qg_taches', { statut: 'ouverte' }), { fermer: !r.erreurs.length });
  const miroir = coeur === undefined ? await import('./_coeur/miroir.js') : null;
  for (const t of s.fermer) { const x = await k.terminerTache(t.id); if (miroir) await miroir.copierTache(x && x.tache, 'faite').catch(() => {}); }
  for (const m of s.maj) await k.base.modifier('qg_taches', m.tache.id, { detail: m.detail }, m.tache.version).catch(() => {});
  let creees = 0;
  for (const t of s.creer) {
    const x = await k.creerTache({ titre: t.titre, detail: t.detail, date: r.quand.slice(0, 10), source: 'garde', source_id: t.source_id, forcer: true });
    if (x && x.action === 'cree') creees++;
    if (miroir && x && x.action === 'cree' && x.tache) { const n = await miroir.copierTache(x.tache, 'creee').catch(() => null); if (n && n.id) await k.base.modifier('qg_taches', x.tache.id, { notion_id: n.id }).catch(() => {}); }
  }
  return { ...base, ...(base.ok ? {} : { erreur: erreurs.join(' ; ').slice(0, 300) }), creees, majs: s.maj.length, fermees: s.fermer.length, ms: Date.now() - t0 };
}
/** Étape de nuit (op garde, quoi=rib) : jeton OneDrive du serveur, année en cours (heure de Paris). */
export async function ribServeur() {
  const at = await (await import('./_tri.js')).jetonServeur('Files.Read.All offline_access').catch(() => null);
  if (!at) return { ok: false, erreur: 'connexion OneDrive indisponible' };
  const an = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date()).slice(0, 4));
  return ribNuit({ at, an });
}

// etat_gestion d'une société : ses lignes seulement (FCI : doit payer FCI ou payé par un moyen FCI ; perso : perso et « à trancher »)
// 07/12 (T13) : sociétés lues dans config/gestion.json ; la société qui paie les abonnements garde aussi les lignes payées par un de ses moyens
const DE_SOCIETE = {
  ...Object.fromEntries(SOCIETES_TENUES.map((x) => [x.id, (r) => r.doit_payer === x.court || (x === SOCIETE_ABONNEMENTS ? r.moyen_fci : String(r.moyen || '').includes(x.court))])),
  perso: (r) => r.doit_payer === 'perso' || r.doit_payer === 'à trancher'
};
/** Pour etat_gestion : la table gardée la nuit (jamais calculée : calcul en direct, sans toucher aux tâches), filtrée par société. */
export async function moyensPourEtat({ at, an, lire, societe } = /** @type {any} */ ({})) {
  const v = valeurEtat(await (lire || (await import('./_souvenirs.js')).etatLire)(CLE_ETAT).catch(() => null));
  const r = v || await calculerMoyens({ at, an: an || new Date().getFullYear() });
  const { _maj, ...m } = /** @type {any} */ (r), f = DE_SOCIETE[String(societe || '')];
  return { ...m, ...(f ? { table: (m.table || []).filter(f), rib_a_changer: SOCIETE_ABONNEMENTS && societe === SOCIETE_ABONNEMENTS.id ? m.rib_a_changer || [] : [] } : {}), ...(v ? {} : { calcule: 'en direct (le robot de nuit ne l’a pas encore gardé)' }), consigne: `rib_a_changer : à dire à ${PRENOM} (H4 : mettre la carte ou le RIB de ${S_ABO} sur le site) ; doit_payer « à trancher » : decider_lmnp ou decider_gestion.` };
}
