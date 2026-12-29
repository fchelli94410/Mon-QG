// Lot attente-papiers-1 (étape 77, 29/12/2026) : famille de fin d'année « en attente de papiers : N » quand toutes ses raisons sont des
// papiers nommés avec une recherche finie ; tout blocage de code ou de choix bloque. Cas de docs/lancements/LOT-attente-papiers-1.json.
// Écrit avant le code. Prêts, biens, clés, montants et dates INVENTÉS (dépôt public).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { ecrituresFinAnnee, PAPIERS } from '../compta/preuves/journal-fin-annee.js';
import { REGLAGES, jugerJournal } from '../compta/preuves/journal-validable.js';
import { attenduDe } from '../compta/preuves/forme-journaux.js';
import { JEUX_PLATEFORMES, restesIntermediaires } from '../compta/preuves/journal-plateformes.js';
import { RAISONS } from '../compta/preuves/journal-message.js';
import { copie, juste } from './monde-journaux-justes.js';

const req = createRequire(import.meta.url), FORME = req('../config/forme-journaux.json');
const IMM = (() => { const P = req('../config/plan-comptable-lmnp.json'); const cs = Object.values(P.immobilisations).filter((c) => c && typeof c === 'object').flatMap((c) => Object.values(c)).filter((x) => x && x.compte).map((x) => String(x.compte)); return { achatsEcrits: new Map(), ouvertures: new Set(cs), ouverturesLues: true }; })();
const J = (compte, debit, credit) => ({ compte, debit, credit, statut: 'a-prouver', raison: 'prorata-source-non-lue' });
const oi = (s, m) => ({ journal: 'OD', date: '2031-12-31', piece: `regul-1648-${s}`, lib: 'inventé', source: `regul-1648-${s}`, lignes: [J('164800', 0, m), J('661100', m, 0)] }); // inventé
const QP = (k) => ({ cle: `quote-part:${k}`, papier: 'quote-part' });
/** prêt sans montant : papiers attendus et blocage de code ou non */
const sansMontant = (pret, papiers, bloque, cause = 'cause inventée') => ({ pret, montant: null, statut: 'a-prouver', cause, papiers, bloque });
const int = (od, prets = [], x = {}) => { const m = prets.filter((p) => p.montant === null).map((p) => p.pret); return { an: 2031, od, total_lu: od.length ? od.reduce((s, o) => s + o.lignes[0].credit, 0) : null, complet: !m.length && od.length > 0, complet_hors_papiers: od.length > 0 && prets.every((p) => p.montant !== null || p.bloque === false), manquants: m, prets, statut: 'a-prouver', ...x }; };
const dot = () => ({ an: 2031, raisons: [], lignes: [], anomalies: [], sommes: { prouve: 0, egal_cabinet: 0, a_prouver: 0, total: 0 } });
const sej = () => ({ an: 2031, od: [], total_lu: null, complet: true, statut: 'a-prouver', causes: [], en_transit: [] });
const av = (x = {}) => ({ an: 2031, retenues: [], a_part: [], total: 0, ...x });
const RECH = (cle, le = '2032-01-20') => ({ cle, papier: 'quote-part', ou: ['onedrive', 'mails', 'base'], le, resultat: 'introuvable' }); // inventé
const F = (interetsCourus, x = {}) => ecrituresFinAnnee({ an: 2031, dotations: dot(), interetsCourus, sejours: sej(), chargesAvance: av(), biensQuotePart: [], acquisitionsLues: true, immobilisations: IMM, ...x });
const fam = (r, f) => { const l = r.familles.filter((y) => y.famille === f); assert.equal(l.length, 1, f); return l[0]; };
const IC = (r) => fam(r, 'interets-courus');

test('liste fermée des papiers : la quote-part seule dans ce lot', () => { assert.deepEqual(Object.keys(PAPIERS), ['quote-part']); });

test('cas 1 : seule raison un papier nommé avec recherche finie : en attente de papiers, non bloquant, jamais complète', () => {
  const ic = int([oi('a', 300)], [sansMontant('pq', [QP('k1')], false)]);
  const r = F(ic, { recherchesPapiers: [RECH('quote-part:k1')], jourPieces: '2032-01-10' }), f = IC(r);
  assert.equal(f.etat, 'en-attente-papiers'); assert.ok(f.raisons.includes('en attente de papiers : 1'), f.raisons.join(' | '));
  assert.deepEqual(f.papiers, [{ cle: 'quote-part:k1', papier: 'quote-part', recherche: 'finie' }]);
});

test('cas 3 : sans recherche (calcul en ligne de ce lot) : recherche du papier à faire, bloque', () => {
  const f = IC(F(int([oi('a', 300)], [sansMontant('pq', [QP('k1')], false)])));
  assert.equal(f.etat, 'incomplete'); assert.ok(f.raisons.includes('recherche du papier à faire : 1'), f.raisons.join(' | '));
  assert.deepEqual(f.papiers, [{ cle: 'quote-part:k1', papier: 'quote-part', recherche: 'a-faire' }]);
});

test('cas 2 : papier et blocage de code sur le même prêt (quote-part et nouveau tableau sans lecteur) : incomplete, papier nommé à part', () => {
  const f = IC(F(int([oi('a', 300)], [sansMontant('pq', [QP('k1')], true)]), { recherchesPapiers: [RECH('quote-part:k1')], jourPieces: '2032-01-10' }));
  assert.equal(f.etat, 'incomplete'); assert.ok(f.raisons.includes('éléments non comptés par le module d\'origine'));
  assert.equal(f.papiers.length, 1);
});

test('cas 4 : papier hors liste fermée ou clé absente : code, incomplete', () => {
  for (const p of [{ cle: 'x:k1', papier: 'contrat-inconnu' }, { papier: 'quote-part' }, 'quote-part']) {
    const f = IC(F(int([oi('a', 300)], [sansMontant('pq', [p], false)]), { recherchesPapiers: [RECH('quote-part:k1')], jourPieces: '2032-01-10' }));
    assert.equal(f.etat, 'incomplete', JSON.stringify(p)); assert.ok(f.raisons.includes('papier attendu illisible'), f.raisons.join(' | '));
  }
});

test('cas 6 : même clé quotesParts pour deux prêts = un papier ; deux clés pour un même bien = deux papiers', () => {
  const R = { recherchesPapiers: [RECH('quote-part:k1'), RECH('quote-part:k2')], jourPieces: '2032-01-10' };
  const un = IC(F(int([oi('a', 300)], [sansMontant('p1', [QP('k1')], false), sansMontant('p2', [QP('k1')], false)]), R));
  assert.equal(un.papiers.length, 1); assert.ok(un.raisons.includes('en attente de papiers : 1'));
  const deux = IC(F(int([oi('a', 300)], [sansMontant('p1', [QP('k1')], false), sansMontant('p2', [QP('k2')], false)]), R));
  assert.equal(deux.papiers.length, 2); assert.ok(deux.raisons.includes('en attente de papiers : 2'));
});

test('cas 10 (écritures et totaux) : aucune écriture ajoutée, total sans le montant en attente', () => {
  const r = F(int([oi('a', 300)], [sansMontant('pq', [QP('k1')], false)]), { recherchesPapiers: [RECH('quote-part:k1')], jourPieces: '2032-01-10' }), f = IC(r);
  assert.deepEqual([f.total, f.ecrit], [300, 300]); assert.deepEqual(r.od.map((o) => o.source), ['regul-1648-a']);
});

test('cas 11 et pannes : recherche périmée, mal formée, ou jour des pièces absent : recherche à faire, bloque', () => {
  const ic = int([oi('a', 300)], [sansMontant('pq', [QP('k1')], false)]);
  for (const x of [{ recherchesPapiers: [RECH('quote-part:k1', '2032-01-05')], jourPieces: '2032-01-10' }, { recherchesPapiers: [RECH('quote-part:k1')] },
    { recherchesPapiers: [{ ...RECH('quote-part:k1'), resultat: 'trouve' }], jourPieces: '2032-01-10' }, { recherchesPapiers: [{ ...RECH('quote-part:k1'), ou: [] }], jourPieces: '2032-01-10' },
    { recherchesPapiers: 'x', jourPieces: '2032-01-10' }, { recherchesPapiers: [RECH('quote-part:k1')], jourPieces: '2032-02-30' },
    { recherchesPapiers: [RECH('quote-part:k1', '2030-06-01')], jourPieces: '2030-05-01' } /* relecture : jour des pièces avant l'exercice */]) {
    const f = IC(F(ic, x)); assert.equal(f.etat, 'incomplete', JSON.stringify(x)); assert.ok(f.raisons.includes('recherche du papier à faire : 1'), JSON.stringify(x));
  }
});

test('cas 14 et 5 : famille écartée, fermée ou toujours incomplète par règle : jamais en attente', () => {
  const R = { recherchesPapiers: [RECH('quote-part:k1')], jourPieces: '2032-01-10' };
  assert.equal(IC(F({ ...int([oi('a', 300)], [sansMontant('pq', [QP('k1')], false)]), an: 2030 }, R)).etat, 'refusee');
  const ecartee = int([oi('a', 300), { ...oi('b', 5), date: '2030-01-01' }], [sansMontant('pq', [QP('k1')], false)]);
  assert.equal(IC(F(ecartee, R)).etat, 'incomplete');
  for (const f of ['produits-constates-avance', 'dettes-fournisseurs']) assert.notEqual(fam(F(int([oi('a', 300)]), R), f).etat, 'en-attente-papiers');
});

test('cas 9 et 15 : sans papier et sans raison : complete comme avant ; charges d\'avance inchangées', () => {
  const r = F(int([oi('a', 300)]));
  assert.equal(IC(r).etat, 'complete'); assert.deepEqual(IC(r).papiers, []);
  const f = fam(F(int([oi('a', 300)]), { chargesAvance: av({ periode_absente: { nb: 3, total: 9 } }) }), 'charges-d-avance');
  assert.ok(f.raisons.includes('pièces sans période lue : 3')); assert.equal(f.etat, 'incomplete');
});

// ---------- code de fin d'année et jugement du journal ----------
test('code « fin-annee-en-attente-papiers » : non bloquant, connu du message ; état « en-attente-papiers » non bloquant dans la liste', () => {
  const ex = FORME.journaux.lmnp.exigences;
  assert.equal(ex['.raisons[].code'].valeurs['fin-annee-en-attente-papiers'], 'N');
  assert.equal(ex['.fin_annee.familles[].etat'].valeurs['en-attente-papiers'], 'N');
  assert.ok(RAISONS.includes('fin-annee-en-attente-papiers'));
});

const PF = copie(REGLAGES); PF.journaux.lmnp.intermediaires = Object.fromEntries(Object.entries(PF.journaux.lmnp.intermediaires).filter(([f]) => JEUX_PLATEFORMES.includes(f)));
const RUB = ['dotations', 'interets-courus', 'sejours-a-recevoir', 'charges-d-avance', 'dettes-fournisseurs', 'sorties', 'produits-constates-avance', 'versements-en-transit', 'part-privee'];
const CALCUL = 'c'.repeat(64), FIN = '2031-12-31'; // inventé
const vide = () => ({ debit: 0, credit: 0, solde: 0, statut: 'prouve', a_prouver: 0 });
function meuble(codes, etats = {}) {
  const v = juste('lmnp', { ...attenduDe('LMNP', 2031, PF.journaux), calcul: CALCUL }), cfg = PF.journaux.lmnp;
  v.calcul = CALCUL;
  v.journal.ecritures = [{ source: 'A|r|0', date: '2031-05-04', origine: 'banque', lignes: [{ compte: '512010', aux: null, debit: 700, credit: 0, statut: 'reliee', raison: null }, { compte: '706000', aux: null, debit: 0, credit: 700, statut: 'reliee', raison: null }] }]; // inventé
  v.journal.prets = PF.prets.filter((p) => p.comptes.length).map((p) => ({ pret: p.id, compte: p.comptes[0], etat: 'partage', complet: true, ecart_restant_du: 0 }));
  v.journal.balance = Object.fromEntries(['512010', '706000', ...PF.prets.flatMap((p) => [...p.comptes, ...(p.compte_differes ? [p.compte_differes] : [])]), '164800', '168840'].map((c) => [c, vide()])); // inventé
  v.journal.controles_banque.soldes = Object.entries(cfg.comptes).map(([compte, num]) => ({ compte, num, date: FIN, attendu: 5, journal: 5, egal: true })); // inventé
  v.journal.controles_banque.releves = Object.keys(cfg.comptes).map((compte, i) => ({ compte, releve: 'r', etat: i ? 'juste' : 'à cheval', fin: FIN }));
  v.fin_annee.familles = RUB.map((famille) => ({ famille, etat: etats[famille] || 'complete' }));
  const fam2 = Object.keys(cfg.intermediaires).map((famille) => ({ famille, etat: 'complete', biens: ['x'] }));
  v.plateformes.familles = fam2.filter((f) => JEUX_PLATEFORMES.includes(f.famille)); v.gerants.familles = fam2.filter((f) => !JEUX_PLATEFORMES.includes(f.famille)); v.conciergerie.familles = [];
  v.plateformes.restes = restesIntermediaires(cfg.intermediaires, {}, v.plateformes.familles).map((r) => ({ ...r, ...(JEUX_PLATEFORMES.includes(r.famille) ? { du: 0, ecart: 0, du_statut: 'lue', du_raisons: [], du_attente: [], du_dit: 'x' } : { attendu: 0, egal: true }) }));
  v.raisons = [...v.raisons, ...codes];
  return v;
}
const comparaison = () => { const f = juste('fec-lmnp', { an: 2031, calcul: CALCUL }); f.calcul = CALCUL; return f; };
const M = (j) => jugerJournal({ entite: 'LMNP', an: 2031, jour: '2032-01-01', a_jour: true, journal: j, comparaison: comparaison() }, PF);
const FP = 'fin d\'année : en attente de papiers';
const lePapier = (r) => r.en_attente.par_raison.filter((x) => x.vu === FP);
const sesRaisons = (r) => r.raisons.filter((x) => /fin_annee|fin-annee|en-attente-papiers|en attente de papiers/.test(`${x.champ} ${x.vu} ${x.exige}`));

test('cas 1 et 13 : journal avec une famille en attente et le code au bon nombre : en attente (non mesuré), validable faux', () => {
  const r = M(meuble([{ code: 'fin-annee-en-attente-papiers', nombre: 1 }], { 'interets-courus': 'en-attente-papiers' }));
  assert.deepEqual(lePapier(r).map((x) => [x.nombre, x.montant, x.mesure]), [[1, 0, false]]);
  assert.deepEqual(sesRaisons(r), []); assert.equal(r.validable, false);
});

test('cas 7 et 12 : famille en attente sans le code, ou code au mauvais nombre, ou code sans famille : bloque', () => {
  for (const [codes, etats] of [[[], { 'interets-courus': 'en-attente-papiers' }], [[{ code: 'fin-annee-en-attente-papiers', nombre: 2 }], { 'interets-courus': 'en-attente-papiers' }],
    [[{ code: 'fin-annee-en-attente-papiers', nombre: 1 }], {}]]) {
    const r = M(meuble(codes, etats));
    assert.ok(sesRaisons(r).some((x) => x.vu === 'nombre de familles en attente de papiers différent du code'), JSON.stringify(sesRaisons(r)));
    assert.equal(lePapier(r).length, 0);
  }
});

// ---------- module des intérêts courus : la quote-part non prouvée est un papier nommé ----------
import { interetsCourus } from '../compta/preuves/interets-courus.js';
const nb = (c) => (c / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, ' ');
const jj = (d) => d.split('-').reverse().join('/');
const L = (d, k, i, crd) => `ECH ${jj(d)}   ${[k, i, 0, 0, k + i, crd, 0, crd].map(nb).join('     ')}`;
const TXT = [L('2031-11-05', 10000, 3300, 990000), L('2031-12-05', 10000, 3200, 980000), L('2032-01-05', 10000, 3100, 970000)].join('\n'); // inventé
const FECI = [{ cle: 'z1', journal: 'BQ', date: '2031-06-01', compte: '512000', libelle: 'X', debit: 1, credit: 0 }, { cle: 'z2', journal: 'BQ', date: '2031-06-01', compte: '706000', libelle: 'X', debit: 0, credit: 1 }]; // inventé
const IC2 = (prets, tableaux, lus, quotesParts) => interetsCourus({ an: 2031, fec: FECI, journauxOuverture: ['AN'], prets, tableaux, lus, quotesParts });
const TB = (pret, x = {}) => ({ pret, lecteur: 'lcl', fichier: `f${pret}`, ...x });
const LU = (pret) => ({ [pret]: { texte: TXT, fichier: `f${pret}`, sha256: 's' } });

test('cas 8 (module) : seule cause la quote-part : papier nommé par la clé quotesParts, non bloquant ; total complet hors papiers, jamais complet', () => {
  const r = IC2([{ id: 'a', bien: 'b1' }, { id: 'c', bien: 'b2' }], [TB('a', { quotePart: 'k1' }), TB('c')], { ...LU('a'), ...LU('c') }, { k1: { taux: null, raison: 'sans pièce' } });
  const a = r.prets.find((x) => x.pret === 'a');
  assert.deepEqual([a.montant, a.papiers, a.bloque], [null, [{ cle: 'quote-part:k1', papier: 'quote-part' }], false]);
  assert.match(a.cause, /quote-part du bien dans le prêt non prouvée/);
  assert.deepEqual([r.complet, r.complet_hors_papiers], [false, true]);
  // bout à bout : famille en attente si la recherche est finie
  const f = IC(F({ ...r, an: 2031 }, { recherchesPapiers: [RECH('quote-part:k1')], jourPieces: '2032-01-10' }));
  assert.equal(f.etat, 'en-attente-papiers', f.raisons.join(' | '));
});

test('cas 2 (module) : quote-part non prouvée et tableau sans lecteur (code) : papier nommé, bloque ; la cause de code est dite', () => {
  const r = IC2([{ id: 'a', bien: 'b1' }], [TB('a', { quotePart: 'k1', lecteur: undefined, raison: 'nouveau tableau sans lecteur' })], LU('a'), { k1: { taux: null } });
  const a = r.prets[0];
  assert.deepEqual([a.montant, a.papiers, a.bloque, r.complet_hors_papiers], [null, [{ cle: 'quote-part:k1', papier: 'quote-part' }], true, false]);
  assert.match(a.cause, /quote-part.*nouveau tableau sans lecteur/);
  const t = IC2([{ id: 'a', bien: 'b1' }], [TB('a', { quotePart: 'k1' })], { a: { texte: 'rien de lisible', fichier: 'fa' } }, { k1: { taux: null } }).prets[0];
  assert.equal(t.bloque, true, 'tableau illisible : code, même avec la quote-part manquante');
});

test('relecture : quote-part manquante et intérêts différés encore dus lus sur le tableau : bloque (code gardé)', () => {
  const LD = (d, k, i, crd, dif) => `ECH ${jj(d)}   ${[k, i, 0, 0, k + i, crd, dif, crd + dif].map(nb).join('     ')}`;
  const txt = [LD('2031-11-05', 10000, 3300, 990000, 500), LD('2031-12-05', 10000, 3200, 980000, 700), LD('2032-01-05', 10000, 3100, 970000, 900)].join('\n'); // inventé
  const a = IC2([{ id: 'a', bien: 'b1' }], [TB('a', { quotePart: 'k1' })], { a: { texte: txt, fichier: 'fa', sha256: 's' } }, { k1: { taux: null } }).prets[0];
  assert.deepEqual([a.montant, a.bloque, a.papiers.length], [null, true, 1]); assert.match(a.cause, /quote-part.*différés/);
});
