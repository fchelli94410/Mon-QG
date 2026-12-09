// Mon QG — lot 6 de la refonte : les 3 pages du lot, rangées pour jour.js (un seul import, branchements minimes).
// Pour chaque page : le titre, la vue du cœur à lire (`source`), le rendu, le squelette (jamais un faux 0 pendant la lecture)
// et les gestes. « À savoir » lit la vue « jour » (mêmes alertes que la ligne bleue de l'accueil) ; les deux autres ont leur vue
// (api/_coeur/reponsesVue.js, api/_coeur/faitSeulVue.js).
import { pageReponses, squeletteReponses, brancherReponses, squelette6 } from './reponses.js?v=1';
import { pageFaitSeul, squeletteFaitSeul, brancherFaitSeul } from './faitseul.js?v=1';
import { aSavoir, brancherASavoir } from './asavoir.js?v=1';

export const PAGES6 = {
  reponses: { titre: 'Réponses prêtes', source: 'reponses', classe: 'reponses6', page: pageReponses, squelette: squeletteReponses, brancher: brancherReponses },
  faitseul: { titre: 'Fait tout seul', source: 'faitseul', classe: 'faitseul6', page: pageFaitSeul, squelette: squeletteFaitSeul, brancher: brancherFaitSeul },
  asavoir: { titre: 'À savoir', source: 'jour', classe: 'asavoir6', page: aSavoir, squelette: () => squelette6('asavoir6', 130), brancher: brancherASavoir }
};
