// Lot ecrans-tout-est-la (22/12/2026, audit EL-2, É-E3, É-E4, É-E5) : « Mes comptes » ne dit 100 %, « Rien ne manque » ou
// « Rien à récupérer » que si tout est lu et si la signature est confirmée. La vraie page tourne dans un bac à sable, réponses inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { feux } from '../api/_bilan_nuit.js';

const AN = new Date().getFullYear();
const lire = (f) => fs.readFileSync(new URL('../public/' + f, import.meta.url), 'utf8');
const cases = (...etats) => ({ groupes: [{ nom: 'G', docs: [{ id: 'd', nom: 'Doc', ou: 'Site', cases: etats.map((etat) => ({ etat, libelle: 'x' })) }] }] });
const COMPLET = cases('ok');
const JAMAIS = Symbol('jamais');

/** Ouvre la page. rep(url) rend la réponse, JAMAIS (pas de réponse) ou { http: 504 }. */
async function ouvrir(rep) {
  const app = { innerHTML: '', querySelector: () => null, querySelectorAll: () => [] }, appels = [], minuteurs = [], vus = [], retenus = {};
  Object.defineProperty(app, 'innerHTML', { get: () => vus.at(-1) || '', set: (v) => vus.push(v) });
  let jeu = null; const bouton = { onclick: null };
  const ctx = { document: { getElementById: (id) => (id === 'jeu-tout' ? bouton : app) }, window: { QG_lisible: (m) => m }, console, Date, URL, setTimeout: (f, ms) => { minuteurs.push([f, ms]); return 1; },
    fetch: (u) => { appels.push(u); const r = rep(u); return r === JAMAIS ? new Promise((ok) => { retenus[u] = (j) => ok({ status: 200, ok: true, json: async () => j }); })
      : Promise.resolve({ status: (r && r.http) || 200, ok: !(r && r.http), json: async () => r }); } };
  vm.createContext(ctx);
  for (const f of ['reglages.js', 'lmnp-jeu.js', 'comptes.js']) vm.runInContext(lire(f), ctx);
  ctx.window.LMNPJeu.ouvrirTout = (x) => { jeu = x; };
  const attendre = () => new Promise((r) => setTimeout(r, 20));
  await attendre();
  const texte = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const bloc = (h, debut, fin) => { const i = h.indexOf(debut); return i < 0 ? '' : texte(h.slice(i, h.indexOf(fin, i))); };
  return { vus, appels, minuteurs, attendre, retenus, html: () => app.innerHTML,
    ligne: (n = 'Chelsy', h = app.innerHTML) => bloc(h, `<span class="arr-nom">${n}`, '</a>'),
    carte: (n) => bloc(app.innerHTML, `<h2>${n}`, '</article>'), sites: () => bloc(app.innerHTML, 'À prendre sur chaque site', '</section>'),
    feux: () => bloc(app.innerHTML, 'Terminé quand', '</section>'), haut: () => bloc(app.innerHTML, '<header', '</header>'), jeu: () => { bouton.onclick(); return jeu; } };
}
const SIGNE = { quand: '2027-04-01T10:00:00Z' };
/** Réponses par défaut : tout reçu partout ; o.signatures, o.feuille, o.manque(url) changent une partie. */
const monde = (o = {}) => (u) => {
  if (u.startsWith('/api/home?op=feux')) return 'feux' in o ? o.feux : { feux: [], signatures: { lmnp: null, perso: null, fci: null, chelsy: null, ...(o.signatures || {}) } };
  if (u.startsWith('/api/home?op=feuille')) return o.feuille;
  const m = o.manque && o.manque(u); if (m) return m;
  return /vue=chiffres|op=|\/api\/perso/.test(u) ? { absent: true } : COMPLET;
};
const chelsy = (rep, an = AN) => (u) => (u === `/api/gestion?s=chelsy&an=${an}` ? rep : null);

test('papiers tous reçus, feuille non signée : 99 % au plus, à aucun moment du chargement 100 %', async () => {
  const p = await ouvrir(monde());
  assert.match(p.ligne(), /99 % chiffres pas finis : feuille pas signée/);
  for (const h of p.vus) for (const n of ['Chelsy', 'FCI', 'Locations meublées', 'Mes impôts perso']) { assert.ok(p.ligne(n, h)); assert.doesNotMatch(p.ligne(n, h), /100 %|tout est là/); }
  assert.ok(p.vus.some((h) => /99 % signature pas encore lue/.test(p.ligne('Chelsy', h))), 'état intermédiaire vu');
  assert.ok(!p.appels.some((u) => u.includes('op=feuille&')), 'sans signature, op=feuille jamais appelé');
});

test('feux en erreur ou sans signatures : signature illisible, jamais 100 %', async () => {
  for (const f of [{ http: 504 }, { feux: [] }]) assert.match((await ouvrir(monde({ feux: f }))).ligne(), /99 % signature illisible/);
});

test('signature : 100 % seulement si la feuille du moment la confirme ; op=feuille appelé une fois', async () => {
  const p = await ouvrir(monde({ signatures: { chelsy: SIGNE }, feuille: { feuille: { signature: { etat: 'signée' } } } }));
  assert.match(p.ligne(), /100 % tout est là/);
  assert.equal(p.appels.filter((u) => u.includes('op=feuille&')).length, 1);
  assert.match(p.appels.find((u) => u.includes('op=feuille&')), new RegExp(`decl=chelsy&an=${AN}$`));
  for (const [feuille, attendu] of [[{ feuille: { signature: { etat: 'à resigner' } } }, /un chiffre a changé : à resigner/], [{ feuille: { signature: { etat: 'non signée' } } }, /feuille pas signée/],
    [{ feuille: null }, /signature à vérifier/], [{ http: 500 }, /signature à vérifier/], [JAMAIS, /signature en cours de vérification/]]) {
    const l = (await ouvrir(monde({ signatures: { chelsy: SIGNE }, feuille }))).ligne();
    assert.match(l, attendu); assert.match(l, /99 %/);
  }
});

test('lecture incomplète : ligne, carte, total, sites et jeu le disent', async () => {
  for (const defaut of [{ erreursLecture: ['x'] }, { verifPartout: { erreur: 'x' } }, { sourcesNonLues: ['x'] }, { fiable: false }]) {
    const p = await ouvrir(monde({ manque: chelsy({ ...COMPLET, ...defaut }), signatures: { chelsy: SIGNE }, feuille: { feuille: { signature: { etat: 'signée' } } } }));
    assert.match(p.ligne(), /99 % lecture incomplète/);
    assert.match(p.carte('Chelsy'), /Documents : lecture incomplète/); assert.doesNotMatch(p.carte('Chelsy'), /Rien ne manque/);
    assert.match(p.haut(), /0 document à récupérer \(incomplet\)/);
    assert.match(p.sites(), /Lecture incomplète : Chelsy/); assert.doesNotMatch(p.sites(), /Rien à récupérer/);
    assert.equal(p.jeu().erreurs.join(), 'Chelsy Invest');
    assert.match(p.appels.find((u) => u.includes('op=feux')), /Chelsy%20Invest%3A-/, 'envoyé « non lu » aux feux');
  }
  // société suivie en contrôle : comptée aussi ; papiers manquants gardés
  const q = await ouvrir(monde({ manque: (u) => (u === `/api/gestion?s=participations&an=${AN}` ? { ...cases('manque'), erreursLecture: ['x'] } : null) }));
  assert.match(q.carte('Sociétés (contrôle)'), /lecture incomplète, au moins 1 manquant/);
  assert.match(q.sites(), /Lecture incomplète : Sociétés \(contrôle\).*Site 1/);
});

test('réponse vide ou en erreur, année en cours ou d’avant : jamais « rien à récupérer », feux « non lu »', async () => {
  const v = await ouvrir(monde({ manque: chelsy({}) }));
  assert.match(v.ligne(), / 0 % réponse illisible/); assert.match(v.carte('Chelsy'), /réponse illisible/);
  for (const [rep, an] of [[{}, AN], [{ http: 504 }, AN], [{}, AN - 1], [{ http: 504 }, AN - 1], [{ ...COMPLET, erreursLecture: ['x'] }, AN - 1]]) {
    const p = await ouvrir(monde({ manque: chelsy(rep, an) }));
    assert.match(p.sites(), /Lecture incomplète : Chelsy/); assert.doesNotMatch(p.sites(), /Rien à récupérer/);
    assert.match(p.appels.find((u) => u.includes('op=feux')), /Chelsy%20Invest%3A-/);
  }
  const bon = await ouvrir(monde());
  assert.match(bon.sites(), /Rien à récupérer/); assert.match(bon.carte('Chelsy'), /Rien ne manque/);
  assert.match(bon.appels.find((u) => u.includes('op=feux')), /Chelsy%20Invest%3A100/);
});

test('aucun papier dû : 0 % ; tout tranché « introuvable » ou année close : 100 % pour les feux', async () => {
  assert.match((await ouvrir(monde({ manque: chelsy(cases('a_venir')) }))).ligne(), / 0 % aucun papier dû pour l’instant/);
  for (const m of [cases('introuvable'), { groupes: [], close: 'x' }]) assert.match((await ouvrir(monde({ manque: chelsy(m, AN - 1) }))).appels.find((u) => u.includes('op=feux')), /Chelsy%20Invest%3A100/);
});

test('papiers manquants : vrai pourcentage, puis la signature', async () => {
  assert.match((await ouvrir(monde({ manque: chelsy(cases('ok', 'ok', 'ok', 'manque')) }))).ligne(), /75 % 1 papier à récupérer, chiffres pas finis : feuille pas signée/);
});

test('pas de réponse après 2 minutes : dit partout ; la réponse tardive remplace le message', async () => {
  const p = await ouvrir(monde({ manque: chelsy(JAMAIS) }));
  assert.match(p.ligne(), /lecture…/);
  assert.ok(p.minuteurs.every(([, ms]) => ms === 120000));
  for (const [f] of p.minuteurs) f();
  for (const t of [p.ligne(), p.carte('Chelsy'), p.sites(), p.haut(), p.feux()]) assert.match(t, /pas de réponse depuis 2 minutes : recharge la page/);
  assert.doesNotMatch(p.ligne('FCI'), /2 minutes/);
  p.retenus[`/api/gestion?s=chelsy&an=${AN}`](COMPLET); await p.attendre();
  assert.doesNotMatch(p.html(), /2 minutes/); assert.match(p.ligne(), /99 % chiffres pas finis/);
  const c = await ouvrir((u) => (u === '/api/home?op=chelsy' ? JAMAIS : monde()(u))); for (const [f] of c.minuteurs) f();
  assert.match(c.carte('Chelsy'), /Chiffres : pas de réponse depuis 2 minutes/);
  // feux ou feuille muets
  const x = await ouvrir(monde({ feux: JAMAIS })); for (const [f] of x.minuteurs) f();
  assert.match(x.ligne(), /99 % signature : pas de réponse depuis 2 minutes/); assert.match(x.feux(), /2 minutes/);
  const y = await ouvrir(monde({ signatures: { chelsy: SIGNE }, feuille: JAMAIS })); for (const [f] of y.minuteurs) f();
  assert.match(y.ligne(), /99 % signature : pas de réponse depuis 2 minutes/); assert.doesNotMatch(y.ligne('FCI'), /2 minutes/);
  // année précédente muette
  const q = await ouvrir(monde({ manque: chelsy(JAMAIS, AN - 1) })); for (const [f] of q.minuteurs) f();
  assert.match(q.feux(), /2 minutes/); assert.match(q.ligne(), /signature pas encore lue/);
});

test('chiffre absent : « – », jamais NaN ; feu 1 et totaux arrondis ne poussent plus à déclarer', async () => {
  const p = await ouvrir((u) => (u === '/api/home?op=chelsy' ? { annee: AN, anEstime: {}, anClos: { resultat: 'x' } } : monde()(u)));
  assert.match(p.carte('Chelsy'), /– résultat/); assert.doesNotMatch(p.html(), /NaN/);
  assert.match(feux({ arrivee: [{ nom: 'A', pct: 100 }] })[0].texte, /papiers/);
  assert.match(feux({ arrivee: [{ nom: 'A', pct: null }] })[0].texte, /incomplète/);
  const src = fs.readFileSync(new URL('../api/_liasse_is.js', import.meta.url), 'utf8');
  assert.match(src, /Totaux arrondis/); assert.doesNotMatch(src, /Recopie les totaux/);
});
