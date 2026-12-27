// Lot lignes-lmnp-2026-1 (docs/lancements/LOT-lignes-lmnp-2026-1.json), étapes 43 et 76 : chaque ligne de banque a un statut.
// Libellés et numéros INVENTÉS, à la forme réelle (dépôt public).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classer, controlerConfig } from '../compta/preuves/classement.js';
import { compterLignes, messageCompteurLignes } from '../compta/preuves/compteur-lignes.js';
import { rejugerAvant } from '../compta/preuves/scans.mjs';
import { passageDepuisLaBase } from '../compta/preuves/classement-base.mjs';
import { jugerLignes } from '../compta/preuves/verdicts.js';
import { rejugerScans } from '../api/_compta_scans.js';
import { rangerBanque } from '../api/_compta_base.js';
import { depotMemoire } from '../api/_pieces.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';

const lire = (/** @type {string} */ f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const cfg = JSON.parse(lire('config/classement.json'));
const r = (/** @type {string} */ compte, /** @type {string} */ libelle, montant = -100) => { const c = classer({ compte, libelle, montant }, cfg); return `${c.regle} ${c.categorie?.type}`; };

test('règles : fournisseur de plusieurs biens, fibre, magasin, outil, PayPal = pièce attendue, aucun bien choisi', () => {
  assert.deepEqual(controlerConfig(cfg), []);
  for (const [compte, l, attendu] of [
    ['CA', '01.02 Prlv Ohm Energie | Echeancier Electricite Ohm EnergieMars 0000OHM000 | FR00ZZZ Core', 'energie-a-lire piece'],
    ['SG', 'CARTE X0000 01/02 EDF PARTICULIER | COMMERCE ELECTRONIQUE', 'energie-a-lire piece'],
    ['CA', '01.02 Prlv Orange SA | Votre abonnement fibre (facture:XXXXX00)', 'orange-fibre piece'],
    ['CA', '01.02 Prlv Paypal (europe) S.a r.l. et Cie, | 000 | Core', 'paypal-prlv-2 piece'],
    ['SG', 'CARTE X0000 01/02 LA FOIR FOUILLE', 'equipement-2 piece'],
    ['SG', 'CARTE X0000 01/02 NOTION 0A0A-0000', 'outils-en-ligne piece'],
    ['BRED', "Frais attestation d'intérêts i 000", 'frais-attestation piece'],
    ['SG', '000001 VIR PERM | POUR: personne inventee | REF: 000 | MOTIF: parc', 'virements-autre-compte piece'],
    ['SG', 'CARTE X0000 01/02 ASF ARLES', 'commercants-muets piece'],
    ['SG', 'CARTE X0000 01/02 CORDONNERIE DE L', 'commercants-muets piece'],
    ['SG', 'CARTE X0000 01/02 SPEEDY', 'commercants-muets piece'],
    ['SG', 'CARTE X0000 01/02 STATION AVIA', 'commercants-muets piece'],
    ['SG', 'CARTE X0000 01/02 SODIPLEXI - UNIM', 'commercants-muets piece'],
    ['SG', 'CARTE X0000 01/02 YM', 'commercants-muets piece']]) {
    assert.equal(r(compte, l), attendu, l);
    assert.equal(classer({ compte, libelle: l, montant: -100 }, cfg).categorie.bien, undefined, l);
  }
});

test('règles : le libellé dit l’activité = vie privée ; frais de banque ; remboursement en ligne = pièce', () => {
  for (const [compte, l, attendu] of [['N26', 'SERVICE NAVIGO', 'vie-cartes-3 perso'], ['SG', 'CARTE X0000 01/02 ALDI FRSAU000', 'vie-cartes-3 perso'], ['N26', "LOTUS'S 0000 VILLE", 'vie-cartes-3 perso'],
    ['BRED', 'Intérêts i 000* | t.e.g 20%', 'frais-banque-2 perso'], ['CA', '01.02 Cotis ** Cotisation carte 000XXXXX0', 'frais-banque-2 perso'], ['N26', 'GAB DAB PARIS', 'dab-2 perso']]) assert.equal(r(compte, l), attendu, l);
  assert.equal(r('N26', 'UBER', 100), 'remboursements-2 piece');
  assert.equal(r('LCL', 'LCL CREDIT SATISFACTION 01.01.00 .', 100), 'frais-banque-2 perso');
});

test('règles : un commerçant nouveau reste sans règle, même s’il finit comme un nom de la liste', () => {
  for (const l of ['CARTE X0000 01/02 COMMERCE INVENTE', 'CARTE X0000 01/02 COMMERCE INVENTE YM', 'CARTE X0000 01/02 SALON Charenton-le-Pont', 'CARTE X0000 01/02 GARAGE TDE']) assert.equal(r('SG', l), 'null undefined', l);
  assert.equal(r('SG', '000001 VIR PERM | POUR: personne inventee | REF: 000 | MOTIF: autre'), 'null undefined');
});

test('règles : un prélèvement, un virement ou un prêt qui contient un mot de la vie privée reste sans règle', () => {
  for (const [compte, l] of [['CA', '01.02 Prlv E LECLERC ENERGIES | 000 | Core'], ['SG', 'CARTE X0000 01/02 E LECLERC ENERGIES'], ['SG', '000001 VIR INST | POUR: artisan invente | MOTIF: bistrot'],
    ['SG', '000001 VIR PERM | POUR: artisan invente | MOTIF: remplacement de la carte chaudiere'], ['CA', 'Intérêts intercalaires prêt habitat | t.e.g'], ['N26', 'ARTISAN INVENTE pharmacy']]) assert.equal(r(compte, l), 'null undefined', l);
});

test('règles nouvelles à la fin : aucune règle d’avant ne vient après elles, donc une ligne déjà classée ne change pas', () => {
  const ids = cfg.regles.map((/** @type {any} */ x) => x.id), n = ids.indexOf('frais-banque-2');
  assert.equal(ids[n - 1], 'proches');
  assert.equal(r('CA', '01.02 Prlv Orange SA | Votre abonnement internet (facture)'), 'orange lmnp');
  assert.equal(r('CA', '01.02 Prlv Paypal Europe S.a.r.l.'), 'paypal-prlv piece');
  assert.equal(r('SG', 'CARTE X0000 01/02 AUCHAN PASTA BASTA'), 'vie-cartes perso', 'répond aux deux : l’ancienne gagne');
});

const L = (/** @type {string} */ id, montant = -100, regle = /** @type {string|null} */ ('x'), type = /** @type {string|null} */ ('piece')) => ({ id, montant, regle, type });

test('compteur : chaque ligne une fois, par sens ; somme = total', () => {
  const lignes = [L('a'), L('b#1', -1), L('b#2', -2), L('c', -1, 'x', 'perso'), L('d', -1, 'x', 'interne'), L('e', -1, 'x', 'pret'), L('f', -1, 'x', 'lmnp'), L('g', 5, 'x', 'intermediaire'), L('h', 0, 'x', 'societe'), L('i', 3)];
  const v = [{ ligne: 'a', verdict: 'reliee' }, { ligne: 'b#1', verdict: 'a-prouver', raison: 'papier absent' }, { ligne: 'b#2', verdict: 'annule' }, { ligne: 'f', verdict: 'perso' }, { ligne: 'i', verdict: 'a-prouver', raison: 'papier absent' }, { ligne: 'orpheline', verdict: 'reliee' }];
  const c = compterLignes(lignes, v);
  assert.deepEqual(c.debits, { total: 7, reliees: 1, hors_location: 2, ailleurs: 2, annulees: 1, a_prouver: 1, sans_statut: 0 });
  assert.deepEqual(c.credits, { total: 3, reliees: 0, hors_location: 1, ailleurs: 1, annulees: 0, a_prouver: 1, sans_statut: 0 });
  const m = messageCompteurLignes(c);
  assert.equal(m.ecart, false);
  assert.match(m.textes[0], /^débits : 7 sur 7 avec un statut ; 1 reliées à un papier, 2 hors location, 2 virements internes/);
});

test('compteur BLOQUANT : sans règle, type inconnu, sans verdict, deux verdicts, verdict inconnu, à prouver sans raison = sans statut', () => {
  const lignes = [L('a', -1, null, null), L('b', -1, 'x', 'autre'), L('c'), L('d'), L('e'), L('f'), L('g', -1, 'x', null), L('h', -1, null, 'perso')];
  const v = [{ ligne: 'd', verdict: 'reliee' }, { ligne: 'd', verdict: 'annule' }, { ligne: 'e', verdict: 'autre' }, { ligne: 'f', verdict: 'a-prouver', raison: ' ' }];
  const c = compterLignes(lignes, v);
  assert.equal(c.debits.sans_statut, 8);
  const m = messageCompteurLignes(c);
  assert.equal(m.ecart, true);
  assert.match(m.textes[0], /^ÉCART débits : 0 sur 8 avec un statut ; 8 SANS STATUT$/);
  assert.equal(compterLignes([L('a')], null).debits.sans_statut, 1, 'verdicts absents');
  for (const faux of [undefined, null, {}, { debits: c.debits }, { debits: { ...c.debits, total: 9 }, credits: c.credits }]) assert.deepEqual(messageCompteurLignes(faux), { ecart: true, textes: ['ÉCART compteur des lignes de banque absent ou faux'] });
});

test('le juge des pièces donne un verdict et une raison à chaque ligne qu’il juge, montant ou date illisibles compris', () => {
  const lignes = [{ ...L('a'), compte: 'SG', date: '2026-03-01', libelle: 'CARTE X0000 INVENTE' }, { ...L('b'), compte: 'SG', date: 'illisible', libelle: 'x' }, { ...L('c', 0), compte: 'SG', date: '2026-03-01', libelle: 'x' }];
  const c = compterLignes(lignes, jugerLignes(/** @type {any} */ (lignes), [], []).verdicts);
  assert.deepEqual([c.debits.a_prouver, c.credits.a_prouver, c.debits.sans_statut + c.credits.sans_statut], [2, 1, 0]);
});

const AN = 2026, SHA = 'a'.repeat(64);
const SCAN = (/** @type {string} */ date) => ({ v: '0'.repeat(16), pages1: [''], pages2: [`MAGASIN INVENTE\n${date}\nTOTAL TTC 12,30 EUR`] }); // inventé
/** @param {string} dateLue */
async function base(dateLue) {
  const depot = Object.assign(depotMemoire([]), { faits: creerFaits(stockageMemoire()), journalBanque: async () => ({ ok: true, lignes: [] }) });
  await depot.etatEcrire(`base-pieces:lmnp:${AN}:f1`, { nom: 'ticket.pdf', fichier: 'f1', empreinte: SHA, pieces: [{ rang: 1, type: 'ticket', vendeur: 'Brico Invente', date: '2026-03-01', montant: 1230, page: 1, montant_verifie: false, montant_ocr: false }] }); // inventé
  await depot.etatEcrire(`texte-ocr:${SHA}`, SCAN(dateLue));
  return depot;
}
const LIGNE = { id: 'SG|r|1#0', compte: 'SG', date: '2026-03-02', montant: -1230, libelle: 'CARTE X0000 01/03 BRICO INVENTE', regle: 'bricolage', type: 'piece', pcg: null, bien: null }; // inventé
const ranger = (/** @type {any} */ depot) => rangerBanque({ an: AN, lignes: [LIGNE] }, { depot, porte: async () => ({}) });

test('ticket scanné déjà lu : jugé avant les liens, relié dans le même passage ; date illisible = reste à prouver', async () => {
  const sans = await ranger(await base('01/03/2026'));
  assert.equal(sans.compteur_lignes.debits.a_prouver, 1, 'sans la relecture : à prouver');
  const depot = await base('01/03/2026');
  assert.equal((await rejugerScans(depot, AN)).prouvees, 1);
  const r1 = await ranger(depot);
  assert.deepEqual([r1.ok, r1.compteur_lignes.debits.reliees, r1.compteur_lignes.debits.sans_statut], [true, 1, 0]);
  const flou = await base('date effacee');
  assert.equal((await rejugerScans(flou, AN)).prouvees, 0);
  assert.equal((await ranger(flou)).compteur_lignes.debits.a_prouver, 1);
});

test('relecture avant les liens : appelée une fois, panne dite sans arrêter ; jamais pour une année comparée au cabinet', async () => {
  const net = (/** @type {any} */ t) => String(t).replace(/\d/g, '#');
  assert.match(await rejugerAvant(AN, async () => ({ ok: true, relues: 4, prouvees: 3 }), net), /4 pièce\(s\) en doute, 3 retrouvée\(s\)$/);
  assert.match(await rejugerAvant(AN, async () => { throw new Error('délai 60'); }, net), /jugement arrêté avant les liens \(délai ##\), ce qui est retrouvé est gardé/);
  for (const [an, attendus] of /** @type {[number, string[]][]} */ ([[2026, ['scansrobot', 'recalculbase']], [2025, ['recalculbase']]])) {
    /** @type {string[]} */ const ops = [];
    await passageDepuisLaBase(an, { code: 'c1', dire: () => {}, appel: async (q) => { ops.push(q.replace(/^op=(\w+).*/, '$1')); return { ok: false, erreur: 'arrêt' }; } });
    assert.deepEqual(ops, attendus, String(an));
  }
});

test('passage depuis la base : une ligne sans statut ou un compteur absent = écart de plus, dit au journal', async () => {
  const bon = compterLignes([L('a', -1, 'x', 'perso')], []), mauvais = compterLignes([L('a')], []);
  const passer = async (/** @type {any} */ compteur_lignes) => {
    /** @type {string[]} */ const dits = [];
    const n = await passageDepuisLaBase(2026, { code: 'c1', dire: (t) => dits.push(t), attendre: async () => {}, appel: async (q) => (q.startsWith('op=recalculbase') ? { ok: true, lignes: 1, pieces: 0, reliees: 0, sans_lien: 0, releves_lus_le: '2026-12-01', compteur_lignes, erreur_jeu: 'arrêt' } : { ok: true, relues: 0, prouvees: 0 }) });
    return { n, dits: dits.join('\n') };
  };
  const a = await passer(bon), b = await passer(mauvais), c = await passer(undefined);
  assert.deepEqual([b.n - a.n, c.n - a.n], [1, 1]);
  assert.match(a.dits, /débits : 1 sur 1 avec un statut/);
  assert.match(b.dits, /ÉCART débits : 0 sur 1/);
  assert.match(c.dits, /ÉCART compteur des lignes de banque absent/);
});

test('passage complet : relecture avant les liens hors année du cabinet, compteur bloquant juste après', () => {
  const s = lire('compta/preuves/classement.mjs');
  const i = s.indexOf('if (hors) console.log(await rejugerAvant(AN, appli, sansChiffre));'), j = s.indexOf("await appli('op=basebanque'"), k = s.indexOf('messageCompteurLignes(bb.compteur_lignes); if (cl.ecart) bloquants++;');
  assert.ok(i > 0 && i < j && j < k);
});
