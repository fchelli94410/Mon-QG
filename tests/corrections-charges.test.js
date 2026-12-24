// Lots corrections-charges-1 et -2 (24/12/2026) : charges comptées en trop dans l'exercice clos (cas 1, 2 et 4). Cas réels : docs/lancements/LOT-corrections-charges-2.json.
// Tout est inventé : comptes, montants, pièces, biens.
import test from 'node:test';
import assert from 'node:assert/strict';
import { corrigerCharges, LIMITES } from '../compta/preuves/corrections-charges.js';

const AN = 2031, X = '108000';
const l = (/** @type {string} */ cle, /** @type {string} */ ecriture, /** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit, date = `${AN}-05-10`) => {
  const [journal_fec, ecriture_num] = ecriture.split(' '); return { cle, journal_fec, date, compte_fec: compte, champs: { debit, credit, ecriture_num } };
};
/** un achat : la charge ou l'immobilisation, et l'exploitant */
const achat = (/** @type {string} */ cle, /** @type {string} */ e, /** @type {string} */ compte, /** @type {number} */ m) => [l(cle, e, compte, m, 0), l(`${cle}x`, e, X, 0, m)];
const FEC = () => [
  ...achat('a1', 'AC 1', '615200', 700), ...achat('a2', 'VE 2', '615200', 2000), ...achat('i1', 'AC 3', '218400', 900), ...achat('c1', 'AC 4', '614000', 300), ...achat('a3', 'AC 7', '615200', 900),
  l('g1', 'VE 8', '615200', 710, 0), l('g2', 'VE 8', '706000', 0, 1000), l('g3', 'VE 8', X, 290, 0), // relevé de gérant : l'exploitant au débit (net du loyer)
  l('am', 'DK 6', '281842', 0, 400, `${AN}-12-31`), l('o1', 'AN 1', '218400', 5000, 0, `${AN}-01-01`), l('o2', 'AN 1', X, 0, 5000, `${AN}-01-01`),
  l('k1', 'OD 9', '164000', 60, 0), l('k2', 'OD 9', X, 0, 60)];
/** un mouvement lu : par défaut, une pièce sans rapport */
const M = (/** @type {string} */ ligne, /** @type {any} */ p = {}) => ({ ligne, pieces: ['autre pièce'], lignes: null, part_privee: null, ...p });
const LUS = [M('i1', { pieces: ['achat meuble'] })];
const part = (/** @type {string} */ ligne, /** @type {string} */ compte, /** @type {number} */ p, en_trop = 0) => ({ ligne, compte, part: p, en_trop });
/** @param {any} [p] @returns {any} */
const dep = (p = {}) => ({ id: 'E1', nature: 'depense', piece: 'Facture 1', bien: 'Studio', rattachement: 'clos', exploitant: X, charge: [], immobilisation: [], juste: { charge: 0, immobilisation: 0 },
  paye: { clos: null, correction: null, preuves: null }, du_cloture: null, entretien: null, ...p });
const CAS1 = (/** @type {any} */ p = {}) => dep({ charge: [part('a1', '615200', 700), part('a2', '615200', 700, 700)], juste: { charge: 700, immobilisation: 0 }, ...p });
const CAS2 = (/** @type {any} */ p = {}) => dep({ piece: 'achat meuble', charge: [part('a3', '615200', 900, 900)], immobilisation: [part('i1', '218400', 900)], juste: { charge: 0, immobilisation: 900 }, entretien: false, ...p });
const CAS4 = (/** @type {any} */ p = {}) => dep({ rattachement: 'correction', charge: [part('c1', '614000', 300, 300)], paye: { clos: 0, correction: 300, preuves: ['banque#9'] }, du_cloture: false, ...p });
const ecart = (/** @type {string} */ id, /** @type {number | null} */ effet, /** @type {any} */ p = {}) => ({ id, type: 'ecart', entite: 'LOC', annee: AN, bien: 'Studio', nature: 'n', libelle: 'Exemple', montant: null, declare: null,
  sans_erreur: null, effet_resultat: effet, effet_impot: null, risque: 'aucun', etat: 'sure', reserve: null, manque: null, consequence: null, reste: null, delai: null, ...p });
const FAITS = (/** @type {any[]} */ faits, /** @type {any[]} */ mouvements = LUS, /** @type {any} */ p = {}) => ({ version: 'corrections-faits-3', entite: 'LOC', exercice: AN, mouvements, faits, ...p });
/** complète chaque écriture déséquilibrée par l'exploitant au crédit ou un virement interne (580000) au débit, sans effet sur les contrôles : un vrai FEC est équilibré */
const equilibre = (/** @type {any} */ fec) => {
  if (!Array.isArray(fec) || !fec.every((x) => x && Number.isInteger(x.champs?.debit))) return fec;
  /** @type {Map<string, any>} */ const s = new Map();
  for (const x of fec) { const k = `${x.journal_fec} ${x.champs.ecriture_num}`, v = s.get(k) || { d: 0, date: x.date }; v.d += x.champs.debit - x.champs.credit; s.set(k, v); }
  return [...fec, ...[...s].filter(([, v]) => v.d).map(([k, v]) => l(`eq ${k}`, k, v.d > 0 ? X : '580000', Math.max(-v.d, 0), Math.max(v.d, 0), v.date))];
};
/** @returns {any} */
const ranger = (/** @type {any[]} */ faits, /** @type {any[]} */ ecarts, /** @type {any} */ fec = FEC(), /** @type {any[]} */ mouvements = LUS, /** @type {any} */ p = {}) => corrigerCharges({
  liste: { version: 'ecarts-constates-1', maj: 'x', lignes: ecarts }, fec: equilibre(fec), faits: FAITS(faits, mouvements), biens: ['Studio', 'Maison'], entite: 'LOC', individuel: true, exercice: AN, ...p });
const un = (/** @type {any} */ fait, /** @type {number} */ effet, fec = FEC(), mouvements = LUS) => ranger([fait], [ecart('E1', effet)], fec, mouvements).ecarts[0];
const ecrit = (/** @type {any} */ e) => e.lignes && [e.cas, ...e.lignes.map((/** @type {any} */ x) => `${x.compte} D${x.debit} C${x.credit}`)];
const refus = (/** @type {any} */ e, /** @type {RegExp} */ re, m = '') => { assert.equal(e.lignes, null, m); assert.equal(e.cas, null, m); assert.match(e.raisons.join(' | '), re, m); };
const avec = (/** @type {any[]} */ plus, retire = '') => [...FEC().filter((x) => x.cle !== retire), ...plus];

test('corrections de charges : cas 1, 2 et 4, l\'exploitant au débit et le 772 au crédit', () => {
  assert.deepEqual(ecrit(un(CAS1(), 700)), [1, '108000 D700 C0', '772000 D0 C700']);
  assert.deepEqual(ecrit(un(CAS2(), 900)), [2, '108000 D900 C0', '772000 D0 C900'], 'ni l\'immobilisation ni son amortissement');
  const q = un(CAS4(), 300);
  assert.deepEqual(ecrit(q), [4, '108000 D300 C0', '772000 D0 C300']); assert.equal(q.reste, 'charge-de-l-exercice-de-correction', 'la charge normale reste à écrire');
  const deux = avec([...achat('i2', 'AC 30', '218400', 600), ...achat('i3', 'AC 31', '218100', 300)], 'i1').filter((x) => x.cle !== 'i1x'), P = { pieces: ['achat meuble'] };
  assert.equal(un(CAS2({ immobilisation: [part('i2', '218400', 600), part('i3', '218100', 300)] }), 900, deux, [M('i2', P), M('i3', P)]).cas, 2, 'immobilisation en plusieurs lignes');
  assert.deepEqual(ranger([CAS1()], [ecart('E1', 700)]).limites, LIMITES);
});

test('corrections de charges : exploitant au débit d\'un relevé de gérant ; sans exploitant ou avec un tiers, rien', () => {
  const f = CAS1({ charge: [part('a1', '615200', 700), part('g1', '615200', 700, 700)] });
  assert.equal(un(f, 700).cas, 1);
  refus(un(f, 700, FEC().map((x) => (x.cle === 'g3' ? { ...x, compte_fec: '706100' } : x))), /ecriture-sans-exploitant/);
  for (const c of ['401000', '512000', '455000', '101000', '308000']) refus(un(CAS1(), 700, avec([l('z', 'AC 1', c, 0, 5)])), /ecriture-avec-un-tiers/, c);
  refus(un(CAS1({ exploitant: '455000' }), 700), /compte-exploitant/);
});

test('corrections de charges : ligne groupée, une correction par facture, jamais plus que la ligne ; même pièce ou lignes croisées = aucune', () => {
  const f = (/** @type {string} */ id, /** @type {string} */ piece, /** @type {string} */ ligne, /** @type {number} */ m) => CAS1({ id, piece, charge: [part(ligne, '615200', m), part('a2', '615200', m, m)], juste: { charge: m, immobilisation: 0 } });
  const fec = avec([...achat('b1', 'AC 20', '615200', 600), ...achat('b2', 'AC 21', '615200', 650)]), es = [ecart('E1', 700), ecart('E2', 600), ecart('E3', 650)];
  const trois = [f('E1', 'f1', 'a1', 700), f('E2', 'f2', 'b1', 600), f('E3', 'f3', 'b2', 650)], r = ranger(trois, es, fec);
  assert.deepEqual([r.avec, r.sans], [3, 0]);
  ranger(trois, es, fec.map((x) => (x.cle === 'a2' ? l('a2', 'VE 2', '615200', 1949, 0) : x.cle === 'a2x' ? l('a2x', 'VE 2', X, 0, 1949) : x))).ecarts.forEach((/** @type {any} */ e) => refus(e, /somme-corrigee-deux-fois/, 'un centime de trop'));
  for (const n of [' F1 ', 'f-1', 'F.1', 'f 1']) ranger([trois[0], f('E2', n, 'b1', 600)], es.slice(0, 2), fec).ecarts.forEach((/** @type {any} */ e) => refus(e, /somme-corrigee-deux-fois/, n));
  ranger([CAS1({ piece: 'été' }), f('E2', 'ETE', 'b1', 600)], es.slice(0, 2), fec).ecarts.forEach((/** @type {any} */ e) => refus(e, /somme-corrigee-deux-fois/, 'accents'));
  const autre = ranger([CAS1(), dep({ id: 'E2' })], [ecart('E1', 700), ecart('E2', -5)]); refus(autre.ecarts[0], /somme-corrigee-deux-fois/, 'même pièce dans un écart refusé');
  ranger([CAS1(), CAS1({ id: 'E2', piece: 'autre', charge: [part('a1', '615200', 700, 700), part('a2', '615200', 700)] })], [ecart('E1', 700), ecart('E2', 700)]).ecarts
    .forEach((/** @type {any} */ e) => refus(e, /somme-corrigee-deux-fois/, 'chacun garde la ligne que l\'autre corrige'));
});

test('corrections de charges : tout mouvement qui peut être une correction doit être lu, sinon aucune écriture', () => {
  // un mouvement de chaque sorte, à un montant sans rapport avec l'écart
  for (const [compte, debit, credit] of /** @type {[string, number, number][]} */ ([['615200', 0, 13], ['622000', 0, 13], ['758000', 0, 13], ['772000', 0, 13], ['791000', 0, 13], ['701000', 0, 13], ['218400', 0, 13], ['218400', 13, 0], ['280', 0, 0], [X, 13, 0]])) {
    if (compte === '280') continue;
    const r = ranger([CAS1()], [ecart('E1', 700)], avec([l('z', 'OD 30', compte, debit, credit)]));
    assert.deepEqual([r.ok, r.code, r.lignes, r.ecarts], [false, 'mouvements-pas-tous-lus', ['z'], undefined], compte);
    assert.equal(un(CAS1(), 700, avec([l('z', 'OD 30', compte, debit, credit)]), [...LUS, M('z')]).cas, 1, `${compte} : lu, sans rapport`);
  }
  // ce qui n'en est pas un : amortissement, vente, débit du 108 dans une écriture de vente, à-nouveau, charge au débit
  for (const plus of [[l('z', 'DK 30', '281840', 0, 13)], [l('z', 'VE 30', '706100', 0, 13), l('y', 'VE 30', X, 13, 0)], [l('z', 'AN 1', X, 13, 0)], [l('z', 'AC 30', '606000', 13, 0)]]) assert.equal(un(CAS1(), 700, avec(plus)).cas, 1);
  const code = (/** @type {any[]} */ m) => ranger([CAS1()], [ecart('E1', 700)], FEC(), m);
  assert.deepEqual(ranger([CAS1()], [ecart('E1', 700)], avec([l('z', 'OD 30', X, 13, 0), l('y', 'OD 30', '706000', 5, 0)])).lignes, ['z'], '706 au débit : ce n\'est pas une vente');
  assert.deepEqual(code([]).lignes, ['i1']); assert.deepEqual(code([...LUS, ...LUS]).lignes, ['i1'], 'lu deux fois'); assert.deepEqual(code([...LUS, M('a1')]).lignes, ['a1'], 'en trop');
});

test('corrections de charges : correction déjà passée dans l\'exercice clos, vue quel que soit son montant ou son compte', () => {
  const z = (/** @type {string} */ compte, /** @type {number} */ m) => avec([l('z', 'OD 30', compte, 0, m)]);
  for (const [compte, m] of /** @type {[string, number][]} */ ([['615200', 700], ['615200', 699], ['615200', 2512], ['606000', 700], ['772000', 1]])) {
    refus(un(CAS1(), 700, z(compte, m), [...LUS, M('z', { pieces: ['x', 'FACTURE-1'] })]), /^deja-corrige$/, `${compte} ${m} : même pièce`);
    for (const ligne of ['a1', 'a2']) refus(un(CAS1(), 700, z(compte, m), [...LUS, M('z', { pieces: null, lignes: [ligne] })]), /^deja-corrige$/, `${ligne} annulée`);
    assert.equal(un(CAS1(), 700, z(compte, m), [...LUS, M('z', { pieces: null, lignes: ['c1'] })]).cas, 1, 'relevé annulé puis remplacé : autre ligne, ne bloque rien');
    refus(un(CAS1(), 700, z(compte, m), [...LUS, M('z', { pieces: null })]), /^mouvement-non-lu$/);
  }
  // la ligne annulée est le 108 de l'écriture citée, pas la charge : même correction
  for (const compte of ['772000', '758000', '615200']) for (const ligne of ['a1x', 'a2x']) refus(un(CAS1(), 700, avec([l('z', 'OD 30', compte, 0, 700)]), [...LUS, M('z', { pieces: null, lignes: [ligne] })]), /^deja-corrige$/, `${ligne} par le ${compte}`);
  refus(un(CAS2(), 900, z('772000', 900), [...LUS, M('z', { pieces: null, lignes: ['i1x'] })]), /^deja-corrige$/);
  const groupe = avec([l('g4', 'VE 8', '622000', 50, 0), l('z', 'OD 30', '622000', 0, 50)]), g = CAS1({ charge: [part('a1', '615200', 700), part('g1', '615200', 700, 700)] });
  assert.equal(un(g, 700, groupe, [...LUS, M('z', { pieces: null, lignes: ['g4'] })]).cas, 1, 'une autre charge de la même écriture');
  refus(un(CAS2(), 900, z('218400', 13), [...LUS, M('z', { pieces: ['Achat meuble'] })]), /^deja-corrige$/, 'immobilisation gardée, mais sortie');
  refus(un(CAS1(), 700, avec([l('z', 'OD 30', X, 5, 0), l('y', 'OD 30', '467000', 0, 5)]), [...LUS, M('z', { pieces: ['facture 1'] })]), /^deja-corrige$/, 'par le seul 108');
  refus(un(CAS4(), 300, z('614000', 12), [...LUS, M('z', { pieces: ['facture 1'] })]), /^deja-corrige$/);
});

test('corrections de charges : crédit de part privée, jugé sur son bien et ses comptes', () => {
  const p = (/** @type {any} */ part_privee, f = CAS1()) => un(f, 700, avec([l('z', 'OD 30', '614000', 0, 13)]), [...LUS, M('z', { pieces: null, part_privee })]);
  refus(p({ bien: 'studio', comptes: ['615200'] }), /^part-privee-du-meme-bien$/); refus(p({ bien: 'Maison', comptes: ['615200'] }, CAS1({ bien: null })), /^part-privee-du-meme-bien$/, 'bien de l\'écart pas lu');
  assert.equal(p({ bien: 'Maison', comptes: ['615200'] }).cas, 1, 'autre bien'); assert.equal(p({ bien: 'Studio', comptes: ['614000'] }).cas, 1, 'autre compte');
  assert.equal(p({ bien: 'Maison', comptes: ['614000'] }, CAS1({ bien: null })).cas, 1);
  for (const q of [{ bien: 'Maison', comptes: ['6152'] }, { bien: 'Maison', comptes: ['61 5200'] }, { bien: 'Maisson', comptes: ['615200'] }]) {
    const r = ranger([CAS1()], [ecart('E1', 700)], avec([l('z', 'OD 30', '614000', 0, 13)]), [...LUS, M('z', { pieces: null, part_privee: q })]); assert.deepEqual([r.ok, r.code], [false, 'part-privee-inconnue'], JSON.stringify(q));
  }
  for (const bien of ['Maison', 'Garage']) refus(un(CAS1({ bien }), 700), /^bien-inconnu-ou-different-de-la-liste$/, bien);
  refus(ranger([CAS1({ bien: 'Garage' })], [ecart('E1', 700, { bien: null })]).ecarts[0], /^bien-inconnu-ou-different-de-la-liste$/, 'liste sans bien');
  assert.equal(ranger([CAS1()], [ecart('E1', 700, { bien: null })]).avec, 1);
  refus(p({ bien: null, comptes: ['614000'] }), /^part-privee-non-lue$/); refus(p({ bien: 'Maison', comptes: null }), /^part-privee-non-lue$/);
});

test('corrections de charges : immobilisation ou troisième charge que les faits auraient oubliée', () => {
  const sansImmo = CAS1({ piece: 'achat meuble' });
  refus(un(sansImmo, 700), /^immobilisation-oubliee$/, 'dite absente, mais une ligne d\'immobilisation porte cette pièce, à un autre montant');
  refus(un(CAS2(), 900, avec(achat('i2', 'AC 30', '218400', 13)), [...LUS, M('i2', { pieces: ['achat meuble'] })]), /^immobilisation-oubliee$/, 'un morceau oublié');
  refus(un(CAS2(), 900, FEC(), [M('i1')]), /^immobilisation-d-une-autre-piece$/, 'l\'immobilisation citée est un autre achat');
  refus(un(CAS2(), 900, FEC(), [M('i1', { pieces: null, part_privee: { bien: 'Maison', comptes: ['614000'] } })]), /^immobilisation-d-une-autre-piece$/, 'part privée sur une autre ligne : même refus');
  refus(un(CAS1(), 700, avec(achat('z', 'AC 30', '606000', 700))), /^autre-charge-du-meme-montant$/); refus(un(CAS2(), 900, avec(achat('z', 'AC 30', '606000', 900))), /^autre-charge-du-meme-montant$/);
  refus(un(CAS4(), 300, avec(achat('z', 'AC 30', '614000', 300))), /^autre-charge-du-meme-montant$/, 'appels de fonds égaux : laquelle est en trop n\'est pas sûr');
});

test('corrections de charges : ce qui ressemble à un cas sans en être un n\'a jamais d\'écriture', () => {
  const N = /** @type {[string, any, number, RegExp][]} */ ([
    ['payée d\'avance', CAS4({ paye: { clos: 300, correction: 0, preuves: ['cr#1'] } }), 300, /rien-paye-a-la-cloture/], ['paiement pas lu', CAS4({ paye: { clos: null, correction: 300, preuves: ['banque#9'] } }), 300, /rien-paye-a-la-cloture-non-lu/],
    ['due à la clôture', CAS4({ du_cloture: true }), 300, /rien-du-a-la-cloture$/], ['dette pas lue', CAS4({ du_cloture: null }), 300, /rien-du-a-la-cloture-non-lu/],
    ['payée ensuite en partie', CAS4({ paye: { clos: 0, correction: 299, preuves: ['banque#9'] } }), 300, /paye-apres-la-cloture$/], ['suite pas lue', CAS4({ paye: { clos: 0, correction: null, preuves: [] } }), 300, /paye-apres-la-cloture-non-lu/],
    ['charge d\'après, avec une immobilisation', CAS4({ immobilisation: [part('i1', '218400', 900)] }), 300, /aucune-immobilisation$/], ['immobilisation gardée en partie en trop', CAS2({ immobilisation: [part('i1', '218400', 900, 10)] }), 900, /immobilisation-gardee$/],
    ['une seule charge, trop haute', dep({ charge: [part('c1', '614000', 300, 20)], juste: { charge: 280, immobilisation: 0 } }), 20, /hors-de-ce-lot/],
    ['charge oubliée', dep({ juste: { charge: 450, immobilisation: 0 }, paye: { clos: 450, correction: null, preuves: ['banque#3'] } }), -450, /hors-de-ce-lot/],
    ['pièce d\'entretien dans une immobilisation', dep({ immobilisation: [part('i1', '218400', 900, 200)], juste: { charge: 200, immobilisation: 700 }, entretien: true }), -200, /hors-de-ce-lot/],
    ['deux exercices mélangés', CAS1({ rattachement: 'les-deux' }), 700, /exercice-de-la-charge$/], ['exercice pas lu', CAS1({ rattachement: null }), 700, /exercice-de-la-charge-non-lu/],
    ['lignes pas cherchées', CAS1({ charge: null }), 700, /non-lu/], ['immobilisation pas cherchée', CAS1({ immobilisation: null }), 700, /aucune-immobilisation-non-lu/],
    ['entretien en charge et en immobilisation', CAS2({ entretien: true }), 900, /pas-de-l-entretien$/], ['entretien pas lu', CAS2({ entretien: null }), 900, /pas-de-l-entretien-non-lu/],
    ['deux charges et une immobilisation', CAS1({ immobilisation: [part('i1', '218400', 700)] }), 700, /aucune-immobilisation/], ['deux charges en trop et une immobilisation', CAS2({ charge: [part('a1', '615200', 450, 450), part('a2', '615200', 450, 450)] }), 900, /une-charge-en-trop-en-entier/],
    ['charge à passer en immobilisation', CAS2({ immobilisation: [] }), 900, /immobilisation-gardee/], ['immobilisation plus petite', CAS2({ immobilisation: [part('i1', '218400', 899)], juste: { charge: 0, immobilisation: 899 } }), 900, /meme-montant/],
    ['montant juste différent', CAS1({ juste: { charge: 699, immobilisation: 0 } }), 700, /juste-charge$/], ['montant juste pas lu', CAS1({ juste: { charge: null, immobilisation: 0 } }), 700, /juste-charge-non-lu/],
    ['immobilisation juste différente', CAS2({ juste: { charge: 0, immobilisation: 899 } }), 900, /juste-immobilisation$/],
    ['deux charges différentes', CAS1({ charge: [part('a1', '615200', 699), part('a2', '615200', 700, 700)], juste: { charge: 699, immobilisation: 0 } }), 700, /deux-lignes-de-charge-egales/],
    ['effet d\'un centime', CAS1(), 699, /^effet-different$/], ['effet de sens contraire', CAS1(), -700, /^effet-different$/]]);
  for (const [n, f, effet, re] of N) refus(un(f, effet), re, n);
  for (const nature of ['pret', 'vente', 'retenue-plateforme', 'interets-courus', 'inconnue']) refus(un({ id: 'E1', nature }, -700), new RegExp(`^hors-de-ce-lot \\| ${nature}$`));
});

test('corrections de charges : chaque ligne citée est vérifiée au FEC', () => {
  refus(un(CAS1(), 700, avec([], 'a1')), /ligne-introuvable/); refus(un(CAS1({ charge: [part('a1', '614000', 700), part('a2', '615200', 700, 700)] }), 700), /ligne-differente/, 'autre compte');
  refus(un(CAS1(), 700, avec([l('a1', 'AC 1', '615200', 699, 0)], 'a1')), /ligne-differente/, 'part plus grande que la ligne');
  refus(un(CAS1(), 700, avec([l('a1', 'AC 1', '615200', 0, 700)], 'a1'), [...LUS, M('a1')]), /ligne-differente/, 'au crédit'); refus(un(CAS1(), 700, avec([l('a1', 'AC 1', '615200', 700, 5)], 'a1'), [...LUS, M('a1')]), /ligne-differente/, 'débit et crédit');
  refus(un(CAS1(), 700, avec([l('a1', 'AC 1', '615200', 700, 0, `${AN - 1}-12-31`)], 'a1')), /ligne-hors-exercice/); refus(un(CAS2({ immobilisation: [part('o1', '218400', 900)] }), 900), /ligne-hors-exercice/, 'à-nouveau');
  refus(un(CAS2({ charge: [part('i1', '218400', 900, 900)], immobilisation: [part('i1', '218400', 900)] }), 900), /ligne-differente/, 'une charge est en classe 6');
  refus(un(CAS2({ immobilisation: [part('i9', '281840', 900)] }), 900, avec(achat('i9', 'AC 33', '281840', 900))), /ligne-differente/, 'un amortissement n\'est pas une immobilisation');
});

test('corrections de charges : seuls les écarts prouvés de l\'exercice, avec un effet, sont rangés', () => {
  const r = ranger([CAS1(), CAS1({ id: 'E2', piece: 'autre' })], [ecart('E1', 700), ecart('E2', 700, { etat: 'soupconnee' }), ecart('E3', 5, { retire: 'faux' }), ecart('E4', null), ecart('E5', 9, { annee: AN - 1 }), ecart('E6', 9, { entite: 'SCI' })]);
  assert.deepEqual([r.statut, r.avec, r.sans, r.hors], ['proposee', 1, 0, { a_prouver: 1, sans_effet: 1, info: 1 }]); assert.deepEqual(r.ecarts.map((/** @type {any} */ e) => e.id), ['E1']); assert.deepEqual(r.faits_sans_ecart, ['E2']);
});

test('corrections de charges : faits absents, en double ou mal écrits = cet écart seul sans écriture', () => {
  const deux = [ecart('E1', 700), ecart('E2', 300)], bon = CAS4({ id: 'E2', piece: 'facture 2' });
  for (const [faits, re] of /** @type {[any[], RegExp][]} */ ([[[], /faits-absents/], [[CAS1(), CAS1()], /faits-en-double/], [[CAS1({ inconnu: 1 })], /faits-illisibles/], [[CAS1({ piece: ' - ' })], /faits-illisibles/], [[CAS1({ piece: 12 })], /faits-illisibles/], [[CAS1({ bien: '' })], /faits-illisibles/],
    [[CAS1({ charge: [part('a1', '615200', 7.5), part('a2', '615200', 7.5, 7.5)] })], /faits-illisibles/], [[CAS1({ charge: [part('a1', '615200', 700), part('a1', '615200', 700, 700)] })], /faits-illisibles/], [[{ id: 'E1', nature: 'pret', plus: 1 }], /faits-illisibles/],
    [[CAS1({ charge: [part('a1', '615200', 700), part('a2', '615200', 700, 701)] })], /faits-illisibles/], [[CAS1({ paye: { clos: null, correction: null } })], /faits-illisibles/], [[CAS1({ paye: { clos: 700, correction: null, preuves: null } })], /faits-illisibles/], [[CAS1({ paye: { clos: 700, correction: null, preuves: [] } })], /faits-illisibles/], [[CAS1({ paye: { clos: 700, correction: null, preuves: [7] } })], /faits-illisibles/], [[CAS1({ paye: { clos: 0, correction: null, preuves: ['x'] } })], /faits-illisibles/], [[CAS1({ paye: { clos: null, correction: null, preuves: [] } })], /faits-illisibles/], [[CAS1({ id: { toString: 1 } })], /faits-absents/], [[CAS1({ id: 1 })], /faits-absents/]])) {
    const r = ranger([...faits, bon], deux); refus(r.ecarts[0], re); assert.equal(r.ecarts[1].cas, 4);
  }
});

test('corrections de charges : liste, FEC, mouvements ou faits illisibles = une erreur dite, aucune écriture', () => {
  const ok = [ecart('E1', 700)], code = (/** @type {any} */ p, e = ok, /** @type {any} */ fec = FEC()) => { const r = ranger([CAS1()], e, fec, LUS, p); assert.equal(r.ok, false); assert.equal(r.ecarts, undefined); return r.code; };
  assert.equal(code({ liste: null }), 'liste-absente'); assert.equal(code({ liste: {} }), 'liste-illisible'); assert.equal(code({}, [...ok, /** @type {any} */ ({ id: 'E9' })]), 'liste-illisible');
  for (const fec of [null, [], [null], avec([l('a1', 'AC 9', '615200', 1, 0)]), avec([l('z', 'AC 9', '615200', 1.5, 0)]), avec([{ ...l('z', 'AC 9', '615200', 1, 0), champs: { debit: 1, credit: 0 } }]), avec([l('z', 'OD 30', '615200', -700, 0)]), avec([l('z', 'OD 30', '615200', 0, -700)]),
    avec([l('z', 'AN 1', '615200', 5, 0)]), avec([l('z', 'AN 1', '706000', 0, 5)]), FEC().map((x) => ({ ...x, date: `${AN - 1}-05-10` }))]) assert.equal(code({}, ok, fec), 'fec-illisible');
  for (const faits of [null, FAITS([], LUS, { version: 'corrections-faits-2' }), FAITS([null]), FAITS([], [null]), FAITS([], [M('i1', { pieces: [] })]), FAITS([], [M('i1', { plus: 1 })]), FAITS([], [M('i1', { part_privee: { bien: 'x' } })]), FAITS([], [M('i1', { lignes: ['inconnue'] })]), FAITS([], [M('i1', { lignes: ['i1'] })]),
    new Proxy({}, { ownKeys() { throw new Error('x'); } })]) assert.equal(code({ faits }), 'faits-illisibles');
  assert.equal(code({ fec: avec([l('z', 'OD 30', '606000', 13, 0)]) }), 'fec-illisible', 'écriture déséquilibrée');
  assert.equal(/** @type {any} */ (corrigerCharges)().code, 'demande-illisible'); assert.equal(code({ biens: undefined }), 'demande-illisible'); assert.equal(code({ biens: [''] }), 'demande-illisible');
  assert.equal(code({ exercice: String(AN) }), 'demande-illisible'); assert.equal(code({ entite: undefined }), 'demande-illisible');
  assert.equal(code({ faits: FAITS([], LUS, { exercice: AN - 1 }) }), 'faits-d-un-autre-exercice'); assert.equal(code({ entite: 'SCI' }), 'faits-d-un-autre-exercice'); assert.equal(code({ individuel: false }), 'entite-hors-du-choix', 'une société n\'est jamais visée');
});

test('corrections de charges : facture payée deux fois = créance sur le fournisseur, jamais un débit de l\'exploitant', () => {
  const p = (/** @type {number | null} */ clos, /** @type {any} */ preuves, /** @type {number | null} */ correction = 0) => ({ paye: { clos, correction, preuves } });
  refus(un(CAS1(p(1400, ['cr#1', 'banque#2'])), 700), /^paye-deux-fois$/, 'payée deux fois au fournisseur');
  refus(un(CAS2(p(901, ['cr#1'])), 900), /^paye-deux-fois$/, 'un centime de plus que la juste dépense');
  const une = un(CAS1(p(700, ['cr#1'])), 700); assert.equal(une.cas, 1); assert.deepEqual(une.paiement, ['cr#1'], 'la clé du fait de paiement est citée');
  assert.equal(un(CAS2(p(900, ['cr#2', 'cr#3'])), 900).cas, 2, 'acompte et solde : un seul paiement, au total');
  const r = ranger([CAS1()], [ecart('E1', 700)]); assert.equal(r.ecarts[0].verification, 'double-paiement-pas-verifie'); assert.equal(r.paiements_non_verifies, 1, 'paiement pas lu : dit et compté');
  assert.equal(ranger([CAS1(p(700, ['cr#1']))], [ecart('E1', 700)]).paiements_non_verifies, 0);
  const marque = un(CAS1(p(700, ['cr#1'], null)), 700); assert.deepEqual([marque.paiement, marque.verification], [['cr#1'], 'double-paiement-pas-verifie'], 'clés lues gardées avec la marque');
  assert.equal(un(CAS1(p(700, ['cr#1'])), 700).verification, undefined);
  refus(un(CAS1(p(0, [])), 700), /^aucun-paiement$/, 'lu, payée par personne');
  for (const m of [M('z', { pieces: null, lignes: ['c1'] }), M('z', { pieces: null, part_privee: { bien: 'Maison', comptes: ['614000'] } })]) refus(un(CAS1(), 700, avec(achat('z', 'AC 30', '218400', 13)), [...LUS, m]), /immobilisation-piece-non-lue/, 'pièce de l\'immobilisation pas lue');
  assert.deepEqual(un(CAS4(), 300).paiement, ['banque#9'], 'cas 4 : la clé du paiement de l\'exercice de correction');
  refus(un(CAS1(p(700, ['cr#1'], 700)), 700), /^paye-deux-fois$/, 'second paiement dans l\'exercice de correction');
  refus(un(CAS2(p(900, ['cr#1', 'b#2'], 900)), 900), /^paye-deux-fois$/);
  refus(un(CAS1(p(null, ['b#2'], 1400)), 700), /^paye-deux-fois$/, 'clôture pas lue, deux paiements ensuite');
  refus(un(CAS1(p(0, ['b#2'], 1400)), 700), /^paye-deux-fois$/);
  assert.equal(un(CAS1(p(700, ['cr#1'], null)), 700).verification, 'double-paiement-pas-verifie', 'suite pas lue');
  assert.equal(un(CAS1(p(null, ['b#1'], 700)), 700).verification, 'double-paiement-pas-verifie', 'clôture pas lue');
  refus(un(CAS4({ paye: { clos: 0, correction: 300, preuves: [] } }), 300), /faits-illisibles/, 'paiement ensuite déclaré lu sans sa clé');
  for (const x of [NaN, Infinity]) assert.equal(ranger([CAS1(p(x, ['cr#1']))], [ecart('E1', 700)]).code, 'faits-illisibles', 'nombre non fini : jamais « pas lu »');
});

test('corrections de charges : ligatures et lettres liées comparées comme leurs lettres', () => {
  const fec = avec(achat('b1', 'AC 20', '615200', 600)), f2 = (/** @type {string} */ piece) => CAS1({ id: 'E2', piece, charge: [part('b1', '615200', 600), part('a2', '615200', 600, 600)], juste: { charge: 600, immobilisation: 0 } });
  for (const [a, b] of [['Cœur', 'coeur'], ['Æther', 'aether'], ['Straße', 'strasse'], ['ﬁltre', 'filtre'], ['Œuvre', 'OEUVRE']]) {
    ranger([CAS1({ piece: a }), f2(b)], [ecart('E1', 700), ecart('E2', 600)], fec).ecarts.forEach((/** @type {any} */ e) => refus(e, /somme-corrigee-deux-fois/, `${a} = ${b}`));
  }
});

test('corrections de charges : base de la part privée en comptes de charge seulement, compte crédité compris', () => {
  const lu = (/** @type {any} */ part_privee, compte = '614000') => ranger([CAS1()], [ecart('E1', 700)], avec([l('z', 'OD 30', compte, 0, 13)]), [...LUS, M('z', { pieces: null, part_privee })]);
  assert.equal(lu({ bien: 'Maison', comptes: ['614000'] }, '772000').ecarts[0].cas, 1, 'vrai cas : le 108 de l\'écriture de part privée porte aussi la part privée');
  assert.equal(lu({ bien: 'Maison', comptes: ['218400'] }).code, 'faits-illisibles', 'base hors classe 6');
  refus(lu({ bien: 'Studio', comptes: ['614000'] }, '615200').ecarts[0], /^part-privee-du-meme-bien$/, 'compte crédité = compte de la charge en trop, absent de la base écrite');
});

test('corrections de charges : amortissement ou dépréciation en contrepartie, ligne de classe 3, juste charge du cas 2, cas 4 sans suite', () => {
  for (const c of ['281840', '291000']) refus(un(CAS1(), 700, avec([l('z', 'AC 1', c, 0, 5)])), /ecriture-avec-amortissement-ou-depreciation/, c);
  refus(un(CAS1(), 700, avec([l('z', 'AC 1', '310000', 0, 5)])), /ecriture-avec-un-tiers/, 'classe 3');
  refus(un(CAS2({ juste: { charge: 900, immobilisation: 900 } }), 900), /juste-charge/);
  refus(un(CAS4({ paye: { clos: 0, correction: 0, preuves: [] } }), 300), /paye-apres-la-cloture$/, 'aucune charge payée dans l\'exercice de correction');
  const r = ranger([CAS1()], [ecart('E1', 700)], [...FEC(), FEC()[0]]); assert.deepEqual([r.ok, r.code], [false, 'fec-illisible'], 'clé en double dans un FEC équilibré');
  assert.ok(LIMITES.some((x) => /cas 4/.test(x)) && LIMITES.some((x) => /pas un écart/.test(x)));
});
