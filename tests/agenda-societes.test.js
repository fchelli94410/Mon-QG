// T12 (Agenda 2, 06/12/2026) : chaque obligation de FCI et de Chelsy a une échéance datée, ou une ligne « sans objet » /
// « à confirmer » motivée ; périodicité de TVA inconnue = alerte (bloquante dès le 01/01) ; acomptes d'IS seulement si l'IS
// de référence dépasse 3 000 € (15/03 : IS N-2 ; 15/06 à 15/12 : IS N-1) ; une ligne « à confirmer » n'est jamais ferme ; chaque échéance a sa source et dit si elle est confirmée.
import { TEMOIN } from '../api/_controle_quotidien.js';
const sourcesTemoin = async () => JSON.parse(JSON.stringify(TEMOIN)); // V4 : contrôle quotidien sur le jeu témoin (aucun réseau)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { echeances } from '../api/_calendrier.js';
import { SEUIL_ACOMPTES_IS, developper } from '../api/_agenda_societes.js';
import { CALENDRIER, PERSO, FCI } from '../api/_config.js';
import { jugerNuit, bilanNuit } from '../api/_bilan_nuit.js';
import { readFileSync } from 'node:fs';

const ob = CALENDRIER.obligationsSocietes;
const avec = (fci, chelsy = {}) => ({ FCI: fci, Chelsy: chelsy });
// action 75 (22/12/2026) : 2027 est écrit dans config/fci.json ; ces tests gardent le cas d'une année pas encore écrite
const sans2027 = { FCI: { ...FCI, tva: { ...FCI.tva, periodiciteLue: Object.fromEntries(Object.entries(FCI.tva.periodiciteLue).filter(([an]) => an !== '2027')) } } };
const regle = (id) => CALENDRIER.echeances.filter((e) => e.id === id);

/** Obligations (société × obligation) sans échéance datée ni ligne « sans objet » / « à confirmer » motivée. */
function obligationsOrphelines(cal, r) {
  const lignes = [...r.echeances, ...r.sansObjet, ...r.aConfirmer];
  const couvre = (s, o) => lignes.some((e) => e.obligation === o && (e.qui || []).includes(s) && (e.date || e.raison));
  return cal.obligationsSocietes.societes.flatMap((s) => cal.obligationsSocietes.liste.filter((o) => !couvre(s, o)).map((o) => `${s}:${o}`));
}

test('T12 : chaque obligation de FCI et de Chelsy a une échéance ou un « sans objet » motivé', () => {
  assert.ok(ob.liste.length >= 14 && ob.societes.includes('FCI') && ob.societes.includes('Chelsy'));
  const r = echeances(CALENDRIER, '2026-12-06', { perso: PERSO });
  assert.deepEqual(obligationsOrphelines(CALENDRIER, r), []);
  assert.deepEqual(r.sansDate, []);
  for (const e of [...r.sansObjet, ...r.aConfirmer]) assert.ok(e.raison && e.condition, `${e.id} : condition et raison`);
});

test('T12 : une obligation retirée du calendrier rend le contrôle rouge', () => {
  const cal = { ...CALENDRIER, echeances: CALENDRIER.echeances.filter((e) => !(e.obligation === 'das2' && e.qui.includes('Chelsy'))) };
  assert.deepEqual(obligationsOrphelines(cal, echeances(cal, '2026-12-06')), ['Chelsy:das2']);
  const sansRaison = { ...CALENDRIER, echeances: CALENDRIER.echeances.map((e) => (e.id === 'greffe-chelsy-2026' ? { ...e, raison: '' } : e)) };
  const r = echeances(sansRaison, '2026-12-06');
  assert.ok(r.sansDate.includes('greffe-chelsy-2026'), 'un « sans objet » sans raison est une échéance sans date');
});

test('T12 : périodicité de TVA de FCI inconnue → alerte, bloquante dès le 01/01/2027, aucune date inventée', () => {
  const cal = { echeances: regle('tva-fci-2027') };
  const inconnue = avec({ tva: { assujettie: true, periodicite: null } });
  const avant = echeances(cal, '2026-12-31', { societes: inconnue });
  assert.equal(avant.alertes.length, 1);
  assert.equal(avant.alertes[0].bloquante, false);
  assert.match(avant.alertes[0].quoi, /espace professionnel/);
  for (const jour of ['2027-01-01', '2027-01-16']) {
    const apres = echeances(cal, jour, { societes: inconnue });
    assert.equal(apres.alertes[0].bloquante, true, jour);
    assert.ok(apres.aRappeler.some((a) => a.alerte && a.bloquante), 'l’alerte est rappelée');
    assert.deepEqual(apres.echeances, []);
    assert.deepEqual(apres.aConfirmer.map((e) => e.id), ['tva-fci-2027']);
  }
});

test('T12 : société non assujettie (tva.assujettie false) → TVA « sans objet », pas d’alerte', () => {
  const r = echeances({ echeances: regle('tva-fci-2027') }, '2027-01-16', { societes: avec({ tva: { assujettie: false, periodicite: null } }) });
  assert.deepEqual(r.alertes, []);
  assert.deepEqual(r.sansObjet.map((e) => e.id), ['tva-fci-2027']);
});

test('T12 : périodicité connue → dates de TVA (estimées) et plus d’alerte', () => {
  const cal = { echeances: regle('tva-fci-2027') };
  const m = echeances(cal, '2027-01-16', { societes: avec({ tva: { periodicite: 'mensuelle' } }) });
  assert.equal(m.alertes.length, 0);
  assert.equal(m.echeances.length, 12);
  assert.ok(m.echeances.every((e) => e.estimee && e.source && e.id.endsWith('-2027')));
  assert.equal(m.echeances.find((e) => e.id === 'tva-fci-05-2027').date, '2027-05-18'); // 15 mai samedi, 17 Pentecôte
  const t = echeances(cal, '2027-01-16', { societes: avec({ tva: { periodicite: 'trimestrielle' } }) });
  assert.deepEqual(t.echeances.map((e) => e.date), ['2027-01-15', '2027-04-15', '2027-07-15', '2027-10-15']);
  const a = echeances(cal, '2027-01-16', { societes: avec({ tva: { periodicite: 'annuelle' } }) });
  assert.deepEqual(a.echeances.map((e) => e.date), ['2027-04-15', '2027-05-04', '2027-07-15', '2027-10-15']); // action 75 : dernière CA12, puis CA3 au trimestre
});

test('T12 : acomptes d’IS : 15/03 sur l’IS 2025, 15/06 au 15/12 sur l’IS 2026 ; au plus 3 000 € = aucun ; inconnu = visible', () => {
  const cal = { echeances: regle('acomptes-is-fci-2027') };
  const is = (i25, i26) => avec({ annee2025: { fiscal: { impot: i25 } }, ...(i26 === undefined ? {} : { annee2026: { fiscal: { impot: i26 } } }) });
  const zero = echeances(cal, '2027-01-02', { societes: is(0, 0) });
  assert.deepEqual(zero.echeances, []);
  assert.match(zero.sansObjet[0].raison, /IS 2025 de FCI = 0 €/);
  assert.match(zero.sansObjet[1].raison, /IS 2026 de FCI = 0 €/);
  assert.deepEqual(echeances(cal, '2027-01-02', { societes: is(SEUIL_ACOMPTES_IS, SEUIL_ACOMPTES_IS) }).echeances, []);
  const plus = echeances(cal, '2027-01-02', { societes: is(5000, 6000) });
  assert.deepEqual(plus.echeances.map((e) => e.date), ['2027-03-15', '2027-06-15', '2027-09-15', '2027-12-15']);
  assert.match(plus.echeances[1].raison, /IS 2026 = 6000/);
  // liasse 2026 pas encore faite : IS 2026 inconnu → ligne « à confirmer » datée du 15/06, visible, jamais cachée en « sans objet »
  const attente = echeances(cal, '2027-05-01', { societes: is(0) });
  const l = attente.echeances.find((e) => e.id === 'acomptes-is-fci-2a4-2027');
  assert.ok(l && l.date === '2027-06-15' && l.etat === 'à confirmer' && /^à confirmer : IS 2026/.test(l.aConfirmer));
  assert.ok(!attente.sansObjet.some((e) => e.id === 'acomptes-is-fci-2a4-2027'));
  const inconnu = echeances(cal, '2027-01-02', { societes: avec({}) });
  assert.equal(inconnu.alertes.length, 1);
  assert.ok(inconnu.echeances.every((e) => e.etat === 'à confirmer'));
});

test('T12 : une ligne « à confirmer » n’est jamais confirmée, ni rouge ni orange, et dit pourquoi', () => {
  const cal = { echeances: [
    { id: 'x-2027', quoi: 'IFU', qui: ['FCI'], obligation: 'ifu', date: '2027-02-15', applicabilite: 'à confirmer', condition: 'dividendes versés', raison: 'aucune donnée', confirmee: true, source: 's' },
    { id: 'y-2026', quoi: 'Plateforme', qui: ['FCI'], obligation: 'facturationElectronique', date: '2026-09-01', applicabilite: 'à confirmer', condition: 'plateforme choisie', raison: 'question à Franck', confirmee: false, source: 's', fait: null }] };
  const r = echeances(cal, '2027-02-10');
  for (const e of r.echeances) {
    assert.equal(e.etat, 'à confirmer', e.id);
    assert.equal(e.confirmee, false, e.id);
    assert.match(e.aConfirmer, /^à confirmer : /);
  }
  assert.ok(r.aRappeler.every((e) => /^À confirmer avant le/.test(e.quoi)), 'rappel = question, pas obligation ferme');
  // la plateforme s'éteint quand « fait » est rempli
  const fait = echeances({ echeances: [{ ...cal.echeances[1], fait: '2026-12-10' }] }, '2027-02-10');
  assert.equal(fait.echeances[0].etat, 'faite');
  assert.deepEqual(fait.aRappeler, []);
  // config réelle : aucune ligne « à confirmer » ne se dit confirmée
  const reel = echeances(CALENDRIER, '2026-12-06', { perso: PERSO });
  assert.ok(reel.echeances.filter((e) => e.applicabilite !== "s'applique").every((e) => !e.confirmee && e.etat !== 'en retard' && e.etat !== 'proche'));
});

test('T12 : jugerNuit ne bloque pas sur une ligne « à confirmer » ; bilanNuit compte l’alerte bloquante de l’agenda', async () => {
  const q = jugerNuit({ sauvegarde: { quand: '2027-01-16T02:00:00Z' }, echeances: [{ quoi: 'Liasse 2033', jours: 5, etat: 'à confirmer' }], arrivee: [{ nom: 'FCI', pct: 80 }], maintenant: Date.parse('2027-01-16T05:00:00Z') });
  assert.deepEqual(q.bloquantes, []);
  const m = new Map([['sauvegarde', { quand: '2027-01-16T02:00:00Z' }]]);
  const base = { lire: async (k) => m.get(k) ?? null, ecrire: async (k, v) => { m.set(k, v); return v; }, robotsEnPanne: async () => [], sourcesControle: sourcesTemoin, echeancesDuJour: async () => [], archivesImpots: async () => [], maintenant: Date.parse('2027-01-16T05:00:00Z') };
  const r = await bilanNuit({ ...base, alertesAgenda: async () => [{ quoi: 'Périodicité de TVA de FCI à recopier', bloquante: true }] });
  assert.ok(r.bloquantes.some((b) => /agenda : Périodicité de TVA/.test(b)), r.bloquantes.join(' | '));
  const panne = await bilanNuit({ ...base, alertesAgenda: async () => { throw new Error('config illisible'); } });
  assert.ok(panne.mineures.some((x) => /calendrier illisible/.test(x)), 'une panne du calendrier ne casse pas la nuit');
});

test('T12 : écran perso : vueConditions montre alertes, « à confirmer » et « sans objet » avec leur raison', () => {
  const src = readFileSync(new URL('../public/perso.js', import.meta.url), 'utf8');
  const debut = src.indexOf('function vueConditions(c) {');
  const corps = src.slice(debut, src.indexOf('\n  }\n', debut) + 4);
  const esc = (x) => String(x == null ? '' : x).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const vue = new Function('esc', corps + '; return vueConditions;')(esc);
  const html = vue({ alertes: [{ quoi: 'TVA <FCI>', bloquante: true }], aConfirmer: [{ quoi: '2777', qui: ['FCI'], raison: 'aucune donnée' }], sansObjet: [{ quoi: 'Greffe', qui: ['Chelsy'], raison: 'société civile' }] });
  assert.match(html, /bloquant/);
  assert.match(html, /TVA &lt;FCI&gt;/);
  assert.match(html, /À confirmer[\s\S]*aucune donnée/);
  assert.match(html, /Sans objet \(1\)[\s\S]*société civile/);
  assert.equal(vue({}), '');
  assert.match(src, /e\.aConfirmer \?/, 'une ligne datée « à confirmer » affiche sa raison');
});

test('T12 : chaque échéance (développée) a une source et dit si elle est confirmée ou estimée', () => {
  const r = echeances(CALENDRIER, '2026-12-06', { perso: PERSO, societes: avec({ tva: { periodicite: 'mensuelle' }, annee2025: { fiscal: { impot: 9000 } }, annee2026: { fiscal: { impot: 9000 } } }) });
  for (const e of r.echeances) {
    assert.ok(e.source, `${e.id} : source`);
    assert.equal(e.estimee, !e.confirmee, e.id);
  }
  for (const e of [...r.sansObjet, ...r.aConfirmer]) assert.ok(e.source, `${e.id} : source`);
  for (const e of CALENDRIER.echeances.filter((x) => x.obligation)) assert.ok([...ob.liste, ...ob.horsSocietes].includes(e.obligation), `${e.id} : obligation connue`);
});

test('points 27 et 29 (07/12, relu le 08/12) : « TVA au trimestre » de Franck : 2026 ferme avec sa source ; 2027 « à confirmer », jamais ferme', () => {
  // 2026 : périodicité lue (message de Franck) : 4 CA3 fermes, chacune avec la source de la périodicité
  const a = echeances({ echeances: [{ ...regle('tva-fci-2027')[0], id: 'tva-fci-2026', annee: 2026 }] }, '2026-01-02');
  const t26 = a.echeances.filter((e) => e.obligation === 'tva');
  assert.deepEqual(t26.map((e) => e.date), ['2026-01-15', '2026-04-15', '2026-07-15', '2026-10-15']);
  // D113 (14/12/2026) : la CA3 du 4e trimestre 2025 (15/01/2026) relève du régime 2025, non écrit : « à confirmer » ; T1 à T3 2026 fermes
  assert.equal(t26[0].applicabilite, 'à confirmer'); assert.match(t26[0].aConfirmer, /périodicité 2025 non écrite/);
  assert.ok(t26.slice(1).every((e) => e.applicabilite === "s'applique"));
  assert.ok(t26.slice(1).every((e) => /TVA au trimestre/.test(e.sourcePeriodicite)), 'source de la périodicité gardée jusqu’à la sortie');
  const d26 = developper({ ...regle('tva-fci-2027')[0], id: 'tva-fci-2026', annee: 2026 }, { aujourdhui: '2026-01-02', dateLiasse: () => '2026-05-15', jourOuvre: (x) => x });
  assert.ok(d26.lignes.slice(1).every((l) => /Franck, message du 07\/12\/2026.*TVA au trimestre/.test(l.sourcePeriodicite)));
  // 2027 : rien d'écrit pour l'année : dates du régime 2026 montrées « à confirmer », avec la raison, et alerte bloquante dès le 01/01/2027
  const r = echeances({ echeances: regle('tva-fci-2027') }, '2026-12-08', { societes: sans2027 });
  const t27 = r.echeances.filter((e) => e.obligation === 'tva');
  assert.deepEqual(t27.map((e) => e.date), ['2027-01-15', '2027-04-15', '2027-07-15', '2027-10-15']);
  // D113 (lot F2, 14/12/2026) : la CA3 du 4e trimestre 2026 (15/01/2027) relève du régime 2026 (lu) : ferme ; T1 à T3 2027 « à confirmer »
  assert.ok(t27.slice(1).every((e) => e.etat === 'à confirmer' && /en 2026 : trimestrielle.*à confirmer pour 2027/.test(e.aConfirmer)));
  assert.equal(t27[0].applicabilite, "s'applique");
  const d27 = developper(regle('tva-fci-2027')[0], { aujourdhui: '2027-01-01', societes: sans2027, dateLiasse: () => '2027-05-15', jourOuvre: (x) => x });
  assert.equal(d27.alertes.length, 1); assert.equal(d27.alertes[0].bloquante, true);
  // aucune périodicité connue (ni l'année, ni l'année d'avant) : aucune date inventée
  const s = echeances({ echeances: regle('tva-fci-2027') }, '2026-12-08', { societes: avec({ tva: { assujettie: true, periodicite: null, periodiciteLue: { 2024: { valeur: 'trimestrielle', source: 'x' } } } }) });
  assert.deepEqual(s.aConfirmer.map((e) => e.id), ['tva-fci-2027']);
});

// D113 (lot F2 FCI, 14/12/2026, écrit AVANT le code, D65) : la déclaration qui porte sur les opérations de N-1 (CA3 du 4e trimestre N-1
// ou de décembre N-1 au 15/01/N, CA12 de N-1 en mai N) relève du régime de TVA de N-1 (la périodicité se décide par année civile) ;
// les lignes de l'année N restent sur la périodicité de N (« à confirmer » si N n'est pas écrite). Aucune ligne en double ni oubliée.
const tvaFci = (an) => ({ ...regle('tva-fci-2027')[0], id: `tva-fci-${an}`, annee: an });
const lue = (par) => avec({ tva: { assujettie: true, periodicite: null, periodiciteLue: Object.fromEntries(Object.entries(par).map(([an, v]) => [an, { valeur: v, source: `source ${an}` }])) } });

test('D113 : CA3 du 4e trimestre 2026 au 15/01/2027 sur la périodicité 2026 lue (avec sa source) ; T1 à T3 2027 « à confirmer »', () => {
  const r = echeances({ echeances: regle('tva-fci-2027') }, '2026-12-14', { societes: sans2027 });
  const t = r.echeances.filter((e) => e.obligation === 'tva');
  const t4 = t.filter((e) => /4e trimestre 2026/.test(e.quoi));
  assert.equal(t4.length, 1, 'la CA3 du 4e trimestre 2026 apparaît une seule fois');
  assert.equal(t4[0].id, 'tva-fci-t1-2027');
  assert.equal(t4[0].date, '2027-01-15'); // vendredi : jour ouvré
  assert.equal(t4[0].applicabilite, "s'applique");
  assert.equal(t4[0].etat, 'à venir');
  assert.equal(t4[0].estimee, true, 'jour exact dans l’espace professionnel : date estimée');
  assert.ok(!t4[0].aConfirmer);
  const d = developper(regle('tva-fci-2027')[0], { aujourdhui: '2026-12-14', societes: sans2027, dateLiasse: () => '2027-05-04', jourOuvre: (x) => x });
  const l4 = d.lignes.find((l) => l.id === 'tva-fci-t1-2027');
  assert.match(l4.sourcePeriodicite, /Franck, message du 07\/12\/2026.*TVA au trimestre/, 'source de la périodicité 2026');
  assert.equal(l4.anneePeriodicite, 2026);
  const reste = d.lignes.filter((l) => l.id !== 'tva-fci-t1-2027');
  assert.deepEqual(reste.map((l) => l.id), ['tva-fci-t4-2027', 'tva-fci-t7-2027', 'tva-fci-t10-2027']);
  assert.ok(reste.every((l) => l.applicabilite === 'à confirmer' && l.sourcePeriodicite === null && /périodicité 2027 non écrite/.test(l.raison)));
  assert.equal(d.alertes.length, 1, 'alerte de la périodicité 2027 gardée');
  // pas de trou ni de doublon entre l'échéance 2026 et l'échéance 2027 : le 4e trimestre 2025 (15/01/2026) reste dans 2026
  const deux = echeances({ echeances: [tvaFci(2026), ...regle('tva-fci-2027')] }, '2025-12-01');
  const ids = deux.echeances.filter((e) => e.obligation === 'tva').map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length, 'aucun id en double');
  assert.deepEqual(deux.echeances.filter((e) => /4e trimestre/.test(e.quoi)).map((e) => [e.id, e.date]), [['tva-fci-t1-2026', '2026-01-15'], ['tva-fci-t1-2027', '2027-01-15']]);
  assert.equal(deux.echeances.filter((e) => e.obligation === 'tva').length, 8, '4 CA3 par an, aucune oubliée');
});

test('D113 : régime de N-1 pour la déclaration de N-1 (mensuelle, trimestrielle, annuelle) ; lignes de N sur N', () => {
  const dev = (par, an = 2027) => developper(tvaFci(an), { aujourdhui: '2026-12-14', societes: lue(par), dateLiasse: (a) => `${a}-05-04`, jourOuvre: (x) => x });
  // 2026 mensuelle, 2027 trimestrielle : CA3 de décembre 2026 au 15/01/2027 (source 2026), puis T1 à T3 2027 (source 2027)
  const mt = dev({ 2026: 'mensuelle', 2027: 'trimestrielle' });
  assert.deepEqual(mt.lignes.map((l) => [l.date, l.sourcePeriodicite]), [['2027-01-15', 'source 2026'], ['2027-04-15', 'source 2027'], ['2027-07-15', 'source 2027'], ['2027-10-15', 'source 2027']]);
  assert.match(mt.lignes[0].quoi, /décembre 2026/);
  assert.ok(mt.lignes.every((l) => l.applicabilite === "s'applique"));
  // 2026 trimestrielle, 2027 mensuelle : CA3 du 4e trimestre 2026 au 15/01/2027, puis 11 CA3 mensuelles (janvier à novembre 2027)
  const tm = dev({ 2026: 'trimestrielle', 2027: 'mensuelle' });
  assert.equal(tm.lignes.length, 12);
  assert.match(tm.lignes[0].quoi, /4e trimestre 2026/); assert.equal(tm.lignes[0].sourcePeriodicite, 'source 2026');
  assert.deepEqual(tm.lignes.slice(1).map((l) => l.date.slice(5, 7)), ['02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12']);
  assert.equal(new Set(tm.lignes.map((l) => l.id)).size, 12);
  // 2026 annuelle (CA12 de 2026 en mai 2027), 2027 trimestrielle : pas de CA3 du 4e trimestre 2026
  const at = dev({ 2026: 'annuelle', 2027: 'trimestrielle' });
  assert.deepEqual(at.lignes.map((l) => l.date), ['2027-05-04', '2027-04-15', '2027-07-15', '2027-10-15']);
  assert.match(at.lignes[0].quoi, /CA12 de 2026/); assert.ok(!at.lignes.some((l) => /4e trimestre/.test(l.quoi)));
  // 2026 trimestrielle, 2027 annuelle : CA3 du 4e trimestre 2026, puis CA3 au trimestre (régime simplifié supprimé, action 75), pas de CA12
  const ta = dev({ 2026: 'trimestrielle', 2027: 'annuelle' });
  assert.deepEqual(ta.lignes.map((l) => l.date), ['2027-01-15', '2027-04-15', '2027-07-15', '2027-10-15']);
  assert.ok(!ta.lignes.some((l) => /CA12 de/.test(l.quoi)));
  // 2026 inconnue, 2027 lue : la déclaration de 2026 n'est jamais ferme (régime de 2026 non écrit) ; les lignes 2027 le sont
  const it = dev({ 2027: 'trimestrielle' });
  assert.equal(it.lignes[0].applicabilite, 'à confirmer'); assert.match(it.lignes[0].raison, /périodicité 2026 non écrite/);
  assert.ok(it.lignes.slice(1).every((l) => l.applicabilite === "s'applique" && l.sourcePeriodicite === 'source 2027'));
  assert.ok(it.alertes.some((a) => /2026/.test(a.quoi)), 'alerte : périodicité 2026 à recopier');
});

test('D113 : mensuelle et annuelle fixes (tva.periodicite) inchangées', () => {
  const cal = { echeances: regle('tva-fci-2027') };
  const m = echeances(cal, '2027-01-16', { societes: avec({ tva: { periodicite: 'mensuelle' } }) });
  assert.deepEqual(m.echeances.map((e) => e.id), Array.from({ length: 12 }, (_, i) => `tva-fci-${String(i + 1).padStart(2, '0')}-2027`));
  assert.match(m.echeances[0].quoi, /décembre 2026/);
  const a = echeances(cal, '2027-01-16', { societes: avec({ tva: { periodicite: 'annuelle' } }) });
  assert.deepEqual(a.echeances.map((e) => [e.id, e.date]), [['tva-fci-t4-2027', '2027-04-15'], ['tva-fci-ca12-2027', '2027-05-04'], ['tva-fci-t7-2027', '2027-07-15'], ['tva-fci-t10-2027', '2027-10-15']]);
  assert.ok([...m.echeances, ...a.echeances].every((e) => e.applicabilite === "s'applique"));
});
