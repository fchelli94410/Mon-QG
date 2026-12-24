// @ts-check
// Lot VR-1 (24/12/2026) : deux grands livres différents pour une même société et une même année ne donnent aucun chiffre ;
// une copie exacte compte pour un seul document. Textes et montants inventés, rangement complet en mémoire.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rangerPiecesEntite } from '../api/_compta_faits_entite.js';
import { rangerInventaireEntite } from '../api/_compta_faits_inventaire.js';
import { creerFaits, stockageMemoire, cleJeu, cleFin, cleDoc, cleFait } from '../api/_faits.js';
import { rangerJournalEntite } from '../api/_compta_journal_entite.js';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { VERSIONS } from '../compta/faits/pieces-entite.js';
import { faitsDuGrandLivre } from '../compta/preuves/ouverture-entite.js';

const total = (/** @type {string[]} */ v) => ' '.repeat(59) + 'Total'.padEnd(20) + v[0].padStart(15) + v[1].padStart(26) + v[2].padStart(17);
const compte = (/** @type {string} */ n, /** @type {string} */ lib, /** @type {string[]} */ ...v) => [`Compte ${n}                 ${lib}`, total(v)];
const TIERS = compte('FTEST', 'TEST', '110,00', '110,00', '0,00'); // inventé
/** @type {Record<string, string>} */ const TEXTES = {
  original: [...TIERS, ...compte('101300', 'CAPITAL', '', '20,00', '-20,00'), ...compte('606100', 'EAU', '10,00', '', '10,00'), ...compte('512000', 'BANQUE', '10,00', '', '10,00')].join('\n'), // inventé
  rectifie: [...TIERS, ...compte('606100', 'EAU', '30,00', '', '30,00')].join('\n'), // inventé
  illisible: [...TIERS, ...compte('606100', 'EAU', '30,00', '', '99,00')].join('\n'), // inventé
};
const N = (/** @type {string} */ x) => `2030 - Grand livre - ${x}.pdf`, NF = (/** @type {string} */ x) => `2031-01-0${x} - Grand livre comptable - TEST (GD LIVRE 2030 TEST).pdf`; // motifs de config/journal-entites.json › pieces
const CHAMPS = ['regle', 'version_code', 'docs', 'totaux', 'a_prouver']; // champs du jeu avant ce lot : même contenu = même clé
const RAISON = (/** @type {number} */ n) => `${n} grands livres différents rangés : lequel fait foi n'est pas établi`;

function dossier(entite = 'CHELSY') {
  const faits = creerFaits(stockageMemoire());
  let t = Date.parse('2026-01-01T00:00:00Z');
  /** @param {Record<string, string>} fichiers nom → texte */
  const passer = async (fichiers) => {
    const o = { faits, lister: async () => Object.keys(fichiers).map((nom) => ({ id: nom, nom, modifie: null })), telecharger: async (/** @type {string} */ _, /** @type {string} */ id) => Buffer.from(fichiers[id]), maintenant: new Date(t += 60000) };
    /** @type {any} */ let r = await rangerPiecesEntite('jeton', 2030, entite, 'gl', {}, /** @type {any} */ (o));
    const demandes = r.aLire || [];
    if (r.aLire) r = await rangerPiecesEntite('jeton', 2030, entite, 'gl', { pieces: r.aLire.map((/** @type {any} */ x) => ({ id: x.id, empreinte: x.empreinte, texte: TEXTES[Buffer.from(x.pdf, 'base64').toString()] })) }, /** @type {any} */ (o));
    assert.equal(r.ok, true, r.erreur);
    const jeu = /** @type {any} */ (await faits.jeuActif(`gl-${entite.toLowerCase()}`, 2030));
    return { r, demandes, cle: jeu.cle, v: jeu.valeur, ouverture: /** @type {any} */ (faitsDuGrandLivre(jeu.valeur, { F: '401000' }, {})).erreur || null };
  };
  return { faits, passer };
}
const sansChiffre = (/** @type {any} */ x, /** @type {number} */ n) => {
  assert.deepEqual(x.v.totaux, {}); assert.equal(x.v.ecritures, undefined); assert.deepEqual(x.v.a_prouver, [RAISON(n)]); assert.equal(x.v.docs.length, n); assert.equal(x.ouverture, 'grand-livre-a-prouver');
};

test('un seul grand livre, aucun, ou un total illisible : mêmes champs et mêmes valeurs qu\'avant ce lot', async () => {
  const seul = await dossier().passer({ [N('a')]: 'original' });
  assert.equal(seul.v.totaux['606100'].solde, 1000); // inventé
  assert.deepEqual(seul.v.a_prouver, []); assert.deepEqual(Object.keys(seul.v), CHAMPS);
  const vide = await dossier().passer({});
  assert.deepEqual(vide.v.a_prouver, ['grand livre de l\'exercice absent']); assert.deepEqual(Object.keys(vide.v), CHAMPS);
  const ko = await dossier().passer({ [N('a')]: 'illisible' });
  assert.equal(ko.v.a_prouver.length, 1); assert.equal(ko.v.totaux['606100'], undefined); assert.deepEqual(Object.keys(ko.v), CHAMPS);
});

test('original et rectifié : aucun total ni écriture, quel que soit l\'ordre des noms ; compte supprimé absent ; ouverture refusée', async () => {
  const a = await dossier().passer({ [N('a')]: 'original', [N('b')]: 'rectifie' }), b = await dossier().passer({ [N('a')]: 'rectifie', [N('b')]: 'original' });
  sansChiffre(a, 2); sansChiffre(b, 2);
  assert.equal(a.cle, b.cle);
});

test('copie exacte : un seul document, demandé une fois, mêmes chiffres et même clé ; le robot sait qu\'il y a deux fichiers', async () => {
  const seul = await dossier().passer({ [N('a')]: 'original' }), copie = await dossier().passer({ [N('a')]: 'original', [N('b')]: 'original' });
  assert.equal(copie.cle, seul.cle); assert.equal(copie.demandes.length, 1); assert.equal(copie.r.pieces, 2); assert.notEqual(copie.ouverture, 'grand-livre-a-prouver');
});

test('l\'original, sa copie et le rectifié : deux contenus, aucun chiffre', async () => {
  sansChiffre(await dossier().passer({ [N('a')]: 'original', [N('b')]: 'original', [N('c')]: 'rectifie' }), 2);
});

test('un des deux retiré : le jeu du restant revient, même clé, ses refus et seulement les siens', async () => {
  const seuls = { original: await dossier().passer({ [N('a')]: 'original' }), illisible: await dossier().passer({ [N('a')]: 'illisible' }) };
  for (const reste of /** @type {const} */ (['original', 'illisible'])) {
    const d = dossier();
    await d.passer({ [N('a')]: 'original' });
    sansChiffre(await d.passer({ [N('a')]: 'original', [N('b')]: 'illisible' }), 2);
    const fin = await d.passer({ [N(reste === 'original' ? 'a' : 'b')]: reste });
    assert.equal(fin.demandes.length, 0, 'rien relu'); assert.equal(fin.cle, seuls[reste].cle);
  }
});

test('trois passages de suite avec une version illisible : rien ne change ni ne grossit', async () => {
  const d = dossier(), f = { [N('a')]: 'original', [N('b')]: 'illisible' }, un = await d.passer(f), deux = await d.passer(f), trois = await d.passer(f);
  assert.equal(deux.cle, un.cle); assert.equal(trois.cle, un.cle); assert.equal(deux.r.deja, true); assert.equal(trois.r.ecrites, 0);
  assert.equal(Object.values(un.v.refus_par_doc).flat().length, 1);
});

test('inventaire : jamais calculé sur deux grands livres, avec la raison ; société sans réglage d\'inventaire : rien, comme avant', async () => {
  const faits = creerFaits(stockageMemoire()), gl = { docs: ['x', 'y'], totaux: {}, a_prouver: [] };
  assert.deepEqual(await rangerInventaireEntite(2030, 'FCI', { faits, lus: [], gl }), { ok: false, erreurs: [RAISON(2)] });
  assert.equal(await rangerInventaireEntite(2030, 'CHELSY', { faits, lus: [], gl }), null);
  assert.equal(await faits.jeuActif('inventaire-fci', 2030), null);
  assert.deepEqual((await dossier('FCI').passer({ [NF('1')]: 'original', [NF('2')]: 'rectifie' })).r.inventaire, { ok: false, erreurs: [RAISON(2)] });
});


/** Journal d'une société sur une base en mémoire ; rend ce qui a été donné au calcul, la réponse et le jeu rangé. @param {string} entite @param {any} gl @param {any} inventaire */
async function journalDe(entite, gl, inventaire) {
  const faits = creerFaits(stockageMemoire()), e = entite.toLowerCase(), m = new Date('2026-01-02T00:00:00Z');
  /** @type {any[]} */ const recu = [], cles = [];
  // documents rangés pour de vrai, une écriture chacun : la lecture des écritures du cabinet les trouverait
  for (const [i, doc] of gl.docs.entries()) await faits.ajouter([[doc, { nom: `${i}.pdf`, sources: [`${i}`], modifie: null, pages: null, origine: 'texte', version_code: VERSIONS.gl, texte_sha: SHA(i) }],
    [cleFait({ type: 'gl', sha: SHA(i), position: 0, version: VERSIONS.gl }), { reference: '606100', date: '2029-03-01', libelle_imprime: 'EAU', champs: { etiquette: 'ecriture', journal: 'BQ', debit: 1000, credit: 0 }, texte_sha: SHA(i) }]]); // inventé
  for (const [nom, v] of [[`gl-${e}`, gl], [`inventaire-${e}`, inventaire]]) {
    const cle = cleJeu(nom, 2029, v); cles.push(cle);
    await faits.ajouter([[cle, v], [cleFin(nom, 2029, m), { jeu: cle }]]);
  }
  const r = /** @type {any} */ (await rangerJournalEntite(2029, entite, { premiereAnnee: 2040, faits: /** @type {any} */ (faits), base: async () => [], maintenant: m, calcul: (/** @type {any} */ x) => { recu.push(x); return journalEntite(x); } }));
  const jeu = /** @type {any} */ (await faits.jeuActif(`journal-${e}`, 2029)).valeur;
  return { recu: recu[0], r, jeu, cles, dit: jeu.statuts.filter((/** @type {any} */ s) => s.quoi === 'grand livre du cabinet') };
}
const SHA = (/** @type {number} */ i) => String(i + 1).repeat(64), DOC = (/** @type {number} */ i) => cleDoc(SHA(i), VERSIONS.gl);
const INVENTAIRE = { pieces: [], compteurs: {}, fec_n1: null }, TOTAUX = { 606100: { debit: 1000, credit: 0, solde: 1000 } }; // inventé

test('journal : deux grands livres en base (doute, ou ancien mélange) = grand livre absent, inventaire d\'avant non repris ni cité, contrôles faux, raison dite', async () => {
  for (const entite of ['CHELSY', 'FCI']) for (const totaux of [{}, TOTAUX]) {
    const x = await journalDe(entite, { docs: [DOC(0), DOC(1)], totaux, a_prouver: [RAISON(2)] }, INVENTAIRE);
    assert.deepEqual([x.recu.gl, x.recu.ecrituresGl, x.recu.inventaire], [null, null, null], entite);
    assert.equal(x.jeu.sources.gl, x.cles[0]); assert.equal(x.jeu.sources.inventaire, null);
    assert.equal(x.jeu.comparaison.absent, true); assert.equal(x.r.controlesOk, false);
    assert.deepEqual(x.dit, [{ quoi: 'grand livre du cabinet', statut: 'a-prouver', raison: RAISON(2), comptes: [] }]);
  }
});

test('journal : un seul grand livre = rien ne change (grand livre et inventaire donnés au calcul et cités, aucun point de plus)', async () => {
  const LIE = { ...INVENTAIRE, gl_docs: [DOC(0)] }; // lot VR-1d : l'inventaire dit son grand livre
  const x = await journalDe('CHELSY', { docs: [DOC(0)], totaux: TOTAUX, a_prouver: [] }, LIE);
  assert.deepEqual([x.recu.gl.totaux, x.recu.inventaire], [TOTAUX, LIE]);
  assert.deepEqual([x.jeu.sources.gl, x.jeu.sources.inventaire], x.cles); assert.equal(x.dit.length, 0); assert.notEqual(x.jeu.comparaison.absent, true);
  assert.equal((await journalDe('FCI', { docs: [DOC(0)], totaux: TOTAUX, a_prouver: [] }, INVENTAIRE)).recu.ecrituresGl.length, 1, 'écritures du cabinet lues avec un seul grand livre');
});
