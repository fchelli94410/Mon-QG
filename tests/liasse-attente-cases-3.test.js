// Lot liasse-attente-cases-3 (30/12/2026, fiche docs/lancements/LOT-liasse-attente-cases-3.json) : règle 2 de Franck (28/12/2026), un
// papier manquant ne bloque la fin d'aucune étape. Quatorze cases du groupe G3 du tri des 82 bloquantes passent « en attente d'un papier
// nommé » ; neuf restent bloquantes. Les raisons sont rendues par le vrai code (casesEntite, lignesCadreB, deficitsEntite, réglages),
// jamais recopiées. Données inventées. Aucun montant, statut ni calcul changé : seulement la liste fermée config/liasse-attente.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { compterEtape38, decouperRaison, verifierAttente, LIASSE_ATTENTE } from '../compta/faits/liasse-etape38.js';
import { casesEntite, VERSION_LIASSE_ENTITE } from '../compta/faits/liasse-entite.js';
import { lignesCadreB } from '../compta/faits/lignes-cadre-b.js';
import { deficitsEntite } from '../compta/faits/deficits-entite.js';
import { LIASSE_IS } from '../api/_config.js';
const req = createRequire(import.meta.url);

const AN = 2029; // inventé
const A = (/** @type {string} */ k) => `2033-A|${k}`, B = (/** @type {string} */ k) => `2033-B|${k}`, D = (/** @type {string} */ k) => `2033-D|${k}`;
const E = (/** @type {string} */ k) => `2033-E|${k}`, F = (/** @type {string} */ k) => `2065|${k}`;
const NOUVEAUX = ['P-PORTEFEUILLE', 'P-CREDIT-BAIL', 'P-IMMOS-VEHICULES', 'P-CI-OUTREMER', 'P-2033D-N1', 'P-CFE', 'P-DSN', 'P-GROUPE', 'P-PROD-IMMO', 'P-KBIS-A-JOUR'];
const papierDe = (/** @type {string} */ id) => /** @type {any} */ (LIASSE_ATTENTE.papiers.find((p) => p.id === id));
const contexteDe = (/** @type {string} */ id) => /** @type {any} */ (LIASSE_ATTENTE.contextes.find((c) => c.id === id));

/**
 * Journal inventé, équilibré, banque au solde contrôlé. forme : « aucun » (aucun compte 50 ou 27), « rangé » (compte 50 du cabinet rangé
 * sous un autre compte de l'appli), « les deux » (compte 50 au journal et au grand livre), « charges » (impôt en partie pris, comptes 401, 411).
 * Plaquette inventée : 249, 251, 318, 322 imprimées à 0 (comparaison « égal à la plaquette »).
 */
const calculer = (/** @type {string} */ forme) => {
  /** @type {Record<string, any>} */ const bal = { '101300': { debit: 0, credit: 100000, solde: -100000, statut: 'prouve' }, '512000': { debit: 100000, credit: 0, solde: 100000, statut: 'prouve' } }; // inventé
  /** @type {any[]} */ let ecritures = [];
  if (forme === 'les deux') { bal['503900'] = { debit: 100000, credit: 0, solde: 100000, statut: 'prouve' }; bal['512000'] = { debit: 0, credit: 0, solde: 0, statut: 'prouve' }; } // inventé
  if (forme === 'charges') {
    bal['512000'] = { debit: 90000, credit: 0, solde: 90000, statut: 'prouve' }; bal['635800'] = { debit: 10000, credit: 0, solde: 10000, statut: 'prouve' }; // inventé
    bal['401000'] = { debit: 0, credit: 3000, solde: -3000, statut: 'prouve' }; bal['411000'] = { debit: 3000, credit: 0, solde: 3000, statut: 'prouve' }; // inventé
    ecritures = [{ num: 'OD1', source: 'notaire-correction-1', origine: 'od', lignes: [{ compte: '635800', debit: 4000, credit: 0 }, { compte: '512000', debit: 0, credit: 4000 }] }, // inventé
      { num: 'BQ1', source: 'banque', lignes: [{ compte: '635800', debit: 6000, credit: 0 }, { compte: '512000', debit: 0, credit: 6000 }] }]; // inventé
  }
  const gl = Object.entries(bal).filter(([, b]) => b.debit || b.credit).map(([n, b]) => ({ gl: n, gl_debit: b.debit, gl_credit: b.credit }));
  if (forme === 'rangé') gl[1] = { gl: '503900', gl_debit: 100000, gl_credit: 0, appli: ['512000'] }; // inventé
  const j = { balance: bal, statuts: [], controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: '512000', date: `${AN}-12-31`, egal: true }] }, ecritures, comparaison: { lignes: gl } }; // inventé
  const liasse = { cases: Object.fromEntries(['249', '251', '318', '322'].map((k) => [B(k), { etat: 'imprime', centimes: 0 }])) }; // inventé
  const R = casesEntite({ an: AN, cfg: { comptes: { '512000': {} }, comptes_a_prouver: {}, alternatives: {} }, journal: j, liasse, regles: LIASSE_IS, corrections: { lignes: lignesCadreB({ journal: j }) } }); // inventé
  return { R, j };
};
const AUCUN = calculer('aucun'), RANGE = calculer('rangé'), DEUX = calculer('les deux'), CHARGES = calculer('charges');
// 982 : plaquette de l'exercice précédent rangée, ligne 870 lue « illisible » (deficits-entite.js, chemin du texte « non lue, illisible ou absente »)
const deficits = (/** @type {any} */ n1) => deficitsEntite({ an: AN, cases: AUCUN.R.cases, n1, journal: AUCUN.j, fisc: req('../config/fiscalite.json').reportDeficitsIS, global: [], reprisAnnees: [AN], transferts: null });
const R982 = deficits({ cases: { [D('870')]: { etat: 'illisible', centimes: null } }, a_prouver: [] })[D('982')];
const R982_SANS = deficits(null)[D('982')];

const raison = (/** @type {any} */ R, /** @type {string} */ id) => /** @type {string} */ (R.cases[id].raison);
const seule = (/** @type {string} */ id, /** @type {string} */ r, statut = 'a-prouver') => compterEtape38({ [id]: { statut, raison: r } }, { cases: [{ formulaire: id.split('|')[0], case: id.split('|')[1] }] });
const etat = (/** @type {any} */ e) => (e.bloquantes ? 'bloquante' : e.en_attente ? 'attente' : 'juste');

/** les 14 cases gardées : raison rendue par le vrai code → papiers attendus */
const GARDEES = [
  [B('248'), raison(RANGE.R, B('248')), ['P-PORTEFEUILLE']],
  [B('248'), raison(DEUX.R, B('248')), ['P-PORTEFEUILLE']],
  [B('249'), raison(AUCUN.R, B('249')), ['P-CREDIT-BAIL']],
  [B('251'), raison(AUCUN.R, B('251')), ['P-CREDIT-BAIL']],
  [B('318'), raison(AUCUN.R, B('318')), ['P-IMMOS-VEHICULES']],
  [B('322'), raison(AUCUN.R, B('322')), ['P-PROVISIONS-ND']],
  [F('C4-outremer'), raison(AUCUN.R, F('C4-outremer')), ['P-CI-OUTREMER']],
  [D('982'), /** @type {string} */ (R982.raison), ['P-2033D-N1']],
  [E('020'), raison(AUCUN.R, E('020')), ['P-CFE']],
  [E('024'), raison(AUCUN.R, E('024')), ['P-CFE']],
  [E('160'), raison(AUCUN.R, E('160')), ['P-CFE']],
  [E('023'), raison(AUCUN.R, E('023')), ['P-DSN']],
  [E('026'), raison(AUCUN.R, E('026')), ['P-GROUPE']],
  [E('128'), raison(AUCUN.R, E('128')), ['P-PROD-IMMO']],
  [E('186'), raison(AUCUN.R, E('186')), ['P-KBIS-A-JOUR']]
];

test('la3-0 : vraie liste chargée, version liasse-attente-11, dix papiers ajoutés, aucun P-ECHEANCES ni P-AVIS-TAXES ; liasse liasse-entite-45', () => {
  assert.doesNotThrow(() => verifierAttente(req('../config/liasse-attente.json')));
  assert.equal(LIASSE_ATTENTE.version, 'liasse-attente-11');
  assert.equal(VERSION_LIASSE_ENTITE, 'liasse-entite-45');
  for (const id of NOUVEAUX) assert.ok(papierDe(id), id);
  assert.equal(LIASSE_ATTENTE.papiers.length, 36); // 26 (liasse-attente-9) + 10
  for (const id of ['P-ECHEANCES', 'P-ECHEANCIER', 'P-AVIS-TAXES']) assert.ok(!papierDe(id), id);
  assert.equal(AUCUN.R.compteur.etape38.liste, 'liasse-attente-11');
});

test('la3-1 (bloquant) : chaque papier nouveau ou élargi nomme son alternative négative et son texte officiel ; 982 et C4 : papier présent, lecteur à corriger', () => {
  for (const id of [...NOUVEAUX, 'P-PROVISIONS-ND']) {
    const p = papierDe(id).papier;
    assert.match(p, /, ou déclaration du dirigeant (?:qu'|que )/u, `${id} : alternative négative « déclaration du dirigeant » absente`);
    assert.match(p, /\((?:CGI art\. \d+|BOI-)[^)]*\)$/u, `${id} : texte officiel absent`);
  }
  assert.match(papierDe('P-PROVISIONS-ND').papier, /ou déclaration du dirigeant qu'aucune provision ni dépréciation n'est dotée \(CGI art\. 39-1-5°, 39 A et 39 B\)$/u);
  assert.match(papierDe('P-KBIS-A-JOUR').papier, /Kbis à jour/u);
  assert.match(papierDe('P-2033D-N1').papier, /Kbis à jour/u);
  assert.match(papierDe('P-IMMOS-VEHICULES').papier, /grand livre de l'exercice/u);
  assert.match(papierDe('P-CREDIT-BAIL').papier, /CGI art\. 239 sexies et 39-10/u);
  // 982 : le papier existe (plaquette précédente rangée, ligne 870 illisible) : jamais « absent »
  assert.match(papierDe('P-2033D-N1').papier, /plaquette de l'exercice précédent rangée, ligne 870 de la 2033-D à relire : lecteur à corriger/u);
  assert.doesNotMatch(papierDe('P-2033D-N1').papier, /absent|manque|non rangé/iu);
  // MOYEN 2 de l'avis : la 2065 de la plaquette est rangée, cadre C4 non lu : jamais qu'elle manque
  assert.match(papierDe('P-CI-OUTREMER').papier, /^2065 rangée, cadre C4 à lire \(lecteur 2065\)/u);
  assert.doesNotMatch(papierDe('P-CI-OUTREMER').papier, /absent|manque|non rangé/iu);
});

test('la3-2 (MOYEN 3) : motifs de 249, 251, 318, 322 = textes exacts reconstruits des préfixes et motifs de config/liasse_is.json, rien d\'autre', () => {
  const IS = req('../config/liasse_is.json');
  const echapper = (/** @type {string} */ s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const caseB = (/** @type {string} */ k) => IS.cadre_b.cases.find((/** @type {any} */ c) => c.case === k);
  const uniques = (/** @type {string[]} */ l) => [...new Set(l)].join(', ');
  // case mère « zéro » (lignes-cadre-b.js, case sans ligne) et « dont » zéro (249, dont de 251)
  const mere = (/** @type {string} */ k) => {
    const rs = caseB(k).regles.filter((/** @type {any} */ r) => !r.dont);
    return `cadre-b : aucun compte ${uniques(rs.flatMap((/** @type {any} */ r) => r.prefixes))}${rs.some((/** @type {any} */ r) => r.sauf) ? ' non admis' : ''} au journal de l'appli ni au grand livre du cabinet (${rs.map((/** @type {any} */ r) => r.motif).join(', ')})`;
  };
  const dont = (/** @type {string} */ k, /** @type {string} */ d) => `cadre-b : aucun compte ${uniques(caseB(k).regles.filter((/** @type {any} */ r) => r.dont === d).flatMap((/** @type {any} */ r) => r.prefixes))} au journal de l'appli ni au grand livre du cabinet`;
  const ancre = (/** @type {string} */ t) => `^${echapper(t)}$`;
  assert.deepEqual(papierDe('P-CREDIT-BAIL').motifs, [ancre(dont('251', '249')), ancre(mere('251'))]);
  assert.deepEqual(papierDe('P-IMMOS-VEHICULES').motifs, [ancre(mere('318'))]);
  const nd = papierDe('P-PROVISIONS-ND').motifs;
  assert.equal(nd.length, 3);
  assert.equal(nd[2], ancre(mere('322')));
  // et le vrai code rend bien ces textes (premier segment de la raison)
  for (const [id, t] of [[B('249'), dont('251', '249')], [B('251'), mere('251')], [B('318'), mere('318')], [B('322'), mere('322')]]) assert.equal(/** @type {string[]} */ (decouperRaison(raison(AUCUN.R, id)))[0], t, id);
  // aucune liste générique de nombres dans ces motifs
  for (const m of [...papierDe('P-CREDIT-BAIL').motifs, ...papierDe('P-IMMOS-VEHICULES').motifs, nd[2]]) assert.doesNotMatch(m, /\\d|\[0-9\]/u, m);
  // P-PORTEFEUILLE : segment ecart-opc écrit pour ses deux formes seulement, raison de la règle lue dans liasse_is.json
  const opc = /** @type {any} */ (Object.values(IS.cadre_b.cases).flatMap((/** @type {any} */ c) => c.regles).find((/** @type {any} */ r) => r.motif === 'ecart-opc'));
  const [r0] = /** @type {string[]} */ (decouperRaison(opc.raison));
  assert.deepEqual(papierDe('P-PORTEFEUILLE').motifs.slice(0, 2), [
    `^ecart-opc : compte \\d+ du grand livre du cabinet, rangé en \\d+(?:, \\d+)* au journal de l'appli \\(table de correspondance\\) : ${echapper(r0)}$`,
    `^ecart-opc : compte \\d+ \\(journal de l'appli et grand livre du cabinet\\) : ${echapper(r0)}$`]);
});

test('la3-3 : les 14 cases gardées, raison rendue par le vrai code, seules = en attente de leur papier', () => {
  assert.equal(new Set(GARDEES.map(([id]) => id)).size, 14);
  for (const [id, r, ps] of GARDEES) {
    const e = seule(/** @type {string} */ (id), /** @type {string} */ (r));
    assert.equal(etat(e), 'attente', `${id} : ${r}`);
    assert.deepEqual(e.papiers.map((/** @type {any} */ p) => p.id).sort(), [...ps].sort(), /** @type {string} */ (id));
  }
  assert.equal(R982.statut, 'a-prouver');
  // statut autre que « a-prouver » : bloquante, même avec la vraie raison
  for (const [id, r] of GARDEES) for (const st of ['ecart', 'illisible', 'repris-n-1', 'erreur-cabinet']) assert.equal(etat(seule(/** @type {string} */ (id), /** @type {string} */ (r), st)), 'bloquante', `${id} ${st}`);
});

test('la3-4 : les 9 cases retirées restent bloquantes avec leur vraie raison (deux motifs, renvoi caché)', () => {
  const R = CHARGES.R;
  for (const id of [A('195'), A('197'), B('324'), E('133'), E('022'), E('117'), F('C2-autres19')]) {
    assert.equal(R.cases[id].statut, 'a-prouver', id);
    assert.equal(etat(seule(id, raison(R, id))), 'bloquante', `${id} : ${raison(R, id)}`);
  }
  assert.match(raison(R, B('324')), /écritures hors motif à lire/u);
  // 152 et 137 dépendent de 133, qui reste bloquante : dans le compteur, toutes les trois bloquantes
  const ids = [E('133'), E('152'), E('137'), E('128')];
  const e = compterEtape38(Object.fromEntries(ids.map((id) => [id, { statut: R.cases[id].statut, raison: R.cases[id].raison }])), { cases: ids.map((id) => ({ formulaire: '2033-E', case: id.split('|')[1] })) });
  for (const id of [E('133'), E('152'), E('137')]) assert.ok(e.bloquantes_ids.includes(id), id);
  assert.ok(!e.bloquantes_ids.includes(E('128')));
  // dans le calcul complet aussi
  for (const id of [A('195'), A('197'), B('324'), E('133'), E('152'), E('137'), E('022'), E('117'), F('C2-autres19')]) assert.ok(R.compteur.etape38.bloquantes_ids.includes(id), id);
});

test('la3-5 : contextes liés nouveaux : texte seul, répété, ou avec un papier non permis = bloquante ; jamais un papier', () => {
  const nouveaux = ['C-COMPARAISON', 'C-OPC', 'C-CI-OUTREMER', 'C-2033D-N1', 'C-CVAE-CFE', 'C-CVAE-EFFECTIF', 'C-CVAE-GROUPE', 'C-CVAE-PROD-IMMO', 'C-CVAE-CESSATION'];
  const tva = /** @type {string[]} */ (decouperRaison(/** @type {string} */ (req('../config/liasse-cases-sans-regle.json').raisons['2033-D|374'])));
  for (const id of nouveaux) {
    const c = contexteDe(id);
    assert.ok(c && Array.isArray(c.textes) && c.textes.length, id);
    for (const t of c.textes) {
      assert.equal(etat(seule(B('249'), t)), 'bloquante', t);
      assert.equal(etat(seule(B('249'), `${t} ; ${t}`)), 'bloquante', t);
      assert.equal(etat(seule(B('249'), [...tva, t].join(' ; '))), 'bloquante', `${t} avec P-TVA-DECL`);
      assert.ok(!LIASSE_ATTENTE.papiers.some((p) => p.re.some((r) => r.test(t))), `contexte compté comme papier : ${t}`);
    }
  }
  // papier d'une autre case sur la même raison : « début de la période… » avec le papier de l'effectif (P-DSN)
  const [debut] = /** @type {string[]} */ (decouperRaison(raison(AUCUN.R, E('024'))));
  const [, dsn] = /** @type {string[]} */ (decouperRaison(raison(AUCUN.R, E('023'))));
  assert.equal(etat(seule(E('024'), `${debut} ; ${dsn}`)), 'bloquante');
  // comparaison « égal à la plaquette » avec un papier non permis (P-CFE) : bloquante
  const [, cfe] = /** @type {string[]} */ (decouperRaison(raison(AUCUN.R, E('020'))));
  assert.equal(etat(seule(B('249'), `égal à la plaquette (à comparer, ne prouve rien) ; ${cfe}`)), 'bloquante');
  // papiers permis élargis : P-PORTEFEUILLE dans C-SANS-MONTANT, P-CI-OUTREMER dans C-AUCUN-ECRIT
  assert.ok(contexteDe('C-SANS-MONTANT').papiers.includes('P-PORTEFEUILLE'));
  assert.ok(contexteDe('C-AUCUN-ECRIT').papiers.includes('P-CI-OUTREMER'));
  assert.ok(!contexteDe('C-SANS-MONTANT').papiers.includes('P-CREDIT-BAIL'));
});

test('la3-6 : pièges « mot changé » : raison d\'une case gardée changée d\'un mot ou d\'un segment = bloquante', () => {
  const r249 = raison(AUCUN.R, B('249')), r248 = raison(RANGE.R, B('248'));
  const variantes = [
    [B('249'), r249.replace('égal à la plaquette (à comparer, ne prouve rien)', 'plaquette non comparée')],
    [B('249'), r249.replace('égal à la plaquette (à comparer, ne prouve rien)', 'appli 3 €, plaquette 0 € : écart (à comparer)')], // inventé
    [B('249'), `${r249} ; montant de la case : ligne sans montant ou montant négatif`], // C-SANS-MONTANT ne vaut pas pour P-CREDIT-BAIL
    [B('251'), raison(AUCUN.R, B('251')).replace(' (credit-bail-immobilier, entree-immeuble)', '')],
    [B('251'), raison(AUCUN.R, B('251')).replace('6125, 21', '6125, 21, 6122')],
    [B('318'), raison(AUCUN.R, B('318')).replace(' non admis', '')],
    [B('322'), `${raison(AUCUN.R, B('322'))} ; seuls des comptes admis par la règle : 6811`], // inventé
    [B('248'), r248.replace('(table de correspondance)', '(table de correspondance lue)')],
    [B('248'), r248.replace('ecart-opc : compte 503900 du grand livre', 'ecart-opc : compte du grand livre')], // inventé
    [B('248'), raison(DEUX.R, B('248')).replace(' ; à lire', ' ; montants différents entre le journal et le grand livre du cabinet ; à lire')],
    [B('248'), raison(DEUX.R, B('248')).replace('journal de l\'appli et grand livre du cabinet', 'journal de l\'appli seulement')],
    [D('982'), /** @type {string} */ (R982_SANS.raison)], // plaquette précédente vraiment absente : hors demande, bloquante
    [D('982'), /** @type {string} */ (R982.raison).replace('non lue, illisible ou absente', 'lue')],
    [F('C4-outremer'), raison(AUCUN.R, F('C4-outremer')).replace('formalisée sur la déclaration', 'formalisée')],
    [E('020'), raison(AUCUN.R, E('020')).replace('extrait Kbis (établissements), ', '')]
  ];
  for (const [id, r] of variantes) {
    assert.notEqual(r, GARDEES.find(([g]) => g === id)?.[1], `variante identique : ${r}`);
    assert.equal(etat(seule(id, r)), 'bloquante', `${id} : ${r}`);
  }
});

test('la3-7 : renvois cachés hors lot : 022, 117, C2-autres19 bloquantes quel que soit le statut de la case citée', () => {
  for (const id of [E('022'), E('117'), F('C2-autres19')]) {
    const r = raison(AUCUN.R, id);
    for (const autre of ['juste', 'a-prouver']) {
      const cite = id === E('022') ? E('106') : id === E('117') ? E('137') : '2033-C|579';
      const e = compterEtape38({ [id]: { statut: 'a-prouver', raison: r }, [cite]: { statut: autre, raison: 'à lire : avis de CFE de l\'exercice' } }, { cases: [id, cite].map((x) => ({ formulaire: x.split('|')[0], case: x.split('|')[1] })) });
      assert.ok(e.bloquantes_ids.includes(id), `${id} (${cite} ${autre})`);
    }
  }
});

test('la3-8 : dans le calcul complet, les cases gardées de la 2033-E et C4-outremer ne sont plus bloquantes ; justes inchangées', () => {
  const e38 = AUCUN.R.compteur.etape38;
  for (const id of [E('020'), E('023'), E('024'), E('026'), E('128'), E('160'), E('186'), F('C4-outremer'), B('249'), B('251'), B('318'), B('322')]) assert.ok(!e38.bloquantes_ids.includes(id), id);
  assert.equal(e38.justes, AUCUN.R.compteur.justes);
  for (const p of ['P-CFE', 'P-DSN', 'P-GROUPE', 'P-PROD-IMMO', 'P-KBIS-A-JOUR', 'P-CI-OUTREMER', 'P-CREDIT-BAIL', 'P-IMMOS-VEHICULES']) assert.ok(e38.papiers.some((/** @type {any} */ x) => x.id === p), p);
});
