// Lot FCI-78-achats-1 (29/12/2026, fiche docs/lancements/LOT-FCI-78-achats-1.json) : factures d'achat du jeu actif de l'entrée « achats »
// (lecteur facture-recue, familles reliées à la banque) pour le journal des achats (compta/faits/achats-journal.js). Réutilise
// achatsControles (même jeu, mêmes contrôles que le lien des débits et la TVA) et lui ajoute, pour chaque facture, ses lignes imprimées
// (libellé, HT, période « clôturant au ») tirées des faits déjà lus par achatsControles : aucune 2e lecture de la base, aucun fichier relu.
// Rend aussi la clé du jeu (sources du journal) et les fournisseurs de l'entrée (n° de TVA en empreinte). null : entité sans entrée.
import { achatsControles, entreesDe, LECTEURS } from './_compta_faits_documents.js';

/**
 * @param {number} an @param {string} entite @param {any} faits accès aux faits (api/_faits.js creerFaits)
 * @returns {Promise<any | null>}
 */
export async function achatsJournal(an, entite, faits) {
  const e = entreesDe(entite).find((x) => x.lecteur === 'facture-recue' && Array.isArray(x.familles) && x.familles.length);
  if (!e) return null;
  /** @type {any} */ let actif = null;
  /** @type {Map<string, any[]>} */ const lus = new Map();
  const vue = Object.assign(Object.create(faits), {
    jeuActif: async (/** @type {string} */ nom, /** @type {number} */ a) => (actif = await faits.jeuActif(nom, a)),
    faitsDuDoc: async (/** @type {string} */ type, /** @type {string} */ doc) => { const r = await faits.faitsDuDoc(type, doc); lus.set(doc, r); return r; }
  });
  const r = await achatsControles(an, entite, vue);
  if (!r) return null;
  const L = LECTEURS[e.lecteur], docs = /** @type {any[]} */ ((actif && actif.valeur && actif.valeur.docs) || []);
  const factures = r.factures.map((f) => {
    const x = docs.find((d) => d.doc === f.doc), rows = lus.get(f.doc);
    const lu = x && rows ? L.lecture(rows.filter((/** @type {any} */ [, y]) => y.texte_sha === x.texte_sha)) : null;
    return { ...f, lignes: lu && lu.cle === f.cle ? lu.lignes : null };
  });
  return { ...r, factures, cle: r.lu && actif ? actif.cle : null, fournisseurs: e.fournisseurs || [] };
}
