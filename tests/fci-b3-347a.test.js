// Lot FCI-B3-34-7a (22/12/2026, cas-B3-34-7.md, périmètre 34-7a relu « pro ») : contrôle du fait enregistré (plaquette et PV
// d'approbation de l'exercice précédent). Données inventées (dépôt public).
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleFaitEnregistre, lireCle, fusionnerLectures, verifierIdentiteBilanN1, normaliserNom, STATUT_IDENTIFIE } from '../compta/faits/fait-enregistre.js';

const SHA_P = 'a'.repeat(64), SHA_V = 'b'.repeat(64), SHA_X = 'c'.repeat(64);
const MAINTENANT = new Date('2031-06-01T12:00:00Z');
const AN = 2031, N1 = 2030;
const cite = (champs) => champs.map((champ) => ({ champ, phrase: `phrase inventée pour ${champ}` }));

function lecture(sorte, agent, valeurs = {}, autres = {}) {
  const base = sorte === 'plaquette'
    ? { denomination: 'Exemple Inventé S.A.R.L.', du: `${N1}-01-01`, au: `${N1}-12-31`, resultat_net: 1234500, total_actif_net: 5000000, total_passif: 5000000 }
    : { denomination: 'EXEMPLE INVENTE SARL', exercice_au: `${N1}-12-31`, resultat_net: 1234500, date_decision: `${AN}-05-20`, decision: 'approuve' };
  const v = { ...base, ...valeurs };
  return { sorte, entite: 'ENT', exercice: N1, fichier: { id: 'id-invente', nom: 'fichier invente.pdf', empreinte: sorte === 'plaquette' ? SHA_P : SHA_V },
    page: 2, citations: cite(Object.keys(v)), valeurs: v, lu_par: { agent, date: '2031-05-30T10:00:00Z' }, ...autres };
}
function fait(sorte, valeurs = {}, autres = {}) {
  const r = fusionnerLectures(lecture(sorte, 'agent-un', valeurs, autres), lecture(sorte, 'agent-deux', valeurs, autres), MAINTENANT);
  assert.equal(r.ok, true, r.ok ? '' : r.raison);
  return { cle: r.cle, valeur: r.fait };
}
const CASES = (m = {}) => ({ empreinte: SHA_P, cases: {
  '2033-A|110': { etat: 'imprime', centimes: 6000000 }, '2033-A|112': { etat: 'imprime', centimes: 1000000 },
  '2033-A|136': { etat: 'imprime', centimes: 1234500 }, '2033-A|180': { etat: 'imprime', centimes: 5000000 }, ...m } });
const PV = (m = {}) => ({ doc: `doc:${SHA_V}:jur-entite-v5`, date_ag: `${AN}-05-20`, clos: N1, sens: 'benefice', resultat: 1234500, ...m });
const juger = (m = {}) => verifierIdentiteBilanN1({ entite: 'ENT', an: AN, faits: [fait('plaquette'), fait('pv-approbation')],
  empreintes: { plaquette: SHA_P, pv: SHA_V }, cases: CASES(), pv: PV(), maintenant: MAINTENANT, ...m });
const raisons = (r) => r.raisons.join(' | ');

test('347a-1 cas réel : plaquette et PV concordants → bilan-n1-identifie, jamais prouvee', () => {
  const r = juger();
  assert.deepEqual(r, { ok: true, statut: STATUT_IDENTIFIE, raisons: [] });
  assert.notEqual(r.statut, 'prouvee');
});

test('347a-2 autre entité, même fonction (aucun code propre)', () => {
  const f = (s) => { const r = fusionnerLectures(lecture(s, 'a1', {}, { entite: 'AUTRE' }), lecture(s, 'a2', {}, { entite: 'AUTRE' }), MAINTENANT); return { cle: r.cle, valeur: r.fait }; };
  assert.equal(verifierIdentiteBilanN1({ entite: 'AUTRE', an: AN, faits: [f('plaquette'), f('pv-approbation')], empreintes: { plaquette: SHA_P, pv: SHA_V }, cases: CASES(), pv: PV(), maintenant: MAINTENANT }).statut, STATUT_IDENTIFIE);
});

test('347a-3 fichier changé : fait sur l\'ancienne empreinte → fichier changé (distinct de absent)', () => {
  const r = juger({ empreintes: { plaquette: SHA_X, pv: SHA_V }, cases: { ...CASES(), empreinte: SHA_X } });
  assert.match(raisons(r), /plaquette : fichier changé depuis l'enregistrement/);
  assert.equal(r.statut, 'a-prouver');
});

test('347a-4 fait absent ; empreinte actuelle absente', () => {
  assert.match(raisons(juger({ faits: [fait('pv-approbation')] })), /plaquette : fait enregistré absent/);
  assert.match(raisons(juger({ empreintes: { plaquette: SHA_P } })), /PV d'approbation : empreinte actuelle du fichier absente/);
});

test('347a-5 fusion : même agent (nom normalisé), date future ou illisible → refus', () => {
  assert.equal(fusionnerLectures(lecture('plaquette', 'Agent-Un'), lecture('plaquette', 'agent un'), MAINTENANT).raison, 'deux agents distincts exigés');
  const fut = lecture('plaquette', 'a2', {}, { lu_par: { agent: 'a2', date: '2031-07-01T00:00:00Z' } });
  assert.match(/** @type {any} */ (fusionnerLectures(lecture('plaquette', 'a1'), fut, MAINTENANT)).raison, /date de lecture future/);
  const ill = lecture('plaquette', 'a2', {}, { lu_par: { agent: 'a2', date: 'hier' } });
  assert.match(/** @type {any} */ (fusionnerLectures(lecture('plaquette', 'a1'), ill, MAINTENANT)).raison, /date de lecture illisible/);
});

test('347a-6 fusion : valeurs différentes → refus nommant le champ ; dénomination égale après normalisation', () => {
  const r = fusionnerLectures(lecture('plaquette', 'a1'), lecture('plaquette', 'a2', { resultat_net: 1234400 }), MAINTENANT);
  assert.equal(/** @type {any} */ (r).raison, 'lectures différentes : resultat_net');
  assert.equal(fusionnerLectures(lecture('plaquette', 'a1', { denomination: 'EXEMPLE INVENTÉ SARL' }), lecture('plaquette', 'a2', { denomination: 'exemple  invente s.a.r.l.' }), MAINTENANT).ok, true);
  assert.equal(normaliserNom('L\u2019Exemple\u00a0S.A.S.'), normaliserNom("l'exemple sas"));
  assert.notEqual(normaliserNom('Exemple Inventé SARL'), normaliserNom('Exemple Inventé SAS'));
});

test('347a-7 fusion : valeur sans citation, citations vides, montant non entier → refus', () => {
  const sans = lecture('plaquette', 'a2'); sans.citations = sans.citations.filter((c) => c.champ !== 'au');
  assert.match(/** @type {any} */ (fusionnerLectures(lecture('plaquette', 'a1'), sans, MAINTENANT)).raison, /« au » sans phrase citée/);
  const vide = lecture('plaquette', 'a2'); vide.citations = [];
  assert.equal(fusionnerLectures(lecture('plaquette', 'a1'), vide, MAINTENANT).ok, false);
  assert.match(/** @type {any} */ (fusionnerLectures(lecture('plaquette', 'a1', { resultat_net: 12345.5 }), lecture('plaquette', 'a2', { resultat_net: 12345.5 }), MAINTENANT)).raison, /montant « resultat_net » illisible/);
});

test('347a-8 perte : centimes négatifs comparés en euros arrondis signés', () => {
  const faits = [fait('plaquette', { resultat_net: -1234500 }), fait('pv-approbation', { resultat_net: -1234500 })];
  const ok = juger({ faits, cases: CASES({ '2033-A|136': { etat: 'imprime', centimes: -1234500 } }), pv: PV({ sens: 'perte', resultat: 1234500 }) });
  assert.equal(ok.statut, STATUT_IDENTIFIE, raisons(ok));
  const signe = juger({ faits, cases: CASES({ '2033-A|136': { etat: 'imprime', centimes: 1234500 } }), pv: PV({ sens: 'perte', resultat: 1234500 }) });
  assert.match(raisons(signe), /résultat ≠ case 136/);
});

test('347a-9 exercice décalé ou autre exercice (N-2) → a-prouver', () => {
  assert.match(raisons(juger({ faits: [fait('plaquette', { du: `${N1}-04-01` }), fait('pv-approbation')] })), /exercice décalé/);
  assert.match(raisons(juger({ faits: [fait('plaquette', { du: `${N1 - 1}-01-01`, au: `${N1 - 1}-12-31` }), fait('pv-approbation')] })), /autre exercice/);
});

test('347a-10 PV absent, non signé ou non lu → approbation non prouvée', () => {
  assert.match(raisons(juger({ pv: null })), /PV non signé ou non lu : approbation non prouvée/);
});

test('347a-11 PV : autre exercice, décision autre, date avant clôture ou ≠ date lue', () => {
  assert.match(raisons(juger({ faits: [fait('plaquette'), fait('pv-approbation', { exercice_au: `${N1 - 1}-12-31` })] })), /PV : exercice approuvé/);
  const rej = fusionnerLectures(lecture('pv-approbation', 'a1', { decision: 'rejette' }), lecture('pv-approbation', 'a2', { decision: 'rejette' }), MAINTENANT);
  assert.match(/** @type {any} */ (rej).raison, /décision autre qu'approbation/);
  assert.match(raisons(juger({ faits: [fait('plaquette'), fait('pv-approbation', { date_decision: `${N1}-12-15` })], pv: PV({ date_ag: `${N1}-12-15` }) })), /date de décision avant la clôture/);
  assert.match(raisons(juger({ pv: PV({ date_ag: `${AN}-05-21` }) })), /date lue par le programme ≠ date du fait/);
});

test('347a-12 dénominations différentes → a-prouver ; forme seule différente → identifié', () => {
  assert.match(raisons(juger({ faits: [fait('plaquette'), fait('pv-approbation', { denomination: 'Autre Societe Inventee SARL' })] })), /dénomination de la plaquette ≠ dénomination du PV/);
  assert.equal(juger().statut, STATUT_IDENTIFIE); // « S.A.R.L. » accentué contre « SARL » majuscules sans accent
});

test('347a-13 totaux : actif net ≠ 110 − 112 (1 € compris), ≠ passif, ≠ 180', () => {
  assert.match(raisons(juger({ cases: CASES({ '2033-A|112': { etat: 'imprime', centimes: 999900 } }) })), /total actif net ≠ cases 110 − 112 \(écart -1 €\)/);
  assert.match(raisons(juger({ cases: CASES({ '2033-A|180': { etat: 'imprime', centimes: 5000100 } }) })), /total passif ≠ case 180/);
  assert.match(raisons(juger({ faits: [fait('plaquette', { total_passif: 4999900 }), fait('pv-approbation')] })), /total actif net ≠ total passif/);
});

test('347a-14 case non lue → a-prouver ; 112 vide ancrée = 0', () => {
  assert.match(raisons(juger({ cases: CASES({ '2033-A|136': { etat: 'illisible', centimes: null } }) })), /case 2033-A 136 non lue/);
  const sansAmort = juger({ cases: CASES({ '2033-A|110': { etat: 'imprime', centimes: 5000000 }, '2033-A|112': { etat: 'vide-ancre', centimes: 0 } }) });
  assert.equal(sansAmort.statut, STATUT_IDENTIFIE, raisons(sansAmort));
});

test('347a-15 fait d\'une autre entité, clé ≠ valeur, valeur non objet, accord false', () => {
  const autre = fait('plaquette', {}, { entite: 'AUTRE' });
  assert.match(raisons(juger({ faits: [autre, fait('pv-approbation')] })), /plaquette : fait enregistré absent/);
  const p = fait('plaquette');
  assert.match(raisons(juger({ faits: [{ cle: p.cle, valeur: { ...p.valeur, exercice: N1 - 1 } }, fait('pv-approbation')] })), /clé et valeur du fait discordantes/);
  assert.match(raisons(juger({ faits: [{ cle: p.cle, valeur: 'texte' }, fait('pv-approbation')] })), /plaquette : fait illisible/);
  assert.match(raisons(juger({ faits: [{ cle: p.cle, valeur: { ...p.valeur, accord: false } }, fait('pv-approbation')] })), /accord absent/);
  const unAgent = { cle: p.cle, valeur: { ...p.valeur, lu_par: [p.valeur.lu_par[0], { ...p.valeur.lu_par[0] }] } };
  assert.match(raisons(juger({ faits: [unAgent, fait('pv-approbation')] })), /deux agents distincts exigés/);
});

test('347a-16 cases lues dans un autre fichier que le fait plaquette', () => {
  assert.match(raisons(juger({ cases: { ...CASES(), empreinte: SHA_X } })), /cases lues dans un autre fichier/);
  assert.match(raisons(juger({ cases: null })), /cases lues dans un autre fichier/);
});

test('347a-17 PV lu par le programme : résultat, exercice ou SIREN différents du fait', () => {
  assert.match(raisons(juger({ pv: PV({ resultat: 1234600 }) })), /résultat lu par le programme ≠ résultat du fait/);
  assert.match(raisons(juger({ pv: PV({ clos: N1 - 1 }) })), /exercice clos lu par le programme/);
  assert.match(raisons(juger({ pv: PV({ sens: null }) })), /résultat non lu par le programme/);
  assert.match(raisons(juger({ faits: [fait('plaquette'), fait('pv-approbation', { siren: '000000001' })], pv: PV({ siren: '000000002' }) })), /SIREN du fait ≠ SIREN lu/);
});

test('347a-18 clé : forme stricte, aller-retour', () => {
  const k = cleFaitEnregistre({ entite: 'ENT', exercice: N1, sorte: 'plaquette', empreinte: SHA_P });
  assert.equal(k, `enregistre:ent:${N1}:plaquette:${SHA_P}`);
  assert.deepEqual(lireCle(k), { entite: 'ent', exercice: N1, sorte: 'plaquette', empreinte: SHA_P });
  assert.equal(cleFaitEnregistre({ entite: 'ENT', exercice: N1, sorte: 'recu', empreinte: SHA_P }), null);
  assert.equal(cleFaitEnregistre({ entite: 'ENT', exercice: N1, sorte: 'plaquette', empreinte: 'abc' }), null);
  assert.equal(lireCle('enregistre:ent:2030:plaquette:xyz'), null);
});

test('347a-19 PV lu par le programme dans un autre fichier que le fait PV (projet non signé) → a-prouver', () => {
  assert.match(raisons(juger({ pv: PV({ doc: `doc:${SHA_X}:jur-entite-v5` }) })), /PV lu par le programme dans un autre fichier/);
  assert.match(raisons(juger({ pv: PV({ doc: undefined }) })), /PV lu par le programme dans un autre fichier/);
});

test('347a-20 dates impossibles refusées sans plantage ; décision future ; SIREN plaquette ≠ PV', () => {
  const r = fusionnerLectures(lecture('plaquette', 'a1', { au: '2030-13-01' }), lecture('plaquette', 'a2', { au: '2030-13-01' }), MAINTENANT);
  assert.match(/** @type {any} */ (r).raison, /date « au » illisible/);
  for (const d of ['2031-02-30T10:00:00Z', '5']) {
    const l = lecture('plaquette', 'a2', {}, { lu_par: { agent: 'a2', date: d } });
    assert.match(/** @type {any} */ (fusionnerLectures(lecture('plaquette', 'a1'), l, MAINTENANT)).raison, /date de lecture illisible/);
  }
  assert.match(raisons(juger({ faits: [fait('plaquette'), fait('pv-approbation', { date_decision: '2031-07-01' })], pv: PV({ date_ag: '2031-07-01' }) })), /date de décision avant la clôture ou future/);
  assert.match(raisons(juger({ faits: [fait('plaquette', { siren: '000000001' }), fait('pv-approbation', { siren: '000000002' })], pv: PV({ siren: '000000002' }) })), /SIREN de la plaquette ≠ SIREN du PV/);
});

test('347a-21 valeur facultative sans citation, dénomination vide ou non texte → refus ; tiret long normalisé', () => {
  const l = lecture('pv-approbation', 'a2', { exercice_du: `${N1}-01-01` }); l.citations = l.citations.filter((c) => c.champ !== 'exercice_du');
  assert.match(/** @type {any} */ (fusionnerLectures(lecture('pv-approbation', 'a1', { exercice_du: `${N1}-01-01` }), l, MAINTENANT)).raison, /« exercice_du » sans phrase citée/);
  assert.match(/** @type {any} */ (fusionnerLectures(lecture('plaquette', 'a1', { denomination: '...' }), lecture('plaquette', 'a2', { denomination: '-' }), MAINTENANT)).raison, /dénomination illisible/);
  assert.match(/** @type {any} */ (fusionnerLectures(lecture('plaquette', 'a1', { denomination: true }), lecture('plaquette', 'a2', { denomination: 'true' }), MAINTENANT)).raison, /dénomination illisible/);
  assert.equal(normaliserNom('Exemple\u2014Invente'), normaliserNom('Exemple - Invente'));
});

test('347a-22 faits en double pour le même fichier ; résultat négatif annoncé bénéfice ; entité en minuscules', () => {
  const p = fait('plaquette');
  assert.match(raisons(juger({ faits: [p, { ...p }, fait('pv-approbation')] })), /faits enregistrés en double/);
  assert.match(raisons(juger({ pv: PV({ resultat: -1234500 }) })), /résultat non lu par le programme/);
  assert.equal(verifierIdentiteBilanN1({ entite: 'ent', an: AN, faits: [fait('plaquette'), fait('pv-approbation')], empreintes: { plaquette: SHA_P, pv: SHA_V }, cases: CASES(), pv: PV(), maintenant: MAINTENANT }).statut, STATUT_IDENTIFIE);
});
