// Lot fec-libelles-lmnp-4 (étape 71, partie 2025) : libellés des comptes du FEC N-1 de la location meublée lus dans un jeu à part
// « fec-libelles », compte non_rattache repris, PCG d'abord pour attente et virement interne ; sociétés inchangées (test figé).
// Un test au moins par cas de docs/lancements/LOT-fec-libelles-lmnp-4.json. Libellés, montants, fichiers et SIREN inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { libellesDuFec, libellesLisibles, VERSION_FEC_LIBELLES, VERSION_FEC } from '../compta/faits/fec.js';
import { rangerFec } from '../api/_compta_faits_fec.js';
import { formeFec, VERSION_FORME_FEC } from '../compta/preuves/forme-fec.js';
import { CLE_FORME, rangerFormeFec, cfgFormeLmnp, VERSION_BRANCHE_LMNP } from '../api/_compta_fec_forme.js';
import { CLES } from '../api/_compta_journal_lmnp.js';
import { dejaOuLibelles } from '../compta/preuves/intermediaires.mjs';
import { creerFaits, stockageMemoire, cleFait, cleDoc, cleJeu, cleFin } from '../api/_faits.js';
import { depotMemoire } from '../api/_pieces.js';

const req = createRequire(import.meta.url), JE = req('../config/journal-entites.json'), LM = JE.lmnp, PCG = JE.libelles_pcg, COMMUNS = JE.journaux_communs;
const AN = 2031, SIREN = '000000000', MAJ = '2032-05-20T01:00:00.000Z'; // inventé

// ---- FEC inventé (texte) ----
const TETE = 'JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise';
const lg = (num, cpt, lib, d, c, an = AN - 1) => ['OD', 'Divers', num, `${an}0115`, cpt, lib, '', '', 'P' + num, `${an}0115`, 'x', d, c, '', '', `${an}0115`, '', ''].join('\t');
const fec = (lignes) => Buffer.from([TETE, ...lignes].join('\n'), 'latin1');
const OCT = fec([lg('1', '606300', 'Achats Zorg', '12,34', ''), lg('1', '108000', ' Exploitant Zorg ', '', '12,34'), lg('2', '606300', '', '1,00', ''), lg('2', '108000', 'Exploitant Zorg', '', '1,00')]);
const FICHIER = { id: 'ID1', nom: 'fec-zorg.txt', modifie: '2031-01-02T10:00:00Z' };
const docDe = (o) => cleDoc(createHash('sha256').update(o).digest('hex'), VERSION_FEC);

function robot(o = {}) {
  const faits = o.faits || creerFaits(stockageMemoire());
  const etat = { telecharges: 0, f: { ...FICHIER }, octets: o.octets || OCT };
  const d = { faits, choisir: async () => etat.f, telecharger: async () => { etat.telecharges++; return etat.octets; }, maintenant: new Date('2026-02-01T00:00:00Z'), cabinet: null };
  return { faits, etat, d, ranger: (plus = {}) => rangerFec('jeton', AN - 1, { ...d, ...plus }) };
}

test('version : forme-fec-11, forme-lmnp-2, lecteur fec-libelles-v1', () => {
  assert.equal(VERSION_FORME_FEC, 'forme-fec-11'); assert.equal(VERSION_BRANCHE_LMNP, 'forme-lmnp-2'); assert.equal(VERSION_FEC_LIBELLES, 'fec-libelles-v1');
});

test('Même compte avec un CompteLib vide sur certaines lignes et rempli sur d\'autres, ou rempli avec des espaces de bord différents', () => {
  const l = libellesDuFec(OCT);
  assert.deepEqual(l, { libelles: { 108000: 'Exploitant Zorg', 606300: 'Achats Zorg' }, sans_libelle: 0 });
});

test('Même compte avec deux CompteLib différents dans le FEC', () => {
  const l = libellesDuFec(fec([lg('1', '606300', 'Achats A', '1', ''), lg('1', '606300', 'Achats B', '', '1')]));
  assert.equal(l.libelles['606300'], null);
  const r = formeFec({ an: AN, journal: { ecritures: [E('OD', 1, '606300')] }, cfg: cfgFormeLmnp(LM, AN), communs: COMMUNS, fecAvant: [], siren: SIREN, libellesPcg: PCG, libellesAvant: l.libelles });
  assert.equal(r.erreurs['libelle-ambigu'], 1);
});

test('Compte sans CompteLib (colonne vide) ou colonne CompteLib absente', () => {
  assert.deepEqual(libellesDuFec(fec([lg('1', '606300', '', '1', ''), lg('1', '108000', 'Exploitant Zorg', '', '1')])), { libelles: { 108000: 'Exploitant Zorg' }, sans_libelle: 1 });
  const sansCol = Buffer.from([TETE.replace('\tCompteLib', ''), ['OD', 'Divers', '1', '20300115', '606300', '', '', 'P1', '20300115', 'x', '1', '', '', '', '20300115', '', ''].join('\t')].join('\n'));
  assert.deepEqual(libellesDuFec(sansCol), { libelles: {}, sans_libelle: 1 });
  assert.throws(() => libellesDuFec(Buffer.from('a\tb\n1\t2\n')), /en-têtes/);
});

test('FEC LMNP N-1 déjà rangé en fec-v1, aucun jeu fec-libelles : passage op=fecfaits', async () => {
  const b = robot();
  // jeu fec rangé par l'ancien code : on retire le jeu fec-libelles et sa fin en rangeant d'abord avec un robot qui ne les écrit pas
  const r0 = await b.ranger(); assert.equal(r0.libelles, 'range');
  const nu = robot(); // base neuve : jeu fec seul, comme en base aujourd'hui
  const seulFec = [...(await b.faits.lire([docDe(OCT)]))];
  const actifFec = await b.faits.jeuActif('fec', AN - 1);
  const lignes = (await b.faits.faitsDuDoc('fec', docDe(OCT), { max: 100 }));
  await nu.faits.ajouter([...seulFec, ...lignes, [actifFec.cle, actifFec.valeur], [cleFin('fec', AN - 1, new Date('2026-01-03T00:00:00Z')), { jeu: actifFec.cle, version_code: VERSION_FEC }]]);
  const avantFaits = JSON.stringify(await nu.faits.faitsDuDoc('fec', docDe(OCT), { max: 100 }));
  const r = await nu.ranger();
  assert.equal(r.ok, true); assert.equal(r.deja, true); assert.equal(r.libelles, 'range'); assert.equal(r.telecharge, true); assert.equal(nu.etat.telecharges, 1); assert.equal(r.ecrites, 2);
  const jl = await nu.faits.jeuActif('fec-libelles', AN - 1);
  assert.equal(jl.valeur.doc, docDe(OCT)); assert.deepEqual(jl.valeur.libelles, { 108000: 'Exploitant Zorg', 606300: 'Achats Zorg' });
  assert.equal((await nu.faits.jeuActif('fec', AN - 1)).cle, actifFec.cle);
  assert.equal(JSON.stringify(await nu.faits.faitsDuDoc('fec', docDe(OCT), { max: 100 })), avantFaits);
  assert.match(dejaOuLibelles(r), /déjà rangé, libellés rangés/);
});

test('Passage suivant, même fichier', async () => {
  const b = robot(); await b.ranger(); b.etat.telecharges = 0;
  const r = await b.ranger({ maintenant: new Date('2026-02-02T00:00:00Z') });
  assert.deepEqual([r.deja, r.telecharge, r.ecrites, r.libelles, b.etat.telecharges], [true, false, 0, 'deja', 0]);
  assert.equal(dejaOuLibelles(r), 'déjà rangé, rien relu');
});

test('Fichier re-déposé (autre date de modification) ou autre version du lecteur', async () => {
  const b = robot(); const r1 = await b.ranger(); assert.equal(r1.ecrites, 9); // doc + 4 faits + jeu fec + jeu libellés + 2 fins
  b.etat.telecharges = 0; b.etat.f = { ...FICHIER, modifie: '2031-01-05T10:00:00Z' };
  const r = await b.ranger({ maintenant: new Date('2026-02-03T00:00:00Z') });
  assert.equal(b.etat.telecharges, 1); assert.equal(r.deja, false); assert.equal(r.libelles, 'range');
  assert.equal((await b.faits.jeuActif('fec-libelles', AN - 1)).valeur.fichier.modifie, '2031-01-05T10:00:00Z'); // date du fichier inventée
  assert.equal((await b.faits.jeuActif('fec', AN - 1)).valeur.fichier.modifie, '2031-01-05T10:00:00Z');
});

test('Octets téléchargés dont le doc fec-v1 recalculé diffère du doc du jeu fec actif', async () => {
  const b = robot(); await b.ranger();
  const nu = robot({ octets: fec([lg('9', '606300', 'Autre', '1', ''), lg('9', '108000', 'Autre', '', '1')]) });
  const a = await b.faits.jeuActif('fec', AN - 1);
  await nu.faits.ajouter([[a.cle, a.valeur], [cleFin('fec', AN - 1, new Date('2026-01-03T00:00:00Z')), { jeu: a.cle, version_code: VERSION_FEC }]]);
  const r = await nu.ranger();
  assert.deepEqual([r.ok, r.deja, r.libelles, r.ecrites], [true, true, 'contenu-different', 0]);
  assert.equal(await nu.faits.jeuActif('fec-libelles', AN - 1), null);
  assert.equal((await nu.faits.jeuActif('fec', AN - 1)).cle, a.cle);
  assert.match(dejaOuLibelles(r), /libellés non rangés \(contenu différent\)/);
});

test('Doc fec-v1 recalculé différent : passages suivants', async () => {
  const b = robot(); await b.ranger();
  const nu = robot({ octets: fec([lg('9', '606300', 'Autre', '1', ''), lg('9', '108000', 'Autre', '', '1')]) });
  const a = await b.faits.jeuActif('fec', AN - 1);
  await nu.faits.ajouter([[a.cle, a.valeur], [cleFin('fec', AN - 1, new Date('2026-01-03T00:00:00Z')), { jeu: a.cle, version_code: VERSION_FEC }]]);
  await nu.ranger(); const r = await nu.ranger();
  assert.equal(nu.etat.telecharges, 2); assert.equal(r.libelles, 'contenu-different'); assert.equal(r.ok, true);
});

test('Année sans cabinet ou FEC absent, ambigu, déséquilibré, hors exercice', async () => {
  for (const octets of [fec([lg('1', '606300', 'A', '1', ''), lg('1', '108000', 'B', '', '2')]), fec([lg('1', '606300', 'A', '1', '', AN), lg('1', '108000', 'B', '', '1', AN)])]) {
    const b = robot({ octets }); const r = await b.ranger();
    assert.equal(r.ok, false); assert.equal(await b.faits.jeuActif('fec-libelles', AN - 1), null);
  }
  const b = robot(); const r = await b.ranger({ choisir: async () => null }); assert.equal(r.ok, false); assert.equal(await b.faits.jeuActif('fec-libelles', AN - 1), null);
});

test('FEC d\'une société (entite FCI ou CHELSY), et forme d\'une société avec 471000 ou un compte du notaire libellé au FEC N-1 ou au grand livre', async () => {
  // rangement : aucun jeu fec-libelles pour une entité
  const nom = `${SIREN}FEC20301231.txt`, b = robot();
  const r = await rangerFec('jeton', AN - 1, { ...b.d, entite: 'FCI', siren: SIREN, choisir: async () => ({ ...FICHIER, nom }) });
  assert.equal(r.ok, true); assert.equal(r.libelles, undefined); assert.equal(await b.faits.jeuActif('fec-libelles', AN - 1), null);
  // forme : résultat figé sur la base d'avant le lot (54a8f097), seule la version change
  const comptes = [String(LM.attente), String(LM.virement_interne), ...Object.keys(PCG.comptes).filter((c) => c !== String(LM.attente) && c !== String(LM.virement_interne)), '627000'];
  assert.equal(comptes.length, 7);
  const Ls = (compte, m) => ({ compte, aux: null, debit: m > 0 ? m : 0, credit: m < 0 ? -m : 0, statut: 'prouve' });
  for (const e of ['FCI', 'CHELSY']) {
    const ecritures = comptes.map((c, i) => ({ journal: 'OD', num: `OD-${String(i + 1).padStart(6, '0')}`, date: `${AN}-03-10`, piece: 'P', pieceDate: `${AN}-03-10`, lib: 'ZORGLUB', source: 's', origine: 'od', lignes: [Ls(c, 5), Ls('627000', -5)] }));
    const fecAvant = comptes.slice(0, 4).map((c) => ({ compte_fec: c, champs: { compte_lib: `Cabinet ${c}`, debit: 0, credit: 0 } }));
    const gl = { totaux: Object.fromEntries(comptes.slice(2).map((c) => [c, { lib: `GL ${c}` }])) };
    const x = formeFec({ an: AN, journal: { ecritures }, cfg: structuredClone(JE.entites[e]), communs: COMMUNS, fecAvant, siren: SIREN, gl, libellesPcg: PCG });
    assert.deepEqual({ erreurs: x.erreurs, alertes: x.alertes, dits: x.dits, statut: x.statut }, { erreurs: {}, alertes: {}, dits: { 'date-piece-lue': 14, 'libelle-gl-n': 10, 'a-nouveaux-sans-objet': 1 }, statut: 'forme-brouillard' }, e);
  }
});

// ---- forme LMNP lue depuis la base ----
const Lg = (compte, m) => ({ compte, aux: null, debit: m > 0 ? m : 0, credit: m < 0 ? -m : 0, statut: 'prouve' });
function E(journal, n, compte, contre = '627000') { return { journal, num: `${journal}-${String(n).padStart(6, '0')}`, date: `${AN}-03-10`, piece: `P${n}`, pieceDate: `${AN}-03-10`, lib: 'ZORGLUB', source: 's', origine: 'od', lignes: [Lg(compte, 5), Lg(contre, -5)] }; }
const H = (c) => c.repeat(64);
let tour = 0;
async function jeu(faits, mot, an, valeur) { const cle = cleJeu(mot, an, valeur); await faits.ajouter([[cle, valeur], [cleFin(mot, an, new Date(Date.UTC(2026, 0, 2, 0, 0, tour++))), { jeu: cle, version_code: 'x' }]]); return cle; }
async function base({ ecritures, libelles, autreDoc = false } = {}) {
  const depot = depotMemoire([]), faits = creerFaits(stockageMemoire()); depot.faits = faits;
  const doc = cleDoc(H('e'), 'fec-v1'), l = [{ journal_fec: 'AN', date: `${AN - 1}-12-31`, compte_fec: '627000', reference: 'x', libelle_imprime: 'x', montant: 1, sens_fec: 'D', champs: { ecriture_num: '1', piece_date: null, debit: 1, credit: 0 } },
    { journal_fec: 'AN', date: `${AN - 1}-12-31`, compte_fec: '108000', reference: 'x', libelle_imprime: 'x', montant: 1, sens_fec: 'C', champs: { ecriture_num: '1', piece_date: null, debit: 0, credit: 1 } }];
  await faits.ajouter([[doc, { nom: 'fec.txt', sources: ['x'], modifie: null, pages: null, origine: 'tableur', version_code: 'fec-v1', texte_sha: H('e') }], ...l.map((v, i) => [cleFait({ type: 'fec', sha: H('e'), position: i, version: 'fec-v1' }), { ...v, texte_sha: H('e') }])]);
  const fecCle = await jeu(faits, 'fec', AN - 1, { doc, lignes: l.length });
  let libCle = null;
  if (libelles !== undefined) libCle = await jeu(faits, 'fec-libelles', AN - 1, typeof libelles === 'function' ? libelles(doc) : { version_code: VERSION_FEC_LIBELLES, doc: autreDoc ? cleDoc(H('f'), 'fec-v1') : doc, fichier: { id: 'x', modifie: null }, libelles, sans_libelle: 0 });
  const [k0, k1, k2] = CLES(AN), tete = { an: AN, maj: MAJ, calcul: 'c1', sources: { fec_precedent: fecCle } };
  await depot.etatEcrire(k0, { ...tete, journal: { ecritures } }); await depot.etatEcrire(k1, { ...tete, comparaison: {} }); await depot.etatEcrire(k2, { ...tete, cases: [] });
  return { depot, faits, libCle };
}
const lancer = (b) => rangerFormeFec(AN, 'LMNP', { depot: b.depot, faits: b.faits, porte: async () => {}, maintenant: () => MAJ, siren: SIREN });
const lu = (b) => b.depot.etatLire(CLE_FORME('LMNP', AN));
const ECR = () => [E('OD', 1, '606300', '108000')];

test('Forme LMNP 2025 avec jeu fec-libelles 2024 du même fichier que le jeu fec 2024', async () => {
  const sans = await base({ ecritures: ECR() }); await lancer(sans);
  assert.equal((await lu(sans)).forme.erreurs['compte-sans-libelle'], 2); // 606300 et 108000 : comme avant
  const b = await base({ ecritures: ECR(), libelles: { 606300: 'Achats Zorg', 108000: 'Exploitant Zorg', 627000: 'Services Zorg' } });
  await lancer(b); const v = await lu(b);
  assert.equal(v.forme.erreurs['compte-sans-libelle'], undefined); assert.equal(v.sources.fec_libelles, b.libCle); assert.equal(v.sources.branche, 'forme-lmnp-2');
  assert.equal((await lu(sans)).sources.fec_libelles, null);
});

test('Jeu fec-libelles d\'un autre fichier que le jeu fec N-1 lu', async () => {
  const b = await base({ ecritures: ECR(), libelles: { 606300: 'Achats Zorg', 108000: 'Exploitant Zorg' }, autreDoc: true });
  await lancer(b); const v = await lu(b);
  assert.equal(v.forme.dits['libelles-autre-fichier'], 1); assert.equal(v.forme.erreurs['compte-sans-libelle'], 2); assert.equal(v.sources.fec_libelles, null);
});

test('Jeu fec-libelles mal formé en base (version autre, numéro non numérique, libellé vide, sans_libelle absent)', async () => {
  const bons = (doc) => ({ version_code: VERSION_FEC_LIBELLES, doc, fichier: { id: 'x', modifie: null }, libelles: { 606300: 'Achats Zorg' }, sans_libelle: 0 });
  for (const casse of [(x) => ({ ...x, version_code: 'fec-libelles-v0' }), (x) => ({ ...x, libelles: { abc: 'X' } }), (x) => ({ ...x, libelles: { 606300: '  ' } }), (x) => { const y = { ...x }; delete y.sans_libelle; return y; }, (x) => ({ ...x, libelles: [] })]) {
    assert.equal(libellesLisibles(casse(bons('d'))), null);
    const b = await base({ ecritures: ECR(), libelles: (doc) => casse(bons(doc)) });
    await lancer(b); const v = await lu(b);
    assert.equal(v.forme.dits['libelles-illisibles'], 1); assert.equal(v.forme.erreurs['compte-sans-libelle'], 2); assert.equal(v.sources.fec_libelles, null);
  }
  assert.deepEqual(libellesLisibles(bons('d')), { 606300: 'Achats Zorg' });
});

test('Compte que Mon QG crée (banque de passage, intermédiaire, carte) présent au FEC du cabinet sous le même numéro', async () => {
  const bq = String(Object.values(LM.comptes)[0]), it = String(Object.values(LM.intermediaires)[0]), cb = String(LM.carte);
  const b = await base({ ecritures: [E('OD', 1, bq), E('OD', 2, it), E('OD', 3, cb)], libelles: { [bq]: 'Banque du cabinet', [it]: 'Gérant du cabinet', [cb]: 'Carte du cabinet', 627000: 'Services Zorg' } });
  await lancer(b); const v = await lu(b);
  assert.equal(v.forme.dits['libelle-propre'], 3); assert.equal(v.forme.alertes['libelles-differents'], 3); assert.equal(v.forme.erreurs['compte-sans-libelle'], undefined);
});

test('Compte non_rattache présent au FEC du cabinet avec un libellé', async () => {
  const nr = String(LM.non_rattache.compte);
  assert.equal(cfgFormeLmnp(LM, AN).reprise[nr], nr);
  const b = await base({ ecritures: [E('OD', 1, nr)], libelles: { [nr]: 'Libellé du cabinet', 627000: 'Services Zorg' } });
  await lancer(b); const v = await lu(b);
  assert.equal(v.forme.erreurs['libelle-a-verifier'], 1); assert.equal(v.forme.erreurs['compte-sans-libelle'], undefined);
});

test('471000 ou 580000 avec un libellé au FEC N-1 du cabinet', async () => {
  const at = String(LM.attente), vi = String(LM.virement_interne);
  const b = await base({ ecritures: [E('OD', 1, at), E('OD', 2, vi)], libelles: { [at]: 'Attente du cabinet', [vi]: 'Virements du cabinet', 627000: 'Services Zorg' } });
  await lancer(b); const v = await lu(b);
  assert.equal(v.forme.dits['libelle-pcg'], 2); assert.equal(v.forme.alertes['libelles-differents'], 2);
  // même libellé que le PCG au cabinet : pas d'alerte
  const c = await base({ ecritures: [E('OD', 1, at)], libelles: { [at]: PCG.comptes[at], 627000: 'Services Zorg' } });
  await lancer(c); assert.equal((await lu(c)).forme.alertes['libelles-differents'], undefined);
});

test('Config non_rattache mal formée (pas un objet, compte absent ou non numérique)', () => {
  const nr = String(LM.non_rattache.compte);
  for (const mal of ['x', null, [], {}, { compte: 'abc' }, { compte: '' }]) {
    const c = cfgFormeLmnp({ ...structuredClone(LM), non_rattache: mal }, AN);
    assert.equal(Object.hasOwn(c.reprise, nr), false, JSON.stringify(mal));
  }
});

test('panne : jeu fec-libelles introuvable (fin sans jeu) = libelles-illisibles, comportement d\'avant', async () => {
  const b = await base({ ecritures: ECR() });
  const j = b.faits.jeuActif.bind(b.faits); // jeu effacé derrière sa fin : la base répond « introuvable »
  b.faits.jeuActif = async (mot, an) => { if (mot === 'fec-libelles') throw new Error(`fin : jeu jeu:${mot}:${an}:x introuvable`); return j(mot, an); };
  await lancer(b); const v = await lu(b);
  assert.equal(v.forme.dits['libelles-illisibles'], 1); assert.equal(v.forme.erreurs['compte-sans-libelle'], 2);
});

test('panne : OneDrive saturé au téléchargement des libellés = erreur au robot, rien écrit', async () => {
  const b = robot(); await b.ranger();
  const nu = robot(); const a = await b.faits.jeuActif('fec', AN - 1);
  await nu.faits.ajouter([[a.cle, a.valeur], [cleFin('fec', AN - 1, new Date('2026-01-03T00:00:00Z')), { jeu: a.cle, version_code: VERSION_FEC }]]);
  await assert.rejects(nu.ranger({ telecharger: async () => { throw new Error('OneDrive 503'); } }), /503/);
  assert.equal(await nu.faits.jeuActif('fec-libelles', AN - 1), null);
});

test('relecture 1 (FAIBLE) : « FEC seul » sans entité = aucun jeu fec-libelles ; jeu fec-libelles introuvable derrière sa fin = refait, jamais un blocage', async () => {
  const b = robot(); const r = await b.ranger({ seul: true });
  assert.equal(r.ok, true); assert.equal(r.libelles, undefined); assert.equal(await b.faits.jeuActif('fec-libelles', AN - 1), null);
  const c = robot(); await c.ranger(); c.etat.telecharges = 0;
  const j = c.faits.jeuActif.bind(c.faits);
  c.faits.jeuActif = async (mot, an) => { if (mot === 'fec-libelles') throw new Error(`fin : jeu jeu:${mot}:${an}:x introuvable`); return j(mot, an); };
  const r2 = await c.ranger({ maintenant: new Date('2026-02-05T00:00:00Z') });
  assert.equal(r2.ok, true); assert.equal(r2.libelles, 'range'); assert.equal(c.etat.telecharges, 1);
});

test('relecture 1 (FAIBLE) : autre version du lecteur du jeu fec = jeux fec et fec-libelles refaits depuis un seul téléchargement', async () => {
  const b = robot(); await b.ranger(); b.etat.telecharges = 0;
  const a = await b.faits.jeuActif('fec', AN - 1), autre = { ...a.valeur, version_code: 'fec-v0' };
  await b.faits.ajouter([[cleJeu('fec', AN - 1, autre), autre], [cleFin('fec', AN - 1, new Date('2026-02-06T00:00:00Z')), { jeu: cleJeu('fec', AN - 1, autre), version_code: 'fec-v0' }]]);
  const r = await b.ranger({ maintenant: new Date('2026-02-07T00:00:00Z') });
  assert.equal(b.etat.telecharges, 1); assert.equal(r.deja, false); assert.equal(r.libelles, 'range');
  assert.equal((await b.faits.jeuActif('fec', AN - 1)).valeur.version_code, VERSION_FEC);
});
