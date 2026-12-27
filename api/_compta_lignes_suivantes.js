// Lot A24g (action 24) : lignes de banque des cinq premiers mois de l'année suivante (paiements du 1er trimestre, et assez
// de recul pour voir un second débit), comptes de l'entité, version du lecteur en vigueur (lecture
// seule de compta_lignes, montants en centimes). Une panne lève : l'appelant n'affirme rien.
import { rest, comptesDe } from './_compta_journal.js';
import { VERSION_LECTEUR } from '../compta/preuves/releves.js';
import { createRequire } from 'node:module';

// lot A77g6a-1 : fin de la fenêtre lue (mois-jour), réglage partagé avec la preuve de la recherche des dettes
const req = createRequire(import.meta.url);
const FENETRE = String(req('../config/fin-lmnp.json').dettes_cloture.recherche.fenetre_banque);

/** @param {number} an exercice clos @param {{ entite?: string, base?: (c: string) => Promise<any> }} [d] @returns {Promise<{ id: string, compte: string, date: string, montant: number, libelle: string }[]>} */
export async function lignesSuivantes(an, { entite = 'LMNP', base = rest } = {}) {
  const v = encodeURIComponent(VERSION_LECTEUR), comptes = comptesDe(entite).map((c) => c.id).join(','), out = [];
  if (!comptes) return [];
  for (let o = 0; ; o += 1000) {
    const p = await base(`compta_lignes?version_lecteur=eq.${v}&compte=in.(${comptes})&date_op=gte.${an + 1}-01-01&date_op=lte.${an + 1}-${FENETRE}&select=id,compte,date_op,montant,libelle&order=id&limit=1000&offset=${o}`);
    if (!Array.isArray(p)) throw new Error('lignes de banque illisibles');
    out.push(...p.map((l) => ({ id: String(l.id), compte: String(l.compte), date: String(l.date_op), montant: Number(l.montant), libelle: String(l.libelle || '') })));
    if (p.length < 1000) return out;
  }
}
