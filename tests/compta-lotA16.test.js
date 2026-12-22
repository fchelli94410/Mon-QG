// Lot A-16 (action 16, 22/12/2026) : la liste du classement (repli) tient compte des verdicts du juge des pièces (base-verdicts).
// Tests écrits AVANT le code (fiche refaire-zero/preparation/action-16.md, § 5, et décisions sur l'avis avant code).
// Règle de prudence : verdict inconnu, absent, en double ou périmé ne fait jamais sortir une ligne du repli prudent.
// Données INVENTÉES (dépôt public) : comptes, libellés, montants (entiers, centimes) et règles fictifs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { jeuClassement, classementDesRegles, messageJeu, VERSION_JEU_CLASSEMENT, COLONNES } from '../compta/faits/classement.js';
import { empreinteVerdicts, STATUTS_CLASSEMENT } from '../compta/faits/classement-verdicts.js';
import { jugerLignes, VERSION_VERDICTS } from '../compta/preuves/verdicts.js';
import { rangerClassement, chercherClassement } from '../api/_compta_faits_classement.js';
import { rangerBanque, recalculerLiens } from '../api/_compta_base.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';
import { depotMemoire } from '../api/_pieces.js';

const AN = 2025;
const CFG = { version: 'essai', regles: [
  { id: 'r-achat', sens: 'debit', libelle: '^CB MAGASIN', categorie: { type: 'piece' }, source: 'essai' },
  { id: 'r-remb', sens: 'credit', libelle: '^REMB MAGASIN', categorie: { type: 'piece' }, source: 'essai' },
  { id: 'r-vie', sens: 'debit', libelle: '^CB VIE', categorie: { type: 'perso', raison: 'vie privée' }, source: 'essai' },
  { id: 'r-charge', sens: 'debit', libelle: '^PRLV CHARGE', categorie: { type: 'lmnp', compte: '606100', bien: 'biena' }, source: 'essai' },
  { id: 'r-vir', sens: 'credit', libelle: '^VIR RECU', categorie: { type: 'piece' }, source: 'essai' }
] };
/** ligne du journal de banque (rang n) */
const J = (/** @type {number} */ n, /** @type {string} */ date, /** @type {number} */ montant, /** @type {string} */ libelle) => ({ compte: 'BQ1', releve: 'e1', rang: n, date, montant, libelle });
const id = (/** @type {number} */ n) => `BQ1|e1|${n}#0`;
/** envoi du robot = classement des règles (aucun écart) */
const envoi = (/** @type {any[]} */ journal) => journal.map((l) => { const r = classementDesRegles(l, CFG, []); return { id: `${l.compte}|${l.releve}|${l.rang}#0`, compte: l.compte, date: l.date, montant: l.montant, libelle: l.libelle, regle: r.regle, type: r.type, pcg: r.pcg, bien: r.bien }; });
const V = (/** @type {number} */ n, /** @type {string} */ verdict, extra = {}) => ({ ligne: id(n), verdict, raison: `raison du juge ${n}`, pieces: [], ...extra });
const base = (/** @type {any[]} */ verdicts, extra = {}) => ({ maj: 'liens-1', banque_maj: 'banque-1', version: VERSION_VERDICTS, verdicts, ...extra });
/** jeu calculé avec des verdicts frais (même banque, mêmes liens) sauf autre chose dite */
const jeu = (/** @type {any[]} */ journal, /** @type {any} */ bv, extra = {}) => jeuClassement(AN, { lignes: envoi(journal), journal, cfg: CFG, sources: [], verdicts: bv, banqueMaj: 'banque-1', liensMaj: 'liens-1', ...extra }, new Date('2025-12-20T10:00:00.000Z')).jeu[1];
const ligne = (/** @type {any} */ j, /** @type {number} */ n) => j.lignes.find((/** @type {any} */ l) => l.id === id(n));
const repli = (/** @type {any} */ j, /** @type {number} */ n) => j.repli.find((/** @type {any} */ x) => x.ligne === id(n));

const ACHAT = J(1, '2025-03-02', -4200, 'CB MAGASIN FICTIF'); // inventé
const REMB = J(2, '2025-03-06', 4200, 'REMB MAGASIN FICTIF'); // inventé

test('1. dépense reliée à des pièces au montant vérifié : piece-reliee, à catégoriser sur pièce, hors des dépenses non déduites', () => {
  const j = jeu([ACHAT], base([V(1, 'reliee', { pieces: ['f1#1'], montant_ocr: false, biens: ['biena'], domaines: ['lmnp'] })]));
  assert.equal(ligne(j, 1).statut, 'piece-reliee');
  assert.equal(ligne(j, 1).repli, 'depense-a-categoriser');
  assert.deepEqual(ligne(j, 1).pieces, ['f1#1']);
  assert.equal(repli(j, 1).repli, 'depense-a-categoriser');
  assert.equal(j.compteurs.repli_depenses_non_deduites, 0);
  assert.equal(j.compteurs.a_categoriser, 1);
  assert.equal(j.compteurs.a_categoriser_centimes, -4200);
  assert.equal(j.compteurs.reliees, 1);
});

test('2. dépense reliée dont une pièce n\'a qu\'un montant lu par OCR : reste non déduite, raison « montant vérifié sur OCR seulement »', () => {
  const j = jeu([ACHAT], base([V(1, 'reliee', { pieces: ['f1#1'], montant_ocr: true, biens: [], domaines: ['lmnp'] })]));
  assert.equal(ligne(j, 1).statut, 'piece-attendue');
  assert.equal(repli(j, 1).repli, 'depense-non-deduite');
  assert.match(repli(j, 1).raison, /montant vérifié sur OCR seulement/);
  // le juge le dit lui-même (un seul calcul) : pièce au montant OCR seulement = montant_ocr vrai
  const L = { id: 'a', compte: 'BQ1', date: '2025-03-10', montant: -1000, libelle: 'PRLV VENDEUR TEST', type: 'piece' }; // inventé
  const P = { cle: 'p1', domaine: 'lmnp', type: 'facture', vendeur: 'Vendeur Test', date: '2025-03-05', montant: 1000, bien: 'biena' }; // inventé
  const lien = { piece: 'p1', ligne: 'a', regle: 'unique', raison: null };
  assert.equal(jugerLignes([L], [lien], [{ ...P, montant_verifie: false, montant_ocr: true }]).verdicts[0].montant_ocr, true);
  const ok = jugerLignes([L], [lien], [{ ...P, montant_verifie: true }]).verdicts[0];
  assert.equal(ok.montant_ocr, false); assert.deepEqual(ok.biens, ['biena']); assert.deepEqual(ok.domaines, ['lmnp']);
  assert.equal(VERSION_VERDICTS, 'verdicts-3');
});

test('3. achat et remboursement au même montant, tous deux annule et pièce attendue : deux lignes annulee, aucun repli, net nul', () => {
  const j = jeu([ACHAT, REMB], base([V(1, 'annule', { contrepartie: id(2) }), V(2, 'annule', { contrepartie: id(1) })]));
  assert.deepEqual([ligne(j, 1).statut, ligne(j, 2).statut], ['annulee', 'annulee']);
  assert.deepEqual([ligne(j, 1).repli, ligne(j, 2).repli], [null, null]);
  assert.equal(j.repli.length, 0);
  assert.equal(j.compteurs.annulees, 2);
  assert.equal(j.compteurs.annulees_centimes, 0);
  assert.match(j.sortis.find((/** @type {any} */ x) => x.ligne === id(1)).raison, new RegExp(id(2).replace(/[|#]/g, '.')));
  // le juge donne l'id de l'autre ligne
  const v = jugerLignes([{ ...ACHAT, id: 'x', type: 'piece' }, { ...REMB, id: 'y', type: 'piece' }], [], []).verdicts;
  assert.deepEqual(v.map((x) => [x.ligne, x.verdict, x.contrepartie]), [['x', 'annule', 'y'], ['y', 'annule', 'x']]);
});

test('4. remboursement annule dont l\'achat est classé perso par une règle : perso, hors LMNP, jamais recette comptée', () => {
  const vie = J(3, '2025-04-01', -1500, 'CB VIE FICTIVE'), rv = J(4, '2025-04-03', 1500, 'REMB MAGASIN VIE'); // inventé
  const j = jeu([vie, rv], base([V(4, 'annule', { contrepartie: id(3) })]));
  assert.equal(ligne(j, 3).statut, 'classee');
  assert.equal(ligne(j, 4).statut, 'perso');
  assert.equal(ligne(j, 4).repli, null);
  assert.equal(repli(j, 4), undefined);
  assert.equal(j.compteurs.repli_recettes_comptees, 0);
  assert.equal(j.compteurs.perso, 1); assert.equal(j.compteurs.perso_centimes, 1500);
});

test('5. remboursement annule dont l\'achat est classé en charge LMNP par une règle : reste compté, jamais charge déduite et remboursement ignoré', () => {
  const ch = J(5, '2025-05-01', -1500, 'PRLV CHARGE FICTIVE'), rv = J(6, '2025-05-03', 1500, 'REMB MAGASIN CHARGE'); // inventé
  const j = jeu([ch, rv], base([V(6, 'annule', { contrepartie: id(5) })]));
  assert.equal(ligne(j, 5).statut, 'classee');
  assert.equal(repli(j, 6).repli, 'recette-comptee');
  assert.match(repli(j, 6).raison, /charge/);
  assert.notEqual(ligne(j, 6).statut, 'annulee');
});

test('6. dépense dont la seule pièce est d\'une autre entité (perso) : hors-lmnp, entité recopiée, jamais dépense non déduite', () => {
  const j = jeu([ACHAT], base([V(1, 'perso', { pieces: ['s1#1'], domaines: ['societe-x'] })]));
  assert.equal(ligne(j, 1).statut, 'hors-lmnp');
  assert.equal(ligne(j, 1).entite, 'societe-x');
  assert.equal(ligne(j, 1).repli, null);
  assert.equal(j.compteurs.repli_depenses_non_deduites, 0);
  assert.equal(j.compteurs.hors_lmnp, 1); assert.equal(j.compteurs.hors_lmnp_centimes, -4200);
});

test('7. débit et crédit a-prouver : inchangés (non déduite ; comptée), raison du juge recopiée', () => {
  const j = jeu([ACHAT, REMB], base([V(1, 'a-prouver'), V(2, 'a-prouver')]));
  assert.deepEqual([repli(j, 1).repli, repli(j, 2).repli], ['depense-non-deduite', 'recette-comptee']);
  assert.match(repli(j, 1).raison, /raison du juge 1/); assert.match(repli(j, 2).raison, /raison du juge 2/);
  assert.equal(ligne(j, 1).statut, 'piece-attendue');
});

test('8. verdict absent, inconnu ou en double : repli prudent, raison dite', () => {
  const absent = jeu([ACHAT], base([]));
  assert.equal(repli(absent, 1).repli, 'depense-non-deduite'); assert.match(repli(absent, 1).raison, /verdict absent/);
  const inconnu = jeu([ACHAT], base([V(1, 'ok')]));
  assert.equal(repli(inconnu, 1).repli, 'depense-non-deduite'); assert.match(repli(inconnu, 1).raison, /verdict inconnu/);
  const double = jeu([ACHAT], base([V(1, 'reliee', { montant_ocr: false }), V(1, 'reliee', { montant_ocr: false })]));
  assert.equal(repli(double, 1).repli, 'depense-non-deduite'); assert.match(repli(double, 1).raison, /en double/);
  const sans = jeu([ACHAT], null);
  assert.equal(repli(sans, 1).repli, 'depense-non-deduite'); assert.match(repli(sans, 1).raison, /verdicts absents/);
  // reliée sans le champ du contrôle OCR (verdict d'une ancienne forme) : jamais sortie du repli
  const vieux = jeu([ACHAT], base([V(1, 'reliee')]));
  assert.equal(repli(vieux, 1).repli, 'depense-non-deduite');
});

test('9. verdicts périmés (autre banque, autres liens, autre version) : toutes les lignes pièce en repli, raison « verdicts périmés »', () => {
  const vs = [V(1, 'reliee', { montant_ocr: false }), V(2, 'annule', { contrepartie: id(1) })];
  for (const [bv, extra] of [[base(vs, { banque_maj: 'banque-0' }), {}], [base(vs), { liensMaj: 'liens-2' }], [base(vs, { version: 'verdicts-1' }), {}]]) {
    const j = jeu([ACHAT, REMB], bv, extra);
    assert.deepEqual([repli(j, 1).repli, repli(j, 2).repli], ['depense-non-deduite', 'recette-comptee']);
    assert.match(repli(j, 1).raison, /verdicts périmés/);
    assert.equal(j.verdicts_sha, null);
  }
  const frais = jeu([ACHAT, REMB], base([V(1, 'a-prouver'), V(2, 'a-prouver')]));
  assert.equal(frais.verdicts_sha, empreinteVerdicts([V(1, 'a-prouver'), V(2, 'a-prouver')]));
});

/** dépôt mémoire avec base des faits et journal injectés ; ordre des écritures noté */
function depotSuivi(/** @type {any[]} */ journal) {
  const ordre = /** @type {string[]} */ ([]);
  const s = stockageMemoire();
  const faits = creerFaits({ ...s, async inserer(/** @type {any} */ p) { ordre.push('faits'); return s.inserer(p); } });
  const d = Object.assign(depotMemoire([]), { faits, journalBanque: async () => ({ ok: true, lignes: journal }) });
  const ecrire = d.etatEcrire.bind(d);
  d.etatEcrire = async (/** @type {string} */ k, /** @type {any} */ v) => { ordre.push(k.split(':')[0]); return ecrire(k, v); };
  return { d, faits, ordre };
}

test('10. rangerBanque : verdicts recalculés AVANT le jeu, le jeu garde l\'empreinte des verdicts de CE passage ; liens en échec = jeu sans verdict', async () => {
  const journal = [J(1, '2025-03-10', -1000, 'PRLV VENDEUR TEST')]; // inventé
  const { d, faits, ordre } = depotSuivi(journal);
  d.etat.set('base-pieces-index:lmnp:2025', { ids: ['F1'], nb: { F1: 1 } });
  d.etat.set('base-pieces:lmnp:2025:F1', { fichier: 'F1', nom: 'f.pdf', pieces: [{ rang: 1, type: 'facture', vendeur: 'Vendeur Test', date: '2025-03-05', montant: 1000, montant_verifie: true }] }); // inventé
  const lignes = [{ id: id(1), compte: 'BQ1', date: '2025-03-10', montant: -1000, libelle: 'PRLV VENDEUR TEST', regle: 'r', type: 'piece', pcg: null, bien: null }]; // inventé
  const r = await rangerBanque({ an: AN, lignes }, { depot: d, porte: async () => ({ ok: true }), maintenant: () => 'passage-1' });
  assert.equal(r.ok, true); assert.equal(r.erreur_jeu, undefined);
  assert.ok(ordre.indexOf('base-verdicts') >= 0 && ordre.indexOf('base-verdicts') < ordre.indexOf('faits'), ordre.join(','));
  const vs = d.etat.get('base-verdicts:2025');
  assert.equal(vs.verdicts[0].verdict, 'reliee');
  const actif = await faits.jeuActif('classement', AN);
  assert.equal(actif.valeur.verdicts_sha, empreinteVerdicts(vs.verdicts));
  // recalcul des liens en échec : le jeu est rangé sans verdict (repli prudent, raison dite), jamais avec ceux d'avant
  const { d: d2, faits: f2 } = depotSuivi(journal);
  d2.etatPrefixe = async () => { throw new Error('base saturée'); };
  const r2 = await rangerBanque({ an: AN, lignes }, { depot: d2, porte: async () => ({ ok: true }), maintenant: () => 'passage-2' });
  assert.equal(r2.ok, false); assert.match(r2.erreur, /liens ou verdicts non calculés/);
  assert.equal((await f2.jeuActif('classement', AN)).valeur.verdicts_sha, null);
});

test('10 bis. chercher_base : verdicts changés après le jeu (noter_pieces) = jeu périmé, aucune ligne classée d\'après lui', async () => {
  const faits = creerFaits(stockageMemoire());
  const d = depotMemoire([]);
  const journal = [ACHAT];
  d.etat.set('base-banque:2025', { maj: 'banque-1', lignes: envoi(journal) });
  d.etat.set('base-liens:2025', { maj: 'liens-1', liens: [] });
  const bv = base([V(1, 'reliee', { pieces: ['f1#1'], montant_ocr: false, biens: [], domaines: ['lmnp'] })]);
  d.etat.set('base-verdicts:2025', bv);
  await rangerClassement(AN, envoi(journal), { faits, journal: async () => ({ ok: true, lignes: journal }), cfg: CFG, sources: [], verdicts: bv, banqueMaj: 'banque-1', liensMaj: 'liens-1' });
  const frais = await chercherClassement(AN, {}, '', faits, d);
  assert.equal(frais.enPlus.perime, false);
  assert.equal(frais.lignes[0].statut, 'piece-reliee');
  // noter_pieces : liens et verdicts recalculés (nouveau contenu), jeu non refait
  d.etat.set('base-liens:2025', { maj: 'liens-2', liens: [] });
  d.etat.set('base-verdicts:2025', { ...base([V(1, 'a-prouver')]), maj: 'liens-2' });
  const vieux = await chercherClassement(AN, {}, '', faits, d);
  assert.equal(vieux.enPlus.perime, true);
  assert.match(vieux.enPlus.note_perime, /périmé/);
  assert.equal(vieux.enPlus.complet, false);
  assert.equal(vieux.lignes[0].statut, 'piece-attendue');
  assert.equal(vieux.lignes[0].repli, 'depense-non-deduite');
  assert.match(vieux.lignes[0].verification, /périmé/);
});

test('11. remboursement partiel : jamais annule ; recette comptée et achat non déduit, tous deux listés', () => {
  const part = J(7, '2025-03-05', 2100, 'REMB MAGASIN FICTIF'); // inventé : moitié de l'achat
  const v = jugerLignes([{ ...ACHAT, id: id(1), type: 'piece' }, { ...part, id: id(7), type: 'piece' }], [], []).verdicts;
  assert.deepEqual(v.map((x) => x.verdict), ['a-prouver', 'a-prouver']);
  const j = jeu([ACHAT, part], base(v));
  assert.deepEqual([repli(j, 1).repli, repli(j, 7).repli], ['depense-non-deduite', 'recette-comptee']);
});

test('12. compteurs : repli_* = sommes des listes au centime ; compteurs par statut ; total des lignes conservé', () => {
  const vie = J(3, '2025-04-01', -1500, 'CB VIE FICTIVE'), rv = J(4, '2025-04-03', 1500, 'REMB MAGASIN VIE'); // inventé
  const a2 = J(8, '2025-06-01', -900, 'CB MAGASIN AUTRE'), a3 = J(9, '2025-06-02', -300, 'CB MAGASIN TROIS'), vr = J(10, '2025-06-03', 5000, 'VIR RECU FICTIF'); // inventé
  const a4 = J(11, '2025-06-04', -700, 'CB MAGASIN QUATRE'); // inventé
  const j = jeu([ACHAT, REMB, vie, rv, a2, a3, vr, a4], base([V(1, 'annule', { contrepartie: id(2) }), V(2, 'annule', { contrepartie: id(1) }), V(4, 'annule', { contrepartie: id(3) }),
    V(8, 'reliee', { montant_ocr: false, biens: [], domaines: ['lmnp'] }), V(9, 'perso', { domaines: ['societe-x'] }), V(10, 'a-prouver'), V(11, 'a-prouver')]));
  const c = j.compteurs;
  const somme = (/** @type {string} */ s) => j.repli.filter((/** @type {any} */ x) => x.repli === s).reduce((t, /** @type {any} */ x) => t + x.montant, 0);
  assert.equal(c.repli_depenses_centimes, somme('depense-non-deduite'));
  assert.equal(c.repli_recettes_centimes, somme('recette-comptee'));
  assert.equal(c.a_categoriser_centimes, somme('depense-a-categoriser'));
  assert.deepEqual([c.repli_depenses_non_deduites, c.a_categoriser, c.annulees, c.perso, c.hors_lmnp, c.repli_recettes_comptees], [1, 1, 2, 1, 1, 1]);
  assert.deepEqual([c.repli_depenses_centimes, c.a_categoriser_centimes, c.annulees_centimes, c.hors_lmnp_centimes, c.repli_recettes_centimes], [-700, -900, 0, -300, 5000]);
  assert.equal(c.repli_lignes, j.repli.length);
  // rien perdu : chaque ligne de type pièce est soit dans le repli, soit sortie avec son statut
  assert.equal(j.repli.length + j.sortis.length, j.lignes.filter((/** @type {any} */ l) => l.type === 'piece').length);
  const m = messageJeu({ ok: true, classement: { ecrites: 1, ...c, complet: false } }, (s) => s);
  assert.match(/** @type {any} */ (m).texte, /1 dépense\(s\) à catégoriser sur pièce, 2 annulée\(s\), 1 perso, 1 hors LMNP/);
});

test('décision 3 : crédit reliee (avoir) ou perso jamais traité en dépense ; statut à prouver du classement jamais écrasé par un verdict', () => {
  const avoir = jeu([REMB], base([V(2, 'reliee', { montant_ocr: false, biens: [], domaines: ['lmnp'] })]));
  assert.equal(repli(avoir, 2).repli, 'recette-comptee'); assert.equal(ligne(avoir, 2).statut, 'piece-reliee');
  assert.equal(avoir.compteurs.a_categoriser, 0);
  const autre = jeu([REMB], base([V(2, 'perso', { domaines: ['societe-x'] })]));
  assert.equal(ligne(autre, 2).statut, 'hors-lmnp'); assert.equal(ligne(autre, 2).repli, null);
  // envoi différent des règles : à prouver par le classement, un verdict reliee ne le change pas
  const lignes = envoi([ACHAT]).map((l) => ({ ...l, regle: 'autre' }));
  const j = jeuClassement(AN, { lignes, journal: [ACHAT], cfg: CFG, sources: [], verdicts: base([V(1, 'reliee', { montant_ocr: false, domaines: ['lmnp'] })]), banqueMaj: 'banque-1', liensMaj: 'liens-1' }, new Date()).jeu[1];
  assert.equal(ligne(j, 1).statut, 'a-prouver'); assert.equal(repli(j, 1).repli, 'depense-non-deduite');
});

test('quote-part : pièce d\'un bien à quote-part non prouvée = à catégoriser avec la raison « quote-part non prouvée »', () => {
  const j = jeu([ACHAT], base([V(1, 'reliee', { montant_ocr: false, biens: ['Bien Q'], domaines: ['lmnp'] })]), { biensQuotePart: ['bien q'] });
  assert.equal(repli(j, 1).repli, 'depense-a-categoriser');
  assert.match(repli(j, 1).raison, /quote-part de Bien Q non prouvée/);
  assert.equal(j.compteurs.quote_part_a_prouver, 1);
});

test('FAIBLE : version classement-jeu-4, statuts fermés avec chacun son message, sens de complet et pieces_attendues', async () => {
  assert.equal(VERSION_JEU_CLASSEMENT, 'classement-jeu-4');
  assert.ok(['verdict', 'pieces', 'entite'].every((c) => COLONNES.includes(c)));
  assert.deepEqual(STATUTS_CLASSEMENT, ['classee', 'a-prouver', 'piece-attendue', 'piece-reliee', 'annulee', 'perso', 'hors-lmnp']);
  // toutes les lignes de type pièce tranchées par le juge : pieces_attendues compte toujours les lignes de type pièce (catégorie à lire
  // sur la pièce, étape 5) ; pieces_sans_preuve = celles encore en pièce attendue ; complet reste faux tant qu'une ligne de type pièce existe
  const j = jeu([ACHAT, REMB], base([V(1, 'annule', { contrepartie: id(2) }), V(2, 'annule', { contrepartie: id(1) })]));
  assert.deepEqual([j.compteurs.pieces_attendues, j.compteurs.pieces_sans_preuve, j.classement_complet, j.complet], [2, 0, true, false]);
  // chercher_base : un message de vérification par statut, jamais vide, jamais montant vérifié hors « classee »
  const faits = creerFaits(stockageMemoire()), d = depotMemoire([]);
  const vie = J(3, '2025-04-01', -1500, 'CB VIE FICTIVE'), rv = J(4, '2025-04-03', 1500, 'REMB MAGASIN VIE'), a2 = J(8, '2025-06-01', -900, 'CB MAGASIN AUTRE'), a3 = J(9, '2025-06-02', -300, 'CB MAGASIN TROIS'); // inventé
  const journal = [ACHAT, REMB, vie, rv, a2, a3, J(12, '2025-07-01', -100, 'INCONNU')]; // inventé
  const bv = base([V(1, 'annule', { contrepartie: id(2) }), V(2, 'annule', { contrepartie: id(1) }), V(4, 'annule', { contrepartie: id(3) }), V(8, 'reliee', { montant_ocr: false, biens: [], domaines: ['lmnp'] }), V(9, 'perso', { domaines: ['societe-x'] })]);
  d.etat.set('base-banque:2025', { maj: 'banque-1', lignes: envoi(journal) }); d.etat.set('base-liens:2025', { maj: 'liens-1', liens: [] }); d.etat.set('base-verdicts:2025', bv);
  await rangerClassement(AN, envoi(journal), { faits, journal: async () => ({ ok: true, lignes: journal }), cfg: CFG, sources: [], verdicts: bv, banqueMaj: 'banque-1', liensMaj: 'liens-1' });
  const r = await chercherClassement(AN, {}, '', faits, d);
  const vus = new Map(r.lignes.map((/** @type {any} */ l) => [l.statut, l]));
  assert.deepEqual([...vus.keys()].sort(), ['a-prouver', 'annulee', 'classee', 'hors-lmnp', 'perso', 'piece-reliee']);
  const textes = new Set();
  for (const [s, l] of vus) { if (s === 'classee') { assert.equal(l.montant_verifie, true); continue; } assert.equal(l.montant_verifie, false); assert.ok(String(l.verification).length > 10, s); textes.add(l.verification); }
  assert.equal(textes.size, 5, 'un message par statut');
});
