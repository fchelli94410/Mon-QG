// Audit 6 du 04/12/2026 : failles prouvées (scripts p3_impot, p6_reglees, p7_regime) corrigées par famille.
//  G1. Écran « L'impôt » (et Déclaration, Chiffres, carte Mes comptes) : ch.erreurs ou autocontrôle KO = bandeau rouge
//      « ne pas déclarer », jamais « tu ne paieras aucun impôt » en vert ni pastille « Contrôles 13/13 justes » verte.
//  G2. projeter appelait fiscalite sans l'année : la règle des 10 ans des déficits était ignorée dans la projection.
//      Désormais mêmes paramètres que le moteur principal (test de comparaison projection / moteur).
//  M3. Points réglés : « RÉGLÉ 26/12 » sans année n'est jamais dans le futur ; « 12/2025 » (mois/année) n'est jamais une date.
//  M4. Régime de dépôt : CA vide/null/[] = erreur ; 2033-E sans arrondi avant prorata ; plafonds 2025 du réel simplifié
//      alignés sur le BOFiP (BOI-BAREME-000044 : 840 000 € / 254 000 € pour 2023-2025, 945 000 € / 286 000 € dès 2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const { calculerChiffres, projeter } = await import('../api/_lmnp.js');
const { entreesDepuisFiches, dateReglee } = await import('../api/_reglees.js');
const { regimeDepot, exige2033E } = await import('../api/_regime.js');
const { FISCALITE } = await import('../api/_config.js');

const an = 2026;
const recettes = [
  { Bien: 'Le Havre', Date: '2026-03-01', Source: 'Airbnb', Objet: 'mars', Montant: 9000, 'Compté': 'Oui' },
  { Bien: 'Le Havre', Date: '2026-04-01', Source: 'Airbnb', Objet: 'avril', Montant: '12 OOO,00', 'Compté': 'Oui' }, // lettres O
];
const reports = [{ Nature: 'Déficits antérieurs (2016)', Montant: 50000 }, { Nature: 'Déficits antérieurs (2020)', Montant: 1000 }];
const zeros = (ch) => Object.fromEntries(ch.biens.map((b) => [b.nom, { recettes: 0, charges: 0 }]));

test('G1 : la réponse Impôt porte les erreurs du moteur et n\'est pas fiable', () => {
  const ch = calculerChiffres({ charges: [], recettes, amortissements: [], reports, an });
  assert.ok(ch.erreurs.length > 0);
  const p = projeter(ch, { tmi: 30, plus: zeros(ch) });
  assert.deepEqual(p.erreurs, ch.erreurs);
  assert.equal(p.fiable, false);
  // autocontrôle KO sans erreur de ligne : pas fiable non plus
  const propre = calculerChiffres({ charges: [], recettes: [recettes[0]], amortissements: [], reports, an });
  assert.equal(projeter(propre, { plus: zeros(propre) }).fiable, true);
  assert.equal(projeter({ ...propre, autocontrole: { ok: false, anomalies: [{ code: 'x', detail: 'écart' }] } }, { plus: zeros(propre) }).fiable, false);
  // la route vue=impot renvoie tout projeter (erreurs, autocontrole, fiable compris)
  const home = fs.readFileSync(new URL('../api/home.js', import.meta.url), 'utf8');
  assert.match(home, /\.\.\.projeter\(ch, \{ tmi: q\.get\('tmi'\), plus \}\)/);
});

// Les fonctions d'écran de public/lmnp.js, évaluées seules (pas de navigateur)
const front = fs.readFileSync(new URL('../public/lmnp.js', import.meta.url), 'utf8');
const bloc = front.slice(front.indexOf('  const nonFiable'), front.indexOf("  // Avertissement : reports de l'année passée"));
const { nonFiable, bandeauNePasDeclarer } = new Function('esc', bloc + 'return { nonFiable, bandeauNePasDeclarer };')((x) => String(x));

test('G1 : bandeau rouge « ne pas déclarer » dès qu\'il y a une erreur ou un autocontrôle KO', () => {
  assert.equal(bandeauNePasDeclarer({ erreurs: [], autocontrole: { ok: true, anomalies: [] } }), '');
  assert.match(bandeauNePasDeclarer({ erreurs: ['Recettes ligne 3 : montant illisible'] }), /Ne pas déclarer[\s\S]*Recettes ligne 3/);
  assert.match(bandeauNePasDeclarer({ erreurs: [], autocontrole: { ok: false, anomalies: [{ code: 'ecart', detail: 'écart de 1 €' }] } }), /écart de 1 €/);
  assert.equal(nonFiable({ erreurs: [] }), false);
});

test('G1 (famille) : Impôt, Déclaration, Chiffres et Tout portent le bandeau ; plus de vert ni de pastille verte si erreur', () => {
  const corps = (nom) => front.slice(front.indexOf(`function ${nom}(`), front.indexOf('\n  }\n', front.indexOf(`function ${nom}(`)));
  for (const v of ['vueImpot', 'vueDeclaration', 'vueChiffres', 'vueTout']) assert.match(corps(v), /bandeauNePasDeclarer\(c\)/, v);
  assert.match(corps('vueImpot'), /\$\{ko\s*\n?\s*\? `<b style="color:#c0392b">Calcul non fiable/);
  assert.match(corps('vueDeclaration'), /toutJuste = nbOk === L\.controles\.length && !nonFiable\(c\)/);
  assert.doesNotMatch(corps('vueDeclaration'), /pastille \$\{nbOk === L\.controles\.length \? 'ok'/);
  const comptes = fs.readFileSync(new URL('../public/comptes.js', import.meta.url), 'utf8');
  assert.match(comptes, /Registre en erreur', 'ne pas déclarer'/);
});

test('G2 : la projection applique la règle des 10 ans comme le moteur principal', () => {
  const ch = calculerChiffres({ charges: [], recettes: [recettes[0]], amortissements: [], reports, an });
  assert.equal(ch.an, an);
  const p = projeter(ch, { plus: zeros(ch) }); // rien de plus d'ici le 31/12 : même résultat que le moteur
  assert.deepEqual(p.fiscal, ch.fiscal);
  assert.equal(p.fiscal.deficitsPerdus, 50000 * 100 - 9000 * 100); // 2016 (N-10) : le reste est perdu fin 2026
  assert.throws(() => projeter({ ...ch, an: undefined }, { plus: zeros(ch) }), /année/);
});

test('M3 : date d\'une ligne RÉGLÉ jamais future, jamais impossible', () => {
  const fiches = [{ titre: 'Outils LMNP', fiche: { ou: 'RÉGLÉ 26/12 : écart 1 243,56 € corrigé', histo: ['RÉGLÉ : provision 12/2025 de 2 345,67 € annulée'] } }]; // inventé
  const e = entreesDepuisFiches(fiches, { annee: 2026, aujourdhui: '2026-12-04' });
  assert.deepEqual(e.map((x) => x.date), ['2025-12-26']);
  assert.equal(dateReglee('RÉGLÉ 03/12 : 2 500 €', 2026, '2026-12-04'), '2026-12-03');
  assert.equal(dateReglee('RÉGLÉ 26/12/2026 : 2 500 €', 2026, '2026-12-04'), '2026-12-26'); // année écrite : gardée
  assert.equal(dateReglee('provision 12/2025', 2026, '2026-12-04'), null);
  assert.equal(dateReglee('RÉGLÉ 31/02', 2026, '2026-12-04'), null);
  assert.equal(dateReglee('RÉGLÉ 45/13', 2026, '2026-12-04'), null);
});

test('M4 : régime de dépôt et 2033-E', () => {
  for (const v of ['', null, '   ', [], false, undefined, {}]) assert.throws(() => regimeDepot(v, 'services', 2026), /invalide/, JSON.stringify(v));
  for (const v of ['', null, []]) assert.throws(() => exige2033E(v), /invalide/);
  assert.equal(regimeDepot('96 126', 'meuble_tourisme_non_classe', 2025).statut, 'simplifie');
  assert.equal(exige2033E(76250.4, 6), true); // 152 500,80 € sur 12 mois
  assert.equal(exige2033E(76250, 6), false);
  assert.equal(regimeDepot(286000.4, 'services', 2026).statut, 'depasse');
  // plafonds BOFiP : 2025 = 840 000 / 254 000 ; 2026 = 945 000 / 286 000 ; meublé classé = vente, non classé = services
  const P = FISCALITE.regimeSimplifie.plafonds;
  assert.deepEqual([P.vente[2025], P.services[2025], P.vente[2026], P.services[2026]], [840000, 254000, 945000, 286000]);
  for (const a of ['2025', '2026']) {
    assert.equal(P.meuble_tourisme_classe[a], P.vente[a]);
    assert.equal(P.meuble_tourisme_non_classe[a], P.services[a]);
  }
  assert.equal(regimeDepot(270000, 'services', 2025).statut, 'depasse');
  assert.match(FISCALITE.regimeSimplifie.source, /BOI-BAREME-000044/);
});
