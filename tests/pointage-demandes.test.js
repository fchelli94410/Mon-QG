// 04/12 : les 3 trous du pointage (info déjà connue, demande déjà faite, case rouge jamais demandée)
import test from 'node:test';
import assert from 'node:assert/strict';
import { valeurConnue, demandeDe, marquerConnuEtDemande, texteEcrit } from '../api/_gestion.js';
import { testVraisPerso } from './aide-reglages-prives.js';

const perso = { annee2025: { sources: ['Declaration revenus 2025.pdf'], revenus: [{ libelle: 'Revenus de gérant (case 1GB)', montant: 27655 }, { libelle: 'CSG déductible', montant: -163 }] } };
const gerant = { id: 'gerant', mots: /2042.?c.?pro|revenus? (de|du) g[ée]rant/i, connu: '1GB' };
const greffe = { id: 'greffe', mots: /r[ée]c[ée]piss[ée]|d[ée]p[ôo]t des comptes/i };
const manque = { periode: '2025', libelle: 'exercice 2025', etat: 'manque' };
const fci = /\bfci\b|chrisland/;

// 06/12 (V1) : chiffre prouvé = noté, relu et rattaché à la pièce lue (empreinte)
const PREUVE = { type: 'piece', nom: 'Declaration revenus 2025.pdf', empreinte: 'd'.repeat(64), lu_le: '2026-12-06', texte: true, montant_trouve: true };
test('info déjà connue (1GB dans la déclaration) : jamais demandée ; verte seulement une fois prouvée (V1)', () => {
  assert.equal(valeurConnue(gerant, 2025, perso).montant, 27655);
  const gris = marquerConnuEtDemande(gerant, manque, 2025, [], fci, perso);
  assert.equal(gris.etat, 'a_verifier', 'perso.json seul : non vérifié');
  assert.equal(gris.aDemander, undefined);
  assert.match(gris.motif, /27655/);
  const note = { libelle: 'Revenus de gérant (case 1GB)', montant: 27655, source: 'Declaration revenus 2025.pdf', date: '2026-12-06', relu: true, preuve: PREUVE, methode: 'double lecture' };
  const autre = { ...note, montant: 27000 };
  const contraire = marquerConnuEtDemande(gerant, manque, 2025, [], fci, { annee2025: { ...perso.annee2025, notes: [autre] } });
  assert.equal(contraire.etat, 'a_reverifier', 'preuve d’un autre montant : rouge, deux valeurs');
  assert.match(contraire.motif, /perso\.json dit 27655 €, la pièce dit 27000 €/);
  const c = marquerConnuEtDemande(gerant, manque, 2025, [], fci, { annee2025: { ...perso.annee2025, notes: [note] } });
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

import { avecNotes, noterChiffreDans } from '../api/_gestion.js';
import { avecConsigneChiffres } from '../api/_outils_notes.js';
const avance = { id: 'avance', mots: /avance/i, connu: { cle: 'avis.avance', mot: 'avance', libelle: 'Avance de janvier', decalage: -1 } };

test('avance de janvier : lue sur l’avis des revenus de l’année d’avant (2026 ← avis 2025), 2025 reste à chercher', () => {
  const p = { annee2025: { avis: { avance: 2604 } } };
  assert.equal(valeurConnue(avance, 2026, p).montant, 2604);
  assert.equal(valeurConnue(avance, 2025, p), null);
});

test('chiffre noté par Claude (noter_chiffre) : connu du pointage ensuite, remplacé s’il est noté deux fois', () => {
  let n = noterChiffreDans({}, { an: 2024, cle: 'avis.avance', libelle: 'Avance', montant: 2000 }, '2026-12-04');
  n = noterChiffreDans({ ...n, _maj: 'x' }, { an: 2024, cle: 'avis.avance', libelle: 'Avance', montant: 2100 }, '2026-12-04');
  assert.equal(n.annee2024.length, 1);
  assert.equal(n._maj, undefined);
  const p = avecNotes({ annee2025: { avis: {} } }, n);
  assert.equal(valeurConnue(avance, 2025, p).montant, 2100);
  const g = avecNotes({}, noterChiffreDans({}, { an: 2026, libelle: 'Revenus de gérant (case 1GB)', montant: 30000 }, 'd'));
  assert.equal(valeurConnue(gerant, 2026, g).montant, 30000);
});

test('lecture d’un avis d’impôt : consigne de noter les chiffres ; une facture n’en a pas', () => {
  assert.ok(avecConsigneChiffres({ type: 'Avis d’impôt sur le revenu 2026' }).consigne_chiffres);
  assert.equal(avecConsigneChiffres({ type: 'Facture EDF' }).consigne_chiffres, undefined);
  assert.equal(avecConsigneChiffres({ erreur: 'x avis d’impôt' }).consigne_chiffres, undefined);
});

import { impotsNonLus } from '../api/_gestion.js';
test('avis d’impôt rangé mais jamais lu : signalé « à lire » ; lu, d’un locataire ou hors « 31 - Impôts » : rien', () => {
  const D = '03 - Finances personnelles/31 - Impôts/Déclarations et avis IR 2021-2026';
  const l = impotsNonLus([
    { nom: '2025 - Avis impot 2025 sur revenus 2024.pdf', dossier: D },
    { nom: '2025 - Avis impot 2025 sur revenus 2024.pdf', dossier: D },
    { nom: '2026 - Avis impot 2026 sur revenus 2025.pdf', dossier: D },
    { nom: 'Avis d’impôt 2025 sur revenus 2024 (locataire).pdf', dossier: D },
    { nom: '2024 - Avis d’impôt - Arles.pdf', dossier: '01 - Immobilier/11.LMNP/115-Arles/4 - Impôts' },
    { nom: '2025-06-04 - Declaration revenus 2020.pdf', dossier: D }
  ], { annee2025: { revenus: [{ libelle: 'x', montant: 1 }] } });
  // 06/12 (V1) : 2025 connue seulement par perso.json (sans preuve) = reproposée à la relecture, avec sa raison
  assert.deepEqual(l.map((f) => [f.an, f.raison]), [[2024, 'jamais lu'], [2025, 'chiffres non vérifiés : à relire avec l’empreinte de la pièce'], [2020, 'jamais lu']]);
  const prouvee = { libelle: 'x', montant: 1, source: 's', date: '2026-12-06', relu: true, preuve: { type: 'piece', nom: 's', empreinte: 'e'.repeat(64), texte: true, montant_trouve: true }, methode: 'double lecture' };
  assert.deepEqual(impotsNonLus([{ nom: '2026 - Avis impot 2026 sur revenus 2025.pdf', dossier: D }], { annee2025: { notes: [prouvee] } }), []);
  assert.equal(impotsNonLus([{ nom: '2026 - Avis impot 2026 sur revenus 2025.pdf', dossier: D }], { annee2025: { notes: [{ ...prouvee, relu: false }] } }).length, 1, 'note non relue : reproposé');
});

// D132 (P10 relu) : l'année close refaite par l'appli sort seulement les chiffres refaits sans écart ; avance, acomptes,
// remboursement et RFR de l'avis restent à relire (le rejeu ne les prouve pas)
testVraisPerso('les avis déjà rangés (2021 à 2025) ont leurs chiffres dans perso.json, mais non vérifiés : tous reproposés à la relecture (V1) ; l’année close dit ce qui reste (D132)', () => {
  const D = '03 - Finances personnelles/31 - Impôts/Déclarations et avis IR 2021-2026';
  const l = impotsNonLus([2021, 2022, 2023, 2024, 2025].map((a) => ({ nom: `${a + 1} - Avis impot ${a + 1} sur revenus ${a}.pdf`, dossier: D })));
  assert.deepEqual(l.map((f) => f.an), [2021, 2022, 2023, 2024, 2025]);
  for (const f of l.slice(0, 4)) assert.equal(f.raison, 'chiffres non vérifiés : à relire avec l’empreinte de la pièce');
  assert.match(l[4].raison, /^chiffres non vérifiés : à relire avec l’empreinte de la pièce \(reste : .*Acomptes.*avance/);
});
