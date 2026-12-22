// Lot FCI-B3-78a5a (plan /mnt/project-files/refaire-zero/fci/plan-B3-78a5a.md v1.1 « pro ») : attestation de paiement de cotisation
// Libellés de banque : nom de l'assureur repris de la règle de config/classement-entites.json (famille 4), comme tests/fci31e1-assureur.test.js.
// d'un assureur (n° d'adhésion en chiffres seuls) ; famille 4 reliée si le libellé porte « CONTRAT » + ce n°. Données INVENTÉES.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lireReleveAssureur } from '../compta/faits/releve-assureur.js';
import { jugerBanqueEntite, reglesDe, PAR_TOTAL_CONTRAT, raisonFamille } from '../compta/faits/banque-entite.js';
import { entreeDe } from '../api/_compta_faits_documents.js';

const CFG = reglesDe('FCI');
const N = '0000012345678901', N2 = '000001234567'; // inventés (N2 = préfixe de N, 12 chiffres)
const att = ({ num = N, num2 = null, total = '30,50', lignes = ['01/07/2025 10,50 €', '01/08/2025 10,00 €', '01/09/2025 10,00 €'], titre = true, saut = '' } = {}) => `
M UTILISATEUR
${titre ? 'ATTESTATION DE PAIEMENT DE COTISATION' : 'AUTRE DOCUMENT'}
Complémentaire santé LE 1er FÉVRIER 2026
Date d'effet de l'adhésion : 01/07/2025
RÉFÉRENCE
Adhésion
${saut}${num}
${num2 ? `Adhésion\n${num2}\n` : ''}
Effet Cotisation TNS éligible Madelin
${lignes.join('\n')}
Total de(s) cotisation(s) éligible(s) Madelin : ${total} €
`; // inventé

test('78a5a-1 : attestation de paiement lue : n°, année, total, versements', () => {
  const r = lireReleveAssureur(att());
  assert.deepEqual(r.aProuver, []);
  assert.equal(r.contrat, N); assert.equal(r.annee, '2025'); assert.equal(r.total.montant, 3050);
  assert.deepEqual(r.versements.map((v) => [v.date, v.montant]), [['2025-07-01', 1050], ['2025-08-01', 1000], ['2025-09-01', 1000]]);
});

test('78a5a-2 : contrôles : somme, deux n°, deux années, total absent ou double, titre absent, n° pas juste après « Adhésion »', () => {
  assert.match(lireReleveAssureur(att({ total: '40,00' })).aProuver.join(), /somme des versements différente du total/);
  assert.match(lireReleveAssureur(att({ num2: '0000099999999999' })).aProuver.join(), /plusieurs n° de contrat/);
  assert.match(lireReleveAssureur(att({ lignes: ['01/12/2025 10,50 €', '01/01/2026 20,00 €'] })).aProuver.join(), /plusieurs années/);
  assert.match(lireReleveAssureur(att().replace(/^Total.*$/m, '')).aProuver.join(), /format non lu/);
  assert.match(lireReleveAssureur(att() + 'Total de(s) cotisation(s) éligible(s) Madelin : 30,50 €\n').aProuver.join(), /non lu une seule fois/);
  assert.match(lireReleveAssureur(att({ titre: false })).aProuver.join(), /format non lu/);
  assert.match(lireReleveAssureur(att({ saut: 'texte\n' })).aProuver.join(), /format non lu/);
  // forme v1 présente (« période du ») : la forme paiement n'est jamais prise
  assert.match(lireReleveAssureur(att() + 'sur la période du 01/01/2025 au 31/12/2025\n').aProuver.join(), /format non lu|total des versements non lu/);
});

test('78a5a-3 : config : motif accepte « Attestation de paiement » + n° en chiffres seuls, refuse un échéancier et un n° trop court', () => {
  const m = new RegExp(entreeDe('FCI', 'assureur').motif);
  assert.ok(m.test(`2026-02-01 - Assureur - Attestation de paiement - ${N} - FCI.pdf`));
  assert.ok(m.test('2026-04-11 - AG2R - Releve annuel - RA000000000011 - FCI.pdf'));
  assert.ok(!m.test(`2026-02-01 - Assureur - Echeancier 2026 - ${N} - FCI.pdf`));
  assert.ok(!m.test('2026-02-01 - Assureur - Attestation de paiement - 12345678901 - FCI.pdf'));
});

const L = (id, date, montant, libelle) => ({ id, compte: 'fci-ca-courant', date, montant, libelle });
const ASS = (docs) => ({ id: 'assureur', lecteur: 'releve-assureur', compte: 'fci-ca-courant', familles: [4], doc: null, lecture: null, docs });
const DOC = (num, montant, doc = 'doc:p1') => ({ doc, lecture: { contrat: num, annee: '2025', total: { cle: 'fait:t', montant } } });
const PR = (id, date, m, num) => L(id, date, m, `${date.slice(8, 10)}.${date.slice(5, 7)} Prlv AXA France Vie SA | I0000000000001-CONTRAT${num}00AX000000000000000001 | FR00ZZZ000000 Core`); // inventé
const LIG = [PR('a1', '2025-07-03', -1050, N), PR('a2', '2025-08-05', -1000, N), PR('a3', '2025-09-05', -1000, N)];
const juge = (lignes, annuels) => Object.fromEntries(jugerBanqueEntite({ an: 2025, lignes, cfg: CFG, annuels }).lignes.map((l) => [l.id, l]));

test('78a5a-4 : famille 4 : « CONTRAT » + n° d\'adhésion, −Σ = total → reliées par total', () => {
  const s = juge(LIG, [ASS([DOC(N, 3050)])]);
  for (const k of ['a1', 'a2', 'a3']) { assert.equal(s[k].statut, 'reliee', k); assert.equal(s[k].raison, PAR_TOTAL_CONTRAT); }
});

test('78a5a-5 : ligne en plus, remboursement, n° sans « CONTRAT », lettre collée avant, autre n°, deux documents (préfixe commun)', () => {
  const plus = [...LIG, PR('a4', '2025-10-06', -1000, N)];
  assert.ok(Object.values(juge(plus, [ASS([DOC(N, 3050)])])).every((l) => l.statut === 'a-prouver' && /somme des lignes du contrat différente/.test(l.raison)));
  const remb = [...LIG, PR('r', '2025-10-08', 1000, N), PR('a4', '2025-10-06', -1000, N)]; // inventé
  assert.ok(Object.values(juge(remb, [ASS([DOC(N, 3050)])])).every((l) => l.statut === 'reliee'));
  assert.equal(juge([L('b', '2025-07-03', -1050, `03.07 Prlv AXA France Vie SA | ${N}00AX`)], [ASS([DOC(N, 1050)])]).b.raison, raisonFamille(4, CFG, 2025));
  assert.equal(juge([L('c', '2025-07-03', -1050, `03.07 Prlv AXA France Vie SA | XCONTRAT${N}00`)], [ASS([DOC(N, 1050)])]).c.raison, raisonFamille(4, CFG, 2025));
  assert.equal(juge([PR('d', '2025-07-03', -1050, '0000099999999999')], [ASS([DOC(N, 1050)])]).d.raison, raisonFamille(4, CFG, 2025));
  assert.match(juge(LIG, [ASS([DOC(N, 3050), DOC(N2, 3050, 'doc:p2')])]).a1.raison, /plusieurs n° de contrat imprimés ou plusieurs documents/);
});

test('78a5a-6 : n° de moins de 12 chiffres jamais pris (lecteur et libellé) ; document au n° préfixe seul relie seulement si « CONTRAT » + ce n°', () => {
  assert.match(lireReleveAssureur(att({ num: '12345678901' })).aProuver.join(), /format non lu/);
  assert.equal(juge([PR('e', '2025-07-03', -1050, '12345678901')], [ASS([DOC('12345678901', 1050)])]).e.raison, raisonFamille(4, CFG, 2025));
  // limite écrite (règle l. 209) : sans borne de fin, le n° préfixe à 12 chiffres est reconnu ; le total au centime reste exigé
  assert.match(juge(LIG, [ASS([DOC(N2, 9999)])]).a1.raison, /somme des lignes du contrat différente/);
});
