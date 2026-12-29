// Lot chelsy-don-fait (27/12/2026, fiche docs/lancements/LOT-chelsy-don-fait.json v3, avis avant code « pro » ; règle d'année du don
// jugée « pro » par un expert-comptable) : la ligne du don (charge / dette au compte de tiers, auxiliaire du don) et l'entrée « don » du
// journal d'entité passent « prouve » seulement si le fait « recu-don » lu par deux agents et la banque le prouvent ; sinon « à prouver »
// avec la raison exacte. Forme EN BASE du fait (valeurs.montant, fichier sans dossier). Montants, dates, identifiants, libellés, organisme
// inventés ; le nom du donateur est lu dans la config au moment du test (jamais écrit ici) ; aucune donnée réelle dans le dépôt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { journalDe } from '../compta/faits/journal.js';
import { RAISONS_DON, LIMITES_DON, refConfig, donParFait } from '../compta/faits/don-fait.js';
import { correctionsFiscales } from '../compta/faits/corrections-fiscales.js';
import { borneIs } from '../compta/faits/is-bornes.js';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';
import { rangerJournalEntite } from '../api/_compta_journal_entite.js';
import { VERSION_LECTEUR } from '../compta/preuves/releves.js';

const lire = (/** @type {string} */ f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const CFG0 = { ...journalDe('CHELSY'), arretes: false };
const D = CFG0.od.don;
const REGLE = D.regle_annee;
const NOM = lire('config/chelsy.json').identite.nom; // dénomination de l'entité : lue, jamais écrite ici
const AN = 2025;
const E = 'e'.repeat(64); // inventé : empreinte du reçu
const CLE = `enregistre:chelsy:${AN}:recu-don:${E}`;
const RESTE = 'année du don non tranchée (essai)'; // inventé
const sha = (/** @type {string} */ t) => createHash('sha256').update(t, 'utf8').digest('hex');
const CFG = (/** @type {any} */ d = {}) => ({ ...CFG0, od: { ...CFG0.od, don: { ...D, reste_clos: { [sha(RESTE)]: REGLE }, ...d } } });
const M = 40000; // inventé
const VAL = (/** @type {any} */ o = {}) => ({ organisme: 'Association Essai', donateur: NOM, montant: M, date_versement: '2025-12-20', mode: 'cheque', articles: ['200', '238 bis'], signe: true, ...o }); // inventé
const cites = (/** @type {any} */ v) => Object.keys(v).flatMap((k) => [{ champ: k, page: 1, phrase: `phrase ${k}` }, { champ: k, page: 1, phrase: `phrase ${k}` }]);
const FAIT = (/** @type {any} */ o = {}, /** @type {any} */ vals = {}) => {
  const valeurs = VAL(vals);
  return { sorte: 'recu-don', entite: 'CHELSY', exercice: AN, page: 1, fichier: { id: 'f-recu', nom: 'recu.pdf', empreinte: E }, valeurs, citations: cites(valeurs), // inventé
    lu_par: [{ agent: 'agent-a', date: '2026-01-05T10:00:00Z' }, { agent: 'agent-b', date: '2026-01-05T11:00:00Z' }], accord: true, texte_verifie: false, reste_a_prouver: RESTE, limite: 'indépendance des lecteurs non prouvable', ...o }; // inventé
};
const FICHE = (/** @type {any} */ o = {}) => ({ id: 'f-recu', type_doc: D.type_doc, fournisseur: null, periode: '2025', date_piece: '2025-12-20', montant_centimes: M, source: 'contenu', modifie: '2026-01-02T08:00:00+00:00', ...o }); // inventé
const PIECES = { [E]: { 'f-recu': '2026-01-02T08:00:00Z' } }; // inventé : même instant que la fiche, écrit autrement
const COUV = [{ compte: 'chelsy-ca-courant', du: '2025-11-30', au: '2025-12-31' }, { compte: 'chelsy-ca-courant', du: '2025-12-31', au: '2026-01-31' }, { compte: 'chelsy-ca-courant', du: '2026-01-31', au: '2026-02-28' }, { compte: 'chelsy-ca-courant', du: '2026-02-28', au: '2026-03-31' }]; // inventé
const S = (/** @type {string} */ id, /** @type {string} */ date, /** @type {number} */ montant, libelle = '12.01 Chèque 0000001', compte = 'chelsy-ca-courant') => ({ id, compte, date, montant, libelle }); // inventé
const DEBIT = S('s1', '2026-01-12', -M); // inventé
const DONS = (/** @type {any} */ o = {}) => ({ faits: [{ cle: CLE, valeur: FAIT() }], plafond: false, pieces: PIECES, releves: COUV, ...o });
const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face'];
const lc = (/** @type {string} */ id, /** @type {string} */ date, /** @type {number} */ montant, /** @type {string} */ libelle, regle = 'chelsy-fournisseurs', statut = 'a-prouver') => [id, 'chelsy-ca-courant', date, montant, libelle, regle, null, null, statut, statut === 'annulee' ? 'annulée' : 'r', null]; // inventé
const CL = (/** @type {any[][]} */ l) => ({ colonnes: COL, lignes: l, compteurs: { lignes: l.length } });
const run = (/** @type {any} */ o = {}) => journalEntite({ an: AN, cfg: CFG(), entite: 'CHELSY', classement: CL([]), fec: [], releves: null, suivants: [DEBIT], fiches: [FICHE()], dat: null, gl: null, dons: DONS(), maintenant: new Date('2026-06-01T00:00:00Z'), ...o });
const st = (/** @type {any} */ r) => { const s = r.statuts.filter((/** @type {any} */ x) => x.quoi === 'don'); assert.equal(s.length, 1, 'une seule entrée « don »'); return s[0]; };
const odDon = (/** @type {any} */ r) => r.journal.ecritures.filter((/** @type {any} */ x) => String(x.source).startsWith('don-'));
/** à prouver avec la raison exacte ; OD passée, montants inchangés (sauf sans OD) */
const pas = (/** @type {any} */ r, /** @type {string} */ raison, /** @type {string} */ cas, od = true) => {
  const s = st(r);
  assert.equal(s.statut, 'a-prouver'); assert.equal(s.raison, raison); assert.equal(s.cas, cas);
  assert.equal(s.piece_manque.cas, cas); assert.ok(s.piece_manque.papier.length > 10);
  const o = odDon(r);
  if (!od) { assert.equal(o.length, 0); return s; }
  assert.equal(o.length, 1);
  assert.deepEqual(o[0].lignes.map((/** @type {any} */ y) => [y.compte, y.aux, y.debit, y.credit, y.statut, y.raison]), [[D.charge, null, M, 0, 'a-prouver', raison], [D.dette, D.aux, 0, M, 'a-prouver', raison]]);
  return s;
};

test('réglage réel : libellé ancré = motif des chèques de chelsy-fournisseurs, donateurs par référence, reste_clos vers la règle d\'année « pro », max_faits', () => {
  const r = lire('config/classement-entites.json').entites.CHELSY.regles.find((/** @type {any} */ x) => x.id === 'chelsy-fournisseurs');
  assert.ok(r.libelle.split('|').includes(D.libelle), 'même motif ancré que la règle de classement');
  assert.ok(D.libelle.startsWith('^'));
  assert.ok(Array.isArray(D.donateurs) && D.donateurs.length >= 1 && D.donateurs.every((/** @type {any} */ x) => Object.keys(x).join() === 'ref' && refConfig(x.ref)), 'références de config seulement');
  const clos = Object.entries(D.reste_clos);
  assert.ok(clos.length >= 1 && clos.every(([h, id]) => /^[0-9a-f]{64}$/.test(h) && id === REGLE));
  const c = lire('config/decisions-compta.json').choix.find((/** @type {any} */ x) => x.id === REGLE);
  assert.equal(c.verdict, 'pro'); assert.equal(c.premiere_annee, String(AN), 'les tests tournent sur la première année de la règle');
  assert.ok(Number.isInteger(D.max_faits) && D.max_faits > 1);
});

test('cas réel 1 : fait lu par deux agents, un débit de chèque ancré en N+1 : OD prouvée sans lettrage, statut don prouve avec tous ses champs, FDON créditeur, 623800 prouvé', () => {
  const r = run(), s = st(r), o = odDon(r);
  assert.equal(o.length, 1);
  assert.equal(o[0].date, '2025-12-20'); assert.equal(o[0].source, 'don-f-recu');
  const preuve = `${CLE} ligne-banque:s1`;
  assert.deepEqual(o[0].lignes.map((/** @type {any} */ y) => [y.compte, y.aux, y.debit, y.credit, y.statut, y.preuve, y.lettrage]), [[D.charge, null, M, 0, 'prouve', preuve, null], [D.dette, D.aux, 0, M, 'prouve', preuve, null]]);
  assert.equal(s.statut, 'prouve'); assert.equal(s.raison, RAISONS_DON.prouve(REGLE)); assert.equal(s.cas, 'prouve');
  assert.equal(s.raison, `reçu lu par deux agents (image), montant recoupé au centime par un seul débit de chèque de la banque ; année = date du versement imprimée sur le reçu (règle ${REGLE})`);
  assert.deepEqual(s.comptes, [D.charge, D.dette]);
  assert.equal(s.montant, M); assert.equal(s.date, '2025-12-20'); assert.equal(s.fait, CLE);
  assert.deepEqual(s.ecriture, { num: o[0].num, source: 'don-f-recu' }); assert.match(String(o[0].num), /^OD-\d+$/);
  assert.deepEqual(s.banque, { id: 's1', compte: 'chelsy-ca-courant', date: '2026-01-12', montant: -M });
  assert.equal(s.banque_candidats, 1);
  assert.deepEqual(s.regle, { id: REGLE, verdict: 'pro' });
  assert.equal(s.reste_a_prouver, `${RESTE} (clos par ${REGLE})`);
  assert.match(s.limite, /^indépendance des lecteurs non prouvable ; date de remise du chèque = date imprimée par l'organisme ; chèque sans bénéficiaire imprimé ; rejet après le 31\/03 de N\+1 non vu ; chèques cherchés seulement sur les comptes de config od\.don\.comptes_cheques ; donateur lu dans config\/chelsy\.json \(identite\.nom\) ; absent : à prouver \(R-DONATEUR\)$/);
  assert.deepEqual(s.effet_impot, { case_330: M, borne_is: 'inchangée (charge réintégrée, CGI art. 238 bis, 8)', reduction: 'non calculée par ce lot (report possible, BOI-BIC-RICI-20-30-30 § 10)', impot_etabli: false });
  assert.equal(s.piece_manque, undefined);
  assert.equal(r.journal.auxiliaires[D.dette][D.aux].solde, -M, 'dette au 31/12');
  assert.equal(r.journal.balance[D.charge].statut, 'prouve');
  assert.ok(!o[0].pieceManque, 'la fiche IA n\'est plus la source');
});

test('cas 2 : règle d\'année absente ou pas « pro », reste_a_prouver non listé (un caractère changé) : à prouver, jamais prouvé', () => {
  pas(run({ cfg: CFG({ regle_annee: 'regle-absente' }) }), RAISONS_DON.annee('regle-absente'), 'annee');
  assert.equal(RAISONS_DON.annee(REGLE), `année du don non tranchée : règle ${REGLE} absente ou non « pro »`);
  const choix = lire('config/decisions-compta.json').choix.map((/** @type {any} */ c) => (c.id === REGLE ? { ...c, verdict: 'en attente' } : c));
  const s = pas(run({ choix }), RAISONS_DON.annee(REGLE), 'annee');
  assert.deepEqual(s.regle, { id: REGLE, verdict: 'en attente' });
  const autre = `${RESTE}.`;
  const r = run({ dons: DONS({ faits: [{ cle: CLE, valeur: FAIT({ reste_a_prouver: autre }) }] }) });
  pas(r, `le fait garde un point à prouver non clos par une règle : ${autre}`, 'reste');
  assert.equal(st(r).reste_a_prouver, autre);
  // empreinte listée vers une règle absente : pas close
  pas(run({ cfg: CFG({ reste_clos: { [sha(RESTE)]: 'regle-absente' } }) }), RAISONS_DON.reste(RESTE), 'reste');
  // aucun reste : prouvé sans liste
  assert.equal(st(run({ cfg: CFG({ reste_clos: {} }), dons: DONS({ faits: [{ cle: CLE, valeur: FAIT({ reste_a_prouver: undefined }) }] }) })).statut, 'prouve');
});

test('cas 3 (GRAVE) : banque — aucun, deux, avant le reçu, même jour, libellé non ancré, rejet, autre fiche du même montant', () => {
  pas(run({ suivants: [] }), RAISONS_DON.BANQUE_0, 'banque-0');
  const deux = pas(run({ suivants: [DEBIT, S('s2', '2026-02-03', -M, '03.02 Chèque 0000002')] }), '2 débits de chèque du même montant : lequel paie le don n\'est pas prouvé', 'banque-n'); // inventé
  assert.equal(deux.banque_candidats, 2);
  pas(run({ classement: CL([lc('c1', '2025-12-19', -M, '19.12 Chèque 0000001')]), suivants: [] }), RAISONS_DON.AVANT, 'banque-avant'); // inventé
  assert.equal(st(run({ classement: CL([lc('c1', '2025-12-20', -M, '20.12 Chèque 0000001')]), suivants: [] })).statut, 'prouve', 'même jour que le reçu admis'); // inventé
  pas(run({ suivants: [S('s1', '2026-01-12', -M, '12.01 Virement remise chèque 0000001')] }), RAISONS_DON.BANQUE_0, 'banque-0'); // inventé : mot au milieu
  pas(run({ suivants: [DEBIT, S('s3', '2026-01-20', M, '20.01 Rejet chèque')] }), RAISONS_DON.REJET, 'banque-rejet'); // inventé
  assert.equal(st(run({ suivants: [DEBIT, S('s3', '2026-01-20', M, '20.01 Rejet', 'chelsy-ca-excedent')] })).statut, 'prouve', 'crédit sur un autre compte : pas un rejet'); // inventé
  pas(run({ fiches: [FICHE(), FICHE({ id: 'f-autre', type_doc: 'facture', date_piece: '2026-02-01' })] }), RAISONS_DON.AUTRE, 'banque-autre-piece'); // inventé
  pas(run({ suivants: [S('s1', '2026-01-12', -(M + 1))] }), RAISONS_DON.BANQUE_0, 'banque-0'); // inventé : un centime d'écart
  // lignes hors période glissées dans les listes : jamais candidates (classement de N, 1er trimestre de N+1)
  assert.equal(st(run({ classement: CL([lc('c0', '2024-12-28', -M, '28.12 Chèque 0000009')]) })).statut, 'prouve'); // inventé
  assert.equal(st(run({ suivants: [S('s0', '2025-12-30', -M, '30.12 Chèque 0000009'), DEBIT] })).statut, 'prouve'); // inventé
});

test('cas 4 (MOYEN 3) et 16 : chèque débité dans l\'exercice : OD passée, ligne de banque reliée aux FDON, même lettrage, auxiliaire soldé, une seule charge', () => {
  const cl = CL([lc('c1', '2025-12-28', -M, '28.12 Chèque 0000001')]); // inventé
  const r = run({ classement: cl, suivants: [] }), s = st(r), o = odDon(r);
  assert.equal(s.statut, 'prouve');
  assert.deepEqual(s.banque, { id: 'c1', compte: 'chelsy-ca-courant', date: '2025-12-28', montant: -M });
  const b = r.journal.ecritures.find((/** @type {any} */ x) => x.source === 'c1').lignes[1];
  assert.deepEqual([b.compte, b.aux, b.statut, b.debit], [D.dette, D.aux, 'reliee', M]);
  assert.equal(b.lettrage, 'f-recu'); assert.equal(o[0].lignes[1].lettrage, 'f-recu', 'même lettrage des deux côtés');
  assert.equal(r.journal.auxiliaires[D.dette][D.aux].solde, 0, 'auxiliaire du don soldé au 31/12');
  assert.equal(r.journal.ecritures.flatMap((/** @type {any} */ x) => x.lignes).filter((/** @type {any} */ y) => y.compte === D.charge && y.debit > 0).length, 1, 'une seule charge');
  assert.equal(r.journal.balance[D.charge].statut, 'prouve');
  // une condition manque (donateur) : l'auxiliaire du don n'est pas posé, la ligne garde la raison du classement
  const n = run({ classement: cl, suivants: [], dons: DONS({ faits: [{ cle: CLE, valeur: FAIT({}, { donateur: `SAS ${NOM}` }) }] }) });
  pas(n, RAISONS_DON.DONATEUR, 'donateur');
  const bn = n.journal.ecritures.find((/** @type {any} */ x) => x.source === 'c1').lignes[1];
  assert.deepEqual([bn.aux, bn.statut, bn.raison], [null, 'a-prouver', 'r']);
  // ligne de N classée ailleurs (attente) ou déjà reliée : une autre pièce peut la porter
  pas(run({ classement: CL([lc('c1', '2025-12-28', -M, '28.12 Chèque 0000001', 'chelsy-loyer-bureau')]), suivants: [] }), RAISONS_DON.AUTRE, 'banque-autre-piece'); // inventé
});

test('cas 4 bis : débit de N déjà relié, d\'un autre auxiliaire lu (alias), ou jamais relié (sans réglage des règlements) : R-BANQUE-AUTRE ; autre dette passée en argument', () => {
  const ch = (/** @type {string} */ lib, statut = 'a-prouver') => CL([lc('c1', '2025-12-28', -M, lib, 'chelsy-fournisseurs', statut)]); // inventé
  pas(run({ classement: ch('28.12 Chèque 0000001', 'reliee'), suivants: [] }), RAISONS_DON.AUTRE, 'banque-autre-piece'); // inventé
  const alias = Object.keys(CFG0.aux_libelle.alias)[0];
  pas(run({ classement: ch(`28.12 Chèque ${alias}`), suivants: [] }), RAISONS_DON.AUTRE, 'banque-autre-piece'); // inventé
  const sansR = { ...CFG(), reglements: undefined };
  const r = run({ cfg: sansR, classement: ch('28.12 Chèque 0000001'), suivants: [] }); // inventé
  pas(r, RAISONS_DON.AUTRE, 'banque-autre-piece');
  assert.equal(r.journal.balance[D.charge].statut, 'a-prouver');
  // autre dette au compte de tiers passée par le journal (à-nouveau, OD, hors journal, attendue) : jamais prouvé
  const d = donParFait({ an: AN, C: CFG().od.don, entite: 'CHELSY', dons: DONS(), fiches: [FICHE()], lignes: [], suivants: [DEBIT], autres: [{ compte: D.dette, montant: M }], contre: () => D.dette, maintenant: new Date('2026-06-01T00:00:00Z') });
  assert.equal(d.statut.raison, RAISONS_DON.AUTRE);
  const d2 = donParFait({ an: AN, C: CFG().od.don, entite: 'CHELSY', dons: DONS(), fiches: [FICHE()], lignes: [], suivants: [DEBIT], autres: [{ compte: '411000', montant: M }, { compte: D.dette, montant: M + 1 }], contre: () => D.dette, maintenant: new Date('2026-06-01T00:00:00Z') }); // inventé
  assert.equal(d2.statut.statut, 'prouve', 'autre compte ou autre montant : sans effet');
  // débit de N classé ailleurs que le compte de tiers du don : une autre pièce le porte
  const n = (/** @type {string} */ c) => donParFait({ an: AN, C: CFG().od.don, entite: 'CHELSY', dons: DONS(), fiches: [FICHE()], lignes: [{ id: 'c1', compte: 'chelsy-ca-courant', date: '2025-12-28', montant: -M, libelle: '28.12 Chèque 0000001', statut: 'a-prouver' }], suivants: [], autres: [], contre: () => c, maintenant: new Date('2026-06-01T00:00:00Z') }).statut; // inventé
  assert.equal(n('471000').raison, RAISONS_DON.AUTRE);
  assert.deepEqual([n(D.dette).statut, n(D.dette).banque.id], ['prouve', 'c1']);
});

test('cas 5 (MOYEN 1) : donateur gérant de l\'entité, forme ajoutée, holding, vide : R-DONATEUR (égalité stricte, jamais « contient »)', () => {
  for (const donateur of [`Jean Essai, gérant de ${NOM}`, `SAS ${NOM}`, `${NOM} Holding`, '']) { // inventé
    const valeur = FAIT({}, { donateur });
    pas(run({ dons: DONS({ faits: [{ cle: CLE, valeur }] }) }), donateur ? RAISONS_DON.DONATEUR : RAISONS_DON.fait('reçu du don : valeur « donateur » absente'), donateur ? 'donateur' : 'fait-refuse');
  }
  assert.equal(RAISONS_DON.DONATEUR, 'donateur du reçu différent des noms de config od.don.donateurs');
  assert.equal(st(run({ dons: DONS({ faits: [{ cle: CLE, valeur: FAIT({}, { donateur: NOM.toLowerCase() }) }] }) })).statut, 'prouve', 'casse ignorée (normaliserNom)');
  pas(run({ cfg: CFG({ donateurs: [NOM] }) }), RAISONS_DON.DONATEUR, 'donateur'); // nom recopié dans la config : jamais lu
  pas(run({ cfg: CFG({ donateurs: [] }) }), RAISONS_DON.DONATEUR, 'donateur');
});

test('cas 6 : reçu non signé, sans art. 238 bis, mode virement ou espèces : R-CHAMPS, aucune charge prouvée', () => {
  for (const v of [{ signe: false }, { articles: ['200'] }, { mode: 'virement' }, { mode: 'especes' }]) {
    pas(run({ dons: DONS({ faits: [{ cle: CLE, valeur: FAIT({}, v) }] }) }), RAISONS_DON.CHAMPS, 'fait-refuse');
  }
  assert.equal(RAISONS_DON.CHAMPS, 'reçu non signé, sans art. 238 bis, ou mode autre que chèque');
});

test('cas 7 (FAIBLE) : fichier absent, date de modification différente, id absent de piece_lue, date illisible : R-FICHIER ; même instant écrit autrement : égal', () => {
  pas(run({ fiches: [] }), RAISONS_DON.FICHIER, 'fichier');
  pas(run({ fiches: [FICHE({ modifie: '2026-01-02T08:00:01+00:00' })] }), RAISONS_DON.FICHIER, 'fichier'); // inventé : une seconde
  pas(run({ dons: DONS({ pieces: { [E]: { autre: '2026-01-02T08:00:00Z' } } }) }), RAISONS_DON.FICHIER, 'fichier');
  pas(run({ dons: DONS({ pieces: {} }) }), RAISONS_DON.FICHIER, 'fichier');
  pas(run({ dons: DONS({ pieces: { [E]: { 'f-recu': 'hier' } } }) }), RAISONS_DON.FICHIER, 'fichier');
  pas(run({ fiches: [FICHE({ modifie: null })] }), RAISONS_DON.FICHIER, 'fichier');
  assert.equal(st(run({ fiches: [FICHE({ modifie: '2026-01-02T09:00:00+01:00' })] })).statut, 'prouve', 'même instant, autre fuseau'); // inventé
});

test('cas 8 : deux faits, un fait et une fiche IA d\'un autre fichier : R-PLUSIEURS ; fait et fiche du même fichier en désaccord : R-DESACCORD', () => {
  const E2 = 'f'.repeat(64); // inventé
  const deux = DONS({ faits: [{ cle: CLE, valeur: FAIT() }, { cle: `enregistre:chelsy:${AN}:recu-don:${E2}`, valeur: FAIT({ fichier: { id: 'f-2', nom: 'b.pdf', empreinte: E2 } }) }] }); // inventé
  pas(run({ dons: deux }), RAISONS_DON.PLUSIEURS, 'plusieurs-recus', false);
  pas(run({ fiches: [FICHE(), FICHE({ id: 'f-ia', montant_centimes: 1000 })] }), RAISONS_DON.PLUSIEURS, 'plusieurs-recus', false); // inventé
  assert.equal(RAISONS_DON.PLUSIEURS, 'plusieurs reçus de l\'exercice : un par un à relier');
  // 330 : plusieurs reçus, aucun montant
  const r = run({ dons: deux }), c = correctionsFiscales({ an: AN, cfg: CFG(), journal: { ...r.journal, statuts: r.statuts }, sci: null, sciCle: null }).lignes.find((l) => l.motif === 'don');
  assert.equal(c?.centimes, null);
  pas(run({ fiches: [FICHE({ montant_centimes: M + 100 })] }), RAISONS_DON.DESACCORD, 'desaccord'); // inventé
  pas(run({ fiches: [FICHE({ date_piece: '2025-12-21' })] }), RAISONS_DON.DESACCORD, 'desaccord'); // inventé
});

test('cas 9 : clé d\'un exercice et date de versement d\'un autre : R-FAIT, jamais ignoré', () => {
  const r = run({ dons: DONS({ faits: [{ cle: CLE, valeur: FAIT({}, { date_versement: '2026-01-03' }) }] }), fiches: [] }); // inventé
  pas(r, RAISONS_DON.fait('clé et date discordantes'), 'fait-refuse', false);
  const v = run({ dons: DONS({ faits: [{ cle: CLE, valeur: FAIT({ exercice: AN + 1 }) }] }) });
  assert.match(pas(v, st(v).raison, 'fait-refuse').raison, /^fait refusé à la lecture : .*clé et valeur du fait discordantes/);
});

test('cas 10 : fait invalide (clé ≠ valeur, accord absent, un seul agent ou deux fois le même, champ absent, montant non entier ou ≤ 0, montant_centimes) : R-FAIT', () => {
  const r = (/** @type {any} */ valeur, cle = CLE) => run({ dons: DONS({ faits: [{ cle, valeur }] }) });
  const motif = (/** @type {any} */ x, /** @type {RegExp} */ re) => { const s = st(x); assert.equal(s.statut, 'a-prouver'); assert.equal(s.cas, 'fait-refuse'); assert.match(s.raison, re); assert.ok(s.raison.startsWith('fait refusé à la lecture : ')); };
  motif(r(FAIT({ fichier: { id: 'f-recu', nom: 'x', empreinte: 'd'.repeat(64) } })), /discordantes/);
  motif(r(FAIT({ accord: false })), /accord absent/);
  motif(r(FAIT({ lu_par: [{ agent: 'agent-a', date: '2026-01-05T10:00:00Z' }] })), /deux agents distincts/);
  motif(r(FAIT({ lu_par: [{ agent: 'agent-a', date: '2026-01-05T10:00:00Z' }, { agent: 'Agent-A', date: '2026-01-05T11:00:00Z' }] })), /deux agents distincts/);
  const sans = FAIT(); delete sans.valeurs.organisme;
  motif(r(sans), /« organisme » absente/);
  motif(r(FAIT({}, { montant: 400.5 })), /montant/); // inventé
  motif(r(FAIT({}, { montant: 0 })), /montant illisible/);
  motif(r(FAIT({}, { montant: -M })), /montant illisible/);
  const mc = FAIT(); mc.valeurs.montant_centimes = mc.valeurs.montant; delete mc.valeurs.montant;
  motif(r(mc), /« montant » absente/);
  motif(r(FAIT(), `enregistre:fci:${AN}:recu-don:${E}`), /autre entité/);
  // fait refusé, fiche IA du même fichier : OD « à prouver » sur les valeurs de la fiche
  const x = r(FAIT({ accord: false }));
  assert.equal(odDon(x).length, 1); assert.equal(st(x).montant, M);
});

test('cas 11 (FAIBLE) : plafonds atteints (lignes de N+1, fiches, faits, relevés) : R-PLAFOND, jamais un prouvé sur une lecture coupée', () => {
  const beaucoup = (/** @type {number} */ n) => Array.from({ length: n }, (_, i) => S(`x${i}`, '2026-02-01', -(i + 1), 'Prélèvement')); // inventé
  pas(run({ suivants: [DEBIT, ...beaucoup(LIMITES_DON.suivants - 1)] }), RAISONS_DON.PLAFOND, 'banque-plafond');
  pas(run({ fiches: [FICHE(), ...Array.from({ length: LIMITES_DON.fiches - 1 }, (_, i) => FICHE({ id: `g${i}`, type_doc: 'facture', montant_centimes: i + 1 }))] }), RAISONS_DON.PLAFOND, 'banque-plafond', false); // inventé
  pas(run({ dons: DONS({ plafond: true }) }), RAISONS_DON.PLAFOND, 'banque-plafond', false);
  pas(run({ dons: DONS({ releves: Array.from({ length: LIMITES_DON.releves }, () => COUV[0]) }) }), RAISONS_DON.PLAFOND, 'banque-plafond');
  pas(run({ cfg: CFG({ max_faits: undefined }) }), RAISONS_DON.PLAFOND, 'banque-plafond', false);
});

test('max_faits : vingt faits lus = plafond, dix-neuf = plusieurs reçus', () => {
  const f = (/** @type {number} */ n) => DONS({ faits: Array.from({ length: n }, (_, i) => ({ cle: `enregistre:chelsy:${AN}:recu-don:${String(i).padStart(64, '0')}`, valeur: FAIT() })) });
  assert.equal(st(run({ cfg: { ...CFG0, od: { ...CFG0.od, don: { ...CFG0.od.don } } }, dons: f(20) })).cas, 'banque-plafond');
  assert.equal(st(run({ cfg: { ...CFG0, od: { ...CFG0.od, don: { ...CFG0.od.don } } }, dons: f(19) })).cas, 'plusieurs-recus');
});

test('cas 12 et 17 (FAIBLE 4) : aucun fait, fiche IA seule : comportement actuel (FICHE_IA) ; libellé non ancré : « paiement non vu en banque »', () => {
  const FICHE_IA = 'fiche de la pièce remplie par IA (montant, date, exercice) : non relue par un lecteur par programme';
  for (const dons of [undefined, { faits: [] }]) {
    const r = run({ dons }), s = st(r);
    assert.deepEqual([s.statut, s.raison, s.cas], ['a-prouver', FICHE_IA, 'fiche-ia']);
    assert.ok(odDon(r)[0].lignes.every((/** @type {any} */ y) => y.statut === 'a-prouver'));
    assert.equal(odDon(r)[0].pieceManque.cas, 'lecture-ia');
  }
  // mêmes champs que le chemin du fait, pour l'écran de validation
  const f = st(run({ dons: undefined }));
  assert.deepEqual(Object.keys(f).sort(), Object.keys(st(run())).concat('piece_manque').sort());
  assert.deepEqual([f.fait, f.montant, f.date, f.banque?.id, f.banque_candidats, f.effet_impot.case_330, f.piece_manque.cas], [null, M, '2025-12-20', 's1', 1, M, 'fiche-ia']);
  assert.match(String(f.ecriture?.num), /^OD-\d+$/);
  const a = st(run({ dons: undefined, fiches: [] }));
  assert.deepEqual([a.cas, a.montant, a.ecriture, a.effet_impot.case_330], ['aucun-recu', null, null, null]);
  const n = run({ dons: undefined, suivants: [S('s1', '2026-01-12', -M, '12.01 Virement remise chèque')] }); // inventé
  assert.equal(st(n).raison, `${FICHE_IA} ; paiement non vu en banque`);
});

test('cas 13 : effets aval : 330 = débit 623800, raison sans « lu par IA » ; débité dans l\'exercice : 330 chiffré ; borne IS identique avec ou sans le fait', () => {
  const ligne330 = (/** @type {any} */ r) => correctionsFiscales({ an: AN, cfg: CFG(), journal: { ...r.journal, statuts: r.statuts }, sci: null, sciCle: null }).lignes.find((l) => l.motif === 'don');
  const p = ligne330(run());
  assert.deepEqual([p?.case, p?.centimes], ['330', M]);
  assert.ok(p?.raison.startsWith(RAISONS_DON.prouve(REGLE)));
  assert.doesNotMatch(String(p?.raison), /lu par IA/); assert.match(String(p?.raison), /organisme éligible non vérifié/);
  assert.match(String(ligne330(run({ dons: undefined }))?.raison), /lu par IA/, 'fiche IA : raison inchangée');
  assert.match(String(ligne330(run({ cfg: CFG({ regle_annee: 'regle-absente' }) }))?.raison), /lu par IA/, 'OD « à prouver » : raison inchangée');
  const cl = CL([lc('c1', '2025-12-28', -M, '28.12 Chèque 0000001')]); // inventé
  assert.equal(ligne330(run({ classement: cl, suivants: [] }))?.centimes, M, 'débité dans l\'exercice : chiffré');
  assert.equal(ligne330(run({ classement: cl, suivants: [], dons: undefined }))?.centimes, null, 'avant (fiche IA) : aucune OD');
  // borne : résultat avant IS lu sur la balance (classes 6 et 7) ; la charge du don est rajoutée
  const rai = (/** @type {any} */ b) => -Object.entries(b).filter(([c]) => /^[67]/.test(c) && !/^69[59]/.test(c)).reduce((t, [, v]) => t + /** @type {any} */ (v).solde, 0);
  const borne = (/** @type {any} */ r) => borneIs({ an: AN, cfg: { od: { is_bornes: CFG0.od.is_bornes, don: D } }, journal: { version_code: 'journal-10', controles: { ok: true, a_prouver: [] }, comparaison: { resultat_avant_is: { appli: rai(r.journal.balance) } }, sources: {}, balance: r.journal.balance, statuts: r.statuts.filter((/** @type {any} */ x) => x.quoi === 'don'), ecritures: r.journal.ecritures }, sci: null, sciCle: null });
  for (const o of [{}, { classement: cl, suivants: [] }]) {
    const a = borne(run(o)), b = borne(run({ ...o, dons: undefined }));
    assert.equal(a.raison === null || typeof a.raison === 'string', true);
    assert.equal(a.borne, b.borne); assert.notEqual(a.borne, null);
    assert.equal(a.borne, 0); // inventé : sans autre ligne, résultat − don + don
  }
});

test('cas 14 (MOYEN 1 v3) : autre dette au compte de tiers du même montant, fiche de N-1 du même montant : R-BANQUE-AUTRE, auxiliaire jamais posé', () => {
  const ouverture = { lignes: [{ compte: D.dette, aux: 'FAUTRE', debit: 0, credit: M, statut: 'a-prouver', raison: 'ouverture' }, { compte: '101300', debit: M, credit: 0, statut: 'a-prouver', raison: 'ouverture' }] }; // inventé
  const cl = CL([lc('c1', '2025-12-28', -M, '28.12 Chèque 0000001')]); // inventé
  for (const o of [{}, { classement: cl, suivants: [] }]) {
    const r = run({ ...o, ouverture });
    pas(r, RAISONS_DON.AUTRE, 'banque-autre-piece');
    const b = r.journal.ecritures.find((/** @type {any} */ x) => x.source === 'c1');
    if (b) assert.equal(b.lignes[1].aux, null);
  }
  pas(run({ fiches: [FICHE(), FICHE({ id: 'f-n1', type_doc: 'facture', date_piece: '2024-06-01' })] }), RAISONS_DON.AUTRE, 'banque-autre-piece'); // inventé
  assert.equal(RAISONS_DON.AUTRE, 'une autre pièce ou dette de l\'entité porte le même montant (fiche de N-1, N ou N+1, ou crédit 401 d\'un autre tiers : à-nouveau, hors journal, attendue) : le chèque peut la payer');
});

test('cas 15 (MOYEN 2 v3) : relevés avec un mois manquant jusqu\'au 31/03 de N+1 : R-BANQUE-COUVERTURE ; couverture contiguë acceptée', () => {
  pas(run({ dons: DONS({ releves: COUV.filter((_, i) => i !== 2) }) }), RAISONS_DON.COUVERTURE, 'banque-couverture');
  pas(run({ dons: DONS({ releves: COUV.slice(0, 3) }) }), RAISONS_DON.COUVERTURE, 'banque-couverture');
  pas(run({ dons: DONS({ releves: COUV.map((x) => ({ ...x, compte: 'chelsy-ca-excedent' })) }) }), RAISONS_DON.COUVERTURE, 'banque-couverture');
  assert.equal(st(run({ dons: DONS({ releves: [...COUV].reverse() }) })).statut, 'prouve', 'contiguë, dans le désordre');
});

test('cas 18 (FAIBLE 5) : lignes de N annulées (« Opération annulée ») jamais candidates', () => {
  const cfg = { ...CFG(), annulation: '580000' };
  const cl = CL([lc('c1', '2025-12-28', -M, '28.12 Chèque 0000001', 'chelsy-fournisseurs', 'annulee'), lc('c2', '2025-12-28', M, 'Opération annulée', 'chelsy-loyer-bureau', 'annulee')]); // inventé
  assert.equal(st(run({ cfg, classement: cl })).statut, 'prouve', 'seul le débit de N+1 compte');
  pas(run({ cfg, classement: cl, suivants: [] }), RAISONS_DON.BANQUE_0, 'banque-0');
  // chemin « fiche IA » : même règle, le débit annulé n'est pas un paiement
  assert.match(st(run({ cfg, classement: cl, suivants: [], dons: undefined })).raison, / ; paiement non vu en banque$/);
});

test('cas 19 : chèque jamais débité jusqu\'au 31/03 de N+1 : R-BANQUE-0, dette à prouver ; débit d\'avril non lu', () => {
  const r = run({ suivants: [S('s9', '2026-04-02', -M)] }); // inventé
  pas(r, RAISONS_DON.BANQUE_0, 'banque-0');
  assert.equal(r.journal.balance[D.dette].statut, 'a-prouver');
  assert.equal(RAISONS_DON.BANQUE_0, 'paiement non vu en banque (aucun débit de chèque du même montant jusqu\'au 31/03 de N+1)');
});

// ---- corrections de la relecture du lot (MOYEN 1, MOYEN 2, FAIBLE 1, 2, 9) ----
const COMPTES_E = Object.keys(CFG0.comptes); // comptes de banque de l'entité (config du journal)
const sur = (/** @type {string} */ compte) => COUV.map((x) => ({ ...x, compte }));

test('réglage réel : od.don.comptes_cheques = liste fermée d\'identifiants de compte de l\'entité (compte courant seul)', () => {
  assert.deepEqual(D.comptes_cheques, ['chelsy-ca-courant']);
  assert.ok(D.comptes_cheques.every((/** @type {string} */ c) => COMPTES_E.includes(c)), 'identifiant déjà présent dans la config du journal');
});

test('relecture MOYEN 1 : mois manquant AVANT le débit (second chèque possible en janvier de N+1) : R-BANQUE-COUVERTURE', () => {
  const debit = S('s1', '2026-02-10', -M, '10.02 Chèque 0000001'); // inventé
  pas(run({ suivants: [debit], dons: DONS({ releves: COUV.filter((_, i) => i !== 1) }) }), RAISONS_DON.COUVERTURE, 'banque-couverture');
  assert.equal(st(run({ suivants: [debit] })).statut, 'prouve', 'couverture complète');
  assert.equal(RAISONS_DON.COUVERTURE, 'relevés de la banque non rangés sur toute la période du débit au 31/03 de N+1 (version du lecteur en vigueur) : rejet ou second chèque non vérifiable');
});

test('relecture MOYEN 1 : couverture exigée du lendemain de la date du reçu (pas seulement du débit)', () => {
  const debut = (/** @type {string} */ du) => [{ compte: 'chelsy-ca-courant', du, au: `${AN}-12-31` }, ...COUV.slice(1)];
  assert.equal(st(run({ dons: DONS({ releves: debut(`${AN}-12-21`) }) })).statut, 'prouve', 'du lendemain du reçu au 31/03 de N+1');
  pas(run({ dons: DONS({ releves: debut(`${AN}-12-22`) }) }), RAISONS_DON.COUVERTURE, 'banque-couverture');
});

test('relecture MOYEN 1 : autre compte de comptes_cheques sans relevé : à prouver ; relevés des deux comptes : prouvé', () => {
  const cfg = CFG({ comptes_cheques: ['chelsy-ca-courant', 'chelsy-ca-excedent'] });
  pas(run({ cfg }), RAISONS_DON.COUVERTURE, 'banque-couverture');
  assert.equal(st(run({ cfg, dons: DONS({ releves: [...COUV, ...sur('chelsy-ca-excedent')] }) })).statut, 'prouve');
});

test('relecture MOYEN 1 : comptes_cheques absent ou vide : tous les comptes de l\'entité ; un compte d\'un autre fichier sans relevé : à prouver', () => {
  for (const comptes_cheques of [undefined, []]) {
    const cfg = CFG({ comptes_cheques });
    pas(run({ cfg }), RAISONS_DON.COUVERTURE, 'banque-couverture');
    assert.equal(st(run({ cfg, dons: DONS({ releves: COMPTES_E.flatMap(sur) }) })).statut, 'prouve');
  }
  pas(run({ cfg: CFG({ comptes_cheques: ['compte-inconnu'] }) }), RAISONS_DON.COUVERTURE, 'banque-couverture'); // inventé
});

test('relecture MOYEN 1 et FAIBLE 9 : limite écrite (comptes des chèques, donateur lu dans la config)', () => {
  for (const s of [st(run()), st(run({ suivants: [] })), st(run({ dons: undefined }))]) {
    assert.ok(s.limite.includes('chèques cherchés seulement sur les comptes de config od.don.comptes_cheques'), s.limite);
    assert.ok(s.limite.includes('donateur lu dans config/chelsy.json (identite.nom) ; absent : à prouver (R-DONATEUR)'), s.limite);
  }
  // nom absent de la config (référence vide) : R-DONATEUR
  pas(run({ cfg: CFG({ donateurs: [{ ref: 'chelsy.json:identite.absent' }] }) }), RAISONS_DON.DONATEUR, 'donateur');
});

test('relecture MOYEN 2 : exercice avant la première année de la règle d\'année (ou première année absente) : R-ANNEE', () => {
  const choix = (/** @type {any} */ p) => lire('config/decisions-compta.json').choix.map((/** @type {any} */ c) => (c.id === REGLE ? { ...c, premiere_annee: p } : c));
  pas(run({ choix: choix(String(AN + 1)) }), RAISONS_DON.annee(REGLE), 'annee');
  pas(run({ choix: choix(undefined) }), RAISONS_DON.annee(REGLE), 'annee');
  assert.equal(st(run({ choix: choix(String(AN)) })).statut, 'prouve', 'première année incluse');
});

test('relecture FAIBLE 1 : par le journal, facture au compte de tiers hors journal du même montant, ou dette attendue du même montant : R-BANQUE-AUTRE', () => {
  const fac = { factures: [{ numero: 'F-1', date: `${AN}-06-01`, ht: 0, ttc: M, lignes: [{ ht: 0, cloture: null }] }], a_prouver: [] }; // inventé : facture refusée, donc hors journal
  pas(run({ fac }), RAISONS_DON.AUTRE, 'banque-autre-piece');
  assert.equal(st(run({ fac: { ...fac, factures: [{ ...fac.factures[0], ttc: M + 1 }] } })).statut, 'prouve', 'témoin : un centime d\'écart'); // inventé
  const ouverture = { lignes: [{ compte: CFG0.od.fnp.compte, debit: 0, credit: M, statut: 'a-prouver', raison: 'ouverture' }, { compte: '101300', debit: M, credit: 0, statut: 'a-prouver', raison: 'ouverture' }] }; // inventé : 408 d'ouverture sans détail = dette attendue
  pas(run({ ouverture }), RAISONS_DON.AUTRE, 'banque-autre-piece');
  const temoin = { lignes: ouverture.lignes.map((l) => ({ ...l, debit: l.debit && M + 1, credit: l.credit && M + 1 })) }; // inventé
  assert.equal(st(run({ ouverture: temoin })).statut, 'prouve', 'témoin : un centime d\'écart');
});

test('relecture FAIBLE 2 : débit de N non relié par relierReglements : auxiliaire du don retiré de la ligne de banque', () => {
  const sansR = { ...CFG(), reglements: undefined };
  const r = run({ cfg: sansR, classement: CL([lc('c1', `${AN}-12-28`, -M, '28.12 Chèque 0000001')]), suivants: [] }); // inventé
  pas(r, RAISONS_DON.AUTRE, 'banque-autre-piece');
  const b = r.journal.ecritures.find((/** @type {any} */ x) => x.source === 'c1').lignes[1];
  assert.deepEqual([b.aux, b.statut, b.raison], [null, 'a-prouver', 'r']);
  assert.equal(r.journal.auxiliaires[D.dette][D.aux].solde, -M, 'auxiliaire du don : seule la dette');
  assert.equal(r.journal.auxiliaires[D.dette][D.aux].debit, 0);
});

// ---- serveur : lectures (api/_compta_journal_entite.js), sur un dépôt en mémoire ----
const MT = new Date('2026-12-27T00:00:00Z');
async function monter() {
  const faits = creerFaits(stockageMemoire());
  const poser = async (/** @type {string} */ mot, /** @type {any} */ v) => { const k = cleJeu(mot, AN, v); await faits.ajouter([[k, v], [cleFin(mot, AN, MT), { jeu: k }]]); };
  await poser('classement-chelsy', CL([])); await poser('releves-chelsy', { comptes: [] });
  return faits;
}
/** base inventée : PostgREST filtré à la main (version du lecteur, préfixe de clé) */
const baseDe = (/** @type {string[]} */ urls, /** @type {any} */ o = {}) => async (/** @type {string} */ u) => {
  urls.push(u);
  if (o.panne && u.startsWith('qg_etat') && u.includes('recu-don')) throw new Error('base 503');
  const v = decodeURIComponent((/version_lecteur=eq\.([^&]+)/.exec(u) || [])[1] || '');
  if (u.startsWith('qg_etat') && u.includes('cle=like.')) return o.faits === undefined ? [{ cle: CLE, valeur: FAIT({ reste_a_prouver: undefined }) }] : o.faits; // reste clos par la seule empreinte réelle de config : fait sans reste ici
  if (u.startsWith('qg_etat') && u.includes('cle=eq.')) return decodeURIComponent(u).includes(`piece_lue:${E}`) ? [{ cle: `piece_lue:${E}`, fichiers: PIECES[E] }] : [];
  if (u.startsWith('qg_pieces')) return [FICHE()];
  if (u.startsWith('compta_releves')) return COUV.filter(() => v === VERSION_LECTEUR);
  if (u.startsWith('compta_lignes')) return (o.lignes || [{ ...DEBIT, date_op: DEBIT.date, version_lecteur: VERSION_LECTEUR }, { ...DEBIT, id: 's0', date_op: DEBIT.date, version_lecteur: 'releves-ancienne' }]).filter((/** @type {any} */ l) => l.version_lecteur === v && l.date_op >= `${AN + 1}-01-01`);
  return [];
};
const ranger = async (/** @type {any} */ faits, /** @type {any} */ base) => { /** @type {any} */ let vu = null; const r = await rangerJournalEntite(AN, 'CHELSY', { premiereAnnee: 2040, faits, base, maintenant: MT, jour: '2026-12-27', calcul: (/** @type {any} */ e) => { vu = e; return journalEntite({ ...e, cfg: { ...e.cfg, arretes: false } }); } }); return { r, vu }; };

test('serveur : faits lus par début de clé borné à max_faits, piece_lue par clé exacte (fichiers seuls), relevés et lignes de la version en vigueur ; sources.don ; don prouvé rangé', async () => {
  const faits = await monter(), urls = /** @type {string[]} */ ([]);
  const { r, vu } = await ranger(faits, baseDe(urls));
  assert.equal(r.ok !== undefined, true, JSON.stringify(r));
  const uf = urls.find((x) => x.startsWith('qg_etat') && x.includes('cle=like.'));
  assert.ok(uf && decodeURIComponent(uf).includes(`cle=like.enregistre:chelsy:${AN}:recu-don:*`) && uf.includes(`limit=${D.max_faits}`), uf);
  const up = urls.find((x) => x.startsWith('qg_etat') && x.includes('cle=eq.'));
  assert.ok(up && decodeURIComponent(up).includes(`cle=eq.piece_lue:${E}`) && up.includes('select=cle,fichiers:valeur->fichiers'), up);
  assert.ok(urls.some((x) => x.startsWith('qg_pieces') && x.includes('modifie')));
  assert.ok(urls.some((x) => x.startsWith('compta_releves') && x.includes(`version_lecteur=eq.${encodeURIComponent(VERSION_LECTEUR)}`) && x.includes(`du=lte.${AN + 1}-03-31`)));
  assert.equal(vu.suivants.length, 1, 'version ancienne jamais lue');
  assert.deepEqual(vu.dons.pieces, PIECES);
  const jj = (await faits.jeuActif('journal-chelsy', AN)).valeur;
  assert.equal(jj.sources.don, CLE);
  const s = jj.statuts.find((/** @type {any} */ x) => x.quoi === 'don');
  assert.equal(s.statut, 'prouve'); assert.equal(s.fait, CLE); assert.equal(s.banque.id, 's1');
  const o = jj.ecritures.find((/** @type {any} */ x) => x.source === 'don-f-recu');
  assert.ok(o.lignes.every((/** @type {any} */ y) => y.statut === 'prouve' && y.preuve === `${CLE} ligne-banque:s1`));
  assert.equal(s.ecriture.num, o.num);
});

test('serveur : ligne de même montant seulement en version de lecteur ancienne : R-BANQUE-0', async () => {
  const faits = await monter();
  await ranger(faits, baseDe([], { lignes: [{ ...DEBIT, date_op: DEBIT.date, version_lecteur: 'releves-ancienne' }] }));
  const s = (await faits.jeuActif('journal-chelsy', AN)).valeur.statuts.find((/** @type {any} */ x) => x.quoi === 'don');
  assert.deepEqual([s.statut, s.raison], ['a-prouver', RAISONS_DON.BANQUE_0]);
});

test('panne service saturé : lecture des faits du don en échec : l\'erreur remonte, rien n\'est rangé', async () => {
  const faits = await monter();
  await assert.rejects(ranger(faits, baseDe([], { panne: true })), /base 503/);
  assert.equal(await faits.jeuActif('journal-chelsy', AN), null);
});

test('serveur : aucun fait en base : fiche IA, aucune lecture de piece_lue ni des relevés, sources sans don', async () => {
  const faits = await monter(), urls = /** @type {string[]} */ ([]);
  const { vu } = await ranger(faits, baseDe(urls, { faits: [] }));
  assert.deepEqual(vu.dons, { faits: [] });
  assert.ok(!urls.some((x) => x.includes('cle=eq.') || x.startsWith('compta_releves')), urls.join('\n'));
  const jj = (await faits.jeuActif('journal-chelsy', AN)).valeur;
  assert.equal(jj.sources.don, undefined);
  assert.equal(jj.statuts.find((/** @type {any} */ x) => x.quoi === 'don').cas, 'fiche-ia');
});

test('juge de forme : entrée « don » prouvée, à prouver (fait ou fiche IA) : aucun champ de statut inconnu, « à prouver » bloque', async () => {
  const { jugerForme } = await import('../compta/preuves/forme-journaux.js');
  const forme = (/** @type {any} */ r) => jugerForme({ statuts: r.statuts.filter((/** @type {any} */ x) => x.quoi === 'don'), ecritures: [] }, 'societe', {});
  const ok = forme(run());
  assert.deepEqual(ok.inconnus, []); assert.deepEqual(ok.bloquants.filter((/** @type {any} */ x) => x.champ.startsWith('.statuts')), []);
  for (const r of [run({ suivants: [] }), run({ dons: { faits: [] } })]) {
    const j = forme(r);
    assert.deepEqual(j.inconnus, []); assert.ok(j.bloquants.some((/** @type {any} */ x) => x.champ === '.statuts[].statut' && x.vu === 'a-prouver'));
  }
});

// ---- lot chelsy-c1 (28/12/2026, fiche docs/lancements/LOT-chelsy-c1.json) : date de pièce de l'OD du don (77 c) ----
import { formeFec } from '../compta/preuves/forme-fec.js';
const formeDon = (/** @type {any} */ r) => formeFec({ an: AN, journal: r.journal, cfg: CFG(), communs: {}, fecAvant: [], siren: '000000000' }); // inventé : SIREN

test('chelsy-c1 date de pièce 1 : don « prouve » (fait recu-don lu) : pieceDate = date de versement imprimée sur le reçu ; forme date-piece-lue, aucune date-piece-non-rangee', () => {
  const r = run(), o = odDon(r);
  assert.equal(st(r).statut, 'prouve');
  assert.equal(o.length, 1);
  assert.equal(o[0].pieceDate, VAL().date_versement);
  assert.equal(o[0].pieceDate, FICHE().date_piece, 'égale à la date de la fiche du même fichier (contrôle R-DESACCORD)');
  assert.equal(o[0].pieceManque, undefined);
  const f = formeDon(r);
  assert.equal(f.erreurs['date-piece-non-rangee'], undefined, JSON.stringify(f.erreurs));
  assert.ok((f.dits['date-piece-lue'] || 0) >= 2, JSON.stringify(f.dits));
  assert.equal(f.alertes['piece-manque-et-date'], undefined);
  // relancé deux fois : même OD, même date de pièce
  assert.deepEqual(odDon(run()), o);
});

test('chelsy-c1 date de pièce 2 (pièges) : don « à prouver », date illisible ou hors calendrier, fiche IA seule : aucune pieceDate, jamais une date de la banque', () => {
  const sans = (/** @type {any} */ r, /** @type {string} */ cas) => {
    const o = odDon(r);
    assert.equal(st(r).statut, 'a-prouver', cas);
    for (const x of o) { assert.equal(x.pieceDate, null, cas); assert.equal(x.pieceManque.cas, cas); }
    return o;
  };
  // à prouver : donateur, fichier changé, règle d'année non « pro »
  sans(run({ dons: DONS({ faits: [{ cle: CLE, valeur: FAIT({}, { donateur: 'Autre Essai' }) }] }) }), 'donateur'); // inventé
  sans(run({ fiches: [FICHE({ modifie: '2026-01-02T08:00:01+00:00' })] }), 'fichier'); // inventé
  sans(run({ choix: [] }), 'annee');
  // date illisible ou hors calendrier : fait refusé, aucune date déduite (ni de la banque, ni de la fiche IA)
  for (const d of ['2025-02-30', '20/12/2025', '', null]) { // inventé
    const o = sans(run({ dons: DONS({ faits: [{ cle: CLE, valeur: FAIT({}, { date_versement: d }) }] }) }), 'fait-refuse');
    assert.ok(o.every((x) => x.date !== DEBIT.date));
  }
  // fiche IA seule (aucun fait lu) : comme le test 71i-2, aucune date
  for (const dons of [undefined, { faits: [] }]) sans(run({ dons }), 'lecture-ia');
  const f = formeDon(run({ dons: undefined }));
  assert.equal(f.erreurs['date-piece-non-rangee'], undefined);
  assert.ok(f.erreurs['date-piece-lecture-ia'] >= 2, JSON.stringify(f.erreurs));
});

test('chelsy-c1 date de pièce 3 : don prouvé puis repassé « à prouver » par la banque (débit de N non relié) : comme tout don « à prouver » (fiche, cas réel 2), aucune pieceDate et la pièce bancaire qui manque est portée par l\'écriture et listée', () => {
  const r = run({ cfg: { ...CFG(), reglements: undefined }, classement: CL([lc('c1', `${AN}-12-28`, -M, '28.12 Chèque 0000001')]), suivants: [] }); // inventé
  const o = odDon(r);
  assert.equal(st(r).cas, 'banque-autre-piece');
  assert.ok(o.length === 1 && o[0].lignes.every((/** @type {any} */ y) => y.statut === 'a-prouver'));
  assert.equal(o[0].pieceDate ?? null, null);
  assert.deepEqual(o[0].pieceManque, st(r).piece_manque);
  assert.equal(o[0].pieceManque.cas, 'banque-autre-piece');
  const f = formeDon(r);
  assert.equal(f.dits['date-piece-lue'] || 0, 0, JSON.stringify(f.dits));
  // forme : comme les autres dons « à prouver », date de pièce non rangée (le cas n'est pas dans la liste fermée de forme-fec) ; jamais une date gardée
  assert.ok(f.erreurs['date-piece-non-rangee'] >= 2, JSON.stringify(f.erreurs));
  assert.equal(f.alertes['piece-manque-et-date'], undefined);
  // le papier qui manque est listé : sur l'écriture et dans l'entrée des statuts
  assert.equal(st(r).piece_manque.papier, 'copie ou talon du chèque (bénéficiaire) reliant le débit au don');
});

test('C1-MEC-1 (choix chelsy-reduction-mecenat-compte) : don prouvé, impôt nul : aucune écriture 695 / 699 de réduction au journal ; réduction mécénat de la 2033-B (350) à 0, rien à déduire', () => {
  const r = run();
  assert.equal(odDon(r).length, 1, 'OD du don passée');
  assert.deepEqual(r.journal.ecritures.flatMap((/** @type {any} */ e) => e.lignes).filter((/** @type {any} */ y) => /^69[59]/.test(String(y.compte))).map((/** @type {any} */ y) => y.compte), []);
  assert.deepEqual(Object.keys(r.journal.balance).filter((c) => /^69[59]/.test(c)), []);
  const red = correctionsFiscales({ an: AN, cfg: CFG(), journal: { ...r.journal, statuts: r.statuts }, sci: null, sciCle: null }).lignes.filter((l) => l.motif === 'reduction-mecenat');
  assert.deepEqual(red.map((l) => [l.case, l.centimes]), [['350', 0]]);
});
