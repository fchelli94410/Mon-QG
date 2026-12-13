// Écran Compta v4, onglet « Agenda » : une seule liste par date limite (C3, D66), nombres lus dans d,
// dates seulement si d donne une date « limite ». Extraits réduits des réponses etat_lmnp / etat_gestion.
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

// C3 (lot D66, 09/12/2026, remarque de Franck : « je ne comprends pas la différence entre le 1er bloc et Ensuite ») :
// une seule liste triée par date limite, retards en haut, date sur chaque ligne, sans date à la fin, la 1re garde « Comment faire ».
const ordre = (h) => [...h.matchAll(/<div class="ag2-it[^"]*" data-tache="([^"]+)" data-date="([^"]*)"/g)].map((m) => [m[1], m[2]]);
const groupes = (h) => [...h.matchAll(/<section class="ag2-g" data-groupe="([^"]+)"/g)].map((m) => m[1]);

test('C3 : une seule liste, plus de « Le plus urgent » ni « Ensuite »', () => {
  const t = texte(agenda({ id: 'lmnp' }, LMNP, ui));
  assert.doesNotMatch(t, /Le plus urgent|Ensuite/);
  assert.match(t, /Toutes les échéances/);
});
test('C3 : retards en haut, puis par date limite, sans date à la fin', () => {
  const h = agenda({ id: 'lmnp' }, LMNP, ui), o = ordre(h);
  assert.deepEqual(groupes(h), ['retard', '2026-12', '2027-01', 'sans-date']);
  assert.deepEqual(o.slice(0, 3).map((x) => x[1]), ['2026-02-08', '2026-12-15', '2027-01-15']);
  assert.ok(o.slice(3).every((x) => x[1] === ''), 'sans date après les dates');
  const dates = o.map((x) => x[1]).filter(Boolean);
  assert.deepEqual(dates, [...dates].sort(), 'tri par date limite');
  // sans date : relevés, papiers sans limite, lignes à justifier, entrées, relevés lus en partie, papiers à classer
  assert.deepEqual(o.slice(3).map((x) => x[0]), ['releves', 'papiers', 'justifier', 'entrees', 'nonlus', 'classer']);
});
test('C3 : retard en rouge avec « en retard de N jours » (par rapport au dernier calcul) et la date', () => {
  const h = agenda({ id: 'lmnp' }, LMNP, ui), t = texte(h);
  assert.match(t, /En retard 1 Relevé de recettes · janv\. en retard de 304 jours · 08\/02\/2026/);
  assert.match(h, /ag2-it ag2-retard" data-tache="papier"/);
  assert.match(h, /ag2-dt-r/);
  assert.ok(!/15\/12\/2026[^·]*en retard|en retard de \d+ jours? · 15\/12/.test(t), 'une date à venir n’est pas en retard');
  assert.equal((t.match(/en retard de/g) || []).length, 1);
});
test('C3 puis D107 (K8) : la date sur chaque ligne datée ; plus de pastille « sans date » (le titre du groupe suffit)', () => {
  const h = agenda({ id: 'lmnp' }, LMNP, ui), t = texte(h);
  assert.match(t, /1 papier d’entrée d’argent attendu 15\/12\/2026/);
  assert.match(t, /1 papier d’entrée d’argent attendu 15\/01\/2027/);
  assert.equal((h.match(/class="ag2-dt[^"]*"/g) || []).length, ordre(h).filter((x) => x[1]).length, 'une date sur chaque ligne datée, aucune pastille sur les autres');
  assert.doesNotMatch(h, /ag2-dt-n|<span class="ag2-dt[^"]*">sans date</, 'D107 (K8)');
  assert.match(t, /Sans date 6/);
});
test('C3 puis D103, D108 (L4) : la 1re tâche a ses boutons ; « Comment faire » et « Sources » repliés dans un seul « Détails »', () => {
  const h = agenda({ id: 'lmnp' }, LMNP, ui);
  const premiere = h.slice(h.indexOf('class="ag2-it'), h.indexOf('class="ag2-it', h.indexOf('class="ag2-it') + 5));
  assert.match(premiere, /<div class="ag2-acts">/); assert.match(premiere, /<details class="ag2-aide"><summary>Détails<\/summary><p class="ag2-st">Comment faire<\/p><ul>/);
  assert.match(premiere, /data-action="deposer"/);
  assert.equal((h.match(/<div class="ag2-how">/g) || []).length, 0, 'aucune aide dépliée (D103)');
  assert.ok((h.match(/<details class="ag2-aide"><summary>Détails<\/summary><p class="ag2-st">Comment faire<\/p>/g) || []).length >= 5, 'aide repliée sur les autres');
  // D108 (L4) : un seul dépliant par carte (plus de « Comment faire » ni de « Sources » à part)
  for (const c of h.split('class="ag2-it').slice(1)) assert.ok((c.match(/<details/g) || []).length <= 1, c.slice(0, 120));
  assert.doesNotMatch(h, /<summary>(Comment faire|Sources)<\/summary>/);
  assert.doesNotMatch(h, /<details[^>]* open/);
});
test('C3 : textes de l’aide en 10 mots au plus (règle C2)', () => {
  const h = agenda({ id: 'lmnp' }, LMNP, ui) + agenda({ id: 'fci' }, FCI, ui);
  const li = [...h.matchAll(/<(?:div class="ag2-how"|details class="ag2-aide")>[\s\S]*?<\/ul>/g)].flatMap((m) => [...m[0].matchAll(/<li>(.*?)<\/li>/g)].map((x) => x[1]));
  assert.ok(li.length > 5);
  for (const x of li) assert.ok(texte(x).trim().split(/\s+/).length <= 10, x);
});
test('C3 : tâches lues dans d, nombres et mois gardés (détails repliés)', () => {
  const t = texte(agenda({ id: 'lmnp' }, LMNP, ui));
  assert.match(t, /Ajouter les relevés de 2 comptes/);
  assert.match(t, /Banque A févr\. à avr\., oct\./);
  assert.match(t, /Banque B du 27\/10 au 31\/10/);
  assert.match(t, /État du contrôle : contrôle impossible/);
  assert.match(t, /Déposer 1 papier attendu/, 'le papier daté n’est pas compté deux fois');
  assert.match(t, /Justifier 90 dépenses/);
  assert.match(t, /2 entrées d’argent à expliquer 2 lignes · 150,50 €/); // D107 (K7)
  assert.match(t, /1 relevé lu en partie ou pas lu lecture partielle/);
  assert.match(t, /Ranger 2 papiers à classer/);
  assert.doesNotMatch(t, /Déposer 2 papiers d’entrées d’argent attendus/, 'pièces datées : une ligne par date, pas de doublon');
});
test('sans aucune date : ordre des tâches sans date, la 1re ouverte', () => {
  const h = agenda({ id: 'fci' }, FCI, ui), t = texte(h);
  assert.deepEqual(groupes(h), ['sans-date']);
  assert.equal(ordre(h)[0][0], 'papiers');
  assert.match(t, /Déposer 2 papiers attendus/);
  assert.match(t, /Avis de couponnement · oct\. · où : compte-titres/);
  assert.match(t, /Justifier 2 dépenses 2 lignes · 100,00 €/);
  assert.match(t, /Vérifier 1 papier Navigo/);
  assert.match(t, /1 entrée d’argent à expliquer montant : 12,23 €/);
  assert.doesNotMatch(t, /somme des|Dire ce qu/, 'D107 (K7)');
});
test('lignes en tableau lues aussi', () => {
  const t = texte(agenda({ id: 'chelsy' }, RESUME, ui));
  assert.match(t, /Justifier 2 dépenses 2 lignes · 1 249,00 €/);
});
test('calendrier et rendez-vous dans la même liste, triés par date ; source repliée', () => {
  const photo = { calendrier: [{ date: '2099-05-04', quoi: 'Liasse', confirmee: false, source: 'CGI art. 175' }], rdv: [{ titre: 'RDV comptable', debut: '2099-02-01T10:00:00' }] };
  const h = agenda({ id: 'lmnp' }, { ...LMNP, _photo: photo }, ui), t = texte(h);
  const o = ordre(h).map((x) => x[1]).filter(Boolean);
  assert.deepEqual(o, ['2026-02-08', '2026-12-15', '2027-01-15', '2099-02-01', '2099-05-04']);
  assert.match(t, /RDV comptable 01\/02\/2099 rendez-vous à 10:00/);
  assert.match(t, /Liasse 04\/05\/2099 date estimée, à confirmer/);
  assert.match(h, /<details class="ag2-aide"><summary>Détails<\/summary><p class="ag2-st">Sources<\/p><ul>[\s\S]*Source : CGI art\. 175/); // D106 (B10), D108 (L4)
  assert.doesNotMatch(h, /Voir les relevés/, 'D108 (L5) : rendez-vous sans lien avec les banques = aucun bouton');
});
test('d vide ou absent : pas d’exception, rien d’inventé', () => {
  for (const d of [{}, null, undefined, { banque: {} }, { banque: { entrees: {} }, manquants: null }]) {
    const t = texte(agenda({ id: 'x' }, d, ui));
    assert.match(t, /À vérifier Aucune tâche trouvée/);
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
  assert.match(t, /1 entrée d’argent à expliquer/);
  assert.match(t, /Ouvre Papiers, puis « Sources »/); // D107 (K3) : le dépliant de Papiers s'appelle « Sources »
  assert.match(t, /Dis à Claude ce qu’est chaque entrée/);
});

// D106 (G2, G4) : mêmes boutons sur tous les éléments d'un même type, pas seulement le 1er
test('D106 : chaque élément à déposer a « Déposer » et « Voir dans Papiers » ; justifier = « dépenses »', () => {
  const h = agenda({ id: 'lmnp' }, LMNP, ui);
  const lignes = h.split('class="ag2-it').slice(1);
  const aDeposer = lignes.filter((l) => /data-tache="(papier|pieces|releves|papiers|justifier)"/.test(l));
  assert.ok(aDeposer.length >= 3);
  for (const l of aDeposer) { assert.match(l, /data-action="deposer"/); assert.match(l, /data-onglet="2">Voir dans Papiers/); }
  for (const l of lignes.filter((x) => /data-tache="(entrees|nonlus|verifier|classer)"/.test(x))) assert.match(l, /data-onglet="2">Voir dans Papiers/);
});

// D108 (L5) : un rendez-vous dont le titre parle de banque ou de relevés a « Voir les relevés » (onglet Papiers, data-onglet comme
// « Voir dans Papiers ») ; les autres rendez-vous n'ont aucun bouton.
test('D108 (L5) : rendez-vous banque = « Voir les relevés » vers Papiers ; autre rendez-vous = aucun bouton', () => {
  const photo = { rdv: [{ titre: 'Banques : point du mois', debut: '2099-02-01T10:00:00' }, { titre: 'Dentiste', debut: '2099-03-01T10:00:00' }, { titre: 'Relevé bancaire du mois', debut: '2099-04-01T10:00:00' }] };
  const h = agenda({ id: 'lmnp' }, { ...LMNP, _photo: photo }, ui);
  const carte = (t) => h.split('class="ag2-it').find((c) => c.includes(t)) || '';
  assert.match(carte('Banques : point du mois'), /<span class="pill" data-onglet="2">Voir les relevés<\/span>/);
  assert.doesNotMatch(carte('Dentiste'), /class="pill/);
  assert.match(carte('Relevé bancaire du mois'), /Voir les relevés/, 'relecture D108 : « Relevé » au singulier accentué reconnu');
});
