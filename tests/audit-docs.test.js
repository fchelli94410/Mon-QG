import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SOCIETES, casesGestion, etatDepuisFichiers, deciderGestion, etatGestion } from '../api/_gestion.js';
const doc = (s, gr, id) => SOCIETES[s].groupes.find((g) => g.id === gr).docs.find((d) => d.id === id);
let n = 0; const f = (...noms) => noms.map((nom) => ({ id: 'id' + (n++) + 'abcd', nom, lien: 'x', dossier: '' }));
const AUJ = '2026-11-20';
const P = '03 - Finances personnelles/31 - Impôts';

test('décision : une lecture OneDrive en échec n’écrase pas les décisions existantes', async () => {
  let ecrit = null; const avant = globalThis.fetch;
  globalThis.fetch = async (u, o) => (o && o.method === 'PUT' ? (ecrit = o.body, { ok: true, status: 200 }) : { ok: false, status: 503 });
  try { await deciderGestion('t', 'fci', 2026, 'doc|banque|releve|2026-10', 'sansobjet').catch(() => {}); } finally { globalThis.fetch = avant; }
  assert.equal(ecrit, null);
});
test('IFU rangé par le robot (nommé à la date de réception) compte pour les revenus de l’année', () => {
  const fic = f('2026-03-10 - IFU (relevé fiscal) revenus 2025 - Boursorama (ifu).pdf');
  assert.equal(casesGestion(doc('perso', 'justificatifs', 'ifu'), fic, 2025, AUJ)[0].etat, 'ok');
});
test('attestation d’intérêts rangée par le robot reconnue', () => {
  assert.ok(doc('perso', 'justificatifs', 'interetslcl').mots.test('2026-02-10 - Attestation intérêts d’emprunt revenus 2025 - LCL (att).pdf'));
});
test('an-1 : la liasse 2024 reçue en mai 2025 ne vaut pas pour l’exercice 2025', () => {
  assert.equal(casesGestion(doc('fci', 'comptes', 'bilan'), f('2025-05-15 - Liasse fiscale - FCI - Fideliance (liasse 2024).pdf'), 2026, AUJ)[0].etat, 'manque');
});
test('relevé FCI au nom réel « 2025 - Relevé n°12 du 31_12_2025 » compte pour décembre', () => {
  assert.equal(casesGestion(doc('fci', 'banque', 'releve'), f('2025 - Relevé n°12 du 31_12_2025 - CCOU 123 - FCI.pdf'), 2025, AUJ)[11].etat, 'ok');
});
test('le relevé annuel des frais ne remplit pas le relevé de janvier', () => {
  assert.equal(casesGestion(doc('fci', 'banque', 'releve'), f('2026-01-31 - Relevé annuel des frais bancaires - FCI.pdf'), 2026, AUJ)[0].etat, 'manque');
});
test('Chelsy : les plaquettes et comptes courants des SCI (dans 223) ne valent pas bilan Chelsy ni le compte courant 3M', () => {
  const C = '02 - Activités Professionnelles/22.Chelsy Invest/223 - Bilans et impôts';
  const fic = ['2025 - Bilan - Les3M.pdf', '2025 - Compte courant Chelsy Invest - Freeriders.pdf'].map((nom, i) => ({ id: 'c' + i + 'abcd', nom, lien: 'x', dossier: C }));
  const e = etatDepuisFichiers(SOCIETES.chelsy, new Map([[C, { fichiers: fic }]]), 2026, AUJ, {});
  const etat = (g, d) => e.groupes.find((x) => x.id === g).docs.find((x) => x.id === d).cases[0].etat;
  assert.equal(etat('comptes', 'bilan'), 'manque');
  assert.equal(etat('sci', 'cc3m'), 'manque');
  assert.equal(etat('sci', 'freeriders'), 'manque');
});
test('Perso : les justificatifs de « Revenus AAAA-1 » ne sont pas « à classer » dans Déclaration', () => {
  const fic = [{ id: 'p1abcd', nom: '2026-03-10 - IFU (relevé fiscal) revenus 2025 - Boursorama (ifu).pdf', lien: 'x', dossier: `${P}/Revenus 2025` }];
  const e = etatDepuisFichiers(SOCIETES.perso, new Map([[`${P}/Revenus 2025`, { fichiers: fic }]]), 2026, AUJ, {});
  assert.deepEqual(e.groupes.find((g) => g.id === 'declaration').aClasser, []);
});
test('FCI : Kbis/statuts de 211 Juridique pas « à classer » dans Comptes annuels', () => {
  const J = '02 - Activités Professionnelles/21.FCI/211 - Juridique';
  const fic = [{ id: 'k1abcd', nom: '2026-01-15 - Extrait Kbis - FCI.pdf', lien: 'x', dossier: J }];
  const e = etatDepuisFichiers(SOCIETES.fci, new Map([[J, { fichiers: fic }]]), 2026, AUJ, {});
  assert.deepEqual(e.groupes.find((g) => g.id === 'comptes').aClasser, []);
});
test('mots : pas de faux positifs évidents', () => {
  const m = (s, g, d) => doc(s, g, d).mots;
  assert.ok(!m('fci', 'frais', 'claude').test('2026-05-12 - Facture plomberie Jean-Claude Dupont - FCI.pdf'));
  assert.ok(!m('fci', 'frais', 'microsoft').test('2026-03-02 - Microsoft Store - Surface Pro - FCI.pdf'));
  assert.ok(!m('fci', 'frais', 'free').test('2026-04-05 - Free Mobile - forfait - FCI.pdf'));
  assert.ok(!m('fci', 'comptes', 'greffe').test('2026-03-01 - Extrait Kbis - Greffe - FCI.pdf'));
  assert.ok(!m('perso', 'declaration', 'decla').test('2026-04-02 - La Poste - Accusé de réception recommandé - Perso.pdf'));
});
test('société hors catalogue (__proto__, constructor) → erreur propre, pas d’exception', async () => {
  for (const s of ['__proto__', 'constructor']) {
    assert.deepEqual(await deciderGestion('t', s, 2026, 'doc|banque|releve|2026-10', 'sansobjet'), { erreur: 'décision illisible' });
    assert.deepEqual(await etatGestion('t', { societe: s, an: 2026 }), { erreur: 'société inconnue' });
  }
});
test('an invalide refusé (Infinity, 2026.5, 1e5)', async () => {
  const avant = globalThis.fetch; let put = 0;
  globalThis.fetch = async (u, o) => (o && o.method === 'PUT' ? (put++, { ok: true, status: 200 }) : { ok: false, status: 404 });
  try { for (const an of ['Infinity', '2026.5', '1e5']) assert.ok((await deciderGestion('t', 'fci', an, 'doc|banque|releve|2026-10', 'sansobjet')).erreur); }
  finally { globalThis.fetch = avant; }
  assert.equal(put, 0);
});
