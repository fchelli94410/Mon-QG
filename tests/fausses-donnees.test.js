// V3 (cahier compta, DC17 du 06/12/2026) : jeu permanent de 10 fausses données, toutes refusées ou détectées par le VRAI
// code de production (aucune copie de règle ici). Un seul cas raté = « # fail » non nul = npm test rouge = le robot
// .github/workflows/recette.yml ne pousse pas sur main (mise en ligne bloquée). Données inventées (domaines .invalid).
// Les 10 cas, dans l'ordre du cahier : montant décalé d'un centime, date décalée d'un jour, mauvaise société, doublon,
// pièce modifiée, source vide, note périmée, statut posé à la main, mot de passe dans une note, écriture sans source.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { pointer } = await import('../robots/pointage.mjs');
const { genererFEC } = await import('../api/_fec.js');
const { controleConformiteFEC } = await import('../api/_fec_conformite.js');
const { controlerFacture, lireClient } = await import('../api/_facture_controle.js');
const { retirerDoublons, memePiece } = await import('../api/_doublons.js');
const C = await import('../api/_conservation.js');
const S = await import('../api/_sites.js');
const { reglesAVerifier } = await import('../api/_veille.js');
const { jugerBanque } = await import('../api/_banque_juge.js');

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const LE = '2026-12-06T10:00:00.000Z', AUJ = '2026-12-06';
const echec = (r, id) => r.controles.find((c) => c.id === id && !c.ok);
// FEC de référence (juste) : deux écritures équilibrées de l'exercice 2026, chacune avec sa pièce
const E = (num, date, d, piece = `P-${num}`) => ({ journal: 'OD', journalLib: 'Opérations diverses', num, date, piece, lib: 'Écriture fausse', lignes: [{ compte: '627500', compteLib: 'Frais', debit: d, credit: 0 }, { compte: '512000', compteLib: 'Banque', debit: 0, credit: d }] });
const fecJuste = () => genererFEC([E('OD1', '2026-06-10', 100000), E('OD2', '2026-12-31', 2500)], { an: 2026 });
const FICHE_SITE = { site: 'Banque Fausse', connexion: 'https://banque-fausse.invalid/connexion', identifiant: 'faux.client@exemple.invalid', mode: 'code SMS', module: 'fci', paiement: 'compte courant faux' };
const siteAjoute = () => /** @type {any} */ (S.ajouterSite([], FICHE_SITE, LE)).liste;

test('témoin : le FEC juste, le paiement juste et le site juste passent (sinon les 10 cas ne prouveraient rien)', () => {
  const f = fecJuste();
  assert.deepEqual(f.erreurs, []);
  assert.equal(controleConformiteFEC(f.texte, { an: 2026, siren: '534399787' }).ok, true);
  const j = ['LMNP26/Arles/2026-03-31 - Boulanger Arles - Chargeur sans fil - 9,99 € - Arles.pdf'];
  assert.equal(pointer([{ compte: 'Crédit Agricole', date: '2026-04-01', montant: 9.99, sens: 'debit', libelle: 'CARTE BOULANGER ARLES' }], j, {})[0].statut, 'justifié');
  assert.equal(S.statutSite(siteAjoute()[0], AUJ), 'non vérifié');
});

test('V3 cas 1 : montant décalé d’un centime → jamais rapproché, FEC déséquilibré', () => {
  // pointage bancaire (robots/pointage.mjs) : facture 9,99 € ; débit 10,00 € ou 9,98 € = « à justifier »
  const j = ['LMNP26/Arles/2026-03-31 - Boulanger Arles - Chargeur sans fil - 9,99 € - Arles.pdf'];
  for (const m of [10, 9.98]) assert.equal(pointer([{ compte: 'Crédit Agricole', date: '2026-04-01', montant: m, sens: 'debit', libelle: 'CARTE BOULANGER ARLES' }], j, {})[0].statut, 'à justifier', `${m} €`);
  // écriture : refusée à l'écriture (genererFEC), détectée à la relecture d'un FEC reçu (controleConformiteFEC)
  const faux = { ...E('OD3', '2026-06-11', 100000), lignes: [{ compte: '627500', debit: 100001, credit: 0 }, { compte: '512000', debit: 0, credit: 100000 }] };
  assert.match(genererFEC([faux], { an: 2026 }).erreurs.join(), /déséquilibrée \(100001 \/ 100000 c\)/);
  const texte = fecJuste().texte.replace('\t1000,00\t0,00\t', '\t1000,01\t0,00\t');
  assert.notEqual(texte, fecJuste().texte);
  assert.ok(echec(controleConformiteFEC(texte, { an: 2026, siren: '534399787' }), 'equilibre'));
});

test('V3 cas 2 : date décalée d’un jour → hors exercice refusé, écriture sur deux dates détectée, doublon à un jour reconnu', () => {
  // 31/12/2026 décalé au 01/01/2027 : refusé à l'écriture, détecté dans un FEC reçu (contrôle de période)
  assert.match(genererFEC([E('OD9', '2027-01-01', 2500)], { an: 2026 }).erreurs.join(), /hors exercice 2026/);
  const juste = fecJuste().texte;
  const ligne = juste.split('\n').findIndex((l) => l.includes('\tOD2\t20261231\t627500'));
  const lignes = juste.split('\n');
  lignes[ligne] = lignes[ligne].replace('\tOD2\t20261231\t', '\tOD2\t20270101\t');
  const r = controleConformiteFEC(lignes.join('\n'), { an: 2026, siren: '534399787' });
  assert.match(echec(r, 'dates').detail, /20270101 hors de l’exercice 2026/);
  assert.match(echec(r, 'dates').detail, /sur deux dates/);
  // la même facture recopiée avec un jour de décalage n'échappe pas aux doublons (COL19)
  const f = (id, nom) => ({ id, nom, fournisseur: 'EDF', montant_centimes: 4512, bien: 'arles', periode: '2026-11' });
  assert.equal(memePiece(f('A', '2026-11-14 - EDF - Facture - 45,12 EUR - Arles.pdf'), f('B', '2026-11-15 - EDF - Facture - 45,12 EUR - Arles.pdf')), 'jour');
});

test('V3 cas 3 : mauvaise société → facture « à refaire », paiement d’une société jamais pris pour le LMNP', () => {
  const texte = 'Facture n° 2026-118\nFacturé à : Chelsy Invest\n12 rue Fausse 75001 Paris\nTotal TTC 120,00 €';
  assert.equal(lireClient(texte, 'fci').statut, 'a_refaire');
  const c = /** @type {any} */ (controlerFacture({ texte, bien: 'fci:frais', fournisseur: 'Fournisseur Faux' }));
  assert.match(c.alertes.join(), /à refaire au nom de FCI Consulting \(facture au nom de Chelsy Invest\)/);
  assert.equal(lireClient('Facture\nClient : Altedis\nTotal 10 €', 'fci').statut, 'a_refaire', 'ancienne société');
  const j = ['LMNP26/Arles/2026-03-31 - Boulanger Arles - Chargeur sans fil - 9,99 € - Arles.pdf'];
  const r = pointer([{ compte: 'FCI Qonto', date: '2026-04-01', montant: 9.99, sens: 'debit', libelle: 'CARTE BOULANGER ARLES' }], j, {})[0];
  assert.notEqual(r.statut, 'justifié');
  assert.match(r.raison, /société \(hors LMNP\)/);
});

test('V3 cas 4 : doublon → même contenu retiré du calcul et signalé « doublon », même n° signalé « doublon possible »', () => {
  const fiche = (id, nom) => ({ id, nom, dossier: 'd', modifie: '2026-11-14T08:00:00Z', fournisseur: 'EDF', type_doc: 'edf', periode: '2026-11', montant_centimes: 4512, bien: 'arles', confiance: 0.9, source: 'contenu', erreur: null });
  const a = { id: 'PJ1', nom: '2026-11-14 - EDF - Facture - 45,12 EUR - Arles.pdf', dossier: 'Immo/Arles/3 - Factures', empreinte: 'qx-faux' };
  const b = { id: 'DL1', nom: 'facture-edf-novembre (1).pdf', dossier: 'Immo/Arles/Téléchargés', empreinte: 'qx-faux' };
  const lus = new Map([[a.dossier, { fichiers: [a] }], [b.dossier, { fichiers: [b] }]]);
  const d = retirerDoublons(lus, new Map([['PJ1', fiche('PJ1', a.nom)], ['DL1', fiche('DL1', b.nom)]]), {});
  assert.deepEqual(d.map((x) => [x.id, x.statut, x.signe]), [['DL1', 'doublon', 'meme contenu']]);
  assert.deepEqual([...lus.values()].flatMap((v) => v.fichiers).map((f) => f.id), ['PJ1'], 'compté une seule fois');
  const c = { ...b, id: 'DL2', nom: '2026-11-14 EDF facture n° 88123456.pdf', empreinte: 'autre' }, a2 = { ...a, nom: '2026-11-14 - EDF - Facture n° 88123456 - 45,12 EUR - Arles.pdf' };
  const lus2 = new Map([[a2.dossier, { fichiers: [a2] }], [c.dossier, { fichiers: [c] }]]);
  const d2 = retirerDoublons(lus2, new Map([['PJ1', fiche('PJ1', a2.nom)], ['DL2', fiche('DL2', c.nom)]]), {});
  assert.deepEqual(d2.map((x) => x.statut), ['doublon possible']);
});

test('V3 cas 5 : pièce modifiée → altération (robot rouge) sans nouvelle date, modification visible avec date (CON1)', async () => {
  const reg = C.ajouterEmpreintes({}, [{ id: 'P1', nom: 'facture-fausse.pdf', modifie: '2026-11-01T08:00:00Z', ...C.empreintePiece('Total 120,00 €', LE) }]);
  const ech = { aVerifier: [{ id: 'P1', nom: 'facture-fausse.pdf' }], aPoser: [] };
  const juste = await C.verifierEchantillon(ech, reg, { telecharger: async () => ({ contenu: 'Total 120,00 €', modifie: '2026-11-01T08:00:00Z' }) });
  assert.equal(juste.ok, true);
  const alteree = await C.verifierEchantillon(ech, reg, { telecharger: async () => ({ contenu: 'Total 12,00 €', modifie: '2026-11-01T08:00:00Z' }) });
  assert.equal(alteree.ok, false);
  assert.equal(alteree.alterations.length, 1);
  assert.match(alteree.raisons.join(), /altérée/);
  const datee = await C.verifierEchantillon(ech, reg, { telecharger: async () => ({ contenu: 'Total 12,00 €', modifie: '2026-12-01T08:00:00Z' }) });
  assert.equal(datee.modifiees.length, 1, 'modification datée : visible, jamais cachée');
});

test('V3 cas 6 : source vide → « contrôle impossible », jamais vert ; 0 pièce relue = rouge ; FEC vide refusé', async () => {
  const liste = siteAjoute();
  const cle = 'fci|faux|releve';
  const liste2 = liste.map((s) => ({ ...s, cases: [cle] }));
  const cases = [{ cle, module: 'fci', moduleNom: 'FCI', nom: 'Relevé', freq: 'mois', frequence: 'mensuel', collecte: 'toi', ou: '', attendus: 12, activite: false }];
  const lmnpEnPanne = S.trouvesDepuisEtats({ gestion: {}, lmnp: { erreur: 'OneDrive 503' } });
  assert.deepEqual(lmnpEnPanne, {}, 'lecture en échec : aucun « trouvé » inventé');
  const o = S.ceQuOnVaChercher(liste2, cases, lmnpEnPanne, 2026);
  assert.equal(o.sites[0].docs[0].etat, 'contrôle impossible');
  assert.equal(o.total.trouves, 0);
  assert.equal(o.total.nonControles, 12);
  const panne = await C.verifierEchantillon({ aVerifier: [{ id: 'P1' }], aPoser: [] }, { P1: { sha256: 'x', le: LE } }, { telecharger: async () => { throw new Error('OneDrive a répondu 503'); } });
  assert.equal(panne.ok, false);
  assert.match(panne.raisons.join(), /0 vérifiée/);
  assert.equal(controleConformiteFEC('', { an: 2026, siren: '534399787' }).ok, false);
});

test('V3 cas 7 : note périmée → site « à revérifier » après 12 mois, règle fiscale contrôlée il y a plus d’un an signalée', () => {
  const [s] = siteAjoute();
  assert.equal(S.statutSite({ ...s, verifie_le: '2025-12-06T10:00:00.000Z' }, AUJ), 'vérifié', '12 mois pile : encore vérifié');
  assert.equal(S.statutSite({ ...s, verifie_le: '2025-12-05T10:00:00.000Z' }, AUJ), 'à revérifier');
  const r = reglesAVerifier({ regleFausse: { source: 'https://exemple.invalid/bofip', verifieLe: '2025-12-05', annees: [2026] } }, 2026, AUJ);
  assert.match(r[0].raisons.join(), /plus d’un an/);
});

test('V3 cas 8 : statut posé à la main → refusé (fiche de site, passage hors robot), inconnu à la banque = bloquant', async () => {
  for (const k of ['statut', 'verifie_le', 'clos']) assert.match(/** @type {any} */ (S.ajouterSite([], { ...FICHE_SITE, [k]: 'vérifié' }, LE)).erreur, /statut est posé par l’outil/, k);
  const liste = siteAjoute();
  assert.match(/** @type {any} */ (S.modifierSite(liste, liste[0].id, { statut: 'vérifié' }, LE)).erreur, /jamais à la main/);
  const etat = new Map([[S.CLE_LISTE, { sites: liste, version: 1 }]]);
  const d = { guard: () => true, send: (res, status, body) => Object.assign(res, { status, body }), vientDeGithub: async () => false,
    lire: async (k) => ({ ...(etat.get(k) || {}), _maj: 'x' }), ecrire: async (k, v) => { etat.set(k, v); }, aujourdhui: () => AUJ, maintenant: () => LE };
  const r = await S.traiterSites({ method: 'POST', url: '/api/home?op=sites', body: { action: 'passage', id: liste[0].id, vu: { identifiant: FICHE_SITE.identifiant, mode: FICHE_SITE.mode } } }, {}, d);
  assert.equal(r.status, 403);
  assert.equal(S.statutSite(etat.get(S.CLE_LISTE).sites[0], AUJ), 'non vérifié', 'rien n’a été écrit');
  const b = jugerBanque([{ cle: 'x', date: '2026-11-30', montant: 5, statut: 'vérifié' }], Date.parse(AUJ));
  assert.deepEqual([b.sansStatut.map((x) => x.cle), b.bloquant], [['x'], true]);
});

test('V3 cas 9 : mot de passe dans une note → refusé (fiche, raison de retrait, document attendu, adresse)', () => {
  for (const t of ['mot de passe : Soleil2026', 'mdp=Azerty123', 'code d’accès 4589', 'PIN: 0000']) assert.equal(S.contientSecret(t), true, t);
  for (const t of ['code SMS', 'mot de passe dans le gestionnaire', 'pin.franck@exemple.invalid']) assert.equal(S.contientSecret(t), false, t);
  assert.match(/** @type {any} */ (S.ajouterSite([], { ...FICHE_SITE, paiement: 'carte, code PIN 4589' }, LE)).erreur, /mot de passe ou un code/);
  assert.match(/** @type {any} */ (S.ajouterSite([], { ...FICHE_SITE, motDePasse: 'x' }, LE)).erreur, /aucun mot de passe/);
  assert.match(/** @type {any} */ (S.ajouterSite([], { ...FICHE_SITE, connexion: 'https://banque-fausse.invalid/connexion?password=Soleil2026' }, LE)).erreur, /contient un nom d’utilisateur, un mot de passe ou un code/);
  const liste = siteAjoute();
  assert.match(/** @type {any} */ (S.retirerSite(liste, liste[0].id, 'fermé, ancien mdp : Soleil2026', LE)).erreur, /mot de passe ou un code/);
  assert.match(/** @type {any} */ (S.ajouterDocSite(liste, liste[0].id, { type: 'relevé (mot de passe : Soleil2026)', freq: 'mois', nombre: 12 }, LE)).erreur, /illisible/);
});

test('V3 cas 10 : écriture sans source → FEC sans pièce détecté, débit sans papier jamais « justifié » et bloquant après 45 jours', () => {
  const f = genererFEC([E('OD1', '2026-06-10', 100000, '')], { an: 2026 });
  assert.match(echec(controleConformiteFEC(f.texte, { an: 2026, siren: '534399787' }), 'obligatoires').detail, /PieceRef vide/);
  const r = pointer([{ compte: 'Crédit Agricole', date: '2026-09-01', montant: 77.77, sens: 'debit', libelle: 'CARTE BOULANGER ARLES' }], [], {});
  assert.equal(r[0].statut, 'à justifier');
  assert.equal(jugerBanque(r, Date.parse(AUJ)).bloquant, true, 'plus de 45 jours sans papier : la feuille de contrôle est bloquée');
});

test('V3 : les 10 cas sont dans ce fichier, et un seul raté bloque la mise en ligne (npm test lancé par recette.yml)', () => {
  const ici = lire('tests/fausses-donnees.test.js');
  assert.equal((ici.match(/^test\('V3 cas \d+ :/gm) || []).length, 10);
  assert.equal((ici.match(/^test\('V3 suite \d+ :/gm) || []).length, 7, 'suites de relecture : note de mémoire, justifié sans papier, banque vide, règle du secret, masquage, banques attendues, compteurs');
  const pkg = JSON.parse(lire('package.json'));
  assert.match(pkg.scripts.test, /node --test [^&]*tests\/\*\.test\.js/, 'npm test lance tous les tests/*.test.js, donc celui-ci');
  assert.match(lire('.github/workflows/recette.yml'), /run: npm test/);
});

// Suites demandées à la relecture du 06/12 : mot de passe dans une note de mémoire (vrai chemin retenir / noter_journal /
// maj_dossier), « justifié » posé sans papier, banque vide. Valeurs inventées (« Xx-faux-123 »), jamais un vrai secret.
test('V3 suite 1 : mot de passe dans une note de mémoire → refusé par retenir, noter_journal et maj_dossier, rien envoyé, valeur jamais recopiée', async () => {
  const { retenirDiscussion } = await import('../api/_souvenirs.js');
  const { OUTILS: NOTES } = await import('../api/_outils_notes.js');
  const { OUTILS: DOSSIERS } = await import('../api/_outils_dossiers.js');
  const run = (liste, nom) => liste.find((o) => o.name === nom).run;
  const avant = globalThis.fetch;
  let appels = 0;
  globalThis.fetch = async () => { appels++; throw new Error('aucun envoi attendu'); };
  try {
    const essais = [
      () => retenirDiscussion({ titre: 'accès banque', resume: 'mot de passe : Xx-faux-123' }),
      () => run(NOTES, 'retenir')({ titre: 'accès banque', faits: ['mdp=Xx-faux-123'] }),
      () => run(NOTES, 'retenir')({ titre: 'carte', resume: 'code PIN 4589' }),
      () => run(NOTES, 'noter_journal')({ type: 'Activité', titre: 'connexion faite', resume: 'password: Xx-faux-123' }),
      () => run(DOSSIERS, 'maj_dossier')({ titre: 'Banque fausse', references: 'identifiant : faux.client\nmot de passe : Xx-faux-123' })
    ];
    for (const [i, e] of essais.entries()) {
      const r = await e();
      assert.equal(r.ok, false, `essai ${i}`);
      assert.match(r.erreur, /mot de passe ou un code/, `essai ${i}`);
      assert.doesNotMatch(JSON.stringify(r), /Xx-faux-123|4589/, `essai ${i} : la valeur n’est jamais recopiée`);
    }
    assert.equal(appels, 0, 'refusé avant toute écriture (Supabase, Notion)');
  } finally { globalThis.fetch = avant; }
});

test('V3 suite 2 : débit marqué « justifié » sans aucun papier → compté « à justifier », jamais justifié', () => {
  const sans = { cle: 'x', compte: 'Crédit Agricole', date: '2026-09-01', montant: 77.77, sens: 'debit', libelle: 'CARTE BOULANGER ARLES', statut: 'justifié' };
  for (const l of [sans, { ...sans, justif: '' }, { ...sans, justif: '   ' }, { ...sans, justifs: [] }, { ...sans, justifs: [''] }, { ...sans, raison: 'dit à l’oral' }]) {
    const r = jugerBanque([l], Date.parse(AUJ));
    assert.equal(r.parStatut['justifié'], 0, JSON.stringify(l));
    assert.equal(r.parStatut['à justifier'], 1);
    assert.deepEqual(r.sansPapier.map((x) => x.cle), ['x']);
    assert.equal(r.bloquant, true, 'plus de 45 jours : bloquant comme tout débit sans papier');
  }
  // témoin : le même débit avec sa pièce reste justifié
  const avec = jugerBanque([{ ...sans, justif: 'LMNP26/Arles/2026-09-01 - Boulanger Arles - Facture - 77,77 € - Arles.pdf' }], Date.parse(AUJ));
  assert.deepEqual([avec.parStatut['justifié'], avec.bloquant], [1, false]);
});

test('V3 suite 3 : aucune banque, aucun relevé → pas de plantage ; banque attendue : « contrôle impossible » seulement pour un mois attendu sans relevé lu', async () => {
  const { jugerDebitsSociete, jugerDebitsPerso } = await import('../api/_banque_societe.js');
  const { moisAttendus, moisCouverts } = await import('../api/_banque_juge.js');
  assert.deepEqual(pointer([], [], {}), []);
  const T = Date.parse('2026-12-06T12:00:00Z');
  // relevé d'un mois attendu à partir du 10 du mois suivant (novembre : le 10/12) ; en janvier, rien de l'année en cours
  assert.deepEqual(moisAttendus(2026, T), ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10']);
  assert.deepEqual(moisAttendus(2027, Date.parse('2027-01-09T12:00:00Z')), []);
  assert.deepEqual(moisAttendus(2026, Date.parse('2027-01-10T12:00:00Z')).length, 12);
  assert.deepEqual([...moisCouverts([{ du: '2026-03-05', au: '2026-05-04' }])], ['2026-03', '2026-04', '2026-05']);
  for (const l of [[], null, undefined]) {
    const r = jugerBanque(l, T, { attendue: true, an: 2026 });
    assert.deepEqual([r.total, r.etat, r.bloquant, r.moisManquants.length], [0, 'contrôle impossible', true, 10], 'attendue et vide : jamais vert');
    assert.equal(jugerBanque(l, T).bloquant, false, 'non attendue : rien');
  }
  // relevés lus chaque mois (crédits seulement) : couverts, donc ni impossible ni bloquant
  const credits = Array.from({ length: 10 }, (_, i) => ({ compte: 'CA', date: `2026-${String(i + 1).padStart(2, '0')}-15`, montant: 10, sens: 'credit', libelle: 'INTERETS' }));
  const s = jugerDebitsSociete({ operations: credits, fichiers: [], attendue: true, an: 2026, maintenant: T });
  assert.deepEqual([s.total, s.etat, s.bloquant], [0, 'ok', false]);
  assert.equal(jugerDebitsSociete({ operations: credits.slice(1), fichiers: [], attendue: true, an: 2026, maintenant: T }).etat, 'contrôle impossible', 'janvier sans relevé');
  // couverture donnée (relevés lus) : elle fait foi, même sans aucune opération
  assert.equal(jugerDebitsSociete({ operations: [], fichiers: [], attendue: true, an: 2026, maintenant: T, couverture: [{ du: '2025-12-31', au: '2026-10-31' }] }).bloquant, false);
  const p = jugerDebitsPerso({ lignes: [] }, { comptes: [] }, T, { attendue: true, an: 2026 });
  assert.deepEqual([p.total, p.etat, p.bloquant], [0, 'contrôle impossible', true]);
  assert.equal(jugerDebitsPerso(null, null).total, 0);
  assert.equal(jugerDebitsPerso({ lignes: [] }, { comptes: [] }, T, { attendue: true, an: 2027 }).bloquant, false, 'année pas encore commencée : rien d’attendu');
});

test('V3 suite 4 : règle du secret → lieu et mots ordinaires passent, valeur après le mot-clé refusée même sans chiffre', async () => {
  const { contientSecret } = await import('../api/_secret.js');
  const passent = ['Mot de passe : dans Bitwarden', 'MDP : Keepass', 'voir trousseau iCloud', 'à demander', 'Mot de passe : voir trousseau iCloud', 'Mot de passe : à demander',
    'Mot de passe : gestionnaire de mots de passe', 'mot de passe : rangé dans Bitwarden', 'mot de passe : voir 1Password',
    'code : 403 sur le robot', 'erreur code 1234 de la banque', 'code civil art. 1240', 'code SIRET 12345678900012', 'code EAN 3017620422003', 'code fiscal 2026',
    'secret professionnel', 'pin 2026', 'Secret : ne pas dire à Vanessa', 'Code postal 94410', 'code client : AB1234', 'Mot de passe Google', 'mot de passe + 2FA', 'code SMS', 'pin.franck@exemple.invalid'];
  const refuses = ['mot de passe Free : Soleil', 'mot de passe Impots.gouv : Soleil!', 'identifiant franck94, mot de passe Soleil', 'le mot de passe est soleil', 'Mot-de-passe: Soleil',
    'pass: Soleil2026', 'login franck / Soleil2026', 'mdp:Soleil', 'le mdp c’est soleil', 'code d’accès 4589', 'code PIN 4589', 'code confidentiel 12345678', 'PIN 1234', 'code SMS : 123456'];
  for (const t of passent) assert.equal(contientSecret(t), false, `faux refus : ${t}`);
  for (const t of refuses) assert.equal(contientSecret(t), true, `raté : ${t}`);
});

test('V3 suite 5 : retenir masque le passage suspect des échanges (••••), garde le reste et le dit ; maj_dossier et noter_journal refusent tout', async () => {
  const { masquerSecrets } = await import('../api/_secret.js');
  const m = masquerSecrets('Franck : mot de passe Free : Soleil, et le code PIN 4589 ; erreur code 1234 de la banque');
  assert.equal(m.texte, 'Franck : mot de passe Free : ••••, et le code PIN •••• ; erreur code 1234 de la banque');
  assert.equal(m.n, 2);
  const { retenirDiscussion } = await import('../api/_souvenirs.js');
  const env = { u: process.env.SUPABASE_URL, k: process.env.SUPABASE_SERVICE_KEY }, avant = globalThis.fetch;
  process.env.SUPABASE_URL = 'https://memoire.invalid'; process.env.SUPABASE_SERVICE_KEY = 'cle-fausse';
  const corps = [];
  globalThis.fetch = async (_u, o) => { corps.push(String((o && o.body) || '')); return /** @type {any} */ ({ ok: true, status: 201, text: async () => '' }); };
  try {
    const r = await retenirDiscussion({ titre: 'banque', franck: 'le mdp c’est soleil, et rappelle la banque lundi', claude: 'noté : rappeler la banque lundi', faits: ['rappeler la banque lundi'] });
    assert.equal(r.ok, true);
    assert.equal(r.masques, 1);
    assert.match(r.attention, /masqués/);
    const tout = corps.join('\n');
    assert.doesNotMatch(tout, /soleil/i, 'la valeur n’est jamais envoyée');
    assert.match(tout, /••••, et rappelle la banque lundi/, 'le reste de l’échange est gardé');
  } finally {
    globalThis.fetch = avant;
    if (env.u === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = env.u;
    if (env.k === undefined) delete process.env.SUPABASE_SERVICE_KEY; else process.env.SUPABASE_SERVICE_KEY = env.k;
  }
});

test('V3 suite 6 : banques attendues par debitsSociete → perso tout LMNP, relevé à crédits seulement et janvier ne sont jamais « contrôle impossible » à tort', async () => {
  const { debitsSociete, SOCIETES } = await import('../api/_gestion.js');
  const soc = (id) => Object.values(SOCIETES).find((x) => x.id === id);
  const paypal = async () => ({ etat: 'à venir', du: false, texte: 'à demander' });
  // perso : relevés BRED lus en janvier 2027, tous les débits sont LMNP (justifiés par un papier LMNP)
  const lmnp = { maj: '2027-02-01T03:00:00Z', lignes: [
    { cle: 'a', compte: 'BRED', date: '2027-01-12', montant: 30, sens: 'debit', libelle: 'Carte Leroy Merlin', statut: 'justifié', justif: 'LMNP27/Arles/2027-01-12 - Leroy Merlin - 30,00 EUR.pdf' },
    { cle: 'b', compte: 'BRED', date: '2027-01-20', montant: 40, sens: 'debit', libelle: 'Carte Castorama', statut: 'justifié', justif: 'LMNP27/Arles/2027-01-20 - Castorama - 40,00 EUR.pdf' }] };
  const p = await debitsSociete('t', soc('perso'), 2027, new Map(), {}, async () => lmnp, { paypal, aujourdhui: '2027-02-15' });
  assert.equal(p.juge.total, 0, 'aucun débit perso : tout est LMNP');
  assert.notEqual(p.juge.etat, 'contrôle impossible');
  assert.equal(p.juge.bloquantDebits, false);
  const pTrou = await debitsSociete('t', soc('perso'), 2027, new Map(), {}, async () => lmnp, { paypal, aujourdhui: '2027-03-15' });
  assert.equal(pTrou.juge.etat, 'contrôle impossible', 'février attendu, aucun relevé lu');
  // société : relevé de janvier 2027 lu, sans aucun débit (un crédit seulement)
  const janv = 'Ancien solde créditeur au 31.12.2026 1 000,00\n15.01 15.01 Virement Sarl Xyz Conseil 300,00 ¨\nTotal des opérations 300,00\nNouveau solde créditeur au 31.01.2027 1 300,00';
  const lire = async () => ({ 512001: [{ nom: '2027-01 cc.pdf', texte: janv }] });
  const s = await debitsSociete('t', soc('fci'), 2027, new Map(), {}, lire, { aujourdhui: '2027-02-15' });
  assert.equal(s.juge.total, 0);
  assert.notEqual(s.juge.etat, 'contrôle impossible', 'relevé lu : mois couvert même sans débit');
  const sTrou = await debitsSociete('t', soc('fci'), 2027, new Map(), {}, lire, { aujourdhui: '2027-03-15' });
  assert.equal(sTrou.juge.etat, 'contrôle impossible');
  // janvier de l'année en cours : aucun relevé encore sorti, rien n'est attendu, rien n'est rouge pour ça
  const rien = await debitsSociete('t', soc('fci'), 2027, new Map(), {}, async () => ({}), { aujourdhui: '2027-01-05' });
  assert.notEqual(rien.juge.etat, 'contrôle impossible');
  const pJanv = await debitsSociete('t', soc('perso'), 2027, new Map(), {}, async () => ({ lignes: [] }), { paypal, aujourdhui: '2027-01-05' });
  assert.notEqual(pJanv.juge.etat, 'contrôle impossible');
});

test('V3 suite 7 : un « justifié » sans papier rétrogradé apparaît dans aJustifier (sociétés) et dans les compteurs LMNP', async () => {
  const { jugerDebitsSociete } = await import('../api/_banque_societe.js');
  const { statutJuge } = await import('../api/_banque_juge.js');
  const l = { cle: 'x', compte: 'CA', date: '2026-09-01', montant: 77.77, sens: 'debit', libelle: 'CARTE', statut: 'justifié' };
  assert.equal(statutJuge(l), 'à justifier');
  assert.equal(statutJuge({ ...l, justif: 'f.pdf' }), 'justifié');
  const src = lire('api/_lmnp.js');
  assert.match(src, /aJustifier = p\.lignes\.filter\(\(l\) => statutJuge\(l\) === 'à justifier'\)/, 'liste LMNP « à justifier » passe par statutJuge');
  assert.match(src, /const st = statutJuge\(l\)/, 'parMois.a_justifier passe par statutJuge');
  const s = jugerDebitsSociete({ operations: [], fichiers: [] });
  assert.deepEqual(s.aJustifier, []);
  const { jugerDebitsPerso } = await import('../api/_banque_societe.js');
  const p = jugerDebitsPerso({ lignes: [{ ...l, compte: 'BRED' }] }, { comptes: ['BRED'] }, Date.parse(AUJ));
  assert.deepEqual([p.voirLmnp.aJustifier, p.voirLmnp.enRetard, p.bloquant], [1, 1, true], 'perso : compté à justifier côté LMNP, en retard');
  assert.ok(/statutJuge\(l\) === 'à justifier'/.test(lire('api/_banque_societe.js')), 'aJustifier des sociétés passe par statutJuge');
});
