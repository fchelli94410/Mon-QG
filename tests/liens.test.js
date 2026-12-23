// Lien automatique fiche ↔ tâches ↔ relances ↔ mails (17/11) : 80 % et plus = automatique, 50-80 % = question du Coach.
import test from 'node:test';
import assert from 'node:assert/strict';
import { references, noms, profilFiche, scoreLien, meilleureFiche, tacheRegleeParEnvoi, SEUIL_AUTO, SEUIL_COACH } from '../api/_liens.js';
import { relier } from '../api/_souvenirs.js';

const cleerz = profilFiche({ id: 'F-CLEERZ', titre: 'Cleerz Courbevoie : dégâts + contrat 2027', refs: 'Réservation Booking 5012345678 (Salomé Farel), établissement 16123456\nAXA 20123456789',
  dossier: { contact: 'Firmin Avey <firmin@cleerz.example>', fiche: { ou: 'Facture F-1480 réglée', attend: 'Réponse de Firmin' } } });
const suffren = profilFiche({ id: 'F-SUFFREN', titre: 'Suffren 27 : vente, box, clés, diagnostics', refs: 'Orange Pro : n° client 037 005 2920 ; réf. 66L11000000000016897',
  dossier: { contact: 'Sulpice Montrel <sulpice@panda.example>', fiche: {} } });
const fiches = [cleerz, suffren];

test('références : numéros longs (espaces retirés), codes facture, pas les années ni les montants', () => {
  const r = references('Résa 5012345678, client 037 005 2920, facture F-1084892, en 2026, 1 084,64 €'); // inventé
  assert.ok(r.has('5012345678'));
  assert.ok(r.has('0370052920'));
  assert.ok(r.has('f1084892'));
  assert.ok(!r.has('2026'));
  assert.ok(![...r].some((x) => x.startsWith('108464')));
});

test('noms du contact lus dans le champ Contact', () => {
  assert.deepEqual(noms('Firmin Avey <firmin@cleerz.example>'), [['firmin', 'avey']]);
  assert.deepEqual(noms('Katell Lervan (Immo Baltard)'), [['katell', 'lervan']]);
});

test('mail venant de l’adresse du contact : 100 %, lien automatique', () => {
  const m = meilleureFiche({ titre: 'RE: volet roulant', personnes: 'Firmin Avey <firmin@cleerz.example>', texte: 'Bonjour' }, fiches);
  assert.equal(m.fiche_id, 'F-CLEERZ');
  assert.equal(m.score, 1);
  assert.equal(m.mode, 'auto');
});

test('référence commune (n° de réservation) : 90 %, automatique', () => {
  const m = meilleureFiche({ titre: 'Booking : réservation 5012345678', personnes: 'noreply@booking.example', texte: '' }, fiches);
  assert.equal(m.fiche_id, 'F-CLEERZ');
  assert.equal(m.score, 0.9);
  assert.equal(m.mode, 'auto');
});

test('seulement des mots du titre : question du Coach (entre 50 et 80 %)', () => {
  const m = meilleureFiche({ titre: 'Diagnostics Suffren à refaire', personnes: 'inconnu@diag.example', texte: '' }, fiches);
  assert.equal(m.fiche_id, 'F-SUFFREN');
  assert.ok(m.score >= SEUIL_COACH && m.score < SEUIL_AUTO, String(m.score));
  assert.equal(m.mode, 'coach');
});

test('rien en commun : pas de lien', () => {
  assert.equal(meilleureFiche({ titre: 'Promo chaussures', personnes: 'pub@shop.example', texte: 'soldes' }, fiches).mode, null);
});

test('deux fiches à égalité au-dessus de 80 % : doute, question du Coach', () => {
  const a = profilFiche({ id: 'A', titre: 'Sujet A', dossier: { contact: 'x@ex.example' } });
  const b = profilFiche({ id: 'B', titre: 'Sujet B', dossier: { contact: 'x@ex.example' } });
  assert.equal(meilleureFiche({ titre: 'Bonjour', personnes: 'x@ex.example', texte: '' }, [a, b]).mode, 'coach');
});

test('tâche avec « Projet parent » : reliée à sa fiche sans calcul ; tâche sans parent reliée par le nom du contact', () => {
  const lignes = [
    { id: 'notion:t1', source: 'tache', titre: 'Appeler le notaire', texte: '', personnes: '', meta: { parent: 'F-SUFFREN' } },
    { id: 'notion:t2', source: 'tache', titre: 'Mail Firmin Avey, résa 5012345678 / établissement 16123456', texte: '', personnes: '', meta: {} },
    { id: 'notion:t3', source: 'tache', titre: 'Acheter du pain', texte: '', personnes: '', meta: {} }
  ];
  const doutes = relier(lignes, fiches);
  assert.equal(lignes[0].fiche_id, 'F-SUFFREN');
  assert.equal(lignes[1].fiche_id, 'F-CLEERZ');
  assert.ok(lignes[1].lien_score >= SEUIL_AUTO);
  assert.equal(lignes[2].fiche_id, undefined);
  assert.equal(doutes.length, 0);
});

test('17/11 : newsletters — code postal (94410) jamais une référence ; mots du titre seuls = ni lien ni question du Coach', () => {
  assert.ok(!references('Franck Chelli, 94410 Saint-Maurice').has('94410'));
  const pb = profilFiche({ id: 'F-PB', titre: 'Construire le chef de projet product builder', refs: 'github fchelli94410, code 94410' });
  const fam = profilFiche({ id: 'F-FAM', titre: 'famille' });
  const lignes = [
    { id: 'mail:n1', source: 'mail_recu', titre: 'Alex Hugo : faut-il regarder l’épisode ?', texte: 'Désinscription — Franck Chelli 94410 Saint-Maurice', personnes: 'news@tele.example', meta: {} },
    { id: 'mail:n2', source: 'mail_recu', titre: 'Et si vos prochaines vacances étaient en famille ?', texte: 'Promo', personnes: 'promo@voyage.example', meta: {} }
  ];
  assert.equal(relier(lignes, [pb, fam]).length, 0);
  assert.equal(lignes[0].fiche_id, undefined);
});

test('relance reliée par son champ Projet', () => {
  const l = [{ id: 'notion:r1', source: 'relance', titre: 'Résiliation box Orange : recommandé', texte: '', personnes: '', meta: { projet: 'Suffren' } }];
  relier(l, fiches);
  assert.equal(l[0].fiche_id, 'F-SUFFREN');
});

// ---------- Mail envoyé par Franck -> tâche cochée ----------
const envoiFirmin = { subject: 'RE: Réservation 5012345678', texte: 'Bonjour Firmin, voici mes réponses.', conversationId: 'CONV-X', sentDateTime: '2026-11-17T09:00:00Z',
  toRecipients: [{ emailAddress: { name: 'Firmin Avey', address: 'firmin@cleerz.example' } }] };

test('cas Firmin Avey : mail envoyé -> la tâche « Mail Firmin Avey, résa … » est réglée (90 %)', () => {
  const r = tacheRegleeParEnvoi({ titre: 'Mail Firmin Avey, résa 5012345678 / établissement 16123456', cree: '2026-11-12T08:00:00Z' }, envoiFirmin);
  assert.ok(r.score >= SEUIL_AUTO, JSON.stringify(r));
  assert.equal(r.score, 0.9);
});

test('réponse dans la conversation du mail de la tâche : 100 %', () => {
  assert.equal(tacheRegleeParEnvoi({ titre: 'Voir la facture', conv: 'CONV-X', cree: '2026-11-10T00:00:00Z' }, envoiFirmin).score, 1);
});

test('tâche qui n’est pas un mail, ou créée après l’envoi : jamais cochée', () => {
  assert.equal(tacheRegleeParEnvoi({ titre: 'Appeler Firmin Avey', cree: '2026-11-10T00:00:00Z' }, envoiFirmin).score, 0);
  assert.equal(tacheRegleeParEnvoi({ titre: 'Mail Firmin Avey', cree: '2026-11-18T00:00:00Z' }, envoiFirmin).score, 0);
});

test('seulement une référence commune : question du Coach, pas cochée seule', () => {
  const r = tacheRegleeParEnvoi({ titre: 'Répondre sur la résa 5012345678', cree: '2026-11-10T00:00:00Z' }, { ...envoiFirmin, toRecipients: [{ emailAddress: { name: 'Service Booking', address: 'x@booking.example' } }] });
  assert.ok(r.score >= SEUIL_COACH && r.score < SEUIL_AUTO);
});

test('autre destinataire, aucune référence : rien', () => {
  assert.equal(tacheRegleeParEnvoi({ titre: 'Mail Firmin Avey', cree: '2026-11-10T00:00:00Z' }, { ...envoiFirmin, subject: 'Bonjour', texte: '', conversationId: 'Y', toRecipients: [{ emailAddress: { name: 'Katell Lervan', address: 'k@baltard.example' } }] }).score, 0);
});

test('score d’un mail par mots du titre plafonné à 75 % (jamais automatique sur les seuls mots)', () => {
  const r = scoreLien({ titre: 'Suffren vente diagnostics clés box', personnes: '', texte: '' }, suffren);
  assert.equal(r.score, 0.75);
});

// 18/11 cas DNI espagnol : Outlook a rangé la réponse dans une autre conversation, titre de tâche « Vérifie… »
const tacheDni = { titre: 'Vérifie tes documents pour le suivi du DNI espagnol (. Con.)', cree: '2026-11-17T09:00:00Z', conv: 'CONV-A',
  detail: 'Mail de . Con. Paris. Documentación : « RE: Documento de identidad español: estado del expediente »',
  mail_objet: 'RE: Documento de identidad español: estado del expediente', mail_de: 'cog.paris.doc@maec.es' };
const envoiDni = { subject: 'RE: Documento de identidad español: estado del expediente', texte: 'Buenos días', conversationId: 'CONV-B', sentDateTime: '2026-11-18T01:40:00Z',
  toRecipients: [{ emailAddress: { name: 'Con. Paris. Documentación', address: 'COG.paris.doc@maec.es' } }] };

test('cas DNI : réponse au même objet et à la même personne, autre conversation -> cochée (95 %)', () => {
  const r = tacheRegleeParEnvoi(tacheDni, envoiDni);
  assert.equal(r.score, 0.95, JSON.stringify(r));
});

test('même objet mais envoyé à quelqu’un d’autre : rien de coché', () => {
  const r = tacheRegleeParEnvoi(tacheDni, { ...envoiDni, toRecipients: [{ emailAddress: { name: 'Autre', address: 'autre@exemple.fr' } }] });
  assert.ok(r.score < SEUIL_AUTO);
});

test('objet lu dans le détail si le mail n’est pas dans l’index : question du Coach seulement', () => {
  const { mail_objet, mail_de, ...sansIndex } = tacheDni;
  const r = tacheRegleeParEnvoi(sansIndex, envoiDni);
  assert.ok(r.score >= SEUIL_COACH && r.score < SEUIL_AUTO, JSON.stringify(r));
});

test('« TR: » ou « RE: RE: » devant l’objet ne change rien ; un objet trop court ne compte pas', () => {
  assert.equal(tacheRegleeParEnvoi(tacheDni, { ...envoiDni, subject: 'RE: RE: Documento de identidad español: estado del expediente' }).score, 0.95);
  assert.equal(tacheRegleeParEnvoi({ ...tacheDni, mail_objet: 'RE: Info', titre: 'Voir' }, { ...envoiDni, subject: 'Info' }).score, 0);
});
