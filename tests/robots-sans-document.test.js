// D482 (audit C4) : un robot des sites ne finit plus « vert » sans aucun document, et un mot de passe refusé n'est plus essayé.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { passerLesSites, telecharger, connexion } from '../robots/passage-sites.mjs';
import { bilanSuivant, bilansFusionnes, finDeCompte, accesRefuse } from '../api/_collecte_voyants.js';
import { robotsDuJour } from '../api/_agenda_collecte.js';

const TRACES = fs.mkdtempSync(path.join(os.tmpdir(), 'qg-robots-'));
test.after(() => fs.rmSync(TRACES, { recursive: true, force: true }));
const moisDe = (t) => (/20\d\d-\d\d/.exec(String(t)) || [null])[0];

// Fausse page : liste de boutons { ligne, nom (fichier reçu) , cache, rien (aucun fichier n'arrive) } par adresse, et liens du menu
function fausseSession(pages, liens = []) {
  return async () => {
    let ici = [], attente = null;
    const bouton = (d) => ({
      isVisible: async () => !d.cache, evaluate: async () => d.ligne,
      click: async () => { if (d.cache) throw new Error('caché'); if (d.rien) throw new Error('délai dépassé'); attente({ suggestedFilename: () => d.nom, path: async () => { const f = path.join(TRACES, 'f'); fs.writeFileSync(f, d.nom); return f; } }); }
    });
    const page = {
      goto: async (u) => { ici = pages[u] || []; }, waitForTimeout: async () => {}, waitForLoadState: async () => {}, url: () => 'x',
      locator: (sel) => (sel === 'a, button' ? { evaluateAll: async () => [] } : { count: async () => ici.length, nth: (i) => bouton(ici[i]) }),
      getByRole: () => ({ count: async () => liens.length, nth: (i) => ({ click: async () => { ici = pages[liens[i]] || []; } }) }),
      waitForEvent: () => new Promise((ok) => { attente = ok; }), context: () => ({ waitForEvent: () => new Promise(() => {}) })
    };
    return { newPage: async () => page, close: async () => {} };
  };
}
const FICHE = { pages: ['p1'], garder: /facture/i, type: 'Box', bien: 'Lieu' };
const facture = (nom, plus = {}) => ({ ligne: `Facture ${nom}`, nom: `${nom}.pdf`, ...plus });

// Un passage avec un faux Mon QG ; rend l'échec, les bilans et le nombre de connexions
async function passer({ fiches = { box: FICHE }, pages = {}, liens, ranges = [], comptes = [{ bien: 'Tous', saisi: '2026-01-01' }], marques = {}, parFranck = false, verdict = { ouvrir: true, raison: 'manque' }, connecter, outils = {}, bilanRefuse = false }) {
  const bilans = {}, vus = { connexions: 0, deposes: [] };
  const echec = await passerLesSites({
    fiches, nouvelleSession: fausseSession(pages, liens), auj: '2026-12-08', an: 2026, biensSites: ['Lieu'], parFranck,
    connecter: async (p, f, c, suivi) => { vus.connexions++; suivi.traite = true; if (connecter) await connecter(c, suivi); },
    outils: {
      TRACES, moisDe, log: () => {}, verrou: async () => verdict, dejaRanges: async () => [...ranges], lireMarques: async () => marques, comptesDuCoffre: async () => comptes,
      deposer: async (d) => { vus.deposes.push(d.ref); return { nom: `${d.date} (${d.ref})` }; },
      envoyerBilan: async (site, b) => { if (bilanRefuse) return false; bilans[site] = b; return true; }, ...outils
    }
  });
  return { echec, bilans, b: bilans.box, ...vus };
}
const refusee = async (c, suivi) => { suivi.refus = true; throw new Error('connexion refusée (mot de passe ?)'); };

test('un document rangé, ou tous déjà rangés : réussi', async () => {
  const a = await passer({ pages: { p1: [facture('2026-11')] } });
  assert.deepEqual([a.echec, a.b.erreur, a.b.ranges, a.deposes], [false, '', 1, ['2026-11']]);
  const b = await passer({ pages: { p1: [facture('2026-11')] }, ranges: ['Box (2026-11).pdf'] });
  assert.deepEqual([b.echec, b.b.erreur, b.b.deja, b.deposes.length], [false, '', 1, 0]);
});

test('aucun document sur toutes les pages et tous les liens : erreur, passage rouge, dernier succès gardé', async () => {
  const r = await passer({ fiches: { box: { ...FICHE, pages: ['p1', 'p2'], liens: /doc/ } }, liens: ['l1'] });
  assert.deepEqual([r.echec, r.b.erreur, r.b.acces, r.b.traite], [true, 'aucun document trouvé', { Tous: 'ok' }, true]);
  const n = bilanSuivant({ reussi: '2026-11-08T06:00:00Z' }, r.b, '2026-12-08T06:00:00Z');
  assert.equal(n.reussi, '2026-11-08T06:00:00Z');
});

test('une page vide et une autre avec un document (page ou lien) : réussi', async () => {
  for (const pages of [{ p2: [facture('2026-11')] }, { l1: [facture('2026-11')] }]) {
    const r = await passer({ fiches: { box: { ...FICHE, pages: ['p1', 'p2'], liens: /doc/ } }, liens: ['l1'], pages });
    assert.deepEqual([r.echec, r.b.erreur, r.b.ranges], [false, '', 1]);
  }
});

test('« Télécharger l’application », bouton caché, fichier écarté : jamais comptés comme ratés', async () => {
  const bruit = [{ ligne: 'Télécharger l’application', rien: true }, facture('2026-10', { cache: true }), { ligne: 'Conditions générales PDF', nom: 'cgv.pdf' }];
  const r = await passer({ pages: { p1: [...bruit, facture('2026-11')] } });
  assert.deepEqual([r.echec, r.b.erreur, r.b.ranges, r.b.rates, r.b.pasRanges], [false, '', 1, 0, 0]);
  const seul = await passer({ pages: { p1: bruit } });
  assert.deepEqual([seul.echec, seul.b.erreur, seul.b.rates], [true, 'aucun document trouvé', 0]);
});

test('reçu sans date, ou vrai téléchargement raté : compté et gardé ; en erreur seulement si rien n’est rangé', async () => {
  const sansDate = facture('sans-date'), rate = facture('2026-09', { rien: true });
  const r = await passer({ pages: { p1: [sansDate, rate, facture('2026-11')] } });
  assert.deepEqual([r.echec, r.b.erreur, r.b.pasRanges, r.b.rates], [false, '', 1, 1]);
  const n = bilanSuivant(null, r.b, '2026-12-08T06:00:00Z');
  assert.deepEqual([n.pasRanges, n.rates], [1, 1]);
  const v = await passer({ pages: { p1: [sansDate, rate] } });
  assert.equal(v.echec, true);
  assert.match(v.b.erreur, /^aucun document rangé : 1 reçu\(s\), 1 /);
});

test('erreur de connexion gardée telle quelle ; deux comptes : celui qui marche est rangé', async () => {
  const deux = [{ bien: 'A', identifiant: 'a' }, { bien: 'B', identifiant: 'b' }];
  const r = await passer({ comptes: deux, pages: { p1: [facture('2026-11')] }, connecter: (c, s) => (c.bien === 'A' ? refusee(c, s) : null) });
  assert.deepEqual([r.echec, r.b.erreur, r.b.ranges, r.b.acces], [true, 'connexion refusée (mot de passe ?)', 1, { A: 'refus', B: 'ok' }]);
});

test('mêmes identifiants pour deux biens : un seul essai refusé, noté pour les deux, envoyé tout de suite', async () => {
  const m = { identifiant: 'moi@exemple.test', motdepasse: 'x' }, envois = [];
  const r = await passer({ comptes: [{ bien: 'A', ...m }, { bien: 'B', ...m }], connecter: refusee, outils: { envoyerBilan: async (s, b) => { envois.push(structuredClone(b)); return true; } } });
  assert.deepEqual([r.connexions, envois.length, envois[0].acces, envois[1].acces], [1, 2, { A: 'refus' }, { A: 'refus', B: 'refus' }]);
  assert.doesNotMatch(JSON.stringify(envois), /exemple|motdepasse/, 'aucun identifiant dans le bilan');
});

test('Cleerz (pas de filtre) : un rapport raté est compté', async () => {
  const f = { pages: ['p1'], liens: /factures?|rapports?/i, type: 'C', bien: 'Lieu' };
  const r = await passer({ fiches: { box: f }, pages: { p1: [{ ligne: 'Rapport de novembre', rien: true }, { ligne: 'Télécharger l’application', rien: true }, { ligne: 'Rapport 2026-10', nom: '2026-10.pdf' }] } });
  assert.deepEqual([r.echec, r.b.ranges, r.b.rates], [false, 1, 1]);
});

test('deux sites : chacun son bilan, passage rouge si un seul échoue ; bilan refusé par Mon QG : rouge', async () => {
  const r = await passer({ fiches: { box: FICHE, autre: { ...FICHE, pages: ['vide'] } }, pages: { p1: [facture('2026-11')] } });
  assert.deepEqual([r.echec, r.bilans.box.erreur, r.bilans.autre.erreur], [true, '', 'aucun document trouvé']);
  assert.equal((await passer({ pages: { p1: [facture('2026-11')] }, bilanRefuse: true })).echec, true);
});

test('pause, sans accès, pièce déjà trouvée, rien d’attendu : pas ouverts, pas une panne', async () => {
  const p = await passer({ fiches: { box: { ...FICHE, enPause: 'compte bloqué' } } });
  assert.deepEqual([p.echec, p.connexions, p.b.erreur], [false, 0, 'en pause : compte bloqué']);
  const s = await passer({ comptes: [] });
  assert.deepEqual([s.echec, s.connexions, s.b], [false, 0, { sansAcces: true }]);
  const t = await passer({ verdict: { ouvrir: false, trouve: true, raison: 'déjà' } });
  assert.deepEqual([t.echec, t.connexions, t.b.deja, t.b.erreur], [false, 0, 1, '']);
  const r = await passer({ verdict: { ouvrir: false, raison: 'aucune pièce attendue' } });
  assert.deepEqual([r.echec, r.connexions, r.b], [false, 0, undefined]);
});

test('fouille impossible, accès, liste ou refus illisibles : pas de connexion, erreur, rouge, rattrapage gardé', async () => {
  const ko = async () => { throw new Error('illisible'); };
  for (const o of [{ verdict: { ouvrir: false, erreur: 'fouille impossible' } }, { outils: { comptesDuCoffre: ko } }, { outils: { dejaRanges: ko } }, { marques: null }]) {
    const r = await passer(o);
    assert.deepEqual([r.echec, r.connexions, !!r.b.erreur, !!r.b.traite], [true, 0, true, false], JSON.stringify(Object.keys(o)));
  }
});

test('refus : un seul essai, même dans la fenêtre du 8 au 10, le mois suivant et après le 1er janvier ; repris après une saisie ou « Tester »', async () => {
  let annee = { 2026: {}, 2027: {} }, compte = { bien: 'Tous', saisi: '2026-12-01T10:00:00.000Z' }, essais = 0;
  const jour = async (quand, o = {}) => {
    const an = Number(quand.slice(0, 4)), marques = await bilansFusionnes(async (a) => annee[a], an);
    const r = await passer({ comptes: [compte], marques, connecter: refusee, ...o });
    annee[an].box = bilanSuivant(annee[an].box, r.b, quand); essais += r.connexions;
    return r;
  };
  assert.equal((await jour('2026-12-08T06:00:00.000Z')).connexions, 1);
  for (const q of ['2026-12-09T06:00:00.000Z', '2026-12-10T06:00:00.000Z']) assert.match((await jour(q)).b.erreur, /^mot de passe refusé le 08\/12\/2026/);
  // bilans qui ne disent rien du refus : la marque reste
  for (const o of [{ verdict: { ouvrir: false, erreur: 'x' } }, { comptes: [] }, { fiches: { box: { ...FICHE, enPause: 'x' } } }]) await jour('2026-12-11T06:00:00.000Z', o);
  assert.equal((await jour('2027-01-08T06:00:00.000Z')).echec, true);
  assert.equal(essais, 1, 'un seul essai en tout');
  const t = await jour('2027-01-09T06:00:00.000Z', { parFranck: true });
  assert.equal(t.connexions, 1, 'bouton « Tester »');
  compte = { bien: 'Tous', saisi: '2027-01-10T09:00:00.000Z' };
  const s = await jour('2027-01-11T06:00:00.000Z', { connecter: null, pages: { p1: [facture('2026-12')] } });
  assert.deepEqual([s.connexions, s.echec], [1, false], 'nouvelle saisie');
  assert.equal((await jour('2027-02-08T06:00:00.000Z', { connecter: null })).connexions, 1, 'connexion réussie : la marque est tombée');
});

test('saisie : une date sans heure (anciens comptes) ne lève pas un refus du même jour', () => {
  const acces = { Tous: { refus: '2026-12-08T06:00:00.000Z' } };
  assert.ok(accesRefuse(acces, { bien: 'Tous', saisi: '2026-12-08' }));
  assert.equal(accesRefuse(acces, { bien: 'Tous', saisi: '2026-12-09' }), null);
  assert.equal(accesRefuse(acces, { bien: 'Autre', saisi: '' }), null);
  assert.equal(finDeCompte({}), 'aucun document trouvé');
});

test('agenda, fenêtre Cleerz du 8 au 10 : code demandé = un seul essai jusqu’au mois suivant ; 0 document = la fenêtre continue, puis s’arrête', () => {
  const suite = (b) => ['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2027-01-08'].map((auj) => robotsDuJour({ auj, bilans: { cleerz: bilanSuivant(null, b, '2026-12-08T07:00:00.000Z') } }).some((r) => r.robot === 'cleerz'));
  assert.deepEqual(suite({ erreur: 'double authentification', traite: true, code: true }), [false, false, false, false, true]);
  assert.deepEqual(suite({ erreur: 'aucun document trouvé', traite: true }), [true, true, false, false, true]);
});

test('agenda : 0 document, refus ou code = pas de reconnexion le lendemain ; panne passagère = rattrapée ; ancien bilan lu comme avant', () => {
  const suite = (b) => ['2026-12-09', '2026-12-10'].map((auj) => robotsDuJour({ auj, bilans: { airbnb: bilanSuivant(null, b, '2026-12-08T07:00:00.000Z') } }).some((r) => r.robot === 'airbnb'));
  assert.ok(robotsDuJour({ auj: '2026-12-08', bilans: {} }).some((r) => r.robot === 'airbnb'));
  assert.deepEqual(suite({ erreur: 'aucun document trouvé', traite: true }), [false, false]);
  assert.deepEqual(suite({ erreur: 'délai dépassé', traite: false }), [true, true]);
  assert.deepEqual(suite({ erreur: 'ancien bilan' }), [true, true]);
});

// Vraie fonction de connexion, fausse page : ce qui compte comme un essai
function pageConnexion({ mdp = true, apres = 'Mes factures', refus = false }) {
  let etape = 0;
  const champ = (oui) => ({ count: async () => (oui() ? 1 : 0), nth: () => ({ isEditable: async () => true, click: async () => {}, fill: async () => {}, type: async () => {} }), first() { return this; }, isVisible: async () => false, filter() { return this; } });
  const estMdp = (s) => s === 'input[type=password]';
  const f = {
    goto: async () => {}, waitForTimeout: async () => {}, waitForSelector: async () => {}, waitForLoadState: async () => {}, frames: () => [],
    keyboard: { press: async () => { etape++; } }, getByRole: () => champ(() => false),
    locator: (s) => (s === 'body' ? { innerText: async () => apres } : /reject|refus/.test(s) ? champ(() => false) : champ(() => (estMdp(s) ? mdp && (etape === 0 || refus) : true)))
  };
  return f;
}
test('connexion : refus, code et panne avant la saisie sont distingués', async () => {
  const essai = async (o) => { const s = { traite: false, refus: false }; let e = ''; try { await connexion(pageConnexion(o), { login: 'x' }, { identifiant: 'a', motdepasse: 'b' }, s); } catch (x) { e = x.message; } return [s.traite, s.refus, !!s.code, e.slice(0, 18)]; };
  assert.deepEqual(await essai({}), [true, false, false, '']);
  assert.deepEqual(await essai({ refus: true }), [true, true, false, 'connexion refusée ']);
  // un mot de la page ne suffit jamais à dire « refusé » : seulement le champ du mot de passe encore affiché
  for (const t of ['Compte bloqué ? Consultez notre aide', 'Votre adresse e-mail est invalide, mettez-la à jour', 'Changez votre mot de passe si vos coordonnées sont incorrectes']) assert.deepEqual(await essai({ apres: t }), [true, false, false, '']);
  assert.deepEqual(await essai({ apres: 'Saisissez le code reçu' }), [true, false, true, 'double authentific']);
  assert.deepEqual(await essai({ mdp: false, apres: 'Saisissez le code' }), [true, false, true, 'double authentific']);
  assert.deepEqual(await essai({ mdp: false, apres: 'Erreur' }), [false, false, false, 'champ mot de passe']);
});

test('branchement : le vrai robot sort en erreur, une phrase fixe ; robot du PC : seulement après un téléchargement général', () => {
  const lire = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const s = lire('robots/sites.mjs');
  assert.match(s, /if \(echec\) process\.exitCode = 1;/);
  assert.match(s, /let echec = true;/, 'arrêt imprévu = échec');
  assert.match(s, /lireMarques: lireBilans/);
  assert.match(lire('robots/commun.mjs'), /if \(!r\.ok \|\| !d\.ok\) throw/);
  const pc = lire('pc/factures.mjs'), l = pc.split('\n').filter((x) => x.includes('finDeCompte({'));
  assert.equal(l.length, 1);
  assert.match(l[0], /await telecharger\(page, s, b, fin\); if \(!b\.erreur && !prendre && !s\.titulaire && /);
  assert.ok(typeof telecharger === 'function');
});
