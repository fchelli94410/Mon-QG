// Lot C2-AFF2 (plan refaire-zero/chelsy/plan-c2-aff2.md v2 relu « pro ») : 2e modèle de PV, « décisions de l'associé unique »
// (titres « … DÉCISION », sans formule d'adoption, montants en euros entiers, « En totalité au compte »), réglé par entité
// (pieces.<E>.jur.modele_pv). Textes inventés reprenant la mise en page pdftotext -layout d'un PV réel ; tout est inventé.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lirePvDecisions, lirePvAffectation, champsPv } from '../compta/faits/juridique.js';
import { faitsPiece, jeuPieces } from '../compta/faits/pieces-entite.js';
import { reglagesPiece } from '../api/_compta_faits_entite.js';
import { valeurFait } from '../api/_faits.js';
import { affectationN1 } from '../compta/faits/affectation.js';

/** PV inventé du modèle « décisions » ; o modifie une partie */
function pv(o = {}) {
  const v = { res: '2 000', ligne: '2 000', total: '2 000', ...o }; // inventé
  return `Docusign Envelope ID: 00000000-1111-2222-3333-444444444444
                                   EXEMPLE SARL
                    Société à responsabilité limitée à associé unique
                              au capital de 9 000 euros
                                 222 333 444 RCS VILLE
                             PROCÈS-VERBAL DES DÉCISIONS
                          DE L'ASSOCIÉ UNIQUE DU 15 JUIN 2024
            Madame Anne MARTIN, propriétaire de la totalité des 90 parts sociales de 100 euros,
            Associé Unique et seule gérante de ladite Société,
            II- A pris les décisions suivantes :
            - Approbation des comptes de l'exercice clos le 31 décembre 2023,
            - Affectation du résultat de l'exercice,
            PREMIÈRE DÉCISION
            L'Associé Unique approuve les comptes annuels
            de l'exercice clos le 31 décembre 2023.
${o.d2 ?? `            DEUXIÈME DÉCISION
            L'Associé Unique décide d'affecter le ${o.sens || 'bénéfice'} de l'exercice clos le 31 décembre 2023 s'élevant
            à ${v.res} euros de la manière suivante :
${o.lignes ?? `            En totalité au compte « autres réserves »                       ${v.ligne} euros`}
            ${o.totalLib || 'Bénéfice de l\'exercice'}                                               ${v.total} euros
${o.dans2 || ''}            Conformément à la loi, l'Associé Unique constate qu'aucun dividende n'a été distribué au titre
            des trois exercices précédents.`}
                                      Page 1 sur 2
Docusign Envelope ID: 00000000-1111-2222-3333-444444444444
            ${o.t4 || 'QUATRIÈME'} DÉCISION
            La société a versé des loyers à la gérante pour un montant de 1 200 euros.
            La gérante a prélevé une rémunération de 3 000,00 euros. // inventé
${o.dans4 || ''}            TROISIÈME DÉCISION
            L'Associé Unique donne tous pouvoirs au porteur de copies.
${o.autre || ''}
            ${o.fin ?? 'De tout ce que dessus, il a été établi le présent procès-verbal signé par l\'Associé Unique.'}
                             DÉCISIONS DE L'ASSOCIÉ UNIQUE
                                    DU 15 JUIN 2024
                                   DEUXIEME DÉCISION
            En totalité au compte « autres réserves »                       9 999 euros
                     Avances et acomptes                                 100 000
`; // inventé
}

test('AFF2-1 : modèle « décisions » conforme (désordre, extrait annexé et bilan après la fin, versé / prélevé dans une autre décision) : lu', () => {
  const r = lirePvDecisions(pv());
  assert.deepEqual(r.refus, []);
  assert.equal(r.modele, 'decisions'); assert.equal(r.siren, '222333444'); assert.equal(r.date_ag, '2024-06-15'); assert.equal(r.clos, 2023);
  assert.equal(r.sens, 'benefice'); assert.equal(r.resultat, 200000); assert.equal(r.arrondi, 'euro'); // inventé
  assert.deepEqual(r.affectations, [{ libelle: 'autres reserves', montant: 200000, integrale: true }]); // inventé
  const c = champsPv(r);
  assert.equal(c.modele, 'decisions'); assert.equal(c.arrondi, 'euro'); assert.equal(c.l1_integrale, 'oui');
  assert.doesNotThrow(() => valeurFait({ date: null, champs: c, texte_sha: 'a'.repeat(64) }));
  // le lecteur « résolutions » refuse ce modèle (et l'inverse)
  assert.ok(lirePvAffectation(pv()).refus.length > 0);
  assert.equal(lirePvAffectation(pv()).modele, 'resolutions');
});

test('AFF2-2 : refus du modèle « décisions »', () => {
  const refus = (/** @type {string} */ t, /** @type {RegExp} */ re) => assert.match(lirePvDecisions(t).refus.join(' | '), re);
  refus(pv({ fin: 'Fin.' }), /fin des décisions non trouvée/);
  refus(pv().replace('II- A pris les décisions suivantes :', 'Ordre du jour :'), /modèle décisions de l'associé unique non reconnu/);
  refus(pv({ autre: '            DÉCISION N° 7\n' }), /titre de décision non reconnu/);
  refus(pv({ t4: 'CINQUIÈME' }), /numéros/);
  refus(pv({ autre: '            SEPTIÈME DÉCISION\n            L\'Associé Unique décide d\'affecter le report.\n' }), /numéros|affectation/);
  refus(pv({ dans4: '            L\'Associé Unique décide de prélever 40 000 euros sur les autres réserves au profit de l\'associé.\n' }), /distribution ou prélèvement/); // inventé
  refus(pv({ dans4: '            L\'Associé Unique décide la distribution d\'un dividende.\n' }), /distribution ou prélèvement/);
  refus(pv({ dans2: '            Elle décide ensuite de répartir les autres réserves à l\'associé.\n' }), /distribution ou prélèvement/);
  refus(pv({ dans2: '            Une somme de 500 euros est versée.\n' }), /montant non lu|distribution/); // inventé
  refus(pv({ total: '2 000,00' }), /format/); // inventé
  refus(pv({ lignes: '            En totalité au compte « autres réserves »            1 000 euros\n            Au compte « réserve légale »            1 000 euros' }), /en totalité/); // inventé
  refus(pv({ dans4: '            Cette décision est rejetée.\n' }), /rejet/);
  refus(pv({ dans4: '            La décision est ajournée.\n' }), /rejet/);
});

test('AFF2-3 : jeu : modèle choisi par la config ; modèle inconnu = à prouver', () => {
  const sha = (/** @type {Buffer} */ b) => createHash('sha256').update(b).digest('hex'), P = Buffer.from('%PDF pv décisions inventé');
  const nom = '2024-06-15 - PV décisions associé unique approbation comptes 2023 - Ex.pdf';
  const lu = { ...faitsPiece('jur', { texte: pv(), nom, id: nom, empreinte: sha(P) }), nom };
  const cfg = (/** @type {any} */ m) => ({ siren_entite: '222333444', signes: [], signes_pv: [{ sha256: sha(P), date_vue: '2024-07-01', source: 'vue (inventé)' }], motifs: { pv: /^\d{4}-\d\d-\d\d - PV .*approbation comptes \d{4}\b.*\.pdf$/ }, ...(m !== undefined ? { modele_pv: m } : {}) });
  const j = (/** @type {any} */ m) => jeuPieces('jur', 'EX', 2024, [lu], new Date('2024-09-01T00:00:00Z'), [], cfg(m)).jeu[1];
  const ok = j('decisions');
  assert.ok(ok.pv_affectation); assert.equal(ok.pv_affectation.arrondi, 'euro'); assert.equal(ok.pv_affectation.affectations[0].integrale, true);
  assert.equal(j(undefined).pv_affectation, null); // modèle par défaut « résolutions » : ce PV est refusé
  const x = j('autre'); assert.equal(x.pv_affectation, null); assert.match(x.a_prouver.join(), /modèle de PV inconnu/);
  assert.match(j('').a_prouver.join(), /modèle de PV inconnu/); // relecture 2 : modèle vide, aucun repli
  const r = /** @type {any} */ (reglagesPiece('EX', 2024, 'jur', { pieces: { EX: { racine: 'R', jur: { dossier: 'J', siren_entite: '1', pv: '^x$', modele_pv: 'decisions' } } } }));
  assert.equal(r.jur.modele_pv, 'decisions');
});

const AFF = { benefice: '120000', perte: '129000', report: { crediteur: '110000', debiteur: '119000' }, comptes: [{ libelle: '^autres? reserves?$', compte: '106800' }, { libelle: '^reserve legale$', compte: '106100' }] };
const base = { date_ag: '2024-06-15', clos: 2023, sens: 'benefice', resultat: 200000, arrondi: 'euro', doc: 'doc:x', fait: 'fait:x' }; // inventé
const jambes = (/** @type {any} */ r) => r.od.flatMap((/** @type {any} */ x) => x.lignes.map((/** @type {any} */ y) => [y.compte, y.debit, y.credit]));

test('AFF2-4 : écriture : euros entiers + « en totalité » → centimes de l\'ouverture ; sinon à prouver', () => {
  const tot = { ...base, affectations: [{ libelle: 'autres reserves', montant: 200000, integrale: true }] }; // inventé
  let r = affectationN1({ an: 2024, cfg: AFF, jur: { pv_affectation: tot }, ouverture: { 120000: -199990 } }); // inventé
  assert.equal(r.statut.statut, 'prouve'); assert.deepEqual(jambes(r), [['120000', 199990, 0], ['106800', 0, 199990]]); // inventé
  // report à nouveau en totalité : règle 119 / 110 appliquée au montant d'ouverture
  r = affectationN1({ an: 2024, cfg: AFF, jur: { pv_affectation: { ...tot, affectations: [{ libelle: 'report a nouveau', montant: 200000, integrale: true }] } }, ouverture: { 120000: -199990, 119000: 50000 } }); // inventé
  assert.deepEqual(jambes(r), [['120000', 199990, 0], ['119000', 0, 50000], ['110000', 0, 149990]]); // inventé
  const ap = (/** @type {any} */ x, /** @type {RegExp} */ re) => { assert.equal(x.od.length, 0); assert.equal(x.statut.statut, 'a-prouver'); assert.match(x.statut.raison, re); };
  ap(affectationN1({ an: 2024, cfg: AFF, jur: { pv_affectation: tot }, ouverture: { 120000: -199940 } }), /ouverture/); // inventé
  ap(affectationN1({ an: 2024, cfg: AFF, jur: { pv_affectation: { ...base, affectations: [{ libelle: 'autres reserves', montant: 150000, integrale: false }, { libelle: 'reserve legale', montant: 50000, integrale: false }] } }, ouverture: { 120000: -199990 } }), /centimes/); // inventé
  ap(affectationN1({ an: 2024, cfg: AFF, jur: { pv_affectation: { ...base, affectations: [{ libelle: 'autres reserves', montant: 200000, integrale: false }] } }, ouverture: { 120000: -199990 } }), /centimes/); // inventé
  // perte arrondie, en totalité au report : débit du 110 créditeur puis 119
  r = affectationN1({ an: 2024, cfg: AFF, jur: { pv_affectation: { ...base, sens: 'perte', affectations: [{ libelle: 'report a nouveau', montant: 200000, integrale: true }] } }, ouverture: { 129000: 200040, 110000: -100000 } }); // inventé
  assert.deepEqual(jambes(r), [['129000', 0, 200040], ['110000', 100000, 0], ['119000', 100040, 0]]); // inventé
});

test('AFF2-5 : relecture 1 (GRAVE, MOYEN) : fin au milieu, préambule, non-adoption, sorties d\'argent, titre en minuscules : refusés', () => {
  const ref = (/** @type {string} */ t, /** @type {RegExp} */ re) => { const r = lirePvDecisions(t).refus.join(' ; '); assert.match(r, re, t.slice(0, 0) + r); };
  // « de tout ce que dessus » au milieu d'une décision ne coupe pas : la distribution qui suit est vue
  ref(pv({ autre: '            Compte tenu de tout ce que dessus, aucune autre affectation.\n            CINQUIÈME DÉCISION\n            L\'Associé Unique décide de distribuer un dividende de 4 000 euros.\n' }), /distribution|numéros/); // inventé
  // deux lignes de fin = refus
  ref(pv({ autre: '            De tout ce que dessus, il a été établi un premier acte.\n' }), /une seule fois/);
  // préambule : distribution avant la première décision
  ref(pv().replace('II- A pris les décisions suivantes :', 'Décision préalable : l\'Associé Unique décide de distribuer un dividende de 4 000 euros.\n            II- A pris les décisions suivantes :'), /préambule/); // inventé
  // non adoptée, reportée, sursis, annulée, retirée
  for (const x of ['Cette décision n\'a pas été adoptée.', 'Elle est reportée à une date ultérieure.', 'L\'Associé Unique sursoit à statuer.', 'Elle est annulée.', 'Décision non adoptée.', 'Elle est retirée.'])
    ref(pv({ dans2: `            ${x}\n` }), /rejet/);
  // sorties d'argent dans une autre décision
  for (const x of ['L\'Associé Unique décide de mettre en paiement une somme de 4 000 euros.', 'L\'Associé Unique décide de verser à l\'associé une somme de 4 000 euros.', 'Il décide de rembourser l\'associé sur ses apports.', 'Il décide de prélever la somme de 4 000 euros sur la prime d\'émission.']) // inventé
    ref(pv({ dans4: `            ${x}\n` }), /distribution ou prélèvement/);
  // titre en minuscules : jamais absorbé
  ref(pv({ autre: '            Cinquième décision\n            L\'Associé Unique décide autre chose.\n' }), /minuscules/);
  // « report à nouveau » n'est pas un rejet
  assert.deepEqual(lirePvDecisions(pv({ lignes: '            En totalité au compte « report à nouveau »                       2 000 euros' })).refus, []); // inventé
});

test('AFF2-6 : relecture 1 (FAIBLE) : modele_pv qui n\'est pas un texte = transmis tel quel, donc modèle inconnu (aucun repli)', () => {
  const r = /** @type {any} */ (reglagesPiece('EX', 2024, 'jur', { pieces: { EX: { racine: 'R', jur: { dossier: 'J', siren_entite: '1', pv: '^x$', modele_pv: 2 } } } }));
  assert.equal(r.jur.modele_pv, '2');
  const s = /** @type {any} */ (reglagesPiece('EX', 2024, 'jur', { pieces: { EX: { racine: 'R', jur: { dossier: 'J', siren_entite: '1', pv: '^x$', modele_pv: ['decisions'] } } } }));
  assert.equal(s.jur.modele_pv, '["decisions"]');
});

test('AFF2-7 : relecture 2 (MOYEN, FAIBLE) : variantes de sortie d\'argent et de non-adoption, titre en minuscules suivi de « : » : refusés', () => {
  const ref = (/** @type {string} */ t, /** @type {RegExp} */ re) => assert.match(lirePvDecisions(t).refus.join(' ; '), re);
  for (const x of ['Il décide de prélever la somme totale de 4 000 euros sur la prime d\'émission.', 'Il décide le versement d\'une somme de 4 000 euros à son profit.', 'Une somme de 4 000 euros lui sera versée.', 'Il décide, après en avoir délibéré et sur proposition de la gérance et après lecture du rapport, de verser 4 000 euros.', 'Il décide de restituer les apports.', 'Il décide d\'amortir le capital.', 'Il décide de réduire le capital de 4 000 euros.']) // inventé
    ref(pv({ dans4: `            ${x}\n` }), /distribution ou prélèvement/);
  for (const x of ['Cette décision n\'est pas approuvée.', 'Cette décision n\'est pas prise.', 'Elle est différée.', 'Elle est renvoyée à une date ultérieure.', 'Elle est devenue caduque.', 'La décision est abandonnée.', 'Elle est suspendue.', 'Sous condition suspensive.', 'Le report de cette décision est acté.'])
    ref(pv({ dans2: `            ${x}\n` }), /rejet/);
  ref(pv({ autre: '            Cinquième décision : pouvoirs.\n' }), /minuscules/);
  // relecture 3 : régressions évitées (« sur les disponibilités », « sur ladite prime », « décident de verser »)
  for (const x of ['Il décide de prélever 4 000 euros sur les disponibilités.', 'Il décide de prélever 4 000 euros sur ladite prime.', 'Les associés décident de verser 4 000 euros.']) // inventé
    ref(pv({ dans4: `            ${x}\n` }), /distribution ou prélèvement/);
  assert.deepEqual(lirePvDecisions(pv({ dans4: '            La société n\'a pas pris de participation.\n' })).refus, []);
});
