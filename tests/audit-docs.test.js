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
  assert.equal(casesGestion(doc('fci', 'comptes', 'bilan'), f('2025-05-15 - Liasse fiscale - FCI - Fideliance (liasse 2024).pdf'), 2025, AUJ)[0].etat, 'manque');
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
  const e = etatDepuisFichiers(SOCIETES.chelsy, new Map([[C, { fichiers: fic }]]), 2025, AUJ, {});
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

// ---------- Tests ajoutés avec les corrections (20/11) ----------
import { decisionGestionValide, anneeRevenus } from '../api/_gestion.js';
import { deciderDoc, deciderPointage, cases, dateDuNom, BIENS } from '../api/_lmnp.js';

test('lecture en échec (JSON illisible) : rien n’est écrit, ni pour Gestion ni pour LMNP ; fichier absent (404) : départ à vide', async () => {
  const avant = globalThis.fetch; let puts = [];
  globalThis.fetch = async (u, o) => (o && o.method === 'PUT' ? (puts.push(o.body), { ok: true, status: 200 }) : { ok: true, status: 200, json: async () => { throw new SyntaxError('bad json'); } });
  try {
    await assert.rejects(deciderGestion('t', 'fci', 2026, 'doc|banque|releve|2026-10', 'sansobjet'), /rien n'est enregistré/);
    await assert.rejects(deciderDoc('t', 2026, 'doc|lehavre|elec|2026-10', 'sansobjet'), /rien n'est enregistré/);
    await assert.rejects(deciderPointage('t', 2026, 'BRED|2026-05-02|12,00', 'perso'), /rien n'est enregistré/);
    assert.equal(puts.length, 0);
    globalThis.fetch = async (u, o) => (o && o.method === 'PUT' ? (puts.push(o.body), { ok: true, status: 200 }) : { ok: false, status: 404 });
    assert.deepEqual(await deciderGestion('t', 'fci', 2026, 'doc|banque|releve|2026-10', 'sansobjet'), { ok: true });
    assert.deepEqual(JSON.parse(puts[0]), { 'doc|banque|releve|2026-10': 'sansobjet' });
    // LMNP sans année : refusé
    assert.ok((await deciderDoc('t', undefined, 'doc|lehavre|elec|2026-10', 'sansobjet')).erreur);
    assert.ok((await deciderPointage('t', '', 'BRED|2026-05-02|12,00', 'perso')).erreur);
    assert.equal(puts.length, 1);
  } finally { globalThis.fetch = avant; }
});

test('apres : date de réception, « revenus N », année seule', () => {
  const ifu = doc('perso', 'justificatifs', 'ifu');
  // reçu en mars 2026 sans « revenus » : revenus 2025, pas 2026
  const sans = f('2026-03-02 - IFU Boursorama.pdf');
  assert.equal(casesGestion(ifu, sans, 2025, AUJ)[0].etat, 'ok');
  assert.equal(casesGestion(ifu, sans, 2026, AUJ)[0].etat, 'a_venir');
  // « revenus 2025 » reçu en retard (septembre 2026) : revenus 2025 quand même
  assert.equal(casesGestion(ifu, f('2026-09-01 - IFU (relevé fiscal) revenus 2025 - X.pdf'), 2025, AUJ)[0].etat, 'ok');
  assert.equal(anneeRevenus({ nom: '2025 - IFU - Crédit Agricole.pdf' }, 3), 2025);
  assert.equal(anneeRevenus({ nom: '2025-12-20 - IFU.pdf' }, 3), 2025);
  // l'attestation d'intérêts rangée par le robot compte pour les revenus 2025
  assert.equal(casesGestion(doc('perso', 'justificatifs', 'interetslcl'), f('2026-02-10 - Attestation intérêts d’emprunt revenus 2025 - LCL (att).pdf'), 2025, AUJ)[0].etat, 'ok');
});

test('an-1 : liasse reçue en retard dans l’année ; « 2026 - Bilan » = exercice 2026 ; « 2025 - Bilan arrêté du 31_12_2025 » = exercice 2025', () => {
  const bilan = doc('fci', 'comptes', 'bilan');
  assert.equal(casesGestion(bilan, f('2026-09-10 - Liasse fiscale - FCI - Fideliance (liasse 2025).pdf'), 2025, AUJ)[0].etat, 'ok');
  assert.equal(casesGestion(bilan, f('2026 - Bilan - FCI.pdf'), 2025, '2027-01-15')[0].etat, 'manque');
  assert.equal(casesGestion(bilan, f('2025 - Bilan arrêté du 31_12_2025 - FCI.pdf'), 2025, AUJ)[0].etat, 'ok');
  // même règle pour la liasse LMNP
  const liasse = BIENS.flatMap((b) => b.docs).find((d) => d.id === 'liasse');
  assert.equal(cases(liasse, f('2025-05-15 - Liasse 2024.pdf'), 2025, AUJ)[0].etat, 'manque');
});

test('dates « du JJ_MM_AAAA », « du JJ/MM/AAAA », « daté du JJ mois »', () => {
  assert.equal(dateDuNom('2025 - Relevé n°12 du 31_12_2025 - CCOU 123 - FCI.pdf').mois, 12);
  assert.equal(dateDuNom('2025 - Relevé du 30/06/2025 - FCI.pdf').mois, 6);
  assert.equal(dateDuNom('2025 - Relevé daté du 31 mars - FCI.pdf').mois, 3);
  assert.equal(dateDuNom('2026-05-03 - X.pdf').mois, 5);
  assert.equal(dateDuNom('2025 - Bilan.pdf').mois, null);
});

test('mots : autres faux positifs et vrais noms', () => {
  const m = (s, g, d) => doc(s, g, d).mots;
  assert.ok(!m('perso', 'declaration', 'avis').test("2025 - Ag2r - 144 Rue Du Marechal Leclerc - Avis d'imposition - Perso.pdf"));
  assert.ok(m('perso', 'declaration', 'avis').test('2026 - Avis impot 2026 sur revenus 2025.pdf'));
  assert.ok(m('perso', 'declaration', 'decla').test('2026-05-20 - Accusé de réception de la déclaration de revenus - Perso.pdf'));
  assert.ok(!m('chelsy', 'comptes', 'droits').test("2026-02 - Certificat d'enregistrement marque INPI - Chelsy Invest.pdf"));
  assert.ok(m('chelsy', 'comptes', 'droits').test("2025-07-01 - Droits d'enregistrement - Chelsy Invest.pdf"));
  assert.ok(!m('chelsy', 'sci', 'les3m').test('2025-06 - Les3M - ménage parties communes.pdf'));
  // 04/12 (audit M15) : un PV ou une convocation d'AG n'est pas le bilan des 3M (\bag\b retiré)
  assert.ok(!m('chelsy', 'sci', 'les3m').test('2026-06-30 - Les3M - PV AG 2025.pdf'));
  assert.ok(m('chelsy', 'sci', 'les3m').test('2026-06-30 - Les3M - Plaquette 2025.pdf'));
  assert.ok(!m('chelsy', 'sci', 'freeriders').test('2025-10-01 - Appel de fonds - Freeriders.pdf'));
  assert.ok(m('chelsy', 'sci', 'freeriders').test('2025 - Bilan - Freeriders.pdf'));
  assert.ok(m('fci', 'frais', 'claude').test('2026-11-14 - Anthropic (abonnement Claude) - 21,60 EUR - FCI.pdf'));
  assert.ok(m('fci', 'frais', 'free').test('2026-04-05 - Free - facture box - FCI.pdf'));
  assert.ok(m('fci', 'comptes', 'greffe').test('2026-07-10 - Certificat de dépôt des comptes - Greffe - FCI.pdf'));
});

test('taxe foncière : « Taxe foncière » suffit dans le dossier de Montévrain', () => {
  const D = '01 - Immobilier/11.LMNP/114-Montévrain - Studio FM/5 - Commun studio + F2/3 - Taxe foncière et assurance';
  const tf = doc('perso', 'justificatifs', 'tfmontevrain');
  const fic = [{ id: 'tf1abcd', nom: '2026-09-15 - Avis de taxe foncière 2026 - Perso.pdf', lien: 'x', dossier: D }];
  assert.equal(casesGestion(tf, fic, 2026, AUJ)[0].etat, 'ok');
  assert.equal(casesGestion(tf, [{ ...fic[0], dossier: '03 - Finances personnelles/31 - Impôts/Revenus 2026' }], 2026, AUJ)[0].etat, 'a_venir');
});

test('factures du mois : un Navigo seul ne suffit pas', () => {
  const D = '02 - Activités Professionnelles/21.FCI/214 - Factures fournisseurs et frais/FRAIS 2026';
  const fic = [{ id: 'n1abcd', nom: "2026-10-03 - Navigo - justificatif d'achat - FCI.eml", lien: 'x', dossier: D + '/1026' }];
  const e = etatDepuisFichiers(SOCIETES.fci, new Map([[D, { fichiers: fic }]]), 2026, AUJ, {});
  const fr = e.groupes.find((g) => g.id === 'frais');
  assert.equal(fr.docs.find((d) => d.id === 'navigo').cases[9].etat, 'ok');
  assert.equal(fr.docs.find((d) => d.id === 'note').cases[9].etat, 'manque');
});

test('Chelsy : factures Fideliance lues dans 224 sans y chercher de fichiers « à classer »', () => {
  const F = '02 - Activités Professionnelles/22.Chelsy Invest/224 - Factures et frais';
  const fic = [{ id: 'fa1abcd', nom: '2026-03-09 - Facture Fideliance 00401221 - Chelsy Invest.pdf', lien: 'x', dossier: F }, { id: 'fa2abcd', nom: '2026-04-01 - Facture plombier - Chelsy Invest.pdf', lien: 'x', dossier: F }];
  const e = etatDepuisFichiers(SOCIETES.chelsy, new Map([[F, { fichiers: fic }]]), 2025, AUJ, {});
  const c = e.groupes.find((g) => g.id === 'comptes');
  assert.equal(c.docs.find((d) => d.id === 'fideliance').cases[0].etat, 'ok');
  assert.deepEqual(c.aClasser, []);
});

test('classement « C’est quel document ? » vers un document d’un autre groupe', async () => {
  const B = '02 - Activités Professionnelles/21.FCI/215 - Banque';
  const fic = [{ id: 'X1abcd', nom: '2026-05-10 - Document divers - FCI.pdf', lien: 'x', dossier: B }];
  const lus = new Map([[B, { fichiers: fic }]]);
  const sans = etatDepuisFichiers(SOCIETES.fci, lus, 2026, AUJ, {});
  assert.equal(sans.groupes.find((g) => g.id === 'banque').aClasser.length, 1);
  const avec = etatDepuisFichiers(SOCIETES.fci, lus, 2026, AUJ, { 'fic|X1abcd': 'comptes|bilan' });
  // 26/11 : un bilan reçu en 2026 compte pour l'exercice 2025 (vue 2025)
  const avec25 = etatDepuisFichiers(SOCIETES.fci, lus, 2025, AUJ, { 'fic|X1abcd': 'comptes|bilan' });
  assert.equal(avec25.groupes.find((g) => g.id === 'comptes').docs.find((d) => d.id === 'bilan').cases[0].etat, 'ok');
  assert.equal(avec.groupes.find((g) => g.id === 'banque').aClasser.length, 0);
  // validation : groupe et document existants, dans la bonne société
  assert.ok(decisionGestionValide('fic|X1abcd', 'comptes|bilan', SOCIETES.fci));
  assert.ok(!decisionGestionValide('fic|X1abcd', 'sci|cc3m', SOCIETES.fci));
  assert.ok(!decisionGestionValide('fic|X1abcd', 'zz|yy'));
  assert.ok(!decisionGestionValide('doc|zz|yy|2026-10', 'sansobjet'));
  assert.ok(!decisionGestionValide('doc|sci|cc3m|2026', 'sansobjet', SOCIETES.fci));
  assert.ok(decisionGestionValide('fic|X1abcd', 'ignore', SOCIETES.fci));
  // et deciderGestion l'enregistre
  const avant = globalThis.fetch; let ecrit = null;
  globalThis.fetch = async (u, o) => (o && o.method === 'PUT' ? (ecrit = JSON.parse(o.body), { ok: true, status: 200 }) : { ok: false, status: 404 });
  try {
    assert.deepEqual(await deciderGestion('t', 'fci', 2026, 'fic|X1abcd', 'comptes|bilan'), { ok: true });
    assert.deepEqual(await deciderGestion('t', 'fci', 2026, 'fic|X1abcd', 'sci|cc3m'), { erreur: 'décision illisible' });
  } finally { globalThis.fetch = avant; }
  assert.deepEqual(ecrit, { 'fic|X1abcd': 'comptes|bilan' });
});

test('société « toString » et année hors bornes', async () => {
  assert.deepEqual(await etatGestion('t', { societe: 'toString', an: 2026 }), { erreur: 'société inconnue' });
  assert.deepEqual(await etatGestion('t', { societe: 'fci', an: '1999' }), { erreur: 'année illisible' });
  assert.deepEqual(await deciderGestion('t', 'fci', 2101, 'doc|banque|releve|2026-10', 'sansobjet'), { erreur: 'année illisible' });
});
