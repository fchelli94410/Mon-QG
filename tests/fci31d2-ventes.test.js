// Lot FCI-31d-2 (plan /mnt/project-files/refaire-zero/fci/plan-31d.md v2.1 « 31d-2 », relu « pro ») : famille 12 (encaissements de
// ventes) ↔ factures émises contrôlées (jeu documents-<e>-ventes, lot 31d-1). Étape A : n° imprimé sur la ligne + client imprimé ;
// étape B : ligne sans n° reliée seulement au reste dû exact de la seule facture du client déjà reliée par A. Clients et montants INVENTÉS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { jugerBanqueEntite, jeuBanqueEntite, reglesDe, VERSION_BANQUE_ENTITE } from '../compta/faits/banque-entite.js';
import { numerosImprimes, RAISONS_VENTES as R } from '../compta/faits/ventes-entite.js';
import { rangerDocuments, ventesControlees } from '../api/_compta_faits_documents.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';
import { chiffresSociete } from '../api/_config.js';

const CFG = reglesDe('FCI');
const L = (id, date, montant, libelle) => ({ id, compte: 'fci-ca-courant', date, montant, libelle });
const V = (cle, numero, date, client, ttc, aProuver = null) => ({ cle, numero, date, client, ttc, aProuver });
const juge = (lignes, ventes) => { const j = jugerBanqueEntite({ an: 2025, lignes, cfg: CFG, ventes }); return { j, par: Object.fromEntries(j.lignes.map((l) => [l.id, l])) }; };
const net = (l) => l.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^\d\d\.\d\d\s+/, '');

test('FCI31d2-1 : n° imprimé lu par motif fermé (libellés modèles des relevés réels)', () => {
  const cas = [
    ['17.12 Virement Client Alpha | FOURNISSEURS-00005Fact 268 Fci', ['268']],
    ['10.07 Virement Fact Numero 272 S.a.r.l. Beta | ¨ | Fact Numero 272Facture Prestation Fci', ['272']],
    ['04.07 Virement Gamma | ¨ | FCI271prestation W x | ¨', ['271']],
    ['20.06 Virement Gamma | F270 prestation', ['270']],
    ['03.11 Virement fact 275 S.a.r.l. Beta | fact 275 | ¨ | fact fci', ['275']],
    ['02.09 Virement DELTA | E2EID-22556627 | Fci - frais apporteur d\'affaire -', []],
    ['12.07 Virement Facture Fci Rd S.a.r.l. Beta | Facture Fci Rd', []],
    ['Virement Facture 3000,00 Beta', []], // inventé
    ['Virement prestation FCI 2025 Beta', []],
    ['Virement ref 123 Beta', []],
    ['Virement Fact 101 et Fact 102 Beta', ['101', '102']]
  ];
  for (const [l, attendu] of cas) assert.deepEqual(numerosImprimes(net(l)), attendu, l);
});

test('FCI31d2-2 : étape A : n° + client imprimés, facture datée avant → reliée (preuve = facture)', () => {
  const { j, par } = juge([L('a', '2025-03-20', 120000, '20.03 Virement Client Alpha | Fact 801')], [V('doc:801', '801', '2025-03-10', 'CLIENT ALPHA', 120000)]); // inventé
  assert.equal(par.a.statut, 'reliee'); assert.equal(par.a.preuve, 'doc:801');
  assert.equal(j.ventesReliees, 1);
  assert.deepEqual(j.sansLigne, []);
});

test('FCI31d2-3 : étape A refusée : client différent, facture après, n° sans facture, n° en double, facture à prouver, débit', () => {
  const v = [V('doc:801', '801', '2025-03-10', 'CLIENT ALPHA', 120000), V('doc:805', '805', '2025-04-30', 'CLIENT ALPHA', 120000), // inventé
    V('doc:806a', '806', '2025-01-10', 'CLIENT ALPHA', 10000), V('doc:806b', '806', '2025-01-11', 'CLIENT ALPHA', 20000), // inventé
    V('doc:807', '807', '2025-01-10', 'CLIENT ALPHA', 10000, 'facture émise : HT + TVA différent du TTC')]; // inventé
  const { par } = juge([
    L('c', '2025-03-20', 120000, 'Virement Beta Conseil | Fact 801'), // inventé
    L('d', '2025-04-02', 120000, 'Virement Client Alpha | Fact 805'), // inventé
    L('e', '2025-04-02', 120000, 'Virement Client Alpha | Fact 899'), // inventé
    L('f', '2025-04-02', 10000, 'Virement Client Alpha | Fact 806'), // inventé
    L('g', '2025-04-02', 10000, 'Virement Client Alpha | Fact 807'), // inventé
    L('h', '2025-04-02', 10000, 'Virement Client Alpha | Fact 801 Fact 805') // inventé
  ], v);
  assert.equal(par.c.raison, R.client); assert.equal(par.d.raison, R.apres);
  assert.equal(par.e.raison, `${R.sansFacture} (n° 899)`); assert.equal(par.f.raison, R.double);
  assert.match(par.g.raison, new RegExp(`^${R.facture}`)); assert.equal(par.h.raison, R.plusieurs);
  for (const k of 'cdefgh') assert.equal(par[k].statut, 'a-prouver');
});

test('FCI31d2-4 : paiements partiels : somme ≤ TTC reliée ; dépasse le TTC = toutes à prouver', () => {
  const v = [V('doc:801', '801', '2025-03-10', 'CLIENT ALPHA', 120000)]; // inventé
  const deux = juge([L('a', '2025-03-20', 60000, 'Virement Client Alpha Fact 801'), L('b', '2025-04-20', 60000, 'Virement Client Alpha Fact 801')], v); // inventé
  assert.deepEqual([deux.par.a.statut, deux.par.b.statut], ['reliee', 'reliee']);
  const trois = juge([L('a', '2025-03-20', 60000, 'Virement Client Alpha Fact 801'), L('b', '2025-04-20', 60000, 'Virement Client Alpha Fact 801'), L('c', '2025-05-20', 60000, 'Virement Client Alpha Fact 801')], v); // inventé
  for (const k of 'abc') assert.equal(trois.par[k].raison, R.depasse);
});

test('FCI31d2-5 : étape B : ligne sans n° = reste dû exact de la seule facture du client reliée par A ; indépendante de l\'ordre', () => {
  const v = [V('doc:802', '802', '2025-06-30', 'BETA CONSEIL', 600000), V('doc:803', '803', '2025-10-31', 'BETA CONSEIL', 600000)]; // inventé
  const A = L('a', '2025-07-10', 300000, '10.07 Virement Fact Numero 802 S.a.r.l. Beta Conseil'); // inventé
  const B = L('b', '2025-07-12', 300000, '12.07 Virement Facture Fci Rd S.a.r.l. Beta Conseil'); // inventé
  for (const lignes of [[A, B], [B, A]]) {
    const { par, j } = juge(lignes, v);
    assert.equal(par.a.statut, 'reliee'); assert.equal(par.b.statut, 'reliee'); assert.equal(par.b.preuve, 'doc:802');
    assert.equal(j.ventesReliees, 2);
    assert.deepEqual(j.sansLigne.map((x) => [x.cle, x.raison, x.restant]), [['doc:803', R.creance, 600000]]); // inventé
  }
  // B refusée sans A, ou montant ≠ reste dû, ou deux lignes B pour le même reste dû
  assert.equal(juge([B], v).par.b.raison, R.sansNumero);
  assert.equal(juge([A, { ...B, montant: 250000 }], v).par.b.raison, R.reste); // inventé
  const deuxB = juge([A, B, { ...B, id: 'c' }], v).par;
  assert.equal(deuxB.b.raison, R.candidats); assert.equal(deuxB.c.raison, R.candidats);
});

test('FCI31d2-6 : B refusée si deux factures du client reliées par A ont le même reste dû ; client absent ou plusieurs clients', () => {
  const v = [V('doc:802', '802', '2025-06-30', 'BETA CONSEIL', 600000), V('doc:804', '804', '2025-06-30', 'BETA CONSEIL', 600000), V('doc:809', '809', '2025-01-02', 'CLIENT ALPHA', 100)]; // inventé
  const { par } = juge([
    L('a', '2025-07-10', 300000, 'Virement Fact 802 Beta Conseil'), L('b', '2025-07-10', 300000, 'Virement Fact 804 Beta Conseil'), // inventé
    L('c', '2025-07-12', 300000, 'Virement prestation Beta Conseil'), // inventé
    L('d', '2025-07-12', 300000, 'Virement prestation Inconnu Sas'), // inventé
    L('e', '2025-07-12', 300000, 'Virement prestation Beta Conseil Client Alpha') // inventé
  ], v);
  assert.equal(par.c.raison, R.candidats); assert.equal(par.d.raison, R.qualifier); assert.equal(par.e.raison, R.clientNonLu);
});

test('FCI31d2-7 : jeu banque-entite-9 (famille 6, lot C2-2c7) : compteur ventes_reliees, créances au 31/12, autres familles inchangées', () => {
  assert.equal(VERSION_BANQUE_ENTITE, 'banque-entite-10'); // lot C2-2c7 : famille 6
  const v = [V('doc:801', '801', '2025-03-10', 'CLIENT ALPHA', 120000)]; // inventé
  const autre = L('z', '2025-03-03', -3500, '04.03 Cotis Offre Compte à composer Pro | Facture N°2500000000001'); // inventé
  const sans = jugerBanqueEntite({ an: 2025, lignes: [autre], cfg: CFG }).lignes;
  const avec = jugerBanqueEntite({ an: 2025, lignes: [autre, L('a', '2025-03-20', 60000, 'Virement Client Alpha Fact 801')], cfg: CFG, ventes: v }).lignes.filter((l) => l.id !== 'a'); // inventé
  assert.deepEqual(avec, sans);
  const { jeu } = jeuBanqueEntite('FCI', 2025, { lignes: [L('a', '2025-03-20', 60000, 'Virement Client Alpha Fact 801')], releves: 'jeu:r', ventes: v }, new Date('2026-12-21T12:00:00Z')); // inventé
  assert.equal(jeu[1].compteurs.ventes_reliees, 1);
  assert.deepEqual(jeu[1].sans_ligne.map((x) => [x.cle, x.restant]), [['doc:801', 60000]]); // inventé
  assert.match(jeu[1].regle, /famille 12/);
  // facture d'un autre exercice : jamais une créance de l'exercice
  assert.deepEqual(jugerBanqueEntite({ an: 2025, lignes: [], cfg: CFG, ventes: [V('doc:7', '7', '2024-12-01', 'CLIENT ALPHA', 100)] }).sansLigne, []); // inventé
});

test('FCI31d2-8 : ventesControlees : factures du jeu documents-<e>-ventes (copie écartée ; « ordre » non bloquant ; raison bloquante gardée)', async () => {
  const siren = String(chiffresSociete('fci').siren).replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3');
  const t = (n, date, ttc) => [' EMETTEUR - 1 rue Exemple', '      CLIENT ALPHA', '      2 rue du Client', '      FACTURE', ' Date    Numéro de facture    Votre référence', ` ${date}     ${n}     REF${n}`,
    ' Base HT   Taux TVA   Montant TVA   Total HT  1,000.00 €', ' 1,000.00 €   20.00   200.00 €   Total TVA  200.00 €', ` Total TTC  ${ttc}`, ` Siren ${siren} 000 17`].join('\n'); // inventé
  const textes = { a: t('901', '10/03/2025', '1,200.00 €'), b: t('901', '10/03/2025', '1,200.00 €') + '\n', c: t('900', '20/03/2025', '1,200.00 €'), d: t('903', '20/03/2025', '1,500.00 €') }; // inventé
  const fichiers = [{ id: 'a', nom: '2025-03-10 - Facture 901 - FCI.pdf' }, { id: 'b', nom: '2025-03-10 - Facture 901 - copie 2 - FCI.pdf' }, { id: 'c', nom: '2025-03-20 - Facture 900 - FCI.pdf' }, { id: 'd', nom: '2025-03-20 - Facture 903 - FCI.pdf' }];
  const sha = (s) => createHash('sha256').update(s).digest('hex');
  const faits = creerFaits(stockageMemoire());
  const d = { faits, lister: async () => ({ ok: true, fichiers, horsMotif: [] }), telecharger: async (_, id) => ({ empreinte: sha(textes[id]) }), classement: async () => ({ ok: true }), maintenant: new Date('2026-12-21T00:00:00Z') };
  const r = await rangerDocuments('at', 2025, { documents: Object.keys(textes).map((id) => ({ id, empreinte: sha(textes[id]), texte: textes[id] })) }, d, 'FCI', 'ventes');
  assert.equal(r.ok, true, r.erreur);
  const v = await ventesControlees(2025, 'FCI', faits);
  const par = Object.fromEntries(v.map((x) => [x.numero, x]));
  assert.equal(v.length, 3, 'copie comptée une fois');
  assert.deepEqual([par['901'].client, par['901'].ttc, par['901'].date, par['901'].aProuver], ['CLIENT ALPHA', 120000, '2025-03-10', null]); // inventé
  assert.equal(par['900'].aProuver, null, '« ordre » (900 après 901) non bloquant');
  assert.match(par['903'].aProuver, /HT \+ TVA/);
});
