// Lot A26j-11 (étape 26) : dépenses d'un gérant écrites d'après un lien rangé en base (achat au bilan, facture reliée) et refacturation au
// locataire. Un test au moins par cas de docs/lancements/LOT-A26j-11.json. Clés, montants, dates, vendeurs et noms inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { ecrituresGerants } from '../compta/preuves/journal-gerants.js';
import { immobilisationsDuJournal } from '../compta/preuves/immobilisations-journal.js';
import { bloque } from '../compta/preuves/causes.js';
import { VERSION_GERANT } from '../compta/faits/gerant.js';

const req = createRequire(import.meta.url), LMNP = req('../config/journal-entites.json').lmnp, AN = 2031;
const D = 'poulet-le-havre', M = 'baltard-montevrain', K = LMNP.intermediaires[D], KM = LMNP.intermediaires[M], C21 = '218410', M21 = '218430';
const BIENS = [{ id: 'lehavre', nom: 'Le Havre', type: 'bien' }, { id: 'montevrain', nom: 'Montévrain', type: 'bien' }];
let n = 0;
const L = (classe, sens, montant, libelle, x = {}) => ({ fait: `f${n += 1}`, classe, sens, montant, libelle, date: null, controlee: sens === 'credit' || sens === 'debit', ...x });
const sg = (l) => (l.sens === 'credit' ? l.montant : -l.montant), p2 = (k) => `${AN}-${String(k).padStart(2, '0')}`;
/** douze mois enchaînés, soldes calculés */
function jeu12(mois, bien = 'le-havre') {
  let solde = 0; const lignes = [];
  for (let k = 1; k <= 12; k++) {
    const ls = mois[k] || [], d = solde, s = (classe, x, lib) => L(classe, x < 0 ? 'debit' : 'credit', Math.abs(x), lib);
    solde += ls.filter((l) => l.sens === 'credit' || l.sens === 'debit').reduce((t, l) => t + sg(l), 0);
    lignes.push(...[...ls, s('report', d, 'Solde précédent'), s('solde', solde, 'Solde')].map((l) => ({ ...l, periode: p2(k), bien })));
  }
  return { version_code: VERSION_GERANT, lignes, a_prouver: [], hors_section: 0, sans_sens: 0, hors_colonne: 0 };
}
const dep = (fait, montant, libelle, x = {}) => L('depense', 'debit', montant, libelle, { fait, ...x });
const piece = (cle, montant, x = {}) => ({ cle, domaine: 'lmnp', type: 'facture', theme: 'travaux', montant, montant_verifie: true, devise: 'EUR', date: `${AN}-07-20`, bien: 'lehavre', bien_du_dossier: 'lehavre', remarque: 'zorglub', ...x });
const lien = (cle, faits, x = {}) => ({ ligne: null, piece: cle, regle: 'gerant-1:ligne', raison: null, gerant: { source: D, faits: [].concat(faits) }, ...x });
const achat = (faits, montant, x = {}) => ({ cle: `a${n += 1}`, bien: 'lehavre', compte: C21, montant, date: `${AN}-07-20`, piece: 'pX#1', source: 'fec', raisons: [], plan: { duree_usuelle: { statut: 'usuelle' } }, paiement: { gerant: D, faits: [].concat(faits), lignes: [] }, verdict_paiement: { statut: 'prouve-gerant', raisons: [] }, ...x });
const acq = (as, x = {}) => ({ an: AN, acquisitions: as, controle: [], raisons: [], gerants_sans_jeu: [], ...x });
const ENTREE = (mois, x = {}, id = D) => ({ an: AN, comptes: LMNP.intermediaires, biensConnus: BIENS, biensQuotePart: [], jeux: { [D]: null, [M]: null, [id]: { cle: 'jD', valeur: jeu12(mois, id === D ? 'le-havre' : 'montevrain') } }, od: [], classement: [], banque: [], lignesAvecPiece: [], ouvertures: [],
  liens: { gerants: { [id]: 'jD' }, liens: x.lies || [] }, pieces: [], acquisitions: acq([]), ...x });
const R = (mois, x, id = D) => {
  const r = ecrituresGerants(ENTREE(mois, x, id)), f = r.familles.find((y) => y.famille === id);
  assert.equal(r.erreur, undefined); assert.equal(f.net, f.net_ecrit + f.net_deja + f.net_ecarte, 'aucune ligne perdue');
  assert.equal(f.lignes, f.ecrites + f.partagees + f.compensees + f.deja_au_467 + f.ecartees);
  for (const o of r.od) { assert.equal(o.lignes.reduce((s, l) => s + l.debit - l.credit, 0), 0); assert.equal(o.statut, 'a-prouver'); for (const l of o.lignes) assert.ok(!l.causes.some((c) => c.code === 'cause-inconnue') && bloque(l.causes), l.raison); }
  return r;
};
const jambes = (r) => r.od.map((o) => o.lignes.map((l) => [l.compte, l.debit, l.credit]));
const raisons = (r) => r.ecartees.map((x) => x.raison);
const LUE = 'nature à lire sur la facture', DOUBLE = 'charge du même montant en banque ou en fin d\'année : double compte non exclu', TRAVAUX = 'travaux : charge ou immobilisation, part courante possible', RENDUE = 'charge rendue ou remboursée : origine non lue';
const banque = (montant, x = {}) => ({ statut: 'classee', id: `BA|r|${n += 1}#0`, montant: -montant, date: `${AN}-07-25`, type: 'charge', regle: null, pcg: null, bien: null, ...x });

// une réparation reliée à sa facture, en juillet
const REP = 'Zorglub - Réparation convecteur chambre', rep = (x = {}, p = {}, l = {}, lib = REP) => R({ 7: [dep('r1', 7300, lib)] }, { lies: [lien('p1#1', 'r1', l)], pieces: [piece('p1#1', 7300, p)], ...x });
const rien = (r, raison = LUE) => { assert.deepEqual(r.od, []); assert.deepEqual(raisons(r), [raison]); };

test('réparation et serrure reliées à leur facture : 615200 contre le 467, à prouver, raison dite ; « remplacement » seul n\'exclut pas', () => {
  const r = R({ 7: [dep('r1', 7300, REP), dep('r2', 9100, 'Zorglub - Remplct serrure et verrous appart')] }, { lies: [lien('p1#1', 'r1'), lien('p2#1', 'r2')], pieces: [piece('p1#1', 7300), piece('p2#1', 9100)] });
  assert.deepEqual(jambes(r), [[[K, 0, 7300], ['615200', 7300, 0]], [[K, 0, 9100], ['615200', 9100, 0]]]); assert.deepEqual(r.ecartees, []);
  assert.equal(r.od[0].date, `${AN}-07-31`); assert.equal(r.od[0].source, `gerant|${AN}|r1`); assert.match(r.od[0].lignes[0].raison, /charge jugée sur la facture reliée/);
});

test('facture douteuse : OCR, autre exercice, autre bien, à vérifier, montant différent, devis, plafond, avoir, devise, date trop loin, en double : listée, raison inchangée', () => {
  for (const p of [{ montant_verifie: false, montant_ocr: true }, { montant_verifie: false, montant_ocr: true, ocr_par: 'utilisateur' }, { montant_verifie: undefined }, { montant_verifie: 'oui' }, { montant_verifie: false }, { date: `${AN - 1}-07-20` }, { date: null }, { bien: 'montevrain' }, { bien_du_dossier: 'montevrain' }, { bien: null, bien_du_dossier: null }, { remarque: 'à vérifier' }, { remarque: 'avoir partiel' }, { montant: 7301 }, { type: 'devis' }, { devise: 'USD' }, { domaine: 'fci' }, { date: `${AN}-02-01` }, { theme: 'equipement' }, { remarque: 'remplacement chauffe-eau' }]) rien(rep({}, p));
  assert.equal(rep({}, { date: `${AN}-06-01` }).od.length, 1, '60 jours'); rien(rep({}, { date: `${AN}-05-31` })); // 61 jours
  rien(rep({ pieces: [piece('p1#1', 7300), piece('p1#1', 7300)] }));
  const cher = LMNP.comptes_pieces.plafond_consommable + 1, r = R({ 7: [dep('r1', cher, REP)] }, { lies: [lien('p1#1', 'r1')], pieces: [piece('p1#1', cher)] }); rien(r);
  assert.equal(rep().od.length, 1, 'la même facture sans défaut est écrite');
  assert.equal(rep({}, { montant_ocr: true }).od.length, 1, 'vérifiée sur le texte : la règle unique (piece-verifiee.js) décide seule'); // lot A26j-12
});

test('lien douteux : règle avec OCR ou acompte, deux lignes, deux pièces, autre jeu de comptes rendus, ligne non contrôlée : listée', () => {
  for (const l of [{ regle: 'gerant-1:ligne+ocr' }, { regle: 'gerant-1:acompte-solde' }, { gerant: { source: D, faits: ['r1', 'r9'] } }, { gerant: { source: M, faits: ['r1'] } }, { ligne: 'BA|r|1#0' }, { raison: 'zorglub' }]) rien(rep({}, {}, l));
  rien(rep({ liens: { gerants: { [D]: 'autre-jeu' }, liens: [lien('p1#1', 'r1')] } })); rien(rep({ liens: { gerants: { [D]: 'jD' }, liens: [lien('p1#1', 'r1'), lien('p2#1', 'r1')] } }));
  const r = R({ 7: [dep('r1', 7300, REP, { controlee: false })] }, { lies: [lien('p1#1', 'r1')], pieces: [piece('p1#1', 7300)] }); assert.deepEqual(r.od, []); assert.match(raisons(r)[0], /non contrôlée/);
});

test('libellé et facture en désaccord, ou équipement nommé (chauffe-eau, chaudière, douche, cuisine), rénovation, travaux : listée', () => {
  for (const lib of ['Zorglub - Chauffe eau', 'Réparation chauffe eau', 'Réparation chaudière', 'Réparation douche', 'Réparation cuisine', 'Dépannage remplacement cumulus', 'Dépannage radiateur', 'Réparation et pose climatisation', 'Dépannage et remplacement serpentin', 'Réparation et rénovation', 'Zorglub - Reprise de la plomberie', 'ERP', 'Zorglub - DPE location', 'Zorglub - Nettoyage suite départ']) rien(rep({}, {}, {}, lib));
  for (const lib of ['Appel de fonds travaux toiture', 'Honoraires travaux', 'Réparation travaux']) rien(rep({}, {}, {}, lib), TRAVAUX);
});

const COUETTE = 'zorglub protege matelas et couette', charge = { duree_usuelle: { statut: 'charge' } };
const literie = (x = {}) => ({ lies: [lien('p1#1', 'g1')], pieces: [piece('p1#1', 2100, { theme: 'equipement', bien: null })], acquisitions: acq([achat('g1', 2100, { piece: 'p1#1', plan: charge, verdict_paiement: { statut: 'a-prouver', raisons: ['remboursement-lie'] } })]), ...x });

test('couette jugée charge par la liasse : 606300, jamais aussi au bilan ; jugée immobilisation, ou non jugée : listée, jamais au 6', () => {
  const r = R({ 7: [dep('g1', 2100, COUETTE)] }, literie()); assert.deepEqual(jambes(r), [[[K, 0, 2100], ['606300', 2100, 0]]]);
  const a = literie().acquisitions.acquisitions[0], imm = immobilisationsDuJournal({ journal: { ecritures: r.od }, acquisitions: acq([a]), an: AN }); assert.notEqual(imm.achatsEcrits.get(a.cle), null, 'sa dotation reste écartée');
  rien(R({ 7: [dep('g1', 2100, COUETTE)] }, literie({ acquisitions: acq([{ ...a, plan: { duree_usuelle: { statut: 'usuelle' } } }]) }))); rien(R({ 7: [dep('g1', 2100, COUETTE)] }, literie({ acquisitions: acq([]) })));
});

test('ligne reliée dont un achat au bilan porte le fait, la pièce ou le montant : jamais en charge', () => {
  const np = { statut: 'a-prouver', raisons: ['paiement-absent'] };
  for (const a of [achat('r1', 7300, { verdict_paiement: np }), achat([], 9999, { piece: 'p1#1', verdict_paiement: np }), achat([], 7300, { piece: null, paiement: null, verdict_paiement: np })]) rien(rep({ acquisitions: acq([a]) }));
  assert.equal(rep({ acquisitions: acq([achat([], 7300, { bien: 'montevrain', piece: null, paiement: null })]) }).od.length, 1, 'même montant, autre bien : sans effet');
});

test('achat au bilan prouvé payé par le gérant : au compte 21 de la liasse, une seule écriture, réserve dite, dotation retrouvée', () => {
  const a = achat('b1', 61000), r = R({ 7: [dep('b1', 61000, 'Zorglub - Remplacement douche')] }, { lies: [lien('p1#1', 'b1', { regle: 'gerant-1:ligne+ocr' })], pieces: [piece('p1#1', 61000, { montant_ocr: true })], acquisitions: acq([a]) }); // inventé
  assert.deepEqual(jambes(r), [[[K, 0, 61000], [C21, 61000, 0]]]); assert.match(r.od[0].lignes[1].raison, /achat repris de la liasse : agencement ou mobilier, charge ou immobilisation à confirmer/);
  const lu = (ecritures) => immobilisationsDuJournal({ journal: { ecritures }, acquisitions: acq([a]), an: AN }).achatsEcrits.get(a.cle);
  assert.equal(lu(r.od), null); assert.equal(lu([]), 'achat payé par le gérant, non écrit au journal'); assert.equal(lu([...r.od, ...r.od]), 'achat payé par le gérant, non écrit au journal');
});

test('achat payé en deux lignes du gérant, acompte et solde : deux écritures, somme au centime ; mois et autres lignes inchangés', () => {
  const mois = { 3: [L('recette', 'credit', 50000, `${p2(3).slice(5)}/${AN} Zorglub`), L('recette', 'memoire', 50000, 'Loyer'), dep('q1', 1300, 'Accompte Facture plaque'), dep('q2', 2400, 'Solde facture plaque')] }; // inventé
  const a = achat(['q1', 'q2'], 3700, { bien: 'montevrain', compte: M21, paiement: { gerant: M, faits: ['q1', 'q2'], lignes: [] } }), avant = R(mois, {}, M), r = R(mois, { acquisitions: acq([a]) }, M);
  const neuves = r.od.filter((o) => /q[12]$/.test(o.source)); assert.deepEqual(neuves.map((o) => o.lignes.map((l) => [l.compte, l.debit, l.credit])), [[[KM, 0, 1300], [M21, 1300, 0]], [[KM, 0, 2400], [M21, 2400, 0]]]);
  assert.deepEqual(r.od.filter((o) => !neuves.includes(o)), avant.od); assert.equal(avant.od.length, 1); assert.equal(immobilisationsDuJournal({ journal: { ecritures: r.od }, acquisitions: acq([a]), an: AN }).achatsEcrits.get(a.cle), null);
  assert.notEqual(immobilisationsDuJournal({ journal: { ecritures: neuves.slice(1) }, acquisitions: acq([a]), an: AN }).achatsEcrits.get(a.cle), null, 'une seule des deux lignes : pas écrit');
});

const DEUX = { 7: [dep('q1', 1300, 'Acompte facture zorglub'), dep('q2', 2400, 'Solde facture zorglub')] }, deux = (a = {}, x = {}, mois = DEUX) => R(mois, { acquisitions: acq([achat(['q1', 'q2'], 3700, a)]), ...x });

test('achat au bilan : tout ou rien (ligne absente, non contrôlée, somme différente, autre compte, autre bien, travaux, partagée)', () => {
  assert.equal(deux().od.length, 2);
  for (const a of [{ montant: 3701 }, { paiement: { gerant: D, faits: ['q1', 'q9'], lignes: [] } }, { compte: '218499' }, { compte: M21 }, { compte: '606300' }, { bien: 'montevrain' }, { date: `${AN - 1}-07-20` }, { plan: charge }, { paiement: { gerant: D, faits: ['q1', 'q2'], lignes: ['BA|r|1#0'] } }, { paiement: { gerant: M, faits: ['q1', 'q2'], lignes: [] } }]) { const r = deux(a); assert.deepEqual(r.od, []); assert.deepEqual(raisons(r), [LUE, LUE]); }
  assert.deepEqual(deux({}, {}, { 7: [dep('q1', 1300, 'Acompte facture zorglub'), dep('q2', 2400, 'Solde facture zorglub', { controlee: false })] }).od, []);
  assert.deepEqual(raisons(deux({}, {}, { 7: [dep('q1', 1300, 'Acompte travaux'), dep('q2', 2400, 'Solde facture zorglub')] })), [TRAVAUX, LUE]);
  const tva = R({ 7: [dep('h1', 5000, 'Honoraires de gestion'), dep('q1', 1300, 'TVA sur Honoraires de gestion'), dep('q2', 2400, 'Solde facture zorglub')] }, { acquisitions: acq([achat(['q1', 'q2'], 3700)]) }); assert.deepEqual(tva.od.map((o) => o.lignes[1].compte), ['622620', C21, C21]);
  assert.deepEqual(deux({}, { acquisitions: acq([achat(['q1', 'q2'], 3700), achat(['q2'], 2400)]) }).od, []);
});

test('achat au bilan : paiement non jugé « prouvé par le gérant », ou remboursement lié : rien d\'écrit', () => {
  for (const v of [{ statut: 'a-prouver', raisons: [] }, { statut: 'a-prouver', raisons: ['remboursement-lie'] }, { statut: 'prouve-gerant', raisons: ['remboursement-lie'] }, null]) { const r = deux({ verdict_paiement: v }); assert.deepEqual(r.od, []); assert.equal(r.ecartees.length, 2); }
});

test('double compte : facture entière déjà débitée en banque, ou au 21 ou au 6 de la fin d\'année ; une seule ligne en double : aucune des deux', () => {
  const od = (compte, m) => ({ od: [{ lignes: [{ compte, debit: m, credit: 0 }, { compte: '408100', debit: 0, credit: m }] }] });
  for (const x of [{ classement: [banque(3700)] }, { classement: [banque(2400, { pcg: C21 })] }, od(C21, 3700), od('615200', 3700), od('615200', 1300)]) { const r = deux({}, x); assert.deepEqual(r.od, []); assert.deepEqual(raisons(r), [DOUBLE, DOUBLE]); }
  for (const x of [{ classement: [banque(3700, { bien: 'montevrain' })] }, { classement: [banque(3700, { date: `${AN}-12-20` })] }, od('681100', 3700)]) assert.equal(deux({}, x).od.length, 2);
  rien(rep({ classement: [banque(7300)] }), DOUBLE); rien(rep(od('615200', 7300)), DOUBLE);
});

test('dépense rendue par le gérant dans l\'année (crédit du même montant) : ni charge, ni achat', () => {
  const rendu = (m) => L('depense', 'credit', m, 'Zorglub remboursement');
  const r = R({ 7: [dep('r1', 7300, REP)], 9: [rendu(7300)] }, { lies: [lien('p1#1', 'r1')], pieces: [piece('p1#1', 7300)] }); assert.deepEqual(r.od, []); assert.equal(raisons(r)[0], RENDUE);
  for (const m of [3700, 1300]) assert.deepEqual(deux({}, {}, { ...DEUX, 9: [rendu(m)] }).od, []);
});

// refacturation : loyer de septembre dont un détail égale la couette de juillet
const detail = (m, lib) => L('recette', 'detail', m, lib), total = (m) => L('recette', 'credit', m, 'Total période');
const mois9 = (m, lib = 'Entretien divers', k = 9) => ({ 7: [dep('g1', 2100, COUETTE)], [k]: [detail(40000, 'Loyer'), detail(m, lib), total(40000 + m)] }); // inventé

test('refacturation : détail égal à la charge écrite, en 706 à part ; la charge reste entière ; le détail quitte la liste et le net écarté', () => {
  const r = R(mois9(2100), literie()), f = r.familles.find((x) => x.famille === D);
  assert.deepEqual(jambes(r).map((x) => x[1]).sort(), [['606300', 2100, 0], ['706200', 0, 2100], ['706200', 0, 40000]]); assert.deepEqual(r.ecartees, []); assert.equal(f.net_ecarte, 0); // inventé
  assert.equal(f.attendu, 40000, 'solde du gérant : loyer, la charge et sa refacturation s\'annulent'); assert.equal(r.od.filter((o) => /refacturée/.test(o.lib))[0].date, `${AN}-09-30`); // inventé
});

test('jamais le produit sans la charge : charge listée, en double, ou libellé hors liste (dépôt, caution, indemnité, remise) : détail listé', () => {
  const NON = /détail d'un total écrit en partie, nature non lue/, seul = (r, k) => { assert.equal(r.od.filter((o) => /refacturée/.test(o.lib)).length, 0); assert.equal(raisons(r).filter((x) => NON.test(x)).length, k); };
  seul(R(mois9(2100), {}), 1); seul(R(mois9(2100, 'Nettoyage'), literie({ classement: [banque(2100)] })), 1);
  for (const lib of ['Dépôt de garantie', 'Caution', 'Indemnité', 'Entretien et dépôt', 'Remise']) seul(R(mois9(2100, lib), literie()), 1);
  seul(R(mois9(2101), literie()), 1);
  const deuxDep = mois9(2100, 'Nettoyage'); deuxDep[8] = [dep('m1', 2100, 'Zorglub - Nettoyage suite départ')]; seul(R(deuxDep, literie()), 1); // autre dépense du même montant, listée
  const deuxCh = mois9(2100); deuxCh[8] = [dep('g2', 2100, COUETTE)]; const x = literie(); x.lies = [...x.lies, lien('p2#1', 'g2')]; x.pieces.push(piece('p2#1', 2100, { theme: 'equipement' })); x.acquisitions.acquisitions.push(achat('g2', 2100, { piece: 'p2#1', plan: charge })); const r = R(deuxCh, x); assert.equal(r.od.filter((o) => /petit linge/.test(o.lib)).length, 2, 'deux charges égales'); seul(r, 1);
  seul(R(mois9(-2100), literie()), 1); // détail négatif
});

test('refacturation refusée : dépôt (165) ou créance (411) ouverts, à-nouveaux non lus, dépôt nommé au compte rendu, deux détails égaux, plus de 92 jours, avant la charge', () => {
  const nb = (mois, x) => R(mois, x).od.filter((o) => /refacturée/.test(o.lib)).length, ouv = (compte, x = {}) => literie({ ouvertures: [{ compte, debit: 0, credit: 500, ...x }] });
  assert.equal(nb(mois9(2100), literie()), 1); assert.equal(nb(mois9(2100), ouv('165000', { bien: 'montevrain' })), 1); const juillet = (jour) => ({ ...mois9(2100, undefined, 10), 7: [dep('g1', 2100, COUETTE, { date: `${AN}-07-${jour}` })] }); assert.equal(nb(juillet(31), literie()), 1, '92 jours'); assert.equal(nb(juillet(30), literie()), 0, '93 jours');
  for (const x of [ouv('165000'), ouv('411000', { debit: 700 }), ouv('165000', { bien: 'lehavre' }), literie({ ouvertures: null }), literie({ classement: [banque(-500, { pcg: '165000' })] })]) assert.equal(nb(mois9(2100), x), 0);
  assert.equal(nb({ ...mois9(2100), 11: [detail(30000, 'Dépôt de garantie'), total(30000)] }, literie()), 0); assert.equal(nb({ ...mois9(2100), 8: [detail(41000, 'Loyer'), detail(2100, 'Entretien'), total(43100)] }, literie()), 0); assert.equal(nb(mois9(2100, undefined, 6), literie()), 0); // inventé
});

test('pannes : liens, pièces ou achats absents, illisibles, périmés ou d\'une autre année : mêmes écritures et mêmes raisons qu\'avant le lot', () => {
  const mois = mois9(2100), avant = R(mois, { liens: undefined, pieces: undefined, acquisitions: undefined }); assert.equal(avant.od.length, 1); assert.equal(avant.ecartees.length, 2);
  for (const x of [{ liens: null }, { liens: 'zorglub' }, { liens: { gerants: null, liens: [] } }, { pieces: null }, { pieces: [null] }, { acquisitions: null }, { acquisitions: { ...literie().acquisitions, an: AN - 1 } }, { acquisitions: { ...literie().acquisitions, erreur: 'x' } }, { acquisitions: { ...literie().acquisitions, raisons: ['x'] } }, { acquisitions: acq([null]) }]) assert.deepEqual(R(mois, literie(x)), avant);
});
