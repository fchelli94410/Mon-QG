// Lot FCI-B2-3-3a-3 (22/12/2026, découpé du lot B2-3-3a-2 après sa 2e relecture, plan /mnt/project-files/refaire-zero/fci/plan-B2-3-3.md v2, relu « pro ») : rapport spécial des
// conventions d'une société liée lu en faits ; solde de compte courant de l'entité prouvé par la phrase à son nom, lien compte ↔
// rapport lu des deux côtés (libellé du grand livre, dénomination imprimée). Données inventées, montants en centimes entiers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lireRapportConventions, faitsRapportConventions, lectureConventions } from '../compta/faits/rapport-conventions.js';
import { inventaireEntite, RAISONS_INVENTAIRE } from '../compta/faits/inventaire-entite.js';

const RAPPORT = [
  'Docusign Envelope ID: 0000',
  '                      ALPHA BETA',
  '              Société civile immobilière',
  '               au capital de 1 000 euros',
  '            RAPPORT SPÉCIAL DE LA GÉRANCE',
  'Nous vous rendons compte des conventions suivantes :',
  '- Avec la société ZETA, associée La société ZETA est titulaire d’un compte courant d’associé non rémunéré, présentant un solde',
  'créditeur de 1 234,56 euros au 31 décembre 2030.', // inventé
  '- Avec la SARLU ENTITE, associée La SARLU ENTITE est titulaire d’un compte courant d’associé rémunéré au taux de 1,50%, présentant un solde', // inventé
  'débiteur 2 000,00 euros au 31 décembre 2030.', // inventé
].join('\n');

const soldes = { racines: ['455'], comptes: [], fouille: '01/01/2031', pieces: {}, preuve: { entree: 'conventions', racine: '455', titulaire: '^ENTITE$' } };
const cfg = { journaux: ['OD'], rubriques: [], soldes };
const e = (compte, debit, credit) => ({ compte, piece: 'P', date: '2030-05-02', journal: 'BQ', libelle: 'L', debit, credit });
const t = (debit, credit, lib) => ({ debit, credit, solde: debit - credit, lib });
const conv = (doc, denomination, ...s) => ({ doc, denomination, soldes: s.map(([titulaire, sens, montant], i) => ({ cle: `${doc}:${i}`, titulaire, sens, montant })) });
const run = (ecritures, totaux, conventions) => inventaireEntite({ an: 2030, ecritures, refus: 0, comptesTotalLu: Object.keys(totaux), ecartsGl: 0, cfg, totauxGl: totaux, conventions });
const sur = (r, c) => r.soldes.find((x) => x.compte === c);

test('B28-4 : créditeur chez la société = solde débiteur de l\'entité ; débiteur = solde créditeur ; prouvés au centime', () => {
  const r = run([e('455001', 700, 0), e('455002', 0, 300)], { 455001: t(700, 0, 'C/C ALPHA'), 455002: t(0, 300, 'GAMMA SAS') }, // inventé
    [conv('doc:a', 'LES ALPHA', ['ZETA', 'crediteur', 9], ['ENTITE', 'crediteur', 700]), conv('doc:g', 'GAMMA', ['ENTITE', 'debiteur', 300])]); // inventé
  assert.deepEqual([sur(r, '455001').statut, sur(r, '455002').statut], ['prouvee', 'prouvee']);
  assert.deepEqual(sur(r, '455001').preuves, ['doc:a', 'doc:a:1']); assert.deepEqual(sur(r, '455001').raisons, []);
  assert.equal(r.compteurs.soldesProuves, 2);
});

test('B28-5 : écart, phrase au nom de l\'entité absente ou double, solde non retenu → à prouver', () => {
  const tot = { 455001: t(700, 0, 'C/C ALPHA') }; // inventé
  let r = run([e('455001', 700, 0)], tot, [conv('doc:a', 'ALPHA', ['ENTITE', 'debiteur', 700])]); // inventé
  assert.equal(sur(r, '455001').statut, 'a-prouver'); assert.ok(sur(r, '455001').raisons.includes(RAISONS_INVENTAIRE.soldeConventionEcart));
  for (const s of [[['ZETA', 'crediteur', 700]], [['ENTITE', 'crediteur', 700], ['ENTITE', 'crediteur', 700]]]) { // inventé
    r = run([e('455001', 700, 0)], tot, [conv('doc:a', 'ALPHA', ...s)]); // inventé
    assert.ok(sur(r, '455001').raisons.includes(RAISONS_INVENTAIRE.soldeConventionTitulaire));
  }
  r = run([e('455001', 600, 0)], tot, [conv('doc:a', 'ALPHA', ['ENTITE', 'crediteur', 700])]); // inventé
  assert.equal(sur(r, '455001').solde, null); assert.equal(sur(r, '455001').statut, 'a-prouver');
});

test('B28-6 : lien ambigu (deux rapports pour un compte, un rapport pour deux comptes), libellé absent ou vide → jamais prouvé', () => {
  const c = conv('doc:a', 'ALPHA BETA', ['ENTITE', 'crediteur', 700]); // inventé
  let r = run([e('455001', 700, 0)], { 455001: t(700, 0, 'C/C ALPHA') }, [c, conv('doc:b', 'ALPHA', ['ENTITE', 'crediteur', 700])]); // inventé
  assert.ok(sur(r, '455001').raisons.includes(RAISONS_INVENTAIRE.soldeConventionAmbigu));
  r = run([e('455001', 700, 0), e('455002', 1, 0)], { 455001: t(700, 0, 'C/C ALPHA'), 455002: t(1, 0, 'BETA') }, [c]); // inventé
  assert.ok(sur(r, '455001').raisons.includes(RAISONS_INVENTAIRE.soldeConventionAmbigu)); assert.equal(sur(r, '455001').statut, 'a-prouver');
  for (const lib of [undefined, 'C/C']) {
    r = run([e('455001', 700, 0)], { 455001: t(700, 0, lib) }, [c]); // inventé
    assert.equal(sur(r, '455001').statut, 'a-prouver');
  }
  r = run([e('455001', 700, 0)], { 455001: t(700, 0, 'C/C ALPHA') }, null); // inventé
  assert.equal(sur(r, '455001').statut, 'a-prouver');
});

test('B28-7 : jeu rangé : rapport contrôlé de l\'exercice (jeu documents de l\'entrée « conventions ») → compte courant prouvé ; jeu absent → à prouver', async () => {
  const { rangerInventaireEntite } = await import('../api/_compta_faits_inventaire.js');
  const { createRequire } = await import('node:module');
  const C = createRequire(import.meta.url)('../config/classement-entites.json');
  const inv = C.entites.FCI.inventaire, [j, j2] = inv.journaux, cc = `${inv.soldes.preuve.racine}999`;
  const f = faitsRapportConventions({ texte: RAPPORT.replace(/ENTITE/g, 'FCI'), octetsSha: 'c'.repeat(64), nom: 'n.pdf', id: 'i' });
  const docCle = f.doc[0], ts = f.doc[1].texte_sha;
  const passe = async (avecJeu, autres = [], plus = {}) => {
    /** @type {Map<string, any>} */ const base = new Map();
    const fec = [['fait:fec:x:1:v', { journal_fec: 'OD', date: '2029-12-31', compte_fec: '606000', champs: { ecriture_num: '1', debit: 1, credit: 0 } }], ['fait:fec:x:2:v', { journal_fec: 'OD', date: '2029-12-31', compte_fec: '706000', champs: { ecriture_num: '1', debit: 0, credit: 1 } }]];
    const faits = { jeuActif: async (nom) => (nom === 'fec-fci' ? { cle: 'jeu:fec0', valeur: { doc: `doc:${'b'.repeat(64)}:v`, lignes: 2 } }
      : nom === 'documents-fci-conventions' && avecJeu ? { cle: 'jeu:c', valeur: { version_code: f.doc[1].version_code, docs: [{ doc: docCle, a_prouver: [], annee: '2030', texte_sha: ts }, ...autres], ...plus } } : null),
      faitsDuDoc: async (t) => (t === 'rapport-conventions' ? f.faits : t === 'fec' ? fec : []), ajouter: async (x) => { for (const [k, v] of x) base.set(k, v); return { ecrites: x.length }; } };
    const e = (pos, compte, debit, credit, jr = j) => [`k${pos}`, { reference: compte, date: '2030-06-30', libelle_imprime: 'L', champs: { etiquette: 'ecriture', piece: `P${jr}`, journal: jr, debit, credit } }];
    const gl = { totaux: { [cc]: { debit: 0, credit: 200000, solde: -200000, lib: 'C/C ALPHA BETA' }, 999998: { debit: 200000, credit: 0, solde: 200000 } }, ecritures: { a_prouver: [] } }; // inventé
    const r = await rangerInventaireEntite(2030, 'FCI', { faits, lus: [{ faits: [e(1, cc, 0, 200000), e(2, '999998', 200000, 0), e(3, '999998', 1, 0, j2), e(4, '999998', 0, 1, j2)] }], gl }); // inventé
    assert.equal(r.ok, true, JSON.stringify(r.erreurs));
    return [...base.entries()].find(([k, v]) => !/fin/.test(k) && v.pieces)[1].soldes.find((x) => x.compte === cc);
  };
  const p = await passe(true);
  assert.equal(p.statut, 'prouvee'); assert.equal(p.preuves[0], docCle);
  assert.equal((await passe(false)).statut, 'a-prouver');
  const h = await passe(true, [{ doc: 'doc:z', a_prouver: ['format non lu'], annee: null, texte_sha: 'z' }]);
  assert.equal(h.statut, 'a-prouver'); assert.ok(h.raisons.includes(RAISONS_INVENTAIRE.soldeConventionNonControle));
  for (const plus of [{ non_lus: [{ id: 'z', nom: 'scan.pdf' }] }, { manquants: [{ id: 'z', nom: 'n.pdf' }] }]) assert.equal((await passe(true, [], plus)).statut, 'a-prouver');
});

test('B28-9 (relecture 1, MOYEN) : document de l\'entrée non contrôlé → aucun lien ; « S.C.I. » retiré', () => {
  const tot = { 455001: t(700, 0, 'C/C ALPHA S.C.I.') }; // inventé
  let r = run([e('455001', 700, 0)], tot, [conv('doc:a', 'ALPHA', ['ENTITE', 'crediteur', 700])]); // inventé
  assert.equal(sur(r, '455001').statut, 'prouvee');
  r = run([e('455001', 700, 0)], tot, { horsControle: 1 }); // inventé
  assert.equal(sur(r, '455001').statut, 'a-prouver'); assert.ok(sur(r, '455001').raisons.includes(RAISONS_INVENTAIRE.soldeConventionNonControle));
});

test('B28-13 (relecture 1 du lot découpé, MOYEN) : seule la chaîne « C/C » est retirée du libellé, jamais une lettre isolée', () => {
  const r = run([e('455001', 700, 0)], { 455001: t(700, 0, 'C/C ALPHA C') }, [conv('doc:a', 'ALPHA', ['ENTITE', 'crediteur', 700])]); // inventé
  assert.equal(sur(r, '455001').statut, 'a-prouver');
  const ok = run([e('455001', 700, 0)], { 455001: t(700, 0, 'c / c Alpha') }, [conv('doc:a', 'ALPHA', ['ENTITE', 'crediteur', 700])]); // inventé
  assert.equal(sur(ok, '455001').statut, 'prouvee');
});
