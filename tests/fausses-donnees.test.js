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
  for (const t of ['mot de passe : Soleil2026', 'mdp=Azerty123', 'code 4589', 'PIN: 0000']) assert.equal(S.contientSecret(t), true, t);
  for (const t of ['code SMS', 'mot de passe dans le gestionnaire', 'pin.franck@exemple.invalid']) assert.equal(S.contientSecret(t), false, t);
  assert.match(/** @type {any} */ (S.ajouterSite([], { ...FICHE_SITE, paiement: 'carte, code 4589' }, LE)).erreur, /mot de passe ou un code/);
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
  assert.equal((ici.match(/^test\('V3 suite \d+ :/gm) || []).length, 3, 'suites de relecture : note de mémoire, justifié sans papier, banque vide');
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
      () => run(NOTES, 'retenir')({ titre: 'carte', claude: 'code 4589' }),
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

test('V3 suite 3 : aucune banque, aucun relevé → pas de plantage, résultat vide et neutre (ou « contrôle impossible » si une banque est attendue)', async () => {
  const { jugerDebitsSociete, jugerDebitsPerso } = await import('../api/_banque_societe.js');
  assert.deepEqual(pointer([], [], {}), []);
  for (const l of [[], null, undefined]) {
    const r = jugerBanque(l, Date.parse(AUJ));
    assert.deepEqual([r.total, r.enRetard, r.sansStatut, r.bloquant], [0, [], [], false]);
  }
  const s = jugerDebitsSociete({ operations: [], fichiers: [] });
  assert.deepEqual([s.total, s.lignes, s.aJustifier, s.bloquant], [0, [], [], false]);
  const p = jugerDebitsPerso({ lignes: [] }, { comptes: [] });
  assert.deepEqual([p.total, p.lignes, p.bloquant], [0, [], false]);
  assert.equal(jugerDebitsPerso(null, null).total, 0);
  // une banque attendue mais vide n'est jamais verte
  assert.equal(jugerBanque([], Date.parse(AUJ), { attendue: true }).etat, 'contrôle impossible');
  assert.equal(jugerDebitsSociete({ operations: [], fichiers: [], attendue: true }).bloquant, true);
});
