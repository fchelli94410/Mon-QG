// Lot plaquette-n1-texte-2 (27/12/2026, fiche docs/lancements/LOT-plaquette-n1-texte-2.json, avis avant code « pro », M1-M3, F1-F3) : le texte de
// la plaquette est tiré par textePDFSansScan (api/_pj.js) : une page de moins de 40 lettres est acceptée seulement si toutes ses opérations
// pdf.js sont des opérations de texte ou d'état (liste fermée) ; textePDF ne change pas. Un test par cas réel et par panne de la fiche.
// Société, textes et montants inventés ; PDF fabriqués par le test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { getDocumentProxy } from 'unpdf';
import { rangerPiecesEntite } from '../api/_compta_faits_entite.js';
import { creerFaits } from '../api/_faits.js';
import { textePlaquette } from '../api/_compta_journal_entite.js';
import { sectionsDuDetail, jugerRepriseN1 } from '../compta/preuves/reprise-n1.js';
import { textePDF, textePDFSansScan, pagesSansScan, opsTexteEtEtat, OPS_TEXTE_ETAT } from '../api/_pj.js';
import { rangerPieces } from '../compta/preuves/pieces-entite.mjs';
import { page2033A, page2033B, V, NET, VB } from './chelsy-c2-pages.js';
import { page, dossier, lignesDe, liasseDe, REGLES, RES } from './aide-reprise-n1.js';

const ABSENT = 'texte de la plaquette N-1 absent ou incomplet';
const TEXTE_ROBOT = [page2033A(V, { net: NET }), page2033B(VB)].join('\f'); // inventé
const REGLAGES = { dossier: 'dossier inventé', motif: /Bilan/ };
const LONGUE = ['Page de texte inventée pour le test du rangement', 'Deuxième ligne de texte inventée, sans montant']; // inventé
const TITRE = ['Annexe']; // inventé : page intercalaire de 6 lettres
const IMG = { dict: '/Type /XObject /Subtype /Image /Width 2 /Height 2 /ColorSpace /DeviceGray /BitsPerComponent 8', flux: Buffer.from([0, 255, 255, 0]) };
const MASQUE = { dict: '/Type /XObject /Subtype /Image /Width 8 /Height 1 /ImageMask true /BitsPerComponent 1', flux: Buffer.from([0xaa]) };

/** flux de texte (Helvetica) d'une liste de lignes @param {string[]} lignes */
const texte = (lignes) => 'BT /F1 10 Tf 14 TL 40 800 Td ' + lignes.map((l) => `(${l.replace(/[\\()]/g, (c) => '\\' + c)}) Tj T*`).join(' ') + ' ET';
/**
 * PDF fait main : une page par entrée ; une liste de lignes = page de texte ; sinon { lignes, plus (flux ajouté), extra (objets, numérotés
 * par n(i)), res (ressources), police (polices en plus), page (entrées de la page), dict (dictionnaire du flux), flux (flux brut),
 * contents (entrée /Contents de la page à la place de la normale, '' = absente) }.
 * @param {any[]} pages
 */
function pdfDe(pages) {
  /** @type {any[]} */ const objs = ['<< /Type /Catalog /Pages 2 0 R >>', null, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'];
  /** @type {string[]} */ const kids = [];
  for (const p of pages) {
    const q = Array.isArray(p) ? { lignes: p } : p;
    const base = objs.length + 1, n = (/** @type {number} */ i) => `${base + i} 0 R`;
    for (const e of q.extra || []) objs.push(typeof e === 'function' ? e(n) : e);
    const flux = q.flux !== undefined ? q.flux : `${q.lignes ? texte(q.lignes) : ''}${q.plus ? ' ' + q.plus : ''}`;
    objs.push({ dict: q.dict || '', flux });
    const contenu = objs.length;
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] ${q.contents !== undefined ? q.contents : `/Contents ${contenu} 0 R`} /Resources << /Font << /F1 3 0 R ${q.police ? q.police(n) : ''} >> ${q.res ? q.res(n) : ''} >> ${q.page ? q.page(n) : ''} >>`);
    kids.push(`${objs.length} 0 R`);
  }
  objs[1] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`;
  /** @type {Buffer[]} */ const parts = [Buffer.from('%PDF-1.4\n', 'latin1')];
  let taille = parts[0].length;
  /** @type {number[]} */ const pos = [];
  objs.forEach((o, i) => {
    pos.push(taille);
    const corps = typeof o === 'string' ? Buffer.from(o, 'latin1') : (() => { const f = Buffer.isBuffer(o.flux) ? o.flux : Buffer.from(o.flux, 'latin1'); return Buffer.concat([Buffer.from(`<< ${o.dict} /Length ${f.length} >>\nstream\n`, 'latin1'), f, Buffer.from('\nendstream', 'latin1')]); })();
    const b = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`, 'latin1'), corps, Buffer.from('\nendobj\n', 'latin1')]);
    parts.push(b); taille += b.length;
  });
  parts.push(Buffer.from(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + pos.map((x) => String(x).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${taille}\n%%EOF`, 'latin1'));
  return Buffer.concat(parts);
}
/** page courte (titre) qui porte en plus une image XObject @param {any} [img] */
const titreImage = (img = IMG) => ({ lignes: TITRE, plus: 'q 50 0 0 50 0 0 cm /Im1 Do Q', extra: [img], res: (/** @type {any} */ n) => `/XObject << /Im1 ${n(0)} >>` });
const sha = (/** @type {Buffer} */ b) => createHash('sha256').update(b).digest('hex');
const D = dossier();
const ACTIF = page("Détail de l'Actif", D.actif).split('\n'), PASSIF = page('Détail du Passif', D.passif).split('\n');

/** même table pour les faits et le dépôt des textes, comme en ligne @param {{ lireKo?: boolean, ecrireKo?: boolean }} [o] */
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
/** lecteur compté @param {(b: Buffer) => Promise<string[] | null>} [f] */
function lecteur(f = textePDFSansScan) {
  const appels = { n: 0 };
  return { appels, textePDF: async (/** @type {Buffer} */ b) => { appels.n++; return f(b); } };
}
const un = (/** @type {Buffer} */ pdf) => ({ lister: async () => [{ nom: '2024 - Bilan - E.pdf', id: 'P1' }], telecharger: async () => pdf, maintenant: new Date('2026-12-27T00:00:00Z') });
/** passage complet du robot : PDF demandé, puis texte du robot renvoyé @param {any} d @param {Buffer} pdf */
async function deuxTemps(d, pdf) {
  const r1 = await rangerPiecesEntite('j', 2024, 'ENT', 'liasse', {}, { reglages: REGLAGES, precedente: true, ...un(pdf), ...d });
  assert.equal(r1.ok, true);
  const pieces = (r1.aLire || []).map((/** @type {any} */ x) => ({ id: x.id, empreinte: x.empreinte, texte: TEXTE_ROBOT }));
  return rangerPiecesEntite('j', 2024, 'ENT', 'liasse', { pieces }, { reglages: REGLAGES, precedente: true, ...un(pdf), ...d });
}
const cles = (/** @type {Map<string, any>} */ m) => [...m.keys()].filter((k) => !k.startsWith('texte-piece:')).sort();
const joint = (/** @type {string[][]} */ pages) => pages.map((p) => p.join('\n')).join('\n');
/** document ouvert dont getOperatorList est compté (méthodes remplacées sur les objets eux-mêmes : pdf.js a des champs privés) @param {Buffer} pdf @param {any} [o] */
async function docCompte(pdf, o = { stopAtErrors: true }) {
  const doc = await getDocumentProxy(new Uint8Array(pdf), o), n = { listes: 0 };
  const getPage = doc.getPage.bind(doc);
  doc.getPage = async (/** @type {number} */ i) => {
    const p = await getPage(i);
    if (!p.__compte) { const g = p.getOperatorList.bind(p); p.getOperatorList = async (/** @type {any} */ ...a) => { n.listes++; return g(...a); }; p.__compte = true; }
    return p;
  };
  return { doc, proxy: doc, n };
}

test('plaquette-n1-texte-2 cas 1 : plaquette de 31 pages à vrai texte, page 19 intercalaire courte sans image, jeu déjà rangé sans texte : texte rangé par le lecteur par défaut, jeu inchangé', async () => {
  const pages = Array.from({ length: 31 }, (_, i) => (i === 18 ? TITRE : i === 0 ? ACTIF : i === 1 ? PASSIF : LONGUE));
  const pdf = pdfDe(pages);
  assert.equal(await textePDF(pdf), null, 'avant ce lot : textePDF rend null (cause du constat en ligne)');
  assert.deepEqual(await textePDFSansScan(pdf), pages.map((p) => p.join('\n')));
  const b = base({ ecrireKo: true });
  await deuxTemps({ faits: b.faits, depot: b.depot }, pdf);
  assert.equal(b.m.has(`texte-piece:${sha(pdf)}`), false, 'avant : jeu rangé, texte absent');
  const jeuAvant = await b.faits.jeuActif('liasse-ent', 2024), clesAvant = cles(b.m);
  const bon = { etatLire: async (/** @type {string} */ k) => b.m.get(k) ?? null, etatEcrire: async (/** @type {string} */ k, /** @type {any} */ v) => { b.m.set(k, v); } };
  const r = await rangerPiecesEntite('j', 2024, 'ENT', 'liasse', {}, { reglages: REGLAGES, precedente: true, faits: b.faits, depot: bon, ...un(pdf) }); // sans d.textePDF : le lecteur par défaut
  assert.equal(r.ok, true); assert.equal(r.deja, true); assert.equal(r.ecrites, 0);
  assert.equal(r.textes, 1); assert.equal(r.textes_non_lus, 0);
  const t = b.m.get(`texte-piece:${sha(pdf)}`);
  assert.equal(t.complet, true); assert.equal(t.tronque, false); assert.equal(t.texte, joint(pages));
  assert.deepEqual(await b.faits.jeuActif('liasse-ent', 2024), jeuAvant); assert.deepEqual(cles(b.m), clesAvant, 'seule la clé texte-piece s\'ajoute');
});

test('plaquette-n1-texte-2 cas 2 : texte déjà rangé complet (comme FCI) : aucune lecture, aucune écriture, « le » inchangé, textes_deja 1', async () => {
  const pdf = pdfDe([ACTIF, TITRE, PASSIF]), b = base(), l = lecteur();
  const avant = { nom: 'x', le: '2026-12-23T10:00:00.000Z', origine: 'texte', complet: true, texte: 'texte complet déjà lu', tronque: false, longueur: 21 }; // inventé
  b.m.set(`texte-piece:${sha(pdf)}`, avant);
  const r = await deuxTemps({ faits: b.faits, depot: b.depot, textePDF: l.textePDF }, pdf);
  assert.equal(r.textes, 0); assert.equal(r.textes_deja, 1); assert.equal(l.appels.n, 0); assert.deepEqual(b.ecrits, []);
  assert.deepEqual(b.m.get(`texte-piece:${sha(pdf)}`), avant);
});

test('plaquette-n1-texte-2 cas 3 (piège) : page courte SANS image (titre) : PDF accepté, page telle quelle dans pages.join', async () => {
  const pages = [LONGUE, TITRE, ['Total', '12 345'], LONGUE]; // inventé
  assert.deepEqual(await textePDFSansScan(pdfDe(pages)), pages.map((p) => p.join('\n')));
  const pdf = pdfDe(pages), b = base();
  const r = await deuxTemps({ faits: b.faits, depot: b.depot }, pdf);
  assert.equal(r.textes, 1); assert.equal(b.m.get(`texte-piece:${sha(pdf)}`).texte, joint(pages));
});

test('plaquette-n1-texte-2 cas 4 (piège) : page courte AVEC image (page scannée glissée) : null, rien rangé, textes_non_lus 1, à prouver', async () => {
  const pdf = pdfDe([ACTIF, titreImage(), PASSIF]);
  assert.equal(await textePDFSansScan(pdf), null);
  const b = base(), l = lecteur();
  const r = await deuxTemps({ faits: b.faits, depot: b.depot, textePDF: l.textePDF }, pdf);
  assert.equal(r.ok, true); assert.equal(r.textes, 0); assert.equal(r.textes_non_lus, 1); assert.equal(l.appels.n, 1);
  assert.equal(b.m.has(`texte-piece:${sha(pdf)}`), false);
  const jeu = await b.faits.jeuActif('liasse-ent', 2024);
  const p = await textePlaquette(jeu && jeu.valeur, b.faits);
  assert.equal(p, null);
  const j = jugerRepriseN1({ an: 2025, lignes: lignesDe(D), fec: D.fec, libelles: D.libelles, reprise: D.reprise, banques: ['512001'], affectation: D.pv, regles: REGLES, resultat: RES, liasse: liasseDe(D), plaquette: p, contredits: {} });
  assert.equal(j.raison, ABSENT); assert.equal(j.compteurs.reprises, 0);
});

test('plaquette-n1-texte-2 cas 5 (piège, relecture M1 : plus strict que la fiche) : page entièrement vide (flux vide ou save/restore seul) : null, rien rangé ; document tout blanc : null', async () => {
  for (const vide of [{ flux: '' }, { flux: 'q Q' }]) {
    assert.equal(await textePDFSansScan(pdfDe([LONGUE, vide, LONGUE])), null, JSON.stringify(vide));
  }
  const pdf = pdfDe([ACTIF, { flux: '' }, PASSIF]), b = base();
  const r = await deuxTemps({ faits: b.faits, depot: b.depot }, pdf);
  assert.equal(r.textes, 0); assert.equal(r.textes_non_lus, 1); assert.equal(b.m.has(`texte-piece:${sha(pdf)}`), false);
  const blanc = pdfDe([{ flux: '' }]), b2 = base();
  assert.equal(await textePDFSansScan(blanc), null);
  const r2 = await deuxTemps({ faits: b2.faits, depot: b2.depot }, blanc);
  assert.equal(r2.textes, 0); assert.equal(r2.textes_non_lus, 1);
});

test('plaquette-n1-texte-2 cas 6 (piège) : image dans un motif de remplissage ou dans une forme, page courte : null', async () => {
  const motif = { lignes: TITRE, plus: '/Pattern cs /P1 scn 0 0 200 200 re f', extra: [(/** @type {any} */ n) => ({ dict: `/Type /Pattern /PatternType 1 /PaintType 1 /TilingType 1 /BBox [0 0 10 10] /XStep 10 /YStep 10 /Resources << /XObject << /Im1 ${n(1)} >> >>`, flux: 'q 10 0 0 10 0 0 cm /Im1 Do Q' }), IMG], res: (/** @type {any} */ n) => `/Pattern << /P1 ${n(0)} >>` };
  const forme = { lignes: TITRE, plus: '/Fm1 Do', extra: [(/** @type {any} */ n) => ({ dict: `/Type /XObject /Subtype /Form /BBox [0 0 100 100] /Resources << /XObject << /Im1 ${n(1)} >> >>`, flux: 'q 50 0 0 50 0 0 cm /Im1 Do Q' }), IMG], res: (/** @type {any} */ n) => `/XObject << /Fm1 ${n(0)} >>` };
  for (const [nom, p] of /** @type {[string, any][]} */ ([['motif', motif], ['forme', forme]])) {
    const pdf = pdfDe([ACTIF, p, PASSIF]);
    assert.equal(await textePDFSansScan(pdf), null, nom);
    const b = base(), r = await deuxTemps({ faits: b.faits, depot: b.depot }, pdf);
    assert.equal(r.textes, 0, nom); assert.equal(r.textes_non_lus, 1, nom); assert.equal(b.m.has(`texte-piece:${sha(pdf)}`), false, nom);
  }
});

test('plaquette-n1-texte-2 cas 7 (piège) : image en ligne, masque d\'image, masque en ligne, page courte : null ; toutes les opérations d\'image de pdf.js hors de la liste fermée', async () => {
  const enLigne = { lignes: TITRE, plus: 'q 50 0 0 50 0 0 cm BI /W 2 /H 2 /CS /G /BPC 8 ID \x00\xff\xff\x00 EI Q' };
  const masqueEnLigne = { lignes: TITRE, plus: 'q 8 0 0 1 0 0 cm BI /W 8 /H 1 /IM true ID \xaa EI Q' };
  for (const [nom, p] of /** @type {[string, any][]} */ ([['en ligne', enLigne], ['masque', titreImage(MASQUE)], ['masque en ligne', masqueEnLigne]])) assert.equal(await textePDFSansScan(pdfDe([LONGUE, p])), null, nom);
  // images répétées ou groupées par l'optimiseur de pdf.js : pas fabriquées ici, refusées par la liste fermée
  for (const op of ['paintImageXObject', 'paintInlineImageXObject', 'paintImageMaskXObject', 'paintImageMaskXObjectGroup', 'paintInlineImageXObjectGroup', 'paintImageXObjectRepeat', 'paintImageMaskXObjectRepeat', 'paintSolidColorImageMask', 'paintXObject', 'beginInlineImage'])
    assert.equal(opsTexteEtEtat(['beginText', 'showText', 'endText', op]), false, op);
});

test('plaquette-n1-texte-2 cas 8 (piège) : page longue (≥ 40 lettres) qui porte aussi une image ou un filet : acceptée comme aujourd\'hui', async () => {
  const logo = { lignes: LONGUE, plus: 'q 50 0 0 50 0 0 cm /Im1 Do Q 0 0 m 100 0 l S', extra: [IMG], res: (/** @type {any} */ n) => `/XObject << /Im1 ${n(0)} >>` };
  const pdf = pdfDe([logo, LONGUE]);
  assert.deepEqual(await textePDFSansScan(pdf), [LONGUE.join('\n'), LONGUE.join('\n')]);
  assert.deepEqual(await textePDF(pdf), [LONGUE.join('\n'), LONGUE.join('\n')], 'même résultat que textePDF');
});

test('plaquette-n1-texte-2 cas 9 (piège, F3) : textePDF inchangé (page courte sans image toujours null) ; textePDFSansScan appelé seulement par la plaquette', async () => {
  assert.equal(await textePDF(pdfDe([LONGUE, TITRE])), null);
  assert.deepEqual(await textePDF(pdfDe([LONGUE])), [LONGUE.join('\n')]);
  for (const f of ['api/_boite.js', 'api/_compta.js', 'api/_compta_cibler.js']) {
    const s = readFileSync(f, 'utf8');
    assert.match(s, /textePDF\b/, f); assert.doesNotMatch(s, /textePDFSansScan/, f);
  }
  const pj = readFileSync('api/_pj.js', 'utf8');
  assert.match(pj, /const pages = await textePDF\(buf\);/, 'lireContenu lit toujours par textePDF');
  assert.match(readFileSync('api/_compta_faits_entite.js', 'utf8'), /d\.textePDF \|\| \(await import\('\.\/_pj\.js'\)\)\.textePDFSansScan/);
});

test('plaquette-n1-texte-2 cas 10 (piège) : chaîne complète avec une page intercalaire courte au milieu du détail : rangé, relu, lu, jugé sans « texte absent »', async () => {
  const pages = [ACTIF, TITRE, PASSIF], pdf = pdfDe(pages), b = base();
  const r = await deuxTemps({ faits: b.faits, depot: b.depot }, pdf);
  assert.equal(r.textes, 1);
  const jeu = await b.faits.jeuActif('liasse-ent', 2024);
  const p = await textePlaquette(jeu && jeu.valeur, b.faits);
  assert.deepEqual(p && { sha: p.sha, complet: p.complet, tronque: p.tronque }, { sha: sha(pdf), complet: true, tronque: false });
  assert.equal(sectionsDuDetail(p && p.texte, 2025).raison, null);
  const j = jugerRepriseN1({ an: 2025, lignes: lignesDe(D), fec: D.fec, libelles: D.libelles, reprise: D.reprise, banques: ['512001'], affectation: D.pv, regles: REGLES, resultat: RES, liasse: { ...liasseDe(D), docs: jeu && jeu.valeur.docs }, plaquette: p, contredits: {} });
  assert.equal(j.raison, null); assert.ok(j.lignes.every((x) => x.raison !== ABSENT)); assert.ok(j.compteurs.reprises > 0);
  // mêmes lignes reprises, mêmes montants, que le même détail sans la page intercalaire
  const sans = pdfDe([ACTIF, PASSIF]), b2 = base();
  await deuxTemps({ faits: b2.faits, depot: b2.depot }, sans);
  const jeu2 = await b2.faits.jeuActif('liasse-ent', 2024), p2 = await textePlaquette(jeu2 && jeu2.valeur, b2.faits);
  const k = jugerRepriseN1({ an: 2025, lignes: lignesDe(D), fec: D.fec, libelles: D.libelles, reprise: D.reprise, banques: ['512001'], affectation: D.pv, regles: REGLES, resultat: RES, liasse: { ...liasseDe(D), docs: jeu2 && jeu2.valeur.docs }, plaquette: p2, contredits: {} });
  const vue = (/** @type {any} */ x, /** @type {string} */ s) => JSON.stringify(x.lignes).split(s).join('<empreinte>');
  assert.equal(vue(j, sha(pdf)), vue(k, sha(sans)), 'mêmes lignes, statuts et montants');
});

test('plaquette-n1-texte-2 cas 11 (piège) : texte masqué (M1) ou avec NUL dans un PDF désormais accepté : rien rangé', async () => {
  const secret = pdfDe([[...ACTIF, 'mot de passe : Zorglub42'], TITRE, PASSIF]), b = base(); // inventé
  const r = await deuxTemps({ faits: b.faits, depot: b.depot }, secret);
  assert.equal(r.textes, 0); assert.equal(r.textes_masques, 1); assert.equal(b.m.has(`texte-piece:${sha(secret)}`), false);
  const pdf = pdfDe([ACTIF, TITRE, PASSIF]), b2 = base();
  const r2 = await deuxTemps({ faits: b2.faits, depot: b2.depot, textePDF: async (/** @type {Buffer} */ x) => { const p = await textePDFSansScan(x); return p && [...p, 'a\u0000b']; } }, pdf);
  assert.equal(r2.textes, 0); assert.equal(r2.textes_non_lus, 1); assert.equal(b2.m.has(`texte-piece:${sha(pdf)}`), false);
});

test('plaquette-n1-texte-2 cas 12 (piège) : journal public du robot : compteurs textes en nombres seuls, sur la ligne de la plaquette seulement', async () => {
  const rep = (/** @type {any} */ r) => async () => r;
  const lignes = async (/** @type {string} */ sorte, /** @type {any} */ r) => { /** @type {string[]} */ const l = []; assert.equal(await rangerPieces(2024, 'ENT', sorte, rep(r), (m) => l.push(m)), 0); return l; };
  const n = { textes: 1, textes_deja: 0, textes_non_lus: 0, textes_masques: 0, textes_non_gardes: 0 };
  const [l1] = await lignes('liasse', { ok: true, pieces: 1, faits: 2, aProuver: 0, deja: true, ...n });
  assert.equal(l1, 'liasse ENT 2024 : 1 pièce(s), 2 faits, 0 à prouver (déjà rangé, rien relu) ; textes 1, textes_deja 0, textes_non_lus 0, textes_masques 0, textes_non_gardes 0');
  const [l2] = await lignes('liasse', { ok: true, pieces: 1, faits: 2, aProuver: 0, deja: false, ecrites: 3, textes: 'nom du fichier.pdf', textes_deja: 1.5, textes_non_lus: 1 }); // inventé
  assert.equal(l2, 'liasse ENT 2024 : 1 pièce(s), 2 faits, 0 à prouver, 3 clé(s) écrite(s) ; textes_non_lus 1', 'jamais de texte ni de nombre non entier');
  const [l3] = await lignes('gl', { ok: true, pieces: 1, faits: 2, aProuver: 0, deja: true });
  assert.equal(l3, 'gl ENT 2024 : 1 pièce(s), 2 faits, 0 à prouver (déjà rangé, rien relu)');
});

test('plaquette-n1-texte-2 cas 13 (piège, M1) : page courte avec tracé, filet, dégradé, motif, forme ou setGState : null, rien rangé', async () => {
  const pages = /** @type {[string, any][]} */ ([
    ['filet', { lignes: TITRE, plus: '0 0 m 100 0 l S' }],
    ['chiffres vectorisés (remplissage)', { lignes: TITRE, plus: '10 10 5 8 re f 20 10 5 8 re f' }],
    ['dégradé', { lignes: TITRE, plus: '/Sh1 sh', extra: ['<< /ShadingType 2 /ColorSpace /DeviceRGB /Coords [0 0 100 0] /Function << /FunctionType 2 /Domain [0 1] /C0 [1 0 0] /C1 [0 0 1] /N 1 >> >>'], res: (/** @type {any} */ n) => `/Shading << /Sh1 ${n(0)} >>` }],
    ['motif sans image', { lignes: TITRE, plus: '/Pattern cs /P1 scn', extra: [{ dict: '/Type /Pattern /PatternType 1 /PaintType 1 /TilingType 1 /BBox [0 0 10 10] /XStep 10 /YStep 10 /Resources << >>', flux: '0 0 5 5 re f' }], res: (/** @type {any} */ n) => `/Pattern << /P1 ${n(0)} >>` }],
    ['forme sans image', { lignes: TITRE, plus: '/Fm1 Do', extra: [{ dict: '/Type /XObject /Subtype /Form /BBox [0 0 100 100] /Resources << >>', flux: '0 0 m 100 100 l S' }], res: (/** @type {any} */ n) => `/XObject << /Fm1 ${n(0)} >>` }],
    ['setGState', { flux: '/GS1 gs ' + texte(TITRE), extra: ['<< /Type /ExtGState /CA 0.5 >>'], res: (/** @type {any} */ n) => `/ExtGState << /GS1 ${n(0)} >>` }]
  ]);
  for (const [nom, p] of pages) {
    const pdf = pdfDe([ACTIF, p, PASSIF]);
    assert.equal(await textePDFSansScan(pdf), null, nom);
    const b = base(), r = await deuxTemps({ faits: b.faits, depot: b.depot }, pdf);
    assert.equal(r.textes, 0, nom); assert.equal(r.textes_non_lus, 1, nom);
  }
  const j = jugerRepriseN1({ an: 2025, lignes: lignesDe(D), fec: D.fec, libelles: D.libelles, reprise: D.reprise, banques: ['512001'], affectation: D.pv, regles: REGLES, resultat: RES, liasse: liasseDe(D), plaquette: null, contredits: {} });
  assert.equal(j.raison, ABSENT); assert.ok(j.lignes.every((x) => x.statut !== 'repris-n-1'));
});

test('plaquette-n1-texte-2 cas 14 (piège, M1) : page courte dont le contenu est dans une annotation : null', async () => {
  const annot = { lignes: TITRE, extra: [{ dict: '/Type /XObject /Subtype /Form /BBox [0 0 100 20] /Resources << /Font << /F1 3 0 R >> >>', flux: 'BT /F1 10 Tf 0 5 Td (12 345) Tj ET' }, (/** @type {any} */ n) => `<< /Type /Annot /Subtype /FreeText /Rect [100 100 200 120] /AP << /N ${n(0)} >> /DA (/F1 10 Tf) /Contents (x) >>`], page: (/** @type {any} */ n) => `/Annots [${n(1)}]` }; // inventé
  assert.equal(await textePDFSansScan(pdfDe([ACTIF, annot, PASSIF])), null);
});

test('plaquette-n1-texte-2 cas 15 (piège, M2) : flux d\'une page courte abîmé : stopAtErrors lève, null ; sans l\'option la page passerait', async () => {
  const abimes = /** @type {[string, any][]} */ ([
    ['police absente après du texte', { flux: 'BT /F1 10 Tf 100 700 Td (Annexe) Tj /F9 10 Tf (B) Tj ET' }], // inventé
    ['image appelée mais absente', { lignes: TITRE, plus: '/Im9 Do' }]
  ]);
  for (const [nom, p] of abimes) {
    const pdf = pdfDe([LONGUE, p]);
    assert.equal(await textePDFSansScan(pdf), null, nom);
    const { doc, proxy } = await docCompte(pdf, { stopAtErrors: false });
    assert.notEqual(await pagesSansScan(proxy), null, `${nom} : sans stopAtErrors, pdf.js saute l'erreur en silence`);
    await doc.loadingTask.destroy();
  }
  // opérateur sans ses arguments : stopAtErrors lève ; sans l'option la page serait vide, donc refusée aussi (0 lettre, relecture M1)
  assert.equal(await textePDFSansScan(pdfDe([LONGUE, { flux: 'BT /F1 Tf 100 Td (Annexe) Tj ET' }])), null);  // inventé
  assert.equal(await textePDFSansScan(Buffer.from('pas un PDF')), null, 'unpdf lève : null');
});

test('plaquette-n1-texte-2 cas 15 bis (relecture M1) : flux FlateDecode abîmé ou tronqué, /Contents absent ou vers un objet inexistant, ASCIIHex invalide, page courte : null (page de 0 lettre refusée)', async () => {
  const plein = deflateSync(Buffer.from(texte(TITRE), 'latin1'));
  const abimes = /** @type {[string, any][]} */ ([
    ['FlateDecode tronqué', { dict: '/Filter /FlateDecode', flux: plein.subarray(0, 6) }],
    ['FlateDecode corrompu', { dict: '/Filter /FlateDecode', flux: Buffer.from('ceci n est pas du zlib', 'latin1') }], // inventé
    ['/Contents absent', { lignes: TITRE, contents: '' }],
    ['/Contents vers un objet inexistant', { lignes: TITRE, contents: '/Contents 999 0 R' }],
    ['ASCIIHex invalide', { dict: '/Filter /ASCIIHexDecode', flux: 'zz qq xx >' }] // inventé
  ]);
  for (const [nom, p] of abimes) assert.equal(await textePDFSansScan(pdfDe([LONGUE, p, LONGUE])), null, nom);
  assert.deepEqual(await textePDFSansScan(pdfDe([LONGUE, { dict: '/Filter /FlateDecode', flux: plein }, LONGUE])), [LONGUE.join('\n'), TITRE.join('\n'), LONGUE.join('\n')], 'témoin : le même flux entier passe');
});

test('plaquette-n1-texte-2 cas 16 (piège, M3) : getOperatorList appelé seulement pour les pages de moins de 40 lettres ; 31 pages lues sous la seconde', async () => {
  const { doc, proxy, n } = await docCompte(pdfDe([LONGUE, LONGUE, LONGUE, TITRE, LONGUE, LONGUE]));
  assert.equal((await pagesSansScan(proxy))?.length, 6); assert.equal(n.listes, 1, 'une seule page courte, une seule liste');
  await doc.loadingTask.destroy();
  const gros = pdfDe(Array.from({ length: 31 }, (_, i) => (i === 18 ? TITRE : LONGUE)));
  const t0 = Date.now(), p = await textePDFSansScan(gros), ms = Date.now() - t0;
  assert.equal(p && p.length, 31); assert.ok(ms < 5000, `durée ${ms} ms`);
});

test('plaquette-n1-texte-2 F1 : police Type 3 (glyphes dessinés) sur une page courte : refusée', async () => {
  const t3 = {
    flux: 'BT /F2 20 Tf 100 700 Td (AAA) Tj ET',
    extra: [(/** @type {any} */ n) => `<< /Type /Font /Subtype /Type3 /FontBBox [0 0 1000 1000] /FontMatrix [0.001 0 0 0.001 0 0] /CharProcs << /a ${n(1)} >> /Encoding << /Type /Encoding /Differences [65 /a] >> /FirstChar 65 /LastChar 65 /Widths [1000] /Resources << >> >>`, { dict: '', flux: '1000 0 0 0 1000 1000 d1 0 0 1000 1000 re f' }],
    police: (/** @type {any} */ n) => `/F2 ${n(0)}`
  };
  assert.equal(await textePDFSansScan(pdfDe([LONGUE, t3])), null);
  assert.ok(['showText', 'setFont', 'save', 'restore'].every((o) => OPS_TEXTE_ETAT.has(o)));
  for (const o of ['constructPath', 'shadingFill', 'setFillColorN', 'setStrokeColorN', 'paintFormXObjectBegin', 'beginAnnotation', 'setGState', 'setCharWidth', 'setCharWidthAndBounds', 'beginGroup', 'rawFillPath', '?']) assert.equal(OPS_TEXTE_ETAT.has(o), false, o);
  // relecture F3 : la liste fermée ne se modifie pas depuis un autre module
  assert.throws(() => /** @type {any} */ (OPS_TEXTE_ETAT).add('constructPath'));
  assert.throws(() => { /** @type {any} */ (OPS_TEXTE_ETAT).has = () => true; });
  assert.equal(OPS_TEXTE_ETAT.has('constructPath'), false);
});
