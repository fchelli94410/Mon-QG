// Lot d6-gerant-havre-1 (étape 77, d6, 27/12/2026) : lignes des comptes rendus de nature non lue écrites au compte d'attente contre le 467 du
// gérant, à prouver, jamais en charge ni en produit. Un test au moins par cas et par panne de docs/lancements/LOT-d6-gerant-havre-1.json.
// Libellés de forme réelle ; montants (centimes), dates et noms inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { ecrituresGerants, VERSION_JOURNAL_GERANTS, CONFIG_GERANTS } from '../compta/preuves/journal-gerants.js';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { attenteParCause } from '../compta/preuves/sans-justificatif.js';
import { lettrageLmnp } from '../compta/preuves/lettrage-lmnp.js';
import { VERSION_GERANT } from '../compta/faits/gerant.js';
import { AN as AN2, BIENS as BIENS2, GERANT, K as K2, X, annee } from './aide-gerant-solde.js';
import { virementsGerants, partsReliees } from '../compta/preuves/virements-gerants.js';

const req = createRequire(import.meta.url), LMNP = req('../config/journal-entites.json').lmnp, CLASSEMENT = req('../config/classement.json'), AN = 2031;
const A = LMNP.attente, D = 'poulet-le-havre', M = 'baltard-montevrain', K = LMNP.intermediaires[D], KM = LMNP.intermediaires[M], CD = '706200';
const BIENS = [{ id: 'lehavre', nom: 'Le Havre', type: 'bien' }, { id: 'montevrain', nom: 'Montévrain', type: 'bien' }];
const LUE = 'nature à lire sur la facture', TRAVAUX = 'travaux : charge ou immobilisation, part courante possible', DOUBLE = 'charge du même montant en banque ou en fin d\'année : double compte non exclu';
const PARTIEL = 'détail d\'un total écrit en partie, nature non lue : dépôt de garantie, indemnité ou frais refacturés possibles';
const VIR = 'compte rendu du gérant, virement à rapprocher de la banque', INCONNU = 'document de la ligne inconnu : pièce à retrouver', FAMILLE = 'lignes au compte d\'attente : nature à lire sur la pièce';
let n = 0;
const L = (classe, sens, montant, libelle, x = {}) => ({ fait: `f${n += 1}`, bien: 'le-havre', classe, sens, montant, libelle, date: null, controlee: sens === 'credit' || sens === 'debit', ...x });
const loyer = (m, lib = 'Loyer') => L('recette', 'detail', m, lib), total = (m) => L('recette', m < 0 ? 'debit' : 'credit', Math.abs(m), 'Total période');
const dep = (m, lib, x) => L('depense', 'debit', m, lib, x), rec = (m, lib, x) => L('depense', 'credit', m, lib, x);
const sg = (l) => (l.sens === 'credit' ? l.montant : -l.montant);
/** douze mois enchaînés, soldes imprimés calculés ; debut = solde du 1er janvier */
function an12(mois = {}, debut = 0) {
  let solde = debut; const lignes = [];
  for (let k = 1; k <= 12; k++) {
    const p = `${AN}-${String(k).padStart(2, '0')}`, ls = [...(mois[k] || [])], d = solde;
    solde += ls.filter((l) => l.sens === 'credit' || l.sens === 'debit').reduce((s, l) => s + sg(l), 0);
    const s = (classe, x, lib) => L(classe, x < 0 ? 'debit' : 'credit', Math.abs(x), lib);
    lignes.push(...[...ls, s('report', d, 'Solde précédent'), s('solde', solde, 'Solde')].map((l) => ({ ...l, periode: l.periode || p })));
  }
  return { version_code: VERSION_GERANT, lignes, a_prouver: [], hors_section: 0, sans_sens: 0, hors_colonne: 0 };
}
const E = (jeu, x = {}) => ({ an: AN, comptes: LMNP.intermediaires, biensConnus: BIENS, biensQuotePart: [], jeux: { [D]: { cle: 'jD', valeur: jeu }, [M]: null }, od: [], classement: [], banque: [], lignesAvecPiece: [], ouvertures: [], ...x });
const R = (mois, x = {}, debut = 0) => ecrituresGerants(E(an12(mois, debut), { attente: A, ...x }));
const F = (r, id = D) => r.familles.find((f) => f.famille === id);
const jambes = (r) => r.od.map((o) => o.lignes.map((l) => [l.compte, l.debit, l.credit]));
const codes = (l) => l.causes.map((c) => c.code).sort();
/** aucune ligne perdue (nombre et centimes), débit = crédit, aucune source deux fois */
function complet(r, id = D) {
  assert.equal(r.erreur, undefined); const f = F(r, id);
  assert.equal(f.lignes, f.ecrites + f.partagees + f.compensees + f.deja_au_467 + f.ecartees + f.en_attente);
  assert.equal(f.net, f.net_ecrit + f.net_deja + f.net_ecarte + f.net_attente);
  for (const o of r.od) { assert.equal(o.lignes.reduce((s, l) => s + l.debit - l.credit, 0), 0); assert.equal(o.statut, 'a-prouver'); }
  assert.equal(new Set(r.od.map((o) => o.source)).size, r.od.length, 'aucune source deux fois');
  return f;
}
const enAttente = (r) => r.od.filter((o) => o.attente_gerant);

test('dépense « nature à lire sur la facture » : 467 au crédit, attente au débit, à prouver, causes, liste « attente », compteurs', () => {
  const r = R({ 7: [dep(117700, 'ZORGLUB SARL')] }), f = complet(r), [o] = r.od; // inventé
  assert.deepEqual(jambes(r), [[[K, 0, 117700], [A, 117700, 0]]]); assert.equal(o.attente_gerant, D); assert.equal(o.source, `gerant|${AN}|${r.attente[0].source}`);
  assert.equal(o.journal, LMNP.journal_intermediaires.code); assert.equal(o.date, `${AN}-07-31`); assert.match(o.lib, /en attente de la pièce/);
  for (const l of o.lignes) { assert.equal(l.statut, 'a-prouver'); assert.deepEqual(l.raison.split(' ; '), [LUE, VIR, INCONNU]); assert.deepEqual(codes(l), ['controle-non-fait', 'nature-non-lue', 'paiement-non-trouve']); assert.doesNotMatch(l.raison, /compte d'attente/); }
  assert.deepEqual([f.en_attente, f.net_attente, f.ecartees, f.net_ecarte, f.net_ecrit], [1, -117700, 0, 0, 0]); assert.deepEqual(r.ecartees, []);
  assert.deepEqual(r.attente.map((x) => [x.periode, x.montant, x.raison]), [[`${AN}-07`, -117700, LUE]]);
  assert.equal(f.etat, 'incomplete'); assert.ok(f.raisons.includes(FAMILLE)); assert.ok(!f.raisons.includes('lignes écartées : voir la liste')); assert.ok(!f.causes.includes('lignes du compte rendu listées, non écrites'));
});

test('travaux, TVA sans honoraires, double compte de la branche nature, taxe différente, recette de nature non lue : au compte d\'attente', () => {
  const t = R({ 10: [dep(72500, 'ZORGLUB - travaux salle de bain')] }); complet(t); assert.deepEqual(codes(t.od[0].lignes[0]), ['charge-ou-immobilisation', 'controle-non-fait', 'paiement-non-trouve']); assert.match(t.od[0].lignes[1].raison, /^travaux/); // inventé
  assert.equal(R({ 3: [dep(929, 'T.V.A 20.00 % sur 46.46')] }).od[0].lignes[1].debit, 929); // inventé
  const d = R({ 3: [dep(2130, 'Assurance loyers impayés')] }, { od: [{ lignes: [{ compte: '616120', debit: 2130, credit: 0 }] }] }); complet(d); assert.deepEqual(jambes(d), [[[K, 0, 2130], [A, 2130, 0]]]); assert.match(d.od[0].lignes[0].raison, /double compte non exclu/); // inventé
  const x = R({ 11: [dep(10000, 'Taxe foncière 2031'), rec(9000, 'Taxe foncière 2031 réglée par vos soins')] }); complet(x); assert.equal(enAttente(x).length, 2); // inventé
  const y = R({ 2: [L('recette', 'credit', 5000, 'Divers')] }); complet(y); assert.deepEqual(jambes(y), [[[K, 5000, 0], [A, 0, 5000]]]); // inventé
});

test('détail laissé d\'un total partagé : sa propre source, sens recette ; montant nul : seulement listé', () => {
  const det = loyer(3300, 'Nettoyage'), r = R({ 9: [loyer(60000), det, total(63300)] }), f = complet(r); // inventé
  assert.deepEqual(jambes(r).sort(), [[[K, 3300, 0], [A, 0, 3300]], [[K, 60000, 0], [CD, 0, 60000]]]); assert.equal(enAttente(r)[0].source, `gerant|${AN}|${det.fait}`);
  assert.deepEqual([f.partagees, f.en_attente, f.net_attente, f.net_ecarte], [1, 0, 3300, 0]); assert.equal(r.attente[0].raison, PARTIEL);
  const z = R({ 9: [loyer(60000), loyer(0, 'Nettoyage'), total(60000)] }), g = complet(z); assert.equal(enAttente(z).length, 0); assert.equal(z.ecartees.length, 1); assert.equal(g.net_attente, 0);
});

test('lignes non contrôlées, en double, nulles, illisibles, hors exercice, acompte sans banque, ligne de compte inconnue : seulement listées', () => {
  const a = () => dep(4000, 'ZORGLUB SARL');
  for (const x of [{ controlee: false }, { montant: 0 }, { montant: null }, { classe: 'autre' }, { sens: 'x' }, { fait: null }, { periode: '2030-12' }, { periode: 'x' }]) { const j = an12(); j.lignes.push({ ...a(), periode: `${AN}-03`, ...x }); const r = ecrituresGerants(E(j, { attente: A })); complet(r); assert.deepEqual(r.od, [], JSON.stringify(x)); assert.equal(F(r).ecartees, 1); assert.deepEqual(r.attente, []); }
  const j = an12(), l = { ...a(), periode: `${AN}-03` }; j.lignes.push(l, { ...l }); assert.deepEqual(ecrituresGerants(E(j, { attente: A })).od, []);
  const ac = R({ 11: [rec(31000, '09/11/2031 de ZORGLUB acompte', { date: `${AN}-11-09` })] }); complet(ac); assert.deepEqual(ac.od, []); assert.match(ac.ecartees[0].raison, /acompte du propriétaire/); // inventé
  const c = an12({ 3: [dep(2130, 'Assurance loyers impayés')] }); c.lignes.splice(3, 0, { ...L('compte', 'debit', 900, 'Frais bizarres'), periode: `${AN}-01` }); const rc = ecrituresGerants(E(c, { attente: A }));
  assert.equal(enAttente(rc).length, 0); assert.match(rc.ecartees.map((x) => x.raison).join(), /libellé inconnu/); assert.equal(F(rc).attendu, null); // inventé
});

test('lien de facture avec la raison « double compte » : seulement listé, jamais en attente', () => {
  const piece = { cle: 'p1#1', domaine: 'lmnp', type: 'facture', theme: 'travaux', montant: 7300, montant_verifie: true, devise: 'EUR', date: `${AN}-07-20`, bien: 'lehavre', bien_du_dossier: 'lehavre', remarque: 'zorglub' };
  const lien = { ligne: null, piece: 'p1#1', regle: 'gerant-1:ligne', raison: null, gerant: { source: D, faits: ['r1'] } }, b = { statut: 'classee', id: 'BA|r|1#0', montant: -7300, date: `${AN}-07-25`, type: 'charge', regle: null, pcg: null, bien: null };
  const r = R({ 7: [dep(7300, 'Zorglub - Réparation convecteur chambre', { fait: 'r1' })] }, { liens: { gerants: { [D]: 'jD' }, liens: [lien] }, pieces: [piece], acquisitions: { an: AN, acquisitions: [], controle: [], raisons: [], gerants_sans_jeu: [] }, classement: [b] }); // inventé
  complet(r); assert.deepEqual(r.od, []); assert.deepEqual(r.ecartees.map((x) => x.raison), [DOUBLE]); assert.deepEqual(r.attente, []);
});

test('sans compte d\'attente, ou compte d\'attente illisible, égal au 467 ou différent du réglage : comportement d\'avant, raison dite', () => {
  const m = { 7: [dep(117700, 'ZORGLUB SARL')], 9: [loyer(60000), loyer(3300, 'Nettoyage'), total(63300)] }, jeu = an12(m); // inventé
  const avant = ecrituresGerants(E(jeu)), f0 = F(avant); assert.equal(enAttente(avant).length, 0); assert.equal(avant.ecartees.length, 2); assert.deepEqual([f0.en_attente, f0.net_attente], [0, 0]); assert.deepEqual(avant.attente, []);
  for (const a of ['', 'abc', K, '512000', 471000, null]) { const r = ecrituresGerants(E(jeu, { attente: a })); assert.deepEqual(r.od, avant.od, String(a)); assert.deepEqual(r.ecartees, avant.ecartees); if (a !== null) assert.ok(F(r).raisons.some((x) => /compte d'attente différent du réglage/.test(x)), String(a)); }
});

test('solde attendu : formule gardée, la balance du 467 l\'égale ; ouverture absente des à-nouveaux dite à part', () => {
  const r = R({ 7: [dep(117700, 'ZORGLUB SARL')], 9: [loyer(60000), total(60000)] }, { ouvertures: [] }, 10500), f = complet(r); // inventé
  const solde = r.od.flatMap((o) => o.lignes).filter((l) => l.compte === K).reduce((t, l) => t + l.debit - l.credit, 0);
  assert.equal(f.attendu, solde); assert.equal(f.soldes.fin - f.soldes.debut, solde, 'papier égal, sauf l\'ouverture'); assert.ok(f.causes.includes('ouverture à reprendre des à-nouveaux'));
});

/** journal LMNP de ces écritures */
const J = (od, x = {}) => journalLmnp({ an: AN, banque: [], classement: [], cfgClassement: CLASSEMENT, cfg: LMNP, od: [], odPlateformes: od, ouvertures: [], biensConnus: BIENS, pieces: [], ...x });
const resultat = (j) => Object.entries(j.balance).filter(([c]) => /^[67]/.test(c)).map(([c, b]) => [c, b.solde]);

test('journal : écriture d\'attente gardée, 467 et attente mouvementés, charges et produits identiques à ceux d\'avant le lot', () => {
  const m = { 7: [dep(117700, 'ZORGLUB SARL')], 9: [loyer(60000), loyer(3300, 'Nettoyage'), total(63300)] }, jeu = an12(m); // inventé
  const avec = ecrituresGerants(E(jeu, { attente: A })), sans = ecrituresGerants(E(jeu)), j = J(avec.od), j0 = J(sans.od);
  assert.equal(j.erreur, undefined); assert.deepEqual(j.listes.refusees, []); assert.equal(j.controles.equilibre, true);
  assert.equal(j.balance[K].solde, 63300 - 117700); assert.equal(j.balance[A].solde, 117700 - 3300); assert.deepEqual(resultat(j), resultat(j0)); // inventé
  const a = attenteParCause({ ecritures: j.ecritures, balance: j.balance, compte: A, examinees: [] }); assert.ok(a); assert.deepEqual([a.autre.nombre, a.autre.total, a.annulee.nombre], [1, 117700, 0]); // inventé
  const l = lettrageLmnp({ an: AN, comptes: LMNP.intermediaires, attente: A, journal: j }); assert.equal(l.erreur, undefined); const c = l.comptes.find((x) => x.compte === A); assert.ok(!c || c.groupes.length === 0);
  assert.ok(j.raisons.some((x) => x.code === 'attente-non-soldee'), 'la validation attend');
});

test('journal : écriture d\'attente d\'une autre forme refusée comme avant', () => {
  const [o] = R({ 7: [dep(117700, 'ZORGLUB SARL')] }).od, l = o.lignes; // inventé
  const formes = [{ ...o, attente_gerant: undefined }, { ...o, attente_gerant: M }, { ...o, attente_gerant: 'zorglub' }, { ...o, journal: 'OD' }, { ...o, source: `gerant|${AN - 1}|x` }, { ...o, source: `plateforme|${AN}|x` },
    { ...o, lignes: [l[0], l[1], { ...l[1], debit: 0, credit: 0 }] }, { ...o, lignes: [{ ...l[0], compte: '467050' }, l[1]] }, { ...o, lignes: [l[0], { ...l[1], compte: '471900' }] },
    { ...o, lignes: [{ ...l[0], raison: '' }, l[1]] }, { ...o, lignes: [l[0], { ...l[1], statut: 'reliee' }] }, { ...o, lignes: [{ ...l[0], credit: 0, debit: 0 }, { ...l[1], debit: 0 }] }];
  for (const x of formes) { const j = J([x]); assert.equal(j.erreur, undefined); assert.equal(j.listes.refusees.length, 1, JSON.stringify(x).slice(0, 200)); }
});

test('« deja » : une écriture marquée attente, gardée ou refusée, n\'arrête jamais une dépense ; sans marque, oui (comportement d\'avant)', () => {
  const CFG = { ...LMNP, comptes: { A: '512910' }, journaux: { A: { code: 'BA', lib: 'Banque A' } } };
  const li = { compte: 'A', releve: 'r1', rang: 1, date: `${AN}-03-10`, montant: -3490, libelle: 'ZORGLUB 1' }, u = { id: 'A|r1|1#0', compte: 'A', date: li.date, date_achat: null, montant: -3490, regle: 'piece', type: 'piece', pcg: null, bien: null, statut: 'piece-attendue', raison: 'pièce attendue : aucune', journal_ok: true, pieces: [] };
  const CFGC = { prets: [], quotesParts: {}, regles: [{ id: 'piece', sens: 'debit', categorie: { type: 'piece' } }] };
  const verdicts = { ok: true, sha: 'x', parLigne: new Map([[u.id, [{ ligne: u.id, verdict: 'a-prouver', raison: 'aucune pièce', pieces: [] }]]]) };
  const [o] = R({ 3: [dep(3490, 'ZORGLUB SARL')] }).od; // inventé
  const examen = (od) => journalLmnp({ an: AN, banque: [li], classement: [u], cfgClassement: CFGC, cfg: CFG, ouvertures: [{ compte: '213000', debit: 5000, credit: 0 }, { compte: '108000', debit: 0, credit: 5000 }], od: [], odPlateformes: od, biensQuotePart: [], biensConnus: BIENS, pieces: [], verdicts, decisions: null, libelles: { [u.id]: 'lib' } }).sans_justificatif.examinees.find((y) => y.ligne === u.id).refus_compter;
  assert.equal(examen([{ ...o, attente_gerant: undefined }]), 'deja-en-charge-possible', 'sans marque : arrêtée comme avant');
  assert.equal(examen([]), null); assert.equal(examen([o]), null); assert.equal(examen([{ ...o, source: `gerant|${AN - 1}|x` }]), null, 'marquée et refusée : hors deja');
});

test('gérant sans récapitulatif aux mois soldés : la ligne d\'attente reste à prouver, honoraires reliés inchangés, aucun montant changé ailleurs', () => {
  const b = annee(), g = (x) => ecrituresGerants({ an: AN2, comptes: LMNP.intermediaires, exploitant: X, biensConnus: BIENS2, biensQuotePart: [], jeux: { [GERANT]: { cle: 'jH', valeur: b.jeu } }, od: [], classement: b.classement, banque: b.banque, lignesAvecPiece: [], ouvertures: [], textes: {}, ...x });
  const jl = (od, lettres = []) => journalLmnp({ an: AN2, banque: b.banque, classement: b.classement, cfgClassement: CLASSEMENT, cfg: LMNP, od: [], ouvertures: [], biensConnus: BIENS2, biensQuotePart: [], pieces: [], odPlateformes: od, lettres });
  const calc = (x) => { const r = g(x), j0 = jl(r.od), v = virementsGerants(r.familles, j0); return { r, j: jl(partsReliees(r.od, v), v.map((y) => y.source)) }; };
  const avec = calc({ attente: A }), sans = calc({}), att = avec.j.ecritures.filter((e) => e.lignes.some((l) => l.compte === A));
  assert.equal(att.length, 1); assert.ok(att[0].lignes.every((l) => l.statut === 'a-prouver' && l.raison));
  const hors = (j) => j.ecritures.filter((e) => !e.lignes.some((l) => l.compte === A)).map((e) => [e.source, e.lignes.map((l) => [l.compte, l.debit, l.credit, l.statut])]);
  assert.deepEqual(hors(avec.j), hors(sans.j)); assert.deepEqual(resultat(avec.j), resultat(sans.j)); assert.equal(K2, K);
});

test('gérant à récapitulatif : même écriture d\'attente, jamais reliée', () => {
  const jeu = an12({ 3: [dep(4000, 'ZORGLUB SARL')] }); for (const l of jeu.lignes) l.bien = 'montevrain'; // inventé
  const r = ecrituresGerants({ ...E(null), jeux: { [D]: null, [M]: { cle: 'jM', valeur: jeu } }, attente: A }), o = enAttente(r);
  assert.equal(o.length, 1); assert.deepEqual(o[0].lignes.map((l) => [l.compte, l.debit, l.credit, l.statut]), [[KM, 0, 4000, 'a-prouver'], [A, 4000, 0, 'a-prouver']]); assert.equal(o[0].attente_gerant, M); // inventé
});

test('versions et empreinte de la configuration', () => {
  assert.notEqual(VERSION_JOURNAL_GERANTS, 'journal-gerants-10'); assert.ok(CONFIG_GERANTS.includes(A)); assert.deepEqual(CONFIG_GERANTS.slice(-2), [LMNP.journal_intermediaires.code, LMNP.journal_intermediaires.lib]);
});
