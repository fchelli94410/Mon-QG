// Lot constat-pages-1 (28/12/2026, docs/lancements/LOT-constat-pages-1.json) : pages qu'un robot n'a pas lues (vierges ou non lues
// par l'OCR) vues À L'ŒIL par deux agents, rangées en fait « pages-vues » (empreinte + numéros de pages), acceptées page par page.
// Données INVENTÉES (dépôt public) : empreintes, noms, textes et montants fictifs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { relireParOcr } from '../compta/preuves/relier.js';
import { valeurControlee, repondreCacheRobot } from '../api/_compta_cache_robot.js';
import { pieceCouverte, pagesVuesDeFaits } from '../compta/preuves/pages-vues.js';
import { fusionnerLectures, faitEnregistre, lireCle } from '../compta/faits/fait-enregistre.js';
import { controlerLectureCitee } from '../compta/faits/fait-lu.js';
import { noterFaitLu } from '../api/_compta_fait_lu.js';
import { pagesVues } from '../api/_compta_pages_vues.js';
import { ACCES_COMPTA, opAutorisee } from '../api/_compta_acces.js';
import { clePiece } from '../api/_verite.js';
import { creerCache, sha256 } from '../compta/preuves/cache-robot.js';
import { etapePieces } from '../compta/preuves/pieces-classement.mjs';

const SHA = 'b'.repeat(64), ID = 'fichier-invente', MAINTENANT = new Date('2026-12-28T12:00:00Z');
const L = 'x'.repeat(50);

// ---------- 1. numéros des pages rendus par relireParOcr ----------
test('relireParOcr rend les numéros des pages vierges et non lues (à partir de 1), sans changer le reste', () => {
  const r = relireParOcr(`${L}\fPage 2/4\f\f${L}`, 4, (i) => (i === 1 ? { texte: 'Page 2/4', vierge: false, complete: false } : { texte: '', vierge: true }), 30);
  assert.deepEqual(r, { texte: `${L}\fPage 2/4\f\f${L}`, relues: 0, nonLues: 1, vierges: 1, pagesVierges: [3], pagesNonLues: [2] });
});

test('plafond d\'essais : pages non essayées dans pagesNonLues ; nombre de pages inconnu et rien lu : nonLues sans numéro', () => {
  const r = relireParOcr('\f\f\f', 3, () => ({ texte: '', vierge: true }), 1);
  assert.deepEqual([r.vierges, r.nonLues, r.pagesVierges, r.pagesNonLues], [1, 2, [1], [2, 3]]);
  const p = relireParOcr('', null, () => ({ texte: '', vierge: true }), 30);
  assert.deepEqual([p.vierges, p.nonLues, p.pagesVierges, p.pagesNonLues], [1, 1, [], []]);
  // refus 1 : nombre de pages inconnu, OCR vide sans « vierge » : aucun numéro, jamais couverte
  const q = relireParOcr('', null, () => ({ texte: '' }), 30);
  assert.deepEqual([q.nonLues, q.pagesNonLues], [1, []]);
  assert.equal(pieceCouverte(q, [1]), false);
  const r2 = relireParOcr(`${L}\f`, null, () => ({ texte: '', vierge: true }), 30);
  assert.equal(pieceCouverte(r2, [2]), false, 'nombre de pages inconnu même avec du texte lu ailleurs');
});

// ---------- 2. schéma de la lecture rangée ----------
const LEC = { v: 'lec-2', vt: 'txt-1', texte: `${L} total 12,00 // inventé`, relues: 3, nonLues: 1, vierges: 1, sansOrientation: 0, pagesVierges: [2], pagesNonLues: [4] };
test('schéma : listes facultatives, entiers croissants sans double, pas plus longues que les nombres', () => {
  assert.ok(valeurControlee('lecture', `pdf:${SHA}`, LEC));
  assert.ok(valeurControlee('lecture', `pdf:${SHA}`, { ...LEC, pagesNonLues: [] }), 'page sans numéro (nombre de pages inconnu) acceptée');
  const { pagesVierges, pagesNonLues, ...sans } = LEC;
  assert.ok(valeurControlee('lecture', `pdf:${SHA}`, sans), 'lecture ancienne acceptée');
  for (const m of [[0], [3, 2], [2, 2], [1.5], ['2'], [2, 5]]) assert.equal(valeurControlee('lecture', `pdf:${SHA}`, { ...LEC, pagesVierges: m }), null, JSON.stringify(m));
  assert.equal(valeurControlee('lecture', `pj:${SHA}`, { v: 'lec-2', textes: [], complet: true, causes: [], pagesVierges: [1] }), null, 'pas dans une pièce jointe');
});

// ---------- 3. couverture page par page ----------
test('pièce couverte seulement si chaque page vierge ou non lue est dans le fait et les longueurs sont égales', () => {
  assert.equal(pieceCouverte(LEC, [2, 4]), true);
  assert.equal(pieceCouverte(LEC, [2, 4, 7]), true, 'page en plus dans le fait : sans effet');
  assert.equal(pieceCouverte({ ...LEC, relues: 0, nonLues: 0, vierges: 2, pagesVierges: [1, 3], pagesNonLues: [] }, [1, 3]), true, 'deux pages blanches couvertes');
  assert.equal(pieceCouverte(LEC, [4]), false, 'page 2 non vue');
  assert.equal(pieceCouverte({ ...LEC, pagesNonLues: [3] }, [2, 4]), false, 'le robot n\'a pas lu la page 3 (texte que l\'OCR a raté) : non couverte');
  assert.equal(pieceCouverte({ ...LEC, nonLues: 1, vierges: 1, pagesVierges: [1], pagesNonLues: [] }, [1]), false, 'nombre de pages inconnu : non couverte');
  const { pagesVierges, pagesNonLues, ...ancienne } = LEC;
  assert.equal(pieceCouverte(ancienne, [2, 4]), false, 'lecture rangée avant ce lot');
  assert.equal(pieceCouverte(LEC, undefined), false, 'aucun fait');
  assert.equal(pieceCouverte({ ...LEC, nonLues: 25, pagesNonLues: Array.from({ length: 25 }, (_, i) => i + 31), vierges: 0, pagesVierges: [] }, [2]), false, 'plafond de 30 pages : non couverte');
  assert.equal(pieceCouverte({ ...LEC, nonLues: 0, vierges: 0, pagesVierges: [], pagesNonLues: [] }, undefined), false, 'rien à couvrir : jamais dite couverte');
});

// ---------- 4. fait « pages-vues » : contrôles des deux lectures ----------
const cite = (/** @type {number} */ page, phrase = `page ${page} : rien à lire, entièrement blanche`) => ({ champ: 'pages', page, phrase });
/** @param {string} agent @param {(l: any) => void} [change] */
function lec(agent, change) {
  const l = { sorte: 'pages-vues', entite: 'lmnp', exercice: 2025, fichier: { id: ID, nom: 'invente.pdf', empreinte: SHA }, page: 2,
    lu_par: { agent, date: '2026-12-28T09:00:00Z' }, valeurs: { pages: [2, 4], constat: 'rien-a-lire' }, citations: [cite(2), cite(4, 'page 4 : seulement « Page 4/4 »')] };
  if (change) change(l);
  return l;
}
test('deux lectures d\'agents distincts, mêmes pages : fait rangé, revalidé par faitEnregistre (aller-retour)', () => {
  const f = fusionnerLectures(lec('un'), lec('deux'), MAINTENANT);
  assert.equal(f.ok, true, /** @type {any} */ (f).raison);
  assert.equal(/** @type {any} */ (f).cle, `enregistre:lmnp:2025:pages-vues:${SHA}`);
  assert.deepEqual(lireCle(/** @type {any} */ (f).cle), { entite: 'lmnp', exercice: 2025, sorte: 'pages-vues', empreinte: SHA });
  const r = faitEnregistre([{ cle: /** @type {any} */ (f).cle, valeur: /** @type {any} */ (f).fait }], 'lmnp', 2025, 'pages-vues', SHA, MAINTENANT);
  assert.deepEqual(r.valeurs, { pages: [2, 4], constat: 'rien-a-lire' }, r.raison);
  assert.match(String(faitEnregistre([{ cle: /** @type {any} */ (f).cle, valeur: /** @type {any} */ (f).fait }], 'lmnp', 2025, 'pages-vues', 'c'.repeat(64), MAINTENANT).raison), /fichier changé/);
});
test('refus : même agent, listes différentes, constat autre, page non citée, citation hors liste, liste non croissante', () => {
  const refus = (/** @type {any} */ a, /** @type {any} */ b, /** @type {RegExp} */ re) => { const f = fusionnerLectures(a, b, MAINTENANT); assert.equal(f.ok, false); assert.match(/** @type {any} */ (f).raison, re); };
  refus(lec('un'), lec('un'), /deux agents distincts/);
  refus(lec('un'), lec('deux', (l) => { l.valeurs.pages = [2]; l.citations = [cite(2)]; }), /lectures différentes : pages/);
  refus(lec('un', (l) => { l.valeurs.constat = 'a-lire'; }), lec('deux', (l) => { l.valeurs.constat = 'a-lire'; }), /constat/);
  refus(lec('un', (l) => { l.citations = [cite(2)]; }), lec('deux', (l) => { l.citations = [cite(2)]; }), /page 4 sans phrase citée/);
  refus(lec('un', (l) => { l.citations.push(cite(5)); }), lec('deux'), /hors de la liste/);
  refus(lec('un', (l) => { l.valeurs.pages = [4, 2]; }), lec('deux', (l) => { l.valeurs.pages = [4, 2]; }), /pages illisibles/);
  refus(lec('un', (l) => { l.page = 4; }), lec('deux', (l) => { l.page = 4; }), /page ≠ première page/);
  // refus 1 (MOYEN 2) : fait relu en base avec un montant dans une phrase (inséré hors noter_fait_lu) : refusé à la relecture
  const f = /** @type {any} */ (fusionnerLectures(lec('un'), lec('deux'), MAINTENANT));
  f.fait.citations[0].phrase = 'page 2 : total 12,34 €';
  assert.match(String(faitEnregistre([{ cle: f.cle, valeur: f.fait }], 'lmnp', 2025, 'pages-vues', SHA, MAINTENANT).raison), /montant ou chiffre/);
});
test('phrase d\'une page « rien à lire » : aucun montant ; numéro de page permis ; une citation par page et par lecture ; pas d\'année imprimée', () => {
  assert.deepEqual(controlerLectureCitee(lec('un'), null), []);
  assert.deepEqual(controlerLectureCitee(lec('un', (l) => { l.citations[1] = cite(4, 'page 4 : seulement « 4 / 4 » et « Page 4 de 4 »'); }), null), []);
  for (const p of ['page 4 : total 12,34 €', 'page 4 : « 3 de 1250 »', 'page 4 : « 12/5 »', 'page 4 : cent vingt', 'page 4 : montant 12', 'page 4 : TTC', 'page 4 : 120 EUR', 'page 4 : un chiffre 7 au crayon', 'page 4 : HT']) {
    assert.match(controlerLectureCitee(lec('un', (l) => { l.citations[1] = cite(4, p); }), null).join(' ; '), /montant ou chiffre/, p);
  }
  assert.deepEqual(controlerLectureCitee(lec('un', (l) => { l.citations[1] = cite(4, 'page 4 : rien, à part le logo Alpha et « Page 4 de 4 »'); }), null), [], '« ht » seulement en mot entier');
  assert.match(controlerLectureCitee(lec('un', (l) => { l.citations.push(cite(2, 'page 2 : blanche encore')); }), null).join(' ; '), /citée deux fois/);
  assert.deepEqual(controlerLectureCitee(lec('un'), 'texte du fichier sans ces phrases'), [], 'phrase non cherchée dans le texte');
});

// ---------- 5. rangement par noter_fait_lu ----------
function monde() {
  const m = new Map(/** @type {[string, any][]} */ ([[clePiece(SHA), { fichiers: { [ID]: {} } }]]));
  const base = { inserer: async (/** @type {[string, any][]} */ p) => { const n = new Set(); for (const [k, v] of p) if (!m.has(k)) { m.set(k, structuredClone(v)); n.add(k); } return n; }, lire: async (/** @type {string[]} */ ks) => new Map(ks.filter((k) => m.has(k)).map((k) => [k, structuredClone(m.get(k))])) };
  return { m, noter: (/** @type {any} */ q) => noterFaitLu(q, { base, porte: async () => {}, maintenant: MAINTENANT, entites: ['ENT'] }) };
}
test('noter_fait_lu : entité lmnp acceptée pour « pages-vues » seulement ; texte non vérifié', async () => {
  const w = monde(), r = await w.noter({ a: lec('un'), b: lec('deux') });
  assert.deepEqual(r, { ok: true, cle: `enregistre:lmnp:2025:pages-vues:${SHA}`, texte_verifie: false });
  const autre = await monde().noter({ a: { ...lec('un'), sorte: 'recu-don' }, b: { ...lec('deux'), sorte: 'recu-don' } });
  assert.ok(autre.erreur, 'lmnp refusée pour une autre sorte');
});

// ---------- 6. op pagesvues (serveur) ----------
test('op pagesvues : faits revalidés rendus par empreinte, fait illisible ou d\'un seul agent ignoré et compté', async () => {
  const f = /** @type {any} */ (fusionnerLectures(lec('un'), lec('deux'), MAINTENANT));
  const SHA2 = 'd'.repeat(64);
  const seul = { ...f.fait, fichier: { ...f.fait.fichier, empreinte: SHA2 }, lu_par: [f.fait.lu_par[0]] };
  const rangs = [{ cle: f.cle, valeur: f.fait }, { cle: `enregistre:lmnp:2025:pages-vues:${SHA2}`, valeur: seul }, { cle: `enregistre:lmnp:2025:pages-vues:${'e'.repeat(64)}`, valeur: 'illisible' }];
  const demandes = /** @type {string[]} */ ([]);
  const r = await pagesVues(2025, { base: async (/** @type {string} */ q) => { demandes.push(q); return rangs; }, maintenant: MAINTENANT });
  assert.deepEqual(r, { ok: true, faits: [{ empreinte: SHA, pages: [2, 4] }], refuses: 2 });
  assert.match(demandes[0], /enregistre%3Almnp%3A2025%3Apages-vues%3A/);
  assert.deepEqual(pagesVuesDeFaits(rangs, 2025, MAINTENANT), { parEmpreinte: new Map([[SHA, [2, 4]]]), refuses: 2 });
  assert.equal((await pagesVues(2025, { base: async () => { throw new Error('panne'); } })).ok, false);
  assert.equal((await pagesVues(NaN, { base: async () => rangs })).ok, false, 'année illisible');
});
test('garde : pagesvues réservée au robot « Classement » ; refusée au robot « Journal » et « Comptes intermédiaires »', () => {
  assert.ok(Object.hasOwn(ACCES_COMPTA, 'pagesvues'));
  const ref = (/** @type {string} */ w) => `fchelli94410/Mon-QG/.github/workflows/compta-${w}.yml@refs/heads/main`;
  assert.equal(opAutorisee('pagesvues', ref('classement')), true);
  assert.equal(opAutorisee('pagesvues', ref('journal')), false);
  assert.equal(opAutorisee('pagesvues', ref('intermediaires')), false);
});

// ---------- 7. robot « Classement » de bout en bout ----------
const AN = 2025;
const FICHIERS = new Map([
  ['B1', { dossier: 'BienA', nom: '2025-03 - Fournisseur Alpha - Facture.pdf', modifie: '2025-03-05T10:00:00Z', contenu: 'Alpha facture 45,95 EUR // inventé' }],
  ['B2', { dossier: 'BienB', nom: '2025-09 - Scan Beta.pdf', modifie: '2025-09-05T10:00:00Z', contenu: 'Beta scan 120,00 EUR // inventé' }],
]);
const empreinte = (/** @type {string} */ id) => sha256(Buffer.from(String(FICHIERS.get(id)?.contenu), 'utf8'));
function depotMemoire() {
  const m = new Map();
  return { m, async etatPlusieurs(/** @type {string[]} */ cles) { return new Map(cles.map((c) => [c, m.has(c) ? structuredClone(m.get(c)) : null])); }, async etatEcrirePlusieurs(/** @type {[string, any][]} */ ps) { for (const [c, v] of ps) m.set(c, structuredClone(v)); } };
}
async function passage(/** @type {any} */ vues) {
  const depot = depotMemoire(), journal = /** @type {string[]} */ ([]), ranges = /** @type {any[]} */ ([]);
  const appel = async (/** @type {string} */ q, /** @type {any} */ corps) => {
    const u = new URLSearchParams(q), op = String(u.get('op'));
    if (op === 'cacherobot') return JSON.parse(JSON.stringify(await repondreCacheRobot(corps, { depot, porte: async () => ({ ok: true }), cle: null })));
    if (op === 'piecesbiens') return { ok: true, pieces: [...FICHIERS].map(([id, f]) => ({ id, dossier: f.dossier, nom: f.nom, modifie: f.modifie })), horsNom: [], dossiersEnErreur: 0, dossiersNonLus: 0 };
    if (op === 'piecebien') { const o = Buffer.from(String(FICHIERS.get(String(u.get('id')))?.contenu), 'utf8'); return { ok: true, empreinte: sha256(o), parties: 1, contenu: o.toString('base64') }; }
    if (op === 'pagesvues') return vues;
    if (op === 'piecesrobot') { ranges.push(...corps.fichiers); return { ok: true, rangees: corps.fichiers.length, refusees: 0, non_relues: 0, textes_gardes: corps.fichiers.length }; }
    if (op === 'mailspieces') return { ok: true, resultats: corps.lignes.map((/** @type {any} */ l) => ({ id: l.id, mails: 0, avecMontant: 0, complet: true })) };
    return { ok: false, erreur: `op inattendue ${op}` };
  };
  // B1 : 3 pages lues par OCR, page 4 non lue ; B2 : page 2 vierge
  const lecteurs = { pdf: (/** @type {Buffer} */ o) => (o.toString('utf8').startsWith('Alpha')
    ? { texte: `${L} ${o.toString('utf8')}`, relues: 3, nonLues: 1, vierges: 0, sansOrientation: 0, pagesVierges: [], pagesNonLues: [4] }
    : { texte: `${L} ${o.toString('utf8')}`, relues: 0, nonLues: 0, vierges: 1, sansOrientation: 0, pagesVierges: [2], pagesNonLues: [] }), pj: () => ({ textes: [], complet: true, causes: [] }) };
  const attendues = [{ id: 'L1#0', date: '2025-03-10', montant: -4595, libelle: 'PRLV FOURNISSEUR ALPHA', regle: 'r1' }]; // inventé
  await etapePieces({ an: AN, attendues, inter: { piecesBiens: {} }, appel, cache: creerCache({ appel }), versions: { lecture: 'lec-2', texte: 'txt-1', fouille: 'req-1' }, lecteurs, log: (l) => journal.push(l), horloge: () => Date.parse('2026-12-28T08:00:00Z') });
  return { journal: journal.join('\n'), ranges };
}
test('robot : pièces couvertes hors des comptes « page blanche » et « lus en partie » ; y.ocr et y.complet envoyés inchangés', async () => {
  const sans = await passage({ ok: true, faits: [], refuses: 0 });
  assert.match(sans.journal, /OCR : 1 pièce\(s\) à page blanche/);
  assert.match(sans.journal, /1 scan\(s\) lus en partie/);
  const avec = await passage({ ok: true, faits: [{ empreinte: empreinte('B1'), pages: [4] }, { empreinte: empreinte('B2'), pages: [2] }], refuses: 1 });
  assert.match(avec.journal, /OCR : 0 pièce\(s\) à page blanche/);
  assert.doesNotMatch(avec.journal, /scan\(s\) lus en partie/);
  assert.match(avec.journal, /2 pièce\(s\) dont les pages non lues ont été vues à l'œil \(constat rangé\), 1 fait\(s\) refusé\(s\)/);
  const b1 = avec.ranges.find((x) => x.id === 'B1');
  assert.deepEqual([b1.ocr, b1.complet], [true, false], 'texte OCR jamais rangé comme vrai texte ; complet machine gardé');
});
test('robot : page hors du fait, ou op pagesvues en panne : rien ne change, panne écrite', async () => {
  const hors = await passage({ ok: true, faits: [{ empreinte: empreinte('B1'), pages: [3] }], refuses: 0 });
  assert.match(hors.journal, /1 scan\(s\) lus en partie/);
  const panne = await passage({ ok: false, erreur: 'délai' });
  assert.match(panne.journal, /OCR : 1 pièce\(s\) à page blanche/);
  assert.match(panne.journal, /constats de pages non lus/);
});
