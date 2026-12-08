// MAI2 et MAI3 (cahier des charges agenda ; spec technique § 3 ; décision G58, docs/DECISIONS-AGENDA.md) : les robots de
// l'organisation passent aux heures prévues dans config/organisation.json › robots, et l'en-tête de leur fichier dit les
// mêmes heures que sa ligne cron (raté vu : l'en-tête de tri-mails.yml disait « toutes les 30 minutes … de 7 h à 23 h »
// alors que le robot passait toutes les 3 h).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (rel) => readFileSync(new URL('../' + rel, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const ROBOTS = JSON.parse(lire('config/organisation.json')).robots;
const crons = (y) => [...y.matchAll(/^\s*- cron: '([^']+)'/gm)].map((m) => m[1]);
const entete = (y) => y.split('\n').filter((l) => l.startsWith('#')).join(' ');

test('MAI3 : chaque robot prévu passe exactement aux heures de config/organisation.json', () => {
  const noms = Object.keys(ROBOTS).filter((k) => !k.startsWith('_'));
  assert.deepEqual(noms.sort(), ['memoire.yml', 'tri-mails.yml']);
  for (const n of noms) assert.deepEqual(crons(lire('.github/workflows/' + n)), [ROBOTS[n]], n);
});

test('MAI3 : le tri couvre le matin en Thaïlande (passage à 0 h UTC = 7 h à Bangkok), le jour reste celui de Paris (G58)', () => {
  for (const n of ['tri-mails.yml', 'memoire.yml']) {
    const heures = ROBOTS[n].split(' ')[1];
    assert.match(heures, /^0-\d+\/3$/, n + ' : premier passage à 0 h UTC, puis toutes les 3 h');
  }
});

test('MAI2 : l’en-tête de tri-mails.yml dit les mêmes heures que sa ligne cron', () => {
  const y = lire('.github/workflows/tri-mails.yml');
  const e = entete(y);
  assert.doesNotMatch(e, /30 minutes|7 h à 23 h/, 'ancien horaire dans l’en-tête');
  const [min, h] = crons(y)[0].split(' ');
  const [de, a] = h.split('/')[0].split('-').map(Number);
  const pas = Number(h.split('/')[1]);
  const passages = Math.floor((a - de) / pas) + 1;
  assert.match(e, new RegExp(`\\b${passages} passages\\b`), 'nombre de passages par jour');
  assert.match(e, new RegExp(`toutes les ${pas} h de ${de} h à ${a} h UTC`), 'plage et pas');
  assert.equal(min, '5');
});
