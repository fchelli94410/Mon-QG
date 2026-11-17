// Rafraîchissement automatique (17/11) : une tâche changée AILLEURS (Claude, Notion, autre appareil) doit se mettre à jour
// à l'écran sans rechargement manuel : au retour dans l'appli, juste après une action, et toutes les 30 s.
// Cas de référence : « voir booking pour bail mobilite » déplacée au 21/11 sort de « Ta priorité » et de « En retard ».
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { Q, vider, monde, attendre, revenir, quitter, minuteries, appelsEcran } from './telephone.js';
import { ajouterItem, page } from './faux.js';

const S = Q.S;
const ajd = Q.auj();
const decale = (n) => { const d = new Date(ajd + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const avantHier = decale(-2);
// le 21/11 (cas de Franck) ; si on est déjà après, une date toujours dans le futur
const le21 = ajd < '2026-11-21' ? '2026-11-21' : decale(4);
const TITRE = 'voir booking pour bail mobilite';

beforeEach(async () => {
  vider();
  for (const e of Q.JV.entrees()) Q.JV.oublier(e.k, e.id);
  Q.retires.clear(); Q.P.toast = null; S.ecran = 'placard'; S.items = []; S.home = null; S.attente = {};
  Q.libererGestes(); Q.RAF.retour = 0; Q.RAF.vol = false; Q.RAF.encore = false;
  try { localStorage.setItem('qg2_brief', JSON.stringify(ajd)); } catch { /* rien */ }
});

// « Comme Franck voit l'écran »
const priorite = () => (Q.priorites()[0] || {}).titre;
const enRetard = () => Q.priorites().filter((c) => c.etiquette === 'En retard' || c.genre === 'traine').map((c) => c.titre);
// Claude (outil modifier_tache) ou Notion change la date directement dans la base, sans passer par l'écran
const deplacerAilleurs = (id, jour) => {
  const p = page(monde(), id);
  p.properties.Date = { date: { start: jour, end: null } };
  p.last_edited_time = monde().horloge();
};
const preparer = async () => {
  const id = ajouterItem(monde(), { title: TITRE, date: avantHier, case: 1 });
  ajouterItem(monde(), { title: 'Appeler le plombier', date: ajd, case: 4 });
  await Q.charger();
  assert.equal(priorite(), TITRE, 'au départ : « Ta priorité »');
  assert.ok(enRetard().includes(TITRE), 'au départ : « En retard »');
  assert.match(Q.ecranPlacard(), new RegExp(TITRE), 'au départ : visible sur l’accueil');
  return id;
};
const disparue = (comment) => {
  assert.notEqual(priorite(), TITRE, comment + ' : plus dans « Ta priorité »');
  assert.ok(!enRetard().includes(TITRE), comment + ' : plus dans « En retard »');
  assert.doesNotMatch(Q.ecranPlacard(), new RegExp(TITRE), comment + ' : plus sur l’accueil');
  assert.equal(S.items.find((x) => x.title === TITRE).date.start, le21, comment + ' : nouvelle date à l’écran');
};

for (const comment of ['visibilitychange', 'focus', 'pageshow']) {
  test(`retour dans l'appli (${comment}) : la tâche déplacée au 21/11 par Claude disparaît sans rechargement manuel`, async () => {
    const id = await preparer();
    if (comment !== 'focus') quitter(); // Franck part dans Claude… (sur ordinateur, la fenêtre reste visible : seul focus revient)
    deplacerAilleurs(id, le21); // …qui déplace la tâche au 21/11
    revenir(comment);
    await attendre(80);
    disparue(comment);
  });
}

test('retour : focus + pageshow + visibilitychange ensemble = un seul rechargement', async () => {
  await preparer();
  quitter();
  const avant = appelsEcran.filter((a) => a.url === '/api/items').length;
  revenir('visibilitychange'); revenir('focus'); revenir('pageshow');
  await attendre(80);
  assert.equal(appelsEcran.filter((a) => a.url === '/api/items').length - avant, 1);
});

test('après une action dans l’appli : tout est rechargé tout de suite (même ce que Claude a changé entre-temps)', async () => {
  const id = await preparer();
  const autre = S.items.find((x) => x.title === 'Appeler le plombier').id;
  deplacerAilleurs(id, le21); // changé ailleurs, pendant que l'écran est ouvert
  await Q.modifier(autre, { case: 2 }); // Franck agit sur une autre tâche
  await attendre(400);
  const i = appelsEcran.findIndex((a) => a.method === 'PATCH' && a.url.startsWith('/api/item?'));
  assert.ok(i > -1 && appelsEcran.slice(i + 1).some((a) => a.url === '/api/items'), 'rechargement après l’écriture');
  disparue('après une action');
});

test('après une relance ou une fiche modifiée : rechargement aussi ; pas après une simple proposition de Claude', async () => {
  await preparer();
  const n = () => appelsEcran.filter((a) => a.url === '/api/items').length;
  let avant = n();
  Q.apresEcriture('/api/relance?id=x'); await attendre(400);
  assert.equal(n() - avant, 1, 'relance');
  avant = n();
  Q.apresEcriture('/api/journal?id=x'); Q.apresEcriture('/api/item?id=y'); await attendre(400);
  assert.equal(n() - avant, 1, 'deux écritures rapprochées = un seul rechargement');
  avant = n();
  Q.apresEcriture('/api/items?op=proposer'); await attendre(400);
  assert.equal(n() - avant, 0, 'proposition = rien à recharger');
});

test('écran ouvert : rechargement toutes les 30 s', async () => {
  const id = await preparer();
  const m = minuteries.find((x) => x.f === Q.ticRafraichir);
  assert.ok(m, 'minuterie de rafraîchissement installée');
  assert.equal(m.ms, 30000);
  deplacerAilleurs(id, le21);
  assert.equal(m.f(), true, 'le tic recharge');
  await attendre(80);
  disparue('30 s');
});

test('30 s : pas de rechargement pendant une saisie ou un geste', async () => {
  await preparer();
  S.ecran = 'ecrire';
  assert.equal(Q.ticRafraichir(), false, 'saisie');
  S.ecran = 'placard'; Q.P.drag = true;
  assert.equal(Q.ticRafraichir(), false, 'glissement en cours');
  Q.P.drag = false;
  assert.equal(Q.ticRafraichir(), true);
  await attendre(80);
});

test('un glissement coupé par la sortie de l’appli ne bloque plus l’écran au retour', async () => {
  const id = await preparer();
  Q.P.drag = true; Q.P.touche = true; // doigt posé sur la tâche, puis départ vers Claude sans « lâcher »
  quitter();
  assert.equal(Q.P.drag, false, 'geste libéré à la sortie');
  deplacerAilleurs(id, le21);
  revenir('visibilitychange');
  await attendre(80);
  disparue('après un geste coupé');
});
