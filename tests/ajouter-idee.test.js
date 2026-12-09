// C78 (09/12) : le type Idée revient dans « Ajouter » (CLAUDE.md, critères de rangement du 03/11 ; cahier ORA3, IDE1).
// « Idée : X » → genre idee (sans IA), titre X ; la fiche « Idée » est créée dans Notion (faux Notion ici) ; « Claude » seul
// ne fait pas une demande pour Claude. Base en mémoire, IA simulée, aucune vraie donnée.
import test from 'node:test';
import assert from 'node:assert/strict';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { jourParis } from '../api/_coeur/dates.js';
import { comprendre, valider, ideeDite, vraiTravailClaude, DETAIL_MAX } from '../api/_coeur/oral.js';
import { ajouterJours } from '../api/_coeur/dates.js';
import { finRevue, commencerRevue, brancherIdees, carteRevue } from '../public/idees.js';
import { comprendrePhrase, ideeDictee } from '../api/_coeur/comprendreVue.js';
import { pucesHTML, texteRange, actionChanger } from '../public/ajouter.js';

const AUJ = jourParis();
const ID = '0a1b2c3d-' + '4e5f-6071-8293-a4b5c6d7e8f9';
const pasIA = async () => { throw new Error('IA appelée'); };
const neuf = () => coeur({ base: baseMemoire(), qui: 'ecran' });

test('I-1 : « Idée : ouvrir un salon de thé sur la lune (essai) » → idee, titre sans le préfixe, sans IA', async () => {
  const r = await comprendre('Idée : ouvrir un salon de thé sur la lune (essai)', AUJ, { ia: pasIA });
  assert.equal(r.par, 'regles');
  assert.deepEqual(r.actions.map((a) => a.genre), ['idee']);
  assert.equal(r.actions[0].titre, 'Ouvrir un salon de thé sur la lune (essai)');
});

test('I-2 : variantes « idee », « idée » sans deux-points, « j’ai une idée », « une idée : » ; « idées de… » et « idéal » ne sont pas des idées', () => {
  assert.equal(ideeDite('idee vendre de l’eau tiède')?.titre, 'Vendre de l’eau tiède');
  assert.equal(ideeDite('Idée ouvrir un salon')?.titre, 'Ouvrir un salon');
  assert.equal(ideeDite("J'ai une idée : un potager sur le toit")?.titre, 'Un potager sur le toit');
  assert.equal(ideeDite('j’ai une idée, un club de lecture')?.titre, 'Un club de lecture');
  assert.equal(ideeDite('Une idée : un carnet de voyage')?.titre, 'Un carnet de voyage');
  assert.equal(ideeDite('Idées de cadeaux à acheter demain'), null);
  assert.equal(ideeDite('idéal pour le salon'), null);
  assert.equal(ideeDite('Idée :'), null);
  assert.equal(ideeDite('appeler le plombier'), null);
  const long = ideeDite('Idée : ' + 'un très long projet de salon de thé '.repeat(4));
  assert.equal(long.titre.length, 60);
  assert.ok(long.detail && long.detail.length > 60);
});

test('I-3 : « Idée : essai Claude, ouvrir un salon de thé » → idee (pas Pour Claude)', async () => {
  const r = await comprendre('Idée : essai Claude, ouvrir un salon de thé', AUJ, { ia: pasIA });
  assert.equal(r.actions[0].genre, 'idee');
  assert.equal(r.actions[0].titre, 'Essai Claude, ouvrir un salon de thé');
});

test('I-4 : le mot « Claude » seul ne fait pas une demande pour Claude ; « écris un mail à Paul » reste pour Claude', async () => {
  const r = await comprendre('essai Claude, ouvrir un salon', AUJ, { ia: async (t) => [{ genre: 'pour_claude', demande: t }] });
  assert.equal(r.actions[0].genre, 'tache');
  assert.equal(r.actions[0].date, null);
  assert.equal(r.actions[0].titre, 'Essai Claude, ouvrir un salon');
  const m = await comprendre('écris un mail à Paul', AUJ, { ia: async (t) => [{ genre: 'pour_claude', demande: t }] });
  assert.equal(m.actions[0].genre, 'pour_claude');
  assert.equal(m.actions[0].demande, 'écris un mail à Paul');
  assert.equal(valider([{ genre: 'pour_claude', demande: 'Claude' }], AUJ)[0].genre, 'tache');
  assert.equal(valider([{ genre: 'pour_claude', demande: 'Cherche la facture du garagiste' }], AUJ)[0].genre, 'pour_claude');
});

test('I-5 : l’IA peut proposer une idée ; le préfixe « idée » est retiré, une idée vide est « inconnu »', () => {
  const v = valider([{ genre: 'idee', titre: 'idée: vendre de l’eau tiède aux Esquimaux', detail: 'vu à la télé' }, { genre: 'idee', titre: '  ' }], AUJ);
  assert.deepEqual(v[0], { genre: 'idee', titre: 'Vendre de l’eau tiède aux Esquimaux', detail: 'vu à la télé' });
  assert.equal(v[1].genre, 'inconnu');
});

test('I-6 : « comprendre » rend une puce Idée, sans « Un jour » (l’écran l’affiche ainsi)', async () => {
  const r = await comprendrePhrase('Idée : ouvrir un salon de thé sur la lune (essai)', AUJ, { ia: pasIA });
  assert.equal(r.ok, true);
  assert.deepEqual(r.puces.map((p) => [p.genre, p.titre, p.date]), [['idee', 'Ouvrir un salon de thé sur la lune (essai)', null]]);
  const h = pucesHTML(r);
  assert.match(h, /Idée/);
  assert.doesNotMatch(h, /Un jour|Tâche/);
  assert.equal(texteRange({ range: [{ genre: 'idee', titre: 'Ouvrir un salon' }] }), 'Rangé : idée « Ouvrir un salon »');
});

test('I-7 : « ajouter » crée la fiche « Idée » (faux Notion), aucune tâche ; même idée redite : rien de plus', async () => {
  const { agir, lecteurs } = await import('../api/_coeur/api.js');
  const avant = { ...lecteurs };
  const creees = [], idees = [];
  Object.assign(lecteurs, { projets: async () => [], ia: pasIA, idees: async () => idees, nouvelleIdee: async (t) => { creees.push(t); idees.push({ id: ID, titre: t.titre }); return { id: ID }; } });
  const c = neuf();
  try {
    const r = await agir({ action: 'ajouter', texte: 'Idée : ouvrir un salon de thé sur la lune (essai)' }, c);
    assert.equal(r.ok, true);
    assert.deepEqual(creees, [{ titre: 'Ouvrir un salon de thé sur la lune (essai)', detail: null }]);
    assert.deepEqual(r.range, [{ genre: 'idee', titre: 'Ouvrir un salon de thé sur la lune (essai)', notion_id: ID }]);
    assert.equal(texteRange(r), 'Rangé : idée « Ouvrir un salon de thé sur la lune (essai) »');
    assert.equal((await c.base.lire('qg_taches')).length, 0);
    const r2 = await agir({ action: 'ajouter', texte: 'idée ouvrir un salon de thé sur la lune (essai)' }, c);
    assert.equal(r2.ok, true);
    assert.match(r2.message, /^Déjà dans tes idées/);
    assert.equal(creees.length, 1);
  } finally { Object.assign(lecteurs, avant); }
});

test('I-8 : Notion injoignable → gardée en tâche « Un jour », jamais une phrase perdue', async () => {
  const c = neuf();
  const r = await ideeDictee(c, { titre: 'Un potager sur le toit', detail: null }, { idees: async () => { throw new Error('Notion'); }, creer: async () => null });
  assert.match(r.message, /^Gardé en tâche : Un potager sur le toit/);
  const t = await c.base.lire('qg_taches');
  assert.equal(t.length, 1);
  assert.equal(t[0].date || null, null);
  assert.equal(r.range.genre, 'tache');
});

// Relecture de C78 (M1, M2, M3, F1, F2, F3, F5)
test('M1 : la lecture des idées trop lente (plus de 2 s) ne bloque pas : l’idée est créée sans contrôle de doublon', async () => {
  const c = neuf(), creees = [];
  const t0 = Date.now();
  const r = await ideeDictee(c, { titre: 'Un potager sur le toit', detail: null }, { idees: () => new Promise(() => {}), creer: async (t) => { creees.push(t); return { id: ID }; }, delai: 50 });
  assert.ok(Date.now() - t0 < 1000);
  assert.equal(creees.length, 1);
  assert.equal(r.range.genre, 'idee');
  const { IDEES_MS } = await import('../api/_coeur/comprendreVue.js');
  assert.equal(IDEES_MS, 2000);
});

test('M2 : vraies demandes à Claude (verbe hors liste) gardées ; « essai Claude, ouvrir un salon de thé » rétrogradé', () => {
  for (const d of ['Claude, regarde le devis du plombier', 'Demande à Claude de faire le point sur mes impôts', 'Claude, liste mes factures EDF', 'Claude, lis le PDF et dis-moi']) {
    assert.equal(vraiTravailClaude(d), true, d);
    assert.equal(valider([{ genre: 'pour_claude', demande: d }], AUJ)[0].genre, 'pour_claude', d);
  }
  assert.equal(vraiTravailClaude('essai Claude, ouvrir un salon de thé'), false);
  assert.equal(vraiTravailClaude('Claude, le devis'), false); // 2 mots une fois « Claude » retiré
  assert.equal(vraiTravailClaude('écris un mail à Paul'), true);
  const long = 'essai Claude, ouvrir un salon de thé sur la lune avec des tables rondes et des tasses en porcelaine';
  const v = valider([{ genre: 'pour_claude', demande: long }], AUJ)[0];
  assert.equal(v.genre, 'tache');
  assert.equal(v.titre.length, 60);
  assert.equal(v.detail, long.replace(/^./, (x) => x.toUpperCase()));
});

test('F2 : séparateurs ? ! … ; « de / d’ » retiré ; « j’ai une idée géniale : potager » → Potager', () => {
  assert.equal(ideeDite('Idée ? un salon de thé')?.titre, 'Un salon de thé');
  assert.equal(ideeDite('Idée ! un salon de thé')?.titre, 'Un salon de thé');
  assert.equal(ideeDite('Idée… un salon de thé')?.titre, 'Un salon de thé');
  assert.equal(ideeDite('Idée de cadeau pour Marie')?.titre, 'Cadeau pour Marie');
  assert.equal(ideeDite('Idée d’ouvrir un salon')?.titre, 'Ouvrir un salon');
  assert.equal(ideeDite("j'ai une idée géniale : potager")?.titre, 'Potager');
  assert.equal(ideeDite('Une idée folle : un potager')?.titre, 'Un potager');
});

test('F3 : « idée » écrite en lettres décomposées (e + accent) est reconnue', async () => {
  const r = await comprendre('Ide\u0301e : un salon de the\u0301', AUJ, { ia: pasIA });
  assert.equal(r.actions[0].genre, 'idee');
  assert.equal(r.actions[0].titre, 'Un salon de thé');
});

test('F5 : le détail garde la phrase entière jusqu’à 1 900 caractères ; F1 : une date dite est gardée dans le détail', () => {
  const longue = ideeDite('Idée : ' + 'mot '.repeat(600));
  assert.equal(DETAIL_MAX, 1900);
  assert.equal(longue.detail.length, 1900);
  const v = valider([{ genre: 'idee', titre: 'x'.repeat(300) }], AUJ)[0];
  assert.equal(v.titre.length, 60);
  assert.equal(v.detail.length, 300);
  const d = ajouterJours(AUJ, 1);
  const r = ideeDite('Idée : fêter Noël au chalet demain', AUJ);
  assert.equal(r.titre, 'Fêter Noël au chalet demain');
  assert.ok(r.detail.includes(`date dite : ${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`), r.detail);
  assert.equal(ideeDite('Idée : un salon', AUJ).detail, null);
});

test('M3 : « Changer » ouvre la revue sur cette idée seule, sans noter la revue du mois faite', () => {
  const memoire = new Map();
  const avant = globalThis.localStorage;
  globalThis.localStorage = /** @type {any} */ ({ getItem: (k) => memoire.get(k) ?? null, setItem: (k, v) => memoire.set(k, v) });
  try {
    const racine = /** @type {any} */ ({ dataset: { aujourdhui: AUJ }, querySelector: () => null, addEventListener: () => {}, classList: { contains: () => false, add: () => {} } });
    commencerRevue(racine, [{ id: ID, titre: 'Un salon' }], {}, { seule: true });
    assert.equal(memoire.size, 0);
    const toasts = [];
    const o = { etat: { revueIdee: ID }, toast: (m) => toasts.push(m) };
    brancherIdees(racine, o, { idees: [{ id: ID, titre: 'Un salon' }] });
    assert.equal(o.etat.revueIdee, null);
    assert.equal(memoire.size, 0); // la revue ouverte sur l'idée seule n'écrit pas « fait »
    assert.deepEqual(toasts, []);
    const r2 = { ...racine, dataset: { aujourdhui: AUJ } };
    const o2 = { etat: { revueIdee: ID }, toast: (m) => toasts.push(m) };
    brancherIdees(r2, o2, { idees: [] });
    assert.match(toasts[0], /pas encore dans la liste/);
    assert.match(finRevue(true), /data-id7-liste/);
    commencerRevue(racine, [], {});
    assert.ok(memoire.get('qg_idees')); // la vraie revue du mois, elle, est notée
  } finally { globalThis.localStorage = avant; }
});

// Relecture 2 de C78 (N1, F-b, F-c, F-d, F-e)
test('N1 : un verbe de travail suffit, même si « Claude » est dit (destinataire ou interpellation)', () => {
  for (const d of ['Claude, cherche le contrat', 'Claude, écris à Paul', 'Claude : prépare le mail', 'Écris un mail à Claude Martin pour le devis', 'Envoie un mail à Claude du garage']) {
    assert.equal(vraiTravailClaude(d), true, d);
    assert.equal(valider([{ genre: 'pour_claude', demande: d }], AUJ)[0].genre, 'pour_claude', d);
  }
  assert.equal(valider([{ genre: 'pour_claude', demande: 'essai Claude, ouvrir un salon de thé' }], AUJ)[0].genre, 'tache');
});

test('F-b : « Idée de » tout seul n’est pas une idée (jamais « De »)', () => {
  assert.equal(ideeDite('Idée de'), null);
  assert.equal(ideeDite('Idée d’'), null);
  assert.equal(ideeDite('Idée de cadeau')?.titre, 'Cadeau');
  assert.equal(ideeDite('Idée : demain la plage')?.titre, 'Demain la plage'); // « de » collé à un mot n'est pas retiré
});

test('F-c : revue d’une seule idée sans « Arrêter pour aujourd’hui » ; la revue du mois le garde', () => {
  const i = { id: ID, titre: 'Un salon' };
  assert.doesNotMatch(carteRevue(i, 1, AUJ, true), /data-id7-stop/);
  assert.match(carteRevue(i, 1, AUJ), /data-id7-stop/);
});

test('F-d : la page Idées ne se charge pas → la demande de revue est oubliée ; F-e : idée pas encore lue dans Notion → ajoutée ici', async () => {
  const r = { range: [{ genre: 'idee', titre: 'Un salon', notion_id: ID }] };
  const o = { etat: {}, charger: async () => { assert.deepEqual(o.etat.revueIdee, { id: ID, titre: 'Un salon' }); throw new Error('réseau'); } };
  await actionChanger(r, o)();
  assert.equal(o.etat.revueIdee, null);
  assert.equal(actionChanger({ range: [{ genre: 'rdv', titre: 'x' }] }, o), null);
  // F-e : d.idees ne la contient pas encore : la revue s'ouvre quand même sur elle, sans message
  const memoire = new Map();
  const avant = globalThis.localStorage;
  globalThis.localStorage = /** @type {any} */ ({ getItem: (k) => memoire.get(k) ?? null, setItem: (k, v) => memoire.set(k, v) });
  try {
    let zone = '';
    const racine = /** @type {any} */ ({ dataset: { aujourdhui: AUJ }, addEventListener: () => {}, classList: { contains: () => false, add: () => {} },
      querySelector: (q) => (q === '.id7-zone' ? { set innerHTML(h) { zone = h; }, get innerHTML() { return zone; }, querySelector: () => null, querySelectorAll: () => [] } : null) });
    const toasts = [];
    const o2 = { etat: { revueIdee: { id: ID, titre: 'Un salon' } }, toast: (m) => toasts.push(m) };
    brancherIdees(racine, o2, { idees: [] });
    assert.deepEqual(toasts, []);
    assert.match(zone, /Un salon/);
    assert.doesNotMatch(zone, /data-id7-stop/);
    assert.equal(memoire.size, 0);
  } finally { globalThis.localStorage = avant; }
});
