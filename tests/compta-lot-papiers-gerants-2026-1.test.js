// Lot papiers-gerants-2026-1 (27/12/2026, étape 76) : comptes rendus des gérants triés par ce qui est imprimé, à partir de 2026.
// Textes inventés à la mise en page des vrais (pdftotext -layout) ; règles et lecteurs réels.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { rangerGerant } from '../api/_compta_faits_gerants.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';
import { INTERMEDIAIRES, listerPieces, telechargerPiece } from '../api/_compta_intermediaires.js';
import { candidat, identifier, moisDuNom, papiersDuJuge, reglesPapier } from '../compta/preuves/papier.js';
import { jugerSource } from '../compta/preuves/intermediaires.js';
import { textePapier } from '../compta/preuves/intermediaires.mjs';
import { LECTEURS } from '../compta/preuves/pieces.js';

const STUDIO = 'baltard-montevrain', RECAP = 'baltard-virements', HAVRE = 'poulet-le-havre';
const source = (/** @type {string} */ id) => /** @type {any} */ (INTERMEDIAIRES.sources.find((s) => s.id === id));
const R26 = (/** @type {string} */ id) => /** @type {any} */ (reglesPapier(id, 2026));
const place = (/** @type {string} */ g, /** @type {[string, number][]} */ l) => l.reduce((s, [v, fin]) => s.padEnd(fin - v.length) + v, g);
const LOT = /** @type {string} */ (/(\d{5})/.exec(source(STUDIO).motif)?.[1]);

const studio = (mois = 'NOVEMBRE 2026', loyer = '500.00', lot = LOT) => [
  place('', [['COMPTE-RENDU DE GERANCE', 80]]), `Période :        ${mois}                99999 VILLE`, `Référence :      001 - ${lot}                FRANCE`,
  place('C.A.   DESIGNATION', [['DEBIT', 98], ['CREDIT', 112]]), place('', [['Recettes', 56]]), '03              LOYERS ENCAISSES',
  place('                11/2026 LOCATAIRE FICTIF', [[`${loyer} €`, 112]]), place('                Sous-total sur la période', [[`${loyer} €`, 70]]),
  place('', [['Dépenses', 56]]), '99              ADMINISTRATION', place('                 Nos honoraires de gestion', [['20.00 €', 98]]),
  place('               Total sur la période', [['20.00 €', 98], [`${loyer} €`, 112]]),
  place('               Soit à votre crédit la somme de', [[`${(Number(loyer) - 20).toFixed(2)} €`, 112]]), ''].join('\n');
const recap = (fait = '18/11/2026') => [
  place('', [['COMPTE-RENDU DE GERANCE', 80]]), `Référence : 001 ${LOT}       Fait le : ${fait}                FRANCE`,
  place('C.A.   DESIGNATION', [['DEBIT', 86], ['CREDIT', 94]]), '       Etat récapitulatif de vos comptes', place(`       ${LOT}        1 rue Fictive`, [['480.00 €', 94]]),
  place('           Folio 1        Soit à vous devoir la somme de', [['480.00 €', 94]]), ''].join('\n');
const DET = 98, REC = 115, DEP = 132;
const ENT = (/** @type {string} */ g) => place(g, [['Détail', DET], ['Recettes', REC], ['Dépenses', DEP]]);
const havre = (du = '01/11/2026', au = '30/11/2026') => ['          Relevé de gérance                    1, rue Fictive', `Période du ${du} au ${au} - Nov 2026`,
  ENT(' IMMEUBLE - rue Fictive'), '  Lot fictif/1 Appartement', place('          Loyer', [['500,00', DET]]), place('          Total période', [['500,00', REC]]), '  Dépenses de l\'immeuble',
  place('              30/11/2026 Honoraires de gestion (500 x 5%)', [['25,00', DEP]]), place('                    Total      immeuble', [['500,00', REC], ['25,00', DEP]]), place('                                   Solde', [['475,00', REC]]), '',
  ENT(' RECAPITULATIF DU COMPTE'), place('              Solde précédent', [['0,00', REC]]), '              Récapitulatif par immeuble', place('              IMMEUBLE - rue Fictive', [['475,00', REC]]),
  place('                    Total du compte', [['475,00', REC], ['0,00', DEP]]), place('                                   Solde', [['475,00', REC]])].join('\n');
const FACTURE = 'ARTISAN FICTIF\nFacture au nom du gérant, voir votre relevé de gérance\nTotal 100,00\n';

/** papier rangé : texte et octets (par défaut propres à chaque papier) */
const pap = (/** @type {string} */ id, /** @type {string} */ nom, /** @type {string} */ texte, octets = id, modifie = 'j1') => ({ id, nom, modifie, texte, octetsSha: createHash('sha256').update(octets).digest('hex') });
/** robot simulé : liste, lecture de ce qui est demandé, rangement */
function banc(/** @type {string} */ id, an = 2026) {
  const faits = creerFaits(stockageMemoire()); let n = 0;
  const passe = async (/** @type {any[]} */ papiers, /** @type {any} */ autre = {}) => {
    const nu = papiers.map(({ texte: _t, octetsSha: _o, ...x }) => x), d = { faits, lister: /** @type {any} */ (async () => ({ sources: [{ id, annee: nu, precedente: [], ...autre }] })), maintenant: new Date(Date.UTC(2026, 11, 27, 0, n++)) };
    const a = /** @type {any} */ (await rangerGerant('j', an, id, {}, d)); if (!a.ok || a.deja || !a.aLire.length) return { ...a, demandes: [] };
    const demandes = a.aLire.map((/** @type {any} */ x) => x.id);
    return { .../** @type {any} */ (await rangerGerant('j', an, id, { fichiers: papiers.filter((x) => demandes.includes(x.id)) }, d)), demandes };
  };
  return { passe, jeu: async () => /** @type {any} */ (await faits.jeuActif(id, an)).valeur };
}
const juge = (/** @type {string} */ id, /** @type {any[]} */ papiers, an = 2026) => papiersDuJuge(papiers, an, R26(id), source(id).motif, (t, n) => LECTEURS[source(id).lecteur](t, n, source(id)));
const raisons = (/** @type {any} */ v) => v.a_prouver.filter((/** @type {any} */ x) => !/mois absent/.test(x.raison)).map((/** @type {any} */ x) => x.raison);
const loyers = (/** @type {any} */ v) => v.lignes.filter((/** @type {any} */ l) => l.classe === 'recette' && l.sens === 'credit').length;

test('règles : rien avant 2026 ni pour une autre source ; noms à ouvrir', () => {
  assert.equal(reglesPapier(STUDIO, 2025), null); assert.equal(reglesPapier('booking', 2026), null); assert.equal(reglesPapier('toString', 2026), null);
  for (const n of ['Compte rendu de gérance studio mai.pdf', 'Compte rendu gérant studio.pdf', '2026-05 - CRG.pdf', 'CRG-26-05.pdf', '2026-05 - Immo Baltard - Compte-rendu de gérance studio mai.pdf', `2026-12-15 - Pièce jointe à classer (CRG_26-12_001-${LOT}).pdf`, '2026-12-15 - (CRGR_26-12_1).PDF']) assert.ok(candidat(R26(STUDIO), n), n);
  for (const n of ['2026-05 - Facture.pdf', '2026-05 - Compte rendu AG.pdf', '2026-05 - Baltard.msg']) assert.ok(!candidat(R26(STUDIO), n), n);
  assert.deepEqual(moisDuNom('2026-12-15 - Relevé août 2025 (CRG_26-11_1) mailing'), [{ an: 2026, mois: 12 }, { an: 2026, mois: 11 }, { an: 2025, mois: 8 }]);
});

test('en-tête : chaque papier va dans sa source, quel que soit son nom', () => {
  const nomRecap = '2026-11 - Baltard - Compte rendu de gérance (CRG) - novembre.pdf', nomStudio = `2026-11 - Baltard - CRG détail lot ${LOT} - novembre.pdf`;
  assert.deepEqual(identifier(studio(), R26(STUDIO), nomRecap, source(STUDIO).motif), { nature: 'oui', periode: '2026-11' });
  assert.deepEqual(identifier(studio(), R26(RECAP), nomRecap, source(RECAP).motif), { nature: 'autre' });
  assert.deepEqual(identifier(recap(), R26(RECAP), nomStudio, source(RECAP).motif), { nature: 'oui', periode: '2026-11' });
  assert.deepEqual(identifier(recap(), R26(STUDIO), nomStudio, source(STUDIO).motif), { nature: 'autre' });
  for (const lot of ['99999', `${LOT}1`]) assert.equal(identifier(studio(undefined, undefined, lot), R26(STUDIO), 'CRG x.pdf').nature, 'autre');
  assert.deepEqual(identifier(studio('DÉCEMBRE 2026').normalize('NFD'), R26(STUDIO), 'x.pdf'), { nature: 'oui', periode: '2026-12' });
  assert.equal(identifier(FACTURE, R26(HAVRE), '2026-12-01 - Relevé de gérance Poulet (Scan).pdf', source(HAVRE).motif).nature, 'autre');
  assert.equal(identifier(FACTURE, R26(HAVRE), '2026-12 - Poulet - Relevé de gérance - Fictif.pdf', source(HAVRE).motif).nature, 'illisible', 'nom d\'avant, en-tête inconnu : à prouver');
});

test('période : imprimée ou rien ; jamais celle du nom', () => {
  const nom = '2026-12 - Poulet.pdf';
  assert.deepEqual(identifier(havre(), R26(HAVRE), nom), { nature: 'oui', periode: '2026-11' });
  for (const [a, b] of [['01/11/2026', '31/12/2026'], ['01/11/2026', '31/11/2026'], ['02/11/2026', '30/11/2026'], ['01/13/2026', '31/13/2026'], ['01/11/2026', '30/11/2027']]) assert.equal(identifier(havre(a, b), R26(HAVRE), nom).nature, 'illisible', `${a} ${b}`);
  assert.equal(identifier(havre() + '\nPériode du 01/12/2026 au 31/12/2026\n', R26(HAVRE), nom).nature, 'illisible', 'deux périodes');
  assert.equal(identifier(havre() + '\nPériode du 01/11/2026 au 30/11/2026\n', R26(HAVRE), nom).nature, 'illisible', 'même période redite');
  assert.equal(identifier(studio('BRUMAIRE 2026'), R26(STUDIO), nom).nature, 'illisible');
  assert.equal(identifier(studio().replace('Période :', 'Mois'), R26(STUDIO), nom).nature, 'illisible');
  for (const t of ['', ' \n\f']) assert.equal(identifier(t, R26(STUDIO), nom).nature, 'illisible');
  // récapitulatif : seule une date d'édition est imprimée
  for (const n of ['2026-11-18 - CRG Baltard (CRGR_26-11_1).pdf', 'Récapitulatif de gérance studio novembre.pdf', '2026-11 - Récapitulatif Novembre 2026.pdf']) assert.equal(identifier(recap(), R26(RECAP), n).periode, '2026-11', n);
  for (const n of ['2026-12 - CRG Baltard.pdf', '2026-11-18 - CRG Baltard (CRGR_26-10_1).pdf', '2025-11 - Baltard.pdf', '2026-11 - Baltard octobre.pdf', 'Baltard.pdf']) assert.equal(identifier(recap(), R26(RECAP), n).nature, 'illisible', n);
  assert.equal(identifier(recap('31/02/2026'), R26(RECAP), '2026-02 - Baltard.pdf').nature, 'illisible');
});

test('plusieurs papiers réunis dans un PDF : jamais lus comme un seul', async () => {
  const autre = studio(undefined, '900.00', '99999');
  for (const t of [studio() + autre, autre + studio(), studio() + recap(), studio() + studio('OCTOBRE 2026'), studio() + studio(), studio() + havre()]) {
    const l = [pap('a', '2026-11 - CRG.pdf', t)], b = banc(STUDIO); await b.passe(l); const v = await b.jeu();
    assert.equal(v.lignes.length, 0); assert.match(raisons(v)[0], /plusieurs papiers réunis/); assert.deepEqual(juge(STUDIO, l).docs.map((x) => x.montants), [{}]);
  }
  assert.equal(identifier(recap() + autre, R26(RECAP), '2026-11 - x.pdf').nature, 'illisible'); assert.equal(identifier(havre() + havre('01/10/2026', '31/10/2026'), R26(HAVRE), 'x').nature, 'illisible');
});

test('rangement : bon mois, copies comptées une fois, autres papiers dits, 2e passage sans lecture', async () => {
  const b = banc(STUDIO), n = `2026-11-18 - CRG Baltard (CRG_26-11_001-${LOT})`;
  const l = [pap('a', `${n}.pdf`, studio(), 'A'), pap('b', `${n} (2).pdf`, studio(), 'A'), pap('c', `${n} (3).pdf`, studio(), 'C'), pap('d', '2026-10 - Baltard - Compte rendu de gérance (CRG).pdf', studio('OCTOBRE 2026')),
    pap('e', 'CRG autre lot.pdf', studio(undefined, undefined, '99999')), pap('f', '2026-11 - Baltard - recap.pdf', recap())];
  const r = await b.passe(l), v = await b.jeu();
  assert.equal(r.ok, true, JSON.stringify(r)); assert.deepEqual(r.papiers, { autres: 2, illisibles: 0, copies: 2, horsExercice: 0 });
  assert.deepEqual(v.docs.map((/** @type {any} */ x) => x.periode_imprimee).sort(), ['2026-10', '2026-11']); assert.equal(loyers(v), 2); assert.deepEqual(raisons(v), []);
  assert.equal(v.a_prouver.length, 10, 'dix mois absents'); assert.ok(v.lignes.every((/** @type {any} */ x) => x.controlee)); assert.match(v.regle, /période imprimée/);
  assert.ok(!JSON.stringify(v.ecartes).includes('CRG'), 'aucun nom de fichier dans la trace');
  const deux = await b.passe(l); assert.equal(deux.deja, true); assert.equal(deux.ecrites, 0);
  // l'original supprimé : une copie le remplace sans relecture, même mois, mêmes montants
  const garde = v.docs.find((/** @type {any} */ x) => x.periode_imprimee === '2026-11').id, sans = await b.passe(l.filter((x) => x.id !== garde)), w = await b.jeu();
  assert.deepEqual([sans.ok, sans.demandes, sans.papiers.copies], [true, [], 1]); assert.deepEqual(w.totaux, v.totaux); assert.equal(loyers(w), 2);
  // une copie de plus, première par le nom : le papier déjà retenu reste le même
  const retenu = w.docs.map((/** @type {any} */ x) => x.id); await b.passe([...l.filter((x) => x.id !== garde), pap('z', '2026-01 - Baltard.pdf', studio(), 'Z')]);
  assert.deepEqual((await b.jeu()).docs.map((/** @type {any} */ x) => x.id).sort(), [...retenu].sort());
});

test('rangement : relevé nommé décembre, imprimé novembre ; facture au nom d\'un relevé', async () => {
  const b = banc(HAVRE), l = [pap('a', '2026-12-01 - Relevé de gérance Poulet (x_202611).pdf', havre()), pap('b', '2026-12-01 - Relevé de gérance Poulet (Scan).pdf', FACTURE)];
  const r = await b.passe(l), v = await b.jeu(); assert.equal(r.papiers.autres, 1);
  assert.ok(v.lignes.length && v.lignes.every((/** @type {any} */ x) => x.periode === '2026-11')); assert.ok(v.a_prouver.some((/** @type {any} */ x) => x.periode === '2026-12' && /mois absent/.test(x.raison)));
  assert.deepEqual(juge(HAVRE, l).docs.map((x) => x.periode), ['2026-11']);
});

test('rangement et juge : rectificatif du même mois jamais compté en plus', async () => {
  const b = banc(STUDIO), l = [pap('a', '2026-11 - CRG a.pdf', studio()), pap('b', '2026-11 - CRG b.pdf', studio(undefined, '600.00'))];
  await b.passe(l); const v = await b.jeu(); assert.equal(loyers(v), 1); assert.match(raisons(v)[0], /même mois/);
  for (const o of [l, [l[1], l[0]], [...l, pap('c', '2026-01 - CRG.pdf', l[1].texte)]]) { const j = juge(STUDIO, o).docs; assert.deepEqual(j.map((x) => [x.periode, x.montants]), [['2026-11', {}]], 'juge : aucun des deux montants'); assert.match(j[0].aProuver, /même mois/); }
  assert.equal(juge(STUDIO, [l[0], { ...l[0], id: 'c' }]).copies, 1);
});

test('rangement : autre année, nom changé, règles changées', async () => {
  const b = banc(STUDIO), l = [pap('a', '2027-01-10 - CRG.pdf', studio('DÉCEMBRE 2026')), pap('b', '2026-01-05 - CRG.pdf', studio('DÉCEMBRE 2025')), pap('c', '2027-02 - CRG.pdf', studio('JANVIER 2027')), pap('d', '2027-03 - CRG.pdf', '')];
  const r = await b.passe(l), v = await b.jeu(); assert.deepEqual(r.papiers, { autres: 0, illisibles: 0, copies: 0, horsExercice: 3 });
  assert.deepEqual(v.docs.map((/** @type {any} */ x) => x.periode_imprimee), ['2026-12']); assert.deepEqual(raisons(v), []);
  assert.deepEqual((await b.passe(l.map((x) => (x.id === 'd' ? { ...x, nom: '2026-03 - CRG.pdf' } : x)))).demandes, ['d'], 'renommé : relu'); assert.match(raisons(await b.jeu())[0], /sans texte/);
  const regle = R26(STUDIO).regle, avant = regle.candidats; regle.candidats = `(?:${avant})`;
  try { assert.equal((await b.passe(l)).demandes.length, 4, 'règles changées : tout relu'); } finally { regle.candidats = avant; }
  // date imprimée dans l'exercice, nom d'une autre année : à prouver, jamais écarté en silence
  const c = banc(RECAP), m = [pap('a', '2025-11 - Baltard.pdf', recap())]; assert.equal((await c.passe(m)).papiers.illisibles, 1); assert.match(raisons(await c.jeu())[0], /autre mois/); assert.equal(juge(RECAP, m).illisibles, 1);
  // PDF qui réunit deux mois, dont un de l'exercice, au nom de l'année suivante : à prouver des deux côtés
  const g = banc(STUDIO), h = [pap('a', '2027-01-10 - CRG.pdf', studio('DÉCEMBRE 2026') + studio('JANVIER 2027'))]; assert.equal((await g.passe(h)).papiers.illisibles, 1); assert.equal(juge(STUDIO, h).illisibles, 1);
  for (const [du, au, dit] of /** @type {[string, string, number][]} */ ([['01/10/2026', '31/12/2026', 1], ['01/12/2026', '31/01/2027', 1], ['01/12/2025', '31/01/2027', 1], ['01/01/2027', '31/03/2027', 0]])) {
    const q = banc(HAVRE), t = [pap('a', '2027-01 - Poulet.pdf', havre(du, au))]; assert.equal((await q.passe(t)).papiers.illisibles, dit, `${du} ${au}`); assert.equal(juge(HAVRE, t).illisibles, dit, `juge ${du} ${au}`);
  }
  assert.match((await banc(STUDIO).passe([], { precedente: [pap('a', 'CRG_26-01.pdf', '')] })).erreur, /manque dans l'envoi/, 'année dite sans date en tête');
  const p = { ...pap('p', `2026-04 - Baltard - CRG détail lot ${LOT} - avril.pdf`, '') }, q = await banc(STUDIO).passe([], { precedente: [p, { ...p, id: 'q', nom: p.nom.replace('2026', '2025') }] });
  assert.match(q.erreur, /manque dans l'envoi/, 'papier 2026 rangé dans le dossier 2025 : demandé');
  const j = juge(STUDIO, l); assert.deepEqual(j.docs.map((x) => [x.periode, !!x.precedente]), [['2025-12', true], ['2026-12', false], ['2027-01', false]]);
});

test('pannes : un papier illisible n\'arrête pas les autres ; panne de l\'outil ou d\'OneDrive = erreur', async () => {
  const b = banc(STUDIO), bon = pap('a', '2026-11 - CRG.pdf', studio());
  const l = [bon, pap('b', '2026-10 - CRG.pdf', ''), pap('c', '2026-09 - CRG.pdf', studio('SEPTEMBRE 2026').replace('DEBIT', '').replace('CREDIT', '')), pap('d', '2026-08 - CRG.pdf', studio('AOÛT 2026') + 'x'.repeat(400000))];
  const r = await b.passe(l), v = await b.jeu(); assert.equal(r.ok, true); assert.equal(r.papiers.illisibles, 3); assert.equal(loyers(v), 1);
  assert.deepEqual(raisons(v).sort(), ['mise en page inconnue', 'papier sans texte lisible', 'texte trop long']);
  assert.match((await banc(STUDIO).passe([{ ...bon, octetsSha: 'x' }])).erreur, /empreinte/); assert.match((await banc(STUDIO).passe([{ ...bon, texte: null }])).erreur, /absent/);
  assert.equal(textePapier(Buffer.from('x'), () => { throw new Error('PDF cassé'); }), ''); assert.throws(() => textePapier(Buffer.from('x'), () => { throw Object.assign(new Error('absent'), { code: 'ENOENT' }); }));
  // tous écartés : jeu sans ligne, juge sans pièce ; illisible : écart bloquant chez le juge
  const c = banc(STUDIO), autre = [pap('a', 'CRG.pdf', FACTURE)]; assert.equal((await c.passe(autre)).ok, true); const w = await c.jeu(); assert.equal(w.lignes.length, 0); assert.equal(w.a_prouver.length, 12); assert.deepEqual(juge(STUDIO, autre).docs, []);
  const e = jugerSource(source(STUDIO), juge(STUDIO, l).docs, [], null, 2026, [], () => '0000000000000000', true).ecarts.join(); assert.match(e, /sans-periode/); assert.match(e, /papier sans texte lisible/);
  const casse = papiersDuJuge([bon], 2026, R26(STUDIO), '', () => { throw new Error('x'); }); assert.deepEqual([casse.docs[0].periode, casse.illisibles], ['2026-11', 1]);
});

/** OneDrive simulé : noms par dossier LMNP<aa> ; absent = 404, nombre = panne @param {Record<string, string[] | number>} dossiers @param {() => Promise<any>} f */
async function onedrive(dossiers, f) {
  const avant = globalThis.fetch, vus = /** @type {string[]} */ ([]);
  globalThis.fetch = /** @type {any} */ (async (/** @type {string} */ url) => {
    const u = decodeURIComponent(String(url)), aa = /** @type {RegExpExecArray} */ (/LMNP(\d\d)\//.exec(u))[1], x = dossiers[aa]; vus.push(u);
    if (x === undefined || typeof x === 'number') return { ok: false, status: x || 404, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => ({ value: x.map((n) => ({ id: `${aa}:${n}`, name: n, file: {}, lastModifiedDateTime: 'j1' })) }) };
  });
  try { return { r: await f(), vus }; } finally { globalThis.fetch = avant; }
}
const de = (/** @type {any} */ r, /** @type {string} */ id) => r.sources.find((/** @type {any} */ x) => x.id === id);

test('liste : chaque dossier garde les motifs de son année ; dossier suivant lu, absent permis, en panne = erreur', async () => {
  const v25 = `2025-12 - Baltard - CRG détail lot ${LOT} - décembre.pdf`, n25 = '2025-12 - Immo Baltard.pdf', n26 = '2026-05 - Immo Baltard.pdf', n27 = '2027-01 - CRG_26-12.pdf';
  const a = (await onedrive({ 25: [v25, n25], 26: [n26, '2026-05 - Autre.pdf'], 27: [n27] }, () => listerPieces('j', 2026))).r;
  assert.deepEqual([de(a, STUDIO).annee.map((/** @type {any} */ x) => x.nom), de(a, STUDIO).precedente.map((/** @type {any} */ x) => x.nom), de(a, STUDIO).introuvables], [[n26, n27], [v25], []]);
  assert.deepEqual(de(a, 'cleerz-courbevoie').annee, [], 'une source sans règle ne lit pas le dossier suivant');
  assert.deepEqual(de((await onedrive({ 25: [], 26: [n26] }, () => listerPieces('j', 2026))).r, STUDIO), { id: STUDIO, annee: [{ nom: n26, id: `26:${n26}`, modifie: 'j1' }], precedente: [], introuvables: [] });
  await assert.rejects(onedrive({ 25: [], 26: [], 27: 503 }, () => listerPieces('j', 2026)), /503/);
  // passage 2025 : anciens motifs dans le dossier 2026, dossier 2027 jamais demandé
  const b = await onedrive({ 24: [], 25: [v25, n25], 26: [n26, n27, v25] }, () => listerPieces('j', 2026, 2025)); assert.ok(!b.vus.some((u) => u.includes(`/LMNP27/${source(STUDIO).dossier}:`)) && b.vus.some((u) => u.includes(`/LMNP26/${source(STUDIO).dossier}:`)));
  assert.deepEqual(de(b.r, STUDIO).annee.map((/** @type {any} */ x) => x.nom), [v25]);
  assert.deepEqual(de((await onedrive({ 24: [n26], 25: [v25, n25, n26], 26: [n26] }, () => listerPieces('j', 2025))).r, STUDIO).annee.map((/** @type {any} */ x) => x.nom), [v25]);
});

test('téléchargement : nom nouveau servi depuis un dossier 2026, refusé depuis 2025 ou ailleurs', async () => {
  const avant = globalThis.fetch, essai = async (/** @type {string} */ dossier, /** @type {string} */ name) => {
    globalThis.fetch = /** @type {any} */ (async (/** @type {string} */ u) => (/\/content$/.test(String(u)) ? { ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(1) } : { ok: true, status: 200, json: async () => ({ name, parentReference: { path: `/drive/root:/${dossier}` } }) }));
    try { return (await telechargerPiece('j', STUDIO, 'i')).nom; } catch (e) { return /** @type {any} */ (e).message; } finally { globalThis.fetch = avant; }
  };
  const n = '2026-05 - Immo Baltard.pdf', d = (/** @type {string} */ aa) => `${INTERMEDIAIRES.racine}/LMNP${aa}/${source(STUDIO).dossier}`;
  assert.equal(await essai(d('26'), n), n); assert.match(await essai(d('25'), n), /hors des pièces/); assert.match(await essai(d('26'), '2026-05 - Autre.pdf'), /hors des pièces/); assert.match(await essai(`${INTERMEDIAIRES.racine}/LMNP26/Ailleurs`, n), /hors des pièces/);
});

test('2025 : aucune clé neuve dans le jeu, période du nom, un texte trop long refuse tout', async () => {
  const nom = `2025-11 - Baltard - CRG détail lot ${LOT} - novembre.pdf`, b = banc(STUDIO, 2025), l = [pap('a', nom, studio('OCTOBRE 2026'))];
  const r = await b.passe(l), v = await b.jeu(); assert.equal(r.ok, true); assert.equal(r.papiers, undefined);
  assert.deepEqual(Object.keys(v.docs[0]).sort(), ['doc', 'id', 'modifie', 'texte_sha']); assert.ok(!('ecartes' in v)); assert.deepEqual(Object.keys(v.config), ['faits']);
  assert.ok(v.lignes.every((/** @type {any} */ x) => x.periode === '2025-11')); assert.match(v.regle, /exercice = période AAAA-MM du nom du fichier ;/);
  assert.match((await banc(STUDIO, 2025).passe([{ ...l[0], texte: 'x'.repeat(400001) }])).erreur, /trop long/);
});
