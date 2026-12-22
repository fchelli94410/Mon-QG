// SUI2, SUI3, SUI4 (étape 6, 05/12/2026) : compteur des 30 nuits, classe des demandes, 3 feux de « terminé ».
import { TEMOIN } from '../api/_controle_quotidien.js';
const sourcesTemoin = async () => JSON.parse(JSON.stringify(TEMOIN)); // V4 : contrôle quotidien sur le jeu témoin (aucun réseau)
import test from 'node:test';
import assert from 'node:assert/strict';
import { jugerNuit, compteurSuivant, classerDemande, feux, bilanNuit, noterDefaut, feuxEcran } from '../api/_bilan_nuit.js';

const T = Date.parse('2026-12-06T05:10:00Z');
const memoire = () => { const m = new Map(); return { m, lire: async (k) => m.get(k) ?? null, ecrire: async (k, v) => { m.set(k, v); return v; } }; };

test('SUI2 : une alerte bloquante remet le compteur à 0, une mineure non', () => {
  const ok = jugerNuit({ sauvegarde: { quand: '2026-12-06T02:00:00Z' }, robotsEnPanne: [{ titre: 'Robot X en panne', date: '2026-12-06' }], maintenant: T });
  assert.deepEqual(ok.bloquantes, []);
  assert.equal(ok.mineures.length, 1, 'robot en échec une nuit = mineure');
  let c = compteurSuivant(null, ok, '2026-12-06');
  assert.equal(c.n, 1);
  c = compteurSuivant(c, { bloquantes: [], mineures: ['x'] }, '2026-12-07');
  assert.equal(c.n, 2);
  const ko = jugerNuit({ sauvegarde: { quand: '2026-12-04T02:00:00Z' }, robotsEnPanne: [{ titre: 'Robot Y en panne', date: '2026-12-05' }], maintenant: T });
  assert.equal(ko.bloquantes.length, 2, 'sauvegarde de plus de 26 h et robot en échec 2 nuits = bloquantes');
  c = compteurSuivant(c, ko, '2026-12-08');
  assert.equal(c.n, 0);
  assert.equal(c.derniere, '2026-12-08');
  assert.match(c.derniereCause, /sauvegarde/);
});

test('SUI2 : relancé la même nuit, la nuit n’est pas comptée deux fois ; historique de 60 nuits', () => {
  let c = compteurSuivant({ n: 5, date: '2026-12-05', nuits: [] }, { bloquantes: [], mineures: [] }, '2026-12-06');
  assert.equal(c.n, 6);
  c = compteurSuivant(c, { bloquantes: [], mineures: [] }, '2026-12-06');
  assert.equal(c.n, 6);
  c = compteurSuivant(c, { bloquantes: ['b'], mineures: [] }, '2026-12-06');
  assert.equal(c.n, 0);
  c = compteurSuivant(c, { bloquantes: [], mineures: [] }, '2026-12-06');
  assert.equal(c.n, 6, 'la nuit corrigée reprend le compte d’avant');
  assert.equal(c.derniere, null);
  for (let i = 0; i < 70; i++) c = compteurSuivant(c, { bloquantes: [], mineures: [] }, new Date(Date.parse('2027-01-01') + i * 864e5).toISOString().slice(0, 10));
  assert.equal(c.nuits.length, 60);
});

test('SUI2 : date limite à moins de 15 jours avec une Ligne d’arrivée sous 100 % = bloquante', () => {
  const r = jugerNuit({ sauvegarde: { quand: '2026-12-06T02:00:00Z' }, echeances: [{ quoi: 'Liasse 2033', jours: 10, etat: 'proche' }], arrivee: [{ nom: 'FCI', pct: 80 }], maintenant: T });
  assert.equal(r.bloquantes.length, 1);
  assert.match(r.bloquantes[0], /FCI/);
});

test('SUI2 : le robot écrit nuit:<date> et compteur-nuits', async () => {
  const b = memoire();
  b.m.set('sauvegarde', { quand: '2026-12-06T02:00:00Z' });
  const r = await bilanNuit({ ...b, robotsEnPanne: async () => [], sourcesControle: sourcesTemoin, echeancesDuJour: async () => [], boites: async () => [], archivesImpots: async () => [], maintenant: T });
  assert.equal(r.compteur.n, 1);
  assert.ok(b.m.get('nuit:2026-12-06'));
  assert.equal(b.m.get('compteur-nuits').n, 1);
});

test('SUI3 : chaque demande est classée H1 à H4, ou « défaut » avec sa cause', () => {
  assert.equal(classerDemande({ texte: 'Booking : ce virement est-il un loyer ?' }).classe, 'H1');
  assert.equal(classerDemande({ texte: 'Tape le code SMS reçu de la banque' }).classe, 'H2');
  assert.equal(classerDemande({ texte: 'Facture EDF introuvable dans OneDrive et les mails : tu l’as ?' }).classe, 'H3');
  assert.equal(classerDemande({ texte: 'Je signe la feuille 2031 ?' }).classe, 'H4');
  const d = classerDemande({ texte: 'Peux-tu recopier le montant de la taxe foncière ?' });
  assert.equal(d.classe, 'défaut');
  assert.match(d.cause, /recopier/);
  assert.equal(classerDemande({ texte: 'Renomme le fichier scan.pdf' }).classe, 'défaut');
});

test('SUI3 : une demande « défaut » est gardée 60 jours', async () => {
  const b = memoire();
  b.m.set('demandes-defaut', [{ classe: 'défaut', quand: '2026-09-01', cause: 'vieux' }]);
  assert.equal(await noterDefaut({ quand: '2026-12-06', cause: 'demande de recopier un chiffre' }, b), 1);
});

test('SUI4 : les 3 feux, verts seulement si chaque critère est tenu', async () => {
  const vert = feux({ arrivee: [{ nom: 'LMNP', pct: 100 }, { nom: 'Perso', pct: 100 }], compteur: { n: 30 }, demandes: [], maintenant: T });
  assert.deepEqual(vert.map((f) => f.vert), [true, true, true]);
  const rouge = feux({ arrivee: [{ nom: 'LMNP', pct: 100 }, { nom: 'FCI', pct: 90 }], vieuxManques: 2, compteur: { n: 12, derniere: '2026-11-24', derniereCause: 'sauvegarde' }, demandes: [{ classe: 'défaut', quand: '2026-12-01', cause: 'demande de renommer un fichier' }], maintenant: T });
  assert.deepEqual(rouge.map((f) => f.vert), [false, false, false]);
  assert.match(rouge[0].texte, /^pas au complet : FCI ; 2 papiers/);
  assert.match(rouge[1].texte, /12 \/ 30.*24\/11\/2026/);
  assert.match(rouge[2].texte, /1 demande/);
  const b = memoire();
  b.m.set('compteur-nuits', { n: 3, nuits: [{ date: '2026-12-05' }] });
  const e = await feuxEcran({ arrivee: [{ nom: 'LMNP', pct: 100 }], ...b, maintenant: T });
  assert.equal(e.feux.length, 3);
  assert.equal(b.m.get('arrivee').lignes[0].pct, 100, 'Ligne d’arrivée gardée pour le bilan de nuit');
});

// P9 (06/12, test écrit avant le code) : déclaration et avis de l'année cherchés dans OneDrive chaque nuit.
// Déclaration attendue après fin juin N+1, avis après fin septembre N+1 ; recherche en échec = « non vérifié », jamais « présent ».
test('P9 : la nuit signale la déclaration et l’avis introuvables après leur date normale', async () => {
  const { signauxArchivesNuit } = await import('../api/_declaration_archives.js');
  const D = '03 - Finances personnelles/31 - Impôts/Déclarations et avis IR 2021-2026';
  const decl = { nom: '2026-06-03 - Declaration revenus 2025.pdf', dossier: D }, avis = { nom: '2026 - Avis impot 2026 sur revenus 2025.pdf', dossier: D };
  const avis24 = { nom: '2025 - Avis impot 2025 sur revenus 2024.pdf', dossier: D }; // avis de l'année d'avant, déjà rangé
  assert.deepEqual(signauxArchivesNuit({ fichiers: [avis24], aujourdhui: '2026-06-30' }), [], 'fin juin : pas encore attendue');
  const juillet = signauxArchivesNuit({ fichiers: [avis24], aujourdhui: '2026-07-01' });
  assert.equal(juillet.length, 1);
  assert.match(juillet[0].message, /déclaration des revenus 2025 introuvable/);
  assert.equal(juillet[0].bloquant, false);
  assert.deepEqual(signauxArchivesNuit({ fichiers: [decl, avis24], aujourdhui: '2026-09-30' }), [], 'avis pas encore attendu fin septembre');
  const oct = signauxArchivesNuit({ fichiers: [decl, avis24], aujourdhui: '2026-10-01' });
  assert.equal(oct.length, 1);
  assert.match(oct[0].message, /avis d’impôt sur les revenus 2025 introuvable/);
  assert.deepEqual(signauxArchivesNuit({ fichiers: [decl, avis, avis24], aujourdhui: '2026-12-06' }), []);
  assert.deepEqual(signauxArchivesNuit({ fichiers: [decl, avis], aujourdhui: '2027-03-01' }), [], 'janvier à juin N+2 : revenus N+1 pas encore attendus');
  const panne = signauxArchivesNuit({ erreur: 'OneDrive 500', aujourdhui: '2026-12-06' });
  assert.equal(panne.length, 1);
  assert.match(panne[0].message, /non vérifié/);
  assert.doesNotMatch(panne[0].message, /présent|trouvé/);
  // avis des revenus 2025 encore absent après le 1er janvier : toujours signalé jusqu'à ce qu'il soit trouvé
  const mars = signauxArchivesNuit({ fichiers: [decl], aujourdhui: '2027-03-01' });
  assert.equal(mars.length, 1);
  assert.match(mars[0].message, /avis d’impôt sur les revenus 2025 introuvable/);
  const { attendusArchivesNuit } = await import('../api/_declaration_archives.js');
  assert.deepEqual(attendusArchivesNuit('2026-05-01').map((x) => [x.revenus, x.nature]), [[2024, 'avis']]);
  assert.deepEqual(attendusArchivesNuit('2026-05-01', [{ revenus: 2024, nature: 'avis' }]), [], 'avis 2024 déjà trouvé : plus rien à chercher');
  assert.deepEqual(signauxArchivesNuit({ erreur: 'OneDrive 500', aujourdhui: '2026-05-01', trouves: [{ revenus: 2024, nature: 'avis' }] }), [], 'rien d’attendu : pas d’alerte');
});

test('P9 : bilan de nuit, archives absentes ou OneDrive en échec = mineure (le compteur continue)', async () => {
  const b = memoire();
  b.m.set('sauvegarde', { quand: '2026-12-06T02:00:00Z' });
  const r = await bilanNuit({ ...b, robotsEnPanne: async () => [], sourcesControle: sourcesTemoin, echeancesDuJour: async () => [], boites: async () => [], archivesImpots: async () => [], maintenant: T });
  assert.ok(r.mineures.some((x) => /déclaration des revenus 2025 introuvable/.test(x)), r.mineures.join(' | '));
  assert.ok(r.mineures.some((x) => /avis d’impôt sur les revenus 2025 introuvable/.test(x)));
  assert.equal(r.compteur.n, 1);
  const p = await bilanNuit({ ...memoire(), lire: b.lire, ecrire: b.ecrire, robotsEnPanne: async () => [], sourcesControle: sourcesTemoin, echeancesDuJour: async () => [], boites: async () => [], archivesImpots: async () => { throw new Error('OneDrive a répondu 503'); }, maintenant: T });
  assert.ok(p.mineures.some((x) => /non vérifié.*503/.test(x)), p.mineures.join(' | '));
  assert.ok(!p.mineures.some((x) => /introuvable/.test(x)));
});

test('P9 : aucun appel OneDrive quand rien n’est attendu ; pièce trouvée gardée ; garde de temps = non vérifié', async () => {
  const b = memoire();
  b.m.set('sauvegarde', { quand: '2026-12-06T02:00:00Z' });
  const D = '03 - Finances personnelles/31 - Impôts/Revenus 2025';
  let appels = 0;
  const trouve = async () => { appels++; return [{ nom: 'Declaration revenus 2025.pdf', dossier: D }, { nom: 'Avis impot 2026 sur revenus 2025.pdf', dossier: D }, { nom: 'Avis impot 2025 sur revenus 2024.pdf', dossier: D }]; };
  await bilanNuit({ ...b, robotsEnPanne: async () => [], sourcesControle: sourcesTemoin, echeancesDuJour: async () => [], boites: async () => [], archivesImpots: trouve, maintenant: T });
  assert.equal(appels, 1);
  const r = await bilanNuit({ ...b, robotsEnPanne: async () => [], sourcesControle: sourcesTemoin, echeancesDuJour: async () => [], boites: async () => [], archivesImpots: trouve, maintenant: T + 3600e3 });
  assert.equal(appels, 1, 'tout est trouvé et gardé : plus d’appel OneDrive');
  assert.ok(!r.mineures.some((x) => /archives|introuvable/.test(x)));
  const lent = await bilanNuit({ ...memoire(), lire: b.lire, ecrire: async () => {}, robotsEnPanne: async () => [], sourcesControle: sourcesTemoin, echeancesDuJour: async () => [], boites: async () => [], archivesImpots: () => new Promise(() => {}), delaiArchivesMs: 30, maintenant: Date.parse('2027-12-06T05:10:00Z') });
  assert.ok(lent.mineures.some((x) => /non vérifié.*délai/.test(x)), lent.mineures.join(' | '));
});
