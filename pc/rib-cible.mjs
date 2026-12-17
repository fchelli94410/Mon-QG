// D395 (17/12/2026, « go » écrit de Franck) : avant d'ouvrir un site pour un changement de RIB, le robot du PC demande à l'appli
// le compte cible du fournisseur (api/_rib_cibles.js, calculé depuis le classement compta et les règles sourcées de config/).
// Cible sans compte ou sans source = refus : le site n'est pas ouvert. Jamais de liste tenue à la main ici.
//   node pc/rib-cible.mjs --fournisseur="Canal+" --pointage="<chemin du Pointage bancaire.json>"
// Sortie : la cible (compte, banque, source) ; code 1 = refus, avec la raison.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { reglagesCibles, cibleFournisseur, cibleAutorisee } from '../api/_rib_cibles.js';
import { cleMarchand } from '../api/_marchands.js';

const plat = (/** @type {any} */ s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Lignes du pointage (fichier { lignes } ou tableau) de ce fournisseur : même clé marchand que l'appli. @param {any} pointage @param {string} fournisseur */
export function lignesDe(pointage, fournisseur) {
  const lignes = Array.isArray(pointage) ? pointage : (pointage && pointage.lignes) || [];
  // même clé marchand seulement (jamais « contient » : « free » attraperait « FREENOW ») ; la règle tranchée se lit sur le nom donné
  const cle = cleMarchand(fournisseur) || plat(fournisseur);
  return lignes.filter((/** @type {any} */ l) => l && (l.marchand || cleMarchand(l.libelle)) === cle);
}

/** Cible autorisée ou erreur (pour tout script du PC qui ouvre un site de changement de RIB). @param {string} fournisseur @param {any} pointage @param {any} [R] */
export function exigerCible(fournisseur, pointage, R = reglagesCibles()) {
  const c = cibleFournisseur(fournisseur, lignesDe(pointage, fournisseur), R);
  if (!cibleAutorisee(c)) throw new Error(`Site de « ${fournisseur} » pas ouvert : cible sans source (${c.raison || 'inconnue'})`);
  return c;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const arg = (/** @type {string} */ n) => (process.argv.find((a) => a.startsWith(`--${n}=`)) || '').slice(n.length + 3);
  const fournisseur = arg('fournisseur'), chemin = arg('pointage');
  if (!fournisseur || !chemin) { console.error('Usage : node pc/rib-cible.mjs --fournisseur="…" --pointage="…json"'); process.exit(2); }
  try {
    const c = exigerCible(fournisseur, JSON.parse(fs.readFileSync(chemin, 'utf8')));
    console.log(`Cible ${fournisseur} : ${c.banque} (${c.compte}), ${c.entite}${c.bien ? ' ' + c.bien : ''}\nSource : ${c.source}`);
  } catch (e) { console.error(String(/** @type {any} */ (e).message || e)); process.exit(1); }
}
