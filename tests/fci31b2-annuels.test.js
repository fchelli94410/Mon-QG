// Lot FCI-31b-2 (plan /mnt/project-files/refaire-zero/fci/plan-31b2.md v3 relu « pro ») : relevé annuel DAT, relevé annuel
// d'épargne professionnelle, historique CSV du compte-titres lus en faits ; familles 13 et 14 du classement FCI ; tests écrits
// avant le code, données INVENTÉES (aucun montant, n° ni nom réel).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lireReleveDat, faitsReleveDat, lectureDat } from '../compta/faits/releve-dat.js';
import { lireReleveEpargne, faitsReleveEpargne, lectureEpargne } from '../compta/faits/releve-epargne-pro.js';
import { lireHistoriqueTitres, faitsHistoriqueTitres, lectureTitres, ENTETE } from '../compta/faits/historique-titres.js';
import { jugerBanqueEntite, jeuBanqueEntite, reglesDe, RAISONS, PAR_TOTAL } from '../compta/faits/banque-entite.js';
import { entreesDe, entreeDe, documentsDe, nomJeuDocuments, rangerDocuments, annuelsControles, listerEntrees } from '../api/_compta_faits_documents.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';

const sha = (t) => createHash('sha256').update(t).digest('hex');
const CFG = reglesDe('FCI');

// ---------- relevé DAT (format du Crédit Agricole, montants inventés) ----------
const bloc = (souscrit, cap, nets, bruts) => `                DAT PROF REVENU 9
                Souscrit le ${souscrit}
                Échéance au ${souscrit.slice(0, 6)}2030
                Montant souscription initiale : ${cap}                                   Mouvements          Solde
                VALORISATION EN CAPITAL DE VOTRE DAT AU 31.12.2024                                  ${cap}
                Intérêts nets versés du 01.01.2025 au 31.12.2025                        ${nets}
                            Intérêts bruts                                              ${bruts}
                Intérêts courus non échus du 20.12.2025 au 31.12.2025 (1)                 1,00
`; // inventé
const TOT = '3 000,00', V0 = '2 000,00', DEB = '-1 000,00'; // inventé
const BLOCS = [['05.03.2024', '1 000,00', '30,00', '30,00'], ['17.04.2024', '2 000,00', '60,00', '60,00']]; // inventé
const dat = ({ blocs = BLOCS, synth = null } = {}) => `                                                       Relevé DAT
                SITUATION AU 31.12.2025
                SYNTHÈSE DE VOTRE CONTRAT
                Désignation                                     émission        échéance      souscrit       valorisé
${(synth || blocs).map((b) => `                DAT PROF REVENU 9                              ${b[0]}      ${b[0].slice(0, 6)}2030          ${b[1]}       ${b[1]}`).join('\n')}
                                                                                         TOTAL       ${TOT}
                DÉTAIL DE VOS PRODUITS
${blocs.map((b) => bloc(...b)).join('')}`; // inventé

test('FCI31b2-1 : relevé DAT lu par bloc, contrôles de la synthèse, aucun n° gardé', () => {
  const r = lireReleveDat(dat());
  assert.deepEqual(r.aProuver, []);
  assert.deepEqual(r.contrats.map((c) => [c.designation, c.souscrit, c.nets, c.bruts]), [['DAT PROF REVENU 9', '05.03.2024', 3000, 3000], ['DAT PROF REVENU 9', '17.04.2024', 6000, 6000]]); // inventé
  const f = faitsReleveDat({ texte: dat(), octetsSha: sha('pdf'), nom: 'n', id: 'i', origine: 'ocr' });
  assert.equal(f.doc[1].origine, 'ocr'); assert.equal(f.faits.length, 2);
  const lu = lectureDat(f.faits);
  assert.equal(lu.du, '2025-01-01'); assert.equal(lu.au, '2025-12-31'); assert.equal(lu.contrats[1].souscrit, '2024-04-17');
  assert.ok(lireReleveDat(dat({ synth: [['05.03.2024', '1 000,00']] })).aProuver.some((m) => /nombre de blocs/.test(m))); // inventé
  assert.ok(lireReleveDat(dat({ blocs: [['05.03.2024', '1 000,00', '30,00', '29,00']] , synth: [['05.03.2024', '1 000,00']] })).aProuver.some((m) => /bruts inférieurs/.test(m))); // inventé
  assert.ok(lireReleveDat(dat({ blocs: [['05.03.2024', '1 000,00', '30,00', '30,00']], synth: [['05.03.2024', '1 500,00']] })).aProuver.some((m) => /synthèse/.test(m))); // inventé
  assert.ok(lireReleveDat('autre chose').aProuver.some((m) => /format non lu/.test(m)));
});

// ---------- relevé annuel épargne professionnelle ----------
const epargne = ({ fin = '1 030,00', deux = false, cr = '+30,00' } = {}) => // inventé
 `                                     RELEVE ANNUEL
                                     EPARGNE PROFESSIONNELLE
                 COMPTE EXCEDENT PROFESSIONNEL
                 n° 11111111111                         01.01.2020       ${fin}
                 COMPTE EXCEDENT PROFESSIONNEL

                 n° ${deux ? '22222222222' : '11111111111'}
                 Souscrit le 01.01.2020
                 VALORISATION EN CAPITAL DE VOTRE COMPTE EXCEDENT

                 PROFESSIONNEL AU 31.12.2024                                      ${V0}
                 Total des mouvements créditeurs de l'année                ${cr}
                 Total des mouvements débiteurs de l'année                 ${DEB}
                 VALORISATION EN CAPITAL DE VOTRE COMPTE EXCEDENT

                 PROFESSIONNEL AU 31.12.2025                                      ${fin}
                 Intérêts bruts versés sur le compte pour cette période      30,00
                 Intérêts courus non échus au 31.12.2025 (1)                 2,00
`; // inventé

test('FCI31b2-2 : relevé d\'épargne : période des valorisations, équilibre, un seul compte, aucun n° de compte en faits', () => {
  assert.deepEqual(lireReleveEpargne(epargne()).aProuver, []);
  const f = faitsReleveEpargne({ texte: epargne(), octetsSha: sha('e'), nom: 'n', id: 'i' });
  assert.ok(f.faits.every(([k, v]) => !JSON.stringify([k, v]).includes('11111111111')), 'aucun fait ne porte un n° de compte');
  assert.deepEqual(lectureEpargne(f.faits), { du: '2024-12-31', au: '2025-12-31', interets: { cle: f.faits.find(([, v]) => v.champs.etiquette === 'interets')[0], montant: 3000, icne: 200, icneAu: '2025-12-31' } }); // inventé (icne : lot B2-1b-1)
  assert.ok(lireReleveEpargne(epargne({ fin: '1 031,00' })).aProuver.some((m) => /valorisation de début/.test(m))); // inventé
  assert.ok(lireReleveEpargne(epargne({ deux: true })).aProuver.some((m) => /plusieurs comptes/.test(m)));
});

// ---------- historique CSV du compte-titres ----------
const csv = (lignes, entete = ENTETE) => `\ufeff${[entete, ...lignes].map((l) => l.map((x) => `"${x}"`).join(';')).join('\n')}\n`;
const OP = (date, type, montant, lu = '2026-01-05') => [date, type, 'VALEUR X', '10', montant, '0,00 €', '99999', lu];
const HIST = [OP('03/03/2025', 'ACHAT COMPTANT', '- 1 000,00 €'), OP('10/06/2025', 'VENTE COMPTANT', '+ 1 100,00 €'), OP('01/09/2025', 'PAIEMENT DE COUPON', '+ 5,00 €')]; // inventé

test('FCI31b2-3 : historique des titres : en-tête, signe imprimé, table fermée des types, « Lu le », colonne Compte jamais gardée', () => {
  const r = lireHistoriqueTitres(csv(HIST));
  assert.deepEqual(r.aProuver, []); assert.equal(r.annee, '2025');
  assert.deepEqual(r.operations.map((o) => o.montant), [-100000, 110000, 500]); // inventé
  const f = faitsHistoriqueTitres({ texte: csv(HIST), octetsSha: sha('c'), nom: 'n', id: 'i' });
  assert.ok(f.faits.every(([, v]) => !JSON.stringify(v).includes('99999')));
  assert.equal(f.doc[1].origine, 'tableur');
  assert.equal(lectureTitres(f.faits).luLe, '2026-01-05');
  const a = (l, re) => assert.ok(lireHistoriqueTitres(csv(l)).aProuver.some((m) => re.test(m)), String(re));
  a([...HIST, OP('02/10/2025', 'TRANSFERT', '+ 1,00 €')], /type non lu/); // inventé
  a([OP('02/10/2025', 'VENTE COMPTANT', '1,00 €')], /signe non imprimé/); // inventé
  a([OP('02/10/2025', 'VENTE COMPTANT', '- 1,00 €')], /signe contraire/); // inventé
  a([OP('02/10/2025', 'VENTE COMPTANT', '+ 1,00 €', '2025-12-31')], /avant la fin de l'année/); // inventé
  a([OP('02/10/2025', 'VENTE COMPTANT', '+ 1,00 €', '16/12/2026')], /AAAA-MM-JJ/); // inventé
  a([OP('02/10/2025', 'VENTE COMPTANT', '+ 1,00 €'), OP('03/10/2025', 'VENTE COMPTANT', '+ 1,00 €', '2026-01-06')], /différent selon les lignes/); // inventé
  a([OP('02/10/2025', 'VENTE COMPTANT', '+ 1,00 €'), OP('03/01/2026', 'VENTE COMPTANT', '+ 1,00 €')], /plusieurs années/); // inventé
  assert.ok(lireHistoriqueTitres(csv(HIST, ['Date', 'Operation'])).aProuver.some((m) => /format non lu/.test(m)));
});

test('FCI31b2-4 : entrées de documents : FCI en liste, objet seul = « factures », entité sans documents ; motifs', () => {
  assert.deepEqual(entreesDe('FCI').map((e) => e.id), ['factures', 'dat', 'epargne', 'titres', 'cessions', 'pret-pge', 'frais', 'ventes', 'achats', 'assureur', 'loyer', 'conventions', 'portefeuille']); // lot FCI-31c-1 : + tableau du prêt ; lot FCI-B2-3-3a-5 : + conventions ; lot FCI-31c-2a : + notes de frais ; lot FCI-31d-1 : + ventes ; lot FCI-31e-1 : + assureur ; lot FCI-B2-3-4a : + cessions ; lot FCI-34-portefeuille-1 : + portefeuille
  assert.equal(documentsDe('FCI').compte, 'fci-ca-courant');
  assert.deepEqual(entreesDe('LMNP'), []);
  assert.equal(nomJeuDocuments('FCI'), 'documents-fci'); assert.equal(nomJeuDocuments('FCI', 'dat'), 'documents-fci-dat');
  const m = new RegExp(entreeDe('FCI', 'titres').motif);
  assert.ok(m.test('2025 - CA - Historique des operations compte titres - FCI.csv'));
  assert.ok(m.test('2025 - CA - Historique des operations compte titres - FCI (lu le 2026-12-20).csv'));
  assert.ok(!m.test('2025 - CA - Mouvements compte titres en cours - FCI.csv'));
  assert.ok(new RegExp(entreeDe('FCI', 'dat').motif).test('2026-01-13 - Releve DAT CA - FCI.pdf'));
  assert.ok(new RegExp(entreeDe('FCI', 'epargne').motif).test('2026-01-08 - CA - e-Releve Annuel - Epargne Professionnelle - FCI.pdf'));
  assert.equal(entreeDe('FCI', 'inconnue'), null);
  for (const e of entreesDe('FCI')) assert.ok(!/\d{5,}/.test(JSON.stringify(e).replace(/\b[0-9a-f]{64}\b/g, '')), 'aucun n° en config'); // lot A26h : empreintes sha256 (signes, reference_sha) permises
});

// ---------- serveur : documents annuels ----------
const serveur = (textes, fichiers) => {
  const faits = creerFaits(stockageMemoire());
  return { faits, d: { faits, lister: async () => ({ ok: true, fichiers }), telecharger: async (_, id) => ({ empreinte: sha(textes[id]) }), classement: async () => ({ ok: true }), maintenant: new Date('2026-12-21T00:00:00Z') } };
};
const envoi = (textes, fichiers) => ({ documents: fichiers.map((f) => ({ id: f.id, empreinte: sha(textes[f.id]), texte: textes[f.id] })) });

test('FCI31b2-5 : documents annuels : complet, année du « au », en double, relevés AAAA-1 et AAAA, 2e passage sans écriture', async () => {
  const t24 = epargne().replace(/31\.12\.2025/g, '31.12.2024x').replace(/31\.12\.2024(?!x)/g, '31.12.2023').replace(/31\.12\.2024x/g, '31.12.2024');
  const textes = { a: t24, b: epargne() }, fichiers = [{ id: 'a', nom: '2025-01-08 - E' }, { id: 'b', nom: '2026-01-08 - E' }];
  const { faits, d } = serveur(textes, fichiers);
  const r = await rangerDocuments('at', 2025, envoi(textes, fichiers), d, 'FCI', 'epargne');
  assert.equal(r.ok, true); assert.equal(r.aProuver, 0); assert.equal(r.complet, true, 'M3 : relevés 2024 et 2025 jamais « en double »');
  const j = (await faits.jeuActif('documents-fci-epargne', 2025)).valeur;
  assert.deepEqual(j.docs.map((x) => [x.annee, x.couvre]).sort(), [['2024', false], ['2025', true]]);
  assert.equal((await faits.jeuActif('documents-fci', 2025)), null, 'jeu des factures jamais touché');
  const r2 = await rangerDocuments('at', 2025, { documents: fichiers.map((f) => ({ id: f.id, empreinte: sha(textes[f.id]) })) }, d, 'FCI', 'epargne');
  assert.equal(r2.deja, true); assert.equal(r2.ecrites, 0);
  const a = await annuelsControles(2025, 'FCI', faits);
  assert.equal(a.find((x) => x.id === 'epargne').lecture.interets.montant, 3000); // inventé
  assert.equal(a.find((x) => x.id === 'dat').doc, null);
  // deux relevés de la même année : les deux en double, exercice incomplet
  const t2 = { a: epargne(), b: epargne().replace('Souscrit le 01.01.2020', 'Souscrit le 01.01.2020 ') };
  const s2 = serveur(t2, fichiers);
  const r3 = await rangerDocuments('at', 2025, envoi(t2, fichiers), s2.d, 'FCI', 'epargne');
  assert.equal(r3.aProuver, 2); assert.equal(r3.complet, false);
});

test('FCI31b2-6 : historique des titres : 1re opération en mars couvre l\'année ; fichier « (lu le …) » = historique changé', async () => {
  const textes = { a: csv(HIST) }, fichiers = [{ id: 'a', nom: '2025 - CA - Historique des operations compte titres - FCI.csv' }];
  const s = serveur(textes, fichiers);
  const r = await rangerDocuments('at', 2025, envoi(textes, fichiers), s.d, 'FCI', 'titres');
  assert.equal(r.complet, true); assert.equal(r.aProuver, 0);
  const t2 = { a: csv(HIST), b: csv([...HIST, OP('02/10/2025', 'VENTE COMPTANT', '+ 1,00 €')]) }; // inventé
  const f2 = [...fichiers, { id: 'b', nom: '2025 - CA - Historique des operations compte titres - FCI (lu le 2026-12-20).csv' }];
  const s2 = serveur(t2, f2);
  const r2 = await rangerDocuments('at', 2025, envoi(t2, f2), s2.d, 'FCI', 'titres');
  assert.equal(r2.complet, false); assert.equal(r2.aProuver, 2);
  const j = (await s2.faits.jeuActif('documents-fci-titres', 2025)).valeur;
  assert.ok(j.docs.find((x) => x.id === 'b').a_prouver.some((m) => /historique changé/.test(m)));
  assert.match((await rangerDocuments('at', 2025, {}, s.d, 'FCI', 'inconnue')).erreur, /entrée de documents inconnue/);
  assert.equal((await rangerDocuments('at', 2025, {}, s.d, 'LMNP', 'dat')).erreur, 'entité sans documents suivis');
});

test('FCI31b2-7 : op=documents : une entrée par config, fichiers de chacune', async () => {
  const r = await listerEntrees('at', 2025, 'FCI', async (_, an, e, id) => ({ ok: true, compte: entreeDe(e, id).compte, fichiers: [{ id: `f-${id}`, nom: 'x' }] }));
  assert.deepEqual(r.entrees.map((e) => [e.id, e.compte]), [['factures', 'fci-ca-courant'], ['dat', 'fci-ca-courant'], ['epargne', 'fci-ca-excedent'], ['titres', 'fci-ca-titres'], ['cessions', 'fci-ca-titres'], ['pret-pge', 'fci-ca-courant'], ['frais', 'fci-ca-courant'], ['ventes', 'fci-ca-courant'], ['achats', 'fci-ca-courant'], ['assureur', 'fci-ca-courant'], ['loyer', 'fci-ca-courant'], ['conventions', 'fci-ca-courant'], ['portefeuille', 'fci-ca-titres']]); // lot FCI-31c-1 ; lot FCI-B2-3-3a-5 : + conventions ; lot FCI-31c-2a : + frais ; lot FCI-31d-1 : + ventes ; lot FCI-31e-1 : + assureur ; lot FCI-B2-3-4a : + cessions
  assert.equal((await listerEntrees('at', 2025, 'LMNP')).erreur, 'entité sans documents suivis');
});

// ---------- classement : familles 13, 14, 1 ----------
const L = (id, compte, date, montant, libelle) => ({ id, compte, date, montant, libelle });
const C = (designation, souscrit, nets) => ({ cle: `fait:${designation}:${souscrit}`, designation, souscrit, nets, bruts: nets });
const DATE = { id: 'dat', lecteur: 'releve-dat-ca', compte: 'fci-ca-courant', familles: [13], doc: 'doc:dat', lecture: { contrats: [C('DAT PROF REVENU 9', '2024-03-05', 3000), C('DAT PROF REVENU 9', '2024-04-17', 6000)] } }; // inventé
const EPA = { id: 'epargne', lecteur: 'releve-epargne-pro-ca', compte: 'fci-ca-excedent', familles: [13], doc: 'doc:epa', lecture: { interets: { cle: 'fait:i', montant: 3000 } } }; // inventé
const TIT = { id: 'titres', lecteur: 'historique-titres-ca', compte: 'fci-ca-titres', familles: [14], doc: 'doc:tit', lecture: { operations: [
  { cle: 'fait:o1', date: '2025-03-03', type: 'ACHAT COMPTANT', montant: -100000 }, { cle: 'fait:o2', date: '2025-06-10', type: 'VENTE COMPTANT', montant: 110000 }, { cle: 'fait:o3', date: '2025-09-01', type: 'PAIEMENT DE COUPON', montant: 500 }] } }; // inventé
const INT = (id, date, m) => L(id, 'fci-ca-courant', date, m, `${date.slice(8, 10)}.${date.slice(5, 7)} Intérêts Dat Prof Revenu 9`);
const DAT_L = [INT('d1', '2025-06-05', 1500), INT('d2', '2025-12-05', 1500), INT('d3', '2025-06-17', 3000), INT('d4', '2025-12-17', 3000)]; // inventé
const juge = (lignes, annuels) => Object.fromEntries(jugerBanqueEntite({ an: 2025, lignes, cfg: CFG, annuels }).lignes.map((l) => [l.id, l]));

test('FCI31b2-8 : famille 13 DAT : reliée par total annuel, contrôle par contrat, désignation', () => {
  const s = juge(DAT_L, [DATE, EPA, TIT]);
  for (const k of ['d1', 'd2', 'd3', 'd4']) { assert.equal(s[k].statut, 'reliee'); assert.equal(s[k].raison, PAR_TOTAL); assert.match(s[k].preuve, /^total-annuel dat\|DAT PROF REVENU 9 doc:dat$/); }
  const j = jugerBanqueEntite({ an: 2025, lignes: DAT_L, cfg: CFG, annuels: [DATE] });
  assert.equal(j.parTotal, 4); assert.deepEqual(j.sansLigne, []);
  // groupe juste mais contrat faux : lignes du jour de souscription ≠ intérêts du contrat
  const faux = [INT('d1', '2025-06-05', 1000), INT('d2', '2025-12-05', 1000), INT('d3', '2025-06-17', 3500), INT('d4', '2025-12-17', 3500)]; // inventé
  assert.ok(Object.values(juge(faux, [DATE])).every((l) => l.statut === 'a-prouver' && /répartition par contrat/.test(l.raison)));
  // somme ≠ total
  assert.match(juge(DAT_L.slice(1), [DATE]).d2.raison, /somme des lignes différente/);
  // jours de souscription en double : contrôle non fait (note), reliée
  const dbl = { ...DATE, lecture: { contrats: [C('DAT PROF REVENU 9', '2024-03-05', 3000), C('DAT PROF REVENU 9', '2023-05-05', 6000)] } }; // inventé
  const jd = jugerBanqueEntite({ an: 2025, lignes: DAT_L, cfg: CFG, annuels: [dbl] });
  assert.equal(jd.parTotal, 4); assert.equal(jd.notes.length, 1);
  // désignation absente du libellé ; deux désignations
  assert.match(juge([L('x', 'fci-ca-courant', '2025-06-05', 100, '05.06 Intérêts Dat Prof Revenu 99')], [DATE]).x.raison, /désignation du contrat non imprimée/);
  const deux = { ...DATE, lecture: { contrats: [...DATE.lecture.contrats, C('DAT PROF', '2024-01-02', 1)] } };
  assert.match(juge([INT('y', '2025-06-05', 1500)], [deux]).y.raison, /plusieurs contrats/);
  // aucun document lu et contrôlé ; compte sans entrée = RAISONS[13] inchangée
  assert.match(juge(DAT_L, [{ ...DATE, doc: null, lecture: null }]).d1.raison, /aucun relevé annuel du dépôt à terme/);
  assert.equal(juge(DAT_L, []).d1.raison, RAISONS[13]);
  // contrat imprimé sans ligne
  const sl = jugerBanqueEntite({ an: 2025, lignes: [], cfg: CFG, annuels: [DATE, EPA] }).sansLigne;
  assert.equal(sl.length, 3);
});

test('FCI31b2-9 : famille 13 épargne et famille 14 titres', () => {
  const e = juge([L('e', 'fci-ca-excedent', '2025-11-06', 3000, '01.11 Intérêts De L\'année 1')], [EPA]).e; // inventé
  assert.equal(e.statut, 'reliee'); assert.equal(e.raison, PAR_TOTAL);
  assert.match(juge([L('e', 'fci-ca-excedent', '2025-11-06', 2999, '01.11 Intérêts De L\'année 1')], [EPA]).e.raison, /somme des lignes/); // inventé
  const T = (id, date, m, lib) => L(id, 'fci-ca-titres', date, m, lib);
  const s = juge([T('t1', '2025-03-03', -100000, '03.03 Achat X'), T('t2', '2025-06-10', 110000, '10.06 Vente X'), T('t3', '2025-09-01', 500, '01.09 Coupons X')], [TIT]); // inventé
  assert.ok(['t1', 't2', 't3'].every((k) => s[k].statut === 'reliee' && s[k].raison === null));
  assert.equal(s.t1.preuve, 'fait:o1 doc:tit');
  assert.match(juge([T('t', '2025-03-04', -100000, '04.03 Achat X')], [TIT]).t.raison, /aucune opération de l'historique/); // inventé
  assert.match(juge([T('t', '2025-03-03', 100000, '03.03 Vente X')], [TIT]).t.raison, /aucune opération/); // inventé : sens contraire
  const dbl = { ...TIT, lecture: { operations: [...TIT.lecture.operations, { ...TIT.lecture.operations[0], cle: 'fait:o9' }] } };
  assert.match(juge([T('t', '2025-03-03', -100000, '03.03 Achat X')], [dbl]).t.raison, /plusieurs opérations/); // inventé
  assert.match(juge([T('t', '2025-03-03', -100000, '03.03 Achat X'), T('u', '2025-03-03', -100000, '03.03 Achat X')], [TIT]).u.raison, /plusieurs/); // inventé
  assert.match(juge([T('t', '2025-03-03', -100000, '03.03 Achat X')], [{ ...TIT, doc: null, lecture: null }]).t.raison, /aucun historique/); // inventé
  assert.equal(juge([T('t', '2025-03-03', -100000, '03.03 Achat X')], []).t.raison, RAISONS[14]); // inventé
  assert.match(RAISONS[14], /historique/);
  assert.equal(jugerBanqueEntite({ an: 2025, lignes: [], cfg: CFG, annuels: [TIT] }).sansLigne.length, 3);
});

test('FCI31b2-10 : famille 1 = raison fermée « aucun document de prêt configuré »', () => {
  const s = juge([L('p', 'fci-ca-courant', '2025-01-04', -100, '04.01 Ech Prêt 1 040125 Capital')], [DATE]); // inventé
  assert.equal(s.p.raison, RAISONS[1]); assert.match(RAISONS[1], /aucun document de prêt configuré/);
});

test('FCI31b2-11 : clés des jeux de documents dans le classement (un jeu change → nouvelle clé), compteur par total', () => {
  const e = (dat) => jeuBanqueEntite('FCI', 2025, { lignes: DAT_L, releves: 'jeu:r', documents: { factures: 'jeu:f', dat, epargne: null, titres: null }, annuels: [DATE] }, new Date('2026-12-21T00:00:00Z'));
  const a = e('jeu:d1'), b = e('jeu:d2');
  assert.notEqual(a.jeu[0], b.jeu[0]);
  assert.equal(a.jeu[1].compteurs.reliee_par_total, 4);
  assert.equal(a.jeu[1].version_code, 'banque-entite-16'); // lot C2-2c7 : famille 6 ; lot FCI-31c-1 : famille 1 ; lot FCI-31c-2b-1 : famille 7 ; lot FCI-31d-2 : famille 12
});

test('FCI31b2-12 : MOYEN 31a-1 (groupe ambigu pris) et 31a-2 (annulation au début des relevés lus)', () => {
  const D = '21.07 Virement Vir Inst vers Fournisseur Alpha', A = '21.07 Annul. Vir Inst vers Fournisseur Alpha';
  const s = juge([L('1', 'fci-ca-courant', '2025-07-21', -100, D), L('2', 'fci-ca-courant', '2025-07-21', -100, D), L('3', 'fci-ca-courant', '2025-07-21', 100, A)], []);
  assert.ok(['1', '2', '3'].every((k) => s[k].statut === 'a-prouver'));
  assert.match(s['3'].raison, /annulation ambiguë/);
  const t = juge([L('a', 'fci-ca-courant', '2025-01-03', 100, '03.01 Annul. Vir Inst vers Fournisseur Beta'), L('b', 'fci-ca-courant', '2025-03-01', -5, '01.03 Cotis Offre')], []);
  assert.match(t.a.raison, /annulation ambiguë : aucun virement en face, à 5 jours ou moins du début/);
  const u = juge([L('z', 'fci-ca-courant', '2025-01-01', -5, '01.01 Cotis Offre'), L('a', 'fci-ca-courant', '2025-02-20', 100, '20.02 Annul. Vir Inst vers Fournisseur Beta')], []);
  assert.equal(u.a.raison, RAISONS[9]);
});

test('FCI31b2-13 : robot : boucle sur les entrées, CSV en UTF-8 sans pdftotext, scan en OCR, classement à la dernière entrée seulement', async () => {
  const { rangerFaitsDocuments } = await import('../compta/preuves/charger.mjs');
  const pdf = Buffer.from('pdf inventé'), csvb = Buffer.from(csv(HIST));
  const e = (b) => createHash('sha256').update(b).digest('hex');
  const requetes = [], corps = [];
  let pdftotext = 0, ocr = 0;
  const appel = async (q, c) => {
    requetes.push(q);
    if (q.startsWith('op=documents&')) return { ok: true, entrees: [{ id: 'dat', compte: 'fci-ca-courant', fichiers: [{ id: 'p', nom: 'r.pdf' }] }, { id: 'titres', compte: 'fci-ca-titres', fichiers: [{ id: 'c', nom: 'h.csv' }] }] };
    if (q.startsWith('op=pdf')) { const b = q.includes('id=c') ? csvb : pdf; return { ok: true, empreinte: e(b), pdf: b.toString('base64') }; }
    if (c.documents.some((x) => x.texte)) { corps.push(c.documents[0]); return { ok: true, aLire: [], documents: 1, lus: 1, aProuver: 0, trous: 0, manquants: 0, complet: true, classement: { ok: true } }; }
    return { ok: true, aLire: [c.documents[0].empreinte] };
  };
  const ecarts = await rangerFaitsDocuments(2025, 'FCI', appel, () => {}, () => { pdftotext++; return ''; }, () => { ocr++; return 'texte OCR'; });
  assert.equal(ecarts, 0);
  assert.equal(pdftotext, 1); assert.equal(ocr, 1);
  assert.equal(corps[0].origine, 'ocr'); assert.equal(corps[1].texte, csv(HIST)); assert.equal(corps[1].origine, undefined);
  assert.ok(requetes.some((q) => q.startsWith('op=pdf') && q.includes('&entree=titres')));
  const df = requetes.filter((q) => q.startsWith('op=documentsfaits'));
  assert.ok(df.filter((q) => q.includes('entree=dat')).every((q) => q.includes('classer=non')));
  assert.ok(df.filter((q) => q.includes('entree=titres')).every((q) => !q.includes('classer=non')));
});

