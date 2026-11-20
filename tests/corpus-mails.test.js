// 20/11 (relecture 9) : corpus unique des mails fournisseurs (sujets à accepter / écarter, montants attendus),
// rassemblé sur 9 tours de relecture. Toute modification du tri des factures doit le garder vert.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fraisConnu, montantMail } from '../api/_lmnp_mails.js';
const c = JSON.parse(fs.readFileSync(new URL('./donnees/corpus-mails.json', import.meta.url), 'utf8'));

test(`corpus : ${c.sujets.length} sujets triés comme attendu`, () => {
  const ko = c.sujets.filter((s) => !s.connu).filter((s) => !!fraisConnu({ id: 'x', subject: s.sujet, bodyPreview: s.apercu || '', from: { emailAddress: { address: s.de, name: s.nom || '' } }, receivedDateTime: '2026-11-14T09:00:00Z' }) !== s.attendu);
  assert.deepEqual(ko.map((s) => `${s.attendu ? 'rejeté' : 'accepté'} : ${s.de} | ${s.sujet}`), []);
});
test(`corpus : ${c.montants.length} montants lus comme attendu`, () => {
  const ko = c.montants.filter((x) => montantMail(x.texte) !== x.attendu);
  assert.deepEqual(ko.map((x) => `${x.texte} → ${montantMail(x.texte)} (attendu ${x.attendu})`), []);
});
