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

/**
 * @param {{ an: number, it: any[], pris: Set<number>, net: (l: string) => string,
 *   ventes: { cle: string, numero: string, date: string | null, client: string | null, ttc: number | null, aProuver: string | null, raisons?: string[] }[] }} e
 * @returns {{ raisons: Map<number, string>, preuves: Map<number, string>, reliees: Set<number>, sansLigne: { cle: string, doc: string, raison: string, restant: number }[] }}
 */
export function jugerVentes({ an, it, pris, net, ventes }) {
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
  // créances au 31/12 : factures contrôlées de l'exercice non soldées par les lignes reliées
  const sansLigne = v.filter((f) => !f.aProuver && f.ttc !== null && String(f.date).startsWith(`${an}-`) && (f.ttc - (encaisse.get(f.cle) || 0)) > 0)
    .map((f) => ({ cle: f.cle, doc: f.cle, raison: RAISONS_VENTES.creance, restant: /** @type {number} */ (f.ttc) - (encaisse.get(f.cle) || 0) }));
  return { raisons, preuves, reliees, sansLigne };
}
