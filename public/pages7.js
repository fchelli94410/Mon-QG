// Mon QG — lot 7 de la refonte : les pages du lot, rangées comme celles du lot 6 (public/pages6.js) pour jour.js.
// « Idées » (revue une fois par mois, IDE1, C76) lit la vue « idees » du cœur ; « Réglages » (ECR20) lit seulement l'appareil
// (vue « reglages » : la date du jour). Pas de brief du soir ni de série (décision de Franck du 09/12).
import { appliquerReglages } from './accueil.js?v=11';
import { pageIdees, squeletteIdees, brancherIdees } from './idees.js?v=1';
import { pageReglages, squeletteReglages, brancherReglages } from './reglages-ecran.js?v=1';

export const PAGES7 = {
  idees: { titre: 'Idées', source: 'idees', classe: 'idees7', page: (d) => pageIdees(d), squelette: squeletteIdees, brancher: brancherIdees },
  reglages: { titre: 'Réglages', source: 'reglages', classe: 'reglages7', page: (d) => pageReglages(d), squelette: squeletteReglages,
    brancher: (racine, o) => brancherReglages(racine, { appliquer: () => appliquerReglages(), quandChange: () => o.reglagesChanges?.() }) }
};
