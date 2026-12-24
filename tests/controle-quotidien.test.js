// V4 (06/12/2026, repris après relecture) : contrôle quotidien sans connexion aux sites (outil ↔ banque ↔ pièces rangées),
// un résumé par jour, jour sans rapport = alerte (vue par le passage suivant), témoin qui échoue si le contrôle ne tourne pas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { comparer, texteResume, lancerTemoin, verifierTemoin, rapportVeille, controleQuotidien, fusionnerPointages, TEMOIN } from '../api/_controle_quotidien.js';
import { bilanNuit } from '../api/_bilan_nuit.js';
import { lireEcheancier } from '../api/_rapprochement.js'; // V5 fin

const T = Date.parse('2026-12-06T05:10:00Z'), J = 86400000;
const memoire = () => { const m = new Map(); return { m, lire: async (k) => m.get(k) ?? null, ecrire: async (k, v) => { m.set(k, v); return v; } }; };
const copie = (x) => JSON.parse(JSON.stringify(x));
const sources = (s = TEMOIN) => async () => copie(s);
const nuitCalme = { robotsEnPanne: async () => [], echeancesDuJour: async () => [], boites: async () => [], archivesImpots: async () => [], alertesAgenda: async () => [] };
const L = (Date, montant, Fournisseur, extra = {}) => ({ Date, 'Montant TTC': montant, Fournisseur, Objet: 'o', Traitement: 'Charge', Bien: 'Arles', ...extra });
const D = (date, montant, libelle, extra = {}) => ({ compte: 'bunq Arles', date, montant, libelle, sens: 'debit', statut: 'à justifier', ...extra });
// relevés du compte d'Arles pointés du 02/01 au 30/08
const bornes = [D('2026-01-02', 1, 'FRAIS', { statut: 'sans facture', raison: 'frais bancaires' }), D('2026-08-30', 1, 'FRAIS', { statut: 'sans facture', raison: 'frais bancaires' })];
const graves = (r) => r.ecarts.filter((e) => e.gravite === 'grave');

test('V4 témoin : 1 vérifiée, 1 non vérifiable, 2 écarts graves (un centime, pièce absente du dossier)', () => {
  const r = comparer(copie(TEMOIN));
  assert.equal(r.verifiees, 1);
  assert.equal(r.nonVerifiables.length, 1);
  assert.match(r.nonVerifiables[0].raison, /pas encore pointée/);
  assert.equal(graves(r).length, 2);
  assert.ok(r.ecarts.some((e) => /40\.01 € dans l’outil, 40\.00 €.*même tiers/.test(e.raison)));
  assert.ok(r.ecarts.some((e) => /absente de son dossier/.test(e.raison)));
  assert.equal(lancerTemoin().ok, true);
});

test('V4 plombier contre virement perso : jamais vérifié par un débit d’un compte perso ni sans le tiers', () => {
  const perso = comparer({ outil: [L('2026-05-10', '30,00', 'Plombier Martin')], banque: [...bornes, { compte: 'Boursorama', date: '2026-05-12', montant: 30, libelle: 'VIR LIVRET', sens: 'debit', statut: 'sans facture', raison: 'virement entre comptes' }], pieces: [] });
  assert.equal(perso.verifiees, 0);
  assert.match(perso.ecarts[0].raison, /aucun débit libre de 30\.00 € du même tiers/);
  const memeCompte = comparer({ outil: [L('2026-05-10', '30,00', 'Plombier Martin')], banque: [...bornes, D('2026-05-12', 30, 'VIR LIVRET')], pieces: [] });
  assert.equal(memeCompte.verifiees, 0);
  assert.match(memeCompte.nonVerifiables[0].raison, /tiers non reconnu/);
  assert.equal(graves(memeCompte).length, 0);
});

test('V4 Netflix : une pièce « justifié » d’un autre fournisseur ne couvre pas la ligne', () => {
  const r = comparer({ outil: [L('2026-05-10', '30,00', 'Plombier Martin')], banque: [...bornes, D('2026-05-20', 30, 'PRLV NETFLIX', { statut: 'justifié', justif: 'Arles/2026/2026-05-19 Netflix 30,00 €.pdf' })], pieces: [{ nom: '2026-05-19 Netflix 30,00 €.pdf', dossier: 'LMNP/Arles/2026' }] });
  assert.equal(r.verifiees, 0);
  assert.equal(graves(r).length, 0);
});

test('V4 Assur ×6 : « décidé » ne couvre une ligne LMNP que si la décision dit LMNP et le même bien', () => {
  const outil = Array.from({ length: 6 }, (_, i) => L(`2026-0${i + 2}-05`, '25,00', 'Assur Habitat'));
  const debits = (raison) => [...bornes, ...Array.from({ length: 6 }, (_, i) => D(`2026-0${i + 2}-06`, 25, 'PRLV ASSUR HABITAT', { statut: 'décidé', raison }))];
  const perso = comparer({ outil, banque: debits('perso : abonnement salle de sport'), pieces: [] });
  assert.equal(perso.verifiees, 0);
  assert.equal(perso.ecarts.length, 6);
  assert.ok(perso.ecarts.every((e) => e.gravite === 'moyenne' && /aucun débit libre/.test(e.raison)));
  assert.equal(comparer({ outil, banque: debits('LMNP Courbevoie : assurance'), pieces: [] }).verifiees, 0, 'autre bien');
  assert.equal(comparer({ outil, banque: debits('LMNP Arles : assurance du logement'), pieces: [] }).verifiees, 6);
});

test('V4 A/B : appariement global, une ligne ne prend pas le débit d’une autre', () => {
  const r = comparer({
    outil: [L('2026-05-06', '50,00', 'Martin'), L('2026-05-04', '50,00', 'Martin', { Justificatif: '2026-05-04 Martin 50,00 €.pdf' })],
    banque: [...bornes, D('2026-05-05', 50, 'VIR MARTIN', { statut: 'justifié', justif: 'Arles/2026/2026-05-04 Martin 50,00 €.pdf' }), D('2026-05-20', 50, 'VIR MARTIN')],
    fichiers: [{ nom: '2026-05-04 Martin 50,00 €.pdf', dossier: 'LMNP/Arles/2026' }]
  });
  assert.equal(r.verifiees, 1, 'B garde son débit justifié par son propre fichier');
  assert.equal(r.ecarts.length, 1);
  assert.equal(r.ecarts[0].ou, 'Charges ligne 2');
  assert.match(r.ecarts[0].raison, /payé le 2026-05-20/);
});

test('V4 Amazon 119,50 : « montant différent » (grave) seulement avec le même tiers', () => {
  const sansTiers = comparer({ outil: [L('2026-05-10', '120,00', 'Amazon')], banque: [...bornes, D('2026-05-12', 119.5, 'COURSES')], pieces: [] });
  assert.equal(graves(sansTiers).length, 0);
  const memeTiers = comparer({ outil: [L('2026-05-10', '120,00', 'Amazon')], banque: [...bornes, D('2026-05-12', 119.5, 'AMZN MKTP FR')], pieces: [] });
  assert.equal(graves(memeTiers).length, 1);
  assert.match(graves(memeTiers)[0].raison, /120\.00 € dans l’outil, 119\.50 €/);
});

test('V4 Ikea 2×60,50 : paiement en plusieurs fois retrouvé par la somme des débits du même tiers', () => {
  const justif = 'Arles/2026/2026-05-09 Ikea 121,00 €.pdf';
  const r = comparer({
    outil: [L('2026-05-09', '121,00', 'Ikea')],
    banque: [...bornes, D('2026-05-10', 60.5, 'IKEA ARLES', { statut: 'justifié', justif }), D('2026-05-24', 60.5, 'IKEA ARLES', { statut: 'justifié', justif }), D('2026-05-14', 120.4, 'CARTE MAGASIN', { statut: 'justifié', justif: 'Arles/2026/z.pdf' })],
    fichiers: [{ nom: '2026-05-09 Ikea 121,00 €.pdf', dossier: 'LMNP/Arles/2026' }, { nom: 'z.pdf', dossier: 'LMNP/Arles/2026' }]
  });
  assert.equal(r.verifiees, 1);
  assert.equal(r.ecarts.length, 0);
});

test('V4 pièce pas encore lue ou rangée dans une autre année : non vérifiable, jamais grave', () => {
  const ligne = [L('2026-05-10', '9,00', 'Gifi')];
  const banque = [...bornes, D('2026-05-12', 9, 'CARTE GIFI', { statut: 'justifié', justif: 'Arles/2026/2026-05-10 Gifi 9,00 €.pdf' })];
  const pasLue = comparer({ outil: ligne, banque, pieces: [{ nom: 'autre.pdf', dossier: 'LMNP/Arles/2026' }] });
  assert.equal(graves(pasLue).length, 0);
  assert.match(pasLue.nonVerifiables[0].raison, /pas encore lue ou rangée ailleurs/);
  const ailleurs = comparer({ outil: ligne, banque, pieces: [], fichiers: [{ nom: '2026-05-10 Gifi 9,00 €.pdf', dossier: 'LMNP/Arles/2025' }], racine: 'LMNP' });
  assert.equal(graves(ailleurs).length, 0);
  assert.equal(ailleurs.nonVerifiables.length, 1);
  const absente = comparer({ outil: ligne, banque, pieces: [], fichiers: [{ nom: 'autre.pdf', dossier: 'LMNP/Arles/2026' }], racine: 'LMNP' });
  assert.equal(graves(absente).length, 1, 'dossier lu cette nuit, fichier introuvable : grave');
});

test('V4 sources vides ou absentes : « contrôle impossible », jamais 0 / 0 ; le témoin échoue', async () => {
  for (const s of [{ outil: [], banque: [], pieces: [] }, { outil: null, banque: null, pieces: [] }, { outil: copie(TEMOIN.outil), banque: null, pieces: [] }]) {
    const b = memoire();
    const { rapport, signaux } = await controleQuotidien({ ...b, sources: sources(s), maintenant: T });
    assert.ok(rapport.impossible, JSON.stringify(s));
    assert.match(rapport.texte, /^contrôle impossible/);
    assert.ok(signaux.some((x) => /contrôle impossible/.test(x.message)));
    const t = await verifierTemoin({ lire: b.lire, date: '2026-12-06' });
    assert.equal(t.ok, false); assert.match(t.raison, /sources n’ont rien rendu/);
  }
  const b = memoire(); b.m.set('sauvegarde', { quand: '2026-12-06T02:00:00Z' });
  const r = await bilanNuit({ ...b, ...nuitCalme, sourcesControle: sources({ outil: [], banque: [], pieces: [] }), maintenant: T });
  // lot 50a (23/12) : l'ancien registre n'est plus une source ; absent = dit en mineure, le compteur des nuits n'est plus touché
  assert.deepEqual(r.bloquantes, []);
  assert.ok(r.mineures.some((x) => /contrôle impossible.*registre/.test(x)), r.mineures.join(' | '));
});

test('V4 15/01 : l’année N-1 est contrôlée jusqu’à fin mai, une ligne de fin décembre payée en janvier est vérifiée', async () => {
  const justif = 'Arles/2026/2026-12-28 Ikea 80,00 €.pdf';
  const parAn = {
    2026: { outil: [L('2026-12-28', '80,00', 'Ikea')], banque: [D('2026-01-02', 1, 'FRAIS', { statut: 'sans facture', raison: 'frais' })], pieces: [{ nom: '2026-12-28 Ikea 80,00 €.pdf', dossier: 'LMNP/Arles/2026' }], fichiers: [{ nom: '2026-12-28 Ikea 80,00 €.pdf', dossier: 'LMNP/Arles/2026' }] },
    2027: { outil: null, banque: [D('2027-01-03', 80, 'IKEA ARLES', { statut: 'justifié', justif }), D('2027-01-31', 1, 'FRAIS', { statut: 'sans facture', raison: 'frais' })], pieces: [{ nom: '2026-12-28 Ikea 80,00 €.pdf', dossier: 'LMNP/Arles/2026' }], fichiers: [{ nom: '2026-12-28 Ikea 80,00 €.pdf', dossier: 'LMNP/Arles/2026' }] }
  };
  const lues = [];
  const b = memoire();
  const { rapport } = await controleQuotidien({ ...b, sources: async ({ an }) => { lues.push(an); return copie(parAn[an]); }, maintenant: Date.parse('2027-01-15T05:00:00Z') });
  assert.deepEqual(lues.sort(), [2026, 2027]);
  assert.deepEqual(rapport.annees, [2026, 2027]);
  assert.equal(rapport.verifiees, 1, rapport.texte);
  assert.ok(!rapport.impossible);
  assert.ok(rapport.manques.some((m) => /2027 : registre/.test(m)), 'registre 2027 pas encore créé : dit, sans rendre le contrôle impossible');
  const juin = await controleQuotidien({ ...memoire(), sources: async ({ an }) => copie(parAn[an] || parAn[2026]), maintenant: Date.parse('2027-06-02T05:00:00Z') });
  assert.deepEqual(juin.rapport.annees, [2027]);
});

test('V4 : un seul résumé par jour (remplacé si relancé), avec sa durée ; jamais « 100 % » s’il reste une ligne non vérifiable', async () => {
  const b = memoire();
  await controleQuotidien({ ...b, sources: sources(), maintenant: T });
  await controleQuotidien({ ...b, sources: sources(), maintenant: T + 3600e3 });
  assert.deepEqual([...b.m.keys()].filter((k) => /^controle-quotidien:\d/.test(k)), ['controle-quotidien:2026-12-06']);
  const r = b.m.get('controle-quotidien:2026-12-06');
  assert.equal(r.quand, new Date(T + 3600e3).toISOString());
  assert.equal(typeof r.dureeMs, 'number');
  assert.equal(r.verifiees, 1); assert.equal(r.nonVerifiables, 1);
  assert.doesNotMatch(r.texte, /100 %/);
  assert.match(texteResume({ verifiees: 3, nonVerifiables: [], ecarts: [] }), /100 % vérifié/);
});

test('V4 : un jour sans rapport est vu par le passage suivant ; une lecture en panne = nouvel essai, pas une alerte bloquante', async () => {
  assert.deepEqual(await rapportVeille({ lire: async () => null, date: '2026-12-06' }), [], 'premier passage');
  const b = memoire(); b.m.set('sauvegarde', { quand: '2026-12-06T02:00:00Z' });
  await controleQuotidien({ ...b, sources: sources(), maintenant: T - 2 * J }); // rapport le 04/12, rien le 05/12
  const r = await bilanNuit({ ...b, ...nuitCalme, sourcesControle: sources(), maintenant: T });
  assert.ok(r.bloquantes.some((x) => /aucun rapport le 05\/12\/2026 \(dernier le 04\/12\/2026, 1 jour sans rapport\)/.test(x)), r.bloquantes.join(' | '));
  assert.equal(r.compteur.n, 0);
  b.m.set('sauvegarde', { quand: '2026-12-07T02:00:00Z' });
  const lendemain = await bilanNuit({ ...b, ...nuitCalme, sourcesControle: sources(), maintenant: T + J });
  assert.deepEqual(lendemain.bloquantes, []);
  assert.equal(lendemain.compteur.n, 1);
  // qg_etat qui échoue deux fois puis répond : nouvel essai, pas d'alerte
  let n = 0; const instable = async (k) => { if (/^controle-quotidien/.test(k) && n++ < 2) throw new Error('réseau'); return b.m.get(k) ?? null; };
  assert.deepEqual(await rapportVeille({ lire: instable, date: '2026-12-08' }), []);
  // qg_etat toujours en panne : mineure, jamais bloquante
  const panne = async (k) => { if (/^controle-quotidien/.test(k)) throw new Error('réseau'); return b.m.get(k) ?? null; };
  const sig = await rapportVeille({ lire: panne, date: '2026-12-08' });
  assert.equal(sig.length, 1); assert.equal(sig[0].bloquant, false);
  const t = await verifierTemoin({ lire: panne, date: '2026-12-08' });
  assert.equal(t.ok, false); assert.equal(t.lecture, false);
  const lu = await bilanNuit({ ...memoire(), lire: async (k) => (/^controle-quotidien/.test(k) ? Promise.reject(new Error('réseau')) : (k === 'sauvegarde' ? { quand: '2026-12-06T02:00:00Z' } : null)), ecrire: async () => {}, ...nuitCalme, sourcesControle: sources(), maintenant: T });
  assert.ok(!lu.bloquantes.some((x) => /contrôle quotidien/.test(x)), lu.bloquantes.join(' | '));
  assert.ok(lu.mineures.some((x) => /illisible pour l’instant/.test(x)));
});

test('V4 : le témoin échoue si le contrôle ne tourne pas, plante ou est cassé', async () => {
  const b = memoire(); b.m.set('sauvegarde', { quand: '2026-12-06T02:00:00Z' });
  const rien = await bilanNuit({ ...b, ...nuitCalme, controle: async () => ({ signaux: [] }), maintenant: T });
  assert.ok(rien.bloquantes.some((x) => /n’a pas tourné/.test(x)), rien.bloquantes.join(' | '));
  assert.equal(rien.compteur.n, 0);
  const plante = await bilanNuit({ ...memoire(), lire: b.lire, ecrire: b.ecrire, ...nuitCalme, controle: async () => { throw new Error('panne'); }, maintenant: T });
  assert.ok(plante.bloquantes.some((x) => /n’a pas tourné : panne/.test(x)));
  assert.equal(lancerTemoin(() => ({ lignes: 0, verifiees: 0, nonVerifiables: [], ecarts: [] })).ok, false);
  const b2 = memoire(); b2.m.set('sauvegarde', { quand: '2026-12-06T02:00:00Z' });
  const casse = await bilanNuit({ ...b2, ...nuitCalme, controle: (o) => controleQuotidien({ ...o, comparerFn: () => ({ lignes: 1, verifiees: 1, nonVerifiables: [], ecarts: [] }), sources: sources() }), maintenant: T });
  assert.ok(casse.bloquantes.some((x) => /témoin attendu/.test(x)), casse.bloquantes.join(' | '));
  const b3 = memoire(); b3.m.set('sauvegarde', { quand: '2026-12-06T02:00:00Z' });
  const ok = await bilanNuit({ ...b3, ...nuitCalme, sourcesControle: sources(), maintenant: T });
  assert.ok(!ok.bloquantes.some((x) => /contrôle quotidien/.test(x)), ok.bloquantes.join(' | '));
  assert.ok(ok.mineures.some((x) => /contrôle quotidien : 2 écarts graves/.test(x)), 'les écarts restent des mineures');
  assert.ok((await verifierTemoin({ lire: b3.lire, date: '2026-12-06' })).ok);
});

test('V4 durée : délai réglable, sources trop lentes = contrôle impossible dit, le bilan reste court', async () => {
  const b = memoire();
  const { rapport } = await controleQuotidien({ ...b, sources: () => new Promise(() => {}), delaiMs: 20, maintenant: T });
  assert.match(rapport.impossible, /délai/);
  assert.ok(rapport.dureeMs < 1000);
  const b2 = memoire(); b2.m.set('sauvegarde', { quand: '2026-12-06T02:00:00Z' });
  const debut = Date.now();
  const r = await bilanNuit({ ...b2, ...nuitCalme, sourcesControle: () => new Promise(() => {}), delaiControleMs: 30, maintenant: T });
  assert.ok(Date.now() - debut < 5000);
  assert.deepEqual(r.bloquantes, []);
  assert.ok(r.mineures.some((x) => /contrôle impossible.*délai/.test(x)), r.mineures.join(' | ')); // lot 50a : mineure
});

// ---------- Seconde relecture (06/12) : règles V5 (api/_rapprochement.js) partagées avec le pointage ----------
const present = (nom, bien = 'Arles') => ({ nom, dossier: `LMNP/${bien}/2026` });

test('V4 relecture 1 : le tiers se lit dans le NOM de la pièce, jamais dans son dossier (« Plomberie Arles » ≠ Arles/…/Castorama)', () => {
  const r = comparer({ outil: [L('2026-05-10', '80,00', 'Plomberie Arles')], banque: [...bornes, D('2026-05-11', 80, 'CARTE CASTORAMA', { statut: 'justifié', justif: 'Arles/2026/2026-05-10 Castorama 80,00 €.pdf' })], pieces: [present('2026-05-10 Castorama 80,00 €.pdf')], racine: 'LMNP' });
  assert.equal(r.verifiees, 0);
  assert.equal(r.ecarts.length, 1);
});

test('V4 relecture 2 : une décision se lit dans sa forme « LMNP <bien> », bien comparé à bien', () => {
  const avec = (raison) => comparer({ outil: [L('2026-05-10', '40,00', 'Copro Dupont')], banque: [...bornes, D('2026-05-12', 40, 'PRLV DUPONT', { statut: 'décidé', raison })], pieces: [] });
  assert.equal(avec('perso, pas LMNP Arles').verifiees, 0, 'décision perso qui cite LMNP Arles');
  assert.equal(avec('lmnp Courbevoie').verifiees, 0, 'autre bien');
  assert.equal(avec('LMNP Arles').verifiees, 1);
  const sansBien = avec('LMNP');
  assert.equal(sansBien.verifiees, 0);
  assert.equal(sansBien.nonVerifiables.length, 1);
});

test('V4 relecture 3 : une somme de débits ne prend jamais des débits déjà justifiés par d’autres pièces (2×50 € EDF ≠ 100 €)', () => {
  const r = comparer({
    outil: [L('2026-04-01', '100,00', 'EDF')],
    banque: [...bornes, D('2026-03-20', 50, 'PRLV EDF', { statut: 'justifié', justif: 'Arles/2026/2026-03-18 EDF 50,00 €.pdf' }), D('2026-04-20', 50, 'PRLV EDF', { statut: 'justifié', justif: 'Arles/2026/2026-04-18 EDF 50,00 €.pdf' })],
    pieces: [present('2026-03-18 EDF 50,00 €.pdf'), present('2026-04-18 EDF 50,00 €.pdf')], racine: 'LMNP'
  });
  assert.equal(r.verifiees, 0);
  assert.match(r.ecarts[0].raison, /aucun débit libre/);
});

test('V4 relecture 4 : de janvier à mai, un débit ne paie qu’une ligne toutes années confondues, chaque écart est dit une fois', async () => {
  const commun = [D('2027-01-05', 60, 'PRLV EDF'), D('2027-01-06', 9, 'CARTE GIFI', { statut: 'justifié', justif: 'Arles/2026/2026-12-30 Gifi 9,00 €.pdf' }), D('2026-10-01', 1, 'FRAIS', { statut: 'sans facture' }), D('2027-03-31', 1, 'FRAIS', { statut: 'sans facture' })];
  const parAn = {
    2026: { outil: [L('2026-12-20', '60,00', 'EDF')], banque: commun, pieces: [], fichiers: [present('autre.pdf')], racine: 'LMNP' },
    2027: { outil: [L('2027-01-02', '60,00', 'EDF')], banque: commun, pieces: [], fichiers: [present('autre.pdf')], racine: 'LMNP' }
  };
  const { rapport } = await controleQuotidien({ ...memoire(), sources: async ({ an }) => copie(parAn[an]), maintenant: Date.parse('2027-01-15T05:00:00Z') });
  assert.equal(rapport.ecarts.filter((e) => /payé le 2027-01-05/.test(e.raison)).length, 1, 'le débit du 05/01 ne paie qu’une des deux lignes');
  assert.equal(rapport.ecarts.filter((e) => /aucun débit libre/.test(e.raison)).length, 1);
  assert.equal(rapport.ecarts.filter((e) => /absente de son dossier/.test(e.raison)).length, 1, 'pièce absente dite une seule fois');
});

test('V4 relecture 5 : fenêtres de V5 (facture du 02/03 payée le 01/04 : pas d’écart)', () => {
  const r = comparer({ outil: [L('2026-03-02', '200,00', 'Plomberie Martin')], banque: [...bornes, D('2026-04-01', 200, 'VIR MARTIN', { statut: 'justifié', justif: 'Arles/2026/2026-03-02 Martin 200,00 €.pdf' })], fichiers: [present('2026-03-02 Martin 200,00 €.pdf')], racine: 'LMNP' });
  assert.equal(r.verifiees, 1);
  assert.deepEqual(r.ecarts, []);
});

test('V4 relecture 6 : une ligne datée AAAA-MM est rapprochée sur le mois entier, jamais « illisible »', () => {
  const r = comparer({ outil: [L('2026-05', '45,00', 'Ikea')], banque: [...bornes, D('2026-05-28', 45, 'IKEA ARLES', { statut: 'justifié', justif: 'Arles/2026/2026-05 Ikea 45,00 €.pdf' })], fichiers: [present('2026-05 Ikea 45,00 €.pdf')], racine: 'LMNP' });
  assert.equal(r.verifiees, 1);
  assert.deepEqual(r.ecarts, []);
});

test('V4 relecture 7 : « absente » seulement si le bon dossier (chemin complet du bien) a été lu', () => {
  const banque = [...bornes, D('2026-05-12', 9, 'CARTE GIFI', { statut: 'justifié', justif: 'Arles/2026/2026-05-10 Gifi 9,00 €.pdf' })];
  const autre = comparer({ outil: [], banque, fichiers: [{ nom: 'x.pdf', dossier: 'Archives/LMNP/Arles/2026' }], racine: 'LMNP' });
  assert.equal(graves(autre).length, 0, 'dossier dont seule la fin du nom concorde');
  const bon = comparer({ outil: [], banque, fichiers: [{ nom: 'x.pdf', dossier: 'LMNP/Arles/2026' }], racine: 'LMNP' });
  assert.equal(graves(bon).length, 1);
});

// ---------- Troisième relecture (06/12) : mêmes données passées au pointage V5 (robots/pointage.mjs › pointer) puis au contrôle,
// noms de pièces au vrai format (api/_nom_range.js : « date - fournisseur - montant - entité »). Scénarios c05 à c19.
const { pointer } = await import('../robots/pointage.mjs');
const RACINE = '01 - Immobilier/11.LMNP', DOSSIER = '113-Arles/Factures 2026';
const Jv = (nom) => `${DOSSIER}/${nom}`;
const DB = (date, montant, libelle) => ({ compte: 'bunq Arles', date, montant, libelle, sens: 'debit' });
const bornesV = [DB('2026-01-02', 1.5, 'FRAIS TENUE DE COMPTE'), DB('2026-12-30', 1.5, 'FRAIS TENUE DE COMPTE')];
const listeDe = (justifs) => justifs.map((j) => ({ nom: j.split('/').pop(), dossier: `${RACINE}/${j.slice(0, j.lastIndexOf('/'))}` }));
/** @param {{ ops: any[], justifs?: string[], decisions?: any, outil: any[], fichiers?: any[], pieces?: any[] }} o */
const cas = ({ ops, justifs = [], decisions = {}, outil, fichiers, pieces = [], echeanciers = {} }) => {
  const banque = pointer([...bornesV, ...ops], justifs, decisions, { echeanciers });
  return { banque, r: comparer({ outil, banque, pieces, fichiers: fichiers || listeDe(justifs), racine: RACINE }) };
};
const sansEcart = (r) => assert.deepEqual(r.ecarts, [], JSON.stringify(r.ecarts));

test('V4 3e relecture 1 (c14) : « Arles » à la fin des vrais noms de pièces ne fait jamais concorder deux tiers', () => {
  const { r } = cas({ ops: [DB('2026-05-11', 80, 'CARTE 11/05 CASTORAMA ARLES')], decisions: { 'bunq Arles|2026-05-11|80,00': 'LMNP Arles' }, outil: [L('2026-05-10', '80,00', 'Plomberie Arles')] });
  assert.equal(r.verifiees, 0);
  assert.match(r.nonVerifiables[0].raison, /tiers non reconnu/);
  const { banque, r: r2 } = cas({ ops: [DB('2026-05-11', 80, 'CARTE 11/05 PLOMBERIE ARLES')], justifs: [Jv('2026-05-10 - Castorama - 80,00 € - Arles.pdf')], outil: [L('2026-05-10', '80,00', 'Plomberie Arles')] });
  assert.equal(banque.find((l) => l.montant === 80).statut, 'à justifier', 'côté pointage aussi : la facture Castorama ne justifie pas le débit PLOMBERIE ARLES');
  assert.equal(r2.verifiees, 0);
  const vrai = cas({ ops: [DB('2026-03-02', 12.5, 'CARTE 02/03 LEROY MERLIN ARLES')], justifs: [Jv('2026-03-02 - Leroy Merlin - 12,50 € - Arles.pdf')], outil: [L('2026-03-02', '12,50', 'Leroy Merlin')] });
  assert.equal(vrai.r.verifiees, 1, 'c01 : le vrai fournisseur reste reconnu');
});

test('V4 3e relecture 2 (c18) : dossier exact lu cette nuit = la liste décide seule ; une fiche Supabase restée ne vérifie rien', () => {
  const nom = '2026-03-02 - Leroy Merlin - 12,50 € - Arles.pdf';
  const { r } = cas({ ops: [DB('2026-03-02', 12.5, 'CARTE 02/03 LEROY MERLIN ARLES')], justifs: [Jv(nom)], outil: [L('2026-03-02', '12,50', 'Leroy Merlin')],
    fichiers: [{ nom: 'autre.pdf', dossier: `${RACINE}/${DOSSIER}` }], pieces: [{ nom, dossier: `${RACINE}/${DOSSIER}` }] });
  assert.equal(r.verifiees, 0);
  assert.equal(graves(r).length, 1);
  assert.match(graves(r)[0].raison, /absente de son dossier/);
});

test('V4 3e relecture 3 (c15) : « Plomberie Arles » 79 € contre CASTORAMA ARLES 80 € n’est pas « grave, même tiers »', () => {
  const { r } = cas({ ops: [DB('2026-05-11', 80, 'CARTE 11/05 CASTORAMA ARLES')], outil: [L('2026-05-10', '79,00', 'Plomberie Arles')] });
  assert.equal(graves(r).length, 0, JSON.stringify(r.ecarts));
});

test('V4 3e relecture 4 (c05, c07, c08) : la fenêtre vient du type de la pièce (travaux 100 j, groupes 100 j, PAYEE)', () => {
  const c05 = cas({ ops: [DB('2026-03-30', 1500, 'VIR SEPA MARTIN RENOV')], justifs: [Jv('2026-01-10 - Acompte travaux Martin Renov - 1 500,00 € - Arles.pdf')], outil: [L('2026-01-10', '1500,00', 'Martin Renov', { Objet: 'salle de bain', Traitement: 'À amortir' })] });
  assert.equal(c05.r.verifiees, 1); sansEcart(c05.r);
  const c07 = cas({ ops: [DB('2026-02-01', 2000, 'VIR SEPA MARTIN RENOV'), DB('2026-03-20', 3000, 'VIR SEPA MARTIN RENOV')], justifs: [Jv('2026-03-25 - Travaux Martin Renov - 5 000,00 € - Arles.pdf')], outil: [L('2026-03-25', '5000,00', 'Martin Renov', { Objet: 'travaux', Traitement: 'À amortir' })] });
  sansEcart(c07.r); assert.equal(c07.r.nonVerifiables.length, 1, "deux débits pour une facture (somme exacte au pointage, pointage_plusieurs) : pièce commune à plusieurs débits, au plus non vérifiable (4e relecture, V5 fin)");
  const c08 = cas({ ops: [DB('2026-10-27', 300, 'VIR SEPA MARTIN RENOV')], justifs: [Jv('2026-08-01 - Martin Renov - 300,00 € - PAYEE 27-10-2026 - Arles.pdf')], outil: [L('2026-08-01', '300,00', 'Martin Renov')] });
  assert.equal(c08.r.verifiees, 1); sansEcart(c08.r);
});

test('V4 3e relecture 5 (c11, c12, c13) : pièce commune, somme de pièces, pièce nommée par sa nature = au plus non vérifiable', () => {
  const c11 = cas({ ops: [DB('2026-02-10', 100, 'VIR SEPA POUR: BERTIN BELLECOMBE'), DB('2026-03-01', 70, 'VIR SEPA POUR: BERTIN BELLECOMBE')], justifs: [Jv('2026-02-01 - Attestation Bertin Bellecombe - 170,00 € - Arles.pdf')], outil: [L('2026-02-10', '100,00', 'Bellecombe'), L('2026-03-01', '70,00', 'Bellecombe')] });
  sansEcart(c11.r); assert.equal(c11.r.nonVerifiables.length, 2);
  const c12 = cas({ ops: [DB('2026-06-03', 59.98, 'CARTE AMAZON PAYMENTS')], justifs: [Jv('2026-06-02 - Amazon - 29,99 € - Arles.pdf'), Jv('2026-06-02 - Amazon - Rideau - 29,99 € - Arles.pdf')], outil: [L('2026-06-02', '59,98', 'Amazon')] });
  sansEcart(c12.r); assert.equal(c12.r.verifiees, 0);
  const c13 = cas({ ops: [DB('2026-03-20', 60, 'PRLV SEPA EDF CLIENTS PARTICULIERS')], justifs: [Jv('2026-03-15 - Electricité - 60,00 € - Arles.pdf')], outil: [L('2026-03-15', '60,00', 'EDF')] });
  sansEcart(c13.r); assert.equal(c13.r.verifiees, 0); assert.equal(c13.r.nonVerifiables.length, 1);
});

test('V4 3e relecture 6 (c16) : deux achats identiques le même jour restent deux débits ; un débit lu dans N-1 et N compte une fois', async () => {
  const gifi = (n) => ({ compte: 'bunq Arles', date: '2026-05-11', montant: 9, libelle: 'CARTE 11/05 GIFI ARLES', sens: 'debit', n });
  assert.equal(fusionnerPointages([[gifi(1), gifi(2)], [gifi(1)]]).length, 2);
  assert.equal(fusionnerPointages([[gifi(1)], [gifi(1)]]).length, 1);
  const noms = ['2026-05-11 - Gifi - 9,00 € - Arles.pdf', '2026-05-11 - Gifi - lampe - 9,00 € - Arles.pdf'];
  const banque = pointer([...bornesV, DB('2026-05-11', 9, 'CARTE 11/05 GIFI ARLES'), DB('2026-05-11', 9, 'CARTE 11/05 GIFI ARLES')], noms.map(Jv), {});
  const src = { outil: [L('2026-05-11', '9,00', 'Gifi'), L('2026-05-11', '9,00', 'Gifi', { Objet: 'lampe' })], banque, pieces: [], fichiers: listeDe(noms.map(Jv)), racine: RACINE };
  const { rapport } = await controleQuotidien({ ...memoire(), sources: async ({ an }) => (an === 2026 ? copie(src) : { outil: null, banque: copie(banque), pieces: [] }), maintenant: Date.parse('2027-02-01T05:00:00Z') });
  assert.equal(rapport.verifiees, 2, rapport.texte);
  assert.deepEqual(rapport.ecarts, []);
});

test('V4 3e relecture 7 (c19) : « sans facture » d’une règle automatique et ligne datée de l’année seule : jamais « écart moyen »', () => {
  const c19 = cas({ ops: [DB('2026-05-05', 25.4, 'PRLV SEPA CAAE PRET IMMO')], outil: [L('2026-05-05', '25,40', 'CAAE', { Objet: 'assurance emprunteur' })] });
  assert.equal(c19.banque.find((l) => l.montant === 25.4).statut, 'sans facture');
  assert.equal(c19.r.verifiees, 1, 'le relevé suffit et le fournisseur concorde');
  const autreNom = cas({ ops: [DB('2026-05-05', 25.4, 'PRLV SEPA CAAE PRET IMMO')], outil: [L('2026-05-05', '25,40', 'Cardif')] });
  sansEcart(autreNom.r); assert.equal(autreNom.r.nonVerifiables.length, 1);
  const annee = comparer({ outil: [L('2026', '120,00', 'Assureur')], banque: bornes, pieces: [] });
  sansEcart(annee); assert.match(annee.nonVerifiables[0].raison, /année seulement/);
});

test('V4 3e relecture 8 (c17) : la date de la pièce est comparée à celle de la ligne (Gifi du 10/04 ≠ ligne Gifi du 02/03)', () => {
  const { banque, r } = cas({ ops: [DB('2026-04-10', 9, 'CARTE 10/04 GIFI ARLES')], justifs: [Jv('2026-04-10 - Gifi - 9,00 € - Arles.pdf')], outil: [L('2026-03-02', '9,00', 'Gifi')] });
  assert.equal(banque.find((l) => l.montant === 9).statut, 'justifié');
  assert.equal(r.verifiees, 0);
  assert.equal(r.ecarts.length, 1);
  assert.match(r.ecarts[0].raison, /aucun débit libre/);
});

// ---------- Quatrième relecture (07/12) ----------
test('V4 4e relecture 1 : un mot de catégorie (prêt, loyer, parking, garage…) ne fait jamais concorder deux tiers', async () => {
  const { tiersConcorde } = await import('../api/_rapprochement.js');
  assert.equal(tiersConcorde('Assureur du prêt', 'ECHEANCE PRET 0012345'), false);
  assert.equal(tiersConcorde('Prêt Arles', 'PRET IMMOBILIER 99'), false);
  assert.equal(tiersConcorde('Loyer parking', 'PRLV LOYER GARAGE DUPONT'), false);
  assert.equal(tiersConcorde('Garage Dupont', 'PRLV LOYER GARAGE DUPONT'), true, 'le vrai nom reste reconnu');
  const pret = cas({ ops: [DB('2026-05-05', 410, 'ECHEANCE PRET 0012345')], outil: [L('2026-05-05', '410,00', 'Assureur du prêt')] });
  assert.equal(pret.banque.find((l) => l.montant === 410).statut, 'sans facture');
  assert.equal(pret.r.verifiees, 0); sansEcart(pret.r);
  const pret2 = cas({ ops: [DB('2026-05-05', 99, 'PRET IMMOBILIER 99')], outil: [L('2026-05-05', '99,00', 'Prêt Arles')] });
  assert.equal(pret2.r.verifiees, 0);
  const loyer = cas({ ops: [DB('2026-05-05', 80, 'PRLV LOYER GARAGE DUPONT')], decisions: { 'bunq Arles|2026-05-05|80,00': 'LMNP Arles' }, outil: [L('2026-05-05', '80,00', 'Loyer parking')] });
  assert.equal(loyer.r.verifiees, 0);
});

test('V4 4e relecture 2 : rapprochement « approx » du pointage et pièce sans date = au plus non vérifiable', () => {
  const nom = '2026-03-02 - Leroy Merlin - 12,50 € - Arles.pdf';
  const approx = comparer({ outil: [L('2026-03-02', '12,50', 'Leroy Merlin')], banque: [...bornes, D('2026-03-02', 12.5, 'CARTE LEROY MERLIN', { statut: 'justifié', justif: Jv(nom), approx: true })], pieces: [], fichiers: listeDe([Jv(nom)]), racine: RACINE });
  assert.equal(approx.verifiees, 0); assert.equal(approx.nonVerifiables.length, 1); sansEcart(approx);
  const sansDate = 'Leroy Merlin - 12,50 € - Arles.pdf';
  const r = comparer({ outil: [L('2026-03-02', '12,50', 'Leroy Merlin')], banque: [...bornes, D('2026-03-02', 12.5, 'CARTE LEROY MERLIN', { statut: 'justifié', justif: Jv(sansDate) })], pieces: [], fichiers: listeDe([Jv(sansDate)]), racine: RACINE });
  assert.equal(r.verifiees, 0); assert.equal(r.nonVerifiables.length, 1); sansEcart(r);
});

test('V4 4e relecture 3 : un échéancier EDF qui couvre plusieurs prélèvements prend la fenêtre de V5, pas 35 jours', () => {
  const ech = Jv('2026-03-10 - EDF - Echéancier - Arles.pdf');
  const ops = ['03', '04', '05'].map((m) => DB(`2026-${m}-15`, 60, 'PRLV SEPA EDF CLIENTS PARTICULIERS'));
  const outil = ['03', '04', '05'].map((m) => L(`2026-${m}-15`, '60,00', 'EDF', { Objet: 'électricité (échéancier)', Justificatif: '2026-03-10 - EDF - Echéancier - Arles.pdf' }));
  // V5 fin (07/12) : échéancier non lu = question au pointage (papier en candidat), au plus non vérifiable, jamais un écart
  const { banque, r } = cas({ ops, justifs: [ech], outil });
  assert.ok(banque.filter((l) => l.montant === 60).every((l) => l.statut === 'à justifier' && l.candidat === ech), JSON.stringify(banque));
  sansEcart(r);
  assert.equal(r.nonVerifiables.length, 3, 'échéancier non lu : question, jamais vérifié ni un écart');
  // relecture du 07/12 : papier candidat absent de son dossier (dossier lu cette nuit, sans lui) : écart grave, pas « non vérifiable »
  const absent = cas({ ops, justifs: [ech], outil, fichiers: listeDe([Jv('2026-01-02 - Autre papier - Arles.pdf')]) });
  assert.ok(absent.r.ecarts.length >= 1 && absent.r.ecarts.every((e) => e.gravite === 'grave' && /Echéancier/.test(e.raison)), JSON.stringify(absent.r.ecarts));
  // échéancier lu : chaque prélèvement justifié par SON échéance au centime ; pièce commune aux 3 lignes : toujours non vérifiable
  const lu = cas({ ops, justifs: [ech], outil, echeanciers: { [ech]: lireEcheancier('15/03/2026 60,00 €\n15/04/2026 60,00 €\n15/05/2026 60,00 €') } });
  assert.ok(lu.banque.filter((l) => l.montant === 60).every((l) => l.statut === 'justifié' && l.echeance), JSON.stringify(lu.banque));
  sansEcart(lu.r);
  assert.equal(lu.r.nonVerifiables.length, 3, 'échéancier commun : pièce commune à plusieurs lignes, au plus non vérifiable');
});

test('V4 4e relecture 4 : « Syndic Le Havre » et « Mairie d’Arles » ne sont jamais un tiers (approx ou non vérifiable)', async () => {
  const { tiersConcorde } = await import('../api/_rapprochement.js');
  assert.equal(tiersConcorde('Syndic Le Havre', 'VIR SYNDIC COPRO LE HAVRE'), false);
  assert.equal(tiersConcorde('Mairie d’Arles', 'VIR MAIRIE ARLES'), false);
  const havre = pointer([{ compte: 'LCL Le Havre', date: '2026-02-03', montant: 300, libelle: 'VIR SYNDIC COPRO LE HAVRE', sens: 'debit' }], ['LMNP/LMNP26/Le Havre/2026-02-01 - Syndic Le Havre - Appel de fonds - 300,00 EUR - Le Havre.pdf'], {})[0];
  assert.notEqual(havre.statut, 'justifié', JSON.stringify(havre)); // V5 fin : plus d'« approx » : jamais justifié
  const { banque, r } = cas({ ops: [DB('2026-03-02', 120, 'VIR MAIRIE ARLES')], justifs: [Jv('2026-03-01 - Mairie d Arles - Taxe séjour - 120,00 € - Arles.pdf')], outil: [L('2026-03-01', '120,00', 'Mairie d’Arles')] });
  const d = banque.find((l) => l.montant === 120);
  assert.notEqual(d.statut, 'justifié', JSON.stringify(d));
  assert.equal(r.verifiees, 0); assert.equal(graves(r).length, 0);
});

test('V4 4e relecture 5 : un dossier lu cette nuit mais vide décide seul ; la fiche Supabase restée ne compte pas', () => {
  const nom = '2026-03-02 - Leroy Merlin - 12,50 € - Arles.pdf';
  const banque = pointer([...bornesV, DB('2026-03-02', 12.5, 'CARTE 02/03 LEROY MERLIN ARLES')], [Jv(nom)], {});
  const r = comparer({ outil: [L('2026-03-02', '12,50', 'Leroy Merlin')], banque, pieces: [{ nom, dossier: `${RACINE}/${DOSSIER}` }], fichiers: [], dossiersLus: [RACINE, `${RACINE}/113-Arles`, `${RACINE}/${DOSSIER}`], racine: RACINE });
  assert.equal(r.verifiees, 0);
  assert.equal(graves(r).length, 1); assert.match(graves(r)[0].raison, /absente de son dossier/);
  const pasLu = comparer({ outil: [L('2026-03-02', '12,50', 'Leroy Merlin')], banque, pieces: [{ nom, dossier: `${RACINE}/${DOSSIER}` }], fichiers: null, racine: RACINE });
  assert.equal(pasLu.verifiees, 0, 'OneDrive pas lu cette nuit : la fiche Supabase seule ne vérifie rien (5e relecture)'); assert.equal(pasLu.nonVerifiables.length, 1); sansEcart(pasLu);
});

test('V4 4e relecture 6 : un débit présent dans N-1 et N garde la version du pointage N', () => {
  const v = (statut) => ({ compte: 'bunq Arles', date: '2027-01-05', montant: 9, libelle: 'CARTE GIFI', sens: 'debit', statut });
  const f = fusionnerPointages([[v('à justifier')], [v('justifié')]]);
  assert.equal(f.length, 1); assert.equal(f[0].statut, 'justifié');
});

// ---------- Cinquième relecture (07/12) ----------
test('V4 5e relecture 1 : OneDrive pas lu (panne, plus de 12 s, racine absente) = fiche Supabase seule non vérifiable, dit dans le résumé', async () => {
  const nom = '2026-03-02 - Leroy Merlin - 12,50 € - Arles.pdf';
  const banque = pointer([...bornesV, DB('2026-03-02', 12.5, 'CARTE 02/03 LEROY MERLIN ARLES')], [Jv(nom)], {});
  const src = { outil: [L('2026-03-02', '12,50', 'Leroy Merlin')], banque, pieces: [{ nom, dossier: `${RACINE}/${DOSSIER}` }], fichiers: null, racine: RACINE };
  const { rapport, signaux } = await controleQuotidien({ ...memoire(), sources: async () => copie(src), maintenant: Date.parse('2026-07-01T05:00:00Z') });
  assert.equal(rapport.verifiees, 0);
  assert.equal(rapport.nonVerifiables, 1);
  assert.ok(rapport.manques.some((m) => /OneDrive non lu cette nuit/.test(m)));
  assert.match(rapport.texte, /OneDrive non lu cette nuit/);
  assert.ok(signaux.some((s) => /OneDrive non lu/.test(s.message)));
  assert.doesNotMatch(texteResume({ verifiees: 3, nonVerifiables: [], ecarts: [], sansLecture: true }), /100 %/);
});

test('V4 5e relecture 2 : chemins comparés en NFC et minuscules ; un dossier non listé n’est jamais « lu »', () => {
  const nom = '2026-03-02 - Leroy Merlin - 12,50 € - Arles.pdf';
  const banque = pointer([...bornesV, DB('2026-03-02', 12.5, 'CARTE 02/03 LEROY MERLIN ARLES')], [Jv(nom)], {});
  const nfd = (s) => s.normalize('NFD').toUpperCase();
  const r = comparer({ outil: [L('2026-03-02', '12,50', 'Leroy Merlin')], banque, pieces: [], fichiers: [{ nom: nfd(nom), dossier: nfd(`${RACINE}/${DOSSIER}`) }], racine: RACINE });
  assert.equal(r.verifiees, 1, JSON.stringify(r));
  const archive = comparer({ outil: [L('2026-03-02', '12,50', 'Leroy Merlin')], banque, pieces: [{ nom, dossier: `${RACINE}/${DOSSIER}` }], fichiers: [{ nom: 'x.pdf', dossier: RACINE }], dossiersLus: [RACINE], racine: RACINE });
  assert.equal(graves(archive).length, 0, 'dossier pas listé : jamais « absente »');
  assert.equal(archive.verifiees, 0);
});

test('V4 5e relecture 3 : fournisseur fait seulement de mots de catégorie = « tiers non reconnu », pas un écart', () => {
  const r = comparer({ outil: [L('2026-05-05', '80,00', 'Loyer parking')], banque: [...bornes, D('2026-05-05', 75, 'PRLV LOYER GARAGE DUPONT')], pieces: [] });
  sansEcart(r);
  assert.match(r.nonVerifiables[0].raison, /tiers non reconnu/);
});

test('V4 5e relecture 4 : « décidé » sans pièce à 35 jours au plus ; fenêtre « couvrant » seulement avec une vraie pièce d’échéancier', () => {
  const dec = (date) => D(date, 60, 'PRLV SEPA EDF CLIENTS PARTICULIERS', { statut: 'décidé', destination: 'LMNP Arles' });
  const loin = comparer({ outil: [L('2026-03-01', '60,00', 'EDF', { Objet: 'échéancier' })], banque: [...bornes, dec('2026-05-20')], pieces: [] });
  assert.equal(loin.verifiees, 0);
  const proche = comparer({ outil: [L('2026-03-01', '60,00', 'EDF')], banque: [...bornes, dec('2026-03-20')], pieces: [] });
  assert.equal(proche.verifiees, 1, JSON.stringify(proche));
});
