// Lot A77b (action 77, 23/12/2026) : partage des échéances de prêt pour le journal de la location meublée (compta/preuves/journal-lmnp.js).
// La ligne de banque est écrite en entier au compte 164 du prêt ; ici, une écriture à la même date sort du 164 les intérêts (661),
// l'assurance (616) et la part privée (108) : le 164 ne garde que le capital du bien loué. Rien n'est relu ni recalculé autrement :
// échéances = lireEcheances (prets-bilan.js), total de l'exercice exigé égal à interetsTableau (prets-interets.js), part = partCentimes
// (quote-part.js), appliquée au CUMUL de l'exercice pour que la somme des mois tombe au centime. Intérêts reportés pendant une pause et
// ajoutés au restant dû (tableaux « ca ») : charge = intérêts payés + variation des différés. Règle : config/decisions-compta.json ›
// lmnp-echeance-pret. Mis de côté (aucune écriture, raison dite) : crédit sur le prêt, différés hors du restant dû, frais, part non
// prouvée, tableaux à trous. Débit différent de l'échéance imprimée = rien n'est ajusté. Fonctions pures, montants en centimes.
import { LECTEURS_ATTESTATION, dansPeriode, entreeInvalide, lendemain, lireEcheances, tableauxDuPret } from './prets-bilan.js';
import { interetsTableau, lireAttestationInterets } from './prets-interets.js';
import { partCentimes, refusPart } from './quote-part.js';

export const VERSION_JOURNAL_PRETS = 'journal-prets-2';
/** débuts de source réservés à ces écritures (refusés dans les écritures reçues) */
export const SOURCES_PRETS = ['echeance|', 'echeance-differee|'];
const FRAIS_DIFFERES = 'des frais peuvent être compris dans les intérêts différés', RENDU = 'crédit à prouver du même montant : échéance peut-être rendue', ASSURANCE = 'assurance imposée par le prêteur à lire sur l\'offre de prêt';
const net = (/** @type {any} */ s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const dateOk = (/** @type {any} */ d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
const somme = (/** @type {any[]} */ l, /** @type {string} */ k) => l.reduce((t, x) => t + x[k], 0);

/** quote-part du prêt : { q } (null = prêt entier) ou { refus } */
function partDuPret(/** @type {any} */ p, /** @type {any[]} */ tabs, /** @type {any} */ quotesParts, /** @type {string[] | null | undefined} */ biens) {
  const cles = [...new Set(tabs.map((t) => t.quotePart || ''))];
  if (cles.length > 1) return { refus: 'clés de quote-part différentes d\'un tableau à l\'autre' };
  if (!cles[0]) { // prêt entier : seulement si le bien est lu et n'est dans aucune liste de biens à usage mixte
    if (!Array.isArray(biens)) return { refus: 'biens à quote-part non fournis' };
    if (typeof p.bien !== 'string' || !net(p.bien)) return { refus: 'bien du prêt non déclaré : part privée possible' };
    return [...Object.keys(quotesParts), ...biens].some((k) => net(k) === net(p.bien)) ? { refus: 'bien à usage mixte, quote-part du prêt non déclarée' } : { q: null };
  }
  const q = quotesParts[cles[0]], refus = refusPart(q) || (q.num === undefined ? 'écrite en taux, pas en fraction' : null);
  return refus ? { refus: `quote-part du bien dans le prêt : ${refus}` } : { q };
}

/** période d'un tableau : absente, ou { du, au } avec de vraies dates dans l'ordre ; toute autre clé ou écriture = illisible */
function periodeLisible(/** @type {any} */ x) {
  if (x === undefined || x === null) return true;
  if (typeof x !== 'object' || Array.isArray(x) || !Object.keys(x).length || !Object.keys(x).every((k) => k === 'du' || k === 'au')) return false;
  return Object.values(x).every(dateOk) && !(x.du && x.au && x.du > x.au);
}

/** attestation d'intérêts déclarée : null si elle confirme les tableaux (ou s'il n'y en a pas), sinon la raison */
function attestationContraire(/** @type {any[]} */ ts, /** @type {any} */ lus, /** @type {number} */ an, /** @type {number} */ interets) {
  for (const t of ts.filter((x) => LECTEURS_ATTESTATION.includes(x.lecteur))) {
    const l = lus[t.pret], bloc = t.bloc_debut || t.bloc_pret ? { debut: t.bloc_debut, pret: t.bloc_pret } : null;
    const a = l && typeof l.texte === 'string' && !entreeInvalide(t, lus, {}, true) ? lireAttestationInterets(l, an, t.libelle_interets, t.libelle_montant, bloc) : null;
    if (!a || !a.ok) return 'attestation d\'intérêts de la banque non lue';
    if (a.interets !== interets) return 'attestation d\'intérêts de la banque différente des tableaux';
  }
  return null;
}

/** échéances de l'exercice d'un prêt, tableaux successifs enchaînés : { ech, q, raison661, restant, couvert } ou { refus } */
function echeancesDuPret(/** @type {any} */ p, /** @type {any} */ e) {
  const { an, tableaux, lus, quotesParts } = e, ts = tableauxDuPret(tableaux, p.id), tabs = ts.filter((t) => !LECTEURS_ATTESTATION.includes(t.lecteur));
  if (!tabs.length) return { refus: 'échéancier du prêt non déclaré' };
  const part = partDuPret(p, tabs, quotesParts, e.biensQuotePart);
  if (part.refus) return { refus: part.refus };
  for (const t of tabs) { const inv = entreeInvalide(t, lus, quotesParts, true); if (inv) return { refus: inv.cause }; }
  if (!tabs.every((t) => periodeLisible(t.periode))) return { refus: 'période d\'un tableau du prêt illisible' };
  const tri = [...tabs].sort((a, b) => String((a.periode || {}).du || '').localeCompare(String((b.periode || {}).du || '')));
  for (let i = 1; i < tri.length; i++) {
    const a = (tri[i - 1].periode || {}).au, d = (tri[i].periode || {}).du;
    if (!a || !d || lendemain(a) !== d) return { refus: 'périodes des tableaux du prêt non contiguës' };
  }
  /** @type {any[]} */ const ech = [];
  /** @type {any} */ let avant = null;
  let interets = 0;
  for (const t of tri) {
    const texte = lus[t.pret].texte, r = /** @type {any} */ (interetsTableau(texte, t.lecteur, an, t.periode || {}, avant)), l = /** @type {any} */ (lireEcheances(texte, t.lecteur));
    if (!r.ok || !l.ok) return { refus: r.raison || l.raison };
    if ((l.deblocages || []).some((/** @type {string} */ d) => d.startsWith(`${an}-`))) return { refus: 'déblocage du prêt dans l\'exercice : restant dû à écrire à part' };
    const premier = l.lignes.findIndex((/** @type {any} */ x) => x.date >= r.du);
    // restant dû raccordé d'un tableau au suivant ; tableaux « ca » : les différés sont dans le restant dû
    const un = premier >= 0 ? l.lignes[premier] : null;
    if (avant && un && un.crd !== avant.crd - un.capital + (t.lecteur === 'ca' ? un.differes - avant.differes : 0)) return { refus: 'restant dû non raccordé d\'un tableau au suivant' };
    let dus = premier > 0 ? l.lignes[premier - 1].differes : 0;
    if (avant && avant.differes !== dus) return { refus: 'intérêts différés non raccordés d\'un tableau au suivant' };
    for (const x of l.lignes.filter((/** @type {any} */ y) => y.date >= r.du && y.date <= r.au)) {
      if (t.lecteur !== 'ca' && (dus || x.differes || x.capitalises)) return { refus: 'intérêts différés hors du restant dû' };
      if (x.frais) return { refus: 'frais dans l\'échéance, à classer' };
      ech.push({ date: x.date, capital: x.capital, payes: x.interets, assurance: x.assurance || 0, varie: x.differes - dus, charge: x.interets + x.differes - dus });
      dus = x.differes;
    }
    interets += r.interets; avant = r.fin_;
  }
  if (somme(ech, 'charge') !== interets || ech.some((x) => x.charge < 0)) return { refus: 'charge d\'intérêts différente du tableau' };
  return { ech, q: part.q, raison661: attestationContraire(ts, lus, an, interets), restant: avant.crd, couvert: dansPeriode(tri[0], `${an}-01-01`) && dansPeriode(tri[tri.length - 1], `${an}-12-31`) };
}

/** parts du bien, échéance par échéance : part du cumul moins part du cumul d'avant */
function partager(/** @type {any[]} */ ech, /** @type {any} */ q) {
  const cles = ['capital', 'payes', 'assurance', 'charge'], part = (/** @type {number} */ n) => (q ? partCentimes(n, q) : n);
  /** @type {Record<string, number>} */ const cumul = Object.fromEntries(cles.map((k) => [k, 0]));
  return ech.map((x) => Object.fromEntries(cles.map((k) => { const a = part(cumul[k]); cumul[k] += x[k]; return [k, part(cumul[k]) - a]; })));
}

const jambe = (/** @type {string} */ compte, /** @type {number} */ m, /** @type {string | null} */ raison = null) => ({ compte, debit: Math.max(m, 0), credit: Math.max(-m, 0), statut: raison ? 'a-prouver' : 'reliee', raison });

function unPret(/** @type {any} */ p, /** @type {any[]} */ lignes, /** @type {any} */ e) {
  const { cfg, blocage } = e, c164 = p.comptes[0], out = { od: /** @type {any[]} */ ([]), partagees: /** @type {string[]} */ ([]), raisons: /** @type {[string, string][]} */ ([]) };
  const refuser = (/** @type {string} */ raison) => ({ od: [], partagees: [], raisons: lignes.map((l) => [l.id, raison]), resume: { pret: p.id, etat: 'a-prouver', complet: false, raison } });
  if (e.prets.filter((/** @type {any} */ y) => y.id === p.id).length > 1) return refuser('prêt déclaré deux fois');
  if (p.illisible) return refuser('comptes du prêt illisibles');
  if (p.comptes.length > 1) return refuser('prêt à plusieurs comptes');
  if (!e.tableaux || !e.lus) return refuser('échéanciers non fournis');
  // ligne que le journal n'a pas pu écrire : un crédit ou un deuxième débit du prêt peut s'y cacher
  const cachee = e.pretsDouteux.get(p.id) || e.pretsDouteux.get('*');
  if (cachee) return refuser(cachee);
  if (lignes.some((l) => l.montant > 0)) return refuser('crédit sur le prêt dans l\'exercice : échéance rejetée ou rendue à lire');
  const r = /** @type {any} */ (echeancesDuPret(p, e));
  if (r.refus) return refuser(r.refus);
  const { ech, q } = r, rendu = (/** @type {number} */ m) => e.creditsAProuver.some((/** @type {any} */ c) => c.montant === m), parts = partager(ech, q), t = { interets: 0, assurance: 0, capital: 0, part_privee: 0 }, vues = new Set();
  let nonDebitees = 0, rendues = 0;
  const lib = 'Partage de l\'échéance de prêt', raison661 = (/** @type {any} */ x) => [blocage, x.rendu ? RENDU : null, r.raison661, x.varie ? FRAIS_DIFFERES : null].filter(Boolean).join(' ; ') || null;
  const ecrire = (/** @type {string} */ source, /** @type {any} */ x, /** @type {any} */ y, /** @type {number} */ prive) => {
    const doute = x.rendu ? RENDU : null, jambes = [jambe(cfg.interets, y.charge, raison661(x)), jambe(cfg.assurance_pret, y.assurance, [doute, ASSURANCE].filter(Boolean).join(' ; ')), jambe(cfg.exploitant, prive, doute), jambe(c164, -(y.charge + y.assurance + prive), doute)].filter((j) => j.debit || j.credit);
    if (jambes.length) out.od.push({ journal: cfg.journal_prets.code, journalLib: cfg.journal_prets.lib, date: x.date, piece: source, source, lib, lignes: jambes });
    t.interets += y.charge; t.assurance += y.assurance; t.capital += y.capital; t.part_privee += prive;
  };
  ech.forEach((/** @type {any} */ x, /** @type {number} */ i) => {
    const y = parts[i], attendu = x.capital + x.payes + x.assurance, jour = lignes.filter((l) => l.date === x.date);
    for (const l of jour) vues.add(l.id);
    if (attendu === 0) {
      if (x.varie) ecrire(`echeance-differee|${p.id}|${x.date}`, x, y, 0);
      for (const l of jour) out.raisons.push([l.id, 'débit un jour où l\'échéance imprimée est nulle']);
    } else if (jour.length === 1 && jour[0].ecrite && -jour[0].montant === attendu) {
      const doute = rendu(attendu);
      if (doute) { rendues++; out.raisons.push([jour[0].id, RENDU]); } else out.partagees.push(jour[0].id);
      ecrire(`echeance|${jour[0].id}`, { ...x, rendu: doute }, y, attendu - y.capital - y.payes - y.assurance);
    } else {
      nonDebitees++;
      for (const l of jour) out.raisons.push([l.id, jour.length > 1 ? 'deux débits du prêt le même jour' : !jour[0].ecrite ? 'débit du prêt pas écrit à son compte' : 'débit différent de l\'échéance imprimée']);
    }
  });
  const autreJour = lignes.filter((l) => !vues.has(l.id));
  for (const l of autreJour) out.raisons.push([l.id, 'aucune échéance imprimée ce jour-là']);
  const complet = r.couvert && !nonDebitees && !out.raisons.length;
  return { ...out, resume: { pret: p.id, compte: c164, etat: complet ? 'partage' : 'incomplet', complet, ...t, echeances_non_debitees: nonDebitees, echeances_peut_etre_rendues: rendues, debits_autre_jour: autreJour.length, restant_du: q ? partCentimes(r.restant, q) : r.restant, attestation: r.raison661 } };
}

/**
 * Partage des échéances de l'exercice.
 * @param {{ an: number, cfg: any, prets: any[], lignes: { id: string, pret: string, date: string, montant: number, ecrite: boolean }[], creditsAProuver?: { montant: number }[], pretsDouteux?: Map<string, string>, biensQuotePart?: string[] | null, comptesOuverts?: Set<string>, tableaux?: any[] | null, lus?: Record<string, any> | null, quotesParts?: Record<string, any>, blocage?: string | null }} e
 *   lignes : toute ligne de banque dont la règle est celle d'un prêt, quel que soit son statut ; ecrite = ligne ENTIÈRE écrite au compte 164
 *   du prêt, seule partagée ; pretsDouteux : prêt (« * » = tous) → raison qui empêche tout partage ; biensQuotePart : comme journalLmnp ; creditsAProuver : crédits de l'exercice non prouvés (échéance peut-être rendue) ; comptesOuverts : comptes
 *   des à-nouveaux (prêt au bilan sans ligne ni tableau = dit) ; tableaux, lus, quotesParts : mêmes entrées que controlePrets ;
 *   blocage : raison qui garde toute charge « à prouver » (à-nouveaux non fournis ou dette ouverte)
 * @returns {{ od: any[], partagees: Set<string>, raisons: Map<string, string>, prets: any[] }}
 */
export function partagePrets(e) {
  const x = { creditsAProuver: [], pretsDouteux: new Map(), comptesOuverts: new Set(), ...e, quotesParts: e.quotesParts || {}, prets: (e.prets || []).filter((/** @type {any} */ p) => p && typeof p === 'object') };
  const un = (/** @type {any} */ p) => {
    const lignes = e.lignes.filter((l) => l.pret === p.id).sort((a, b) => (a.id < b.id ? -1 : 1));
    try {
      return p.illisible || lignes.length || (e.tableaux && tableauxDuPret(e.tableaux, p.id).length) || p.comptes.some((/** @type {string} */ c) => x.comptesOuverts.has(c)) ? unPret(p, lignes, x) : null;
    } catch (err) { // un prêt mal déclaré ne fait jamais perdre les autres
      const raison = `déclaration du prêt illisible (${String((err && /** @type {any} */ (err).message) || err)})`;
      return { od: [], partagees: [], raisons: lignes.map((l) => [l.id, raison]), resume: { pret: p.id, etat: 'a-prouver', complet: false, raison } };
    }
  };
  const vus = new Map(x.prets.filter((p) => p.illisible || (p.comptes || []).length).map((p) => [p.id, p])); // déclaré deux fois = un seul résumé
  const res = [...vus.values()].map(un).filter(Boolean).sort((/** @type {any} */ a, /** @type {any} */ b) => (a.resume.pret < b.resume.pret ? -1 : 1));
  return { od: res.flatMap((r) => /** @type {any} */ (r).od), partagees: new Set(res.flatMap((r) => /** @type {any} */ (r).partagees)), raisons: new Map(res.flatMap((r) => /** @type {any} */ (r).raisons)), prets: res.map((r) => /** @type {any} */ (r).resume) };
}
