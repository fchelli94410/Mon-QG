// Lot journal-fige-1 (étape 77, e2) : un journal validé est figé, sa réécriture est refusée. Fiche docs/lancements/LOT-journal-fige-1.json.
// Données inventées seulement ; vrai rangerJournalEntite sur un dépôt en mémoire, contenu complet comparé.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rangerJournalEntite } from '../api/_compta_journal_entite.js';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { ligneFige } from '../compta/preuves/pieces-entite.mjs';
import { cleValidation, validerJournal, lireFiche, etatGel, empreinteEcritures, VERSION_GEL } from '../compta/preuves/journal-fige.js';

const AN = 2029, M = new Date('2026-12-01T00:00:00Z'), M2 = new Date('2026-12-02T00:00:00Z'), CLE_F = cleValidation('CHELSY', AN);
const E1 = (/** @type {string} */ lib = 'achat', /** @type {number} */ m = 1200) => ({ journal: 'OD', num: 'OD-1', date: `${AN}-03-01`, piece: 'P1', lib, source: 'essai', origine: 'essai', // inventé
  lignes: [{ compte: '606000', aux: null, debit: m, credit: 0, statut: 'prouve', raison: null, lettrage: null, preuve: null }, { compte: '401000', aux: null, debit: 0, credit: m, statut: 'prouve', raison: null, lettrage: null, preuve: null }] }); // inventé
const E2 = () => ({ ...E1('loyer', 500), num: 'OD-2', piece: 'P2', source: 'essai-2' }); // inventé
/** calcul réel, écritures remplacées par la liste donnée ; muter(r) pour changer le reste du contenu */
const calcul = (/** @type {any[]} */ ecr, /** @type {(r: any) => void} */ muter = () => {}) => (/** @type {any} */ x) => { const r = journalEntite(x); r.journal.ecritures = ecr.map((e) => structuredClone(e)); muter(r); return r; };

function monter() {
  const s = stockageMemoire(), lu = { fiche: 0 }, lire0 = s.lire.bind(s);
  s.lire = async (/** @type {string[]} */ c) => { if (c.includes(CLE_F)) lu.fiche++; return lire0(c); };
  const faits = creerFaits(s);
  const ranger = (/** @type {any} */ d = {}, entite = 'CHELSY') => rangerJournalEntite(AN, entite, { premiereAnnee: 2040, faits, base: async () => [], maintenant: M, ...d });
  const taille = async () => (await s.tranche('', 1e6)).length;
  const actif = () => faits.jeuActif('journal-chelsy', AN);
  const poser = async (/** @type {any} */ f) => s.inserer([[CLE_F, f]]);
  const valider = async () => { const a = await actif(); const v = validerJournal({ entite: 'CHELSY', an: AN, jeu: a, cleVerifiee: a.cle, jugement: { validable: true, raisons: [] }, auteur: 'utilisateur', maintenant: M, ficheLue: { presente: false } }); assert.equal(v.ok, true); await poser(v.fiche); return v.fiche; };
  return { s, lu, faits, ranger, taille, actif, poser, valider };
}
const sansMs = (/** @type {any} */ r) => { const { ms, ...x } = r; return x; };

test('cas 1 : sans fiche, réponse et jeu rangé identiques, clés de la réponse inchangées ; fiche lue 3 fois (début, avant, après)', async () => {
  const a = monter(), b = monter();
  const ra = await a.ranger({ calcul: calcul([E1()]) }), rb = await b.ranger({ calcul: calcul([E1()]) });
  assert.deepEqual(sansMs(ra), sansMs(rb));
  assert.deepEqual(Object.keys(ra).sort(), ['aProuver', 'arretes', 'comptes', 'controleOuverture', 'controlesOk', 'deja', 'ecarts', 'ecrites', 'ecritures', 'egaux', 'equilibre', 'lignesAttendues', 'lignesBanque', 'ms', 'ok', 'refusees', 'repris', 'sansCause', 'soldes', 'soldesEgaux']); // controleOuverture : lot chelsy-an-controle-1 (CHELSY a la plaquette N-1 réglée) ; repris : lot reprise-n1-2
  assert.equal(ra.ok, true); assert.equal(ra.deja, false); assert.equal(ra.ecritures, 1); assert.equal('fige' in ra, false);
  assert.equal(a.lu.fiche, 3);
  assert.deepEqual((await a.actif()).valeur.ecritures, [E1()]);
  const deux = await a.ranger({ calcul: calcul([E1()]) });
  assert.equal(deux.deja, true); assert.equal(deux.ecrites, 0);
});

test('cas 2 : validé + mêmes écritures = accepté, rien écrit', async () => {
  const x = monter(); await x.ranger({ calcul: calcul([E1()]) }); const f = await x.valider(), n = await x.taille();
  const r = await x.ranger({ calcul: calcul([E1()]) });
  assert.equal(r.ok, true); assert.equal(r.deja, true); assert.equal(r.fige, true); assert.equal(r.ecrites, 0); assert.equal(r.ecritures, 1);
  assert.equal(await x.taille(), n); assert.equal((await x.actif()).cle, f.cle);
});

test('cas 3 : validé + écritures changées = réécriture refusée, jeu validé gardé, nombres du journal validé', async () => {
  const x = monter(); await x.ranger({ calcul: calcul([E1()]) }); const f = await x.valider(), n = await x.taille();
  const r = await x.ranger({ calcul: calcul([E1('achat', 1300), E2()]) }); // inventé
  assert.equal(r.ok, true); assert.equal(r.fige, true); assert.equal(r.refuse, true); assert.equal(r.controlesOk, false); assert.equal(r.ecrites, 0);
  assert.equal(r.ecritures, 1, 'nombres du journal validé');
  assert.deepEqual(r.reecriture, { nouvelles: 1, disparues: 0, changees: 1, preuve: 0 });
  assert.equal(await x.taille(), n); assert.equal((await x.actif()).cle, f.cle);
  // comparaison impossible (deux écritures de même source) : le refus reste, nombres absents
  const r2 = await x.ranger({ calcul: calcul([E1('achat', 1300), { ...E2(), source: 'essai' }]) }); // inventé
  assert.equal(r2.refuse, true); assert.equal(r2.reecriture, null); assert.equal(await x.taille(), n);
});

test('cas 4 : seuls libellé, pièce, numéro, lettrage, preuve ou raison changent = refusé aussi', async () => {
  for (const changer of [(/** @type {any} */ e) => { e.lib = 'autre'; }, (/** @type {any} */ e) => { e.piece = 'P9'; }, (/** @type {any} */ e) => { e.num = 'OD-9'; },
    (/** @type {any} */ e) => { e.lignes[0].lettrage = 'AA'; }, (/** @type {any} */ e) => { e.lignes[0].preuve = { doc: 'x' }; }, (/** @type {any} */ e) => { e.lignes[0].raison = 'r'; }]) {
    const x = monter(); await x.ranger({ calcul: calcul([E1()]) }); const f = await x.valider();
    const e = E1(); changer(e);
    const r = await x.ranger({ calcul: calcul([e]) });
    assert.equal(r.refuse, true, JSON.stringify(e).slice(0, 80)); assert.equal(r.ecrites, 0); assert.equal((await x.actif()).cle, f.cle);
  }
});

test('cas 5 : mêmes écritures, autre contenu = rien écrit, contrôles du nouveau calcul', async () => {
  const x = monter(); await x.ranger({ calcul: calcul([E1()]) }); await x.valider(); const n = await x.taille();
  const r = await x.ranger({ calcul: calcul([E1()], (k) => { k.journal.controles.a_prouver = [...k.journal.controles.a_prouver, { quoi: 'x' }]; }) });
  assert.equal(r.ok, true); assert.equal(r.fige, true); assert.equal(r.deja, true); assert.equal('refuse' in r, false); assert.equal(r.aProuver, 1); assert.equal(await x.taille(), n);
});

test('cas 6 : fiche illisible = refus nommé, rien écrit ; seule une clé absente = pas validé', async () => {
  const x0 = monter(); await x0.ranger({ calcul: calcul([E1()]) }); const bonne = await x0.valider();
  const casses = [null, 'x', { ...bonne, entite: 'FCI' }, { ...bonne, an: AN + 1 }, { ...bonne, version: 'v0' }, { ...bonne, le: undefined }, { ...bonne, jour: undefined },
    { ...bonne, auteur: 'robot' }, { ...bonne, empreinte: undefined }, { ...bonne, cle: 'jeu:journal-fci:2029:' + 'a'.repeat(64) }];
  for (const v of casses) {
    const x = monter(); await x.ranger({ calcul: calcul([E1()]) }); await x.poser(v); const n = await x.taille();
    const r = await x.ranger({ calcul: calcul([E1()]) });
    assert.deepEqual(sansMs(r), { ok: false, fige: true, erreur: 'fiche de validation illisible' }, JSON.stringify(v));
    assert.equal(await x.taille(), n);
  }
  assert.deepEqual(lireFiche(false, undefined, 'CHELSY', AN), { etat: 'absente' });
});

test('cas 7 : jeu actif autre que le validé = remis en place par une fin, au début même si l\'ouverture est en erreur ; rien effacé', async () => {
  const x = monter(); await x.ranger({ calcul: calcul([E1()]) }); const f = await x.valider();
  const autre = { autre: true }, k = cleJeu('journal-chelsy', AN, autre), plusTard = new Date(M.getTime() + 60000);
  await x.faits.ajouter([[k, autre], [cleFin('journal-chelsy', AN, plusTard), { jeu: k }]]);
  const lues = /** @type {string[]} */ ([]);
  const r = await x.ranger({ premiereAnnee: 2000, lireCle: async (/** @type {string} */ c) => { lues.push(c); return { illisible: true }; }, calcul: () => { throw new Error('calcul lancé'); } });
  assert.deepEqual(sansMs(r), { ok: false, fige: true, erreur: 'journal validé remis en place' });
  assert.deepEqual(lues, [], 'ouverture pas lue');
  const a = await x.faits.jeuActifDate('journal-chelsy', AN);
  assert.equal(a.cle, f.cle); assert.equal(a.le, new Date(plusTard.getTime() + 1).toISOString(), 'date = dernière fin + 1 ms');
  assert.ok((await x.faits.lire([k])).has(k), 'autre jeu gardé');
  const r2 = await x.ranger({ calcul: calcul([E1()]) });
  assert.equal(r2.fige, true); assert.equal(r2.deja, true);
  // dernière fin à plus de 5 min dans le futur (écrite hors du contrôle) : refus nommé, rien écrit, jamais une exception
  const loin = new Date(Date.now() + 3600 * 1000), k2 = cleJeu('journal-chelsy', AN, { autre: 2 });
  await x.s.inserer([[k2, { autre: 2 }], [cleFin('journal-chelsy', AN, loin), { jeu: k2 }]]); const n = await x.taille();
  assert.deepEqual(sansMs(await x.ranger({ calcul: calcul([E1()]) })), { ok: false, fige: true, erreur: 'dernière fin du journal dans le futur' });
  assert.equal(await x.taille(), n);
});

test('cas 8 : jeu validé absent ou modifié = refus nommé, rien écrit', async () => {
  const x = monter(); await x.ranger({ calcul: calcul([E1()]) }); const f = await x.valider();
  const y = monter(); await y.ranger({ calcul: calcul([E1()]) }); await y.poser({ ...f, cle: cleJeu('journal-chelsy', AN, { absent: 1 }) });
  let n = await y.taille();
  assert.deepEqual(sansMs(await y.ranger({ calcul: calcul([E1()]) })), { ok: false, fige: true, erreur: 'journal validé absent' }); assert.equal(await y.taille(), n);
  const z = monter(); const faux = { ecritures: [E2()] }; await z.s.inserer([[f.cle, faux]]); await z.poser(f); n = await z.taille();
  assert.deepEqual(sansMs(await z.ranger({ calcul: calcul([E1()]) })), { ok: false, fige: true, erreur: 'journal validé modifié' }); assert.equal(await z.taille(), n);
  const w = monter(); await w.ranger({ calcul: calcul([E1()]) }); await w.poser({ ...f, empreinte: empreinteEcritures(AN, [E2()]) });
  assert.equal((await w.ranger({ calcul: calcul([E1()]) })).erreur, 'journal validé modifié');
});

test('cas 9 à 12 : validation : journal non validable, clé vérifiée différente, contenu changé, déjà validé, fiche illisible, LMNP', async () => {
  const x = monter(); await x.ranger({ calcul: calcul([E1()]) }); const a = await x.actif();
  const base = { entite: 'CHELSY', an: AN, jeu: a, cleVerifiee: a.cle, jugement: { validable: true, raisons: [] }, auteur: 'utilisateur', maintenant: M, ficheLue: { presente: false } };
  assert.deepEqual(validerJournal({ ...base, jugement: { validable: false, raisons: [{ code: 'exercice-en-cours' }] } }), { ok: false, raisons: [{ code: 'exercice-en-cours' }] });
  assert.equal(validerJournal({ ...base, cleVerifiee: 'jeu:journal-chelsy:2029:' + 'b'.repeat(64) }).erreur, 'journal vérifié différent du journal lu');
  assert.equal(validerJournal({ ...base, jeu: { cle: a.cle, valeur: { ...a.valeur, ecritures: [E2()] } } }).erreur, 'journal validé modifié');
  assert.equal(validerJournal({ ...base, jugement: null }).erreur, 'jugement absent');
  assert.equal(validerJournal({ ...base, auteur: 'robot' }).erreur, 'auteur absent ou non permis');
  const v = validerJournal(base);
  assert.equal(v.ok, true); assert.equal(v.cle, CLE_F);
  assert.deepEqual(v.fiche, { version: VERSION_GEL, entite: 'CHELSY', an: AN, jour: '2026-12-01', le: M.toISOString(), auteur: 'utilisateur', cle: a.cle, empreinte: empreinteEcritures(AN, [E1()]), ecritures: 1 });
  assert.equal(lireFiche(true, v.fiche, 'CHELSY', AN).etat, 'ok');
  assert.equal(validerJournal({ ...base, ficheLue: { presente: true, valeur: v.fiche } }).erreur, 'déjà validé');
  assert.equal(validerJournal({ ...base, ficheLue: { presente: true, valeur: null } }).erreur, 'fiche de validation illisible');
  assert.equal(validerJournal({ ...base, ficheLue: undefined }).erreur, 'fiche de validation non lue');
  assert.equal(validerJournal({ ...base, entite: 'lmnp' }).erreur, 'gel pas encore branché');
});

test('cas 13 : validation pendant un calcul, dans les deux ordres', async () => {
  // A : fiche posée pendant le calcul (avant la relecture d'avant écriture) ; nouvelles écritures refusées
  const x = monter(); await x.ranger({ calcul: calcul([E1()]) }); const a = await x.actif();
  const v = validerJournal({ entite: 'CHELSY', an: AN, jeu: a, cleVerifiee: a.cle, jugement: { validable: true, raisons: [] }, auteur: 'utilisateur', maintenant: M, ficheLue: { presente: false } });
  const c = calcul([E2()]);
  const r = await x.ranger({ maintenant: M2, calcul: (/** @type {any} */ q) => { x.s.inserer([[CLE_F, v.fiche]]); return c(q); } });
  assert.equal(r.refuse, true); assert.equal((await x.actif()).cle, a.cle);
  // B : fiche posée après la relecture d'avant écriture : le nouveau jeu s'écrit, la relecture d'après le voit et remet le validé
  const y = monter(); await y.ranger({ calcul: calcul([E1()]) }); const b = await y.actif();
  const w = validerJournal({ entite: 'CHELSY', an: AN, jeu: b, cleVerifiee: b.cle, jugement: { validable: true, raisons: [] }, auteur: 'utilisateur', maintenant: M, ficheLue: { presente: false } });
  const ja = y.faits.jeuActif;
  y.faits.jeuActif = async (/** @type {string} */ m, /** @type {number} */ n) => { if (m === 'journal-chelsy') await y.s.inserer([[CLE_F, w.fiche]]); return ja(m, n); };
  const r2 = await y.ranger({ maintenant: M2, calcul: calcul([E2()]) });
  assert.deepEqual(sansMs(r2), { ok: false, fige: true, erreur: 'journal validé remis en place' });
  assert.equal((await y.actif()).cle, b.cle);
});

test('cas 14 : nom en minuscules = une seule fiche par société ; société sans réglage refusée', async () => {
  assert.equal(cleValidation('chelsy', AN), cleValidation('CHELSY', AN));
  const x = monter(); await x.ranger({ calcul: calcul([E1()]) }); await x.valider();
  const r = await x.ranger({ calcul: calcul([E2()]) }, 'chelsy');
  assert.equal(r.refuse, true);
  assert.equal((await x.ranger({}, 'ZZZ')).erreur, 'entité sans configuration du journal');
});

test('provisoire : aucune lecture de la fiche', async () => {
  const x = monter(); await x.ranger({ calcul: calcul([E1()]) }); await x.valider(); x.lu.fiche = 0;
  await x.ranger({ provisoire: true, calcul: calcul([E2()]) });
  assert.equal(x.lu.fiche, 0);
});

test('pannes : lecture en échec = erreur qui remonte ; contenu illisible du jeu validé = modifié', async () => {
  const x = monter(); x.s.lire = async () => { throw new Error('base saturée'); };
  await assert.rejects(x.ranger({ calcul: calcul([E1()]) }), /base saturée/);
  const f = { version: VERSION_GEL, entite: 'CHELSY', an: AN, jour: '2026-12-01', le: M.toISOString(), auteur: 'utilisateur', cle: cleJeu('journal-chelsy', AN, 'x'), empreinte: 'a'.repeat(64), ecritures: 0 };
  const faits = { lire: async (/** @type {string[]} */ c) => new Map(c.map((k) => [k, k === CLE_F ? f : 'x'])) };
  assert.deepEqual(await etatGel(faits, 'CHELSY', AN), { etat: 'erreur', erreur: 'journal validé modifié' });
});

test('robot : ligne du journal figé, nombres seuls', async () => {
  const x = monter(); await x.ranger({ calcul: calcul([E1()]) }); await x.valider();
  const r = await x.ranger({ calcul: calcul([E1('achat', 1300), E2()]) }); // inventé
  assert.equal(ligneFige(AN, 'CHELSY', r), `::error::journal CHELSY ${AN} figé : réécriture refusée : 1 nouvelles, 0 disparues, 1 changées`);
  assert.equal(ligneFige(AN, 'CHELSY', { ...r, reecriture: null }), `::error::journal CHELSY ${AN} figé : réécriture refusée : écarts non comptés`);
  assert.equal(ligneFige(AN, 'CHELSY', await x.ranger({ calcul: calcul([E1()]) })), `journal CHELSY ${AN} figé : journal validé gardé`);
});
