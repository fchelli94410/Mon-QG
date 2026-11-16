// Tests du suivi des sujets (11/11) : rythme du Coach, fiche, questions du jour, réponses Oui / Non / Autre, mails reçus.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prochainPoint, lireFiche, ecrireFiche, aPoser, effetReponse, mailsPourDossiers, envoisPourDossiers, ligneSommaire, texteQuestion, propsMiseAJour } from '../api/_dossiers.js';

const A = '2026-11-11';
const D = (o = {}) => ({ id: 'aaaa-1', titre: 'AG2R', etat: 'En attente', fiche: { ou: 'Versements PER validés', attend: 'documents à signer (Mme Gaspard)', etape: 'Signer et renvoyer', histo: [] },
  contact: 'Elisabeth Gaspard <Elisabeth.GASPARD@ag2rlamondiale.fr>', echeance: null, prochain: A, dernierFait: '2026-11-07', question: 'Documents reçus ?', relances: 0, ...o });

test('rythme : plus l’échéance est proche, plus le Coach revient vite', () => {
  assert.equal(prochainPoint({ aujourdhui: A, echeance: '2026-11-13' }), '2026-11-12');
  assert.equal(prochainPoint({ aujourdhui: A, echeance: '2026-11-20' }), '2026-11-13');
  assert.equal(prochainPoint({ aujourdhui: A, echeance: '2026-12-15' }), '2026-11-18');
  assert.equal(prochainPoint({ aujourdhui: A, echeance: '2027-09-01' }), '2026-12-02');
  assert.equal(prochainPoint({ aujourdhui: A, long: true }), '2026-12-02');
  assert.equal(prochainPoint({ aujourdhui: A }), '2026-11-18');
});

test('rythme : on attend quelqu’un = 4 jours, puis 7, puis 14', () => {
  assert.equal(prochainPoint({ aujourdhui: A, attente: true }), '2026-11-15');
  assert.equal(prochainPoint({ aujourdhui: A, attente: true, relances: 1 }), '2026-11-18');
  assert.equal(prochainPoint({ aujourdhui: A, attente: true, relances: 2 }), '2026-11-25');
});

test('rythme : jamais après la veille de l’échéance ; échéance passée = demain', () => {
  assert.equal(prochainPoint({ aujourdhui: A, attente: true, relances: 2, echeance: '2026-11-17' }), '2026-11-13');
  assert.equal(prochainPoint({ aujourdhui: A, echeance: '2026-11-10' }), '2026-11-12');
});

test('fiche : écrite puis relue à l’identique ; un ancien Détail libre devient « Où on en est »', () => {
  const f = { ou: 'A', attend: 'B', etape: 'C', histo: ['11/11 x', '10/11 y'] };
  assert.deepEqual(lireFiche(ecrireFiche(f)), f);
  assert.equal(lireFiche('Texte libre d’avant').ou, 'Texte libre d’avant');
  const longue = ecrireFiche({ ou: 'A', histo: Array.from({ length: 200 }, (_, i) => 'ligne ' + i + ' ' + 'x'.repeat(30)) });
  assert.ok(longue.length <= 1990, 'limite Notion respectée');
  assert.equal(lireFiche(longue).histo[0].startsWith('ligne 0'), true, 'les plus récentes gardées');
});

test('questions du jour : seulement les sujets dus avec une question, pas en double, 5 au plus, échéance proche d’abord', () => {
  const liste = [
    D({ id: '1', prochain: '2026-11-12' }),
    D({ id: '2', question: '' }),
    D({ id: '3' }),
    D({ id: '4', echeance: '2026-11-15' }),
    ...Array.from({ length: 6 }, (_, i) => D({ id: 'x' + i }))
  ];
  const r = aPoser(liste, new Set(['3']), A);
  assert.equal(r.length, 5);
  assert.equal(r[0].id, '4');
  assert.ok(!r.some((d) => ['1', '2', '3'].includes(d.id)));
});

test('après 3 « non », le Coach propose d’appeler', () => {
  assert.match(texteQuestion(D({ relances: 3 })), /toujours rien après 3 fois\. Tu appelles Elisabeth Gaspard/);
  assert.equal(texteQuestion(D()), 'AG2R : Documents reçus ?');
});

test('réponse Oui : étape notée, la prochaine étape devient la question suivante', () => {
  const { props, brouillon } = effetReponse(D(), 'Oui', A);
  assert.equal(brouillon, null);
  assert.equal(props['Question de Claude'].rich_text[0].text.content, 'Signer et renvoyer : c’est fait ?');
  assert.match(props['Détail'].rich_text[0].text.content, /11\/11 ✓ Documents reçus \?/);
  assert.equal(props['Nombre de relances'].number, 0);
});

test('réponse Non : relance prête dans Outlook (jamais envoyée), reprogrammée ; 3e fois = plus de brouillon, appel', () => {
  const r1 = effetReponse(D(), 'Non', A);
  assert.equal(r1.brouillon.a, 'Elisabeth.GASPARD@ag2rlamondiale.fr');
  assert.match(r1.brouillon.texte, /documents à signer/);
  assert.equal(r1.props['Reporté au'].date.start, '2026-11-18');
  const r3 = effetReponse(D({ relances: 2 }), 'Non', A);
  assert.equal(r3.brouillon, null);
  assert.match(r3.props['Détail'].rich_text[0].text.content, /proposer d’appeler/);
  assert.equal(effetReponse(D({ contact: 'Mme Gaspard' }), 'Non', A).brouillon, null, 'sans adresse : pas de brouillon');
});

test('réponse Autre chose : rien ne change sauf un retour demain', () => {
  const { props } = effetReponse(D(), 'Autre', A);
  assert.equal(props['Reporté au'].date.start, '2026-11-12');
  assert.equal(props['Question de Claude'], undefined);
});

test('mails reçus : seulement de l’adresse du contact, après le dernier fait', () => {
  const m = (a, d, s = 'Documents') => ({ from: { emailAddress: { address: a, name: 'Gaspard' } }, receivedDateTime: d, subject: s });
  const recus = [m('elisabeth.gaspard@ag2rlamondiale.fr', '2026-11-06T10:00:00Z'), m('autre@x.fr', '2026-11-10T10:00:00Z'), m('Elisabeth.GASPARD@ag2rlamondiale.fr', '2026-11-10T09:00:00Z', 'Vos documents')];
  const r = mailsPourDossiers([D(), D({ id: '2', contact: 'sans adresse' })], recus);
  assert.equal(r.length, 1);
  assert.equal(r[0][1].subject, 'Vos documents');
});

test('mise à jour : un fait nouveau remet le compteur à zéro et recalcule le prochain point', () => {
  const p = propsMiseAJour(D({ relances: 2 }), { ou: 'Documents reçus', attend: '', question: 'Signés ?' }, A);
  assert.equal(p['Nombre de relances'].number, 0);
  assert.equal(p['État projet'].select.name, 'En cours');
  assert.equal(p['Reporté au'].date.start, '2026-11-18');
  const c = propsMiseAJour(D(), { clos: true, note: 'terminé' }, A);
  assert.equal(c['Archivé'].checkbox, true);
});

test('sommaire : une ligne courte ; fiche vide ou sans question signalée', () => {
  assert.match(ligneSommaire(D(), A), /^AG2R · Versements PER validés · attend : documents/);
  assert.match(ligneSommaire(D({ fiche: { ou: '', attend: '', etape: '', histo: [] } }), A), /fiche vide/);
  assert.match(ligneSommaire(D({ question: '' }), A), /à définir/);
  assert.ok(ligneSommaire(D(), A).length <= 260);
});

test('simple ajout (note ou références) : le prochain point ne bouge pas', () => {
  const p = propsMiseAJour(D(), { note: 'info' }, A);
  assert.equal(p['Reporté au'], undefined);
  assert.equal(p.Date, undefined);
});

// 16/11 23 h 45 : un mail ENVOYÉ par Franck à un contact de la fiche, après le dernier fait = fait nouveau
test('envois : mail envoyé à un contact suivi après le dernier fait (casse ignorée), sinon rien', () => {
  const env = [
    { subject: 'Avenant signé', sentDateTime: '2026-11-12T10:48:00Z', toRecipients: [{ emailAddress: { address: 'elisabeth.gaspard@AG2RLAMONDIALE.fr' } }] },
    { subject: 'Ancien', sentDateTime: '2026-11-01T10:00:00Z', toRecipients: [{ emailAddress: { address: 'Elisabeth.GASPARD@ag2rlamondiale.fr' } }] },
    { subject: 'Autre', sentDateTime: '2026-11-12T11:00:00Z', toRecipients: [{ emailAddress: { address: 'x@y.fr' } }] }
  ];
  const r = envoisPourDossiers([D(), D({ id: '2', contact: 'sans adresse' })], env);
  assert.equal(r.length, 1);
  assert.equal(r[0][1].subject, 'Avenant signé');
  assert.equal(envoisPourDossiers([D({ dernierFait: '2026-11-12' })], env).length, 0, 'déjà noté ce jour-là');
});
