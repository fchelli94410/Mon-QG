// Lot FCI-B3-34-2a1 (22/12/2026) : jugement de liquidation judiciaire lu (procédure du dispositif, date du titre, SIREN du débiteur nommé).
// Textes INVENTÉS (dépôt public) : société « SARL EXEMPLE », SIREN à clé de Luhn juste 732829320, autre SIREN 552100554.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lireJugement, champsJugement, jeuJur } from '../compta/faits/juridique.js';
import { VERSIONS } from '../compta/faits/pieces-entite.js';

const LETTRE = 'GREFFE DU TRIBUNAL DE COMMERCE DE VILLE\nAFFAIRE n° 2099J00001\nVille, le 4 septembre 2025\nCOMMUNICATION DU JUGEMENT DE CONVERSION EN LIQUIDATION JUDICIAIRE\nMaître, veuillez trouver la copie du jugement du 26 Août 2025.\n';
const ENTETE = (date = '26 Août 2025', debiteur = 'SARL EXEMPLE  1 rue de la Paix 75000 VILLE\nRCS VILLE : 732829320 2007 B 1234') =>
  `TRIBUNAL DE\nCOMMERCE\nJUGEMENT DU ${date}\nN° RG: 2099L00001\nMandataire judiciaire: SELARL MANDATAIRE\nDEBITEUR\n${debiteur}\nReprésentant légal : M. Personne\nCOMPOSITION DU TRIBUNAL\nPar jugement en date du 4 juin 2025, le tribunal a ouvert une procédure de redressement judiciaire. L’administrateur demande au tribunal de prononcer la liquidation judiciaire de l'entreprise. Le passif est conséquent et la situation est difficile, ce qui justifie la mesure demandée par les organes.\n`;
const DISPO_LJ = 'PAR CES MOTIFS\nLe tribunal,\nMet fin à la période d\'observation et prononce la liquidation judiciaire de la SARL EXEMPLE,\nNomme le liquidateur,\nFixe à 2 ans le délai au terme duquel la clôture de la procédure devra être examinée.\n';
const ok = LETTRE + ENTETE() + DISPO_LJ;

test('342a1-1 conversion en liquidation : procédure, date du titre (pas la lettre ni le « jugement du » cité), SIREN du débiteur', () => {
  const r = lireJugement(ok);
  assert.deepEqual(r.refus, []);
  assert.equal(r.procedure, 'liquidation');
  assert.equal(r.date_jugement, '2025-08-26');
  assert.equal(r.siren_debiteur, '732829320');
  const c = champsJugement(r);
  assert.equal(c.piece, 'jugement');
  assert.ok(!('refus' in c));
  for (const k of Object.keys(c)) assert.ok(!/nature|societe|entite|exercice/.test(k), k);
});

test('342a1-2 liquidation d\'emblée et dispositif « convertit … en liquidation judiciaire »', () => {
  const a = lireJugement(ENTETE() + 'PAR CES MOTIFS\nLe tribunal ouvre une procédure de liquidation judiciaire à l\'égard de la SARL EXEMPLE,\nDésigne le liquidateur.\n');
  assert.deepEqual([a.refus, a.procedure], [[], 'liquidation']);
  const b = lireJugement(ENTETE() + 'PAR CES MOTIFS\nLe tribunal convertit la procédure de redressement judiciaire de la SARL EXEMPLE en liquidation judiciaire.\n');
  assert.deepEqual([b.refus, b.procedure], [[], 'liquidation']);
});

test('342a1-3 liquidation citée hors du dispositif, rejet, « n\'y avoir lieu », sauvegarde, PAR CES MOTIFS absent : refus', () => {
  const motifsSeuls = lireJugement(ENTETE() + 'PAR CES MOTIFS\nLe tribunal proroge la période d\'observation de la SARL EXEMPLE.\n');
  assert.equal(motifsSeuls.procedure, null); assert.match(motifsSeuls.refus.join(), /dispositif/);
  const nya = lireJugement(ENTETE() + 'PAR CES MOTIFS\nDit n\'y avoir lieu à prononcer la liquidation judiciaire de la SARL EXEMPLE.\n');
  assert.equal(nya.procedure, null); assert.match(nya.refus.join(), /non affirmative/);
  const sauv = lireJugement(ENTETE() + 'PAR CES MOTIFS\nOuvre une procédure de sauvegarde à l\'égard de la SARL EXEMPLE.\n');
  assert.equal(sauv.procedure, null); assert.match(sauv.refus.join(), /sauvegarde/);
  const sans = lireJugement(ENTETE() + 'Le tribunal prononce la liquidation judiciaire de la SARL EXEMPLE.\n');
  assert.equal(sans.procedure, null); assert.match(sans.refus.join(), /PAR CES MOTIFS/);
  const clos = lireJugement(ENTETE() + 'PAR CES MOTIFS\nPrononce la clôture pour insuffisance d\'actif de la liquidation judiciaire de la SARL EXEMPLE.\n');
  assert.equal(clos.procedure, null); assert.match(clos.refus.join(), /clôture/);
});

test('342a1-4 redressement seul lu comme « redressement »', () => {
  const r = lireJugement(ENTETE() + 'PAR CES MOTIFS\nLe tribunal ouvre une procédure de redressement judiciaire à l\'égard de la SARL EXEMPLE.\n');
  assert.deepEqual([r.refus, r.procedure], [[], 'redressement']);
});

test('342a1-5 date : deux titres différents, aucun titre, titre en minuscules, date impossible ou future : refus', () => {
  assert.match(lireJugement(ENTETE() + ENTETE('27 Août 2025') + DISPO_LJ).refus.join(), /date du jugement/);
  assert.match(lireJugement(ENTETE().replace('JUGEMENT DU', 'AUDIENCE DU') + DISPO_LJ).refus.join(), /date du jugement/);
  assert.match(lireJugement(ENTETE().replace('JUGEMENT DU', 'Jugement du') + DISPO_LJ).refus.join(), /date du jugement/);
  assert.match(lireJugement(ENTETE('31 Février 2025') + DISPO_LJ).refus.join(), /date du jugement/);
  assert.match(lireJugement(ENTETE('1 Janvier 2999') + DISPO_LJ, new Date('2026-12-22T00:00:00Z')).refus.join(), /future/);
});

test('342a1-6 SIREN : absent, clé fausse, deux SIREN, SIREN d\'un autre seul, débiteur non nommé : refus', () => {
  const sans = lireJugement(ENTETE('26 Août 2025', 'SARL EXEMPLE 1 rue de la Paix') + DISPO_LJ);
  assert.equal(sans.siren_debiteur, null); assert.match(sans.refus.join(), /SIREN du débiteur/);
  assert.match(lireJugement(ENTETE('26 Août 2025', 'SARL EXEMPLE\nRCS VILLE : 732829321') + DISPO_LJ).refus.join(), /SIREN du débiteur/);
  assert.match(lireJugement(ENTETE('26 Août 2025', 'SARL EXEMPLE\nRCS VILLE : 732829320\nRCS VILLE : 552100554') + DISPO_LJ).refus.join(), /SIREN du débiteur/);
  // seul SIREN imprimé : celui du liquidateur, hors du bloc du débiteur
  const autre = lireJugement(ENTETE('26 Août 2025', 'SARL EXEMPLE 1 rue de la Paix').replace('SELARL MANDATAIRE', 'SELARL MANDATAIRE RCS VILLE : 552100554') + DISPO_LJ);
  assert.equal(autre.siren_debiteur, null);
  // bloc du débiteur d'une autre société que celle du dispositif
  const nom = lireJugement(ENTETE('26 Août 2025', 'SAS AUTRE\nRCS VILLE : 732829320') + DISPO_LJ);
  assert.equal(nom.siren_debiteur, null); assert.match(nom.refus.join(), /débiteur/);
});

test('342a1-7 texte vide ou trop court : refus « jugement illisible »', () => {
  assert.match(lireJugement('').refus.join(), /illisible/);
  assert.match(lireJugement('JUGEMENT DU 1 Mars 2025').refus.join(), /illisible/);
});

// ---- jeu jur : section « procedures » à part, aucun choix, doublon d'empreinte, nom ≠ date lue, autres pièces inchangées
const SHA = (c) => c.repeat(64);
const docJ = (sha, nom, texte = ok, origine = 'texte') => {
  const c = champsJugement(lireJugement(texte));
  return { doc: [`doc:${sha}:${VERSIONS.jur}`, { nom, origine }], nom, faits: [[`fait:jur:${sha}:o4:${VERSIONS.jur}`, { date: null, champs: c }]] };
};
const CFG = { siren_entite: '999999999', motifs: { jugement: /^\d{4}-\d\d-\d\d - Jugement .*\.pdf$/ } };

test('342a1-8 jeu : jugement lu listé dans procedures, raisons à part (pas dans a_prouver du jeu), appel non vu en limites', () => {
  const j = jeuJur([docJ(SHA('a'), '2025-08-26 - Jugement liquidation - X.pdf')], 2025, CFG, VERSIONS.jur, new Date('2026-12-22T00:00:00Z'));
  assert.equal(j.procedures.lus.length, 1);
  assert.deepEqual([j.procedures.lus[0].procedure, j.procedures.lus[0].date_jugement, j.procedures.lus[0].siren_debiteur, j.procedures.lus[0].origine], ['liquidation', '2025-08-26', '732829320', 'texte']);
  assert.deepEqual(j.procedures.a_prouver, []);
  assert.ok(!j.a_prouver.some((x) => /jugement/i.test(x)));
  assert.ok(j.limites.some((x) => /appel/.test(x)));
});

test('342a1-9 jeu : même empreinte sous deux noms = une pièce ; deux jugements différents = deux listés, aucun choix', () => {
  const a = docJ(SHA('a'), '2025-08-26 - Jugement liquidation - X.pdf'), a2 = docJ(SHA('a'), '2025-08-26 - Jugement liquidation copie - X.pdf');
  const j1 = jeuJur([a, a2], 2025, CFG, VERSIONS.jur, new Date('2026-12-22T00:00:00Z'));
  assert.equal(j1.procedures.lus.length, 1);
  const b = docJ(SHA('b'), '2025-08-26 - Jugement autre - X.pdf', LETTRE + ENTETE() + DISPO_LJ + ' ');
  const j2 = jeuJur([a, b], 2025, CFG, VERSIONS.jur, new Date('2026-12-22T00:00:00Z'));
  assert.equal(j2.procedures.lus.length, 2);
  assert.ok(!('retenu' in j2.procedures));
});

test('342a1-10 jeu : date du nom ≠ date lue, refus du lecteur, OCR signalé ; motif non réglé = pas de section', () => {
  const j = jeuJur([docJ(SHA('c'), '2025-08-27 - Jugement - X.pdf'), docJ(SHA('d'), '2025-08-26 - Jugement - X.pdf', ''), docJ(SHA('e'), '2025-08-26 - Jugement scan - X.pdf', ok, 'ocr')], 2025, CFG, VERSIONS.jur, new Date('2026-12-22T00:00:00Z'));
  assert.equal(j.procedures.lus.length, 1);
  assert.equal(j.procedures.lus[0].origine, 'ocr');
  assert.ok(j.procedures.a_prouver.some((x) => /date du nom/.test(x)));
  assert.ok(j.procedures.a_prouver.some((x) => /illisible/.test(x)));
  const sans = jeuJur([docJ(SHA('a'), '2025-08-26 - Jugement - X.pdf')], 2025, { siren_entite: '999999999', motifs: {} }, VERSIONS.jur, new Date('2026-12-22T00:00:00Z'));
  assert.equal(sans.procedures, null);
});

test('342a1-11 version du lecteur changée (nouveaux faits à côté des anciens)', () => {
  assert.equal(VERSIONS.jur, 'jur-entite-v5');
});

// ---- relecture du code 1 (« non ») : chaque erreur trouvée devient un test
test('342a1-12 décisions non affirmatives sur la liquidation : refus', () => {
  for (const d of [
    'Rejette la demande tendant à ce que soit prononcée la liquidation judiciaire de la SARL EXEMPLE.',
    'Dit qu\'il n\'y a pas lieu de prononcer la liquidation judiciaire de la SARL EXEMPLE.',
    'Refuse de prononcer la liquidation judiciaire de la SARL EXEMPLE.',
    'Infirme le jugement qui prononce la liquidation judiciaire de la SARL EXEMPLE.',
    'Rappelle que le jugement prononce la liquidation judiciaire de la SARL EXEMPLE.',
  ]) {
    const r = lireJugement(ENTETE() + 'PAR CES MOTIFS\n' + d + '\n');
    assert.equal(r.procedure, null, d); assert.ok(r.refus.length, d);
  }
});

test('342a1-13 dénomination : tronquée, plus longue dans le bloc, société citée comme présidente : refus', () => {
  const sarl = lireJugement(ENTETE('26 Août 2025', 'SAS AUTRE 2 rue X\nRCS VILLE : 552100554') + 'PAR CES MOTIFS\nPrononce la liquidation judiciaire de la S.A.R.L. EXEMPLE,\n');
  assert.equal(sarl.siren_debiteur, null);
  const holding = lireJugement(ENTETE('26 Août 2025', 'SARL EXEMPLE HOLDING 1 rue X\nRCS VILLE : 552100554') + DISPO_LJ);
  assert.equal(holding.siren_debiteur, null); assert.match(holding.refus.join(), /identification/);
  const pres = lireJugement(ENTETE('26 Août 2025', 'SAS AUTRE, présidée par la SARL EXEMPLE\nRCS VILLE : 552100554') + DISPO_LJ);
  assert.equal(pres.siren_debiteur, null);
});

test('342a1-14 RCS d\'un tiers dans le bloc du débiteur (banque) : ignoré, refus faute de RCS du débiteur', () => {
  const r = lireJugement(ENTETE('26 Août 2025', 'SARL EXEMPLE 1 rue X\nen présence de sa banque RCS VILLE : 552100554') + DISPO_LJ);
  assert.equal(r.siren_debiteur, null); assert.match(r.refus.join(), /SIREN du débiteur/);
});

test('342a1-15 pas de faux refus : dépens « n\'y avoir lieu », « sauvegarde des intérêts » hors procédure, simplifiée, « à l\' égard » OCR, nom puis saut de ligne', () => {
  const a = lireJugement(ENTETE() + DISPO_LJ + 'Dit n\'y avoir lieu à statuer sur les dépens.\nOrdonne toute mesure de sauvegarde des intérêts des créanciers.\n');
  assert.deepEqual([a.refus, a.procedure], [[], 'liquidation']);
  const b = lireJugement(ENTETE() + 'PAR CES MOTIFS\nOuvre une procédure de liquidation judiciaire simplifiée à l\' égard de la SARL EXEMPLE\nNomme le liquidateur.\n');
  assert.deepEqual([b.refus, b.procedure, b.siren_debiteur], [[], 'liquidation', '732829320']);
});

// ---- relecture du code 2 (« non ») : chaque erreur trouvée devient un test
test('342a1-16 RCS d\'un autre intervenant après le débiteur sans RCS propre : refus', () => {
  for (const tiers of ['REQUERANT\nBANQUE Y SA\nRCS VILLE : 552100554', 'CREANCIER POURSUIVANT\nURSSAF\nRCS VILLE : 552100554', 'Représentée par sa présidente la SAS AUTRE\nRCS VILLE : 552100554']) {
    const r = lireJugement(ENTETE('26 Août 2025', `SARL EXEMPLE 1 rue X\n${tiers}`) + DISPO_LJ);
    assert.equal(r.siren_debiteur, null, tiers); assert.match(r.refus.join(), /SIREN du débiteur/, tiers);
  }
});

test('342a1-17 dénomination suivie d\'autre chose qu\'une adresse (« SARL EXEMPLE 2 ») : refus ; virgule puis adresse : lu', () => {
  assert.equal(lireJugement(ENTETE('26 Août 2025', 'SARL EXEMPLE 2\nRCS VILLE : 552100554') + DISPO_LJ).siren_debiteur, null);
  assert.equal(lireJugement(ENTETE('26 Août 2025', 'SARL EXEMPLE, 1 rue X\n75000 VILLE\nRCS VILLE : 732829320') + DISPO_LJ).siren_debiteur, '732829320');
});

test('342a1-18 tournures conditionnelles ou demandes : refus', () => {
  for (const d of ['Dit que faute de règlement, le tribunal statuera et prononce la liquidation judiciaire de la SARL EXEMPLE.', 'Dit mal fondée la demande visant à ce que\nLe tribunal prononce la liquidation judiciaire de la SARL EXEMPLE.']) {
    const r = lireJugement(ENTETE() + 'PAR CES MOTIFS\n' + d + '\n');
    assert.equal(r.procedure, null, d);
  }
});

test('342a1-19 même empreinte sous deux noms dont un à la mauvaise date : raison pour ce nom', () => {
  const a = docJ(SHA('a'), '2025-08-26 - Jugement liquidation - X.pdf'), a2 = docJ(SHA('a'), '2025-08-27 - Jugement liquidation copie - X.pdf');
  const j = jeuJur([a, a2], 2025, CFG, VERSIONS.jur, new Date('2026-12-22T00:00:00Z'));
  assert.equal(j.procedures.lus.length, 0);
  assert.ok(j.procedures.a_prouver.some((x) => /2025-08-27.*date du nom/.test(x)));
});

// ---- relecture du code 3 (« non ») : listes blanches ; chaque cas trouvé devient un test
test('342a1-20 tiers sans forme ni rôle écrit (banque, demandeur, intervenant, bailleur, contre) après un débiteur sans RCS : refus', () => {
  for (const t of ['BNP PARIBAS', 'SOCIETE GENERALE', 'DEMANDEUR\nCAISSE EPARGNE', 'INTERVENANT\nMUTUELLE Y', 'ENTRE\nBAILLEUR Y', 'CONTRE']) {
    const r = lireJugement(ENTETE('26 Août 2025', `SARL EXEMPLE 1 rue X\n${t}\nRCS VILLE : 552100554`) + DISPO_LJ);
    assert.equal(r.siren_debiteur, null, t);
  }
  const fin = lireJugement(ENTETE('26 Août 2025', 'SARL EXEMPLE 1 rue X 75000 VILLE\nBNP PARIBAS\nRCS VILLE : 552100554') + DISPO_LJ);
  assert.equal(fin.siren_debiteur, null);
});

test('342a1-21 ligne d\'identification avec un autre intervenant après l\'adresse : refus', () => {
  for (const l of ['SARL EXEMPLE 1 rue X représentée par la SAS AUTRE', 'SARL EXEMPLE 1 rue X, demandeur : BANQUE Y']) {
    assert.equal(lireJugement(ENTETE('26 Août 2025', `${l}\nRCS VILLE : 552100554`) + DISPO_LJ).siren_debiteur, null, l);
  }
});

test('342a1-22 conditionnels sur plusieurs lignes ou clauses : refus', () => {
  for (const d of ['A défaut de paiement dans le mois,\nprononce la liquidation judiciaire de la SARL EXEMPLE.', 'Dit que, à défaut de paiement,\nLe tribunal prononce la liquidation judiciaire de la SARL EXEMPLE.',
    'Dit qu\'à défaut de paiement le tribunal\nPrononce la liquidation judiciaire de la SARL EXEMPLE.', 'Infirme le jugement en ce qu\'il,\nprononce la liquidation judiciaire de la SARL EXEMPLE.', 'Rejette le plan ;\net prononce la liquidation judiciaire de la SARL EXEMPLE.']) {
    assert.equal(lireJugement(ENTETE() + 'PAR CES MOTIFS\n' + d + '\n').procedure, null, d);
  }
});

test('342a1-23 adresse sur plusieurs lignes (voie, code postal) : lu', () => {
  const r = lireJugement(ENTETE('26 Août 2025', 'SARL EXEMPLE\n1 rue de la Paix\n75000 VILLE\nRCS VILLE : 732829320') + DISPO_LJ);
  assert.deepEqual([r.refus, r.siren_debiteur], [[], '732829320']);
});
