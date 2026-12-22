// Lot A-5a-6 (22/12/2026, action 23 : acquisitions LMNP) : seulement ce qui a une source déjà rangée (contrainte du 21/12 : aucun
// nouveau document à aller chercher ; inventaire hors dépôt /mnt/project-files/refaire-zero/inventaire-a5a6.md).
//  (a) bien de l'achat : abréviation française St/Ste = Saint/Sainte (règle générale, des deux côtés, source écrite en config) ; bien lu
//      dans une autre ligne de la MÊME écriture du FEC (journal + n°), en mots entiers, par la même fonction ; deux biens = bien inconnu ;
//  (b) FEC de l'exercice précédent : même lecteur, même config, année en paramètre ; dossier d'archive déclaré en config, lu seulement
//      si le dossier des échanges n'a aucun FEC de l'année ; FEC LMNP dont une ligne est hors de l'exercice = rien écrit.
// Données inventées : aucun montant, nom, bien ni SIREN réel (dépôt public) ; chaque montant porte la marque « inventé ».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { acquisitionsLmnp, lesBiens, VERSION_ACQUISITIONS } from '../compta/preuves/acquisitions.js';
import { choisirFec } from '../api/_compta_intermediaires.js';
import { rangerFec } from '../api/_compta_faits_fec.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';
import { fec, lignes, pieces, liens, biens, base, par } from './aide-acquisitions.js';

const lire = (/** @type {string} */ f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const CFG = JSON.parse(lire('../config/fin-lmnp.json')).acquisitions;
const INTER = JSON.parse(lire('../config/intermediaires.json'));
const SAINTS = [...biens, { id: 'sz', nom: 'Saint-Zorglub', nomCourt: 'Saint-Zorglub' }, { id: 'sp', nom: 'Sainte-Plouf' }, { id: 'sg', nom: 'St-Grumpf' }];
const L = (/** @type {string} */ cle, /** @type {string} */ ecriture, /** @type {string} */ compte, /** @type {string} */ libelle, /** @type {number} */ debit, /** @type {number} */ credit, journal = 'OD', date = '2025-01-01') =>
  ({ cle, journal, date, compte, libelle, debit, credit, ecriture });

test('A-5a-6 : version et règles écrites en config, avec leur source', () => {
  assert.equal(VERSION_ACQUISITIONS, 'acquisitions-19');
  assert.equal(CFG.version, 'acquisitions-19');
  assert.deepEqual(CFG.abreviations_noms, { st: 'saint', ste: 'sainte' });
  assert.match(CFG.abreviations_noms_source, /OQLF|Office québécois/);
  assert.match(CFG.bien_ecriture_source, /même écriture/);
});

test('A-5a-6 : St/Ste lus Saint/Sainte dans le libellé ET dans les noms des biens, en mots entiers', () => {
  const B = lesBiens(SAINTS);
  assert.deepEqual(B.nommes('TERRAIN ST ZORGLUB'), ['sz']);
  assert.deepEqual(B.nommes('travaux ste plouf'), ['sp']);
  assert.deepEqual(B.nommes('MEUBLE SAINT GRUMPF'), ['sg'], 'abréviation côté nom du bien');
  assert.deepEqual(B.nommes('MEUBLE ST GRUMPF'), ['sg']);
  assert.deepEqual(B.nommes('STZORGLUB'), [], 'jamais collé');
  assert.deepEqual(B.nommes('ESTZORGLUB ST'), []);
  assert.equal(B.duLibelle('VIR ST ZORGLUB ET BOURGXYZ'), null, 'deux biens = inconnu');
  assert.equal(B.idDe('St-Zorglub'), 'sz');
});

test('A-5a-6 : bien lu dans une autre ligne de la même écriture (entrée au bilan), jamais d\'une autre écriture', () => {
  const f = [
    L('t1', 'e7', '211400', 'TERRAIN ST ZORGLUB', 300000, 0), // inventé
    L('t2', 'e7', '213400', 'TOITURE', 200000, 0), // inventé
    L('t3', 'e7', '108000', 'ST ZORGLUB INTEGRATION', 0, 500000), // inventé
    L('u1', 'e8', '218430', 'GRUMPF ASPIRATEUR', 4444, 0, 'AC', '2025-02-01'), // inventé
    L('u2', 'e8', '108000', 'GRUMPF ASPIRATEUR', 0, 4444, 'AC', '2025-02-01'), // inventé
  ];
  const r = acquisitionsLmnp({ ...base, fec: f, biens: SAINTS });
  assert.equal(par(r, 't1').bien, 'sz', 'libellé abrégé');
  assert.equal(par(r, 't2').bien, 'sz', 'autre ligne de la même écriture');
  assert.ok(!par(r, 't2').raisons.includes('bien-inconnu'));
  assert.equal(par(r, 'u1').bien, null, 'aucune ligne de l\'écriture ne nomme un bien');
  assert.ok(par(r, 'u1').raisons.includes('bien-inconnu'));
  // une autre écriture qui nomme un bien ne donne rien
  const r2 = acquisitionsLmnp({ ...base, fec: [L('v1', 'e9', '213400', 'TOITURE', 200000, 0), L('v2', 'e9', '108000', 'APPORT', 0, 200000), L('w1', 'e10', '108000', 'ST ZORGLUB', 0, 1)], biens: SAINTS }); // inventé
  assert.equal(par(r2, 'v1').bien, null);
});

test('A-5a-6 : conflit entre deux sources = bien inconnu (lignes de l\'écriture, libellé, facture retenue)', () => {
  // deux autres lignes de l'écriture nomment deux biens différents
  const f = [L('x1', 'e7', '213400', 'TOITURE', 200000, 0), L('x2', 'e7', '108000', 'APPORT BOURGXYZ', 0, 100000), L('x3', 'e7', '108000', 'APPORT VILLEQRS', 0, 100000)]; // inventé
  assert.equal(par(acquisitionsLmnp({ ...base, fec: f }), 'x1').bien, null);
  // libellé de la ligne (by) et autre ligne de l'écriture (bx) en désaccord
  const g = [L('y1', 'e7', '213400', 'TOITURE VILLEQRS', 200000, 0), L('y2', 'e7', '108000', 'APPORT BOURGXYZ', 0, 200000)]; // inventé
  assert.equal(par(acquisitionsLmnp({ ...base, fec: g }), 'y1').bien, null);
  // facture retenue du bien by, écriture qui nomme aussi bx : inconnu (jamais la facture choisie)
  const h = fec.map((l) => (l.cle === 'f1b' ? { ...l, libelle: 'ZORGLUB RENO BOURGXYZ' } : l));
  const r = acquisitionsLmnp({ ...base, fec: h, lignes, pieces, liens, lignesGerant: [] });
  assert.equal(par(r, 'f1').bien, null);
  assert.ok(par(r, 'f1').raisons.includes('bien-inconnu'));
  // sans conflit, rien ne change : même bien que la facture
  assert.equal(par(acquisitionsLmnp({ ...base, lignes, pieces, liens, lignesGerant: [] }), 'f1').bien, 'by');
});

test('A-5a-6 : une seule fonction lit le bien d\'une ligne du FEC (aucun appel direct au libellé seul dans acquisitions.js)', () => {
  const code = lire('../compta/preuves/acquisitions.js').split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*\*)/.test(l)).join('\n');
  assert.ok(!/\.duLibelle\(/.test(code), 'B.duLibelle appelé directement');
  assert.ok(!/B\.nommes\(l\.libelle\)/.test(code), 'B.nommes(l.libelle) appelé directement');
});

test('A-5a-6 : FEC de l\'année pris d\'abord dans le dossier des échanges, sinon dans le dossier d\'archive déclaré (nom normé), jamais une autre année', async () => {
  assert.ok(Array.isArray(INTER.fec.archives) && INTER.fec.archives.length >= 1);
  for (const a of INTER.fec.archives) { assert.match(a.motif, /\{an\}/); assert.doesNotMatch(a.motif, /\d{9}/, 'aucun SIREN écrit'); assert.ok(a.dossier && a.source); }
  const dEchanges = `${INTER.racine}/${INTER.fec.dossier}`, dArchive = `${INTER.racine}/${INTER.fec.archives[0].dossier}`;
  const arch = [{ nom: '2026-02-09 - 000000000FEC20241231 - X.txt', id: 'A24' }, { nom: '000000000FEC20231231.txt', id: 'A23' }, { nom: 'notes.txt', id: 'N' }];
  const lister = (/** @type {Record<string, any[]>} */ m) => async (/** @type {string} */ _at, /** @type {string} */ d) => m[d] || [];
  assert.equal((await choisirFec('j', 2024, { lister: lister({ [dEchanges]: [], [dArchive]: arch }) }))?.id, 'A24');
  assert.equal((await choisirFec('j', 2023, { lister: lister({ [dArchive]: arch }) }))?.id, 'A23');
  assert.equal(await choisirFec('j', 2022, { lister: lister({ [dArchive]: arch }) }), null);
  // le dossier des échanges passe avant l'archive
  const ech = [{ nom: '2026-12-02 - FEC 2024 LMNP - cabinet.txt', id: 'E24' }];
  assert.equal((await choisirFec('j', 2024, { lister: lister({ [dEchanges]: ech, [dArchive]: arch }) }))?.id, 'E24');
});

const TETE = 'JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise';
const ligneFec = (/** @type {string} */ num, /** @type {string} */ date, /** @type {string} */ cpt, /** @type {string} */ d, /** @type {string} */ c) => ['AC', 'Achats', num, date, cpt, 'x', '', '', 'P' + num, date, 'x', d, c, '', '', date, '', ''].join('\t');
const fichier = { id: 'ID1', nom: '000000000FEC20241231.txt', modifie: '2026-12-02T10:00:00Z' };

test('A-5a-6 : FEC LMNP dont une ligne est datée hors de l\'exercice demandé = rien écrit (jamais le FEC d\'une autre année)', async () => {
  const faits = creerFaits(stockageMemoire());
  const t = [TETE, ligneFec('1', '20240115', '606300', '12,34', ''), ligneFec('1', '20240115', '108000', '', '12,34')].join('\n') + '\n'; // inventé
  const r = await rangerFec('j', 2025, { faits, choisir: async () => fichier, telecharger: async () => Buffer.from(t), maintenant: new Date('2026-12-01T00:00:00Z') });
  assert.equal(r.ok, false); assert.match(r.erreur, /hors de l'exercice/);
  assert.equal((await faits.tranche('fait:fec:')).length, 0);
  const ok = await rangerFec('j', 2024, { faits, choisir: async () => fichier, telecharger: async () => Buffer.from(t), maintenant: new Date('2026-12-01T00:00:00Z') });
  assert.equal(ok.ok, true);
  assert.ok(await faits.jeuActif('fec', 2024), 'FEC de l\'exercice précédent rangé sous son année');
});

test('A-5a-6 : FEC absent dit « absent » (le robot ne bloque pas sur le FEC de l\'an dernier absent, il bloque sur toute autre erreur)', async () => {
  const r = await rangerFec('j', 2024, { faits: creerFaits(stockageMemoire()), choisir: async () => null });
  assert.equal(r.ok, false); assert.equal(r.absent, true);
  const robot = lire('../compta/preuves/intermediaires.mjs');
  assert.match(robot, /op=fecfaits&an=\$\{AN - 1\}/);
  assert.match(robot, /\.absent/);
});
