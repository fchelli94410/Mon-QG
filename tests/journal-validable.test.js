// Lot journal-validable-2 (action 77, e1) : un journal rangé est-il validable, et sinon pourquoi. Données inventées ; réglages réels, sans montant.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { REGLAGES, jugerJournal } from '../compta/preuves/journal-validable.js';
import { controlePartPrivee } from '../compta/preuves/part-privee-controle.js';
import { attenduDe } from '../compta/preuves/forme-journaux.js';
import { avecSommesDues } from '../compta/preuves/somme-due-plateformes.js';
import { JEUX_PLATEFORMES, restesIntermediaires } from '../compta/preuves/journal-plateformes.js';
import { ecrituresFinAnnee } from '../compta/preuves/journal-fin-annee.js';
import { ecrituresRangees } from '../api/_compta_journal_entite.js';
import { copie, juste, sansLimite } from './monde-journaux-justes.js';
import { AN, D, P, idDe, monde } from './monde-sans-justificatif.js';

const req = createRequire(import.meta.url), CALCUL = 'c'.repeat(64), FIN = '2031-12-31', APRES = '2032-01-01';
/** location meublée dont tous les intermédiaires sont des plateformes : seul cas validable tant que le papier des autres n'est pas rangé */
const PF = copie(REGLAGES); PF.journaux.lmnp.intermediaires = Object.fromEntries(Object.entries(PF.journaux.lmnp.intermediaires).filter(([f]) => JEUX_PLATEFORMES.includes(f)));
const RUBRIQUES = ['dotations', 'interets-courus', 'sejours-a-recevoir', 'charges-d-avance', 'dettes-fournisseurs', 'sorties', 'produits-constates-avance', 'versements-en-transit', 'part-privee']; // lot b9-transit-avance-1 (2), lot a7-part-privee-1
const ligne = (/** @type {string} */ compte, debit = 0, credit = 0, statut = 'reliee') => ({ compte, aux: null, debit, credit, statut, raison: null });
const ecriture = (/** @type {any[]} */ lignes, date = '2031-05-04') => ({ date, origine: 'banque', lignes });
const soldes = (/** @type {any} */ cfg) => Object.entries(cfg.comptes).map(([compte, num]) => ({ compte, num, date: FIN, attendu: 5, journal: 5, egal: true })); // inventé
const vide = () => ({ debit: 0, credit: 0, solde: 0, statut: 'prouve', a_prouver: 0 });

/** société juste */
function societe(entite = 'FCI') {
  const v = juste('societe', { ...attenduDe(entite, 2031, REGLAGES.journaux) }), cfg = REGLAGES.journaux.entites[entite];
  v.ecritures = [ecriture([ligne('512001', 700), ligne('706000', 0, 700)])]; // inventé
  v.balance = { 512001: vide(), 706000: vide() }; // inventé
  v.controles.soldes_banque = soldes(cfg);
  v.controles.arretes = { total: 12, controles: 12, egaux: 12, ecarts: [], non_controles: [] }; // inventé
  return v;
}
/** location meublée juste, avec la forme que le vrai code range pour les plateformes */
function meuble(R = PF) {
  const v = juste('lmnp', { ...attenduDe('LMNP', 2031, R.journaux), calcul: CALCUL }), cfg = R.journaux.lmnp;
  v.calcul = CALCUL;
  v.journal.ecritures = [ecriture([ligne('512010', 700), ligne('706000', 0, 700)])]; // inventé
  v.journal.prets = R.prets.filter((/** @type {any} */ p) => p.comptes.length).map((/** @type {any} */ p) => ({ pret: p.id, compte: p.comptes[0], etat: 'partage', complet: true, ecart_restant_du: 0 }));
  v.journal.balance = Object.fromEntries(['512010', '706000', ...R.prets.flatMap((/** @type {any} */ p) => [...p.comptes, ...(p.compte_differes ? [p.compte_differes] : [])]), '164800', '168840'].map((c) => [c, vide()])); // inventé
  v.journal.controles_banque.soldes = soldes(cfg);
  v.journal.controles_banque.releves = Object.keys(cfg.comptes).map((compte, i) => ({ compte, releve: 'r', etat: i ? 'juste' : 'à cheval', fin: FIN }));
  v.fin_annee.familles = RUBRIQUES.map((famille) => ({ famille, etat: 'complete' }));
  const fam = Object.keys(cfg.intermediaires).map((famille) => ({ famille, etat: 'complete', biens: ['x'] }));
  v.plateformes.familles = fam.filter((f) => JEUX_PLATEFORMES.includes(f.famille)); v.gerants.familles = fam.filter((f) => !JEUX_PLATEFORMES.includes(f.famille)); v.conciergerie.familles = [];
  v.plateformes.restes = restesIntermediaires(cfg.intermediaires, {}, v.plateformes.familles).map((r) => ({ ...r, ...(JEUX_PLATEFORMES.includes(r.famille) ? { du: 0, ecart: 0, du_statut: 'lue', du_raisons: [], du_attente: [], du_dit: 'x' } : { attendu: 0, egal: true, imprime: null }) }));
  return v;
}
const comparaison = () => { const f = juste('fec-lmnp', { an: 2031, calcul: CALCUL }); f.calcul = CALCUL; return f; };
const S = (/** @type {any} */ journal, /** @type {any} */ plus = {}, R = REGLAGES) => jugerJournal({ entite: 'FCI', an: 2031, jour: APRES, a_jour: true, journal, ...plus }, R);
const M = (/** @type {any} */ journal, /** @type {any} */ plus = {}, R = PF) => sansLimite(jugerJournal({ entite: 'LMNP', an: 2031, jour: APRES, a_jour: true, journal, comparaison: comparaison(), ...plus }, R)); // lot hors-suivis-a-prouver-1 : limite jugée à part
const dit = (/** @type {any} */ r) => { assert.equal(r.validable, r.raisons.length === 0); return r.raisons.map((/** @type {any} */ x) => `${x.champ}=${x.vu}(${x.nombre})`); };
/** juge une copie abîmée */
const abime = (/** @type {(v: any) => void} */ f, /** @type {any} */ plus = {}, R = PF) => { const v = meuble(R); f(v); return dit(M(v, plus, R)); };
const abimeS = (/** @type {(v: any) => void} */ f, /** @type {any} */ plus = {}) => { const v = societe(); f(v); return dit(S(v, plus)); };

test('journal entièrement juste, exercice fini, dit à jour : validable, sans raison', () => {
  assert.deepEqual(S(societe()), { validable: true, raisons: [], en_attente: { nombre: 0, montant: 0, par_raison: [] }, pret: false });
  assert.deepEqual(S(societe('CHELSY'), { entite: 'chelsy' }), { validable: true, raisons: [], en_attente: { nombre: 0, montant: 0, par_raison: [] }, pret: false });
  assert.deepEqual(M(meuble()), { validable: true, raisons: [], en_attente: { nombre: 0, montant: 0, par_raison: [] }, pret: false });
  assert.ok(!JSON.stringify(meuble().plateformes.restes).includes('egal'), 'forme du vrai code : jamais « egal » pour une plateforme');
});

// lot chelsy-arretes : plus aucune entité réelle sans l'option ; le cas reste testé sur une copie des réglages sans elle
const SA = copie(REGLAGES); delete SA.journaux.entites.CHELSY.arretes;
test('société sans arrêtés réglés : relevés non contrôlés un par un, une seule raison ; ventes pas demandées', () => {
  const S = (/** @type {any} */ journal, /** @type {any} */ plus = {}) => jugerJournal({ entite: 'FCI', an: 2031, jour: APRES, a_jour: true, journal, ...plus }, SA);
  const v = juste('societe', { ...attenduDe('CHELSY', 2031, SA.journaux) }), C = { entite: 'CHELSY' };
  v.ecritures = [ecriture([ligne('512001', 700), ligne('706000', 0, 700)])]; // inventé
  v.balance = { 512001: vide(), 706000: vide() }; // inventé
  v.controles.soldes_banque = soldes(SA.journaux.entites.CHELSY); delete v.controles.ventes;
  for (const x of [undefined, null, {}, [], { total: 0 }]) { v.controles.arretes = x; assert.deepEqual(dit(S(v, C)).filter((y) => /non contrôlés/.test(y)), ['.controles.arretes=relevés de l\'exercice non contrôlés un par un(1)'], JSON.stringify(x)); }
  delete v.controles.arretes; assert.equal(S(v, C).raisons.length, 1); assert.equal(S(v, C).raisons[0].permanent, true);
  v.controles.arretes = { total: 3 }; assert.ok(dit(S(v, C)).includes('.controles.arretes.egaux=absent(1)'), 'arrêtés à moitié rangés : jugés en entier');
});

test('« ok » vrai ne suffit pas : ventes, statuts, lignes et compte d\'attente ouverts sont chacun une raison', () => {
  const r = abimeS((v) => { v.controles.ventes.a_prouver = 2; v.statuts = [{ statut: 'a-prouver' }]; v.ecritures.push(ecriture([ligne('512001', 5), ligne('471000', 0, 5, 'a-prouver')])); v.balance['471000'] = { ...vide(), statut: 'a-prouver' }; }); // inventé
  for (const c of ['.controles.ventes.a_prouver=différent(1)', '.statuts[].statut=a-prouver(1)', '.ecritures[].lignes[].statut=a-prouver(1)', '.balance.*.statut=a-prouver(1)', '.ecritures[].lignes[].compte=compte d\'attente, référence de la ligne en face non rangée(1)']) assert.ok(r.includes(c), c);
});

test('compte d\'attente : chaque ligne bloque, ni le solde ni le montant ni le statut ne suffit ; autres numéros vus aussi', () => {
  const paire = (/** @type {string} */ c) => (/** @type {any} */ v) => { const j = v.journal || v; j.ecritures.push(ecriture([ligne('512001', 9), ligne(c, 0, 9)]), ecriture([ligne('512001', 0, 9), ligne(c, 9)])); j.balance[c] = vide(); }; // inventé
  for (const c of ['471000', '47100000', '472000', '473000', '474000', '475100']) { // inventé
    assert.deepEqual(abimeS(paire(c)), ['.ecritures[].lignes[].compte=compte d\'attente, référence de la ligne en face non rangée(2)'], c);
    assert.deepEqual(abime(paire(c)), ['.journal.ecritures[].lignes[].compte=compte d\'attente, référence de la ligne en face non rangée(2)'], c);
  }
  assert.deepEqual(abimeS(paire('476000')), [], 'écart de conversion : pas un compte d\'attente'); // inventé
  assert.deepEqual(abimeS((v) => { v.balance['472000'] = { ...vide(), statut: 'prouve' }; }), ['.balance.*=compte d\'attente sans ligne vue(1)']); // inventé
  const R = copie(REGLAGES); R.journaux.entites.FCI.attente = '478000'; const v = societe(); paire('478000')(v); assert.deepEqual(dit(S(v, {}, R)), ['.ecritures[].lignes[].compte=compte d\'attente, référence de la ligne en face non rangée(2)'], 'compte des réglages d\'une autre racine'); // inventé
  for (const x of [undefined, null, '', 471]) { R.journaux.entites.FCI.attente = x; assert.deepEqual(dit(S(societe(), {}, R)), ['compte d\'attente=attendu non fourni(1)']); }
});

test('virements internes : chaque montant va deux à deux dans son compte, aucune ligne à prouver', () => {
  const p = (/** @type {any[]} */ ls) => (/** @type {any} */ v) => { for (const l of ls) v.ecritures.push(ecriture([ligne('512001', l.credit, l.debit), l])); for (const l of ls) v.balance[l.compte] = vide(); }, V = '.ecritures[].lignes[].compte=', F = 'virement interne sans son autre côté'; // inventé
  assert.deepEqual(abimeS(p([ligne('580000', 9), ligne('580000', 0, 9)])), []); // inventé
  assert.deepEqual(abimeS(p([ligne('580000', 9), ligne('580000', 0, 4), ligne('580000', 0, 5)])), [`${V}${F}(3)`], 'total nul, montants dépareillés'); // inventé
  assert.deepEqual(abimeS(p([ligne('580000', 9), ligne('581000', 0, 9)])), [`${V}${F}(2)`], 'deux comptes différents'); // inventé
  assert.deepEqual(abimeS(p([ligne('580000', 9), ligne('580000', 9), ligne('580000', 0, 9)])), [`${V}${F}(1)`]); // inventé
  assert.ok(abimeS(p([ligne('580000', 9, 0, 'a-prouver'), ligne('580000', 0, 9)])).includes(`${V}virement interne à prouver(1)`)); // inventé
  assert.ok(abimeS(p([ligne('580000', 9, 0, 'repris-cabinet'), ligne('580000', 0, 9)])).includes(`${V}virement interne à prouver(1)`)); // inventé
  assert.ok(abime((v) => { v.journal.ecritures.push(ecriture([ligne('580000', 9, 0, 'a-prouver'), ligne('580000', 0, 9, 'a-prouver')])); v.journal.balance['580000'] = vide(); }).includes('.journal.ecritures[].lignes[].compte=virement interne à prouver(2)'), 'la liste ne bloque pas ce statut en location meublée'); // inventé
  for (const l of [ligne('580000', 9.5), ligne('580000'), ligne('580000', 9, 9), ligne('580000', -9), { ...ligne('580000'), debit: '9' }]) assert.ok(abimeS(p([l])).includes(`${V}virement interne illisible(1)`), JSON.stringify(l)); // inventé
  assert.deepEqual(abimeS((v) => { v.balance['580000'] = vide(); }), ['.balance.*=virement interne sans ligne vue(1)']); // inventé
  const R = copie(REGLAGES); R.journaux.entites.FCI.virement_interne = '590000'; const w = societe(); p([ligne('590000', 9)])(w); assert.deepEqual(dit(S(w, {}, R)), [`${V}${F}(1)`], 'compte des réglages d\'une autre racine'); delete R.journaux.entites.FCI.virement_interne; assert.deepEqual(dit(S(societe(), {}, R)), ['compte de virement interne=attendu non fourni(1)']); // inventé
});

test('dates : chaque écriture porte un vrai jour de l\'exercice', () => {
  const d = (/** @type {any} */ date) => abimeS((v) => { v.ecritures.push({ ...v.ecritures[0], date }); });
  for (const x of ['2031-01-01', FIN]) assert.deepEqual(d(x), []);
  for (const x of ['2030-12-31', '2032-01-01']) assert.deepEqual(d(x), ['.ecritures[].date=autre année(1)']);
  for (const x of ['2031-02-30', '2031-13-01', '31/12/2031', 20310504, '', '2031-05-04T10:00']) assert.deepEqual(d(x), ['.ecritures[].date=illisible(1)'], String(x));
  for (const x of [undefined, null]) assert.deepEqual(d(x), ['.ecritures[].date=absent(1)']);
  assert.deepEqual(abime((v) => { v.journal.ecritures = Array.from({ length: 3 }, () => ({ ...v.journal.ecritures[0], date: '2030-05-04' })); }), ['.journal.ecritures[].date=autre année(3)']);
});

test('exercice pas fini, ou jour non dit : bloque ; dès le 1er janvier suivant : passe', () => {
  for (const jour of ['2031-06-30', FIN]) assert.deepEqual(dit(S(societe(), { jour })), ['exercice=pas fini(1)']);
  for (const jour of [undefined, null, '', '2032-02-30', 20320101, new Date()]) assert.deepEqual(dit(S(societe(), { jour })), ['exercice=attendu non fourni(1)'], String(jour));
  for (const an of [undefined, null, '2031', 2031.5]) assert.ok(dit(S(societe(), { an })).includes('exercice=attendu non fourni(1)'), String(an));
});

test('soldes de banque : exactement les comptes des réglages, une fois chacun, au 31/12', () => {
  const lieux = /** @type {[any, string, (v: any) => any][]} */ ([[abimeS, '.controles.soldes_banque[].compte', (v) => v.controles.soldes_banque], [abime, '.journal.controles_banque.soldes[].compte', (v) => v.journal.controles_banque.soldes]]);
  for (const [f, champ, de] of lieux) {
    assert.deepEqual(f((/** @type {any} */ v) => { const s = de(v); s[1] = copie(s[0]); }), [`${champ}=en double(1)`, `${champ}=manquant(1)`]);
    assert.deepEqual(f((/** @type {any} */ v) => { de(v)[1].compte = 'zorglub'; }), [`${champ}=en trop(1)`, `${champ}=manquant(1)`]);
    assert.deepEqual(f((/** @type {any} */ v) => { const s = de(v); [s[0].num, s[1].num] = [s[1].num, s[0].num]; }), [`${champ}=en trop(2)`, `${champ}=manquant(2)`], 'numéros échangés');
    assert.deepEqual(f((/** @type {any} */ v) => { const s = de(v); s.push({ ...s[0], compte: 'zorglub' }, { ...s[0], compte: 'zorglub' }); }).filter((/** @type {string} */ x) => x.startsWith(champ)), [`${champ}=en trop(2)`]);
    assert.deepEqual(f((/** @type {any} */ v) => { de(v)[0].egal = false; }), [`${champ.replace('compte', 'egal')}=false(1)`]);
  }
  assert.equal(abimeS((v) => { v.controles.soldes_banque[1].date = '2031-11-30'; }).length, 1, 'société, autre jour'); assert.equal(abimeS((v) => { delete v.controles.soldes_banque[1].date; }).length, 1, 'société, date absente');
  assert.deepEqual(abime((v) => { v.journal.controles_banque.soldes[0].date = '2031-11-30'; delete v.journal.controles_banque.soldes[1].date; }), ['.journal.controles_banque.soldes[].date=absent(1)', '.journal.controles_banque.soldes[].date=autre jour(1)']);
});

test('relevés de la location meublée : au moins un relevé de l\'exercice par compte suivi', () => {
  const C = '.journal.controles_banque.releves[].compte=compte suivi sans relevé de l\'exercice';
  assert.deepEqual(abime((v) => { v.journal.controles_banque.releves.pop(); }), [`${C}(1)`]);
  assert.deepEqual(abime((v) => { for (const r of v.journal.controles_banque.releves) r.etat = 'hors exercice'; }), [`${C}(${Object.keys(PF.journaux.lmnp.comptes).length})`]);
  assert.ok(abime((v) => { v.journal.controles_banque.releves[1].etat = 'faux'; }).includes(`${C}(1)`), 'relevé faux : ne compte pas');
});

test('comptes intermédiaires : exactement les couples famille et compte des réglages', () => {
  const C = '.plateformes.restes[].compte=', n = Object.keys(PF.journaux.lmnp.intermediaires).length, R = (/** @type {any} */ v) => v.plateformes.restes;
  assert.deepEqual(abime((v) => { v.plateformes.restes = []; }), [`${C}manquant(${n})`]);
  assert.deepEqual(abime((v) => { R(v).pop(); }), [`${C}manquant(1)`]);
  assert.deepEqual(abime((v) => { R(v).push(copie(R(v)[0])); }), [`${C}en double(1)`]);
  assert.deepEqual(abime((v) => { [R(v)[0].compte, R(v)[1].compte] = [R(v)[1].compte, R(v)[0].compte]; }), [`${C}en trop(2)`, `${C}manquant(2)`]);
  const sans = copie(PF); sans.journaux.lmnp.intermediaires = {}; assert.ok(dit(M(meuble(), {}, sans)).includes('comptes intermédiaires=attendu non fourni(1)'));
  assert.ok(abime((v) => { R(v).push({ ...R(v)[0], famille: 'zorglub' }); }).includes(`${C}en trop(1)`));
});

test('rubriques : fin d\'année et intermédiaires au complet, une fois chacune', () => {
  const F = '.fin_annee.familles[].famille=', G = 'familles des intermédiaires=';
  assert.deepEqual(abime((v) => { v.fin_annee.familles.pop(); }), [`${F}manquant(1)`]);
  assert.deepEqual(abime((v) => { v.fin_annee.familles.push({ famille: 'dotations', etat: 'complete' }, { famille: 'zorglub', etat: 'complete' }); }), [`${F}en double(1)`, `${F}en trop(1)`]);
  assert.deepEqual(abime((v) => { v.plateformes.familles.pop(); }), [`${G}manquant(1)`]);
  assert.deepEqual(abime((v) => { v.gerants.familles = [{ famille: 'airbnb', etat: 'complete' }]; }), [`${G}en double(1)`]);
  assert.ok(abime((v) => { v.gerants.familles.pop(); }, {}, REGLAGES).includes(`${G}manquant(1)`), 'gérant sans sa famille');
  assert.deepEqual([...ecrituresFinAnnee({ an: AN }).familles.map((/** @type {any} */ x) => x.famille), controlePartPrivee({ an: AN, ecritures: [], partPrivee: null, journalCarte: null }).famille], RUBRIQUES, 'mêmes rubriques que le vrai code (part-privee : ajoutée après le journal, lot a7-part-privee-1)');
});

test('plateforme : seule une somme due lue et un écart de zéro passent', () => {
  const D0 = '.plateformes.restes[].du_statut=', f = (/** @type {any} */ x) => abime((v) => { Object.assign(v.plateformes.restes[0], x); });
  assert.deepEqual(f({ ecart: 0, du_statut: 'lue', du: 12 }), []); // inventé
  assert.deepEqual(f({ ecart: 5 }), ['.plateformes.restes[].ecart=différent(1)']); assert.deepEqual(f({ ecart: null }), ['.plateformes.restes[].ecart=différent(1)']);
  assert.deepEqual(f({ du_statut: 'a-prouver' }), [`${D0}a-prouver(1)`]); assert.deepEqual(f({ du_statut: 'inconnue', ecart: null }), ['.plateformes.restes[].ecart=différent(1)', `${D0}inconnue(1)`].sort());
  assert.deepEqual(f({ egal: false }), ['.plateformes.restes[].egal=false(1)']);
  assert.deepEqual(f({ du_statut: 'zorglub' }), [`${D0}hors liste(1)`]); assert.deepEqual(f({ egal: true, du_statut: 'a-prouver' }), [`${D0}a-prouver(1)`], '« egal » ne remplace pas la somme due');
  assert.deepEqual(abime((v) => { delete v.plateformes.restes[0].du_statut; delete v.plateformes.restes[0].ecart; }), ['.plateformes.restes[].du_statut=absent(1)', '.plateformes.restes[].ecart=absent(1)']);
});

test('gérant, conciergerie ou famille inconnue : bloque toujours, « egal » ne compare pas au papier', () => {
  const C = '.plateformes.restes[].egal=solde pas comparé au papier de l\'intermédiaire', autres = Object.keys(REGLAGES.journaux.lmnp.intermediaires).filter((x) => !JEUX_PLATEFORMES.includes(x)).length;
  assert.deepEqual(dit(M(meuble(REGLAGES), {}, REGLAGES)), [`${C}(${autres})`]); assert.equal(M(meuble(REGLAGES), {}, REGLAGES).raisons[0].permanent, true);
  for (const x of [{ egal: false }, { egal: undefined }, { imprime: 0 }, { du_statut: 'lue', ecart: 0 }]) assert.ok(abime((v) => { Object.assign(v.plateformes.restes.find((/** @type {any} */ r) => !JEUX_PLATEFORMES.includes(r.famille)), x); }, {}, REGLAGES).includes(`${C}(${autres})`), JSON.stringify(x));
  for (const famille of ['zorglub', undefined, null, 'constructor']) assert.ok(abime((v) => { v.plateformes.restes[0].famille = famille; }).includes(`${C}(1)`), String(famille));
});

test('emprunts : chaque prêt réglé a son résumé, chaque compte 164 ou 1688 a son prêt', () => {
  const P1 = '.journal.prets[].pret=', B = '.journal.balance.*=compte d\'emprunt sans prêt réglé', p = (/** @type {(v: any) => void} */ f) => abime(f);
  assert.deepEqual(p((v) => { v.journal.prets.pop(); }), [`${P1}manquant(1)`]);
  assert.deepEqual(p((v) => { v.journal.prets.push(copie(v.journal.prets[0])); }), [`${P1}en double(1)`]);
  assert.deepEqual(p((v) => { v.journal.prets.push({ ...v.journal.prets[0], pret: 'zorglub' }); }), [`${P1}en trop(1)`]);
  assert.deepEqual(p((v) => { v.journal.prets[0].compte = '164999'; }), ['.journal.prets[].compte=autre compte que celui du prêt(1)']); // inventé
  assert.deepEqual(p((v) => { delete v.journal.prets[0].compte; }), ['.journal.prets[].compte=absent(1)']);
  const hors = PF.prets.find((/** @type {any} */ x) => !x.comptes.length); assert.ok(hors, 'un prêt hors bilan est réglé');
  assert.deepEqual(p((v) => { v.journal.prets.push({ ...v.journal.prets[0], pret: hors.id }); }), ['.journal.prets[].compte=autre compte que celui du prêt(1)']);
  for (const c of ['164999', '164899', '164', '168899']) assert.deepEqual(p((v) => { v.journal.balance[c] = vide(); }), [`${B}(1)`], c); // inventé
  assert.deepEqual(p((v) => { v.journal.balance['168500'] = vide(); }), []); // inventé
  assert.deepEqual(p((v) => { v.journal.ecritures.push(ecriture([ligne('164999', 1), ligne('706000', 0, 1)])); }), [`${B}(1)`], 'ligne sans sa case de balance'); // inventé
  assert.deepEqual(abimeS((v) => { v.balance['164000'] = vide(); }), [], 'société : pas de résumé de prêt'); // inventé
  for (const x of [undefined, null, [], {}, [...PF.prets, { id: 'x' }], [...PF.prets, null]]) assert.ok(dit(M(meuble(), {}, { ...PF, prets: x })).includes('prêts réglés=attendu non fourni(1)'));
  assert.ok(dit(M(meuble(), {}, { ...PF, courus: null })).includes('comptes des intérêts courus=attendu non fourni(1)'));
});

test('comparaison au FEC : absente, d\'un autre calcul ou en erreur bloque ; FEC du cabinet absent ne bloque pas', () => {
  assert.deepEqual(dit(M(meuble(), { comparaison: undefined })), ['comparaison=absent(1)']); assert.deepEqual(dit(M(meuble(), { comparaison: 'x' })), ['comparaison=illisible(1)']);
  assert.deepEqual(dit(M(meuble(), { comparaison: { ...comparaison(), calcul: 'd'.repeat(64) } })), ['.calcul=différent(1)']);
  const v = { an: 2031, maj: 'x', calcul: CALCUL, sources: {}, erreur: 'fec-absent', detail: 'fec-absent' };
  assert.deepEqual(dit(M(meuble(), { comparaison: v })), []); assert.ok(dit(M(meuble(), { comparaison: { ...v, erreur: 'fec-en-erreur' } })).includes('.erreur=fec-en-erreur(1)'));
  const sans = meuble(); delete sans.calcul; assert.ok(dit(M(sans)).includes('.calcul=attendu non fourni(1)'));
  for (const x of [comparaison(), null, 'x']) assert.deepEqual(dit(S(societe(), { comparaison: x })), ['comparaison=inattendue(1)']);
});

test('la comparaison répète les raisons du journal : pas dites deux fois', () => {
  const v = meuble(), f = comparaison(); v.journal.raisons = [{ code: 'attente-non-soldee', nombre: 1 }, { code: 'validation-dans-un-autre-lot' }, { code: 'operations-hors-comptes-suivis-a-prouver' }, { code: 'achats-de-decembre-carte-lus' }]; f.comparaison.raisons = ['journal-brouillon', 'raisons-du-journal', 'lignes-a-prouver'].map((code) => ({ code, nombre: 1 })); // lot hors-suivis-a-prouver-1 : limite toujours dite
  assert.deepEqual(dit(M(v, { comparaison: f })), ['.journal.raisons[].code=attente-non-soldee(1)']);
});

test('contrôles absents, réglages non dits, entité inconnue ou autre entité', () => {
  assert.ok(abimeS((v) => { delete v.controles; }).includes('.controles.ok=absent(1)')); assert.ok(abime((v) => { delete v.journal.controles; }).includes('.journal.controles.ok=absent(1)'));
  assert.ok(abime((v) => { v.journal.raisons = [{ code: 'lignes-a-prouver', nombre: 3 }]; }).includes('.journal.raisons[].code=lignes-a-prouver(1)'), '« ok » vrai, mais le journal se dit incomplet');
  for (const entite of ['ZORGLUB', 'constructor', '', null, undefined, 12]) assert.deepEqual(dit(S(societe(), { entite })), ['entité=inconnue(1)'], String(entite));
  for (const R of [null, {}, { journaux: null }, { journaux: { entites: {} } }]) assert.deepEqual(dit(S(societe(), {}, /** @type {any} */ (R))), ['entité=inconnue(1)']);
  assert.ok(dit(S(societe(), { entite: 'CHELSY' })).includes('.entite=différent(1)')); assert.ok(dit(S(meuble())).includes('.entite=absent(1)'));
  const R = copie(REGLAGES); R.journaux.entites.FCI.comptes = {}; assert.ok(dit(S(societe(), {}, R)).includes('comptes suivis=attendu non fourni(1)'));
  assert.deepEqual(jugerJournal(/** @type {any} */ (undefined)).raisons.map((x) => x.champ), ['entité']);
});

test('champ que la liste ne connaît pas : bloque, dit seulement s\'il a la forme d\'un nom de champ, jamais sa valeur', () => {
  assert.deepEqual(abimeS((v) => { v.neuf = 'Zorglub'; v['Zorglub SA'] = 1; }), ['.?=champ inconnu(1)', '.neuf=champ inconnu(1)']);
  const f = comparaison(); f.neuf = 1; assert.deepEqual(M(meuble(), { comparaison: f }).raisons.map((x) => [x.ou, x.champ, x.vu]), [['comparaison', '.neuf', 'champ inconnu']]);
});

test('à jour : seulement si l\'appelant l\'a vérifié, une seule raison même avec la comparaison', () => {
  for (const [a_jour, vu] of /** @type {[any, string][]} */ ([[undefined, 'attendu non fourni'], [null, 'attendu non fourni'], ['oui', 'attendu non fourni'], [1, 'attendu non fourni'], [false, 'périmé']])) assert.deepEqual(dit(M(meuble(), { a_jour })), [`à jour=${vu}(1)`]);
});

test('ordre fixe, même réponse, entrée jamais modifiée', () => {
  const v = meuble(), f = comparaison(); v.erreur = 'lecture-ratee'; v.journal.prets.pop(); v.fin_annee.familles.pop(); f.neuf = 1; f.erreur = 'fec-en-erreur';
  const plus = { comparaison: f, a_jour: false, jour: FIN }, avant = JSON.stringify([v, f]), r = M(v, plus);
  assert.equal(JSON.stringify([v, f]), avant); assert.deepEqual(M(v, plus), r);
  const w = copie(v); w.journal.balance = Object.fromEntries(Object.entries(w.journal.balance).reverse()); w.journal.prets.reverse(); w.plateformes.restes.reverse(); w.journal.controles_banque.soldes.reverse(); assert.deepEqual(M(w, plus), r);
  assert.deepEqual(r.raisons.slice(0, 4).map((x) => [x.ou, x.champ]), [['général', 'à jour'], ['général', 'exercice'], ['journal', '.erreur'], ['comparaison', '.erreur']]);
  const reste = r.raisons.slice(4), rang = (/** @type {any} */ x) => ['général', 'journal', 'comparaison'].indexOf(x.ou); assert.deepEqual(reste, [...reste].sort((a, b) => rang(a) - rang(b) || (a.champ < b.champ ? -1 : a.champ > b.champ ? 1 : 0)));
});

test('jamais un montant, un nom, un compte ni un texte libre dans la réponse', () => {
  const v = societe(); v.ecritures.push(ecriture([{ ...ligne('471000', 987654), raison: 'Zorglub' }, ligne('Zorglub', 0, 987654)])); v.balance.Zorglub = vide(); v.controles.soldes_banque[0].compte = 'Zorglub'; v.controles.ok = 'Zorglub'; v.statuts = [{ statut: 'Zorglub' }]; v.entite = 'Zorglub'; // inventé
  const w = meuble(); w.plateformes.restes[0].famille = 'Zorglub'; w.plateformes.restes[1].du_statut = 'Zorglub'; w.fin_annee.familles[0].famille = 'Zorglub'; w.journal.prets[0].pret = 'Zorglub'; w.journal.balance['164999'] = vide(); // inventé
  const x = societe(), y = meuble(); x.statuts = [{ statut: 'jean-zorglub' }, { statut: 'luc-zorglub' }]; y.journal.raisons = [{ code: 'jean-zorglub' }, { code: 'operations-hors-comptes-suivis-a-prouver' }, { code: 'achats-de-decembre-carte-lus' }]; assert.deepEqual(dit(S(x)), ['.statuts[].statut=hors liste(2)']); assert.deepEqual(dit(M(y)), ['.journal.raisons[].code=hors liste(1)'], 'un nom qui a la forme d\'un code n\'est pas dit');
  y.journal.raisons = [{ code: 'banque-absente' }, { code: 'operations-hors-comptes-suivis-a-prouver' }, { code: 'achats-de-decembre-carte-lus' }]; assert.deepEqual(dit(M(y)), ['.journal.raisons[].code=hors liste (banque-absente)(1)'], 'code du programme : dit');
  for (const r of [S(v), M(w)]) { assert.equal(r.validable, false); assert.doesNotMatch(JSON.stringify(r), /orglub|987654|\d{5}/); assert.ok(r.raisons.every((x) => Number.isSafeInteger(x.nombre) && x.nombre > 0 && x.exige && x.vu && x.champ && x.ou)); } // inventé
});

test('journal absent, illisible, ou morceau d\'un autre type : raison, jamais une exception', () => {
  for (const x of [undefined, null]) { assert.deepEqual(dit(S(x)), ['journal=absent(1)']); assert.deepEqual(dit(M(x)), ['journal=absent(1)', '.calcul=attendu non fourni(1)']); }
  for (const x of ['x', 12, [], true]) assert.deepEqual(dit(S(x)), ['journal=illisible(1)']);
  const mauvais = [null, 'x', 12, [null], [[null]], {}, true];
  for (const [creer, juge] of /** @type {[() => any, (v: any) => any][]} */ ([[() => societe(), (v) => S(v)], [() => meuble(), (v) => M(v)]])) {
    const chemins = /** @type {string[][]} */ ([]), voir = (/** @type {any} */ o, /** @type {string[]} */ c) => { if (c.length) chemins.push(c); if (o && typeof o === 'object') for (const k of Object.keys(o)) voir(o[k], [...c, k]); };
    voir(creer(), []); assert.ok(chemins.length > 60);
    for (const c of chemins) for (const x of mauvais) { const v = creer(), o = c.slice(0, -1).reduce((y, k) => y[k], v); o[/** @type {string} */ (c.at(-1))] = x; const r = juge(v); assert.equal(r.validable, r.raisons.length === 0, c.join('.')); }
  }
  assert.ok(abimeS((v) => { v.ecritures[0].lignes.push(null); }).includes('.ecritures[].lignes[].compte=illisible(1)')); assert.ok(abimeS((v) => { v.ecritures.push(null); }).includes('.ecritures[].date=illisible(1)'));
  assert.ok(abimeS((v) => { v.ecritures[0].lignes[0].compte = 512001; }).includes('.ecritures[].lignes[].compte=illisible(1)')); // inventé
  assert.throws(() => jugerJournal({ entite: 'FCI', an: 2031, jour: APRES, a_jour: true, journal: societe() }, REGLAGES, { version: 'x', journaux: {} }), /forme-journaux/);
});

test('vrai calcul LMNP (monde d\'essai) : bloqué pour ses vraies raisons, aucune répétée, aucun champ inconnu', async (t) => {
  const m = await monde({ lignes: [P(1, -3490), P(2, -1200)], decisions: { [idDe(1)]: D(P(1, -3490)) } }), [v, f] = [await m.depot.etatLire(`base-journal-lmnp:${AN}`), await m.depot.etatLire(`base-fec-comptes:${AN}`)]; // inventé
  const r = jugerJournal({ entite: 'LMNP', an: AN, jour: `${AN + 1}-01-01`, a_jour: true, journal: v, comparaison: f }), inconnus = r.raisons.filter((x) => x.vu === 'champ inconnu');
  t.diagnostic(`champs inconnus : ${inconnus.map((x) => x.champ).join(', ') || 'aucun'}`);
  assert.equal(r.validable, false); assert.ok(r.raisons.some((x) => x.vu === 'achats-de-decembre-non-lus' && x.permanent)); assert.ok(!r.raisons.some((x) => /validation-dans-un-autre-lot|journal-brouillon|raisons-du-journal/.test(x.vu)));
  assert.deepEqual(inconnus, []);
});

test('vrai code des sommes dues : ses champs sont connus, une somme inconnue bloque', () => {
  const v = meuble(); v.plateformes.restes = avecSommesDues(restesIntermediaires(PF.journaux.lmnp.intermediaires, {}, v.plateformes.familles), { an: 2031, journal: v.journal, jeux: {}, airbnbPrincipal: null, airbnbAutres: null, paypal: null, classement: [], banque: [] });
  const n = v.plateformes.restes.length; assert.deepEqual(dit(M(v)), [`.plateformes.restes[].du_statut=inconnue(${n})`, `.plateformes.restes[].ecart=différent(${n})`]);
  v.raisons = [{ code: 'plateformes-solde-different', nombre: 1 }]; assert.ok(dit(M(v)).includes('.raisons[].code=plateformes-solde-different(1)'));
  v.plateformes.familles[0].paypal = { recus: 1, montant: 5, relies: 1, ecartes: 0, a_prouver: 0 }; assert.ok(!dit(M(v)).some((x) => /paypal/.test(x))); v.plateformes.familles[0].paypal.a_prouver = 1; assert.ok(dit(M(v)).includes('.plateformes.familles[].paypal.a_prouver=différent(1)')); // inventé
});

test('extourne d\'ouverture : une cause gardée ou une liste absente bloque ; une extourne écrite est une donnée', () => {
  const C = '.journal.listes.extournes_ouverture.causes';
  assert.deepEqual(abime((v) => { v.journal.listes.extournes_ouverture = { ecrites: [{ source: 'x', comptes: ['x'], reglement: 'x' }], causes: [] }; }), []);
  assert.deepEqual(abime((v) => { v.journal.listes.extournes_ouverture.causes = [{ compte: 'x', aux: null, ouverture: 1, extourne: 0, cause: 'x', reglement: null }]; }), [`${C}=pas vide(1)`]);
  assert.deepEqual(abime((v) => { delete v.journal.listes.extournes_ouverture; }), [`${C}=absent(1)`]);
});

test('immobilisations : un amortissement plus grand que son immobilisation, ou contrôle absent, bloque', () => {
  assert.deepEqual(abime((v) => { v.controles_immobilisations = ['x']; }), ['.controles_immobilisations=pas vide(1)']);
  assert.deepEqual(abime((v) => { delete v.controles_immobilisations; }), ['.controles_immobilisations=absent(1)']);
  assert.deepEqual(abime((v) => { v.raisons = [{ code: 'amortissements-superieurs', nombre: 1 }]; }), ['.raisons[].code=amortissements-superieurs(1)']);
});

test('lettrage provisoire : une donnée ; en erreur, impossible pour un compte ou absent, il bloque', () => {
  const bon = { version: 'x', statut: 'provisoire', note: 'x', comptes: [{ compte: 'x', familles: ['x'], raisons: [{ famille: 'x', raison: 'x' }], groupes: [{ lettre: 'AA', date_versement: null, sources: ['x'] }], sans_lettre: { lignes: 1, montant: 0, raisons: [{ raison: 'x', lignes: 1, montant: 0 }] } }] };
  assert.deepEqual(abime((v) => { v.lettrage = bon; }), []);
  assert.equal(abime((v) => { v.lettrage = { ...bon, erreur: 'calcul impossible', comptes: [] }; }).filter((x) => x.startsWith('.lettrage.erreur=')).length, 1);
  assert.deepEqual(abime((v) => { v.lettrage = { ...bon, comptes: [...bon.comptes, { ...bon.comptes[0], groupes: [], sans_lettre: null }] }; }), ['.lettrage.comptes[].sans_lettre.lignes=absent(1)'], 'un seul compte impossible');
  assert.deepEqual(abime((v) => { v.lettrage = { ...bon, comptes: [] }; }), [], 'aucun compte mouvementé');
  assert.ok(abime((v) => { delete v.lettrage; }).includes('.lettrage.comptes=absent(1)'));
});

test('contrôle interne des soldes de la location meublée : exigé égal et daté du 31/12 ; vide quand les clôtures sont écrites', () => {
  const C = '.journal.controles.soldes_banque[]', pose = (/** @type {(l: any[]) => void} */ f) => (/** @type {any} */ v) => { v.journal.controles.soldes_banque = copie(v.journal.controles_banque.soldes); f(v.journal.controles.soldes_banque); };
  assert.deepEqual(abime(pose(() => {})), []);
  assert.deepEqual(abime((v) => { v.journal.controles.soldes_banque = []; }), []);
  assert.deepEqual(abime(pose((l) => { l[0].egal = false; })), [`${C}.egal=false(1)`]);
  assert.deepEqual(abime(pose((l) => { l[1].date = '2031-11-30'; })), [`${C}.date=différent(1)`]);
  assert.deepEqual(abime(pose((l) => { l[0].zorglub = 1; })), [`${C}.zorglub=champ inconnu(1)`]);
});

test('dépenses sans justificatif : un code de panne bloque', () => {
  assert.deepEqual(abime((v) => { v.journal.sans_justificatif.code = 'reglages-absents'; }), ['.journal.sans_justificatif.code=présent(1)']);
  assert.deepEqual(abime((v) => { v.journal.sans_justificatif.zorglub = 1; }), ['.journal.sans_justificatif.zorglub=champ inconnu(1)']);
});

test('écritures de société : tout ce que le vrai rangement garde est connu, date de pièce comprise', () => {
  const x = { journal: 'x', num: 1, date: '2031-05-04', piece: 'x', lib: 'x', source: 'x', origine: 'banque', pieceDate: '2031-05-04' }, y = { compte: '606000', aux: 'x', debit: 5, credit: 5, statut: 'reliee', raison: 'x', lettrage: 'x', preuve: 'x' }; // inventé
  const [rangee] = ecrituresRangees([{ ...x, lignes: [y] }]);
  assert.equal(rangee.pieceDate, '2031-05-04'); assert.deepEqual(abimeS((v) => { v.ecritures.push(rangee); }), []);
});

test('statut des frais du notaire : somme gardée et solde imprimé connus, absents permis, rien d\'autre', () => {
  const s = (/** @type {any} */ plus) => abimeS((v) => { v.statuts = [{ quoi: 'x', statut: 'prouve', raison: null, comptes: [], ...plus }]; });
  assert.deepEqual(s({ garde: 5, solde_imprime: 3 }), []); assert.deepEqual(s({}), []);
  assert.deepEqual(s({ garde: 5, solde_imprime: 3, zorglub: 1 }), ['.statuts[].zorglub=champ inconnu(1)']);
});

test('réglages : lus dans la configuration, prêts et intérêts courus compris', () => {
  assert.equal(REGLAGES.journaux, req('../config/journal-entites.json')); assert.equal(REGLAGES.prets, req('../config/classement.json').prets); assert.equal(REGLAGES.courus, req('../config/fin-lmnp.json').regularisation.comptes['1648']);
});
