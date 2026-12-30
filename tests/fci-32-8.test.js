// Lot FCI-32-8 (fiche docs/lancements/LOT-FCI-32-8.json, avis « pro » avant le code) : raisons fausses du jeu TVA.
//   - compta/faits/achats-entite.js : débit dont la facture du montant est ôtée du pool parce que son n° est cité par un autre débit
//     = « facture <n° lu> vue en base, lien à confirmer : numéro cité par un autre virement » (jamais « aucune facture candidate ») ;
//   - compta/faits/ca3-entite.js : la raison du classement est reprise (encaissement non relié, débit d'achat non relié), sauf
//     raison illisible ou « aucune facture candidate » (vraie) ; aucun lien, aucun statut, aucun montant ne change.
// Données inventées : fournisseurs, n° de TVA, n° de facture et montants n'existent pas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jugerAchats, empreinteTva, RAISONS_ACHATS } from '../compta/faits/achats-entite.js';
import { jugerBanqueEntite, reglesDe, entreeAchats, VERSION_BANQUE_ENTITE } from '../compta/faits/banque-entite.js';
import { calculerCa3, RAISONS_CA3, VERSION_CA3, TEXTES_HC } from '../compta/faits/ca3-entite.js';

const AN = 2031;
const TVA_A = 'FR00000000044'; // inventé
const FA = { id: 'fa', motif: '\\bfournia\\b', tva_sha256: /** @type {string} */ (empreinteTva(TVA_A)), nature: 'services', nature_source: `doc:${'a'.repeat(64)}:facture-recue-v1 page 1` };
const CFG = { fournisseurs: [FA], max_factures_combinaisons: 20, max_noeuds_combinaisons: 9000 };
const fac = (/** @type {string} */ cle, /** @type {string} */ numero, /** @type {string} */ date, /** @type {number} */ ttc, /** @type {any} */ x = {}) =>
  ({ cle, numero, date, fournisseurTva: TVA_A, clientTva: 'FR00000000099', ttc, tva: Math.round(ttc / 6), etiquette: 'facture', mention: 'encaissements', raisons: [], copie: false, autreExercice: false, ...x });
const deb = (/** @type {string} */ id, /** @type {string} */ date, /** @type {number} */ montant, /** @type {string} */ libelle) => ({ id, compte: 'c', date, montant, libelle, famille: 15, annee: true });
const net = (/** @type {string} */ l) => String(l).toLowerCase();
const juger = (/** @type {any[]} */ it, /** @type {any[]} */ factures, cfg = CFG) =>
  jugerAchats({ an: AN, it, pris: new Set(), net, achats: { familles: [15], lu: true, complet: true, raison: null, factures }, cfg });
const etat = (/** @type {any} */ r, /** @type {number} */ i) => (r.reliees.has(i) ? r.preuves.get(i) : r.raisons.get(i));
const vue = (/** @type {string} */ n) => `achat : facture ${n} vue en base, lien à confirmer : numéro cité par un autre virement`;
const vues = (/** @type {string} */ ns) => `achat : plusieurs factures ou sommes de factures au montant : ${ns} vues en base, lien à confirmer : numéro cité par un autre virement`;
/** par id de débit : état (preuve ou raison), quel que soit l'ordre des lignes */
const parId = (/** @type {any[]} */ it, /** @type {any} */ r) => Object.fromEntries(it.map((x, i) => [x.id, etat(r, i)]));

test('32-8 point 1 : facture du montant ôtée du pool (n° cité par un autre débit) = « vue en base », plus jamais « aucune »', () => {
  const F = [fac('fx', 'FC000301', `${AN}-06-10`, 120000), fac('fy', 'FC000302', `${AN}-06-24`, 270000)]; // inventé
  const it = [deb('d1', `${AN}-06-24`, -270000, 'virement fournia fc000301'), deb('d2', `${AN}-07-18`, -120000, 'vir inst vers fournia')]; // inventé
  const r = juger(it, F);
  assert.equal(etat(r, 1), vue('FC000301')); // n° lu de la facture, jamais écrit en dur dans le code
  assert.equal(etat(r, 0), RAISONS_ACHATS.cite); // point 2 : classement inchangé
  assert.equal(r.reliees.size, 0); // aucun lien forcé
  assert.ok(![...r.raisons.values()].includes(RAISONS_ACHATS.aucune));
});

test('32-8 deux autres débits citent X ; le troisième, au montant de X, ne cite rien (base, variante 1, variante 2)', () => {
  const X = fac('fx', 'FC000401', `${AN}-03-01`, 50000); // inventé
  // base : les deux débits qui citent X n'ont pas son montant
  const it0 = [deb('c1', `${AN}-03-05`, -70000, 'fournia fc000401'), deb('c2', `${AN}-03-06`, -80000, 'fournia fc000401'), deb('t', `${AN}-04-01`, -50000, 'fournia')]; // inventé
  const r0 = juger(it0, [X]);
  assert.equal(etat(r0, 2), vue('FC000401'));
  assert.equal(etat(r0, 2).split('FC000401').length, 2); // n° écrit une seule fois
  assert.equal(r0.reliees.size, 0);
  // variante 1 : un débit qui cite X a son montant ; X datée au plus tard du troisième : le troisième = nouvelle raison, le citant « aurait pu payer »
  const it1 = [deb('c1', `${AN}-03-05`, -50000, 'fournia fc000401'), deb('c2', `${AN}-03-06`, -80000, 'fournia fc000401'), deb('t', `${AN}-04-01`, -50000, 'fournia')]; // inventé
  const r1 = parId(it1, juger(it1, [X]));
  assert.equal(r1.t, vue('FC000401'));
  assert.equal(r1.c1, RAISONS_ACHATS.auraitPu);
  // variante 2 : X datée après le troisième : X reliée au débit qui la cite, le troisième garde « aucune facture candidate » (filtre de date)
  const X2 = fac('fx', 'FC000401', `${AN}-05-01`, 50000); // inventé
  const it2 = [deb('c1', `${AN}-05-05`, -50000, 'fournia fc000401'), deb('c2', `${AN}-05-06`, -80000, 'fournia fc000401'), deb('t', `${AN}-04-01`, -50000, 'fournia')]; // inventé
  const r2 = parId(it2, juger(it2, [X2]));
  assert.equal(r2.t, RAISONS_ACHATS.aucune);
  assert.equal(r2.c1, 'fx');
});

test('32-8 « déjà reliée » : aucune raison « lien à confirmer » ne cite une facture restée reliée en fin de jugement', () => {
  const F = [fac('fx', 'FC000501', `${AN}-02-01`, 40000), fac('fy', 'FC000502', `${AN}-02-02`, 60000), fac('fz', 'FC000503', `${AN}-02-03`, 100000)]; // inventé
  const jeux = [
    [deb('a', `${AN}-02-10`, -40000, 'fournia fc000501'), deb('b', `${AN}-02-11`, -40000, 'fournia'), deb('c', `${AN}-02-12`, -100000, 'fournia fc000503')], // inventé
    [deb('a', `${AN}-02-10`, -100000, 'fournia fc000501 fc000502'), deb('b', `${AN}-02-11`, -100000, 'fournia'), deb('c', `${AN}-02-12`, -60000, 'fournia')], // inventé
    [deb('a', `${AN}-02-10`, -40000, 'fournia fc000501'), deb('b', `${AN}-02-11`, -100000, 'fournia'), deb('c', `${AN}-02-12`, -60000, 'fournia fc000502')] // inventé
  ];
  let vus = 0;
  for (const it of jeux) {
    const r = juger(it, F);
    const reliees = new Set([...r.reliees].flatMap((i) => String(r.preuves.get(i)).split(' ')));
    for (const x of r.raisons.values()) {
      if (!x.includes('lien à confirmer')) continue;
      vus++;
      for (const f of F) if (x.includes(f.numero)) assert.ok(!reliees.has(f.cle), `${x} cite ${f.cle} restée reliée`);
    }
    assert.ok(![...r.raisons.values()].some((x) => /déjà reliée/.test(x)));
  }
  assert.ok(vus >= 2); // la nouvelle raison est bien écrite dans ces jeux
});

test('32-8 plusieurs factures ou sommes au montant : forme plurielle, n° triés comme on les lit, ordre des lignes sans effet', () => {
  const F = [fac('k10', 'FC10', `${AN}-02-01`, 30000), fac('k9', 'FC9', `${AN}-02-01`, 30000), fac('k2', 'FC2', `${AN}-02-01`, 10000), fac('k3', 'FC3', `${AN}-02-01`, 20000), // inventé
    fac('kap', 'FC1', `${AN}-09-01`, 30000), fac('kav', 'FC0', `${AN - 1}-12-30`, 30000)]; // inventé (datée après le débit ; autre exercice)
  const it = [deb('a', `${AN}-03-01`, -99000, 'fournia fc10 fc9 fc2 fc3 fc1 fc0'), deb('t', `${AN}-03-02`, -30000, 'fournia')]; // inventé
  const attendu = vues('FC2, FC3, FC9, FC10');
  const r = parId(it, juger(it, F));
  assert.equal(r.t, attendu);
  const itR = [...it].reverse(), r2 = parId(itR, juger(itR, [...F].reverse()));
  assert.equal(r2.t, attendu);
  assert.ok(!/FC1\b|FC0\b/.test(r.t)); // ni la facture datée après le débit, ni celle d'un autre exercice
  // une seule facture en tout : singulier ; une somme de deux factures : pluriel, jamais « facture <n> »
  const s = juger([deb('a', `${AN}-03-01`, -99000, 'fournia fc2 fc3'), deb('t', `${AN}-03-02`, -30000, 'fournia')], [F[2], F[3]]); // inventé
  assert.equal(etat(s, 1), vues('FC2, FC3'));
});

test('32-8 débit qui cite lui-même un n°, pool vide : nouvelle raison si une facture du montant existe hors du pool, sinon raison actuelle', () => {
  const F = [fac('fx', 'FC000601', `${AN}-02-01`, 45000), fac('fz', 'FC000609', `${AN}-02-01`, 99000)]; // inventé
  const it = [deb('a', `${AN}-02-05`, -12000, 'fournia fc000601'), deb('t', `${AN}-02-06`, -45000, 'fournia fc000609')]; // inventé
  const r = juger(it, F);
  assert.equal(etat(r, 1), vue('FC000601'));
  const sans = juger([deb('t', `${AN}-02-06`, -45000, 'fournia fc000609')], [F[1]]); // inventé
  assert.equal(etat(sans, 0), RAISONS_ACHATS.aucune);
});

test('32-8 borne de nœuds : recherche sans exclusion lancée seulement si citeesAilleurs a ôté une facture ; dépassement = recherche trop longue pour tout le fournisseur', () => {
  const petites = [...Array(11)].map((_, i) => fac(`f${i}`, `AB${String(200000 + i)}`, `${AN}-01-01`, 2)); // inventé
  // aucune facture ôtée : même nombre de nœuds qu'avant le lot, « aucune »
  const it = [deb('d', `${AN}-02-01`, -13, 'fournia')]; // inventé
  const a = juger(it, petites);
  assert.equal(etat(a, 0), RAISONS_ACHATS.aucune);
  const n0 = a.noeuds.get('fa');
  // une facture ôtée (citée par un autre débit) : recherche lancée, comptée dans la même borne
  const cite = [...petites.slice(0, 10), fac('fc', 'AB209999', `${AN}-01-01`, 3)]; // inventé
  const it2 = [deb('x', `${AN}-02-01`, -1, 'fournia ab209999'), deb('d', `${AN}-02-01`, -23, 'fournia')]; // inventé
  const b = juger(it2, cite), bAvant = juger(it2, cite, { ...CFG, max_noeuds_combinaisons: 0 });
  assert.equal(etat(b, 1), vues(`${[...Array(10)].map((_, i) => `AB${200000 + i}`).join(', ')}, AB209999`));
  assert.ok(b.noeuds.get('fa') > 0 && n0 > 0);
  // borne juste en dessous des nœuds nécessaires : tout le fournisseur « recherche trop longue », jamais une raison « vue en base » partielle
  const long = juger(it2, cite, { ...CFG, max_noeuds_combinaisons: /** @type {number} */ (bAvant.noeuds.get('fa')) - 1 });
  assert.deepEqual([etat(long, 0), etat(long, 1)], [RAISONS_ACHATS.long, RAISONS_ACHATS.long]);
});

test('32-8 limite de 300 caractères : la liste des n° est coupée (« et <k> autres »), la raison reste lisible', () => {
  const F = [...Array(30)].map((_, i) => fac(`g${i}`, `NUMLONG${String(1000 + i)}`, `${AN}-01-01`, 1000)); // inventé
  const it = [deb('a', `${AN}-02-01`, -1, `fournia ${F.map((f) => f.numero.toLowerCase()).join(' ')}`), deb('t', `${AN}-02-02`, -1000, 'fournia')]; // inventé
  const x = String(etat(juger(it, F, { ...CFG, max_factures_combinaisons: 40 }), 1));
  assert.ok(x.length <= 300, String(x.length));
  assert.match(x, /^achat : plusieurs factures ou sommes de factures au montant : NUMLONG1000, .* et \d+ autres vues en base, lien à confirmer : numéro cité par un autre virement$/);
});

// ---------- TVA (compta/faits/ca3-entite.js) ----------
const SOC = { fec: { premierExercice: AN + 1 }, ventes: { exigibilite: 'encaissements', exigibiliteSource: 'source inventée' } };
const TVA_CFG = { collectee: [12], deductible: [2, 15], bloquentCollectee: [], bloquentDeductible: ['sans-regle', 7], motifPaiement: 'TVA1-(\\d\\d)(\\d{4})-3310CA3', arrondi: null, notesFrais: 7 };
const L = (/** @type {string} */ id, /** @type {string} */ date, /** @type {number} */ montant, /** @type {number} */ famille, /** @type {any} */ raison, statut = 'a-prouver', preuve = null) =>
  ({ id, date, montant, famille, statut, preuve, raison, libelle: 'x' });
const ca3 = (/** @type {any[]} */ lignes, /** @type {any} */ x = {}) => calculerCa3({ an: AN, lignes, ventes: [], factures: [], societe: SOC, tvaCfg: TVA_CFG, relevesComplet: true,
  achats: { familles: [15], factures: [], fournisseurs: [FA] }, ...x });
const manques = (/** @type {any} */ r) => /** @type {any[]} */ (r.controle_annuel.causes.lignes);
const raisonDe = (/** @type {any} */ r, /** @type {string} */ id) => manques(r).filter((m) => m.id === id).map((m) => m.raison);
const rTrim = (/** @type {any} */ r, /** @type {number} */ t, /** @type {'collectee' | 'deductible'} */ c) => /** @type {string[]} */ (r.trimestres[t - 1].cases[c].raisons);
const V1 = 'vente : facture 801 vue en base, lien à confirmer : lettrage de l\'exercice précédent non rangé (solde du client non nul)'; // inventé

test('32-8 point 3 : encaissement non relié = « encaissement non relié : <raison du classement> le <date> », manque.raison sans la date', () => {
  const r = ca3([L('e1', `${AN}-05-28`, 360000, 12, V1)]); // inventé
  assert.deepEqual(raisonDe(r, 'e1'), [`encaissement non relié : ${V1}`]);
  assert.ok(rTrim(r, 2, 'collectee').includes(`encaissement non relié : ${V1} le ${AN}-05-28`));
  assert.equal(r.trimestres[1].cases.collectee.valeur, 0); // collectée inchangée, aucun lien
});

test('32-8 point 2 et M1 : débit d\'achat non relié = « débit non relié : <raison du classement> » ; « aucune facture candidate » garde « TVA non lue »', () => {
  const lignes = [L('p2', `${AN}-06-24`, -270000, 15, RAISONS_ACHATS.cite), L('p1', `${AN}-07-18`, -120000, 15, vue('FC000301')), // inventé
    L('pl', `${AN}-07-19`, -30000, 15, RAISONS_ACHATS.plusieurs), L('ap', `${AN}-07-20`, -30000, 15, RAISONS_ACHATS.auraitPu), // inventé
    L('au', `${AN}-01-24`, -107000, 15, RAISONS_ACHATS.aucune)]; // inventé
  const r = ca3(lignes);
  assert.deepEqual(raisonDe(r, 'p2'), [`débit non relié : ${RAISONS_ACHATS.cite}`]);
  assert.deepEqual(raisonDe(r, 'p1'), [`débit non relié : ${vue('FC000301')}`]);
  assert.deepEqual(raisonDe(r, 'pl'), [`débit non relié : ${RAISONS_ACHATS.plusieurs}`]);
  assert.deepEqual(raisonDe(r, 'ap'), [`débit non relié : ${RAISONS_ACHATS.auraitPu}`]);
  assert.deepEqual(raisonDe(r, 'au'), [RAISONS_CA3.debit]);
  assert.ok(rTrim(r, 2, 'deductible').includes(`débit non relié : ${RAISONS_ACHATS.cite} le ${AN}-06-24`));
  for (const t of [1, 2, 3]) assert.equal(r.trimestres[t - 1].cases.deductible.valeur, 0); // aucune TVA comptée
  assert.ok(!JSON.stringify(r).includes('TVA non lue') || raisonDe(r, 'au').length === 1);
});

test('32-8 raison du classement absente ou illisible : texte générique, jamais « undefined » ni « null » ni texte tronqué', () => {
  const illisibles = [undefined, null, 12, '', '   ', 'x'.repeat(301)];
  const lignes = illisibles.flatMap((x, k) => [L(`e${k}`, `${AN}-02-0${k + 1}`, 1000 + k, 12, x), L(`d${k}`, `${AN}-02-0${k + 1}`, -(1000 + k), 15, x)]); // inventé
  const r = ca3(lignes);
  for (let k = 0; k < illisibles.length; k++) {
    assert.deepEqual(raisonDe(r, `e${k}`), [RAISONS_CA3.encaissement]);
    assert.deepEqual(raisonDe(r, `d${k}`), [RAISONS_CA3.debit]);
  }
  assert.ok(!/undefined|null :|: null/.test(JSON.stringify(r.trimestres.map((q) => [q.cases.collectee.raisons, q.cases.deductible.raisons]))));
  // 300 caractères tout juste : lue
  const juste = `vente : ${'y'.repeat(292)}`;
  assert.deepEqual(raisonDe(ca3([L('e', `${AN}-02-01`, 1000, 12, juste)]), 'e'), [`encaissement non relié : ${juste}`]); // inventé
});

test('32-8 format et ordre : préfixe jamais en double, ordre des trimestres puis des lignes, deux lignes jamais fusionnées', () => {
  const deja = 'encaissement non relié : vente : facture 802 vue en base, lien à confirmer : date ambiguë'; // inventé
  const lignes = [L('e3', `${AN}-09-02`, 277200, 12, V1), L('e1', `${AN}-05-28`, 360000, 12, V1), L('e0', `${AN}-02-01`, 5000, 12, deja), // inventé
    L('d1', `${AN}-06-24`, -270000, 15, `débit non relié : ${RAISONS_ACHATS.cite}`)]; // inventé
  const r = ca3(lignes);
  assert.deepEqual(raisonDe(r, 'e0'), [deja]);
  assert.deepEqual(raisonDe(r, 'd1'), [`débit non relié : ${RAISONS_ACHATS.cite}`]);
  assert.ok(!JSON.stringify(r).includes('non relié : encaissement non relié') && !JSON.stringify(r).includes('non relié : débit non relié'));
  const ids = manques(r).map((m) => m.id);
  assert.deepEqual(ids.filter((x) => x.startsWith('e')), ['e0', 'e1', 'e3']); // trimestres dans l'ordre
  // même raison du classement, deux dates : deux lignes et deux textes dans les raisons du contrôle annuel
  const rs = r.controle_annuel.raisons.filter((x) => x.startsWith(`encaissement non relié : ${V1} le`));
  assert.equal(rs.length, 2);
});

test('32-8 contrôle annuel : gauche, droite, écart, statuts et compteurs égaux à ceux de ca3-entite-7 (raisons absentes), seuls les textes changent', () => {
  const lignes = [L('e1', `${AN}-05-28`, 360000, 12, V1), L('p2', `${AN}-06-24`, -270000, 15, RAISONS_ACHATS.cite), L('p1', `${AN}-07-18`, -120000, 15, vue('FC000301')), // inventé
    L('au', `${AN}-01-24`, -107000, 15, RAISONS_ACHATS.aucune), L('tv', `${AN}-04-15`, -90000, 5, 'impôt'), L('ok', `${AN}-03-02`, 6000, 12, null, 'reliee', 'v1')]; // inventé
  const ventes = [{ cle: 'v1', ht: 5000, tva: 1000, ttc: 6000 }]; // inventé
  const avec = ca3(lignes, { ventes }), sans = ca3(lignes.map((l) => ({ ...l, raison: undefined })), { ventes });
  const nombres = (/** @type {any} */ r) => ({ g: r.controle_annuel.gauche, d: r.controle_annuel.droite, e: r.controle_annuel.ecart, s: r.controle_annuel.statut, c: r.compteurs,
    t: r.trimestres.map((/** @type {any} */ q) => [q.statut, Object.fromEntries(Object.entries(q.cases).map(([k, c]) => [k, [/** @type {any} */ (c).valeur, /** @type {any} */ (c).statut]]))]),
    tot: [r.totaux.collectee.valeur, r.totaux.collectee.statut, r.totaux.deductible.valeur, r.totaux.deductible.statut], n: manques(r).length });
  assert.deepEqual(nombres(avec), nombres(sans));
  assert.notDeepEqual(raisonDe(avec, 'e1'), raisonDe(sans, 'e1'));
  assert.deepEqual(raisonDe(sans, 'e1'), [RAISONS_CA3.encaissement]);
  assert.deepEqual(raisonDe(avec, 'e1'), [`encaissement non relié : ${V1}`]);
});

test('32-8 notes de frais et indemnités kilométriques : raisons inchangées (l.268 hors du lot)', () => {
  const r = ca3([L('k1', `${AN}-02-26`, -54000, 7, 'note de frais : document du mois à prouver (lecture)')]); // inventé
  const x = raisonDe(r, 'k1')[0];
  assert.ok(!x.startsWith('débit non relié'));
  assert.ok(x.endsWith(TEXTES_HC.formeNonLue) || x === TEXTES_HC.km || x.endsWith(TEXTES_HC.tickets));
});

test('32-8 CHELSY : pas d\'entrée achats, classement identique hors version', () => {
  const cfg = reglesDe('CHELSY');
  assert.equal(entreeAchats(cfg), null);
  const lignes = [{ id: 'l1', compte: 'c', date: `${AN}-02-01`, montant: -12000, libelle: 'prlv quelconque' }, { id: 'l2', compte: 'c', date: `${AN}-03-01`, montant: 50000, libelle: 'vir recu' }]; // inventé
  const a = jugerBanqueEntite({ an: AN, lignes, cfg }), b = jugerBanqueEntite({ an: AN, lignes: [...lignes].reverse(), cfg });
  const net2 = (/** @type {any} */ j) => j.lignes.map((/** @type {any} */ l) => [l.id, l.statut, l.raison, l.preuve]).sort();
  assert.deepEqual(net2(a), net2(b));
  assert.ok(!JSON.stringify(net2(a)).includes('lien à confirmer : numéro cité'));
});

test('32-8 versions (portées par FCI-32-9) : ca3-entite-9 et banque-entite-16', () => {
  assert.equal(VERSION_CA3, 'ca3-entite-10');
  assert.equal(VERSION_BANQUE_ENTITE, 'banque-entite-19');
});
