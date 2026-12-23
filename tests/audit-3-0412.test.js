// Audit 3 du 04/12/2026 : deux familles de fautes et le détail des écarts avec le FEC de Fideliance.
//  A1. un montant dans un nom de fichier (« - 2040,00 € - ») était lu comme l'année du papier ;
//  A2. un mail de demande était refusé pour une année citée n'importe où (vœux, échéance, relance, historique cité) ;
//  B.  LMNP : « date hors de l'année » signalée sur des lignes qui n'entrent pas dans les totaux ;
//  FEC : comparerFEC dit OÙ naît un écart (recettes bien par bien, charges ligne de liasse par ligne).
// Fonctions pures, aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MOI } from './aide-adresses.js';
const L = await import('../api/_lmnp.js');
const G = await import('../api/_gestion.js');
const { nomDoc } = await import('../api/_boite.js');
const { parseFEC, comparerFEC, detailFEC, reglesFEC } = await import('../api/_fec.js');
const { LMNP } = await import('../api/_config.js');
const { BIENS, cases, trouverAilleurs, calculerChiffres, sansMontants, anneesDemandees, periodeDuDocument } = L;
const { SOCIETES, demandeDe, casesGestion, texteEcrit } = G;

const AUJ = '2026-12-04';
const dl = (b, d) => BIENS.find((x) => x.id === b).docs.find((x) => x.id === d);
const dg = (s, g, d) => SOCIETES[s].groupes.find((x) => x.id === g).docs.find((x) => x.id === d);
const etat = (cs, per) => (cs.find((c) => c.periode === per) || {}).etat;

// ---------- A1 : montants dans les noms ----------
test('A1 : un montant (2015,40 €, 2061,55 €, 2048,00 €, 2040,00 €) ne change pas la période', () => {
  const nom = (jour, emetteur, objet, montant, entite) => nomDoc({ jour, emetteur, objet, montant, entite, ext: '.pdf' });
  const essais = [
    [dl('lehavre', 'copro'), nom('2026-04-02', 'YS Immobilier', 'Appel de fonds copropriété', '2015.40', 'Le Havre'), 2026, '2026-T2', false],
    [dl('lehavre', 'copro'), nom('2026-04-02', 'YS Immobilier', 'Appel de fonds copropriété', '1980.40', 'Le Havre'), 2026, '2026-T2', false],
    [dl('lehavre', 'crg'), nom('2026-04-10', 'Cabinet Poulet', 'Relevé de gérance', '2061.55', 'Le Havre'), 2026, '2026-03', false],
    [dl('lehavre', 'tf'), nom('2026-09-15', 'DGFiP', 'Taxe foncière', '2048.00', 'Le Havre'), 2026, '2026', false],
    [dg('fci', 'frais', 'fideliance'), nom('2026-03-15', 'Fideliance', 'Honoraires', '2040.00', 'FCI'), 2025, '2025', true],
    [dg('fci', 'frais', 'fideliance'), nom('2026-03-15', 'Fideliance', 'Honoraires', '1840.00', 'FCI'), 2025, '2025', true]
  ];
  for (const [doc, n, an, per, gestion] of essais) {
    const fs = [{ id: 'x1abcd', nom: n, lien: 'l', dossier: 'd', modifie: '2026-04-02T10:00:00Z' }];
    assert.equal(etat(gestion ? casesGestion(doc, fs, an, AUJ) : cases(doc, fs, an, AUJ), per), 'ok', n);
  }
});

test('A1 : « Taxe foncière - 2025,00 € » datée de 2026 = taxe 2026, pas 2025 (cases et recherche partout)', () => {
  const doc = dl('lehavre', 'tf');
  const f = { id: 'a1abcd', nom: '2026-09-15 - DGFiP - Taxe foncière - 2025,00 € - Le Havre.pdf', lien: 'l', dossier: 'LMNP/111-Le Havre - Raspail' };
  assert.equal(cases(doc, [f], 2025, AUJ)[0].etat, 'manque');
  assert.equal(cases(doc, [f], 2026, AUJ)[0].etat, 'ok');
  assert.equal(trouverAilleurs(doc, { periode: '2025', libelle: '2025', etat: 'manque' }, [f], /havre|raspail/i), null);
});

test('A1 : sansMontants retire les montants, jamais les dates ni les années', () => {
  assert.doesNotMatch(sansMontants('Honoraires - 2040,00 € - FCI'), /2040/);
  assert.doesNotMatch(sansMontants('Taxe 2 040 € Le Havre'), /040/);
  assert.doesNotMatch(sansMontants('Facture 1.980,40 EUR'), /980/);
  assert.doesNotMatch(sansMontants('Appel 2025 €'), /2025/);
  for (const t of ['Relevé 2026.03', 'Relevé 2026 03', 'Taxe foncière 2025', 'du 02_01_2026', 'AF T2 2026', 'Taxe foncière 2025 2 040 €']) assert.match(sansMontants(t), /20(25|26)/, t);
  assert.equal(periodeDuDocument('2026-04-10 - Relevé - 2026,10 € - X.pdf', { an: 2026, mois: 4, jour: 10 }, { freq: 'an-1' }).annee, 2025);
});

// ---------- A2 : demandes envoyées par mail ----------
const P = 'Franck Chelli <' + MOI + '>, Cabinet Fideliance <contact@fideliance.fr>';
const fci = SOCIETES.fci.attendu;
const perso = SOCIETES.perso;
const entP = { test: (t) => !perso.horsMails.test(t) };
const mail = (titre, texte, quand) => [{ personnes: P, titre, texte, quand }];
const SIGNATURE = '\n\nBien cordialement,\nFranck Chelli\nPrésident — FCI SASU\n12 rue de la Paix, 75002 Paris\nTél. 06 20 26 14 15 · SIRET 812 345 678 00025';

test('A2 : demandes réelles qui DOIVENT compter (vœux, échéance, relance, signature, historique cité)', () => {
  const bilan = dg('fci', 'comptes', 'bilan'), fec = dg('fci', 'comptes', 'fec'), rel = dg('fci', 'banque', 'releve'), avis = dg('perso', 'declaration', 'avis');
  const doivent = [
    ['vœux', bilan, '2025', mail('Bilan FCI', 'Bonjour Christophe,\nPouvez-vous m’envoyer le bilan et la liasse de FCI ?\nBonne année 2026 !\nFranck', '2026-01-08T09:00:00Z')],
    ['meilleurs vœux pour 2026', bilan, '2025', mail('Comptes FCI', 'Bonjour Christophe,\nTout d’abord, meilleurs vœux pour 2026 !\nPourriez-vous m’envoyer le bilan et la liasse fiscale de FCI dès qu’ils sont prêts ?' + SIGNATURE, '2026-01-12T09:00:00Z')],
    ['échéance en mots', fec, '2025', mail('FCI - FEC', 'Bonjour,\nMerci de m’envoyer le FEC de FCI avant le 15 mai 2026 pour ma déclaration.\nFranck', '2026-04-02T09:00:00Z')],
    ['FEC 2025 + échéance', fec, '2025', mail('FEC FCI', 'Bonjour Viviane,\nMerci de me transmettre le FEC 2025 de FCI avant le 30 avril 2026, date limite de ma déclaration.' + SIGNATURE, '2026-03-20T09:00:00Z')],
    ['relance datée en mots', fec, '2025', mail('Relance FEC FCI', 'Bonjour,\nSuite à ma demande du 4 novembre 2026, pouvez-vous m’envoyer le FEC de FCI ?\nFranck', '2026-11-20T09:00:00Z')],
    ['relance datée en chiffres', bilan, '2025', mail('Bilan FCI - relance', 'Bonjour,\nJe reviens vers vous suite à mon mail du 12/03/2026 : je n’ai toujours pas reçu le bilan de FCI. Pouvez-vous me l’envoyer ?' + SIGNATURE, '2026-04-15T09:00:00Z')],
    ['comme demandé le 3 février 2026', bilan, '2025', mail('FCI', 'Bonjour Viviane,\nComme demandé le 3 février 2026, merci de m’envoyer la plaquette de FCI.\nFranck', '2026-03-01T09:00:00Z')],
    ['exercice clos le 31/12/2025', bilan, '2025', mail('FCI', 'Bonjour, pouvez-vous m’envoyer le bilan de l’exercice clos le 31/12/2025 de FCI ?', '2026-05-01T09:00:00Z')],
    ['exercice clos le 31 décembre 2025', bilan, '2025', mail('FCI', 'Bonjour, pouvez-vous m’envoyer la liasse de FCI (exercice clos le 31 décembre 2025) ?', '2026-05-01T09:00:00Z')],
    ['réponse citée (en-tête sur 2 lignes)', bilan, '2025', mail('RE: Bilan FCI', 'Bonjour, pouvez-vous m’envoyer le bilan de FCI svp ?\nFranck\n\nLe mar. 4 nov. 2026 à 10:12, Cabinet Fideliance <\ncontact@fideliance.fr> a écrit :\n> Bonjour, voici la plaquette 2024.', '2026-11-05T09:00:00Z')],
    ['réponse citée (Outlook « De : »)', bilan, '2025', mail('RE: plaquette', 'Merci Viviane. Pouvez-vous m’envoyer aussi le bilan de FCI ?\n\nDe : Viviane Sombrail\nEnvoyé : lundi 2 mars 2026\nObjet : plaquette 2024 FCI\nBonjour, ci-joint la plaquette 2024.', '2026-03-03T09:00:00Z')],
    ['lignes citées « > »', bilan, '2025', mail('Bilan FCI', 'Pouvez-vous m’envoyer le bilan de FCI ?\n> liasse 2024 envoyée le mois dernier', '2026-03-03T09:00:00Z')],
    ['relance qui cite l’ancienne et la nouvelle année', bilan, '2025', mail('Bilan FCI', 'Bonjour, merci pour le bilan 2024 reçu l’an dernier. Pouvez-vous m’envoyer le bilan 2025 de FCI ?', '2026-05-03T09:00:00Z')],
    ['relevé de décembre + vœux', rel, '2025-12', mail('Relevé FCI décembre', 'Bonjour,\nPeux-tu m’envoyer le relevé de décembre du compte FCI ?\nBonne année 2026\nFranck', '2026-01-06T09:00:00Z')]
  ];
  for (const [lbl, doc, periode, envois] of doivent) assert.ok(demandeDe(doc, { etat: 'manque', periode }, envois, fci), lbl);
  // avis d'impôt : la case 2026 est l'avis sur les revenus 2025
  const m = mail('Avis d’impôt', 'Bonjour,\nPouvez-vous me transmettre mon avis d’impôt sur les revenus 2025 ?\nFranck', '2026-09-10T09:00:00Z');
  assert.ok(demandeDe(avis, { etat: 'manque', periode: '2026' }, m, entP), 'avis 2026 = revenus 2025');
  assert.equal(demandeDe(avis, { etat: 'manque', periode: '2025' }, m, entP), null, 'avis 2025 ≠ revenus 2025');
});

test('A2 : demandes d’un papier d’une AUTRE année qui ne doivent PAS compter', () => {
  const bilan = dg('fci', 'comptes', 'bilan'), fec = dg('fci', 'comptes', 'fec'), appro = dg('fci', 'comptes', 'appro');
  const jamais = [
    ['liasse fiscale 2024', bilan, mail('FCI - liasse', 'Bonjour Viviane, peux-tu m’envoyer la liasse fiscale 2024 de FCI ? Je ne l’ai jamais reçue.' + SIGNATURE, '2026-06-20T08:00:00Z')],
    ['bilan de l’exercice 2024', bilan, mail('Bilan FCI', 'Bonjour, pouvez-vous m’envoyer le bilan de l’exercice 2024 de FCI ?', '2026-02-10T08:00:00Z')],
    ['exercice clos le 31 décembre 2024', bilan, mail('FCI', 'Pouvez-vous m’envoyer la plaquette de FCI de l’exercice clos le 31 décembre 2024 ?', '2026-02-10T08:00:00Z')],
    ['FEC 2024 malgré l’échéance 2026', fec, mail('FEC', 'Merci de m’envoyer le FEC 2024 de FCI avant le 15 mai 2026.', '2026-04-10T08:00:00Z')],
    ['bilan 2026', bilan, mail('FCI', 'Pouvez-vous déjà préparer le bilan 2026 de FCI ?', '2026-10-10T08:00:00Z')],
    ['approbation des comptes 2024', appro, mail('FCI', 'Pouvez-vous m’envoyer l’approbation des comptes 2024 de FCI ?', '2026-03-10T08:00:00Z')]
  ];
  for (const [lbl, doc, envois] of jamais) assert.equal(demandeDe(doc, { etat: 'manque', periode: '2025' }, envois, fci), null, lbl);
});

test('A2 : anneesDemandees — seules les années collées au papier ; formulaires exclus', () => {
  assert.deepEqual(anneesDemandees('Bonne année 2026 ! le bilan svp, avant le 15 mai 2026, suite au 04/11/2026'), []);
  assert.deepEqual(anneesDemandees('la liasse fiscale 2024 et le bilan 2025'), [2024, 2025]);
  assert.deepEqual(anneesDemandees('la liasse 2033 et la 2065'), []);
  assert.deepEqual(anneesDemandees('avis d’impôt sur les revenus 2025', { freq: 'an' }), [2026]);
  assert.deepEqual(anneesDemandees('attestation des revenus 2025', { freq: 'an', apres: 4 }), [2025]);
});

test('A2 : texteEcrit coupe l’historique cité, même quand l’en-tête tient sur deux lignes', () => {
  assert.equal(texteEcrit('Merci !\n\nLe mar. 4 nov. 2026 à 10:12, Cabinet <\ncontact@x.fr> a écrit :\n> ancien').trim(), 'Merci !');
  assert.equal(texteEcrit('Merci !\nLe 4 nov. 2026 à 10:12, Viviane <v@x.fr> a écrit :\n> ancien').trim(), 'Merci !');
  assert.equal(texteEcrit('Thanks\n\nOn Tue, Nov 4, 2026 at 10:12 AM Viviane <\nv@x.fr> wrote:\n> old').trim(), 'Thanks');
  assert.equal(texteEcrit('Bonjour\n> cité\nFranck').trim(), 'Bonjour\nFranck');
});

// ---------- B : lignes hors des totaux d'une autre année ----------
test('B : une ligne qui n’entre pas dans les totaux peut être d’une autre année (Compté=Non, À amortir « déjà compté »)', () => {
  const r = calculerChiffres({ an: 2026, charges: [], amortissements: [], reports: [], recettes: [
    { Date: '2027-01-05', Bien: 'Le Havre', Source: 'Cabinet Poulet', Objet: 'Loyer décembre 2026 (versé en janvier 2027)', Montant: 620, 'Compté': 'Non', Remarque: 'encaissé en 2027 : compté en 2027' }] });
  assert.deepEqual(r.erreurs, []); assert.equal(r.total.recettes, 0);
  const c = calculerChiffres({ an: 2026, recettes: [], amortissements: [], reports: [], charges: [
    { Date: '2025-11-12', Bien: 'Arles', 'Catégorie': 'Équipement', Fournisseur: 'Boulanger', Objet: 'Lave-vaisselle', 'Montant TTC': 649, 'Déductible': 649, Traitement: 'À amortir', Remarque: 'déjà compté dans Amortissements' }] });
  assert.deepEqual(c.erreurs, []); assert.equal(c.total.amort, 0);
  // une ligne qui compte reste signalée
  const k = calculerChiffres({ an: 2026, charges: [], amortissements: [], reports: [], recettes: [
    { Date: '2027-01-05', Bien: 'Le Havre', Source: 'Poulet', Objet: 'Loyer', Montant: 620, 'Compté': 'Oui' }] });
  assert.ok(k.erreurs.some((e) => /hors de l'année 2026/.test(e)));
  const a = calculerChiffres({ an: 2026, recettes: [], amortissements: [], reports: [], charges: [
    { Date: '2025-11-12', Bien: 'Arles', 'Catégorie': 'Équipement', Fournisseur: 'Boulanger', Objet: 'Lave-vaisselle', 'Montant TTC': 649, 'Déductible': 649, Traitement: 'À amortir', Remarque: '' },
    { Date: '2025-11-12', Bien: 'Arles', 'Catégorie': 'Entretien', Fournisseur: 'X', Objet: 'Ménage', 'Montant TTC': 50, 'Déductible': 50, Traitement: 'Charge', Remarque: '' }] });
  assert.equal(a.erreurs.filter((e) => /hors de l'année/.test(e)).length, 3, a.erreurs.join(' | '));
});

// ---------- FEC : d'où vient l'écart ----------
const EN = ['JournalCode', 'JournalLib', 'EcritureNum', 'EcritureDate', 'CompteNum', 'CompteLib', 'CompAuxNum', 'CompAuxLib', 'PieceRef', 'PieceDate', 'EcritureLib', 'Debit', 'Credit', 'EcritureLet', 'DateLet', 'ValidDate', 'Montantdevise', 'Idevise'];
const ligne = (n, cpt, lib, d, c) => ['OD', 'J', n, '20251231', cpt, lib, '', '', 'P' + n, '20251231', 'ecr ' + n, d, c, '', '', '20251231', '', ''].join('\t');
const FEC = [EN.join('\t'),
  ligne(1, '706100', 'LOYERS LE HAVRE', '0,00', '1000,00'), ligne(1, '512000', 'Banque', '1000,00', '0,00'),
  ligne(2, '706200', 'STUDIO MONTEVRAIN', '0,00', '500,00'), ligne(2, '512000', 'Banque', '500,00', '0,00'),
  ligne(3, '706300', 'LOCATION HABITATION PRINCIPALE', '0,00', '800,00'), ligne(3, '512000', 'Banque', '800,00', '0,00'),
  ligne(4, '706400', 'COURBEVOIE', '0,00', '300,00'), ligne(4, '512000', 'Banque', '300,00', '0,00'),
  ligne(5, '706500', 'LOYERS ARLES', '0,00', '200,00'), ligne(5, '512000', 'Banque', '200,00', '0,00'),
  ligne(6, '758000', 'PRODUITS DIVERS', '0,00', '10,00'), ligne(6, '512000', 'Banque', '10,00', '0,00'),
  ligne(7, '606100', 'EDF', '100,00', '0,00'), ligne(7, '615000', 'ENTRETIEN', '50,00', '0,00'), ligne(7, '635120', 'TAXE FONCIERE', '400,00', '0,00'),
  ligne(7, '661100', 'INTERETS EMPRUNT', '120,00', '0,00'), ligne(7, '512000', 'Banque', '0,00', '670,00'),
  ligne(8, '681120', 'DOTATION', '200,00', '0,00'), ligne(8, '281300', 'Amort', '0,00', '200,00')].join('\n');

test('FEC : recettes bien par bien et charges ligne de liasse par ligne, avec les comptes (config, pas de code)', () => {
  const r = parseFEC(FEC);
  assert.deepEqual(r.erreurs, []);
  const regles = reglesFEC(BIENS, LMNP.fecComptes);
  const outil = { recettes: 275000, charges: 64000, amort: 20000,
    recettesParBien: { 'Le Havre': 100000, 'Montévrain': 45000, 'Saint-Maurice': 80000, 'Arles': 20000, 'Courbevoie': 30000 },
    chargesParLigne: { 242: 15000, 244: 37000, 294: 12000 } };
  const d = detailFEC(r, outil, regles);
  const poste = (l, p) => l.find((x) => x.poste === p);
  assert.equal(poste(d.recettes, 'Saint-Maurice').fec, 80000, 'LOCATION HABITATION PRINCIPALE = Saint-Maurice');
  assert.deepEqual(poste(d.recettes, 'Saint-Maurice').comptes.map((k) => k.num), ['706300']);
  for (const [p, num] of [['Le Havre', '706100'], ['Montévrain', '706200'], ['Courbevoie', '706400'], ['Arles', '706500']]) assert.deepEqual(poste(d.recettes, p).comptes.map((k) => k.num), [num], p);
  assert.deepEqual(d.ecarts.map((x) => [x.type, x.poste, x.ecart]), [['recettes', 'Montévrain', 5000], ['recettes', 'produits rattachés à aucun bien', 1000], ['charges', 'ligne 244', 3000]]);
  assert.deepEqual(poste(d.charges, 'ligne 242').comptes.map((k) => k.num), ['606100', '615000']);
  assert.deepEqual(poste(d.charges, 'ligne 294').comptes.map((k) => k.num), ['661100']);
  // la somme des postes redonne les totaux
  assert.equal(d.recettes.reduce((s, x) => s + x.fec, 0), r.produits);
  assert.equal(d.charges.reduce((s, x) => s + x.fec, 0), r.chargesHorsAmort);
  // comparerFEC : l'écart de recettes dit où il naît ; sans règles, rien ne change (anciens appels)
  const c = comparerFEC(r, outil, {}, regles);
  const rec = c.ecarts.find((x) => /^recettes/.test(x.detail));
  assert.deepEqual(rec.ou.map((x) => x.poste), ['Montévrain', 'produits rattachés à aucun bien']);
  assert.match(rec.detail, /dont Montévrain \+50,00 € \(FEC \+500,00 € : 706200\)/);
  assert.deepEqual(c.ecarts.find((x) => /^charges/.test(x.detail)).ou.map((x) => x.poste), ['ligne 244']);
  const sans = comparerFEC(r, outil, {});
  assert.ok(sans.ecarts.every((x) => !x.ou) && !sans.detail);
});
