// TAC1 (plan de tests § 4.2) : un mail ne crée une tâche que s'il vient d'une vraie personne.
// 20 mails inventés : noreply, notification, lien de désabonnement, robot connu des réglages, vraies personnes → 20 bons.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { expediteurPersonne } from '../api/_mailtache.js';

const mail = (id, address, entetes = []) => ({ id, from: { emailAddress: { address, name: address.split('@')[0] } }, internetMessageHeaders: entetes });
const DESABO = [{ name: 'List-Unsubscribe', value: '<mailto:stop@lettre.exemple.fr>' }];
const ROBOTS = ['robot@factures.exemple.fr', '@alertes-banque.exemple.com']; // « robots connus » inventés (réglages)

const CAS = [
  // machines → jamais de tâche
  [mail('m1', 'noreply@boutique.exemple.fr'), false],
  [mail('m2', 'no-reply@compte.exemple.com'), false],
  [mail('m3', 'ne-pas-repondre@impots.exemple.fr'), false],
  [mail('m4', 'donotreply@livraison.exemple.com'), false],
  [mail('m5', 'notification@reseau.exemple.com'), false],
  [mail('m6', 'notifications@code.exemple.com'), false],
  [mail('m7', 'mailer-daemon@serveur.exemple.fr'), false],
  [mail('m8', 'contact@lettre.exemple.fr', DESABO), false],
  [mail('m9', 'actus@magasin.exemple.fr', [{ name: 'Precedence', value: 'bulk' }]), false],
  [mail('m10', 'robot@factures.exemple.fr'), false],
  [mail('m11', 'avis@alertes-banque.exemple.com'), false],
  [mail('m12', 'newsletter@club.exemple.fr'), false],
  [mail('m13', 'no_reply.compte@service.exemple.com'), false],
  [mail('m14', ''), false],
  // vraies personnes → tâche
  [mail('p1', 'paul.martin@cabinet.exemple.fr'), true],
  [mail('p2', 'claire@atelier.exemple.com'), true],
  [mail('p3', 'j.durand@mairie.exemple.fr'), true],
  [mail('p4', 'sophie.leroy@agence.exemple.fr', [{ name: 'Received', value: 'x' }]), true],
  [mail('p5', 'contact@plombier.exemple.fr'), true], // petite entreprise : une personne répond
  [mail('p6', 'marc@factures.exemple.fr'), true] // même domaine qu'un robot connu, mais pas la même adresse
];

test('TAC1 : 20 mails inventés → tâche seulement pour une vraie personne (20 bons)', () => {
  assert.equal(CAS.length, 20);
  const faux = CAS.filter(([m, attendu]) => expediteurPersonne(m, { robots: ROBOTS }) !== attendu).map(([m]) => m.from.emailAddress.address);
  assert.deepEqual(faux, []);
});

test('TAC1 : un mail repéré « envoi en masse » par le tri (lien de désabonnement lu à part) ne fait pas de tâche', () => {
  assert.equal(expediteurPersonne(mail('x1', 'paul.martin@cabinet.exemple.fr'), { masse: new Set(['x1']), robots: [] }), false);
  assert.equal(expediteurPersonne(mail('x2', 'paul.martin@cabinet.exemple.fr'), { masse: new Set(['x1']), robots: [] }), true);
});

test('TAC1 : la liste des robots connus est dans les réglages (config/organisation.json, exemple vide), et le tri la vérifie avant la tâche', () => {
  const org = JSON.parse(readFileSync(new URL('../config/organisation.json', import.meta.url), 'utf8'));
  const ex = JSON.parse(readFileSync(new URL('../config/organisation.exemple.json', import.meta.url), 'utf8'));
  assert.ok(Array.isArray(org.expediteursRobots));
  assert.deepEqual(ex.expediteursRobots, []);
  const tri = readFileSync(new URL('../api/_tri.js', import.meta.url), 'utf8');
  const i = tri.indexOf('!expediteurPersonne(m, { masse })'), j = tri.indexOf('await tacheDuMail(m, x.question');
  assert.ok(i > 0 && i < j, 'le contrôle passe avant la création de la tâche');
});
