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
test('C3 puis D115 (G12) : retards en haut, puis « À faire maintenant » (sans date), puis par date limite', () => {
  const h = agenda({ id: 'lmnp' }, LMNP, ui), o = ordre(h);
  assert.deepEqual(groupes(h), ['retard', 'sans-date', '2026-12', '2027-01']);
  assert.deepEqual(o.slice(0, 1).map((x) => x[1]), ['2026-02-08']);
  assert.ok(o.slice(1, 7).every((x) => x[1] === ''), 'sans date juste après les retards');
  assert.deepEqual(o.slice(7).map((x) => x[1]), ['2026-12-15', '2027-01-15']);
  const dates = o.map((x) => x[1]).filter(Boolean);
  assert.deepEqual(dates, [...dates].sort(), 'tri par date limite');
  // sans date : relevés, papiers sans limite, lignes à justifier, entrées, relevés lus en partie, papiers à classer
  assert.deepEqual(o.slice(1, 7).map((x) => x[0]), ['releves', 'papiers', 'justifier', 'entrees', 'nonlus', 'classer']);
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
  assert.match(t, /1 justificatif d’entrée d’argent à déposer 15\/12\/2026/); // D109 (M4)
  assert.match(t, /1 justificatif d’entrée d’argent à déposer 15\/01\/2027/);
  assert.equal((h.match(/class="ag2-dt[^"]*"/g) || []).length, ordre(h).filter((x) => x[1]).length, 'une date sur chaque ligne datée, aucune pastille sur les autres');
  assert.doesNotMatch(h, /ag2-dt-n|<span class="ag2-dt[^"]*">sans date</, 'D107 (K8)');
  assert.match(t, /À faire maintenant 6/); // D115 (G12)
});
test('C3 puis D103, D108 (L4), D109 (M2) : la 1re tâche a ses boutons ; « Comment faire » replié sur la carte ; un seul « Sources » en bas', () => {
  const h = agenda({ id: 'lmnp' }, LMNP, ui);
  const premiere = h.slice(h.indexOf('class="ag2-it'), h.indexOf('class="ag2-it', h.indexOf('class="ag2-it') + 5));
  assert.match(premiere, /<div class="ag2-acts">/); assert.match(premiere, /<details class="ag2-aide"><summary>Comment faire<\/summary><ul>/);
  assert.match(premiere, /data-action="deposer"/);
  assert.equal((h.match(/<div class="ag2-how">/g) || []).length, 0, 'aucune aide dépliée (D103)');
  assert.ok((h.match(/<details class="ag2-aide"><summary>Comment faire<\/summary>/g) || []).length >= 5, 'aide repliée sur les autres');
  // D109 (M2) : un dépliant au plus par carte, « Comment faire » seulement ; plus de « Détails » ; les sources dans UN seul dépliant en bas
  for (const c of h.split('class="ag2-it').slice(1)) assert.ok((c.split('<details class="ag2-aide ag2-sources"')[0].match(/<details/g) || []).length <= 1, c.slice(0, 120));
  assert.doesNotMatch(h, /<summary>Détails<\/summary>|class="ag2-st"/);
  assert.equal((h.match(/<summary>Sources<\/summary>/g) || []).length, 1);
  assert.ok(h.lastIndexOf('class="ag2-it') < h.indexOf('<details class="ag2-aide ag2-sources"><summary>Sources</summary>'), 'Sources en bas de page');
  assert.doesNotMatch(h, /<details[^>]* open/);
});
// D109 (M2) : chaque carte sans texte d'aide n'a aucun dépliant ; chaque source de carte est gardée, une ligne par tâche « titre : source »
test('D109 (M2) : un seul « Sources » en bas, une ligne par tâche (titre court : source), rien perdu ; pas de dépliant vide', () => {
  const photo = { calendrier: [{ date: '2099-05-04', quoi: 'Liasse', confirmee: false, source: 'CGI art. 175' }], rdv: [{ titre: 'RDV comptable', debut: '2099-02-01T10:00:00' }] };
  const h = agenda({ id: 'lmnp' }, { ...LMNP, _photo: photo }, ui);
  const src = h.slice(h.indexOf('<details class="ag2-aide ag2-sources">'));
  const lignes = [...src.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => texte(m[1]).trim());
  assert.deepEqual(lignes, ['Ajouter les relevés de 2 comptes : État du contrôle : contrôle impossible', 'Déposer 1 papier attendu : Justificatifs des dépenses · mars (18) · où : factures', 'Liasse : Source : CGI art. 175']); // D115 (G12) : ordre de la page
  const carte = (t) => (h.split('<details class="ag2-aide ag2-sources"')[0].split('class="ag2-it').find((c) => c.includes(t)) || ''); // D115 : la dernière carte s'arrête avant « Sources »
  assert.doesNotMatch(carte('>Liasse<'), /<details/, 'échéance sans aide : aucun dépliant sur la carte');
  assert.doesNotMatch(carte('RDV comptable'), /<details/);
  // la règle « qui le fait » reste dans les sources (mêmes textes qu'avant, D63)
  const QF = { libelles: { appli: 'l’appli', aVerifier: 'qui le fait : à vérifier' }, taches: { classer: { faitPar: 'appli', raison: 'robot de tri', preuve: 'api/x.js' } } };
  const q = agenda({ id: 'lmnp' }, { ...LMNP, _photo: { quiFait: QF } }, ui);
  assert.match(texte(q.slice(q.indexOf('ag2-sources'))), /Ranger 2 papiers reçus pas reconnus : Qui le fait : l’appli \(robot de tri\) Preuve : api\/x\.js/);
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
  assert.match(t, /Ranger 2 papiers reçus pas reconnus/);
  assert.doesNotMatch(t, /Déposer 2 papiers d’entrées d’argent attendus/, 'pièces datées : une ligne par date, pas de doublon');
});
test('sans aucune date : ordre des tâches sans date, la 1re ouverte', () => {
  const h = agenda({ id: 'fci' }, FCI, ui), t = texte(h);
  assert.deepEqual(groupes(h), ['sans-date']);
  assert.equal(ordre(h)[0][0], 'papiers');
  assert.match(t, /Déposer 2 papiers attendus/);
  assert.match(t, /Avis de couponnement · oct\. · où : compte-titres/);
  assert.match(t, /Justifier 2 dépenses 2 lignes · 100,00 €/);
  assert.match(t, /Vérifier 1 papier reçu Navigo/);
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
  assert.match(t, /RDV comptable 01\/02\/2099 rendez-vous à 10 h/); // D115 (A9)
  assert.match(t, /Liasse 04\/05\/2099 · estimée/); // D115 (G6) : « estimée » sur la date, la phrase une fois en haut
  assert.match(t, /Dates marquées « estimée » : d’après le calendrier fiscal, à confirmer\./);
  assert.match(h, /<details class="ag2-aide ag2-sources"><summary>Sources<\/summary><ul>[\s\S]*<li>Liasse : Source : CGI art\. 175<\/li>/); // D106 (B10), D109 (M2)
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

// D109 (7e passage de forme, M1) : une tâche dont la date limite est passée (avant aujourd'hui) et pas faite est en tête, avec une
// étiquette rouge « en retard » ; sans tâche en retard, rien ne change (aucune étiquette, aucun groupe « En retard »).
test('D109 (M1) : tâche en retard en tête avec l’étiquette rouge « en retard » ; aucune sans retard', () => {
  const auj = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).slice(0, 10);
  const hier = new Date(Date.parse(auj + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);
  // relecture D109 : le retard se mesure au dernier calcul (ici aujourd'hui) ; un calcul plus ancien que la date limite = pas de retard déduit
  const d = { annee: 2026, calcule_le: auj + 'T08:00:00Z', manquants: [{ document: 'Avis', libelle: 'x', limite: hier }, { document: 'Plus tard', libelle: 'y', limite: '2999-01-01' }] };
  const h = agenda({ id: 'lmnp' }, d, ui);
  assert.equal(ordre(h)[0][1], hier, 'en tête');
  assert.deepEqual(groupes(h)[0], 'retard');
  const premiere = h.split('class="ag2-it').slice(1)[0];
  assert.match(premiere, /^ ag2-retard"/); assert.match(premiere, /<span class="ag2-qui ag2-late">en retard<\/span>/);
  assert.equal((h.match(/ag2-late/g) || []).length, 1, 'seule la tâche en retard porte l’étiquette');
  assert.match(require('node:fs').readFileSync(require.resolve('../public/compta-agenda.js'), 'utf8'), /\.ag2-qui\.ag2-late\{background:#FDECEA;color:#B3442B\}/, 'étiquette rouge');
  // sans retard : rien ne change
  const sans = agenda({ id: 'lmnp' }, { annee: 2026, calcule_le: '2000-01-01T00:00:00Z', manquants: [{ document: 'Plus tard', libelle: 'y', limite: '2999-01-01' }] }, ui);
  assert.doesNotMatch(sans, /ag2-late|ag2-retard|data-groupe="retard"|en retard/);
  // calcul ancien (avant la date limite) : rien déduit d'un état périmé, aucune étiquette
  const ancien = agenda({ id: 'lmnp' }, { annee: 2026, calcule_le: '2000-01-01T00:00:00Z', manquants: [{ document: 'Avis', libelle: 'x', limite: hier }] }, ui);
  assert.doesNotMatch(ancien, /ag2-late/);
});

// D109 (M3) : « Payer la CFE … sur impots.gouv » a un bouton secondaire « Ouvrir impots.gouv » ; texte et adresse lus dans
// config/calendrier.json (echeances[].lien), recopiés par api/_compta_etat.js › calendrierDe
test('D109 (M3) : bouton « Ouvrir impots.gouv » lu dans le calendrier, nouvel onglet ; aucune adresse dans l’écran', async () => {
  const fs = require('node:fs');
  const CAL = JSON.parse(fs.readFileSync(new URL('../config/calendrier.json', import.meta.url), 'utf8'));
  const cfe = CAL.echeances.filter((e) => /^Payer la CFE .* sur impots\.gouv$/.test(e.quoi));
  assert.ok(cfe.length >= 2); for (const e of cfe) assert.deepEqual(e.lien, { texte: 'Ouvrir impots.gouv', url: 'https://www.impots.gouv.fr' });
  const { calendrierDe } = await import('../api/_compta_etat.js');
  const r = await calendrierDe('lmnp', { config: { CALENDRIER: CAL, PERSO: {}, SOCIETES_TENUES: [], PRENOM: 'X' }, auj: '2026-01-02' });
  const c = r.calendrier.find((x) => /^Payer la CFE 2026/.test(x.quoi));
  assert.deepEqual(c.lien, { texte: 'Ouvrir impots.gouv', url: 'https://www.impots.gouv.fr' });
  // action 75 : chaque ligne porte exactement le lien de SA propre échéance (taxe de séjour : site de la ville), ou aucun
  const attendu = [[/CFE/, 'https://www.impots.gouv.fr'], [/^Taxe de séjour/, 'https://taxe-sejour.arles.fr'], [/^Déclarer qui occupe/, 'https://www.impots.gouv.fr'], [/^Déclarer (?:la TVA des commissions|les commissions et honoraires)/, 'https://www.impots.gouv.fr']]; // lot 82 : TVA et DAS2 de la location meublée
  for (const x of r.calendrier) assert.equal(x.lien ? x.lien.url : null, (attendu.find(([m]) => m.test(x.quoi)) || [null, null])[1], x.quoi);
  const h = agenda({ id: 'lmnp' }, { annee: 2026, _photo: { calendrier: [c, { date: '2099-01-01', quoi: 'Autre' }] } }, ui);
  const carte = (t) => h.split('class="ag2-it').find((x) => x.includes(t)) || '';
  assert.match(carte('Payer la CFE'), /<a class="pill ag2-lien" href="https:\/\/www\.impots\.gouv\.fr" target="_blank" rel="noopener">Ouvrir impots\.gouv<\/a>/);
  assert.doesNotMatch(carte('Autre'), /ag2-lien/);
  assert.doesNotMatch(fs.readFileSync(require.resolve('../public/compta-agenda.js'), 'utf8'), /impots\.gouv\.fr/, 'adresse dans la config, pas dans l’écran');
  assert.doesNotMatch(agenda({ id: 'lmnp' }, { annee: 2026, _photo: { calendrier: [{ ...c, lien: { texte: 'x', url: 'javascript:alert(1)' } }] } }, ui), /ag2-lien/, 'seulement une adresse https');
});

// D109 (M4) : les pièces attendues des entrées d'argent sont les relevés de versement des plateformes à ranger (api/_lmnp_entrees.js) :
// « N justificatifs d'entrées d'argent à déposer » (singulier : « 1 justificatif d'entrée d'argent à déposer ») ; même libellé à l'Accueil
test('D109 (M4) : « N justificatifs d’entrées d’argent à déposer », daté ou non, et à l’Accueil', () => {
  const d = { annee: 2026, banque: { entrees: { piecesAttendues: [{ montant: 1, limite: '2999-01-15' }, { montant: 2, limite: '2999-01-15' }, { montant: 3 }] } } };
  const t = texte(agenda({ id: 'lmnp' }, d, ui));
  assert.match(t, /2 justificatifs d’entrées d’argent à déposer 15\/01\/2999/);
  assert.match(t, /1 justificatif d’entrée d’argent à déposer montant : 3,00 €/);
  assert.doesNotMatch(t, /papiers? d’entrées? d’argent attendus?|loyers/);
  assert.deepEqual(globalThis.ComptaVues.echeances(d, ui).map((x) => x.t), ['2 justificatifs d’entrées d’argent à déposer']);
});
