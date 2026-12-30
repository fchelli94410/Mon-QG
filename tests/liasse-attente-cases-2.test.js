// Lot liasse-attente-cases-2 (28/12/2026, fiche docs/lancements/LOT-liasse-attente-cases-2.json) : huit papiers nommés (régimes,
// JEI, outre-mer, tonnage, brevets, SIIC, 39 decies, transfert de déficits), chacun avec son alternative négative et son article du
// CGI, et contextes liés fermés. Les raisons sont rendues par le vrai calcul (casesEntite, lignesCadreB, réglages), jamais recopiées.
// Données inventées. Aucune case mise à 0 ni « juste » : seulement « en attente d'un papier nommé » (règle 2 du 28/12).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { compterEtape38, decouperRaison, verifierAttente, LIASSE_ATTENTE } from '../compta/faits/liasse-etape38.js';
import { casesEntite } from '../compta/faits/liasse-entite.js';
import { lignesCadreB } from '../compta/faits/lignes-cadre-b.js';
import { raisonsSansRegle } from '../compta/faits/cases-sans-regle.js';
import { LIASSE_IS } from '../api/_config.js';
const req = createRequire(import.meta.url);

const AN = 2029; // inventé
const B = (/** @type {string} */ k) => `2033-B|${k}`, D = (/** @type {string} */ k) => `2033-D|${k}`, F = (/** @type {string} */ k) => `2065|${k}`;
const NOUVEAUX = ['P-REGIME-ZONE', 'P-JEI', 'P-OUTREMER', 'P-TONNAGE', 'P-BREVETS', 'P-SIIC', 'P-39DECIES', 'P-TRANSFERT-DEFICITS'];
const ZONES = ['127', '138', '181', '986', '987', '345', '991', '992', '993'];
const DECIES = ['641', '643', '645', '647', '648', '649', '655', '990'];
const C3 = { '44sexies': '986', zfu: '987', zrr: '138', zrd: '127', frr: '181', zfang: '345', zdp: '993', ber: '991', bud: '992' };
/** case visée → papiers attendus (38 cases : 28 régimes, 8 du 39 decies, 982 bis et 982 ter) */
const ATTENDU = {
  ...Object.fromEntries(ZONES.map((k) => [B(k), ['P-REGIME-ZONE']])),
  ...Object.fromEntries(Object.keys(C3).map((k) => [F(`C3-${k}`), ['P-REGIME-ZONE']])),
  [B('989')]: ['P-JEI'], [F('C3-jei')]: ['P-JEI'], [B('344')]: ['P-OUTREMER'],
  [B('342')]: ['P-JEI', 'P-OUTREMER', 'P-REGIME-ZONE'],
  [B('997')]: ['P-TONNAGE'], [B('998')]: ['P-TONNAGE'], [B('999')]: ['P-TONNAGE'],
  [F('C1-brevets')]: ['P-BREVETS'], [F('C3-siic-resultat')]: ['P-SIIC'], [F('C3-siic-pv')]: ['P-SIIC'],
  ...Object.fromEntries(DECIES.map((k) => [B(k), ['P-39DECIES']])),
  [D('982 bis')]: ['P-TRANSFERT-DEFICITS'], [D('982 ter')]: ['P-TRANSFERT-DEFICITS']
};

// journal inventé : banque au solde contrôlé, grand livre lu, aucun compte 20 à 23 ; plaquette inventée : 982 bis imprimée à 0
const journal = () => ({
  balance: { '101300': { debit: 0, credit: 100000, solde: -100000, statut: 'prouve' }, '512000': { debit: 100000, credit: 0, solde: 100000, statut: 'prouve' } }, // inventé
  statuts: [], controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: '512000', date: `${AN}-12-31`, egal: true }] }, ecritures: [], // inventé
  comparaison: { lignes: [{ gl: '101300', gl_debit: 0, gl_credit: 100000 }, { gl: '512000', gl_debit: 100000, gl_credit: 0 }] } // inventé
});
const calculer = (/** @type {any} */ corr = null) => {
  const j = journal();
  const liasse = { cases: { [D('982 bis')]: { etat: 'imprime', centimes: 0 }, [D('982 ter')]: { etat: 'vide-ancre', centimes: 0 } } }; // inventé
  return casesEntite({ an: AN, cfg: { comptes: { '512000': {} }, comptes_a_prouver: {}, alternatives: {} }, journal: j, liasse, regles: LIASSE_IS, corrections: corr || { lignes: lignesCadreB({ journal: j }) } });
};
const R = calculer();
const raison = (/** @type {string} */ id) => /** @type {string} */ (R.cases[id].raison);
const seule = (/** @type {string} */ id, /** @type {string} */ r) => compterEtape38({ [id]: { statut: 'a-prouver', raison: r } }, { cases: [{ formulaire: id.split('|')[0], case: id.split('|')[1] }] });
const etat = (/** @type {any} */ e) => (e.bloquantes ? 'bloquante' : e.en_attente ? 'attente' : 'juste');

test('la2-0 : vraie liste chargée (motifs au drapeau u), version liasse-attente-7, anciens papiers gardés, huit papiers ajoutés', () => {
  assert.doesNotThrow(() => verifierAttente(req('../config/liasse-attente.json')));
  assert.equal(LIASSE_ATTENTE.version, 'liasse-attente-11');
  for (const id of NOUVEAUX) assert.ok(LIASSE_ATTENTE.papiers.some((p) => p.id === id), id);
  assert.equal(LIASSE_ATTENTE.papiers.length, 36); // 36 : dix papiers du lot liasse-attente-cases-3 ; 24 : P-QP-CONTREPARTIE (lot chelsy-notaire-ordre-2) ; 26 : P-APPEL-ASSUREUR et P-DECOMPTE-DETTE (lot FCI-34-attente-cg-1) ; 27 : P-QP-PAIEMENT (lot chelsy-cc-sci-3) ; 26 : P-QP-PAIEMENT retiré (lot chelsy-qp-prouve-1)
  assert.equal(Object.keys(ATTENDU).length, 38);
});

test('la2-1 (bloquant) : chaque texte des huit papiers nomme son alternative négative et son article du CGI', () => {
  for (const id of NOUVEAUX) {
    const p = /** @type {any} */ (LIASSE_ATTENTE.papiers.find((x) => x.id === id)).papier;
    assert.match(p, /, ou déclaration du dirigeant (?:qu'|que )/u, `${id} : alternative négative « déclaration du dirigeant » absente`);
    assert.match(p, /\(CGI art\. \d+[^)]*\)/u, `${id} : article du CGI absent`);
  }
  const p39 = /** @type {any} */ (LIASSE_ATTENTE.papiers.find((x) => x.id === 'P-39DECIES')).papier;
  // MOYEN 1 de l'avis : préfixes de la règle v5 (20, 21, 22, 23, 28, 612, 6135, 68) ; 39 decies B vise aussi les logiciels
  assert.match(p39, /grand livre de l'exercice \(à-nouveaux compris\) sans aucun compte 20, 21, 22, 23, 28, 612, 6135 ni 68/u);
  assert.match(p39, /logiciels/u);
  assert.match(/** @type {any} */ (LIASSE_ATTENTE.papiers.find((x) => x.id === 'P-TRANSFERT-DEFICITS')).papier, /Kbis à jour sans aucune fusion/u);
});

test('la2-2 : les 38 cases visées, raison rendue par le vrai calcul : en attente de leur papier, aucune autre case ne change', () => {
  for (const [id, ps] of Object.entries(ATTENDU)) {
    assert.equal(R.cases[id].statut, 'a-prouver', id);
    const e = seule(id, raison(id));
    assert.equal(etat(e), 'attente', `${id} : ${raison(id)}`);
    assert.deepEqual(e.papiers.map((/** @type {any} */ p) => p.id).sort(), [...ps].sort(), id);
  }
  // dans le compteur du calcul : ces 38 cases en attente, aucun statut ni montant changé par le compteur
  const e38 = R.compteur.etape38;
  for (const id of Object.keys(ATTENDU)) assert.ok(!e38.bloquantes_ids.includes(id), id);
  assert.equal(e38.justes, R.compteur.justes);
  assert.equal(e38.justes + e38.en_attente + e38.bloquantes, e38.total);
});

test('la2-3 : 2033-A 195 et 197 (part à plus d\'un an non lue) restent bloquantes ; aucun papier P-ECHEANCIER', () => {
  const rs = raisonsSansRegle({ connus: ['164000', '401000', '411000'], ouvertures: true, montant: () => 0, debits: [] }); // inventé
  for (const k of ['195', '197']) {
    const r = rs.find((x) => x.id === `2033-A|${k}`);
    assert.ok(r, k); assert.match(r.raison, /plus d'un an non lue/u);
    assert.equal(etat(seule(`2033-A|${k}`, r.raison)), 'bloquante', k);
  }
  assert.ok(!LIASSE_ATTENTE.papiers.some((p) => p.id === 'P-ECHEANCIER'));
});

test('la2-4 : raison changée d\'un mot, plaquette non nulle, cause générale ajoutée, statut autre : bloquante', () => {
  assert.equal(etat(seule(B('127'), raison(B('127')).replace('ZRD', 'ZRX'))), 'bloquante');
  assert.equal(etat(seule(B('641'), raison(B('641')).replace('crédit-bail', 'location'))), 'bloquante');
  assert.equal(etat(seule(D('982 bis'), raison(D('982 bis')).replace('plaquette : 0 (', 'plaquette : 5 ('))), 'bloquante');
  assert.equal(etat(seule(F('C3-zrd'), `${raison(F('C3-zrd'))} ; regime-127 : autre texte`)), 'bloquante');
  assert.equal(etat(seule(B('997'), `banque reprise du cabinet : sans relevé ; ${raison(B('997'))}`)), 'bloquante');
  for (const statut of ['ecart', 'illisible', 'repris-n-1']) {
    const e = compterEtape38({ [B('997')]: { statut, raison: raison(B('997')) } }, { cases: [{ formulaire: '2033-B', case: '997' }] });
    assert.equal(etat(e), 'bloquante', statut);
  }
});

test('la2-5 : ligne chiffrée négative à côté de la ligne de régime : bloquante (segment de la ligne hors liste)', () => {
  const j = journal();
  const lignes = [...lignesCadreB({ journal: j }), { motif: 'cadre-b', case: '997', centimes: -100, raison: 'ligne inventée' }]; // inventé
  const r = calculer({ lignes });
  assert.match(/** @type {string} */ (r.cases[B('997')].raison), /ligne inventée/u);
  assert.equal(etat(seule(B('997'), /** @type {string} */ (r.cases[B('997')].raison))), 'bloquante');
});

// lot liasse-attente-cases-3 (30/12/2026, règle 2 de Franck) : 248, 249, 251, 318, 322, 982 et C4-outremer sortent de cette liste : leur seul
// obstacle est un papier nommé (contextes liés créés par ce lot -2) ; l'inverse est posé case par case, avec la vraie raison, dans
// tests/liasse-attente-cases-3.test.js (la3-3, la3-6) ; 247, 316, 324, C2-autres19 et C3-autres restent bloquantes ici
test('la2-6 : cases à segment de calcul ou de lecture restent bloquantes (247, 316, 324, C2-autres19, C3-autres)', () => {
  for (const id of [B('247'), B('316'), B('324'), F('C2-autres19'), F('C3-autres')]) {
    assert.ok(R.cases[id], id);
    if (R.cases[id].statut !== 'a-prouver') continue;
    assert.equal(etat(seule(id, raison(id))), 'bloquante', `${id} : ${raison(id)}`);
  }
});

test('la2-7 : contextes liés de la vraie liste : texte générique seul, ou avec un papier non permis, = bloquante ; jamais compté comme papier', () => {
  const liés = LIASSE_ATTENTE.contextes.filter((c) => Array.isArray(c.textes));
  assert.deepEqual(liés.map((c) => c.id).sort(), ['C-2033D-N1', 'C-AUCUN-ECRIT', 'C-BANQUE-REPRISE', 'C-CI-OUTREMER', 'C-COMPARAISON', 'C-CVAE-CESSATION', 'C-CVAE-CFE', 'C-CVAE-EFFECTIF', 'C-CVAE-GROUPE', 'C-CVAE-PROD-IMMO', 'C-OPC', 'C-PLAQUETTE-0', 'C-QP-CONTREPARTIE', 'C-SANS-MONTANT']); // 9 contextes du lot liasse-attente-cases-3
  const tva = decouperRaison(/** @type {string} */ (req('../config/liasse-cases-sans-regle.json').raisons['2033-D|374']));
  for (const c of liés) for (const t of c.textes) {
    assert.equal(etat(seule(B('997'), t)), 'bloquante', t);
    assert.equal(etat(seule(B('997'), `${t} ; ${t}`)), 'bloquante', t);
    assert.equal(etat(seule(B('997'), [...(tva || []), t].join(' ; '))), 'bloquante', `${t} avec P-TVA-DECL`);
    assert.ok(!LIASSE_ATTENTE.papiers.some((p) => p.re.some((r) => r.test(t))), `contexte compté comme papier : ${t}`);
  }
  // 982 bis : « plaquette : 0 » ne vaut que pour P-TRANSFERT-DEFICITS ; avec un texte de régime il bloque
  const [regime] = /** @type {string[]} */ (decouperRaison(raison(B('997'))));
  assert.equal(etat(seule(B('997'), `${regime} ; plaquette : 0 (montré, jamais pris)`)), 'bloquante');
});
