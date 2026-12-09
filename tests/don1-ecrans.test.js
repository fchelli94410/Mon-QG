// DON1 (cahier agenda, l. 258 ; décision C87) : si une source D1, D3, D4 ou D6 ne répond pas, l'écran le dit en clair ; jamais
// une liste vide ni un faux zéro. Critères : 4 pannes simulées → 4 messages justes dans « À savoir » ; n = pannes + alertes ;
// 0 rouge pour une alerte ; 503 qui porte le message montré seul ; D3 entièrement illisible = « Je n'arrive pas à lire tes
// données » avec « Réessayer ». Base en mémoire, données inventées, aucun réseau (sans Outlook, l'agenda D4 n'est jamais lu).
import test from 'node:test';
import assert from 'node:assert/strict';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { jourParis, ajouterJours } from '../api/_coeur/dates.js';
import { lireVue, lecteurs } from '../api/_coeur/api.js';
import { accueil, etatErreur, esc } from '../public/accueil.js';
import { aSavoir, infosDe } from '../public/asavoir.js';
import { toutVoir } from '../public/tout.js';
import { pageAttends } from '../public/attends.js';
import { messageErreur } from '../public/jour.js';

const H = 3600e3;
const AUJ = jourParis();
const NOMS = ['Tri des mails', 'Mémoire et robots de nuit', 'Rangement de nuit des mails', 'Copie de la sauvegarde'];
const robots = (etats, quand = new Date().toISOString()) => ({ quand, jour: quand.slice(0, 10), robots: NOMS.map((nom, i) => ({ nom, etat: etats[i] || 'ok', quand, ...(etats[i] === 'rouge' ? { detail: 'passage raté' } : {}) })), rouges_du_jour: [] });
const triVieux = () => { const v = new Date(Date.now() - 2 * 24 * H).toISOString(); return { quand: v, statut: 'OK', ok_le: v }; };
const triFrais = () => { const n = new Date().toISOString(); return { quand: n, statut: 'OK', ok_le: n }; };
/** Lecture d'une vue avec les lecteurs Notion (dossiers, idées) remplacés : aucun réseau. */
async function vue(nom, base, params = {}) {
  const { projets, idees } = lecteurs;
  lecteurs.projets = async () => []; lecteurs.idees = async () => [];
  try { return await lireVue(nom, params, coeur({ base, qui: 'ecran' })); } finally { lecteurs.projets = projets; lecteurs.idees = idees; }
}
const sources = (v) => v.manque.map((m) => m.source).filter(Boolean).sort();

test('DON1 critère 1 : 4 pannes simulées (D1, D3, D4, D6) + 1 robot rouge → 4 messages justes dans « À savoir », n = pannes + alertes', async () => {
  const base = baseMemoire({ qg_taches: [{ id: 't1', cle: 'a', titre: 'Tâche inventée', statut: 'ouverte', date: AUJ }] });
  base.kv.set('tri:dernier', triVieux()); // D1 : tri pas passé depuis 2 jours
  base.kv.set('robots:etat', robots(['ok', 'ok', 'rouge', 'inconnu'])); // D6 : un robot inconnu ; MES4 : un robot rouge
  // D3 en partie : fiches des dossiers jamais copiées (« Dossiers ? ») ; D4 : pas d'Outlook dans les tests
  const v = await vue('jour', base);
  assert.deepEqual([...new Set(sources(v))], ['D1', 'D3', 'D4', 'D6']);
  assert.match(v.manque.find((m) => m.source === 'D1').texte, /^Mails non lus depuis le /);
  assert.match(v.manque.find((m) => m.source === 'D3').texte, /^Dossiers en cours : illisibles/);
  assert.equal(v.manque.find((m) => m.source === 'D4').texte, 'Agenda pas lu : les rendez-vous ne sont pas affichés.');
  assert.match(v.manque.find((m) => m.source === 'D6').texte, /^État des robots inconnu \(Copie de la sauvegarde\)/);
  assert.equal(v.alertes_robots.length, 1);
  const n = v.manque.length + v.alertes_robots.length;
  const page = aSavoir(v);
  assert.equal(infosDe(v).length, n, 'une ligne par information dans « À savoir »');
  for (const m of [...v.manque, ...v.alertes_robots]) assert.ok(page.includes(esc(m.texte)), `message dit : ${m.texte}`);
  const html = accueil(v);
  assert.match(html, new RegExp(`À savoir \\(${n}\\)`), 'n = pannes + alertes sur l’accueil');
  const bouton = html.match(/<button class="([^"]*)"[^>]*data-alertes>/);
  assert.ok(bouton && /\bligne-bleue\b/.test(bouton[1]), 'ligne bleue');
  assert.doesNotMatch(bouton[1], /rouge|retard|corail/, '0 rouge pour une alerte');
});

test('DON1 critère 2 : Tout voir dit les mêmes pannes communes que l’accueil (D1, D6, robot rouge), jamais une liste « à jour » muette', async () => {
  const base = baseMemoire({ qg_taches: [{ id: 't1', cle: 'a', titre: 'Tâche inventée', statut: 'ouverte', date: AUJ }] });
  base.kv.set('tri:dernier', triVieux());
  base.kv.set('robots:etat', robots(['rouge', 'ok', 'ok', 'inconnu']));
  const v = await vue('tout', base);
  assert.deepEqual(sources(v), ['D1', 'D6']);
  assert.equal(v.alertes_robots.length, 1);
  assert.match(toutVoir(v), new RegExp(`data-alertes>.*À savoir \\(${v.manque.length + 1}\\)`));
  // sources à jour : rien de plus que les lignes propres à Tout voir
  const ok = baseMemoire({ qg_taches: [] });
  ok.kv.set('tri:dernier', triFrais()); ok.kv.set('robots:etat', robots([]));
  const w = await vue('tout', ok);
  assert.deepEqual(w.manque, []); assert.deepEqual(w.alertes_robots, []);
  assert.doesNotMatch(toutVoir(w), /À savoir/);
});

test('DON1 critère 3 : J’attends dit « Mails non lus depuis … » quand le tri ne passe plus (aucune attente fermée seule) ; pas les robots', async () => {
  const base = baseMemoire({ qg_taches: [], qg_relances: [{ id: 'a', objet: 'Devis inventé', genre: 'attente', statut: 'ouverte', envoye_le: ajouterJours(AUJ, -3), prochaine: ajouterJours(AUJ, 3), version: 1, cree_le: `${AUJ}T08:00:00Z` }] });
  base.kv.set('tri:dernier', triVieux());
  base.kv.set('robots:etat', robots(['ok', 'ok', 'ok', 'inconnu']));
  const v = await vue('attente', base);
  assert.deepEqual(sources(v), ['D1']);
  assert.deepEqual(v.attentes.map((x) => x.id), ['a'], 'la liste reste montrée');
  assert.match(pageAttends(v), /class="ligne-info">.*Mails non lus depuis le /);
  // la fiche d'une attente ne change pas
  const f = await vue('attente', base, { id: 'a' });
  assert.ok(!(f.manque || []).some((m) => m.source === 'D1'));
  // tri à jour : pas de ligne
  base.kv.set('tri:dernier', triFrais());
  assert.deepEqual((await vue('attente', base)).manque, []);
});

test('DON1 critère 4 : D3 entièrement illisible sur chaque page v4 → 503 « Je n’arrive pas à lire tes données » avec Réessayer, jamais une liste vide', async () => {
  for (const nom of ['jour', 'tout', 'attente', 'agenda', 'dossiers4', 'reponses', 'faitseul']) {
    const base = baseMemoire();
    base.lire = async () => { throw new Error('base 503'); };
    const e = await vue(nom, base).then(() => null, (x) => x);
    assert.ok(e && Array.isArray(e.manque), `${nom} : erreur avec manque`);
    assert.deepEqual(e.manque.map((m) => m.source), ['D3'], nom);
    const ecran = etatErreur(messageErreur({ ...e, status: 503 }));
    assert.match(ecran, /role="alert"/);
    assert.match(ecran, /Je n’arrive pas à lire tes données/);
    assert.match(ecran, /data-reessayer>.*Réessayer/);
    assert.doesNotMatch(ecran, /Pas de réseau/, `${nom} : le message de panne est montré seul`);
  }
});
