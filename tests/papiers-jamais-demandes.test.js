// 04/12 : le récépissé du greffe a été attendu 1 mois sans jamais être demandé, et celui de Chelsy manquait de la liste.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const CONFIG = JSON.parse(readFileSync(new URL('../config/gestion.json', import.meta.url), 'utf8'));
const soc = (id) => Object.values(CONFIG.societes).find((s) => s.id === id);
const ids = (s, g) => s.groupes.find((x) => x.id === g).docs.map((d) => d.id);

test('chaque société qui clôt ses comptes a toute la liste de clôture (rien d’oublié comme le greffe de Chelsy)', () => {
  for (const id of ['fci', 'chelsy']) {
    const l = ids(soc(id), 'comptes');
    for (const d of ['bilan', 'appro', 'greffe', 'is', 'cfe']) assert.ok(l.includes(d), `${id} : « ${d} » manque dans la liste`);
    assert.ok(ids(soc(id), 'juridique').includes('rbe'), `${id} : bénéficiaires effectifs manquent`);
  }
  for (const g of soc('participations').groupes) for (const d of ['bilan', 'appro', 'cc']) assert.ok(g.docs.some((x) => x.id === d), `${g.id} : « ${d} » manque`);
});

// 04/12 (audit H4) : états réalistes (champ « societe », comme etatGestion), plus « id »
test('un papier attendu jamais demandé devient une ligne de la tâche du jour, un papier déjà demandé non', async () => {
  const { papiersJamaisDemandes, textePapiers } = await import('../api/_garde.js');
  const etats = [
    { societe: 'fci', nom: 'FCI', groupes: [{ nom: 'Comptes', docs: [{ nom: 'Dépôt des comptes au greffe', cases: [{ periode: '2025', aDemander: true }] }, { nom: 'Avis de CFE', cases: [{ periode: '2025', etat: 'manque', demande: { date: '2026-11-20' } }] }, { nom: 'Solde CC', cases: [{ periode: '2025', etat: 'manque', demande: { date: '2026-10-27' } }] }] }] },
    { societe: 'participations', nom: 'Sociétés', groupes: [{ nom: 'Le Trident', docs: [{ nom: 'PV d’AG', cases: [{ periode: '2025', aDemander: true }] }] }, { nom: 'Les 3M', docs: [{ nom: 'Bilan', cases: [{ periode: '2025', etat: 'ok' }] }] }] }
  ];
  const l = papiersJamaisDemandes(etats, '2026-12-05');
  assert.deepEqual(l, ['FCI · Dépôt des comptes au greffe', 'FCI · Solde CC : demandé le 27/10/2026, pas reçu → relancer', 'Sociétés · Le Trident · PV d’AG']);
  const t = textePapiers(l, '2026-12-05');
  assert.match(t.titre, /^3 papiers à demander, relancer ou récupérer/);
  assert.equal(t.source_id, 'papiers:2026-12-05');
  assert.deepEqual(papiersJamaisDemandes([]), []);
});

test('papiers à récupérer soi-même et demandes au mauvais endroit apparaissent dans la tâche', async () => {
  const { papiersJamaisDemandes, textePapiers } = await import('../api/_garde.js');
  const etats = [{ societe: 'fci', nom: 'FCI', groupes: [{ nom: 'Social', docs: [
    { nom: 'Attestation Urssaf', collecte: 'toi', ou: 'urssaf.fr', cases: [{ periode: '2025', etat: 'manque', demande: { date: '2026-12-03', a: 'Viviane' }, malAdresse: 'ce papier se récupère toi-même : urssaf.fr' }] },
    { nom: 'Échéancier Urssaf', collecte: 'toi', ou: 'urssaf.fr', cases: [{ periode: '2025', etat: 'manque', aDemander: true }] }] }] }];
  assert.deepEqual(papiersJamaisDemandes(etats, '2026-12-05'), [
    'FCI · Attestation Urssaf : demandé à Viviane le 03/12/2026, mais ce papier se récupère toi-même : urssaf.fr',
    'FCI · Échéancier Urssaf : à récupérer toi-même (urssaf.fr)']);
  assert.equal(textePapiers(['x'], '2026-12-05', 2025).source_id, 'papiers:2025:2026-12-05');
});

test('demande vue même avec les mots sur 2 lignes, pour la bonne participation, et mauvais destinataire signalé', async () => {
  const { demandeDe, malAdresse, SOCIETES } = await import('../api/_gestion.js');
  const att = SOCIETES.fci.groupes.find((g) => g.id === 'social').docs.find((d) => d.id === 'attestation');
  const envois = [{ titre: 'FCI – documents manquants', texte: 'Bonjour Viviane,\n- l’attestation\n- de l’Urssaf\nDe : Viviane', personnes: 'Franck, Viviane <v.sombrail@crowe-fideliance.fr>', quand: '2026-12-03' }];
  const d = demandeDe(att, { etat: 'manque', periode: '2025' }, envois, SOCIETES.fci.attendu);
  assert.equal(d && d.date, '2026-12-03');
  assert.match(malAdresse(att, d, SOCIETES.fci.comptable), /urssaf\.fr/);
  // 07/12 (relecture G4) : le FEC 2025 se retrouve d'abord dans les mails (collecte « mail ») ; la règle « pas au comptable » vaut
  // pour un papier en collecte « comptable » (dernier recours) : on la vérifie sur ce même papier passé en « comptable »
  const fec = { ...SOCIETES.fci.groupes.find((g) => g.id === 'comptes').docs.find((x) => x.id === 'fec'), collecte: 'comptable' };
  assert.equal(malAdresse(fec, { a: 'Viviane <v.sombrail@crowe-fideliance.fr>' }, SOCIETES.fci.comptable), null);
  assert.match(malAdresse(fec, { a: 'Casimir <c@societe-inventee.fr>' }, SOCIETES.fci.comptable), /pas au comptable/);
  // 07/12 (S6) : le certificat de dépôt se télécharge sur infogreffe.fr : le demander à Fideliance est mal adressé
  const greffe = SOCIETES.fci.groupes.find((g) => g.id === 'comptes').docs.find((x) => x.id === 'greffe');
  assert.match(malAdresse(greffe, { a: 'Viviane <v.sombrail@crowe-fideliance.fr>' }, SOCIETES.fci.comptable), /infogreffe\.fr/);
  // participations : un mail sur Trident ne vaut pas demande pour Boost Invest
  const P = SOCIETES.participations, boost = P.groupes.find((g) => g.id === 'boostinvest');
  const cc = boost.docs.find((x) => x.id === 'cc');
  const e2 = [{ titre: 'Trident – solde compte courant', texte: 'Peux-tu m’envoyer le solde du compte courant ?', personnes: 'Franck, Casimir', quand: '2026-10-27' }];
  assert.equal(demandeDe(cc, { etat: 'manque', periode: '2025' }, e2, boost.attendu), null);
});

// Faille « papier absent de la liste » : FCI et Chelsy sont 2 sociétés à l'IS avec le même comptable. Tout papier de
// clôture, juridique ou fiscal de l'une doit exister chez l'autre, sauf raison écrite ici (ajouter un papier d'un côté
// oblige à décider pour l'autre).
const PROPRES = {
  fci: { echeancier: 'seule FCI paie le gérant (Urssaf)', attestation: 'seule FCI paie le gérant (Urssaf)', tva: 'seule FCI est assujettie à la TVA (Chelsy non assujettie : config/chelsy.json › tva, S7)' },
  chelsy: {
    affectation: 'chez FCI, l’affectation est dans les décisions de l’associé unique (appro)',
    recudon: 'don fait par Chelsy seulement', droits: 'droits d’enregistrement de la cession de 2025, propre à Chelsy',
    cession: 'cessions de parts propres à Chelsy', fideliance: 'chez FCI, la facture Fideliance est dans les frais'
  }
};
test('FCI et Chelsy : même liste de papiers de clôture, juridiques et sociaux (sauf raison écrite)', () => {
  const docs = (id) => Object.fromEntries(soc(id).groupes.filter((g) => ['comptes', 'juridique', 'social'].includes(g.id)).flatMap((g) => g.docs.map((d) => [d.id, d.nom])));
  const f = docs('fci'), c = docs('chelsy');
  for (const k of Object.keys(f)) assert.ok(c[k] || PROPRES.fci[k], `Chelsy n’a pas « ${f[k]} » (FCI l’a) : l’ajouter, ou écrire pourquoi dans PROPRES`);
  for (const k of Object.keys(c)) assert.ok(f[k] || PROPRES.chelsy[k], `FCI n’a pas « ${c[k]} » (Chelsy l’a) : l’ajouter, ou écrire pourquoi dans PROPRES`);
});
test('participations : toutes ont la même liste et leur propre nom pour reconnaître les demandes', () => {
  const g = soc('participations').groupes, ref = g[0].docs.map((d) => d.id).join();
  for (const x of g) { assert.equal(x.docs.map((d) => d.id).join(), ref, x.id); assert.ok(x.attendu && x.attendu.re, `${x.id} : attendu manque`); }
});

test('pas de fausse demande : mail à soi-même, ou mail d’avant que le papier existe', async () => {
  const { demandeDe, SOCIETES } = await import('../api/_gestion.js');
  const att = SOCIETES.fci.groupes.find((g) => g.id === 'social').docs.find((d) => d.id === 'attestation');
  const c = { etat: 'manque', periode: '2025' };
  assert.equal(demandeDe(att, c, [{ titre: 'FCI attestation Urssaf', texte: '', personnes: 'Franck, Franck Chelli <' + MOI + '>', quand: '2026-02-01' }], SOCIETES.fci.attendu), null);
  assert.equal(demandeDe(att, c, [{ titre: 'FCI attestation Urssaf', texte: '', personnes: 'Franck, Viviane', quand: '2025-03-15' }], SOCIETES.fci.attendu), null);
  assert.ok(demandeDe(att, c, [{ titre: 'FCI attestation Urssaf', texte: '', personnes: 'Franck, Viviane', quand: '2026-03-15' }], SOCIETES.fci.attendu));
});

test('papier du mois : un mail d’avant ce mois n’est pas une demande', async () => {
  const { demandeDe, SOCIETES } = await import('../api/_gestion.js');
  const fr = SOCIETES.chelsy.groupes.find((g) => g.id === 'banque').docs.find((d) => d.id === 'frais');
  const e = (quand) => [{ titre: 'Chelsy Invest relevé des frais bancaires', texte: 'frais bancaires', personnes: 'Franck, Viviane', quand }];
  assert.equal(demandeDe(fr, { etat: 'manque', periode: '2025-08' }, e('2025-04-08'), SOCIETES.chelsy.attendu), null);
});

// 05/12 (COL4) : fichiers « à classer » et cases « à vérifier » des 4 → une tâche « à trancher » chaque nuit
import { aTrancherGestion, texteATrancher } from '../api/_garde.js';
import { MOI } from './aide-adresses.js';
test('à trancher : fichiers à classer et cases à vérifier de chaque société, rien quand tout est vert', () => {
  const etats = [
    { nom: 'Compta perso', groupes: [{ nom: 'Déclaration', aClasser: [{ nom: 'a.pdf' }, { nom: 'b.pdf' }, { nom: 'c.pdf' }, { nom: 'd.pdf' }], docs: [] }] },
    { nom: 'FCI', groupes: [{ nom: 'Banque', aClasser: [], docs: [{ nom: 'Avis de couponnement', cases: [{ etat: 'a_verifier', libelle: 'janv.' }, { etat: 'ok', libelle: 'juil.' }, { etat: 'a_verifier', libelle: 'août' }] }] }] },
    { nom: 'Chelsy Invest', groupes: [{ nom: 'Banque', aClasser: [], docs: [{ nom: 'Relevé', cases: [{ etat: 'ok' }] }] }] }
  ];
  const l = aTrancherGestion(etats);
  assert.deepEqual(l, ['Compta perso · Déclaration : 4 fichiers à classer (a.pdf, b.pdf, c.pdf, …)', 'FCI · Avis de couponnement : à vérifier (janv., août)']);
  const t = texteATrancher(l, '2026-12-06', 2026);
  assert.match(t.titre, /^2026 : 2 points à trancher/);
  assert.match(t.detail, /tranche les points de la collecte/);
  assert.equal(t.source_id, 'trancher:2026:2026-12-06');
  assert.deepEqual(aTrancherGestion([etats[2]]), []);
});
