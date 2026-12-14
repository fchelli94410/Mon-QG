// C121 (RET3 temps 2, décision C91, G54) : le cœur applique lui-même les dominos tâche ↔ attente (api/_coeur/dominosCoeur.js,
// règles de public/dominos.js). Prouvé copie Notion allumée (temps 1 : Notion refait les mêmes dominos par _cascade, la synchro
// ne change plus rien) ET coupée (temps 2 : le cœur seul). Faux Notion (tests/faux.js), base en mémoire : aucune vraie donnée.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { creerMonde, installer, ajouterItem, ajouterRelance, page, LISTE, RELANCES, JOURNAL } from './faux.js';

process.env.NOTION_TOKEN = 'x';
process.env.NOTION_DATA_SOURCE_ID = LISTE;
process.env.NOTION_RELANCES_ID = RELANCES;
process.env.NOTION_JOURNAL_ID = JOURNAL;

const M = creerMonde();
installer(M);
const C = await import('../api/_coeur/copieNotion.js');
const { brancherRappels } = await import('../api/_cascade.js');
const { baseMemoire } = await import('../api/_coeur/base.js');
const { coeur } = await import('../api/_coeur/index.js');
const { agir } = await import('../api/_coeur/api.js');
const { synchroniser } = await import('../api/_coeur/transfert.js');
const { lireNotionPourTransfert } = await import('../api/_coeur/notion.js');
const { jourParis, ajouterJours } = await import('../api/_coeur/dates.js');
const QG = await import('../api/_coeur/claude.js');
const { OUTILS } = await import('../api/_outils_dossiers.js');
const { RAISON } = await import('../api/_coeur/dominosCoeur.js');
brancherRappels(() => {});
after(() => { C.imposerCopie(null); C.imposerLecture(null); QG.brancherBase(null); brancherRappels(null); });

const auj = jourParis();
const avant = new Date(Date.now() - 3600000).toISOString();
const ouverteN = (id) => ['En attente', 'Relancé'].includes(page(M, id).properties.Statut.select.name);
const archiveeN = (id) => page(M, id).properties['Archivé'].checkbox;
const un = (base, table, id) => base.un(table, 'id', id);

// Une tâche « relancer X » et l'attente de X, liées par la règle prudente de lies() (contact + mot d'attente) ; copie Notion si allumée
async function paire(base, nom, copie, { date = auj } = {}) {
  const titre = 'Relancer ' + nom;
  const tN = copie ? ajouterItem(M, { title: titre, type: 'Tâche', date }) : null;
  const rN = copie ? ajouterRelance(M, { dossier: nom, contact: nom, statut: 'En attente', envoye_le: '2026-12-01', prochaine_relance: ajouterJours(auj, 2) }) : null;
  const t = await base.inserer('qg_taches', { cle: 'c-' + nom, titre, statut: 'ouverte', date, notion_id: tN, cree_le: avant, maj: avant });
  const r = await base.inserer('qg_relances', { cle: 'r-' + nom, objet: nom, contact: nom, genre: 'attente', statut: 'ouverte', envoye_le: '2026-12-01', prochaine: ajouterJours(auj, 2), nb_relances: 0, notion_id: rN, cree_le: avant, maj: avant });
  return { t: t.id, r: r.id, tN, rN };
}

// Cœur et Notion d'accord : même état ouvert / fermé pour chaque tâche et chaque attente copiée
async function accord(base, paires) {
  for (const p of paires) {
    if (!p.tN) continue;
    const t = await un(base, 'qg_taches', p.t), r = await un(base, 'qg_relances', p.r);
    assert.equal(t.statut === 'ouverte', !archiveeN(p.tN), 'tâche ' + t.titre + ' : cœur et Notion d’accord');
    assert.equal(r.statut === 'ouverte', ouverteN(p.rN), 'attente ' + r.objet + ' : cœur et Notion d’accord');
  }
}

for (const copie of [true, false]) {
  const nom = copie ? 'copie Notion allumée (temps 1)' : 'copie Notion coupée (temps 2)';
  test(`C121 ${nom} : D1 faite et effacée, D2, D3, D6 Reçu et Clos, D7 désarchiver, synchro idempotente`, async () => {
    C.imposerCopie(copie); C.imposerLecture(true); M.appels.length = 0;
    const base = baseMemoire();
    const k = coeur({ qui: 'test', base });
    const sfx = copie ? 'Un' : 'Deux';
    const A = await paire(base, 'Notaire Dupontel' + sfx, copie);
    const B = await paire(base, 'Plombier Martineau' + sfx, copie);
    const D = await paire(base, 'Garage Lemercier' + sfx, copie);
    const E = await paire(base, 'Syndic Rousselot' + sfx, copie);
    const F = await paire(base, 'Banque Valentini' + sfx, copie);

    // D1 : tâche faite → attente liée close (« tache_liee ») ; effacée → idem
    assert.equal((await agir({ action: 'faite', id: A.t }, k)).ok, true);
    let rA = await un(base, 'qg_relances', A.r);
    assert.equal(rA.statut, 'fermee', 'D1 faite : attente close dans le cœur, tout de suite');
    assert.equal(rA.ferme_raison, RAISON);
    await agir({ action: 'effacer', id: B.t }, k);
    assert.equal((await un(base, 'qg_relances', B.r)).ferme_raison, RAISON, 'D1 effacée');
    if (copie) { assert.equal(ouverteN(A.rN), false, 'Notion : attente A close par _cascade'); assert.equal(ouverteN(B.rN), false); }

    // D2 : tâche remise → l'attente close avec elle se rouvre
    await agir({ action: 'annuler', id: A.t }, k);
    rA = await un(base, 'qg_relances', A.r);
    assert.equal(rA.statut, 'ouverte', 'D2 : attente rouverte dans le cœur');
    assert.equal(rA.ferme_raison, null);
    if (copie) assert.equal(ouverteN(A.rN), true, 'Notion : attente A rouverte aussi');

    // D3 : tâche déplacée à un jour → l'attente liée prend le même jour
    const jour = ajouterJours(auj, 5);
    await agir({ action: 'deplacer', id: A.t, date: jour }, k);
    assert.equal((await un(base, 'qg_relances', A.r)).prochaine, jour, 'D3 : même jour dans le cœur');
    if (copie) assert.equal(page(M, A.rN).properties['Prochaine relance'].date.start, jour, 'D3 : même jour dans Notion');
    await agir({ action: 'deplacer', id: A.t, date: null }, k); // « Un jour » : l'attente garde sa date
    assert.equal((await un(base, 'qg_relances', A.r)).prochaine, jour);

    // D6 : « Reçu » → la tâche « relancer » liée est rangée (effacée, pas faite)
    await agir({ action: 'relance_reponse', id: D.r }, k);
    assert.equal((await un(base, 'qg_taches', D.t)).statut, 'supprimee', 'D6 Reçu : tâche rangée dans le cœur');
    if (copie) assert.equal(archiveeN(D.tN), true, 'Notion : tâche D rangée aussi');
    // D6 : « Abandonner » (Clos) → idem
    await agir({ action: 'relance_abandon', id: E.r }, k);
    assert.equal((await un(base, 'qg_taches', E.t)).statut, 'supprimee', 'D6 Clos');
    // D7 : attente désarchivée (8 jours) → la tâche rangée avec elle revient
    assert.equal((await agir({ action: 'desarchiver', id: E.r }, k)).ok, true);
    assert.equal((await un(base, 'qg_relances', E.r)).statut, 'ouverte');
    assert.equal((await un(base, 'qg_taches', E.t)).statut, 'ouverte', 'D7 : tâche remise dans le cœur');
    if (copie) { assert.equal(ouverteN(E.rN), true); assert.equal(archiveeN(E.tN), false, 'Notion : tâche E remise aussi (D7 de _cascade)'); }
    // une tâche cochée FAITE entre-temps ne revient jamais
    await agir({ action: 'relance_abandon', id: F.r }, k);
    const tF = await un(base, 'qg_taches', F.t);
    await base.modifier('qg_taches', F.t, { statut: 'faite' }, tF.version);
    await agir({ action: 'desarchiver', id: F.r }, k);
    assert.equal((await un(base, 'qg_taches', F.t)).statut, 'faite', 'D7 : une tâche faite reste faite');

    // les effets du cœur ne sont jamais recopiés vers Notion : une seule note « Fermée avec » par attente close
    if (copie) assert.equal((page(M, B.rN).properties.Notes.rich_text.map((x) => x.plain_text).join('').match(/Fermée avec/g) || []).length, 1, 'une seule note dans Notion');

    if (copie) {
      // synchro Notion → cœur (filet de temps 1) : plus rien à ramener, et deux fois de suite rien ne change
      const photo = JSON.stringify([base.tables.qg_taches, base.tables.qg_relances].map((l) => l.map((x) => [x.id, x.statut, x.date || x.prochaine || null])));
      for (let i = 0; i < 2; i++) {
        const b = await synchroniser(k, await lireNotionPourTransfert(), auj);
        assert.equal(b.fermees, 0, 'synchro ' + (i + 1) + ' : rien à fermer ' + JSON.stringify(b));
        assert.equal(b.deplacees, 0);
        assert.equal(b.taches.creees + b.relances.creees, 0, 'rien de recréé');
      }
      assert.equal(JSON.stringify([base.tables.qg_taches, base.tables.qg_relances].map((l) => l.map((x) => [x.id, x.statut, x.date || x.prochaine || null]))), photo, 'synchro idempotente');
      await accord(base, [A, B, D, E]);
    } else {
      assert.equal(M.appels.filter((a) => a.url.includes('api.notion.com')).length, 0, 'copie coupée : aucun appel à Notion');
      await assert.rejects(() => lireNotionPourTransfert(), /arrêtée/, 'temps 2 : la synchro ne tourne plus, le cœur suffit');
    }
  });
}

test('C121 : la synchro ne refait aucun domino ({ dominos: false }) et ramène chaque fermeture de Notion une par une', async () => {
  C.imposerCopie(true); C.imposerLecture(true);
  const base = baseMemoire();
  const k = coeur({ qui: 'test', base });
  const A = await paire(base, 'Notaire Fauconnet', true);
  // tâche cochée dans Notion seulement (ancien chemin) : la relance liée n'est PAS fermée dans Notion ici
  page(M, A.tN).properties['Archivé'].checkbox = true;
  page(M, A.tN).properties['Fait le'] = { date: { start: auj } };
  const b = await synchroniser(k, await lireNotionPourTransfert(), auj);
  assert.equal(b.fermees, 1);
  assert.equal((await un(base, 'qg_taches', A.t)).statut, 'faite');
  assert.equal((await un(base, 'qg_relances', A.r)).statut, 'ouverte', 'pas de D1 refait par la synchro : seul Notion fait foi pour l’attente');
  await accord(base, [A]);
});

test('C121 : un seul niveau (pas de cascade en chaîne)', async () => {
  C.imposerCopie(false); C.imposerLecture(true);
  const base = baseMemoire();
  const k = coeur({ qui: 'test', base });
  const P = await paire(base, 'Cabinet Lefebvre', false);
  // une 2e tâche liée à la même attente : D1 ferme l'attente ; D6 de cette fermeture ne doit PAS ranger l'autre tâche
  const t2 = await base.inserer('qg_taches', { cle: 'c-lef2', titre: 'Rappeler Lefebvre pour le devis', statut: 'ouverte', date: auj });
  await k.terminerTache(P.t);
  assert.equal((await un(base, 'qg_relances', P.r)).statut, 'fermee');
  assert.equal((await un(base, 'qg_taches', t2.id)).statut, 'ouverte', 'aucune cascade en chaîne');
  // une échéance n'est jamais touchée (sa date limite ne suit pas une tâche)
  const e = await base.inserer('qg_relances', { cle: 'e-lef', objet: 'Cabinet Lefebvre', contact: 'Cabinet Lefebvre', genre: 'echeance', statut: 'ouverte', prochaine: auj });
  await k.rouvrirTache(P.t);
  await k.deplacerTache(P.t, ajouterJours(auj, 9));
  assert.equal((await un(base, 'qg_relances', e.id)).prochaine, auj, 'échéance jamais déplacée');
  assert.equal((await un(base, 'qg_relances', P.r)).prochaine, ajouterJours(auj, 9), 'l’attente, elle, suit');
});

test('C121 : « Changer » tâche ↔ attente sans domino (l’attente neuve reste ouverte, la tâche neuve aussi)', async () => {
  C.imposerCopie(false); C.imposerLecture(true);
  const base = baseMemoire();
  QG.brancherBase(base);
  const k = coeur({ qui: 'test', base });
  // tâche → attente : ajouter_relance avec « tache » (outil de Claude)
  const t = await base.inserer('qg_taches', { cle: 'c-dum', titre: 'Relancer Garage Dumoulin', statut: 'ouverte', date: auj });
  const res = await OUTILS.find((o) => o.name === 'ajouter_relance').run({ dossier: 'Garage Dumoulin', contact: 'Garage Dumoulin <garage@exemple.invalid>', tache: t.id, forcer: true });
  assert.equal(res.cree, true, JSON.stringify(res));
  assert.equal((await un(base, 'qg_taches', t.id)).statut, 'supprimee', 'la tâche remplacée est rangée');
  const neuve = base.tables.qg_relances.find((r) => r.objet === 'Garage Dumoulin');
  assert.equal(neuve.statut, 'ouverte', 'sans domino : l’attente neuve n’est pas fermée par la tâche rangée');
  // attente → tâche (C119, « À qui envoyer… ? » Oui) : la tâche « Relancer : … » n'est pas rangée par la fermeture
  const r = await base.inserer('qg_relances', { cle: 'r-mor', objet: 'Atelier Morvan', contact: 'Atelier Morvan', genre: 'attente', statut: 'ouverte', prochaine: auj });
  await k.executer({ type: 'adresse_relance', relance: r.id, objet: 'Atelier Morvan', prochaine: auj }, 'Oui');
  assert.equal((await un(base, 'qg_relances', r.id)).ferme_raison, 'tache');
  const nt = base.tables.qg_taches.find((x) => /Atelier Morvan/.test(x.titre));
  assert.equal(nt.statut, 'ouverte', 'la tâche qui remplace l’attente reste ouverte');
  QG.brancherBase(null);
});

test('C121 : D7 « Annuler » d’un « Fait seul » remet la tâche rangée avec l’attente', async () => {
  C.imposerCopie(false); C.imposerLecture(true);
  const base = baseMemoire();
  const k = coeur({ qui: 'test', base });
  const P = await paire(base, 'Cabinet Vasseur', false);
  const { noterFaitSeul, annulerFaitSeul } = await import('../api/_coeur/faitSeul.js');
  const r0 = await un(base, 'qg_relances', P.r);
  const h = await noterFaitSeul(base, { id: P.r, rc_id: P.r, statut: 'En attente', dossier: r0.objet }, { resume: 'réponse inventée', elements: [] });
  await k.fermerRelance(P.r, 'reponse');
  assert.equal((await un(base, 'qg_taches', P.t)).statut, 'supprimee', 'D6');
  const a = await annulerFaitSeul(base, h.id);
  assert.equal(a.ok, true, JSON.stringify(a));
  assert.equal((await un(base, 'qg_relances', P.r)).statut, 'ouverte');
  assert.equal((await un(base, 'qg_taches', P.t)).statut, 'ouverte', 'D7 : la tâche revient');
  // dernière fermeture venue d'une tâche (D1) : rien à remettre à la réouverture suivante
  await k.terminerTache(P.t);
  await annulerFaitSeul(base, (await noterFaitSeul(base, { id: P.r, rc_id: P.r, statut: 'En attente' }, { resume: 'x', elements: [] })).id);
  assert.equal((await un(base, 'qg_taches', P.t)).statut, 'faite', 'une tâche faite ne revient pas');
});

test('C121 (M1) : une fusion ne refait aucun domino, ni dans le cœur ni dans la copie Notion', async () => {
  C.imposerCopie(true); C.imposerLecture(true);
  const base = baseMemoire();
  const k = coeur({ qui: 'test', base });
  const P = await paire(base, 'Notaire Hautecoeur', true);
  const g = await base.inserer('qg_taches', { cle: 'c-hautg', titre: 'Appeler le notaire pour l’acte', statut: 'ouverte', date: auj });
  assert.equal((await agir({ action: 'reunir', id: P.t, avec: g.id }, k)).ok, true);
  assert.equal((await un(base, 'qg_taches', P.t)).statut, 'supprimee');
  assert.equal((await un(base, 'qg_relances', P.r)).statut, 'ouverte', 'cœur : attente gardée');
  assert.equal(archiveeN(P.tN), true, 'Notion : tâche réunie rangée');
  assert.equal(ouverteN(P.rN), true, 'Notion : attente gardée (copie sans domino)');
});

test('C121 (M3) : un geste de robot ne fait aucun domino (cœur « garde », copie Notion sans domino)', async () => {
  C.imposerCopie(true); C.imposerLecture(true);
  const base = baseMemoire();
  const robot = coeur({ qui: 'garde', base });
  const P = await paire(base, 'Plombier Robotier', true);
  const r = await robot.terminerTache(P.t);
  const { copierTache } = await import('../api/_coeur/miroir.js');
  await copierTache(r.tache, 'faite', { dominos: false });
  assert.equal((await un(base, 'qg_relances', P.r)).statut, 'ouverte', 'cœur : attente restée ouverte');
  assert.equal(archiveeN(P.tN), true);
  assert.equal(ouverteN(P.rN), true, 'Notion : attente restée ouverte');
  // technique.sortirTachesRobots : coche sans domino
  const { sortirTachesRobots } = await import('../api/_coeur/technique.js');
  const k = coeur({ qui: 'test', base });
  const Q = await paire(base, 'Syndic Robotier', false);
  await base.modifier('qg_taches', Q.t, { source: 'robot' }, (await un(base, 'qg_taches', Q.t)).version);
  await sortirTachesRobots({ base, terminerTache: k.terminerTache, copier: async () => null });
  assert.equal((await un(base, 'qg_taches', Q.t)).statut, 'faite');
  assert.equal((await un(base, 'qg_relances', Q.r)).statut, 'ouverte', 'robot de nuit : aucun domino');
});

test('C121 (M2, F1, M4) : repère gardé si la remise échoue, ligne changée jamais remise, attente close par sa tâche désarchivée', async () => {
  C.imposerCopie(false); C.imposerLecture(true);
  const base = baseMemoire();
  const k = coeur({ qui: 'test', base });
  // M2 : conflit de version à la 1re remise → 2e essai, remise faite, repère vidé
  const P = await paire(base, 'Cabinet Conflit', false);
  await k.terminerTache(P.t);
  const vrai = base.modifier;
  let coups = 0;
  base.modifier = async (table, id, patch, v) => { if (table === 'qg_relances' && patch.statut === 'ouverte' && !coups++) throw Object.assign(new Error('modifié entre-temps'), { concurrence: true }); return vrai.call(base, table, id, patch, v); };
  await k.rouvrirTache(P.t);
  base.modifier = vrai;
  assert.equal(coups, 2, 'un essai de plus');
  assert.equal((await un(base, 'qg_relances', P.r)).statut, 'ouverte', 'remise au 2e essai');
  assert.deepEqual(base.kv.get('dominos:' + P.t).relances, [], 'id remis = retiré du repère');
  // remise impossible (doublon ouvert de même clé) : l'id reste dans le repère
  await k.terminerTache(P.t);
  await base.inserer('qg_relances', { cle: 'r-Cabinet Conflit', objet: 'Doublon inventé', genre: 'attente', statut: 'ouverte' });
  await k.rouvrirTache(P.t);
  assert.equal((await un(base, 'qg_relances', P.r)).statut, 'fermee');
  assert.deepEqual(base.kv.get('dominos:' + P.t).relances.map((e) => e.id), [P.r], 'pas remise = gardée dans le repère');
  // F1 : tâche rangée par D6 puis changée à la main : jamais remise par D7
  const Q = await paire(base, 'Garage Changeant', false);
  await agir({ action: 'relance_abandon', id: Q.r }, k);
  const tq = await un(base, 'qg_taches', Q.t);
  await base.modifier('qg_taches', Q.t, { detail: 'note ajoutée après' }, tq.version);
  await agir({ action: 'desarchiver', id: Q.r }, k);
  assert.equal((await un(base, 'qg_taches', Q.t)).statut, 'supprimee', 'ligne changée depuis le domino : laissée');
  // M4 : attente close avec sa tâche (« tache_liee ») : se désarchive, et quitte le repère de la tâche
  const R = await paire(base, 'Banque Desarchive', false);
  await k.terminerTache(R.t);
  const d = await agir({ action: 'desarchiver', id: R.r }, k);
  assert.equal(d.ok, true, JSON.stringify(d));
  assert.match(d.message, /attends de nouveau/);
  assert.equal((await un(base, 'qg_relances', R.r)).statut, 'ouverte');
  assert.deepEqual(base.kv.get('dominos:' + R.t).relances, [], 'repère de la tâche consommé');
  // Relecture 2 (M-a) : sans mot d'attente, la règle « même texte » de lies() joue toujours (« Fait, j'attends ») ;
  // une tâche sans rapport ne ferme rien
  const t = await base.inserer('qg_taches', { cle: 'c-f3', titre: 'Acheter du pain', statut: 'ouverte', date: auj });
  await k.terminerTache(t.id);
  const memeTexte = await base.inserer('qg_relances', { cle: 'r-mt', objet: 'Envoyer le dossier complet à la banque', contact: '', statut: 'ouverte', prochaine: auj });
  const t2 = await base.inserer('qg_taches', { cle: 'c-mt', titre: 'Envoyer le dossier complet à la banque', statut: 'ouverte', date: auj });
  await k.terminerTache(t2.id);
  assert.equal((await un(base, 'qg_relances', memeTexte.id)).statut, 'fermee', 'même texte : fermée comme dans public/dominos.js');
  await k.rouvrirTache(t2.id);
  assert.equal((await un(base, 'qg_relances', memeTexte.id)).statut, 'ouverte', 'Remis : rouverte');
});
