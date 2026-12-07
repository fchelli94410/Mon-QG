// COL14 (07/12/2026) : comparaison du Word de Franck « Collecte compta 2026 - sites et sources » avec l'outil (l'outil fait
// foi), branchée sur l'écran /sites. Le Word est relu par le robot du PC (pc/releve-word.mjs) : seules les 6 colonnes de
// l'outil sortent du PC ; la colonne mot de passe et la colonne « Description » ne sont jamais lues en texte ni comparées.
// Sans relevé lisible, l'écran dit « Word pas relu », jamais « aucun écart ». Données FAUSSES uniquement. Aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { ajouterSite, extractionWord, enDocx, lireTableauDocx, ecartsWord, comparaisonWord, traiterSites, COLONNES, COLONNES_COMPAREES, CLE_LISTE } from '../api/_sites.js';
import { releveDuWord, premierWord } from '../pc/releve-word.mjs';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const LE = '2026-12-06T10:00:00.000Z';
const FICHE = { site: 'Banque Fausse', connexion: 'https://banque-fausse.invalid/connexion', identifiant: 'faux.client@exemple.invalid', mode: 'code SMS', module: 'fci', paiement: 'compte courant faux' };
const MDP = 'FauxMdp-Zz9876'; // faux mot de passe : ne doit sortir nulle part
const DESC = 'remarque de Franck (fausse) 😀';
const liste1 = () => /** @type {any} */ (ajouterSite([], FICHE, LE)).liste;
// relevé tel que le PC l'écrit, tiré de l'extraction de l'outil (6 colonnes)
const releveDe = (liste) => {
  const ex = extractionWord(liste, {});
  return { lu: '2026-12-07T08:00:00.000Z', fichier: 'Collecte compta 2026 - sites et sources v15.docx', colonnes: ex.colonnes.slice(0, 6), lignes: ex.lignes.map((l) => l.slice(0, 6)) };
};
const page = (word) => {
  const ctx = { globalThis: {} };
  vm.runInNewContext(lire('public/sites.js'), ctx);
  return ctx.globalThis.QGSites.html({ colonnes: COLONNES.map(([cle, titre]) => ({ cle, titre })), modules: ['fci'], sites: [], casesSansSite: 0, word });
};
// Word « de Franck » avec une colonne mot de passe et sa colonne Description, colonnes dans un autre ordre
const wordDeFranck = (liste, { mode = FICHE.mode } = {}) => enDocx({
  titre: 'Collecte compta 2026 - sites et sources',
  colonnes: ['Site', 'Identifiant', 'Mot de passe', 'Adresse de connexion', 'Mode de connexion', 'Module concerné', 'Source de paiement', 'Description'],
  lignes: liste.map((s) => [s.site, s.identifiant, MDP, s.connexion, mode, s.module, s.paiement, DESC])
}).contenu;

test('COL14 Word : un écart est signalé (colonne, valeur du Word et de l’outil), l’outil fait foi', () => {
  const liste = liste1(), r = releveDe(liste);
  r.lignes[0][3] = 'mode changé à la main';
  const c = /** @type {any} */ (comparaisonWord(r, liste));
  assert.equal(c.relu, true);
  assert.equal(c.ecarts.length, 1);
  assert.deepEqual([c.ecarts[0].site, c.ecarts[0].colonne, c.ecarts[0].word, c.ecarts[0].outil], ['Banque Fausse', 'Mode de connexion', 'mode changé à la main', 'code SMS']);
  assert.match(c.ecarts[0].quoi, /l’outil fait foi/);
  // ligne en plus dans le Word, ligne absente du Word
  r.lignes.push(['Site Inconnu <b>', '', '', '', '', '']);
  const autre = /** @type {any} */ (comparaisonWord({ ...r, lignes: r.lignes.slice(1) }, liste));
  assert.deepEqual(autre.ecarts.map((e) => e.quoi), ['ligne absente de l’outil', 'ligne absente du Word']);
  const h = page(c);
  assert.match(h, /1 écart\(s\) avec l’outil/);
  assert.match(h, /mode changé à la main/);
  assert.doesNotMatch(page(autre), /Site Inconnu <b>/, 'nom venu du Word échappé à l’affichage');
  assert.match(page(autre), /Site Inconnu &lt;b&gt;/);
});

test('COL14 Word : pas d’écart = « aucun écart » seulement quand le Word a été relu', () => {
  const liste = liste1();
  const c = /** @type {any} */ (comparaisonWord(releveDe(liste), liste));
  assert.equal(c.relu, true);
  assert.deepEqual(c.ecarts, []);
  const h = page(c);
  assert.match(h, /Word relu le 07\/12\/2026/);
  assert.match(h, /aucun écart avec l’outil/);
  // espaces et retours chariot du Word ne sont pas des écarts
  const r = releveDe(liste); r.lignes[0][2] = ` ${r.lignes[0][2]}\r\n`;
  assert.deepEqual(/** @type {any} */ (comparaisonWord(r, liste)).ecarts, []);
});

test('COL14 Word : Word absent ou illisible = « Word pas relu », jamais « aucun écart »', async () => {
  const liste = liste1();
  for (const r of [null, undefined, { lu: '2026-12-07', erreur: 'aucun Word « Collecte compta 2026 - sites et sources » trouvé sur le PC' }, { lu: 'x', colonnes: 'abîmé' }]) {
    const c = /** @type {any} */ (comparaisonWord(r, liste));
    assert.equal(c.relu, false);
    assert.equal(c.texte, 'Word pas relu');
    assert.ok(!('ecarts' in c));
    const h = page(c);
    assert.match(h, /Word pas relu/);
    assert.doesNotMatch(h, /aucun écart/);
  }
  assert.match(page(undefined), /Word pas relu/, 'réponse sans champ word : pas relu');
  // op `sites` : relevé absent, OneDrive non branché, OneDrive en panne
  const base = { guard: () => true, lire: async (k) => (k === CLE_LISTE ? { sites: liste, version: 1 } : null), ecrire: async () => {}, aujourdhui: () => '2026-12-07' };
  const appel = async (extra) => { let corps = null; await traiterSites({ method: 'GET', url: '/api/home?op=sites' }, {}, { ...base, send: (_r, _c, j) => { corps = j; }, ...extra }); return /** @type {any} */ (corps); };
  assert.equal((await appel({ releveWord: async () => null })).word.texte, 'Word pas relu');
  assert.equal((await appel({})).word.relu, false);
  assert.equal((await appel({ jetonServeur: async () => null })).word.raison, 'OneDrive non joignable');
  assert.equal((await appel({ releveWord: async () => { throw new Error('panne'); } })).word.relu, false);
  const ok = await appel({ releveWord: async () => releveDe(liste) });
  assert.equal(ok.word.relu, true);
  assert.deepEqual(ok.word.ecarts, []);
  // robot du PC : seul un .docx est lu ; rien trouvé = relevé en erreur (pas relu)
  assert.equal(premierWord(['a.xlsx', 'b v3.docx', 'c v2.docx'], (p) => p !== 'b v3.docx'), 'c v2.docx');
  assert.equal(premierWord(['a.xlsx'], () => true), null);
});

test('COL14 Word : la colonne mot de passe ne sort jamais du PC ni de la comparaison', () => {
  const liste = liste1(), buf = wordDeFranck(liste);
  const r = releveDuWord(buf, { fichier: 'C:\\Users\\x\\OneDrive\\Bureau\\Collecte compta 2026 - sites et sources v15.docx', lu: '2026-12-07T08:00:00.000Z' });
  assert.deepEqual(r.colonnes, ['Site', 'Identifiant', 'Adresse de connexion', 'Mode de connexion', 'Module concerné', 'Source de paiement']);
  assert.equal(r.colonnesLaissees, 2, 'mot de passe et Description laissées sur le PC (seulement comptées)');
  assert.ok(!JSON.stringify(r).includes(MDP), 'aucun mot de passe dans le relevé');
  assert.ok(!/mot de passe/i.test(JSON.stringify(r)), 'même pas le titre de la colonne');
  assert.ok(lireTableauDocx(buf, COLONNES_COMPAREES).every((l) => !l.includes(MDP)), 'cellule mot de passe jamais décodée');
  const c = /** @type {any} */ (comparaisonWord(r, liste));
  assert.deepEqual(c.ecarts, [], 'colonnes lues par leur titre : ordre du Word sans importance');
  // relevé trafiqué avec une colonne mot de passe : ignorée par le serveur aussi, jamais renvoyée
  const trafique = { ...releveDe(liste) }; trafique.colonnes = [...trafique.colonnes, 'Mot de passe']; trafique.lignes = trafique.lignes.map((l) => [...l, MDP]);
  assert.ok(!JSON.stringify(comparaisonWord(trafique, liste)).includes(MDP));
  // cellule gardée qui ressemble à un secret : masquée sur le PC
  const fuite = enDocx({ titre: 't', colonnes: ['Site', 'Identifiant'], lignes: [['Banque Fausse', `mot de passe : ${MDP}`]] }).contenu;
  assert.ok(!JSON.stringify(releveDuWord(fuite)).includes(MDP));
});

test('COL14 Word : la colonne Description n’est jamais comparée ni signalée', () => {
  const liste = liste1();
  // ecartsWord sur un Word à 7 colonnes : Description différente = aucun écart
  const ex = extractionWord(liste, { [liste[0].id]: 'Description de l’outil' });
  const lignes = [ex.colonnes, ...ex.lignes.map((l) => [...l.slice(0, 6), 'autre remarque dans le Word'])];
  assert.deepEqual(ecartsWord(lignes, ex), []);
  // Word de Franck avec sa Description : jamais relue en texte, jamais dans le relevé, jamais dans les écarts
  const r = releveDuWord(wordDeFranck(liste));
  assert.ok(!r.colonnes.includes('Description'));
  assert.ok(!JSON.stringify(r).includes('remarque de Franck'));
  const avecDesc = { ...releveDe(liste) }; avecDesc.colonnes = [...avecDesc.colonnes, 'Description']; avecDesc.lignes = avecDesc.lignes.map((l) => [...l, 'remarque très différente']);
  const c = /** @type {any} */ (comparaisonWord(avecDesc, liste));
  assert.deepEqual(c.ecarts, []);
  assert.ok(!JSON.stringify(c).includes('remarque très différente'));
  // une colonne de l'outil absente du Word est un écart (jamais « aucun écart » sur une comparaison incomplète)
  const sansMode = releveDuWord(enDocx({ titre: 't', colonnes: ['Site', 'Identifiant', 'Description'], lignes: [['Banque Fausse', FICHE.identifiant, DESC]] }).contenu);
  assert.deepEqual(/** @type {any} */ (comparaisonWord(sansMode, liste)).ecarts.map((e) => e.colonne), ['Adresse de connexion', 'Mode de connexion', 'Module concerné', 'Source de paiement']);
});
