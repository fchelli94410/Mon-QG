// COL13 (Agenda 1, DC6 du 06/12/2026) : chaque case de collecte a une date de passage calculée (sortie du papier + délai de
// sa source), les passages d'un même jour sont groupés, les sources à code ont une séance mensuelle ; une case sans date = alerte.
// Critère : 100 % des cases de config/lmnp.json et config/gestion.json (hors « unique ») ont une date de passage.
// Données fausses pour les règles ; vraie configuration pour le critère. Aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { agendaCollecte, passagesDoc, documentsCollecte, regleDe, aujourdhuiParis, aCode, CLEERZ } from '../api/_agenda_collecte.js';
import { ceQuOnVaChercher, traiterSites } from '../api/_sites.js';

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
  assert.ok(a.termines.every((t) => t.cle === 'lmnp|saintmaurice|box'), 'seul un document arrêté (box payée par FCI) est « terminé »');
  // chaque document de lmnp.json et gestion.json encore attendu a son prochain passage, au plus tôt aujourd'hui
  for (const [cle, p] of Object.entries(a.prochains)) assert.ok(p.date >= AUJ && ISO.test(p.date), cle);
});

test('une case sans date est une alerte (fréquence inconnue, mensuel sans mois), jamais un oubli muet', () => {
  const a = agendaCollecte({ auj: AUJ, config: faux([{ id: 'x', nom: 'Papier bizarre', freq: 'semaine', ou: 'Nulle part' }, { id: 'y', nom: 'Mensuel vide', freq: 'mois', mois: [], ou: 'Ailleurs' }, { id: 'z', nom: 'Acte', freq: 'unique' }]) });
  assert.deepEqual([...new Set(a.alertes.map((x) => x.cle))].sort(), ['fci|g|x', 'fci|g|y']);
  assert.equal(a.alertes.length, 6, 'une alerte par case sans date (périodes 2025, 2026, 2027)');
  assert.ok(a.alertes.every((x) => /sans date de passage/.test(x.raison)));
  assert.equal(a.total.sansDate, 2);
  assert.ok(!a.alertes.some((x) => x.cle === 'fci|g|z'), '« unique » : ni case ni alerte');
});

test('règles de délai : banque = lendemain du relevé, Cleerz du 8 au 10, facture = lendemain, échéance', () => {
  const banque = { id: 'bq', freq: 'mois', mois: [1], jour: 5, dossier: '{BANQUES}/Banque Fausse', ou: 'Banque Fausse' };
  assert.equal(regleDe(banque), 'banque');
  assert.deepEqual(passagesDoc(banque, 2026)[0], { periode: '2026-01', sortie: '2026-01-05', passage: '2026-01-06', regle: 'banque' });
  // relevé du 31 : lendemain = 1er du mois suivant ; relevé d'une banque reconnue par son nom (Crédit Agricole Pro)
  assert.equal(passagesDoc({ id: 'releve', freq: 'mois', mois: [2], jour: 28, ou: 'Crédit Agricole Pro (code SMS)' }, 2026)[0].passage, '2026-03-01');
  const cleerz = { id: 'rapport', freq: 'mois', mois: [11], jour: 10, moisSuivant: true, collecte: 'robot:cleerz', ou: 'Cleerz' };
  const c = passagesDoc(cleerz, 2026)[0];
  assert.deepEqual([c.regle, c.periode, c.passage, c.fin], ['cleerz', '2026-11', `2026-12-0${CLEERZ.debut}`, `2026-12-${CLEERZ.fin}`]);
  // moisSuivant de décembre : sort en janvier de l'année suivante
  assert.equal(passagesDoc({ ...cleerz, mois: [12] }, 2026)[0].passage, '2027-01-08');
  const facture = { id: 'f', freq: 'mois', mois: [3], jour: 14, collecte: 'mail', ou: 'Fournisseur Faux' };
  assert.deepEqual(passagesDoc(facture, 2026)[0], { periode: '2026-03', sortie: '2026-03-14', passage: '2026-03-15', regle: 'fournisseur' });
  assert.equal(passagesDoc({ ...facture, jour: 31 }, 2026)[0].sortie, '2026-03-28', 'jour plafonné à 28 comme les cases');
  // échéances
  assert.equal(passagesDoc({ id: 'assu', freq: 'an', limite: 10, ou: 'AXA (échéance 1er octobre)' }, 2026)[0].passage, '2026-10-01');
  assert.equal(passagesDoc({ id: 'tf', freq: 'an', limite: 10, ou: 'impots.gouv' }, 2026)[0].passage, '2026-10-01');
  assert.equal(passagesDoc({ id: 'ifu', freq: 'an', apres: 3, ou: 'Banque Fausse' }, 2026)[0].passage, '2027-03-01', 'revenus 2026 : en mars 2027');
  assert.equal(passagesDoc({ id: 'bilan', freq: 'an-1', limite: 5, ou: 'Fideliance' }, 2026)[0].passage, '2027-05-01', 'exercice 2026 : clôture en 2027');
  assert.equal(passagesDoc({ id: 'appro', freq: 'an', cloture: true, limite: 6, ou: 'Fideliance' }, 2026)[0].passage, '2027-06-01');
  assert.equal(passagesDoc({ id: 'pret', freq: 'an+1', limite: 2, ou: 'LCL' }, 2026)[0].passage, '2027-02-01');
  // appel de fonds : 1er jour du trimestre ; relevé trimestriel de banque : lendemain de la fin du trimestre
  assert.deepEqual(passagesDoc({ id: 'copro', freq: 'trimestre', ou: 'Syndic Faux' }, 2026).map((x) => x.passage), ['2026-01-01', '2026-04-01', '2026-07-01', '2026-10-01']);
  assert.deepEqual(passagesDoc({ id: 'excedent', freq: 'trimestre', ou: 'Crédit Agricole Pro' }, 2026).map((x) => x.passage), ['2026-04-01', '2026-07-01', '2026-10-01', '2027-01-01']);
  // export sur période (cumul) : un par mois, le lendemain de la fin du mois
  assert.equal(passagesDoc({ id: 'bunq', freq: 'cumul', dossier: '{BANQUES}/bunq', ou: 'bunq' }, 2026)[1].passage, '2026-03-01');
  // parAn : document absent cette année = aucune case
  assert.deepEqual(passagesDoc({ id: 'th', freq: 'an', limite: 12, parAn: { 2025: { absent: true } } }, 2025), []);
});

test('passages d’un même jour groupés ; sources à code = une séance par mois au dernier passage du mois', () => {
  const docs = [
    { id: 'bred', nom: 'Relevé BRED faux', freq: 'mois', mois: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], jour: 5, dossier: '{BANQUES}/BRED', ou: 'BRED (code SMS)' },
    { id: 'sg', nom: 'Relevé SG faux', freq: 'mois', mois: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], jour: 22, dossier: '{BANQUES}/SG', ou: 'Société Générale (code SMS)' },
    { id: 'frais', nom: 'Frais BRED', freq: 'an', apres: 2, ou: 'BRED (documents)' }, // même source : à code aussi
    { id: 'a', nom: 'Facture A', freq: 'mois', mois: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], jour: 14, collecte: 'mail', ou: 'Fournisseur A' },
    { id: 'b', nom: 'Facture B', freq: 'mois', mois: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], jour: 14, collecte: 'mail', ou: 'Fournisseur B' }
  ];
  const a = agendaCollecte({ auj: '2027-01-01', config: faux(docs) });
  assert.ok(aCode('BRED (code SMS)') && !aCode('Fournisseur A'));
  // séance de janvier 2027 : BRED (06/01) et SG (23/01) relevés ensemble le 23/01
  const j23 = a.jours.find((j) => j.date === '2027-01-23');
  assert.ok(j23 && j23.seance);
  assert.deepEqual(j23.passages.map((p) => [p.cle, p.passagePropre]), [['fci|g|bred', '2027-01-06'], ['fci|g|sg', '2027-01-23']]);
  assert.ok(!a.jours.some((j) => j.date === '2027-01-06'), 'plus de passage isolé pour une banque à code');
  // février : les frais BRED (dus au 01/02) rejoignent la séance du mois
  const fev = a.jours.filter((j) => j.date.startsWith('2027-02') && j.seance);
  assert.equal(fev.length, 1, 'une seule séance en février');
  assert.ok(fev[0].passages.some((p) => p.cle === 'fci|g|frais'));
  // deux factures du même jour : un seul jour, deux passages
  const j15 = a.jours.find((j) => j.date === '2027-01-15');
  assert.deepEqual(j15.passages.map((p) => p.cle), ['fci|g|a', 'fci|g|b']);
  assert.deepEqual(j15.sources, ['Fournisseur A', 'Fournisseur B']);
  assert.equal(new Set(a.jours.map((j) => j.date)).size, a.jours.length, 'un jour = une entrée');
  // un seul jour de séance par mois sur toute l'année
  const mois = a.jours.filter((j) => j.seance).map((j) => j.date.slice(0, 7));
  assert.equal(new Set(mois).size, mois.length);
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
  const page = ctx.QGSites.htmlAgenda({ ...r.body, alertes: [{ cle: 'a|b|c', nom: '<script>x</script>', periode: '2026', raison: 'case sans date de passage' }] });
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
  const noms = (auj, rattrapage = 2) => robotsDuJour({ auj, config: cfg, rattrapage }).map((r) => r.robot);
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
