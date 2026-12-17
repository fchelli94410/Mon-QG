// D400 (17/12/2026, demande de Franck du 17/12 à 13 h 48 : « plus d'erreurs dans les chiffres », après l'erreur Cleerz de Courbevoie ;
// exigence TRE2 du cahier, sens banque → trésorerie, jamais codé jusqu'ici). La trésorerie part du registre : un mouvement bancaire de la
// location que le registre ne cite pas (ex. virements SG à Cleerz du 19/01 et du 17/02/2026, reliés à leur facture par le pointage)
// n'entrait dans aucun total, et rien ne le disait. Règle d'expert-comptable (rapprochement bancaire, PCG art. 420-1 et suivants : le
// relevé fait foi) : chaque mouvement d'un compte de la location est soit compté dans la trésorerie, soit écarté avec sa raison écrite
// (perso, virement entre comptes, autre entité) ; sinon le mois du bien est « incomplet » et le mouvement est listé, montant et date.
// Pur : lit le pointage (« Pointage bancaire.json »), les mouvements pris par api/_compta_cashflow.js (banqueReliee) et les règles de
// config/lmnp.json › cashflow.banqueAttendue (aucun nom de banque, de bien ni de gestionnaire ici).

const sansAccents = (/** @type {any} */ t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const plat = (/** @type {any} */ t) => sansAccents(t).replace(/[^a-z]/g, '');
const cts = (/** @type {any} */ v) => Math.round(Math.abs(Number(v) || 0) * 100);

/** Clé d'un mouvement bancaire, la même pour la ligne du pointage et ses copies (montant sans signe, avoir compris).
 * @param {any} l @returns {string} */
export const cleMouvement = (l) => `${String((l && l.compte) || '')}|${String((l && l.date) || '').slice(0, 10)}|${cts(l && l.montant)}|${(l && l.sens) === 'credit' ? 'c' : 'd'}|${sansAccents(l && l.libelle).replace(/\s+/g, ' ').trim()}`;

/** Relecture D400 (GRAVE 1) : débit d'un achat à amortir compté, lu comme D222 : même montant TTC au centime (montantTTC si quote-part),
 * à 45 jours au plus de sa date, compte du bien ou sans bien, pas déjà pris, UN SEUL possible ; sinon null (le débit reste listé).
 * @param {any} a @param {string} bien @param {any[]} debits @param {Set<any>} vus */
export function debitDAchat(a, bien, debits, vus) {
  const ttc = Number(a && (a.montantTTC != null ? a.montantTTC : a.montant)), t0 = Date.parse(String((a && a.date) || '').slice(0, 10));
  if (!Number.isFinite(t0) || !ttc) return null;
  const c = (debits || []).filter((l) => l && !l.versement && !l.entree && !vus.has(l) && (!l.pour || l.pour === bien) && Math.abs(cts(l.montant)) === Math.abs(ttc) && Math.abs(Date.parse(String(l.date || '').slice(0, 10)) - t0) <= 45 * 864e5);
  return c.length === 1 ? c[0] : null;
}

/**
 * Bien d'un mouvement, lu et jamais deviné : décision « lmnp <bien>… », papier rangé dans le dossier du bien (« 1xx-<Bien>… » ou
 * « …/LMNPaa/<Bien>/… »), ou compte attitré à ce seul bien. Plusieurs possibles ou aucun : null (mouvement de la location, bien non dit).
 * @param {any} l @param {string[]} noms @param {(compte: string) => string[]|null} biensDe
 */
export function bienDuMouvement(l, noms, biensDe) {
  const un = (/** @type {string} */ t) => { const x = (noms || []).filter((n) => plat(n) && plat(t).startsWith(plat(n))); return x.length === 1 ? x[0] : null; };
  if (l && l.statut === 'décidé' && /^lmnp\b/i.test(String(l.raison || '').trim())) { // « lmnp <bien> - eau », « lmnp - achat <magasin> <bien> »
    const t = plat(l.raison), x = (noms || []).filter((n) => plat(n) && t.includes(plat(n))); if (x.length === 1) return x[0];
  }
  if (l && l.statut === 'justifié') {
    const seg = String(l.justif || '').split('/');
    const d = seg.find((s) => /^\d{3}-/.test(s)); if (d) { const b = un(d.replace(/^\d{3}-/, '').split(' - ')[0]); if (b) return b; }
    const k = seg.findIndex((s) => /^lmnp\d\d$/i.test(s)); if (k >= 0 && seg[k + 1] && k + 2 < seg.length) { const b = un(seg[k + 1]); if (b) return b; }
  }
  const a = biensDe ? biensDe(String((l && l.compte) || '')) : null;
  return a && a.length === 1 ? a[0] : null;
}

const jours = (/** @type {any} */ a, /** @type {any} */ b) => (Date.parse(String(b || '').slice(0, 10)) - Date.parse(String(a || '').slice(0, 10))) / 864e5;
const motsDe = (/** @type {any} */ t) => sansAccents(t).replace(/[^a-z]+/g, ' ').split(' ').filter(Boolean);
/** D403 : mots d'un libellé qui nomment le marchand (5 lettres et plus, hors mots de la banque lus en config).
 * @param {any} t @param {RegExp|undefined} motsBanque @returns {Set<string>} */
const motsMarchand = (t, motsBanque) => new Set(motsDe(t).filter((w) => w.length >= 5 && !(motsBanque && motsBanque.test(w))));

/**
 * D403 (17/12/2026, règle d'expert-comptable : un avoir annule l'achat ; le rapprochement écrit la raison de chaque écart) : débit de
 * la location déjà expliqué, ni compté ni listé, raison écrite. 1) Remboursé en entier : crédit lu qui dit remboursement (motif
 * remboursement, hors motif remboursementExclu : prêt, crédit), même montant au centime, un mot du marchand en commun (hors motsBanque),
 * 0 à 90 jours après, le plus proche ; le crédit sert une fois (comptes du pointage = comptes du titulaire). 2) Cité par le registre :
 * ligne Perso ou Exclu de même montant au centime dont le fournisseur (mot entier, 3 lettres et plus) est dans le libellé, à 45 jours ;
 * ou ligne à 0 € dont l'objet ou la remarque écrit son montant (« 62,79 ») et qui est datée du jour du débit ou nomme le marchand, sans
 * « à vérifier » (doublon, charge déjà au grand livre de l'an passé). La ligne la plus proche, une fois. Rien n'est supposé.
 * @param {any} l débit @param {any[]} entrees @param {any[]} lignesReg @param {Set<any>} pris @param {any} R règles (config)
 * @returns {string|null}
 */
export function debitExplique(l, entrees, lignesReg, pris, R) {
  const c = cts(l.montant), mots = motsMarchand(l.libelle, R && R.motsBanque), motsLib = new Set(motsDe(l.libelle));
  const proche = (/** @type {any[]} */ xs) => xs.sort((a, b) => Math.abs(jours(l.date, a.date)) - Math.abs(jours(l.date, b.date)))[0];
  if (R && R.remboursement) {
    const e = proche((entrees || []).filter((x) => x && x.sens === 'credit' && !pris.has(x) && cts(x.montant) === c && R.remboursement.test(sansAccents(x.libelle)) && !(R.remboursementExclu && R.remboursementExclu.test(sansAccents(x.libelle))) && jours(l.date, x.date) >= 0 && jours(l.date, x.date) <= 90 && [...motsMarchand(x.libelle, R.motsBanque)].some((w) => mots.has(w))));
    if (e) { pris.add(e); return `remboursé le ${String(e.date).slice(0, 10).split('-').reverse().join('/')} (${String(e.compte || '')} « ${String(e.libelle || '').slice(0, 50)} »)`; }
  }
  const eu = (c / 100).toFixed(2).replace('.', '[,.]'), reMontant = new RegExp(`(?<![\\d,.]|\\d\\s)${eu}(?![\\d%]|\\s%)`);
  const fourn = (/** @type {any} */ x) => { const w = motsDe(x.fournisseur)[0] || ''; return w.length >= 3 && motsLib.has(w); };
  const r = proche((lignesReg || []).filter((x) => x && !pris.has(x) && (
    (/^(Perso|Exclu)$/.test(x.traitement) && Math.abs(Number(x.montant) || 0) === c && Math.abs(jours(l.date, x.date)) <= 45 && fourn(x))
    || (Number(x.montant) === 0 && Number(x.deductible || 0) === 0 && Math.abs(jours(l.date, x.date)) <= 7 && (jours(l.date, x.date) === 0 || fourn(x)) && !/a verifier|a confirmer/.test(sansAccents(`${x.objet || ''} ${x.remarque || ''}`)) && reMontant.test(`${x.objet || ''} ${x.remarque || ''}`)))));
  if (r) { pris.add(r); return `registre ${String(r.date || '').slice(0, 10)} ${r.bien || ''} « ${String(r.objet || '').slice(0, 70)} »${/^(Perso|Exclu)$/.test(r.traitement) ? ` (${r.traitement})` : ' (0 €)'}`; }
  return null;
}

/**
 * Mouvements bancaires de la location qui ne sont dans aucun total de la trésorerie.
 * Débit de la location = papier rangé (« justifié », hors papier « hors LMNP »), décision qui commence par le motif lmnp, ou débit
 * « sans facture » d'un compte attitré dont la raison est une charge sans pièce (règle comptees : assurance emprunteur, échéance de prêt ; frais bancaires de la location = 0 € comme le cabinet en 2025, décision de Franck du 17/12). Débit écarté :
 * toute autre décision ou raison (perso, virement entre comptes, autre entité) : écrite par le pointage, jamais supposée ici.
 * Crédit de la location : crédit d'un compte attitré ou qui nomme un payeur de loyers (motif payeurs), hors virement entre comptes
 * (motif entreComptes) ; un crédit d'un compte attitré sans payeur nommé n'est attendu que si la règle creditsAttitres le dit.
 * @param {{ an: number, moisMax: number, pointage: any, reliees: [string, number][], noms: string[], biensDe: (c: string) => string[]|null,
 *  regles: { lmnp?: RegExp, horsLmnp?: RegExp, comptees?: RegExp, payeurs?: RegExp, entreComptes?: RegExp, creditsAttitres?: boolean, remboursement?: RegExp, remboursementExclu?: RegExp, motsBanque?: RegExp }, registre?: any[] }} o
 * @returns {{ lignes: {bien: string|null, mois: number, date: string, compte: string, libelle: string, montant: number, sens: 'debit'|'credit', pourquoi: string}[], lus: number, ecartes?: any[] }}
 */
export function mouvementsNonRelies({ an, moisMax, pointage, reliees, noms, biensDe, regles, registre }) {
  const R = regles || {}, reste = new Map((reliees || []).map(([k, n]) => [k, n]));
  const lignesReg = (registre || []).flatMap((/** @type {any} */ b) => (b && b.lignesCharges ? b.lignesCharges.map((/** @type {any} */ x) => ({ ...x, bien: b.nom })) : []));
  const prisEx = new Set(), ecartes = /** @type {any[]} */ ([]);
  const prendre = (/** @type {string} */ k) => { const n = reste.get(k) || 0; if (n > 0) { reste.set(k, n - 1); return true; } return false; };
  const moisDe = (/** @type {any} */ d) => (String(d || '').slice(0, 4) === String(an) ? Number(String(d).slice(5, 7)) : 0);
  const sortie = /** @type {any[]} */ ([]); let lus = 0;
  const debitLmnp = (/** @type {any} */ l) => {
    if (l.statut === 'justifié') return !(R.horsLmnp && R.horsLmnp.test(sansAccents(`${l.justif || ''} ${l.raison || ''}`))) ? 'papier rangé' : null;
    if (l.statut === 'décidé') return R.lmnp && R.lmnp.test(sansAccents(l.raison)) ? `décision « ${String(l.raison || '').slice(0, 60)} »` : null;
    if (l.statut === 'sans facture') { const a = biensDe ? biensDe(String(l.compte || '')) : null; return a && a.length && R.comptees && R.comptees.test(sansAccents(l.raison)) ? `${String(l.raison || '').slice(0, 60)} sur un compte de la location` : null; }
    return null; // « à justifier » : déjà dit par le contrôle des papiers (pièce à trouver), jamais compté deux fois
  };
  for (const l of (pointage && Array.isArray(pointage.lignes) ? pointage.lignes : [])) {
    const m = moisDe(l && l.date); if (!m || m > moisMax || !l || (l.sens && sansAccents(l.sens).trim() !== 'debit')) continue;
    const pourquoi = debitLmnp(l); if (!pourquoi) continue;
    lus++;
    if (prendre(cleMouvement(l))) continue;
    const ex = debitExplique(l, pointage.entrees, lignesReg, prisEx, R); // D403
    if (ex) { ecartes.push({ date: String(l.date).slice(0, 10), compte: String(l.compte || ''), libelle: String(l.libelle || '').slice(0, 90), montant: cts(l.montant), raison: ex }); continue; }
    sortie.push({ bien: bienDuMouvement(l, noms, biensDe), mois: m, date: String(l.date).slice(0, 10), compte: String(l.compte || ''), libelle: String(l.libelle || '').slice(0, 90), montant: cts(l.montant), sens: 'debit', pourquoi });
  }
  for (const e of (pointage && Array.isArray(pointage.entrees) ? pointage.entrees : [])) {
    const m = moisDe(e && e.date); if (!m || m > moisMax || !e || e.sens !== 'credit') continue;
    const lib = sansAccents(e.libelle); if (prisEx.has(e) || (R.entreComptes && R.entreComptes.test(lib))) continue; // D403 : crédit qui rembourse un débit
    const attitre = biensDe ? biensDe(String(e.compte || '')) : null, payeur = !!(R.payeurs && R.payeurs.test(lib));
    if (!payeur && !(attitre && attitre.length && R.creditsAttitres)) continue;
    lus++;
    if (prendre(cleMouvement(e))) continue;
    sortie.push({ bien: bienDuMouvement(e, noms, biensDe), mois: m, date: String(e.date).slice(0, 10), compte: String(e.compte || ''), libelle: String(e.libelle || '').slice(0, 90), montant: cts(e.montant), sens: 'credit', pourquoi: payeur ? 'crédit d’un payeur de loyers' : 'crédit d’un compte de la location' });
  }
  return { lignes: sortie.sort((a, b) => a.date.localeCompare(b.date)), lus, ecartes };
}

/**
 * Applique le contrôle à la trésorerie déjà calculée (sortie de cashflowLMNP, modifiée) : chaque mois d'un bien qui a un mouvement
 * non relié devient incomplet, avec une alerte par bien (montant total, lignes dans le détail) ; un mouvement sans bien dit rend le
 * total incomplet. Rien n'est ajouté au chiffre : un mouvement non relié est à expliquer, jamais compté d'office.
 * @param {any} cf @param {ReturnType<typeof mouvementsNonRelies>} r
 */
export function appliquerBanqueReliee(cf, r) {
  if (!cf || !r) return cf;
  // Crédits : observés seulement (doute, sans effet sur « complet ») tant que leur mesure en production n'est pas faite : un crédit de
  // gérant pris par son relevé de versement sans être relié à un loyer (api/_compta_paiements.js › rapprocherLoyers, « pris ») n'est
  // pas encore dans banqueReliee. Débits : bloquants.
  const credits = r.lignes.filter((x) => x.sens === 'credit');
  r = { ...r, lignes: r.lignes.filter((x) => x.sens !== 'credit') };
  const eur = (/** @type {number} */ c) => `${(c / 100).toFixed(2).replace('.', ',')} €`;
  const ligne = (/** @type {any} */ x) => `${x.date.split('-').reverse().join('/')} ${x.compte} « ${x.libelle} » ${x.sens === 'credit' ? '+' : '−'}${eur(x.montant)} (${x.pourquoi})`;
  const parBien = new Map();
  for (const x of r.lignes) { const k = x.bien || ''; if (!parBien.has(k)) parBien.set(k, []); parBien.get(k).push(x); }
  cf.banqueNonReliee = { lus: r.lus, lignes: r.lignes, creditsObserves: credits, expliques: r.ecartes || [] }; // D403
  if (credits.length) (cf.doutes = cf.doutes || []).push({ texte: `${credits.length} crédit${credits.length > 1 ? 's' : ''} de banque de la location à relier`, detail: `${eur(credits.reduce((a, x) => a + x.montant, 0))} reçus d’un payeur de loyers, reliés à aucun loyer du registre (observation, sans effet sur le chiffre tant que la mesure n’est pas faite) : ${credits.slice(0, 8).map(ligne).join(' ; ')}${credits.length > 8 ? '…' : ''}`, auto: 'relu à chaque calcul (D400)' });
  for (const [nom, L] of parBien) {
    const b = nom ? (cf.biens || []).find((x) => x.nom === nom) : null;
    const al = { texte: `${nom || 'Location meublée'} : ${L.length} mouvement${L.length > 1 ? 's' : ''} de banque hors de la trésorerie`,
      detail: `${eur(L.reduce((a, x) => a + x.montant, 0))} lus sur les relevés, rattachés à la location, comptés dans aucun total (ni charge du registre, ni échéance de prêt, ni loyer encaissé) : ${L.slice(0, 8).map(ligne).join(' ; ')}${L.length > 8 ? '…' : ''}`,
      auto: 'à saisir au registre (une ligne par pièce) ou à écarter au pointage avec sa raison ; le total reste « incomplet » jusque-là (D400)' };
    if (b) { b.complet = false; b.alertes = [...(b.alertes || []), al]; b.manques = b.alertes.map((/** @type {any} */ y) => y.texte); }
    (cf.alertes = cf.alertes || []).push(al); cf.manques = cf.alertes.map((/** @type {any} */ y) => y.texte);
    for (const x of L) { const t = (cf.mois || [])[x.mois - 1]; if (t) { t.complet = false; t.manques = [...(t.manques || []), `${nom || 'location'} : mouvement de banque du ${x.date.split('-').reverse().join('/')} hors trésorerie`]; } }
  }
  if (r.lignes.length && cf.total) cf.total.complet = false;
  return cf;
}
