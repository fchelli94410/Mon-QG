// Point 38 (V9, D184) : chaque papier attendu (champ « collecte » de config/*.json) a un moyen de récupération écrit.
// Un « trou » = à la main alors que le robot du PC sait aller sur ce site, ou moyen inconnu. La liste des trous connus est
// figée dans tests/donnees/v9-trous.json : un nouveau trou fait échouer les tests ; un trou bouché doit en sortir.
// Le point 38 est fini quand cette liste est vide.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { casesDe, auditCollecte, nomCourt } from '../api/_collecte_audit.js';
import { lireAudit } from '../scripts/audit-collecte.mjs';

const SITES = [{ id: 'free', nom: 'Free (box)' }, { id: 'cragr', nom: 'Crédit Agricole FCI' }, { id: 'francetravail', nom: 'France Travail' }];
const moyens = { sites: SITES, robotsGithub: ['ohm'] };
const un = (c) => auditCollecte(casesDe({ docs: [{ id: 'x', nom: 'X', ...c }] }, 'f'), moyens)[0];

test('V9 : chaque façon de récupérer est contrôlée', () => {
  assert.equal(nomCourt('Crédit Agricole FCI'), ' credit agricole ');
  assert.equal(un({ collecte: 'robot:free' }).etat, 'ok');
  assert.equal(un({ collecte: 'robot:ohm' }).etat, 'ok', 'robot GitHub');
  assert.match(un({ collecte: 'robot:inconnu' }).pourquoi, /inconnu/);
  assert.equal(un({ collecte: 'mail', mots: { re: 'x' } }).etat, 'ok');
  assert.equal(un({ collecte: 'mail', mots: '@BILAN' }).etat, 'ok');
  assert.equal(un({ collecte: 'mail' }).etat, 'trou', 'mail sans règle de tri');
  assert.equal(un({ collecte: 'outil' }).etat, 'ok');
  assert.equal(un({ collecte: 'comptable' }).etat, 'ok');
  assert.equal(un({ collecte: 'bizarre' }).etat, 'trou');
});

test('V9 : « à la main » est un trou seulement si un site du robot correspond, en mots entiers', () => {
  assert.deepEqual([un({ collecte: 'toi', ou: 'Crédit Agricole Pro (code SMS)' }).etat, un({ collecte: 'toi', ou: 'Crédit Agricole Pro' }).site], ['trou', 'cragr']);
  assert.equal(un({ collecte: 'toi', ou: 'francetravail.fr (Mes attestations)' }).site, 'francetravail');
  assert.equal(un({ collecte: 'toi', ou: 'solde du compte courant Les Freeriders' }).etat, 'ok', '« Freeriders » n’est pas « Free »');
  assert.equal(un({ collecte: 'toi', ou: 'notaire' }).etat, 'ok');
  assert.equal(un({ collecte: 'toi', ou: 'Free', freq: 'unique' }).etat, 'ok', 'papier unique : à la main, justifié');
  const sous = casesDe({ a: { docs: [{ id: 'd', collecte: 'mail', mots: { re: 'x', collecte: 'piège' }, aPartirDe: { 2026: { collecte: 'outil' } } }] } }, 'f');
  assert.deepEqual(sous.map((c) => c.collecte), ['mail', 'outil'], 'les mots ne sont pas des cases ; aPartirDe compte');
});

test('V9 sur la vraie config : aucun trou nouveau, aucun trou bouché resté dans la liste figée', () => {
  const a = lireAudit();
  assert.ok(a.length > 100, 'cases lues');
  const trous = a.filter((x) => x.etat === 'trou').map((x) => x.cle).sort();
  const figes = JSON.parse(fs.readFileSync(new URL('./donnees/v9-trous.json', import.meta.url), 'utf8')).sort();
  assert.deepEqual(trous.filter((t) => !figes.includes(t)), [], 'nouveau trou : donner un moyen de récupération (robot, mail, outil) ou une raison');
  assert.deepEqual(figes.filter((t) => !trous.includes(t)), [], 'trou bouché : le retirer de tests/donnees/v9-trous.json');
});

test('D188 : « pc:x » = robot du PC, accepté seulement pour un site de pc/sites-factures.json ; config, réglages et écrans le connaissent', async () => {
  assert.equal(un({ collecte: 'pc:free' }).etat, 'ok');
  assert.match(un({ collecte: 'pc:inconnu' }).pourquoi, /absent de pc\/sites-factures/);
  assert.match(un({ collecte: 'toi', ou: 'Free (espace abonné)' }).pourquoi, /passer en pc:free/);
  const { verifierDocs } = await import('../api/_config.js');
  const base = { id: 'd', nom: 'D', freq: 'mois', mots: { re: 'x' } };
  assert.deepEqual(verifierDocs([{ ...base, collecte: 'pc:free' }], 'essai').filter((e) => /collecte/.test(e)), []);
  assert.equal(verifierDocs([{ ...base, collecte: 'pc:' }], 'essai').filter((e) => /collecte/.test(e)).length, 1);
  const { besoinSite } = await import('../api/_sites.js');
  assert.equal(besoinSite('pc:free'), true);
  const lmnp = fs.readFileSync(new URL('../public/lmnp.js', import.meta.url), 'utf8'), agenda = fs.readFileSync(new URL('../public/compta-agenda.js', import.meta.url), 'utf8');
  assert.match(lmnp, /startsWith\('pc:'\)/); assert.match(agenda, /startsWith\('pc:'\)/);
});

test('D188 relecture : un papier des sociétés cherché par un robot est « à retrouver » par lui, jamais « pas encore demandé »', async () => {
  const { marquerConnuEtDemande } = await import('../api/_gestion.js');
  const c = { etat: 'manque', periode: '2026-11' };
  const pc = marquerConnuEtDemande({ id: 'x', nom: 'X', freq: 'mois', collecte: 'pc:free', ou: 'Free (espace abonné)' }, c, 2026, [], 'fci');
  assert.equal(pc.aDemander, undefined); assert.equal(pc.aRetrouver, 'robot du PC (free) : Free (espace abonné)');
  const gh = marquerConnuEtDemande({ id: 'y', nom: 'Y', freq: 'mois', collecte: 'robot:airbnb', ou: 'Airbnb' }, c, 2026, [], 'perso');
  assert.equal(gh.aRetrouver, 'robot des sites (airbnb) : Airbnb');
  const toi = marquerConnuEtDemande({ id: 'z', nom: 'Z', freq: 'mois', collecte: 'toi', ou: 'notaire' }, c, 2026, [], 'fci');
  assert.equal(toi.aDemander, true, '« toi » inchangé');
  const cal = JSON.parse(fs.readFileSync(new URL('../config/calendrier.json', import.meta.url), 'utf8'));
  assert.match(cal.quiFait.taches.papiers.parCollecte.pc.preuve, /^pc\//, 'l’agenda cite le robot du PC, pas robots/sites.mjs');
});

test('D191 : une case « absent » qui ne sert que pour des années passées n’est plus un trou ; l’année en cours ou future en reste un', () => {
  const m = { sites: [{ id: 'free', nom: 'Free (box)' }], robotsGithub: [] };
  const c = (parAn) => auditCollecte(casesDe({ docs: [{ id: 'b', nom: 'Box', collecte: 'toi', ou: 'Free (espace abonné)', absent: true, parAn }] }, 'f'), { ...m, an: 2030 })[0];
  assert.equal(c({ 2029: { absent: false } }).etat, 'ok');
  assert.match(c({ 2029: { absent: false } }).pourquoi, /années closes/);
  assert.equal(c({ 2030: { absent: false } }).etat, 'trou');
  assert.equal(c({ 2029: { absent: false }, 2031: { absent: false } }).etat, 'trou');
  assert.equal(auditCollecte(casesDe({ docs: [{ id: 'b', nom: 'Box', collecte: 'toi', ou: 'Free', parAn: { 2029: { absent: false } } }] }, 'f'), { ...m, an: 2030 })[0].etat, 'trou', 'sans « absent » : la case sert chaque année');
});
