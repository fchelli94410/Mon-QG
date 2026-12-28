// Lot A77b (action 77, 23/12/2026) : partage des échéances de prêt pour le journal de la location meublée (compta/preuves/journal-lmnp.js).
// La ligne de banque est écrite en entier au compte 164 du prêt ; ici, une écriture à la même date sort du 164 les intérêts (661),
// l'assurance (616) et la part privée (108) : le 164 ne garde que le capital du bien loué. Rien n'est relu ni recalculé autrement :
// échéances = lireEcheances (prets-bilan.js), total de l'exercice exigé égal à interetsTableau (prets-interets.js), part = partCentimes
// (quote-part.js), appliquée au CUMUL de l'exercice pour que la somme des mois tombe au centime. Intérêts reportés pendant une pause et
// ajoutés au restant dû (tableaux « ca ») : charge = intérêts payés + variation des différés. Règle : config/decisions-compta.json ›
// lmnp-echeance-pret. Mis de côté (aucune écriture, raison dite) : crédit non apparié sur le prêt, frais, part non prouvée, tableaux
// à trous. Débit différent de l'échéance imprimée = rien n'est ajusté. Fonctions pures, montants en centimes.
// Lot A77m : différés hors du restant dû (tableaux « lcl ») au sous-compte 1648 du prêt (charge sans banque, reclassée au 164 quand
// l'échéance les paie) ; débit rendu par un crédit « ECHE jjmmaaaa » = paire neutre ; échéance payée en plusieurs débits dans le délai
// de retard déclaré (prets-echeances.js) ; refus par échéance, listés au résumé (echeances_non_partagees : { date, raison }).
// Lot prets-differes-2 : la raison « frais dans les différés » tombe quand le tableau prouve la variation (frais nuls imprimés, formule
// depuis une origine prouvée, prets-bilan.js › differesProuves) ; montants et écritures inchangés.
// Lot prets-credit-tiers-1 : un virement reçu d'un tiers au plus tard le jour du débit a pu servir à le payer, jamais le rendre : il ne met pas l'échéance en doute.
import { LECTEURS_ATTESTATION, dansPeriode, differesProuves, entreeInvalide, lendemain, lireEcheances, tableauxDuPret } from './prets-bilan.js';
import { interetsTableau, lireAttestationInterets } from './prets-interets.js';
import { partCentimes, refusPart } from './quote-part.js';
import { apparierCredits, fenetre, refusVigueur, sousCompte } from './prets-echeances.js';
import { CODES } from './causes.js';

export const VERSION_JOURNAL_PRETS = 'journal-prets-7';
/** débuts de source réservés à ces écritures (refusés dans les écritures reçues) */
export const SOURCES_PRETS = ['echeance|', 'echeance-differee|'];
const SANS_DEBIT = 'échéance imprimée non nulle sans débit à la règle du prêt : non débitée dans l\'exercice';
const FRAIS_DIFFERES = 'des frais peuvent être compris dans les intérêts différés', PREMIERE = 'première échéance de l\'exercice : elle couvre aussi des jours de l\'exercice d\'avant, part à séparer', RENDU = 'crédit à prouver du même montant : échéance peut-être rendue', ASSURANCE = 'assurance imposée par le prêteur à lire sur l\'offre de prêt';
const net = (/** @type {any} */ s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const dateOk = (/** @type {any} */ d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
const somme = (/** @type {any[]} */ l, /** @type {string} */ k) => l.reduce((t, x) => t + x[k], 0);

/** virement reçu d'un tiers au plus tard le jour du débit : une échéance n'est pas rendue avant d'être prélevée. Réglage credit_tiers (motifs sur le
 * libellé sans accent ni ponctuation) : motif = virement reçu ; sauf = mot de retour, d'échéance ou de prêt ; banques = noms de la banque de chaque
 * compte. Réglage, libellé, date ou banque absents ou illisibles = faux, le doute reste @param {any} r réglage */
function virementDeTiers(r) {
  const re = (/** @type {any} */ x) => { if (typeof x !== 'string' || !x.trim()) return null; try { return new RegExp(x); } catch { return null; } };
  const motif = re(r && r.motif), sauf = re(r && r.sauf);
  return (/** @type {any} */ c, /** @type {any} */ date, /** @type {any} */ compte) => {
    const banque = r && r.banques && Object.hasOwn(r.banques, String(compte)) ? re(r.banques[compte]) : null;
    if (!motif || !sauf || !banque || !dateOk(date) || !dateOk(c.date) || c.date > date || typeof c.libelle !== 'string') return false;
    const lib = c.libelle.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    return motif.test(lib) && !sauf.test(lib) && !banque.test(lib);
  };
}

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

/** attestation d'intérêts déclarée : null si elle confirme les tableaux (ou s'il n'y en a pas), sinon { texte, code } (lot g4-prets-1) */
function attestationContraire(/** @type {any[]} */ ts, /** @type {any} */ lus, /** @type {number} */ an, /** @type {number} */ interets) {
  for (const t of ts.filter((x) => LECTEURS_ATTESTATION.includes(x.lecteur))) {
    const l = lus[t.pret], bloc = t.bloc_debut || t.bloc_pret ? { debut: t.bloc_debut, pret: t.bloc_pret } : null;
    const a = l && typeof l.texte === 'string' && !entreeInvalide(t, lus, {}, true) ? lireAttestationInterets(l, an, t.libelle_interets, t.libelle_montant, bloc) : null;
    if (!a || !a.ok) return { texte: 'attestation d\'intérêts de la banque non lue', code: 'montant-incertain' };
    if (a.interets !== interets) return { texte: 'attestation d\'intérêts de la banque différente des tableaux', code: 'montant-incertain' };
  }
  return null;
}

/** échéances de l'exercice d'un prêt, tableaux successifs enchaînés : { ech, q, raison661, restant, couvert } ou { refus } */
function echeancesDuPret(/** @type {any} */ p, /** @type {any} */ e) {
  const { an, tableaux, lus, quotesParts } = e, ts = tableauxDuPret(tableaux, p.id), tabs = ts.filter((t) => !LECTEURS_ATTESTATION.includes(t.lecteur));
  if (!tabs.length) return { refus: 'échéancier du prêt non déclaré' };
  const sc = sousCompte(p, e.prets);
  if (sc && sc.refus) return { refus: sc.refus };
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
  let interets = 0, hors = false, dus0 = /** @type {number | null} */ (null);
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
    if (dus0 === null) dus0 = dus;
    // lot prets-differes-2 : variations de différés prouvées sans frais par ce tableau, depuis son origine (prets-bilan.js › differesProuves)
    const prouves = differesProuves(texte, t.lecteur);
    for (const x of l.lignes.filter((/** @type {any} */ y) => y.date >= r.du && y.date <= r.au)) {
      if (t.lecteur !== 'ca' && x.capitalises) return { refus: 'intérêts différés capitalisés dans l\'exercice' };
      // lot A77m : différés hors du restant dû (total = restant + différés) : au sous-compte 1648 du prêt, déclaré
      if (t.lecteur !== 'ca' && (dus || x.differes)) {
        if (!sc) return { refus: 'intérêts différés hors du restant dû : sous-compte 1648 du prêt non déclaré (config/classement.json › prets › compte_differes)' };
        hors = true;
      }
      if (x.frais) return { refus: 'frais dans l\'échéance, à classer' };
      ech.push({ date: x.date, capital: x.capital, payes: x.interets, assurance: x.assurance || 0, varie: x.differes - dus, charge: x.interets + x.differes - dus, differes: x.differes, sansFrais: prouves.has(x.date) });
      dus = x.differes;
    }
    interets += r.interets; avant = r.fin_;
  }
  if (somme(ech, 'charge') !== interets || ech.some((x) => x.charge < 0)) return { refus: 'charge d\'intérêts différente du tableau' };
  if (hors && tri.some((t) => t.lecteur === 'ca')) return { refus: 'tableaux « ca » et différés hors du restant dû dans le même prêt' };
  return { ech, q: part.q, raison661: attestationContraire(ts, lus, an, interets), restant: avant.crd, couvert: dansPeriode(tri[0], `${an}-01-01`) && dansPeriode(tri[tri.length - 1], `${an}-12-31`),
    tri, hors, dus0: dus0 || 0, compteDifferes: sc ? sc.compte : null };
}

/** parts du bien, échéance par échéance : part du cumul moins part du cumul d'avant ; lot A77m, différés hors du restant dû : variation
 * du 1648 = part des différés dus après moins part des différés dus avant (le 1648 suit la part du stock au centime), charge = intérêts
 * payés + cette variation */
function partager(/** @type {any[]} */ ech, /** @type {any} */ q, hors = false, dus0 = 0) {
  const cles = ['capital', 'payes', 'assurance', 'charge'], part = (/** @type {number} */ n) => (q ? partCentimes(n, q) : n);
  /** @type {Record<string, number>} */ const cumul = Object.fromEntries(cles.map((k) => [k, 0]));
  let stock = dus0;
  return ech.map((x) => {
    const y = Object.fromEntries(cles.map((k) => { const a = part(cumul[k]); cumul[k] += x[k]; return [k, part(cumul[k]) - a]; }));
    if (hors) { y.varie = part(x.differes) - part(stock); y.charge = y.payes + y.varie; stock = x.differes; }
    return y;
  });
}
/** solde d'ouverture d'un compte (débit − crédit, tous auxiliaires) ; null = à-nouveaux non fournis */
const soldeOuvert = (/** @type {Map<string, number> | null | undefined} */ m, /** @type {string} */ c) => (m ? [...m].filter(([k]) => k.split('|')[0] === c).reduce((t, [, s]) => t + s, 0) : null);

/** lot g4-prets-1 : chaque doute d'une jambe = { texte, code } d'une même table ; codes sans doublon, dans l'ordre ; code absent ou hors
 * de config/causes.json = cause-inconnue (bloque) ; aucun doute = pas de causes @param {{ texte: string, code?: string }[]} doutes @param {string} ref */
export const causesJambe = (doutes, ref) => {
  if (!doutes.length) return undefined;
  const codes = doutes.map((d) => (d.code && CODES.has(d.code) ? d.code : 'cause-inconnue'));
  return [...new Set(codes)].map((code) => ({ code, ref }));
};
const D_FRAIS = { texte: FRAIS_DIFFERES, code: 'detail-a-sortir' }, D_PREMIERE = { texte: PREMIERE, code: 'periode-a-prouver' }, D_RENDU = { texte: RENDU, code: 'remboursement-possible' }, D_ASSURANCE = { texte: ASSURANCE, code: 'compte-a-confirmer' };
// lot causes-prets-1 : cause de la ligne de banque quand le partage échoue, posée là où le texte est créé ; refus de la fenêtre de retard
// (prets-echeances.js › fenetre) par texte exact, filet seulement : texte inconnu = cause-inconnue, jamais une recherche par mot
const FENETRE = new Map([['crédit dans la fenêtre de retard de l\'échéance', 'remboursement-possible'], ['deux échéances dans la fenêtre de retard', 'paiement-non-trouve'],
  ['libellé d\'un débit qui cite une autre échéance', 'paiement-non-trouve'], ['libellé d\'un débit qui cite une autre échéance (« ECHE »), même d\'un exercice antérieur', 'paiement-non-trouve'],
  ['débit tardif sans « solde retard » ni la date de l\'échéance au libellé', 'paiement-non-trouve'], ['somme des débits de la fenêtre de retard ≠ échéance imprimée', 'paiement-non-trouve'],
  ['échéance non débitée en entier dans l\'exercice (banque de l\'exercice suivant non lue)', 'controle-non-fait']]);
const PAS_ECRIT_FENETRE = 'débit de la fenêtre de retard pas écrit à son compte';
/** cause d'un refus de la fenêtre de retard pour cette ligne : « pas écrit » seulement si la ligne elle-même ne l'est pas @param {any} texte @param {{ ecrite?: boolean }} l @returns {string} */
export function codeFenetre(texte, l) {
  if (texte === PAS_ECRIT_FENETRE) return l && l.ecrite === false ? 'compte-a-confirmer' : 'paiement-non-trouve';
  return (typeof texte === 'string' && FENETRE.get(texte)) || 'cause-inconnue';
}
/** causes d'origine de la ligne de banque, puis celle du prêt, sans doublon ; ligne sans cause d'origine : rien (elle reste « code »)
 * @param {string[] | undefined} codes @param {string} code @returns {string[] | undefined} */
export function ajouterCausePret(codes, code) {
  return Array.isArray(codes) && codes.length ? [...new Set([...codes, code])] : undefined;
}
/** @param {string} compte @param {number} m @param {{ texte: string, code?: string }[]} doutes @param {string} ref source de l'OD */
const jambe = (compte, m, doutes, ref) => {
  const raison = doutes.map((d) => d.texte).join(' ; ') || null, j = /** @type {any} */ ({ compte, debit: Math.max(m, 0), credit: Math.max(-m, 0), statut: raison ? 'a-prouver' : 'reliee', raison });
  if (raison) j.causes = causesJambe(doutes, ref);
  return j;
};

function unPret(/** @type {any} */ p, /** @type {any[]} */ lignes, /** @type {any} */ e) {
  const { cfg, blocage } = e, c164 = p.comptes[0], out = { od: /** @type {any[]} */ ([]), partagees: /** @type {string[]} */ ([]), raisons: /** @type {[string, string][]} */ ([]), codes: /** @type {[string, string][]} */ ([]) };
  const refuser = (/** @type {string} */ raison) => ({ od: [], partagees: [], raisons: lignes.map((l) => [l.id, raison]), codes: lignes.map((l) => [l.id, 'controle-non-fait']), resume: { pret: p.id, etat: 'a-prouver', complet: false, raison } });
  if (e.prets.filter((/** @type {any} */ y) => y.id === p.id).length > 1) return refuser('prêt déclaré deux fois');
  if (p.illisible) return refuser('comptes du prêt illisibles');
  if (p.comptes.length > 1) return refuser('prêt à plusieurs comptes');
  if (!e.tableaux || !e.lus) return refuser('échéanciers non fournis');
  // ligne que le journal n'a pas pu écrire : un crédit ou un deuxième débit du prêt peut s'y cacher
  const cachee = e.pretsDouteux.get(p.id) || e.pretsDouteux.get('*');
  if (cachee) return refuser(cachee);
  // lot A77m : chaque crédit doit rendre un débit (« ECHE jjmmaaaa ») ; sinon refus d'ensemble avec la raison précise
  const ap = apparierCredits(lignes, e.an);
  if ('refus' in ap) return refuser(ap.refus);
  const r = /** @type {any} */ (echeancesDuPret(p, e));
  if (r.refus) return refuser(r.refus);
  const vig = refusVigueur(ap.paires, r.ech, (d) => r.tri.some((/** @type {any} */ t) => dansPeriode(t, d)));
  if (vig) return refuser(vig);
  const { ech, q, hors, compteDifferes: cd } = r;
  // lot A77m : différés dus à l'ouverture = à-nouveau du sous-compte 1648 du prêt au même montant (part du bien)
  if (cd) {
    const ouvert = soldeOuvert(e.soldesOuverts, cd), du = q ? partCentimes(r.dus0, q) : r.dus0;
    if (r.dus0 && (ouvert === null || -ouvert !== du)) return refuser('différés d\'ouverture sans à-nouveau du sous-compte 1648 du prêt au même montant');
    if (!r.dus0 && ouvert) return refuser('à-nouveau du sous-compte 1648 du prêt sans différés d\'ouverture sur le tableau');
  }
  const apparies = new Set(ap.paires.flatMap((x) => [x.debit.id, x.credit.id]));
  const deTiers = virementDeTiers(cfg.credit_tiers), rendu = (/** @type {number} */ m, /** @type {any} */ l) => e.creditsAProuver.some((/** @type {any} */ c) => c.montant === m && !deTiers(c, l.date, l.compte)), parts = partager(ech, q, hors, r.dus0), t = { interets: 0, assurance: 0, capital: 0, part_privee: 0 }, vues = new Set(apparies), pris = new Set(apparies);
  /** @type {{ date: string, raison: string }[]} */ const nonPartagees = [];
  // lot A26j-1 : première échéance qui porte des intérêts (après des échéances imprimées à zéro, elle peut couvrir l'exercice d'avant)
  const premiere = (ech.find((/** @type {any} */ x) => x.charge) || {}).date;
  let nonDebitees = 0, rendues = 0;
  out.partagees.push(...apparies);
  const lib = 'Partage de l\'échéance de prêt', raison661 = (/** @type {any} */ x) => [blocage ? { texte: blocage, code: 'ouverture-non-soldee' } : null, x.date === premiere ? D_PREMIERE : null, x.rendu ? D_RENDU : null, r.raison661, x.varie && !x.sansFrais ? D_FRAIS : null].filter(Boolean);
  // paye : montant de banque écrit au 164 pour cette échéance (0 sans banque) ; différés hors du restant dû : 1648 du prêt
  const ecrire = (/** @type {string} */ source, /** @type {any} */ x, /** @type {any} */ y, /** @type {number} */ prive, /** @type {number} */ paye) => {
    const doute = x.rendu ? [D_RENDU] : [], jambes = [jambe(cfg.interets, y.charge, raison661(x), source), jambe(cfg.assurance_pret, y.assurance, [...doute, D_ASSURANCE], source), jambe(cfg.exploitant, prive, doute, source)];
    if (hors) jambes.push(jambe(cd, -y.varie, doute, source), jambe(c164, -(paye - y.capital), doute, source));
    else jambes.push(jambe(c164, -(y.charge + y.assurance + prive), doute, source));
    const ok = jambes.filter((j) => j.debit || j.credit);
    if (ok.length) out.od.push({ journal: cfg.journal_prets.code, journalLib: cfg.journal_prets.lib, date: x.date, piece: source, source, lib, lignes: ok });
    t.interets += y.charge; t.assurance += y.assurance; t.capital += y.capital; t.part_privee += prive;
  };
  ech.forEach((/** @type {any} */ x, /** @type {number} */ i) => {
    const y = parts[i], attendu = x.capital + x.payes + x.assurance, jour = lignes.filter((l) => l.date === x.date && !apparies.has(l.id));
    for (const l of jour) vues.add(l.id);
    if (attendu === 0) {
      if (x.varie) ecrire(`echeance-differee|${p.id}|${x.date}`, x, y, 0, 0);
      for (const l of jour) { out.raisons.push([l.id, 'débit un jour où l\'échéance imprimée est nulle']); out.codes.push([l.id, 'paiement-non-trouve']); }
      return;
    }
    if (jour.length === 1 && jour[0].ecrite && -jour[0].montant === attendu && !pris.has(jour[0].id)) {
      const doute = rendu(attendu, jour[0]);
      pris.add(jour[0].id);
      if (doute) { rendues++; out.raisons.push([jour[0].id, RENDU]); out.codes.push([jour[0].id, D_RENDU.code]); } else out.partagees.push(jour[0].id);
      ecrire(`echeance|${jour[0].id}`, { ...x, rendu: doute }, y, attendu - y.capital - y.payes - y.assurance, attendu);
      return;
    }
    // lot A77m : échéance payée en plusieurs débits dans le délai de retard déclaré
    const f = fenetre({ x, attendu, lignes, ech, delai: p.delai_retard_jours, pris, an: e.an });
    if (f && f.ok) {
      const premier = f.debits.reduce((a, l) => (l.date < a.date ? l : a)), doute = rendu(attendu, premier) || f.debits.some((l) => rendu(-l.montant, l));
      for (const l of f.debits) { pris.add(l.id); vues.add(l.id); if (doute) { out.raisons.push([l.id, RENDU]); out.codes.push([l.id, D_RENDU.code]); } else out.partagees.push(l.id); }
      if (doute) rendues++;
      ecrire(`echeance|${f.debits[0].id}`, { ...x, rendu: doute }, y, attendu - y.capital - y.payes - y.assurance, attendu);
      return;
    }
    nonDebitees++;
    const raison = (/** @type {any} */ l) => (f ? f.raison : jour.length > 1 ? 'deux débits du prêt le même jour' : !l.ecrite ? 'débit du prêt pas écrit à son compte' : 'débit différent de l\'échéance imprimée');
    const code = (/** @type {any} */ l) => (f ? codeFenetre(f.raison, l) : jour.length > 1 ? 'paiement-non-trouve' : !l.ecrite ? 'compte-a-confirmer' : 'paiement-non-trouve');
    for (const l of jour) { out.raisons.push([l.id, raison(l)]); out.codes.push([l.id, code(l)]); }
    nonPartagees.push({ date: x.date, raison: jour.length ? raison(jour[0]) : f ? f.raison : SANS_DEBIT });
    // différé couru un mois dont le montant imprimé n'est pas débité (même mois mixte : intérêts payés ou capital + différé) : la charge
    // du différé court quand même (1648 du prêt), sans banque ; le montant imprimé non débité reste « à prouver »
    if (hors && y.varie > 0) ecrire(`echeance-differee|${p.id}|${x.date}`, x, { capital: 0, payes: 0, assurance: 0, charge: y.varie, varie: y.varie }, 0, 0);
  });
  const autreJour = lignes.filter((l) => !vues.has(l.id));
  for (const l of autreJour) { out.raisons.push([l.id, 'aucune échéance imprimée ce jour-là']); out.codes.push([l.id, 'paiement-non-trouve']); }
  const complet = r.couvert && !nonDebitees && !out.raisons.length;
  return { ...out, credits: ap.paires.map((x) => x.credit.id), resume: { pret: p.id, compte: c164, etat: complet ? 'partage' : 'incomplet', complet, ...t, echeances_non_debitees: nonDebitees, echeances_peut_etre_rendues: rendues, debits_autre_jour: autreJour.length, restant_du: q ? partCentimes(r.restant, q) : r.restant, attestation: r.raison661 ? r.raison661.texte : null, ...(nonPartagees.length ? { echeances_non_partagees: nonPartagees } : {}) } };
}

/**
 * Partage des échéances de l'exercice.
 * @param {{ an: number, cfg: any, prets: any[], lignes: { id: string, pret: string, date: string, montant: number, ecrite: boolean, libelle?: string, compte?: string }[], creditsAProuver?: { id?: string, montant: number, date?: string, libelle?: string }[], pretsDouteux?: Map<string, string>, biensQuotePart?: string[] | null, comptesOuverts?: Set<string>, soldesOuverts?: Map<string, number> | null, tableaux?: any[] | null, lus?: Record<string, any> | null, quotesParts?: Record<string, any>, blocage?: string | null }} e
 *   lignes : toute ligne de banque dont la règle est celle d'un prêt, quel que soit son statut ; ecrite = ligne ENTIÈRE écrite au compte 164
 *   du prêt, seule partagée ; libelle : libellé de banque (date « ECHE », « solde retard ») ; pretsDouteux : prêt (« * » = tous) → raison
 *   qui empêche tout partage ; biensQuotePart : comme journalLmnp ; creditsAProuver : crédits de l'exercice non prouvés (échéance peut-être
 *   rendue), id = ligne de banque : un crédit apparié à son débit (lot A77m) en sort par son identifiant, jamais par son montant ;
 *   comptesOuverts : comptes des à-nouveaux (prêt au bilan sans ligne ni tableau = dit) ; soldesOuverts : soldes des à-nouveaux
 *   (« compte|auxiliaire » → débit − crédit ; null = non fournis) ; tableaux, lus, quotesParts : mêmes entrées que controlePrets ;
 *   blocage : raison qui garde tout intérêt « à prouver » (à-nouveaux non fournis, ou dette ouverte autre que celle d'un fournisseur)
 * @returns {{ od: any[], partagees: Set<string>, raisons: Map<string, string>, codes: Map<string, string>, prets: any[] }}
 *   codes : lot causes-prets-1, cause rangée du texte de raisons, ligne par ligne (même dernier prêt que raisons)
 */
export function partagePrets(e) {
  const x0 = { creditsAProuver: [], pretsDouteux: new Map(), comptesOuverts: new Set(), soldesOuverts: null, ...e, quotesParts: e.quotesParts || {}, prets: (e.prets || []).filter((/** @type {any} */ p) => p && typeof p === 'object') };
  const un = (/** @type {any} */ p, /** @type {any} */ x) => {
    const lignes = e.lignes.filter((l) => l.pret === p.id).sort((a, b) => (a.id < b.id ? -1 : 1));
    try {
      return p.illisible || lignes.length || (e.tableaux && tableauxDuPret(e.tableaux, p.id).length) || p.comptes.some((/** @type {string} */ c) => x.comptesOuverts.has(c)) ? unPret(p, lignes, x) : null;
    } catch (err) { // un prêt mal déclaré ne fait jamais perdre les autres
      const raison = `déclaration du prêt illisible (${String((err && /** @type {any} */ (err).message) || err)})`;
      return { od: [], partagees: [], raisons: lignes.map((l) => [l.id, raison]), codes: lignes.map((l) => [l.id, 'controle-non-fait']), resume: { pret: p.id, etat: 'a-prouver', complet: false, raison } };
    }
  };
  const vus = new Map(x0.prets.filter((p) => p.illisible || (p.comptes || []).length).map((p) => [p.id, p])); // déclaré deux fois = un seul résumé
  const passe = (/** @type {any} */ x) => [...vus.values()].map((p) => un(p, x)).filter(Boolean).sort((/** @type {any} */ a, /** @type {any} */ b) => (a.resume.pret < b.resume.pret ? -1 : 1));
  // lot A77m : crédits appariés à leur débit (tous prêts) retirés des crédits à prouver par identifiant, puis partage refait
  let res = passe(x0);
  const apparies = new Set(res.flatMap((r) => /** @type {any} */ (r).credits || []));
  const restants = x0.creditsAProuver.filter((/** @type {any} */ c) => !(c && c.id !== undefined && apparies.has(c.id)));
  if (restants.length !== x0.creditsAProuver.length) res = passe({ ...x0, creditsAProuver: restants });
  return { od: res.flatMap((r) => /** @type {any} */ (r).od), partagees: new Set(res.flatMap((r) => /** @type {any} */ (r).partagees)), raisons: new Map(res.flatMap((r) => /** @type {any} */ (r).raisons)), codes: new Map(res.flatMap((r) => /** @type {any} */ (r).codes || [])), prets: res.map((r) => /** @type {any} */ (r).resume) };
}
