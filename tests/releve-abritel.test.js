// D340 (Franck 15/12/2026 12 h 21 : « pièce + mouvement bancaire ») : relevé des versements Abritel (CSV « ; », deux formes
// vues en 2026) = pièce de chaque loyer Abritel ; loyer = montant brut, retenues = déductions, brut − déductions = paiement ;
// mois = mois du versement. Un loyer Abritel n'est prouvé que par ce relevé + le crédit du versement (payeursParReleve).
// Année, numéros et noms fictifs (dépôt public).
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { lireReleveAbritel } = await import('../api/_compta_releve_abritel.js');
const { normaliserReleves, dossierDeLAn } = await import('../api/_compta_releves.js');
const { rapprocherLoyers } = await import('../api/_compta_paiements.js');

const RECAP = `"N° de propriété";"N° du logement";"Adresse";"N° de réservation";"Traveler First Name";"Traveler Last Name";"Statut de réservation";"Arrivée";"Départ";"Nuitées";"Date de paiement";"Montant brut de la réservation";"Déductions";"Montant du paiement";"Lodging Tax Owner Remits";"Impôts retenus";"Devise de paiement"
"900001";"1";"1 rue A";"HA-AAA111";"x";"y";"Réservée";"3 avril 2031";"6 avril 2031";"3";"4 avril 2031";"420.00";"41.38";"378.62";"0.00";"0.00";"EUR"
"900002";"2";"2 rue B";"HA-BBB222";"x";"y";"Annulée";"6 juillet 2031";"12 juillet 2031";"0";"7 juillet 2031";"708.00";"69.79";"638.21";"0.00";"0.00";"EUR"
`;
const COPIE = `﻿Lu sur le site, Relevés et rapports, le 15/12/2031
Hébergement;Réservation;Voyageur;Date réservation ou séjour (page Abritel);Nuits;Montant brut;Déductions;Paiement;Date de versement;Compte;Référence
900001;HA-AAA111;x;3 avr. 2031;3;420,00;-41,38;378,62;4 avr. 2031;****0000;uuid-1
900001;HA-CCC333;x;31 déc. 2030;1;168,00;-16,55;151,45;1 janv. 2031;****0000;uuid-2
`;

test('Abritel : récapitulatif du site lu (brut, déductions, paiement, mois du versement) ; réservation annulée = à vérifier', () => {
  const r = lireReleveAbritel(RECAP, 'recap.csv');
  assert.deepEqual(r.versements, [{ ref: 'HA-AAA111', date: '2031-04-04', centimes: 37862 }]);
  assert.deepEqual(r.lignes, [{ cleBien: '900001', mois: '2031-04', loyer: 42000, retenues: 4138, ref: 'HA-AAA111' }]);
  assert.equal(r.erreurs.length, 1); assert.match(r.erreurs[0], /HA-BBB222 (\(versement [0-9,]+ €\) )?annulée ou à 0 nuit/, 'annulée payée puis remboursée au voyageur : jamais comptée');
  const zero = lireReleveAbritel(COPIE.replace('HA-CCC333;x;31 déc. 2030;1;', 'HA-CCC333;x;31 déc. 2030;0;'), 'copie.csv');
  assert.deepEqual(zero.lignes.map((l) => l.ref), ['HA-AAA111']); assert.match(zero.erreurs[0], /HA-CCC333 (\(versement [0-9,]+ €\) )?annulée ou à 0 nuit/);
});

test('Abritel : relevé recopié (ligne « Lu sur » avant les en-têtes, déductions négatives, dates « 4 avr. ») lu pareil', () => {
  const r = lireReleveAbritel(COPIE, 'copie.csv');
  assert.deepEqual(r.erreurs, []);
  assert.deepEqual(r.lignes.map((l) => [l.ref, l.mois, l.loyer, l.retenues]), [['HA-AAA111', '2031-04', 42000, 4138], ['HA-CCC333', '2031-01', 16800, 1655]]);
  assert.deepEqual(r.versements.map((v) => [v.ref, v.date, v.centimes]), [['HA-AAA111', '2031-04-04', 37862], ['HA-CCC333', '2031-01-01', 15145]]);
});

test('Abritel : rien deviné (en-têtes, somme fausse, devise, taxe retenue, date illisible, réservation en double)', () => {
  assert.match(lireReleveAbritel('a;b;c\n1;2;3', 'x.csv').erreurs[0], /en-têtes du relevé Abritel introuvables/);
  const ligne = (brut, ded, paye, devise = 'EUR', taxe = '0.00', date = '4 avril 2031', ref = 'HA-Z') => `"900001";"1";"a";"${ref}";"x";"y";"Réservée";"3 avril 2031";"6 avril 2031";"3";"${date}";"${brut}";"${ded}";"${paye}";"${taxe}";"0.00";"${devise}"`;
  const tete = RECAP.split('\n')[0];
  for (const [l, motif] of [[ligne('420.00', '41.38', '378.63'), /≠ paiement/], [ligne('420.00', '41.38', '378.62', 'USD'), /devise/], [ligne('420.00', '41.38', '378.62', 'EUR', '5.00'), /taxe retenue/], [ligne('420.00', '41.38', '378.62', 'EUR', '0.00', '4/4/2031'), /illisible/]]) {
    const r = lireReleveAbritel(`${tete}\n${l}\n`, 'x.csv');
    assert.equal(r.versements.length, 0, String(motif)); assert.equal(r.lignes.length, 0); assert.match(r.erreurs[0], motif); assert.match(r.erreurs[0], /HA-Z|\?/);
  }
  const d = lireReleveAbritel(`${tete}\n${ligne('420.00', '41.38', '378.62')}\n${ligne('100.00', '0', '100.00')}\n`, 'x.csv');
  assert.equal(d.versements.length, 0, 'réservation en double : aucune des deux lignes'); assert.equal(d.lignes.length, 0); assert.match(d.erreurs[0], /deux fois/);
});

test('Abritel : n° de propriété → bien par nuits.versements.abritel.biens ; même versement dans deux fichiers pris une fois', () => {
  const BIENS = [{ id: 'bienA', nom: 'Bien A', nomCourt: 'A', nuits: {} }, { id: 'bienB', nom: 'B', nuits: {} }];
  const REGLES = { versements: { abritel: { type: 'hebergement', biens: { bienA: ['900001'], bienB: ['900002'] } } } };
  const n = normaliserReleves({ biens: BIENS, regles: REGLES, lus: { abritel: [{ nom: 'recap.csv', res: lireReleveAbritel(RECAP, 'recap.csv') }, { nom: 'copie.csv', res: lireReleveAbritel(COPIE, 'copie.csv') }] } });
  assert.deepEqual(n.versements.map((v) => [v.id, v.centimes]).sort(), [['abritel|HA-AAA111', 37862], ['abritel|HA-CCC333', 15145]]);
  assert.deepEqual(n.lignes.map((l) => [l.bien, l.mois, l.loyer]).sort(), [['A', '2031-01', 16800], ['A', '2031-04', 42000]]);
  const B = normaliserReleves({ biens: BIENS, regles: REGLES, lus: { abritel: [{ nom: 'b.csv', res: lireReleveAbritel(RECAP.replace('"900001";"1";"1 rue A";"HA-AAA111"', '"900002";"1";"1 rue A";"HA-AAA111"'), 'b.csv') }] } });
  assert.deepEqual(B.lignes.map((l) => l.bien), ['B'], 'n° de propriété de l\'autre bien → autre bien');
});

test('Abritel : loyer brut + frais du registre prouvés par le relevé ET le crédit ; registre au net ou sans relevé = hors trésorerie', () => {
  const releves = { versements: [{ id: 'abritel|HA-AAA111', payeur: 'abritel', du: '2031-04-03', au: '2031-04-11', centimes: 37862 }], lignes: [{ payeur: 'abritel', bien: 'A', mois: '2031-04', loyer: 42000, retenues: 4138, versement: 'abritel|HA-AAA111' }] };
  const base = { retenu: /abritel/i, parReleve: /abritel/i, an: 2031, credits: [{ date: '2031-04-06', montant: 378.62, sens: 'credit', libelle: 'VIR ABRITEL HOMEAWAY', compte: 'COMMUN' }] };
  const brut = { id: 'L1', bien: 'A', date: '2031-04', source: 'Abritel', objet: 'Séjour avril', montant: 42000 };
  const frais = { id: 'R1', bien: 'A', date: '2031-04-04', fournisseur: 'Abritel', justificatif: 'Relevé CSV', montant: 4138 };
  const ok = rapprocherLoyers({ ...base, loyers: [brut], retenues: [frais], releves });
  assert.equal(ok.get('L1').comment, 'releve'); assert.ok(ok.retenuesPrises.has('R1'), 'frais = déductions du relevé : prouvés');
  const net = rapprocherLoyers({ ...base, loyers: [{ ...brut, montant: 378.62 }], retenues: [], releves });
  assert.equal(net.get('L1'), undefined, 'registre au net (378,62) ≠ brut du relevé : rien de prouvé, jamais le crédit seul');
  const sans = rapprocherLoyers({ ...base, loyers: [{ ...brut, montant: 378.62 }], retenues: [], releves: null });
  assert.equal(sans.get('L1'), undefined, 'sans relevé Abritel, le virement seul ne prouve rien (D257)');
});

test('Abritel : dossier de l\'année (gabarits <an>, <aa>)', () => {
  assert.equal(dossierDeLAn('X/LMNP<aa>/Recettes', 2031), 'X/LMNP31/Recettes');
  assert.equal(dossierDeLAn('Y/<an>', 2031), 'Y/2031');
});

test('Abritel (relecture) : réservation en erreur dans un fichier jamais prise d\'un autre ; colonnes exigées ; montant négatif', () => {
  const BIENS = [{ id: 'bienA', nom: 'A', nuits: {} }];
  const REGLES = { versements: { abritel: { type: 'hebergement', biens: { bienA: ['900001'] } } } };
  const annulee = RECAP.replace('"Réservée";"3 avril 2031"', '"Annulée";"3 avril 2031"');
  const n = normaliserReleves({ biens: BIENS, regles: REGLES, lus: { abritel: [{ nom: 'a.csv', res: lireReleveAbritel(annulee, 'a.csv') }, { nom: 'b.csv', res: lireReleveAbritel(COPIE, 'b.csv') }] } });
  assert.ok(!n.versements.some((v) => v.id === 'abritel|HA-AAA111'), 'annulée dans le récapitulatif : pas prise depuis la copie');
  assert.ok(n.versements.some((v) => v.id === 'abritel|HA-CCC333'), 'les autres réservations restent');
  const sansStatut = RECAP.split('\n').map((l) => l.split(';').filter((_, i) => i !== 6).join(';')).join('\n');
  assert.match(lireReleveAbritel(sansStatut, 'x.csv').erreurs[0], /en-têtes/, 'colonne Statut absente : fichier illisible');
  const neg = lireReleveAbritel(COPIE.replace('420,00;-41,38;378,62', '-420,00;0;-420,00'), 'x.csv');
  assert.ok(!neg.lignes.some((l) => l.ref === 'HA-AAA111')); assert.match(neg.erreurs[0], /HA-AAA111/);
});
