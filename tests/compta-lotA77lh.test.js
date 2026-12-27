// Lot A77lh (24/12/2026, étape 77) : gérant sans récapitulatif, virements imprimés reliés à la banque et honoraires des mois soldés.
// Un essai au moins par cas de docs/lancements/LOT-A77lh.json. Montants (centimes), dates et noms inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { AN, BIENS, GERANT, HON, K, LOYER, X, annee, mois } from './aide-gerant-solde.js';
import { ecrituresGerants } from '../compta/preuves/journal-gerants.js';
import { dernierMoisSolde, honorairesJustes, tvaJuste, virementsRelies } from '../compta/preuves/journal-gerants-solde.js';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { partsReliees, virementsGerants } from '../compta/preuves/virements-gerants.js';

const req = createRequire(import.meta.url), LMNP = req('../config/journal-entites.json').lmnp, CLASSEMENT = req('../config/classement.json');
const gerants = (b, x = {}) => ecrituresGerants({ an: AN, comptes: LMNP.intermediaires, exploitant: X, biensConnus: BIENS, biensQuotePart: [], jeux: { [GERANT]: { cle: 'jH', valeur: b.jeu } }, od: [], classement: b.classement, banque: b.banque, lignesAvecPiece: [], ouvertures: [], textes: {}, ...x });
const journal = (b, od, lettres = []) => journalLmnp({ an: AN, banque: b.banque, classement: b.classement, cfgClassement: CLASSEMENT, cfg: LMNP, od: [], ouvertures: [], biensConnus: BIENS, biensQuotePart: [], pieces: [], odPlateformes: od, lettres });
/** calcul entier : gérant, premier journal, virements retenus, second journal */
function calcul(o = {}, x = {}) {
  const b = annee(o), g = gerants(b, x); assert.equal(g.erreur, undefined); const j0 = journal(b, g.od); assert.equal(j0.erreur, undefined);
  const v = virementsGerants(g.familles, j0), j = journal(b, partsReliees(g.od, v), v.map((y) => y.source)); assert.equal(j.erreur, undefined); return { b, g, j0, v, j };
}
const famille = (c) => c.g.familles.find((f) => f.famille === GERANT), rangs = (c) => c.v.map((y) => Number(y.source.split('|')[2])).sort((a, z) => a - z);
/** mois dont les honoraires, et ceux dont la TVA, sont reliés */
const relies = (c, quoi) => c.j.ecritures.filter((e) => e.source.startsWith('gerant|') && e.lib.endsWith(`: ${quoi}`) && e.lignes.every((l) => l.statut === 'reliee')).map((e) => Number(e.date.slice(5, 7))).sort((a, z) => a - z);
const honoraires = (c, attendus) => { assert.deepEqual(relies(c, 'gestion'), attendus); assert.deepEqual(relies(c, 'TVA sur honoraires'), attendus); };
const ligne = (b, k, f) => b.jeu.lignes.find((l) => l.periode === mois(k) && f(l)), gestion = (b, k) => ligne(b, k, (l) => /Honoraires/.test(l.libelle) && !/TVA/.test(l.libelle)), laTva = (b, k) => ligne(b, k, (l) => /TVA/.test(l.libelle)), imprime = (b, k) => ligne(b, k, (l) => /Virement/.test(l.libelle));
const TOUS = [1, 2, 3, 4, 5, 6, 7, 8], SIX = [1, 2, 3, 4, 5, 6]; // huit lignes de banque ; mois soldés jusqu'en juin

test('virements imprimés, acompte du propriétaire et honoraires des mois soldés : reliés ; montants, comptes, dates et soldes identiques ; rien d\'autre ne change', () => {
  const c = calcul(); assert.equal(famille(c).soldes.controle, 'egal'); assert.deepEqual(rangs(c), TOUS); honoraires(c, SIX);
  const nus = (j) => j.ecritures.map((e) => [e.source, e.date, e.journal, e.lignes.map((l) => [l.compte, l.debit, l.credit])]), soldes = (j) => Object.entries(j.balance).map(([k, y]) => [k, y.debit, y.credit, y.solde]); assert.deepEqual(nus(c.j), nus(c.j0)); assert.deepEqual(soldes(c.j), soldes(c.j0));
  const autres = c.j.ecritures.filter((e) => e.source.startsWith('gerant|') && !/gestion$|honoraires$/.test(e.lib)); assert.equal(autres.length, 12); assert.ok(autres.every((e) => e.lignes.every((l) => l.statut === 'a-prouver' && /virement à rapprocher/.test(l.raison))));
  for (const l of c.g.od.filter((o) => o.statut === 'reliee').flatMap((o) => o.lignes)) { assert.equal(l.raison, null); assert.equal('causes' in l, false); }
  { const ouv = c.g.od.filter((o) => o.source.startsWith('gerant-ouverture|')); assert.equal(ouv.length, 1); assert.ok(!famille(c).causes.includes('ouverture à reprendre des à-nouveaux')); } // lot d6-ouverture-havre-2 : ouverture au niveau du document
  assert.ok(c.g.od.every((o) => o.piece_ref.page === null)); // document connu, page et ligne non lues
});

test('règlement du solde de l\'année d\'avant : relié ; solde du 1er janvier ni nul ni réglé : aucun mois soldé, virements imprimés reliables ; 1er janvier à zéro : soldé', () => {
  const c = calcul({ changer: (b) => { b.jeu.lignes.splice(b.jeu.lignes.indexOf(imprime(b, 1)), 1); } }); assert.deepEqual(rangs(c), []); // solde qui ne suit plus : rien
  const debuts = new Map([[mois(1), 510], [mois(2), 700], [mois(3), 0]]), r = { imprime: { periode: mois(2), date: `${mois(2)}-02` }, ligne: { montant: 700, date: `${mois(2)}-03` } }, e = { debuts, imprimes: [r.imprime], gerant: [r.ligne], relies: [r] }; // inventé
  assert.equal(dernierMoisSolde(e), null); debuts.set(mois(1), 0); assert.equal(dernierMoisSolde(e), mois(1)); assert.equal(dernierMoisSolde({ ...e, debuts: new Map() }), null);
  assert.equal(dernierMoisSolde({ ...e, relies: [] }), null); // aucun virement : un solde nul seul ne prouve rien (mars commence à 0)
  const n = { ...r, ligne: { ...r.ligne, montant: -700 } }; assert.equal(dernierMoisSolde({ ...e, debuts: new Map([[mois(1), 0], [mois(2), -700]]), gerant: [n.ligne], relies: [n] }), null); // solde débiteur comblé par le propriétaire : pas un mois soldé
  honoraires(calcul({ debut: 0 }), SIX);
  const autre = (x) => { const y = { imprime: { ...r.imprime, ...x.imprime }, ligne: { ...r.ligne, ...x.ligne } }; return dernierMoisSolde({ debuts: new Map([[mois(1), 0], [mois(2), 700], [mois(3), 200]]), imprimes: [y.imprime], gerant: [y.ligne], relies: [y] }); }; // inventé
  assert.equal(autre({}), mois(1)); assert.equal(autre({ ligne: { montant: 650 } }), null); assert.equal(autre({ imprime: { periode: mois(4) } }), null); // solde payé en partie, ou virement égal d'un autre mois
  const jour = { imprime: { periode: mois(2), date: r.imprime.date }, ligne: { montant: 5, date: r.ligne.date } }, nue = { debuts: new Map([[mois(1), 0], [mois(2), 700]]), relies: [r] }; // inventé
  assert.equal(dernierMoisSolde({ ...nue, imprimes: [r.imprime, jour.imprime], gerant: [r.ligne] }), null); assert.equal(dernierMoisSolde({ ...nue, imprimes: [r.imprime], gerant: [r.ligne, jour.ligne] }), null); // virement du même jour resté sans son pendant
});

test('deux virements du même montant à moins de dix jours, sur le papier ou en banque : aucun des deux, et compte non soldé à partir de là', () => {
  const banque = calcul({ changer: (b) => { b.banque.push({ ...b.banque[4], rang: 90 }); b.classement.push({ ...b.classement[4], id: 'LCL|r|90#0' }); } }); assert.deepEqual(rangs(banque), TOUS.filter((r) => r !== 5)); honoraires(banque, [1, 2, 3]);
  const imprimes = [1, 2].map((n) => ({ controlee: true, sens: 'debit', montant: 900, date: `${mois(5)}-0${n}`, periode: mois(5) })), u = { id: 'LCL|r|1#0', compte: 'LCL', journal_ok: true, montant: 900, date: `${mois(5)}-03` }, l = { compte: 'LCL', releve: 'r', rang: 1, montant: 900, date: u.date }; // inventé
  const e = { imprimes, gerant: [u], suivantes: [], classement: [u], banque: [l], documente: () => true }; assert.deepEqual(virementsRelies(e), []); assert.equal(virementsRelies({ ...e, imprimes: [imprimes[0]] }).length, 1);
});

test('un centime d\'écart, onze jours d\'écart, sens contraire, date non lue, ligne non contrôlée : à prouver, et compte non soldé à partir de là', () => {
  const change = (f) => ({ changer: (b) => { f(b.banque[4]); f(b.classement[4]); } });
  for (const f of [(u) => { u.montant += 1; }, (u) => { u.date = `${mois(5)}-23`; }]) { const c = calcul(change(f)); assert.deepEqual(rangs(c), TOUS.filter((r) => r !== 5)); honoraires(c, [1, 2, 3]); }
  assert.deepEqual(rangs(calcul(change((u) => { u.date = `${mois(5)}-22`; }))), TOUS); // dix jours
  const nue = calcul({ changer: (b) => { imprime(b, 5).date = null; } }); assert.deepEqual(rangs(nue), TOUS.filter((r) => r !== 5)); honoraires(nue, []); // date inconnue : peut-être avant tous les autres
  const l = { controlee: true, sens: 'debit', montant: 900, date: `${mois(5)}-02` }, u = { id: 'LCL|r|1#0', compte: 'LCL', journal_ok: true, montant: 900, date: `${mois(5)}-03` }, e = { imprimes: [l], gerant: [u], suivantes: [], classement: [u], banque: [{ compte: 'LCL', releve: 'r', rang: 1, montant: 900, date: u.date }], documente: () => true }; // inventé
  assert.equal(virementsRelies(e).length, 1); for (const x of [{ ...l, sens: 'credit' }, { ...l, controlee: false }, { ...l, montant: 'x' }, { ...l, date: '31/02' }]) assert.deepEqual(virementsRelies({ ...e, imprimes: [x] }), []);
});

test('règlement de juillet inférieur au solde de juin : les mois soldés s\'arrêtent en mars', () => {
  const c = calcul({ manque: 1000 }); // inventé
  assert.equal(famille(c).soldes.controle, 'egal'); assert.deepEqual(rangs(c), TOUS); honoraires(c, [1, 2, 3]);
});

test('virement qui solde un mois mais que le journal garde à prouver (non vérifié, découpé, date ou compte du classement différents) : le mois n\'est pas soldé', () => {
  for (const f of [(u) => { u.journal_ok = false; }, (u) => { u.id = u.id.replace('#0', '#1'); }, (u) => { u.date = `${mois(Number(u.date.slice(5, 7)))}-04`; }, (u) => { u.compte = 'SG'; }]) for (const [n, attendus] of [[6, [1, 2, 3]], [3, []]]) {
    const c = calcul({ changer: (b) => { f(b.classement[n]); } }); assert.ok(!rangs(c).includes(n + 1), `${n} ${f}`); honoraires(c, attendus);
  }
});

test('virement de fin décembre, deux lignes de banque possibles, l\'une après la clôture : aucune reliée', () => {
  const plus = (date) => ({ changer: (b) => { b.banque.push({ ...b.banque[4], rang: 90, date }); } }), c = calcul(plus(`${AN + 1}-01-04`)); assert.deepEqual(rangs(c), TOUS); // loin : aucun effet
  const l = { controlee: true, sens: 'debit', montant: 900, date: `${mois(12)}-30`, periode: mois(12) }, u = { id: 'LCL|r|1#0', compte: 'LCL', journal_ok: true, montant: 900, date: `${mois(12)}-31` }, e = { imprimes: [l], gerant: [u], suivantes: [], classement: [u], banque: [{ compte: 'LCL', releve: 'r', rang: 1, montant: 900, date: u.date }], documente: () => true }; // inventé
  assert.equal(virementsRelies(e).length, 1); assert.deepEqual(virementsRelies({ ...e, suivantes: [{ montant: 900, date: `${AN + 1}-01-04` }] }), []); assert.equal(virementsRelies({ ...e, suivantes: [{ montant: 900, date: `${AN + 1}-01-20` }] }).length, 1);
});

test('virement rendu dans les 45 jours, sur un autre compte aussi : à prouver, compte non soldé à partir de là ; après : pas vu', () => {
  const plus = (date) => ({ changer: (b) => { b.banque.push({ compte: 'SG', releve: 'z', rang: 1, montant: -b.banque[4].montant, date, libelle: 'RETOUR' }); } });
  const c = calcul(plus(`${mois(6)}-27`)); assert.deepEqual(rangs(c), TOUS.filter((r) => r !== 5)); honoraires(c, [1, 2, 3]); assert.deepEqual(rangs(calcul(plus(`${mois(6)}-28`))), TOUS);
  assert.deepEqual(rangs(calcul(plus(`${mois(5)}-10`))), TOUS); // avant le virement : pas un retour
});

test('virement du gérant en banque, non imprimé : reste à prouver, aucun mois soldé à partir de là', () => {
  const c = calcul({ changer: (b) => { const x = { montant: 777, date: `${mois(5)}-04` }; b.banque.push({ ...b.banque[4], ...x, rang: 90 }); b.classement.push({ ...b.classement[4], ...x, id: 'LCL|r|90#0' }); } }); assert.deepEqual(rangs(c), TOUS); honoraires(c, [1, 2, 3]); // inventé
});

test('ligne de banque au nom du gérant non classée, douteuse ou absente du classement : rien n\'est relié', () => {
  for (const f of [(b) => { b.classement[4].statut = 'a-trancher'; }, (b) => { b.classement.splice(4, 1); }, (b) => { b.classement[4].type = 'perso'; b.classement[4].regle = 'x'; }]) { const c = calcul({ changer: f }); assert.deepEqual(famille(c).virements_payes, [], String(f)); honoraires(c, []); }
  assert.deepEqual(rangs(calcul({ changer: (b) => { b.banque.push({ ...b.banque[0], rang: 90, montant: 5, date: `${AN + 1}-01-04` }); } })), TOUS); // exercice suivant : pas à éclaircir ici
});

test('compte rendu absent, solde qui ne suit pas, ligne de compte inconnue, jeu à prouver : rien n\'est relié', () => {
  for (const f of [(b) => { b.jeu.lignes = b.jeu.lignes.filter((l) => l.periode !== mois(8)); }, (b) => { ligne(b, 8, (l) => l.classe === 'report').montant += 1; }, (b) => { ligne(b, 8, (l) => /IMMEUBLE/.test(l.libelle)).libelle = 'Avance'; }, (b) => { b.jeu.a_prouver.push('x'); }, (b) => { b.jeu.hors_colonne = 1; }, (b) => { b.jeu.sans_sens = 1; }, (b) => { b.jeu.hors_section = 1; }]) {
    const c = calcul({ changer: f }); assert.deepEqual(famille(c).virements_payes || [], [], String(f)); honoraires(c, []);
  }
});

test('ligne de banque découpée ou en double : à prouver, compte non soldé à partir de là', () => {
  for (const f of [(b) => { b.classement.push({ ...b.classement[4], id: 'LCL|r|5#1', montant: 100, type: 'perso', regle: 'x' }); }, (b) => { b.banque.push({ ...b.banque[4] }); }]) { const c = calcul({ changer: f }); assert.ok(!rangs(c).includes(5), String(f)); honoraires(c, [1, 2, 3]); } // inventé
});

test('deux honoraires de gestion le même mois, honoraires au crédit : à prouver', () => {
  const deux = calcul({ changer: (b) => { const g = gestion(b, 5); b.jeu.lignes.splice(b.jeu.lignes.indexOf(g), 0, { ...g, fait: g.fait.replace(/:o\d+:/, ':o9001:') }, ligneRendue(g)); } }); honoraires(deux, [1, 2, 3, 4, 6]);
  assert.equal(honorairesJustes({ ...gestion(annee(), 5), sens: 'credit' }, LOYER), false); assert.equal(tvaJuste({ ...laTva(annee(), 5), sens: 'credit' }, HON), false);
});
/** même somme au crédit, d'une nature non lue, pour que le solde imprimé tienne */
const ligneRendue = (g) => ({ ...g, fait: g.fait.replace(/:o\d+:/, ':o9002:'), sens: 'credit', libelle: 'ZORGLUB' });

test('honoraires : base, taux, montant, mois, année et libellé lus ; demi-centime vers le haut ; TVA au centime', () => {
  const b = annee(), l = gestion(b, 5), dit = (libelle, x = {}, r = LOYER) => honorairesJustes({ ...l, libelle, ...x }, r); assert.equal(dit(l.libelle), true);
  assert.equal(dit(l.libelle, {}, LOYER + 1), false); for (const m of [HON - 1, HON + 1]) assert.equal(dit(l.libelle, { montant: m }), false);
  for (const t of [`Honoraires de gestion Mai ${AN}`, `Honoraires de gestion Juin ${AN} (613,7 x 5%)`, `Honoraires de gestion Mai ${AN - 1} (613,7 x 5%)`, `Honoraires de gestion Mai ${AN} (613,7 x 6%)`, `Honoraires de gestion Mai ${AN} (613,6 x 5%)`, `Honoraires de gestion Jui ${AN} (613,7 x 5%)`, `Honoraires de gestion Ma ${AN} (613,7 x 5%)`, `Honoraires de gestion Zor ${AN} (613,7 x 5%)`, `Honoraires de gestion Mai ${AN} (613,7 x 5%) et divers`, `Honoraires de gestion Mai ${AN} (0 x 5%)`, null]) assert.equal(dit(t), false, String(t));
  for (const t of [`Honoraires de gestion mai ${AN} (613,70 x 5,00 %)`, `28/05/${AN} HONORAIRES DE GESTION MAI ${AN} (613.7 x 5%)`]) assert.equal(dit(t), true, t);
  assert.equal(honorairesJustes({ ...l, periode: mois(8), libelle: `Honoraires de gestion Août ${AN} (1 013,7 x 5%)`, montant: 5069 }, 101370), true); // inventé
  assert.equal(tvaJuste(laTva(b, 5), HON), true); for (const m of [613, 615]) assert.equal(tvaJuste({ ...laTva(b, 5), montant: m }, HON), false);
});

test('honoraires faux dans un mois soldé : eux et leur TVA à prouver ; TVA fausse : elle seule à prouver', () => {
  const c = calcul({ changer: (b) => { gestion(b, 5).libelle = `Honoraires de gestion Mai ${AN} (600 x 5%)`; laTva(b, 5).libelle = `TVA sur Honoraires de gestion Mai ${AN}`; } }); honoraires(c, [1, 2, 3, 4, 6]);
  const t = calcul({ changer: (b) => { const l = laTva(b, 5), i = b.jeu.lignes.indexOf(l); l.montant -= 1; b.jeu.lignes.splice(i + 1, 0, { ...l, fait: l.fait.replace(/:o\d+:/, ':o9003:'), montant: 1, libelle: 'ZORGLUB' }); } }); assert.deepEqual([relies(t, 'gestion'), relies(t, 'TVA sur honoraires')], [SIX, [1, 2, 3, 4, 6]]);
});

test('part privée à répartir : honoraires à prouver, virements reliés ; document inconnu : rien ; même fait en double : à prouver', () => {
  const p = calcul({}, { biensQuotePart: ['lehavre'] }); assert.deepEqual(rangs(p), TOUS); honoraires(p, []);
  const d = calcul({ changer: (b) => { b.jeu.docs = []; } }); assert.deepEqual(rangs(d), []); honoraires(d, []);
  const f = calcul({ changer: (b) => { imprime(b, 5).fait = imprime(b, 6).fait; } }); assert.deepEqual(rangs(f), TOUS.filter((r) => ![5, 6].includes(r))); honoraires(f, [1, 2, 3]);
});

test('réponse illisible, classement ou banque absents, personne sans gérant : aucune ligne reliée, jamais une exception', () => {
  for (const x of [{ classement: null }, { banque: null }, { lignesAvecPiece: null }, { jeux: {} }, { jeux: { [GERANT]: { cle: 'j', valeur: 3 } } }]) { const g = gerants(annee(), x); assert.equal(g.erreur, undefined); assert.ok(g.familles.every((f) => !(f.virements_payes || []).length)); assert.ok(g.od.every((o) => o.statut === 'a-prouver')); }
  assert.ok(calcul().j.ecritures.some((e) => e.lignes.some((l) => l.compte === K && l.statut === 'reliee')));
});
