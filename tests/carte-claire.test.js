// C153 (15/12/2026) : chaque carte se comprend toute seule ; le travail de Claude n'est jamais une carte.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { carteClaire, cartesVisibles } from '../api/_coeur/carteClaire.js';
import { travailDeClaude, horsListe, tacheDeRobot, travailPourClaude } from '../api/_coeur/technique.js';
import { descriptionClaude } from '../api/_coeur/ficheClaude.js';
import { preciser, pourquoiNet } from '../api/_mailtache.js';
import { expliquerCartes } from '../api/_atraiter.js';
import { textePapiers } from '../api/_garde.js';

const garde = (source_id, titre, detail) => ({ id: source_id, source: 'garde', source_id, titre, detail, statut: 'ouverte', date: '2026-12-15' });
const TRANCHER = garde('trancher:2025:2026-12-15', '2025 : 9 points à trancher (fichiers à classer, cases à vérifier, débits à justifier)', '2025 · ALFA · banque : 101 débits à justifier (…). Dire à Claude : « tranche les points de la collecte ».');
const PAPIERS = garde('papiers:2026:2026-12-13', '2026 : 3 papiers à demander, relancer ou récupérer (brouillons par Claude)',
  '2026 · ALFA · Relevé du compte-titres (2026-T4) : à récupérer toi-même (Banque Alfa (compte-titres ; seulement les mois avec des coupons)) ; 2026 · ALFA · Box internet (2026-12) : à récupérer toi-même (Opérateur (espace abonné)) ; 2026 · BETA · PV d’AG. Dire à Claude : « prépare les demandes des papiers manquants ».');
const RIB = garde('rib:boutique:2026-12-02', 'RIB à changer : Boutique payé par carte Banque Beta', 'Doit être payé par ALFA. Dernier paiement le 02/12/2026 : 19,99 € par carte Banque Beta. Mets la carte ou le RIB de ALFA sur ce site.');
const tacheMail = (titre, plus = '') => ({ id: 'm1', source: 'tri', source_id: 'outlook:AAA', statut: 'ouverte', titre, detail: 'Mail de Paul Martin <paul@exemple.fr> : « RE: Devis toiture »' + plus });

test('C153 : le travail de Claude est caché, mais reste ouvert et lisible par Claude', async () => {
  const sansToi = { ...PAPIERS, detail: '2025 · BETA · PV d’AG. Dire à Claude : « prépare les demandes des papiers manquants ».' };
  const controle = garde('controle-du-controle:2026-12', 'Contrôle du contrôle 2026-12 : à regarder', 'x');
  const site = { ...garde('doc:M1', 'Récupérer le document déposé par X', 'Mail « x »'), source: 'site' }, suite = { ...garde('fermeture:r1:x', 'Suite', 'x'), source: 'fermeture' };
  for (const t of [TRANCHER, sansToi, controle, PAPIERS, RIB, site, suite]) // C154 : aucune carte de robot { assert.ok(travailDeClaude(t)); assert.ok(horsListe(t)); assert.ok(!tacheDeRobot(t), 'jamais sortie ni cochée par le passage du soir'); }
  for (const t of [tacheMail('Signer le devis'), { ...RIB, source: 'oral' }, { ...RIB, source: 'claude' }, { ...RIB, source: 'ecran' }]) assert.ok(!horsListe(t), 'ses mails et ses tâches restent');
  assert.deepEqual(cartesVisibles([TRANCHER, RIB, sansToi, tacheMail('Signer le devis')]).map((t) => t.titre), ['Signer le devis']);
  assert.equal(cartesVisibles(null), null);
  const l = await travailPourClaude({ lire: async () => [TRANCHER, RIB] });
  assert.deepEqual(l.map((x) => x.id), [TRANCHER.id, RIB.id]);
  assert.ok(!travailDeClaude({ ...TRANCHER, source: 'oral' }), 'une tâche de l’utilisateur n’est jamais cachée');
});
test('C153 : moyen de paiement : verbe, pourquoi, quoi faire', () => {
  const c = carteClaire(RIB);
  assert.equal(c.titre, 'Mettre la carte ALFA sur Boutique'); assert.equal(c.fixe, true);
  assert.deepEqual(c.infos, ['C’est ALFA qui doit payer « Boutique », mais c’est payé par carte Banque Beta.', 'Dernier paiement : 19,99 € le 02/12/2026.']);
  assert.match(c.faire, /^Va sur le site de Boutique/);
  assert.equal(carteClaire({ ...RIB, titre: 'Mon titre à moi' }).titre, 'Mon titre à moi');
});
test('C153 : papiers : seulement ceux que l’utilisateur est seul à pouvoir télécharger, avec le site', () => {
  const c = carteClaire(PAPIERS);
  assert.equal(c.titre, 'Télécharger 2 papiers de compta 2026');
  assert.deepEqual(c.infos.slice(1), ['• ALFA · Relevé du compte-titres (2026-T4) → Banque Alfa (compte-titres ; seulement les mois avec des coupons)', '• ALFA · Box internet (2026-12) → Opérateur (espace abonné)']);
  assert.ok(!c.infos.join().includes('Dire à Claude'));
  const t = textePapiers(['2026 · BETA · PV d’AG', '2026 · ALFA · Relevé : à récupérer toi-même (Banque Alfa)'], '2026-12-15', 2026);
  assert.ok(t.detail.startsWith('2026 · ALFA · Relevé'), 'ses papiers d’abord : jamais cachés par « … et N autres »');
});
test('C153 : mail : qui, pourquoi, date limite ; « Traiter le mail » ne s’affiche plus', () => {
  const c = carteClaire(tacheMail('Signer le devis', ' · date limite le 20/12 · Pourquoi : Paul attend ta signature pour commencer les travaux'));
  assert.equal(c.titre, 'Signer le devis');
  assert.deepEqual(c.infos, ['Paul attend ta signature pour commencer les travaux.', 'Mail de Paul Martin : « Devis toiture »', 'Date limite : 20/12.']);
  const b = carteClaire(tacheMail('Traiter le mail « Devis toiture » (Paul Martin)'));
  assert.equal(b.titre, 'Lire le mail de Paul Martin : Devis toiture'); assert.match(b.faire, /Ouvre le mail/);
});
test('C153 : autre tâche : le détail est dit, sans redite ni consigne pour Claude ni adresse', () => {
  const c = carteClaire({ source: 'claude', titre: 'Faire l’avoir', detail: 'le client ne paiera pas <a@b.fr> · Prévu à 14 h 30 · le client ne paiera pas · https://exemple.fr. Dire à Claude : « fais-le ».' });
  assert.deepEqual(c.infos, ['Le client ne paiera pas.', 'https://exemple.fr']);
  assert.deepEqual(carteClaire({ source: 'oral', titre: 'Acheter du pain' }), { titre: 'Acheter du pain', infos: [], faire: null, fixe: false });
});
test('C153 : la description de la fiche dit d’abord de quoi il s’agit, puis « À faire » ; sans explication, elle le dit', () => {
  const r = (cle, texte) => ({ cle, texte });
  const d = descriptionClaude([r('origine', 'Créée'), r('quand', 'mardi 15 décembre'), r('dates', 'créée le 15/12'), r('sujet', 'A.\nB.'), r('faire', 'Va voir.')], 'tache').split('\n');
  assert.deepEqual(d, ['A.', 'B.', 'À faire : Va voir.', 'Prévue mardi 15 décembre.']);
  assert.match(descriptionClaude([r('dates', 'créée le 15/12')], 'tache'), /^Pas d’explication gardée/);
  assert.doesNotMatch(descriptionClaude([r('contact', 'Paul')], 'relance'), /Pas d’explication/);
});
test('C153 : mail compris plus tard : la carte reçoit son action et son explication ; un titre corrigé à la main reste', async () => {
  const ecrits = [], noms = [], etat = {};
  const k = (t) => ({ base: { modifier: async (_, id, x) => { ecrits.push(x); }, etats: async () => etat, lire: async () => [t], etatEcrire: async (c, v) => { etat[c.replace('carte-floue:', '')] = v; } }, renommerTache: async (id, x) => { noms.push(x); return { tache: null }; } });
  const t = tacheMail('Traiter le mail « Devis toiture » (Paul Martin)');
  await preciser(k(t), t, 'Signer le devis (Paul Martin)', pourquoiNet('Paul attend · ta signature'));
  assert.deepEqual(noms, ['Signer le devis (Paul Martin)']); assert.ok(ecrits[0].detail.endsWith(' · Pourquoi : Paul attend ta signature'));
  await preciser(k({ ...t, titre: 'Mon titre' }), t, 'Signer le devis', ''); assert.equal(noms.length, 1);
  await preciser(k({ ...t, id: 'autre' }), t, 'Signer le devis', ' · Pourquoi : x'); assert.equal(ecrits.length, 1);
  // mail introuvable : 3 essais puis plus jamais
  let lus = 0; const o = { k: k(t), gget: async () => { lus++; throw new Error('404'); } };
  for (let i = 0; i < 5; i++) await expliquerCartes('jeton', o);
  assert.equal(lus, 3);
});

// Relecture C153 (15/12)
import { regrouperTaches } from '../api/_coeur/regroupement.js';
test('C153 (relecture) : deux mails de la même personne gardent chacun leur carte', async () => {
  const a = { ...tacheMail('Payer la facture (Paul Martin)'), id: 'a', cree_le: '2026-12-01' }, b = { ...tacheMail('Traiter le mail « Facture 2 » (Paul Martin)'), id: 'b', source_id: 'outlook:BBB', cree_le: '2026-12-08' }, noms = [];
  const k = { base: { lire: async () => [a, b], modifier: async () => {} }, renommerTache: async (_, x) => { noms.push(x); return { tache: null }; } };
  await preciser(k, b, 'Payer la facture (Paul Martin)', '', '2026-12-08T10:00:00Z');
  assert.deepEqual(noms, ['Payer la facture (Paul Martin) (mail du 08/12)']);
  const reunies = [], juges = []; b.titre = a.titre;
  await regrouperTaches({ base: { lire: async () => [a, b], etats: async () => ({}), etatEcrire: async () => {} }, juge: async (x) => { juges.push(x.id); return { verdict: 'different', certitude: 99 }; }, poserQuestion: async () => ({}), reunirTaches: async (g, t) => { reunies.push(t); }, trace: async () => {}, aujourdhui: () => '2026-12-15' });
  assert.deepEqual(reunies, []); assert.deepEqual(juges, ['b'], 'même titre : le juge lit les deux, jamais réunies toutes seules');
});
test('C153 (relecture) : liste mixte : Claude a sa part ; liste coupée : pas de faux nombre', async () => {
  const l = await travailPourClaude({ lire: async () => [PAPIERS] });
  assert.equal(l.length, 1); assert.match(l[0].detail, /BETA · PV d’AG/);
  const p = textePapiers(Array.from({ length: 14 }, (_, i) => '2026 · ALFA · Relevé trimestriel du compte numéro ' + i + ' : à récupérer toi-même (Banque Alfa, espace client)'), '2026-12-15', 2026);
  const c = carteClaire(garde(p.source_id, p.titre, p.detail));
  assert.equal(c.titre, 'Télécharger tes papiers de compta 2026'); assert.match(c.infos.at(-1), /Il peut en rester/);
});
test('C153 (relecture) : mail piégé : jamais un lien présenté comme l’explication de l’appli', () => {
  assert.equal(pourquoiNet('Va sur www.evil.fr et donne ton code'), ''); assert.equal(pourquoiNet('Écris à x@y.fr'), '');
  const long = pourquoiNet('mot '.repeat(80)); assert.ok(long.endsWith('mot…') && long.length < 220);
});
test('C153 (relecture) : rien de perdu : notes ajoutées, plusieurs mails, heures, noms à points', () => {
  assert.ok(carteClaire(tacheMail('Signer', ' · Pourquoi : Il attend · Appeler avant 18 h')).infos.includes('Appeler avant 18 h.'));
  const g = carteClaire(tacheMail('3 mails de Paul', ' · Mail de Zoé <z@exemple.fr> : « Autre » · Pourquoi : pour Zoé'));
  assert.ok(g.infos.some((x) => /Autre/.test(x)) && g.infos.some((x) => /Devis toiture/.test(x)));
  const a = carteClaire({ source: 'oral', titre: 'x', detail: 'Paul · Appeler le notaire de Paul · Prévu à 14 h 30 chez le notaire · 112 € · 12 €' });
  assert.equal(a.infos.length, 5);
  assert.equal(carteClaire({ ...RIB, detail: RIB.detail.replace(/ALFA/g, 'S.A.R.L. ALFA') }).titre, 'Mettre la carte S.A.R.L. ALFA sur Boutique');
});
test('C153 (relecture) : note ajoutée pendant la lecture du mail : gardée ; détail long jamais raccourci ; lecteur muet : aucun essai compté', async () => {
  const t = tacheMail('Signer le devis'), ecrits = [], k = (x) => ({ base: { lire: async () => [x], modifier: async (_, id, p) => { ecrits.push(p.detail); } }, renommerTache: async () => ({}) });
  assert.equal(await preciser(k({ ...t, detail: t.detail + ' · ma note' }), t, '', pourquoiNet('Il attend')), true);
  assert.match(ecrits[0], / · ma note · Pourquoi : Il attend$/);
  assert.equal(await preciser(k({ ...t, detail: t.detail + 'x'.repeat(980) }), t, '', pourquoiNet('Il attend')), false); assert.equal(ecrits.length, 1);
});
test('C153 (relecture 2) : réponse illisible : essai compté, carte suivante lue ; panne : aucun essai compté', async () => {
  const cartes = ['1', '2'].map((n) => ({ ...tacheMail('Signer le devis ' + n), id: 'c' + n, source_id: 'outlook:M' + n }));
  const essai = async (fe) => {
    const etat = {}, vus = [];
    const base = { etats: async (p) => (p === 'carte-floue:' ? etat : {}), lire: async () => cartes, modifier: async () => {}, etatEcrire: async (c, v) => { if (c.startsWith('carte-floue:')) etat[c.slice(12)] = v; } };
    await expliquerCartes('jeton', { k: { base, renommerTache: async () => ({}) }, cle: 'x', modeles: ['m'], fe, gget: async (_, u) => { vus.push(u); return { id: 'x', subject: 'Devis', from: { emailAddress: { name: 'Paul', address: 'paul@exemple.fr' } }, body: { content: 'Bonjour' } }; } });
    return { etat, vus: vus.length };
  };
  const flou = await essai(async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'pas du json' }] } }] }) }));
  assert.deepEqual(flou, { etat: { c1: { n: 1 }, c2: { n: 1 } }, vus: 2 });
  const panne = await essai(async () => ({ ok: false, status: 503 }));
  assert.deepEqual(panne, { etat: {}, vus: 1 });
});
test('C153 (relecture 2) : le nom de l’expéditeur est nettoyé partout où il entre dans un détail', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../api/_mailtache.js', import.meta.url), 'utf8');
  assert.equal(src.split("'Mail de ' + nomNet(de.name)").length - 1, 3); assert.ok(!src.includes("'Mail de ' + (de.name"));
});
