// Lot P10 perso (14/12/2026) : forme d'après la note v4 (audit-forme-perso/note-v4.md) et règle de fond D132 (avis refait à
// l'identique par l'appli = plus « à relire »). Écrit avant le code (D65). Chaque nombre est lu dans d (état de gestion, photo) ;
// rien n'est additionné ni deviné à l'écran (D72). Données inventées, sans montant de Franck (T13).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { impotsNonLus } from '../api/_chiffres_connus.js';
import { etatPerso, avisRefaitEgal, impotBareme, ANNEE_CLOSE } from '../api/_perso.js';
import { etapesPerso } from '../api/_compta_bilan_perso.js';
const require = createRequire(import.meta.url);
const src = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
const charger = () => {
  for (const f of ['compta-ui.js', 'compta-agenda.js', 'compta-papiers.js', 'compta-accueil.js', 'compta-bilan.js', 'compta-comptable.js']) require(`../public/${f}`);
  return { V: globalThis.ComptaVues, ui: globalThis.ComptaUI };
};
const ENT = { id: 'perso', type: 'foyer' };
const D = '03 - Finances personnelles/31 - Impôts/Déclarations et avis IR';
const recus8 = [1, 2, 3, 4, 5, 6].map((m) => ({ document: 'Relevé', nomEcran: 'Relevé de compte', periode: `2026-0${m}` })).concat([{ document: 'Avis', nomEcran: 'Avis d’impôt', periode: '2026' }, { document: 'Attestation', periode: '2026' }]);
const ouvert = (extra = {}) => ({
  total: { ok: 8, manque: 0, a_verifier: 0, a_classer: 0 }, recus: recus8, banque: {},
  _annees: [{ an: 2025, close: true }, { an: 2026, close: false }],
  _photo: { type: 'foyer', an: 2026, close: false, agenda: 'ok', rdv: [], calendrier: [], anneeCloturee: 2025, anneeEstimee: 2026 },
  ...extra
});

test('P10-1 (R14) : pastille « À jour au » : sa place est gardée pendant la lecture (même hauteur d’en-tête sur chaque onglet)', () => {
  charger();
  require('../public/compta.js');
  const page = globalThis.ComptaPage;
  const E = [{ id: 'perso', nom: 'Perso', type: 'foyer' }];
  for (const o of [0, 1, 2, 3, 4]) {
    const sans = page(E, 'perso', o, ouvert(), 2026, false);
    assert.match(sans, /<div class="aj"><span class="aj-p aj-att"/, `onglet ${o} : place gardée avant la réponse`);
    const avec = page(E, 'perso', o, ouvert({ _fraicheur: { aJourAu: '2026-12-13T19:51:00Z', retards: 0, groupes: [] } }), 2026, false);
    assert.match(avec, /À jour au 13\/12 à 20 h 51/, `onglet ${o} : pastille lue`);
    assert.doesNotMatch(avec, /aj-att/);
  }
  assert.match(page(E, 'perso', 1, null, 2026, false), /aj-att/, 'pendant la lecture de l’état aussi');
  assert.match(src('compta.css'), /\.aj-att\{/);
});

test('P10-2 (R13, R15, R12) : Résultats année close : bandeau « Année 2025 close » au-dessus de la carte ; année en cours : aucun', () => {
  const { V, ui } = charger();
  const R = { statut: 'lu', lignes: [{ libelle: 'Revenus', montant: 100 }], revenuImposable: 100, source: 'déclaration' };
  const clos = V.bilan(ENT, { _photo: { type: 'foyer', an: 2025, close: true, resultats: R, impot: { an: 2025, statut: 'lu', montant: 10, source: 'avis', aVerifier: [], ps: { statut: 'aVerifier', montant: null } } } }, ui);
  assert.match(clos, /^<div class="card pad" style="margin-bottom:12px"><span class="tagg">Année 2025 close<\/span><div class="s" style="margin-top:6px">Déclaration déposée et avis d’impôt lu\.<\/div><\/div>/);
  const enCours = V.bilan(ENT, { _photo: { type: 'foyer', an: 2026, close: false, resultats: { ...R, statut: 'estime' } } }, ui);
  assert.doesNotMatch(enCours, /Année 2026 close/);
  assert.match(clos, /<details class="cf-det" style="margin-top:14px"><summary class="s">Sources/, 'R15 : même blanc au-dessus de « Sources »');
  assert.match(readFileSync(new URL('../api/_compta_resultats_perso.js', import.meta.url), 'utf8'), /precision: 'case 1GB'/);
});

test('P10-3 (P16, P18, P20) : Papiers année en cours : carte des papiers attendus reçus, même source que 2025 (total.ok, recus)', () => {
  const { V, ui } = charger();
  const h = V.papiers(ENT, ouvert(), ui);
  assert.match(h, /<b[^>]*>8<\/b><div class="t">papiers attendus reçus<\/div>/);
  assert.doesNotMatch(h, /catalogue de l’année attendait/, 'P18 : plus de sous-ligne « catalogue »');
  const lignes = h.match(/class="row" data-action="pieces"/g) || [];
  assert.equal(lignes.length, 3, '3 types de papiers lus dans recus');
  assert.match(h, /Relevé de compte<\/div><div class="s">6 papiers<\/div>/);
  assert.match(h, /Avis d’impôt<\/div><div class="s">nom du fichier non transmis<\/div>/, 'P20 : « 1 papier » pas répété ; D134 : même forme de sous-ligne pour toutes les lignes');
  // source absente : « incomplet », rien calculé
  const sans = V.papiers(ENT, ouvert({ total: { manque: 0 }, recus: undefined }), ui);
  assert.match(sans, /<b[^>]*>incomplet<\/b><div class="t">papiers attendus reçus<\/div>/);
  // liste et nombre en désaccord : nombre seul, pas de liste (jamais une liste qui contredit le nombre)
  const ecart = V.papiers(ENT, ouvert({ recus: recus8.slice(0, 3) }), ui);
  assert.match(ecart, /<b[^>]*>8<\/b>/);
  assert.equal((ecart.match(/class="row" data-action="pieces"/g) || []).length, 0);
  // P17 : « trancher » dit une fois
  assert.doesNotMatch(src('compta-papiers.js'), /'pro ou perso, pas encore tranchées'/);
  // année close : même carte, sans sous-ligne « catalogue » non plus
  const clos = V.papiers(ENT, { ...ouvert(), _photo: { type: 'foyer', an: 2025, close: true } }, ui);
  assert.match(clos, /Année 2025 close/);
  assert.doesNotMatch(clos, /catalogue de l’année attendait/);
});

test('P10-4 (B17, B18) : Bilan perso : étape « plus tard » = bouton nettement inactif avec infobulle ; feuille de contrôle : « Ouvrir » inactif', () => {
  const { V, ui } = charger();
  const etapes = etapesPerso({ an: 2026, cfg: { annee2025: { avis: { impot: 10 } }, annee2026: {} }, e: {}, auj: '2026-12-14' });
  const p = { type: 'foyer', an: 2026, close: false, anneeCloturee: 2025, anneeEstimee: 2026 };
  const h = V.comptable(ENT, { _photo: p, annee: 2026, _bilan: { an: 2026, etapes } }, ui);
  const off = h.match(/<button type="button" class="pill bc-bt bc-off" disabled aria-disabled="true" title="[^"]+">[^<]+<\/button>/g) || [];
  assert.ok(off.length >= 3, h);
  assert.doesNotMatch(h, /dashed #C9CCD3/, 'plus de 2e style de bouton à l’air actif');
  assert.match(h, /<button type="button" class="pill bc-bt" data-onglet="1">Voir les revenus<\/button>/, 'étape 2 : la page s’ouvre déjà, bouton actif');
  assert.match(h, /Feuille de contrôle 2026<\/div><div class="s">après le 31\/12\/2026<\/div><\/div><span class="bc-acts"><button type="button" class="bc-nt bc-off" disabled aria-disabled="true" title="après le 31\/12\/2026">Ouvrir<\/button>/);
  assert.match(src('compta.css'), /\.bc-off\{[^}]*cursor:not-allowed/);
});

test('P10-5 (G10, B19) : Agenda 2025 : un seul lien vers 2026 (le bouton) ; Bilan 2025 étape 6 en mots simples', () => {
  const js = src('compta-agenda.js');
  assert.match(js, /· suivi dans l’agenda \$\{ui\.esc\(cour\)\}` : ''\}<\/div>/);
  assert.doesNotMatch(readFileSync(new URL('../api/_compta_bilan_perso.js', import.meta.url), 'utf8'), /recalcul égal\./);
  assert.match(readFileSync(new URL('../api/_compta_bilan_perso.js', import.meta.url), 'utf8'), /impôt recalculé sans écart/);
});

test('P10-6 (D132 relu, règle de Franck du 09/12 11 h) : l’appli ne sort de « à relire » que les chiffres qu’elle refait sans écart ; avance, acomptes, remboursement, RFR y restent', () => {
  // Données inventées (T13) : 1GB 30 000, déduction 3 000, 4BA 100, 6DE 200 → revenu imposable 26 900
  const R = 26900, egal = impotBareme(R).net;
  const f = [{ nom: `${ANNEE_CLOSE + 1} - Avis impot sur revenus ${ANNEE_CLOSE}.pdf`, dossier: D }, { nom: `Declaration revenus ${ANNEE_CLOSE}.pdf`, dossier: D }];
  const revenus = [{ libelle: 'Revenus de gérant (case 1GB)', montant: 30000 }, { libelle: 'Déduction de 10 %', montant: -3000 }, { libelle: 'Revenus fonciers nets', montant: 100 }, { libelle: 'CSG déductible', montant: -200 }];
  const base = { revenus, revenuImposable: R, cases2042: { cases: { '1GB': 30000, '4BA': 100, '6DE': 200 } } };
  const an = (avis) => ({ [`annee${ANNEE_CLOSE}`]: { ...base, avis } });
  // avance et acomptes présents, non prouvés : l'avis ET la déclaration restent à relire, avec ce qui reste dit
  const l = impotsNonLus(f, an({ impot: egal, acomptes: 1200, avance: 500, rembourse: 300, rfr: 27000 }));
  assert.equal(l.length, 2, 'avance, acomptes, remboursement, RFR non prouvés : l’année reste à relire');
  assert.match(l[0].raison, /reste : Acomptes, Montant de votre avance, Montant remboursé, Revenu fiscal de référence\)$/);
  assert.doesNotMatch(l[0].raison, /1GB|Déduction|fonciers|CSG|Impôt sur le revenu net/, 'les chiffres refaits sans écart sortent de la liste');
  // seuls les chiffres refaits : plus rien à relire
  assert.deepEqual(impotsNonLus(f, an({ impot: egal })), [], 'tous les chiffres refaits sans écart : rien à relire');
  // un chiffre refait mais lu autrement que la déclaration (CSG lue 201) : reste à relire
  const autre = { [`annee${ANNEE_CLOSE}`]: { ...base, revenus: revenus.map((x) => (/CSG/.test(x.libelle) ? { ...x, montant: -201 } : x)), avis: { impot: egal } } };
  assert.match(impotsNonLus(f, autre)[0].raison, /reste : CSG déductible\)$/);
  // écart d'impôt ou cases absentes : rien n'est refait, tout reste à relire (raison d'avant, sans « reste »)
  assert.equal(impotsNonLus(f, an({ impot: egal + 1 }))[0].raison, 'chiffres non vérifiés : à relire avec l’empreinte de la pièce');
  assert.equal(impotsNonLus(f, { [`annee${ANNEE_CLOSE}`]: { revenus, revenuImposable: R, avis: { impot: egal } } }).length, 2, 'sans les cases de la déclaration : pas de rejeu');
  // une autre année n'est jamais refaite par l'appli (le barème lu est celui de l'année close) : reste à relire
  const f2 = [{ nom: `Declaration revenus ${ANNEE_CLOSE - 1}.pdf`, dossier: D }];
  assert.equal(impotsNonLus(f2, { [`annee${ANNEE_CLOSE - 1}`]: { ...base, avis: { impot: egal } } }).length, 1);
  // même source que anClos.controleOk (Bilan étape 6, carte d'impôt) : D72
  assert.equal(etatPerso().anClos.controleOk, avisRefaitEgal());
  assert.equal(avisRefaitEgal({ revenuImposable: R, avis: { impot: egal } }), true);
  assert.equal(avisRefaitEgal({ revenuImposable: R }), false);
});

test('P10-7 (D132 relu, MOYEN + MINEUR) : étape 6 dit d’où part le recalcul ; bandeau du Bilan clos : « avis corrigé attendu » lu dans les étapes', () => {
  const b = readFileSync(new URL('../api/_compta_bilan_perso.js', import.meta.url), 'utf8');
  assert.match(b, /impôt recalculé depuis le revenu imposable de l’avis \(barème\), égal à l’avis/);
  assert.doesNotMatch(b, /depuis les cases de la déclaration : égal à l’avis/, 'controleOk ne part pas des cases');
  const { V, ui } = charger();
  const et = (id, etat) => ({ id, titre: id, etat, detail: 'x', source: 's' });
  const avec = V.comptable.parcoursPerso({ an: 2025, definitif: true, etapes: [et('avis', 'fait'), et('rectification', 'attendu')] }, ui, 2025, { anneeCloturee: 2025 });
  assert.match(avec, /Déclaration déposée et avis d’impôt lu · avis corrigé attendu\. Toute correction/);
  const sans = V.comptable.parcoursPerso({ an: 2025, definitif: true, etapes: [et('avis', 'fait'), et('rectification', 'sans objet')] }, ui, 2025, { anneeCloturee: 2025 });
  assert.match(sans, /Déclaration déposée et avis d’impôt lu\. Toute correction/);
});
