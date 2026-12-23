// Lot chelsy-qp-ag (docs/lancements/LOT-chelsy-qp-ag.json) : quote-part N-1 d'une SCI rattachée à l'exercice de l'AG qui l'attribue,
// prouvée par le PV lu par deux agents (fait « pv-sci »). Noms, SIREN, montants, dates et empreintes inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { controlerLectureCitee } from '../compta/faits/fait-lu.js';
import { fusionnerLectures, faitEnregistre, lireCle } from '../compta/faits/fait-enregistre.js';
import { quotesPartsLues } from '../compta/faits/od-fin.js';
import { correctionsFiscales } from '../compta/faits/corrections-fiscales.js';
import { noterFaitLu } from '../api/_compta_fait_lu.js';
import { clePiece } from '../api/_verite.js';
import { CLE_TEXTE } from '../api/_compta_base.js';

const SHA = 'b'.repeat(64), MAINTENANT = new Date('2031-06-01T12:00:00Z');
// texte d'un PV inventé, ligne de l'entité coupée sur deux lignes comme dans un PDF
const TEXTE = [
  'SCI DES ESSAIS', 'Société civile immobilière', '123 456 789 RCS PARIS',
  'PROCÈS-VERBAL DES DÉLIBÉRATIONS DE', "L'ASSEMBLÉE GÉNÉRALE ORDINAIRE ANNUELLE", 'DU 15 MAI 2030',
  "L'Assemblée Générale, après avoir entendu la lecture du rapport de gestion, approuve les", "comptes annuels de l'exercice clos le 31 décembre 2029 tels qu'ils lui ont été présentés.",
  'Cette résolution est adoptée à l\'unanimité.',
  "Conformément à la proposition de la gérance, l'Assemblée Générale constate que les comptes", "de l'exercice clos le 31 décembre 2029 font apparaître un bénéfice de 1 000,00 euros, qu'elle", // inventé
  'Attribué en totalité aux associés au prorata de leurs droits dans le capital',
  'Société ENT ESSAI,', 'titulaire de 25 parts sociales, soit 250,00 euros', // inventé
  'Société AUTRE ASSOCIEE,', 'titulaire de 75 parts sociales, soit 750,00 euros', // inventé
  'Les sommes ainsi attribuées aux associés seront portées au crédit des comptes courants ouverts', 'au nom de chacun des associés dans les écritures sociales.',
  "Cette résolution est adoptée à l'unanimité.",
].join('\n');
const c = (/** @type {string} */ champ, /** @type {string} */ phrase, /** @type {string} */ imprime = '') => ({ champ, page: 2, phrase, ...(imprime ? { imprime } : {}) });
const ATTRIB = "Les sommes ainsi attribuées aux associés seront portées au crédit des comptes courants ouverts au nom de chacun des associés dans les écritures sociales. Cette résolution est adoptée à l'unanimité.";
const LIGNE = 'Société ENT ESSAI, titulaire de 25 parts sociales, soit 250,00 euros'; // inventé
function lec(/** @type {string} */ agent, /** @type {(l: any) => void} */ change = () => {}) {
  const l = { sorte: 'pv-sci', entite: 'ENT', exercice: 2029, fichier: { id: 'f-invente', nom: 'pv.pdf', empreinte: SHA }, page: 2, lu_par: { agent, date: '2031-05-30T10:00:00Z' },
    valeurs: { denomination: 'SCI DES ESSAIS', siren: '123456789', exercice_au: '2029-12-31', resultat_net: 100000, date_decision: '2030-05-15', decision: 'approuve', associe: 'Société ENT ESSAI', parts: 25, quote_part: 25000, attribution: 'associes' },
    citations: [c('denomination', 'SCI DES ESSAIS'), c('siren', '123 456 789 RCS PARIS', '123 456 789'), c('exercice_au', "approuve les comptes annuels de l'exercice clos le 31 décembre 2029", '31 décembre 2029'),
      c('resultat_net', "les comptes de l'exercice clos le 31 décembre 2029 font apparaître un bénéfice de 1 000,00 euros", '1 000,00'), // inventé
      c('date_decision', "PROCÈS-VERBAL DES DÉLIBÉRATIONS DE L'ASSEMBLÉE GÉNÉRALE ORDINAIRE ANNUELLE DU 15 MAI 2030", '15 MAI 2030'),
      c('decision', "approuve les comptes annuels de l'exercice clos le 31 décembre 2029"), c('associe', LIGNE), c('parts', 'Société ENT ESSAI, titulaire de 25 parts sociales', '25'), c('quote_part', LIGNE, '250,00'), c('attribution', ATTRIB)] };
  change(l);
  return l;
}
const remplace = (/** @type {string} */ k, /** @type {any} */ v, /** @type {string} */ phrase, /** @type {string} */ imprime = '') => (/** @type {any} */ l) => { l.valeurs[k] = v; l.citations = [...l.citations.filter((/** @type {any} */ x) => x.champ !== k), c(k, phrase, imprime)]; };

test('qp-ag-1 : lecture d\'un PV de SCI contrôlée contre le texte ; ligne coupée sur deux lignes retrouvée ; fait rangé, clé pv-sci', async () => {
  assert.deepEqual(controlerLectureCitee(lec('un'), TEXTE), []);
  const m = new Map(/** @type {[string, any][]} */ ([[clePiece(SHA), { fichiers: { 'f-invente': {} } }], [CLE_TEXTE + SHA, { origine: 'texte', complet: true, texte: TEXTE }]]));
  const base = { inserer: async (/** @type {[string, any][]} */ p) => { const n = new Set(); for (const [k, v] of p) if (!m.has(k)) { m.set(k, structuredClone(v)); n.add(k); } return n; }, lire: async (/** @type {string[]} */ ks) => new Map(ks.filter((k) => m.has(k)).map((k) => [k, structuredClone(m.get(k))])) };
  const r = await noterFaitLu({ a: lec('un'), b: lec('deux') }, { base, porte: async () => {}, maintenant: MAINTENANT, entites: ['ENT'] });
  assert.deepEqual(r, { ok: true, cle: `enregistre:ent:2029:pv-sci:${SHA}`, texte_verifie: true });
  assert.deepEqual(lireCle(r.cle), { entite: 'ent', exercice: 2029, sorte: 'pv-sci', empreinte: SHA });
});

test('qp-ag-2 : refus à la lecture : ligne d\'un autre associé, attribution sans vote ou en projet, report, parts fausses, signe contraire, SIREN absent', () => {
  const err = (/** @type {any} */ f) => controlerLectureCitee(lec('un', f), TEXTE).join(' ; ');
  const AUTRE = 'Société AUTRE ASSOCIEE, titulaire de 75 parts sociales, soit 750,00 euros'; // inventé
  assert.match(err(remplace('quote_part', 75000, AUTRE, '750,00')), /ne nomme pas l'entité/);
  assert.match(err(remplace('parts', 75, AUTRE, '75')), /ne nomme pas l'entité/);
  assert.match(err(remplace('associe', 'Société AUTRE ASSOCIEE', AUTRE)), /entité demandée/);
  assert.match(err(remplace('attribution', 'associes', 'Les sommes ainsi attribuées aux associés seront portées au crédit des comptes courants ouverts')), /attribution aux associés adoptée non affirmée/);
  assert.match(err(remplace('attribution', 'associes', 'Projet : les sommes attribuées aux associés. Cette résolution est adoptée')), /non affirmée/);
  assert.match(err(remplace('attribution', 'associes', 'les sommes attribuées aux associés et en report à nouveau. Cette résolution est adoptée')), /non affirmée/);
  assert.match(err(remplace('attribution', 'reserve', ATTRIB)), /non affirmée/);
  assert.match(err(remplace('parts', 26, 'Société ENT ESSAI, titulaire de 25 parts sociales', '25')), /≠|autre valeur/);
  assert.match(err(remplace('parts', 25, LIGNE, '25')), /morceau d'un nombre/); // 25 aussi dans 250,00 : citer la ligne sans le montant
  assert.match(err(remplace('date_decision', '2030-05-15', 'FEUILLE DE PRESENCE ASSEMBLEE DU 15 MAI 2030', '15 MAI 2030')), /autre valeur/);
  const sansSiren = lec('un', (l) => { delete l.valeurs.siren; l.citations = l.citations.filter((/** @type {any} */ x) => x.champ !== 'siren'); });
  assert.equal(fusionnerLectures(sansSiren, { ...structuredClone(sansSiren), lu_par: { agent: 'deux', date: '2031-05-30T10:00:00Z' } }, MAINTENANT).ok, false);
  const contraire = lec('un', (l) => { l.valeurs.quote_part = -25000; });
  assert.match(String(/** @type {any} */ (fusionnerLectures(contraire, { ...structuredClone(contraire), lu_par: { agent: 'deux', date: '2031-05-30T10:00:00Z' } }, MAINTENANT)).raison), /signe contraire/);
});

// --- journal : preuve par le PV ---
const C = { produit: '761000', charge: '655000' };
const fait = (/** @type {any} */ o = {}) => {
  const f = /** @type {any} */ (fusionnerLectures(lec('un'), lec('deux'), MAINTENANT));
  return { cle: f.cle, valeur: { ...f.fait, texte_verifie: true, ...o } };
};
const STATUTS = { lus: true, clause_cloture: false, date: '2020-01-01', source: 'statuts inventés lus, art. 9' };
const PV = { 2029: [{ sha256: SHA, page: 3, date_vue: '2031-05-31', source: 'signatures vues à l\'image page 3 (inventé)' }] };
const sciCfg = (/** @type {any} */ o = {}) => ({ id: 's1', compte_courant: '455010', siren: '123456789', statuts: STATUTS, pv: PV, ...o });
const lu = (/** @type {any} */ o = {}) => ({ id: 's1', fait: 'fait:x', exercice: '2030-12-31', resultat_n1: 100000, ir: true, parts: 25, parts_total: 100, affectation_lue: true, ...o });
const FEC = [{ compte_fec: '761000', champs: { debit: 0, credit: 12345 } }, { compte_fec: '455010', champs: { debit: 54321, credit: 0 } }]; // inventé
const q = (/** @type {any} */ o = {}) => quotesPartsLues({ an: 2030, comptes: C, sci: [o.sci || sciCfg()], jeu: { sci: [o.lu || lu()], a_prouver: [] }, rattachement: 'rattachement' in o ? o.rattachement : 'decision-ag',
  pvSci: o.pvSci || [fait()], entite: 'ENT', fecN1: 'fec' in o ? o.fec : FEC, alternatives: { 455010: ['267010'] }, raisonCompte: { 455010: 'nature du compte courant à prouver (inventé)' }, maintenant: MAINTENANT });

test('qp-ag-3 : tout lu → OD datée du jour de l\'AG, produit « prouve », compte courant et écriture « a-prouver », statut prouvé sur le produit seul, réserve et limite affichées', () => {
  const r = q({ sci: sciCfg({ pv: { 2029: [{ ...PV[2029][0], reserve: 'feuille de présence datée autrement (inventé)' }] } }), pvSci: [fait({ limite: 'date de signature non imprimée' })] });
  const [o] = r.od;
  assert.equal(o.date, '2030-05-15'); assert.equal(o.statut, 'a-prouver'); assert.match(o.raison, /^nature du compte courant/);
  assert.deepEqual(o.lignes.map((/** @type {any} */ l) => [l.compte, l.debit, l.credit, l.statut]), [['455010', 25000, 0, 'a-prouver'], ['761000', 0, 25000, 'prouve']]);
  assert.match(o.lignes[0].raison, /nature du compte courant/);
  assert.match(o.raison, /PV de l'AG du 2030-05-15 lu.*réserve : feuille de présence.*limite de la lecture : date de signature/);
  assert.deepEqual(r.statuts, [{ sci: 's1', statut: 'prouve', raison: o.lignes[1].raison, comptes: ['761000'] }]);
});

test('qp-ag-4 : chaque condition manquante → comportement d\'avant (31/12, « a-prouver ») avec la raison nommée', () => {
  const pas = (/** @type {any} */ o, /** @type {RegExp} */ re) => {
    const r = q(o);
    assert.equal(r.od.length, 1); assert.equal(r.od[0].date, '2030-12-31'); assert.equal(r.od[0].statut, 'a-prouver');
    assert.match(r.od[0].raison, re); assert.equal(r.statuts[0].statut, 'a-prouver');
  };
  pas({ sci: sciCfg({ pv: undefined }) }, /aucun PV sur les comptes 2029/);
  pas({ sci: sciCfg({ pv: { 2029: [PV[2029][0], { ...PV[2029][0], sha256: 'c'.repeat(64) }] } }) }, /plusieurs PV/);
  pas({ sci: sciCfg({ statuts: undefined }) }, /statuts/);
  pas({ sci: sciCfg({ statuts: { ...STATUTS, clause_cloture: true } }) }, /statuts/);
  pas({ sci: sciCfg({ statuts: { ...STATUTS, date: '2030-02-01' } }) }, /statuts/);
  pas({ pvSci: [] }, /fait enregistré absent/);
  pas({ pvSci: [fait({ accord: false })] }, /accord absent/);
  pas({ pvSci: [fait({ lu_par: [{ agent: 'un', date: '2031-05-30T10:00:00Z' }, { agent: 'un', date: '2031-05-30T10:00:00Z' }] })] }, /deux agents/);
  pas({ pvSci: [fait({ texte_verifie: false })] }, /texte du PDF non vérifié/);
  pas({ sci: sciCfg({ pv: { 2029: [{ ...PV[2029][0], sha256: 'c'.repeat(64) }] } }) }, /fait enregistré absent|fichier changé/);
  pas({ sci: sciCfg({ pv: { 2029: [{ ...PV[2029][0], source: '' }] } }) }, /signature non vue/);
  pas({ sci: sciCfg({ pv: { 2029: [{ ...PV[2029][0], date_vue: '2030-05-01' }] } }) }, /signature non vue/);
  pas({ sci: sciCfg({ pv: { 2029: [{ ...PV[2029][0], date_vue: '2031-07-01' }] } }) }, /signature non vue/);
  pas({ sci: sciCfg({ siren: '987654321' }) }, /SIREN/);
  pas({ pvSci: [fait({ valeurs: { ...fait().valeur.valeurs, date_decision: '2031-01-10' } })] }, /hors de l'exercice 2030/);
  pas({ lu: lu({ resultat_n1: 100100 }), pvSci: [fait()] }, /résultat du PV ≠/);
  pas({ lu: lu({ parts: 24 }) }, /parts imprimées/);
  pas({ lu: lu({ parts_total: 101 }) }, /quote-part du PV ≠/);
  pas({ fec: null }, /FEC N-1 absent/);
  pas({ fec: [{ compte_fec: '761000', champs: { debit: 0, credit: 25000 } }] }, /doublon/);
  pas({ fec: [{ compte_fec: '7611', champs: { debit: 0, credit: 25080 } }] }, /doublon/); // arrondi, sous-compte (inventé)
  pas({ fec: [{ compte_fec: '267010', champs: { debit: 24950, credit: 0 } }] }, /doublon/); // compte alternatif (inventé)
});

test('qp-ag-5 : perte jamais prouvée ; option absente = comportement d\'avant ; statut à prouver limité aux comptes de son sens', () => {
  const perte = q({ lu: lu({ resultat_n1: -100000 }), pvSci: [fait({ valeurs: { ...fait().valeur.valeurs, resultat_net: -100000, quote_part: -25000 } })] });
  assert.equal(perte.od[0].statut, 'a-prouver'); assert.match(perte.od[0].raison, /perte : mise à la charge définitive/);
  assert.deepEqual(perte.statuts[0].comptes, ['455010', '655000']);
  const sans = q({ rattachement: null });
  assert.equal(sans.od[0].date, '2030-12-31'); assert.equal(sans.od[0].statut, 'a-prouver');
  assert.equal(sans.od[0].raison, 'montant lu dans les comptes de la SCI ; exercice de rattachement (N ou N-1) à prouver : statuts et décision d\'affectation non lus');
  assert.deepEqual(sans.statuts[0].comptes, ['455010', '761000']);
  assert.deepEqual(quotesPartsLues({ an: 2030, comptes: C, sci: [sciCfg()], jeu: null }).statuts[0].comptes, ['455010', '761000', '655000']);
});

test('qp-ag-6 : faitEnregistre revalide un fait faux rangé (champ manquant) ; correction fiscale N-1 sans « PV non lu » quand le PV est lu', () => {
  const f = fait(); delete f.valeur.valeurs.attribution;
  assert.match(String(faitEnregistre([f], 'ENT', 2029, 'pv-sci', SHA, MAINTENANT).raison), /attribution/);
  const ok = q(), cfg = { od: { sci: { produit: '761000', charge: '655000', liste: [{ id: 's1', compte_courant: '455010' }] } } };
  const jeu = { sci: [{ ...lu(), rf_associe: 3 }], a_prouver: [] };
  const journal = (/** @type {any} */ od) => ({ sources: { sci: 'jeu:sci' }, ecritures: od.map((/** @type {any} */ x) => ({ source: x.source, lignes: x.lignes.map((/** @type {any} */ y) => ({ ...y, statut: y.statut || x.statut, raison: y.raison || x.raison })) })) });
  const n1 = correctionsFiscales({ an: 2030, cfg, journal: journal(ok.od), sci: jeu, sciCle: 'jeu:sci' }).lignes.find((l) => l.motif === 'sci-n1');
  assert.equal(n1?.case, '350'); assert.doesNotMatch(String(n1?.raison), /de la SCI non lu/); assert.match(String(n1?.raison), /^PV de l'AG du 2030-05-15 lu .*prouvés .* ; imposition en N-1 non contrôlée/);
  const avant = correctionsFiscales({ an: 2030, cfg, journal: journal(q({ rattachement: null }).od), sci: jeu, sciCle: 'jeu:sci' }).lignes.find((l) => l.motif === 'sci-n1');
  assert.match(String(avant?.raison), /PV de l'AG 2030 sur les comptes 2029 de la SCI non lu/);
});
