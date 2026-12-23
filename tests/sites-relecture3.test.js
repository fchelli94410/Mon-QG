// 3e relecture du 07/12 (fiches des sites) : un test par point (M1, M2, M4, M5, F3).
import test from 'node:test';
import assert from 'node:assert/strict';
import { configLue } from './aide-reglages-prives.js'; // identifiants posés depuis le jeu privé (lot 72g)
import { readFileSync } from 'node:fs';
import { ajouterSite, tableauSites, extractionWord, controlerMail, masquerLibelle, expediteurDuSite, listeDeDepart } from '../api/_sites.js';
import { controlerEnregistrement, DOUTE } from '../api/_verite.js';

const LE = '2026-12-07T08:00:00.000Z';
const src = { type: 'mail', id: 'AAFAUX123', de: 'facture@banque-fausse.invalid', a: 'fchelli@altedis.com', recu_le: '2026-11-23', objet: 'Votre facture de novembre', nature: 'facture' };
const bon = { valeur: 'fchelli@altedis.com', source: src, date: '2026-12-07', methode: 'destinataire du mail reçu' };
const err = (r) => /** @type {any} */ (r).erreur || '';

test('M1 : objet du mail = nature déclarée ; RE/TR/FW/Fwd n’importe où refusés ; envois en masse et domaines de Franck refusés', () => {
  assert.ok('enregistrement' in controlerMail(bon));
  // l'objet doit dire la nature déclarée
  assert.match(err(controlerMail({ ...bon, source: { ...src, objet: 'Découvrez nos offres d’été' } })), /ne dit pas « facture »/);
  assert.match(err(controlerMail({ ...bon, source: { ...src, nature: 'relevé', objet: 'Votre facture' } })), /ne dit pas « relevé »/);
  assert.ok('enregistrement' in controlerMail({ ...bon, source: { ...src, nature: 'reçu', objet: 'Your receipt from Faux' } }));
  // réponse ou transfert, même au milieu de l'objet
  for (const objet of ['RE: Votre facture', 'Votre facture (RE: question)', 'Info TR: Votre facture', 'Facture FW: novembre', 'Votre facture - Fwd: copie']) {
    assert.match(err(controlerMail({ ...bon, source: { ...src, objet } })), /transféré/, objet);
  }
  // envoi en masse : infos., e., email., mk-…
  for (const de of ['contact@infos.saurclient.fr', 'lcl@e.lcl.fr', 'nepasrepondre@email.francetravail.fr', 'abritel@mk-abritel.fr', 'promo@mk.abritel.fr']) {
    assert.match(err(controlerMail({ ...bon, source: { ...src, de } })), /publicité ou envoi en masse/, de);
  }
  // domaines de Franck : ne prouvent rien sur le service
  for (const de of ['fc@saintam.fr', 'fchelli@altedis.com', 'cf@fci-consulting.fr']) {
    assert.match(err(controlerMail({ ...bon, source: { ...src, de } })), /domaine de Franck/, de);
  }
});

test('M1 : expéditeur du site sans nom de ville ni « saint » ; exclusions du relevé reprises (freenow, orangebank, ubereats, aws, edf)', () => {
  // ville et « saint » ne relient plus un expéditeur au site
  assert.equal(expediteurDuSite('compta@saint-gobain.invalid', { site: 'Bail Saint-Maurice', connexion: 'https://immo-bail.invalid/' }), false);
  assert.equal(expediteurDuSite('facture@paris-mairie.invalid', { site: 'Parking Paris', connexion: 'https://parking-zen.invalid/' }), false);
  assert.equal(expediteurDuSite('mairie@arles.invalid', { site: 'OHM Arles', connexion: 'https://ohm-energie.com/' }), false);
  // exclusions
  for (const [de, site, connexion] of [['noreply@free-now.com', 'Free', 'https://subscribe.free.fr/'], ['info@freenow.com', 'Free', 'https://subscribe.free.fr/'],
    ['client@orangebank.fr', 'Orange', 'https://orange.fr/'], ['noreply@ubereats.com', 'Uber', 'https://auth.uber.com/'],
    ['no-reply@aws.amazon.com', 'Amazon', 'https://www.amazon.fr/'], ['facture@edf.fr', 'Saur', 'https://www.saurclient.fr/']]) {
    assert.equal(expediteurDuSite(de, { site, connexion }), false, `${de} ≠ ${site}`);
  }
  // le vrai service reste reconnu
  assert.equal(expediteurDuSite('facture@free.fr', { site: 'Free', connexion: 'https://subscribe.free.fr/' }), true);
  assert.equal(expediteurDuSite('noreply@uber.com', { site: 'Uber', connexion: 'https://auth.uber.com/' }), true);
});

test('M2 : mots de doute ajoutés, champ inconnu refusé, source « site » = adresse lue', () => {
  const site = { type: 'site', site: 'https://banque-fausse.invalid/aide', lu_le: '2026-12-07' };
  const e = { valeur: 'https://banque-fausse.invalid/connexion', source: site, date: '2026-12-07', methode: 'lu sur la page d’aide' };
  assert.ok('enregistrement' in controlerEnregistrement(e));
  for (const mot of ['présumée', 'déduite', 'devinée', 'non vérifié', 'pas vérifiée', 'à contrôler', 'converti', 'ajouté', 'modifiée', 'non lue']) {
    assert.ok('erreur' in controlerEnregistrement({ ...e, methode: `adresse ${mot}` }), mot);
    assert.match(mot.normalize('NFD').replace(/[̀-ͯ]/g, ''), DOUTE, mot);
  }
  for (const k of ['commentaire', 'note', 'raison']) assert.match(err(controlerEnregistrement({ ...e, [k]: 'x' })), /champ inconnu/, k);
  // source « site » : la valeur doit être l'adresse lue (même site), ou l'adresse_lue notée
  assert.match(err(controlerEnregistrement({ ...e, valeur: 'https://autre-site.invalid/login' })), /adresse/);
  assert.ok('enregistrement' in controlerEnregistrement({ ...e, valeur: 'https://autre-site.invalid/login', source: { ...site, adresse_lue: 'https://autre-site.invalid/login' } }));
  assert.ok('enregistrement' in controlerEnregistrement({ ...e, valeur: 'Code SMS', methode: 'lu sur la page d’aide' }), 'une autre valeur qu’une adresse, lue sur la page, reste admise');
});

test('M4 : paiement masqué à la saisie ET à l’envoi à l’écran (tableau, extraction Word)', () => {
  for (const [paiement, attendu] of [['IBAN FR7630006000011234567890189', 'IBAN FR•• •••• 0189'], ['Bunq 4970101234567893', 'Bunq •••• 7893']]) {
    const r = /** @type {any} */ (ajouterSite([], { site: 'Faux Site', module: 'fci', paiement }, LE));
    assert.ok(!('erreur' in r), JSON.stringify(r));
    assert.equal(r.site.paiement, attendu, 'masqué dès la saisie');
    // fiche déjà en base avec la valeur entière (avant la règle) : masquée à l'envoi
    const brut = { ...r.site, paiement, sources: { paiement: { valeur: paiement } } };
    const l = tableauSites([brut], {}, '2026-12-07')[0];
    assert.equal(l.paiement, attendu); assert.equal(l.sources.paiement.valeur, attendu);
    assert.doesNotMatch(JSON.stringify(l), /4970101234567893|FR7630006000011234567890189/);
    assert.doesNotMatch(JSON.stringify(extractionWord([brut], {})), /4970101234567893|FR7630006000011234567890189/);
  }
});

test('M5 : règle générale de l’IBAN (2 lettres, 2 chiffres, 11 à 30 caractères) : 4 derniers seulement', () => {
  assert.equal(masquerLibelle('NL12BUNQ2061234567'), 'NL•• •••• 4567');
  assert.equal(masquerLibelle('FR76 3000 ….. 7890 189'), '…0189');
  assert.equal(masquerLibelle('Compte NL12 BUNQ 2061 2345 67 perso'), 'Compte NL•• •••• 4567 perso');
  assert.equal(masquerLibelle(masquerLibelle('NL12BUNQ2061234567')), 'NL•• •••• 4567');
  assert.equal(masquerLibelle('PRLV FREE TELECOM 2026 11'), 'PRLV FREE TELECOM 2026 11');
});

test('F3 : N26, Booking, OpenAI : alertes de nos essais du 07/12 ou message sans lien = plus de preuve', () => {
  const dep = configLue('sites-depart.json').sites;
  for (const [n, raison] of [[22, /appli/], [9, /essais du robot/], [34, /essais du robot/], [25, /essais du robot/], [5, /envoi en masse/], [18, /envoi en masse/], [29, /envoi en masse/]]) {
    const x = dep.find((s) => s.n === n);
    assert.equal(x.mail, undefined, `n° ${n}`); assert.match(x.mail_vide, raison, `n° ${n}`);
  }
  // une alerte de connexion reçue depuis le 06/12 est refusée par la règle elle-même
  const alerte = { ...bon, source: { ...src, nature: 'alerte de connexion', objet: 'Nouvelle connexion à votre compte', recu_le: '2026-12-07' } };
  assert.match(err(controlerMail(alerte)), /essais du robot/);
  assert.ok('enregistrement' in controlerMail({ ...alerte, source: { ...alerte.source, recu_le: '2026-11-20' } }));
  // à l'écran : aucune de ces cases n'est verte
  const { liste } = listeDeDepart();
  for (const nom of ['N26', 'Booking', 'OpenAI']) {
    const s = liste.find((x) => x.site.startsWith(nom));
    assert.ok(s, nom); assert.equal(s.mail, undefined, nom);
    assert.equal(tableauSites([s], {}, '2026-12-07')[0].surete.mail.sure, false, nom);
  }
});
