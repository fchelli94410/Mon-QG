// Lot C2-AFF (plan refaire-zero/chelsy/plan-c2-aff-v3.md relu « pro ») : affectation du résultat de N-1 prouvée par le PV d'AG
// lu par programme (compta/faits/juridique.js › lirePvAffectation, jeu « jur-<e> » › pv_affectation, compta/faits/affectation.js).
// Textes inventés reprenant la mise en page pdftotext -layout d'un PV réel ; SIREN, noms, montants, dates et empreintes inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lirePvAffectation, champsPv } from '../compta/faits/juridique.js';
import { faitsPiece, jeuPieces } from '../compta/faits/pieces-entite.js';
import { reglagesPiece, rangerPiecesEntite } from '../api/_compta_faits_entite.js';
import { creerFaits, stockageMemoire, valeurFait } from '../api/_faits.js';
import { affectationN1 } from '../compta/faits/affectation.js';
import { journalEntite } from '../compta/faits/journal-entite.js';

const SIREN = '222333444';
/** PV inventé ; o modifie une partie */
function pv(o = {}) {
  const v = { siren: '222 333 444', titre: 'DU 12 JUIN 2024', clos: '2023', res: '1 500,00', ran: '1 200,00', res2: '300,00', total: '1 500,00', ...o }; // inventé
  return `Docusign Envelope ID: 00000000-1111-2222-3333-444444444444
                                   EXEMPLE HOLDING
                                   Société civile
                              au capital de 6 000 euros
                                ${v.siren} RCS VILLE

                  RAPPORT DE GESTION DE LA GÉRANCE À L'ASSEMBLÉE GÉNÉRALE
                                 ${v.titre}

            Nous vous proposons d'affecter le bénéfice de la manière suivante :
            Au compte « report à nouveau »                                ${v.ran} euros
            Au compte « autres réserves »                                   ${v.res2} euros

                                      Page 1 sur 3
Docusign Envelope ID: 00000000-1111-2222-3333-444444444444
                  PROCÈS-VERBAL DES DÉCISIONS DE L'ASSEMBLÉE GÉNÉRALE
                                 ${v.titre}

            ${o.premiere || 'PREMIÈRE'} RÉSOLUTION

            L'Assemblée Générale, après avoir entendu la lecture du rapport de gestion, approuve les
            comptes annuels de l'exercice clos le 31 décembre ${v.clos} dans les formes prévues à l'article 1856
            du Code civil et 41 du décret du 3 juillet 1978.

            ${o.adopt1 || 'Cette résolution est adoptée à l\'unanimité.'}

            ${o.deuxieme || 'DEUXIÈME'} RÉSOLUTION

            Conformément à la proposition de la gérance, l'Assemblée Générale constate que les comptes
            de l'exercice clos le 31 décembre ${o.clos2 || v.clos} font apparaître un ${o.sens || 'bénéfice'} de ${v.res} euros, qu'elle
            décide d'affecter de la manière suivante :

            Au compte « report à nouveau »                                ${v.ran} euros
${o.lignes ?? `
            Au compte « autres réserves »                                   ${v.res2} euros
`}
            ${o.totalLib || 'Bénéfice de l\'exercice'}                                           ${v.total} euros
${o.apres || ''}
                                      Page 2 sur 3
Docusign Envelope ID: 00000000-1111-2222-3333-444444444444

            Conformément à la loi, l'Assemblée Générale constate qu'aucun dividende n'a été distribué au
            titre des trois exercices précédents.

            Cette résolution est adoptée à l'unanimité.
${o.troisieme ?? `
            TROISIÈME RÉSOLUTION

            L'Assemblée Générale approuve successivement chacune des conventions.

            Cette résolution est adoptée à l'unanimité.
`}
            ${o.fin ?? 'L\'ordre du jour étant épuisé, le Président déclare la séance levée.'}

                                      Page 3 sur 3
Docusign Envelope ID: 00000000-1111-2222-3333-444444444444
                                   EXEMPLE HOLDING
                              au capital de 6 000 euros
                     ASSEMBLEE GENERALE ORDINAIRE ANNUELLE ${v.titre}
                                 FEUILLE DE PRESENCE
`;
}

test('AFF-1 : PV conforme (Docusign, « Page N sur M », rapport de gestion avant, feuille de présence après, décret de 1978, négation des dividendes) : lu', () => {
  const r = lirePvAffectation(pv());
  assert.deepEqual(r.refus, []);
  assert.equal(r.siren, SIREN); assert.equal(r.date_ag, '2024-06-12'); assert.equal(r.clos, 2023);
  assert.equal(r.sens, 'benefice'); assert.equal(r.resultat, 150000); // inventé
  assert.deepEqual(r.affectations, [{ libelle: 'report a nouveau', montant: 120000, integrale: false }, { libelle: 'autres reserves', montant: 30000, integrale: false }]); // inventé
  assert.equal(r.docusign, true);
  const c = champsPv(r);
  assert.equal(c.piece, 'pv'); assert.equal(c.nb, 2); assert.equal(c.l1_libelle, 'report a nouveau'); assert.equal(c.l2_montant, 30000); assert.equal(c.docusign, 'oui');
  assert.doesNotThrow(() => valeurFait({ date: null, champs: c, texte_sha: 'a'.repeat(64) }));
  // sans accents, SECONDE, 1er du mois en majuscules accentuées
  const s = lirePvAffectation(pv({ deuxieme: 'SECONDE', titre: 'DU 1ER FÉVRIER 2024' }).normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
  assert.deepEqual(s.refus, []); assert.equal(s.date_ag, '2024-02-01');
});

test('AFF-2 : refus du lecteur', () => {
  const refus = (/** @type {string} */ t, /** @type {RegExp} */ re) => { const r = lirePvAffectation(t); assert.match(r.refus.join(' | '), re); };
  refus(pv({ fin: 'La séance est levée.' }), /fin des résolutions non trouvée/);
  refus(pv().replace('approuve les\n            comptes annuels', 'prend acte des\n            comptes annuels'), /approbation des comptes non lue/);
  refus(pv({ adopt1: 'Cette résolution est rejetée.' }), /résolution|approbation/);
  refus(pv({ adopt1: 'Cette résolution n\'est pas adoptée.' }), /résolution|approbation/);
  refus(pv({ adopt1: 'Cette résolution est adoptée à l\'unanimité. Cette résolution est adoptée à l\'unanimité.' }), /formule\(s\) d'adoption/);
  refus(pv({ troisieme: '\n            RÉSOLUTION EXTRAORDINAIRE SUR LA RESOLUTION\n' }), /titre de résolution non reconnu/);
  refus(pv({ total: '1 400,00' }), /somme/); // inventé
  refus(pv({ totalLib: 'Total' }), /total/);
  refus(pv({ apres: '            Bénéfice de l\'exercice                1 500,00 euros\n' }), /total/); // inventé
  refus(pv({ lignes: '\n            Au compte « autres réserves »                                   300 euros\n' }), /montant non lu|somme/);
  refus(pv({ apres: '            Un dividende de 3 000 euros est versé aux associés.\n' }), /montant non lu|dividende/); // inventé
  refus(pv({ troisieme: '\n            TROISIÈME RÉSOLUTION\n\n            L\'Assemblée Générale décide un versement de 500 € aux associés.\n\n            Cette résolution est adoptée à l\'unanimité.\n' }), /montant non lu/); // inventé
  refus(pv({ troisieme: '\n            TROISIÈME RÉSOLUTION\n\n            L\'Assemblée Générale décide un prélèvement sur les réserves.\n\n            Cette résolution est adoptée à l\'unanimité.\n' }), /distribution ou prélèvement/);
  refus(pv().replace('PROCÈS-VERBAL DES DÉCISIONS DE L\'ASSEMBLÉE GÉNÉRALE\n                                 DU 12 JUIN 2024', 'PROCÈS-VERBAL\n                                 DU 13 JUIN 2024'), /date de l'assemblée/);
  // relecture du code 1 : distributions écrites autrement (toute devise hors des positions lues est refusée)
  const t3 = (/** @type {string} */ x) => pv({ troisieme: `\n            TROISIÈME RÉSOLUTION\n\n            ${x}\n\n            Cette résolution est adoptée à l'unanimité.\n` });
  for (const x of ['L\'Assemblée décide de payer la somme de 3 000 (trois mille) euros.', 'Elle alloue 3000.00 euros.', 'Elle alloue 3 000.00 €.', 'Elle alloue 3 000,- euros.', 'Elle alloue € 3 000.', 'Elle alloue 3 KEUR.', 'Elle alloue trois mille euros.', 'Elle alloue 3 M€.', 'Elle alloue 3 MEUR.', 'Elle alloue 3 000 €uros.']) refus(t3(x), /montant non lu/); // inventé
  for (const x of ['Elle décide de verser une somme aux associés.', 'Elle décide la mise en répartition des réserves.', 'Elle décide un acompte.', 'Elle répartit les autres réserves.', 'Les réserves se répartissent ainsi.', 'Elle décide la mise en paiement.', 'Elle attribue les réserves aux associés.', 'Elle décide le partage des réserves.', 'Elle décide de rembourser les associés.']) refus(t3(x), /distribution ou prélèvement imprimé/);
  refus(pv().replace('            PREMIÈRE RÉSOLUTION', '            Résolution préalable : dividende.\n            Cette résolution est adoptée à l\'unanimité.\n\n            PREMIÈRE RÉSOLUTION'), /avant le premier titre/);
  refus(pv({ lignes: '\n            Au compte « report à nouveau »                                  300,00 euros\n' }), /en double/); // inventé
  refus(pv({ titre: 'DU 31 JUIN 2024' }), /date de l'assemblée/);
  refus(pv({ titre: 'DU 99 JUIN 2024' }), /date de l'assemblée/);
  refus(pv().replace('            PREMIÈRE RÉSOLUTION', '            Cette résolution, mise aux voix, est adoptée.\n\n            PREMIÈRE RÉSOLUTION'), /avant le premier titre/);
  refus(pv({ siren: '' }).replace(/ RCS VILLE/, ''), /SIREN/);
  refus(pv({ clos2: '2022' }), /exercice clos/);
  refus(pv({ troisieme: '\n            TROISIÈME RÉSOLUTION\n\n            L\'Assemblée Générale décide d\'affecter la réserve.\n\n            Cette résolution est adoptée à l\'unanimité.\n' }), /affectation/);
});

test('AFF-3 : perte lue', () => {
  const r = lirePvAffectation(pv({ sens: 'perte', totalLib: 'Perte de l\'exercice', res: '1 500,00' })); // inventé
  assert.deepEqual(r.refus, []); assert.equal(r.sens, 'perte'); assert.equal(r.resultat, 150000); // inventé
});

const M = new Date('2024-09-01T00:00:00Z');
const sha = (/** @type {Buffer} */ b) => createHash('sha256').update(b).digest('hex');
const P1 = Buffer.from('%PDF pv inventé 1'), P2 = Buffer.from('%PDF pv inventé 2');
const NOM = '2024-06-12 - PV AG approbation comptes 2023 - Ex.pdf';
const MOTIFS = { pv: /^\d{4}-\d\d-\d\d - PV AG approbation comptes \d{4}\b.*\.pdf$/ };
const SIGNES = [{ sha256: sha(P1), date_vue: '2024-07-01', source: 'signature vue à l\'image (inventé)' }];
const CFG = { siren_entite: SIREN, signes: [], signes_pv: SIGNES, motifs: MOTIFS };
const piece = (/** @type {string} */ t, nom = NOM, b = P1) => ({ ...faitsPiece('jur', { texte: t, nom, id: nom, empreinte: sha(b) }), nom });
const jeu = (/** @type {any[]} */ lus, cfg = CFG, an = 2024) => jeuPieces('jur', 'EX', an, lus, M, [], cfg).jeu[1];

test('AFF-4 : jeu : PV de N-1 retenu seulement s\'il est sûr ; sinon à prouver « PV : » et pv_affectation null', () => {
  const ok = jeu([piece(pv())]);
  assert.ok(ok.pv_affectation); assert.equal(ok.pv_affectation.date_ag, '2024-06-12'); assert.equal(ok.pv_affectation.resultat, 150000); // inventé
  assert.ok(!ok.a_prouver.some((/** @type {string} */ x) => /^PV/.test(x)));
  assert.ok(ok.limites.some((/** @type {string} */ x) => /signature électronique/.test(x)));
  const ap = (/** @type {any} */ j, /** @type {RegExp} */ re) => { assert.equal(j.pv_affectation, null); assert.match(j.a_prouver.join(' | '), re); };
  ap(jeu([piece(pv())], CFG, 2025), /non rangé/);
  ap(jeu([piece(pv()), piece(pv(), '2024-06-13 - PV AG approbation comptes 2023 - Ex (2).pdf', P2)], { ...CFG, signes_pv: [...SIGNES, { ...SIGNES[0], sha256: sha(P2) }] }), /deux PV|date du nom/);
  ap(jeu([piece(pv(), '2024-06-13 - PV AG approbation comptes 2023 - Ex.pdf')]), /date du nom/);
  ap(jeu([piece(pv())], { ...CFG, signes_pv: [] }), /signature non vue/);
  ap(jeu([piece(pv())], { ...CFG, signes_pv: [{ ...SIGNES[0], date_vue: '2024-06-01' }] }), /signature non vue/);
  ap(jeu([piece(pv()), piece('illisible', '2024-08-01 - PV AG approbation comptes 2023 - rectificatif.pdf', P2)]), /PV : /);
  ap(jeu([piece(pv())], { ...CFG, siren_entite: '555666777' }), /SIREN/);
  // nom à deux motifs (motifs inventés) : ignoré et dit
  ap(jeu([piece(pv())], { ...CFG, motifs: { ...MOTIFS, statuts: /PV AG/ } }), /deux motifs/);
  // sans motif pv en config : rien n'est dit du PV (entités sans PV configuré)
  const sans = jeu([], { siren_entite: SIREN, signes: [], motifs: {} });
  assert.equal(sans.pv_affectation, null); assert.ok(!sans.a_prouver.some((/** @type {string} */ x) => /PV/.test(x)));
});

test('AFF-5 : réglages : motif pv et signes_pv transmis ; serveur : renommage sans relecture', async () => {
  const cfgTout = { pieces: { EX: { racine: 'R', jur: { dossier: 'J', siren_entite: SIREN, pv: '^\\d{4}-\\d\\d-\\d\\d - PV AG approbation comptes \\d{4}\\b.*\\.pdf$', signes_pv: SIGNES } } } };
  const r = /** @type {any} */ (reglagesPiece('EX', 2024, 'jur', cfgTout));
  assert.ok(r.motif.test(NOM)); assert.ok(r.jur.motifs.pv.test(NOM)); assert.deepEqual(r.jur.signes_pv, SIGNES);
  const faits = creerFaits(stockageMemoire());
  let fichiers = [{ nom: NOM, id: 'S' }];
  const d = (/** @type {Date} */ m) => ({ faits, reglages: { dossier: 'R/J', motif: { test: (/** @type {string} */ n) => MOTIFS.pv.test(n) }, jur: CFG }, lister: async () => fichiers, telecharger: async () => P1, maintenant: m });
  const r1 = await rangerPiecesEntite('j', 2024, 'EX', 'jur', { pieces: [{ id: 'S', empreinte: sha(P1), texte: pv() }] }, d(M));
  assert.equal(r1.ok, true); assert.equal(r1.faits, 5); // lot FCI-B3-34-2a1 : + fait du jugement
  assert.ok((await faits.jeuActif('jur-ex', 2024)).valeur.pv_affectation);
  fichiers = [{ nom: '2024-06-14 - PV AG approbation comptes 2023 - Ex.pdf', id: 'S' }];
  const r2 = await rangerPiecesEntite('j', 2024, 'EX', 'jur', {}, d(new Date('2024-09-02T00:00:00Z')));
  assert.equal(r2.lus, 0);
  assert.equal((await faits.jeuActif('jur-ex', 2024)).valeur.pv_affectation, null);
});

const AFF = { benefice: '120000', perte: '129000', report: { crediteur: '110000', debiteur: '119000' }, comptes: [{ libelle: '^autres? reserves?$', compte: '106800' }] };
const PVA = { date_ag: '2024-06-12', clos: 2023, sens: 'benefice', resultat: 150000, affectations: [{ libelle: 'report a nouveau', montant: 120000 }, { libelle: 'autres reserves', montant: 30000 }], doc: 'doc:x', fait: 'fait:x' }; // inventé
const jambes = (/** @type {any} */ r) => r.od.flatMap((/** @type {any} */ x) => x.lignes.map((/** @type {any} */ y) => [y.compte, y.debit, y.credit]));

test('AFF-6 : écriture d\'affectation (bénéfice, perte, contrôles d\'ouverture)', () => {
  // bénéfice, 119 débiteur = report : 119 soldé, aucune jambe à zéro en 110
  let r = affectationN1({ an: 2024, cfg: AFF, jur: { pv_affectation: PVA, a_prouver: [] }, ouverture: { 120000: -150000, 119000: 120000 } }); // inventé
  assert.equal(r.statut.statut, 'prouve');
  assert.deepEqual(jambes(r), [['120000', 150000, 0], ['119000', 0, 120000], ['106800', 0, 30000]]); // inventé
  assert.equal(r.od[0].date, '2024-06-12'); assert.equal(r.od[0].statut, 'prouve');
  // report > solde débiteur du 119 : reste en 110
  r = affectationN1({ an: 2024, cfg: AFF, jur: { pv_affectation: PVA, a_prouver: [] }, ouverture: { 120000: -150000, 119000: 50000 } }); // inventé
  assert.deepEqual(jambes(r), [['120000', 150000, 0], ['119000', 0, 50000], ['110000', 0, 70000], ['106800', 0, 30000]]); // inventé
  // perte : 110 créditeur partiel, reste au débit du 119
  const perte = { ...PVA, sens: 'perte', affectations: [{ libelle: 'report a nouveau', montant: 150000 }] }; // inventé
  r = affectationN1({ an: 2024, cfg: AFF, jur: { pv_affectation: perte, a_prouver: [] }, ouverture: { 129000: 150000, 110000: -40000 } }); // inventé
  assert.deepEqual(jambes(r), [['129000', 0, 150000], ['110000', 40000, 0], ['119000', 110000, 0]]); // inventé
  // résultat lu ≠ ouverture ; 129 non nul ; libellé inconnu ; jur absent : à prouver, aucune OD
  const ap = (/** @type {any} */ x, /** @type {RegExp} */ re) => { assert.equal(x.od.length, 0); assert.equal(x.statut.statut, 'a-prouver'); assert.match(x.statut.raison, re); assert.deepEqual(x.statut.comptes.sort(), ['106800', '110000', '119000', '120000', '129000']); };
  ap(affectationN1({ an: 2024, cfg: AFF, jur: { pv_affectation: PVA, a_prouver: [] }, ouverture: { 120000: -140000 } }), /ouverture/); // inventé
  ap(affectationN1({ an: 2024, cfg: AFF, jur: { pv_affectation: PVA, a_prouver: [] }, ouverture: { 120000: -150000, 129000: 100 } }), /ouverture/); // inventé
  ap(affectationN1({ an: 2024, cfg: AFF, jur: { pv_affectation: { ...PVA, affectations: [{ libelle: 'reserve speciale', montant: 150000 }] }, a_prouver: [] }, ouverture: { 120000: -150000 } }), /libellé/); // inventé
  ap(affectationN1({ an: 2024, cfg: AFF, jur: null, ouverture: {} }), /PV non lu/);
  ap(affectationN1({ an: 2024, cfg: AFF, jur: { pv_affectation: { ...PVA, affectations: [{ libelle: 'report a nouveau', montant: 75000 }, { libelle: 'report a nouveau', montant: 75000 }] }, a_prouver: [] }, ouverture: { 120000: -150000, 119000: 100000 } }), /double/); // inventé
  ap(affectationN1({ an: 2024, cfg: AFF, jur: { pv_affectation: { ...PVA, resultat: 0, affectations: [] }, a_prouver: [] }, ouverture: {} }), /nul/);
  ap(affectationN1({ an: 2024, cfg: AFF, jur: { pv_affectation: null, a_prouver: ['PV : signature non vue'] }, ouverture: {} }), /signature non vue/);
  // PV d'un autre exercice que N-1
  ap(affectationN1({ an: 2025, cfg: AFF, jur: { pv_affectation: PVA, a_prouver: [] }, ouverture: { 120000: -150000, 119000: 120000 } }), /exercice/); // inventé
});

test('AFF-7 : journal d\'entité : OD passée et à-nouveaux de deux lignes sommés ; inactive sans od.affectation', () => {
  const fec = [
    { compte_fec: '119000', date: '2023-12-31', libelle_imprime: null, journal_fec: null, champs: { debit: 120000, credit: 0 } }, // inventé
    { compte_fec: '106800', date: '2023-12-31', libelle_imprime: null, journal_fec: null, champs: { debit: 0, credit: 100000 } }, // inventé
    { compte_fec: '512000', date: '2023-12-31', libelle_imprime: null, journal_fec: null, champs: { debit: 130000, credit: 0 } }, // inventé
    { compte_fec: '706000', date: '2023-12-31', libelle_imprime: null, journal_fec: null, champs: { debit: 0, credit: 100000 } }, // inventé
    { compte_fec: '706000', date: '2023-12-31', libelle_imprime: null, journal_fec: null, champs: { debit: 0, credit: 50000 } } // inventé
  ];
  const base = { an: 2024, classement: null, fec, releves: null, suivants: [], fiches: [], gl: null, jur: { pv_affectation: PVA, a_prouver: [] } };
  const avec = journalEntite({ ...base, cfg: { comptes: {}, attente: '471000', ouverture: { code: 'AN', lib: 'A-nouveaux' }, od: { affectation: AFF } } });
  const s = avec.statuts.find((/** @type {any} */ x) => /affectation/.test(x.quoi));
  assert.equal(s.statut, 'prouve');
  const b = avec.journal.balance;
  assert.ok(!b['120000'] || b['120000'].debit === b['120000'].credit); assert.ok(!b['119000'] || b['119000'].debit === b['119000'].credit);
  const sans = journalEntite({ ...base, cfg: { comptes: {}, attente: '471000', ouverture: { code: 'AN', lib: 'A-nouveaux' }, od: {} } });
  assert.ok(!sans.statuts.some((/** @type {any} */ x) => /affectation/.test(x.quoi)));
});
