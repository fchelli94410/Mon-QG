// D100 (13/12/2026, maquette « À jour au … » validée par Franck 18 h 20) : jusqu'où l'appli est à jour, source par source.
// Rien deviné : une source jamais vue est en retard, jamais verte.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fraicheur, dateReleve, lireFraicheur } from '../api/_compta_fraicheur.js';

const M = Date.parse('2026-12-13T18:20:00Z');
const regles = { joursReleve: 40, joursPointage: 35, robots: [
  { workflow: 'a.yml', nom: 'Tri des mails', groupe: 'Mails et papiers', maxHeures: 8 },
  { workflow: 'b.yml', nom: 'Contrôles de nuit', groupe: 'Calculs', maxHeures: 30 }] };
const pointage = { maj: '2026-12-13T18:13:00Z', releves: [
  { compte: 'BRED', nom: '2026-11-02 - Releve BRED n12.pdf', du: '2026-10-01', au: '2026-10-31' },
  { compte: 'BRED', nom: '2026-12-01 - Releve BRED n13.pdf', du: '2026-11-01', au: '2026-11-30' },
  { compte: 'SG', nom: '2026-09-21 - Releve SG.pdf', mois: '2026-09' }] };
const ok = (h, ev = 'schedule') => ({ status: 'completed', conclusion: 'success', created_at: h, event: ev });
const runs = { 'a.yml': [ok('2026-12-13T18:17:00Z')], 'b.yml': [{ status: 'completed', conclusion: 'failure', created_at: '2026-12-13T04:21:00Z' }] };

test('D100 : date d’un relevé = fin de la période lue (au, sinon fin du mois) ; jamais la date du nom ni un relevé « aucun mois »', () => {
  assert.equal(dateReleve({ au: '2026-11-30' }), '2026-11-30');
  assert.equal(dateReleve({ mois: '2026-02' }), '2026-02-28');
  assert.equal(dateReleve({ nom: '2026-12-13 - Releve bunq.pdf' }), null);
  assert.equal(dateReleve({ nom: '2026-12-13 - Releve.pdf', couvre: 'aucun mois : export sans opération' }), null);
  assert.equal(dateReleve({ au: '2026-12-13', couvre: 'aucun mois : période future' }), null);
});

test('D100 : à jour au = dernier pointage ; dernier relevé par compte ; retards comptés', () => {
  const f = fraicheur({ pointage, runs, regles, maintenant: M });
  assert.equal(f.aJourAu, '2026-12-13T18:13:00Z');
  const rel = f.groupes.find((g) => g.titre === 'Relevés bancaires');
  const bred = rel.lignes.find((l) => l.nom === 'BRED');
  assert.equal(bred.date, '2026-11-30'); assert.equal(bred.retard, false);
  const sg = rel.lignes.find((l) => l.nom === 'SG');
  assert.equal(sg.retard, true, 'fin septembre + 40 jours < 13/12'); assert.ok(sg.action);
  const ctl = f.groupes.find((g) => g.titre === 'Calculs').lignes.find((l) => l.nom === 'Contrôles de nuit');
  assert.equal(ctl.retard, true); assert.match(ctl.action, /échec/);
  assert.equal(f.retards, 2);
});

test('D100 : compte attendu sans relevé lu, relevé non lu, compte fermé (relecture GRAVE 2)', () => {
  const p = { ...pointage, relevesNonLus: [{ compte: 'LCL', nom: '2026-12-04 - Releve LCL.pdf', raison: 'PDF illisible' }] };
  const f = fraicheur({ pointage: p, runs, regles, comptes: [{ compte: 'BRED' }, { compte: 'N26' }, { compte: 'Vieux', ferme: '2025-06-30' }], maintenant: M });
  const rel = f.groupes.find((g) => g.titre === 'Relevés bancaires').lignes;
  const n26 = rel.find((l) => l.nom === 'N26');
  assert.equal(n26.retard, true); assert.equal(n26.date, null); assert.match(n26.action, /aucun relevé lu/);
  assert.ok(!rel.some((l) => l.nom === 'Vieux'), 'compte fermé : aucun relevé réclamé');
  const nl = f.groupes.find((g) => g.titre === 'Relevés déposés mais pas lus').lignes;
  assert.equal(nl.length, 1); assert.equal(nl[0].retard, true); assert.match(nl[0].action, /PDF illisible/);
  assert.equal(f.retards, 4);
});

test('D100 : robot jamais vu, GitHub illisible ou pointage absent = en retard, jamais vert', () => {
  const f = fraicheur({ pointage: null, runs: { 'a.yml': null, 'b.yml': [] }, regles, maintenant: M });
  assert.equal(f.aJourAu, null);
  const toutes = f.groupes.flatMap((g) => g.lignes);
  assert.ok(toutes.find((l) => l.nom === 'Pointage des dépenses').retard);
  assert.ok(toutes.filter((l) => l.nom === 'Tri des mails' || l.nom === 'Contrôles de nuit').every((l) => l.retard));
});

test('D100 : robot trop vieux = retard ; annulé écarté ; lancé à la main ignoré si seulPlanifie ; raté côté serveur = retard (relecture GRAVE 3)', () => {
  const r2 = { ...regles, robots: [...regles.robots, { workflow: 'c.yml', nom: 'Fiches', groupe: 'Mails et papiers', maxHeures: 30, seulPlanifie: true }, { workflow: 'd.yml', nom: 'Tri serveur', groupe: 'Mails et papiers', maxHeures: 8, etatServeur: 'tri:dernier' }] };
  const L = fraicheur({ pointage, regles: r2, maintenant: M, serveur: { 'tri:dernier': { statut: 'Raté', quand: '2026-12-13T18:00:00Z' } }, runs: {
    'a.yml': [ok('2026-12-13T05:00:00Z')],
    'b.yml': [{ status: 'completed', conclusion: 'cancelled', created_at: '2026-12-13T18:00:00Z' }, ok('2026-12-13T03:00:00Z')],
    'c.yml': [ok('2026-12-13T18:00:00Z', 'workflow_dispatch'), { status: 'completed', conclusion: 'failure', created_at: '2026-12-13T02:00:00Z', event: 'schedule' }],
    'd.yml': [ok('2026-12-13T18:00:00Z')] } }).groupes.flatMap((g) => g.lignes);
  assert.equal(L.find((l) => l.nom === 'Tri des mails').retard, true);
  assert.equal(L.find((l) => l.nom === 'Contrôles de nuit').retard, false, 'passage annulé écarté, le réussi d’avant compte');
  assert.match(L.find((l) => l.nom === 'Fiches').action, /échec/, 'lancement manuel ne cache pas la nuit ratée');
  assert.match(L.find((l) => l.nom === 'Tri serveur').action, /serveur/);
});

test('D100 : lecture : année en cours, sinon année d’avant ; GitHub lu sur 10 passages', async () => {
  const urls = [];
  const lmnp = { pointageChemin: (a) => `p${a}`, contenuJson: async (_at, c) => (c === 'p2025' ? pointage : null), comptesFraicheur: () => [] };
  const f = await lireFraicheur('x', 2026, { lmnp, regles, serveur: {}, maintenant: M, gh: async (u) => { urls.push(u); return { workflow_runs: [ok('2026-12-13T18:00:00Z')] }; } });
  assert.equal(f.aJourAu, pointage.maj);
  assert.ok(urls.every((u) => /per_page=10&status=completed/.test(u)));
});

test('D100 : vrais réglages : chaque robot a un workflow qui existe', async () => {
  const fs = await import('node:fs');
  const cfg = JSON.parse(fs.readFileSync(new URL('../config/fraicheur.json', import.meta.url), 'utf8'));
  for (const r of cfg.robots) assert.ok(fs.existsSync(new URL(`../.github/workflows/${r.workflow}`, import.meta.url)), r.workflow);
});

test('D100 : pastille « À jour au … » et panneau (heure de Paris, retards en rouge avec l’action)', async () => {
  const { createRequire } = await import('node:module');
  const r = createRequire(import.meta.url);
  r('../public/compta-ui.js'); r('../public/compta.js');
  const aJour = globalThis.ComptaAJour, hParis = globalThis.ComptaHParis;
  const ui = globalThis.ComptaUI;
  const f = fraicheur({ pointage, runs, regles, maintenant: M });
  assert.equal(hParis('2026-12-13T18:13:00Z'), '13/12 à 19 h 13');
  const ferme = aJour(f, false, ui);
  // D134 (P12, C1) : le robot en retard est gris et nommé à part, hors du rouge
  assert.match(ferme, /À jour au 13\/12 à 19 h 13 · <b>1 retard : SG<\/b> · <span class="aj-gr">Contrôles de nuit : robot en retard<\/span>/);
  assert.doesNotMatch(ferme, /aj-pan/);
  const ouvert = aJour(f, true, ui);
  assert.match(ouvert, /Jusqu'où l'appli est à jour/);
  assert.match(ouvert, /aj-lr"><div><span>SG<\/span><small>relevé suivant pas encore lu/);
  assert.match(ouvert, /30\/11\/2026/);
  assert.equal(aJour(null, true, ui), '');
  assert.match(aJour({ erreur: 'x' }, false, ui), /État à jour illisible/);
  assert.match(aJour({ erreur: 'x', reconnect: true }, false, ui), /Reconnecter OneDrive/);
  assert.match(aJour({ aJourAu: null, retards: 0, groupes: [] }, false, ui), /Jamais pointé · rien en retard/);
});
