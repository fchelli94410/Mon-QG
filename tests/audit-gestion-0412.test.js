// 04/12 : audit de l'outil Gestion (FCI, Chelsy Invest, perso, participations) et de la tâche « papiers » de la nuit.
// Un test par faille corrigée (identifiant de l'audit en tête de chaque test).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SOCIETES, etatDepuisFichiers, cheminsGroupe, demandeDe, decisionGestionValide, valeurConnue, marquerConnuEtDemande,
  decisionsAvecUniques, lireDecisions, jourParis, noterChiffre, enFile, etatGestion
} from '../api/_gestion.js';
import { papiersJamaisDemandes, textePapiers, lecturesIncompletes } from '../api/_garde.js';
import { autocontroleGestion } from '../api/_autocontrole.js';
import { lignesEtatGestion } from '../api/_outils_notes.js';
import { MOI } from './aide-adresses.js';

const S = SOCIETES, AUJ = '2026-12-04';
const doc = (s, g, d) => S[s].groupes.find((x) => x.id === g).docs.find((x) => x.id === d);
const mots = (s, g, d) => doc(s, g, d).mots;
const lusVide = (soc, an) => { const m = new Map(); for (const gr of soc.groupes) for (const c of cheminsGroupe(gr, an, true)) m.set(c, { fichiers: [] }); return m; };
const etat = (s, { partout = [], envois = [], perso = {} } = {}) => etatDepuisFichiers(S[s], lusVide(S[s], 2025), 2025, AUJ, {}, partout, envois, perso);
const cs = (e, g, d) => e.groupes.find((x) => x.id === g).docs.find((x) => x.id === d).cases;
const manque = (periode = '2025') => ({ periode, etat: 'manque' });
const FREE = '01 - Immobilier/13.SCI & SAS/134.Freeriders (SCI)/Administratif';

test('H3 : les papiers propres à Chelsy ne sont pas remplis par ceux de ses SCI (fichiers et mails)', () => {
  const partout = [
    { nom: '2026-04-10 - Bilan 2025.pdf', dossier: FREE, lien: 'x' },
    { nom: '2025-03-31 - Freeriders - Compte courant Chelsy Invest.pdf', dossier: FREE, lien: 'y' },
    { nom: '2026-03-31 - Freeriders - Compte courant Chelsy Invest 2025.pdf', dossier: FREE, lien: 'z' }
  ];
  const e = etat('chelsy', { partout });
  assert.equal(cs(e, 'comptes', 'bilan')[0].etat, 'manque', 'bilan des Freeriders ≠ bilan de Chelsy');
  assert.equal(cs(e, 'banque', 'releve')[2].etat, 'manque', 'compte courant Chelsy chez Freeriders ≠ relevé bancaire de Chelsy');
  assert.equal(cs(e, 'sci', 'ccfreeriders')[0].etat, 'ok', 'le groupe « sci » garde la société large');
  // 07/12 (S6) : Chelsy (société civile) n'a plus de case « dépôt au greffe » ; même règle vérifiée sur le procès-verbal d'approbation
  const envois = [{ titre: 'Le Trident - approbation des comptes', texte: 'Bonjour, as-tu le procès-verbal d’approbation des comptes du Trident ?', personnes: 'franck, v@crowe-fideliance.fr', quand: '2026-09-02' }];
  const g = cs(etat('chelsy', { envois }), 'comptes', 'appro')[0];
  assert.equal(g.demande, undefined);
  // 07/12 (relecture G4) : PV 2025 (exercice du cabinet, collecte « mail ») non demandé = « à retrouver » (mails, OneDrive)
  assert.equal(g.periode, '2025');
  assert.match(g.aRetrouver || '', /mails reçus, puis OneDrive/);
});

test('M4 : « CI : » en majuscules dans un mail vaut Chelsy Invest', () => {
  const envois = [{ titre: 'CI : approbation des comptes', texte: 'Bonjour, peux-tu m’envoyer le procès-verbal d’approbation des comptes ?', personnes: 'franck, v@crowe-fideliance.fr', quand: '2026-11-02' }];
  assert.equal(cs(etat('chelsy', { envois }), 'comptes', 'appro')[0].demande.date, '2026-11-02');
  // 07/12 (S6) : société civile : aucune case « dépôt au greffe » (rien à demander, ni à Fideliance ni ailleurs)
  assert.equal(etat('chelsy', { envois }).groupes.find((x) => x.id === 'comptes').docs.some((d) => d.id === 'greffe'), false);
});

test('M5 : perso : un mail sur l’IFU de FCI n’est pas une demande de l’IFU perso', () => {
  const fci = [{ titre: 'FCI - IFU 2025', texte: 'Bonjour, pouvez-vous m’envoyer l’IFU 2025 du compte-titres de FCI ?', personnes: 'franck, conseiller@ca-pro.fr', quand: '2026-02-20' }];
  assert.equal(cs(etat('perso', { envois: fci }), 'justificatifs', 'ifu')[0].aDemander, true);
  const perso = [{ titre: 'IFU 2025', texte: 'Bonjour, pouvez-vous m’envoyer mon IFU 2025 ?', personnes: 'franck, conseiller@boursorama.fr', quand: '2026-02-20' }];
  assert.equal(cs(etat('perso', { envois: perso }), 'justificatifs', 'ifu')[0].demande.date, '2026-02-20');
});

test('H4 : tâche de la nuit sur un VRAI état (champ « societe ») : le nom de la participation est dans la ligne', () => {
  const e = etat('participations');
  assert.equal(e.id, undefined);
  const l = papiersJamaisDemandes([e], AUJ);
  assert.ok(l.includes('Sociétés (contrôle) · Othenys (SAS) · Bilan et liasse de l’exercice'), l[0]);
});

test('M14 : un papier des SCI de Chelsy aussi suivi dans « Sociétés (contrôle) » n’est listé qu’une fois', () => {
  const l = papiersJamaisDemandes([etat('chelsy'), etat('participations')], AUJ);
  assert.ok(!l.some((x) => /^Chelsy Invest · (Les 3M|Les Freeriders|Le Trident)/.test(x)), l.filter((x) => /Chelsy Invest · L/.test(x)).join(' | '));
  assert.ok(l.some((x) => /Les 3M \(SAS\) · Bilan et liasse/.test(x)));
  // sans l'état « participations », la ligne Chelsy reste
  assert.ok(papiersJamaisDemandes([etat('chelsy')], AUJ).some((x) => /^Chelsy Invest · Les 3M : bilan/.test(x)));
});

test('M13 : une ligne par document (mois regroupés) et détail coupé à une ligne entière avec « … et N autres »', () => {
  const l = papiersJamaisDemandes([etat('fci')], AUJ);
  const rel = l.filter((x) => /Relevé du compte courant/.test(x));
  assert.equal(rel.length, 1);
  assert.match(rel[0], /\(2025-01, 2025-02, .*2025-12\) : à retrouver \(robot du PC/);
  const liste = Array.from({ length: 40 }, (_, i) => `2025 · Société ${i} · Un papier au nom assez long pour remplir la tâche ${i}`);
  const t = textePapiers(liste, AUJ, 2025);
  assert.ok(t.detail.length <= 1000, String(t.detail.length));
  const m = /… et (\d+) autres\. Dire à Claude/.exec(t.detail);
  assert.ok(m, t.detail.slice(-120));
  const pris = t.detail.split(' ; … et ')[0].split(' ; ');
  assert.equal(pris.length + Number(m[1]), 40);
  for (const x of pris) assert.ok(liste.includes(x), 'ligne coupée : ' + x);
  assert.equal(textePapiers(['a', 'b'], AUJ).detail, 'a ; b. Dire à Claude : « prépare les demandes des papiers manquants ».');
});

test('H5 : décisions sur les participations au nom avec chiffres (les3m, les5fantastiques) acceptées', () => {
  const P = S.participations;
  assert.ok(decisionGestionValide('doc|les3m|bilan|2025', 'sansobjet', P));
  assert.ok(decisionGestionValide('doc|les5fantastiques|cc|2025', 'introuvable', P));
  assert.ok(decisionGestionValide('fic|ABCDEF', 'les3m|bilan', P));
  assert.ok(!decisionGestionValide('doc|les9m|bilan|2025', 'sansobjet', P));
});

test('H6 : lecture incomplète → pas de tâche de la nuit ; mails envoyés illisibles → anomalie', () => {
  assert.deepEqual(lecturesIncompletes([{ nom: 'FCI', erreursLecture: [], verifDemandes: { erreur: null }, verifPartout: { erreur: null } }]), []);
  assert.equal(lecturesIncompletes([{ nom: 'FCI', erreursLecture: ['215 - Banque : timeout'] }]).length, 1);
  assert.match(lecturesIncompletes([{ nom: 'FCI', erreursLecture: [], verifDemandes: { erreur: 'base 503' } }])[0], /mails envoyés/);
  assert.match(lecturesIncompletes([{ nom: 'FCI', erreursLecture: [], verifPartout: { erreur: 'x' } }])[0], /tout OneDrive/);
  assert.equal(lecturesIncompletes([{ erreur: 'société inconnue' }]).length, 1);
  const a = autocontroleGestion({ groupes: [], total: { ok: 0, manque: 0, a_verifier: 0, a_venir: 0, introuvable: 0, a_classer: 0 }, erreursLecture: [], verifPartout: { erreur: null }, verifDemandes: { erreur: 'base 503' } });
  assert.ok(a.anomalies.some((x) => x.code === 'demandes_illisibles'));
});

test('H7 : bilan / FEC / compte courant (exercice) : un mail de l’année de l’exercice parle de l’exercice d’avant', () => {
  const bilan = doc('fci', 'comptes', 'bilan');
  const e = (quand) => [{ titre: 'FCI - bilan', texte: 'Bonjour Viviane, peux-tu m’envoyer la liasse et le bilan ?', personnes: 'franck, v@crowe-fideliance.fr', quand }];
  assert.equal(demandeDe(bilan, manque(), e('2025-04-02T09:00:00Z'), S.fci.attendu), null);
  assert.equal(demandeDe(bilan, manque(), e('2026-04-02T09:00:00Z'), S.fci.attendu).date, '2026-04-02');
  const cc = doc('participations', 'letrident', 'cc');
  assert.equal(demandeDe(cc, manque(), [{ titre: 'Trident - solde compte courant 2024', texte: 'solde du compte courant', personnes: 'franck, christophe', quand: '2025-03-10' }], /trident/), null);
});

test('B4 : date des mails en heure de Paris', () => {
  assert.equal(jourParis('2025-12-31T23:30:00Z'), '2026-01-01');
  assert.equal(jourParis('2026-06-30T21:59:00+00:00'), '2026-06-30');
  assert.equal(jourParis('2026-03-15'), '2026-03-15');
  const greffe = doc('fci', 'comptes', 'greffe');
  const e = [{ titre: 'FCI dépôt des comptes 2025', texte: 'peux-tu m’envoyer le certificat de dépôt des comptes', personnes: 'franck, v@crowe-fideliance.fr', quand: '2025-12-31T23:30:00+00:00' }];
  assert.equal(demandeDe(greffe, manque(), e, S.fci.attendu).date, '2026-01-01');
});

test('H11b : réponse « merci bien reçu », envoi d’une pièce jointe, mois non cité : pas une demande', () => {
  const att = { id: 'urssaf', mots: /attestation.{0,40}urssaf|urssaf.{0,40}attestation/i, freq: 'an', apres: 4 };
  const c = manque();
  const merci = { quand: '2026-02-03T10:00:00Z', personnes: 'Franck Chelli <' + MOI + '>, Fideliance <x@fideliance.fr>', titre: 'RE: Votre attestation Urssaf 2025 FCI est disponible', texte: 'Merci, bien reçu.\nDe : Fideliance' };
  assert.equal(demandeDe(att, c, [merci], /fci/), null);
  assert.ok(demandeDe(att, c, [{ ...merci, texte: 'Merci. Peux-tu aussi m’envoyer l’attestation Urssaf ?' }], /fci/));
  const pj = { quand: '2026-02-03T10:00:00Z', personnes: 'Franck <f@altedis.com>, Banque <b@bred.fr>', titre: 'Dossier prêt FCI', texte: 'Pièces jointes : Attestation URSSAF 2025 FCI.pdf\nBonjour, voici les pièces.' };
  assert.equal(demandeDe(att, c, [pj], /fci/), null);
  const rel = doc('fci', 'banque', 'releve');
  const mai = [{ quand: '2025-06-12T10:00:00Z', personnes: 'Franck <f@altedis.com>, Banque <b@ca.fr>', titre: 'Relevé de mai FCI', texte: 'Pouvez-vous m’envoyer le relevé de mai ?' }];
  assert.deepEqual(['2025-03', '2025-05', '2025-06'].map((p) => !!demandeDe(rel, manque(p), mai, S.fci.attendu)), [false, true, false]);
  const num = [{ quand: '2025-06-12T10:00:00Z', personnes: 'Franck, Banque <b@ca.fr>', titre: 'FCI relevés', texte: 'Pouvez-vous m’envoyer le relevé 03/2025 ?' }];
  assert.ok(demandeDe(rel, manque('2025-03'), num, S.fci.attendu));
});

test('H11 : une décision « une fois » (…|unique) d’une autre année vaut pour celle-ci, l’année lue prime', () => {
  const d = decisionsAvecUniques({ 'doc|juridique|kbis|unique': 'sansobjet' }, [
    { 'doc|juridique|convention|unique': 'introuvable', 'doc|banque|releve|2026-01': 'sansobjet', 'doc|juridique|kbis|unique': 'introuvable' }, null]);
  assert.deepEqual(d, { 'doc|juridique|kbis|unique': 'sansobjet', 'doc|juridique|convention|unique': 'introuvable' });
});

test('M1 : décisions : seul un fichier absent vaut {} ; une lecture en échec ou illisible est dite', async () => {
  assert.deepEqual(await lireDecisions('t', 'a/b.json', async () => null), { decisions: {} });
  assert.deepEqual(await lireDecisions('t', 'a/b.json', async () => ({ k: 'v' })), { decisions: { k: 'v' } });
  assert.match((await lireDecisions('t', 'a/b.json', async () => { throw new Error('OneDrive a répondu 400'); })).erreur, /400/);
  assert.match((await lireDecisions('t', 'a/b.json', async () => 'texte')).erreur, /illisible/);
  await assert.rejects(lireDecisions('t', 'a/b.json', async () => { throw Object.assign(new Error('refus'), { reconnect: true }); }), /refus/);
});

test('M1 + B6 : etatGestion dit l’échec des décisions et la coupure des mails envoyés (10 pages)', async () => {
  const avant = globalThis.fetch, env = { u: process.env.SUPABASE_URL, k: process.env.SUPABASE_SERVICE_KEY };
  process.env.SUPABASE_URL = 'https://faux.supabase.local'; process.env.SUPABASE_SERVICE_KEY = 'x';
  const lignes = JSON.stringify(Array.from({ length: 1000 }, (_, i) => ({ titre: 'x' + i, texte: '', personnes: 'a, b', quand: '2025-02-01', lien: null })));
  globalThis.fetch = async (url) => {
    url = String(url);
    if (url.includes('qg_memoire')) return new Response(url.includes('mail_envoye') ? lignes : '[]', { status: 200 });
    if (url.includes('supabase')) return new Response('[]', { status: 200 });
    if (url.includes('graph.microsoft.com')) return new Response('', { status: /d%C3%A9cisions\.json:\/content/.test(url) ? 400 : 404 });
    return new Response('{"message":"non"}', { status: 500 });
  };
  try {
    const d = await etatGestion('t', { societe: 'fci', an: 2025, frais: true });
    assert.equal(d.verifDemandes.coupe, true);
    assert.equal(d.verifDemandes.mails, 10000);
    assert.ok(d.erreursLecture.some((x) => /décisions\.json : OneDrive a répondu 400/.test(x)), JSON.stringify(d.erreursLecture));
  } finally {
    globalThis.fetch = avant;
    if (env.u === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = env.u;
    if (env.k === undefined) delete process.env.SUPABASE_SERVICE_KEY; else process.env.SUPABASE_SERVICE_KEY = env.k;
  }
});

test('M12 : info connue : 1GB ET 6DE toutes deux ; l’avance seulement par sa clé', () => {
  const g = doc('perso', 'justificatifs', 'gerant');
  const seul1GB = { annee2025: { revenus: [{ libelle: 'Revenus de gérant (case 1GB)', montant: 27655 }] } };
  assert.equal(valeurConnue(g, 2025, seul1GB), null);
  assert.equal(marquerConnuEtDemande(g, manque(), 2025, [], null, seul1GB).etat, 'manque');
  const lesDeux = { annee2025: { revenus: [{ libelle: 'Revenus de gérant (case 1GB)', montant: 27655 }, { libelle: 'CSG déductible', montant: -163 }] } };
  const v = valeurConnue(g, 2025, lesDeux);
  assert.match(v.texte, /27655 € ; CSG déductible : -163 €/);
  // 06/12 (V1) : connus dans perso.json mais sans preuve : « à vérifier » (jamais vert, jamais à demander), les deux chiffres dits
  const c2 = marquerConnuEtDemande(g, manque(), 2025, [], null, lesDeux);
  assert.equal(c2.etat, 'a_verifier'); assert.equal(c2.aDemander, undefined);
  assert.match(c2.motif, /1GB.*CSG/);
  const av = doc('perso', 'declaration', 'avance');
  assert.equal(valeurConnue(av, 2026, { annee2025: { revenus: [{ libelle: 'Avance sur commission Airbnb', montant: 120 }] } }), null);
  assert.equal(valeurConnue(av, 2026, { annee2025: { avis: { avance: 2604 } } }).montant, 2604);
});

test('M11 : etat_gestion transmet « mal_adresse » à Claude', () => {
  const d = { groupes: [{ nom: 'Urssaf du gérant', docs: [{ nom: 'Attestation', ou: 'urssaf.fr', cases: [{ etat: 'manque', periode: '2025', libelle: 'revenus 2025', demande: { a: 'Viviane', date: '2026-12-03', objet: 'FCI docs' }, malAdresse: 'ce papier se récupère toi-même : urssaf.fr' }] }] }] };
  assert.equal(lignesEtatGestion(d, 'manque')[0].mal_adresse, 'ce papier se récupère toi-même : urssaf.fr');
});

test('H10 (chaîne) : 3 chiffres notés en même temps sont tous gardés ; écriture écrasée ailleurs → réessai', async () => {
  const pause = () => new Promise((r) => setTimeout(r, 5));
  let base = {};
  const m = { etatLire: async () => { await pause(); return JSON.parse(JSON.stringify(base)); }, etatEcrire: async (k, v) => { await pause(); base = JSON.parse(JSON.stringify(v)); } };
  const r = await Promise.all([
    noterChiffre({ an: 2025, libelle: 'Revenus de gérant (case 1GB)', montant: 42000, source: 'avis 2026' }, m),
    noterChiffre({ an: 2025, libelle: 'CSG déductible (case 6DE)', montant: 1200, source: 'avis 2026' }, m),
    noterChiffre({ an: 2025, cle: 'avis.avance', libelle: 'Avance de janvier', montant: 850, source: 'avis 2026' }, m)]);
  assert.deepEqual(r.map((x) => x.ok), [true, true, true]);
  assert.equal(base.annee2025.length, 3);
  // un autre serveur écrase la 1re écriture : relu, absent → réécrit
  let ecrasee = false; base = {};
  const m2 = { etatLire: m.etatLire, etatEcrire: async (k, v) => { await m.etatEcrire(k, v); if (!ecrasee) { ecrasee = true; base = { annee2024: [] }; } } };
  assert.equal((await noterChiffre({ an: 2025, libelle: 'X', montant: 1, source: 'avis 2026' }, m2)).ok, true);
  assert.equal(base.annee2025.length, 1);
  const jamais = { etatLire: async () => ({}), etatEcrire: async () => {} };
  assert.ok((await noterChiffre({ an: 2025, libelle: 'X', montant: 1, source: 'avis 2026' }, jamais)).erreur);
  // file d'attente : l'ordre est gardé même si une tâche échoue
  const ordre = [];
  await Promise.all([enFile('t', async () => { await pause(); ordre.push(1); throw new Error('x'); }).catch(() => {}), enFile('t', async () => { ordre.push(2); })]);
  assert.deepEqual(ordre, [1, 2]);
});

test('H9, H10, M2, M3, M8, M15, B1, B2 : mots des documents ni trop larges ni trop étroits', () => {
  // H9 attestation Urssaf ≠ attestation de vigilance
  assert.ok(!mots('fci', 'social', 'attestation').test('2026-02-10 - Urssaf - Attestation de vigilance FCI.pdf'));
  assert.ok(!mots('fci', 'social', 'attestation').test('2026-02-10 - Urssaf - Attestation de régularité FCI.pdf'));
  assert.ok(mots('fci', 'social', 'attestation').test('2026-02-10 - Urssaf - Attestation annuelle des cotisations 2025 - FCI.pdf'));
  // H10 avis d'impôt sur le revenu ≠ taxe foncière / d'habitation
  const avis = mots('perso', 'declaration', 'avis');
  assert.ok(!avis.test('2026-09-01 - Avis d’impôt 2026 taxes foncières Montévrain.pdf'));
  assert.ok(!avis.test("2026-09-01 - Avis d'impôt 2026 - Taxe d'habitation résidence secondaire.pdf"));
  assert.ok(avis.test('2026 - Avis impot 2026 sur revenus 2025.pdf'));
  // M2 greffe : dépôt ou certificat, pas une cession ou une modification de statuts
  const greffe = mots('chelsy', 'comptes', 'greffe');
  assert.ok(!greffe.test('2026-02-14 - Chelsy Invest - Greffe - dépôt acte de cession de parts.pdf'));
  assert.ok(!greffe.test('2026-03-01 - Facture Infogreffe - modification statuts.pdf'));
  assert.ok(greffe.test('2026-07-10 - Récépissé de dépôt au greffe - Chelsy Invest.pdf'));
  // M2 participations : AG extraordinaire, réception de travaux ≠ approbation
  const appro = mots('participations', 'othenys', 'appro');
  assert.ok(!appro.test('2026-03-02 - Othenys - PV assemblée générale extraordinaire augmentation de capital.pdf'));
  assert.ok(!appro.test('2026-02-11 - Othenys - Procès-verbal de réception des travaux.pdf'));
  assert.ok(appro.test('2026-06-30 - Othenys - PV AG approbation des comptes 2025.pdf'));
  // M2 bilan : l'approbation ou le dépôt des comptes annuels ne sont pas le bilan
  for (const [s, g] of [['fci', 'comptes'], ['chelsy', 'comptes']]) {
    const b = mots(s, g, 'bilan');
    assert.ok(!b.test('2026-06-20 - Décisions associé unique approbation des comptes annuels 2025.pdf'), s);
    assert.ok(!b.test('2026-07-10 - Certificat de dépôt des comptes annuels 2025.pdf'), s);
    assert.ok(b.test('2026-05-10 - Comptes annuels 2025.pdf'), s);
  }
  assert.ok(!mots('participations', 'othenys', 'bilan').test('2026-06-30 - Othenys - PV approbation des comptes annuels 2025.pdf'));
  assert.ok(mots('participations', 'othenys', 'bilan').test('Othenys - Comptes annuels 2025.pdf'));
  // M2 honoraires Fideliance du bilan ≠ facture de formalités juridiques
  assert.ok(!mots('fci', 'frais', 'fideliance').test('2026-01-31 - Fideliance - Facture formalités juridiques (transfert de siège).pdf'));
  assert.ok(mots('fci', 'frais', 'fideliance').test('2026-11-16 - Facture Fideliance 00406529 - FCI.pdf'));
  assert.ok(!mots('chelsy', 'comptes', 'fideliance').test('2026-02-01 - Facture Fideliance cession de parts - Chelsy Invest.pdf'));
  // M3 frais bancaires annuels ≠ relevé annuel du portefeuille titres
  assert.ok(!mots('fci', 'banque', 'frais').test('2026-01-15 - Relevé annuel portefeuille titres au 31_12_2025.pdf'));
  assert.ok(mots('fci', 'banque', 'frais').test('2026-01-20 - Relevé annuel des frais bancaires - FCI.pdf'));
  // M8 compte courant Chelsy chez Freeriders / Trident : le bilan seul ne suffit pas
  assert.ok(!mots('chelsy', 'sci', 'ccfreeriders').test('2026-04-20 - Freeriders - Bilan 2025.pdf'));
  assert.ok(!mots('chelsy', 'sci', 'cctrident').test('2026-04-20 - Plaquette Le Trident 2025.pdf'));
  assert.ok(mots('chelsy', 'sci', 'cctrident').test('2026-04-20 - Le Trident - Compte courant Chelsy Invest 2025.pdf'));
  // M15 Les 3M : une convocation d'AG, « les 3 mois » ≠ bilan
  assert.ok(!mots('chelsy', 'sci', 'les3m').test('2026-05-02 - Les3M - AG convocation.pdf'));
  assert.ok(!mots('chelsy', 'sci', 'les3m').test('2026-02-01 - Point sur les 3 mois de comptes Freeriders.pdf'));
  assert.ok(mots('chelsy', 'sci', 'les3m').test('2026-04-30 - Les 3M - Bilan 2025.pdf'));
  // B1 IS en majuscules seulement (« acompte mission » n'est pas un acompte d'IS)
  for (const s of ['fci', 'chelsy']) {
    const is = mots(s, 'comptes', 'is');
    assert.ok(!is.test('2027-01-20 - Fideliance - Acompte mission bilan.pdf'), s);
    assert.ok(is.test('2026-05-15 - Solde IS 2025.pdf'), s);
    assert.ok(is.test("2026-03-15 - Acompte d'IS - mars.pdf"), s);
    assert.ok(is.test('2026-05-15 - Impôt sur les sociétés 2025.pdf'), s);
  }
  assert.ok(!mots('chelsy', 'comptes', 'is').test('2026-05-15 - Les3M - Solde IS 2025.pdf'));
  // B2 frais bancaires Chelsy : « Votre relevé » n'est pas un e-relevé
  assert.ok(!mots('chelsy', 'banque', 'frais').test('2026-04-05 - Crédit Agricole - Votre relevé de compte courant.pdf'));
  assert.ok(mots('chelsy', 'banque', 'frais').test('2026-04-05 - E-relevé frais - Chelsy Invest.pdf'));
});

test('B5 : écran : « À vérifier » listé, « à récupérer toi-même » pas en rouge, « déjà connu » sans lien vide', async () => {
  const fs = await import('node:fs'), vm = await import('node:vm');
  const code = fs.readFileSync(new URL('../public/gestion.js', import.meta.url), 'utf8');
  const app = { innerHTML: '', querySelectorAll: () => [], querySelector: () => null };
  const total = { ok: 1, manque: 2, a_verifier: 1, a_venir: 0, introuvable: 0, a_classer: 0 };
  const donnees = { titre: 'Gestion FCI', couleur: '#000', resume: 'r', aujourdhui: AUJ, an: 2026, maj: '2026-12-04T10:00:00Z', total, attendus: [], groupes: [{ id: 'banque', nom: 'Banque', gestion: 'g', dossiersAbsents: [], aClasser: [], compte: { ok: 1, manque: 2, a_verifier: 1 }, docs: [
    { id: 'releve', nom: 'Relevé', freq: 'an', collecte: 'toi', ou: 'Crédit Agricole', cases: [{ periode: '2026', libelle: '2026', etat: 'manque', aDemander: true }] },
    { id: 'greffe', nom: 'Greffe', freq: 'an', collecte: 'comptable', ou: 'Fideliance', cases: [{ periode: '2026', libelle: '2026', etat: 'manque', aDemander: true }] },
    { id: 'navigo', nom: 'Navigo', freq: 'an', collecte: 'mail', ou: 'IDFM', cases: [{ periode: '2026', libelle: 'mars', etat: 'a_verifier' }] },
    { id: 'gerant', nom: 'Gérant', freq: 'an', collecte: 'comptable', ou: 'x', cases: [{ periode: '2026', libelle: '2026', etat: 'ok', connu: {}, fichiers: [{ nom: '1GB : 1 € (déjà connu)', lien: null }] }] }] }] };
  const ctx = {
    document: { getElementById: (id) => (id === 'app' ? app : null), title: '', documentElement: { style: { setProperty() {} }, dataset: {} } },
    location: { search: '?s=fci', replace() {} }, history: { replaceState() {} }, URLSearchParams,
    fetch: async () => ({ status: 200, ok: true, json: async () => donnees }), console
  };
  ctx.window = { matchMedia: () => ({ matches: false }), QG_lisible: (m) => m };
  vm.runInNewContext(code, ctx);
  for (let i = 0; i < 40 && !/À récupérer/.test(app.innerHTML); i++) await new Promise((r) => setTimeout(r, 5));
  const h = app.innerHTML;
  assert.match(h, /Navigo[\s\S]*À vérifier : mars/);
  assert.match(h, /Relevé<br>[\s\S]*?À récupérer toi-même/);
  assert.match(h, /Greffe<br>[\s\S]*?color:var\(--manque\)">Pas encore demandé/);
  assert.ok(!/href=""/.test(h), 'lien vide');
});
