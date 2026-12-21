// Lot FCI-31b-1 (21/12/2026) : relevés de factures des frais bancaires en FAITS (compta/faits/releve-factures.js) et lien de la
// famille 2 « frais bancaires » par n° de facture imprimé des deux côtés (compta/faits/banque-entite.js). Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lireReleveFactures, faitsReleveFactures, lectureFactures, enCentimes } from '../compta/faits/releve-factures.js';
import { jugerBanqueEntite, jeuBanqueEntite, reglesDe, COLONNES } from '../compta/faits/banque-entite.js';

const CFG = reglesDe('FCI');
const SHA = 'a'.repeat(64);
const N1 = '0000000000001', N2 = '0000000000002', N3 = '0000000000003';
const releve = ({ du = '01.11.2025', au = '30.11.2025', l1 = `03/11 Offre compte pro                         1                     5,00                       0,00 *                        5,00\n       Facture N°${N1}`, total = '17,00', prel = '17,00', tp = '17,00', compte = '        Compte 0000' } = {}) => `
                     Relevé de factures en EURO n° 777
                                      Du ${du} au ${au}
  Récapitulatif de la période                   N°              Montant
${compte}
        Factures prélevées                                                     15,00                   10,00      20,00         2,00           ${prel}
        TOTAL PERIODE                                                          15,00                   10,00                    2,00           ${tp}
        Les opérations ci-dessous correspondent au détail des frais déjà imputés sur votre compte.
        ${l1}
        13/11 Tenue dossier                    1                     10,00              10,00   20,00          2,00          12,00
               Facture N°${N2}
                  TOTAL
                                                    15,00                 10,00                     2,00       ${total}
                                                                                                      Page 1      / 1
                     Relevé de factures en EURO n° 777
                                      Du ${du} au ${au}
`;

test('FCI31b1-1 : relevé de factures lu, contrôlé, rangé en faits (n° de compte jamais gardé)', () => {
  const lu = lireReleveFactures(releve());
  assert.deepEqual(lu.aProuver, []);
  assert.equal(lu.factures.length, 2);
  assert.equal(lu.factures[0].ttc, 500); assert.equal(lu.factures[0].exonere, '*');
  assert.equal(lu.factures[1].tva, 200);
  const { faits, aProuver } = faitsReleveFactures({ texte: releve(), octetsSha: SHA, nom: '2025-11 - Frais', id: 'x' });
  assert.deepEqual(aProuver, []);
  assert.doesNotMatch(JSON.stringify(faits), /Compte 0000/);
  for (const [, v] of faits) for (const c of Object.values(v.champs)) assert.ok(c === null || typeof c === 'string' || Number.isInteger(c));
  const l = lectureFactures(faits);
  assert.deepEqual([l.du, l.au, l.total, l.totalPeriode, l.prelevees], ['2025-11-01', '2025-11-30', 1700, 1700, 1700]);
  assert.deepEqual(l.factures.map((f) => [f.reference, f.montant, f.date, f.avoir]), [[N1, 500, '2025-11-03', false], [N2, 1200, '2025-11-13', false]]);
  assert.equal(enCentimes('-1 234,56'), -123456);
});

test('FCI31b1-2 : contrôles fermés → à prouver', () => {
  const cas = [
    [releve({ total: '18,00' }), /Σ factures/],
    [releve({ compte: '        Compte 0000\n        Compte 0001' }), /plusieurs comptes/],
    [releve({ du: '01.12.2025', au: '31.12.2025' }), /hors de la période/],
    [releve({ du: '01.12.2025', au: '31.01.2026' }), /deux années/],
    [releve({ l1: '03/11 Offre compte pro                         1                     5,00                       0,00 *                        5,00' }), /sans n°/],
    [releve({ l1: `03/11 Offre                         1                     -5,00                       0,00 *                        -5,00\n       Facture N°${N1}` }), /avoir/],
    ['texte quelconque', /format non lu/]
  ];
  for (const [t, re] of cas) assert.ok(lireReleveFactures(t).aProuver.some((r) => re.test(r)), String(re));
});

const B = (id, date, montant, libelle) => ({ id, compte: 'fci-ca-courant', date, montant, libelle });
const F = (cle, reference, montant, date, avoir = false) => ({ cle, doc: 'doc:1', reference, montant, date, avoir });
const COUV = [{ du: '2025-11-01', au: '2025-11-30' }];
const juge = (lignes, factures, couverture = COUV) => jugerBanqueEntite({ an: 2025, lignes, cfg: CFG, factures, couverture });

test('FCI31b1-3 : ligne de frais = facture au centime → reliée avec la preuve ; facture inutilisée → sans_ligne', () => {
  const j = juge([B('b1', '2025-11-04', -500, `04.11 Cotis Offre Pro | Facture N°${N1}`)], [F('fait:1', N1, 500, '2025-11-03'), F('fait:2', N2, 1200, '2025-11-13')]);
  assert.equal(j.lignes[0].statut, 'reliee');
  assert.equal(j.lignes[0].preuve, 'fait:1 doc:1');
  assert.deepEqual(j.sansLigne.map((s) => s.cle), ['fait:2']);
  assert.ok(COLONNES.includes('preuve'));
});

test('FCI31b1-4 : les 7 raisons fermées, dans l\'ordre', () => {
  const r = (lignes, factures, couverture) => juge(lignes, factures, couverture).lignes[0];
  const fx = [F('fait:1', N1, 500, '2025-11-03')];
  assert.match(r([B('b', '2025-11-04', -500, `04.11 Cotis Offre Facture N°${N1} Facture N°${N2}`)], fx).raison, /plusieurs n°/);
  assert.match(r([B('b', '2025-11-04', -500, '04.11 Cotis Offre Pro')], fx).raison, /non imprimé/);
  const deux = juge([B('b', '2025-11-04', -500, `04.11 Cotis Offre Facture N°${N1}`), B('c', '2025-11-05', -500, `05.11 Cotis Offre Facture N°${N1}`)], fx).lignes;
  assert.ok(deux.every((x) => x.statut === 'a-prouver' && /plusieurs lignes/.test(x.raison)));
  assert.match(r([B('b', '2025-11-04', -500, `04.11 Cotis Offre Facture N°${N1}`)], [...fx, F('fait:9', N1, 500, '2025-11-03')]).raison, /deux fois/);
  assert.match(r([B('b', '2025-11-04', -500, `04.11 Cotis Offre Facture N°${N3}`)], fx, []).raison, /ne couvre la date/);
  assert.match(r([B('b', '2025-11-04', -500, `04.11 Cotis Offre Facture N°${N3}`)], fx).raison, /absente du relevé/);
  assert.match(r([B('b', '2025-11-04', -600, `04.11 Cotis Offre Facture N°${N1}`)], fx).raison, /montant/);
  assert.match(r([B('b', '2025-11-04', 500, `04.11 Cotis Offre Facture N°${N1}`)], fx).raison, /sens/);
  assert.match(r([B('b', '2025-11-20', -500, `20.11 Cotis Offre Facture N°${N1}`)], fx).raison, /5 jours/);
});

test('FCI31b1-5 : avoir relié à un crédit ; un avoir ne prouve pas la facture du même n°', () => {
  const fx = [F('fait:1', N1, 500, '2025-11-03'), F('fait:2', N1, -500, '2025-11-10', true)];
  const j = juge([B('b', '2025-11-04', -500, `04.11 Cotis Offre Facture N°${N1}`), B('c', '2025-11-11', 500, `11.11 Ristourne Avoir Facture N°${N1}`)], fx);
  assert.deepEqual(j.lignes.map((x) => [x.statut, x.preuve]), [['reliee', 'fait:1 doc:1'], ['reliee', 'fait:2 doc:1']]);
});

test('FCI31b1-6 : le jeu garde la clé des documents et les factures sans ligne', () => {
  const j = jeuBanqueEntite('FCI', 2025, { lignes: [B('b1', '2025-11-04', -500, `04.11 Cotis Offre Facture N°${N1}`)], releves: 'jeu:r', documents: 'jeu:d', factures: [F('fait:1', N1, 500, '2025-11-03'), F('fait:2', N2, 1200, '2025-11-13')], couverture: COUV }, new Date('2025-12-21T00:00:00Z'));
  const c = Array.isArray(j) ? j[1] : j.contenu ?? j;
  const s = JSON.stringify(c);
  assert.match(s, /"documents":"jeu:d"/);
  assert.match(s, /factures_sans_ligne/);
});

// ---- serveur : op documentsfaits (api/_compta_faits_documents.js), mémoire, OneDrive injecté ----
import { createHash } from 'node:crypto';
import { rangerDocuments, couvertureExercice, facturesControlees, nomJeuDocuments, documentsDe } from '../api/_compta_faits_documents.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';

const mois = (m, n1, n2) => releve({ du: `01.${m}.2025`, au: `${m === '02' ? '28' : '30'}.${m}.2025`,
  l1: `03/${m} Offre compte pro                         1                     5,00                       0,00 *                        5,00\n       Facture N°${n1}` }).replace(/13\/11/, `13/${m}`).replace(`N°${N2}`, `N°${n2}`);
const sha = (t) => createHash('sha256').update(t).digest('hex');

test('FCI31b1-7 : couverture de l\'exercice : trous datés', () => {
  assert.deepEqual(couvertureExercice(2025, [{ du: '2025-01-01', au: '2025-06-30' }, { du: '2025-08-01', au: '2025-12-31' }]).trous, [{ du: '2025-07-01', au: '2025-07-31' }]);
  assert.deepEqual(couvertureExercice(2025, [{ du: '2024-12-01', au: '2024-12-31' }, { du: '2025-01-01', au: '2025-12-31' }]).trous, []);
  assert.deepEqual(couvertureExercice(2025, []).trous, [{ du: '2025-01-01', au: '2025-12-31' }]);
  assert.equal(nomJeuDocuments('FCI'), 'documents-fci');
  assert.equal(documentsDe('FCI').compte, 'fci-ca-courant');
  assert.equal(documentsDe('LMNP'), null);
});

test('FCI31b1-8 : documentsfaits : demande, lecture unique, empreinte contrôlée, jeu, 2e passage sans écriture', async () => {
  const faits = creerFaits(stockageMemoire());
  const t1 = mois('04', '0000000000401', '0000000000402'), t2 = mois('06', '0000000000601', '0000000000602');
  const fichiers = [{ id: 'i1', nom: '2025-04 - Frais', modifie: '2025-05-01T00:00:00Z' }, { id: 'i2', nom: '2025-06 - Frais', modifie: null }];
  const env = [{ id: 'i1', empreinte: sha(t1) }, { id: 'i2', empreinte: sha(t2) }];
  let classes = 0;
  const d = { faits, lister: async () => ({ ok: true, fichiers }), telecharger: async (_, id) => ({ empreinte: id === 'i1' ? sha(t1) : sha(t2) }), classement: async () => { classes++; return { ok: true }; }, maintenant: new Date('2025-12-21T00:00:00Z') };
  const r1 = await rangerDocuments('at', 2025, { documents: env }, d, 'FCI');
  assert.deepEqual(r1.aLire.sort(), env.map((e) => e.empreinte).sort());
  assert.equal(r1.ecrites, 0);
  assert.match((await rangerDocuments('at', 2025, { documents: [{ ...env[0], texte: t1 }, env[1]] }, d, 'FCI')).erreur, /partiels/);
  assert.match((await rangerDocuments('at', 2025, { documents: [{ ...env[0], texte: t2 }, { ...env[1], texte: t2 }] }, { ...d, telecharger: async () => ({ empreinte: sha('x') }) }, 'FCI')).erreur, /empreinte/);
  assert.match((await rangerDocuments('at', 2025, { documents: [{ id: 'zz', empreinte: sha(t1) }] }, d, 'FCI')).erreur, /hors des dossiers/);
  const r2 = await rangerDocuments('at', 2025, { documents: env.map((e, i) => ({ ...e, texte: [t1, t2][i] })) }, d, 'FCI');
  assert.equal(r2.ok, true); assert.equal(r2.lus, 2); assert.equal(r2.aProuver, 0); assert.ok(r2.ecrites > 4);
  assert.equal(r2.complet, false, 'trous janv.-mars, mai, juil.-déc.');
  assert.equal(r2.trous, 3);
  const r3 = await rangerDocuments('at', 2025, { documents: env }, d, 'FCI');
  assert.equal(r3.deja, true); assert.equal(r3.ecrites, 0); assert.equal(r3.aProuver, 0, 'contrôles repris du jeu, document jamais relu');
  assert.equal(classes, 2);
  const fc = await facturesControlees(2025, 'FCI', faits);
  assert.deepEqual(fc.factures.map((f) => f.reference).sort(), ['0000000000401', '0000000000402', '0000000000601', '0000000000602']);
  assert.deepEqual(fc.couverture, [{ du: '2025-04-01', au: '2025-04-30' }, { du: '2025-06-01', au: '2025-06-30' }]);
  assert.ok(fc.factures.every((f) => f.doc.startsWith('doc:')));
});

test('FCI31b1-9 : un document qui échoue à un contrôle ne prouve rien', async () => {
  const faits = creerFaits(stockageMemoire());
  const t = releve({ total: '18,00' });
  const d = { faits, lister: async () => ({ ok: true, fichiers: [{ id: 'i', nom: 'n' }] }), telecharger: async () => ({ empreinte: sha(t) }), classement: async () => ({ ok: true }) };
  const r = await rangerDocuments('at', 2025, { documents: [{ id: 'i', empreinte: sha(t), texte: t }] }, d, 'FCI');
  assert.equal(r.aProuver, 1);
  assert.deepEqual((await facturesControlees(2025, 'FCI', faits)).factures, []);
  assert.equal((await rangerDocuments('at', 2025, {}, d, 'LMNP')).erreur, 'entité sans documents suivis');
});
