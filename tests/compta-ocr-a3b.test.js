// Lot A-3b-1 (21/12/2026, feuille de route action 14) : lecteur OCR gratuit du robot « Classement » amélioré.
// Pages blanches et pages courtes (toute l'encre dans des mots lus) comptées lues ; rotation par la détection d'orientation de
// tesseract ; tableurs .xls, documents .doc et mails .msg lus par des outils gratuits (catdoc, msgconvert) ; lectures sans OCR
// déjà rangées gardées (aucun téléchargement de plus). Données inventées.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { lirePgm, pgm, tourner, motsTsv, texteDesMots, jugerPage, rotationOsd, SEUILS_PAGE } from '../compta/preuves/ocr-page.js';
import { relireParOcr } from '../compta/preuves/relier.js';
import { lirePieceJointe, porteMontant } from '../compta/preuves/pj.js';
import { creerCache } from '../compta/preuves/cache-robot.js';
import { lectureSansOcr, reemploiLecture, texteXls } from '../compta/preuves/lecture.mjs';

/** page blanche de l × h, avec des rectangles noirs [x, y, l, h] */
const page = (l, h, noirs = []) => {
  const px = Buffer.alloc(l * h, 255);
  for (const [x, y, w, hh] of noirs) for (let j = y; j < y + hh; j++) px.fill(0, j * l + x, j * l + x + w);
  return { l, h, c: 1, px };
};
const LONG = 'Facture du fournisseur exemple pour le logement meublé '; // inventé
const ligneTsv = (x, y, w, h, conf, t, ligne = 1) => [5, 1, 1, 1, ligne, 1, x, y, w, h, conf, t].join('\t');
const TSV_TETE = 'level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext';

test('PGM : lu, réécrit à l\'identique, tourné de 90, 180 et 270 degrés (sens des aiguilles d\'une montre)', () => {
  const p = page(3, 2, [[0, 0, 1, 1]]); // pixel noir en haut à gauche
  const b = pgm(p);
  assert.equal(b.subarray(0, 2).toString(), 'P5');
  assert.deepEqual(lirePgm(b), p);
  assert.deepEqual(lirePgm(Buffer.concat([Buffer.from('P5\n# commentaire\n3 2\n255\n'), p.px])), p);
  const r90 = tourner(p, 90);
  assert.deepEqual([r90.l, r90.h], [2, 3]);
  assert.equal(r90.px[1], 0); // en haut à droite après 90°
  assert.equal(tourner(p, 180).px[5], 0); // en bas à droite
  assert.equal(tourner(p, 270).px[4], 0); // en bas à gauche (2 × 3 : index 2 × 2 + 0)
  assert.deepEqual(tourner(p, 0), p);
  assert.throws(() => tourner(p, 45));
  assert.throws(() => lirePgm(Buffer.from('P2\n1 1\n255\n0')));
  // couleurs (P6) : 3 octets par pixel, tournés ensemble ; gris = luminance
  const coul = { l: 2, h: 1, c: 3, px: Buffer.from([10, 20, 30, 255, 255, 255]) };
  assert.deepEqual(lirePgm(pgm(coul)), coul);
  assert.deepEqual(tourner(coul, 180).px, Buffer.from([255, 255, 255, 10, 20, 30]));
  assert.equal(jugerPage({ l: 100, h: 100, c: 3, px: Buffer.alloc(30000, 255) }, []).vierge, true);
  const rouge = { l: 100, h: 100, c: 3, px: Buffer.alloc(30000, 255) }; for (let i = 0; i < 100; i++) rouge.px[3 * i + 1] = rouge.px[3 * i + 2] = 0;
  assert.equal(jugerPage(rouge, []).vierge, false); // trait rouge : luminance sous le seuil
});

test('mots de tesseract (tsv) : texte refait ligne par ligne, mots sans confiance écartés', () => {
  const tsv = [TSV_TETE, ligneTsv(10, 10, 40, 10, 95, 'Total'), ligneTsv(60, 10, 40, 10, 91, '12,34'), ligneTsv(10, 30, 40, 10, 88, 'Merci', 2),
    [4, 1, 1, 1, 3, 0, 0, 0, 1, 1, -1, ''].join('\t')].join('\n');
  const m = motsTsv(tsv);
  assert.equal(m.length, 3);
  assert.deepEqual(m[0], { x: 10, y: 10, l: 40, h: 10, conf: 95, texte: 'Total', cle: '1|1|1' });
  assert.equal(texteDesMots(m), 'Total 12,34\nMerci');
});

test('page jugée : blanche, entièrement lue (toute l\'encre dans des mots lus) ou non lue', () => {
  const l = 1000, h = 1000;
  assert.deepEqual(jugerPage(page(l, h), []), { vierge: true, complete: false, encre: 0, horsMots: 0 });
  // quelques poussières (moins de 0,01 % de la page) : blanche
  assert.equal(jugerPage(page(l, h, [[5, 5, 5, 5]]), []).vierge, true);
  // une tache sans mot lu : ni blanche ni lue
  const tache = jugerPage(page(l, h, [[100, 100, 60, 60]]), []);
  assert.deepEqual([tache.vierge, tache.complete], [false, false]);
  // pied de page court : toute l'encre est dans les mots lus avec confiance
  const pied = page(l, h, [[100, 900, 200, 20]]);
  const mots = [{ x: 100, y: 900, l: 200, h: 20, conf: 96, texte: 'Page 4/4', cle: '1|1|1' }];
  assert.deepEqual([jugerPage(pied, mots).vierge, jugerPage(pied, mots).complete], [false, true]);
  // même page avec un logo (encre hors des mots) : non lue
  assert.equal(jugerPage(page(l, h, [[100, 900, 200, 20], [600, 100, 80, 80]]), mots).complete, false);
  // mot lu avec une confiance faible : non lue (l'OCR a peut-être mal lu)
  assert.equal(jugerPage(pied, [{ ...mots[0], conf: SEUILS_PAGE.confiance - 1 }]).complete, false);
  // encre grise pâle (scan délavé) comptée comme encre : jamais « blanche »
  const pale = page(l, h); pale.px.fill(180, 0, 300 * l);
  assert.equal(jugerPage(pale, []).vierge, false);
});

test('rotation lue sur la détection d\'orientation (psm 0) seulement si la confiance suffit', () => {
  assert.equal(rotationOsd('Page number: 0\nOrientation in degrees: 90\nRotate: 270\nOrientation confidence: 13.78\n'), 270);
  assert.equal(rotationOsd('Rotate: 180\nOrientation confidence: 0.5\n'), 0);
  assert.equal(rotationOsd('Too few characters. Skipping this page'), 0);
  assert.equal(rotationOsd('Rotate: 45\nOrientation confidence: 9\n'), 0);
});

test('OCR page par page : page blanche et page courte entièrement lue ne rendent plus la pièce « lue en partie »', () => {
  const ocr = (i) => (i === 1 ? { texte: '', vierge: true, complete: false } : i === 2 ? { texte: 'Page 3/3', vierge: false, complete: true } : { texte: 'x', vierge: false, complete: false });
  assert.deepEqual(relireParOcr(`${LONG}${LONG}\f\f\f`, 3, ocr, 30), { texte: `${LONG}${LONG}\f\fPage 3/3`, relues: 1, nonLues: 0, vierges: 1, pagesVierges: [2], pagesNonLues: [] }); // lot constat-pages-1
  // page courte NON entièrement lue (encre hors des mots) : non lue, comme avant
  assert.equal(relireParOcr(`${LONG}${LONG}\f\f`, 2, () => ({ texte: 'x', vierge: false, complete: false })).nonLues, 1);
  // ancien lecteur (texte seul) toujours accepté
  assert.deepEqual(relireParOcr('\f', 1, () => `${LONG}`), { texte: LONG, relues: 1, nonLues: 0, vierges: 0, pagesVierges: [], pagesNonLues: [] }); // lot constat-pages-1
});

test('pièces jointes .xls, .doc, .msg : lues par l\'outil donné, sinon « format non lu » ; outil en échec = non lu', () => {
  const outils = {
    pdf: () => ({ texte: '', complet: true }), image: () => '',
    xls: () => 'Fournisseur\tMontant\nVendeur exemple\t45.95\n\fTotal\t1234.5\n', // inventé
    doc: () => 'Facture exemple, total 45,95 €', // inventé
    msg: () => Buffer.from('Subject: Facture\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nMontant 45,95 EUR\r\n'), // inventé
  };
  const xls = lirePieceJointe(Buffer.from('x'), 'xls', outils);
  assert.equal(xls.complet, true);
  assert.ok(porteMontant(xls, 4595) && porteMontant(xls, 123450));
  assert.ok(porteMontant(lirePieceJointe(Buffer.from('x'), 'doc', outils), 4595));
  const msg = lirePieceJointe(Buffer.from('x'), 'msg', outils);
  assert.deepEqual([msg.complet, porteMontant(msg, 4595)], [true, true]);
  for (const e of ['xls', 'doc', 'msg']) {
    assert.deepEqual(lirePieceJointe(Buffer.from('x'), e, { pdf: outils.pdf, image: outils.image }).causes, [`format non lu (${e})`]);
    assert.deepEqual(lirePieceJointe(Buffer.from('x'), e, { ...outils, [e]: () => { throw new Error('outil absent'); } }).causes, ['pièce jointe abîmée ou protégée']);
  }
});

test('tableur .xls : nombres écrits au centime à la française, cellules de texte gardées', () => {
  assert.equal(texteXls('Libellé\t45.95\nAutre\t1234.5\n\fTotal\t26.439999999999998\tréf 12.3.4\n'), 'Libellé\t45,95\nAutre\t1234,50\n\fTotal\t26,44\tréf 12.3.4\n'); // inventé
});

test('lectures déjà rangées : une lecture complète sans OCR de la version précédente est gardée, toute autre est relue', () => {
  assert.equal(lectureSansOcr({ texte: LONG, relues: 0, nonLues: 0 }), true);
  assert.equal(lectureSansOcr({ texte: LONG, relues: 1, nonLues: 0 }), false);
  assert.equal(lectureSansOcr({ texte: LONG, relues: 0, nonLues: 1 }), false);
  assert.equal(lectureSansOcr({ textes: [{ texte: LONG, export: false }], complet: true, causes: [] }), true);
  assert.equal(lectureSansOcr({ textes: [], complet: false, causes: ['format non lu (xls)'] }), false);
  assert.equal(lectureSansOcr({ texte: 'a;b' }), true); // export csv
  assert.equal(lectureSansOcr({ texte: null }), false);
  const garde = reemploiLecture({ texte: 'T1', anciennes: ['ancienne'] });
  assert.equal(garde({ v: 'ancienne', texte: LONG, relues: 0, nonLues: 0 }), true);
  assert.equal(garde({ v: 'inconnue', texte: LONG, relues: 0, nonLues: 0 }), false);
  assert.equal(garde({ v: 'autre', vt: 'T1', texte: LONG, relues: 0, nonLues: 0 }), true);
  assert.equal(garde({ v: 'autre', vt: 'T0', texte: LONG, relues: 0, nonLues: 0 }), false);
  assert.equal(garde({ v: 'ancienne', texte: LONG, relues: 2, nonLues: 0 }), false);
});

test('mémoire du robot : lecture d\'une autre version rendue seulement si le réemploi l\'accepte', async () => {
  const appel = async (_q, corps) => ({ ok: true, valeurs: corps.cles.map((c) => ({ a: { v: 'V0', texte: 'x', relues: 0, nonLues: 0 }, b: { v: 'V0', texte: 'x', relues: 1, nonLues: 0 } })[c.split(':')[1]] ?? null) });
  const c = creerCache({ appel, reemploi: (x) => x.v === 'V0' && x.relues === 0 });
  await c.precharger('lecture', ['pdf:a', 'pdf:b']);
  assert.ok(c.lecture('pdf:a', 'V1'));
  assert.equal(c.lecture('pdf:b', 'V1'), null);
  const sans = creerCache({ appel });
  await sans.precharger('lecture', ['pdf:a']);
  assert.equal(sans.lecture('pdf:a', 'V1'), null);
});

const outilLa = (c) => spawnSync(c, ['-h'], { encoding: 'utf8' }).error === undefined;
test('xls2csv (catdoc, gratuit) lit un vrai fichier .xls inventé', { skip: outilLa('xls2csv') ? false : 'xls2csv absent de ce poste (installé dans le robot : compta-classement.yml)' }, async () => {
  const { lireXls } = await import('../compta/preuves/lecture.mjs');
  const t = lireXls(readFileSync(new URL('./donnees/a3b-essai.xls', import.meta.url)));
  assert.match(t, /Vendeur Exemple\t45,95/);
  assert.match(t, /Total\t26,44/);
});

test('serveur (op cacherobot) : lecture rangée avec sa version « texte » et ses pages blanches acceptée ; champ inconnu toujours refusé', async () => {
  const { valeurControlee } = await import('../api/_compta_cache_robot.js');
  const cle = `pdf:${'a'.repeat(64)}`;
  assert.ok(valeurControlee('lecture', cle, { v: 'V1', vt: 'T1', texte: 'x', relues: 1, nonLues: 0, vierges: 2 }));
  assert.ok(valeurControlee('lecture', cle, { v: 'V1', texte: 'x', relues: 1, nonLues: 0 }));
  assert.equal(valeurControlee('lecture', cle, { v: 'V1', vt: 'T 1', texte: 'x', relues: 1, nonLues: 0 }), null);
  assert.equal(valeurControlee('lecture', cle, { v: 'V1', texte: 'x', relues: 1, nonLues: 0, vierges: -1 }), null);
  assert.equal(valeurControlee('lecture', cle, { v: 'V1', texte: 'x', relues: 1, nonLues: 0, autre: 1 }), null);
  assert.ok(valeurControlee('lecture', `export:${'b'.repeat(64)}`, { v: 'V1', vt: 'T1', texte: 'a;b' }));
  assert.ok(valeurControlee('lecture', `pj:${'c'.repeat(64)}`, { v: 'V1', vt: 'T1', textes: [], complet: true, causes: [] }));
});
