// 04/12 (Franck : « contrat Cleerz : je l'assume », redit pendant 1 mois sans effet) : ce que Franck dit réglé ou assumé, à l'oral,
// est écrit dans le registre OneDrive « Points réglés.json » de l'année (outil point_regle) ; etat_lmnp ne le redemande plus jamais.
// Ajout seulement, jamais d'effacement ; une lecture en échec refuse l'écriture (sinon le PUT effacerait le registre).
import { g, cheminApi } from './_jsonsur.js';
import { reglesChemin, oublierCaches } from './_lmnp.js';
import { ajouterEntree } from './_reglees.js';
import { enFile } from './_porte.js';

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

// D215 (15/12/2026, règle de Franck : l'appli se règle sans passer par Claude) : plusieurs points réglés d'un coup (un bouton de
// l'écran = un point par mois), une seule lecture et une seule écriture du registre ; même règle : ajout seulement.
/** @param {any} at @param {number} an @param {any[]} entrees */
export async function noterPointsRegles(at, an, entrees) {
  const chemin = reglesChemin(an);
  return enFile(`regles|${chemin}`, () => noterDansFile(at, an, chemin, entrees)); // relecture D215 : deux clics rapprochés ne perdent rien
}
async function noterDansFile(at, an, chemin, entrees) {
  const lu = await g(at, cheminApi(chemin) + ':/content');
  if (lu !== null && !Array.isArray(lu)) throw new Error('« Points réglés.json » est illisible : rien n\'est enregistré.');
  let registre = lu || []; const ajoutes = [], deja = [];
  for (const e of entrees) {
    const r = ajouterEntree(registre, { ...e, statut: 'regle' });
    if (r.erreurs) return { erreur: r.erreurs.join(' ; ') };
    if (r.doublon) deja.push(r.doublon); else { registre = r.registre; ajoutes.push(r.ajoute); }
  }
  if (!ajoutes.length) return { ok: true, deja };
  const p = await fetch(`https://graph.microsoft.com/v1.0${cheminApi(chemin)}:/content`, { method: 'PUT', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' }, body: JSON.stringify(registre, null, 1) });
  if (!p.ok) throw new Error('OneDrive a refusé (' + p.status + ')');
  oublierCaches(an, registre);
  return { ok: true, ajoutes: ajoutes.length, deja, registre: chemin };
}
