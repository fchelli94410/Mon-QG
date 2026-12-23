// Lot 53-format-releve (action 53 de la feuille de route) : un nouveau format de relevé s'ajoute par une description
// (config/formats-releves.json) et un test, sans réécrire le lecteur. Banque, opérations et montants INVENTÉS.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { banqueDuNom, lireReleve, jugerReleve, jugerChaine, BANQUES } from '../compta/preuves/releves.js';
import { verifierFormats } from '../compta/preuves/format-decrit.js';
import { faitsReleve, jeuReleves } from '../compta/faits/releves.js';

const lire = (/** @type {string} */ f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const CONFIG = JSON.parse(lire('config/formats-releves.json'));

/** deux banques inventées : l'une en colonnes Débit / Crédit, l'autre en une seule colonne signée */
const FORMATS = {
  FICTIVE: { source: 'format inventé pour ce test', nom: 'Banque Fictive', periode: 'Relevé du {date} au {date}', soldeDebut: 'Solde (EUR) initial', soldeFin: 'Solde (EUR) final', totaux: 'Total + frais', sens: 'colonnes', debit: 'Débit', credit: 'Crédit', dates: 'jj/mm/aaaa' },
  SIGNEE: { source: 'format inventé pour ce test', nom: 'Banque Signee', periode: 'Période du {date} au {date}', soldeDebut: 'Ancien avoir', soldeFin: 'Nouvel avoir', totalDebit: 'Sorties', totalCredit: 'Entrées', sens: 'signe', montant: 'Montant', dates: 'jj.mm' }
};
/** ligne à colonnes : montant calé à droite sur la fin de la colonne Débit (80) ou Crédit (100) */
const L = (/** @type {string} */ g, d = '', c = '') => (g.padEnd(80 - d.length) + d).padEnd(c ? 100 - c.length : 0) + c;
const TETE = L('Date        Valeur       Opération', 'Débit', 'Crédit');
const FICTIF = [
  'BANQUE FICTIVE                       Relevé du 01/01/2031 au 31/01/2031', '',
  TETE, L('Solde (EUR) initial', '', '1 000,00'), // inventé
  L('03/01/2031  04/01/2031   VIREMENT LOYER', '', '1 200,00'), '             LOCATAIRE INVENTÉ', // inventé
  L('05/01/2031  05/01/2031   PRLV EAU FACTURE 12', '45,10'), '\fsuite', TETE, // inventé
  L('20/01/2031  21/01/2031   SOLDE (EUR) INITIAL FACTURE 7', '154,90'), // inventé
  L('Total + frais', '200,00', '1 200,00'), // inventé
  L('Solde (EUR) final', '', '2 000,00') // inventé
].join('\n');
const lu = (/** @type {string} */ t, b = 'FICTIVE') => lireReleve(t, /** @type {any} */ (b), undefined, FORMATS);
const refuse = (/** @type {any} */ r, /** @type {RegExp} */ re) => { const j = jugerReleve(r); assert.equal(j.ok, false); assert.match(j.ecarts.join(' ; '), re); };

test('un nouveau format décrit en configuration passe le lecteur et le juge', () => {
  const r = lu(FICTIF);
  assert.deepEqual([r.du, r.au, r.ancien, r.nouveau, r.totD, r.totC], ['2031-01-01', '2031-01-31', 100000, 200000, 20000, 120000]);
  assert.deepEqual(r.ops, [
    { date: '2031-01-03', montant: 120000, libelle: 'VIREMENT LOYER | LOCATAIRE INVENTÉ', page: 1, rang: 1 },
    { date: '2031-01-05', montant: -4510, libelle: 'PRLV EAU FACTURE 12', page: 1, rang: 2 },
    { date: '2031-01-20', montant: -15490, libelle: 'SOLDE (EUR) INITIAL FACTURE 7', page: 2, rang: 3 }
  ]);
  assert.deepEqual(jugerReleve(r), { ok: true, ecarts: [], operations: 3 });
});

const SIGNE = [
  'Période du 15.12.2030 au 14.01.2031', `${'Date   Libellé'.padEnd(53)}Montant`,
  `${'Ancien avoir'.padEnd(53)}-100,00`, // inventé
  `${'20.12  CARTE ÉPICERIE'.padEnd(53)}-12,50`, `${'31.12  FRAIS'.padEnd(53)}7,50-`, `${'02.01  REMBOURSEMENT'.padEnd(52)}+320,00`, // inventé
  `${'Sorties'.padEnd(53)}-20,00`, `${'Entrées'.padEnd(53)}+320,00`, // inventé
  `${'Nouvel avoir'.padEnd(53)}+200,00` // inventé
].join('\n');

test('colonne unique signée (devant ou derrière), dates sans année à cheval sur deux années', () => {
  const r = lu(SIGNE, 'SIGNEE');
  assert.deepEqual(r.ops.map((/** @type {any} */ o) => [o.date, o.montant]), [['2030-12-20', -1250], ['2030-12-31', -750], ['2031-01-02', 32000]]);
  assert.deepEqual([r.ancien, r.nouveau], [-10000, 20000]);
  assert.equal(jugerReleve(r).ok, true);
  const sans = SIGNE.replace('+320,00\nSorties', ' 320,00\nSorties');
  refuse(lu(sans, 'SIGNEE'), /sens illisible/);
  const permis = { ...FORMATS, SIGNEE: { ...FORMATS.SIGNEE, sansSigne: 'credit' } };
  assert.equal(jugerReleve(lireReleve(sans, /** @type {any} */ ('SIGNEE'), undefined, permis)).ok, true);
});

test('banque inconnue : refusée avec la raison, jamais lue comme un relevé du Crédit Agricole', () => {
  const ca = 'RELEVE DE COMPTES EN EUROS N° 001\nAncien solde créditeur au 31.12.2030   100,00\nTotal des opérations   0,00   0,00\nNouveau solde créditeur au 31.01.2031   100,00'; // inventé
  const r = lireReleve(ca, /** @type {any} */ ('INCONNUE'));
  assert.deepEqual([r.ops, r.ancien], [[], undefined]);
  refuse(r, /format de relevé inconnu/);
  refuse(lireReleve(FICTIF, /** @type {any} */ ('FICTIVE')), /format de relevé inconnu/); // sans sa description
  refuse(lireReleve(FICTIF, /** @type {any} */ ('constructor')), /format de relevé inconnu/);
});

test('un chiffre changé, une opération perdue : refusé par le juge', () => {
  refuse(lu(FICTIF.replace('45,10', '45,16')), /somme des débits/);
  refuse(lu(FICTIF.split('\n').filter((l) => !l.includes('LOYER')).join('\n')), /somme des crédits/);
});

test('étiquette imprimée deux fois : même valeur acceptée, valeurs différentes refusées', () => {
  const rappel = (/** @type {string} */ v) => FICTIF.replace('\fsuite', `\f${L('Solde (EUR) initial', '', v)}`);
  assert.equal(jugerReleve(lu(rappel('1 000,00'))).ok, true); // inventé
  refuse(lu(rappel('1 001,00')), /ancien illisible/); // inventé
  refuse(lu(FICTIF.replace('\fsuite', '\fRelevé du 01/01/2031 au 28/02/2031')), /fin de période illisible/);
});

test('découvert : le signe du solde vient du relevé, jamais positif par défaut', () => {
  const vide = (/** @type {string} */ d, /** @type {string} */ f) => ['Relevé du 01/02/2031 au 28/02/2031', TETE, d, L('Total + frais', '0,00', '0,00'), f].join('\n');
  const deb = lu(vide(L('Solde (EUR) initial', '300,00'), L('Solde (EUR) final', '300,00'))); // inventé
  assert.deepEqual([deb.ancien, deb.nouveau, jugerReleve(deb).ok, deb.ops.length], [-30000, -30000, true, 0]);
  const mot = lu(vide('Solde (EUR) initial débiteur au 01/02/2031   300,00', 'Solde (EUR) final débiteur au 28/02/2031   300,00')); // inventé
  assert.deepEqual([mot.ancien, jugerReleve(mot).ok], [-30000, true]);
  refuse(lu(vide('Solde (EUR) initial   300,00', 'Solde (EUR) final   300,00')), /ancien illisible/); // inventé : ni colonne, ni signe, ni mot
  refuse(lu(vide(L('Solde (EUR) initial', '', '-300,00'), L('Solde (EUR) final', '', '-300,00'))), /ancien illisible/); // inventé : signe contraire à la colonne
});

test('relecture : signe non reconnu à côté d\'un solde = illisible, même un mois sans opération où le juge ne voit rien', () => {
  const permis = { SIGNEE: { ...FORMATS.SIGNEE, sansSigne: 'credit' } };
  const mois = (/** @type {string} */ v) => lireReleve(['Période du 01.02.2031 au 28.02.2031', `${'Date   Libellé'.padEnd(53)}Montant`, `Ancien avoir   ${v}`, 'Sorties  0,00', 'Entrées  0,00', `Nouvel avoir   ${v}`].join('\n'), 'SIGNEE', undefined, permis);
  for (const v of ['-  300,00', 'EUR-300,00', '€-300,00', '300,00 €-', '(300,00)', '– 300,00', '300,00 DB', '300,00 D', 'découvert 300,00']) refuse(mois(v), /ancien illisible/); // inventé
  for (const v of ['300,00', '300,00 €', 'au 01.02.2031 : 300,00 EUR', '+300,00']) assert.equal(mois(v).ancien, 30000, v); // inventé
  assert.equal(mois('-300,00 €').ancien, -30000); // inventé
});

test('relecture : une phrase qui cite « Crédit » et « Débit » avant le tableau ne donne jamais le sens d\'un solde', () => {
  const phrase = `${'Crédit'.padStart(80)}${'Débit'.padStart(20)}`; // colonnes à l'envers
  const r = lu(['Relevé du 01/02/2031 au 28/02/2031', phrase, L('Solde (EUR) initial', '', '300,00'), TETE, L('Total + frais', '0,00', '0,00'), L('Solde (EUR) final', '', '300,00')].join('\n')); // inventé
  assert.notEqual(r.ancien, -30000);
  refuse(r, /ancien illisible/);
});

test('montant jamais tronqué, trop de montants sur une ligne de solde ou de total : illisible', () => {
  assert.equal(jugerReleve(lu(FICTIF.replaceAll('1 200,00', '1200,00'))).ok, true); // inventé
  assert.equal(jugerReleve(lu(FICTIF.replaceAll('1 200,00', '1.200,00'))).ok, true); // inventé
  assert.equal(jugerReleve(lu(FICTIF.replaceAll('1 200,00', '1\u00a0200,00'))).ok, true); // inventé
  for (const x of ["1'200,00", '1_200,00', '1,200.00']) refuse(lu(FICTIF.replaceAll('1 200,00', x)), /illisible/); // inventé
  refuse(lu(FICTIF.replace(L('Solde (EUR) final', '', '2 000,00'), `Solde (EUR) final ${'50,00'.padStart(30)}${'2 000,00'.padStart(52)}`)), /nouveau illisible/); // inventé
  // soldes et opération tronqués ensemble (100 + 1200 = 1300 lu 100 + 200 = 300) : jamais juste sur une valeur fausse
  const t = ['Relevé du 01/01/2031 au 31/01/2031', TETE, L('Solde (EUR) initial', '', '100,00'), L('03/01/2031 VIREMENT', '', '1200,00'), L('Total + frais', '0,00', '1200,00'), L('Solde (EUR) final', '', '1300,00')].join('\n'); // inventé
  assert.deepEqual([lu(t).nouveau, lu(t).totC, jugerReleve(lu(t)).ok], [130000, 120000, true]);
});

test('texte vide ou date impossible : illisible, jamais 0', () => {
  const r = lu('');
  for (const k of ['ancien', 'nouveau', 'totD', 'totC', 'du', 'au']) assert.ok(r[k] === undefined || Number.isNaN(r[k]), k);
  refuse(r, /ancien illisible/);
  refuse(lu(FICTIF.replace('05/01/2031  05', '35/01/2031  05')), /opération sans date/);
  refuse(lu(FICTIF.replace('au 31/01/2031', 'au 31/02/2031')), /fin de période illisible/);
});

test('deux mois enchaînés, dont un à découvert', () => {
  const fev = ['Relevé du 01/02/2031 au 28/02/2031', TETE, L('Solde (EUR) initial', '', '2 000,00'), L('10/02/2031 TRAVAUX', '2 300,00'), L('Total + frais', '2 300,00', '0,00'), L('Solde (EUR) final', '300,00')].join('\n'); // inventé
  const mars = ['Relevé du 01/03/2031 au 31/03/2031', TETE, L('Solde (EUR) initial', '300,00'), L('Total + frais', '0,00', '0,00'), L('Solde (EUR) final', '300,00')].join('\n'); // inventé
  const rs = [FICTIF, fev, mars].map((t) => lu(t));
  assert.deepEqual(rs.map((r) => jugerReleve(r).ok), [true, true, true]);
  assert.equal(jugerChaine(rs).ok, true);
  assert.equal(jugerChaine([rs[0], rs[1], lu(mars.replaceAll(L('Solde (EUR) initial', '300,00'), L('Solde (EUR) initial', '', '300,00')))]).ok, false); // inventé
});

test('du relevé au jeu « releves » : faits rangés à leur place, rien « à prouver »', () => {
  const f = { texte: FICTIF, banque: /** @type {any} */ ('FICTIVE'), octetsSha: 'a'.repeat(64), nom: '2031-01-31 - Releve Banque Fictive.pdf', id: 'id1' };
  const { doc, faits, aProuver } = faitsReleve(f, FORMATS);
  assert.deepEqual(aProuver, []);
  assert.deepEqual(faits.map(([, v]) => v.champs.etiquette).sort(), ['ancien', 'debut', 'fin', 'nouveau', 'total_credit', 'total_debit']);
  const r = lu(FICTIF);
  const jeu = jeuReleves(2031, {
    comptes: [{ id: 'fictif', banque: 'FICTIVE', debut: '2031-01-01', fin: '2031-01-31' }],
    docs: [{ doc: doc[0], compte: 'fictif', id: 'id1', nom: f.nom, modifie: null, texte_sha: null, faits }],
    journal: new Map([[doc[0].split(':')[1], { releve: { du: r.du, au: r.au, ancien: r.ancien, nouveau: r.nouveau, total_debit: r.totD, total_credit: r.totC, operations: 3 }, lignes: r.ops.map((/** @type {any} */ o) => ({ rang: o.rang, date_op: o.date, montant: o.montant, libelle: o.libelle })) }]]),
    manquants: []
  }, new Date('2032-01-01T00:00:00Z'));
  const texte = JSON.stringify(jeu);
  assert.match(texte, /"equilibre":true/);
  assert.doesNotMatch(texte, /introuvable|non rangé en fait|incohérents|≠ journal/);
  assert.throws(() => faitsReleve(f, {}), /banque inconnue/);
});

test('banque du nom : les 5 banques gardent la priorité, une banque décrite est reconnue par son nom', () => {
  assert.equal(banqueDuNom('2031-01-31 - Releve Banque Fictive compte 12.pdf', FORMATS), 'FICTIVE');
  assert.equal(banqueDuNom('2031-01-31 - Releve LCL compte 12.pdf', FORMATS), 'LCL');
  assert.equal(banqueDuNom('2031-01-31 - Releve Banque Fictives.pdf', FORMATS), null);
});

test('description fautive : refusée, le format et le champ sont nommés', () => {
  assert.deepEqual(verifierFormats(FORMATS), []);
  const avec = (/** @type {Record<string, any>} */ x, code = 'FICTIVE') => verifierFormats({ [code]: { ...FORMATS.FICTIVE, ...x } }).join(' ; ');
  assert.match(avec({ soldeFin: undefined }), /FICTIVE : soldeFin/);
  assert.match(avec({ soldFin: 'x' }), /FICTIVE : champ inconnu soldFin/);
  assert.match(avec({ totaux: undefined }), /FICTIVE : totaux/);
  assert.match(avec({ totaux: undefined, totalDebit: 'Sorties' }), /FICTIVE : totaux/);
  assert.match(avec({ periode: 'Relevé au {date}' }), /FICTIVE : periode/);
  assert.match(avec({ dates: 'mm/jj/aaaa' }), /FICTIVE : dates/);
  assert.match(avec({ sens: 'devine' }), /FICTIVE : sens/);
  assert.match(avec({ soldeFin: 'Solde (EUR) initial bis' }), /FICTIVE : .*même début/);
  assert.match(avec({}, 'LCL'), /LCL : code déjà pris/);
  assert.match(avec({ nom: 'CA Fictive' }), /FICTIVE : nom/);
  assert.match(verifierFormats({ A1: FORMATS.FICTIVE, B2: { ...FORMATS.FICTIVE, nom: 'Banque Fictive Pro' } }).join(' ; '), /B2 : nom/);
  assert.match(verifierFormats({ SIGNEE: { ...FORMATS.SIGNEE, totalDebit: undefined, totalCredit: undefined, totaux: 'Total' } }).join(' ; '), /SIGNEE : totaux/);
  refuse(lireReleve(FICTIF, /** @type {any} */ ('FICTIVE'), undefined, /** @type {any} */ ({ FICTIVE: { ...FORMATS.FICTIVE, soldeFin: undefined } })), /soldeFin/);
});

test('la configuration livrée est juste, chaque compte suivi a son lecteur, et elle part en ligne avec les autres', () => {
  assert.deepEqual(verifierFormats(CONFIG.formats), []);
  for (const c of JSON.parse(lire('config/comptes-suivis.json')).comptes) assert.ok([...BANQUES, ...Object.keys(CONFIG.formats)].includes(c.banque), `${c.id} : banque sans lecteur`);
  for (const [f, x] of Object.entries(JSON.parse(lire('vercel.json')).functions)) if (/config\/lecteurs\.json/.test(x.includeFiles)) assert.match(x.includeFiles, /config\/formats-releves\.json/, f);
  // api/home.js n'a pas cette liste : l'hébergeur suit seulement la forme « const req = createRequire(import.meta.url) » puis « req('…') »
  const code = lire('compta/preuves/releves.js');
  assert.match(code, /^const req = createRequire\(import\.meta\.url\);$/m);
  assert.match(code, /= req\('\.\.\/\.\.\/config\/formats-releves\.json'\)/);
});
