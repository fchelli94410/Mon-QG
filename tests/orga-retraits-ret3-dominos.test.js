// RET3 (décision C91, G1 de la 2e relecture) : « Notion et cœur d'accord ». En temps 1 (copie Notion gardée), les dominos
// (api/_cascade.js et public/dominos.js) s'appliquent dans Notion ; la synchro Notion → cœur (toutes les 10 min, api/_coeur/api.js)
// continue comme avant RET3 et les ramène dans le cœur. Elle ne s'arrête qu'en temps 2 (copie coupée), quand le cœur appliquera
// lui-même les dominos.
// C121 : le cœur applique lui-même ces dominos (api/_coeur/dominosCoeur.js) ; la synchro reste en filet et ne ramène plus rien.
// Cas prouvés : « Reçu » sur une attente range la tâche « relancer X » liée ; une tâche « relancer Y » cochée ferme l'attente liée,
// dans Notion ET dans le cœur après la synchro. Faux Notion (tests/faux.js) et base en mémoire : aucune vraie donnée, aucun réseau.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { creerMonde, installer, ajouterItem, ajouterRelance, page, LISTE, RELANCES, JOURNAL } from './faux.js';

process.env.NOTION_TOKEN = 'x';
process.env.NOTION_DATA_SOURCE_ID = LISTE;
process.env.NOTION_RELANCES_ID = RELANCES;
process.env.NOTION_JOURNAL_ID = JOURNAL;
delete process.env.COEUR_SANS_SYNCHRO;

const M = creerMonde();
installer(M);
const C = await import('../api/_coeur/copieNotion.js');
const { baseMemoire } = await import('../api/_coeur/base.js');
const { coeur } = await import('../api/_coeur/index.js');
const { synchroSiBesoin } = await import('../api/_coeur/api.js');
const { recu } = await import('../api/_coeur/recu.js');
const { copierTache } = await import('../api/_coeur/miroir.js');
after(() => { C.imposerCopie(null); C.imposerLecture(null); });

test('RET3 temps 1 : Notion et cœur d’accord après les dominos (Reçu range la tâche liée, tâche cochée ferme l’attente)', async () => {
  C.imposerCopie(true); C.imposerLecture(true);
  const base = baseMemoire();
  const k = coeur({ qui: 'test', base });
  const jour = '2026-12-09';
  // A : une attente et la tâche « relancer » liée (même contact)
  const tA = ajouterItem(M, { title: 'Relancer Notaire Dupontel', type: 'Tâche', date: jour });
  const rA = ajouterRelance(M, { dossier: 'Notaire Dupontel', contact: 'Notaire Dupontel', statut: 'En attente', envoye_le: '2026-12-01' });
  // B : une tâche « relancer » et l'attente liée
  const tB = ajouterItem(M, { title: 'Relancer Plombier Martineau', type: 'Tâche', date: jour });
  const rB = ajouterRelance(M, { dossier: 'Plombier Martineau', contact: 'Plombier Martineau', statut: 'En attente', envoye_le: '2026-12-02' });
  const avant = '2026-12-08T10:00:00.000Z';
  const ta = await base.inserer('qg_taches', { titre: 'Relancer Notaire Dupontel', statut: 'ouverte', date: jour, notion_id: tA, cree_le: avant, maj: avant });
  const ra = await base.inserer('qg_relances', { objet: 'Notaire Dupontel', contact: 'Notaire Dupontel', genre: 'attente', statut: 'ouverte', envoye_le: '2026-12-01', notion_id: rA, cree_le: avant, maj: avant });
  const tb = await base.inserer('qg_taches', { titre: 'Relancer Plombier Martineau', statut: 'ouverte', date: jour, notion_id: tB, cree_le: avant, maj: avant });
  const rb = await base.inserer('qg_relances', { objet: 'Plombier Martineau', contact: 'Plombier Martineau', genre: 'attente', statut: 'ouverte', envoye_le: '2026-12-02', notion_id: rB, cree_le: avant, maj: avant });

  await recu(k, { id: ra.id, par: 'bouton' }); // A : « Reçu »
  const fait = await k.terminerTache(tb.id); // B : tâche cochée dans le cœur, copiée dans Notion (dominos de _cascade)
  await copierTache(fait.tache, 'faite');

  // dans Notion, les dominos ont joué
  assert.equal(page(M, tA).properties['Archivé'].checkbox, true, 'Notion : tâche A rangée par le domino de Reçu');
  assert.equal(page(M, rB).properties.Statut.select.name, 'Clos', 'Notion : attente B fermée par le domino de la tâche cochée');
  // C121 : le cœur applique lui-même les dominos, tout de suite (avant C121 il attendait la synchro : défaut de la relecture)
  assert.equal((await base.un('qg_taches', 'id', ta.id)).statut, 'supprimee', 'cœur : tâche A rangée sans attendre la synchro');
  assert.equal((await base.un('qg_relances', 'id', rb.id)).ferme_raison, 'tache_liee', 'cœur : attente B close sans attendre la synchro');

  // synchro Notion → cœur de l'accueil (toutes les 10 min) : en temps 1, elle tourne encore (filet) et n'a plus rien à ramener
  let p = null;
  assert.equal(synchroSiBesoin(k, { attendre: (x) => { p = x; } }), 'lancee');
  const bilan = await p;
  assert.ok(bilan && bilan.fermees === 0, 'synchro faite, rien à ramener (C121) : ' + JSON.stringify(bilan));
  assert.notEqual((await base.un('qg_taches', 'id', ta.id)).statut, 'ouverte', 'cœur : tâche A rangée aussi');
  assert.equal((await base.un('qg_relances', 'id', ra.id)).statut, 'fermee', 'cœur : attente A fermée (Reçu)');
  assert.equal((await base.un('qg_taches', 'id', tb.id)).statut, 'faite', 'cœur : tâche B cochée');
  assert.notEqual((await base.un('qg_relances', 'id', rb.id)).statut, 'ouverte', 'cœur : attente B fermée aussi');
});

test('RET3 temps 2 : la synchro Notion → cœur s’arrête (0 appel aux bases Liste et Relances, jamais une liste vide prise pour vraie)', async () => {
  C.imposerCopie(false);
  M.appels.length = 0;
  const N = await import('../api/_coeur/notion.js');
  await assert.rejects(() => N.lireNotionPourTransfert(), /Synchro Notion → cœur arrêtée/);
  assert.deepEqual(M.appels.filter((a) => a.url.includes('api.notion.com')), []);
});
