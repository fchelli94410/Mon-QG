// État des lieux de la 1re page Location meublée (D53, demande de Franck du 09/12/2026) : appartements, bilan, échéances.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { photo } from '../api/_compta_etat.js';
import { testVraisLmnp } from './aide-reglages-prives.js';
const require = createRequire(import.meta.url);
require('../public/compta-ui.js');
require('../public/compta-accueil.js');
require('../public/compta-agenda.js');
require('../public/compta-bilan.js'); // DC40 : l'accueil reprend le bloc phare de Résultats
const ui = globalThis.ComptaUI;
const accueil = globalThis.ComptaVues.accueil;

const d = {
  annee: 2026, calcule_le: '2026-12-09T11:00:00Z',
  total: { ok: 232, manque: 14 },
  manquants: [{ document: 'Relevé SG', limite: '2026-02-08' }, { document: 'Relevé bunq', limite: '2099-12-20' }],
  banque: { parStatut: { 'à justifier': 90 }, comptesManquants: [{ compte: 'A' }, { compte: 'B' }], etat: 'contrôle impossible' }
};
const photoOk = { an: 2026, close: false, lu_le: '2026-12-09T11:01:00Z', agenda: 'ok',
  biens: [{ nom: 'Courbevoie', recettes: 1234500, charges: 234567, amort: 100000 }, { nom: 'Le Havre', recettes: 10000, charges: 50000, amort: 0 }],
  rdv: [{ titre: 'Banque', debut: '2099-12-11T09:00:00', journee: false, lieu: null }, { titre: 'Passé', debut: '2000-01-01T09:00:00', journee: false }] };

test('accueil (D55, D61) : argent qui reste en chiffre principal, résultat imposable en second ; détail dans Résultats', () => {
  const cashflow = { an: 2026, dernierMoisClos: 11, total: { loyers: 1244500, depenses: 284567, pret: 500000, impots: 10000, reste: 449933, complet: true }, biens: [], mois: [], manques: [], sources: [] };
  const p = { ...photoOk, total: { recettes: 1244500, charges: 284567, avantAmort: 959933, amort: 100000, resultatComptable: 859933 }, fiscal: { amortDeduit: 100000, ardUtilise: 0, defUtilise: 0, imposable: 859933, ardFin: 0 }, cashflow };
  const h = accueil({ id: 'lmnp' }, { ...d, _photo: p }, ui);
  const e = (n) => ui.eur(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  assert.match(h, /Année 2026/); assert.doesNotMatch(h, /Année close/);
  assert.match(h, /En un coup d’œil/); assert.doesNotMatch(h, /Location meublée 2026/); // D103 : titre dans l’en-tête de page, plus en double
  assert.match(h, new RegExp('cf-gros" style="color:#2E9E62">\\+' + e(4499.33)));
  assert.match(h, /de janvier à fin novembre 2026/);
  // DC40 / DC42 : à gauche le bloc phare de Résultats (4 composantes), à droite le résultat comptable du registre
  assert.match(h, /Prêts \(mensualités complètes\)/); assert.match(h, /Résultat comptable<\/div><div class="s">[^<]*<\/div><div class="cf-gros" style="color:#2E9E62">\+/);
  assert.ok(h.indexOf('Ce que la location meublée rapporte vraiment') < h.indexOf('Résultat comptable'), 'argent réel à gauche, comptable à droite');
  assert.doesNotMatch(h, /Bilan 2026/, 'bilan synthétique seulement pour une année close');
  assert.match(h, new RegExp('cf-fiscal">Résultat imposable \\(registre\\) : \\+' + e(8599.33)));
  assert.ok(h.indexOf('cf-gros') < h.indexOf('Résultat imposable'), 'le résultat fiscal vient en second');
  assert.doesNotMatch(h, /Courbevoie/); assert.match(h, /Voir le détail par appartement/); assert.match(h, /2 appartements · onglet Résultats/);
  assert.match(h, /data-onglet="1"/); // D60 : Résultats = 2e onglet
  assert.doesNotMatch(h, /Déclaration 2026/);
  require('../public/compta-bilan.js');
  const r = globalThis.ComptaVues.bilan({ id: 'lmnp' }, { ...d, _photo: { ...p, cashflow: { ...cashflow, biens: [{ nom: 'Courbevoie', loyers: 1234500, depenses: 0, pret: 0, impots: 0, reste: 1234500, complet: true, prets: [], manques: [] }] } } }, ui);
  assert.match(r, /Chaque appartement/); assert.match(r, new RegExp(e(12345)));
  const inc = accueil({ id: 'lmnp' }, { ...d, _photo: { ...p, cashflow: { ...cashflow, total: { ...cashflow.total, complet: false } } } }, ui);
  assert.match(inc, new RegExp('cf-gros" style="color:#2E9E62">\\+' + e(4499.33) + '.*provisoire')); assert.doesNotMatch(inc, /incomplet/i); // D79 ; D106 (R3) : vert ou rouge même provisoire
  const sansRes = accueil({ id: 'lmnp' }, { ...d, _photo: photoOk }, ui);
  assert.match(sansRes, /Résultat comptable<\/div><div class="s">[^<]*<\/div><div class="cf-gros" style="color:#9CA3AF">—<\/div><div class="s">à vérifier/); // DC42 : registre non lu, jamais un faux 0
  assert.match(sansRes, /calcul non reçu/); assert.doesNotMatch(sansRes, /incomplet/i);
});

test('état des lieux : bilan (reçus, manquants, à justifier) et échéances (retard, à venir, rendez-vous)', () => {
  const h = accueil({ id: 'lmnp' }, { ...d, _photo: photoOk }, ui);
  assert.match(h, /232 papiers reçus · 14 manquants/); assert.match(h, /class="sbar-lg"><span><b style="background:#2E9E62"><\/b>reçus 232/); // D106 (A2) : barre avec légende
  assert.doesNotMatch(h, /%/, 'aucun pourcentage calculé');
  assert.match(h, /90 dépenses à justifier/);
  assert.match(h, /Relevés manquants sur 2 comptes/);
  assert.match(h, /1 échéance dépassée/);
  assert.match(h, /20\/12\/2099/); // 21/12/2026 : date fixe 2026-12-20 passée (test à retardement) → 2099
  assert.match(h, /Banque/); assert.match(h, /à 9 h/); // D115 (A9)
  assert.doesNotMatch(h, /Passé/, 'rendez-vous passé retiré');
  // D107 (K9) : la ligne rendez-vous a la même flèche › et le même lien vers l'Agenda que les autres échéances
  assert.match(h, /<div class="row" data-onglet="3"><span class="ti"[^>]*>[\s\S]*?<div class="t">Banque<\/div><div class="s">[^<]*à 9 h<\/div><\/div><svg/);
});

test('année close : chiffres figés, rectification par V6 ; agenda non lu et registre en erreur = incomplet', () => {
  const h = accueil({ id: 'lmnp' }, { ...d, annee: 2025, _photo: { an: 2025, close: true, agenda: 'erreur', biensErreur: 'Connexion OneDrive indisponible' } }, ui);
  assert.match(h, /Année 2025/); assert.match(h, /Année close · chiffres finalisés/); assert.match(h, /rectification avec son motif/);
  assert.match(h, /Préparation du bilan 2025/); assert.doesNotMatch(h, /déposé/); assert.doesNotMatch(h, /Ajouter un (papier|justificatif)/);
  assert.match(h, /Registre pas encore lu.*Connexion OneDrive indisponible/s); // D79
  assert.doesNotMatch(h, /Prochaines échéances|Agenda Outlook non lu/); // D102 (correction 9) : année close, plus d'échéance ici
  const o = accueil({ id: 'lmnp' }, { ...d, _photo: { an: 2026, agenda: 'erreur', biensErreur: 'x' } }, ui);
  assert.match(o, /Agenda Outlook non lu/); // année en cours : toujours dit
  const h2 = accueil({ id: 'lmnp' }, { ...d, _photo: { _enCours: true } }, ui);
  assert.match(h2, /Lecture du registre en cours/);
});

test('photo() : registre et agenda lus, copie gardée seulement si tout est lu', async () => {
  const gardes = [];
  const ce = { cleCopie: (...a) => a.join(':'), copieLue: async () => ({ copie: 'x' }), copieGardee: async (c, o) => gardes.push(o) };
  const chiffres = async () => ({ an: 2026, maj: 'm', registre: 'r', biens: [{ nom: 'X', recettes: 100, charges: 50, amort: 10, lignesCharges: [1] }], total: { recettes: 100, charges: 50, amort: 10 }, erreurs: [] });
  const rendezVous = async () => ({ agenda: 'ok', evenements: [{ titre: 'a', debut: '2099-12-10' }, { titre: 'b' }, { titre: 'vieux', debut: '2000-01-01T08:00:00' }] });
  const q = new URLSearchParams('an=2026');
  const o = await photo('lmnp', q, null, { ce, chiffres, rendezVous, at: 'jeton' });
  assert.deepEqual(o.biens, [{ nom: 'X', recettes: 100, charges: 50, amort: 10, resultatComptable: 40, lignes: [] }]); // DC42 : 100 − 50 − 10 ; D218 : lignes lues du registre (aucune ici)
  assert.equal(o.rdv.length, 1); assert.equal(o.close, false); assert.equal(gardes.length, 1);
  const o2 = await photo('lmnp', q, null, { ce, chiffres, rendezVous: async () => ({ agenda: 'absent', evenements: [] }), at: null });
  assert.equal(o2.biensErreur, 'Connexion OneDrive indisponible'); assert.equal(gardes.length, 1, 'erreur jamais gardée');
  assert.deepEqual(await photo('lmnp', new URLSearchParams('copie=1'), null, { ce }), { copie: 'x' });
});

test('photo() année close : copie gardée renvoyée sans relire ; copie refusée si une source manque', async () => {
  let lu = 0; const gardes = [];
  const ce = { cleCopie: (...a) => a.join(':'), copieLue: async () => ({ copie: '2026-01-02', biens: [], close: true, total: { avantAmort: 0 }, cashflow: { an: 2025, total: { familles: [] }, biens: [] }, cashflowComplet: true }), copieGardee: async (c, o) => gardes.push(o) };
  const o = await photo('lmnp', new URLSearchParams('an=2025'), null, { ce, closes: { 2025: 'x' }, chiffres: async () => { lu++; return {}; }, rendezVous: async () => ({ agenda: 'ok', evenements: [] }), at: 'j' });
  assert.equal(o.figee, true); assert.equal(o.close, true); assert.equal(lu, 0, 'année close jamais relue');
  const ce2 = { ...ce, copieLue: async () => ({ copieAbsente: true }) };
  const o2 = await photo('lmnp', new URLSearchParams('an=2026'), null, { ce: ce2, closes: {}, chiffres: async () => ({ an: 2026, biens: [], sourcesNonLues: ['FEC'], erreurs: [] }), rendezVous: async () => ({ agenda: 'ok', evenements: [] }), at: 'j' });
  assert.deepEqual(o2.sourcesNonLues, ['FEC']); assert.equal(gardes.length, 0, 'copie incomplète jamais gardée');
  const o3 = await photo('lmnp', new URLSearchParams('an=2025'), null, { ce: ce2, closes: { 2025: 'x' }, at: null, rendezVous: async () => ({ agenda: 'ok', evenements: [] }) });
  assert.equal(o3.close, true, 'année close connue même si OneDrive est en panne');
});

test('montant absent : jamais un faux 0', () => {
  const h = accueil({ id: 'lmnp' }, { ...d, _photo: { an: 2026, agenda: 'ok', biens: [{ nom: 'Y', recettes: null, charges: 5 }] } }, ui);
  assert.match(h, /cf-gros" style="color:#9CA3AF">—/); assert.match(h, /Calcul à relancer/); assert.doesNotMatch(h, /\+0,00 €/); // D79
});

test('photo() année close : une copie gardée avant la clôture n\'est pas figée ; rendez-vous toujours relus', async () => {
  let lu = 0;
  const ce = { cleCopie: (...a) => a.join(':'), copieLue: async () => ({ copie: '2025-06-01', biens: [] }), copieGardee: async () => {} };
  await photo('lmnp', new URLSearchParams('an=2025'), null, { ce, closes: { 2025: 'x' }, chiffres: async () => { lu++; return { an: 2025, biens: [], erreurs: [] }; }, rendezVous: async () => ({ agenda: 'ok', evenements: [] }), at: 'j' });
  assert.equal(lu, 1, 'copie sans close:true relue');
  const ce2 = { ...ce, copieLue: async () => ({ copie: '2026-01-02', biens: [], close: true, total: { avantAmort: 0 }, cashflow: { an: 2025 }, cashflowComplet: true, rdv: [{ titre: 'périmé' }] }) };
  const o = await photo('lmnp', new URLSearchParams('an=2025'), null, { ce: ce2, closes: { 2025: 'x' }, rendezVous: async () => ({ agenda: 'ok', evenements: [{ titre: 'neuf', debut: '2099-01-01' }] }), at: 'j' });
  assert.equal(o.rdv[0].titre, 'neuf');
});

test('copie en cours de relecture : jamais « Aucun rendez-vous » sans agenda relu', () => {
  const h = accueil({ id: 'lmnp' }, { ...d, _photo: { an: 2026, agenda: 'ok', copie: '2026-12-01', _enCours: true, biens: [], rdv: [] } }, ui);
  assert.doesNotMatch(h, /Aucun rendez-vous/); assert.match(h, /relecture de l’agenda/);
});

test('choix de l\'année (D54, D90) : années des réglages, la plus récente d\'abord, close marquée ; pastilles d\'exercice', async () => {
  const { anneesDe } = await import('../api/_compta_etat.js');
  assert.deepEqual(anneesDe(2025, 2026, { 2025: 'x' }), [{ an: 2026, close: false }, { an: 2025, close: true }]);
  assert.deepEqual(anneesDe(undefined, 2027, {}), [{ an: 2027, close: false }], 'réglage absent : année en cours seule');
  assert.deepEqual(anneesDe(2030, 2027, {}), [{ an: 2027, close: false }]);
  const h = accueil({ id: 'lmnp' }, { ...d, _annees: anneesDe(2025, 2026, { 2025: 1 }), _photo: photoOk }, ui);
  // D90 : pastilles d'exercice, plus de menu déroulant ; année en cours marquée, année close cochée, année ouverte sélectionnée
  assert.doesNotMatch(h, /<select/);
  assert.match(h, /class="exo on" data-an="2026" aria-selected="true"><span class="exo-p"><\/span><b>2026<\/b><span class="exo-e">en cours/);
  assert.match(h, /class="exo clos" data-an="2025" aria-selected="false"><span class="exo-i">✓<\/span><b>2025<\/b><span class="exo-e">close/);
  assert.ok(h.indexOf('data-an="2026"') < h.indexOf('data-an="2025"'), 'la plus récente d’abord');
});

test('année hors de la liste : titre simple, jamais un menu qui montre une autre année', async () => {
  const { anneesDe } = await import('../api/_compta_etat.js');
  const h = accueil({ id: 'lmnp' }, { ...d, annee: 2024, _annees: anneesDe(2025, 2026, {}), _photo: { ...photoOk, an: 2024 } }, ui);
  assert.doesNotMatch(h, /<select/); assert.match(h, /Année 2024/);
});

test('échéances (D57) : 3 prochaines seulement, retard d\'abord, puis par date ; le reste renvoie à l\'Agenda', () => {
  const dd = { ...d, manquants: [{ document: 'Vieux', limite: '2000-01-01' }, { document: 'A', limite: '2099-03-01' }, { document: 'B', limite: '2099-01-01' }, { document: 'C', limite: '2099-05-01' }] };
  const h = accueil({ id: 'lmnp' }, { ...dd, _photo: { ...photoOk, rdv: [{ titre: 'RDV', debut: '2099-02-01T10:00:00' }] } }, ui);
  const sect = h.slice(h.indexOf('Prochaines échéances'));
  assert.match(sect, /1 échéance dépassée[\s\S]*B[\s\S]*RDV/);
  assert.doesNotMatch(sect, />A</); assert.doesNotMatch(sect, />C</);
  assert.match(sect, /2 autres échéances dans l’agenda complet/);
});

test('calendrier (D58) : déclarations de l\'entité tirées du calendrier fiscal de l\'appli, faites retirées ; dans l\'agenda complet', async () => {
  const { calendrierDe } = await import('../api/_compta_etat.js');
  const config = { CALENDRIER: { echeances: [] }, PERSO: {}, SOCIETES_TENUES: [{ id: 'fci', court: 'FCI' }], PRENOM: 'P' };
  const calendrier = { echeances: () => ({ echeances: [{ date: '2099-05-04', quoi: 'Liasse', qui: ['LMNP'], etat: 'à venir', confirmee: false, source: 'CGI art. 175' }, { date: '2099-01-01', quoi: 'Fait', qui: ['LMNP'], etat: 'faite' }, { date: '2099-01-15', quoi: 'TVA', qui: ['FCI'], etat: 'à venir' }] }) };
  const r = await calendrierDe('lmnp', { config, calendrier, auj: '2098-01-01' });
  assert.deepEqual(r.calendrier.map((x) => x.quoi), ['Liasse']);
  assert.deepEqual((await calendrierDe('fci', { config, calendrier })).calendrier.map((x) => x.quoi), ['TVA']);
  require('../public/compta-agenda.js');
  const a = globalThis.ComptaVues.agenda({ id: 'lmnp' }, { ...d, _photo: { ...photoOk, calendrier: r.calendrier } }, ui);
  assert.match(a, /Toutes les échéances/); assert.match(a, /Liasse/); assert.match(a, /Source : CGI art\. 175/); assert.match(a, /· estimée/); // D115 (G6)
  const h = accueil({ id: 'lmnp' }, { ...d, _photo: { ...photoOk, calendrier: r.calendrier } }, ui);
  assert.match(h, /Tout voir/);
});

// Relecture du 09/12/2026 (G2, M3) : une copie d'année close n'est figée que si l'argent qui reste ET la comparaison N-1 sont lus
test('photo() année close : panne des relevés ou de l’année d’avant = jamais figée, relue la fois suivante ; panne N-1 dite', async () => {
  let garde = null, lus = 0;
  const ce = { cleCopie: (...a) => a.join('|'), copieLue: async () => (garde ? { ...garde, copie: '2026-12-09' } : { copieAbsente: true }), copieGardee: async (_c, o) => { garde = JSON.parse(JSON.stringify(o)); } };
  const chiffres = async () => { lus++; return { an: 2025, biens: [{ nom: 'X', recettes: 0, charges: 0, amort: 0, lignesRecettes: [], lignesCharges: [] }], total: { recettes: 0, charges: 0, avantAmort: 0, amort: 0 }, erreurs: [] }; };
  const configLmnp = { premiereAnnee: 2020, biens: [{ type: 'bien', nomCourt: 'X', prets: [] }] };
  const base = { ce, closes: { 2025: 'x' }, chiffres, configLmnp, rendezVous: async () => ({ agenda: 'ok', evenements: [] }), at: 'j', auj: '2026-12-09', calendrier: { echeances: () => ({ echeances: [] }) } };
  const q = new URLSearchParams('an=2025');
  // 1. relevés en panne
  const o1 = await photo('lmnp', q, null, { ...base, pointage: async () => { throw new Error('OneDrive 503'); }, chiffresN1: async () => ({ biens: [] }) });
  assert.equal(o1.cashflowComplet, false); assert.deepEqual(o1.cashflow.manques, ['Relevés pointés 2025 illisibles : relancer la lecture']);
  assert.match(o1.cashflow.alertes[0].detail, /OneDrive 503/, 'raison de la panne dans le détail replié');
  // 2. relevés lus, année d'avant en panne : dite, pas figée
  const o2 = await photo('lmnp', q, null, { ...base, pointage: async () => ({ lignes: [] }), chiffresN1: async () => { throw new Error('panne'); } });
  assert.equal(lus, 2, 'copie précédente pas figée : relue'); assert.notEqual(o2.figee, true);
  assert.match(o2.n1Erreur, /comparaison avec 2024 : lecture impossible \(panne\)/); assert.equal(o2.cashflowComplet, false);
  // 3. registre N-1 absent : dit aussi
  const o3 = await photo('lmnp', q, null, { ...base, pointage: async () => ({ lignes: [] }), chiffresN1: async () => null });
  assert.match(o3.n1Erreur, /registre 2024 non lu/); assert.equal(lus, 3);
  // 4. tout lu sans manque : gardée complète, puis figée sans relire
  // 2024 n'est pas close : chaque mois porte au moins une ligne de loyer (sinon « loyers pas encore saisis », lot D66 C1)
  const loyers24 = Array.from({ length: 12 }, (_, i) => ({ date: `2024-${String(i + 1).padStart(2, '0')}-02`, montant: 1, compte: true }));
  const o4 = await photo('lmnp', q, null, { ...base, pointage: async () => ({ lignes: [] }), chiffresN1: async () => ({ biens: [{ nom: 'X', lignesRecettes: loyers24, lignesCharges: [] }] }) });
  assert.equal(o4.cashflowComplet, true); assert.equal(lus, 4);
  const o5 = await photo('lmnp', q, null, { ...base, pointage: async () => { throw new Error('ne doit pas être relu'); } });
  assert.equal(o5.figee, true); assert.equal(lus, 4, 'année close complète : plus relue');
});

// Lot D66 (A3, Franck 09/12/2026) : année close = résultat fiscal définitif lu dans la liasse corrigée (config/lmnp.json › plaquettesCorrigees)
testVraisLmnp('A3 : année close : résultat fiscal définitif de la liasse corrigée (lu, avec sa source), copie figée comprise ; année ouverte : rien', async () => {
  const { fiscalDefinitif } = await import('../api/_compta_etat.js');
  const { LMNP } = await import('../api/_config.js');
  const f = await fiscalDefinitif(2025, {});
  assert.equal(f.fiscalDefinitif.resultat, LMNP.plaquettesCorrigees['2025'].resultatFiscal * 100);
  assert.match(f.fiscalDefinitif.source, /2026-12-02 - Comptes annuels et liasse fiscale.*lue le 2026-12-09/);
  assert.deepEqual(await fiscalDefinitif(2026, {}), {});
  const configLmnp = { plaquettesCorrigees: { 2025: { resultatFiscal: 0, fichier: 'liasse.pdf', luLe: '2026-12-09' } } };
  const ce = { cleCopie: (...a) => a.join('|'), copieLue: async () => ({ copie: '2026-12-01', biens: [], close: true, total: { avantAmort: 0 }, cashflow: { an: 2025, total: { familles: [] }, biens: [] }, cashflowComplet: true }), copieGardee: async () => {} };
  const o = await photo('lmnp', new URLSearchParams('an=2025'), null, { ce, closes: { 2025: 'x' }, configLmnp, rendezVous: async () => ({ agenda: 'ok', evenements: [] }), at: 'j', calendrier: { echeances: () => ({ echeances: [] }) } });
  assert.equal(o.figee, true); assert.equal(o.fiscalDefinitif.resultat, 0); assert.equal(o.fiscalDefinitif.source, 'liasse.pdf, lue le 2026-12-09');
  // accueil : chiffre définitif dit comme tel, source repliée
  const h = accueil({ id: 'lmnp' }, { ...d, annee: 2025, _photo: { an: 2025, close: true, agenda: 'ok', biens: [{ nom: 'X', recettes: 1, charges: 1 }], fiscal: { imposable: 99900 }, fiscalDefinitif: o.fiscalDefinitif,
    cashflow: { an: 2025, dernierMoisClos: 12, total: { loyers: 1, depenses: 0, pret: 0, impots: 0, reste: 1, complet: true }, alertes: [], doutes: [{ texte: 'X : lien du prêt à confirmer', detail: 'n° 1' }] } } }, ui);
  // DC40 : année close = bilan synthétique (résultat fiscal définitif lu, reports, lien vers les documents)
  assert.match(h, /Bilan 2025/); assert.match(h, /<b>Résultat fiscal définitif<\/b><\/div><div class="amt">0,00 €/); assert.doesNotMatch(h, /Résultat imposable \(registre\)/);
  assert.match(h, /Documents de l’année/); assert.match(h, /data-onglet="4"/);
  assert.doesNotMatch(h, /cf-gros" style="color:#6B7280">incomplet/, 'année close complète : jamais « incomplet »');
});

test('C2 accueil : année incomplète = « incomplet » et une puce par manque (10 mots au plus), sources non lues en puce', () => {
  const cashflow = { an: 2026, dernierMoisClos: 11, total: { loyers: 1, depenses: 0, pret: 0, impots: 0, reste: 1, complet: false }, alertes: [{ texte: 'Loyers de novembre à saisir au registre', detail: 'onglet Recettes' }], doutes: [] };
  const h = accueil({ id: 'lmnp' }, { ...d, _photo: { ...photoOk, cashflow, sourcesNonLues: ['FEC', 'X'], erreursRegistre: 2 } }, ui);
  assert.match(h, /<li>Loyers de novembre à saisir au registre<details/);
  assert.match(h, /<li>2 sources non lues : relancer la lecture<details/); assert.match(h, /<li>2 lignes illisibles au registre : à corriger<\/li>/);
});

// DC40 / DC42 (Franck, 09/12/2026) : bilan synthétique et résultat comptable d'une année close = cases LUES de la liasse corrigée
test('DC40/DC42 : fiscalDefinitif 2025 lit les cases 218, 242, 244, 294, 254, 310, 318 et les déficits reportables (jamais recalculés)', async () => {
  const { fiscalDefinitif } = await import('../api/_compta_etat.js');
  const { LMNP } = await import('../api/_config.js');
  const b = LMNP.plaquettesCorrigees['2025'].b, F = (await fiscalDefinitif(2025, {})).fiscalDefinitif;
  assert.equal(F.comptable.resultat, b['310'] * 100);
  assert.deepEqual(F.comptable.lignes.map((l) => [l.case, l.montant]), ['218', '242', '244', '294', '254'].map((c) => [c, b[c] * 100]));
  assert.equal(F.amortReportes, b['318'] * 100);
  const rep = LMNP.deficitsParOrigine['2025'].repartition;
  assert.equal(F.deficits.total, Object.values(rep).reduce((s, v) => s + v * 100, 0));
  // case absente = null (à vérifier), jamais 0
  const G = (await fiscalDefinitif(2025, { configLmnp: { plaquettesCorrigees: { 2025: { resultatFiscal: 0, b: {} } } } })).fiscalDefinitif;
  assert.equal(G.comptable.resultat, null); assert.equal(G.amortReportes, null); assert.equal(G.deficits, null);
  const h = accueil({ id: 'lmnp' }, { ...d, annee: 2025, _photo: { an: 2025, close: true, agenda: 'ok', biens: [{ nom: 'X' }], fiscalDefinitif: G, cashflow: { an: 2025, dernierMoisClos: 12, total: { loyers: 1, depenses: 0, pret: 0, impots: 0, reste: 1, complet: true }, alertes: [] } } }, ui);
  assert.match(h, /Amortissements reportés, total \(art\. 39 C\)<\/div><div class="amt">— \(à vérifier\)/);
  assert.equal(F.amortReportesCumul, LMNP.plaquettesCorrigees['2025'].e39C.H * 100);
  const H = (await fiscalDefinitif(2025, { configLmnp: { plaquettesCorrigees: { 2025: { resultatFiscal: 0, b: {} } }, deficitsParOrigine: { 2025: { repartition: { 2019: 1, 2020: null } } } } })).fiscalDefinitif;
  assert.equal(H.deficits.total, null, 'année de déficit non lue : total à vérifier, jamais un 0 ajouté');
});

test('DC41/DC42 : Résultats, chaque appartement montre argent réel ET résultat comptable, puis ses dépenses par famille', () => {
  const cf = { an: 2025, dernierMoisClos: 12, total: { loyers: 1000, depenses: 300, pret: 0, impots: 0, reste: 700, complet: true, familles: [{ nom: 'Ménage', montant: 300 }] },
    biens: [{ nom: 'A', loyers: 1000, depenses: 300, pret: 0, impots: 0, reste: 700, complet: true, prets: [], familles: [{ nom: 'Ménage', montant: 300 }] }], mois: [], alertes: [], sources: [] };
  const r = globalThis.ComptaVues.bilan({ id: 'lmnp' }, { _photo: { an: 2025, close: true, cashflow: cf, biens: [{ nom: 'A', resultatComptable: -5000 }] } }, ui);
  // D106 (R2, R3) : une ligne par appartement, les 2 colonnes en vert ou rouge
  assert.match(r, /<span class="t">A<\/span><span class="amt" style="color:#2E9E62">(<button[^>]*>)?\+[^<]*(<\/button>)?<\/span><span class="amt" style="color:#B3442B">(<button[^>]*>)?−/);
  assert.match(r, /Dépenses par famille/); assert.match(r, /Ménage/);
  // D107 (K10) : le total des dépenses à droite de « Dépenses par famille » suit la règle de couleur des montants (affiché « − » = rouge)
  assert.match(r, /<span class="t">Dépenses par famille<\/span><span class="s">toute la location · <span class="cf-sig" style="color:#B3442B">−3,00 €<\/span><\/span>/);
  const sans = globalThis.ComptaVues.bilan({ id: 'lmnp' }, { _photo: { an: 2025, cashflow: cf, biens: [{ nom: 'A', resultatComptable: null }] } }, ui);
  assert.match(sans, /<span class="amt" style="color:#4B5563">— <small>à vérifier<\/small><\/span><span class="cf-chev"/);
});

test('relecture M5 : copie figée d’une année close sans familles ni résultat comptable = relue une fois, puis la copie complète est figée', async () => {
  let lu = 0; const gardes = [];
  const vieille = { copie: '2026-12-01', biens: [{ nom: 'X', recettes: 1, charges: 1, amort: 0 }], close: true, total: { avantAmort: 0 }, cashflow: { an: 2025, total: {} }, cashflowComplet: true };
  const ce = { cleCopie: (...a) => a.join('|'), copieLue: async () => (gardes.length ? gardes[gardes.length - 1] : vieille), copieGardee: async (c, o) => { gardes.push(o); } };
  const chiffres = async () => { lu++; return { an: 2025, maj: 'm', registre: 'r', biens: [{ nom: 'X', recettes: 100, charges: 50, amort: 10, apresAmort: 40, lignesRecettes: [], lignesCharges: [] }], total: { recettes: 100, charges: 50, avantAmort: 50, amort: 10 }, erreurs: [], acquisitions: [] }; };
  const deps = { ce, closes: { 2025: 'x' }, chiffres, rendezVous: async () => ({ agenda: 'ok', evenements: [] }), at: 'j', pointage: async () => ({ lignes: [], releves: [] }), chiffresN1: async () => null, configLmnp: { premiereAnnee: 2025, biens: [{ type: 'bien', nomCourt: 'X', prets: [] }] } };
  const o1 = await photo('lmnp', new URLSearchParams('an=2025'), null, deps);
  assert.equal(lu, 1, 'vieille copie relue'); assert.equal(o1.biens[0].resultatComptable, 40);
  assert.ok(Array.isArray(o1.cashflow.total.familles));
  const o2 = await photo('lmnp', new URLSearchParams('an=2025'), null, deps);
  assert.equal(gardes.length, 1, 'copie complète gardée'); assert.equal(lu, 1); assert.equal(o2.figee, true, 'copie complète figée, plus relue');
});
