// D286 (16/12/2026, ordre de Franck) : le robot du PC n'ouvre aucun site sans avoir d'abord cherché la pièce et écrit le résultat.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { validerConfig } from '../pc/sites.mjs';
import { anFini, decider, exportAJour, faireFiche, ficheValide, mailsLus, exigerFouille, modeDuLancement, moisDuDocument, moisFinis, moisManquants } from '../pc/fouille.mjs';

const lire = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const T = Date.parse('2026-12-16T10:00:00Z'), J = '2026-12-16';
const doc = (nom, dossier = 'LMNP') => ['OneDrive', dossier, nom, 'pdf', '10', J];
const AUTRE = [doc('2026-01 - Autre chose.pdf')];
const S = { id: 'orange', nom: 'Orange / Sosh', attendu: 'Orange - Box' };
const base = { jour: J, maintenant: T, inventaire: AUTRE };
const bonne = { piece: 'Versements Arles 2026', mots: 'airbnb arles|versement arles|payout arles', index: 'rien', mails: 'rien', inventaire: AUTRE, textes: 0 };

test('pc/factures.mjs : la fouille passe avant Chrome et seuls les sites permis restent', () => {
  const c = lire('pc/factures.mjs');
  const i = c.indexOf('LISTE.splice(0, LISTE.length, ...sitesPermis(LISTE'), k = c.indexOf('const chrome = trouverChrome();');
  assert.ok(i > 0 && k > i, 'verrou absent ou placé après le lancement de Chrome');
  assert.ok(c.indexOf('LISTE.map(') > i && c.indexOf('of LISTE') > i, 'un site est lu avant le verrou');
  assert.doesNotMatch(c.slice(0, i), /spawn\(exe|= lancerChrome\(/, 'Chrome lancé avant le verrou');
});

test('--par-franck : seulement dans les .bat que Franck double-clique', () => {
  const avec = fs.readdirSync(new URL('../pc/', import.meta.url)).filter((f) => /\.(bat|mjs|ps1)$/.test(f) && lire(`pc/${f}`).includes('--par-franck')).sort();
  assert.deepEqual(avec, ['apprendre-sites.bat', 'connecter-sites.bat', 'fouille.mjs', 'passage-sites.bat', 'tester-sites.bat']);
});

test('cas d’un lancement : un site nommé ou visible exige toujours une fiche', () => {
  for (const a of [['--seul=bunq'], ['--voir'], ['--connecter'], [], ['--passage', '--seul=bunq'], ['--passage', '--frais'], ['--apprendre', '--voir'], ['--si-du=7', '--seul=x']]) assert.equal(modeDuLancement(a), 'nomme', a.join(' '));
  assert.equal(modeDuLancement(['--passage']), 'passage');
  assert.equal(modeDuLancement(['--apprendre']), 'apprendre');
  assert.equal(modeDuLancement(['--si-du=7']), 'tour');
});

test('sans inventaire : aucun site ouvert, sauf double-clic de Franck (écrit au journal)', () => {
  for (const mode of ['nomme', 'tour', 'passage', 'apprendre']) assert.equal(decider(S, { ...base, mode, inventaire: null }).ouvrir, false);
  assert.match(decider(S, { ...base, mode: 'nomme', inventaire: null, parFranck: true }).raison, /recherche impossible.*Franck/);
});

test('site nommé : refus sans fiche, vieille fiche, ou pièce trouvée ; ouvert après une vraie fouille', () => {
  const d = (fiche) => decider(S, { ...base, mode: 'nomme', fiche }).ouvrir, quand = '2026-12-16T09:00:00Z';
  assert.equal(d(undefined), false);
  assert.equal(d({ piece: 'x', trouve: false, quand: '2026-12-15T09:00:00Z' }), false, 'plus de 24 h');
  assert.equal(d({ piece: 'x', trouve: true, quand }), false, 'trouvé = pas de visite');
  assert.equal(d({ piece: 'x', trouve: true, pasLaPiece: 'autre compte, aucune ligne d’Arles dedans', quand }), true);
  assert.equal(d({ piece: 'x', trouve: false, quand }), true);
  assert.throws(() => exigerFouille('airbnb', { fiches: {}, maintenant: T }), /pas ouvert/);
  assert.doesNotThrow(() => exigerFouille('airbnb', { fiches: { airbnb: { piece: 'x', trouve: false, quand } }, maintenant: T }));
});

test('fiche : 3 recherches, index, mails et inventaire obligatoires ; trouvé partout = trouvé', () => {
  assert.equal(faireFiche(bonne).fiche?.trouve, false);
  for (const [k, v] of /** @type {[string, any][]} */ ([['piece', ''], ['mots', 'airbnb arles|airbnb arles|Airbnb Arles'], ['index', ''], ['mails', null], ['inventaire', null], ['textes', null], ['pasLaPiece', 'non']])) assert.ok(faireFiche({ ...bonne, [k]: v }).manque?.length, k);
  assert.equal(faireFiche({ ...bonne, inventaire: [doc('Airbnb versements.csv', 'LMNP26/Arles')] }).fiche?.trouve, true, 'dossier + nom');
  assert.equal(faireFiche({ ...bonne, textes: 2 }).fiche?.trouve, true);
  assert.equal(faireFiche({ ...bonne, mails: '2 mail(s) : …' }).fiche?.trouve, true);
  for (const x of ['3 documents', 'rien en 2025 mais 2 documents en 2026', 'aucun doute : 3 documents', "rien (1 dossier(s) d'Outlook pas lus)"]) assert.equal(faireFiche({ ...bonne, index: x }).fiche?.trouve, true, x);
  for (const x of ['rien', 'Aucun document', '0 mail']) assert.equal(faireFiche({ ...bonne, index: x }).fiche?.trouve, false, x);
  assert.equal(ficheValide({ ...faireFiche({ ...bonne, textes: 2 }).fiche, quand: '2026-12-16T09:00:00Z' }, T), false);
});

test('mois : lu dans le nom, jamais deviné', () => {
  assert.equal(moisDuDocument('2026-12-05 - Airbnb - Rapport revenus février 2026.pdf'), '2026-02');
  assert.equal(moisDuDocument('2026-08-18 - Orange - Box internet - 40,99 €.pdf'), '2026-08');
  assert.equal(moisDuDocument('Facture Orange.pdf'), null);
  assert.equal(moisFinis(J).length, 11);
  assert.deepEqual(moisFinis('2027-01-04').slice(0, 1), ['2026-01']);
  assert.equal(moisFinis('2027-01-04').length, 12);
  assert.equal(moisFinis('2027-02-03').length, 13, 'un papier de décembre reste cherché en février');
  assert.deepEqual([anFini('2027-01-04'), anFini('2027-02-03')], [2026, 2027]);
});

test('tour de nuit : tous les mois finis rangés = pas ouvert ; un seul mois manquant = ouvert', () => {
  const tous = moisFinis(J).map((m) => doc(`${m}-18 - Orange - Box internet.pdf`));
  const d = (inventaire) => decider(S, { ...base, mode: 'tour', inventaire });
  assert.equal(d(tous).ouvrir, false);
  assert.equal(d(tous.filter((_, i) => i !== 4)).ouvrir, true);
  assert.match(d(tous.filter((_, i) => i !== 4)).raison, /2026-05/);
  assert.deepEqual(moisManquants(S.attendu, [doc('2026-05-18 - Orange - Courrier.pdf')], '2026-06-02').includes('2026-05'), true, 'un autre papier du même nom ne compte pas');
});

test('tour de nuit : même manque qu’à la dernière visite = pas rouvert avant 14 jours ; nouveau mois manquant = ouvert', () => {
  const d = (tour, s = S, jour = J) => decider(s, { ...base, jour, mode: 'tour', etat: { 'tour|orange': tour } }).ouvrir, manque = moisFinis(J).join(', ');
  assert.equal(d({ jour: '2026-12-09', manque }), false);
  assert.equal(d({ jour: '2026-12-01', manque }), true);
  assert.equal(d({ jour: '2026-12-15', manque: moisFinis('2026-11-20').join(', ') }), true);
  const sans = { id: 'orange', nom: 'Orange' }, cle = decider(sans, { ...base, mode: 'tour' }).manque;
  assert.equal(d({ jour: '2026-12-09', manque: cle }, sans), false);
});

test('passage de nuit : réussi il y a moins de 25 jours = pas rouvert ; raté = un essai par semaine ou si la fiche change', () => {
  const d = (o) => decider(S, { ...base, mode: 'passage', empreinte: 'a', ...o }).ouvrir;
  assert.equal(d({ passages: [{ jour: '2026-12-15', connecte: true }] }), false);
  assert.equal(d({ passages: [{ jour: '2026-11-10', connecte: true }] }), true);
  assert.equal(d({ passages: [{ jour: '2026-12-15', connecte: false }] }), true, 'jamais essayé depuis le verrou');
  const etat = { 'passage|orange': { jour: '2026-12-15', empreinte: 'a' } };
  assert.equal(d({ etat }), false);
  assert.equal(d({ etat, empreinte: 'b' }), true);
  assert.equal(d({ etat: { 'passage|orange': { jour: '2026-12-09', empreinte: 'a' } } }), true);
  assert.equal(decider(S, { ...base, mode: 'apprendre', empreinte: 'a', etat: { 'apprendre|orange': { jour: '2026-12-01', empreinte: 'a' } } }).ouvrir, false);
});

test('CLAUDE.md porte la règle', () => { assert.match(lire('CLAUDE.md'), /pc\/fouille\.mjs/); });

test('export cumulé : à jour seulement s’il est daté après la fin du dernier mois', () => {
  const e = 'Montant payé .*co-hôte', f = (j) => [doc(`${j} - Airbnb - Montant payé - toutes dates (profil co-hôte) - X.csv`)];
  assert.equal(exportAJour(e, f('2026-12-01'), J), true);
  assert.equal(exportAJour(e, f('2026-11-30'), J), false);
  assert.equal(exportAJour(undefined, [], J), true);
});

test('une fois la fouille branchée, les fiches de sites restent valides', () => { assert.deepEqual(validerConfig(JSON.parse(lire('pc/sites-factures.json'))), []); });

test('mails : aucun dossier lu = recherche impossible, jamais « rien »', () => {
  assert.equal(mailsLus(''), null); assert.equal(mailsLus('DOSSIERS 0 ILLISIBLES 3\r\n'), null);
  assert.equal(mailsLus('DOSSIERS 12 ILLISIBLES 0\r\n'), 'rien');
  assert.equal(mailsLus('DOSSIERS 12 ILLISIBLES 1\r\n'), "rien (1 dossier(s) d'Outlook pas lus)");
  assert.equal(mailsLus('DOSSIERS 12 ILLISIBLES 0\r\n2026-01-02 Re%u00e7u\r\n2026-01-02 Re%u00e7u\r\n'), '1 mail(s) : 2026-01-02 Reçu');
});
