// Lot PP1 (23/12/2026) : versements Airbnb reçus sur PayPal (compta/faits/paypal.js, api/_compta_faits_paypal.js, op paypalfaits).
// Cas : docs/lancements/LOT-PP1.json. Noms, montants et numéros inventés (dépôt public), à la mise en page de l'export réel.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { REGLES_PAYPAL, choisirReleve, jeuPaypal, lirePaypal } from '../compta/faits/paypal.js';
import { VERSION_AIRBNB } from '../compta/faits/airbnb.js';
import { opAutorisee } from '../api/_compta_acces.js';
import { rangerPaypal } from '../api/_compta_faits_paypal.js';
import { creerFaits, cleJeu, cleFin } from '../api/_faits.js';

const AN = 2031, PAYEUR = 'Airbnb Payments Fictif S.A.', GROUPE = 'Paiements groupés';
const TETE = '"Date","Heure","Fuseau horaire","Nom","Type","État","Devise","Montant","Frais","Total","Taux de change","Numéro de reçu","Solde","Numéro de transaction","Description"';
const eur = (/** @type {number} */ c) => { const a = Math.abs(c), e = String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+$)/g, '\u202f'); return `${c < 0 ? '-' : ''}${e},${String(a % 100).padStart(2, '0')}`; };
/** export : lignes [date JJ/MM, nom, type, centimes, options] ; soldes calculés sur les lignes en euros
 * @param {any[]} ls @param {number} [solde] */
function csv(ls, solde = 1000) {
  let s = solde;
  return Buffer.from('\uFEFF' + [TETE, ...ls.map(([jm, nom, type, c, o = {}], i) => {
    const devise = o.devise || 'EUR', frais = o.frais ?? 0;
    if (devise === 'EUR' && !o.muet) s += c + frais;
    const x = { m: eur(c), f: eur(frais), t: eur(c + frais), ...o.brut };
    return [`${jm}/${o.an || AN}`, o.heure || '13:00:00', o.fuseau || 'CET', nom, type, o.etat || 'Terminé', devise, x.m, x.f, x.t, '', '', eur(s), o.id || `TX${String(i).padStart(4, '0')}`, o.desc || ''].map((v) => `"${v}"`).join(',');
  })].join('\r\n') + '\r\n');
}
const recu = (/** @type {string} */ jm, /** @type {number} */ c, /** @type {any} */ o) => [jm, PAYEUR, GROUPE, c, o];
const NOM = `${AN + 1}-01-10 - Releve PayPal activite (${AN}-01-01 au ${AN}-12-31).csv`;
const versement = (/** @type {string} */ md, /** @type {number} */ montant, i = 0) => ({ fait: `v|${md}|${i}`, date: `${AN}-${md}`, montant });
const airbnb = (/** @type {any[]} */ versements, /** @type {any[]} */ a_prouver = []) => ({ cle: 'jeu-airbnb', valeur: { version_code: VERSION_AIRBNB, versements, a_prouver } });
/** @param {any[]} ls @param {any} jeu @param {any} [o] */
function calculer(ls, jeu, o = {}) {
  const { releve } = choisirReleve([{ id: 'P1', nom: o.nom || NOM, modifie: 'm1' }], AN);
  assert.ok(releve);
  return jeuPaypal(AN, lirePaypal({ octets: o.octets || csv(ls), nom: releve.nom, id: 'P1', modifie: 'm1' }, AN, releve), releve, jeu, new Date('2026-12-23T00:00:00Z')).jeu[1];
}
const paires = (/** @type {any} */ j) => j.versements.map((/** @type {any} */ x) => [x.fait, x.date.slice(5), x.montant]);
const raisons = (/** @type {any} */ j) => j.a_prouver.map((/** @type {any} */ x) => x.raison);

test('PP1 : reçus à date et montant égaux reliés un pour un ; versements absents de PayPal seulement comptés ; relevé complet', () => {
  const j = calculer([recu('19/01', 12345), recu('10/03', 3311, { fuseau: 'CEST' }), recu('20/03', 3311, { fuseau: 'GMT+02:00' })],
    airbnb([versement('01-19', 12345), versement('03-10', 3311), versement('03-20', 3311), versement('07-01', 5000), versement('12-26', 7000)]));
  assert.deepEqual(paires(j), [['v|01-19|0', '01-19', 12345], ['v|03-10|0', '03-10', 3311], ['v|03-20|0', '03-20', 3311]]);
  assert.deepEqual([j.non_retrouves_paypal, j.a_prouver, j.complet], [2, [], true]);
  assert.ok(!/banque(?!r)/.test(JSON.stringify({ ...j, config: null })), 'ce jeu ne dit rien de la banque');
});

test('PP1 : même jour et même montant : nombres égaux reliés dans l\'ordre, nombres différents aucun choix', () => {
  const deux = [versement('05-02', 4000, 1), versement('05-02', 4000, 2)];
  assert.equal(calculer([recu('02/05', 4000), recu('02/05', 4000)], airbnb(deux)).versements.length, 2);
  const j = calculer([recu('02/05', 4000)], airbnb(deux));
  assert.deepEqual([j.versements.length, raisons(j), j.non_retrouves_paypal, j.complet], [0, ['plusieurs versements possibles'], 2, false]);
  // les versements non départagés ne disparaissent pas : fin décembre, ils sont dits
  const f = calculer([recu('29/12', 4000)], airbnb([versement('12-29', 4000, 1), versement('12-29', 4000, 2)]));
  assert.deepEqual([f.non_retrouves_paypal, f.a_prouver.filter((/** @type {any} */ x) => /après la clôture/.test(x.raison)).length], [2, 2]);
});

test('PP1 : fenêtre de 1 à 5 jours, un seul candidat de chaque côté, après toutes les dates égales', () => {
  assert.deepEqual(paires(calculer([recu('07/05', 4000)], airbnb([versement('05-02', 4000)]))), [['v|05-02|0', '05-07', 4000]]);
  for (const [jm, md] of [['08/05', '05-02'], ['01/05', '05-02']]) assert.deepEqual(raisons(calculer([recu(jm, 4000)], airbnb([versement(md, 4000)]))), ['aucun versement Airbnb du même montant à cette date']);
  // deux versements possibles, puis deux reçus possibles
  assert.deepEqual(raisons(calculer([recu('05/05', 4000)], airbnb([versement('05-02', 4000), versement('05-03', 4000)]))), ['plusieurs versements possibles']);
  assert.equal(calculer([recu('04/05', 4000), recu('05/05', 4000)], airbnb([versement('05-02', 4000)])).versements.length, 0);
  // la date égale passe d'abord : le reçu du 5 n'est pas pris par le versement du 2
  const j = calculer([recu('04/05', 4000), recu('05/05', 4000)], airbnb([versement('05-02', 4000), versement('05-05', 4000)]));
  assert.deepEqual(paires(j), [['v|05-02|0', '05-04', 4000], ['v|05-05|0', '05-05', 4000]]);
});

test('PP1 : bords de l\'exercice : 27 au 31 décembre, 1er au 5 janvier, autre année', () => {
  assert.equal(calculer([recu('19/01', 100)], airbnb([versement('01-19', 100), versement('12-26', 7000)])).complet, true);
  assert.match(raisons(calculer([recu('19/01', 100)], airbnb([versement('01-19', 100), versement('12-27', 7000)])))[0], /après la clôture, ou sur un autre compte/);
  assert.match(raisons(calculer([recu('05/01', 7000)], airbnb([])))[0], /exercice précédent/);
  // reçu du début janvier : jamais relié dans la fenêtre, un versement de l'exercice précédent est possible ; à date égale, relié
  assert.match(raisons(calculer([recu('04/01', 7000)], airbnb([versement('01-02', 7000)])))[0], /exercice précédent/);
  assert.equal(calculer([recu('04/01', 7000)], airbnb([versement('01-04', 7000)])).complet, true);
  assert.match(raisons(calculer([recu('06/01', 7000)], airbnb([])))[0], /à cette date/);
  const nom = `${AN + 1}-06-10 - Releve PayPal activite (${AN - 1}-01-01 au ${AN + 1}-05-31).csv`;
  const j = calculer([recu('19/01', 100, { an: AN - 1 }), recu('19/01', 100), recu('19/01', 100, { an: AN + 1 })], airbnb([versement('01-19', 100)]), { nom });
  assert.deepEqual([paires(j).length, j.complet, j.operations], [1, true, 1]);
});

test('PP1 : reçu avec frais, illisible, pas terminé, en devise, en double, repris : jamais relié', () => {
  const v = airbnb([versement('05-02', 4000)]);
  for (const [o, re] of /** @type {[any, RegExp][]} */ ([[{ frais: -50 }, /^frais retenus par PayPal$/], [{ brut: { f: '' } }, /^frais ou total illisible$/], [{ brut: { t: 'x' } }, /^frais ou total illisible$/], [{ brut: { t: '39,00' } }, /^montant et frais différents du total$/],
    [{ etat: 'En attente' }, /^versement pas terminé$/], [{ devise: 'USD' }, /^devise différente/]])) {
    const j = calculer([recu('02/05', 4000, o)], v);
    assert.equal(j.versements.length, 0); assert.ok(raisons(j).some((/** @type {string} */ x) => re.test(x)), String(re)); assert.equal(j.complet, false);
  }
  const d = calculer([recu('02/05', 4000, { id: 'MEME' }), recu('03/05', 4100, { id: 'MEME' })], airbnb([versement('05-02', 4000), versement('05-03', 4100)]));
  assert.deepEqual([d.versements.length, raisons(d)], [0, ['transaction en double', 'transaction en double']]);
  assert.deepEqual(raisons(calculer([recu('02/05', -4000)], airbnb([]))), ['sortie Airbnb d\'un type inconnu']);
  assert.equal(calculer([recu('02/05', 0)], airbnb([versement('05-02', 0)])).versements.length, 0);
});

const PRIVE = [['03/02', 'Marchand Secret', 'Paiement Express Checkout', -7777], ['03/02', '', 'Virement bancaire sur le compte PayPal ', 7777, { etat: 'En attente' }], ['04/02', 'Marchand Secret', 'Remboursement de paiement', 7778],
  ['05/02', '', 'Retrait initié par l\'utilisateur', -7779, { etat: 'En cours de traitement' }], ['06/02', 'Airbnb', 'Paiement préapprouvé d\'un utilisateur de facture de paiement', -7780], ['06/02', 'Airbnb', 'Suspension de compte pour autorisation en cours', -7781, { etat: 'En attente' }],
  ['07/02', 'Airbnb', 'Annulation de suspension de compte standard', 7781], ['08/02', 'Boutique Airbnb Deco', GROUPE, 7782], ['09/02', 'Marchand Secret', 'Paiement Express Checkout', -7783, { devise: 'SGD' }], ['09/02', '', 'Conversion de devise standard', -7784], ['10/02', 'Association Secrete', 'Paiement de don', -7785]];

test('PP1 : dépense, blocage, virement, remboursement, voyage personnel : un nombre, jamais un loyer, rien d\'écrit', async () => {
  const lignes = [recu('01/02', 4000), ...PRIVE.map(([a, b, c, d, o], i) => [a, b, c, d, { ...(/** @type {any} */ (o)), id: `PRIVE${i}` }])];
  // un versement du montant exact de chaque entrée personnelle : le piège ne prend pas
  const j = calculer(lignes, airbnb([versement('02-01', 4000), versement('02-04', 7778), versement('02-07', 7781), versement('02-08', 7782)]));
  assert.deepEqual([j.versements.length, j.hors_loyer, j.a_prouver, j.complet], [1, PRIVE.length, [], true]);
  const m = await essai({ octets: csv(lignes, 123456) });
  assert.equal(m.r.ok, true);
  assert.ok([...m.base.keys()].some((k) => k.startsWith('fait:paypal:')), 'la base du test porte bien ce qui est écrit');
  // lot PP2 : le virement venu de la banque, son achat et le retrait sont dans un jeu à part (tests/compta-faits-paypal-banque.test.js)
  const ecrit = JSON.stringify([...m.base].filter(([k]) => !k.includes('paypal-banque'))) + JSON.stringify(m.r);
  for (const x of ['Secret', 'Boutique', 'PRIVE', '777', '778', '77,', '-02-03', '-02-09', '-02-10', '123456', '127456']) assert.ok(!ecrit.replace(/[0-9a-f]{64}/g, '').includes(x), x);
});

test('PP1 : remboursement d\'un voyage par Airbnb et sortie d\'un type inconnu : comptés, sans la ligne', () => {
  const j = calculer([['02/05', 'Airbnb', 'Remboursement de paiement', 4000], ['03/05', PAYEUR, 'Annulation de versement', -4000]], airbnb([versement('05-02', 4000)]));
  assert.deepEqual([j.versements.length, j.a_prouver], [0, [{ fait: null, raison: 'entrée Airbnb d\'un autre type que les versements groupés', nombre: 1 }, { fait: null, raison: 'sortie Airbnb d\'un type inconnu', nombre: 1 }]]);
});

test('PP1 : ligne illisible, ligne manquante, relevé partiel, tiré trop tôt, période contredite : jamais « complet », sans recopier la ligne', () => {
  const v = airbnb([versement('01-19', 100)]);
  const ill = calculer([recu('19/01', 100), ['21/01', 'Marchand Secret', 'Paiement mobile', -200, { brut: { m: 'abc' } }]], v);
  assert.deepEqual([ill.versements.length, raisons(ill)], [1, ['lignes illisibles']]); assert.ok(!JSON.stringify(ill).includes('Secret'));
  const t = csv([recu('19/01', 100), ['21/01', 'X', 'Paiement mobile', -200], ['22/01', 'Y', 'Paiement mobile', -300]]).toString('utf8').split('\r\n');
  assert.deepEqual(raisons(calculer([], v, { octets: Buffer.from([t[0], t[1], t[3], ''].join('\r\n')) })), ['la suite des soldes ne tient pas : ligne manquante ou illisible']);
  assert.match(raisons(calculer([recu('19/01', 100)], v, { nom: NOM.replace(`${AN}-01-01`, `${AN}-01-03`) }))[0], /^relevé partiel/);
  for (const nom of [NOM.replace(`${AN + 1}-01-10 - `, ''), NOM.replace(`${AN + 1}-01-10`, `${AN}-12-31`)]) assert.match(raisons(calculer([recu('19/01', 100)], v, { nom }))[0], /tiré avant la fin/);
  const h = calculer([recu('19/01', 100), ['21/01', 'X', 'Paiement mobile', -200, { an: AN + 1 }]], v);
  assert.deepEqual(h.a_prouver, [{ fait: null, raison: 'période du nom contredite par le contenu', nombre: 1 }]);
});

test('PP1 : « à prouver » de l\'export Airbnb : la liste des versements douteuse coupe la fenêtre, une simple réservation non', () => {
  const ls = [recu('19/01', 100), recu('05/05', 4000)], vs = [versement('01-19', 100), versement('05-02', 4000)];
  for (const x of [{ fait: null, raison: 'export antérieur à la fin de l\'exercice' }, { fait: 'f', raison: 'versement illisible' }]) {
    const j = calculer(ls, airbnb(vs, [x])); assert.equal(j.versements.length, 1); assert.equal(j.complet, false);
  }
  const j = calculer(ls, airbnb(vs, [{ fait: 'f', raison: 'annonce inconnue de la configuration' }]));
  assert.deepEqual([j.versements.length, j.complet], [2, true]);
  assert.throws(() => calculer(ls, { cle: 'x', valeur: { version_code: 'airbnb-v0', versements: [], a_prouver: [] } }), /autre version/);
});

test('PP1 : choix du relevé : CSV seul, le plus couvrant puis le plus récent, autre exercice ignoré, nom sans période compté', () => {
  const f = (/** @type {string} */ id, /** @type {string} */ nom, modifie = 'a') => ({ id, nom, modifie });
  const partiel = `Releve PayPal (${AN}-01-03 au ${AN}-12-01).csv`;
  const r = choisirReleve([f('pdf', NOM.replace('.csv', '.pdf')), f('part', partiel, 'z'), f('vieux', NOM, 'b'), f('neuf', NOM, 'c'), f('autre', NOM.replaceAll(String(AN), String(AN + 3))), f('sans', 'paypal.csv')], AN);
  assert.deepEqual([r.releve && r.releve.id, r.nonReconnus], ['neuf', 1]);
  assert.equal(choisirReleve([f('pdf', NOM.replace('.csv', '.pdf'))], AN).releve, null);
});

/** base en mémoire dont le test lit le contenu @param {Map<string, any>} m @returns {any} */
const memoire = (m) => ({
  async inserer(/** @type {any[]} */ ps) { const out = new Set(); for (const [k, v] of ps) if (!m.has(k)) { m.set(k, JSON.parse(JSON.stringify(v))); out.add(k); } return out; },
  async lire(/** @type {string[]} */ ks) { return new Map(ks.filter((k) => m.has(k)).map((k) => [k, m.get(k)])); },
  async tranche(/** @type {string} */ p, /** @type {number} */ max) { return [...m].filter(([k]) => k.startsWith(p)).sort(([a], [b]) => (a < b ? -1 : 1)).slice(0, max).map(([cle, valeur]) => ({ cle, valeur })); }
});
/** passage complet en mémoire @param {any} [o] */
async function essai(o = {}) {
  const base = o.base || new Map(), faits = creerFaits(memoire(base));
  if (!o.base && !o.sansAirbnb) {
    const v = { version_code: VERSION_AIRBNB, versements: [versement('02-01', 4000)], a_prouver: [] }, cle = cleJeu('airbnb', AN, v);
    await faits.ajouter([[cle, v], [cleFin('airbnb', AN, new Date('2026-12-20T00:00:00Z')), { jeu: cle, version_code: VERSION_AIRBNB, lignes: 1 }]]);
  }
  const vus = { telecharges: 0, dossiers: /** @type {string[]} */ ([]) };
  const p = rangerPaypal('jeton', AN, { faits, dossier: 'D/PayPal', maintenant: o.maintenant || new Date('2026-12-23T00:00:00Z'),
    lister: o.lister || (async (/** @type {string} */ _a, /** @type {string} */ x) => { vus.dossiers.push(x); return { trouve: true, fichiers: x.endsWith(`/${AN}`) ? o.fichiers || [{ id: 'P1', nom: NOM, modifie: 'm1' }] : [] }; }),
    telecharger: async () => { vus.telecharges++; return o.octets || csv([recu('01/02', 4000)]); } });
  return { base, vus, faits, r: await p };
}

test('PP1 : rangement : faits et jeu écrits, 2e passage sans lecture ni écriture, nouveau jeu « airbnb » = recalculé', async () => {
  const m = await essai();
  assert.deepEqual([m.r.ok, m.r.deja, m.r.versements, m.r.complet, m.vus.telecharges], [true, false, 1, true, 1]);
  assert.deepEqual(m.vus.dossiers, ['D/PayPal', `D/PayPal/${AN}`, `D/PayPal/${AN + 1}`]);
  const taille = m.base.size, n = await essai({ base: m.base });
  assert.deepEqual([n.r.deja, n.r.versements, n.r.ecrites, n.vus.telecharges, m.base.size], [true, 1, 0, 0, taille]);
  const v = { version_code: VERSION_AIRBNB, versements: [], a_prouver: [] }, cle = cleJeu('airbnb', AN, v);
  await m.faits.ajouter([[cle, v], [cleFin('airbnb', AN, new Date('2026-12-21T00:00:00Z')), { jeu: cle, version_code: VERSION_AIRBNB, lignes: 0 }]]);
  const k = await essai({ base: m.base, maintenant: new Date('2026-12-23T01:00:00Z') });
  assert.deepEqual([k.r.deja, k.r.versements, k.r.aProuver, k.vus.telecharges], [false, 0, 1, 1]);
  const actif = await m.faits.jeuActif('paypal', AN); assert.equal(actif && actif.valeur.jeu_versements, cle);
});

test('PP1 : pannes : relevé absent, jeu « airbnb » absent, fichier vide ou autre, OneDrive en erreur : rien d\'écrit', async () => {
  const a = await essai({ fichiers: [] }); assert.deepEqual([a.r.ok, a.r.absent, a.r.nomsNonReconnus, a.base.size], [false, true, 0, 2]);
  const s = await essai({ fichiers: [{ id: 'S', nom: 'Download.csv', modifie: 'm' }] }); assert.deepEqual([s.r.absent, s.r.nomsNonReconnus, s.base.size], [true, 1, 2]);
  const b = await essai({ sansAirbnb: true }); assert.deepEqual([b.r.ok, b.r.absent, b.base.size], [false, undefined, 0]);
  for (const octets of [Buffer.from(''), Buffer.from('a,b\n1,2'), Buffer.from(TETE), Buffer.from(csv([recu('01/02', 1)]).toString('utf8').replace('"Solde"', '"Autre"'))]) {
    const base = new Map(); await assert.rejects(async () => { const m = await essai(); base.clear(); for (const [k, v] of m.base) if (/^(jeu|fin):airbnb/.test(k)) base.set(k, v); await essai({ base, octets }); }, /pas un export/);
    assert.equal(base.size, 2);
  }
  await assert.rejects(essai({ lister: async () => { throw new Error('OneDrive 429'); } }), /429/);
});

test('PP1 : opération réservée au robot, relançable, appelée après le jeu « airbnb » ; réponse sans montant ; libellés de config', () => {
  const lire = (/** @type {string} */ p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
  const ref = (/** @type {string} */ w) => `x/y/.github/workflows/${w}.yml@refs/heads/main`;
  assert.deepEqual(['compta-intermediaires', 'compta-journal', 'compta-classement'].map((w) => opAutorisee('paypalfaits', ref(w))), [true, false, false]);
  assert.match(lire('compta/preuves/charger.mjs'), /\|paypalfaits\|/);
  const robot = lire('compta/preuves/intermediaires.mjs');
  assert.ok(robot.indexOf('op=paypalfaits') > robot.indexOf('op=plateformefaits'));
  assert.equal(new Set(REGLES_PAYPAL.types_hors_loyer).size, REGLES_PAYPAL.types_hors_loyer.length);
  assert.ok(!REGLES_PAYPAL.types_hors_loyer.includes(REGLES_PAYPAL.type_versement));
});
