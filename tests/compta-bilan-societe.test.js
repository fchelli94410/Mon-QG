// Lot F3 (D114, 14/12/2026) : onglet « Bilan comptable » d'une société à l'IS (typeEntite « societeIS »), parcours en 8 étapes
// (api/_compta_bilan.js › etapesBilanSociete, etatBilanSociete) et son affichage (public/compta-comptable.js). Écrit avant le code.
// Année close : réglages réels de la société (décision signée, grand livre, liasse lus), comme tests/d72-2025-bloquant.test.js.
// Année en cours : données inventées (aucun chiffre de Franck).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { etapesBilanSociete, etatBilan, ETATS } from '../api/_compta_bilan.js';
import { chiffresSociete } from '../api/_config.js';
const require = createRequire(import.meta.url);
require('../public/compta-ui.js');
require('../public/compta-comptable.js');
const ui = globalThis.ComptaUI;
const vue = globalThis.ComptaVues.comptable;

const FCI = chiffresSociete('fci'), CHELSY = chiffresSociete('chelsy');
const CLOSE = Number(Object.keys(FCI.approbation.decisionsLues).find((a) => /^\d{4}$/.test(a))); // année décidée (signée)
const EN_COURS = CLOSE + 1, AUJ = `${EN_COURS}-12-14`;
const IDS = ['papiers', 'ecritures', 'coupure', 'tva', 'is', 'liasse', 'approbation', 'greffe'];
const VALIDES = Object.values(ETATS);
const mots = (s) => String(s).trim().split(/ +/).filter(Boolean).length; // espaces insécables (montants) : un seul mot
const par = (l, id) => l.find((e) => e.id === id);
const txt = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|\s+/g, ' ');
const copie = (o) => JSON.parse(JSON.stringify(o));

function formeValide(l) {
  assert.deepEqual(l.map((e) => e.id), IDS);
  for (const e of l) {
    assert.ok(VALIDES.includes(e.etat), `${e.id} : état ${e.etat}`);
    assert.ok(String(e.source || '').trim().length > 5, `${e.id} : source vide`);
    assert.ok(String(e.titre || '').trim(), `${e.id} : titre vide`);
    assert.ok(mots(e.detail) <= 10, `${e.id} : phrase trop longue (${mots(e.detail)} mots) : ${e.detail}`);
  }
}

// ---------- Année close : pièces du cabinet lues ----------
test('année close : 8 étapes « fait » avec la pièce du cabinet, sauf le greffe « à vérifier » sans certificat lu', () => {
  const l = etapesBilanSociete({ an: CLOSE, auj: AUJ, cfg: FCI });
  formeValide(l);
  for (const e of l.filter((x) => x.id !== 'greffe')) assert.equal(e.etat, ETATS.fait, `${e.id} : ${e.detail} (${e.source})`);
  const g = par(l, 'greffe');
  assert.equal(FCI.greffe.depotsLus[String(CLOSE)].certificat, null, 'prémisse : certificat de dépôt pas lu');
  assert.equal(g.etat, ETATS.aVerifier); assert.match(g.detail, /certificat/i);
  assert.match(par(l, 'approbation').detail, /04\/06\/2026/); // date de la décision signée (lue)
  assert.match(par(l, 'approbation').source, /Décision affectation/);
  assert.match(par(l, 'ecritures').source, /Grand livre/i);
  assert.match(par(l, 'liasse').source, /Bilan/);
  assert.match(par(l, 'is').detail, /31\s825/); // résultat fiscal lu dans la liasse (2033-B)
});

test('aucun « fait » sans pièce lue : grand livre, liasse ou décision absents = « à vérifier »', () => {
  const sansGL = copie(FCI); delete sansGL.liasse.annees[String(CLOSE)].balance;
  const a = etapesBilanSociete({ an: CLOSE, auj: AUJ, cfg: sansGL });
  formeValide(a);
  for (const id of ['papiers', 'ecritures', 'coupure', 'tva']) assert.equal(par(a, id).etat, ETATS.aVerifier, id);
  const sansLiasse = copie(FCI); delete sansLiasse[`annee${CLOSE}`];
  const b = etapesBilanSociete({ an: CLOSE, auj: AUJ, cfg: sansLiasse });
  formeValide(b);
  for (const id of ['is', 'liasse']) assert.equal(par(b, id).etat, ETATS.aVerifier, id);
  // décision signée dont le montant diffère du grand livre : écritures à vérifier (jamais un « fait » muet)
  const ecart = copie(FCI); ecart.approbation.decisionsLues[String(CLOSE)].resultat += 1;
  assert.equal(par(etapesBilanSociete({ an: CLOSE, auj: AUJ, cfg: ecart }), 'ecritures').etat, ETATS.aVerifier);
  // certificat et date lus : greffe « fait »
  const depose = copie(FCI); Object.assign(depose.greffe.depotsLus[String(CLOSE)], { etat: 'depose', date: `${CLOSE + 1}-07-10`, certificat: 'certificat.pdf' });
  const g = par(etapesBilanSociete({ an: CLOSE, auj: AUJ, cfg: depose }), 'greffe');
  assert.equal(g.etat, ETATS.fait); assert.match(g.detail, /10\/07/);
});

// ---------- Année en cours ----------
const declOk = (x = {}) => ({
  an: EN_COURS, a: { cases: {} }, source: { type: 'tenue', nom: 'FEC produit' }, provisoire: true, erreurs: [],
  releves: { jusquau: `${EN_COURS}-10-31`, comptes: [{ compte: '512001', jusquau: `${EN_COURS}-10-31`, nombre: 10 }], aClasser: [] },
  coupure: { repris: [{ compte: '486000', solde: 100 }], nonRepris: [], anciens: [], source: 'grand livre lu' },
  suivi: { tva: { ok: true, assujettie: true, points: [] }, deficits: { ok: true, points: [] }, greffe: { ok: true, points: [] } },
  annuel: { fec: { ok: true, controles: [] }, bloquants: [], tva: { etat: 'inconnu', ok: null, points: [{ titre: 'TVA : aucune déclaration chargée', detail: 'x' }] } },
  ...x
});
const papiersOk = { total: { manque: 0 }, banque: { aJustifier: [], comptesManquants: [] }, erreurs_lecture: [] };

test('année en cours : étapes 1 à 5 « en cours » ou « à vérifier » selon les données, 6 à 8 « à faire »', () => {
  const l = etapesBilanSociete({ an: EN_COURS, auj: AUJ, cfg: FCI, decl: declOk(), papiers: papiersOk });
  formeValide(l);
  for (const id of IDS.slice(0, 5)) assert.ok([ETATS.enCours, ETATS.aVerifier].includes(par(l, id).etat), `${id} : ${par(l, id).etat}`);
  for (const id of IDS.slice(5)) assert.equal(par(l, id).etat, ETATS.aFaire, id);
  assert.equal(par(l, 'papiers').etat, ETATS.enCours);
  assert.equal(par(l, 'ecritures').etat, ETATS.enCours);
  // D111 : la reprise au 1er janvier des écritures de fin d'année d'avant est faite ; la fin d'année reste à faire
  const c = par(l, 'coupure');
  assert.equal(c.etat, ETATS.enCours); assert.match(c.detail, /1er janvier/); assert.match(c.detail, /fin d’année/);
  assert.equal(par(l, 'tva').etat, ETATS.aVerifier, 'déclarations de TVA de l’année pas chargées');
  assert.match(par(l, 'approbation').detail, /associé unique/); assert.match(par(l, 'approbation').detail, new RegExp(`30/06/${EN_COURS + 1}`));
  assert.ok(l.every((e) => e.etat !== ETATS.fait), 'année pas finie : rien de « fait »');
});

test('année en cours : données manquantes ou en panne = « à vérifier », jamais « en cours » ni « fait »', () => {
  const sans = etapesBilanSociete({ an: EN_COURS, auj: AUJ, cfg: FCI, decl: null, declErreur: 'lecture trop longue', papiers: null, papiersErreur: 'OneDrive' });
  formeValide(sans);
  for (const id of IDS.slice(0, 5)) assert.equal(par(sans, id).etat, ETATS.aVerifier, id);
  for (const id of IDS.slice(5)) assert.equal(par(sans, id).etat, ETATS.aFaire, id);
  assert.match(par(sans, 'ecritures').source, /lecture trop longue/);
  const manque = etapesBilanSociete({ an: EN_COURS, auj: AUJ, cfg: FCI, decl: declOk({ erreurs: ['ligne illisible'], coupure: { repris: [], nonRepris: [{ compte: '408100', reste: 100, raison: 'origine pas lue' }], anciens: [] } }),
    papiers: { total: { manque: 2 }, banque: { aJustifier: [{ date: 'x' }], comptesManquants: [{ compte: '512200', mois: [`${EN_COURS}-05`] }] }, erreurs_lecture: [] } });
  formeValide(manque);
  assert.equal(par(manque, 'papiers').etat, ETATS.aVerifier); assert.match(par(manque, 'papiers').detail, /2 papiers manquants/);
  assert.equal(par(manque, 'ecritures').etat, ETATS.aVerifier);
  assert.equal(par(manque, 'coupure').etat, ETATS.aVerifier); assert.match(par(manque, 'coupure').source, /408100/);
});

test('Chelsy Invest (société civile, non assujettie, sans dépôt au greffe) : même parcours, sans erreur', () => {
  for (const an of [CLOSE, EN_COURS]) {
    const l = etapesBilanSociete({ an, auj: AUJ, cfg: CHELSY, decl: null, papiers: null });
    formeValide(l);
    assert.match(par(l, 'approbation').detail, /associés/);
    assert.ok(l.every((e) => e.etat !== ETATS.fait || e.id === 'greffe'), JSON.stringify(l.map((e) => [e.id, e.etat])));
  }
});

// ---------- Vue serveur ----------
const ce = { cleCopie: (...p) => p.join('|'), copieLue: async () => ({ copieAbsente: true }), copieGardee: async () => {} };
const config = { SOCIETES_TENUES: [{ id: 'fci', typeCompta: 'societeIS' }, { id: 'chelsy', typeCompta: 'societeIS' }], LMNP: {} };

test('vue serveur, année close : parcours et résumé LUS (décision signée, liasse), sans lecture OneDrive', async () => {
  const b = await etatBilan('fci', new URLSearchParams(`an=${CLOSE}`), { ce, config, configSociete: FCI, auj: AUJ, lien: async () => null,
    at: undefined, declaration: () => { throw new Error('ne doit pas être lu'); }, papiers: () => { throw new Error('ne doit pas être lu'); } });
  assert.equal(b.type, 'societeIS'); assert.equal(b.close, true); formeValide(b.etapes);
  assert.equal(b.resume.resultat, -4142175, 'résultat de la décision signée, en centimes');
  assert.match(b.resume.source, /Décision affectation/);
  const L = Object.fromEntries(b.resume.liasse.lignes.map((x) => [x.id, x.montant]));
  assert.equal(L.resultatFiscal, -3182500); assert.equal(L.impot, 0); assert.equal(L.deficitsAvant, 23103800);
  assert.ok(b.documents.cabinet.length >= 2 && b.documents.cabinet.every((d) => d.titre && d.source));
});

test('vue serveur, année en cours : lit la déclaration et les papiers (injectés), panne = « à vérifier »', async () => {
  const deps = { ce, config, configSociete: FCI, auj: AUJ, at: 'jeton', lien: async () => null,
    declaration: async () => declOk(), papiers: async () => papiersOk };
  const b = await etatBilan('fci', new URLSearchParams(`an=${EN_COURS}`), deps);
  formeValide(b.etapes); assert.equal(b.close, false); assert.equal(b.resume, null);
  assert.equal(par(b.etapes, 'coupure').etat, ETATS.enCours);
  const lent = await etatBilan('fci', new URLSearchParams(`an=${EN_COURS}`), { ...deps, declaration: () => new Promise(() => {}), delaiMs: 20 });
  assert.equal(par(lent.etapes, 'ecritures').etat, ETATS.aVerifier); assert.match(par(lent.etapes, 'ecritures').source, /trop longue/);
  assert.equal((await etatBilan('fci', new URLSearchParams(`an=${EN_COURS}`), { ...deps, at: null })).erreur.length > 0, true);
  // entité sans type : message inchangé
  assert.equal((await etatBilan('autre', new URLSearchParams(''), { ...deps })).parcours, null);
});

// ---------- Écran ----------
test('écran : parcours en 8 étapes, résumé de l’année close, sources et anciennes pages repliées', async () => {
  const b = await etatBilan('fci', new URLSearchParams(`an=${CLOSE}`), { ce, config, configSociete: FCI, auj: AUJ, lien: async () => null });
  const h = vue({ id: 'fci', nom: 'Société', type: 'societeIS' }, { annee: CLOSE, _bilan: b }, ui), t = txt(h);
  assert.match(t, new RegExp(`Parcours du bilan ${CLOSE}`)); assert.match(t, /8 étapes/);
  for (const e of b.etapes) assert.ok(t.includes(e.detail.replace(/\s+/g, ' ')), e.id);
  assert.match(t, /−\s?41\s421,75\s€/); assert.match(t, /Résultat fiscal/);
  assert.match(h, /<summary>Sources<\/summary>/);
  assert.match(h, /<summary>Fichiers pour le cabinet<\/summary>[\s\S]*data-lien="\/societe.html\?s=fci&amp;o=declaration"/);
  assert.doesNotMatch(h, /Parcours en 6 étapes|Registre des recettes/);
  // étape « en cours » de l'année en cours
  const c = await etatBilan('fci', new URLSearchParams(`an=${EN_COURS}`), { ce, config, configSociete: FCI, auj: AUJ, at: 'j', lien: async () => null, declaration: async () => declOk(), papiers: async () => papiersOk });
  const t2 = txt(vue({ id: 'fci', type: 'societeIS' }, { annee: EN_COURS, _bilan: c }, ui));
  assert.match(t2, /en cours jusqu’au 31\/12/); assert.doesNotMatch(t2, /Résumé du bilan/);
  // Chelsy et lecture en cours : rendus sans erreur, pages existantes à portée
  const ch = await etatBilan('chelsy', new URLSearchParams(`an=${EN_COURS}`), { ce, config, configSociete: CHELSY, auj: AUJ, at: 'j', lien: async () => null, declaration: async () => null, papiers: async () => null });
  formeValide(ch.etapes);
  assert.match(txt(vue({ id: 'chelsy', type: 'societeIS' }, { annee: EN_COURS, _bilan: ch }, ui)), /Parcours du bilan/);
  assert.match(vue({ id: 'chelsy', type: 'societeIS' }, { annee: EN_COURS, _bilan: { _enCours: true } }, ui), /societe.html\?s=chelsy/);
  // texte échappé
  const x = vue({ id: 'fci', type: 'societeIS' }, { annee: CLOSE, _bilan: { ...b, etapes: b.etapes.map((e) => ({ ...e, detail: '<script>' })) } }, ui);
  assert.doesNotMatch(x, /<script>/);
});
