// Moyen de paiement d'aujourd'hui de chaque abonnement ou paiement récurrent (06/12/2026, exigence COL17, DC10 ;
// docs/AUDIT-PROMPT-COLLECTE-2026-12-06.md). Décision de Franck : « payé avec un moyen FCI (compte, carte, PayPal FCI) = FCI ».
// - Sources (rien n'est relu ni rejugé) : le pointage bancaire de l'année et de la précédente (« Pointage bancaire.json » :
//   débits de TOUS les comptes lus par le robot, perso, LMNP, FCI, Chelsy ; ses dépenses ventilées par société) et les
//   dépenses PayPal perso jugées (api/_gestion.js › paypalJugees). Le prélèvement « PayPal » d'une banque n'est pas un
//   marchand : la dépense PayPal le remplace (son « via » dit quel compte a payé PayPal).
// - Paiement récurrent : même marchand payé au moins 2 mois différents, ou abonnement annuel connu (catalogue « Factures et
//   notes de frais » de FCI, config/gestion.json). Virements, retraits, prêts et frais bancaires : pas des abonnements.
// - Pour chacun : le dernier moyen de paiement (compte, carte ou PayPal, et sa date) et la société qui doit payer :
//   décision du pointage (« fci: … », « perso », « LMNP … », course Bolt/Uber FCI par défaut), sinon catalogue des
//   abonnements de FCI, sinon dépense ventilée FCI/Chelsy par le robot des dépenses, sinon compte de la société, sinon
//   LMNP (justifié sur un compte des biens), sinon perso (« personnel », « perso probable »), sinon « à trancher ».
// - FCI doit payer et le dernier paiement n'est pas un moyen FCI = « RIB à changer : <marchand> payé par <moyen> » : UNE
//   tâche par marchand dans la liste de Franck (H4, tâches du robot « garde »), fermée toute seule au premier débit par un
//   moyen FCI. Une source en panne : aucune tâche fermée (jamais de fausse disparition).
// - La table est gardée chaque nuit (qg_etat « moyens-paiement ») et rendue par etat_gestion (futur tableau des sites, COL14).
// Règles pures + robot à dépendances injectables (tests/moyen-paiement.test.js).
import { GESTION, POINTAGE } from './_config.js';
import { fournisseurDuLibelle } from './_papiers_demandes.js';
import { valeurEtat } from './_etat.js';

const plat = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const fr = (d) => String(d || '').slice(0, 10).split('-').reverse().join('/');
const euros = (n) => Number(n).toFixed(2).replace('.', ',');
const moisIndex = (d) => Number(String(d).slice(0, 4)) * 12 + Number(String(d).slice(5, 7)) - 1;
export const CLE_ETAT = 'moyens-paiement';

// Abonnements de FCI connus (catalogue « Ce qui manque » de FCI, groupe des factures et frais) : nom, mots, fréquence
export const CATALOGUE = (() => {
  const g = ((GESTION.societes.fci || {}).groupes || []).find((x) => x.id === 'frais');
  return ((g && g.docs) || []).filter((d) => d.mots instanceof RegExp && String(d.mots) !== '/./' && /^(mois|an)$/.test(d.freq))
    .map((d) => ({ id: d.id, nom: d.nom, re: d.mots, freq: d.freq, societe: 'FCI' }));
})();

// Société lue dans une décision ou une destination du pointage
/** @param {string} t @returns {'FCI'|'Chelsy'|'LMNP'|'perso'|null} */
export function societeDe(t) {
  const s = plat(t);
  if (/^fci\b/.test(s)) return 'FCI';
  if (/^chelsy\b/.test(s)) return 'Chelsy';
  if (/^lmnp\b/.test(s)) return 'LMNP';
  if (/^(perso|personnel)\b/.test(s)) return 'perso';
  return null;
}
export const estCompteFci = (compte) => /^FCI\b/.test(String(compte || ''));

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
  if (cat) return { cle: `fci-${cat.id}`, nom: cat.nom, cat };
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
  const dec = [...paiements].reverse().find((p) => p.statut === 'décidé' && societeDe(p.destination || p.raison));
  if (dec) return { societe: societeDe(dec.destination || dec.raison), pourquoi: `décision du ${fr(dec.date)} : ${String(dec.raison || dec.destination).slice(0, 80)}` };
  if (cat) return { societe: cat.societe, pourquoi: `abonnement de FCI connu (« ${cat.nom} »)` };
  const dep = [...paiements].reverse().map((p) => depParCle.get(p.cle)).find((d) => d && /^(FCI|Chelsy)$/.test(d.societe));
  if (dep) return { societe: dep.societe, pourquoi: `dépense ${dep.societe} (robot des dépenses, ${dep.statut || '?'})` };
  if (paiements.every((p) => estCompteFci(p.compte))) return { societe: 'FCI', pourquoi: 'toujours payé par le compte de FCI' };
  if (paiements.every((p) => /^Chelsy\b/.test(String(p.compte)))) return { societe: 'Chelsy', pourquoi: 'toujours payé par le compte de Chelsy Invest' };
  if (paiements.some((p) => p.statut === 'justifié' && p.compte !== 'PayPal' && !/^(FCI|Chelsy)\b/.test(String(p.compte)))) return { societe: 'LMNP', pourquoi: 'justifié par une facture des biens LMNP' };
  if (paiements.some((p) => /personnel|perso probable/i.test(String(p.raison || '')))) return { societe: 'perso', pourquoi: 'dépense personnelle (règle du pointage)' };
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
  for (const l of [...(lignes || []), ...(paypal || []).map((p) => ({ ...p, compte: 'PayPal' }))]) {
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
    table.push({ cle: g.cle, marchand: g.nom, moyen: mo.moyen, moyen_fci: mo.fci, doit_payer: d.societe, pourquoi: d.pourquoi,
      dernier: { date: der.date, montant: der.montant, libelle: String(der.libelle || der.nom || '').slice(0, 80) }, frequence: frequence(p, g.cat), paiements: p.length, mois });
  }
  return table.sort((a, b) => a.marchand.localeCompare(b.marchand, 'fr'));
}

/** Lignes « RIB à changer » : FCI doit payer, dernier paiement hors moyen FCI. Une par marchand. */
export const ribAChanger = (table) => (table || []).filter((r) => r.doit_payer === 'FCI' && !r.moyen_fci)
  .map((r) => ({ cle: r.cle, marchand: r.marchand, moyen: r.moyen, dernier: r.dernier, texte: `RIB à changer : ${r.marchand} payé par ${r.moyen}` }));

/** Tâche de la liste de Franck (H4) pour une ligne « RIB à changer ». */
export function tacheRib(r) {
  return {
    titre: r.texte.slice(0, 160),
    detail: `Doit être payé par FCI. Dernier paiement le ${fr(r.dernier.date)} : ${euros(r.dernier.montant)} € par ${r.moyen}. Mets la carte ou le RIB de FCI sur ce site (et le nom de facturation FCI) ; la ligne disparaît au premier paiement par un moyen FCI.`.slice(0, 400),
    source_id: `rib:${r.cle}:${r.dernier.date}`
  };
}

/**
 * Tâches à créer et à fermer. ouvertes : tâches ouvertes (toutes) ; une tâche « rib:<marchand>:… » du robot garde est fermée si
 * le marchand n'est plus à changer ou si son texte a changé (autre moyen) ; fermer = false (source en panne) : aucune fermeture.
 * @param {any[]} liste lignes de ribAChanger @param {any[]} ouvertes @param {{ fermer?: boolean }} [o]
 */
export function synchroRib(liste, ouvertes, { fermer = true } = {}) {
  const voulues = new Map((liste || []).map((r) => [r.cle, tacheRib(r)]));
  const rib = (ouvertes || []).filter((t) => t && t.statut !== 'faite' && t.source === 'garde' && /^rib:/.test(String(t.source_id || '')));
  const gardees = new Set(), aFermer = [];
  for (const t of rib) {
    const cle = String(t.source_id).split(':')[1], v = voulues.get(cle);
    if (v && v.titre === t.titre && !gardees.has(cle)) gardees.add(cle);
    else if (fermer || (v && gardees.has(cle))) aFermer.push(t);
    else gardees.add(cle); // source en panne : la tâche reste telle quelle
  }
  return { creer: [...voulues.entries()].filter(([c]) => !gardees.has(c)).map(([, t]) => t), fermer: aFermer };
}

/**
 * Lit les sources (pointage de l'année et de la précédente, PayPal jugé) et calcule la table. Dépendances injectables.
 * @param {{ at?: any, an: number, lirePointage?: (an: number) => Promise<any>, lirePaypal?: (an: number) => Promise<{ lignes: any[], erreur?: string | null }> }} o
 */
export async function calculerMoyens({ at, an, lirePointage, lirePaypal }) {
  const lp = lirePointage || (async (a) => { const L = await import('./_lmnp.js'); return L.contenuJson(at, L.pointageChemin(a)); });
  const lpp = lirePaypal || (async (a) => (await import('./_gestion.js')).paypalJugees(at, a));
  const lignes = [], depenses = [], paypal = [], erreurs = [];
  for (const a of [an - 1, an]) {
    const p = await lp(a).catch((e) => { if (e.reconnect) throw e; erreurs.push(`pointage ${a} non lu (${e.message})`); return undefined; });
    if (p === undefined) continue;
    if (!p || !Array.isArray(p.lignes)) { if (a === an) erreurs.push(`pointage ${a} pas encore déposé (robot lmnp-pointage)`); continue; }
    lignes.push(...p.lignes); depenses.push(...((p.depenses && p.depenses.lignes) || []));
    const pp = await lpp(a).catch((e) => { if (e.reconnect) throw e; return { lignes: [], erreur: e.message }; });
    paypal.push(...(pp.lignes || []));
    if (pp.erreur && a === an) erreurs.push(`PayPal ${a} : ${pp.erreur}`);
  }
  const table = moyensDePaiement({ lignes, depenses, paypal });
  return { quand: new Date().toISOString(), an, table, rib_a_changer: ribAChanger(table), erreurs };
}

/**
 * Robot de nuit (garde) : calcule, garde la table dans qg_etat et met la liste de Franck à jour (une tâche par marchand).
 * @param {{ at?: any, an: number, lirePointage?: any, lirePaypal?: any, ecrire?: (k: string, v: any) => Promise<any>, coeur?: any }} o
 */
export async function ribNuit({ at, an, lirePointage, lirePaypal, ecrire, coeur }) {
  const r = await calculerMoyens({ at, an, lirePointage, lirePaypal });
  await (ecrire || (await import('./_souvenirs.js')).etatEcrire)(CLE_ETAT, r).catch(() => {});
  let k = coeur;
  if (k === undefined) { const { coeurActif } = await import('./_coeur/robots.js'); k = coeurActif() ? (await import('./_coeur/index.js')).coeur({ qui: 'garde' }) : null; }
  if (!k) return { ok: true, rib: r.rib_a_changer.length, creees: 0, fermees: 0, erreurs: r.erreurs };
  const s = synchroRib(r.rib_a_changer, await k.base.lire('qg_taches', { statut: 'ouverte' }), { fermer: !r.erreurs.length });
  const miroir = coeur === undefined ? await import('./_coeur/miroir.js') : null;
  for (const t of s.fermer) { const x = await k.terminerTache(t.id); if (miroir) await miroir.copierTache(x && x.tache, 'faite').catch(() => {}); }
  for (const t of s.creer) {
    const x = await k.creerTache({ titre: t.titre, detail: t.detail, date: r.quand.slice(0, 10), source: 'garde', source_id: t.source_id, forcer: true });
    if (miroir && x && x.action === 'cree' && x.tache) { const n = await miroir.copierTache(x.tache, 'creee').catch(() => null); if (n && n.id) await k.base.modifier('qg_taches', x.tache.id, { notion_id: n.id }).catch(() => {}); }
  }
  return { ok: true, rib: r.rib_a_changer.length, liste: r.rib_a_changer.map((x) => x.texte), creees: s.creer.length, fermees: s.fermer.length, erreurs: r.erreurs };
}

/** Pour etat_gestion : la table gardée la nuit ; jamais calculée : calcul en direct (sans toucher aux tâches). */
export async function moyensPourEtat({ at, an, lire } = /** @type {any} */ ({})) {
  const v = valeurEtat(await (lire || (await import('./_souvenirs.js')).etatLire)(CLE_ETAT).catch(() => null));
  const r = v || await calculerMoyens({ at, an: an || new Date().getFullYear() });
  const { _maj, ...m } = /** @type {any} */ (r);
  return { ...m, ...(v ? {} : { calcule: 'en direct (le robot de nuit ne l’a pas encore gardé)' }), consigne: 'rib_a_changer : à dire à Franck (H4 : mettre la carte ou le RIB de FCI sur le site) ; doit_payer « à trancher » : decider_lmnp ou decider_gestion.' };
}
