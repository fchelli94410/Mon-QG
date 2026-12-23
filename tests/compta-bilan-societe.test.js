// Lot F3 (D114, 14/12/2026) : onglet « Bilan comptable » d'une société à l'IS (typeEntite « societeIS »), parcours en 8 étapes
// (api/_compta_bilan_societe.js › etapesBilanSociete, etatBilanSociete) et son affichage (public/compta-comptable.js). Écrit avant le code.
// Année close : réglages réels de la société (décision signée, grand livre, liasse lus), comme tests/d72-2025-bloquant.test.js.
// Année en cours : données inventées (aucun chiffre de Franck).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { etatBilan, ETATS } from '../api/_compta_bilan.js';
import { etapesBilanSociete } from '../api/_compta_bilan_societe.js';
import { chiffresSociete } from '../api/_config.js';
import { testVraisSocietes } from './aide-reglages-prives.js';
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
testVraisSocietes('année close : étapes « fait » avec la pièce du cabinet, sauf TVA (déclarations pas lues) et greffe (certificat pas lu)', () => {
  const l = etapesBilanSociete({ an: CLOSE, auj: AUJ, cfg: FCI });
  formeValide(l);
  for (const e of l.filter((x) => !['tva', 'greffe'].includes(x.id))) assert.equal(e.etat, ETATS.fait, `${e.id} : ${e.detail} (${e.source})`);
  assert.equal(par(l, 'papiers').detail, 'Grand livre du cabinet lu.'); // relecture F3 (FAIBLE 6) : rien de supposé sur les papiers
  const g = par(l, 'greffe');
  assert.equal(FCI.greffe.depotsLus[String(CLOSE)].certificat, null, 'prémisse : certificat de dépôt pas lu');
  // relecture F3 (FAIBLE 4) : dépôt seulement « indice » (fiche publique), jamais « dépôt lu »
  assert.equal(FCI.greffe.depotsLus[String(CLOSE)].etat, 'indice', 'prémisse : indice de dépôt');
  assert.equal(g.etat, ETATS.aVerifier); assert.equal(g.detail, 'Certificat de dépôt au greffe à fournir.'); // D115 (F5, B10) : plus de « probable »
  assert.match(g.source, /^indice : /); assert.doesNotMatch(g.source, /dépôt lu/);
  // relecture F3 (MOYEN 2) : comptes 445 en ordre mais aucune déclaration de TVA lue = « à vérifier » (contrôle non circulaire)
  const t = par(l, 'tva');
  assert.equal(t.etat, ETATS.aVerifier); assert.match(t.detail, new RegExp(`Copies des déclarations de TVA ${CLOSE} à ajouter \\(à vérifier\\)`)); // D115 (F5)
  assert.match(t.source, /comptes 445 du grand livre en ordre ; à fournir : les déclarations de TVA de l’année/);
  assert.equal(par(etapesBilanSociete({ an: CLOSE, auj: AUJ, cfg: FCI, rapprochementTVA: { etat: 'egal', ok: true, points: [] } }), 'tva').etat, ETATS.fait, 'déclarations chargées et égales');
  assert.equal(par(etapesBilanSociete({ an: CLOSE, auj: AUJ, cfg: FCI, rapprochementTVA: { etat: 'ecart', ok: false, points: [] } }), 'tva').etat, ETATS.aVerifier);
  // relecture F3 (FAIBLE 9) : titres sans numéro de formulaire ; le numéro reste dans la source
  for (const e of l) assert.doesNotMatch(e.titre, /\d{4}/, e.titre);
  assert.equal(par(l, 'liasse').titre, 'Déclaration des comptes'); assert.match(par(l, 'liasse').source, /2065/);
  assert.ok(l.every((e) => !/arrêtés/.test(e.detail)));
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
  // relecture F3 (MOYEN 3) : clôture « fait » seulement si les écritures de fin d'année sont lues (source)
  const sansCoupure = copie(FCI); delete sansCoupure.liasse.annees[String(CLOSE)].coupure;
  assert.equal(par(etapesBilanSociete({ an: CLOSE, auj: AUJ, cfg: sansCoupure }), 'coupure').etat, ETATS.aVerifier);
  const coupureSansSource = copie(FCI); delete coupureSansSource.liasse.annees[String(CLOSE)].coupure.source;
  assert.equal(par(etapesBilanSociete({ an: CLOSE, auj: AUJ, cfg: coupureSansSource }), 'coupure').etat, ETATS.aVerifier);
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

test('année en cours : étapes 1 à 5 « en cours » ou « à vérifier » selon les données, 6 à 8 « plus tard » (D115)', () => {
  const l = etapesBilanSociete({ an: EN_COURS, auj: AUJ, cfg: FCI, decl: declOk(), papiers: papiersOk });
  formeValide(l);
  for (const id of IDS.slice(0, 5)) assert.ok([ETATS.enCours, ETATS.aVerifier].includes(par(l, id).etat), `${id} : ${par(l, id).etat}`);
  for (const id of IDS.slice(5)) assert.equal(par(l, id).etat, ETATS.plusTard, id); // D115 (F5, B2) : pas encore ouvertes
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
  for (const id of IDS.slice(5)) assert.equal(par(sans, id).etat, ETATS.plusTard, id);
  assert.match(par(sans, 'ecritures').source, /lecture trop longue/);
  const manque = etapesBilanSociete({ an: EN_COURS, auj: AUJ, cfg: FCI, decl: declOk({ erreurs: ['ligne 12 : compte illisible'], coupure: { repris: [], nonRepris: [{ compte: '408100', reste: 100, raison: 'origine pas lue' }], anciens: [] } }),
    papiers: { total: { manque: 2 }, banque: { aJustifier: [{ date: 'x' }], comptesManquants: [{ compte: '512200', mois: [`${EN_COURS}-05`] }] }, erreurs_lecture: [] } });
  formeValide(manque);
  // D115 (F5, B2) : papiers manquants et erreurs d'écritures = « à faire » (la vraie chose à faire), même en cours d'année
  assert.equal(par(manque, 'papiers').etat, ETATS.aFaire); assert.match(par(manque, 'papiers').detail, /2 papiers manquants/);
  assert.equal(par(manque, 'ecritures').etat, ETATS.aFaire); assert.match(par(manque, 'ecritures').detail, /^1 erreur à corriger : une ligne illisible\.$/); // D117 (B-2) : erreur connue dite en mots courts
  const deux = etapesBilanSociete({ an: EN_COURS, auj: AUJ, cfg: FCI, decl: declOk({ erreurs: ['x'], releves: { ...declOk().releves, aClasser: [{}] } }), papiers: papiersOk });
  assert.equal(par(deux, 'ecritures').detail, '1 erreur à corriger, 1 opération à ranger.', 'D115 (I4) : les deux choses dites ensemble');
  assert.equal(par(manque, 'coupure').etat, ETATS.aVerifier); assert.match(par(manque, 'coupure').source, /408100/);
});

test('Chelsy Invest (société civile, non assujettie, sans dépôt au greffe) : même parcours, sans erreur', () => {
  const l = etapesBilanSociete({ an: EN_COURS, auj: AUJ, cfg: CHELSY, decl: null, papiers: null });
  formeValide(l);
  assert.match(par(l, 'approbation').detail, /associés/);
  assert.ok(l.every((e) => e.etat !== ETATS.fait), JSON.stringify(l.map((e) => [e.id, e.etat])));
  // relecture F3 (FAIBLE 5) puis D119 (C2) : pas de dépôt au greffe = état « sans objet », avec la raison lue dans les réglages
  const g = par(l, 'greffe');
  assert.equal(g.etat, ETATS.sansObjet); assert.match(g.detail, /pas de dépôt des comptes\.$/);
  assert.ok(g.source.includes(CHELSY.greffe.raison) && g.source.includes(CHELSY.greffe.source), g.source);
});

// relecture F3 (MOYEN 1) : liasse de l'année lue chez le cabinet, décision signée pas lue = année « établie par le cabinet »
// D118 (C1, 14/12) : le PV signé de Chelsy 2025 est lu (config) ; la règle « établie par le cabinet » reste testée sur une copie sans lui
const CH_ETABLI = (() => { const c = copie(CHELSY); delete c.approbation.decisionsLues; return c; })();
testVraisSocietes('année établie par le cabinet (liasse lue, décision signée pas lue) : règles de l’année close, approbation à fournir', () => {
  const CHELSY = CH_ETABLI;
  assert.ok(!(CHELSY.approbation.decisionsLues || {})[String(CLOSE)], 'prémisse : décision signée pas lue');
  assert.ok(CHELSY[`annee${CLOSE}`].source, 'prémisse : liasse de Chelsy lue');
  const l = etapesBilanSociete({ an: CLOSE, auj: AUJ, cfg: CHELSY, decl: null, papiers: null });
  formeValide(l);
  // D118 : écritures de fin 2025 de Chelsy lues (liasse.annees.2025.coupure.source) : clôture « fait » (règle M3)
  const etats = Object.fromEntries(l.map((e) => [e.id, e.etat]));
  assert.deepEqual(etats, { papiers: ETATS.fait, ecritures: ETATS.aVerifier, coupure: ETATS.fait, tva: ETATS.aVerifier, is: ETATS.fait, liasse: ETATS.fait, approbation: ETATS.aVerifier, greffe: ETATS.sansObjet });
  assert.equal(par(l, 'papiers').detail, 'Grand livre du cabinet lu.');
  const lia = par(l, 'liasse'); assert.match(lia.source, /2025 - Bilan - Chelsy Invest\.pdf/);
  for (const e of l) assert.doesNotMatch(e.detail, /déposer|à faire/i, `${e.id} : ${e.detail}`);
  // échéance du 30/06 dépassée sans pièce = « en retard »
  const ap = par(l, 'approbation');
  assert.match(ap.detail, /^En retard/); assert.match(ap.detail, /décision signée pas lue, à fournir/i);
  assert.match(ap.source, new RegExp(`30/06/${CLOSE + 1}`));
  const avant = par(etapesBilanSociete({ an: CLOSE, auj: `${CLOSE + 1}-03-01`, cfg: CHELSY }), 'approbation');
  assert.equal(avant.etat, ETATS.aVerifier); assert.doesNotMatch(avant.detail, /retard/i); assert.match(avant.detail, /pas lue/);
  assert.match(par(l, 'tva').detail, /à confirmer/); // non assujettie, pas confirmée au SIE
  // règle générale (pas de nom de société) : FCI sans sa décision signée suit le même parcours
  const sansDec = copie(FCI); delete sansDec.approbation.decisionsLues[String(CLOSE)];
  const f = etapesBilanSociete({ an: CLOSE, auj: AUJ, cfg: sansDec, decl: null, papiers: null });
  formeValide(f);
  assert.equal(par(f, 'liasse').etat, ETATS.fait); assert.equal(par(f, 'coupure').etat, ETATS.fait); assert.equal(par(f, 'is').etat, ETATS.fait);
  assert.equal(par(f, 'approbation').etat, ETATS.aVerifier); assert.match(par(f, 'approbation').detail, /^En retard/);
  assert.equal(par(f, 'ecritures').etat, ETATS.aVerifier, 'grand livre sans décision signée à comparer');
});

// relecture F3 (FAIBLE 8) : délai de dépôt au greffe lu dans les réglages, jamais une valeur par défaut
test('greffe de l’année ouverte : délai absent des réglages = « à vérifier » ; dépôt valant approbation dit', () => {
  const l = etapesBilanSociete({ an: EN_COURS, auj: AUJ, cfg: FCI, decl: declOk(), papiers: papiersOk });
  const g = par(l, 'greffe');
  assert.equal(g.etat, ETATS.plusTard); assert.match(g.source, /1 mois après l’approbation \(2 en ligne\)/); // D115 : année pas finie
  assert.match(g.source, /vaut approbation/);
  const sansDelai = copie(FCI); delete sansDelai.greffe.delaiDepot;
  const g2 = par(etapesBilanSociete({ an: EN_COURS, auj: AUJ, cfg: sansDelai, decl: declOk(), papiers: papiersOk }), 'greffe');
  assert.equal(g2.etat, ETATS.aVerifier); assert.match(g2.detail, /délai/i);
  const demi = copie(FCI); delete demi.greffe.delaiDepot.moisEnLigne;
  assert.equal(par(etapesBilanSociete({ an: EN_COURS, auj: AUJ, cfg: demi, decl: declOk(), papiers: papiersOk }), 'greffe').etat, ETATS.aVerifier);
});

// ---------- Vue serveur ----------
const ce = { cleCopie: (...p) => p.join('|'), copieLue: async () => ({ copieAbsente: true }), copieGardee: async () => {} };
const config = { SOCIETES_TENUES: [{ id: 'fci', typeCompta: 'societeIS' }, { id: 'chelsy', typeCompta: 'societeIS' }], LMNP: {} };

testVraisSocietes('vue serveur, année close : parcours et résumé LUS (décision signée, liasse), sans lecture OneDrive', async () => {
  const b = await etatBilan('fci', new URLSearchParams(`an=${CLOSE}`), { ce, config, configSociete: FCI, auj: AUJ, lien: async () => null,
    at: undefined, declaration: () => { throw new Error('ne doit pas être lu'); }, papiers: () => { throw new Error('ne doit pas être lu'); } });
  assert.equal(b.type, 'societeIS'); assert.equal(b.close, true); formeValide(b.etapes);
  assert.equal(b.resume.resultat, -4142175, 'résultat de la décision signée, en centimes');
  assert.match(b.resume.source, /Décision affectation/);
  const L = Object.fromEntries(b.resume.liasse.lignes.map((x) => [x.id, x.montant]));
  assert.equal(L.resultatFiscal, -3182500); assert.equal(L.impot, 0); assert.equal(L.deficitsAvant, 23103800);
  assert.ok(b.documents.cabinet.length >= 2 && b.documents.cabinet.every((d) => d.titre && d.source));
});

test('vue serveur, année établie par le cabinet : rien relu sur OneDrive, pièces du cabinet listées', async () => {
  const b = await etatBilan('chelsy', new URLSearchParams(`an=${CLOSE}`), { ce, config, configSociete: CH_ETABLI, auj: AUJ, lien: async () => null,
    at: undefined, declaration: () => { throw new Error('ne doit pas être lu'); }, papiers: () => { throw new Error('ne doit pas être lu'); } });
  assert.equal(b.close, false); assert.equal(b.etabli, true); formeValide(b.etapes);
  assert.equal(par(b.etapes, 'liasse').etat, ETATS.fait); assert.equal(b.resume, null);
  assert.ok(b.documents.cabinet.some((d) => d.id === 'liasse') && !b.documents.cabinet.some((d) => d.id === 'decision'));
  const t = txt(vue({ id: 'chelsy', type: 'societeIS' }, { annee: CLOSE, _bilan: b }, ui));
  assert.match(t, /établis par le cabinet/); assert.doesNotMatch(t, /en cours jusqu’au/);
});

testVraisSocietes('D118 : Chelsy, PV signé lu = année close, résultat du PV, rien relu sur OneDrive', async () => {
  const b = await etatBilan('chelsy', new URLSearchParams(`an=${CLOSE}`), { ce, config, configSociete: CHELSY, auj: AUJ, lien: async () => null,
    at: undefined, declaration: () => { throw new Error('ne doit pas être lu'); }, papiers: () => { throw new Error('ne doit pas être lu'); } });
  assert.equal(b.close, true); formeValide(b.etapes);
  assert.equal(b.resume.resultat, 434876);
  assert.match(b.resume.source, /PV AG approbation comptes/);
  assert.equal(par(b.etapes, 'approbation').etat, ETATS.fait);
  assert.equal(par(b.etapes, 'coupure').etat, ETATS.fait, 'écritures de fin 2025 lues (coupure.source)');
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
testVraisSocietes('écran : parcours en 8 étapes, résumé de l’année close, sources et anciennes pages repliées', async () => {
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
