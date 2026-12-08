// Audit 2 des outils de gestion (04/12/2026) : un test par point corrigé, plus un test de propriétés sur la règle unique
// de période (periodeDuDocument, api/_lmnp_dates.js) partagée par cases, fichierCouvreCase, trouverAilleurs, anneeRevenus,
// exerciceDe et demandeDe. Fonctions pures, aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const G = await import('../api/_gestion.js');
const L = await import('../api/_lmnp.js');
const { papiersJamaisDemandes } = await import('../api/_garde.js');
const { SOCIETES, etatDepuisFichiers, demandeDe, anneeRevenus, casesGestion } = G;
const { BIENS, cases, fichierCouvreCase, trouverAilleurs, periodeDuDocument } = L;

const AUJ = '2026-12-04';
const docDe = (s, g, d) => s.groupes.find((x) => x.id === g).docs.find((x) => x.id === d);
const caseDe = (e, g, d) => e.groupes.find((x) => x.id === g).docs.find((x) => x.id === d).cases[0];

test('G1 : papier de clôture tardif qui cite un exercice plus ancien (« comptes 2024 ») ne compte pas pour 2025', () => {
  const fci = SOCIETES.fci;
  const dos = '02 - Activités Professionnelles/21.FCI/211 - Juridique';
  const fichiers = [
    { id: 'g1abcd', nom: '2026-01-12 - Greffe - Certificat de dépôt des comptes 2024 - FCI.pdf', dossier: dos, lien: 'L' },
    { id: 'a1abcd', nom: '2026-01-05 - FCI - Décisions de l’associé unique - approbation des comptes 2024.pdf', dossier: dos, lien: 'L' }
  ];
  const lus = new Map([[dos, { fichiers, absent: false }]]);
  const e = etatDepuisFichiers(fci, lus, 2025, AUJ, {}, [], [], {});
  assert.equal(caseDe(e, 'comptes', 'greffe').etat, 'manque');
  assert.equal(caseDe(e, 'comptes', 'appro').etat, 'manque');
  const t = papiersJamaisDemandes([e], AUJ);
  assert.ok(t.some((x) => /greffe/i.test(x)) && t.some((x) => /approbation/i.test(x)));
  // ils comptent pour l'exercice 2024
  const e24 = etatDepuisFichiers(fci, lus, 2024, AUJ, {}, [], [], {});
  assert.equal(caseDe(e24, 'comptes', 'greffe').etat, 'ok');
  assert.equal(caseDe(e24, 'comptes', 'appro').etat, 'ok');
});

test('G2 : attestation « cotisations 2025 » reçue en mai 2026 = revenus 2025, pas 2026', () => {
  const fci = SOCIETES.fci;
  const f = { id: 'x1abcd', nom: '2026-05-12 - Urssaf - Attestation annuelle des cotisations 2025 - FCI.pdf', lien: 'L', dossier: '02 - Activités Professionnelles/21.FCI/216 - Rémunération et social' };
  assert.equal(anneeRevenus(f, 4), 2025);
  const lus = new Map([[f.dossier, { fichiers: [f], absent: false }]]);
  assert.equal(caseDe(etatDepuisFichiers(fci, lus, 2025, AUJ, {}, [], [], {}), 'social', 'attestation').etat, 'ok');
  const e26 = etatDepuisFichiers(fci, lus, 2026, '2027-05-15', {}, [], [], {});
  assert.equal(caseDe(e26, 'social', 'attestation').etat, 'manque');
  assert.ok(papiersJamaisDemandes([e26], '2027-05-15').some((x) => /Attestation/i.test(x)));
  // règles d'avant gardées
  assert.equal(anneeRevenus({ nom: '2026-03-10 - IFU (relevé fiscal) revenus 2025 - CA.pdf' }, 3), 2025);
  assert.equal(anneeRevenus({ nom: '2026-02-10 - IFU - CA.pdf' }, 3), 2025);
  assert.equal(anneeRevenus({ nom: '2025-12-20 - IFU.pdf' }, 3), 2025);
});

test('G3 : un mail qui cite une autre année que celle de la période n’est pas la demande', () => {
  const ch = SOCIETES.chelsy, fci = SOCIETES.fci;
  const P = 'Franck Chelli <franck@x.fr>, Vanessa <v.soubrier@crowe-fideliance.fr>';
  const m1 = [{ titre: 'Chelsy Invest - liasse 2024', texte: 'Bonjour Vanessa, peux-tu m’envoyer la liasse fiscale 2024 de Chelsy ? Je ne l’ai jamais reçue.', personnes: P, quand: '2026-06-20T08:00:00Z' }];
  const attCh = ch.groupes.find((g) => g.id === 'comptes').attendu;
  assert.equal(demandeDe(docDe(ch, 'comptes', 'bilan'), { etat: 'manque', periode: '2025' }, m1, attCh), null);
  const e = etatDepuisFichiers(ch, new Map(), 2025, '2026-07-10', {}, [], m1, {});
  // 07/12 (relecture G4) : bilan 2025 (exercice du cabinet, collecte « mail ») non demandé = « à retrouver », jamais « pas encore demandé »
  assert.ok(!caseDe(e, 'comptes', 'bilan').demande && !caseDe(e, 'comptes', 'bilan').aDemander);
  assert.match(caseDe(e, 'comptes', 'bilan').aRetrouver || '', /mails reçus, puis OneDrive/);
  assert.ok(papiersJamaisDemandes([e], '2026-07-10').some((x) => /Chelsy Invest · Bilan.* : à retrouver \(/i.test(x)));
  // la même demande pour la liasse 2025 compte
  const m1b = [{ ...m1[0], titre: 'Chelsy Invest - liasse 2025', texte: 'Bonjour Vanessa, peux-tu m’envoyer la liasse fiscale 2025 de Chelsy ?' }];
  assert.ok(demandeDe(docDe(ch, 'comptes', 'bilan'), { etat: 'manque', periode: '2025' }, m1b, attCh));
  // papier du mois : « relevé de janvier » envoyé en février 2026 = janvier 2026, pas janvier 2025
  const rel = docDe(fci, 'banque', 'releve');
  const m2 = [{ titre: 'FCI relevé de janvier', texte: 'Peux-tu m’envoyer le relevé de janvier du compte FCI ?', personnes: 'Franck Chelli <franck@x.fr>, Banque <conseiller@ca.fr>', quand: '2026-02-10T09:00:00Z' }];
  assert.equal(demandeDe(rel, { etat: 'manque', periode: '2025-01' }, m2, fci.attendu), null);
  assert.ok(demandeDe(rel, { etat: 'manque', periode: '2026-01' }, m2, fci.attendu));
});

test('M1 : écran — un seul mois demandé n’efface pas « Pas encore demandé » des autres mois', async () => {
  const fci = SOCIETES.fci;
  const envois = [{ titre: 'Facture Claude août FCI', texte: 'Bonjour, pouvez-vous m’envoyer la facture Claude Pro d’août 2026 pour FCI ?', personnes: 'Franck Chelli <f@x.fr>, Anthropic <support@anthropic.com>', quand: '2026-09-02T08:00:00Z' }];
  const etat = etatDepuisFichiers(fci, new Map(), 2026, AUJ, {}, [], envois, {});
  const donnees = { ...etat, maj: '2026-12-04T10:00:00Z', attendus: [], groupes: etat.groupes.filter((g) => g.id === 'frais').map((g) => ({ ...g, docs: g.docs.filter((d) => d.id === 'claude') })) };
  const app = { innerHTML: '', querySelectorAll: () => [], querySelector: () => null };
  const ctx = { document: { getElementById: (id) => (id === 'app' ? app : null), title: '', documentElement: { style: { setProperty() {} }, dataset: {} } },
    location: { search: '?s=fci', replace() {} }, history: { replaceState() {} }, URLSearchParams, fetch: async () => ({ status: 200, ok: true, json: async () => donnees }), console };
  ctx.window = { matchMedia: () => ({ matches: false }), QG_lisible: (m) => m };
  vm.runInNewContext(fs.readFileSync(new URL('../public/gestion.js', import.meta.url), 'utf8'), ctx);
  for (let i = 0; i < 100 && !/Claude/.test(app.innerHTML); i++) await new Promise((r) => setTimeout(r, 5));
  const texte = app.innerHTML.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert.match(texte, /Demandé à Anthropic .* le 02\/09 \(août\)/);
  assert.match(texte, /Pas encore demandé \(sept\., oct\., nov\.\)/);
});

test('M2 : revenu de gérant (1GB/6DE) demandé à Fideliance en citant FCI = demandé (07/12 : et signalé « mal adressé »)', () => {
  const perso = SOCIETES.perso;
  const envois = [{ titre: 'Rémunération du gérant 2025', texte: 'Bonjour Vanessa, peux-tu m’envoyer le montant de la rémunération du gérant de FCI pour 2025 (case 1GB) et la CSG déductible ?', personnes: 'Franck Chelli <f@x.fr>, Vanessa <v.soubrier@crowe-fideliance.fr>', quand: '2026-11-25T09:00:00Z' }];
  const e = etatDepuisFichiers(perso, new Map(), 2025, AUJ, {}, [], envois, {});
  const c = caseDe(e, 'justificatifs', 'gerant');
  assert.equal(c.demande && c.demande.date, '2026-11-25');
  assert.ok(!c.aDemander);
  // 07/12 (P4) : le montant est sur la déclaration déposée (2025) : une demande à Fideliance est signalée, jamais « jamais demandé »
  const l = papiersJamaisDemandes([e], AUJ).filter((x) => /gérant/i.test(x));
  assert.equal(l.length, 1);
  assert.match(l[0], /demandé à Vanessa .* mais ce papier se récupère toi-même : ta déclaration de revenus déposée/);
  assert.doesNotMatch(c.malAdresse || '', /Fideliance/);
});

test('F1 : Chelsy — papier « … - CI.pdf » rangé ailleurs dans OneDrive retrouvé (CI après un « / »)', () => {
  const ch = SOCIETES.chelsy;
  for (const nom of ['2026-05-15 - Liasse fiscale 2025 - CI.pdf', '2026-05-15 - Liasse fiscale 2025 - Chelsy.pdf']) {
    const e = etatDepuisFichiers(ch, new Map(), 2025, AUJ, {}, [{ id: 'p1abcd', nom, dossier: '00 - A TRAITER', lien: 'L1' }], [], {});
    assert.equal(caseDe(e, 'comptes', 'bilan').etat, 'ok', nom);
  }
  assert.ok(ch.groupes.find((g) => g.id === 'comptes').attendu.test('00 - A TRAITER/CI'));
  // « ci » en minuscules (« ci-joint ») n'est toujours pas Chelsy
  const e = etatDepuisFichiers(ch, new Map(), 2025, AUJ, {}, [{ id: 'p2abcd', nom: '2026-05-15 - Liasse fiscale 2025 - ci-joint.pdf', dossier: '00 - A TRAITER', lien: 'L' }], [], {});
  assert.notEqual(caseDe(e, 'comptes', 'bilan').etat, 'ok');
});

test('L-G6 : décompte annuel reçu en 2026 qui cite 2025 = 2025', () => {
  const doc = BIENS.find((b) => b.id === 'lehavre').docs.find((d) => d.id === 'decompte');
  const fichiers = [{ nom: '2026-05-12 - Décompte de charges 2025 - Le Havre.pdf', lien: 'x', dossier: 'LMNP26/Le Havre' }];
  assert.equal(cases(doc, fichiers, 2025, AUJ)[0].etat, 'ok');
  assert.notEqual(cases(doc, fichiers, 2026, AUJ)[0].etat, 'ok');
  const ex = [{ nom: '2026-05-12 - Décompte de charges exercice 2025 - Le Havre.pdf', lien: 'x' }];
  assert.equal(cases(doc, ex, 2025, AUJ)[0].etat, 'ok');
});

test('L-M3 : appel trimestriel « T2 2026 » reçu en mars = T2 2026', () => {
  const doc = BIENS.find((b) => b.id === 'courbevoie').docs.find((d) => d.id === 'copro');
  const fichiers = [{ nom: '2026-03-20 - Estale AF T2 2026.pdf', lien: 'x' }, { nom: '2025-12-18 - Estale AF T1 2026.pdf', lien: 'y' }];
  const cs = cases(doc, fichiers, 2026, AUJ);
  assert.deepEqual(cs.find((c) => c.periode === '2026-T1').fichiers.map((f) => f.nom), ['2025-12-18 - Estale AF T1 2026.pdf']);
  assert.deepEqual(cs.find((c) => c.periode === '2026-T2').fichiers.map((f) => f.nom), ['2026-03-20 - Estale AF T2 2026.pdf']);
  assert.equal(cases(doc, fichiers, 2025, AUJ).find((c) => c.periode === '2025-T4').etat, 'manque');
});

test('règle unique : années citées, formulaires, dates complètes, PV AGO', () => {
  assert.equal(periodeDuDocument('2026-01-12 - Greffe - dépôt des comptes 2024.pdf', { an: 2026, mois: 1, jour: 12 }, { freq: 'an', cloture: true }).annee, 2024);
  assert.equal(periodeDuDocument('2026-04-10 - Liasse 2033.pdf', { an: 2026, mois: 4, jour: 10 }, { freq: 'an-1' }).annee, 2025, '2033 est un formulaire');
  // 04/12 (audit 4, M4) : exception « année de l'événement » seulement pour les papiers marqués anneeEvenement (config/gestion.json)
  assert.equal(periodeDuDocument('2026-06-20 - PV AGO 2026.pdf', { an: 2026, mois: 6, jour: 20 }, { freq: 'an', cloture: true, anneeEvenement: true }).annee, 2025, 'année de l’AGO');
  assert.equal(periodeDuDocument('2027-03-15 - Acompte IS 2027 n°1.pdf', { an: 2027, mois: 3, jour: 15 }, { freq: 'an', cloture: true }).annee, 2027, 'acompte de l’exercice cité');
  assert.equal(periodeDuDocument('2026-06-20 - comptes clos le 31_12_2025.pdf', { an: 2026, mois: 6, jour: 20 }, { freq: 'an-1' }).annee, 2025);
  assert.deepEqual(periodeDuDocument('2025 - Relevé n°12 du 02_01_2026.pdf', { an: 2025, mois: 12, jour: null }, { freq: 'mois', mois: [12] }), { annee: 2025, mois: 12 });
  assert.deepEqual(periodeDuDocument('2026-03-20 - AF T2 2026.pdf', { an: 2026, mois: 3, jour: 20 }, { freq: 'trimestre' }), { annee: 2026, trimestre: 2 });
  // document annuel « sur les revenus 2025 » (avis, déclaration) : papier de 2026 ; 2042 est un formulaire
  assert.equal(periodeDuDocument('2026-08-01 - Avis d’impôt sur les revenus 2025.pdf', { an: 2026, mois: 8, jour: 1 }, { freq: 'an' }).annee, 2026);
  assert.equal(periodeDuDocument('2026 - Avis impot 2026 sur revenus 2025.pdf', { an: 2026, mois: null, jour: null }, { freq: 'an' }).annee, 2026);
  assert.equal(periodeDuDocument('2026-05-20 - Déclaration 2042 - revenus 2025.pdf', { an: 2026, mois: 5, jour: 20 }, { freq: 'an', apres: 6 }).annee, 2025);
  // fichier sans date au début, nom qui cite une seule année : cette année-là
  assert.equal(periodeDuDocument('Bilan FCI 2024.pdf', { an: 2024, mois: null, jour: null }, { freq: 'an-1' }, 'cite').annee, 2024);
});

// ---------- Propriétés : toutes les fonctions donnent la même période ; une seule année citée = cette année ----------
test('propriétés : cases, fichierCouvreCase et trouverAilleurs d’accord ; une seule année citée n’est jamais comptée ailleurs', () => {
  const MOIS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const types = {
    cloture: { id: 't', freq: 'an', cloture: true, mots: /papier/i },
    evenement: { id: 't', freq: 'an', cloture: true, anneeEvenement: true, mots: /papier/i },
    apres: { id: 't', freq: 'an', apres: 4, mots: /papier/i },
    an: { id: 't', freq: 'an', mots: /papier/i },
    'an-1': { id: 't', freq: 'an-1', mots: /papier/i },
    'an+1': { id: 't', freq: 'an+1', mots: /papier/i },
    mois: { id: 't', freq: 'mois', mois: MOIS, mots: /papier/i },
    moisSuivant: { id: 't', freq: 'mois', mois: MOIS, moisSuivant: true, mots: /papier/i },
    trimestre: { id: 't', freq: 'trimestre', mots: /papier/i }
  };
  const N = 2025;
  const dates = ['2024-12-28', '2025-01-15', '2025-06-10', '2025-12-31', '2026-01-05', '2026-03-20', '2026-05-12', '2026-07-31', '2026-08-01', '2026-12-20', '2027-01-03', '2026-04', '2026', '2025', ''];
  const citees = [null, N - 2, N - 1, N, N + 1, 2033];
  let essais = 0;
  // 04/12 (audit 3) : montant aléatoire de 1000,00 à 2999,99 € dans le nom (« - 2040,00 € - ») : il ne change jamais la période
  let graine = 20261204;
  const hasard = () => { graine = (graine * 1103515245 + 12345) % 2147483648; return graine / 2147483648; };
  const montant = () => { const c = 100000 + Math.floor(hasard() * 200000); const e = String(Math.floor(c / 100)); return `${hasard() < 0.3 ? e.replace(/^(\d)/, '$1 ') : e},${String(c % 100).padStart(2, '0')} €`; };
  const vue = (cs) => cs.map((c) => `${c.periode}:${c.etat}`).join(' ');
  for (const [type, doc] of Object.entries(types)) {
    for (const date of dates) for (const cite of citees) for (const exercice of [false, true]) for (const trim of [false, true]) {
      if ((exercice || trim) && cite === null) continue;
      const corps = `Papier${cite !== null ? (exercice ? ' exercice ' : trim ? ' T2 ' : ' ') + cite : ''}`;
      const nom = `${date ? date + ' - ' : ''}${corps} - FCI.pdf`;
      const f = { id: 'f1abcd', nom, lien: 'L', dossier: 'X/FCI' };
      const seule = cite !== null && cite !== 2033 ? cite : null;
      for (const an of [N - 1, N, N + 1]) {
        const mt = montant();
        const fm = { ...f, nom: `${date ? date + ' - ' : ''}${corps} - ${mt} - FCI.pdf` };
        assert.equal(vue(casesGestion(doc, [fm], an, '2030-01-01')), vue(casesGestion(doc, [f], an, '2030-01-01')), `le montant ${mt} change la période : ${type} « ${fm.nom} » an ${an}`);
        for (const c of casesGestion(doc, [f], an, '2030-01-01')) {
          const compte = c.etat === 'ok';
          const vide = { ...c, etat: 'manque' };
          essais++;
          const ici = `${type} « ${nom} » an ${an} case ${c.periode}`;
          assert.equal(fichierCouvreCase(doc, vide, f), compte, `fichierCouvreCase ≠ cases : ${ici}`);
          assert.equal(!!trouverAilleurs(doc, vide, [f], /fci/), compte, `trouverAilleurs ≠ cases : ${ici}`);
          if (!compte || seule === null) continue;
          // exception voulue, seulement pour un papier marqué anneeEvenement (04/12, audit 4) : daté AAAA-MM, il cite seulement
          // l'année de sa date sans « exercice » (« 2026-06-20 - PV AGO 2026 » approuve l'exercice 2025) : année de l'événement
          // 04/12 (audit 5, M1) : l'année citée sans « exercice » qui est celle de la date (ou nom sans date) est l'année de l'événement,
          // quelle que soit la source de la date (AAAA-MM-JJ, AAAA-MM, AAAA seule, aucune)
          if (!exercice && type === 'evenement' && (!date || seule === Number(date.slice(0, 4)))) {
            assert.equal(Number(String(c.periode).slice(0, 4)), seule - 1, `année de l’événement mal lue : ${ici}`);
            continue;
          }
          // 04/12 (audit 4, G1) : papier du mois / du trimestre qui cite une année SANS mois ni trimestre à côté : la date seule
          // (année ET mois), jamais l'année du nom avec le mois de la date
          if (/^mois|trimestre/.test(type) && !(type === 'trimestre' && / T2 /.test(corps))) {
            const sans = periodeDuDocument(`${date} - Papier - FCI.pdf`, L.dateDuNom(date), doc, 'nom');
            assert.ok(sans && String(c.periode) === `${sans.annee}-${sans.mois ? String(sans.mois).padStart(2, '0') : 'T' + sans.trimestre}`, `période mélangée : ${ici}`);
            continue;
          }
          assert.equal(Number(String(c.periode).slice(0, 4)), seule, `compté pour une autre année que celle citée : ${ici}`);
        }
      }
    }
  }
  assert.ok(essais > 1000, `${essais} essais`);
});

// 04/12 (audit 4, G1) : papier du mois / du trimestre qui cite sa période (« décembre 2026 », « 12/2026 », « 1er trimestre 2027 »,
// « T1 2027 ») et daté du mois ou de l'année d'après : toujours la période citée, dans cases, fichierCouvreCase et trouverAilleurs
test('propriétés : mois ou trimestre cité avec son année = cette période, même daté du mois ou de l’année suivante', () => {
  const MOIS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const NOMS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const p2 = (n) => String(n).padStart(2, '0');
  const docs = { mois: { id: 't', freq: 'mois', mois: MOIS, mots: /papier/i }, moisSuivant: { id: 't', freq: 'mois', mois: MOIS, moisSuivant: true, mots: /papier/i }, couvrePrecedent: { id: 't', freq: 'mois', mois: MOIS, couvrePrecedent: true, mots: /papier/i } };
  let essais = 0;
  for (const an of [2025, 2026]) for (const m of MOIS) {
    const suiv = m === 12 ? [an + 1, 1] : [an, m + 1];
    const dates = [`${suiv[0]}-${p2(suiv[1])}-03`, `${suiv[0]}-${p2(suiv[1])}-20`, `${an + 1}-${p2(m)}-02`, `${an}-${p2(m)}-28`];
    const ecrits = [`${NOMS[m - 1]} ${an}`, `${p2(m)}/${an}`, `${an}-${p2(m)}`, `${NOMS[m - 1][0].toUpperCase()}${NOMS[m - 1].slice(1)} ${an}`];
    for (const [type, doc] of Object.entries(docs)) for (const date of dates) for (const ec of ecrits) {
      const f = { id: 'p1abcd', nom: `${date} - Banque - Papier ${ec} - 1 234,56 € - FCI.pdf`, lien: 'L', dossier: 'X/FCI' };
      const ici = `${type} « ${f.nom} »`;
      assert.deepEqual(periodeDuDocument(f.nom, L.dateDuNom(f.nom), doc, 'nom'), { annee: an, mois: m }, ici);
      for (const a of [an - 1, an, an + 1]) for (const c of casesGestion(doc, [f], a, '2030-01-01')) {
        essais++;
        const bon = c.periode === `${an}-${p2(m)}`;
        assert.equal(c.etat === 'ok', bon, `${ici} case ${c.periode}`);
        assert.equal(fichierCouvreCase(doc, { ...c, etat: 'manque' }, f), bon, `fichierCouvreCase : ${ici} case ${c.periode}`);
        assert.equal(!!trouverAilleurs(doc, { ...c, etat: 'manque' }, [f], /fci/), bon, `trouverAilleurs : ${ici} case ${c.periode}`);
      }
    }
  }
  const tri = { id: 't', freq: 'trimestre', mots: /papier/i };
  for (const an of [2025, 2026]) for (const q of [1, 2, 3, 4]) {
    const dates = [`${q === 1 ? an - 1 : an}-${p2(q === 1 ? 12 : q * 3 - 3)}-15`, `${q === 4 ? an + 1 : an}-${p2(q === 4 ? 1 : q * 3 + 1)}-05`, `${an + 1}-${p2(q * 3)}-10`];
    const ecrits = [`T${q} ${an}`, `${q}${q === 1 ? 'er' : 'e'} trimestre ${an}`, `${['premier', 'deuxième', 'troisième', 'quatrième'][q - 1]} trimestre ${an}`, `${q}${q === 1 ? 'er' : 'ème'} trimestre ${an}`];
    for (const date of dates) for (const ec of ecrits) {
      const f = { id: 'q1abcd', nom: `${date} - Syndic - Papier appel de fonds ${ec} - 1 980,40 € - FCI.pdf`, lien: 'L', dossier: 'X/FCI' };
      assert.deepEqual(periodeDuDocument(f.nom, L.dateDuNom(f.nom), tri, 'nom'), { annee: an, trimestre: q }, f.nom);
      for (const a of [an - 1, an, an + 1]) for (const c of casesGestion(tri, [f], a, '2030-01-01')) {
        essais++;
        const bon = c.periode === `${an}-T${q}`;
        assert.equal(c.etat === 'ok', bon, `${f.nom} case ${c.periode}`);
        assert.equal(fichierCouvreCase(tri, { ...c, etat: 'manque' }, f), bon, `fichierCouvreCase : ${f.nom} case ${c.periode}`);
      }
    }
  }
  assert.ok(essais > 3000, `${essais} essais`);
});
