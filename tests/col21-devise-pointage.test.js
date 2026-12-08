// 07/12/2026 (COL21, reste) : la facture en devise est rapprochée dans le pointage bancaire des sociétés (un seul débit à ±3 %
// au taux moyen de l'année, date proche, même tiers ; plusieurs = question ; aucun = manque), taux BCE officiel pour une année
// finie (config/taux-bce.json), estimé sinon (« à confirmer »), et facture dont le fichier a disparu plus listée comme contrôlée.
import test from 'node:test';
import assert from 'node:assert/strict';
import { jugerDebitsSociete, rapprocherFacturesDevise, fichierBanque } from '../api/_banque_societe.js';
import { tauxInfo, rapprocherDevise, marquerDisparus, controlerFacture, facturesDisparues, rappelTauxBce, BCE, CONFIG } from '../api/_facture_controle.js';
import { A_CONFIRMER, A_VERIFIER_CONTROLE } from '../api/_banque_juge.js';
import fs from 'node:fs';
import vm from 'node:vm';
import { debitsSociete, SOCIETES, decisionGestionValide } from '../api/_gestion.js';

const MAINTENANT = Date.parse('2026-12-07T12:00:00Z');
const op = (date, libelle, montant) => ({ compte: '512001', date, libelle, montant, sens: 'debit' });
const ctl = (id, o = {}) => ({ id, nom: `${id}.pdf`, societe: 'fci', devise: 'USD', montant_devise: 20, annee: 2025, fournisseur: 'Anthropic', alertes: [], infos: [], ...o });
const juger = (operations, fichiers, controles, o = {}) => jugerDebitsSociete({ operations, fichiers, controles, maintenant: MAINTENANT, ...o });
const ligne = (r, libelle) => r.lignes.find((l) => l.libelle === libelle);
// 20 $ au taux BCE 2025 (1 € = 1,1299831372549 $) = 17,70 €
const FACT = { id: 'a1', nom: '2025-03-05 Anthropic invoice.pdf' };

test('taux : moyenne BCE officielle pour une année finie, sans arrondi ; année en cours ou non publiée = estimé', () => {
  const t25 = tauxInfo('USD', 2025, { anCourant: 2026 });
  assert.equal(t25.estime, false);
  assert.equal(t25.taux, 1 / BCE.annees['2025'].USD, 'taux = 1/x exact, sans perte de précision');
  assert.match(t25.source, /BCE 2025/);
  assert.ok(BCE.source && BCE.releveLe && BCE.url, 'source et date du relevé écrites dans config/taux-bce.json');
  const t26 = tauxInfo('USD', 2026, { anCourant: 2026 });
  assert.equal(t26.estime, true, 'année pas finie : estimé');
  assert.equal(t26.taux, CONFIG.devises.taux.USD['2026']);
  assert.equal(tauxInfo('USD', 2026, { anCourant: 2027 }).estime, true, 'année finie mais moyenne pas encore dans le fichier : estimé');
  assert.equal(tauxInfo('USD', 2025, { anCourant: 2025, bce: BCE }).estime, true, 'moyenne présente mais année pas finie : estimé');
  assert.equal(tauxInfo('XYZ', 2025).taux, null);
});

test('un seul débit à ±3 % au taux de l’année, même fournisseur, date proche : facture rapprochée, débit justifié par sa devise', () => {
  const r = juger([op('2025-03-06', 'Carte X1234 Anthropic', 17.85), op('2025-03-07', 'Carte X1234 Leroy Merlin', 17.80)], [FACT], [ctl('a1')], { an: 2025 });
  assert.equal(r.facturesDevise.length, 1);
  const f = r.facturesDevise[0];
  assert.equal(f.statut, 'rapprochée');
  assert.equal(f.debit, 'banque|512001|2025-03-06|17.85');
  assert.equal(f.attendu, 17.7);
  assert.equal(f.aConfirmer, undefined, 'moyenne BCE : rapprochement sûr');
  const l = ligne(r, 'Carte X1234 Anthropic');
  assert.equal(l.statut, 'justifié');
  assert.equal(l.justif, FACT.nom);
  assert.equal(l.approx, undefined);
  assert.deepEqual([l.devise.montant, l.devise.devise], [20, 'USD'], 'montant et devise d’origine gardés');
  assert.equal(ligne(r, 'Carte X1234 Leroy Merlin').statut, 'à justifier', 'autre tiers : jamais pris même au bon montant');
});

test('plusieurs débits possibles : question avec les débits, aucun choix deviné', () => {
  const r = juger([op('2025-03-06', 'Carte Anthropic', 17.85), op('2025-03-20', 'Carte Anthropic', 17.6)], [FACT], [ctl('a1')], { an: 2025 });
  const f = r.facturesDevise[0];
  assert.equal(f.statut, 'question');
  assert.equal(f.debits.length, 2);
  assert.ok(r.lignes.every((l) => l.statut === 'à justifier'), 'les deux débits restent à justifier');
});

test('aucun débit à ±3 % : manque, et la facture en devise n’est jamais prise par son nom ni comme des euros', () => {
  const r = juger([op('2025-03-06', 'Carte Anthropic', 18.4)], [FACT], [ctl('a1')], { an: 2025 }); // 18,40 € = +3,96 %
  assert.equal(r.facturesDevise[0].statut, 'manque');
  assert.equal(ligne(r, 'Carte Anthropic').statut, 'à justifier', 'jamais pris par son nom');
  assert.equal(ligne(r, 'Carte Anthropic').candidat, undefined, 'la facture en devise n’est même pas proposée par son nom');
  // témoin : sans contrôle, le nom « Anthropic » propose le papier ; V5 fin (07/12) : question, plus « approx » ni justifié
  const sans = juger([op('2025-03-06', 'Carte Anthropic', 18.4)], [FACT], undefined, { an: 2025 });
  assert.equal(ligne(sans, 'Carte Anthropic').statut, 'à justifier');
  assert.equal(ligne(sans, 'Carte Anthropic').candidat, FACT.nom, 'témoin : rapprochement par le nom sans contrôle = question');
  const loin = juger([op('2025-06-30', 'Carte Anthropic', 17.7)], [FACT], [ctl('a1')], { an: 2025 });
  assert.equal(loin.facturesDevise[0].statut, 'manque', 'débit hors de la fenêtre de la facture (7 j avant, 45 j après)');
});

test('un débit visé par deux factures en devise : question pour chacune, débit laissé à justifier', () => {
  const f2 = { id: 'a2', nom: '2025-03-04 Anthropic receipt.pdf' };
  const r = juger([op('2025-03-06', 'Carte Anthropic', 17.7)], [FACT, f2], [ctl('a1'), ctl('a2')], { an: 2025 });
  assert.deepEqual(r.facturesDevise.map((x) => x.statut), ['question', 'question']);
  assert.match(r.facturesDevise[0].raison, /autre facture/);
  assert.equal(r.lignes[0].statut, 'à justifier');
});

test('GRAVE 1 : taux estimé (année en cours) : débit « à confirmer (taux estimé) », jamais justifié, banque jamais ok ; jamais au-delà de ±3 %', () => {
  const f = { id: 'b1', nom: '2026-03-05 OpenAI invoice.pdf' };
  const c = ctl('b1', { annee: 2026, fournisseur: 'OpenAI' }); // 20 $ × 0,86 (estimé) = 17,20 €
  const r = juger([op('2026-03-06', 'Carte Openai', 17.5)], [f], [c], { an: 2026 });
  assert.equal(r.facturesDevise[0].statut, 'rapprochée');
  assert.equal(r.facturesDevise[0].aConfirmer, true);
  assert.equal(r.lignes[0].statut, A_CONFIRMER, 'jamais « justifié » sur un taux estimé');
  assert.match(r.lignes[0].raison, /estimé.*à confirmer/);
  assert.equal(r.parStatut[A_CONFIRMER], 1, 'compté à part');
  assert.equal(r.parStatut['justifié'], 0);
  assert.equal(r.aConfirmer.length, 1);
  assert.equal(r.bloquant, true, 'banque jamais « ok » tant qu’un débit est à confirmer');
  assert.notEqual(r.etat, 'ok');
  const hors = juger([op('2026-03-06', 'Carte Openai', 17.75)], [f], [c], { an: 2026 }); // +3,2 %
  assert.equal(hors.facturesDevise[0].statut, 'manque');
  assert.equal(hors.lignes[0].statut, 'à justifier');
  assert.equal(rapprocherDevise({ montant: 20, devise: 'USD', annee: 2026 }, 17.75).ok, false);
});

test('date de la facture : nom d’abord, sinon date du XML ou mois de la fiche ; aucune = question', () => {
  const f = { id: 'c1', nom: 'Anthropic invoice.pdf' };
  const xml = juger([op('2025-03-06', 'Carte Anthropic', 17.7)], [f], [ctl('c1', { date: '2025-03-05' })], { an: 2025 });
  assert.equal(xml.facturesDevise[0].statut, 'rapprochée');
  const mois = juger([op('2025-03-26', 'Carte Anthropic', 17.7)], [f], [ctl('c1', { periode: '2025-03' })], { an: 2025 });
  assert.equal(mois.facturesDevise[0].statut, 'rapprochée');
  const rien = juger([op('2025-03-06', 'Carte Anthropic', 17.7)], [f], [ctl('c1')], { an: 2025 });
  assert.equal(rien.facturesDevise[0].statut, 'question');
  assert.match(rien.facturesDevise[0].raison, /date de la facture non lue/);
  const sansMontant = rapprocherFacturesDevise([], [{ f: fichierBanque(FACT), c: ctl('a1', { montant_devise: null }) }]);
  assert.equal(sansMontant[0].statut, 'question', 'montant en devise non lu : question, jamais un chiffre deviné');
});

test('le contrôle garde fournisseur, date du XML et mois de la fiche pour le pointage', () => {
  const c = controlerFacture({ texte: 'Invoice\nBill to: FCI Consulting\nTotal $20.00', bien: 'fci:frais', fournisseur: 'Anthropic', annee: 2025, periode: '2025-03', facture: null });
  assert.deepEqual([c.fournisseur, c.date, c.periode, c.devise, c.montant_devise], ['Anthropic', null, '2025-03', 'USD', 20]);
  assert.ok(c.infos.some((i) => /moyenne BCE.*pointage bancaire/.test(i)), c.infos.join(' | '));
});

test('GRAVE 1 : dès que la moyenne BCE de l’année est connue, le débit « à confirmer » repasse justifié s’il tient à ±3 %', () => {
  const garde = BCE.annees['2025'];
  try {
    delete BCE.annees['2025']; // moyenne 2025 pas encore publiée : taux estimé (config/factures.json)
    const avant = juger([op('2025-03-06', 'Carte Anthropic', 17.75)], [FACT], [ctl('a1')], { an: 2025 }); // 20 $ × 0,885 = 17,70 €
    assert.equal(avant.lignes[0].statut, A_CONFIRMER);
  } finally { BCE.annees['2025'] = garde; }
  const apres = juger([op('2025-03-06', 'Carte Anthropic', 17.75)], [FACT], [ctl('a1')], { an: 2025 });
  assert.equal(apres.lignes[0].statut, 'justifié');
  assert.equal(apres.facturesDevise[0].aConfirmer, undefined);
});

test('GRAVE 2 : fichier disparu seulement s’il n’est trouvé nulle part (identifiant, nom dans les dossiers, recherche partout)', () => {
  const lus = new Map([['FCI/2025', { fichiers: [{ id: 'a1', nom: 'facture.pdf' }] }]]);
  const c = (id, o = {}) => ctl(id, { devise: 'EUR', nom: `${id}.pdf`, ...o });
  const r = facturesDisparues([c('a1'), c('zz'), c('autre-an', { annee: 2024 })], { lus, partout: [], an: 2025 });
  assert.deepEqual(r.facturesDisparues, [{ id: 'zz', nom: 'zz.pdf' }], 'seulement l’année jugée');
  // décembre 2024 rangée dans 2025, ou dans un dossier Archive : trouvée par la recherche partout (tous les dossiers d'années)
  assert.deepEqual(facturesDisparues([c('d1', { annee: 2024, nom: '2024-12-20 Anthropic.pdf' })], { lus, partout: [{ nom: '2024-12-20 Anthropic.pdf', dossier: 'FCI/2025/Archive' }], an: 2024 }), {});
  // déplacée (autre identifiant) mais même nom dans les dossiers lus : pas disparue
  assert.deepEqual(facturesDisparues([c('vieux-id', { nom: 'facture.pdf' })], { lus, an: 2025 }), {});
  // pièce « pas une facture » ignorée ; doublon retiré des dossiers (même contenu) : pas disparu
  assert.deepEqual(facturesDisparues([c('p1', { infos: ['pas une facture'] }), c('dbl')], { lus, an: 2025, autresIds: ['dbl'] }), {});
});

test('GRAVE 2 : lecture incomplète (dossier absent ou renommé, dossier en erreur, recherche partout en échec ou coupée) : personne déclaré disparu', () => {
  const c = [ctl('zz', { devise: 'EUR' })];
  const absent = facturesDisparues(c, { lus: new Map([['FCI/2025', { fichiers: [] }], ['FCI/2025/Achats', { fichiers: [], absent: true }]]), an: 2025 });
  assert.equal(absent.facturesDisparues, undefined);
  assert.match(absent.facturesDisparuesNonJugees, /absent ou renommé : FCI\/2025\/Achats/);
  assert.match(facturesDisparues(c, { lus: new Map([['FCI/2025', { fichiers: [], erreur: '503' }]]), an: 2025 }).facturesDisparuesNonJugees, /non lu/);
  assert.match(facturesDisparues(c, { lus: new Map(), partoutErreur: 'coupure', an: 2025 }).facturesDisparuesNonJugees, /recherche partout en échec/);
  assert.match(facturesDisparues(c, { lus: new Map(), partout: Object.assign([], { coupee: true }), an: 2025 }).facturesDisparuesNonJugees, /incomplète/);
  assert.match(facturesDisparues(null, { lus: new Map(), an: 2025 }).facturesDisparuesNonJugees, /contrôles des factures non lus/);
});

test('fichier disparu : retiré des contrôles listés, rendu à part avec le statut « fichier disparu »', () => {
  const m = marquerDisparus([{ id: 'zz', fichier: 'vieille facture.pdf', alertes: ['à refaire'] }, { id: 'a1', fichier: 'x', alertes: ['y'] }], [{ id: 'zz', nom: 'vieille facture.pdf' }]);
  assert.deepEqual(m.controles.map((c) => c.id), ['a1']);
  assert.deepEqual(m.disparues, [{ fichier: 'vieille facture.pdf', statut: 'fichier disparu' }]);
});

test('MINEUR 7 : les fichiers disparus sont jugés hors du pointage bancaire (société sans relevés configurés comprise)', () => {
  const src = fs.readFileSync(new URL('../api/_gestion.js', import.meta.url), 'utf8');
  const etat = src.slice(src.indexOf('export async function etatGestion'));
  assert.match(etat, /constatsFactures\(pCtl/, 'appelé dans etatGestion, pas dans debitsSociete (qui s’arrête sans relevés)');
  const deb = src.slice(src.indexOf('export async function debitsSociete'), src.indexOf('export async function etatGestion'));
  assert.doesNotMatch(deb, /constatsFactures\(|facturesDisparues\(/);
});

test('MOYEN 3 : la copie .msg d’une facture en devise ne justifie jamais par son nom un débit en euros ; deux copies contrôlées = une facture', () => {
  const msg = { id: 'a1m', nom: '2025-03-05 Anthropic invoice.msg' };
  const r = juger([op('2025-03-06', 'Carte Anthropic', 18.4)], [FACT, msg], [ctl('a1')], { an: 2025 });
  assert.equal(r.lignes[0].statut, 'à justifier', 'le .msg reste de côté comme le .pdf');
  const deux = juger([op('2025-03-06', 'Carte Anthropic', 17.7)], [FACT, msg], [ctl('a1'), ctl('a1m', { nom: msg.nom })], { an: 2025 });
  assert.deepEqual(deux.facturesDevise.map((x) => [x.fichier, x.statut]), [[FACT.nom, 'rapprochée']], 'le PDF et sa copie : une seule facture, pas de fausse question');
});

test('MOYEN 4 : marque à plusieurs services : le libellé doit dire le service (AWS ≠ AMAZON MKTPLACE, Workspace ≠ GOOGLE*ADS), sinon question', () => {
  const aws = { id: 's1', nom: '2025-03-02 AWS invoice.pdf' }, cAws = ctl('s1', { fournisseur: 'Amazon Web Services EMEA SARL' });
  const mkt = juger([op('2025-03-03', 'CB AMAZON MKTPLACE PMTS', 17.7)], [aws], [cAws], { an: 2025 });
  assert.equal(mkt.facturesDevise[0].statut, 'question');
  assert.match(mkt.facturesDevise[0].raison, /ne dit pas le service.*AWS/);
  assert.equal(mkt.lignes[0].statut, 'à justifier');
  assert.equal(juger([op('2025-03-03', 'CB AWS EMEA', 17.7)], [aws], [cAws], { an: 2025 }).facturesDevise[0].statut, 'rapprochée');
  const gw = { id: 's2', nom: '2025-03-01 Google Workspace.pdf' }, cGw = ctl('s2', { fournisseur: 'Google Workspace' });
  assert.equal(juger([op('2025-03-02', 'CB GOOGLE*ADS123', 17.7)], [gw], [cGw], { an: 2025 }).facturesDevise[0].statut, 'question');
  assert.equal(juger([op('2025-03-02', 'CB GOOGLE*WORKSPACE', 17.7)], [gw], [cGw], { an: 2025 }).facturesDevise[0].statut, 'rapprochée');
  const sansService = juger([op('2025-03-02', 'CB GOOGLE*WORKSPACE', 17.7)], [{ id: 's3', nom: '2025-03-01 facture.pdf' }], [ctl('s3', { fournisseur: 'Google Ireland Limited' })], { an: 2025 });
  assert.equal(sansService.facturesDevise[0].statut, 'question', 'service non reconnu sur la facture : jamais rapprochée');
});

test('MOYEN 5 : le pointage par le nom ne prend pas un débit qu’une facture en devise du même fournisseur peut payer', () => {
  const recu = { nom: '2025-03-06 Anthropic recu.pdf' };
  const r = juger([op('2025-03-06', 'Carte Anthropic', 17.85)], [FACT, recu], [ctl('a1')], { an: 2025 });
  assert.equal(r.lignes[0].statut, 'justifié');
  assert.equal(r.lignes[0].justif, FACT.nom, 'la facture en devise, pas le papier pris par le nom');
  assert.equal(r.facturesDevise[0].statut, 'rapprochée');
});

test('MINEUR 6 : question, manque, débit à confirmer : banque bloquante ; ligne d’arrivée jamais à 100 %, chaque cause dite', async () => {
  const q = juger([op('2025-03-06', 'Carte Anthropic', 17.85), op('2025-03-20', 'Carte Anthropic', 17.6)], [FACT], [ctl('a1')], { an: 2025 });
  assert.equal(q.bloquant, true);
  const m = juger([], [FACT], [ctl('a1')], { an: 2025 });
  assert.equal(m.facturesDevise[0].statut, 'manque');
  assert.equal(m.bloquant, true);
  const AN = new Date().getFullYear();
  const app = { innerHTML: '', querySelector: () => null, querySelectorAll: () => [] };
  const page = async (fci) => {
    const rep = (u) => (u === `/api/gestion?s=fci&an=${AN}` ? { groupes: [{ docs: [{ cases: [{ etat: 'ok' }] }] }], ...fci } : { erreur: 'x' });
    const ctx = { document: { getElementById: () => app }, window: { QG_lisible: (x) => x }, fetch: async (u) => ({ status: 200, ok: true, json: async () => rep(u) }), console, Date, URL, setTimeout };
    vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../public/reglages.js', import.meta.url), 'utf8'), ctx); vm.runInContext(fs.readFileSync(new URL('../public/comptes.js', import.meta.url), 'utf8'), ctx);
    await new Promise((r) => setTimeout(r, 100));
    const i = app.innerHTML.indexOf('<span class="arr-nom">FCI</span>');
    return app.innerHTML.slice(i, app.innerHTML.indexOf('</a>', i));
  };
  const conf = await page({ banque: { etat: 'bloquant', bloquant: true, bloquantDebits: true, enRetard: [], sansStatut: [], aConfirmer: [{ cle: 'x' }] } });
  assert.match(conf, /1 débit à confirmer \(taux estimé\)/);
  assert.doesNotMatch(conf, /débits à justifier/);
  assert.match(conf, /99 %/);
  assert.match(await page({ banque: { etat: 'bloquant', bloquant: true, bloquantDebits: true, enRetard: [], sansStatut: [], facturesDevise: [{ statut: 'question' }, { statut: 'manque' }, { statut: 'rapprochée' }] } }), /2 factures en devise sans débit sûr.*99 %|99 %.*2 factures en devise sans débit sûr/s);
  const disp = await page({ facturesDisparues: [{ id: 'z', nom: 'z.pdf' }] });
  assert.match(disp, /1 facture : fichier disparu/);
  assert.match(disp, /99 %/);
  assert.match(await page({ facturesDisparuesNonJugees: 'fichiers disparus non jugés : dossier absent' }), /fichiers disparus non vérifiés/);
});

test('pointage des sociétés : contrôles non lus = dit, jamais tu', async () => {
  const fci = Object.values(SOCIETES).find((s) => s.id === 'fci');
  const texte = 'Ancien solde créditeur au 30.06.2026 100,00\n28.07 28.07 Prlv Paypal Openai 23,00 ¨\nTotal des opérations 23,00\nNouveau solde créditeur au 31.07.2026 77,00';
  const lire = async () => ({ 512001: [{ nom: '2026-07 cc.pdf', texte }] });
  const { erreurs } = await debitsSociete('t', fci, 2026, new Map(), {}, lire, { controles: async () => { throw new Error('Supabase a répondu 503'); } });
  assert.ok(erreurs.some((e) => /factures en devise non rapprochées.*503/.test(e)), erreurs.join(' | '));
});

// ---------- 2e relecture du 07/12 ----------
test('2e relecture GRAVE : pièce « pas une facture » (devis, en dollars ou non) ou en devise : jamais un justificatif par son nom', () => {
  const devis = { id: 'q1', nom: '2025-03-05 Anthropic quote.pdf' };
  const pasFacture = { id: 'q1', nom: devis.nom, societe: 'fci', alertes: [], infos: ['pas une facture'], annee: 2025 };
  const r = juger([op('2025-03-06', 'Carte Anthropic', 17.85)], [devis], [pasFacture], { an: 2025 });
  assert.equal(r.lignes[0].statut, 'à justifier', 'le devis ne justifie pas le débit par son nom');
  const enDollars = juger([op('2025-03-06', 'Carte Anthropic', 17.85)], [devis], [{ ...pasFacture, devise: 'USD', montant_devise: 20 }], { an: 2025 });
  assert.equal(enDollars.lignes[0].statut, 'à justifier');
  assert.equal(enDollars.facturesDevise, undefined, 'un devis n’est pas une facture à rapprocher');
});

test('2e relecture MOYEN : papier pris par le nom sans contrôle lu = « à vérifier (contrôle non lu) », compté à part, jamais vert', () => {
  const recu = { id: 'r1', nom: '2025-03-06 Anthropic recu.pdf' }, d = [op('2025-03-06', 'Carte Anthropic', 17.85)];
  for (const [controles, raison] of [[[], /sans contrôle lu/], [[ctl('r1', { devise: null, montant_devise: null })], /sans contrôle lu/], [null, /contrôles des factures non lus/]]) {
    const r = juger(d, [recu], controles, { an: 2025 });
    assert.equal(r.lignes[0].statut, A_VERIFIER_CONTROLE, JSON.stringify(controles));
    assert.match(r.lignes[0].raison, raison);
    assert.equal(r.aVerifierControle.length, 1);
    assert.equal(r.parStatut['justifié'], 0);
    assert.equal(r.bloquant, true);
  }
});

test('2e relecture MOYEN : pointage en euros des factures contrôlées intact (montant lu = débit au centime), autre montant refusé', () => {
  const recu = { id: 'r1', nom: '2025-03-06 Anthropic recu.pdf' }, d = [op('2025-03-06', 'Carte Anthropic', 17.85)];
  const ok = juger(d, [recu], [ctl('r1', { devise: 'EUR', montant_devise: 17.85 })], { an: 2025 });
  assert.equal(ok.lignes[0].statut, 'justifié');
  assert.equal(ok.lignes[0].montantLu, true);
  assert.equal(juger(d, [recu], [ctl('r1', { devise: 'EUR', montant_devise: 18.85 })], { an: 2025 }).lignes[0].statut, 'à justifier', 'montant lu différent : jamais pris par le nom');
  assert.equal(juger(d, [{ id: 'r2', nom: '2025-03-06 Anthropic 17,85 €.pdf' }], [], { an: 2025 }).lignes[0].statut, 'justifié', 'montant au centime dans le nom (V5) : inchangé');
  // V5 fin (07/12) : société sans contrôles, papier sans montant dans son nom : question avec le papier en candidat (plus « approx »)
  const sansCtl = juger(d, [recu], undefined, { an: 2025 }).lignes[0];
  assert.equal(sansCtl.statut, 'à justifier', 'société sans contrôles : montant non vérifié');
  assert.equal(sansCtl.candidat, recu.nom);
});

test('2e relecture MOYEN : débit déjà décidé, couvert par une règle ou justifié : la vraie raison est dite, et Franck peut fermer', () => {
  const d = [op('2025-03-06', 'Carte Anthropic', 17.7)], cle = 'banque|512001|2025-03-06|17.70';
  const decide = juger(d, [FACT], [ctl('a1')], { an: 2025, decisions: { [cle]: 'perso : payé par erreur' } });
  assert.equal(decide.facturesDevise[0].statut, 'déjà couvert');
  assert.match(decide.facturesDevise[0].raison, /déjà décidé \(perso : payé par erreur\)/);
  assert.equal(decide.facturesDevise[0].cle, 'devise|a1');
  const regle = juger(d, [FACT], [ctl('a1')], { an: 2025, regles: [{ re: 'Anthropic', piece: false, raison: 'abonnement perso' }] });
  assert.match(regle.facturesDevise[0].raison, /sans facture par règle \(abonnement perso\)/);
  const recu = juger(d, [FACT, { nom: '2025-03-06 Anthropic 17,70 €.pdf' }], [ctl('a1')], { an: 2025 });
  assert.match(recu.facturesDevise[0].raison, /justifié par 2025-03-06 Anthropic 17,70 €\.pdf/);
  assert.equal(recu.bloquant, true, 'ouverte tant que Franck n’a pas tranché');
  const ferme = juger(d, [FACT, { nom: '2025-03-06 Anthropic 17,70 €.pdf' }], [ctl('a1')], { an: 2025, decisions: { 'devise|a1': 'payée par ce débit, reçu en euros' } });
  assert.equal(ferme.facturesDevise[0].statut, 'fermée');
  assert.equal(ferme.bloquant, false);
  const fci = Object.values(SOCIETES).find((s) => s.id === 'fci');
  assert.equal(decisionGestionValide('devise|01ABCDEF!123', 'payée par ce débit', fci), true);
  assert.equal(decisionGestionValide('devise|01ABCDEF!123', 'x', fci), false);
});

test('2e relecture MINEUR : un homonyme rangé chez une autre société ne cache pas une facture disparue', () => {
  const lus = new Map([['02 - Activités Professionnelles/21.FCI/2025', { fichiers: [] }]]);
  const c = [ctl('zz', { devise: 'EUR', nom: 'Facture 2025-03.pdf' })];
  const ailleurs = facturesDisparues(c, { lus, partout: [{ nom: 'Facture 2025-03.pdf', dossier: '02 - Activités Professionnelles/22.Chelsy Invest/2025' }], an: 2025 });
  assert.deepEqual(ailleurs.facturesDisparues, [{ id: 'zz', nom: 'Facture 2025-03.pdf' }]);
  const chezSoi = facturesDisparues(c, { lus, partout: [{ nom: 'Facture 2025-03.pdf', dossier: '02 - Activités Professionnelles/21.FCI/2026/Archive' }], an: 2025 });
  assert.deepEqual(chezSoi, {});
});

test('2e relecture MINEUR : devise sans taux (SEK) = « taux inconnu », pas « aucun débit »', () => {
  const r = juger([op('2025-03-06', 'Carte Anthropic', 17.7)], [FACT], [ctl('a1', { devise: 'SEK', montant_devise: 200 })], { an: 2025 });
  assert.equal(r.facturesDevise[0].statut, 'taux inconnu');
  assert.match(r.facturesDevise[0].raison, /taux SEK inconnu/);
});

test('2e relecture MINEUR : copie sans date et d’un autre nom : même empreinte = une facture ; sinon une seule question pour les deux', () => {
  const copie = { id: 'a1c', nom: 'Anthropic copie.msg' }, d = [op('2025-03-06', 'Carte Anthropic', 17.7)];
  const doute = juger(d, [FACT, copie], [ctl('a1'), ctl('a1c', { nom: copie.nom })], { an: 2025 });
  assert.equal(doute.facturesDevise.length, 1, 'une seule question pour les deux pièces');
  assert.equal(doute.facturesDevise[0].statut, 'question');
  assert.deepEqual(doute.facturesDevise[0].fichiers, [FACT.nom, copie.nom]);
  assert.equal(doute.lignes[0].statut, 'à justifier');
  const emp = juger(d, [{ ...FACT, empreinte: 'H1' }, { ...copie, empreinte: 'H1' }], [ctl('a1'), ctl('a1c', { nom: copie.nom })], { an: 2025 });
  assert.deepEqual(emp.facturesDevise.map((x) => [x.fichier, x.statut]), [[FACT.nom, 'rapprochée']]);
});

test('2e relecture MINEUR : rappel daté en janvier pour ajouter la moyenne BCE de l’année écoulée', () => {
  assert.match(rappelTauxBce('2027-01-05'), /moyenne BCE 2026 à ajouter dans config\/taux-bce\.json/);
  assert.equal(rappelTauxBce('2026-12-07'), null, '2025 déjà dans le fichier');
  const src = fs.readFileSync(new URL('../api/_outils_notes.js', import.meta.url), 'utf8');
  assert.match(src, /rappel_taux_bce: d\.rappelTauxBce/, 'montré par etat_gestion');
});

test('2e relecture MINEUR : api/_gestion.js sans lignes entassées : morceaux sortis dans api/_gestion_debits.js', () => {
  const src = fs.readFileSync(new URL('../api/_gestion.js', import.meta.url), 'utf8');
  assert.ok(!src.split('\n').some((l) => /;\s*;/.test(l)), 'aucun « ;; »');
  assert.ok(!src.split('\n').some((l) => /COL21/.test(l) && l.length > 200), 'lignes COL21 courtes');
  const deb = fs.readFileSync(new URL('../api/_gestion_debits.js', import.meta.url), 'utf8');
  for (const f of ['releveDecembre', 'controlesSociete', 'controlesOuErreur', 'constatsFactures']) assert.match(deb, new RegExp(`export async function ${f}`));
});

// ---------- 3e relecture du 07/12 : exception V5 seulement pour les vrais justificatifs ----------
const pasFact = (id, nom) => ({ id, nom, societe: 'fci', alertes: [], infos: ['pas une facture'], annee: 2025 });
test('3e relecture : quittance, reçu, avis d’échéance « pas une facture » : justifient toujours au centime (règle V5)', () => {
  const q = { id: 'q1', nom: '2025-03-01 Quittance loyer Dupont 500,00 €.pdf' };
  const r = juger([op('2025-03-03', 'Prlv Dupont loyer', 500)], [q], [pasFact('q1', q.nom)], { an: 2025 });
  assert.equal(r.lignes[0].statut, 'justifié');
  assert.equal(r.lignes[0].justif, q.nom);
  const recu = { id: 'q2', nom: '2025-03-05 Reçu Dupont 120,00 €.pdf' };
  assert.equal(juger([op('2025-03-06', 'Vir Dupont', 120)], [recu], [pasFact('q2', recu.nom)], { an: 2025 }).lignes[0].statut, 'justifié');
});
test('3e relecture : devis, proforma, quote, bon de commande ou autre « pas une facture » : jamais un justificatif, même au centime', () => {
  const d = [op('2025-03-06', 'Vir Dupont', 120)];
  for (const nom of ['2025-03-05 Devis Dupont 120,00 €.pdf', '2025-03-05 Proforma Dupont 120,00 €.pdf', '2025-03-05 Dupont quote 120,00 €.pdf', '2025-03-05 Bon de commande Dupont 120,00 €.pdf']) {
    assert.equal(juger(d, [{ id: 'd1', nom }], [pasFact('d1', nom)], { an: 2025 }).lignes[0].statut, 'à justifier', nom);
    assert.equal(juger(d, [{ nom }], undefined, { an: 2025 }).lignes[0].statut, 'à justifier', `${nom} sans contrôle`);
  }
  const contrat = '2025-03-05 Dupont contrat 120,00 €.pdf';
  assert.equal(juger(d, [{ id: 'c1', nom: contrat }], [pasFact('c1', contrat)], { an: 2025 }).lignes[0].statut, 'à justifier', 'hors liste blanche : mis de côté');
});
