// Lot foncier-prouve-1 (étape 26, 24/12/2026) : case 244, taxe foncière prouvée par son avis et son prélèvement.
// Cas : docs/lancements/LOT-foncier-prouve-1.json (essais repris du lot A26j-7, mis de côté, et ses défauts connus). Communes, rues, dates et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { casesDuJournal } from '../compta/preuves/cases-lmnp.js';
import { avisRanges, refusAvis } from '../compta/preuves/impots-payes.js';
import { VERSION_IMMEUBLES } from '../compta/preuves/immeubles-cedes.js';
import { VERSION_IMPOTS } from '../compta/preuves/impots-taxes.js';

const req = createRequire(import.meta.url), CFG0 = req('../config/journal-entites.json').lmnp;
const AN = 2031, M = 71200, RAISON = /^dette ou créance des à-nouveaux pas encore soldée ; compte choisi sur la pièce ; plusieurs lots possibles sur l'avis/;
const CFG = { ...CFG0, comptes: { A: '512910' }, journaux: { A: { code: 'BA', lib: 'Banque A' } }, intermediaires: {}, taxes_foncieres: { par_exercice: { [AN]: { b1: { source: `acte et bail de ${AN}, inventés`, lu_le: '2032-01-01' }, b2: { source: `acte et bail de ${AN}, inventés`, lu_le: '2032-01-01' } } } } };
const CFGC = { prets: [], quotesParts: {}, regles: [{ id: 'tf', sens: 'debit', categorie: { type: 'piece' } }] };
const BIENS = [{ id: 'b1', nom: 'Zorgville (studio)', nomCourt: 'Zorgville', type: 'bien' }, { id: 'b2', nom: 'Bien Deux', nomCourt: 'Bien Deux', type: 'bien' }];
const OUV = [{ compte: '213000', debit: 5000, credit: 0 }, { compte: '401000', auxLib: 'Cabinet X', debit: 0, credit: 5000 }];
const LI = { compte: 'A', releve: 'r1', rang: 1, date: `${AN}-10-27`, montant: -M, libelle: 'PRLV FINANCES' }, ID = 'A|r1|1#0', SHA = 'a'.repeat(64);
/** texte d'un avis : première page puis détail (la grille n'imprime que des nombres) */
const avis = (o = {}) => ['   CENTRE DES FINANCES PUBLIQUES', '   Somme à prélever', `   ${o.ville ?? 'ZORGVILLE'}       ${o.somme ?? '712,00 €'}`, `   Date limite de paiement : 15/10/${o.an ?? AN}`, `   07/08/${o.an ?? AN}`, // inventé
  `   La somme sera prélevée le 27/10/${o.an ?? AN}.`, `${o.entete ?? '\fMX2 PROPRIETAIRE'}      DUPIN`, '', '      11,11      0,222   33,33', ...(o.adresses ?? ['      15 RUE DES LILAS']), '      1111      1111', '      333      1     100    640', '      +1,11      0',
  'Pour assurer la compensation, votre commune fera l\'objet d\'une retenue     28', 'produit de taxe foncière de 22 €. Pour plus, consultez la notice.', ...(o.plus ?? []), ...(o.bas ?? ['                                712', 'Références administratives : 760 01'])].join('\n');
const TX = (texte = avis(), o = {}) => ({ texte, complet: true, tronque: false, origine: 'texte', ...o });
const P = (o = {}) => ({ cle: 'f1#1', empreinte_fichier: SHA, domaine: 'lmnp', type: 'avis-impot', theme: 'impots', bien: 'b1', bien_du_dossier: 'b1', vendeur: 'FINANCES PUBLIQUES', remarque: 'Taxes foncières, somme à prélever', date: `${AN}-08-07`, montant: M, devise: 'EUR', montant_verifie: true, montant_ocr: false, periode_du: null, periode_au: null, ...o });
const X = (o = {}) => ({ piece: 'f1#1', nature: 'fonciere', bien: 'b1', date: `${AN}-08-07`, avis: M, debits: [ID], montant: M, preuve: 'texte', ...o });
const IMM = (o = {}) => ({ version: VERSION_IMMEUBLES, an: AN, immeubles: [{ bien: 'b1', statut: 'non-cede', raisons: [], preuves: { avis: [SHA] }, ...o }] });
const IMP = (o = {}) => ({ version: VERSION_IMPOTS, an: AN, case: '244', prouvees: [X()], a_prouver: [], doublons: [], ...o });
function faire(o = {}) {
  const l = { ...LI, ...o.ligne }, u = { id: ID, compte: 'A', date: l.date, date_achat: null, montant: l.montant, regle: 'tf', type: 'piece', pcg: null, bien: null, statut: 'piece-reliee', raison: null, journal_ok: true, pieces: ['f1#1'], ...o.unite };
  const e = { an: AN, banque: [l, ...(o.plus || []).map((x) => x.l)], classement: [u, ...(o.plus || []).map((x) => x.u)], cfgClassement: CFGC, cfg: CFG, ouvertures: OUV, biensQuotePart: ['b2', 'Bien Deux'], biensConnus: BIENS, pieces: o.pieces || [P(o.piece)],
    verdicts: { ok: true, sha: 'x', parLigne: new Map([[ID, [{ ligne: ID, verdict: 'reliee', montant_ocr: false, pieces: ['f1#1'], biens: ['b1'] }]]]) }, od: [], taxes: 'taxes' in o ? o.taxes : { impots: 'impots' in o ? o.impots : IMP(), immeubles: 'immeubles' in o ? o.immeubles : IMM(), avis: avisRanges([...(o.pieces || [P(o.piece)]), ...(o.autres || [])]), textes: 'textes' in o ? o.textes : { [SHA]: TX(avis(o.avis)) } }, ...o.e };
  const j = journalLmnp(e); assert.equal(j.erreur, undefined); return { j, e, x: j.ecritures.find((y) => y.source === 'A|r1|1').lignes.find((y) => !/^512/.test(y.compte)) };
}
const oui = (o) => { const { x } = faire(o); assert.deepEqual([x.compte, x.debit, x.statut, x.raison ?? null], ['635120', M, 'reliee', null]); };
const non = (o, re) => { const { x } = faire(o); assert.deepEqual([x.compte, x.debit, x.statut], ['635120', M, 'a-prouver']); assert.match(x.raison, RAISON); if (re) assert.match(x.raison, re); else assert.doesNotMatch(x.raison, /; taxe foncière :/); };

test('avis d\'une seule adresse, payé en un prélèvement : taxe foncière reliée ; totaux et écritures inchangés, case 244 prouvée', () => {
  oui(); const a = faire().j, b = faire({ impots: null }).j, soldes = (j) => Object.entries(j.balance).map(([k, y]) => [k, y.solde]);
  assert.deepEqual(soldes(a), soldes(b)); assert.equal(a.ecritures.length, b.ecritures.length);
  const c = (j) => casesDuJournal({ journal: j, regles: req('../config/liasse_is.json').resultat, cases: ['244'], attente: CFG.attente }).cases['244']; assert.deepEqual([c(a).total, c(a).prouve, c(b).total, c(b).prouve], [M, M, M, 0]);
});

test('plusieurs lots : part au jugement, deux adresses, même adresse deux fois, sans numéro, collées, en minuscules ou plus loin = à prouver', () => {
  non({ impots: IMP({ prouvees: [X({ part: { num: 1, den: 3 }, montant: 23733 })] }) }, /plusieurs lots/);
  for (const adresses of [['  22P AV DES LILAS', '  240', '  26 AV DES LILAS'], ['  15 RUE DES LILAS', '  15 RUE DES LILAS'], ['  15 RUE DES LILAS', '  LE BOURG'], ['  15 RUE DES LILAS       3 RUE HAUTE'], ['  15 RUE DES LILAS', '  3 rue haute'], ['  15 rue des Lilas', '  3 rue Haute'], []]) non({ avis: { adresses } }, /une seule adresse/);
  non({ avis: { plus: ['  3 RUE HAUTE'] } }, /une seule adresse/); non({ avis: { plus: ['\fMX3 PROPRIETAIRE     DUPIN', '  3 RUE HAUTE'] } }, /détail/); non({ avis: { entete: '' } }, /détail/);
});

test('relecture : adresses collées, en minuscules, sans numéro, sur la ligne du propriétaire ou phrase attendue absente = à prouver', () => {
  for (const x of ['15 RUE DES LILAS 3 RUE HAUTE', '15 RUE DES LILAS  3 RUE HAUTE', '15 RUE DES LILAS  LE BOURG', '15 RUE DES LILAS\t3 RUE HAUTE', '15 RUE DES LILAS / 3 RUE HAUTE', '15 ET 17 RUE DES LILAS', '12-14 RUE HAUTE', 'LE BOURG']) non({ avis: { adresses: [`   ${x}`] } }, /une seule adresse/);
  for (const x of ['Le Bourg', '3, rue Haute', '12-14 rue Haute', 'n° 3 rue Haute', 'Rue Haute 3', '5 R LU']) { non({ avis: { adresses: ['  15 RUE DES LILAS', `  ${x}`] } }, /une seule adresse/); if (/\d /.test(x)) non({ avis: { plus: [`  ${x}`] } }, /une seule adresse/); }
  non({ avis: { entete: '\fMX2 PROPRIETAIRE  3 RUE HAUTE' } }, /une seule adresse/); non({ textes: { [SHA]: TX(avis().replace('Pour assurer', 'Afin d\'assurer')) } }, /une seule adresse/);
  for (const x of ['15 RUE DE L\'ÉGLISE', '22P AV SAINT-JEAN', '4 BIS RUE HAUTE']) oui({ avis: { adresses: [`   ${x}`] } });
});

test('relecture : deux avis du même bien ou du même papier, sans numéro lu = à prouver, chacun', () => {
  const l2 = { ...LI, rang: 2 }, ID2 = 'A|r1|2#0', u2 = { id: ID2, compte: 'A', date: l2.date, date_achat: null, montant: -M, regle: 'tf', type: 'piece', pcg: null, bien: null, statut: 'piece-reliee', raison: null, journal_ok: true, pieces: ['f2#1'] };
  const V = { ok: true, sha: 'x', parLigne: new Map([[ID, [{ ligne: ID, verdict: 'reliee', montant_ocr: false, pieces: ['f1#1'], biens: ['b1'] }]], [ID2, [{ ligne: ID2, verdict: 'reliee', montant_ocr: false, pieces: ['f2#1'], biens: ['b1'] }]]]) };
  const { j } = faire({ plus: [{ l: l2, u: u2 }], pieces: [P(), P({ cle: 'f2#1' })], impots: IMP({ prouvees: [X(), X({ piece: 'f2#1', debits: [ID2], numero: null })] }), e: { verdicts: V } });
  for (const src of ['A|r1|1', 'A|r1|2']) assert.match(j.ecritures.find((y) => y.source === src).lignes.find((y) => y.compte === '635120').raison, /double possible/);
  non({ impots: IMP({ a_prouver: [{ piece: 'f9#1', nature: 'fonciere', bien: 'b1', debits: [], raison: 'avis-sans-debit' }] }) }, /double possible/);
  non({ pieces: [P(), P({ cle: 'f2#1', bien: 'b2', bien_du_dossier: 'b2' })], impots: IMP({ prouvees: [X(), X({ piece: 'f2#1', bien: 'b2', debits: ['A|r1|9#0'] })] }) }, /double possible/);
  oui({ impots: IMP({ prouvees: [X(), X({ piece: 'f9#1', bien: 'b2', debits: ['A|r1|9#0'] })] }) });
});

test('relecture : mots coupés autrement, dates écrites autrement, somme négative ou remboursée, débit avant l\'avis, relevés incomplets = à prouver', () => {
  for (const x of ['une majo\u2010\nration', 'une majo\u00adration', 'une majo-\fration', 'taxe majorée', 'montant dégrevé', 'des années précédentes']) non({ avis: { plus: [x] } }, /majoration/);
  for (const x of ['le 15 octobre 2030', 'le 15.10.2030', 'le 15-10-2030', 'le 1/1/2030', 'année 2030']) non({ avis: { plus: [`la somme sera due ${x}`] } }, /date imprimée/);
  non({ avis: { somme: '-712,00 €' } }, /somme à prélever/); non({ avis: { somme: 'Remboursement 712,00 €' } }, /somme à prélever/); // inventé
  non({ ligne: { date: `${AN}-02-15` }, unite: { date: `${AN}-02-15` } }, /antérieur/); non({ textes: { [SHA]: { texte: avis(), complet: true, origine: 'texte' } } }, /texte de l'avis/);
  non({ impots: IMP({ a_prouver: [{ piece: null, debits: [], raison: 'releves-incomplets' }] }) }, /inexpliqué/);
});

test('bien à usage mixte, autre bien, commune absente de l\'avis : à prouver', () => {
  const mixte = faire({ piece: { bien: 'b2', bien_du_dossier: 'b2' }, impots: IMP({ prouvees: [X({ bien: 'b2' })] }) }).x; assert.equal(mixte.statut, 'a-prouver'); assert.match(mixte.raison, /part privée/);
  non({ impots: IMP({ prouvees: [], a_prouver: [{ piece: 'f1#1', debits: [ID], nature: 'fonciere', raison: 'part-non-prouvee' }] }) }); non({ impots: IMP({ prouvees: [X({ bien: 'b2' })] }) }, /bien/); non({ avis: { ville: 'AILLEURS' } }, /commune/);
});

test('cotisation foncière, avis lu par OCR, taxe d\'habitation : jamais reliés ici', () => {
  non({ impots: IMP({ prouvees: [X({ nature: 'cfe', bien: null })] }) }); non({ impots: IMP({ prouvees: [X({ preuve: 'ocr' })] }) }, /texte/);
});

test('texte absent, incomplet, tronqué, lu par OCR ou sans bas de page : à prouver, cause dite', () => {
  for (const textes of [null, {}, { [SHA]: null }, { [SHA]: TX(avis(), { complet: false }) }, { [SHA]: TX(avis(), { tronque: true }) }, { [SHA]: TX(avis(), { origine: 'ocr' }) }, { [SHA]: { texte: 3 } }]) non({ textes }, /texte de l'avis/);
  non({ avis: { bas: [] } }, /total/); non({ avis: { bas: ['      712'] } }, /total/); non({ avis: { bas: ['      713', 'Références administratives : 760'] } }, /total/); non({ avis: { somme: '700,00 €' } }, /total/); non({ avis: { somme: '' } }, /total/); // inventé
});

test('majoration, pénalité, dégrèvement, rappel, autre année imprimée : à prouver', () => {
  for (const m of ['Majoration de 10 %', 'MAJORATIONS', 'pénalités', 'PENALITE', 'dégrèvement', 'majo-\nration', 'intérêts de retard', 'frais de poursuite', 'rôle particulier', 'rôle supplémentaire', 'Rappel', 'années antérieures']) non({ avis: { plus: [`dont ${m}`] } }, /majoration/);
  non({ avis: { an: AN - 1 } }, /date/); non({ textes: { [SHA]: TX(avis().replace(/\d\d\/\d\d\/\d{4}/g, '')) } }, /date/);
});

test('liasse absente, en erreur, d\'une autre année ou version : rien de relié, raisons d\'avant mot pour mot', () => {
  const avant = faire({ impots: null }).x.raison; for (const impots of [undefined, { erreur: 'x' }, {}, 3, IMP({ an: AN - 1 }), IMP({ version: 'autre' }), IMP({ prouvees: null }), IMP({ a_prouver: null }), IMP({ prouvees: [null, 3] })]) assert.equal(faire({ impots }).x.raison, avant);
});

test('plusieurs débits, débit ou avis cité deux fois : à prouver', () => {
  non({ impots: IMP({ prouvees: [X({ debits: [ID, 'A|r1|2#0'] })] }) }, /plusieurs débits/); non({ impots: IMP({ prouvees: [X(), X({ piece: 'f2#1' })] }) }, /deux avis/);
});

test('crédit d\'impôt, avis de dégrèvement ou second débit de taxe foncière inexpliqué : aucune taxe reliée', () => {
  for (const raison of ['credit-impot', 'degrevement', 'debit-sans-avis', 'numero-en-conflit']) non({ impots: IMP({ a_prouver: [{ piece: null, nature: null, debits: ['A|r1|9#0'], raison }] }) }, /inexpliqué/);
  oui({ impots: IMP({ a_prouver: [{ piece: null, nature: 'habitation', debits: ['A|r1|9#0'], raison: 'occupant-a-etablir' }, { piece: 'f3#1', nature: 'fonciere', bien: 'b2', debits: ['A|r1|8#0'], raison: 'part-non-prouvee' }] }) });
});

test('à-nouveaux : non fournis, compte de l\'État ouvert ou même montant = à prouver', () => {
  assert.equal(faire({ e: { ouvertures: null } }).x.statut, 'a-prouver'); for (const o of [{ compte: '447000', debit: 0, credit: 9 }, { compte: '444000', debit: 9, credit: 0 }]) non({ e: { ouvertures: [...OUV, o] } }, /État/);
  non({ e: { ouvertures: [...OUV, { compte: '401000', auxLib: 'Y', debit: 0, credit: M }] } }, /même montant/);
});

test('charge du même montant déjà dans une écriture reçue : à prouver', () => {
  const od = [{ source: 'dette', date: `${AN}-12-31`, journal: 'OD', piece: 'x', lib: 'x', lignes: [{ compte: '635120', debit: M, credit: 0 }, { compte: '447000', debit: 0, credit: M }] }]; non({ e: { od } }, /même montant/);
});

test('une autre réserve reste : devise, quote-part non fournie', () => {
  non({ piece: { devise: null } }); assert.match(faire({ piece: { devise: null } }).x.raison, /devise non lue/); const q = faire({ e: { biensQuotePart: null } }).x; assert.equal(q.statut, 'a-prouver'); assert.match(q.raison, /quote-part non fournis/);
});

test('pièce ou débit changé après la liasse : à prouver ; autre compte ou ligne partagée inchangés', () => {
  non({ impots: IMP({ prouvees: [X({ avis: M - 100, montant: M - 100 })] }) }, /montant/); non({ impots: IMP({ prouvees: [X({ date: `${AN}-08-08` })] }) }, /changé/); non({ piece: { empreinte_fichier: null } }, /changé/); non({ impots: IMP({ prouvees: [X({ piece: 'f9#1' })] }) }, /changé/); assert.equal(faire({ piece: { montant_verifie: false } }).x.statut, 'a-prouver');
  const autre = faire({ piece: { type: 'facture' } }).x; assert.equal(autre.compte, CFG.attente); assert.equal(autre.statut, 'a-prouver'); const credit = faire({ ligne: { montant: M } }).x; assert.equal(credit.statut, 'a-prouver');
});

test('même entrée dans un autre ordre : même journal', () => {
  const { j, e } = faire(); assert.deepEqual(journalLmnp({ ...e, ouvertures: [...e.ouvertures].reverse(), pieces: [...e.pieces].reverse() }).ecritures, j.ecritures);
});

test('défauts du lot mis de côté : tiret invisible et tirets de toute sorte, mots nouveaux, indivision', () => {
  for (const m of ['majo\u00ad\nration', 'majo\u2012\nration', 'majo\u2013\nration', 'majo\u2212\nration', 'majo\u00ac\nration', 'majo\u00ad \n  ration', 'imposition supplémentaire', 'impositions supplémentaires', 'exercices antérieurs', 'exercice précédent', 'amende', 'à majorer', 'montant majoré', 'en indivision', 'co-indivisaires', 'usufruitier', 'nu-propriétaire', 'nue-propriété', 'démembrement', 'rôle complémentaire', 'avis rectificatif', 'remise gracieuse', 'frais de relance', 'indemnité de retard']) non({ avis: { plus: [`dont ${m}`] } }, /majoration|adresse/);
});

test('dates : mois et année séparés par un saut de ligne, deux espaces ou une insécable ; tirets ; année sur deux chiffres', () => {
  for (const x of ['octobre\n2030', 'octobre  2030', 'octobre\u00a02030', 'octobre\u202f2030', '15\u201310\u20132030', '15\u00ad10\u00ad2030', '15/10/30', '15.10.30', '15 octobre 30', 'exercice 2030', 'année\n2030', 'Taxes foncières 2030', 'Avis d\'impôt 2030', 'au titre de 2030', 'cotisations de 2030 et 2031', 'cotisations de 2031 et 2030']) non({ avis: { plus: [`due le ${x}`] } }, /date imprimée/);
  oui({ avis: { plus: ['un versement de taxe foncière de 2030 €'] } }); // inventé
  oui({ avis: { plus: ['due le 15/10/31, au titre de l\'année 2031'] } });
});

test('adresse : lieu-dit, passage, tiret entre deux rues, seconde voie', () => {
  for (const x of ['15 RUE DES LILAS - RUE HAUTE', '15 RUE DES LILAS \u2013 LE BOURG', '15 RUE DES LILAS RUE HAUTE', '15 RUE DES LILAS-RUE HAUTE', 'LIEU-DIT LE BOURG']) non({ avis: { adresses: [`   ${x}`] } }, /une seule adresse/);
  for (const x of ['lots 3 et 4', 'lot n° 12']) non({ avis: { plus: [x] } }, /plusieurs lots/);
  for (const x of ['lieu-dit le Bourg', '3 passage du Puits', '3 hameau du Puits']) non({ avis: { plus: [`  ${x}`] } }, /une seule adresse/);
  for (const x of ['15 PASSAGE DU PUITS', '15 A RUE HAUTE', '30 BD DE LA PAIX']) oui({ avis: { adresses: [`   ${x}`] } });
});

test('phrases normales d\'un avis : taxes spéciales, code postal, codes à cinq chiffres = prouvé', () => {
  oui({ avis: { plus: ['Les taxes spéciales comprennent la TSE pour           4€', 'et la taxe additionnelle spéciale annuelle pour      4 €.', 'Le versement net de votre commune au fonds de solidarité', 's\'élève à dix-sept millions.'], ville: 'Zorgville'.toUpperCase() } });
  oui({ textes: { [SHA]: TX(`      99123\n     CS99999\n     99999 AILLEURS CEDEX\n     Tél : 01 99 00 00 00\n${avis()}`) } }); // inventé
});

test('deux avis : même bien sans nature, autre domaine, bien non reconnu au même montant, même fichier ou numéro = à prouver ; copie exacte = sans effet', () => {
  const Q = (o = {}) => ({ ...P(), cle: 'f2#1', empreinte_fichier: 'b'.repeat(64), numero: '99', montant: M - 100, ...o }), a_prouver = (o) => IMP({ a_prouver: [{ piece: 'f2#1', nature: null, bien: 'b1', debits: [], raison: 'sans-debit', ...o }] });
  non({ autres: [Q()], impots: a_prouver() }, /deux avis/); non({ autres: [Q({ domaine: 'perso' })] }, /deux avis/); non({ autres: [Q({ bien: null, montant: M })] }, /deux avis/);
  non({ autres: [Q({ bien: 'b2', empreinte_fichier: SHA })] }, /deux avis/); non({ piece: { numero: '12 3' }, autres: [Q({ bien: 'b2', numero: '123' })] }, /deux avis/);
  oui({ autres: [Q({ bien: 'b2' })] }); oui({ autres: [Q()], impots: a_prouver({ nature: 'cfe', debits: ['A|r1|9#0'], raison: 'montant-different' }) }); oui({ autres: [Q({ bien: null })] });
  const copie = Q({ numero: '123', montant: M }); oui({ piece: { numero: '123' }, autres: [copie], impots: IMP({ doublons: [{ piece: 'f2#1', de: 'f1#1' }] }) }); non({ piece: { numero: '123' }, autres: [copie] }, /deux avis/);
});

test('immeuble : redevable différent, vente, preuves non déclarées, jugement absent, d\'une autre version ou sur un autre avis = à prouver ; sans copropriété = prouvé', () => {
  for (const immeubles of [null, undefined, {}, { ...IMM(), version: 'autre' }, { ...IMM(), an: AN - 1 }, IMM({ bien: 'b2' }), IMM({ raisons: ['redevable-different'] }), IMM({ raisons: ['sans-copropriete', 'banque-ou-fec'] }), IMM({ raisons: ['preuves-non-declarees'] }), IMM({ raisons: null }), IMM({ preuves: null }), IMM({ preuves: { avis: ['c'.repeat(64)] } }), IMM({ preuves: { avis: [SHA, 'c'.repeat(64)] } })]) non({ immeubles }, /même redevable/);
  oui({ immeubles: IMM({ statut: 'a-prouver', raisons: ['sans-copropriete'] }) });
});

test('déclaration à la main du seul local loué toute l\'année : absente, incomplète ou d\'un autre exercice = à prouver', () => {
  const D = { source: `acte et bail de ${AN}, inventés`, lu_le: '2032-01-01' };
  for (const t of [undefined, null, {}, { par_exercice: {} }, { par_exercice: { [AN - 1]: { b1: D } } }, { par_exercice: { [AN]: { b2: D } } }, { par_exercice: { [AN]: { b1: { ...D, source: ' ' } } } }, { par_exercice: { [AN]: { b1: { ...D, lu_le: null } } } }, { par_exercice: { [AN]: { b1: true } } }, ...[{ source: 'x'.repeat(40) }, { source: `bail de ${AN - 1} et de ${AN}` }, { source: 3 }, { lu_le: `${AN}-99-99` }, { lu_le: `${AN}-01-15` }].map((y) => ({ par_exercice: { [AN]: { b1: { ...D, ...y } } } })), { par_exercice: { [AN]: { b1: D, 'Zorgville (studio)': D } } }]) non({ e: { cfg: { ...CFG, taxes_foncieres: t } } }, /seul local loué/);
});

test('dette ouverte au nom des impôts sur un compte de tiers, quel que soit le montant : à prouver ; autre fournisseur : prouvé', () => {
  for (const o of [{ compte: '408100', auxLib: 'Taxe foncière à payer' }, { compte: '467000', auxLib: 'DGFIP' }, { compte: '401000', aux: 'TRESOR', auxLib: null }]) non({ e: { ouvertures: [...OUV, { ...o, debit: 0, credit: 9 }] } }, /État/);
  oui({ e: { ouvertures: [...OUV, { compte: '408100', auxLib: null, debit: 0, credit: 9 }] } });
});

test('crédit du même montant dans les jours qui suivent : compte d\'attente, jamais prouvé', () => {
  const l = { ...LI, rang: 2, date: `${AN}-11-03`, montant: M, libelle: 'REJET PRLV' }, u = { id: 'A|r1|2#0', compte: 'A', date: l.date, date_achat: null, montant: M, regle: null, type: null, pcg: null, bien: null, statut: 'a-prouver', raison: 'crédit à expliquer', journal_ok: true, pieces: [] };
  const { x } = faire({ plus: [{ l, u }] }); assert.deepEqual([x.compte, x.statut], [CFG.attente, 'a-prouver']); assert.match(x.raison, /remboursement possible/);
});

test('texte très long ou fait de milliers de lignes vides : réponse en moins d\'une seconde', () => {
  let pire = 0; for (const s of ['\n'.repeat(200000), ' '.repeat(200000), '\n712 '.repeat(50000), '1 '.repeat(100000), 'RUE '.repeat(50000), 'A'.repeat(200000), `1 ${"A' -".repeat(50000)}1`, '12/'.repeat(60000), `${'123 '.repeat(50000)}x 712,00 €`]) { const t0 = Date.now(); refusAvis(TX(s), M, AN, 'Zorgville'); refusAvis(TX(avis({ plus: [s] })), M, AN, 'Zorgville'); refusAvis(TX(avis({ adresses: [s] })), M, AN, 'Zorgville'); pire = Math.max(pire, (Date.now() - t0) / 3); } // inventé
  assert.ok(pire < 1000, `${pire} ms par texte`);
});

test('données mal formées : jamais une erreur du journal', () => {
  const copie = { ...P(), cle: 'f2#1', empreinte_fichier: 'b'.repeat(64), numero: '123' };
  for (const doublons of [3, 'x', {}, true, null, [null, 3]]) non({ piece: { numero: '123' }, autres: [copie], impots: IMP({ doublons }) }, /deux avis/);
  const { x } = faire({ taxes: { impots: IMP(), immeubles: IMM(), avis: [null, 3], textes: { [SHA]: TX() } } }); assert.equal(x.statut, 'reliee');
  for (const taxes of [null, 3, [], {}, { impots: IMP() }]) assert.equal(faire({ taxes }).x.statut, 'a-prouver');
  non({ textes: { [SHA]: TX(`=== Lu par OCR ===\n${avis()}`) } }, /texte de l'avis/);
});
