// Écran Compta v4, onglet « Agenda » : le plus urgent choisi selon d, « Ensuite » avec les nombres lus,
// échéances seulement si d donne une date « limite ». Extraits réduits des réponses etat_lmnp / etat_gestion.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../public/compta-ui.js');
require('../public/compta-agenda.js');
const ui = globalThis.ComptaUI;
const agenda = globalThis.ComptaVues.agenda;
const texte = (h) => h.replace(/<svg.*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

// Forme etat_lmnp : relevés manquants (dont un mois lu en partie), papiers attendus avec limite, entrées.
const LMNP = {
  annee: 2026, calcule_le: '2026-12-09T03:11:19.868Z',
  manquants: [
    { document: 'Justificatifs des dépenses', periode: '2026-03', libelle: 'mars (18)', ou: 'factures', limite: null },
    { document: 'Relevé de recettes', periode: '2026-01', libelle: 'janv.', ou: 'banque', limite: '2026-02-08' },
  ],
  a_verifier: [], a_classer: [{ fichier: 'a.pdf' }, { fichier: 'b.pdf' }],
  banque: {
    etat: 'contrôle impossible', parStatut: { 'à justifier': 90 },
    comptesManquants: [
      { compte: 'Banque A', mois: ['2026-02', '2026-03', '2026-04', '2026-10'] },
      { compte: 'Banque B', mois: ['2026-10'], partiels: { '2026-10': { lu: [['2026-10-01', '2026-10-26']], manque: [['2026-10-27', '2026-10-31']] } } },
    ],
    nonLus: [{ compte: 'Banque A', nom: 'x.pdf', raison: 'lecture partielle' }],
    entrees: {
      questions: [{ date: '2026-01-02', montant: 100 }, { date: '2026-01-03', montant: 50.5 }],
      piecesAttendues: [{ date: '2026-10-01', montant: 10, limite: '2026-12-15' }, { date: '2026-11-03', montant: 20, limite: '2027-01-15' }],
    },
  },
};
// Forme etat_gestion (société) : pas de relevé manquant, papiers attendus, lignes à justifier.
const FCI = {
  annee: 2026, controle: { le: '2026-12-09T03:18:30.659Z' },
  manquants: [
    { document: 'Avis de couponnement', periode: '2026-10', libelle: 'oct.', ou: 'compte-titres' },
    { document: 'Factures du mois', periode: '2026-01', libelle: 'janv.', ou: 'factures et tickets' },
  ],
  a_verifier: [{ document: 'Navigo' }], a_classer: [{ fichier: 'c.pdf' }],
  banque: {
    comptesManquants: [], parStatut: { 'à justifier': 2 },
    aJustifier: [{ date: '2026-01-05', montant: 46.14 }, { date: '2026-02-05', montant: 53.86 }],
    entrees: { questions: [{ date: '2026-01-09', montant: 12.23 }] },
  },
};
// Résumé (lignes en tableau [date, montant, note]) : seulement des lignes à justifier.
const RESUME = { annee: 2026, total: { manque: 0 }, a_classer: [], banque: { comptesManquants: [], aJustifier: [['2026-01-06', 249], ['2026-01-12', 1000, 'chèque']], entrees: { questions: [] } } };

test('relevés manquants : le plus urgent, comptes et mois lus dans d, mois lu en partie avec ses dates', () => {
  const h = agenda({ id: 'lmnp', nom: 'Location' }, LMNP, ui), t = texte(h);
  assert.match(t, /Le plus urgent Ajouter les relevés de 2 comptes/);
  assert.match(t, /Banque A févr\. à avr\., oct\./);
  assert.match(t, /Banque B du 27\/10 au 31\/10/);
  assert.match(t, /État du contrôle : contrôle impossible/);
  assert.match(t, /Comment faire/);
  assert.equal((h.match(/<li>/g) || []).length, 3);
  assert.ok(h.includes('data-action="deposer"'));
});
test('« Ensuite » : les autres tâches avec leurs nombres lus dans d', () => {
  const t = texte(agenda({ id: 'lmnp' }, LMNP, ui));
  assert.match(t, /Ensuite 6 tâches/);
  assert.match(t, /Déposer 2 papiers attendus/);
  assert.match(t, /Justifier 90 lignes du relevé/);
  assert.match(t, /Dire ce que sont 2 entrées d’argent somme des 2 lignes : 150,50 €/);
  assert.match(t, /Déposer 2 papiers d’entrées d’argent attendus somme des 2 lignes : 30,00 €/);
  assert.match(t, /1 relevé lu en partie ou pas lu /);
  assert.match(t, /Ranger 2 papiers à classer/);
});
test('échéances : seulement les champs « limite » de d, triées, date passée signalée par rapport au dernier calcul', () => {
  const t = texte(agenda({ id: 'lmnp' }, LMNP, ui));
  assert.match(t, /Agenda complet \d+ échéances? Relevé de recettes · janv\. date limite : 08\/02\/2026 · en retard/);
  assert.match(t, /1 papier d’entrée d’argent attendu date limite : 15\/12\/2026 /);
  assert.ok(t.indexOf('15/12/2026') < t.indexOf('15/01/2027'));
  assert.ok(!/15\/12\/2026 · en retard/.test(t) && !/15\/01\/2027 · en retard/.test(t), 'une date à venir n’est pas « passée »');
  assert.ok(!/Échéances/.test(texte(agenda({ id: 'fci' }, FCI, ui))), 'pas de limite dans d : pas d’échéance');
});
test('sans relevé manquant : les papiers attendus passent en premier, avec où les chercher', () => {
  const t = texte(agenda({ id: 'fci' }, FCI, ui));
  assert.match(t, /Le plus urgent Déposer 2 papiers attendus/);
  assert.match(t, /Avis de couponnement · oct\. où : compte-titres/);
  assert.match(t, /Justifier 2 lignes du relevé somme des 2 lignes : 100,00 €/);
  assert.match(t, /Vérifier 1 papier Navigo/);
  assert.match(t, /Dire ce qu’est 1 entrée d’argent montant : 12,23 €/);
});
test('ni relevé ni papier : les lignes à justifier passent en premier (lignes en tableau lues aussi)', () => {
  const t = texte(agenda({ id: 'chelsy' }, RESUME, ui));
  assert.match(t, /Le plus urgent Justifier 2 lignes du relevé somme des 2 lignes : 1 249,00 €/);
  assert.ok(!/Ensuite/.test(t));
});
test('d vide ou absent : pas d’exception, rien d’inventé', () => {
  for (const d of [{}, null, undefined, { banque: {} }, { banque: { entrees: {} }, manquants: null }]) {
    const t = texte(agenda({ id: 'x' }, d, ui));
    assert.match(t, /À vérifier Aucune tâche urgente/);
    assert.ok(!/\d/.test(t), 'aucun nombre quand d ne donne rien');
  }
});
test('texte venu de d échappé', () => {
  const h = agenda({ id: 'x' }, { banque: { comptesManquants: [{ compte: '<img src=x>', mois: ['2026-01'] }] } }, ui);
  assert.ok(!h.includes('<img'));
  assert.ok(h.includes('&lt;img src=x&gt;'));
});

test('09/12 (relecture M8) : les gestes renvoient à l’onglet qui existe (Papiers), jamais à l’ex-onglet Comptes', () => {
  const src = require('node:fs').readFileSync(require.resolve('../public/compta-agenda.js'), 'utf8');
  assert.doesNotMatch(src, /onglet Comptes/);
  const seul = { annee: 2026, total: { manque: 0 }, manquants: [], a_classer: [], banque: { comptesManquants: [], moisManquants: [], aJustifier: [], entrees: { questions: [{ date: '2026-01-09', montant: 12.23 }] } } };
  const t = texte(agenda({ id: 'lmnp' }, seul, ui));
  assert.match(t, /Dire ce qu’est 1 entrée d’argent/);
  assert.match(t, /Ouvre l’onglet Papiers : la liste est dans « Plus de détails »/);
  assert.match(t, /Dis à Claude ce qu’est chaque entrée/);
});
