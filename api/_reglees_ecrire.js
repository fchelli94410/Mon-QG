// 04/12 (Franck : « contrat Cleerz : je l'assume », redit pendant 1 mois sans effet) : ce que Franck dit réglé ou assumé, à l'oral,
// est écrit dans le registre OneDrive « Points réglés.json » de l'année (outil point_regle) ; etat_lmnp ne le redemande plus jamais.
// Ajout seulement, jamais d'effacement ; une lecture en échec refuse l'écriture (sinon le PUT effacerait le registre).
import { g, cheminApi } from './_jsonsur.js';
import { reglesChemin, oublierCaches } from './_lmnp.js';
import { ajouterEntree } from './_reglees.js';

export async function noterPointRegle(at, an, e) {
  const chemin = reglesChemin(an);
  const lu = await g(at, cheminApi(chemin) + ':/content');
  if (lu !== null && !Array.isArray(lu)) throw new Error('« Points réglés.json » est illisible : rien n\'est enregistré.');
  const r = ajouterEntree(lu || [], { ...e, statut: 'regle' });
  if (r.erreurs) return { erreur: r.erreurs.join(' ; ') };
  if (r.doublon) return { ok: true, deja: r.doublon };
  const p = await fetch(`https://graph.microsoft.com/v1.0${cheminApi(chemin)}:/content`, { method: 'PUT', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' }, body: JSON.stringify(r.registre, null, 1) });
  if (!p.ok) throw new Error('OneDrive a refusé (' + p.status + ')');
  oublierCaches(an, r.registre); // 04/12 (audit LMNP-M11) : le point noté vaut tout de suite (écran, etat_lmnp, questions)
  return { ok: true, ajoute: r.ajoute, registre: chemin };
}
