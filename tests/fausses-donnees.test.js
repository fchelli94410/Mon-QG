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
  // D215 (Franck 15/12) : même fournisseur, montant, jour ET même n° de facture = doublon sûr, retiré seul
  assert.deepEqual(d2.map((x) => x.statut), ['doublon']);
  const c3 = { ...c, id: 'DL3', nom: '2026-11-20 EDF facture n° 88123456.pdf' }, lus3 = new Map([[a2.dossier, { fichiers: [a2] }], [c3.dossier, { fichiers: [c3] }]]);
  const d3 = retirerDoublons(lus3, new Map([['PJ1', fiche('PJ1', a2.nom)], ['DL3', { ...fiche('DL3', c3.nom), periode: '2026-11' }]]), {});
  assert.ok(d3.every((x) => x.statut !== 'doublon'), 'même n° à des jours différents : jamais retiré seul');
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
test('V3 suite 1 : mot de passe dans une note → masqué jusqu’à la fin de la phrase, titre compris (4e relecture : plus de refus), et dit', async () => {
  const { OUTILS: NOTES } = await import('../api/_outils_notes.js');
  const { OUTILS: DOSSIERS } = await import('../api/_outils_dossiers.js');
  const { preparerRetenir } = await import('../api/_secret.js');
  const run = (liste, nom) => liste.find((o) => o.name === nom).run;
  const avant = globalThis.fetch;
  const envois = [];
  globalThis.fetch = async (_u, o) => { envois.push(String((o && o.body) || '')); throw new Error('arrêt du test'); };
  try {
    for (const e of [() => run(NOTES, 'retenir')({ titre: 'mdp=Xx-faux-123', resume: 'accès banque' }), () => run(DOSSIERS, 'maj_dossier')({ titre: 'Banque mdp Xx-faux-123', nouveau: true, objectif: 'x' })]) {
      const r = await Promise.resolve().then(e).catch((x) => ({ ok: false, erreur: x.message }));
      assert.doesNotMatch(JSON.stringify(r), /Xx-faux-123/, 'la valeur n’est jamais recopiée');
    }
  } finally { globalThis.fetch = avant; }
  assert.doesNotMatch(envois.join('\n'), /Xx-faux-123/, 'ni envoyée');
  const ps = /** @type {any} */ (preparerRetenir({ titre: 'mot de passe : Xx-faux-123', resume: 'accès banque' }));
  assert.deepEqual([ps.a.titre, ps.a.resume, ps.masques], ['mot de passe : ••••', 'accès banque', 1]);
  assert.match(ps.attention, /masqués \(••••\) : après « mot de passe », « mdp », « code »…, jusqu'à la fin de la ligne .*, titre compris/);
  // ailleurs (résumé du journal, références d'une fiche) : la valeur entière est masquée, le reste part, la réponse le dit
  const { avecSecretsMasques } = await import('../api/_secret.js');
  let recu = null;
  const enveloppe = avecSecretsMasques(async (a) => { recu = a; return { ok: true }; });
  const r = await enveloppe({ titre: 'Banque fausse', references: 'identifiant : faux.client\nmot de passe : Soleil Levant 94\nn° client : 123' });
  assert.deepEqual([r.ok, r.masques], [true, 1]);
  assert.match(r.attention, /masqués/);
  assert.equal(recu.references, 'identifiant : faux.client\nmot de passe : ••••\nn° client : 123');
  // le journal passe bien par cette enveloppe (titre masqué aussi : ce n'est pas le titre d'une fiche)
  const corps = [];
  globalThis.fetch = async (_u, o) => { corps.push(String((o && o.body) || '')); throw new Error('arrêt du test'); };
  try { await run(NOTES, 'noter_journal')({ type: 'Activité', titre: 'connexion faite', resume: 'password: Xx-faux-123. Rien d’autre.' }).catch(() => null); } finally { globalThis.fetch = avant; }
  assert.doesNotMatch(corps.join('\n'), /Xx-faux-123/, 'la valeur n’est jamais envoyée');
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

test('V3 suite 3 : aucune banque, aucun relevé → pas de plantage ; banque attendue : « contrôle impossible » seulement pour un mois attendu sans relevé lu, compte par compte', async () => {
  const { jugerDebitsSociete, jugerDebitsPerso } = await import('../api/_banque_societe.js');
  const { moisAttendus, moisCouverts, comptesManquants, couvertureDesLignes } = await import('../api/_banque_juge.js');
  assert.deepEqual(pointer([], [], {}), []);
  const T = Date.parse('2026-12-06T12:00:00Z');
  // relevé d'un mois attendu à partir du 10 du mois suivant (novembre : le 10/12) ; en janvier, rien de l'année en cours
  assert.deepEqual(moisAttendus(2026, T), ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10']);
  assert.deepEqual(moisAttendus(2027, Date.parse('2027-01-09T12:00:00Z')), []);
  assert.deepEqual(moisAttendus(2026, Date.parse('2027-01-10T12:00:00Z')).length, 12);
  assert.deepEqual([...moisCouverts([{ du: '2026-03-05', au: '2026-05-04' }])], ['2026-03', '2026-04', '2026-05']);
  for (const l of [[], null, undefined]) {
    const r = jugerBanque(l, T, { attendue: true, an: 2026 });
    assert.deepEqual([r.total, r.etat, r.bloquant, r.moisManquants.length], [0, 'contrôle impossible', true, 10], 'attendue et rien lu : jamais vert');
    assert.equal(jugerBanque(l, T).bloquant, false, 'non attendue : rien');
  }
  const mois = (n, c = 'CA') => Array.from({ length: n }, (_, i) => ({ compte: c, date: `2026-${String(i + 1).padStart(2, '0')}-15`, montant: 10, sens: 'credit', libelle: 'INTERETS' }));
  // relevés lus chaque mois (crédits seulement) : couverts, donc ni impossible ni bloquant
  const s = jugerDebitsSociete({ operations: mois(10), fichiers: [], attendue: true, an: 2026, maintenant: T });
  assert.deepEqual([s.total, s.etat, s.bloquant], [0, 'ok', false]);
  // PAR COMPTE, jamais en union : le compte CA lu ne couvre pas le compte LCL, nommé dans la raison
  const deux = jugerDebitsSociete({ operations: [...mois(10), ...mois(5, 'LCL')], fichiers: [], attendue: true, an: 2026, maintenant: T });
  assert.equal(deux.etat, 'contrôle impossible');
  assert.deepEqual(deux.comptesManquants, [{ compte: 'LCL', mois: ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10'] }]);
  assert.match(deux.raison, /LCL : aucun relevé lu pour 2026-06 à 2026-10/);
  // 3e relecture : compte attendu dès janvier, sauf date d'ouverture déclarée (config { compte, ouvert })
  const tard = [...mois(10), ...mois(10, 'N26').slice(5)];
  const t2 = jugerDebitsSociete({ operations: tard, fichiers: [], attendue: true, an: 2026, maintenant: T });
  assert.deepEqual([t2.etat, t2.comptesManquants], ['contrôle impossible', [{ compte: 'N26', mois: ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05'] }]]);
  assert.deepEqual(comptesManquants({ couverture: couvertureDesLignes(tard), comptes: ['CA', { compte: 'N26', ouvert: '2026-04-02' }], an: 2026, maintenant: T }), [{ compte: 'N26', mois: ['2026-04', '2026-05'] }]);
  // compte qui n'émet un relevé que s'il y a des mouvements (config « virements ») : jamais attendu chaque mois ; compte fermé : jusqu'à sa fermeture
  assert.deepEqual(comptesManquants({ couverture: couvertureDesLignes(mois(10)), comptes: ['CA', { compte: 'TITRES', virements: 'x' }, { compte: 'VIEUX', ouvert: '2020-01-01', ferme: '2026-02-15' }], an: 2026, maintenant: T }), [{ compte: 'VIEUX', mois: ['2026-01', '2026-02'] }]);
  // année passée sans aucun relevé lu : une phrase par compte, jamais 12 rouges
  const vide = jugerBanque([], Date.parse('2027-06-01T12:00:00Z'), { attendue: true, an: 2026, comptes: ['CA'] });
  assert.equal(vide.raison, 'CA : aucun relevé lu pour 2026');
  // couverture donnée (relevés lus) : elle fait foi, même sans aucune opération ; un relevé illisible est nommé
  assert.equal(jugerDebitsSociete({ operations: [], fichiers: [], attendue: true, an: 2026, maintenant: T, couverture: [{ compte: 'CA', du: '2025-12-31', au: '2026-10-31' }] }).bloquant, false);
  const nl = jugerDebitsSociete({ operations: mois(10), fichiers: [], attendue: true, an: 2026, maintenant: T, nonLus: [{ compte: 'CA', nom: '2026-11 cc.pdf', raison: 'PDF illisible' }] });
  assert.deepEqual([nl.etat, nl.raison], ['contrôle impossible', 'relevé non lu : CA 2026-11 cc.pdf (PDF illisible)']);
  const p = jugerDebitsPerso({ lignes: [] }, { comptes: ['BRED'] }, T, { attendue: true, an: 2026 });
  assert.deepEqual([p.total, p.etat, p.bloquant], [0, 'contrôle impossible', true]);
  assert.equal(jugerDebitsPerso(null, null).total, 0);
  assert.equal(jugerDebitsPerso({ lignes: [] }, { comptes: ['BRED'] }, T, { attendue: true, an: 2027 }).bloquant, false, 'année pas encore commencée : rien d’attendu');
  // les crédits du pointage sont dans « entrees » ; les relevés que le robot a lus (releves) font foi, et les non lus sont dits
  assert.equal(jugerDebitsPerso({ lignes: [], entrees: mois(10, 'BRED') }, { comptes: ['BRED'] }, T, { attendue: true, an: 2026 }).etat, 'ok');
  const rel = Array.from({ length: 10 }, (_, i) => ({ compte: 'BRED', nom: `2026-${String(i + 1).padStart(2, '0')} BRED.pdf`, mois: `2026-${String(i + 1).padStart(2, '0')}` }));
  assert.equal(jugerDebitsPerso({ lignes: [], releves: rel }, { comptes: ['BRED'] }, T, { attendue: true, an: 2026 }).etat, 'ok');
  const sauf = jugerDebitsPerso({ lignes: [], releves: rel.slice(1), relevesNonLus: [{ compte: 'BRED', nom: '2026-01 BRED.pdf', raison: 'téléchargement refusé (404)' }] }, { comptes: ['BRED'] }, T, { attendue: true, an: 2026 });
  assert.equal(sauf.etat, 'contrôle impossible');
  assert.match(sauf.raison, /BRED : aucun relevé lu pour 2026-01 ; relevé non lu : BRED 2026-01 BRED\.pdf \(téléchargement refusé \(404\)\)/);
  const robot = lire('robots/pointage-run.mjs');
  assert.match(robot, /relevesNonLus\.push\(\{ compte: rel\.compte, nom: rel\.nom, raison: `téléchargement refusé/, 'le robot dit le relevé non téléchargé');
  assert.match(robot, /releves: relevesLus, relevesNonLus/, 'et le dépose');
});

test('V3 suite 4 : règle du secret → valeur après un mot-clé fort bloquée jusqu’à la fin de la phrase ; Pass Navigo, IBAN, code postal passent', async () => {
  const { contientSecret, masquerSecrets } = await import('../api/_secret.js');
  const bloquees = ['mot de passe Soleil', 'mdp Free soleil94', 'mdp — Soleil94', 'my password is sunshine', 'P@ssw0rd: Soleil', 'mdp : Le Chat 94', 'mdp: ma fille Léa 2010',
    'mot de passe : Mon chien Rex', 'code : 482913', 'Code PIN : 2025', 'code d’accès 1990', 'Le PIN est 1234', 'code CB 1234', 'code wifi : Soleil2024', 'secret : Soleil',
    'mot de passe : Soleil Levant 94', 'carte 4970 1012 3456 7893', 'mot de passe Free : Soleil', 'identifiant franck94, mot de passe Soleil', 'le mot de passe est soleil', 'Mot-de-passe: Soleil', 'pin 2026'];
  const passent = ['Pass Navigo : 86,40 €', 'Pass Navigo : n° 12345678', 'pass culture : 300 euros', 'Mon pass est valable jusqu’en 2027', 'code postal 94410', 'code NAF 6820A',
    'IBAN FR76 3000 6000 0112 3456 7890 189', 'le loyer est 650', 'statut : payé', 'RDV : lundi', 'Mot de passe : dans Bitwarden', 'MDP : Keepass', 'Mot de passe : voir le trousseau iCloud',
    'Mot de passe : à demander', 'mot de passe + 2FA', 'secret professionnel', 'code : 403 sur le robot', 'code SIRET 12345678900012', 'carte 4970 1012 3456 7890 (clé de Luhn fausse)'];
  for (const t of bloquees) assert.equal(contientSecret(t), true, `raté : ${t}`);
  for (const t of passent) assert.equal(contientSecret(t), false, `faux refus : ${t}`);
  assert.equal(masquerSecrets('mot de passe : Soleil Levant 94. Rappeler lundi.\nAppeler la banque.').texte, 'mot de passe : ••••. Rappeler lundi.\nAppeler la banque.', 'la valeur entière ; « Rappeler lundi » (verbe d’action) et la ligne suivante gardés');
  assert.equal(masquerSecrets('carte 4970 1012 3456 7893 expire en 2028').texte, 'carte •••• expire en 2028');
  // tolérés : masqués, jamais un refus complet (le reste de la note est gardé)
  for (const t of ['le mdp est trop court', 'mot de passe : il faut le changer', 'Mot de passe Google']) assert.ok(!/^••••$/.test(masquerSecrets(t).texte), t);
  // aucune régression sur l'écran des sites : les secrets que refusait l'ancienne règle le restent
  for (const mode of ['mot de passe Secret123', 'mdp: azerty12', 'code SMS 123456', 'PIN 1234', 'faux mdp: abc123', 'code SMS : 123456', 'carte PIN 1234', 'franck mot de passe Secret123', 'faux mdp abc123']) {
    assert.match(/** @type {any} */ (S.controlerSaisie({ ...FICHE_SITE, mode })).erreur, /mot de passe ou un code/, mode);
  }
});

test('V3 suite 5 : retenir masque (••••) tout sauf le titre, garde le reste et le dit', async () => {
  const { retenirDiscussion } = await import('../api/_souvenirs.js');
  const env = { u: process.env.SUPABASE_URL, k: process.env.SUPABASE_SERVICE_KEY }, avant = globalThis.fetch;
  process.env.SUPABASE_URL = 'https://memoire.invalid'; process.env.SUPABASE_SERVICE_KEY = 'cle-fausse';
  const corps = [];
  globalThis.fetch = async (_u, o) => { corps.push(String((o && o.body) || '')); return /** @type {any} */ ({ ok: true, status: 201, text: async () => '' }); };
  try {
    const r = await retenirDiscussion({ titre: 'banque', franck: 'le mdp c’est soleil ; rappeler la banque lundi', claude: 'noté : rappeler la banque lundi', faits: ['rappeler la banque lundi', 'code wifi : Soleil2024'] });
    assert.equal(r.ok, true);
    assert.equal(r.masques, 2);
    assert.match(r.attention, /masqués/);
    const tout = corps.join('\n');
    assert.doesNotMatch(tout, /soleil/i, 'la valeur n’est jamais envoyée');
    assert.match(tout, /le mdp c’est •••• ; rappeler la banque lundi/, 'le texte de Franck : la valeur masquée, la suite d’action gardée (7e relecture)');
    assert.match(tout, /noté : rappeler la banque lundi/, 'le reste de l’échange est gardé');
  } finally {
    globalThis.fetch = avant;
    if (env.u === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = env.u;
    if (env.k === undefined) delete process.env.SUPABASE_SERVICE_KEY; else process.env.SUPABASE_SERVICE_KEY = env.k;
  }
});

test('V3 suite 6 : banques attendues par debitsSociete → perso tout LMNP, relevé à crédits seulement et janvier ne sont jamais « contrôle impossible » à tort', async () => {
  const { debitsSociete, SOCIETES } = await import('../api/_gestion.js');
  const { PERSO } = await import('../api/_config.js');
  const soc = (id) => Object.values(SOCIETES).find((x) => x.id === id);
  const paypal = async () => ({ etat: 'à venir', du: false, texte: 'à demander' });
  // perso : relevés de janvier 2027 lus sur chaque compte perso (crédits dans « entrees »), tous les débits BRED sont LMNP
  const lmnp = { maj: '2027-02-01T03:00:00Z', entrees: PERSO.releves.comptes.map((c) => ({ compte: c, date: '2027-01-28', montant: 100, sens: 'credit', libelle: 'Vir' })), lignes: [
    { cle: 'a', compte: 'BRED', date: '2027-01-12', montant: 30, sens: 'debit', libelle: 'Carte Leroy Merlin', statut: 'justifié', justif: 'LMNP27/Arles/2027-01-12 - Leroy Merlin - 30,00 EUR.pdf' },
    { cle: 'b', compte: 'BRED', date: '2027-01-20', montant: 40, sens: 'debit', libelle: 'Carte Castorama', statut: 'justifié', justif: 'LMNP27/Arles/2027-01-20 - Castorama - 40,00 EUR.pdf' }] };
  const p = await debitsSociete('t', soc('perso'), 2027, new Map(), {}, async () => lmnp, { paypal, aujourdhui: '2027-02-15' });
  assert.equal(p.juge.total, 0, 'aucun débit perso : tout est LMNP');
  assert.equal(p.juge.etat, 'ok');
  assert.equal(p.juge.bloquantDebits, false);
  const pTrou = await debitsSociete('t', soc('perso'), 2027, new Map(), {}, async () => lmnp, { paypal, aujourdhui: '2027-03-15' });
  assert.equal(pTrou.juge.etat, 'contrôle impossible', 'février attendu, aucun relevé lu');
  // société : relevé de janvier 2027 lu, sans aucun débit (un crédit seulement)
  const janv = 'Ancien solde créditeur au 31.12.2026 1 000,00\n15.01 15.01 Virement Sarl Xyz Conseil 300,00 ¨\nTotal des opérations 300,00\nNouveau solde créditeur au 31.01.2027 1 300,00';
  const lire = async () => ({ 512001: [{ nom: '2027-01 cc.pdf', texte: janv }] });
  const s = await debitsSociete('t', soc('fci'), 2027, new Map(), {}, lire, { aujourdhui: '2027-02-15' });
  assert.equal(s.juge.total, 0);
  assert.equal(s.juge.etat, 'ok', 'relevé lu : mois couvert même sans débit ; comptes à relevé seulement s’il y a des mouvements jamais attendus');
  const sTrou = await debitsSociete('t', soc('fci'), 2027, new Map(), {}, lire, { aujourdhui: '2027-03-15' });
  assert.equal(sTrou.juge.etat, 'contrôle impossible');
  assert.match(sTrou.juge.raison, /^512001 : aucun relevé lu pour 2027-02$/);
  // janvier de l'année en cours : aucun relevé encore sorti, rien n'est attendu, rien n'est rouge pour ça
  const rien = await debitsSociete('t', soc('fci'), 2027, new Map(), {}, async () => ({}), { aujourdhui: '2027-01-05' });
  assert.equal(rien.juge.etat, 'ok');
  const pJanv = await debitsSociete('t', soc('perso'), 2027, new Map(), {}, async () => ({ lignes: [] }), { paypal, aujourdhui: '2027-01-05' });
  assert.equal(pJanv.juge.etat, 'ok');
});

test('V3 suite 7 : un « justifié » sans papier rétrogradé est dans aJustifier et dans parMois, compteurs égaux à parStatut', async () => {
  const { jugerDebitsSociete, jugerDebitsPerso } = await import('../api/_banque_societe.js');
  const { statutJuge } = await import('../api/_banque_juge.js');
  const { resumePointage } = await import('../api/_lmnp.js');
  const l = { cle: 'x', compte: 'CA', date: '2026-09-01', montant: 77.77, sens: 'debit', libelle: 'CARTE BOULANGER ARLES', statut: 'justifié' };
  assert.equal(statutJuge(l), 'à justifier');
  assert.equal(statutJuge({ ...l, justif: 'f.pdf' }), 'justifié');
  // LMNP : liste « à justifier » et compteurs du mois, égaux à jugerBanque
  const lignes = [l, { ...l, cle: 'y', justif: 'f.pdf' }, { ...l, cle: 'z', statut: 'décidé', raison: 'perso' }, { ...l, cle: 'w', date: '2026-10-02', statut: 'à justifier' }];
  const r = resumePointage(lignes), j = jugerBanque(lignes, Date.parse(AUJ));
  assert.deepEqual(r.aJustifier.map((x) => x.cle), ['x', 'w']);
  assert.deepEqual(r.parMois['2026-09'], { lignes: 3, justifiees: 1, decidees: 1, sans_facture: 0, a_justifier: 1 });
  const somme = (k) => Object.values(r.parMois).reduce((t, m) => t + m[k], 0);
  assert.deepEqual([somme('justifiees'), somme('decidees'), somme('sans_facture'), somme('a_justifier')], [j.parStatut['justifié'], j.parStatut['décidé'], j.parStatut['sans facture'], j.parStatut['à justifier']]);
  // société : un vrai débit sans papier est dans aJustifier, autant que parStatut
  const s = jugerDebitsSociete({ operations: [{ compte: '512001', date: '2026-09-01', montant: 77.77, sens: 'debit', libelle: 'CARTE BOULANGER ARLES' }], fichiers: [] });
  assert.deepEqual([s.aJustifier.length, s.parStatut['à justifier'], s.aJustifier[0].libelle], [1, 1, 'CARTE BOULANGER ARLES']);
  // perso : compté à justifier côté LMNP, en retard
  const p = jugerDebitsPerso({ lignes: [{ ...l, compte: 'BRED' }] }, { comptes: ['BRED'] }, Date.parse(AUJ));
  assert.deepEqual([p.voirLmnp.aJustifier, p.voirLmnp.enRetard, p.bloquant], [1, 1, true]);
  // utilisé partout où l'on compte « à justifier » ou « justifié » (PayPal, case générique, moyen de paiement, décision du pointage)
  for (const f of ['api/_paypal.js', 'api/_case_generique.js', 'api/_moyen_paiement.js']) assert.match(lire(f), /statutJuge\(/, f);
  assert.match(lire('api/_lmnp.js'), /l\.cle === cle && \(statutJuge\(l\) === 'à justifier'/, 'deciderPointage tranche aussi un « justifié » rétrogradé');
});

// 3e relecture (07/12) : un test par constat, avec les phrases de la relecture
const T3 = Date.parse('2026-12-06T12:00:00Z');
const MOIS10 = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10'];
const releve = (compte, m, plus = {}) => ({ compte, nom: `${m} ${compte}.pdf`, mois: m, ...plus });

test('V3 constat 1 : compte sans date d’ouverture attendu dès janvier (BRED lu d’avril à octobre → 01 à 03 « contrôle impossible »)', async () => {
  const { jugerDebitsPerso } = await import('../api/_banque_societe.js');
  const r = jugerDebitsPerso({ lignes: [], releves: MOIS10.slice(3).map((m) => releve('BRED', m)) }, { comptes: ['BRED'] }, T3, { attendue: true, an: 2026 });
  assert.equal(r.etat, 'contrôle impossible');
  assert.deepEqual(r.comptesManquants, [{ compte: 'BRED', mois: ['2026-01', '2026-02', '2026-03'] }]);
  assert.match(r.raison, /BRED : aucun relevé lu pour 2026-01 à 2026-03/);
});

test('V3 constat 2 : relevé sans opération ni période = illisible ; couverture = période écrite, sinon mois du nom (4e relecture)', async () => {
  const { couvertureDesReleves, comptesManquants } = await import('../api/_banque_juge.js');
  const cov = couvertureDesReleves([{ compte: 'BRED', nom: 'export.pdf', du: '2026-04-01', au: '2026-06-30' }]);
  assert.deepEqual(comptesManquants({ couverture: cov, comptes: [{ compte: 'BRED', ouvert: '2026-04-01' }], an: 2026, maintenant: T3 }).map((x) => x.mois[0]), ['2026-07'], 'période d’avril à juin couverte');
});

test('V3 constat 3 : comptes { compte, ouvert, ferme } (perso et LMNP), fermé plus attendu, compte exact (bunq Arles ≠ bunq Montevrain)', async () => {
  const { jugerDebitsPerso } = await import('../api/_banque_societe.js');
  const { comptesManquants } = await import('../api/_banque_juge.js');
  const rel = [...MOIS10.map((m) => releve('BRED', m)), ...MOIS10.slice(5).map((m) => releve('N26', m)), ...MOIS10.slice(0, 3).map((m) => releve('VIEUX', m))];
  const cfg = { comptes: ['BRED', { compte: 'N26', ouvert: '2026-06-02' }, { compte: 'VIEUX', ferme: '2026-03-31' }] };
  const r = jugerDebitsPerso({ lignes: [], releves: rel }, cfg, T3, { attendue: true, an: 2026 });
  assert.deepEqual([r.etat, r.bloquant], ['ok', false], 'N26 ouvert en juin, VIEUX fermé fin mars : rien ne manque');
  const sans = jugerDebitsPerso({ lignes: [], releves: rel }, { comptes: ['BRED', 'N26'] }, T3, { attendue: true, an: 2026 });
  assert.deepEqual(sans.comptesManquants, [{ compte: 'N26', mois: ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05'] }]);
  const bunq = [...MOIS10.map((m) => ({ compte: 'bunq Arles', du: `${m}-01`, au: `${m}-28` })), { compte: 'bunq Montevrain', du: '2026-01-01', au: '2026-08-28' }];
  assert.deepEqual(comptesManquants({ couverture: bunq, comptes: ['bunq'], an: 2026, maintenant: T3 }), [{ compte: 'bunq Montevrain', mois: ['2026-09', '2026-10'] }], 'Arles ne couvre pas Montevrain');
  assert.deepEqual(comptesManquants({ couverture: bunq, comptes: ['bunq Arles'], an: 2026, maintenant: T3 }), [], 'compte exact');
  assert.match(lire('api/_lmnp.js'), /Array\.isArray\(x\) \? \[x\[0\], x\[1\], x\[2\] \|\| \{\}\] : \[x\.dossier \|\| x\.compte, x\.compte, x\]/, 'LMNP : objet { dossier, compte, ouvert, ferme } accepté');
  assert.match(lire('api/_lmnp.js'), /comptes: comptesAttendus\(COMPTES_POINTES, POINTAGE\.biensCompte\)/);
});

test('V3 constat 4 : sans valeur donnée, rien n’est masqué (verbes, lieux ; « secret » seulement suivi d’un séparateur) ; un nom de site peut l’être', async () => {
  const { contientSecret, masquerSecrets } = await import('../api/_secret.js');
  for (const t of ['Secret bancaire et succession', 'Le secret professionnel s’applique aux notaires.', 'mdp reçu par SMS le 12/11', 'mot de passe envoyé par courrier',
    'Le mot de passe reste dans le trousseau iCloud', 'mot de passe : voir Bitwarden, entrée Free', 'mode : mot de passe (Bitwarden)']) {
    assert.equal(contientSecret(t), false, t);
    assert.equal(masquerSecrets(t).texte, t);
  }
  // nom de site masqué par prudence : accepté (4e relecture)
  for (const t of ['Changer le mot de passe Qonto', 'mot de passe Airbnb', 'Mot de passe Free changé']) assert.match(masquerSecrets(t).texte, /^(?:Changer le )?[Mm]ot de passe (?:••••)$/, t);
  assert.equal(S.listeDeDepart().liste.length, 46, 'les fiches de départ « Mot de passe seul / site », « Mot de passe (code sur mail) » passent');
  for (const t of ['mot de passe Soleil', 'mdp Free soleil94', 'secret : Soleil']) assert.equal(contientSecret(t), true, t);
});

test('V3 constat 5 : valeur sur la ligne suivante, codes de récupération / vérification / connexion / activation / à usage unique, chiffres groupés', async () => {
  const { contientSecret, masquerSecrets } = await import('../api/_secret.js');
  assert.equal(masquerSecrets('mot de passe :\nSoleil94\nRappeler lundi').texte, 'mot de passe :\n••••\nRappeler lundi');
  for (const t of ['codes de récupération : abcd-efgh', 'code de secours 99887766', 'code de vérification : 551122', 'code de connexion Xx-faux', 'code d’activation : AB12CD', 'code à usage unique : 887766']) assert.equal(contientSecret(t), true, t);
  assert.equal(masquerSecrets('code: 48 29 13 reçu').texte, 'code: •••• reçu');
});

test('V3 constat 6 : carte masquée seulement si dite (carte, CB, Visa, Mastercard) ou 16 chiffres par 4 ; n° fiscal et n° de sécu passent', async () => {
  const { contientSecret } = await import('../api/_secret.js');
  for (const t of ['carte 4970 1012 3456 7893', 'Visa 4970101234567893', 'CB : 4970101234567893', '4970 1012 3456 7893']) assert.equal(contientSecret(t), true, t);
  for (const t of ['numéro fiscal 3012345678904', 'n° fiscal 1234567890128', 'n° sécu 1 85 05 78 006 084 36', '4970101234567893']) assert.equal(contientSecret(t), false, t);
});

test('V3 constat 7 : « ! » et « ? » finaux masqués, « => » gardé, « PIN code 1234 », formulaires 2042 C PRO et 2044 passent', async () => {
  const { contientSecret, masquerSecrets } = await import('../api/_secret.js');
  assert.equal(masquerSecrets('mdp : Soleil94! Rappeler lundi').texte, 'mdp : •••• Rappeler lundi', '« ! » collé masqué, suite d’action gardée (7e relecture)');
  assert.equal(masquerSecrets('mot de passe : Rex? Voir demain').texte, 'mot de passe : •••• Voir demain');
  assert.equal(masquerSecrets('MDP Qonto => Xx-faux-1').texte, 'MDP Qonto => ••••');
  assert.doesNotMatch(masquerSecrets('PIN code 1234').texte, /1234/);
  for (const t of ['code 2042 C PRO', 'formulaire code 2044']) assert.equal(contientSecret(t), false, t);
});

test('V3 constat 8 : statutJuge dans le robot du pointage, la note de frais et l’écran des dépenses', async () => {
  const { noteDeFrais } = await import('../robots/depenses.mjs');
  const l = { date: '2026-10-12', compte: 'BRED', libelle: 'Carte Fnac', montant: 42, societe: 'FCI', paye: 'perso', statut: 'justifié' };
  assert.equal(noteDeFrais([l], 'FCI', '2026-10').items[0].justificatif, 'MANQUANT', '« justifié » sans papier');
  assert.equal(noteDeFrais([{ ...l, justif: 'FRAIS/fnac.pdf' }], 'FCI', '2026-10').items[0].justificatif, 'OK');
  assert.match(lire('robots/pointage-run.mjs'), /compte\[statutJuge\(l\)\] = \(compte\[statutJuge\(l\)\] \|\| 0\) \+ 1/);
  assert.match(lire('robots/pointage-run.mjs'), /lignes\.filter\(\(x\) => statutJuge\(x\) === 'à justifier'\)/);
  assert.match(lire('public/depenses.js'), /surCompte\.filter\(\(l\) => statutJuge\(l\) !== 'à justifier'\)/);
  assert.match(lire('api/_lmnp.js'), /statutJuge: statutJuge\(l\)/, 'le serveur donne le statut jugé à l’écran');
});

// 4e relecture (07/12) : un test par constat
const LMNP_CFG = JSON.parse(lire('config/lmnp.json'));
const { POINTAGE: PT } = await import('../api/_config.js');
const SOUS_BUNQ = ['bunq Arles', 'bunq Courbevoie', 'bunq LeHavre', 'bunq Montevrain'];
const parMoisPeriode = (compte, mois) => mois.map((m) => { const [a, n] = m.split('-').map(Number), p = n === 1 ? `${a - 1}-12` : `${a}-${String(n - 1).padStart(2, '0')}`; return { compte, nom: `${m} ${compte}.pdf`, du: `${p}-28`, au: `${m}-27`, operations: 3 }; });

test('V3 r4 constat 1 : relevé « du 28 au 27 » = son mois, jamais tous les mois entre ses lignes ; sans celui de mai, mai manque', async () => {
  const { jugerDebitsPerso } = await import('../api/_banque_societe.js');
  const { moisDeLaPeriode, couvertureDesReleves } = await import('../api/_banque_juge.js');
  assert.deepEqual(moisDeLaPeriode('2026-04-28', '2026-05-27'), ['2026-05']);
  const r = jugerDebitsPerso({ lignes: [], releves: parMoisPeriode('BRED', MOIS10.filter((m) => m !== '2026-05')) }, { comptes: ['BRED'] }, T3, { attendue: true, an: 2026 });
  assert.deepEqual([r.etat, r.comptesManquants], ['contrôle impossible', [{ compte: 'BRED', mois: ['2026-05'] }]]);
  assert.deepEqual(couvertureDesReleves([{ compte: 'BRED', mois: '2026-06' }]).map((c) => c.du), ['2026-06-01'], 'sans période : le mois du nom');
});

test('V3 r4 constat 2 : sous-comptes bunq attendus d’après config/pointage.json, pas seulement ceux déjà vus', async () => {
  const { comptesAttendus } = await import('../api/_banque_juge.js');
  const attendus = comptesAttendus(LMNP_CFG.comptesPointes, PT.biensCompte).map((c) => c.compte);
  for (const c of SOUS_BUNQ) assert.ok(attendus.includes(c), c);
  assert.ok(!attendus.includes('bunq'));
  const cov = SOUS_BUNQ.slice(0, 3).flatMap((c) => MOIS10.map((m) => ({ compte: c, du: `${m}-01`, au: `${m}-28` })));
  const r = jugerBanque([], T3, { attendue: true, an: 2026, couverture: cov, comptes: comptesAttendus(LMNP_CFG.comptesPointes, PT.biensCompte).filter((c) => c.compte.startsWith('bunq')) });
  assert.equal(r.etat, 'contrôle impossible');
  assert.match(r.raison, /bunq Montevrain : aucun relevé lu pour 2026/);
});

test('V3 r4 constat 3 : exports cumulés = période lue (texte ou nom) ; sous-compte déclaré { dossier: "bunq", compte, ouvert } lu par lireBunq et attendu dès son ouverture', async () => {
  const { periodeDuReleve } = await import('../robots/pointage.mjs');
  const { comptesAttendus, familleBunq, comptesManquants, couvertureDesReleves } = await import('../api/_banque_juge.js');
  assert.deepEqual(periodeDuReleve('bunq Arles 2026-01-01_2026-06-30.pdf', '', { cumule: true }), { du: '2026-01-01', au: '2026-06-30' });
  assert.deepEqual(periodeDuReleve('N26 export.pdf', 'Relevé de compte 01.01.2026 - 30.06.2026', { cumule: true }), { du: '2026-01-01', au: '2026-06-30' });
  assert.deepEqual(periodeDuReleve('Trade Republic.pdf', 'Période du 1er janvier 2026 au 30 juin 2026', { cumule: true }), { du: '2026-01-01', au: '2026-06-30' });
  const cfg = [...LMNP_CFG.comptesPointes, { dossier: 'bunq', compte: 'bunq Montevrain', ouvert: '2026-05' }];
  assert.equal(familleBunq('bunq', 'bunq Montevrain'), true, 'lecteur choisi sur la famille, pas sur le nom exact');
  assert.match(lire('api/_lmnp.js'), /familleBunq\(d, c\) \? 'bunq' : c/, 'sourcesPointage : dossier bunq lu une fois, en famille bunq');
  const mtv = comptesAttendus(cfg, PT.biensCompte).find((c) => c.compte === 'bunq Montevrain');
  assert.deepEqual(mtv, { compte: 'bunq Montevrain', ouvert: '2026-05' });
  const cov = couvertureDesReleves([{ compte: 'bunq Montevrain', nom: 'export.pdf', du: '2026-05-01', au: '2026-10-31' }]);
  assert.deepEqual(comptesManquants({ couverture: cov, comptes: [mtv], an: 2026, maintenant: T3 }), [], 'rien avant mai');
});

test('V3 r4 constat 4 : relevé lu avec 0 opération (accepté par la règle du robot) : son mois est couvert', async () => {
  const { jugerDebitsPerso } = await import('../api/_banque_societe.js');
  const rel = MOIS10.map((m) => ({ compte: 'BRED', nom: `${m} BRED.pdf`, mois: m, operations: m === '2026-08' ? 0 : 4 }));
  assert.equal(jugerDebitsPerso({ lignes: [], releves: rel }, { comptes: ['BRED'] }, T3, { attendue: true, an: 2026 }).etat, 'ok', 'août sans opération : couvert');
});

test('V3 r4 constat 5 : fichier « bunq » sans sous-compte à côté des sous-comptes : rangé par contenu ou « à renommer », aucun faux rouge sur les autres', async () => {
  const { compteBunq, comptesAttendus } = await import('../api/_banque_juge.js');
  assert.equal(compteBunq('2026-03 bunq.pdf', SOUS_BUNQ), 'bunq');
  assert.equal(compteBunq('2026-03 bunq Montévrain.pdf', SOUS_BUNQ), 'bunq Montevrain');
  // 07/12 (G2) : le compte principal bunq est attendu aussi (config/lmnp.json › comptesPointes) : couvert ici, sinon « contrôle impossible »
  const cov = [...[...SOUS_BUNQ, 'bunq principal'].flatMap((c) => MOIS10.map((m) => ({ compte: c, du: `${m}-01`, au: `${m}-28` }))), { compte: 'bunq', du: '2026-03-01', au: '2026-03-28' }];
  const comptes = comptesAttendus(LMNP_CFG.comptesPointes, PT.biensCompte).filter((c) => c.compte.startsWith('bunq'));
  assert.deepEqual([jugerBanque([], T3, { attendue: true, an: 2026, couverture: cov, comptes }).etat], ['ok']);
});

test('V3 r4 constat 6 : après un mot-clé fort tout est masqué sauf une indication sans valeur ; titre masqué, plus refusé ; « codes secours »', async () => {
  const { contientSecret, masquerSecrets, preparerNote } = await import('../api/_secret.js');
  // 4 faux négatifs de la relecture : masqués
  for (const t of ['mdp Fortuneo Soleil94', 'mdp Malt Azerty', 'mdp France Travail Paris75!', 'codes secours 1234 5678']) {
    assert.equal(contientSecret(t), true, t);
    assert.doesNotMatch(masquerSecrets(t).texte, /Soleil94|Azerty|Paris75|1234/, t);
  }
  assert.equal(masquerSecrets('mdp France Travail Paris75!').texte, 'mdp ••••');
  // 10 faux positifs : rien de masqué
  for (const t of ['mot de passe Doctolib : réinitialisé le 12/11', 'mot de passe : voir carnet rouge', 'secret : rien de spécial', 'Secret bancaire et succession', 'Le secret professionnel s’applique aux notaires.',
    'mdp reçu par SMS le 12/11', 'mot de passe envoyé par courrier', 'Le mot de passe reste dans le trousseau iCloud', 'mot de passe : voir Bitwarden, entrée Free', 'mode : mot de passe (Bitwarden)']) assert.equal(masquerSecrets(t).texte, t, t);
  for (const t of ['mot de passe oublié', 'mot de passe à changer', 'mot de passe changé le 3 novembre', 'mot de passe expiré']) assert.equal(contientSecret(t), false, t);
  assert.equal(masquerSecrets('mot de passe Fortuneo').texte, 'mot de passe ••••', 'nom de site masqué par prudence : accepté');
  const r = /** @type {any} */ (preparerNote({ titre: 'Banque mdp Xx-faux-123', objectif: 'x' }));
  assert.deepEqual([r.a.titre, 'erreur' in r], ['Banque mdp ••••', false]);
  assert.match(r.attention, /titre compris/);
});

// 5e relecture (07/12) : chaque scénario vérifié sur le RÉSULTAT des vraies fonctions (robots/releves_lecture.mjs, api/_secret.js)
const RL = await import('../robots/releves_lecture.mjs');
const BRED_TETE = (corps) => `BRED BANQUE POPULAIRE\nRELEVE DE COMPTE du 28/04/2026 au 27/05/2026\nCompte courant 626021896\n${corps}`;

test('V3 r5 constat 1 : 0 opération lue = « non lu » (mois manquant) sauf soldes égaux ou « aucune opération » ; même règle pour un export bunq ou N26', async () => {
  const rel = { compte: 'BRED', nom: '2026-05 BRED.pdf' };
  const change = RL.jugerReleve({ rel, texte: BRED_TETE('Ancien solde au 27/04/2026   1 234,56\nNOUVELLE MISE EN PAGE ...\nNouveau solde au 27/05/2026   987,10'), lues: [] });
  assert.ok(change.nonLu && /mise en page changée/.test(change.nonLu.raison), 'mise en page changée : non lu');
  assert.ok(RL.jugerReleve({ rel, texte: BRED_TETE('Ancien solde au 27/04/2026   1 234,56\nNouveau solde au 27/05/2026   1 234,56'), lues: [] }).lu, 'soldes égaux : lu, 0 opération');
  assert.ok(RL.jugerReleve({ rel, texte: BRED_TETE('Aucune opération sur la période'), lues: [] }).lu);
  assert.ok(RL.jugerReleve({ rel: { compte: 'bunq Arles', nom: '2026-05 bunq Arles.pdf', bunq: true }, texte: 'bunq\nStatement May 1, 2026 - May 31, 2026\nOpening balance 10,00\nClosing balance 12,00', lues: [] }).nonLu, 'export bunq');
  assert.ok(RL.jugerReleve({ rel: { compte: 'N26', nom: '2026-05 N26.pdf' }, texte: 'N26\nRelevé de compte 01.05.2026 - 31.05.2026\nSolde', lues: [] }).nonLu, 'export N26');
  // et le juge de la banque : le mois de ce relevé manque
  const { jugerDebitsPerso } = await import('../api/_banque_societe.js');
  const releves = MOIS10.map((m) => ({ compte: 'BRED', nom: `${m} BRED.pdf`, mois: m })).filter((r) => r.mois !== '2026-05');
  const r = jugerDebitsPerso({ lignes: [], releves, relevesNonLus: [change.nonLu] }, { comptes: ['BRED'] }, T3, { attendue: true, an: 2026 });
  assert.deepEqual([r.etat, r.comptesManquants], ['contrôle impossible', [{ compte: 'BRED', mois: ['2026-05'] }]]);
});

test('V3 r5 constat 2 : période cherchée près de « relevé / période / arrêté » en haut du texte ; plage sans mot-clé, hors du mois du nom ou de plus de 95 jours refusée', () => {
  assert.equal(RL.periodeDuReleve('2026-05 BRED.pdf', 'BRED\nCompte courant\n12/05 COTISATION OFFRE du 01/01/2026 au 31/12/2026   45,00'), null, 'plage sans mot-clé');
  assert.equal(RL.periodeDuReleve('2026-05 BRED.pdf', 'RELEVE DE COMPTE n° 5\nCOTISATION OFFRE du 01/01/2026 au 31/12/2026'), null, 'plus de 95 jours');
  assert.equal(RL.periodeDuReleve('2026-05 BRED.pdf', 'Relevé de compte du 28/02/2026 au 27/03/2026'), null, 'ne contient pas mai');
  assert.equal(RL.periodeDuReleve('2026-05 BRED.pdf', ['RELEVE', ...Array(45).fill('ligne'), 'Relevé du 28/04/2026 au 27/05/2026'].join('\n')), null, 'pas en haut du texte');
  const j = RL.jugerReleve({ rel: { compte: 'BRED', nom: '2026-05 BRED.pdf' }, texte: 'RELEVE DE COMPTE n° 5\nCOTISATION OFFRE du 01/01/2026 au 31/12/2026', lues: [{ date: '2026-05-12' }] });
  assert.deepEqual(j.lu && [j.lu.mois, j.lu.du], ['2026-05', undefined], 'le mois du nom, jamais l’année entière');
  assert.deepEqual(RL.periodeDuReleve('bunq Arles 2026-01-01_2026-06-30.pdf', '', { cumule: true }), { du: '2026-01-01', au: '2026-06-30' }, 'export cumulé : plus de 95 jours accepté');
});

test('V3 r5 constat 3 : fuites fermées (liste fermée d’indications) ; « mot de passe » + ligne suivante, « mdp ; valeur », « pass : valeur » masqués', async () => {
  const { contientSecret, masquerSecrets } = await import('../api/_secret.js');
  for (const t of ['mdp : voir chaton', 'mdp : chez moi chaton', 'mdp : rien chaton', 'mdp : et soleil', 'mot de passe + soleil', 'mot de passe ou chaton', 'mot de passe avec chaton',
    'mot de passe gestionnaire chaton', 'mdp perdu chaton', 'mdp a reinitialiser chaton', 'mot de passe expiré, nouveau chaton', 'mot de passe dans Bitwarden mais c’est chaton',
    'mot de passe\nchaton', 'mdp ; chaton', 'pass : chaton']) {
    assert.equal(contientSecret(t), true, t);
    assert.doesNotMatch(masquerSecrets(t).texte, /chaton|soleil/i, t);
  }
  for (const t of ['mot de passe : voir Bitwarden, entrée Free', 'Le mot de passe reste dans le trousseau iCloud', 'mot de passe + Certicode Plus', 'mot de passe et SecurPass', 'mot de passe + 2FA',
    'mdp reçu par SMS le 12/11', 'mot de passe Doctolib : réinitialisé le 12/11', 'secret : rien de spécial', 'mot de passe : voir carnet rouge', 'Pass Navigo : 86,40 €', 'pass culture : 300 euros']) assert.equal(masquerSecrets(t).texte, t, t);
});

test('V3 r5 constat 4 : écran des sites : « Mot de passe soleil » refusé ; modes de la liste (connexion Google, code SMS, Code Microsoft…) acceptés', () => {
  for (const mode of ['Mot de passe soleil', 'mdp chaton', 'code chaton', 'Mot de passe Fortuneo']) assert.match(/** @type {any} */ (S.controlerSaisie({ ...FICHE_SITE, mode })).erreur, /mot de passe ou un code/, mode);
  for (const mode of ['Mot de passe Google', 'code SMS', 'Code Microsoft', 'Mot de passe seul / site', 'Mot de passe (code sur mail)', 'mot de passe + application Authenticator', 'code envoyé par SMS au 06']) assert.ok('valeurs' in S.controlerSaisie({ ...FICHE_SITE, mode }), mode);
  assert.equal(S.listeDeDepart().liste.length, 46);
});

test('V3 r5 constat 5 : fichier bunq sans sous-compte rangé par l’en-tête ou l’IBAN, jamais par un nom du corps ; « Le Havre » = « LeHavre »', async () => {
  const { compteBunq } = await import('../api/_banque_juge.js');
  const rel = { compte: 'bunq', nom: '2026-05 bunq.pdf', bunq: true };
  const corps = '2026-05-03 2026-05-03 Virement vers Arles - 10,00 €\nloyer';
  assert.ok(RL.jugerReleve({ rel, texte: `bunq\nStatement May 1, 2026 - May 31, 2026\n${corps}`, lues: [{ date: '2026-05-03' }], sousComptes: SOUS_BUNQ }).nonLu, 'nom dans le corps : à renommer');
  const tete = RL.jugerReleve({ rel, texte: `bunq\nCompte Le Havre\nStatement May 1, 2026 - May 31, 2026\n${corps}`, lues: [{ date: '2026-05-03' }], sousComptes: SOUS_BUNQ });
  assert.equal(tete.lu && tete.lu.compte, 'bunq LeHavre');
  const iban = RL.jugerReleve({ rel, texte: `bunq\nIBAN NL12 BUNQ 0000 1111 22\nStatement May 1, 2026 - May 31, 2026\n${corps}`, lues: [{ date: '2026-05-03' }], sousComptes: SOUS_BUNQ, ibans: { 'bunq Montevrain': 'NL12BUNQ0000111122' } });
  assert.equal(iban.lu && iban.lu.compte, 'bunq Montevrain');
  assert.equal(compteBunq('2026-05 bunq Le Havre.pdf', SOUS_BUNQ), 'bunq LeHavre');
});

test('V3 r5 constat 6 : formats de période (« du 1 au 31 mai 2026 », « May 1, 2026 - May 31, 2026 », « du 28/04 au 27/05 » sans année) ; une date américaine n’arrête pas la recherche', () => {
  assert.deepEqual(RL.periodeDuReleve('2026-05 X.pdf', 'Relevé du 1 au 31 mai 2026'), { du: '2026-05-01', au: '2026-05-31' });
  assert.deepEqual(RL.periodeDuReleve('2026-05 bunq Arles.pdf', 'Statement May 1, 2026 - May 31, 2026', { cumule: true }), { du: '2026-05-01', au: '2026-05-31' });
  assert.deepEqual(RL.periodeDuReleve('2026-05 BRED.pdf', 'Relevé de compte arrêté du 28/04 au 27/05'), { du: '2026-04-28', au: '2026-05-27' });
  assert.deepEqual(RL.periodeDuReleve('2026-01 BRED.pdf', 'Relevé du 28/12 au 27/01'), { du: '2025-12-28', au: '2026-01-27' }, 'à cheval sur deux années');
  assert.deepEqual(RL.periodeDuReleve('2026-05 X.pdf', 'Statement period 05/31/2026 - 06/30/2026\nRelevé du 01/05/2026 au 31/05/2026'), { du: '2026-05-01', au: '2026-05-31' });
});

// 6e relecture (07/12) : règles de principe, vérifiées sur le résultat
test('V3 r6 A : lu = au moins une opération lue ; sinon aucune ligne d’opération ET (soldes égaux ou « aucune opération » en haut, ligne courte)', () => {
  const rel = { compte: 'BRED', nom: '2026-05 BRED.pdf' };
  const basDePage = BRED_TETE('Ancien solde au 27/04/2026   1 234,56\n12/05/2026  CB CARREFOUR 12/05   42,10\n' + Array(30).fill('').join('\n') + '\nAucune opération n’est réalisée sans votre accord, conformément aux conditions générales de la banque.');
  assert.ok(RL.jugerReleve({ rel, texte: basDePage, lues: [] }).nonLu, 'mention de bas de page + achat CB : non lu');
  const deux50 = BRED_TETE('Ancien solde au 27/04/2026   1 234,56\n03/05/2026  PRLV FREE   50,00\n05/05/2026  VIR RECU   50,00\nNouveau solde au 27/05/2026   1 234,56');
  assert.ok(RL.jugerReleve({ rel, texte: deux50, lues: [] }).nonLu, 'soldes égaux mais deux lignes de 50,00 : non lu');
  assert.ok(RL.jugerReleve({ rel, texte: BRED_TETE('Aucune opération\nAncien solde au 27/04/2026   1 234,56'), lues: [] }).lu, 'mention courte en haut, aucune ligne d’opération : lu');
  assert.ok(RL.jugerReleve({ rel, texte: deux50, lues: [{ date: '2026-05-03' }] }).lu, 'une opération lue : lu');
});

test('V3 r6 B : période près d’un mot-clé sans le mois du nom = « non lu (période contraire au nom) » ; seul « plus de 95 jours » retombe sur le mois du nom', () => {
  const lues = [{ date: '2026-05-10' }];
  const a = RL.jugerReleve({ rel: { compte: 'BNP', nom: '2026-05 BNP.pdf' }, texte: 'BNP PARIBAS\nRelevé de compte du 01/05/2025 au 31/05/2025', lues });
  const b = RL.jugerReleve({ rel: { compte: 'BNP', nom: '2026-06 BNP.pdf' }, texte: 'BNP PARIBAS\nRelevé de compte du 01/05/2026 au 31/05/2026', lues });
  for (const j of [a, b]) assert.match(j.nonLu ? j.nonLu.raison : '', /période contraire au nom/);
  const long = RL.jugerReleve({ rel: { compte: 'BNP', nom: '2026-05 BNP.pdf' }, texte: 'Relevé n° 5\nCOTISATION du 01/01/2026 au 31/12/2026', lues });
  assert.equal(long.lu && long.lu.mois, '2026-05');
});

test('V3 r6 C : export cumulé couvert au plus jusqu’au mois de sa dernière opération lue ; sans opération, aucun mois ; fin bornée à aujourd’hui', async () => {
  const { couvertureDesReleves } = await import('../api/_banque_juge.js');
  const rel = { compte: 'bunq Arles', nom: 'bunq Arles 2026-01-01_2026-12-31.pdf', bunq: true };
  const j = RL.jugerReleve({ rel, texte: 'bunq\nStatement', lues: [{ date: '2026-02-03' }, { date: '2026-04-20' }], aujourdhui: '2026-12-07' });
  assert.deepEqual([j.lu.du, j.lu.au], ['2026-01-01', '2026-04-30']);
  assert.deepEqual(couvertureDesReleves([j.lu]).map((c) => c.du.slice(0, 7)), ['2026-01', '2026-02', '2026-03', '2026-04']);
  const vide = RL.jugerReleve({ rel, texte: 'bunq\nStatement\nAucune opération', lues: [], aujourdhui: '2026-12-07' });
  assert.deepEqual(couvertureDesReleves([vide.lu]), [], 'sans opération : aucun mois');
  const futur = RL.jugerReleve({ rel: { compte: 'BRED', nom: '2026-12 BRED.pdf' }, texte: 'Relevé de compte du 01/12/2026 au 31/12/2026', lues: [{ date: '2026-12-02' }], aujourdhui: '2026-12-07' });
  assert.equal(futur.lu.au, '2026-12-07', 'fin bornée à aujourd’hui');
});

test('V3 r6 D : nom d’entrée avec chiffre masqué et refusé ; masque jusqu’à la fin de la ligne ; valeur seule à la ligne suivante masquée', async () => {
  const { masquerSecrets } = await import('../api/_secret.js');
  assert.equal(masquerSecrets('mdp : Bitwarden entrée Free').texte, 'mdp : Bitwarden entrée Free');
  assert.doesNotMatch(masquerSecrets('mdp : Bitwarden entrée Chaton2026').texte, /Chaton2026/);
  assert.match(S.controlerSaisie({ ...FICHE_SITE, mode: 'mot de passe : Bitwarden entrée Chaton2026' }).erreur || '', /mot de passe ou un code/);
  assert.equal(masquerSecrets('mdp : SMS. Chaton2026').texte, 'mdp : SMS. ••••');
  assert.equal(masquerSecrets('mdp : SMS\nchaton\nRappeler la banque lundi').texte, 'mdp : SMS\n••••\nRappeler la banque lundi');
});

test('V3 r6 E : écran des sites : mots-clés composés + indication, « par SMS », « Microsoft / Google Authenticator », « géré par Bitwarden », téléphone masqué', () => {
  for (const mode of ['code PIN : par SMS', 'code d’accès : Microsoft Authenticator', 'codes de secours : dans Bitwarden', 'code wifi : géré par Bitwarden', 'code secret : par mail', 'mot de passe + Google Authenticator', 'mot de passe géré par Bitwarden']) {
    assert.ok('valeurs' in S.controlerSaisie({ ...FICHE_SITE, mode }), mode);
  }
  const r = /** @type {any} */ (S.controlerSaisie({ ...FICHE_SITE, mode: 'code : envoyé par SMS au 06 12 34 56 78' }));
  assert.equal(r.valeurs && r.valeurs.mode, 'code : envoyé par SMS au ••••');
  assert.match(/** @type {any} */ (S.controlerSaisie({ ...FICHE_SITE, mode: 'code PIN : 4589' })).erreur, /mot de passe ou un code/);
});

test('V3 r6 F : IBAN bunq cherché dans l’en-tête seulement', () => {
  const rel = { compte: 'bunq', nom: '2026-05 bunq.pdf', bunq: true }, ibans = { 'bunq Montevrain': 'NL12BUNQ0000111122' };
  const corps = 'bunq\nStatement May 1, 2026 - May 31, 2026\n2026-05-03 2026-05-03 Virement vers NL12 BUNQ 0000 1111 22 - 10,00 €';
  assert.ok(RL.jugerReleve({ rel, texte: corps, lues: [{ date: '2026-05-03' }], sousComptes: SOUS_BUNQ, ibans }).nonLu, 'IBAN dans une opération : ignoré');
});

// 7e relecture (07/12) : dernières retouches, vérifiées sur le résultat
test('V3 r7 1 : lecture partielle (lignes date + montant vues > 2 × lues et au moins 2 de plus) = « non lu »', () => {
  const rel = { compte: 'BRED', nom: '2026-05 BRED.pdf' };
  const texte = BRED_TETE(['03/05/2026  PRLV FREE   30,00', '05/05/2026  CB FNAC   42,00', '07/05/2026  CB SNCF   55,00', '09/05/2026  VIR LOYER   650,00'].join('\n'));
  const j = RL.jugerReleve({ rel, texte, lues: [{ date: '2026-05-03' }] });
  assert.equal(j.nonLu && j.nonLu.raison, 'lecture partielle : 4 vues, 1 lues');
  assert.ok(RL.jugerReleve({ rel, texte, lues: [1, 2, 3].map(() => ({ date: '2026-05-05' })) }).lu, '4 vues, 3 lues : lu');
});

test('V3 r7 2-4 : suite d’action ou date gardée ; ligne suivante masquée seulement si un seul mot ; « . » sans espace ne coupe pas', async () => {
  const { masquerSecrets } = await import('../api/_secret.js');
  assert.equal(masquerSecrets('mdp : Soleil94! Rappeler lundi').texte, 'mdp : •••• Rappeler lundi');
  assert.equal(masquerSecrets('mot de passe : Soleil, RDV le 12/11').texte, 'mot de passe : ••••, RDV le 12/11');
  assert.equal(masquerSecrets('mdp : Soleil ; 12/11 payer le loyer').texte, 'mdp : •••• ; 12/11 payer le loyer');
  assert.equal(masquerSecrets('mdp : Soleil, chat').texte, 'mdp : ••••', 'pas un verbe d’action : masqué');
  assert.equal(masquerSecrets('mdp : dans Bitwarden\nAppeler le notaire demain').texte, 'mdp : dans Bitwarden\nAppeler le notaire demain');
  for (const t of ['mot de passe : voir Bitwarden, entrée free.fr', 'mot de passe : dans Bitwarden, entrée impots.gouv.fr', 'mot de passe : Bitwarden entrée amazon.fr']) assert.equal(masquerSecrets(t).texte, t, t);
});

test('V3 r7 5 : année d’une période sans année (contraire au nom), « + code SMS », « code personnel à 6 chiffres », « +33 6… » masqué', () => {
  const j = RL.jugerReleve({ rel: { compte: 'BRED', nom: '2027-01 BRED.pdf' }, texte: 'Relevé de compte du 28/11 au 27/12', lues: [{ date: '2026-12-02' }] });
  assert.equal(j.nonLu && j.nonLu.raison, 'période contraire au nom (2026-11-28 au 2026-12-27)');
  for (const mode of ['mot de passe + code SMS', 'code personnel à 6 chiffres']) assert.ok('valeurs' in S.controlerSaisie({ ...FICHE_SITE, mode }), mode);
  const r = /** @type {any} */ (S.controlerSaisie({ ...FICHE_SITE, mode: 'code envoyé par SMS au +33 6 12 34 56 78' }));
  assert.equal(r.valeurs && r.valeurs.mode, 'code envoyé par SMS au ••••');
});
