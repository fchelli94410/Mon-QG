// Feuille de route, action 14 : scans lus par deux lecteurs gratuits. Tout est inventé (aucune vraie donnée dans le dépôt).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import yaml from 'js-yaml';
import { dates, lignesDesMots, montants, pieceRetrouvee, ticketsDeLaPage } from '../compta/preuves/lecture-scan.js';
import { etapeScans, motsLecteur2, pagesScannees, textesDesLecteurs } from '../compta/preuves/scans.mjs';
import { ligneUtile } from '../compta/preuves/a-valider.js';
import { CLE_PLACE, CLE_SCAN, pieceDansLeScan, rejugerScans, repondreScans } from '../api/_compta_scans.js';
import { opAutorisee } from '../api/_compta_acces.js';
import { depotMemoire } from '../api/_pieces.js';

/** lignes de texte → mots placés (une boîte par mot), à partir de x @param {string[]} lignes */
const place = (lignes, x = 0) => lignes.flatMap((l, i) => { let p = x; return l.split(' ').map((texte) => { const m = { texte, x0: p, x1: p + texte.length * 10, y0: i * 40, y1: i * 40 + 30 }; p = m.x1 + 10; return m; }); });
const TICKET_A = ['MAGASIN ESSAI', 'vis 10,00', 'TOTAL TTC 12,00', 'HT 10,00 TVA 2,00', 'CARTE 12,00', '03/04/2025 10:22'];
const VUE = { mots: place(TICKET_A), deg: 90, l: 400, h: 240 };
const TICKET_B = ['BOUTIQUE TEST', 'colle 7,30', 'TOTAL 7,30', 'CB 7,30', 'le 09/06/2025 18:04'];

test('montants et dates : formats français, heure collée à l’année, jamais un morceau de nombre', () => {
  assert.deepEqual(montants('1 234,56 € puis 12.30 et 1.234,00'), [123456, 1230, 123400]); // inventé
  assert.deepEqual(montants('réf 12,345 ; 1.2.34 ; 3,5'), []);
  assert.deepEqual(dates('12/07/202518:04'), ['2025-07-12']);
  assert.deepEqual(dates('le 1er août 2025, 5.6.25, 2025-02-03').sort().reverse(), ['2025-08-01', '2025-02-03'], 'mois à deux chiffres exigé en chiffres');
  assert.deepEqual(dates('32/01/2025 30/02/2025 12/07/2025123'), []);
});

test('montant retrouvé : sur une ligne de total seulement ; relectures 1 et 2 : jamais hors taxe, TVA, remise, espèces rendues, fidélité, report, solde', () => {
  const D = 'le 03/04/2025 10:22', vu = (/** @type {number} */ m, /** @type {string[]} */ ...l) => pieceRetrouvee([D, ...l], m, '2025-04-03');
  for (const l of ['TOTAL TTC 12,00', 'CB 12,00', 'NET A PAYER 12,00', 'Montant prélevé 12,00', '20% 10,00 2,00 12,00 total']) assert.equal(vu(1200, l), true, l);
  for (const l of ['vis 12,00', 'TOTAL HT 12,00', 'Total hors taxes 12,00', 'Total TVA 12,00', 'Montant TVA 12,00', 'Remise : 12,00', 'montant remis 12,00', 'ESPECES 12,00', 'rendu 12,00',
    'carte fidélité 12,00', 'solde cagnotte 12,00', 'à reporter total 12,00', 'Total articles 12,00', 'sous-total 12,00', 'acompte réglé 12,00', 'Solde précédent 12,00', 'Rappel du montant de la facture intermédiaire 12,00', '12 vis TOTAL 15,00', 'TOTAL 112,00']) assert.equal(vu(1200, l), false, l);
  assert.equal(vu(1000, 'TOTAL 10,00 2,00 12,00'), false, 'ligne HT TVA TTC : le TTC seulement');
});

test('date retrouvée : celle de la pièce ; relectures 1 et 2 : jamais une échéance ou un prélèvement, même annoncés sur la ligne d’avant', () => {
  const vu = (/** @type {string[]} */ ...l) => pieceRetrouvee(['TOTAL TTC 12,00', ...l], 1200, '2025-04-03');
  for (const l of [['Facture du 03/04/2025'], ['Date : 03/04/2025'], ['03 avril 2025'], ['03/04/202510:22'], ['échéance 03/05/2025', 'Facture du 03/04/2025']]) assert.equal(vu(...l), true, l.join(' | '));
  for (const l of [['échéance 03/04/2025'], ['Date d’échéance : 03/04/2025'], ['Echeance :', '03/04/2025'], ['Date d’échéance Montant', '03/04/2025 12,00'], ['Montant prélevé', '03/04/2025'], ['Montant prélevé', 'le 03/04/2025'], ['Montant prélevé 12,00', 'le 03/04/2025'], ['Echéance', 'date : 03/04/2025'], ['valable jusqu’au 03/04/2025'],
    ['prélevé le 03/04/2025'], ['04/04/2025']]) assert.equal(vu(...l), false, l.join(' | '));
  assert.equal(pieceRetrouvee([...TICKET_A, ...TICKET_B], 1200, '2025-06-09'), false, 'deux tickets l’un sous l’autre : jamais mélangés');
});

test('deux tickets côte à côte séparés, même au même total ; un seul ticket reste entier', () => {
  const deux = ticketsDeLaPage([...place(TICKET_A), ...place(TICKET_B, 600)]);
  assert.deepEqual(deux.map(lignesDesMots), [TICKET_A, TICKET_B]);
  assert.equal(ticketsDeLaPage([...place(TICKET_A), ...place(TICKET_A.map((l) => l.replace('03/04', '17/04')), 600)]).length, 2, 'relecture 2 : le second ne disparaît pas');
  assert.equal(ticketsDeLaPage(place(TICKET_A)).length, 1);
});

test('textes des deux lecteurs : page de texte réel gardée une fois, tickets séparés, page illisible comptée', () => {
  const t = textesDesLecteurs({ texte1: 'un\fdeux\ftrois', reel: ['', 'deux', ''], scannees: [0, 2], mots: [[...place(TICKET_A), ...place(TICKET_B, 600)], null] });
  assert.deepEqual(t, { pages1: ['un', 'deux', 'trois'], pages2: [`${TICKET_A.join('\n')}\f${TICKET_B.join('\n')}`, '', ''], illisibles: 1 });
  assert.deepEqual(pagesScannees(['a'.repeat(60), '', 'Page 2/2']), [1, 2]);
});

// ---------- serveur ----------
const V = 'a'.repeat(16), S1 = '1'.repeat(64), S2 = '2'.repeat(64);
const o = (/** @type {any} */ d) => ({ depot: d, porte: async () => ({ ok: true }), maintenant: () => '2025-12-20T10:00:00.000Z' });
const lecture = (/** @type {any} */ x = {}) => ({ sha256: S1, id: 'F1', nom: 'tickets.pdf', modifie: '2025-07-01T10:00:00Z', pages1: ['TOTAL 12,00', ''], pages2: [TICKET_A.join('\n'), TICKET_B.join('\n')], ...x });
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
  for (const x of [{ pages2: ['une seule'] }, { pages1: [], pages2: [] }, { pages1: [1, 2] }, { modifie: 'hier' }, { id: '' }, { sha256: 'zz' }]) {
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
  assert.equal(pieceDansLeScan(piece({}), { pages1: ['', ''], pages2: ['TOTAL 12,00', 'le 03/04/2025'] }), null, 'relecture 2 : montant et date de deux pages');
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
  const x = { an: 2025, scans: [scan, scan], appel, telecharger: async () => ({ octets: Buffer.from('x'), sha: S1 }), version: V, pret: () => true,
    lire: () => { lus++; return { reel: [''], scannees: [0], vues: [VUE] }; }, log: (/** @type {string} */ l) => { journal.push(l); } };
  assert.deepEqual(await etapeScans(x), { erreur: null, lus: 1 });
  assert.deepEqual(await etapeScans(x), { erreur: null, lus: 0 });
  assert.equal(lus, 1);
  assert.deepEqual(d.etat.get(CLE_SCAN + S1).pages2, [TICKET_A.join('\n')]);
  assert.ok(!/12,00|1200|x\.pdf|F1/.test(journal.join('\n')));
  const e = depotMemoire([]), appelE = async (/** @type {string} */ _q, /** @type {any} */ c) => repondreScans(c, o(e));
  assert.match(String((await etapeScans({ ...x, appel: appelE, pret: () => false })).erreur), /second lecteur absent, 1 scan/);
  assert.match(String((await etapeScans({ ...x, appel: appelE, lire: () => { throw new Error('PDF abîmé'); } })).erreur), /1 lecture\(s\) en erreur/);
  assert.equal(e.etat.has(CLE_SCAN + S1), false);
  assert.match(journal.join('\n'), /1 en erreur \(Error 1\)/, 'cause au journal, sans le message');
  assert.ok(!journal.join('\n').includes('PDF abîmé'));
  assert.match(String((await etapeScans({ ...x, appel: async () => ({ ok: false }) })).erreur), /indisponible/);
});

test('étape du robot : place des lignes rangée pour un papier encore en doute, sans relire le scan lu à ce passage ; scan relu seulement si besoin', async () => {
  const d = depotMemoire([]); let lus = 0; /** @type {string[]} */ const journal = [];
  d.etat.set('base-pieces:lmnp:2025:F1', fiche([piece({ montant: 999 })])); d.etat.set('base-pieces-index:lmnp:2025', { ids: ['F1'], nb: { F1: 1 } });
  const x = { an: 2025, scans: [scan], appel: async (/** @type {string} */ _q, /** @type {any} */ c) => repondreScans(c, o(d)), telecharger: async () => ({ octets: Buffer.from('x'), sha: S1 }), version: V, pret: () => true,
    lire: () => { lus++; return { reel: [''], scannees: [0], vues: [VUE] }; }, log: (/** @type {string} */ l) => { journal.push(l); } };
  assert.deepEqual(await etapeScans(x), { erreur: null, lus: 1 });
  assert.equal(lus, 1);
  assert.equal(d.etat.get(CLE_PLACE + S1).pages[0].lignes.length, TICKET_A.filter((/** @type {any} */ l) => ligneUtile(JSON.stringify(l))).length, 'seulement les lignes avec un montant ou une date');
  d.etat.delete(CLE_PLACE + S1);
  assert.match(String((await etapeScans({ ...x, lire: () => { throw new Error('non'); } })).erreur), /1 scan\(s\) sans place/);
  assert.deepEqual(await etapeScans(x), { erreur: null, lus: 0 });
  assert.equal(lus, 2, 'scan lu par un ancien passage : relu une fois pour la place de ses lignes');
  assert.match(journal[journal.length - 1], /1 scan\(s\) en doute, 1 placé/);
});

test('envoi trop lourd : pages de texte réel allégées, jamais les pages scannées ; aucune page = second lecteur non lancé', async () => {
  const d = depotMemoire([]); /** @type {any} */ let envoi = null;
  const gros = Array.from({ length: 90 }, () => 'é'.repeat(30000)), appel = async (/** @type {string} */ _q, /** @type {any} */ c) => { if (c.ranger) envoi = c; return repondreScans(c, o(d)); };
  const r = await etapeScans({ an: 2025, scans: [{ ...scan, texte: ['scan lu', ...gros].join('\f') }], appel, telecharger: async () => ({ octets: Buffer.from('x'), sha: S1 }), version: V, pret: () => true,
    lire: () => ({ reel: ['', ...gros], scannees: [0], vues: [VUE] }), log: () => {} });
  assert.deepEqual(r, { erreur: null, lus: 1 });
  assert.ok(Buffer.byteLength(JSON.stringify(envoi)) < 4_000_000);
  assert.deepEqual([envoi.ranger.pages1[0], envoi.ranger.pages1[1]], ['scan lu', '']);
  assert.deepEqual(motsLecteur2(Buffer.from('x'), []), []);
});

test('workflow : paquets du second lecteur épinglés par empreinte ; premier lecteur inchangé (ses scans ne sont pas relus)', () => {
  const yml = readFileSync(new URL('../.github/workflows/compta-classement.yml', import.meta.url), 'utf8'), paquets = readFileSync(new URL('../compta/preuves/ocr2-paquets.txt', import.meta.url), 'utf8');
  assert.match(yml, /--require-hashes[^\n]*ocr2-paquets\.txt/);
  assert.match(yml, /OCR2_PYTHON: \$\{\{ runner\.temp \}\}\/ocr2\/bin\/python/);
  const noms = paquets.split('\n').filter((x) => /^[a-z]/i.test(x));
  assert.ok(noms.length >= 10);
  for (const l of noms) assert.match(l, /^[A-Za-z0-9._-]+==[\w.]+ (?:\\$|--hash=sha256:[0-9a-f]{64} )/, l);
  execFileSync('python3', ['-c', 'import ast,sys; ast.parse(open(sys.argv[1]).read())', new URL('../compta/preuves/ocr2.py', import.meta.url).pathname]);
});

test('tous les robots GitHub sont lisibles (22/12/2026 : un « : » dans une commande a rendu le robot Classement illisible, donc arrêté)', () => {
  const dossier = new URL('../.github/workflows/', import.meta.url), fichiers = readdirSync(dossier).filter((f) => /\.ya?ml$/.test(f));
  assert.ok(fichiers.length > 5);
  for (const f of fichiers) {
    const w = /** @type {any} */ (yaml.load(readFileSync(new URL(f, dossier), 'utf8')));
    for (const [nom, j] of Object.entries(w.jobs)) for (const e of j.steps || []) assert.ok(typeof e.uses === 'string' || typeof e.run === 'string', `${f} › ${nom} : étape sans commande lisible`);
  }
});
