// Tests des règles pures : quand une tâche et une attente sont-elles liées ? la mémoire « en vol » expire-t-elle ?
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lies, effetsItem, effetsRelance, appliquerEffets } from '../public/dominos.js';
import { creerJournal, VIE_CONFIRME, VIE_EN_VOL } from '../public/etat.js';

const T = (title, o = {}) => ({ id: 't' + title.length, title, type: 'Tâche', archived: false, ...o });
const R = (contact, dossier = 'Devis', o = {}) => ({ id: 'r1', contact, dossier, statut: 'En attente', ...o });

test('liées : « relancer / rappeler / réponse de / attendre » + nom du contact', () => {
  assert.equal(lies(T('Relancer Dupont'), R('Jean Dupont')), true);
  assert.equal(lies(T('Rappeler M. Dupont pour le devis'), R('Dupont')), true);
  assert.equal(lies(T('Attendre la réponse de Dupont'), R('Dupont SARL')), true);
  assert.equal(lies(T('Relancer Élodie'), R('elodie martin')), true, 'sans accents');
  assert.equal(lies(T('Devis toiture Dupont'), R('Dupont', 'Devis toiture Dupont')), true, 'même texte que le dossier');
});

test('PAS liées : autre action sur la même personne, autre personne, mots trop courants, carte de réponse', () => {
  assert.equal(lies(T('Payer Dupont'), R('Dupont')), false);
  assert.equal(lies(T('Relancer Martin'), R('Dupont')), false);
  assert.equal(lies(T('Relancer la banque'), R('Banque Populaire')), false, '« banque » seul ne suffit pas');
  assert.equal(lies(T('Lire la réponse de Dupont : devis'), R('Dupont')), false);
  assert.equal(lies(T('Relancer Duponteau'), R('Dupont')), false, 'mot entier seulement');
  assert.equal(lies(T('Relancer Dupont'), R('')), false, 'attente sans contact');
  assert.equal(lies(T('Relancer'), R('Dupont', 'Re')), false, 'dossier trop court');
});

test('lien écrit : prioritaire, avec ou sans tirets', () => {
  const t = T('Envoyer les papiers', { id: 'abcd-1234' });
  assert.equal(lies(t, R('Crédit', 'Prêt', { lienQG: 'xx abcd1234' })), true);
});

test('effets : une tâche fermée ne ferme que les attentes OUVERTES', () => {
  const t0 = T('Relancer Dupont'), t1 = { ...t0, archived: true };
  const e = effetsItem(t0, t1, { relances: [R('Dupont'), R('Dupont', 'X', { id: 'r2', statut: 'Répondu' })] });
  assert.deepEqual(e.map((x) => x.id), ['r1']);
});

test('effets : rien ne bouge si rien ne change (pas de domino fantôme)', () => {
  const t = T('Relancer Dupont', { date: { start: '2026-11-10' } });
  assert.deepEqual(effetsItem(t, { ...t }, { relances: [R('Dupont')] }), []);
  assert.deepEqual(effetsItem(t, { ...t, title: 'Relancer Dupont vite' }, { relances: [R('Dupont')] }), []);
});

test('effets : renommer un dossier ne touche que les attentes de CE dossier', () => {
  const p = { id: 'p', title: 'Toit', type: 'Projet' };
  const e = effetsItem(p, { ...p, title: 'Toiture' }, { relances: [R('a', 'x', { projet: 'Toit' }), R('b', 'y', { id: 'r2', projet: 'Toiture maison' })] });
  assert.deepEqual(e.map((x) => [x.id, x.set.projet]), [['r1', 'Toiture']]);
});

test('effets relance : seulement à la FIN de l’attente, pas quand on relance', () => {
  const r = R('Dupont');
  const items = [T('Relancer Dupont')];
  assert.equal(effetsRelance(r, { ...r, statut: 'Relancé' }, { items }).length, 0);
  assert.equal(effetsRelance(r, { ...r, statut: 'Clos' }, { items }).length, 1);
  assert.equal(effetsRelance({ ...r, statut: 'Clos' }, { ...r, statut: 'Clos' }, { items }).length, 0);
});

test('appliquerEffets : attente close retirée de J’attends et des échéances, compteur recalculé', () => {
  const etat = { items: [], home: { relances: { toutes: [R('a'), R('b', 'y', { id: 'r2' })], dues: [R('a')], nb_dues: 1 } }, aujourdhui: '2026-11-10' };
  appliquerEffets(etat, [{ k: 'relance', id: 'r1', set: { statut: 'Clos' } }]);
  assert.deepEqual(etat.home.relances.toutes.map((r) => r.id), ['r2']);
  assert.equal(etat.home.relances.nb_dues, 0);
});

test('appliquerEffets : relance remise à plus tard sort des échéances mais reste dans J’attends', () => {
  const etat = { items: [], home: { relances: { toutes: [R('a')], dues: [R('a')], nb_dues: 1 } }, aujourdhui: '2026-11-10' };
  appliquerEffets(etat, [{ k: 'relance', id: 'r1', set: { prochaine: '2026-11-11' } }]);
  assert.equal(etat.home.relances.dues.length, 0);
  assert.equal(etat.home.relances.toutes.length, 1);
});

test('mémoire en vol : expire 45 s après confirmation, 2 min au plus sans confirmation', () => {
  let t = 1000, stock = {};
  const J = creerJournal(() => stock, (v) => { stock = v; }, () => t);
  J.noter('i', 'a', { archived: true });
  J.noter('i', 'b', { archived: true }); J.confirmer('i', 'b');
  t += VIE_CONFIRME + 1; J.purger();
  assert.deepEqual(J.entrees().map((e) => e.id), ['a']);
  t += VIE_EN_VOL; J.purger();
  assert.equal(J.taille(), 0);
});

test('mémoire en vol : survit à la fermeture de l’appli (relue au démarrage)', () => {
  let stock = {};
  const J1 = creerJournal(() => stock, (v) => { stock = JSON.parse(JSON.stringify(v)); });
  J1.noter('i', 'a', { archived: true });
  const J2 = creerJournal(() => stock, () => {});
  const S = { items: [{ id: 'a', archived: false }] };
  J2.appliquer(S, '2026-11-10');
  assert.equal(S.items[0].archived, true);
});

test('mémoire en vol : mémoire du téléphone pleine ou cassée -> l’appli continue', () => {
  const J = creerJournal(() => { throw new Error('cassé'); }, () => { throw new Error('plein'); });
  J.noter('i', 'a', { archived: true });
  const S = { items: [{ id: 'a', archived: false }] };
  J.appliquer(S, '2026-11-10');
  assert.equal(S.items[0].archived, true);
});

test('relecture : actions de Franck sur la même personne ne sont PAS des attentes', () => {
  assert.equal(lies(T('Signer le devis Dupont'), R('Dupont')), false);
  assert.equal(lies(T('Répondre à Dupont'), R('Dupont')), false);
  assert.equal(lies(T('Envoyer devis à Dupont'), R('Dupont')), false);
  assert.equal(lies(T('Lire la réponse de Jean'), R('Jean Martin')), false);
});

test('relecture : un prénom seul ou un morceau d’adresse mail ne suffit pas', () => {
  assert.equal(lies(T('Relancer Jean pour la clé'), R('Jean Martinez')), false, 'prénom seul');
  assert.equal(lies(T('Relancer Martinez'), R('Jean Martinez')), true, 'nom de famille');
  assert.equal(lies(T('Relancer Dupont'), R('dupont@gmail.com')), true, 'adresse mail : la partie avant @');
  assert.equal(lies(T('Relancer gmail'), R('x.y@gmail.com')), false);
});

test('relecture : compteur Relances juste quand il y a plus de 8 échéances', () => {
  const dues = Array.from({ length: 8 }, (_, i) => R('c' + i, 'd', { id: 'r' + i }));
  const etat = { items: [], home: { relances: { toutes: [...dues], dues: [...dues], nb_dues: 12, attente: 3 } }, aujourdhui: '2026-11-10' };
  appliquerEffets(etat, [{ k: 'relance', id: 'r0', set: { statut: 'Relancé', prochaine: '2026-11-17' } }]);
  assert.equal(etat.home.relances.nb_dues, 11, '12 - 1, pas 7');
  assert.equal(etat.home.relances.attente, 4, 'passée dans « en attente »');
  appliquerEffets(etat, [{ k: 'relance', id: 'r1', set: { statut: 'Clos' } }]);
  assert.equal(etat.home.relances.nb_dues, 10);
  assert.equal(etat.home.relances.attente, 4);
});

test('relecture : un échec n’efface que ses propres changements', () => {
  let stock = {};
  const J = creerJournal(() => stock, (v) => { stock = v; });
  J.noter('i', 'a', { archived: true }); J.confirmer('i', 'a');
  J.noter('i', 'a', { date: { start: '2026-12-01' } });
  J.retirer('i', 'a', ['date']);
  const S = { items: [{ id: 'a', archived: false, date: null }] };
  J.appliquer(S, '2026-11-10');
  assert.equal(S.items[0].archived, true, 'la coche précédente reste protégée');
  assert.equal(S.items[0].date, null);
});
