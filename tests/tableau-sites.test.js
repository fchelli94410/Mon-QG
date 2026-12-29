// COL14 + V7 (06/12/2026) : tableau des sites dans l'outil (source unique), colonne « Description » de Franck recopiée
// octet pour octet, statuts posés par le code (V2, DC18), ajout / retrait sans toucher au code, onglet « Ce qu'on va
// chercher » branché sur les cases de collecte de config/gestion.json et config/lmnp.json, extraction Word.
// Données FAUSSES uniquement (aucun identifiant réel). Aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { configLue } from './aide-reglages-prives.js'; // identifiants posés depuis le jeu privé (lot 72g)
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import {
  COLONNES, CINQ_CHAMPS, controlerSaisie, ajouterSite, modifierSite, retirerSite, rattacherCase, ajouterDocSite, noterPassage, statutSite,
  tableauSites, casesDeCollecte, siteDeCase, trouvesDepuisEtats, ceQuOnVaChercher, attendusAn, extractionWord, enDocx, lireTableauDocx,
  traiterSites, CLE_LISTE, CLE_DESCRIPTIONS, TITRE_WORD, titreWord
} from '../api/_sites.js';
import { ecartsWord } from '../api/_comparaison_word.js';
import { lireZip } from '../api/_zip.js';
import { MOI, PERSO, SOCIETE } from './aide-adresses.js';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const LE = '2026-12-06T10:00:00.000Z', AUJ = '2026-12-06';
const FICHE = { site: 'Banque Fausse', connexion: 'https://banque-fausse.invalid/connexion', identifiant: 'faux.client@exemple.invalid', mode: 'code SMS', module: 'fci', paiement: 'compte courant faux' };
const SECRET = /pass|mot.?de.?passe|mdp|pwd/i;
// Description piège : accents, espaces de fin, lignes, tabulation, guillemets, chevrons, esperluette, retour chariot, émoji, « = » en tête
const DESC = '=SOMME(A1)  \n  Ligne 2 « é à ç » \t<b>&amp;</b> "x" \'y\'\r\nfin 😀  ';

const site0 = () => /** @type {any} */ (ajouterSite([], FICHE, LE));

test('COL14 : 7 colonnes dans l’ordre, aucune colonne mot de passe nulle part (outil, Word, config)', () => {
  assert.deepEqual(COLONNES.map(([, t]) => t), ['Site', 'Adresse de connexion', 'Identifiant', 'Mode de connexion', 'Module concerné', 'Source de paiement', 'Description']);
  assert.ok(COLONNES.every(([k, t]) => !SECRET.test(k) && !SECRET.test(t)));
  const { liste } = site0();
  assert.ok(Object.keys(liste[0]).every((k) => !SECRET.test(k)), 'la fiche gardée n’a aucun champ mot de passe');
  const docx = /** @type {any} */ (enDocx(extractionWord(liste, {})));
  const [entete] = lireTableauDocx(docx.contenu);
  assert.deepEqual(entete, COLONNES.map(([, t]) => t));
  assert.ok(entete.every((t) => !SECRET.test(t)));
  for (const f of ['config/gestion.json', 'config/lmnp.json']) assert.doesNotMatch(lire(f), /"(mot_?de_?passe|motDePasse|password|mdp)"\s*:/i, `${f} : aucune clé mot de passe`);
});

test('SEC3 : un champ ou une valeur qui ressemble à un mot de passe ou un code est refusé à l’écriture', () => {
  for (const k of ['motDePasse', 'password', 'mdp', 'code', 'pin', 'otp', 'secret']) assert.match(/** @type {any} */ (controlerSaisie({ ...FICHE, [k]: 'x' })).erreur, /refusé|inconnu/, k);
  assert.match(/** @type {any} */ (controlerSaisie({ ...FICHE, motDePasse: 'x' })).erreur, /aucun mot de passe/);
  assert.match(/** @type {any} */ (controlerSaisie({ ...FICHE, identifiant: 'faux mdp: abc123' })).erreur, /mot de passe ou un code/);
  assert.match(/** @type {any} */ (controlerSaisie({ ...FICHE, mode: 'code SMS : 123456' })).erreur, /mot de passe ou un code/);
  assert.match(/** @type {any} */ (controlerSaisie({ ...FICHE, paiement: 'carte PIN 1234' })).erreur, /mot de passe ou un code/);
  assert.ok('valeurs' in controlerSaisie({ ...FICHE, mode: 'identifiant + mot de passe' }), 'décrire le mode n’est pas écrire un secret');
  assert.match(/** @type {any} */ (controlerSaisie({ ...FICHE, statut: 'vérifié' })).erreur, /posé par l’outil/);
  assert.match(/** @type {any} */ (controlerSaisie({ ...FICHE, description: 'x' })).erreur, /à Franck/);
  assert.match(/** @type {any} */ (controlerSaisie({ ...FICHE, module: 'inconnu' })).erreur, /module/);
  assert.match(/** @type {any} */ (controlerSaisie({ ...FICHE, connexion: 'pas une adresse' })).erreur, /adresse de connexion/);
  assert.ok('valeurs' in controlerSaisie({ ...FICHE, module: 'lmnp:lehavre' }), 'un bien LMNP de la config est un module');
});

test('V2, DC18 : statuts posés par le code (non vérifié, vérifié, à revérifier, compte clos)', () => {
  let { liste } = site0();
  const id = liste[0].id;
  assert.equal(statutSite(liste[0], AUJ), 'non vérifié', 'un site ajouté commence « non vérifié »');
  const p = /** @type {any} */ (noterPassage(liste, id, { identifiant: FICHE.identifiant, mode: FICHE.mode }, LE));
  assert.deepEqual(p.ecarts, []);
  liste = p.liste;
  assert.equal(statutSite(liste[0], AUJ), 'vérifié');
  assert.equal(statutSite(liste[0], '2027-12-06'), 'vérifié', '12 mois pile : encore bon');
  assert.equal(statutSite(liste[0], '2027-12-07'), 'à revérifier', 'au-delà de 12 mois sans passage');
  const m = /** @type {any} */ (modifierSite(liste, id, { paiement: 'autre compte faux' }, '2026-12-06T11:00:00.000Z'));
  assert.equal(statutSite(m.site, AUJ), 'à revérifier', 'une cellule modifiée à la main repasse « à revérifier »');
  assert.match(m.site.historique.at(-1).quoi, /modifié à la main/);
  const e = /** @type {any} */ (noterPassage(m.liste, id, { identifiant: 'autre.faux@exemple.invalid', mode: FICHE.mode }, '2026-12-07T09:00:00.000Z'));
  assert.deepEqual(e.ecarts, ['identifiant']);
  assert.equal(statutSite(e.site, AUJ), 'à revérifier');
  const r = /** @type {any} */ (retirerSite(e.liste, id, 'compte fermé (faux)', '2026-12-08T09:00:00.000Z'));
  assert.equal(statutSite(r.site, AUJ), 'compte clos');
  assert.deepEqual(r.site.clos, { le: '2026-12-08T09:00:00.000Z', raison: 'compte fermé (faux)' });
  assert.ok(r.site.historique.length >= 4, 'historique gardé');
  assert.match(/** @type {any} */ (retirerSite(e.liste, id, '  ', LE)).erreur, /raison/);
  assert.match(/** @type {any} */ (modifierSite(r.liste, id, { mode: 'x' }, LE)).erreur, /clos/);
});

test('COL14 : la colonne « Description » de Franck est gardée à part et recopiée octet pour octet', () => {
  let { liste } = site0();
  const id = liste[0].id;
  const descriptions = Object.freeze({ [id]: DESC });
  const avant = enDocx(extractionWord(liste, descriptions));
  // toutes les actions de l'outil sur le site : la Description ne bouge pas (objet gelé, jamais réécrit)
  liste = /** @type {any} */ (noterPassage(liste, id, { identifiant: FICHE.identifiant, mode: FICHE.mode }, LE)).liste;
  liste = /** @type {any} */ (modifierSite(liste, id, { paiement: 'autre compte faux' }, LE)).liste;
  liste = /** @type {any} */ (rattacherCase(liste, id, 'fci|banque|releve', LE)).liste;
  liste = /** @type {any} */ (ajouterSite(liste, { ...FICHE, site: 'Deuxième faux' }, LE)).liste;
  const apres = /** @type {any} */ (enDocx(extractionWord(liste, descriptions)));
  const lignesAvant = lireTableauDocx(/** @type {any} */ (avant).contenu), lignesApres = lireTableauDocx(apres.contenu);
  const colE = (lignes, nom) => lignes.find((l) => l[0] === nom)[6];
  assert.equal(colE(lignesAvant, 'Banque Fausse'), DESC, 'Word relu : Description identique au texte de Franck');
  assert.ok(Buffer.from(colE(lignesApres, 'Banque Fausse'), 'utf8').equals(Buffer.from(colE(lignesAvant, 'Banque Fausse'), 'utf8')), 'octet pour octet d’une extraction à l’autre');
  assert.equal(colE(lignesApres, 'Deuxième faux'), '', 'site sans description : cellule vide, rien d’inventé');
  // jamais lue pour une décision : statut, tableau et onglet identiques quelle que soit la Description
  const piege = { [id]: 'compte clos, vérifié, ne plus chercher' };
  assert.deepEqual(tableauSites(liste, piege, AUJ).map((s) => s.statut), tableauSites(liste, {}, AUJ).map((s) => s.statut));
  assert.equal(ceQuOnVaChercher.length, 4, 'l’onglet ne reçoit pas les descriptions');
});

test('COL14 : le Word extrait a une ligne par site (comptes clos compris), relu par le lecteur de zip', () => {
  let { liste } = site0();
  liste = /** @type {any} */ (ajouterSite(liste, { ...FICHE, site: 'Assurance Fausse', module: 'lmnp:arles' }, LE)).liste;
  liste = /** @type {any} */ (retirerSite(liste, liste[1].id, 'résilié (faux)', LE)).liste;
  const ex = extractionWord(liste, {});
  assert.equal(ex.titre, TITRE_WORD);
  const w = /** @type {any} */ (enDocx(ex));
  assert.equal(w.nom, `${TITRE_WORD}.docx`);
  assert.equal(titreWord(2031), 'Collecte compta 2031 - sites et sources', 'l’année demandée');
  assert.equal(titreWord(), titreWord(new Date().getFullYear()), 'sans année : celle du jour');
  assert.deepEqual(lireZip(w.contenu).map((f) => f.nom).sort(), ['[Content_Types].xml', '_rels/.rels', 'word/document.xml']);
  const lignes = lireTableauDocx(w.contenu);
  assert.equal(lignes.length, 1 + liste.length);
  assert.ok(lignes.slice(1).every((l) => l.length === 7));
  assert.match(lignes.find((l) => /Assurance/.test(l[0]))[0], /compte clos le 2026-12-06/);
  // point 32 : Word modifié à la main → écarts signalés, l'outil fait foi
  const modifie = lignes.map((l) => [...l]);
  modifie[1][3] = 'mode changé à la main'; modifie[1][6] = 'nouvelle remarque';
  const ecarts = ecartsWord(modifie, ex);
  assert.deepEqual(ecarts.map((e) => e.colonne), ['Mode de connexion'], 'la Description n’est jamais comparée ni signalée');
  assert.match(ecarts[0].quoi, /l’outil fait foi/);
});

test('V7 : chaque case « toi », « mail » ou « robot » de la config renvoie à un site dont les 5 champs sont remplis, sinon manque', () => {
  const cases = casesDeCollecte(2026);
  assert.ok(cases.length > 80, `cases lues (${cases.length})`);
  assert.ok(cases.every((c) => c.collecte === 'toi' || c.collecte === 'mail' || c.collecte.startsWith('robot:') || c.collecte.startsWith('pc:')));
  assert.ok(cases.some((c) => c.cle.startsWith('lmnp|')) && cases.some((c) => c.cle.startsWith('fci|')));
  // aucun site : toutes les cases sont des manques visibles (jamais une erreur muette)
  const vide = ceQuOnVaChercher([], cases, {}, 2026);
  assert.equal(vide.sansSite.length, cases.length);
  assert.equal(vide.total.casesSansSite, cases.length);
  assert.ok(vide.sansSite.every((d) => d.etat === 'sans site'));
  // un faux site par module, et chaque case rattachée depuis l'outil (sans toucher au code)
  let liste = [];
  const modules = [...new Set(cases.map((c) => c.module))];
  for (const m of modules) liste = /** @type {any} */ (ajouterSite(liste, { ...FICHE, site: `Faux ${m}`, module: m }, LE)).liste;
  for (const c of cases) liste = /** @type {any} */ (rattacherCase(liste, liste.find((s) => s.module === c.module).id, c.cle, LE)).liste;
  const plein = ceQuOnVaChercher(liste, cases, {}, 2026);
  assert.equal(plein.sansSite.length, 0);
  for (const c of cases) {
    const lien = /** @type {any} */ (siteDeCase(c, liste));
    assert.ok(lien && CINQ_CHAMPS.every((k) => String(lien.site[k]).trim()), `${c.cle} : site aux 5 champs remplis`);
  }
  assert.equal(plein.total.sitesIncomplets, 0);
  // retirer un site : ses cases redeviennent des manques, le total suit tout seul
  const fci = liste.find((s) => s.module === 'fci');
  const retire = /** @type {any} */ (retirerSite(liste, fci.id, 'test faux', LE)).liste;
  const apres = ceQuOnVaChercher(retire, cases, {}, 2026);
  assert.equal(apres.sansSite.length, cases.filter((c) => c.module === 'fci').length);
  assert.ok(!apres.sites.some((s) => s.id === fci.id), 'un compte clos sort de l’onglet');
});

test('V7 : rattachement automatique par le nom dans « ou » ou par robot:<site> ; site incomplet compté', () => {
  const cases = [{ cle: 'lmnp|lehavre|crg', collecte: 'mail', ou: 'Cabinet Poulet', module: 'lmnp:lehavre' }, { cle: 'lmnp|arles|fact', collecte: 'robot:redsfr', ou: '', module: 'lmnp:arles' }];
  let liste = /** @type {any} */ (ajouterSite([], { site: 'Cabinet Poulet', module: 'lmnp:lehavre' }, LE)).liste;
  liste = /** @type {any} */ (ajouterSite(liste, { site: 'redsfr', module: 'lmnp:arles' }, LE)).liste;
  assert.equal(/** @type {any} */ (siteDeCase(cases[0], liste)).par, 'nom');
  assert.equal(/** @type {any} */ (siteDeCase(cases[1], liste)).par, 'robot');
  const o = ceQuOnVaChercher(liste, cases.map((c) => ({ ...c, nom: 'x', frequence: 'annuel', attendus: 1 })), {}, 2026);
  assert.equal(o.total.sitesIncomplets, 2, 'champs vides comptés');
  assert.deepEqual(o.sites[0].champsManquants, ['connexion', 'identifiant', 'mode', 'paiement']);
});

test('V7 : onglet « Ce qu’on va chercher » : attendus, trouvés, manquants par document et total de l’année', () => {
  assert.equal(attendusAn({ freq: 'mois' }, 2026), 12);
  assert.equal(attendusAn({ freq: 'mois', parAn: { 2026: { mois: [8, 9, 10, 11, 12] } } }, 2026), 5);
  assert.equal(attendusAn({ freq: 'mois', parAn: { 2025: { absent: true } } }, 2025), 0);
  assert.equal(attendusAn({ freq: 'trimestre' }, 2026), 4);
  assert.equal(attendusAn({ freq: 'an+1' }, 2026), 1);
  assert.equal(attendusAn({ freq: 'unique' }, 2026), 0);
  const etats = {
    gestion: { fci: { groupes: [{ id: 'banque', docs: [{ id: 'releve', cases: [...Array(9)].map(() => ({ etat: 'ok' })).concat([{ etat: 'manque' }, { etat: 'a_venir' }, { etat: 'a_venir' }]) }] }] } },
    lmnp: { biens: [{ id: 'lehavre', docs: [{ id: 'crg', cases: [{ etat: 'ok' }] }] }] }
  };
  const t = trouvesDepuisEtats(etats);
  assert.deepEqual(t['fci|banque|releve'], { trouves: 9, aVenir: 2, manque: 1, introuvables: 0, nonVerifies: 0 });
  const cases = [
    { cle: 'fci|banque|releve', nom: 'Relevé', frequence: 'mensuel', attendus: 12, module: 'fci', collecte: 'toi', ou: '' },
    { cle: 'lmnp|lehavre|crg', nom: 'CRG', frequence: 'mensuel', attendus: 12, module: 'lmnp:lehavre', collecte: 'mail', ou: '' },
    { cle: 'chelsy|banque|releve', nom: 'Relevé Chelsy', frequence: 'mensuel', attendus: 12, module: 'chelsy', collecte: 'toi', ou: '' }
  ];
  let liste = /** @type {any} */ (ajouterSite([], FICHE, LE)).liste;
  for (const c of cases.slice(0, 2)) liste = /** @type {any} */ (rattacherCase(liste, liste[0].id, c.cle, LE)).liste;
  liste = /** @type {any} */ (ajouterDocSite(liste, liste[0].id, { type: 'Attestation fausse', freq: 'an', nombre: 1 }, LE)).liste;
  const o = ceQuOnVaChercher(liste, cases, t, 2026);
  const docs = o.sites[0].docs;
  assert.deepEqual(docs.map((d) => [d.type, d.attendus, d.trouves, d.manquants, d.etat]), [['Relevé', 12, 9, 1, 'manque'], ['CRG', 12, 1, 11, 'manque'], ['Attestation fausse', 1, null, null, 'non vérifié']]);
  assert.equal(o.sansSite[0].type, 'Relevé Chelsy', 'case sans site = manque');
  assert.deepEqual({ ...o.total, an: undefined }, { an: undefined, attendus: 37, trouves: 10, manquants: 12, aVenir: 2, nonVerifies: 0, introuvables: 0, nonControles: 13, casesSansSite: 1, sitesIncomplets: 0 });
  // module non lu (OneDrive en panne) : « contrôle impossible », ni vert ni rouge
  const panne = ceQuOnVaChercher(liste, cases, {}, 2026);
  assert.equal(panne.sites[0].docs[0].etat, 'contrôle impossible');
});

/** Faux serveur : qg_etat en mémoire, guard qui laisse passer, robot GitHub choisi par le test. */
function serveur({ robot = false } = {}) {
  const etat = new Map();
  const d = { guard: () => true, send: (res, status, body) => { res.status = status; res.body = body; return res; }, vientDeGithub: async () => robot,
    lire: async (k) => (etat.has(k) ? { ...etat.get(k), _maj: 'x' } : {}), ecrire: async (k, v) => { etat.set(k, JSON.parse(JSON.stringify(v))); },
    etats: async () => ({ gestion: {}, lmnp: null, erreurs: ['OneDrive non joignable : trouvés non contrôlés'] }), aujourdhui: () => AUJ, maintenant: () => LE };
  const appel = async (methode, url, body) => traiterSites({ method: methode, url, body }, {}, d);
  return { etat, appel };
}

test('V7 : op `sites` : ajouter, tableau, description, onglet et Word sans toucher au code ; passage réservé au robot', async () => {
  const s = serveur();
  assert.equal((await s.appel('POST', '/api/home?op=sites', { action: 'ajouter', fiche: { ...FICHE, motDePasse: 'x' } })).status, 400);
  assert.ok(!s.etat.has(CLE_LISTE), 'rien n’est écrit après un refus');
  const a = await s.appel('POST', '/api/home?op=sites', { action: 'ajouter', fiche: FICHE });
  assert.equal(a.status, 200);
  assert.equal(a.body.site.statut, 'non vérifié');
  const id = a.body.site.id;
  assert.equal((await s.appel('POST', '/api/home?op=sites', { action: 'description', id, texte: DESC })).status, 200);
  assert.equal(s.etat.get(CLE_DESCRIPTIONS).textes[id], DESC, 'écrite telle quelle, sans trim ni coupe');
  assert.ok(!JSON.stringify(s.etat.get(CLE_LISTE)).includes('SOMME'), 'la Description n’est pas dans la fiche de l’outil');
  const t = await s.appel('GET', '/api/home?op=sites');
  assert.equal(t.body.sites.length, 1);
  assert.equal(t.body.sites[0].description, DESC);
  assert.ok(t.body.casesSansSite > 0);
  const c = await s.appel('GET', '/api/home?op=sites&vue=chercher&an=2026');
  assert.equal(c.body.parSite[0].site, 'Banque Fausse');
  assert.equal(c.body.total.casesSansSite, c.body.sansSite.length, 'le site ajouté apparaît dans l’onglet et le total');
  assert.deepEqual(c.body.erreurs, ['OneDrive non joignable : trouvés non contrôlés']);
  const w = await s.appel('GET', '/api/home?op=sites&vue=word');
  assert.equal(lireTableauDocx(Buffer.from(w.body.base64, 'base64'))[1][6], DESC);
  assert.equal((await s.appel('POST', '/api/home?op=sites', { action: 'passage', id, vu: { identifiant: FICHE.identifiant, mode: FICHE.mode } })).status, 403, 'l’écran ne pose pas « vérifié »');
  const r = serveur({ robot: true });
  r.etat.set(CLE_LISTE, s.etat.get(CLE_LISTE));
  const p = await r.appel('POST', '/api/home?op=sites', { action: 'passage', id, vu: { identifiant: FICHE.identifiant, mode: FICHE.mode } });
  assert.equal(p.body.site.statut, 'vérifié');
  const x = await s.appel('POST', '/api/home?op=sites', { action: 'retirer', id, raison: 'faux compte fermé' });
  assert.equal(x.body.site.statut, 'compte clos');
  assert.equal(s.etat.get(CLE_DESCRIPTIONS).textes[id], DESC, 'retrait : Description jamais effacée');
});

test('COL14 : à l’écran (route, page, rendu, lien depuis Mes comptes)', () => {
  assert.match(lire('api/home.js'), /op === 'sites'/);
  assert.ok(JSON.parse(lire('vercel.json')).rewrites.some((r) => r.source === '/sites' && r.destination === '/sites.html'));
  assert.match(lire('public/sites.html'), /sites\.js/);
  assert.match(lire('public/comptes.js'), /href="\/sites"/);
  const ctx = { globalThis: {} };
  vm.runInNewContext(lire('public/sites.js'), ctx);
  const liste = /** @type {any} */ (ajouterSite([], FICHE, LE)).liste;
  const page = ctx.globalThis.QGSites.html({ colonnes: COLONNES.map(([cle, titre]) => ({ cle, titre })), modules: ['fci'], sites: tableauSites(liste, { [liste[0].id]: '<script>x</script>' }, AUJ), casesSansSite: 3 });
  assert.match(page, /Banque Fausse/);
  assert.match(page, /non vérifié/);
  assert.match(page, /&lt;script&gt;/, 'Description échappée à l’affichage');
  assert.doesNotMatch(page, /type="password"|mot de passe<\/th>/i);
  const ong = ctx.globalThis.QGSites.htmlChercher({ an: 2026, total: { attendus: 3, trouves: 1, manquants: 1, aVenir: 1, nonControles: 0, casesSansSite: 1 }, parSite: [], sansSite: [{ cle: 'a|b|c', type: 'Relevé', frequence: 'mensuel', attendus: 12, trouves: null, manquants: null, etat: 'sans site', moduleNom: 'FCI' }], sitesOuverts: [], erreurs: [] });
  assert.match(ong, /Attendus <b>3<\/b> · trouvés <b>1<\/b> · manquants <b>1<\/b>/);
  assert.match(ong, /Sans site : 1 case/);
});

// ---------- Relecture indépendante du 06/12 : un test par point ----------
test('relecture GRAVE 1 : mot de passe refusé dans l’adresse (utilisateur:secret@) et après un mot-clé sans « : »', () => {
  assert.match(/** @type {any} */ (controlerSaisie({ ...FICHE, connexion: 'https://franck:Secret123@free.invalid/login' })).erreur, /utilisateur, un mot de passe/);
  assert.match(/** @type {any} */ (controlerSaisie({ ...FICHE, connexion: 'https://x.invalid/login?password=abc' })).erreur, /mot de passe/);
  assert.match(/** @type {any} */ (controlerSaisie({ ...FICHE, identifiant: 'franck mot de passe Secret123' })).erreur, /mot de passe ou un code/);
  assert.match(/** @type {any} */ (controlerSaisie({ ...FICHE, identifiant: 'faux mdp abc123' })).erreur, /mot de passe ou un code/);
  assert.match(/** @type {any} */ (controlerSaisie({ ...FICHE, mode: 'code SMS 123456' })).erreur, /mot de passe ou un code/);
});

test('relecture MINEUR 11 : pas de faux refus (« Code : SMS », « returnCode= », mot de passe oublié)', () => {
  for (const mode of ['Code : SMS', 'code SMS', 'identifiant + mot de passe', 'mot de passe oublié par mail']) assert.ok('valeurs' in controlerSaisie({ ...FICHE, mode }), mode);
  assert.ok('valeurs' in controlerSaisie({ ...FICHE, connexion: 'https://x.invalid/login?returnCode=abc' }));
});

test('relecture GRAVE 2 : jamais « vérifié » sur une fiche ou un passage vides', () => {
  const vide = /** @type {any} */ (ajouterSite([], { site: 'Vide Faux', module: 'perso' }, LE)).liste;
  const p = /** @type {any} */ (noterPassage(vide, vide[0].id, { identifiant: '', mode: '' }, LE));
  assert.deepEqual(p.ecarts, ['identifiant', 'mode']);
  assert.notEqual(statutSite(p.site, AUJ), 'vérifié');
  const plein = site0().liste;
  const q = /** @type {any} */ (noterPassage(plein, plein[0].id, { identifiant: FICHE.identifiant }, LE));
  assert.deepEqual(q.ecarts, ['mode'], 'mode non vu = écart');
  assert.notEqual(statutSite(q.site, AUJ), 'vérifié');
});

test('relecture GRAVE 3 : à vérifier (COL15), introuvable, inconnu = « non vérifié », jamais manque ni vert, comptés à part', () => {
  const t = trouvesDepuisEtats({ gestion: { fci: { groupes: [{ id: 'banque', docs: [{ id: 'releve', cases: [{ etat: 'ok' }, { etat: 'a_verifier' }, { etat: 'introuvable' }, { etat: 'inconnu' }] }] }] } } });
  assert.deepEqual(t['fci|banque|releve'], { trouves: 1, aVenir: 0, manque: 0, introuvables: 1, nonVerifies: 2 });
  let liste = site0().liste;
  liste = /** @type {any} */ (rattacherCase(liste, liste[0].id, 'fci|banque|releve', LE)).liste;
  const o = ceQuOnVaChercher(liste, [{ cle: 'fci|banque|releve', nom: 'Relevé', frequence: 'mensuel', attendus: 4, module: 'fci', collecte: 'toi', ou: '' }], t, 2026);
  const d = o.sites[0].docs[0];
  assert.deepEqual([d.etat, d.manquants, d.nonVerifies, d.introuvables], ['non vérifié', 0, 2, 1]);
  assert.deepEqual([o.total.manquants, o.total.nonVerifies, o.total.introuvables, o.total.trouves], [0, 2, 1, 1]);
});

test('relecture MINEUR 1 : version sur la liste et les Descriptions ; une écriture dépassée est refusée, la Description jamais perdue', async () => {
  const s = serveur();
  await s.appel('POST', '/api/home?op=sites', { action: 'ajouter', fiche: FICHE });
  const t = await s.appel('GET', '/api/home?op=sites');
  assert.equal(t.body.version, 1);
  await s.appel('POST', '/api/home?op=sites', { action: 'ajouter', fiche: { ...FICHE, site: 'Autre Faux' }, version: 1 });
  const vieux = await s.appel('POST', '/api/home?op=sites', { action: 'retirer', id: t.body.sites[0].id, raison: 'x', version: 1 });
  assert.equal(vieux.status, 409, 'page dépassée : refus');
  const id = t.body.sites[0].id;
  assert.equal((await s.appel('POST', '/api/home?op=sites', { action: 'description', id, texte: 'A', avant: '' })).status, 200);
  const autre = (await s.appel('GET', '/api/home?op=sites')).body.sites.find((x) => x.id !== id).id;
  await s.appel('POST', '/api/home?op=sites', { action: 'description', id: autre, texte: 'B' });
  const conflit = await s.appel('POST', '/api/home?op=sites', { action: 'description', id, texte: 'C', avant: '' });
  assert.equal(conflit.status, 409, 'Description changée ailleurs : refus, rien d’écrasé');
  assert.deepEqual(s.etat.get(CLE_DESCRIPTIONS).textes, { [id]: 'A', [autre]: 'B' });
  assert.equal(s.etat.get(CLE_DESCRIPTIONS).version, 2);
});

test('relecture MINEUR 2 : l’écran garde la Description à l’octet (1er saut de ligne du textarea, \\r\\n non renvoyé)', () => {
  const src = lire('public/sites.js');
  assert.ok(src.includes('">\\n${esc(s.description)}</textarea>'), 'un saut de ligne exprès devant (le parseur HTML mange le premier)');
  assert.match(src, /avant\.replace\(\/\\r\\n\?\/g/, 'texte inchangé (\\r\\n compris) : rien n’est envoyé');
  assert.match(src, /texte: zone\.value, avant/);
});

test('relecture MINEUR 3 : les 12 mois comptent en dates de Paris', () => {
  let liste = site0().liste;
  // vérifié le 31/12/2025 à 23 h 30 à Paris = 22 h 30 UTC (date UTC : 31/12 aussi) ; cas limite : 1er/01 0 h 30 Paris = 31/12 23 h 30 UTC
  liste = /** @type {any} */ (noterPassage(liste, liste[0].id, { identifiant: FICHE.identifiant, mode: FICHE.mode }, '2025-12-31T23:30:00.000Z')).liste;
  assert.equal(statutSite(liste[0], '2027-01-01'), 'vérifié', 'vérifié le 01/01/2026 à Paris : bon jusqu’au 01/01/2027 inclus');
  assert.equal(statutSite(liste[0], '2027-01-02'), 'à revérifier');
});

test('relecture MINEUR 5 : caractère invisible dans une Description : omis dans le Word seulement, et dit', () => {
  const liste = site0().liste, id = liste[0].id;
  const desc = { [id]: 'a\u0001b' };
  const w = /** @type {any} */ (enDocx(extractionWord(liste, desc)));
  assert.equal(lireTableauDocx(w.contenu)[1][6], 'ab');
  assert.deepEqual(w.omis, [{ site: 'Banque Fausse', colonne: 'Description', caracteres: ['U+0001'] }]);
  assert.equal(desc[id], 'a\u0001b', 'l’original reste intact dans l’outil');
});

test('relecture MINEURS 6 et 7 : compte clos rouvrable sous le même nom ; renommage vers un nom pris refusé', () => {
  let liste = site0().liste;
  const id = liste[0].id;
  liste = /** @type {any} */ (retirerSite(liste, id, 'fermé (faux)', LE)).liste;
  const r = /** @type {any} */ (ajouterSite(liste, { ...FICHE, site: 'banque fausse' }, '2026-12-09T10:00:00.000Z'));
  assert.equal(r.site.id, id, 'même fiche rouverte');
  assert.equal(statutSite(r.site, AUJ), 'non vérifié');
  assert.equal(r.site.clos, null);
  assert.match(r.site.historique.at(-1).quoi, /rouvert/);
  assert.ok(r.site.historique.some((h) => /compte clos/.test(h.quoi)), 'historique gardé');
  assert.match(/** @type {any} */ (ajouterSite(r.liste, FICHE, LE)).erreur, /existe déjà/);
  const deux = /** @type {any} */ (ajouterSite(r.liste, { ...FICHE, site: 'Autre Faux' }, LE)).liste;
  assert.match(/** @type {any} */ (modifierSite(deux, id, { site: 'AUTRE faux' }, LE)).erreur, /déjà pris/);
});

test('relecture MINEUR 8 : rattachement par le nom exact (« Free » ne prend pas « Free Mobile »)', () => {
  const liste = /** @type {any} */ (ajouterSite([], { site: 'Free', module: 'perso' }, LE)).liste;
  assert.equal(siteDeCase({ cle: 'a|b|c', collecte: 'mail', ou: 'Free Mobile (facture)' }, liste), null);
  assert.equal(/** @type {any} */ (siteDeCase({ cle: 'a|b|c', collecte: 'mail', ou: 'Free (facture du mois)' }, liste)).par, 'nom');
});

test('relecture MINEUR 9 : rattacher une case qui n’existe pas dans la configuration est refusé', () => {
  const liste = site0().liste;
  assert.match(/** @type {any} */ (rattacherCase(liste, liste[0].id, 'fci|banque|inventee', LE)).erreur, /inconnue dans la configuration/);
  assert.ok('liste' in rattacherCase(liste, liste[0].id, 'fci|banque|releve', LE));
});

test('relecture MINEUR 10 : LMNP qui rend une erreur (sans lever) = « LMNP non lu », bandeau « contrôle impossible »', async () => {
  const src = lire('api/_sites.js');
  assert.match(src, /lmnpLu = x\.status === 'fulfilled' && x\.value && !x\.value\.erreur/);
  assert.equal(Object.keys(trouvesDepuisEtats({ lmnp: { erreur: 'OneDrive' } })).length, 0);
  const ctx = { globalThis: {} };
  vm.runInNewContext(lire('public/sites.js'), ctx);
  const page = ctx.globalThis.QGSites.htmlChercher({ an: 2026, total: { attendus: 0, trouves: 0, manquants: 0, aVenir: 0, nonControles: 0, casesSansSite: 0 }, parSite: [], sansSite: [], sitesOuverts: [], erreurs: ['LMNP non lu'] });
  assert.match(page, /LMNP non lu : « contrôle impossible »/);
});

// ---------- 2e contre-relecture du 06/12 ----------
test('2e relecture GRAVE : valeurs légitimes acceptées (modes, e-mails, OAuth, paiement)', () => {
  const modes = ['code personnel', 'code à 6 chiffres', 'Mot de passe Google', 'mot de passe + 2FA', 'mot de passe + application Authenticator', 'code envoyé par SMS au 06', 'mot de passe et SecurPass', 'mot de passe + Certicode Plus'];
  for (const mode of modes) assert.ok('valeurs' in controlerSaisie({ ...FICHE, mode }), mode);
  for (const identifiant of ['pin.franck@gmail.com', 'franck.code@gmail.com', 'code@fci-consulting.fr', 'secret.franck@x.fr', 'otp-franck@x.fr', 'mdp@x.fr', 'FR-PIN-2026']) assert.ok('valeurs' in controlerSaisie({ ...FICHE, identifiant }), identifiant);
  for (const connexion of ['https://x.invalid/auth?response_type=code&client_id=abc123&scope=openid', 'https://x.invalid/login?code_challenge=Ab12Cd34Ef']) assert.ok('valeurs' in controlerSaisie({ ...FICHE, connexion }), connexion);
  assert.ok('valeurs' in controlerSaisie({ ...FICHE, paiement: 'PayPal (compte pin.franck@gmail.com)' }));
});

test('2e relecture GRAVE : secrets toujours refusés ; % cassé = adresse illisible, pas secret', () => {
  for (const connexion of ['https://user:pass@x.invalid/', 'https://franck@x.invalid/login', ...['password', 'passwd', 'pwd', 'mdp', 'pin', 'otp', 'secret'].map((p) => `https://x.invalid/login?${p}=a1`)]) {
    assert.match(/** @type {any} */ (controlerSaisie({ ...FICHE, connexion })).erreur, /refusée : elle contient/, connexion);
  }
  for (const mode of ['mot de passe Secret123', 'mdp: azerty12', 'code SMS 123456', 'PIN 1234']) assert.match(/** @type {any} */ (controlerSaisie({ ...FICHE, mode })).erreur, /mot de passe ou un code/, mode);
  assert.match(/** @type {any} */ (controlerSaisie({ ...FICHE, connexion: 'https://x.invalid/a%zz' })).erreur, /illisible/);
});

test('2e relecture MINEUR 1 : « introuvable » décidé par Franck = sa propre catégorie, ni manque ni non vérifié', () => {
  const t = trouvesDepuisEtats({ gestion: { fci: { groupes: [{ id: 'banque', docs: [{ id: 'releve', cases: [{ etat: 'ok' }, { etat: 'introuvable' }] }] }] } } });
  let liste = site0().liste;
  liste = /** @type {any} */ (rattacherCase(liste, liste[0].id, 'fci|banque|releve', LE)).liste;
  const o = ceQuOnVaChercher(liste, [{ cle: 'fci|banque|releve', nom: 'Relevé', frequence: 'annuel', attendus: 2, module: 'fci', collecte: 'toi', ou: '' }], t, 2026);
  const d = o.sites[0].docs[0];
  assert.deepEqual([d.etat, d.manquants, d.nonVerifies, d.introuvables], ['introuvable (décidé)', 0, 0, 1]);
  assert.equal(o.total.introuvables, 1);
  const ctx = { globalThis: {} };
  vm.runInNewContext(lire('public/sites.js'), ctx);
  const page = ctx.globalThis.QGSites.htmlChercher({ an: 2026, total: { ...o.total }, parSite: o.sites, sansSite: [], sitesOuverts: [], erreurs: [] });
  assert.match(page, /etat decide">introuvable \(décidé\)/);
  assert.match(page, /introuvables \(décidé\) 1/);
});

test('2e relecture MINEURS 3 et 4 : une action ne perd ni une Description tapée ailleurs, ni la fiche après un 409', () => {
  const ctx = { globalThis: {} };
  vm.runInNewContext(lire('public/sites.js'), ctx);
  const sites = [{ id: 's-a', description: 'ligne\r\nsuite' }, { id: 's-b', description: '' }];
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.globalThis.QGSites.brouillonsDe({ 's-a': 'ligne\nsuite', 's-b': 'tapé pas enregistré' }, sites))), { 's-b': 'tapé pas enregistré' }, 'seule la zone changée est un brouillon (\\r\\n d’origine = pas changé)');
  const src = lire('public/sites.js');
  assert.match(src, /function afficher\(\) \{\n    garder\(\);/, 'brouillons gardés avant chaque nouveau dessin');
  assert.match(src, /if \(vue === 'sites'\) remettre\(\)/, 'et remis après');
  assert.match(src, /e\.status === 409\) \{ if \(corps\.fiche\) fiche = /, 'fiche gardée après un 409');
});

test('liste de départ : tableau de Franck chargé tant que la liste de l’outil est vide, aucun mot de passe', async () => {
  const { listeDeDepart, lireSites } = await import('../api/_sites.js');
  const r = listeDeDepart();
  assert.equal(r.liste.length, 46);
  const vide = await lireSites(async () => null);
  assert.equal(vide.liste.length, 46);
  const deja = await lireSites(async (k) => (k === 'sites:liste' ? { sites: [], version: 3 } : null));
  assert.equal(deja.liste.length, 0);
});

// ---------- 07/12 : fiches complètes (adresses de connexion avec source, « payé par » lu dans les relevés, complétion) ----------
test('07/12 V1 : chaque adresse de connexion remplie le 07/12 a sa source (valeur, lecture de site datée, date, méthode) ; Bolt vide avec sa raison', async () => {
  const { listeDeDepart } = await import('../api/_sites.js');
  const { controlerEnregistrement } = await import('../api/_verite.js');
  const dep = configLue('sites-depart.json');
  const QUINZE = ['Crédit Agricole Perso', 'Crédit Agricole Chelsy Invest', 'Impôts pro', 'Impôts particulier', 'Fideliance', 'Anthropic', 'Vercel', 'GitHub', 'Supabase', 'Make', 'Airtable', 'Amazon', 'Navigo / IDF Mobilités', 'Bolt', 'Uber'];
  for (const nom of QUINZE) {
    const x = dep.sites.find((s) => s.fiche.site === nom);
    assert.ok(x, nom);
    if (x.fiche.connexion && x.sources && x.sources.connexion && x.sources.connexion.aVerifier) {
      // G3 : source « supposée » ou valeur retouchée = à vérifier, jamais une preuve (n° 17 CA Chelsy, n° 50 Uber)
      assert.match(/** @type {any} */ (controlerEnregistrement(x.sources.connexion)).erreur, /^à vérifier : /, nom);
    } else if (x.fiche.connexion) {
      const c = controlerEnregistrement(x.sources && x.sources.connexion);
      assert.ok('enregistrement' in c, `${nom} : ${/** @type {any} */ (c).erreur}`);
      assert.equal(x.sources.connexion.valeur, x.fiche.connexion, nom);
      assert.match(x.fiche.connexion, /^https:\/\//, nom);
      assert.equal(x.sources.connexion.date, '2026-12-07');
    } else assert.ok(x.sources && x.sources.connexion_vide && x.sources.connexion_vide.raison && x.sources.connexion_vide.source, `${nom} : vide sans raison`);
  }
  assert.deepEqual(dep.sites.filter((s) => s.sources && s.sources.connexion && s.sources.connexion.aVerifier).map((s) => s.n), [17, 35, 50]); // n° 35 : claude.ai/login pas écrite sur la page d'aide lue (3e relecture)
  // aucune méthode gardée comme preuve ne dit « supposé », « à vérifier » ou une valeur retouchée
  const { DOUTE } = await import('../api/_verite.js');
  for (const x of dep.sites) for (const e of Object.values(x.sources || {})) if (e && e.methode && !e.aVerifier) assert.doesNotMatch(e.methode.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), DOUTE, `n° ${x.n}`);
  // aucune adresse de connexion n'est restée vide sans raison
  for (const x of dep.sites) if (!x.fiche.connexion) assert.ok(x.sources && x.sources.connexion_vide, `${x.fiche.site} : adresse vide sans raison`);
  // les modes de connexion n'ont pas bougé (Google, GitHub… restent « à faire par Franck »)
  const avant = { Supabase: 'Via GitHub', Airtable: 'Compte Google', 'Impôts pro': 'Jamais par le robot (SEC3)' };
  for (const [nom, mode] of Object.entries(avant)) assert.equal(dep.sites.find((s) => s.fiche.site === nom).fiche.mode, mode);
  // la source suit la fiche dans l'outil ; les Impôts gardent leur adresse affichée mais le robot ne la reçoit jamais
  const { liste } = listeDeDepart();
  const amazon = liste.find((s) => s.site === 'Amazon');
  assert.equal(amazon.sources.connexion.valeur, amazon.connexion);
  const { accesRobot } = await import('../api/_fiche_passage.js');
  for (const nom of ['Impôts pro', 'Impôts particulier', 'Supabase', 'Airtable']) assert.equal(accesRobot(liste.find((s) => s.site === nom)).acces, 'franck', nom);
});

test('07/12 V1 : une source dont la valeur n’est pas celle de la fiche, ou sans date, n’est pas gardée ; une modification à la main retire la source', async () => {
  const { listeDeDepart } = await import('../api/_sites.js');
  const src = { type: 'site', site: 'https://banque-fausse.invalid/aide', lu_le: '2026-12-07' }; // 3e relecture : page lue du même site que l'adresse
  const r = listeDeDepart({ sites: [
    { fiche: { ...FICHE, site: 'Bonne' }, sources: { connexion: { valeur: FICHE.connexion, source: src, date: '2026-12-07', methode: 'lu' } } },
    { fiche: { ...FICHE, site: 'Autre valeur' }, sources: { connexion: { valeur: 'https://autre.invalid/', source: src, date: '2026-12-07', methode: 'lu' } } },
    { fiche: { ...FICHE, site: 'Sans date' }, sources: { connexion: { valeur: FICHE.connexion, source: src, methode: 'lu' } } },
    { fiche: { ...FICHE, site: 'Note libre' }, sources: { connexion: { valeur: FICHE.connexion, source: 'vu sur Internet', date: '2026-12-07', methode: 'lu' } } }
  ] });
  assert.deepEqual(r.liste.map((s) => !!(s.sources && s.sources.connexion)), [true, false, false, false]);
  const m = modifierSite(r.liste, r.liste[0].id, { connexion: 'https://nouvelle.invalid/login' }, LE);
  assert.ok(!('erreur' in m));
  assert.equal(/** @type {any} */ (m).site.sources.connexion, undefined, 'la source de l’ancienne adresse ne prouve pas la nouvelle');
  const m2 = modifierSite(r.liste, r.liste[0].id, { paiement: 'autre carte' }, LE);
  assert.ok(/** @type {any} */ (m2).site.sources.connexion, 'un autre champ changé : la source de l’adresse reste');
});

test('07/12 : liste déjà en base : changer config/sites-depart.json ne la change pas ; l’action « completer » remplit les seuls champs vides, avec leur source', async () => {
  const { completerDepuisDepart, listeDeDepart } = await import('../api/_sites.js');
  const src = { type: 'site', site: 'https://banque-fausse.invalid/aide', lu_le: '2026-12-07' }; // 3e relecture : page lue du même site que l'adresse
  const depart = listeDeDepart({ sites: [
    { fiche: { ...FICHE, site: 'Vide en base' }, sources: { connexion: { valeur: FICHE.connexion, source: src, date: '2026-12-07', methode: 'lu' } } },
    { fiche: { ...FICHE, site: 'Rempli en base' }, sources: { connexion: { valeur: FICHE.connexion, source: src, date: '2026-12-07', methode: 'lu' } } },
    { fiche: { ...FICHE, site: 'Sans source' } }
  ] }).liste;
  let base = /** @type {any} */ (ajouterSite([], { ...FICHE, site: 'Vide en base', connexion: '' }, LE)).liste;
  base = /** @type {any} */ (ajouterSite(base, { ...FICHE, site: 'Rempli en base', connexion: 'https://choix-de-franck.invalid/' }, LE)).liste;
  base = /** @type {any} */ (ajouterSite(base, { ...FICHE, site: 'Sans source', connexion: '' }, LE)).liste;
  base = /** @type {any} */ (noterPassage(base, base[0].id, { identifiant: FICHE.identifiant, mode: FICHE.mode }, LE)).liste;
  assert.equal(statutSite(base[0], AUJ), 'vérifié');
  const r = completerDepuisDepart(base, depart, '2026-12-07T08:00:00.000Z');
  assert.deepEqual(r.completes.map((c) => [c.site, c.champs]), [['Vide en base', ['connexion']]]);
  assert.equal(r.liste[0].connexion, FICHE.connexion);
  assert.equal(r.liste[0].sources.connexion.source.site, 'https://banque-fausse.invalid/aide');
  assert.equal(statutSite(r.liste[0], '2026-12-07'), 'à revérifier', 'un site vérifié complété repasse à revérifier');
  assert.equal(r.liste[1].connexion, 'https://choix-de-franck.invalid/', 'jamais une valeur écrasée');
  assert.equal(r.liste[2].connexion, '', 'champ de départ sans source : pas recopié');
  assert.equal(completerDepuisDepart(r.liste, depart, LE).completes.length, 0, 'deuxième passage : rien');
  // par l'op `sites` : la vraie liste de départ complète la base ; la Description n'est jamais touchée
  const { etat, appel } = serveur();
  const amazon = /** @type {any} */ (ajouterSite([], { site: 'Amazon', module: 'fci' }, LE)).liste;
  etat.set(CLE_LISTE, { sites: amazon, version: 1 });
  etat.set(CLE_DESCRIPTIONS, { textes: { [amazon[0].id]: 'texte de Franck' }, version: 1 });
  const rep = await appel('POST', '/api/home?op=sites', { action: 'completer', version: 1 });
  assert.equal(rep.status, 200, JSON.stringify(rep.body));
  assert.deepEqual(rep.body.completes.map((c) => c.champs), [['connexion', 'mail']], 'adresse de connexion et « Mail qui reçoit » prouvés');
  assert.equal(etat.get(CLE_LISTE).sites[0].mail.source.type, 'mail');
  assert.equal(etat.get(CLE_LISTE).sites[0].connexion, 'https://www.amazon.fr/gp/css/order-history');
  assert.equal(etat.get(CLE_DESCRIPTIONS).textes[amazon[0].id], 'texte de Franck');
  const rien = await appel('POST', '/api/home?op=sites', { action: 'completer', version: 2 });
  assert.deepEqual(rien.body.completes, []);
  assert.equal(etat.get(CLE_LISTE).version, 2, 'rien à compléter : rien écrit');
});

test('07/12 COL14 : « payé par » lu dans la table des paiements des relevés, jamais écrit dans la fiche ; rien trouvé = rien affiché', async () => {
  const { payeParReleve, motsDuSite } = await import('../api/_sites.js');
  const table = [
    { marchand: 'Free', moyen: 'prélèvement FCI CA', doit_payer: 'FCI', frequence: 'mensuel', dernier: { date: '2026-11-05', montant: -29.99, libelle: 'Prlv Free Telecom' } },
    { marchand: 'Orange', moyen: 'prélèvement Bunq courbevoie', frequence: 'mensuel', dernier: { date: '2026-11-10', montant: -39.99, libelle: 'PRLV SEPA ORANGE' } },
    { marchand: 'Assurance', moyen: 'prélèvement LCL', dernier: { date: '2026-11-02', montant: -12, libelle: 'Prlv Assurance LCL' } }
  ];
  assert.deepEqual(motsDuSite('RED by SFR (Arles)'), ['red', 'sfr']);
  assert.deepEqual(motsDuSite('OHM Énergie - Arles'), ['ohm']);
  const free = payeParReleve({ site: 'Free (Freebox et Free Mobile)' }, table);
  assert.equal(free.moyen, 'prélèvement FCI CA');
  assert.equal(free.date, '2026-11-05');
  assert.deepEqual(free.source, { type: 'releve', releve: 'Pointage bancaire (table des paiements récurrents)', ligne: '2026-11-05 Prlv Free Telecom -29.99' });
  const { controlerEnregistrement } = await import('../api/_verite.js');
  assert.ok('enregistrement' in controlerEnregistrement({ valeur: free.moyen, source: free.source, date: free.date, methode: free.methode }), 'c’est une preuve V1');
  assert.equal(payeParReleve({ site: 'LCL' }, table), null, 'une banque n’est pas un marchand');
  assert.equal(payeParReleve({ site: 'Crédit Agricole Perso' }, table), null);
  assert.equal(payeParReleve({ site: 'Saur (Arles)' }, table), null, 'rien dans les relevés : rien inventé');
  assert.match(payeParReleve({ site: 'Orange' }, [...table, { marchand: 'Orange SA', moyen: 'carte', dernier: { date: '2026-10-01', montant: -1, libelle: 'CB ORANGE SA' } }]).aVerifier, /plusieurs marchands/);
  assert.match(free.aVerifier, /hors du catalogue/, 'rapprochement hors catalogue : toujours « à vérifier »');
  // dans le tableau : à côté de la fiche, la colonne de Franck reste celle de la fiche
  const liste = /** @type {any} */ (ajouterSite([], { site: 'Free (box)', module: 'fci', paiement: '' }, LE)).liste;
  const t = tableauSites(liste, {}, AUJ, table)[0];
  assert.equal(t.paiement, '');
  assert.equal(t.payeParReleve.moyen, 'prélèvement FCI CA');
  assert.equal(tableauSites(liste, {}, AUJ)[0].payeParReleve, null, 'table absente : rien affiché');
  // op `sites` : la table gardée la nuit (qg_etat « moyens-paiement ») est lue
  const { etat, appel } = serveur();
  etat.set(CLE_LISTE, { sites: liste, version: 1 });
  etat.set('moyens-paiement', { table });
  const rep = await appel('GET', '/api/home?op=sites');
  assert.equal(rep.body.sites[0].payeParReleve.moyen, 'prélèvement FCI CA');
});

test('relecture du 07/12 : « payé par » = premier mot du marchand, exclusions connues, hors catalogue toujours « à vérifier »', async () => {
  const { payeParReleve, EXCLUS_RELEVE } = await import('../api/_sites.js');
  const l = (marchand, libelle, o = {}) => ({ marchand, moyen: 'carte fausse', frequence: 'mensuel', dernier: { date: '2026-11-05', montant: -10, libelle }, ...o });
  assert.ok(EXCLUS_RELEVE.length >= 7);
  // faux rapprochements de la relecture : jamais rattachés
  assert.equal(payeParReleve({ site: 'Free (Freebox et Free Mobile)' }, [l('Box internet Free', 'CB FREE NOW 1234', { cle: 'fci-free' })]), null, 'FREE NOW n’est pas Free (même reconnu par le catalogue)');
  assert.equal(payeParReleve({ site: 'Orange (Courbevoie)' }, [l('Jus', 'CB JUS ORANGE PARIS', { cle: 'jus' })]), null, 'le mot « orange » n’est pas le premier mot du marchand');
  assert.equal(payeParReleve({ site: 'Orange (Courbevoie)' }, [l('Orange', 'CB JUS ORANGE', { cle: 'orange' })]), null, 'exclusion jus d’orange');
  assert.equal(payeParReleve({ site: 'Make' }, [l('Make', 'CB MAKE UP FOR EVER', { cle: 'make' })]), null);
  assert.equal(payeParReleve({ site: 'Microsoft' }, [l('Microsoft', 'MICROSOFT*XBOX', { cle: 'microsoft' })]), null);
  assert.equal(payeParReleve({ site: 'Uber' }, [l('Uber', 'CB UBER EATS', { cle: 'uber' })]), null);
  assert.equal(payeParReleve({ site: 'Amazon' }, [l('Amazon', 'AMAZON PRIME VIDEO', { cle: 'amazon' })]), null);
  assert.equal(payeParReleve({ site: 'Booking' }, [l('Booking', 'CB BOOKING.COM HOTEL DU PORT', { cle: 'booking' })]), null, 'un hôtel perso n’est pas l’extranet');
  // vrai rapprochement : catalogue = sûr ; hors catalogue = « à vérifier »
  const cat = payeParReleve({ site: 'Free (Freebox et Free Mobile)', module: 'fci' }, [l('Box internet Free (payée par FCI depuis août 2025)', 'PRLV FREE TELECOM', { cle: 'fci-free', moyen: 'prélèvement FCI CA', doit_payer: 'FCI' })]);
  assert.equal(cat.moyen, 'prélèvement FCI CA');
  assert.equal(cat.aVerifier, undefined);
  // F2 : vert seulement si « doit payer » correspond au module du site
  const freeL = (o) => [l('Box internet Free', 'PRLV FREE TELECOM', { cle: 'fci-free', ...o })];
  assert.match(payeParReleve({ site: 'Free', module: 'lmnp:saintmaurice' }, freeL({ doit_payer: 'FCI' })).aVerifier, /doit payer « FCI » ≠ module du site « lmnp:saintmaurice » \(attendu « LMNP »\)/);
  assert.match(payeParReleve({ site: 'Free', module: 'fci' }, freeL({})).aVerifier, /doit payer « inconnu »/);
  assert.equal(payeParReleve({ site: 'Free', module: 'lmnp:arles' }, freeL({ doit_payer: 'LMNP' })).aVerifier, undefined);
  assert.equal(payeParReleve({ site: 'Free', module: 'chelsy' }, freeL({ doit_payer: 'Chelsy' })).aVerifier, undefined);
  // F3 : AWS n'est pas Amazon, Bolt Food n'est pas Bolt ; plusieurs contrats AXA = à vérifier
  assert.equal(payeParReleve({ site: 'Amazon', module: 'fci' }, [l('Amazon', 'AWS EMEA aws.amazon.com', { cle: 'amazon' })]), null);
  assert.equal(payeParReleve({ site: 'Amazon', module: 'fci' }, [l('Amazon Web Services', 'AMAZON WEB SERVICES', { cle: 'amazon' })]), null);
  assert.equal(payeParReleve({ site: 'Bolt', module: 'fci' }, [l('Bolt', 'CB BOLT FOOD PARIS', { cle: 'bolt' })]), null);
  const axa = payeParReleve({ site: 'AXA', module: 'perso' }, [l('AXA', 'PRLV AXA 20958680504', { cle: 'axa', doit_payer: 'perso' }), l('AXA', 'PRLV AXA 21136031504', { cle: 'axa', doit_payer: 'perso', dernier: { date: '2026-11-06', montant: -46, libelle: 'PRLV AXA 21136031504' } })]);
  assert.match(axa.aVerifier, /plusieurs paiements du relevé \(contrats\) visent ce site : 2 lignes « AXA »/);
  assert.match(cat.methode, /catalogue/);
  assert.match(payeParReleve({ site: 'Orange (Courbevoie)' }, [l('Orange', 'PRLV SEPA ORANGE SA', { cle: 'orange' })]).aVerifier, /hors du catalogue/);
  assert.match(payeParReleve({ site: 'Anthropic' }, [l('Abonnement Claude (Anthropic)', 'ANTHROPIC', { cle: 'fci-claude' })]).methode, /anthropic/);
});

test('relecture du 07/12 : le libellé du relevé est masqué côté serveur (carte, compte, IBAN : 4 derniers chiffres)', async () => {
  const { payeParReleve, masquerLibelle } = await import('../api/_sites.js');
  assert.equal(masquerLibelle('CB FREE 4970123456789012 PARIS'), 'CB FREE •••• 9012 PARIS');
  assert.equal(masquerLibelle('PRLV ORANGE REF 123456789012'), 'PRLV ORANGE REF •••• 9012');
  assert.equal(masquerLibelle('VIR FR76 3000 6000 0112 3456 7890 189 LOYER'), 'VIR FR•• •••• 0189 LOYER');
  assert.equal(masquerLibelle('CARTE 4970 1234 5678 9012'), 'CARTE •••• 9012');
  assert.equal(masquerLibelle('PRLV FREE TELECOM 2026 11'), 'PRLV FREE TELECOM 2026 11', 'dates et petits numéros visibles');
  // M3 : toute suite de 12 chiffres ou plus, avec espaces, points, tirets ou *, même déjà en partie masquée
  assert.equal(masquerLibelle('CB 4970.1234.5678.9012 PARIS'), 'CB •••• 9012 PARIS');
  assert.equal(masquerLibelle('RIB 30004 01234 12345678901 23'), 'RIB •••• 0123');
  assert.equal(masquerLibelle('RIB 30004012341234567890123'), 'RIB •••• 0123');
  assert.equal(masquerLibelle('CB*4970123456789012345678'), 'CB•••• 5678');
  assert.equal(masquerLibelle('AMEX 3714 496353 98431'), 'AMEX •••• 8431');
  assert.equal(masquerLibelle('CARTE 4970 12** **** 9012'), 'CARTE •••• 9012');
  assert.equal(masquerLibelle('IBAN FR76 2763 …4242 (lu le 06/12)'), 'IBAN …4242 (lu le 06/12)');
  assert.equal(masquerLibelle(masquerLibelle('CARTE 4970 1234 5678 9012')), 'CARTE •••• 9012', 'deux passages : même résultat');
  for (const x of ['CB 4970.1234.5678.9012', 'RIB 30004 01234 12345678901 23', 'CB*4970123456789012345678', 'AMEX 3714 496353 98431', 'CARTE 4970 12** **** 9012']) {
    const m = masquerLibelle(x);
    assert.ok((m.match(/\d/g) || []).length <= 4, `${x} → ${m}`);
  }
  const p = payeParReleve({ site: 'Free' }, [{ cle: 'fci-free', marchand: 'Box internet Free', moyen: 'prélèvement FCI CA', dernier: { date: '2026-11-05', montant: -29.99, libelle: 'PRLV FREE FR7630006000011234567890189' } }]);
  assert.doesNotMatch(p.source.ligne, /3000600001123456/);
  assert.match(p.source.ligne, /FR•• •••• 0189/);
});

test('07/12 « Mail qui reçoit » : valeur prouvée par un mail reçu, jamais l’identifiant ; boîte non lue signalée ; « completer » remplit la case vide', async () => {
  const { controlerMail, mailDeDepart, boiteLue, listeDeDepart, completerDepuisDepart } = await import('../api/_sites.js');
  const src = { type: 'mail', id: 'AAFAUX123', de: 'facture@banque-fausse.invalid', a: MOI, recu_le: '2026-11-23', objet: 'Votre facture', nature: 'facture' };
  const bon = { valeur: MOI, source: src, date: '2026-12-07', methode: 'destinataire du mail reçu' };
  assert.ok('enregistrement' in controlerMail(bon));
  // G2 : transfert refusé (`de` doit être l'expéditeur réel du mail qui porte l'id)
  for (const objet of ['TR: Votre facture', 'Fwd: Votre facture', 'Espace pro (en-tête du mail d’origine recopié dans le transfert du 03/12)']) assert.match(/** @type {any} */ (controlerMail({ ...bon, source: { ...src, objet } })).erreur, /transféré/, objet);
  assert.match(/** @type {any} */ (controlerMail({ ...bon, source: { ...src, transfert: true } })).erreur, /transféré/);
  // mail non lié au compte (publicité, avis d'un autre service) refusé ; nature exigée
  for (const nature of [undefined, '', 'publicité', 'newsletter', 'ticket']) assert.match(/** @type {any} */ (controlerMail({ ...bon, source: { ...src, nature } })).erreur, /non lié au compte/, String(nature));
  assert.match(/** @type {any} */ (controlerMail({ ...bon, source: { ...src, de: 'abritel@mk.abritel.fr' } })).erreur, /publicité/);
  const abritel = { site: 'Abritel', connexion: 'https://www.abritel.fr/login' };
  assert.ok('enregistrement' in controlerMail({ ...bon, source: { ...src, de: 'noreply@abritel.fr' } }, abritel));
  assert.match(/** @type {any} */ (controlerMail({ ...bon, source: { ...src, de: 'en@hostingerdomains.com' } }, abritel)).erreur, /autre service/);
  assert.match(/** @type {any} */ (controlerMail({ ...bon, source: { ...src, de: 'facture@faux.invalid' } }, { site: 'Free', connexion: 'https://subscribe.free.fr/' })).erreur, /autre service/);
  // les 4 cas de la relecture sont vides avec leur raison ; aucun mail gardé n'est un transfert, une publicité ou d'un autre service
  const depart = configLue('sites-depart.json').sites;
  for (const [n, raison] of [[27, /transfert/], [40, /WDRP/], [11, /publicité/], [30, /Tribunal Digital/]]) {
    const x = depart.find((s) => s.n === n);
    assert.equal(x.mail, undefined, `n° ${n}`); assert.match(x.mail_vide, raison, `n° ${n}`);
    assert.match(mailDeDepart(x).mailVide, raison);
  }
  for (const x of depart.filter((s) => s.mail)) {
    const c = controlerMail(x.mail, x.fiche);
    assert.ok('enregistrement' in c, `n° ${x.n} : ${/** @type {any} */ (c).erreur}`);
    assert.doesNotMatch(String(x.mail.source.objet), /^(tr|fw|fwd|re)\s*:/i, `n° ${x.n}`);
    assert.ok(['facture', 'reçu', 'relevé', 'avis d’échéance', 'avis de versement', 'alerte de connexion', 'document disponible'].includes(x.mail.source.nature), `n° ${x.n}`);
  }
  // valeur sans source refusée
  assert.ok('erreur' in controlerMail({ valeur: MOI, date: '2026-12-07', methode: 'x' }));
  assert.ok('erreur' in controlerMail({ ...bon, source: 'vu dans le tableau' }));
  assert.ok('erreur' in controlerMail({ ...bon, source: { ...src, id: '' } }), 'mail sans id refusé');
  assert.ok('erreur' in controlerMail({ ...bon, source: { type: 'site', site: 'https://x.invalid/', lu_le: '2026-12-07' } }), 'une autre source qu’un mail est refusée');
  // l'identifiant n'est jamais pris comme mail : la valeur doit être le destinataire du mail
  assert.ok('erreur' in controlerMail({ ...bon, valeur: 'faux.client@exemple.invalid' }));
  const d = mailDeDepart({ fiche: { identifiant: 'faux.client@exemple.invalid' } });
  assert.deepEqual(d, { mailVide: 'aucun mail trouvé' }, 'sans mail : vide avec « aucun mail trouvé », jamais l’identifiant');
  // boîte non lue par l'outil (COL15)
  assert.equal(boiteLue(MOI).lue, true);
  for (const a of [SOCIETE, PERSO, 'inconnu@faux.invalid']) assert.equal(boiteLue(a).note, 'boîte non lue par l’outil', a);
  const ligne = tableauSites([{ ...site0().site, mail: { ...bon, valeur: SOCIETE, source: { ...src, a: SOCIETE } } }], {}, AUJ)[0];
  assert.equal(ligne.mail.boite.note, 'boîte non lue par l’outil');
  assert.equal(tableauSites(site0().liste, {}, AUJ)[0].mailVide, 'aucun mail trouvé');
  // liste de départ : chaque site a un mail prouvé ou une raison ; jamais égal à l'identifiant sans mail reçu
  const { liste } = listeDeDepart();
  for (const s of liste) {
    assert.ok(s.mail ? 'enregistrement' in controlerMail(s.mail, s) : typeof s.mail_vide === 'string' && s.mail_vide.length > 5, s.site);
    if (s.mail) assert.equal(s.mail.valeur, s.mail.source.a, s.site);
  }
  // « completer » : case vide remplie depuis la liste de départ, avec sa source ; jamais une valeur écrasée
  const sansMail = liste.map(({ mail: _m, ...r }) => r);
  const r = completerDepuisDepart(sansMail, liste, LE);
  const free = r.liste.find((s) => /^Free/.test(s.site));
  assert.equal(free.mail.source.type, 'mail');
  assert.ok(r.completes.some((c) => c.champs.includes('mail')));
  const autre = { ...bon, valeur: 'autre@faux.invalid', source: { ...src, de: 'facture@free.fr', a: 'autre@faux.invalid' } };
  const garde = completerDepuisDepart(liste.map((s) => (/^Free/.test(s.site) ? { ...s, mail: autre } : s)), liste, LE);
  assert.equal(garde.liste.find((s) => /^Free/.test(s.site)).mail.valeur, 'autre@faux.invalid');
});

test('07/12 cases sûres : vert seulement avec une source vérifiée et une date ; « à vérifier » et Description jamais vertes ; compteur juste', async () => {
  const { casesSures, compteurCases, CASES_COMPTEES, listeDeDepart, COLONNES_ECRAN } = await import('../api/_sites.js');
  assert.ok(!CASES_COMPTEES.includes('description'));
  assert.deepEqual(COLONNES_ECRAN.map(([k]) => k), ['site', 'connexion', 'identifiant', 'mode', 'module', 'paiement', 'mail', 'description']);
  const s = site0().site;
  // sans source : blanche, même si la valeur paraît juste
  assert.ok(Object.values(casesSures(s)).every((c) => !c.sure));
  const src = { valeur: s.connexion, source: { type: 'site', site: 'https://banque-fausse.invalid/', lu_le: '2026-12-07' }, date: '2026-12-07', methode: 'page officielle' };
  const prouve = { ...s, sources: { connexion: src } };
  assert.deepEqual(casesSures(prouve).connexion, { sure: true, source: 'page https://banque-fausse.invalid/', date: '2026-12-07' });
  assert.equal(casesSures({ ...prouve, connexion: 'https://autre.invalid/' }).connexion.sure, false, 'source d’une autre valeur : blanche');
  assert.equal(casesSures({ ...s, sources: { connexion: { ...src, date: '' } } }).connexion.sure, false, 'sans date : blanche');
  // G3 : « à vérifier » ou méthode qui doute : blanche
  assert.equal(casesSures({ ...s, sources: { connexion: { ...src, aVerifier: 'espace supposé' } } }).connexion.sure, false);
  assert.equal(casesSures({ ...s, sources: { connexion: { ...src, methode: 'page lue ; espace professionnel supposé : à vérifier' } } }).connexion.sure, false);
  assert.equal(casesSures({ ...s, sources: { connexion: { ...src, methode: 'écrit en http dans l’aide, https ici' } } }).connexion.sure, false);
  // G2 : un mail d'un autre service que le site, ou transféré, n'est jamais vert
  const mailSrc = { type: 'mail', id: 'AAFAUX', de: 'facture@banque-fausse.invalid', a: MOI, recu_le: '2026-11-23', objet: 'Votre relevé', nature: 'relevé' };
  const mailBon = { valeur: MOI, source: mailSrc, date: '2026-12-07', methode: 'destinataire' };
  assert.equal(casesSures({ ...s, site: 'Banque Fausse', mail: mailBon }).mail.sure, true);
  assert.equal(casesSures({ ...s, site: 'Banque Fausse', mail: { ...mailBon, source: { ...mailSrc, de: 'pub@autre-service.invalid' } } }).mail.sure, false);
  assert.equal(casesSures({ ...s, site: 'Banque Fausse', mail: { ...mailBon, source: { ...mailSrc, objet: 'TR: Votre relevé' } } }).mail.sure, false);
  // « payé par » à vérifier : blanche ; sûr (catalogue) et case de Franck vide : verte
  const paye = { moyen: 'prélèvement FCI CA', date: '2026-11-05', source: { type: 'releve', releve: 'Pointage', ligne: '2026-11-05 PRLV FREE -29.99' }, methode: 'catalogue' };
  const vide = { ...s, paiement: '' };
  assert.equal(casesSures(vide, { ...paye, aVerifier: 'hors catalogue' }).paiement.sure, false);
  assert.equal(casesSures(vide, paye).paiement.sure, true);
  assert.equal(casesSures(s, paye).paiement.sure, false, 'la valeur de Franck sans source reste blanche');
  // Description : jamais colorée (pas de case) ; compteur sur les sites ouverts, sans la Description
  const lignes = tableauSites([prouve, { ...site0().site, id: 'x2', site: 'Autre', clos: { le: LE, raison: 'fermé' } }], { [prouve.id]: 'ma description' }, AUJ);
  assert.equal(lignes[0].surete.description, undefined);
  assert.deepEqual(compteurCases(lignes), { sures: 1, total: CASES_COMPTEES.length });
  // écran : case sûre en vert avec sa source au survol ; compteur affiché
  const ctx = { globalThis: {} };
  vm.runInNewContext(lire('public/sites.js'), ctx);
  const page = ctx.globalThis.QGSites.html({ colonnes: COLONNES_ECRAN.map(([cle, titre]) => ({ cle, titre })), modules: ['fci'], sites: lignes, casesSansSite: 0, cases: compteurCases(lignes) });
  assert.equal((page.match(/background:#E2F0D9/g) || []).length, 1);
  assert.match(page, /title="source : page https:\/\/banque-fausse\.invalid\/ ; le 07\/12\/2026"/);
  assert.match(page, /1 cases sûres sur 7/);
  assert.doesNotMatch(page.split('data-description')[1].split('</td>')[0], /E2F0D9/);
  // liste de départ : compteur calculé, chaque case verte a une source
  const dep = tableauSites(listeDeDepart().liste, {}, AUJ);
  const c = compteurCases(dep);
  assert.ok(c.sures > 0 && c.sures < c.total);
  for (const l of dep) for (const [k, v] of Object.entries(l.surete)) if (v.sure) assert.ok(v.source && v.date, `${l.site} ${k}`);
  // les cases douteuses de la relecture restent blanches (n° 17, 50 : adresse ; n° 11, 27, 30, 40 : mail)
  const parNom = (n) => dep.find((l) => l.site === n);
  for (const n of ['Crédit Agricole Chelsy Invest', 'Uber']) assert.equal(parNom(n).surete.connexion.sure, false, n);
  for (const n of ['Abritel', 'Impôts pro', 'Infogreffe', 'Hostinger']) { assert.equal(parNom(n).surete.mail.sure, false, n); assert.equal(parNom(n).mail, null, n); }
});
// L'Excel des sites a ses essais dans tests/tableau-sites-excel.test.js.
