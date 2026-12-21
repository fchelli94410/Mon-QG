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
        * Exonération TVA, art. du code.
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
  assert.equal(enCentimes('-1 234,56'), -123456); // inventé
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

test('FCI31b1-10 (relecture 1, G1) : document lu au passage d\'une autre année : contrôles repris ; doc sans jeu : redemandé', async () => {
  const faits = creerFaits(stockageMemoire());
  const t = mois('04', '0000000000401', '0000000000402');
  const fichiers = [{ id: 'i1', nom: '2025-04 - Frais' }];
  const d = { faits, lister: async () => ({ ok: true, fichiers }), telecharger: async () => ({ empreinte: sha(t) }), classement: async () => ({ ok: true }) };
  const env = [{ id: 'i1', empreinte: sha(t) }];
  assert.equal((await rangerDocuments('at', 2026, { documents: [{ ...env[0], texte: t }] }, d, 'FCI')).aProuver, 0);
  const r = await rangerDocuments('at', 2025, { documents: env }, d, 'FCI');
  assert.deepEqual(r.aLire, []); assert.equal(r.aProuver, 0, 'contrôles repris du jeu 2026');
  assert.equal((await facturesControlees(2025, 'FCI', faits)).factures.length, 2);
  // coupure : doc et faits écrits, aucun jeu → le serveur redemande le texte ; relecture sans nouvelle écriture de faits
  const f2 = creerFaits(stockageMemoire());
  const { doc, faits: fs } = faitsReleveFactures({ texte: t, octetsSha: sha(t), nom: '2025-04 - Frais', id: 'i1' });
  await f2.ajouter([doc, ...fs]);
  const d2 = { ...d, faits: f2 };
  assert.deepEqual((await rangerDocuments('at', 2025, { documents: env }, d2, 'FCI')).aLire, [sha(t)]);
  const r2 = await rangerDocuments('at', 2025, { documents: [{ ...env[0], texte: t }] }, d2, 'FCI');
  assert.equal(r2.aProuver, 0); assert.equal(r2.ecrites, 2, 'jeu + fin seulement');
});

test('FCI31b1-11 (relecture 1, M3/F3) : nom ≠ période, période en double, même PDF sous deux noms', async () => {
  const faits = creerFaits(stockageMemoire());
  const t = mois('04', '0000000000401', '0000000000402'), u = mois('04', '0000000000411', '0000000000412');
  const fichiers = [{ id: 'a', nom: '2025-05 - Frais' }, { id: 'b', nom: '2025-04 - Frais' }, { id: 'c', nom: '2025-04 - Frais (copie)' }];
  const d = { faits, lister: async () => ({ ok: true, fichiers }), telecharger: async (_, id) => ({ empreinte: id === 'a' ? sha(t) : sha(u) }), classement: async () => ({ ok: true }) };
  const r = await rangerDocuments('at', 2025, { documents: [{ id: 'a', empreinte: sha(t), texte: t }, { id: 'b', empreinte: sha(u), texte: u }, { id: 'c', empreinte: sha(u), texte: u }] }, d, 'FCI');
  assert.equal(r.ok, true); assert.equal(r.doublons, 1); assert.equal(r.documents, 2); assert.equal(r.aProuver, 2);
  const j = (await faits.jeuActif('documents-fci', 2025)).valeur;
  assert.ok(j.docs.find((x) => x.id === 'a').a_prouver.some((m) => /nom du fichier/.test(m)));
  assert.ok(j.docs.every((x) => x.a_prouver.some((m) => /période en double/.test(m))));
});

test('FCI31b1-12 (relecture 1, M1) : 2e passage du robot : 0 texte extrait', async () => {
  const { rangerFaitsDocuments } = await import('../compta/preuves/charger.mjs');
  const pdf = Buffer.from('pdf inventé');
  const passage = async (dejaRange) => {
    let lus = 0;
    const appel = async (q, corps) => {
      if (q.startsWith('op=documents&')) return { ok: true, entrees: [{ id: 'factures', compte: 'fci-ca-courant', fichiers: [{ id: 'i', nom: 'n.pdf' }] }] }; // lot FCI-31c-2a : le robot lit selon l'extension
      if (q.startsWith('op=pdf')) return { ok: true, empreinte: e, pdf: pdf.toString('base64') };
      const fini = { ok: true, aLire: [], documents: 1, lus: 0, aProuver: 0, trous: 0, manquants: 0, complet: true, classement: { ok: true } };
      return dejaRange || corps.documents[0].texte ? fini : { ok: true, aLire: [e] };
    };
    const ecarts = await rangerFaitsDocuments(2025, 'FCI', appel, () => {}, () => { lus++; return 'texte lu'; }, () => { lus++; return 'texte lu'; });
    return { ecarts, lus };
  };
  const e = createHash('sha256').update(pdf).digest('hex');
  assert.deepEqual(await passage(false), { ecarts: 0, lus: 1 });
  assert.deepEqual(await passage(true), { ecarts: 0, lus: 0 });
});

test('FCI31b1-13 (relecture 1, M2) : factures sans ligne = celles de l\'exercice seulement', () => {
  const j = juge([], [F('fait:1', N1, 500, '2024-12-03'), F('fait:2', N2, 500, '2025-01-03'), F('fait:3', N3, 500, '2026-01-03')]);
  assert.deepEqual(j.sansLigne.map((x) => x.cle), ['fait:2']);
});

test('FCI31b1-14 (relecture 2) : « * » sans mention d\'exonération imprimée = colonnes non lues ; contrôles cherchés dans les jeux an-2 à an+2', async () => {
  assert.ok(lireReleveFactures(releve().replace(/\* Exonération TVA[^\n]*/, '')).aProuver.some((r) => /sans mention d'exonération/.test(r)));
  const faits = creerFaits(stockageMemoire());
  const t = mois('04', '0000000000401', '0000000000402');
  const d = { faits, lister: async () => ({ ok: true, fichiers: [{ id: 'i1', nom: '2025-04 - Frais' }] }), telecharger: async () => ({ empreinte: sha(t) }), classement: async () => ({ ok: true }) };
  await rangerDocuments('at', 2023, { documents: [{ id: 'i1', empreinte: sha(t), texte: t }] }, d, 'FCI');
  const r = await rangerDocuments('at', 2025, { documents: [{ id: 'i1', empreinte: sha(t) }] }, d, 'FCI');
  assert.deepEqual(r.aLire, []); assert.equal(r.aProuver, 0);
});

test('FCI31b1-15 (lot 31b1-bis) : TOTAL après un saut de page ; « * » d\'auto-liquidation à prouver ; document voisin en échec sans effet sur « complet »', async () => {
  const saut = releve().replace(/( +TOTAL\n)/, '$10000 0001\n\n\n');
  assert.deepEqual(lireReleveFactures(saut).aProuver, []);
  assert.ok(lireReleveFactures(releve().replace(/( +TOTAL\n)/, '$1Texte\n')).aProuver.some((r) => /TOTAL du détail/.test(r)), 'une ligne de texte arrête la recherche');
  const auto = releve().replace(/\* Exonération TVA[^\n]*/, '* Prestation soumise à un régime d\'auto-liquidation.');
  assert.ok(lireReleveFactures(auto).aProuver.some((r) => /auto-liquidation/.test(r)));
  const faits = creerFaits(stockageMemoire());
  const textes = { a: mois('04', '0000000000401', '0000000000402').replace(/04\.2025/g, '04.2024').replace(/(\d\d\/04 )/g, '$1'), b: releve({ du: '01.01.2025', au: '31.12.2025', l1: `03/11 Offre compte pro                         1                     5,00                       0,00 *                        5,00\n       Facture N°${N1}` }) };
  textes.a = textes.a.replace('Facture N°0000000000402', 'Facture N°0000000000402\n       Facture N°0000000000403'); // inventé : document 2024 en échec
  const fichiers = [{ id: 'a', nom: '2024-04 - Frais' }, { id: 'b', nom: '2025-01 - Frais' }];
  const d = { faits, lister: async () => ({ ok: true, fichiers }), telecharger: async (_, id) => ({ empreinte: sha(textes[id]) }), classement: async () => ({ ok: true }) };
  const r = await rangerDocuments('at', 2025, { documents: fichiers.map((f) => ({ id: f.id, empreinte: sha(textes[f.id]), texte: textes[f.id] })) }, d, 'FCI');
  assert.equal(r.aProuver, 1); assert.equal(r.trous, 0); assert.equal(r.complet, true);
});

test('FCI31b2-14 (lot FCI-31b-2, demande du fil Chelsy) : relevé de période illisible : touche l\'exercice, sauf nom « AAAA-MM » d\'une autre année', async () => {
  const an = releve({ du: '01.01.2025', au: '31.12.2025' }), t = 'format inconnu sans période';
  const pour = async (nom) => {
    const textes = { a: an, b: t }, fichiers = [{ id: 'a', nom: '2025-01 - Frais' }, { id: 'b', nom }];
    const faits = creerFaits(stockageMemoire());
    const d = { faits, lister: async () => ({ ok: true, fichiers }), telecharger: async (_, id) => ({ empreinte: sha(textes[id]) }), classement: async () => ({ ok: true }) };
    return rangerDocuments('at', 2025, { documents: fichiers.map((f) => ({ id: f.id, empreinte: sha(textes[f.id]), texte: textes[f.id] })) }, d, 'FCI');
  };
  const r1 = await pour('2025-07 - Frais'), r2 = await pour('2026-07 - Frais'), r3 = await pour('Frais sans date');
  assert.equal(r1.aProuver, 1); assert.equal(r1.trous, 0); assert.equal(r1.complet, false);
  assert.equal(r2.aProuver, 1); assert.equal(r2.complet, true);
  assert.equal(r3.complet, false, 'nom sans « AAAA-MM » : touche l\'exercice');
});

test('FCI31b1-16 (lot Chelsy-37a) : n° imprimé « /facture N° » en minuscule (commission de mouvement CA) relié comme « Facture N° »', () => {
  const j = juge([B('b1', '2025-11-04', -500, `04.11 Cotis Offre Pro | ¨ | /facture N°${N1}`)], [F('fait:1', N1, 500, '2025-11-03')]);
  assert.equal(j.lignes[0].statut, 'reliee');
  const k = juge([B('b1', '2025-11-04', -500, `04.11 Cotis Offre Pro | /facture N°${N1} Facture N°${N2}`)], [F('fait:1', N1, 500, '2025-11-03')]);
  assert.match(k.lignes[0].raison, /plusieurs n°/);
});
