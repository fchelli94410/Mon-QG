// Lot 29 : textes fictifs au format des pages lues par compta/preuves/liasse-pages.js (aucun montant réel : dépôt public).
const pad = (/** @type {string} */ s, /** @type {number} */ n) => s.padEnd(n);

/** accusé de dépôt EDI-TDFC fictif (format « Synthèse de la déclaration ») @param {number} an @param {string} depot JJ/MM/AAAA */
export function accuseFictif(an, depot, { positif = true, regime = 'IR', formulaires = ['SUIV39C', '2031', '2033A', '2033B', '2033C', '2033D', '2033E'] } = {}) {
  return [
    'DECLARANT FICTIF (000)',
    '                                    Synthèse de la déclaration',
    'Informations générales',
    `  Période de               du 01/01/${an} au 31/12/${an}                     Nom abrégé du dossier    FICTIF`,
    `  Régime fiscal                RS                 Catégorie fiscale             BI                 Régime d'imposition        ${regime}`,
    'Etapes de traitement',
    `   1                    ${depot} 11:25:15       Dépôt de l'interchange sur le portail (ADS)`,
    `   2                    ${depot} 11:26:49       Anomalie non bloquante (ACS)`,
    `   6                    ${depot} 12:10:22       ${positif ? 'Compte-rendu du destinataire positif avec anomalie non bloquante (ARS)' : 'Compte-rendu du destinataire négatif (ARS)'}`,
    'Formulaires',
    ...formulaires.map((f) => `  ${pad(f, 30)}Formulaire ${f}`),
  ].join('\n');
}

/** page 39 C fictive : lettres A à H, colonne Total en dernier @param {Record<string, string>} v */
export function page39C(v) {
  return [' Etat de suivi des amortissements', '  (article 39 C, II-1 et 2 du CGI)', `${pad('', 30)}Total`,
    ...['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map((L) => `${pad('   ligne', 44)}${L}${v[L] ? `${v[L].padStart(60)}${v[L].padStart(29)}` : ''}`)].join('\n');
}

/** page 2033-A fictive (actif en lignes de codes, passif en colonnes N / N-1, renvois) @param {any} o */
export function page2033A(o) {
  const ac = (/** @type {string} */ lib, /** @type {string} */ c1, /** @type {string} */ b, /** @type {string} */ c2, /** @type {string} */ am, /** @type {string} */ net = '') => `${pad(lib, 70)}${c1}${b ? `   ${b} ${c2}` : `   ${c2}`}${am ? `   ${am}` : ''}${net ? `   ${net}` : ''}`;
  const pa = (/** @type {string} */ lib, /** @type {string} */ c, /** @type {string} */ n, /** @type {string} */ n1) => `${pad(lib, 150)}${c}${n.padStart(35)}${n1.padStart(30)}`;
  return [
    `${pad('', 100)}BILAN SIMPLIFIE   DGFiP N° 2033-A-SD 2026`,
    `${pad('', 170)}Exercice N clos le         Exercice N-1 clos le`,
    ac('Immobilisations corporelles*', '028', o.brut, '030', o.amort, o.net),
    `${pad('Immobilisations financières*', 70)}040   042`,
    ac('Total I (5)', '044', o.brut, '048', o.amort, o.net),
    `${pad('Disponibilités', 70)}084   ${o.dispo ? `${o.dispo}   ` : ''}086`,
    `${pad('Total II', 70)}096   098`,
    ac('Total général (I + II)', '110', o.brut, '112', o.amort, o.net),
    `${pad('', 172)}Exercice N                  Exercice N-1`,
    pa('Capital individuel *', '120', o.capital, '10'),
    pa('Résultat de l\'exercice', '136', o.resultat, '(5)'),
    pa('Total I', '142', o.total1, '5'),
    pa('Emprunts et dettes assimilées', '156', o.emprunts, '20'),
    pa('Fournisseurs et comptes rattachés *', '166', o.fourn, ''),
    pa('Total III', '176', o.total3, '20'),
    pa('Total général (I + II + III)', '180', o.total, '25'),
    `${pad('(1)', 60)}193${pad('', 40)}(4)       Dont dettes à plus d'un an     195     ${o.plusUnAn || ''}`,
    `${pad('(2)', 60)}197${pad('', 40)}ou créées au cours de l'exercice *   182     ${o.acquis || ''}`,
    `${pad('(3)', 60)}199${pad('', 40)}cédées au cours de l'exercice *     184`,
  ].join('\n');
}
