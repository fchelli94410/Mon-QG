// C193 (REL6, consigne de l'utilisateur du 22/12/2026) : BLOQUANT. Aucun brouillon de mail n'est préparé seul : ni le passage du
// robot, ni « Non » à un doute. La relance due reste affichée dans la journée, avec son bouton « Préparer la relance ».
// Fausse base, faux réseau qui note tout appel à Outlook, données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { baseMemoire } from '../api/_coeur/base.js';
import { coeur } from '../api/_coeur/index.js';
import { brancherGuichet } from '../api/_coeur/guichet.js';
import { agir } from '../api/_coeur/api.js';
import { colonnes } from '../api/_coeur/huitJours.js';
import { attentesVisibles, attenteDeClaude } from '../api/_coeur/technique.js';
import { ajouterJours } from '../api/_coeur/dates.js';
import { compteursDuJour, duesAbsentes } from '../api/_mesures.js';
import { demanderAdresses, CLE } from '../api/_coeur/relancesDues.js';
import { vueAttends } from '../api/_coeur/attenteVue.js';

const J = '2026-12-07', racine = new URL('../', import.meta.url).pathname, lire = (/** @type {string} */ f) => fs.readFileSync(racine + f, 'utf8');
const att = (/** @type {string} */ id, /** @type {any} */ plus = {}) => ({ id, objet: `Devis inventé ${id}`, contact: 'Garage Exemple <g@exemple.test>', statut: 'ouverte', genre: 'attente', envoye_le: '2026-11-30', prochaine: J, nb_relances: 0, destinataires: [], version: 1, ...plus });
/** Tout appel réseau pendant fn est noté et refusé. @param {() => Promise<void>} fn */
async function sansReseau(fn) {
  const vrai = globalThis.fetch, appels = /** @type {string[]} */ ([]);
  globalThis.fetch = /** @type {any} */ (async (/** @type {any} */ u) => { appels.push(String(u)); throw new Error('réseau interdit'); });
  brancherGuichet({ fiches: async () => [], journal: async () => [], noterJournal: async () => {}, noterFiche: async () => {}, filAvance: async () => null, mailParObjet: async () => null, mailDeLaPersonne: async () => null, coachNotion: async () => [] });
  try { await fn(); } finally { globalThis.fetch = vrai; brancherGuichet(); }
  return appels.filter((u) => /graph\.microsoft/.test(u));
}

test('BLOQUANT C193 : 10 jours de passages → 0 brouillon ; la relance due est chaque jour dans la journée, T5 vert', async () => {
  const outlook = await sansReseau(async () => {
    let jour = J;
    const base = baseMemoire({ qg_relances: [att('a'), att('b', { contact: null }), att('c', { nb_relances: 2 }), att('d', { prochaine: '2026-12-11' })] });
    const k = coeur({ base, aujourdhui: () => jour });
    for (let i = 0; i < 10; i++) {
      jour = ajouterJours(J, i);
      const relances = await base.lire('qg_relances', { statut: 'ouverte' });
      const b = await demanderAdresses(k, { aujourdhui: jour, verifiees: new Set(relances.map((/** @type {any} */ r) => r.id)) });
      assert.deepEqual(b, { questions: i === 0 ? ['Devis inventé b'] : [], echecs: [] }, jour);
      const vues = colonnes({ taches: [], relances: attentesVisibles(relances) }, {}, jour)[0].cartes.map((/** @type {any} */ l) => l.id).sort();
      assert.deepEqual(vues, jour < '2026-12-11' ? ['a', 'b', 'c'] : ['a', 'b', 'c', 'd'], `cartes du ${jour}`);
      assert.equal(compteursDuJour({ relances }, jour).T5.ok, true, jour);
    }
    assert.deepEqual(await base.etats(CLE), {}, 'aucune marque de brouillon');
    const v = await vueAttends(k, { relances: await base.lire('qg_relances', { statut: 'ouverte' }) }, jour);
    assert.equal(v.pretes, 0);
    assert.equal(v.attentes.filter((/** @type {any} */ x) => x.due).length, 4, 'J’attends : à relancer');
  });
  assert.deepEqual(outlook, []);
});

test('C193 : le passage pose bien la question d’adresse après REL1, pour les attentes vues ce jour-là ; 6 au plus par passage', async () => {
  const f = lire('api/_fermeture.js');
  assert.match(f, /\n    bilan\.adresses = await demanderAdresses\(k, \{ aujourdhui: jourJ, verifiees \}\)/);
  assert.match(f, /const verifiees = new Set\(\(await k\.base\.lire\('qg_relances', \{ statut: 'ouverte' \}\)\)\.filter\(\(x\) => auj\.has\(/);
  assert.ok(f.indexOf('await verifierAttentes({ ouvertes, chercher') < f.indexOf('bilan.adresses = await demanderAdresses('), 'après la recherche des réponses');
  await sansReseau(async () => {
    const ids = Array.from({ length: 8 }, (_, i) => 'x' + i), base = baseMemoire({ qg_relances: ids.map((id) => att(id, { contact: null, objet: `Papier inventé numéro ${id}` })) });
    const k = coeur({ base, aujourdhui: () => J }), o = { aujourdhui: J, verifiees: new Set(ids) };
    assert.equal((await demanderAdresses(k, o)).questions.length, 6);
    assert.equal((await demanderAdresses(k, o)).questions.length, 2, 'les autres au passage suivant');
    const panne = { ...k, poserQuestion: async () => { throw new Error('base saturée'); } };
    const b2 = baseMemoire({ qg_relances: [att('y', { contact: null })] });
    assert.deepEqual(await demanderAdresses({ ...panne, base: b2 }, { aujourdhui: J, verifiees: new Set(['y']) }), { questions: [], echecs: ['Devis inventé y'] }, 'échec dit, refait au passage suivant');
  });
});

test('BLOQUANT C193 : « Non » à un doute (écran ou Claude) → « Noté », 0 brouillon, l’attente due reste ouverte', async () => {
  const outlook = await sansReseau(async () => {
    const base = baseMemoire({ qg_relances: [att('a')] }), k = coeur({ base, aujourdhui: () => J });
    const { question } = await k.poserQuestion({ cle: 'fermeture:a:piece', texte: 'Tu as déjà reçu « Devis inventé a » de Garage Exemple ?', action: { type: 'fermer_relance', relance: 'a' } });
    const r = await agir({ action: 'repondre', id: question.id, choix: 'Non' }, k);
    assert.equal(r.ok, true);
    assert.doesNotMatch(r.message, /brouillon|prépar/i);
    assert.deepEqual(await base.etats(CLE), {});
    const l = await base.un('qg_relances', 'id', 'a');
    assert.deepEqual([l.statut, l.prochaine], ['ouverte', J]);
  });
  assert.deepEqual(outlook, []);
});

test('C193 : doute ouvert, attente de Claude, 2 relances déjà faites → aucune question d’adresse ; brouillon déjà fait → « Relance prête » gardé', async () => {
  await sansReseau(async () => {
    const base = baseMemoire({ qg_relances: [att('d', { contact: null }), att('n', { contact: null, nb_relances: 2 }), att('cl', { contact: null, source: 'dossier', source_id: 'docs:D1:2026-12-01' }), att('p')] });
    const k = coeur({ base, aujourdhui: () => J });
    await k.poserQuestion({ cle: 'fermeture:d:piece', texte: 'Tu as déjà reçu « Devis inventé d » ?', action: { type: 'fermer_relance', relance: 'd' } });
    base.kv.set(CLE + 'p', { prochaine: J, le: J, lien: 'https://outlook.example/b' });
    assert.deepEqual(await demanderAdresses(k, { aujourdhui: J, verifiees: new Set(['d', 'n', 'cl', 'p']) }), { questions: [], echecs: [] });
    const v = await vueAttends(k, { relances: await base.lire('qg_relances', { statut: 'ouverte' }) }, J);
    assert.equal(v.pretes, 1);
    assert.deepEqual(Object.keys(await base.etats(CLE)).length, 1, 'rien d’ajouté ni de supprimé');
  });
});

test('C193 : T5 compte ce qui manque vraiment des cartes : échéance, tâche et relance dues affichées ; travail de Claude hors compte', () => {
  const t5 = (/** @type {any} */ d) => compteursDuJour(d, J).T5;
  assert.deepEqual(t5({ relances: [att('a'), att('e', { genre: 'echeance' })], taches: [{ id: 't', titre: 'Payer la cantine', statut: 'ouverte', date: J, cree_le: '2026-12-01T08:00:00Z' }] }), { valeur: 0, ok: true, detail: { dues_absentes: 0 } });
  const src = lire('api/_mesures.js');
  assert.match(src, /const \[aujourdhui\] = colonnes\(/, 'comparé aux cartes de l’écran, pas à une autre liste');
  assert.match(src, /const ids = new Set\(aujourdhui\.cartes\.map\(\(l\) => l\.id\)\);/, 'seulement les cartes');
  assert.match(src, /const absentes = duesAbsentes\(\{ taches: ouvertes, relances \}, ids, jour\);/);
  const claude = att('cl', { source: 'dossier', source_id: 'docs:D1:2026-12-01' });
  assert.equal(attenteDeClaude(claude), true, 'le jeu d’essai est bien une attente de Claude');
  const d = { taches: [], relances: [att('a'), att('f', { prochaine: '2026-12-20' }), claude] };
  assert.equal(duesAbsentes(d, new Set(['a']), J), 0);
  assert.equal(duesAbsentes(d, new Set(), J), 1, 'relance due absente des cartes : comptée, donc rouge');
});

test('C193 : le bouton « Préparer la relance » reste au téléphone, au PC et dans J’attends', () => {
  assert.match(lire('public/attente.js'), /data-preparer>.*Préparer la relance/);
  assert.match(lire('public/attends.js'), /\['preparer', 'note', 'Préparer la relance'\]/);
  assert.match(lire('public/jour.js'), /\['brouillon_relance', 'Préparer la relance \(brouillon\)', 'principal'\]/);
  assert.match(lire('api/_coeur/api.js'), /case 'brouillon_relance': \{/);
  assert.doesNotMatch(lire('public/attends.js') + lire('api/_coeur/ficheClaude.js'), /prépare seul|brouillon préparé par Mon QG/, 'aucun texte ne promet un brouillon tout seul');
});

// Liste fermée : qui crée un brouillon Outlook, et qui appelle ces fonctions. Un nouveau nom ne s'ajoute ici qu'après avoir
// vérifié qu'il part d'un geste de l'utilisateur, jamais d'un robot.
test('BLOQUANT C193 : liste fermée des créateurs de brouillons ; aucun robot n’en appelle un', () => {
  const fichiers = (/** @type {string} */ d) => /** @type {string[]} */ (fs.readdirSync(racine + d, { withFileTypes: true }).flatMap((e) => (e.name === 'node_modules' ? [] : e.isDirectory() ? fichiers(d + '/' + e.name) : /\.(m?js|sh|ps1|bat|ya?ml|py)$/.test(e.name) ? [d + '/' + e.name] : [])));
  const code = ['api', 'robots', 'scripts', 'pc', '.github'].flatMap(fichiers).map((f) => [f, lire(f).split('\n').filter((l) => !/^\s*(\/\/|\*|#)/.test(l)).join('\n')]);
  const qui = (/** @type {RegExp} */ re) => code.filter(([, t]) => re.test(t)).map(([f]) => f).sort();
  assert.deepEqual(qui(/createReply|createForward|me\/messages[`'"]\s*,\s*\{\s*method:\s*'POST'/), ['api/_coeur/relanceBrouillon.js', 'api/_ms.js', 'api/_papiers_demandes.js']);
  assert.deepEqual(qui(/\bpreparerRelance\b/), ['api/_coeur/api.js', 'api/_coeur/relanceBrouillon.js']);
  assert.deepEqual(qui(/\bpreparerAvecMention\b/), ['api/_coeur/api.js', 'api/_coeur/relancesDues.js']);
  assert.deepEqual(qui(/\bpreparerUne\b/), ['api/_coeur/relancesDues.js']);
  assert.deepEqual(qui(/\bcreateDraft\(/), ['api/_ms.js', 'api/_outils_notes.js', 'api/journal.js']);
  assert.deepEqual(qui(/\bcreerBrouillons\(/), ['api/_papiers_demandes.js']);
  assert.deepEqual(qui(/quoi=papiers\b/), [], 'les demandes de papiers (brouillons) ne sont appelées par aucun robot');
  assert.deepEqual(qui(/brouillon_relance/), ['api/_coeur/api.js'], 'l’action du bouton n’est appelée que par l’écran');
  assert.deepEqual(qui(/brouillon_reponse/), ['api/_coeur/api.js'], 'la réponse à un mail aussi');
  const api = lire('api/_coeur/api.js');
  assert.equal((api.match(/brouillon_relance/g) || []).length, 1, 'dans api.js : le cas du bouton, rien d’autre');
  assert.equal((api.match(/\.preparerAvecMention\(|\bpreparerRelance\b/g) || []).length, 3, 'un seul appel dans api.js');
  assert.ok(api.indexOf('.preparerAvecMention(') > api.indexOf("case 'brouillon_relance'") && api.indexOf('.preparerAvecMention(') < api.indexOf("case 'brouillon_reponse'"), 'et c’est celui du bouton');
  assert.doesNotMatch(lire('api/_fermeture.js'), /brouillon_relance|preparer(Relance|Une|AvecMention)|jetonServeur\(\).*preparer/, 'le passage ne prépare rien');
});
