// Lot FCI-34-471-2 (28/12/2026, fiche docs/lancements/LOT-FCI-34-471-2.json, avis avant code « pro », M1 à M4, F1 à F3) : compte
// d'attente 471000 de la prévoyance. (a) attestation d'un contrat commencé en cours d'année lue (période imprimée partielle, forme
// rangée) ; (b) famille 4 : appariement ligne à ligne échéance ↔ prélèvement pour la SEULE forme « attestation » (mois lu sur toutes
// les occurrences « n° + année + mois », montant au centime, candidate unique), document porté par la preuve d'une ligne à prouver ;
// (c) journal : compte de la nature lue pour une ligne reliée ou à prouver d'un contrat lu, cause posée sur les autres créances ;
// conditions des art. 62 et 39-1-1° (décision de rémunération, 2042) : cases du résultat fiscal et de l'IS à prouver tant que ces deux
// faits ne sont pas lus. Chaque test a sa panne (règle contraire → le test échoue) et ses jumeaux. Données INVENTÉES (aucun n°,
// montant ni nom réel).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lireReleveAssureur, faitsReleveAssureur, lectureAssureur, VERSION_ASSUREUR } from '../compta/faits/releve-assureur.js';
import { jugerBanqueEntite, reglesDe, PAR_TOTAL_CONTRAT, raisonFamille, VERSION_BANQUE_ENTITE, RAISONS_ECHEANCE } from '../compta/faits/banque-entite.js';
import { LECTEURS, entreeDe } from '../api/_compta_faits_documents.js';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { VERSION_INVENTAIRE } from '../compta/faits/inventaire-entite.js';
import { controlerConfigJournal, journalDe, VERSION_JOURNAL } from '../compta/faits/journal.js';
import { casesEntite, VERSION_LIASSE_ENTITE } from '../compta/faits/liasse-entite.js';
import { LIASSE_IS } from '../api/_config.js';

const sha = (/** @type {string} */ t) => createHash('sha256').update(t).digest('hex');
const AN = 2025;

// ---------- (a) lecteur ----------
const MA = '1 000.00'; // inventé
/** attestation inventée : période imprimée, échéances datées (jj/mm), total */
const attestation = ({ du = '01/08/2025', au = '31/12/2025', mois = ['08', '09', '10'], total = '3 000.00', // inventé
  jour = '01', annee = '2025', type = 'prévoyance' } = {}) => `
             versées sur votre contrat de ${type} n°AN000000000022 souscrit par une association
             Voici les échéances réglées sur la période du ${du} au ${au}.
${mois.map((m) => `             ${jour}/${m}/${annee}                                       ${MA} euros`).join('\n')}
             TOTAL                                            ${total} euros
xfidmp00-140126V1.4-AN000000000022
`; // inventé
const releve = () => `
                                        VOTRE CONTRAT DE RETRAITE
                                        Numéro RA 000000000011
                                        LE TOTAL DES VERSEMENTS BRUTS* EFFECTUÉS EN 2025 S’ÉLÈVE À 20,00 €
   ART 154 BIS DU CGI                 VERSEMENT                     05/01/2025                            10,00 €
                                      VERSEMENT TOTAL               05/02/2025                            10,00 €
`; // inventé
const paiement = () => 'ATTESTATION DE PAIEMENT DE COTISATION\nAdhésion\n000000000000333\nTotal de(s) cotisation(s) de l\'année : 20,00 €\n01/01/2025 10,00 €\n01/02/2025 10,00 €\n'; // inventé

test('471-2-1 : attestation d\'un contrat commencé en cours d\'année lue ; période et forme rangées ; panne : période 01/01 seule', () => {
  const r = lireReleveAssureur(attestation());
  assert.deepEqual(r.aProuver, []);
  assert.equal(r.annee, '2025'); assert.equal(r.forme, 'attestation'); assert.equal(r.du, '2025-08-01'); assert.equal(r.au, '2025-12-31');
  assert.equal(r.nature, 'prevoyance');
  const t = attestation(), f = faitsReleveAssureur({ texte: t, octetsSha: sha(t), nom: 'n', id: 'i' });
  const l = lectureAssureur(f.faits);
  assert.equal(l.forme, 'attestation'); assert.equal(l.du, '2025-08-01'); assert.equal(l.au, '2025-12-31'); assert.equal(l.annee, '2025');
  assert.deepEqual(l.versements.map((v) => v.date), ['2025-08-01', '2025-09-01', '2025-10-01']);
  // jumeau : période entière, toujours lue
  const e = lireReleveAssureur(attestation({ du: '01/01/2025' }));
  assert.deepEqual(e.aProuver, []); assert.equal(e.du, '2025-01-01');
  // api : couvre et clé valent pour une période partielle (lu.annee === an, cle = contrat)
  const L = LECTEURS['releve-assureur'];
  assert.equal(L.couvre(l, AN), true); assert.equal(L.annee(l, AN), '2025'); assert.equal(L.cle(l), 'AN000000000022');
  assert.equal(VERSION_ASSUREUR, 'releve-assureur-v4');
});

test('471-2-2 : pièges du lecteur : versement avant la période, somme ≠ total, période qui ne finit pas au 31/12, deux années', () => {
  assert.match(lireReleveAssureur(attestation({ mois: ['07', '09', '10'] })).aProuver.join(), /versement daté hors de la période imprimée/);
  assert.match(lireReleveAssureur(attestation({ total: '2 000.00' })).aProuver.join(), /somme des versements différente du total/); // inventé
  assert.match(lireReleveAssureur(attestation({ au: '30/11/2025' })).aProuver.join(), /période imprimée qui ne finit pas au 31\/12/);
  assert.match(lireReleveAssureur(attestation({ au: '31/12/2026' })).aProuver.join(), /période imprimée sur deux années/);
  assert.match(lireReleveAssureur(attestation({ du: '01/08/2025', au: '31/12/2025', mois: ['08', '09', '10'], annee: '2026' })).aProuver.join(), /versement daté hors de la période imprimée/);
  // jumeau cohérent : lue
  assert.deepEqual(lireReleveAssureur(attestation()).aProuver, []);
});

test('471-2-3 : forme lue pour les trois formes ; fait d\'une ancienne version sans forme = null', () => {
  assert.equal(lireReleveAssureur(releve()).forme, 'releve');
  assert.equal(lireReleveAssureur(paiement()).forme, 'paiement');
  const t = releve(), f = faitsReleveAssureur({ texte: t, octetsSha: sha(t), nom: 'n', id: 'i' });
  assert.equal(lectureAssureur(f.faits).forme, 'releve'); assert.equal(lectureAssureur(f.faits).du, '2025-01-01');
  const vieux = f.faits.map(([k, v]) => [k, v.champs.etiquette === 'total' ? { ...v, champs: { etiquette: 'total' } } : v]);
  assert.equal(lectureAssureur(vieux).forme, null); assert.equal(lectureAssureur(vieux).du, '2025-01-01');
});

test('471-2-4 : règle du jeu documents de l\'entrée assureur : période partielle dite (F3)', () => {
  const e = entreeDe('FCI', 'assureur');
  assert.match(String(e.regle), /période imprimée/); assert.match(String(e.regle), /31\/12/);
  assert.match(String(e.regle), /commencé en cours d.année/);
});

// ---------- (b) classement famille 4 ----------
const CFG = reglesDe('FCI');
const N = 'AN000000000022'; // inventé
const L = (/** @type {string} */ id, /** @type {string} */ date, /** @type {number} */ montant, /** @type {string} */ libelle) => ({ id, compte: 'fci-ca-courant', date, montant, libelle });
/** prélèvement inventé : référence d'échéance « n° + année + mois + 019 », référence de mandat « n° + autre suite » */
const PR = (/** @type {string} */ id, /** @type {string} */ mm, montant = -100000, mandat = `++${N}2012`) => L(id, `2025-${mm}-06`, montant, `06.${mm} Prlv La Mondiale | La MONDIALE/${N}2025${mm}019 | 1/${mandat}`); // inventé
const ech = (/** @type {string[]} */ mois, montant = 100000) => mois.map((m, k) => ({ cle: `fait:e${m}:${k}`, date: `2025-${m}-01`, montant })); // inventé
const DOC = (/** @type {string[]} */ mois, o = {}) => ({ doc: 'doc:a1', lecture: { contrat: N, annee: '2025', forme: 'attestation', nature: 'prevoyance', total: { cle: 'fait:t', montant: 100000 * mois.length }, versements: ech(mois), ...o } }); // inventé
const ASS = (/** @type {any[]} */ docs) => ({ id: 'assureur', lecteur: 'releve-assureur', compte: 'fci-ca-courant', familles: [4], doc: null, lecture: null, docs });
const juge = (/** @type {any[]} */ lignes, /** @type {any[]} */ annuels) => Object.fromEntries(jugerBanqueEntite({ an: AN, lignes, cfg: CFG, annuels }).lignes.map((l) => [l.id, l]));
const SEPT = ['01', '02', '03', '04', '05', '06', '07'];

test('471-2-5 : sept échéances, huit prélèvements : sept reliés un à un, août à prouver avec le document dans la preuve ; panne : règle par total (tout à prouver)', () => {
  const s = juge([...SEPT, '08'].map((m) => PR(`p${m}`, m)), [ASS([DOC(SEPT)])]);
  for (const m of SEPT) {
    assert.equal(s[`p${m}`].statut, 'reliee', m);
    assert.equal(s[`p${m}`].preuve, `echeance fait:e${m}:${SEPT.indexOf(m)} doc:a1`);
    assert.notEqual(s[`p${m}`].raison, PAR_TOTAL_CONTRAT);
  }
  assert.equal(s.p08.statut, 'a-prouver');
  assert.equal(s.p08.raison, RAISONS_ECHEANCE.aucune);
  assert.equal(s.p08.preuve, 'contrat-lu assureur|doc:a1 doc:a1', 'M2 : le document est porté par la preuve d\'une ligne à prouver');
  // jumeau : l'échéance d'août imprimée → les huit reliées
  const j = juge([...SEPT, '08'].map((m) => PR(`p${m}`, m)), [ASS([DOC([...SEPT, '08'])])]);
  assert.ok(Object.values(j).every((l) => l.statut === 'reliee'));
});

test('471-2-6 : mois de l\'échéance lu sur TOUTES les occurrences « n° + année + mois » ; autre année ignorée ; aucune occurrence', () => {
  const D = [ASS([DOC(['08', '09', '10', '11', '12'])])];
  // deux occurrences, même mois → reliée
  assert.equal(juge([PR('a', '09', -100000, `NW${N}202509091`)], D).a.statut, 'reliee');
  // deux occurrences, mois différents → à prouver « ambigu », montant égal ou différent
  const amb = juge([PR('b', '11', -100000, `NW${N}202509091`), PR('c', '12', -40000, `NW${N}202509091`)], D);
  assert.equal(amb.b.statut, 'a-prouver'); assert.equal(amb.b.raison, RAISONS_ECHEANCE.ambigu);
  assert.equal(amb.c.statut, 'a-prouver'); assert.equal(amb.c.raison, `${RAISONS_ECHEANCE.ambigu} ; ${RAISONS_ECHEANCE.montant}`);
  assert.equal(amb.b.preuve, 'contrat-lu assureur|doc:a1 doc:a1');
  // occurrence suivie d'une autre année : ne compte pas → reliée par la seule référence d'échéance
  assert.equal(juge([PR('d', '10', -100000, `NW${N}2012091`)], D).d.statut, 'reliee');
  // aucune occurrence n° + année + mois : n° reconnu (suivi d'un non-chiffre), jamais reliée
  const x = juge([L('e', '2025-10-06', -100000, `06.10 Prlv La Mondiale | ${N} | REF`)], D).e;
  assert.equal(x.statut, 'a-prouver'); assert.equal(x.raison, RAISONS_ECHEANCE.sansMois); assert.equal(x.preuve, 'contrat-lu assureur|doc:a1 doc:a1');
});

test('471-2-7 : montant différent de l\'échéance du mois ; deux lignes pour une échéance ; deux échéances pour deux lignes', () => {
  const D = [ASS([DOC(['09'])])];
  const m = juge([PR('a', '09', -40000)], D).a;
  assert.equal(m.statut, 'a-prouver'); assert.equal(m.raison, RAISONS_ECHEANCE.montant);
  const deux = juge([PR('a', '09'), { ...PR('b', '09'), date: '2025-09-20' }], D);
  assert.equal(deux.a.statut, 'a-prouver'); assert.equal(deux.b.statut, 'a-prouver'); assert.equal(deux.a.raison, RAISONS_ECHEANCE.deux);
  // jumeau : deux échéances du même mois et du même montant imprimées → reliées une à une (deux clés différentes)
  const D2 = [ASS([{ doc: 'doc:a1', lecture: { contrat: N, annee: '2025', forme: 'attestation', nature: 'prevoyance', total: { cle: 't', montant: 200000 }, versements: [{ cle: 'fait:x1', date: '2025-09-01', montant: 100000 }, { cle: 'fait:x2', date: '2025-09-15', montant: 100000 }] } }])];
  const j = juge([PR('a', '09'), { ...PR('b', '09'), date: '2025-09-20' }], D2);
  assert.equal(j.a.statut, 'reliee'); assert.equal(j.b.statut, 'reliee');
  assert.notEqual(j.a.preuve, j.b.preuve);
});

test('471-2-8 : n° abîmé (lettre O pour un zéro) → aucun contrat ; deux n° lus en base ; même n° répété → un seul contrat', () => {
  const D = [ASS([DOC(['09'])])];
  const abime = juge([L('a', '2025-09-06', -100000, `06.09 Prlv La Mondiale | La MONDIALE/AN0O0000000022202509019`)], D).a; // inventé
  assert.equal(abime.statut, 'a-prouver'); assert.equal(abime.raison, raisonFamille(4, CFG, AN)); assert.equal(abime.preuve, null);
  assert.equal(juge([PR('a', '09')], D).a.statut, 'reliee', 'jumeau non abîmé');
  const autre = { doc: 'doc:b2', lecture: { contrat: 'RA000000000011', annee: '2025', forme: 'releve', nature: 'retraite', total: { cle: 't2', montant: 1 }, versements: [] } }; // inventé
  const deux = juge([PR('a', '09', -100000, `++RA0000000000112025091`)], [ASS([DOC(['09']), autre])]).a;
  assert.equal(deux.statut, 'a-prouver'); assert.match(deux.raison, /plusieurs n° de contrat/);
  assert.equal(juge([PR('a', '09', -100000, `++${N}2025091`)], D).a.statut, 'reliee', 'jumeau : même n° répété');
});

test('471-2-9 : crédit d\'un contrat en attestation : jamais apparié ; jumeau : même montant au débit relié', () => {
  const D = [ASS([DOC(['09'])])];
  const c = juge([PR('a', '09', 100000)], D).a;
  assert.equal(c.statut, 'a-prouver'); assert.equal(c.raison, RAISONS_ECHEANCE.remboursement);
  assert.equal(juge([PR('a', '09', -100000)], D).a.statut, 'reliee');
});

test('471-2-10 : M1 : relevé annuel (forme « releve ») et attestation de paiement : ancienne règle par total, crédit compris, sans régression', () => {
  const RA = 'RA000000000011'; // inventé
  const rel = { doc: 'doc:r1', lecture: { contrat: RA, annee: '2025', forme: 'releve', nature: 'retraite', total: { cle: 'fait:t1', montant: 2500 }, versements: [{ cle: 'v1', date: '2025-06-05', montant: 1500 }, { cle: 'v2', date: '2025-06-05', montant: 1500 }] } }; // inventé
  const lig = [L('r1', '2025-01-06', -1500, `Prlv La Mondiale | La MONDIALE/${RA}2025010191`), L('r2', '2025-02-06', -1500, `Prlv La Mondiale | La MONDIALE/${RA}2025020191`), L('r3', '2025-08-19', 500, `Virement La Mondiale Retraite | TROP-PERCUS${RA}-1`)]; // inventé
  const s = juge(lig, [ASS([rel])]);
  for (const k of ['r1', 'r2', 'r3']) { assert.equal(s[k].statut, 'reliee', k); assert.equal(s[k].raison, PAR_TOTAL_CONTRAT); assert.equal(s[k].preuve, 'total-annuel assureur|doc:r1 doc:r1'); }
  // panne de forme : le même document lu en « attestation » ne relierait pas le crédit ni les lignes sans échéance du mois
  const att = juge(lig, [ASS([{ ...rel, lecture: { ...rel.lecture, forme: 'attestation' } }])]);
  assert.equal(att.r3.statut, 'a-prouver');
  // forme non lue (ancienne version) : ancienne règle
  const nul = juge(lig, [ASS([{ ...rel, lecture: { ...rel.lecture, forme: null } }])]);
  assert.ok(['r1', 'r2', 'r3'].every((k) => nul[k].statut === 'reliee'));
  // jumeau : somme différente → tout le groupe à prouver comme aujourd'hui, document porté par la preuve (M2)
  const plus = juge([...lig, L('r4', '2025-03-06', -1500, `Prlv La Mondiale | La MONDIALE/${RA}2025030191`)], [ASS([rel])]);
  assert.ok(Object.values(plus).every((l) => l.statut === 'a-prouver' && /somme des lignes du contrat différente du total/.test(l.raison)));
  assert.equal(plus.r1.preuve, 'contrat-lu assureur|doc:r1 doc:r1');
  // attestation de paiement (n° d'adhésion après « CONTRAT ») : ancienne règle par total
  const pay = { doc: 'doc:p1', lecture: { contrat: '000000000000333', annee: '2025', forme: 'paiement', nature: null, total: { cle: 'tp', montant: 2000 }, versements: [{ cle: 'w1', date: '2025-01-01', montant: 1000 }, { cle: 'w2', date: '2025-02-01', montant: 1000 }] } }; // inventé
  const p = juge([L('x1', '2025-01-03', -1000, 'Prlv AXA France Vie SA | I1-CONTRAT000000000000333AX1'), L('x2', '2025-02-03', -1000, 'Prlv AXA France Vie SA | I2-CONTRAT000000000000333AX1')], [ASS([pay])]); // inventé
  assert.equal(p.x1.statut, 'reliee'); assert.equal(p.x1.raison, PAR_TOTAL_CONTRAT);
  assert.equal(VERSION_BANQUE_ENTITE, 'banque-entite-18');
});

// ---------- (c) journal ----------
const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face', 'preuve'];
const DP = `doc:${'2'.repeat(64)}:${VERSION_ASSUREUR}`, DR = `doc:${'1'.repeat(64)}:${VERSION_ASSUREUR}`, DN = `doc:${'3'.repeat(64)}:${VERSION_ASSUREUR}`;
const REM = { natures: ['prevoyance'], raison: 'conditions de déduction non lues (inventé)', cases: ['2033-B|316', '2033-B|352', '2033-B|354', '2033-B|370', '2033-B|372', '2033-B|306', '2065|C1-normal', '2065|C1-15', '2065|C1-deficit'] };
const T = { regles: ['pr'], noms: { 'NOM RETRAITE': '646001' }, natures: { retraite: '646001', prevoyance: '646002' }, creances: ['467000'] };
const BASE = { attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: { b: '512001' }, journaux: { b: { code: 'BQ1' } }, contreparties: { pr: '471000' }, compte_libelle: [T], remuneration_gerant: REM };
const lig = (/** @type {string} */ id, /** @type {string} */ lib, /** @type {string} */ statut, /** @type {string | null} */ preuve, montant = -1000) => [id, 'b', '2030-01-05', montant, lib, 'pr', 'piece', 4, statut, statut === 'reliee' ? 'reliée' : 'aucune échéance du mois sur le document', null, preuve];
const run = (/** @type {any[]} */ lignes, cfg = BASE, plus = {}) => journalEntite({ an: 2030, cfg, classement: { colonnes: COL, compteurs: { lignes: lignes.length }, lignes }, fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: null, assureurs: { [DP]: 'prevoyance', [DR]: 'retraite', [DN]: null }, ...plus });
const jambe = (/** @type {any} */ r, /** @type {string} */ id) => r.journal.ecritures.find((/** @type {any} */ x) => String(x.source) === id).lignes.find((/** @type {any} */ y) => y.compte !== '512001');
const COND = (/** @type {any} */ r) => r.statuts.filter((/** @type {any} */ s) => Array.isArray(s.cases));

test('471-2-11 : ligne reliée par échéance → compte de la nature ; ligne à prouver d\'un contrat lu → compte de la nature, à prouver, cause sur les autres créances', () => {
  const r = run([lig('a', 'Prlv ASSUREUR', 'reliee', `echeance fait:e1 ${DP}`), lig('b', 'Prlv ASSUREUR', 'a-prouver', `contrat-lu assureur|${DP} ${DP}`)]);
  assert.equal(jambe(r, 'a').compte, '646002'); assert.ok(['prouve', 'reliee'].includes(jambe(r, 'a').statut));
  const b = jambe(r, 'b'); assert.equal(b.compte, '646002'); assert.equal(b.statut, 'a-prouver');
  const st = r.statuts.find((/** @type {any} */ s) => String(s.quoi).includes('b') && Array.isArray(s.comptes) && s.comptes.includes('467000'));
  assert.ok(st, 'statut de la ligne à prouver avec les autres créances'); assert.deepEqual(st.comptes, ['646002', '467000']); assert.equal(st.statut, 'a-prouver');
  // panne : preuve sans « contrat-lu » (ancien classement) → attente, aucun statut de créance
  const v = run([lig('b', 'Prlv ASSUREUR', 'a-prouver', `total-annuel assureur|${DP}`)]);
  assert.equal(jambe(v, 'b').compte, '471000');
  assert.ok(!v.statuts.some((/** @type {any} */ s) => (s.comptes || []).includes('467000')));
});

test('471-2-12 : nature null ou absente → 471000 « nature du contrat non lue » ; sans n° : nom imprimé sinon 471000 (F2)', () => {
  const r = run([lig('a', 'Prlv ASSUREUR', 'reliee', `echeance fait:e1 ${DN}`)]);
  assert.equal(jambe(r, 'a').compte, '471000');
  assert.match(r.journal.controles.a_prouver.map((/** @type {any} */ x) => x.raison).join(), /nature du contrat non lue/);
  assert.equal(jambe(run([lig('a', 'Prlv ASSUREUR', 'reliee', `echeance fait:e1 ${DP}`)]), 'a').compte, '646002', 'jumeau : nature « prévoyance » lue');
  assert.equal(jambe(run([lig('a', 'Prlv NOM RETRAITE', 'a-prouver', null)]), 'a').compte, '646001', 'sans n° : compte du nom imprimé');
  assert.equal(jambe(run([lig('a', 'Vir vers ASSUREUR', 'a-prouver', null)]), 'a').compte, '471000', 'sans n° ni nom : 471000');
});

test('471-2-13 : M3 : conditions art. 62 et 39-1-1° : statut à cases tant que les deux faits ne sont pas lus ; drapeau ou valeur sans clé ignorés', () => {
  const lignes = [lig('a', 'Prlv ASSUREUR', 'reliee', `echeance fait:e1 ${DP}`)];
  const c = COND(run(lignes));
  assert.equal(c.length, 1); assert.deepEqual(c[0].cases, REM.cases); assert.equal(c[0].statut, 'a-prouver');
  assert.equal(COND(run(lignes, BASE, { remuneration: { decision: true, declaration: 'oui' } })).length, 1, 'drapeau sans clé de fait : ignoré');
  assert.equal(COND(run(lignes, BASE, { remuneration: { decision: 'fait:jur:x:o1:v', declaration: null } })).length, 1, 'une seule pièce lue');
  assert.equal(COND(run(lignes, BASE, { remuneration: { decision: 'fait:jur:x:o1:v', declaration: 'fait:d2042:y:o1:v' } })).length, 0, 'jumeau : deux faits lus');
  // aucune ligne au compte de prévoyance (retraite seule) : pas de statut
  assert.equal(COND(run([lig('a', 'Prlv ASSUREUR', 'reliee', `echeance fait:e1 ${DR}`)])).length, 0);
  // ligne à prouver au compte de prévoyance : statut aussi
  assert.equal(COND(run([lig('b', 'Prlv ASSUREUR', 'a-prouver', `contrat-lu assureur|${DP} ${DP}`)])).length, 1);
});

test('471-2-14 : config : creances et remuneration_gerant validées ; config réelle FCI valide ; leve_attente réécrite (F1) ; version du journal', () => {
  assert.deepEqual(controlerConfigJournal(BASE), []);
  assert.ok(controlerConfigJournal({ ...BASE, compte_libelle: [{ ...T, creances: ['46x'] }] }).some((e) => /creances/.test(e)));
  assert.ok(controlerConfigJournal({ ...BASE, compte_libelle: [{ ...T, natures: { sante: '646001' } }] }).some((e) => /natures/.test(e)));
  assert.ok(controlerConfigJournal({ ...BASE, remuneration_gerant: { ...REM, cases: ['2033-B|999999'] } }).some((e) => /remuneration_gerant/.test(e)));
  assert.ok(controlerConfigJournal({ ...BASE, remuneration_gerant: { ...REM, natures: ['sante'] } }).some((e) => /remuneration_gerant/.test(e)));
  const f = journalDe('FCI');
  assert.deepEqual(controlerConfigJournal(f), [], 'config réelle de FCI valide');
  const pr = f.compte_libelle.find((/** @type {any} */ x) => x.regles.includes('fci-prevoyance'));
  assert.ok(pr.creances.length && pr.creances.every((/** @type {string} */ n) => /^4/.test(n)));
  assert.ok(f.remuneration_gerant.cases.includes('2033-B|316') && f.remuneration_gerant.cases.includes('2065|C1-normal'));
  // lot FCI-34-attente-cg-1 : texte unique remplacé par une entrée par ligne (exercice, règle, cas, papier) ; aucune règle « à valider », aucun « ; »
  assert.ok(Array.isArray(f.leve_attente['471000']) && f.leve_attente['471000'].every((/** @type {any} */ x) => !/à valider/.test(x.papier) && !/;/.test(x.papier)));
  assert.equal(VERSION_JOURNAL, 'journal-12');
});

// ---------- liasse ----------
const b = (/** @type {number} */ debit, /** @type {number} */ credit, statut = 'prouve') => ({ debit, credit, solde: debit - credit, statut });
const CFGL = { comptes: { 'banque-x': '512000' }, comptes_a_prouver: {}, alternatives: {} };
const jl = (/** @type {any} */ o = {}) => ({
  balance: { '101300': b(0, 150000), '512000': b(210000, 0), '706000': b(0, 90000), '646002': b(30000, 0), ...(o.balance || {}) }, // inventé
  statuts: o.statuts || [], ecritures: [{ origine: 'ouverture', lignes: [{ compte: '101300', aux: null, debit: 0, credit: 150000 }, { compte: '512000', aux: null, debit: 150000, credit: 0 }] }], // inventé
  controles: { ok: true, a_prouver: o.a_prouver || [], soldes_banque: [{ compte: 'banque-x', num: '512000', date: `${AN}-12-31`, egal: true }] },
});
const liasse = (/** @type {any} */ j) => casesEntite({ an: AN, cfg: CFGL, journal: j, liasse: null, regles: LIASSE_IS });
const raisons = (/** @type {any} */ r, /** @type {string} */ id) => JSON.stringify(r.cases[id]);

test('471-2-15 : liasse : statut à cases → chaque case nommée et ses totaux portent la cause, jamais globale ; case inconnue → globale ; statut de créances → 072', () => {
  const cond = { quoi: 'conditions de déduction de la prévoyance du gérant (CGI art. 62 et 39-1-1°)', statut: 'a-prouver', raison: 'décision et 2042 non lues (inventé)', cases: REM.cases };
  const sans = liasse(jl());
  assert.ok(!/2042 non lues/.test(raisons(sans, '2033-B|352')), 'panne de référence : sans le statut, aucune cause');
  const r = liasse(jl({ statuts: [cond] }));
  assert.equal(r.causes_globales.filter((/** @type {string} */ x) => /conditions de déduction/.test(x)).length, 0, 'jamais globale');
  for (const id of [...REM.cases, '2033-B|310', '2033-A|136']) { assert.equal(r.cases[id].statut, 'a-prouver', id); }
  for (const id of REM.cases) assert.match(raisons(r, id), /2042 non lues/, id);
  assert.match(raisons(r, '2033-B|310'), /dépend de 2033-B\|306 à prouver/, 'total qui dépend de 306');
  assert.ok(!/balance déséquilibrée/.test(raisons(sans, '2033-B|310')), 'jeu de test équilibré');
  const inc = liasse(jl({ statuts: [{ ...cond, cases: ['2033-B|999999'] }] }));
  assert.ok(inc.causes_globales.some((/** @type {string} */ x) => /conditions de déduction/.test(x) && /999999/.test(x)));
  const cr = liasse(jl({ statuts: [{ quoi: 'ligne de banque b', statut: 'a-prouver', raison: 'trop-perçu possible (inventé)', comptes: ['646002', '467000'] }] }));
  assert.match(raisons(cr, '2033-A|072'), /trop-perçu possible/);
  assert.ok(!/trop-perçu possible/.test(raisons(liasse(jl()), '2033-A|072')), 'panne : sans statut, 072 sans cette cause');
  assert.equal(VERSION_LIASSE_ENTITE, 'liasse-entite-44');
});

test('471-2-16 : compte d\'attente : ligne restante au 471000 → cause globale qui reste, avec la pièce qui la lève (F1)', () => {
  const r = liasse(jl({ balance: { '471000': b(5000, 0, 'a-prouver'), '512000': b(210000, 5000) }, a_prouver: [{ compte: '471000', raison: 'aucun nom de tiers' }] }));
  assert.ok(r.causes_globales.some((/** @type {string} */ x) => /^compte d'attente 471000/.test(x)));
  assert.ok(Object.values(r.cases).every((/** @type {any} */ c) => c.statut !== 'juste'));
});

test('471-2-17 : (k) OD de réintégration du cabinet sans pièce : statut à prouver avec ses comptes (mécanisme existant) ; virements sans n° et « solde dette » restent au 471000', () => {
  const od = { journal: 'OD', piece: 'R', date: '2030-12-31', statut: 'a-prouver', raisons: ['pièce sans explication écrite du cabinet (inventée)'], lignes: [{ compte: '646002' }, { compte: '455001' }] }; // inventé
  const r = run([lig('a', 'Prlv ASSUREUR', 'reliee', `echeance fait:e1 ${DP}`)], { ...BASE, od: { inventaire: { journal: 'OD' } } }, { inventaire: { version_code: VERSION_INVENTAIRE, pieces: [od] } });
  const q = r.statuts.find((/** @type {any} */ s) => /R$/.test(s.quoi));
  assert.equal(q.statut, 'a-prouver'); assert.deepEqual(q.comptes, ['646002', '455001']);
  const cfg = { ...BASE, contreparties: { pr: '471000', av: '471000' }, compte_libelle: [T, { regles: ['av'], noms: { 'ASSOCIEE UN': '455006' } }] }; // inventé
  const lignes = [['v', 'b', '2030-07-02', -2000, 'Virement Vir Inst vers ASSUREUR', 'pr', 'piece', 4, 'a-prouver', 'aucun n°', null, null], ['d', 'b', '2030-07-18', -3000, 'Virement Web CREANCIERX Rj I solde dette', 'av', 'piece', null, 'a-prouver', 'à prouver', null, null]]; // inventé
  const s = run(lignes, cfg);
  assert.equal(jambe(s, 'v').compte, '471000'); assert.equal(jambe(s, 'd').compte, '471000');
  assert.ok(!s.statuts.some((/** @type {any} */ x) => (x.comptes || []).includes('467000')), 'aucune limitation aux cases d\'un compte pour ces deux lignes');
});
