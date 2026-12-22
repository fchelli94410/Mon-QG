// Lot FCI-32ter-1 (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B2-32ter-1.md v2 § 3 et § 6) : à-nouveaux comparés au
// bilan 2033-A N-1 du cabinet (plaquette rangée en faits), case par case à l'euro ; comparaison, jamais preuve. Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { liasseN1Entite, inventaireEntite } from '../compta/faits/inventaire-entite.js';
import { LIASSE_IS } from '../api/_config.js';
import { reglagesPiece, rangerPiecesEntite } from '../api/_compta_faits_entite.js';

const AN = { journal: 'AN', resultat: { benefice: '120000', perte: '129000' }, source: 's' };
const L = (/** @type {string} */ general, /** @type {number} */ solde, compte = general) => ({ cle: `f${general}${compte}`, compte, general, date: '2028-12-31', journal: 'OD', ecriture: 'OD|1', solde });
// FEC N-1 : capital 1 000 €, banque 1 500 €, fournisseur 300 €, deux clients auxiliaires 200 € (compte général 411000), résultat 400 € (6/7)
const FEC = [L('101000', -100000), L('512000', 150000), L('401000', -30000), L('411000', 12000, 'CLIA'), L('411000', 8000, 'CLIB'), L('706000', -60000), L('606000', 20000)];
const lu = (/** @type {number | null} */ euros, etat = 'imprime') => ({ type: 'montant', etat, ...(euros !== null && etat === 'imprime' ? { centimes: euros * 100 } : {}) });
const JEU = (/** @type {Record<string, any>} */ cases, a_prouver = []) => ({ cases: Object.fromEntries(Object.entries(cases).map(([k, v]) => [`2033-A|${k}`, v])), a_prouver });
const BON = { '120': lu(1000), '136': lu(400), '166': lu(300), '068': lu(200), '084': lu(1500), '110': lu(1700), '180': lu(1700), '131': lu(5), '169': lu(null, 'vide-ancre'), '010': lu(null, 'vide-ancre') };

test('32ter-1-1 : bilan N-1 de l\'appli (FEC N-1, résultat par 6/7 en 136) = cases lues : égales, zéro, non comparée (131), dont 169', () => {
  const r = liasseN1Entite(FEC, JEU(BON), LIASSE_IS, AN);
  assert.equal(r.lue, true);
  const e = Object.fromEntries(r.cases.map((x) => [x.case, x.etat]));
  assert.deepEqual([e['120'], e['136'], e['166'], e['068'], e['084'], e['110'], e['180'], e['131'], e['169'], e['010']], ['egale', 'egale', 'egale', 'egale', 'egale', 'egale', 'egale', 'non-comparee', 'zero', 'zero']);
  assert.equal(r.compteurs.ecarts, 0);
  assert.equal(r.parGeneral['411000'], '068', 'auxiliaires regroupés au compte général');
});

test('32ter-1-2 : écart, case non lue, case de l\'appli absente de la plaquette lue', () => {
  const r = liasseN1Entite(FEC, JEU({ ...BON, '084': lu(1499), '166': lu(null, 'illisible') }), LIASSE_IS, AN);
  const e = Object.fromEntries(r.cases.map((x) => [x.case, x.etat]));
  assert.deepEqual([e['084'], e['166']], ['ecart', 'non-lue']);
  const sans = liasseN1Entite(FEC, JEU({ '120': lu(1000) }), LIASSE_IS, AN);
  assert.equal(sans.cases.find((x) => x.case === '084').etat, 'non-comparee', 'case non nulle de l\'appli sans case lue : non comparée, jamais égale');
});

test('32ter-1-3 : non lue seulement si 2033-A manque (plaquette absente, double, page 2033-A, total du bilan) ; autre page absente : lue', () => {
  assert.match(liasseN1Entite(FEC, null, LIASSE_IS, AN).raison, /non rangée/);
  assert.match(liasseN1Entite(null, JEU(BON), LIASSE_IS, AN).raison, /FEC/);
  for (const a of ['plaquette de l\'exercice absente', 'deux plaquettes rangées : laquelle fait foi n\'est pas sourcé', 'formulaire 2033-A : page introuvable ou en double dans la plaquette', 'total du bilan non lu sur 2033-A'])
    assert.equal(liasseN1Entite(FEC, JEU(BON, [a]), LIASSE_IS, AN).lue, false, a);
  assert.equal(liasseN1Entite(FEC, JEU(BON, ['formulaire 2033-E : page introuvable ou en double dans la plaquette', 'totaux du compte de résultat non lus sur 2033-B']), LIASSE_IS, AN).lue, true);
});

test('32ter-1-7 : compte général soldé au FEC N-1 (auxiliaires non nuls) : case par ses règles si une seule possible, sinon aucune', () => {
  const f = [...FEC.filter((l) => l.general !== '411000'), L('411000', 5000, 'CLIA'), L('411000', -5000, 'CLIB'), L('108000', 7000, 'X1'), L('108000', -7000, 'X2'), L('512000', 20000)];
  const r = liasseN1Entite(f, JEU(BON), LIASSE_IS, AN);
  assert.equal(r.parGeneral['108000'], '120', 'compte de l\'exploitant : une seule case quel que soit le sens');
  assert.equal(r.parGeneral['411000'], undefined, 'client soldé : actif (068) ou passif (175) selon le sens : aucune case choisie');
});

const CFG = { journaux: ['DK'], rubriques: [], aNouveaux: AN };
const an = (/** @type {string} */ compte, /** @type {number} */ d, /** @type {number} */ c) => ({ compte, date: '2029-01-01', piece: 'AN', journal: 'AN', libelle: 'AN', debit: d, credit: c });
const ECR = [an('101000', 0, 100000), an('512000', 150000, 0), an('401000', 0, 30000), an('CLIA', 12000, 0), an('CLIB', 8000, 0), an('120000', 0, 40000)];
const inv = (/** @type {any} */ liasseN1) => inventaireEntite({ an: 2029, ecritures: ECR, refus: 0, comptesTotalLu: [], ecartsGl: 0, cfg: /** @type {any} */ (CFG), fecN1: FEC.map((l) => ({ ...l, date: '2028-12-31' })), ...(liasseN1 !== undefined ? { liasseN1, reglesLiasse: LIASSE_IS } : {}) });

test('32ter-1-4 : raison « liasse N-1 » par à-nouveau (case égale, jugé par la case, résultat en 136, écart) ; statut toujours à prouver ; compteurs', () => {
  const r = inv(JEU(BON));
  const raison = Object.fromEntries(/** @type {any[]} */ (r.aNouveaux).map((c) => [c.compte, c.liasse]));
  assert.match(raison['512000'], /case 084 égale à l'euro$/);
  assert.match(raison.CLIA, /case 068 égale à l'euro \(jugé par la case, 2 comptes\)/);
  assert.match(raison['120000'], /case 136 égale/);
  assert.ok(/** @type {any[]} */ (r.aNouveaux).every((c) => c.statut === 'a-prouver'));
  assert.equal(r.compteurs.liasseN1, 1); assert.equal(r.compteurs.liasseEcarts, 0); assert.ok(r.compteurs.liasseEgales >= 7);
  const ec = inv(JEU({ ...BON, '084': lu(1499) }));
  assert.match(/** @type {any[]} */ (ec.aNouveaux).find((c) => c.compte === '512000').liasse, /écart sur la case 084/);
  const nl = inv(null);
  assert.equal(nl.compteurs.liasseN1, 0);
  assert.match(/** @type {any[]} */ (nl.aNouveaux)[0].liasse, /liasse N-1 non lue : plaquette/);
  assert.equal(inv(undefined).compteurs.liasseN1, undefined, 'réglage absent : aucune comparaison');
});

test('32ter-1-5 : serveur : réglage liasse_precedente lu avec precedente ; refusé pour une autre sorte ; motif de la plaquette', async () => {
  const r = /** @type {any} */ (reglagesPiece('FCI', 2028, 'liasse', undefined, 'liasse_precedente'));
  assert.ok(r.dossier.endsWith('/217 - Bilans et impôts')); assert.ok(r.motif.test('2028 - Bilan - X.pdf')); assert.ok(!r.motif.test('2029 - Bilan - X.pdf'));
  assert.deepEqual(reglagesPiece('FCI', 2028, 'liasse'), { dossier: '02 - Activités Professionnelles/21.FCI/217 - Bilans et impôts', motif: /^2028 - Bilan - .+\.pdf$/ }, 'lot FCI-B3-34-1 : sans precedente = plaquette de l\'exercice (action 34)');
  assert.match(String((await rangerPiecesEntite('x', 2028, 'FCI', 'gl', {}, { precedente: true })).erreur), /sorte liasse seulement/);
});

test('32ter-1-6 : robot : plaquette N-1 rangée avant le grand livre (precedente=1, an − 1) ; panne = rouge', async () => {
  const { rangerGrandLivre } = await import('../compta/preuves/charger.mjs');
  /** @type {string[]} */ const appels = [], logs = [];
  const ok = { ok: true, deja: true, pieces: 1, lus: 0, faits: 9, aProuver: 0, comptes: 3, ecritures: 7, ecrituresAProuver: 0, ecrites: 0,
    inventaire: { ok: true, erreurs: [], compteurs: { pieces: 1, lignes: 2, prouvees: 0, aProuver: 1, sansStatut: 0, horsRubrique: 0, ouverture: 0, aNouveaux: 2, aNouveauxConformes: 2, liasseN1: 1, liasseEgales: 7, liasseZero: 2, liasseEcarts: 0, liasseNonLues: 0, liasseNonComparees: 1, soldes: 1, soldesNonRetenus: 0, soldesSansStatut: 0 } } };
  const appel = async (/** @type {string} */ q) => { appels.push(q); return /op=fecfaits/.test(q) ? { ok: true, deja: true, lignes: 9 } : /precedente=1/.test(q) ? { ok: true, deja: true, pieces: 1, faits: 1, aProuver: 0 } : ok; };
  assert.equal(await rangerGrandLivre(2029, 'FCI', appel, (m) => logs.push(m)), 0);
  const iL = appels.findIndex((q) => /an=2028&entite=FCI&sorte=liasse&precedente=1/.test(q)), iG = appels.findIndex((q) => /sorte=gl/.test(q));
  assert.ok(iL >= 0 && iL < iG);
  assert.ok(logs.includes('liasse 2028 (2033-A) : 7 case(s) égale(s) à l\'euro, 2 à zéro des deux côtés, 0 écart(s), 0 non lue(s), 1 non comparée(s)'));
  /** @type {string[]} */ const vus = [];
  const rouge = await rangerGrandLivre(2029, 'FCI', async (/** @type {string} */ q) => { vus.push(q); return /precedente=1/.test(q) ? { ok: false, erreur: 'panne' } : /op=fecfaits/.test(q) ? { ok: true, deja: true, lignes: 9 } : ok; }, () => {});
  assert.equal(rouge, 1);
  assert.ok(vus.some((q) => /sorte=gl/.test(q)), 'panne de la plaquette N-1 : grand livre et inventaire rangés quand même, rouge à la fin');
  /** @type {string[]} */ const vus2 = [];
  const exc = await rangerGrandLivre(2029, 'FCI', async (/** @type {string} */ q) => { vus2.push(q); if (/precedente=1/.test(q)) throw new Error('coupure'); return /op=fecfaits/.test(q) ? { ok: true, deja: true, lignes: 9 } : ok; }, () => {});
  assert.equal(exc, 1); assert.ok(vus2.some((q) => /sorte=gl/.test(q)), 'exception de la plaquette N-1 : idem');
});

test('32ter-1-8 : chargement serveur : jeu liasse-<entité> de l\'année N-1, clé au contenu de l\'inventaire, état renvoyé', async () => {
  const { rangerInventaireEntite } = await import('../api/_compta_faits_inventaire.js');
  /** @type {any[]} */ const demandes = [];
  /** @type {any[]} */ let ecrit = [];
  const fecFaits = [['fait:fec:1', { compte_fec: '101000', journal_fec: 'OD', date: '2028-12-31', champs: { debit: 0, credit: 100000, ecriture_num: '1' } }], ['fait:fec:2', { compte_fec: '512000', journal_fec: 'OD', date: '2028-12-31', champs: { debit: 100000, credit: 0, ecriture_num: '1' } }]];
  const jeux = /** @type {Record<string, any>} */ ({ 'fec-fci:2028': { cle: 'jeu:fec', valeur: { doc: 'doc:fec', lignes: 2 } }, 'liasse-fci:2028': { cle: 'jeu:liasse-fci:2028:x', valeur: JEU({ '120': lu(1000), '084': lu(1000), '110': lu(1000), '180': lu(1000) }) } });
  const faits = { jeuActif: async (/** @type {string} */ mot, /** @type {number} */ an) => { demandes.push([mot, an]); return jeux[`${mot}:${an}`] || null; }, faitsDuDoc: async (/** @type {string} */ t) => (t === 'fec' ? fecFaits : []),
    ajouter: async (/** @type {any[]} */ x) => { ecrit = x; return { ecrites: x.length }; } };
  const e = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit, journal = 'AN', date = '2029-01-01') => [`f:${compte}:${journal}`, { reference: compte, date, libelle_imprime: journal, champs: { etiquette: 'ecriture', journal, piece: journal, debit, credit } }];
  const lus = [e('101000', 0, 100000), e('512000', 100000, 0), e('486000', 500, 0, 'DK', '2029-12-31'), e('613200', 0, 500, 'DK', '2029-12-31'), e('580000', 700, 0, 'OD', '2029-06-30'), e('512000', 0, 700, 'OD', '2029-06-30')];
  const r = /** @type {any} */ (await rangerInventaireEntite(2029, 'FCI', { faits, lus: [{ faits: lus }], gl: { totaux: {}, a_prouver: [] } }));
  assert.equal(r.ok, true, JSON.stringify(r && r.erreurs));
  assert.ok(demandes.some(([m, a]) => m === 'liasse-fci' && a === 2028)); assert.ok(!demandes.some(([m, a]) => m === 'liasse-fci' && a === 2029));
  assert.deepEqual(r.liasseN1, { lue: true, raison: null });
  assert.equal(ecrit[0][1].liasse_n1, 'jeu:liasse-fci:2028:x');
  assert.equal(r.compteurs.liasseN1, 1); assert.equal(r.compteurs.liasseEcarts, 0);
});
