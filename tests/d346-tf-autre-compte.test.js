// D346 (16/12/2026, points 47 et 50) : taxe foncière d'un bien prélevée sur le compte d'un autre bien, taxe au montant rond, et trou
// entre deux relevés couvert par un relevé de toute la période. Rien de deviné : le bien du débit vient d'une décision « lmnp <bien> »
// ou du dossier du papier relié par le pointage. Année fictive 2031 (dépôt public).
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
import { pointer } from '../robots/pointage.mjs';
const { relierPaiements } = await import('../api/_compta_paiements.js');
const { bienDuDebit, soldesDuBien } = await import('../api/_compta_cashflow.js');

const d = (compte, date, montant, libelle) => ({ compte, date, montant, sens: 'debit', libelle });
const DGFIP = 'DIRECTION GENERALE DES FINANCES PUBLIQUES ECH123 IMPOT TF';
const LH = '111-Le Havre - Raspail/4 - Impôts/2031 - Taxe foncière - Le Havre.pdf';
const ARL = '115-Arles - André Benoît/4 - Impôts/2031 - Arles Taxe fonciere 2031.pdf';
const cle = 'bunq Courbevoie|2031-10-26|734,00';

test('BLOQUANT D346 : débit décidé « lmnp Le Havre » sur le compte de Courbevoie + avis TF du Havre au centime = justifié', () => {
  const r = pointer([d('bunq Courbevoie', '2031-10-26', 734, DGFIP)], [LH], { [cle]: 'lmnp Le Havre' }, { montantsLus: { [LH]: 734 } })[0];
  assert.equal(r.statut, 'justifié'); assert.equal(r.justif, LH);
});

test('BLOQUANT D346 : sans décision, décision d\'un autre bien ou « lmnp X - texte » → jamais l\'avis d\'un autre bien', () => {
  assert.notEqual(pointer([d('bunq Courbevoie', '2031-10-26', 734, DGFIP)], [LH], {}, { montantsLus: { [LH]: 734 } })[0].justif, LH);
  assert.equal(pointer([d('bunq Courbevoie', '2031-10-26', 734, DGFIP)], [ARL], { [cle]: 'lmnp Le Havre' }, { montantsLus: { [ARL]: 734 } })[0].statut, 'décidé');
  assert.equal(pointer([d('bunq Courbevoie', '2031-10-26', 734, DGFIP)], [LH], { [cle]: 'lmnp Le Havre - taxe' }, { montantsLus: { [LH]: 734 } })[0].statut, 'décidé');
});

test('BLOQUANT D346 : bien du débit lu (décision ou dossier du papier justifié), un seul possible, sinon null', () => {
  const noms = ['Le Havre', 'Arles', 'Saint-Maurice'];
  const L = DGFIP;
  assert.equal(bienDuDebit({ libelle: L, statut: 'décidé', raison: 'lmnp Le Havre' }, noms), 'Le Havre');
  assert.equal(bienDuDebit({ libelle: L, statut: 'décidé', raison: 'lmnp saintmaurice' }, noms), 'Saint-Maurice');
  assert.equal(bienDuDebit({ libelle: L, statut: 'justifié', justif: ARL }, noms), 'Arles');
  assert.equal(bienDuDebit({ libelle: L, statut: 'décidé', raison: 'lmnp Arles - eau' }, noms), null);
  assert.equal(bienDuDebit({ libelle: L, statut: 'à justifier', justif: ARL }, noms), null, 'papier pas relié : rien');
  assert.equal(bienDuDebit({ libelle: L, statut: 'justifié', justif: '116-Comptabilité/LMNP31/Arles/x.pdf' }, noms), null, 'dossier commun : rien');
  assert.equal(bienDuDebit({ libelle: 'PRLV PLOMBIER', statut: 'justifié', justif: '115-Arles - André Benoît/3 - Factures/plombier 910.pdf' }, noms), null, 'pas une taxe foncière : rien (relecture GRAVE)');
  assert.equal(bienDuDebit({ libelle: L, statut: 'justifié', justif: '119-Charleston/4 - Impôts/x.pdf' }, ['Arles', 'Charles']), null, 'nom du bien au début du dossier seulement');
});

test('BLOQUANT D346 : charge reliée au seul débit rattaché à son bien (montant rond, ou autre débit du même montant)', () => {
  const ligne = { id: 'tf', bien: 'Arles', date: '2031-10-26', fournisseur: 'Impôts', objet: 'Taxe foncière 2031', montant: 91000 };
  const sans = relierPaiements({ lignes: [ligne], debits: [d('bunq Arles', '2031-10-26', 910, DGFIP)], an: 2031 });
  assert.notEqual(sans.get('tf').comment, 'debit', 'montant rond sans rattachement : jamais');
  const avec = relierPaiements({ lignes: [ligne], debits: [{ ...d('bunq Arles', '2031-10-26', 910, DGFIP), pour: 'Arles' }], an: 2031 });
  assert.equal(avec.get('tf').comment, 'debit');
  const lh = { id: 'lh', bien: 'Le Havre', date: '2031-10', fournisseur: 'Impôts', objet: 'Taxe foncière 2031', montant: 73400 };
  const deux = [{ ...d('bunq Courbevoie', '2031-10-26', 734, DGFIP), pour: 'Le Havre' }, d('bunq LeHavre', '2031-10-27', 734, 'Virement vers mon compte')];
  const r = relierPaiements({ lignes: [lh], debits: deux, an: 2031 });
  assert.equal(r.get('lh').comment, 'debit'); assert.equal(r.get('lh').debits[0].date, '2031-10-26');
  const autre = relierPaiements({ lignes: [lh], debits: [{ ...deux[0], pour: 'Arles' }, deux[1]], an: 2031 }).get('lh');
  assert.ok(!(autre.debits || []).some((x) => x.date === '2031-10-26'), 'débit rattaché à un autre bien : jamais');
  const plombier = { ...ligne, id: 'pl', objet: 'Plomberie', fournisseur: 'Plombier' };
  assert.notEqual(relierPaiements({ lignes: [plombier], debits: [{ ...d('bunq Arles', '2031-10-26', 910, DGFIP), pour: 'Arles' }], an: 2031 }).get('pl').comment, 'debit', 'autre charge que la taxe foncière : jamais (relecture GRAVE)');
});

test('BLOQUANT D346 : trou entre deux relevés couvert par un relevé de toute la période aux soldes justes = pas d\'écart', () => {
  const bc = [[/^Banque A/, /appart un/i]];
  const R = (du, au, ouverture, cloture, ecart = 0) => ({ compte: 'Banque A', nom: `Releve ${du} au ${au}`, du, au, soldes: { ouverture, cloture, mouvements: cloture - ouverture, ecart } });
  const p = R('2031-07-06', '2031-10-26', 0, 193412), q = R('2031-10-27', '2031-12-13', 102312, 49641);
  assert.equal(soldesDuBien([p, q, R('2031-10-01', '2031-12-16', 204131, 49641)], 'Appart un', ['Appart un'], 2031, bc).ecarts.length, 0);
  assert.equal(soldesDuBien([p, q, R('2031-10-27', '2031-12-16', 102312, 49641)], 'Appart un', ['Appart un'], 2031, bc).ecarts.filter((e) => e.trou).length, 1, 'ne couvre pas le trou');
  assert.ok(soldesDuBien([p, q, R('2031-10-01', '2031-12-16', 204131, 49641, 500)], 'Appart un', ['Appart un'], 2031, bc).ecarts.some((e) => e.trou), 'soldes faux : trou gardé');
});

test('BLOQUANT D346 : même mouvement sur deux relevés au libellé coupé autrement = une fois ; même relevé ou autre montant = gardés', async () => {
  const { dedoublonner } = await import('../robots/pointage.mjs');
  const o = (libelle, releve, montant = 373.08, sens = 'credit') => ({ compte: 'bunq Arles', date: '2031-10-03', montant, sens, libelle, releve, releveDu: releve === 'A' ? '2031-07-06' : '2031-10-01', releveAu: releve === 'A' ? '2031-10-26' : '2031-12-16' });
  const r = dedoublonner([o('Booking ID.61449- 15', 'A'), o('Booking ID.6144915', 'B')]);
  assert.equal(r.length, 1); assert.equal(r[0].releve, undefined);
  assert.equal(dedoublonner([o('Booking ID.61449- 15', 'A'), o('Booking ID.6144915', 'A')]).length, 2, 'même relevé : deux mouvements');
  assert.equal(dedoublonner([o('illico ID de transaction : / x', 'A'), o('illico Transaction ID: / x', 'B')]).length, 1, 'deux langues : une fois');
  const deuxAchats = dedoublonner([o('CB X', 'A'), o('CB X bis', 'A'), o('CB X', 'B')]);
  assert.equal(deuxAchats.length, 2, 'relevé A en a deux, B un : deux (jamais trois)');
  const lcl = (releve, libelle = 'PRLV X') => ({ compte: 'LCL', date: '2031-03-05', montant: 50, sens: 'debit', libelle, releve, releveDu: '2031-03-01', releveAu: '2031-03-31' });
  assert.equal(dedoublonner([lcl('COMPTEDEDEPOTS_00518021110_20310405.pdf'), lcl('2031-04-05 - Releve LCL.pdf')]).length, 1, 'même relevé sous deux noms : une fois');
  const bord = (releve, libelle, du, au) => ({ compte: 'Banque', date: '2031-02-05', montant: 50, sens: 'debit', libelle, releve, releveDu: du, releveAu: au });
  assert.equal(dedoublonner([bord('A', 'CB BOULANGERIE', '2031-01-06', '2031-02-05'), bord('B', 'PRLV EDF', '2031-02-05', '2031-03-05')]).length, 2, 'jour d\'arrêté partagé : deux vrais mouvements gardés');
  assert.equal(dedoublonner([lcl('2031-03 - Releve LCL 00518021110.pdf'), lcl('2031-03 - Releve LCL 00518207399Z.pdf')]).length, 2, 'deux comptes de la même banque : deux');
  assert.equal(dedoublonner([o('Booking ID.1', 'A'), o('Booking ID.1', 'B', 373.09)]).length, 2);
  assert.equal(dedoublonner([o('X', 'A'), o('X', 'B', 373.08, 'debit')]).length, 2, 'sens différent : deux');
  assert.equal(dedoublonner([o('X', 'A'), o('X', 'B')]).length, 1);
  const C = { ...o('Booking ID 6144 915', 'C'), releveDu: '2031-09-01', releveAu: '2031-12-31' };
  assert.equal(dedoublonner([o('Booking ID.61449- 15', 'A'), o('Booking ID.6144915', 'B'), C]).length, 1, 'trois relevés qui se chevauchent : une fois');
});

test('BLOQUANT D346 : entrée = versement lu dans le relevé Booking (montant au centime, fenêtre, bien du compte), unique dans les deux sens', async () => {
  const { jugerEntreesLMNP } = await import('../api/_lmnp_entrees.js');
  const e = (compte, date, montant, libelle = 'Booking.com BV ID.6144915') => ({ compte, date, montant, libelle, sens: 'credit' });
  const releves = { versements: [{ id: 'booking|X7c', payeur: 'booking', du: '2031-10-02', au: '2031-10-10', centimes: 37308, fichier: 'Booking - Relevé de versements 2031.csv' }],
    lignes: [{ payeur: 'booking', bien: 'Arles', mois: '2031-09', loyer: 40000, retenues: 2692, versement: 'booking|X7c' }] };
  const st = (r) => r.lignes[0].statut;
  assert.equal(st(jugerEntreesLMNP({ entrees: [e('bunq Arles', '2031-10-04', 373.08)], releves })), 'classée');
  assert.notEqual(st(jugerEntreesLMNP({ entrees: [e('bunq Arles', '2031-10-04', 373.08)] })), 'classée', 'sans relevé lu : rien');
  assert.notEqual(st(jugerEntreesLMNP({ entrees: [e('bunq Arles', '2031-10-04', 373.09)], releves })), 'classée', 'autre montant');
  assert.notEqual(st(jugerEntreesLMNP({ entrees: [e('bunq Arles', '2031-10-20', 373.08)], releves })), 'classée', 'hors fenêtre');
  assert.notEqual(st(jugerEntreesLMNP({ entrees: [e('bunq Courbevoie', '2031-10-04', 373.08)], releves })), 'classée', 'compte d\'un autre bien');
  assert.notEqual(st(jugerEntreesLMNP({ entrees: [e('bunq Arles', '2031-10-04', 373.08, 'Airbnb payout')], releves })), 'classée', 'autre plateforme');
  const deux = jugerEntreesLMNP({ entrees: [e('bunq Arles', '2031-10-04', 373.08), e('bunq Arles', '2031-10-05', 373.08)], releves });
  assert.ok(deux.lignes.every((l) => l.statut !== 'classée'), 'deux entrées pour un versement : question');
});

test('BLOQUANT D346 : rapport de conciergerie en deux fiches (une vide) : Σ montants dus = un versement, l\'entrée est expliquée seule', async () => {
  const { lireRapportConciergerie } = await import('../api/_compta_releve_conciergerie.js');
  const { normaliserReleves } = await import('../api/_compta_releves.js');
  const { jugerEntreesLMNP } = await import('../api/_lmnp_entrees.js');
  const fiche = (prop, enc, menage, com, conso, du) => `Rapport de gestion mensuel Période : Septembre 2031 Propriété ${prop} Résumé financier REVENUS Total encaissé sur les plateformes ${enc} € FRAIS DÉDUITS Frais de ménage facturés -${menage} € Prestation de blanchisserie professionnelle – lavage du linge facturée -0.00 € Commission conciergerie -${com} € (22% sur 0.00 €) Frais de consommables -${conso} € Remise +0.00 € MONTANT DÛ AU CLIENT ${du} € Cleerz - Conciergerie immobilière Page 1 / 2`;
  const r1 = lireRapportConciergerie(fiche('Annonce Un', '0.00', '0.00', '0.00', '0.00', '0.00'), '2031-09 (fiche1).pdf');
  const r2 = lireRapportConciergerie(fiche('Annonce Deux', '2213.85', '300.00', '421.06', '26.40', '1466.39'), '2031-09 (fiche2).pdf');
  assert.deepEqual([r1.erreurs, r2.erreurs], [[], []], 'fiche vide lue sans erreur');
  const biens = [{ id: 'cbv', nom: 'Courbevoie', nuits: { conciergerie: ['Annonce Un', 'Annonce Deux'] } }];
  const rel = normaliserReleves({ rapports: [r1, r2], biens, regles: { versements: { conciergerie: { type: 'rapport' } } } });
  const v = rel.versements.find((x) => x.centimes === 146639);
  assert.ok(v, 'un versement de 1 466,39 € (fiche vide comprise)'); assert.equal(v.du, '2031-10-01');
  const r = jugerEntreesLMNP({ entrees: [{ compte: 'bunq Courbevoie', date: '2031-10-01', montant: 1466.39, libelle: 'CLEERZ SAS virement', sens: 'credit' }], releves: rel });
  assert.equal(r.lignes[0].statut, 'classée');
});
