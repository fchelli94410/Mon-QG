// Lot base 3g (21/12/2026) : export Airbnb « Montant payé » rangé en faits (compta/faits/airbnb.js, même chemin qu'Abritel :
// api/_compta_faits_plateformes.js, op POST plateformefaits). Tests écrits AVANT le code. Une ligne = un fait imprimé ; nom du
// voyageur, téléphone, détails du versement (e-mail, compte) JAMAIS gardés ; jeu = exercice de la date de fin du séjour (config),
// bien par titre de l'annonce (config), comparaison aux faits « fec » ; ligne illisible ou annonce inconnue = à prouver.
// Données inventées (dépôt public), à la mise en page de l'export réel (colonnes dans le même ordre).
import test from 'node:test';
import assert from 'node:assert/strict';
import { faitsAirbnb, jeuAirbnb } from '../compta/faits/airbnb.js';
import { rangerPlateforme, lignesPlateforme } from '../api/_compta_faits_plateformes.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';
import { lireMontantPayeAirbnb } from '../compta/preuves/pieces.js';

const TETE = 'Date,Arrivée au plus tard le,Type,Code de confirmation,Statut de la réservation,Date de réservation,Date de début,Date de fin,Nuits,Voyageur,Numéro à contacter,Adultes,Enfants,Bébés,Logement,Détails,Code de référence,Devise,Montant,Versé,Frais de service,Frais de Versement sur carte bancaire,Frais de ménage,Frais pour les animaux,Revenus bruts,Taxes reversées par Airbnb,Année des revenus';
const payout = (/** @type {string} */ date, /** @type {string} */ verse) => `${date},${date},Payout,,,,,,,,,,,,,"Virement vers fictif@exemple.invalid, IBAN FR76 0000",,EUR,,${verse},,,,,,,`;
const resa = (/** @type {string} */ date, /** @type {string} */ code, /** @type {string} */ fin, /** @type {string} */ logement, /** @type {string} */ brut, /** @type {string} */ frais, type = 'Réservation') =>
  `${date},,${type},${code},Ancien voyageur,01/01/2025,01/01/2025,${fin},2,Prénomfictif Nomfictif,+33 6 00 00 00 00,2,0,0,${logement},,,EUR,${brut},,"${frais}",,10.00,,${brut},1.00,2025`;
const CSV = '\uFEFF' + [TETE, payout('12/30/2025', '90.00'), resa('12/30/2025', 'HMAAA', '01/02/2026', 'Studio Fictif Centre', '100.00', '10,00'),
  payout('06/01/2025', '95.00'), resa('06/01/2025', 'HMBBB', '06/03/2025', 'Studio Fictif Centre', '105.00', '10.00'), resa('06/01/2025', 'HMCCC', '05/30/2025', 'Loft Fictif Gare', '55.00', '5.00'),
  payout('03/01/2025', '20.00'), resa('03/01/2025', 'HMDDD', '02/27/2025', 'Annonce Inconnue', '22.00', '2.00'), resa('03/01/2025', 'HMEEE', '02/28/2025', 'Loft Fictif Gare', '-3.00', '', 'Régularisation de la résolution')].join('\r\n') + '\r\n';
const SOURCE = { id: 'airbnb', annee: 'fin', devise: 'EUR', date_export: String.raw`\(export (\d{4}-\d\d-\d\d)\)`, types: { 'Réservation': { frais: true }, 'Régularisation de la résolution': { frais: false }, 'Versement de résolution': { frais: false } }, annonces: { 'saint-x': 'Studio Fictif', loft: 'Loft Fictif' }, faits: { type: 'plateforme', lecteur: 'airbnb' },
  fec: { libelle: 'airbnb', totaux: { 'brut:saint-x': { comptes: ['706300'], sens: 'credit' }, 'frais:saint-x': { comptes: ['622620'], sens: 'debit' } } } };
const f1 = { id: 'A1', nom: 'Airbnb - Montant payé - toutes dates (export 2026-12-08).csv', modifie: '2026-12-08T10:00:00Z' };

test('lot base 3g : une ligne = un fait imprimé ; jamais le voyageur, son numéro ni les détails du versement ; colonne absente = erreur', () => {
  const { doc, faits } = faitsAirbnb({ octets: Buffer.from(CSV), ...f1 });
  assert.equal(faits.length, 8);
  const tout = JSON.stringify(faits) + JSON.stringify(doc);
  for (const interdit of ['Prénomfictif', 'Nomfictif', '+33', 'fictif@exemple', 'IBAN', 'FR76']) assert.ok(!tout.includes(interdit), interdit);
  const texte = CSV.replace(/^\uFEFF/, '');
  const [k, v] = faits[1];
  assert.ok(texte.slice(Number(/:o(\d+):/.exec(k)[1])).startsWith('12/30/2025,,Réservation,HMAAA'));
  assert.deepEqual([v.reference, v.date, v.montant, v.devise, v.libelle_imprime, v.champs.type, v.champs.fin, v.champs.frais_service, v.champs.revenus_bruts], ['HMAAA', '2025-12-30', 10000, 'EUR', 'Studio Fictif Centre', 'Réservation', '2026-01-02', 1000, 10000]);
  const [, p] = faits[0];
  assert.deepEqual([p.champs.type, p.date, p.montant, p.champs.verse], ['Payout', '2025-12-30', 9000, 9000]);
  assert.throws(() => faitsAirbnb({ octets: Buffer.from(CSV.replace(',Revenus bruts,', ',Autre,')), ...f1 }), /colonnes absentes/);
  // montant ou date illisible : fait gardé avec la mention « illisible », jamais un 0
  const ill = faitsAirbnb({ octets: Buffer.from(CSV.replace('06/03/2025', '13/45/2025')), ...f1 }).faits[3][1];
  assert.equal(ill.champs.fin, null); assert.match(String(ill.champs.illisible), /fin/);
});

test('lot base 3g : jeu = exercice de la date de fin, bien par annonce, totaux comparés au FEC ; annonce inconnue, illisible, devise = à prouver', () => {
  const a = faitsAirbnb({ octets: Buffer.from(CSV), ...f1 });
  const fec = [['fait:fec:x:o1:v', { compte_fec: '706300', libelle_imprime: 'Airbnb loyers', champs: { debit: 0, credit: 10500 } }], ['fait:fec:x:o2:v', { compte_fec: '622620', libelle_imprime: 'Airbnb frais', champs: { debit: 900, credit: 0 } }]];
  const { jeu, fin } = jeuAirbnb(2025, [{ doc: a.doc[0], ...f1, faits: a.faits, courant: true }], SOURCE, { fec: /** @type {any} */ (fec), jeuFec: 'jeu:fec:2025:x' }, new Date('2026-12-21T00:00:00Z'));
  const c = jeu[1];
  assert.deepEqual(c.par_bien, { 'saint-x': { brut: 10500, frais: 1000, lignes: 1 }, loft: { brut: 5200, frais: 500, lignes: 2 } });
  assert.equal(c.hors_exercice, 1, 'séjour fini en 2026');
  assert.equal(c.a_prouver.length, 1); assert.match(c.a_prouver[0].raison, /annonce inconnue/);
  assert.deepEqual(c.comparaison['brut:saint-x'], { export: 10500, fec: 10500, ecart: 0 });
  assert.deepEqual(c.comparaison['frais:saint-x'], { export: 1000, fec: 900, ecart: 100 });
  assert.deepEqual(c.versements.map((/** @type {any} */ x) => [x.date, x.montant]), [['2025-03-01', 2000], ['2025-06-01', 9500], ['2025-12-30', 9000]]);
  assert.deepEqual(c.biens, ['loft', 'saint-x']);
  assert.ok(fin[1].jeu === jeu[0] && jeu[0].startsWith('jeu:airbnb:2025:'));
  // mêmes totaux que le lecteur de l'étape 3 (pieces.js), sur les lignes lues
  const docs = lireMontantPayeAirbnb(CSV, 'x.csv', SOURCE).filter((d) => !d.aProuver && d.periode.startsWith('2025'));
  const somme = (/** @type {string} */ k) => docs.reduce((s, d) => s + (d.montants[k] || 0), 0);
  assert.deepEqual([somme('brut:saint-x'), somme('frais:saint-x'), somme('brut:loft'), somme('frais:loft')], [10500, 1000, 5200, 500]);
  const ill = faitsAirbnb({ octets: Buffer.from(CSV.replace('06/03/2025', '13/45/2025').replace('"5.00"', '"5,x"')), ...f1 });
  const j2 = jeuAirbnb(2025, [{ doc: ill.doc[0], ...f1, faits: ill.faits, courant: true }], SOURCE, { fec: null, jeuFec: null }, new Date('2026-12-21T00:00:00Z')).jeu[1];
  assert.equal(j2.a_prouver.length, 3); assert.ok(j2.a_prouver.some((/** @type {any} */ x) => /illisible/.test(x.raison)));
  const usd = faitsAirbnb({ octets: Buffer.from(CSV.replace(/,EUR,105\.00/, ',USD,105.00')), ...f1 });
  assert.ok(jeuAirbnb(2025, [{ doc: usd.doc[0], ...f1, faits: usd.faits, courant: true }], SOURCE, { fec: null, jeuFec: null }, new Date()).jeu[1].a_prouver.some((/** @type {any} */ x) => /devise/.test(x.raison)));
  assert.throws(() => jeuAirbnb(2025, [], { ...SOURCE, annee: undefined }, { fec: null, jeuFec: null }, new Date()), /règle d'année/);
  assert.throws(() => jeuAirbnb(2025, [], { ...SOURCE, fec: { totaux: { 'net:a': { comptes: ['1'], sens: 'credit' } } } }, { fec: null, jeuFec: null }, new Date()), /inconnu/);
});

test('lot base 3g : versement sans réservation qui le suit = à prouver ; plusieurs exports : seul le plus récent compte', () => {
  const seul = [TETE, payout('05/01/2025', '10.00'), payout('04/01/2025', '20.00'), resa('04/01/2025', 'HMZZZ', '03/30/2025', 'Loft Fictif Gare', '20.00', '1.00')].join('\n') + '\n';
  const a = faitsAirbnb({ octets: Buffer.from(seul), ...f1 });
  const j = jeuAirbnb(2025, [{ doc: a.doc[0], ...f1, faits: a.faits, courant: true }], SOURCE, { fec: null, jeuFec: null }, new Date()).jeu[1];
  assert.equal(j.a_prouver.length, 1); assert.match(j.a_prouver[0].raison, /versement sans réservation/);
  const b = faitsAirbnb({ octets: Buffer.from(CSV), id: 'A0', nom: 'ancien.csv', modifie: '2025-01-01T00:00:00Z' });
  const j2 = jeuAirbnb(2025, [{ doc: b.doc[0], id: 'A0', nom: 'ancien.csv', modifie: '2025-01-01T00:00:00Z', faits: b.faits, courant: true }, { doc: a.doc[0], ...f1, faits: a.faits, courant: true }], SOURCE, { fec: null, jeuFec: null }, new Date()).jeu[1];
  assert.equal(j2.lignes.length, 1, 'export le plus récent seul'); assert.equal(j2.exports_ignores, 1);
});

test('lot base 3g : rangerPlateforme(airbnb) range puis 2e passage = 0 téléchargement 0 écriture ; chercher_base « airbnb »', async () => {
  const faits = creerFaits(stockageMemoire());
  let telecharges = 0;
  const d = { faits, source: SOURCE, lister: async () => ({ ok: true, sources: [{ id: 'airbnb', annee: [f1], precedente: [] }] }), telecharger: async () => { telecharges++; return Buffer.from(CSV); }, maintenant: new Date('2026-12-21T00:00:00Z') };
  const r1 = await rangerPlateforme('jeton', 2025, 'airbnb', d);
  assert.equal(r1.ok, true); assert.equal(r1.lignes, 3); assert.equal(r1.aProuver, 1);
  const r2 = await rangerPlateforme('jeton', 2025, 'airbnb', { ...d, maintenant: new Date('2026-12-21T00:10:00Z') });
  assert.equal(r2.deja, true); assert.equal(r2.ecrites, 0); assert.equal(telecharges, 1);
  const v = await lignesPlateforme('airbnb', 2025, faits);
  assert.equal(v.complet, false); assert.equal(v.lignes.length, 3);
  const { chercherBase } = await import('../api/_compta_base.js');
  const depot = /** @type {any} */ ({});
  const r = await chercherBase({ table: 'plateformes', an: 2025, q: 'airbnb loft' }, { depot, faits });
  assert.equal(r.erreur, undefined); assert.equal(r.plateforme, 'airbnb'); assert.equal(r.lignes.reduce((s, x) => s + x.montant, 0), 5200);
  assert.match(r.montant_est, /fin du séjour/);
  const resaQ = await chercherBase({ table: 'plateformes', an: 2025, q: 'airbnb hmbbb' }, { depot, faits });
  assert.equal(resaQ.lignes.length, 1);
});

const jeuDe = (/** @type {string} */ csv, /** @type {any} */ meta, an = 2025, source = SOURCE) => { const a = faitsAirbnb({ octets: Buffer.from(csv), ...meta }); return jeuAirbnb(an, [{ doc: a.doc[0], ...meta, faits: a.faits, courant: true }], source, { fec: null, jeuFec: null }, new Date('2026-12-21T00:00:00Z')).jeu[1]; };

test('G2 : export daté (nom, motif date_export de la config) au plus tard le 31/12 de l\'exercice = à prouver ; date illisible = à prouver', () => {
  const raisons = (/** @type {any} */ j) => j.a_prouver.map((/** @type {any} */ x) => x.raison).join('\n');
  // export du 08/12/2026 : exercice 2025 fini avant l'export, exercice 2026 non fini
  assert.doesNotMatch(raisons(jeuDe(CSV, f1)), /export/);
  assert.match(raisons(jeuDe(CSV, f1, 2026)), /export antérieur à la fin de l'exercice/);
  const au31 = { ...f1, nom: 'Airbnb - Montant payé - toutes dates (export 2025-12-31).csv' };
  assert.match(raisons(jeuDe(CSV, au31)), /export antérieur à la fin de l'exercice/);
  assert.doesNotMatch(raisons(jeuDe(CSV, { ...f1, nom: 'Airbnb - Montant payé - toutes dates (export 2026-01-01).csv' })), /export/);
  for (const nom of ['Airbnb - Montant payé.csv', 'Airbnb - Montant payé - toutes dates (export 2026-13-40).csv']) assert.match(raisons(jeuDe(CSV, { ...f1, nom })), /date de l'export illisible/);
  // l'export retenu (le plus récent) est celui qui est contrôlé ; sans aucun export : à prouver
  assert.match(raisons(jeuAirbnb(2025, [], SOURCE, { fec: null, jeuFec: null }, new Date()).jeu[1]), /aucun export/);
  assert.throws(() => jeuAirbnb(2025, [], { ...SOURCE, date_export: undefined }, { fec: null, jeuFec: null }, new Date()), /date_export/);
});

test('F1 : frais de service vides = null, jamais 0 ; type de ligne qui imprime les frais (config) sans frais = à prouver', () => {
  const j = jeuDe(CSV, f1);
  const reg = j.lignes.find((/** @type {any} */ l) => l.type === 'Régularisation de la résolution');
  assert.equal(reg.frais, null, 'case vide gardée vide');
  assert.deepEqual(j.par_bien.loft, { brut: 5200, frais: 500, lignes: 2 });
  const sansFrais = CSV.replace('"10.00",,10.00', '"",,10.00');
  assert.notEqual(sansFrais, CSV);
  const j2 = jeuDe(sansFrais, f1);
  assert.ok(j2.a_prouver.some((/** @type {any} */ x) => /frais de service absents/.test(x.raison)));
  assert.equal(j2.par_bien['saint-x'], undefined, 'ligne à prouver hors des totaux');
  assert.throws(() => jeuAirbnb(2025, [], { ...SOURCE, types: undefined }, { fec: null, jeuFec: null }, new Date()), /types/);
});

test('G2/F1 : config Airbnb — motif de la date de l\'export et types de ligne qui impriment les frais', async () => {
  const { readFileSync } = await import('node:fs');
  const s = JSON.parse(readFileSync(new URL('../config/intermediaires.json', import.meta.url), 'utf8')).sources.find((/** @type {any} */ x) => x.id === 'airbnb');
  const m = new RegExp(s.date_export).exec('Airbnb - Montant payé - toutes dates (export 2026-12-08).csv');
  assert.equal(m && m[1], '2026-12-08');
  assert.ok(new RegExp(s.motif).test('Airbnb - Montant payé - toutes dates (export 2026-12-08).csv'));
  assert.deepEqual(s.types['Réservation'], { frais: true });
});

// Lot base 3h (21/12/2026) : corrections des MOYEN de la relecture du lot 3g. Tests écrits AVANT le code.
const TYPES = { 'Réservation': { frais: true }, 'Régularisation de la résolution': { frais: false }, 'Versement de résolution': { frais: false } };
const SOURCE_3H = SOURCE;
const jeu3h = (/** @type {string} */ csv, an = 2025, source = SOURCE_3H) => { const { doc, faits } = faitsAirbnb({ octets: Buffer.from(csv), ...f1 }); return jeuAirbnb(an, [{ doc: doc[0], modifie: f1.modifie, id: f1.id, nom: f1.nom, faits }], source, { fec: null, jeuFec: null }, new Date('2026-12-08T00:00:00Z')).jeu[1]; };

test('3h M1 : « Payout » à date vide ou illisible = à prouver (jamais disparu sans trace), hors des versements', () => {
  for (const d of ['', '13/45/2025', 'zz']) {
    const csv = '\uFEFF' + [TETE, payout(d, '90.00').replace(/^[^,]*,[^,]*,/, `${d},${d},`), resa('12/30/2025', 'HMAAA', '06/02/2025', 'Studio Fictif Centre', '100.00', '10.00')].join('\r\n') + '\r\n';
    const j = jeu3h(csv);
    assert.equal(j.versements.length, 0, `date « ${d} »`);
    assert.ok(j.a_prouver.some((/** @type {any} */ x) => x.fait && /versement à date (vide|illisible)/.test(x.raison)), `date « ${d} » : ${JSON.stringify(j.a_prouver)}`);
  }
  // date lisible hors exercice : ni versement ni à prouver de l'exercice
  const ok = '\uFEFF' + [TETE, payout('12/30/2024', '90.00'), resa('12/30/2024', 'HMAAA', '06/02/2025', 'Studio Fictif Centre', '100.00', '10.00')].join('\r\n') + '\r\n';
  assert.equal(jeu3h(ok).a_prouver.filter((/** @type {any} */ x) => /versement/.test(x.raison)).length, 0);
});

test('3h M3 : liste FERMÉE des types de ligne (config « types », frais attendus ou non) ; type vide, casse différente ou nouveau = à prouver', () => {
  const base = (/** @type {string} */ type, frais = '10.00') => '\uFEFF' + [TETE, payout('06/01/2025', '90.00'), resa('06/01/2025', 'HMBBB', '06/03/2025', 'Studio Fictif Centre', '105.00', frais, type)].join('\r\n') + '\r\n';
  assert.equal(jeu3h(base('Réservation')).lignes.length, 1);
  for (const t of ['', 'réservation', 'RÉSERVATION', 'Nouveau libellé']) {
    const j = jeu3h(base(t));
    assert.equal(j.lignes.length, 0, `type « ${t} »`);
    assert.ok(j.a_prouver.some((/** @type {any} */ x) => /type de ligne inconnu/.test(x.raison)), `type « ${t} »`);
  }
  // type sans frais attendus : case vide = null ; frais imprimés quand même = à prouver
  const reg = jeu3h(base('Régularisation de la résolution', ''));
  assert.equal(reg.lignes.length, 1); assert.equal(reg.lignes[0].frais, null);
  assert.ok(jeu3h(base('Versement de résolution', '1.00')).a_prouver.some((/** @type {any} */ x) => /frais de service imprimés/.test(x.raison)));
  assert.ok(jeu3h(base('Réservation', '')).a_prouver.some((/** @type {any} */ x) => /frais de service absents/.test(x.raison)));
  assert.throws(() => jeuAirbnb(2025, [], { ...SOURCE_3H, types: undefined }, { fec: null, jeuFec: null }, new Date()), /types/);
  assert.throws(() => jeuAirbnb(2025, [], { ...SOURCE_3H, types: { 'Réservation': {} } }, { fec: null, jeuFec: null }, new Date()), /types/);
});

test('3h M3 : config Airbnb — liste fermée des types du vrai export (Payout à part), frais attendus pour chacun', async () => {
  const { readFileSync } = await import('node:fs');
  const s = JSON.parse(readFileSync(new URL('../config/intermediaires.json', import.meta.url), 'utf8')).sources.find((/** @type {any} */ x) => x.id === 'airbnb');
  assert.deepEqual(s.types, TYPES);
  assert.equal(s.types_avec_frais, undefined, 'ancienne liste ouverte retirée');
});
