// Lot C2-2a2-y : page inventée commune aux tests du juge de la 2033-D (cadres II, III, IV vides, mise en page de la plaquette).
export /** cadres II, III, IV vides de la 2033-D, même mise en page que la plaquette */
const CADRES_II_IV_VIDES = [`   II         DÉFICITS REPORTABLES`, `${' '.repeat(1)}Déficits restant à reporter (1)`.padEnd(128) + '982',
  `${' '.repeat(64)}982`.padEnd(128) + '982', ' Déficits transférés de plein droit',
  `${' '.repeat(65)}bis                  Nombre d’opérations sur l’exercice ter`, ' Déficits imputés'.padEnd(128) + '983',
  ' Déficits reportables'.padEnd(128) + '984', ' Déficits de l\'exercice'.padEnd(128) + '860', ' Total des déficits restant à reporter'.padEnd(128) + '870',
  '  III         DIVERS', ' Primes et cotisations'.padEnd(156) + '381', '                    dont Madelin (154 bis du CGI)'.padEnd(128) + '325',
  '                    dont plans d’épargne retraite'.padEnd(128) + '327', ...['374', '378', '399', '398', '397'].map((k) => ' Montant divers'.padEnd(156) + k),
  '  IV TRAVAILLEURS INDÉPENDANTS', ' Sommes à réintégrer'.padEnd(156) + '690', ' Sommes à déduire'.padEnd(156) + '691',
  ' Revenu brut social négatif'.padEnd(128) + '692', ' Revenu brut social positif'.padEnd(156) + '693'].join('\n');

/** cadres I-B et I-C vides, même mise en page que la plaquette (colonne C à x = 96, numéros 1 à 7 à x = 97) */
export const CADRE_IB_VIDE = [`${' '.repeat(96)}C               NON DÉDUCTIBLES POUR L'ASSIETTE DE L'IMPÔT`,
  ...[['681', '683'], ['700', '705'], ['710', '715'], ['720', '725'], ['730', '735'], ['740', '745'], ['750', '755'], ['760', '765']].map(([a, b], n) => `   Poste ${a}`.padEnd(65) + b + (n ? `${' '.repeat(97 - 65 - b.length)}${n}` : '')),
  `${' '.repeat(22)}TOTAL 770`.padEnd(65) + `775${' '.repeat(29)}Total à reporter ligne 322 du tableau n° 2033-B      780`].join('\n');
