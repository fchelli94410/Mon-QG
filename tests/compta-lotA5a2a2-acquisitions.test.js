// Lot A-5a-2a2 (preuve « facture + paiement au centime »), action 23 (acquisitions de l'exercice, case 028/182) et ses corrections
// (A-5a-2a2b). Découpé de tests/compta-lotA5a2-acquisitions.test.js (lot A-5a-2a2b, MOYEN : fichiers ≤ 700 lignes). Données inventées :
// aucun montant, nom ni compte réel (dépôt public) ; chaque montant porte la marque « inventé ».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { acquisitionsLmnp, controlerAcquisitions, VERSION_ACQUISITIONS, lesBiens, vendeurAcquisition } from '../compta/preuves/acquisitions.js';

const CFG = createRequire(import.meta.url)('../config/fin-lmnp.json').acquisitions;
import { biens, fec, par, lignes, pieces, liens, b2, c2, f9, p9, L9, fec9, gf, forcer, unG, cG } from './aide-acquisitions.js';

// ── Lot A-5a-2a2 : preuve « facture + paiement au centime » (reprise du lot A-5a-2a, 2 GRAVE et MOYEN de sa 2e relecture fermés) ──

test('A-5a-2a2 (23) : facture + paiement au centime = prouvée ; contrôle conforme', () => {
  const r = acquisitionsLmnp(b2);
  const a = par(r, 'f1');
  assert.equal(a.statut, 'prouvee', a.raisons.join());
  assert.equal(a.piece, 'p1'); assert.deepEqual(a.paiement.lignes, ['L1']); assert.equal(a.bien, 'by');
  assert.deepEqual(c2(r), []);
  const c = r.comptes.find((/** @type {any} */ x) => x.compte === '218420');
  assert.equal(c.appli, 123456); assert.equal(c.egal, true); // inventé
  assert.ok(!('preuve-non-branchee' in CFG.raisons), 'raison du lot A-5a-2a1 retirée : la preuve est branchée');
});

test('A-5a-2a2 (23) : paiement différent, absent, crédit, autre bien, perso, 108, hors fenêtre', () => {
  const cas = [
    [{ ...lignes[0], montant: -123455 }, 'paiement-different'], // inventé
    [{ ...lignes[0], montant: 123456 }, 'paiement-non-debit'], // inventé
    [{ ...lignes[0], bien: 'bx' }, 'paiement-autre-bien'], [{ ...lignes[0], bien: undefined }, 'paiement-autre-bien'],
    [{ ...lignes[0], type: 'perso' }, 'paiement-non-lmnp'], [{ ...lignes[0], pcg: '108000' }, 'paiement-non-lmnp'],
    [{ ...lignes[0], date: '2025-12-20' }, 'paiement-hors-fenetre'],
  ];
  for (const [l, raison] of cas) {
    const a = par(acquisitionsLmnp({ ...b2, lignes: [l] }), 'f1');
    assert.equal(a.statut, 'a-prouver', raison); assert.ok(a.raisons.includes(raison), raison);
    assert.ok(c2(acquisitionsLmnp(b2), { lignes: [l] }).some((x) => x.startsWith('f1')), `contrôle : ${raison}`);
  }
  assert.ok(par(acquisitionsLmnp({ ...b2, liens: [] }), 'f1').raisons.includes('paiement-absent'));
  assert.ok(c2(acquisitionsLmnp(b2), { liens: [] }).some((x) => x.startsWith('f1')));
});

test('A-5a-2a2 (23) : jamais de lien par le montant seul ; devis seul ; facture non vérifiée, en double, partagée', () => {
  const v = par(acquisitionsLmnp({ ...b2, pieces: [{ ...pieces[0], date: '2025-03-04', vendeur: 'ZORGLUB TOTOR' }] }), 'f1'); // lot A23d : un autre jour, tous les mots restent exigés
  assert.ok(v.raisons.includes('facture-absente')); assert.equal(v.piece, null);
  assert.ok(par(acquisitionsLmnp(b2), 'f2').raisons.includes('piece-non-facture'));
  assert.ok(par(acquisitionsLmnp({ ...b2, pieces: [{ ...pieces[0], montant_verifie: false }] }), 'f1').raisons.includes('montant-non-verifie'));
  assert.ok(par(acquisitionsLmnp({ ...b2, pieces: [pieces[0], { ...pieces[0], cle: 'p1b' }] }), 'f1').raisons.includes('plusieurs-factures'));
  const part = acquisitionsLmnp({ ...b2, fec: [...fec, { ...fec[0], cle: 'f1x', ecriture: 'e1x' }] });
  assert.ok(par(part, 'f1').raisons.includes('facture-partagee')); assert.ok(par(part, 'f1x').raisons.includes('facture-partagee'));
  for (const date of ['', 'inconnue', null]) assert.ok(par(acquisitionsLmnp({ ...b2, pieces: [{ ...pieces[0], date }] }), 'f1').raisons.includes('facture-absente'), String(date));
  const faux = acquisitionsLmnp(b2); par(faux, 'f1').libelle = 'RENO VILLEQRS';
  assert.ok(c2(faux).some((x) => x.startsWith('f1')), 'contrôle : vendeur absent du libellé');
  assert.ok(c2(acquisitionsLmnp(b2), { pieces: [{ ...pieces[0], date: '2025-12-30' }] }).some((x) => x.startsWith('f1')), 'contrôle : facture hors fenêtre');
  assert.ok(c2(acquisitionsLmnp(b2), { pieces: [pieces[0], { ...pieces[0], cle: 'p1b' }] }).some((x) => x.startsWith('f1')), 'contrôle : deux factures possibles');
});

test('A-5a-2a2 (G1) : bien de la facture retenue absent et non nommé au libellé, ou inconnu = bien-inconnu ; jamais d\'un devis', () => {
  const e = { ...b2, fec: fec9, lignes: [...lignes, L9], liens: [...liens, { piece: 'p9', ligne: 'L9' }] };
  const ok = acquisitionsLmnp({ ...e, pieces: [...pieces, p9] });
  assert.equal(par(ok, 'f9').statut, 'prouvee', par(ok, 'f9').raisons.join()); assert.equal(par(ok, 'f9').bien, 'by');
  assert.deepEqual(c2(ok, { fec: fec9, pieces: [...pieces, p9], lignes: e.lignes, liens: e.liens }), []);
  const sans = acquisitionsLmnp({ ...e, pieces: [...pieces, { ...p9, bien: null }] });
  assert.equal(par(sans, 'f9').bien, null); assert.ok(par(sans, 'f9').raisons.includes('bien-inconnu'));
  // devis du même vendeur et même montant d'un bien : jamais la source du bien
  const devis = { ...p9, cle: 'p9d', type: 'devis', bien: 'by' };
  const d = acquisitionsLmnp({ ...e, pieces: [...pieces, { ...p9, bien: null }, devis] });
  assert.equal(par(d, 'f9').bien, null); assert.ok(par(d, 'f9').raisons.includes('bien-inconnu'));
  // bien de la facture inconnu, même si le libellé nomme un bien
  const inc = par(acquisitionsLmnp({ ...b2, pieces: [{ ...pieces[0], bien: 'Nullepartxyz' }] }), 'f1');
  assert.equal(inc.statut, 'a-prouver'); assert.ok(inc.raisons.includes('bien-inconnu'));
  // contrôle : « prouvee » au bien pris d'un devis, ou au bien inconnu de la facture
  const faux = forcer(sans, 'f9', { bien: 'by', piece: 'p9', paiement: { lignes: ['L9'], gerant: null } });
  assert.ok(c2(faux, { fec: fec9, pieces: [...pieces, { ...p9, bien: null }, devis], lignes: e.lignes, liens: e.liens }).some((x) => x.startsWith('f9')));
  assert.ok(c2(acquisitionsLmnp(b2), { pieces: [{ ...pieces[0], bien: 'Nullepartxyz' }] }).some((x) => x.startsWith('f1')));
});

test('A-5a-2a2 (G2) : une ligne de banque dans liens pour plus d\'une pièce (quelle qu\'elle soit) ne prouve rien, module ET contrôle', () => {
  const autre = [...liens, { piece: 'p-charge-quelconque', ligne: 'L1' }];
  const r = acquisitionsLmnp({ ...b2, liens: autre });
  assert.equal(par(r, 'f1').statut, 'a-prouver'); assert.ok(par(r, 'f1').raisons.includes('paiement-ligne-reutilisee'));
  assert.ok(c2(acquisitionsLmnp(b2), { liens: autre }).some((x) => x.startsWith('f1')), 'contrôle');
  const lst = [...liens, { piece: 'pz', lignes: ['Lz', 'L1'] }];
  assert.ok(par(acquisitionsLmnp({ ...b2, liens: lst }), 'f1').raisons.includes('paiement-ligne-reutilisee'));
  assert.ok(c2(acquisitionsLmnp(b2), { liens: lst }).some((x) => x.startsWith('f1')));
  const dbl = acquisitionsLmnp({ ...b2, lignes: [{ ...lignes[0], montant: -61728 }], liens: [{ piece: 'p1', lignes: ['L1', 'L1'] }] }); // inventé
  assert.ok(par(dbl, 'f1').raisons.includes('paiement-ligne-reutilisee'));
  // ligne déclarée aussi dans un acte
  const acte = { bien: 'bx', fichier: 'acte inventé', lu: true, valeur_acte: 2000000, part_terrain: { numerateur: 1, denominateur: 4 }, lignes: ['L1'] }; // inventé
  assert.ok(par(acquisitionsLmnp({ ...b2, actes: [acte] }), 'f1').raisons.includes('paiement-ligne-reutilisee'));
  assert.ok(c2(acquisitionsLmnp(b2), { actes: [acte] }).some((x) => x.startsWith('f1')));
});

test('A-5a-2a2 (M) : deux liens pour la même pièce = à prouver (jamais « le dernier gagne »)', () => {
  const deux = [...liens, { piece: 'p1', ligne: 'L1' }];
  const a = par(acquisitionsLmnp({ ...b2, liens: deux }), 'f1');
  assert.equal(a.statut, 'a-prouver'); assert.ok(a.raisons.includes('plusieurs-liens-paiement'));
  assert.ok(c2(acquisitionsLmnp(b2), { liens: deux }).some((x) => x.startsWith('f1')));
});

test('A-5a-2a2 (M) : fait de gérant : payé en entier au centime ; partagé par deux factures seulement si la somme = le paiement', () => {
  const g = (/** @type {string[]} */ faits) => ({ ligne: null, gerant: { source: 'g', faits, part: undefined } });
  const un = { ...b2, lignes: [], liens: [{ piece: 'p1', ...g(['k1']) }], lignesGerant: [gf('k1', 123456)] }; // inventé
  const a = par(acquisitionsLmnp(un), 'f1');
  assert.equal(a.statut, 'prouvee', a.raisons.join()); assert.equal(a.paiement.gerant, 'g');
  assert.deepEqual(c2(acquisitionsLmnp(un), { lignes: [], liens: un.liens, lignesGerant: un.lignesGerant }), []);
  assert.ok(par(acquisitionsLmnp({ ...un, lignesGerant: [] }), 'f1').raisons.includes('paiement-gerant-non-lu'));
  assert.ok(par(acquisitionsLmnp({ ...un, lignesGerant: [gf('k1', 1)] }), 'f1').raisons.includes('paiement-gerant-different')); // inventé
  assert.ok(par(acquisitionsLmnp({ ...un, liens: [{ piece: 'p1', ligne: null, gerant: { source: 'g', faits: ['k1'], part: 100 } }] }), 'f1').raisons.includes('paiement-absent')); // inventé
  // même fait sur deux factures : somme des factures = paiement du gérant au centime
  const deux = { ...un, fec: fec9, pieces: [...pieces, p9], liens: [{ piece: 'p1', ...g(['k1']) }, { piece: 'p9', ...g(['k1']) }] };
  const ok = acquisitionsLmnp({ ...deux, lignesGerant: [gf('k1', 246912)] }); // inventé
  for (const k of ['f1', 'f9']) assert.equal(par(ok, k).statut, 'prouvee', `${k} ${par(ok, k).raisons}`);
  assert.deepEqual(c2(ok, { fec: fec9, pieces: deux.pieces, lignes: [], liens: deux.liens, lignesGerant: [gf('k1', 246912)] }), []); // inventé
  const ko = acquisitionsLmnp({ ...deux, lignesGerant: [gf('k1', 123456)] }); // inventé
  for (const k of ['f1', 'f9']) { assert.equal(par(ko, k).statut, 'a-prouver', k); assert.ok(par(ko, k).raisons.includes('paiement-gerant-different'), k); }
  const faux = forcer(ko, 'f1', { piece: 'p1', paiement: { lignes: [], gerant: 'g' } });
  assert.ok(c2(faux, { fec: fec9, pieces: deux.pieces, lignes: [], liens: deux.liens, lignesGerant: [gf('k1', 123456)] }).some((x) => x.startsWith('f1'))); // inventé
  // même fait aussi pris par une pièce qui n'est pas une acquisition : sa somme compte
  const tiers = { cle: 'pc', domaine: 'lmnp', type: 'facture', vendeur: 'TIERS', date: '2025-03-06', montant: 100, montant_verifie: true, bien: 'by' }; // inventé
  const t = acquisitionsLmnp({ ...un, pieces: [...pieces, tiers], liens: [...un.liens, { piece: 'pc', ...g(['k1']) }] });
  assert.ok(par(t, 'f1').raisons.includes('paiement-gerant-different'));
});

test('A-5a-2a2 (M) : contrôle : quote-part non prouvée, ligne du FEC illisible (charge ou 108), apport ou transfert jamais « prouvee »', () => {
  const r = acquisitionsLmnp(b2);
  assert.ok(par(acquisitionsLmnp({ ...b2, quotePart: ['Villeqrs'] }), 'f1').raisons.includes('quote-part-a-prouver'));
  assert.ok(c2(r, { quotePart: ['by'] }).some((x) => x.startsWith('f1')), 'quote-part');
  assert.ok(c2(r, { quotePart: ['Nullepartxyz'] }).some((x) => x.startsWith('f1')), 'liste de quote-part illisible');
  for (const ill of [{ cle: 'fz', journal: 'AC', date: '2025-02-02', compte: '6140 00', libelle: 'X', debit: 100, credit: 0, ecriture: 'ez' }, // inventé
    { cle: 'fy', journal: 'AC', date: '2025-03-05', compte: '108000', libelle: 'X', debit: 0, credit: '12,00', ecriture: 'e1' }]) { // inventé
    const f = [...fec, ill];
    const a = par(acquisitionsLmnp({ ...b2, fec: f }), 'f1');
    assert.equal(a.statut, 'a-prouver', ill.cle); assert.ok(a.raisons.includes('fec-illisible'), ill.cle);
    assert.ok(c2(r, { fec: f }).some((x) => x.startsWith('f1')), `contrôle ${ill.cle}`);
  }
  const f108 = [...fec, { cle: 'fw', journal: 'AC', date: '2025-03-05', compte: '108000', libelle: 'X', debit: 0, credit: 5, ecriture: 'e1' }]; // inventé
  assert.ok(par(acquisitionsLmnp({ ...b2, fec: f108 }), 'f1').raisons.includes('apport-exploitant'));
  assert.ok(c2(r, { fec: f108 }).some((x) => x.startsWith('f1')), 'apport');
  assert.ok(c2(r, { fec: fec.map((l) => (l.cle === 'f1' ? { ...l, ecriture: null } : l)) }).some((x) => x.startsWith('f1')), 'écriture inconnue');
  assert.ok(c2(r, { journauxOuverture: [] }).some((x) => x.startsWith('f1')), 'journaux d\'ouverture inconnus');
  assert.ok(c2(r, { fec: null }).length > 0, 'prouvée sans FEC');
});

test('A-5a-2a2 (23) : terrain prouvé seulement avec l\'acte lu et son paiement ; achat avec facture mais 108 = apport', () => {
  const sans = fec.filter((l) => l.cle !== 'f7').map((l) => (l.ecriture === 'e5' ? { ...l, ecriture: `x${l.cle}` } : l));
  const acte = { bien: 'Bourgxyz', fichier: 'acte inventé', lu: true, valeur_acte: 2000000, part_terrain: { numerateur: 1, denominateur: 4 } }; // inventé
  const lt = { id: 'LT', date: '2025-01-02', montant: -2000000, pcg: '211400', type: 'lmnp', libelle: 'VIR NOTAIRE', bien: 'bx' }; // inventé
  const e = { ...b2, fec: sans, lignes: [...lignes, lt] };
  assert.ok(par(acquisitionsLmnp({ ...e, actes: [acte] }), 'f5').raisons.includes('terrain-paiement-absent'));
  const ok = acquisitionsLmnp({ ...e, actes: [{ ...acte, lignes: ['LT'] }] });
  assert.equal(par(ok, 'f5').statut, 'prouvee', par(ok, 'f5').raisons.join());
  assert.equal(par(ok, 'f5').plan.amortissable, false);
  assert.deepEqual(c2(ok, { fec: sans, lignes: e.lignes, actes: [{ ...acte, lignes: ['LT'] }] }).filter((x) => x.startsWith('f5')), []);
  assert.ok(c2(ok, { fec: sans, lignes: e.lignes, actes: [] }).some((x) => x.startsWith('f5')));
  assert.ok(par(acquisitionsLmnp({ ...e, actes: [{ ...acte, lignes: ['LT'] }], liens: [...liens, { piece: 'px', ligne: 'LT' }] }), 'f5').raisons.includes('paiement-ligne-reutilisee'));
  // achat avec facture et paiement, mais contrepartie 108 : toujours à prouver (apport)
  const f = [{ ...fec[0] }, { ...fec[1], compte: '108000' }];
  const a = par(acquisitionsLmnp({ ...b2, fec: f, lignes: [{ ...lignes[0], compte: undefined }] }), 'f1');
  // lot A-5a-4 : FEC sans 512, ligne de banque sans compte suivi lu : paiement par l'exploitant à prouver (tests/compta-lotA5a4-regles.test.js)
  assert.equal(a.statut, 'a-prouver'); assert.ok(a.raisons.includes('apport-paiement-a-prouver'));
});

test('A-5a-2a2 (23) : ligne de banque en immobilisation reliée à aucune acquisition prouvée ; remboursement jamais un achat', () => {
  const lb = [...lignes, { id: 'L2', date: '2025-05-01', montant: -4242, pcg: '218400', type: 'lmnp', libelle: 'CB TRUCMUCHE' }, // inventé
    { id: 'L3', date: '2025-05-01', montant: 4242, pcg: '213400', type: 'lmnp', libelle: 'REMB', bien: 'bx' }]; // inventé : autre bien, autre racine (acquisitions-11)
  const r = acquisitionsLmnp({ ...b2, lignes: lb });
  assert.deepEqual(par(r, 'L2').raisons, ['banque-non-reliee']); assert.equal(par(r, 'L2').montant, 4242); // inventé
  assert.ok(par(r, 'L3').raisons.includes('banque-credit-immobilisation')); assert.equal(par(r, 'L3').montant, -4242); // inventé
  assert.equal(par(r, 'L1'), undefined, 'ligne d\'une acquisition prouvée : pas relistée');
  const d = acquisitionsLmnp({ ...b2, lignes: [{ ...lignes[0], montant: -123455 }] }); // inventé
  assert.ok(par(d, 'L1'), 'la ligne au paiement différent reste listée');
  assert.deepEqual(c2(r, { lignes: lb }), []);
});


test('A-5a-2a2 (FAIBLE) : tout montant de ce fichier de test et de tests/aide-acquisitions.js porte la marque « inventé »', () => {
  for (const u of [new URL(import.meta.url), new URL('./aide-acquisitions.js', import.meta.url)]) {
    const t = readFileSync(u, 'utf8').split('\n');
    // nombres de 3 chiffres ou plus hors chaînes (les comptes et les dates sont des chaînes) et hors exercice (an) : montants
    const nombres = (/** @type {string} */ l) => /\b\d{3,}\b/.test(l.replace(/'(?:[^'\\]|\\.)*'/g, "''").replace(/\/\/.*$/, '').replace(/\ban: \d{4}\b|\.an, \d{4}\b/g, ''));
    const sans = t.map((l, i) => [i + 1, l]).filter(([, l]) => nombres(String(l)) && !/\/\/ inventé(\s*$| :)/.test(String(l)));
    assert.deepEqual(sans, [], u.pathname);
  }
});

// ---- Corrections de la 1re relecture du lot A-5a-2a2 (tests inventés, vus en échec avant le code) ----

test('A-5a-2a2 relecture (GRAVE 1) : paiement par gérant : fait contrôlé, dépense, débit, même bien, daté dans la fenêtre', () => {
  const ok = acquisitionsLmnp(unG);
  assert.equal(par(ok, 'f1').statut, 'prouvee', par(ok, 'f1').raisons.join());
  assert.deepEqual(cG(ok), []);
  const cas = [[{ controlee: false }, 'paiement-gerant-non-controle'], [{ controlee: undefined }, 'paiement-gerant-non-controle'],
    [{ classe: 'recette' }, 'paiement-gerant-non-controle'], [{ sens: 'credit' }, 'paiement-gerant-non-controle'],
    [{ bien: 'bx' }, 'paiement-autre-bien'], [{ bien: null }, 'paiement-autre-bien'],
    [{ date: '2025-12-20' }, 'paiement-hors-fenetre'], [{ date: 'inconnue' }, 'paiement-hors-fenetre']];
  for (const [champ, raison] of cas) {
    const lg = [{ ...gf('k1', 123456), ...champ }]; // inventé
    const a = par(acquisitionsLmnp({ ...unG, lignesGerant: lg }), 'f1');
    assert.equal(a.statut, 'a-prouver', raison); assert.ok(a.raisons.includes(raison), `${JSON.stringify(champ)} ${a.raisons}`);
    assert.ok(cG(ok, { lignesGerant: lg }).some((x) => x.startsWith('f1')), `contrôle ${raison}`);
  }
});

test('A-5a-2a2 relecture (GRAVE 2) : vendeur : tous les mots, sigles courts compris ; un nom de métier n\'est jamais distinctif', () => {
  const avec = (/** @type {string} */ vendeur, /** @type {string} */ libelle) => par(acquisitionsLmnp({ ...b2, pieces: [{ ...pieces[0], date: '2025-03-04', vendeur }], fec: fec.map((l) => (l.cle === 'f1' ? { ...l, libelle } : l)) }), 'f1');
  assert.equal(avec('ZORGLUB RENO SASU', 'ZORGLUB RENO VILLEQRS').statut, 'prouvee', 'forme juridique retirée');
  assert.ok(avec('AB ZORGLUB RENO', 'ZORGLUB RENO VILLEQRS').raisons.includes('facture-absente'), 'sigle court absent du libellé');
  assert.equal(avec('AB ZORGLUB RENO', 'AB ZORGLUB RENO VILLEQRS').statut, 'prouvee');
  for (const v of ['PLOMBERIE SERVICES', 'MEUBLE STORE', 'TAPISSERIE VILLEQRS', 'CUISINES AB', 'LITERIES']) {
    assert.ok(avec(v, `${v} VILLEQRS`).raisons.includes('facture-absente'), `${v} : aucun mot distinctif`);
  }
  // ecartsFec garde sa règle (fonction propre aux acquisitions)
  assert.ok(!readFileSync(new URL('../compta/preuves/ecarts.js', import.meta.url), 'utf8').includes('formes_juridiques'));
});

test('A-5a-2a2 relecture (GRAVE 3) : avoir du même vendeur dans la fenêtre = à prouver', () => {
  const av = { cle: 'pa', domaine: 'lmnp', type: 'avoir', vendeur: 'ZORGLUB RENO', date: '2025-03-20', montant: -10000, montant_verifie: true, bien: 'by' }; // inventé
  const r = acquisitionsLmnp({ ...b2, pieces: [...pieces, av] });
  assert.equal(par(r, 'f1').statut, 'a-prouver'); assert.ok(par(r, 'f1').raisons.includes('avoir-vendeur'));
  assert.ok(c2(acquisitionsLmnp(b2), { pieces: [...pieces, av] }).some((x) => x.startsWith('f1')));
  assert.ok(par(acquisitionsLmnp({ ...b2, pieces: [...pieces, { ...av, type: 'facture' }] }), 'f1').raisons.includes('avoir-vendeur'), 'montant négatif');
  assert.ok(par(acquisitionsLmnp({ ...b2, pieces: [...pieces, { ...av, date: null }] }), 'f1').raisons.includes('avoir-vendeur'), 'date illisible');
  assert.ok(par(acquisitionsLmnp({ ...b2, pieces: [...pieces, { ...av, domaine: 'perso' }] }), 'f1').raisons.includes('avoir-vendeur'), 'tout domaine');
  // lot A-5a-2a2b (FAIBLE) : hors de la fenêtre mais dans l'exercice = raison ; d'un autre exercice = rien
  assert.ok(par(acquisitionsLmnp({ ...b2, pieces: [...pieces, { ...av, date: '2025-11-30' }] }), 'f1').raisons.includes('avoir-hors-fenetre'), 'hors fenêtre, dans l\'exercice');
  assert.equal(par(acquisitionsLmnp({ ...b2, pieces: [...pieces, { ...av, date: '2026-06-30' }] }), 'f1').statut, 'prouvee', 'autre exercice');
  // acquisitions-11 (règle de prudence générale) : écarté seulement d'un autre bien lu, sans mot du vendeur
  assert.equal(par(acquisitionsLmnp({ ...b2, pieces: [...pieces, { ...av, vendeur: 'KRONKO', bien: 'bx' }] }), 'f1').statut, 'prouvee', 'autre vendeur, autre bien');
  assert.ok(par(acquisitionsLmnp({ ...b2, pieces: [...pieces, { ...av, vendeur: 'KRONKO' }] }), 'f1').raisons.includes('avoir-vendeur'), 'autre vendeur, même bien');
});

test('A-5a-2a2 relecture (MOYEN) : libellé qui nomme deux biens ; remboursement ; contre-passation ; lien banque ET gérant ; bien_du_dossier', () => {
  const deux = fec.map((l) => (l.cle === 'f1' ? { ...l, libelle: 'ZORGLUB RENO VILLEQRS BOURGXYZ' } : l));
  const a = par(acquisitionsLmnp({ ...b2, fec: deux }), 'f1');
  assert.equal(a.bien, null); assert.ok(a.raisons.includes('bien-inconnu'));
  const rb = [...lignes, { id: 'LR', date: '2025-04-20', montant: 123456, pcg: '467000', type: 'lmnp', libelle: 'REMB', bien: 'by' }]; // inventé
  assert.ok(par(acquisitionsLmnp({ ...b2, lignes: rb }), 'f1').raisons.includes('remboursement-possible'));
  assert.ok(c2(acquisitionsLmnp(b2), { lignes: rb }).some((x) => x.startsWith('f1')));
  const cp = [...fec, { cle: 'fcp', journal: 'OD', date: '2025-09-01', compte: '218400', libelle: 'ANNUL', debit: 0, credit: 123456, ecriture: 'ecp' }]; // inventé
  assert.ok(par(acquisitionsLmnp({ ...b2, fec: cp }), 'f1').raisons.includes('contre-passation-possible'));
  const amb = [{ piece: 'p1', ligne: 'L1', gerant: { source: 'g', faits: ['k1'] } }];
  const x = par(acquisitionsLmnp({ ...b2, liens: amb, lignesGerant: [gf('k1', 123456)] }), 'f1'); // inventé
  assert.equal(x.statut, 'a-prouver'); assert.ok(x.raisons.includes('paiement-lien-ambigu'));
  const e = { ...b2, fec: [...fec, f9], lignes: [...lignes, L9], liens: [...liens, { piece: 'p9', ligne: 'L9' }] };
  // lot A23d (décision du 22/12/2026) : bien absent de la facture = bien du dossier de rangement, dit par bien_source
  const d = par(acquisitionsLmnp({ ...e, pieces: [...pieces, { ...p9, bien: null, bien_du_dossier: 'by' }] }), 'f9');
  assert.equal(d.bien, 'by'); assert.equal(d.bien_source, 'dossier'); assert.ok(!d.raisons.includes('bien-inconnu'));
});

test('A-5a-2a2 relecture (FAIBLE) : entrées de même clé ; lignes de banque recalculées ; ligne de banque en double', () => {
  const r = acquisitionsLmnp(b2);
  assert.ok(c2(r, { pieces: [...pieces, pieces[1]] }).some((x) => x.includes('même clé')), 'pièce en double');
  assert.ok(c2(r, { lignes: [...lignes, lignes[0]] }).some((x) => x.includes('même clé')), 'ligne en double');
  assert.ok(cG(acquisitionsLmnp(unG), { lignesGerant: [gf('k1', 123456), gf('k1', 123456)] }).some((x) => x.includes('même clé')), 'fait en double'); // inventé
  const lb = [...lignes, { id: 'L2', date: '2025-05-01', montant: -4242, pcg: '218400', type: 'lmnp', libelle: 'CB TRUCMUCHE' }]; // inventé
  const rb = acquisitionsLmnp({ ...b2, lignes: lb });
  const f = structuredClone(rb); par(f, 'L2').montant = 1; par(f, 'L2').raisons = ['banque-credit-immobilisation'];
  assert.ok(c2(f, { lignes: lb }).some((x) => x.startsWith('L2')));
  const dbl = par(acquisitionsLmnp({ ...b2, lignes: [lignes[0], { ...lignes[0] }] }), 'f1');
  assert.equal(dbl.statut, 'a-prouver'); assert.ok(dbl.raisons.includes('banque-ligne-en-double'));
});

// ---- Lot A-5a-2a2b : corrections de la 2e relecture du lot A-5a-2a2 (tests inventés, vus en échec avant le code) ----
test('A-5a-2a2b (GRAVE 1) : groupe d\'un fait de gérant partagé : chaque pièce lmnp, dépense, montant > 0 vérifié, même bien', () => {
  const g = (/** @type {string[]} */ faits) => ({ ligne: null, gerant: { source: 'g', faits, part: undefined } });
  const deux = { ...unG, fec: fec9, pieces: [...pieces, p9], liens: [{ piece: 'p1', ...g(['k1']) }, { piece: 'p9', ...g(['k1']) }], lignesGerant: [gf('k1', 246912)] }; // inventé
  for (const k of ['f1', 'f9']) assert.equal(par(acquisitionsLmnp(deux), k).statut, 'prouvee', k);
  // la 2e pièce du groupe n'est pas une acquisition : devis, avoir, autre domaine, montant non vérifié ou négatif, autre bien
  const autre = { cle: 'pq', domaine: 'lmnp', type: 'facture', vendeur: 'QWIXX', date: '2025-03-06', montant: 123456, montant_verifie: true, bien: 'by' }; // inventé
  const cas = [[{ type: 'devis' }], [{ type: 'avoir' }], [{ domaine: 'perso' }], [{ montant_verifie: false }], [{ bien: 'bx' }], [{ bien: null }],
    [{ montant: -123456, type: 'avoir' }], [{ montant: 0 }]]; // inventé
  const ok = { ...unG, pieces: [...pieces, autre], liens: [{ piece: 'p1', ...g(['k1']) }, { piece: 'pq', ...g(['k1']) }], lignesGerant: [gf('k1', 246912)] }; // inventé
  assert.equal(par(acquisitionsLmnp(ok), 'f1').statut, 'prouvee', 'groupe sain');
  for (const [champ] of cas) {
    const m = champ.montant ?? 123456; // inventé
    const x = { ...ok, pieces: [...pieces, { ...autre, ...champ }], lignesGerant: [gf('k1', 123456 + m)] }; // inventé
    const a = par(acquisitionsLmnp(x), 'f1');
    assert.equal(a.statut, 'a-prouver', JSON.stringify(champ));
    assert.ok(a.raisons.includes('paiement-gerant-groupe-non-prouve'), `${JSON.stringify(champ)} ${a.raisons}`);
  }
});

test('A-5a-2a2b (GRAVE 2) : article ou mot vide jamais mot distinctif du vendeur ; tous les mots restent exigés', () => {
  const avec = (/** @type {string} */ vendeur, /** @type {string} */ libelle) => par(acquisitionsLmnp({ ...b2, pieces: [{ ...pieces[0], date: '2025-03-04', vendeur }], fec: fec.map((l) => (l.cle === 'f1' ? { ...l, libelle } : l)) }), 'f1');
  for (const v of ['LES PLUS', 'MON SUD', 'DES AUX', 'PLUS SUD MEUBLE', 'LE NORD']) assert.ok(avec(v, `${v} VILLEQRS`).raisons.includes('facture-absente'), `${v} : aucun mot distinctif`);
  assert.equal(avec('MON ZORGLUB', 'MON ZORGLUB VILLEQRS').statut, 'prouvee', 'mot distinctif hors mots vides');
  assert.ok(avec('MON ZORGLUB', 'ZORGLUB VILLEQRS').raisons.includes('facture-absente'), 'mot vide toujours exigé');
});

test('A-5a-2a2b (MOYEN) : avoir sans vendeur ou à nom plus long ; crédit FEC ou remboursement partiel du même vendeur ou compte', () => {
  const av = { cle: 'pa', domaine: 'lmnp', type: 'avoir', vendeur: 'ZORGLUB RENO FRANCE', date: '2025-03-20', montant: -10000, montant_verifie: true, bien: 'by' }; // inventé
  assert.ok(par(acquisitionsLmnp({ ...b2, pieces: [...pieces, av] }), 'f1').raisons.includes('avoir-vendeur'), 'nom plus long');
  assert.ok(par(acquisitionsLmnp({ ...b2, pieces: [...pieces, { ...av, vendeur: 'ZORGLUB' }] }), 'f1').raisons.includes('avoir-vendeur'), 'nom plus court');
  for (const v of [null, '', 'SARL', 'SERVICES']) {
    const a = par(acquisitionsLmnp({ ...b2, pieces: [...pieces, { ...av, vendeur: v }] }), 'f1');
    assert.equal(a.statut, 'a-prouver', String(v)); assert.ok(a.raisons.includes('avoir-vendeur-inconnu'), `${v} ${a.raisons}`);
  }
  assert.equal(par(acquisitionsLmnp({ ...b2, pieces: [...pieces, { ...av, vendeur: 'KRONKO', bien: 'bx' }] }), 'f1').statut, 'prouvee', 'autre vendeur, autre bien');
  // crédit FEC partiel : même compte ou vendeur dans le libellé
  const cp = (/** @type {any} */ x) => par(acquisitionsLmnp({ ...b2, fec: [...fec, { cle: 'fcp', journal: 'OD', date: '2025-09-01', debit: 0, credit: 1000, ecriture: 'ecp', ...x }] }), 'f1'); // inventé
  assert.ok(cp({ compte: '218420', libelle: 'ANNUL' }).raisons.includes('contre-passation-possible'), 'même compte');
  assert.ok(cp({ compte: '218400', libelle: 'AVOIR ZORGLUB RENO' }).raisons.includes('contre-passation-possible'), 'même vendeur');
  assert.ok(!cp({ compte: '213400', libelle: 'ANNUL KRONKO BOURGXYZ' }).raisons.includes('contre-passation-possible'), 'autre racine, autre vendeur, autre bien');
  assert.ok(cp({ compte: '218400', libelle: 'ANNUL KRONKO' }).raisons.includes('contre-passation-possible'), 'même racine 218, sans bien (acquisitions-11)');
  // remboursement bancaire partiel : même vendeur ou même compte
  const rb = (/** @type {any} */ x) => par(acquisitionsLmnp({ ...b2, lignes: [...lignes, { id: 'LR', date: '2025-04-20', montant: 5000, type: 'lmnp', bien: 'by', ...x }] }), 'f1'); // inventé
  assert.ok(rb({ pcg: '467000', libelle: 'REMB ZORGLUB RENO' }).raisons.includes('remboursement-possible'), 'même vendeur');
  assert.ok(rb({ pcg: '218420', libelle: 'REMB' }).raisons.includes('remboursement-possible'), 'même compte');
  assert.ok(!rb({ pcg: '467000', libelle: 'REMB KRONKO', bien: 'bx' }).raisons.includes('remboursement-possible'), 'autre vendeur, autre bien');
  assert.ok(c2(acquisitionsLmnp(b2), { pieces: [...pieces, av] }).some((x) => x.startsWith('f1')));
});

test('A-5a-2a2b (FAIBLE) : raison entree-illisible complète (toutes les entrées) ; pièce à accesseur = entree-illisible', () => {
  const t = CFG.raisons['entree-illisible'];
  for (const m of ['FEC', 'journaux', 'biens', 'quote-part', 'actes', 'pièces', 'liens', 'lignes de banque', 'faits des gérants']) assert.ok(t.includes(m), m);
  const piege = { ...pieces[0] }; Object.defineProperty(piege, 'montant', { get: () => 123456, enumerable: true }); // inventé
  assert.ok(acquisitionsLmnp({ ...b2, pieces: [piege] }).raisons.includes('entree-illisible'));
});

// ---- Lot A-5a-2a2b, correction de sa 1re relecture « non » (tests inventés, vus en échec avant le code) ----
/** b2 avec l'achat f1, sa facture p1 et son paiement L1 à d'autres dates @param {string} df date FEC @param {string} dp date facture @param {string} dl date paiement */
const dates = (df, dp, dl) => ({ ...b2, fec: fec.map((l) => (l.cle === 'f1' || l.cle === 'f1b' ? { ...l, date: df } : l)),
  pieces: [{ ...pieces[0], date: dp }, pieces[1]], lignes: [{ ...lignes[0], date: dl }] });

test('A-5a-2a2b relecture (GRAVE 1) : facture d\'un autre exercice que la ligne du FEC = facture-hors-exercice, jamais « prouvee »', () => {
  assert.equal(par(acquisitionsLmnp(dates('2025-01-10', '2025-01-05', '2025-01-12')), 'f1').statut, 'prouvee', 'même exercice');
  for (const [df, dp, dl] of [['2025-01-10', '2024-12-20', '2024-12-22'], ['2025-12-28', '2026-01-05', '2026-01-10']]) {
    const e = dates(df, dp, dl), a = par(acquisitionsLmnp(e), 'f1');
    assert.equal(a.statut, 'a-prouver', dp); assert.ok(a.raisons.includes('facture-hors-exercice'), `${dp} ${a.raisons}`);
    assert.ok(c2(forcer(acquisitionsLmnp(e), 'f1', {}), { fec: e.fec, pieces: e.pieces, lignes: e.lignes }).some((x) => x.startsWith('f1')), `contrôle ${dp}`);
  }
});

test('A-5a-2a2b relecture (GRAVE 2) : remboursement en banque (vendeur ou même compte) au-delà de 60 jours dans l\'exercice ; montant en texte', () => {
  const rb = (/** @type {any} */ x) => par(acquisitionsLmnp({ ...b2, lignes: [...lignes, { id: 'LR', date: '2025-11-20', type: 'lmnp', bien: 'by', montant: 5000, ...x }] }), 'f1'); // inventé
  for (const x of [{ pcg: '467000', libelle: 'REMB ZORGLUB RENO' }, { pcg: '218420', libelle: 'REMB' }, { pcg: '467000', libelle: 'REMB ZORGLUB RENO', montant: 123456 }, // inventé
    { pcg: '467000', libelle: 'REMB ZORGLUB RENO', montant: '5000' }]) { // inventé
    const a = rb(x); assert.equal(a.statut, 'a-prouver', JSON.stringify(x)); assert.ok(a.raisons.includes('remboursement-possible'), `${JSON.stringify(x)} ${a.raisons}`);
  }
  for (const m of ['50,00', '50.00', 'cinquante', null, undefined, 12.5]) {
    const a = rb({ pcg: '467000', libelle: 'REMB ZORGLUB RENO', montant: m });
    assert.ok(a.raisons.includes('remboursement-montant-illisible'), `${m} ${a.raisons}`);
  }
  assert.equal(rb({ pcg: '467000', libelle: 'REMB ZORGLUB RENO', date: '2026-06-20' }).statut, 'prouvee', 'autre exercice, hors fenêtre');
  assert.equal(rb({ pcg: '467000', libelle: 'REMB KRONKO', bien: 'bx' }).statut, 'prouvee', 'autre vendeur, autre compte, autre bien');
});

test('A-5a-2a2b relecture (GRAVE 3) : aucun mot de moins de 4 lettres ni aucun mot vide n\'est distinctif (vendeur ni bien)', () => {
  const exiges = ['tout', 'toute', 'tous', 'toutes', 'ce', 'cet', 'cette', 'ces', 'sous', 'sans', 'entre', 'vers', 'quel', 'quelle', 'chez', 'pour', 'par',
    'avec', 'dans', 'sur', 'son', 'sa', 'ses', 'notre', 'votre', 'leur'];
  for (const m of exiges) assert.ok(CFG.mots_vides_en_plus.includes(m) || ['pour', 'par', 'sur', 'avec', 'chez'].includes(m), `${m} absent de mots_vides_en_plus`);
  const B = lesBiens(biens);
  const courts = ['zog', 'ab', 'x', 'q2z', 'kli'];
  for (const m of [...new Set([...exiges, ...CFG.mots_vides_en_plus, ...courts])]) {
    const M = m.toUpperCase();
    assert.equal(vendeurAcquisition(M, `${M} VILLEQRS`, B), null, `vendeur ${M}`);
    assert.equal(lesBiens([{ id: 'bz', nom: M, nomCourt: M }]).duLibelle(`ACHAT ${M}`), null, `bien ${M}`);
  }
  const avec = (/** @type {string} */ vendeur) => par(acquisitionsLmnp({ ...b2, pieces: [{ ...pieces[0], date: '2025-03-04', vendeur }], fec: fec.map((l) => (l.cle === 'f1' ? { ...l, libelle: `${vendeur} VILLEQRS` } : l)) }), 'f1');
  for (const v of ['TOUT BOIS', 'CES MEUBLES', 'SOUS SOL', 'CETTE MAISON', 'ZOG', 'AB XY']) assert.ok(avec(v).raisons.includes('facture-absente'), v);
  assert.equal(avec('ZOG KLAPTRUM').statut, 'prouvee', 'mot court exigé, mot de 4 lettres ou plus distinctif');
});

test('A-5a-2a2b relecture (MOYEN) : double passage : charge au nom court du vendeur de la facture retenue', () => {
  const e = { ...b2, pieces: [{ ...pieces[0], vendeur: 'ZOG KLAPTRUM' }, pieces[1]], fec: [...fec.map((l) => (l.cle === 'f1' ? { ...l, libelle: 'ZOG KLAPTRUM VILLEQRS' } : l)),
    { cle: 'fz', journal: 'AC', date: '2025-03-07', compte: '606300', libelle: 'FACT ZOG', debit: 123456, credit: 0, ecriture: 'ez' }] }; // inventé
  const a = par(acquisitionsLmnp(e), 'f1');
  assert.equal(a.statut, 'a-prouver'); assert.ok(a.raisons.includes('double-passage-charge'), a.raisons.join());
  assert.ok(c2(forcer(acquisitionsLmnp(e), 'f1', {}), { fec: e.fec, pieces: e.pieces }).some((x) => x.startsWith('f1')));
});

test('A-5a-2a2b relecture (FAIBLE) : 2e facture illisible du même vendeur ; avoir de N+1 hors fenêtre ; accesseur qui lève', () => {
  for (const x of [{ date: null }, { date: '2025-13-40' }, { montant: '123456' }, { montant: '1234,56' }]) { // inventé
    const a = par(acquisitionsLmnp({ ...b2, pieces: [...pieces, { ...pieces[0], cle: 'p1x', ...x }] }), 'f1');
    assert.equal(a.statut, 'a-prouver', JSON.stringify(x)); assert.ok(a.raisons.includes('facture-similaire-illisible'), `${JSON.stringify(x)} ${a.raisons}`);
  }
  const av = { cle: 'pa', domaine: 'lmnp', type: 'avoir', vendeur: 'ZORGLUB RENO', date: '2026-01-30', montant: -10000, montant_verifie: true, bien: 'by' }; // inventé
  const dec = dates('2025-10-25', '2025-10-25', '2025-10-28'); // lot A23c : fenêtre close au 31/12 (fin le 27/12)
  assert.equal(par(acquisitionsLmnp(dec), 'f1').statut, 'prouvee');
  assert.ok(par(acquisitionsLmnp({ ...dec, pieces: [...dec.pieces, av] }), 'f1').raisons.includes('avoir-hors-fenetre'), 'avoir de janvier N+1');
  const e = { ...b2 }; Object.defineProperty(e, 'pieces', { get() { throw new Error('piège'); }, enumerable: true });
  assert.doesNotThrow(() => acquisitionsLmnp(e));
  assert.ok(acquisitionsLmnp(e).raisons.includes('entree-illisible'));
  assert.doesNotThrow(() => controlerAcquisitions(acquisitionsLmnp(b2), e));
  assert.ok(controlerAcquisitions(acquisitionsLmnp(b2), e).length);
});

test('A-5a-2a2b relecture (reports) : types de bien jamais distinctifs ; crédit 211 du bien compté dans la somme du terrain', () => {
  for (const t of ['studio', 'appartement', 'maison', 'terrain', 'parking', 'garage', 'cave', 'local', 'lot', 'villa', 'immeuble']) {
    assert.ok(CFG.types_bien.includes(t), t);
    assert.equal(lesBiens([{ id: 'bz', nom: t.toUpperCase(), nomCourt: t }]).duLibelle(`ACHAT ${t.toUpperCase()}`), null, t);
  }
  assert.equal(lesBiens([{ id: 'bz', nom: 'Studio Kerbleu' }]).duLibelle('ACHAT STUDIO KERBLEU'), 'bz');
  const sans = fec.filter((l) => l.cle !== 'f7').map((l) => (l.ecriture === 'e5' ? { ...l, ecriture: `x${l.cle}` } : l));
  const acte = { bien: 'Bourgxyz', fichier: 'acte inventé', lu: true, valeur_acte: 2000000, part_terrain: { numerateur: 1, denominateur: 4 } }; // inventé
  const cr = { cle: 'fcr', journal: 'OD', date: '2025-06-01', compte: '211400', libelle: 'REGUL TERRAIN BOURGXYZ', debit: 0, credit: 1000, ecriture: 'er' }; // inventé
  assert.ok(!par(acquisitionsLmnp({ ...b2, fec: sans, actes: [acte] }), 'f5').raisons.includes('terrain-ecart-acte'));
  assert.ok(par(acquisitionsLmnp({ ...b2, fec: [...sans, cr], actes: [acte] }), 'f5').raisons.includes('terrain-ecart-acte'), 'somme nette 499000 ≠ 500000'); // inventé
  assert.ok(par(acquisitionsLmnp({ ...b2, fec: [...sans, { ...cr, libelle: 'REGUL' }], actes: [acte] }), 'f5').raisons.includes('terrain-ligne-sans-bien'));
});
