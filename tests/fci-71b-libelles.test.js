// Lot FCI-71b (étape 71, 24/12/2026) : libellé d'un compte absent du FEC de N-1, lu au grand livre de l'exercice rangé, ou, pour un
// compte créé par la configuration seulement, libellé du plan comptable général d'une liste fermée de config. Un test au moins par cas et
// par panne de docs/lancements/LOT-FCI-71b.json. Comptes, libellés, montants et dates inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { formeFec } from '../compta/preuves/forme-fec.js';
import { glPourForme } from '../api/_compta_fec_forme.js';

const req = createRequire(import.meta.url), JE = req('../config/journal-entites.json');
const AN = 2031, SIREN = '000000000';
const COMMUNS = { OD: 'Opérations diverses' };
const CFG = { attente: '471000', virement_interne: '580000', journaux: { b: { code: 'BQ1', lib: 'Banque ZORGLUB' } }, ouverture: { code: 'AN', lib: 'A-nouveaux' }, correspondance: { 411000: '411' }, alternatives: {}, reprise: {} };
const L = (compte, m) => ({ compte, aux: null, debit: m > 0 ? m : 0, credit: m < 0 ? -m : 0, statut: 'prouve' });
const E = (n, lignes) => ({ journal: 'BQ1', num: `BQ1-${String(n).padStart(4, '0')}`, date: `${AN}-02-0${n}`, piece: `P${n}`, lib: 'ZORGLUB', source: 's', origine: 'banque', lignes });
const AN_E = { journal: 'AN', num: 'AN-0001', date: `${AN}-01-01`, piece: 'AN', lib: 'À-nouveaux', source: 's', origine: 'ouverture', lignes: [L('512100', 5000), L('101000', -5000)] };
const FA = (compte, lib) => ({ journal_fec: 'BQ', date: `${AN - 1}-05-05`, compte_fec: compte, reference: null, libelle_imprime: 'x', champs: { ecriture_num: '1', debit: 0, credit: 0, compte_lib: lib } });
const AVANT = [FA('512100', 'Banque'), FA('101000', 'Capital'), FA('627500', 'Frais')];
const PCG = { _source: 'inventé', comptes: { 471000: 'Comptes d\'attente', 580000: 'Virements internes' } };
const f = (lignes, o = {}) => formeFec({ an: AN, journal: { ecritures: [AN_E, E(1, lignes)] }, cfg: CFG, communs: COMMUNS, fecAvant: AVANT, siren: SIREN, libellesPcg: PCG, ...o });
const GL = (totaux) => ({ totaux });

test('cas 1 : compte absent du FEC N-1, libellé au grand livre de l\'exercice : pris, dit « libelle-gl-n »', () => {
  const r = f([L('467000', 100), L('512100', -100)], { gl: GL({ 467000: { lib: 'DEBITEURS DIVERS' } }) });
  assert.equal(r.erreurs['compte-sans-libelle'], undefined); assert.equal(r.dits['libelle-gl-n'], 1);
});

test('cas 2 : compte d\'attente créé par la config, absent du FEC N-1 et du grand livre : libellé PCG, dit « libelle-pcg »', () => {
  const r = f([L('471000', 100), L('512100', -100)], { gl: GL({}) });
  assert.equal(r.erreurs['compte-sans-libelle'], undefined); assert.equal(r.dits['libelle-pcg'], 1);
  assert.equal(JE.libelles_pcg.comptes['471000'], 'Comptes d\'attente');
  assert.ok(/ANC/.test(JE.libelles_pcg._source));
});

test('cas 3 : compte présent au FEC N-1 : inchangé, le grand livre n\'est pas lu pour lui', () => {
  const r = f([L('627500', 100), L('512100', -100)], { gl: GL({ 627500: { lib: 'AUTRE' } }) });
  assert.deepEqual([r.dits['libelle-gl-n'], r.erreurs['compte-sans-libelle'], r.erreurs['libelle-ambigu']], [undefined, undefined, undefined]);
});

test('cas 4 : compte renuméroté par la config : « libelle-a-verifier », jamais emprunté au grand livre ni au PCG', () => {
  const r = f([L('411000', 100), L('512100', -100)], { gl: GL({ 411000: { lib: 'CLIENTS' } }) });
  assert.equal(r.erreurs['libelle-a-verifier'], 1); assert.equal(r.dits['libelle-gl-n'], undefined);
});

test('cas 5 et 6 : libellé vide au grand livre, ou compte sans aucune source et non créé par la config : « compte-sans-libelle »', () => {
  assert.equal(f([L('467000', 100), L('512100', -100)], { gl: GL({ 467000: { lib: '  ' } }) }).erreurs['compte-sans-libelle'], 1);
  assert.equal(f([L('623800', 100), L('512100', -100)], { gl: GL({}) }).erreurs['compte-sans-libelle'], 1);
});

test('cas 5 bis : compte imprimé deux fois au grand livre (deux libellés possibles) : « libelle-ambigu », jamais l\'un des deux', () => {
  const V = req('../config/lecteurs.json')['gl-entite'];
  const g = glPourForme({ valeur: { version_code: V, totaux: { 467000: { lib: 'B' } }, a_prouver: ['compte 467000 imprimé deux fois'] } });
  assert.deepEqual(g, { totaux: { 467000: { lib: null, double: true } } });
  const r = f([L('467000', 100), L('512100', -100)], { gl: g });
  assert.deepEqual([r.erreurs['libelle-ambigu'], r.erreurs['compte-sans-libelle'], r.dits['libelle-gl-n']], [1, undefined, undefined]);
});

test('cas 7 : compte créé par la config mais présent au grand livre : libellé du grand livre d\'abord', () => {
  const r = f([L('580000', 100), L('512100', -100)], { gl: GL({ 580000: { lib: 'VIREMENTS INTERNES' } }) });
  assert.deepEqual([r.dits['libelle-gl-n'], r.dits['libelle-pcg']], [1, undefined]);
});

test('cas 8 et pannes : grand livre absent, illisible ou sans libellés : aucun libellé emprunté ; glPourForme rend null', () => {
  for (const gl of [null, undefined, {}, { totaux: null }, { totaux: [] }]) {
    const r = f([L('467000', 100), L('512100', -100)], { gl });
    assert.equal(r.erreurs['compte-sans-libelle'], 1, JSON.stringify(gl)); assert.equal(r.dits['libelle-gl-n'], undefined);
  }
  const V = req('../config/lecteurs.json')['gl-entite'];
  assert.equal(glPourForme(null), null); assert.equal(glPourForme({ valeur: { version_code: V, totaux: 'x' } }), null);
  assert.equal(glPourForme({ valeur: { version_code: 'gl-entite-v0', totaux: { 467000: { lib: 'X' } } } }), null, 'autre version du lecteur');
  assert.deepEqual(glPourForme({ valeur: { version_code: V, totaux: { 467000: { lib: 'X', debit: 1 }, 512000: { debit: 2 } } } }), { totaux: { 467000: { lib: 'X' } } });
});

test('cas 9 : liste PCG mal formée : ignorée en entier, erreur « libelles-pcg-illisibles »', () => {
  for (const p of [[], { comptes: { 471000: 5 } }, { comptes: null }, 'x']) {
    const r = f([L('471000', 100), L('512100', -100)], { gl: GL({}), libellesPcg: p });
    assert.equal(r.erreurs['libelles-pcg-illisibles'], 1, JSON.stringify(p)); assert.equal(r.erreurs['compte-sans-libelle'], 1);
  }
});

test('cas 10 : sans grand livre ni liste PCG (location meublée) : comportement d\'avant', () => {
  const r = formeFec({ an: AN, journal: { ecritures: [AN_E, E(1, [L('471000', 100), L('512100', -100)])] }, cfg: CFG, communs: COMMUNS, fecAvant: AVANT, siren: SIREN });
  assert.equal(r.erreurs['compte-sans-libelle'], 1); assert.equal(r.erreurs['libelles-pcg-illisibles'], undefined);
});

test('rangement : grand livre de l\'exercice lu par clé, sources.gl rempli ; absent = null et comportement d\'avant', async () => {
  const { rangerFormeFec, CLE_FORME } = await import('../api/_compta_fec_forme.js');
  const { creerFaits, stockageMemoire, cleJeu, cleFin } = await import('../api/_faits.js');
  const { depotMemoire } = await import('../api/_pieces.js');
  const V = req('../config/lecteurs.json')['gl-entite'];
  let tour = 0;
  const jeu = async (faits, mot, an, valeur) => { const cle = cleJeu(mot, an, valeur); await faits.ajouter([[cle, valeur], [cleFin(mot, an, new Date(Date.UTC(2026, 0, 2, 0, 0, tour++))), { jeu: cle, version_code: 'x' }]]); };
  const base = async (gl) => {
    const depot = depotMemoire([]), faits = creerFaits(stockageMemoire()); depot.faits = faits;
    await jeu(faits, 'journal-fci', AN, { ecritures: [AN_E, E(1, [L('467000', 100), L('512100', -100)])] });
    if (gl) await jeu(faits, 'gl-fci', AN, gl);
    return { depot, faits };
  };
  const lancer = async (b) => { await rangerFormeFec(AN, 'FCI', { depot: b.depot, faits: b.faits, porte: async () => {}, maintenant: () => '2032-05-20T01:00:00.000Z', siren: SIREN }); return b.depot.etatLire(CLE_FORME('FCI', AN)); }; // inventé
  const avec = await lancer(await base({ version_code: V, totaux: { 467000: { lib: 'DEBITEURS DIVERS', debit: 1 } }, a_prouver: [] }));
  assert.match(avec.sources.gl, /^jeu:gl-fci:/); assert.equal(avec.forme.dits['libelle-gl-n'], 1);
  assert.doesNotMatch(JSON.stringify(avec.forme), /DEBITEURS|467000/);
  const autre = await lancer(await base({ version_code: 'gl-entite-v0', totaux: { 467000: { lib: 'X' } } }));
  assert.equal(autre.sources.gl, null, 'grand livre d\'une autre version : ignoré, non cité'); assert.equal(autre.forme.dits['libelle-gl-n'], undefined);
  assert.equal(glPourForme({ valeur: { version_code: V, totaux: { 467000: { lib: 'X' } }, a_prouver: 'compte 467000 imprimé deux fois' } }), null, 'a_prouver mal formé');
  const sans = await lancer(await base(null));
  assert.equal(sans.sources.gl, null); assert.equal(sans.forme.dits['libelle-gl-n'], undefined);
  assert.equal(sans.forme.erreurs['compte-sans-libelle'], avec.forme.erreurs['compte-sans-libelle'] + 1); // sans FEC N-1 : seule la ligne 467000 change
});
