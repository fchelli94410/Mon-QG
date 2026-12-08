// Phase 2 (03/12/2026) : les outils de Claude lisent et écrivent d'abord dans le cœur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { baseMemoire } from '../api/_coeur/base.js';
import * as QG from '../api/_coeur/claude.js';

const neuve = () => { const b = baseMemoire(); QG.brancherBase(b); return b; };

test('Claude : une tâche naît dans le cœur, rattachée à son dossier, avec l’heure dans le détail', async () => {
  const b = neuve();
  const n = await QG.creerTache({ titre: 'Appeler Fabien pour le devis', detail: 'Devis toiture Arles', date: '2026-12-05', heure: '14:30', dossier_id: 'P-ARLES' });
  assert.equal(n.cree, true);
  const t = b.tables.qg_taches[0];
  assert.equal(t.dossier_id, 'P-ARLES');
  assert.equal(t.date, '2026-12-05');
  assert.match(t.detail, /Prévu à 14 h 30/);
  assert.equal(t.source, 'claude');
  // même titre au même instant : retrouvée, pas recréée
  const m = await QG.creerTache({ titre: 'Appeler Fabien pour le devis', date: '2026-12-05' });
  assert.equal(m.cree, false);
  assert.equal(b.tables.qg_taches.length, 1);
});

test('Claude : une tâche se retrouve par son id du cœur, par l’id de sa copie Notion, ou par un alias de doublon', async () => {
  const b = neuve();
  const { tache } = await QG.creerTache({ titre: 'Envoyer le bail signé', date: '2026-12-04' });
  await QG.lierNotion('qg_taches', tache.id, 'notion-1');
  assert.equal((await QG.tacheParId(tache.id)).id, tache.id);
  assert.equal((await QG.tacheParId('notion-1')).id, tache.id);
  await b.etatEcrire('alias:notion-2', { table: 'qg_taches', id: tache.id });
  assert.equal((await QG.tacheParId('notion-2')).id, tache.id);
  assert.equal(await QG.tacheParId('inconnu'), null);
  assert.equal((await QG.chercherTaches('bail signe')).length, 1);
});

test('Claude : cocher, déplacer, renommer, effacer passent par le cœur', async () => {
  const b = neuve();
  const { tache } = await QG.creerTache({ titre: 'Relire le compromis', date: '2026-12-04' });
  let t = await QG.modifierTache(tache, { date: '2026-12-08', titre: 'Relire le compromis Suffren' });
  assert.equal(t.date, '2026-12-08');
  assert.equal(t.titre, 'Relire le compromis Suffren');
  t = await QG.modifierTache(t, { date: null });
  assert.equal(t.date, null); // « Un jour »
  t = await QG.modifierTache(t, { fait: true });
  assert.equal(t.statut, 'faite');
  const { tache: autre } = await QG.creerTache({ titre: 'Commander le parquet', date: '2026-12-04' });
  assert.equal((await QG.modifierTache(autre, { effacer: true })).statut, 'supprimee');
  assert.ok(b.tables.qg_historique.length >= 4); // rien en silence
});

test('Claude : journée = tâches du jour, en retard, attentes arrivées à date', async () => {
  neuve();
  await QG.creerTache({ titre: 'Tâche du jour', date: '2026-12-04' });
  await QG.creerTache({ titre: 'Tâche en retard', date: '2026-12-01' });
  await QG.creerTache({ titre: 'Tâche plus tard', date: '2026-12-10' });
  await QG.creerRelance({ objet: 'Devis plombier', contact: 'Marc', envoye_le: '2026-11-20', prochaine: '2026-12-03' });
  await QG.creerRelance({ objet: 'Réponse notaire', contact: 'Maître Durand', envoye_le: '2026-12-02', prochaine: '2026-12-09' });
  const j = await QG.journee('2026-12-04');
  assert.deepEqual(j.du_jour.map((t) => t.titre), ['Tâche du jour']);
  assert.deepEqual(j.en_retard.map((t) => t.titre), ['Tâche en retard']);
  assert.deepEqual(j.a_relancer.map((r) => r.objet), ['Devis plombier']);
  const o = await QG.relancesOuvertes('2026-12-04');
  assert.equal(o.a_relancer.length, 1);
  assert.equal(o.en_attente.length, 1);
});

test('Claude : attente sans date = 5 jours ouvrés ; relancée = +1 ; répondue = fermée', async () => {
  neuve();
  const { relance } = await QG.creerRelance({ objet: 'Attestation AG2R', contact: 'AG2R', envoye_le: '2026-12-04' });
  assert.equal(relance.prochaine, '2026-12-11'); // vendredi 04/12 + 5 jours ouvrés
  let r = await QG.modifierRelance(relance, 'relance');
  assert.equal(r.nb_relances, 1);
  r = await QG.modifierRelance(r, 'date', { prochaine: '2026-12-20' });
  assert.equal(r.prochaine, '2026-12-20');
  r = await QG.modifierRelance(r, 'repondu');
  assert.equal(r.statut, 'fermee');
  assert.equal(r.ferme_raison, 'reponse');
});

test('Claude : les tâches ouvertes sont regroupées par dossier', async () => {
  neuve();
  await QG.creerTache({ titre: 'Signer chez le notaire', date: '2026-12-04', dossier_id: 'P1' });
  await QG.creerTache({ titre: 'Payer la taxe foncière', date: '2026-12-04' });
  const g = await QG.tachesParDossier();
  assert.deepEqual(Object.keys(g), ['P1']);
});

test('Mail → tâche : naît dans le cœur, un seul exemplaire par mail ; les mails automatiques font une seule tâche', async () => {
  const b = neuve();
  const f0 = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 503, json: async () => ({}), text: async () => '' }); // Notion injoignable : la copie échoue, la tâche reste
  try {
    const { tacheDuMail } = await import('../api/_mailtache.js');
    const m = { id: 'AAMkMAIL0000000000001', subject: 'Devis toiture', from: { emailAddress: { name: 'Fabien Roux', address: 'fabien@roux.fr' } }, webLink: 'https://outlook/1' };
    const r1 = await tacheDuMail(m, 'Répondre au devis');
    const r2 = await tacheDuMail(m, 'Répondre au devis');
    assert.equal(r2.deja, true);
    assert.equal(b.tables.qg_taches.length, 1);
    assert.equal(b.tables.qg_taches[0].source_id, 'outlook:AAMkMAIL0000000000001');
    assert.equal(r1.id, b.tables.qg_taches[0].id);
    const amz = (n) => ({ id: 'AAMkAMZ00000000000000' + n, subject: 'Votre retour ' + n, from: { emailAddress: { name: 'Amazon', address: 'retour@amazon.fr' } } });
    await tacheDuMail(amz(1), null);
    await tacheDuMail(amz(2), null);
    const g = b.tables.qg_taches.filter((t) => t.groupe);
    assert.equal(g.length, 1);
    assert.equal(g[0].nb_groupe, 2);
    assert.match(g[0].titre, /2 retours/);
  } finally { globalThis.fetch = f0; }
});

test('Date limite d’un mail (03/12) : > 7 jours = échéance + tâche 7 jours avant ; ≤ 7 jours = tâche la veille ; floue = aujourd’hui', async () => {
  const { planDuMail } = await import('../api/_mailtache.js');
  assert.deepEqual(planDuMail('2026-12-31', '2026-12-03'), { date: '2026-12-24', echeance: '2026-12-31' });
  assert.deepEqual(planDuMail('2026-12-08', '2026-12-03'), { date: '2026-12-07', echeance: null });
  assert.deepEqual(planDuMail('2026-12-03', '2026-12-03'), { date: '2026-12-03', echeance: null }); // la veille est passée
  assert.deepEqual(planDuMail('2026-11-30', '2026-12-03'), { date: '2026-12-03', echeance: null }); // date passée : ignorée
  assert.deepEqual(planDuMail(null, '2026-12-03'), { date: '2026-12-03', echeance: null });
  assert.deepEqual(planDuMail('le 10', '2026-12-03'), { date: '2026-12-03', echeance: null });
});

test('Mail avec date limite lointaine : une échéance naît dans le cœur, la tâche est datée 7 jours avant', async () => {
  const b = neuve();
  const { jourParis, ajouterJours } = await import('../api/_coeur/dates.js');
  const f0 = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 503, json: async () => ({}), text: async () => '' });
  try {
    const { tacheDuMail } = await import('../api/_mailtache.js');
    const limite = ajouterJours(jourParis(), 20);
    const m = { id: 'AAMkLIMITE00000000001', subject: 'Retrait des actifs', from: { emailAddress: { name: 'Maître Durand', address: 'durand@notaires.fr' } } };
    const r = await tacheDuMail(m, 'Retire tes actifs de Binance', limite);
    assert.ok(r.echeance);
    const e = b.tables.qg_relances[0];
    assert.equal(e.genre, 'echeance');
    assert.equal(e.prochaine, limite);
    assert.equal(b.tables.qg_taches[0].date, ajouterJours(limite, -7));
    assert.match(b.tables.qg_taches[0].detail, /date limite le/);
    const r2 = await tacheDuMail(m, 'Retire tes actifs de Binance', limite);
    assert.equal(r2.deja, true);
    assert.equal(b.tables.qg_relances.length, 1);
  } finally { globalThis.fetch = f0; }
});

test('Claude : une échéance se crée avec sa date butoir', async () => {
  const b = neuve();
  const n = await QG.creerRelance({ objet: 'Déclarer la taxe foncière', prochaine: '2026-12-20', genre: 'echeance' });
  assert.equal(n.cree, true);
  assert.equal(b.tables.qg_relances[0].genre, 'echeance');
  assert.equal(b.tables.qg_relances[0].prochaine, '2026-12-20');
});

test('Document déposé sur un extranet (syndic) : tâche « Récupérer le document » dans 3 jours ouvrés, une seule fois', async () => {
  const b = neuve();
  const { documentDepose, estDocumentDepose, lienExtranet } = await import('../api/_coeur/sites.js');
  const mail = { id: 'AAMkYS000000000000001', de: 'no-reply@crypto-extranet.com', de_nom: 'YS IMMOBILIER', objet: 'Vous disposez de 1 nouveau(x) document(s)',
    texte: '<https://ys-immobilier.crypto-extranet.com/api/clients/ys-immobilier/organization_logo.png> Bonjour, Nous vous informons de la disponibilité de 1 nouveau(x) document(s) sur votre extranet https://ys-immobilier.crypto-extranet.com.' };
  assert.equal(estDocumentDepose(mail), true);
  assert.equal(estDocumentDepose({ objet: 'Votre facture Freebox est disponible' }), false);
  assert.equal(lienExtranet(mail.texte), 'https://ys-immobilier.crypto-extranet.com');
  const t = await documentDepose(QG.k(), mail, '2026-12-03');
  assert.match(t, /Récupérer le document déposé par YS IMMOBILIER/);
  assert.equal(b.tables.qg_taches[0].date, '2026-12-08'); // jeudi 03/12 + 3 jours ouvrés
  assert.equal(await documentDepose(QG.k(), mail, '2026-12-03'), null);
  assert.equal(b.tables.qg_taches.length, 1);
});
