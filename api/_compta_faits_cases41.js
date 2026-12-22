// Action 41c (21/12/2026, feuille de route refaire-zero, section D) : jeu « cases41 » de l'exercice (compta/faits/cases41.js),
// sur demande du robot « Journal de banque » (POST /api/compta?op=avisfaits&an=AAAA&sorte=cases41, compta/preuves/avis.mjs).
// Aucune lecture de document : jeux actifs « declaration », « ifu », « avis » (exercice et an passé), « f2044 » + lignes du journal de
// banque de l'exercice et de l'année suivante (tous les comptes suivis). Jeu identique au jeu actif = rien écrit.
// Réponse en comptes seulement (journal public du robot) : aucun montant, aucun nom.
import { createRequire } from 'node:module';
import { creerFaits, stockageQgEtat } from './_faits.js';
import { jeuCases41 } from '../compta/faits/cases41.js';
import { SUIVIS, rest } from './_compta_journal.js';
import { VERSION_LECTEUR } from '../compta/preuves/releves.js';

const req = createRequire(import.meta.url);

/** lignes de l'exercice ET de l'année suivante (avance de janvier N+1) de tous les comptes suivis ; aucun compte suivi = null */
export async function lignesBanqueAn(/** @type {number} */ an, base = rest) {
  const ids = SUIVIS.comptes.map((/** @type {any} */ c) => c.id), v = encodeURIComponent(VERSION_LECTEUR), out = [];
  if (!ids.length) return null;
  for (let o = 0; ; o += 1000) {
    const p = (await base(`compta_lignes?version_lecteur=eq.${v}&compte=in.(${ids.join(',')})&date_op=gte.${an}-01-01&date_op=lte.${an + 1}-12-31&select=compte,releve,rang,date_op,montant,libelle&order=id&limit=1000&offset=${o}`)) || [];
    out.push(...p.map((/** @type {any} */ l) => ({ id: `${l.compte}|${l.releve}|${l.rang}`, date: l.date_op, montant: Number(l.montant), libelle: l.libelle })));
    if (p.length < 1000) break;
  }
  return out;
}

/**
 * @param {number} an
 * @param {{ faits?: ReturnType<typeof creerFaits>, banque?: (an: number) => Promise<any[] | null>, perso?: any, maintenant?: Date }} [d]
 */
export async function jugerCases41(an, d = {}) {
  if (!Number.isInteger(an) || an < 2000) throw new Error('année illisible');
  const t0 = Date.now();
  const perso = d.perso || req('../config/perso.json'), p = perso.papiersFiscaux || {};
  const regles = p.cases41, connues = (p.declaration && p.declaration.actions && p.declaration.actions['41']) || [];
  if (!regles || !regles.pas || !regles.avance) return { ok: false, erreur: 'réglages papiersFiscaux.cases41 absents (config/perso.json)' };
  const faits = d.faits || creerFaits(stockageQgEtat());
  const [decl, ifu, avis, avisAvant, f2044, actif, banque] = await Promise.all([faits.jeuActif('declaration', an), faits.jeuActif('ifu', an), faits.jeuActif('avis', an), faits.jeuActif('avis', an - 1), faits.jeuActif('f2044', an), faits.jeuActif('cases41', an), (d.banque || lignesBanqueAn)(an)]);
  const val = (/** @type {any} */ j) => (j && j.valeur) || null;
  // action 41c3 : comptes détenus hors de France, années de détention lues (config/perso.json, liste fermée avec sa source)
  const ce = p.comptesEtranger;
  const etranger = ce && Array.isArray(ce.comptes) && Array.isArray(ce.etablies) ? { etablies: ce.etablies.map(String), comptes: ce.comptes.map((/** @type {any} */ x) => ({ id: String(x.id), motif: String(x.motif), annees: (x.annees || []).map(String), pays: x.pays && typeof x.pays === 'object' ? Object.fromEntries(Object.entries(x.pays).map(([y, c]) => [String(y), String(c)])) : {} })) } : null;
  const { jeu, fin } = jeuCases41(an, { decl: val(decl), ifu: val(ifu), avis: val(avis), avisAvant: val(avisAvant), f2044: val(f2044), etranger, banque, regles, connues }, d.maintenant || new Date());
  const c = jeu[1].compteurs, deja = !!(actif && actif.cle === jeu[0]);
  const ecrites = deja ? 0 : (await faits.ajouter([jeu, fin])).ecrites;
  return { ok: true, deja, cases: c.cases, justes: c.justes, ecarts: c.ecarts, aProuver: c.a_prouver, complet: jeu[1].complet, ecrites, ms: Date.now() - t0 };
}
