// D281 (15/12/2026) : attestation des intérêts du prêt BRED prise dans le mail de la conseillère. Forme réelle du PDF du 17/11/2026.
import test from 'node:test';
import assert from 'node:assert/strict';
const { destination, nomFichier, domaineConnu } = await import('../api/_lmnp_mails.js');
const { LMNP } = await import('../api/_config.js');
const { dateDuNom, periodeDuDocument } = await import('../api/_lmnp_dates.js');

const mail = (de = 'conseillere@bred.fr') => ({ subject: 'BRED Banque Privée', receivedDateTime: '2027-02-10T10:53:00Z', from: { emailAddress: { address: de, name: 'Conseillère' } } });
const PDF = 'Compte n° : 000.00.0000\nDossier n° : 0006146137\nNous soussignés BRED Banque Populaire, attestons qu\'il a bien été versé :\nAu titre des intérêts du prêt en référence et pour la période de janvier 2026 à décembre 2026 ;';
const PJ = { nom: 'ATTESTATION MR X.pdf' };

const BIEN = /** @type {any} */ (LMNP.biens.find((b) => (b.docs || []).some((d) => d.id === 'pret' && /^BRED/.test(d.ou || ''))));

test('D281 : attestation BRED rangée au bon bien et reconnue par la case du prêt', () => {
  const d = /** @type {any} */ (destination(mail(), 'Demande : intérêts de janvier 2025 à décembre 2025', PJ.nom, PDF));
  assert.equal(d.bien, BIEN.nomCourt);
  const nom = nomFichier(mail(), d, PJ);
  assert.equal(nom, `2027-02-10 - BRED attestation intérêts prêt 2026 (ATTESTATION MR X) - ${BIEN.nomCourt}.pdf`);
  const doc = BIEN.docs.find((x) => x.id === 'pret');
  assert.equal(doc.collecte, 'mail');
  assert.match(nom, doc.mots);
  assert.match(d.dossier, /LMNP26\//, 'année écrite dans le PDF, pas celle du mail');
  const t = /** @type {any} */ (periodeDuDocument(nom, dateDuNom(nom), doc, 'nom'));
  assert.equal(t.annee, 2026);
  const sans = /** @type {any} */ (destination(mail(), '', '', PDF.replace(/janvier 2026 à décembre 2026/, 'la période')));
  assert.equal(sans.bien, null); assert.match(sans.dossier, /Justificatifs à classer$/);
});

test('D281 : autre prêt BRED, simple citation du numéro ou autre expéditeur : jamais pris pour l\'attestation', () => {
  assert.equal(destination(mail(), PDF, PJ.nom, PDF.replace('0006146137', '0006637961')), null);
  assert.equal(destination(mail(), 'Prêt 06146137 - attestation des intérêts payés en 2025 : demande transmise', ''), null);
  assert.equal(destination(mail('x@bred.fr.exemple.test'), PDF, PJ.nom, PDF), null);
  assert.equal(domaineConnu('bred.fr'), true, 'indésirables : domaine connu');
  // mail BRED qui parle du LMNP : tri habituel gardé
  const l = /** @type {any} */ (destination({ ...mail(), subject: 'Documents LMNP' }, 'bonjour', 'x.pdf'));
  assert.equal(l.regle.type, 'Document LMNP');
});

const { GESTION } = /** @type {any} */ (await import('../api/_config.js'));
const { rangementBanque, copiesAussi, texteBrouille, releveDejaLa } = await import('../pc/ranger-banques.mjs');
const { connecterBunq } = await import('../pc/connexion-bunq.mjs');
const fs = await import('node:fs');
const SITES = JSON.parse(fs.readFileSync(new URL('../pc/sites-factures.json', import.meta.url), 'utf8')).sites;
const fci = (id) => GESTION.societes.fci.groupes.find((g) => g.id === 'banque').docs.find((d) => d.id === id);

test('D281 : FCI : relevés pris par le robot du PC, reconnus sous le nom donné au rangement', () => {
  for (const id of ['releve', 'portefeuille', 'especes', 'comptetitres']) assert.equal(fci(id).collecte, 'pc:cragr', id);
  assert.match('2026-07 - Releve CA Compte courant - FCI.pdf', fci('releve').mots);
  for (const n of ['2025-04-22 - CA - Releve de frais sur instruments financiers - 2024 - FCI.pdf', '2026-09 - Releve CA Compte excedent pro - FCI.pdf', '2026-08-11 - CA CCOU 1096 - E-Releves de factures - FCI.pdf', '2026-12 - Releve de factures CA - FCI.pdf', '2026-10-31 - CA ESPE INTEG 7688 - Releve n007 - FCI.pdf', '2026-01-13 - Releve DAT CA - FCI.pdf', '2026-07 - Releve CA Especes titres - FCI.pdf']) assert.doesNotMatch(n, fci('releve').mots);
  assert.doesNotMatch('2026-12-31 - CA - Releve frais comptes titres - FCI.pdf', fci('portefeuille').mots);
  assert.match('2026-07 - Releve CA Especes titres - FCI.pdf', fci('especes').mots);
  const range = (n) => /** @type {any} */ (rangementBanque(n, SITES)).nom;
  const dec = range('cragr - 2024-01-31 E-Relevés comptes TITRES (29-12-2023) - TITR 12345678901 SARL X (1).pdf');
  const juin = range('cragr - 2026-07-17 E-Relevés comptes TITRES (30-06-2026) - TITR 12345678901 SARL X (2).pdf');
  assert.match(dec, fci('comptetitres').mots); assert.match(juin, fci('comptetitres').mots);
  assert.match(dec, fci('portefeuille').mots, 'situation de fin décembre = portefeuille au 31 décembre');
  assert.doesNotMatch(juin, fci('portefeuille').mots, 'un trimestre de juin n\'est pas le portefeuille de fin d\'année');
  assert.doesNotMatch(dec, fci('releve').mots);
  const t = /** @type {any} */ (periodeDuDocument(juin, dateDuNom(juin), fci('comptetitres'), 'nom'));
  assert.deepEqual([t.annee, t.trimestre], [2026, 2]);
});

test('D281 : bunq : page du selfie = code demandé à Franck, rien saisi ni cliqué', async () => {
  const actes = /** @type {string[]} */ ([]);
  const rien = (visible) => ({ first: () => rien(visible), isVisible: async () => visible, count: async () => 0, click: async () => { throw new Error('absent'); }, fill: async () => { actes.push('saisie'); } });
  const page = /** @type {any} */ ({ goto: async () => {}, waitForTimeout: async () => {}, url: () => 'https://web.bunq.com/', getByRole: () => rien(false), getByText: (re) => rien(re.test('Vérifier mon identité')), locator: () => rien(false) });
  const compte = { identifiant: 'x', motDePasse: 'x' };
  const r = await connecterBunq(page, { connexion: 'https://web.bunq.com/' }, Date.now() + 1000, compte, { refuserCookies: async () => {}, permis: () => true });
  assert.equal(r.resultat, 'code'); assert.match(r.mode, /selfie/); assert.deepEqual(actes, []);
});

test('D281 : papier de banque copié aussi chez le bien, d\'après son texte ; date ou année pas lue = pas de copie', () => {
  const regles = [{ site: 'lcl', si: ['interets sur pret', 'AB12'], date: ['le (?<j>\\d{2})/(?<m>\\d{2})/(?<a>20\\d\\d)'], annee: 'au 31/12/(?<a>20\\d\\d)', dossier: 'L{ANNEE2}/B', nom: '{AAAA}-{MM} - Intérêts {ANNEE}' }];
  const t = 'Le 30/03/2026 Intérêts sur Prêt(s) au 31/12/2025 Prêt n° AB12';
  assert.deepEqual(copiesAussi(regles, 'lcl', t), [{ dossier: 'L25/B', nom: '2026-03 - Intérêts 2025.pdf' }]);
  assert.deepEqual(copiesAussi(regles, 'bred', t), []);
  assert.deepEqual(copiesAussi(regles, 'lcl', t.replace('AB12', 'ZZ')), []);
  assert.deepEqual(copiesAussi(regles, 'lcl', t.replace('31/12/2025', 'x')), []);
  assert.deepEqual(copiesAussi(undefined, 'lcl', t), []);
  assert.equal(texteBrouille('\uFFFD[.<(+!&'.repeat(20)), true); assert.equal(texteBrouille('Relevé de compte 12 345,67 '.repeat(10)), false);
});

test('D281 : relevé de compte du même mois déjà rangé : jamais un « (2) » ; factures et arrivées à la main : règle d\'avant', () => {
  const releve = { si: ['fci', 'releve de comptes'] }, frais = { si: ['releve de factures'] };
  assert.equal(releveDejaLa(releve, { site: 'cragr' }, true), true);
  assert.equal(releveDejaLa(releve, { site: 'cragr' }, false), false);
  assert.equal(releveDejaLa(frais, { site: 'cragr' }, true), false);
  assert.equal(releveDejaLa(releve, null, true), false);
});
