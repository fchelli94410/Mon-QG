// 04/12 : les 3 trous du pointage (info déjà connue, demande déjà faite, case rouge jamais demandée)
import test from 'node:test';
import assert from 'node:assert/strict';
import { valeurConnue, demandeDe, marquerConnuEtDemande, texteEcrit } from '../api/_gestion.js';

const perso = { annee2025: { sources: ['Declaration revenus 2025.pdf'], revenus: [{ libelle: 'Revenus de gérant (case 1GB)', montant: 27655 }, { libelle: 'CSG déductible', montant: -163 }] } };
const gerant = { id: 'gerant', mots: /2042.?c.?pro|revenus? (de|du) g[ée]rant/i, connu: '1GB' };
const greffe = { id: 'greffe', mots: /r[ée]c[ée]piss[ée]|d[ée]p[ôo]t des comptes/i };
const manque = { periode: '2025', libelle: 'exercice 2025', etat: 'manque' };
const fci = /\bfci\b|chrisland/;

test('info déjà connue (1GB dans la déclaration) : la case est reçue, jamais demandée', () => {
  assert.equal(valeurConnue(gerant, 2025, perso).montant, 27655);
  const c = marquerConnuEtDemande(gerant, manque, 2025, [], fci, perso);
  assert.equal(c.etat, 'ok');
  assert.match(c.fichiers[0].nom, /27655/);
  assert.equal(valeurConnue(gerant, 2024, perso), null);
  assert.equal(valeurConnue(greffe, 2025, perso), null);
});

test('demande déjà faite par mail : « demandé à X le JJ/MM », la plus récente', () => {
  const envois = [
    { titre: 'FCI : récépissé de dépôt des comptes', texte: 'Bonjour Vanessa, peux-tu m’envoyer le récépissé ?', personnes: 'franck@x.fr, v.soubrier@crowe-fideliance.fr', quand: '2026-12-04T10:00:00Z', lien: 'L' },
    { titre: 'FCI : documents', texte: 'le récépissé de dépôt des comptes', personnes: 'franck@x.fr, a@b.fr', quand: '2026-02-01T10:00:00Z' }
  ];
  const d = demandeDe(greffe, manque, envois, fci);
  assert.equal(d.date, '2026-12-04');
  assert.equal(d.a, 'v.soubrier@crowe-fideliance.fr');
  assert.equal(marquerConnuEtDemande(greffe, manque, 2025, envois, fci, perso).demande.date, '2026-12-04');
});

test('pas de faux « demandé » : autre société, mail trop ancien, texte seulement cité en dessous', () => {
  const autre = [{ titre: 'Chelsy Invest : récépissé de dépôt des comptes', texte: '', personnes: 'f, x', quand: '2026-12-01' }];
  assert.equal(demandeDe(greffe, manque, autre, fci), null);
  const vieux = [{ titre: 'FCI récépissé', texte: '', personnes: 'f, x', quand: '2024-12-01' }];
  assert.equal(demandeDe(greffe, manque, vieux, fci), null);
  const cite = [{ titre: 'RE: FCI', texte: 'Merci, bien reçu.\nDe : Vanessa\nVoici le récépissé de dépôt des comptes', personnes: 'f, x', quand: '2026-12-01' }];
  assert.equal(demandeDe(greffe, manque, cite, fci), null);
  assert.equal(texteEcrit('a\nFrom: b'), 'a');
});

test('case rouge jamais demandée : marquée « à demander » ; une case reçue ou à venir reste telle quelle', () => {
  assert.equal(marquerConnuEtDemande(greffe, manque, 2025, [], fci, perso).aDemander, true);
  const ok = { ...manque, etat: 'ok' };
  assert.deepEqual(marquerConnuEtDemande(greffe, ok, 2025, [], fci, perso), ok);
  const av = { ...manque, etat: 'a_venir' };
  assert.deepEqual(marquerConnuEtDemande(greffe, av, 2025, [], fci, perso), av);
});
