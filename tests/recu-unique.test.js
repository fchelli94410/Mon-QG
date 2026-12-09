// REL9 (cahier des charges agenda ; spécifications É3 ; plan de tests REL9) : le bouton « Reçu », la réponse trouvée seule et
// l'outil Claude (modifier_relance « repondu ») appellent UNE seule fonction (api/_coeur/recu.js, lecture du code) et donnent
// le même état final (copie Notion « Répondu », attente de la base fermée « reponse »). Le Oui à une question de doute aussi.
// Faux Notion en mémoire (tests/faux.js) et fausse base : aucune vraie donnée.
// Le tri des mails (api/_tri_envois.js recuDuTri, réponse dans le même fil) appelle aussi recu() (C86, 09/12).
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { creerMonde, installer, ajouterRelance, page, LISTE, RELANCES } from './faux.js';

process.env.NOTION_TOKEN = 'x';
process.env.APP_PASSWORD = 'mdp';
process.env.NOTION_DATA_SOURCE_ID = LISTE;
process.env.NOTION_RELANCES_ID = RELANCES;

let M = creerMonde();
installer(M);
const { getRelance, reponseRecue } = await import('../api/_relances.js');
const { baseMemoire } = await import('../api/_coeur/base.js');
const { coeur } = await import('../api/_coeur/index.js');
const { agir } = await import('../api/_coeur/api.js');
const { fermerSeule } = await import('../api/_fermeture.js');
const { recu } = await import('../api/_coeur/recu.js');
const F = await import('../api/_coeur/faitSeul.js');
const QG = await import('../api/_coeur/claude.js');
const { OUTILS } = await import('../api/_outils_dossiers.js');
const { recuDuTri } = await import('../api/_tri_envois.js');

beforeEach(() => { M = creerMonde(); installer(M); });

const AUJ = '2026-12-07';
const lire = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');

// Une attente : fiche Notion + copie dans la base, liées par notion_id.
function attente(objet = 'Toitures Durand : devis toiture') {
  const nid = ajouterRelance(M, { dossier: objet, contact: 'Paul (Toitures Durand)', envoye_le: '2026-11-20', prochaine_relance: AUJ, nombre_relances: 1, statut: 'Relancé' });
  const base = baseMemoire({ qg_relances: [{ id: 'b1', objet, contact: 'Paul (Toitures Durand)', statut: 'ouverte', genre: 'attente', notion_id: nid, prochaine: AUJ, nb_relances: 1, version: 1, elements: [{ libelle: 'devis toiture', etat: 'ouvert' }] }] });
  return { nid, base, k: coeur({ base, aujourdhui: () => AUJ }) };
}
const etatFinal = async ({ nid, base }) => {
  const b = await base.un('qg_relances', 'id', 'b1');
  return { notion: page(M, nid).properties.Statut.select.name, base: b.statut, raison: b.ferme_raison };
};
const ATTENDU = { notion: 'Répondu', base: 'fermee', raison: 'reponse' };

test('lecture du code : les chemins « reçu » passent tous par recu() de api/_coeur/recu.js', () => {
  const api = lire('api/_coeur/api.js');
  const bouton = api.slice(api.indexOf("case 'relance_reponse'"), api.indexOf("case 'relance_faite'"));
  assert.match(bouton, /import\('\.\/recu\.js'\)\)\.recu\(c, \{ id: a\.id, par: 'bouton' \}\)/, 'bouton « Réponse reçue »');
  assert.doesNotMatch(bouton, /fermerRelance/, 'plus de fermeture à part');
  const question = api.slice(api.indexOf("case 'repondre'"), api.indexOf("case 'relance_reponse'"));
  assert.match(question, /recu\.js'\)\)\.recu\(c, \{ id: res\.relance\.id, par: 'question' \}\)/, 'Oui à un doute');
  const fermeture = lire('api/_fermeture.js');
  const seule = fermeture.slice(fermeture.indexOf('export async function fermerSeule'), fermeture.indexOf('// Branchement réel'));
  assert.match(seule, /recu\.js'\)\)\.recu\(k, \{[^}]*par: 'seul'/, 'réponse trouvée seule');
  assert.match(fermeture, /fermer: async \(r, resume, elements\) => \{ if \(k\) await fermerSeule\(/);
  const outil = lire('api/_outils_dossiers.js');
  const mr = outil.slice(outil.indexOf("name: 'modifier_relance'"));
  assert.equal((mr.match(/recu\.js'\)\)\.recu\(/g) || []).length, 2, 'outil Claude (cœur branché ou non)');
  const tri = lire('api/_tri_envois.js');
  const suivre = tri.slice(tri.indexOf('export async function suivreEnvois'), tri.indexOf('// 27/11 (audit) : relances qui n'));
  assert.equal((suivre.match(/await recuDuTri\(r, rep/g) || []).length, 2, 'tri des mails : réponse certaine (cœur branché ou non)');
  assert.doesNotMatch(suivre, /reponseRecue|relanceModifiee\(r\.id, 'repondu'\)/, 'plus d’appel à part dans le tri');
  assert.match(tri, /recu\.js'\)\)\.recu\(c, \{ notionId: r\.id, row: r, par: 'tri'/);
  assert.match(lire('api/relance.js'), /recu\.js'\)\)\.recu\(k, \{ notionId: row\.id, row, par: 'bouton' \}\)/, 'ancien bouton « Reçu »');
});

test('bouton « Réponse reçue » de l’écran → état final attendu', async () => {
  const A = attente();
  const r = await agir({ action: 'relance_reponse', id: 'b1' }, A.k);
  assert.equal(r.ok, true);
  assert.deepEqual(await etatFinal(A), ATTENDU);
});

test('réponse trouvée seule (passerAttentes → fermerSeule) → même état final, avec sa ligne « Fait seul »', async () => {
  const A = attente();
  const row = { ...(await getRelance(A.nid)), rc_id: 'b1' };
  const h = await fermerSeule(A.k, row, 'devis toiture : fichier « devis.pdf »', [{ libelle: 'devis toiture', etat: 'coche', preuve: { texte: 'fichier « devis.pdf »' } }]);
  assert.ok(h && h.id, 'ligne « Fait seul »');
  assert.deepEqual(await etatFinal(A), ATTENDU);
});

test('outil Claude modifier_relance « repondu » → même état final', async () => {
  const A = attente();
  QG.brancherBase(A.base);
  try {
    const outil = OUTILS.find((o) => o.name === 'modifier_relance');
    const r = await outil.run({ id: 'b1', action: 'repondu' });
    assert.equal(r.modifie, true);
    assert.equal(r.statut, 'fermee');
  } finally { QG.brancherBase(null); }
  assert.deepEqual(await etatFinal(A), ATTENDU);
});

test('Oui à la question de doute → même état final', async () => {
  const A = attente();
  const { question } = await A.k.poserQuestion({ cle: 'fermeture:b1:devis toiture', texte: 'Tu as déjà reçu « devis toiture » de Paul ?', action: { type: 'fermer_relance', relance: 'b1' } });
  const r = await agir({ action: 'repondre', id: question.id, choix: 'Oui' }, A.k);
  assert.equal(r.ok, true);
  assert.deepEqual(await etatFinal(A), ATTENDU);
});

test('le tri des mails (réponse dans le même fil) → recu() : même état final, internetMessageId gardé, aucune carte « Lire la réponse »', async () => {
  // le chemin du tri, sans rien sauter : lireAvantFermer (l'IA lit la réponse, reponseLue ferme la base) puis recuDuTri
  const robots = await import('../api/_coeur/robots.js');
  const IMID = '<rep-1@toitures.example>';
  const mail = { id: 'graph-1', internetMessageId: IMID, subject: 'Re: devis toiture', bodyPreview: 'Voici le devis.', webLink: 'https://outlook.example/1', from: { emailAddress: { address: 'paul@toitures.example', name: 'Paul' } } };
  const fetchAvant = global.fetch, cle = process.env.GEMINI_API_KEY;
  const ia = (url, o) => (String(url).includes('generativelanguage.googleapis.com')
    ? { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ genre: 'reponse', certitude: 95 }) }] } }] }) }
    : fetchAvant(url, o));
  const A = attente();
  robots.brancherBase(A.base); process.env.GEMINI_API_KEY = A.nid; global.fetch = ia; // clé factice (l’id de la fiche) : seul le faux réseau répond
  try {
    const avant = M.pages.size;
    assert.equal(await robots.lireAvantFermer(await getRelance(A.nid), mail), 'fermer', 'vraie réponse lue par l’IA (fausse)');
    assert.equal((await A.base.un('qg_relances', 'id', 'b1')).ferme_par, IMID, 'reponseLue ferme d’abord : internetMessageId gardé');
    const r = await recuDuTri(await getRelance(A.nid), mail, A.k);
    assert.equal(r.par, 'tri');
    assert.deepEqual(await etatFinal(A), ATTENDU);
    assert.equal((await A.base.un('qg_relances', 'id', 'b1')).ferme_par, IMID, 'recu() ne refait rien : toujours le même identifiant');
    assert.equal(M.pages.size, avant, '0 carte « Lire la réponse » créée');
  } finally { robots.brancherBase(null); global.fetch = fetchAvant; if (cle === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = cle; }
  // base encore ouverte (lecture déjà faite) : recuDuTri ferme avec le même internetMessageId, comme mailRecu et reponseLue
  const D = attente('Électricien : devis');
  await recuDuTri(await getRelance(D.nid), { ...mail, internetMessageId: '<rep-4@elec.example>' }, D.k);
  assert.equal((await D.base.un('qg_relances', 'id', 'b1')).ferme_par, '<rep-4@elec.example>');
  // cœur pas branché : la copie Notion passe « Répondu » par le même recu()
  const B = attente('Plomberie Martin : facture');
  await recuDuTri(await getRelance(B.nid), { id: 'mail-2' }, null);
  assert.equal(page(M, B.nid).properties.Statut.select.name, 'Répondu');
  // ancien chemin (reponseRecue sans carte) : toujours le même état Notion
  const C = attente('Garage : carte grise');
  await reponseRecue(await getRelance(C.nid), 'mail', { sansCarte: true });
  assert.equal(page(M, C.nid).properties.Statut.select.name, 'Répondu');
});

test('recu() deux fois : rien n’est refait ; une attente déjà close n’est pas rouverte ni changée', async () => {
  const A = attente();
  await recu(A.k, { id: 'b1', par: 'bouton' });
  const x = await recu(A.k, { id: 'b1', par: 'claude' });
  assert.equal(x.deja, true);
  assert.deepEqual(await etatFinal(A), ATTENDU);
  assert.equal((await recu(A.k, { id: 'inconnu' })).ok, false);
});

test('Notion en panne : geste de Franck = base fermée et panne dite ; fermeture seule = rien fermé (refaite au passage suivant)', async () => {
  const A = attente();
  const panne = async () => { throw new Error('Notion injoignable'); };
  const x = await recu(A.k, { id: 'b1', par: 'bouton', changer: panne });
  assert.match(x.note, /Notion injoignable/);
  assert.equal((await A.base.un('qg_relances', 'id', 'b1')).statut, 'fermee');
  const B = attente('Agence Lemoine : bail signé');
  await assert.rejects(recu(B.k, { id: 'b1', notionId: B.nid, par: 'seul', faitSeul: { resume: 'x', elements: [] }, changer: panne }));
  assert.equal((await B.base.un('qg_relances', 'id', 'b1')).statut, 'ouverte', 'pas de fermeture sans Notion');
});

test('relecture G2 : Notion en panne pendant une fermeture seule → 0 ligne visible, aucune preuve refusée ; passage suivant → 1 ligne', async () => {
  const A = attente();
  const row = { ...(await getRelance(A.nid)), rc_id: 'b1' };
  const fs7 = { resume: 'devis toiture : fichier', elements: [{ libelle: 'devis toiture', etat: 'coche', preuve: { texte: 'fichier « devis.pdf »' } }] };
  await assert.rejects(recu(A.k, { id: 'b1', notionId: A.nid, row, par: 'seul', faitSeul: fs7, changer: async () => { throw new Error('Notion injoignable'); } }));
  const auj = new Date().toISOString().slice(0, 10);
  assert.equal((await F.faitsSeulsVue(A.base, auj)).length, 0, 'aucune ligne orpheline sur l’accueil');
  assert.deepEqual((await A.base.etats(F.REFUS + A.nid))[''] || [], [], 'la preuve n’est pas refusée');
  assert.equal(page(M, A.nid).properties.Statut.select.name, 'Relancé', 'attente toujours ouverte');
  await recu(A.k, { id: 'b1', notionId: A.nid, row, par: 'seul', faitSeul: fs7 });
  assert.equal((await F.faitsSeulsVue(A.base, auj)).length, 1, 'une seule ligne après le passage suivant');
  assert.deepEqual(await etatFinal(A), ATTENDU);
});

test('statut Notion vide = ouvert (comme public/dominos.js) : reçu le passe à « Répondu »', async () => {
  const A = attente();
  const row = { ...(await getRelance(A.nid)), statut: '' };
  let appels = 0;
  await recu(A.k, { id: 'b1', notionId: A.nid, row, par: 'bouton', changer: async () => { appels++; return { effets: [] }; } });
  assert.equal(appels, 1);
});

test('relecture C86 (M1’) : le même mail relu avec son internetMessageId ne repose pas la question « c’est la réponse ? »', async () => {
  const base = baseMemoire();
  const k = coeur({ base, aujourdhui: () => AUJ });
  await k.creerRelance({ objet: 'Devis toiture', contact: 'Paul', destinataires: ['paul@toitures.example'], envoye_le: '2026-11-20' });
  const mail = { id: 'graph-9', de: 'paul@toitures.example', de_nom: 'Paul', objet: 'Bonjour', recu: '2026-12-07T09:00:00Z' };
  const avant = await k.mailRecu(mail); // probable : même destinataire, autre fil
  assert.equal(avant.questions.length, 1, 'question posée la 1re fois (sans internetMessageId, comme avant)');
  // l'utilisateur a répondu « Non » (j'attends encore) : la question est close ; seule sa clé empêche qu'elle revienne
  await base.modifier('qg_questions', avant.questions[0], { statut: 'repondue', reponse: 'Non' });
  const apres = await k.mailRecu({ ...mail, internet_id: '<rep-9@toitures.example>' });
  assert.deepEqual(apres.questions, [], 'même mail, internetMessageId en plus : même clé, pas de nouvelle question');
});
