// Lot A23d (action 23, étape 23) : reconnaître la facture d'un achat et son paiement par le gérant. Fiche : docs/lancements/LOT-A23d.json.
// Données inventées : aucun montant, nom ni compte réel (dépôt public) ; chaque montant porte la marque « inventé ».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acquisitionsLmnp } from '../compta/preuves/acquisitions.js';
import { moisHorsFenetre } from '../compta/preuves/acquisitions-outils.js';
import { relierGerants } from '../compta/preuves/gerants.js';
import { par, b2, c2, cG, unG, gf, fec, pieces, liens, biens } from './aide-acquisitions.js';

const un = (/** @type {any} */ piece, /** @type {any} */ o = {}) => par(acquisitionsLmnp({ ...b2, pieces: [{ ...pieces[0], ...piece }], ...o }), 'f1');
const libelle = (/** @type {string} */ x) => ({ fec: fec.map((l) => (l.ecriture === 'e1' ? { ...l, libelle: x } : l)) });

test('A23d règle 1 : même jour, même centime, un mot distinctif du vendeur = facture reconnue ; un autre jour = tous les mots', () => {
  const v = { vendeur: 'ZORGLUB PEINTURE & RENOVATION NORD' };
  const a = un(v, libelle('ZORGLUB PLAQUE VILLEQRS'));
  assert.equal(a.piece, 'p1'); assert.ok(!a.raisons.includes('facture-absente'));
  for (const date of ['2025-03-04', '2025-03-06']) assert.ok(un({ ...v, date }, libelle('ZORGLUB PLAQUE VILLEQRS')).raisons.includes('facture-absente'), date);
  assert.ok(un({ ...v, montant: 123455 }, libelle('ZORGLUB PLAQUE VILLEQRS')).raisons.includes('facture-absente'), 'un centime'); // inventé
});

test('A23d règle 1 : mot de métier, mot vide, nom de bien ou morceau de mot = non reconnue ; deux factures du même jour = à prouver', () => {
  for (const [vendeur, lib] of [['TOTOR PEINTURE', 'KRONKO PEINTURE VILLEQRS'], ['LES TOTOR', 'LES KRONKO VILLEQRS'], ['TOTOR VILLEQRS', 'KRONKO VILLEQRS'], ['ZORG TOTOR', 'ZORGLUB VILLEQRS']]) {
    assert.ok(un({ vendeur }, libelle(lib)).raisons.includes('facture-absente'), `${vendeur} / ${lib}`);
  }
  const deux = [{ ...pieces[0], vendeur: 'ZORGLUB NORD' }, { ...pieces[0], cle: 'p1b', vendeur: 'ZORGLUB SUD' }];
  assert.ok(par(acquisitionsLmnp({ ...b2, pieces: deux, ...libelle('ZORGLUB PLAQUE VILLEQRS') }), 'f1').raisons.includes('plusieurs-factures'));
});

test('A23d règle 2 : bien du dossier de rangement ; un bien écrit gagne ; un bien écrit inconnu reste inconnu ; un autre bien au libellé écarte la facture', () => {
  const sansBien = libelle('ZORGLUB RENO');
  const a = un({ bien: null, bien_du_dossier: 'by' }, sansBien);
  assert.equal(a.bien, 'by'); assert.equal(a.bien_source, 'dossier'); assert.equal(a.statut, 'prouvee', a.raisons.join());
  const b = un({ bien: 'by', bien_du_dossier: 'bx' }, sansBien);
  assert.equal(b.bien, 'by'); assert.ok(!('bien_source' in b));
  const c = un({ bien: 'Nullepartxyz', bien_du_dossier: 'by' }, sansBien);
  assert.equal(c.bien, null); assert.ok(c.raisons.includes('bien-inconnu'));
  assert.ok(un({ bien: null, bien_du_dossier: 'bx' }).raisons.includes('facture-absente'), 'libellé VILLEQRS, dossier bx');
  assert.equal(un({ bien: null, bien_du_dossier: 'Commun' }).bien, 'by', 'dossier sans bien : libellé seul');
  assert.ok(!('bien_source' in un({ bien: null, bien_du_dossier: 'by' })), 'bien déjà dit par le libellé');
});

test('A23d règle 2 : un avoir rangé dans le dossier d\'un autre bien, sans bien écrit, bloque toujours', () => {
  const av = { cle: 'pa', domaine: 'lmnp', type: 'avoir', vendeur: 'KRONKO', date: '2025-03-20', montant: -10000, montant_verifie: true, bien: null, bien_du_dossier: 'bx' }; // inventé
  assert.equal(par(acquisitionsLmnp({ ...b2, pieces: [...pieces, av] }), 'f1').statut, 'a-prouver');
  assert.equal(par(acquisitionsLmnp({ ...b2, pieces: [...pieces, { ...av, bien: 'bx' }] }), 'f1').statut, 'prouvee', 'bien écrit : écarté');
});

test('A23d règle 3 : montant OCR admis seulement avec un paiement relié sans aucune raison (banque)', () => {
  const ocr = { montant_verifie: false, montant_ocr: true };
  const r = acquisitionsLmnp({ ...b2, pieces: [{ ...pieces[0], ...ocr }] });
  assert.equal(par(r, 'f1').statut, 'prouvee', par(r, 'f1').raisons.join());
  assert.deepEqual(c2(r, { pieces: [{ ...pieces[0], ...ocr }] }), []);
  assert.ok(un({ montant_verifie: false, montant_ocr: false }).raisons.includes('montant-non-verifie'), 'ni vérifié ni OCR');
  assert.ok(un({ montant_verifie: false, montant_ocr: 'oui' }).raisons.includes('montant-non-verifie'), 'valeur illisible');
  const L = b2.lignes[0];
  /** @type {[string, any][]} */ const cas = [['sans lien', { liens: [] }], ['autre montant', { lignes: [{ ...L, montant: -123455 }] }], ['autre bien', { lignes: [{ ...L, bien: 'bx' }] }], // inventé
    ['hors fenêtre', { lignes: [{ ...L, date: '2025-12-20' }] }], ['deux liens', { liens: [...liens, { piece: 'p1', ligne: 'L1' }] }],
    ['lien ambigu', { liens: [{ piece: 'p1', ligne: 'L1', gerant: { source: 'g', faits: ['k1'] } }] }], ['lien illisible', { liens: [{ piece: 'p1', lignes: 'L1' }] }]];
  for (const [nom, o] of cas) assert.ok(un(ocr, o).raisons.includes('montant-non-verifie'), nom);
});

test('A23d règle 3 : montant OCR payé par un gérant : admis pour une facture seule, jamais dans un groupe', () => {
  const p = { ...pieces[0], montant_verifie: false, montant_ocr: true };
  const r = acquisitionsLmnp({ ...unG, pieces: [p] });
  assert.equal(par(r, 'f1').statut, 'prouvee', par(r, 'f1').raisons.join());
  assert.deepEqual(cG(r, { pieces: [p] }), []);
  const autre = { ...pieces[0], cle: 'p1b', montant: 1000, vendeur: 'KRONKO' }; // inventé
  const groupe = par(acquisitionsLmnp({ ...unG, pieces: [p, autre], liens: [unG.liens[0], { ...unG.liens[0], piece: 'p1b' }], lignesGerant: [gf('k1', 124456)] }), 'f1'); // inventé
  assert.ok(groupe.raisons.includes('paiement-gerant-groupe-non-prouve')); assert.ok(groupe.raisons.includes('montant-non-verifie'));
});

test('A23d : ligne de gérant sans date, mois imprimé recoupant la fenêtre ; ligne datée = sa date ; ni date ni mois = hors fenêtre', () => {
  const f = { avant: 10, apres: 60 };
  assert.equal(moisHorsFenetre('2025-03-10', '2025-03', f), false);
  assert.equal(moisHorsFenetre('2025-03-10', '2025-02', f), false, 'fin février, 10 jours avant');
  assert.equal(moisHorsFenetre('2025-03-11', '2025-02', f), true, 'fin février, 11 jours avant');
  assert.equal(moisHorsFenetre('2025-03-10', '2025-05', f), false, '1er mai, 52 jours après');
  assert.equal(moisHorsFenetre('2025-03-10', '2025-06', f), true);
  for (const m of [null, '', '2025', '2025-13', '2025-3', '03/2025']) assert.equal(moisHorsFenetre('2025-03-10', m, f), true, String(m));
  assert.equal(moisHorsFenetre('inconnue', '2025-03', f), true);
  const avec = (/** @type {any} */ x) => par(acquisitionsLmnp({ ...unG, lignesGerant: [{ ...gf('k1', 123456), ...x }] }), 'f1').raisons; // inventé
  assert.ok(!avec({ date: null, periode: '2025-03' }).includes('paiement-hors-fenetre'));
  assert.ok(avec({ date: null, periode: '2025-08' }).includes('paiement-hors-fenetre'));
  assert.ok(avec({ date: null }).includes('paiement-hors-fenetre'));
  assert.ok(avec({ date: '2025-12-20', periode: '2025-03' }).includes('paiement-hors-fenetre'), 'la date gagne');
});

const P = (/** @type {any} */ x = {}) => ({ cle: 'q1', domaine: 'lmnp', type: 'facture', vendeur: 'TOTOR PEINTURE', date: '2025-03-10', montant: 5000, montant_verifie: true, bien: 'by', remarque: 'Remplacement de la plaque de cuisson', ...x }); // inventé
const G = (/** @type {string} */ fait, /** @type {string} */ lib, /** @type {number} */ montant, /** @type {any} */ x = {}) => ({ ...gf(fait, montant), date: null, periode: '2025-03', libelle: lib, ...x });
const AS = [G('a', 'Accompte Facture plaque', 1750), G('s', 'Solde facture plaque', 3250)]; // inventé
const relie = (/** @type {any[]} */ ls, /** @type {any[]} */ ps = [P()]) => relierGerants({ pieces: ps, liens: ps.map((p) => ({ piece: p.cle, ligne: null })), gerants: [{ source: 'g', complet: true, lignes: ls }], biens });

test('A23d règle 4 : acompte et solde du même objet, sans nom de vendeur, somme au centime = reliés', () => {
  const [x] = relie(AS);
  assert.equal(x.regle, 'gerant-1:acompte-solde'); assert.deepEqual(x.gerant, { source: 'g', faits: ['a', 's'] });
  assert.equal(relie([G('a', 'Acompte facture plaque', 1750), AS[1]])[0].regle, 'gerant-1:acompte-solde'); // inventé
});

test('A23d règle 4 : un centime, objet différent ou absent, trois lignes, deux pièces, autre bien, autre gérant, non contrôlé, hors fenêtre = aucun lien', () => {
  const sans = (/** @type {any[]} */ ls, /** @type {any} */ ps, /** @type {string} */ nom) => { for (const x of relie(ls, ps)) assert.ok(!x.gerant, nom); };
  sans([AS[0], G('s', 'Solde facture plaque', 3251)], undefined, 'un centime'); // inventé
  sans([AS[0], G('s', 'Solde facture porte', 3250)], undefined, 'objet différent'); // inventé
  sans([AS[0], G('s', 'Solde plaque', 3250)], undefined, 'mot facture absent'); // inventé
  sans(AS, [P({ remarque: 'Remplacement du four' })], 'objet absent de la pièce');
  sans(AS, [P({ remarque: null })], 'remarque absente');
  sans([G('a', 'Acompte facture peinture', 1750), G('s', 'Solde facture peinture', 3250)], [P({ remarque: 'peinture' })], 'mot de métier'); // inventé
  sans([...AS, G('t', 'Solde facture plaque', 100)], undefined, 'trois lignes'); // inventé
  sans(AS, [P(), P({ cle: 'q2' })], 'deux pièces');
  sans([AS[0], { ...AS[1], bien: 'bx' }], undefined, 'autre bien');
  sans([AS[0], { ...AS[1], controlee: false }], undefined, 'non contrôlée');
  sans(AS.map((l) => ({ ...l, periode: '2025-09' })), undefined, 'hors fenêtre');
  sans([AS[0], G('b', 'Acompte facture plaque', 3250)], undefined, 'deux acomptes'); // inventé
  // relecture : un mot vide, un nombre ou un mois n'est jamais l'objet ; 3e ligne hors fenêtre ; vendeur nommé au montant entier
  for (const m of ['pour', 'avec', 'dans', '2025', 'mars', 'devis', 'pose', 'remplacement', 'reparation', 'intervention', 'salle']) sans([G('a', `Acompte facture ${m} salon`, 1750), G('s', `Solde facture ${m} salon`, 3250)], [P({ remarque: `Table ${m} chambre` })], m); // inventé
  sans([...AS, G('t', 'Solde facture plaque', 100, { periode: '2025-11' })], undefined, 'troisième ligne hors fenêtre'); // inventé
  sans([...AS, G('u', 'TOTOR intervention', 5000), G('w', 'TOTOR intervention', 5000)], undefined, 'vendeur nommé au montant entier'); // inventé
  // relecture : une autre paire à la même somme, même d'un objet trop général, rend le lien ambigu
  sans([...AS, G('c', 'Acompte facture salle', 2000), G('e', 'Solde facture salle', 3000)], [P({ remarque: 'plaque salle' })], 'deux paires à la même somme'); // inventé
  const deux = relierGerants({ pieces: [P()], liens: [{ piece: 'q1', ligne: null }], gerants: [{ source: 'g', complet: true, lignes: [AS[0]] }, { source: 'h', complet: true, lignes: [AS[1]] }], biens });
  assert.ok(!deux[0].gerant, 'deux gérants');
  const inc = relierGerants({ pieces: [P()], liens: [{ piece: 'q1', ligne: null }], gerants: [{ source: 'g', complet: false, lignes: AS }], biens });
  assert.ok(!inc[0].gerant, 'compte rendu incomplet');
});

test('A23d règle 4 : ligne déjà prise ou pouvant revenir à une autre pièce (vendeur nommé) = aucun lien', () => {
  const autre = P({ cle: 'q2', vendeur: 'PLAQUE ZORGLUB', montant: 3250, remarque: null }); // inventé
  const r = relie(AS, [P(), autre]);
  assert.equal(r[1].regle, 'gerant-1:ligne'); assert.ok(!r[0].gerant, 'solde déjà pris');
  const r2 = relie(AS, [P(), { ...autre, montant: 999 }]); // inventé
  assert.ok(r2.every((/** @type {any} */ x) => !x.gerant), 'vendeur de l\'autre pièce nommé dans la ligne');
});

test('A23d règle 4 : passe en dernier : les liens des autres règles gagnent toujours', () => {
  const p = P({ fichier: 'F' }), q = P({ cle: 'q2', montant: 1000, fichier: 'F' }), l = G('z', 'TOTOR intervention', 6000); // inventé
  const r = relie([...AS, l], [p, q]);
  assert.deepEqual(r.map((/** @type {any} */ x) => [x.regle, x.gerant.faits]), [['gerant-1:fichier', ['z']], ['gerant-1:fichier', ['z']]]);
});

test('A23d de bout en bout : plaque payée en acompte et solde par le gérant, montant OCR, bien du dossier = payée par le gérant', () => {
  const p = P({ cle: 'p1', montant: 123456, montant_verifie: false, montant_ocr: true, bien: null, bien_du_dossier: 'by', date: '2025-03-05', vendeur: 'ZORGLUB PEINTURE & RENOVATION' }); // inventé
  const ls = [G('a', 'Accompte Facture plaque', 23456), G('s', 'Solde facture plaque', 100000)]; // inventé
  const e = { ...b2, ...libelle('ZORGLUB PLAQUE CUISSON'), pieces: [p], lignes: [], liens: relie(ls, [p]), lignesGerant: ls.map((l) => ({ ...l, source: 'g' })) };
  const a = par(acquisitionsLmnp(e), 'f1');
  assert.equal(a.piece, 'p1'); assert.equal(a.bien, 'by'); assert.equal(a.bien_source, 'dossier');
  assert.equal(a.verdict_paiement.statut, 'prouve-gerant', JSON.stringify(a.verdict_paiement));
  // vrai piège : même centime refacturé au locataire dans un autre compte rendu = remboursement lié
  const rb = { ...G('r', 'Entretien divers', 123456), classe: 'recette', sens: 'detail', periode: '2025-09', source: 'g' }; // inventé
  const b = par(acquisitionsLmnp({ ...e, lignesGerant: [...e.lignesGerant, rb] }), 'f1');
  assert.notEqual(b.verdict_paiement.statut, 'prouve-gerant'); assert.ok(b.verdict_paiement.raisons.includes('remboursement-lie'), JSON.stringify(b.verdict_paiement));
});
