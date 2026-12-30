// Lot A63a (action 63, 23/12/2026) : FEC du cabinet comparé compte par compte au journal de l'appli (compta/preuves/journal-lmnp.js).
// Totaux et « égal » : comparer() des sociétés (compta/faits/journal-entite.js), jamais un deuxième calcul ; ses causes et statuts sont
// ignorés. Chaque écart est la somme de LIGNES restées seules après rapprochement (compte, sens, montant ; date la plus proche) : une
// cause cite ces lignes par leur identifiant, jamais un montant. Contrôle interne : le cabinet n'est qu'une comparaison, aucune règle
// comptable ici. Choix 77(a) : les 512 de passage (et la carte soldée) sont relus au 108, puis les écritures entièrement au 108 sont
// retirées ; le solde du 108 ne change pas (contrôlé). Un résultat du cabinet « corrigé des écarts » n'est jamais rendu : ce ne serait
// pas un résultat prouvé. Fonction pure, montants en centimes, aucun nom ni montant dans le code.
import { comparer } from '../faits/journal-entite.js';
import { PASSAGE, causesCalculees } from './fec-causes.js';
import { dateOk, lireLigneFec } from './ligne-fec.js';

export const VERSION_FEC_COMPTES = 'fec-comptes-8'; // lot ecarts-passage-1 : cause calculée « passage » (8) ; // fusion : lot causes-pret-expliquees-1 (liste de pièces d'une cause, tableaux des prêts) et lot a-part-1, tous deux en 6
export const CAUSES_FEC = ['oubli', 'double', 'mauvaise-annee', 'charge-ou-immobilisation', 'charge-et-immobilisation', 'brut-ou-net', 'cle', 'classement', 'pret', 'arrondi', 'regroupement', 'amortissement', 'passage', 'a-prouver'];
const CAPITAUX = '10-11-12', MOTIF_MIN = 15, EURO = 100, CALCUL = 'calcul|';
/** motif écrit par une personne : trois mots au moins, jamais « divers » @param {any} m */
export const motifEcrit = (m) => { const t = typeof m === 'string' ? m.trim() : ''; return t.length >= MOTIF_MIN && t.split(/\s+/).length >= 3 && !/^divers/i.test(t); };
const parTexte = (/** @type {any} */ a, /** @type {any} */ b) => (a < b ? -1 : a > b ? 1 : 0);
const jours = (/** @type {string} */ a, /** @type {string} */ b) => Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 864e5;
const net = (/** @type {any} */ l) => l.debit - l.credit;
/** effet d'une ligne sur l'écart appli − cabinet */
const signe = (/** @type {any} */ l) => (l.cote === 'appli' ? net(l) : -net(l));
const total = (/** @type {any[]} */ ls, /** @type {(l: any) => number} */ f) => ls.reduce((s, l) => s + f(l), 0);
const gestion = (/** @type {any} */ l) => /^[67]/.test(l.compte), exploitant = (/** @type {any} */ l) => /^108/.test(l.compte);
const montantsOk = (/** @type {any} */ l) => [l.debit, l.credit].every((m) => Number.isSafeInteger(m) && m >= 0) && !(l.debit && l.credit);
/** @param {any[]} ls @param {(l: any) => string} cle */
function grouper(ls, cle) {
  /** @type {Map<string, any[]>} */ const m = new Map();
  for (const l of ls) { const k = cle(l), g = m.get(k); if (g) g.push(l); else m.set(k, [l]); }
  return m;
}

/** lignes du journal de l'appli, 512 (et carte soldée) relus au 108 */
function lignesAppli(/** @type {any} */ journal, /** @type {any} */ cfg, /** @type {number} */ an, /** @type {boolean} */ ouvertures) {
  if (!journal || journal.erreur || !Array.isArray(journal.ecritures) || !journal.ecritures.length || !journal.balance) throw new Error('journal de l\'appli absent ou en erreur');
  const vues = new Set(), solde = (/** @type {string} */ c) => (journal.balance[c] ? journal.balance[c].solde : 0);
  const remplaces = new Set(Object.values(cfg.comptes).map(String));
  if (cfg.carte && solde(cfg.carte) === 0) remplaces.add(String(cfg.carte));
  const aPart = cfg.non_rattache ? String(cfg.non_rattache.compte) : null, au108 = (/** @type {any} */ c) => remplaces.has(String(c)) || String(c) === aPart; // lot a-part-1 : dépenses mises à part, relues au 108
  const lignes = journal.ecritures.flatMap((/** @type {any} */ e) => {
    if (!e || typeof e.source !== 'string' || !e.source || vues.has(e.source)) throw new Error('journal de l\'appli : source d\'écriture absente ou en double');
    vues.add(e.source);
    if (!dateOk(e.date) || !e.date.startsWith(`${an}-`) || !Array.isArray(e.lignes) || !e.lignes.length) throw new Error('journal de l\'appli : écriture illisible ou hors de l\'exercice');
    if (!e.lignes.every((/** @type {any} */ y) => y && /^\d{3,}$/.test(String(y.compte)) && montantsOk(y)) || total(e.lignes, net) !== 0) throw new Error('journal de l\'appli : écriture illisible ou déséquilibrée');
    return e.lignes.map((/** @type {any} */ y, /** @type {number} */ i) => ({ cote: 'appli', cle: `appli:${e.source}#${i}`, ecriture: e.source, date: e.date, origine: String(y.compte), compte: au108(y.compte) ? String(cfg.exploitant) : String(y.compte),
      debit: y.debit, credit: y.credit, prouve: (y.statut === 'prouve' || y.statut === 'reliee') && (ouvertures || !e.source.startsWith('ouverture-')) })); // à-nouveau repris du cabinet = copie
  });
  const passage = [...remplaces].filter((c) => lignes.some((/** @type {any} */ l) => l.origine === c));
  if (total(lignes.filter((/** @type {any} */ l) => l.compte === String(cfg.exploitant)), net) !== solde(cfg.exploitant) + (aPart ? solde(aPart) : 0) + passage.reduce((s, c) => s + solde(c), 0)) throw new Error('moteur faux : solde du compte de l\'exploitant changé par le remplacement');
  // un 512 qui n'est pas soldé par le virement de clôture : banque non contrôlée, même si le journal ne le dit pas
  return { lignes, passage, ouverts: Object.values(cfg.comptes).filter((c) => solde(String(c)) !== 0).length };
}

/** lignes du FEC du cabinet, toutes lisibles, dans l'exercice et équilibrées écriture par écriture, sinon erreur */
function lignesCabinet(/** @type {any} */ fec, /** @type {number} */ an) {
  if (!Array.isArray(fec) || !fec.length) throw new Error('FEC du cabinet absent');
  const lus = fec.map(lireLigneFec);
  const ko = lus.filter(({ ligne: l, raisons }) => !l || raisons.length || !montantsOk(l) || !/^\d{3,}$/.test(String(l.compte)) || typeof l.cle !== 'string' || !l.cle || !(typeof l.ecriture === 'string' ? l.ecriture.trim() : Number.isSafeInteger(l.ecriture))).length;
  if (ko) throw new Error(`FEC du cabinet : ${ko} ligne(s) illisible(s)`);
  const lignes = lus.map(({ ligne }) => { const l = /** @type {any} */ (ligne); return { cote: 'cabinet', cle: `cabinet:${l.cle}`, ecriture: `${l.journal}|${l.ecriture}`, date: l.date, origine: l.compte, compte: l.compte, debit: l.debit, credit: l.credit, prouve: true }; });
  const hors = lignes.filter((l) => !l.date.startsWith(`${an}-`)).length;
  if (hors) throw new Error(`FEC du cabinet : ${hors} ligne(s) hors de l'exercice`);
  if (new Set(lignes.map((l) => l.cle)).size !== lignes.length) throw new Error('FEC du cabinet : identifiant de ligne en double');
  const faux = [...grouper(lignes, (l) => l.ecriture).values()].filter((g) => total(g, net) !== 0).length;
  if (faux) throw new Error(`FEC du cabinet : ${faux} écriture(s) déséquilibrée(s)`);
  return lignes;
}

/** retire ce qui n'a pas d'effet sur le solde : écritures entières au 108, virements internes par paire, groupes annulés */
function neutraliser(/** @type {any[]} */ lignes, /** @type {any} */ cfg, /** @type {any} */ annulees) {
  const par = grouper(lignes, (l) => `${l.cote}|${l.ecriture}`), retirees = new Set(), aProuver = [], refusees = [], admises = [];
  // toute écriture retirée qui porte une jambe « à prouver » est listée : le 108 n'est alors jamais « prouvé »
  const retirer = (/** @type {string} */ k) => { const g = par.get(k) || []; retirees.add(k); if (g.some((l) => !l.prouve)) aProuver.push({ source: g[0].ecriture, montant: total(g, (l) => l.debit) }); };
  /** @type {any[]} */ const virements = [];
  for (const [k, g] of par) {
    if (g[0].cote !== 'appli') continue;
    if (g.every((l) => l.compte === String(cfg.exploitant))) {
      retirer(k);
    } else if (g.length === 2 && g.some((l) => l.compte === String(cfg.exploitant)) && g.some((l) => l.compte === String(cfg.virement_interne))) virements.push({ k, m: net(g.find((l) => l.compte === String(cfg.virement_interne))), de: g.find((l) => l.compte === String(cfg.exploitant)).origine, date: g[0].date });
  }
  const paires = virements.filter((v) => v.m > 0).flatMap((a) => virements.filter((b) => b.m === -a.m && b.de !== a.de && jours(a.date, b.date) <= cfg.delai_virement_jours).map((b) => ({ a: a.k, b: b.k, j: jours(a.date, b.date) })))
    .sort((x, y) => x.j - y.j || parTexte(x.a, y.a) || parTexte(x.b, y.b));
  for (const { a, b } of paires) if (!retirees.has(a) && !retirees.has(b)) { retirer(a); retirer(b); }
  const groupes = Array.isArray(annulees) ? annulees : [], cites = groupes.flatMap((x) => (x && Array.isArray(x.ecritures) ? x.ecritures.map((/** @type {any} */ s) => `${x.cote}|${s}`) : []));
  for (const x of groupes) {
    const ks = x && Array.isArray(x.ecritures) ? x.ecritures.map((/** @type {any} */ s) => `${x.cote}|${s}`) : [];
    const ls = ks.flatMap((/** @type {string} */ k) => par.get(k) || []);
    const raison = ks.length < 2 || !ks.every((/** @type {string} */ k) => par.has(k) && !retirees.has(k)) ? 'écriture inconnue ou déjà retirée' : ks.some((/** @type {string} */ k) => cites.filter((c) => c === k).length > 1) ? 'écriture citée deux fois'
      : [...grouper(ls, (l) => l.compte).values()].some((g) => total(g, net) !== 0) ? 'annulation partielle : un compte ne fait pas zéro' : null;
    if (raison) refusees.push({ ecritures: ks.sort(parTexte), raison }); else {
      const ds = ls.map((/** @type {any} */ l) => l.date).sort(parTexte);
      for (const k of ks) retirer(k);
      admises.push({ ecritures: ks.sort(parTexte), jours: jours(ds[0], ds[ds.length - 1]) });
    }
  }
  return { gardees: lignes.filter((l) => (l.debit || l.credit) && !retirees.has(`${l.cote}|${l.ecriture}`)), nombre: retirees.size, admises: admises.sort((a, b) => parTexte(a.ecritures[0], b.ecritures[0])), aProuver: aProuver.sort((a, b) => parTexte(a.source, b.source)), refusees: refusees.sort((a, b) => parTexte(JSON.stringify(a), JSON.stringify(b))) };
}

/** achat compté par le cabinet en charge ET en immobilisation (lot 63h2) : les lignes citées sont une inscription, les jumelles, nommées une à
 * une, l'autre. Jamais une ligne de l'appli : chez elle c'est une erreur. @param {any} k @param {any[]} ls lignes citées @param {any} x */
function refusChargeEtImmobilisation(k, ls, x) {
  const FAMILLES = [/^6[0-5]/, /^2[013]/], t = 'charge et immobilisation : ', noms = Array.isArray(k.jumelles) ? k.jumelles : [], js = noms.map((/** @type {any} */ c) => x.parCle.get(c));
  const achat = ls.filter((l) => !exploitant(l)), contre = ls.filter(exploitant), ecritures = new Set([...achat, ...js].map((l) => l && l.ecriture));
  if (ls.some((l) => l.cote === 'appli')) return `${t}lignes du cabinet seulement`;
  if (!noms.length || js.some((/** @type {any} */ l) => !l || l.cote !== 'cabinet')) return `${t}jumelle absente ou inconnue`;
  if (noms.some((/** @type {any} */ c) => x.cites.has(c) || x.jumelles.get(c) > 1)) return `${t}jumelle déjà citée, répétée, ou jumelle de deux causes`;
  if (!FAMILLES.some((f, i) => achat.every((l) => f.test(l.compte)) && js.every((/** @type {any} */ l) => FAMILLES[1 - i].test(l.compte)))) return `${t}une inscription en charge (60 à 65), l'autre en immobilisation (20, 21, 23)`;
  if ([...achat, ...js].some((l) => !l.debit)) return `${t}lignes au débit exigées`;
  if (total(achat, net) !== total(js, net)) return `${t}totaux des deux inscriptions différents`;
  if (Math.min(achat.length, js.length) !== 1) return `${t}une ligne contre une ou plusieurs`;
  if (contre.some((l) => !l.credit || !ecritures.has(l.ecriture))) return `${t}108 au crédit, d'une des deux inscriptions`;
  return achat.some((a) => js.some((/** @type {any} */ j) => jours(a.date, j.date) > x.delai)) ? `${t}dates trop éloignées` : null;
}

/** raison de refus propre au type de cause, ou null @param {any} k @param {any[]} ls lignes citées @param {any} x */
function refusType(k, ls, x) {
  const A = ls.filter((l) => l.cote === 'appli'), K = ls.filter((l) => l.cote === 'cabinet'), deux = A.length > 0 && K.length > 0;
  const tous = (/** @type {RegExp} */ re) => ls.every((l) => re.test(l.compte)), classe = (/** @type {any[]} */ c, /** @type {RegExp} */ re) => total(c.filter((l) => re.test(l.compte)), net);
  const sens = grouper(ls, (l) => `${l.compte}|${l.debit ? 'D' : 'C'}`);
  if (k.jumelles !== undefined && k.type !== 'charge-et-immobilisation') return 'jumelles : réservées au type « charge et immobilisation »';
  if (k.pieces !== undefined && (k.piece !== undefined && k.piece !== null)) return 'pièce unique et liste de pièces : une seule forme';
  if (k.pieces !== undefined && (!Array.isArray(k.pieces) || !k.pieces.length || !k.pieces.every((/** @type {any} */ p) => typeof p === 'string' && p))) return 'liste de pièces illisible';
  if (total(ls, signe) !== 0) return 'somme non nulle : la ligne en face (108 compris) doit être citée';
  switch (k.type) {
    case 'oubli': return K.length ? 'oubli : lignes de l\'appli seulement' : ls.every(exploitant) ? 'oubli : 108 seul' : new Set(ls.map((l) => l.ecriture)).size > 1 ? 'oubli : une seule écriture par cause' : !ls.some(exploitant) ? 'oubli : jambe 108 non citée' : null;
    case 'double': {
      const jumelle = (/** @type {any} */ l) => x.lignes.some((/** @type {any} */ y) => y.cote === 'cabinet' && !x.cites.has(y.cle) && y.compte[0] === l.compte[0] && !exploitant(y) && y.debit === l.debit && y.credit === l.credit);
      return A.length ? 'double : lignes du cabinet seulement' : !ls.some((l) => !exploitant(l)) || !ls.every((l) => exploitant(l) || jumelle(l)) ? 'double : aucune autre ligne du cabinet, citée par aucune cause, de même montant dans la même classe' : null;
    }
    case 'mauvaise-annee': {
      const p = x.pieces.get(k.piece), dansAn = p && dateOk(p.date) ? p.date.startsWith(`${x.an}-`) : null;
      if (new Set(ls.map((l) => l.ecriture)).size > 1) return 'mauvaise année : une seule écriture par cause (une pièce par écriture)';
      return deux || dansAn === null || dansAn !== A.length > 0 ? 'mauvaise année : date de la pièce citée absente ou contraire' : null;
    }
    case 'charge-ou-immobilisation': {
      const ok = (/** @type {any[]} */ a, /** @type {any[]} */ b) => classe(a, /^6/) !== 0 && classe(a, /^6/) === classe(b, /^2/) && classe(a, /^2/) === 0 && classe(b, /^6/) === 0;
      return !tous(/^(6[0-5]|2[013]|108)/) || !(ok(A, K) || ok(K, A)) ? 'même montant exigé en charge (60 à 65) d\'un côté et en immobilisation (20, 21, 23) de l\'autre' : null;
    }
    case 'charge-et-immobilisation': return refusChargeEtImmobilisation(k, ls, x);
    case 'brut-ou-net': return !deux ? 'lignes des deux côtés exigées' : !tous(/^(6|7|467|108)/) ? 'brut ou net : comptes 6, 7, 467 et 108 seulement' : !ls.some((l) => /^7/.test(l.compte)) ? 'brut ou net : une ligne de produit (classe 7) exigée' : total(ls.filter(gestion), signe) !== 0 ? 'effet sur le résultat : pas un brut ou net' : null;
    case 'classement': return !deux ? 'lignes des deux côtés exigées' : ls.some(exploitant) ? 'classement : jamais le 108' : total(ls.filter(gestion), signe) !== 0 ? 'effet sur le résultat : pas un classement'
      : total(A, (l) => l.debit) !== total(K, (l) => l.debit) || total(A, (l) => l.credit) !== total(K, (l) => l.credit) ? 'classement : débits et crédits différents' : null;
    case 'cle': return ls.every(exploitant) ? 'clé : 108 seul' : !x.biens.has(k.bien) ? 'clé : bien à quote-part non cité' : !deux || ![...grouper(ls.filter((l) => !exploitant(l)), (l) => l.compte).values()].every((g) => new Set(g.map((l) => l.cote)).size === 2) ? 'clé : même compte exigé des deux côtés' : !ls.some(exploitant) ? 'clé : jambe 108 non citée' : null;
    case 'pret': {
      const c = ls.filter((l) => /^[67]58/.test(l.compte)), avec16 = new Set(ls.filter((l) => /^16/.test(l.compte)).map((l) => `${l.cote}|${l.ecriture}`)); // centimes de fin d'année du cabinet
      if (!tous(/^(16|661|616|658|758|108)/) || ls.every(exploitant)) return 'prêt : comptes 16, 661, 616 et 108 seulement (658 et 758 : centimes du cabinet)';
      return c.some((l) => l.cote === 'appli' || !avec16.has(`${l.cote}|${l.ecriture}`)) || total(c, (l) => l.debit + l.credit) >= EURO ? 'prêt : 658 ou 758 seulement chez le cabinet, avec une ligne 16 citée de la même écriture, et moins d\'un euro en tout' : null;
    }
    case 'passage': return !tous(PASSAGE) || new Set(ls.map((l) => l.compte)).size !== 1 || deux || ls.length < 2 ? 'passage : un seul compte permis (401, 411, 467, 471 à 473, 1648, 1688), un seul côté, deux lignes au moins'
      : x.lignes.some((/** @type {any} */ l) => l.compte === ls[0].compte && l.cote !== ls[0].cote) ? 'passage : compte présent des deux côtés' : x.lignes.filter((/** @type {any} */ l) => l.compte === ls[0].compte).length !== ls.length ? 'passage : toutes les lignes du compte exigées' : null;
    case 'amortissement': return tous(/^(28|681)/) ? null : 'amortissement : comptes 28 et 681 seulement';
    case 'arrondi': return [...sens.values()].some((g) => g.length !== 2 || g[0].cote === g[1].cote) ? 'arrondi : par paire, une ligne de chaque côté' : [...sens.values()].some((g) => Math.abs(total(g, signe)) >= EURO) ? 'arrondi : un euro ou plus sur une paire' : null;
    case 'regroupement': return sens.size !== 1 || !deux ? 'regroupement : même compte et même sens exigés' : Math.min(A.length, K.length) !== 1 || ls.length < 3 ? 'regroupement : une ligne contre plusieurs' : null;
    default: return null;
  }
}

/** causes admises (avec leurs lignes et leur statut) et causes refusées */
function trierCauses(/** @type {any} */ causes, /** @type {Map<string, any>} */ parCle, /** @type {any} */ x) {
  const liste = Array.isArray(causes) ? causes : [], cites = new Map(), ids = new Map(), jumelles = new Map();
  for (const k of liste) if (k && Array.isArray(k.lignes)) { ids.set(k.id, (ids.get(k.id) || 0) + 1); for (const c of k.lignes) cites.set(c, (cites.get(c) || 0) + 1); }
  for (const k of liste) if (k && Array.isArray(k.jumelles)) for (const c of k.jumelles) jumelles.set(c, (jumelles.get(c) || 0) + 1);
  /** @type {any[]} */ const admises = [], refusees = [];
  for (const k of liste) {
    const lisible = k && typeof k === 'object' && typeof k.id === 'string' && k.id !== '' && Array.isArray(k.lignes), motif = lisible && typeof k.motif === 'string' ? k.motif.trim() : '';
    let raison = !lisible ? 'cause illisible (id et lignes exigés)' : ids.get(k.id) > 1 ? 'identifiant de cause en double' : !CAUSES_FEC.includes(k.type) ? 'type hors de la liste fermée' : !motifEcrit(motif) ? 'motif écrit exigé'
      : !k.lignes.length ? 'aucune ligne citée' : k.lignes.some((/** @type {any} */ c) => cites.get(c) > 1) ? 'ligne citée deux fois' : k.lignes.some((/** @type {any} */ c) => !parCle.has(c)) ? 'ligne inconnue ou retirée' : null;
    const ls = raison ? [] : k.lignes.map((/** @type {string} */ c) => parCle.get(c));
    raison = raison || refusType(k, ls, { ...x, cites, jumelles, parCle });
    if (raison) refusees.push({ id: lisible ? k.id : '?', raison });
    else admises.push({ id: k.id, type: k.type, motif, piece: k.piece || null, ...(Array.isArray(k.pieces) ? { pieces: k.pieces } : {}), ...(k.jumelles ? { jumelles: k.jumelles } : {}), lignes: ls, statut: k.type !== 'a-prouver' && (Array.isArray(k.pieces) ? k.pieces.every((/** @type {string} */ p) => x.pieces.has(p)) : x.pieces.has(k.piece)) && ls.every((/** @type {any} */ l) => l.prouve) ? 'explique' : 'a-prouver' });
  }
  return { admises: admises.sort((a, b) => parTexte(a.id, b.id)), refusees: refusees.sort((a, b) => parTexte(a.id, b.id) || parTexte(a.raison, b.raison)) };
}

/**
 * Causes calculées par règle (fec-causes.js), retenues une à une après les causes reçues : jamais une ligne d'une cause reçue, jamais une
 * cause qui en ferait refuser une autre, qui défait un compte égal ou une ligne hors 108 déjà rapprochée. Ce qui n'est pas retenu est dit.
 */
function calculer(/** @type {any} */ e, /** @type {any[]} */ recues, /** @type {any[]} */ lignes, /** @type {any} */ x, /** @type {Map<string, any>} */ parCle, /** @type {(c: any) => string} */ convertir) {
  const delai = e.cfg.delai_rapprochement_jours, soldes = new Map([...grouper(lignes, (l) => l.compte)].map(([c, g]) => [c, total(g, signe)]));
  const etat = (/** @type {any[]} */ causes) => {
    const t = trierCauses(causes, parCle, x), citees = new Set(t.admises.flatMap((k) => k.lignes.map((/** @type {any} */ l) => l.cle))), seules = new Set(rapprocher(lignes.filter((l) => !citees.has(l.cle)), delai).seules.map((l) => l.cle));
    const pris = new Set(lignes.filter((l) => citees.has(l.cle) || seules.has(l.cle)).map((l) => l.compte));
    return { refusees: new Map(t.refusees.map((k) => [k.id, k.raison])), nombre: t.refusees.length, citees, seules, egaux: [...soldes].filter(([c, s]) => s === 0 && !pris.has(c)).map(([c]) => c) };
  };
  let avant = etat(recues);
  const prets = Array.isArray(e.journal.prets) ? e.journal.prets.map((/** @type {any} */ p) => (p && p.compte ? { ...p, compte: convertir(p.compte) } : p)) : null;
  const manquantes = e.dotationsEcartees ? e.dotationsEcartees.map((/** @type {any} */ d) => (d && d.compte28 ? { ...d, compte28: convertir(d.compte28) } : d)) : null;
  const calcul = causesCalculees({ an: e.an, exploitant: String(e.cfg.exploitant), lignes, seules: avant.seules, prets, dotationsEcartees: manquantes, delai, tableauxPrets: e.tableauxPrets || null });
  const nommees = new Set(recues.flatMap((/** @type {any} */ k) => [k && k.lignes, k && k.jumelles].flatMap((l) => (Array.isArray(l) ? l : [])))), non = [...calcul.non_calculees], retenues = [];
  for (const k of calcul.causes.sort((a, b) => parTexte(a.id, b.id))) {
    const { compte, ...cause } = k, apres = etat([...recues, ...retenues, cause]), siennes = new Set(k.lignes);
    const raison = k.lignes.some((l) => nommees.has(l)) ? 'une cause reçue cite déjà une de ses lignes' : apres.refusees.has(k.id) ? apres.refusees.get(k.id) : apres.nombre > avant.nombre ? 'elle ferait refuser une cause reçue'
      : avant.egaux.some((c) => !apres.egaux.includes(c)) ? 'elle défait un compte déjà égal' : lignes.some((l) => !exploitant(l) && !siennes.has(l.cle) && apres.seules.has(l.cle) && !avant.seules.has(l.cle)) ? 'elle laisse seule une ligne déjà rapprochée' : null;
    if (raison) non.push({ famille: k.type, compte, raison }); else { retenues.push(cause); avant = apres; }
  }
  // compte de ces familles qui garde des lignes seules sans raison déjà dite
  for (const c of [...new Set(lignes.filter((l) => /^(28|681|16|706)/.test(l.compte) && avant.seules.has(l.cle)).map((l) => l.compte))]) if (!non.some((y) => y.compte === c)) non.push({ famille: 'reste', compte: c, raison: 'lignes restées seules après les causes calculées' });
  return { retenues, non: non.sort((a, b) => parTexte(a.compte, b.compte) || parTexte(a.raison, b.raison)) };
}

/** rapproche les lignes de même compte, sens et montant, la date la plus proche d'abord */
function rapprocher(/** @type {any[]} */ lignes, /** @type {number} */ delai) {
  const faites = new Set(), eloignees = [];
  for (const g of grouper(lignes, (l) => `${l.compte}|${l.debit}|${l.credit}`).values()) {
    const A = g.filter((l) => l.cote === 'appli'), K = g.filter((l) => l.cote === 'cabinet');
    const c = A.flatMap((a) => K.map((b) => ({ a: a.cle, b: b.cle, compte: a.compte, j: jours(a.date, b.date) }))).sort((x, y) => x.j - y.j || parTexte(x.a, y.a) || parTexte(x.b, y.b));
    for (const p of c) if (!faites.has(p.a) && !faites.has(p.b)) { faites.add(p.a); faites.add(p.b); if (p.j > delai) eloignees.push({ appli: p.a, cabinet: p.b, compte: p.compte, jours: p.j }); }
  }
  return { seules: lignes.filter((l) => !faites.has(l.cle)), eloignees: eloignees.sort((x, y) => parTexte(x.appli, y.appli)) };
}

function construire(/** @type {any} */ e) {
  const { an, cfg, journal, correspondance = {} } = e;
  if (!Number.isInteger(an)) throw new Error('exercice illisible');
  if (!cfg || !cfg.comptes || !cfg.exploitant || !cfg.virement_interne || !Number.isInteger(cfg.delai_virement_jours) || !Number.isInteger(cfg.delai_rapprochement_jours)) throw new Error('configuration incomplète');
  for (const x of [e.causes, e.annulees]) if (x !== undefined && x !== null && !Array.isArray(x)) throw new Error('causes ou annulations : liste exigée');
  const app = lignesAppli(journal, cfg, an, e.ouverturesProuvees === true), cab = lignesCabinet(e.fec, an);
  const n = neutraliser([...app.lignes, ...cab], cfg, e.annulees);
  // correspondance : entre comptes qui commencent par les deux mêmes chiffres seulement, jamais de ou vers le 108 (le résultat ne peut pas changer)
  for (const [a, b] of Object.entries(correspondance)) if (!/^\d{4,}$/.test(a) || !/^\d{4,}$/.test(String(b)) || a.slice(0, 2) !== String(b).slice(0, 2) || a.startsWith('108') !== String(b).startsWith('108')) throw new Error('correspondance refusée : deux premiers chiffres différents, ou 108');
  // compte comparé : correspondance (appli → cabinet), puis 10, 11 et 12 ensemble (le 108 toujours seul)
  const compte = (/** @type {any} */ l) => { const c = l.cote === 'appli' ? String(correspondance[l.compte] || l.compte) : l.compte; return /^1[012]/.test(c) && !/^108/.test(c) ? CAPITAUX : c; };
  const lignes = n.gardees.map((l) => ({ ...l, compte: compte(l) }));
  const lues = (e.pieces || []).filter((/** @type {any} */ p) => p && p.id), pieces = new Map(lues.filter((/** @type {any} */ p) => lues.filter((/** @type {any} */ q) => q.id === p.id).length === 1).map((/** @type {any} */ p) => [p.id, p])); // identifiant en double = pièce non fournie
  const parCle = new Map(lignes.map((l) => [l.cle, l])), x = { an, delai: cfg.delai_rapprochement_jours, pieces, lignes, biens: new Set(e.biensQuotePart || []) }, reserve = (/** @type {any} */ k) => !!k && typeof k.id === 'string' && k.id.startsWith(CALCUL);
  const recues = (e.causes || []).filter((/** @type {any} */ k) => !reserve(k)), prefixees = (e.causes || []).filter(reserve).map((/** @type {any} */ k) => ({ id: k.id, raison: 'préfixe réservé aux causes calculées' }));
  // causes calculées (lot A63d) : une exception les retire toutes, et c'est dit ; la comparaison reste entière
  /** @type {{ retenues: any[], non: any[], ratees?: boolean } | null} */ let calcul = null;
  if (e.calculees === true) try { calcul = calculer(e, recues, lignes, x, parCle, (c) => compte({ cote: 'appli', compte: String(c) })); } catch { calcul = { retenues: [], non: [], ratees: true }; }
  const tri = trierCauses([...recues, ...(calcul ? calcul.retenues : [])], parCle, x), { admises } = tri;
  const refusees = [...tri.refusees, ...prefixees].sort((a, b) => parTexte(a.id, b.id) || parTexte(a.raison, b.raison));
  const citees = new Set(admises.flatMap((k) => k.lignes.map((/** @type {any} */ l) => l.cle)));
  const { seules, eloignees } = rapprocher(lignes.filter((l) => !citees.has(l.cle)), cfg.delai_rapprochement_jours);
  // totaux par comparer() : seuls montants et « égal » sont repris
  const totaux = (/** @type {string} */ cote) => Object.fromEntries([...grouper(lignes.filter((l) => l.cote === cote), (l) => l.compte)].map(([c, g]) => [c, { debit: total(g, (l) => l.debit), credit: total(g, (l) => l.credit), solde: total(g, net), statut: 'prouve' }]));
  const tA = totaux('appli'), tK = totaux('cabinet'), cmp = comparer({ balance: tA, ecritures: [], auxiliaires: {} }, { totaux: tK }, {});
  const banqueKo = app.ouverts > 0 || !Array.isArray(journal.raisons) || journal.raisons.some((/** @type {any} */ r) => r && r.code === 'banque-non-controlee');
  const autres = Array.isArray(journal.raisons) ? journal.raisons.filter((/** @type {any} */ r) => !r || r.code !== 'banque-non-controlee').length : 0;
  const comptes = cmp.lignes.map((/** @type {any} */ x) => {
    const c = x.gl, ici = (/** @type {any[]} */ ls) => ls.filter((l) => l.compte === c), A = ici(lignes).filter((l) => l.cote === 'appli'), reste = ici(seules);
    const effet = (/** @type {any[]} */ ls) => ({ debit: total(ls, (l) => (l.cote === 'appli' ? l.debit : -l.debit)), credit: total(ls, (l) => (l.cote === 'appli' ? l.credit : -l.credit)), solde: total(ls, signe) });
    const causes = admises.map((k) => ({ k, ls: ici(k.lignes) })).filter((y) => y.ls.length).map(({ k, ls }) => ({ id: k.id, type: k.type, statut: k.statut, ...(k.jumelles ? { jumelles: k.jumelles } : {}), ...effet(ls) }));
    const ecart = { debit: x.appli_debit - x.gl_debit, credit: x.appli_credit - x.gl_credit, solde: x.appli_solde - x.gl_solde }, somme = effet([...reste, ...admises.flatMap((k) => ici(k.lignes))]);
    if (somme.debit !== ecart.debit || somme.credit !== ecart.credit || somme.solde !== ecart.solde) throw new Error('moteur faux : lignes restantes différentes de l\'écart');
    const etat = !x.egal ? 'ecart' : reste.length || causes.length ? 'egal-lignes-differentes' : 'egal';
    const doute = c.startsWith('108') && (banqueKo || n.aProuver.length > 0);
    return { compte: c, origines: [...new Set(ici(lignes).map((l) => l.origine).filter((o) => !app.passage.includes(o)))].sort(parTexte), appli: tA[c] ? { debit: x.appli_debit, credit: x.appli_credit, solde: x.appli_solde } : null, cabinet: tK[c] ? { debit: x.gl_debit, credit: x.gl_credit, solde: x.gl_solde } : null,
      etat, prouve: etat === 'egal' && A.length > 0 && !doute && A.every((l) => l.prouve), ecart, causes, sans_cause: { nombre: reste.length, solde: total(reste, signe), lignes: reste.map((l) => l.cle).sort(parTexte) } };
  });
  if (total(comptes, (x) => x.ecart.solde) !== 0) throw new Error('moteur faux : somme des écarts non nulle');
  const res = (/** @type {any} */ t) => 0 - Object.entries(t).filter(([c]) => /^[67]/.test(c)).reduce((s, [, v]) => s + /** @type {any} */ (v).solde, 0), effetRes = (/** @type {any[]} */ ls) => 0 - total(ls.filter(gestion), signe);
  const resultat = { cabinet: res(tK), appli: res(tA), passage: admises.map((k) => ({ id: k.id, type: k.type, statut: k.statut, effet: effetRes(k.lignes) })), sans_cause: effetRes(seules) };
  if (resultat.cabinet + total(resultat.passage, (k) => k.effet) + resultat.sans_cause !== resultat.appli) throw new Error('moteur faux : passage du résultat');
  const compteurs = { comptes: comptes.length, egaux: comptes.filter((x) => x.etat === 'egal').length, prouves: comptes.filter((x) => x.prouve).length, ecarts: comptes.filter((x) => x.etat !== 'egal').length, sans_cause: comptes.filter((x) => x.sans_cause.nombre).length,
    a_prouver: comptes.filter((x) => x.causes.some((/** @type {any} */ k) => k.statut === 'a-prouver')).length, comptes_de_passage: app.passage.filter((c) => c !== String(cfg.carte)).length, carte_soldee: app.passage.includes(String(cfg.carte)), ecritures_retirees: n.nombre };
  /** @type {{ code: string, nombre: number }[]} */ const raisons = [];
  for (const [code, nombre] of /** @type {[string, number][]} */ ([['journal-brouillon', journal.statut === 'valide' ? 0 : 1], ['banque-non-controlee', banqueKo ? 1 : 0], ['raisons-du-journal', autres], ['ecarts-sans-cause', compteurs.sans_cause], ['ecarts-a-prouver', compteurs.a_prouver], ['causes-refusees', refusees.length], ['causes-non-calculees', calcul && calcul.ratees ? 1 : 0], ['lignes-a-prouver', lignes.filter((l) => l.cote === 'appli' && !l.prouve).length],
    ['annulations-refusees', n.refusees.length], ['lignes-retirees-a-prouver', n.aProuver.length], ['dates-eloignees', eloignees.length]])) if (nombre) raisons.push({ code, nombre });
  // fini : aucune raison ouverte et chaque ligne de l'appli prouvée ; le résultat n'est « prouvé » qu'à cette condition
  const fini = !raisons.length;
  return { version: VERSION_FEC_COMPTES, an, fini, raisons, compteurs, comptes, resultat: { ...resultat, statut: fini ? 'prouve' : 'a-prouver' }, choix: { '77(a)': compteurs.comptes_de_passage }, annulees: n.admises, causes_refusees: refusees, ...(calcul ? { causes_calculees: calcul.retenues, causes_non_calculees: calcul.non } : {}), annulees_refusees: n.refusees, retirees_a_prouver: n.aProuver, dates_eloignees: eloignees };
}

/**
 * Comparaison du FEC du cabinet au journal de l'appli, ou { erreur } : jamais une comparaison partielle, jamais une exception.
 * @param {{ an: number, cfg: any, journal: any, fec: any[] | null, causes?: any[] | null, calculees?: boolean, dotationsEcartees?: any[] | null, pieces?: { id: string, date?: string }[] | null, annulees?: { cote: string, ecritures: string[] }[] | null,
 *   correspondance?: Record<string, string>, biensQuotePart?: string[] | null, ouverturesProuvees?: boolean, tableauxPrets?: Record<string, string[]> | null } | null} e
 *   tableauxPrets : prêt → empreintes de ses tableaux lus (tableauxDesPrets de fec-causes.js, lot causes-pret-expliquees-1)
 *   cfg : config/journal-entites.json › lmnp ; journal : journalLmnp() ; fec : lignes { cle, journal, ecriture, date, compte, debit, credit } ;
 *   causes : { id, type (CAUSES_FEC), motif, piece, bien, lignes : identifiants « appli:<source>#<rang> » ou « cabinet:<cle> » } ;
 *   calculees : true = causes de fec-causes.js ajoutées (journal.prets et dotationsEcartees : dotationsManquantes(), null = non fournie) ;
 *   annulees : écritures passées puis annulées ; correspondance : compte de l'appli → compte du cabinet ; ouverturesProuvees : à-nouveaux
 *   prouvés par leur propre contrôle (sinon ils sont une copie du cabinet, jamais « prouvé »)
 * @returns {any}
 */
export function comparerFec(e) {
  try { return construire(e || {}); } catch (x) {
    let erreur = 'entrée illisible';
    try { if (x instanceof Error && x.message) erreur = String(x.message); } catch { /* objet hostile : message par défaut */ }
    return { version: VERSION_FEC_COMPTES, erreur };
  }
}
