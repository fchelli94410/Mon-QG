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
  memesMois: ' : aucun document des mêmes mois', // lot FCI-32-frais-1 : suite de « plusieurs » quand un document d'un des mois est rangé
  hors: 'note de frais : mois imprimé hors de l\'exercice (seul le dossier de l\'exercice est lu)',
  note: 'note de frais du mois reliée au centime ; justificatifs des dépenses non reliés ligne à ligne (pièce à fournir : justificatif de chaque dépense)',
  km: 'relevé de km du mois relié au centime ; puissance fiscale et trajets non prouvés (carte grise et relevé de compteur non reliés)',
  autre: ' ; autre document du mois à prouver',
  // lot FCI-32-frais-1 : début fixe ; la raison entière recopie les contrôles rangés du document (raisonLecture)
  lecture: 'note de frais : document du mois à prouver (lecture par l\'appli',
  total: 'note de frais : document du mois de total différent',
  aucun: 'note de frais : aucun document du mois rangé',
  candidats: 'note de frais : plusieurs documents candidats',
  partage: 'note de frais : document candidat de plusieurs virements',
  credit: 'note de frais : crédit (seuls les débits cherchent leur document)',
  sansLigne: 'sans virement relié dans l\'exercice : payé hors exercice, sous un libellé sans mois, ou dette envers le gérant, à prouver'
};

// lot FCI-32-frais-1 : raisonLecture, mentionMemeMontant, moisDuNom et mentionsFamille11 ajoutés
/** « note de frais : document du mois à prouver (lecture par l'appli : <contrôles rangés>) », contrôles recopiés tels quels
 * @param {string[]} controles */
export const raisonLecture = (controles) => `${RAISONS_FRAIS.lecture}${controles.length ? ` : ${controles.join(' ; ')}` : ''})`;
/** centimes → « 1,23 € » (écriture d'un montant lu, aucun calcul) @param {number} c */
const eur = (c) => `${c < 0 ? '-' : ''}${Math.floor(Math.abs(c) / 100)},${String(Math.abs(c) % 100).padStart(2, '0')} €`;
/** mention d'un virement au gérant sans motif imprimé, une seule note contrôlée sans virement du même montant @param {string} cle */
export const mentionMemeMontant = (cle) => ` ; note de frais ${cle} du même montant vue en base, lien à confirmer : virement sans motif imprimé`;

/**
 * Mois et forme imprimés sur un libellé NET (minuscules, sans accents, sans date de valeur). Le mois est cherché seulement plus loin
 * qu'un mot « frais », « km » ou « kilometrique » (mot entier) ; année sur 2 ou 4 chiffres, lettres collées après permises (« dec25frais »).
 * repere = mot repère trouvé (sans mot repère, la forme « note » rendue n'est jamais une forme lue).
 * Lot 32-frais-1 : un mois sans année (mot fini par une non-lettre) prend l'année du mois suivant de la même suite, s'il n'en est
 * séparé que par une espace, « - », « / », « & » ou « et », si ce mois suivant porte une année (lue ou prise ainsi) et si son n° est plus
 * grand (jamais une année − 1 supposée) ; « | » coupe la suite. Mois « MMAA » lu juste après un mot repère, isolé (aucun chiffre avant
 * ni après), MM de 01 à 12, AA de 20 à 29 (« 0926 » = septembre de l'an 26), comme le motif lu en face du réglage.
 * @param {string} net @returns {{ mois: string[], forme: 'note' | 'releve-km', repere: boolean }}
 */
// lot FCI-32-hc-3 : champ repere ajouté, mois et forme inchangés
export function moisDuVirement(net) {
  const a = /(?<![a-z])(frais|km|kilometrique)(?![a-z])/.exec(net);
  if (!a) return { mois: [], forme: 'note', repere: false };
  const reste = net.slice(a.index);
  // relecture 1 (FAIBLE) : forme lue seulement à partir du mot repère (jamais dans le nom du bénéficiaire imprimé avant)
  const forme = /(?<![a-z0-9])(km|kilometr[a-z]*)(?![a-z0-9])/.test(reste) ? 'releve-km' : 'note';
  /** @type {{ n: number, an: string | null, debut: number, fin: number }[]} */ const suite = [];
  for (const m of reste.matchAll(new RegExp(`(?<![a-z])${MOIS}(?![a-z])(?:\\s*(\\d{4}|\\d{2})(?!\\d))?`, 'g'))) {
    suite.push({ n: num(m[1]), an: m[2] ? (m[2].length === 2 ? `20${m[2]}` : m[2]) : null, debut: /** @type {number} */ (m.index), fin: /** @type {number} */ (m.index) + m[0].length });
  }
  // de droite à gauche : l'année vient du mois suivant de la suite (séparateur permis, n° plus grand)
  for (let k = suite.length - 2; k >= 0; k--) {
    const x = suite[k], y = suite[k + 1];
    if (x.an === null && y.an !== null && x.n < y.n && /^\s*(?:-|\/|&|et)?\s*$/.test(reste.slice(x.fin, y.debut))) x.an = y.an;
  }
  const mois = new Set(suite.filter((x) => x.an !== null).map((x) => `${x.an}-${String(x.n).padStart(2, '0')}`));
  for (const m of reste.matchAll(/(?<![a-z0-9])(?:frais|km|kilometrique)\s+(0[1-9]|1[0-2])(2\d)(?!\d)/g)) mois.add(`20${m[2]}-${m[1]}`);
  return { mois: [...mois].sort(), forme, repere: true };
}

/** mois lus dans les mots d'un nom de fichier (même lecture que le virement, après le mot repère) @param {string} nom */
export const moisDuNom = (nom) => moisDuVirement(String(nom).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')).mois;

/**
 * @param {{ an: number, it: any[], pris: Set<number>, net: (l: string) => string,
 *   frais: { cle: string, forme: string, mois: string[], total: number | null, aProuver: boolean, controles?: string[] }[] }} e
 *   controles : contrôles rangés d'un document à prouver (a_prouver du jeu), recopiés dans la raison de lecture
 * @returns {{ raisons: Map<number, string>, preuves: Map<number, string>, sansLigne: { cle: string, doc: string, raison: string }[], reliees: number }}
 */
export function jugerFrais({ an, it, pris, net, frais }) {
  /** @type {Map<number, string>} */ const raisons = new Map();
  /** @type {Map<number, string>} */ const preuves = new Map();
  /** @type {Map<number, { doc: any, autre: boolean }>} */ const cand = new Map();
  /** @type {Map<string, number>} */ const nb = new Map();
  /** @type {Set<string>} */ const candidats = new Set();
  const parCle = [...frais].sort((x, y) => String(x.cle).localeCompare(String(y.cle))); // lot FCI-32-frais-1 : texte indépendant de l'ordre de la base
  for (const [i, x] of it.entries()) {
    if (x.famille !== 7 || !x.annee || pris.has(i)) continue;
    if (x.montant >= 0) { raisons.set(i, RAISONS_FRAIS.credit); continue; }
    const v = moisDuVirement(net(x.libelle));
    if (!v.mois.length) { raisons.set(i, RAISONS_FRAIS.sansMois); continue; }
    if (v.mois.some((m) => !m.startsWith(`${an}-`))) { raisons.set(i, RAISONS_FRAIS.hors); continue; }
    const memeForme = parCle.filter((d) => d.forme === v.forme);
    // lot FCI-32-frais-1 : virement d'un mois = documents qui portent ce mois (base) ; de plusieurs mois = documents aux mêmes mois
    const duMois = v.mois.length === 1 ? memeForme.filter((d) => d.mois.includes(v.mois[0])) : memeForme.filter((d) => [...new Set(d.mois)].sort().join() === v.mois.join());
    if (v.mois.length > 1 && !duMois.length) {
      raisons.set(i, memeForme.some((d) => d.mois.some((m) => v.mois.includes(m))) ? `${RAISONS_FRAIS.plusieurs}${RAISONS_FRAIS.memesMois}` : RAISONS_FRAIS.aucun);
      continue;
    }
    const ok = duMois.filter((d) => !d.aProuver), ko = duMois.filter((d) => d.aProuver);
    const bons = ok.filter((d) => d.total === -x.montant);
    // relecture 1 (MOYEN) : chaque document candidat compte la ligne, même quand elle a plusieurs candidats (unique des deux côtés)
    for (const d of bons) { candidats.add(d.cle); nb.set(d.cle, (nb.get(d.cle) || 0) + 1); }
    if (bons.length > 1) { raisons.set(i, RAISONS_FRAIS.candidats); continue; }
    if (bons.length === 1) { cand.set(i, { doc: bons[0], autre: ko.length > 0 }); continue; }
    // lot FCI-32-frais-1 : raison de lecture d'abord (contrôles rangés, sans doublon, ordre des clés), puis totaux lus des documents contrôlés
    const totaux = ok.filter((d) => Number.isInteger(d.total)).map((d) => `total imprimé ${eur(/** @type {number} */ (d.total))} pour un virement de ${eur(-x.montant)}`);
    if (ko.length) raisons.set(i, [raisonLecture([...new Set(ko.flatMap((d) => d.controles || []))]), ...totaux].join(' ; '));
    else if (ok.length) raisons.set(i, totaux.length ? `${RAISONS_FRAIS.total} : ${totaux.join(' ; ')}` : RAISONS_FRAIS.total);
    else raisons.set(i, RAISONS_FRAIS.aucun);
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

/**
 * Lot 32-frais-1 : débit de la famille 11 (virement au gérant) dont la ligne d'en face n'imprime ni MOTIF ni REF : une seule note
 * contrôlée de l'exercice sans virement (sansLigne) dont le total imprimé est égal au débit, et une seule ligne de la famille 11 à ce
 * montant ; débit daté au plus tôt le premier jour du premier mois imprimé de la note. Mention seule (statut, preuve et montant inchangés).
 * @param {{ an: number, it: any[], statut: Map<number, string>, enFaceLibelle: Map<number, string>, frais: any[], sansLigne: { cle: string }[] }} e
 * @returns {Map<number, string>}
 */
export function mentionsFamille11({ an, it, statut, enFaceLibelle, frais, sansLigne }) {
  /** @type {Map<number, string>} */ const out = new Map();
  const libres = new Set(sansLigne.map((x) => x.cle));
  const notes = frais.filter((d) => libres.has(d.cle) && !d.aProuver && Number.isInteger(d.total));
  for (const [i, x] of it.entries()) {
    if (x.famille !== 11 || !x.annee || x.montant >= 0 || (statut.get(i) || 'a-prouver') !== 'a-prouver' || !enFaceLibelle.has(i)) continue;
    if (/(?:^|\|)\s*(?:MOTIF|REF)\s?:/i.test(/** @type {string} */ (enFaceLibelle.get(i)))) continue;
    if (it.filter((y) => y.famille === 11 && y.annee && y.montant === x.montant).length !== 1) continue;
    const memes = notes.filter((d) => d.total === -x.montant);
    if (memes.length !== 1) continue;
    const premier = [...memes[0].mois].sort()[0];
    if (!premier || !premier.startsWith(`${an}-`) || x.date < `${premier}-01`) continue;
    out.set(i, mentionMemeMontant(memes[0].cle));
  }
  return out;
}
