// Lot A77j (action 77, 23/12/2026) : comptes rendus des gérants dans le journal LMNP. Un test au moins par cas de docs/lancements/LOT-A77j.json.
// Libellés de forme réelle, noms et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { ecrituresGerants } from '../compta/preuves/journal-gerants.js';
import { NON_CALCULEES, compteLoyer, restesIntermediaires } from '../compta/preuves/journal-plateformes.js';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { codesPublics } from '../compta/preuves/journal-message.js';
import { createHash } from 'node:crypto';
import { VERSION_GERANT } from '../compta/faits/gerant.js';

const req = createRequire(import.meta.url), LMNP = req('../config/journal-entites.json').lmnp, AN = 2031;
const D = 'poulet-le-havre', M = 'baltard-montevrain', K = LMNP.intermediaires[D], KM = LMNP.intermediaires[M], CD = '706200', CM = '706400';
const BIENS = [{ id: 'lehavre', nom: 'Le Havre', type: 'bien' }, { id: 'montevrain', nom: 'Montévrain', type: 'bien' }];
let n = 0;
const L = (classe, sens, montant, libelle, x = {}) => ({ fait: `f${n += 1}`, bien: 'le-havre', classe, sens, montant, libelle, date: null, controlee: sens === 'credit' || sens === 'debit', ...x });
const loyer = (m, lib = 'Loyer') => L('recette', 'detail', m, lib), total = (m) => L('recette', m < 0 ? 'debit' : 'credit', Math.abs(m), 'Total période');
const dep = (m, lib, x) => L('depense', 'debit', m, lib, x), rec = (m, lib, x) => L('depense', 'credit', m, lib, x);
const sg = (l) => (l.sens === 'credit' ? l.montant : -l.montant);
/** douze mois enchaînés : mois[k] = lignes de recettes et dépenses du mois k ; vire[k] = virement imprimé au propriétaire ; soldes calculés */
function an12(mois = {}, vire = {}, debut = 0, bien = 'le-havre') {
  let solde = debut; const lignes = [];
  for (let k = 1; k <= 12; k++) {
    const p = `${AN}-${String(k).padStart(2, '0')}`, ls = [...(mois[k] || [])], d = solde;
    const v = vire[k] ? [L('compte', 'debit', vire[k], `15/${p.slice(5)}/${AN} Acompte Virement (N° virement)`, { date: `${p}-15` })] : [];
    solde += [...ls, ...v].filter((l) => l.sens === 'credit' || l.sens === 'debit').reduce((s, l) => s + sg(l), 0);
    const s = (classe, x, lib) => L(classe, x < 0 ? 'debit' : 'credit', Math.abs(x), lib);
    lignes.push(...[...ls, s('report', d, 'Solde précédent'), L('compte', 'credit', 5, 'IMMEUBLE - 1, rue Zorglub'), ...v, s('solde', solde, 'Solde')].map((l) => ({ ...l, periode: l.periode || p, bien })));
  }
  return { version_code: VERSION_GERANT, lignes, a_prouver: [], hors_section: 0, sans_sens: 0, hors_colonne: 0 };
}
const U = (montant, date, x = {}) => ({ statut: 'classee', id: `BA|r|${n += 1}#0`, montant, date, type: 'intermediaire', regle: montant < 0 ? 'poulet-debit' : 'poulet-credit', pcg: null, bien: null, ...x });
const E = (jeu, x = {}) => ({ an: AN, comptes: LMNP.intermediaires, biensConnus: BIENS, biensQuotePart: [], jeux: { [D]: jeu && { cle: 'jD', valeur: jeu }, [M]: null }, od: [], classement: [], banque: [], lignesAvecPiece: [], ouvertures: [], ...x });
const R = (mois, x, vire, debut) => ecrituresGerants(E(an12(mois, vire, debut), x));
const F = (r, id = D) => r.familles.find((f) => f.famille === id);
const jambes = (r) => r.od.map((o) => o.lignes.map((l) => [l.compte, l.debit, l.credit]));
const raisons = (r) => r.ecartees.map((x) => x.raison).join(' | ');
/** aucune ligne perdue, en nombre et en centimes ; débit = crédit */
function complet(r, id = D) {
  assert.equal(r.erreur, undefined); const f = F(r, id);
  assert.equal(f.lignes, f.ecrites + f.partagees + f.compensees + f.deja_au_467 + f.ecartees); assert.equal(f.net, f.net_ecrit + f.net_deja + f.net_ecarte);
  for (const o of r.od) { assert.equal(o.lignes.reduce((s, l) => s + l.debit - l.credit, 0), 0); assert.equal(o.statut, 'a-prouver'); }
  return f;
}
/** une dépense seule : écriture ou raison */
const une = (l, x) => { const r = R({ 3: [l] }, x); complet(r); return r; };
const listee = (l, motif, x) => { const r = une(l, x); assert.deepEqual(r.od, []); assert.match(raisons(r), motif); };

test('loyer lu par ses détails : brut au 706, 467 au débit, dernier jour du mois, à prouver, charges refacturées dites', () => {
  const r = R({ 2: [loyer(60000), loyer(3700, 'Provisions Charges'), loyer(1200, 'Taxe ordures ménagères'), loyer(300, 'Régul prov/charges'), total(65200)] }), f = complet(r); // inventé
  assert.deepEqual(jambes(r), [[[K, 65200, 0], [CD, 0, 65200]]]); assert.equal(r.od[0].date, '2031-02-28'); assert.match(r.od[0].lignes[0].raison, /charges refacturées comprises/); assert.equal(f.ecrites, 1); assert.equal(f.lectures, 4);
  assert.equal(r.ecartees.length, 0); // détails jamais listés comme « non contrôlés »
});

test('A77cg : loyer écrit depuis un total partagé : la pièce est la ligne du total, jamais un détail ; le détail listé porte sa cause ; la pièce dit le bien', () => {
  const S = 'e'.repeat(64), cle = (p) => `fait:gerant:${S}:o${p}:${VERSION_GERANT}`, t = 'Loyer 700,00\nRemise 33,00\nTotal 733,00\n', jeu = an12({ 3: [{ ...loyer(70000), fait: cle(t.indexOf('700,00')) }, { ...loyer(3300, 'Dépôt de garantie'), fait: cle(t.indexOf('33,00')) }, { ...total(73300), fait: cle(t.indexOf('733,00')) }] }); // inventé
  const r = ecrituresGerants(E({ ...jeu, docs: [{ id: 'DOC', doc: `doc:${S}:${VERSION_GERANT}`, texte_sha: createHash('sha256').update(t).digest('hex') }] }, { textes: { [S]: { texte: t } } })), [o] = r.od;
  assert.equal(r.od.length, 1); assert.equal(o.piece, `Compte rendu du gérant 03/${AN}, Le Havre`); assert.deepEqual(o.piece_ref, { type: 'compte-rendu', doc: 'DOC', page: 1, ligne: 3 }); assert.equal(o.lignes[0].debit, 70000); // inventé
  assert.deepEqual(r.ecartees.map((x) => x.causes), [[{ code: 'nature-non-lue', ref: cle(t.indexOf('33,00')) }]]); // inventé
});

test('détail de nature non lue : listé seul, le reste du total est écrit, ligne « partagée » ; tout non lu : total listé', () => {
  const r = R({ 9: [loyer(700, 'Régul prov/charges'), loyer(3300, 'Nettoyage'), loyer(400, 'Entretien divers'), total(4400)] }), f = complet(r); // inventé
  assert.deepEqual(jambes(r), [[[K, 700, 0], [CD, 0, 700]]]); assert.equal(f.partagees, 1); assert.deepEqual(r.ecartees.map((x) => x.montant), [3300, 400]); assert.match(raisons(r), /dépôt de garantie/); // inventé
  const s = R({ 9: [loyer(3300, 'Nettoyage'), total(3300)] }); complet(s); assert.deepEqual(s.od, []); assert.equal(F(s).ecartees, 1);
});

test('total sans détail, somme différente, détail en double ou illisible : total listé ; détails sans total : dit', () => {
  for (const ls of [[total(500)], [loyer(400), total(500)], [loyer(null), total(500)], [loyer(500), { ...total(500), libelle: 'Divers' }]]) { const r = R({ 1: ls }); complet(r); assert.deepEqual(r.od, []); assert.equal(F(r).ecartees, 1); assert.match(raisons(r), /nature/); }
  const a = loyer(250), r = R({ 1: [a, { ...a }, total(500)] }); complet(r); assert.deepEqual(r.od, []);
  assert.ok(F(R({ 1: [loyer(500)] })).raisons.includes('détails sans total imprimé'));
});

test('deux totaux dans un mois : chacun a ses détails ; loyer rendu : sens gardé', () => {
  const r = R({ 9: [loyer(-2940), total(-2940), loyer(800), total(800)] }); complet(r); // inventé
  assert.deepEqual(jambes(r), [[[K, 0, 2940], [CD, 2940, 0]], [[K, 800, 0], [CD, 0, 800]]]); // inventé
});

const me = (m, lib) => L('memoire', 'memoire', m, lib), enc = (m, lib = '03/2031 ZORGLUB Ada') => L('recette', 'credit', m, lib);
const RM = (ls, x = {}) => ecrituresGerants(E(null, { jeux: { [M]: { cle: 'jM', valeur: an12({ 3: ls }, {}, 0, 'montevrain') }, [D]: null }, ...x }));
test('loyer lu par « pour mémoire » : écrit si la somme est égale ; paiement partiel, deux encaissements, autre mois, nature inconnue : listés', () => {
  const r = RM([me(51200, 'LOYER DU 03/2031'), me(4600, 'PROVISIONS SUR CHARGES'), me(470, 'REVISION'), enc(56270)]); complet(r, M); assert.deepEqual(jambes(r), [[[KM, 56270, 0], [CM, 0, 56270]]]); // inventé
  for (const ls of [[me(600, 'LOYER DU 03/2031'), enc(500)], [me(600, 'LOYER DU 03/2031'), enc(300), enc(300)], [me(600, 'LOYER DU 03/2031'), enc(600, '02/2031 ZORGLUB')], [me(600, 'LOYER DU 03/2031'), enc(600, 'ZORGLUB')], [me(500, 'LOYER DU 03/2031'), me(100, 'DEPOT DE GARANTIE'), enc(600)], [enc(600)]]) { const s = RM(ls); complet(s, M); assert.deepEqual(s.od, []); assert.ok(s.ecartees.length); }
});

test('honoraires de gestion et de location, même dans la section des recettes ; TVA avec ses honoraires ; sens inverse gardé', () => {
  const r = R({ 10: [L('recette', 'debit', 43100, '31/10/2031 HONORAIRES DE LOCATION ZORGLUB/BULGROZ', { date: '2031-10-31' }), dep(4410, '31/10/2031 Honoraires de gestion Oct 2031 (882 x 5%)'), dep(882, '31/10/2031 TVA sur Honoraires de gestion Oct 2031')] }); complet(r); // inventé
  assert.deepEqual(jambes(r).sort(), [[[K, 0, 43100], ['622620', 43100, 0]], [[K, 0, 4410], ['622620', 4410, 0]], [[K, 0, 882], ['622620', 882, 0]]].sort()); assert.ok(!raisons(r)); // inventé
  assert.equal(une(dep(4646, 'Nos honoraires de gestion 6.10 % sur 911.10')).od.length, 1);
  assert.deepEqual(jambes(une(rec(300, 'Honoraires de gestion'))), [[[K, 300, 0], ['622620', 0, 300]]]);
  const b = R({ 3: [dep(4646, 'Nos honoraires de gestion 6.10 % sur 911.10'), dep(929, 'T.V.A 20.00 % sur 46.46'), dep(929, 'T.V.A 20.00 % sur 46.46')] }); complet(b); assert.equal(b.od.length, 2); assert.match(raisons(b), /TVA sans honoraires/);
  listee(dep(929, 'T.V.A 20.00 % sur 46.46'), /TVA sans honoraires/); const c = R({ 3: [dep(900, 'Assurance loyers impayés'), dep(180, 'T.V.A 20.00 % sur 9.00')] }); assert.equal(c.od.length, 1); assert.match(raisons(c), /TVA sans/);
});

test('assurance des loyers impayés 616120 ; déclaration de revenus fonciers 622600 avec sa réserve', () => {
  assert.equal(une(dep(2130, 'Assurance loyers impayés')).od[0].lignes[1].compte, '616120');
  for (const t of ['11/04/2031 Frais déclaration revenus fonciers 2030', 'Honoraires revenus fonciers 30']) { const l = une(dep(8800, t)).od[0].lignes[1]; assert.equal(l.compte, '622600'); assert.match(l.raison, /autre régime/); }
});

test('appel de fonds courant 614000 : aucun mot ne reste ; tout mot de plus, travaux, honoraires travaux : listé', () => {
  for (const t of ['Appel de fonds Fev 25', 'Appel de fonds du 2ème Trim 25', 'Appel de Fonds 01/07/2031', '07/03/2031 ORPI YS - Appel de fonds', '18/09/2031 ORPI YS - Appel de fonds - 01/09/2031 au 30/11/2031']) { const r = une(dep(9120, t)); assert.equal(r.od.length, 1, t); assert.equal(r.od[0].lignes[1].compte, '614000'); assert.match(r.od[0].lignes[1].raison, /fonds de travaux/); }
  for (const t of ['ys appel de fonds travaux refect° pan toiture', 'Orpi Appel de fonds travaux toiture', 'Honoraires travaux', 'Appel de fonds TRX', 'Appel de fonds maçonnerie', 'Honoraires de gestion travaux']) listee(dep(9900, t), /travaux|facture/);
  listee(dep(9900, 'Appel de fonds TRX'), /^travaux/); listee(dep(9900, 'Appel de fonds balcon'), /nature à lire/); listee(dep(9900, 'Honoraires de location et travaux'), /travaux/);
});

test('réparation, achat, sigle, libellé inconnu : listés « nature à lire sur la facture »', () => {
  for (const t of ['21/07/2031 ZORGLUB - Chauffe eau', 'BULGROZ matelas', 'BULGROZ - Remplacement douche', 'ERP', 'BULGROZ - DPE location', 'Solde facture plaque', 'Accompte Facture plaque', '', null]) listee(dep(1000, t), /nature à lire sur la facture/);
});

test('taxe « par vos soins » : compensée si le mois est égal ; année et banque dites ; débits différents du crédit : listées', () => {
  const ls = (a, m = 10230) => [dep(8170, `19/11/2031 Taxe foncière ${a} payée par vos soins`), dep(2060, `19/11/2031 Ordures ménagères ${a} payées par vos soins`), rec(m, `19/11/2031 TOM et TF ${a} payées par vos soins`)]; // inventé
  let r = R({ 11: ls(2031) }), f = complet(r); assert.deepEqual([r.od.length, f.compensees, r.ecartees.length], [0, 3, 0]); assert.ok(f.raisons.some((x) => /à retrouver en banque/.test(x)));
  r = R({ 11: ls(2031) }, { classement: [U(-10230, '2031-10-15', { type: 'lmnp', regle: 'x', pcg: '635120', bien: 'lehavre' })] }); assert.ok(!F(r).raisons.some((x) => /à retrouver/.test(x))); // inventé
  assert.ok(complet(R({ 1: ls(2030) })).raisons.some((x) => /autre année/.test(x)));
  r = R({ 11: ls(2031, 10000) }); f = complet(r); assert.equal(f.ecartees, 3); assert.deepEqual(r.od, []);
});

test('acompte du propriétaire : au 467 par la banque si un seul débit proche, une fois ; sinon listé ; jamais un produit', () => {
  const l = () => rec(31000, '09/11/2031 de ZORGLUB Ada acompte', { date: '2031-11-09' }), b = (d) => U(-31000, d); // inventé
  let r = R({ 11: [l()] }, { classement: [b('2031-11-09')] }); assert.equal(complet(r).deja_au_467, 1); assert.deepEqual([r.od, r.ecartees], [[], []]);
  for (const cl of [[], [b('2031-11-09'), b('2031-11-12')], [b('2031-08-01')], [{ ...b('2031-11-09'), type: 'perso', regle: 'x' }]]) { r = R({ 11: [l()] }, { classement: cl }); assert.equal(complet(r).ecartees, 1); assert.deepEqual(r.od, []); }
  r = R({ 11: [l(), l()] }, { classement: [b('2031-11-09')] }); assert.deepEqual([complet(r).deja_au_467, F(r).ecartees], [1, 1]);
  listee(dep(31000, 'ZORGLUB acompte'), /nature/);
});

test('lignes de compte : jamais écrites ; libellé inconnu listé et attendu non calculé ; « solde précédent » dans la section compte', () => {
  const j = an12({ 3: [dep(2130, 'Assurance loyers impayés')] }); j.lignes.splice(3, 0, L('compte', 'debit', 900, 'Frais bizarres', { periode: '2031-01' })); let r = ecrituresGerants(E(j)); assert.equal(r.od.length, 1); assert.match(raisons(r), /libellé inconnu/); assert.equal(F(r).attendu, null);
  const c = an12({ 3: [dep(2130, 'Assurance loyers impayés')] }); for (const l of c.lignes) if (l.classe === 'report') Object.assign(l, { classe: 'compte', libelle: '01 Solde de votre compte précédent' }); r = ecrituresGerants(E(c)); assert.equal(F(r).soldes.controle, 'egal'); assert.equal(F(r).attendu, -2130); assert.equal(r.ecartees.length, 0);
});

test('soldes imprimés : écart du mois, chaîne rompue, mois absent = dit, attendu non calculé', () => {
  const base = () => an12({ 3: [dep(2130, 'Assurance loyers impayés')] }); let j = base(), r;
  j.lignes.filter((l) => l.classe === 'solde')[5].montant += 10; r = ecrituresGerants(E(j)); assert.equal(F(r).soldes.controle, 'ecart'); assert.equal(F(r).attendu, null); assert.equal(F(r).etat, 'incomplete');
  j = base(); j.lignes = j.lignes.filter((l) => l.periode !== '2031-07'); r = ecrituresGerants(E(j)); assert.equal(F(r).attendu, null); assert.ok(F(r).raisons.includes('mois sans compte rendu : 1')); assert.equal(r.od.length, 1);
  j = base(); for (const l of j.lignes) if (l.periode >= '2031-08' && (l.classe === 'solde' || l.classe === 'report')) l.montant += 20; r = ecrituresGerants(E(j)); assert.equal(F(r).attendu, null);
});

/** journal entier : banque + écritures du gérant ; solde du 467 */
function solde467(jeu, banque, x = {}) {
  const cl = banque.map(([m, date], i) => ({ ...U(m, date), id: `BA|r|${i + 1}#0`, compte: 'BA', statut: 'classee', libelle: 'x' })), r = ecrituresGerants(E(jeu, { classement: cl, ...x }));
  const s = -r.od.flatMap((o) => o.lignes).filter((l) => l.compte === K).reduce((t, l) => t - l.debit + l.credit, 0) - banque.reduce((t, [m]) => t + m, 0);
  return { r, s, reste: restesIntermediaires({ [D]: K }, { [K]: { solde: s } }, r.familles)[0] };
}
test('solde attendu du 467 = solde imprimé de fin − début − listées, corrigé des décalages de banque, au centime', () => {
  const mois = { 1: [loyer(100000), total(100000)], 2: [loyer(100000), total(100000), dep(3500, 'Honoraires de gestion')], 7: [dep(110000, 'ZORGLUB - Chauffe eau')], 11: [rec(31000, '09/11/2031 de ZORGLUB acompte', { date: '2031-11-09' })] }; // inventé
  const j = () => an12(mois, { 1: 10500, 2: 60000 }, 10500), bq = [[10500, '2031-01-16'], [60000, '2031-02-17'], [-31000, '2031-11-09']]; // inventé
  let { r, s, reste } = solde467(j(), bq); complet(r); assert.equal(s, 196500 - 10500 - 60000 + 31000); assert.deepEqual([reste.attendu, reste.egal, reste.imprime], [s, true, 10500 + 196500 - 110000 + 31000 - 70500]); assert.ok(F(r).causes.includes('ouverture à reprendre des à-nouveaux')); assert.deepEqual(F(r).virements, { absents_de_la_banque: 0, non_imprimes: 0 }); // inventé
  // virement imprimé reçu l'année suivante, virement de banque non imprimé : corrigés et dits
  ({ r, s, reste } = solde467(j(), [bq[0], [777, '2031-06-01'], bq[2]])); assert.equal(reste.egal, true); assert.deepEqual(F(r).virements, { absents_de_la_banque: 1, non_imprimes: 1 }); assert.ok(F(r).raisons.some((x) => /virements imprimés et lus en banque différents : 2/.test(x)));
  // acompte sans débit de banque : listé, l'attendu suit
  ({ s, reste } = solde467(j(), bq.slice(0, 2))); assert.equal(reste.attendu, s); assert.equal(reste.egal, true);
  // ouverture du 467 déjà dans les à-nouveaux : elle n'est pas retirée deux fois
  ({ r } = solde467(j(), bq, { ouvertures: [{ compte: K, debit: 10500, credit: 0 }] })); assert.equal(F(r).attendu, 196500 - 10500 - 60000 + 31000 + 10500); assert.ok(F(r).raisons.some((x) => /ouverte dans les à-nouveaux/.test(x))); // inventé
  assert.equal(restesIntermediaires({ [D]: K }, { [K]: { solde: 1 } }, F(r) ? r.familles : [])[0].egal, false);
});

test('gérant dont le virement couvre d\'autres lots : aucun attendu, cause dite ; il est déclaré dans la configuration', () => {
  const f = F(RM([me(600, 'LOYER DU 03/2031'), enc(600)]), M); assert.equal(f.attendu, null); assert.ok(f.causes.some((x) => /part des lots hors location meublée/.test(x)));
  const reste = restesIntermediaires({ [M]: KM }, { [KM]: { solde: -900 } }, [f])[0]; assert.equal(reste.egal, null); assert.ok(reste.causes.length);
  for (const g of Object.values(req('../config/journal-gerants.json').gerants)) { assert.equal(typeof g.autres_lots, 'boolean'); assert.ok(g._source); }
});

test('même montant en banque (charge, ou ligne reliée à une pièce) ou en fin d\'année : listé ; autre bien, perso, loin, dotation : écrit', () => {
  const l = () => dep(23450, '07/03/2031 ORPI YS - Appel de fonds', { date: '2031-03-07' }), b = (x) => U(-23450, '2031-03-20', { type: 'lmnp', regle: 'x', pcg: '614000', bien: 'lehavre', ...x }); // inventé
  for (const u of [b(), b({ bien: null }), b({ pcg: '615200' })]) listee(l(), /double compte/, { classement: [u] });
  const p = b({ pcg: null, type: 'piece' }); listee(l(), /double compte/, { classement: [p], lignesAvecPiece: [p.id] }); assert.equal(une(l(), { classement: [p] }).od.length, 1);
  for (const u of [b({ bien: 'arles' }), b({ date: '2031-06-20' }), b({ montant: 23450 })]) assert.equal(une(l(), { classement: [u] }).od.length, 1); // inventé
  listee(l(), /double compte/, { od: [{ lignes: [{ compte: '614000', debit: 23450, credit: 0 }] }] }); assert.equal(une(l(), { od: [{ lignes: [{ compte: '681120', debit: 23450, credit: 0 }] }] }).od.length, 1); // inventé
  // ligne sans date : dernier jour du mois
  listee(dep(23450, 'Appel de fonds'), /double compte/, { classement: [b({ date: '2031-05-10' })] }); // inventé
  const r = une(l(), { classement: [b({ montant: -99 })] }); assert.match(r.od[0].lignes[0].raison, /payés aussi en banque/); assert.ok(F(r).raisons.some((x) => /copropriété/.test(x)));
});

test('virement classé en recette, classement, banque ou pièces non lus, compte absent : famille refusée', () => {
  const m = { 3: [dep(2130, 'Assurance loyers impayés')] }, u = { ...U(500, '2031-03-15'), id: 'BA|r|1#0', type: 'lmnp', pcg: '706200' }, banque = [{ compte: 'BA', releve: 'r', rang: 1, libelle: 'VIR CABINET M.POULET' }];
  for (const x of [{ classement: [u], banque }, { classement: null }, { banque: null }, { lignesAvecPiece: null }, { comptes: {} }]) { const r = R(m, x); assert.equal(F(r).etat, 'refusee'); assert.deepEqual([r.od, r.erreur], [[], undefined]); }
});

test('lignes douteuses : non contrôlée, en double, nulle, sans sens, section ou période inconnue : listées, jamais écrites', () => {
  const a = () => dep(2130, 'Assurance loyers impayés');
  for (const x of [{ controlee: false }, { montant: 0 }, { montant: null }, { montant: 1.5 }, { classe: 'autre' }, { sens: 'x' }, { sens: null }, { fait: null }, { periode: '2030-12' }, { periode: 'x' }]) { const j = an12(); j.lignes.push({ ...a(), periode: '2031-03', ...x }); const r = ecrituresGerants(E(j)); complet(r); assert.deepEqual(r.od, [], JSON.stringify(x)); assert.equal(F(r).ecartees, 1, JSON.stringify(x)); }
  const j = an12(), l = { ...a(), periode: '2031-03' }; j.lignes.push(l, { ...l }); const r = ecrituresGerants(E(j)); complet(r); assert.deepEqual([r.od.length, F(r).ecartees], [0, 2]);
  assert.match(raisons(R({ 1: [loyer(500), total(500)] }, { biensConnus: [] })), /sans compte de loyer/);
});

test('jeu absent, illisible, d\'une autre version : dit ; à prouver, hors section, sans sens, hors colonne : nombre ; l\'autre gérant reste', () => {
  const m = { 3: [dep(2130, 'Assurance loyers impayés')] }; assert.equal(F(ecrituresGerants(E(null))).etat, 'absente');
  for (const v of [{ ...an12(m), version_code: 'x' }, { version_code: VERSION_GERANT }, { ...an12(m), lignes: [null] }, 3]) assert.equal(F(ecrituresGerants(E(v))).etat, 'refusee');
  const f = F(ecrituresGerants(E({ ...an12(m), a_prouver: [{}], hors_section: 2, sans_sens: 3, hors_colonne: undefined }))); for (const x of [/à prouver dans le jeu : 1/, /hors section dans le jeu : 2/, /sans sens dans le jeu : 3/, /hors colonne dans le jeu : non lu/]) assert.ok(f.raisons.some((y) => x.test(y)));
  const r = ecrituresGerants(E(an12(m), { jeux: { [D]: { cle: 'a', valeur: an12(m) }, [M]: { cle: 'b', valeur: 3 } } })); assert.deepEqual(r.familles.map((x) => x.etat).sort(), ['incomplete', 'refusee']); assert.equal(r.od.length, 1);
  assert.ok(ecrituresGerants(null).erreur);
});

test('réserves de famille : impayés, avances, autres périodes ; à-nouveaux absents ou dette ouverte ; part privée seulement hors du lot seul', () => {
  const m = { 3: [dep(2130, 'Assurance loyers impayés')] }; assert.ok(F(R(m)).raisons.some((x) => /411.*487.*408, 486/.test(x))); assert.equal(F(R(m)).etat, 'incomplete');
  assert.ok(F(R(m, { ouvertures: null })).raisons.some((x) => /à-nouveaux absents/.test(x))); for (const c of ['401000', '408000', '411000', '467030']) assert.ok(F(R(m, { ouvertures: [{ compte: c, debit: 0, credit: 5 }] })).raisons.some((x) => /ouverte/.test(x)), c);
  const q = { biensQuotePart: ['lehavre', 'montevrain'] }; assert.match(R(m, q).od[0].lignes[0].raison, /part privée/); assert.doesNotMatch(R(m).od[0].lignes[0].raison, /part privée/); assert.doesNotMatch(RM([me(600, 'LOYER DU 03/2031'), enc(600)], q).od[0].lignes[0].raison, /part privée/);
});

test('journal : aucune écriture du gérant refusée, débit = crédit, textes et codes publics à jour', () => {
  const r = R({ 3: [loyer(500), total(500), dep(2130, 'Assurance loyers impayés')] }), j = journalLmnp({ an: AN, banque: [], classement: [], cfgClassement: req('../config/classement.json'), cfg: LMNP, od: [], odPlateformes: r.od, ouvertures: [], biensConnus: BIENS, pieces: [] });
  assert.equal(j.erreur, undefined); assert.deepEqual(j.raisons.filter((x) => x.code === 'ecritures-refusees'), []); assert.equal(j.controles.equilibre, true); assert.equal(j.balance[K].solde, 500 - 2130); assert.equal(j.balance[CD].solde, -500);
  const PG = LMNP.journal_intermediaires; assert.ok(r.od.length > 0); for (const o of r.od) assert.deepEqual([o.journal, o.journalLib], [PG.code, PG.lib]); assert.deepEqual(j.listes.refusees, []); // lot A77n : compte rendu négatif (dépense > loyer) au journal PG
  assert.ok(!NON_CALCULEES.some((x) => /comptes rendus/.test(x))); for (const c of ['gerants-en-erreur', 'gerants-refusees', 'gerants-incompletes', 'gerants-solde-inattendu']) assert.equal(codesPublics([{ code: c }])[0].code, c);
});

test('vrais biens de la configuration : chaque gérant a son compte de loyer', () => {
  const biensConnus = req('../config/lmnp.json').biens, source = (id) => req('../config/intermediaires.json').sources.find((x) => x.id === id).faits.bien;
  for (const id of Object.keys(req('../config/journal-gerants.json').gerants)) assert.match(String(compteLoyer(source(id), biensConnus)), /^706\d{3}$/, id);
  const r = RM([me(600, 'LOYER DU 03/2031'), enc(600)], { biensConnus }); assert.deepEqual(jambes(r), [[[KM, 600, 0], [CM, 0, 600]]]);
  assert.equal(compteLoyer('b', [{ id: 'b', nom: 'Le Havre', nomCourt: 'Montévrain' }]), null); // deux comptes possibles : aucun choisi
});

test('honoraires liés à des travaux ou à un sinistre, mot inconnu : listés ; TVA d\'un autre honoraire ou d\'une autre base : listée', () => {
  for (const t of ['Honoraires de gestion travaux 2031', 'Honoraires de gestion sinistre 2031', 'Honoraires de location et trx', 'Honoraires de location, réfection peinture', 'Honoraires de location sinistre', 'Honoraires de location et réparation serrure', 'Honoraires de location remplacement chaudière', 'Honoraires de location (ravalemt)']) listee(dep(9900, t), /travaux|facture/);
  for (const t of ['TVA sur Honoraires travaux', 'T.V.A 20 % sur 450,00', 'TVA sur Honoraires de location', 'TVA sur divers', 'TVA sur Honoraires de gestion Avr 2031']) { const r = R({ 3: [dep(4410, 'Honoraires de gestion Mars 2031 (882 x 5%)'), dep(882, t)] }); complet(r); assert.equal(r.od.length, 1, t); assert.equal(r.ecartees.length, 1); } // inventé
});

test('copropriété ou taxe en banque dont le compte vient de sa règle : vue ; débit du gérant « à prouver » : jamais son acompte', () => {
  const u = U(-4321, '2031-02-10', { type: 'piece', regle: 'copro-stm', bien: 'montevrain' }), r = RM([dep(9120, 'Appel de fonds Mars 31')], { classement: [u] }); assert.match(r.od[0].lignes[0].raison, /payés aussi en banque/); assert.ok(F(r, M).raisons.some((x) => /copropriété/.test(x))); // inventé
  // lot regles-lues-1 : syndic en banque non déduit : la banque ne charge plus rien, la réserve tombe, l'appel du gérant reste compté une fois
  const b = RM([dep(9120, 'Appel de fonds Mars 31')], { classement: [U(-4321, '2031-02-10', { type: 'perso', regle: 'copro-mtv' })] }); assert.equal(b.od.length, 1); assert.deepEqual(jambes(b), jambes(r)); assert.doesNotMatch(b.od[0].lignes[0].raison, /payés aussi/); // inventé
  assert.match(une(dep(9120, 'Appel de fonds'), { classement: [U(-4321, '2031-02-10', { type: 'lmnp', regle: 'x', pcg: '614000' })] }).od[0].lignes[0].raison, /payés aussi/); // inventé
  const a = R({ 11: [rec(31000, '09/11/2031 de ZORGLUB acompte', { date: '2031-11-09' })] }, { classement: [U(-31000, '2031-11-09', { statut: 'a-prouver' })] }); assert.equal(complet(a).ecartees, 1); // inventé
});

test('encaissement du mois qui dit autre chose qu\'un nom : listé ; TVA plus grande que les honoraires, taxes de deux années : listées ; jeu vide non contrôlé', () => {
  for (const x of ['DEPOT DE GARANTIE', 'indemnité', 'Régularisation']) { const r = RM([me(600, 'LOYER DU 03/2031'), enc(600, `03/2031 ZORGLUB ${x}`)]); complet(r, M); assert.deepEqual(r.od, [], x); }
  const r = R({ 3: [dep(800, 'Honoraires de gestion Mars 2031'), dep(800, 'TVA sur Honoraires de gestion Mars 2031')] }); complet(r); assert.equal(r.od.length, 1); assert.match(raisons(r), /TVA/);
  assert.equal(complet(R({ 1: [dep(900, 'Taxe foncière 2031 payée par vos soins'), rec(900, 'Taxe foncière 2030 payée par vos soins')] })).ecartees, 2);
  assert.equal(F(ecrituresGerants(E({ ...an12(), lignes: [] }))).soldes.controle, 'non-controle');
});

// Lot GER-1 (23/12/2026) : écritures de fin d'année non lues = double compte possible, rien d'écrit (comme la conciergerie)
test('fin d\'année non lue (null, absente, illisible) : gérant refusé avec sa raison, rien d\'écrit ni listé ; liste vide : écrit comme avant', () => {
  const jeu = an12({ 3: [dep(2130, 'Assurance loyers impayés'), dep(98765, 'ZORGLUB - Chauffe eau')] }), j = () => jeu, bon = { compte: '614000', debit: 100, credit: 0 }; // inventé
  const avant = ecrituresGerants(E(j())); assert.equal(avant.od.length, 1); assert.equal(avant.ecartees.length, 1);
  assert.deepEqual(ecrituresGerants(E(j(), { od: [{ lignes: [bon] }] })).od, avant.od);
  const sans = E(j()); delete sans.od;
  for (const e of [sans, ...[null, undefined, {}, 'x', [null], [{}], [{ lignes: null }], [{ lignes: [bon] }, { lignes: [null] }], [{ lignes: [{ ...bon, compte: null }] }], [{ lignes: [{ ...bon, debit: '100' }] }], [{ lignes: [{ ...bon, debit: null }] }]].map((od) => E(j(), { od }))]) {
    const r = ecrituresGerants(e), f = F(r); assert.deepEqual([r.erreur, r.od, r.ecartees, f.etat, f.attendu], [undefined, [], [], 'refusee', null], JSON.stringify(e.od));
    assert.match(f.raisons.join(), /fin d'année non lues.*double compte possible/); assert.ok(f.causes.includes('comptes rendus du gérant non écrits'));
  }
  assert.deepEqual([F(ecrituresGerants(E(null, { od: null }))).etat, F(ecrituresGerants(E(null, { od: null }))).raisons], ['absente', ['jeu de faits absent']]);
});
