// DON2 (cahier des charges agenda ; spec § 4.3) : inventaire des documents plus vieux que 48 h, ou de date inconnue →
// aucune fermeture sur « pas de document », mention « Documents non vérifiés depuis … ». Critère : 0 décision prise sur un
// inventaire périmé. Données inventées (aucune vraie donnée), faux Graph.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { etatDocuments, dateInventaire, cheminInventaire } from '../api/_coeur/inventaireDocs.js';
import { evaluerAttente, verifierAttentes } from '../api/_fermeture.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { coeur } from '../api/_coeur/index.js';
import { preparerRelancesDues, CLE } from '../api/_coeur/relancesDues.js';

const MAINTENANT = '2026-12-09T08:00:00Z';
const FRAIS = '2026-12-08T03:10:00Z'; // 29 h
const VIEUX = '2026-12-07T07:00:00Z'; // 49 h

test('DON2 : âge de l’inventaire (frais, 49 h, date absente ou illisible)', () => {
  assert.deepEqual(etatDocuments(FRAIS, MAINTENANT), { perime: false, du: FRAIS, texte: null });
  const v = etatDocuments(VIEUX, MAINTENANT);
  assert.equal(v.perime, true);
  assert.equal(v.texte, 'Documents non vérifiés depuis le 07/12');
  assert.equal(etatDocuments('2026-12-07T09:00:00Z', MAINTENANT).perime, false, '47 h : encore à jour');
  for (const x of [null, undefined, '', 'pas une date']) {
    const e = etatDocuments(x, MAINTENANT);
    assert.equal(e.perime, true, `date ${JSON.stringify(x)} : âge inconnu = périmé`);
    assert.match(e.texte, /^Documents non vérifiés depuis /);
  }
});

// attente posée à la main sur un mail resté en brouillon, un seul élément « document » : la règle F4 (élément jamais demandé)
// la change en tâche « Envoyer » et ferme l'attente — décision prise parce que le document n'a pas été trouvé.
const ATTENTE = { id: 'n1', dossier: 'Alpha Conseil : attestation fiscale 2025', contact: 'Jean Martin (Alpha Conseil)', notes: 'mail resté en brouillon', envoye_le: '2026-12-01', nombre_relances: 0, canal: 'Mail' };

test('DON2 : inventaire frais → comportement actuel (F4 « Envoyer », attente fermée)', () => {
  const v = evaluerAttente(ATTENTE, { envoyes: [], aujourdhui: '2026-12-09', documentsPerimes: false });
  assert.equal(v.elements[0].etat, 'a_envoyer');
  assert.equal(v.fermer, true);
  assert.deepEqual(evaluerAttente(ATTENTE, { envoyes: [], aujourdhui: '2026-12-09' }).fermer, true, 'par défaut : comme avant');
});

test('DON2 : inventaire périmé (49 h ou date absente) → aucune fermeture ni « Envoyer » sur un document non trouvé', async () => {
  const v = evaluerAttente(ATTENTE, { envoyes: [], aujourdhui: '2026-12-09', documentsPerimes: true });
  assert.equal(v.elements[0].etat, 'ouvert');
  assert.equal(v.fermer, false);
  for (const du of [VIEUX, null]) {
    const fait = { fermees: 0, taches: 0 };
    const agir = { noter: async () => {}, fermer: async () => { fait.fermees++; }, tache: async () => { fait.taches++; }, question: async () => {} };
    const b = await verifierAttentes({ ouvertes: [ATTENTE], chercher: async () => [], agir, aujourdhui: '2026-12-09', documents: etatDocuments(du, MAINTENANT) });
    assert.deepEqual([b.fermees.length, fait.fermees, fait.taches], [0, 0, 0], `inventaire ${du} : 0 décision`);
    assert.match(b.documents, /^Documents non vérifiés depuis /);
  }
  // inventaire frais, même passe : la décision est prise (preuve que le test voit bien la différence)
  const b = await verifierAttentes({ ouvertes: [ATTENTE], chercher: async () => [], agir: { noter: async () => {}, fermer: async () => {}, tache: async () => {}, question: async () => {} }, aujourdhui: '2026-12-09', documents: etatDocuments(FRAIS, MAINTENANT) });
  assert.deepEqual([b.fermees.length, b.documents], [1, null]);
});

test('DON2 : une question posée avec un inventaire périmé porte « Documents non vérifiés … »', async () => {
  const r = { ...ATTENTE, notes: '' };
  // fichier lié au contact mais sans l'année : preuve partielle → question (jamais une fermeture)
  const chercher = async (q, { sources }) => (sources.includes('document') ? [{ source: 'document', titre: 'Alpha Conseil attestation fiscale.pdf', quand: '2026-12-05' }] : []);
  const vues = [];
  const agir = { noter: async () => {}, fermer: async () => {}, tache: async () => {}, question: async (_r, q) => vues.push(q) };
  await verifierAttentes({ ouvertes: [r], chercher, agir, aujourdhui: '2026-12-09', documents: etatDocuments(VIEUX, MAINTENANT) });
  assert.equal(vues.length, 1);
  assert.equal(vues[0].documents, 'Documents non vérifiés depuis le 07/12');
  vues.length = 0;
  await verifierAttentes({ ouvertes: [r], chercher, agir, aujourdhui: '2026-12-09', documents: etatDocuments(FRAIS, MAINTENANT) });
  assert.equal(vues.length, 1);
  assert.equal(vues[0].documents, undefined, 'inventaire frais : rien à dire');
});

test('DON2 : brouillon de relance quand même préparé, avec la mention (49 h, date absente) ; rien si frais', async () => {
  for (const [du, attendu] of [[VIEUX, 'Documents non vérifiés depuis le 07/12'], [null, 'Documents non vérifiés depuis une date inconnue'], [FRAIS, null]]) {
    const base = baseMemoire({ qg_relances: [{ id: 'a', objet: 'X : devis', statut: 'ouverte', genre: 'attente', prochaine: '2026-12-09', nb_relances: 0, version: 1 }] });
    const k = coeur({ base, aujourdhui: () => '2026-12-09' });
    const b = await preparerRelancesDues(k, { aujourdhui: '2026-12-09', verifiees: new Set(['a']), at: 'faux', preparer: async () => ({ ok: true, id: 'b1', lien: 'l' }), inventaireDu: du, maintenant: MAINTENANT });
    assert.equal(b.prepares.length, 1, 'le brouillon est préparé le jour dû (REL6, T5)');
    assert.equal((await base.etats(CLE)).a.avertissement, attendu);
  }
});

test('DON2 : date du fichier d’inventaire lue par Graph ; illisible → null (âge inconnu)', async () => {
  const urls = [];
  const ok = async (u) => { urls.push(u); return { ok: true, json: async () => ({ lastModifiedDateTime: FRAIS }) }; };
  assert.equal(await dateInventaire('jeton', { fetcher: ok }), FRAIS);
  assert.ok(urls[0].endsWith(cheminInventaire().split('/').map(encodeURIComponent).join('/') + '?$select=lastModifiedDateTime'));
  assert.match(urls[0], /Inventaire%20des%20documents\.csv/);
  assert.equal(await dateInventaire('jeton', { fetcher: async () => ({ ok: false, status: 404 }) }), null, 'fichier absent');
  assert.equal(await dateInventaire('jeton', { fetcher: async () => { throw new Error('réseau'); } }), null, 'Graph en panne');
  assert.equal(await dateInventaire('jeton', { fetcher: async () => ({ ok: true, json: async () => ({}) }) }), null, 'sans date');
  assert.equal(await dateInventaire(null, { fetcher: ok }), null, 'pas de jeton');
});

test('DON2 : branchement (lecture du code) : REL1 lit la date une fois et la passe à la passe, à la revue et aux brouillons', async () => {
  const fs = await import('node:fs');
  const f = fs.readFileSync(new URL('../api/_fermeture.js', import.meta.url), 'utf8');
  assert.match(f, /const inventaireDu = await inv\.dateInventaire\(/);
  assert.match(f, /const documents = inv\.etatDocuments\(inventaireDu, maintenant\)/);
  assert.match(f, /verifierAttentes\(\{ ouvertes, chercher, agir, aujourdhui: jourJ, max, vues, finA, documents \}\)/);
  assert.match(f, /revueAttentes\(\{[^}]*documents \}\)/);
  assert.match(f, /\.\.\.\(q\.documents \? \{ documents: q\.documents \} : \{\}\)/, 'la question garde la mention');
});
