// Action 75 (22/12/2026) : calendrier des obligations 2027 dans « Ma journée ». Écrit AVANT le code.
//  - chaque déclaration produite par l'appli ou citée par le plan B a au moins une échéance avec sa source ;
//  - les dates 2027 sont celles du calendrier fiscal publié ; une date sans publication reste « à confirmer », jamais inventée ;
//  - taxe de séjour, déclaration d'occupation et e-reporting ont leur ligne ; la CA12 et ses acomptes ne survivent pas à 2027.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { echeances } from '../api/_calendrier.js';
import { developper } from '../api/_agenda_societes.js';
import { CALENDRIER, FCI, PERSO } from '../api/_config.js';
import { calendrierDe } from '../api/_compta_etat.js';
import { periodiciteTVA } from '../api/_tva_declarations.js';

const PLANB = JSON.parse(readFileSync(new URL('../config/planb.json', import.meta.url), 'utf8'));
const JOUR = '2026-12-22';
const vue = (cal = CALENDRIER, jour = JOUR) => echeances(cal, jour, { perso: PERSO });
const parId = (r, id) => r.echeances.find((e) => e.id === id);
const lignes = (r) => [...r.echeances, ...r.sansObjet, ...r.aConfirmer];
const base = (cal, id) => cal.echeances.find((e) => e.id === id);

/** Déclarations (formulaire × échéance attendue) sans aucune ligne sourcée. */
function sansEcheance(cal) {
  const l = lignes(vue(cal));
  return cal.declarations.liste.flatMap((d) => d.echeances.filter((id) => {
    const p = id.replace(/-\d{4}$/, ''), an = id.slice(-5); // une règle développée garde le début et l'année de son échéance
    return !l.some((e) => (e.id === id || (base(cal, id)?.regle && e.id.startsWith(`${p}-`) && e.id.endsWith(an))) && e.source && (e.date || e.raison));
  }).map((id) => `${d.formulaire}:${id}`));
}

test('action 75 : chaque déclaration produite par l’appli a une échéance avec sa source', () => {
  assert.deepEqual(sansEcheance(CALENDRIER), []);
  const f = CALENDRIER.declarations.liste.map((d) => d.formulaire);
  for (const x of ['2031', '2033', '2065', '2572', '2571', 'CA3', '2561', '2777', 'DAS2', 'AG', 'greffe', 'CFE', 'taxe de séjour', '2042', '2042 C PRO', '2044', 'DRI', '3916', 'occupation', 'e-reporting']) assert.ok(f.includes(x), `${x} absent de la liste des déclarations`);
  for (const d of CALENDRIER.declarations.liste) {
    assert.ok(d.echeances.length, d.formulaire);
    if (d.preuve) assert.ok(existsSync(new URL(`../${d.preuve}`, import.meta.url)), `${d.formulaire} : ${d.preuve} n’existe pas`);
  }
});

test('action 75 : une échéance retirée ou sans source rend le contrôle rouge', () => {
  for (const d of CALENDRIER.declarations.liste) for (const id of d.echeances) {
    const sans = { ...CALENDRIER, echeances: CALENDRIER.echeances.filter((e) => e.id !== id) };
    assert.ok(sansEcheance(sans).includes(`${d.formulaire}:${id}`), `${id} retirée : contrôle resté vert`);
    const muette = { ...CALENDRIER, echeances: CALENDRIER.echeances.map((e) => (e.id === id ? { ...e, source: '' } : e)) };
    assert.ok(base(CALENDRIER, id).source, `${id} : source écrite dans la configuration`);
    if (!['das2', '2777', 'ifu', 'acompteCFE'].includes(base(CALENDRIER, id).obligation)) assert.ok(sansEcheance(muette).includes(`${d.formulaire}:${id}`), `${id} sans source : contrôle resté vert`);
  }
});

test('action 75 : tout formulaire cité par le plan B est dans la liste des déclarations', () => {
  const f = new Set(CALENDRIER.declarations.liste.map((d) => d.formulaire));
  const cites = new Set(Object.values(PLANB.declarations).flatMap((d) => String(d.titre).match(/\b(?:20[34]\d|2065|2571|2572|2561|2777|3916)\b|\bDRI\b|\bDAS2\b/g) || []));
  assert.ok(cites.size >= 6, 'le plan B est lu (garde contre un test vide)');
  assert.deepEqual([...cites].filter((x) => !f.has(x)), []);
});

test('action 75 : dates 2027 du calendrier fiscal publié (impots.gouv.fr/professionnel/calendrier-fiscal/2027-05)', () => {
  const r = vue();
  for (const id of ['liasse-lmnp-2026', 'liasse-fci-2026', 'liasse-chelsy-2026']) {
    assert.equal(parId(r, id).date, '2027-05-19', id);
    assert.equal(parId(r, id).confirmee, true, id);
    assert.match(parId(r, id).source, /calendrier-fiscal\/2027-05/, id);
  }
  assert.equal(parId(r, 'solde-is-2026').date, '2027-05-18');
  assert.equal(parId(r, 'solde-is-2026').confirmee, true);
  // la date des revenus des particuliers n'est pas publiée : elle reste une estimation, et le dit
  for (const id of ['revenus-2026', '2042cpro-lmnp-2026', 'revenus-gerant-fci-2026']) assert.equal(parId(r, id).estimee, true, id);
});

test('action 75 : TVA 2027 de la société au trimestre, avec la loi pour source, sans alerte bloquante au 01/01', () => {
  assert.equal(periodiciteTVA(FCI.tva, 2027, []).valeur, 'trimestrielle');
  assert.match(periodiciteTVA(FCI.tva, 2027, []).source, /impots\.gouv\.fr\/actualite\/le-regime-simplifie/);
  const r = vue(CALENDRIER, '2027-01-02');
  const t = r.echeances.filter((e) => e.obligation === 'tva' && e.qui.includes('FCI') && e.date); // lot 82 : la LMNP a ses propres lignes
  assert.deepEqual(t.map((e) => [e.date, e.applicabilite]), [['2027-01-15', "s'applique"], ['2027-04-15', "s'applique"], ['2027-07-15', "s'applique"], ['2027-10-15', "s'applique"]]);
  assert.deepEqual(r.alertes.filter((a) => /TVA/.test(a.quoi)), []);
});

test('action 75 : régime simplifié de TVA supprimé au 01/01/2027 : dernière CA12 le 4 mai, plus aucun acompte, puis CA3 au trimestre', () => {
  const e = (an) => ({ ...base(CALENDRIER, 'tva-fci-2027'), id: `tva-fci-${an}`, annee: an });
  const dates = (an) => echeances({ echeances: [e(an)] }, '2026-01-02', { societes: { FCI: { tva: { assujettie: true, periodicite: 'annuelle' } } } }).echeances;
  assert.deepEqual(dates(2027).map((x) => x.date), ['2027-04-15', '2027-05-04', '2027-07-15', '2027-10-15']);
  assert.ok(!dates(2027).some((x) => /acompte/.test(x.quoi)));
  assert.match(dates(2027).find((x) => x.date === '2027-05-04').quoi, /CA12 de 2026/);
  assert.ok(dates(2027).filter((x) => /CA3/.test(x.quoi)).every((x) => /supprimé/.test(developper(e(2027), { aujourdhui: JOUR, societes: { FCI: { tva: { periodicite: 'annuelle' } } }, dateLiasse: () => '2027-05-04', jourOuvre: (d) => d }).lignes.find((l) => l.id === x.id).sourcePeriodicite)));
  // 2028 : la déclaration des opérations de 2027 est une CA3 du 4e trimestre, plus une CA12
  assert.deepEqual(dates(2028).map((x) => x.date), ['2028-01-17', '2028-04-18', '2028-07-17', '2028-10-16']);
  // 2026 : ancien régime inchangé (acomptes de juillet et décembre)
  assert.equal(dates(2026).filter((x) => /acompte/.test(x.quoi)).length, 2);
});

test('action 75 : taxe de séjour mensuelle : une ligne par mois au 10 ; mois en retard regroupés en un seul rappel', () => {
  const m = CALENDRIER.echeances.filter((e) => e.obligation === 'taxeSejour' && e.regle === 'mensuelle' && e.annee === 2027);
  assert.equal(m.length, 1);
  const l = vue().echeances.filter((e) => e.id.startsWith(m[0].id.replace(/2027$/, '')) && e.id.endsWith('-2027'));
  assert.deepEqual(l.map((e) => e.date), Array.from({ length: 12 }, (_, i) => `2027-${String(i + 1).padStart(2, '0')}-10`));
  assert.match(l[0].quoi, /décembre 2026/); assert.match(l[1].quoi, /janvier 2027/); assert.match(l[11].quoi, /novembre 2027/);
  assert.ok(l.every((e) => e.source && e.applicabilite === "s'applique"));
  assert.equal(new Set(l.map((e) => e.id)).size, 12);
  const rappel = vue(CALENDRIER, '2027-03-15').aRappeler.filter((e) => e.id.startsWith(m[0].id.replace(/2027$/, '')) && e.etat === 'proche');
  assert.deepEqual(rappel.map((e) => e.date), ['2027-04-10']);
  // mois en retard : un seul rappel, le plus ancien, qui compte les autres ; la liste complète reste dans « echeances »
  const serie = (jour) => { const r = vue(CALENDRIER, jour); return [r.aRappeler.filter((e) => e.serie === l[0].serie && e.etat === 'en retard'), r.echeances.filter((e) => e.serie === l[0].serie && e.etat === 'en retard')]; };
  const [un, tous] = serie('2027-03-15');
  assert.equal(un.length, 1); assert.equal(un[0].date, tous[0].date); assert.equal(tous.length, 4); assert.match(un[0].quoi, /\(et 3 autres mois en retard\)$/);
  assert.match(serie('2027-01-15')[0][0].quoi, /\(et 1 autre mois en retard\)$/);
  assert.doesNotMatch(serie('2026-12-22')[0][0].quoi, /en retard\)/);
});

test('règle mensuelle : un mois fait est marqué seul ; mois limités ; règle mal écrite refusée', () => {
  const e = { id: 'x-2027', quoi: 'Déclarer', qui: ['LMNP'], regle: 'mensuelle', annee: 2027, jour: 10, mois: [10, 11, 12], confirmee: true, source: 's', faits: { 10: '2027-10-04' } };
  const r = echeances({ echeances: [e] }, '2027-10-20');
  assert.deepEqual(r.echeances.map((x) => [x.id, x.etat]), [['x-10-2027', 'faite'], ['x-11-2027', 'proche'], ['x-12-2027', 'à venir']]);
  for (const faux of [{ jour: 31 }, { jour: undefined }, { mois: [13] }, { mois: [] }, { annee: undefined }]) assert.deepEqual(echeances({ echeances: [{ ...e, ...faux }] }, '2027-10-20').sansDate, ['x-2027'], JSON.stringify(faux));
});

test('action 75 : une commune sans date publiée reste « à confirmer », sans date', () => {
  const c = vue().aConfirmer.filter((e) => e.obligation === 'taxeSejour');
  assert.ok(c.length >= 1);
  assert.ok(c.every((e) => e.raison && e.source));
});

test('action 75 : déclaration d’occupation au 30/06/2027 ; e-reporting visé le 9 (« avant le 10 »), à partir d’octobre 2027', () => {
  const r = vue();
  assert.equal(parId(r, 'occupation-2027').date, '2027-06-30');
  assert.match(parId(r, 'occupation-2027').source, /1418/);
  const e = r.echeances.filter((x) => x.obligation === 'eReporting');
  assert.deepEqual(e.map((x) => x.date), ['2027-10-09', '2027-11-09', '2027-12-09']);
  assert.match(e[0].quoi, /septembre 2027/);
  assert.ok(e.every((x) => x.estimee && /e-reporting/.test(x.source)));
});

test('action 75 : l’Agenda montre les nouvelles lignes avec leur lien et qui les fait', async () => {
  const l = (await calendrierDe('lmnp', { auj: JOUR })).calendrier.filter((e) => /taxe de séjour/i.test(e.quoi) && e.date >= '2027-01-01');
  assert.equal(l.length, 12);
  assert.ok(l.every((e) => e.lien && e.quiFait && e.source));
  const f = (await calendrierDe('fci', { auj: JOUR })).calendrier.filter((e) => /e-reporting/i.test(e.quoi));
  assert.equal(f.length, 3); assert.ok(f.every((e) => e.quiFait));
});
