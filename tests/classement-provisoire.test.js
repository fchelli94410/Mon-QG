// Lot 2026-prov-2 (27/12/2026) : classement provisoire de la banque d'une société quand il ne manque que la fin d'année
// (api/_compta_faits_releves.js › rangerClassementEntite, compta/faits/banque-entite.js › jeuBanqueProvisoire). Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { jeuBanqueEntite, jeuBanqueProvisoire, nomJeuClassement, nomJeuClassementProvisoire, STATUT_PROVISOIRE, MENTIONS_PROVISOIRES, RAISONS, VERSION_BANQUE_ENTITE } from '../compta/faits/banque-entite.js';
import { rangerClassementEntite, chercherBanqueEntite } from '../api/_compta_faits_releves.js';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';
import { phraseClassement, rangerFaitsDocuments } from '../compta/preuves/charger.mjs';

const L = (id, compte, date, montant, libelle) => ({ id, compte, date, montant, libelle });
const LIGNES = [
  L('c|1|1', 'fci-ca-courant', '2026-03-03', -100, '03.03 Prlv URSSAF Idf'),
  L('c|1|2', 'fci-ca-courant', '2026-02-05', -900, '05.02 Virement Web Fci'),
  L('e|2|1', 'fci-ca-excedent', '2026-02-05', 900, '05.02 Virement De S.a.r.l. Fci'),
  L('c|1|3', 'fci-ca-courant', '2026-10-28', -500, '28.10 Virement Web Fci'),
  L('c|1|4', 'fci-ca-courant', '2026-11-20', -200, '20.11 Prlv URSSAF Idf'),
  L('c|1|5', 'fci-ca-courant', '2026-03-10', -300, '10.03 Virement Web Fci'),
  L('c|1|6', 'fci-ca-courant', '2026-02-01', 400, '01.02 Apport en compte courant'),
  L('c|1|7', 'fci-ca-courant', '2026-06-30', 50, '30.06 Intérêts de l\'année'),
  L('c|1|8', 'fci-ca-courant', '2026-09-30', -60, '30.09 Prlv La Mondiale')
];
const REL = (plus = []) => ({ comptes: [
  { compte: 'fci-ca-courant', releves: [{ au: '2025-12-31' }, { au: '2026-01-31' }, { au: '2026-11-30' }] },
  { compte: 'fci-ca-excedent', releves: [{ au: '2026-11-30' }] },
  { compte: 'fci-ca-titres', releves: [{ au: '2026-10-31' }] }, ...plus] });
const T0 = new Date('2026-12-26T10:00:00Z');
const statutDe = (jeu) => Object.fromEntries(jeu[1].lignes.map((r) => { const o = Object.fromEntries(jeu[1].colonnes.map((c, i) => [c, r[i]])); return [o.id, o]; }));

test('PROV-1 : année complète inchangée à l\'octet (clés calculées sur main d699a4b7 avant le lot), version inchangée', () => {
  const a = jeuBanqueEntite('FCI', 2026, { lignes: LIGNES.slice(0, 4), releves: 'jeu:releves-fci:2026:x' }, T0);
  // lot FCI-32-achats-2 : clés recalculées (version banque-entite-12 et réglages de l'entrée « achats » changés)
  // lot FCI-32-od-3 : clés recalculées (réglages « tva » de FCI changés : odCabinetTextes, pieceLiquidation, comptesCabinet)
  // lot FCI-32-hc-3 : clés recalculées (réglages « tva » de FCI changés : horsChamp, notesFrais, deposees)
  // lot FCI-34-471-2 : clés recalculées (version banque-entite-13, règle du jeu de l'entrée « assureur » ajoutée en config)
  // lot FCI-32-5 : clés recalculées (version banque-entite-14, réglages « tva » et liste des tiers de l'entrée « achats » changés en config)
  // lot FCI-32-5, relecture du 28/12/2026 : clés recalculées (source du tiers hors fournisseurs réécrite en config, FAIBLE 5)
  // lot FCI-32-6 : clés recalculées (règle du jeu classement : étape C et noms à voir décrits, FAIBLE 1 de l'avis ; source config renommée)
  // lot FCI-32-6, relecture 2 du 28/12/2026 : clés recalculées (règle du jeu classement : étape C, toute ligne de crédit non reliée au même montant comptée, GRAVE 1)
  // lot FCI-32-8 : clés recalculées (version banque-entite-15)
  // lot FCI-32-9 : clés recalculées (version banque-entite-16, entrée « loyer » FCI de la config changée : empreinte et date d'effet vue de l'avenant)
  // lot FCI-32-9, relecture 1 : clés recalculées (texte _avenant de l'entrée « loyer » FCI réécrit : source de la date d'effet, FAIBLE 1 et MOYEN 2)
  // lot FCI-34-portefeuille-1 : clés recalculées (entrée « portefeuille » ajoutée aux documents de FCI dans config/classement-entites.json)
  // fusion lot FCI-32-9 + fil Chelsy (29/12/2026) : clés recalculées par le test (config des deux côtés : banque-entite-16 et entrée « portefeuille » de FCI)
  // lot FCI-34-471-causes-1 : clés recalculées (version banque-entite-17 et règle du jeu : jugement des autres comptes suivis décrit) ; lignes égales à la base vérifiées
  // fusion FCI-34-471-causes-1 + tête du fil Chelsy (29/12/2026) : clés recalculées par le test (version banque-entite-18, règle du jeu de 471)
  // lot FCI-34-471-causes-1 : clés recalculées (version banque-entite-17 et règle du jeu : jugement des autres comptes suivis décrit) ; lignes égales à la base vérifiées
  // fusion FCI-34-471-causes-1 + tête du fil Chelsy (29/12/2026) : clés recalculées par le test (version banque-entite-18, règle du jeu de 471)
  // lot FCI-32-frais-1 : clés recalculées (version banque-entite-19, motif des noms de frais en config, règle du jeu de la famille 7) ; lignes égales à la base vérifiées
  assert.equal(a.jeu[0], 'jeu:classement-fci:2026:eed241d7edc8f9755c96e1571fa021cd5efbb4edfc3e7b7cd973dae177038520');
  const b = jeuBanqueEntite('FCI', 2025, { lignes: LIGNES.slice(0, 4).map((l) => ({ ...l, date: l.date.replace('2026', '2025') })), releves: 'jeu:releves-fci:2025:x' }, T0);
  assert.equal(b.jeu[0], 'jeu:classement-fci:2025:87f4b2744e4c8e0347d9aa51a7cf4b48cfde1b3b1a78e16d37da3857be1409c5');
  assert.equal(a.jeu[1].provisoire, undefined);
  assert.equal(VERSION_BANQUE_ENTITE, 'banque-entite-19');
});

test('PROV-2 : jeu provisoire à part, jamais complet, comptes lus dans le jeu des relevés, date commune, rien de jugé « sans ligne »', () => {
  const p = jeuBanqueProvisoire('FCI', 2026, { lignes: LIGNES, releves: 'jeu:releves-fci:2026:x' }, T0, REL());
  assert.match(p.jeu[0], /^jeu:classement-provisoire-fci:2026:[0-9a-f]{64}$/);
  assert.match(p.fin[0], /^fin:classement-provisoire-fci:2026:/);
  assert.equal(nomJeuClassementProvisoire('FCI'), 'classement-provisoire-fci');
  assert.notEqual(nomJeuClassementProvisoire('FCI').startsWith(`${nomJeuClassement('FCI')}:`), true);
  const v = p.jeu[1];
  assert.equal(v.complet, false);
  assert.equal(v.provisoire.statut, STATUT_PROVISOIRE);
  assert.equal(STATUT_PROVISOIRE, 'provisoire : relevés de fin d\'exercice pas encore tous lus');
  assert.deepEqual(v.provisoire.comptes, [
    { compte: 'fci-ca-courant', dernier: '2026-11-30', releves_exercice: 2 },
    { compte: 'fci-ca-excedent', dernier: '2026-11-30', releves_exercice: 1 },
    { compte: 'fci-ca-titres', dernier: '2026-10-31', releves_exercice: 1 }]);
  assert.equal(v.provisoire.date_commune, '2026-10-31');
  assert.match(v.provisoire.note, /pas jugés avant la fin de l'exercice/); assert.match(v.provisoire.note, /peuvent encore changer/);
  assert.deepEqual(v.sans_ligne, []); assert.equal(v.compteurs.sans_ligne, null); assert.equal(v.compteurs.factures_sans_ligne, null);
  // même passage relu : même clé ; nouvelles dates de relevés : autre clé
  assert.equal(jeuBanqueProvisoire('FCI', 2026, { lignes: [...LIGNES].reverse(), releves: 'jeu:releves-fci:2026:x' }, new Date('2026-12-26T11:30:00Z'), REL()).jeu[0], p.jeu[0]);
  const rel2 = REL(); rel2.comptes[2].releves.push({ au: '2026-11-30' });
  assert.notEqual(jeuBanqueProvisoire('FCI', 2026, { lignes: LIGNES, releves: 'jeu:releves-fci:2026:x' }, T0, rel2).jeu[0], p.jeu[0]);
});

test('PROV-3 : mention ajoutée exactement dans les cinq cas, jamais ailleurs ; lignes reliées intactes', () => {
  const s = statutDe(jeuBanqueProvisoire('FCI', 2026, { lignes: LIGNES, releves: 'x' }, T0, REL()).jeu);
  const d = statutDe(jeuBanqueEntite('FCI', 2026, { lignes: LIGNES, releves: 'x' }, T0).jeu);
  const M = MENTIONS_PROVISOIRES;
  assert.equal(s['c|1|1'].raison, d['c|1|1'].raison, 'avant la date commune, famille 3 : raison inchangée');
  assert.equal(s['c|1|4'].raison, `${d['c|1|4'].raison} ; ${M.commune('2026-10-31')}`, 'après la date commune');
  assert.equal(s['c|1|3'].raison, `${RAISONS[8]} ; ${M.commune('2026-10-31')}`, 'famille 8 dans les 5 jours avant la date commune');
  assert.equal(s['c|1|5'].raison, RAISONS[8], 'famille 8 loin de la date commune, tous les comptes lus dans l\'exercice');
  assert.match(s['c|1|6'].raison, new RegExp(`; ${M.autres.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`), 'famille 10');
  assert.equal(s['c|1|7'].raison, `${d['c|1|7'].raison} ; ${M.totaux}`, 'famille 13');
  assert.equal(s['c|1|8'].raison, `${d['c|1|8'].raison} ; ${M.totaux}`, 'famille 4');
  for (const id of ['c|1|2', 'e|2|1']) { assert.equal(s[id].statut, 'reliee'); assert.deepEqual(s[id], d[id]); }
  for (const id of Object.keys(d)) { assert.equal(s[id].statut, d[id].statut); assert.equal(s[id].montant, d[id].montant); }
  // compte suivi sans relevé de l'exercice (relevé annuel de l'année d'avant) : toute ligne de famille 8 porte la mention ; hors date commune
  const p2 = jeuBanqueProvisoire('FCI', 2026, { lignes: LIGNES, releves: 'x' }, T0, REL([{ compte: 'fci-dat', releves: [{ au: '2025-12-31' }] }]));
  assert.equal(p2.jeu[1].provisoire.date_commune, '2026-10-31');
  assert.deepEqual(p2.jeu[1].provisoire.comptes[3], { compte: 'fci-dat', dernier: '2025-12-31', releves_exercice: 0 });
  assert.equal(statutDe(p2.jeu)['c|1|5'].raison, `${RAISONS[8]} ; ${M.sansReleve}`);
  // aucun relevé de l'exercice nulle part : pas de date commune
  assert.equal(jeuBanqueProvisoire('FCI', 2026, { lignes: [], releves: 'x' }, T0, { comptes: [{ compte: 'a', releves: [] }] }).jeu[1].provisoire.date_commune, null);
});

const SHA = 'b'.repeat(64);
const relevesJeu = (complet, raisons, plus = {}) => ({ regle: 'r', version_code: 'v', complet, docs: [{ doc: `doc:${SHA}:v1`, compte: 'fci-ca-courant' }], docs_sans_fait: 0, manquants: [],
  a_prouver: raisons.map((raison) => ({ compte: 'fci-ca-courant', doc: null, raison })), compteurs: {}, comptes: [{ compte: 'fci-ca-courant', releves: [{ au: '2026-11-30' }] }], ...plus });
const FIN = ['fin d\'année non couverte', 'solde au 31/12 non calculé : relevés de l\'année incomplets'];
const ranger = async (faits, v, quand) => faits.ajouter([[cleJeu('releves-fci', 2026, v), v], [cleFin('releves-fci', 2026, quand), { jeu: cleJeu('releves-fci', 2026, v) }]]);
const journal = async () => new Map([[SHA, { releve: {}, lignes: [{ rang: 1, date_op: '2026-03-03', montant: -100, libelle: '03.03 Prlv URSSAF Idf' }, { rang: 2, date_op: '2026-11-25', montant: -100, libelle: '25.11 Prlv URSSAF Idf' }] }]]);

test('PROV-4 : serveur : seule la fin manque = jeu provisoire écrit une fois, aucun jeu définitif ni TVA ; autre manque = refus inchangé', async () => {
  const faits = creerFaits(stockageMemoire());
  const d = { faits, journal, autres: async () => [], maintenant: T0 };
  await ranger(faits, relevesJeu(false, [...FIN, 'début d\'année non couvert']), new Date('2026-12-26T08:00:00Z'));
  const r0 = await rangerClassementEntite(2026, 'FCI', d);
  assert.equal(r0.ok, false); assert.equal(r0.code, undefined); assert.equal(await faits.jeuActif('classement-provisoire-fci', 2026), null);
  await ranger(faits, relevesJeu(false, FIN), new Date('2026-12-26T09:00:00Z'));
  const r1 = await rangerClassementEntite(2026, 'FCI', d);
  assert.equal(r1.ok, true); assert.equal(r1.provisoire, true); assert.equal(r1.code, 'fin-annee'); assert.equal(r1.statut, STATUT_PROVISOIRE);
  assert.equal(r1.jeu, 'classement-provisoire-fci'); assert.equal(r1.lignes, 2); assert.equal(r1.aProuver, 2); assert.equal(r1.tva, undefined);
  assert.equal(r1.sansLigne, null); assert.equal(r1.facturesSansLigne, null); assert.ok(r1.ecrites > 0);
  assert.equal(await faits.jeuActif('classement-fci', 2026), null, 'aucun classement définitif');
  const p = await faits.jeuActif('classement-provisoire-fci', 2026);
  assert.equal(p.valeur.complet, false); assert.equal(p.valeur.provisoire.date_commune, '2026-11-30');
  assert.equal((await rangerClassementEntite(2026, 'FCI', { ...d, maintenant: new Date('2026-12-26T11:00:00Z') })).ecrites, 0, 'rien réécrit');
  // année complète : chemin d'avant, jeu définitif, aucun nouveau jeu provisoire
  await ranger(faits, relevesJeu(true, []), new Date('2026-12-26T12:00:00Z'));
  const r2 = await rangerClassementEntite(2026, 'FCI', { ...d, maintenant: new Date('2026-12-26T12:30:00Z') });
  assert.equal(r2.ok, true); assert.equal(r2.provisoire, undefined); assert.equal(r2.jeu, 'classement-fci');
  assert.equal((await faits.jeuActif('classement-provisoire-fci', 2026)).cle, p.cle);
  assert.equal((await rangerClassementEntite(2026, 'LMNP', d)).ok, false);
});

test('PROV-5 : chercher_base : le jeu provisoire n\'est rendu qu\'avec le paramètre à part, le définitif passe toujours avant', async () => {
  const faits = creerFaits(stockageMemoire());
  await ranger(faits, relevesJeu(false, FIN), new Date('2026-12-26T09:00:00Z'));
  await rangerClassementEntite(2026, 'FCI', { faits, journal, autres: async () => [], maintenant: T0 });
  const sans = await chercherBanqueEntite(2026, 'FCI', {}, '', faits);
  assert.deepEqual(sans.lignes, []); assert.equal(sans.enPlus.jeu, null); assert.equal(sans.enPlus.provisoire, undefined, 'écran papiers à valider inchangé');
  const avec = await chercherBanqueEntite(2026, 'FCI', { provisoire: true }, '', faits);
  assert.deepEqual(avec.lignes, [], 'une clé des arguments de l\'outil ne suffit pas');
  const vu = await chercherBanqueEntite(2026, 'FCI', {}, '', faits, { provisoire: true });
  assert.equal(vu.lignes.length, 2); assert.equal(vu.enPlus.provisoire.statut, STATUT_PROVISOIRE); assert.match(vu.enPlus.jeu, /^jeu:classement-provisoire-fci:2026:/); assert.equal(vu.enPlus.complet, false);
  await ranger(faits, relevesJeu(true, []), new Date('2026-12-26T12:00:00Z'));
  await rangerClassementEntite(2026, 'FCI', { faits, journal, autres: async () => [], maintenant: new Date('2026-12-26T12:30:00Z') });
  const def = await chercherBanqueEntite(2026, 'FCI', {}, '', faits, { provisoire: true });
  assert.match(def.enPlus.jeu, /^jeu:classement-fci:2026:/); assert.equal(def.enPlus.provisoire, undefined);
  const src = fs.readFileSync('api/_compta_base.js', 'utf8');
  assert.match(src, /chercherBanqueEntite\(an, String\(domaine\)\.toUpperCase\(\), a, q, faits \|\| faitsDe\(depot\), \{ provisoire: true \}\)/);
  assert.doesNotMatch(fs.readFileSync('api/_compta_a_valider.js', 'utf8'), /provisoire: true/);
});

test('PROV-6 : journal, TVA, contrôle du passage depuis la base, tableau de nuit, liasse : aucun ne lit le jeu provisoire', () => {
  for (const f of ['api/_compta_journal_entite.js', 'api/_compta_societe_base.js', 'api/_compta_faits_tva.js', 'compta/preuves/tableau-nuit.js', 'api/_compta_liasse_entite.js', 'compta/faits/journal-entite.js']) {
    if (!fs.existsSync(f)) continue;
    const t = fs.readFileSync(f, 'utf8');
    if (f === 'api/_compta_faits_tva.js') { // lot FCI-32-4 : seul le paiement du dernier trimestre lit le classement (provisoire) de l'exercice SUIVANT
      assert.doesNotMatch(t, /classement-provisoire|jeuBanqueProvisoire/, f);
      assert.equal((t.match(/nomJeuClassementProvisoire\(/g) || []).length, 1, f);
      assert.match(t, /lireSuivant\(d\.faits, entite, an \+ 1\)/, f);
      continue;
    }
    assert.doesNotMatch(t, /classement-provisoire|nomJeuClassementProvisoire|jeuBanqueProvisoire/, f);
  }
});

test('PROV-7 : robot : phrase du classement provisoire sans « null », passage vert ; réponse « non » d\'avant toujours jugée', async () => {
  const c = { ok: true, provisoire: true, code: 'fin-annee', statut: STATUT_PROVISOIRE, reliees: 1, relieesParTotal: 0, aProuver: 2, notesReliees: 0, ventesReliees: 0, sansLigne: null, facturesSansLigne: null };
  const t = phraseClassement(c);
  assert.match(t, /^provisoire : relevés de fin d'exercice pas encore tous lus ; /); assert.doesNotMatch(t, /null|undefined/); assert.match(t, /pas jugés avant la fin de l'exercice/);
  assert.doesNotMatch(phraseClassement({ ...c, provisoire: undefined, sansLigne: 3 }), /provisoire/);
  const essai = async (classement, attente) => {
    const dits = [];
    const appel = async (q) => (q.startsWith('op=documents&') ? { ok: true, entrees: [{ id: 'a', compte: 'c', fichiers: [] }] } : { ok: true, documents: 0, lus: 0, aLire: [], aProuver: 0, trous: 0, manquants: 0, complet: true, classement });
    return { code: await rangerFaitsDocuments(2026, 'FCI', appel, (m) => dits.push(m), undefined, undefined, undefined, attente), dits: dits.join('\n') };
  };
  for (const attente of [true, false]) { const r = await essai(c, attente); assert.equal(r.code, 0); assert.match(r.dits, /classement : provisoire/); assert.doesNotMatch(r.dits, /ÉCART/); }
  // relevé en retard : l'écart vient de finDAnnee (couverte), indépendamment du classement (compta/preuves/charger.mjs)
  assert.match(fs.readFileSync('compta/preuves/charger.mjs', 'utf8'), /if \(!a\.attente\) return \{ \.\.\.r, couverte: \[a\.message\], solde: \[\], retard: true \};/);
});
