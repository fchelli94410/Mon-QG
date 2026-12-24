// Étape 72 : config/lmnp.json tel qu'il est écrit (motifs en texte, sans la compilation de api/_config.js), jeu privé posé et repères vides gardés.
// Seule lecture directe de ce fichier, de config/decisions-ecarts.json, du nom des liasses déposées et des parts de config/fin-lmnp.json : les robots et compta/preuves passent par ici. Copie propre : le fichier partagé n'est jamais modifié.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { garder, poser, siLu } from './_prive.js';

const req = createRequire(import.meta.url);
export const LMNP_BRUT = garder('lmnp.json', structuredClone(poser('lmnp.json', req('../config/lmnp.json'))));
/** Liasses déposées : le nom du document porte celui d'une personne (lot 72g). Seule lecture de ce champ ; les prêts, publics, se lisent dans le fichier. */
export const LIASSES_BRUT = garder('liasses-deposees.json', structuredClone(poser('liasses-deposees.json', req('../config/liasses-deposees.json'))));
/** Tableau des immobilisations du cabinet (lot 25) et son empreinte, rangée avec les calculs : un tableau changé les refait. */
export const IMMOS_LMNP = siLu(() => LMNP_BRUT.immobilisations || null);
export const EMPREINTE_IMMOS = siLu(() => createHash('sha256').update(JSON.stringify(IMMOS_LMNP)).digest('hex'));
/** Lot 24 : décisions d'expert sur les écarts (règle, source, montants au centime). Jeu absent : arrêt à la lecture, jamais « aucune décision ». */
export const DECISIONS_ECARTS = siLu(() => garder('decisions-ecarts.json', poser('decisions-ecarts.json', req('../config/decisions-ecarts.json'))).decisions);
/** Sociétés, texte brut (cases de collecte, écran des sites) : seul le lien personnel de l'écran est gardé (lot 72h). */
export const GESTION_BRUT = garder('gestion.json', structuredClone(poser('gestion.json', req('../config/gestion.json'))));
/** Parts d'un avis de taxe foncière commun (valeurs lues sur les avis, lot 72i). Seule lecture de « biens_a_part » ; les autres blocs, publics, se lisent dans le fichier. */
export const FIN_LMNP_BRUT = garder('fin-lmnp.json', structuredClone(poser('fin-lmnp.json', req('../config/fin-lmnp.json'))));
