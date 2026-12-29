// Lot fnp-tva-1 (étape 66d, morceau 2b) : 408 d'ouverture d'une société assujettie à la TVA soldé par la facture reçue, TVA laissée en
// attente. Un test au moins par cas et par panne de docs/lancements/LOT-fnp-tva-1.json. Sociétés, numéros et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { empreinteTva, factures408, provisions408 } from '../compta/faits/fnp-tva.js';
import { RAISONS_RECUES } from '../compta/faits/facture-recue.js';
import { empreinteOuverture } from '../compta/preuves/ouverture-lue.js';
import { VERSION_OUVERTURE_ENTITE } from '../compta/preuves/ouverture-entite.js';
import { rangerJournalEntite } from '../api/_compta_journal_entite.js';
import { achatsDuJeu, entreeDe, LECTEURS, nomJeuDocuments } from '../api/_compta_faits_documents.js';
import { trierAbsents } from '../api/_compta_societe_base.js';
import { cleDoc, cleFait, cleFin, cleJeu, creerFaits, stockageMemoire } from '../api/_faits.js';

const AN = 2030, N1 = `${AN - 1}-12-31`, MOI = 'XX11', AUTRE = 'XX22';
const R = { entree: 'achats', compte: '408100', tva_attente: '445860', tva_deductible: '445660', charge: '622601', fournisseur: '401000', aux: 'FTRUC', nom: 'TRUC', fournisseur_tva_sha256: [empreinteTva(MOI)] };
const O = (compte, solde, aux = null) => ({ compte, aux, auxLib: null, debit: Math.max(solde, 0), credit: Math.max(-solde, 0), statut: 'a-prouver', raison: 'repris (inventé)' });
const G = (compte, m, libelle, plus = {}) => ({ compte, date: N1, debit: Math.max(m, 0), credit: Math.max(-m, 0), piece: 'P1', journal: 'DK', libelle, refus: false, ...plus });
const trio = (libelle, ht, tva, plus = {}, charge = '622601') => [G('408100', -(ht + tva), libelle, plus), G(charge, ht, libelle, plus), G('445860', tva, libelle, plus)];
const GL = [...trio('FNP TRUC JURID', 1000, 200), ...trio('FRAIS GREFFE', 50, 10, {}, '622700')], OUV = [O('408100', -1260), O('445860', 210)];
const L = (ht, au = null) => ({ libelle: 'ligne', ht, au });
const achat = (lignes, plus = {}) => { const ht = lignes.reduce((s, l) => s + l.ht, 0), tva = Math.round(ht * 0.2); return { cle: 'd', etiquette: ht < 0 ? 'avoir' : 'facture', numero: 'F1', date: `${AN}-06-10`, fournisseurTva: MOI, ht, tva, ttc: ht + tva, taux: 2000, mention: 'encaissements', lignes, raisons: ht < 0 ? [RAISONS_RECUES.avoir] : [], avoirOppose: false, ...plus }; };
const VRAIE = [L(1000, N1), L(50), L(40)];
const lancer = (factures, { gl = GL, ouverture = OUV, achats = {}, ...plus } = {}) => factures408({ an: AN, R, reprise: {}, ouverture, gl, achats: factures && { lu: true, factures, bloque: [], dits: [], ...achats }, ...plus });
const dit = (r) => r.statuts.map((s) => `${s.quoi} : ${s.raison}`).join('\n');
const rien = (r, re, quoi = '') => { assert.deepEqual(r.od, [], quoi); assert.match(dit(r), re, quoi); assert.ok(r.statuts.every((s) => s.statut === 'a-prouver' && s.comptes.includes('445660') && s.comptes.includes('408100'))); };
const lignes = (x) => x.lignes.map((y) => [y.compte, y.debit, y.credit]);

test('vraie forme : la facture solde les deux lignes, seule la troisième en charge, sa seule TVA en attente ; date et n° de la facture', () => {
  const r = lancer([achat(VRAIE)]), [x] = r.od;
  assert.equal(r.od.length, 1); assert.deepEqual([x.journal, x.date, x.pieceDate, x.piece, x.source, x.statut], ['AC', `${AN}-06-10`, `${AN}-06-10`, 'F1', 'fnp-tva-F1', 'a-prouver']);
  assert.deepEqual(lignes(x), [['408100', 1260, 0], ['622601', 40, 0], ['445860', 8, 0], ['401000', 0, 1308]]); assert.deepEqual([x.lignes[3].aux, x.lignes[3].lettrage], ['FTRUC', 'F1']);
  assert.match(dit(r), /TVA déductible incomplète ; mention imprimée : encaissements/); assert.deepEqual([r.horsJournal, r.attendues], [[], []]);
});

test('journal entier : 408 à zéro, équilibre, 401 au T.T.C. ; sans réglage, par le FEC, ou sans 408 : rien de plus', () => {
  const cfg = { attente: '471000', comptes: { b: '512001' }, journaux: { b: { code: 'BQ1' } }, contreparties: {}, reprise: {}, ouverture: { code: 'AN', lib: 'A-nouveaux' }, od: {}, fnp_tva: R };
  const l = [O('101300', -90000), O('512001', 91050), ...OUV], achats = { lu: true, factures: [achat(VRAIE)], bloque: [], dits: [] };
  const calcul = (c, plus = {}) => journalEntite({ an: AN, cfg: c, classement: null, fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: null, glOuverture: GL, achats, ouverture: { lignes: l }, fac: null, ...plus });
  const r = calcul(cfg), b = r.journal.balance; assert.equal(r.journal.controles.equilibre, true);
  assert.deepEqual(['408100', '445860', '622601', '401000'].map((c) => b[c].solde), [0, 218, 40, -1308]); assert.equal(b['408100'].statut, 'a-prouver');
  assert.ok(r.statuts.some((s) => s.quoi === 'facture F1' && s.comptes.includes('445660')));
  const { fnp_tva: _, ...nu } = cfg, avant = calcul(nu); assert.ok(!avant.journal.ecritures.some((x) => String(x.source).startsWith('fnp-tva-'))); assert.equal(avant.journal.balance['408100'].solde, -1260);
  const fec = [{ compte_fec: '408100', date: N1, libelle_imprime: 'x', champs: { debit: 0, credit: 1260 } }, { compte_fec: '512001', date: N1, libelle_imprime: 'x', champs: { debit: 1260, credit: 0 } }];
  assert.deepEqual(calcul(cfg, { ouverture: undefined, fec }), calcul(nu, { ouverture: undefined, fec }));
  assert.deepEqual(lancer([achat(VRAIE)], { ouverture: [O('445860', 210)] }), { od: [], statuts: [], horsJournal: [], attendues: [] });
});

test('sans clôture d\'avant imprimée, sans égalité, à un centime près : rien ; honoraires de l\'exercice jamais touchés', () => {
  rien(lancer([achat([L(284)])]), /encore ouverte\(s\), facture pas trouvée/); rien(lancer([achat([L(1000), L(50)])]), /pas trouvée/); rien(lancer([]), /pas trouvée/);
  for (const x of [1001, 999]) { const r = lancer([achat([L(x, N1)])]); rien(r, /montant différent/); assert.equal(r.horsJournal.length, 1); assert.equal(r.attendues.length, 2); }
  rien(lancer([achat([L(1000, `${AN - 2}-12-31`), L(50)])]), /pas trouvée/, 'autre clôture');
});

test('correspondance partielle : permise si toute la facture est reconnue ; sinon rien, jamais deux fois en charge', () => {
  const r = lancer([achat([L(1000, N1)])]); assert.deepEqual(lignes(r.od[0]), [['408100', 1200, 0], ['401000', 0, 1200]]); assert.match(dit(r), /1 facture\(s\) à recevoir encore ouverte/); assert.deepEqual(r.attendues.map((x) => x.montant), [60]);
  rien(lancer([achat([L(1000, N1), L(55)])]), /ligne non reconnue alors qu'une facture à recevoir reste ouverte/);
  rien(lancer([achat([L(50, N1)])]), /fournisseur ou clôture d'avant absents/, 'ligne sans nom, seule');
  // l'autre ligne est soldée par une seconde facture : la première peut porter une ligne en plus ; ordre sans effet
  const gl = [...trio('TRUC A', 1000, 200), ...trio('TRUC B', 50, 10)], deux = [achat([L(1000, N1), L(40)]), achat([L(50, N1)], { numero: 'F2' })];
  for (const l of [deux, [...deux].reverse()]) assert.deepEqual(lancer(l, { gl }).od.map((x) => x.piece).sort(), ['F1', 'F2']);
  // la seconde est douteuse : la ligne reste ouverte, la première est refusée aussi
  rien(lancer([deux[0], { ...deux[1], raisons: [RAISONS_RECUES.somme] }], { gl }), /ligne non reconnue/);
});

test('deux factures pour la même ligne, même douteuse ou d\'un fournisseur non lu : aucune ; autre fournisseur sûr : sans effet', () => {
  rien(lancer([achat(VRAIE), achat(VRAIE, { numero: 'F2' })]), /deux factures pour la même|mêmes lignes/);
  rien(lancer([achat(VRAIE), achat(VRAIE, { numero: 'F2', raisons: [RAISONS_RECUES.somme] })]), /deux factures pour la même|mêmes lignes/);
  rien(lancer([achat(VRAIE), achat(VRAIE, { numero: 'F2', fournisseurTva: null })]), /deux factures pour la même|mêmes lignes/);
  rien(lancer([achat(VRAIE, { fournisseurTva: AUTRE })]), /pas trouvée/); rien(lancer([achat(VRAIE, { fournisseurTva: null })]), /fournisseur non lu/);
  assert.equal(lancer([achat(VRAIE), achat(VRAIE, { fournisseurTva: AUTRE })]).od.length, 1);
  const seconde = [L(1000, N1), L(50), L(45)]; for (const x of [{}, { raisons: [RAISONS_RECUES.somme] }, { fournisseurTva: null }]) rien(lancer([achat(VRAIE), achat(seconde, { numero: 'F2', ...x })]), /deux factures pour la même facture à recevoir/);
});

test('avoirs : opposé, partiel, d\'une clôture d\'avant ou de même T.T.C. = rien ; sans lien = écrite et dit', () => {
  for (const l of [[40], [1090], [1000], [1000, 50, 40]]) rien(lancer([achat(VRAIE), achat(l.map((x) => L(x)), { etiquette: 'avoir', raisons: [RAISONS_RECUES.avoir] })]), /un avoir peut annuler/, `sans signe moins ${l}`);
  for (const a of [achat([L(-40)]), achat([L(-7, N1)]), achat([L(-1000), L(-50), L(-40)]), achat([L(-1090)])]) rien(lancer([achat(VRAIE), a]), /un avoir peut annuler/);
  rien(lancer([achat(VRAIE, { avoirOppose: true })]), /un avoir peut annuler/);
  const r = lancer([achat(VRAIE), achat([L(-10)])]); assert.equal(r.od.length, 1); assert.match(dit(r), /1 avoir\(s\) du fournisseur pas écrit/);
  assert.equal(lancer([achat(VRAIE), achat([L(-40)], { fournisseurTva: AUTRE })]).od.length, 1);
});

test('ligne sans nom : même pièce exigée, et dite ; facture refaite aux mêmes lignes, sans clôture : rien ; même montant ailleurs : dit ; autres exercices : dit', () => {
  const r = lancer([achat(VRAIE)]); assert.match(dit(r), /« FRAIS GREFFE » reconnue par son seul montant/); assert.match(dit(r), /autre exercice pas cherchés/); assert.doesNotMatch(dit(r), /porte le même montant/);
  rien(lancer([achat(VRAIE)], { gl: [...trio('FNP TRUC JURID', 1000, 200), ...trio('FNP EDF', 50, 10, { piece: 'P2' })] }), /autre pièce du grand livre/);
  rien(lancer([achat(VRAIE), achat([L(40), L(50), L(1000)], { numero: 'F2' })]), /mêmes lignes/);
  const m = lancer([achat(VRAIE), achat([L(50)], { numero: 'F2' })]); assert.equal(m.od.length, 1); assert.match(dit(m), /porte le même montant/); assert.doesNotMatch(dit(m), /même total/);
  const g = lancer([achat(VRAIE), achat([L(1050), L(40)], { numero: 'F2' })]); assert.equal(g.od.length, 1); assert.match(dit(g), /même total : elle peut la remplacer/); assert.doesNotMatch(dit(lancer([achat(VRAIE), achat([L(1050), L(40)], { numero: 'F2', fournisseurTva: AUTRE })])), /même total|même montant/);
  assert.equal(lancer([achat(VRAIE), achat([L(40), L(50), L(1000)], { numero: 'F2', fournisseurTva: AUTRE })]).od.length, 1);
});

test('facture douteuse, sans n°, d\'un autre exercice, d\'une autre clôture, de montant nul ou négatif : rien', () => {
  for (const x of [RAISONS_RECUES.double, RAISONS_RECUES.mention, RAISONS_RECUES.scan]) rien(lancer([achat(VRAIE, { raisons: [x] })]), /facture à prouver/);
  for (const x of [{ numero: null }, { ht: null }, { taux: null }, { ttc: null }]) rien(lancer([achat(VRAIE, x)]), /n° ou montants non lus|taux de TVA/, JSON.stringify(x));
  rien(lancer([achat(VRAIE, { ht: 1100, ttc: 1318 })]), /TVA ou total/, 'somme des lignes'); rien(lancer([achat([L(1000), L(50, N1)])]), /clôture d'avant absents/, 'clôture sur la seule ligne sans nom');
  for (const d of [`${AN - 1}-12-20`, `${AN + 1}-01-05`]) rien(lancer([achat(VRAIE, { date: d })]), /pas trouvée/);
  rien(lancer([achat([...VRAIE.slice(0, 2), L(40, `${AN - 2}-12-31`)])]), /autre clôture/); rien(lancer([achat([...VRAIE, L(0)])]), /nulle ou négative/);
});

test('TVA : autre taux = rien ; mention jamais décisive ; un centime de plus en attente, un de moins = rien ; total faux = rien', () => {
  rien(lancer([achat(VRAIE, { taux: 1000, tva: 109, ttc: 1199 })]), /taux de TVA différent/);
  for (const m of ['debits', 'aucune', null]) { const r = lancer([achat(VRAIE, { mention: m })]); assert.deepEqual(lignes(r.od[0]), lignes(lancer([achat(VRAIE)]).od[0])); assert.match(dit(r), new RegExp(`mention imprimée : ${m || 'aucune'}`)); }
  const seule = [L(1000, N1), L(50)]; assert.deepEqual(lignes(lancer([achat(seule)]).od[0]), [['408100', 1260, 0], ['401000', 0, 1260]]);
  assert.deepEqual(lignes(lancer([achat(seule, { tva: 211, ttc: 1261 })]).od[0]), [['408100', 1260, 0], ['445860', 1, 0], ['401000', 0, 1261]]);
  rien(lancer([achat(seule, { tva: 209, ttc: 1259 })]), /TVA ou total/); rien(lancer([achat(seule, { tva: 230, ttc: 1280 })]), /TVA ou total/); rien(lancer([achat(VRAIE, { ttc: 1309 })]), /TVA ou total/);
});

test('ligne non provisionnée de la clôture d\'avant : charge, dite ; deux lignes de même H.T. : une seule prise', () => {
  const r = lancer([achat([L(1000, N1), L(50), L(40, N1)])]); assert.equal(r.od.length, 1); assert.match(dit(r), /non provisionnée/);
  assert.deepEqual(lignes(lancer([achat([L(1000), L(1000, N1), L(50)])]).od[0]).slice(0, 2), [['408100', 1260, 0], ['622601', 1000, 0]]);
});

test('deux lignes du 408 de même H.T. : pareilles, une seule soldée ; différentes, rien', () => {
  const pareil = [...trio('TRUC', 1000, 200), ...trio('TRUC', 1000, 200)], o = { ouverture: [O('408100', -2400), O('445860', 400)] };
  const r = lancer([achat([L(1000, N1)])], { ...o, gl: pareil }); assert.deepEqual(lignes(r.od[0]), [['408100', 1200, 0], ['401000', 0, 1200]]); assert.equal(r.attendues.length, 1);
  rien(lancer([achat([L(1000, N1)])], { ...o, gl: [...trio('TRUC', 1000, 200), ...trio('GREFFE', 1000, 200)] }), /deux factures à recevoir différentes/);
});

test('grand livre : somme, débit, tiers, pièce, trios, illisible, absent = rien pour aucune ligne', () => {
  const f = [achat(VRAIE)], cas = /** @type {[string, any, RegExp][]} */ ([
    ['somme', { ouverture: [O('408100', -1300), O('445860', 210)] }, /différents du 408/], ['débit', { gl: [...GL, G('408100', 5, 'x', { piece: 'P2' })] }, /408 débité/], ['tiers', { ouverture: [O('408100', -1260, 'T'), O('445860', 210)] }, /tiers imprimé/],
    ['autre compte 408', { ouverture: [O('408200', -1260), O('445860', 210)] }, /408 sans réglage/], ['déséquilibre', { gl: [...GL, G('622601', 5, 'x')] }, /déséquilibrée/], ['autre compte', { gl: [...GL, G('401000', 5, 'x'), G('622601', -5, 'x')] }, /autre chose/],
    ['libellé', { gl: GL.map((x, i) => (i === 1 ? { ...x, libelle: 'AUTRE' } : x)) }, /impossibles à réunir/], ['somme du trio', { gl: GL.map((x, i) => (i === 1 ? { ...x, debit: 990 } : i === 4 ? { ...x, debit: 60 } : x)) }, /impossibles à réunir/],
    ['deux façons', { gl: [G('408100', -1260, 'TRUC'), G('622601', 1000, 'TRUC'), G('445860', 260, 'TRUC'), G('622700', 1060, 'TRUC'), G('445860', 200, 'TRUC'), G('408100', -1260, 'TRUC')], ouverture: [O('408100', -2520), O('445860', 460)] }, /impossibles à réunir/],
    ['refus', { gl: [...GL, { ...G('606000', 0, null), refus: true }] }, /illisible/], ['refus sans compte', { gl: [...GL, { ...G('', 0, null), date: `${AN - 1}-05-01`, refus: true }] }, /illisible/], ['refus sans date', { gl: [...GL, { ...G('606000', 0, null), date: null, refus: true }] }, /illisible/], ['refus sur un 408', { gl: [...GL, { ...G('408100', 0, null), date: `${AN - 1}-05-01`, refus: true }] }, /illisible/], ['sans journal', { gl: GL.map((x) => ({ ...x, journal: null })) }, /sans journal/],
    ['autre 408', { gl: GL.map((x, i) => (i === 3 ? { ...x, compte: '408900' } : x)) }, /autre numéro/], ['débit et crédit', { gl: GL.map((x, i) => (i === 0 ? { ...x, debit: 5 } : x)) }, /408 débité/], ['débit négatif', { gl: [...GL, G('622601', 5, 'x', { debit: -5, credit: -5 })] }, /autre chose/], ['classe 4', { gl: GL.map((x, i) => (i === 1 ? { ...x, compte: '471000' } : x)) }, /autre chose/], ['sans pièce', { gl: GL.map((x) => ({ ...x, piece: null })) }, /sans pièce/],
    ['absent', { gl: null }, /absent ou incomplet/], ['aucun', { gl: undefined }, /aucun grand livre/], ['tva courte', { ouverture: [O('408100', -1260), O('445860', 209)] }, /plus petite/], ['tva absente', { ouverture: [O('408100', -1260)] }, /plus petite/]]);
  for (const [quoi, o, re] of cas) { const r = factures408({ an: AN, R, reprise: {}, ouverture: OUV, gl: GL, achats: { lu: true, factures: f, bloque: [], dits: [] }, ...o }); rien(r, re, quoi); assert.equal(r.horsJournal.length, 1, quoi); assert.equal(r.attendues.length, 1, quoi); }
  assert.equal(lancer(f, { gl: [...GL, G('408100', -900, 'TRUC', { date: `${AN - 1}-01-01`, journal: 'AN' }), G('408100', 900, 'TRUC', { date: `${AN - 1}-01-01` }), { ...G('606000', 0, null), date: `${AN - 1}-05-01`, refus: true }] }).od.length, 1, 'autres jours ignorés');
  const r = lancer(f, { ouverture: [O('408100', -1260), O('445860', 214)] }); assert.equal(r.od.length, 1); assert.match(dit(r), /reste d'années plus anciennes/);
  assert.equal(provisions408(GL.map((x) => (x.compte === '408100' ? { ...x, compte: '408900' } : x)), OUV, { compte: '408100', tva: '445860', reprise: { 408900: '408100' }, an: AN })?.provisions.length, 2, 'table de reprise');
});

test('achats pas lus ou incomplets : rien ; ce qui est seulement dit ne bloque pas', () => {
  rien(lancer(null), /pas encore lues/); rien(lancer([achat(VRAIE)], { achats: { lu: false } }), /pas encore lues/); rien(lancer([achat(VRAIE)], { achats: { bloque: ['1 fichier(s) non lu(s)'] } }), /incomplètes : 1 fichier/);
  const r = lancer([achat(VRAIE)], { achats: { dits: ['2 papier(s)'] } }); assert.equal(r.od.length, 1); assert.match(dit(r), /2 papier/);
});

// —— lecture en base ——
const E = entreeDe('FCI', 'achats'), V = LECTEURS['facture-recue'].version, TS = 'b'.repeat(64), nom = nomJeuDocuments('FCI', 'achats'), h = (c) => c.repeat(64), JOUR = new Date('2026-07-01T00:00:00Z');
const papier = (c, champs, lignes = [[1000, '2025-12-31'], [50], [40]], date = '2026-06-10') => [[cleFait({ type: 'facture-recue', sha: h(c), position: 0, version: V }), { montant: 1308, ...(date ? { date } : {}), texte_sha: TS, champs: { etiquette: 'facture', modele: 'honoraires', numero: 'F1', ht: 1090, tva: 218, taux_centiemes: 2000, fournisseur_tva: MOI, mention_tva: 'encaissements', ...champs } }], ...lignes.map(([ht, au], i) => [cleFait({ type: 'facture-recue', sha: h(c), position: i + 1, version: V }), { libelle_imprime: 'x', montant: ht, texte_sha: TS, champs: { etiquette: 'ligne', ...(au ? { au_imprime: au } : {}) } }])];
const D = (c, plus = {}) => ({ doc: cleDoc(h(c), V), texte_sha: TS, nom: 'x', a_prouver: [], ...plus });
const jeu = (docs, plus = {}) => ({ version_code: V, docs, manquants: [], hors_motif: [], ...plus });
const ranger = async (valeur, faitsDocs = []) => { const f = creerFaits(stockageMemoire()), k = cleJeu(nom, 2026, valeur); await f.ajouter([[k, valeur], [cleFin(nom, 2026, JOUR), { jeu: k }], ...faitsDocs]); return f; };
const mien = (no) => !no || no === MOI;

test('jeu des achats : copie écartée, autre fournisseur écarté, champ manquant bloque, modèle inconnu et dossier absent seulement dits', async () => {
  assert.ok(E); const lire = async (v, f) => achatsDuJeu(2026, 'FCI', 'achats', mien, await ranger(v, f));
  const bon = await lire(jeu([D('1'), D('2', { copie: true }), D('3')], { introuvables: ['x'], noms_a_voir: 3, hors_motif: [{ id: 'a', nom: 'a' }, { id: 'b', nom: 'b', autre: true }] }), [...papier('1', {}), ...papier('3', { fournisseur_tva: AUTRE, numero: null })]);
  assert.deepEqual([bon.lu, bon.factures.length, bon.bloque, bon.dits.length], [true, 1, [], 3]); assert.match(bon.dits.join(), /1 dossier.*1 fichier.*3 nom/); assert.equal(bon.factures[0].lignes[0].au, '2025-12-31');
  for (const [quoi, v, f] of /** @type {[string, any, any][]} */ ([['non envoyé', jeu([D('1')], { manquants: [{}] }), papier('1', {})], ['non lu', jeu([D('1')], { non_lus: [{}] }), papier('1', {})], ['nom douteux', jeu([D('1')], { incomplet: ['x'] }), papier('1', {})],
    ['sans n°', jeu([D('1')]), papier('1', { numero: null })], ['sans date', jeu([D('1')]), papier('1', {}, undefined, null)], ['sans TVA', jeu([D('1')]), papier('1', { tva: null })], ['sans ligne', jeu([D('1')]), papier('1', {}, [])], ['fournisseur et n° non lus', jeu([D('1')]), papier('1', { numero: null, fournisseur_tva: null })], ['faits absents', jeu([D('1')]), []]])) assert.equal((await lire(v, f)).bloque.length, 1, quoi);
  const inconnu = await lire(jeu([D('1', { a_prouver: [RAISONS_RECUES.modele] })]), []); assert.deepEqual([inconnu.bloque, inconnu.dits.length], [[], 1]);
  assert.match((await lire(jeu([D('1', { nom: 'Avoir X.pdf', a_prouver: [RAISONS_RECUES.modele] })]), [])).dits.join(), /au nom d'avoir/); assert.equal((await lire(jeu([D('1', { texte_sha: 'c'.repeat(64) })]), papier('1', {}))).bloque.length, 1, 'faits d\'un autre texte');
  const avoir = await lire(jeu([D('1', { signaux: [{ signal: 'avoir de montants opposés' }] })]), papier('1', {})); assert.equal(avoir.factures[0].avoirOppose, true);
  assert.equal((await lire(jeu([], { version_code: 'autre' }), [])).lu, false); assert.equal((await achatsDuJeu(2026, 'FCI', 'achats', mien, creerFaits(stockageMemoire()))).lu, false);
});

const SG = 'a'.repeat(64), VG = 'gl-entite-v4', DOC = cleDoc(SG, VG), JG = { docs: [DOC], version_code: VG }, KG = cleJeu('gl-fci', 2025, JG);
const serveur = async ({ achats = true, l = OUV, panne = false } = {}) => {
  const j = jeu([D('1')]), k = cleJeu(nom, 2026, j), faits = creerFaits(stockageMemoire()), CL = { colonnes: ['id'], compteurs: { lignes: 0 }, lignes: [] }, kc = cleJeu('classement-fci', 2026, CL);
  const vrai = JSON.parse(readFileSync('config/journal-entites.json', 'utf8')).entites.FCI.fnp_tva.nom;
  await faits.ajouter([[kc, CL], [cleFin('classement-fci', 2026, JOUR), { jeu: kc }], [KG, JG], [DOC, { nom: 'x', sources: [], modifie: null, pages: 1, origine: 'texte', version_code: VG, texte_sha: TS }],
    ...GL.map((x, i) => [cleFait({ type: 'gl', sha: SG, position: i, version: VG }), { reference: x.compte, date: '2025-12-31', libelle_imprime: x.libelle.replace('TRUC', vrai), champs: { etiquette: 'ecriture', debit: x.debit, credit: x.credit, piece: 'P1', journal: 'DK' }, texte_sha: TS }]),
    ...(achats ? [[k, j], [cleFin(nom, 2026, JOUR), { jeu: k }], ...papier('1', {})] : [])]);
  const lig = [O('101300', -90000), O('512001', 90000 - l.reduce((s, x) => s + x.debit - x.credit, 0)), ...l].map((x) => ({ compte: x.compte, tiers: x.aux, debit: x.debit, credit: x.credit, date: '2026-01-01' })), total = lig.reduce((s, x) => s + x.debit, 0), lus = [];
  const v = { an: 2026, exercice_clos: 2025, maj: 'x', entite: 'FCI', sources: { gl: KG }, ouverture: { version: VERSION_OUVERTURE_ENTITE, exercice_clos: 2025, date: '2026-01-01', statut: 'repris-egal', raisons: [], dits: [], lignes: lig, total_debit: total, total_credit: total, compteurs: { lignes: lig.length } } };
  const vu = { ...faits, faitsDuDoc: async (t, d) => { lus.push(t); if (panne && t === 'facture-recue') throw new Error('base muette'); return faits.faitsDuDoc(t, d); } };
  const passer = () => rangerJournalEntite(2026, 'FCI', { provisoire: true, faits: vu, base: async () => [], maintenant: JOUR, lireCle: async () => ({ ...v, calcul: empreinteOuverture(v) }) }).catch((x) => ({ ok: false, erreur: x.message })), r = await passer();
  const actif = r.ok ? await faits.jeuActif('journal-provisoire-fci', 2026) : null; const deux = r.ok && (await passer()).ok ? (await faits.jeuActif('journal-provisoire-fci', 2026)).cle : null; return { r, deux, lus, k, cle: actif && actif.cle, j: actif && actif.valeur };
};

test('en base, vrai réglage : 408 sans 486 à l\'ouverture, grand livre lu ; fournisseur d\'une autre empreinte jamais pris ; deux passages, même clé', async () => {
  const a = await serveur(); assert.ok(a.j, a.r.erreur); assert.equal(a.j.sources.achats, a.k); assert.equal(a.j.sources.gl_ouverture, KG); assert.ok(a.lus.includes('gl') && a.lus.includes('facture-recue'));
  assert.ok(!a.j.ecritures.some((x) => String(x.source).startsWith('fnp-tva-'))); assert.ok(a.j.statuts.some((s) => /pas trouvée dans les achats/.test(s.raison))); assert.equal((await serveur()).cle, a.cle); assert.equal(a.deux, a.cle, 'deuxième passage, même base');
  const s = await serveur({ achats: false }); assert.ok(s.j.statuts.some((x) => /pas encore lues/.test(x.raison))); assert.equal('achats' in s.j.sources, false);
  const p = await serveur({ panne: true }); assert.equal(p.r.ok, false); assert.equal(p.j, null);
  const n = await serveur({ l: [] }); assert.ok(!n.lus.includes('gl')); assert.ok(!('gl_ouverture' in n.j.sources) && !('achats' in n.j.sources)); // lot FCI-78-achats-1 : les factures reçues sont lues par le journal des achats (source achats_journal), plus par le chemin fnp-tva
  assert.equal(n.j.sources.achats_journal, n.k);
});

test('en base, réglage à l\'empreinte du fournisseur inventé : écriture rangée', async () => {
  const cfg = (await import('../compta/faits/journal.js')).journalDe('FCI'), vrai = cfg.fnp_tva.fournisseur_tva_sha256;
  try { cfg.fnp_tva.fournisseur_tva_sha256 = [empreinteTva(MOI)]; const a = await serveur(); assert.equal(a.j.ecritures.filter((x) => x.source === 'fnp-tva-F1').length, 1); assert.equal(a.r.equilibre, true); } finally { cfg.fnp_tva.fournisseur_tva_sha256 = vrai; }
});

test('réglages : jamais l\'ancien et le nouveau 408 ensemble ; aucun n° de TVA en clair ; entrée des achats connue', () => {
  for (const [e, c] of Object.entries(JSON.parse(readFileSync('config/journal-entites.json', 'utf8')).entites)) {
    const x = /** @type {any} */ (c); if (!x.fnp_tva) continue;
    assert.ok(!(x.od && x.od.fnp), e); assert.ok(x.fnp_tva.fournisseur_tva_sha256.length && x.fnp_tva.fournisseur_tva_sha256.every((y) => /^[0-9a-f]{64}$/.test(y)), e); assert.equal(entreeDe(e, x.fnp_tva.entree).lecteur, 'facture-recue');
    for (const k of ['compte', 'tva_attente', 'tva_deductible', 'charge', 'fournisseur']) assert.match(x.fnp_tva[k], /^\d{6}$/);
  }
});

test('passage « depuis la base » : achats jamais lus = réserve avant 2026, refus dès le premier exercice qui s\'en sert', async () => {
  for (const [an, neuf] of /** @type {[number, boolean][]} */ ([[2025, true], [2026, false]])) {
    const f = creerFaits(stockageMemoire()), CL = { documents: { x: null }, sources: {} }, J = { sources: {} }, kc = cleJeu('classement-fci', an, CL), kj = cleJeu('journal-fci', an, J);
    await f.ajouter([[kc, CL], [cleFin('classement-fci', an, JOUR), { jeu: kc }], [kj, J], [cleFin('journal-fci', an, JOUR), { jeu: kj }]]);
    const r = await trierAbsents('FCI', an, [{ nom, an, entree: 'achats' }], f, async () => null); assert.deepEqual([r.neufs.length, r.refuses.length], neuf ? [1, 0] : [0, 1], String(an));
  }
});
