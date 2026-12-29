// Lot chelsy-notaire-tiers-2 (27/12/2026, fiche docs/lancements/LOT-chelsy-notaire-tiers-2.json, avis avant code « pro ») : la jambe
// du compte courant d'associé de l'OD NOTAIRE-CORR (versement au notaire fait par un tiers pour le compte de l'entité) passe « prouve »
// seulement si le payeur imprimé est un associé personne physique de l'attestation de détention rangée (jeu jur), à la date du paiement,
// et si la banque de ce tiers (compte de config, lignes en base) porte une seule ligne de même montant dans la fenêtre, au motif de config.
// Relevés, lignes de banque, noms et montants inventés ; config réelle de l'entité (motifs) ; aucune donnée réelle dans le dépôt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { faitsPiece, jeuPieces } from '../compta/faits/pieces-entite.js';
import { journalEntite, comparer } from '../compta/faits/journal-entite.js';
import { journalDe, VERSION_JOURNAL } from '../compta/faits/journal.js';
import { borneIs } from '../compta/faits/is-bornes.js';
import { demandeTiers, preuveTiers, RAISONS_TIERS, LIMITE_TIERS, cleNom } from '../compta/faits/notaire-tiers.js';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';
import { rangerJournalEntite } from '../api/_compta_journal_entite.js';
import { VERSION_LECTEUR } from '../compta/preuves/releves.js';

const CONF = JSON.parse(fs.readFileSync('config/journal-entites.json', 'utf8')).entites.CHELSY;
const N = CONF.od.notaire;
const ENT = /^\^Reçu de (.+?)\\b$/.exec(N.recu)[1]; // nom imprimé de l'entité tiré du motif de config
const VJUR = JSON.parse(fs.readFileSync('config/lecteurs.json', 'utf8'))['jur-entite'];
const SUIVIS = JSON.parse(fs.readFileSync('config/comptes-suivis.json', 'utf8')).comptes;
const BT = N.banque_tiers;
const CPT = BT && BT.comptes[0];
const AN = 2025;
const TETE = '      Date                                        Libellé d\'écriture                                          Débits                 Crédits';
const lg = (/** @type {string} */ d, /** @type {string} */ lib, /** @type {string} */ deb, /** @type {string} */ cre) =>
  (d + '          ' + lib).padEnd(100) + (deb ? deb.padStart(16) : '').padEnd(16) + (cre ? cre.padStart(22) : '');
const releve = (/** @type {string} */ date, /** @type {string[]} */ lignes, /** @type {string} */ td, /** @type {string} */ tc, /** @type {string} */ sd, /** @type {string} */ sc) => [
  `                                    ETUDE INVENTEE                                        A VILLE, le ${date}`,
  '', TETE, ...lignes, '',
  '    * : Écriture(s) Provisoire(s)                                    Total final                               ' + td + '                 ' + tc,
  '                                                               Compte Débiteur                                      ' + sd + '                         ' + sc
].join('\n');
const tiersLg = (/** @type {string} */ d, /** @type {string} */ qui, /** @type {string} */ m) => lg(d, `Reçu de ${qui} (CPTE DE ${ENT}) HONOS S/PUV`, '', m);
const L = {
  kbis: lg('10/12/2024', 'Transfert du folio n°1 du 01/12/2024 - VRT INFOGREFFE COUT KBIS STE AUTRE', '5,00', ''), // inventé
  puv: lg('10/12/2024', `PUV VENDEUR/${ENT} ( 410,00 €) Signé le : 10/12/2024`, '410,00', ''), // inventé
  tiers: tiersLg('20/12/2024', 'ASSOCIE INVENTE', '300,00'), // inventé
  depot: lg('10/01/2025', `Reçu de ${ENT} DEPOT DE GARANTIE S/ACQ X`, '', '1 000,00'), // inventé
  prov: lg('10/01/2025', `Reçu de ${ENT} PARTIE PROV S/FRAIS S/ACQ X`, '', '200,00'), // inventé
  csi: lg('10/01/2025', 'CSI/2025-HF VENTE X À SPF', '10,00', ''), // inventé
  greffe: lg('10/01/2025', `VRT INFOGREFFE COUT SMJ ${ENT}`, '8,00', ''), // inventé
  tcsi: lg('01/02/2025', 'Transfert du folio n°2 du 01/07/2024 - CSI/2024-HF VENTE X / Y À SPF', '10,00', ''), // inventé
  thono: lg('01/02/2025', 'Transfert du folio n°3 du 10/07/2024 - N/VRT NOTE HONO N°A1 Y À OFFICE', '60,00', ''), // inventé
  resti: lg('01/03/2025', `N/VRT RESTITUTION DEPOT DE GARANTIE S/ACQ X À ${ENT}`, '1 000,00', '') // inventé
};
const TOUT = [L.kbis, L.puv, L.tiers, L.depot, L.prov, L.csi, L.greffe, L.tcsi, L.thono, L.resti];
const R = releve('20/03/2025', TOUT, '1 503,00', '1 500,00', '3,00', '0,00'); // inventé
// deux versements du tiers (200 + 100 au lieu de 300) : mêmes totaux, même solde imprimé
const R2 = releve('20/03/2025', TOUT.flatMap((x) => (x === L.tiers ? [tiersLg('18/12/2024', 'ASSOCIE INVENTE', '200,00'), tiersLg('20/12/2024', 'ASSOCIE INVENTE', '100,00')] : [x])), '1 503,00', '1 500,00', '3,00', '0,00'); // inventé
const jeuNot = (/** @type {string[]} */ textes) => jeuPieces('not', 'CHELSY', AN, textes.map((t, i) => faitsPiece('not', { texte: t, nom: `n${i}`, id: `n${i}`, empreinte: String(i + 1).repeat(64) })), new Date('2026-01-01T00:00:00Z')).jeu[1];
const CFG = journalDe('CHELSY');
const COLS = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face', 'preuve'];
const ligne = (/** @type {string} */ id, /** @type {string} */ date, /** @type {number} */ montant) => [id, 'chelsy-ca-courant', date, montant, 'Virement', N.regle, 'x', 16, 'a-prouver', 'notaire', null, null];
const CL = (/** @type {any[][]} */ l) => ({ colonnes: COLS, lignes: l, compteurs: { lignes: l.length } });
const BANQUE = [ligne('b1', '2025-01-08', -120000), ligne('b2', '2025-03-02', 100000)]; // inventé
const FEC = [{ compte_fec: '101300', date: '2024-12-31', libelle_imprime: 'CAPITAL', journal_fec: 'OD', champs: { debit: 0, credit: 100000 } }]; // inventé
// attestation et statuts rangés (jeu jur) : un associé personne physique et une personne morale, noms et parts inventés
const PH = { forme: 'physique', nom: 'Associé Invente', parts: 60 }, MO = { forme: 'morale', nom: 'SAS ASSOCIEE INVENTEE', parts: 40 }; // inventé
const JUR = (/** @type {any} */ o = {}) => ({ version_code: VJUR, a_prouver: [], limites: [],
  attestation: { associes: [{ ...PH, pct: 600 }, { ...MO, pct: 400 }], signature_vue_le: '2026-02-01', doc: 'doc:att', fait: 'fait:attestation-inventee' }, // inventé
  statuts: { maj: '2020-06-01', associes: [{ ...PH, nom: 'ASSOCIE INVENTE' }, MO], doc: 'doc:stat', fait: 'fait:statuts-inventes' }, ...o }); // inventé
const SHA = 'a'.repeat(64); // inventé
const bq = (/** @type {string} */ id, /** @type {string} */ date, /** @type {number} */ montant, /** @type {any} */ o = {}) => ({ id, compte: CPT, date, montant, libelle: 'Virement Web ETUDE X Notair comprom | compromis vente', releve: SHA, page: 2, rang: Number(id) || 1, ...o }); // inventé
const COUV = [{ compte: CPT, du: '2024-11-01', au: '2024-12-31' }]; // inventé
const TIERS = (/** @type {any[]} */ lignes, /** @type {any} */ o = {}) => ({ lignes, releves: COUV, limite: LIMITE_TIERS, ...o });
const UNE = [bq('7', '2024-12-15', -30000)]; // inventé : 5 jours avant le crédit du notaire
const run = (/** @type {any} */ o = {}) => journalEntite({ an: AN, cfg: CFG, classement: CL(BANQUE), fec: FEC, releves: null, suivants: [], fiches: [], dat: null, gl: null, not: jeuNot([R]), jur: JUR(), tiers: TIERS(UNE), ...o });
const corr = (/** @type {any} */ r) => r.journal.ecritures.find((/** @type {any} */ x) => x.source === 'notaire-correction');
const j455 = (/** @type {any} */ r) => corr(r).lignes.find((/** @type {any} */ y) => y.compte === String(N.compte_associe));
const P = 'versement au notaire par un tiers : ';
const pas = (/** @type {any} */ r, /** @type {string} */ raison) => { const l = j455(r); assert.equal(l.statut, 'a-prouver'); assert.equal(l.raison, raison); assert.equal(l.credit, 30000); }; // inventé
const avecBT = (/** @type {any} */ bt, /** @type {any} */ autre = {}) => { const C = structuredClone(CFG); C.od.notaire.banque_tiers = bt; Object.assign(C.od.notaire, autre); return C; };
const sans = (/** @type {any} */ o, /** @type {string} */ k) => { const x = { ...o }; delete x[k]; return x; };

test('réglage réel : banque_tiers et motif du payeur en config, compte suivi de l\'utilisateur', () => {
  assert.ok(BT && Array.isArray(BT.comptes) && BT.comptes.length >= 1);
  assert.equal(BT.titulaire_unique, true);
  assert.ok(Number.isInteger(BT.delai_jours) && BT.delai_jours > 0);
  assert.equal(new RegExp(`${N.payeur}|`).exec('').length - 1, 1, 'un seul groupe de capture');
  for (const c of BT.comptes) assert.ok((SUIVIS.find((/** @type {any} */ s) => s.id === c) || { entites: [] }).entites.includes('perso'), c);
});

test('cas réel 1 et 17 : payeur associé personne physique, une ligne de banque : jambe 455 prouvée, preuve attestation + notaire + ligne, montants inchangés', () => {
  const r = run(), sansT = run({ tiers: undefined });
  const l = j455(r);
  assert.equal(l.statut, 'prouve');
  assert.equal(l.credit, 30000); assert.equal(l.debit, 0); // inventé
  for (const m of ['fait:attestation-inventee', `ligne-banque:7:${SHA}:p2:r7`]) assert.ok(String(l.preuve).split(' ').includes(m), m);
  for (const m of String(j455(sansT).preuve).split(' ')) assert.ok(String(l.preuve).split(' ').includes(m), `fait du relevé du notaire ${m}`);
  assert.match(l.raison, /nature prêt ou apport non tranchée/);
  assert.match(l.raison, /relevé de l'associé non contrôlé en solde/);
  // aucune autre écriture changée : mêmes écritures, mêmes montants ; seule la jambe 455 change (statut, raison, preuve)
  const plat = (/** @type {any} */ x) => x.journal.ecritures.map((/** @type {any} */ e) => e.lignes.map((/** @type {any} */ y) => (y.compte === String(N.compte_associe) && e.source === 'notaire-correction' ? [y.compte, y.debit, y.credit] : [y.compte, y.debit, y.credit, y.statut, y.raison, y.preuve])));
  assert.deepEqual(plat(r), plat(sansT));
  assert.equal(r.journal.controles.a_prouver.length, sansT.journal.controles.a_prouver.length - 1, 'une ligne « à prouver » de moins');
});

test('cas 3 : aucune ligne du même montant (un centime d\'écart) ou liste vide : raison écrite ; paramètre absent : ancienne raison', () => {
  const AUCUNE = `versement au notaire par un tiers : aucune ligne de la banque du tiers (comptes de config) du même montant dans les ${BT.delai_jours} jours avant le crédit du notaire`;
  pas(run({ tiers: TIERS([bq('7', '2024-12-15', -30001)]) }), AUCUNE); // inventé
  pas(run({ tiers: TIERS([bq('7', '2024-12-15', -29999)]) }), AUCUNE); // inventé
  pas(run({ tiers: TIERS([]) }), AUCUNE);
  pas(run({ tiers: undefined }), 'versement au notaire par un tiers pour le compte de l\'entité : banque du tiers non lue');
  assert.equal(RAISONS_TIERS.NON_LUE, 'versement au notaire par un tiers pour le compte de l\'entité : banque du tiers non lue');
});

test('cas 4 : deux débits du même montant au motif dans la fenêtre : plusieurs lignes possibles', () => {
  pas(run({ tiers: TIERS([bq('7', '2024-12-15', -30000), bq('8', '2024-12-18', -30000)]) }), `${P}plusieurs lignes possibles`); // inventé
});

test('cas 5 : débit après le crédit du notaire, ou plus de délai_jours avant : pas relié', () => {
  const AUCUNE = RAISONS_TIERS.aucune(BT.delai_jours);
  pas(run({ tiers: TIERS([bq('7', '2024-12-21', -30000)]) }), AUCUNE); // inventé
  const avant = new Date(Date.parse('2024-12-20T12:00:00Z') - (BT.delai_jours + 1) * 864e5).toISOString().slice(0, 10);
  pas(run({ tiers: TIERS([bq('7', avant, -30000)], { releves: [{ compte: CPT, du: '2024-01-01', au: '2024-12-31' }] }) }), AUCUNE); // inventé
  const bord = new Date(Date.parse('2024-12-20T12:00:00Z') - BT.delai_jours * 864e5).toISOString().slice(0, 10);
  assert.equal(j455(run({ tiers: TIERS([bq('7', bord, -30000)], { releves: [{ compte: CPT, du: '2024-01-01', au: '2024-12-31' }] }) })).statut, 'prouve', 'premier jour de la fenêtre compris'); // inventé
  assert.equal(j455(run({ tiers: TIERS([bq('7', '2024-12-20', -30000)]) })).statut, 'prouve', 'même jour que le crédit compris'); // inventé
});

test('cas 6 : bon montant dans la fenêtre, libellé sans le motif de config : pas relié', () => {
  pas(run({ tiers: TIERS([bq('7', '2024-12-15', -30000, { libelle: 'Virement Web M AUTRE PERSONNE' })]) }), RAISONS_TIERS.aucune(BT.delai_jours)); // inventé
});

test('cas 7 : plusieurs crédits du tiers : chacun sa ligne distincte, sinon toute la jambe à prouver', () => {
  const run2 = (/** @type {any[]} */ l) => run({ not: jeuNot([R2]), tiers: TIERS(l) });
  const ok = run2([bq('7', '2024-12-15', -20000), bq('8', '2024-12-17', -10000)]); // inventé
  assert.equal(j455(ok).statut, 'prouve');
  for (const m of [`ligne-banque:7:${SHA}:p2:r7`, `ligne-banque:8:${SHA}:p2:r8`]) assert.ok(String(j455(ok).preuve).split(' ').includes(m), m);
  pas(run2([bq('7', '2024-12-15', -20000)]), RAISONS_TIERS.aucune(BT.delai_jours)); // inventé : un seul crédit relié
});

test('cas 8 : réglage banque_tiers absent : ancienne raison, aucune requête', () => {
  const C = structuredClone(CFG); delete C.od.notaire.banque_tiers;
  pas(run({ cfg: C }), RAISONS_TIERS.NON_LUE);
  assert.equal(demandeTiers({ N: C.od.notaire, not: jeuNot([R]), jur: JUR(), an: AN, suivis: SUIVIS }), null);
});

test('cas 9 et 22 : la ligne de l\'associé sert de preuve seulement : aucune écriture de sa banque dans le journal ; limite écrite', () => {
  const r = run();
  assert.ok(!r.journal.ecritures.some((/** @type {any} */ e) => e.lignes.some((/** @type {any} */ y) => String(y.preuve || '').includes('ligne-banque:') && y.compte !== String(N.compte_associe))));
  assert.equal(r.journal.ecritures.length, run({ tiers: undefined }).journal.ecritures.length);
  assert.match(j455(r).raison, /aucune écriture de la banque de l'associé/);
  assert.match(j455(r).raison, /avant le début de suivi/);
});

test('cas 10 : payeur imprimé qui n\'est pas un associé personne physique de l\'attestation : absent', () => {
  const ABSENT = `${P}payeur imprimé par le notaire absent de la liste des associés (attestation de détention)`;
  const avec = (/** @type {string} */ qui) => run({ not: jeuNot([releve('20/03/2025', TOUT.map((x) => (x === L.tiers ? tiersLg('20/12/2024', qui, '300,00') : x)), '1 503,00', '1 500,00', '3,00', '0,00')]) }); // inventé
  pas(avec('AUTRE PERSONNE'), ABSENT);
  pas(avec(MO.nom), ABSENT); // associé personne morale
  pas(avec('ASSOCIE INVENTEE'), ABSENT); // une lettre de plus
  assert.equal(j455(avec('associé  invente')).statut, 'prouve', 'casse, accents et blancs normalisés');
});

test('cas 11 : compte de config illisible, hors liste des comptes suivis, ou pas un compte de l\'utilisateur : réglage illisible, aucune requête', () => {
  const ILL = `${P}réglage banque_tiers illisible`;
  const pasPerso = SUIVIS.find((/** @type {any} */ s) => !(s.entites || []).includes('perso')).id;
  for (const comptes of [[pasPerso], ['ca courant;x'], ['COMPTE-ABSENT'], ['compte-absent-inventé'], 'ca-courant', [], [CPT, 'x/y']]) {
    const C = avecBT({ ...BT, comptes });
    pas(run({ cfg: C }), ILL);
    assert.equal(demandeTiers({ N: C.od.notaire, not: jeuNot([R]), jur: JUR(), an: AN, suivis: SUIVIS }), null, JSON.stringify(comptes));
  }
  for (const bt of [{ ...BT, delai_jours: 1.5 }, { ...BT, delai_jours: 0 }, sans(BT, 'delai_jours'), sans(BT, 'libelle'), { ...BT, libelle: '(' }, null, 'x']) pas(run({ cfg: avecBT(bt) }), ILL);
});

test('cas 12 : ligne datée à partir du début de suivi du compte : double usage non contrôlé', () => {
  const suivis = SUIVIS.map((/** @type {any} */ s) => (s.id === CPT ? { ...s, debut: '2024-12-15' } : s)); // inventé
  pas(run({ suivis }), `${P}ligne suivie par une autre comptabilité : double usage non contrôlé`);
  assert.equal(j455(run({ suivis: SUIVIS.map((/** @type {any} */ s) => (s.id === CPT ? { ...s, debut: '2024-12-16' } : s)) })).statut, 'prouve', 'veille du début : prise'); // inventé
});

test('cas 13 : un crédit payé en deux débits, ou un débit pour deux crédits : pas relié', () => {
  pas(run({ tiers: TIERS([bq('7', '2024-12-15', -20000), bq('8', '2024-12-16', -10000)]) }), RAISONS_TIERS.aucune(BT.delai_jours)); // inventé
  pas(run({ not: jeuNot([R2]), tiers: TIERS([bq('7', '2024-12-15', -30000)]) }), RAISONS_TIERS.aucune(BT.delai_jours)); // inventé
});

test('cas 14 : deux crédits du même montant, fenêtres croisées : une ligne pour les deux, ou deux lignes pour chacun : ambigu', () => {
  const R3 = releve('20/03/2025', TOUT.flatMap((x) => (x === L.tiers ? [tiersLg('18/12/2024', 'ASSOCIE INVENTE', '150,00'), tiersLg('20/12/2024', 'ASSOCIE INVENTE', '150,00')] : [x])), '1 503,00', '1 500,00', '3,00', '0,00'); // inventé
  const r1 = run({ not: jeuNot([R3]), tiers: TIERS([bq('7', '2024-12-15', -15000)]) }); // inventé
  pas(r1, `${P}plusieurs lignes possibles (une ligne de banque pour plusieurs crédits du notaire)`);
  pas(run({ not: jeuNot([R3]), tiers: TIERS([bq('7', '2024-12-15', -15000), bq('8', '2024-12-16', -15000)]) }), `${P}plusieurs lignes possibles`); // inventé
});

test('cas 15 : réponse à la limite de lignes : lecture partielle', () => {
  pas(run({ tiers: TIERS(UNE, { limite: 1 }) }), `${P}lecture partielle des lignes du tiers`);
  pas(run({ tiers: TIERS(UNE, { limite: 2, releves: [...COUV, ...COUV] }) }), `${P}lecture partielle des lignes du tiers`);
});

test('cas 18 : attestation absente, non signée, jeu jur en désaccord, d\'une autre version, ou absent : liste des associés non lue, aucune requête', () => {
  const LISTE = `${P}liste des associés non lue (attestation de détention)`;
  const att = JUR().attestation;
  for (const jur of [null, JUR({ attestation: null }), JUR({ attestation: sans(att, 'signature_vue_le') }), JUR({ a_prouver: ['statuts : désaccord inventé'] }), JUR({ version_code: 'jur-entite-v0' }), JUR({ attestation: { ...att, associes: null } })]) {
    pas(run({ jur }), LISTE);
    assert.equal(demandeTiers({ N, not: jeuNot([R]), jur, an: AN, suivis: SUIVIS }), null);
  }
});

test('cas 19 : homonymes parmi les associés personnes physiques : payeur ambigu', () => {
  const att = JUR().attestation;
  pas(run({ jur: JUR({ attestation: { ...att, associes: [...att.associes, { forme: 'physique', nom: 'ASSOCIE-INVENTE', parts: 0, pct: 0 }] } }) }), `${P}payeur ambigu dans la liste des associés`); // inventé
});

test('cas 20 : relevés du compte du tiers qui ne couvrent pas toute la fenêtre : à prouver', () => {
  const COUVERTURE = `${P}relevés du compte du tiers non lus sur toute la fenêtre`;
  for (const releves of [[], [{ compte: CPT, du: '2024-12-10', au: '2024-12-31' }], [{ compte: CPT, du: '2024-11-01', au: '2024-12-19' }], [{ compte: CPT, du: '2024-11-01', au: '2024-12-10' }, { compte: CPT, du: '2024-12-12', au: '2024-12-31' }], [{ compte: CPT, du: null, au: '2024-12-31' }], [{ compte: 'autre-compte', du: '2024-11-01', au: '2024-12-31' }]]) pas(run({ tiers: TIERS(UNE, { releves }) }), COUVERTURE); // inventé
  assert.equal(j455(run({ tiers: TIERS(UNE, { releves: [{ compte: CPT, du: '2024-11-01', au: '2024-12-10' }, { compte: CPT, du: '2024-12-11', au: '2024-12-31' }] }) })).statut, 'prouve', 'relevés contigus'); // inventé
});

test('pannes : ligne de base sans date, sans montant entier, sans libellé ou sans relevé : ignorée, jamais une preuve', () => {
  for (const o of [{ date: null }, { montant: -300.5 }, { montant: '-30000' }, { libelle: '' }, { releve: null }, { page: null }, { rang: 0 }]) pas(run({ tiers: TIERS([bq('7', '2024-12-15', -30000, o)]) }), RAISONS_TIERS.aucune(BT.delai_jours)); // inventé
});

test('cas 21 (1) : statut balance 455100 « prouve » seulement si toutes ses lignes sont prouvées (test v5 adapté)', () => {
  assert.equal(run().journal.balance[String(N.compte_associe)].statut, 'prouve');
  assert.equal(run({ tiers: undefined }).journal.balance[String(N.compte_associe)].statut, 'a-prouver');
});

test('cas 21 (2) : comparaison au grand livre : cabinet sans cette jambe ⇒ cause 455100 « explique » ; jambe à prouver ⇒ « a-prouver »', () => {
  const k = CONF.causes[String(N.compte_associe)];
  assert.deepEqual({ cause: k.cause, od: k.od, prouve_comptes: k.prouve_comptes }, { cause: 'explique', od: 'notaire-correction', prouve_comptes: true });
  assert.match(k.article, /PCG art\. 1214-45/);
  const glDe = (/** @type {Record<string, number>} */ t) => ({ totaux: Object.fromEntries(Object.entries(t).map(([c, v]) => [c, { debit: v > 0 ? v : 0, credit: v < 0 ? -v : 0, solde: v }])) });
  const ligneDe = (/** @type {any} */ r, /** @type {any} */ g) => comparer(r.journal, g, CONF, undefined, { notaire: r.statuts.find((/** @type {any} */ x) => x.quoi === 'frais du notaire') }).lignes.find((/** @type {any} */ l) => l.gl === String(N.compte_associe));
  const ok = run();
  const cab = Object.fromEntries(Object.entries(ok.journal.balance).filter(([c]) => c !== String(N.compte_associe)).map(([c, v]) => [c, /** @type {any} */ (v).solde]));
  const l = ligneDe(ok, glDe(cab));
  assert.equal(l.egal, false); assert.equal(l.cause, 'explique'); assert.equal(l.article, k.article);
  assert.equal(ligneDe(run({ tiers: undefined }), glDe(cab)).cause, 'a-prouver');
  // le cabinet porte un autre montant au 455100 : l'écart n'est plus celui de l'OD, pas de cause
  assert.notEqual(ligneDe(ok, glDe({ ...cab, [String(N.compte_associe)]: -100 })).cause, 'explique'); // inventé
});

test('cas 21 (3) : borne de l\'impôt : jambe 455 prouvée ⇒ borne chiffrée = résultat avant IS + réintégration du notaire, raison sans 455100', () => {
  const cfg = { od: { is_bornes: CONF.od.is_bornes } };
  const J = (/** @type {any} */ r) => ({ version_code: VERSION_JOURNAL, controles: { ok: true, a_prouver: r.journal.controles.a_prouver }, comparaison: { resultat_avant_is: { appli: -50000 } }, sources: {}, balance: r.journal.balance, statuts: r.statuts.filter((/** @type {any} */ x) => /notaire/.test(x.quoi)), ecritures: r.journal.ecritures }); // inventé
  const b = borneIs({ an: AN, cfg, journal: J(run()), sci: null, sciCle: null });
  assert.equal(b.raison, null);
  assert.equal(b.borne, (-50000 + 41500 + 7000) / 100); // inventé : résultat avant IS + 678 + frais transférés
  const refus = borneIs({ an: AN, cfg, journal: J(run({ tiers: undefined })), sci: null, sciCle: null });
  assert.equal(refus.borne, null);
  assert.match(String(refus.raison), new RegExp(String(N.compte_associe)));
});

test('cas 23 : qualité d\'associé à la date du débit : statuts postérieurs, payeur absent des statuts, parts différentes : non établie', () => {
  const QUALITE = `${P}qualité d'associé non établie à la date du paiement`;
  const st = JUR().statuts;
  pas(run({ jur: JUR({ statuts: { ...st, maj: '2024-12-16' } }) }), QUALITE); // inventé
  assert.equal(j455(run({ jur: JUR({ statuts: { ...st, maj: '2024-12-15' } }) })).statut, 'prouve', 'statuts du jour du débit'); // inventé
  pas(run({ jur: JUR({ statuts: { ...st, associes: [MO, { ...PH, nom: 'AUTRE PERSONNE' }] } }) }), QUALITE);
  pas(run({ jur: JUR({ statuts: { ...st, associes: [{ ...PH, parts: 59 }, { ...MO, parts: 41 }] } }) }), QUALITE); // inventé : cession entre les deux
  pas(run({ jur: JUR({ statuts: { ...st, associes: [{ ...PH, forme: 'morale' }, MO] } }) }), QUALITE);
  pas(run({ jur: JUR({ statuts: null }) }), QUALITE);
  pas(run({ jur: JUR({ statuts: { ...st, maj: null } }) }), QUALITE);
});

test('cas 24 : titulaire_unique absent ou faux : compte du tiers non réservé à l\'associé', () => {
  for (const bt of [sans(BT, 'titulaire_unique'), { ...BT, titulaire_unique: false }, { ...BT, titulaire_unique: 'true' }]) {
    const C = avecBT(bt);
    pas(run({ cfg: C }), `${P}compte du tiers non réservé à l'associé`);
    assert.equal(demandeTiers({ N: C.od.notaire, not: jeuNot([R]), jur: JUR(), an: AN, suivis: SUIVIS }), null);
  }
});

test('cas 25 : motif du payeur absent, sans groupe de capture ou à deux groupes : réglage illisible, aucune requête', () => {
  for (const payeur of [undefined, '^Reçu de .+ \\(CPTE', '^Reçu de (\\w+) (\\w+) \\(CPTE', '^Reçu de ([']) {
    const C = avecBT(BT, { payeur });
    pas(run({ cfg: C }), `${P}réglage banque_tiers illisible`);
    assert.equal(demandeTiers({ N: C.od.notaire, not: jeuNot([R]), jur: JUR(), an: AN, suivis: SUIVIS }), null);
  }
});

test('requête : comptes de config, montants exacts, fenêtre du plus ancien crédit − délai au plus récent crédit', () => {
  const d = demandeTiers({ N, not: jeuNot([R2]), jur: JUR(), an: AN, suivis: SUIVIS });
  const du = new Date(Date.parse('2024-12-18T12:00:00Z') - BT.delai_jours * 864e5).toISOString().slice(0, 10);
  assert.deepEqual(d, { comptes: BT.comptes, montants: [-20000, -10000], du, au: '2024-12-20' }); // inventé
  assert.equal(preuveTiers({ N, tiers: [], lu: TIERS(UNE), jur: JUR(), suivis: SUIVIS }).statut, 'a-prouver', 'aucun crédit du tiers : rien à prouver');
});

// ---- serveur : la requête des lignes du tiers (api/_compta_journal_entite.js), sur un dépôt en mémoire ----
const M = new Date('2026-12-27T00:00:00Z');
async function monter(/** @type {any} */ jur = JUR()) {
  const faits = creerFaits(stockageMemoire());
  const poser = async (/** @type {string} */ mot, /** @type {any} */ v) => { const k = cleJeu(mot, AN, v); await faits.ajouter([[k, v], [cleFin(mot, AN, M), { jeu: k }]]); };
  await poser('classement-chelsy', CL(BANQUE)); await poser('releves-chelsy', { comptes: [] }); await poser('not-chelsy', jeuNot([R]));
  if (jur) await poser('jur-chelsy', jur);
  return faits;
}
/** base inventée : version du lecteur filtrée comme PostgREST ; compta_lignes du tiers rendues en deux versions */
const baseDe = (/** @type {string[]} */ urls, /** @type {any} */ o = {}) => async (/** @type {string} */ u) => {
  urls.push(u);
  if (o.panne && u.startsWith('compta_lignes') && u.includes('montant=in.')) throw new Error('base 503');
  const v = decodeURIComponent((/version_lecteur=eq\.([^&]+)/.exec(u) || [])[1] || '');
  if (u.startsWith('compta_lignes') && u.includes('montant=in.')) return (o.lignes || [{ id: 7, compte: CPT, date_op: '2024-12-15', montant: -30000, libelle: 'Virement Web ETUDE X Notair comprom', releve: SHA, page: 2, rang: 7, version_lecteur: VERSION_LECTEUR }, { id: 9, compte: CPT, date_op: '2024-12-15', montant: -30000, libelle: 'Virement Web ETUDE X Notair comprom', releve: SHA, page: 2, rang: 7, version_lecteur: 'releves-ancienne' }]).filter((/** @type {any} */ l) => l.version_lecteur === v); // inventé
  if (u.startsWith('compta_releves')) return [{ compte: CPT, du: '2024-11-01', au: '2024-12-31' }]; // inventé
  return [];
};
const ranger = async (/** @type {any} */ faits, /** @type {any} */ base) => { /** @type {any} */ let vu = null; const r = await rangerJournalEntite(AN, 'CHELSY', { premiereAnnee: 2040, faits, base, maintenant: M, jour: '2026-12-27', calcul: (/** @type {any} */ e) => { vu = e; return journalEntite({ ...e, fec: FEC }); } }); return { r, vu }; }; // FEC N-1 inventé donné au calcul

test('cas 2 et requête du serveur : version du lecteur en vigueur seulement, une seule ligne ; comptes, montants et fenêtre ; sources.tiers rangé', async () => {
  const faits = await monter(), urls = /** @type {string[]} */ ([]);
  const { r, vu } = await ranger(faits, baseDe(urls));
  assert.equal(r.ok, true, JSON.stringify(r));
  const u = urls.find((x) => x.startsWith('compta_lignes') && x.includes('montant=in.'));
  assert.ok(u, urls.join('\n'));
  assert.ok(u.includes(`version_lecteur=eq.${encodeURIComponent(VERSION_LECTEUR)}`));
  assert.ok(u.includes(`compte=in.(${BT.comptes.join(',')})`) && u.includes('montant=in.(-30000)') && u.includes('date_op=lte.2024-12-20') && u.includes(`limit=${LIMITE_TIERS}`)); // inventé
  assert.ok(/select=[^&]*releve[^&]*page[^&]*rang/.test(u));
  assert.ok(urls.some((x) => x.startsWith('compta_releves') && x.includes(`version_lecteur=eq.${encodeURIComponent(VERSION_LECTEUR)}`)));
  assert.equal(vu.tiers.lignes.length, 1, 'ancienne version jamais lue');
  const jj = (await faits.jeuActif('journal-chelsy', AN)).valeur;
  assert.equal(jj.sources.tiers, 1);
  const l = jj.ecritures.find((/** @type {any} */ x) => x.source === 'notaire-correction').lignes.find((/** @type {any} */ y) => y.compte === String(N.compte_associe));
  assert.equal(l.statut, 'prouve');
  // version ancienne seule en base : rien de lu, à prouver
  const f2 = await monter(), u2 = /** @type {string[]} */ ([]);
  const { vu: vu2 } = await ranger(f2, baseDe(u2, { lignes: [{ id: 9, compte: CPT, date_op: '2024-12-15', montant: -30000, libelle: 'Virement Web ETUDE X Notair comprom', releve: SHA, page: 2, rang: 7, version_lecteur: 'releves-ancienne' }] })); // inventé
  assert.equal(vu2.tiers.lignes.length, 0);
  const l2 = (await f2.jeuActif('journal-chelsy', AN)).valeur.ecritures.find((/** @type {any} */ x) => x.source === 'notaire-correction').lignes.find((/** @type {any} */ y) => y.compte === String(N.compte_associe));
  assert.equal(l2.statut, 'a-prouver');
});

test('serveur : attestation non lue : aucune requête des lignes du tiers, raison de la liste des associés', async () => {
  const faits = await monter(null), urls = /** @type {string[]} */ ([]);
  const { vu } = await ranger(faits, baseDe(urls));
  assert.ok(!urls.some((x) => x.includes('montant=in.') || x.startsWith('compta_releves')), urls.join('\n'));
  assert.deepEqual(vu.tiers, { lignes: null });
  const jj = (await faits.jeuActif('journal-chelsy', AN)).valeur;
  assert.equal(jj.sources.tiers, undefined);
  assert.equal(jj.ecritures.find((/** @type {any} */ x) => x.source === 'notaire-correction').lignes.find((/** @type {any} */ y) => y.compte === String(N.compte_associe)).raison, RAISONS_TIERS.LISTE);
});

test('panne service saturé : requête des lignes du tiers en échec : l\'erreur remonte, rien n\'est rangé', async () => {
  const faits = await monter();
  await assert.rejects(ranger(faits, baseDe([], { panne: true })), /base 503/);
  assert.equal(await faits.jeuActif('journal-chelsy', AN), null);
});

test('serveur : entité sans réglage banque_tiers : aucune requête, paramètre absent, contenu sans « tiers »', async () => {
  const faits = creerFaits(stockageMemoire()), urls = /** @type {string[]} */ ([]);
  const { vu } = await rangerJournalEntite(AN, 'FCI', { premiereAnnee: 2040, faits, base: baseDe(urls), maintenant: M, jour: '2026-12-27', calcul: (/** @type {any} */ e) => { assert.equal(e.tiers, undefined); return journalEntite(e); } }).then((r) => ({ vu: r }));
  assert.ok(vu);
  // lot FCI-34-portefeuille-1 : la seule requête de relevés permise est celle du compte espèces titres de la clôture des titres (compte=eq.)
  assert.ok(!urls.some((x) => x.includes('montant=in.') || (x.startsWith('compta_releves') && !/&compte=eq\.fci-ca-titres&/.test(x))));
});

test('51t : débit du tiers jusqu\'à quinze jours avant le crédit du notaire, un jour de plus à prouver', () => {
  const tout = { releves: [{ compte: CPT, du: '2024-11-01', au: '2024-12-31' }] }; // inventé
  assert.equal(j455(run({ tiers: TIERS([bq('7', '2024-12-05', -30000)], tout) })).statut, 'prouve'); // inventé : quinze jours avant le 20/12
  assert.equal(j455(run({ tiers: TIERS([bq('7', '2024-12-04', -30000)], tout) })).statut, 'a-prouver'); // inventé : seize jours avant
});

test('relecture f1 : un crédit du notaire à date illisible à côté d\'un crédit valide : « à prouver », jamais une exception', () => {
  const nt = jeuNot([R]);
  const lignesNot = nt.releves.flatMap((/** @type {any} */ r) => r.lignes);
  const t = lignesNot.find((/** @type {any} */ x) => x.credit > 0 && !new RegExp(N.recu, 'i').test(x.libelle));
  assert.ok(t, 'crédit du tiers dans le relevé inventé');
  const tiers = [t, { ...t, date: '2024-13-45', fait: 'fait:date-illisible' }]; // inventé
  const r = preuveTiers({ N, tiers, lu: TIERS(UNE), jur: JUR() });
  assert.equal(r.statut, 'a-prouver');
  assert.equal(r.raison, RAISONS_TIERS.aucune(BT.delai_jours));
});

// Lot chelsy-notaire-ordre-2 (28/12/2026, fiche docs/lancements/LOT-chelsy-notaire-ordre-2.json, avis avant code « pro ») : le payeur
// imprimé par le notaire (nom puis prénom) est comparé aux associés personnes physiques par le multiensemble COMPLET de leurs mots
// (après normaliserNom, civilité de tête retirée par liste fermée), ordre libre ; jamais un nom partiel, jamais une inclusion. Noms inventés.
const ABS = RAISONS_TIERS.ABSENT, AMB = RAISONS_TIERS.AMBIGU, QUAL = RAISONS_TIERS.QUALITE;
const notAvec = (/** @type {string} */ qui) => jeuNot([releve('20/03/2025', TOUT.map((x) => (x === L.tiers ? tiersLg('20/12/2024', qui, '300,00') : x)), '1 503,00', '1 500,00', '3,00', '0,00')]); // inventé
/** attestation et statuts avec l'associé personne physique nommé (statuts : même nom sauf avis), associés en plus des deux côtés */
const jurNoms = (/** @type {any} */ nomAtt, /** @type {any} */ nomSt = nomAtt, /** @type {any[]} */ plus = []) => JUR({
  attestation: { ...JUR().attestation, associes: [{ ...PH, nom: nomAtt, pct: 600 }, { ...MO, pct: 400 }, ...plus.map((x) => ({ ...x, pct: 0 }))] },
  statuts: { ...JUR().statuts, associes: [{ ...PH, nom: nomSt }, MO, ...plus] } });
const ordre = (/** @type {string} */ payeur, /** @type {any} */ nomAtt, /** @type {any} */ nomSt = nomAtt, /** @type {any[]} */ plus = []) => {
  const not = notAvec(payeur), jur = jurNoms(nomAtt, nomSt, plus);
  return { r: run({ not, jur }), demande: demandeTiers({ N, not, jur, an: AN }) };
};
const prouve = (/** @type {any} */ o, /** @type {string} */ m) => { assert.equal(j455(o.r).statut, 'prouve', m); assert.ok(o.demande, `${m} : requête des lignes du tiers`); };
const refus = (/** @type {any} */ o, /** @type {string} */ raison) => { pas(o.r, raison); if (raison !== QUAL) assert.equal(o.demande, null, 'aucune requête des lignes du tiers'); };

test('ordre-1 (cas réel 2e OD) : notaire « NOM Prénom », attestation « Prénom Nom » : payeur reconnu, jambe 4551 prouvée, plus la raison absent', () => {
  const o = ordre('DURAND Alice', 'Alice Durand'); // inventé
  prouve(o, 'ordre inversé');
  assert.notEqual(j455(o.r).raison, ABS);
  assert.equal(j455(o.r).raison, RAISONS_TIERS.PROUVE);
  assert.equal(cleNom('DURAND Alice'), cleNom('Alice Durand')); // inventé
});

test('ordre-2 : accents, majuscules, traits d\'union, apostrophes : même multiensemble de mots', () => {
  prouve(ordre('LÉVÊQUE Jean-Marc', 'Jean Marc Leveque'), 'accents et trait d\'union'); // inventé
  prouve(ordre('D\'ARC Jeanne', 'Jeanne d’Arc'), 'apostrophes'); // inventé
  assert.equal(cleNom('LÉVÊQUE Jean-Marc'), 'jean leveque marc'); // inventé
});

test('ordre-3 : civilité de tête retirée par liste fermée, des deux côtés, premier mot seulement ; nom réduit à une civilité = absent', () => {
  for (const p of ['M. DURAND Alice', 'Mme Alice Durand', 'MONSIEUR DURAND Alice', 'Mademoiselle Alice DURAND', 'MR DURAND Alice', 'Mlle DURAND Alice', 'Madame DURAND Alice']) prouve(ordre(p, 'Alice Durand'), p); // inventé
  prouve(ordre('DURAND Alice', 'Mme Alice Durand', 'M. DURAND Alice'), 'civilité côté attestation et statuts'); // inventé
  refus(ordre('DURAND Mme Alice', 'Alice Durand'), ABS); // inventé : civilité hors du premier mot gardée
  refus(ordre('MONSIEUR', 'Monsieur'), ABS); // nom réduit à une civilité : vide, jamais égal
  refus(ordre('M.', 'Alice Durand'), ABS); // inventé
  for (const c of ['m', 'mr', 'mme', 'mlle', 'monsieur', 'madame', 'mademoiselle']) assert.equal(cleNom(`${c} Alice`), 'alice', c); // inventé
  assert.equal(cleNom('Madame'), '');
});

test('ordre-3b (MOYEN 3 de l\'avis) : initiales : « M. J. Durand » garde « j durand » ; « M J Durand » sans points, initiales collées « mj » : civilité non retirée, absent', () => {
  assert.equal(cleNom('M. J. Durand'), 'durand j'); // inventé
  prouve(ordre('M. J. DURAND', 'J. Durand'), 'civilité puis initiale séparée'); // inventé
  assert.equal(cleNom('M J Durand'), 'durand mj'); // inventé : normaliserNom colle les initiales
  refus(ordre('M J DURAND', 'J. Durand'), ABS); // inventé : sûr, jamais un « prouve » faux
  refus(ordre('M. J. DURAND', 'Jean Durand'), ABS); // inventé : une initiale n'est pas un prénom
});

test('ordre-4 : nom composé : mêmes trois mots reconnus ; un mot manquant : absent', () => {
  prouve(ordre('DURAND MARTIN Alice', 'Alice Durand Martin'), 'nom composé'); // inventé
  refus(ordre('DURAND Alice', 'Alice Durand Martin'), ABS); // inventé
});

test('ordre-5 : nom partiel : un seul mot commun, sous-ensemble, associé avec moins de mots que le payeur : jamais reconnu', () => {
  refus(ordre('DURAND', 'Alice Durand'), ABS); // inventé
  refus(ordre('ALICE', 'Alice Durand'), ABS); // inventé
  refus(ordre('DURAND Alice Paule', 'Alice Durand'), ABS); // inventé : l'associé a moins de mots
  refus(ordre('DURAND Alice', 'Alice Paule Durand'), ABS); // inventé : le payeur a moins de mots
});

test('ordre-6 : deux associés personnes physiques au même multiensemble de mots : ambigu, aucune requête de banque', () => {
  const o = ordre('DURAND Alice', 'Alice Durand', 'Alice Durand', [{ forme: 'physique', nom: 'Durand Alice', parts: 0 }]); // inventé
  refus(o, AMB);
});

test('ordre-7 : homonyme non associé (même nom de famille, autre prénom) : absent', () => {
  refus(ordre('DURAND Paul', 'Alice Durand'), ABS); // inventé
});

test('ordre-8 : mots en double : multiensemble, doublons gardés ; nombre de mots différent : absent', () => {
  refus(ordre('DURAND DURAND Alice', 'Alice Durand'), ABS); // inventé
  refus(ordre('DURAND Alice', 'Alice Durand Durand'), ABS); // inventé
  prouve(ordre('DURAND DURAND Alice', 'Alice Durand Durand'), 'mêmes doublons'); // inventé
  assert.equal(cleNom('Durand Alice Durand'), 'alice durand durand'); // inventé
});

test('ordre-9 : associé personne morale dont la dénomination contient les mots du payeur : ignoré, absent', () => {
  const sci = { forme: 'morale', nom: 'SCI Durand Alice', parts: 0 }; // inventé
  refus(ordre('DURAND Alice', 'Paul Martin', 'Paul Martin', [sci]), ABS); // inventé
  refus(ordre('SCI DURAND Alice', 'Paul Martin', 'Paul Martin', [sci]), ABS); // inventé : même ensemble que la personne morale
});

test('ordre-10 : qualité à la date du débit : statuts « NOM Prénom », attestation « Prénom Nom » : mêmes associés ; parts ou forme différentes : qualité', () => {
  prouve(ordre('DURAND Alice', 'Alice Durand', 'DURAND Alice'), 'statuts à l\'ordre inversé'); // inventé
  prouve(ordre('Alice DURAND', 'Alice Durand', 'M. DURAND Alice'), 'statuts avec civilité'); // inventé
  const st = (/** @type {any[]} */ associes) => run({ not: notAvec('DURAND Alice'), jur: JUR({ attestation: jurNoms('Alice Durand').attestation, statuts: { ...JUR().statuts, associes } }) }); // inventé
  pas(st([{ ...PH, nom: 'DURAND Alice', parts: 59 }, { ...MO, parts: 41 }]), QUAL); // inventé
  pas(st([{ ...PH, nom: 'DURAND Alice', forme: 'morale' }, MO]), QUAL); // inventé
  pas(st([{ ...PH, nom: 'DURAND Paul' }, MO]), QUAL); // inventé
  pas(st([{ ...PH, nom: 'DURAND Alice Paule' }, MO]), QUAL); // inventé : mot en plus
  // MOYEN 2 de l'avis : la clé triée ne vaut que pour les personnes physiques ; dénomination aux mots permutés = autre associé
  pas(st([{ ...PH, nom: 'DURAND Alice' }, { ...MO, nom: 'INVENTEE ASSOCIEE SAS' }]), QUAL); // inventé
  assert.equal(j455(st([{ ...PH, nom: 'DURAND Alice' }, { ...MO, nom: 'S.A.S. Associée Inventée' }])).statut, 'prouve', 'personne morale : même chaîne normalisée'); // inventé
});

test('ordre-11 : payeur non extrait ou blanc, nom d\'associé non texte, vide ou réduit à une civilité : jamais égal, absent', () => {
  refus(ordre('   ', ''), ABS);
  refus(ordre('   ', null), ABS);
  refus(ordre('   ', 'Madame'), ABS);
  refus(ordre('42', /** @type {any} */ (42)), ABS); // inventé : nom non texte
  for (const x of [null, undefined, 42, {}, '', '  ', '.-', 'M.']) assert.equal(cleNom(/** @type {any} */ (x)), '', String(x));
  // libellé du notaire sans « Reçu de … (CPTE DE …) » : aucun crédit du tiers, aucune requête
  const not = jeuNot([releve('20/03/2025', TOUT.filter((x) => x !== L.tiers), '1 503,00', '1 200,00', '303,00', '0,00')]); // inventé
  assert.equal(demandeTiers({ N, not, jur: jurNoms('Alice Durand'), an: AN }), null); // inventé
});

test('ordre-12 : anciens noms du lot tiers-2 (même ordre) toujours reconnus ; liste illisible : raison inchangée', () => {
  assert.equal(j455(run()).statut, 'prouve');
  pas(run({ jur: JUR({ attestation: { ...JUR().attestation, signature_vue_le: null } }) }), RAISONS_TIERS.LISTE);
});
