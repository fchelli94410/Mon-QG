// Lot base 2 (21/12/2026) : le FEC du cabinet rangé en faits (compta/faits/fec.js, api/_compta_faits_fec.js). Tests écrits
// avant le code : valeurs imprimées seulement, position + empreinte du texte, totaux dans le jeu, 2e passage = 0 lecture.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { faitsDuFec, jeuDuFec, texteDesOctets, VERSION_FEC } from '../compta/faits/fec.js';
import { rangerFec } from '../api/_compta_faits_fec.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';
import { octetsDonnee, testDonnees } from './donnees-lues.js';

const TETE = 'JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise';
const ligne = (num, date, cpt, lib, d, c) => ['AC', 'Achats', num, date, cpt, 'x', '', '', 'P' + num, date, lib, d, c, '', '', date, '', ''].join('\t');
const FEC = [TETE, ligne('1', '20250115', '606300', 'Achat été', '12,34', ''), ligne('1', '20250115', '108000', 'Achat été', '', '12,34'), ligne('2', '20250201', '706100', 'Loyer', '', '100,00'), ligne('2', '20250201', '108000', 'Loyer', '100', '')].join('\r\n') + '\r\n';
const octets1252 = Buffer.from(FEC, 'latin1'); // « é » sur un octet, comme l'export Windows du cabinet
const fichier = { id: 'ID1', nom: '2026-12-02 - FEC 2025 LMNP - test.txt', modifie: '2026-12-02T10:00:00Z' };

test('lot base 2 : chaque ligne du FEC = un fait imprimé, position dans le texte décodé, empreinte du texte jointe', () => {
  const { doc, faits } = faitsDuFec({ octets: octets1252, ...fichier });
  assert.equal(faits.length, 4);
  const texte = texteDesOctets(octets1252);
  assert.match(texte, /Achat été/);
  const tsha = createHash('sha256').update(texte).digest('hex');
  for (const [k, v] of faits) {
    const o = Number(/:o(\d+):/.exec(k)[1]);
    assert.ok(texte.slice(o).startsWith(v.journal_fec + '\t'), 'la position pointe le début de la ligne imprimée');
    assert.equal(v.texte_sha, tsha);
    assert.ok(Number.isInteger(v.montant));
    for (const interdit of ['bien', 'entite', 'exercice', 'nature']) assert.ok(!(interdit in v));
  }
  assert.deepEqual(faits[0][1].champs, { ecriture_num: '1', piece_date: '20250115', debit: 1234, credit: 0 });
  assert.equal(faits[0][1].sens_fec, 'D'); assert.equal(faits[2][1].sens_fec, 'C'); assert.equal(faits[3][1].montant, 10000);
  assert.equal(doc[1].origine, 'tableur'); assert.equal(doc[1].version_code, VERSION_FEC);
});

test('lot base 2 : montant ou date illisible, en-têtes absents = erreur (jamais un 0 inventé)', () => {
  assert.throws(() => faitsDuFec({ octets: Buffer.from(TETE + '\n' + ligne('1', '20250115', '606300', 'x', '12,3a', '')), ...fichier }), /débit illisible/);
  assert.throws(() => faitsDuFec({ octets: Buffer.from(TETE + '\n' + ligne('1', '2025-01-15', '606300', 'x', '1', '')), ...fichier }), /date/);
  assert.throws(() => faitsDuFec({ octets: Buffer.from('a\tb\n1\t2\n'), ...fichier }), /en-têtes/);
  assert.throws(() => faitsDuFec({ octets: Buffer.from(TETE + '\n' + ligne('1', '20250115', '606300', 'x', '', '')), ...fichier }), /sans débit ni crédit/);
  assert.throws(() => faitsDuFec({ octets: Buffer.from(TETE + '\n' + ligne('1', '20250115', '606300', 'x', '1', '').split('\t').slice(0, 11).join('\t')), ...fichier }), /coupée/);
  assert.throws(() => faitsDuFec({ octets: Buffer.from(TETE + '\n' + ligne('1', '20250115', '606300', 'x\t', '1', '')), ...fichier }), /décalée/);
});

test('lot base 2 : jeu « fec » = totaux par compte calculés depuis les faits ; fin du même robot et exercice', () => {
  const { doc, faits } = faitsDuFec({ octets: octets1252, ...fichier });
  const { jeu, fin } = jeuDuFec(2025, doc, faits, fichier, new Date('2026-12-01T00:00:00Z'));
  assert.deepEqual(jeu[1].totaux['108000'], { debit: 10000, credit: 1234, lignes: 2 });
  assert.equal(jeu[1].docs_sans_fait, 0);
  assert.ok(jeu[0].startsWith('jeu:fec:2025:') && fin[0].startsWith('fin:fec:2025:') && fin[1].jeu === jeu[0]);
});

test('lot base 2 : rangerFec range en bloc, 2e passage = 0 téléchargement et 0 écriture, fichier modifié = nouveau jeu actif', async () => {
  const faits = creerFaits(stockageMemoire());
  let telecharges = 0;
  let f = { ...fichier }, octets = octets1252;
  const d = { faits, choisir: async () => f, telecharger: async () => { telecharges++; return octets; }, maintenant: new Date('2026-12-01T00:00:00Z') };
  const r1 = await rangerFec('jeton', 2025, d);
  assert.equal(r1.lignes, 4); assert.equal(r1.ecrites, 9); // doc + 4 faits + jeu + fin ; lot fec-libelles-lmnp-4 : + jeu fec-libelles + sa fin
  const r2 = await rangerFec('jeton', 2025, { ...d, maintenant: new Date('2026-12-01T01:00:00Z') });
  assert.equal(r2.deja, true); assert.equal(r2.ecrites, 0); assert.equal(telecharges, 1);
  // même contenu re-déposé (date changée) : téléchargé une fois, aucun nouveau doc ni fait ; seul le jeu (fichier lu) et sa fin
  f = { ...fichier, modifie: '2026-12-03T10:00:00Z' };
  const r3 = await rangerFec('jeton', 2025, { ...d, maintenant: new Date('2026-12-01T02:00:00Z') });
  assert.equal(r3.ecrites, 4); assert.equal((await faits.tranche('fait:fec:')).length, 4); // lot fec-libelles-lmnp-4 : jeux fec et fec-libelles + leurs fins
  assert.equal((await rangerFec('jeton', 2025, { ...d, maintenant: new Date('2026-12-01T02:30:00Z') })).ecrites, 0);
  // vraie correction du cabinet : nouveau doc, nouveaux faits à côté des anciens, nouveau jeu actif
  octets = Buffer.from(FEC.replace('100,00', '101,00').replace('\t100\t', '\t101\t'), 'latin1');
  f = { ...fichier, modifie: '2026-12-04T10:00:00Z' };
  const r4 = await rangerFec('jeton', 2025, { ...d, maintenant: new Date('2026-12-01T03:00:00Z') });
  assert.equal(r4.ecrites, 9); // lot fec-libelles-lmnp-4 : + jeu fec-libelles + sa fin
  const actif = await faits.jeuActif('fec', 2025);
  assert.deepEqual(actif.valeur.totaux['706100'], { debit: 0, credit: 10100, lignes: 1 });
  assert.equal((await faits.tranche('fait:fec:')).length, 8, 'les anciens faits restent (ajout seul)');
});

test('lot base 2 : FEC à en-tête seul = erreur bloquante (document sans fait)', async () => {
  const faits = creerFaits(stockageMemoire());
  const r = await rangerFec('jeton', 2025, { faits, choisir: async () => fichier, telecharger: async () => Buffer.from(TETE + '\n'), maintenant: new Date('2026-12-01T00:00:00Z') });
  assert.equal(r.ok, false); assert.match(r.erreur, /aucune ligne/);
  assert.equal(await faits.jeuActif('fec', 2025), null, 'aucune fin écrite');
});

test('lot base 2 : FEC déséquilibré = erreur, rien écrit', async () => {
  const faits = creerFaits(stockageMemoire());
  const r = await rangerFec('jeton', 2025, { faits, choisir: async () => fichier, telecharger: async () => Buffer.from(TETE + '\n' + ligne('1', '20250115', '606300', 'x', '1', '') + '\n'), maintenant: new Date('2026-12-01T00:00:00Z') });
  assert.equal(r.ok, false); assert.match(r.erreur, /déséquilibré/);
  assert.equal((await faits.tranche('fait:fec:')).length, 0);
});

test('lot base 2 : FEC absent = erreur dite, rien écrit', async () => {
  const r = await rangerFec('jeton', 2025, { faits: creerFaits(stockageMemoire()), choisir: async () => null });
  assert.equal(r.ok, false); assert.match(r.erreur, /absent/);
});

testDonnees('lmnp-fec-2025.txt')('lot base 2 : vrai FEC LMNP 2025 du cabinet rangé en faits : une ligne = un fait, débit total = crédit total, chaque position juste', () => {
  const octets = /** @type {Buffer} */ (octetsDonnee('lmnp-fec-2025.txt'));
  const { faits } = faitsDuFec({ octets, ...fichier });
  const texte = texteDesOctets(octets);
  const nonVides = texte.split('\n').slice(1).filter((l) => l.trim()).length;
  assert.equal(faits.length, nonVides);
  let d = 0, c = 0;
  for (const [k, v] of faits) { d += v.champs.debit; c += v.champs.credit; assert.ok(texte.slice(Number(/:o(\d+):/.exec(k)[1])).startsWith(v.journal_fec + '\t')); }
  assert.equal(d, c, 'FEC équilibré : total débit = total crédit');
});
