// COL13 (Agenda 1, DC6 du 06/12/2026) : chaque case de collecte a une date de passage calculée (sortie du papier + délai de
// sa source), les passages d'un même jour sont groupés, les sources à code ont une séance mensuelle ; une case sans date = alerte.
// Critère : 100 % des cases de config/lmnp.json et config/gestion.json (hors « unique ») ont une date de passage.
// Données fausses pour les règles ; vraie configuration pour le critère. Aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { agendaCollecte, passagesDoc, documentsCollecte, regleDe, aujourdhuiParis, aCode, CLEERZ, seancesACode, echeanceEcrite, prochainsPassagesParSite, casesSansDate } from '../api/_agenda_collecte.js';
import { casesGestion } from '../api/_gestion.js';
import { docDeLAnnee } from '../api/_lmnp.js';
import { voyant, voyantRobot, runsReels, viderCacheVoyants, bilansFusionnes } from '../api/_collecte_voyants.js';
import { cases, periodeDuDocument, dateDuNom } from '../api/_lmnp.js';
import { sortieDuJour } from '../robots/agenda-du-jour.mjs';
import { ceQuOnVaChercher, traiterSites, ajouterSite, siteDeCase, casesDeCollecte } from '../api/_sites.js';

const AUJ = '2026-12-06';
const ISO = /^20\d\d-\d\d-\d\d$/;
const faux = (docs, lmnp = []) => ({ gestion: { societes: { fci: { nom: 'FCI', groupes: [{ id: 'g', nom: 'Groupe', docs }] } } }, lmnp: { biens: [{ id: 'b', nom: 'Bien', docs: lmnp }] } });

test('critère COL13 : 100 % des cases de la vraie config (hors « unique ») ont une date de passage, aucune alerte', () => {
  const docs = documentsCollecte();
  assert.ok(docs.length > 100, 'les documents des deux configs sont lus');
  assert.ok(docs.every((x) => x.doc.freq !== 'unique'), '« unique » exclu');
  for (const an of [2025, 2026, 2027]) for (const x of docs) for (const c of passagesDoc(x.doc, an)) {
    assert.match(String(c.passage), ISO, `${x.cle} ${c.periode} : pas de date de passage`);
    assert.ok(c.passage >= c.sortie, `${x.cle} ${c.periode} : passage avant la sortie du papier`);
  }
  const a = agendaCollecte({ auj: AUJ });
  assert.deepEqual(a.alertes, []);
  assert.equal(a.total.sansDate, 0);
  assert.equal(a.total.casesSansDate, 0);
  assert.equal(a.total.dates, a.total.documents);
  // 07/12 (L14) : grand livre et FEC du cabinet arrêtés après l'exercice 2025 (plus de comptable, décision D01)
  assert.ok(a.termines.every((t) => ['lmnp|saintmaurice|box', 'lmnp|fiscal|grandlivre'].includes(t.cle)), 'seuls des documents arrêtés (box payée par FCI, grand livre du cabinet) sont « terminés »');
  assert.ok(!documentsCollecte().some((x) => x.cle === 'chelsy|comptes|greffe'), 'société civile : pas de dépôt au greffe dans l’agenda');
  // chaque document de lmnp.json et gestion.json encore attendu a son prochain passage, au plus tôt aujourd'hui
  for (const [cle, p] of Object.entries(a.prochains)) assert.ok(p.date >= AUJ && ISO.test(p.date), cle);
});

test('une case sans date est une alerte (fréquence inconnue, mensuel sans mois), jamais un oubli muet', () => {
  const a = agendaCollecte({ auj: AUJ, config: faux([{ id: 'x', nom: 'Papier bizarre', freq: 'semaine', ou: 'Nulle part' }, { id: 'y', nom: 'Mensuel vide', freq: 'mois', mois: [], ou: 'Ailleurs' }, { id: 'z', nom: 'Acte', freq: 'unique' }]) });
  assert.deepEqual([...new Set(a.alertes.map((x) => x.cle))].sort(), ['fci|g|x', 'fci|g|y']);
  assert.equal(a.alertes.length, 4, 'une alerte par case sans date encore attendue (périodes 2026, 2027 ; 3e relecture)');
  assert.ok(a.alertes.every((x) => /sans date de passage/.test(x.raison)));
  assert.equal(a.total.sansDate, 2);
  assert.ok(!a.alertes.some((x) => x.cle === 'fci|g|z'), '« unique » : ni case ni alerte');
});

test('règles de délai : banque = lendemain du relevé, Cleerz du 8 au 10, facture = lendemain, échéance', () => {
  const banque = { id: 'bq', freq: 'mois', mois: [1], jour: 5, dossier: '{BANQUES}/Banque Fausse', ou: 'Banque Fausse' };
  assert.equal(regleDe(banque), 'banque');
  assert.deepEqual(passagesDoc(banque, 2026)[0], { periode: '2026-01', sortie: '2026-01-05', passage: '2026-01-06', limite: '2026-01-12', regle: 'banque' });
  // relevé du 31 : lendemain = 1er du mois suivant ; relevé d'une banque reconnue par son nom (Crédit Agricole Pro)
  assert.equal(passagesDoc({ id: 'releve', freq: 'mois', mois: [2], jour: 28, ou: 'Crédit Agricole Pro (code SMS)' }, 2026)[0].passage, '2026-03-01');
  const cleerz = { id: 'rapport', freq: 'mois', mois: [11], jour: 10, moisSuivant: true, collecte: 'robot:cleerz', ou: 'Cleerz' };
  const c = passagesDoc(cleerz, 2026)[0];
  assert.deepEqual([c.regle, c.periode, c.passage, c.fin], ['cleerz', '2026-11', `2026-12-0${CLEERZ.debut}`, `2026-12-${CLEERZ.fin}`]);
  // moisSuivant de décembre : sort en janvier de l'année suivante
  assert.equal(passagesDoc({ ...cleerz, mois: [12] }, 2026)[0].passage, '2027-01-08');
  const facture = { id: 'f', freq: 'mois', mois: [3], jour: 14, collecte: 'mail', ou: 'Fournisseur Faux' };
  assert.deepEqual(passagesDoc(facture, 2026)[0], { periode: '2026-03', sortie: '2026-03-14', passage: '2026-03-15', limite: '2026-03-21', regle: 'fournisseur' });
  assert.equal(passagesDoc({ ...facture, jour: 31 }, 2026)[0].sortie, '2026-03-28', 'jour plafonné à 28 comme les cases');
  // échéances
  assert.equal(passagesDoc({ id: 'assu', freq: 'an', limite: 10, ou: 'AXA (échéance 1er octobre)' }, 2026)[0].passage, '2026-10-01');
  assert.equal(passagesDoc({ id: 'tf', freq: 'an', limite: 10, ou: 'impots.gouv' }, 2026)[0].passage, '2026-10-01');
  assert.equal(passagesDoc({ id: 'ifu', freq: 'an', apres: 3, ou: 'Banque Fausse' }, 2026)[0].passage, '2027-03-01', 'revenus 2026 : en mars 2027');
  assert.equal(passagesDoc({ id: 'bilan', freq: 'an-1', limite: 5, ou: 'Fideliance' }, 2026)[0].passage, '2027-05-01', 'exercice 2026 : clôture en 2027');
  assert.equal(passagesDoc({ id: 'appro', freq: 'an', cloture: true, limite: 6, ou: 'Fideliance' }, 2026)[0].passage, '2027-06-01');
  assert.equal(passagesDoc({ id: 'pret', freq: 'an+1', limite: 2, ou: 'LCL' }, 2026)[0].passage, '2027-02-01');
  // appel de fonds : 1er jour du trimestre ; relevé trimestriel de banque : date habituelle du moteur (fin du 2e mois), le lendemain
  assert.deepEqual(passagesDoc({ id: 'copro', freq: 'trimestre', ou: 'Syndic Faux' }, 2026).map((x) => x.passage), ['2026-01-01', '2026-04-01', '2026-07-01', '2026-10-01']);
  const excedent = passagesDoc({ id: 'excedent', freq: 'trimestre', ou: 'Crédit Agricole Pro' }, 2026);
  assert.deepEqual(excedent.map((x) => x.passage), ['2026-03-01', '2026-06-01', '2026-09-01', '2026-12-01']);
  assert.ok(excedent.every((x) => x.passage <= x.limite), 'jamais après la limite de la case');
  // papier annuel ramené par un robot (export Airbnb) : limite en janvier N + 1 (limiteAnSuivant), pris après la fin de l'année N
  assert.equal(passagesDoc({ id: 'airbnb', freq: 'an', limite: 1, limiteAnSuivant: true, collecte: 'robot:airbnb', ou: 'Airbnb' }, 2026)[0].passage.slice(0, 7), '2027-01');
  // export sur période (cumul) : un par mois, le lendemain de la fin du mois
  assert.equal(passagesDoc({ id: 'bunq', freq: 'cumul', dossier: '{BANQUES}/bunq', ou: 'bunq' }, 2026)[1].passage, '2026-03-01');
  // parAn : document absent cette année = aucune case
  assert.deepEqual(passagesDoc({ id: 'th', freq: 'an', limite: 12, parAn: { 2025: { absent: true } } }, 2025), []);
});

test('passages d’un même jour groupés ; sources à code : séance groupée, jamais après la limite d’une case qu’elle couvre', () => {
  const docs = [
    { id: 'bred', nom: 'Relevé BRED faux', freq: 'mois', mois: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], jour: 5, dossier: '{BANQUES}/BRED', ou: 'BRED (code SMS)' },
    { id: 'lcl', nom: 'Relevé LCL faux', freq: 'mois', mois: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], jour: 8, dossier: '{BANQUES}/LCL', ou: 'LCL (code SMS)' },
    { id: 'sg', nom: 'Relevé SG faux', freq: 'mois', mois: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], jour: 22, dossier: '{BANQUES}/SG', ou: 'Société Générale (code SMS)' },
    { id: 'frais', nom: 'Frais BRED', freq: 'an', apres: 2, ou: 'BRED (documents)' }, // même source : à code aussi
    { id: 'a', nom: 'Facture A', freq: 'mois', mois: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], jour: 14, collecte: 'mail', ou: 'Fournisseur A' },
    { id: 'b', nom: 'Facture B', freq: 'mois', mois: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], jour: 14, collecte: 'mail', ou: 'Fournisseur B' }
  ];
  const a = agendaCollecte({ auj: '2027-01-01', config: faux(docs) });
  assert.ok(aCode('BRED (code SMS)') && !aCode('Fournisseur A'));
  // janvier 2027 : BRED (06/01, limite 12/01) et LCL (09/01, limite 15/01) ensemble le 09/01 ; SG (23/01) après la limite
  // de BRED : séance à part le 23/01 (avant : tout au 23/01, BRED relevé 11 jours trop tard)
  const j09 = a.jours.find((j) => j.date === '2027-01-09');
  assert.ok(j09 && j09.seance);
  assert.deepEqual(j09.passages.map((p) => [p.cle, p.passagePropre]), [['fci|g|bred', '2027-01-06'], ['fci|g|lcl', '2027-01-09']]);
  assert.deepEqual(a.jours.find((j) => j.date === '2027-01-23').passages.map((p) => p.cle), ['fci|g|sg']);
  assert.ok(!a.jours.some((j) => j.date === '2027-01-06'), 'plus de passage isolé pour une banque à code groupable');
  // février : les frais BRED (dus au 28/02, passage le 01/02) rejoignent la séance de début de mois
  const fev = a.jours.filter((j) => j.date.startsWith('2027-02') && j.seance);
  assert.equal(fev.length, 2, 'début et fin de mois');
  assert.ok(fev[0].passages.some((p) => p.cle === 'fci|g|frais'));
  // aucune séance après la limite d'une case qu'elle couvre
  for (const g of seancesACode(a.jours.flatMap((j) => j.passages.filter((p) => p.seance).map((p) => ({ ...p, aCode: true, passage: p.passagePropre }))).map((p) => ({ ...p, limite: passagesDoc(docs.find((d) => `fci|g|${d.id}` === p.cle), Number(p.periode.slice(0, 4))).find((c) => c.periode === p.periode).limite })))) {
    for (const c of g.cases) assert.ok(!c.limite || g.date <= c.limite, `${c.cle} ${c.periode} : séance ${g.date} après la limite ${c.limite}`);
  }
  // deux factures du même jour : un seul jour, deux passages
  const j15 = a.jours.find((j) => j.date === '2027-01-15');
  assert.deepEqual(j15.passages.map((p) => p.cle), ['fci|g|a', 'fci|g|b']);
  assert.deepEqual(j15.sources, ['Fournisseur A', 'Fournisseur B']);
  assert.equal(new Set(a.jours.map((j) => j.date)).size, a.jours.length, 'un jour = une entrée');
});

test('relecture : sur la vraie config, aucune séance à code après la limite d’une case (BRED, CA, LCL, Booking, compte-titres)', () => {
  const docs = documentsCollecte();
  const limiteDe = (cle, periode) => passagesDoc(/** @type {any} */ (docs.find((x) => x.cle === cle)).doc, Number(periode.slice(0, 4))).find((c) => c.periode === periode)?.limite;
  for (const auj of ['2026-01-01', '2026-07-01', '2026-12-06']) {
    const a = agendaCollecte({ auj });
    let n = 0;
    for (const j of a.jours) for (const p of j.passages) if (p.seance) { n++; const l = limiteDe(p.cle, p.periode); assert.ok(!l || j.date <= l, `${p.cle} ${p.periode} : séance ${j.date}, limite ${l}`); }
    assert.ok(n > 50, 'des séances à code existent');
  }
  // compte-titres FCI T1 2026 : plus le 29/04 pour une limite au 07/03
  const ct = passagesDoc(/** @type {any} */ (docs.find((x) => x.cle === 'fci|banque|comptetitres')).doc, 2026)[0];
  assert.equal(ct.limite, '2026-04-11', 'D381 : émis après la fin du trimestre (T3 lu : situation au 30.09, émis le 07/10) + marge propre du Crédit Agricole Pro (11 jours)');
  assert.ok(ct.passage <= ct.limite);
});

test('relecture : les périodes de l’agenda sont celles du moteur des cases (casesGestion › cases), pour chaque document', () => {
  for (const an of [2025, 2026, 2027]) for (const x of documentsCollecte()) {
    const moteur = casesGestion(x.doc, [], an, '0000-01-01').map((c) => c.periode);
    const agenda = passagesDoc(x.doc, an).map((c) => c.periode);
    if (docDeLAnnee(x.doc, an).freq === 'cumul') { assert.equal(agenda.length, 12, x.cle); continue; } // export à jour : pas découpé par le moteur
    assert.deepEqual(agenda, moteur, `${x.cle} ${an}`);
  }
});

test('relecture : date d’échéance impossible (29 février d’une année non bissextile, 31 avril) = case sans date, alerte', () => {
  assert.deepEqual(echeanceEcrite('AXA (échéance 29 février)', 2028), { jour: 29, mois: 2 });
  assert.match(String(/** @type {any} */ (echeanceEcrite('AXA (échéance 29 février)', 2027)).impossible), /impossible en 2027/);
  assert.match(String(/** @type {any} */ (echeanceEcrite('AXA (échéance 31 avril)', 2026)).impossible), /impossible/);
  assert.equal(echeanceEcrite('AXA (paiements)', 2026), null);
  const doc = { id: 'assu', nom: 'Assurance fausse', freq: 'an', limite: 3, ou: 'Assureur Faux (échéance 29 février)' };
  assert.equal(passagesDoc(doc, 2028)[0].passage, '2028-02-29');
  const c = passagesDoc(doc, 2027)[0];
  assert.equal(c.passage, null, 'jamais glissé en silence au 01/03');
  const a = agendaCollecte({ auj: '2027-01-01', config: faux([doc]) });
  assert.ok(a.alertes.some((x) => x.periode === '2027' && /impossible en 2027/.test(x.raison)));
});

test('heure de Paris : le 31/12 à 23 h 30 UTC est déjà le 01/01 à Paris', () => {
  assert.equal(aujourdhuiParis(new Date('2026-12-31T23:30:00Z')), '2027-01-01');
  assert.equal(aujourdhuiParis(new Date('2026-06-30T21:59:00Z')), '2026-06-30');
});

test('affichage : « Ce qu’on va chercher » donne le prochain passage ; op sites vue=agenda ; onglet Agenda échappé', async () => {
  const p = agendaCollecte({ auj: AUJ }).prochains;
  const o = ceQuOnVaChercher([], [{ cle: 'lmnp|courbevoie|rapport', nom: 'Rapport', frequence: 'mensuel', attendus: 12, module: 'lmnp:courbevoie', moduleNom: 'LMNP', collecte: 'robot:cleerz', ou: 'Cleerz' }], {}, 2026, p);
  assert.equal(o.sansSite[0].prochainPassage.date, '2026-12-08');
  assert.equal(ceQuOnVaChercher([], [{ cle: 'x|y|z', nom: 'R', attendus: 1 }], {}, 2026).sansSite[0].prochainPassage, null, 'sans agenda : champ vide, rien de cassé');
  const d = { guard: () => true, send: (res, status, body) => Object.assign(res, { status, body }), lire: async () => ({}), ecrire: async () => {}, aujourdhui: () => AUJ };
  const r = /** @type {any} */ (await traiterSites({ method: 'GET', url: '/api/home?op=sites&vue=agenda' }, {}, d));
  assert.equal(r.status, 200);
  assert.equal(r.body.aujourdhui, AUJ);
  assert.deepEqual(r.body.alertes, []);
  assert.ok(r.body.jours.length > 20 && r.body.jours[0].date >= AUJ);
  const ctx = vm.createContext({});
  vm.runInContext(readFileSync(new URL('../public/sites.js', import.meta.url), 'utf8'), ctx);
  const page = ctx.QGSites.htmlAgenda({ ...r.body, total: { ...r.body.total, casesSansDate: 1 }, alertes: [{ cle: 'a|b|c', nom: '<script>x</script>', periode: '2026', raison: 'case sans date de passage' }] });
  assert.match(page, /Agenda de la collecte/);
  assert.match(page, /séance à code/);
  assert.match(page, /1 case\(s\) sans date de passage/);
  assert.doesNotMatch(page, /<script>x/);
});

// Suite COL13 : les robots des sites suivent l'agenda (plus de date fixe le 8)
import { robotsDuJour } from '../api/_agenda_collecte.js';

test('COL13 robots : lancés le jour de passage d’une de leurs cases, Cleerz du 8 au 10, rattrapage borné', () => {
  const cfg = faux([], [
    { id: 'box', nom: 'Box', freq: 'mois', mois: [11, 12], jour: 20, collecte: 'robot:orange', ou: 'Orange' },
    { id: 'rap', nom: 'Rapport', freq: 'mois', mois: [11], moisSuivant: true, collecte: 'robot:cleerz', ou: 'Cleerz' },
    { id: 'pap', nom: 'Papier', freq: 'mois', mois: [12], jour: 20, collecte: 'toi', ou: 'Orange' }
  ]);
  const noms = (auj, rattrapage = 2) => robotsDuJour({ auj, config: cfg, rattrapage, bilans: {} }).map((r) => r.robot);
  assert.deepEqual(noms('2026-12-06'), []);
  for (const j of ['2026-12-08', '2026-12-09', '2026-12-10']) assert.deepEqual(noms(j, 0), ['cleerz'], j);
  assert.deepEqual(noms('2026-12-11', 0), []);
  assert.deepEqual(noms('2026-12-12'), ['cleerz'], 'rattrapage de 2 jours après la fin de la fenêtre');
  assert.deepEqual(noms('2026-12-13'), []);
  assert.deepEqual(noms('2026-12-21', 0), ['orange'], 'facture du 20, passage le lendemain');
  assert.deepEqual(noms('2026-12-23'), ['orange']);
  assert.deepEqual(noms('2026-12-24'), []);
  assert.deepEqual(noms('2027-01-02'), [], 'case « toi » jamais confiée à un robot');
  const r = robotsDuJour({ auj: '2026-12-21', config: cfg, rattrapage: 0 });
  assert.deepEqual(r[0].raisons, [{ cle: 'lmnp|b|box', periode: '2026-12', passage: '2026-12-21' }]);
});

test('COL13 robots : vraie config, chaque robot nommé existe et passe au moins une fois par an', () => {
  const fiches = readFileSync(new URL('../robots/sites.mjs', import.meta.url), 'utf8');
  const connus = new Set([...fiches.matchAll(/^\s{2}([a-z]+): \{ login:/gm)].map((m) => m[1]).concat('ohm'));
  const nommes = new Set(documentsCollecte().map((x) => /^robot:([a-z]+)$/.exec(String(x.doc.collecte || ''))?.[1]).filter(Boolean));
  assert.ok(nommes.size >= 5);
  for (const n of nommes) assert.ok(connus.has(n), `robot:${n} sans fiche dans robots/sites.mjs`);
  const vus = new Set();
  for (let d = new Date('2026-01-01T00:00:00Z'); d.getUTCFullYear() === 2026; d.setUTCDate(d.getUTCDate() + 1)) for (const r of robotsDuJour({ auj: d.toISOString().slice(0, 10), rattrapage: 0 })) vus.add(r.robot);
  assert.deepEqual([...vus].sort(), [...nommes].sort());
});

test('COL13 robots : les passages planifiés suivent l’agenda (tâche « agenda » avant le robot, plus de cron fixé au 8)', () => {
  for (const [f, sortie] of [['robots-sites.yml', 'sites'], ['robot-ohm.yml', 'ohm']]) {
    const y = readFileSync(new URL(`../.github/workflows/${f}`, import.meta.url), 'utf8');
    assert.doesNotMatch(y, /cron: '\d+ \d+ 8 \* \*'/, `${f} : encore à date fixe`);
    assert.match(y, /cron: '\d+ \d+ \* \* \*'/, `${f} : passage quotidien`);
    assert.match(y, /node robots\/agenda-du-jour\.mjs/, f);
    assert.match(y, new RegExp(`needs\\.agenda\\.outputs\\.${sortie}`), f);
  }
  assert.match(readFileSync(new URL('../robots/sites.mjs', import.meta.url), 'utf8'), /process\.env\.SITES/);
});

test('COL14 : prochain passage par site et compteur des cases sans date, rendus par l’op sites (tableau) et affichés', async () => {
  const LE = '2026-12-06T10:00:00.000Z';
  const r = /** @type {any} */ (ajouterSite([], { site: 'BRED', connexion: 'https://banque-fausse.invalid/connexion', identifiant: 'faux.client@exemple.invalid', mode: 'code SMS', module: 'lmnp:saintmaurice', paiement: 'compte faux' }, LE));
  const liste = r.liste;
  const p = prochainsPassagesParSite(liste, agendaCollecte({ auj: AUJ }).prochains, casesDeCollecte(2026), (c) => { const l = siteDeCase(c, liste); return l ? l.site : null; });
  assert.match(String(p[liste[0].id]), ISO);
  assert.ok(String(p[liste[0].id]) >= AUJ);
  const etat = { 'sites:liste': { sites: liste, version: 1 }, 'sites:descriptions': { textes: {}, version: 0 } };
  const d = { guard: () => true, send: (res, status, body) => Object.assign(res, { status, body }), lire: async (k) => etat[k] ?? null, ecrire: async () => {}, aujourdhui: () => AUJ };
  const rr = /** @type {any} */ (await traiterSites({ method: 'GET', url: '/api/home?op=sites' }, {}, d));
  assert.equal(rr.status, 200, JSON.stringify(rr.body));
  assert.equal(rr.body.sites[0].prochainPassage, p[liste[0].id]);
  assert.equal(rr.body.casesSansDate, 0);
  const ctx = vm.createContext({});
  vm.runInContext(readFileSync(new URL('../public/sites.js', import.meta.url), 'utf8'), ctx);
  const page = ctx.QGSites.html({ ...rr.body, casesSansDate: 3 });
  assert.match(page, /prochain passage : \d\d\/\d\d\/20\d\d/);
  assert.match(page, /3 case\(s\) sans date de passage/);
});

test('relecture : Airbnb, Abritel, ETC et OHM gardent un passage mensuel (le 8), en plus de l’agenda', () => {
  const noms = (auj) => robotsDuJour({ auj, rattrapage: 0 }).map((r) => r.robot);
  for (const m of ['2026-02', '2026-05', '2026-09']) for (const r of ['airbnb', 'abritel', 'etcgestion', 'ohm']) assert.ok(noms(`${m}-08`).includes(r), `${r} ${m}`);
  assert.ok(!noms('2026-05-07').includes('airbnb'));
  assert.ok(robotsDuJour({ auj: '2026-05-10', rattrapage: 2, bilans: {} }).some((r) => r.robot === 'abritel'), 'rattrapage de 2 jours');
  // le relevé annuel N est pris après la fin de l'année N
  assert.ok(robotsDuJour({ auj: '2027-01-01', rattrapage: 0 }).some((r) => r.robot === 'airbnb' && r.raisons.some((x) => x.periode === '2026')));
});

test('relecture : agenda en panne = repli sur le 8 (robots comme avant) et panne dite ; jamais d’arrêt du script', async () => {
  const casse = async () => { throw new Error('config illisible'); };
  const r8 = await sortieDuJour('2026-12-08', casse);
  assert.deepEqual([r8.sites, r8.ohm], ['tous', true]);
  assert.match(r8.panne, /agenda de collecte en panne \(Error\)/);
  for (const [jeter, type] of /** @type {[() => any, string][]} */ ([[() => JSON.parse('{"TEMOINPRIVE": x}'), 'SyntaxError'], [() => { throw 'TEMOINPRIVE'; }, 'erreur'], [() => { throw null; }, 'erreur'], [() => { throw Object.assign(new Error('TEMOINPRIVE'), { name: 'TEMOINPRIVE' }); }, 'erreur'], [() => { throw { name: 'TypeError', message: 'TEMOINPRIVE' }; }, 'erreur']])) {
    const r = await sortieDuJour('2026-12-08', async () => jeter()); assert.deepEqual([r.sites, r.ohm], ['tous', true]);
    assert.ok(r.panne.startsWith(`agenda de collecte en panne (${type}) : repli`), r.panne); assert.doesNotMatch(JSON.stringify(r), /TEMOINPRIVE/, 'journal public : jamais le message');
  }
  assert.match(r8.lignes[0], /^::error::/);
  const r9 = await sortieDuJour('2026-12-09', casse);
  assert.deepEqual([r9.sites, r9.ohm], ['', false]);
  assert.ok(r9.panne);
  const ok = await sortieDuJour('2026-12-08', undefined, async () => ({}));
  assert.equal(ok.panne, '');
  assert.match(ok.sites, /cleerz/);
  for (const f of ['robots-sites.yml', 'robot-ohm.yml']) {
    const y = readFileSync(new URL(`../.github/workflows/${f}`, import.meta.url), 'utf8');
    assert.match(y, /if: always\(\) && \(github\.event_name == 'workflow_dispatch'/, `${f} : lancement à la main toujours possible`);
    assert.match(y, /alerte:\n\s+needs: agenda\n\s+if: always\(\) && github\.event_name == 'schedule' && \(needs\.agenda\.result != 'success' \|\| needs\.agenda\.outputs\.panne != ''\)/, f);
    assert.match(y, /exit 1/);
  }
  assert.match(readFileSync(new URL('../robots/sites.mjs', import.meta.url), 'utf8'), /x !== 'tous'/);
});

test('relecture : le voyant des robots ne compte que les runs où le robot a vraiment tourné', async () => {
  viderCacheVoyants();
  const run = (id, conclusion, jour) => ({ id, status: 'completed', conclusion, created_at: `2026-12-${jour}T06:00:00Z`, html_url: `u${id}` });
  const runs = [run(5, 'success', '06'), run(4, 'success', '05'), run(3, 'failure', '04'), run(2, 'success', '03'), run(1, 'success', '02')];
  // jours 06, 05, 03 : robot sauté ; 04 : robot en échec ; 02 : robot réussi
  const taches = { 5: 'skipped', 4: 'skipped', 3: 'failure', 2: 'skipped', 1: 'success' };
  const tachesDe = async (id) => ({ jobs: [{ name: 'agenda', conclusion: 'success' }, { name: 'sites', conclusion: taches[id] }] });
  const naif = voyant(runs);
  assert.equal(naif.texte, 'A marché', 'avant : un jour sans passage disait « A marché »');
  const v = await voyantRobot('robots-sites.yml', runs, tachesDe);
  assert.equal(v.texte, 'En panne');
  assert.equal(v.quand, '2026-12-04T06:00:00Z');
  assert.equal(v.reussi, '2026-12-02T06:00:00Z', 'vraie date du dernier passage réussi');
  assert.deepEqual((await runsReels('robots-sites.yml', runs, tachesDe)).runs.map((r) => r.id), [3, 1]);
  // tâche « alerte » en échec (agenda en panne) : compte comme un passage en panne
  const v2 = await voyantRobot('robot-ohm.yml', [run(9, 'failure', '08')], async () => ({ jobs: [{ name: 'alerte', conclusion: 'failure' }, { name: 'ohm', conclusion: 'success' }] }));
  assert.equal(v2.etat, 'panne');
  // aucun passage réel parmi les runs lus : jamais « A marché »
  const v3 = await voyantRobot('robot-ohm.yml', [run(7, 'success', '07')], async () => ({ jobs: [{ name: 'ohm', conclusion: 'skipped' }] }));
  assert.notEqual(v3.texte, 'A marché');
  assert.equal(v3.reussi, null);
  // autres automatismes (tri des mails, pointage) : inchangés, sans lecture des tâches
  assert.deepEqual(await voyantRobot('tri-mails.yml', runs, async () => { throw new Error('jamais lu'); }), naif);
});

// ---------- 2e relecture du 06/12 ----------
test('2e relecture (1) : marge propre (CA Pro 11 j, SG 17 j) : au plus une séance à code par mois de 2026 à 2028, le 6, jamais le jour d’une limite', () => {
  const docs = documentsCollecte();
  const limiteDe = (cle, periode) => passagesDoc(/** @type {any} */ (docs.find((x) => x.cle === cle)).doc, Number(periode.slice(0, 4))).find((c) => c.periode === periode)?.limite;
  const seances = new Map();
  let avanceMin = Infinity;
  for (const auj of ['2026-01-01', '2027-01-01', '2028-01-01']) {
    for (const j of agendaCollecte({ auj, horizon: 365 }).jours) {
      if (!j.seance || j.date.slice(0, 4) !== auj.slice(0, 4)) continue;
      seances.set(j.date.slice(0, 7), new Set([...(seances.get(j.date.slice(0, 7)) || []), j.date]));
      for (const p of j.passages) if (p.seance) {
        const l = limiteDe(p.cle, p.periode);
        if (!l) continue;
        assert.notEqual(j.date, l, `${p.cle} ${p.periode} : séance le jour même de sa limite`);
        assert.ok(j.date < l, `${p.cle} ${p.periode} : séance ${j.date} après la limite ${l}`);
        avanceMin = Math.min(avanceMin, (Date.parse(l) - Date.parse(j.date)) / 864e5);
      }
    }
  }
  assert.equal(seances.size, 36, 'une séance chaque mois de 2026 à 2028');
  for (const [m, jours] of seances) assert.deepEqual([...jours], [`${m}-06`], `${m} : une seule séance, le 6`);
  assert.ok(avanceMin >= 2, `au moins 2 jours d’avance sur la plus proche limite (vu : ${avanceMin})`);
  // la marge est lue par le moteur des cases lui-même
  const sg = /** @type {any} */ (docs.find((x) => x.cle === 'lmnp|banques|sg')).doc;
  assert.equal(sg.marge, 17);
  assert.equal(cases(sg, [], 2026, '0000-01-01')[0].limite, '2026-02-08');
  assert.equal(cases({ ...sg, marge: undefined }, [], 2026, '0000-01-01')[0].limite, '2026-01-29', 'sans marge : 7 jours');
});

test('2e relecture (2) : rattrapage seulement sans succès depuis le passage prévu (Airbnb réussi le 8 pas relancé le 9)', () => {
  const noms = (bilans) => robotsDuJour({ auj: '2026-12-09', bilans }).map((r) => r.robot);
  assert.ok(noms(null).includes('airbnb'), 'bilans illisibles : rattrapé');
  assert.ok(!noms({ airbnb: { reussi: '2026-12-08T07:10:00.000Z' } }).includes('airbnb'), 'réussi le 8 : pas relancé le 9');
  assert.ok(noms({ airbnb: { reussi: '2026-12-07T07:10:00.000Z' } }).includes('airbnb'), 'dernier succès avant le passage prévu : rattrapé');
  assert.ok(noms({ airbnb: { reussi: null } }).includes('airbnb'), 'jamais réussi : rattrapé');
  // le jour même il tourne toujours ; Cleerz tourne toute sa fenêtre (8 au 10)
  assert.ok(robotsDuJour({ auj: '2026-12-08', bilans: { airbnb: { reussi: '2026-12-08T05:00:00.000Z' } } }).some((r) => r.robot === 'airbnb'));
  assert.ok(robotsDuJour({ auj: '2026-12-09', bilans: { cleerz: { reussi: '2026-12-08T07:00:00.000Z' } } }).some((r) => r.robot === 'cleerz'));
  assert.ok(!robotsDuJour({ auj: '2026-12-11', bilans: { cleerz: { reussi: '2026-12-09T07:00:00.000Z' } } }).some((r) => r.robot === 'cleerz'), 'rattrapage après la fenêtre : pas si réussi dedans');
});

test('2e relecture (2) : bilans de l’année et de la précédente fusionnés (dernier succès), lus par l’agenda du jour', async () => {
  const b = await bilansFusionnes(async (an) => (an === 2026 ? { airbnb: { reussi: '2026-01-08T07:00:00Z' }, ohm: { reussi: null } } : { airbnb: { reussi: '2025-12-08T07:00:00Z' }, orange: { reussi: '2025-12-21T07:00:00Z' } }), 2026);
  assert.deepEqual(b, { airbnb: { reussi: '2026-01-08T07:00:00Z' }, orange: { reussi: '2025-12-21T07:00:00Z' }, ohm: { reussi: null } });
  const s = await sortieDuJour('2026-12-09', undefined, async () => ({ airbnb: { reussi: '2026-12-08T07:10:00.000Z' }, abritel: { reussi: '2026-12-08T07:10:00.000Z' }, etcgestion: { reussi: '2026-12-08T07:10:00.000Z' }, ohm: { reussi: '2026-12-08T07:10:00.000Z' } }));
  assert.equal(s.sites, 'cleerz');
  assert.equal(s.ohm, false);
  const n = await sortieDuJour('2026-12-09', undefined, async () => null);
  assert.match(n.sites, /airbnb/);
  assert.ok(n.lignes.some((l) => /bilans des robots illisibles/.test(l)));
});

test('2e relecture (3) : Airbnb, Abritel, OHM et ETC : limite en janvier N + 1, aucune case rouge le 01/01, fichiers rangés dans l’année N', () => {
  const docs = documentsCollecte().filter((x) => x.doc.limiteAnSuivant);
  assert.deepEqual(docs.map((x) => x.cle).sort(), ['lmnp|arles|abritel', 'lmnp|arles|airbnb', 'lmnp|saintmaurice|abritel', 'lmnp|saintmaurice|airbnb', 'lmnp|saintmaurice|decompte', 'lmnp|saintmaurice|elec']);
  for (const x of docs) {
    const c = casesGestion(x.doc, [], 2026, '2027-01-01')[0];
    assert.equal(c.limite, '2027-01-31', x.cle);
    assert.equal(c.etat, 'a_venir', `${x.cle} : pas rouge le 01/01`);
    const p = passagesDoc(x.doc, 2026)[0];
    assert.ok(p.passage >= '2027-01-01' && p.passage <= c.limite, `${x.cle} : passage ${p.passage} après la fin de 2026, avant la limite`);
  }
  // aucune case rouge le 01/01/2027 dans toute la config (tout ce qui est dû au 31/12 est soit tombé en décembre, soit à venir)
  for (const x of documentsCollecte()) for (const c of casesGestion(x.doc, [], 2026, '2027-01-01')) assert.ok(!(c.etat === 'manque' && c.limite === '2026-12-31' && /robot:/.test(String(x.doc.collecte))), `${x.cle} rouge le 01/01`);
  const doc = { id: 'airbnb', freq: 'an', limite: 1, limiteAnSuivant: true, mots: /airbnb/i };
  const per = (nom) => periodeDuDocument(nom, dateDuNom(nom), doc, 'nom');
  assert.deepEqual(per('2027-01-05 - Airbnb historique des transactions.csv'), { annee: 2026 }, 'pris en janvier 2027 : année 2026');
  assert.deepEqual(per('2026-12-20 - Airbnb historique.csv'), { annee: 2026 });
  assert.deepEqual(per('2027-01-05 - Airbnb historique 2026.csv'), { annee: 2026 });
  assert.deepEqual(per('2027-03-05 - Airbnb historique.csv'), { annee: 2027 }, 'après la limite : année de la date');
  assert.equal(cases(doc, [{ nom: '2027-01-05 - Airbnb historique des transactions.csv' }], 2026, '2027-01-10')[0].etat, 'ok');
  assert.deepEqual(periodeDuDocument('2027-01-05 - Airbnb historique.csv', dateDuNom('2027-01-05 - Airbnb historique.csv'), { ...doc, limiteAnSuivant: false }, 'nom'), { annee: 2027 }, 'sans l’option : inchangé');
});

test('2e relecture (4) : passage après la limite = case sans date et alerte ; plus de repli robot ; « échéance au 1er mai »', () => {
  assert.deepEqual(echeanceEcrite('AXA (échéance au 1er mai)', 2026), { jour: 1, mois: 5 });
  assert.match(String(/** @type {any} */ (echeanceEcrite('AXA (échéance prochaine)', 2026)).impossible), /illisible/);
  // robot:axa, limite 3 : l'échéance (1er mai) tombe après la limite (31 mars) → sans date, alerte (avant : repli robot muet au 02/01 N + 1)
  const axa = { id: 'assu', nom: 'Assurance fausse', freq: 'an', limite: 3, collecte: 'robot:axa', ou: 'AXA (échéance au 1er mai)' };
  const c = passagesDoc(axa, 2026)[0];
  assert.equal(c.passage, null);
  assert.match(String(c.raison), /après la limite du 2026-03-31/);
  const a = agendaCollecte({ auj: '2026-01-01', config: faux([], [axa]) });
  assert.ok(a.alertes.some((x) => x.cle === 'lmnp|b|assu' && /après la limite/.test(x.raison)));
  // robot:axa limite 3 sans échéance écrite : 1er du mois de la limite, plus de repli « robot »
  assert.equal(passagesDoc({ ...axa, ou: 'AXA (attestations)' }, 2026)[0].passage, '2026-03-01');
  // échéance illisible : alerte
  assert.match(String(passagesDoc({ ...axa, ou: 'AXA (échéance prochaine)' }, 2026)[0].raison), /illisible/);
  // 3e relecture : plus de repli « robot » au 2 janvier N + 1 ; limite en décembre = 1er décembre, avant la limite
  const dec = passagesDoc({ ...axa, limite: 12, ou: 'AXA (attestations)' }, 2026)[0];
  assert.equal(dec.passage, '2026-12-01');
  // vraie config : chaque échéance écrite se lit
  for (const x of documentsCollecte()) if (/[ée]ch[ée]ance/i.test(String(x.doc.ou))) assert.ok(!('impossible' in (echeanceEcrite(x.doc.ou, 2026) || {})), x.cle);
});

test('2e relecture (5) : tâche « agenda » tombée un 8 (heure de Paris) : tous les robots tournent quand même', () => {
  for (const [f, cond, etape] of [['robots-sites.yml', "needs.agenda.outputs.sites != ''", 'Récupérer les documents'], ['robot-ohm.yml', "needs.agenda.outputs.ohm == 'true'", 'Récupérer les factures']]) {
    const y = readFileSync(new URL(`../.github/workflows/${f}`, import.meta.url), 'utf8');
    assert.ok(y.includes(`if: always() && (github.event_name == 'workflow_dispatch' || ${cond} || (github.event_name == 'schedule' && needs.agenda.result != 'success'))`), f);
    assert.match(y, /- id: repli\n\s+if: github\.event_name == 'schedule' && needs\.agenda\.result != 'success'\n\s+run: if \[ "\$\(TZ=Europe\/Paris date \+%d\)" = "08" \]; then echo "go=oui"/, f);
    assert.ok(y.includes(`- name: ${etape}\n        if: steps.repli.outputs.go != 'non'`), `${f} : robot sauté seulement hors du 8`);
  }
  // agenda tombé : sorties vides → SITES vide → tous les sites (robots/sites.mjs)
  assert.match(readFileSync(new URL('../robots/sites.mjs', import.meta.url), 'utf8'), /DU_JOUR\.length && !DU_JOUR\.includes\(site\)/);
});

test('2e relecture (6) : voyant : GitHub illisible = « État non lisible », run du jour qui ne fera rien ≠ « En cours… », cache 5 min', async () => {
  viderCacheVoyants();
  const run = (id, status, conclusion) => ({ id, status, conclusion, created_at: `2026-12-0${id % 9 + 1}T06:00:00Z`, html_url: `u${id}` });
  const ok = await voyantRobot('robot-ohm.yml', [run(101, 'completed', 'success')], async () => { throw new Error('GitHub 502'); });
  assert.equal(ok.etat, 'inconnu');
  assert.equal(ok.texte, 'État non lisible (tâches GitHub illisibles)');
  const v1 = await voyantRobot('robot-ohm.yml', [run(102, 'completed', 'success')], async () => ({ erreur: 502 }));
  assert.equal(v1.etat, 'inconnu', 'réponse d’erreur de GitHub : non lisible, pas « En panne »');
  // run en cours : tâche robot en attente ou sautée → ignoré ; tâche robot qui tourne → « En cours… »
  const passe = run(103, 'completed', 'success');
  const enCours = run(104, 'in_progress', null);
  const taches = { 103: [{ name: 'ohm', status: 'completed', conclusion: 'success' }], 104: [{ name: 'agenda', status: 'completed', conclusion: 'success' }, { name: 'ohm', status: 'completed', conclusion: 'skipped' }] };
  const v2 = await voyantRobot('robot-ohm.yml', [enCours, passe], async (id) => ({ jobs: taches[id] }));
  assert.equal(v2.texte, 'A marché', 'le run du jour qui ne fera rien ne montre pas « En cours… »');
  taches[105] = [{ name: 'agenda', status: 'in_progress', conclusion: null }, { name: 'ohm', status: 'queued', conclusion: null }];
  assert.equal((await voyantRobot('robot-ohm.yml', [run(105, 'in_progress', null), passe], async (id) => ({ jobs: taches[id] }))).texte, 'A marché');
  taches[106] = [{ name: 'ohm', status: 'in_progress', conclusion: null }];
  assert.equal((await voyantRobot('robot-ohm.yml', [run(106, 'in_progress', null), passe], async (id) => ({ jobs: taches[id] }))).texte, 'En cours…');
  // cache : les tâches d'un run terminé ne sont pas relues pendant 5 minutes, puis relues
  let lectures = 0;
  const compte = async (id) => { lectures++; return { jobs: taches[id] }; };
  const t0 = 1_000_000;
  viderCacheVoyants();
  await voyantRobot('robot-ohm.yml', [passe], compte, t0);
  await voyantRobot('robot-ohm.yml', [passe], async () => { throw new Error('pas relu'); }, t0 + 60_000);
  assert.equal(lectures, 1);
  await voyantRobot('robot-ohm.yml', [passe], compte, t0 + 6 * 60_000);
  assert.equal(lectures, 2, 'relu après 5 minutes');
  viderCacheVoyants();
});

test('2e relecture (7) : cases sans date de l’année et de la suivante ; « Prochain passage » suit l’année consultée', async () => {
  const a = agendaCollecte({ auj: '2026-06-01', config: faux([{ id: 'x', nom: 'Papier bizarre', freq: 'semaine', ou: 'Nulle part' }]) });
  assert.equal(a.alertes.length, 2, 'alertes 2026 et 2027 (3e relecture : même compte que les cases sans date)');
  assert.equal(a.total.casesSansDate, 2, 'cases sans date : 2026 et 2027 seulement');
  assert.match(readFileSync(new URL('../api/_sites.js', import.meta.url), 'utf8'), /casesSansDate: ag\.total\.casesSansDate/);
  const d = { guard: () => true, send: (res, status, body) => Object.assign(res, { status, body }), lire: async () => ({}), ecrire: async () => {}, aujourdhui: () => AUJ, etats: async () => ({ gestion: {}, lmnp: null, erreurs: [] }) };
  const cette = /** @type {any} */ (await traiterSites({ method: 'GET', url: '/api/home?op=sites&vue=chercher&an=2026' }, {}, d));
  assert.equal(cette.body.passages.titre, 'Prochain passage (à partir d’aujourd’hui)');
  const autre = /** @type {any} */ (await traiterSites({ method: 'GET', url: '/api/home?op=sites&vue=chercher&an=2025' }, {}, d));
  assert.equal(autre.body.passages.titre, 'Passage des papiers de 2025');
  const lignes = autre.body.sansSite.filter((x) => x.prochainPassage);
  assert.ok(lignes.length > 20);
  assert.ok(lignes.every((x) => String(x.prochainPassage.periode).startsWith('2025')), 'périodes de l’année consultée');
  const ctx = vm.createContext({});
  vm.runInContext(readFileSync(new URL('../public/sites.js', import.meta.url), 'utf8'), ctx);
  assert.match(ctx.QGSites.htmlChercher(autre.body), /Passage des papiers de 2025/);
});

// ---------- 3e relecture du 07/12 ----------

test('3e relecture (1, 2) : un échéancier ou un versement de janvier N + 1 reste en N + 1 et ne rend pas la case N verte', () => {
  const doc = { id: 'airbnb', freq: 'an', limite: 1, limiteAnSuivant: true, mots: /airbnb/i };
  const elec = { id: 'elec', freq: 'an', limite: 1, limiteAnSuivant: true, mots: /ohm/i };
  for (const [d, nom] of [[elec, '2027-01-12 - Échéancier OHM - Saint-Maurice.pdf'], [doc, '2027-01 - Airbnb (versement-123) - Saint-Maurice.pdf']]) {
    assert.deepEqual(periodeDuDocument(nom, dateDuNom(nom), d, 'nom'), { annee: 2027 }, nom);
    assert.notEqual(cases(d, [{ nom }], 2026, '2027-01-15')[0].etat, 'ok', `${nom} : la case 2026 ne passe pas au vert`);
  }
  // l'export annuel lui-même (ses propres mots) reste rangé dans l'année N
  assert.equal(cases(doc, [{ nom: '2027-01-05 - Airbnb historique des transactions.csv' }], 2026, '2027-01-15')[0].etat, 'ok');
});

test('3e relecture (4) : bilans illisibles : une seule relance par passage prévu (pas 3), et la panne est dite', async () => {
  const airbnb = (auj) => robotsDuJour({ auj, bilans: null }).some((r) => r.robot === 'airbnb');
  assert.deepEqual(['2026-12-08', '2026-12-09', '2026-12-10'].map(airbnb), [true, true, false], 'le 8 (passage), le 9 (une relance), plus le 10');
  // bilans lisibles : le rattrapage sur 2 jours reste (robot vraiment pas réussi)
  assert.ok(robotsDuJour({ auj: '2026-12-10', bilans: { airbnb: { reussi: null } } }).some((r) => r.robot === 'airbnb'));
  const n = await sortieDuJour('2026-12-09', undefined, async () => null);
  assert.match(n.panne, /bilans des robots illisibles/);
  assert.ok(n.lignes.some((l) => l.startsWith('::error::')));
  // la tâche « alerte » échoue dès que panne n'est pas vide (voyant « En panne » de l'écran Collecte)
  for (const f of ['robots-sites.yml', 'robot-ohm.yml']) assert.match(readFileSync(new URL(`../.github/workflows/${f}`, import.meta.url), 'utf8'), /needs\.agenda\.outputs\.panne != ''/);
  const ok = await sortieDuJour('2026-12-09', undefined, async () => ({}));
  assert.equal(ok.panne, '');
});

test('3e relecture (5) : plus de repli « robot » au 2 janvier : aucun robot annuel après sa limite, aucun rouge le 1er janvier', () => {
  for (const x of documentsCollecte()) {
    if (!/^robot:/.test(String(x.doc.collecte || ''))) continue;
    for (const an of [2026, 2027]) {
      for (const c of passagesDoc(x.doc, an)) assert.ok(c.passage && (!c.limite || c.passage <= c.limite), `${x.cle} ${c.periode} : passage ${c.passage} après la limite ${c.limite}`);
      for (const k of /** @type {any[]} */ (casesGestion(x.doc, [], an, `${an + 1}-01-01`))) {
        if (String(k.periode).length === 4) assert.ok(!(k.etat === 'manque' && String(k.limite) === `${an}-12-31`), `${x.cle} ${an} : rouge le 1er janvier`);
      }
    }
  }
  assert.doesNotMatch(readFileSync(new URL('../api/_agenda_collecte.js', import.meta.url), 'utf8'), /apresLimite: true/);
});

test('3e relecture (6) : l’écran Sites et l’onglet Agenda comptent les mêmes cases sans date, par la même fonction', () => {
  const papier = { id: 'x', nom: 'Papier bizarre', freq: 'semaine', ou: 'Nulle part' };
  const a = agendaCollecte({ auj: '2026-06-01', config: faux([papier]) });
  const tout = [2025, 2026, 2027].flatMap((an) => passagesDoc(papier, an).map((c) => ({ ...c, cle: 'fci|g|x' })));
  assert.equal(casesSansDate(tout, 2026).length, a.total.casesSansDate);
  assert.equal(a.alertes.filter((x) => /case sans date/.test(x.raison)).length, a.total.casesSansDate, 'alertes de l’onglet = compte de l’écran Sites');
  const ctx = vm.createContext({});
  vm.runInContext(readFileSync(new URL('../public/sites.js', import.meta.url), 'utf8'), ctx);
  const h = ctx.QGSites.htmlAgenda(a);
  assert.ok(h.includes(`<b>${a.total.casesSansDate} case(s) sans date de passage</b>`), 'en-tête de l’onglet Agenda');
  assert.ok(h.includes(`">${a.total.casesSansDate} case(s) sans date de passage`), 'titre des alertes');
  assert.match(readFileSync(new URL('../api/_sites.js', import.meta.url), 'utf8'), /casesSansDate: ag\.total\.casesSansDate/);
});

test('3e relecture (7) : un run illisible n’efface pas la date d’un dernier succès plus ancien', async () => {
  viderCacheVoyants();
  const run = (id, conclusion, jour) => ({ id, status: 'completed', conclusion, created_at: `2026-12-${jour}T06:00:00Z`, html_url: `u${id}` });
  const runs = [run(23, 'success', '06'), run(22, 'failure', '05'), run(21, 'success', '04')];
  const taches = { 22: 'failure', 21: 'success' };
  const tachesDe = async (id) => { if (id === 23) throw new Error('GitHub 502'); return { jobs: [{ name: 'sites', conclusion: taches[id] }] }; };
  const v = await voyantRobot('robots-sites.yml', runs, tachesDe);
  assert.equal(v.etat, 'inconnu', 'le run le plus récent est illisible : état non lisible');
  assert.equal(v.reussi, '2026-12-04T06:00:00Z', 'dernier succès plus ancien gardé');
  assert.deepEqual((await runsReels('robots-sites.yml', runs, tachesDe)).runs.map((r) => r.id), [22, 21], 'on continue dans les runs suivants');
  // run illisible plus ancien que le dernier passage réel : l'état reste lisible
  viderCacheVoyants();
  const v2 = await voyantRobot('robots-sites.yml', [run(32, 'failure', '06'), run(31, 'success', '05'), run(30, 'success', '04')], async (id) => { if (id === 31) throw new Error('502'); return { jobs: [{ name: 'sites', conclusion: id === 32 ? 'failure' : 'success' }] }; });
  assert.deepEqual([v2.etat, v2.reussi], ['panne', '2026-12-04T06:00:00Z']);
  viderCacheVoyants();
});
