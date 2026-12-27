// Lot acces-impots-chelsy-1 (27/12/2026) : code d'activation de l'accès impôts, reçu par courrier, à taper dans les 60 jours. Écrit AVANT la ligne.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { echeances } from '../api/_calendrier.js';
import { calendrierDe } from '../api/_compta_etat.js';
import { CALENDRIER } from '../api/_config.js';

const ID = 'acces-impots-chelsy-2027', CLE = 'acces-impots-chelsy';
const ligne = () => { const l = CALENDRIER.echeances.filter((/** @type {any} */ e) => e.id.startsWith(CLE)); assert.equal(l.length, 1, 'une seule ligne ouverte'); return l[0]; };
/** numéro de demande ou code : AAAA-chiffres, ou cinq chiffres de suite ; les dates JJ/MM/AAAA passent */
const NUMERO = /\d{4}-\d{3,}|\d{5,}/;

test('accès impôts : date = jour de la demande lu dans la source + 60 jours, estimée', () => {
  const e = ligne(), m = /demande du (\d\d)\/(\d\d)\/(\d{4})/.exec(e.source);
  assert.ok(m, 'jour de la demande écrit dans la source'); assert.match(e.source, /60 jours.*impots\.gouv/);
  assert.equal(new Date(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]) + 60)).toISOString().slice(0, 10), e.date);
  assert.deepEqual([e.id, e.qui, e.confirmee, e.fait], [ID, ['Chelsy'], false, null]);
});

test('accès impôts : à venir, rappelée dès le 26/01/2027, en retard le 26/02/2027, plus rien une fois faite', () => {
  const vu = (/** @type {string} */ jour, /** @type {any} */ plus = {}) => { const r = echeances({ echeances: [{ ...ligne(), ...plus }] }, jour); return [r.echeances[0].etat, r.aRappeler.length]; };
  assert.deepEqual(['2026-12-27', '2027-01-25', '2027-01-26', '2027-02-25', '2027-02-26'].map((j) => vu(j)), [['à venir', 0], ['à venir', 0], ['proche', 1], ['proche', 1], ['en retard', 1]]);
  assert.deepEqual(vu('2027-02-26', { fait: '2027-01-10' }), ['faite', 0]);
});

test('accès impôts : l’Agenda de Chelsy dit « dès réception », les étapes et qui le fait ; aucun numéro ni code écrit', async () => {
  const x = (await calendrierDe('chelsy', { auj: '2026-12-27' })).calendrier.find((/** @type {any} */ e) => e.date === ligne().date);
  assert.ok(x && x.lien); assert.match(x.quoi, /dès réception.*code/); assert.equal(x.quiFait.faitPar, 'toi');
  const etapes = ligne().etapes.join(' ');
  for (const m of [/pas le mot de passe/, /Si rien n’est reçu.*adresse/, /Après le 25\/02\/2027.*nouvelle demande/]) assert.match(etapes, m);
  assert.doesNotMatch(JSON.stringify([ligne(), CALENDRIER.quiFait.parId[CLE]]), NUMERO);
  for (const faux of ['demande n° 2020-1234567', 'code 123456']) assert.match(faux, NUMERO); // inventé
});
