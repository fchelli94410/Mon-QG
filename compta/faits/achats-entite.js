// Lot FCI-32-achats-2 (28/12/2026, fiche docs/lancements/LOT-FCI-32-achats-2.json, avis « pro » avant le code) : débits des familles
// de l'entrée « achats » (config/classement-entites.json, lecteur facture-recue, familles [15]) ↔ factures d'achat lues et contrôlées
// du jeu documents-<entité>-achats de l'exercice. Le lien sert la TVA déductible (compta/faits/ca3-entite.js) ; aucune écriture AC
// (le 401 reste « à prouver » dans le journal : compta/faits/journal-entite.js). Fonction pure, jugement indépendant de l'ordre.
// Lien par le montant permis seulement parce que le fournisseur est identifié par son n° de TVA imprimé (empreinte en config) et que
// l'ensemble des factures du dossier est lu en entier ; sinon aucun lien (jeu incomplet, nom à voir, facture ou avoir à prouver).
// Règles (fiche, conception) :
//   - candidate : fait du jeu de l'exercice, sans raison du lecteur, pas une copie, pas un avoir, client lu, datée dans l'exercice et
//     au plus tard le jour du débit, empreinte du n° de TVA = celle du fournisseur reconnu par le motif du libellé ;
//   - étape 1 : débit sans facture ni sous-ensemble de somme TTC égale au centime = retiré, à prouver ;
//   - étape 2 : solutions = affectations où chaque débit restant reçoit une facture ou un sous-ensemble exact, une facture payée une
//     fois ; relié seulement si la même affectation dans toutes les solutions ;
//   - n° cité dans le libellé : seules les factures citées peuvent être payées par ce débit, et une facture citée n'est jamais payée
//     par un débit qui ne la cite pas ; « aurait pu payer » : un débit à prouver rend à prouver tout lien vers une facture d'un
//     sous-ensemble de candidates de somme égale à ce débit ;
//   - lot FCI-32-8 : pool sans somme au montant parce que citeesAilleurs a ôté une facture = raison « vue en base » qui la nomme ;
//   - bornes en config : max_factures_combinaisons (factures ouvertes), max_noeuds_combinaisons (calcul) ; au-delà, tout à prouver.
import { createHash } from 'node:crypto';

export const RAISONS_ACHATS = {
  absent: 'achat : aucune facture d\'achat lue (jeu des achats de l\'exercice absent)',
  incomplet: 'achat : factures d\'achat incomplètes ou illisibles',
  credit: 'achat : crédit (seuls les débits cherchent leur facture)',
  fournisseur: 'achat : fournisseur non reconnu (aucun motif de config dans le libellé)',
  plusieursFournisseurs: 'achat : plusieurs fournisseurs reconnus dans le libellé',
  factureAProuver: 'achat : facture ou avoir du fournisseur à prouver',
  autreExercice: 'achat : facture d\'un autre exercice dans le dossier',
  trop: 'achat : trop de factures ouvertes pour une affectation sûre',
  long: 'achat : recherche d\'affectation trop longue',
  aucune: 'achat : aucune facture candidate (aucune facture ni somme de factures égale au montant)',
  cite: 'achat : n° de facture cité dans le libellé différent de la facture du montant',
  plusieurs: 'achat : plusieurs affectations possibles',
  sansSolution: 'achat : aucune affectation où chaque débit du fournisseur reçoit ses factures',
  auraitPu: 'achat : facture qu\'un débit à prouver du même fournisseur aurait pu payer',
  // lot FCI-32-8 : facture (ou somme) du montant en base, ôtée du pool parce que son n° est cité par un autre débit ; {n} = n° lus
  vue: 'achat : facture {n} vue en base, lien à confirmer : numéro cité par un autre virement',
  vues: 'achat : plusieurs factures ou sommes de factures au montant : {n} vues en base, lien à confirmer : numéro cité par un autre virement',
  // lot FCI-32-5 : noms à voir du dossier des frais jugés tiers par tiers (fichier à voir = au mieux un tiers, jamais un débit)
  nomSansTiers: 'achat : fichier à voir sans tiers unique reconnu dans son nom (copie ou avoir possible de tout fournisseur)',
  nomFournisseur: 'achat : fichier à voir de ce fournisseur dans le dossier des frais (copie ou avoir possible)',
  tiersListe: 'achat : tiers hors fournisseurs {id} : papier rangé à l\'entrée frais (fichier à voir du dossier des frais), pas une facture de fournisseur des achats'
};

/** nom de fichier comparable aux motifs de config (minuscules, sans accents, espaces simples) */
const nomNet = (/** @type {string} */ n) => String(n || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
/** liste des tiers hors fournisseurs lisible : tableau d'{ id, motif (expression valide), source } ; sinon null */
function tiersLisibles(/** @type {any} */ l) {
  if (!Array.isArray(l)) return null;
  for (const t of l) { if (!t || typeof t.id !== 'string' || !t.id || typeof t.motif !== 'string' || !t.motif || typeof t.source !== 'string' || !t.source.trim()) return null; try { new RegExp(t.motif); } catch { return null; } }
  return /** @type {{ id: string, motif: string, source: string }[]} */ (l);
}
/**
 * Lot FCI-32-5 : noms à voir (dossier des frais) → fournisseurs à bloquer, tiers dits, ou tout bloquer. Un nom ne désigne un tiers que
 * s'il cite le motif d'UN seul tiers (fournisseur de l'entrée ou tiers listé) ; un n° du nom ne désigne jamais rien.
 * @param {string[] | null | undefined} noms @param {{ id: string, motif: string }[]} fournisseurs @param {any} liste
 * @returns {{ tout: boolean, bloques: Set<string>, tiers: Map<string, number> }}
 */
export function jugerNomsAVoir(noms, fournisseurs, liste) {
  const bloques = new Set(), tiers = new Map();
  if (Array.isArray(noms) && !noms.length) return { tout: false, bloques, tiers };
  const ts = tiersLisibles(liste);
  if (!Array.isArray(noms) || !ts) return { tout: true, bloques, tiers };
  for (const n of noms) {
    const t = nomNet(n), fs = fournisseurs.filter((f) => new RegExp(f.motif).test(t)), xs = ts.filter((x) => new RegExp(x.motif).test(t));
    if (fs.length + xs.length !== 1) return { tout: true, bloques: new Set(), tiers: new Map() };
    if (fs.length) bloques.add(fs[0].id); else tiers.set(xs[0].id, (tiers.get(xs[0].id) || 0) + 1);
  }
  return { tout: false, bloques, tiers };
}

export const empreinteTva = (/** @type {string | null | undefined} */ n) => (n ? createHash('sha256').update(String(n).replace(/\s/g, '').toUpperCase()).digest('hex') : null);
const simple = (/** @type {string} */ s) => String(s || '').replace(/[\s-]/g, '').toLowerCase();

/**
 * N° de facture cités dans un libellé net : n° d'une facture du fournisseur en mot entier, ou forme « facture|fact|fc [n°] XX123456 ».
 * @param {string} net @param {string[]} numeros
 */
export function numerosCites(net, numeros) {
  const t = String(net || ''), out = new Set(), connus = numeros.filter(Boolean).map(simple);
  for (const n of connus) if (new RegExp(`(^|[^a-z0-9])${n}([^a-z0-9]|$)`).test(t)) out.add(n);
  // forme « mot-clé + n° » : le mot-clé collé fait partie du n° quand un n° connu s'écrit ainsi (« fc250273 ») ; jamais compté deux fois
  for (const m of t.matchAll(/(?<![a-z])(facture|fact|fc)\s*(?:n[°o]\s*)?([a-z]{0,4}\d{6,8})(?!\d)/g)) {
    const colle = simple(m[1] + m[2]), seul = simple(m[2]);
    out.add(connus.includes(colle) ? colle : seul);
  }
  return out;
}

/**
 * @typedef {{ cle: string, numero: string | null, date: string | null, fournisseurTva: string | null, clientTva?: string | null, ttc: number | null,
 *   tva?: number | null, etiquette?: string | null, raisons?: string[], copie?: boolean, autreExercice?: boolean }} FactureAchat
 * @param {{ an: number, it: any[], pris: Set<number>, net: (l: string) => string,
 *   achats: { familles: number[], lu: boolean, complet: boolean, raison?: string | null, factures: FactureAchat[], nomsAVoir?: string[] | null } | null,
 *   cfg: { fournisseurs?: { id: string, motif: string, tva_sha256: string }[], tiers_hors_fournisseurs?: any, max_factures_combinaisons?: number, max_noeuds_combinaisons?: number } | null }} e
 *   nomsAVoir (lot FCI-32-5) : noms des fichiers à voir du dossier des frais ; null = noms inconnus (jeu rangé avant ce lot) ; absent = []
 * @returns {{ raisons: Map<number, string>, preuves: Map<number, string>, reliees: Set<number>, noeuds: Map<string, number>, dits: string[] }}
 *   noeuds : nœuds explorés par fournisseur (borne max_noeuds_combinaisons)
 */
export function jugerAchats({ an, it, pris, net, achats, cfg }) {
  /** @type {Map<number, string>} */ const raisons = new Map();
  /** @type {Map<number, string>} */ const preuves = new Map();
  /** @type {Set<number>} */ const reliees = new Set();
  /** @type {Map<string, number>} */ const noeuds = new Map();
  /** @type {string[]} */ const dits = [];
  if (!achats || !achats.familles || !achats.familles.length) return { raisons, preuves, reliees, noeuds, dits };
  const lignes = it.flatMap((x, i) => (achats.familles.includes(x.famille) && x.annee && !pris.has(i) ? [i] : []));
  /** @type {number[]} */ const debits = [];
  for (const i of lignes) if (it[i].montant >= 0) raisons.set(i, RAISONS_ACHATS.credit); else debits.push(i);
  if (!achats.lu) { for (const i of debits) raisons.set(i, RAISONS_ACHATS.absent); return { raisons, preuves, reliees, noeuds, dits }; }
  if (!achats.complet) { for (const i of debits) raisons.set(i, `${RAISONS_ACHATS.incomplet}${achats.raison ? ` (${achats.raison})` : ''}`); return { raisons, preuves, reliees, noeuds, dits }; }
  const fournisseurs = (cfg && cfg.fournisseurs) || [];
  // lot FCI-32-5 : noms à voir jugés tiers par tiers (grain le plus fin qui se prouve : un fichier ne désigne aucun débit)
  const nv = jugerNomsAVoir(achats.nomsAVoir === undefined ? [] : achats.nomsAVoir, fournisseurs, cfg ? cfg.tiers_hors_fournisseurs : undefined);
  if (nv.tout) { for (const i of debits) raisons.set(i, RAISONS_ACHATS.nomSansTiers); return { raisons, preuves, reliees, noeuds, dits }; }
  for (const [id, n] of nv.tiers) dits.push(`${n} fichier(s) à voir d'un tiers hors fournisseurs (${id}), rangé(s) à l'entrée frais : pas une facture de fournisseur des achats`);
  const tiersVus = (tiersLisibles(cfg ? cfg.tiers_hors_fournisseurs : null) || []).filter((t) => nv.tiers.has(t.id));
  const maxF = Number(cfg && cfg.max_factures_combinaisons) || 0, maxN = Number(cfg && cfg.max_noeuds_combinaisons) || 0;
  /** @type {Map<string, number[]>} */ const parF = new Map();
  for (const i of debits) {
    const t = net(it[i].libelle), fs = fournisseurs.filter((f) => new RegExp(f.motif).test(t));
    const tv = !fs.length ? tiersVus.filter((x) => new RegExp(x.motif).test(t)) : [];
    if (tv.length === 1) { raisons.set(i, RAISONS_ACHATS.tiersListe.replace('{id}', tv[0].id)); continue; }
    if (!fs.length) { raisons.set(i, RAISONS_ACHATS.fournisseur); continue; }
    if (fs.length > 1) { raisons.set(i, RAISONS_ACHATS.plusieursFournisseurs); continue; }
    if (nv.bloques.has(fs[0].id)) { raisons.set(i, RAISONS_ACHATS.nomFournisseur); continue; }
    parF.set(fs[0].id, [...(parF.get(fs[0].id) || []), i]);
  }
  for (const [id, ds] of parF) {
    const F = /** @type {any} */ (fournisseurs.find((f) => f.id === id));
    const compteur = { n: 0 };
    const r = jugerFournisseur({ an, it, net, debits: ds, factures: achats.factures.filter((f) => !f.copie && empreinteTva(f.fournisseurTva) === F.tva_sha256), maxF, maxN, compteur });
    noeuds.set(id, compteur.n);
    for (const [i, x] of r) if (typeof x === 'string') raisons.set(i, x); else { reliees.add(i); preuves.set(i, x.map((f) => f.cle).join(' ')); }
  }
  return { raisons, preuves, reliees, noeuds, dits };
}

/** lot FCI-32-8 : longueur maximale d'une raison lisible par le jeu TVA (compta/faits/ca3-entite.js) */
export const RAISON_MAX = 300;
/**
 * Lot FCI-32-8 : raison « vue en base » des factures de sommes égales au montant (chaque n° lu une fois, ordre de lecture :
 * localeCompare numérique, puis clé ; « FC9 » avant « FC10 ») ; une seule facture en tout = singulier ; liste coupée
 * (« et <k> autres ») si la raison dépasserait RAISON_MAX caractères.
 * @param {FactureAchat[][]} sommes
 */
export function raisonVue(sommes) {
  /** @type {Map<string, FactureAchat>} */ const parCle = new Map();
  for (const o of sommes) for (const f of o) parCle.set(f.cle, f);
  const fs = [...parCle.values()].sort((a, b) => String(a.numero).localeCompare(String(b.numero), undefined, { numeric: true }) || a.cle.localeCompare(b.cle));
  const ns = [...new Set(fs.map((f) => String(f.numero)))];
  if (fs.length === 1) return RAISONS_ACHATS.vue.replace('{n}', ns[0]);
  for (let k = ns.length; k >= 1; k--) {
    const liste = k === ns.length ? ns.join(', ') : `${ns.slice(0, k).join(', ')} et ${ns.length - k} autres`;
    const r = RAISONS_ACHATS.vues.replace('{n}', liste);
    if (r.length <= RAISON_MAX) return r;
  }
  return RAISONS_ACHATS.vues.replace('{n}', `${ns.length} factures`);
}

/**
 * Jugement des débits d'un fournisseur. Rend, par débit, la raison « à prouver » ou la liste des factures payées.
 * @param {{ an: number, it: any[], net: (l: string) => string, debits: number[], factures: FactureAchat[], maxF: number, maxN: number, compteur: { n: number } }} e
 * @returns {Map<number, string | FactureAchat[]>}
 */
function jugerFournisseur({ an, it, net, debits, factures, maxF, maxN, compteur }) {
  /** @type {Map<number, string | FactureAchat[]>} */ const out = new Map();
  const tous = (/** @type {string} */ r) => { for (const i of debits) out.set(i, r); return out; };
  if (factures.some((f) => f.autreExercice)) return tous(RAISONS_ACHATS.autreExercice);
  if (factures.some((f) => (f.raisons || []).length || f.etiquette !== 'facture')) return tous(RAISONS_ACHATS.factureAProuver);
  // une candidate au plus par n° (deux factures non copies du même n° portent déjà « n° en double » : jamais ici)
  const ouvertes = factures.filter((f) => f.clientTva && f.date && f.numero && f.ttc !== null && f.ttc > 0 && f.date >= `${an}-01-01` && f.date <= `${an}-12-31`)
    .sort((a, b) => /** @type {number} */ (a.ttc) - /** @type {number} */ (b.ttc) || String(a.date).localeCompare(String(b.date)) || a.cle.localeCompare(b.cle));
  if (maxF && ouvertes.length > maxF) return tous(RAISONS_ACHATS.trop);
  const trop = () => { compteur.n++; return maxN ? compteur.n > maxN : false; };
  const num = (/** @type {FactureAchat} */ f) => simple(/** @type {string} */ (f.numero));
  const numeros = factures.map((f) => String(f.numero || ''));
  /** @type {Map<number, Set<string>>} */ const cites = new Map(debits.map((i) => [i, numerosCites(net(it[i].libelle), numeros)]));
  const citeesAilleurs = (/** @type {number} */ i) => new Set(debits.filter((k) => k !== i).flatMap((k) => [.../** @type {Set<string>} */ (cites.get(k))]));
  /** sous-ensembles de « pool » de somme TTC exacte (pool trié par TTC croissant) ; null = borne de calcul dépassée */
  const sousEnsembles = (/** @type {FactureAchat[]} */ pool, /** @type {number} */ cible) => {
    /** @type {FactureAchat[][]} */ const res = []; let stop = false;
    const go = (/** @type {number} */ k, /** @type {number} */ reste, /** @type {FactureAchat[]} */ pris) => {
      if (stop) return;
      if (trop()) { stop = true; return; }
      if (reste === 0) { res.push([...pris]); return; }
      for (let j = k; j < pool.length; j++) { const t = /** @type {number} */ (pool[j].ttc); if (t > reste) break; pris.push(pool[j]); go(j + 1, reste - t, pris); pris.pop(); if (stop) return; }
    };
    go(0, cible, []);
    return stop ? null : res;
  };
  /** @type {Map<number, FactureAchat[][]>} */ const options = new Map();
  for (const i of debits) {
    const x = it[i], m = -x.montant, c = /** @type {Set<string>} */ (cites.get(i)), ailleurs = citeesAilleurs(i);
    const avant = ouvertes.filter((f) => /** @type {string} */ (f.date) <= x.date);
    const otee = (/** @type {FactureAchat} */ f) => ailleurs.has(num(f)) && !c.has(num(f));
    const pool = avant.filter((f) => !otee(f));
    const s = sousEnsembles(pool, m);
    if (s === null) return tous(RAISONS_ACHATS.long);
    if (!s.length) {
      // lot FCI-32-8 : pool sans somme au montant ; si citeesAilleurs a ôté une facture datée au plus tard du débit, même recherche
      // sans l'exclusion (mêmes factures que le point fixe « aurait pu payer »), dans la même borne de nœuds ; aucun lien
      const s2 = avant.some(otee) ? sousEnsembles(avant, m) : [];
      if (s2 === null) return tous(RAISONS_ACHATS.long);
      out.set(i, s2.length ? raisonVue(s2) : RAISONS_ACHATS.aucune);
      continue;
    }
    if (c.size) {
      const bons = s.filter((o) => o.length === c.size && o.every((f) => c.has(num(f))));
      if (!bons.length) { out.set(i, RAISONS_ACHATS.cite); continue; }
      options.set(i, bons);
    } else options.set(i, s);
  }
  // étape 2 : toutes les solutions sur les débits restants (ordre fixe par id : résultat indépendant de l'ordre des lignes)
  const restants = [...options.keys()].sort((a, b) => String(it[a].id).localeCompare(String(it[b].id)));
  /** @type {Map<number, Set<string>>} */ const vues = new Map(restants.map((i) => [i, new Set()]));
  /** @type {Map<string, FactureAchat[]>} */ const parCle = new Map();
  let solutions = 0, stop = false;
  const cleO = (/** @type {FactureAchat[]} */ o) => o.map((f) => f.cle).sort().join(' ');
  /** @type {FactureAchat[][]} */ const choix = [];
  const chercher = (/** @type {number} */ k, /** @type {Set<string>} */ prises) => {
    if (stop) return;
    if (trop()) { stop = true; return; }
    if (k === restants.length) { solutions++; restants.forEach((i, j) => { const c = cleO(choix[j]); /** @type {Set<string>} */ (vues.get(i)).add(c); parCle.set(c, choix[j]); }); return; }
    for (const o of /** @type {FactureAchat[][]} */ (options.get(restants[k]))) {
      if (o.some((f) => prises.has(f.cle))) continue;
      choix.push(o); chercher(k + 1, new Set([...prises, ...o.map((f) => f.cle)])); choix.pop();
      if (stop) return;
    }
  };
  chercher(0, new Set());
  if (stop) return tous(RAISONS_ACHATS.long);
  for (const i of restants) {
    const v = /** @type {Set<string>} */ (vues.get(i));
    if (!solutions) out.set(i, RAISONS_ACHATS.sansSolution);
    else if (v.size !== 1) out.set(i, RAISONS_ACHATS.plusieurs);
    else out.set(i, /** @type {FactureAchat[]} */ (parCle.get([...v][0])).slice().sort((a, b) => String(a.date).localeCompare(String(b.date)) || a.cle.localeCompare(b.cle)));
  }
  // « aurait pu payer » (point fixe) : facture d'un sous-ensemble de candidates de somme égale à un débit à prouver
  for (let change = true; change;) {
    change = false;
    /** @type {Set<string>} */ const auraient = new Set();
    for (const i of debits) {
      if (typeof out.get(i) !== 'string') continue;
      const x = it[i], s = sousEnsembles(ouvertes.filter((f) => /** @type {string} */ (f.date) <= x.date), -x.montant);
      if (s === null) return tous(RAISONS_ACHATS.long);
      for (const o of s) for (const f of o) auraient.add(f.cle);
    }
    for (const i of debits) {
      const v = out.get(i);
      if (typeof v !== 'string' && /** @type {FactureAchat[]} */ (v).some((f) => auraient.has(f.cle))) { out.set(i, RAISONS_ACHATS.auraitPu); change = true; }
    }
  }
  return out;
}
