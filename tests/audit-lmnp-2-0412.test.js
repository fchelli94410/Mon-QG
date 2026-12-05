// Audit LMNP n° 2 du 04/12/2026 : un test de non-régression par point corrigé (aucun réseau réel : fetch remplacé).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const L = await import('../api/_lmnp.js');
const { calculerChiffres, liasseLMNP, ligneLiasse, dateRegistre, isoRegistre, dotationAchat } = L;
const { provisionsRededuites, doublonsCharges, deuxiemeMoteur, doubleAmortissement, recetteDeuxBiens } = await import('../api/_controles.js');

const vide = { charges: [], recettes: [], amortissements: [], reports: [] };
const chiffres = (o) => calculerChiffres({ ...vide, an: 2026, ...o });
const loyer = (Montant, Date = '2026-09') => ({ Bien: 'Le Havre', Date, Montant, 'Compté': 'Oui', Objet: 'Loyers' });

test('G1 : « À amortir (5 ans) » donne 5 ans même quand la remarque est remplie', () => {
  const base = { Bien: 'Le Havre', Date: '2026-01-01', 'Catégorie': 'Équipement', Fournisseur: 'Darty', Objet: 'Lave-linge', 'Montant TTC': 1000, 'Déductible': 1000, Traitement: 'À amortir (5 ans)' };
  for (const Remarque of ['', 'Facture Darty n°123']) {
    const ch = chiffres({ charges: [{ ...base, Remarque }] });
    assert.equal(ch.acquisitions[0].duree, 5, Remarque);
    assert.equal(ch.acquisitions[0].dotation, 20000, Remarque);
  }
  assert.equal(dotationAchat(100000, '2026-01-01', 'garantie 2 ans', 2026, '', 'À amortir (sur 4 ans)').duree, 4);
  assert.equal(dotationAchat(100000, '2026-01-01', '', 2026, 3, 'À amortir (5 ans)').duree, 3, 'la colonne Durée passe avant');
});

// fetch factice : registre de test, onglets « en panne » (503 / exception / 404) selon le cas
const REG = JSON.parse(fs.readFileSync(new URL('./registre-2026.json', import.meta.url), 'utf8'));
function fauxFetch(panne) {
  const appels = { n: 0 };
  globalThis.fetch = async (url) => {
    const u = decodeURIComponent(String(url));
    const m = /worksheets\('([^']+)'\)\/usedRange/.exec(u);
    const rep = (status, body) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
    if (m) appels.n++;
    if (m && panne[m[1]] === 'exception') throw new Error('réseau coupé');
    if (m && panne[m[1]]) return rep(panne[m[1]], {});
    if (m && REG[m[1]]) return rep(200, { values: REG[m[1]] });
    return rep(404, {});
  };
  return appels;
}

test('G2 / F2 : un onglet illisible (503, exception, absent) n\'est jamais un onglet vide : erreur, liasse bloquée, pas de cache', async () => {
  const fetchAvant = globalThis.fetch;
  try {
    const appels = fauxFetch({ Reports: 'exception', Immobilisations: 404, Amortissements: 503 });
    const d = await L.chiffresLMNP('jeton-factice', { an: 2026, frais: true });
    assert.ok(!d.absent);
    for (const o of ['Reports', 'Immobilisations', 'Amortissements']) assert.ok(d.erreurs.some((e) => e.includes(`« ${o} »`)), o);
    assert.equal(d.liasse, null, 'liasse bloquée');
    assert.equal(d.liasseBloquee.length, 3);
    assert.equal(d.autocontrole.ok, false);
    const avant = appels.n;
    await L.chiffresLMNP('jeton-factice', { an: 2026 }); // sans « frais » : relu, rien n'a été gardé en cache
    assert.ok(appels.n > avant, 'pas de cache après un onglet illisible');
    // un onglet présent mais vide reste [] sans erreur
    fauxFetch({});
    REG.__sauve = REG.Reports; REG.Reports = [['Nature', 'Montant', 'Remarque']];
    const ok = await L.chiffresLMNP('jeton-factice', { an: 2026, frais: true });
    REG.Reports = REG.__sauve; delete REG.__sauve;
    assert.ok(ok.liasse && !ok.liasseBloquee);
    assert.ok(!ok.erreurs.some((e) => /Onglet/.test(e)));
  } finally { globalThis.fetch = fetchAvant; L.oublierCaches(); }
  assert.deepEqual(doubleAmortissement(null), []);
});

test('G3 : sans colonne « Montant {an} » ni « Montant », pas de colonne d\'une autre année : erreur', () => {
  const amortissements = [{ Bien: 'Courbevoie', Composant: 'Agencements', 'Montant 2026': 7460, Remarque: '' }];
  const ch = calculerChiffres({ ...vide, amortissements, an: 2027 });
  assert.equal(ch.total.amort, 0);
  assert.match(ch.erreurs.join(' '), /pas de colonne « Montant 2027 »/);
  assert.equal(deuxiemeMoteur({ amortissements, an: 2027 }, ch).amortissements, 0);
  const a2 = [{ Bien: 'Le Havre', Composant: 'Bâti', 'Montant 2025': 1400, 'Montant 2026': 1365 }];
  assert.equal(calculerChiffres({ ...vide, amortissements: a2, an: 2027 }).total.amort, 0);
  assert.equal(calculerChiffres({ ...vide, amortissements: a2, an: 2026 }).total.amort, 136500);
  assert.equal(calculerChiffres({ ...vide, amortissements: [{ Bien: 'Le Havre', Composant: 'Bâti', Montant: 1365 }], an: 2027 }).total.amort, 136500);
  assert.equal(doubleAmortissement([...a2, ...a2], 2027).length, 0);
  assert.equal(doubleAmortissement([...a2, ...a2], 2026).length, 1);
});

test('G4 : une ligne Reports sans « déficit » ni « amortissement » est une erreur, jamais écartée', () => {
  for (const Nature of ['ARD (art. 39 C)', 'Report à nouveau 39 C', 'Perte reportable 2022']) {
    const ch = chiffres({ recettes: [loyer(5000)], reports: [{ Nature, Montant: 3000 }] });
    assert.deepEqual(ch.erreurs, [`Reports ligne 2 : nature inconnue « ${Nature} » (« Déficits antérieurs (AAAA) » ou « Amortissements reportés »)`]);
  }
  assert.deepEqual(chiffres({ recettes: [loyer(5000)], reports: [{ Nature: 'Amortissements reportés', Montant: 3000 }] }).erreurs, []);
});

test('G5 : 2033-C, valeur de début illisible ou catégorie inconnue = erreur (jamais 0 ni Constructions)', () => {
  const ch = chiffres({});
  const li = liasseLMNP(ch, { immobilisations: [
    { 'Catégorie': 'Constructions', 'Valeur brute début': '417.598', 'Amortissements début': '56 514 euros' },
    { 'Catégorie': 'Matériel informatique', 'Valeur brute début': 1500, 'Amortissements début': 300 },
    { 'Catégorie': 'mobilier', 'Valeur brute début': 100, 'Amortissements début': 20 }
  ] });
  assert.equal(li.erreurs.length, 2);
  assert.match(li.erreurs[0], /Immobilisations ligne 2 : valeur illisible/);
  assert.match(li.erreurs[1], /Immobilisations ligne 3 : catégorie inconnue « Matériel informatique »/);
  assert.equal(li.c.lignes.find((x) => x.nom === 'Constructions').brutDebut, 0);
  assert.equal(li.c.lignes.find((x) => x.nom === 'Mobilier').brutDebut, 10000);
  assert.ok(li.controles.some((c) => !c.ok));
});

test('M1 : provision N-1 repérée avec « charge » en minuscules et Déductible vide (= TTC)', () => {
  const prov = [{ fournisseur: 'Fideliance', montant: 1032, compte: '408100' }];
  const ligne = { Date: '2026-01-15', Bien: 'Le Havre', 'Catégorie': 'Gestion', Fournisseur: 'Fideliance', Objet: 'Honoraires bilan 2025', 'Montant TTC': 1032 };
  for (const c of [{ ...ligne, 'Déductible': 1032, Traitement: 'Charge' }, { ...ligne, 'Déductible': 1032, Traitement: 'charge' }, { ...ligne, 'Déductible': '', Traitement: 'Charge' }]) {
    assert.equal(chiffres({ charges: [c] }).total.charges, 103200);
    assert.equal(provisionsRededuites(prov, [c]).length, 1, JSON.stringify(c));
  }
});

test('M2 : dates Excel (nombre de série) lues par les contrôles', () => {
  const c = (Date) => ({ Date, Bien: 'Arles', 'Catégorie': 'Entretien', Fournisseur: 'Ménage Pro', Objet: 'Ménage', 'Montant TTC': 80, 'Déductible': 80, Traitement: 'Charge' });
  assert.equal(doublonsCharges([c(46037), c(46039)]).length, 1);
  assert.equal(doublonsCharges([c(46037), c(46096)]).length, 0);
  const prov = [{ fournisseur: 'Ménage Pro', montant: 80, compte: '408100' }];
  const p = provisionsRededuites(prov, [c(46037), c(46096)]);
  assert.equal(p.length, 1); assert.equal(p[0].periode, '2026');
  const r = (Bien, Date) => ({ Bien, Date, Source: 'Airbnb', Montant: 300, 'Compté': 'Oui' });
  assert.equal(recetteDeuxBiens([r('Arles', 46037), r('Le Havre', '2026-01-20')]).length, 1);
});

test('M4 : un déficit de N-10 non utilisé sort du « restant à reporter » (2033-D 870), montré en perdus', () => {
  const reports = [{ Nature: 'Déficits antérieurs (2016)', Montant: 5000 }, { Nature: 'Déficits antérieurs (2020)', Montant: 2000 }];
  const ch = chiffres({ recettes: [loyer(1000)], reports });
  assert.deepEqual(ch.fiscal.deficitsParAn.fin, [{ an: 2020, montant: 200000 }]);
  assert.equal(ch.fiscal.reportsFin.deficits, 200000);
  assert.equal(ch.fiscal.deficitsPerdus, 400000);
  const li = liasseLMNP(ch);
  assert.deepEqual([li.d[982], li.d[983], li.d[870], li.d.perdus], [700000, 100000, 200000, 400000]);
  assert.ok(li.controles.every((c) => c.ok));
  assert.ok(li.points.some((p) => /perdus/.test(p)));
});

test('F1 : ligne de liasse, taxes seulement en tête de l\'objet, catégorie « Intérêts » → 294', () => {
  assert.equal(ligneLiasse('Gestion', 'Honoraires Fideliance liasse et déclaration impôts 2025'), 242);
  assert.equal(ligneLiasse('Commissions', 'Commission Booking (dont taxe de séjour)'), 242);
  assert.equal(ligneLiasse('Internet', 'Box internet, toutes taxes comprises'), 242);
  assert.equal(ligneLiasse('Intérêts', 'Échéances prêt LCL 2026'), 294);
  assert.equal(ligneLiasse('Divers', 'Taxe foncière 2026'), 244);
  assert.equal(ligneLiasse('Divers', 'CFE 2026'), 244);
  assert.equal(ligneLiasse('Intérêts', 'Intérêts de retard'), 242);
});

test('Registre 2025 : date « 2025 » (année seule) et « 2025-Q4 » / « 2025-T4 » acceptées dans l\'exercice', () => {
  assert.deepEqual(dateRegistre('2025'), { an: 2025, mois: null, jour: null });
  assert.deepEqual(dateRegistre(2025), { an: 2025, mois: null, jour: null });
  assert.deepEqual(dateRegistre('2025-Q4'), { an: 2025, mois: 12, jour: 31, trimestre: 4 });
  assert.deepEqual(dateRegistre('2025-T1'), { an: 2025, mois: 3, jour: 31, trimestre: 1 });
  assert.equal(dateRegistre('2025-Q5'), null);
  assert.equal(isoRegistre(dateRegistre('2025')), '2025');
  const c = (Date, Fournisseur) => ({ Date, Bien: 'Arles', 'Catégorie': 'Entretien', Fournisseur, Objet: 'Ménage', 'Montant TTC': 80, 'Déductible': 80, Traitement: 'Charge' });
  const ch = calculerChiffres({ ...vide, an: 2025, charges: [c('2025', 'A'), c('2025-Q4', 'B'), c('2025-10', 'C'), c(2025, 'D')], recettes: [{ Bien: 'Arles', Date: '2025', Montant: 500, 'Compté': 'Oui', Objet: 'Loyers' }] });
  assert.deepEqual(ch.erreurs, []);
  assert.equal(ch.total.charges, 32000); assert.equal(ch.total.recettes, 50000);
  const autre = calculerChiffres({ ...vide, an: 2025, charges: [c('2024', 'A'), c('2024-Q4', 'B')] });
  assert.equal(autre.erreurs.length, 2);
  assert.match(dotationAchat(100000, '2026', '', 2026).erreur, /sans mois/);
});

test('réel 2025 : une ligne Exclu datée de l\'année suivante (achat 2026 gardé pour trace) n\'est pas une erreur', async () => {
  const { calculerChiffres } = await import('../api/_lmnp.js');
  const base = { Date: '2026-01-21', Bien: 'Arles', Catégorie: 'Équipement', Fournisseur: 'Boulanger', Objet: 'Lave-linge', Montant: '578', 'Déductible': '0', Remarque: 'achat 2026' };
  const ex = calculerChiffres({ an: 2025, charges: [{ ...base, Traitement: 'Exclu' }], recettes: [], amortissements: [], reports: [] });
  assert.ok(!(ex.erreurs || []).some((e) => /hors de l'année/.test(e)), JSON.stringify(ex.erreurs));
  const ch = calculerChiffres({ an: 2025, charges: [{ ...base, Traitement: 'Charge', 'Déductible': '578' }], recettes: [], amortissements: [], reports: [] });
  assert.ok((ch.erreurs || []).some((e) => /hors de l'année/.test(e)));
});
