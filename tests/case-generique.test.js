// 06/12 (COL20, DC13) : la case générique FCI « Factures et justificatifs du mois » n'est jamais verte seule ;
// un débit qui revient 2 mois de suite sans case de collecte pose « nouveau papier à suivre ? ».
import test from 'node:test';
import assert from 'node:assert/strict';
import { etatDepuisFichiers, cheminsGroupe, debitsSociete, SOCIETES } from '../api/_gestion.js';
import { resumeGenerique, debitsRecurrents, appliquerCaseGenerique, idsGeneriques, poserRecurrents, marchand } from '../api/_case_generique.js';
import { demandesSeules, fournisseurDuLibelle } from '../api/_papiers_demandes.js';
import { autocontroleGestion } from '../api/_autocontrole.js';
import { jugerDebitsSociete } from '../api/_banque_societe.js';
import { lireReleveCA } from '../api/_releves.js';
import { FCI } from '../api/_config.js';
import fs from 'node:fs';
import { donnee, nomsDonnees, testDonnees } from './donnees-lues.js';
const testD = testDonnees('releves-fci-2026/');

const fci = SOCIETES.fci;
const frais = fci.groupes.find((g) => g.id === 'frais');
const AUJ = '2026-12-06';
const rcfg = FCI.releves;
const MAINT = Date.parse('2026-12-06T12:00:00Z');
// relevés de tous les comptes, de janvier à novembre 2026 (ancien solde au 31/12/2025)
const couverture = ['512001', '512200', '512300'].map((compte) => ({ compte, du: '2025-12-31', au: '2026-11-30' }));
const resume = (lignes, o = {}) => resumeGenerique({ lignes, couverture, rcfg, docs, an: 2026, maintenant: MAINT, ...o });
const anomaliesNote = (e) => autocontroleGestion(e).anomalies.filter((a) => a.document === 'Factures et justificatifs du mois');
const docs = fci.groupes.flatMap((g) => g.docs);
const lus = (fichiers) => new Map(cheminsGroupe(frais, 2026).map((c, i) => [c, { fichiers: i ? [] : fichiers }]));
const note = (etat, periode) => etat.groupes.find((g) => g.id === 'frais').docs.find((d) => d.id === 'note').cases.find((c) => c.periode === periode);
const ticket = [{ id: 'T1', nom: '2026-10-12 - Ticket restaurant - 18,50 EUR - FCI.pdf', dossier: 'FRAIS 2026' }];
const debit = (date, libelle, montant, statut, plus = {}) => ({ compte: '512001', date, libelle, montant, sens: 'debit', statut, ...plus });

test('critère COL20 : un mois avec un ticket et un débit « à justifier » reste rouge (avant : vert sur le seul ticket)', () => {
  const avant = etatDepuisFichiers(fci, lus(ticket), 2026, AUJ);
  assert.equal(note(avant, '2026-10').etat, 'ok', 'DC13 : le ticket seul suffisait');
  const g = resume([debit('2026-10-12', 'Carte X1 12/10 Brasserie', 18.5, 'justifié', { justif: 'ticket brasserie.pdf' }), debit('2026-10-20', 'Carte X1 20/10 Leroy Merlin', 61.2, 'à justifier')]);
  const apres = appliquerCaseGenerique(avant, g, idsGeneriques(fci));
  const c = note(apres, '2026-10');
  assert.equal(c.etat, 'manque');
  assert.match(c.motif, /1 débit du mois à justifier depuis plus de 45 jours : Carte X1 20\/10 Leroy Merlin 61,20 €/);
  assert.deepEqual(anomaliesNote(apres), [], 'autocontrôle : manque + ticket accepté (preuve du pointage), mois verts prouvés');
  assert.equal(c.preuve.type, 'pointage');
  assert.equal(c.preuve.a_justifier, 1);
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
  const lignes = [debit('2026-09-03', 'Prlv Sfr', 30, 'justifié', { justif: 'facture sfr.pdf' }), debit('2026-09-05', 'Ech Pret 1 Capital', 800, 'sans facture'), debit('2026-09-09', 'Carte Fnac', 42, 'décidé')];
  const g = resume(lignes);
  const e = appliquerCaseGenerique(etat, g, ids);
  assert.equal(note(e, '2026-09').etat, 'ok'); // sans aucun fichier : les débits sont tous jugés
  assert.match(note(e, '2026-09').motif, /3 débits du mois, tous jugés/);
  assert.deepEqual(anomaliesNote(e), [], 'autocontrôle : vert sans fichier prouvé par le pointage');
  assert.equal(note(e, '2026-08').etat, 'ok');
  assert.match(note(e, '2026-08').motif, /aucun débit/);
  // compte courant sans relevé d'octobre : octobre pas couvert, jamais vert
  const trou = resume(lignes, { couverture: [...couverture.filter((c) => c.compte !== '512001'), { compte: '512001', du: '2025-12-31', au: '2026-09-30' }] });
  const c = note(appliquerCaseGenerique(etat, trou, ids), '2026-10');
  assert.equal(c.etat, 'a_verifier');
  assert.match(c.motif, /relevé du mois manquant \(compte 512001\)/);
  // débit à justifier depuis moins de 45 jours (COL5) : pas encore rouge
  const recent = note(appliquerCaseGenerique(etat, resume([debit('2026-11-20', 'Carte Zorglub', 9, 'à justifier')]), ids), '2026-11');
  assert.equal(recent.etat, 'a_verifier');
  assert.match(recent.motif, /depuis moins de 45 jours/);
  // débits non jugés du tout (relevés non lus) : à vérifier, jamais vert sur un fichier
  assert.equal(note(appliquerCaseGenerique(etat, null, ids), '2026-10').etat, 'a_verifier');
  // mois pas encore dû : reste à venir, sauf débit déjà à justifier
  assert.equal(note(appliquerCaseGenerique(etat, null, ids), '2026-12').etat, 'a_venir');
  const dec = resume([debit('2026-12-02', 'Carte Zorglub', 9, 'à justifier')]);
  assert.equal(note(appliquerCaseGenerique(etat, dec, ids), '2026-12').etat, 'a_venir', 'débit récent du mois en cours : pas rouge');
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
  const b = await poserRecurrents(etats, { poser: async (q) => { posees.push(q); return { question: { id: 1 }, nouvelle: true }; } });
  assert.equal(b.questions, 1);
  assert.equal(posees.length, 1, 'une seule fois même si 2 états la portent');
  assert.equal(posees[0].contexte.titre, 'Nouveau papier à suivre ?');
  assert.equal(posees[0].cle, 'veille:banque:vercel');
  const b2 = await poserRecurrents(etats, { poser: async () => ({ question: { statut: 'repondue' }, nouvelle: false }) });
  assert.equal(b2.questions, 0);
  // réponse nulle du guichet (évitée) : pas comptée ; quota du jour de la veille respecté ; mémoire de la veille complétée
  assert.equal((await poserRecurrents(etats, { poser: async () => ({ question: null, nouvelle: false, evitee: {} }) })).questions, 0);
  const kv = new Map([['veille-quota', { jour: '2026-12-06', n: 3 }], ['veille-banque', { le: '2026-12-05', fournisseurs: ['ohm energie'] }]]);
  const io = { etatLire: async (k) => kv.get(k), etatEcrire: async (k, v) => { kv.set(k, v); }, quand: '2026-12-06' };
  const plein = await poserRecurrents(etats, { poser: async () => { throw new Error('ne doit pas être posée'); }, ...io });
  assert.equal(plein.questions, 0);
  assert.equal(plein.reste, 1);
  kv.set('veille-quota', { jour: '2026-12-05', n: 3 });
  assert.equal((await poserRecurrents(etats, { poser: async () => ({ question: { id: 2 }, nouvelle: true }), ...io })).questions, 1);
  assert.deepEqual(kv.get('veille-quota'), { jour: '2026-12-06', n: 1 });
  assert.deepEqual(kv.get('veille-banque').fournisseurs, ['ohm energie', 'vercel']);
});

test('débit récurrent : règles annuel, contrat, sansQuestion ou sans facture = pas de question ; même premier mot regroupé ; nom jamais vide', () => {
  const regles = [{ re: 'La Mondiale', compte: '646210', annuel: 'mondiale' }, { re: 'Vir Inst vers chelli Sg', compte: '625700', sansQuestion: true }, { re: 'Bureau', compte: '613200', contrat: 'convention' }, { re: 'SFR', compte: '626000' }];
  const l = [debit('2026-09-07', 'Prlv La Mondiale / AN1', 40, 'à justifier'), debit('2026-10-07', 'Prlv La Mondiale / AN2', 40, 'à justifier'),
    debit('2026-09-08', 'Virement Vir Inst vers chelli Sg', 900, 'à justifier'), debit('2026-10-08', 'Virement Vir Inst vers chelli Sg', 900, 'à justifier'),
    debit('2026-09-09', 'Prlv Bureau', 800, 'à justifier'), debit('2026-10-09', 'Prlv Bureau', 800, 'à justifier'),
    debit('2026-09-10', 'Prlv AXA France Vie SA', 46, 'justifié', { annuel: true }), debit('2026-10-10', 'Prlv AXA France Vie SA', 46, 'justifié', { annuel: true }),
    debit('2026-09-11', 'Prlv SFR / SFR Prlvt 99', 30, 'à justifier'), debit('2026-10-11', 'Prlv SFR / SFR Prlvt 98', 30, 'justifié')];
  assert.deepEqual(debitsRecurrents(l, docs, 'FCI', regles).map((r) => r.fournisseur), ['sfr']);
  // même premier mot : « mondiale » puis « mondiale retraite supplementa » = un seul marchand (nom du dernier débit)
  const m = debitsRecurrents([debit('2026-09-07', 'Prlv La Mondiale / AN1', 40, 'à justifier'), debit('2026-10-07', 'Prlv La Mondiale Retraite Supplementa', 40, 'à justifier')], docs, 'FCI');
  assert.deepEqual(m.map((r) => r.cle), ['veille:banque:mondiale retraite supplementa']);
  // nom vide : le mot d'origine est gardé
  assert.equal(fournisseurDuLibelle('Prlv O2SWITCH / FA12345'), 'o2switch');
  assert.deepEqual(debitsRecurrents([debit('2026-09-03', 'Prlv O2SWITCH', 9, 'à justifier'), debit('2026-10-03', 'Prlv O2SWITCH', 9, 'à justifier')], docs).map((r) => r.fournisseur), ['o2switch']);
});

testD('débit récurrent : pas de question s’il a sa case, s’il est sans facture ou décidé, ni sur 2 mois non consécutifs', () => {
  assert.equal(marchand('Prlv Sepa Vercel Inc. Ref 88'), 'vercel');
  // vrais libellés du Crédit Agricole : coupés au « / », sans référence ; même nom que la veille de la banque
  assert.equal(fournisseurDuLibelle('Prlv AXA France Vie SA / I0000922594553-CONTRAT000001138727300400AX'), 'axa vie');
  assert.equal(fournisseurDuLibelle('Prlv La Mondiale / La MONDIALE/AN135332072000202601019'), 'mondiale');
  assert.equal(fournisseurDuLibelle('Prlv SFR / SFR Prlvt Sepa 99-1ELIYG-01003196705765GP2026'), 'sfr');
  assert.equal(marchand('Prlv URSSAF D\'ile De France / Ur 117000001518437210 JANV26'), fournisseurDuLibelle('Prlv URSSAF D\'ile De France / Ur 117000001518437210 FEV26'));
  const l = [
    debit('2026-10-05', 'Prlv Free Telecom', 30, 'justifié'), debit('2026-11-05', 'Prlv Free Telecom', 30, 'à justifier'), // case « Box internet Free »
    debit('2026-10-07', 'Cotis Offre Compte', 8, 'sans facture'), debit('2026-11-07', 'Cotis Offre Compte', 8, 'sans facture'),
    debit('2026-10-09', 'Carte Fnac', 42, 'décidé'), debit('2026-11-09', 'Carte Fnac', 42, 'décidé'),
    debit('2026-07-10', 'Carte Zorglub', 9, 'à justifier'), debit('2026-09-10', 'Carte Zorglub', 9, 'à justifier'),
    { ...debit('2026-10-11', 'Prlv Openai', 23, 'à justifier'), sens: 'credit' }, { ...debit('2026-11-11', 'Prlv Openai', 23, 'à justifier'), sens: 'credit' },
    debit('2026-10-12', 'Prlv Paypal Europe S.a.r.l. / 1043 OPENAI', 23, 'à justifier'), debit('2026-11-12', 'Prlv Paypal Europe S.a.r.l. / 1099 NOTION', 9, 'à justifier') // PayPal : jamais un marchand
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
  assert.equal(juge.generique.mois['2026-11'].couvert, true, 'excédent et titres sans relevé ni virement : présumés sans mouvement');
  assert.deepEqual(juge.generique.mois['2026-11'].presumes, ['512200', '512300']);
  assert.equal(juge.generique.mois['2026-12'].couvert, false);
  assert.deepEqual(juge.generique.recurrents.map((x) => x.cle), ['veille:banque:vercel']);
  const posees = [];
  const deps = { etatLire: async () => null, etatEcrire: async () => {}, jeton: async () => null, poser: async (q) => { posees.push(q.cle); return { question: { id: 1 }, nouvelle: true }; } };
  const etats = [{ societe: 'fci', nom: 'FCI', an: 2026, groupes: [], banque: juge }];
  await demandesSeules(etats, '2026-12-06', true, deps);
  assert.ok(!posees.includes('veille:banque:vercel'), 'année close : pas de question');
  const r = await demandesSeules(etats, '2026-12-06', false, deps);
  assert.ok(posees.includes('veille:banque:vercel'));
  assert.ok(r.questions >= 1);
});

testD('vrais relevés FCI 2026 : mois sans relevé titres non bloquants, virement vers l’excédent sans relevé = à vérifier, AXA mensuel détecté', () => {
  const D = 'releves-fci-2026/';
  const compteDe = (f) => (f.startsWith('excedent') ? '512200' : f.startsWith('titres') ? '512300' : '512001');
  const operations = [], couv = [];
  for (const f of nomsDonnees(D)) {
    const x = lireReleveCA(donnee(D + f, 'utf8'), { an: 2026 });
    assert.deepEqual(x.erreurs, [], f);
    operations.push(...x.operations.map((o) => ({ ...o, compte: compteDe(f) })));
    couv.push({ compte: compteDe(f), du: x.du, au: x.au });
  }
  const regles = [...rcfg.comptes.flatMap((c) => (c.regles || []).map((r) => ({ ...r, comptes: [c.compte] }))), ...rcfg.regles];
  const juge = jugerDebitsSociete({ operations, fichiers: [], regles, maintenant: MAINT });
  const g = resumeGenerique({ lignes: juge.lignes, operations, couverture: couv, rcfg, docs, an: 2026, societe: 'FCI', maintenant: MAINT });
  // janvier : titres couvert par le relevé qui reprend l'ancien solde du 31.07.2025 ; février à avril : titres présumé, excédent lu
  assert.equal(g.mois['2026-01'].couvert, true);
  assert.equal(g.mois['2026-01'].presumes, undefined);
  for (const m of ['02', '03', '04']) assert.deepEqual([g.mois[`2026-${m}`].couvert, g.mois[`2026-${m}`].presumes], [true, ['512300']], m);
  // juin, septembre : ni relevé d'excédent ni virement avec lui → présumés ; mai : un virement avec l'excédent sans son relevé → à vérifier
  assert.deepEqual(g.mois['2026-06'].presumes, ['512200', '512300']);
  assert.equal(g.mois['2026-06'].couvert, true);
  assert.equal(g.mois['2026-05'].couvert, false);
  assert.match(g.mois['2026-05'].nonCouverts[0], /^512200 \(1 virement/);
  assert.equal(g.mois['2026-11'].couvert, false, 'relevé du compte courant de novembre absent');
  // aucun papier rangé ici : chaque mois lu a des débits à justifier → rouge
  const etat = appliquerCaseGenerique(etatDepuisFichiers(fci, lus([]), 2026, AUJ), g, idsGeneriques(fci));
  assert.equal(note(etat, '2026-06').etat, 'manque');
  assert.deepEqual(anomaliesNote(etat), []);
  // liste figée : SFR et Free Mobile (règle 626000, aucune case) sont les vrais nouveaux papiers ; pas AXA ni La Mondiale
  // (règles « annuel » : attestation suivie), pas les virements au gérant (« chelli sg » : règles sansQuestion), ni les
  // prêts, Urssaf, frais bancaires (piece: false)
  assert.deepEqual(g.recurrents.map((r) => r.fournisseur), ['free mobile', 'sfr']);
  assert.deepEqual(g.recurrents.map((r) => r.cle), ['veille:banque:free mobile', 'veille:banque:sfr']);
});

testD('relevé aux lignes illisibles : mois pas couvert (jamais vert)', async () => {
  const lit = (m) => donnee(`releves-fci-2026/2026-${m}.txt`, 'utf8');
  const lire = async () => ({ 512001: [{ nom: 'cc-01', texte: lit('01').replace('46,14 ¨', '46,15 ¨') }, { nom: 'cc-02', texte: lit('02') }] });
  const { juge } = await debitsSociete('t', fci, 2026, new Map(), {}, lire, { aujourdhui: AUJ });
  assert.equal(juge.generique.mois['2026-01'].couvert, false);
  assert.deepEqual(juge.generique.mois['2026-01'].nonCouverts, ['512001']);
});

test('COL20 : regroupement des marchands seulement quand un nom est le début de l\'autre', async () => {
  const { debitsRecurrents } = await import('../api/_case_generique.js');
  const d = (date, libelle) => ({ date, libelle, montant: -10, sens: 'debit' });
  const r = debitsRecurrents([d('2026-03-05', 'Prlv Google Cloud / X1'), d('2026-04-05', 'Prlv Google Workspace / X2'), d('2026-03-06', 'Prlv Mondiale / A1'), d('2026-04-06', 'Prlv Mondiale Retraite / A2')]);
  const noms = r.map((x) => x.fournisseur).sort();
  assert.ok(!noms.some((n) => /google/.test(n)), noms.join(','));
  assert.equal(noms.filter((n) => /mondiale/.test(n)).length, 1, noms.join(','));
});

test('COL20 : récurrence décembre → janvier (relevé de décembre de l’année d’avant lu, un seul PDF du compte principal)', async () => {
  const txt = (jm, an, ancien, fin, lib) => `Ancien solde créditeur au ${ancien} 100,00\n02.${jm} 02.${jm} ${lib} 20,00 ¨\nTotal des opérations 20,00\nNouveau solde créditeur au ${fin}.${an} 80,00`;
  const appels = [];
  const lire = (dec) => async (_at, _r, an, o = {}) => {
    appels.push([an, o]);
    if (an === 2025) return dec;
    return { 512001: [{ nom: '2026-01 cc.pdf', texte: txt('01', 2026, '31.12.2025', '31.01', 'Carte X1234 02/01 Vercel') }] };
  };
  const decembre = { 512001: [{ nom: '2025-12 cc.pdf', texte: txt('12', 2025, '30.11.2025', '31.12', 'Carte X1234 02/12 Vercel') }] };
  const { juge } = await debitsSociete('t', fci, 2026, new Map(), {}, lire(decembre), { aujourdhui: AUJ });
  assert.deepEqual(appels[1], [2025, { dernier: true, seulPrincipal: true }], 'année d’avant : dernier relevé du compte principal seul');
  assert.deepEqual(juge.generique.recurrents.map((r) => [r.cle, r.mois]), [['veille:banque:vercel', ['2025-12', '2026-01']]]);
  assert.match(juge.generique.recurrents[0].texte, /12\/2025 et 01\/2026/);
  assert.deepEqual(juge.generique.decembre, { lu: true, debits: 1 });
  assert.equal(juge.generique.mois['2025-12'], undefined, 'décembre d’avant jamais jugé dans les cases de l’année');
  // relevé de décembre absent : pas de question, mais dit (jamais faux vert silencieux)
  const sans = (await debitsSociete('t', fci, 2026, new Map(), {}, lire({ 512001: [] }), { aujourdhui: AUJ })).juge.generique;
  assert.deepEqual(sans.recurrents, []);
  assert.match(sans.decembre.erreur, /décembre 2025 absent/);
  // lecture en erreur : non bloquant, erreur gardée
  const err = (await debitsSociete('t', fci, 2026, new Map(), {}, lire({ 512001: { nonLu: true, erreur: 'OneDrive a répondu 503' } }), { aujourdhui: AUJ })).juge.generique;
  assert.match(err.decembre.erreur, /503/);
  // revue : scan illisible (aucun relevé vraiment lu) = dit, jamais « lu »
  const scan = (await debitsSociete('t', fci, 2026, new Map(), {}, lire({ 512001: [{ nom: '2025-12 cc.pdf', texte: 'image scannée sans texte' }] }), { aujourdhui: AUJ })).juge.generique;
  assert.equal(scan.decembre.lu, false);
  assert.match(scan.decembre.erreur, /décembre 2025 illisible \(2025-12 cc\.pdf\)/);
  // revue : décembre pas encore rangé, le dernier relevé est celui de novembre = dit « absent », jamais « lu, 0 débit »
  const nov = (await debitsSociete('t', fci, 2026, new Map(), {}, lire({ 512001: [{ nom: '2025-11 cc.pdf', texte: txt('11', 2025, '31.10.2025', '30.11', 'Carte X1234 02/11 Vercel') }] }), { aujourdhui: AUJ })).juge.generique;
  assert.equal(nov.decembre.lu, false);
  assert.match(nov.decembre.erreur, /décembre 2025 absent \(dernier relevé rangé : 2025-11 cc\.pdf, jusqu'au 2025-11-30\)/);
  assert.deepEqual(nov.recurrents, []);
  // pas de débit en janvier : l’année d’avant n’est pas lue
  appels.length = 0;
  const lireNov = async (_a, _r, an) => { appels.push(an); return { 512001: [{ nom: '2026-11 cc.pdf', texte: txt('11', 2026, '31.10.2026', '30.11', 'Carte Vercel') }] }; };
  const g = (await debitsSociete('t', fci, 2026, new Map(), {}, lireNov, { aujourdhui: AUJ })).juge.generique;
  assert.deepEqual(appels, [2026]);
  assert.equal(g.decembre, undefined);
  // règle sans facture en décembre (prêt) : pas de paire
  const pret = { 512001: [{ nom: '2025-12 cc.pdf', texte: txt('12', 2025, '30.11.2025', '31.12', 'Ech Pret 1 Capital') }] };
  const lirePret = async (_a, _r, an) => (an === 2025 ? pret : { 512001: [{ nom: '2026-01 cc.pdf', texte: txt('01', 2026, '31.12.2025', '31.01', 'Ech Pret 1 Capital') }] });
  assert.deepEqual((await debitsSociete('t', fci, 2026, new Map(), {}, lirePret, { aujourdhui: AUJ })).juge.generique.recurrents, []);
});

test('COL20 (revue) : dernier relevé de l’année = tri naturel des noms', async () => {
  const { dernierNom } = await import('../api/_releves.js');
  assert.deepEqual(dernierNom(['2025-10 cc.pdf', '2025-9 cc.pdf', '2025-12 cc.pdf', '2025-11 cc.pdf']), ['2025-12 cc.pdf']);
  assert.deepEqual(dernierNom(['2025-9 cc.pdf', '2025-11 cc.pdf']), ['2025-11 cc.pdf']);
  assert.deepEqual(dernierNom([]), []);
});
