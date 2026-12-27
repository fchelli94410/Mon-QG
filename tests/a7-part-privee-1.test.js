// Lot a7-part-privee-1 (27/12/2026, étape 77 a7) : contrôle de la part privée d'un bien à usage mixte, SANS écriture (avis avant code :
// choix lmnp-cle-part-privee appliqué à la lettre, amortissement à répartir avant toute écriture de charge). compta/preuves/part-privee-controle.js.
// Un test au moins par cas de docs/lancements/LOT-a7-part-privee-1.json. Montants, biens et comptes de banque INVENTÉS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { controlePartPrivee, VERSION_PART_PRIVEE_CONTROLE } from '../compta/preuves/part-privee-controle.js';

const BIENS = { zz: { bien_nuits: 'mixte' } }; // inventé
const COMMUNS = ['614000', '616120', '635120', '606100'];
const CARTE = 'CB';
const ban = (compte, debit, credit = 0, x = {}, autres = []) => ({ origine: 'banque', journal: 'BQ', source: `s${compte}${debit}${credit}`, lignes: [{ compte: '512000', debit: credit, credit: debit }, { compte, debit, credit, biens: ['mixte'], statut: 'prouvee', raison: 'part privée à retirer au 31/12', ...x }, ...autres] }); // inventé
const pp = (x = {}) => ({ zz: { an: 2025, bien: 'zz', cle: { num: 90, den: 365, nuits: 90, jours: 365 }, cle_max: { num: 90, den: 365 } /* inventé */, statut: 'a-prouver', raisons: ['nuits-a-prouver', 'statut-loueur-a-prouver'], methode: { statut: 'LMP' }, ...x } });
const C = (ecritures, partPrivee = pp(), x = {}) => controlePartPrivee({ an: 2025, ecritures, partPrivee, biens: BIENS, comptesCommuns: COMMUNS, journalCarte: CARTE, ...x });

test('version ; famille part-privee jamais complète, aucune écriture : amortissement-non-reparti toujours posé', () => {
  assert.equal(VERSION_PART_PRIVEE_CONTROLE, 'part-privee-controle-1');
  const r = C([ban('614000', 36500)]);
  assert.deepEqual([r.famille, r.etat, r.ecrit, r.total], ['part-privee', 'incomplete', 0, null]); assert.ok(r.raisons.includes('amortissement-non-reparti'));
  assert.ok(!('od' in r), 'jamais une OD');
});

test('bien mixte, clé 90/365 (inventée), LMP à prouver : part privée par compte commun au centime, listée « à prouver » avec les raisons de la clé', () => {
  const r = C([ban('614000', 36500), ban('614000', 100), ban('616120', 999), ban('635120', 1)]);
  // 614000 : (365 − 90) × 36 600 / 365 = 27 575,34… → 27 575 ; 616120 : 275 × 999 / 365 = 752,67… → 753 ; 635120 : 275 / 365 = 0,75… → 1 // inventé
  assert.deepEqual(r.non_comptes.filter((l) => l.raison === 'part-privee-a-prouver').map((l) => [l.cle, l.montant]), [['mixte 614000', 27575], ['mixte 616120', 753], ['mixte 635120', 1]]);
  assert.deepEqual(r.detail.lignes.map((l) => [l.compte, l.solde, l.part, l.statut]), [['614000', 36600, 27575, 'a-prouver'], ['616120', 999, 753, 'a-prouver'], ['635120', 1, 1, 'a-prouver']]);
  for (const l of r.detail.lignes) assert.deepEqual(l.raisons, ['nuits-a-prouver', 'statut-loueur-a-prouver']);
});

test('arrondi demi vers le haut en valeur absolue ; deux clés : calcul sur la clé basse ; 366 jours', () => {
  const r = C([ban('614000', 2)], pp({ cle: { num: 1, den: 2 }, cle_max: { num: 3, den: 4 } }));
  assert.equal(r.detail.lignes[0].part, 1); // (2 − 1) × 2 / 2
  const t = C([ban('614000', 3)], pp({ cle: { num: 1, den: 2 } })); assert.equal(t.detail.lignes[0].part, 2); // 1,5 → 2
  const b = C([ban('614000', 36600)], pp({ cle: { num: 90, den: 366 } })); assert.equal(b.detail.lignes[0].part, 27600); // 276 × 36 600 / 366 (inventé)
});

test('entretien 615200 et autres comptes du bien marqués : entiers, hors base, part-privee-nature-non-tranchee', () => {
  const r = C([ban('614000', 100), ban('615200', 500), ban('606300', 50)]);
  assert.deepEqual(r.detail.lignes.map((l) => l.compte), ['614000']); assert.ok(r.raisons.includes('part-privee-nature-non-tranchee'));
  assert.deepEqual(r.detail.compteurs.find((x) => x.code === 'part-privee-nature-non-tranchee'), { code: 'part-privee-nature-non-tranchee', nombre: 2 });
  const sans = C([ban('614000', 100), ban('615200', 500, 0, { raison: null })]); assert.ok(!sans.raisons.includes('part-privee-nature-non-tranchee'), 'non marqué : pas compté');
});

test('lignes d\'un autre bien (quote-part d\'un lot) : hors du contrôle, sans code', () => {
  const r = C([ban('614000', 100), ban('614000', 900, 0, { biens: ['autre'] }), ban('606300', 9, 0, { biens: ['autre'] })]);
  assert.deepEqual(r.detail.lignes.map((l) => [l.compte, l.solde]), [['614000', 100]]); assert.ok(!r.raisons.includes('part-privee-bien-non-lu') && !r.raisons.includes('part-privee-nature-non-tranchee'));
});

test('bien non lu ([]), plusieurs biens, identifiant voisin : hors base, part-privee-bien-non-lu bloquant ; jamais réparti', () => {
  for (const biens of [[], ['mixte', 'autre'], ['mixte '], ['Mixte']]) {
    const r = C([ban('614000', 100), ban('614000', 900, 0, { biens })]);
    assert.equal(r.detail.lignes[0].solde, 100, JSON.stringify(biens)); assert.ok(r.raisons.includes('part-privee-bien-non-lu'), JSON.stringify(biens));
  }
  const m = C([ban('615200', 9, 0, { biens: [] })]); assert.ok(m.raisons.includes('part-privee-bien-non-lu'), 'marqué sans bien, autre compte');
  const p = C([ban('622600', 9, 0, { biens: [], raison: 'bien non lu, ni sur la règle ni sur la pièce : part privée possible' })]); assert.ok(p.raisons.includes('part-privee-bien-non-lu'), 'marque « part privée possible » du journal');
  assert.ok(!C([ban('622600', 9, 0, { biens: [], raison: 'autre chose' })]).raisons.includes('part-privee-bien-non-lu'), 'ni marque ni compte commun : rien');
});

test('champ biens absent sur une ligne de banque ou de carte d\'un compte commun : biens-non-fournis, distinct de []', () => {
  const sans = ban('614000', 100); delete sans.lignes[1].biens;
  const r = C([sans]); assert.ok(r.raisons.includes('biens-non-fournis')); assert.ok(!r.raisons.includes('part-privee-bien-non-lu'));
  const carte = { ...ban('616120', 100), origine: 'od', journal: CARTE }; delete carte.lignes[1].biens; assert.ok(C([carte]).raisons.includes('biens-non-fournis'));
});

test('statut absent, illisible, LMNP : codes bloquants ; LMP : aucun de ces codes', () => {
  assert.ok(C([ban('614000', 100)], pp({ methode: null })).raisons.includes('part-privee-statut-absent'));
  assert.ok(C([ban('614000', 100)], pp({ methode: { statut: 'lmp' } })).raisons.includes('part-privee-statut-absent'));
  const n = C([ban('614000', 100)], pp({ methode: { statut: 'LMNP' } })); assert.ok(n.raisons.includes('valeur-locative-a-prouver')); assert.ok(!n.raisons.includes('part-privee-statut-absent'));
  const p = C([ban('614000', 100)]); assert.ok(!p.raisons.includes('part-privee-statut-absent') && !p.raisons.includes('valeur-locative-a-prouver'));
});

test('clé absente, part_privee absent, en erreur, autre exercice, illisible : part-privee-cle-absente, aucune part calculée', () => {
  for (const x of [pp({ cle: null }), null, { erreur: 'x' }, pp({ an: 2024 }), { zz: 'x' }, pp({ cle: { num: 400, den: 365 } }), pp({ cle: { num: 1.5, den: 3 } })]) {
    const r = C([ban('614000', 100)], x); assert.ok(r.raisons.includes('part-privee-cle-absente'), JSON.stringify(x)); assert.ok(r.detail.lignes.every((l) => l.part === null));
  }
});

test('bureaux loués à l\'année : pieces-louees-a-l-annee bloquant ; amortissements listés non couverts ; prêts et 486/408 dits en limites', () => {
  const r = C([ban('614000', 100)], pp({ raisons: ['pieces-louees-a-l-annee'] })); assert.ok(r.raisons.includes('pieces-louees-a-l-annee'));
  const dot = { origine: 'od', journal: 'OD', source: 'dot', lignes: [{ compte: '681120', debit: 5, credit: 0, raison: 'part privée à répartir' }, { compte: '281330', debit: 0, credit: 5, raison: 'part privée à répartir' }] };
  const pret = { origine: 'od', journal: 'EP', source: 'ep', lignes: [{ compte: '661100', debit: 5, credit: 0, raison: 'quote-part non prouvée' }, { compte: '164000', debit: 0, credit: 5 }] };
  const s = C([ban('614000', 100), dot, pret]);
  assert.deepEqual(s.detail.non_couverts, [{ compte: '281330', nombre: 1 }, { compte: '681120', nombre: 1 }]); assert.ok(s.raisons.includes('part-privee-partielle'));
  assert.ok(s.detail.limites.includes('échéances de prêt (journal des prêts)') && s.detail.limites.includes('charges constatées d\'avance (486) et charges à payer'));
});

test('avoir sur un compte commun ; solde nul ou négatif : aucune part, part-privee-solde-non-positif', () => {
  const r = C([ban('614000', 100), ban('614000', 0, 40)]); assert.deepEqual([r.detail.lignes[0].solde, r.detail.lignes[0].part], [60, 45]); // 275 × 60 / 365 = 45,2 → 45 (inventé)
  for (const l of [[ban('614000', 100), ban('614000', 0, 100)], [ban('614000', 0, 5)]]) { const x = C(l); assert.equal(x.detail.lignes[0].part, null); assert.ok(x.raisons.includes('part-privee-solde-non-positif')); }
});

test('réserve propre d\'une ligne de base (taxe foncière à prouver) recopiée par code ; écriture à 3 lignes avec 44566 : part-privee-tva-non-traitee', () => {
  const r = C([ban('635120', 100, 0, { statut: 'a-prouver', raison: 'bien à prouver' })]); assert.deepEqual(r.detail.lignes[0].raisons, ['nuits-a-prouver', 'statut-loueur-a-prouver', 'ligne-de-base-a-prouver']);
  const tva = ban('616120', 100, 0, {}, [{ compte: '445660', debit: 20, credit: 0 }]); delete tva.lignes[1].biens;
  const t = C([tva]); assert.ok(t.raisons.includes('part-privee-tva-non-traitee')); assert.ok(!t.raisons.includes('biens-non-fournis')); assert.deepEqual(t.detail.lignes, []);
});

test('ligne d\'un compte commun passée par une autre OD (gérant, conciergerie, plateforme, fin d\'année) : part-privee-od-non-lue ; à-nouveaux hors base, sans code', () => {
  const od = { origine: 'od', journal: 'OD', source: 'ger', lignes: [{ compte: '614000', debit: 70, credit: 0 }, { compte: '467100', debit: 0, credit: 70 }] };
  const an = { origine: 'ouverture', journal: 'AN', source: 'ouverture-2025', lignes: [{ compte: '614000', debit: 0, credit: 3 }] };
  const r = C([ban('614000', 100), od, an]); assert.ok(r.raisons.includes('part-privee-od-non-lue')); assert.equal(r.detail.lignes[0].solde, 100);
  assert.ok(!C([ban('614000', 100), an]).raisons.includes('part-privee-od-non-lue'));
});

test('calcul relancé : même résultat ; entrée illisible : famille refusée, jamais une exception', () => {
  const e = [ban('614000', 100)]; assert.deepEqual(C(e), C(e));
  for (const x of [null, 'x', [null, 5], [{ lignes: null }]]) { const r = C(/** @type {any} */ (x)); assert.notEqual(r.etat, 'complete'); }
  assert.equal(C(null).etat, 'refusee');
  assert.equal(C([ban('614000', 100)], pp(), { biens: null }).etat, 'refusee');
});

test('relecture : montant illisible jamais lu comme zéro ; entrée de config illisible refusée ; deux biens mixtes : une ligne comptée une fois ; 3 lignes sans TVA = biens-non-fournis', () => {
  const r = C([ban('614000', 100), ban('614000', 100.5)]); assert.ok(r.raisons.includes('ecriture-illisible')); assert.equal(r.detail.lignes[0].solde, 100);
  for (const biens of [{ zz: { bien_nuits: '' } }, { zz: null }, { zz: { bien_nuits: 'mixte' }, yy: {} }]) assert.equal(C([ban('614000', 100)], pp(), { biens }).etat, 'refusee', JSON.stringify(biens));
  const deuxBiens = C([ban('614000', 100), ban('615200', 9, 0, { biens: [] }), { origine: 'od', journal: 'OD', lignes: [{ compte: '681120', debit: 5, credit: 0, raison: 'part privée à répartir' }] }], { ...pp(), yy: pp().zz }, { biens: { zz: { bien_nuits: 'mixte' }, yy: { bien_nuits: 'mixte2' } } });
  assert.deepEqual(deuxBiens.detail.compteurs, [{ code: 'part-privee-bien-non-lu', nombre: 1 }]); assert.deepEqual(deuxBiens.detail.non_couverts, [{ compte: '681120', nombre: 1 }]);
  const trois = ban('614000', 100, 0, {}, [{ compte: '467000', debit: 1, credit: 0 }]); delete trois.lignes[1].biens; const t = C([trois]); assert.ok(t.raisons.includes('biens-non-fournis') && !t.raisons.includes('part-privee-tva-non-traitee'));
});

test('aucun bien à usage mixte en config : famille sans objet, rien à contrôler, jamais « complete » sans le dire', () => {
  const r = C([ban('614000', 100)], {}, { biens: {} }); assert.deepEqual([r.etat, r.raisons], ['complete', []]); assert.deepEqual(r.non_comptes, []);
});
