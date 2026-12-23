// Relevés d'agence de gestion (CRG par compte + état récapitulatif ; relevé de gérance mensuel) : données INVENTÉES
// (année 2031, noms et adresses fictifs), mêmes formes de texte que les vrais PDF lus par unpdf (montants collés,
// « Sanja001 02 ») et par Microsoft 365 (montants séparés, virement sur la ligne suivante).
import test from 'node:test';
import assert from 'node:assert/strict';
import { lireCompteRenduGerance, lireReleveImmeuble, centimesGerance } from '../api/_compta_releve_gerance.js';

const entete = (compte) => `99999 VILLE FICTIVE\n1 Rue Imaginaire\nFRANCE\nMONSIEUR TEST Paul\n001 - ${compte}\nAGENCE FICTIVE\nCOMPTE-RENDU DE GERANCE\nC.A. DESIGNATION DES OPERATIONS DEBIT CREDIT\nImmeuble :\nPériode :\nRéférence :`;

// Compte 1 (studio) : loyer encaissé 700,10 ; retenues 50 + 38,51 + 7,70 + 16,00 = 112,21 ; versé 587,89.
const crgStudio = `${entete('00901')}
MARS 2031
3 Allée des Essais
Pour mémoire
Détail des loyers émis pour la période A reverser RégléAppelé
DURAND Alice001 02
LOYER DU 03/2031 650.10 €
PROVISIONS SUR CHARGES 50.00 €
700.10 € 700.10 €Total
Votre compte
Solde de votre compte précédent 600.00 €01
REGLEMENT PAR VIREMENT DU 15/02/2031 600.00 €02
Recettes
LOYERS ENCAISSES DANS LA PERIODE03
03/2031 DURAND Alice 700.10 €
Sous-total sur la période 700.10 €
Dépenses
PROVISIONS & CHARGES SYNDICALES21
Appel de Fonds 1er Trim 2031 50.00 €
ADMINISTRATION99
Nos honoraires de gestion 5.50 % sur 700.10 38.51 €
T.V.A 20.00 % sur 38.51 7.70 €
Assurance loyers impayés 16.00 €
Total sur la période 712.21 € 1 300.10 €
Soit à votre crédit la somme de
Virement sur le compte FR7xxxxxxxxxxxxxxxxxxxxx099
587.89 €
Folio 1`;

// Compte 2 (parking) : au débit de 25,00 (appels de fonds), format Microsoft 365 (espaces avant les n° de rubrique).
const crgParking = `${entete('00902')}
MARS 2031
3 Allée des Essais
Votre compte
Solde de votre compte précédent 01
REGLEMENT PAR VIREMENT DU 15/02/2031 02
Dépenses
PROVISIONS & CHARGES SYNDICALES 21
Appel de Fond 01/03/2031 12.50 €
Appel de Fond 01/02/2031 12.50 €
Total sur la période 25.00 € 0.00 €
Soit à votre débit la somme de 25.00 €
Folio 1`;

// Compte 3 (autre bien, hors LMNP) : 1 000,00 encaissés sur deux lots, 100,00 de retenues, versé 900,00 ; avec un
// solde précédent au débit compensé (« VIREMENT PAR COMPENSATION ») : report du compte précédent nul.
const crgAutre = `${entete('00903')}
MARS 2031
3 Allée des Essais
Pour mémoire
Détail des loyers émis pour la période A reverser Réglé Appelé
MARTIN Bob 001 02
LOYER DU 03/2031 850.00 €
MARTIN Bob 002 01
LOYER DU 03/2031 150.00 €
Votre compte
Solde de votre compte précédent 10.00 € 01
VIREMENT PAR COMPENSATION DU 15/02/2031 10.00 € 02
Recettes
LOYERS ENCAISSES DANS LA PERIODE 03
03/2031 MARTIN Bob 850.00 €
03/2031 MARTIN Bob 150.00 €
Sous-total sur la période  1 000.00 €
Dépenses
ADMINISTRATION 99
 Nos honoraires de gestion 5.50 % sur      1 000.00 55.00 €
 T.V.A 20.00 % sur       55.00 11.00 €
Assurance loyers impayés 34.00 €
Total sur la période 110.00 € 1 010.00 €
Soit à votre crédit la somme de
Virement sur le compte  FR7xxxxxxxxxxxxxxxxxxxxx099
900.00 €
Folio 1`;

// État récapitulatif : 587,89 + 25,00 (au débit) + 900,00 → virement 1 462,89 = 587,89 − 25,00 + 900,00.
const recap = (lignes, total, coupe = false) => `001 00901 Fait le : 16/03/2031
MONSIEUR TEST Paul
AGENCE FICTIVE
COMPTE-RENDU DE GERANCE
C.A. DESIGNATION DES OPERATIONS DEBIT CREDIT
Etat récapitulatif de vos comptes
${lignes.map(([c, m]) => `${c} 3 Allée des Essais ${m} €`).join('\n')}
Folio 1 Soit à vous devoir la somme de
Règlement par virement de${coupe ? '\n' : ' '}${total} €`;

test('centimesGerance : point ou virgule, milliers espacés', () => {
  assert.equal(centimesGerance('1 321.40'), 132140);
  assert.equal(centimesGerance('1 138,21'), 113821);
  assert.equal(centimesGerance('0.00'), 0);
  assert.equal(centimesGerance('12,3'), null);
});

test('CRG seul (studio) : loyer encaissé, retenues lues, versé = loyer − retenues au centime', () => {
  const r = lireCompteRenduGerance(crgStudio, 'crg-studio.pdf');
  assert.deepEqual(r.erreurs, []);
  assert.equal(r.mois, '2031-03');
  assert.equal(r.lots.length, 1);
  const l = r.lots[0];
  assert.equal(l.compte, '00901');
  assert.deepEqual(l.locataires, ['DURAND Alice']);
  assert.equal(l.loyer, 70010);
  assert.equal(l.retenues, 11221);
  assert.deepEqual(l.retenuesDetail.map((x) => x.centimes), [5000, 3851, 770, 1600]);
  assert.deepEqual(r.versement, { date: null, centimes: 58789 });
  // « DU 15/02/2031 600.00 € » : l'année n'est pas lue comme « 31 600.00 »
  assert.deepEqual(l.autres, []);
});

test('CRG au débit (parking) : montant final négatif, aucun loyer', () => {
  const r = lireCompteRenduGerance(crgParking, 'crg-parking.pdf');
  assert.deepEqual(r.erreurs, []);
  assert.equal(r.lots[0].loyer, 0);
  assert.equal(r.lots[0].retenues, 2500);
  assert.equal(r.versement.centimes, -2500);
});

test('CRG + état récapitulatif : le virement unique se partage au centime entre les comptes', () => {
  const r = lireCompteRenduGerance([crgStudio, crgParking, crgAutre, recap([['00901', '587.89'], ['00902', '25.00'], ['00903', '900.00']], '1 462.89', true)], 'mars.pdf');
  assert.deepEqual(r.erreurs, []);
  assert.equal(r.versement.centimes, 146289);
  assert.equal(r.faitLe, '2031-03-16');
  assert.deepEqual(r.lots.map((l) => [l.compte, l.loyer, l.retenues]), [['00901', 70010, 11221], ['00902', 0, 2500], ['00903', 100000, 10000]]);
});

test('état récapitulatif seul : un compte au débit sans son CRG = sens non lisible, à lire sur les CRG des autres fichiers (D343)', () => {
  const r = lireCompteRenduGerance(recap([['00901', '587.89'], ['00902', '25.00'], ['00903', '900.00']], '1 462.89'), 'recap.pdf');
  assert.equal(r.versement.centimes, 146289);
  assert.equal(r.mois, '2031-03');
  assert.deepEqual(r.erreurs, [], 'D343 : le CRG du compte peut être dans un autre fichier ; contrôle dans normaliserReleves (tests/crg-recap-nom.test.js)');
  assert.equal(r.signeInconnu, true);
  const ok = lireCompteRenduGerance(recap([['00901', '587.89'], ['00902', '0.00'], ['00903', '900.00']], '1 487.89'), 'recap.pdf');
  assert.deepEqual(ok.erreurs, []);
});

test('CRG : écart au centime ou ligne manquante = erreur', () => {
  const faux = crgStudio.replace('587.89 €', '587.90 €');
  assert.ok(lireCompteRenduGerance(faux, 'f.pdf').erreurs.length);
  const sansLigne = crgStudio.replace('Assurance loyers impayés 16.00 €\n', '');
  assert.match(lireCompteRenduGerance(sansLigne, 'f.pdf').erreurs.join(' '), /une ligne manque|≠ montant final/);
  const recapFaux = lireCompteRenduGerance([crgStudio, crgParking, crgAutre, recap([['00901', '587.89'], ['00902', '25.00'], ['00903', '900.00']], '1 462.90')], 'f.pdf');
  assert.ok(recapFaux.erreurs.length);
});

// ───────── Relevé de gérance mensuel (immeuble, lots) ─────────
const releve = ({ periodeLot, dates, totImm, soldeImm, sp, versements, totCompte, soldeFinal, colle = true, autresLot = '' }) => {
  const sep = colle ? '' : ' ';
  return `Monsieur TEST Paul
Relevé de gérance
Le 02/05/2031
AGENCE FICTIVE
Période du 01/04/2031 au 30/04/2031 - Avr 2031
Numéro de compte
411TEST
IMMEUBLE - 8, rue des Essais VILLE Recettes DépensesDétail
Lot essai/1 Appartement
Pas de locataire sur la période
Lot essai/2 Appartement
DUPONT/DURAND entré le 01/01/2030
Période Avr 2031
${periodeLot}${autresLot}
Lot essai/3 Appartement
Pas de locataire sur la période
Dépenses de l'immeuble
${dates}
T o t a l i m m e u b l e ${totImm[0]}${sep}${totImm[1]}
${soldeImm}${sep}Solde
RECAPITULATIF DU COMPTE Recettes DépensesDétail
Solde précédent ${sp}
Récapitulatif par immeuble
IMMEUBLE - 8, rue des Essais VILLE ${soldeImm}
${versements ? `Versements effectués et autres mouvements\n${versements}\n` : ''}T o t a l d u c o m p t e ${totCompte[0]}${sep}${totCompte[1]}
${soldeFinal}${sep}Solde`;
};

// D253 : CRG sur 2 folios (en-tête répété, « Solde intermédiaire à reporter » puis « Report ») = UN seul CRG.
const crgDeuxFolios = [`${entete('00903')}
AVRIL 2031
5 Rue des Essais
Pour mémoire
Détail des loyers émis pour la période A reverser RégléAppelé
MARTIN Zoé001 03
LOYER AVRIL 2031 500.00 €
PROVISIONS SUR CHARGES 50.00 €
550.00 € 550.00 €Total
Votre compte
Solde de votre compte précédent 100.00 €01
REGLEMENT PAR VIREMENT DU 15/03/2031 100.00 €02
Recettes
LOYERS ENCAISSES DANS LA PERIODE03
04/2031 MARTIN Zoé 550.00 €
Sous-total sur la période 550.00 €
Dépenses
DIAGNOSTIC PERFORMANCE60
Solde intermédiaire à reporter sur le folio suivant 100.00 € 650.00 €
Folio 1`, `${entete('00903')}
AVRIL 2031
5 Rue des Essais
Report 100.00 € 650.00 €
Facture DIAG FICTIF 10/03/2031 130.00 €${'' // inventé
}
ADMINISTRATION99
Nos honoraires de gestion 5.00 % sur 550.00 27.50 €
Total sur la période 257.50 € 650.00 €
Soit à votre crédit la somme de
Virement sur le compte FR7xxxxxxxxxxxxxxxxxxxxx999
392.50 €
Folio 2`];

test('BLOQUANT D253 : CRG de 2 folios lu comme un seul CRG (reports pas comptés en dépenses)', () => {
  const r = lireCompteRenduGerance(crgDeuxFolios, 'f');
  assert.deepEqual(r.erreurs, []);
  assert.equal(r.lots.length, 1);
  assert.deepEqual([r.lots[0].loyer, r.lots[0].retenues, r.lots[0].verse], [55000, 15750, 39250]);
  assert.equal(r.versement.centimes, 39250);
  // une 2e page SANS « Report » ni « Folio 2 » reste un autre CRG (jamais fusionné par erreur)
  const deux = lireCompteRenduGerance([crgDeuxFolios[0].replace('Folio 1', ''), crgDeuxFolios[1].replace(/Report.*\n/, '').replace('Folio 2', '')], 'f');
  assert.equal(deux.lots.length, 2);
  assert.ok(deux.erreurs.length > 0);
});

test('BLOQUANT D253 (relecture) : folio d\'un autre compte, d\'un autre mois, « Folio 01 » ou après un CRG totalisé = jamais collé', () => {
  const autreCompte = lireCompteRenduGerance([crgDeuxFolios[0], crgDeuxFolios[1].replace('001 - 00903', '001 - 00904')], 'f');
  assert.equal(autreCompte.lots.length, 2); assert.ok(autreCompte.erreurs.length > 0);
  const autreMois = lireCompteRenduGerance([crgDeuxFolios[0], crgDeuxFolios[1].replace('AVRIL 2031', 'MAI 2031')], 'f');
  assert.equal(autreMois.lots.length, 2); assert.ok(autreMois.erreurs.length > 0);
  const folio01 = lireCompteRenduGerance([crgDeuxFolios[0], crgDeuxFolios[1].replace('Folio 2', 'Folio 01')], 'f');
  assert.equal(folio01.lots.length, 2); assert.ok(folio01.erreurs.length > 0);
  const apresTotal = lireCompteRenduGerance([crgStudio, crgDeuxFolios[1].replace('001 - 00903', '001 - 00901').replace('AVRIL 2031', 'MARS 2031')], 'f');
  assert.equal(apresTotal.lots.length, 2); assert.ok(apresTotal.erreurs.length > 0);
});

test('BLOQUANT D254 — relevé : loyer = loyer + provisions + TOM, honoraires rattachés au lot, virement du mois, soldes au centime, « par vos soins » pour ordre', () => {
  const t = releve({
    periodeLot: 'Loyer 300,00\nProvisions Charges 20,00\nTaxe ordures ménagères 100,00\nTotal période 420,00\n',
    dates: ['10/04/2031 Diagnostic électricité 120,00', '19/04/2031 Taxe foncière 2031 payée par vos soins 500,00',
      '19/04/2031 Ordures ménagères 2031 payées par vos soins 100,00', '19/04/2031 TOM et TF 2031 payées par vos soins 600,00',
      '30/04/2031 Honoraires de gestion Avr 2031 (420 x 5%) 21,00', '30/04/2031 TVA sur Honoraires de gestion Avr 2031 4,20'].join('\n'),
    totImm: ['745,20', '1 020,00'], soldeImm: '274,80', sp: '50,00', // inventé
    versements: '01/04/2031 Règlement Virement (N° virement) 50,00\n15/04/2031 Acompte Virement (N° virement) 200,00',
    totCompte: ['250,00', '324,80'], soldeFinal: '74,80'
  });
  const r = lireReleveImmeuble(t, 'avril.pdf');
  assert.deepEqual(r.erreurs, []);
  assert.equal(r.mois, '2031-04');
  assert.equal(r.immeuble, '8, rue des Essais VILLE', 'nom de l’immeuble sans les titres de colonnes (D250)');
  assert.equal(r.lots.length, 1);
  assert.equal(r.lots[0].lot, 'essai/2 Appartement');
  assert.equal(r.lots[0].loyer, 42000);
  assert.equal(r.lots[0].retenues, 2520);
  // BLOQUANT D254 : écriture pour ordre (taxe payée par le propriétaire = −500 −100 +600, nette nulle) : ni dépense ni recette ;
  // seul le diagnostic de l'immeuble (−120) sort du compte du gérant
  assert.deepEqual(r.autres.map((a) => a.centimes), [-12000]);
  assert.deepEqual(r.versement, { date: null, centimes: 25000 });
  assert.deepEqual(r.versements.map((v) => v.date), ['2031-04-01', '2031-04-15']);
  assert.equal(r.soldePrecedent, 5000);
  assert.equal(r.soldeFinal, 7480);
});

test('D254 (non-régression) : « par vos soins » non appariées au centime = jamais écartées', () => {
  const t = releve({
    periodeLot: 'Loyer 300,00\nProvisions Charges 20,00\nTaxe ordures ménagères 100,00\nTotal période 420,00\n',
    dates: ['10/04/2031 Diagnostic électricité 120,00', '19/04/2031 Taxe foncière 2031 payée par vos soins 500,00',
      '30/04/2031 Honoraires de gestion Avr 2031 (420 x 5%) 21,00', '30/04/2031 TVA sur Honoraires de gestion Avr 2031 4,20'].join('\n'),
    totImm: ['645,20', '420,00'], soldeImm: '225,20', sp: '50,00',
    versements: '01/04/2031 Règlement Virement (N° virement) 50,00',
    totCompte: ['50,00', '275,20'], soldeFinal: '225,20'
  });
  const r = lireReleveImmeuble(t, 'avril.pdf');
  assert.ok(r.autres.some((a) => a.centimes === -50000) || r.erreurs.length > 0, 'une seule ligne « par vos soins » reste une dépense lue (ou une erreur)');
});

test('relevé : apports du propriétaire (recettes datées), refacturation au locataire, solde précédent au débit', () => {
  const t = releve({
    periodeLot: 'Loyer 600,00\nProvisions Charges 40,00\nEntretien divers 80,00\nTotal période 720,00\n',
    dates: ['09/04/2031 TEST Paul 2 000,00', '27/04/2031 Syndic fictif - Appels de fonds travaux 1 900,00',
      '30/04/2031 Honoraires de gestion Avr 2031 (720 x 5%) 36,00', '30/04/2031 TVA sur Honoraires de gestion Avr 2031 7,20'].join('\n'),
    totImm: ['1 943,20', '2 720,00'], soldeImm: '776,80', sp: '1 000,00', versements: '',
    totCompte: ['1 000,00', '776,80'], soldeFinal: '223,20', colle: false
  });
  const r = lireReleveImmeuble(t, 'avril.pdf');
  assert.deepEqual(r.erreurs, []);
  assert.equal(r.lots[0].loyer, 64000);
  assert.deepEqual(r.lots[0].autres, [{ libelle: 'Entretien divers', centimes: 8000 }]);
  assert.equal(r.lots[0].retenues, 4320);
  assert.deepEqual(r.autres.map((a) => a.centimes), [200000, -190000]);
  assert.deepEqual(r.versement, { date: null, centimes: 0 });
  assert.equal(r.soldePrecedent, -100000);
  assert.equal(r.soldeFinal, -22320);
});

test('relevé : honoraires de location du lot = retenue du lot ; immeuble au débit', () => {
  const t = releve({
    periodeLot: 'Loyer 500,00\nProvisions Charges 30,00\nTotal période 530,00\n',
    autresLot: 'Autres recettes et dépenses du lot\n30/04/2031 HONORAIRES DE LOCATION DUPONT 600,00\n',
    dates: ['26/04/2031 Syndic fictif - appel de fonds 2031/2032 150,00',
      '30/04/2031 Honoraires de gestion Avr 2031 (530 x 5%) 26,50', '30/04/2031 TVA sur Honoraires de gestion Avr 2031 5,30'].join('\n'),
    totImm: ['781,80', '530,00'], soldeImm: '251,80', sp: '100,00',
    versements: '15/04/2031 Acompte Virement (N° virement) 400,00',
    totCompte: ['651,80', '100,00'], soldeFinal: '551,80'
  });
  const r = lireReleveImmeuble(t, 'avril.pdf');
  assert.deepEqual(r.erreurs, []);
  assert.equal(r.lots[0].retenues, 63180);
  assert.deepEqual(r.autres, [{ libelle: 'Syndic fictif - appel de fonds 2031/2032', centimes: -15000, date: '2031-04-26' }]);
  assert.deepEqual(r.versement, { date: '2031-04-15', centimes: 40000 });
  assert.equal(r.soldeFinal, -55180);
});

test('relevé : total faux ou sens ambigu = erreur, jamais un chiffre deviné', () => {
  const base = {
    periodeLot: 'Loyer 600,00\nProvisions Charges 40,00\nTotal période 640,00\n',
    dates: '30/04/2031 Honoraires de gestion Avr 2031 (640 x 5%) 32,00\n30/04/2031 TVA sur Honoraires de gestion Avr 2031 6,40',
    totImm: ['38,40', '640,00'], soldeImm: '601,60', sp: '0,00', versements: '15/04/2031 Acompte Virement (N° virement) 510,00',
    totCompte: ['510,00', '601,60'], soldeFinal: '91,60'
  };
  assert.deepEqual(lireReleveImmeuble(releve(base), 'ok.pdf').erreurs, []);
  assert.ok(lireReleveImmeuble(releve({ ...base, totImm: ['38,40', '640,01'] }), 'f.pdf').erreurs.length);
  assert.ok(lireReleveImmeuble(releve({ ...base, soldeFinal: '91,61' }), 'f.pdf').erreurs.length);
  // deux lignes de même montant, l'une recette et l'autre dépense : impossible de savoir laquelle → à vérifier
  const ambigu = releve({ ...base, dates: base.dates + '\n10/04/2031 Ligne A 50,00\n11/04/2031 Ligne B 50,00', totImm: ['88,40', '690,00'] });
  assert.match(lireReleveImmeuble(ambigu, 'f.pdf').erreurs.join(' '), /ambigu/);
});

test('BLOQUANT D254 (relecture) : la règle « retenue » ramène toujours le payeur des relevés Poulet au mot « poulet »', async () => {
  const { readFileSync } = await import('node:fs');
  const re = new RegExp(JSON.parse(readFileSync(new URL('../config/lmnp.json', import.meta.url), 'utf8')).cashflow.retenuSurVersement.re, 'i');
  for (const t of ['2031-04 - Poulet Immobilier - Relevé de gérance avril', 'Cabinet Poulet', 'relevés Poulet', 'Relevé de gérance Poulet']) {
    const m = re.exec(t.normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
    assert.ok(m, t); assert.equal(m[0].split(/\s+/).pop().toLowerCase(), 'poulet', t);
  }
});
