// DON2 (cahier des charges agenda ; spec § 4.3) : inventaire des documents plus vieux que 48 h, ou de date inconnue →
// aucune fermeture sur « pas de document », mention « Documents non vérifiés depuis … ». Critère : 0 décision prise sur un
// inventaire périmé. Données inventées (aucune vraie donnée), faux Graph.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { etatDocuments, dateInventaire, lireDateInventaire, cheminInventaire, lireEtatDocuments, avecDelai, panneInventaire, oublierPanne, documentsPourVue, etatEnCache, oublierCache, PANNE_D2, PANNE_D2_ILLISIBLE } from '../api/_coeur/inventaireDocs.js';
import { presenter } from '../api/_coeur/api.js';
import { evaluerAttente, verifierAttentes } from '../api/_fermeture.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { coeur } from '../api/_coeur/index.js';
import { preparerRelancesDues, preparerAvecMention, brouillonApresNon, CLE } from '../api/_coeur/relancesDues.js';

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
  assert.match(f, /const documents = await inv\.lireEtatDocuments\(\{ maintenant \}\)/);
  assert.match(f, /const panneD2 = await inv\.panneInventaire\(/);
  assert.match(f, /if \(panneD2\) bilan\.manque = \[panneD2\]/);
  const api = fs.readFileSync(new URL('../api/_coeur/api.js', import.meta.url), 'utf8');
  assert.match(api, /preparerAvecMention\(c, r, \{ prep: preparerRelance, jeton: at, aujourdhui: auj, par: 'bouton' \}\)/, 'bouton : même mention');
  assert.match(f, /verifierAttentes\(\{ ouvertes, chercher, agir, aujourdhui: jourJ, max, vues, finA, documents \}\)/);
  assert.match(f, /revueAttentes\(\{[^}]*documents \}\)/);
  assert.match(f, /\.\.\.\(q\.documents \? \{ documents: q\.documents \} : \{\}\)/, 'la question garde la mention');
});

const qDoc = (doc, attendu) => ({ texte: `Fichier « ${doc} » le 05/12`, action: { type: 'fermer_relance', relance: 'r1' },
  contexte: { document: { genre: 'fichier', nom: doc, quand: '2026-12-05' }, attendu } });
const dRel = (contact, objet, documents) => ({ relances: [{ id: 'r1', objet, contact }], documents });

test('DON2 / M1 : la carte de la question porte « Documents non vérifiés … » dans un champ à part ; rien si l’inventaire est frais', () => {
  const q = qDoc('Alpha Conseil attestation.pdf', 'attestation fiscale 2025');
  const perime = presenter(q, dRel('Jean Martin', 'Alpha Conseil : attestation fiscale 2025', etatDocuments(VIEUX, MAINTENANT)));
  const frais = presenter(q, dRel('Jean Martin', 'Alpha Conseil : attestation fiscale 2025', etatDocuments(FRAIS, MAINTENANT)));
  assert.equal(perime.avertissement, 'Documents non vérifiés depuis le 07/12');
  assert.equal(perime.sous, frais.sous, 'la question elle-même ne change pas');
  assert.equal(frais.avertissement, undefined);
  assert.equal(presenter(q, dRel('Jean Martin', 'Alpha Conseil : attestation fiscale 2025')).avertissement, undefined, 'vue sans état lu : rien');
});

test('DON2 (relecture) : expéditeur sans nom et document attendu long → la question reste visible, mention à part', () => {
  const de = 'service.attestations-urssaf@cabinet-expertise-comptable.fr';
  const attendu = 'attestation de vigilance URSSAF et attestation de régularité fiscale pour le marché public de rénovation énergétique du bâtiment administratif';
  const q = { texte: `Mail de ${de} « Vos attestations »`, action: { type: 'fermer_relance', relance: 'r1' },
    contexte: { document: { genre: 'mail', de, objet: 'Vos attestations', quand: '2026-12-05' }, attendu, documents: 'Documents non vérifiés depuis le 07/12' } };
  const frais = presenter(q, dRel(de, 'Cabinet : ' + attendu, etatDocuments(FRAIS, MAINTENANT)));
  assert.notEqual(frais.inutile, true, 'cas de départ visible');
  const inconnu = etatDocuments(null, MAINTENANT);
  assert.ok(frais.sous.length + 1 + inconnu.texte.length > 200, 'collée au texte, la mention dépasserait 200 caractères (questionClaire)');
  const p = presenter(q, dRel(de, 'Cabinet : ' + attendu, inconnu));
  assert.notEqual(p.inutile, true, 'la mention ne rend jamais la question « pas claire »');
  assert.equal(p.sous, frais.sous);
  assert.equal(p.avertissement, 'Documents non vérifiés depuis une date inconnue');
});

test('DON2 (relecture) : la mention disparaît quand l’inventaire redevient frais (contexte figé ignoré)', async () => {
  const q = { ...qDoc('Alpha Conseil attestation.pdf', 'attestation fiscale 2025') };
  q.contexte = { ...q.contexte, documents: 'Documents non vérifiés depuis le 07/12' }; // écrit à la création, PC éteint
  let lectures = 0;
  const lire = async () => { lectures++; return etatDocuments(FRAIS, MAINTENANT); }; // PC revenu
  const etat = await documentsPourVue([q, q], { lire });
  assert.equal(lectures, 1, 'lu une fois par vue');
  assert.equal(presenter(q, dRel('Jean Martin', 'Alpha Conseil : attestation fiscale 2025', etat)).avertissement, undefined);
  assert.equal(await documentsPourVue([{ action: { type: 'autre' } }], { lire }), null, 'aucune question de document : rien lu');
  assert.equal(lectures, 1);
});

test('DON2 / M2 : bouton « Préparer la relance » et « Non » portent la mention ; date lue une seule fois par geste', async () => {
  const base = baseMemoire({ qg_relances: [{ id: 'a', objet: 'X : devis', statut: 'ouverte', genre: 'attente', prochaine: '2026-12-09', nb_relances: 0, version: 1 }, { id: 'b', objet: 'Y : bail', statut: 'ouverte', genre: 'attente', prochaine: '2026-12-09', nb_relances: 0, version: 1 }] });
  const k = coeur({ base, aujourdhui: () => '2026-12-09' });
  let lectures = 0;
  const lireEtat = async () => { lectures++; return etatDocuments(VIEUX, MAINTENANT); };
  const prep = async () => ({ ok: true, id: 'x', lien: 'l' });
  const x = await preparerAvecMention(k, await base.un('qg_relances', 'id', 'a'), { prep, jeton: 'faux', aujourdhui: '2026-12-09', par: 'bouton', lireEtat });
  assert.equal(x.ok, true);
  assert.equal(lectures, 1);
  assert.equal((await base.etats(CLE)).a.avertissement, 'Documents non vérifiés depuis le 07/12');
  const n = await brouillonApresNon(k, 'b', { aujourdhui: '2026-12-09', at: 'faux', preparer: prep, lireEtat });
  assert.equal(n.ok, true);
  assert.equal(lectures, 2);
  assert.equal((await base.etats(CLE)).b.avertissement, 'Documents non vérifiés depuis le 07/12');
  // lecture en panne : âge inconnu, jamais « à jour »
  const base2 = baseMemoire({ qg_relances: [{ id: 'c', objet: 'Z : devis', statut: 'ouverte', genre: 'attente', prochaine: '2026-12-09', nb_relances: 0, version: 1 }] });
  const k2 = coeur({ base: base2, aujourdhui: () => '2026-12-09' });
  await preparerAvecMention(k2, await base2.un('qg_relances', 'id', 'c'), { prep, jeton: 'faux', aujourdhui: '2026-12-09', par: 'bouton', lireEtat: async () => { throw new Error('panne'); } });
  assert.equal((await base2.etats(CLE)).c.avertissement, 'Documents non vérifiés depuis une date inconnue');
});

test('DON2 / F4 : inventaire introuvable ou illisible = panne D2 dans le bilan, au journal une fois par jour au plus', async () => {
  oublierPanne();
  const base = baseMemoire({});
  const journal = [];
  const noter = async (l) => { journal.push(l); };
  const introuvable = { ...etatDocuments(null, MAINTENANT), cause: 'introuvable' };
  assert.deepEqual(await panneInventaire(base, introuvable, { jour: '2026-12-09', noter }), { source: 'D2', texte: PANNE_D2 });
  assert.deepEqual(await panneInventaire(base, introuvable, { jour: '2026-12-09', noter }), { source: 'D2', texte: PANNE_D2 }, 'toujours dans le bilan');
  assert.equal(journal.length, 1, 'une seule ligne au journal le même jour');
  assert.match(journal[0].titre, /introuvable/);
  const illisible = await panneInventaire(base, { ...etatDocuments(null, MAINTENANT), cause: 'illisible' }, { jour: '2026-12-10', noter });
  assert.deepEqual(illisible, { source: 'D2', texte: PANNE_D2_ILLISIBLE });
  assert.equal(journal.length, 2, 'le lendemain : de nouveau');
  assert.match(journal[1].titre, /illisible ou à dater/);
  assert.equal(await panneInventaire(base, etatDocuments(VIEUX, MAINTENANT), { jour: '2026-12-11', noter }), null, 'date lue (même vieille) : pas une panne');
  assert.equal(journal.length, 2);
  // sans cœur (base absente) : mémoire du processus, une ligne par jour
  oublierPanne();
  await panneInventaire(null, introuvable, { jour: '2026-12-12', noter });
  await panneInventaire(null, introuvable, { jour: '2026-12-12', noter });
  assert.equal(journal.length, 3, 'sans cœur : pas une ligne à chaque passage');
});

test('DON2 / F3 : cause de la panne lue par Graph (404 = introuvable, autre = illisible, date future = à dater)', async () => {
  const graph = (r) => async () => r;
  const e404 = await lireEtatDocuments({ maintenant: MAINTENANT, lireJeton: async () => 'j', lireDate: (at, o) => lireDateInventaire(at, { ...o, fetcher: graph({ ok: false, status: 404 }) }) });
  assert.equal(e404.cause, 'introuvable');
  const e500 = await lireEtatDocuments({ maintenant: MAINTENANT, lireJeton: async () => 'j', lireDate: (at, o) => lireDateInventaire(at, { ...o, fetcher: graph({ ok: false, status: 500 }) }) });
  assert.equal(e500.cause, 'illisible');
  const fut = await lireEtatDocuments({ maintenant: MAINTENANT, lireJeton: async () => 'j', lireDate: async () => '2026-12-10T08:00:00Z' });
  assert.deepEqual([fut.perime, fut.du, fut.cause], [true, null, 'a_dater']);
});

test('DON2 / F5 : une date de plus d’1 h dans le futur compte comme inconnue', () => {
  assert.equal(etatDocuments('2026-12-09T08:50:00Z', MAINTENANT).perime, false, '50 min d’avance : tolérée');
  const f = etatDocuments('2026-12-09T09:30:00Z', MAINTENANT);
  assert.deepEqual([f.perime, f.du, f.texte], [true, null, 'Documents non vérifiés depuis une date inconnue']);
});

test('DON2 / F6-F7 : jeton ou Graph qui ne répondent jamais → périmé dans le délai, minuteur effacé', async () => {
  const jamais = () => new Promise(() => {});
  const t0 = Date.now();
  assert.equal(await avecDelai(jamais, 30), null);
  let signal;
  assert.equal(await avecDelai((s) => { signal = s; return jamais(); }, 20), null);
  assert.equal(signal.aborted, true, 'la requête est coupée');
  const e = await lireEtatDocuments({ maintenant: MAINTENANT, lireJeton: jamais, lireDate: async (at) => (at ? FRAIS : null), delaiMs: 30 });
  assert.deepEqual([e.perime, e.lu], [true, null], 'jeton jamais rendu : âge inconnu');
  const e2 = await lireEtatDocuments({ maintenant: MAINTENANT, lireJeton: async () => 'j', lireDate: jamais, delaiMs: 30 });
  assert.equal(e2.perime, true, 'Graph jamais rendu : âge inconnu');
  const e3 = await lireEtatDocuments({ maintenant: MAINTENANT, lireJeton: async () => 'j', lireDate: async () => FRAIS, delaiMs: 30 });
  assert.deepEqual([e3.perime, e3.lu], [false, FRAIS]);
  assert.ok(Date.now() - t0 < 2000);
});

test('DON2 (relecture) : le geste entier (jeton + Graph) tient dans la borne, sinon date inconnue', async () => {
  const lent = (ms, v) => () => new Promise((ok) => { const t = setTimeout(() => ok(v), ms); return t; });
  const t0 = Date.now();
  // jeton à 200 ms puis Graph à 200 ms : chacun sous la borne de 300 ms, mais pas les deux ensemble (marges larges : Windows)
  const e = await lireEtatDocuments({ maintenant: MAINTENANT, lireJeton: lent(200, 'j'), lireDate: lent(200, FRAIS), delaiMs: 300 });
  assert.deepEqual([e.perime, e.lu], [true, null], 'borne dépassée : âge inconnu');
  assert.ok(Date.now() - t0 < 300 + 150, 'rendu à la borne (+ 150 ms de marge), pas après les 400 ms des deux appels');
  const ok = await lireEtatDocuments({ maintenant: MAINTENANT, lireJeton: lent(10, 'j'), lireDate: lent(10, FRAIS), delaiMs: 300 });
  assert.equal(ok.perime, false);
  // Graph reçoit le temps qui reste (jamais 5 s de plus)
  let restant = null;
  await lireEtatDocuments({ maintenant: MAINTENANT, lireJeton: lent(40, 'j'), lireDate: async (at, o) => { restant = o.delaiMs; return FRAIS; }, delaiMs: 300 });
  assert.ok(restant > 0 && restant < 300, `temps restant passé à Graph : ${restant}`);
  const src = (await import('node:fs')).readFileSync(new URL('../api/_coeur/inventaireDocs.js', import.meta.url), 'utf8');
  assert.match(src, /delaiMs = 5000/, 'borne réelle : 5 s');
  assert.doesNotMatch(src, /\.unref\(|AbortSignal\.timeout/, 'jamais un minuteur unref seul');
});

test('DON2 (relecture 3) : état gardé 10 min en mémoire : 2 vues de suite = 1 seul appel Graph ; vue lancée en parallèle de la file', async () => {
  oublierCache();
  let appels = 0;
  const graph = async () => { appels++; return { ok: true, json: async () => ({ lastModifiedDateTime: FRAIS }) }; };
  const lire = () => lireEtatDocuments({ maintenant: MAINTENANT, lireJeton: async () => 'j', lireDate: (at, o) => lireDateInventaire(at, { ...o, fetcher: graph }) });
  const q = [qDoc('Alpha Conseil attestation.pdf', 'attestation fiscale 2025')];
  const v1 = await documentsPourVue(q, { lire: () => etatEnCache({ lire }) });
  const v2 = await documentsPourVue(q, { lire: () => etatEnCache({ lire }) });
  assert.equal(appels, 1, '2 vues = 1 appel Graph');
  assert.deepEqual([v1.perime, v2.perime], [false, false]);
  oublierCache();
  await etatEnCache({ lire });
  assert.equal(appels, 2, 'cache oublié : relu');
  oublierCache();
  const api = (await import('node:fs')).readFileSync(new URL('../api/_coeur/api.js', import.meta.url), 'utf8');
  assert.ok(api.indexOf('const pDocs = docs || inv.etatEnCache()') < api.indexOf('await fileQuestions(c, d, { plan: true') /* C93 : + lecture */, 'lecture lancée avant la file (en parallèle)');
  const vj = (await import('node:fs')).readFileSync(new URL('../api/_coeur/vueJour.js', import.meta.url), 'utf8'); // C118 : l'accueil la lance dès le début
  assert.ok(vj.indexOf('I.etatEnCache()') < vj.indexOf('questionsDe(cp, d, { lecture, docs: pDocs })'), 'accueil : lecture lancée avant la file');
});
