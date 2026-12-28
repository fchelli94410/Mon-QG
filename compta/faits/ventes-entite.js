// Lot FCI-31d-2 (21/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-31d.md v2.1 « 31d-2 », relu « pro ») : famille 12
// (encaissements de ventes) ↔ factures émises contrôlées (jeu « documents-<e>-ventes », lot 31d-1, api/_compta_faits_documents.js
// ventesControlees). Règles indépendantes de l'ordre des lignes, aucun lien par le montant seul :
// - étape A : n° imprimé sur la ligne (motif fermé) = n° d'une seule facture lue et contrôlée, datée au plus tard le jour de la ligne,
//   dont le client est imprimé en mots entiers dans le libellé ; Σ des lignes A d'une facture ≤ TTC (sinon toutes « dépasse le TTC ») ;
// - étape B : ligne SANS n° reliée seulement si un seul client est imprimé, qu'une seule facture de ce client déjà reliée par A a un
//   reste dû (TTC − Σ A) égal au centime au montant, et que cette facture n'a qu'une seule ligne B candidate ;
// - facture contrôlée de l'exercice non soldée par une ligne reliée = liste « reste dû » (créance au 31/12 ou encaissement non relié,
//   jamais tranché ici) : jamais de perte, d'avoir ni de dépréciation supposés.
// Lot FCI-72a (fiche docs/lancements/LOT-FCI-72a.json, avis « pro ») : n° imprimé porté par plusieurs factures lues = version payée.
//   Les lignes qui citent ce n° sont groupées par client imprimé (un seul client des versions en mots entiers, sinon « double ») ;
//   une version est candidate si le lecteur lui a posé au moins « n° en double » ou « doublon possible » et aucune autre raison
//   bloquante, si son client est celui du groupe et si elle est datée au plus tard le jour de chaque ligne du groupe ; le groupe est
//   relié à la seule candidate dont le TTC égale au centime la somme de ses lignes ; zéro ou plusieurs : « double » comme avant.
//   Le montant vient de la facture lue ; le paiement ne fait que désigner la version.

import { RAISONS_FACTURES } from './facture-emise.js';

/** raisons du lecteur qu'une version payée peut lever (lot FCI-72a) */
export const RAISONS_VERSION = [RAISONS_FACTURES.double, RAISONS_FACTURES.doublon];
/** version qu'un paiement peut désigner : au moins une raison de version, aucune autre @param {{ raisons?: string[] }} f */
export const versionPossible = (f) => Array.isArray(f.raisons) && f.raisons.length > 0 && f.raisons.every((r) => RAISONS_VERSION.includes(r));

export const RAISONS_VENTES = {
  sansNumero: 'vente : encaissement sans n° de facture (aucune facture du client reliée par son n° à ce reste dû)',
  sansFacture: 'vente : n° sans facture lue',
  plusieurs: 'vente : plusieurs n° de facture imprimés',
  double: 'vente : n° en double (plusieurs factures lues de ce n°)',
  facture: 'vente : facture du n° à prouver',
  client: 'vente : client du libellé ≠ client de la facture',
  apres: 'vente : facture datée après l\'encaissement',
  depasse: 'vente : dépasse le TTC (somme des encaissements du n° supérieure au TTC imprimé)',
  qualifier: 'vente : encaissement à qualifier (pas de facture du client)',
  clientNonLu: 'vente : client non lu (plusieurs clients imprimés)',
  reste: 'vente : montant différent du reste dû de la facture du client reliée par son n°',
  candidats: 'vente : plusieurs factures ou plusieurs encaissements candidats',
  debit: 'vente : débit (seuls les encaissements cherchent leur facture)',
  // lot FCI-32-5 : étape C
  vue: 'vente : facture {n} vue en base, lien à confirmer : {condition}',
  impossible: 'lien par client et TTC impossible',
  creance: 'vente : reste dû non soldé par une ligne reliée (créance au 31/12, ou encaissement de l\'exercice non relié : à prouver ; ni perte, ni avoir, ni dépréciation supposés)'
};

/** texte comparable : minuscules sans accents, tout ce qui n'est ni lettre ni chiffre devient un espace */
const mots = (/** @type {string} */ s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const contient = (/** @type {string} */ texte, /** @type {string} */ m) => !!m && ` ${texte} `.includes(` ${m} `);

/**
 * N° de facture imprimés sur un libellé NET (minuscules, sans accents) : après « fact », « facture » (avec « numero » ou « n° »
 * permis), coupure chiffre → « fact » permise ; ou après « f » / « fci » isolés (lettres collées après le n° permises) ; n° de 3 à
 * 6 chiffres non suivi d'un chiffre, d'un point ou d'une virgule ; une année 1900-2099 après « f » / « fci » n'est pas un n°.
 * @param {string} net @returns {string[]}
 */
export function numerosImprimes(net) {
  const t = String(net || ''), out = new Set();
  for (const m of t.matchAll(/(?<![a-z])fact(?:ure)?\s*(?:numero\s*|n[°o]\s*)?(\d{3,6})(?![\d.,])/g)) out.add(m[1]);
  for (const m of t.matchAll(/(?<![a-z0-9])(?:fci|f)\s?(\d{3,6})(?![\d.,])/g)) if (!/^(19|20)\d\d$/.test(m[1])) out.add(m[1]);
  return [...out];
}

// Lot FCI-32-6, reprise de FCI-32-5 (fiche docs/lancements/LOT-FCI-32-6.json, avis « pro ») : étape C, après A et B (jugée sur leur état seulement) : encaissement
//   SANS n°, un seul client imprimé, relié à une facture seulement si, pour ce client, une seule facture (toutes comptées : sans n°, bloquées)
//   non touchée par A ou B a ce TTC au centime, aucune autre ligne de crédit non reliée à ce montant (nom du client ou non, n° refusé par A compris), la facture
//   est datée au plus tard le jour de l'encaissement, sa seule raison bloquante possible est « n° en double » avec un autre client, et le
//   compte auxiliaire du client au FEC de l'exercice précédent (aux_lib, jamais le 411 collectif) est lu avec un solde 0 (lettrage non rangé :
//   jamais refait). Jeu des factures incomplet, ou facture sans TTC ou client lu : aucune étape C. Sinon « facture … vue en base, lien à confirmer ».
const CONDITIONS_C = {
  plusieursFactures: 'plusieurs factures du client à ce TTC',
  plusieursEncaissements: 'plusieurs encaissements du client à ce montant',
  // relecture 2 du 28/12/2026 (GRAVE 1) : autre ligne de crédit au même montant sans le nom du client (n° imprimé, refusée par A, autre famille…)
  plusieursSansNom: 'plusieurs encaissements à ce montant (une autre ligne de crédit non reliée, sans le nom du client)',
  // relecture du 28/12/2026 (GRAVE 1) : unicité côté factures aussi sur les restes dus (facture déjà touchée par A ou B)
  restes: 'autre facture du client avec un reste dû égal au montant',
  candidatsB: 'plusieurs factures ou plusieurs encaissements candidats à l\'étape B',
  apres: 'facture datée après l\'encaissement',
  double: 'n° en double avec une facture candidate ou du même client',
  nonLues: 'pièces de l\'exercice précédent du client non lues',
  lettrage: 'lettrage de l\'exercice précédent non rangé (solde du client non nul)'
};

/**
 * Lot FCI-32-5 : solde de chaque compte auxiliaire client (411) au FEC de l'exercice précédent = somme débit − crédit de ses lignes lues ;
 * aucun lettrage (non rangé). Montant illisible : non lu (jamais un 0 créé).
 * Lot FCI-32-6 (avis avant code, MOYEN 2) : autres comptes clients (41 hors 411 : 416, 418, 4191…) lus aussi, jamais comptés dans le solde :
 * compte auxiliaire dont la somme débit − crédit sur ces comptes est non nulle = « ouvert » (le client n'est pas lu : jamais un 0 tiré
 * d'une lecture partielle) ; ligne de ces comptes sans compte auxiliaire : rattachable à aucun client, FEC non lu pour tous.
 * @param {{ compte_fec: string, champs: { aux_num?: string | null, aux_lib?: string | null, debit: number, credit: number } }[] | null} faits
 * @returns {{ lu: boolean, comptes: { aux: string, auxLib: string | null, solde: number }[], ouverts?: { aux: string, auxLib: string | null }[] }}
 */
export function soldesClientsN1(faits) {
  if (!Array.isArray(faits)) return { lu: false, comptes: [] };
  /** @type {Map<string, { aux: string, auxLib: string | null, solde: number }>} */ const m = new Map();
  /** @type {Map<string, { aux: string, auxLib: string | null, solde: number }>} */ const hors = new Map(); // lot FCI-32-6 : 41 hors 411
  for (const f of faits) {
    const c = String(f.compte_fec || ''), cl = c.startsWith('411');
    if (!cl && !c.startsWith('41')) continue;
    if (!f.champs || !f.champs.aux_num) return { lu: false, comptes: [] }; // relecture du 28/12/2026 (MOYEN 2) : ligne rattachable à aucun client
    const d = f.champs.debit, k = f.champs.credit;
    if (!Number.isInteger(d) || !Number.isInteger(k)) return { lu: false, comptes: [] };
    const t = cl ? m : hors, a = String(f.champs.aux_num), x = t.get(a) || { aux: a, auxLib: null, solde: 0 };
    if (!x.auxLib && f.champs.aux_lib) x.auxLib = String(f.champs.aux_lib);
    x.solde += d - k; t.set(a, x);
  }
  const ouverts = [...hors.values()].filter((x) => x.solde !== 0).map(({ aux, auxLib }) => ({ aux, auxLib })).sort((a, b) => a.aux.localeCompare(b.aux));
  return { lu: true, comptes: [...m.values()].sort((a, b) => a.aux.localeCompare(b.aux)), ouverts };
}

/**
 * @param {{ an: number, it: any[], pris: Set<number>, net: (l: string) => string,
 *   ventes: { cle: string, numero: string, date: string | null, client: string | null, ttc: number | null, aProuver: string | null, raisons?: string[] }[],
 *   etapeC?: { manque: string[], factures: { cle: string, numero: string | null, date: string | null, client: string | null, ttc: number | null, raisons: string[] }[], fecN1: { lu: boolean, comptes: { aux?: string, auxLib: string | null, solde: number }[], ouverts?: { aux: string, auxLib: string | null }[] } } | null }} e
 *   etapeC (lot FCI-32-5) : toutes les factures émises du jeu (api/_compta_faits_documents.js ventesEtapeC) et soldes clients N-1 ; absent = pas d'étape C
 * @returns {{ raisons: Map<number, string>, preuves: Map<number, string>, reliees: Set<number>, sansLigne: { cle: string, doc: string, raison: string, restant: number }[] }}
 */
export function jugerVentes({ an, it, pris, net, ventes, etapeC = null }) {
  /** @type {Map<number, string>} */ const raisons = new Map();
  /** @type {Map<number, string>} */ const preuves = new Map();
  const v = ventes.map((f) => ({ ...f, mots: mots(f.client || '') }));
  /** @type {Map<string, number[]>} */ const parFacture = new Map();
  /** @type {number[]} */ const sansNumero = [];
  /** @type {Map<string, number[]>} */ const versions = new Map(); // lot FCI-72a : n° + client → lignes
  // étape A
  for (const [i, x] of it.entries()) {
    if (x.famille !== 12 || !x.annee || pris.has(i)) continue;
    if (x.montant <= 0) { raisons.set(i, RAISONS_VENTES.debit); continue; }
    const nos = numerosImprimes(net(x.libelle));
    if (!nos.length) { sansNumero.push(i); continue; }
    if (nos.length > 1) { raisons.set(i, RAISONS_VENTES.plusieurs); continue; }
    const fs = v.filter((f) => f.numero === nos[0]);
    if (!fs.length) { raisons.set(i, `${RAISONS_VENTES.sansFacture} (n° ${nos[0]})`); continue; }
    if (fs.length > 1) { // lot FCI-72a : groupe (n°, client imprimé), jugé après toutes les lignes
      const cl = [...new Set(fs.filter((f) => f.mots && contient(mots(x.libelle), f.mots)).map((f) => f.mots))];
      if (cl.length !== 1) { raisons.set(i, RAISONS_VENTES.double); continue; }
      const k = `${nos[0]}\u0000${cl[0]}`; versions.set(k, [...(versions.get(k) || []), i]); continue;
    }
    const f = fs[0];
    if (f.aProuver) { raisons.set(i, `${RAISONS_VENTES.facture} (${f.aProuver})`); continue; }
    if (!contient(mots(x.libelle), f.mots)) { raisons.set(i, RAISONS_VENTES.client); continue; }
    if (!f.date || f.date > x.date) { raisons.set(i, RAISONS_VENTES.apres); continue; }
    parFacture.set(f.cle, [...(parFacture.get(f.cle) || []), i]);
  }
  for (const [k, lignes] of versions) { // lot FCI-72a : version payée d'un n° porté par plusieurs factures
    const [no, cl] = k.split('\u0000'), somme = lignes.reduce((t, i) => t + it[i].montant, 0);
    const bons = v.filter((f) => f.numero === no && f.mots === cl && versionPossible(f) && f.date && lignes.every((i) => /** @type {string} */ (f.date) <= it[i].date) && f.ttc === somme);
    if (bons.length !== 1 || parFacture.has(bons[0].cle)) { for (const i of lignes) raisons.set(i, RAISONS_VENTES.double); continue; }
    parFacture.set(bons[0].cle, lignes);
  }
  /** @type {Set<number>} */ const reliees = new Set();
  /** @type {Map<string, number>} */ const encaisse = new Map();
  for (const [cle, lignes] of parFacture) {
    const f = /** @type {any} */ (v.find((y) => y.cle === cle)), somme = lignes.reduce((s, i) => s + it[i].montant, 0);
    if (f.ttc === null || somme > f.ttc) { for (const i of lignes) raisons.set(i, RAISONS_VENTES.depasse); continue; }
    encaisse.set(cle, somme);
    for (const i of lignes) { reliees.add(i); preuves.set(i, cle); }
  }
  // étape B : sur le reste dû après A seulement (jamais après une autre ligne B : indépendant de l'ordre)
  /** @type {Map<number, any>} */ const candB = new Map();
  /** @type {Map<string, number>} */ const nbB = new Map();
  for (const i of sansNumero) {
    const x = it[i], texte = mots(x.libelle);
    const clients = [...new Set(v.filter((f) => f.mots && contient(texte, f.mots)).map((f) => f.mots))];
    if (!clients.length) { raisons.set(i, RAISONS_VENTES.qualifier); continue; }
    if (clients.length > 1) { raisons.set(i, RAISONS_VENTES.clientNonLu); continue; }
    const duClient = v.filter((f) => f.mots === clients[0] && encaisse.has(f.cle) && f.date && f.date <= x.date);
    if (!duClient.length) { raisons.set(i, RAISONS_VENTES.sansNumero); continue; }
    const bons = duClient.filter((f) => /** @type {number} */ (f.ttc) - /** @type {number} */ (encaisse.get(f.cle)) === x.montant);
    for (const f of bons) nbB.set(f.cle, (nbB.get(f.cle) || 0) + 1);
    if (bons.length > 1) { raisons.set(i, RAISONS_VENTES.candidats); continue; }
    if (!bons.length) { raisons.set(i, RAISONS_VENTES.reste); continue; }
    candB.set(i, bons[0]);
  }
  for (const [i, f] of candB) {
    if (/** @type {number} */ (nbB.get(f.cle)) > 1) { raisons.set(i, RAISONS_VENTES.candidats); continue; }
    reliees.add(i); preuves.set(i, f.cle); encaisse.set(f.cle, /** @type {number} */ (encaisse.get(f.cle)) + it[i].montant);
  }
  if (etapeC) etapeCVentes({ it, pris, net, sansNumero, raisons, preuves, reliees, encaisse, touchees: new Set([...parFacture.keys(), ...encaisse.keys()]), etapeC });
  // créances au 31/12 : factures contrôlées de l'exercice non soldées par les lignes reliées
  const sansLigne = v.filter((f) => !f.aProuver && f.ttc !== null && String(f.date).startsWith(`${an}-`) && (f.ttc - (encaisse.get(f.cle) || 0)) > 0)
    .map((f) => ({ cle: f.cle, doc: f.cle, raison: RAISONS_VENTES.creance, restant: /** @type {number} */ (f.ttc) - (encaisse.get(f.cle) || 0) }));
  return { raisons, preuves, reliees, sansLigne };
}

/**
 * Lot FCI-32-5 : étape C (voir CONDITIONS_C). Décide sur l'état après A et B (touchees, reliees) ; les liens C ne changent aucune autre ligne C.
 * @param {{ it: any[], pris: Set<number>, net: (l: string) => string, sansNumero: number[], raisons: Map<number, string>, preuves: Map<number, string>, reliees: Set<number>,
 *   encaisse: Map<string, number>, touchees: Set<string>, etapeC: NonNullable<Parameters<typeof jugerVentes>[0]['etapeC']> }} e
 */
function etapeCVentes({ it, pris, net, sansNumero, raisons, preuves, reliees, encaisse, touchees, etapeC }) {
  const toutes = (etapeC.factures || []).map((f) => ({ ...f, mots: mots(f.client || '') }));
  const manque = [...(etapeC.manque || []), ...(toutes.some((f) => f.ttc === null || f.ttc === undefined || !f.mots) ? ['facture émise sans TTC ou client lu'] : [])];
  const avantC = new Set(reliees);
  // relecture 2 du 28/12/2026 (GRAVE 1) : concurrente = TOUTE ligne de crédit (toutes familles, de l'exercice ou non) non reliée sans ambiguïté
  //   (ni par A ou B, ni « pris » avant : virement interne apparié…), qu'elle imprime ou non le nom du client, le n° d'une facture, ou rien
  const libre = (/** @type {number} */ k) => it[k].montant > 0 && !avantC.has(k) && !pris.has(k);
  /** @type {[number, any][]} */ const liens = [];
  for (const i of sansNumero) {
    if (avantC.has(i)) continue;
    const x = it[i], texte = mots(net(x.libelle));
    const clients = [...new Set(toutes.filter((f) => f.mots && contient(texte, f.mots)).map((f) => f.mots))];
    if (clients.length !== 1) continue;
    const cl = clients[0], cands = toutes.filter((f) => f.mots === cl && f.ttc === x.montant && !touchees.has(f.cle));
    if (!cands.length) continue; // aucune facture « vue » : raison actuelle
    const avant = raisons.get(i) || RAISONS_VENTES.sansNumero;
    if (manque.length) { raisons.set(i, `${avant} ; ${RAISONS_VENTES.impossible} : ${manque.join(', ')}`); continue; }
    // relecture du 28/12/2026 (GRAVE 1) : facture du client déjà touchée par A ou B dont le reste dû (TTC − encaissé) égale le montant,
    // quelle que soit sa date (acompte possible) : autre destination possible, donc aucun lien
    const restes = toutes.filter((f) => f.mots === cl && touchees.has(f.cle) && typeof f.ttc === 'number' && f.ttc - (encaisse.get(f.cle) || 0) === x.montant);
    const vue = (/** @type {string} */ condition) => raisons.set(i, RAISONS_VENTES.vue.replace('{n}', [...cands, ...restes].map((f) => f.numero || 'sans n° lu').join(', ')).replace('{condition}', condition));
    if (avant === RAISONS_VENTES.candidats) { vue(CONDITIONS_C.candidatsB); continue; }
    if (cands.length > 1) { vue(CONDITIONS_C.plusieursFactures); continue; }
    if (restes.length) { vue(CONDITIONS_C.restes); continue; }
    const autres = it.filter((y, k) => k !== i && libre(k) && y.montant === x.montant);
    if (autres.length) { vue(autres.some((y) => contient(mots(net(y.libelle)), cl)) ? CONDITIONS_C.plusieursEncaissements : CONDITIONS_C.plusieursSansNom); continue; }
    const f = cands[0], bloq = (f.raisons || []).filter((r) => r !== RAISONS_FACTURES.ordre), autre = bloq.find((r) => r !== RAISONS_FACTURES.double);
    if (autre) { vue(autre); continue; } // dont « sans date » du lot FCI-72b (posée par marquerSansDate dans ventesEtapeC)
    if (bloq.length && toutes.some((g) => g.cle !== f.cle && g.numero === f.numero && g.mots === cl)) { vue(CONDITIONS_C.double); continue; }
    if (!f.date || f.date > x.date) { vue(f.date ? CONDITIONS_C.apres : RAISONS_FACTURES.date); continue; }
    const n1 = etapeC.fecN1 || { lu: false, comptes: [] }, comptes = n1.lu ? n1.comptes.filter((c) => mots(c.auxLib || '') === cl) : [];
    if (comptes.length !== 1) { vue(CONDITIONS_C.nonLues); continue; }
    // lot FCI-32-6 (MOYEN 2) : pièce ouverte au 416, 418, 4191… du même compte auxiliaire ou du même client lu : client non lu
    if ((n1.ouverts || []).some((o) => o.aux === comptes[0].aux || mots(o.auxLib || '') === cl)) { vue(CONDITIONS_C.nonLues); continue; }
    if (comptes[0].solde !== 0) { vue(CONDITIONS_C.lettrage); continue; }
    liens.push([i, f]);
  }
  for (const [i, f] of liens) { raisons.delete(i); reliees.add(i); preuves.set(i, f.cle); encaisse.set(f.cle, (encaisse.get(f.cle) || 0) + it[i].montant); }
}
