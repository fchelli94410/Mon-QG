// 06/12 (COL20, DC13) : la case générique FCI « Factures et justificatifs du mois » n'est jamais verte seule ;
// un débit qui revient 2 mois de suite sans case de collecte pose « nouveau papier à suivre ? ».
import test from 'node:test';
import assert from 'node:assert/strict';
import { etatDepuisFichiers, cheminsGroupe, debitsSociete, SOCIETES } from '../api/_gestion.js';
import { resumeGenerique, debitsRecurrents, appliquerCaseGenerique, idsGeneriques, poserRecurrents, marchand } from '../api/_case_generique.js';
import { demandesSeules } from '../api/_papiers_demandes.js';

const fci = SOCIETES.fci;
const frais = fci.groupes.find((g) => g.id === 'frais');
const AUJ = '2026-12-06';
const comptes = ['512001', '512200', '512300'];
// relevés de tous les comptes, de janvier à novembre 2026 (ancien solde au 31/12/2025)
const couverture = comptes.map((compte) => ({ compte, du: '2025-12-31', au: '2026-11-30' }));
const docs = fci.groupes.flatMap((g) => g.docs);
const lus = (fichiers) => new Map(cheminsGroupe(frais, 2026).map((c, i) => [c, { fichiers: i ? [] : fichiers }]));
const note = (etat, periode) => etat.groupes.find((g) => g.id === 'frais').docs.find((d) => d.id === 'note').cases.find((c) => c.periode === periode);
const ticket = [{ id: 'T1', nom: '2026-10-12 - Ticket restaurant - 18,50 EUR - FCI.pdf', dossier: 'FRAIS 2026' }];
const debit = (date, libelle, montant, statut, plus = {}) => ({ compte: '512001', date, libelle, montant, sens: 'debit', statut, ...plus });

test('critère COL20 : un mois avec un ticket et un débit « à justifier » reste rouge (avant : vert sur le seul ticket)', () => {
  const avant = etatDepuisFichiers(fci, lus(ticket), 2026, AUJ);
  assert.equal(note(avant, '2026-10').etat, 'ok', 'DC13 : le ticket seul suffisait');
  const g = resumeGenerique({ lignes: [debit('2026-10-12', 'Carte X1 12/10 Brasserie', 18.5, 'justifié'), debit('2026-10-20', 'Carte X1 20/10 Leroy Merlin', 61.2, 'à justifier')], couverture, comptes, docs, an: 2026 });
  const apres = appliquerCaseGenerique(avant, g, idsGeneriques(fci));
  const c = note(apres, '2026-10');
  assert.equal(c.etat, 'manque');
  assert.match(c.motif, /1 débit du mois à justifier : Carte X1 20\/10 Leroy Merlin 61,20 €/);
  assert.equal(c.fichiers.length, 1, 'le ticket reste affiché');
  // compteurs recomptés sur les cases jugées
  const gr = apres.groupes.find((x) => x.id === 'frais');
  assert.equal(gr.compte.manque, gr.docs.flatMap((d) => d.cases).filter((x) => x.etat === 'manque').length);
  assert.equal(apres.total.manque, apres.groupes.reduce((n, x) => n + x.compte.manque, 0));
  assert.equal(note(apres, '2026-09').etat, 'ok', 'mois couvert sans débit : vert');
});

test('verte seulement quand tous les débits du mois sont jugés ; mois non couvert ou débits non jugés = à vérifier', () => {
  const etat = etatDepuisFichiers(fci, lus(ticket), 2026, AUJ);
  const ids = idsGeneriques(fci);
  assert.deepEqual([...ids], ['frais|note']);
  const lignes = [debit('2026-09-03', 'Prlv Sfr', 30, 'justifié'), debit('2026-09-05', 'Ech Pret 1 Capital', 800, 'sans facture'), debit('2026-09-09', 'Carte Fnac', 42, 'décidé')];
  const g = resumeGenerique({ lignes, couverture, comptes, docs, an: 2026 });
  const e = appliquerCaseGenerique(etat, g, ids);
  assert.equal(note(e, '2026-09').etat, 'ok'); // sans aucun fichier : les débits sont tous jugés
  assert.match(note(e, '2026-09').motif, /3 débits du mois, tous jugés/);
  assert.equal(note(e, '2026-08').etat, 'ok');
  assert.match(note(e, '2026-08').motif, /aucun débit/);
  // le compte-titres sans relevé d'octobre : octobre pas couvert, jamais vert
  const trou = resumeGenerique({ lignes, couverture: [...couverture.filter((c) => c.compte !== '512300'), { compte: '512300', du: '2025-12-31', au: '2026-09-30' }], comptes, docs, an: 2026 });
  const c = note(appliquerCaseGenerique(etat, trou, ids), '2026-10');
  assert.equal(c.etat, 'a_verifier');
  assert.match(c.motif, /relevé du mois manquant \(compte 512300\)/);
  // débits non jugés du tout (relevés non lus) : à vérifier, jamais vert sur un fichier
  assert.equal(note(appliquerCaseGenerique(etat, null, ids), '2026-10').etat, 'a_verifier');
  // mois pas encore dû : reste à venir, sauf débit déjà à justifier
  assert.equal(note(appliquerCaseGenerique(etat, null, ids), '2026-12').etat, 'a_venir');
  const dec = resumeGenerique({ lignes: [debit('2026-12-02', 'Carte Zorglub', 9, 'à justifier')], couverture, comptes, docs, an: 2026 });
  assert.equal(note(appliquerCaseGenerique(etat, dec, ids), '2026-12').etat, 'manque');
  // les autres cases (Free, Navigo…) ne bougent pas
  const free = (x) => x.groupes.find((gr) => gr.id === 'frais').docs.find((d) => d.id === 'free');
  assert.deepEqual(free(appliquerCaseGenerique(etat, null, ids)), free(etat));
});

test('critère COL20 : un 2e débit Vercel (mois suivant) crée la question « nouveau papier à suivre ? »', async () => {
  const un = [debit('2026-10-02', 'CARTE X1234 02/10 VERCEL INC', 20, 'à justifier')];
  assert.deepEqual(debitsRecurrents(un, docs, 'FCI'), [], '1 seul mois : pas de question');
  const deux = [...un, debit('2026-11-02', 'Carte X1234 02/11 Vercel', 20, 'justifié', { justif: 'facture vercel.pdf' })];
  const r = debitsRecurrents(deux, docs, 'FCI');
  assert.equal(r.length, 1);
  assert.equal(r[0].cle, 'veille:banque:vercel'); // même clé que la veille de la banque : jamais posée deux fois
  assert.deepEqual(r[0].mois, ['2026-10', '2026-11']);
  assert.match(r[0].texte, /revient chaque mois sur un compte FCI : « vercel » \(10\/2026 et 11\/2026.*Nouveau papier à suivre \?/);
  // posée par le guichet ; déjà répondue (le guichet renvoie nouvelle: false) : pas reposée, la réponse est gardée
  const posees = [];
  const etats = [{ banque: { generique: { recurrents: r } } }, { banque: { generique: { recurrents: r } } }];
  const b = await poserRecurrents(etats, { poser: async (q) => { posees.push(q); return { nouvelle: true }; } });
  assert.equal(b.questions, 1);
  assert.equal(posees.length, 1, 'une seule fois même si 2 états la portent');
  assert.equal(posees[0].contexte.titre, 'Nouveau papier à suivre ?');
  assert.equal(posees[0].cle, 'veille:banque:vercel');
  const b2 = await poserRecurrents(etats, { poser: async () => ({ question: { statut: 'repondue' }, nouvelle: false }) });
  assert.equal(b2.questions, 0);
});

test('débit récurrent : pas de question s’il a sa case, s’il est sans facture ou décidé, ni sur 2 mois non consécutifs', () => {
  assert.equal(marchand('Prlv Sepa Vercel Inc. Ref 88'), 'vercel');
  const l = [
    debit('2026-10-05', 'Prlv Free Telecom', 30, 'justifié'), debit('2026-11-05', 'Prlv Free Telecom', 30, 'à justifier'), // case « Box internet Free »
    debit('2026-10-07', 'Cotis Offre Compte', 8, 'sans facture'), debit('2026-11-07', 'Cotis Offre Compte', 8, 'sans facture'),
    debit('2026-10-09', 'Carte Fnac', 42, 'décidé'), debit('2026-11-09', 'Carte Fnac', 42, 'décidé'),
    debit('2026-07-10', 'Carte Zorglub', 9, 'à justifier'), debit('2026-09-10', 'Carte Zorglub', 9, 'à justifier'),
    { ...debit('2026-10-11', 'Prlv Openai', 23, 'à justifier'), sens: 'credit' }, { ...debit('2026-11-11', 'Prlv Openai', 23, 'à justifier'), sens: 'credit' }
  ];
  assert.deepEqual(debitsRecurrents(l, docs, 'FCI'), []);
});

test('branchement : debitsSociete donne le résumé par mois et les récurrents ; demandesSeules pose la question', async () => {
  const fciR = { ...fci };
  const texte = (m, fin) => `Ancien solde créditeur au ${fin}.2026 100,00\n02.${m} 02.${m} Carte X1234 02/${m} Vercel 20,00 ¨\nTotal des opérations 20,00\nNouveau solde créditeur au ${m === '10' ? '31' : '30'}.${m}.2026 80,00`;
  const lire = async () => ({ 512001: [{ nom: '2026-10 cc.pdf', texte: texte('10', '30.09') }, { nom: '2026-11 cc.pdf', texte: texte('11', '31.10') }] });
  const { juge } = await debitsSociete('t', fciR, 2026, new Map(), {}, lire);
  assert.ok(juge.generique, 'résumé gardé dans etat.banque.generique');
  assert.equal(juge.generique.mois['2026-10'].aJustifier, 1);
  assert.equal(juge.generique.mois['2026-10'].couvert, false, 'comptes 512200 et 512300 sans relevé : jamais vert');
  assert.deepEqual(juge.generique.mois['2026-10'].nonCouverts, ['512200', '512300']);
  assert.deepEqual(juge.generique.recurrents.map((x) => x.cle), ['veille:banque:vercel']);
  const posees = [];
  const r = await demandesSeules([{ societe: 'fci', nom: 'FCI', an: 2026, groupes: [], banque: juge }], '2026-12-06', true, {
    etatLire: async () => null, etatEcrire: async () => {}, jeton: async () => null, poser: async (q) => { posees.push(q.cle); return { nouvelle: true }; }
  });
  assert.ok(posees.includes('veille:banque:vercel'));
  assert.ok(r.questions >= 1);
});
