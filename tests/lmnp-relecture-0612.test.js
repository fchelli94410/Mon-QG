// Relecture indépendante du commit 4c06b55 (06/12/2026) : chaque point corrigé a son test (rouge avant, vert après).
//  G1 nuits sous-estimées ; G2 cumul L6 avec un registre 39 C de l'ancien format ; G3 LMP impossible à exclure = bloquant ;
//  mineurs : autres revenus (BIC, BNC, BA, 0 ≠ inconnu), fonds de travaux, L9 (villes, « déjà compté », pièce remplacée),
//  L10 au centime, L15 rendu réel de l'écran, limite des nuits en config par bien.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { doubleAmortissement, recetteDeuxBiens, fondsTravauxEnCharge } from '../api/_controles.js';
import { controlesSeuils, autresRevenusActivite, nuitsDuBien, seuilsLMNP } from '../api/_controles_compta.js';
import { registreDe, cumulAmortissements, cumulDuRegistre, cumulAvecAnnee } from '../api/_registre39c.js';
import { etat39C } from '../api/_lmnp_calculs.js';
import { signerDeclaration } from '../api/_signature.js';
import { LMNP, PERSO } from '../api/_config.js';

const SM = /saint[- ]?maurice/i;
const rec = (Objet, Remarque = '', Bien = 'Saint-Maurice', Compte = 'Oui') => ({ Bien, Objet, Remarque, 'Compté': Compte, Montant: 100 });

// ---------- G1 : nuits ----------
test('G1 : nuits au singulier, « nuits : N », plusieurs nombres sur une ligne', () => {
  assert.equal(nuitsDuBien([rec('Booking (1 nuit)')], SM), 1);
  assert.equal(nuitsDuBien([rec('Airbnb', 'nuits : 12')], SM), 12);
  assert.equal(nuitsDuBien([rec('Booking 5 nuits + 7 nuits')], SM), 12);
  assert.equal(nuitsDuBien([rec('Booking 3 nuitées'), rec('Airbnb', 'Nuitées : 4')], SM), 7);
});
test('G1 : une ligne comptée du bien sans ses nuits = à renseigner (null), jamais un total partiel', () => {
  assert.equal(nuitsDuBien([rec('Booking 10 nuits'), rec('Airbnb juillet')], SM), null);
  assert.equal(nuitsDuBien([rec('Booking 10 nuits'), rec('Airbnb juillet', '', 'Saint-Maurice', 'Non')], SM), 10, 'ligne non comptée ignorée');
  assert.equal(nuitsDuBien([rec('Booking 10 nuits'), rec('Airbnb juillet', '', 'Arles')], SM), 10, 'autre bien ignoré');
  assert.equal(nuitsDuBien([rec('Montant brut des nuitées, janvier')], SM), null, '« nuitées » sans nombre');
});

// ---------- Limite des nuits en config par bien ----------
test('nuits : limite lue par bien dans la configuration (120 par défaut), commune à vérifier (90, loi du 19/11/2024)', () => {
  const sm = LMNP.biens.find((b) => b.residencePrincipale);
  assert.ok(sm && /saint-maurice/i.test(sm.nom)); assert.equal(sm.nuitsMax, 120);
  const n = (x, max) => controlesSeuils({ recettesMeublees: 0, nuitsResidencePrincipale: x, nuitsMax: max }).find((c) => c.code.startsWith('nuits'));
  assert.equal(n(91, 90).code, 'nuits_depassees');
  assert.equal(n(90, 90).code, 'nuits_alerte');
  assert.equal(n(70, 90).code, 'nuits_ok');
  assert.equal(n(121).code, 'nuits_depassees'); assert.equal(n(100).code, 'nuits_ok');
  assert.match(n(50).nom, /commune.*90.*19\/11\/2024/);
  assert.doesNotMatch(controlesSeuils({ recettesMeublees: 0, nuitsResidencePrincipale: 50, nuitsMax: 120, nuitsMaxConfirme: true }).find((c) => c.code === 'nuits_ok').nom, /19\/11\/2024/);
  const s = seuilsLMNP(0, [rec('Booking 130 nuits')], PERSO, 2026, LMNP.biens).find((c) => c.code.startsWith('nuits'));
  assert.equal(s.code, 'nuits_depassees'); assert.equal(s.bien, 'Saint-Maurice');
});

// ---------- G3 : LMP impossible à exclure ----------
test('G3 : recettes > 23 000 € et autres revenus de l’année inconnus = bloquant', () => {
  const c = controlesSeuils({ recettesMeublees: 2300001, autresRevenusActivite: null, nuitsResidencePrincipale: 0 }).find((x) => x.code.startsWith('lmp'));
  assert.deepEqual([c.ok, c.bloquant], [false, true]);
  assert.match(c.nom, /LMP impossible à exclure : renseigner les autres revenus d'activité/);
});

// ---------- Autres revenus d'activité ----------
test('autres revenus d’activité : BIC, BNC, BA comptés (hors meublé) ; 0 saisi = 0, pas inconnu', () => {
  assert.equal(autresRevenusActivite({ revenus: [{ libelle: 'Salaires', montant: 0 }] }), 0);
  assert.equal(autresRevenusActivite({ revenus: [{ libelle: 'Salaires', montant: 1000 }, { libelle: 'BNC professionnels', montant: 500 }, { libelle: 'BIC professionnels', montant: 200 }, { libelle: 'Bénéfices agricoles (BA)', montant: 100 }, { libelle: 'BIC location meublée (LMNP)', montant: 9999 }] }), 180000);
  assert.equal(autresRevenusActivite({ cases2042: { cases: { '1AJ': 0 } } }), 0);
  assert.equal(autresRevenusActivite({ revenus: [{ libelle: 'Revenus fonciers nets', montant: 100 }] }), null);
});

// ---------- G2 : L6 avec un registre 39 C de l'ancien format ----------
const vieux2025 = { an: 2025, stock: 50000, biens: [{ nom: 'Arles', B: 0, C: 30000, G: 0, H: 30000 }, { nom: 'Courbevoie', B: 0, C: 20000, G: 0, H: 20000 }] };
const biens = [{ nom: 'Arles', amort: 300000, recettes: 1000000, charges: 900000 }, { nom: 'Courbevoie', amort: 100000, recettes: 500000, charges: 450000 }];
test('G2 : ancien format (B, C, G, H seuls) = déduit inconnu, à reprendre ; pas de chiffre inventé, pas d’alerte d’écart', async () => {
  const c = cumulAmortissements([vieux2025]);
  assert.equal(c.parBien.Arles.parAn[2025], null); assert.equal(c.parBien.Arles.cumul, null); assert.equal(c.parBien.Arles.complet, false);
  assert.deepEqual(c.constats, []);
  const lire = async (k) => (k === 'registre39c:2025' ? vieux2025 : null);
  const r = await cumulAvecAnnee(2026, etat39C(biens, { B: 50000, C: 0, G: 0 }), lire, null);
  assert.deepEqual(r.constats, []);
  for (const x of Object.values(r.parBien)) { assert.equal(x.cumul, null); assert.equal(x.complet, false); assert.ok(Object.values(x.parAn).every((v) => v == null || v >= 0)); }
  assert.deepEqual(await cumulDuRegistre(2026, lire, null), { Arles: { cumul: null, complet: false, depuis: null }, Courbevoie: { cumul: null, complet: false, depuis: null } }); // null : sans le cumul d'ouverture de la config
});
test('G2 : la signature n’enregistre jamais un cumul incomplet comme complet', async () => {
  const m = new Map([['sauvegarde', { quand: new Date().toISOString() }], ['registre39c:2025', vieux2025]]);
  const lire = async (k) => m.get(k) ?? null, ecrire = async (k, v) => { m.set(k, v); };
  const e39 = etat39C(biens, { B: 50000, C: 0, G: 0 });
  const feuille = { declaration: 'lmnp', titre: 'LMNP', an: 2026, version: 'v', empreinte: 'e'.repeat(64), lignes: [], totaux: [], signable: true, raisons: [], e39 };
  await signerDeclaration({ decl: 'lmnp', an: 2026, feuille, lire, ecrire, journal: async () => {}, jeton: async () => null });
  const g = m.get('registre39c:2026');
  for (const b of g.biens) { assert.equal(b.cumulDeduit, null, b.nom); assert.equal(b.cumulComplet, false); assert.ok(Number.isInteger(b.deduit)); }
  // pas de registre de l'an passé : cumul partiel (depuis l'année), marqué incomplet
  const r = registreDe(e39, 2026, {}, {});
  assert.ok(r.biens.every((b) => b.cumulDeduit === b.deduit && b.cumulComplet === false && b.cumulDepuis === 2026));
  // mis en location dans l'année : cumul complet
  assert.equal(registreDe(e39, 2026, { Arles: '2026-03-01' }, {}).biens[0].cumulComplet, true);
});
test('G2 : chaîne au nouveau format complète = cumul complet, somme des années', () => {
  const e = etat39C(biens, { B: 0, C: 0, G: 0 });
  const r1 = registreDe(e, 2026, { Arles: '2026-01-01', Courbevoie: '2026-01-01' }, {});
  const prec = Object.fromEntries(r1.biens.map((b) => [b.nom, { cumul: b.cumulDeduit, complet: b.cumulComplet, depuis: b.cumulDepuis }]));
  const r2 = registreDe(e, 2027, {}, prec);
  const c = cumulAmortissements([r1, r2]);
  assert.deepEqual(c.constats, []);
  assert.equal(c.parBien.Arles.cumul, 600000); assert.equal(c.parBien.Arles.complet, true);
  r2.biens[0].cumulDeduit += 1;
  assert.equal(cumulAmortissements([r1, r2]).constats.length, 1);
});

// ---------- Fonds de travaux ----------
const ch = (Objet, Remarque = '', extra = {}) => ({ Date: '2026-01-15', Bien: 'Saint-Maurice', Fournisseur: 'ETC Gestion', Objet, 'Montant TTC': 100, 'Déductible': 100, Traitement: 'Charge', Remarque, ...extra });
test('fonds de travaux : exclusion lue aussi dans l’objet, « non inclus » compris ; orthographes et références reconnues', () => {
  assert.deepEqual(fondsTravauxEnCharge([ch('Appel T1 hors fonds travaux')]), []);
  assert.deepEqual(fondsTravauxEnCharge([ch('Appel T1', 'fonds de travaux non inclus')]), []);
  for (const o of ['Cotisation fond de travaux', 'Fonds ALUR T1', 'Cotisation art. 14-2 (copropriété)', 'Fonds article 14-2 loi 1965']) assert.equal(fondsTravauxEnCharge([ch(o)]).length, 1, o);
});
test('fonds de travaux : « appel de fonds travaux » (travaux votés) a son propre message, à vérifier', () => {
  const r = fondsTravauxEnCharge([ch('Appel de fonds travaux', '', { Bien: 'Le Havre', Fournisseur: 'YS Immobilier' })]);
  assert.equal(r.length, 1); assert.equal(r[0].code, 'appel_fonds_travaux');
  assert.match(r[0].detail, /travaux votés/); assert.doesNotMatch(r[0].detail, /jamais une charge/);
});
test('fonds de travaux : un appel trimestriel qui le contient fait signaler les autres appels du même syndic et du même bien', () => {
  const l = [ch('Appel de fonds T1 2026'), ch('Appel de fonds T2 2026'), ch('Appel de fonds T4 2026', 'part fonds travaux non déductible à isoler'), ch('Appel de fonds T1 2026', '', { Bien: 'Arles' }), ch('Électricité', '', { Fournisseur: 'EDF' })];
  const r = fondsTravauxEnCharge(l);
  assert.deepEqual(r.map((x) => [x.bien, x.document, x.code]).sort(), [['Saint-Maurice', 'ETC Gestion', 'fonds_travaux_en_charge'], ['Saint-Maurice', 'ETC Gestion', 'fonds_travaux_probable'], ['Saint-Maurice', 'ETC Gestion', 'fonds_travaux_probable']]);
});

// ---------- L9 ----------
test('L9 : noms des biens et « Fideliance » ne rapprochent pas deux objets', () => {
  const a = { Bien: 'Le Havre', Composant: 'Plaquette Fideliance Le Havre', 'Montant 2026': 52 };
  const achat = { Date: '2026-03-10', Bien: 'Le Havre', Objet: 'Volet Le Havre (devis Fideliance)', 'Montant TTC': 520, Traitement: 'À amortir', Remarque: '' };
  assert.deepEqual(doubleAmortissement([a], 2026, [achat]), []);
  const l = { Date: '2026-02-08', Bien: 'Courbevoie', Objet: 'Peinture Courbevoie', 'Montant TTC': 300, Traitement: 'Charge', Remarque: '' };
  assert.deepEqual(doubleAmortissement([], 2026, [l, { ...l, Objet: 'Parquet Courbevoie', Traitement: 'À amortir' }]), []);
});
test('L9 : « déjà compté » éteint aussi le cas charge + à amortir', () => {
  const l = { Date: '2026-02-08', Bien: 'Le Havre', Objet: 'Chauffe-eau + kit', 'Montant TTC': 520, Traitement: 'Charge', Remarque: '' };
  assert.deepEqual(doubleAmortissement([], 2026, [l, { ...l, Traitement: 'À amortir', Remarque: 'déjà compté par Fideliance' }]), []);
});
test('L9 : pièce remplacée d’un composant (petit montant) = pas d’alerte ; montant proche = alerte', () => {
  const a = { Bien: 'Le Havre', Composant: 'Chauffe-eau', 'Montant 2026': 42.30 }; // composant de l'année au prorata (achat du 10/03, 10 ans)
  const achat = (m) => ({ Date: '2026-03-10', Bien: 'Le Havre', Objet: 'Thermostat du chauffe-eau', 'Montant TTC': m, Traitement: 'À amortir', Remarque: '' });
  assert.deepEqual(doubleAmortissement([a], 2026, [achat(80)]), []);
  assert.equal(doubleAmortissement([a], 2026, [achat(520)]).length, 1);
});

// ---------- L10 ----------
test('L10 : même recette au centime près (0,01 €) ; 0,02 € d’écart = deux recettes', () => {
  const l = { Date: '2025', Bien: 'Courbevoie', Source: 'Airbnb', Montant: 25004, 'Compté': 'Oui', Remarque: '' };
  assert.equal(recetteDeuxBiens([l, { ...l, Bien: 'Saint-Maurice', Montant: 25004.01 }]).length, 1); // inventé
  assert.deepEqual(recetteDeuxBiens([l, { ...l, Bien: 'Saint-Maurice', Montant: 25004.02 }]), []); // inventé
  assert.deepEqual(recetteDeuxBiens([l, { ...l, Bien: 'Saint-Maurice', Montant: '25 004,90' }]), []); // inventé
});

// ---------- L15 : rendu réel de l'onglet Chiffres ----------
test('L15 : l’onglet Chiffres rendu affiche la date et l’heure de ses chiffres (heure de Paris) et le cumul L6', () => {
  const front = fs.readFileSync(new URL('../public/lmnp.js', import.meta.url), 'utf8');
  const bloc = front.slice(front.indexOf('  const nonFiable'), front.indexOf('  async function chargerImpot'));
  const vue = (c) => new Function('esc', 'eur', 'MOIS', 'chiffres', `${bloc}\nreturn vueChiffres();`)(
    (x) => String(x == null ? '' : x), (x) => `${x / 100} €`, ['janv.', 'févr.', 'mars', 'avril', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'], c);
  const biensC = [{ nom: 'Arles', recettes: 100, charges: 50, avantAmort: 50, amort: 10, apresAmort: 40, aVerifier: [], lignesRecettes: [], lignesCharges: [] }];
  const c = { an: 2026, maj: '2026-12-06T13:05:00.000Z', registre: 'reg.xlsx', erreurs: [], biens: biensC, total: { recettes: 100, charges: 50, avantAmort: 50, amort: 10 }, fiscal: { etapes: [], imposable: 40, marge: 0, reportsFin: { ard: 0, deficits: 0 } }, autocontrole: { ok: true, anomalies: [] },
    cumulAmortissements: { depuis: 2025, parBien: { Arles: { parAn: { 2025: null, 2026: 1000 }, cumul: null, complet: false } } } };
  const html = vue(c);
  assert.match(html, /Chiffres calculés le 06\/12\/2026 à 14:05/);
  assert.match(html, /Arles[\s\S]*à reprendre/);
  assert.match(vue({ ...c, maj: undefined }), /Heure du calcul inconnue/);
});
