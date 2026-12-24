// Mails (10/11) : rangement de nuit, limite des 25, liste « À lire », apprentissage par le drapeau.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creerMonde, installer, JOURNAL, LISTE, RELANCES } from './faux.js';
import { MOI } from './aide-adresses.js';

process.env.NOTION_TOKEN = 'faux'; process.env.APP_PASSWORD = 'mdp';
process.env.NOTION_DATA_SOURCE_ID = LISTE; process.env.NOTION_RELANCES_ID = RELANCES; process.env.NOTION_JOURNAL_ID = JOURNAL;
const M = creerMonde(); installer(M);
const { resteDansBoite, aClasserCePassage, consigneTri, apprendreImportant, importantsAppris } = await import('../api/_tri.js');
const { mailsALire } = await import('../api/home.js');

const H = 3600000, now = Date.now();
const mail = (o = {}) => ({ id: o.id || 'm', receivedDateTime: new Date(now - (o.age || 5) * H).toISOString(), isRead: !!o.lu, flag: o.flag ? { flagStatus: o.flag } : { flagStatus: 'notFlagged' },
  from: { emailAddress: { address: o.de || 'jean.dupont@exemple.fr' } }, conversationId: o.conv || 'c1', internetMessageHeaders: [] });

// 16/11 22 h 15 (décision de Franck) : la boîte de réception se range vite, lus ou non, drapeau ou non ;
// l'appli garde la liste. Restent seulement : moins de 30 min, ou pas encore lus par le tri (IA).
test('rangement : tout part dès que le tri l’a lu et qu’il a plus de 30 min, sauf un mail qui attend une réponse (drapeau)', () => {
  const classe = new Date(now).toISOString();
  for (const o of [{ lu: false }, { lu: true }, { flag: 'complete' }, { de: 'no-reply@banque.fr' }])
    assert.equal(resteDansBoite({ ...mail(o), categories: ['Tâche Mon QG'] }, { debut: now, classeJusqua: classe }), false, JSON.stringify(o));
  assert.equal(resteDansBoite(mail({ flag: 'flagged', age: 200 }), { debut: now, classeJusqua: classe }), true, 'drapeau : reste dans la boîte (16/11 22 h 30)');
});

test('rangement : moins de 10 min, ou pas encore lu par le tri : reste', () => {
  assert.equal(resteDansBoite(mail({ age: 0.1 }), { debut: now, classeJusqua: new Date(now).toISOString() }), true);
  assert.equal(resteDansBoite(mail({ age: 0.2 }), { debut: now, classeJusqua: new Date(now).toISOString() }), false, '28/11 : 12 min, il peut partir');
  assert.equal(resteDansBoite(mail({ age: 5 }), { debut: now, classeJusqua: new Date(now - 6 * H).toISOString() }), true, 'reçu après le dernier mail lu par le tri');
  assert.equal(resteDansBoite(mail({ age: 5 }), { debut: now, classeJusqua: null }), true, 'tri jamais passé : rien ne bouge');
});

test('limite des 25 : les plus anciens d’abord, la suite au passage suivant, aucun perdu', () => {
  const boite = Array.from({ length: 40 }, (_, i) => mail({ id: 'm' + i, age: i + 1 })); // m0 = le plus récent
  let depuis = new Date(now - 100 * H), vus = [];
  for (let passage = 0; passage < 3; passage++) {
    const lot = aClasserCePassage(boite, depuis);
    if (!lot.length) break;
    vus.push(...lot.map((m) => m.id));
    depuis = new Date(lot[lot.length - 1].receivedDateTime); // comme classeJusqua
  }
  assert.equal(vus.length, 40);
  assert.equal(new Set(vus).size, 40);
  assert.equal(vus[0], 'm39', 'le plus ancien en premier');
});

test('Infos mails : lus ou non, sans drapeau, quel que soit le dossier (16/11 22 h 30 : Franck efface lui-même)', () => {
  const brut = [
    { id: 'a', lu: false, dossier: 'INBOX', de: 'Dr Martin', sujet: 'Résultats' },
    { id: 'b', lu: true, dossier: 'INBOX', de: 'X', sujet: 'lu' },
    { id: 'c', lu: false, dossier: 'IMMO', de: 'Y', sujet: 'rangé ailleurs' },
    { id: 'd', lu: false, dossier: 'INBOX', de: 'Z', sujet: 'avec drapeau' }
  ];
  assert.deepEqual(mailsALire(brut, new Set(['d'])).map((m) => m.id), ['a', 'b', 'c']);
});

test('consigne du tri : les expéditeurs appris passent avant tout', () => {
  assert.ok(!consigneTri([]).includes('jugés importants'));
  const c = consigneTri(['dr.martin@clinique.fr']);
  assert.match(c, /jugés importants.*dr\.martin@clinique\.fr/s);
  assert.ok(c.indexOf('dr.martin') < c.indexOf('Réponds UNIQUEMENT'));
});

test('apprentissage : un drapeau sur un mail « À lire » note l’expéditeur une seule fois ; jamais Franck lui-même', async () => {
  assert.deepEqual(await importantsAppris(), []);
  await apprendreImportant('Dr.Martin@Clinique.fr', 'Résultats');
  await apprendreImportant('dr.martin@clinique.fr', 'Autre');
  assert.deepEqual(await importantsAppris(), ['dr.martin@clinique.fr']);
  const r = await apprendreImportant(MOI, 'moi');
  assert.equal(r.ok, false);
  const regles = [...M.pages.values()].filter((p) => p.parent.data_source_id === JOURNAL && p.properties.Type.select.name === 'Règle');
  assert.equal(regles.length, 1);
});

// 16/11 (flux Mails, étape 1) : journal de bord, une ligne par mail traité (reçu, rangé, reste à faire)
test('journal : ligne « Mail traité » courte, sans « RE : », avec la date de réception', async () => {
  const { ligneMailTraite } = await import('../api/home.js');
  const l = ligneMailTraite({ de: 'GUIMARD Ernestine', sujet: 'RE: TR: Prévoyance - baisse', recu: '2026-11-16T10:48:00Z' });
  assert.equal(l.titre, 'Mail traité : GUIMARD Ernestine · Prévoyance - baisse');
  assert.match(l.resume, /^Reçu le 16\/11 à 11:48\. /);
  assert.match(l.resume, /Reste à faire : rien\.$/);
  assert.equal(ligneMailTraite({}).titre, 'Mail traité : Mail');
});

// 16/11 23 h (décision de Franck) : le mail à traiter devient une tâche ; titre = l'action, avec qui si elle ne le dit pas
test('tâche du mail : titre court = action + qui', async () => {
  const { titreTacheMail } = await import('../api/_mailtache.js');
  assert.equal(titreTacheMail('Signe l’avenant prévoyance.', 'GUIMARD Ernestine', 'RE: Prévoyance'), 'Signe l’avenant prévoyance (GUIMARD Ernestine)');
  assert.equal(titreTacheMail('Réponds à Cosimo pour le technicien', 'Cosimo Barbacelli', 'x'), 'Réponds à Cosimo pour le technicien');
  assert.equal(titreTacheMail('', 'Banque', 'TR: Relevé'), 'Traiter le mail « Relevé » (Banque)');
  // C150 : 120 au plus, jamais coupé en plein mot, guillemet refermé, nom gardé
  assert.equal(titreTacheMail('', 'compta@exemple.fr', 'CABINET EXEMPLE - Facture n°001 à la date du 10/12/2026 pour SOCIETE'), 'Traiter le mail « CABINET EXEMPLE - Facture n°001 à la date du 10/12/2026 pour SOCIETE » (compta@exemple.fr)');
  const long = titreTacheMail('', 'Paul Martin', 'baisse au premier janvier et reprise des cotisations '.repeat(4));
  assert.ok(long.length <= 120 && long.length > 100, long);
  assert.match(long, /(baisse|au|premier|janvier|et|reprise|des|cotisations)… » \(Paul Martin\)$/);
  assert.ok(titreTacheMail('x'.repeat(300), 'A', 's').length <= 120);
});

// 16/11 23 h (demande de Franck) : chaque ligne du journal des mails dit ce que Claude en a fait
test('journal des mails : pièce jointe rangée (par la clé du mail ou par le sujet) + dossier Outlook', async () => {
  const { ceQuiAEteFait } = await import('../api/home.js');
  const { cleCourte, liensVersTexte, texteVersLiens } = await import('../api/_mailtache.js');
  const carte = texteVersLiens(liensVersTexte([{ mid: 'AAMk-un', chemin: '01 - Immobilier/11.LMNP/LMNP26/Arles/2026-11-16 - Facture.pdf' }]));
  assert.equal(Object.keys(carte)[0], cleCourte('AAMk-un'));
  assert.equal(ceQuiAEteFait({ id: 'AAMk-un', sujet: 'x', rangeDans: 'Immobilier' }, carte, []), 'Pièce jointe rangée : LMNP26/Arles/2026-11-16 - Facture.pdf · Mail rangé dans Immobilier');
  const anciens = ['OneDrive/04 - Quotidien/Pièces jointes reçues/2026-11/2026-11-16 - CLAIRE EXEMPLE - RE- Prêt 07000001 - attestation des inté (attestation).pdf'];
  assert.match(ceQuiAEteFait({ id: 'autre', sujet: 'RE: Prêt 07000001 - attestation des intérêts payés en 2025', rangeDans: 'Archive' }, {}, anciens), /^Pièce jointe rangée : Pièces jointes reçues\/2026-11\/.*· Mail rangé dans Archive$/);
  assert.equal(ceQuiAEteFait({ id: 'x', sujet: 'Bonjour', rangeDans: '' }, {}, anciens), '');
});

test('journal des mails : facture renommée retrouvée par son numéro', async () => {
  const { ceQuiAEteFait } = await import('../api/home.js');
  const pj = ['OneDrive/02 - Activités Professionnelles/21.FCI/214 - Factures fournisseurs et frais/FRAIS 2026/1126/2026-11-16 - Facture Fideliance 00406529 - FCI.pdf'];
  assert.equal(ceQuiAEteFait({ id: 'f', sujet: 'FIDELIANCE SERRIS - Facture n°00406529 à la date du 13/11/2026 pour FCI', rangeDans: '' }, {}, pj), 'Pièce jointe rangée : FRAIS 2026/1126/2026-11-16 - Facture Fideliance 00406529 - FCI.pdf');
});

test('journal des mails : facture rangée seulement dans « Pièces jointes reçues » = doute, question à Franck', async () => {
  const { douteFacture } = await import('../api/home.js');
  assert.equal(douteFacture({ sujet: 'Votre facture de novembre' }, 'Pièce jointe rangée : Pièces jointes reçues/2026-11/2026-11-16 - x.pdf'), true);
  assert.equal(douteFacture({ sujet: 'FIDELIANCE - Facture n°00406529' }, 'Pièce jointe rangée : FRAIS 2026/1126/x.pdf'), false, 'rangée au bon endroit');
  assert.equal(douteFacture({ sujet: 'Invitation CCI' }, 'Pièce jointe rangée : Pièces jointes reçues/2026-11/programme.pdf'), false, 'pas une facture');
});

// AGE2 (08/12, G42 ; PO12 : remplace l'ancien rappel « veille 20 h / 3 h avant ») : un seul rappel, 1 h avant, matin ou après-midi
test('rendez-vous : un seul rappel, 1 h avant (AGE2)', async () => {
  const { rappelPour } = await import('../api/_rappels.js');
  assert.equal(rappelPour('2026-11-17T08:30:00Z'), 60, 'dentiste 9 h 30 (Paris) : 1 h avant');
  assert.equal(rappelPour('2026-11-17T13:00:00Z'), 60, '14 h : 1 h avant');
  assert.equal(rappelPour('2026-07-01T06:00:00Z'), 60, 'été : 1 h avant');
});

test('Avis « nouveau document disponible » (AG2R) : pas de tâche ; l’attestation fiscale, si', async () => {
  const { estConnexion } = await import('../api/_tri.js');
  const m = (subject) => ({ subject, from: { emailAddress: { address: 'ag2rlamondiale@ag2rlamondiale.fr', name: 'AG2R LA MONDIALE' } } });
  assert.equal(estConnexion(m('Un nouveau document « Avis d\'echeance » est disponible dans votre espace')), true);
  assert.equal(estConnexion(m('Un nouveau document « Attestation fiscale » est disponible dans votre espace')), false);
  assert.equal(estConnexion(m('Relevé de gérance')), false);
});

test('C150 : deuxième mail au même objet long (ou différent seulement à la fin) : il a quand même sa tâche, jour lisible', async () => {
  const { tacheDuMail } = await import('../api/_mailtache.js');
  const Q = await import('../api/_coeur/claude.js'), { baseMemoire } = await import('../api/_coeur/base.js'), { imposerCopie } = await import('../api/_coeur/copieNotion.js');
  imposerCopie(false);
  try {
    const debut = 'Relance concernant la facture de régularisation des charges de copropriété du lot';
    for (const [a, b] of [[debut, debut], [debut + ' principal et annexes', debut + ' principal et annexes'], [debut + ' principal, appartement nord', debut + ' principal, appartement sud']]) {
      const base = baseMemoire({});
      Q.brancherBase(base);
      for (const [id, s, j] of [['a'.repeat(30), a, '14'], ['b'.repeat(30), b, '15']]) await tacheDuMail({ id, subject: s, receivedDateTime: `2026-12-${j}T08:00:00Z`, from: { emailAddress: { name: 'Paul Martin', address: 'paul@exemple.fr' } } }, '');
      const l = await base.lire('qg_taches');
      assert.equal(l.length, 2);
      assert.match(l[1].titre, /» \(Paul Martin\) \(mail du 15\/12\)$/);
      assert.ok(l.every((t) => t.titre.length <= 120));
    }
  } finally { imposerCopie(null); Q.brancherBase(null); }
});
