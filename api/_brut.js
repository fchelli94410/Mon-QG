// Étape 72 : config/lmnp.json tel qu'il est écrit (motifs en texte, sans la compilation de api/_config.js), jeu privé posé et repères vides gardés.
// Seule lecture directe de ce fichier, et de config/decisions-ecarts.json : les robots et compta/preuves passent par ici. Copie propre : le fichier partagé n'est jamais modifié.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { garder, poser, siLu } from './_prive.js';

const req = createRequire(import.meta.url);
export const LMNP_BRUT = garder('lmnp.json', structuredClone(poser('lmnp.json', req('../config/lmnp.json'))));
/** Tableau des immobilisations du cabinet (lot 25) et son empreinte, rangée avec les calculs : un tableau changé les refait. */
export const IMMOS_LMNP = siLu(() => LMNP_BRUT.immobilisations || null);
export const EMPREINTE_IMMOS = siLu(() => createHash('sha256').update(JSON.stringify(IMMOS_LMNP)).digest('hex'));
/** Lot 24 : décisions d'expert sur les écarts (règle, source, montants au centime). Jeu absent : arrêt à la lecture, jamais « aucune décision ». */
export const DECISIONS_ECARTS = siLu(() => garder('decisions-ecarts.json', poser('decisions-ecarts.json', req('../config/decisions-ecarts.json'))).decisions);
