// Onglet « Résultats » de l'écran Compta v4 (public/compta-bilan.js), refait en D61 (09/12/2026) : ce que la location meublée
// rapporte vraiment (d._photo.cashflow, centimes), par appartement, par mois, et comparé à l'année d'avant si elle est lue.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
// Le dossier est en modules ES : les fichiers de public/ s'enregistrent sur globalThis (comme dans le navigateur).
require('../public/compta-ui.js');
require('../public/compta-bilan.js');
require('../public/compta-comptable.js'); // D57 : années passées et pièces de la déclaration dans Bilan comptable
const ui = globalThis.ComptaUI;
const bilan = globalThis.ComptaVues.bilan;
const comptable = globalThis.ComptaVues.comptable;
const E = (id) => ({ id, nom: id, ...(id === 'lmnp' ? { type: 'location' } : {}) }); // D110 : type d'entité lu en config (liste des entités)
const txt = (h) => h.replace(/<[^>]+>/g, ' ');

const CF = {
  an: 2026, dernierMoisClos: 2,
  total: { loyers: 300000, depenses: 50000, pret: 120000, impots: 10000, reste: 120000, complet: true },
  biens: [{ nom: 'A', loyers: 200000, depenses: 30000, pret: 80000, impots: 10000, reste: 80000, complet: true, prets: [{ banque: 'B1', numero: 'N1', quotePart: 64.1, montant: 80000 }], manques: [] },
    { nom: 'B', loyers: 100000, depenses: 20000, pret: 40000, impots: 0, reste: 40000, complet: true, prets: [], manques: [] }],
  mois: [{ mois: '2026-01', loyers: 100000, depenses: 50000, pret: 60000, impots: 0, reste: -10000, complet: true, manques: [] },
    { mois: '2026-02', loyers: 200000, depenses: 0, pret: 60000, impots: 10000, reste: 130000, complet: true, manques: [] }],
  manques: [], sources: ['A : prêt B1 n° N1 (tableau lu)']
};
const PHOTO = { an: 2026, registre: 'Registre.xlsx', lu_le: '2026-12-09T10:00:00Z', biens: [{ nom: 'A' }], fiscal: { imposable: 123456 }, cashflow: CF };

test('chiffre phare vert, décomposition, cartes par appartement, mois en vert et rouge ; pas de résultat imposable', () => {
  const h = bilan(E('lmnp'), { annee: 2026, _photo: PHOTO }, ui), t = txt(h);
  assert.match(h, /cf-gros" style="color:#2E9E62">[^€]*\+1 200,00 €/); // D106 (R1) : le total en haut, même composant que l'Accueil
  assert.match(t, /te fait gagner de l’argent/); assert.match(h, /cf-duo/); assert.ok(h.indexOf('cf-duo') < h.indexOf('Chaque appartement'));
  assert.match(h, /<details class="cf-li" name="cf-bien"><summary><span class="t">/, 'D106 (R2) : une ligne par appartement, qui s’ouvre');
  assert.match(t, /janvier à fin février 2026/);
  assert.match(t, /Prêts \(mensualités complètes\)\s+−1 200,00 €/);
  assert.match(t, /Impôts \(taxe foncière, CFE\)\s+−100,00 €/);
  assert.match(t, /Chaque appartement/); assert.match(t, /part retenue 64,1 %/);
  assert.match(h, /color:#B3442B">−100,00 €/, 'janvier en rouge');
  assert.doesNotMatch(t, /imposable|1 234,56/);
  assert.match(t, /D’où viennent les chiffres/); assert.match(t, /prêt B1 n° N1/);
});

test('blocs retirés (D61) : dépenses à justifier, mois des relevés, toutes les lignes, entrées d’argent, détail des calculs', () => {
  const d = { annee: 2026, banque: { total: 20, parStatut: { 'à justifier': 3 }, aJustifier: [{ date: '2026-01-02', montant: 5 }], entrees: { total: 2, questions: [{ date: '2026-01-02', montant: 1 }] }, etat: 'contrôle impossible' }, _photo: PHOTO };
  const t = txt(bilan(E('lmnp'), d, ui));
  for (const r of [/à justifier/, /Toutes les lignes/, /Entrées d’argent/, /Détail des calculs/, /relevés lus/, /contrôle impossible/, /Provisoire/]) assert.doesNotMatch(t, r);
});

test('D79 provisoire : somme lue en gros avec la pastille « provisoire », points à compléter repliés ; jamais un faux 0 ni « incomplet »', () => {
  const cf = { ...CF, total: { ...CF.total, complet: false }, manques: ['B : prêt à vérifier'], biens: [CF.biens[0], { ...CF.biens[1], complet: false, pretAVerifier: true, manques: ['prêt à vérifier : aucun prêt écrit'] }],
    mois: [{ ...CF.mois[0], complet: false, manques: ['B : prêt à vérifier'] }, CF.mois[1]] };
  const t = txt(bilan(E('lmnp'), { _photo: { ...PHOTO, cashflow: cf } }, ui));
  assert.match(t, /\+1 200,00 €\s+provisoire\s+de janvier à fin février 2026/); // D106 (A5) : « provisoire » à droite du chiffre, période dessous
  assert.match(t, /Chaque appartement\s+trésorerie de janvier à fin février · provisoire/); // D106 (R4)
  assert.match(t, /1 point à vérifier\s+B : prêt à vérifier/); // D79 : replié, une puce par point
  assert.match(t, /prêt à vérifier/);
  assert.match(t, /Janvier .*incomplet/); assert.match(t, /2 mois, dont 1 incomplet/); // D106 (R5)
});

test('comparaison avec l’année d’avant seulement si elle est lue ; année d’avant incomplète dite', () => {
  assert.doesNotMatch(txt(bilan(E('lmnp'), { _photo: PHOTO }, ui)), /Comparé à/);
  const n1 = { an: 2025, dernierMoisClos: 2, total: { loyers: 250000, depenses: 40000, pret: 100000, impots: 5000, reste: 105000, complet: false }, manques: ['relevés 2025 non lus'] };
  const t = txt(bilan(E('lmnp'), { _photo: { ...PHOTO, n1 } }, ui));
  assert.match(t, /Comparé à 2025\s+janvier à fin février/);
  assert.match(t, /Loyers encaissés\s+\+2 500,00 €\s+\+3 000,00 €/);
  assert.match(t, /Dépenses et impôts\s+−450,00 €\s+−600,00 €/);
  assert.match(t, /Trésorerie nette\s+—\s+\+1 200,00 €/);
  assert.match(t, /2025 provisoire\s+1 point à vérifier\s+relevés 2025 non lus/); // D79
});

test('lecture en cours, erreur, aucun mois fini : dits, sans chiffre', () => {
  assert.match(bilan(E('lmnp'), {}, ui), /en cours/);
  assert.match(bilan(E('lmnp'), { _photo: { _enCours: true } }, ui), /en cours/);
  assert.match(bilan(E('lmnp'), { _photo: { biensErreur: 'registre absent' } }, ui), /Incomplet : registre absent/);
  assert.match(bilan(E('lmnp'), { _photo: { biens: [], cashflowErreur: 'boum' } }, ui), /Incomplet : boum/);
  const t = txt(bilan(E('lmnp'), { _photo: { ...PHOTO, cashflow: { ...CF, dernierMoisClos: 0, mois: [] } } }, ui));
  assert.match(t, /Aucun mois fini en 2026/);
});

test('autres entités : ni vide ni cassé, « pas encore calculé pour cette entité » ; années passées dans Bilan comptable', () => {
  for (const [id, d] of [['fci', { annee: 2026, banque: { aJustifier: [['2026-01-06', 249]] } }], ['perso', { chiffres_a_relire: [{ an: 2022, libelle: 'Salaires', montant: 5000 }] }], ['x', null], ['chelsy', {}]]) {
    const h = bilan(E(id), d, ui);
    assert.match(h, /pas encore calculé pour cette entité/); assert.match(h, /data-onglet="2"/);
    assert.doesNotMatch(h, /Années passées|249/);
  }
  const c = comptable(E('perso'), { chiffres_a_relire: [{ an: 2022, libelle: 'Salaires', montant: 5000 }] }, ui);
  assert.match(c, /pas encore vérifiés/); assert.match(c, /data-action="pieces"/);
});

test('texte venant des données échappé', () => {
  const cf = { ...CF, biens: [{ ...CF.biens[0], nom: '<script>', manques: ['<b>'] }], sources: ['<i>'] };
  const h = bilan(E('lmnp'), { _photo: { ...PHOTO, registre: '<u>', cashflow: cf } }, ui);
  assert.doesNotMatch(h, /<script>|<b>x|<i>|<u>/);
});

// Relecture du 09/12/2026 (M3, M7, M10, G4, faibles)
test('libellé de la part lu dans les réglages (Montévrain : part du studio dans le prêt commun), « tu », mensualités prélevées', () => {
  const cf = { ...CF, biens: [{ ...CF.biens[0], prets: [{ banque: 'LCL', numero: 'N', quotePart: 27.94, partLibelle: 'part du studio dans le prêt commun studio + F2', montant: 1 }] }, CF.biens[1]] };
  const t = txt(bilan(E('lmnp'), { _photo: { ...PHOTO, cashflow: cf } }, ui));
  assert.match(t, /part du studio dans le prêt commun studio \+ F2 27,94 %/); assert.doesNotMatch(t, /part louée 27,94/);
  assert.match(t, /te fait gagner de l’argent/); assert.doesNotMatch(t, /vous /);
  assert.match(t, /mensualités de prêt prélevées/); assert.doesNotMatch(t, /capital, intérêts, assurance/);
});

test('prêt « à vérifier » (raison des réglages), achats à amortir dits à part, lignes sans mois, panne de l’année d’avant', () => {
  const cf = { ...CF, total: { ...CF.total, complet: false, achats: 250000 }, alertes: [{ texte: 'A : prêt à vérifier', detail: '2e prêt à confirmer' }], horsMois: { loyers: 5000, depenses: 0, pret: 0, impots: 0, reste: 5000 },
    biens: [{ ...CF.biens[0], complet: false, achats: 250000, aVerifier: ['2e prêt à confirmer'], manques: ['à vérifier : 2e prêt à confirmer'] }, CF.biens[1]] };
  const t = txt(bilan(E('lmnp'), { _photo: { ...PHOTO, cashflow: cf, n1Erreur: 'comparaison avec 2025 : lecture impossible (panne)' } }, ui));
  assert.match(t, /1 point à vérifier\s+A : prêt à vérifier\s+détail\s+2e prêt à confirmer/); // lot D66 (C2) : raison dite une fois, en haut, détail replié
  assert.match(t, /Les dépenses comprennent 2 500,00 € d’achats durables \(mobilier, travaux\), amortis en comptabilité\. S’ils ont été payés avec le prêt, cet argent n’est pas sorti de ton compte\./);
  assert.match(t, /Lignes datées de l’année seule/);
  assert.match(t, /comparaison avec 2025 : lecture impossible \(panne\)/);
});
