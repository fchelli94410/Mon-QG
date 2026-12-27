// Lot plaquette-n1-texte-1 (27/12/2026, fiche docs/lancements/LOT-plaquette-n1-texte-1.json, avis avant code « pro », M1-M5) : le texte de la
// plaquette (sorte « liasse », exercice ou précédente) est rangé UNE fois sous texte-piece:<empreinte> par rangerPiecesEntite, tiré par unpdf
// (textePDF) des octets déjà re-téléchargés, APRÈS l'écriture du jeu liasse et sans jamais le changer. Un test par cas réel et par panne.
// Société, montants et textes inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { rangerPiecesEntite } from '../api/_compta_faits_entite.js';
import { creerFaits } from '../api/_faits.js';
import { textePlaquette } from '../api/_compta_journal_entite.js';
import { sectionsDuDetail, jugerRepriseN1 } from '../compta/preuves/reprise-n1.js';
import { textePDF, textePDFSansScan } from '../api/_pj.js';
import { page2033A, page2033B, V, NET, VB } from './chelsy-c2-pages.js';
import { page, dossier, lignesDe, liasseDe, REGLES, RES } from './aide-reprise-n1.js';

const ABSENT = 'texte de la plaquette N-1 absent ou incomplet';
const TEXTE_ROBOT = [page2033A(V, { net: NET }), page2033B(VB)].join('\f'); // inventé
const REGLAGES = { dossier: 'dossier inventé', motif: /Bilan/ };

/** PDF à vrai texte (Helvetica, WinAnsi), une page par liste de lignes ; lot plaquette-n1-texte-2 : les pages de numéro (base 0) listé
 * dans « images » portent en plus une petite image (page scannée glissée) @param {string[][]} pages @param {number[]} [images] */
function pdfPages(pages, images = []) {
  const esc = (/** @type {string} */ s) => s.replace(/[\\()]/g, (c) => '\\' + c);
  /** @type {(string | null)[]} */ const objs = ['<< /Type /Catalog /Pages 2 0 R >>', null, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'];
  /** @type {string[]} */ const kids = [];
  for (const [i, lignes] of pages.entries()) {
    const image = images.includes(i);
    if (image) objs.push('<< /Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceGray /BitsPerComponent 8 /Length 1 >>\nstream\n0\nendstream');
    const flux = 'BT /F1 10 Tf 14 TL 40 800 Td ' + lignes.map((l) => `(${esc(l)}) Tj T*`).join(' ') + ' ET' + (image ? ' q 50 0 0 50 0 0 cm /Im1 Do Q' : '');
    objs.push(`<< /Length ${Buffer.byteLength(flux, 'latin1')} >>\nstream\n${flux}\nendstream`);
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${objs.length} 0 R /Resources << /Font << /F1 3 0 R >> ${image ? `/XObject << /Im1 ${objs.length - 1} 0 R >> ` : ''}>> >>`);
    kids.push(`${objs.length} 0 R`);
  }
  objs[1] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`;
  let out = '%PDF-1.4\n';
  /** @type {number[]} */ const pos = [];
  objs.forEach((o, i) => { pos.push(Buffer.byteLength(out, 'latin1')); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + pos.map((p) => String(p).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return Buffer.from(out, 'latin1');
}
const sha = (/** @type {Buffer} */ b) => createHash('sha256').update(b).digest('hex');
const D = dossier();
/** plaquette inventée : pages du détail de l'actif et du passif (texte façon unpdf) */
const PAGES = [page("Détail de l'Actif", D.actif).split('\n'), page('Détail du Passif', D.passif).split('\n')];
const PDF = pdfPages(PAGES);
const SHA_PDF = sha(PDF);

/**
 * Même table pour les faits (ajout seul) et le dépôt des textes (qg_etat), comme en ligne.
 * @param {{ lireKo?: boolean, ecrireKo?: boolean }} [o]
 */
function base(o = {}) {
  /** @type {Map<string, any>} */ const m = new Map();
  const copie = (/** @type {any} */ v) => JSON.parse(JSON.stringify(v));
  const stockage = {
    async inserer(/** @type {[string, any][]} */ paires) { const out = new Set(); for (const [k, v] of paires) if (!m.has(k)) { m.set(k, copie(v)); out.add(k); } return out; },
    async lire(/** @type {string[]} */ cles) { const out = new Map(); for (const k of cles) if (m.has(k)) out.set(k, copie(m.get(k))); return out; },
    async tranche(/** @type {string} */ prefixe, /** @type {number} */ max) { return [...m].filter(([k]) => k.startsWith(prefixe)).sort(([a], [b]) => (a < b ? -1 : 1)).slice(0, max).map(([cle, valeur]) => ({ cle, valeur: copie(valeur) })); }
  };
  /** @type {string[]} */ const ecrits = [];
  const depot = {
    async etatLire(/** @type {string} */ k) { if (o.lireKo) throw new Error('base 503'); return m.has(k) ? copie(m.get(k)) : null; },
    async etatEcrire(/** @type {string} */ k, /** @type {any} */ v) { if (o.ecrireKo) throw new Error('base 503'); ecrits.push(k); m.set(k, copie(v)); }
  };
  return { m, faits: creerFaits(stockage), depot, ecrits };
}
/** lecteur compté ; lot plaquette-n1-texte-2 : par défaut celui de la plaquette, textePDFSansScan @param {(b: Buffer) => Promise<string[] | null>} [f] */
function lecteur(f = textePDFSansScan) {
  const appels = { n: 0 };
  return { appels, textePDF: async (/** @type {Buffer} */ b) => { appels.n++; return f(b); } };
}
/** passage complet du robot pour un PDF : 1er appel (PDF demandé), 2e appel (texte du robot) @param {any} d */
async function deuxTemps(d, { an = 2024, origine = 'texte', pdf = PDF } = {}) {
  const r1 = await rangerPiecesEntite('j', an, 'ENT', 'liasse', {}, { reglages: REGLAGES, precedente: true, ...d });
  assert.equal(r1.ok, true);
  const pieces = (r1.aLire || []).map((/** @type {any} */ x) => ({ id: x.id, empreinte: x.empreinte, texte: TEXTE_ROBOT, origine }));
  assert.ok(pieces.every((/** @type {any} */ x) => x.empreinte === sha(pdf)));
  return { r1, r2: await rangerPiecesEntite('j', an, 'ENT', 'liasse', { pieces }, { reglages: REGLAGES, precedente: true, ...d }) };
}
const un = (/** @type {Buffer} */ pdf = PDF, quand = '2026-12-27T00:00:00Z') => ({ lister: async () => [{ nom: '2024 - Bilan - E.pdf', id: 'P1' }], telecharger: async () => pdf, maintenant: new Date(quand) });
const sansTextes = (/** @type {any} */ r) => Object.fromEntries(Object.entries(r).filter(([k]) => !/^textes/.test(k) && k !== 'ms'));
const cles = (/** @type {Map<string, any>} */ m) => [...m.keys()].filter((k) => !k.startsWith('texte-piece:')).sort();

test('plaquette-n1-texte-1 cas 1 : plaquette déjà rangée sans texte : texte tiré une fois par unpdf, jeu liasse inchangé (même clé), cases non relues', async () => {
  const b = base({ ecrireKo: true }), l0 = lecteur();
  await deuxTemps({ faits: b.faits, depot: b.depot, textePDF: l0.textePDF, ...un() });
  assert.equal(b.m.has(`texte-piece:${SHA_PDF}`), false, 'avant : jeu rangé, texte absent (comme en ligne le 27/12)');
  const jeuAvant = await b.faits.jeuActif('liasse-ent', 2024), clesAvant = cles(b.m);
  const bon = { ...b, depot: { etatLire: async (/** @type {string} */ k) => b.m.get(k) ?? null, etatEcrire: async (/** @type {string} */ k, /** @type {any} */ v) => { b.m.set(k, v); } } };
  const l = lecteur();
  const r = await rangerPiecesEntite('j', 2024, 'ENT', 'liasse', {}, { reglages: REGLAGES, precedente: true, faits: bon.faits, depot: bon.depot, textePDF: l.textePDF, ...un() });
  assert.equal(r.ok, true); assert.equal(r.deja, true); assert.equal(r.ecrites, 0); assert.equal(r.aLire, undefined, 'aucun PDF redemandé au robot');
  assert.equal(r.textes, 1); assert.equal(l.appels.n, 1);
  const t = b.m.get(`texte-piece:${SHA_PDF}`);
  assert.equal(t.complet, true); assert.equal(t.tronque, false); assert.equal(t.origine, 'texte');
  assert.equal(t.texte, PAGES.map((p) => p.join('\n')).join('\n'), 'texte = pages.join(\'\\n\') exactement');
  assert.deepEqual(await b.faits.jeuActif('liasse-ent', 2024), jeuAvant); assert.deepEqual(cles(b.m), clesAvant, 'seule une clé texte-piece s\'ajoute');
  const r2 = await rangerPiecesEntite('j', 2024, 'ENT', 'liasse', {}, { reglages: REGLAGES, precedente: true, faits: bon.faits, depot: bon.depot, textePDF: l.textePDF, ...un() });
  assert.equal(r2.textes, 0); assert.equal(r2.textes_deja, 1); assert.equal(l.appels.n, 1, 'texte complet déjà là : unpdf jamais rappelé');
});

test('plaquette-n1-texte-1 cas 2 : premier passage : doc, faits, jeu et texte rangés au 2e temps ; passage suivant : rien écrit', async () => {
  const b = base(), l = lecteur();
  const { r1, r2 } = await deuxTemps({ faits: b.faits, depot: b.depot, textePDF: l.textePDF, ...un() });
  assert.equal(r1.aLire.length, 1); assert.equal(r1.textes, undefined, '1er temps (PDF demandé) : pas d\'étape texte');
  assert.equal(r2.ok, true); assert.equal(r2.deja, false); assert.ok(r2.ecrites > 0); assert.equal(r2.textes, 1);
  assert.equal(b.m.get(`texte-piece:${SHA_PDF}`).complet, true);
  const r3 = await rangerPiecesEntite('j', 2024, 'ENT', 'liasse', {}, { reglages: REGLAGES, precedente: true, faits: b.faits, depot: b.depot, textePDF: l.textePDF, ...un() });
  assert.equal(r3.deja, true); assert.equal(r3.ecrites, 0); assert.equal(r3.textes, 0); assert.equal(l.appels.n, 1);
  for (const k of Object.keys(r2).filter((x) => /^textes/.test(x))) assert.equal(typeof r2[k], 'number', `${k} : nombre seul (journal public)`);
});

test('plaquette-n1-texte-1 cas 3 (piège) : texte complet déjà rangé : ni lu ni réécrit, « le » inchangé', async () => {
  const b = base(), l = lecteur();
  const avant = { nom: 'x', le: '2026-12-23T10:00:00.000Z', origine: 'texte', complet: true, texte: 'texte complet déjà lu', tronque: false, longueur: 21 }; // inventé
  b.m.set(`texte-piece:${SHA_PDF}`, avant);
  const { r2 } = await deuxTemps({ faits: b.faits, depot: b.depot, textePDF: l.textePDF, ...un() });
  assert.equal(r2.ok, true); assert.equal(r2.textes, 0); assert.equal(r2.textes_deja, 1);
  assert.equal(l.appels.n, 0, 'aucune lecture unpdf'); assert.deepEqual(b.ecrits, [], 'aucune écriture');
  assert.deepEqual(b.m.get(`texte-piece:${SHA_PDF}`), avant);
});

test('plaquette-n1-texte-1 cas 4 (piège) : texte incomplet (OCR partiel) remplacé par le texte complet du PDF', async () => {
  const b = base(), l = lecteur();
  b.m.set(`texte-piece:${SHA_PDF}`, { nom: 'x', le: '2026-12-20T10:00:00.000Z', origine: 'ocr', complet: false, texte: 'début lu par OCR', tronque: false, longueur: 16 }); // inventé
  const { r2 } = await deuxTemps({ faits: b.faits, depot: b.depot, textePDF: l.textePDF, ...un() });
  assert.equal(r2.textes, 1); assert.equal(l.appels.n, 1);
  const t = b.m.get(`texte-piece:${SHA_PDF}`);
  assert.equal(t.complet, true); assert.equal(t.origine, 'texte'); assert.equal(t.texte, PAGES.map((p) => p.join('\n')).join('\n'));
});

test('plaquette-n1-texte-1 cas 5 et 12 (pièges) : scan lu par OCR (doc d\'origine ocr) : unpdf jamais appelé ; PDF sans vrai texte : rien rangé, compté ; à prouver', async () => {
  const b = base(), l = lecteur();
  const { r2 } = await deuxTemps({ faits: b.faits, depot: b.depot, textePDF: l.textePDF, ...un() }, { origine: 'ocr' });
  assert.equal(r2.ok, true); assert.equal(l.appels.n, 0, 'doc d\'origine ocr : aucun appel unpdf');
  assert.equal(r2.textes, 0); assert.equal(r2.textes_non_lus, 1); assert.equal(b.m.has(`texte-piece:${SHA_PDF}`), false);
  const jeu = await b.faits.jeuActif('liasse-ent', 2024);
  assert.equal(await textePlaquette(jeu && jeu.valeur, b.faits), null);
  // PDF dont une page de moins de 40 lettres porte une image (lot plaquette-n1-texte-2 : sans image, elle serait désormais rangée) : null, aucun repli
  const scan = pdfPages([PAGES[0], ['Total 12 34 56']], [1]), b2 = base(), l2 = lecteur(); // inventé
  assert.equal(await textePDFSansScan(scan), null); assert.equal(await textePDF(scan), null);
  assert.notEqual(await textePDFSansScan(pdfPages([PAGES[0], ['Total 12 34 56']])), null, 'la même page sans image est acceptée'); // inventé
  assert.equal(await textePDFSansScan(pdfPages([PAGES[0], ['12 34 56']])), null, 'page de chiffres seuls, 0 lettre : refusée (relecture M1)'); // inventé
  const { r2: s } = await deuxTemps({ faits: b2.faits, depot: b2.depot, textePDF: l2.textePDF, ...un(scan) }, { pdf: scan });
  assert.equal(s.ok, true); assert.equal(s.textes, 0); assert.equal(s.textes_non_lus, 1); assert.equal(l2.appels.n, 1);
  assert.equal(b2.m.has(`texte-piece:${sha(scan)}`), false);
  const j = jugerRepriseN1({ an: 2025, lignes: lignesDe(D), fec: D.fec, libelles: D.libelles, reprise: D.reprise, banques: ['512001'], affectation: D.pv, regles: REGLES, resultat: RES, liasse: liasseDe(D), plaquette: null, contredits: {} });
  assert.equal(j.compteurs.reprises, 0); assert.ok(j.lignes.every((x) => x.statut !== 'repris-n-1'));
});

test('plaquette-n1-texte-1 cas 6 (piège) : plaquette remplacée (autre empreinte) : nouveau doc, nouveau jeu, texte sous la nouvelle empreinte ; l\'ancien reste', async () => {
  const b = base();
  await deuxTemps({ faits: b.faits, depot: b.depot, ...un(PDF, '2026-12-20T00:00:00Z') });
  const jeu1 = await b.faits.jeuActif('liasse-ent', 2024);
  const PDF2 = pdfPages([PAGES[0], [...PAGES[1], 'Annexe ajoutée par le cabinet, version corrigée du document']]); // inventé
  const { r2 } = await deuxTemps({ faits: b.faits, depot: b.depot, ...un(PDF2) }, { pdf: PDF2 });
  assert.equal(r2.textes, 1);
  const jeu2 = await b.faits.jeuActif('liasse-ent', 2024);
  assert.notEqual(jeu2 && jeu2.cle, jeu1 && jeu1.cle);
  assert.ok(b.m.has(`texte-piece:${SHA_PDF}`) && b.m.has(`texte-piece:${sha(PDF2)}`));
  const p = await textePlaquette(jeu2 && jeu2.valeur, b.faits);
  assert.equal(p && p.sha, sha(PDF2), 'le texte du doc du jeu actif, jamais celui d\'un autre document');
});

test('plaquette-n1-texte-1 cas 7 (piège) : deux PDF pour la même année : texte rangé pour chacun, jeu à deux documents : textePlaquette null', async () => {
  const b = base(), PDF2 = pdfPages([[...PAGES[0], 'Version 2 du document, deuxième exemplaire signé'], PAGES[1]]); // inventé
  const d = { lister: async () => [{ nom: '2024 - Bilan - E.pdf', id: 'P1' }, { nom: '2024 - Bilan - E v2.pdf', id: 'P2' }], telecharger: async (/** @type {string} */ _a, /** @type {string} */ id) => (id === 'P1' ? PDF : PDF2), maintenant: new Date('2026-12-27T00:00:00Z') };
  const r1 = await rangerPiecesEntite('j', 2024, 'ENT', 'liasse', {}, { reglages: REGLAGES, precedente: true, faits: b.faits, depot: b.depot, ...d });
  const pieces = r1.aLire.map((/** @type {any} */ x) => ({ id: x.id, empreinte: x.empreinte, texte: TEXTE_ROBOT }));
  const r2 = await rangerPiecesEntite('j', 2024, 'ENT', 'liasse', { pieces }, { reglages: REGLAGES, precedente: true, faits: b.faits, depot: b.depot, ...d });
  assert.equal(r2.textes, 2);
  const jeu = await b.faits.jeuActif('liasse-ent', 2024);
  assert.equal(jeu && jeu.valeur.docs.length, 2);
  assert.equal(await textePlaquette(jeu && jeu.valeur, b.faits), null, 'aucun choix d\'un des deux');
});

test('plaquette-n1-texte-1 cas 8 (piège) : texte plus long que MAX_TEXTE : tronqué, à prouver ; texte modifié par le masquage : rien rangé (M1)', async () => {
  const ligne = 'Ligne de texte inventée pour allonger le document au-delà de la limite '; // inventé
  const long = pdfPages(Array.from({ length: 50 }, () => Array.from({ length: 60 }, () => ligne)));
  const b = base();
  const { r2 } = await deuxTemps({ faits: b.faits, depot: b.depot, ...un(long) }, { pdf: long });
  assert.equal(r2.textes, 1);
  const t = b.m.get(`texte-piece:${sha(long)}`);
  assert.equal(t.tronque, true); assert.ok(t.longueur > 200000);
  const jeu = await b.faits.jeuActif('liasse-ent', 2024);
  const p = await textePlaquette(jeu && jeu.valeur, b.faits);
  const j = jugerRepriseN1({ an: 2025, lignes: lignesDe(D), fec: D.fec, libelles: D.libelles, reprise: D.reprise, banques: ['512001'], affectation: D.pv, regles: REGLES, resultat: RES, liasse: { ...liasseDe(D), docs: jeu && jeu.valeur.docs }, plaquette: p, contredits: {} });
  assert.equal(j.raison, ABSENT);
  // une ligne du détail qui porte un secret : masquerTexte la changerait, donc rien n'est rangé
  const secret = pdfPages([[...PAGES[0], 'mot de passe : Zorglub42'], PAGES[1]]); // inventé
  const b2 = base(), l2 = lecteur();
  const { r2: s } = await deuxTemps({ faits: b2.faits, depot: b2.depot, textePDF: l2.textePDF, ...un(secret) }, { pdf: secret });
  assert.equal(s.ok, true); assert.equal(s.textes, 0); assert.equal(s.textes_masques, 1); assert.equal(l2.appels.n, 1);
  assert.equal(b2.m.has(`texte-piece:${sha(secret)}`), false);
});

test('plaquette-n1-texte-1 cas 9 (piège) : autres sortes : aucun texte rangé, aucune lecture unpdf, réponse sans compteur texte', async () => {
  for (const sorte of ['gl', 'dat', 'fac', 'not']) {
    const b = base(), l = lecteur(), d = { reglages: REGLAGES, faits: b.faits, depot: b.depot, textePDF: l.textePDF, ...un() };
    const r1 = await rangerPiecesEntite('j', 2024, 'ENT', sorte, {}, d);
    const r2 = await rangerPiecesEntite('j', 2024, 'ENT', sorte, { pieces: r1.aLire.map((/** @type {any} */ x) => ({ id: x.id, empreinte: x.empreinte, texte: 'texte inventé' })) }, d); // inventé
    assert.equal(r2.ok, true, sorte); assert.equal(l.appels.n, 0, sorte);
    assert.equal(b.m.has(`texte-piece:${SHA_PDF}`), false, sorte);
    assert.deepEqual(Object.keys(r2).filter((k) => /^textes/.test(k)), [], sorte);
  }
});

test('plaquette-n1-texte-1 cas 10 (piège, M2) : panne pendant l\'étape texte : ok, deja, écritures et jeu identiques à un passage réussi', async () => {
  const bon = base(), { r2: ref } = await deuxTemps({ faits: bon.faits, depot: bon.depot, ...un() });
  assert.equal(ref.textes, 1);
  const pannes = /** @type {[string, any][]} */ ([
    ['lecture de la clé', { o: { lireKo: true } }],
    ['écriture de la clé', { o: { ecrireKo: true } }],
    ['unpdf lève', { o: {}, textePDF: async () => { throw new Error('unpdf'); } }],
    ['dépôt absent de la base', { o: {}, depot: { etatLire: async () => { throw new Error('base pas branchée'); }, etatEcrire: async () => {} } }]
  ]);
  for (const [nom, p] of pannes) {
    const b = base(p.o);
    const { r2 } = await deuxTemps({ faits: b.faits, depot: p.depot || b.depot, ...(p.textePDF ? { textePDF: p.textePDF } : {}), ...un() });
    assert.deepEqual(sansTextes(r2), sansTextes(ref), nom);
    assert.equal(r2.textes, 0, nom); assert.equal(r2.textes_non_gardes, 1, nom);
    assert.deepEqual(cles(b.m), cles(bon.m), `${nom} : mêmes clés de faits, jeu et fin`);
    assert.equal(b.m.has(`texte-piece:${SHA_PDF}`), false, nom);
    const r3 = await rangerPiecesEntite('j', 2024, 'ENT', 'liasse', {}, { reglages: REGLAGES, precedente: true, faits: b.faits, depot: p.depot || b.depot, ...(p.textePDF ? { textePDF: p.textePDF } : {}), ...un() });
    assert.equal(r3.deja, true, `${nom} : passage suivant, jeu déjà rangé`); assert.equal(r3.textes_non_gardes, 1, `${nom} : texte retenté`);
  }
});

test('plaquette-n1-texte-1 cas 11 (piège, M3 et M5) : chaîne complète : rangé par rangerPiecesEntite, relu par textePlaquette, lu par sectionsDuDetail, jugé par jugerRepriseN1', async () => {
  const b = base();
  const { r2 } = await deuxTemps({ faits: b.faits, depot: b.depot, ...un() });
  assert.equal(r2.textes, 1);
  const jeu = await b.faits.jeuActif('liasse-ent', 2024);
  const p = await textePlaquette(jeu && jeu.valeur, b.faits);
  assert.deepEqual(p && { sha: p.sha, complet: p.complet, tronque: p.tronque }, { sha: SHA_PDF, complet: true, tronque: false });
  assert.doesNotMatch(String(p && p.texte), /=== Page/, 'sans en-tête de page');
  assert.equal(sectionsDuDetail(p && p.texte, 2025).raison, null, 'M5 : format lu par sectionsDuDetail');
  // jeu lu de la base (sa clé de document), cases du dossier inventé : le texte rangé suffit au jugement
  const j = jugerRepriseN1({ an: 2025, lignes: lignesDe(D), fec: D.fec, libelles: D.libelles, reprise: D.reprise, banques: ['512001'], affectation: D.pv, regles: REGLES, resultat: RES, liasse: { ...liasseDe(D), docs: jeu && jeu.valeur.docs }, plaquette: p, contredits: {} });
  assert.equal(j.raison, null);
  assert.ok(j.lignes.every((x) => x.raison !== ABSENT && !/d'un autre document/.test(String(x.raison))));
  assert.ok(j.compteurs.reprises > 0, 'les à-nouveaux sont jugés sur le texte rangé');
  // le jeu de la base lui-même (cases du texte du robot) : aucune ligne ne porte la raison « texte absent »
  const k = jugerRepriseN1({ an: 2025, lignes: lignesDe(D), fec: D.fec, libelles: D.libelles, reprise: D.reprise, banques: ['512001'], affectation: D.pv, regles: REGLES, resultat: RES, liasse: jeu && jeu.valeur, plaquette: p, contredits: {} });
  assert.ok(k.lignes.every((x) => x.raison !== ABSENT));
});
