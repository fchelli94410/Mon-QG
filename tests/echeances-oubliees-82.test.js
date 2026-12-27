// Lot 82 (27/12/2026) : échéances oubliées au calendrier. Écrit AVANT la configuration et le code. Le test bloque si :
//  - la 2777 des versements de décembre, la TVA ou la DAS2 de la LMNP n'ont plus leur ligne, leur date, leur source ou leur note d'écran ;
//  - une ligne « sansRecalcul » est jugée sur un FEC de l'année entière, ou dite « sans objet » sans preuve lue ;
//  - une source fausse (CGI 1678 bis pour la 2777) revient, ou une mesure attend encore l'étape 82.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { echeances, jourOuvre } from '../api/_calendrier.js';
import { applicabiliteRecalculee, donneesAgendaFEC } from '../api/_agenda_societes.js';
import { calendrierDe } from '../api/_compta_etat.js';
import { CALENDRIER, PERSO } from '../api/_config.js';

const JOUR = '2026-12-27';
const MESURES = JSON.parse(readFileSync(new URL('../config/mesures-2026.json', import.meta.url), 'utf8'));
const ligne = (/** @type {string} */ id) => { const e = CALENDRIER.echeances.find((/** @type {any} */ x) => x.id === id); assert.ok(e, `${id} absente du calendrier`); return e; };
const vue = (/** @type {any} */ cal = CALENDRIER, /** @type {string} */ jour = JOUR, /** @type {any} */ donnees = undefined) => echeances(cal, jour, { perso: PERSO, donnees });
const DECEMBRE = [['2777-dec-fci-2026', 'FCI'], ['2777-dec-chelsy-2026', 'Chelsy']];
const TVA_DATEES = [['tva-lmnp-t4-2026', '2027-01-15'], ['tva-lmnp-t1-2027', '2027-04-15'], ['tva-lmnp-t2-2027', '2027-07-15'], ['tva-lmnp-t3-2027', '2027-10-15']];
const TVA_SANS_DATE = ['tva-lmnp-echues-2026', 'tva-lmnp-numero-2026'];
const NOUVELLES = [...DECEMBRE.map(([id]) => id), ...TVA_DATEES.map(([id]) => id), ...TVA_SANS_DATE, 'das2-lmnp-2026'];

/** FEC fictif : un dividende versé à la date donnée. */
const fecDividende = (/** @type {string} */ date) => donneesAgendaFEC([
  ['JournalCode', 'EcritureNum', 'EcritureDate', 'CompteNum', 'CompAuxNum', 'CompAuxLib', 'PieceRef', 'Debit', 'Credit'],
  ['BQ', '1', date, '457000', '', '', 'P1', '100,00', '0,00'],
  ['BQ', '1', date, '512000', '', '', 'P1', '0,00', '100,00'],
].map((l) => l.join('\t')).join('\n'), { complet: true });

test('lot 82 : chaque nouvelle ligne est « à confirmer », avec condition, raison et source', () => {
  for (const id of NOUVELLES) {
    const e = ligne(id);
    assert.equal(e.applicabilite, 'à confirmer', id);
    assert.equal(e.confirmee, false, id); assert.equal(e.fait, null, id);
    for (const k of ['condition', 'raison', 'source', 'titreEcran']) assert.ok(String(e[k] || '').length >= 15, `${id} : ${k}`);
    if (e.date) assert.equal(jourOuvre(e.date), e.date, `${id} : jour ouvré`);
  }
  assert.deepEqual(vue().sansDate, []);
});

test('lot 82 : 2777 des versements de décembre, une ligne par société au 15/01/2027, rappelée', () => {
  const r = vue();
  for (const [id, qui] of DECEMBRE) {
    const e = ligne(id);
    assert.deepEqual([e.date, e.qui, e.obligation, e.sansRecalcul], ['2027-01-15', [qui], '2777', true]);
    assert.match(e.condition, /payés, ou inscrits en compte.*en décembre 2026.*personne physique/);
    assert.match(e.raison, /non-résident.*retenue à la source/); assert.match(e.raison, /charges à payer.*ne vaut pas paiement/);
    for (const s of ['1678 quater', '1671 C', '125 A', '117 quater', 'BOI-RPPM-RCM-20-10-10', 'BOI-RPPM-RCM-30-20-30 § 160', 'BOI-RPPM-RCM-30-20-60 § 10']) assert.ok(e.source.includes(s), `${id} : ${s}`);
    assert.ok(r.aRappeler.some((/** @type {any} */ x) => x.id === id), `${id} : rappelée`);
  }
});

test('lot 82 : la 2777 de décembre n’est jamais jugée sur le FEC de l’année', () => {
  for (const [id, soc] of DECEMBRE) for (const fec of [fecDividende('20260315'), fecDividende('20261210'), donneesAgendaFEC('illisible', { complet: true }), { ...fecDividende('20260315'), dividendes: 0, premierVersement: null }]) {
    assert.deepEqual(applicabiliteRecalculee(ligne(id), { [soc]: { 2026: { fec } } }, jourOuvre), ligne(id));
  }
  // garde contre un essai vide : sans le champ, le versement de mars rendrait la ligne de décembre ferme
  const { sansRecalcul: _, ...sans } = ligne('2777-dec-fci-2026');
  assert.equal(applicabiliteRecalculee(sans, { FCI: { 2026: { fec: fecDividende('20260315') } } }, jourOuvre).applicabilite, "s'applique");
});

test('lot 82 : « sans objet » sans recalcul gardé seulement avec une preuve lue (source et date)', () => {
  for (const id of ['2777-dec-fci-2026', 'das2-lmnp-2026']) {
    const e = (/** @type {any} */ preuveSansObjet) => ({ ...ligne(id), applicabilite: 'sans objet', raison: 'aucun versement', ...(preuveSansObjet === undefined ? {} : { preuveSansObjet }) });
    const source = 'journal de décembre, comptes 455 et 457';
    for (const faux of [undefined, null, {}, { source }, { lu: '2027-01-05' }, { source: '  ', lu: '2027-01-05' }, { source, lu: '05/01/2027' }, { source, lu: '2027-02-30' }, { source, lu: '2027-13-01' }, { source, lu: '2026-12-31' }, { source, lu: 20270105 }]) {
      const x = applicabiliteRecalculee(e(faux));
      assert.equal(x.applicabilite, 'à confirmer', JSON.stringify(faux)); assert.match(x.raison, /preuve/);
      assert.equal(x.date, ligne(id).date);
    }
    const bon = e({ source, lu: '2027-01-05' });
    assert.equal(applicabiliteRecalculee(bon).applicabilite, 'sans objet');
    assert.equal(applicabiliteRecalculee({ ...e(undefined), obligation: 'tva' }).applicabilite, 'à confirmer', 'la garde vaut pour toute obligation');
    const r = vue({ ...CALENDRIER, echeances: [bon] });
    assert.deepEqual([r.sansObjet.map((/** @type {any} */ x) => x.id), r.aRappeler.filter((/** @type {any} */ x) => x.id === id)], [[id], []]);
  }
});

test('lot 82 : 2777 de 2027 : recalcul inchangé, source corrigée (1678 quater et 1671 C, plus jamais 1678 bis)', () => {
  for (const soc of ['fci', 'chelsy']) for (const s of ['1678 quater', '1671 C', '117 quater']) assert.ok(ligne(`2777-${soc}-2027`).source.includes(s), `${soc} : ${s}`);
  assert.doesNotMatch(JSON.stringify(CALENDRIER.echeances.filter((/** @type {any} */ e) => e.obligation === '2777')), /1678 bis/);
  const r = applicabiliteRecalculee(ligne('2777-fci-2027'), { FCI: { 2027: { fec: fecDividende('20270315') } } }, jourOuvre);
  assert.deepEqual([r.applicabilite, r.date], ["s'applique", '2027-04-15']);
});

test('lot 82 : TVA de la LMNP sur les commissions facturées sans TVA : dates, périodes et note d’écran', () => {
  for (const [id, date] of TVA_DATEES) {
    const e = ligne(id);
    assert.deepEqual([e.date, e.qui, e.obligation], [date, ['LMNP'], 'tva']);
    assert.match(e.condition, /commission.*facturée sans TVA/); assert.match(e.source, /283, 2/); assert.match(e.source, /BOI-TVA-BASE-20-20 § 110/);
    assert.match(e.raison, /même facturés/, `${id} : rattachée au service, pas à la facture`);
    assert.match(e.noteEcran, /numéro de TVA/, id); assert.match(e.noteEcran, /périodes déjà échues/, id);
  }
  const t4 = ligne('tva-lmnp-t4-2026');
  assert.match(t4.titreEcran, /4e trimestre 2026, ou décembre seul/); assert.match(t4.noteEcran, /^Taxe due/);
  assert.match(t4.raison, /taxe est due/); assert.doesNotMatch(t4.raison, /peut-être/); assert.match(t4.raison, /4 000 €/);
  assert.match(t4.raison, /preneur à prouver/);
  for (const [id] of TVA_DATEES.slice(1)) {
    const e = ligne(id);
    assert.match(e.condition, /^seulement si/); assert.match(e.raison, /1 000 000 €.*1 100 000 €.*sur option/); assert.doesNotMatch(e.raison, /4 000/);
    assert.match(e.source, /CIBS.*1er janvier 2027.*pas lu/); assert.match(e.noteEcran, /^Seulement si/);
  }
  assert.match(ligne('tva-lmnp-t3-2027').raison, /4e trimestre 2027.*janvier 2028/);
});

test('lot 82 : périodes échues et numéro de TVA : sans date inventée, dits à régler', () => {
  const r = vue(), dits = r.aConfirmer.map((/** @type {any} */ e) => e.id);
  for (const id of TVA_SANS_DATE) { assert.ok(!('date' in ligne(id)), id); assert.ok(dits.includes(id), id); }
  const e = ligne('tva-lmnp-echues-2026');
  assert.match(e.quoi, /régulariser.*décision de l’utilisateur/);
  assert.match(e.raison, /octobre et novembre.*mensuel/); assert.match(e.raison, /pour 2025.*même décision/); assert.match(e.raison, /avant 2025.*pas examinées/);
  const n = ligne('tva-lmnp-numero-2026');
  assert.match(n.quoi, /sans attendre/); assert.match(n.source, /286 ter/); assert.match(n.source, /BOI-TVA-DECLA-20-10-20 § 40 et 80/);
});

test('lot 82 : quand la ligne du 15/01 est faite, celle du 15/04 rappelle encore le numéro et les périodes échues', () => {
  const cal = { ...CALENDRIER, echeances: CALENDRIER.echeances.map((/** @type {any} */ e) => (e.id === 'tva-lmnp-t4-2026' ? { ...e, fait: '2027-01-10' } : e)) };
  const l = vue(cal, '2027-03-20').aRappeler.filter((/** @type {any} */ e) => e.id.startsWith('tva-lmnp'));
  assert.deepEqual(l.map((/** @type {any} */ e) => e.id), ['tva-lmnp-t1-2027']);
  assert.match(l[0].noteEcran, /périodes déjà échues/);
});

test('lot 82 : DAS2 de la LMNP au 29/01/2027, à confirmer, jamais jugée au seul seuil', () => {
  const e = ligne('das2-lmnp-2026');
  assert.deepEqual([e.date, e.qui, e.obligation, e.sansRecalcul], ['2027-01-29', ['LMNP'], 'das2', true]);
  assert.match(e.condition, /2 400 €.*versés en 2026/); assert.match(e.condition, /TVA facturée comprise/); assert.match(e.condition, /retenues sur les loyers/); assert.match(e.condition, /exercice de la profession/);
  assert.match(e.raison, /pas tranché/); assert.match(e.raison, /étranger.*182 B/); assert.match(e.raison, /autoliquidée/); assert.match(e.raison, /bordereaux de vente.*pas les locations/);
  assert.match(e.source, /§ 400.*avec la liasse/);
  const fec = donneesAgendaFEC(['JournalCode\tEcritureNum\tEcritureDate\tCompteNum\tCompAuxNum\tCompAuxLib\tPieceRef\tDebit\tCredit', 'HA\t1\t20260301\t622600\t\t\tF1\t9000,00\t0,00', 'HA\t1\t20260301\t401000\tX\tFictif\tF1\t0,00\t9000,00'].join('\n'), { complet: true }); // inventé
  assert.ok(fec.das2.X > 240000, 'garde contre un essai vide');
  assert.deepEqual(applicabiliteRecalculee(e, { LMNP: { 2026: { fec } } }, jourOuvre), e);
});

test('lot 82 : l’Agenda montre les lignes datées, leur note et qui les fait', async () => {
  const l = (await calendrierDe('lmnp', { auj: JOUR })).calendrier;
  for (const [id, date] of [...TVA_DATEES, ['das2-lmnp-2026', '2027-01-29']]) {
    const x = l.find((/** @type {any} */ e) => e.date === date && e.quoi === ligne(id).titreEcran);
    assert.ok(x && x.noteEcran && x.quiFait && x.lien, id);
  }
  for (const s of ['fci', 'chelsy']) {
    const x = (await calendrierDe(s, { auj: JOUR })).calendrier.find((/** @type {any} */ e) => e.date === '2027-01-15' && /2777/.test(e.quoi));
    assert.ok(x && x.noteEcran && x.quiFait && x.lien, s);
  }
});

test('lot 82 : liste des déclarations et registre des mesures citent chaque ligne ; plus rien n’attend l’étape 82', () => {
  const liste = (/** @type {string} */ f) => CALENDRIER.declarations.liste.find((/** @type {any} */ d) => d.formulaire === f).echeances;
  const mesure = (/** @type {string} */ en, /** @type {string} */ f) => MESURES.declarations.find((/** @type {any} */ d) => d.entite === en && d.formulaire === f);
  const tva = [...TVA_DATEES.map(([id]) => id), ...TVA_SANS_DATE];
  for (const id of tva) { assert.ok(liste('CA3').includes(id), id); assert.ok(mesure('LMNP', 'CA3').echeances.includes(id), id); }
  assert.ok(liste('DAS2').includes('das2-lmnp-2026')); assert.deepEqual(mesure('LMNP', 'DAS2').echeances, ['das2-lmnp-2026']);
  for (const [id, soc] of DECEMBRE) { assert.ok(liste('2777').includes(id)); assert.deepEqual(mesure(soc.toUpperCase(), '2777').echeances, [id, `2777-${soc.toLowerCase()}-2027`]); assert.match(mesure(soc.toUpperCase(), '2777').periode2026, /janvier à novembre 2026/); }
  assert.match(mesure('LMNP', 'CA3').periode2026, /régulariser.*décision de l'utilisateur/);
  assert.doesNotMatch(JSON.stringify(MESURES), /étape 82|"etape":"82"/);
});
