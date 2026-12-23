// Lot base 3g (21/12/2026) : factures de l'étape 3 (Cleerz, Booking, conciergerie) rangées en faits (compta/faits/factures.js,
// api/_compta_faits_factures.js, op POST facturefaits du robot « Comptes intermédiaires »). Tests écrits AVANT le code.
// Un fait = une valeur IMPRIMÉE (position dans le texte « -layout » + empreinte du texte) ; le jeu porte bien, exercice, totaux et
// comparaison aux faits « fec » du jeu actif ; champ absent ou bien inconnu = « à prouver », jamais 0 ni « complet » faux ;
// 2e passage = 0 lecture, 0 écriture. Données inventées (dépôt public), à la mise en page des vraies pièces.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { faitsFacture, jeuFacture, LECTEURS_FACTURES } from '../compta/faits/factures.js';
import { rangerFacture } from '../api/_compta_faits_factures.js';
import { lignesPlateforme } from '../api/_compta_faits_plateformes.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';
import { lireFactureCleerz, lireFactureBooking, lireFactureConciergerieArles } from '../compta/preuves/pieces.js';

const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
const CLEERZ = (/** @type {{ ttc?: string, sansComm?: boolean, deuxTtc?: boolean }} */ o = {}) => [
  'FACTURE FICTIVE', 'Client : Prénomfictif Nomfictif, 1 rue Fictive', 'Date d\'émission    04 fév. 2025',
  ...(o.sansComm ? [] : ['Prestations de conciergerie         1          100,00 €          120,00 €']),
  'Ménage                              1           50,00 €           60,00 €',
  `Total TTC ${o.ttc || '180,00'} €`, ...(o.deuxTtc ? ['Total TTC 7,00 €'] : []), 'Chiffre d\'affaire 1 000,00 €', 'Mot de passe : zzsecret'
].join('\n');
const BOOKING = (/** @type {{ heb?: string, per?: string }} */ o = {}) => ['Booking.com B.V. Fictive', `Identifiant de l'hébergement : ${o.heb || '111'}`, 'Date :      07/05/2025',
  `Période :    ${o.per || '01/04/2025 - 30/04/2025'}`, 'Réservations      EUR 2 340,00     EUR 410,00', 'Montant total dû     EUR 388,00'].join('\n');
const CONC = ['FACTURE N° 1', 'Monsieur Nomfictif', 'VILLE LE 31/12/2025', '   LOCATIONS année 2025          1 000,00', '   TOTAL TTC         1 200,00', 'montant total perçu sur l’année : 4000,00€'].join('\n');
const f = (/** @type {string} */ id, /** @type {string} */ nom, /** @type {string} */ texte, modifie = '2026-01-05T00:00:00Z') => ({ id, nom, modifie, texte, octetsSha: sha('pdf:' + id + texte) });

const SRC_CLEERZ = { id: 'cleerz-x', faits: { type: 'facture', lecteur: 'cleerz', bien: 'courbe', annee: 'nom', frequence: 'mensuelle' },
  fec: { libelle: 'cleerz', totaux: { ttc: { comptes: ['622620', '615200'], sens: 'debit' }, commission: { comptes: ['622620'], sens: 'debit' }, encaisse: { comptes: ['706500'], sens: 'credit' } } } };
const SRC_BOOKING = { id: 'booking-x', proprietes: { 111: 'saint-x', 222: 'autre' }, faits: { type: 'facture', lecteur: 'booking', annee: 'periode' },
  fec: { libelle: 'booking', totaux: { ventes: { comptes: ['706300'], sens: 'credit' }, commission: { comptes: ['622620'], sens: 'debit' } } } };
const SRC_CONC = { id: 'conciergerie-arles', faits: { type: 'facture', lecteur: 'conciergerie', bien: 'ville', annee: 'imprimee', frequence: 'annuelle' },
  fec: { libelle: 'conciergerie', totaux: { ttc: { comptes: ['622620'], sens: 'debit' }, percu: { comptes: ['706100'], sens: 'credit' } } } };

const docDe = (/** @type {string} */ lecteur, /** @type {any} */ x) => { const r = faitsFacture(lecteur, x); return { doc: r.doc[0], id: x.id, modifie: x.modifie, nom: x.nom, texte_sha: r.doc[1].texte_sha, faits: r.faits }; };

test('lot base 3g : chaque valeur lue = un fait à sa position imprimée ; jamais de nom, adresse ni secret ; mêmes valeurs que les lecteurs de l\'étape 3', () => {
  const x = f('C1', '2025-01 - Cleerz - Facture fictive.pdf', CLEERZ());
  const { doc, faits } = faitsFacture('cleerz', x);
  const tout = JSON.stringify(faits) + JSON.stringify(doc);
  for (const interdit of ['Prénomfictif', 'Nomfictif', 'rue Fictive', 'zzsecret']) assert.ok(!tout.includes(interdit), interdit);
  const par = Object.fromEntries(faits.map(([k, v]) => [v.champs.etiquette, { k, v }]));
  assert.deepEqual(Object.keys(par).sort(), ['commission', 'date', 'encaisse', 'ttc']);
  for (const { k, v } of Object.values(par)) {
    const pos = Number(/:o(\d+):/.exec(k)[1]);
    if (v.montant !== undefined) assert.ok(/^\d/.test(x.texte.slice(pos)), 'position = début de la valeur imprimée');
    assert.equal(v.texte_sha, sha(x.texte));
    assert.ok(!('bien' in v.champs));
  }
  const lu = lireFactureCleerz(x.texte, x.nom)[0];
  assert.deepEqual([par.ttc.v.montant, par.commission.v.montant, par.encaisse.v.montant, par.date.v.date], [lu.montants.ttc, lu.montants.commission, lu.montants.encaisse, lu.date]);
  const b = faitsFacture('booking', f('B1', '2025-10 - Booking - Facture commission - x.pdf', BOOKING()));
  const bl = lireFactureBooking(BOOKING(), 'x')[0];
  const pb = Object.fromEntries(b.faits.map(([, v]) => [v.champs.etiquette, v]));
  assert.deepEqual([pb.ventes.montant, pb.commission.montant, pb.date.date, pb.periode.periode_imprimee, pb.hebergement.reference], [bl.montants.ventes, bl.montants.commission, bl.date, '01/04/2025 - 30/04/2025', '111']);
  const c = faitsFacture('conciergerie', f('K1', '2025 - Conciergerie arlésienne - Facture annuelle - x.pdf', CONC));
  const cl = lireFactureConciergerieArles(CONC, 'x')[0];
  const pc = Object.fromEntries(c.faits.map(([, v]) => [v.champs.etiquette, v]));
  assert.deepEqual([pc.ttc.montant, pc.percu.montant, pc.date.date], [cl.montants.ttc, cl.montants.percu, cl.date]);
  assert.ok(!JSON.stringify(c.faits).includes('Nomfictif'));
  assert.throws(() => faitsFacture('inconnu', x), /lecteur/);
  assert.throws(() => faitsFacture('cleerz', { ...x, octetsSha: 'abc' }), /empreinte/);
});

test('lot base 3g : étiquette gardée = début de sa ligne jusqu\'au 1er écart de colonne (jamais l\'adresse imprimée à côté ou entre deux)', () => {
  for (const t of ['Date d\u2019émission     12 rue Fictive     04 fév. 2025\nTotal TTC 1,00 €', 'Date d\u2019émission\n   12 rue Fictive\n                         04 fév. 2025\nTotal TTC 1,00 €']) {
    const { faits } = faitsFacture('cleerz', f('A', '2025-01 - x.pdf', t));
    const d = faits.find(([, v]) => v.champs.etiquette === 'date');
    assert.ok(d, 'date lue'); assert.equal(d[1].libelle_imprime, 'Date d\u2019émission'); assert.equal(d[1].date, '2025-02-04');
    assert.ok(!JSON.stringify(faits).includes('Fictive'));
  }
});

test('lot base 3g : jeu Cleerz = mois du nom, bien de la config, totaux et comparaison au FEC ; champ absent, mois absent ou en double = à prouver', () => {
  const docs = [];
  for (let m = 1; m <= 12; m++) docs.push(docDe('cleerz', f(`C${m}`, `2025-${String(m).padStart(2, '0')} - Cleerz - Facture fictive.pdf`, CLEERZ())));
  const fec = [['fait:fec:x:o1:v', { compte_fec: '706500', libelle_imprime: 'CA Cleerz', champs: { debit: 0, credit: 1200000 } }], ['fait:fec:x:o2:v', { compte_fec: '622620', libelle_imprime: 'Cleerz commission', champs: { debit: 144000, credit: 0 } }]]; // inventé
  const { jeu, fin } = jeuFacture(2025, docs, SRC_CLEERZ, { fec: /** @type {any} */ (fec), jeuFec: 'jeu:fec:2025:x' }, new Date('2026-12-01T00:00:00Z'));
  const c = jeu[1];
  assert.equal(c.lignes.length, 12); assert.equal(c.a_prouver.length, 0);
  assert.deepEqual(c.totaux, { ttc: 216000, commission: 144000, encaisse: 1200000 }); // inventé
  assert.deepEqual(c.comparaison.encaisse, { lu: 1200000, fec: 1200000, ecart: 0 });
  assert.deepEqual(c.comparaison.commission, { lu: 144000, fec: 144000, ecart: 0 }); // inventé
  assert.equal(c.comparaison.ttc.ecart, 216000 - 144000); // inventé
  assert.ok(c.lignes.every((l) => l.bien === 'courbe' && l.montant === l.montants.encaisse));
  assert.deepEqual(c.biens, ['courbe']);
  assert.ok(jeu[0].startsWith('jeu:cleerz-x:2025:') && fin[1].jeu === jeu[0]);
  // février sans commission, mars absent, avril en double, TTC imprimé deux fois en mai
  const d2 = docs.filter((d) => !d.nom.startsWith('2025-03'));
  d2[1] = docDe('cleerz', f('C2', '2025-02 - Cleerz - Facture fictive.pdf', CLEERZ({ sansComm: true })));
  d2.push(docDe('cleerz', f('C4b', '2025-04 - Cleerz - Facture fictive (2).pdf', CLEERZ({ ttc: '9,00' }))));
  d2[3] = docDe('cleerz', f('C5', '2025-05 - Cleerz - Facture fictive.pdf', CLEERZ({ deuxTtc: true })));
  const j2 = jeuFacture(2025, d2, SRC_CLEERZ, { fec: null, jeuFec: null }, new Date('2026-12-01T00:00:00Z')).jeu[1];
  const raisons = j2.a_prouver.map((/** @type {any} */ x) => `${x.periode}:${x.raison}`).join('\n');
  assert.match(raisons, /2025-02:.*commission/); assert.match(raisons, /2025-03:.*absent/); assert.match(raisons, /2025-04:.*même mois/); assert.match(raisons, /2025-05:.*ttc/);
  assert.equal(j2.lignes.length, 9, 'pièces à prouver hors des totaux');
  assert.equal(j2.comparaison.encaisse.fec, null);
  // période hors exercice ou illisible
  const j3 = jeuFacture(2025, [docDe('cleerz', f('Z', '2024-12 - Cleerz - Facture fictive.pdf', CLEERZ())), docDe('cleerz', f('Y', 'Cleerz sans date.pdf', CLEERZ()))], { ...SRC_CLEERZ, faits: { ...SRC_CLEERZ.faits, frequence: undefined } }, { fec: null, jeuFec: null }, new Date()).jeu[1];
  assert.equal(j3.hors_exercice, 1); assert.match(j3.a_prouver[0].raison, /période/);
  assert.throws(() => jeuFacture(2025, [], { ...SRC_CLEERZ, faits: { ...SRC_CLEERZ.faits, annee: undefined } }, { fec: null, jeuFec: null }, new Date()), /règle d'année/);
  assert.throws(() => jeuFacture(2025, [], { ...SRC_CLEERZ, fec: { totaux: { net: { comptes: ['1'], sens: 'debit' } } } }, { fec: null, jeuFec: null }, new Date()), /inconnu/);
});

test('lot base 3g : jeu Booking = mois de la période imprimée, bien par identifiant d\'hébergement imprimé ; identifiant inconnu = à prouver', () => {
  const docs = [docDe('booking', f('B1', '2025-10 - Booking - Facture commission - a.pdf', BOOKING())), docDe('booking', f('B2', '2025-11 - Booking - Facture commission - b.pdf', BOOKING({ heb: '999', per: '01/10/2025 - 31/10/2025' }))),
    docDe('booking', f('B3', '2026-01 - Booking - Facture commission - c.pdf', BOOKING({ per: '01/12/2025 - 31/12/2025' }))), docDe('booking', f('B4', '2025-01 - Booking - Facture commission - d.pdf', BOOKING({ per: '01/12/2024 - 31/12/2024' })))];
  const c = jeuFacture(2025, docs, SRC_BOOKING, { fec: null, jeuFec: null }, new Date('2026-12-01T00:00:00Z')).jeu[1];
  assert.deepEqual(c.lignes.map((/** @type {any} */ l) => [l.periode, l.bien]), [['2025-04', 'saint-x'], ['2025-12', 'saint-x']]);
  assert.equal(c.hors_exercice, 1);
  assert.equal(c.a_prouver.length, 2); assert.match(c.a_prouver[0].raison, /hébergement/); assert.equal(c.a_prouver[1].raison, 'complétude non prouvée (aucune liste des mois attendus)');
  assert.deepEqual(c.totaux, { ventes: 468000, commission: 77600 });
  assert.deepEqual(c.biens, ['autre', 'saint-x']);
});

test('lot base 3g (3h : année imprimée) : jeu conciergerie ; facture sans texte = à prouver, jamais 0 €', () => {
  const docs = [docDe('conciergerie', f('K1', '2025 - Conciergerie arlésienne - Facture annuelle - x.pdf', CONC)), docDe('conciergerie', f('K2', '2025 - Conciergerie arlésienne - Facture annuelle - scan.pdf', ''))];
  const c = jeuFacture(2025, docs, SRC_CONC, { fec: null, jeuFec: null }, new Date('2026-12-01T00:00:00Z')).jeu[1];
  assert.deepEqual(c.lignes.map((/** @type {any} */ l) => [l.periode, l.bien, l.montants]), [['2025', 'ville', { ttc: 120000, percu: 400000 }]]);
  assert.equal(c.a_prouver.length, 1); assert.match(c.a_prouver[0].raison, /aucune valeur lue|date/);
});

test('lot base 3g : rangerFacture = liste à lire, rangement, puis 2e passage 0 lecture 0 écriture ; FEC changé = jeu refait sans relire ; vue chercher_base', async () => {
  const faits = creerFaits(stockageMemoire());
  const x1 = f('B1', '2025-10 - Booking - Facture commission - a.pdf', BOOKING()), x2 = f('B2', '2025-12 - Booking - Facture commission - b.pdf', BOOKING({ per: '01/11/2025 - 30/11/2025' }));
  const meta = (/** @type {any} */ x) => ({ id: x.id, nom: x.nom, modifie: x.modifie });
  const d = { faits, source: SRC_BOOKING, lister: async () => ({ ok: true, sources: [{ id: 'booking-x', annee: [meta(x1), meta(x2)], precedente: [] }] }), maintenant: new Date('2026-12-01T00:00:00Z') };
  const r0 = await rangerFacture('jeton', 2025, 'booking-x', {}, d);
  assert.equal(r0.ok, true); assert.deepEqual(r0.aLire.map((/** @type {any} */ x) => x.id), ['B1', 'B2']); assert.equal(r0.ecrites, 0);
  const r1 = await rangerFacture('jeton', 2025, 'booking-x', { fichiers: [x1, x2] }, d);
  assert.equal(r1.ok, true); assert.equal(r1.lignes, 2); assert.equal(r1.aProuver, 1, 'complétude Booking non prouvée'); assert.ok(r1.ecrites > 0);
  const r2 = await rangerFacture('jeton', 2025, 'booking-x', {}, { ...d, maintenant: new Date('2026-12-01T00:10:00Z') });
  assert.equal(r2.deja, true); assert.equal(r2.ecrites, 0); assert.deepEqual(r2.aLire, []);
  // envoi incomplet, fichier modifié entre la liste et l'envoi : rien écrit
  const faits2 = creerFaits(stockageMemoire());
  assert.equal((await rangerFacture('jeton', 2025, 'booking-x', { fichiers: [x1] }, { ...d, faits: faits2 })).ok, false);
  assert.equal((await rangerFacture('jeton', 2025, 'booking-x', { fichiers: [x1, { ...x2, modifie: 'autre' }] }, { ...d, faits: faits2 })).ok, false);
  assert.equal(await faits2.jeuActif('booking-x', 2025), null);
  // FEC rangé ensuite : nouveau jeu calculé depuis les faits rangés, aucun fichier demandé
  const { rangerFec } = await import('../api/_compta_faits_fec.js');
  const TFEC = 'JournalCode\tEcritureNum\tEcritureDate\tCompteNum\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit';
  const fec = [TFEC, 'VE\t1\t20250930\t706300\tP\t20250930\tBooking loyers\t\t4680,00', 'VE\t1\t20250930\t108000\tP\t20250930\tBooking loyers\t4680,00\t'].join('\n');
  await rangerFec('jeton', 2025, { faits, choisir: async () => ({ id: 'FEC', nom: 'fec.txt', modifie: '2026-12-02T00:00:00Z' }), telecharger: async () => Buffer.from(fec), maintenant: new Date('2026-12-01T00:20:00Z') });
  const r3 = await rangerFacture('jeton', 2025, 'booking-x', {}, { ...d, maintenant: new Date('2026-12-01T00:30:00Z') });
  assert.equal(r3.ok, true); assert.equal(r3.deja, false); assert.deepEqual(r3.aLire, []); assert.equal(r3.ecrites, 2, 'nouveau jeu et sa fin seulement'); assert.equal(r3.totauxEgauxFec, 1);
  const r4 = await rangerFacture('jeton', 2025, 'booking-x', {}, { ...d, maintenant: new Date('2026-12-01T00:40:00Z') });
  assert.equal(r4.deja, true);
  // règles de config changées : jeu refait sans relire
  const r5 = await rangerFacture('jeton', 2025, 'booking-x', {}, { ...d, source: { ...SRC_BOOKING, proprietes: { 222: 'autre' } }, maintenant: new Date('2026-12-01T00:50:00Z') });
  assert.equal(r5.deja, false); assert.deepEqual(r5.aLire, []); assert.equal(r5.aProuver, 3);
  const v = await lignesPlateforme('booking-x', 2025, faits);
  assert.equal(v.complet, false); assert.equal(v.a_prouver.length, 3);
  // aucun fichier = erreur dite
  assert.equal((await rangerFacture('jeton', 2025, 'booking-x', {}, { ...d, lister: async () => ({ ok: true, sources: [] }) })).ok, false);
  assert.equal((await rangerFacture('jeton', 2025, 'source-inconnue', {}, { faits })).ok, false);
});

test('lot base 3g : chercher_base « plateformes » lit les jeux des factures (nom du lecteur ou id de source de la config dans q)', async () => {
  const { chercherBase } = await import('../api/_compta_base.js');
  const faits = creerFaits(stockageMemoire());
  const x = f('K1', '2025 - Conciergerie arlésienne - Facture annuelle - x.pdf', CONC);
  await rangerFacture('jeton', 2025, 'conciergerie-arles', { fichiers: [x] }, { faits, source: SRC_CONC, lister: async () => ({ ok: true, sources: [{ id: 'conciergerie-arles', annee: [{ id: x.id, nom: x.nom, modifie: x.modifie }] }] }), maintenant: new Date('2026-12-01T00:00:00Z') });
  const depot = /** @type {any} */ ({});
  const r = await chercherBase({ table: 'plateformes', an: 2025, q: 'conciergerie ville' }, { depot, faits });
  assert.equal(r.erreur, undefined); assert.equal(r.lignes.length, 1); assert.equal(r.lignes[0].montant, 400000); assert.equal(r.complet, true);
  assert.match(r.montant_est, /perçu/);
  assert.match((await chercherBase({ table: 'plateformes', an: 2025, q: 'conciergerie-arles zz' }, { depot, faits })).erreur, /non reconnu/);
  assert.ok(LECTEURS_FACTURES.cleerz && LECTEURS_FACTURES.booking && LECTEURS_FACTURES.conciergerie);
});

test('lot base 3g : config — chaque source de l\'étape 3 a son lecteur en faits, sa version dans config/lecteurs.json ; le robot les range ; chercher_base les nomme', async () => {
  const { readFileSync } = await import('node:fs');
  const cfg = JSON.parse(readFileSync(new URL('../config/intermediaires.json', import.meta.url), 'utf8'));
  const versions = JSON.parse(readFileSync(new URL('../config/lecteurs.json', import.meta.url), 'utf8'));
  const { nomsPlateformes, LECTEURS_PLATEFORMES } = await import('../api/_compta_faits_plateformes.js');
  for (const s of cfg.sources) {
    assert.ok(s.faits && ['gerant', 'plateforme', 'facture'].includes(s.faits.type), `${s.id} : faits absents`);
    const l = s.faits.lecteur || (s.faits.type === 'gerant' ? 'gerant' : s.id);
    assert.ok(versions[l], `${s.id} : version du lecteur ${l} absente`);
    if (s.faits.type === 'facture') { assert.ok(LECTEURS_FACTURES[l], s.id); for (const k of Object.keys(s.fec?.totaux || {})) assert.ok(LECTEURS_FACTURES[l].montants.includes(k), `${s.id} : ${k}`); }
    if (s.faits.type === 'plateforme') assert.ok(Object.hasOwn(LECTEURS_PLATEFORMES, l), s.id);
  }
  const noms = nomsPlateformes();
  for (const n of ['abritel', 'airbnb', 'booking', 'cleerz', 'conciergerie']) assert.ok(noms[n], n);
  assert.equal(nomsPlateformes([{ id: 'a', faits: { type: 'facture', lecteur: 'x' } }, { id: 'b', faits: { type: 'facture', lecteur: 'x' } }]).x, undefined, 'nom de lecteur partagé : l\'id est exigé');
  const robot = readFileSync(new URL('../compta/preuves/intermediaires.mjs', import.meta.url), 'utf8');
  assert.match(robot, /x\.faits\.type === 'facture'/); assert.match(robot, /facturefaits/);
});

const SANS_FEC = { fec: null, jeuFec: null };
const T0 = new Date('2026-12-01T00:00:00Z');

test('G1 (3h : année imprimée) : conciergerie annuelle — facture du dossier de l\'exercice qui couvre l\'année suivante = 0 ligne, « à prouver », jamais complet ni 0 €', async () => {
  const k26 = f('K9', '2025 - Conciergerie arlésienne - Facture annuelle - x.pdf', CONC.replace('LOCATIONS année 2025', 'LOCATIONS année 2026'));
  const c = jeuFacture(2025, [docDe('conciergerie', k26)], SRC_CONC, SANS_FEC, T0).jeu[1];
  assert.equal(c.lignes.length, 0); assert.equal(c.hors_exercice, 1);
  assert.equal(c.a_prouver.length, 1); assert.match(c.a_prouver[0].raison, /aucune facture de l'exercice/);
  // via rangerFacture et la vue de chercher_base : complet faux
  const faits = creerFaits(stockageMemoire());
  const d = { faits, source: SRC_CONC, lister: async () => ({ ok: true, sources: [{ id: 'conciergerie-arles', annee: [{ id: k26.id, nom: k26.nom, modifie: k26.modifie }] }] }), maintenant: T0 };
  assert.equal((await rangerFacture('jeton', 2025, 'conciergerie-arles', { fichiers: [k26] }, d)).ok, true);
  const v = await lignesPlateforme('conciergerie-arles', 2025, faits);
  assert.equal(v.complet, false); assert.equal(v.lignes.length, 0);
  // jeu sans aucune facture
  const vide = jeuFacture(2025, [], SRC_CONC, SANS_FEC, T0).jeu[1];
  assert.equal(vide.a_prouver.length, 1); assert.match(vide.a_prouver[0].raison, /aucune facture de l'exercice/);
  // deux factures de l'exercice : la 2e à prouver, non comptée
  const deux = jeuFacture(2025, [docDe('conciergerie', f('K1', '2025 - a.pdf', CONC)), docDe('conciergerie', f('K2', '2025 - b.pdf', CONC.replace('LE 31/12/2025', 'LE 15/01/2026')))], SRC_CONC, SANS_FEC, T0).jeu[1];
  assert.equal(deux.lignes.length, 1); assert.equal(deux.a_prouver.length, 1); assert.match(deux.a_prouver[0].raison, /deux factures pour le même exercice/);
  // une seule facture lisible de l'exercice : complet
  assert.equal(jeuFacture(2025, [docDe('conciergerie', f('K1', '2025 - a.pdf', CONC))], SRC_CONC, SANS_FEC, T0).jeu[1].a_prouver.length, 0);
});

test('G1 : Booking sans liste des mois attendus = jamais complet (raison dite), même sans aucune facture de l\'exercice', () => {
  const RAISON = 'complétude non prouvée (aucune liste des mois attendus)';
  const vide = jeuFacture(2025, [], SRC_BOOKING, SANS_FEC, T0).jeu[1];
  assert.equal(vide.lignes.length, 0); assert.deepEqual(vide.a_prouver.map((/** @type {any} */ x) => x.raison), [RAISON]);
  const horsEx = jeuFacture(2025, [docDe('booking', f('B1', '2026-01 - x.pdf', BOOKING({ per: '01/01/2026 - 31/01/2026' })))], SRC_BOOKING, SANS_FEC, T0).jeu[1];
  assert.equal(horsEx.lignes.length, 0); assert.deepEqual(horsEx.a_prouver.map((/** @type {any} */ x) => x.raison), [RAISON]);
  const un = jeuFacture(2025, [docDe('booking', f('B1', '2025-05 - x.pdf', BOOKING()))], SRC_BOOKING, SANS_FEC, T0).jeu[1];
  assert.equal(un.lignes.length, 1); assert.deepEqual(un.a_prouver.map((/** @type {any} */ x) => x.raison), [RAISON]);
});

test('M1 : Booking — deux PDF différents pour le même hébergement et la même période = la 2e à prouver, totaux jamais doublés', () => {
  const a = docDe('booking', f('B1', '2025-05 - Booking - Facture commission - a.pdf', BOOKING()));
  const b = docDe('booking', f('B2', '2025-05 - Booking - Facture commission - b.pdf', BOOKING() + '\nPage 2'));
  assert.notEqual(a.doc, b.doc);
  const c = jeuFacture(2025, [a, b], SRC_BOOKING, SANS_FEC, T0).jeu[1];
  assert.equal(c.lignes.length, 1); assert.deepEqual(c.totaux, { ventes: 234000, commission: 38800 });
  assert.ok(c.a_prouver.some((/** @type {any} */ x) => x.doc === b.doc && /même hébergement et la même période/.test(x.raison)));
  // autre hébergement, même période : deux lignes
  const autre = docDe('booking', f('B3', '2025-05 - Booking - Facture commission - c.pdf', BOOKING({ heb: '222' })));
  assert.equal(jeuFacture(2025, [a, autre], SRC_BOOKING, SANS_FEC, T0).jeu[1].lignes.length, 2);
});

test('F2 : facture sans date de modification OneDrive — empreinte des octets prise par le serveur : 2e passage sans relecture du texte, octets changés = relue', async () => {
  const faits = creerFaits(stockageMemoire());
  const x = { ...f('K1', '2025 - Conciergerie arlésienne - Facture annuelle - x.pdf', CONC), modifie: undefined };
  let octets = Buffer.from('pdf:' + x.id + x.texte);
  assert.equal(createHash('sha256').update(octets).digest('hex'), x.octetsSha);
  let telecharges = 0;
  const d = { faits, source: SRC_CONC, lister: async () => ({ ok: true, sources: [{ id: 'conciergerie-arles', annee: [{ id: x.id, nom: x.nom }] }] }), telecharger: async () => { telecharges++; return octets; }, maintenant: T0 };
  const r0 = await rangerFacture('jeton', 2025, 'conciergerie-arles', {}, d);
  assert.deepEqual(r0.aLire.map((/** @type {any} */ y) => y.id), ['K1']);
  // empreinte envoyée différente de celle des octets lus par le serveur : rien écrit
  assert.equal((await rangerFacture('jeton', 2025, 'conciergerie-arles', { fichiers: [{ ...x, octetsSha: 'f'.repeat(64) }] }, d)).ok, false);
  assert.equal((await rangerFacture('jeton', 2025, 'conciergerie-arles', { fichiers: [x] }, d)).ok, true);
  const r2 = await rangerFacture('jeton', 2025, 'conciergerie-arles', {}, { ...d, maintenant: new Date('2026-12-01T00:10:00Z') });
  assert.equal(r2.deja, true); assert.deepEqual(r2.aLire, []); assert.equal(r2.ecrites, 0); assert.ok(telecharges > 0);
  octets = Buffer.from('autre pdf');
  const r3 = await rangerFacture('jeton', 2025, 'conciergerie-arles', {}, { ...d, maintenant: new Date('2026-12-01T00:20:00Z') });
  assert.deepEqual(r3.aLire.map((/** @type {any} */ y) => y.id), ['K1']);
});

test('G1 : config — chaque source de factures dit sa fréquence (mensuelle, annuelle) ou n\'en a pas (complétude non prouvée)', async () => {
  const { readFileSync } = await import('node:fs');
  const cfg = JSON.parse(readFileSync(new URL('../config/intermediaires.json', import.meta.url), 'utf8'));
  const par = Object.fromEntries(cfg.sources.filter((/** @type {any} */ s) => s.faits && s.faits.type === 'facture').map((/** @type {any} */ s) => [s.faits.lecteur, s.faits.frequence]));
  assert.deepEqual(par, { cleerz: 'mensuelle', booking: undefined, conciergerie: 'annuelle' });
  assert.throws(() => jeuFacture(2025, [], { ...SRC_CONC, faits: { ...SRC_CONC.faits, frequence: 'trimestrielle' } }, SANS_FEC, T0), /fréquence/);
});

// Lot base 3h (21/12/2026) : corrections des MOYEN de la relecture du lot 3g. Tests écrits AVANT le code.
const CONC_3H = (/** @type {{ date?: string, annee?: string | null }} */ o = {}) => ['FACTURE N° 1', 'Monsieur Nomfictif', `VILLE LE ${o.date || '31/12/2025'}`,
  ...(o.annee === null ? [] : [`   LOCATIONS année ${o.annee ?? '2025'}          1 000,00`]), '   TOTAL TTC         1 200,00', 'montant total perçu sur l’année : 4000,00€'].join('\n');
const SRC_CONC_3H = SRC_CONC;

test('3h M2 : Booking — même hébergement, périodes égales écrites autrement ou qui se chevauchent = la 2e à prouver ; période illisible = à prouver', () => {
  const doc = (/** @type {string} */ id, /** @type {string} */ per, heb = '111') => docDe('booking', f(id, `2025-05 - Booking - Facture commission - ${id}.pdf`, BOOKING({ per, heb })));
  const juge = (/** @type {any[]} */ docs) => jeuFacture(2025, docs, SRC_BOOKING, SANS_FEC, T0).jeu[1];
  const sansEsp = juge([doc('B1', '01/04/2025 - 30/04/2025'), doc('B2', '01/04/2025-30/04/2025')]);
  assert.equal(sansEsp.lignes.length, 1); assert.ok(sansEsp.a_prouver.some((/** @type {any} */ x) => /même hébergement/.test(x.raison)));
  const chev = juge([doc('B1', '01/04/2025 - 30/04/2025'), doc('B2', '15/04/2025 - 15/05/2025')]);
  assert.equal(chev.lignes.length, 1); assert.ok(chev.a_prouver.some((/** @type {any} */ x) => /chevauch/.test(x.raison)));
  assert.equal(juge([doc('B1', '01/04/2025 - 30/04/2025'), doc('B2', '01/05/2025 - 31/05/2025')]).lignes.length, 2, 'périodes qui se suivent');
  assert.equal(juge([doc('B1', '01/04/2025 - 30/04/2025'), doc('B2', '15/04/2025 - 15/05/2025', '222')]).lignes.length, 2, 'autre hébergement');
  for (const per of ['01/04/2025 - 31/04/2025', '30/04/2025 - 01/04/2025']) {
    const j = juge([doc('B1', per)]);
    assert.equal(j.lignes.length, 0, per); assert.ok(j.a_prouver.some((/** @type {any} */ x) => /période imprimée illisible/.test(x.raison)), per);
  }
});

test('3h M4 : conciergerie — exercice = année imprimée « LOCATIONS année AAAA » (fait à sa position), pas la date d\'émission ; absente = à prouver', () => {
  const t = CONC_3H({ date: '15/01/2026' });
  const { faits } = faitsFacture('conciergerie', f('K1', '2025 - x.pdf', t));
  const an = faits.find(([, v]) => v.champs.etiquette === 'annee');
  assert.ok(an, 'année imprimée rangée en fait');
  const pos = Number(/:o(\d+):/.exec(an[0])[1]);
  assert.equal(t.slice(pos, pos + 4), '2025'); assert.equal(an[1].periode_imprimee, '2025');
  assert.match(an[0], /conciergerie-v2/);
  const juge = (/** @type {string} */ texte, a = 2025) => jeuFacture(a, [docDe('conciergerie', f('K1', '2025 - x.pdf', texte))], SRC_CONC_3H, SANS_FEC, T0).jeu[1];
  const c = juge(t);
  assert.deepEqual(c.lignes.map((/** @type {any} */ l) => [l.periode, l.bien]), [['2025', 'ville']]); assert.equal(c.a_prouver.length, 0);
  assert.equal(juge(t, 2026).lignes.length, 0);
  const a26 = juge(CONC_3H({ annee: '2026' }));
  assert.equal(a26.lignes.length, 0); assert.match(a26.a_prouver[0].raison, /aucune facture de l'exercice/);
  for (const texte of [CONC_3H({ annee: null }), CONC_3H({ annee: '20X5' })]) {
    const j = juge(texte);
    assert.equal(j.lignes.length, 0); assert.ok(j.a_prouver.some((/** @type {any} */ x) => /période absente ou illisible|annee absent/.test(x.raison)), JSON.stringify(j.a_prouver));
  }
  // règle d'année imposée par le lecteur : la date d'émission n'est plus acceptée
  assert.throws(() => jeuFacture(2025, [], { ...SRC_CONC, faits: { ...SRC_CONC.faits, annee: 'date' } }, SANS_FEC, T0), /imprimee/);
  assert.throws(() => jeuFacture(2025, [], { ...SRC_BOOKING, faits: { ...SRC_BOOKING.faits, annee: 'imprimee' } }, SANS_FEC, T0), /refusée/);
});

test('3h M4 : config — conciergerie en « imprimee », lecteur conciergerie-v2', async () => {
  const { readFileSync } = await import('node:fs');
  const cfg = JSON.parse(readFileSync(new URL('../config/intermediaires.json', import.meta.url), 'utf8'));
  assert.equal(cfg.sources.find((/** @type {any} */ s) => s.id === 'conciergerie-arles').faits.annee, 'imprimee');
  assert.equal(JSON.parse(readFileSync(new URL('../config/lecteurs.json', import.meta.url), 'utf8')).conciergerie, 'conciergerie-v2');
});

test('3h F1 : chercher_base « plateformes » — texte « incomplet » donne les raisons (Booking : complétude non prouvée)', async () => {
  const { chercherBase } = await import('../api/_compta_base.js');
  const faits = creerFaits(stockageMemoire());
  const x = f('B1', '2025-10 - Booking - Facture commission - a.pdf', BOOKING());
  const id = 'booking-saint-maurice';
  const rg = await rangerFacture('jeton', 2025, id, { fichiers: [x] }, { faits, source: { ...SRC_BOOKING, id }, lister: async () => ({ ok: true, sources: [{ id, annee: [{ id: x.id, nom: x.nom, modifie: x.modifie }], precedente: [] }] }), maintenant: T0 });
  assert.equal(rg.ok, true);
  const { nomsPlateformes } = await import('../api/_compta_faits_plateformes.js');
  const r = await chercherBase({ table: 'plateformes', an: 2025, q: 'booking' }, { depot: /** @type {any} */ ({}), faits });
  assert.ok(r.jeu, JSON.stringify(r).slice(0, 300));
  assert.equal(r.complet, false, JSON.stringify(r).slice(0, 300));
  assert.match(r.incomplet, /complétude non prouvée/); assert.doesNotMatch(r.incomplet, /ligne\(s\) de l'exercice/);
  assert.ok(nomsPlateformes());
});
