// Lot tickets-1 : un ticket montré seul quand sa page en porte plusieurs, sur la place donnée par deux lecteurs. Tout est inventé.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compterPapiers, imageDuPapier, listePapiers, repondrePapier } from '../api/_compta_a_valider.js';
import { lireMarques, noterPlacesTickets } from '../api/_compta_places_tickets.js';
import { CLE_PLACE, CLE_SCAN, rejugerScans } from '../api/_compta_scans.js';
import { CLE_REPONSES, cleReponse } from '../compta/preuves/a-valider.js';
import { CLE_PLACES, memePlace, motsDePlace, seRecouvrent, zoneDroite } from '../compta/preuves/place-ticket.js';
import { depotMemoire } from '../api/_pieces.js';

const S1 = '1'.repeat(64), S2 = '2'.repeat(64), LE = '2025-12-20T10:00:00.000Z', D = 'le 03/04/2025 10:22';
const piece = (/** @type {any} */ x = {}) => ({ rang: 1, type: 'ticket', vendeur: 'Magasin Essai', date: '2025-04-03', montant: 1200, page: null, montant_verifie: false, montant_ocr: false, ...x });
const A = [0.02, 0.02, 0.45, 0.4], B = [0.55, 0.02, 0.98, 0.4], C = [0.02, 0.5, 0.45, 0.98];
const lec = (/** @type {any} */ x = {}) => [{ lecteur: 'un', montant: '12,00', date: '2025-04-03', page: 1, place: A, ...x }, { lecteur: 'deux', montant: '12,00', date: '2025-04-03', page: 1, place: A, ...x }];
function monde(/** @type {any[]} */ pieces, /** @type {any} */ plus = {}) {
  const d = depotMemoire([]);
  d.etat.set('base-pieces-index:lmnp:2025', { ids: ['F1'], nb: { F1: pieces.length }, maj: LE });
  d.etat.set('base-pieces:lmnp:2025:F1', { fichier: 'F1', nom: plus.nom || 'tickets.pdf', dossier: null, empreinte: S1, pieces: structuredClone(pieces) });
  d.etat.set(CLE_SCAN + S1, { v: 'a'.repeat(16), pages1: [plus.p1 ?? ''], pages2: [plus.p2 ?? ''] });
  d.etat.set('base-banque:2025', { maj: LE, lignes: [] });
  return d;
}
let n = 0;
const o = (/** @type {any} */ d) => ({ depot: d, porte: async () => ({ ok: true }), maintenant: () => new Date(Date.parse(LE) + n++).toISOString(), aujourdhui: '2025-12-20' });
const noter = (/** @type {any} */ d, /** @type {any[]} */ tickets, sha = S1) => /** @type {Promise<any>} */ (noterPlacesTickets({ an: 2025, empreinte: sha, tickets }, o(d)));
const liste = async (/** @type {any} */ d) => (await listePapiers({ an: 2025 }, o(d))).papiers;
const sansMarque = (/** @type {any} */ d) => JSON.stringify([...d.etat].filter(([k]) => !k.startsWith(CLE_PLACES)));
const PIECES = [piece(), piece({ rang: 2, montant: 900, vendeur: 'Autre' }), piece({ rang: 3, date: null })];

test('ticket demandé, place donnée : page, place en mots, choix et cadres du ticket seul ; les questions ne changent pas ; rien d’autre écrit', async () => {
  const d = monde(PIECES, { p2: `TOTAL 17,00\n${D}\fTOTAL 9,00\nle 04/04/2025 11:00` }); // inventé
  d.etat.set(CLE_PLACE + S1, { v: 'x', pages: [{ page: 1, deg: 0, ratio: 0.7, lignes: [['TOTAL 17,00', 0.1, 0.3, 0.4, 0.32, 0], ['TOTAL 9,00', 0.6, 0.3, 0.9, 0.32, 1]] }] }); // inventé
  const avant = await liste(d), base = sansMarque(d);
  assert.deepEqual(avant[0].questions[0].choix.map((/** @type {any} */ x) => x.valeur), [1200, 1700, 900], 'sans place : écran comme avant');
  assert.deepEqual([avant[0].place, avant[0].vue, avant[0].tickets], [undefined, undefined, 2]);
  assert.deepEqual(await noter(d, [{ rang: 1, demander: true, lectures: lec() }]), { ok: true, tickets: 1, encore_demandes: 1 });
  const [p, autre] = await liste(d);
  assert.deepEqual([p.page, p.place, p.tickets, p.vue], [1, 'en haut à gauche', 1, '1-200-200-4500-4000']);
  assert.deepEqual(p.questions.map((/** @type {any} */ x) => x.champ), avant[0].questions.map((/** @type {any} */ x) => x.champ));
  assert.deepEqual(p.questions[0].choix.map((/** @type {any} */ x) => [x.valeur, x.cadre && x.cadre.map((/** @type {number} */ v) => Math.round(v * 100))]), [[1200, null], [1700, [21, 71, 85, 76]]]);
  assert.ok(Math.abs(p.ratio - (0.7 * 0.47) / 0.42) < 1e-9);
  assert.deepEqual(autre, avant[1], 'l’autre ticket n’a pas bougé');
  assert.equal(sansMarque(d), base, 'pièces, liens et réponses identiques');
});

test('relecture (GRAVE) : ce que les deux lecteurs ont lu est toujours proposé, jamais la note seule avec un « Oui » ; rien pu lire = les choix de la page ; échéance jamais proposée', async () => {
  const choix = async (/** @type {any} */ x) => { const d = monde([piece()], { p2: `TOTAL 17,00\nÉchéance\n05/05/2025\n${D}` }); d.etat.set(CLE_PLACE + S1, { v: 'x', pages: [{ page: 1, deg: 0, ratio: 0.7, lignes: [['05/05/2025', 0.1, 0.3, 0.4, 0.32, 0]] }] }); assert.equal((await noter(d, [{ rang: 1, demander: true, lectures: x }])).ok, true); return (await liste(d))[0].questions.map((/** @type {any} */ y) => y.choix.map((/** @type {any} */ z) => z.valeur)); }; // inventé
  assert.deepEqual((await choix(lec({ montant: '17,00' })))[0], [1200, 1700]); // inventé
  assert.deepEqual((await choix(lec({ montant: 'effacé' })))[0], [1200, 1700]);
  const [a, b] = lec(); assert.deepEqual((await choix([a, { ...b, montant: '13,00' }]))[0], [1200, 1300]); // inventé
  assert.ok(!(await choix(lec({ montant: '17,00' }))).flat().includes('2025-05-05')); // inventé
});

test('page tournée : la place est donnée avant redressement, les cadres et les mots après ; ligne ou page pas lue par le robot : choix de la note, aucun cadre', async () => {
  assert.deepEqual([90, 180, 270, 0].map((g) => zoneDroite([0, 0, 0.25, 0.5], g)), [[0.5, 0, 1, 0.25], [0.75, 0.5, 1, 1], [0, 0.75, 0.5, 1], [0, 0, 0.25, 0.5]]);
  const d = monde([piece()]);
  d.etat.set(CLE_PLACE + S1, { v: 'x', pages: [{ page: 1, deg: 90, ratio: 1.4, lignes: [['TOTAL 12,00', 0.65, 0.1, 0.95, 0.12, 0]] }] }); // inventé
  await noter(d, [{ rang: 1, demander: true, lectures: lec() }]);
  const [p] = await liste(d);
  assert.deepEqual([p.deg, p.place], [90, 'en haut à droite']);
  assert.ok(p.questions[0].choix[0].cadre.every((/** @type {number} */ v) => v > 0 && v < 1));
  d.etat.delete(CLE_PLACE + S1);
  const [r] = await liste(d);
  assert.deepEqual([r.ratio, r.questions.map((/** @type {any} */ x) => x.choix)], [null, [[{ valeur: 1200, cadre: null, intitule: '' }], [{ valeur: '2025-04-03', cadre: null, intitule: '' }]]]);
  assert.deepEqual([[0, 0, 1, 1], [0, 0, 1, 0.3], [0.35, 0.35, 0.65, 0.65], [0.7, 0.7, 1, 1], [0, 0.1, 0.3, 0.9]].map((z) => motsDePlace(/** @type {any} */ (z))), ['', 'en haut', 'au milieu', 'en bas à droite', 'à gauche']);
});

test('plus demandé : lu pareil et égal à la note, date absente de la note, ou effacé pour les deux ; la pièce reste sans preuve, robot compris', async () => {
  const d = monde([...PIECES, piece({ rang: 4, montant: 500, date: null })]), base = sansMarque(d);
  assert.equal((await compterPapiers(2025, null, d)).attente, 4);
  const r = await noter(d, [{ rang: 1, demander: false, lectures: lec({ place: undefined }) }, { rang: 3, demander: false, lectures: lec() }, { rang: 4, demander: false, lectures: lec({ montant: '5,00', date: 'effacé', place: B }) }]);
  assert.deepEqual(r, { ok: true, tickets: 3, encore_demandes: 0 });
  assert.deepEqual([(await liste(d)).map((/** @type {any} */ p) => p.vendeur), (await compterPapiers(2025, null, d)).attente], [['Autre'], 1]);
  assert.equal(sansMarque(d), base);
  assert.equal((await rejugerScans(d, 2025)).a_prouver, 4, 'aucune pièce prouvée par une marque');
  assert.equal((await noter(d, [{ rang: 1, demander: true }])).ok, true);
  assert.equal((await liste(d)).length, 2, 'retiré à tort : un nouvel envoi le remet');
});

test('reste demandé, rien écrit : lecteurs en désaccord, autre que la note, un seul effacé, champ absent, montant lu sans note', async () => {
  const d = monde([piece(), piece({ rang: 2, montant: null })]), base = JSON.stringify([...d.etat]);
  const [a, b] = lec();
  for (const [l, m] of /** @type {[any, RegExp][]} */ ([[[a, { ...b, montant: '13,00' }], /ne lisent pas pareil/], [lec({ montant: '13,00' }), /différente de la note/], [lec({ date: '2025-04-04' }), /différente de la note/], [[a, { ...b, date: 'effacé' }], /ne lisent pas pareil/],
    [lec({ date: undefined }), /chaque lecteur/], [lec({ date: '' }), /chaque lecteur/], [lec({ montant: null }), /chaque lecteur/], [lec({ montant: 'effacé', date: '2025-04-04' }), /différente/], [lec({ date: '2025-12-24' }), /chaque lecteur/]])) { // inventé
    const r = await noter(d, [{ rang: 1, demander: false, lectures: l }]);
    assert.match(r.erreur, m, JSON.stringify(l)); assert.match(r.erreur, /ticket 1 : .*rien écrit/);
  }
  assert.match((await noter(d, [{ rang: 2, demander: false, lectures: lec() }])).erreur, /différente de la note/);
  assert.equal(JSON.stringify([...d.etat]), base);
});

test('refus sans rien écrire : lecteurs, places, page, photo, pièce inconnue ; un ticket refusé = aucun posé', async () => {
  const d = monde(PIECES), base = JSON.stringify([...d.etat]), [a, b] = lec(), t = (/** @type {any} */ x) => [{ rang: 1, demander: true, lectures: lec(), ...x }];
  for (const [x, m] of /** @type {[any, RegExp][]} */ ([[t({ lectures: [a, { ...b, lecteur: 'UN ' }] }), /deux lecteurs/], [t({ lectures: [a] }), /deux lectures/], [t({ lectures: [a, null] }), /deux lectures/], [t({ demander: false, lectures: undefined }), /deux lectures/], [t({ demander: 'non' }), /obligatoires/], [[null], /obligatoires/],
    [t({ lectures: [a, { ...b, place: undefined }] }), /place attendue des deux/], [t({ lectures: lec({ place: undefined }) }), /place du ticket/], [t({ lectures: [a, { ...b, place: B }] }), /même endroit/], [t({ lectures: lec({ place: [0, 0, 1.2, 0.5] }) }), /place attendue/], [t({ lectures: lec({ place: [0, 0, 0.02, 0.5] }) }), /place attendue/], [t({ lectures: lec({ place: ['0', 0, 1, 1] }) }), /place attendue/],
    [t({ lectures: lec({ montant: '-12,00' }) }), /chaque lecteur/], [t({ lectures: [a, { ...b, montant: '12,00 EUR' }] }), /chaque lecteur/], [t({ lectures: [a, { ...b, date: '03/04/2025' }] }), /chaque lecteur/], [t({ lectures: lec({ montant: undefined }) }), /chaque lecteur/], // inventé
    [t({ lectures: lec({ page: 2 }) }), /page absente/], [t({ lectures: lec({ page: undefined }) }), /page absente/], [t({ lectures: [a, { ...b, page: 2 }] }), /même page/], [t({ rang: 9 }), /inconnue/], [[...t({}), ...t({})], /deux fois/], [[...t({}), { rang: 2, demander: true, lectures: lec() }], /tickets 1 et 2 : même endroit/], [[], /1 à 20 tickets/]])) assert.match((await noter(d, x)).erreur, m, JSON.stringify(x));
  assert.match((await noter(d, t({}), S2)).erreur, /inconnue/);
  assert.match((await noter(monde([piece({ page: 2 })], {}), t({}))).erreur, /différente de la note/);
  assert.match((await noter(monde(PIECES, { nom: 'photo.jpg' }), t({}))).erreur, /photo/);
  assert.match((await noter(monde([piece({ montant_ocr: true })]), t({}))).erreur, /déjà prouvée/);
  assert.equal(JSON.stringify([...d.etat]), base);
});

test('deux tickets : la zone gardée contient les deux lectures ; envoi suivant sur la place d’un autre refusé ; marque d’une pièce notée autrement ignorée', async () => {
  const d = monde(PIECES), [a, b] = lec(), g = [0.04, 0.03, 0.47, 0.42];
  assert.ok(memePlace(/** @type {any} */ (A), /** @type {any} */ (g)) && !seRecouvrent(/** @type {any} */ (A), /** @type {any} */ (B)));
  await noter(d, [{ rang: 1, demander: true, lectures: [a, { ...b, place: g }] }]);
  assert.deepEqual((await lireMarques(d, [S1])).get(cleReponse({ empreinte_fichier: S1, ...PIECES[0] }))?.zone, [0.02, 0.02, 0.47, 0.42]);
  assert.match((await noter(d, [{ rang: 2, demander: true, lectures: lec() }])).erreur, /même endroit de la page/);
  d.etat.get('base-pieces:lmnp:2025:F1').pieces[0].montant = 1300;
  assert.equal((await liste(d))[0].place, undefined, 'notée autrement : la question revient, page entière');
  assert.equal((await noter(d, [{ rang: 2, demander: true, lectures: lec() }])).ok, true, 'l’ancienne marque ne bloque plus');
});

test('réponse de l’utilisateur : gagne toujours, même partielle ou « je ne sais pas » ; annulée, le ticket sort de la liste ; réponse en route acceptée', async () => {
  for (const b of [{ champ: 'montant', valeur: 1200 }, { inconnu: true }]) {
    const d = monde([piece()]), cle = (await liste(d))[0].cle;
    assert.equal((await noter(d, [{ rang: 1, demander: false, lectures: lec() }])).ok, true);
    assert.equal((await liste(d)).length, 0);
    assert.equal(/** @type {any} */ (await repondrePapier({ an: 2025, cle, ...b }, o(d))).ok, true);
    const garde = structuredClone(d.etat.get(CLE_REPONSES + 2025));
    assert.equal((await liste(d)).length, 1);
    await noter(d, [{ rang: 1, demander: false, lectures: lec() }]);
    assert.deepEqual([(await liste(d)).length, d.etat.get(CLE_REPONSES + 2025)], [1, garde]);
    await repondrePapier({ an: 2025, cle, annuler: true, ...(b.champ ? { champ: b.champ } : {}) }, o(d));
    assert.equal((await liste(d)).length, 0);
  }
});

test('pannes : marque illisible = écran comme avant ; écriture perdue dite ; base en erreur rendue ; deux envois ensemble gardés tous les deux ; même fichier rangé deux fois', async () => {
  const d = monde(PIECES), [avant] = await liste(d);
  for (const m of [null, 'x', { demander: 'non' }, { demander: true, page: 1, zone: [0, 0, 3, 1], lectures: [] }]) { d.etat.set(CLE_PLACES + S1, { marques: { [avant.cle]: m } }); assert.deepEqual((await liste(d))[0], avant); }
  d.etat.set(CLE_PLACES + S1, 'abîmé'); assert.deepEqual((await liste(d))[0], avant);
  const e = monde(PIECES), ecrire = e.etatEcrire;
  e.etatEcrire = async () => undefined;
  assert.match((await noter(e, [{ rang: 1, demander: true, lectures: lec() }])).erreur, /non relue/);
  e.etatEcrire = async () => { throw new Error('base muette'); };
  await assert.rejects(noter(e, [{ rang: 1, demander: true, lectures: lec() }]), /muette/);
  e.etatEcrire = ecrire;
  await Promise.all([noter(e, [{ rang: 1, demander: true, lectures: lec() }]), noter(e, [{ rang: 2, demander: true, lectures: lec({ place: B }) }]), noter(e, [{ rang: 3, demander: true, lectures: lec({ place: C }) }])]);
  assert.deepEqual((await liste(e)).map((/** @type {any} */ p) => p.place), ['en haut à gauche', 'en haut à droite', 'en bas à gauche']);
  e.etat.set('base-pieces-index:lmnp:2025', { ids: ['F1', 'F2'], nb: { F1: 3, F2: 3 }, maj: LE });
  e.etat.set('base-pieces:lmnp:2025:F2', { ...e.etat.get('base-pieces:lmnp:2025:F1'), fichier: 'F2' });
  assert.equal((await liste(e)).length, 3);
  assert.equal((await noter(e, [{ rang: 1, demander: false, lectures: lec() }])).ok, true);
  assert.equal((await liste(e)).length, 2);
});

test('image : le ticket seul, redressé ; page demandée = page entière ; photo jamais découpée', async () => {
  const { createCanvas, loadImage } = await import('@napi-rs/canvas');
  // page 300 × 200 : ticket rouge en haut à gauche, bleu en haut à droite
  const flux = '1 0 0 rg 6 120 129 76 re f 0 0 1 rg 165 120 129 76 re f', pdf = Buffer.from(`%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]/Contents 4 0 R>>endobj\n4 0 obj<</Length ${flux.length}>>stream\n${flux}\nendstream endobj\ntrailer<</Root 1 0 R>>`);
  const f = (/** @type {Buffer} */ x, /** @type {string} */ t) => async () => ({ ok: true, status: 200, headers: new Headers({ 'content-type': t }), arrayBuffer: async () => x });
  const lire = async (/** @type {any} */ r) => { const im = await loadImage(r.octets), v = createCanvas(im.width, im.height), x = v.getContext('2d'); x.drawImage(im, 0, 0); const px = x.getImageData(0, 0, im.width, im.height).data; let rouge = 0, bleu = 0; for (let i = 0; i < px.length; i += 4) { if (px[i] > 200 && px[i + 2] < 80) rouge++; if (px[i + 2] > 200 && px[i] < 80) bleu++; } return { l: im.width, h: im.height, rouge: rouge / (px.length / 4), bleu }; };
  const d = monde([piece()]); await noter(d, [{ rang: 1, demander: true, lectures: lec() }]);
  const [{ cle }] = await liste(d), opt = { depot: d, fetch: f(pdf, 'application/pdf') };
  const seul = await lire(await imageDuPapier('j', { an: 2025, cle }, opt)), page = await lire(await imageDuPapier('j', { an: 2025, cle, page: 1 }, opt));
  assert.ok(seul.rouge > 0.8 && seul.bleu === 0, JSON.stringify(seul));
  assert.ok(page.bleu > 0 && Math.abs(page.l / page.h - 1.5) < 0.01);
  d.etat.set(CLE_PLACE + S1, { v: 'x', pages: [{ page: 1, deg: 90, ratio: 0.6667, lignes: [] }] });
  const droit = await lire(await imageDuPapier('j', { an: 2025, cle }, opt)), [p] = await liste(d);
  assert.ok(Math.abs(droit.l / droit.h / p.ratio - 1) < 0.02, `image et cadres de la même forme ${droit.l / droit.h} ${p.ratio}`);
  const png = createCanvas(30, 20).toBuffer('image/png');
  assert.equal(/** @type {any} */ (await imageDuPapier('j', { an: 2025, cle }, { depot: d, fetch: f(png, 'image/png') })).octets.length, png.length);
});
