// Audit LMNP du 04/12/2026 : un test de non-régression par point corrigé (fonctions pures, aucun réseau réel).
import test from 'node:test';
import assert from 'node:assert/strict';
const L = await import('../api/_lmnp.js');
const { BIENS, cases, trouverAilleurs, calculerChiffres, fiscalite, ligneLiasse, dateRegistre, dotationAchat, quotePartLigne,
  traitementDe, compteDe, eurosSaisis, saisiesProjection, ligneChargeValide, oublierCaches, registreLMNP, resumeEtatLMNP,
  dateModif, anneesCitees, anneeDuNom, moisCouvert, recuPour, exerciceDe, nonReconnus, fichiersPropres, dossiersLus, fichiersDe } = L;
const { correspond, entreesDepuisFiches, REGLES_INITIALES } = await import('../api/_reglees.js');
const { deuxiemeMoteur, doublonsCharges, doubleAmortissement } = await import('../api/_controles.js');
const { typeConfirme } = await import('../api/_lmnp_mails.js');
const { elementsDe, evaluerElement, nomsPropres } = await import('../api/_fermeture.js');

const bien = (id) => BIENS.find((b) => b.id === id);
const doc = (b, id) => bien(b).docs.find((d) => d.id === id);
const AUJ = '2026-12-04';
const etat = (cs, p) => cs.find((c) => c.periode === p).etat;

// ---------- Cases « Ce qui manque » ----------
test('H1 : relevé de gérance (moisSuivant) nommé à sa date de réception = mois précédent ; période citée prioritaire', () => {
  const crg = doc('lehavre', 'crg');
  const f = [];
  for (let m = 2; m <= 12; m++) f.push({ id: 'x' + m, nom: `2026-${String(m).padStart(2, '0')}-03 - Relevé de gérance Poulet - Le Havre.pdf` });
  const cs = cases(crg, f, 2026, AUJ);
  for (let m = 1; m <= 11; m++) assert.equal(etat(cs, `2026-${String(m).padStart(2, '0')}`), 'ok', `mois ${m}`);
  assert.notEqual(etat(cs, '2026-12'), 'ok', 'décembre pas encore reçu');
  // nom qui cite la période (« octobre 2026 ») reçu le 12/11 : octobre
  assert.deepEqual(moisCouvert(crg, { an: 2026, mois: 11, jour: 12 }, '2026-11-12 - Relevé gérance octobre 2026.pdf'), { an: 2026, mois: 10 });
  assert.deepEqual(moisCouvert(crg, { an: 2026, mois: 11, jour: 12 }, '2026-11-12 - Releve_Poulet_2026_09.pdf'), { an: 2026, mois: 9 });
  // nom AAAA-MM sans jour (robots : période du document) : garde son mois
  assert.deepEqual(moisCouvert(crg, { an: 2026, mois: 11, jour: null }, '2026-11 - Relevé gérance.pdf'), { an: 2026, mois: 11, jour: null });
});

test('H1 : document annuel qui cite son exercice (« Décompte exercice 2025 » reçu en 2026) compte pour 2025', () => {
  const d = doc('lehavre', 'decompte');
  const f = [{ id: 'a', nom: '2026-03-10 - Décompte de charges exercice 2025 - Le Havre.pdf' }];
  assert.equal(cases(d, f, 2025, AUJ)[0].etat, 'ok');
  assert.notEqual(cases(d, f, 2026, AUJ)[0].etat, 'ok');
});

test('exerciceDe : liasse reçue après juillet qui cite un exercice plus ancien ; règles de base', () => {
  assert.equal(exerciceDe('2026-11-25 - Liasse corrigée 2024.pdf', { an: 2026, mois: 11, jour: 25 }), 2024);
  assert.equal(exerciceDe('2026-04-10 - Liasse.pdf', { an: 2026, mois: 4, jour: 10 }), 2025);
  assert.equal(exerciceDe('2026-10-10 - Liasse.pdf', { an: 2026, mois: 10, jour: 10 }), null);
  assert.equal(exerciceDe('2025-12-31 - Bilan.pdf', { an: 2025, mois: 12, jour: 31 }), 2025);
  assert.equal(exerciceDe('2025 - Bilan.pdf', { an: 2025, mois: null, jour: null }), 2025);
  assert.equal(exerciceDe('Bilan.pdf', { an: 2026, mois: 3, jour: 1 }, 'modif'), 2025);
  const liasse = doc('fiscal', 'liasse');
  assert.equal(cases(liasse, [{ id: 'l', nom: '2026-11-25 - Liasse corrigée 2024.pdf' }], 2024, AUJ)[0].etat, 'ok');
});

test('config : un échéancier de prêt ou un PV d\'assemblée n\'est pas la liasse ni le tableau des amortissements', () => {
  const liasse = doc('fiscal', 'liasse'), amort = doc('fiscal', 'amort');
  for (const n of ['2026-03-01 - Échéancier prêt BRED amortissement.pdf', '2026-03-01 - Assemblée générale bilan.pdf', '2026-03-01 - Tableau amortissement prêt.pdf'])
    assert.ok(!liasse.mots.test(n) && !amort.mots.test(n), n);
  assert.ok(liasse.mots.test('2026-04-10 - Liasse 2033 2025.pdf') && amort.mots.test('2026-04-10 - Tableau des amortissements 2025.pdf'));
});

test('recuPour (an+1) : attestation reçue tard mais qui cite l\'année ; nom sans date qui cite une année', () => {
  assert.equal(recuPour('2026-11 - BRED - Attestation intérêts prêt 2025.pdf', { an: 2026, mois: 11, jour: null }), 2025);
  assert.equal(recuPour('2026-03-02 - Attestation intérêts.pdf', { an: 2026, mois: 3, jour: 2 }), 2025);
  assert.equal(recuPour('2026-09-02 - Attestation intérêts.pdf', { an: 2026, mois: 9, jour: 2 }), null);
  assert.equal(recuPour('Attestation intérêts 2025.pdf', { an: 2025, mois: null, jour: null }, 'cite'), 2025);
});

test('M8 : document « unique » : le nom du dossier ne valide pas le bail (photo rangée dans « Bail et état des lieux »)', () => {
  const bail = doc('lehavre', 'bail');
  assert.equal(cases(bail, [{ id: 'p', nom: 'IMG_0042.jpg', dossier: '01 - Immobilier/11.LMNP/111-Le Havre - Raspail/Bail et état des lieux' }], 2026, AUJ)[0].etat, 'manque');
  assert.equal(cases(bail, [{ id: 'p', nom: 'Bail signé.pdf', dossier: 'x' }], 2026, AUJ)[0].etat, 'ok');
});

test('gestion-M7/M9 : années citées (hors formulaires 2033…), nom sans date, noms NFD (Mac/iPhone)', () => {
  assert.deepEqual(anneesCitees('2026-04-10 - Liasse 2033 2025.pdf'), [2025]);
  assert.deepEqual(anneeDuNom('Othenys - Comptes annuels 2025.pdf'), { an: 2025, mois: null, jour: null });
  assert.equal(anneeDuNom('Bilan 2024 et 2025.pdf'), null);
  assert.equal(anneeDuNom('2026-01-02 - Bilan 2025.pdf'), null, 'date au début : dateDuNom suffit');
  const tf = doc('lehavre', 'tf');
  assert.equal(cases(tf, [{ id: 't', nom: 'Avis taxe fonciere 2026.pdf' }], 2026, AUJ)[0].etat, 'ok');
  const d = doc('lehavre', 'decompte');
  assert.equal(cases(d, [{ id: 'n', nom: '2026-05-02 - Décompte charges.pdf'.normalize('NFD') }], 2026, AUJ)[0].etat, 'ok');
});

test('B7 : date de modification OneDrive (UTC) lue à l\'heure de Paris', () => {
  assert.deepEqual(dateModif('2026-12-31T23:30:00Z'), { an: 2027, mois: 1, jour: 1 });
  assert.deepEqual(dateModif('2026-06-30T22:30:00Z'), { an: 2026, mois: 7, jour: 1 });
  assert.deepEqual(dateModif('2026-06-30'), { an: 2026, mois: 6, jour: 30 });
  assert.equal(dateModif(''), null);
});

// ---------- Recherche partout (trouverAilleurs) ----------
test('H3 : la recherche partout suit les mêmes règles de période que les cases', () => {
  const crg = doc('lehavre', 'crg');
  const f = [{ nom: '2026-12-03 - Relevé de gérance Poulet - Le Havre.pdf', dossier: 'Ailleurs' }];
  assert.ok(trouverAilleurs(crg, { periode: '2026-11', libelle: 'novembre', etat: 'manque' }, f, null), 'réception de décembre = novembre');
  assert.equal(trouverAilleurs(crg, { periode: '2026-12', libelle: 'décembre', etat: 'manque' }, f, null), null);
  const liasse = { ...doc('fiscal', 'liasse') };
  const fl = [{ nom: '2026-11-25 - Liasse corrigée 2024.pdf', dossier: 'X' }];
  assert.ok(trouverAilleurs(liasse, { periode: '2024', libelle: 'exercice 2024', etat: 'manque' }, fl, null));
  assert.equal(trouverAilleurs(liasse, { periode: '2025', libelle: 'exercice 2025', etat: 'manque' }, fl, null), null);
  const pret = doc('lehavre', 'pret');
  const fp = [{ nom: '2026-11 - BRED - Attestation intérêts prêt 2025.pdf', dossier: 'X' }];
  assert.ok(trouverAilleurs(pret, { periode: '2025', libelle: 'reçu en 2026', etat: 'manque' }, fp, null));
  assert.equal(trouverAilleurs(pret, { periode: '2026', libelle: 'reçu en 2027', etat: 'manque' }, fp, null), null);
  // nom sans date au début qui cite l'année
  const tf = doc('lehavre', 'tf');
  assert.ok(trouverAilleurs(tf, { periode: '2026', libelle: '2026', etat: 'manque' }, [{ nom: 'Avis taxe fonciere 2026.pdf', dossier: 'X' }], null));
});

// ---------- Lecture OneDrive ----------
test('M7 : une page qui disparaît pendant la lecture (404) = lecture incomplète, jamais une liste complète', async () => {
  const avant = globalThis.fetch;
  globalThis.fetch = /** @type {any} */ (async (url) => {
    if (!url.includes('/children')) return { status: 200, ok: true, json: async () => ({ id: 'root', name: 'X', folder: {} }) };
    if (!url.includes('skip')) return { status: 200, ok: true, json: async () => ({ value: [{ id: 'f1', name: 'a.pdf', file: {} }], '@odata.nextLink': 'https://graph.microsoft.com/v1.0/me/drive/items/root/children?skip=1' }) };
    return { status: 404, ok: false, json: async () => ({}) };
  });
  try { await assert.rejects(fichiersDe('t', 'X'), (e) => e.incomplet === true); } finally { globalThis.fetch = avant; }
});

test('chain-B6 : les dossiers de l\'année suivante sont lus aussi (pièces de N rangées dans LMNP N+1)', () => {
  const ds = dossiersLus(bien('lehavre'), 2026);
  assert.ok(ds.some((d) => /LMNP26\/Le Havre$/.test(d)) && ds.some((d) => /LMNP27\/Le Havre$/.test(d)));
});

test('H4 : le dossier commun ne garde pas les fichiers rangés dans le dossier d\'un bien', () => {
  const fiscal = bien('fiscal');
  const base = '01 - Immobilier/11.LMNP/116-Comptabilité & Fiscalité LMNP';
  const fichiers = [{ nom: 'Liasse 2025.pdf', dossier: base }, { nom: 'Échéancier.pdf', dossier: base + '/LMNP26/Le Havre' }, { nom: 'x.pdf', dossier: base + '/LMNP25/Arles/2025' }];
  assert.deepEqual(fichiersPropres(fiscal, fichiers, BIENS, 2026).map((f) => f.nom), ['Liasse 2025.pdf']);
  assert.equal(fichiersPropres(bien('lehavre'), fichiers, BIENS, 2026).length, 3);
});

test('gestion-M7 : un fichier sans date au début mais qui cite l\'année apparaît dans « non reconnus »', () => {
  const r = nonReconnus(bien('lehavre').docs, [{ id: '1', nom: 'Courrier mairie 2026.pdf', dossier: 'X' }], 2026);
  assert.equal(r.length, 1);
});

// ---------- Calcul ----------
const C = (o) => ({ Date: '2026-03-01', Bien: 'Le Havre', 'Catégorie': 'Divers', Fournisseur: 'F', Objet: 'O', 'Montant TTC': 100, 'Déductible': 100, Traitement: 'Charge', ...o });
const calc = (o) => calculerChiffres({ an: 2026, charges: [], recettes: [], amortissements: [], reports: [], ...o });

test('M1 : date illisible ou hors de l\'année = erreur', () => {
  assert.equal(calc({ charges: [C({ Date: '2025-12-15' })] }).erreurs.length, 1);
  assert.equal(calc({ charges: [C({ Date: '31/02/2026' })] }).erreurs.length, 1);
  assert.equal(calc({ charges: [C({})] }).erreurs.length, 0);
  assert.deepEqual(dateRegistre('2026-02-30'), null);
  assert.deepEqual(dateRegistre(''), { vide: true });
});

test('H6 : « Traitement » ou « Compté » hors liste = erreur (jamais écartée en silence) ; casse et accents ignorés', () => {
  const ch = calc({ charges: [C({ Traitement: 'Charges' })], recettes: [{ Date: '2026-03-01', Bien: 'Le Havre', Montant: 10, 'Compté': 'oui ' }, { Bien: 'Le Havre', Montant: 10, 'Compté': 'Peut-être' }] });
  assert.equal(ch.erreurs.length, 2);
  assert.equal(ch.total.recettes, 1000);
  assert.equal(traitementDe('a AMORTIR'), 'À amortir');
  assert.equal(traitementDe('À amortir (5 ans)'), 'À amortir');
  assert.equal(compteDe('NON'), false);
  assert.equal(compteDe('?'), null);
});

test('B1 : Déductible vide = montant TTC (moteur et second moteur)', () => {
  const charges = [C({ 'Déductible': '' })];
  const ch = calc({ charges });
  assert.equal(ch.total.charges, 10000);
  assert.equal(deuxiemeMoteur({ charges, recettes: [] }, ch).charges, 10000);
});

test('M14 : une prévision ou estimation est à vérifier', () => {
  const ch = calc({ charges: [C({ Objet: 'Taxe foncière (estimation)' })] });
  assert.equal(ch.biens.find((b) => b.nom === 'Le Havre').aVerifier.length, 1);
});

test('H10 : bien à usage mixte : seule la quote-part professionnelle est amortie ; colonne Durée lue', () => {
  const ch = calc({ charges: [C({ Date: '2026-01-01', 'Montant TTC': 1000, 'Déductible': 500, Traitement: 'À amortir', Remarque: '', 'Durée': 5 })] });
  assert.equal(ch.acquisitions[0].montant, 50000);
  assert.equal(ch.acquisitions[0].dotation, 10000);
  assert.equal(quotePartLigne('Mixte 30 %', 0, 0), 0.3);
  assert.equal(quotePartLigne('', 1000, 1000), 1);
  assert.equal(dotationAchat(120000, '2026-01-01', 'À amortir (5 ans)', 2026).duree, 5);
});

test('M4/H5 : onglet Amortissements : colonne « Montant AAAA » de l\'année, jamais la valeur brute ; vide = erreur', () => {
  const ch = calc({ amortissements: [{ Bien: 'Le Havre', Composant: 'Mobilier', 'Montant brut': 50000, 'Montant 2026': 1000 }] });
  assert.equal(ch.total.amort, 100000);
  assert.equal(calc({ amortissements: [{ Bien: 'Le Havre', Composant: 'Mobilier', 'Montant brut': 50000 }] }).erreurs.length, 1);
  assert.equal(calc({ amortissements: [{ Bien: 'Le Havre', Composant: 'Mobilier', 'Montant 2026': '' }] }).erreurs.length, 1);
});

test('H7 : déficits par année : plus de 10 ans = perdus (info), imputés du plus ancien, année inconnue signalée', () => {
  const ch = calc({ recettes: [{ Bien: 'Le Havre', Montant: 100, 'Compté': 'Oui' }], reports: [
    { Nature: 'Déficits antérieurs (2015)', Montant: 500 }, { Nature: 'Déficits antérieurs (2020)', Montant: 80 },
    { Nature: 'Déficits antérieurs (2018)', Montant: 50 }, { Nature: 'Déficits antérieurs', Montant: 10 }] });
  assert.ok(ch.infos.some((x) => /2015.*perdu/.test(x)));
  assert.ok(ch.infos.some((x) => /Année d'origine des déficits/.test(x)));
  assert.equal(ch.fiscal.imposable, 0);
  assert.deepEqual(ch.fiscal.deficitsParAn.fin, [{ an: 2020, montant: 3000 }, { an: null, montant: 1000 }]);
  assert.equal(calc({ reports: [{ Nature: 'Amortissements reportés', Montant: 'abc' }] }).erreurs.length, 1);
  // ancien appel (nombre seul) inchangé
  assert.equal(fiscalite(1000, 0, 400, 0).imposable, 600);
});

test('M10 : ligne de la liasse : impôts → 244, intérêts → 294 (pas les intérêts de retard), sinon 242', () => {
  assert.equal(ligneLiasse('Divers', 'CFE 2026'), 244);
  assert.equal(ligneLiasse('Banque', 'Intérêts du prêt'), 294);
  assert.equal(ligneLiasse('Divers', 'Intérêts de retard'), 242);
  assert.equal(ligneLiasse('Assurance', 'PNO'), 242);
});

test('B5 : saisie de la projection en format français ; une saisie illisible est dite', () => {
  assert.equal(eurosSaisis('1.234,56'), 123456);
  assert.equal(eurosSaisis('1 234,56 €'), 123456);
  assert.equal(eurosSaisis('1,234.56'), 123456);
  assert.equal(eurosSaisis('12,5'), 1250);
  assert.equal(eurosSaisis('abc'), null);
  const r = saisiesProjection(JSON.stringify({ 'Le Havre': { recettes: '1.000', charges: 'douze' } }));
  assert.deepEqual(r.plus['Le Havre'], { recettes: 100000 });
  assert.equal(r.illisibles.length, 1);
  assert.deepEqual(saisiesProjection('{').illisibles, ['saisies illisibles']);
});

test('B8/H6 : ajout d\'une charge : vraie date et traitement de la liste fermée', () => {
  const l = { bien: 'Le Havre', date: '2026-03-01', fournisseur: 'F', objet: 'O', montant: 10 };
  assert.ok(ligneChargeValide(l).valeurs);
  assert.ok(ligneChargeValide({ ...l, date: '2026-13-45' }).erreur);
  assert.ok(ligneChargeValide({ ...l, traitement: 'Charges' }).erreur);
  assert.equal(ligneChargeValide({ ...l, traitement: 'perso' }).valeurs[7], 'Perso');
});

// ---------- Points réglés ----------
test('M11 : registre des points réglés gardé par année et mis à jour dès qu\'un point est noté', () => {
  const e = { statut: 'regle', mots: ['zzz-test'], sujet: 't' };
  oublierCaches(2026, [e]);
  assert.ok(registreLMNP(2026).includes(e));
  assert.ok(!registreLMNP(2025).includes(e));
  oublierCaches(2026);
  assert.equal(registreLMNP(2026).length, REGLES_INITIALES.length);
});

test('M2 : un document manquant n\'est pas masqué par une entrée d\'une autre période', () => {
  const e = { statut: 'regle', mots: ['cleerz', 'courbevoie', '2025'] };
  const constat = { bien: 'Courbevoie', document: 'Facture Cleerz', periode: '2025-03', manque: true };
  assert.equal(correspond(constat, e), false);
  assert.equal(correspond({ ...constat, periode: '2025' }, e), true);
  assert.equal(correspond({ ...constat, manque: false }, e), true, 'autres constats : mots seuls comme avant');
  const d = resumeEtatLMNP({ an: 2025, biens: [] }, [e]);
  assert.ok(d);
});

test('M3 : un montant ne correspond qu\'au nombre entier (« 120 » ne masque ni « 1 120 » ni « 120,50 »)', () => {
  const e = { statut: 'regle', mots: ['120'] };
  assert.equal(correspond({ detail: 'écart de 1 120 €' }, e), false);
  assert.equal(correspond({ detail: 'écart de 120,50 €' }, e), false);
  assert.equal(correspond({ detail: 'écart de 120 €' }, e), true);
  const s = entreesDepuisFiches([{ titre: 't', fiche: { ou: '03/12 RÉGLÉ : 12 € et 2 500 € vus' } }], { annee: 2026 });
  assert.deepEqual(s[0].mots, ['2 500']);
});

// ---------- Contrôles ----------
test('M5 : doublon possible pour deux lignes datées au mois seulement (même mois)', () => {
  const l = { Bien: 'Le Havre', Fournisseur: 'EDF', 'Montant TTC': 50 };
  assert.equal(doublonsCharges([{ ...l, Date: '2026-10' }, { ...l, Date: '2026-10' }]).length, 1);
  assert.equal(doublonsCharges([{ ...l, Date: '2026-10' }, { ...l, Date: '2026-11' }]).length, 0);
});

test('M4 : double amortissement repéré quelle que soit l\'année de la colonne « Montant AAAA »', () => {
  const a = { Bien: 'Le Havre', Composant: 'Mobilier', 'Montant brut': 5000, 'Montant 2027': 500 };
  assert.equal(doubleAmortissement([a, { ...a }]).length, 1);
});

test('M6 : second moteur : traitement inconnu signalé, compte par traitement, amortissements recoupés', () => {
  const charges = [C({}), C({ Traitement: 'charge' }), C({ Traitement: 'Bizarre' })];
  const sm = deuxiemeMoteur({ charges, recettes: [], amortissements: [{ 'Montant 2026': 100 }], an: 2026 }, { total: { recettes: 0, charges: 20000, amort: 10000 }, acquisitions: [] });
  assert.ok(sm.constats.some((c) => c.code === 'ligne_registre_illisible' && /Bizarre/.test(c.detail)));
  assert.equal(sm.parTraitement.charge, 2);
  assert.equal(sm.amortissements, 10000);
  assert.ok(!sm.constats.some((c) => c.code === 'ecart_second_moteur'));
  const faux = deuxiemeMoteur({ charges: [], recettes: [], amortissements: [{ 'Montant 2026': 100 }], an: 2026 }, { total: { recettes: 0, charges: 0, amort: 9000 }, acquisitions: [] });
  assert.ok(faux.constats.some((c) => c.code === 'ecart_second_moteur' && /amortissements/.test(c.detail)));
});

// ---------- Mails ----------
test('H2 : le type de la règle n\'est mis dans le nom que si la pièce jointe est bien ce document', () => {
  assert.equal(typeConfirme('Relevé de gérance Poulet', 'Le Havre', 'Devis plomberie.pdf'), false);
  assert.equal(typeConfirme('Relevé de gérance Poulet', 'Le Havre', 'CRG gerance novembre.pdf'), true);
  assert.equal(typeConfirme('Relevé de gérance Poulet', 'Le Havre', 'releve 10-2026.pdf'), true);
  assert.equal(typeConfirme('Courrier', 'Le Havre', 'Devis plomberie.pdf'), true, 'type qui ne valide aucun document');
});

// ---------- Fermeture des attentes ----------
test('H8 : l\'année et les noms propres de l\'élément doivent être dans la preuve', () => {
  const { elements } = elementsDe('Fideliance : attestation Urssaf 2025 FCI');
  const el = elements[0];
  assert.ok(nomsPropres(el).length >= 1);
  const r1 = evaluerElement(el, { fichiers: [{ nom: '2026-02-01 - Attestation Urssaf 2024 FCI.pdf', quand: '2026-02-01' }], ctx: {} });
  assert.notEqual(r1.etat, 'coche', 'mauvaise année');
  const r2 = evaluerElement(el, { fichiers: [{ nom: '2026-02-01 - Attestation Urssaf 2025 Chelsy.pdf', quand: '2026-02-01' }], ctx: {} });
  assert.notEqual(r2.etat, 'coche', 'autre société');
  const r3 = evaluerElement(el, { fichiers: [{ nom: '2026-02-01 - Attestation Urssaf 2025 FCI.pdf', quand: '2026-02-01' }], ctx: {} });
  assert.equal(r3.etat, 'coche');
});
