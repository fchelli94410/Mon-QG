// T12 (Agenda 2, 06/12/2026) : chaque obligation de FCI et de Chelsy a une échéance datée, ou une ligne « sans objet » /
// « à confirmer » motivée ; périodicité de TVA inconnue = alerte (bloquante dès le 01/01) ; acomptes d'IS seulement si l'IS
// de référence dépasse 3 000 € (15/03 : IS N-2 ; 15/06 à 15/12 : IS N-1) ; une ligne « à confirmer » n'est jamais ferme ; chaque échéance a sa source et dit si elle est confirmée.
import { TEMOIN } from '../api/_controle_quotidien.js';
const sourcesTemoin = async () => JSON.parse(JSON.stringify(TEMOIN)); // V4 : contrôle quotidien sur le jeu témoin (aucun réseau)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { echeances } from '../api/_calendrier.js';
import { SEUIL_ACOMPTES_IS, developper } from '../api/_agenda_societes.js';
import { CALENDRIER, PERSO } from '../api/_config.js';
import { jugerNuit, bilanNuit } from '../api/_bilan_nuit.js';
import { readFileSync } from 'node:fs';

const ob = CALENDRIER.obligationsSocietes;
const avec = (fci, chelsy = {}) => ({ FCI: fci, Chelsy: chelsy });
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
  assert.deepEqual(a.echeances.map((e) => e.date), ['2027-05-04', '2027-07-15', '2027-12-15']);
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
  for (const e of CALENDRIER.echeances.filter((x) => x.obligation)) assert.ok(ob.liste.includes(e.obligation), `${e.id} : obligation connue`);
});

test('points 27 et 29 (07/12, relu le 08/12) : « TVA au trimestre » de Franck : 2026 ferme avec sa source ; 2027 « à confirmer », jamais ferme', () => {
  // 2026 : périodicité lue (message de Franck) : 4 CA3 fermes, chacune avec la source de la périodicité
  const a = echeances({ echeances: [{ ...regle('tva-fci-2027')[0], id: 'tva-fci-2026', annee: 2026 }] }, '2026-01-02');
  const t26 = a.echeances.filter((e) => e.obligation === 'tva');
  assert.deepEqual(t26.map((e) => e.date), ['2026-01-15', '2026-04-15', '2026-07-15', '2026-10-15']);
  assert.ok(t26.every((e) => e.applicabilite === "s'applique"));
  assert.ok(t26.every((e) => /TVA au trimestre/.test(e.sourcePeriodicite)), 'source de la périodicité gardée jusqu’à la sortie');
  const d26 = developper({ ...regle('tva-fci-2027')[0], id: 'tva-fci-2026', annee: 2026 }, { aujourdhui: '2026-01-02', dateLiasse: () => '2026-05-15', jourOuvre: (x) => x });
  assert.ok(d26.lignes.every((l) => /Franck, message du 07\/12\/2026.*TVA au trimestre/.test(l.sourcePeriodicite)));
  // 2027 : rien d'écrit pour l'année : dates du régime 2026 montrées « à confirmer », avec la raison, et alerte bloquante dès le 01/01/2027
  const r = echeances({ echeances: regle('tva-fci-2027') }, '2026-12-08');
  const t27 = r.echeances.filter((e) => e.obligation === 'tva');
  assert.deepEqual(t27.map((e) => e.date), ['2027-01-15', '2027-04-15', '2027-07-15', '2027-10-15']);
  assert.ok(t27.every((e) => e.etat === 'à confirmer' && /en 2026 : trimestrielle.*à confirmer pour 2027/.test(e.aConfirmer)));
  const d27 = developper(regle('tva-fci-2027')[0], { aujourdhui: '2027-01-01', dateLiasse: () => '2027-05-15', jourOuvre: (x) => x });
  assert.equal(d27.alertes.length, 1); assert.equal(d27.alertes[0].bloquante, true);
  // aucune périodicité connue (ni l'année, ni l'année d'avant) : aucune date inventée
  const s = echeances({ echeances: regle('tva-fci-2027') }, '2026-12-08', { societes: avec({ tva: { assujettie: true, periodicite: null, periodiciteLue: { 2024: { valeur: 'trimestrielle', source: 'x' } } } }) });
  assert.deepEqual(s.aConfirmer.map((e) => e.id), ['tva-fci-2027']);
});
