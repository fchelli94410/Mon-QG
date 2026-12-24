// Lots Chelsy-37e-1 et 37e-2 (21/12/2026) : relevé de compte du notaire lu par programme (compta/faits/pieces-entite.js ›
// lireReleveNotaire), jeu not-<entité>, lignes de banque de la règle « notaire » reliées au relevé ; 37e-2 : provision sur frais
// consommée = charge (choix chelsy-notaire-provision de config/decisions-compta.json), à conditions imprimées strictes. Textes inventés, même mise en page que pdftotext -layout :
// aucune donnée réelle dans le dépôt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { lireReleveNotaire, faitsPiece, jeuPieces } from '../compta/faits/pieces-entite.js';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { journalDe } from '../compta/faits/journal.js';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';
import { rangerPiecesEntite } from '../api/_compta_faits_entite.js';
import { rangerJournalEntite } from '../api/_compta_journal_entite.js';

const N = JSON.parse(fs.readFileSync('config/journal-entites.json', 'utf8')).entites.CHELSY.od.notaire;
const ENT = /^\^Reçu de (.+?)\\b$/.exec(N.recu)[1]; // nom imprimé tiré du motif de config (aucun nom dans le test)
const TETE = '      Date                                        Libellé d\'écriture                                          Débits                 Crédits';
const lg = (/** @type {string} */ d, /** @type {string} */ lib, /** @type {string} */ deb, /** @type {string} */ cre) =>
  (d + '          ' + lib).padEnd(100) + (deb ? deb.padStart(16) : '').padEnd(16) + (cre ? cre.padStart(22) : '');
const releve = (/** @type {string} */ date, /** @type {string[]} */ lignes, /** @type {string} */ td, /** @type {string} */ tc, /** @type {string} */ sd, /** @type {string} */ sc) => [
  `                                    ETUDE INVENTEE                                        A VILLE, le ${date}`,
  '', TETE, ...lignes, '',
  '    * : Écriture(s) Provisoire(s)                                    Total final                               ' + td + '                 ' + tc,
  '                                                               Compte Débiteur                                      ' + sd + '                         ' + sc
].join('\n');
const R1 = releve('20/03/2029', [
  lg('10/01/2029', `Reçu de ${ENT} DEPOT DE GARANTIE S/ACQ X`, '', '1 000,00'), // inventé
  lg('10/01/2029', `Reçu de ${ENT} PARTIE PROV S/FRAIS S/ACQ X`, '', '50,00'), // inventé
  lg('15/01/2029', 'VRT FRAIS DE FORMALITE', '30,00', ''), // inventé
  '                    SUITE DU LIBELLE',
  lg('01/03/2029', `N/VRT RESTITUTION DEPOT DE GARANTIE S/ACQ X À ${ENT}`, '1 000,00', '') // inventé
], '1 030,00', '1 050,00', '0,00', '20,00'); // inventé
const R0 = R1.replace(/20,00$/, '0,00').replace('1 030,00', '1 050,00').replace(lg('15/01/2029', 'VRT FRAIS DE FORMALITE', '30,00', ''), lg('15/01/2029', 'VRT FRAIS DE FORMALITE', '50,00', '')); // inventé
const E = '0'.repeat(64);

test('37e-1 : relevé du notaire lu : lignes datées au débit ou au crédit, libellé sur deux lignes, totaux et solde contrôlés', () => {
  const r = lireReleveNotaire(R1);
  assert.deepEqual(r.refus, []);
  assert.equal(r.date, '2029-03-20');
  assert.deepEqual(r.lignes.map((x) => [x.date, x.debit, x.credit]), [['2029-01-10', 0, 100000], ['2029-01-10', 0, 5000], ['2029-01-15', 3000, 0], ['2029-03-01', 100000, 0]]);
  assert.match(r.lignes[2].libelle, /SUITE DU LIBELLE$/);
  assert.deepEqual([r.total_debit, r.total_credit, r.solde_debiteur, r.solde_crediteur], [103000, 105000, 0, 2000]);
});

test('37e-2 : relevé refusé (Σ ≠ Total final, solde faux, sans date) : un fait de refus, jeu « à prouver »', () => {
  assert.ok(lireReleveNotaire(R1.replace('1 030,00', '1 031,00')).refus.includes('Σ des lignes ≠ « Total final »')); // inventé
  assert.ok(lireReleveNotaire(R1.replace(/20,00$/, '21,00')).refus.includes('solde imprimé ≠ débits − crédits')); // inventé
  assert.ok(lireReleveNotaire(R1.replace(', le 20/03/2029', '')).refus.includes('date du relevé non imprimée'));
  const p = faitsPiece('not', { texte: R1.replace('1 030,00', '1 031,00'), nom: 'n', id: 'n', empreinte: E }); // inventé
  assert.equal(p.faits.length, 1);
  assert.match(p.faits[0][1].champs.refus, /Total final/);
  const j = jeuPieces('not', 'CHELSY', 2029, [p], new Date('2030-01-01T00:00:00Z')).jeu[1];
  assert.equal(j.releves.length, 0);
  assert.ok(j.a_prouver.some((x) => /Total final/.test(x)));
  assert.ok(jeuPieces('not', 'CHELSY', 2029, [], new Date('2030-01-01T00:00:00Z')).jeu[1].a_prouver.includes('aucun relevé du notaire lu dans le dossier rangé'));
});

// journal : 2 lignes de banque de la règle notaire (versement puis restitution), config réelle de l'entité, reste inventé
const CFG = journalDe('CHELSY');
const COLS = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face', 'preuve'];
const ligne = (/** @type {string} */ id, /** @type {string} */ date, /** @type {number} */ montant) => [id, 'chelsy-ca-courant', date, montant, 'Virement', N.regle, 'x', 16, 'a-prouver', 'notaire', null, null];
const CL = (/** @type {any[][]} */ l) => ({ colonnes: COLS, lignes: l, compteurs: { lignes: l.length } });
const jeuNot = (/** @type {string} */ t) => jeuPieces('not', 'CHELSY', 2029, [faitsPiece('not', { texte: t, nom: 'n', id: 'n', empreinte: E })], new Date('2030-01-01T00:00:00Z')).jeu[1];
const run = (/** @type {any[][]} */ l, /** @type {any} */ not) => journalEntite({ an: 2029, cfg: CFG, classement: CL(l), fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: null, not });
const BANQUE = [ligne('b1', '2029-01-08', -105000), ligne('b2', '2029-03-02', 100000)]; // inventé

test('37e-3 : versement = somme des « Reçu de » d\'une même date (≤ délai), restitution = débit de même montant : lignes reliées avec preuve ; provision consommée = charge datée du relevé (37e-2b), compte de charge à prouver (chelsy-notaire-1)', () => {
  const r = run(BANQUE, jeuNot(R0));
  const contre = r.journal.ecritures.filter((x) => x.origine !== 'od' && x.lignes.some((/** @type {any} */ y) => y.compte === N.compte));
  assert.equal(contre.length, 2);
  for (const e of contre) { const y = e.lignes.find((/** @type {any} */ z) => z.compte === N.compte); assert.equal(y.statut, 'reliee'); assert.match(String(y.preuve), /^fait:not:/); }
  const od = r.journal.ecritures.find((x) => x.source === 'notaire-provision');
  assert.deepEqual(od.lignes.map((/** @type {any} */ y) => [y.compte, y.debit, y.credit, y.statut]), [[N.charge, 5000, 0, 'a-prouver'], [N.compte, 0, 5000, 'prouve']]);
  assert.match(String(od.lignes[0].raison), /^compte de charge à prouver : /);
  assert.equal(od.date, '2029-03-20');
  assert.match(String(od.lignes[0].preuve), /^fait:not:.* fait:not:/);
  assert.equal(r.journal.balance[N.compte].solde, 0);
  assert.equal(r.journal.balance[N.compte].statut, 'prouve');
  assert.equal(r.journal.balance[N.charge].statut, 'a-prouver');
  assert.ok(r.journal.controles.a_prouver.some((/** @type {any} */ l) => l.source === 'notaire-provision' && l.compte === N.charge && l.montant === 5000));
  assert.ok(!r.journal.controles.a_prouver.some((/** @type {any} */ l) => l.compte === N.compte));
  assert.ok(r.statuts.some((s) => s.quoi === 'provision du notaire' && s.statut === 'prouve'));
});

test('37e-4 : provision non consommée (solde créditeur), ligne sans ligne du relevé, hors délai, relevé absent : « à prouver », aucune charge', () => {
  const a = run(BANQUE, jeuNot(R1));
  assert.ok(!a.journal.ecritures.some((x) => x.source === 'notaire-provision'));
  assert.ok(a.statuts.some((s) => s.quoi === 'provision du notaire' && s.statut === 'a-prouver' && /solde créditeur/.test(s.raison)));
  const b = run([...BANQUE, ligne('b3', '2029-06-01', -7000)], jeuNot(R0)); // inventé
  assert.ok(b.statuts.some((s) => s.quoi === 'notaire' && s.statut === 'a-prouver' && /b3/.test(s.raison)));
  assert.ok(!b.journal.ecritures.some((x) => x.source === 'notaire-provision'));
  const c = run([ligne('b1', '2028-12-01', -105000), BANQUE[1]], jeuNot(R0)); // inventé : versement 40 jours avant le reçu
  assert.ok(c.statuts.some((s) => s.quoi === 'notaire' && /b1/.test(s.raison)));
  const d = run(BANQUE, null);
  assert.ok(d.statuts.some((s) => s.quoi === 'notaire' && s.raison === 'relevé de compte du notaire non lu'));
  assert.equal(d.journal.balance[N.compte].statut, 'a-prouver');
});

test('37e-5 : relevé par le serveur : faits acceptés par la base (lu une fois), jeu not-chelsy lu par le journal', async () => {
  const faits = creerFaits(stockageMemoire());
  const motif = JSON.parse(fs.readFileSync('config/journal-entites.json', 'utf8')).pieces.CHELSY.not.motif;
  const mot = /\\d - (.+?)\\b/.exec(motif)[1];
  const pdf = Buffer.from('%PDF not');
  const s = (await import('node:crypto')).createHash('sha256').update(pdf).digest('hex');
  const d = { faits, lister: async () => [{ nom: `2029-03-20 - ${mot} (x).pdf`, id: 'N1' }, { nom: 'autre.pdf', id: 'N2' }], telecharger: async () => pdf, maintenant: new Date('2026-01-01T00:00:00Z') };
  const r1 = await rangerPiecesEntite('j', 2029, 'CHELSY', 'not', {}, d);
  assert.equal(r1.aLire.length, 1);
  const r2 = await rangerPiecesEntite('j', 2029, 'CHELSY', 'not', { pieces: [{ id: 'N1', empreinte: s, texte: R0 }] }, d);
  assert.equal(r2.ok, true, JSON.stringify(r2));
  assert.equal((await faits.jeuActif('not-chelsy', 2029)).valeur.releves[0].lignes.length, 4);
  assert.equal((await rangerPiecesEntite('j', 2029, 'CHELSY', 'not', {}, d)).deja, true);
  const m = new Date('2026-01-01T00:00:00Z'), cl = CL(BANQUE), rl = { comptes: [] };
  const kc = cleJeu('classement-chelsy', 2029, cl), kr = cleJeu('releves-chelsy', 2029, rl);
  await faits.ajouter([[kc, cl], [cleFin('classement-chelsy', 2029, m), { jeu: kc }], [kr, rl], [cleFin('releves-chelsy', 2029, m), { jeu: kr }]]);
  assert.equal((await rangerJournalEntite(2029, 'CHELSY', { premiereAnnee: 2040, faits, base: async () => [], maintenant: m })).ok, true);
  const jj = (await faits.jeuActif('journal-chelsy', 2029)).valeur;
  assert.ok(jj.sources.not);
  assert.equal(jj.ecritures.flatMap((/** @type {any} */ x) => x.lignes).filter((/** @type {any} */ y) => y.compte === N.compte && y.statut === 'reliee').length, 2, 'lignes reliées au relevé lu');
});

test('37e-6 (relecture 1) : provision restituée = 467 soldé, prouvé ; somme gardée = à prouver ; en-tête répété sauté', () => {
  const rest = releve('20/03/2029', [
    lg('10/01/2029', `Reçu de ${ENT} DEPOT DE GARANTIE S/ACQ X`, '', '1 000,00'), // inventé
    lg('10/01/2029', `Reçu de ${ENT} PARTIE PROV S/FRAIS S/ACQ X`, '', '50,00'), // inventé
    lg('01/03/2029', 'N/VRT RESTITUTION DEPOT DE GARANTIE', '1 000,00', ''), // inventé
    TETE,
    lg('01/03/2029', 'N/VRT RESTITUTION PROVISION', '50,00', '') // inventé
  ], '1 050,00', '1 050,00', '0,00', '0,00'); // inventé
  assert.deepEqual(lireReleveNotaire(rest).refus, []);
  const a = run([...BANQUE, ligne('b3', '2029-03-02', 5000)], jeuNot(rest)); // inventé
  assert.ok(!a.journal.ecritures.some((x) => x.source === 'notaire-provision'));
  assert.equal(a.journal.balance[N.compte].solde, 0);
  assert.equal(a.journal.balance[N.compte].statut, 'prouve');
  const frais = releve('20/03/2029', [
    lg('10/01/2029', `Reçu de ${ENT} DEPOT S/ACQ X`, '', '1 050,00'), // inventé
    lg('15/01/2029', 'FRAIS', '50,00', ''), // inventé
    lg('01/03/2029', 'N/VRT RESTITUTION DEPOT', '1 000,00', '') // inventé
  ], '1 050,00', '1 050,00', '0,00', '0,00'); // inventé
  const b = run(BANQUE, jeuNot(frais));
  assert.ok(!b.journal.ecritures.some((x) => x.source === 'notaire-provision'));
  assert.ok(b.statuts.some((s) => s.quoi === 'provision du notaire' && s.statut === 'a-prouver'));
  assert.equal(b.journal.balance[N.compte].statut, 'a-prouver');
  // restitution imprimée mais absente de la banque : la ligne de banque reliée reste seule, la somme gardée reste « à prouver »
  const c = run(BANQUE, jeuNot(rest));
  assert.ok(!c.journal.ecritures.some((x) => x.source === 'notaire-provision'));
  assert.equal(c.journal.balance[N.compte].statut, 'a-prouver');
});

test('37e-7 (relecture 2) : restitution imprimée sans ligne de banque, restitution de la provision, relevé après le 31/12 : aucune charge', () => {
  const avec = (/** @type {string} */ date, /** @type {string[]} */ fin, /** @type {string} */ td, /** @type {string} */ sc) => releve(date, [
    lg('10/01/2029', `Reçu de ${ENT} DEPOT DE GARANTIE S/ACQ X`, '', '1 000,00'), // inventé
    lg('10/01/2029', `Reçu de ${ENT} PARTIE PROV S/FRAIS S/ACQ X`, '', '50,00'), // inventé
    lg('01/03/2029', 'N/VRT RESTITUTION DEPOT DE GARANTIE', '1 000,00', ''), ...fin // inventé
  ], td, '1 050,00', '0,00', sc); // inventé
  const a = run(BANQUE, jeuNot(avec('20/03/2029', [lg('02/03/2029', 'N/VRT RESTITUTION PROV', '50,00', '')], '1 050,00', '0,00'))); // inventé
  assert.ok(!a.journal.ecritures.some((x) => x.source === 'notaire-provision'));
  assert.ok(a.statuts.some((s) => s.quoi === 'provision du notaire' && /sans ligne de banque/.test(s.raison)));
  const b = run([...BANQUE, ligne('b3', '2029-03-03', 5000)], jeuNot(avec('20/03/2029', [lg('02/03/2029', 'N/VRT RESTITUTION PROV', '50,00', '')], '1 050,00', '0,00'))); // inventé
  assert.ok(!b.journal.ecritures.some((x) => x.source === 'notaire-provision'));
  const c = run(BANQUE, jeuNot(avec('20/03/2030', [lg('05/02/2030', 'N/VRT RESTITUTION PROV', '50,00', '')], '1 050,00', '0,00'))); // inventé
  assert.ok(!c.journal.ecritures.some((x) => x.source === 'notaire-provision'));
  assert.equal(c.journal.balance[N.compte].statut, 'a-prouver');
  const d = run(BANQUE, jeuNot(R0.replace(', le 20/03/2029', ', le 20/03/2030'))); // relevé daté après le 31/12 : aucun relevé de l'exercice
  assert.ok(d.statuts.some((s) => s.quoi === 'provision du notaire' && /hors de l'exercice/.test(s.raison)));
});

test('37e-8 (relecture 3) : relevé ancien à solde nul + relevé de N+1 portant la provision, ou provision rendue sans le mot restitution : aucune charge', () => {
  const vieux = releve('20/12/2028', [lg('01/12/2028', 'FRAIS ANCIENS', '10,00', ''), lg('02/12/2028', 'Reçu de TIERS', '', '10,00')], '10,00', '10,00', '0,00', '0,00'); // inventé
  const lus = [faitsPiece('not', { texte: vieux, nom: 'a', id: 'a', empreinte: '1'.repeat(64) }), faitsPiece('not', { texte: R0.replace(', le 20/03/2029', ', le 20/03/2030'), nom: 'b', id: 'b', empreinte: '2'.repeat(64) })];
  const a = run(BANQUE, jeuPieces('not', 'CHELSY', 2029, lus, new Date('2030-01-01T00:00:00Z')).jeu[1]);
  assert.ok(!a.journal.ecritures.some((x) => x.source === 'notaire-provision'));
  assert.ok(a.statuts.some((s) => s.quoi === 'provision du notaire' && s.statut === 'a-prouver'));
  const rendu = R0.replace(lg('15/01/2029', 'VRT FRAIS DE FORMALITE', '50,00', ''), lg('15/01/2029', 'REMBT PROV', '50,00', '')); // inventé
  const b = run(BANQUE, jeuNot(rendu));
  assert.ok(!b.journal.ecritures.some((x) => x.source === 'notaire-provision'));
  assert.ok(b.statuts.some((s) => s.quoi === 'provision du notaire' && /visant la provision/.test(s.raison)));
});

test('37e-9 (relecture 4) : relevé refusé à côté d\'un relevé lu, provision rendue au libellé « PROVISION » : conditions non remplies', () => {
  const lus = [faitsPiece('not', { texte: R0, nom: 'a', id: 'a', empreinte: '1'.repeat(64) }), faitsPiece('not', { texte: R1.replace('1 030,00', '1 031,00').replace(', le 20/03/2029', ', le 20/06/2029'), nom: 'b', id: 'b', empreinte: '2'.repeat(64) })]; // inventé
  const a = run(BANQUE, jeuPieces('not', 'CHELSY', 2029, lus, new Date('2030-01-01T00:00:00Z')).jeu[1]);
  assert.ok(a.statuts.some((s) => s.quoi === 'provision du notaire' && /refusé/.test(s.raison)));
  const rendu = R0.replace(lg('15/01/2029', 'VRT FRAIS DE FORMALITE', '50,00', ''), lg('15/01/2029', 'REMBT PROVISION', '50,00', '')); // inventé
  assert.ok(run(BANQUE, jeuNot(rendu)).statuts.some((s) => s.quoi === 'provision du notaire' && /visant la provision/.test(s.raison)));
});

test('51t : versement jusqu\'à quinze jours avant le reçu du notaire, restitution jusqu\'à quinze jours après, un jour de plus à prouver', () => {
  const sans = (/** @type {string} */ verse, /** @type {string} */ rendu) => {
    const s = run([ligne('b1', verse, -105000), ligne('b2', rendu, 100000)], jeuNot(R0)).statuts.find((x) => x.quoi === 'notaire'); // inventé
    return s && s.raison ? ['b1', 'b2'].filter((x) => s.raison.includes(x)) : [];
  };
  assert.deepEqual([sans('2028-12-26', '2029-03-16'), sans('2028-12-25', '2029-03-16'), sans('2028-12-26', '2029-03-17')], [[], ['b1'], ['b2']]);
});
