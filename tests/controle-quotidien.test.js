// V4 (06/12/2026, repris après relecture) : contrôle quotidien sans connexion aux sites (outil ↔ banque ↔ pièces rangées),
// un résumé par jour, jour sans rapport = alerte (vue par le passage suivant), témoin qui échoue si le contrôle ne tourne pas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { comparer, texteResume, lancerTemoin, verifierTemoin, rapportVeille, controleQuotidien, TEMOIN } from '../api/_controle_quotidien.js';
import { bilanNuit } from '../api/_bilan_nuit.js';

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
  assert.ok(r.ecarts.some((e) => /absente du dossier/.test(e.raison)));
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
    pieces: [{ nom: '2026-05-04 Martin 50,00 €.pdf', dossier: 'LMNP/Arles/2026' }]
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
    pieces: [{ nom: '2026-05-09 Ikea 121,00 €.pdf', dossier: 'LMNP/Arles/2026' }, { nom: 'z.pdf', dossier: 'LMNP/Arles/2026' }]
  });
  assert.equal(r.verifiees, 1);
  assert.equal(r.ecarts.length, 0);
});

test('V4 pièce pas encore lue ou rangée dans une autre année : non vérifiable, jamais grave', () => {
  const ligne = [L('2026-05-10', '9,00', 'Gifi')];
  const banque = [...bornes, D('2026-05-12', 9, 'CARTE GIFI', { statut: 'justifié', justif: 'Arles/2026/2026-05-10 Gifi 9,00 €.pdf' })];
  const pasLue = comparer({ outil: ligne, banque, pieces: [{ nom: 'autre.pdf', dossier: 'LMNP/Arles/2026' }] });
  assert.equal(graves(pasLue).length, 0);
  assert.match(pasLue.nonVerifiables[0].raison, /pas encore lue, rangée ailleurs/);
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
  assert.ok(r.bloquantes.some((x) => /sources n’ont rien rendu/.test(x)), r.bloquantes.join(' | '));
});

test('V4 15/01 : l’année N-1 est contrôlée jusqu’à fin mai, une ligne de fin décembre payée en janvier est vérifiée', async () => {
  const justif = 'Arles/2026/2026-12-28 Ikea 80,00 €.pdf';
  const parAn = {
    2026: { outil: [L('2026-12-28', '80,00', 'Ikea')], banque: [D('2026-01-02', 1, 'FRAIS', { statut: 'sans facture', raison: 'frais' })], pieces: [{ nom: '2026-12-28 Ikea 80,00 €.pdf', dossier: 'LMNP/Arles/2026' }] },
    2027: { outil: null, banque: [D('2027-01-03', 80, 'IKEA ARLES', { statut: 'justifié', justif }), D('2027-01-31', 1, 'FRAIS', { statut: 'sans facture', raison: 'frais' })], pieces: [{ nom: '2026-12-28 Ikea 80,00 €.pdf', dossier: 'LMNP/Arles/2026' }] }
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
  assert.ok(r.bloquantes.some((x) => /sources n’ont rien rendu.*délai/.test(x)));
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
  assert.equal(rapport.ecarts.filter((e) => /absente du dossier/.test(e.raison)).length, 1, 'pièce absente dite une seule fois');
});

test('V4 relecture 5 : fenêtres de V5 (facture du 02/03 payée le 01/04 : pas d’écart)', () => {
  const r = comparer({ outil: [L('2026-03-02', '200,00', 'Plomberie Martin')], banque: [...bornes, D('2026-04-01', 200, 'VIR MARTIN', { statut: 'justifié', justif: 'Arles/2026/2026-03-02 Martin 200,00 €.pdf' })], pieces: [present('2026-03-02 Martin 200,00 €.pdf')], racine: 'LMNP' });
  assert.equal(r.verifiees, 1);
  assert.deepEqual(r.ecarts, []);
});

test('V4 relecture 6 : une ligne datée AAAA-MM est rapprochée sur le mois entier, jamais « illisible »', () => {
  const r = comparer({ outil: [L('2026-05', '45,00', 'Ikea')], banque: [...bornes, D('2026-05-28', 45, 'IKEA ARLES', { statut: 'justifié', justif: 'Arles/2026/2026-05 Ikea 45,00 €.pdf' })], pieces: [present('2026-05 Ikea 45,00 €.pdf')], racine: 'LMNP' });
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
