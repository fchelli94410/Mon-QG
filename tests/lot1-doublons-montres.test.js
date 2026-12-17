// D426 (lot 1 de l'audit « outil pro », écart A8 ; MAR5) : un mouvement lu deux fois (relevés qui se chevauchent, opérations en
// ligne déjà lues sur un relevé) est compté une fois, mais JAMAIS retiré en silence : il est noté avec sa raison et le relevé gardé,
// déposé avec le pointage et montré à l'écran. Données fictives.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const { dedoublonner } = await import('../robots/pointage.mjs');
const { dedoublonnerEnLigne } = await import('../robots/releves_en_ligne.mjs');
const op = (releve, extra = {}) => ({ compte: 'Banque X', date: '2031-03-31', montant: -45.59, sens: 'debit', libelle: 'CARTE BOUTIQUE Z', releve, releveDu: '2031-03-01', releveAu: '2031-04-22', ...extra });

test('BLOQUANT D426 : 2e lecture sur un autre relevé = notée (relevé gardé, raison), compte inchangé', () => {
  const r = [];
  const out = dedoublonner([op('r1.pdf'), op('r2.pdf')], r);
  assert.equal(out.length, 1);
  assert.equal(r.length, 1);
  assert.equal(r[0].releve, 'r2.pdf');
  assert.equal(r[0].garde, 'r1.pdf');
  assert.equal(r[0].montant, -45.59);
  assert.match(r[0].raison, /autre relevé/);
  const r3 = [];
  dedoublonner([op('r2.pdf'), op('r2.pdf'), op('r2.pdf'), op('r1.pdf')], r3);
  assert.equal(r3.length, 1);
  assert.equal(r3[0].garde, 'r2.pdf');
  assert.equal(r3[0].releve, 'r1.pdf');
});

test('BLOQUANT D426 : jumeau au libellé coupé autrement = noté ; mêmes lignes du même relevé = rien noté', () => {
  const r = [];
  dedoublonner([op('r1.pdf'), op('r2.pdf', { libelle: 'CARTE BOUTIQUE Z / COMMERCE' })], r);
  assert.equal(r.length, 1);
  assert.match(r[0].raison, /deux relevés du même compte/);
  const r2 = [];
  assert.equal(dedoublonner([op('r1.pdf'), op('r1.pdf')], r2).length, 2);
  assert.equal(r2.length, 0);
});

test('BLOQUANT D426 : opération en ligne déjà lue sur un relevé = notée ; sans liste, ancien appel inchangé', () => {
  const r = [];
  const out = dedoublonnerEnLigne([op('r1.pdf'), { ...op(undefined), libelle: 'autre texte', enLigne: true }], dedoublonner, r);
  assert.equal(out.length, 1);
  assert.equal(r.length, 1);
  assert.match(r[0].raison, /en ligne/);
  assert.equal(dedoublonner([op('r1.pdf'), op('r2.pdf')]).length, 1);
});

test('BLOQUANT D426 : déposé par le robot, gardé par le serveur, montré à l\'écran', () => {
  const run = fs.readFileSync(new URL('../robots/pointage-run.mjs', import.meta.url), 'utf8');
  assert.match(run, /dedoublonnerEnLigne\(ops, dedoublonner, doublonsLus\)/);
  assert.match(run, /doublons: doublonsLus/);
  assert.match(fs.readFileSync(new URL('../api/_lmnp.js', import.meta.url), 'utf8'), /doublons: data\.doublons\.slice/);
  assert.match(fs.readFileSync(new URL('../api/_compta_etat.js', import.meta.url), 'utf8'), /c\.doublonsLus = p\.v\.doublons/);
  assert.match(fs.readFileSync(new URL('../public/compta-bilan.js', import.meta.url), 'utf8'), /lu.*deux fois, compté/);
});
