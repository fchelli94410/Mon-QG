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
  const bloc2 = (h, debut, fin) => { const i = h.indexOf(debut); return i < 0 ? '' : h.slice(i, h.indexOf(fin, i)); };
  return { vus, appels, minuteurs, attendre, retenus, html: () => app.innerHTML,
    ligne: (n = 'Chelsy', h = app.innerHTML) => bloc(h, `<span class="arr-nom">${n}`, '</a>'),
    avant: (n) => bloc(bloc2(app.innerHTML, 'Papiers de ', '</section>'), `<span class="arr-nom">${n}`, '</div>'), carte: (n) => bloc(app.innerHTML, `<h2>${n}`, '</article>'), sites: () => bloc(app.innerHTML, 'À prendre sur chaque site', '</section>'),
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
  assert.match(p.ligne(), /Pas prête 1 papier reçu sur 1, chiffres pas finis : feuille pas signée/);
  for (const h of p.vus) for (const n of ['Chelsy', 'FCI', 'Locations meublées', 'Mes impôts perso']) { assert.ok(p.ligne(n, h)); assert.doesNotMatch(p.ligne(n, h), / Prête|tout est là|%/); }
  assert.ok(p.vus.some((h) => /Pas prête 1 papier reçu sur 1, signature pas encore lue/.test(p.ligne('Chelsy', h))), 'état intermédiaire vu');
  assert.ok(!p.appels.some((u) => u.includes('op=feuille&')), 'sans signature, op=feuille jamais appelé');
});

test('feux en erreur ou sans signatures : signature illisible, jamais 100 %', async () => {
  for (const f of [{ http: 504 }, { feux: [] }]) assert.match((await ouvrir(monde({ feux: f }))).ligne(), /Pas prête 1 papier reçu sur 1, signature illisible/);
});

test('signature : 100 % seulement si la feuille du moment la confirme ; op=feuille appelé une fois', async () => {
  const p = await ouvrir(monde({ signatures: { chelsy: SIGNE }, feuille: { feuille: { signature: { etat: 'signée' } } } }));
  assert.match(p.ligne(), /Prête tout est là/);
  assert.equal(p.appels.filter((u) => u.includes('op=feuille&')).length, 1);
  assert.match(p.appels.find((u) => u.includes('op=feuille&')), new RegExp(`decl=chelsy&an=${AN}$`));
  for (const [feuille, attendu] of [[{ feuille: { signature: { etat: 'à resigner' } } }, /un chiffre a changé : à resigner/], [{ feuille: { signature: { etat: 'non signée' } } }, /feuille pas signée/],
    [{ feuille: null }, /signature à vérifier/], [{ http: 500 }, /signature à vérifier/], [JAMAIS, /signature en cours de vérification/]]) {
    const l = (await ouvrir(monde({ signatures: { chelsy: SIGNE }, feuille }))).ligne();
    assert.match(l, attendu); assert.match(l, /Pas prête/);
  }
});

test('lecture incomplète : ligne, carte, total, sites et jeu le disent', async () => {
  for (const defaut of [{ erreursLecture: ['x'] }, { verifPartout: { erreur: 'x' } }, { sourcesNonLues: ['x'] }, { fiable: false }]) {
    const p = await ouvrir(monde({ manque: chelsy({ ...COMPLET, ...defaut }), signatures: { chelsy: SIGNE }, feuille: { feuille: { signature: { etat: 'signée' } } } }));
    assert.match(p.ligne(), /Pas prête 1 papier reçu sur 1, lecture incomplète/);
    assert.match(p.carte('Chelsy'), /Documents : lecture incomplète/); assert.doesNotMatch(p.carte('Chelsy'), /Tout est là|Aucun papier/);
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
  assert.match(v.ligne(), /Pas prête réponse illisible/); assert.match(v.carte('Chelsy'), /réponse illisible/);
  for (const [rep, an] of [[{}, AN], [{ http: 504 }, AN], [{}, AN - 1], [{ http: 504 }, AN - 1], [{ ...COMPLET, erreursLecture: ['x'] }, AN - 1]]) {
    const p = await ouvrir(monde({ manque: chelsy(rep, an) }));
    assert.match(p.sites(), /Lecture incomplète : Chelsy/); assert.doesNotMatch(p.sites(), /Rien à récupérer/);
    assert.match(p.appels.find((u) => u.includes('op=feux')), /Chelsy%20Invest%3A-/);
  }
  const bon = await ouvrir(monde());
  assert.match(bon.sites(), /Rien à récupérer/); assert.match(bon.carte('Chelsy'), /Aucun papier manquant, mais pas fini/);
  assert.match(bon.appels.find((u) => u.includes('op=feux')), /Chelsy%20Invest%3A100/);
});

test('aucun papier dû : 0 % ; tout tranché « introuvable » ou année close : 100 % pour les feux', async () => {
  assert.match((await ouvrir(monde({ manque: chelsy(cases('a_venir')) }))).ligne(), /Pas prête aucun papier dû pour l’instant/);
  for (const m of [cases('introuvable'), { groupes: [], close: 'x' }]) assert.match((await ouvrir(monde({ manque: chelsy(m, AN - 1) }))).appels.find((u) => u.includes('op=feux')), /Chelsy%20Invest%3A100/);
});

test('papiers manquants : vrai pourcentage, puis la signature', async () => {
  assert.match((await ouvrir(monde({ manque: chelsy(cases('ok', 'ok', 'ok', 'manque')) }))).ligne(), /Pas prête 3 papiers reçus sur 4, 1 papier à récupérer ou à revoir, chiffres pas finis : feuille pas signée/);
});

test('pas de réponse après 2 minutes : dit partout ; la réponse tardive remplace le message', async () => {
  const p = await ouvrir(monde({ manque: chelsy(JAMAIS) }));
  assert.match(p.ligne(), /lecture…/);
  assert.ok(p.minuteurs.every(([, ms]) => ms === 120000));
  for (const [f] of p.minuteurs) f();
  for (const t of [p.ligne(), p.carte('Chelsy'), p.sites(), p.haut(), p.feux()]) assert.match(t, /pas de réponse depuis 2 minutes : recharge la page/);
  assert.doesNotMatch(p.ligne('FCI'), /2 minutes/);
  p.retenus[`/api/gestion?s=chelsy&an=${AN}`](COMPLET); await p.attendre();
  assert.doesNotMatch(p.html(), /2 minutes/); assert.match(p.ligne(), /Pas prête 1 papier reçu sur 1, chiffres pas finis/);
  const c = await ouvrir((u) => (u === '/api/home?op=chelsy' ? JAMAIS : monde()(u))); for (const [f] of c.minuteurs) f();
  assert.match(c.carte('Chelsy'), /Chiffres : pas de réponse depuis 2 minutes/);
  // feux ou feuille muets
  const x = await ouvrir(monde({ feux: JAMAIS })); for (const [f] of x.minuteurs) f();
  assert.match(x.ligne(), /Pas prête 1 papier reçu sur 1, signature : pas de réponse depuis 2 minutes/); assert.match(x.feux(), /2 minutes/);
  const y = await ouvrir(monde({ signatures: { chelsy: SIGNE }, feuille: JAMAIS })); for (const [f] of y.minuteurs) f();
  assert.match(y.ligne(), /Pas prête 1 papier reçu sur 1, signature : pas de réponse depuis 2 minutes/); assert.doesNotMatch(y.ligne('FCI'), /2 minutes/);
  // année précédente muette
  const q = await ouvrir(monde({ manque: chelsy(JAMAIS, AN - 1) })); for (const [f] of q.minuteurs) f();
  assert.match(q.feux(), /2 minutes/); assert.match(q.ligne(), /signature pas encore lue/);
});

test('chiffre absent : « – », jamais NaN ; feu 1 et totaux arrondis ne poussent plus à déclarer', async () => {
  const p = await ouvrir((u) => (u === '/api/home?op=chelsy' ? { annee: AN, anEstime: {}, anClos: { resultat: 'x' } } : monde()(u)));
  assert.match(p.carte('Chelsy'), /– résultat/); assert.doesNotMatch(p.html(), /NaN/);
  assert.match(feux({ arrivee: [{ nom: 'A', pct: 100 }] })[0].texte, /papiers/);
  assert.match(feux({ arrivee: [{ nom: 'A', pct: null }] })[0].texte, /pas lu en entier : A/);
  const src = fs.readFileSync(new URL('../api/_liasse_is.js', import.meta.url), 'utf8');
  assert.match(src, /Totaux arrondis/); assert.doesNotMatch(src, /Recopie les totaux/);
});

// ---------- Lot comptes-pas-fini (22/12/2026) : « 99 % » et « Rien ne manque » vus en ligne alors que rien n'était fini ----------
const signee = { signatures: { chelsy: SIGNE }, feuille: { feuille: { signature: { etat: 'signée' } } } };
const verte = (p, n) => { const h = p.html(), i = h.indexOf(`<h2>${n}`); return h.slice(i, h.indexOf('</article>', i)).includes('etat vert'); };

test('carte : verte seulement si la ligne est prête ; banque, contrôle, devise, fichier disparu, à vérifier = grise', async () => {
  const p = await ouvrir(monde(signee));
  assert.match(p.carte('Chelsy'), /Tout est là/); assert.ok(verte(p, 'Chelsy')); assert.match(p.ligne(), /Prête tout est là/);
  for (const plus of [{ banque: { bloquantDebits: true, enRetard: ['x'] } }, { controle: { nonVerifiables: 10 } }, { banque: { facturesDevise: [{ statut: 'question' }] } }, { facturesDisparues: [{}] }, { autocontrole: { ok: false } }]) {
    const q = await ouvrir(monde({ ...signee, manque: chelsy({ ...COMPLET, ...plus }) }));
    assert.match(q.carte('Chelsy'), /Aucun papier manquant, mais pas fini/); assert.ok(!verte(q, 'Chelsy')); assert.match(q.ligne(), /Pas prête/);
  }
  const v = await ouvrir(monde({ ...signee, manque: chelsy(cases('ok', 'a_verifier')) }));
  assert.match(v.carte('Chelsy'), /Aucun papier manquant, 1 à vérifier/); assert.ok(!verte(v, 'Chelsy'));
  const d = await ouvrir(monde({ ...signee, manque: chelsy(cases('a_venir')) })); assert.match(d.carte('Chelsy'), /Aucun papier dû pour l’instant/); assert.doesNotMatch(d.ligne(), /sur 0/);
  assert.match(p.carte('Sociétés (contrôle)'), /Aucun papier manquant /); assert.ok(!verte(p, 'Sociétés (contrôle)'));
});

test('avant la réponse des feux ou de la feuille : carte jamais verte, à aucun rendu ; aucun pourcentage dans les lignes', async () => {
  for (const o of [{ feux: JAMAIS }, { signatures: { chelsy: SIGNE }, feuille: JAMAIS }]) {
    const p = await ouvrir(monde(o));
    for (const h of p.vus) assert.doesNotMatch(h, /etat vert/);
    for (const n of ['Chelsy', 'FCI', 'Locations meublées', 'Mes impôts perso']) assert.doesNotMatch(p.ligne(n), /%/);
  }
});

test('case à revérifier, compteur à zéro : carte, haut de page et sites ne disent jamais « rien »', async () => {
  const p = await ouvrir(monde({ manque: chelsy(cases('ok', 'a_reverifier')) }));
  assert.match(p.carte('Chelsy'), /1 papier à récupérer ou à revoir/); assert.match(p.ligne(), /1 papier à récupérer ou à revoir/);
  assert.match(p.haut(), /1 document à récupérer/); assert.doesNotMatch(p.sites(), /Rien à récupérer/);
  assert.match(p.sites(), new RegExp(`Chelsy[^:]* ${AN} \\(1\\)`));
  const s = (await ouvrir(monde({ manque: chelsy(cases('ok', 'a_reverifier'), AN - 1) }))).sites();
  assert.match(s, new RegExp(`Papiers à récupérer ou à revoir : Chelsy[^:]* ${AN - 1} \\(1\\)`)); assert.doesNotMatch(s, /Rien à récupérer|ouvre/);
});

test('papiers de l’année d’avant : ce qui est reçu et ce qui reste, jamais « prête » ni signature', async () => {
  const p = await ouvrir(monde({ manque: chelsy({ ...cases('ok', 'ok', 'manque'), banque: { bloquantDebits: true, enRetard: ['x'] } }, AN - 1) }));
  assert.match(p.html(), new RegExp(`<h3>Papiers de ${AN - 1}</h3>`));
  assert.match(p.avant('Chelsy'), /2 papiers reçus sur 3, 1 papier à récupérer ou à revoir, banque : débits à justifier/);
  for (const n of ['Chelsy', 'FCI']) assert.doesNotMatch(p.avant(n), /[Pp]rête|%|signature|signée|href/);
  assert.match(p.avant('FCI'), /1 papier reçu sur 1/);
  const cas = async (rep) => (await ouvrir(monde({ manque: chelsy(rep, AN - 1) }))).avant('Chelsy');
  assert.match(await cas({ ...COMPLET, close: 'x' }), /année close : plus rien à demander/);
  const inc = await cas({ ...COMPLET, close: 'x', erreursLecture: ['x'] }); assert.match(inc, /Invest lecture incomplète/); assert.doesNotMatch(inc, /close|incomplète.*incomplète/);
  assert.match(await cas({ http: 500 }), /illisible pour l’instant/); assert.match(await cas({}), /réponse illisible/);
  assert.match(await cas(cases('a_venir')), /aucun papier dû pour l’instant/); assert.doesNotMatch(await cas(cases('a_venir')), /sur 0/);
  assert.match(await cas(cases('introuvable', 'a_venir')), /aucun papier dû pour l’instant/); assert.match(await cas(cases('introuvable')), /tranchés un par un/);
  const q = await ouvrir(monde({ manque: chelsy(JAMAIS, AN - 1) }));
  assert.match(q.avant('Chelsy'), /lecture…/); assert.doesNotMatch(q.avant('Chelsy'), /\d/);
  for (const [f] of q.minuteurs) f(); assert.match(q.avant('Chelsy'), /pas de réponse depuis 2 minutes/);
});

test('feu 1 : nomme ce qui n’est pas lu ou pas au complet, sans pourcentage ; le pourcentage part toujours au serveur', async () => {
  const t = (arrivee, vieuxManques = 0) => feux({ arrivee, vieuxManques })[0];
  assert.equal(t([{ nom: 'A', pct: null }, { nom: 'B', pct: 100 }]).texte, 'pas lu en entier : A');
  assert.equal(t([{ nom: 'A', pct: 98 }, { nom: 'B', pct: 100 }]).texte, 'pas au complet : A');
  const v = t([{ nom: 'A', pct: 100 }], 2); assert.equal(v.texte, '2 papiers en manque depuis plus de 30 j'); assert.equal(v.vert, false);
  const p = await ouvrir(monde({ manque: chelsy(cases('ok', 'ok', 'ok', 'manque'), AN - 1) }));
  assert.match(p.appels.find((u) => u.includes('op=feux')), /Chelsy%20Invest%3A75/);
});

test('autorisations OneDrive et Outlook : le code ne demande que ce que la connexion a demandé', async () => {
  // Cause des alertes « OneDrive indisponible » du 08/12 au 22/12 : « Files.Read », jamais demandé à la connexion.
  const { MS_LOGIN_SCOPE } = await import('../api/_ms.js'), accorde = new Set(MS_LOGIN_SCOPE.split(' '));
  const racine = new URL('../api/', import.meta.url); let vus = 0;
  for (const f of fs.readdirSync(racine, { recursive: true }).filter((x) => String(x).endsWith('.js'))) {
    for (const m of fs.readFileSync(new URL(String(f), racine), 'utf8').matchAll(/['"`]((?:[A-Z][A-Za-z]+\.[A-Za-z.]+ )+)offline_access['"`]/g)) {
      vus++; for (const x of m[1].trim().split(' ')) assert.ok(accorde.has(x), `${f} demande ${x}, absent de la connexion`);
    }
  }
  assert.ok(vus > 40, `${vus} demandes vues`);
});
