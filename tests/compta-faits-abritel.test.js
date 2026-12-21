// Lot base 3 (21/12/2026) : export Abritel rangé en faits (compta/faits/abritel.js, api/_compta_faits_plateformes.js). Tests écrits
// avant le code : valeurs imprimées seulement (jamais le nom du voyageur ni l'adresse), exercice = date de paiement (config),
// exports cumulés dédoublonnés, comparaison aux faits « fec » du jeu actif, 2e passage = 0 lecture, vue à plat pour chercher_base.
import test from 'node:test';
import assert from 'node:assert/strict';
import { faitsAbritel, jeuAbritel, lignesCsv } from '../compta/faits/abritel.js';
import { rangerAbritel, lignesPlateforme } from '../api/_compta_faits_plateformes.js';
import { rangerFec } from '../api/_compta_faits_fec.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';

const TETE = '"N° de propriété";"N° du logement";"Adresse";"N° de réservation";"Traveler First Name";"Traveler Last Name";"Statut de réservation";"Arrivée";"Départ";"Nuitées";"Date de paiement";"Montant brut de la réservation";"Déductions";"Montant du paiement";"Lodging Tax Owner Remits";"Impôts retenus";"Devise de paiement"';
const l = (prop, resa, paye, brut, ded, net) => `"${prop}";"9";"1 rue Fictive";"${resa}";"Prénomfictif";"Nomfictif";"Réservée";"1 mars 2025";"3 mars 2025";"2";"${paye}";"${brut}";"${ded}";"${net}";"0.00";"0.00";"EUR"`;
const CSV = [TETE, l('111', 'HA-A', '2 août 2025', '300.00', '30.00', '270.00'), l('111', 'HA-B', '2 août 2025', '-100.00', '0.00', '-100.00'), l('222', 'HA-C', '5 mars 2025', '200.00', '20.00', '180.00'), l('111', 'HA-D', '3 janvier 2026', '50.00', '5.00', '45.00')].join('\r\n') + '\r\n';
const SOURCE = { id: 'abritel', annee: 'paiement', devise: 'EUR', proprietes: { 111: 'a', 222: 'b' }, fec: { libelle: 'abritel', totaux: { 'brut:a': { comptes: ['706100'], sens: 'credit' }, 'frais:a': { comptes: ['622620'], sens: 'debit', libelle: 'a abritel' } } } };
const f1 = { id: 'F1', nom: '2025 - Abritel Revenus .csv', modifie: '2026-10-21T17:29:08Z' };

test('lot base 3 : CSV avec position de chaque ligne (guillemets, séparateur dans un champ)', () => {
  const t = 'a;b\r\n"x;y";"z ""q"""\r\n\r\n1;2\n';
  const r = lignesCsv(t);
  assert.deepEqual(r.map((x) => x.cells), [['a', 'b'], ['x;y', 'z "q"'], ['1', '2']]);
  for (const x of r) assert.ok(t.slice(x.pos).startsWith(x.cells[0][0] === 'x' ? '"x' : x.cells[0]));
  assert.throws(() => lignesCsv('"a;b\n'), /guillemet/);
});

test('lot base 3 : une ligne = un fait imprimé, sans nom de voyageur ni adresse ; colonne ou montant illisible = erreur', () => {
  const { doc, faits } = faitsAbritel({ octets: Buffer.from(CSV), ...f1 });
  assert.equal(faits.length, 4);
  const texte = JSON.stringify(faits) + JSON.stringify(doc);
  for (const interdit of ['Prénomfictif', 'Nomfictif', 'rue Fictive']) assert.ok(!texte.includes(interdit), interdit);
  const [k, v] = faits[0];
  assert.ok(CSV.slice(Number(/:o(\d+):/.exec(k)[1])).startsWith('"111";"9"'));
  assert.deepEqual([v.date, v.reference, v.montant, v.champs.brut, v.champs.deductions], ['2025-08-02', 'HA-A', 27000, 30000, 3000]);
  assert.ok(!('bien' in v) && !('bien' in v.champs));
  assert.throws(() => faitsAbritel({ octets: Buffer.from(CSV.replace('"300.00"', '"3x0"')), ...f1 }), /illisible/);
  assert.throws(() => faitsAbritel({ octets: Buffer.from(CSV.replace('"Déductions";', '')), ...f1 }), /colonnes absentes/);
});

test('lot base 3 : jeu = exercice de la date de paiement, bien par n° de propriété, doublons des exports cumulés, comparaison au FEC', () => {
  const a = faitsAbritel({ octets: Buffer.from(CSV), ...f1 });
  const cumul = faitsAbritel({ octets: Buffer.from(CSV + l('333', 'HA-E', '9 mai 2025', '10.00', '0.00', '10.00') + '\r\n'), id: 'F2', nom: 'cumul.csv', modifie: '2026-11-01T00:00:00Z' });
  const fec = [['fait:fec:x:o1:v', { compte_fec: '706100', libelle_imprime: 'Loyer ABRITEL', champs: { debit: 0, credit: 20000 } }], ['fait:fec:x:o2:v', { compte_fec: '706100', libelle_imprime: 'Loyer autre', champs: { debit: 0, credit: 999 } }], ['fait:fec:x:o3:v', { compte_fec: '622620', libelle_imprime: 'A abritel commission', champs: { debit: 2000, credit: 0 } }]];
  const { jeu } = jeuAbritel(2025, [{ doc: a.doc[0], ...f1, faits: a.faits }, { doc: cumul.doc[0], id: 'F2', modifie: '2026-11-01T00:00:00Z', faits: cumul.faits }], SOURCE, { fec: /** @type {any} */ (fec), jeuFec: 'jeu:fec:2025:x' }, new Date('2026-12-01T00:00:00Z'));
  const c = jeu[1];
  assert.deepEqual(c.par_bien, { a: { brut: 20000, frais: 3000, paiement: 17000, lignes: 2 }, b: { brut: 20000, frais: 2000, paiement: 18000, lignes: 1 } });
  assert.equal(c.doublons, 3, '3 lignes 2025 vues dans les deux exports');
  assert.equal(c.a_prouver.length, 1); assert.match(c.a_prouver[0].raison, /propriété inconnue/);
  assert.ok(c.lignes.every((x) => x.fait.includes(cumul.doc[0].split(':')[1])), 'lignes prises dans le document le plus récent');
  assert.deepEqual(c.comparaison['brut:a'], { export: 20000, fec: 20000, ecart: 0 });
  assert.deepEqual(c.comparaison['frais:a'], { export: 3000, fec: 2000, ecart: 1000 });
  assert.throws(() => jeuAbritel(2025, [], { ...SOURCE, annee: undefined }, { fec: null, jeuFec: null }, new Date()), /règle d'année/);
});

test('lot base 3 : rangerAbritel range en bloc puis 2e passage = 0 téléchargement, 0 écriture ; FEC rangé ensuite = nouveau jeu ; vue à plat', async () => {
  const faits = creerFaits(stockageMemoire());
  let telecharges = 0;
  const d = { faits, source: SOURCE, lister: async () => ({ ok: true, sources: [{ id: 'abritel', annee: [f1] }] }), telecharger: async () => { telecharges++; return Buffer.from(CSV); }, maintenant: new Date('2026-12-01T00:00:00Z') };
  const r1 = await rangerAbritel('jeton', 2025, d);
  assert.equal(r1.ok, true); assert.equal(r1.lignes, 3); assert.equal(r1.fecAbsent, true);
  const r2 = await rangerAbritel('jeton', 2025, { ...d, maintenant: new Date('2026-12-01T00:10:00Z') });
  assert.equal(r2.deja, true); assert.equal(r2.ecrites, 0); assert.equal(telecharges, 1);
  // le FEC arrive : le jeu « abritel » est recalculé (nouvelle comparaison), sans nouveau fait
  const TFEC = 'JournalCode\tEcritureNum\tEcritureDate\tCompteNum\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit';
  const fec = [TFEC, 'VE\t1\t20250802\t706100\tP\t20250802\tAbritel loyers\t\t200,00', 'VE\t1\t20250802\t108000\tP\t20250802\tAbritel loyers\t200,00\t'].join('\n');
  await rangerFec('jeton', 2025, { faits, choisir: async () => ({ id: 'FEC', nom: 'fec.txt', modifie: '2026-12-02T00:00:00Z' }), telecharger: async () => Buffer.from(fec), maintenant: new Date('2026-12-01T00:20:00Z') });
  const r3 = await rangerAbritel('jeton', 2025, { ...d, maintenant: new Date('2026-12-01T00:30:00Z') });
  assert.equal(r3.deja, false); assert.equal(r3.totauxEgauxFec, 1); assert.equal(r3.ecrites, 2, 'nouveau jeu et sa fin seulement');
  const v = await lignesPlateforme('abritel', 2025, faits);
  assert.equal(v.lignes.filter((x) => x.bien === 'a').reduce((s, x) => s + x.brut, 0), 20000);
  assert.equal(v.comparaison['brut:a'].ecart, 0);
});

test('lot base 3 : aucun export = erreur dite, rien écrit', async () => {
  const faits = creerFaits(stockageMemoire());
  const r = await rangerAbritel('jeton', 2025, { faits, source: SOURCE, lister: async () => ({ ok: true, sources: [{ id: 'abritel', annee: [] }] }) });
  assert.equal(r.ok, false); assert.equal(await faits.jeuActif('abritel', 2025), null);
});

test('lot base 3 : chercher_base table « plateformes » = vue à plat du jeu actif, filtre par bien dans q, mois de paiement', async () => {
  const { chercherBase } = await import('../api/_compta_base.js');
  const faits = creerFaits(stockageMemoire());
  await rangerAbritel('jeton', 2025, { faits, source: SOURCE, lister: async () => ({ ok: true, sources: [{ id: 'abritel', annee: [f1] }] }), telecharger: async () => Buffer.from(CSV), maintenant: new Date('2026-12-01T00:00:00Z') });
  const depot = /** @type {any} */ ({});
  const r = await chercherBase({ table: 'plateformes', an: 2025, q: 'Abritel A' }, { depot, faits });
  assert.equal(r.lignes.length, 2); assert.equal(r.lignes.reduce((s, x) => s + x.montant, 0), 20000);
  assert.equal(r.plateforme, 'abritel'); assert.ok(r.jeu.startsWith('jeu:abritel:2025:'));
  const mars = await chercherBase({ table: 'plateformes', an: 2025, q: 'abritel', mois: '2025-03' }, { depot, faits });
  assert.deepEqual(mars.lignes.map((x) => x.bien), ['b']);
  assert.match((await chercherBase({ table: 'plateformes', an: 2025, q: 'inconnue' }, { depot, faits })).erreur, /plateforme/);
  const vide = await chercherBase({ table: 'plateformes', an: 2024, q: 'abritel' }, { depot, faits });
  assert.equal(vide.lignes.length, 0); assert.match(vide.note, /aucun passage complet/);
});

test('relecture 1 : doublons seulement entre exports, lignes identiques d\'un même export gardées, fichiers identiques une fois', async () => {
  const deux = [TETE, l('111', 'HA-A', '2 août 2025', '300.00', '30.00', '270.00'), l('111', 'HA-A', '2 août 2025', '300.00', '30.00', '270.00')].join('\n') + '\n';
  const a = faitsAbritel({ octets: Buffer.from(deux), ...f1 });
  const { jeu } = jeuAbritel(2025, [{ doc: a.doc[0], ...f1, faits: a.faits }, { doc: a.doc[0], id: 'F2', modifie: '2026-11-01T00:00:00Z', faits: a.faits }], SOURCE, { fec: null, jeuFec: null }, new Date('2026-12-01T00:00:00Z'));
  assert.equal(jeu[1].lignes.length, 2, 'deux paiements du même export'); assert.equal(jeu[1].doublons, 2);
  const faits = creerFaits(stockageMemoire());
  const f2 = { id: 'F2', nom: 'copie (1).csv', modifie: '2026-10-22T00:00:00Z' };
  const r = await rangerAbritel('jeton', 2025, { faits, source: SOURCE, lister: async () => ({ ok: true, sources: [{ id: 'abritel', annee: [f1, f2] }] }), telecharger: async () => Buffer.from(CSV), maintenant: new Date('2026-12-01T00:00:00Z') });
  assert.equal(r.ok, true); assert.equal(r.lignes, 3);
});

test('relecture 1 : sans date = à prouver ; date illisible = erreur ; devise, genre inconnu, hors exercice, export de l\'an d\'avant', async () => {
  const sansDate = CSV.replace('"5 mars 2025"', '""');
  const a = faitsAbritel({ octets: Buffer.from(sansDate), ...f1 });
  assert.equal(a.faits[2][1].date, null);
  assert.throws(() => faitsAbritel({ octets: Buffer.from(CSV.replace('"5 mars 2025"', '"mars"')), ...f1 }), /date de paiement illisible/);
  const usd = faitsAbritel({ octets: Buffer.from(CSV.replace(/"EUR"/, '"USD"')), ...f1 });
  const { jeu } = jeuAbritel(2025, [{ doc: usd.doc[0], ...f1, faits: usd.faits, courant: true }], SOURCE, { fec: null, jeuFec: null }, new Date('2026-12-01T00:00:00Z'));
  assert.ok(jeu[1].a_prouver.some((x) => /devise/.test(x.raison))); assert.equal(jeu[1].hors_exercice, 1);
  assert.throws(() => jeuAbritel(2025, [], { ...SOURCE, fec: { totaux: { 'net:a': { comptes: ['1'], sens: 'credit' } } } }, { fec: null, jeuFec: null }, new Date()), /inconnu/);
  const faits = creerFaits(stockageMemoire());
  const vieux = { id: 'F0', nom: '2024.csv', modifie: '2025-01-05T00:00:00Z' };
  const r = await rangerAbritel('jeton', 2026, { faits, source: SOURCE, lister: async () => ({ ok: true, sources: [{ id: 'abritel', annee: [], precedente: [vieux] }] }), telecharger: async () => Buffer.from(CSV), maintenant: new Date('2026-12-01T00:00:00Z') });
  assert.equal(r.lignes, 1, 'paiement 2026 lu dans l\'export de 2025'); assert.equal(r.aProuver, 0, 'pas de « sans date » tiré de l\'export de l\'an d\'avant');
});

test('relecture 1 : changement des règles de config = jeu refait, règles gardées dans le jeu ; incomplet dit par la vue', async () => {
  const faits = creerFaits(stockageMemoire());
  const src0 = { ...SOURCE, proprietes: { 111: 'a' } };
  const d = { faits, lister: async () => ({ ok: true, sources: [{ id: 'abritel', annee: [f1] }] }), telecharger: async () => Buffer.from(CSV), maintenant: new Date('2026-12-01T00:00:00Z') };
  const r1 = await rangerAbritel('jeton', 2025, { ...d, source: src0 });
  assert.equal(r1.aProuver, 1);
  assert.equal((await lignesPlateforme('abritel', 2025, faits)).complet, false);
  const r2 = await rangerAbritel('jeton', 2025, { ...d, source: SOURCE, maintenant: new Date('2026-12-01T00:05:00Z') });
  assert.equal(r2.deja, false); assert.equal(r2.aProuver, 0);
  const v = await lignesPlateforme('abritel', 2025, faits);
  assert.equal(v.complet, true); assert.deepEqual((await faits.jeuActif('abritel', 2025)).valeur.config.proprietes, SOURCE.proprietes);
  const r3 = await rangerAbritel('jeton', 2025, { ...d, source: SOURCE, maintenant: new Date('2026-12-01T00:06:00Z') });
  assert.equal(r3.deja, true);
});

test('relecture 2 : q « abritel a 2025 » (année ignorée), bien en plusieurs mots, mot inconnu = erreur ; remboursement du même export ; devise gardée', async () => {
  const { chercherBase } = await import('../api/_compta_base.js');
  const faits = creerFaits(stockageMemoire());
  const src = { ...SOURCE, proprietes: { 111: 'saint-x', 222: 'b' }, fec: { libelle: 'abritel', totaux: {} } };
  const csv = CSV + l('111', 'HA-A', '2 août 2025', '-50.00', '0.00', '-50.00') + '\n';
  const d = { faits, source: src, lister: async () => ({ ok: true, sources: [{ id: 'abritel', annee: [f1] }] }), telecharger: async () => Buffer.from(csv), maintenant: new Date('2026-12-01T00:00:00Z') };
  const r = await rangerAbritel('jeton', 2025, d);
  assert.equal(r.aProuver, 0, 'paiement et remboursement d\'un même export : pas un conflit entre exports');
  const depot = /** @type {any} */ ({});
  const x = await chercherBase({ table: 'plateformes', an: 2025, q: 'Abritel Saint X 2025' }, { depot, faits });
  assert.equal(x.lignes.length, 3); assert.equal(x.lignes.reduce((s, y) => s + y.montant, 0), 15000); assert.equal(x.complet, true);
  assert.match((await chercherBase({ table: 'plateformes', an: 2025, q: 'abritel zzz' }, { depot, faits })).erreur, /non reconnu/);
  assert.deepEqual((await chercherBase({ table: 'plateformes', an: 2025, q: 'abritel', type: 't' }, { depot, faits })).filtres_ignores, ['type']);
  const r2 = await rangerAbritel('jeton', 2025, { ...d, source: { ...src, devise: 'USD' }, maintenant: new Date('2026-12-01T00:01:00Z') });
  assert.equal(r2.deja, false, 'devise changée dans la config = jeu refait'); assert.equal(r2.lignes, 0);
});

test('lot 3b : bien ou mois inconnu = erreur claire, jamais 0 € ; bien de la config sans ligne reconnu', async () => {
  const { chercherBase } = await import('../api/_compta_base.js');
  const faits = creerFaits(stockageMemoire());
  const src = { ...SOURCE, proprietes: { 111: 'a', 222: 'b', 333: 'c' } };
  await rangerAbritel('jeton', 2025, { faits, source: src, lister: async () => ({ ok: true, sources: [{ id: 'abritel', annee: [f1] }] }), telecharger: async () => Buffer.from(CSV), maintenant: new Date('2026-12-01T00:00:00Z') });
  const depot = /** @type {any} */ ({});
  assert.match((await chercherBase({ table: 'plateformes', an: 2025, q: 'abritel', bien: 'zz' }, { depot, faits })).erreur, /bien inconnu/);
  assert.match((await chercherBase({ table: 'plateformes', an: 2025, q: 'abritel', mois: '2024-08' }, { depot, faits })).erreur, /hors de l'exercice/);
  const c = await chercherBase({ table: 'plateformes', an: 2025, q: 'abritel c' }, { depot, faits });
  assert.equal(c.erreur, undefined); assert.equal(c.lignes.length, 0);
});

test('lot 3b : ligne sans date vue dans l\'export de l\'an d\'avant modifié plus tard reste « à prouver »', () => {
  const sansDate = faitsAbritel({ octets: Buffer.from(CSV.replace('"5 mars 2025"', '""')), ...f1 });
  const { jeu } = jeuAbritel(2025, [{ doc: sansDate.doc[0], id: 'V', modifie: '2026-12-01T00:00:00Z', faits: sansDate.faits, courant: false }, { doc: sansDate.doc[0], ...f1, faits: sansDate.faits, courant: true }], SOURCE, { fec: null, jeuFec: null }, new Date('2026-12-01T00:00:00Z'));
  assert.equal(jeu[1].a_prouver.filter((x) => /date de paiement absente/.test(x.raison)).length, 1);
});
