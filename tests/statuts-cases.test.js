// Points 32 à 34 (08/12) : chaque case des écrans de collecte reçoit son statut V2 par le code de contrôle fixe,
// les deux chiffres « vérifiées / non vérifiables » et jamais 100 % tant qu'une case n'est pas vérifiée.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { statutDeCase, poserStatuts } from '../api/_verite.js';
import { fermerAnnee } from '../api/_annee_close.js';

const LE = '2026-12-08T00:00:00.000Z';
const f = [{ nom: 'Facture EDF 2026-03.pdf', lien: 'x' }];

test('case reçue avec sa pièce lue dans le dossier = vérifié ; manquante = à revérifier', () => {
  assert.equal(statutDeCase({ etat: 'ok', fichiers: f }, { lu_le: LE }), 'vérifié');
  assert.equal(statutDeCase({ etat: 'manque' }, { lu_le: LE }), 'à revérifier');
  assert.equal(statutDeCase({ etat: 'a_reverifier' }, { lu_le: LE }), 'à revérifier');
});

test('« reçu » sans pièce ni pointage n\'est jamais vert', () => {
  assert.equal(statutDeCase({ etat: 'ok' }, { lu_le: LE }), 'non vérifié');
  assert.equal(statutDeCase({ etat: 'ok', fichiers: [] }, { lu_le: LE }), 'non vérifié');
  assert.equal(statutDeCase({ etat: 'ok', preuve: { type: 'pointage' } }, { lu_le: LE }), 'vérifié');
  assert.equal(statutDeCase({ etat: 'ok', preuve: { type: 'note' } }, { lu_le: LE }), 'non vérifié');
});

test('décision de Franck (sans objet, introuvable) = non vérifiable, jamais vert', () => {
  assert.equal(statutDeCase({ etat: 'ok', decision: 'sansobjet' }, { lu_le: LE }), 'non vérifiable');
  assert.equal(statutDeCase({ etat: 'introuvable', decision: 'introuvable' }, { lu_le: LE }), 'non vérifiable');
  assert.equal(statutDeCase({ etat: 'introuvable', close: true }, { lu_le: LE }), 'non vérifiable');
});

test('à venir ou selon l\'activité = non vérifié ; dossier non lu = contrôle impossible (ni vert ni rouge)', () => {
  assert.equal(statutDeCase({ etat: 'a_venir' }, { lu_le: LE }), 'non vérifié');
  assert.equal(statutDeCase({ etat: 'a_verifier' }, { lu_le: LE }), 'non vérifié');
  assert.equal(statutDeCase({ etat: 'manque' }, { lu_le: LE, panne: true }), 'contrôle impossible');
  assert.equal(statutDeCase({ etat: 'ok', fichiers: f }, { lu_le: LE, panne: true }), 'vérifié');
});

test('un statut saisi sur la case est écrasé par le contrôle', () => {
  const g = [{ docs: [{ cases: [{ etat: 'manque', statut: 'vérifié' }] }] }];
  poserStatuts(g, LE);
  assert.equal(g[0].docs[0].cases[0].statut, 'à revérifier');
});

test('deux chiffres par groupe et au total ; « à venir » hors compte', () => {
  const g = [
    { docs: [{ cases: [{ etat: 'ok', fichiers: f }, { etat: 'manque' }, { etat: 'a_venir' }, { etat: 'ok', decision: 'sansobjet' }] }] },
    { dossiersAbsents: ['LMNP26/Arles'], docs: [{ cases: [{ etat: 'manque' }, { etat: 'ok', fichiers: f }] }] },
  ];
  const t = poserStatuts(g, LE);
  assert.deepEqual(g[0].controle, { verifiees: 1, nonVerifiables: 0, aReverifier: 1, tranchees: 1, le: LE });
  assert.deepEqual(g[1].controle, { verifiees: 1, nonVerifiables: 1, aReverifier: 0, tranchees: 0, le: LE });
  assert.deepEqual(t, { verifiees: 2, nonVerifiables: 1, aReverifier: 1, tranchees: 1, le: LE });
});

test('année close : statuts reposés après fermeture (manque devenu introuvable = non vérifiable)', () => {
  const data = { maj: LE, biens: [{ docs: [{ cases: [{ etat: 'manque' }, { etat: 'ok', fichiers: f }] }] }] };
  const fin = fermerAnnee(data, 'année close');
  assert.equal(fin.biens[0].docs[0].cases[0].statut, 'non vérifiable');
  assert.deepEqual(fin.controle, { verifiees: 1, nonVerifiables: 0, aReverifier: 0, tranchees: 1, le: LE });
});

test('les écrans affichent la date de dernière vérification (heure de Paris) et les deux chiffres, plus « Vérifié à »', async () => {
  const { readFileSync } = await import('node:fs');
  for (const p of ['public/lmnp.js', 'public/gestion.js']) {
    const s = readFileSync(p, 'utf8');
    assert.match(s, /Dernière vérification le/);
    assert.match(s, /timeZone: 'Europe\/Paris'/);
    assert.match(s, /vérifiées \/ \$\{k\.nonVerifiables\} non vérifiées/);
    assert.match(s, /pct0 >= 100 \? 99/);
    assert.doesNotMatch(s, /Vérifié à \$\{maj\}/);
  }
});

test('relecture : source de l\'écran non lue = contrôle impossible ; sans objet posé par le code (relevé lu) n\'est pas une décision de Franck', () => {
  const g = [{ docs: [{ cases: [{ etat: 'manque' }, { etat: 'ok', fichiers: f }] }] }];
  const t = poserStatuts(g, LE, { panne: true });
  assert.equal(g[0].docs[0].cases[0].statut, 'contrôle impossible');
  assert.deepEqual(t, { verifiees: 1, nonVerifiables: 1, aReverifier: 0, tranchees: 0, le: LE });
  assert.equal(statutDeCase({ etat: 'ok', banque: true, decision: 'sansobjet', fichiers: f }, { lu_le: LE }), 'vérifié');
  assert.equal(statutDeCase({ etat: 'ok', decision: 'introuvable', connu: { prouve: true }, fichiers: f }, { lu_le: LE }), 'vérifié');
});

test('relecture : à l\'écran des sociétés, les statuts sont posés après la case générique et les boîtes', async () => {
  const { readFileSync } = await import('node:fs');
  const s = readFileSync('api/_gestion.js', 'utf8');
  const i = s.indexOf('boitesDeLEcran(data'), j = s.indexOf('data.controle = poserStatuts(data.groupes'), k = s.indexOf('appliquerCaseGenerique(data');
  assert.ok(k > 0 && i > k && j > i, 'poserStatuts après appliquerCaseGenerique et boitesDeLEcran');
  assert.match(readFileSync('public/comptes.js', 'utf8'), /m\.controle\.nonVerifiables > 0/);
});

test('relecture 2 : mois « présumé sans mouvement » (pas de relevé lu) jamais vert', () => {
  assert.equal(statutDeCase({ etat: 'ok', presume: true, preuve: { type: 'pointage' } }, { lu_le: LE }), 'non vérifié');
});
