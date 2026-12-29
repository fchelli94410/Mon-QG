// Lot FCI-78-choix-1 (29/12/2026, fiche docs/lancements/LOT-FCI-78-choix-1.json, avis avant code « pro » d'un expert-comptable
// indépendant, MOYEN 1 à 5) : choix comptables de la société fci-banques-512 et fci-virement-580 (actifs, « pro ») et fci-societe-is
// (écrit, en attente, jamais « pro » sans option lue). Aucun code de calcul ne change : ces tests relient chaque choix au code existant
// (journal de l'entité) par le réglage réel de l'entité lu dans la config, avec une panne par choix (tests/regles-choix.json).
// Montants, dates et libellés INVENTÉS : aucune donnée réelle dans le dépôt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { journalDe } from '../compta/faits/journal.js';
import { sourceOfficielle } from '../scripts/controle-lot.mjs';
import { voitLaPanne } from './aide-pannes.js';

const BRUT = JSON.parse(fs.readFileSync('config/journal-entites.json', 'utf8')).entites.FCI;
const CFG = { ...journalDe('FCI'), arretes: false };
const CHOIX = JSON.parse(fs.readFileSync('config/decisions-compta.json', 'utf8')).choix;
const choix = (/** @type {string} */ id) => CHOIX.find((/** @type {any} */ c) => c.id === id);
const AN = 2029; // inventé : exercice sans banque reprise du cabinet
const VI = String(BRUT.virement_interne);
const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face'];
const lc = (/** @type {string} */ id, /** @type {string} */ compte, /** @type {string} */ date, /** @type {number} */ montant, /** @type {string} */ libelle, /** @type {string | null} */ regle, statut = 'a-prouver') => [id, compte, date, montant, libelle, regle, null, null, statut, statut === 'reliee' || statut === 'annulee' ? null : 'r', null];
const CL = (/** @type {any[][]} */ l) => ({ colonnes: COL, compteurs: { lignes: l.length }, lignes: l });
const fecL = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit) => ({ compte_fec: compte, date: `${AN - 1}-12-31`, libelle_imprime: 'x', journal_fec: 'AN', champs: { debit, credit, aux_num: null, aux_lib: null } });
const C = BRUT.comptes;
// à-nouveaux inventés : un solde par compte suivi, le compte de virements internes au plan de comptes à solde nul
const FEC = [fecL(C['fci-ca-courant'], 100000, 0), fecL(C['fci-ca-excedent'], 20000, 0), fecL(C['fci-ca-titres'], 5000, 0), fecL(VI, 0, 0), fecL('101300', 0, 125000)]; // inventé
// virement interne relié des deux côtés ; prélèvement d'impôt de nature non lue ; virement rejeté puis annulé sur le compte espèces titres
const LIGNES = [
  lc('v1', 'fci-ca-courant', `${AN}-03-01`, -50000, '01.03 Virement Web Societe Exemple', 'fci-interne', 'reliee'), // inventé
  lc('v2', 'fci-ca-excedent', `${AN}-03-01`, 50000, '01.03 Virement De Societe Exemple', 'fci-interne', 'reliee'), // inventé
  lc('i1', 'fci-ca-courant', `${AN}-06-15`, -2000, '15.06 Prlv Dgfip Exemple', 'fci-impots'), // inventé
  lc('n1', 'fci-ca-titres', `${AN}-07-01`, -3000, '01.07 Vir Inst vers Societe Beta', 'fci-annulation', 'annulee'), // inventé
  lc('n2', 'fci-ca-titres', `${AN}-07-02`, 3000, '02.07 Annul. Vir Inst vers Societe Beta', 'fci-annulation', 'annulee')]; // inventé
const run = (/** @type {any[][]} */ lignes = LIGNES) => journalEntite({ an: AN, cfg: CFG, classement: CL(lignes), fec: FEC, releves: null, suivants: [], fiches: [], dat: null, gl: null }).journal;
const ecr = (/** @type {any} */ j, /** @type {string} */ source) => j.ecritures.find((/** @type {any} */ e) => e.source === source);
const comptesDe = (/** @type {any} */ e) => e.lignes.map((/** @type {any} */ y) => String(y.compte));

test('78C-512 (choix fci-banques-512) : un compte bancaire suivi = une subdivision distincte de 512 et un journal à lui, soldes jamais compensés', () => {
  const ids = Object.keys(C), nums = ids.map((k) => String(C[k]));
  assert.ok(ids.length >= 2, 'plusieurs comptes suivis');
  assert.ok(nums.every((n) => /^512\d{3}$/.test(n)), nums.join(' '));
  assert.equal(new Set(nums).size, nums.length, 'une subdivision par compte bancaire');
  const codes = ids.map((k) => BRUT.journaux[k] && BRUT.journaux[k].code);
  assert.ok(codes.every((x) => typeof x === 'string' && x), 'un journal par compte suivi');
  assert.equal(new Set(codes).size, codes.length, 'journaux distincts');
  assert.equal(BRUT.arretes, true, 'soldes comparés aux arrêtés des relevés (réglage réel)');
  const j = run();
  // à-nouveau, virement interne, impôt et annulation : chaque compte garde son solde propre au journal
  assert.equal(j.balance[C['fci-ca-courant']].solde, 100000 - 50000 - 2000); // inventé
  assert.equal(j.balance[C['fci-ca-excedent']].solde, 20000 + 50000); // inventé
  assert.equal(j.balance[C['fci-ca-titres']].solde, 5000 - 3000 + 3000); // inventé
  assert.equal(ecr(j, 'v1').journal, BRUT.journaux['fci-ca-courant'].code);
  assert.equal(ecr(j, 'v2').journal, BRUT.journaux['fci-ca-excedent'].code);
  // compte fermé repris du grand livre du cabinet : hors des comptes suivis, sa subdivision à part, jamais un journal de relevés
  assert.ok(!nums.includes(String(BRUT.banque_cabinet.compte)), 'compte fermé hors des comptes suivis');
  assert.ok(!codes.includes(BRUT.banque_cabinet.journal));
});

test('78C-580 (choix fci-virement-580) : virement entre deux comptes suivis relié des deux côtés : deux écritures contre le compte de virements internes, soldé, contrôle vrai', () => {
  assert.equal(BRUT.comparaison, 'a-comparer', 'marquage du 580 non soldé lié à ce réglage (FAIBLE 3 de l\'avis)');
  const j = run();
  assert.deepEqual(['v1', 'v2'].map((s) => [ecr(j, s).journal, comptesDe(ecr(j, s))[1], ecr(j, s).lignes[1].statut]),
    [[BRUT.journaux['fci-ca-courant'].code, VI, 'reliee'], [BRUT.journaux['fci-ca-excedent'].code, VI, 'reliee']]);
  assert.equal(j.controles.virement_interne_solde, 0);
  assert.equal(j.balance[VI].solde, 0);
  assert.equal(j.controles.ok, true);
  // compte fermé non suivi : le statut du 580 reste « à prouver » même soldé (cause 3, MOYEN 2 de l'avis)
  const nonSuivi = BRUT.od.a_prouver.find((/** @type {any} */ x) => x.comptes.includes(VI));
  assert.ok(nonSuivi && /non suivi/.test(nonSuivi.quoi), 'le 580 est listé avec le journal du compte bancaire non suivi');
  assert.equal(j.balance[VI].statut, 'a-prouver');
});

test('78C-580-moitie (choix fci-virement-580) : moitié du virement dans l\'exercice suivant : 580 non soldé, contrôles faux, ligne listée « à prouver », jamais soldée à la main', () => {
  const seule = LIGNES.filter((l) => l[0] !== 'v2').map((l) => (l[0] === 'v1' ? lc('v1', 'fci-ca-courant', `${AN}-12-31`, -50000, '31.12 Virement Web Societe Exemple', 'fci-interne') : l)); // inventé
  const j = run(seule);
  assert.equal(j.controles.virement_interne_solde, 50000); // inventé
  assert.equal(j.controles.ok, false);
  assert.equal(j.balance[VI].statut, 'a-prouver');
  assert.ok(j.controles.a_prouver.some((/** @type {any} */ x) => x.source === 'v1' && x.compte === VI && /virement interne non soldé au 31\/12/.test(x.raison)), JSON.stringify(j.controles.a_prouver));
  assert.equal(j.ecritures.filter((/** @type {any} */ e) => e.lignes.some((/** @type {any} */ y) => y.compte === VI)).length, 3, 'v1 et les deux lignes de l\'annulation : aucune écriture qui solde le 580');
});

test('78C-annulation (choix fci-virement-580) : virement rejeté puis annulé sur le même compte : les deux lignes contre 580 dans le seul journal de ce compte, soldées ; ligne d\'annulation non appariée : aussi contre 580, « à prouver »', () => {
  const j = run();
  const code = BRUT.journaux['fci-ca-titres'].code;
  assert.deepEqual(['n1', 'n2'].map((s) => [ecr(j, s).journal, comptesDe(ecr(j, s)).sort()]), [[code, [C['fci-ca-titres'], VI].sort()], [code, [C['fci-ca-titres'], VI].sort()]]);
  // sans la ligne inverse (statut du classement « à prouver ») : toujours contre 580, jamais un autre compte
  const seule = LIGNES.filter((l) => l[0] !== 'n2' && l[0] !== 'n1').concat([lc('n1', 'fci-ca-titres', `${AN}-07-01`, -3000, '01.07 Vir Inst vers Societe Beta', 'fci-annulation')]); // inventé
  const k = run(seule), e = ecr(k, 'n1');
  assert.deepEqual(comptesDe(e).sort(), [C['fci-ca-titres'], VI].sort());
  assert.equal(e.lignes.find((/** @type {any} */ y) => y.compte === VI).statut, 'a-prouver');
  assert.equal(k.controles.ok, false, '580 non soldé');
});

test('78C-IS (choix fci-societe-is, en attente) : aucune écriture 695 ni 444 au journal ; prélèvement d\'impôt de nature non lue au compte d\'attente « à prouver »', () => {
  const j = run();
  assert.deepEqual(j.ecritures.flatMap((/** @type {any} */ e) => e.lignes).filter((/** @type {any} */ y) => /^(?:695|444)/.test(String(y.compte))).map((/** @type {any} */ y) => y.compte), []);
  const e = ecr(j, 'i1');
  assert.deepEqual(comptesDe(e).sort(), [C['fci-ca-courant'], String(BRUT.attente)].sort());
  assert.equal(e.lignes.find((/** @type {any} */ y) => y.compte === String(BRUT.attente)).statut, 'a-prouver');
  assert.equal(Object.hasOwn(BRUT.od, 'is'), false, 'aucun réglage d\'impôt sur les sociétés pour la société');
});

test('78C-choix : fci-banques-512 et fci-virement-580 écrits « pro » avec leur texte ; fci-societe-is en attente, jamais « pro » ; règle titres non touchée', () => {
  for (const id of ['fci-banques-512', 'fci-virement-580']) {
    const c = choix(id);
    assert.ok(c, `${id} présent`);
    assert.equal(c.verdict, 'pro', id);
    // règles réécrites par FCI-78-br-releve-1 : nouvel avis d'expert sur le texte actuel
    assert.equal(c.relecteur, 'expert-comptable indépendant, avis règles 512 et 580 du lot FCI-78-br-releve-1 du 29/12/2026', id);
    assert.equal(c.rapport, 'docs/lots/LOT-FCI-78-br-releve-1-regles-512-580-expert.md', id);
    assert.equal(c.date_texte, '2025-01-01', id); assert.equal(c.premiere_annee, '2025', id);
    assert.ok(sourceOfficielle(c.source), id);
    assert.ok(!/\/mnt\/|OneDrive\//.test(c.source), `${id} : aucun chemin de fichier dans la source`);
  }
  assert.ok(choix('fci-banques-512').passage.includes('Aucune compensation ne peut être opérée'));
  // les deux puces de l'art. 1215-58 (MOYEN de l'avis : la 2e n'est pas coupée)
  assert.ok(choix('fci-virement-580').passage.includes('• et, plus généralement, de toute opération faisant l\'objet d\'un enregistrement dans plusieurs journaux auxiliaires.'));
  assert.ok(/c'est un choix, permis par « notamment »/.test(choix('fci-virement-580').choix));
  const is = choix('fci-societe-is');
  assert.ok(is, 'fci-societe-is présent');
  assert.notEqual(is.verdict, 'pro');
  assert.equal(is.relecteur, ''); assert.equal(is.rapport, '');
  assert.ok(is.choix.includes('reste « à prouver : option non lue »'));
  assert.ok(!/IS de plein droit/i.test(is.choix));
  const t = choix('fci-titres-cloture-releve');
  // lot FCI-78-titres-garde-1 (M1) : champ passage_l123_12 retiré, inventaire fondé sur le PCG art. 1021-3 et 112-1, verdict « pro » de l'expert de la règle
  assert.ok(!('passage_l123_12' in t));
  assert.equal(t.verdict, 'pro');
  // ordre : les trois choix juste après fci-prevoyance-gerant (fiche, MOYEN 1)
  const ids = CHOIX.map((/** @type {any} */ c) => c.id), i = ids.indexOf('fci-prevoyance-gerant');
  assert.deepEqual(ids.slice(i + 1, i + 4), ['fci-banques-512', 'fci-virement-580', 'fci-societe-is']);
});

// relecture « non » G1 : les deux lignes appariées (statut « annulee ») prennent leur contrepartie dans la clé « annulation » du bloc de la société,
// la ligne seule dans contreparties["fci-annulation"] : une panne pour chacune
test('78C-panne-annulation : la règle contraire sur la contrepartie des deux lignes appariées de l\'annulation (compte d\'attente au lieu de 580) fait échouer 78C-annulation', async () => {
  const r = await voitLaPanne({ test: 'tests/fci-78-choix.test.js', titre: '78C-annulation (choix fci-virement-580) : virement rejeté puis annulé sur le même compte : les deux lignes contre 580 dans le seul journal de ce compte, soldées ; ligne d\'annulation non appariée : aussi contre 580, « à prouver »', panne: { fichier: 'config/journal-entites.json', de: '"annulation": "580000",', par: '"annulation": "471000",' } });
  assert.equal(r, null);
});

test('78C-panne-annulation-seule : la règle contraire sur la contrepartie de la ligne d\'annulation non appariée (compte d\'attente au lieu de 580) fait échouer 78C-annulation', async () => {
  const r = await voitLaPanne({ test: 'tests/fci-78-choix.test.js', titre: '78C-annulation (choix fci-virement-580) : virement rejeté puis annulé sur le même compte : les deux lignes contre 580 dans le seul journal de ce compte, soldées ; ligne d\'annulation non appariée : aussi contre 580, « à prouver »', panne: { fichier: 'config/journal-entites.json', de: '"fci-annulation": "580000"', par: '"fci-annulation": "471000"' } });
  assert.equal(r, null);
});
