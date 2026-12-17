// D395 (17/12/2026) : compte cible des changements de RIB calculé depuis le classement compta, toujours sourcé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { reglagesCibles, cibleFournisseur, tableCibles, cibleAutorisee, entiteDecision } from '../api/_rib_cibles.js';

const R = reglagesCibles();
const decide = (raison, extra = {}) => ({ statut: 'décidé', raison, ...extra });

test('D395 : Canal+ va au compte perso par la règle tranchée, même si le pointage est mélangé', () => {
  const c = cibleFournisseur('canal+ france', [decide('perso'), decide('lmnp Saint-Maurice')], R);
  const perso = R.comptes.find((x) => x.cibleRib.perso === true);
  assert.equal(c.compte, perso.id);
  assert.match(c.source, /Fideliance 2025/);
  assert.ok(cibleAutorisee(c));
});

test('D395 : un bien LMNP va au compte dont cibleRib couvre ce bien', () => {
  for (const b of R.biens) {
    const attendu = R.comptes.filter((x) => (x.cibleRib.biens || []).includes(b.id));
    const c = cibleFournisseur('fournisseur test', [decide(`lmnp ${b.nomCourt}`), decide(`lmnp ${b.nomCourt} - facture`)], R);
    if (attendu.length === 1) { assert.equal(c.compte, attendu[0].id, b.id); assert.match(c.source, /pointage : 2 ligne/); }
    else assert.equal(c.compte, null, b.id);
  }
});

test('D395 : une société va au compte de la société', () => {
  for (const soc of R.comptes.filter((x) => x.cibleRib.societe)) {
    const c = cibleFournisseur('x', [decide(`${soc.cibleRib.societe}: abonnement`)], R);
    assert.equal(c.compte, soc.id);
  }
});

test('D395 : sans source, aucune cible et le robot refuse', () => {
  const cas = [
    cibleFournisseur('x', [], R),
    cibleFournisseur('x', [{ statut: 'sans facture', raison: 'perso par défaut', parDefautMixte: true }], R),
    cibleFournisseur('x', [decide('perso', { parDefaut: true })], R),
    cibleFournisseur('x', [decide('perso'), decide(`lmnp ${R.biens[0].nomCourt}`)], R),
    cibleFournisseur('x', [decide('lmnp tous les biens')], R),
    cibleFournisseur('x', [decide('illisible')], R)
  ];
  for (const c of cas) { assert.equal(c.compte, null, JSON.stringify(c)); assert.equal(cibleAutorisee(c), false); assert.ok(c.raison); }
});

test('D395 : un compte sans source n\'est jamais une cible ; une règle sans source est refusée', () => {
  const brut = { comptes: [{ id: 'a', nom: 'A', cibleRib: { perso: true } }], ciblesRib: { regles: [] } };
  assert.equal(cibleFournisseur('x', [decide('perso')], reglagesCibles(brut)).compte, null);
  assert.throws(() => reglagesCibles({ comptes: [], ciblesRib: { regles: [{ fournisseur: { re: 'x' }, entite: 'perso' }] } }), /incomplète/);
});

test('D395 : la table groupe par marchand et trie', () => {
  const t = tableCibles([{ ...decide('perso'), marchand: 'zz' }, { ...decide('perso'), marchand: 'aa' }, { ...decide('perso'), marchand: 'aa' }]);
  assert.deepEqual(t.map((x) => x.fournisseur), ['aa', 'zz']);
  assert.match(t[0].source, /2 ligne/);
});

test('D395 : « perso, pas LMNP Arles » est perso', () => {
  assert.deepEqual(entiteDecision('perso, pas LMNP Arles', R.biens), { entite: 'perso', bien: null });
});

test('D395 : Canal+ reconnu par le libellé bancaire (clé marchand sans le +), dans la table', () => {
  const t = tableCibles([{ ...decide('lmnp Saint-Maurice'), libelle: 'PRLV SEPA CANAL+ / DE: CANAL+ INTERNATIONAL' }]);
  const perso = R.comptes.find((x) => x.cibleRib.perso === true);
  assert.equal(t.length, 1);
  assert.equal(t[0].compte, perso.id);
  assert.match(t[0].source, /Fideliance 2025/);
});

test('D395 : le robot du PC (pc/rib-cible.mjs) donne Canal+ → perso et refuse un fournisseur sans source', async () => {
  const { exigerCible, lignesDe } = await import('../pc/rib-cible.mjs');
  const pointage = { lignes: [{ ...decide('perso'), libelle: 'PRLV SEPA CANAL+ / DE: CANAL+ INTERNATIONAL' }, { statut: 'sans facture', libelle: 'PRLV INCONNU SA', parDefautMixte: true, raison: 'perso par défaut' }] };
  const perso = R.comptes.find((x) => x.cibleRib.perso === true);
  assert.equal(exigerCible('Canal+', pointage).compte, perso.id);
  assert.equal(lignesDe(pointage, 'CANAL+ INTERNATIONAL').length, 1);
  assert.throws(() => exigerCible('Inconnu SA', pointage), /pas ouvert : cible sans source/);
});

test('D395 (relecture) : une règle vraie pour une partie des lignes seulement ne décide rien', () => {
  const c = cibleFournisseur('amazon', [{ ...decide('perso'), libelle: 'PRLV PRIME VIDEO / DE: AMAZON EU SARL' }, { ...decide(`lmnp ${R.biens[0].nomCourt}`), libelle: 'CB AMAZON.FR' }], R);
  assert.equal(c.compte, null);
  assert.equal(cibleAutorisee(c), false);
  assert.match(c.raison, /partie des lignes/);
});

test('D395 (relecture) : mots entiers pour les biens et les sociétés', () => {
  const arles = R.biens.find((b) => b.reconnaitre && b.reconnaitre.test('arles'));
  if (arles) assert.notEqual(entiteDecision('lmnp facture Charles', R.biens)?.bien, arles.id);
  assert.equal(entiteDecision('fcix achat', R.biens), null);
});

test('D395 (relecture) : le robot ne mélange pas deux fournisseurs qui se ressemblent', async () => {
  const { lignesDe } = await import('../pc/rib-cible.mjs');
  const pointage = { lignes: [{ ...decide('perso'), libelle: 'PRLV FREE TELECOM' }, { ...decide('perso'), libelle: 'CB FREENOW PARIS' }] };
  assert.ok(lignesDe(pointage, 'Free Telecom').every((l) => !/freenow/i.test(l.libelle)));
});
