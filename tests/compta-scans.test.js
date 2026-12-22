// Feuille de route, action 14 : scans lus par deux lecteurs gratuits. Tout est inventé (aucune vraie donnée dans le dépôt).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { choisirDate, choisirTotal, dates, lignesDesMots, lirePiece, montants, ticketsDeLaPage } from '../compta/preuves/lecture-scan.js';
import { comparerLectures, etapeScans, motsLecteur2, pagesScannees } from '../compta/preuves/scans.mjs';
import { CLE_SCAN, pieceDansLeScan, rejugerScans, repondreScans } from '../api/_compta_scans.js';
import { opAutorisee } from '../api/_compta_acces.js';
import { depotMemoire } from '../api/_pieces.js';

const bornes = { min: '2024-01-01', max: '2025-12-31' };
/** lignes de texte → mots placés (une boîte par mot), à partir de x @param {string[]} lignes */
const place = (lignes, x = 0) => lignes.flatMap((l, i) => { let p = x; return l.split(' ').map((texte) => { const m = { texte, x0: p, x1: p + texte.length * 10, y0: i * 40, y1: i * 40 + 30 }; p = m.x1 + 10; return m; }); });
const TICKET_A = ['MAGASIN ESSAI', 'vis 10,00', 'TOTAL TTC 12,00', 'HT 10,00 TVA 2,00', 'CARTE 12,00', '03/04/2025 10:22'];
const TICKET_B = ['BOUTIQUE TEST', 'colle 7,30', 'TOTAL 7,30', 'CB 7,30', 'le 09/06/2025 18:04'];

test('montants et dates : formats français, heure collée à l’année, jamais un morceau de nombre', () => {
  assert.deepEqual(montants('1 234,56 € puis 12.30 et 1.234,00'), [123456, 1230, 123400]);
  assert.deepEqual(montants('réf 12,345 ; 1.2.34 ; 3,5'), []);
  assert.deepEqual(dates('12/07/202518:04'), ['2025-07-12']);
  assert.deepEqual(dates('le 1er août 2025, 5.6.25, 2025-02-03').sort().reverse(), ['2025-08-01', '2025-02-03'], 'mois à deux chiffres exigé en chiffres');
  assert.deepEqual(dates('32/01/2025 30/02/2025 12/07/2025123'), []);
});

test('total : TVA juste au centime, ou montant répété ; jamais le hors taxe ni un montant seul', () => {
  assert.deepEqual(choisirTotal(TICKET_A), { montant: 1200, preuve: 'tva' });
  assert.deepEqual(choisirTotal(TICKET_B), { montant: 730, preuve: 'repete' });
  assert.equal(choisirTotal(['TOTAL 7,30', 'colle 4,00']), null, 'montant écrit une seule fois : pas de preuve');
  assert.equal(choisirTotal(['Total facture hors TVA 50,00', 'Total hors TVA 50,00']), null);
  assert.equal(choisirTotal(['HT 10,00 TVA 2,02', 'TOTAL TTC 12,02']), null, 'TVA à deux centimes du taux : pas de preuve');
});

test('total, relecture 1 (GRAVE) : remise, espèces rendues, fidélité, nombre d’articles, report : jamais un total faux', () => {
  assert.equal(choisirTotal(['HT 100,00 TVA 20,00', 'TOTAL TTC 120,00', 'Remise 30,00', 'NET A PAYER 90,00']), null, 'net écrit une seule fois : pas prouvé, et jamais 120');
  assert.equal(choisirTotal(['HT 100,00 TVA 20,00', 'TOTAL TTC 120,00', 'Remise 30,00', 'NET A PAYER 9o,o0']), null, 'net illisible');
  assert.deepEqual(choisirTotal(['HT 100,00 TVA 20,00', 'TOTAL TTC 120,00', 'NET A PAYER 90,00', 'CB 90,00']), { montant: 9000, preuve: 'repete' });
  assert.deepEqual(choisirTotal(['TOTAL 12,00', 'CB 12,00', 'ESPECES 20,00', 'especes recues 20,00', 'rendu 8,00']), { montant: 1200, preuve: 'repete' });
  assert.equal(choisirTotal(['TOTAL 12,00', 'ESPECES 20,00', 'montant remis 20,00', 'rendu 8,00']), null);
  assert.equal(choisirTotal(['TOTAL 12,00', 'carte fidélité 45,00', 'solde cagnotte 45,00']), null);
  assert.equal(choisirTotal(['Total articles 2 150,00', 'Total articles 2 150,00', 'à reporter 80,00', 'report 80,00']), null);
  assert.equal(choisirTotal(['TOTAL 12,00', 'CB 12,00', 'TOTAL 30,00', 'CB 30,00']), null, 'deux totaux prouvés : aucun choix');
  assert.deepEqual(choisirTotal(['20% 10,00 2,00 12,00', 'TOTAL 10,00 2,00 12,00', 'TOTAL 12,00']), { montant: 1200, preuve: 'tva' }, 'ligne HT TVA TTC');
});

test('date : celle annoncée pour la pièce, sinon la seule possible ; plusieurs = aucune ; hors bornes = aucune', () => {
  assert.equal(choisirDate(['Facture du 03/04/2025', 'prélevé le 18/04/2025', 'prochaine facture vers le 03/06/2025'], bornes), '2025-04-03');
  assert.equal(choisirDate(['FACTURE EDITEE LE 21/10/2025', 'à payer avant le 20/11/2025'], bornes), '2025-10-21');
  assert.equal(choisirDate(['Facture du 03/04/2025', 'Facture du 05/04/2025'], bornes), null);
  assert.equal(choisirDate(['03/04/2025 10:22', 'échange jusqu’au 03/05/2025'], bornes), '2025-04-03');
  assert.equal(choisirDate(['à payer, date d’échéance : 03/05/2025'], bornes), null, 'relecture 1 (GRAVE) : échéance seule');
  assert.equal(choisirDate(['devis valable jusqu’au 03/05/2025'], bornes), null);
  assert.equal(choisirDate(['06/08/2020 10:22'], bornes), null, 'année mal lue : jamais retenue');
  assert.equal(choisirDate(['06/08/2026 10:22'], bornes), null, 'dans le futur');
});

test('une pièce n’est sûre que si les deux lecteurs voient le même total et la même date', () => {
  assert.deepEqual(lirePiece(TICKET_A, TICKET_A.join('\n'), bornes), { montant: 1200, preuve: 'tva', date: '2025-04-03', sur: true, raisons: [] });
  assert.deepEqual(lirePiece(TICKET_A, 'TOTAL 12,80 03/04/2025', bornes).raisons, ['total-desaccord']);
  assert.deepEqual(lirePiece(TICKET_A, 'TOTAL 12,00 08/04/2025', bornes).raisons, ['date-desaccord']);
  // relecture 1 (GRAVE) : lu n'importe où chez le lecteur 1 n'est pas un accord
  assert.deepEqual(lirePiece(TICKET_A, 'vis 12,00\nTOTAL 72,00\n03/04/2025', bornes).raisons, ['total-desaccord']);
  assert.deepEqual(lirePiece(TICKET_A, 'TOTAL 12,00\nà régler 9,00\n03/04/2025', bornes).raisons, ['total-desaccord']);
  assert.deepEqual(lirePiece(TICKET_A, 'TOTAL 12,00\néchange jusqu’au 03/04/2025', bornes).raisons, ['date-desaccord']);
  assert.deepEqual(lirePiece(['rien'], '', bornes), { montant: null, preuve: null, date: null, sur: false, raisons: ['total-non-prouve', 'date-incertaine'] });
});

test('deux tickets côte à côte séparés ; une facture et son reçu au même total restent une pièce', () => {
  const deux = ticketsDeLaPage([...place(TICKET_A), ...place(TICKET_B, 600)]);
  assert.equal(deux.length, 2);
  assert.deepEqual(deux.map((m) => choisirTotal(lignesDesMots(m))?.montant), [1200, 730]);
  assert.equal(ticketsDeLaPage([...place(TICKET_A), ...place(TICKET_A, 600)]).length, 1);
  assert.equal(ticketsDeLaPage(place(TICKET_A)).length, 1);
});

test('comparerLectures : lot de tickets = une pièce par ticket ; autre total sûr non expliqué = à valider ; page de texte réel lue telle quelle', () => {
  const lot = comparerLectures({ texte1: [TICKET_A, TICKET_B].map((t) => t.join('\n')).join('\f'), reel: ['', ''], scannees: [0, 1], mots: [place(TICKET_A), place(TICKET_B)] }, bornes);
  assert.deepEqual(lot.pieces.map((p) => [p.page, p.montant, p.date, p.sur]), [[1, 1200, '2025-04-03', true], [2, 730, '2025-06-09', true]]);
  const memeJour = TICKET_B.map((l) => l.replace('09/06/2025', '03/04/2025'));
  const doute = comparerLectures({ texte1: [TICKET_A, memeJour].map((t) => t.join('\n')).join('\f'), reel: ['', ''], scannees: [0, 1], mots: [place(TICKET_A), place(memeJour)] }, bornes);
  assert.deepEqual([doute.pieces.length, doute.pieces[0].sur, doute.pieces[0].raisons], [1, false, ['total-non-prouve', 'plusieurs-totaux']]);
  const facture = [['Facture du 03/04/2025', 'page 1/2', 'TOTAL 7,30', 'CB 7,30'], ['Facture du 09/06/2025', 'page 2/2', ...TICKET_A.slice(2, 5)]];
  const paginee = comparerLectures({ texte1: facture.map((t) => t.join('\n')).join('\f'), reel: ['', ''], scannees: [0, 1], mots: facture.map((t) => place(t)) }, bornes);
  assert.deepEqual([paginee.pieces.length, paginee.pieces[0].sur], [1, false], 'relecture 1 (GRAVE) : document paginé jamais découpé');
  const illisible = comparerLectures({ texte1: '', reel: [''], scannees: [0], mots: [null] }, bornes);
  assert.equal(illisible.pieces[0].sur, false);
  const mixte = comparerLectures({ texte1: `${TICKET_A.join('\n')}\f`, reel: [TICKET_A.join('\n'), ''], scannees: [1], mots: [[]] }, bornes);
  assert.deepEqual([mixte.pieces.length, mixte.pieces[0].montant, mixte.pages2.length], [1, 1200, 2]);
  assert.deepEqual(pagesScannees(['a'.repeat(60), '', 'Page 2/2']), [1, 2]);
});

// ---------- serveur ----------
const V = 'a'.repeat(16), S1 = '1'.repeat(64), S2 = '2'.repeat(64);
const o = (/** @type {any} */ d) => ({ depot: d, porte: async () => ({ ok: true }), maintenant: () => '2025-12-20T10:00:00.000Z' });
const lecture = (/** @type {any} */ x = {}) => ({ sha256: S1, id: 'F1', nom: 'tickets.pdf', modifie: '2025-07-01T10:00:00Z', pages1: ['TOTAL 12,00', ''], pages2: [TICKET_A.join('\n'), TICKET_B.join('\n')], pieces: [], ...x });
const fiche = (/** @type {any[]} */ pieces, empreinte = S1) => ({ fichier: 'F1', nom: 'tickets.pdf', dossier: null, lu_le: 'x', empreinte, pieces });
const piece = (/** @type {any} */ x) => ({ rang: 1, type: 'ticket', vendeur: 'Magasin Essai', date: '2025-04-03', montant: 1200, page: 1, montant_verifie: false, montant_ocr: false, ...x });

test('op scansrobot : schéma fermé, secrets masqués, relu une seule fois par version, ancien texte jamais touché', async () => {
  const d = depotMemoire([]);
  d.etat.set(`texte-piece:${S1}`, { texte: 'ancien', origine: 'ocr' });
  assert.deepEqual((await repondreScans({ v: V, demander: [S1, S2, S1] }, o(d))).manquants, [S1, S2]);
  assert.equal((await repondreScans({ v: V, ranger: lecture({ pages1: ['Mot de passe : Zq8kLp3x', ''] }) }, o(d))).ok, true);
  assert.ok(!JSON.stringify(d.etat.get(CLE_SCAN + S1)).includes('Zq8kLp3x'));
  assert.equal(d.etat.get(`texte-piece:${S1}`).texte, 'ancien');
  assert.deepEqual((await repondreScans({ v: V, demander: [S1, S2] }, o(d))).manquants, [S2]);
  assert.deepEqual((await repondreScans({ v: 'b'.repeat(16), demander: [S1] }, o(d))).manquants, [S1], 'nouvelle version : relu une fois');
  for (const x of [{ pages2: ['une seule'] }, { pieces: [{ page: 3, montant: 1, preuve: 'tva', date: null, sur: false, raisons: ['date-incertaine'] }] }, { pieces: [{ page: 1, montant: 1.5, preuve: 'tva', date: null, sur: false, raisons: ['date-incertaine'] }] },
    { pieces: [{ page: 1, montant: 1, preuve: 'tva', date: null, sur: true, raisons: ['date-incertaine'] }] }, { pieces: [{ page: 1, montant: 1, preuve: 'tva', date: null, sur: false, raisons: ['autre'] }] }, { sha256: 'zz' }]) {
    assert.equal((await repondreScans({ v: V, ranger: lecture(x) }, o(d))).ok, false, JSON.stringify(x));
  }
  assert.equal((await repondreScans({ demander: [S1] }, o(d))).ok, false);
  assert.equal(opAutorisee('scansrobot', 'x/y/.github/workflows/compta-journal.yml@refs/heads/main'), false);
});

test('pièce notée retrouvée dans le scan : montant ET date, sur SA page seulement', () => {
  const s = { pages1: ['', ''], pages2: [TICKET_A.join('\n'), TICKET_B.join('\n')] };
  assert.equal(pieceDansLeScan(piece({}), s), 2);
  assert.equal(pieceDansLeScan(piece({ page: 2 }), s), null, 'le montant d’un autre ticket ne prouve rien');
  assert.equal(pieceDansLeScan(piece({ page: 9 }), s), null);
  assert.equal(pieceDansLeScan(piece({ montant: 1201 }), s), null);
  assert.equal(pieceDansLeScan(piece({ date: null }), s), null);
  assert.equal(pieceDansLeScan(piece({ page: null }), s), null, 'page inconnue dans un lot de tickets');
  const un = { pages1: [''], pages2: [TICKET_A.join('\n')] };
  assert.equal(pieceDansLeScan(piece({ montant: -1200, page: null }), un), 2, 'une seule page : avoir retrouvé');
  // relecture 1 (GRAVE) : montant et date de deux lecteurs, de deux tickets d'une page, entier nu, hors taxe, échéance
  assert.equal(pieceDansLeScan(piece({}), { pages1: ['TOTAL 12,00'], pages2: ['le 03/04/2025 10:22'] }), null);
  assert.equal(pieceDansLeScan(piece({}), { pages1: [''], pages2: ['TOTAL 12,00\fle 03/04/2025 10:22'] }), null);
  assert.equal(pieceDansLeScan(piece({}), { pages1: ['TOTAL 12,00\nle 03/04/2025 10:22'], pages2: ['a\fb'] }), null, 'lecteur 1 ne sépare pas deux tickets');
  assert.equal(pieceDansLeScan(piece({}), { pages1: ['TOTAL 12,00\nle 03/04/2025 10:22'], pages2: ['illisible'] }), 1);
  assert.equal(pieceDansLeScan(piece({}), { pages1: [''], pages2: ['12 vis\nTOTAL 15,00\nle 03/04/2025 10:22'] }), null);
  assert.equal(pieceDansLeScan(piece({}), { pages1: [''], pages2: ['TOTAL HT 12,00\nle 03/04/2025'] }), null);
  assert.equal(pieceDansLeScan(piece({}), { pages1: [''], pages2: ['TOTAL TTC 12,00\néchéance le 03/04/2025'] }), null);
  // document d'une seule pièce sûre : total et date sur deux pages ; pas sûre = page exigée
  const deux = { pages1: ['', ''], pages2: ['Facture du 03/04/2025', 'TOTAL TTC 12,00'] };
  assert.equal(pieceDansLeScan(piece({}), { ...deux, pieces: [{ sur: true }] }), 2);
  assert.equal(pieceDansLeScan(piece({}), { ...deux, pieces: [{ sur: false }] }), null);
});

test('finir : pièces sans preuve rejugées et écrites une fois ; fiche d’un autre contenu laissée ; montant_verifie jamais changé', async () => {
  const d = depotMemoire([]);
  d.etat.set('base-pieces:lmnp:2025:F1', fiche([piece({}), piece({ rang: 2, montant: 730, date: '2025-06-09', page: 2 }), piece({ rang: 3, montant: 999 })]));
  d.etat.set('base-pieces-index:lmnp:2025', { ids: ['F1'], nb: { F1: 3 } });
  await repondreScans({ v: V, ranger: lecture() }, o(d));
  const r = await repondreScans({ finir: true, an: 2025 }, o(d));
  assert.deepEqual([r.ok, r.a_prouver, r.relues, r.prouvees], [true, 3, 3, 2]);
  const ps = d.etat.get('base-pieces:lmnp:2025:F1').pieces;
  assert.deepEqual(ps.map((/** @type {any} */ p) => [p.montant_ocr, p.montant_verifie]), [[true, false], [true, false], [false, false]]);
  assert.equal(ps[0].ocr_par, `lecteur-2:${V}`);
  assert.equal((await rejugerScans(d, 2025)).prouvees, 0, '2e passage : rien à refaire');
  d.etat.set('base-pieces:lmnp:2025:F1', fiche([piece({})], S2));
  assert.equal((await rejugerScans(d, 2025)).prouvees, 0, 'autre empreinte : pas de scan lu');
});

// ---------- robot ----------
const scan = { id: 'F1', nom: 'x.pdf', modifie: '2025-07-01T10:00:00Z', sha: S1, texte: TICKET_A.join('\n') };
test('étape du robot : lu une fois, journal sans aucun montant, second lecteur absent = écart et non silence', async () => {
  const d = depotMemoire([]), appel = async (/** @type {string} */ q, /** @type {any} */ c) => { assert.equal(q, 'op=scansrobot'); return repondreScans(c, o(d)); };
  /** @type {string[]} */ const journal = []; let lus = 0;
  const x = { an: 2025, scans: [scan, scan], appel, telecharger: async () => ({ octets: Buffer.from('x'), sha: S1 }), aujourdhui: '2025-12-31', version: V, pret: () => true,
    lire: () => { lus++; return { reel: [''], scannees: [0], mots: [place(TICKET_A)] }; }, log: (/** @type {string} */ l) => { journal.push(l); } };
  assert.deepEqual(await etapeScans(x), { erreur: null, lus: 1 });
  assert.deepEqual(await etapeScans(x), { erreur: null, lus: 0 });
  assert.equal(lus, 1);
  assert.equal(d.etat.get(CLE_SCAN + S1).pieces[0].sur, true);
  assert.ok(!/12,00|1200|x\.pdf|F1/.test(journal.join('\n')));
  const e = depotMemoire([]), appelE = async (/** @type {string} */ _q, /** @type {any} */ c) => repondreScans(c, o(e));
  assert.match(String((await etapeScans({ ...x, appel: appelE, pret: () => false })).erreur), /second lecteur absent, 1 scan/);
  assert.match(String((await etapeScans({ ...x, appel: appelE, lire: () => { throw new Error('PDF abîmé'); } })).erreur), /1 lecture\(s\) en erreur/);
  assert.equal(e.etat.has(CLE_SCAN + S1), false);
  assert.match(journal.join('\n'), /1 en erreur \(Error 1\)/, 'cause au journal, sans le message');
  assert.ok(!journal.join('\n').includes('PDF abîmé'));
  assert.match(String((await etapeScans({ ...x, appel: async () => ({ ok: false }) })).erreur), /indisponible/);
});

test('envoi trop lourd : pages de texte réel allégées, jamais les pages scannées ; aucune page = second lecteur non lancé', async () => {
  const d = depotMemoire([]); /** @type {any} */ let envoi = null;
  const gros = Array.from({ length: 90 }, () => 'é'.repeat(30000)), appel = async (/** @type {string} */ _q, /** @type {any} */ c) => { if (c.ranger) envoi = c; return repondreScans(c, o(d)); };
  const r = await etapeScans({ an: 2025, scans: [{ ...scan, texte: ['scan lu', ...gros].join('\f') }], appel, telecharger: async () => ({ octets: Buffer.from('x'), sha: S1 }), aujourdhui: '2025-12-31', version: V, pret: () => true,
    lire: () => ({ reel: ['', ...gros], scannees: [0], mots: [place(TICKET_A)] }), log: () => {} });
  assert.deepEqual(r, { erreur: null, lus: 1 });
  assert.ok(Buffer.byteLength(JSON.stringify(envoi)) < 4_000_000);
  assert.deepEqual([envoi.ranger.pages1[0], envoi.ranger.pages1[1]], ['scan lu', '']);
  assert.deepEqual(motsLecteur2(Buffer.from('x'), []), []);
});

test('workflow : paquets du second lecteur épinglés par empreinte ; premier lecteur inchangé (ses scans ne sont pas relus)', () => {
  const yml = readFileSync(new URL('../.github/workflows/compta-classement.yml', import.meta.url), 'utf8'), paquets = readFileSync(new URL('../compta/preuves/ocr2-paquets.txt', import.meta.url), 'utf8');
  assert.match(yml, /--require-hashes[^\n]*ocr2-paquets\.txt/);
  assert.match(yml, /OCR2_PYTHON: \$\{\{ runner\.temp \}\}\/ocr2\/bin\/python/);
  for (const l of paquets.split('\n').filter((x) => /^[a-z]/i.test(x))) assert.match(l, /^[A-Za-z0-9._-]+==[\w.]+ \\$/, l);
  execFileSync('python3', ['-c', 'import ast,sys; ast.parse(open(sys.argv[1]).read())', new URL('../compta/preuves/ocr2.py', import.meta.url).pathname]);
});
