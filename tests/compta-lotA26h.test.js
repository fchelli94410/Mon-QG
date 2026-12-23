// Lot A26h (action 26, case 218, 23/12/2026, fiche docs/lancements/LOT-A26h.json) : tests écrits AVANT le branchement. Textes,
// noms et montants INVENTÉS (centimes entiers). Attestation annuelle de loyer lue en faits (compta/faits/attestation-loyer.js) ;
// une ligne de loyer encaissé n'est « reliee » que si elle répond à UN débit attesté (0 à 4 jours après), dans la période attestée.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lireAttestationLoyer, faitsAttestationLoyer, lectureAttestationLoyer, VERSION_ATTESTATION_LOYER } from '../compta/faits/attestation-loyer.js';
import { contratDuJeu, FENETRE_J } from '../compta/preuves/contrat-loyer.js';
import { jugerLignes, VERSION_VERDICTS } from '../compta/preuves/verdicts.js';
import { contratsDesRegles } from '../api/_compta_contrats.js';
import { creerFaits, stockageMemoire, cleDoc, cleJeu, cleFin } from '../api/_faits.js';
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
const SHA = 'c'.repeat(64);
const CFG = { reference: 'ZZ000001', beneficiaire: 'Societe Alpha', signes: [SHA] }; // inventé
const MOIS = ['03/01', '04/02', '03/03', '03/04', '05/05', '03/06', '03/07', '04/08', '03/09', '03/10', '04/11', '03/12']; // inventé
/** attestation inventée, mise en page « pdftotext -layout » ; o remplace des morceaux */
const texte = (/** @type {Record<string, any>} */ o = {}) => {
  const lignes = (o.lignes || MOIS.map((d, i) => `   ${i + 1}      ${d}/2025           Virement test                     ${o.montantLigne || '50,00'} €`)).join('\n');
  return `  ATTESTATION – Loyer du bureau de la société ${o.benef || 'Societe Alpha'} –
                  exercice ${o.exTitre || '2025'}
Je soussigné, Monsieur Jean TEST, agissant en qualité de prêteur et de gérant de la société,
atteste que :
1. La société occupe un bureau en vertu de la convention du 01/03/2010 et de son avenant n° 1 référencé
${o.ref || 'ZZ000001'}, établi le 01/02/2020.
2. Selon l’article 5 de cet avenant, le loyer mensuel est fixé, à compter du ${o.effet || '01/09/2019'}, à ${o.partA || '40'} € TTC
pour le bureau et 10 € pour l’emplacement de stationnement et la cave, soit ${o.mensuel || '50'} € par mois.
3. Ces conditions se sont appliquées ${o.sansModif === false ? 'avec un changement' : 'sans modification'} pendant tout l’exercice 2025 (du ${o.du || '01/01/2025'}
au ${o.au || '31/12/2025'}).
4. La société a payé ce loyer par ${o.n || '12'} virements de ${o.unit || '50,00'} € débités de son compte courant, soit ${o.total || '600,00'} € pour l’exercice 2025 :
   N°     Date du débit        Libellé du relevé (extrait)       Montant
${lignes}
                               Total 2025                         ${o.totalTab || '600,00'} €
La présente attestation est établie pour la comptabilité de la société pour l’exercice ${o.exFin || '2025'}.
${o.signe === null ? 'Fait à Ville, le ____ / ____ / ________\n15/01/2026' : `Fait à Ville, le ${o.signe || '15/01/2026'}`}
`;
};
const lire = (/** @type {any} */ o = {}, cfg = CFG, sha = SHA) => lireAttestationLoyer(texte(o), cfg, sha);
const ap = (/** @type {any} */ o, /** @type {RegExp} */ re) => assert.ok(lire(o).aProuver.some((x) => re.test(x)), JSON.stringify(lire(o).aProuver));

test('versions : lecteur dans config/lecteurs.json, verdicts montés', () => {
  assert.equal(VERSION_ATTESTATION_LOYER, req('../config/lecteurs.json').attestationloyer);
  assert.equal(VERSION_VERDICTS, 'verdicts-5'); assert.equal(FENETRE_J, 4);
});

test('attestation complète : valeurs imprimées lues, rien à prouver', () => {
  const r = lire();
  assert.deepEqual(r.aProuver, []);
  assert.equal(r.reference, 'ZZ000001'); assert.equal(r.beneficiaire, 'Societe Alpha'); assert.equal(r.exercice, '2025');
  assert.equal(r.mensuel, 5000); assert.equal(r.effet, '2019-09-01'); assert.equal(r.du, '2025-01-01'); assert.equal(r.au, '2025-12-31');
  assert.equal(r.signe, '2026-01-15'); assert.equal(r.virements.length, 12); assert.equal(r.virements[4].date, '2025-05-05'); assert.equal(r.nombre, 12);
});

test('pièges du texte : chaque contrôle en défaut met le document à prouver', () => {
  assert.match(lireAttestationLoyer('Facture n° 1', CFG, SHA).aProuver[0], /format non lu/);
  ap({ partA: '41' }, /parts du loyer différentes/);
  ap({ exFin: '2024' }, /exercice non lu une seule fois/);
  ap({ signe: null }, /date de signature non lu/);
  const T = (/** @type {string} */ a, /** @type {string} */ b) => lireAttestationLoyer(texte().replace(a, b), CFG, SHA).aProuver;
  assert.ok(T('Fait à Ville, le 15/01/2026', 'Fait à Ville, le   \n\n15/01/2026').some((x) => /date de signature non lu/.test(x)), 'date sur une autre ligne jamais prise');
  assert.ok(T('pour le bureau et 10 €', 'pour le bureau et 10 euros').some((x) => /parts du loyer illisibles/.test(x)));
  assert.ok(T('Total 2025', 'Total 2024').some((x) => /année du total/.test(x)));
  assert.ok(T('appliquées sans modification pendant', 'appliquées pendant').some((x) => /sans modification/.test(x)));
  ap({ signe: '30/12/2025' }, /signée avant la fin de la période/);
  ap({ sansModif: false }, /sans modification/);
  ap({ du: '01/07/2025' }, /différente de l'exercice entier/);
  ap({ effet: '01/03/2025' }, /effet après le début de la période/);
  ap({ unit: '55,00' }, /montant des virements différent/);
  ap({ total: '550,00' }, /total imprimé différent/);
  ap({ totalTab: '550,00' }, /total imprimé différent/);
  ap({ lignes: MOIS.slice(0, 11).map((d, i) => `   ${i + 1}      ${d}/2025      Virement test      50,00 €`) }, /tableau des virements différent/);
  ap({ lignes: MOIS.map((d, i) => `   ${i + 1}      ${i === 3 ? '03/03' : d}/2025      Virement test      50,00 €`) }, /deux virements à la même date/);
  ap({ lignes: MOIS.map((d, i) => `   ${i + 1}      ${d}/${i === 11 ? '2026' : '2025'}      Virement test      50,00 €`) }, /hors de la période/);
  ap({ montantLigne: '45,00' }, /montant d'un virement différent/);
  ap({ ref: 'ZZ000002' }, /référence différente/);
  ap({ benef: 'Societe Beta' }, /bénéficiaire différent/);
  assert.ok(lire({}, { ...CFG, signes: [] }).aProuver.some((x) => /signature non vue/.test(x)));
});

test('faits rangés puis relus : nature attestation, période, dates des débits ; jamais une 2e lecture du texte', () => {
  const { doc, faits, aProuver } = faitsAttestationLoyer({ texte: texte(), octetsSha: SHA, nom: 'n.pdf', id: 'i', origine: 'texte', cfg: CFG });
  assert.deepEqual(aProuver, []); assert.equal(doc[0], cleDoc(SHA, VERSION_ATTESTATION_LOYER)); assert.equal(doc[1].origine, 'texte');
  assert.equal(new Set(faits.map(([k]) => k)).size, faits.length, 'clés de faits distinctes');
  const lu = lectureAttestationLoyer(faits);
  assert.equal(lu.nature, 'attestation'); assert.equal(lu.mensuel, 5000); assert.equal(lu.du, '2025-01-01'); assert.equal(lu.au, '2025-12-31');
  assert.equal(lu.effet, '2019-09-01'); assert.equal(lu.dates.length, 12); assert.equal(lu.nombre, 12); assert.equal(lu.beneficiaire, 'Societe Alpha'); assert.equal(lu.signe, '2026-01-15');
  assert.throws(() => faitsAttestationLoyer({ texte: texte(), octetsSha: 'x', nom: 'n', id: 'i' }), /empreinte/);
});

// --- jugement des lignes
const KD = { doc: cleDoc(SHA, 'v'), mensuel: 5000, effet: '2019-09-01', au: '2025-12-31', du: '2025-01-01', beneficiaire: 'Societe Alpha', montant_ocr: false,
  nature: 'attestation', signe: '2026-01-15', dates: MOIS.map((d) => `2025-${d.slice(3)}-${d.slice(0, 2)}`).sort() }; // inventé
const L = (/** @type {string} */ id, /** @type {string} */ date, extra = {}) => ({ id, compte: 'banque1', date, montant: 5000, libelle: `VIR SOCIETE ALPHA LOYER ${id}`, regle: 'loyer-x', type: 'lmnp', ...extra }); // inventé
const juge = (/** @type {any[]} */ ls, k = KD) => jugerLignes(ls, [], [], { 'loyer-x': { ok: true, contrat: k } });
const v = (/** @type {any} */ r, /** @type {string} */ id) => r.verdicts.find((/** @type {any} */ x) => x.ligne === id);

test('12 crédits aux dates des débits attestés : reliee, raison « attestation de loyer signée le … »', () => {
  const r = juge(KD.dates.map((d, i) => L(`l${i}`, d)));
  for (let i = 0; i < 12; i++) assert.equal(v(r, `l${i}`).verdict, 'reliee', v(r, `l${i}`).raison);
  assert.match(v(r, 'l0').raison, /^attestation de loyer signée le 2026-01-15 \(établie après l'exercice\)/);
  assert.deepEqual(v(r, 'l0').pieces, [KD.doc]);
});

test('fenêtre : 4 jours après le débit = reliee ; 5 jours ou avant le débit = à prouver', () => {
  assert.equal(v(juge([L('a', '2025-03-07')]), 'a').verdict, 'reliee');
  assert.match(v(juge([L('a', '2025-03-08')]), 'a').raison, /aucun virement attesté à cette date/);
  assert.match(v(juge([L('a', '2025-03-02')]), 'a').raison, /aucun virement attesté à cette date/);
});

test('loyer de décembre N-1 crédité en janvier N sans débit attesté = à prouver ; avant la période = hors période', () => {
  assert.match(v(juge([L('a', '2025-01-01')]), 'a').raison, /aucun virement attesté/);
  assert.match(v(juge([L('a', '2024-12-30')]), 'a').raison, /hors de la période/);
});

test('deux crédits pour un même débit attesté : les deux à prouver ; ligne proche de deux débits : à prouver', () => {
  // débit de fin de mois : un crédit le jour même, un autre le 1er du mois suivant (mois différents : seule la règle nouvelle joue)
  const r = juge([L('a', '2025-03-30'), L('b', '2025-04-01')], { ...KD, dates: ['2025-03-30'] });
  assert.match(v(r, 'a').raison, /^plusieurs lignes pour un même virement attesté$/); assert.match(v(r, 'b').raison, /^plusieurs lignes pour un même virement attesté$/);
  const k2 = { ...KD, dates: ['2025-03-07', '2025-03-09'] };
  assert.match(v(juge([L('a', '2025-03-11')], k2), 'a').raison, /plusieurs virements attestés proches/);
});

test('règles existantes gardées : payeur différent, débit inverse', () => {
  assert.match(v(juge([L('a', '2025-03-03', { libelle: 'VIR SOCIETE BETA LOYER' })]), 'a').raison, /payeur différent/);
  const r = juge([L('a', '2025-03-03'), { id: 'r', compte: 'banque1', date: '2025-03-20', montant: -5000, libelle: 'REJET VIREMENT', regle: 'autre', type: 'banque' }]);
  assert.match(v(r, 'a').raison, /repris par un débit inverse/);
});

test('contrat sans nature (avenant) : jugé comme avant, raison « contrat de loyer »', () => {
  const k = { doc: KD.doc, mensuel: 5000, effet: '2024-01-01', au: null, beneficiaire: 'Societe Alpha', montant_ocr: false };
  const r = juge([L('a', '2025-03-05')], k);
  assert.equal(v(r, 'a').verdict, 'reliee'); assert.match(v(r, 'a').raison, /^contrat de loyer :/);
});

// --- contrat tiré du jeu
const docJ = (/** @type {any} */ o = {}) => ({ doc: cleDoc(SHA, VERSION_ATTESTATION_LOYER), texte_sha: 't', a_prouver: [], couvre: true, annee: '2025', ...o });
const jeuJ = (/** @type {any} */ o = {}) => ({ version_code: VERSION_ATTESTATION_LOYER, complet: true, docs: [docJ()], ...o });

test('contratDuJeu : attestation sans dates ou sans période = « dates des virements attestés illisibles »', () => {
  const k = cleDoc(SHA, VERSION_ATTESTATION_LOYER);
  const base = { nature: 'attestation', mensuel: 5000, effet: '2019-09-01', du: '2025-01-01', au: '2025-12-31', beneficiaire: 'Societe Alpha', dates: ['2025-01-03'], nombre: 1, signe: '2026-01-15' };
  const c = (/** @type {any} */ lecture) => contratDuJeu(jeuJ(), VERSION_ATTESTATION_LOYER, {}, new Map([[k, { lecture, origine: 'texte' }]]));
  assert.equal(c(base).ok, true); assert.deepEqual(c(base).contrat.dates, ['2025-01-03']); assert.equal(c(base).contrat.nature, 'attestation');
  assert.match(c({ ...base, dates: [] }).raison, /dates des virements attestés illisibles/);
  assert.match(c({ ...base, du: null }).raison, /dates des virements attestés illisibles/);
  assert.match(c({ ...base, nombre: 2 }).raison, /dates des virements attestés illisibles/);
  assert.match(c({ ...base, nombre: null }).raison, /dates des virements attestés illisibles/);
  assert.match(contratDuJeu(jeuJ({ complet: false }), VERSION_ATTESTATION_LOYER, {}, new Map()).raison, /incomplet/);
});

test('contratsDesRegles : attestation rangée en faits → contrat de nature attestation avec ses 12 dates', async () => {
  const faits = creerFaits(stockageMemoire());
  const cfgE = { E: { documents: [{ id: 'loyer', lecteur: 'attestation-loyer', couverture: 'annuelle', ...CFG }] } };
  const { doc: d, faits: fs } = faitsAttestationLoyer({ texte: texte(), octetsSha: SHA, nom: 'n', id: 'i', origine: 'texte', cfg: CFG });
  const contenu = jeuJ({ docs: [docJ({ texte_sha: d[1].texte_sha })] });
  const cj = cleJeu('documents-e-loyer', 2025, contenu);
  await faits.ajouter([d, ...fs, [cj, contenu], [cleFin('documents-e-loyer', 2025, new Date('2025-12-31T00:00:00Z')), { jeu: cj }]]);
  const c = await contratsDesRegles(2025, faits, [{ id: 'loyer-x', contrat: { entite: 'E', entree: 'loyer' } }], cfgE);
  assert.equal(c['loyer-x'].ok, true, c['loyer-x'].raison); assert.equal(c['loyer-x'].contrat.dates.length, 12); assert.equal(c['loyer-x'].contrat.montant_ocr, false);
});

test('config : règle loyer-fci liée à l\'entrée loyer de son entité, lecteur attestation-loyer, sans familles, couverture annuelle', () => {
  const r = req('../config/classement.json').regles.find((/** @type {any} */ x) => x.id === 'loyer-fci');
  const e = req('../config/classement-entites.json').entites[r.contrat.entite].documents.find((/** @type {any} */ x) => x.id === r.contrat.entree);
  assert.equal(e.lecteur, 'attestation-loyer'); assert.deepEqual(e.familles, []); assert.equal(e.couverture, 'annuelle');
  assert.ok(Array.isArray(e.signes) && e.signes.every((/** @type {string} */ s) => /^[0-9a-f]{64}$/.test(s)));
});

test('robot des documents : attestation de l\'exercice couvre l\'exercice, une autre année ne le couvre pas', async () => {
  const { LECTEURS } = await import('../api/_compta_faits_documents.js');
  const L = LECTEURS['attestation-loyer'];
  const lu = L.lecture(faitsAttestationLoyer({ texte: texte(), octetsSha: SHA, nom: 'n', id: 'i', origine: 'texte', cfg: CFG }).faits);
  assert.equal(L.type, 'attestation-loyer'); assert.equal(L.annee(lu, 2025), '2025'); assert.equal(L.couvre(lu, 2025), true); assert.equal(L.couvre(lu, 2026), false);
});

test('référence comparée par son empreinte (config sans numéro de contrat) ; aucune référence en config = à prouver', async () => {
  const { createHash } = await import('node:crypto');
  const h = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
  const sansRef = { beneficiaire: 'Societe Alpha', signes: [SHA] };
  assert.deepEqual(lire({}, { ...sansRef, reference_sha: h('zz000001') }).aProuver, []);
  assert.ok(lire({}, { ...sansRef, reference_sha: h('zz000002') }).aProuver.some((x) => /référence différente/.test(x)));
  assert.ok(lire({}, sansRef).aProuver.some((x) => /référence absente de l'entrée/.test(x)));
});
