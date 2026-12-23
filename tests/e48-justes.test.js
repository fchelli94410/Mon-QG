// Lot e48-1 (fiche docs/lancements/LOT-e48-1.json) : lecture « X justes sur Y » (api/_compta_justes.js) et page /justes (rendu pur).
// Données inventées : aucun montant, nom ni compte réel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { etatJustes, perimeLu } from '../api/_compta_justes.js';
import { justes } from '../compta/preuves/justes-liasse.js';
import { contenuLiasse } from '../api/_compta_liasse_suivi.js';
import { LIASSE_CASES, idCase } from '../compta/faits/liasse-cases.js';
import { VERSION_LIASSE_ENTITE } from '../compta/faits/liasse-entite.js';
import '../public/justes.js';

const J = 'jeu:journal-zeta:2025:aaa', P = 'jeu:liasse-zeta:2025:bbb', R = 'jeu:releves-zeta:2025:ccc', L = 'jeu:liasse-appli-zeta:2025:ddd';
const IDS = LIASSE_CASES.cases.map((c) => idCase(c.formulaire, c.case));

/** jeu de liasse d'une société inventée : les 3 premières cases justes (la 1re à 0 €), le reste à prouver */
function jeuSociete() {
  const cases = Object.fromEntries(IDS.map((id, i) => [id, i < 3 ? { appli: i === 0 ? 0 : 10 + i, imprime: i === 0 ? 0 : 10 + i, statut: 'juste', raison: null } : { appli: null, imprime: 5, statut: 'a-prouver', raison: 'compte à prouver' }]));
  return { version_code: VERSION_LIASSE_ENTITE, sources: { journal: J, liasse: P }, cases, causes_globales: ['cause commune inventée'] };
}

/** base des faits inventée : jeux actifs par robot ; journal qui cite ses relevés */
function faitsDe(actifs) {
  return { async jeuActif(robot, an) { return actifs[`${robot}:${an}`] || null; } };
}
const actifsSociete = (releves = R) => ({
  'liasse-appli-zeta:2025': { cle: L, valeur: jeuSociete() },
  'journal-zeta:2025': { cle: J, valeur: { sources: { releves: R, fiches: 3 } } },
  'liasse-zeta:2025': { cle: P, valeur: {} },
  'releves-zeta:2025': { cle: releves, valeur: {} }
});

test('E48-1 société : X justes sur Y = justes() de la métrique 13, dont 0 €, cases justes et à prouver', async () => {
  const f = faitsDe(actifsSociete());
  const r = await etatJustes('zeta', 2025, { faits: f, depot: null });
  const m13 = justes(jeuSociete());
  assert.equal(r.justes, m13.jeu.prouvees_journal.length);
  assert.equal(r.justes, 3);
  assert.equal(r.total, m13.total);
  assert.equal(r.total, IDS.length);
  assert.equal(r.dont_zero, 1);
  assert.equal(r.a_jour, true);
  assert.deepEqual(r.causes_globales, ['cause commune inventée']);
  assert.equal(r.cases.length, IDS.length);
  assert.equal(r.cases.filter((c) => c.etat === 'juste').length, 3);
  const ap = r.cases.find((c) => c.etat === 'a-prouver');
  assert.equal(ap.raison, 'compte à prouver');
  assert.equal(ap.cabinet, 5);
});

test('E48-2 société : relevés rangés à nouveau depuis le journal (source d\'une source) = périmé, aucune case juste', async () => {
  const r = await etatJustes('zeta', 2025, { faits: faitsDe(actifsSociete('jeu:releves-zeta:2025:zzz')), depot: null });
  assert.equal(r.a_jour, false);
  assert.equal(r.justes, 0);
  assert.equal(r.justes_calcul, 3);
  assert.match(r.raisons_perime.join(), /releves-zeta/);
  assert.ok(r.cases.every((c) => c.etat === 'a-prouver'));
  assert.match(r.cases[0].raison, /calcul périmé/);
});

test('E48-3 société : journal rangé à nouveau (a_jour de chercherLiasseEntite) = périmé', async () => {
  const a = actifsSociete(); a['journal-zeta:2025'] = { cle: 'jeu:journal-zeta:2025:neuf', valeur: { sources: {} } };
  const r = await etatJustes('zeta', 2025, { faits: faitsDe(a), depot: null });
  assert.equal(r.a_jour, false);
  assert.equal(r.justes, 0);
});

test('E48-4 perso, liasse absente, base non branchée, jeu illisible', async () => {
  assert.equal((await etatJustes('perso', 2025, { faits: null, depot: null })).sans_liasse, true);
  const abs = await etatJustes('zeta', 2024, { faits: faitsDe({}), depot: null });
  assert.equal(abs.absente, true);
  assert.equal(abs.justes, undefined);
  assert.match((await etatJustes('zeta', 2025, { faits: null, depot: null })).erreur, /pas branchée/);
  const ill = await etatJustes('zeta', 2025, { faits: faitsDe({ 'liasse-appli-zeta:2025': { cle: L, valeur: { forme: 'inconnue' } } }), depot: null });
  assert.match(ill.erreur, /illisible/);
});

/** location meublée inventée : 2 cases prouvées (une sans écriture), une lu-cabinet, une à prouver */
function baseLiasse() {
  return { version: 'v', cases: [
    { formulaire: '2033-B', case: '209', statut: 'prouvee', prouve_centimes: 0, fec_centimes: 0 },
    { formulaire: '2033-A', case: '010', statut: 'prouvee', cabinet: 7 },
    { formulaire: '2033-B', case: '214', statut: 'lu-cabinet', fec_centimes: 700, causes: [{ cause: 'lu au FEC du cabinet seulement' }] },
    { formulaire: '2033-B', case: '218', statut: 'a-prouver', prouve_centimes: 900, fec_centimes: 900 }
  ] };
}

test('E48-5 location meublée : prouvee seulement = juste ; lu-cabinet à prouver ; montant de l\'appli seulement si prouvee', async () => {
  const l = baseLiasse();
  const f = faitsDe({ 'liasse:2025': { cle: 'jeu:liasse:2025:eee', valeur: contenuLiasse(l) } });
  const r = await etatJustes('lmnp', 2025, { faits: f, depot: {}, liasseFraiche: async () => ({ l, fr: { ok: true } }) });
  assert.equal(r.justes, 2);
  assert.equal(r.justes, justes(contenuLiasse(l)).jeu.prouvees_journal.length);
  assert.equal(r.total, 4);
  assert.equal(r.dont_zero, 1);
  const lc = r.cases.find((c) => c.case === '2033-B|214');
  assert.equal(lc.etat, 'a-prouver');
  assert.match(lc.raison, /FEC du cabinet/);
  assert.equal(r.cases.find((c) => c.case === '2033-B|218').appli, null);
  assert.equal(r.cases.find((c) => c.case === '2033-A|010').cabinet, 7, '2033-A : montant du cabinet en euros (champ cabinet)');
  assert.equal(lc.cabinet, 7, '2033-B : FEC en centimes arrondi à l\'euro');
  const sans = await etatJustes('lmnp', 2025, { faits: f, depot: {}, liasseFraiche: async () => ({ l: null, fr: { ok: false, raison: 'absente' } }) });
  assert.equal(sans.absente, true);
});

test('E48-6 location meublée : liasse périmée (liasseAJour) ou jeu « liasse » en désaccord = aucune case juste', async () => {
  const l = baseLiasse();
  const f = faitsDe({ 'liasse:2025': { cle: 'jeu:liasse:2025:eee', valeur: contenuLiasse(l) } });
  const p = await etatJustes('lmnp', 2025, { faits: f, depot: {}, liasseFraiche: async () => ({ l, fr: { ok: false, raison: 'perimee' } }) });
  assert.equal(p.justes, 0); assert.equal(p.justes_calcul, 2); assert.match(p.raisons_perime.join(), /dernières sources/);
  const a = await etatJustes('lmnp', 2025, { faits: f, depot: {}, liasseFraiche: async () => ({ l, fr: { ok: false, raison: 'absente' } }) });
  assert.match(a.raisons_perime.join(), /à recalculer/);
  const autre = { ...l, cases: l.cases.map((x) => (x.case === '010' ? { ...x, statut: 'a-prouver' } : x)) };
  const d = await etatJustes('lmnp', 2025, { faits: f, depot: {}, liasseFraiche: async () => ({ l: autre, fr: { ok: true } }) });
  assert.equal(d.justes, 0); assert.match(d.raisons_perime.join(), /jeu « liasse » différent/);
});

test('E48-7 perimeLu : sources des sources lues, boucle évitée', async () => {
  assert.equal(await perimeLu(faitsDe(actifsSociete()), jeuSociete()), null);
  assert.equal(await perimeLu(faitsDe(actifsSociete('jeu:releves-zeta:2025:x')), jeuSociete()), 'releves-zeta');
  const boucle = { 'a:2025': { cle: 'jeu:a:2025:1', valeur: { sources: { b: 'jeu:b:2025:1' } } }, 'b:2025': { cle: 'jeu:b:2025:1', valeur: { sources: { a: 'jeu:a:2025:1' } } } };
  assert.equal(await perimeLu(faitsDe(boucle), { sources: { a: 'jeu:a:2025:1' } }), null);
});

test('E48-8 route : vue=justes sans année = 400, entité inconnue = 400', async () => {
  const { opComptaEtat } = await import('../api/_compta_etat.js');
  const appel = async (url) => { let s = 0, c = null; await opComptaEtat({ url, method: 'GET', headers: {} }, {}, { send: (_r, st, corps) => { s = st; c = corps; }, guard: () => true }); return { s, c }; };
  assert.deepEqual(await appel('/api/compta-etat?s=lmnp&vue=justes'), { s: 400, c: { erreur: 'année manquante' } });
  assert.equal((await appel('/api/compta-etat?s=inconnue&an=2025&vue=justes')).s, 400);
});

test('E48-9 page : en tête, périmé, absente, illisible, détail d\'une case', () => {
  const { corps } = globalThis.Justes;
  const d = { a_jour: true, justes: 1, justes_calcul: 1, dont_zero: 1, total: 2, causes_globales: [], cases: [
    { case: 'F|1', libelle: 'Case un', etat: 'juste', statut_calcul: 'juste', appli: 0, cabinet: 0, raison: null },
    { case: 'F|2', libelle: '<b>deux</b>', etat: 'a-prouver', statut_calcul: 'a-prouver', appli: null, cabinet: 5, raison: 'compte à prouver' }] };
  const h = corps(d, 'tout', 'F|2');
  assert.match(h, /1 juste sur 2/); assert.match(h, /dont 1 à 0 €/); assert.ok(!h.includes('<b>deux</b>'));
  assert.match(h, /data-det="F\|2"/); assert.match(h, /compte à prouver/); assert.match(h, /pas encore reliées/);
  assert.ok(!corps(d, 'juste', null).includes('F|2'));
  const p = corps({ ...d, a_jour: false, justes: 0, justes_calcul: 1, raisons_perime: ['relevés changés'], cases: d.cases.map((c) => ({ ...c, etat: 'a-prouver' })) }, 'tout', null);
  assert.match(p, /0 juste sur 2 · périmé/); assert.match(p, /relevés changés/);
  assert.match(corps({ absente: true, note: 'pas de liasse rangée' }, 'tout', null), /pas de liasse rangée/);
  assert.match(corps({ cases: 'x' }, 'tout', null), /réponse illisible/);
  assert.match(corps({ muet: true }, 'tout', null), /Réessayer/);
});
