// Lot annee-en-cours-1 (action 42) : une année pas finie se juge jusqu'au dernier relevé attendu ; chaque excuse a son test contraire.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { aJuger, controlerRythmes, fecManquant, jourDuPassage, papierPasEncoreSorti, plusMois, releveAttendu, relevePlusTard } from '../compta/preuves/annee-en-cours.js';
import { finDAnnee, rangerFaitsDocuments, rangerGrandLivre } from '../compta/preuves/charger.mjs';
import { journalEntite } from '../compta/preuves/pieces-entite.mjs';
import { rangerAvis as robotAvis } from '../compta/preuves/avis.mjs';
import { rangerAvis } from '../api/_compta_faits_avis.js';
import { rangerFec, choisirFecEntite } from '../api/_compta_faits_fec.js';
import { manqueSeulementLaFin, rangerClassementEntite } from '../api/_compta_faits_releves.js';
import { etatJournal } from '../api/_compta_journal.js';

const req = createRequire(import.meta.url);
const R = req('../config/rythmes-releves.json'), ANNEES = req('../config/annees-jugees.json'), SUIVIS = req('../config/comptes-suivis.json');
const MESURES = req('../config/mesures-2026.json');
const JOUR = '2026-12-23';

test('config : un rythme par compte suivi, aucun oublié, cohérent avec les mesures 2026 et avec son intervalle', () => {
  const ids = SUIVIS.comptes.map((c) => c.id);
  assert.deepEqual(controlerRythmes(R, ids), []);
  for (const m of MESURES.comptes) {
    const c = R.comptes.find((x) => x.id === m.id);
    if (m.rythme === 'mensuel') assert.equal(c.rythme_mois, 1, m.id);
    if (m.rythme === 'annuel') assert.equal(c.rythme_mois, 12, m.id);
  }
  for (const c of R.comptes.filter((x) => x.rythme_mois > 1)) {
    assert.ok(plusMois(c.intervalle[0], c.rythme_mois) >= c.intervalle[1], `${c.id} : rythme plus court que son intervalle`);
    assert.ok(plusMois(c.intervalle[0], c.rythme_mois - 1) < c.intervalle[1], `${c.id} : rythme plus long que son intervalle`);
  }
  assert.ok(controlerRythmes({ ...R, comptes: R.comptes.slice(1) }, ids).length === 1, 'compte oublié');
  assert.ok(controlerRythmes({ ...R, comptes: R.comptes.map((c, i) => (i ? c : { ...c, rythme_mois: 'x' })) }, ids).length === 1, 'rythme illisible');
  assert.ok(controlerRythmes(null, ids).length > 2);
});

test('dates : fin de mois ramenée, jour de Paris, date illisible refusée', () => {
  assert.equal(plusMois('2026-01-31', 1), '2026-02-28');
  assert.equal(plusMois('2028-01-31', 1), '2028-02-29');
  assert.equal(plusMois('2026-11-21', 1), '2026-12-21');
  assert.equal(plusMois('2026-10-31', 6), '2027-04-30');
  assert.equal(relevePlusTard('2026-11-21', 1, 15), '2027-01-05');
  assert.equal(jourDuPassage('', new Date('2026-12-31T23:30:00Z')), '2027-01-01');
  assert.throws(() => jourDuPassage('2026-02-30'), /illisible/);
});

test('à juger : écrit dans la config, ou limite de l\'année suivante passée', () => {
  assert.equal(aJuger(2025, JOUR, ANNEES), true);
  assert.equal(aJuger(2026, JOUR, ANNEES), false);
  assert.equal(aJuger(2026, '2027-04-30', ANNEES), false);
  assert.equal(aJuger(2026, '2027-05-01', ANNEES), true);
  assert.equal(aJuger(2026, JOUR, { ...ANNEES, jugees: [2026] }), true);
  assert.equal(aJuger(2024, JOUR, ANNEES), true);
});

const att = (compte, dernier, jour = JOUR, base = dernier) => releveAttendu({ compte, an: 2026, jour, dernier, base }, R);
test('relevé mensuel : pas encore attendu, puis en retard', () => {
  const ok = att('sg-courant', '2026-11-21');
  assert.equal(ok.attente, true);
  assert.match(ok.message, /pas encore finie : relevés jusqu'au 21\/11\/2026, prochain attendu au plus tard le 05\/01\/2027/);
  assert.equal(att('sg-courant', '2026-11-21', '2027-01-05').attente, true);
  const non = att('sg-courant', '2026-11-21', '2027-01-06');
  assert.equal(non.attente, false);
  assert.match(non.message, /attendu au plus tard le 05\/01\/2027, manquant/);
  assert.equal(att('lcl-courant', '2026-10-05').attente, false, 'un mois passé sans relevé');
});

test('relevés espacés : dits sans preuve d\'absence, puis en retard', () => {
  const t = att('fci-ca-titres', '2026-10-31');
  assert.equal(t.attente, true);
  assert.match(t.message, /aucun relevé depuis le 31\/10\/2026, relevés espacés, absence non prouvée/);
  assert.equal(att('chelsy-ca-excedent', '2026-08-31').attente, false);
  assert.equal(att('chelsy-ca-dat', '2025-12-31').attente, true);
});

test('relevé chargé puis disparu, base non lue, aucun relevé, compte sans rythme : échec', () => {
  assert.match(att('fci-ca-excedent', '2026-10-31', JOUR, '2026-11-30').message, /déjà chargé, introuvable/);
  assert.equal(releveAttendu({ compte: 'fci-ca-excedent', an: 2026, jour: JOUR, dernier: '2026-10-31', base: undefined }, R).attente, false);
  assert.equal(att('fci-ca-excedent', '2026-10-31', JOUR, null).attente, true);
  assert.equal(att('lcl-courant', null).attente, false);
  assert.equal(att('inconnu', '2026-12-04').attente, false);
});

const rel = (du, au, ancien, nouveau, ops = []) => ({ du, au, ancien, nouveau, ops });
const x = (jour, juger = false, base = null) => ({ juger, jour, rythmes: R, finEnBase: async () => base });
test('fin d\'année d\'un compte : seul l\'écart « aucun relevé ne contient le 31/12 » est excusé', async () => {
  const c = { id: 'lcl-courant' }, tries = [rel('2025-12-06', '2026-01-05', 0, 0), rel('2026-01-06', '2026-12-04', 0, 0)];
  const f = await finDAnnee(c, tries, 2026, x(JOUR));
  assert.deepEqual([f.couverte, f.solde, f.attente, f.retard, f.prouve], [[], [], true, false, false]);
  assert.match(f.dit, /pas encore finie/);
  const j = await finDAnnee(c, tries, 2026, x(JOUR, true));
  assert.deepEqual([j.couverte, j.solde, j.attente, j.dit], [["fin d'année non couverte"], ['aucun relevé ne contient le 31/12'], false, null], 'à juger : textes d\'avant');
  const r = await finDAnnee(c, tries, 2026, x('2027-01-20'));
  assert.equal(r.couverte.length, 1); assert.equal(r.retard, true); assert.equal(r.attente, false);
  const vide = await finDAnnee(c, [], 2026, x(JOUR));
  assert.deepEqual([vide.couverte.length, vide.solde.length, vide.retard], [1, 1, true], 'aucun relevé : échec d\'avant');
  const ouvert = await finDAnnee({ id: 'lcl-courant', debut: '2026-03-01' }, tries, 2026, x(JOUR));
  assert.match(ouvert.solde[0], /pas encore codé/); assert.equal(ouvert.attente, false);
  const fini = [...tries, rel('2026-12-05', '2027-01-05', 0, 0)];
  assert.equal((await finDAnnee(c, fini, 2026, x('2027-01-10'))).prouve, true);
  const faux = [...tries, rel('2026-12-05', '2027-01-05', 0, 5, [{ date: '2026-12-10', montant: 4 }])];
  assert.match((await finDAnnee(c, faux, 2026, x('2027-01-10'))).solde[0], /diffèrent/, 'soldes faux : échec même année pas à juger');
});

const FEC = { ok: false, absent: true, jamais_range: true, erreur: 'absent' };
test('FEC d\'avant : « manquant » seulement jamais rangé et exercice pas à juger ; rien d\'autre demandé', async () => {
  assert.equal(fecManquant(FEC), true);
  for (const f of [null, { ok: false }, { ok: false, absent: true }, { ...FEC, absent: 'oui' }, { ok: false, erreur: 'OneDrive 503' }, { ok: true }]) assert.equal(fecManquant(f), false);
  for (const [nom, robot] of /** @type {any[]} */ ([
    ['FCI', (appel, log, juger) => rangerGrandLivre(2026, 'FCI', appel, log, juger)],
    ['CHELSY', (appel, log, juger) => journalEntite(2026, 'CHELSY', appel, log, undefined, juger)]])) {
    const essai = async (reponse, juger) => { const vus = [], dits = []; const code = await robot(async (q) => { vus.push(q); return q.startsWith('op=journalprovisoire') ? { ok: false, code: 'avant-premiere-annee', erreur: 'x' } : reponse; }, (m) => dits.push(m), juger); return { code, vus, dits: dits.join('\n') }; };
    const m = await essai(FEC, false);
    // lot journal-provisoire-1 : après le FEC, la société au journal en partie double demande son journal provisoire, rien d'autre
    const suite = nom === 'CHELSY' ? ['op=journalprovisoire&an=2026&entite=CHELSY'] : [];
    assert.equal(m.code, 0, nom); assert.deepEqual(m.vus.slice(1), suite); assert.match(m.dits, /manquant \(jamais rangé\)/); assert.match(m.dits, /pas encore calculés/);
    assert.doesNotMatch(m.dits, /égal|comparé/);
    assert.equal((await essai(FEC, true)).code, 1, `${nom} : à juger`);
    assert.equal((await essai({ ok: false, absent: true, erreur: 'x' }, false)).code, 1, `${nom} : rangé puis disparu`);
    assert.equal((await essai({ ok: false, erreur: 'FEC ambigu' }, false)).code, 1);
    const p = await essai({ ok: true, lignes: 12, deja: true }, false);
    assert.equal(p.code, 0); assert.deepEqual(p.vus.slice(1), suite); assert.match(p.dits, /12 lignes/);
  }
});

test('FEC côté serveur : dossier introuvable, nom hors motif, FEC rangé un jour', async () => {
  const sd = '2026-01-02 - ArchiveFCI2026';
  assert.match(sd, new RegExp(req('../config/journal-entites.json').fec.FCI.sous_dossier));
  const jeu = (actif) => ({ jeuActif: async () => actif });
  const faire = (o, actif = null) => rangerFec('at', 2025, { entite: 'FCI', faits: /** @type {any} */ (jeu(actif)), choisir: (at, an) => choisirFecEntite(at, an, 'FCI', o) });
  const present = async () => true, absent = async () => false;
  const vide = await faire({ dossiers: async () => [], existe: present });
  assert.deepEqual([vide.ok, vide.absent, vide.jamais_range], [false, true, true]);
  const perdu = await faire({ dossiers: async () => [], existe: present }, { cle: 'x', valeur: {} });
  assert.deepEqual([perdu.ok, perdu.absent, perdu.jamais_range], [false, true, undefined]);
  const sans = await faire({ dossiers: async () => [], existe: absent });
  assert.equal(sans.absent, undefined); assert.match(sans.erreur, /introuvable/);
  const liste = (noms) => faire({ dossiers: async () => [sd], lister: async () => noms.map((nom) => ({ nom, id: nom })), existe: present });
  assert.equal((await liste(['autre.pdf'])).jamais_range, true);
  const hors = await liste(['copie du FEC 2025 (brouillon).zip']);
  assert.equal(hors.absent, undefined); assert.match(hors.erreur, /à vérifier/);
  assert.match((await faire({ dossiers: async () => [sd], lister: async () => [], existe: absent })).erreur, /introuvable/);
  await assert.rejects(faire({ dossiers: async () => { throw new Error('OneDrive 503'); } }), /503/);
});

const JEU = (raisons, plus = {}) => ({ complet: false, docs: [], docs_sans_fait: 0, manquants: [], a_prouver: raisons.map((raison) => ({ compte: 'c', doc: null, raison })), ...plus });
const FIN = ['fin d\'année non couverte', 'solde au 31/12 non calculé : relevés de l\'année incomplets'];
test('classement : code « fin-annee » seulement si rien d\'autre ne manque', async () => {
  assert.equal(manqueSeulementLaFin(JEU(FIN)), true);
  for (const v of [JEU([]), JEU([FIN[1]]), JEU([...FIN, 'début d\'année non couvert']), JEU([...FIN, 'relevé absent du journal de banque (compta_releves)']), JEU(FIN, { docs_sans_fait: 1 }), JEU(FIN, { manquants: [{}] }), {}]) assert.equal(manqueSeulementLaFin(v), false);
  // lot 2026-prov-2 : seule la fin manque = classement provisoire rangé à part (ok, code fin-annee) ; autre manque ou jeu absent = refus
  const cl = (v) => rangerClassementEntite(2026, 'FCI', { journal: async () => new Map(), autres: async () => [], maintenant: new Date('2026-12-26T10:00:00Z'),
    faits: /** @type {any} */ ({ jeuActif: async (/** @type {string} */ n) => (n === 'releves-fci' && v ? { cle: 'k', valeur: v } : null), ajouter: async () => ({ ecrites: 2 }), lire: async () => new Map() }) }); // lot FCI-32-9 : lire (fiche de pièce de l'avenant, absente ici)
  const p = await cl(JEU(FIN));
  assert.equal(p.code, 'fin-annee'); assert.equal(p.ok, true); assert.equal(p.provisoire, true); assert.equal(p.jeu, 'classement-provisoire-fci');
  const autre = await cl(JEU([...FIN, 'autre']));
  assert.equal(autre.ok, false); assert.equal(autre.code, undefined);
  assert.equal((await cl(null)).code, undefined, 'jeu absent');
});

test('robot documents : classement excusé seulement avec le code et si aucun relevé n\'est en retard', async () => {
  const essai = async (classement, attente) => {
    const dits = [];
    const appel = async (q) => (q.startsWith('op=documents&') ? { ok: true, entrees: [{ id: 'a', compte: 'c', fichiers: [] }] } : { ok: true, documents: 0, lus: 0, aLire: [], aProuver: 0, trous: 0, manquants: 0, complet: true, classement });
    const code = await rangerFaitsDocuments(2026, 'FCI', appel, (m) => dits.push(m), undefined, undefined, undefined, attente);
    return { code, dits: dits.join('\n') };
  };
  const c = { ok: false, erreur: 'relevés de l\'exercice incomplets : classement non calculé', code: 'fin-annee' };
  const ok = await essai(c, true);
  assert.equal(ok.code, 0); assert.match(ok.dits, /pas encore calculé, année pas encore finie/); assert.doesNotMatch(ok.dits, /ÉCART/);
  assert.equal((await essai(c, false)).code, 1);
  assert.equal((await essai({ ...c, code: undefined }, true)).code, 1);
});

test('papiers fiscaux : pas encore sortis jusqu\'au 30/09 suivant, avis et déclaration seulement', async () => {
  assert.equal(papierPasEncoreSorti(2026, JOUR, R), '30/09/2027');
  assert.equal(papierPasEncoreSorti(2026, '2027-10-01', R), null);
  assert.equal(papierPasEncoreSorti(2025, JOUR, R), null);
  assert.equal(papierPasEncoreSorti(2026, JOUR, {}), null);
  const r = { ok: true, avis: 0, champsLus: 0, attendus: 5, attendusLus: 0, controlesJustes: 0, controlesFaux: 0, aProuver: 1 };
  const essai = async (rep, plusTard) => { const dits = []; return [await robotAvis(2026, async () => rep, (m) => dits.push(m), undefined, 'avis', undefined, plusTard), dits.join('\n')]; };
  const [code, dits] = await essai(r, '30/09/2027');
  assert.equal(code, 0); assert.match(dits, /pas encore sorti \(attendu au plus tard le 30\/09\/2027\)/);
  assert.equal((await essai(r, null))[0], 1);
  assert.equal((await essai({ ...r, avis: 1, controlesFaux: 1 }, '30/09/2027'))[0], 1);
  assert.equal((await essai({ ...r, avis: 1 }, '30/09/2027'))[0], 1);
  assert.equal((await essai({ ok: false, erreur: 'OneDrive 503' }, '30/09/2027'))[0], 1);
});

test('avis ou déclaration rangé puis disparu : échec aux deux passages, rien réécrit ; dossier introuvable = échec', async () => {
  for (const sorte of ['avis', 'declaration']) {
    let ecrits = 0;
    const faits = /** @type {any} */ ({ lire: async () => new Map(), jeuActif: async () => ({ cle: 'k', valeur: { docs: [{ doc: 'd' }], compteurs: {} } }), ajouter: async () => { ecrits++; return { ecrites: 1 }; } });
    const d = { sorte, faits, reglages: { dossier: 'x', motif: /a/, ancienne: null }, lister: async () => [] };
    for (let i = 0; i < 2; i++) { const r = await rangerAvis('at', 2026, {}, d); assert.equal(r.ok, false); assert.match(r.erreur, /déjà rangé, introuvable/); }
    assert.equal(ecrits, 0);
    assert.match((await rangerAvis('at', 2026, {}, { ...d, existe: async () => false })).erreur, /dossier/);
  }
});

test('dernière fin de relevé par compte : seulement demandée, lue dans la table en ajout seul', async () => {
  const l = [{ empreinte: 'a', operations: 0, compte: 'c1', au: '2026-10-31' }, { empreinte: 'b', operations: 0, compte: 'c1', au: '2026-11-30' }, { empreinte: 'd', operations: 0, compte: 'c2', au: '2026-01-31' }];
  const vus = [], base = async (q) => { vus.push(q); return q.startsWith('compta_releves') && q.includes('offset=0') ? l : []; };
  assert.deepEqual((await etatJournal(/** @type {any} */ (base), true)).fins, { c1: '2026-11-30', c2: '2026-01-31' });
  assert.ok(!('fins' in await etatJournal(/** @type {any} */ (base))));
  const panne = await etatJournal(/** @type {any} */ (async () => { throw new Error('503'); }), true);
  assert.equal(/** @type {any} */ (panne).fins, undefined);
});

test('robot : année future et date illisible refusées, date simulée passée aux quatre étapes', () => {
  const an = (...a) => spawnSync(process.execPath, ['compta/preuves/annees.mjs', ...a], { encoding: 'utf8' });
  assert.equal(an('--an=2027', '--date=2026-12-23').status, 1);
  assert.equal(an('--an=2026', '--date=2026-12-23').stdout, 'an=2026\n');
  assert.equal(an('--an=2026', '--date=').status, 0);
  assert.equal(an('--an=2026', '--date=2026-13-01').status, 1);
  const y = readFileSync('.github/workflows/compta-journal.yml', 'utf8');
  for (const s of ['charger', 'pieces-entite', 'avis']) assert.match(y, new RegExp(`${s}\\.mjs --an="\\$AN"[^\\n]*--date="\\$DATE"`), s);
  assert.equal((y.match(/DATE: \$\{\{ inputs\.date \}\}/g) || []).length, 6);
  // l'empreinte de la liasse prend comptes-suivis.json : les rythmes n'y sont pas
  assert.ok(!JSON.stringify(SUIVIS.comptes).includes('rythme'));
  // le robot passe bien le jugement calculé, pas la valeur par défaut
  assert.match(readFileSync('compta/preuves/charger.mjs', 'utf8'), /rangerGrandLivre\(AN, ENTITE, appli, console\.log, juger\)/);
  assert.match(readFileSync('compta/preuves/pieces-entite.mjs', 'utf8'), /journalEntite\(an, entite, appli, console\.log, JOURNAL, juger\)/);
});
