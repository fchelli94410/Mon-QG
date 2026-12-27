// Lot ouverture-source-1 : lit en base, en lecture seule, ce qu'il faut pour citer la source des ouvertures de banque
// (compta/preuves/ouverture-source.js). Une lecture ratée remonte à l'appelant. Rangé avec le journal de la location meublée,
// rubrique « ouverture_banque » (lot ouverture-source-2, api/_compta_journal_lmnp.js).
import { rest, comptesDe } from './_compta_journal.js';
import { configReleves, nomJeu } from './_compta_faits_releves.js';
import { VERSION_LECTEUR } from '../compta/preuves/releves.js';
import { docsOuverture, ouvertureSource } from '../compta/preuves/ouverture-source.js';

/** opérations d'un relevé avec leur page, version du lecteur en vigueur @param {string} sha @param {(c: string) => Promise<any>} base */
async function lignesDuReleve(sha, base) {
  const out = [];
  for (let o = 0; ; o += 1000) {
    const p = await base(`compta_lignes?releve=eq.${sha}&version_lecteur=eq.${encodeURIComponent(VERSION_LECTEUR)}&select=page,rang,date_op,montant&order=rang&limit=1000&offset=${o}`);
    if (!Array.isArray(p)) throw new Error('opérations du relevé illisibles');
    // opération vide : illisible pour ce compte (« inconnue »), jamais une panne qui empêche de ranger le journal
    out.push(...p.map((l) => ({ page: l?.page ?? null, rang: Number(l?.rang), date: String(l?.date_op), montant: l?.montant == null ? NaN : Number(l.montant) })));
    if (p.length < 1000) return out;
  }
}

/**
 * @param {any} faits dépôt des faits (creerFaits) @param {number} an
 * @param {{ base?: (c: string) => Promise<any>, comptes?: any[], entite?: string }} [d]
 */
export async function ouvertureSourceDe(faits, an, { base = rest, entite = 'LMNP', comptes = comptesDe(entite) } = {}) {
  const nom = nomJeu(entite), [actif, avant] = await Promise.all([faits.jeuActif(nom, an), faits.jeuActif(nom, an - 1)]);
  const jeu = actif && actif.valeur, voulus = docsOuverture(an, jeu).filter((d) => /^doc:[0-9a-f]{64}:[^:]+$/.test(d));
  const docs = voulus.length ? await faits.lire(voulus) : new Map();
  const [parFaits, parLignes] = await Promise.all([Promise.all(voulus.map((d) => faits.faitsDuDoc('releve', d))), Promise.all(voulus.map((d) => lignesDuReleve(d.split(':')[1], base)))]);
  return ouvertureSource(an, { cle: actif ? actif.cle : null, jeu, precedent: avant && avant.valeur, config: configReleves(comptes), docs, faits: new Map(voulus.map((d, i) => [d, parFaits[i]])), lignes: new Map(voulus.map((d, i) => [d.split(':')[1], parLignes[i]])) });
}
