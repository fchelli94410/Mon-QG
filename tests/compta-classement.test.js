// Plan de reconstruction (docs/PLAN-RECONSTRUCTION.md), étape 4 : classement des lignes de banque, juge contre le FEC.
// Données FICTIVES (dépôt public, règle 11).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lireCartesDifferees, jugerCartesDifferees } from '../compta/preuves/releves.js';
import { lireFec, priseParSource } from '../compta/preuves/intermediaires.js';
import { controlerConfig, classer, unites, jugerClassement, apparier, apparierGroupes, ecartsClassement, sansPied } from '../compta/preuves/classement.js';

const lire = (/** @type {string} */ f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const ligne = (/** @type {string} */ g, /** @type {[string, number][]} */ m) => { let s = g; for (const [v, fin] of m) s = s.padEnd(fin - v.length) + v; return s; };
const ENTETE = ligne('                  Libellé des opérations', [['Débit', 110], ['Crédit', 130]]);

test('carte à débit différé : achats lus jusqu\'au montant prélevé, remboursement en crédit, suite de page', () => {
  const t = [
    'Nouveau solde créditeur au 30.04.2025',
    'Mr X - Carte n° 123456xxxxxxxx42',
    ENTETE,
    ligne(' 12.04            Magasin A', [['10,00', 110]]),
    '                  ligne de suite sans date',
    ligne(' 13.04            Magasin B', [['5,50', 110]]),
    '\fMr X - Carte n° 123456xxxxxxxx42 (suite)',
    ENTETE,
    ligne(' 14.04            Remboursement C', [['2,50', 130]]),
    ligne('                                                            Montant prélevé au 30.04.2025', [['13,00', 110]]),
  ].join('\n');
  const b = lireCartesDifferees(t);
  assert.equal(b.length, 1);
  assert.deepEqual(b[0].ops.map((o) => [o.date, o.montant, o.libelle]), [['2025-04-12', -1000, 'Magasin A'], ['2025-04-13', -550, 'Magasin B'], ['2025-04-14', 250, 'Remboursement C']]);
  assert.equal(b[0].preleve, -1300); assert.equal(b[0].preleveLe, '2025-04-30'); assert.equal(b[0].carte, '42');
  const ops = [{ date: '2025-04-30', montant: -1300, libelle: 'Prlv Dépenses Carte X1142', rang: 7 }, { date: '2025-04-30', montant: -1300, libelle: 'Autre', rang: 8 }];
  assert.deepEqual(jugerCartesDifferees(b, ops), { ok: true, ecarts: [], ventilees: [7] });
  // « crédité » : remboursements > achats
  const c = lireCartesDifferees(t.replace(/Montant prélevé/, 'Montant crédité'));
  assert.equal(c[0].preleve, 1300);
});

test('carte à débit différé : somme fausse, ligne absente, ligne de carte sans détail = écarts sans montant', () => {
  const blocs = [{ carte: '42', preleveLe: '2025-04-30', preleve: -1300, ops: [{ date: '2025-04-12', montant: -1000, libelle: 'A', page: 1 }] }];
  const j = jugerCartesDifferees(blocs, [{ date: '2025-05-30', montant: -900, libelle: 'Prlv Dépenses Carte X1142', rang: 3 }]);
  assert.equal(j.ok, false);
  assert.deepEqual(j.ventilees, [null]);
  assert.equal(j.ecarts.length, 2, 'somme fausse : la ligne n\'est pas ventilée ; la ligne de carte reste sans détail');
  for (const e of j.ecarts) assert.ok(!/\d+[,.]\d\d/.test(e));
});

const CFG = {
  fenetreJours: 366, journauxHorsJuge: ['AN'], comptesJuges: ['626100'],
  prets: [{ id: 'p1', bien: 'b1', comptes: ['164100'] }],
  quotesParts: {},
  regles: [
    { id: 'box', comptes: ['CA'], sens: 'debit', libelle: 'Prlv Orange', categorie: { type: 'lmnp', compte: '626100', bien: 'b1' }, source: 'facture' },
    { id: 'loyer', libelle: 'loyer société', categorie: { type: 'lmnp', compte: '706300', bien: 'b1' }, source: 'bail' },
    { id: 'pret', libelle: 'Ech Pret 001', categorie: { type: 'pret', pret: 'p1' }, source: 'tableau' },
    { id: 'vie', sens: 'debit', libelle: 'boulangerie', categorie: { type: 'perso', raison: 'vie privée' }, source: 'règle' },
  ],
};

test('règles : contrôle (pas de montant ni de date dans un motif), première règle qui convient, rien par défaut', () => {
  assert.deepEqual(controlerConfig(CFG), []);
  const mauvais = controlerConfig({ ...CFG, regles: [...CFG.regles, { id: 'box', libelle: 'loyer 799,00', categorie: { type: 'lmnp' }, source: '' }, { id: 'x', libelle: '([', categorie: { type: 'inconnu' }, source: 's' }, { id: 'y', libelle: 'impots 2025', categorie: { type: 'perso', exception: true }, source: 's' }] });
  assert.ok(mauvais.length >= 6, mauvais.join(' | '));
  assert.ok(mauvais.some((m) => /année/.test(m)) && mauvais.some((m) => /exception sans pièce/.test(m)));
  assert.equal(classer({ compte: 'CA', montant: -4099, libelle: 'Prlv Orange SA' }, CFG).regle, 'box');
  assert.equal(classer({ compte: 'CA', montant: 4099, libelle: 'Prlv Orange SA' }, CFG).regle, null, 'sens respecté');
  assert.equal(classer({ compte: 'SG', montant: -4099, libelle: 'Prlv Orange SA' }, CFG).regle, null, 'compte respecté');
  assert.equal(classer({ compte: 'SG', montant: -350, libelle: 'CARTE BOULANGERIE' }, CFG).regle, 'vie');
  assert.equal(classer({ compte: 'SG', montant: -350, libelle: 'Inconnu' }, CFG).regle, null, 'jamais deviné (règle 2)');
  // quote-part sans taux prouvé : la ligne attend sa pièce, jamais 100 % LMNP
  const qp = { ...CFG, quotesParts: { b1: { taux: null, raison: 'à prouver' } }, regles: [{ id: 'copro', libelle: 'Sdc', categorie: { type: 'lmnp', compte: '614000', quotePart: 'b1' }, source: 's' }] };
  assert.deepEqual(controlerConfig(qp), []);
  assert.equal(classer({ compte: 'CA', montant: -100, libelle: 'Prlv Sdc' }, qp).categorie.type, 'piece');
  assert.equal(classer({ compte: 'CA', montant: -100, libelle: 'Prlv Sdc' }, { ...qp, quotesParts: { b1: { taux: 0.5 } } }).categorie.type, 'lmnp');
});

test('unités : la ligne ventilée est remplacée par ses parts (clé relevé + rang)', () => {
  const l = [{ compte: 'CA', releve: 'e1', rang: 2, date: '2025-04-30', montant: -1300, libelle: 'Prlv Dépenses Carte X1142' }, { compte: 'CA', releve: 'e1', rang: 3, date: '2025-04-30', montant: -50, libelle: 'x' }];
  const u = unites(l, [{ ligne: { compte: 'CA', releve: 'e1', rang: 2 }, parts: [{ date: '2025-04-12', montant: -1000, libelle: 'A' }, { date: '2025-04-13', montant: -300, libelle: 'B' }] }]);
  assert.deepEqual(u.map((x) => [x.id, x.part, x.montant, x.dateAchat || null]), [['CA|e1|2', 1, -1000, '2025-04-12'], ['CA|e1|2', 2, -300, '2025-04-13'], ['CA|e1|3', 0, -50, null]]);
});

test('appariement : un mois sans ligne ne décale pas les autres ; groupes ; écritures annulées', () => {
  const mois = (/** @type {number} */ m) => `2025-${String(m).padStart(2, '0')}-13`;
  const fecL = [1, 2, 3, 4, 5, 6].map((m) => ({ date: mois(m), montant: 100 }));
  const ban = [1, 2, 3, 5, 6].map((m) => ({ date: mois(m), montant: 100 }));
  assert.deepEqual(apparier(fecL, ban, 366).gauche.map((x) => x.date), [mois(4)]);
  const g = apparierGroupes({
    gauche: [{ date: '2025-12-31', montant: 300, libelle: 'LOYER 2025' }, { date: '2025-12-31', montant: 50, libelle: 'X' }, { date: '2025-12-31', montant: -50, libelle: 'X' }, { date: '2025-04-03', montant: 80, libelle: 'H' }, { date: '2025-04-03', montant: 20, libelle: 'H' }],
    droite: [{ date: '2025-01-10', montant: 100, regle: 'loyer' }, { date: '2025-02-10', montant: 100, regle: 'loyer' }, { date: '2025-03-10', montant: 100, regle: 'loyer' }, { date: '2025-04-20', montant: 100, regle: 'hono' }],
  });
  assert.equal(g.gauche.length, 0); assert.equal(g.droite.length, 0); assert.equal(g.annulees.length, 2); assert.equal(g.groupes.length, 2);
});

test('juge : compte juste au centime, prêt par crédits du 164, écart sans montant, écritures prises à l\'étape 3 exclues', () => {
  const fec = [
    ...[1, 2].map((m) => ({ num: `a${m}`, date: `2025-0${m}-20`, compte: '626100', libelle: 'ORANGE', debit: 4099, credit: 0, journal: 'AC' })),
    { num: 'r1', date: '2025-01-05', compte: '164100', libelle: 'Echéance', debit: 0, credit: 57123, journal: 'OD' },
    { num: 'r1', date: '2025-01-05', compte: '164100', libelle: 'Echéance', debit: 47000, credit: 0, journal: 'OD' },
    { num: 'n', date: '2025-01-01', compte: '626100', libelle: 'A NOUVEAU', debit: 1, credit: 0, journal: 'AN' },
    { num: 's', date: '2025-06-01', compte: '626100', libelle: 'GERANT', debit: 5, credit: 0, journal: 'AC' },
  ];
  const us = unites([
    { compte: 'CA', releve: 'e', rang: 1, date: '2025-01-28', montant: -4099, libelle: 'Prlv Orange SA' },
    { compte: 'CA', releve: 'e', rang: 2, date: '2025-02-28', montant: -4099, libelle: 'Prlv Orange SA' },
    { compte: 'CA', releve: 'e', rang: 3, date: '2025-03-28', montant: -4099, libelle: 'Prlv Orange SA' },
    { compte: 'CA', releve: 'e', rang: 4, date: '2025-01-05', montant: -57123, libelle: 'Ech Pret 001' },
    { compte: 'CA', releve: 'e', rang: 5, date: '2025-01-06', montant: -200, libelle: 'Boulangerie' },
    { compte: 'CA', releve: 'e', rang: 6, date: '2024-12-30', montant: -200, libelle: 'Inconnu' },
  ]);
  const j = jugerClassement({ unites: us, fec, cfg: CFG, an: 2025, prisParSource: (l) => l.libelle === 'GERANT' });
  assert.equal(j.unites, 5, 'année seule'); assert.equal(j.aClasser.length, 0); assert.equal(j.exceptions, 0);
  const box = j.parCompte.find((c) => c.compte === '626100');
  assert.equal(box.fecSeul.length, 0); assert.equal(box.banqueSeule.length, 1);
  const pret = j.parCompte.find((c) => c.compte === 'pret:p1');
  assert.equal(pret.fecSeul.length + pret.banqueSeule.length, 0);
  const e = ecartsClassement(j);
  assert.deepEqual(e.map((x) => x.cle), ['626100']);
  assert.ok(!/\d+[,.]\d\d/.test(e[0].raison)); assert.ok(!e[0].raison.includes('4099'));
  assert.match(e[0].valeur, /^sha256:[0-9a-f]{64}$/, 'condensé envoyé au serveur (jamais la liste)');
  assert.notEqual(e[0].valeur, ecartsClassement({ ...j, parCompte: j.parCompte.map((c) => (c.compte === '626100' ? { ...c, banqueSeule: [{ ...c.banqueSeule[0], montant: 1 }] } : c)) })[0].valeur, 'un montant changé change la valeur');
});

test('FEC : colonne JournalCode lue ; écriture prise par une source de l\'étape 3', () => {
  const t = ['JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit',
    'AC\tAchats\t1\t20250120\t622620\tx\t\t\tp\t20250120\tCLEERZ JANV\t10,00\t0,00'].join('\n');
  const f = lireFec(t);
  assert.equal(f[0].journal, 'AC');
  const pris = priseParSource([{ fec: { libelle: 'cleerz', totaux: { commission: { comptes: ['622620'] } } } }]);
  assert.equal(pris(f[0]), true);
  assert.equal(pris({ ...f[0], compte: '606100' }), false);
});

test('config réelle : règles valides, sans montant ni numéro de compte complet ; robot et workflow sans montant au journal', () => {
  const cfg = JSON.parse(lire('config/classement.json'));
  assert.deepEqual(controlerConfig(cfg), []);
  assert.ok(!/\d+,\d\d\b/.test(JSON.stringify(cfg.regles)), 'aucun montant dans les règles (règle 3)');
  // règle 11 : aucun numéro de contrat, de prêt ou d'avis complet (au plus 8 chiffres de suite), aucune adresse de bien
  assert.ok(!/\d{7,}/.test(JSON.stringify(cfg)), 'aucun numéro complet (au plus 6 chiffres de suite)');
  assert.ok(!/\b(rue|blvd|boulevard|avenue|R\\\.? Du)\b/i.test(JSON.stringify(cfg.regles)), 'aucune adresse');
  const y = lire('.github/workflows/compta-classement.yml');
  assert.match(y, /contents: read/); assert.match(y, /poppler-utils/); assert.match(y, /compta\/preuves\/classement\.mjs/);
  const code = lire('compta/preuves/classement.mjs');
  assert.ok(!/console\.log\([^)]*\b(libelle|montant|fi\.nom)\b/.test(code), 'aucun libellé, montant ni nom de fichier imprimé');
  assert.match(lire('api/compta.js'), /compta-\(intermediaires\|journal\|classement\)/);
});

test('pied de page collé au libellé retiré avant les règles ; virement interne sans autre jambe = écart ; pièces attendues = écart', () => {
  assert.equal(sansPied('Virement Web Dupont | Page 1 / 3 | Banque X Titulaire Y'), 'Virement Web Dupont');
  assert.equal(sansPied('Prlv Orange SA'), 'Prlv Orange SA');
  const cfg = { ...CFG, regles: [
    { id: 'int', libelle: 'titulaire', categorie: { type: 'interne' }, source: 's' },
    { id: 'pc', libelle: 'magasin', categorie: { type: 'piece', raison: 'ticket' }, source: 's' },
  ] };
  assert.equal(classer({ compte: 'CA', montant: -100, libelle: 'Virement Web Dupont | Page 1 / 3 | Titulaire' }, cfg).regle, null, 'le pied ne classe pas la ligne');
  const us = unites([
    { compte: 'CA', releve: 'e', rang: 1, date: '2025-12-31', montant: -500, libelle: 'vers titulaire' },
    { compte: 'SG', releve: 'f', rang: 1, date: '2026-01-02', montant: 500, libelle: 'de titulaire' },
    { compte: 'CA', releve: 'e', rang: 2, date: '2025-06-01', montant: -300, libelle: 'vers titulaire' },
    { compte: 'CA', releve: 'e', rang: 3, date: '2025-06-02', montant: -10, libelle: 'magasin' },
  ]);
  const j = jugerClassement({ unites: us, fec: [], cfg, an: 2025 });
  const it = j.parCompte.find((c) => c.compte === 'interne');
  assert.equal(it.banqueSeule.length, 1, 'arrivée en janvier suivant acceptée ; la sortie sans arrivée reste');
  assert.deepEqual(ecartsClassement(j).map((e) => e.cle), ['pieces', 'interne']);
});
