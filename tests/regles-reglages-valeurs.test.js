// Lot 51t (étape 51, 23/12/2026) : chaque nombre des réglages de calcul (délais en jours, plafonds, parts, tailles de texte) est vu par un
// essai. Le tableau tests/regles-reglages-valeurs.json nomme l'essai ; ici, ce seul nombre est changé en mémoire et l'essai doit échouer.
// Les premiers essais sont des cas aux bornes, avec le vrai réglage : le dernier jour (ou centime) admis, puis le suivant. Le jour attendu
// est écrit en clair dans l'essai, jamais relu dans le réglage. Tout le reste (montants, libellés, biens) est inventé.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { rapprocher } from '../compta/preuves/intermediaires.js';
import { paiementsDuTexte } from '../compta/preuves/relier.js';
import { cessionsLmnp } from '../compta/preuves/cessions.js';
import { deposeLue } from '../compta/preuves/sorties-remplacement.js';
import { dureeUsuelle } from '../compta/preuves/durees-usuelles.js';
import { releveAttendu } from '../compta/preuves/annee-en-cours.js';
import { limite39c } from '../compta/preuves/limite-39c.js';
import { acquisitionsLmnp } from '../compta/preuves/acquisitions.js';
import { jugerClassement } from '../compta/preuves/classement.js';
import { partCentimes } from '../compta/preuves/quote-part.js';
import { comparerFec } from '../compta/preuves/fec-comptes.js';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { ecrituresGerants } from '../compta/preuves/journal-gerants.js';
import { controlerBanqueCabinet, journalEntite } from '../compta/faits/journal-entite.js';
import { statutTva, controle445 } from '../compta/faits/taxe-tva.js';
import { VERSION_GERANT } from '../compta/faits/gerant.js';
import { plusJours } from '../compta/preuves/prets-echeances.js';
import { verifierListe } from '../compta/faits/liasse-cases.js';
import { rapprocherDevise } from '../api/_facture_controle.js';
import { jugerAvecTotaux } from './historiques-aide.js';
import { COMMUN, FCI, LMNP, POINTAGE } from '../api/_config.js';
import { comparerAnnees } from '../api/_ecart_n1.js';
import { collecteGrandLivreFEC, recouperPlaquette } from '../api/_lmnp_recoupements.js';
import { entreesCloture } from '../api/_lmnp_cloture.js';
import { empruntsFinAnnee } from '../api/_lmnp_calculs.js';
import { liasseLMNP } from '../api/_lmnp_liasse.js';
import { detailFEC, reglesFEC } from '../api/_fec.js';
import { seuilsLMNP } from '../api/_controles_compta.js';
import { anneesDe } from '../api/_compta_etat.js';
import { sourceFEC } from '../api/_tva_declarations.js';
import { jugerDebitsSociete } from '../api/_banque_societe.js';
import { etapesBilanSociete } from '../api/_compta_bilan_societe.js';
import { categorieEntreprise, dossierGreffe } from '../api/_societes_suivi.js';
import { pointer } from '../robots/pointage.mjs';
import { b2, lignes as LIGNES, par } from './aide-acquisitions.js';
import { AN as OUVERTURE, APRES, CFG as CFG_J, CFGC, J, LCL, T, pret } from './aide-journal-prets.js';
import { RACINE, lancer, parPaquets } from './aide-pannes.js';
import { ecartsValeurs, morceau, nombresFiscaux, unSeulChange, voitLeNombre } from './aide-valeurs-fiscales.js';

const req = createRequire(import.meta.url), reglage = (/** @type {string} */ n) => req(`../config/${n}.json`);
const FIN = reglage('fin-lmnp'), CLASSEMENT = reglage('classement'), ENTITES = reglage('journal-entites'), INTER = reglage('intermediaires'), TVA = reglage('taxe-tva').tva, FOURNISSEURS = POINTAGE.fournisseurs;

// ---------- Cas aux bornes ----------
test('intermédiaires : de la date de la pièce au dernier jour admis, jamais la veille ni le lendemain', () => {
  const jours = { 'cleerz-courbevoie': 60, 'baltard-montevrain': 45, 'baltard-virements': 15, 'poulet-le-havre': 10, 'booking-saint-maurice': 45, 'conciergerie-arles': 120, abritel: 5, airbnb: 5 };
  const lib = { 'cleerz-courbevoie': 'cleerz', 'baltard-montevrain': 'baltard', 'baltard-virements': 'baltard', 'poulet-le-havre': 'cabinet poulet', 'booking-saint-maurice': 'booking', 'conciergerie-arles': 'conciergerie', abritel: 'abritel', airbnb: 'airbnb' };
  assert.deepEqual(INTER.sources.map((/** @type {any} */ s) => s.id), Object.keys(jours));
  for (const s of INTER.sources) {
    const n = /** @type {any} */ (jours)[s.id], signe = s.banque.sens === 'credit' ? 1 : -1;
    const relie = (/** @type {number} */ ecart) => rapprocher([{ piece: 'p', date: '2031-03-10', mouvement: 4321 }], [{ compte: (s.banque.comptes || ['A'])[0], date: plusJours('2031-03-10', ecart), montant: signe * 4321, libelle: /** @type {any} */ (lib)[s.id] }], s.banque).relies.length; // inventé
    assert.deepEqual([-1, 0, n, n + 1].map(relie), [0, 1, 1, 0], s.id);
  }
});

test('Airbnb : opération de contrôle d\'un centime écartée, deux centimes comptés', () => {
  const s = INTER.sources.find((/** @type {any} */ x) => x.id === 'airbnb'), op = (/** @type {number} */ montant) => ({ compte: 'A', date: '2031-03-10', montant, libelle: 'airbnb' });
  assert.deepEqual(rapprocher([], [op(1), op(2)], s.banque).orphelines.map((o) => o.montant), [2]);
});

test('en-tête d\'une facture : soixante caractères lus à gauche, un nom qui dépasse d\'un caractère n\'est pas lu', () => {
  const m = INTER.piecesBiens.paiements, nom = m.entetesHorsBien[0];
  const hors = (/** @type {number} */ fin) => paiementsDuTexte(`${' '.repeat(fin - nom.length)}${nom}\n${m.finEntete}\nDate 10/03/2031\nRéférence de paiement ABC1234\nTotal à payer 12,34\n`, m)[0].hors; // inventé
  assert.deepEqual([hors(60), hors(61)], [1234, 0]);
});

test('vente : un crédit d\'un centime sans règle est déjà « non classé »', () => {
  const r = cessionsLmnp({ an: 2031, lignes: [{ id: 'L1', date: '2031-03-10', montant: 1, libelle: 'VIR ZORGLUB' }], fec: [], journauxOuverture: ['AN'] });
  assert.deepEqual(r.credits.map((/** @type {any} */ c) => [c.id, c.motif, c.statut]), [['L1', 'seuil', 'non-classe']]);
});

test('équipement déposé : élimination écrite à six cents caractères au plus, « repose » lue dans les soixante caractères qui suivent', () => {
  const debut = 'depose de l ancien ballon ', loin = (/** @type {number} */ n) => deposeLue(`${debut}${'x'.repeat(n - debut.length - 1)} dechetterie`);
  assert.deepEqual([loin(600), loin(601)], [true, false]);
  // le motif de dépose s'arrête à l'espace après « depose » : les soixante caractères partent de là
  const suite = 'de l ancien ballon ', repose = (/** @type {number} */ fin) => deposeLue(`depose ${suite}${'x'.repeat(fin - suite.length - 'repose'.length - 1)} repose dechetterie`);
  assert.deepEqual([repose(60), repose(61)], [false, true]);
});

test('achat : payé de dix jours avant la facture à soixante jours après, jamais un jour de plus', () => {
  const v = (/** @type {string} */ date) => par(acquisitionsLmnp({ ...b2, lignes: [{ ...LIGNES[0], date }] }), 'f1').verdict_paiement.raisons.includes('paiement-hors-fenetre');
  assert.deepEqual(['2025-02-22', '2025-02-23', '2025-05-04', '2025-05-05'].map(v), [true, false, false, true]); // facture inventée du 5 mars
});

test('literie : 500 € au plus passe en charge, un centime de plus non', () => {
  const t = FIN.acquisitions.durees_usuelles, mot = t.natures.find((/** @type {any} */ n) => n.id === 'literie').mots[0];
  assert.deepEqual([dureeUsuelle(mot, t, 50000).statut, dureeUsuelle(mot, t, 50001).statut], ['charge', 'absente']);
});

test('frais de comptabilité déclarés en 2025 : quatre lignes au compte, une de plus et la déclaration est périmée', () => {
  const d = FIN.limite_39c.frais_activite[2025][0], l = (/** @type {number} */ n) => Array.from({ length: n }, (_, i) => ({ cle: `f${i}`, journal: 'OD', date: '2025-06-15', compte: d.compte, libelle: 'x', debit: 100, credit: 0 })); // inventé
  const lignes = (/** @type {number} */ n) => limite39c({ an: 2025, fec: l(n), fecJeu: d.fec_jeu, journauxOuverture: ['AN'], cases: [] }).frais_activite.map((/** @type {any} */ x) => x.lignes);
  assert.deepEqual([lignes(4), lignes(5)], [[4], []]);
});

test('classement comparé au cabinet : même montant du 1er janvier au 31 décembre rapproché', () => {
  const cfg = { ...CLASSEMENT, prets: [], comptesJuges: [], journauxHorsJuge: [], regles: [{ id: 'r', sens: 'debit', libelle: 'zorglub', categorie: { type: 'lmnp', compte: '606100', bien: 'b1' } }] };
  const r = jugerClassement({ an: 2032, cfg, unites: [{ id: 'u', part: 0, compte: 'A', date: '2032-12-31', montant: -4321, libelle: 'zorglub' }], fec: [{ num: '1', compte: '606100', date: '2032-01-01', journal: 'HA', debit: 4321, credit: 0, libelle: 'x' }] }); // inventé
  const c = r.parCompte.find((/** @type {any} */ x) => x.compte === '606100');
  // groupes : 0, donc rapprochées ligne à ligne par la fenêtre, pas par la somme d'une règle
  assert.deepEqual([c.ecritures, c.lignes, c.fecSeul.length, c.banqueSeule.length, c.groupes], [1, 1, 0, 0, 0]);
});

test('prêt commun de Montévrain : 88/315 du montant, au centime', () => {
  const q = CLASSEMENT.quotesParts['montevrain-pret'];
  let vu; try { vu = [partCentimes(31500, q), partCentimes(100, q)]; } catch { vu = 'fraction refusée'; }
  assert.deepEqual(vu, [8800, 28]);
});

test('échéance de prêt payée en deux fois : solde jusqu\'à sept jours après, plus le lendemain', () => {
  const delai_retard_jours = CLASSEMENT.prets.find((/** @type {any} */ p) => p.id === 'courbevoie-ca-1').delai_retard_jours;
  const refus = (/** @type {string} */ date) => (pret(J([['p1', '2031-05-05', -600], ['p1', date, -500, 'SOLDE RETARD']], [T('p1')], { p1: LCL(100000, [['2031-05-05', 1000, 100], APRES]) }, { cfgc: { prets: [{ ...CFGC.prets[0], delai_retard_jours }, ...CFGC.prets.slice(1)] } })).echeances_non_partagees || []).length; // inventé
  assert.deepEqual([refus('2031-05-12'), refus('2031-05-13')], [0, 1]);
});

test('virement entre deux comptes : les deux lignes à cinq jours au plus font une paire', () => {
  const paire = (/** @type {string} */ date) => {
    const ls = [{ compte: 'A', releve: 'r1', rang: 1, date: '2031-03-10', montant: -700, libelle: 'x' }, { compte: 'B', releve: 'r1', rang: 1, date, montant: 700, libelle: 'x' }]; // inventé
    const cfg = { ...CFG_J, comptes: { A: '512010', B: '512020' }, journaux: { A: { code: 'BA', lib: 'A' }, B: { code: 'BB', lib: 'B' } }, delai_virement_jours: ENTITES.lmnp.delai_virement_jours };
    const j = journalLmnp({ an: 2031, banque: ls, classement: ls.map((l) => ({ id: `${l.compte}|r1|1#0`, compte: l.compte, date: l.date, date_achat: null, montant: l.montant, regle: 'interne', type: 'interne', pcg: null, bien: null, statut: 'classee', raison: null, journal_ok: true })),
      cfgClassement: { ...CFGC, regles: [{ id: 'interne', categorie: { type: 'interne' } }] }, cfg, ouvertures: OUVERTURE, biensQuotePart: [] });
    return j.ecritures.filter((/** @type {any} */ e) => e.lignes.some((/** @type {any} */ y) => y.compte === '580000')).length;
  };
  assert.deepEqual([paire('2031-03-15'), paire('2031-03-16')], [2, 0]);
});

/** journal inventé comparé à un FEC inventé, avec les vrais délais */
const compare = (/** @type {any[]} */ app, /** @type {any[]} */ cab) => {
  const ecritures = app.map(([source, date, ...j]) => ({ source, date, origine: j[2], lignes: [j[0], j[1]].map(([compte, m]) => ({ compte, debit: Math.max(m, 0), credit: Math.max(-m, 0), statut: 'prouve' })) }));
  /** @type {Record<string, any>} */ const balance = {};
  for (const y of ecritures.flatMap((e) => e.lignes)) { const b = balance[y.compte] ||= { debit: 0, credit: 0, solde: 0 }; b.debit += y.debit; b.credit += y.credit; b.solde = b.debit - b.credit; }
  const cfg = { comptes: { A: '512010', B: '512020' }, exploitant: '108000', carte: '467900', attente: '471000', virement_interne: '580000', delai_virement_jours: ENTITES.lmnp.delai_virement_jours, delai_rapprochement_jours: ENTITES.lmnp.delai_rapprochement_jours };
  return /** @type {any} */ (comparerFec({ an: 2031, cfg, journal: { statut: 'brouillon', raisons: [], ecritures, balance }, pieces: [], biensQuotePart: [],
    fec: cab.flatMap(([ecriture, date, ...j]) => j.map(([compte, m], /** @type {number} */ i) => ({ cle: `HA${ecriture}-${i}`, journal: 'HA', ecriture, date, compte, libelle: 'x', debit: Math.max(m, 0), credit: Math.max(-m, 0) }))) }));
};

test('achat de l\'appli et du cabinet : même montant à quarante-cinq jours au plus, au-delà signalé', () => {
  const loin = (/** @type {string} */ date) => { const r = compare([['s1', '2031-03-01', ['606000', 900], ['108000', -900]]], [['1', date, ['606000', 900], ['108000', -900]]]); assert.equal(r.erreur, undefined); return r.dates_eloignees; }; // inventé
  assert.equal(loin('2031-04-15').length, 0); assert.ok(loin('2031-04-16').length > 0);
});

test('gérant : virement imprimé retrouvé en banque à dix jours au plus, acompte du propriétaire à quarante-cinq', () => {
  const id = 'poulet-le-havre', L = (/** @type {string} */ fait, /** @type {string} */ classe, /** @type {number} */ m, /** @type {string} */ libelle, /** @type {any} */ date = null, periode = '2031-03') => ({ fait, bien: 'le-havre', classe, sens: m < 0 ? 'debit' : 'credit', montant: Math.abs(m), libelle, date, controlee: true, periode });
  const vu = (/** @type {string} */ vire, /** @type {string} */ acompte) => {
    // douze mois enchaînés : rien avant mars, le même solde ensuite
    const mois = (/** @type {number} */ k, /** @type {string} */ classe, /** @type {string} */ lib, /** @type {number} */ m) => L(`${classe}${k}`, classe, m, lib, null, `2031-${String(k).padStart(2, '0')}`);
    const autour = Array.from({ length: 12 }, (_, i) => i + 1).map((k) => [mois(k, 'report', 'Solde précédent', k > 3 ? 30300 : 0), mois(k, 'solde', 'Solde', k >= 3 ? 30300 : 0)]); // inventé
    const mars = [L('f2', 'depense', 31000, '05/03/2031 de ZORGLUB Ada acompte', '2031-03-05'), L('f3', 'compte', -700, '15/03/2031 Acompte Virement (N° virement)', '2031-03-15')]; // inventé
    const lignes = autour.flatMap(([d, f], i) => (i === 2 ? [d, ...mars, f] : [d, f]));
    const u = (/** @type {number} */ montant, /** @type {string} */ date) => ({ statut: 'classee', id: `BA|r|${montant}#0`, montant, date, type: 'intermediaire', regle: montant < 0 ? 'poulet-debit' : 'poulet-credit', pcg: null, bien: null });
    const r = /** @type {any} */ (ecrituresGerants({ an: 2031, comptes: ENTITES.lmnp.intermediaires, biensConnus: [{ id: 'lehavre', nom: 'Le Havre', type: 'bien' }], biensQuotePart: [], jeux: { [id]: { cle: 'j', valeur: { version_code: VERSION_GERANT, lignes, a_prouver: [], hors_section: 0, sans_sens: 0, hors_colonne: 0 } } },
      od: [], classement: [u(700, vire), u(-31000, acompte)], banque: [], lignesAvecPiece: [], ouvertures: [] })); // inventé
    assert.equal(r.erreur, undefined);
    const f = r.familles.find((/** @type {any} */ x) => x.famille === id);
    return [f.virements.absents_de_la_banque, f.deja_au_467];
  };
  assert.deepEqual(vu('2031-03-25', '2031-04-19'), [0, 1]);
  assert.deepEqual(vu('2031-03-26', '2031-04-20'), [1, 0]);
});

test('mouvement repris du cabinet : reçu sur l\'autre compte à cinq jours au plus ; reprise pour l\'exercice 2025 seulement', () => {
  const cfg = ENTITES.entites.FCI, vi = String(cfg.virement_interne);
  const recu = (/** @type {string} */ date) => {
    const e = (/** @type {any} */ x, /** @type {string} */ d, /** @type {number} */ m) => ({ ...x, date: d, lignes: [{ compte: vi, debit: Math.max(m, 0), credit: Math.max(-m, 0) }] }), /** @type {any[]} */ statuts = [];
    controlerBanqueCabinet({ ecritures: [e({ source: 'banque-cabinet-1' }, '2031-04-10', 700), e({ source: 'l1', origine: 'banque' }, date, -700)], controles: { virement_interne_solde: 0 }, balance: {} }, { od: [], refus: [] }, cfg, statuts, true); // inventé
    return statuts[0].raison.includes('réception sur le compte suivi égale');
  };
  assert.deepEqual([recu('2031-04-15'), recu('2031-04-16')], [true, false]);
  // lot FCI-78-br-releve-1 : réglage réel en mode « releve » (statut « banque sans relevé ») ; mode retiré = reprise d'avant
  const quoi = (/** @type {number} */ an, /** @type {any} */ c, /** @type {string} */ q) => journalEntite({ an, cfg: c, classement: { colonnes: [], lignes: [], compteurs: { lignes: 0 } }, fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: null }).statuts.some((/** @type {any} */ s) => s.quoi === q);
  const reprise = { ...cfg, banque_cabinet: { ...cfg.banque_cabinet, mode: undefined } };
  assert.deepEqual([quoi(2025, reprise, 'banque reprise du cabinet'), quoi(2026, reprise, 'banque reprise du cabinet')], [true, false]);
  assert.deepEqual([quoi(2025, cfg, 'banque sans relevé'), quoi(2026, cfg, 'banque sans relevé'), quoi(2025, cfg, 'banque reprise du cabinet')], [true, false, false]);
});

test('TVA : trois prestations prouvées rendent le bien assujetti, deux non ; autoliquidation de 20 % de la commission', () => {
  const e = (/** @type {number} */ n) => ({ statut: 'a-prouver', source: 's', raison: 'r', prestations: Object.fromEntries(TVA.prestations.slice(0, n).map((/** @type {string} */ k) => [k, { piece: 'x.pdf' }])) });
  const refuse = (/** @type {number} */ n) => { try { return statutTva(e(n), TVA, 2031).statut; } catch { return 'refusé : assujetti'; } };
  assert.deepEqual([refuse(2), refuse(3)], ['a-prouver', 'refusé : assujetti']);
  const tva = { ...TVA, autoliquidation: { ...TVA.autoliquidation, regles: [{ regle: 'auto', jeu: 'com', etiquette: 'commission' }] } }, f = { com: { lignes: [{ montants: { commission: 10000 } }] } }; // inventé
  const refusees = (/** @type {number} */ montant) => controle445([{ id: 'L1', pcg: '445200', montant, regle: 'auto', bien: null }], tva, 2031, f).length;
  assert.deepEqual([refusees(-2000), refusees(-2001)], [0, 1]);
});

test('à-nouveau égal à l\'euro près : une ligne du 1er janvier de 99 centimes est à prouver, d\'un euro non ; au centime près, même un centime passe', () => {
  const ouverture = (/** @type {string} */ statut) => ({ an: 2025, version: FIN.ouverture.version, statut, raisons: [], ecarts: [], compteurs: { a_prouver: 0, ecarts: 0, cases_a_prouver: 0, cases_ecarts: 0, juges_par_case: 0 } });
  const v = (/** @type {string} */ statut, /** @type {number} */ debit) => { const r = acquisitionsLmnp({ ...b2, fec: [...b2.fec, { cle: 'fp', journal: 'OD', date: '2025-01-01', compte: '218430', libelle: 'GRUMPF', debit, credit: 0, ecriture: 'ep' }], journauxOuverture: ['AN', 'RAN'], ouverture: ouverture(statut) }); // inventé
    assert.equal(r.raisons.includes('journal-ouverture-absent'), false, 'ouverture prouvée');
    return par(r, 'fp').raisons.includes('a-nouveau-sous-tolerance'); };
  assert.deepEqual([v('egal-euro', 99), v('egal-euro', 100), v('lu-cabinet', 1)], [true, false, false]);
});

test('compte mixte : entrée de 300 € rangée par émetteur, un centime de plus posée à part', () => {
  const q = (/** @type {number} */ montant) => jugerAvecTotaux({ entrees: [{ compte: 'N26', date: '2026-04-04', montant, libelle: 'VIR M DURAND', sens: 'credit' }], recettes: [] }).questions.map((/** @type {any} */ x) => !!x.cleEmetteur); // inventé
  assert.deepEqual([q(300), q(300.01)], [[true], [false]]); // inventé
});

test('facture en devise : débit admis jusqu\'à trois pour cent d\'écart', () => {
  const ok = (/** @type {number} */ euros) => rapprocherDevise({ montant: 1000, devise: 'USD', taux: 1 }, euros).ok; // inventé
  assert.deepEqual([ok(970), ok(1030), ok(969), ok(1031)], [true, true, false, false]); // inventé
});

test('liste des cases de la liasse : 259 cases admises, une de moins refusée', () => {
  const d = reglage('liasse-cases'), n = (/** @type {number} */ k) => { try { return verifierListe({ ...d, cases: d.cases.slice(0, k) }).cases.length; } catch { return 'refusée'; } };
  assert.deepEqual([n(259), n(258)], [259, 'refusée']);
});

test('relevé de banque : attendu jusqu\'à quinze jours après son rythme, en retard le lendemain, compte par compte', () => {
  const jours = { 'lcl-courant': '03-15', 'bred-courant': '03-15', 'ca-courant': '03-15', 'sg-courant': '03-15', 'n26-courant': '03-15', 'fci-ca-courant': '03-15', 'fci-ca-excedent': '06-15', 'fci-ca-titres': '08-15', 'chelsy-ca-courant': '03-15', 'chelsy-ca-excedent': '05-15', 'chelsy-ca-dat': '2032-02-15' };
  const r = reglage('rythmes-releves');
  assert.deepEqual(r.comptes.map((/** @type {any} */ c) => c.id), Object.keys(jours));
  for (const [compte, j] of Object.entries(jours)) {
    const dernier = '2031-01-31', limite = j.length === 5 ? `2031-${j}` : j; // dernier relevé inventé
    const attendu = (/** @type {number} */ n) => releveAttendu({ compte, an: 2031, jour: plusJours(limite, n), dernier, base: dernier }, r).attente;
    assert.deepEqual([attendu(0), attendu(1)], [true, false], compte);
  }
});

test('papier d\'un fournisseur connu : proposé jusqu\'au dernier jour admis avant et après le débit, plus le lendemain', () => {
  // [mot du libellé, mot du papier, jours] dans l'ordre du réglage ; le papier n'est que proposé, jamais une preuve (aucun montant lu)
  const cas = /** @type {[string, string, number][]} */ ([['dgfip', 'taxe fonciere', 120], ['ladb', 'ladb', 45], ['c0381', 'etc gestion', 45], ['citya', 'citya', 45], ['edf', 'edf', 70], ['ohm energie', 'ohm', 70], ['canal abonnement', 'canal', 45], ['accm', 'accm', 200],
    ['axa', 'axa', 200], ['fideliance', 'fideliance facture', 120], ['dkair', 'dkair', 45], ['orange', 'orange', 45], ['sfr', 'sfr', 45], ['freebox', 'free', 45], ['pacifica', 'pno', 365], ['cleerz', 'cleerz', 45]]);
  assert.equal(FOURNISSEURS.length, cas.length);
  cas.forEach(([libelle, mot, n], i) => {
    assert.deepEqual(FOURNISSEURS.map((/** @type {any} */ f, /** @type {number} */ k) => (f[0].test(libelle) ? k : -1)).filter((/** @type {number} */ k) => k >= 0), [i], libelle);
    const propose = (/** @type {string} */ date, /** @type {number} */ ecart) => {
      const papier = `LMNP/Arles/${date} - ${mot} - Arles.pdf`, [o] = pointer([{ compte: 'bunq Arles', date: plusJours(date, ecart), montant: 43.21, libelle: `PRLV ${libelle}`, sens: 'debit' }], [papier]); // inventé
      assert.equal(o.statut, 'à justifier', libelle);
      return JSON.stringify(o).includes(papier);
    };
    assert.deepEqual([propose('2031-12-31', -n), propose('2031-12-31', -n - 1)], [true, false], libelle);
    assert.deepEqual([propose('2031-12-31', n), propose('2031-12-31', n + 1)], [true, false], libelle);
  });
});

test('liasse comparée à celle du cabinet : cinq euros d\'écart sur une case admis, un centime de plus non', () => {
  const vu = (/** @type {number} */ ecart) => recouperPlaquette(2031, { b: { 242: 100000 + ecart } }, { 2031: { b: { 242: 1000 } } }).map((/** @type {any} */ x) => x.etat); // inventé
  assert.deepEqual([500, 501, -500, -501].map(vu), [['ok'], ['ecart'], ['ok'], ['ecart']]);
});

test('écart avec l\'année d\'avant : signalé à partir de 500 € et au-delà de 20 % ; à vérifier au-delà de 1 000 € ou de 20 %', () => {
  const n = (/** @type {number} */ an, /** @type {number} */ avant, /** @type {any} */ o = {}) => comparerAnnees({ X: an }, { X: avant }, [], o).length; // montants inventés
  assert.deepEqual([n(499, 0), n(500, 0), n(12000, 10000), n(12001, 10000)], [0, 1, 0, 1]);
  const v = (/** @type {number} */ an, /** @type {number} */ avant) => n(an, avant, { niveau: 'a_verifier' });
  assert.deepEqual([v(101000, 100000), v(101001, 100000), v(1200, 1000), v(1201, 1000)], [0, 1, 0, 1]);
});

test('prêt commun à plusieurs biens : seule la part du bien est gardée, au centime', () => {
  const part = (/** @type {string} */ id) => {
    const biens = LMNP.biens.filter((/** @type {any} */ b) => b.id === id).map((/** @type {any} */ b) => ({ nom: id, quotePart: b.quotePart, prets: [{ numero: 'P1', quotePart: 'bien' }] }));
    return empruntsFinAnnee(biens, [{ fichier: '2031-12-31 - x.pdf', numero: 'P1', echeances: [{ mois: '2031-12', capital: 100002 }] }], 2031).centimes; // inventé
  };
  assert.deepEqual([part('montevrain'), part('saintmaurice')], [27941, 64101]);
});

test('résidence principale louée : 120 nuits au plus, 121 bloquent', () => {
  const nuits = (/** @type {number} */ n) => seuilsLMNP(0, [{ Bien: LMNP.biens.find((/** @type {any} */ b) => b.residencePrincipale).nomCourt, Compté: 'Oui', Objet: `${n} nuits` }], {}, 2031, LMNP.biens).filter((/** @type {any} */ x) => x.code.startsWith('nuits_')).map((/** @type {any} */ x) => [x.code, x.bloquant]);
  assert.deepEqual([nuits(120), nuits(121)], [[['nuits_alerte', false]], [['nuits_depassees', true]]]);
});

test('charges du FEC : impôts en ligne 244, intérêts en ligne 294, le reste en ligne 242 de la liasse', () => {
  const c = (/** @type {number} */ debit) => ({ lib: 'x', debit, credit: 0 }), d = detailFEC({ comptes: { 635110: c(1), 661100: c(2), 606100: c(4), 627000: c(8) } }, {}, reglesFEC([], LMNP.fecComptes)); // inventé
  assert.deepEqual(Object.fromEntries(d.charges.map((/** @type {any} */ x) => [x.ligne, x.fec])), { 242: 12, 244: 1, 294: 2 });
});

test('LMNP : cabinet jusqu\'à l\'exercice 2025, appli à partir de 2026 (grand livre, fin d\'année, compte de l\'exploitant) ; première année 2025', async () => {
  assert.deepEqual([2025, 2026].map((an) => collecteGrandLivreFEC(['fec'], an)[0].source), ['cabinet', 'Mon QG']);
  const provisionsN1 = [{ x: 1 }], reprises = async (/** @type {number} */ an) => (await entreesCloture({ an, lire: async () => [], pointage: async () => ({}), biens: [], reglage: LMNP.cloture, provisionsN1, sourcesNonLues: [] })).provisionsN1.length;
  assert.deepEqual([await reprises(2026), await reprises(2027)], [1, 0], 'provisions du cabinet reprises en 2026 seulement');
  const banqueDemandee = (/** @type {number} */ an) => { const f = { etapes: [], reportsDebut: { ard: 0, deficits: 0 }, reportsFin: { ard: 0, deficits: 0 }, imposable: 0 };
    const li = liasseLMNP({ an, fiscal: f, total: { recettes: 0, charges: 0, amort: 0 }, parLigne: { 242: 0, 244: 0, 294: 0 }, acquisitions: [], dotationsParCategorie: {}, biens: [], controles: [] }, { inventaire: {} });
    return li.a.manque.some((/** @type {string} */ m) => /disponibilités/.test(m)); };
  assert.deepEqual([banqueDemandee(2025), banqueDemandee(2026)], [true, false], 'sans compte bancaire propre : disponibilités 0 dès 2026');
  assert.deepEqual(anneesDe(LMNP.premiereAnnee, 2028, {}).map((a) => a.an), [2028, 2027, 2026, 2025]);
});

test('FCI : FEC du cabinet jusqu\'en 2025, de l\'appli à partir de 2026', () => {
  assert.deepEqual([2025, 2026].map((an) => sourceFEC(FCI, an, 'fci').source), ['cabinet', 'Mon QG']);
});

test('FCI : attestation annuelle d\'un contrat attendue jusqu\'au 30 avril suivant', () => {
  const contrats = FCI.releves.regles.filter((/** @type {any} */ r) => r.attenduApres);
  assert.equal(contrats.length, 3);
  for (const r of contrats) {
    const [l] = jugerDebitsSociete({ operations: [{ compte: 'A', date: '2031-03-05', libelle: 'PRLV ZORGLUB', montant: 40, sens: 'debit' }], fichiers: [], regles: [{ ...r, re: 'ZORGLUB' }], maintenant: Date.parse('2031-12-01T12:00:00Z') }).lignes; // inventé
    assert.equal(l.attenduLe, '2032-04-30', r.lib);
  }
});

test('FCI, greffe : dépôt un mois après l\'approbation, deux en ligne ; catégorie aux seuils exacts, un de plus et elle change', () => {
  const e = /** @type {any} */ (dossierGreffe(FCI, 2031, {}, null, '2032-01-15')).echeances.at(-1);
  assert.deepEqual([e.depotAuPlusTard, e.depotAuPlusTardEnLigne], ['2032-07-30', '2032-08-30']);
  const g = etapesBilanSociete({ an: 2031, auj: '2032-01-15', cfg: FCI }).find((x) => x.id === 'greffe');
  assert.ok(g?.source.includes('délai : 1 mois après l’approbation (2 en ligne)'), g?.source);
  const s = FCI.greffe.seuils, cat = (/** @type {number} */ bilan, /** @type {number} */ ca, /** @type {number} */ salaries) => categorieEntreprise(s, { bilan, ca, salaries });
  // un critère toujours dépassé, l'autre au seuil puis un au-dessus : deux critères dépassés font changer de catégorie
  assert.deepEqual([cat(450000, 900001, 0), cat(450001, 900001, 0)], ['micro', 'petite']);
  assert.deepEqual([cat(450001, 900000, 0), cat(450001, 900001, 0)], ['micro', 'petite']);
  assert.deepEqual([cat(450001, 0, 10), cat(450001, 0, 11)], ['micro', 'petite']);
  assert.deepEqual([cat(7500000, 15000001, 0), cat(7500001, 15000001, 0)], ['petite', 'autre']);
  assert.deepEqual([cat(7500001, 15000000, 0), cat(7500001, 15000001, 0)], ['petite', 'autre']);
  assert.deepEqual([cat(7500001, 0, 50), cat(7500001, 0, 51)], ['petite', 'autre']);
});

// ---------- Le tableau : un nombre = une ligne = un essai qui le voit ----------
const TABLEAU = JSON.parse(fs.readFileSync(path.join(RACINE, 'tests/regles-reglages-valeurs.json'), 'utf8')), OU = ' › ';
/** fichiers dont chaque nombre est au tableau ; à droite, les clés écartées (config/fiscalite.json a son propre tableau, lot 51r) */
const SUIVIS = /** @type {Record<string, RegExp | null>} */ ({
  'classement.json': null, 'fin-lmnp.json': null, 'journal-entites.json': null, 'journal-gerants.json': null, 'intermediaires.json': null, 'taxe-tva.json': null, 'paypal-versements.json': null, 'paypal-lien.json': null, 'lignes-conciergerie.json': null,
  'factures.json': /^devises\.taux\./, // taux de change publiés, par année : des valeurs lues, pas des règles
  'pointage.json': null, 'rythmes-releves.json': null,
  'liasse-cases.json': /^millesime$/, // année de l'imprimé
  'commun.json': null, 'fci.json': null,
  'classement-entites.json': /^(?!entites\.FCI\.documents\.8\.max_(?:factures|noeuds)_combinaisons$)/, // numéros de famille (étiquettes de tri) écartés ; bornes de calcul du lot FCI-32-achats-2 suivies
  'lmnp.json': /^biens\.\d+\.docs\.\d+\.(?:(?:parAn\.\d{4}\.)?(?:mois\.\d+|limite)|jour|marge)$/ // papiers attendus de chaque bien : mois, jour et mois limite (case attendue ou manquante, année d'un papier annuel), jamais un montant ; tout autre nombre est suivi
});
/** numéros de page d'un document : seuls nombres admis sans essai */
const SANS_EFFET = [0, 1, 2].map((i) => `journal-entites.json${OU}entites.CHELSY.od.sci.liste.${i}.pv.2024.0.page`); // lot chelsy-pv-sci3-4 : PV de sci-3 listé
/** changés dans un seul sens, avec la raison ; tous les autres le sont en plus ET en moins */
const UN_SENS = /** @type {Record<string, { sens: 'plus' | 'moins', pas: number, raison: string }>} */ ({
  [`classement.json${OU}fenetreJours`]: { sens: 'moins', pas: 2, raison: 'deux dates d\'un même exercice ont au plus 365 jours d\'écart : 365, 366 ou plus donnent le même résultat' },
  [`fin-lmnp.json${OU}cessions.seuil_credit_non_classe.centimes`]: { sens: 'plus', pas: 1, raison: 'un crédit a toujours au moins un centime : un seuil sous zéro ne change rien' }
});
/** pas imposé, dans les deux sens : une tolérance d'un centime ou de zéro donne le même résultat (« en dessous de »), deux centimes non ; une année : la suivante et la précédente */
const PAS = /** @type {Record<string, number>} */ ({ [`fin-lmnp.json${OU}acquisitions.ouverture_prouvee.statuts.lu-cabinet`]: 2,
  ...Object.fromEntries(['lmnp.json › cabinet.dernierExercice', 'lmnp.json › bilanExploitant.depuis', 'lmnp.json › cloture.premiereAnnee', 'lmnp.json › premiereAnnee', 'fci.json › fec.premierExercice'].map((c) => [c, 1])) });
/** nombres d'autres fichiers, pas des règles de calcul comptable : raison */
const HORS = /** @type {Record<string, string>} */ ({
  'fiscalite.json': 'son propre tableau, tests/regles-fiscales-valeurs.json', 'papiers-annee.json': 'première année du tri par l\'en-tête, changée dans un sens ou l\'autre : vue par tests/compta-lot-papiers-gerants-2026-1.test.js (réglages réels) ; mois du dossier suivant : vus par tests/compta-lot-nuits-booking-mois-1.test.js', 'taux-bce.json': 'taux publiés par la BCE', 'annees-jugees.json': 'années', 'ouverture-lue.json': 'première année de la lecture par clé, changée dans un sens ou l\'autre : vue par tests/ouverture-lue.test.js (réglages réels)', 'ca3-cases.json': 'année de l\'imprimé', 'decisions-compta.json': 'années', 'chelsy.json': 'première année d\'un export',
  'cases-2042.json': 'nombre de cases d\'un imprimé', 'imprimes-2026.json': 'nombre de cases d\'un imprimé', 'mesures-2026.json': 'nombre de cases et de comptes attendus d\'une mesure',
  'efi.json': 'dernière année où une case a été vue sur la déclaration en ligne (jusqu_aux_revenus), figée par tests/imprimes-81-11.test.js',
  'boites.json': 'messagerie', 'calendrier.json': 'dates d\'échéance', 'demandes.json': 'relances', 'fermeture.json': 'lecture des mails', 'forme-journaux.json': 'nombre d\'anomalies permis (zéro) dans un journal rangé : figé, avec toute la liste, dans tests/forme-journaux.test.js', 'fraicheur.json': 'âge permis d\'un relevé, d\'un pointage ou d\'un robot (alerte)', 'gestion.json': 'dates et délais de rangement des papiers',
  'memoire-mails.json': 'place gardée', 'transfert.json': 'limites gratuites et plafonds des robots, en Mo', 'organisation.json': 'place de la base', 'organisation.exemple.json': 'place de la base', 'perso.json': 'année de départ d\'une feuille', 'sites-depart.json': 'numéros d\'ordre', 'suivi.json': 'âge permis d\'un chiffre', 'tableau-pro.json': 'suivi du projet'
});
const textes = new Map(), texteDe = (/** @type {string} */ f) => { if (!textes.has(f)) textes.set(f, fs.readFileSync(path.join(RACINE, 'config', f), 'utf8')); return textes.get(f); };
const NOMBRES = Object.entries(SUIVIS).flatMap(([f, hors]) => nombresFiscaux(texteDe(f)).filter((n) => !hors || !hors.test(n.cle)).map((n) => ({ ...n, fichier: f, dedans: n.cle, cle: `${f}${OU}${n.cle}` })));

test('51t : tout fichier de réglages qui porte un nombre est suivi, ou écarté avec sa raison', () => {
  const avec = fs.readdirSync(path.join(RACINE, 'config')).filter((f) => f.endsWith('.json') && nombresFiscaux(texteDe(f)).length);
  const connus = new Set([SUIVIS, HORS].flatMap(Object.keys));
  assert.deepEqual(avec.filter((f) => !connus.has(f)), [], 'fichier avec un nombre, inconnu : le suivre ici, ou dire pourquoi non');
  assert.deepEqual([...connus].filter((f) => !avec.includes(f)), [], 'fichier disparu ou sans nombre : ligne à retirer');
  assert.deepEqual(Object.keys(HORS).filter((f) => f in SUIVIS), []);
});

test('51t : chaque nombre des réglages suivis a sa ligne, sans trou ni ligne de trop', () => {
  const e = ecartsValeurs(NOMBRES, TABLEAU, SANS_EFFET, 'regles-reglages-valeurs.json');
  assert.equal(e.length, 0, `\n${e.join('\n')}`);
  assert.ok(NOMBRES.length >= 118, 'aucun nombre perdu');
});

test('51t : chaque nombre changé, seul, en plus puis en moins, fait échouer l\'essai nommé, sur une comparaison', async () => {
  const lignes = NOMBRES.filter((n) => TABLEAU[n.cle]?.test), sains = new Map();
  assert.deepEqual(Object.keys({ ...UN_SENS, ...PAS }).filter((c) => !lignes.some((n) => n.cle === c)), [], 'réglage particulier d\'un nombre disparu');
  const essais = lignes.flatMap((n) => { const pas = PAS[n.cle] || (n.brut === '0' ? 1 : undefined); return (UN_SENS[n.cle] ? [UN_SENS[n.cle]] : [{ sens: 'plus', pas }, { sens: 'moins', pas }]).map((s) => ({ n, s })); }); // zéro en jours ou en centimes : un entier
  const r = await parPaquets(essais, 4, ({ n, s }) => voitLeNombre(lancer, `config/${n.fichier}`, texteDe(n.fichier), n, { ...TABLEAU[n.cle], ...s }, sains));
  const e = essais.map(({ n, s }, i) => r[i] && `${n.cle} (${s.sens}) : ${r[i]}`).filter(Boolean);
  assert.equal(e.length, 0, `\n${e.join('\n')}`);
});

test('51t : le changement posé est un morceau court, vu une seule fois, qui ne touche que ce nombre', () => {
  for (const n of NOMBRES) {
    const t = texteDe(n.fichier), m = morceau(t, n, 'plus');
    assert.equal(t.split(m.de).length, 2, n.cle); assert.ok(m.de.length < 2000, n.cle); assert.equal(t.replace(m.de, () => m.par), unSeulChange(t, n, 'plus'), n.cle);
  }
});
