// Lot A58d (action 58) : immeubles non cédés, prouvés par les avis de taxe foncière N et N+1, les appels de copropriété, la banque et le FEC.
// Fiche : docs/lancements/LOT-A58d.json. Données INVENTÉES (dépôt public) : aucun nom, adresse, base ni montant réel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { immeublesSur, lireAvis, lireLots, textesImmeubles } from '../compta/preuves/immeubles-cedes.js';
import { cessionsLmnp } from '../compta/preuves/cessions.js';
import { finLmnpBase } from '../compta/preuves/fin-lmnp.js';

const FIN = createRequire(import.meta.url)('../config/fin-lmnp.json');
const AN = 2031; // année inventée
const avis = (/** @type {number} */ an, /** @type {any} */ o = {}) => `   AVIS_TF_RG\n   VILLE-SUR-ZORG\n   ZORGLUB ALBERT\n   221   Date limite de paiement : 15/10/${an}\nLes taux sont votés chaque année.\n${o.titulaire ?? 'MABC12 PROPRIETAIRE   ZORGLUB ALBERT JULES'}\n   11,11   0,222   3,33\n   11,12   0,223   3,34\n${(o.locaux ?? [['7P AV DES ACACIAS', 100], ['9 BD DES ACACIAS', 900]]).map(([a, b]) => `   ${a}\n   ${b}   ${b}   ${b}\n   50   1   2   53\n`).join('')}   +0,10   0   -1,20\nPour assurer la compensation\n   UNE LIGNE EN CAPITALES\n`; // inventé
const APPEL = { nom: 'M. ZORGLUB Albert', rue: '9 boulevard des Acacias', lots: 'Lots : Parking (Lot 31) ; Appartement (Lot 8)', fin: '' };
const appel = (/** @type {string} */ emis, /** @type {string} */ du, /** @type {any} */ o = {}) => { const a = { ...APPEL, ...o }; return `   ${a.nom}\n Ville, le ${emis}\n   APPEL DE FONDS\nAdresse de la copropriété : ${a.rue}\n${a.lots}\n   Des provisions pour charges courantes : 12,34 €\n   Période du ${du} au 31/12\n   02/01/${AN - 1}   VIR ZORGLUB LOT 999   10,00\n${a.fin}`; }; // inventé
const PREUVES = { avis_suivant: 'tf2', debut: { empreinte: 'ap1', emis: `${AN - 1}-12-18`, du: `${AN}-01-01` }, suivant: { empreinte: 'ap2', emis: `${AN + 1}-02-15`, du: `${AN + 1}-03-01` } };
const T1 = [`18/12/${AN - 1}`, `01/01/${AN}`], T2 = [`15/02/${AN + 1}`, `01/03/${AN + 1}`];
const TEXTES = { tf1: avis(AN), tf2: avis(AN + 1, { locaux: [['7P AV DES ACACIAS', 101], ['9 BD DES ACACIAS', 910]] }), ap1: appel(T1[0], T1[1]), ap2: appel(T2[0], T2[1]) };
const tx = (/** @type {any} */ o) => new Map(Object.entries(o).filter(([, t]) => t != null).map(([k, t]) => [k, typeof t === 'string' ? { texte: t, complet: true } : t]));
const pie = (/** @type {any} */ o = {}) => ({ type: 'avis-impot', bien: 'bien-x', empreinte_fichier: 'tf1', date: `${AN}-08-07`, ...o });
const CES = { statut_vente: 'aucun-credit-de-vente', raisons: [], sorties: [], compteurs: { autres_non_classes: 3 } };
const juger = (/** @type {any} */ textes = {}, /** @type {any} */ o = {}) => immeublesSur({ an: AN, biens: ['bien-x'], pieces: [pie()], cessions: CES, suivantes: [{ libelle: 'LOYER', montant: 5 }], cfg: { ...FIN.immeubles, preuves: { [AN]: { 'bien-x': { ...PREUVES, ...o.preuves } } } }, textes: tx({ ...TEXTES, ...textes }), ...o });
const raisons = (/** @type {any} */ t, /** @type {any} */ o) => juger(t, o).immeubles[0].raisons;

test('A58d-1 : tout concorde (deux adresses, deux lots, syndic différent) : non-cede ; meubles à prouver ; jamais « aucune cession »', () => {
  const r = juger({ ap2: appel(T2[0], T2[1], { lots: ' N° Lot   Ent.   Type de lot   Tant.\n 8   -   APPARTEMENT\n 031   -   PARKING\n Base de calcul' }) });
  assert.deepEqual(r.immeubles, [{ bien: 'bien-x', statut: 'non-cede', raisons: [], preuves: { avis: ['tf1'], avis_suivant: 'tf2', copropriete_debut: 'ap1', copropriete_suivante: 'ap2' } }]);
  assert.equal(r.statut, 'aucun-immeuble-cede'); assert.equal(r.banque_suivante, 'lue');
  assert.deepEqual(r.meubles, { statut: 'a-prouver', raison: 'inventaire-absent' });
  assert.deepEqual(r.compteurs, { immeubles: 1, non_cedes: 1, autres_non_classes: 3 });
  assert.match(r.regle, /vente de la fin de N pas encore connue du syndic ni du cadastre/);
  assert.equal(juger({}, { suivantes: null }).banque_suivante, 'non-lue'); assert.deepEqual(raisons({}, { suivantes: null }), []); assert.equal(juger({}, { suivantes: [] }).banque_suivante, 'vide');
});

test('A58d-2 : bien sans syndic : sans-copropriete, l\'avis N+1 seul ne suffit jamais ; les autres biens restent jugés', () => {
  assert.deepEqual(raisons({}, { preuves: { debut: undefined, suivant: undefined } }), ['sans-copropriete']);
  assert.deepEqual(raisons({}, { preuves: { suivant: undefined } }), ['sans-copropriete']);
  const cfg = { ...FIN.immeubles, preuves: { [AN]: { 'bien-x': PREUVES, 'bien-y': { avis_suivant: 'tf4' } } } };
  const r = juger({ tf3: avis(AN), tf4: avis(AN + 1) }, { biens: ['bien-x', 'bien-y'], pieces: [pie(), pie({ bien: 'bien-y', empreinte_fichier: 'tf3' })], cfg });
  assert.deepEqual(r.immeubles.map((/** @type {any} */ x) => [x.statut, x.raisons]), [['non-cede', []], ['a-prouver', ['sans-copropriete']]]);
  assert.equal(r.statut, 'a-prouver'); assert.equal(r.compteurs.non_cedes, 1);
});

test('A58d-3 : avis N+1 : base en baisse, adresse absente ou imprimée moins de fois, redevable, numéro, partage, second titulaire', () => {
  const b = (/** @type {any} */ locaux) => raisons({ tf2: avis(AN + 1, { locaux }) });
  assert.deepEqual(b([['7P AV DES ACACIAS', 100], ['9 BD DES ACACIAS', 899]]), ['base-en-baisse']);
  assert.deepEqual(b([['9 BD DES ACACIAS', 910]]), ['adresse-absente']);
  assert.deepEqual(b([['7P AV DES ACACIAS', 100], ['9 BD DES ACACIAS', 900], ['3 RUE NEUVE', 5]]), [], 'un achat ne gêne pas');
  const deux = [['9 BD DES ACACIAS', 300], ['9 BD DES ACACIAS', 900]];
  assert.deepEqual(raisons({ tf1: avis(AN, { locaux: deux }), tf2: avis(AN + 1, { locaux: [['9 BD DES ACACIAS', 910]] }) }), ['adresse-absente']);
  assert.deepEqual(raisons({ tf1: avis(AN, { locaux: deux }), tf2: avis(AN + 1, { locaux: [['9 BD DES ACACIAS', 910], ['9 BD DES ACACIAS', 299]] }) }), ['base-en-baisse']);
  const t = (/** @type {string} */ titulaire) => raisons({ tf2: avis(AN + 1, { titulaire }) });
  assert.deepEqual(t('MABC12 PROPRIETAIRE   ZORGLUB PAUL'), ['redevable-different']);
  assert.deepEqual(t('MXYZ99 PROPRIETAIRE   ZORGLUB ALBERT JULES'), ['redevable-different']);
  for (const x of ['MABC12 USUFRUITIER   ZORGLUB ALBERT JULES', 'MABC12 NU-PROPRIETAIRE   ZORGLUB ALBERT JULES', 'MABC12 PROPRIETAIRE/INDIVISION   ZORGLUB ALBERT JULES', 'MABC12 PROPRIETAIRE   ZORGLUB ALBERT JULES\nMDEF34 PROPRIETAIRE   ZORGLUB PAUL'])
    assert.ok(t(x).includes('droit-partage'), x);
  assert.deepEqual(t('MABC12 PROPRIETAIRE   ZORGLUB ALBERT JULES\n   ZORGLUB PAUL'), ['avis-suivant-non-reconnu'], 'second nom sans mention');
  const n1 = (/** @type {any} */ locaux) => raisons({ tf1: avis(AN, { locaux }), tf2: avis(AN + 1, { locaux: [['9 BD DES ACACIAS', 910]] }) });
  assert.deepEqual(n1([['9 BD DES ACACIAS', 900], ['3 RUE NEUVE Bat A', 40]]), ['avis-exercice-non-reconnu'], 'adresse avec minuscule jamais perdue');
  assert.deepEqual(n1([['9 BD DES ACACIAS', '2 406']]), ['avis-exercice-non-reconnu'], 'base avec espace jamais tronquée');
});

test('A58d-4 : avis de N ou de N+1 non reconnu, absent, en double, même pièce, texte non lu', () => {
  assert.deepEqual(raisons({ tf2: avis(AN) }), ['avis-suivant-non-reconnu']);
  assert.deepEqual(raisons({ tf2: avis(AN + 1).replace('AVIS_TF_RG', 'AVIS_TH') }), ['avis-suivant-non-reconnu']);
  assert.deepEqual(raisons({ tf1: avis(AN - 1) }), ['avis-exercice-non-reconnu']);
  assert.deepEqual(raisons({ tf1: 'AVIS_TF_RG illisible' }), ['avis-exercice-non-reconnu']);
  assert.deepEqual(raisons({ tf2: avis(AN + 1) + `Date limite de paiement : 15/10/${AN}` }), ['avis-suivant-non-reconnu'], 'deux années imprimées');
  assert.ok(raisons({}, { preuves: { avis_suivant: 'tf1' } }).includes('avis-suivant-non-reconnu'));
  assert.deepEqual(raisons({}, { pieces: [] }), ['avis-exercice-absent']); assert.deepEqual(raisons({}, { pieces: null }), ['avis-exercice-absent']);
  assert.deepEqual(raisons({ th: 'AVIS TH' }, { pieces: [pie(), pie({ empreinte_fichier: 'th' })] }), [], 'taxe d\'habitation du même bien écartée');
  assert.deepEqual(raisons({ tf9: avis(AN) }, { pieces: [pie(), pie({ empreinte_fichier: 'tf9' })] }), ['avis-exercice-multiple']);
  assert.deepEqual(raisons({}, { pieces: [pie(), pie()] }), [], 'même fichier rangé deux fois');
  for (const k of ['tf1', 'tf2', 'ap1', 'ap2']) for (const v of [null, { texte: TEXTES[/** @type {'tf1'} */ (k)], complet: false }]) {
    const r = raisons({ [k]: v }); assert.ok(r.includes('texte-non-lu'), `${k} ${JSON.stringify(r)}`);
  }
});

test('A58d-5 : lots : absent, historique des paiements, zéros devant, aucun lu, tableau coupé', () => {
  const l = (/** @type {string} */ lots) => raisons({ ap2: appel(T2[0], T2[1], { lots }) });
  assert.deepEqual(l('Lots : Appartement (Lot 8)'), ['lot-absent']);
  assert.deepEqual(raisons({ ap1: appel(T1[0], T1[1], { lots: 'Total du lot 008\nTotal du lot 999' }) }), ['lot-absent'], 'le 999 de l\'historique ne compte pas');
  assert.deepEqual(l('Total du lot 0031\nGroupe de lots n° 8'), []);
  assert.deepEqual(l('immeuble de 77 lots'), ['lots-non-lus']);
  assert.deepEqual([...(lireLots('  Lot   Désignation   Tantièmes\n   99999 VILLE\n  0012   Grenier   1\n  0047   Studio   2\n   Exigible le : 15/01') || [])], [12, 47]);
  assert.equal(lireLots('  Lot   Désignation   Tantièmes\n  0012   Grenier   1\n  ####\n  0047   Studio   2\n'), null);
  for (const suite of ['0048 Garage', 'A48   Garage', 'Lot n° 48', 'Lots 12 et 48', 'lots 12 à 47']) assert.equal(lireLots(`  Lot   Désignation   Tantièmes\n  0012   Grenier   1\n  0047   Studio   2\n  ${suite}\n`), null, suite);
  assert.deepEqual([...(lireLots('Total du lot 12   9,00\n  Relevé de votre compte\n Lot n° 48\nTotal du lot 49') || [])], [12], 'le relevé des paiements ne compte pas');
  assert.equal(lireLots('  Lot   Désignation   Tantièmes\n  aucune ligne\n'), null);
});

test('A58d-6 : appel de copropriété : date, pièce d\'une autre nature, autre immeuble, nom', () => {
  assert.deepEqual(raisons({ ap2: appel(`16/02/${AN + 1}`, T2[1]) }), ['copropriete-date']);
  assert.deepEqual(raisons({ ap2: appel(T2[0], `01/04/${AN + 1}`) }), ['copropriete-date']);
  assert.ok(raisons({ ap2: TEXTES.ap1 }).includes('copropriete-date'), 'copie de l\'appel N');
  for (const [k, v] of [['suivant', { emis: `${AN}-12-20` }], ['suivant', { du: `${AN}-12-31` }], ['suivant', { emis: `${AN + 2}-01-01` }], ['suivant', { emis: 'x' }], ['debut', { emis: `${AN}-02-01` }], ['debut', { emis: `${AN - 1}-09-30` }]])
    assert.ok(raisons({}, { preuves: { [/** @type {string} */ (k)]: { .../** @type {any} */ (PREUVES)[/** @type {string} */ (k)], .../** @type {any} */ (v) } } }).includes('copropriete-date'), JSON.stringify(v));
  for (const fin of ['ÉTAT DATÉ', 'suite à la mutation du lot', 'Vendeur : X', 'acquéreur', 'ancien copropriétaire']) assert.deepEqual(raisons({ ap2: appel(T2[0], T2[1], { fin }) }), ['copropriete-non-reconnue'], fin);
  for (const titre of ['RÉGULARISATION DES CHARGES', 'RÉGULARISATION DES CHARGES, porté sur votre prochain appel de fonds', 'RELEVÉ DE COMPTE\nAPPEL DE FONDS', 'DÉCOMPTE VENTE DU LOT\nAPPEL DE FONDS', 'SOLDE DE COMPTE APPEL DE FONDS', 'Cession, APPEL DE FONDS'])
    assert.ok(raisons({ ap2: TEXTES.ap2.replace('APPEL DE FONDS', titre) }).includes('copropriete-non-reconnue'), titre);
  assert.ok(raisons({ ap2: appel(T2[0], T2[1], { lots: 'Total du lot 31\nRégularisation 12,00\nTotal du lot 8   3,00' }) }).includes('copropriete-non-reconnue'), 'lot gardé et régularisation du lot vendu'); // inventé
  assert.deepEqual(raisons({ ap2: appel(T2[0], T2[1], { fin: `  Relevé de votre compte\n 01/06/${AN}   Régularisation   4,00\n  Gestion   Achat - Vente   Syndic` }) }), [], 'régularisation du relevé, en-tête du syndic'); // inventé
  assert.deepEqual(raisons({ ap2: appel(T2[0], T2[1], { rue: '9 rue Voltaire' }) }), ['copropriete-autre-immeuble']);
  assert.deepEqual(raisons({ ap2: appel(T2[0], T2[1], { rue: '19 boulevard des Acacias' }) }), ['copropriete-autre-immeuble']);
  assert.deepEqual(raisons({ ap2: appel(T2[0], T2[1], { rue: '7 avenue des Acacias' }) }), []);
  const n = (/** @type {string} */ nom) => raisons({ ap2: appel(T2[0], T2[1], { nom }) });
  assert.deepEqual(n('M. BIDULE Albert'), ['nom-absent']);
  for (const x of ['Monsieur ZORGLUB A.', 'ZORGLUB Albbert', 'Albert ZORGLUB', 'Pour le compte ZORGLUB Albert Jules']) assert.deepEqual(n(x), [], x);
  for (const x of ['M. ZORGLUB Paul', 'M. ET MME ZORGLUB Albert', 'INDIVISION ZORGLUB Albert', 'SCI ZORGLUB Albert', 'SASU ZORGLUB Albert', 'Société ZORGLUB Albert', 'Héritiers de M. ZORGLUB Albert', 'Melle ZORGLUB Albert', 'M. TRUC Basile et M. ZORGLUB Albert', 'ZORGLUB Albert / DURAND Zoé', 'DURAND Zoé / ZORGLUB Albert', 'ZORGLUB', 'ZORGLUB Aubry']) assert.deepEqual(n(x), ['nom-different'], x);
});

test('A58d-7 : banque et FEC de N : toute raison, sortie, crédit de vente ou panne ; crédit de vente au début de N+1', () => {
  for (const c of [null, { erreur: 'x' }, { ...CES, statut_vente: 'a-prouver' }, { ...CES, raisons: ['fec-non-complet'] }, { ...CES, sorties: [{}] }]) assert.deepEqual(raisons({}, { cessions: c }), ['banque-ou-fec']);
  const l = (/** @type {string} */ libelle, montant = 100) => raisons({}, { suivantes: [{ libelle, montant }] });
  for (const x of ['VIR ETUDE NOTAIRE', 'VENTE APPARTEMENT', 'SÉQUESTRE']) assert.deepEqual(l(x), ['credit-de-vente-suivant'], x);
  assert.deepEqual(l('VIR LOYER'), []); assert.deepEqual(l('VENTE', -100), [], 'un débit n\'est pas un prix');
  const vrai = cessionsLmnp({ an: AN, lignes: [], fec: [{ cle: 'a', journal: 'OD', date: `${AN}-05-05`, compte: '675000', libelle: 'X', debit: 1, credit: 0 }], journauxOuverture: ['AN'], banqueComplete: true, fecComplet: true }); // inventé
  assert.equal(vrai.statut_vente, 'aucun-credit-de-vente'); assert.deepEqual(raisons({}, { cessions: vrai }), ['banque-ou-fec'], 'statut_vente ne lit pas le FEC');
});

test('A58d-8 : preuves non déclarées, pièce déclarée deux fois, aucun bien, textes en panne ; raisons = liste fermée ; aucune donnée propre dans le code', () => {
  const vide = { ...FIN.immeubles, preuves: {} };
  assert.deepEqual(raisons({}, { cfg: vide }), ['preuves-non-declarees']);
  assert.deepEqual(raisons({}, { cfg: { ...vide, preuves: { [AN]: { 'bien-x': PREUVES, 'bien-y': { suivant: { empreinte: 'ap2' } } } } } }), ['preuves-non-declarees']);
  const aucun = juger({}, { biens: [] }); assert.equal(aucun.statut, 'a-prouver'); assert.deepEqual(aucun.immeubles, []);
  assert.match(juger({}, { textes: null }).erreur, /textes des pièces non lus/);
  assert.match(juger({}, { textes: { get: () => { throw new Error('saturée'); } } }).erreur, /en panne : saturée/);
  const code = readFileSync(new URL('../compta/preuves/immeubles-cedes.js', import.meta.url), 'utf8');
  assert.deepEqual([...new Set([...code.matchAll(/R\('([a-z-]+)'\)/g)].map((m) => m[1]))].sort(), Object.keys(FIN.immeubles.raisons).sort());
  assert.doesNotMatch(code, /'20\d\d/, 'aucune année écrite');
  assert.equal(lireAvis('rien'), null);
});

test('A58d-9 : branchement : textes demandés en plus des dépenses, champ rangé, version suivie, cessions et sorties inchangées', async () => {
  const an = Number(Object.keys(FIN.immeubles.preuves)[0]), biens = Object.keys(FIN.immeubles.preuves[an]);
  assert.equal(textesImmeubles(an, [pie({ bien: biens[0], empreinte_fichier: 'zz' }), pie({ bien: 'autre', empreinte_fichier: 'yy' })], biens).length, 1 + biens.reduce((n, b) => n + (FIN.immeubles.preuves[an][b].debut ? 3 : 1), 0));
  /** @type {string[]} */ let demandes = [];
  const base = { fx: null, an, fec: [], lignes: [], pieces: [pie({ bien: biens[0], empreinte_fichier: 'zz' })], liens: [], precA: null, pages: null, journauxOuverture: ['AN'], reglesBilan: [] };
  const r = await finLmnpBase(/** @type {any} */ ({ ...base, lireTextes: async (/** @type {string[]} */ es) => { demandes = es; return new Map(); } }));
  assert.ok(demandes.includes('zz') && demandes.length === new Set(demandes).size);
  assert.equal(r.erreur, undefined); assert.deepEqual(r.immeubles.immeubles.map((/** @type {any} */ x) => x.bien).sort(), [...biens].sort());
  assert.ok(r.immeubles.immeubles.every((/** @type {any} */ x) => x.statut === 'a-prouver' && x.raisons.includes('texte-non-lu')));
  assert.ok(!('immeubles' in r.cessions) && r.sorties, 'cessions et sorties à part');
  assert.ok(r.sources.versions.includes(FIN.immeubles.version));
  const p = await finLmnpBase(/** @type {any} */ ({ ...base, lireTextes: async () => { throw new Error('x'); } }));
  assert.equal(p.erreur, undefined); assert.match(p.immeubles.erreur, /textes des pièces non lus/); assert.ok(p.cessions && p.sorties && p.dotations, 'le reste est rangé');
});
