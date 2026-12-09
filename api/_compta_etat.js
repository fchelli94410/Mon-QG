// Page /compta (D47, maquettes validées par Franck le 09/12) : état d'une entité, lu en direct par le même moteur que
// les outils MCP etat_lmnp / etat_gestion. Lecture seule, rien n'est calculé ici. La liste des entités vient des réglages.
import { anValide } from './_lmnp.js';

/** @param {any} req @param {any} res @param {{send: Function, guard: Function}} o */
export async function opComptaEtat(req, res, { send, guard }) {
  if (!guard(req, res)) return;
  const q = new URL(req.url, 'http://x').searchParams;
  const s = String(q.get('s') || 'lmnp');
  const { SOCIETES_TENUES: ST, IDS_SOCIETES: IDS } = await import('./_config.js');
  if (s === 'liste') return send(res, 200, { entites: [{ id: 'lmnp', nom: 'Location meublée' }, ...ST.map((x) => ({ id: x.id, nom: x.nom })), { id: 'perso', nom: 'Perso' }] });
  if (s !== 'lmnp' && s !== 'perso' && !IDS.includes(s)) return send(res, 400, { erreur: 'entité inconnue' });
  if (q.get('an') != null && !anValide(q.get('an'))) return send(res, 400, { erreur: 'année illisible' });
  // Copie datée de la dernière lecture réussie (D43, D50) : renvoyée tout de suite, la relecture en direct (OneDrive, lente) suit.
  const ce = await import('./_copie_ecran.js');
  const cle = ce.cleCopie('compta', s, q.get('an') || '');
  if (q.get('copie') === '1') return send(res, 200, await ce.copieLue(cle));
  try {
    const { OUTILS } = await import('./_outils_notes.js');
    const outil = OUTILS.find((o) => o.name === (s === 'lmnp' ? 'etat_lmnp' : 'etat_gestion'));
    if (!outil) return send(res, 500, { erreur: 'outil introuvable' });
    const an = q.get('an') ? Number(q.get('an')) : undefined;
    const d = await /** @type {any} */ (outil).run(s === 'lmnp' ? { an } : { societe: s, an });
    if (d && !d.erreur && !d.depuisCache) await ce.copieGardee(cle, d); // gardée pour l'ouverture suivante
    return send(res, d && d.erreur ? 400 : 200, d);
  } catch (e) { console.warn('compta-etat', /** @type {Error} */ (e).message); return send(res, 500, { erreur: /** @type {Error} */ (e).message }); }
}
