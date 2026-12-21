// Lot 31 (21/12/2026) : rapprochement des identifiants de bien, commun à chercher_base (api/_compta_base.js) et au jeu « nuits »
// (compta/faits/nuits.js). « saint-maurice » = « saintmaurice » = « Saint Maurice » : config/intermediaires.json écrit les biens
// avec un tiret, config/lmnp.json sans. Aucune table de correspondance : seule l'écriture (accents, casse, ponctuation) est ignorée.
const plat = (/** @type {any} */ x) => String(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
/** même bien, à l'écriture près @param {any} x @param {any} y */
export const memeBien = (x, y) => x != null && y != null && plat(x) !== '' && plat(x) === plat(y);
