// 06/12 (COL20, DC13) : la case générique « Factures et justificatifs du mois » (FCI, config/gestion.json › frais › note,
// mots « . ») n'est jamais verte seule. Avant : n'importe quel fichier du mois la rendait verte. Maintenant elle suit les
// débits du mois sur les relevés de la société (jugés par jugerDebitsSociete, api/_banque_societe.js) :
// - un débit du mois « à justifier » → rouge (manque), même avec des tickets rangés ;
// - mois pas couvert par les relevés de TOUS les comptes de la société, ou débits non jugés → « à vérifier » (jamais deviné) ;
// - tous les débits du mois jugés (papier, règle sans facture, décision) → verte.
// Et tout débit qui revient 2 mois de suite (même marchand normalisé) sans case de collecte dédiée pose « nouveau papier
// à suivre ? » au guichet (même clé que la veille de la banque, api/_papiers_demandes.js : jamais reposée, la réponse de
// Franck est gardée). Règles pures (tests/case-generique.test.js) ; branchées dans api/_gestion.js (debitsSociete, etatGestion)
// et api/_papiers_demandes.js (demandesSeules, chaque nuit).
import { fournisseurDuLibelle, questionVeille } from './_papiers_demandes.js';

export const estGenerique = (doc) => !!doc && /^\/\.\/i?$/.test(String(doc.mots));
const lendemain = (d) => new Date(Date.parse(d + 'T12:00:00Z') + 86400000).toISOString().slice(0, 10);
const finDuMois = (m) => { const [a, n] = m.split('-').map(Number); return `${m}-${String(new Date(Date.UTC(a, n, 0)).getUTCDate()).padStart(2, '0')}`; };
const fr = (d) => String(d).split('-').reverse().join('/');
const euros = (m) => Number(m).toFixed(2).replace('.', ',') + ' €';
// relevés mis bout à bout (du exclu : date de l'« ancien solde », au compris) : couvrent-ils tous les jours du mois ?
function couvert(releves, debut, fin) {
  let jour = debut;
  for (let n = 0; n < 50; n++) {
    const r = releves.find((x) => x.du < jour && x.au >= jour);
    if (!r) return false;
    if (r.au >= fin) return true;
    jour = lendemain(r.au);
  }
  return false;
}
// marchand normalisé : nom lu par la veille (fournisseurDuLibelle), sans forme sociale étrangère en fin (« Vercel Inc » = « Vercel »)
const ETRANGER = /(\s(inc|ltd|llc|limited|gmbh|bv|corp|co|plc|ag|eu|europe|ireland|usa|us|uk))+$/;
/** @param {string} libelle */
export const marchand = (libelle) => { const n = fournisseurDuLibelle(libelle); return n ? n.replace(ETRANGER, '').trim() || n : null; };
// débit qui n'appelle pas de papier de collecte : règle « sans facture », décision de Franck, contrat ou papier annuel
const horsCollecte = (l) => l.statut === 'sans facture' || l.statut === 'décidé' || l.annuel || l.contrat;

/** Résumé par mois des débits d'une société (gardé dans etat.banque.generique, compact) et débits récurrents sans case.
 * @param {{ lignes: any[], couverture: { compte: string, du: string, au: string }[], comptes: string[], docs?: any[], an: number|string, societe?: string }} o */
export function resumeGenerique({ lignes, couverture, comptes, docs = [], an, societe = '' }) {
  const mois = /** @type {Record<string, any>} */ ({});
  const debits = (lignes || []).filter((l) => l && l.sens !== 'credit');
  for (let n = 1; n <= 12; n++) {
    const m = `${an}-${String(n).padStart(2, '0')}`;
    const nonCouverts = (comptes || []).filter((c) => !couvert((couverture || []).filter((x) => x && x.compte === c && x.du && x.au), `${m}-01`, finDuMois(m)));
    const ici = debits.filter((l) => String(l.date).slice(0, 7) === m);
    const aj = ici.filter((l) => l.statut === 'à justifier');
    mois[m] = { couvert: !!(comptes || []).length && !nonCouverts.length, ...(nonCouverts.length ? { nonCouverts } : {}), total: ici.length, aJustifier: aj.length,
      ...(aj.length ? { exemples: aj.slice(0, 3).map((l) => `${l.libelle} ${euros(l.montant)} le ${fr(l.date)}`) } : {}) };
  }
  return { mois, recurrents: debitsRecurrents(debits, docs, societe) };
}

/** Débits du même marchand normalisé sur 2 mois consécutifs, sans case de collecte dédiée (mots d'un document autre que la case générique).
 * @param {any[]} debits @param {any[]} docs @param {string} [societe] */
export function debitsRecurrents(debits, docs = [], societe = '') {
  const dedies = (docs || []).filter((d) => d && d.mots && typeof d.mots.test === 'function' && !estGenerique(d));
  const parMarchand = new Map();
  for (const l of debits || []) {
    if (!l || l.sens === 'credit' || horsCollecte(l) || !/^\d{4}-\d{2}/.test(String(l.date))) continue;
    if (dedies.some((d) => d.mots.test(l.libelle))) continue;
    const n = marchand(l.libelle);
    if (!n) continue;
    (parMarchand.get(n) || parMarchand.set(n, []).get(n)).push(l);
  }
  const l = [];
  for (const [n, ls] of parMarchand) {
    const ms = [...new Set(ls.map((x) => String(x.date).slice(0, 7)))].sort();
    let paire = null;
    for (let i = 1; i < ms.length; i++) { const [a, b] = ms[i - 1].split('-').map(Number); const suiv = b === 12 ? `${a + 1}-01` : `${a}-${String(b + 1).padStart(2, '0')}`; if (ms[i] === suiv) paire = [ms[i - 1], ms[i]]; }
    if (!paire) continue;
    const dernier = ls.filter((x) => String(x.date).slice(0, 7) === paire[1]).pop();
    const qui = societe ? ` sur un compte ${societe}` : '';
    l.push({ cle: `veille:banque:${n}`, fournisseur: n, mois: paire,
      texte: `Débit qui revient chaque mois${qui} : « ${n} » (${paire.map((m) => m.split('-').reverse().join('/')).join(' et ')} ; dernier : ${String(dernier.libelle).slice(0, 60)}, ${euros(dernier.montant)}), sans case de collecte. Nouveau papier à suivre ?` });
  }
  return l.sort((a, b) => b.mois[1].localeCompare(a.mois[1]) || a.fournisseur.localeCompare(b.fournisseur));
}

// Cases génériques d'une société de la config : « groupe|document »
/** @param {any} soc */
export const idsGeneriques = (soc) => new Set(((soc && soc.groupes) || []).flatMap((gr) => (gr.docs || []).filter(estGenerique).map((d) => `${gr.id}|${d.id}`)));

/** Juge les cases mensuelles de la case générique d'après les débits du mois. Pur : renvoie un nouvel état (compte et total recomptés).
 * generique = etat.banque.generique (null : débits non jugés → jamais verte) ; ids = idsGeneriques(soc).
 * @param {any} etat @param {any} generique @param {Set<string>} ids */
export function appliquerCaseGenerique(etat, generique, ids) {
  if (!etat || !Array.isArray(etat.groupes) || !ids || !ids.size) return etat;
  const juger = (c) => {
    if (!/^\d{4}-\d{2}$/.test(String(c.periode))) return c;
    const m = generique && generique.mois ? generique.mois[c.periode] : null;
    if (m && m.aJustifier) return { ...c, etat: 'manque', generique: true, motif: `${m.aJustifier} débit${m.aJustifier > 1 ? 's' : ''} du mois à justifier : ${m.exemples.join(' ; ')}${m.aJustifier > 3 ? ' ; …' : ''}` };
    if (c.etat === 'a_venir') return c;
    if (!m) return { ...c, etat: 'a_verifier', generique: true, motif: 'débits du mois non jugés (relevés de la société non lus) : case jamais verte sur un simple fichier' };
    if (!m.couvert) return { ...c, etat: 'a_verifier', generique: true, motif: `débits du mois pas tous lus : relevé du mois manquant (compte${(m.nonCouverts || []).length > 1 ? 's' : ''} ${(m.nonCouverts || []).join(', ') || '?'})` };
    return { ...c, etat: 'ok', generique: true, motif: m.total ? `${m.total} débit${m.total > 1 ? 's' : ''} du mois, tous jugés (papier, règle ou décision)` : 'aucun débit ce mois sur les relevés' };
  };
  let change = false;
  const groupes = etat.groupes.map((gr) => {
    const gen = (d) => ids.has(`${gr.id}|${d.id}`);
    if (!(gr.docs || []).some(gen)) return gr;
    const docs = gr.docs.map((d) => (gen(d) ? { ...d, cases: d.cases.map(juger) } : d));
    change = true;
    const compte = { ok: 0, manque: 0, a_verifier: 0, a_venir: 0, introuvable: 0 };
    for (const d of docs) for (const c of d.cases) compte[c.etat] = (compte[c.etat] || 0) + 1;
    return { ...gr, docs, compte };
  });
  if (!change) return etat;
  const total = { ok: 0, manque: 0, a_verifier: 0, a_venir: 0, introuvable: 0, a_classer: 0 };
  for (const gr of groupes) { for (const k of Object.keys(gr.compte)) total[k] = (total[k] || 0) + gr.compte[k]; total.a_classer += (gr.aClasser || []).length; }
  return { ...etat, groupes, total };
}

/** Pose au guichet les questions « nouveau papier à suivre ? » des débits récurrents (clé de la veille : jamais reposée).
 * @param {any[]} etats états etatGestion @param {{ poser: (q: any) => Promise<any>, max?: number }} o */
export async function poserRecurrents(etats, { poser, max = 5 }) {
  const vus = new Set(), qs = [];
  for (const e of etats || []) for (const r of ((e && e.banque && e.banque.generique && e.banque.generique.recurrents) || [])) if (!vus.has(r.cle)) { vus.add(r.cle); qs.push(r); }
  const bilan = { questions: 0, reste: Math.max(0, qs.length - max), erreurs: /** @type {string[]} */ ([]) };
  for (const r of qs.slice(0, max)) {
    try { const x = await poser(questionVeille(r)); if (!x || x.nouvelle !== false) bilan.questions++; } catch (e) { bilan.erreurs.push(`question ${r.fournisseur} : ${/** @type {any} */ (e).message}`); }
  }
  return bilan;
}
