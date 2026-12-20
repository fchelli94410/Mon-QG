// Lot base 2 (21/12/2026) : range le FEC du cabinet de l'exercice en faits (compta/faits/fec.js) par api/_faits.js, sur
// demande du robot « Comptes intermédiaires » (POST /api/compta?op=fecfaits&an=AAAA). Lu une fois, rangé en bloc :
// si le jeu actif vient déjà du même fichier (id + date de modification OneDrive), rien n'est téléchargé ni écrit.
// Réponse en comptes seulement (aucun montant : journal public des robots).
import { creerFaits, stockageQgEtat } from './_faits.js';
import { faitsDuFec, jeuDuFec, VERSION_FEC } from '../compta/faits/fec.js';
import { choisirFec, telechargerItem } from './_compta_intermediaires.js';

/**
 * @param {string} at jeton OneDrive @param {number} an
 * @param {{ faits?: ReturnType<typeof creerFaits>, choisir?: typeof choisirFec, telecharger?: typeof telechargerItem, maintenant?: Date }} [d]
 */
export async function rangerFec(at, an, d = {}) {
  if (!Number.isInteger(an) || an < 2000) throw new Error('année illisible');
  const t0 = Date.now();
  const faits = d.faits || creerFaits(stockageQgEtat());
  const f = await (d.choisir || choisirFec)(at, an);
  if (!f) return { ok: false, erreur: 'FEC de l\'année absent du dossier des échanges comptables' };
  const actif = await faits.jeuActif('fec', an);
  const v = actif && actif.valeur;
  if (v && v.version_code === VERSION_FEC && v.fichier && v.fichier.id === f.id && f.modifie && v.fichier.modifie === f.modifie) {
    return { ok: true, deja: true, lignes: v.lignes, telecharge: false, ecrites: 0, ms: Date.now() - t0 };
  }
  const octets = await (d.telecharger || telechargerItem)(at, f.id);
  const { doc, faits: lignes } = faitsDuFec({ octets, nom: f.nom, id: f.id, modifie: f.modifie });
  // § 7.7 : document sans aucun fait = étape non tenue, rien n'est écrit (le robot le compte bloquant)
  if (!lignes.length) return { ok: false, erreur: 'FEC sans aucune ligne d\'écriture : étape non tenue, rien écrit' };
  // FEC équilibré (total débit = total crédit) : sinon une colonne est mal lue, rien n'est écrit
  const sommes = lignes.reduce((t, [, v]) => [t[0] + v.champs.debit, t[1] + v.champs.credit], [0, 0]);
  if (sommes[0] !== sommes[1]) return { ok: false, erreur: 'FEC déséquilibré (total débit différent du total crédit) : rien écrit' };
  const { jeu, fin } = jeuDuFec(an, doc, lignes, f, d.maintenant || new Date());
  // même jeu déjà actif (fichier re-déposé à l'identique) : aucune nouvelle fin
  // même contenu déjà rangé sous un autre nom ou une autre date : le doc d'origine reste (ajout seul), le fichier lu est dans le jeu
  const docDeja = (await faits.lire([doc[0]])).has(doc[0]);
  const paires = [...(docDeja ? [] : [doc]), ...lignes, jeu, ...(actif && actif.cle === jeu[0] ? [] : [fin])];
  const r = await faits.ajouter(paires);
  return { ok: true, deja: false, lignes: lignes.length, telecharge: true, ecrites: r.ecrites, dejaEcrites: r.deja, ms: Date.now() - t0 };
}
