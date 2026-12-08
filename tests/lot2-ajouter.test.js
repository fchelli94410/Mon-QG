// Lot 2 de la refonte (TESTS-LOT2.md § C) : action « comprendre » (n'écrit rien) et « ajouter » (fuseau, poserRendezVous, repli).
// Base en mémoire, IA simulée (lecteurs.ia), faux Graph (lecteurs.rdv), faux Notion (lecteurs.projets) ; aucune vraie donnée.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { jourParis, ajouterJours, jourSemaine } from '../api/_coeur/dates.js';
import { versParis } from '../api/_coeur/rdvHeure.js';
import { comprendrePhrase, dateLisible, repliTache, dossierDe, LIMITE_IA_MS } from '../api/_coeur/comprendreVue.js';

const AUJ = jourParis(), DEMAIN = ajouterJours(AUJ, 1);
const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const JETON = 'faux-' + 'jeton';
const neuf = () => coeur({ base: baseMemoire(), qui: 'ecran' });

/** Faux Graph : calendrier vide ; POST accepté (ou refusé avec le statut donné). */
function fauxGraph(statutPost = 201) {
  const appels = [];
  return {
    appels,
    deps: {
      jeton: async () => JETON,
      lire: async (url, o = {}) => {
        appels.push({ url: String(url), methode: o.method || 'GET', corps: o.body ? JSON.parse(o.body) : null });
        if ((o.method || 'GET') === 'GET') return { ok: true, status: 200, json: async () => ({ value: [] }) };
        return { ok: statutPost < 300, status: statutPost, json: async () => ({}) };
      }
    }
  };
}
async function avecLecteurs(valeurs, f) {
  const { lecteurs } = await import('../api/_coeur/api.js');
  const avant = { ...lecteurs };
  Object.assign(lecteurs, { projets: async () => [], ia: async () => null, ...valeurs });
  try { return await f(); } finally { Object.assign(lecteurs, avant); }
}

test('A-U1 : comprendre n’écrit rien (base identique, aucun appel réseau, aucun Graph)', async () => {
  const { agir } = await import('../api/_coeur/api.js');
  const c = neuf();
  await c.creerTache({ titre: 'Tâche déjà là', date: AUJ });
  const avant = JSON.stringify(c.base.tables);
  const g = fauxGraph(), fetchs = [];
  const f0 = globalThis.fetch;
  globalThis.fetch = async (u) => { fetchs.push(String(u)); throw new Error('réseau interdit'); };
  try {
    await avecLecteurs({ rdv: g.deps }, async () => {
      const r1 = await agir({ action: 'comprendre', texte: 'appeler le plombier demain' }, c);
      const r2 = await agir({ action: 'comprendre', texte: 'rendez-vous essai demain à 15 h', fuseau: 'Asia/Bangkok' }, c);
      assert.equal(r1.ok, true); assert.equal(r2.ok, true);
    });
  } finally { globalThis.fetch = f0; }
  assert.equal(JSON.stringify(c.base.tables), avant);
  assert.deepEqual(fetchs, []);
  assert.deepEqual(g.appels, []);
});

test('A-U2 TAC1 : « appeler le plombier demain » → puce Tâche, date de demain écrite en clair', async () => {
  const r = await comprendrePhrase('appeler le plombier demain', AUJ, { ia: async () => null });
  assert.equal(r.ok, true);
  assert.equal(r.puces[0].genre, 'tache');
  assert.equal(r.puces[0].titre, 'Appeler le plombier');
  assert.equal(r.puces[0].date, DEMAIN);
  assert.equal(r.puces[0].date_lisible, `demain, ${JOURS[jourSemaine(DEMAIN)]} ${Number(DEMAIN.slice(8))}`);
  assert.equal(dateLisible(AUJ, AUJ).startsWith('aujourd’hui, '), true);
  assert.equal(repliTache('Commander l’encre demain', AUJ).titre, 'Commander l’encre');
});

test('A-U3 AGE1 : rendez-vous dicté depuis Bangkok → puce rdv 15:00, date de Paris', async () => {
  const r = await comprendrePhrase('rendez-vous essai demain à 15 h', AUJ, { ia: async () => null, fuseau: 'Asia/Bangkok' });
  const p = r.puces[0];
  assert.equal(p.genre, 'rdv');
  assert.equal(p.heure, '15:00');
  const paris = versParis(DEMAIN, '15:00', 'Asia/Bangkok');
  assert.equal(p.date, paris.date);
  assert.equal(p.heure_paris, paris.heure);
  assert.equal(p.date_lisible, dateLisible(paris.date, AUJ));
});

test('A-U4 : IA qui ne répond pas → repli en tâche, réponse rapide, ok', async () => {
  assert.ok(LIMITE_IA_MS < 8000);
  const t0 = Date.now();
  const r = await comprendrePhrase('il faudrait voir pour la clôture du jardin', AUJ, { ia: () => new Promise(() => {}), limite: 300 });
  assert.ok(Date.now() - t0 < 2000);
  assert.equal(r.ok, true);
  assert.equal(r.par, 'rapide');
  assert.equal(r.repli, true);
  assert.equal(r.puces[0].genre, 'tache');
});

test('A-U5 : texte vide → Rien à ajouter', async () => {
  const { agir } = await import('../api/_coeur/api.js');
  const r = await agir({ action: 'comprendre', texte: '   ' }, neuf());
  assert.equal(r.ok, false);
  assert.equal(r.message, 'Rien à ajouter');
});

test('A-U6/A-U7 AGE1/AGE2 : rendez-vous par poserRendezVous, converti à l’heure de Paris, catégorie « Rdv Mon QG », rappel 60 min', async () => {
  const { agir } = await import('../api/_coeur/api.js');
  const g = fauxGraph();
  const c = neuf();
  const r = await avecLecteurs({ rdv: g.deps }, () => agir({ action: 'ajouter', texte: 'rendez-vous essai demain à 15 h', fuseau: 'Asia/Bangkok' }, c));
  const post = g.appels.find((a) => a.methode === 'POST');
  const paris = versParis(DEMAIN, '15:00', 'Asia/Bangkok');
  assert.equal(post.corps.start.dateTime, `${paris.date}T${paris.heure}:00`);
  assert.equal(post.corps.start.timeZone, 'Europe/Paris');
  assert.deepEqual(post.corps.categories, ['Rdv Mon QG']);
  assert.equal(post.corps.reminderMinutesBeforeStart, 60);
  assert.equal(r.ok, true);
  assert.match(r.message, /^C'est fait : rendez-vous /);
  assert.equal(r.range[0].genre, 'rdv');
  assert.equal(c.base.tables.qg_taches.length, 0, 'un vrai rendez-vous : pas de tâche');
  assert.doesNotMatch(readFileSync(new URL('../api/_coeur/api.js', import.meta.url), 'utf8'), /faireRdv\(/, 'faireRdv n’est plus appelé');
});

test('A-U8 AGE1/C43 : Outlook refuse → tâche gardée avec « Rendez-vous prévu à 15 h 00 (pas encore dans l’agenda Outlook : …) »', async () => {
  const { agir } = await import('../api/_coeur/api.js');
  const g = fauxGraph(500);
  const c = neuf();
  const r = await avecLecteurs({ rdv: g.deps }, () => agir({ action: 'ajouter', texte: 'rendez-vous essai demain à 15 h' }, c));
  const t = c.base.tables.qg_taches[0];
  assert.match(t.detail, /^Rendez-vous prévu à 15 h 00 \(pas encore dans l’agenda Outlook : Outlook a refusé \(500\)\)$/);
  assert.equal(t.date, DEMAIN);
  assert.doesNotMatch(r.message, /^C'est fait/);
  assert.match(r.message, /pas encore dans l’agenda Outlook/);
  assert.equal(r.ok, true);
  assert.equal(r.range[0].genre, 'tache');
});

test('A-U9 AGE1 : sans fuseau, l’heure est celle de Paris et le message le dit', async () => {
  const { agir } = await import('../api/_coeur/api.js');
  const g = fauxGraph();
  const r = await avecLecteurs({ rdv: g.deps }, () => agir({ action: 'ajouter', texte: 'rendez-vous essai demain à 15 h' }, neuf()));
  assert.equal(g.appels.find((a) => a.methode === 'POST').corps.start.dateTime, `${DEMAIN}T15:00:00`);
  assert.match(r.message, /heure de Paris/);
});

test('A-U10 P3 : deux « ajouter » identiques à 50 ms → une seule tâche', async () => {
  const { agir } = await import('../api/_coeur/api.js');
  const c = neuf();
  await avecLecteurs({}, () => Promise.all([
    agir({ action: 'ajouter', texte: 'appeler le plombier demain', fuseau: 'Europe/Paris' }, c),
    new Promise((ok) => setTimeout(ok, 50)).then(() => agir({ action: 'ajouter', texte: 'appeler le plombier demain', fuseau: 'Europe/Paris' }, c))
  ]));
  assert.equal(c.base.tables.qg_taches.filter((t) => t.statut === 'ouverte').length, 1);
});

test('Ajouter : rien compris → rangé en tâche (jamais perdu) ; dossier connu dans la phrase → tâche rangée dans ce dossier', async () => {
  const { agir } = await import('../api/_coeur/api.js');
  const c = neuf();
  const projets = async () => [{ id: 'd-1', titre: 'Salle de bain' }, { id: 'd-2', titre: 'Mer' }];
  const r = await avecLecteurs({ projets }, () => agir({ action: 'ajouter', texte: 'rappeler le plombier pour la salle de bain demain' }, c));
  assert.equal(r.ok, true);
  const t = c.base.tables.qg_taches[0];
  assert.equal(t.dossier_id, 'd-1');
  assert.equal(t.date, DEMAIN);
  assert.equal(r.range[0].dossier, 'Salle de bain');
  assert.deepEqual(dossierDe('aller à la mer', await projets()), null, 'nom de moins de 4 lettres ignoré');
  const p = await comprendrePhrase('rappeler le plombier pour la salle de bain demain', AUJ, { ia: async () => null, projets });
  assert.deepEqual(p.puces[0].dossier, { id: 'd-1', nom: 'Salle de bain' });
});

test('A-U11 Q5 : aucun effacement de rendez-vous ajouté (pas d’action annuler_rdv)', async () => {
  const { agir } = await import('../api/_coeur/api.js');
  assert.equal((await agir({ action: 'annuler_rdv', id: 'x' }, neuf())).message, 'Action inconnue');
});
