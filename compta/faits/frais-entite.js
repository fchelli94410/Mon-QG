// Lot FCI-31c-2b-1 (21/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-31c2b.md v3 « 31c-2b-1 », relu « pro ») : famille 7
// (virements de notes de frais au gérant) ↔ documents du jeu « documents-<e>-frais » (notes de frais et relevés de km lus en faits).
// Le mois de la note est LU sur le libellé du virement (jamais déduit de la date) ; le lien se fait au centime sur le total imprimé du
// document contrôlé du même mois et de la même forme ; candidat unique des deux côtés. Un lien ne rend JAMAIS la ligne « reliée » :
// la note n'est pas la pièce des dépenses (justificatifs ligne à ligne : lot 31e) et le relevé de km ne prouve ni la puissance fiscale
// ni les trajets (carte grise, relevé de compteur). Statut toujours « à prouver », preuve = clé du document, raison fermée.

const MOIS = '(janvier|janv|fevrier|fevr|fev|mars|avril|avr|mai|juin|juillet|juil|aout|septembre|sept|octobre|oct|novembre|nov|decembre|dec)';
const COURTS = ['janv', 'fev', 'mars', 'avr', 'mai', 'juin', 'juil', 'aout', 'sept', 'oct', 'nov', 'dec'];
const num = (/** @type {string} */ m) => COURTS.findIndex((c) => m.startsWith(c)) + 1;

export const RAISONS_FRAIS = {
  sansMois: 'note de frais : mois de la note non imprimé sur le virement',
  plusieurs: 'note de frais : plusieurs mois imprimés sur le virement',
  hors: 'note de frais : mois imprimé hors de l\'exercice (seul le dossier de l\'exercice est lu)',
  note: 'note de frais du mois reliée au centime ; justificatifs des dépenses non reliés ligne à ligne (pièce à fournir : justificatif de chaque dépense)',
  km: 'relevé de km du mois relié au centime ; puissance fiscale et trajets non prouvés (carte grise et relevé de compteur non reliés)',
  autre: ' ; autre document du mois à prouver',
  lecture: 'note de frais : document du mois à prouver (lecture)',
  total: 'note de frais : document du mois de total différent',
  aucun: 'note de frais : aucun document du mois rangé',
  candidats: 'note de frais : plusieurs documents candidats',
  partage: 'note de frais : document candidat de plusieurs virements',
  credit: 'note de frais : crédit (seuls les débits cherchent leur document)',
  sansLigne: 'sans virement relié dans l\'exercice : payé hors exercice, sous un libellé sans mois, ou dette envers le gérant, à prouver'
};

/**
 * Mois et forme imprimés sur un libellé NET (minuscules, sans accents, sans date de valeur). Le mois est cherché seulement plus loin
 * qu'un mot « frais », « km » ou « kilometrique » (mot entier) ; année sur 2 ou 4 chiffres, lettres collées après permises (« dec25frais »).
 * repere = mot repère trouvé (sans mot repère, la forme « note » rendue n'est jamais une forme lue).
 * @param {string} net @returns {{ mois: string[], forme: 'note' | 'releve-km', repere: boolean }}
 */
// lot FCI-32-hc-3 : champ repere ajouté, mois et forme inchangés
export function moisDuVirement(net) {
  const a = /(?<![a-z])(frais|km|kilometrique)(?![a-z])/.exec(net);
  if (!a) return { mois: [], forme: 'note', repere: false };
  const reste = net.slice(a.index);
  // relecture 1 (FAIBLE) : forme lue seulement à partir du mot repère (jamais dans le nom du bénéficiaire imprimé avant)
  const forme = /(?<![a-z0-9])(km|kilometr[a-z]*)(?![a-z0-9])/.test(reste) ? 'releve-km' : 'note';
  const mois = new Set();
  for (const m of reste.matchAll(new RegExp(`(?<![a-z])${MOIS}\\s*(\\d{4}|\\d{2})(?!\\d)`, 'g'))) {
    const an = m[2].length === 2 ? `20${m[2]}` : m[2];
    mois.add(`${an}-${String(num(m[1])).padStart(2, '0')}`);
  }
  return { mois: [...mois].sort(), forme, repere: true };
}

/**
 * @param {{ an: number, it: any[], pris: Set<number>, net: (l: string) => string,
 *   frais: { cle: string, forme: string, mois: string[], total: number | null, aProuver: boolean }[] }} e
 * @returns {{ raisons: Map<number, string>, preuves: Map<number, string>, sansLigne: { cle: string, doc: string, raison: string }[], reliees: number }}
 */
export function jugerFrais({ an, it, pris, net, frais }) {
  /** @type {Map<number, string>} */ const raisons = new Map();
  /** @type {Map<number, string>} */ const preuves = new Map();
  /** @type {Map<number, { doc: any, autre: boolean }>} */ const cand = new Map();
  /** @type {Map<string, number>} */ const nb = new Map();
  /** @type {Set<string>} */ const candidats = new Set();
  for (const [i, x] of it.entries()) {
    if (x.famille !== 7 || !x.annee || pris.has(i)) continue;
    if (x.montant >= 0) { raisons.set(i, RAISONS_FRAIS.credit); continue; }
    const v = moisDuVirement(net(x.libelle));
    if (!v.mois.length) { raisons.set(i, RAISONS_FRAIS.sansMois); continue; }
    if (v.mois.length > 1) { raisons.set(i, RAISONS_FRAIS.plusieurs); continue; }
    const m = v.mois[0];
    if (!m.startsWith(`${an}-`)) { raisons.set(i, RAISONS_FRAIS.hors); continue; }
    const duMois = frais.filter((d) => d.forme === v.forme && d.mois.includes(m));
    const ok = duMois.filter((d) => !d.aProuver), ko = duMois.filter((d) => d.aProuver);
    const bons = ok.filter((d) => d.total === -x.montant);
    // relecture 1 (MOYEN) : chaque document candidat compte la ligne, même quand elle a plusieurs candidats (unique des deux côtés)
    for (const d of bons) { candidats.add(d.cle); nb.set(d.cle, (nb.get(d.cle) || 0) + 1); }
    if (bons.length > 1) { raisons.set(i, RAISONS_FRAIS.candidats); continue; }
    if (bons.length === 1) { cand.set(i, { doc: bons[0], autre: ko.length > 0 }); continue; }
    raisons.set(i, ko.length ? RAISONS_FRAIS.lecture : ok.length ? RAISONS_FRAIS.total : RAISONS_FRAIS.aucun);
  }
  let reliees = 0;
  for (const [i, c] of cand) {
    if (/** @type {number} */ (nb.get(c.doc.cle)) > 1) { raisons.set(i, RAISONS_FRAIS.partage); continue; }
    raisons.set(i, (c.doc.forme === 'releve-km' ? RAISONS_FRAIS.km : RAISONS_FRAIS.note) + (c.autre ? RAISONS_FRAIS.autre : ''));
    preuves.set(i, c.doc.cle); reliees++;
  }
  // documents contrôlés du mois de l'exercice sans virement (un document candidat d'une ligne, même non relié, n'est pas « sans ligne »)
  const sansLigne = frais.filter((d) => !d.aProuver && !candidats.has(d.cle) && d.mois.some((m) => m.startsWith(`${an}-`)))
    .map((d) => ({ cle: d.cle, doc: d.cle, raison: RAISONS_FRAIS.sansLigne }));
  return { raisons, preuves, sansLigne, reliees };
}
