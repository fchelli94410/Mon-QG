// Lot A77k (action 77, 23/12/2026) : part des lots hors location meublée dans les virements d'un gérant, du 467 vers le 108.
// Un test au moins par cas de docs/lancements/LOT-A77k.json. Libellés de forme réelle, noms et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { CONFIG_GERANTS, JEUX_LUS_GERANTS, ecrituresGerants } from '../compta/preuves/journal-gerants.js';
import { NON_CALCULEES, restesIntermediaires } from '../compta/preuves/journal-plateformes.js';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { VERSION_GERANT } from '../compta/faits/gerant.js';

const req = createRequire(import.meta.url), LMNP = req('../config/journal-entites.json').lmnp, G = req('../config/journal-gerants.json').gerants, AN = 2031;
const M = 'baltard-montevrain', D = 'poulet-le-havre', REC = G[M].recapitulatif, K = LMNP.intermediaires[M], X = LMNP.exploitant, [PARKING, NU] = REC.lots_hors_lmnp;
const BIENS = [{ id: 'montevrain', nom: 'Montévrain', type: 'bien' }];
const p2 = (k) => String(k).padStart(2, '0'), mois = (k) => `${AN}-${p2(k)}`, entete = { version_code: VERSION_GERANT, hors_section: 0, sans_sens: 0, hors_colonne: 0 };
const ligne = (fait, classe, m, libelle, periode, x = {}) => ({ fait, bien: 'montevrain', classe, sens: m < 0 ? 'debit' : 'credit', montant: Math.abs(m), libelle, date: null, periode, controlee: true, ...x });
/** lot A77cg : vraies clés de faits et document du jeu, comme en base */
const RANGS = new Map(), cleDe = (fait, s) => { if (!RANGS.has(fait)) RANGS.set(fait, RANGS.size); return `fait:gerant:${s.repeat(64)}:o${RANGS.get(fait)}:${VERSION_GERANT}`; };
const range = (v, s) => (v && Array.isArray(v.lignes) ? { docs: [{ id: `DOC-${s}`, doc: `doc:${s.repeat(64)}:${VERSION_GERANT}` }], ...v, lignes: v.lignes.map((l) => (l && typeof l.fait === 'string' ? { ...l, fait: cleDe(l.fait, s) } : l)) } : v);
const dite = (k) => `Récapitulatif du gérant ${p2(k)}/${AN}, Montévrain`;
const LOT = 57000, DEBUT = 41000; // inventé : net du lot loué meublé chaque mois, solde payé en décembre d'avant
const autres = (k) => [k % 2 ? 0 : -1300, 70000 + k]; // inventé
const total = (k) => LOT + autres(k)[0] + autres(k)[1];
/** douze comptes rendus du lot : le virement du mois d'avant est imprimé en tête */
function lot(extra = {}) {
  const lignes = [];
  for (let k = 1, avant = DEBUT; k <= 12; k++) {
    const p = mois(k), le = k === 1 ? `14/12/${AN - 1}` : `15/${p2(k - 1)}/${AN}`, plus = extra[k] || [], fin = LOT + plus.reduce((s, m) => s + m, 0);
    lignes.push(ligne(`s${k}`, 'compte', avant, '01 Solde de votre compte précédent', p), ligne(`v${k}`, 'compte', -avant, `02 REGLEMENT PAR VIREMENT DU ${le}`, p),
      { ...ligne(`m${k}`, 'memoire', 60000, `LOYER DU ${p2(k)}/${AN}`, p), sens: 'memoire', controlee: false }, ligne(`l${k}`, 'recette', 60000, `${p2(k)}/${AN} ZORGLUB Ada`, p), // inventé
      ligne(`h${k}`, 'depense', -3000, 'Nos honoraires de gestion', p), ...plus.map((m, i) => ligne(`e${k}-${i}`, 'depense', m, 'Facture zinc', p)), ligne(`f${k}`, 'solde', fin, 'Soit à votre crédit la somme de', p)); // inventé
    avant = fin;
  }
  return { ...entete, a_prouver: [], lignes };
}
const recapDuMois = (k, net = LOT, a = autres(k)) => [ligne(`r${k}a`, 'lots', net, `${REC.lot} 1 rue Zorglub 00999`, mois(k)), ligne(`r${k}b`, 'lots', a[0], `${PARKING} 1 rue Zorglub`, mois(k)), ligne(`r${k}c`, 'lots', a[1], `${NU} 1 rue Zorglub`, mois(k)), ligne(`r${k}t`, 'solde', net + a[0] + a[1], 'Soit à vous devoir la somme de', mois(k))];
const recap = (changer = (_k, ls) => ls, x = {}) => ({ ...entete, a_prouver: [], lignes: Array.from({ length: 12 }, (_, i) => changer(i + 1, recapDuMois(i + 1))).flat(), ...x });
const V = (montant, date, i, x = {}) => ({ statut: 'classee', id: `BRED|r|${i}#0`, compte: 'BRED', montant, date, type: 'intermediaire', regle: 'baltard', journal_ok: true, pcg: null, bien: null, ...x });
const virements = () => Array.from({ length: 12 }, (_, i) => V(total(i + 1), `${mois(i + 1)}-16`, i + 1));
const E = (o = {}) => ({ an: AN, comptes: LMNP.intermediaires, exploitant: X, biensConnus: BIENS, biensQuotePart: [], jeux: { [D]: null, [M]: { cle: 'jM', valeur: range(o.lot || lot(), 'a') }, [REC.jeu]: o.recap === null ? null : { cle: 'jR', valeur: range(o.recap || recap(), 'b') } }, od: [], classement: o.vs || virements(), banque: [], lignesAvecPiece: [], ouvertures: [], ...o.e });
function calcul(o = {}) {
  const e = E(o), r = ecrituresGerants(e); assert.equal(r.erreur, undefined); const f = r.familles.find((x) => x.famille === M), parts = r.od.filter((x) => x.source.startsWith('gerant-lots|'));
  for (const x of r.od) assert.equal(x.lignes.reduce((s, l) => s + l.debit - l.credit, 0), 0);
  const solde = (c) => r.od.flatMap((x) => x.lignes).filter((l) => l.compte === c).reduce((s, l) => s + l.debit - l.credit, 0) - (c === K ? e.classement.filter((u) => u.regle === 'baltard' && u.statut === 'classee').reduce((s, u) => s + u.montant, 0) : 0);
  return { r, f, parts, a: f.autres_lots, solde467: solde(K), reste: restesIntermediaires({ [M]: K }, { [K]: { solde: solde(K) } }, r.familles)[0] };
}
const raisons = (c) => c.a.restes.map((x) => x.raison).join(' | ');
/** un mois refusé : les onze autres sont écrits, solde attendu non calculé, cause dite */
function refuse(o, motif, k = 4) {
  const c = calcul(o); assert.match(raisons(c), motif); assert.ok(!c.parts.some((x) => x.piece === dite(k))); assert.equal(c.parts.length, 11); assert.equal(c.f.attendu, null); assert.equal(c.reste.egal, null); assert.ok(c.f.causes.some((x) => /part des lots hors location meublée/.test(x)));
  assert.ok(c.f.raisons.includes('virements du gérant et récapitulatifs non tous rapprochés')); return c;
}
const auMois = (k0, f) => recap((k, ls) => (k === k0 ? f(ls) : ls));

test('douze virements rapprochés : 467 au débit, 108 au crédit, à la date de banque ; solde du 467 = attendu ; ouverture réglée l\'an d\'avant', () => {
  const c = calcul(), part = (k) => autres(k)[0] + autres(k)[1]; assert.equal(c.parts.length, 12); assert.deepEqual([c.a.recapitulatifs, c.a.virements, c.a.rapproches, c.a.ecrites, c.a.restes, c.a.chaine], [12, 12, 12, 12, [], []]);
  const x = c.parts.find((o) => o.piece === dite(4)); assert.deepEqual(x.lignes.map((l) => [l.compte, l.debit, l.credit, l.statut]), [[K, part(4), 0, 'a-prouver'], [X, 0, part(4), 'a-prouver']]); assert.equal(x.date, `${mois(4)}-16`); assert.equal(x.statut, 'a-prouver');
  assert.equal(c.a.montant, virements().reduce((s, u) => s + u.montant, 0) - 12 * LOT); assert.equal(c.a.dernier_sans_suite, mois(12)); assert.equal(c.solde467, 0); assert.deepEqual([c.f.attendu, c.reste.egal], [0, true]); assert.ok(!c.f.causes.some((y) => /ouverture/.test(y)));
});

test('lignes listées : le 467 garde leur montant, égal à l\'attendu, avec sa cause', () => {
  const l = lot({ 5: [-2500] }), c = calcul({ lot: l, recap: auMois(5, () => recapDuMois(5, LOT - 2500)), vs: virements().map((u, i) => (i === 4 ? { ...u, montant: u.montant - 2500 } : u)) }); // inventé
  assert.equal(c.solde467, 2500); assert.deepEqual([c.f.attendu, c.reste.egal], [2500, true]); assert.ok(c.reste.causes.includes('lignes du compte rendu listées, non écrites')); // inventé
});

test('part manquante, en double ou de sens inversé : « égal » devient faux', () => {
  const c = calcul(), p = c.a.montant / 12; for (const ecart of [-p, p, -2 * p]) assert.equal(restesIntermediaires({ [M]: K }, { [K]: { solde: c.solde467 + ecart } }, c.r.familles)[0].egal, false);
});

test('part négative : 108 au débit ; part nulle : aucune écriture, virement rapproché', () => {
  const avec = (a) => calcul({ recap: auMois(3, () => recapDuMois(3, LOT, a)), vs: virements().map((u, i) => (i === 2 ? { ...u, montant: LOT + a[0] + a[1] } : u)) });
  let c = avec([-900, 0]); const x = c.parts.find((o) => o.piece === dite(3)); assert.deepEqual(x.lignes.map((l) => [l.compte, l.debit, l.credit]), [[K, 0, 900], [X, 900, 0]]); assert.equal(c.reste.egal, true); // inventé
  c = avec([0, 0]); assert.equal(c.parts.length, 11); assert.equal(c.a.rapproches, 12); assert.equal(c.reste.egal, true);
});

test('deux récapitulatifs de même total : chacun dans sa fenêtre ; deux candidats dans la même : rien d\'écrit pour eux', () => {
  const pareil = (k0, ref) => auMois(k0, () => recapDuMois(k0, LOT, autres(ref))), vs = (k0, ref, le = `${mois(k0)}-16`) => virements().map((u, i) => (i === k0 - 1 ? { ...u, montant: total(ref), date: le } : u));
  assert.equal(calcul({ recap: pareil(12, 10), vs: vs(12, 10) }).reste.egal, true);
  const c = calcul({ recap: pareil(11, 10), vs: vs(11, 10, `${mois(11)}-10`) }); assert.match(raisons(c), /plusieurs virements ou récapitulatifs possibles/); assert.equal(c.parts.length, 10); assert.equal(c.f.attendu, null);
});

test('virement sans récapitulatif égal, un centime d\'écart, hors fenêtre, récapitulatif sans virement : listés', () => {
  for (const f of [(u) => ({ ...u, montant: u.montant + 1 }), (u) => ({ ...u, date: `${mois(3)}-31` }), (u) => ({ ...u, date: `${mois(5)}-16` })]) { const c = refuse({ vs: virements().map((u, i) => (i === 3 ? f(u) : u)) }, /aucun virement égal/); assert.match(raisons(c), /sans récapitulatif rapproché/); }
  assert.equal(calcul({ vs: virements().map((u, i) => (i === 3 ? { ...u, date: `${mois(5)}-15` } : u)) }).parts.length, 12);
  refuse({ vs: virements().slice(0, 11) }, /aucun virement égal/, 12);
});

test('ligne du lot absente, en double, ou numéro lu seulement dans l\'adresse : rien pour ce mois', () => {
  for (const f of [(ls) => ls.slice(1), (ls) => [ls[0], ...ls], (ls) => [{ ...ls[0], libelle: `rue Zorglub ${REC.lot}` }, ...ls.slice(1)], (ls) => [{ ...ls[0], libelle: `${REC.lot}7 rue Zorglub` }, ...ls.slice(1)]]) refuse({ recap: auMois(4, f) }, /ligne du lot loué meublé absente ou en double/);
});

test('ligne du lot différente de son compte rendu, ou compte rendu du mois absent : rien pour ce mois', () => {
  refuse({ recap: auMois(4, () => recapDuMois(4, LOT + 100, [autres(4)[0] - 100, autres(4)[1]])) }, /différente du solde de fin/);
  const l = lot(); refuse({ lot: { ...l, lignes: l.lignes.filter((x) => x.periode !== mois(4)) } }, /compte rendu du lot absent/);
});

test('total différent de la somme, ligne non contrôlée, montant non entier, sens non lu, classe inconnue, deux totaux : rien pour ce mois', () => {
  const change = (i, x) => (ls) => ls.map((l, j) => (j === i ? { ...l, ...x } : l));
  for (const [f, motif] of [[change(2, { montant: 5 }), /total différent/], [change(1, { controlee: false }), /à prouver/], [change(1, { montant: 1.5 }), /non lu/], [change(1, { sens: null }), /non lu/], [change(1, { classe: 'divers' }), /nature inconnue/], [(ls) => [...ls, ls[3]], /total viré absent ou en double/], [(ls) => ls.slice(0, 3), /total viré absent ou en double/]]) refuse({ recap: auMois(4, f) }, motif);
});

test('lot inconnu, en double ou sans numéro : jamais supposé privé', () => {
  for (const lib of ['00777 1 rue Zorglub', `${PARKING} 1 rue Zorglub`, 'rue Zorglub']) refuse({ recap: auMois(4, (ls) => [...ls.slice(0, 2), { ...ls[2], libelle: lib }, ls[3]]) }, /lot inconnu, en double ou numéro non lu/);
});

test('virement imprimé le mois suivant différent de la part du lot : mois dit, solde attendu non calculé', () => {
  const l = lot(), c = calcul({ lot: { ...l, lignes: l.lignes.map((x) => (x.fait === 'v5' ? { ...x, montant: x.montant - 1 } : x.fait === 's5' ? { ...x, montant: x.montant - 1 } : x)) } });
  assert.deepEqual(c.a.chaine, [mois(4)]); assert.equal(c.f.attendu, null);
});

test('un seul défaut restant empêche « égal » : virement en trop, règlement partiel, lot dont un mois ne suit pas l\'autre, mois hors de l\'exercice', () => {
  let c = calcul({ vs: [...virements(), V(DEBUT, `${mois(1)}-03`, 98)] }); assert.equal(c.parts.length, 12); assert.match(raisons(c), /sans récapitulatif rapproché/); assert.deepEqual([c.f.attendu, c.reste.egal], [null, null]);
  c = calcul({ vs: [...virements(), V(777, `${mois(2)}-03`, 96, { statut: 'a-prouver' })] }); assert.equal(c.a.virements, 13); assert.equal(c.parts.length, 12); assert.match(raisons(c), /sans récapitulatif rapproché/); assert.deepEqual([c.f.attendu, c.reste.egal], [null, null]); // inventé
  c = calcul({ vs: [...virements(), V(total(4), `${mois(4)}-20`, 95, { statut: 'a-prouver', regle: 'autre-regle' })] }); assert.equal(c.a.virements, 12); assert.equal(c.reste.egal, true);
  // règlement partiel du mois 4 : reste reporté, soldes imprimés justes, récapitulatif du mois 5 avec le report
  const l = lot(), p5 = l.lignes.map((x) => (x.fait === 'v5' ? { ...x, montant: x.montant - 1000 } : x.fait === 'f5' ? { ...x, montant: x.montant + 1000 } : ['s6', 'v6'].includes(x.fait) ? { ...x, montant: x.montant + 1000 } : x)); // inventé
  c = calcul({ lot: { ...l, lignes: p5 }, recap: auMois(5, () => recapDuMois(5, LOT + 1000)), vs: virements().map((u, i) => (i === 4 ? { ...u, montant: u.montant + 1000 } : u)) }); // inventé
  assert.equal(c.f.soldes.controle, 'egal'); assert.deepEqual(c.a.restes, []); assert.deepEqual(c.a.chaine, [mois(4)]); assert.deepEqual([c.f.attendu, c.reste.egal], [null, null]);
  // le mois 7 repart d'un autre solde que celui du mois 6 : chaque mois est juste seul, la suite ne l'est pas
  c = calcul({ lot: { ...l, lignes: l.lignes.flatMap((x) => (x.fait === 's7' ? [{ ...x, montant: x.montant + 700 }] : x.fait === 'h7' ? [x, ligne('z7', 'depense', -700, 'Facture zinc', mois(7))] : [x])) } }); // inventé
  assert.deepEqual(c.a.restes, []); assert.deepEqual([c.f.attendu, c.reste.egal], [null, null]); assert.ok(c.f.causes.some((x) => /non suivis/.test(x)));
  c = calcul({ recap: { ...recap(), lignes: [...recap().lignes, ...recapDuMois(1).map((x) => ({ ...x, periode: `${AN + 1}-01` }))] } }); assert.match(raisons(c), /hors de l'exercice/); assert.equal(c.parts.length, 12); assert.equal(c.f.attendu, null);
});

test('acompte du propriétaire avec un récapitulatif : au 467 par la banque, jamais une part ; solde attendu juste', () => {
  const l = lot(), plus = l.lignes.flatMap((x) => (x.fait === 'h6' ? [x, ligne('a6', 'depense', 8000, `10/06/${AN} de ZORGLUB acompte`, mois(6), { date: `${mois(6)}-10` })] : [x.fait === 'f6' ? { ...x, montant: x.montant + 8000 } : ['s7', 'v7'].includes(x.fait) ? { ...x, montant: x.montant + 8000 } : x])); // inventé
  const c = calcul({ lot: { ...l, lignes: plus }, recap: auMois(6, () => recapDuMois(6, LOT + 8000)), vs: [...virements().map((u, i) => (i === 5 ? { ...u, montant: u.montant + 8000 } : u)), V(-8000, `${mois(6)}-10`, 97)] }); // inventé
  assert.equal(c.f.deja_au_467, 1); assert.deepEqual([c.a.virements, c.parts.length, c.a.restes], [12, 12, []]); assert.equal(c.solde467, 0); assert.deepEqual([c.f.attendu, c.reste.egal], [0, true]);
});

test('ligne à prouver d\'un mois, année en cours : les autres mois sont écrits, solde attendu non calculé', () => {
  refuse({ recap: recap(undefined, { a_prouver: [{ doc: 'x', periode: mois(4), raison: 'solde imprimé différent' }] }) }, /récapitulatif à prouver/);
  const r = recap(undefined, { a_prouver: [{ doc: null, periode: mois(12), raison: 'mois absent' }] }), c = calcul({ recap: { ...r, lignes: r.lignes.filter((x) => x.periode !== mois(12)) }, vs: virements().slice(0, 11) }); assert.equal(c.parts.length, 11); assert.deepEqual(c.a.restes, []); assert.equal(c.f.attendu, null);
});

test('jeu absent, illisible, d\'une autre version, hors section, ou à prouver sans mois : aucune part, dit ; le reste du lot reste écrit', () => {
  for (const [x, motif] of [[null, /absent/], [{ lignes: 3 }, /illisible/], [recap(undefined, { version_code: 'z' }), /version/], [recap(undefined, { hors_section: 1 }), /hors section/], [recap(undefined, { sans_sens: 1 }), /sans sens/], [recap(undefined, { hors_colonne: undefined }), /hors colonne/], [recap(undefined, { a_prouver: [{ doc: 'x' }] }), /sans mois lu/]]) {
    const c = calcul({ recap: x }); assert.match(c.a.refus, motif); assert.deepEqual(c.parts, []); assert.equal(c.f.ecrites, 24); assert.equal(c.f.attendu, null);
  }
  const c = calcul({ e: { exploitant: undefined } }); assert.match(c.a.refus, /exploitant/); assert.deepEqual(c.parts, []);
});

test('virement non classé ou à prouver, acompte du propriétaire : jamais rapproché ; famille refusée : aucune part', () => {
  refuse({ vs: virements().map((u, i) => (i === 3 ? { ...u, statut: 'a-prouver' } : u)) }, /virement à prouver/); refuse({ vs: virements().map((u, i) => (i === 3 ? { ...u, journal_ok: false } : u)) }, /virement à prouver/);
  refuse({ vs: [...virements(), V(total(4), `${mois(4)}-20`, 99, { statut: 'a-prouver' })] }, /plusieurs virements/);
  const c = calcul({ e: { lignesAvecPiece: null } }); assert.equal(c.f.etat, 'refusee'); assert.deepEqual(c.r.od, []);
});

test('ouverture : solde de janvier non réglé l\'an d\'avant, 467 déjà repris ou à-nouveaux absents : solde attendu non calculé, jamais « égal »', () => {
  const l = lot(), sans = { ...l, lignes: l.lignes.map((x) => (x.fait === 'v1' ? { ...x, libelle: `02 REGLEMENT PAR VIREMENT DU 05/01/${AN}` } : x)) };
  for (const [o, motif] of [[{ lot: sans }, /ouverture à reprendre/], [{ e: { ouvertures: [{ compte: K, debit: DEBUT, credit: 0 }] } }, /ouverture du compte du gérant à vérifier/], [{ e: { ouvertures: null } }, /ouverture du compte du gérant à vérifier/]]) { const c = calcul(o); assert.equal(c.parts.length, 12); assert.equal(c.reste.egal, null); assert.ok(c.f.causes.some((x) => motif.test(x)), String(motif)); }
});

test('journal : aucune part refusée, débit = crédit, produits et charges inchangés, 467 soldé, FEC sans écart nouveau', () => {
  const vs = virements(), banque = vs.map((u, i) => ({ compte: 'BRED', releve: 'r', rang: i + 1, date: u.date, montant: u.montant, libelle: 'VIR IMMO BALTARD' })), e = E({ e: { banque } }), base = { an: AN, banque, classement: vs, cfgClassement: req('../config/classement.json'), cfg: LMNP, od: [], ouvertures: [], biensConnus: BIENS, biensQuotePart: [], pieces: [] };
  const od = ecrituresGerants(e).od, avec = journalLmnp({ ...base, odPlateformes: od }), sans = journalLmnp({ ...base, odPlateformes: od.filter((x) => !x.source.startsWith('gerant-lots|')) });
  assert.equal(avec.erreur, undefined); assert.equal(avec.controles.equilibre, true); assert.ok(!avec.raisons.some((x) => x.code === 'ecritures-refusees')); assert.equal(avec.ecritures.length, sans.ecritures.length + 12);
  const PG = LMNP.journal_intermediaires; assert.ok(od.length > 12); for (const o of od) assert.deepEqual([o.journal, o.journalLib], [PG.code, PG.lib], o.source); // lot A77n : gérant et parts des lots au journal PG
  assert.deepEqual(avec.listes.refusees, []); for (const x of avec.ecritures.filter((y) => od.some((o) => o.source === y.source))) assert.deepEqual([x.journal, x.journalLib], [PG.code, PG.lib]);
  const solde = (j, c) => (j.balance[c] ? j.balance[c].solde : 0), part = vs.reduce((s, u) => s + u.montant, 0) - 12 * LOT; assert.equal(solde(avec, K), 0); assert.equal(solde(sans, K), -part); assert.equal(solde(avec, X), solde(sans, X) - part);
  for (const c of Object.keys(avec.balance)) if (c !== K && c !== X) assert.equal(solde(avec, c), solde(sans, c), c);
});

test('configuration : jeu du récapitulatif lu et compté dans l\'empreinte ; gérant d\'un seul lot inchangé ; plus rien à calculer sur les lots', () => {
  assert.deepEqual([...JEUX_LUS_GERANTS], [M, D, REC.jeu]); assert.ok(CONFIG_GERANTS[1].some((s) => s.id === REC.jeu)); assert.equal(G[D].recapitulatif, undefined); assert.equal(G[D].autres_lots, false); assert.ok(REC._source); assert.ok(!REC.lots_hors_lmnp.includes(REC.lot)); assert.equal(REC.delai_jours, req('../config/intermediaires.json').sources.find((s) => s.id === REC.jeu).banque.apresJours);
  assert.ok(!NON_CALCULEES.some((x) => /lots/.test(x)));
});
