// Tests des dominos côté serveur, sur un faux Notion en mémoire (aucune vraie donnée touchée).
// Lancer : npm test
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { creerMonde, installer, ajouterItem, ajouterRelance, page, LISTE, RELANCES } from './faux.js';

process.env.NOTION_TOKEN = 'faux';
process.env.APP_PASSWORD = 'mdp';
process.env.NOTION_DATA_SOURCE_ID = LISTE;
process.env.NOTION_RELANCES_ID = RELANCES;

let M;
const rappels = [];
installer(M = creerMonde());
const C = await import('../api/_cascade.js');
C.brancherRappels((r) => rappels.push(r));

beforeEach(() => { M = creerMonde(); installer(M); rappels.length = 0; });

const statut = (id) => page(M, id).properties.Statut.select.name;
const archive = (id) => page(M, id).properties['Archivé'].checkbox;
const notes = (id) => (page(M, id).properties.Notes.rich_text || []).map((t) => t.plain_text).join('');
const prochaine = (id) => page(M, id).properties['Prochaine relance'].date.start;
const ajd = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());

test('tâche faite -> la relance liée est close (avec note), les autres non', async () => {
  const t = ajouterItem(M, { title: 'Relancer Dupont pour le devis', date: ajd });
  const r1 = ajouterRelance(M, { dossier: 'Devis toiture', contact: 'Jean Dupont', envoye_le: '2026-11-01', prochaine_relance: ajd });
  const r2 = ajouterRelance(M, { dossier: 'Facture', contact: 'Martin', prochaine_relance: ajd });
  const { item, effets } = await C.modifierItem(t, { archived: true, faitLe: ajd });
  assert.equal(item.archived, true);
  assert.equal(statut(r1), 'Clos');
  assert.match(notes(r1), /Fermée avec « Relancer Dupont/);
  assert.equal(statut(r2), 'En attente');
  assert.equal(effets.length, 1);
  assert.ok(rappels.length >= 1, 'les rappels Outlook sont resynchronisés');
});

test('tâche remise (décochée) -> la relance fermée avec elle se rouvre', async () => {
  const t = ajouterItem(M, { title: 'Relancer Dupont pour le devis', date: ajd });
  const r1 = ajouterRelance(M, { dossier: 'Devis toiture', contact: 'Jean Dupont', prochaine_relance: ajd });
  await C.modifierItem(t, { archived: true, faitLe: ajd });
  assert.equal(statut(r1), 'Clos');
  await C.modifierItem(t, { archived: false, faitLe: null });
  assert.equal(statut(r1), 'En attente');
});

test('tâche reportée -> la relance liée suit la même date', async () => {
  const t = ajouterItem(M, { title: 'Rappeler Dupont', date: ajd });
  const r1 = ajouterRelance(M, { dossier: 'Devis', contact: 'Dupont', prochaine_relance: ajd });
  await C.modifierItem(t, { date: { start: '2026-12-01' } });
  assert.equal(prochaine(r1), '2026-12-01');
});

test('tâche « Payer Dupont » (pas une attente) : la relance Dupont ne bouge pas', async () => {
  const t = ajouterItem(M, { title: 'Payer Dupont', date: ajd });
  const r1 = ajouterRelance(M, { dossier: 'Devis', contact: 'Dupont', prochaine_relance: ajd });
  await C.modifierItem(t, { archived: true });
  assert.equal(statut(r1), 'En attente');
});

test('lien écrit (Lien QG) suffit, même sans nom commun', async () => {
  const t = ajouterItem(M, { title: 'Envoyer les papiers', date: ajd });
  const r1 = ajouterRelance(M, { dossier: 'Accord banque', contact: 'Crédit', prochaine_relance: ajd, lien: t });
  M.schemas[RELANCES]['Lien QG'] = { rich_text: {} };
  await C.modifierItem(t, { archived: true });
  assert.equal(statut(r1), 'Clos');
});

test('dossier fini -> ses tâches ouvertes rangées, ses attentes closes, les autres intactes', async () => {
  const p = ajouterItem(M, { title: 'Plombier', type: 'Projet', projState: 'En cours' });
  const t1 = ajouterItem(M, { title: 'Appeler le plombier', parent: p });
  const t2 = ajouterItem(M, { title: 'Payer la facture', parent: p, date: ajd });
  const t3 = ajouterItem(M, { title: 'Autre chose', date: ajd });
  const r1 = ajouterRelance(M, { dossier: 'Devis', contact: 'Plomberie Durand', projet: 'Plombier' });
  const r2 = ajouterRelance(M, { dossier: 'Autre', contact: 'X', projet: 'Voiture' });
  const { effets } = await C.modifierItem(p, { archived: true });
  assert.equal(archive(t1), true); assert.equal(archive(t2), true); assert.equal(archive(t3), false);
  assert.equal(statut(r1), 'Clos'); assert.equal(statut(r2), 'En attente');
  assert.equal(effets.length, 3);
});

test('dossier renommé -> les attentes qui citent son nom suivent', async () => {
  const p = ajouterItem(M, { title: 'Plombier', type: 'Projet', projState: 'En cours' });
  const r1 = ajouterRelance(M, { dossier: 'Devis', contact: 'Durand', projet: 'Plombier' });
  await C.modifierItem(p, { title: 'Plombier cuisine' });
  assert.equal(page(M, r1).properties.Projet.rich_text[0].plain_text, 'Plombier cuisine');
});

test('changer seulement l’ordre : aucune lecture en plus, pas de rappels', async () => {
  const t = ajouterItem(M, { title: 'X', type: 'Projet' });
  M.appels.length = 0;
  await C.modifierItem(t, { order: 3 });
  assert.equal(M.appels.length, 2, 'lecture + écriture seulement');
  assert.equal(rappels.length, 0);
});

test('attente close -> la tâche « relancer » liée est rangée, « Lire la réponse » et « Payer » non', async () => {
  const t1 = ajouterItem(M, { title: 'Relancer Dupont', date: ajd });
  const t2 = ajouterItem(M, { title: 'Lire la réponse de Dupont : devis', date: ajd });
  const t3 = ajouterItem(M, { title: 'Payer Dupont', date: ajd });
  const r = ajouterRelance(M, { dossier: 'Devis', contact: 'Dupont', prochaine_relance: ajd });
  const { effets } = await C.changerRelance(r, 'clos');
  assert.equal(statut(r), 'Clos');
  assert.equal(archive(t1), true); assert.equal(archive(t2), false); assert.equal(archive(t3), false);
  assert.equal(effets.length, 1);
});

test('attente relancée (+7 j) : compteur +1, aucune tâche touchée', async () => {
  const t1 = ajouterItem(M, { title: 'Relancer Dupont', date: ajd });
  const r = ajouterRelance(M, { dossier: 'Devis', contact: 'Dupont', prochaine_relance: ajd, nombre_relances: 1 });
  const { effets } = await C.changerRelance(r, 'relance');
  assert.equal(statut(r), 'Relancé');
  assert.equal(page(M, r).properties['Nombre de relances'].number, 2);
  assert.equal(archive(t1), false);
  assert.equal(effets.length, 0);
});

test('attente « plus tard » : la date est écrite dans Notion (vue sur tous les appareils)', async () => {
  const r = ajouterRelance(M, { dossier: 'Devis', contact: 'Dupont', prochaine_relance: ajd });
  await C.changerRelance(r, 'tard', { prochaine: '2026-11-20' });
  assert.equal(prochaine(r), '2026-11-20');
  await assert.rejects(C.changerRelance(r, 'tard', { prochaine: 'demain' }));
});

test('Reçu -> carte « Lire la réponse », attente Répondu, tâche relancer rangée, dossier En cours', async () => {
  const { reponseRecue, getRelance } = await import('../api/_relances.js');
  const p = ajouterItem(M, { title: 'Toiture', type: 'Projet', projState: 'En attente' });
  const t1 = ajouterItem(M, { title: 'Relancer Dupont', date: ajd, parent: p });
  const r = ajouterRelance(M, { dossier: 'Devis', contact: 'Dupont', projet: 'Toiture', prochaine_relance: ajd });
  const res = await reponseRecue(await getRelance(r), 'Reçu');
  assert.equal(statut(r), 'Répondu');
  assert.equal(archive(t1), true);
  assert.equal(page(M, p).properties['État projet'].select.name, 'En cours');
  const cartes = [...M.pages.values()].filter((x) => x.parent.data_source_id === LISTE && /^Lire la réponse/.test(x.properties['Élément'].title[0].plain_text));
  assert.equal(cartes.length, 1);
  assert.equal(cartes[0].properties['Archivé'].checkbox, false, 'la nouvelle carte n’est pas rangée par erreur');
  assert.equal(res.effets.length, 1);
});

test('Reçu : si la carte ne peut pas être créée, l’attente reste ouverte (on pourra réessayer)', async () => {
  const { reponseRecue, getRelance } = await import('../api/_relances.js');
  const r = ajouterRelance(M, { dossier: 'Devis', contact: 'Dupont', prochaine_relance: ajd });
  const vrai = global.fetch;
  global.fetch = async (u, o) => { if (String(u).endsWith('/v1/pages') && o.method === 'POST') return { ok: false, status: 500, json: async () => ({ message: 'panne' }) }; return vrai(u, o); };
  await assert.rejects(reponseRecue(await getRelance(r), 'Reçu'));
  global.fetch = vrai;
  assert.equal(statut(r), 'En attente');
});

test('un domino raté n’empêche pas les autres', async () => {
  const t = ajouterItem(M, { title: 'Relancer Dupont', date: ajd });
  const r1 = ajouterRelance(M, { dossier: 'A', contact: 'Dupont' });
  const r2 = ajouterRelance(M, { dossier: 'B', contact: 'Dupont' });
  const vrai = global.fetch;
  let n = 0;
  global.fetch = async (u, o) => { if (String(u).includes(r1.replace(/-/g, '').slice(-6)) && o && o.method === 'PATCH' && n++ === 0) return { ok: false, status: 500, json: async () => ({ message: 'panne' }) }; return vrai(u, o); };
  const { effets } = await C.modifierItem(t, { archived: true });
  global.fetch = vrai;
  assert.equal(statut(r2), 'Clos');
  assert.equal(effets.length, 1);
});

test('relecture : « répondu » (ancien écran, Claude) = statut + dominos, sans carte ; « Annuler » remet les tâches rangées', async () => {
  const t1 = ajouterItem(M, { title: 'Relancer Dupont', date: ajd });
  const t2 = ajouterItem(M, { title: 'Rappeler Dupont', date: ajd, archived: true, faitLe: ajd }); // déjà faite par Franck
  const r = ajouterRelance(M, { dossier: 'Devis', contact: 'Dupont', prochaine_relance: ajd });
  const avant = { statut: 'En attente', envoye_le: null, prochaine_relance: ajd, nombre_relances: 0 };
  const { effets } = await C.changerRelance(r, 'repondu');
  assert.equal(statut(r), 'Répondu');
  assert.equal(archive(t1), true);
  assert.equal(effets.length, 1);
  assert.equal([...M.pages.values()].filter((x) => x.parent.data_source_id === LISTE && /^Lire la réponse/.test(x.properties['Élément'].title[0].plain_text)).length, 0, 'pas de carte');
  const u = await C.changerRelance(r, 'retour', { avant });
  assert.equal(statut(r), 'En attente');
  assert.equal(archive(t1), false, 'la tâche rangée avec l’attente revient');
  assert.equal(archive(t2), true, 'une tâche faite par Franck ne revient pas');
  assert.equal(u.effets.length, 1);
});

test('relecture : la carte « Lire la réponse » n’est jamais créée deux fois', async () => {
  const { reponseRecue, getRelance } = await import('../api/_relances.js');
  const r = ajouterRelance(M, { dossier: 'Devis', contact: 'Dupont', prochaine_relance: ajd });
  const vrai = global.fetch;
  let bloque = true; // 1er essai : la carte est créée mais l'écriture du statut échoue
  global.fetch = async (u, o) => { if (bloque && o && o.method === 'PATCH' && String(u).includes('/pages/' + r)) return { ok: false, status: 500, json: async () => ({ message: 'panne' }) }; return vrai(u, o); };
  await assert.rejects(reponseRecue(await getRelance(r), 'Reçu'));
  bloque = false; global.fetch = vrai;
  await reponseRecue(await getRelance(r), 'Reçu');
  const cartes = [...M.pages.values()].filter((x) => x.parent.data_source_id === LISTE && /^Lire la réponse/.test(x.properties['Élément'].title[0].plain_text));
  assert.equal(cartes.length, 1);
  assert.equal(statut(r), 'Répondu');
});

test('relecture : un nouvel essai après une coupure ne fait pas perdre les dominos', async () => {
  const t = ajouterItem(M, { title: 'Relancer Dupont', date: ajd });
  const r = ajouterRelance(M, { dossier: 'Devis', contact: 'Dupont' });
  const vrai = global.fetch;
  let n = 0; // la 1re écriture de la tâche passe dans Notion mais la réponse se perd (429) -> nouvel essai
  global.fetch = async (u, o) => { const res = await vrai(u, o); if (o && o.method === 'PATCH' && String(u).includes('/pages/' + t) && n++ === 0) return { ok: false, status: 429, json: async () => ({ message: 'ralentir' }) }; return res; };
  await C.modifierItem(t, { archived: true });
  global.fetch = vrai;
  assert.equal(statut(r), 'Clos');
});

test('relecture : notes très longues -> le repère le plus récent est gardé (rouverture possible)', async () => {
  const t = ajouterItem(M, { title: 'Relancer Dupont', date: ajd });
  const r = ajouterRelance(M, { dossier: 'Devis', contact: 'Dupont', notes: 'x'.repeat(1890) });
  await C.modifierItem(t, { archived: true });
  assert.match(notes(r), new RegExp('\[' + t + '\]'));
  await C.modifierItem(t, { archived: false });
  assert.equal(statut(r), 'En attente');
});

test('relecture : pouls — robot qui réécrit sa ligne = pas de rechargement ; 2e changement dans la même minute = vu', async () => {
  const { pouls } = await import('../api/items.js');
  const { JOURNAL } = await import('./faux.js');
  const t = ajouterItem(M, { title: 'A', date: ajd });
  const robot = ajouterItem(M, { title: 'Tri des mails (Mon QG)' }); // déplacé dans le Journal
  page(M, robot).parent.data_source_id = JOURNAL; page(M, robot).properties.Type = { select: { name: 'Tâche auto' } };
  const p1 = await pouls();
  page(M, robot).properties['Résumé'] = { rich_text: [{ plain_text: 'jeton renouvelé' }] }; page(M, robot).last_edited_time = M.horloge();
  const p2 = await pouls();
  assert.equal(p2.j, p1.j, 'la ligne du robot ne déclenche rien');
  const fige = page(M, t).last_edited_time;
  page(M, t).properties['Archivé'] = { checkbox: true }; page(M, t).last_edited_time = fige; // même minute
  const p3 = await pouls();
  assert.notEqual(p3.l, p2.l, 'changement vu malgré la même heure');
});

test('tour 3 : dossier rouvert -> ses tâches rangées avec lui reviennent (pas celles faites)', async () => {
  const p = ajouterItem(M, { title: 'Plombier', type: 'Projet', projState: 'En cours' });
  const t1 = ajouterItem(M, { title: 'Appeler le plombier', parent: p });
  const t2 = ajouterItem(M, { title: 'Payer', parent: p, archived: true, faitLe: ajd });
  await C.modifierItem(p, { archived: true });
  assert.equal(archive(t1), true);
  const { effets } = await C.modifierItem(p, { archived: false });
  assert.equal(archive(t1), false);
  assert.equal(archive(t2), true);
  assert.ok(effets.some((e) => e.id === t1));
});

test('tour 3 : une attente rouverte ne ramène que les tâches de SA DERNIÈRE fermeture', async () => {
  const t = ajouterItem(M, { title: 'Relancer Dupont', date: ajd });
  const r = ajouterRelance(M, { dossier: 'Devis', contact: 'Dupont' });
  const avant = { statut: 'En attente', prochaine_relance: ajd, nombre_relances: 0 };
  await C.changerRelance(r, 'clos');           // T rangée
  await C.changerRelance(r, 'retour', { avant }); // T revient
  assert.equal(archive(t), false);
  await C.modifierItem(t, { archived: true });  // Franck : « Jamais » sur T (ferme aussi l'attente)
  assert.equal(statut(r), 'Clos');
  await C.changerRelance(r, 'retour', { avant }); // l'attente revient…
  assert.equal(archive(t), true, '…mais pas la tâche que Franck a retirée');
});

test('tour 3 : « sans dominos » (Changer tâche <-> attente) ne touche à rien d’autre', async () => {
  const t = ajouterItem(M, { title: 'Appeler le plombier Durand', date: ajd });
  const r = ajouterRelance(M, { dossier: 'Appeler le plombier Durand', contact: 'Durand' });
  await C.modifierItem(t, { archived: true }, { dominos: false });
  assert.equal(statut(r), 'En attente');
  const t2 = ajouterItem(M, { title: 'Relancer Durand', date: ajd });
  await C.changerRelance(r, 'clos', { dominos: false });
  assert.equal(archive(t2), false);
});
