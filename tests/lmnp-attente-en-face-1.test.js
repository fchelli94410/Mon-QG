// Lot lmnp-attente-en-face-1 (77 g7, 24/12/2026) : paires « Opération annulée » du compte d'attente lettrées ensemble ; journal-validable
// laisse passer une ligne d'attente seulement si elle est dans un groupe lettré de deux lignes à somme nulle, location meublée seulement.
// Écrit avant le code : un essai au moins par cas réel et par panne de docs/lancements/LOT-lmnp-attente-en-face-1.json.
// Montants (centimes), dates, comptes, libellés et identifiants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { journalLmnp, VERSION_JOURNAL_LMNP } from '../compta/preuves/journal-lmnp.js';
import { lettrageLmnp, VERSION_LETTRAGE } from '../compta/preuves/lettrage-lmnp.js';
import { virementsLettres } from '../compta/preuves/lettrage-statut.js';
import { REGLAGES, jugerJournal } from '../compta/preuves/journal-validable.js';
import { attenduDe } from '../compta/preuves/forme-journaux.js';
import { JEUX_PLATEFORMES, restesIntermediaires } from '../compta/preuves/journal-plateformes.js';
import { VERSION_BRANCHEMENT } from '../api/_compta_journal_lmnp.js';
import { copie, juste } from './monde-journaux-justes.js';

const JE = createRequire(import.meta.url)('../config/journal-entites.json');
const AN = 2031; // inventé
const CFGC = { prets: [], quotesParts: {}, regles: [{ id: 'piece', categorie: { type: 'piece' } }, { id: 'charge', sens: 'debit', categorie: { type: 'lmnp', compte: '614000', bien: 'b1' } }] }; // inventé
const CFG = { comptes: { A: '512010', B: '512020' }, journaux: { A: { code: 'BA', lib: 'Banque A' }, B: { code: 'BB', lib: 'Banque B' } }, contreparties: {}, attente: '471000', virement_interne: '580000', // inventé
  ouverture: { code: 'AN', lib: 'À-nouveaux' }, exploitant: '108000', carte: '467900', passage: { code: 'PS', lib: 'Passage' }, journal_carte: { code: 'CB', lib: 'Carte' }, intermediaires: { g1: '467010' }, delai_virement_jours: 5, // inventé
  comptes_pieces: JE.lmnp.comptes_pieces, journal_prets: { code: 'EP', lib: 'Prêts' }, interets: '661900', assurance_pret: '616900' }; // inventé
const AN_VIDE = [{ compte: '213000', debit: 5000, credit: 0 }, { compte: '108000', debit: 0, credit: 5000 }]; // inventé
const L = (rang, montant, o = {}) => ({ compte: 'A', releve: 'r1', rang, date: `${AN}-03-10`, montant, libelle: `BANQUE ${rang}`, ...o }); // inventé
const cle = (l) => `${l.compte}|${l.releve}|${l.rang}`;
const id = (l, part = 0) => `${cle(l)}#${part}`;
const C = (l, regle, o = {}, part = 0) => ({ id: id(l, part), compte: l.compte, date: l.date, date_achat: null, montant: l.montant, regle, type: regle === 'piece' ? 'piece' : 'lmnp', pcg: regle === 'piece' ? null : '614000', bien: null, statut: regle === 'piece' ? 'piece-attendue' : 'classee', raison: null, journal_ok: true, ...o }); // inventé
const ann = (l, o = {}, part = 0) => C(l, 'piece', { statut: 'annulee', ...o }, part);
const V = (...vs) => ({ ok: true, sha: 'x', parLigne: new Map(vs.map((v) => [v.ligne, [v]])) });
const croise = (a, b, pa = 0, pb = 0) => [{ ligne: id(a, pa), verdict: 'annule', contrepartie: id(b, pb) }, { ligne: id(b, pb), verdict: 'annule', contrepartie: id(a, pa) }];
const J = (banque, classement, o = {}) => journalLmnp({ an: AN, banque, classement, cfgClassement: CFGC, cfg: CFG, ouvertures: AN_VIDE, biensQuotePart: [], ...o });
const lettrer = (j, o = {}) => lettrageLmnp({ an: AN, journal: j, comptes: CFG.intermediaires, attente: CFG.attente, annulations: j.annulations, jeux: {}, airbnbPrincipal: null, airbnbAutres: null, paypal: null, classement: [], banque: [], ...o });
const du471 = (r) => r.comptes.find((c) => c.compte === CFG.attente);
const raisons471 = (r) => (du471(r).sans_lettre || { raisons: [] }).raisons.map((x) => x.raison);

// ——— 1. journal-lmnp.js : liste des paires, à côté du journal ———

test('cas 1 : paire réciproque, même compte, montants opposés : une annulation, sources sans « #0 », lignes au 471 reliées', () => {
  const a = L(1, -100), b = L(2, 100, { date: `${AN}-03-12` }), j = J([a, b], [ann(a), ann(b)], { verdicts: V(...croise(a, b)) }); // inventé
  assert.equal(j.erreur, undefined);
  assert.deepEqual(j.annulations, [{ sources: [cle(a), cle(b)] }]);
  for (const l of [a, b]) { const e = j.ecritures.find((x) => x.source === cle(l)); assert.deepEqual([e.lignes[1].compte, e.lignes[1].statut], ['471000', 'reliee']); }
  assert.ok(j.raisons.every((r) => r.code !== 'attente-non-soldee'), 'paire nulle : attente soldée');
});

test('cas 4 : verdict non réciproque, autre compte bancaire : aucune annulation', () => {
  const a = L(1, -100), b = L(2, 100); // inventé
  assert.deepEqual(J([a, b], [ann(a), ann(b)], { verdicts: V(croise(a, b)[0], { ligne: id(b), verdict: 'a-prouver' }) }).annulations, []);
  const c = L(3, 100, { compte: 'B' }); // inventé
  const j = J([a, c], [ann(a), ann(c)], { verdicts: V(...croise(a, c)) });
  assert.deepEqual(j.annulations, [], 'deux comptes bancaires : jamais une paire');
});

test('cas 5 : trois lignes au même montant : seule la paire réciproque compte ; la troisième reste seule', () => {
  const a = L(1, -100), b = L(2, 100), c = L(3, 100); // inventé
  const j = J([a, b, c], [ann(a), ann(b), ann(c)], { verdicts: V(...croise(a, b), { ligne: id(c), verdict: 'annule', contrepartie: id(a) }) });
  assert.deepEqual(j.annulations, [{ sources: [cle(a), cle(b)] }]);
  assert.equal(j.ecritures.find((x) => x.source === cle(c)).lignes[1].statut, 'a-prouver');
});

test('cas 6 : annulation à cheval sur l\'exercice précédent : au 108, hors de la liste', () => {
  const a = L(1, -30, { date: `${AN}-01-05` }), p = (m, n, d) => ann(a, { montant: m, date_achat: d }, n); // inventé
  const j = J([a], [p(-50, 1, `${AN - 1}-12-28`), p(50, 2, `${AN}-01-02`), C(a, 'charge', { montant: -30, date_achat: `${AN}-01-02` }, 3)], { verdicts: V(...croise(a, a, 1, 2)) }); // inventé
  assert.deepEqual(j.annulations, []); assert.equal(j.balance['471000'], undefined);
});

test('cas 8 : parts de carte au compte d\'attente, ligne en double au relevé : jamais dans une paire', () => {
  const a = L(1, 0), p = (m, n) => ann(a, { montant: m, date_achat: `${AN}-03-01` }, n); // inventé
  const k = J([a], [p(-50, 1), p(50, 2)], { verdicts: V(...croise(a, a, 1, 2)) }); // inventé
  assert.equal(k.balance['471000'].solde, 0); assert.deepEqual(k.annulations, [], 'parts « #n » : jamais une paire');
  const b = L(2, -100), c = L(3, 100), d = J([b, { ...b }, c], [ann(b), ann(c)], { verdicts: V(...croise(b, c)) }); // inventé
  assert.deepEqual(d.listes.doubles, [cle(b)]); assert.deepEqual(d.annulations, [], 'ligne en double : jamais une paire');
});

test('cas 2 et 3 : lignes à justifier, pièce reliée sans compte, à prouver : jamais dans la liste', () => {
  const a = L(1, -100), b = L(2, -200), j = J([a, b], [C(a, 'piece'), C(b, 'piece', { statut: 'a-prouver', raison: 'à prouver selon le juge' })]); // inventé
  assert.deepEqual(j.annulations, []); assert.equal(j.balance['471000'].solde, 300); // inventé
});

test('panne : verdicts illisibles (ok faux) ou absents : aucune annulation', () => {
  const a = L(1, -100), b = L(2, 100); // inventé
  assert.deepEqual(J([a, b], [ann(a), ann(b)], { verdicts: { ok: false, raison: 'verdicts périmés', sha: null } }).annulations, []);
  assert.deepEqual(J([a, b], [ann(a), ann(b)]).annulations, []);
});

test('panne : base partielle (l\'autre ligne manque) : aucune annulation, la ligne reste à prouver', () => {
  const a = L(1, -100), b = L(2, 100), j = J([a], [ann(a)], { verdicts: V(...croise(a, b)) }); // inventé
  assert.deepEqual(j.annulations, []); assert.equal(j.ecritures.find((x) => x.source === cle(a)).lignes[1].statut, 'a-prouver');
});

test('export FEC : aucune lettre posée sur les lignes du journal (jamais une EcritureLet sans DateLet)', () => {
  const a = L(1, -100), b = L(2, 100), j = J([a, b], [ann(a), ann(b)], { verdicts: V(...croise(a, b)) }); // inventé
  assert.ok(j.ecritures.every((e) => e.lignes.every((y) => !y.lettrage && !Object.hasOwn(y, 'en_face'))));
});

// ——— 2. lettrage-lmnp.js : famille « annulations » du compte d'attente ———

test('cas 1 : la paire est lettrée (une lettre, deux sources, date de la 1re ligne) ; aucun virement de plateforme n\'en devient relié', () => {
  const a = L(1, -100, { date: `${AN}-03-14` }), b = L(2, 100, { date: `${AN}-03-16` }), j = J([a, b], [ann(a), ann(b)], { verdicts: V(...croise(a, b)) }), r = lettrer(j); // inventé
  assert.equal(r.version, VERSION_LETTRAGE); assert.equal(r.erreur, undefined);
  assert.deepEqual(du471(r).familles, ['annulations']);
  assert.deepEqual(du471(r).groupes, [{ lettre: 'AA', date_versement: `${AN}-03-14`, sources: [cle(a), cle(b)] }]);
  assert.deepEqual([du471(r).sans_lettre.lignes, du471(r).sans_lettre.montant], [0, 0]);
  assert.deepEqual(virementsLettres(r, j), []);
});

test('ordre des lettres : date de la 1re ligne de la paire, puis sources triées', () => {
  const a = L(1, -100, { date: `${AN}-06-01` }), b = L(2, 100, { date: `${AN}-06-03` }), c = L(3, -70, { date: `${AN}-02-01` }), d = L(4, 70, { date: `${AN}-02-02` }); // inventé
  const j = J([a, b, c, d], [ann(a), ann(b), ann(c), ann(d)], { verdicts: V(...croise(a, b), ...croise(c, d)) });
  assert.deepEqual(du471(lettrer(j)).groupes.map((g) => [g.lettre, g.sources]), [['AA', [cle(c), cle(d)]], ['AB', [cle(a), cle(b)]]]);
});

test('cas 2, 3 et 4 : ligne sans lettre = raison de sa ligne au journal, jamais « aucun versement imprimé en face »', () => {
  const a = L(1, -100), b = L(2, 100), c = L(3, -40), d = L(4, -50); // inventé
  const j = J([a, b, c, d], [ann(a), ann(b), C(c, 'piece'), C(d, 'piece', { statut: 'a-prouver', raison: 'à prouver selon le juge' })], { verdicts: V(croise(a, b)[0], { ligne: id(b), verdict: 'a-prouver' }) });
  const r = lettrer(j), dites = raisons471(r);
  assert.deepEqual(du471(r).groupes, []);
  assert.deepEqual(dites, [...new Set(j.ecritures.flatMap((e) => e.lignes.filter((y) => y.compte === '471000').map((y) => y.raison)))].sort());
  assert.ok(!dites.includes('aucun versement imprimé en face'));
  assert.equal(du471(r).sans_lettre.lignes, 4);
});

test('cas 5 : même source deux fois au compte d\'attente : pas de lettre', () => {
  const a = L(1, -100), b = L(2, 100), j = J([a, b], [ann(a), ann(b)], { verdicts: V(...croise(a, b)) });
  const e = j.ecritures.find((x) => x.source === cle(a)), y = { ...e, num: 'X', lignes: e.lignes.map((l) => ({ ...l })) }, j2 = { ...j, ecritures: [...j.ecritures, y], balance: { ...j.balance, 471000: { ...j.balance['471000'], solde: j.balance['471000'].solde + 100 } } }; // inventé
  const r = lettrer(j2); assert.deepEqual(du471(r).groupes, []); assert.match(raisons471(r).join(' | '), /deux fois|double/);
});

test('cas 7 : une ligne de la paire envoyée ailleurs : aucune lettre, la ligne restante garde une raison', () => {
  const a = L(1, -100), b = L(2, 100), j = J([a, b], [ann(a), ann(b)], { verdicts: V(...croise(a, b)) });
  const ecritures = j.ecritures.map((x) => (x.source === cle(b) ? { ...x, lignes: x.lignes.map((y) => (y.compte === '471000' ? { ...y, compte: '108000' } : y)) } : x)); // inventé
  const r = lettrer({ ...j, ecritures, balance: { ...j.balance, 471000: { ...j.balance['471000'], solde: 100 } } }); // inventé
  assert.deepEqual(du471(r).groupes, []); assert.equal(du471(r).sans_lettre.lignes, 1); assert.ok(raisons471(r)[0].length > 5); assert.ok(!raisons471(r).includes('aucun versement imprimé en face'));
});

test('somme non nulle ou paire de trois sources : pas de lettre', () => {
  const a = L(1, -100), b = L(2, 100), c = L(3, -5), j = J([a, b, c], [ann(a), ann(b), C(c, 'piece')], { verdicts: V(...croise(a, b)) }); // inventé
  assert.deepEqual(du471(lettrer(j, { annulations: [{ sources: [cle(a), cle(c)] }] })).groupes, []);
  assert.deepEqual(du471(lettrer(j, { annulations: [{ sources: [cle(a), cle(b), cle(c)] }] })).groupes, []);
  assert.deepEqual(du471(lettrer(j, { annulations: [{ sources: [cle(a), cle(b)] }, { sources: [cle(a), cle(b)] }] })).groupes, [], 'ligne prise par deux groupes');
});

test('panne : compte d\'attente absent du réglage : aucune famille, aucun groupe ; liste absente : raison dite', () => {
  const a = L(1, -100), b = L(2, 100), j = J([a, b], [ann(a), ann(b)], { verdicts: V(...croise(a, b)) });
  for (const attente of [undefined, null, '', 471]) assert.equal(du471(lettrer(j, { attente })), undefined, String(attente));
  const r = lettrer(j, { annulations: undefined }); assert.deepEqual(du471(r).groupes, []); assert.deepEqual(du471(r).raisons, [{ famille: 'annulations', raison: 'paires annulées non fournies' }]);
});

test('comptes des intermédiaires inchangés quand le compte d\'attente s\'ajoute', () => {
  const a = L(1, -100), b = L(2, 100), j = J([a, b], [ann(a), ann(b)], { verdicts: V(...croise(a, b)) });
  const sans = lettrageLmnp({ an: AN, journal: j, comptes: CFG.intermediaires, jeux: {}, airbnbPrincipal: null, airbnbAutres: null, paypal: null, classement: [], banque: [] });
  assert.deepEqual(sans.comptes, [], 'sans compte d\'attente passé : rien de plus qu\'avant');
});

// ——— 3. journal-validable.js : exception limitée à la location meublée ———

const CALCUL = 'c'.repeat(64), APRES = `${AN + 1}-01-01`, FIN = `${AN}-12-31`;
const PF = copie(REGLAGES); PF.journaux.lmnp.intermediaires = Object.fromEntries(Object.entries(PF.journaux.lmnp.intermediaires).filter(([f]) => JEUX_PLATEFORMES.includes(f)));
const RUBRIQUES = ['dotations', 'interets-courus', 'sejours-a-recevoir', 'charges-d-avance', 'dettes-fournisseurs', 'sorties', 'produits-constates-avance', 'versements-en-transit', 'part-privee']; // lot b9-transit-avance-1 (2), lot a7-part-privee-1
const ligne = (compte, debit = 0, credit = 0, statut = 'reliee') => ({ compte, aux: null, debit, credit, statut, raison: null });
const ecriture = (source, lignes, date = `${AN}-05-04`) => ({ source, date, origine: 'banque', lignes }); // inventé
const vide = () => ({ debit: 0, credit: 0, solde: 0, statut: 'prouve', a_prouver: 0 });
const soldes = (cfg) => Object.entries(cfg.comptes).map(([compte, num]) => ({ compte, num, date: FIN, attendu: 5, journal: 5, egal: true })); // inventé
function meuble(R = PF) {
  const v = juste('lmnp', { ...attenduDe('LMNP', AN, R.journaux), calcul: CALCUL }), cfg = R.journaux.lmnp;
  v.calcul = CALCUL;
  v.journal.ecritures = [ecriture('A|r|0', [ligne('512010', 700), ligne('706000', 0, 700)])]; // inventé
  v.journal.prets = R.prets.filter((p) => p.comptes.length).map((p) => ({ pret: p.id, compte: p.comptes[0], etat: 'partage', complet: true, ecart_restant_du: 0 }));
  v.journal.balance = Object.fromEntries(['512010', '706000', ...R.prets.flatMap((p) => [...p.comptes, ...(p.compte_differes ? [p.compte_differes] : [])]), '164800', '168840'].map((c) => [c, vide()])); // inventé
  v.journal.controles_banque.soldes = soldes(cfg);
  v.journal.controles_banque.releves = Object.keys(cfg.comptes).map((compte, i) => ({ compte, releve: 'r', etat: i ? 'juste' : 'à cheval', fin: FIN }));
  v.fin_annee.familles = RUBRIQUES.map((famille) => ({ famille, etat: 'complete' }));
  const fam = Object.keys(cfg.intermediaires).map((famille) => ({ famille, etat: 'complete', biens: ['x'] }));
  v.plateformes.familles = fam.filter((f) => JEUX_PLATEFORMES.includes(f.famille)); v.gerants.familles = fam.filter((f) => !JEUX_PLATEFORMES.includes(f.famille)); v.conciergerie.familles = [];
  v.plateformes.restes = restesIntermediaires(cfg.intermediaires, {}, v.plateformes.familles).map((r) => ({ ...r, ...(JEUX_PLATEFORMES.includes(r.famille) ? { du: 0, ecart: 0, du_statut: 'lue', du_raisons: [], du_attente: [], du_dit: 'x' } : { attendu: 0, egal: true, imprime: null }) }));
  return v;
}
function societe() {
  const v = juste('societe', { ...attenduDe('FCI', AN, REGLAGES.journaux) }), cfg = REGLAGES.journaux.entites.FCI;
  v.ecritures = [ecriture('S|r|0', [ligne('512001', 700), ligne('706000', 0, 700)])]; // inventé
  v.balance = { 512001: vide(), 706000: vide() }; // inventé
  v.controles.soldes_banque = soldes(cfg);
  v.controles.arretes = { total: 12, controles: 12, egaux: 12, ecarts: [], non_controles: [] }; // inventé
  return v;
}
const comparaison = () => { const f = juste('fec-lmnp', { an: AN, calcul: CALCUL }); f.calcul = CALCUL; return f; };
const M = (journal) => jugerJournal({ entite: 'LMNP', an: AN, jour: APRES, a_jour: true, journal, comparaison: comparaison() }, PF);
const S = (journal) => jugerJournal({ entite: 'FCI', an: AN, jour: APRES, a_jour: true, journal }, REGLAGES);
const dit = (r) => r.raisons.map((x) => `${x.champ}=${x.vu}(${x.nombre})`);
const ATT = 'compte d\'attente, référence de la ligne en face non rangée';
/** paire au compte d'attente (sources s1, s2), montant m (et l'autre côté -m2) */
const paire = (j, c = '471000', m = 9, m2 = m) => { j.ecritures.push(ecriture('P|r|1', [ligne('512010', 0, m), ligne(c, m)]), ecriture('P|r|2', [ligne('512010', m2), ligne(c, 0, m2)])); j.balance[c] = vide(); }; // inventé
const lettrage = (c, groupes) => ({ version: VERSION_LETTRAGE, statut: 'provisoire', note: 'n', comptes: [{ compte: c, familles: ['annulations'], raisons: [], groupes, sans_lettre: { lignes: 0, montant: 0, raisons: [] } }] });
const G = (sources, lettre = 'AA') => ({ lettre, date_versement: `${AN}-05-04`, sources }); // inventé

test('cas 1 : location meublée, paire lettrée du même compte, deux lignes, somme nulle : validable', () => {
  const v = meuble(); paire(v.journal); v.lettrage = lettrage('471000', [G(['P|r|1', 'P|r|2'])]);
  assert.deepEqual(M(v), { validable: true, raisons: [] });
});

test('toute autre ligne d\'attente bloque comme avant : sans lettre, somme non nulle, groupe de trois, autre compte, lettrage en erreur', () => {
  const cas = [
    (v) => { paire(v.journal); },
    (v) => { paire(v.journal, '471000', 9, 8); v.lettrage = lettrage('471000', [G(['P|r|1', 'P|r|2'])]); }, // inventé
    (v) => { paire(v.journal); v.journal.ecritures.push(ecriture('P|r|3', [ligne('512010', 0, 0), ligne('471000', 0, 0)])); v.lettrage = lettrage('471000', [G(['P|r|1', 'P|r|2', 'P|r|3'])]); },
    (v) => { paire(v.journal); v.lettrage = lettrage('467010', [G(['P|r|1', 'P|r|2'])]); }, // inventé
    (v) => { paire(v.journal); v.lettrage = { ...lettrage('471000', [G(['P|r|1', 'P|r|2'])]), erreur: 'calcul impossible' }; },
    (v) => { paire(v.journal); v.lettrage = lettrage('471000', [G(['P|r|1']), G(['P|r|2'], 'AB')]); },
    (v) => { paire(v.journal); v.lettrage = lettrage('471000', [G(['P|r|1', 'P|r|2']), G(['P|r|1', 'P|r|2'], 'AB')]); }
  ];
  for (const [i, f] of cas.entries()) { const v = meuble(); f(v); const d = dit(M(v)).filter((x) => x.includes(ATT)); assert.deepEqual(d.length, 1, `cas ${i}`); assert.match(d[0], /\((2|3)\)$/, `cas ${i}`); }
});

test('même source deux fois au compte d\'attente : bloque, même lettrée', () => {
  const v = meuble(); paire(v.journal); v.journal.ecritures.push(ecriture('P|r|1', [ligne('512010', 9), ligne('471000', 0, 9)])); v.lettrage = lettrage('471000', [G(['P|r|1', 'P|r|2'])]); // inventé
  assert.ok(dit(M(v)).some((x) => x.includes(ATT)));
});

test('chemin des sociétés (FCI, Chelsy) inchangé : une paire bloque, même avec un lettrage à côté', () => {
  const v = societe(); paire(v); assert.deepEqual(dit(S(v)), [`.ecritures[].lignes[].compte=${ATT}(2)`]);
  const w = societe(); paire(w); w.lettrage = lettrage('471000', [G(['P|r|1', 'P|r|2'])]); assert.ok(dit(S(w)).includes(`.ecritures[].lignes[].compte=${ATT}(2)`));
});

// ——— versions ———

test('versions montées', () => {
  assert.equal(VERSION_JOURNAL_LMNP, 'journal-lmnp-20'); assert.equal(VERSION_LETTRAGE, 'lettrage-lmnp-4'); assert.equal(VERSION_BRANCHEMENT, 'journal-lmnp-base-40');
});
