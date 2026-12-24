// Lot A77vg (24/12/2026, étape 77) : virement d'un gérant et part des lots hors location meublée, « reliés » quand le mois est payé.
// Un essai au moins par cas de docs/lancements/LOT-A77vg.json. Montants (centimes), dates et noms inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { AN, BIENS, GERANT, K, NU, RECAP, REGLE, X, annee, autre, mois, total } from './aide-gerant-paye.js';
import { ecrituresGerants } from '../compta/preuves/journal-gerants.js';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { partsReliees, virementsGerants } from '../compta/preuves/virements-gerants.js';

const req = createRequire(import.meta.url), LMNP = req('../config/journal-entites.json').lmnp, CLASSEMENT = req('../config/classement.json'), copie = (x) => JSON.parse(JSON.stringify(x));
const gerants = (b, x = {}) => ecrituresGerants({ an: AN, comptes: LMNP.intermediaires, exploitant: X, biensConnus: BIENS, biensQuotePart: [], jeux: { 'poulet-le-havre': null, [GERANT]: { cle: 'jM', valeur: b.lot }, [RECAP]: b.recap && { cle: 'jR', valeur: b.recap } }, od: [], classement: b.classement, banque: b.banque, lignesAvecPiece: [], ouvertures: [], textes: b.textes, ...x });
const journal = (b, od, lettres = [], x = {}) => journalLmnp({ an: AN, banque: b.banque, classement: b.classement, cfgClassement: CLASSEMENT, cfg: LMNP, od: [], ouvertures: [], biensConnus: BIENS, biensQuotePart: [], pieces: [], odPlateformes: od, lettres, ...x });
/** calcul entier : gérants, premier journal, virements retenus, second journal */
function calcul(o = {}, x = {}) {
  const b = annee(o), g = gerants(b, x.g); assert.equal(g.erreur, undefined); const j0 = journal(b, g.od); assert.equal(j0.erreur, undefined); if (x.j0) x.j0(j0);
  const v = virementsGerants(g.familles, j0), j = journal(b, partsReliees(g.od, v), v.map((y) => y.source)); assert.equal(j.erreur, undefined); return { b, g, j0, v, j };
}
const banque = (k) => `BRED|r|${k}`, statuts = (j, s) => j.ecritures.filter((e) => e.source === s).flatMap((e) => e.lignes.filter((l) => l.compte === K || l.compte === X).map((l) => l.statut));
/** ces mois-là restent à prouver, virement ET part ; tous les autres sont reliés, les deux */
function saufMois(c, ks) {
  assert.deepEqual(c.v.map((y) => y.source), Array.from({ length: 12 }, (_, i) => banque(i + 1)).filter((_, i) => !ks.includes(i + 1)).sort());
  for (let k = 1; k <= 12; k++) {
    const s = ks.includes(k) ? 'a-prouver' : 'reliee', part = statuts(c.j, `gerant-lots|${AN}|${banque(k)}#0`); assert.ok(statuts(c.j, banque(k)).every((y) => y === s), `virement ${k}`); if (part.length) assert.deepEqual(part, [s, s], `part ${k}`);
  }
}
const TOUS = Array.from({ length: 12 }, (_, i) => i + 1);

test('douze mois payés : virement et part reliés ensemble, sans raison ni cause ; montants, comptes, dates et soldes identiques ; rien d\'autre ne change', () => {
  const c = calcul(), nus = (j) => j.ecritures.map((e) => [e.source, e.date, e.journal, e.lignes.map((l) => [l.compte, l.debit, l.credit])]), soldes = (j) => Object.entries(j.balance).map(([k, y]) => [k, y.debit, y.credit, y.solde]); saufMois(c, []);
  assert.deepEqual(nus(c.j), nus(c.j0)); assert.deepEqual(soldes(c.j), soldes(c.j0));
  const de = (j) => j.ecritures.flatMap((e) => e.lignes.map((l) => [e.source, l.compte, l.statut])), change = de(c.j).filter((y, i) => y[2] !== de(c.j0)[i][2]); assert.equal(change.length, 36); assert.ok(change.every((y) => y[2] === 'reliee' && (y[0].startsWith('gerant-lots|') || y[0].startsWith('BRED|'))));
  for (const l of c.j.ecritures.filter((e) => e.source.startsWith('gerant-lots|')).flatMap((e) => e.lignes)) { assert.equal(l.raison || null, null); assert.deepEqual(l.causes || [], []); }
});

test('mois payé avec une ligne à réserve : virement et part reliés, la ligne à réserve et sa charge restent à prouver', () => {
  const c = calcul({ changer: (b) => { const h = b.lot.lignes.filter((l) => l.periode === mois(4) && l.classe === 'depense')[0]; h.libelle = `Nos honoraires de gestion 11/${AN - 1}`; } }); saufMois(c, []);
  const l = c.j.ecritures.filter((e) => e.source.startsWith('gerant|') && e.date.startsWith(mois(4)) && e.lignes.some((y) => y.statut === 'a-prouver')); assert.equal(l.length, 1); assert.ok(l[0].lignes.every((y) => y.statut === 'a-prouver'));
});

test('part négative : même règle, sens gardé ; part nulle : aucune écriture, virement relié si la page et la ligne du total sont connues', () => {
  const c = calcul({ nu: { 3: -1300, 5: 0 } }); saufMois(c, []); // inventé
  const p = c.j.ecritures.find((e) => e.source === `gerant-lots|${AN}|${banque(3)}#0`); assert.deepEqual(p.lignes.map((l) => [l.compte, l.debit, l.credit]), [[K, 0, 1300], [X, 1300, 0]]); // inventé
  assert.equal(c.v.find((y) => y.source === banque(5)).part, null); assert.ok(!c.j.ecritures.some((e) => e.source === `gerant-lots|${AN}|${banque(5)}#0`));
  saufMois(calcul({ nu: { 5: 0 }, changer: (b) => { b.textes = {}; } }), TOUS);
});

test('page et ligne du récapitulatif inconnues, document inconnu : virement et part à prouver', () => {
  saufMois(calcul({ changer: (b) => { b.textes = {}; } }), TOUS); saufMois(calcul({ changer: (b) => { b.recap.docs = []; } }), TOUS);
  const c = calcul({ changer: (b) => { const l = b.recap.lignes.find((y) => y.periode === mois(4) && y.classe === 'solde'); l.fait = l.fait.replace(/:o\d+:/, ':o1:'); } }); saufMois(c, [4]);
});

test('lot inconnu, récapitulatif faux, ligne du lot différente, centime d\'écart, deux virements possibles, mois sans compte rendu : à prouver', () => {
  const recap = (f) => ({ changer: (b) => { for (const l of b.recap.lignes) if (l.periode === mois(4)) f(l); } });
  for (const f of [(l) => { l.libelle = l.libelle.replace(NU, '00777'); }, (l) => { if (l.classe === 'solde') l.montant += 1; }, (l) => { if (l.classe === 'solde' || l.libelle.startsWith('00433')) l.montant += 1; }, (l) => { l.controlee = false; }]) saufMois(calcul(recap(f)), [4]);
  saufMois(calcul({ changer: (b) => { b.banque[3].montant += 1; b.classement[3].montant += 1; } }), [4]);
  const deux = calcul({ changer: (b) => { b.banque.push({ ...b.banque[3], rang: 90, date: `${mois(4)}-20` }); b.classement.push({ ...b.classement[3], id: `${banque(90)}#0`, date: `${mois(4)}-20` }); } }); assert.ok(!deux.v.some((y) => [banque(4), banque(90)].includes(y.source))); assert.equal(deux.v.length, 11);
});

test('virement rendu, même en janvier suivant, reprise ou ligne au nom du gérant à éclaircir : le mois ou l\'année à prouver', () => {
  const plus = (montant, date, libelle) => ({ changer: (b) => { b.banque.push({ ...b.banque[0], rang: 90, montant, date, libelle }); } });
  saufMois(calcul(plus(-total(4), `${mois(4)}-18`, 'RETOUR VIREMENT')), [4]); saufMois(calcul(plus(-total(12), `${AN + 1}-01-04`, 'RETOUR VIREMENT')), [12]);
  saufMois(calcul(plus(-500, `${mois(6)}-18`, 'REJET VIR IMMO BALTARD')), TOUS); saufMois(calcul(plus(500, `${mois(6)}-18`, 'VIR IMMO BALTARD')), TOUS); // inventé
});

test('part écrite, mois non payé (soldes qui ne se suivent pas) : part et virement à prouver, jamais l\'un sans l\'autre', () => {
  const c = calcul({ changer: (b) => { for (const l of b.lot.lignes.filter((y) => y.periode === mois(7) && y.classe === 'compte')) l.montant += 900; } }); saufMois(c, [6, 7]); // inventé
  for (const k of [6, 7]) assert.deepEqual(statuts(c.j, `gerant-lots|${AN}|${banque(k)}#0`), ['a-prouver', 'a-prouver']);
});

test('décembre versé en janvier suivant : rien à relier ; virement de janvier d\'un mois d\'avant, sans récapitulatif : toute l\'année à prouver', () => {
  const c = calcul({ changer: (b) => { b.banque[11].date = `${AN + 1}-01-16`; b.classement.splice(11, 1); } }); assert.ok(!c.v.some((y) => y.source === banque(12))); assert.equal(c.v.length, 11);
  saufMois(calcul({ changer: (b) => { b.banque.push({ ...b.banque[0], rang: 90, montant: 4321, date: `${mois(1)}-03` }); b.classement.push({ ...b.classement[0], id: `${banque(90)}#0`, montant: 4321, date: `${mois(1)}-03` }); } }), TOUS); // inventé
});

test('ligne découpée, en double, à deux contenus, classée autrement : virement et part à prouver ensemble', () => {
  const de = (b, f) => { const u = b.classement[3]; f(u, b); };
  for (const f of [(u, b) => { b.classement.push({ ...u, id: `${banque(4)}#1`, montant: 100, type: 'perso', regle: 'x' }); }, (u, b) => { b.classement.push({ ...u }); }, (_u, b) => { b.banque.push({ ...b.banque[3] }); }, (_u, b) => { b.banque.push({ ...b.banque[3], montant: 77 }); }, (u) => { u.pcg = '614000'; u.type = 'lmnp'; }]) { // inventé
    const c = calcul({ changer: (b) => de(b, f) }); assert.ok(!c.v.some((y) => y.source === banque(4)), String(f)); for (const s of [banque(4), `gerant-lots|${AN}|${banque(4)}#0`]) assert.ok(statuts(c.j, s).every((y) => y === 'a-prouver'), `${s} ${f}`);
  }
});

test('journal : ligne de banque avec une autre raison, à un autre compte, absente ou en double, part absente ou déjà d\'une autre raison : aucune des deux', () => {
  const s = banque(4), p = `gerant-lots|${AN}|${s}#0`, e = (j, x) => j.ecritures.find((y) => y.source === x);
  for (const f of [(j) => { e(j, s).lignes.find((l) => l.compte === K).raison = 'autre raison'; }, (j) => { e(j, s).lignes.find((l) => l.compte === K).compte = '471000'; }, (j) => { e(j, s).origine = 'od'; }, (j) => { e(j, s).source = 'z'; }, (j) => { j.ecritures.push(copie(e(j, s))); },
    (j) => { e(j, p).source = 'z'; }, (j) => { for (const l of e(j, p).lignes) l.raison += ' ; autre'; }, (j) => { j.ecritures.push(copie(e(j, p))); }]) { const c = calcul({}, { j0: f }); assert.ok(!c.v.some((y) => y.source === s), String(f)); assert.equal(c.v.length, 11); assert.deepEqual(statuts(c.j, p), ['a-prouver', 'a-prouver']); }
});

test('même virement rendu deux fois par les familles : jamais retenu ; entrées non modifiées', () => {
  const c = calcul(), avant = JSON.stringify([c.g, c.j0]), deux = c.g.familles.map((f) => (f.famille === GERANT ? { ...f, virements_payes: [...f.virements_payes, f.virements_payes[3]] } : f)); assert.equal(virementsGerants(deux, c.j0).length, 11); partsReliees(c.g.od, c.v); assert.equal(JSON.stringify([c.g, c.j0]), avant);
});

test('sans gérant, gérant sans récapitulatif, famille refusée, réponse illisible : aucun virement, lignes comme aujourd\'hui', () => {
  const sans = calcul({ changer: (b) => { b.recap = null; } }); assert.deepEqual(sans.v, []); const refusee = calcul({}, { g: { lignesAvecPiece: null } }); assert.equal(refusee.g.familles[0].virements_payes, undefined); assert.deepEqual(refusee.v, []);
  const c = calcul(); for (const [f, j] of [[null, c.j0], [[], c.j0], [[null], c.j0], [[{ virements_payes: 3 }], c.j0], [[{ virements_payes: [null] }], c.j0], [c.g.familles, null], [c.g.familles, { erreur: 'x' }]]) assert.deepEqual(virementsGerants(f, j), []);
  assert.deepEqual(partsReliees(c.g.od, []), c.g.od); assert.equal(c.g.familles[0].virements_payes.length, 12); assert.equal(autre(1) > 0 && REGLE.id, 'baltard');
});
