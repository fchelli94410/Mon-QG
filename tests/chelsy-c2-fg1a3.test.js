// Lot C2-FG1a-3 : statuts de l'entité lus par programme (compta/faits/juridique.js › lireStatuts), chaque pièce « jur » passée à tous
// les lecteurs et classée par son nom ACTUEL dans le jeu (renommage sans relecture), attestation et statuts jugés séparément.
// Textes inventés reprenant la mise en page pdftotext -layout de statuts réels ; SIREN, noms, montants, dates et empreintes inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lireStatuts, champsStatuts } from '../compta/faits/juridique.js';
import { faitsPiece, jeuPieces } from '../compta/faits/pieces-entite.js';
import { rangerPiecesEntite } from '../api/_compta_faits_entite.js';
import { creerFaits, stockageMemoire, valeurFait } from '../api/_faits.js';

const AN = 2023, SIREN = '222333444';
/** statuts inventés ; o modifie une partie */
function statuts(o = {}) {
  const v = { siren: '222333444', cap: '6 000', parts: '60', valeur: '100', p1: '5', p2: '55', total: '60', maj: '15.06.2019', ...o };
  return `         EXEMPLE HOLDING
             Société civile
          au capital de ${v.cap} euros
          ${v.siren} RCS VILLE

                STATUTS
MODIFIES SUITE A UNE CESSION DE PARTS SOCIALES

                    Certifiés conformes :
                          le gérant

ARTICLE 6 - APPORTS
Soit au total la somme de 0,00 euros, laquelle somme a été intégralement versée.

ARTICLE 7 - CAPITAL SOCIAL
Le capital social est fixé à ${v.cap} euros, il est divisé en ${v.parts} parts de ${v.valeur}
euros chacune.
Suite à la cession de parts, il est divisé en ${v.parts} parts de ${v.valeur} euros
chacune, lesquelles sont attribuées comme suit :
${o.bloc || `
à la ${o.forme || 'SARL'} EXEMPLE,
une part sociale, ci                                                        ${v.p1} parts sociales

                                          Page 3 sur 9
\fà ${o.civ || 'Madame'} Anne MARTIN,
cinquante-cinq parts sociales, ci                                          ${v.p2} part sociale${o.usu || ''}
`}
Total égal au nombre de parts composant le capital social :               ${v.total} parts sociales.

Chaque part sociale donne à son propriétaire un droit égal dans les bénéfices de la Société.
L'usufruit des parts est régi par l'article 12.
Chaque exercice social a une durée d'une année, qui commence le 1er janvier et finit le 31
décembre.
${o.attribue2 || ''}
                                                      Mis à jour le ${v.maj}
${o.fin || ''}`;
}

test('FG1a3-1 : statuts conformes (page coupée, saut de page, « usufruit » hors du bloc, singulier / pluriel) : lus ; champs plats acceptés', () => {
  const r = lireStatuts(statuts());
  assert.deepEqual(r.refus, []);
  assert.equal(r.siren, SIREN); assert.equal(r.capital, 600000); assert.equal(r.parts, 60); assert.equal(r.valeur, 10000); assert.equal(r.maj, '2019-06-15');
  assert.deepEqual(r.associes, [{ forme: 'morale', nom: 'SARL EXEMPLE', parts: 5 }, { forme: 'physique', nom: 'Anne MARTIN', parts: 55 }]);
  assert.equal(r.droits_egaux, true); assert.equal(r.periode_civile, true); assert.equal(r.certifies, true);
  const c = champsStatuts(r);
  for (const v of Object.values(c)) assert.ok(v === null || typeof v === 'string' || Number.isInteger(v));
  assert.doesNotThrow(() => valeurFait({ date: null, champs: c, texte_sha: 'a'.repeat(64) }));
  // SIREN imprimé avec espaces : même valeur
  assert.equal(lireStatuts(statuts({ siren: '222 333 444' })).siren, SIREN);
});

test('FG1a3-2 : refus du lecteur', () => {
  const refus = (/** @type {any} */ o, /** @type {RegExp} */ re) => assert.match(lireStatuts(statuts(o)).refus.join(' | '), re, JSON.stringify(o));
  refus({ attribue2: 'Les parts sont attribuées comme suit : voir ci-dessus.' }, /imprimé deux fois/);
  refus({ civ: 'Maître' }, /non lue \(civilité ou forme\)/);
  refus({ forme: 'Association' }, /non lue \(civilité ou forme\)/);
  refus({ civ: 'Monsieur et Madame' }, /plusieurs personnes/);
  refus({ p2: '55 parts sociales, ci 3' }, /une seule fois/);
  refus({ p2: '54' }, /somme des parts/);
  refus({ total: '61' }, /somme des parts|total imprimé différent/);
  refus({ usu: ' en usufruit' }, /démembrement/);
  refus({ maj: '31.02.2019' }, /impossible/);
  refus({ fin: 'Mis à jour le 01.01.2020' }, /une seule fois/);
  refus({ valeur: '90' }, /parts × valeur|imprimé de façon différente/);
  refus({ fin: '999 999 999 RCS VILLE' }, /SIREN imprimé de façon différente/);
  // relecture du code (MOYEN 1, 2 ; FAIBLE) : démembrement écrit autrement, indivision, seconde personne après la virgule
  refus({ usu: ' en nue propriété' }, /démembrement/);
  refus({ usu: ' nu-propriétaire' }, /démembrement/);
  refus({ usu: ' en usu-\nfruit' }, /démembrement/);
  refus({ usu: ' en indivision' }, /démembrement ou indivision/);
  refus({ usu: ' nus-propriétaires' }, /démembrement/);
  refus({ usu: ' nues-propriétés' }, /démembrement/);
  refus({ usu: ' en nue pro-\npriété' }, /démembrement/);
  refus({ usu: ' démembrées' }, /démembrement/);
  for (const u of [' indivisaires', ' co-indivisaires', ' indivisément', ' en indivi-\nsion']) refus({ usu: u }, /démembrement ou indivision/);
  for (const u of [' en quasi-usufruit', ' co-usufruitiers', ' non-démembrées']) refus({ usu: u }, /démembrement ou indivision/);
  assert.deepEqual(lireStatuts(statuts({ civ: 'Madame', p2: '55' }).replace('cinquante-cinq parts sociales', 'cinquante-cinq parts sociales indivisibles')).refus, []);
  assert.deepEqual(lireStatuts(statuts({ civ: 'Madame', p2: '55' }).replace('cinquante-cinq parts sociales', 'devenus propriétaires de cinquante-cinq parts sociales')).refus, []);
  assert.deepEqual(lireStatuts(statuts({ civ: 'Madame', p2: '55' }).replace('cinquante-cinq parts sociales', 'entrepreneur individuel, cinquante-cinq parts sociales')).refus, []);
  refus({ civ: 'Madame', p2: '55 parts sociales avec Monsieur Paul MARTIN, ci 55' }, /plusieurs personnes/);
  assert.deepEqual(lireStatuts(statuts({ p2: '55' }).replace('cinquante-cinq parts', 'vingt et une parts')).refus, []);
  assert.equal(lireStatuts(statuts().replace('donne à son propriétaire un droit égal', 'ne donne aucun droit égal')).droits_egaux, false);
  assert.equal(lireStatuts(statuts().replace('Certifiés conformes', 'Non certifiés conformes')).certifies, false);
  assert.match(lireStatuts('rien').refus.join(), /STATUTS/);
});

const M = new Date('2024-03-01T00:00:00Z');
const sha = (/** @type {Buffer} */ b) => createHash('sha256').update(b).digest('hex');
const P1 = Buffer.from('%PDF statuts inventés 1'), P2 = Buffer.from('%PDF statuts inventés 2');
const MOTIFS = { attestation: /^2024-\d\d-\d\d - Attestation détention du capital 2023 - .+\.pdf$/, statuts: /^\d{4}-\d\d-\d\d - Statuts modifiés - .+\.pdf$/ };
const CFG = { siren_entite: SIREN, signes: [], motifs: MOTIFS };
const piece = (/** @type {string} */ t, /** @type {string} */ nom, b = P1) => ({ ...faitsPiece('jur', { texte: t, nom, id: nom, empreinte: sha(b) }), nom });

test('FG1a3-3 : jeu : statuts lus si date du nom = « Mis à jour le », ≤ 1er janvier, seuls ; sinon à prouver ; attestation jugée à part', () => {
  const ok = jeuPieces('jur', 'EX', AN, [piece(statuts(), '2019-06-15 - Statuts modifiés - Ex.pdf')], M, [], CFG).jeu[1];
  assert.ok(ok.statuts); assert.equal(ok.statuts.parts, 60); assert.equal(ok.statuts.droits_egaux, 'oui');
  assert.deepEqual(ok.statuts.associes.map((/** @type {any} */ a) => [a.forme, a.parts]), [['morale', 5], ['physique', 55]]);
  assert.deepEqual(ok.limites, ['statuts « certifiés conformes » : signature non contrôlée']);
  assert.ok(!ok.a_prouver.some((/** @type {string} */ x) => /^statuts/.test(x)));
  assert.equal(ok.attestation, null); assert.match(ok.a_prouver.join(), /attestation de détention du capital de l'exercice non rangée/);
  const ap = (/** @type {any[]} */ lus, /** @type {RegExp} */ re, cfg = CFG) => { const j = jeuPieces('jur', 'EX', AN, lus, M, [], cfg).jeu[1]; assert.equal(j.statuts, null); assert.match(j.a_prouver.join(' | '), re); };
  ap([piece(statuts(), '2019-06-15 - Statuts modifiés - Ex.pdf'), piece(statuts({ maj: '01.05.2023' }), '2023-05-01 - Statuts modifiés - Ex.pdf', P2)], /modifiés pendant l'exercice/);
  ap([piece(statuts(), '2019-06-15 - Statuts modifiés - Ex.pdf'), piece(statuts(), '2019-06-15 - Statuts modifiés - Ex (copie).pdf', P2)], /deux fichiers à la même date/);
  ap([], /non rangés/);
  ap([piece(statuts(), '2019-02-30 - Statuts modifiés - Ex.pdf')], /date du nom de fichier impossible/);
  // un fichier sans date en tête (motif inventé plus large) n'est pas pris pour une date impossible
  const j4 = jeuPieces('jur', 'EX', AN, [piece('illisible', 'Statuts modifiés - Ex.pdf', P2), piece(statuts(), '2019-06-15 - Statuts modifiés - Ex.pdf')], M, [], { ...CFG, motifs: { ...MOTIFS, statuts: /Statuts modifiés - .+\.pdf$/ } }).jeu[1];
  assert.ok(j4.statuts); assert.ok(!/date du nom de fichier impossible/.test(j4.a_prouver.join()));
  ap([piece(statuts(), '2019-06-16 - Statuts modifiés - Ex.pdf')], /différente de la date du nom/);
  ap([piece(statuts(), '2019-06-15 - Statuts modifiés - Ex.pdf')], /SIREN imprimé différent/, { ...CFG, siren_entite: '555666777' });
  ap([piece(statuts({ p2: '54' }), '2019-06-15 - Statuts modifiés - Ex.pdf')], /statuts : .*somme des parts/);
  // d'anciens statuts refusés ne bloquent pas les plus récents
  const j2 = jeuPieces('jur', 'EX', AN, [piece('illisible', '2011-01-01 - Statuts modifiés - Ex.pdf', P2), piece(statuts(), '2019-06-15 - Statuts modifiés - Ex.pdf')], M, [], CFG).jeu[1];
  assert.ok(j2.statuts);
  // fichier dont le nom passe deux motifs (motifs inventés) : ignoré et dit
  const j3 = jeuPieces('jur', 'EX', AN, [piece(statuts(), '2019-06-15 - Statuts modifiés - Ex.pdf')], M, [], { ...CFG, motifs: { attestation: /Statuts/, statuts: /Statuts/ } }).jeu[1];
  assert.equal(j3.statuts, null); assert.match(j3.a_prouver.join(), /deux motifs/);
});

test('FG1a3-4 : serveur : quatre faits par pièce (lots C2-AFF, AFF2 : + PV des deux modèles) ; renommage (même empreinte) jugé selon le nouveau nom sans relecture', async () => {
  const faits = creerFaits(stockageMemoire());
  let fichiers = [{ nom: '2024-01-10 - Attestation détention du capital 2023 - Ex.pdf', id: 'S' }];
  const mo = { test: (/** @type {string} */ n) => MOTIFS.attestation.test(n) || MOTIFS.statuts.test(n) };
  const d = (/** @type {Date} */ m) => ({ faits, reglages: { dossier: 'R/221', motif: mo, jur: CFG }, lister: async () => fichiers, telecharger: async () => P1, maintenant: m });
  const r1 = await rangerPiecesEntite('j', AN, 'EX', 'jur', { pieces: [{ id: 'S', empreinte: sha(P1), texte: statuts() }] }, d(M));
  assert.equal(r1.ok, true); assert.equal(r1.lus, 1); assert.equal(r1.faits, 5); // lot FCI-B3-34-2a1 : + fait du jugement
  const j1 = await faits.jeuActif('jur-ex', AN);
  assert.equal(j1.valeur.statuts, null); assert.match(j1.valeur.a_prouver.join(), /attestation : /);
  fichiers = [{ nom: '2019-06-15 - Statuts modifiés - Ex.pdf', id: 'S' }];
  const r2 = await rangerPiecesEntite('j', AN, 'EX', 'jur', {}, d(new Date('2024-03-02T00:00:00Z')));
  assert.equal(r2.ok, true); assert.equal(r2.lus, 0);
  const j2 = await faits.jeuActif('jur-ex', AN);
  assert.ok(j2.valeur.statuts); assert.equal(j2.valeur.statuts.maj, '2019-06-15');
});
