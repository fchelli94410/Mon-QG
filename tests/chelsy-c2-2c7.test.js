// Lot C2-2c7 : loyer du bureau (famille 6) relié par l'avenant de convention de loyer lu et contrôlé (compta/faits/convention-loyer.js,
// compta/faits/banque-entite.js › jugerLoyers). Données inventées (noms, références, montants, empreintes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { lireConventionLoyer, faitsConventionLoyer, lectureConventionLoyer, VERSION_CONVENTION_LOYER } from '../compta/faits/convention-loyer.js';
import { jugerBanqueEntite, PAR_CONVENTION, RAISONS, VERSION_BANQUE_ENTITE } from '../compta/faits/banque-entite.js';
import { LECTEURS } from '../api/_compta_faits_documents.js';

const req = createRequire(import.meta.url);
const SHA = 'a'.repeat(64), AUTRE = 'b'.repeat(64);
const CFGDOC = { reference: 'CI123456', beneficiaire: 'Société Exemple', signes: [SHA] };
const TEXTE = `AVENANT 2
CONVENTION DE PRET A USAGE
C1123456
ENTRE LES SOUSSIGNES :
e Monsieur Jean DUPONT, 1 rue de la Paix, 75000 Paris
Ci-après dénommé « LE PRETEUR », d'une part,
e La Société « Société Exemple »,
Ci-après dénommée « LA SOCIETE BENEFICIAIRE »,
ARTICLE 5 - REMBOURSEMENT DES FRAIS
A partie du 01 mars 2027 le loyer mensuel convenu entre les deux parties est fixé à 321 € TTC.
Fait à Paris, Le 15/02/28
LE PRETEUR LA SOCIETE BENEFICIAIRE
Monsieur Jean DUPONT
`;

test('2c7-1 : version du lecteur en config ; lecteur et banque changés de version', () => {
  assert.equal(VERSION_CONVENTION_LOYER, req('../config/lecteurs.json').conventionloyer);
  assert.equal(VERSION_CONVENTION_LOYER, 'convention-loyer-v1');
  assert.equal(VERSION_BANQUE_ENTITE, 'banque-entite-10');
  assert.ok(LECTEURS['convention-loyer']);
});

test('2c7-2 : avenant lu (OCR « C1 », « A partie », année à 2 chiffres) : parties, loyer, effet, signature, aucun à prouver', () => {
  const r = lireConventionLoyer(TEXTE, CFGDOC, SHA);
  assert.deepEqual(r.aProuver, []);
  assert.equal(r.reference, 'CI123456'); assert.equal(r.beneficiaire, 'Société Exemple'); assert.equal(r.preteur, 'Jean DUPONT');
  assert.equal(r.mensuel, 32100); assert.equal(r.effet, '2027-03-01'); assert.equal(r.signe, '2028-02-15');
  assert.equal(lireConventionLoyer(TEXTE.replace('321 €', '321,50 €'), CFGDOC, SHA).mensuel, 32150); // inventé
});

test('2c7-3 : contrôles : signature non vue, autre référence, autre bénéficiaire, loyer en double ou absent, sans « AVENANT », mois illisible', () => {
  const ap = (/** @type {string} */ t, c = CFGDOC, s = SHA) => lireConventionLoyer(t, c, s).aProuver;
  assert.ok(ap(TEXTE, CFGDOC, AUTRE).some((x) => /signature non vue/.test(x)));
  assert.ok(ap(TEXTE, { ...CFGDOC, reference: 'CI999999' }).some((x) => /référence différente/.test(x)));
  assert.ok(ap(TEXTE, { ...CFGDOC, beneficiaire: 'Autre' }).some((x) => /bénéficiaire différent/.test(x)));
  assert.ok(ap(`${TEXTE}\nle loyer mensuel est fixé à 400 € TTC.`).some((x) => /loyer mensuel non lu une seule fois/.test(x)));
  assert.ok(ap(TEXTE.replace('fixé à 321 € TTC', 'fixé ailleurs')).some((x) => /loyer mensuel non lu/.test(x)));
  assert.ok(ap(TEXTE.replace('AVENANT 2', 'CONTRAT')).some((x) => /format non lu/.test(x)));
  assert.ok(ap(TEXTE.replace('01 mars 2027', '01 marsx 2027')).some((x) => /mois de la date d'effet illisible/.test(x)));
  assert.ok(ap(TEXTE.replace('Fait à Paris, Le 15/02/28', '')).some((x) => /date de signature non lu/.test(x)));
});

test('2c7-4 : faits puis lecture ; année et couverture du contrat (touche l\'exercice dès la date d\'effet)', () => {
  const f = faitsConventionLoyer({ texte: TEXTE, octetsSha: SHA, nom: 'x.pdf', id: 'id1', cfg: CFGDOC, origine: 'ocr' });
  assert.deepEqual(f.aProuver, []);
  const lu = lectureConventionLoyer(f.faits);
  assert.equal(lu.mensuel, 32100); assert.equal(lu.effet, '2027-03-01'); assert.equal(lu.preteur, 'Jean DUPONT'); assert.equal(lu.au, null);
  const L = LECTEURS['convention-loyer'];
  assert.equal(L.annee(lu, 2029), '2029'); assert.equal(L.annee(lu, 2027), '2027'); assert.equal(L.annee(lu, 2026), null);
  assert.equal(L.couvre(lu, 2029), true); assert.equal(L.couvre(lu, 2026), false);
});

// classement : règle inventée de la famille 6
const CFG = { regles: [{ id: 'loyer-x', sens: 'debit', libelle: 'loyer x', famille: 6, categorie: { type: 'societe' } }] };
const LU = { mensuel: 32100, effet: '2027-03-01', preteur: 'Jean DUPONT' };
const ENTREE = (/** @type {any} */ lecture, doc = 'doc:conv') => ({ id: 'loyer', lecteur: 'convention-loyer', compte: 'cpt-x', familles: [6], doc: lecture ? doc : null, lecture });
const ligne = (/** @type {string} */ id, /** @type {string} */ date, montant = -32100, libelle = 'Virement Jean Dupont Loyer X', compte = 'cpt-x') => ({ id, compte, date, montant, libelle });
const juge = (/** @type {any[]} */ lignes, /** @type {any[]} */ annuels, autres = /** @type {any[]} */ ([])) => Object.fromEntries(jugerBanqueEntite({ an: 2029, lignes, autres, cfg: CFG, annuels }).lignes.map((l) => [l.id, l]));
const DOUZE = Array.from({ length: 12 }, (_, k) => ligne(`l${k}`, `2029-${String(k + 1).padStart(2, '0')}-10`));

test('2c7-5 : 12 loyers d\'un mois chacun au montant imprimé : tous reliés, raison et preuve écrites, même avec une jambe en face notée', () => {
  const autres = DOUZE.map((l) => ({ ...l, id: `a${l.id}`, compte: 'perso-x', montant: 32100 }));
  const j = juge(DOUZE, [ENTREE(LU)], autres);
  for (const l of DOUZE) { assert.equal(j[l.id].statut, 'reliee', l.id); assert.equal(j[l.id].raison, PAR_CONVENTION); assert.equal(j[l.id].preuve, 'doc:conv'); }
});

test('2c7-6 : montant différent, avant la date d\'effet, prêteur absent du libellé, deux loyers le même mois : à prouver avec la raison', () => {
  const j = juge([ligne('m', '2029-01-10', -32000), ligne('p', '2029-02-10', -32100, 'Virement Loyer X'), ligne('d1', '2029-03-05'), ligne('d2', '2029-03-20')], [ENTREE(LU)]);
  assert.match(j.m.raison, /montant différent du loyer mensuel imprimé/);
  assert.match(j.p.raison, /prêteur imprimé sur la convention absent du libellé/);
  for (const k of ['d1', 'd2']) assert.match(j[k].raison, /deux loyers ou plus dans le même mois/);
  for (const k of ['m', 'p', 'd1', 'd2']) assert.equal(j[k].statut, 'a-prouver');
  const av = juge([ligne('a', '2029-01-10')], [ENTREE({ ...LU, effet: '2029-06-01' })]);
  assert.match(av.a.raison, /avant la date d'effet/);
});

test('2c7-7 : aucune convention contrôlée de l\'exercice : à prouver ; sans entrée sur le compte : raison de la famille 6 inchangée', () => {
  assert.match(juge([ligne('x', '2029-01-10')], [ENTREE(null)]).x.raison, /aucune convention de loyer lue et contrôlée/);
  const sans = juge([ligne('x', '2029-01-10')], []);
  assert.equal(sans.x.statut, 'a-prouver'); assert.ok(sans.x.raison.startsWith(RAISONS[6]));
  const autreCompte = juge([ligne('x', '2029-01-10', -32100, 'Virement Jean Dupont Loyer X', 'cpt-y')], [ENTREE(LU)]);
  assert.ok(autreCompte.x.raison.startsWith(RAISONS[6]));
});

test('2c7-8 : config CHELSY : entrée « loyer » de famille 6, couverture contrat, motif du nom rangé, référence, bénéficiaire et empreinte signée', () => {
  const e = req('../config/classement-entites.json').entites.CHELSY.documents.find((/** @type {any} */ x) => x.id === 'loyer');
  assert.equal(e.lecteur, 'convention-loyer'); assert.deepEqual(e.familles, [6]); assert.equal(e.couverture, 'contrat');
  assert.ok(e.reference && e.beneficiaire && Array.isArray(e.signes) && e.signes.every((/** @type {string} */ s) => /^[0-9a-f]{64}$/.test(s)));
  assert.ok(!new RegExp(e.motif).test('2015 - Avenant convention loyer X.doc'));
});

test('2c7-9 (relecture, MOYEN 1) : un loyer annulé (famille 9) ou d\'un groupe d\'annulation ambigu n\'est jamais rejugé « reliée »', () => {
  const cfg = { regles: [{ id: 'annul-x', sens: 'credit', libelle: '^annul', famille: 9, categorie: { type: 'interne' } }, ...CFG.regles] };
  const lig = [ligne('v', '2029-01-10', -32100, 'Virement Jean Dupont Loyer X'), ligne('a', '2029-01-12', 32100, 'Annul. Virement Jean Dupont Loyer X')];
  const j = Object.fromEntries(jugerBanqueEntite({ an: 2029, lignes: lig, cfg, annuels: [ENTREE(LU)] }).lignes.map((l) => [l.id, l]));
  assert.equal(j.a.statut, 'annulee'); assert.equal(j.v.statut, 'annulee');
  const amb = [ligne('v1', '2029-01-10', -32100, 'Virement Jean Dupont Loyer X'), ligne('v2', '2029-01-11', -32100, 'Virement Jean Dupont Loyer X'), ligne('a1', '2029-01-12', 32100, 'Annul. Virement Jean Dupont Loyer X')];
  const k = Object.fromEntries(jugerBanqueEntite({ an: 2029, lignes: amb, cfg, annuels: [ENTREE(LU)] }).lignes.map((l) => [l.id, l]));
  for (const id of ['v1', 'v2']) assert.notEqual(k[id].statut, 'reliee', id);
});

test('2c7-10 (relecture, MOYEN 2) : prêteur = seule personne imprimée avant « PRETEUR » ; « Madame … représentée par Monsieur … » : à prouver', () => {
  const t = TEXTE.replace('e Monsieur Jean DUPONT, 1 rue de la Paix, 75000 Paris', 'e Madame Anne-Marie DURAND, représentée par Monsieur Jean DUPONT, 1 rue de la Paix');
  const r = lireConventionLoyer(t, CFGDOC, SHA);
  assert.ok(r.aProuver.includes('prêteur non lu une seule fois')); assert.equal(r.preteur, null);
  const m = lireConventionLoyer(TEXTE.replace('e Monsieur Jean DUPONT,', 'e Madame Anne-Marie DURAND,'), CFGDOC, SHA);
  assert.deepEqual(m.aProuver, []); assert.equal(m.preteur, 'Anne-Marie DURAND');
  assert.ok(lireConventionLoyer(TEXTE.replaceAll('PRETEUR', 'BAILLEUR'), CFGDOC, SHA).aProuver.includes('prêteur non lu une seule fois'));
});

test('2c7-11 (relecture, FAIBLE) : jour impossible de la date d\'effet ou de signature : à prouver, aucune date gardée', () => {
  const r = lireConventionLoyer(TEXTE.replace('01 mars 2027', '31 avril 2027'), CFGDOC, SHA);
  assert.ok(r.aProuver.includes('date d\'effet impossible')); assert.equal(r.effet, null);
  const s = lireConventionLoyer(TEXTE.replace('15/02/28', '30/02/28'), CFGDOC, SHA);
  assert.ok(s.aProuver.includes('date de signature impossible')); assert.equal(s.signe, null);
});

test('2c7-12 : le motif de l\'entrée CHELSY accepte le nom rangé (date - Avenant convention loyer REF - entité)', () => {
  const e = req('../config/classement-entites.json').entites.CHELSY.documents.find((/** @type {any} */ x) => x.id === 'loyer');
  assert.ok(new RegExp(e.motif).test(`2029-01-01 - Avenant convention loyer ${e.reference} - ${e.beneficiaire}.pdf`));
});

test('2c7-13 (relecture 2) : jour 00, 32, 99 ou mois 13 : à prouver sans plantage ; personne en « M. », « Mme », majuscules ou représentée : prêteur non lu ; loyer annulé hors du compte du mois', () => {
  for (const [a, b] of [['01 mars 2027', '99 mars 2027'], ['01 mars 2027', '00 mars 2027'], ['15/02/28', '32/02/28'], ['15/02/28', '15/13/28']]) {
    const r = lireConventionLoyer(TEXTE.replace(a, b), CFGDOC, SHA);
    assert.ok(r.aProuver.some((x) => /impossible/.test(x)), b);
  }
  for (const avant of ['e M. Paul MARTIN et Monsieur Jean DUPONT,', 'e Mme Anne DURAND et Monsieur Jean DUPONT,', 'e MADAME Anne DURAND et Monsieur Jean DUPONT,', 'e La société Z, représentée par Monsieur Jean DUPONT,']) {
    assert.ok(lireConventionLoyer(TEXTE.replace('e Monsieur Jean DUPONT,', avant), CFGDOC, SHA).aProuver.includes('prêteur non lu une seule fois'), avant);
  }
  const cfg = { regles: [{ id: 'annul-x', sens: 'credit', libelle: '^annul', famille: 9, categorie: { type: 'interne' } }, ...CFG.regles] };
  const lig = [ligne('v', '2029-01-10'), ligne('a', '2029-01-12', 32100, 'Annul. Virement Jean Dupont Loyer X'), ligne('w', '2029-01-20', -32100, 'Virement Jean Dupont Loyer X bis')];
  const j = Object.fromEntries(jugerBanqueEntite({ an: 2029, lignes: lig, cfg, annuels: [ENTREE(LU)] }).lignes.map((l) => [l.id, l]));
  assert.equal(j.v.statut, 'annulee'); assert.equal(j.w.statut, 'reliee');
});
