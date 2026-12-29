// Lot chelsy-pv-sci3-4 (fiche docs/lancements/LOT-chelsy-pv-sci3-4.json, RÈGLE UNIQUE et avis avant code M1 à M4 ; repris de pv-sci3-2) : PV d'une SCI en PERTE listé et lu
// (fait « pv-sci »), statuts introuvables : la raison nomme ce qui manque vraiment (statuts, décision de l'utilisateur sur une règle de
// quote-part de perte), plus de demande de PV ; perte_lue posé ; motif lu sur les lignes de comparaison dont l'écart vaut au centime la
// quote-part lue. AUCUN statut, montant ni écriture ne change. SCI, SIREN, parts, montants, dates et empreintes inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fusionnerLectures, cleFaitEnregistre } from '../compta/faits/fait-enregistre.js';
import { quotesPartsLues, preuvePvSci, lirePvSci, unPvListe, motifPerteLue, DECISION_PERTE } from '../compta/faits/od-fin.js';
import { comparer, journalEntite } from '../compta/faits/journal-entite.js';
import { compterEtape38 } from '../compta/faits/liasse-etape38.js';
import { idCase } from '../compta/faits/liasse-cases.js';
import { VERSION_JOURNAL } from '../compta/faits/journal.js';
import { journalDe } from '../compta/faits/journal.js';

const SHA = 'd'.repeat(64), SHA2 = 'e'.repeat(64), MAINTENANT = new Date('2031-06-01T12:00:00Z');
const c = (/** @type {string} */ champ, /** @type {string} */ phrase, /** @type {string} */ imprime = '') => ({ champ, page: 2, phrase, ...(imprime ? { imprime } : {}) });
const ATTRIB = "Les sommes ainsi attribuées aux associés seront portées au crédit des comptes courants ouverts au nom de chacun des associés dans les écritures sociales. Cette résolution est adoptée à l'unanimité.";
const LIGNE = 'Société ENT ESSAI, titulaire de 25 parts sociales, soit 250,00 euros'; // inventé
const lec = (/** @type {string} */ agent) => ({ sorte: 'pv-sci', entite: 'ENT', exercice: 2029, fichier: { id: 'f-invente', nom: 'pv.pdf', empreinte: SHA }, page: 2, lu_par: { agent, date: '2031-05-30T10:00:00Z' },
  valeurs: { denomination: 'SCI DES ESSAIS', siren: '123456789', exercice_au: '2029-12-31', resultat_net: 100000, date_decision: '2030-05-15', decision: 'approuve', associe: 'Société ENT ESSAI', parts: 25, quote_part: 25000, attribution: 'associes' }, // inventé
  citations: [c('denomination', 'SCI DES ESSAIS'), c('siren', '123 456 789 RCS PARIS', '123 456 789'), c('exercice_au', "approuve les comptes annuels de l'exercice clos le 31 décembre 2029", '31 décembre 2029'), // inventé
    c('resultat_net', "les comptes de l'exercice clos le 31 décembre 2029 font apparaître un bénéfice de 1 000,00 euros", '1 000,00'), // inventé
    c('date_decision', "PROCÈS-VERBAL DES DÉLIBÉRATIONS DE L'ASSEMBLÉE GÉNÉRALE ORDINAIRE ANNUELLE DU 15 MAI 2030", '15 MAI 2030'),
    c('decision', "approuve les comptes annuels de l'exercice clos le 31 décembre 2029"), c('associe', LIGNE), c('parts', 'Société ENT ESSAI, titulaire de 25 parts sociales', '25'), c('quote_part', LIGNE, '250,00'), c('attribution', ATTRIB)] }); // inventé
const PERTE = { resultat_net: -100000, quote_part: -25000 }; // inventé
const fait = (/** @type {any} */ v = PERTE, /** @type {any} */ o = {}) => {
  const f = /** @type {any} */ (fusionnerLectures(lec('un'), lec('deux'), MAINTENANT));
  return { cle: f.cle, valeur: { ...f.fait, valeurs: { ...f.fait.valeurs, ...v }, texte_verifie: true, ...o } };
};
const CLE = cleFaitEnregistre({ entite: 'ENT', exercice: 2029, sorte: 'pv-sci', empreinte: SHA });
const RECH = 'cherchés le 01/06/2031 : dossier de la SCI, OneDrive, mails (inventé)';
const STATUTS_ABSENTS = { lus: false, recherche: RECH };
const STATUTS_LUS = { lus: true, clause_cloture: false, date: '2020-01-01', source: 'statuts inventés lus, art. 9' };
const PV = { 2029: [{ sha256: SHA, page: 3, date_vue: '2031-05-31', source: 'signatures vues à l\'image page 3 (inventé)' }] };
const C = { produit: '761000', charge: '655000' };
const sciCfg = (/** @type {any} */ o = {}) => ({ id: 's3', compte_courant: '467030', compte_cabinet: '455030', decide: true, alternatives_cabinet: [], siren: '123456789', statuts: STATUTS_ABSENTS, pv: PV, ...o }); // inventé
const lu = (/** @type {any} */ o = {}) => ({ id: 's3', fait: 'fait:x', exercice: '2030-12-31', resultat_n1: -100000, ir: true, parts: 25, parts_total: 100, affectation_lue: true, ...o }); // inventé
const q = (/** @type {any} */ o = {}) => quotesPartsLues({ an: 2030, comptes: C, sci: [o.sci || sciCfg()], jeu: { sci: [o.lu || lu()], a_prouver: [] }, rattachement: 'decision-ag',
  pvSci: o.pvSci || [fait()], entite: 'ENT', fecN1: [], alternatives: {}, raisonCompte: {}, maintenant: MAINTENANT });
const fin = (/** @type {any} */ r) => String(r.statuts[0].raison).split(' ; ').pop();
/** lot chelsy-pv-sci3-4 : aucun segment de la raison n'est écrit deux fois (refus de pv-sci3-2) @param {any} r */
const seg1 = (r) => { const t = String(r.statuts[0].raison).split(' ; '); return new Set(t).size === t.length; };

test('pv-sci3-1 : cas réel sci-3 : PV listé et lu (perte), statuts introuvables : aucune écriture, statut « a-prouver » sur compte courant et charge, plus de demande de PV, statuts et décision de perte nommés, perte_lue posé', () => {
  const r = q();
  assert.equal(r.od.length, 0);
  assert.equal(r.statuts.length, 1);
  const s = r.statuts[0];
  assert.equal(s.statut, 'a-prouver'); assert.deepEqual(s.comptes, ['467030', '655000']);
  assert.match(String(s.raison), /^aucune écriture \(sans PV d'attribution lu et prouvé\) : PV de l'AG de la SCI : statuts de la SCI non lus/);
  assert.doesNotMatch(String(s.raison), /PV d'attribution de l'AG/);
  assert.match(String(s.raison), new RegExp(`PV de l'AG du 2030-05-15 lu \\(fait ${CLE}`));
  assert.equal(fin(r), `à fournir : statuts de la SCI (introuvables : ${RECH}), ${DECISION_PERTE}`);
  assert.deepEqual(s.perte_lue, { quote_part: -25000, date: '2030-05-15', fait: CLE });
  assert.equal(seg1(r), true);
  assert.equal(DECISION_PERTE, 'décision de l\'utilisateur sur une règle de quote-part de perte (aucune règle validée : chelsy-qp-sci-decision-ag ne couvre que le bénéfice)');
});

test('pv-sci3-2 : fait absent ou fichier changé : « lecture à deux du PV listé » MÊME si les statuts manquent, puis statuts et décision ; aucun perte_lue', () => {
  for (const pvSci of [[], [fait(PERTE, {})].map((f) => ({ ...f, cle: f.cle.replace(SHA, SHA2), valeur: { ...f.valeur, fichier: { ...f.valeur.fichier, empreinte: SHA2 } } }))]) {
    const r = q({ pvSci });
    assert.equal(r.od.length, 0); assert.equal(r.statuts[0].statut, 'a-prouver');
    assert.match(String(r.statuts[0].raison), /fait enregistré absent|fichier changé/);
    assert.equal(fin(r), `à fournir : lecture à deux du PV listé (fait pv-sci rangé), statuts de la SCI (introuvables : ${RECH}), ${DECISION_PERTE}`);
    assert.equal(r.statuts[0].perte_lue, undefined);
    assert.equal(seg1(r), true);
  }
  // statuts sans recherche écrite : texte actuel
  assert.equal(fin(q({ sci: sciCfg({ statuts: undefined }) })), `à fournir : statuts de la SCI, ${DECISION_PERTE}`);
});

test('pv-sci3-3 : pièges : autre exercice, AG hors exercice, signature non vue, SIREN, résultat ou quote-part de signe contraire, parts ou quote-part ≠ : refus nommé, aucun perte_lue, pas de demande de PV', () => {
  const pas = (/** @type {any} */ o, /** @type {RegExp} */ re) => {
    const r = q(o);
    assert.equal(r.od.length, 0); assert.equal(r.statuts[0].statut, 'a-prouver');
    assert.match(String(r.statuts[0].raison), re); assert.equal(r.statuts[0].perte_lue, undefined, String(re));
    assert.doesNotMatch(String(r.statuts[0].raison), /PV d'attribution de l'AG/);
    assert.match(fin(r), new RegExp(`${DECISION_PERTE.replace(/[()]/g, '\\$&')}$`));
  };
  pas({ pvSci: [fait({ ...PERTE, exercice_au: '2030-12-31' })] }, /exercice approuvé ≠ 2029/);
  pas({ pvSci: [fait({ ...PERTE, date_decision: '2031-01-10' })] }, /AG hors de l'exercice 2030/);
  pas({ sci: sciCfg({ pv: { 2029: [{ ...PV[2029][0], source: '' }] } }) }, /signature non vue/);
  pas({ sci: sciCfg({ pv: { 2029: [{ ...PV[2029][0], page: undefined }] } }) }, /signature non vue/);
  pas({ sci: sciCfg({ pv: { 2029: [{ ...PV[2029][0], date_vue: '2030-05-01' }] } }) }, /signature non vue/);
  pas({ sci: sciCfg({ pv: { 2029: [{ ...PV[2029][0], date_vue: '2031-07-01' }] } }) }, /signature non vue/);
  pas({ sci: sciCfg({ siren: '987654321' }) }, /SIREN/); // inventé
  pas({ pvSci: [fait({ resultat_net: 100000, quote_part: 25000 })] }, /résultat du PV ≠/); // PV en bénéfice, comptes en perte
  pas({ lu: lu({ parts: 24 }) }, /parts imprimées/);
  pas({ lu: lu({ parts_total: 101 }) }, /quote-part du PV ≠/);
  pas({ pvSci: [fait(PERTE, { texte_verifie: false })] }, /texte du PDF non vérifié/);
});

test('pv-sci3-4 : statuts lus plus tard : refus de la perte, décision de perte seule à fournir, perte_lue posé ; aucune écriture', () => {
  const r = q({ sci: sciCfg({ statuts: STATUTS_LUS }) });
  assert.equal(r.od.length, 0); assert.equal(r.statuts[0].statut, 'a-prouver'); assert.deepEqual(r.statuts[0].comptes, ['467030', '655000']);
  assert.match(String(r.statuts[0].raison), /perte : mise à la charge définitive/);
  assert.equal(fin(r), `à fournir : ${DECISION_PERTE}`);
  assert.deepEqual(r.statuts[0].perte_lue, { quote_part: -25000, date: '2030-05-15', fait: CLE });
});

test('pv-sci3-5 : bénéfice : jamais le segment de perte ni perte_lue ; raison inchangée (statuts manquants : statuts seuls) ; aucun PV listé en perte : raison inchangée', () => {
  const b = q({ lu: lu({ resultat_n1: 100000 }), pvSci: [fait({ resultat_net: 100000, quote_part: 25000 })], sci: sciCfg({ statuts: undefined }) }); // inventé
  assert.equal(b.statuts[0].raison, 'aucune écriture (sans PV d\'attribution lu et prouvé) : PV de l\'AG de la SCI : statuts de la SCI non lus, datés après la clôture, ou clause d\'attribution à la clôture non exclue ; à fournir : statuts de la SCI');
  assert.equal(b.statuts[0].perte_lue, undefined);
  const sansPv = q({ sci: sciCfg({ pv: undefined, statuts: undefined }) });
  assert.equal(fin(sansPv), 'à fournir : PV d\'attribution de l\'AG 2030 sur les comptes 2029, statuts de la SCI');
  assert.equal(sansPv.statuts[0].perte_lue, undefined);
});

test('pv-sci3-6 : lirePvSci : une seule fonction de lecture du fait, appelée par preuvePvSci (résultat rendu, lu une fois) ; un seul PV listé (unPvListe partagé)', () => {
  const e = { an: 2030, s: sciCfg({ statuts: STATUTS_LUS }), x: lu(), qp: -25000, pvSci: [fait()], entite: 'ENT', maintenant: MAINTENANT };
  const l = lirePvSci(e);
  assert.equal(l.ok, true); assert.equal(/** @type {any} */ (l).cle, CLE); assert.equal(/** @type {any} */ (l).valeurs.quote_part, -25000);
  const p = /** @type {any} */ (preuvePvSci({ ...e, fecN1: [], alternatives: {}, comptes: C }));
  assert.equal(p.ok, false); assert.deepEqual(p.lu, l);
  assert.deepEqual(unPvListe(sciCfg({ pv: undefined }), 2030), { raison: 'aucun PV sur les comptes 2029 listé en config' });
  assert.equal(/** @type {any} */ (unPvListe(sciCfg(), 2030)).c.sha256, SHA);
  const o = readFileSync(new URL('../compta/faits/od-fin.js', import.meta.url), 'utf8');
  assert.equal((o.match(/faitEnregistre\(/g) || []).length, 1, 'un seul appel du fait pv-sci');
  assert.equal((o.match(/plusieurs PV listés/g) || []).length, 1, 'contrôle « un seul PV listé » écrit une fois');
});

// --- comparaison : motif lu ---
const P = { quote_part: -25000, date: '2030-05-15', fait: CLE, cc: ['467030', '455030'], charge: '655000', statuts: 'introuvables' }; // inventé
const cfgC = { correspondance: { 655000: '661000', 467030: '455030' } };
const b = (/** @type {number} */ d, /** @type {number} */ c) => ({ debit: d, credit: c, solde: d - c, statut: 'prouve' });
const jC = (/** @type {any} */ bal = {}) => ({ balance: { 467030: b(0, 100000), ...bal }, ecritures: [] }); // inventé
const glC = (/** @type {any} */ t = {}) => ({ totaux: { 455030: b(0, 125000), 661000: b(25000, 0), ...t } }); // inventé
const AP = new Set(['467030', '455030', '655000', '661000']);
const sansMotif = (/** @type {any} */ r) => ({ ...r, lignes: r.lignes.map((/** @type {any} */ l) => { const { motif, ...z } = l; return z; }) });

test('pv-sci3-7 : motif lu posé sur la ligne du compte courant et sur la charge (correspondance) quand l\'écart vaut au centime la quote-part lue, signe compris ; tout le reste deepEqual', () => {
  const avant = comparer(jC(), glC(), cfgC, AP, { an: 2030 }), apres = comparer(jC(), glC(), cfgC, AP, { an: 2030, pertesLues: [P] });
  assert.deepEqual(sansMotif(apres), avant);
  const m = motifPerteLue(P);
  assert.equal(apres.lignes.find((/** @type {any} */ l) => l.gl === '455030').motif, m);
  assert.equal(apres.lignes.find((/** @type {any} */ l) => l.gl === '661000').motif, m);
  for (const l of apres.lignes) assert.equal(l.cause, 'a-prouver');
  assert.match(m, /PV de l'AG du 2030-05-15/); assert.ok(m.includes(CLE));
  assert.match(m, /non passée : règle de quote-part de perte non validée \(décision de l'utilisateur\) ; statuts introuvables$/);
  assert.doesNotMatch(motifPerteLue({ ...P, statuts: 'lus' }), /statuts/);
  assert.deepEqual(apres.lignes.map((/** @type {any} */ l) => 'motif' in l), [true, true]);
  for (const l of avant.lignes) assert.equal('motif' in l, false);
});

test('pv-sci3-8 : aucun motif : écart ≠ au centime, signe inverse, autre charge mêlée sur 661, cause autre que « a-prouver », perte_lue absente', () => {
  const motifs = (/** @type {any} */ r) => Object.fromEntries(r.lignes.map((/** @type {any} */ l) => [l.gl, l.motif || null]));
  const m = motifPerteLue(P);
  // compte courant : autre mouvement mêlé ; la charge garde son motif
  assert.deepEqual(motifs(comparer(jC(), glC({ 455030: b(0, 125001) }), cfgC, AP, { pertesLues: [P] })), { 455030: null, 661000: m });
  // signe inverse
  assert.deepEqual(motifs(comparer(jC(), glC({ 455030: b(0, 75000), 661000: b(0, 25000) }), cfgC, AP, { pertesLues: [P] })), { 455030: null, 661000: null });
  // autre charge d'intérêts dans 661 (appli et cabinet)
  assert.deepEqual(motifs(comparer(jC({ 661000: b(1000, 0) }), glC({ 661000: b(25000, 0) }), cfgC, AP, { pertesLues: [P] })), { 455030: m, 661000: null });
  // cause autre (comptes non « à prouver ») : aucun motif
  assert.deepEqual(motifs(comparer(jC(), glC(), cfgC, new Set(), { pertesLues: [P] })), { 455030: null, 661000: null });
  // sans perte lue
  assert.deepEqual(motifs(comparer(jC(), glC(), cfgC, AP, { pertesLues: [] })), { 455030: null, 661000: null });
  assert.deepEqual(motifs(comparer(jC(), glC(), cfgC, AP, null)), { 455030: null, 661000: null });
});

// --- journal : statut et motif branchés ---
const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face'];
const cfgJ = (/** @type {any} */ s = sciCfg()) => ({ attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: { b: '512000' }, journaux: { b: { code: 'BQ' } }, contreparties: {}, // inventé
  correspondance: { 655000: '661000', 467030: '455030' }, od: { sci: { produit: '761000', charge: '655000', rattachement: 'decision-ag', liste: [s] } } });
const runJ = (/** @type {any} */ o = {}) => journalEntite({ an: 2030, cfg: o.cfg || cfgJ(), classement: { colonnes: COL, compteurs: { lignes: 0 }, lignes: [] }, fec: [], releves: null, suivants: [], fiches: [], dat: null,
  gl: o.gl === undefined ? glC({ 455030: b(0, 25000) }) : o.gl, sci: { sci: [lu()], a_prouver: [] }, entite: 'ENT', pvSci: o.pvSci || [fait()], maintenant: MAINTENANT });

test('pv-sci3-9 : journal : statut « quote-part SCI » a-prouver avec perte_lue, aucune OD qp, motif lu sur les deux lignes ; fait absent : ni perte_lue ni motif, le reste identique', () => {
  const r = runJ(), sans = runJ({ pvSci: [] });
  const st = r.statuts.find((/** @type {any} */ s) => s.quoi === 'quote-part SCI s3');
  assert.equal(st.statut, 'a-prouver'); assert.deepEqual(st.comptes, ['467030', '655000']);
  assert.deepEqual(st.perte_lue, { quote_part: -25000, date: '2030-05-15', fait: CLE });
  assert.equal(r.journal.ecritures.filter((/** @type {any} */ e) => /^qp-/.test(String(e.source))).length, 0);
  const m = motifPerteLue({ ...P });
  assert.deepEqual(r.comparaison.lignes.filter((/** @type {any} */ l) => l.motif).map((/** @type {any} */ l) => [l.gl, l.cause, l.motif]), [['455030', 'a-prouver', m], ['661000', 'a-prouver', m]]);
  const stS = sans.statuts.find((/** @type {any} */ s) => s.quoi === 'quote-part SCI s3');
  assert.equal(stS.perte_lue, undefined); assert.equal(stS.statut, st.statut); assert.deepEqual(stS.comptes, st.comptes);
  assert.deepEqual(sansMotif(r.comparaison), sans.comparaison);
  assert.deepEqual(r.journal.ecritures, sans.journal.ecritures); assert.deepEqual(r.journal.balance, sans.journal.balance);
  assert.equal(sans.comparaison.lignes.some((/** @type {any} */ l) => 'motif' in l), false);
});

test('pv-sci3-10 : version journal-13 (journal-12 avant le lot FCI-78-br-releve-1) ; config Chelsy : sci-3 porte statuts { lus: false, recherche } et plus le commentaire « aucun PV listé »', () => {
  assert.equal(VERSION_JOURNAL, 'journal-14');
  const s = journalDe('CHELSY').od.sci;
  const s3 = s.liste.find((/** @type {any} */ x) => x.id === 'sci-3');
  assert.equal(s3.statuts.lus, false); assert.ok(typeof s3.statuts.recherche === 'string' && s3.statuts.recherche.length > 20);
  assert.doesNotMatch(s._source_rattachement, /aucun PV listé/);
});

// --- lot chelsy-pv-sci3-4 : RÈGLE UNIQUE (refus de pv-sci3-2 et pv-sci3-3) : 0 ou plusieurs PV listés → raison ENTIÈRE identique à HEAD
// (86ce5e62), octet pour octet, avec et sans statuts.recherche ; état au compteur de l'étape 38 inchangé. Attendus calculés en exécutant
// le code de HEAD sur ces mêmes entrées inventées (jamais à la main).
const L38 = { cases: [{ formulaire: '2033-A', case: '010' }, { formulaire: '2033-A', case: '012' }, { formulaire: '2033-A', case: '014' }, { formulaire: '2033-B', case: '210' }] };
const [A, B, C3, D] = L38.cases.map((x) => idCase(x.formulaire, x.case));
const etat38 = (/** @type {string} */ raison) => {
  const r = compterEtape38({ [A]: { statut: 'a-prouver', raison: `quote-part SCI s3 : ${raison}` }, [B]: { statut: 'juste' }, [C3]: { statut: 'juste' }, [D]: { statut: 'juste' } }, L38, {});
  return r.bloquantes_ids.includes(A) ? 'bloquante' : r.papiers.some((/** @type {any} */ p) => p.cases_en_attente.includes(A)) ? 'attente' : 'autre';
};
const DEBUT = 'aucune écriture (sans PV d\'attribution lu et prouvé) : PV de l\'AG de la SCI : ';
const AUCUN = `${DEBUT}aucun PV sur les comptes 2029 listé en config ; à fournir : PV d'attribution de l'AG 2030 sur les comptes 2029`;
const PLUSIEURS = `${DEBUT}plusieurs PV listés pour le même exercice : lequel fait foi n'est pas sourcé ; `;
const HEAD = { // rendu par le code de HEAD 86ce5e62 (quotesPartsLues, compterEtape38)
  '0-sans': [`${AUCUN}, statuts de la SCI`, 'attente'], '0-rech': [`${AUCUN}, statuts de la SCI`, 'attente'], '0-lus': [AUCUN, 'attente'],
  '2-sans': [`${PLUSIEURS}à fournir : statuts de la SCI`, 'bloquante'], '2-rech': [`${PLUSIEURS}à fournir : statuts de la SCI`, 'bloquante'],
  '2-lus': [`${PLUSIEURS}pièces fournies : lever le contrôle nommé ci-dessus`, 'bloquante']
};

test('pv-sci3-12 : perte, 0 ou 2 PV listés, avec et sans statuts.recherche (et statuts lus) : raison entière identique à HEAD, état au compteur 38 inchangé (« en attente » pour 0 PV), aucun perte_lue, aucune écriture', () => {
  const DEUX = { 2029: [PV[2029][0], { ...PV[2029][0], sha256: SHA2 }] };
  for (const [n, pv] of /** @type {[string, any][]} */ ([['0', undefined], ['0', {}], ['0', { 2029: [] }], ['2', DEUX]])) {
    for (const [k, st] of /** @type {[string, any][]} */ ([['sans', undefined], ['rech', STATUTS_ABSENTS], ['lus', STATUTS_LUS]])) {
      const r = q({ sci: sciCfg({ pv, statuts: st }) });
      const [raison, etat] = HEAD[/** @type {keyof typeof HEAD} */ (`${n}-${k}`)];
      assert.equal(r.statuts[0].raison, raison, `${n} PV, statuts ${k}`);
      assert.equal(etat38(r.statuts[0].raison), etat, `${n} PV, statuts ${k}`);
      assert.equal(r.od.length, 0); assert.equal(r.statuts[0].statut, 'a-prouver'); assert.deepEqual(r.statuts[0].comptes, ['467030', '655000']);
      assert.equal('perte_lue' in r.statuts[0], false);
    }
  }
});

test('pv-sci3-13 : un seul PV listé (cas réel sci-3) : la case passe à « bloquante » pour la seule décision de perte ; sans le segment de décision elle serait en attente', () => {
  const r = q();
  assert.equal(etat38(r.statuts[0].raison), 'bloquante');
});

test('pv-sci3-14 : option de rattachement absente : raison identique à HEAD même avec un PV listé et statuts.recherche (aucun texte nouveau, aucune lecture)', () => {
  const r = quotesPartsLues({ an: 2030, comptes: C, sci: [sciCfg()], jeu: { sci: [lu()], a_prouver: [] }, rattachement: null, pvSci: [fait()], entite: 'ENT', fecN1: [], alternatives: {}, raisonCompte: {}, maintenant: MAINTENANT });
  assert.deepEqual(r.statuts, [{ sci: 's3', statut: 'a-prouver', raison: 'aucune écriture (sans PV d\'attribution lu et prouvé) : exercice de rattachement à prouver : décision d\'attribution non lue (option de rattachement par PV absente en config) ; à fournir : statuts de la SCI', comptes: ['467030', '655000'] }]);
});

test('pv-sci3-15 : deux faits pv-sci pour deux empreintes, un seul PV listé (avis M2) : aucun contrôle nouveau, seul le fait de l\'empreinte listée compte (résultat identique à un seul fait)', () => {
  const autre = (() => { const f = fait(); return { ...f, cle: f.cle.replace(SHA, SHA2), valeur: { ...f.valeur, fichier: { ...f.valeur.fichier, empreinte: SHA2 } } }; })();
  assert.deepEqual(q({ pvSci: [fait(), autre] }), q());
  assert.deepEqual(q({ pvSci: [autre, fait()] }), q());
});

test('pv-sci3-16 : quotesPartsLues réutilise la lecture de preuvePvSci et n\'appelle lirePvSci qu\'après unPvListe (gabarit du code)', () => {
  const o = readFileSync(new URL('../compta/faits/od-fin.js', import.meta.url), 'utf8');
  const corps = o.slice(o.indexOf('export function quotesPartsLues'), o.indexOf('/** lot chelsy-pv-sci3-4 : ce qui manque'));
  assert.equal((corps.match(/lirePvSci\(/g) || []).length, 1, 'un seul appel de lirePvSci dans quotesPartsLues');
  assert.match(corps, /\(p\)\.lu/, 'résultat (lu) de preuvePvSci réutilisé');
  assert.match(corps, /!unPvListe\(s, an\)\.raison[^\n]*lirePvSci\(/, 'lirePvSci seulement si unPvListe passe');
});

test('pv-sci3-11 : config Chelsy : PV de sci-3 listé pour les comptes N-1 (un seul), même forme que les PV de sci-1 et sci-2 (empreinte, page, date vue, source, réserve citant les deux contradictions) ; commentaire « à lister » retiré', () => {
  const s = journalDe('CHELSY').od.sci;
  const pv = (/** @type {string} */ id) => s.liste.find((/** @type {any} */ x) => x.id === id).pv;
  const p3 = pv('sci-3'), p1 = pv('sci-1');
  assert.deepEqual(Object.keys(p3), Object.keys(p1));
  const an = Object.keys(p1)[0];
  assert.equal(p3[an].length, 1);
  const e = p3[an][0];
  assert.deepEqual(Object.keys(e), Object.keys(p1[an][0]));
  assert.match(e.sha256, /^[0-9a-f]{64}$/); assert.ok(Number.isInteger(e.page) && e.page > 0); assert.match(e.date_vue, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(e.source, /vu à l'image/); assert.match(e.reserve, /portée au crédit/); assert.match(e.reserve, /non rémunéré/);
  assert.ok(!s.liste.slice(0, 2).some((/** @type {any} */ x) => x.pv[an][0].sha256 === e.sha256));
  assert.deepEqual(Object.keys(unPvListe(s.liste.find((/** @type {any} */ x) => x.id === 'sci-3'), Number(an) + 1)), ['c']);
  assert.doesNotMatch(s._source_rattachement, /à lister sous pv/);
});
