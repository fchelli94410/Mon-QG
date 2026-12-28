// Lot recherche-immo-2 (28/12/2026, étape 77, D2) : recherche des papiers d'achat de chaque bien (acte, décompte du notaire) par
// le chemin et le nom des fichiers déjà listés, sans les ouvrir ; rangée par le robot « Classement » (recherche-immo:<an>).
// Noms de fichiers et identifiants inventés (même forme que les vrais) ; aucun nom de personne ni montant réel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { construireRechercheImmo, controlerRechercheImmo, envoyerRechercheImmo, motsDe, correspond, CAUSES } from '../compta/preuves/recherche-immo.js';
import { rangerRechercheImmo } from '../api/_compta_recherche.js';
import { depotMemoire } from '../api/_pieces.js';
import { ACCES_COMPTA } from '../api/_compta_acces.js';

const lire = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../config/${f}`, import.meta.url), 'utf8'));
const CFG = lire('papiers-achat.json'), INTER = lire('intermediaires.json'), PLAN = lire('plan-comptable-lmnp.json');
const BIENS = Object.keys(PLAN.immobilisations.Constructions);
const AUTRES = INTER.piecesBiens.autres;
const ACHAT = '1 - Achat, prêt et gros travaux';
const AN = 2031;
const porte = async () => ({ ok: true });
const NOW = () => '2031-12-01T08:00:00Z';

let n = 0;
/** un fichier listé (pieces) ou hors motif (horsNom) @param {string} bien @param {string} chemin @param {string} nom */
const F = (bien, chemin, nom) => ({ dossier: bien, nom, id: `ID-${++n}`, chemin });
/** liste au format de listerPiecesBiens @param {any[]} fichiers @param {any[]} [sousIncomplets] */
const LP = (fichiers, sousIncomplets = []) => ({ ok: true, pieces: fichiers.filter((x) => /^\d{4}/.test(x.nom)), horsNom: fichiers.filter((x) => !/^\d{4}/.test(x.nom)), sousIncomplets });
const R = (/** @type {any} */ lp, biens = BIENS) => construireRechercheImmo({ an: AN, lp, config: CFG, autres: AUTRES, biens });
const etat = (/** @type {any} */ r, /** @type {string} */ bien, /** @type {string} */ type) => r.biens.find((/** @type {any} */ b) => b.bien === bien).types.find((/** @type {any} */ t) => t.type === type);
const acte = (/** @type {any} */ f) => correspond(CFG.types[0], f), dec = (/** @type {any} */ f) => correspond(CFG.types[1], f);

// ---------- configuration ----------
test('configuration : biens = plan comptable après NFC, sous-dossiers d\'achat dans la liste lue, types fermés', () => {
  const nfc = (/** @type {string} */ s) => s.normalize('NFC');
  assert.deepEqual(Object.keys(CFG.achat).map(nfc).sort(), BIENS.map(nfc).sort());
  for (const [bien, sous] of Object.entries(CFG.achat)) {
    const a = AUTRES.find((/** @type {any} */ o) => nfc(o.bien) === nfc(bien));
    assert.ok(a, `bien ${bien} absent de piecesBiens.autres`);
    for (const s of sous) assert.ok(a.sous.map(nfc).includes(nfc(s)), `${bien} : ${s} hors de la liste lue`);
  }
  assert.deepEqual(CFG.types.map((/** @type {any} */ t) => [t.id, t.portee, t.champ]), [['acte', 'bien', 'chemin-et-nom'], ['decompte-notaire', 'achat', 'nom']]);
  assert.deepEqual(CAUSES, ['erreur', 'non-parcouru', 'archive-non-ouverte']);
});

// ---------- règle des mots ----------
test('mots : minuscules sans accents, découpage sur tout caractère hors lettre ou chiffre', () => {
  assert.deepEqual(motsDe('Acte_de-vente.Été (2).pdf'), ['acte', 'de', 'vente', 'ete', '2', 'pdf']);
  assert.deepEqual(motsDe('Montévrain'.normalize('NFD')), ['montevrain']);
});

test('Acte rangé dans un sous-dossier « acte vente » dont le nom de fichier ne contient pas le mot « acte » (Courbevoie)', () => {
  assert.equal(acte({ chemin: `${ACHAT}/acte vente`, nom: '2020-07-02 - VENTE - Vendeur - Courbevoie.pdf' }), true);
});

test('Acte rangé deux niveaux sous un dossier commun à deux logements (Montévrain, « 5 - Commun studio + F2/1 - Achat et prêt »)', () => {
  const f = F('Montévrain', '5 - Commun studio + F2/1 - Achat et prêt', '2019 - MTV Acte de vente VEFA Promoteur (lots 1, 2).pdf');
  assert.equal(acte(f), true);
  assert.equal(etat(R(LP([f])), 'Montévrain', 'acte').etat, 'trouve');
});

test('Acte de vente nommé « Acte de vente » dans le dossier d\'achat (Le Havre, Saint-Maurice, Arles)', () => {
  for (const nom of ['2019 - LH Acte de vente Vendeur-Acheteur (lots 2 et 3).pdf', '2013-02-25 - SM Acte de vente complet Vendeur (lots 1, 2).pdf', '2019-02-05 - ARL Acte de vente Vendeur.pdf']) assert.equal(acte({ chemin: ACHAT, nom }), true, nom);
});

test('Promesse, compromis ou projet d\'acte dans le même dossier que l\'acte', () => {
  for (const nom of ['2019-11-13 - CBV Promesse de vente Vendeur.pdf', '2024 - Compromis de vente.pdf', 'Projet d\'acte de vente.pdf']) assert.equal(acte({ chemin: `${ACHAT}/acte vente`, nom }), false, nom);
});

test('Attestation de vente (avec ou sans prix) ou certificat d\'achat rangés dans le dossier « acte vente »', () => {
  for (const nom of ['2026-08-06 - Attestation - Courbevoie.pdf', '2019-02-05 - ARL Attestation de vente avec prix.pdf', '2026-08-06 - Certificat - Achat - Courbevoie.pdf']) assert.equal(acte({ chemin: `${ACHAT}/acte vente`, nom }), false, nom);
});

test('Annexe, diagnostic, plan, règlement de copropriété ou procuration rangés dans le dossier « acte vente »', () => {
  for (const nom of ['Annexe 3.pdf', 'Diagnostics techniques.pdf', 'Plan du lot.pdf', 'Règlement de copropriété.pdf', 'Procuration.pdf']) assert.equal(acte({ chemin: `${ACHAT}/acte vente`, nom }), false, nom);
});

test('Acte de prêt ou mainlevée dans le dossier « Achat, prêt et gros travaux »', () => {
  for (const nom of ['2019 - Acte de prêt notarié.pdf', '2025 - Mainlevée acte.pdf']) assert.equal(acte({ chemin: ACHAT, nom }), false, nom);
});

test('Le nom du dossier d\'achat contient « prêt » (« 1 - Achat, prêt et gros travaux »)', () => {
  assert.equal(acte({ chemin: ACHAT, nom: '2019 - Acte de vente.pdf' }), true);
});

test('Pluriel « Actes de vente » ou séparateur « _ » (« Acte_de_vente.pdf »)', () => {
  assert.equal(acte({ chemin: ACHAT, nom: '2019 - Actes de vente.pdf' }), true);
  assert.equal(acte({ chemin: ACHAT, nom: 'Acte_de_vente.pdf' }), true);
});

test('Mots collés sans séparateur (« ActeVente.pdf »)', () => {
  const f = F('Arles', ACHAT, 'ActeVente.pdf');
  assert.equal(acte(f), false);
  assert.equal(etat(R(LP([f])), 'Arles', 'acte').etat, 'absent-des-dossiers');
});

test('Mot « acte » collé à un autre mot (« contacte », « exacte ») dans un nom de fichier', () => {
  for (const nom of ['2019 - Vente contacte notaire.pdf', '2019 - Vente exacte.pdf']) assert.equal(acte({ chemin: ACHAT, nom }), false, nom);
});

test('Deux fichiers candidats pour l\'acte d\'un même bien (acte et copie, ou acte d\'achat et acte d\'une revente future)', () => {
  const a = F('Arles', ACHAT, '2019 - Acte de vente.pdf'), b = F('Arles', ACHAT, '2030 - Acte de vente (revente).pdf');
  assert.deepEqual(etat(R(LP([a, b])), 'Arles', 'acte'), { type: 'acte', etat: 'trouve', ids: [a.id, b.id].sort() });
});

test('Acte mal rangé dans « 4 - Impôts » ou dans LMNP<aa>/<bien>', () => {
  assert.equal(etat(R(LP([F('Arles', '4 - Impôts', '2019 - Acte de vente.pdf')])), 'Arles', 'acte').etat, 'trouve');
  assert.equal(etat(R(LP([F('Arles', '', '2019 - Acte de vente.pdf')])), 'Arles', 'acte').etat, 'trouve');
});

test('Acte dont le texte est déjà rangé en base (lu une fois par son identifiant OneDrive)', () => {
  const f = F('Le Havre', ACHAT, '2019 - LH Acte de vente.pdf'); // même identifiant que la lecture rangée : la liste le retrouve
  assert.deepEqual(etat(R(LP([f])), 'Le Havre', 'acte'), { type: 'acte', etat: 'trouve', ids: [f.id] });
});

test('Acte reçu seulement en pièce jointe d\'un mail, absent des dossiers OneDrive du bien', () => {
  const r = R(LP([]));
  assert.equal(etat(r, 'Arles', 'acte').etat, 'absent-des-dossiers');
  assert.equal(r.mails, 'non-fouilles');
  assert.ok(!JSON.stringify(r).includes('manquant'), 'jamais le mot « manquant »');
});

test('Aucun décompte de notaire dans les dossiers d\'un bien dont les sous-dossiers d\'achat sont complets', () => {
  const r = R(LP([F('Courbevoie', `${ACHAT}/acte vente`, '2020-07-02 - VENTE - Vendeur - Courbevoie.pdf')]));
  assert.deepEqual(etat(r, 'Courbevoie', 'decompte-notaire'), { type: 'decompte-notaire', etat: 'absent-des-dossiers', ids: [] });
  assert.deepEqual(r.biens.find((/** @type {any} */ b) => b.bien === 'Courbevoie').achat, [ACHAT]);
});

test('Décompte nommé « Compte acquéreur », « État de frais » ou « Relevé de compte notaire »', () => {
  for (const nom of ['2020 - Compte acquéreur.pdf', '2020 - État de frais notaire.pdf', '2020 - Relevé de compte notaire.pdf', '2020 - Décompte acquisition.pdf']) assert.equal(dec({ chemin: ACHAT, nom }), true, nom);
});

test('« Décompte de charges » ou « Décompte individuel » du syndic dans « 5 - Copropriété », « Décompte de remboursement anticipé » du prêt dans le dossier d\'achat, « décompte de régularisation » dans LMNP<aa>', () => {
  const r = R(LP([F('Courbevoie', '5 - Copropriété', '2025 - Décompte individuel syndic achat.pdf'), F('Courbevoie', ACHAT, '2024 - Décompte de remboursement anticipé achat.pdf'), F('Courbevoie', '', '2025 - Décompte de régularisation des charges.pdf')]));
  assert.equal(etat(r, 'Courbevoie', 'decompte-notaire').etat, 'absent-des-dossiers');
  assert.equal(dec({ chemin: ACHAT, nom: '2020 - Décompte de charges achat.pdf' }), false);
});

test('« État des frais » de syndic ou de relance', () => {
  assert.equal(dec({ chemin: ACHAT, nom: '2025 - État des frais de relance.pdf' }), false);
  assert.equal(dec({ chemin: ACHAT, nom: '2025 - État des frais syndic achat.pdf' }), false);
});

test('Un sous-dossier d\'achat d\'un bien en erreur à la liste (OneDrive 429) ou avec un élément non parcouru (trop profond, raccourci)', () => {
  for (const cause of ['erreur', 'non-parcouru']) {
    const r = R(LP([], [{ bien: 'Arles', sous: ACHAT, cause }]));
    assert.equal(etat(r, 'Arles', 'acte').etat, 'non-cherche'); assert.equal(etat(r, 'Arles', 'decompte-notaire').etat, 'non-cherche');
    assert.equal(etat(r, 'Le Havre', 'acte').etat, 'absent-des-dossiers', 'les autres biens inchangés');
  }
});

test('Sous-dossier trop profond dans « 3 - Factures » (hors achat)', () => {
  const r = R(LP([], [{ bien: 'Arles', sous: '3 - Factures', cause: 'non-parcouru' }]));
  assert.equal(etat(r, 'Arles', 'decompte-notaire').etat, 'absent-des-dossiers');
  assert.equal(etat(r, 'Arles', 'acte').etat, 'non-cherche', 'portée « bien » : tous les dossiers du bien comptent');
});

test('Dossier « 4 - Impôts » ou LMNP<aa>/<bien> du bien en erreur ou non parcouru, aucun acte trouvé ailleurs', () => {
  for (const sous of ['4 - Impôts', 'LMNP31']) assert.equal(etat(R(LP([], [{ bien: 'Arles', sous, cause: 'erreur' }])), 'Arles', 'acte').etat, 'non-cherche');
});

test('Sous-dossier d\'achat de config/papiers-achat.json absent de piecesBiens.autres[].sous (jamais parcouru)', () => {
  const cfg = { ...CFG, achat: { ...CFG.achat, Arles: ['9 - Inconnu'] } };
  const r = construireRechercheImmo({ an: AN, lp: LP([F('Arles', ACHAT, '2019 - Acte de vente.pdf')]), config: cfg, autres: AUTRES, biens: BIENS });
  assert.deepEqual(r.biens.find((/** @type {any} */ b) => b.bien === 'Arles').types.map((/** @type {any} */ t) => t.etat), ['non-cherche', 'non-cherche']);
});

test('Fichier au nom sans date en tête (hors motif) dans un dossier d\'achat, par exemple une archive du dossier d\'achat', () => {
  const f = F('Arles', ACHAT, 'Acte de vente signé.pdf');
  assert.equal(LP([f]).horsNom.length, 1);
  assert.equal(etat(R(LP([f])), 'Arles', 'acte').etat, 'trouve');
});

test('Archive .zip du dossier d\'achat, non ouverte, dans un sous-dossier d\'achat (Montévrain)', () => {
  const r = R(LP([F('Montévrain', '5 - Commun studio + F2/1 - Achat et prêt', 'Dossier achat.zip')]));
  const b = r.biens.find((/** @type {any} */ x) => x.bien === 'Montévrain');
  assert.deepEqual(b.incomplets, [{ sous: '5 - Commun studio + F2', cause: 'archive-non-ouverte' }]);
  assert.equal(etat(r, 'Montévrain', 'decompte-notaire').etat, 'non-cherche');
  assert.equal(controlerRechercheImmo(r, CFG), true);
});

test('Bien du plan comptable sans sous-dossier d\'achat dans la configuration', () => {
  const r = R(LP([F('Bien Neuf', ACHAT, '2031 - Acte de vente.pdf')]), [...BIENS, 'Bien Neuf']);
  const b = r.biens.find((/** @type {any} */ x) => x.bien === 'Bien Neuf');
  assert.deepEqual([b.achat, b.types.map((/** @type {any} */ t) => t.etat)], [[], ['non-cherche', 'non-cherche']]);
  assert.equal(controlerRechercheImmo(r, CFG), true);
});

test('Facture, quittance, taxe, état daté ou relevé rangés dans le dossier « acte vente »', () => {
  for (const nom of ['Facture notaire.pdf', 'Quittance.pdf', 'Taxe foncière.pdf', 'État daté.pdf', 'Relevé.pdf']) assert.equal(acte({ chemin: `${ACHAT}/acte vente`, nom }), false, nom);
});

test('Acte nommé « Titre de propriété » ou « Acte authentique »', () => {
  assert.equal(acte({ chemin: ACHAT, nom: 'Titre de propriété.pdf' }), true);
  assert.equal(acte({ chemin: ACHAT, nom: 'Acte authentique.pdf' }), true);
  assert.equal(acte({ chemin: ACHAT, nom: 'Acte notarié de prêt.pdf' }), false);
});

test('Nom de bien écrit avec un accent composé autrement (« Montévrain » en NFD)', () => {
  const f = F('Montévrain'.normalize('NFD'), ACHAT, '2019 - Acte de vente.pdf');
  assert.equal(etat(R(LP([f])), 'Montévrain', 'acte').etat, 'trouve');
});

test('Vrai acte nommé « Acte de vente en l\'état futur d\'achèvement » ou « Acte de vente et annexes »', () => {
  // limite écrite dans la fiche : un mot exclu du nom écarte un vrai acte
  assert.equal(acte({ chemin: ACHAT, nom: 'Acte de vente en l\'état futur d\'achèvement.pdf' }), false);
  assert.equal(acte({ chemin: ACHAT, nom: 'Acte de vente et annexes.pdf' }), false);
});

test('Courrier ou mandat sans mot exclu rangé dans le dossier « acte vente »', () => {
  const a = F('Courbevoie', `${ACHAT}/acte vente`, '2020-07-02 - VENTE - Vendeur.pdf'), c = F('Courbevoie', `${ACHAT}/acte vente`, '2020-06 - Courrier.pdf');
  assert.deepEqual(etat(R(LP([a, c])), 'Courbevoie', 'acte').ids, [a.id, c.id].sort(), 'limite écrite : candidat compté, aucun choisi');
});

test('Fichier d\'achat sans rapport (tableau d\'amortissement du prêt, offre de prêt) dans le dossier « Achat et prêt »', () => {
  for (const nom of ['2025-06-12 - Tableau amortissement prêt.pdf', '2019 - Offre de prêt.pdf']) { const f = { chemin: '5 - Commun studio + F2/1 - Achat et prêt', nom }; assert.equal(acte(f) || dec(f), false, nom); }
});

// ---------- schéma fermé ----------
test('schéma fermé : champ en trop, état inconnu, « absent » sur un dossier incomplet, « trouve » sans identifiant', () => {
  const ok = R(LP([F('Arles', ACHAT, '2019 - Acte de vente.pdf')]));
  assert.equal(controlerRechercheImmo(ok, CFG), true);
  const c = () => JSON.parse(JSON.stringify(ok)), arles = (/** @type {any} */ v) => v.biens.find((/** @type {any} */ b) => b.bien === 'Arles');
  const plus = c(); plus.x = 1; assert.equal(controlerRechercheImmo(plus, CFG), false);
  const inconnu = c(); arles(inconnu).types[0].etat = 'manquant'; assert.equal(controlerRechercheImmo(inconnu, CFG), false);
  const sansId = c(); arles(sansId).types[0].ids = []; assert.equal(controlerRechercheImmo(sansId, CFG), false);
  const absent = c(); arles(absent).incomplets = [{ sous: ACHAT, cause: 'erreur' }]; assert.equal(controlerRechercheImmo(absent, CFG), false, 'absent-des-dossiers sur un sous-dossier d\'achat incomplet');
  const portee = c(); arles(portee).incomplets = [{ sous: '4 - Impôts', cause: 'erreur' }]; arles(portee).types[0] = { type: 'acte', etat: 'absent-des-dossiers', ids: [] }; assert.equal(controlerRechercheImmo(portee, CFG), false, 'portée bien incomplète');
  const cause = c(); arles(cause).incomplets = [{ sous: '4 - Impôts', cause: 'autre' }]; assert.equal(controlerRechercheImmo(cause, CFG), false);
  const mots = c(); mots.mots = 'mots-0'; assert.equal(controlerRechercheImmo(mots, CFG), false);
  const double = c(); double.biens.push(double.biens[0]); assert.equal(controlerRechercheImmo(double, CFG), false);
  // relecture du lot (MOYEN 2) : faux « absent-des-dossiers » forgés
  const forge = c(); arles(forge).achat = ['bidon']; arles(forge).incomplets = [{ sous: ACHAT, cause: 'erreur' }]; arles(forge).types[0] = { type: 'acte', etat: 'non-cherche', ids: [] }; arles(forge).types[1] = { type: 'decompte-notaire', etat: 'absent-des-dossiers', ids: [] }; assert.equal(controlerRechercheImmo(forge, CFG), false, 'achat forgé');
  const inconnu2 = c(); inconnu2.biens.push({ bien: 'Inconnu', achat: [ACHAT], incomplets: [], types: [{ type: 'acte', etat: 'absent-des-dossiers', ids: [] }, { type: 'decompte-notaire', etat: 'absent-des-dossiers', ids: [] }] }); assert.equal(controlerRechercheImmo(inconnu2, CFG), false, 'bien hors configuration');
  const nfd = c(); arles(nfd).incomplets = [{ sous: ACHAT.normalize('NFD'), cause: 'erreur' }]; assert.equal(controlerRechercheImmo(nfd, CFG), false, 'sous-dossier en NFD');
  const deux = c(); deux.biens.push({ ...JSON.parse(JSON.stringify(arles(deux))), bien: 'Montévrain'.normalize('NFD') }); assert.equal(controlerRechercheImmo(deux, CFG), false, 'même bien en NFD');
  const vide = c(); vide.biens = []; assert.equal(controlerRechercheImmo(vide, CFG), false, 'liste vide');
  // cause inconnue venue de la liste : comptée incomplète, jamais ignorée
  assert.equal(etat(R(LP([], [{ bien: 'Arles', sous: ACHAT, cause: 'autre' }])), 'Arles', 'decompte-notaire').etat, 'non-cherche');
});

// ---------- serveur ----------
test('op rechercheimmo : réservée au robot « Classement », écriture relue, réponse sans nom', async () => {
  assert.equal(ACCES_COMPTA.rechercheimmo, ACCES_COMPTA.recherchepapier);
  const s = readFileSync(new URL('../api/compta.js', import.meta.url), 'utf8'), i = s.indexOf("op === 'rechercheimmo'");
  assert.ok(i > 0 && i < s.indexOf("import('./_tri.js')"), 'avant jetonServeur');
  assert.match(s.slice(i, i + 600), /compta-classement\\\.yml@refs/);
  const depot = depotMemoire(), r = R(LP([F('Arles', ACHAT, '2019 - ARL Acte de vente Vendeur.pdf')]));
  const rep = await rangerRechercheImmo({ an: AN, resultat: r }, { depot, porte, maintenant: NOW });
  assert.deepEqual(rep, { ok: true, biens: BIENS.length });
  assert.ok(!/Vendeur|ID-/.test(JSON.stringify(rep)));
  assert.deepEqual(await depot.etatLire(`recherche-immo:${AN}`), { ...r, le: NOW() });
  assert.deepEqual(await rangerRechercheImmo({ an: AN, resultat: { ...r, x: 1 } }, { depot, porte, maintenant: NOW }), { ok: false, code: 'schema' });
  assert.deepEqual(await rangerRechercheImmo({ an: AN, resultat: r, y: 1 }, { depot, porte, maintenant: NOW }), { ok: false, code: 'schema' });
  assert.deepEqual(await rangerRechercheImmo({ an: AN, resultat: r }, { depot, porte: async () => { throw Object.assign(new Error('vieille'), { status: 423 }); }, maintenant: NOW }), { ok: false, code: 'sauvegarde' });
});

// ---------- envoi du robot ----------
test('envoi : 3 essais au plus ; schéma, sauvegarde et refus non réessayés ; réponse illisible = muet', async () => {
  const r = R(LP([])), DEL = { essai: 50, pauses: [1, 1] };
  const f = async (/** @type {any[]} */ rep, v = r) => { let k = 0; const x = await envoyerRechercheImmo({ an: AN, resultat: v, config: CFG, appel: async () => { const y = rep[Math.min(k++, rep.length - 1)]; if (y instanceof Error) throw y; return y; }, delais: DEL }); return [x, k]; };
  const ok = { ok: true, biens: r.biens.length };
  assert.deepEqual(await f([ok]), [{ ok: true, code: null }, 1]);
  assert.deepEqual(await f([new Error('fetch failed'), { ok: false, erreur: '402' }, ok]), [{ ok: true, code: null }, 3]);
  assert.deepEqual(await f([{ ok: true, biens: 0 }]), [{ ok: false, code: 'muet' }, 3]);
  for (const code of ['schema', 'sauvegarde', 'refuse']) assert.deepEqual(await f([{ ok: false, code }]), [{ ok: false, code }, 1]);
  assert.deepEqual(await f([ok], { ...r, x: 1 }), [{ ok: false, code: 'schema' }, 0]);
});

test('Liste des pièces des biens indisponible pour tout le passage', async () => {
  const { etapeRechercheImmo } = await import('../compta/preuves/recherche-immo.js');
  const journal = /** @type {string[]} */ ([]), ops = /** @type {string[]} */ ([]);
  const r = await etapeRechercheImmo({ an: AN, lp: { ok: false, erreur: 'panne' }, appel: async (/** @type {string} */ q) => { ops.push(q); return { ok: true }; }, log: (l) => journal.push(l) });
  assert.equal(r, null); assert.deepEqual(ops, []);
});

test('Noms de fichiers d\'achat portant des noms de vendeurs', async () => {
  const { etapeRechercheImmo } = await import('../compta/preuves/recherche-immo.js');
  const depot = depotMemoire(), journal = /** @type {string[]} */ ([]);
  const lp = LP([F('Arles', ACHAT, '2019 - ARL Acte de vente Dupontvendeur.pdf'), F('Courbevoie', `${ACHAT}/acte vente`, '2020 - VENTE - Durandvendeur.pdf')]);
  const appel = async (/** @type {string} */ q, /** @type {any} */ corps) => (q === 'op=rechercheimmo' ? JSON.parse(JSON.stringify(await rangerRechercheImmo(corps, { depot, porte, maintenant: NOW }))) : { ok: false });
  const r = await etapeRechercheImmo({ an: AN, lp, appel, log: (l) => journal.push(l), delais: { essai: 50, pauses: [1, 1] } });
  assert.deepEqual(r, { ok: true, code: null });
  assert.ok(journal.length > 0 && !journal.some((l) => /vendeur|ID-|acte vente|Achat, prêt/i.test(l)), journal.join('\n'));
  assert.ok(!/vendeur|2019 - ARL/i.test(JSON.stringify(await depot.etatLire(`recherche-immo:${AN}`))), 'aucun nom de fichier en base : identifiants seulement');
});

// ---------- liste des pièces des biens (faux OneDrive) ----------
test('liste : chemin relatif des fichiers « autres », dossiers incomplets par bien et par sous-dossier, anciens champs inchangés', async () => {
  const { listerPiecesBiens } = await import('../api/_compta_intermediaires.js');
  const avant = globalThis.fetch;
  const arles = AUTRES.find((/** @type {any} */ o) => o.bien === 'Arles').chemin;
  globalThis.fetch = /** @type {any} */ (async (/** @type {any} */ url) => {
    const u = decodeURIComponent(String(url));
    const rep = (/** @type {any[]} */ value) => ({ ok: true, status: 200, json: async () => ({ value }) });
    if (u.includes('/LMNP32/')) return { ok: false, status: 404, json: async () => ({}) };
    if (u.includes(`${arles}/${ACHAT}/acte vente:`)) return rep([{ name: '2020-07-02 - VENTE - X.pdf', id: 'A2', file: {} }]);
    if (u.includes(`${arles}/${ACHAT}:`)) return rep([{ name: `archive-${'a'.repeat(64)}.pdf`, id: 'C1', file: {} }, { name: '2019 - Acte de vente.pdf', id: 'A1', file: {} }, { name: 'acte vente', id: 'F1', folder: {} }, { name: 'Dossier.zip', id: 'Z1', file: {} }]);
    if (u.includes(`${arles}/3 - Factures:`)) return rep([{ name: 'a', id: 'F2', folder: {} }]);
    if (u.includes(`${arles}/3 - Factures/a:`)) return rep([{ name: 'b', id: 'F3', folder: {} }]);
    if (u.includes(`${arles}/3 - Factures/a/b:`)) return rep([{ name: 'trop profond', id: 'F4', folder: {} }]);
    if (u.includes(`${arles}/4 - Impôts:`)) return { ok: false, status: 429, json: async () => ({}) };
    if (u.includes('/LMNP31/Le Havre:')) return rep([{ name: '2031-03 - Facture.pdf', id: 'L1', file: {} }]);
    return rep([]);
  });
  try {
    const r = await listerPiecesBiens('j', AN);
    const p = (/** @type {string} */ i) => [...r.pieces, ...r.horsNom].find((x) => x.id === i);
    assert.equal(p('C1'), undefined, 'copie d\'archive jamais listée');
    assert.deepEqual([p('A1')?.chemin, p('A2')?.chemin, p('Z1')?.chemin, p('L1')?.chemin], [ACHAT, `${ACHAT}/acte vente`, ACHAT, '']);
    assert.deepEqual(r.sousIncomplets, [{ bien: 'Arles', sous: '3 - Factures', cause: 'non-parcouru' }, { bien: 'Arles', sous: '4 - Impôts', cause: 'erreur' }]);
    // anciens champs : mêmes valeurs qu'avant le lot, le champ chemin mis à part
    const sans = (/** @type {any[]} */ l) => l.map(({ chemin, ...x }) => x);
    assert.deepEqual(sans(r.pieces).find((x) => x.id === 'A1'), { dossier: 'Arles', nom: '2019 - Acte de vente.pdf', id: 'A1' });
    assert.deepEqual(sans(r.horsNom).find((x) => x.id === 'Z1'), { dossier: 'Arles', nom: 'Dossier.zip', id: 'Z1' });
    assert.deepEqual([r.pieces.length, r.horsNom.length, r.horsMotif, r.dossiersEnErreur, r.dossiersNonLus], [3, 1, 1, 1, 1]);
    // et la recherche qui la lit : un saute() dans « 3 - Factures » ne marque pas le sous-dossier d'achat
    const x = R(r);
    assert.deepEqual(etat(x, 'Arles', 'acte'), { type: 'acte', etat: 'trouve', ids: ['A1', 'A2'] });
    assert.deepEqual(x.biens.find((/** @type {any} */ b) => b.bien === 'Arles').incomplets.map((/** @type {any} */ i) => i.cause), ['non-parcouru', 'erreur', 'archive-non-ouverte']);
    assert.equal(etat(x, 'Arles', 'decompte-notaire').etat, 'non-cherche', 'archive non ouverte dans le dossier d\'achat');
    assert.equal(etat(x, 'Le Havre', 'decompte-notaire').etat, 'absent-des-dossiers');
  } finally { globalThis.fetch = avant; }
});

test('Copie « archive-<empreinte> » d\'un acte, écartée par la liste', async () => {
  const { estCopieArchive } = await import('../api/_archive_nom.js');
  assert.equal(estCopieArchive(`archive-${'a'.repeat(64)}.pdf`), true);
  // dans le faux OneDrive de l'essai de la liste, la copie C1 est rangée à côté de l'acte A1 : elle n'est jamais rendue
  assert.match(readFileSync(new URL(import.meta.url), 'utf8'), /id: 'C1'/);
});

test('robot : la recherche part de classement.mjs après l\'étape des pièces, sous garde ; noms des dossiers LMNP = biens du plan', () => {
  const s = readFileSync(new URL('../compta/preuves/classement.mjs', import.meta.url), 'utf8');
  const i = s.indexOf('etapeRechercheImmo({'), e = s.indexOf('await etapePieces(');
  assert.ok(e > 0 && i > e, 'après la liste des pièces');
  assert.match(s.slice(i - 20, i), /try \{ await $/, 'une erreur ne change aucun jugement');
  const d = new Set(INTER.piecesBiens.dossiers.map((/** @type {string} */ x) => x.normalize('NFC')));
  for (const b of BIENS) assert.ok(d.has(b.normalize('NFC')), `dossier LMNP<aa> du bien ${b}`);
});
