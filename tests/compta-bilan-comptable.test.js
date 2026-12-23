// D64 : onglet « Bilan comptable » de /compta, parcours en 6 étapes (api/_compta_bilan.js) et son affichage (public/compta-comptable.js).
// Données inventées (biens « Bien A », « Bien B », année fictive) : rien de Franck.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { etapesBilan, tableauAmortissements, controleLoyers, documentsBilan, etatBilan, ETATS } from '../api/_compta_bilan.js';
const require = createRequire(import.meta.url);
require('../public/compta-ui.js');
require('../public/compta-comptable.js');
const ui = globalThis.ComptaUI;
const vue = globalThis.ComptaVues.comptable;

const AN = 2040, APRES = `${AN + 1}-03-01`, PENDANT = `${AN}-06-15`;
const e39 = { sourceB: 'onglet Reports (colonne Bien)', decide: true, prorata: true, nonReparti: {},
  total: { dotations: 300000, B: 50000, C: 100000, G: 20000, H: 130000 },
  biens: [{ nom: 'Bien A', dotations: 200000, B: 50000, C: 60000, G: 20000, H: 90000 }, { nom: 'Bien B', dotations: 100000, B: 0, C: 40000, G: 0, H: 40000 }] };
const chOk = (x = {}) => ({ an: AN, registre: 'Compta/LMNP 2040 - Registre.xlsx', erreurs: [], autocontrole: { ok: true, anomalies: [] }, e39,
  cumulAmortissements: { parBien: { 'Bien A': { cumul: 700000, complet: true, depuis: 2030 }, 'Bien B': { cumul: null, complet: false, depuis: null } }, constats: [] },
  controles: { a_verifier: [] }, feuille: { signable: true, raisons: [] },
  liasse: { controles: [{ libelle: 'x', ok: true }], d2031: { benefice: 123400, deficit: 0 }, d2042: { '5NA': 123400, '5NY': 0 }, a: { net: 5000000 }, c: { brutFin: 9000000 }, erreurs: [] },
  biens: [
    { nom: 'Bien A', lignesRecettes: [{ source: 'Airbnb', objet: 'nuitées', montant: 100000, compte: true }, { source: 'Airbnb', objet: 'caution', montant: 50000, compte: false }], lignesCharges: [{ fournisseur: 'Airbnb', objet: 'commission', montant: 15000, traitement: 'Charge', date: `${AN}-02-01` }] },
    { nom: 'Bien B', lignesRecettes: [{ source: 'Booking', objet: 'séjours', montant: 80000, compte: true }], lignesCharges: [] }
  ], ...x });
const papiersOk = { total: { manque: 0 }, manquants: [], banque: { moisManquants: [], aJustifier: [] }, a_verifier: [], a_classer: [], erreurs_lecture: [] };
const par = (l, id) => l.find((e) => e.id === id);

test('six étapes dans l’ordre, chacune avec un état et sa source', () => {
  const l = etapesBilan({ an: AN, auj: APRES, papiers: papiersOk, ch: chOk(), signature: 'signée', c2042: { source: 'déclaration.pdf', cases: { '5NA': 1234 } }, preuve: { depot: `${AN + 1}-05-02` }, archives: { declarations: ['Impôts/Revenus 2040/Déclaration revenus 2040.pdf'] } });
  assert.deepEqual(l.map((e) => e.id), ['papiers', 'ecritures', 'amortissements', 'liasse', '2042cpro', 'depot']);
  assert.deepEqual(l.map((e) => e.titre), ['Papiers complets', 'Registre des recettes et dépenses', 'Amortissements', 'Déclaration des comptes (liasse 2031 / 2033)', 'Report sur ta déclaration de revenus (2042 C PRO)', 'Dépôt']);
  assert.ok(l.every((e) => e.etat === ETATS.fait && e.source.length > 10), JSON.stringify(l.map((e) => [e.id, e.etat, e.detail])));
});

test('jamais un faux « fait » : source absente = à vérifier ; registre absent = bloqué ; année en cours = à faire', () => {
  const sans = etapesBilan({ an: AN, auj: APRES, papiers: null, papiersErreur: 'lecture trop longue', ch: null, chErreur: 'OneDrive' });
  assert.ok(sans.every((e) => e.etat !== ETATS.fait));
  assert.equal(par(sans, 'papiers').etat, ETATS.aVerifier); assert.match(par(sans, 'papiers').detail, /lecture trop longue/);
  assert.equal(par(sans, 'ecritures').etat, ETATS.aVerifier);
  const abs = etapesBilan({ an: AN, auj: APRES, papiers: papiersOk, ch: { absent: true, registre: 'R.xlsx' } });
  assert.equal(par(abs, 'ecritures').etat, ETATS.bloque); assert.equal(par(abs, 'liasse').etat, ETATS.bloque); assert.equal(par(abs, 'depot').etat, ETATS.bloque);
  const enCours = etapesBilan({ an: AN, auj: PENDANT, papiers: { ...papiersOk, manquants: [{}, {}, {}], doublons: [{ statut: 'doublon possible' }] }, ch: chOk(), signature: 'non signée' });
  assert.equal(par(enCours, 'papiers').etat, ETATS.aFaire); assert.match(par(enCours, 'papiers').detail, /3 papiers manquants, 1 papier peut-être en double/); // D106 (P4)
  assert.equal(par(enCours, 'ecritures').etat, ETATS.enCours); assert.equal(par(enCours, 'amortissements').etat, ETATS.enCours); // D106 (B3) : rien à corriger, année pas finie assert.equal(par(enCours, 'liasse').etat, ETATS.aFaire);
  assert.match(par(enCours, '2042cpro').detail, /bénéfice 1 234,00 € \(case 5NA\)/);
  assert.equal(par(enCours, 'depot').etat, ETATS.aFaire); assert.match(par(enCours, 'depot').detail, /n’envoie rien/);
});

test('contrôle rouge de la liasse ou 2042 déclarée différente = bloqué ; feuille à resigner = à faire', () => {
  const rouge = etapesBilan({ an: AN, auj: APRES, papiers: papiersOk, ch: chOk({ liasse: { ...chOk().liasse, controles: [{ libelle: 'Actif = passif', ok: false }] } }), signature: 'non signée' });
  assert.equal(par(rouge, 'liasse').etat, ETATS.bloque); assert.match(par(rouge, 'liasse').detail, /Actif = passif/);
  assert.equal(par(rouge, 'depot').etat, ETATS.bloque);
  const ecart = etapesBilan({ an: AN, auj: APRES, papiers: papiersOk, ch: chOk(), signature: 'signée', c2042: { cases: { '5NA': 999 } } });
  assert.equal(par(ecart, '2042cpro').etat, ETATS.bloque);
  const resigner = etapesBilan({ an: AN, auj: APRES, papiers: papiersOk, ch: chOk(), signature: 'à resigner' });
  assert.equal(par(resigner, 'liasse').etat, ETATS.aFaire); assert.match(par(resigner, 'liasse').detail, /signer à nouveau/);
  const avant = etapesBilan({ an: AN, auj: APRES, papiers: papiersOk, ch: chOk(), signature: 'signée', preuve: { depot: `${AN}-12-01` }, archives: { declarations: ['x.pdf'] } });
  assert.notEqual(par(avant, 'depot').etat, ETATS.fait, 'accusé daté avant la fin de l’année : pas une preuve de dépôt');
});

test('amortissements : répartition au prorata ou date de mise en location = à vérifier ou bloqué', () => {
  const pro = etapesBilan({ an: AN, auj: APRES, papiers: papiersOk, ch: chOk({ e39: { ...e39, decide: false, sourceB: 'prorata des dotations' } }), signature: 'signée' });
  assert.equal(par(pro, 'amortissements').etat, ETATS.aVerifier);
  const dml = etapesBilan({ an: AN, auj: APRES, papiers: papiersOk, ch: chOk({ controles: { a_verifier: [{ code: 'date_mise_en_location', detail: 'Bien B : date absente', bloquant: true }] } }) });
  assert.equal(par(dml, 'amortissements').etat, ETATS.bloque);
});

test('tableau des amortissements par appartement : lu dans l’état 39 C et le cumul, rien recalculé', () => {
  const t = tableauAmortissements(chOk(), { au: `${AN - 1}-12-31`, parBien: { 'Bien A': { comptabilise: 1234.5 } } });
  const a = t.lignes.find((l) => l.nom === 'Bien A'), b = t.lignes.find((l) => l.nom === 'Bien B');
  assert.deepEqual([a.dotation, a.deduite, a.reportDebut, a.reportFin, a.cumulDeduit, a.comptabiliseAvant], [200000, 160000, 50000, 90000, 700000, 123450]);
  assert.equal(b.cumulDeduit, null); assert.equal(b.comptabiliseAvant, null);
  assert.deepEqual(t.total, { dotation: 300000, deduite: 220000, reportDebut: 50000, reportFin: 130000 });
  assert.equal(t.resteAAmortir, 5000000);
  assert.equal(tableauAmortissements(chOk(), { au: `${AN - 5}-12-31`, parBien: { 'Bien A': { comptabilise: 1 } } }).ouverture, null, 'ouverture d’une autre année : non reprise');
  assert.equal(tableauAmortissements({ an: AN }), null);
});

test('D141 (point 14, L5) : date de mise en location par appartement, lue (datesMiseEnLocation), jamais devinée', () => {
  const t = tableauAmortissements(chOk({ datesMiseEnLocation: { 'Bien A': { date: '2031-03-01', source: 'tableau des dotations p. 2', recoupement: 'antérieure' }, 'Bien B': { date: null, source: null, recoupement: 'date à fournir' } } }));
  const a = t.lignes.find((l) => l.nom === 'Bien A'), b = t.lignes.find((l) => l.nom === 'Bien B');
  assert.deepEqual([a.miseEnLocation, a.miseEnLocationSource], ['2031-03-01', 'tableau des dotations p. 2']);
  assert.deepEqual([b.miseEnLocation, b.miseEnLocationSource], [null, null], 'absente = null (écran : « à fournir »)');
  assert.equal(tableauAmortissements(chOk()).lignes[0].miseEnLocation, null, 'dates non lues = null');
  const e = tableauAmortissements(chOk({ datesMiseEnLocation: { 'Bien A': { date: '2031-03-01', source: 's', recoupement: 'écart' } } }));
  assert.equal(e.lignes.find((l) => l.nom === 'Bien A').miseEnLocationAVerifier, true, 'date contredite par une recette = à vérifier');
});

test('loyers : registre (brut − commissions) contre récapitulatif au centime ; écart ; absent = non vérifié', () => {
  const biens = [{ nom: 'Bien A (studio)', nomCourt: 'Bien A' }, { nom: 'Bien B', nomCourt: 'Bien B' }];
  const r = controleLoyers(chOk(), [{ an: String(AN), plateforme: 'Airbnb', bien: 'Bien A (studio)', lu: true, totalHistorique: 85000, chemin: 'a.csv' }], biens);
  const a = r.lignes.find((l) => l.plateforme === 'Airbnb'), b = r.lignes.find((l) => l.plateforme === 'Booking');
  assert.deepEqual([a.brut, a.commissions, a.registre, a.recapitulatif, a.ecart, a.etat], [100000, 15000, 85000, 85000, 0, 'ok'], 'caution « Compté : Non » hors loyers');
  assert.equal(b.etat, 'non vérifié'); assert.match(b.raison, /Historique des versements/);
  const e = controleLoyers(chOk(), [{ an: String(AN), plateforme: 'Airbnb', bien: 'Bien A', lu: true, totalHistorique: 84999 }], biens);
  assert.equal(e.ecarts, 1); assert.equal(e.lignes.find((l) => l.plateforme === 'Airbnb').ecart, 1);
  const nl = controleLoyers(chOk(), [{ an: String(AN), plateforme: 'Booking', bien: 'Bien B', lu: false, raison: 'total absent' }], biens);
  assert.match(nl.lignes.find((l) => l.plateforme === 'Booking').raison, /rangé mais pas lu : total absent/);
  assert.match(controleLoyers(chOk(), null, biens).lignes[0].raison, /pointage bancaire/);
});

test('documents : ops existantes ; feuille signée = rectification tracée avec motif (V6) ; année close non signée dite telle quelle', () => {
  const d = documentsBilan(AN, {});
  assert.equal(d.verrou, false); assert.equal(d.rectification, null);
  assert.ok(d.docs.some((x) => x.lien === `/api/home?op=planb&decl=lmnp&an=${AN}`));
  assert.ok(d.docs.every((x) => /^\/[^/\\]/.test(x.lien) && x.modifier));
  const c = documentsBilan(AN, { close: 'tout fourni' });
  assert.equal(c.verrou, false, 'année close sans signature : rien n’est verrouillé (api/_porte.js)');
  assert.match(c.rectification, /close dans les réglages, mais pas encore signée.*sans motif/);
  assert.match(documentsBilan(AN, { signee: true }).rectification, /rectification tracée.*motif/); // D102 : plus de « V6 » ni de nom d'outil à l'écran
  assert.match(documentsBilan(AN, { signee: true }).rectification, /Feuille .* signée/);
});

test('etatBilan : sources injectées, copie gardée si tout est lu ; entité autre = pas de parcours', async () => {
  const garde = [];
  const deps = { at: 'jeton', auj: APRES, delaiMs: 1000,
    ce: { cleCopie: (...p) => p.join(':'), copieLue: async () => ({ copieAbsente: true }), copieGardee: async (k, v) => { garde.push(k); return true; } },
    lmnp: { aujourdhuiParis: () => APRES },
    config: { LMNP: { anneesCloses: {}, preuvesDepot: { [AN]: { depot: `${AN + 1}-05-02` } }, biens: [], cumulOuverture: null }, PERSO: {}, CALENDRIER: {} },
    chiffres: async () => chOk(), etat: async () => ({ pointage: { juge: { entrees: { historiques: [] } } } }), resume: () => papiersOk,
    signature: async (f) => ({ ...f, signature: { etat: 'signée' } }), archives: async () => ({ declarations: ['d.pdf'] }) };
  const r = await etatBilan('lmnp', new URLSearchParams(`an=${AN}`), deps);
  assert.equal(r.etapes.length, 6); assert.equal(par(r.etapes, 'depot').etat, ETATS.fait);
  assert.equal(r.documents.verrou, true, 'feuille signée : rectification');
  assert.equal(garde.length, 1);
  const lent = await etatBilan('lmnp', new URLSearchParams(`an=${AN}`), { ...deps, etat: () => new Promise(() => {}), delaiMs: 20 });
  assert.equal(par(lent.etapes, 'papiers').etat, ETATS.aVerifier); assert.equal(garde.length, 1, 'lecture incomplète : pas de copie');
  assert.equal((await etatBilan('lmnp', new URLSearchParams(`an=${AN}`), { ...deps, at: null })).erreur.length > 0, true);
  assert.equal((await etatBilan('autre', new URLSearchParams(''), deps)).parcours, null);
});

test('écran : étapes, tableau des amortissements, écart des loyers en rouge, documents sous chaque étape', async () => {
  const deps = { at: 'j', auj: APRES, ce: { cleCopie: () => 'k', copieLue: async () => ({}), copieGardee: async () => true }, lmnp: { aujourdhuiParis: () => APRES },
    config: { LMNP: { anneesCloses: { [AN]: 'tout fourni' }, biens: [] }, PERSO: {}, CALENDRIER: {} }, chiffres: async () => chOk(),
    etat: async () => ({ pointage: { juge: { entrees: { historiques: [{ an: String(AN), plateforme: 'Airbnb', bien: 'Bien A', lu: true, totalHistorique: 80000 }] } } } }),
    resume: () => papiersOk, signature: async () => ({ signature: { etat: 'non signée' } }), archives: async () => { throw new Error('dossier introuvable'); } };
  const b = await etatBilan('lmnp', new URLSearchParams(`an=${AN}`), deps);
  const h = vue({ id: 'lmnp' }, { annee: AN, _photo: { an: AN }, _bilan: b }, ui);
  assert.match(h, /Parcours du bilan 2040/); assert.equal((h.match(/class="bc-n"/g) || []).length, 6);
  assert.match(h, /pas encore signée dans Mon QG/); assert.doesNotMatch(h, /Modification par rectification/);
  assert.match(h, /Amortissements par appartement/); assert.match(h, /pas encore disponible/); // D106 (B7)
  assert.match(h, /class="bc-rouge">50,00 €/);
  assert.match(h, /data-lien="\/lmnp\?o=declaration"/); assert.match(h, /<summary>Sources<\/summary><div class="bc-src">Registre des recettes et dépenses : /);
  assert.doesNotMatch(h, /<div class="t">Papiers de l’année<\/div>/, 'D108 (L9) : l’onglet Papiers suffit'); assert.match(h, /data-onglet="2">Aller aux papiers/);
  // D106 (B1) puis D107 (K1, K2) : ordre de la page : parcours, documents de l'année (une seule fois, préparer et éditer + pièces),
  // vérifications, amortissements, simulations
  assert.equal((h.match(/Documents de l’année/g) || []).length, 1); assert.doesNotMatch(h, /Préparer et éditer|Pièces de l’année|nouvel onglet/);
  const ordre = ['Parcours du bilan', 'Documents de l’année', 'Loueur professionnel ou non ?', 'Prix d’achat hors terrain', 'Loyers notés et relevés des plateformes', 'id="bc-amort"', 'Plan d’amortissement', '<span class="t">Simulations</span>'].map((x) => h.indexOf(x));
  assert.ok(ordre.every((x, i) => x >= 0 && (i === 0 || x > ordre[i - 1])), JSON.stringify(ordre));
  // D106 (B2) : un bouton par étape (6 : aucun) ; sources regroupées en un seul « Sources »
  for (const t of ['Aller aux papiers', 'Voir le registre', 'Voir les amortissements', 'Voir la 2042 C PRO']) assert.match(h, new RegExp(`class="pill bc-bt"[^>]*>${t}<`));
  assert.doesNotMatch(h, /Source et documents|Règle et détail|Comment c’est comparé|<summary>Règle<\/summary>/, 'D106 (B10) : deux libellés de dépliant seulement');
  assert.match(vue({ id: 'lmnp' }, { annee: AN, _bilan: { _enCours: true } }, ui), /Lecture du registre/);
  assert.match(vue({ id: 'lmnp' }, { annee: AN, _bilan: { erreur: 'Connexion OneDrive indisponible' } }, ui), /Parcours indisponible/);
  assert.doesNotMatch(vue({ id: 'fci' }, { annee: AN }, ui), /data-bilan/);
});

// ——— Relecture du 09/12/2026 (G3, M1, M5, M6) ———
test('G3 : année close non signée : jamais « rectification tracée … les outils demandent ce motif » (la porte ne verrouille qu’après signature)', () => {
  const c = documentsBilan(AN, { close: 'tout fourni', signee: false });
  assert.doesNotMatch(c.rectification, /demandent ce motif|rectification tracée :/);
  assert.match(c.rectification, /les changements s’écrivent encore sans motif/); // D102
  const s = documentsBilan(AN, { close: 'tout fourni', signee: true });
  assert.equal(s.verrou, true); assert.match(s.rectification, /Claude demande ce motif/); assert.doesNotMatch(s.rectification, /ajouter_charge_lmnp|maj_report_lmnp|decider_lmnp|V6/); // D102
});

test('M1 : l’étape « Papiers complets » compte exactement les 3 chiffres de l’onglet Papiers (même calcul, mêmes états)', async () => {
  const { chiffresPapiers } = await import('../api/_compta_bilan.js');
  require('../public/compta-papiers.js');
  const listes = globalThis.ComptaVues.papiersListes;
  const etats = [
    {}, papiersOk,
    { ...papiersOk, manquants: [{ document: 'Facture' }, { document: 'Quittance', debits: [{ cle: 'k1', date: '2040-01-02', montant: 5 }] }], banque: { moisManquants: ['2040-03', '2040-04'], comptesManquants: [{ compte: 'B1', mois: ['2040-03'] }], nonLus: [{ nom: 'r.pdf' }], generique: { mois: { '2040-05': { couvert: false, nonCouverts: ['B1', 'B2'] }, '2040-12': { couvert: false } } } }, calcule_le: '2040-11-02', doublons: [{ statut: 'doublon possible' }, { statut: 'doublon' }] },
    { ...papiersOk, banque: { moisManquants: [], enRetard: [{ date: '2040-01-02', montant: 1, statut: 'à justifier' }, { date: '2040-01-03', montant: 1, statut: 'justifié' }] } },
    { total: { manque: 0 }, manquants: [], banque: null, annee_close: 'tout fourni' },
    { total: {}, manquants: [], banque: { moisManquants: [], aJustifier: [], voirLmnp: { aJustifier: 4 } } }
  ];
  for (const d of etats) {
    const k = chiffresPapiers(d), L = listes({ id: 'lmnp' }, d);
    assert.deepEqual([k.manquants, k.doublons, k.depenses], [L.manquants.n, L.doublons.n, L.depenses.n], JSON.stringify(d).slice(0, 80));
  }
  const l = etapesBilan({ an: AN, auj: APRES, papiers: etats[2], ch: chOk(), signature: 'signée' });
  assert.equal(par(l, 'papiers').etat, ETATS.aFaire);
  assert.match(par(l, 'papiers').detail, /6 papiers manquants, 1 papier peut-être en double, 1 dépense sans papier/);
  const vide = etapesBilan({ an: AN, auj: APRES, papiers: { total: { manque: 0 }, manquants: [] }, ch: chOk(), signature: 'signée' });
  assert.equal(par(vide, 'papiers').etat, ETATS.aVerifier, 'relevés absents = à vérifier, jamais fait');
  const close = etapesBilan({ an: AN, auj: APRES, papiers: etats[4], ch: chOk(), signature: 'signée', close: 'x' });
  assert.equal(par(close, 'papiers').etat, ETATS.aVerifier); assert.match(par(close, 'papiers').detail, /Année close/);
});

test('M5 : récapitulatif rangé mais pas lu (avec ou sans appartement dit) ; pointage non lu quand les historiques manquent', async () => {
  const biens = [{ nom: 'Bien B', nomCourt: 'Bien B' }];
  const r = controleLoyers(chOk(), [{ an: String(AN), plateforme: 'Booking', lu: false, raison: 'PDF illisible', chemin: 'b.pdf' }], biens);
  assert.match(r.lignes.find((l) => l.plateforme === 'Booking').raison, /rangé mais pas lu : PDF illisible/);
  const deps = { at: 'j', auj: APRES, delaiMs: 1000, ce: { cleCopie: () => 'k', copieLue: async () => ({}), copieGardee: async () => true }, lmnp: { aujourdhuiParis: () => APRES },
    config: { LMNP: { anneesCloses: {}, biens: [] }, PERSO: {}, CALENDRIER: {} }, chiffres: async () => chOk(), resume: () => papiersOk,
    signature: async () => ({ signature: { etat: 'non signée' } }), archives: async () => ({ declarations: [] }) };
  for (const etat of [async () => ({ pointage: null }), async () => ({ pointage: { juge: { entrees: {} } } })]) {
    const b = await etatBilan('lmnp', new URLSearchParams(`an=${AN}`), { ...deps, etat });
    assert.ok(b.loyers.lignes.every((l) => /pointage bancaire de l’année non lu/.test(l.raison)), 'jamais « pas encore rangé » sans pointage lu');
  }
});

test('M6 : autre année non définitive : la note « ces pages s’ouvrent sur l’année en cours » reste ; année définitive : retirée (remarque 8)', () => {
  const d = documentsBilan(AN, { anEnCours: AN + 1 });
  assert.match(d.noteAnnee, new RegExp(`s’ouvrent sur l’année en cours \\(${AN + 1}\\) : choisis ${AN}`));
  assert.equal(documentsBilan(AN, { anEnCours: AN }).noteAnnee, undefined);
  const h = vue({ id: 'lmnp' }, { annee: AN, _photo: { an: AN }, _bilan: { an: AN, etapes: [], documents: d } }, ui);
  assert.match(h, /s’ouvrent sur l’année en cours/);
  assert.equal(documentsBilan(AN, { anEnCours: AN + 1, definitif: true }).noteAnnee, undefined);
});

test('D66 : pièces de l’année (liens, statut), FEC plus dit « pas encore édité », comparaison résumée et détail replié', async () => {
  assert.deepEqual(documentsBilan(AN, {}).absents, [], 'le FEC est produit par Mon QG');
  const deps = { at: 'j', auj: APRES, ce: { cleCopie: () => 'k', copieLue: async () => ({}), copieGardee: async () => true }, lmnp: { aujourdhuiParis: () => APRES },
    config: { LMNP: { anneesCloses: {}, biens: [] }, PERSO: {}, CALENDRIER: {} }, chiffres: async () => chOk(), etat: async () => ({}), resume: () => papiersOk,
    signature: async () => ({ signature: { etat: 'non signée' } }), archives: async () => ({ declarations: [] }) };
  const b = await etatBilan('lmnp', new URLSearchParams(`an=${AN}`), deps);
  assert.equal(b.pieces.texte, 'définitives');
  assert.ok(b.pieces.liens.some((x) => x.id === 'fec' && x.lien === `/api/compta-etat?s=lmnp&an=${AN}&vue=piece&doc=fec`));
  const enCours = await etatBilan('lmnp', new URLSearchParams(`an=${AN}`), { ...deps, auj: `${AN}-12-09`, lmnp: { aujourdhuiParis: () => `${AN}-12-09` } });
  assert.equal(enCours.pieces.texte, 'provisoires, jusqu’à fin novembre');
  const comparaison = { erreurs: [], points: [], fec: { conforme: false, manque: 'SIREN absent' }, comparaison: {
    fec: { document: 'FEC du cabinet', resume: { egaux: 50, expliques: 2, aExpliquer: 1 }, lignes: [{ compte: '606100', lib: 'EAU', nous: 100, cabinet: 0, ecart: 100, etat: 'a_expliquer' }, { compte: '164100', lib: 'EMPRUNT', nous: 0, cabinet: 500, ecart: -500, etat: 'explique', raison: 'capital pas dans le registre' }] },
    liasse: { sansDocument: true, message: 'Pas de liasse du cabinet à comparer', lignes: [], resume: {} }, d2042: { resume: { egaux: 3, expliques: 0, aExpliquer: 0 }, lignes: [] } } };
  const h = vue({ id: 'lmnp' }, { annee: AN, _bilan: { ...b, _comparaison: comparaison } }, ui);
  assert.match(h, /Documents de l’année<\/span><small[^>]*>définitives/); // D107 (K1) : un seul bloc, sous-titre des pièces gardé
  assert.match(h, /href="\/api\/compta-etat\?s=lmnp&amp;an=2040&amp;vue=piece&amp;doc=dossier" download>Télécharger/);
  // D107 (K1) : aucun lien ni téléchargement perdu : chaque pièce et chaque page du parcours ont leur bouton
  for (const x of b.pieces.liens) assert.ok(h.includes(`href="${x.lien.replace(/&/g, '&amp;')}" download>Télécharger`), x.id);
  for (const x of b.documents.docs) assert.ok(h.includes(`data-lien="${x.lien.replace(/&/g, '&amp;')}">Ouvrir`), x.titre);
  const bloc = h.slice(h.indexOf('Documents de l’année'), h.indexOf('<details class="bc-plus bc-pad"><summary>Sources', h.indexOf('Documents de l’année')));
  assert.doesNotMatch(bloc, /2033-C|39 C|2031 bis|5NA|5NY|Plan B|Générée par|dotation|Mon QG/, 'D107 (K1) : titres et sous-titres sans jargon');
  assert.match(bloc, /<div class="t">Liasse fiscale \(2031 et 2033\)<\/div>[\s\S]*?>Ouvrir<\/button><a class="bc-nt" href="[^"]*doc=liasse" download>Télécharger/, 'même document : une ligne, deux actions');
  assert.match(bloc, /<div class="t">Mode d’emploi sans l’appli<\/div>/); assert.match(bloc, /<div class="t">Amortissements par appartement<\/div>/);
  assert.match(h, /<li>FEC : 50 égaux, 2 expliqués, 1 à expliquer<\/li>/);
  assert.match(h, /<li>Liasse : pas de document du cabinet<\/li>/);
  assert.match(h, /<details class="bc-plus"><summary>Sources<\/summary><div class="bc-tab">/); // D106 (B10) assert.match(h, /capital pas dans le registre/); assert.match(h, /bc-av">à expliquer/);
  assert.doesNotMatch(h, /pas encore édité/);
  for (const li of h.match(/<li>[^<]*<\/li>/g) || []) assert.ok(li.replace(/<\/?li>/g, '').split(/\s+/).length <= 10, li);
  // D106 (B6) : comparaison en cours = message court, en fin de page (après les simulations)
  const enAttente = vue({ id: 'lmnp' }, { annee: AN, _bilan: b }, ui);
  assert.match(enAttente, /Comparaison en cours, quelques secondes/); assert.ok(enAttente.indexOf('Comparaison avec le cabinet') > enAttente.indexOf('<span class="t">Simulations</span>'));
});

// Relecture du lot D66 (G1, M1, M4) : liasse comparée en CENTIMES (affichée en euros), 2042 en euros ; comptes non tenus
// « non comparé » à part ; grand livre du cabinet comparé ; chaque puce mesurée (10 mots au plus).
test('G1 : ligne de liasse en centimes affichée en euros (−9 804 € / −9 873 € → écart 69 €) ; 2042 en euros ; non comparés à part', () => {
  const c = { erreurs: [], points: [], fec: { conforme: true }, comparaison: {
    fec: { document: 'FEC', resume: { egaux: 50, expliques: 1, aExpliquer: 0, nonCompares: 2 }, lignes: [{ compte: '164100', lib: 'EMPRUNT', nous: 0, cabinet: 500000, ecart: -500000, etat: 'non_compare', raison: 'non comparé (non tenu par le registre) : capital' }] },
    grandlivre: { document: 'Grand livre après modifs', resume: { egaux: 40, expliques: 2, aExpliquer: 1, nonCompares: 3 }, lignes: [{ compte: '606100', lib: 'EAU', nous: 100, cabinet: 0, ecart: 100, etat: 'a_expliquer' }] },
    liasse: { document: 'Liasse 2025 corrigée', resume: { egaux: 10, expliques: 0, aExpliquer: 1 }, lignes: [{ case: 'b.310', nous: -980400, cabinet: -987300, ecart: 6900, etat: 'a_expliquer', raison: 'x' }] },
    d2042: { resume: { egaux: 2, expliques: 0, aExpliquer: 1 }, lignes: [{ case: '5GF', nous: 8377, declare: 8254, ecart: 123, etat: 'a_expliquer' }] } } };
  const h = vue.pieces({ texte: 'définitives', liens: [{ id: 'fec', titre: 'FEC', format: 'x', lien: '/x' }] }, c, ui);
  const ligne = (/** @type {string} */ cle) => (h.split('<tr>').find((x) => x.includes(`<td>${cle}`)) || '');
  assert.match(ligne('b.310'), /<td>-9 804,00 €<\/td><td>-9 873,00 €<\/td><td class="bc-rouge">69,00 €<\/td>/); // inventé
  assert.match(ligne('5GF'), /<td>8 377,00 €<\/td><td>8 254,00 €<\/td><td class="bc-rouge">123,00 €<\/td>/, '2042 en euros, pas divisée par 100'); // inventé
  assert.match(ligne('164100'), /5 000,00 €/); assert.match(ligne('164100'), /non comparé/); assert.doesNotMatch(ligne('164100'), /bc-rouge|à expliquer/);
  assert.match(h, /<li>FEC : 50 égaux, 1 expliqués, 2 non comparés<\/li>/);
  assert.match(h, /<li>Grand livre : 1 à expliquer<details/, 'trop long : le reste replié');
  assert.match(h, /Grand livre après modifs/);
  for (const li of h.match(/<li>[^<]*/g) || []) assert.ok(ui.mots(li.slice(4)) <= 10, li);
});

// D74 (Franck 09/12/2026 : « je ne vois pas le bilan ni la déclaration … on a ceux de Fideliance, il faut les ajouter »)
test('D74 : année close : documents définitifs du cabinet listés avec Pièces de l’année (liasse et bilan corrigés, déclaration corrective) ; année ouverte : rien', async () => {
  const { documentsCabinet } = await import('../api/_compta_bilan.js');
  const lmnp = { plaquettesCorrigees: { 2025: { fichier: 'D/2026-12-02 - Comptes annuels et liasse.pdf', luLe: '2026-12-09' } } };
  const perso = { annee2025: { cases2042: { source: 'déclaration déposée', corrective: { source: 'Déclaration corrective du 30/11/2026, impots.gouv' } } } };
  const lus = [];
  const d = await documentsCabinet(2025, { close: true, lmnp, perso, lien: async (c) => { lus.push(c); return 'https://onedrive/x'; } });
  assert.equal(d.length, 2);
  assert.match(d[0].titre, /Bilan et liasse 2025 du cabinet/); assert.equal(d[0].lien, 'https://onedrive/x'); assert.deepEqual(lus, ['D/2026-12-02 - Comptes annuels et liasse.pdf']);
  assert.match(d[1].titre, /Déclaration de revenus 2025/); assert.equal(d[1].lien, null); assert.match(d[1].format, /pas de lien/); assert.match(d[1].source, /impots\.gouv/);
  assert.deepEqual(await documentsCabinet(2026, { close: false, lmnp, perso, lien: async () => 'x' }), []);
  const sansLien = await documentsCabinet(2025, { close: true, lmnp, perso, lien: async () => null });
  assert.equal(sansLien[0].lien, null); assert.match(sansLien[0].format, /introuvable dans OneDrive/);
});

test('D74 : Pièces de l’année montre les documents du cabinet (lien ou « où le trouver »)', () => {
  const h = vue.pieces({ texte: '', liens: [{ titre: 'FEC', lien: '/x', format: 'txt' }], cabinet: [
    { titre: 'Bilan et liasse 2025 du cabinet (version corrigée)', lien: 'https://onedrive/x', format: 'PDF, OneDrive : a.pdf' },
    { titre: 'Déclaration de revenus 2025 (corrective)', lien: null, format: 'PDF dans l’espace particulier impots.gouv (lecture seule)' }] }, null, ui);
  assert.match(h, /<div class="t">Bilan et liasse 2025 du cabinet \(version corrigée\)<\/div>[\s\S]*?<a class="bc-nt" href="https:\/\/onedrive\/x" target="_blank" rel="noopener">Ouvrir<\/a>/); // D107 (K1)
  assert.match(h, /<div class="t">Déclaration de revenus 2025 \(corrective\)<\/div><div class="s">PDF dans l’espace particulier impots\.gouv \(lecture seule\) · du cabinet<\/div><\/div><\/div>/, 'sans lien : où le trouver, aucun bouton');
  assert.match(h, /du cabinet/);
  assert.doesNotMatch(vue.pieces({ texte: '', liens: [] }, null, ui), /du cabinet/);
});

// D106 (audit « ce qui manque pour 9 », B4, B5, B9, B12) : mots des étapes, pièces, loyers sans relevé, résultat imposable
test('D106 : statut LMP dit en mots simples, 2042 sans numéros de case quand bloquée ; loyers sans relevé = une phrase et un bouton', () => {
  const l = etapesBilan({ an: AN, auj: PENDANT, papiers: papiersOk, ch: chOk({ feuille: { signable: false, raisons: ['contrôle rouge : LMP impossible à exclure (autres revenus inconnus)'] } }), signature: 'non signée' });
  assert.equal(par(l, 'liasse').detail, 'Bloqué : le cabinet doit confirmer si tu es loueur professionnel ou non.');
  assert.equal(par(l, '2042cpro').detail, 'En attente de la liasse (étape 4). À ce jour : bénéfice 1 234,00 €, déficit 0,00 €.');
  assert.match(par(l, 'amortissements').detail, /^Amortissements de l’année calculés à ce jour/);
  const lignes = [{ bien: 'Bien A', plateforme: 'Airbnb', registre: 85000, etat: 'non vérifié', raison: `récapitulatif pas encore rangé (nom attendu : « ${AN} - Airbnb - Historique des versements », dossier de l’appartement)` }];
  const b = { an: AN, etapes: l.map((e) => ({ ...e })), statut: { statut: 'à vérifier' }, loyers: { lignes, ecarts: 0 },
    pieces: { texte: '', liens: [{ id: 'fec', titre: 'FEC (fichier des écritures)', format: 'texte tabulé', lien: '/a' }, { id: 'grandlivre', titre: 'Grand livre', format: 'CSV', lien: '/b' }] }, _comparaison: { comparaison: {} } };
  const h = vue.parcours(b, ui);
  assert.match(h, /Aucun relevé de plateforme déposé : comparaison impossible pour l’instant\.<\/div><button type="button" class="pill bc-bt" data-action="deposer"><svg[^>]*>[\s\S]*?<\/svg>Déposer un relevé/); // D109 (M7) : même bouton que « Déposer un document »
  assert.doesNotMatch(h, /non vérifié|Récapitulatif|<th>Écart<\/th>/); assert.match(h, /<th>Loyers notés, après commissions<\/th>/);
  assert.match(h, /data-bc-aller="bc-statut">Voir le statut à vérifier/, 'étape 4 bloquée par le statut');
  assert.match(h, /<button type="button" class="pill bc-bt" disabled>Voir la 2042 C PRO/, 'étape 5 grisée tant qu’elle est bloquée');
  assert.match(h, /en cours jusqu’au 31\/12/, 'B3');
  assert.match(h, /Fichier des écritures pour l’administration \(FEC\)<\/div><div class="s"><\/div>/); assert.match(h, /Grand livre<\/div><div class="s">Écritures classées par compte · tableur/); assert.doesNotMatch(h, /CSV|texte tabulé/);
  const r = vue({ id: 'lmnp' }, { annee: AN, _photo: { an: AN, fiscal: { imposable: 0, ardFin: 2382938, deficitsFin: 2166200 } }, _bilan: b }, ui);
  assert.equal((r.match(/Résultat imposable/g) || []).length, 1, 'B12 : le titre seul, plus d’étiquette répétée');
  assert.match(r, /class="cf-2 bc-reports"><div><div class="s">Amortissements reportés sur les années suivantes<\/div><div class="bc-petit">23 829,38 €<\/div><\/div><div><div class="s">Déficits reportés<\/div><div class="bc-petit">21 662,00 €/); // inventé
});

// D108 (6e passage de forme, L6 à L8) : étapes 4 et 5 en mots simples (sigle entre parenthèses) ; comparaison avec le cabinet :
// SIREN expliqué avec un bouton « Réglages » (même lien que le menu) et « Déposer un document » (même action que « Ajouter un papier »),
// puces gardées à 10 mots au plus ; amortissements : « Dernière année », la règle du déficit dans « Comment c'est calculé ».
test('D108 (L6 à L8) : titres des étapes 4 et 5, gestes de la comparaison, en-têtes des plans d’amortissement', () => {
  const c = { erreurs: [], points: [], fec: { conforme: false }, comparaison: {
    fec: { sansDocument: true, lignes: [], resume: {} }, liasse: { sansDocument: true, lignes: [], resume: {} }, d2042: { sansDocument: true, lignes: [], resume: {} } } };
  const h = vue.pieces({ texte: 'définitives', liens: [{ id: 'fec', titre: 'FEC', format: 'x', lien: '/x' }] }, c, ui);
  assert.match(h, /<div class="bc-geste"><span class="s">Fichier des écritures : ajoute ton numéro SIREN \(identifiant de l’activité\) dans les réglages<\/span><a class="pill bc-bt" href="\/reglages-compta">Réglages<\/a><\/div>/);
  assert.match(h, /<div class="bc-geste"><span class="s">Aucun document du cabinet pour cette année : comparaison quand il les remettra<\/span><button type="button" class="pill bc-bt" data-action="deposer">[\s\S]*?Déposer un document<\/button><\/div>/);
  const menu = require('node:fs').readFileSync(new URL('../public/compta.js', import.meta.url), 'utf8');
  assert.match(menu, /<a class="regl" href="\/reglages-compta">\$\{ui\.GEAR\}Réglages<\/a>/, 'même lien que « Réglages » du menu');
  assert.match(menu, /act === 'deposer'/, 'même action que « Ajouter un papier »');
  for (const li of h.match(/<li>[^<]*/g) || []) assert.ok(ui.mots(li.slice(4)) <= 10, li);
  const b = { an: AN, etapes: [], amortissements: { ouverture: null, lignes: [{ nom: 'Bien A', dotation: 100, deduite: 100, reportDebut: 0, reportFin: 0 }], total: { dotation: 100, deduite: 100, reportDebut: 0, reportFin: 0 }, resteAAmortir: 1000 },
    plans: { au: `${AN - 1}-12-31`, lignes: [{ nom: 'Bien A', terrain: 1, valeur: 2, cumul: 3, vnc: 4, finMobilier: AN + 5, fin: AN + 20, lien: '/p.pdf' }], erreurs: [] } };
  const v = vue({ id: 'lmnp' }, { annee: AN, _bilan: b }, ui);
  assert.match(v, /<th>Fin d’amortissement du mobilier<\/th><th>Fin d’amortissement du bien<\/th>/); assert.doesNotMatch(v, /calculée\)|Dernière année/); // D109 (M5)
  assert.match(v, /Amortissements par appartement<\/span><small[^>]*><\/small>/, 'plus de phrase en sous-titre');
  const bloc = v.slice(v.indexOf('Amortissements par appartement'), v.indexOf('Plan d’amortissement par appartement'));
  assert.match(bloc, /<details class="bc-plus bc-pad"><summary>Comment c’est calculé<\/summary><div class="bc-src">Les amortissements ne peuvent jamais créer de déficit/);
});

// D109 (7e passage de forme, M5 à M7) : plan d'amortissement replié (titre et sous-titre visibles) ; « Déduit cette année » ;
// « Fichiers pour le cabinet » replié à la fin de « Documents de l'année » ; plus de « Tableau d'avancement » ; étape 6 bloquée en mots simples.
test('D109 (M5) : plan d’amortissement replié par défaut, titre et sous-titre visibles ; « Déduit cette année »', () => {
  const b = { an: AN, etapes: [], amortissements: { ouverture: null, lignes: [{ nom: 'Bien A', dotation: 100, deduite: 100, reportDebut: 0, reportFin: 0 }], total: { dotation: 100, deduite: 100, reportDebut: 0, reportFin: 0 }, resteAAmortir: 1000 },
    plans: { au: `${AN - 1}-12-31`, lignes: [{ nom: 'Bien A', terrain: 1, valeur: 2, cumul: 3, vnc: 4, finMobilier: AN + 5, fin: AN + 20, lien: '/p.pdf' }], erreurs: [] } };
  const v = vue({ id: 'lmnp' }, { annee: AN, _bilan: b }, ui);
  assert.match(v, /<details class="bc-plus bc-plan"><summary class="h"><span>Plan d’amortissement par appartement<\/span><small style="font-size:13px;font-weight:600;color:#4B5563">tableau du cabinet au 31\/12\/2039<\/small><\/summary><div class="card bc-tab"><table>/);
  const plan = v.slice(v.indexOf('<details class="bc-plus bc-plan">'));
  assert.match(plan, /Télécharger<\/a><\/td><\/tr><\/tbody><\/table>[\s\S]*?<\/details><\/div><\/details>/, 'tableau, note et calcul dans le bloc replié');
  assert.doesNotMatch(v, /bc-plan"? open/);
  assert.match(v, /<th>Amortissement de l’année<\/th><th>Déduit cette année<\/th>/); assert.doesNotMatch(v, /<th>Déduit<\/th>/);
  // chiffres inchangés
  assert.match(v, /<td>Bien A<\/td><td><span class="bc-av">à fournir<\/span><\/td><td>1,00 €<\/td><td>1,00 €<\/td>/); assert.match(plan, /<td>0,01 €<\/td><td>0,02 €<\/td><td>0,03 €<\/td><td>0,04 €<\/td><td>2045<\/td><td>2060<\/td>/);
  const vide = vue({ id: 'lmnp' }, { annee: AN, _bilan: { ...b, plans: null } }, ui);
  assert.match(vide, /<details class="bc-plus bc-plan"><summary class="h"><span>Plan d’amortissement par appartement<\/span><small[^>]*><\/small><\/summary><div class="card pad"><div class="s">À vérifier : tableau des amortissements du cabinet absent/);
});
test('D109 (M6) : « Tableau d’avancement » retiré (page /suivi ouverte depuis Mes comptes) ; FEC, grand livre, balance, dossier dans « Fichiers pour le cabinet »', () => {
  const d = documentsBilan(AN, {});
  assert.ok(!d.docs.some((x) => x.lien === '/suivi' || /Tableau d’avancement/.test(x.titre)));
  assert.match(require('node:fs').readFileSync(new URL('../public/comptes.js', import.meta.url), 'utf8'), /href="\/suivi">Voir le tableau d’avancement/, 'lien encore atteignable');
  const liens = ['fec', 'grandlivre', 'balance', 'liasse', 'amortissements', '2042', 'dossier'].map((id) => ({ id, titre: id, format: 'PDF', lien: `/t/${id}` }));
  const b = { an: AN, etapes: [], documents: d, pieces: { texte: 'provisoires', liens }, _comparaison: { comparaison: {} } };
  const h = vue.parcours(b, ui);
  const bloc = h.slice(h.indexOf('Documents de l’année'), h.indexOf('Comparaison avec le cabinet') > 0 ? h.indexOf('Comparaison avec le cabinet') : undefined);
  const f = bloc.slice(bloc.indexOf('<details class="bc-plus bc-pad bc-fichiers"><summary>Fichiers pour le cabinet</summary>'));
  const fich = f.slice(0, f.indexOf('</details>'));
  assert.ok(bloc.includes('bc-fichiers') && !f.slice(fich.length).includes('<div class="row bc-doc"'), 'sous-bloc à la fin du bloc, après toutes les lignes');
  for (const [t, id] of [['Fichier des écritures pour l’administration \\(FEC\\)', 'fec'], ['Grand livre', 'grandlivre'], ['Balance des comptes', 'balance'], ['Dossier complet de l’année', 'dossier']]) {
    assert.match(fich, new RegExp(`<div class="t">${t}</div>[\\s\\S]*?<a class="bc-nt" href="/t/${id}" download>Télécharger</a>`), id);
  }
  const hors = bloc.replace(fich, '');
  for (const id of ['liasse', 'amortissements', '2042']) assert.match(hors, new RegExp(`href="/t/${id}" download>Télécharger`), `${id} reste sur sa ligne`);
  for (const id of ['fec', 'grandlivre', 'balance', 'dossier']) assert.doesNotMatch(hors, new RegExp(`/t/${id}"`), `${id} seulement dans le sous-bloc`);
  assert.equal((h.match(/download>Télécharger/g) || []).length, 7, 'rien perdu');
  assert.doesNotMatch(h, /<details class="bc-plus bc-pad bc-fichiers"[^>]* open/);
  assert.doesNotMatch(vue.parcours({ ...b, pieces: { texte: '', liens: [liens[3]] } }, ui), /Fichiers pour le cabinet/, 'rien à regrouper : pas de sous-bloc vide');
});
test('D109 (M7) : étape 6 bloquée = « Bloqué tant que les étapes 4 et 5 le sont. »', () => {
  const l = etapesBilan({ an: AN, auj: PENDANT, papiers: papiersOk, ch: chOk({ feuille: { signable: false, raisons: ['contrôle rouge : LMP impossible à exclure (autres revenus inconnus)'] } }), signature: 'non signée' });
  assert.equal(par(l, 'depot').etat, ETATS.bloque); assert.equal(par(l, 'depot').detail, 'Bloqué tant que les étapes 4 et 5 le sont.');
});

// Lot 49-3 : les deux onglets de /compta montrent les papiers du même état (celui de l'Accueil), et les introuvables sont dits.
test('49-3 : étape « Papiers complets » : introuvables dits sans changer l’état de l’étape', async () => {
  const { etapePapiers } = await import('../api/_compta_bilan.js');
  const avec = (n, x = {}) => etapePapiers({ ...papiersOk, ...x, total: { ...papiersOk.total, introuvable: n } });
  assert.equal(avec(2).etat, ETATS.fait); assert.match(avec(2).detail, /aucune dépense sans papier ; 2 introuvables, déjà tranchés\.$/);
  assert.match(avec(1).detail, / ; 1 introuvable, déjà tranché\.$/);
  assert.equal(avec(0).detail, avec(undefined).detail); assert.doesNotMatch(avec(0).detail, /introuvable/);
  const doublon = avec(2, { doublons: [{ statut: 'doublon possible' }] });
  assert.equal(doublon.etat, ETATS.aFaire); assert.equal(doublon.detail, '1 papier peut-être en double ; 2 introuvables, déjà tranchés.');
  const close = avec(3, { banque: null, annee_close: 'tout fourni' });
  assert.equal(close.etat, ETATS.aVerifier); assert.match(close.detail, /Année close.* ; 3 introuvables, plus demandés\.$/);
  const panne = avec(2, { erreurs_lecture: ['dossier non lu'] });
  assert.equal(panne.etat, ETATS.aVerifier); assert.match(panne.detail, /Lecture incomplète/); assert.doesNotMatch(panne.detail, /introuvable/);
  assert.deepEqual(par(etapesBilan({ an: AN, auj: APRES, papiers: { ...papiersOk, total: { ...papiersOk.total, introuvable: 2 } }, ch: chOk() }), 'papiers'), avec(2), 'une seule fonction');
});

test('49-3 : /api/compta-etat?s=lmnp porte l’étape de son propre état ; société : aucun champ ajouté ; erreur : rien', async () => {
  const { OUTILS } = await import('../api/_outils_notes.js'), { opComptaEtat } = await import('../api/_compta_etat.js'), { etapePapiers } = await import('../api/_compta_bilan.js');
  const { SOCIETES_TENUES } = await import('../api/_config.js');
  const deux = ['etat_lmnp', 'etat_gestion'].map((n) => OUTILS.find((o) => o.name === n)), avant = deux.map((o) => o.run);
  const lire = async (s) => { let r = null; await opComptaEtat({ url: `/api/compta-etat?s=${s}` }, {}, { send: (_r, statut, corps) => { r = { statut, corps }; }, guard: () => true }); return r; };
  try {
    const etat = { ...papiersOk, annee: AN, depuisCache: true };
    for (const o of deux) o.run = async () => ({ ...etat });
    assert.deepEqual((await lire('lmnp')).corps.etape_papiers, etapePapiers(etat));
    assert.equal('etape_papiers' in (await lire(SOCIETES_TENUES[0].id)).corps, false);
    deux[0].run = async () => ({ erreur: 'panne' });
    assert.equal('etape_papiers' in (await lire('lmnp')).corps, false);
  } finally { deux.forEach((o, i) => { o.run = avant[i]; }); }
});

test('49-3 : le bilan affiche l’étape papiers de l’état de la page ; autre année, année définitive, champ absent ou mal formé : étape du serveur', () => {
  const vieux = { id: 'papiers', titre: 'Papiers complets', etat: 'à faire', detail: 'ANCIEN', source: 's' }, neuf = { ...vieux, detail: 'NEUF' };
  const b = { an: AN, etapes: [vieux, { id: 'depot', titre: 'Dépôt', etat: 'fait', detail: 'AUTRE', source: 's' }] };
  const voir = (d, x = {}) => vue({ id: 'lmnp' }, { annee: AN, _photo: { an: AN }, ...d, _bilan: { ...b, ...x } }, ui);
  const h = voir({ etape_papiers: neuf });
  assert.match(h, /NEUF/); assert.doesNotMatch(h, /ANCIEN/); assert.match(h, /AUTRE/); assert.equal(b.etapes[0], vieux, 'réponse du serveur pas modifiée');
  for (const [d, x] of [[{}, {}], [{ etape_papiers: neuf, annee: AN - 1 }, {}], [{ etape_papiers: neuf }, { definitif: true }], [{ etape_papiers: { id: 'papiers' } }, {}]]) {
    const v = voir(d, x); assert.match(v, /ANCIEN/); assert.doesNotMatch(v, /NEUF/);
  }
});
