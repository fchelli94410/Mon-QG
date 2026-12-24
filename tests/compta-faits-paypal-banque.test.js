// Lot PP2 (24/12/2026) : virements entre PayPal et la banque, achat payé (compta/faits/paypal-banque.js, api/_compta_faits_paypal.js).
// Cas : docs/lancements/LOT-PP2.json. Noms, montants et numéros inventés (dépôt public), à la mise en page de l'export réel.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { REGLES_PAYPAL, VERSION_PAYPAL, choisirReleve, lirePaypal } from '../compta/faits/paypal.js';
import { REGLES_PAYPAL_BANQUE, VERSION_PAYPAL_BANQUE, jeuPaypalBanque } from '../compta/faits/paypal-banque.js';
import { VERSION_AIRBNB } from '../compta/faits/airbnb.js';
import { rangerPaypal } from '../api/_compta_faits_paypal.js';
import { creerFaits, cleJeu, cleFin } from '../api/_faits.js';

const AN = 2031, TOPUP = 'Virement bancaire sur le compte PayPal ', RETRAIT = 'Retrait initié par l\'utilisateur', ACHAT = 'Paiement préapprouvé d\'un utilisateur de facture de paiement', REMB = 'Remboursement de paiement', CONV = 'Conversion de devise standard';
const TETE = '"Date","Heure","Fuseau horaire","Nom","Type","État","Devise","Montant","Frais","Total","Taux de change","Numéro de reçu","Solde","Numéro de transaction","Description"';
const eur = (/** @type {number} */ c) => `${c < 0 ? '-' : ''}${Math.floor(Math.abs(c) / 100)},${String(Math.abs(c) % 100).padStart(2, '0')}`;
/** lignes [date JJ/MM, nom, type, centimes, options] ; soldes calculés sur les lignes en euros @param {any[]} ls */
function csv(ls) {
  let s = 1000;
  return Buffer.from('\uFEFF' + [TETE, ...ls.map(([jm, nom, type, c, o = {}], i) => {
    const devise = o.devise || 'EUR', frais = o.frais ?? 0;
    if (devise === 'EUR') s += c + frais;
    const x = { m: eur(c), f: eur(frais), t: eur(c + frais), ...o.brut };
    return [`${jm}/${o.an || AN}`, o.heure ?? '13:00:00', o.fuseau || 'CET', nom, type, o.etat || 'Terminé', devise, x.m, x.f, x.t, '', '', eur(s), o.id ?? `TX${String(i).padStart(4, '0')}`, ''].map((v) => `"${v}"`).join(',');
  })].join('\r\n') + '\r\n');
}
const NOM = `${AN + 1}-01-10 - Releve PayPal activite (${AN}-01-01 au ${AN}-12-31).csv`, ATT = { etat: 'En attente' };
/** @param {any[]} ls @param {any} [o] */
function calculer(ls, o = {}) {
  const octets = o.octets || csv(ls), { releve } = choisirReleve([{ id: 'P1', nom: o.nom || NOM, modifie: 'm1' }], AN);
  assert.ok(releve);
  const f = { octets, nom: releve.nom, id: 'P1', modifie: 'm1' };
  return jeuPaypalBanque(AN, f, releve, lirePaypal(f, AN, releve).nombres, new Date('2032-02-01T00:00:00Z'));
}
const mvts = (/** @type {any[]} */ ls, /** @type {any} */ o = {}) => calculer(ls, o).jeu[1].mouvements;
const topup = (/** @type {string} */ jm, /** @type {number} */ c, /** @type {any} */ o = {}) => [jm, '', TOPUP, c, { ...ATT, ...o }];
const achat = (/** @type {string} */ jm, /** @type {number} */ c, /** @type {any} */ o = {}) => [jm, o.nom || 'Marchand Inventé', o.type || ACHAT, c, o];

test('PP2 : virement venu de la banque avec son achat ; retrait terminé ou en cours, seul', () => {
  const r = calculer([[ '06/01', '', RETRAIT, -900, {} ], ['19/04', '', RETRAIT, -800, { etat: 'En cours de traitement' }], achat('27/10', -500), topup('27/10', 500)]), j = r.jeu[1];
  assert.deepEqual(j.mouvements.map((/** @type {any} */ x) => [x.date, x.sens, x.montant, x.raison]), [[`${AN}-01-06`, 'vers-banque', -900, null], [`${AN}-04-19`, 'vers-banque', -800, null], [`${AN}-10-27`, 'depuis-banque', 500, null]]);
  assert.deepEqual([j.mouvements[0].achat, j.complet, j.a_prouver, r.faits.length], [null, true, [], 4]);
  const a = j.mouvements[2].achat;
  assert.deepEqual([a.marchand, a.type, a.montant, a.devise, a.contre_valeur, a.remboursements], ['Marchand Inventé', ACHAT, -500, 'EUR', null, []]);
  // un fait par ligne imprimée ; la date et le numéro du virement y sont, le lien et la raison seulement dans le jeu
  const faits = new Map(r.faits);
  assert.deepEqual([faits.get(a.fait).tiers_imprime, faits.get(j.mouvements[2].fait).tiers_imprime, faits.get(j.mouvements[2].fait).reference], ['Marchand Inventé', null, 'TX0003']);
  assert.ok(r.faits.every(([k, v]) => k.startsWith('fait:paypal-banque:') && !('raison' in v.champs)));
});

test('PP2 : achat payé en partie par le solde, montants gardés ; virement plus grand que l\'achat à prouver', () => {
  const [p] = mvts([achat('27/10', -500), topup('27/10', 300)]); assert.deepEqual([p.montant, p.achat.montant, p.raison], [300, -500, null]);
  const [g] = mvts([achat('27/10', -500), topup('27/10', 501)]); assert.equal(g.raison, 'virement plus grand que l\'achat');
});

test('PP2 : achat en devise : contre-valeur lue sur la seule conversion en euros de la même heure', () => {
  const D = { devise: 'SGD' }, base = [achat('02/03', -700, D), ['02/03', '', CONV, 700, D]], conv = ['02/03', '', CONV, -480, {}];
  const [x] = mvts([...base, conv, topup('02/03', 480)]); assert.deepEqual([x.achat.devise, x.achat.montant, x.achat.contre_valeur.montant, x.raison], ['SGD', -700, -480, null]);
  for (const ls of [[...base, topup('02/03', 480)], [...base, conv, conv, topup('02/03', 480)]]) { const [y] = mvts(ls); assert.deepEqual([y.achat.montant, y.achat.contre_valeur, y.raison], [-700, null, 'contre-valeur en euros non lue']); }
  assert.equal(mvts([...base, conv, topup('02/03', 481)])[0].raison, 'virement plus grand que l\'achat');
});

test('PP2 : aucun achat sûr : autre heure, autre fuseau, pas terminé, deux achats, deux virements, achat illisible, heure absente', () => {
  const seul = (/** @type {any[]} */ ls) => { const m = mvts(ls); assert.ok(m.every((/** @type {any} */ x) => x.achat === null)); return [...new Set(m.map((/** @type {any} */ x) => x.raison))]; };
  const NON = ['achat payé par ce virement non trouvé'], PLUS = ['plusieurs opérations à la même heure'];
  assert.deepEqual(seul([achat('27/10', -500, { heure: '13:00:01' }), topup('27/10', 500)]), NON);
  assert.deepEqual(seul([achat('27/10', -500, { fuseau: 'CEST' }), topup('27/10', 500)]), NON);
  assert.deepEqual(seul([achat('27/10', -500, ATT), topup('27/10', 500)]), NON);
  assert.deepEqual(seul([achat('27/10', -500), achat('27/10', -200, { nom: 'Autre Marchand' }), topup('27/10', 500)]), PLUS);
  assert.deepEqual(seul([achat('27/10', -500), topup('27/10', 300), topup('27/10', 200)]), PLUS);
  assert.deepEqual(seul([achat('27/10', -500), achat('27/10', -200, { nom: 'Autre Marchand', brut: { m: 'abc' } }), topup('27/10', 500)]), PLUS);
  for (const heure of ['', 'midi']) assert.deepEqual(seul([achat('27/10', -500, { heure }), topup('27/10', 500, { heure })]), ['heure du virement illisible']);
});

test('PP2 : blocage et son annulation à la même heure : l\'achat reste trouvé ; libellé avec espace ou casse différente reconnu', () => {
  const [x] = mvts([achat('27/10', -500, { type: 'Suspension de compte pour autorisation en cours', ...ATT }), achat('27/10', 500, { type: 'Annulation de suspension de compte standard' }), achat('27/10', -500), ['27/10', '', 'VIREMENT bancaire sur le compte  PayPal', 500, ATT]]);
  assert.deepEqual([x.achat.type, x.raison], [ACHAT, null]);
});

test('PP2 : remboursement postérieur du même marchand gardé avec l\'achat, à prouver ; les autres remboursements jamais gardés', () => {
  const A = [achat('10/05', -500), topup('10/05', 500)], RAISON = 'remboursement possible du marchand';
  for (const c of [500, 120]) { const [x] = mvts([...A, achat('20/05', c, { type: REMB })]); assert.deepEqual([x.achat.remboursements.map((/** @type {any} */ y) => [y.date, y.montant]), x.raison], [[[`${AN}-05-20`, c]], RAISON]); }
  // deux achats possibles du même marchand : dit sur chacun
  assert.deepEqual(mvts([...A, achat('12/05', -500), topup('12/05', 500), achat('20/05', 500, { type: REMB })]).map((/** @type {any} */ x) => x.raison), [RAISON, RAISON]);
  // avant l'achat, autre devise, autre marchand, plus grand que l'achat, à l'heure d'un retrait : ni rattaché ni gardé
  for (const l of [achat('09/05', 500, { type: REMB }), achat('20/05', 500, { type: REMB, devise: 'USD' }), achat('20/05', 500, { type: REMB, nom: 'Autre Marchand' }), achat('20/05', 501, { type: REMB })]) {
    const r = calculer([l, ...A, ['20/05', '', RETRAIT, -500, {}]]); assert.deepEqual([r.jeu[1].complet, r.faits.length], [true, 3]);
  }
  for (const etat of ['Remboursé', 'Partiellement remboursé']) { const [x] = mvts([achat('10/05', -500, { etat }), topup('10/05', 500)]); assert.deepEqual([x.achat.montant, x.raison], [-500, RAISON]); }
});

test('PP2 : virement douteux rangé avec sa raison : état, sens, devise, frais, total, numéro', () => {
  const R = (/** @type {number} */ c, /** @type {any} */ o) => mvts([['06/01', '', RETRAIT, c, o]])[0].raison;
  assert.equal(R(-900, { etat: 'Refusé' }), 'état du virement non reconnu');
  assert.equal(R(-900, { etat: 'En attente' }), 'état du virement non reconnu');
  for (const c of [900, 0]) assert.equal(R(c, {}), 'sens inattendu');
  assert.equal(mvts([achat('10/05', -500), topup('10/05', -500)])[0].raison, 'sens inattendu');
  assert.equal(R(-900, { devise: 'USD' }), 'devise différente de celle de la configuration');
  assert.equal(R(-900, { frais: -9 }), 'frais retenus par PayPal');
  for (const brut of [{ f: '' }, { t: 'x' }]) assert.equal(R(-900, { brut }), 'frais ou total illisible');
  assert.equal(R(-900, { brut: { t: '-8,00' } }), 'montant et frais différents du total');
  assert.equal(R(-900, { id: '' }), 'numéro de transaction absent');
  assert.deepEqual(mvts([['06/01', '', RETRAIT, -900, { id: 'MEME' }], ['07/01', '', RETRAIT, -800, { id: 'MEME' }]]).map((/** @type {any} */ x) => x.raison), ['transaction en double', 'transaction en double']);
});

test('PP2 : virement illisible, relevé partiel, tiré trop tôt, suite rompue, hors période : jamais « complet » ; autre exercice pas rangé', () => {
  const bon = ['06/01', '', RETRAIT, -900, {}], raisons = (/** @type {any[]} */ ls, /** @type {any} */ o) => { const j = calculer(ls, o).jeu[1]; return [j.mouvements.length, j.complet, j.a_prouver.map((/** @type {any} */ x) => x.raison)]; };
  assert.deepEqual(raisons([bon, ['07/01', '', RETRAIT, -800, { brut: { m: 'abc' } }]], {}), [1, false, ['lignes illisibles']]);
  assert.match(raisons([bon], { nom: NOM.replace(`${AN}-01-01`, `${AN}-01-03`) })[2][0], /^relevé partiel/);
  assert.match(raisons([bon], { nom: NOM.replace(`${AN + 1}-01-10`, `${AN}-12-31`) })[2][0], /^relevé tiré avant la fin/);
  const t = csv([bon, achat('08/01', -100), achat('09/01', -100)]).toString('utf8').split('\r\n');
  assert.deepEqual(raisons([], { octets: Buffer.from([t[0], t[1], t[3], ''].join('\r\n')) }), [1, false, ['la suite des soldes ne tient pas : ligne manquante ou illisible']]);
  assert.deepEqual(raisons([bon, ['06/01', '', RETRAIT, -900, { an: AN + 1 }]], {}), [1, false, ['période du nom contredite par le contenu']]);
  assert.deepEqual(raisons([achat('08/01', -100)], {}), [0, true, []]);
});

test('PP2 : vie privée : don sans nom, aucune autre ligne gardée ni nommée ; aucun nom de marchand dans le code', () => {
  const DON = { nom: 'Association Secrete', type: 'Paiement de don' };
  const r = calculer([achat('10/02', -500, DON), topup('10/02', 500), achat('11/02', 500, { ...DON, type: REMB }), achat('12/02', -7777, { nom: 'Marchand Secret', id: 'PRIVE1' }), achat('13/02', 7778, { nom: 'Marchand Secret', type: REMB, id: 'PRIVE2' }),
    achat('14/02', -7779, { ...DON, id: 'PRIVE3' }), achat('15/02', -7781, { nom: 'Marchand Secret', type: 'Suspension de compte pour autorisation en cours', id: 'PRIVE4', ...ATT }), ['16/02', 'Airbnb Fictif', 'Paiements groupés', 7782, { id: 'PRIVE5' }]]);
  const [x] = r.jeu[1].mouvements; assert.deepEqual([x.achat.marchand, x.achat.type, x.achat.montant, x.achat.remboursements.length, r.faits.length], [null, DON.type, -500, 1, 3]);
  // don puis achat chez le même organisme, remboursés : le remboursement n'a jamais de nom, quel que soit l'ordre
  const deux = calculer([achat('10/02', -500, DON), topup('10/02', 500), achat('11/02', -500, { nom: DON.nom }), topup('11/02', 500), achat('12/02', 500, { ...DON, type: REMB })]);
  assert.deepEqual(deux.faits.filter(([, v]) => v.tiers_imprime).map(([, v]) => v.date), [`${AN}-02-11`]);
  const ecrit = JSON.stringify([r.doc, r.faits, r.jeu, r.fin]).replace(/[0-9a-f]{64}/g, '');
  for (const n of ['Secret', 'PRIVE', '777', '778', '-02-12', '-02-13', '-02-14', '-02-15', '-02-16', 'Airbnb']) assert.ok(!ecrit.includes(n), n);
});

/** @param {Map<string, any>} m @returns {any} */
const memoire = (m) => ({
  async inserer(/** @type {any[]} */ ps) { const out = new Set(); for (const [k, v] of ps) if (!m.has(k)) { m.set(k, JSON.parse(JSON.stringify(v))); out.add(k); } return out; },
  async lire(/** @type {string[]} */ ks) { return new Map(ks.filter((k) => m.has(k)).map((k) => [k, m.get(k)])); },
  async tranche(/** @type {string} */ p, /** @type {number} */ max) { return [...m].filter(([k]) => k.startsWith(p)).sort(([a], [b]) => (a < b ? -1 : 1)).slice(0, max).map(([cle, valeur]) => ({ cle, valeur })); }
});
const LIGNES = [['01/02', 'Airbnb Fictif', 'Paiements groupés', 4000, {}], achat('27/10', -500), topup('27/10', 500), ['06/11', '', RETRAIT, -900, {}]];
/** jeu « airbnb » actif @param {any} faits @param {any[]} versements @param {string} le */
async function poserAirbnb(faits, versements, le) {
  const v = { version_code: VERSION_AIRBNB, versements, a_prouver: [] }, cle = cleJeu('airbnb', AN, v);
  await faits.ajouter([[cle, v], [cleFin('airbnb', AN, new Date(le)), { jeu: cle, version_code: VERSION_AIRBNB, lignes: versements.length }]]);
}
/** @param {any} [o] */
async function essai(o = {}) {
  const base = o.base || new Map(), faits = creerFaits(memoire(base)); let telecharges = 0;
  if (!o.base) await poserAirbnb(faits, [{ fait: 'v1', date: `${AN}-02-01`, montant: 4000 }], '2026-12-20T00:00:00Z');
  const r = await rangerPaypal('jeton', AN, { faits, dossier: 'D', maintenant: new Date(o.le || '2026-12-23T00:00:00Z'), lister: /** @type {any} */ (async (/** @type {string} */ _a, /** @type {string} */ x) => ({ trouve: true, fichiers: x === 'D' ? [{ id: 'P1', nom: NOM, modifie: 'm1' }] : [] })),
    telecharger: /** @type {any} */ (async () => { telecharges++; if (o.panne) throw new Error('OneDrive 429'); return o.octets || csv(LIGNES); }) });
  return { base, faits, r, telecharges, cles: (/** @type {string} */ p) => [...base.keys()].filter((k) => k.startsWith(p)).sort() };
}

test('PP2 : rangement : une lecture pour les deux jeux, 2e passage sans lecture ; jeu « paypal » déjà là = seul le nouveau jeu est écrit', async () => {
  const m = await essai(); assert.deepEqual([m.r.ok, m.r.deja, m.r.versements, m.r.virementsBanque, m.r.virementsAProuver, m.telecharges], [true, false, 1, 2, 0, 1]);
  const n = await essai({ base: m.base, le: '2026-12-24T00:00:00Z' }); assert.deepEqual([n.r.deja, n.r.ecrites, n.r.virementsBanque, n.telecharges], [true, 0, 2, 0]);
  // base d'avant ce lot : tout sauf le nouveau jeu
  const avant = new Map([...m.base].filter(([k]) => !k.includes('paypal-banque'))), k = await essai({ base: avant, le: '2026-12-24T00:00:00Z' });
  assert.deepEqual([k.r.deja, k.telecharges, k.cles('fin:paypal:').length, k.cles('fin:paypal-banque:').length], [false, 1, 1, 1]);
  assert.deepEqual([...avant].filter(([x]) => !x.includes('paypal-banque')), [...m.base].filter(([x]) => !x.includes('paypal-banque')));
  const actif = await k.faits.jeuActif('paypal', AN); assert.equal(actif && actif.valeur.version_code, VERSION_PAYPAL); assert.equal(VERSION_PAYPAL, 'paypal-v1');
});

test('PP2 : export Airbnb refait : le jeu « paypal-banque » garde sa clé', async () => {
  const m = await essai(), cle = m.cles('jeu:paypal-banque:'); await poserAirbnb(m.faits, [], '2026-12-23T12:00:00Z');
  const n = await essai({ base: m.base, le: '2026-12-24T00:00:00Z' });
  assert.deepEqual([n.r.deja, n.telecharges, n.cles('jeu:paypal-banque:'), n.cles('fin:paypal-banque:').length, n.cles('fin:paypal:').length], [false, 1, cle, 1, 2]);
});

test('PP2 : pannes : OneDrive refusé, fichier d\'un autre format : rien d\'écrit, les anciens jeux restent', async () => {
  const m = await essai(), taille = m.base.size; await poserAirbnb(m.faits, [], '2026-12-23T12:00:00Z');
  await assert.rejects(essai({ base: m.base, panne: true }), /429/); await assert.rejects(essai({ base: m.base, octets: Buffer.from('a,b\n1,2') }), /pas un export/);
  assert.equal(m.base.size, taille + 2);
});

test('PP2 : réponse et journal du robot en nombres ; réglages cohérents entre les deux jeux', () => {
  const robot = fs.readFileSync(new URL('../compta/preuves/intermediaires.mjs', import.meta.url), 'utf8');
  assert.match(robot, /\$\{pp\.virementsBanque\} virement\(s\) avec la banque dont \$\{pp\.virementsAProuver\} raison/); assert.ok(!/marchand/.test(robot));
  const b = REGLES_PAYPAL_BANQUE, hors = REGLES_PAYPAL.types_hors_loyer;
  for (const t of [b.depuis_banque.type, b.vers_banque.type, b.type_conversion, ...b.types_blocage]) assert.ok(hors.includes(t), t);
  assert.equal(b.devise, REGLES_PAYPAL.devise); assert.match(VERSION_PAYPAL_BANQUE, /^paypal-banque-v\d+$/);
});
