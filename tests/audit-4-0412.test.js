// Audit 4 du 04/12/2026 : quatre familles de fautes, un test par famille (scripts de preuve de l'audit transformés en tests).
//  A. période d'un papier : année du nom mélangée au mois / trimestre de la date ; exception « année de l'événement » trop large ;
//  B. lecture des mails de demande : années de la déclaration, montants, signatures, faux en-têtes de citation ;
//  C. LMNP : un achat « déjà compté » d'une année passée entrait encore dans les acquisitions et la 2033-C ;
//  D. déficit foncier : les loyers s'imputent d'abord sur les intérêts (CGI art. 156, I, 3°).
// Fonctions pures, aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MOI } from './aide-adresses.js';
const L = await import('../api/_lmnp.js');
const G = await import('../api/_gestion.js');
const P = await import('../api/_perso.js');
const { nomDoc } = await import('../api/_boite.js');
const { BIENS, cases, periodeDuDocument, dateDuNom, anneesDemandees, fichierCouvreCase, calculerChiffres, liasseLMNP } = L;
const { SOCIETES, demandeDe, casesGestion, texteEcrit, sansSignature } = G;

const dl = (b, d) => BIENS.find((x) => x.id === b).docs.find((x) => x.id === d);
const dg = (s, g, d) => SOCIETES[s].groupes.find((x) => x.id === g).docs.find((x) => x.id === d);
const f1 = (nom) => [{ id: 'abcd' + nom.length, nom, lien: 'l', dossier: 'x' }];
const ok = (cs) => cs.filter((c) => c.etat === 'ok').map((c) => c.periode);

// ---------- A : période d'un papier ----------
test('A (G1) : relevé « décembre 2026 » reçu en janvier 2027 = décembre 2026, jamais janvier 2026', () => {
  const essais = [
    [dl('banques', 'bred'), '2027-01-05 - BRED - Relevé de compte décembre 2026 - Saint-Maurice.pdf', false],
    [dg('fci', 'banque', 'releve'), '2027-01-03 - Qonto - Relevé de compte décembre 2026 - FCI.pdf', true],
    [dl('saintmaurice', 'booking'), '2027-01-04 - Booking - Commission décembre 2026 - 84,10 € - Saint-Maurice.pdf', false],
    [dg('fci', 'frais', 'free'), '2027-01-02 - Free - Facture box décembre 2026 - 29,99 € - FCI.pdf', true],
    [dl('banques', 'bred'), '2027-01-05 - BRED - Relevé 12/2026 - Saint-Maurice.pdf', false]
  ];
  for (const [doc, nom, gestion] of essais) {
    assert.deepEqual(periodeDuDocument(nom, dateDuNom(nom), doc, 'nom'), { annee: 2026, mois: 12 }, nom);
    const cs = gestion ? casesGestion(doc, f1(nom), 2026, '2027-02-20') : cases(doc, f1(nom), 2026, '2027-02-20');
    assert.deepEqual(ok(cs), ['2026-12'], nom);
  }
  // sans année dans le nom : règle de la date (année ET mois), inchangée
  const sans = '2027-01-05 - Banque - Relevé de compte décembre.pdf';
  assert.deepEqual(periodeDuDocument(sans, dateDuNom(sans), { freq: 'mois', jour: 5 }, 'nom'), { annee: 2027, mois: 1 });
  // D94 (13/12/2026) : relevé BRED envoyé début du mois suivant (moisSuivant) : daté du 05/01/2027 = décembre 2026
  const bred = '2027-01-05 - BRED - Relevé de compte décembre - Saint-Maurice.pdf';
  assert.deepEqual(periodeDuDocument(bred, dateDuNom(bred), dl('banques', 'bred'), 'nom'), { annee: 2026, mois: 12 });
  // année citée sans mois à côté : la date seule, jamais { année du nom, mois de la date }
  assert.deepEqual(periodeDuDocument('2026-01-10 - Syndic - Relevé 2025.pdf', { an: 2026, mois: 1, jour: 10 }, { freq: 'mois' }), { annee: 2026, mois: 1 });
  // un numéro de pièce n'est pas un mois cité
  assert.deepEqual(periodeDuDocument('2026-01 - CBV Cleerz Facture FAC-2026-02-623 (janvier).pdf', { an: 2026, mois: 1, jour: null }, { freq: 'mois' }), { annee: 2026, mois: 1 });
});

test('A (G1) : appel de fonds « 1er trimestre 2027 » daté de décembre 2026 = 2027-T1', () => {
  const nom = '2026-12-15 - YS Immobilier - Appel de fonds 1er trimestre 2027 - 1980,40 € - Le Havre.pdf';
  const copro = dl('lehavre', 'copro');
  assert.deepEqual(ok(cases(copro, f1(nom), 2027, '2027-12-31')), ['2027-T1']);
  assert.deepEqual(ok(cases(copro, f1(nom), 2026, '2027-12-31')), []);
  for (const [n, q] of [['T3 2026', 3], ['2e trimestre 2026', 2], ['troisième trimestre 2026', 3], ['4ème trimestre 2026', 4], ['premier trimestre 2026', 1]]) {
    assert.deepEqual(periodeDuDocument(`2025-12-20 - Appel ${n}.pdf`, { an: 2025, mois: 12, jour: 20 }, { freq: 'trimestre' }), { annee: 2026, trimestre: q }, n);
  }
  // année citée sans trimestre : date seule (année ET trimestre)
  assert.deepEqual(periodeDuDocument('2026-12-15 - Appel de fonds 2027.pdf', { an: 2026, mois: 12, jour: 15 }, { freq: 'trimestre' }), { annee: 2026, trimestre: 4 });
});

test('A (M4) : « Acompte IS 2027 n°1 » est de l’exercice 2027 ; l’exception « année de l’événement » reste pour le PV d’AGO et le greffe', () => {
  const is = dg('chelsy', 'comptes', 'is');
  for (const [jour, objet] of [['2027-03-15', 'Acompte IS 2027 n°1'], ['2027-06-15', 'Acompte IS 2027 n°2']]) {
    const nom = nomDoc({ jour, emetteur: 'DGFiP', objet, montant: '1250.00', entite: 'Chelsy Invest', ext: '.pdf' });
    assert.equal(periodeDuDocument(nom, dateDuNom(nom), { ...is, freq: 'an', exerciceVu: true }, 'nom').annee, 2027, nom);
    assert.equal(casesGestion(is, f1(nom), 2026, '2027-07-20')[0].etat, 'manque', nom);
    assert.equal(casesGestion(is, f1(nom), 2027, '2028-07-20')[0].etat, 'ok', nom);
  }
  // le drapeau est par document, dans config/gestion.json
  assert.equal(dg('fci', 'comptes', 'appro').anneeEvenement, true);
  assert.equal(dg('fci', 'comptes', 'greffe').anneeEvenement, true);
  assert.ok(!dg('fci', 'comptes', 'is').anneeEvenement && !dg('fci', 'comptes', 'bilan').anneeEvenement);
  const appro = dg('fci', 'comptes', 'appro');
  const pv = '2026-06-20 - PV AGO 2026 - FCI.pdf';
  assert.equal(casesGestion(appro, f1(pv), 2025, '2026-12-04')[0].etat, 'ok');
  assert.equal(fichierCouvreCase(appro, { periode: '2025', libelle: 'exercice 2025', etat: 'manque' }, { nom: pv }), true);
  const greffe = '2026-07-10 - Greffe - Certificat de dépôt 2026 - FCI.pdf';
  assert.equal(casesGestion(dg('fci', 'comptes', 'greffe'), f1(greffe), 2025, '2026-12-04')[0].etat, 'ok');
});

// ---------- B : mails de demande ----------
const P2 = 'Franck Chelli <' + MOI + '>, Cabinet Fideliance <contact@fideliance.fr>';
const PB = 'Franck Chelli <' + MOI + '>, Boursorama <service@boursorama.fr>';
const fci = SOCIETES.fci.attendu;
const perso = SOCIETES.perso, entP = { test: (t) => !perso.horsMails.test(t) };
const chG = SOCIETES.chelsy.groupes.find((g) => g.id === 'comptes'), chA = chG.attendu || SOCIETES.chelsy.attendu;
const SIG = '\n\nBien cordialement,\nFranck Chelli\nPrésident — FCI SASU\n12 rue de la Paix, 75002 Paris\nTél. 06 20 26 14 15 · SIRET 812 345 678 00025';
const bilan = dg('fci', 'comptes', 'bilan'), fec = dg('fci', 'comptes', 'fec'), appro = dg('fci', 'comptes', 'appro'), rel = dg('fci', 'banque', 'releve');
const ifu = dg('perso', 'justificatifs', 'ifu'), avis = dg('perso', 'declaration', 'avis'), chb = dg('chelsy', 'comptes', 'bilan');
// [libellé, document, période, entité, personnes, titre, texte, date]
const DOIVENT = [
  ['vœux 2026', bilan, '2025', fci, P2, 'Bilan FCI', 'Bonjour Viviane,\nMeilleurs vœux pour 2026 ! Pourriez-vous m’envoyer le bilan de FCI ?\nFranck', '2026-01-05'],
  ['bonne année + plaquette', bilan, '2025', fci, P2, 'FCI', 'Bonne année 2026 et merci d’avance de m’envoyer la plaquette de FCI.', '2026-01-09'],
  ['pour ma déclaration d’impôts 2026', bilan, '2025', fci, P2, 'Bilan FCI', 'Bonjour Viviane,\nPouvez-vous m’envoyer le bilan de FCI ? J’en ai besoin pour ma déclaration d’impôts 2026.\nFranck', '2026-04-20'],
  ['déclaration de revenus 2026', fec, '2025', fci, P2, 'FEC FCI', 'Bonjour,\nMerci de m’envoyer le FEC de FCI, je prépare la déclaration de revenus 2026.\nFranck', '2026-04-20'],
  ['ma déclaration 2026 approche', fec, '2025', fci, P2, 'FCI', 'Ma déclaration 2026 approche : pouvez-vous m’envoyer le FEC de FCI ?', '2026-04-21'],
  ['le bilan pour ma déclaration 2026', bilan, '2025', fci, P2, 'FCI', 'Pouvez-vous m’envoyer le bilan pour ma déclaration 2026 ? C’est pour FCI.', '2026-04-22'],
  ['échéance « avant le 30 avril 2026 »', bilan, '2025', fci, P2, 'FCI', 'Merci de me transmettre le bilan de FCI avant le 30 avril 2026.', '2026-03-20'],
  ['échéance « d’ici fin mai 2026 »', bilan, '2025', fci, P2, 'FCI', 'Pouvez-vous m’envoyer la liasse de FCI d’ici fin mai 2026 ?', '2026-03-21'],
  ['relance « mon mail du 12 mars 2026 »', bilan, '2025', fci, P2, 'Relance bilan FCI', 'Bonjour,\nSuite à mon mail du 12 mars 2026, pouvez-vous m’envoyer le bilan de FCI ?', '2026-04-02'],
  ['relance « mon mail du 04/11/2026 »', fec, '2025', fci, P2, 'Relance FEC', 'Je reviens vers vous suite à mon mail du 04/11/2026 : pouvez-vous m’envoyer le FEC de FCI ?', '2026-11-20'],
  ['rendez-vous du 3 février 2026', bilan, '2025', fci, P2, 'FCI', 'Comme convenu lors de notre rendez-vous du 3 février 2026, pouvez-vous m’envoyer le bilan de FCI ?', '2026-02-10'],
  ['montant « facture de 2040 € »', bilan, '2025', fci, P2, 'Bilan FCI', 'Bonjour Viviane,\nJ’ai réglé hier votre facture de 2040 € (honoraires). Pouvez-vous m’envoyer le bilan de FCI ?\nFranck', '2026-04-20'],
  ['montant « 2 025,00 € »', bilan, '2025', fci, P2, 'FCI', 'Votre facture de 2 025,00 € est payée. Merci de m’envoyer la liasse de FCI.', '2026-04-23'],
  ['prêt 2026 entre parenthèses', bilan, '2025', fci, P2, 'FCI', 'Pour la banque (prêt 2026), j’ai besoin du bilan de FCI.', '2026-05-02'],
  ['signature avec titre, téléphone, SIRET', fec, '2025', fci, P2, 'FEC FCI', 'Bonjour Viviane,\nMerci de me transmettre le FEC 2025 de FCI.' + SIG, '2026-03-20'],
  ['réponse citée « Le mar. 4 nov. … a écrit : » sur 2 lignes', bilan, '2025', fci, P2, 'RE: Bilan FCI', 'Pouvez-vous m’envoyer le bilan de FCI svp ?\nFranck\n\nLe mar. 4 nov. 2026 à 10:12, Cabinet Fideliance <\ncontact@fideliance.fr> a écrit :\n> la liasse 2024 est prête', '2026-11-05'],
  ['réponse citée Outlook « De : »', bilan, '2025', fci, P2, 'RE: plaquette', 'Merci Viviane. Pouvez-vous m’envoyer aussi le bilan de FCI ?\n\nDe : Viviane Sombrail\nEnvoyé : lundi 2 mars 2026\nObjet : plaquette 2024', '2026-03-03'],
  ['réponse citée en anglais', bilan, '2025', fci, P2, 'RE: FCI', 'Could you send the bilan of FCI? Merci de me l’envoyer.\n\nOn Tue, Nov 4, 2026 at 10:12 AM Viviane <v@x.fr> wrote:\n> bilan 2024 attached', '2026-11-05'],
  ['transfert avec en-tête « ---------- »', bilan, '2025', fci, P2, 'TR: Bilan FCI', 'Pouvez-vous m’envoyer le bilan de FCI ?\n\n---------- Message transféré ---------\nDe : Banque\nObjet : bilan 2023', '2026-05-04'],
  ['« Le dossier … » puis « Viviane a écrit … » (pas un en-tête)', bilan, '2025', fci, P2, 'Relance', 'Bonjour,\nLe dossier FCI n’avance pas.\nViviane a écrit le mois dernier que tout partirait vite : pouvez-vous m’envoyer le bilan de FCI ?\nFranck', '2026-05-04'],
  ['« Le cabinet a écrit à l’Urssaf » (pas un en-tête)', bilan, '2025', fci, P2, 'FCI', 'Bonjour,\nLe cabinet a écrit à l’Urssaf la semaine dernière. Pouvez-vous aussi m’envoyer le bilan de FCI ?\nFranck', '2026-05-04'],
  ['bilan 2025 explicite', bilan, '2025', fci, P2, 'Bilan 2025 FCI', 'Pouvez-vous m’envoyer le bilan 2025 de FCI ?', '2026-05-05'],
  ['bilans 2024 et 2025', bilan, '2025', fci, P2, 'FCI', 'Pouvez-vous m’envoyer les bilans 2024 et 2025 de FCI ?', '2026-05-06'],
  ['exercice clos le 31/12/2025', bilan, '2025', fci, P2, 'FCI', 'Bonjour, pouvez-vous m’envoyer le bilan de l’exercice clos le 31/12/2025 de FCI ?', '2026-05-07'],
  ['« pour l’exercice 2025 »', bilan, '2025', fci, P2, 'FCI', 'Le bilan de FCI, pour l’exercice 2025, est-il prêt ? Merci de me l’envoyer.', '2026-05-08'],
  ['PV de l’AGO 2026 (approuve 2025)', appro, '2025', fci, P2, 'FCI - AGO', 'Bonjour Viviane,\nPouvez-vous m’envoyer le PV de l’AGO 2026 de FCI (approbation des comptes) ?\nFranck', '2026-07-10'],
  ['procès-verbal 2026 d’approbation', appro, '2025', fci, P2, 'FCI - AGO', 'Bonjour,\nMerci de me transmettre le procès-verbal 2026 d’approbation des comptes de FCI.\nFranck', '2026-07-10'],
  ['approbation des comptes 2025', appro, '2025', fci, P2, 'FCI', 'Pouvez-vous m’envoyer l’approbation des comptes 2025 de FCI ?', '2026-07-11'],
  ['relevé de décembre 2025 + vœux', rel, '2025-12', fci, P2, 'Relevé FCI', 'Bonjour,\nPeux-tu m’envoyer le relevé de décembre 2025 du compte FCI ?\nBonne année 2026\nFranck', '2026-01-06'],
  ['IFU « pour la déclaration 2026 »', ifu, '2025', entP, PB, 'IFU', 'Bonjour,\nPouvez-vous m’envoyer mon IFU ? Il me manque pour la déclaration 2026.\nFranck', '2026-04-10'],
  ['IFU + signature « Président — FCI SASU »', ifu, '2025', entP, PB, 'IFU', 'Bonjour,\nPouvez-vous m’envoyer mon IFU ?' + SIG, '2026-04-10'],
  ['IFU + signature « -- » sans formule', ifu, '2025', entP, PB, 'IFU', 'Bonjour,\nMerci de m’envoyer l’IFU 2025.\n--\nFranck Chelli\nFCI SASU', '2026-04-11'],
  ['IFU + « Sincères salutations » + gérant FCI', ifu, '2025', entP, PB, 'IFU', 'Madame,\nJe vous demande de m’envoyer mon IFU.\nSincères salutations,\nFranck Chelli\nGérant de FCI', '2026-04-12'],
  ['IFU + ligne de titre et téléphone sans formule', ifu, '2025', entP, PB, 'IFU', 'Bonjour,\nPouvez-vous m’envoyer mon IFU ?\nFranck Chelli\nGérant — FCI\n06 12 34 56 78', '2026-04-13'],
  ['IFU + « PS » après la signature', ifu, '2025', entP, PB, 'Documents', 'Bonjour,\nTout va bien.\nCordialement,\nFranck\nPS : pouvez-vous m’envoyer mon IFU ?', '2026-04-14'],
  ['avis d’impôt sur les revenus 2025', avis, '2026', entP, PB, 'Avis d’impôt', 'Bonjour,\nPouvez-vous me transmettre mon avis d’impôt sur les revenus 2025 ?\nFranck', '2026-09-10'],
  ['Chelsy : plaquette « avant ma déclaration 2026 »', chb, '2025', chA, P2, 'Chelsy Invest', 'Bonjour Viviane,\nPeux-tu m’envoyer la plaquette de Chelsy Invest avant ma déclaration 2026 ?', '2026-04-15']
];
const JAMAIS = [
  ['le bilan 2023', bilan, '2025', fci, P2, 'FCI', 'Pouvez-vous m’envoyer le bilan 2023 de FCI ?', '2026-02-10'],
  ['la liasse fiscale 2024', bilan, '2025', fci, P2, 'FCI - liasse', 'Bonjour Viviane, peux-tu m’envoyer la liasse fiscale 2024 de FCI ? Je ne l’ai jamais reçue.' + SIG, '2026-06-20'],
  ['le FEC 2024 malgré l’échéance', fec, '2025', fci, P2, 'FEC', 'Merci de m’envoyer le FEC 2024 de FCI avant le 15 mai 2026.', '2026-04-10'],
  ['bilan de l’exercice clos le 31/12/2023', bilan, '2025', fci, P2, 'FCI', 'Pouvez-vous m’envoyer le bilan de l’exercice clos le 31/12/2023 de FCI ?', '2026-02-11'],
  ['bilan 2026 (pas encore fait)', bilan, '2025', fci, P2, 'FCI', 'Pouvez-vous déjà préparer le bilan 2026 de FCI ?', '2026-10-10'],
  ['approbation des comptes 2024', appro, '2025', fci, P2, 'FCI', 'Pouvez-vous m’envoyer l’approbation des comptes 2024 de FCI ?', '2026-03-10'],
  ['PV de l’AGO 2024', appro, '2025', fci, P2, 'FCI', 'Pouvez-vous m’envoyer le PV de l’AGO 2024 de FCI ?', '2026-03-11'],
  ['relevé de décembre 2024', rel, '2025-12', fci, P2, 'Relevé FCI', 'Peux-tu m’envoyer le relevé de décembre 2024 du compte FCI ?', '2026-01-07'],
  ['IFU 2023', ifu, '2025', entP, PB, 'IFU', 'Pouvez-vous m’envoyer mon IFU 2023 ?', '2026-04-10'],
  ['avis sur les revenus 2023', avis, '2026', entP, PB, 'Avis', 'Pouvez-vous me transmettre mon avis d’impôt sur les revenus 2023 ?', '2026-09-10'],
  ['plaquette 2024 de Chelsy', chb, '2025', chA, P2, 'Chelsy Invest', 'Peux-tu m’envoyer la plaquette 2024 de Chelsy Invest ?', '2026-04-15']
];
const essai = ([, doc, periode, ent, personnes, titre, texte, jour]) => demandeDe(doc, { etat: 'manque', periode }, [{ personnes, titre, texte, quand: `${jour}T09:00:00Z` }], ent);

test('B : au moins 30 vraies demandes (vœux, échéances, déclaration 2026, relances, montants, signatures, citations, PV d’AGO) comptent', () => {
  assert.ok(DOIVENT.length >= 30);
  for (const m of DOIVENT) assert.ok(essai(m), m[0]);
});

test('B : au moins 8 demandes d’un papier d’une AUTRE année ne comptent pas', () => {
  assert.ok(JAMAIS.length >= 8);
  for (const m of JAMAIS) assert.equal(essai(m), null, m[0]);
});

test('B : années lues seulement collées aux mots du papier demandé ; montants retirés', () => {
  assert.deepEqual(anneesDemandees('J’en ai besoin pour ma déclaration d’impôts 2026', bilan), []);
  assert.deepEqual(anneesDemandees('votre facture de 2040 € pour le bilan', bilan), []);
  assert.deepEqual(anneesDemandees('le bilan 2024 et la liasse 2025', bilan), [2024, 2025]);
  assert.deepEqual(anneesDemandees('le PV de l’AGO 2026', appro).sort(), [2025, 2026]);
  assert.deepEqual(anneesDemandees('l’approbation des comptes 2024', appro), [2024]);
  assert.deepEqual(anneesDemandees('mon avis d’impôt sur les revenus 2025', avis), [2026]);
  // sans document (lecture générale) : montants aussi retirés
  assert.deepEqual(anneesDemandees('facture de 2040 € et bilan 2025'), [2025]);
});

test('B : en-tête de citation complet seulement ; signature retirée', () => {
  assert.equal(texteEcrit('Bonjour,\nLe dossier FCI n’avance pas.\nViviane a écrit hier.\nFranck'), 'Bonjour,\nLe dossier FCI n’avance pas.\nViviane a écrit hier.\nFranck');
  assert.equal(texteEcrit('Merci !\nLe lundi 2 mars 2026 à 10:12, Viviane <v@x.fr> a écrit :\n> ancien').trim(), 'Merci !');
  assert.equal(texteEcrit('Merci !\nLe 04/11/2026 à 10:12, Viviane a écrit :\nancien').trim(), 'Merci !');
  assert.equal(sansSignature('Pouvez-vous m’envoyer mon IFU ?' + SIG).trim(), 'Pouvez-vous m’envoyer mon IFU ?');
  assert.equal(sansSignature('Rappelez-moi au 06 12 34 56 78 et envoyez-moi le bilan, je vous en remercie beaucoup, vraiment beaucoup.'), 'Rappelez-moi au 06 12 34 56 78 et envoyez-moi le bilan, je vous en remercie beaucoup, vraiment beaucoup.');
});

// ---------- C : lignes hors des totaux ----------
test('C : un achat « déjà compté » d’une année passée n’entre ni dans les acquisitions ni dans la 2033-C', () => {
  const immobilisations = [{ 'Catégorie': 'Mobilier', 'Valeur brute début': 20000, 'Amortissements début': 6000 }];
  const ligne = (date) => ({ Date: date, Bien: 'Arles', 'Catégorie': 'Équipement', Fournisseur: 'Boulanger', Objet: 'Lave-vaisselle', 'Montant TTC': 649, 'Déductible': 649, Traitement: 'À amortir', Remarque: 'déjà compté dans Amortissements' });
  const ch = calculerChiffres({ an: 2026, recettes: [], reports: [], amortissements: [{ Bien: 'Arles', Composant: 'Mobilier (dont lave-vaisselle 2025)', 'Montant 2026': 2000 }], charges: [ligne('2025-11-12')] });
  assert.deepEqual(ch.erreurs, []);
  assert.deepEqual(ch.acquisitions, []);
  const mob = liasseLMNP(ch, { immobilisations }).c.lignes.find((x) => x.nom === 'Mobilier');
  assert.equal(mob.augmentations, 0);
  assert.equal(mob.brutFin, mob.brutDebut);
  // acheté dans l'année et déjà compté : reste une augmentation de l'année (dotation 0, déjà dans Amortissements)
  const ch26 = calculerChiffres({ an: 2026, recettes: [], reports: [], amortissements: [], charges: [ligne('2026-03-12')] });
  assert.equal(ch26.acquisitions.length, 1);
  assert.equal(ch26.acquisitions[0].dotation, 0);
  assert.equal(ch26.total.amort, 0);
});

// ---------- D : déficit foncier ----------
test('D : loyers 6 000, intérêts 2 000, autres charges 7 000 → 3 000 € sur le revenu global (CGI art. 156, I, 3°)', () => {
  const r = P.deficitFoncier(6000 - 2000 - 7000, 2000, 6000);
  assert.deepEqual(r, { total: 3000, dontInterets: 0, imputeRevenuGlobal: 3000, reporte: 0, reporteInterets: 0 });
  // intérêts au-delà des loyers : seule cette part est reportée
  assert.deepEqual(P.deficitFoncier(1000 - 5000 - 2000, 5000, 1000), { total: 6000, dontInterets: 4000, imputeRevenuGlobal: 2000, reporte: 4000, reporteInterets: 4000 });
  // plafond de 10 700 €
  assert.equal(P.deficitFoncier(-20000, 0, 5000).imputeRevenuGlobal, 10700);
  // estimerAnnee passe les loyers bruts
  const d = { connus: [{ libelle: 'Loyers', montant: -3000, abattement: false, interetsEmprunt: 2000, loyersBruts: 6000 }], per: 0, pinel: 0 };
  assert.equal(P.estimerAnnee(50000, { connus: [], per: 0, pinel: 0 }).revenuImposable - P.estimerAnnee(50000, d).revenuImposable, 3000);
});
