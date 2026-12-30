// Lot FCI-32-frais-1 (30/12/2026, fiche docs/lancements/LOT-FCI-32-frais-1.json, avis « pro » avant le code) : raisons vraies des
// virements de notes de frais (famille 7) : motif des noms élargi, plusieurs mois et mois MMAA lus sur le virement, raison de lecture
// qui recopie les contrôles rangés, raison chiffrée sans nouveau calcul, forme lue sur le motif d'en face gardée pour la TVA, mention
// « lien à confirmer » d'un virement au gérant sans motif (famille 11). Un test par cas de la fiche (C1 à C21).
// Noms de fichiers, libellés, dates et montants INVENTÉS (aucune valeur réelle) ; seul le nom de l'entité vient du réglage.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { jugerBanqueEntite, reglesDe, MOTIF_EN_FACE, FORME_MOTIF, FORMES_MOTIF, VERSION_BANQUE_ENTITE, nette } from '../compta/faits/banque-entite.js';
import { moisDuVirement, moisDuNom, raisonLecture, RAISONS_FRAIS, mentionMemeMontant } from '../compta/faits/frais-entite.js';
import { fraisControles, LECTEURS, entreeDe } from '../api/_compta_faits_documents.js';
import { lireNoteFrais, VERSION_NOTE_FRAIS } from '../compta/faits/note-frais.js';
import { raisonNoteFrais, TEXTES_HC, VERSION_CA3 } from '../compta/faits/ca3-entite.js';
import { phraseClassement } from '../compta/preuves/charger.mjs';

const CFG = reglesDe('FCI');
const MOTIF = new RegExp(entreeDe('FCI', 'frais').motif);
const net = (l) => nette(l);
const L = (id, date, montant, libelle) => ({ id, compte: 'fci-ca-courant', date, montant, libelle });
const NU = (j) => `${j.slice(8, 10)}.${j.slice(5, 7)} Virement Vir Inst vers dupont Sg | ¨`; // inventé
const S = (id, date, montant) => ({ id, compte: 'fci-ca-courant', date, montant, libelle: NU(date) });
const F = (id, date, montant, suite, de = 'S.A.R.L. FCI') => ({ id, compte: 'sg-courant', date, montant, libelle: `VIR INST RE 570000000001 | DE: ${de}${suite ? ` | ${suite}` : ''}` }); // inventé
const juge = (lignes, frais = [], autres = []) => { const j = jugerBanqueEntite({ an: 2025, lignes, autres, cfg: CFG, frais }); return { j, par: Object.fromEntries(j.lignes.map((l) => [l.id, l])) }; };
const NOTE = (cle, mois, total, controles = null) => ({ cle, forme: 'note', mois, total, aProuver: !!controles, ...(controles ? { controles } : {}) });
const KM = (cle, mois, total, controles = null) => ({ cle, forme: 'releve-km', mois, total, aProuver: !!controles, ...(controles ? { controles } : {}) });
const EF = `${MOTIF_EN_FACE} (sg-courant)`;
const RIEN_LU = ['aucune ligne de dépense lue', 'total imprimé non lu (dernier montant de la note)'];
const FORME_NR = 'forme non reconnue (ni relevé de km ni note de frais)';
const TAUX = 'taux au km illisible (3 décimales au plus)';
const NOM_DIFF = 'mois du nom du fichier différent du mois imprimé';
/** faux magasin de faits : un jeu actif de frais et les faits de chaque document */
const magasin = (docs, faitsDe = {}, version = VERSION_NOTE_FRAIS) => ({
  jeuActif: async (nom) => (nom === 'documents-fci-frais' ? { cle: 'jeu:f', valeur: { version_code: version, docs } } : null),
  faitsDuDoc: async (_t, cle) => faitsDe[cle] || []
});

test('C1 : virement de deux mois (le premier sans année), note de deux mois à prouver : raison de lecture, jamais « aucun » ni « plusieurs »', async () => {
  assert.deepEqual(moisDuVirement(net('frais mai juin 2025')), { mois: ['2025-05', '2025-06'], forme: 'note', repere: true });
  assert.deepEqual(moisDuVirement(net('frais mai et juin 2025')).mois, ['2025-05', '2025-06']);
  const docs = [{ doc: 'doc:mj', nom: '2025-05 - Note de frais mai et juin 2025 - FCI.doc', a_prouver: RIEN_LU, controles_lecture: RIEN_LU, texte_sha: 't' }]; // inventé
  const faitsDe = { 'doc:mj': [['fait:e', { periode_imprimee: 'FRAIS ZZ MAI juin 25', texte_sha: 't', champs: { etiquette: 'note' } }]] }; // inventé
  const frais = await fraisControles(2025, 'FCI', magasin(docs, faitsDe));
  assert.deepEqual(frais, [{ cle: 'doc:mj', forme: 'note', mois: ['2025-05', '2025-06'], total: null, aProuver: true, controles: RIEN_LU }]);
  const { par } = juge([S('a', '2025-06-20', -1234)], frais, [F('f', '2025-06-20', 1234, 'MOTIF: frais mai juin 2025')]); // inventé
  assert.equal(par.a.raison.startsWith(raisonLecture(RIEN_LU)), true, par.a.raison);
  assert.equal(raisonLecture(RIEN_LU), 'note de frais : document du mois à prouver (lecture par l\'appli : aucune ligne de dépense lue ; total imprimé non lu (dernier montant de la note))');
  assert.equal(par.a.statut, 'a-prouver'); assert.equal(par.a.preuve, null); assert.equal(par.a.montant, -1234); // inventé
  assert.ok(!par.a.raison.includes(RAISONS_FRAIS.aucun) && !par.a.raison.includes(RAISONS_FRAIS.plusieurs));
});

test('C2 : note « AAAA-MM-JJ - Note de frais <mois> » entre dans le motif, nom accepté, lien au centime ou raison chiffrée', () => {
  const nom = '2025-04-17 - Note de frais mars 2025 - FCI.pdf'; // inventé
  assert.ok(MOTIF.test(nom));
  assert.deepEqual(moisDuNom(nom), ['2025-03']);
  assert.deepEqual(LECTEURS['note-frais'].nom(nom, { moisImprimes: ['2025-03'], mois: '2025-03' }), []);
  const v = [S('a', '2025-04-18', -4321)], en = [F('f', '2025-04-18', 4321, 'DATE: 18/04/2025 | REF: frais mars 2025')]; // inventé
  let r = juge(v, [NOTE('doc:m', ['2025-03'], 4321)], en).par; // inventé
  assert.equal(r.a.preuve, 'doc:m'); assert.ok(r.a.raison.startsWith(RAISONS_FRAIS.note));
  r = juge(v, [NOTE('doc:m', ['2025-03'], 4000)], en).par; // inventé
  assert.ok(r.a.raison.startsWith(`${RAISONS_FRAIS.total} : total imprimé 40,00 € pour un virement de 43,21 €`), r.a.raison); // inventé
  assert.ok(!r.a.raison.includes(RAISONS_FRAIS.aucun));
});

test('C3 : « Frais supplémentaires » daté du mois d\'après : mois des mots du nom ; à prouver = raison de lecture d\'abord, total de l\'autre note en suffixe', async () => {
  const nom = '2025-05-06 - Frais supplémentaires avril 2025 - FCI.pdf'; // inventé
  assert.ok(MOTIF.test(nom)); assert.deepEqual(moisDuNom(nom), ['2025-04'], 'jamais le mois de la date du nom');
  const docs = [{ doc: 'doc:s', nom, a_prouver: [FORME_NR], controles_lecture: [FORME_NR], texte_sha: 't' }];
  const frais = await fraisControles(2025, 'FCI', magasin(docs));
  assert.deepEqual(frais[0].mois, ['2025-04']);
  const v = [S('a', '2025-05-06', -654)], en = [F('f', '2025-05-06', 654, 'MOTIF: frais supp avril 2025')]; // inventé
  const autre = NOTE('doc:n', ['2025-04'], 3000); // inventé
  let r = juge(v, [autre, ...frais], en).par;
  assert.ok(r.a.raison.startsWith(`${raisonLecture([FORME_NR])} ; total imprimé 30,00 € pour un virement de 6,54 €`), r.a.raison); // inventé
  assert.ok(!r.a.raison.startsWith(RAISONS_FRAIS.total), 'jamais « total différent » seul');
  r = juge(v, [autre, NOTE('doc:s', ['2025-04'], 654)], en).par; // inventé : lu et contrôlé, seul au total égal
  assert.equal(r.a.preuve, 'doc:s');
});

test('C4 : en-tête « Frais supplémentaires … » non lu par le lecteur : forme non reconnue, forme et mois du nom, raison de lecture, jamais un lien', async () => {
  const lu = lireNoteFrais('Frais supplementaires avril 2025\n03/04 Repas 6.54\n6.54'); // inventé
  assert.equal(lu.forme, null); assert.deepEqual(lu.aProuver, [FORME_NR]);
  const docs = [{ doc: 'doc:s', nom: '2025-05-06 - Frais supplémentaires avril 2025 - FCI.pdf', a_prouver: [FORME_NR, 'texte OCR : note non prouvée (pièce à fournir : fichier texte)'], texte_sha: 't' }]; // inventé
  const [d] = await fraisControles(2025, 'FCI', magasin(docs));
  assert.equal(d.forme, 'note'); assert.deepEqual(d.mois, ['2025-04']); assert.equal(d.aProuver, true);
  const r = juge([L('a', '2025-05-06', -654, '06.05 Virement Web Utilisateur frais avril 2025')], [d]).par; // inventé
  assert.equal(r.a.raison, raisonLecture(d.controles)); assert.equal(r.a.preuve, null);
  assert.ok(r.a.raison.includes('lecture par l\'appli : forme non reconnue'));
});

test('C5 : note de trois mois : trois mois du nom ; candidate d\'un virement d\'un seul de ses mois et des trois mêmes mois, jamais de deux', () => {
  const nom = '2025-09-30 - Ajout frais avril-mai-juin 2025 - FCI.docx'; // inventé
  assert.ok(MOTIF.test(nom)); assert.deepEqual(moisDuNom(nom), ['2025-04', '2025-05', '2025-06']);
  const d = NOTE('doc:3', ['2025-04', '2025-05', '2025-06'], null, [FORME_NR]);
  const r = juge([
    L('un', '2025-07-01', -100, '01.07 Virement Web Utilisateur frais mai 2025'), // inventé
    L('trois', '2025-07-02', -200, '02.07 Virement Web Utilisateur frais avril mai juin 2025'), // inventé
    L('deux', '2025-07-03', -300, '03.07 Virement Web Utilisateur frais avril mai 2025') // inventé
  ], [d]).par;
  assert.equal(r.un.raison, raisonLecture([FORME_NR]));
  assert.equal(r.trois.raison, raisonLecture([FORME_NR]));
  assert.equal(r.deux.raison, `${RAISONS_FRAIS.plusieurs}${RAISONS_FRAIS.memesMois}`);
});

test('C6 : justificatifs, tickets et factures restent hors motif ; noms à voir des achats inchangés', () => {
  for (const n of ['2025-04 - Justificatifs mars-avril 2025 - FCI.pdf', '2025-05 - Justificatifs ajout avril 2025 - FCI.pdf', '2025-12-09 - Tickets de caisse novembre (scan 1) - FCI.pdf', // inventé
    '2025-02-01 - Facture logiciel - FCI.pdf', '2025-03-02 - Train aller - FCI.pdf', '2025-03-03 - Course VTC - FCI.pdf', '2025-03-04 - Achat en ligne - FCI.pdf', '2025-03-05 - Avis de contravention - FCI.pdf']) assert.ok(!MOTIF.test(n), n); // inventé
  for (const n of ['2031-01 - Note de frais janvier 2031 - FCI.doc', '2031-02 - Frais km février 2031 - FCI.xlsm', '2031-03 - Déplacements mars 2031 - FCI.docx']) assert.ok(MOTIF.test(n), n); // inventé
  const achats = entreeDe('FCI', 'achats');
  assert.ok(achats && (achats.nomsDouteux || []).includes('facture') && achats.nomsDouteux.includes('avoir'));
});

test('C7 : mois MMAA du motif lu ; la raison ne dit plus « mois non imprimé » ; relevé à prouver = raison de lecture ; jamais un lien', () => {
  assert.deepEqual(moisDuVirement(net('frais km 0425')), { mois: ['2025-04'], forme: 'releve-km', repere: true });
  const r = juge([S('a', '2025-05-02', -2468)], [KM('doc:k', ['2025-04'], null, [TAUX])], [F('f', '2025-05-02', 2468, 'REF: frais km 0425')]).par; // inventé
  assert.ok(!r.a.raison.includes(RAISONS_FRAIS.sansMois));
  assert.ok(r.a.raison.startsWith(raisonLecture([TAUX])), r.a.raison); assert.equal(r.a.preuve, null);
});

test('C8 : six formes réelles de motif « km » : forme lue sur le motif gardée dans la raison ; TVA « indemnité kilométrique », aucune valeur changée', () => {
  for (const m of ['MOTIF: frais km avril 25', 'DATE: 02/05/2025 | REF: Frais Km Avril 2025', 'REF: frais km 0425', 'MOTIF: frais KM avril 25 | REF: frais KM avril 25', 'MOTIF: frais km avr 25']) { // inventé
    const l = juge([S('a', '2025-05-02', -1357)], [], [F('f', '2025-05-02', 1357, m)]).par.a; // inventé
    assert.ok(l.raison.endsWith(`${EF}${FORME_MOTIF}${FORMES_MOTIF['releve-km']}`), `${m} → ${l.raison}`);
    assert.equal(raisonNoteFrais(l), TEXTES_HC.km);
  }
  const n = juge([S('a', '2025-05-02', -1357)], [], [F('f', '2025-05-02', 1357, 'MOTIF: frais avril 2025')]).par.a; // inventé
  assert.ok(n.raison.endsWith(`${FORME_MOTIF}${FORMES_MOTIF.note}`));
  assert.equal(raisonNoteFrais(n), `${n.raison} : ${TEXTES_HC.tickets}`);
  // sans le texte de forme (classement d'avant) : forme non lue, comme avant
  const vieux = { ...n, raison: `${RAISONS_FRAIS.aucun}${EF}` };
  assert.equal(raisonNoteFrais(vieux), `${vieux.raison} : ${TEXTES_HC.formeNonLue}`);
  // aller-retour : le texte est la constante exportée par le classement et lue par la TVA
  const src = fs.readFileSync(new URL('../compta/faits/ca3-entite.js', import.meta.url), 'utf8');
  assert.ok(/FORME_MOTIF/.test(src) && !/forme lue sur le motif/.test(src), 'texte importé, jamais recopié');
});

test('C9 : famille 11 sans motif en face, une seule note contrôlée sans virement au même montant : « lien à confirmer », rien d\'autre ne change', () => {
  const lignes = [S('a', '2025-10-03', -987)], autres = [F('f', '2025-10-03', 987, 'DATE: 03/10/2025 11:27')]; // inventé
  const frais = [NOTE('doc:sep', ['2025-09'], 987)]; // inventé
  const avant = juge(lignes, [], autres).par.a, { j, par } = juge(lignes, frais, autres);
  const a = par.a;
  assert.equal(a.famille, 11); assert.equal(a.statut, avant.statut); assert.equal(a.preuve, avant.preuve); assert.equal(a.montant, avant.montant);
  assert.equal(a.raison, `${avant.raison}${mentionMemeMontant('doc:sep')}`);
  assert.equal(mentionMemeMontant('doc:sep'), ' ; note de frais doc:sep du même montant vue en base, lien à confirmer : virement sans motif imprimé');
  assert.deepEqual(j.sansLigne.filter((x) => x.cle === 'doc:sep').map((x) => x.raison), [RAISONS_FRAIS.sansLigne]);
  // F5 : débit daté avant le premier jour du premier mois imprimé de la note : aucune mention
  assert.equal(juge([S('a', '2025-08-29', -987)], frais, [F('f', '2025-08-29', 987, 'DATE: 29/08/2025')]).par.a.raison, juge([S('a', '2025-08-29', -987)], [], [F('f', '2025-08-29', 987, 'DATE: 29/08/2025')]).par.a.raison); // inventé
});

test('C10 : même montant sur deux notes sans virement, ou sur deux débits de la famille 11 : aucune mention', () => {
  const autres = [F('f', '2025-10-03', 987, 'DATE: 03/10/2025')]; // inventé
  const sans = juge([S('a', '2025-10-03', -987)], [], autres).par.a.raison; // inventé
  assert.equal(juge([S('a', '2025-10-03', -987)], [NOTE('doc:1', ['2025-09'], 987), NOTE('doc:2', ['2025-08'], 987)], autres).par.a.raison, sans); // inventé
  const deux = juge([S('a', '2025-10-03', -987), S('b', '2025-10-10', -987)], [NOTE('doc:1', ['2025-09'], 987)], [...autres, F('g', '2025-10-10', 987, 'DATE: 10/10/2025')]).par; // inventé
  assert.ok(!deux.a.raison.includes('lien à confirmer') && !deux.b.raison.includes('lien à confirmer'));
});

test('C11 : libellés tronqués ou coupés, résultats de la base ; MMAA isolé seulement, juste après le mot repère', () => {
  const cas = [
    ['26.02 Virement Web Utilisateur frais Km janvi | ¨ | frais Km janvier 2025', ['2025-01']],
    ['28.02 Virement Web Utilisateur frais km fev 2 | frais km fev 25', ['2025-02']],
    ['31.12 Virement Web Utilisateur Gs Km dec 25 | Km dec 25frais kilometrique decembre 2025', ['2025-12']],
    ['31.12 Virement Web Utilisateur Gs frais dec25 | frais dec25frais depenses Decembre 2025', ['2025-12']],
    ['Virement frais 2025', []], ['Virement frais 1325', []], ['Virement frais 10251', []], ['Virement frais 04251', []], ['Virement frais km 004 25', []],
    ['Virement frais mai | juin 2025', ['2025-06']], ['Virement frais janvi juin 2025', ['2025-06']], ['Virement frais juin 251', []],
    ['Virement frais restauration 0425', []], ['Virement frais 0425', ['2025-04']], ['Virement km 1125', ['2025-11']], ['Virement frais km1125', []]
  ];
  for (const [l, mois] of cas) assert.deepEqual(moisDuVirement(net(l)).mois, mois, l);
});

test('C12 : virement d\'un mois et note de deux mois = candidate (base) ; virement de deux mois et note d\'un seul = « plusieurs … »', () => {
  const v = (id, m) => L(id, '2025-08-01', -1000, `01.08 Virement Web Utilisateur frais ${m}`); // inventé
  assert.equal(juge([v('a', 'juillet 2025')], [NOTE('doc:1', ['2025-06', '2025-07'], 1000)]).par.a.preuve, 'doc:1'); // inventé
  const r = juge([v('a', 'juin juillet 2025')], [NOTE('doc:1', ['2025-07'], 1000)]).par; // inventé
  assert.equal(r.a.raison, `${RAISONS_FRAIS.plusieurs}${RAISONS_FRAIS.memesMois}`); assert.equal(r.a.preuve, null);
  assert.ok(r.a.raison.startsWith(RAISONS_FRAIS.plusieurs));
  // virement de deux mois et note contrôlée des deux mêmes mois au total égal : lien
  assert.equal(juge([v('a', 'juin juillet 2025')], [NOTE('doc:2', ['2025-06', '2025-07'], 1000)]).par.a.preuve, 'doc:2'); // inventé
});

test('C13 : documents déjà lus : lecteur inchangé, contrôles des noms AAAA-MM inchangés, contrôlés repris tels quels', async () => {
  assert.equal(VERSION_NOTE_FRAIS, 'note-frais-v3');
  const nom = LECTEURS['note-frais'].nom;
  assert.deepEqual(nom('2031-01 - Note de frais janvier 2031 - FCI.doc', { moisImprimes: ['2031-01'] }), []);
  assert.deepEqual(nom('2031-06 - Note de frais juin-juillet 2031 - FCI.doc', { moisImprimes: ['2031-06', '2031-07'] }), []);
  assert.deepEqual(nom('2031-07 - Note de frais juin-juillet 2031 - FCI.doc', { moisImprimes: ['2031-06', '2031-07'] }), []);
  assert.deepEqual(nom('2031-02 - Frais km février 2031 - FCI.xlsm', { mois: '2031-02' }), []);
  assert.deepEqual(nom('2031-02 - Frais km février 2031 - FCI.xlsm', { mois: null }), [NOM_DIFF]);
  const docs = [{ doc: 'doc:n', nom: '2025-01 - Note de frais janvier 2025 (inventée) - FCI.doc', a_prouver: [], texte_sha: 't' }];
  const faitsDe = { 'doc:n': [['fait:a', { montant: 1234, periode_imprimee: 'FRAIS ZZ 01/2025', texte_sha: 't', champs: { etiquette: 'note' } }]] }; // inventé
  assert.deepEqual(await fraisControles(2025, 'FCI', magasin(docs, faitsDe)), [{ cle: 'doc:n', forme: 'note', mois: ['2025-01'], total: 1234, aProuver: false }]); // inventé
  assert.deepEqual(await fraisControles(2025, 'FCI', magasin(docs, faitsDe, 'note-frais-v2')), [], 'autre version : ignorée');
  const lecteurs = JSON.parse(fs.readFileSync(new URL('../config/lecteurs.json', import.meta.url), 'utf8'));
  assert.equal(lecteurs.notefrais, 'note-frais-v3');
});

test('C14 : « frais décembre janvier <année> » : décembre n\'hérite jamais d\'une année (jamais année − 1)', () => {
  assert.deepEqual(moisDuVirement(net('frais decembre janvier 2026')).mois, ['2026-01']);
  assert.deepEqual(moisDuVirement(net('frais juin mai 2025')).mois, ['2025-05']);
  assert.deepEqual(moisDuVirement(net('frais mai mai 2025')).mois, ['2025-05']);
  assert.deepEqual(moisDuVirement(net('frais avril/mai & juin 2025')).mois, ['2025-04', '2025-05', '2025-06']);
});

test('C15 : virement de deux mois, seule une note d\'un des mois : « aucun document des mêmes mois » ; aucun document : « aucun document du mois rangé »', () => {
  const v = [L('a', '2025-08-01', -1000, '01.08 Virement Web Utilisateur frais juin juillet 2025')]; // inventé
  assert.equal(juge(v, [NOTE('doc:1', ['2025-06'], 1000)]).par.a.raison, `${RAISONS_FRAIS.plusieurs}${RAISONS_FRAIS.memesMois}`); // inventé
  assert.equal(juge(v, [NOTE('doc:1', ['2025-06'], null, RIEN_LU)]).par.a.raison, `${RAISONS_FRAIS.plusieurs}${RAISONS_FRAIS.memesMois}`);
  assert.equal(juge(v, []).par.a.raison, RAISONS_FRAIS.aucun);
  assert.equal(juge(v, [KM('doc:k', ['2025-06', '2025-07'], 1000)]).par.a.raison, RAISONS_FRAIS.aucun, 'autre forme : pas un document de ces mois'); // inventé
});

test('C16 : « AAAA-MM - Déplacements <mois A> » à en-tête <mois B> : mois réunis ; ligne A raison de lecture, ligne B reliée + « autre document du mois à prouver »', async () => {
  const docs = [
    { doc: 'doc:d', nom: '2025-04 - Déplacements avril 2025 - FCI.docx', a_prouver: [NOM_DIFF], controles_lecture: [], texte_sha: 't' }, // inventé
    { doc: 'doc:j', nom: '2025-06 - Déplacements juin 2025 - FCI.docx', a_prouver: [], controles_lecture: [], texte_sha: 'u' } // inventé
  ];
  const faitsDe = {
    'doc:d': [['fait:d', { montant: 500, periode_imprimee: 'Deplacement juin 2025', texte_sha: 't', champs: { etiquette: 'note' } }]], // inventé
    'doc:j': [['fait:j', { montant: 800, periode_imprimee: 'Deplacement juin 2025', texte_sha: 'u', champs: { etiquette: 'note' } }]] // inventé
  };
  const frais = await fraisControles(2025, 'FCI', magasin(docs, faitsDe));
  assert.deepEqual(frais[0], { cle: 'doc:d', forme: 'note', mois: ['2025-04', '2025-06'], total: null, aProuver: true, controles: [NOM_DIFF] });
  const r = juge([
    L('a', '2025-05-02', -500, '02.05 Virement Web Utilisateur frais deplacement avril 2025'), // inventé
    L('b', '2025-07-02', -800, '02.07 Virement Web Utilisateur frais deplacement juin 2025') // inventé
  ], frais).par;
  assert.equal(r.a.raison, raisonLecture([NOM_DIFF])); assert.ok(r.a.raison.includes('mois du nom'));
  assert.equal(r.b.preuve, 'doc:j'); assert.equal(r.b.raison, `${RAISONS_FRAIS.note}${RAISONS_FRAIS.autre}`);
});

test('C17 : nom « AAAA-MM - Note de frais <autre mois> » : contrôle de la base gardé ; mots du nom seulement pour « AAAA-MM-JJ - … »', () => {
  const nom = LECTEURS['note-frais'].nom;
  assert.deepEqual(nom('2031-05 - Note de frais avril 2031 - FCI.doc', { moisImprimes: ['2031-04'] }), [NOM_DIFF]);
  assert.deepEqual(nom('2025-05-03 - Note de frais avril 2025 - FCI.pdf', { moisImprimes: ['2025-04'] }), []);
  assert.deepEqual(nom('2025-05-03 - Note de frais avril 2025 - FCI.pdf', { moisImprimes: ['2025-03'] }), [NOM_DIFF]);
  assert.deepEqual(nom('2025-05-03 - Note de frais - FCI.pdf', { moisImprimes: ['2025-04'] }), ['mois du nom non lu']);
  assert.deepEqual(nom('2025-05-03 - Frais km 0425 - FCI.xlsm', { mois: '2025-04' }), []);
});

test('C18 : plusieurs documents à prouver du mois et un contrôlé de total différent : lecture d\'abord, contrôles sans doublon dans l\'ordre des clés, puis total ; texte indépendant de l\'ordre', () => {
  const frais = [NOTE('doc:b', ['2025-04'], null, [FORME_NR, 'texte OCR : x']), NOTE('doc:a', ['2025-04'], null, [FORME_NR, 'total imprimé non lu (dernier montant de la note)']), NOTE('doc:c', ['2025-04'], 2500)]; // inventé
  const v = [L('a', '2025-05-02', -700, '02.05 Virement Web Utilisateur frais avril 2025')]; // inventé
  const attendu = `${raisonLecture([FORME_NR, 'total imprimé non lu (dernier montant de la note)', 'texte OCR : x'])} ; total imprimé 25,00 € pour un virement de 7,00 €`; // inventé
  assert.equal(juge(v, frais).par.a.raison, attendu);
  assert.equal(juge(v, [...frais].reverse()).par.a.raison, attendu);
  assert.equal(juge(v, [frais[2], frais[0], frais[1]]).par.a.raison, attendu);
});

test('C19 : relevé de km « AAAA-MM-JJ - Frais km MMAA » de l\'exercice suivant entre seul ; mois MMAA du nom', () => {
  assert.ok(MOTIF.test('2026-03-05 - Frais km 0226 - FCI.xlsm')); // inventé
  assert.deepEqual(moisDuNom('2026-03-05 - Frais km 0226 - FCI.xlsm'), ['2026-02']);
  for (const n of ['Note de frais février BROUILLON .xlsx', 'Frais fevrier26 .xlsx', 'Frais0226 .zip', '2026-03-05 - Justificatifs février 2026 - FCI.pdf']) assert.ok(!MOTIF.test(n), n); // inventé
});

test('C20 : nom en NFD « Frais supplémentaires » : hors motif ; motif écrit en NFC', () => {
  const nfc = '2025-05-06 - Frais supplémentaires avril 2025 - FCI.pdf'; // inventé
  assert.ok(MOTIF.test(nfc)); assert.ok(!MOTIF.test(nfc.normalize('NFD')));
  const m = entreeDe('FCI', 'frais').motif;
  assert.equal(m, m.normalize('NFC')); assert.ok(m.includes('Frais supplémentaires'.normalize('NFC')));
});

test('C21 : autre entité ou exercice sans dossier de frais : aucun document, jugement de la base ; versions suivantes', async () => {
  assert.deepEqual(await fraisControles(2025, 'CHELSY', magasin([])), []);
  assert.deepEqual(await fraisControles(2024, 'FCI', { jeuActif: async () => null, faitsDuDoc: async () => [] }), []);
  const autres = [L('p', '2025-01-04', -3500, '04.01 Cotis Offre Compte à composer Pro | Facture N°0000000000001')]; // inventé
  assert.deepEqual(jugerBanqueEntite({ an: 2025, lignes: autres, cfg: CFG }).lignes, jugerBanqueEntite({ an: 2025, lignes: autres, cfg: CFG, frais: [NOTE('doc:n', ['2025-01'], 3500)] }).lignes); // inventé
  assert.equal(VERSION_BANQUE_ENTITE, 'banque-entite-19'); assert.equal(VERSION_CA3, 'ca3-entite-10');
});

test('Relecture MOYEN 2 : relevé de km à prouver dont le premier trajet tombe le mois d\'avant : mois du nom seul, la ligne km du mois d\'avant garde « aucun document du mois rangé »', async () => {
  // inventé : relevé de juin, premier trajet le dernier jour de mai, taux illisible (à prouver)
  const docs = [{ doc: 'doc:k', nom: '2027-07-03 - Frais km 0627 - FCI.xlsm', a_prouver: [TAUX], controles_lecture: [TAUX], texte_sha: 't' }]; // inventé
  const faitsDe = { 'doc:k': [ // inventé
    ['fait:k', { texte_sha: 't', champs: { etiquette: 'releve-km', taux_millieme: null, km_total: 30 } }],
    ['fait:t1', { date: '2027-05-31', texte_sha: 't', champs: { etiquette: 'trajet', km: 10 } }],
    ['fait:t2', { date: '2027-06-04', texte_sha: 't', champs: { etiquette: 'trajet', km: 20 } }]
  ] };
  const frais = await fraisControles(2027, 'FCI', magasin(docs, faitsDe));
  assert.deepEqual(frais, [{ cle: 'doc:k', forme: 'releve-km', mois: ['2027-06'], total: null, aProuver: true, controles: [TAUX] }]);
  const j = jugerBanqueEntite({ an: 2027, cfg: CFG, frais, autres: [], lignes: [
    L('m', '2027-06-02', -111, '02.06 Virement Web Utilisateur frais km mai 2027'), // inventé
    L('j', '2027-07-04', -222, '04.07 Virement Web Utilisateur frais km juin 2027') // inventé
  ] });
  const par = Object.fromEntries(j.lignes.map((l) => [l.id, l]));
  assert.ok(par.m.raison.startsWith(RAISONS_FRAIS.aucun), par.m.raison); assert.ok(!par.m.raison.includes('lecture par l\'appli'), par.m.raison);
  assert.ok(par.j.raison.startsWith(raisonLecture([TAUX])), par.j.raison);
});

test('Risques : raison longue lue en entier par la TVA ; journal du robot sans raison ; regroupement par le début fixe', () => {
  const ctrl = Array.from({ length: 12 }, (_, k) => `contrôle inventé numéro ${k} assez long pour la borne`);
  const longue = `${raisonLecture(ctrl)} ; total imprimé 25,00 € pour un virement de 7,00 €`; // inventé
  assert.ok(longue.length > 300);
  assert.equal(raisonNoteFrais({ raison: longue, libelle: 'VIR frais avril 2025', preuve: null }), `${longue} : ${TEXTES_HC.tickets}`);
  assert.ok(raisonLecture(ctrl).startsWith('note de frais : document du mois à prouver (lecture'));
  assert.ok(RAISONS_FRAIS.lecture.startsWith('note de frais : document du mois à prouver (lecture'));
  const p = phraseClassement({ ok: true, reliees: 1, relieesParTotal: 0, aProuver: 2, notesReliees: 0, ventesReliees: 0, sansLigne: 1, lignes: [{ raison: longue }] });
  assert.ok(!/total imprimé|€/.test(p), p);
  const src = fs.readFileSync(new URL('../compta/faits/frais-entite.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
  assert.ok(!/\b20\d\d\b/.test(src) && !/fci|chelli/i.test(src), 'aucune valeur propre à l\'utilisateur');
});
