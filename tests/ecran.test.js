// Scénarios de bout en bout : le vrai écran + le vrai serveur + un faux Notion.
// Chaque test vérifie qu'un élément traité disparaît PARTOUT (placard, priorités, compteurs, listes, dossiers, J'attends)
// tout de suite, qu'il ne revient pas au rechargement (même si Notion est en retard), et que ses dominos suivent.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { Q, vider, monde, attendre, cacher, panne, rappels } from './telephone.js';
import { ajouterItem, ajouterRelance, page, figer, degeler } from './faux.js';

const S = Q.S;
const ajd = Q.auj();
const demain = (() => { const d = new Date(ajd + 'T12:00:00'); d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10); })();
const M = () => monde();

beforeEach(async () => {
  vider();
  for (const e of Q.JV.entrees()) Q.JV.oublier(e.k, e.id);
  Q.retires.clear(); Q.P.toast = null; S.ecran = 'placard'; S.items = []; S.home = null; S.attente = {};
  try { localStorage.setItem('qg2_brief', JSON.stringify(ajd)); } catch { /* rien */ }
});

// ---------- outils de lecture « comme Franck voit l'écran » ----------
const cartes = () => Q.priorites().map((c) => c.titre);
const compteTaches = () => Q.photo().taches.length;
const compteRelances = () => Q.photo().dues.length;
const listeAujourdhui = () => S.items.filter(Q.VUES.today.test).filter((x) => x.type === 'Tâche').map((x) => x.title);
const jattends = () => Q.attentesV2().map((x) => x.dossier);
const statut = (id) => page(M(), id).properties.Statut.select.name;
const archive = (id) => page(M(), id).properties['Archivé'].checkbox;
const glisser = async (titre, sens) => {
  const c = Q.priorites().find((x) => x.titre === titre);
  assert.ok(c, 'carte « ' + titre + ' » visible');
  Q.partir(c, sens);
  return c;
};
const valider = async () => { if (Q.P.toast) Q.P.toast.commit(); await attendre(60); };

test('1. tâche du jour glissée « réglé » : disparaît de partout tout de suite, même avant l’envoi', async () => {
  ajouterItem(M(), { title: 'Éteindre le compteur', date: ajd });
  ajouterItem(M(), { title: 'Appeler la banque', date: ajd });
  await Q.charger();
  assert.deepEqual(cartes().sort(), ['Appeler la banque', 'Éteindre le compteur']);
  assert.equal(compteTaches(), 2);
  await glisser('Éteindre le compteur', 'fait');
  assert.deepEqual(cartes(), ['Appeler la banque'], 'plus dans les priorités');
  assert.equal(compteTaches(), 1, 'compteur Tâches à jour pendant le « Annuler »');
  await valider();
  assert.deepEqual(listeAujourdhui(), ['Appeler la banque'], 'plus dans la liste du jour');
  const id = S.items.find((x) => x.title === 'Éteindre le compteur').id;
  assert.equal(archive(id), true, 'enregistré dans Notion');
});

test('2. Notion en retard : la tâche réglée ne revient PAS au rechargement', async () => {
  const t = ajouterItem(M(), { title: 'Éteindre le compteur', date: ajd });
  await Q.charger();
  figer(M()); // les listes de Notion renvoient l'état d'avant
  await glisser('Éteindre le compteur', 'fait');
  await valider();
  assert.equal(archive(t), true);
  await Q.charger(); // rechargement pendant que Notion est en retard
  assert.deepEqual(cartes(), [], 'pas revenue dans les priorités');
  assert.equal(compteTaches(), 0);
  assert.deepEqual(listeAujourdhui(), []);
  degeler(M());
  await Q.charger();
  assert.deepEqual(cartes(), []);
});

test('3. appli fermée pendant le « Annuler » : l’action est quand même enregistrée', async () => {
  const t = ajouterItem(M(), { title: 'Payer la cantine', date: ajd });
  await Q.charger();
  await glisser('Payer la cantine', 'fait');
  cacher(); // Franck quitte l'appli dans les 4 s
  await attendre(60);
  assert.equal(archive(t), true);
});

test('4. tâche « relancer Dupont » réglée : l’attente Dupont disparaît de J’attends et des échéances, partout', async () => {
  const t = ajouterItem(M(), { title: 'Relancer Dupont pour le devis', date: ajd });
  const r = ajouterRelance(M(), { dossier: 'Devis toiture', contact: 'Jean Dupont', envoye_le: '2026-11-01', prochaine_relance: ajd });
  const r2 = ajouterRelance(M(), { dossier: 'Facture', contact: 'Martin', envoye_le: '2026-11-01', prochaine_relance: ajd });
  await Q.charger();
  assert.equal(compteRelances(), 2);
  assert.deepEqual(jattends().sort(), ['Devis toiture', 'Facture']);
  figer(M()); // Notion en retard dès le départ
  await glisser('Relancer Dupont pour le devis', 'fait');
  await valider();
  assert.equal(archive(t), true);
  assert.equal(statut(r), 'Clos', 'attente close dans Notion');
  assert.equal(statut(r2), 'En attente');
  assert.deepEqual(jattends(), ['Facture'], 'plus dans J’attends');
  assert.equal(compteRelances(), 1, 'compteur Relances à jour');
  assert.ok(!cartes().includes('Jean Dupont'), 'plus de carte échéance Dupont');
  await Q.charger();
  assert.deepEqual(jattends(), ['Facture'], 'ne revient pas au rechargement');
  assert.equal(compteRelances(), 1);
  degeler(M());
});

test('5. tâche décochée (Terminés) : elle revient, et l’attente fermée avec elle aussi', async () => {
  const t = ajouterItem(M(), { title: 'Relancer Dupont', date: ajd });
  const r = ajouterRelance(M(), { dossier: 'Devis', contact: 'Dupont', prochaine_relance: ajd });
  await Q.charger();
  await Q.modifier(t, { archived: true, faitLe: ajd });
  assert.equal(statut(r), 'Clos');
  await Q.modifier(t, { archived: false, faitLe: null });
  assert.equal(statut(r), 'En attente');
  for (const e of Q.JV.entrees()) Q.JV.oublier(e.k, e.id);
  await Q.charger();
  assert.ok(jattends().includes('Devis'));
  assert.ok(listeAujourdhui().includes('Relancer Dupont'));
});

test('6. tâche reportée à la semaine prochaine : sort d’aujourd’hui, la relance liée suit', async () => {
  const t = ajouterItem(M(), { title: 'Rappeler Dupont', date: ajd });
  const r = ajouterRelance(M(), { dossier: 'Devis', contact: 'Dupont', prochaine_relance: ajd });
  await Q.charger();
  assert.equal(compteRelances(), 1);
  figer(M());
  await Q.modifier(t, { date: { start: '2030-01-07' } });
  assert.deepEqual(cartes(), [], 'plus dans les priorités ni l’échéance');
  assert.equal(compteTaches(), 0);
  assert.equal(compteRelances(), 0, 'l’échéance liée est partie aussi');
  assert.equal(page(M(), r).properties['Prochaine relance'].date.start, '2030-01-07');
  await Q.charger();
  assert.equal(compteRelances(), 0, 'ne revient pas');
  assert.equal(compteTaches(), 0);
  degeler(M());
});

test('7. échéance glissée « fait » : sort du compteur et des cartes, reste dans J’attends (+7 jours)', async () => {
  const r = ajouterRelance(M(), { dossier: 'Devis', contact: 'Dupont', envoye_le: '2026-11-01', prochaine_relance: ajd });
  await Q.charger();
  assert.equal(compteRelances(), 1);
  figer(M());
  await glisser('Dupont', 'fait');
  assert.equal(compteRelances(), 0);
  await valider();
  assert.equal(statut(r), 'Relancé');
  assert.deepEqual(jattends(), ['Devis']);
  await Q.charger();
  assert.equal(compteRelances(), 0, 'ne revient pas au rechargement');
  degeler(M());
});

test('8. échéance « plus tard » au 4e report : remise à demain DANS NOTION (vue sur tous les appareils)', async () => {
  const r = ajouterRelance(M(), { dossier: 'Devis', contact: 'Dupont', prochaine_relance: ajd });
  localStorage.setItem('qg2_pause', JSON.stringify({ jour: ajd, cles: { [r]: { n: 3, jusqua: 0 } } }));
  await Q.charger();
  await glisser('Dupont', 'tard');
  await valider();
  assert.equal(page(M(), r).properties['Prochaine relance'].date.start, demain);
  localStorage.removeItem('qg2_pause');
  for (const e of Q.JV.entrees()) Q.JV.oublier(e.k, e.id);
  await Q.charger();
  assert.equal(compteRelances(), 0, 'un autre appareil ne la voit plus aujourd’hui non plus');
});

test('9. « Reçu » dans J’attends : sort de la liste, carte « Lire la réponse » au placard, tâche relancer rangée', async () => {
  const p = ajouterItem(M(), { title: 'Toiture', type: 'Projet', projState: 'En attente' });
  const t = ajouterItem(M(), { title: 'Relancer Dupont', date: ajd, parent: p });
  const r = ajouterRelance(M(), { dossier: 'Devis', contact: 'Dupont', projet: 'Toiture', prochaine_relance: '2030-01-01' });
  await Q.charger();
  assert.deepEqual(jattends(), ['Devis']);
  await Q.recu(r);
  await attendre(60);
  assert.deepEqual(jattends(), []);
  assert.equal(statut(r), 'Répondu');
  assert.equal(archive(t), true);
  assert.ok(cartes().some((c) => /^Lire la réponse de Dupont/.test(c)), 'carte de la réponse visible');
  assert.ok(!cartes().includes('Relancer Dupont'));
});

test('10. dossier fini : ses tâches et attentes disparaissent de partout, le dossier sort de Mes dossiers', async () => {
  const p = ajouterItem(M(), { title: 'Plombier', type: 'Projet', projState: 'En cours' });
  ajouterItem(M(), { title: 'Payer le plombier', parent: p, date: ajd });
  const r = ajouterRelance(M(), { dossier: 'Devis', contact: 'Durand', projet: 'Plombier', prochaine_relance: ajd });
  await Q.charger();
  assert.equal(Q.dossiersV2().encours.length, 1);
  figer(M());
  const pr = Q.modifier(p, { archived: true });
  // tout de suite, avant même la réponse du serveur :
  assert.equal(Q.dossiersV2().encours.length, 0);
  assert.equal(compteTaches(), 0, 'la tâche du dossier est partie');
  assert.deepEqual(jattends(), [], 'l’attente du dossier est partie');
  await pr;
  assert.equal(statut(r), 'Clos');
  await Q.charger();
  assert.equal(compteTaches(), 0); assert.deepEqual(jattends(), []); assert.equal(Q.dossiersV2().encours.length, 0);
  degeler(M());
});

test('11. le serveur refuse : tout revient comme avant (rien de faux affiché)', async () => {
  const t = ajouterItem(M(), { title: 'Relancer Dupont', date: ajd });
  ajouterRelance(M(), { dossier: 'Devis', contact: 'Dupont', prochaine_relance: ajd });
  await Q.charger();
  panne(true);
  await Q.modifier(t, { archived: true, faitLe: ajd });
  panne(false);
  await attendre(60);
  assert.equal(archive(t), false);
  assert.ok(listeAujourdhui().includes('Relancer Dupont'), 'la tâche est revenue');
  assert.deepEqual(jattends(), ['Devis'], 'l’attente est revenue');
});

test('12. changement fait par Claude ou un autre appareil : vu en moins de 10 s (pouls)', async () => {
  const t = ajouterItem(M(), { title: 'Acheter du pain', date: ajd });
  await Q.charger();
  await Q.pouls(); // 1re prise de pouls
  assert.ok(listeAujourdhui().includes('Acheter du pain'));
  const pg = page(M(), t); pg.properties['Archivé'] = { checkbox: true }; pg.last_edited_time = M().horloge(); // Claude coche la tâche
  await Q.pouls();
  assert.ok(!listeAujourdhui().includes('Acheter du pain'));
});

test('13. deux rechargements croisés : l’ancien qui arrive en retard est ignoré', async () => {
  const t = ajouterItem(M(), { title: 'A', date: ajd });
  M().retard = 0;
  const vrai = globalThis.fetch;
  let premier = true;
  globalThis.fetch = async (u, o) => {
    if (String(u) === '/api/items' && premier) { premier = false; const r = await vrai(u, o); await attendre(120); return r; } // vieille réponse lente
    return vrai(u, o);
  };
  const lent = Q.charger({ items: true });
  await attendre(10);
  page(M(), t).properties['Archivé'] = { checkbox: true };
  await Q.charger({ items: true }); // réponse récente : A est fait
  await lent; // la vieille réponse arrive après
  globalThis.fetch = vrai;
  assert.deepEqual(listeAujourdhui(), [], 'la vieille réponse n’a pas remis A');
});

test('14. rappels Outlook resynchronisés après « fait », « report », pas après un simple tri d’ordre', async () => {
  const t = ajouterItem(M(), { title: 'RDV dentiste', date: ajd + 'T15:00:00+07:00' });
  await Q.charger();
  rappels.length = 0;
  await Q.modifier(t, { archived: true });
  assert.ok(rappels.length >= 1);
  rappels.length = 0;
  await Q.modifier(t, { order: 2 });
  assert.equal(rappels.length, 0);
});

test('15. idée transformée en tâche, puis tâche sans date : bons écrans à chaque étape', async () => {
  const i = ajouterItem(M(), { title: 'Vendre de l’eau tiède', type: 'Idée' });
  await Q.charger();
  await Q.modifier(i, { type: 'Tâche' });
  assert.ok(Q.sansDate().some((x) => x.id === i), 'passe au tri des sans date');
  await Q.modifier(i, { date: { start: ajd } });
  assert.ok(!Q.sansDate().some((x) => x.id === i));
  assert.ok(cartes().includes('Vendre de l’eau tiède'), 'au placard aujourd’hui');
});

test('16. mail réglé : ne revient pas si Outlook n’a pas encore enlevé le drapeau', async () => {
  await Q.charger();
  S.home = S.home || {};
  S.home.enCours = [{ id: 'mail1', de: 'Cesare', sujet: 'Contrat' }];
  Q.mailFini(S.home.enCours[0]);
  S.home.enCours = [{ id: 'mail1', de: 'Cesare', sujet: 'Contrat' }]; // Outlook renvoie encore le mail
  Q.JV.appliquer(S, ajd);
  assert.equal(S.home.enCours.length, 0);
});

test('17. « Annuler » dans les 4 s : rien n’est envoyé, la carte revient', async () => {
  const t = ajouterItem(M(), { title: 'Laver la voiture', date: ajd });
  await Q.charger();
  await glisser('Laver la voiture', 'fait');
  assert.deepEqual(cartes(), []);
  Q.annuler();
  await attendre(60);
  assert.deepEqual(cartes(), ['Laver la voiture']);
  assert.equal(archive(t), false);
});

test('18. « Jamais » sur une tâche « relancer » : rangée (pas cochée faite), attente liée close', async () => {
  const t = ajouterItem(M(), { title: 'Relancer le syndic Martinez', date: ajd });
  const r = ajouterRelance(M(), { dossier: 'Travaux', contact: 'Martinez', prochaine_relance: '2030-01-01' });
  await Q.charger();
  const c = Q.priorites().find((x) => x.titre === 'Relancer le syndic Martinez');
  Q.partir(c, 'jamais'); await valider();
  assert.equal(archive(t), true);
  assert.equal(page(M(), t).properties['Fait le'].date, null, 'pas comptée comme faite');
  assert.equal(statut(r), 'Clos');
  assert.deepEqual(jattends(), []);
});

test('19. échéance « Jamais » : attente close, la tâche « relancer » liée disparaît aussi', async () => {
  const t = ajouterItem(M(), { title: 'Relancer Dupont', date: ajd });
  const r = ajouterRelance(M(), { dossier: 'Devis', contact: 'Dupont', prochaine_relance: ajd });
  await Q.charger();
  figer(M());
  const c = Q.priorites().find((x) => x.genre === 'relance');
  Q.partir(c, 'jamais');
  await valider();
  assert.equal(statut(r), 'Clos');
  assert.equal(archive(t), true);
  assert.ok(!cartes().includes('Relancer Dupont'), 'la tâche liée a quitté les priorités');
  assert.equal(compteTaches(), 0);
  await Q.charger();
  assert.equal(compteTaches(), 0, 'ne revient pas');
  degeler(M());
});

test('20. rendez-vous retiré : sort de « Maintenant », de la journée et de la carte « Préparer »', async () => {
  const dans10 = new Date(Date.now() + 10 * 60000);
  const pad = (n) => String(n).padStart(2, '0');
  const off = -dans10.getTimezoneOffset(); const z = (off >= 0 ? '+' : '-') + pad(Math.floor(Math.abs(off) / 60)) + ':' + pad(Math.abs(off) % 60);
  const iso = ajd + 'T' + pad(dans10.getHours()) + ':' + pad(dans10.getMinutes()) + ':00' + z;
  const rv = ajouterItem(M(), { title: 'Notaire', type: 'Agenda', date: iso });
  const rv2 = ajouterItem(M(), { title: 'Garage', type: 'Agenda', date: demain });
  await Q.charger();
  if (dans10.getDate() === new Date().getDate()) assert.ok(Q.cartesMaintenant().some((c) => c.titre === 'Notaire'));
  assert.ok(Q.cartesPrep().some((c) => c.titre === 'Préparer : Garage'));
  figer(M());
  await Q.modifier(rv, { archived: true });
  await Q.modifier(rv2, { archived: true });
  await Q.charger();
  assert.ok(!Q.cartesMaintenant().some((c) => c.titre === 'Notaire'));
  assert.ok(!Q.aHeureFixe().some((x) => x.title === 'Notaire'));
  assert.ok(!Q.cartesPrep().length);
  degeler(M());
});

test('20 bis. rendez-vous sans heure (minuit) : jamais en rouge ; le rendez-vous à vraie heure passe devant, sans doublon', async () => {
  const pad = (n) => String(n).padStart(2, '0');
  const isoDe = (d) => { const off = -d.getTimezoneOffset(); return jourIsoLocal(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':00' + (off >= 0 ? '+' : '-') + pad(Math.floor(Math.abs(off) / 60)) + ':' + pad(Math.abs(off) % 60); };
  const jourIsoLocal = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const dans50 = new Date(Date.now() + 50 * 60000);
  if (jourIsoLocal(dans50) !== ajd) return; // tard le soir : le cas ne se pose pas
  const minuit = new Date(ajd + 'T00:00:00'), fin = new Date(ajd + 'T23:00:00');
  ajouterItem(M(), { title: 'Signature vente', type: 'Agenda', date: { start: isoDe(minuit), end: isoDe(fin) } });
  ajouterItem(M(), { title: 'RDV médical', type: 'Agenda', date: isoDe(dans50) });
  await Q.charger();
  const mt = Q.cartesMaintenant().map((c) => c.titre);
  assert.ok(!mt.includes('Signature vente'), 'pas de « Maintenant · 0 h »');
  assert.equal(mt[0], 'RDV médical', 'le rendez-vous à vraie heure est en rouge 1 h avant');
  const h = Q.ecranPlacard();
  assert.equal((h.match(/RDV médical/g) || []).length, 1, 'pas de doublon carte rouge + liste');
  assert.match(h, /Aujourd’hui · heure à confirmer/);
  assert.doesNotMatch(h, /En cours · 0 h/);
});

test('21. habitude faite : comptée « réglée » dans la jauge, jamais dans les tâches', async () => {
  const h = ajouterItem(M(), { title: 'Marcher 30 min', type: 'Habitude', frequence: 'Chaque jour' });
  await Q.charger();
  const avant = Q.jaugeDetail().fj;
  await Q.modifier(h, { faitLe: ajd });
  assert.equal(Q.jaugeDetail().fj, avant + 1);
  assert.equal(compteTaches(), 0);
});

test('22. tri des sans date : « Je ne sais pas » -> idée ; « Plus utile » -> rangée ; plus jamais au tri', async () => {
  const a = ajouterItem(M(), { title: 'Ranger le garage' });
  const b = ajouterItem(M(), { title: 'Vieux truc', created: '2020-01-01T00:00:00.000Z' });
  await Q.charger();
  assert.equal(Q.sansDate().length, 2);
  figer(M());
  Q.trier('plus'); await attendre(40); // le plus ancien d'abord : « Vieux truc »
  Q.trier('idee'); await attendre(40);
  await Q.charger();
  assert.equal(Q.sansDate().length, 0, 'ne reviennent pas au tri');
  assert.equal(archive(b), true);
  assert.equal(page(M(), a).properties.Type.select.name, 'Idée');
  degeler(M());
});

test('23. tâche ajoutée : reste visible même si Notion ne la liste pas encore', async () => {
  await Q.charger();
  figer(M());
  S.brouillon = 'Acheter des ampoules';
  await Q.ajouter();
  await Q.charger();
  assert.ok(listeAujourdhui().includes('Acheter des ampoules'));
  degeler(M());
});

test('24. revue des idées : « J’en fais un dossier » -> apparaît dans Mes dossiers (pas lancés) et au tri', async () => {
  const i = ajouterItem(M(), { title: 'Gîte en Bretagne', type: 'Idée' });
  await Q.charger();
  S.revue = [i];
  figer(M());
  Q.decideIdee('dossier'); await attendre(40);
  await Q.charger();
  assert.ok(Q.dossiersV2().pasLances.some((d) => d.p.title === 'Gîte en Bretagne'));
  assert.ok(Q.sansDate().some((x) => x.id === i));
  degeler(M());
});

test('25. « Changer » une tâche en J’attends (même titre) : la nouvelle attente reste ouverte', async () => {
  const t = ajouterItem(M(), { title: 'Appeler le plombier Durand', date: ajd });
  const r = ajouterRelance(M(), { dossier: 'Appeler le plombier Durand', contact: 'Durand', prochaine_relance: '2030-01-01' });
  await Q.charger();
  await Q.modifier(t, { archived: true }, '', { dominos: false });
  assert.equal(statut(r), 'En attente');
  assert.deepEqual(jattends(), ['Appeler le plombier Durand']);
  const t2 = ajouterItem(M(), { title: 'Relancer Durand', date: ajd });
  await Q.charger();
  await Q.agirRelance(r, 'clos', {}, { dominos: false });
  assert.equal(archive(t2), false);
  assert.ok(listeAujourdhui().includes('Relancer Durand'));
});

// ---------- Mails « À lire » (10/11) ----------
const avecOutlook = async (fn) => { // Outlook simulé pour « vu » / « drapeau »
  const vrai = globalThis.fetch, appels = [];
  globalThis.fetch = async (u, o = {}) => { if (/op=mail(vu|drapeau)/.test(String(u))) { appels.push({ u: String(u), b: JSON.parse(o.body) }); return { ok: !globalThis.__panneOutlook, status: globalThis.__panneOutlook ? 502 : 200, json: async () => (globalThis.__panneOutlook ? { message: 'Outlook 502' } : { ok: true }), headers: { get: () => null } }; } return vrai(u, o); };
  try { await fn(appels); } finally { globalThis.fetch = vrai; globalThis.__panneOutlook = false; }
};
const homeAvec = (aLire, enCours = []) => { S.home = S.home || {}; S.home.aLire = aLire; S.home.enCours = enCours; S.home.enCoursLu = new Date().toISOString(); };
const m1 = { id: 'L1', de: 'Dr Martin', adresse: 'dr.martin@clinique.fr', sujet: 'Résultats' };
const m2 = { id: 'L2', de: 'Agence', adresse: 'agence@immo.fr', sujet: 'Info' };

test('26. Journal des mails : bloc de l’accueil sans chiffre (17/11 : un seul chiffre, l’anneau), hors chiffre Mails', async () => {
  await Q.charger();
  homeAvec([m1, m2]);
  S.ecran = 'placard';
  assert.match(Q.ecranPlacard(), /data-act="pl:photo:alire">Mails <i class="pq-neuf"/); // 17/11 16 h : petit lien Mails, point bleu s'il y a du nouveau
  assert.ok(!/class="ac-n"/.test(Q.ecranPlacard()), 'plus de chiffre à côté des titres de blocs');
  assert.equal(Q.photo().mails.length, 0, 'ne compte pas dans le chiffre Mails');
  homeAvec([]);
  assert.ok(!/class="ac-n"/.test(Q.ecranPlacard()));
});

test('27. « Vu » : sort de la liste, ne revient pas au rechargement même si Outlook est en retard', async () => {
  await Q.charger();
  await avecOutlook(async (appels) => {
    homeAvec([m1, m2]);
    Q.mailVu(m1); await attendre(20);
    assert.deepEqual(Q.aLire().map((m) => m.id), ['L2']);
    assert.equal(appels[0].b.id, 'L1');
    homeAvec([m1, m2]); Q.JV.appliquer(S, ajd); // rechargement : Outlook renvoie encore L1 non lu
    assert.deepEqual(Q.aLire().map((m) => m.id), ['L2']);
  });
});

test('28. « Drapeau » : quitte « À lire », monte tout de suite dans les mails à traiter (+1), expéditeur envoyé pour apprendre', async () => {
  await Q.charger();
  await avecOutlook(async (appels) => {
    homeAvec([m1], []);
    Q.mailDrapeau(m1); await attendre(20);
    assert.equal(Q.aLire().length, 0);
    assert.deepEqual(Q.photo().mails.map((m) => m.id), ['L1']);
    assert.equal(appels[0].b.adresse, 'dr.martin@clinique.fr');
    homeAvec([m1], []); Q.JV.appliquer(S, ajd); // rechargement avant qu'Outlook suive
    assert.deepEqual(Q.photo().mails.map((m) => m.id), ['L1']);
    assert.equal(Q.aLire().length, 0);
  });
});

test('29. Outlook refuse le drapeau : le mail revient dans « À lire », rien de faux affiché', async () => {
  await Q.charger();
  await avecOutlook(async () => {
    globalThis.__panneOutlook = true;
    homeAvec([m1], []);
    const vrai = globalThis.fetch;
    Q.mailDrapeau(m1); await attendre(40);
    homeAvec([m1], []); Q.JV.appliquer(S, ajd);
    assert.deepEqual(Q.aLire().map((m) => m.id), ['L1']);
    assert.equal(Q.photo().mails.length, 0);
  });
});
