// C78 (09/12) : le type Idée revient dans « Ajouter » (CLAUDE.md, critères de rangement du 03/11 ; cahier ORA3, IDE1).
// « Idée : X » → genre idee (sans IA), titre X ; la fiche « Idée » est créée dans Notion (faux Notion ici) ; « Claude » seul
// ne fait pas une demande pour Claude. Base en mémoire, IA simulée, aucune vraie donnée.
import test from 'node:test';
import assert from 'node:assert/strict';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { jourParis } from '../api/_coeur/dates.js';
import { comprendre, valider, ideeDite } from '../api/_coeur/oral.js';
import { comprendrePhrase, ideeDictee } from '../api/_coeur/comprendreVue.js';
import { pucesHTML, texteRange } from '../public/ajouter.js';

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
