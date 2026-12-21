// Lot FCI-31a (21/12/2026) : statut de chaque ligne de banque d'une entité (compta/faits/banque-entite.js), règles
// config/classement-entites.json, appariement unique apparierVirements (compta/preuves/classement.js). Données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { apparierVirements, classer, controlerConfig } from '../compta/preuves/classement.js';
import { jugerBanqueEntite, jeuBanqueEntite, reglesDe, RAISONS, STATUTS, COLONNES, nomJeuClassement } from '../compta/faits/banque-entite.js';
import { rangerClassementEntite, chercherBanqueEntite } from '../api/_compta_faits_releves.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';

const CFG = reglesDe('FCI');
const L = (id, compte, date, montant, libelle) => ({ id, compte, date, montant, libelle });

test('FCI31a-1 : apparierVirements « paires » ne vole aucune jambe (glouton la volerait)', () => {
  const it = [
    { id: 'a', date: '2025-03-01', montant: -500, compte: 'x', libelle: 'v', annee: true },
    { id: 'b', date: '2025-03-05', montant: -500, compte: 'x', libelle: 'v', annee: true },
    { id: 'c', date: '2025-03-05', montant: 500, compte: 'y', libelle: 'v', annee: true }
  ];
  const pred = (x, y) => x.compte !== y.compte;
  assert.deepEqual(apparierVirements(it, { predicat: pred, ordre: 'glouton' }), [[0, 2]]);
  assert.deepEqual(apparierVirements(it, { predicat: pred, ordre: 'paires' }), [[1, 2]]);
  const pris = new Set([2]);
  assert.deepEqual(apparierVirements(it, { predicat: pred, ordre: 'paires', pris }), [], 'ligne déjà prise : plus candidate');
});

test('FCI31a-2 : règles FCI valides, familles 1 à 15 toutes dans la table des raisons, aucun nom de personne ni nombre', () => {
  assert.deepEqual(controlerConfig(CFG), []);
  const fam = new Set(CFG.regles.map((r) => r.famille));
  for (const f of fam) assert.ok(RAISONS[f], `famille ${f} sans raison`);
  for (const r of CFG.regles) { assert.ok(r.source && r.famille, r.id); assert.doesNotMatch(r.libelle, /chelli|franck|\d{3,}/i, r.id); }
  const cl = JSON.parse(fs.readFileSync('config/classement.json', 'utf8'));
  assert.equal(cl.entites, undefined, 'config LMNP inchangée : pas de bloc entités (empreinte du jeu classement stable)');
});

test('FCI31a-3 : chaque famille reconnue sur un libellé CA (date de valeur « jj.mm » en tête)', () => {
  const cas = [
    ['fci-ca-courant', -100, '04.01 Ech Prêt 0000 04/01/25 Capital', 'fci-pret'],
    ['fci-ca-courant', -100, '05.02 Cotis Offre Pro | Facture N°X', 'fci-frais-banque'],
    ['fci-ca-courant', -100, '06.02 Prlv URSSAF D\'ile De France', 'fci-urssaf'],
    ['fci-ca-courant', -100, '07.02 Prlv La Mondiale', 'fci-prevoyance'],
    ['fci-ca-courant', -100, '08.02 Prlv B2B Dgfip TVA', 'fci-impots'],
    ['fci-ca-courant', -100, '09.02 Virement Web Loyer Fci', 'fci-loyer-bureau'],
    ['fci-ca-courant', -100, '10.02 Virement Web Dupont frais km mars', 'fci-notes-frais'],
    ['fci-ca-courant', -100, '11.02 Virement Web S.a.r.l. Fci', 'fci-interne'],
    ['fci-ca-courant', 100, '12.02 Annul. Vir Inst vers Societe Alpha', 'fci-annulation'],
    ['fci-ca-courant', -100, '13.02 Vir Inst vers Boost Invest', 'fci-avances'],
    ['fci-ca-courant', -100, '14.02 Vir Inst vers Jean Dupont Sg', 'fci-gerant-perso'],
    ['fci-ca-courant', 100, '15.02 Virement Ste Alpha | FOURNISSEURS-1Fact 12 Fci', 'fci-ventes'],
    ['fci-ca-courant', 100, '16.02 Intérêts Dat Prof Revenu', 'fci-interets'],
    ['fci-ca-titres', -100, '17.02 Achat Titre Beta', 'fci-titres'],
    ['fci-ca-courant', -100, '18.02 Chèque 12', 'fci-fournisseurs']
  ];
  for (const [compte, montant, libelle, regle] of cas) assert.equal(classer({ compte, montant, libelle }, CFG).regle, regle, libelle);
  assert.equal(classer({ compte: 'fci-ca-courant', montant: 100, libelle: '19.02 Achat Titre Beta' }, CFG).regle, null, 'titres : seulement le compte titres');
});

test('FCI31a-4 : ordre 9 → 8 → 6/10/11, statut fermé, une ligne = une entrée, lignes = Σ statuts', () => {
  const lignes = [
    // virement rejeté puis annulé (même compte, même objet imprimé) : la jambe débit est AUSSI une règle interne → 9 passe avant 8
    L('c|1|1', 'fci-ca-courant', '2025-07-18', -700, '18.07 Virement Vir Inst vers Fci Alpha'),
    L('c|1|2', 'fci-ca-courant', '2025-07-18', 700, '18.07 Annul. Vir Inst vers Fci Alpha'),
    // annulation sans mot commun : pas appariée
    L('c|1|3', 'fci-ca-courant', '2025-07-19', -300, '19.07 Vir Inst vers Gamma'),
    L('c|1|4', 'fci-ca-courant', '2025-07-19', 300, '19.07 Annul. Vir Inst vers Delta'),
    // virement interne : deux jambes sur deux comptes de l'entité
    L('c|1|5', 'fci-ca-courant', '2025-05-01', 900, '01.05 Virement De S.a.r.l. Fci'),
    L('e|2|1', 'fci-ca-excedent', '2025-05-02', -900, '02.05 Virement Web Fci'),
    // jambe interne seule
    L('e|2|2', 'fci-ca-excedent', '2025-06-02', -50, '02.06 Virement Web Fci'),
    // avance : jambe en face dans un autre compte suivi, reste à prouver
    L('c|1|6', 'fci-ca-courant', '2025-08-01', -400, '01.08 Vir Inst vers Boost Invest'),
    // sans règle
    L('c|1|7', 'fci-ca-courant', '2025-08-02', -10, '02.08 Libellé inconnu'),
    // hors exercice : jamais dans le jeu
    L('c|0|1', 'fci-ca-courant', '2024-12-31', -10, '31.12 Libellé inconnu')
  ];
  const autres = [L('x|9|1', 'autre-compte', '2025-08-02', 400, 'Virement recu')];
  const j = jugerBanqueEntite({ an: 2025, lignes, autres, cfg: CFG });
  const s = Object.fromEntries(j.lignes.map((l) => [l.id, l]));
  assert.equal(j.total, 9); assert.equal(new Set(j.lignes.map((l) => l.id)).size, 9);
  assert.equal(s['c|1|1'].statut, 'annulee'); assert.equal(s['c|1|2'].statut, 'annulee');
  assert.equal(s['c|1|3'].statut, 'a-prouver'); assert.equal(s['c|1|4'].statut, 'a-prouver'); assert.equal(s['c|1|4'].raison, RAISONS[9]);
  assert.equal(s['c|1|5'].statut, 'reliee'); assert.equal(s['e|2|1'].statut, 'reliee');
  assert.equal(s['e|2|2'].raison, RAISONS[8]);
  assert.equal(s['c|1|6'].statut, 'a-prouver'); assert.equal(s['c|1|6'].en_face, 'autre-compte'); assert.match(s['c|1|6'].raison, /nature non prouvée.*candidate non prouvée/);
  assert.match(s['c|1|7'].raison, /aucune règle/); assert.equal(j.sansRegle, 2, 'c|1|3 et c|1|7');
  for (const l of j.lignes) { assert.ok(STATUTS.includes(l.statut)); assert.equal(l.statut === 'a-prouver', !!l.raison); }
  assert.equal(STATUTS.reduce((t, k) => t + j.parStatut[k].lignes, 0), j.total);
  assert.equal(STATUTS.reduce((t, k) => t + j.parStatut[k].montant, 0), j.lignes.reduce((t, l) => t + l.montant, 0));
});

test('FCI31a-5 : jeu « classement-fci » : clé stable, colonnes fixes, complet seulement sans à-prouver', () => {
  const lignes = [L('c|1|5', 'fci-ca-courant', '2025-05-01', 900, '01.05 Virement De S.a.r.l. Fci'), L('e|2|1', 'fci-ca-excedent', '2025-05-02', -900, '02.05 Virement Web Fci')];
  const a = jeuBanqueEntite('FCI', 2025, { lignes, releves: 'jeu:releves-fci:2025:x' }, new Date('2026-12-21T10:00:00Z'));
  const b = jeuBanqueEntite('FCI', 2025, { lignes: [...lignes].reverse(), releves: 'jeu:releves-fci:2025:x' }, new Date('2026-12-21T11:00:00Z'));
  assert.equal(a.jeu[0], b.jeu[0]); assert.match(a.jeu[0], /^jeu:classement-fci:2025:/);
  assert.deepEqual(a.jeu[1].colonnes, COLONNES); assert.equal(a.jeu[1].complet, true); assert.equal(nomJeuClassement('FCI'), 'classement-fci');
  assert.throws(() => jeuBanqueEntite('LMNP', 2025, { lignes, releves: 'x' }, new Date()), /sans règles/);
});

test('FCI31a-6 : serveur : relevés incomplets = rien écrit ; complets = jeu écrit une fois puis 0 écriture ; chercher_base lit le jeu', async () => {
  const faits = creerFaits(stockageMemoire());
  const sha = 'a'.repeat(64);
  const rel = (complet) => ({ regle: 'r', version_code: 'v', complet, docs: [{ doc: `doc:${sha}:v1`, compte: 'fci-ca-courant' }], a_prouver: [], compteurs: {} });
  const { cleJeu, cleFin } = await import('../api/_faits.js');
  const j0 = rel(false); await faits.ajouter([[cleJeu('releves-fci', 2025, j0), j0], [cleFin('releves-fci', 2025, new Date('2026-12-21T09:00:00Z')), { jeu: cleJeu('releves-fci', 2025, j0) }]]);
  const journal = async () => new Map([[sha, { releve: {}, lignes: [{ rang: 1, date_op: '2025-03-03', montant: -100, libelle: '03.03 Prlv URSSAF Idf' }] }]]);
  const d = { faits, journal, autres: async () => [], maintenant: new Date('2026-12-21T10:00:00Z') };
  assert.equal((await rangerClassementEntite(2025, 'FCI', d)).ok, false);
  const j1 = rel(true); await faits.ajouter([[cleJeu('releves-fci', 2025, j1), j1], [cleFin('releves-fci', 2025, new Date('2026-12-21T09:30:00Z')), { jeu: cleJeu('releves-fci', 2025, j1) }]]);
  const r1 = await rangerClassementEntite(2025, 'FCI', d);
  assert.equal(r1.ok, true); assert.equal(r1.lignes, 1); assert.equal(r1.aProuver, 1); assert.ok(r1.ecrites > 0);
  const r2 = await rangerClassementEntite(2025, 'FCI', { ...d, maintenant: new Date('2026-12-21T11:00:00Z') });
  assert.equal(r2.ecrites, 0);
  const c = await chercherBanqueEntite(2025, 'FCI', { statut: 'a-prouver' }, '', faits);
  assert.equal(c.lignes.length, 1); assert.equal(c.lignes[0].regle, 'fci-urssaf'); assert.equal(c.enPlus.compteurs.lignes, 1);
  assert.match((await chercherBanqueEntite(2025, 'ZZZ', {}, '', faits)).erreur, /domaine sans règles/);
  assert.equal((await rangerClassementEntite(2025, 'LMNP', d)).ok, false);
});

test('FCI31a-7 : anciennes règles FCI (config/fci.json › releves.regles) figées et marquées abandonnées', () => {
  const c = JSON.parse(fs.readFileSync('config/fci.json', 'utf8'));
  assert.equal(createHash('sha256').update(JSON.stringify(c.releves.regles)).digest('hex'), '00f5cd0ec800d34323242c5cd2b2f551b6b4fba9aa4c6c17aef2a8e19c6fb6f7');
  assert.match(c.releves._abandon, /abandonnées/);
});

test('FCI31a-8 (relecture) : annulation jamais appariée sur le seul nom de l\'entité ou un pied de page ; même objet imprimé = appariée', () => {
  const j = jugerBanqueEntite({ an: 2025, cfg: CFG, lignes: [
    L('c|1|1', 'fci-ca-courant', '2025-07-21', -800, '21.07 Virement Web S.a.r.l. Fci | Page 1 / 2 | Alpha'),
    L('c|1|2', 'fci-ca-courant', '2025-07-22', 800, '22.07 Annul. Vir Inst vers Alpha Fci'),
    L('c|1|3', 'fci-ca-courant', '2025-08-01', -600, '01.08 Virement Vir Inst vers Fci'),
    L('c|1|4', 'fci-ca-courant', '2025-08-01', 600, '01.08 Annul. Vir Inst vers Fci')
  ] });
  const s = Object.fromEntries(j.lignes.map((l) => [l.id, l.statut]));
  assert.equal(s['c|1|1'], 'a-prouver'); assert.equal(s['c|1|2'], 'a-prouver');
  assert.equal(s['c|1|3'], 'annulee'); assert.equal(s['c|1|4'], 'annulee');
});

test('FCI31a-9 (relecture) : statut inconnu refusé ; lignes des autres comptes : URL PostgREST bornée à l\'exercice, paginée, sans les comptes de l\'entité', async () => {
  const faits = creerFaits(stockageMemoire());
  assert.match((await chercherBanqueEntite(2025, 'FCI', { statut: 'relie' }, '', faits)).erreur, /statut inconnu/);
  const urls = [];
  const base = async (u) => { urls.push(u); return urls.length === 1 ? Array.from({ length: 1000 }, (_, i) => ({ compte: 'k', releve: 'r', rang: i, date_op: '2025-01-02', montant: '-1', libelle: 'x' })) : [{ compte: 'k', releve: 'r', rang: 1000, date_op: '2025-01-03', montant: '2', libelle: 'y' }]; };
  const { lignesAutresComptes } = await import('../api/_compta_faits_releves.js');
  const r = await lignesAutresComptes(2025, 'FCI', base);
  assert.equal(r.length, 1001); assert.equal(r[1000].montant, 2); assert.equal(urls.length, 2);
  assert.match(urls[0], /date_op=gte\.2025-01-01&date_op=lte\.2025-12-31/); assert.match(urls[1], /offset=1000/);
  assert.doesNotMatch(urls[0], /fci-ca-/); assert.match(urls[0], /compte=in\.\(/);
});

test('FCI31a-10 (relecture 2) : tiers différent en ligne de suite ou objet générique = jamais une annulation', () => {
  const j = jugerBanqueEntite({ an: 2025, cfg: CFG, lignes: [
    L('c|1|1', 'fci-ca-courant', '2025-07-21', -800, '21.07 Virement Web | Alpha Sas'),
    L('c|1|2', 'fci-ca-courant', '2025-07-22', 800, '22.07 Annul. Virement Web | Beta Sas'),
    L('c|1|3', 'fci-ca-courant', '2025-08-21', -500, '21.08 Virement Web'),
    L('c|1|4', 'fci-ca-courant', '2025-08-22', 500, '22.08 Annul. Web'),
    L('c|1|5', 'fci-ca-courant', '2025-09-21', -300, '21.09 Virement Vir Inst vers Gamma | ¨'),
    L('c|1|6', 'fci-ca-courant', '2025-09-21', 300, '21.09 Annul. Vir Inst vers Gamma | ¨ | ¨')
  ] });
  const s = Object.fromEntries(j.lignes.map((l) => [l.id, l.statut]));
  for (const id of ['c|1|1', 'c|1|2', 'c|1|3', 'c|1|4']) assert.equal(s[id], 'a-prouver', id);
  assert.equal(s['c|1|5'], 'annulee'); assert.equal(s['c|1|6'], 'annulee');
});

test('FCI31a-11 (relecture 3) : un seul mot commun ne fait jamais une annulation ; même objet entier (lignes de suite et références comprises) oui', () => {
  const paires = [
    ['21.07 Vir Inst vers Alpha Holding', '22.07 Annul. Vir Inst vers Beta Holding', false],
    ['21.07 Vir Inst vers Alpha Invest', '22.07 Annul. Vir Inst vers Boost Invest', false],
    ['21.07 Virement Web frais janvier', '22.07 Annul. Virement Web frais mars', false],
    ['21.07 Vir Inst vers Dupont Jean', '22.07 Annul. Vir Inst vers Martin Jean', false],
    ['21.07 Vir Inst vers Alpha | 0001', '22.07 Annul. Vir Inst vers Alpha | 0002', false],
    ['21.07 Virement Web | Alpha', '22.07 Annul. Virement Web | Alpha | ¨', true]
  ];
  for (const [d, c, attendu] of paires) {
    const j = jugerBanqueEntite({ an: 2025, cfg: CFG, lignes: [L('a', 'fci-ca-courant', '2025-07-21', -100, d), L('b', 'fci-ca-courant', '2025-07-22', 100, c)] });
    assert.equal(j.lignes.every((l) => l.statut === 'annulee'), attendu, `${d} / ${c}`);
  }
});

test('FCI31a-12 (relecture 4) : rejet refait, débit rejeté absent, débit postérieur, pied de page, débit « Annul. » : jamais « annulee » sur une supposition', () => {
  const st = (lignes) => Object.fromEntries(jugerBanqueEntite({ an: 2025, cfg: CFG, lignes }).lignes.map((l) => [l.id, l]));
  const A = 'Annul. Vir Inst vers Alpha Conseil', D = 'Virement Vir Inst vers Alpha Conseil';
  // a) débit rejeté absent, nouvel envoi APRÈS l'annulation
  let s = st([L('a', 'fci-ca-courant', '2025-07-21', 100, `21.07 ${A}`), L('d', 'fci-ca-courant', '2025-07-23', -100, `23.07 ${D}`)]);
  assert.equal(s.d.statut, 'a-prouver'); assert.equal(s.a.statut, 'a-prouver');
  // b) débit rejeté le 20, annulation le 21, nouvel envoi le 21 : deux candidats = ambigu
  s = st([L('d1', 'fci-ca-courant', '2025-07-20', -100, `20.07 ${D}`), L('a', 'fci-ca-courant', '2025-07-21', 100, `21.07 ${A}`), L('d2', 'fci-ca-courant', '2025-07-21', -100, `21.07 ${D}`)]);
  for (const k of ['d1', 'a', 'd2']) { assert.equal(s[k].statut, 'a-prouver', k); assert.match(s[k].raison, /ambiguë/, k); }
  // c) trois le même jour, ids 9/10/11
  s = st([L('c|1|9', 'fci-ca-courant', '2025-07-21', -100, `21.07 ${D}`), L('c|1|10', 'fci-ca-courant', '2025-07-21', 100, `21.07 ${A}`), L('c|1|11', 'fci-ca-courant', '2025-07-21', -100, `21.07 ${D}`)]);
  assert.ok(Object.values(s).every((l) => l.statut === 'a-prouver'));
  // pied de page : suite coupée, jamais appariée
  s = st([L('d', 'fci-ca-courant', '2025-07-20', -100, `20.07 ${D} | Page 1 / 2 | x`), L('a', 'fci-ca-courant', '2025-07-21', 100, `21.07 ${A}`)]);
  assert.equal(s.a.statut, 'a-prouver');
  // débit qui commence lui-même par « Annul. »
  s = st([L('d', 'fci-ca-courant', '2025-07-20', -100, `20.07 ${A}`), L('a', 'fci-ca-courant', '2025-07-21', 100, `21.07 ${A}`)]);
  assert.equal(s.a.statut, 'a-prouver');
  // cas simple : un seul débit, avant ou le jour même
  s = st([L('d', 'fci-ca-courant', '2025-07-21', -100, `21.07 ${D}`), L('a', 'fci-ca-courant', '2025-07-21', 100, `21.07 ${A}`)]);
  assert.equal(s.a.statut, 'annulee'); assert.equal(s.d.statut, 'annulee');
});

test('FCI31a-13 : deux virements identiques rejetés et deux annulations le même jour = les quatre lignes annulées', () => {
  const D = '21.07 Virement Vir Inst vers Alpha Conseil', A = '21.07 Annul. Vir Inst vers Alpha Conseil';
  const j = jugerBanqueEntite({ an: 2025, cfg: CFG, lignes: [L('1', 'fci-ca-courant', '2025-07-21', -100, D), L('2', 'fci-ca-courant', '2025-07-21', -100, D), L('3', 'fci-ca-courant', '2025-07-21', 100, A), L('4', 'fci-ca-courant', '2025-07-21', 100, A)] });
  assert.ok(j.lignes.every((l) => l.statut === 'annulee'));
});
