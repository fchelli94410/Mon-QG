// CON2, 2e relecture (07/12/2026) : la sauvegarde de nuit (sauvegarde/, envoyée en artefact) ne garde aucun secret en clair.
// 1. textes masqués par masquerObjet dans pageSauvegarde, comptés par table, tâche unique « secret trouvé dans <table> » ;
//    dernière relecture de tout sauvegarde/ par scripts/verifier-secrets.mjs avant l'envoi ;
// 2. lecture par clé croissante ; 3. total recompté à la fin ; 4. longues chaînes dans le LISEZ-MOI et une tâche unique.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync, execFileSync } from 'node:child_process';
import { pageSauvegarde, compteTable, signaler, casesMasquees, cleDe } from '../api/_garde.js';
import { masquerObjet, MASQUE } from '../api/_secret.js';
import { exportTout } from '../api/_export_tables.js';

const RACINE = new URL('..', import.meta.url).pathname;
const yml = () => readFileSync(join(RACINE, '.github/workflows/sauvegarde.yml'), 'utf8');
const AIZA = 'AIzaSyA1234567890abcdefghijklmnopqrstu';

test('sauvegarde 1 : mot de passe, digicode, clé AIza masqués dans la page ; cases masquées comptées (noms de champs non comptés)', async () => {
  const base = [
    { id: 'a', titre: 'Le mot de passe Free est Hunter2xyz', detail: 'digicode 4B7291', maj: '2026-12-01T00:00:00Z' },
    { id: 'b', titre: 'Appeler la banque', detail: `clé ${AIZA}`, meta: { access_token: 'x', note: 'rien' } }
  ];
  const r = await pageSauvegarde('qg_taches', '', async () => Object.assign(base.map((x) => structuredClone(x)), { total: 2 }));
  const texte = JSON.stringify(r.lignes);
  for (const s of ['Hunter2xyz', '4B7291', AIZA]) assert.ok(!texte.includes(s), `${s} en clair dans la sauvegarde`);
  assert.equal(r.lignes[0].titre, `Le mot de passe Free est ${MASQUE}`);
  assert.equal(r.lignes[1].meta.access_token, '[retiré]');
  assert.deepEqual([r.masquees, r.lues, r.total], [3, 2, 2], '3 textes masqués ; le champ access_token (nom) n’est pas compté');
  assert.equal(casesMasquees({ a: 'x', b: ['digicode 4B7291'] }, masquerObjet({ a: 'x', b: ['digicode 4B7291'] })), 1);
});

test('sauvegarde 1, C110 : secret trouvé = une ligne du journal technique (mise à jour les nuits suivantes) + Journal pour Claude, masquée, aucune tâche', async () => {
  const lignes = new Map(), journal = [];
  const k = { creerTache: async () => { throw new Error('plus de tâche (C110)'); }, base: {
    etat: async (cle) => lignes.get(cle) || null, etatEcrire: async (cle, v) => { lignes.set(cle, v); }, lireEtat: async (cle) => lignes.get(cle) || null,
    etats: async (p) => Object.fromEntries([...lignes].filter(([c]) => c.startsWith(p)).map(([c, v]) => [c.slice(p.length), v])), un: async () => null, lire: async () => []
  } };
  const noterJournal = async (l) => { journal.push(l); };
  const r1 = await signaler({ sujet: 'secret-sauvegarde', detail: 'qg_taches (3) ; ' }, { k, quand: '2026-12-07', noterJournal });
  assert.equal(r1.titre, 'Texte sensible trouvé dans qg_taches (3), à retirer');
  const r2 = await signaler({ sujet: 'secret-sauvegarde', detail: 'qg_etat (1) ; qg_taches (2) ; Le mot de passe Free est Hunter2xyz ; ' }, { k, quand: '2026-12-08', noterJournal });
  assert.equal(r2.action, 'journal');
  assert.match(r2.titre, /^Texte sensible trouvé dans qg_etat \(1\), qg_taches \(2\), /);
  assert.ok(!JSON.stringify(journal).includes('Hunter2xyz'), 'le Journal est masqué');
  assert.ok(!JSON.stringify([...lignes.values()]).includes('Hunter2xyz'), 'le journal technique est masqué');
  await assert.rejects(signaler({ sujet: 'autre', detail: '' }, { k, noterJournal }), /sujet inconnu/);
  // relecture C110 : Journal en panne → le journal technique est quand même écrit ; les deux en panne → ok: false
  const r3 = await signaler({ sujet: 'secret-sauvegarde', detail: 'qg_taches (1)' }, { k, quand: '2026-12-09', noterJournal: async () => { throw new Error('Notion 503'); } });
  assert.deepEqual([r3.ok, r3.journal, r3.technique], [true, false, true]);
  const kPanne = { base: { ...k.base, etatEcrire: async () => { throw new Error('base en panne'); } } };
  const r4 = await signaler({ sujet: 'secret-sauvegarde', detail: 'qg_taches (1)' }, { k: kPanne, quand: '2026-12-09', noterJournal: async () => null });
  assert.equal(r4.ok, false, 'rien écrit nulle part : le robot le voit');
});

test('sauvegarde 1 : dernière relecture de tout le dossier (tables, schema.json, fonctions.json, restauration.txt) : un secret = code 1', () => {
  const d = mkdtempSync(join(tmpdir(), 'con2-sauv-'));
  writeFileSync(join(d, 'qg_taches.jsonl'), JSON.stringify({ id: 'a', titre: `ok ${MASQUE}` }) + '\n');
  writeFileSync(join(d, 'schema.json'), JSON.stringify({ tables: { qg_taches: ['id', 'refresh_token'] } }));
  writeFileSync(join(d, 'restauration.txt'), 'qg_taches : 1 lignes restaurées, identiques : ok\nRESTAURATION OK\n');
  const ok = spawnSync('node', ['scripts/verifier-secrets.mjs', d], { cwd: RACINE, encoding: 'utf8' });
  assert.equal(ok.status, 0, ok.stderr);
  for (const [f, contenu] of [['fonctions.json', JSON.stringify({ sql: `-- clé ${AIZA}` })], ['restauration.txt', 'note : digicode 4B7291\n'], ['qg_etat.jsonl', JSON.stringify({ cle: 'x', valeur: { t: 'Le mot de passe Free est Hunter2xyz' } }) + '\n']]) {
    const d2 = mkdtempSync(join(tmpdir(), 'con2-sauv-'));
    writeFileSync(join(d2, f), contenu);
    const r = spawnSync('node', ['scripts/verifier-secrets.mjs', d2], { cwd: RACINE, encoding: 'utf8' });
    assert.equal(r.status, 1, `${f} : secret non vu`);
    assert.match(r.stderr, /rien n'est envoyé/);
    assert.ok(!r.stderr.includes('Hunter2xyz') && !r.stderr.includes(AIZA) && !r.stderr.includes('4B7291'), 'le message ne recopie jamais la valeur');
  }
  const y = yml();
  assert.match(y, /- name: Aucun secret dans la sauvegarde avant son envoi\n\s+id: verif\n\s+if: always\(\) && steps\.copie\.outcome == 'success'\n\s+run: node scripts\/verifier-secrets\.mjs sauvegarde/);
  assert.ok(y.indexOf('id: verif') > y.indexOf('quoi=definitions') && y.indexOf('id: verif') > y.indexOf('restauration.txt'), 'relecture après schema.json, fonctions.json et restauration.txt');
  assert.match(y, /--data-urlencode sujet=secret-sauvegarde --data-urlencode "detail=\$SECRETS"/);
  assert.match(y, /\{ cat sauvegarde\/lecture\.txt; bash scripts\/restaurer-sauvegarde\.sh sauvegarde; \} \| tee sauvegarde\/restauration\.txt/, 'cases masquées par table écrites dans restauration.txt');
  assert.match(y, /texte\(s\) secret\(s\) masqué\(s\) dans la sauvegarde/);
});

test('sauvegarde 2 : lecture par clé croissante (cle pour qg_etat, id sinon), comme l’export', async () => {
  const vus = [];
  const r = await pageSauvegarde('qg_etat', 'b', async (t, debut, n, select, apres) => { vus.push(apres); return [{ cle: 'c', valeur: {} }, { cle: 'graph:jeton', valeur: {} }]; });
  assert.deepEqual([vus[0], r.dernier, r.lues, r.lignes.length, r.total], ['b', 'graph:jeton', 2, 1, null]);
  assert.deepEqual([cleDe('qg_etat'), cleDe('qg_taches')], ['cle', 'id']);
  const y = yml();
  assert.match(y, /--data-urlencode quoi=sauvegarde --data-urlencode "table=\$T" --data-urlencode "apres=\$APRES"/);
  assert.doesNotMatch(y, /quoi=sauvegarde&table=\$T&page=\$P/, 'plus de lecture par position');
});

test('sauvegarde 3 : total recompté à la fin ; lues < total du début mais ≥ total de la fin = accepté, raison écrite', async () => {
  assert.deepEqual(await compteTable('qg_pieces', async (t, d, n, select, apres) => { assert.deepEqual([n, select, apres], [1, 'id', '']); return Object.assign([{ id: 'x' }], { total: 41 }); }), { table: 'qg_pieces', total: 41 });
  await assert.rejects(compteTable('qg_secrets', async () => []), /table inconnue/);
  const y = yml();
  assert.match(y, /quoi=compte --data-urlencode "table=\$T"/);
  assert.match(y, /\[ -n "\$FIN" \] && \[ "\$LUES" -ge "\$FIN" \] \|\| \{ echo "\$T : \$LUES lignes lues pour \$TOTAL dans la base \(\$\{FIN:-\?\} à la fin\), sauvegarde incomplète"; exit 1; \}/);
  assert.match(y, /lignes retirées pendant la lecture, accepté" \| tee -a sauvegarde\/lecture\.txt/);
  assert.match(readFileSync(join(RACINE, 'api/home.js'), 'utf8'), /u\.get\('quoi'\) === 'compte' \? await g\.compteTable/);
});

test('sauvegarde 4 : longues chaînes signalées dans le LISEZ-MOI de l’export et un signal pour Claude (C110 : journal technique + Journal, plus de tâche)', async () => {
  const r = exportTout({ tables: { qg_taches: [{ id: 'a', titre: 'note Zq81Lm02Np93Kr74Ts65Vu56' }] } });
  assert.equal(r.relu.ok, true, 'signaler ne bloque pas');
  assert.match(r.fichiers['LISEZ-MOI.txt'], /LONGUES CHAÎNES À VÉRIFIER \(rien n’est bloqué ; regarder si ce sont des clés\) - nombre 1\r\n {2}- tables\/qg_taches\.csv : longue chaîne à vérifier \(Zq81…, 24 signes\)/);
  assert.ok(!r.fichiers['LISEZ-MOI.txt'].includes('Zq81Lm02Np93'), 'la chaîne n’est pas recopiée en entier');
  const d = mkdtempSync(join(tmpdir(), 'con2-sig-')), sauv = join(d, 's');
  mkdirSync(sauv);
  writeFileSync(join(sauv, 'qg_taches.jsonl'), JSON.stringify({ id: 'a', titre: 'note Zq81Lm02Np93Kr74Ts65Vu56' }) + '\n');
  execFileSync('node', ['scripts/export-compta.mjs', '--sauvegarde', sauv, '--sortie', join(d, 'e'), '--signalements', join(d, 'sig.json')], { cwd: RACINE, encoding: 'utf8' });
  const sig = JSON.parse(readFileSync(join(d, 'sig.json'), 'utf8'));
  assert.equal(sig.n, 1);
  assert.match(sig.exemples[0], /Zq81…/);
  const y = yml();
  assert.match(y, /--sortie export-tmp --signalements signalements\.json/);
  assert.match(y, /--data-urlencode sujet=longues-chaines/);
  const journal = [], lignes = new Map();
  const k = { creerTache: async () => { throw new Error('plus de tâche (C110)'); }, base: { etat: async (c) => lignes.get(c) || null, etatEcrire: async (c, v) => { lignes.set(c, v); }, lireEtat: async (c) => lignes.get(c) || null, etats: async (p) => Object.fromEntries([...lignes].filter(([c]) => c.startsWith(p)).map(([c, v]) => [c.slice(p.length), v])), un: async () => null, lire: async () => [] } };
  const t = await signaler({ sujet: 'longues-chaines', detail: '1 longue(s) chaîne(s) : tables/qg_taches.csv : Zq81…' }, { k, quand: '2026-12-07', noterJournal: async (l) => { journal.push(l); } });
  assert.deepEqual([t.action, t.titre, journal.length], ['journal', 'Export complet : longues chaînes à vérifier (secret possible)', 1]);
});

// C120 (14/12) : fausses alertes « secret trouvé » de la sauvegarde de nuit. Le masquage ne change pas ; seul un secret PROBABLE est
// compté et décrit { table, id, champ, motif } sans la valeur. sauvegarde.yml (partagé avec la compta) n'est pas modifié.
// Exemples inventés.
import { fileURLToPath } from 'node:url';
import { secretsProbables, ressembleSecret, secretsRestants, masquerTexte } from '../api/_secret.js';
import { casesSecretes, lieuxSecrets, noterCases, CLE_CASES } from '../api/_garde.js';
const ymlC120 = () => readFileSync(fileURLToPath(new URL('../.github/workflows/sauvegarde.yml', import.meta.url)), 'utf8');

test('C120 : phrase qui PARLE de mots de passe masquée mais pas comptée ; toute valeur probable comptée (sondes des relectures 1 et 2)', () => {
  const neComptePas = ['Mettre les mots de passe des sites dans l’outil', 'Changer le PIN de la carte SIM bientôt', 'Penser au mot de passe du portail de la mairie',
    'Changer les mots de passe en 2026', 'Renouveler les mots de passe avant le 15/01', 'PIN de la carte SIM à changer en 2027', 'Changer le mot de passe du compte PayPal', 'mdp iPhone oublié', 'mot de passe iCloud à changer',
    "Mettre les mots de passe Free dans l'outil", 'Réinitialiser le mot de passe Free pour la box', 'mot de passe Netflix à mettre à jour', 'Le mot de passe expire bientôt', 'mot de passe trop court selon le site',
    'mot de passe wifi chez maman', 'mot de passe Free (voir le carnet)', 'Mot de passe impots.gouv perdu, refaire la demande'];
  const compte = ['PIN 2026', 'mot de passe : soleil', 'mdp soleil', 'Le mot de passe Free est Hunter2xyz', 'digicode 4B7291', 'mot de passe\nsoleil94',
    'mdp, soleil94', 'mdp → soleil94', 'mdp / soleil94', 'mdp Free soleil94', 'mdp soleil94 ok', 'pwd Hunter2 pour free', 'mot de passe Hunter2xyz pour le site impots',
    'mot de passe soleil 123', 'mot de passe correct horse battery staple', 'PIN 48 21', 'digicode 12 A 45', 'code wifi ABCD 1234',
    'mdp de Free tigrerouge', 'code wifi maison tigre rouge'];
  for (const t of neComptePas) {
    assert.notEqual(masquerTexte(t).texte, t, `toujours masqué : ${t}`);
    assert.deepEqual(secretsProbables(t), [], `ne compte pas : ${t}`);
  }
  for (const t of compte) {
    assert.notEqual(masquerTexte(t).texte, t, `masqué : ${t}`);
    assert.ok(secretsProbables(t).length > 0, `compte : ${t}`);
  }
  assert.deepEqual(secretsProbables('mot de passe : soleil'), ['valeur après un séparateur']);
  assert.deepEqual(secretsProbables('mdp soleil'), ['valeur après le mot-clé']);
  assert.deepEqual(secretsProbables('rien à voir ici'), []);
});

test('C120 : « CVC 1250 € » (chauffage) masqué mais pas compté ; « CB … cvv 123 », Amex comptés ; jetons toujours comptés', () => {
  assert.notEqual(masquerTexte('Devis CVC 1250 € pour la chaudière').texte, 'Devis CVC 1250 € pour la chaudière', 'le masquage ne change pas');
  assert.deepEqual(secretsProbables('Devis CVC 1250 € pour la chaudière'), []);
  assert.deepEqual(secretsProbables('Paiement CB Visa, cvv 123'), ['cryptogramme de carte']);
  assert.deepEqual(secretsProbables('cvc 456 au dos de la carte'), ['cryptogramme de carte']);
  assert.deepEqual(secretsProbables('Paiement American Express, cvv 1234'), ['cryptogramme de carte']);
  assert.deepEqual(secretsProbables('Amex cvc 456'), ['cryptogramme de carte']);
  assert.deepEqual(secretsProbables('cryptogramme : 456'), ['cryptogramme de carte'], '« cryptogramme » compte toujours');
  assert.deepEqual(secretsProbables(`clé ${AIZA}`), ['clé Google']);
  assert.deepEqual(secretsProbables(JSON.stringify({ ['api' + '_key']: 'abc' + '123def456' })), ['champ JSON sensible']);
});

test('C120 : longues chaînes - identifiants OneDrive et Outlook, noms de fichiers non signalés ; un vrai jeton toujours signalé', () => {
  const oneDrive = '01' + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const outlook = 'AAMkAGI2TG93AAA1ZjQ5LTk0YjEtNDZiNi05ZWRmLWUzYmQ4NjA0MGZhOQBGAAAAAAD' + 'x7Lm2Qp9Rt4Vw8Zs1Ky6Nb3Hc5Jd0Fg2Mh4Pj7Tk9Wl1'; // 110 signes
  const fichier = 'Releve_2026-11-05_compte-courant_LCL_final';
  for (const c of [oneDrive, outlook, 'AQMk' + 'ADAwATM3ZmYAZS1lYzA2LWIzMGItMDACLTAwCgBGAAAD'.repeat(3), fichier, 'Facture_20261105_eau']) assert.equal(ressembleSecret(c), false, c);
  assert.equal(ressembleSecret('Zq81Lm02Np93Kr74Ts65Vu56'), true, 'chaîne au hasard : signalée');
  assert.equal(ressembleSecret('AAMkAGI2TG93AAA1ZjQ5LTk0YjEtNDZi'), true, 'AAMk court (moins de 100 signes) : signalé');
  assert.equal(ressembleSecret('tok_9fQ2xLm81Rt7_Zp03Ws64Kv'), true, 'morceau qui mêle lettres et chiffres : signalé');
  assert.equal(ressembleSecret('cle_a1B2c3D4_e5F6g7H8_k9'), true, 'morceaux courts mais mêlés : signalé');
  assert.deepEqual(secretsRestants(`${oneDrive} ${outlook} ${fichier} Zq81Lm02Np93Kr74Ts65Vu56`).signalements, ['Zq81Lm02Np93Kr74Ts65Vu56']);
});

test('C120 : cases { table, id, champ, motif } sans valeur, gardées pour la nuit ; Journal par case, robot (journal public) sans champs', async () => {
  const base = [
    { id: 'a1', titre: 'Mettre les mots de passe des sites dans l’outil', detail: 'mot de passe : Hunter2xyz', meta: { 'franck@exemple.fr': ['ok', 'mdp soleil94'], refresh_token: 'x' } },
    { id: 'a2', titre: 'Devis CVC 1250 €', detail: `clé ${AIZA}` }
  ];
  const kv = new Map(), memoire = { etats: async (pr) => Object.fromEntries([...kv].filter(([c]) => c.startsWith(pr)).map(([c, v]) => [c.slice(pr.length), v])), etatEcrire: async (c, v) => { kv.set(c, structuredClone(v)); } };
  const quand = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
  kv.set(CLE_CASES, { date: quand, cases: [{ table: 'qg_taches', id: 'vieux', champ: 'titre', motif: 'code chiffré' }] }); // passage précédent du jour
  const r = await pageSauvegarde('qg_taches', '', async () => Object.assign(base.map((x) => structuredClone(x)), { total: 2 }), memoire);
  assert.deepEqual(r.cases, [
    { table: 'qg_taches', id: 'a1', champ: 'detail', motif: 'valeur après un séparateur' },
    { table: 'qg_taches', id: 'a1', champ: 'meta.*[1]', motif: 'valeur après le mot-clé' },
    { table: 'qg_taches', id: 'a2', champ: 'detail', motif: 'clé Google' }
  ], 'colonne + chemin générique : la clé venue des données (adresse) ne sort pas');
  assert.deepEqual([r.masquees, r.masquees_toutes], [3, 5], 'tout est masqué (5 cases), 3 comptées');
  const texte = JSON.stringify([r.lignes, r.cases]);
  for (const s of ['Hunter2xyz', 'soleil94', AIZA, '1250']) assert.ok(!texte.includes(s), `${s} en clair`);
  assert.ok(!JSON.stringify(r.cases).includes('exemple.fr'));
  assert.deepEqual(casesSecretes({ 'note PIN 4821': 'x' }), [{ champ: 'note PIN [masqué] (nom)', motif: 'valeur après le mot-clé' }], 'nom masqué, écrit [masqué]');
  assert.deepEqual(kv.get(CLE_CASES), { date: quand, cases: r.cases }, '1re page de qg_taches : le passage repart de zéro (F3)');
  await pageSauvegarde('qg_etat', '', async () => [{ cle: 'note:PIN 4821', valeur: { t: 'PIN 2026' } }], memoire);
  assert.deepEqual(kv.get(CLE_CASES).cases.slice(3).map((c) => [c.id, c.champ]), [['note:PIN [masqué]', 'cle'], ['note:PIN [masqué]', 'valeur.*']], 'les pages du passage s’ajoutent ; id masqué, écrit [masqué] (F4)');
  await noterCases([{ table: 'qg_taches', id: 'z', champ: 'titre', motif: 'code chiffré' }], memoire, '2099-01-01');
  assert.equal(kv.get(CLE_CASES).cases.length, 1, 'une nouvelle nuit repart de zéro');
  await noterCases(r.cases, memoire, quand, true);
  await pageSauvegarde('qg_taches', 'a2', async () => [{ id: 'b', titre: 'Mettre les mots de passe des sites dans l’outil' }], memoire);
  assert.equal(kv.get(CLE_CASES).cases.length, 3, 'page suivante sans case : rien d’ajouté ni d’effacé');
  // la ligne gardée est relue sans rien masquer ni compter les nuits suivantes, et ne bloque pas la relecture finale
  const gardee = JSON.stringify(kv.get(CLE_CASES));
  assert.equal(masquerTexte(gardee).texte, gardee);
  assert.deepEqual(secretsRestants(gardee).bloquants, []);
  // signaler : Journal Notion et journal technique avec les cases (une par ligne) ; réponse au robot sans champs (M1)
  const journal = [];
  const k = { base: { ...memoire, etat: async () => null, lireEtat: async () => null, un: async () => null, lire: async () => [] } };
  const t = await signaler({ sujet: 'secret-sauvegarde', detail: 'qg_taches (3) ; qg_etat (1) ; ' }, { k, quand, noterJournal: async (l) => { journal.push(l); } });
  assert.equal(t.titre, 'Texte sensible trouvé dans qg_taches (3), qg_etat (1), à retirer', 'titre rendu au robot : tables seulement');
  assert.ok(!/:detail|meta\.|qg_taches a[12]|Cases à retirer/.test(JSON.stringify(t)), 'réponse au robot sans champ ni ligne');
  assert.equal(journal[0].titre, '⚠ Pour Claude : ' + 'Texte sensible trouvé dans qg_taches:detail (valeur après un séparateur), qg_taches:meta.*[1] (valeur après le mot-clé), qg_taches:detail (clé Google), qg_etat (1), à retirer'.slice(0, 120));
  assert.match(journal[0].resume, /^Cases à retirer de la base :\nqg_taches:detail \(valeur après un séparateur\)\nqg_taches:meta\.\*\[1\] \(valeur après le mot-clé\)\nqg_taches:detail \(clé Google\)\nLignes concernées :\nqg_taches a1\nqg_taches a2\nSauvegarde de nuit : /);
  const tech = JSON.stringify([...kv.values()]);
  assert.ok(tech.includes('qg_taches:meta.*[1]'), 'journal technique : cases aussi');
  for (const s of ['Hunter2xyz', 'soleil94', AIZA, 'exemple.fr']) assert.ok(!JSON.stringify(journal).includes(s) && !tech.includes(s), `${s} écrit`);
  const t2 = await signaler({ sujet: 'secret-sauvegarde', detail: 'qg_taches (3) ; ' }, { k, quand: '2099-01-02', noterJournal: async () => true });
  assert.equal(t2.titre, 'Texte sensible trouvé dans qg_taches (3), à retirer', 'cases d’une autre nuit : ignorées');
  assert.deepEqual(lieuxSecrets('qg_taches:detail (clé Google) ; qg_taches (3) ; qg_etat (1) ; '), ['qg_taches:detail (clé Google)', 'qg_etat (1)']);
  // noms des motifs : ni masqués, ni bloquants (Journal, journal technique, qg_etat relus par les mêmes règles)
  const motifs = ['valeur après un séparateur', 'valeur après le mot-clé', 'code chiffré', 'numéro de carte', 'jeton JWT', 'clé d’API', 'clé Google', 'clé de la base', 'jeton GitHub', 'jeton Slack', 'clé AWS', 'jeton Microsoft', 'clé privée', 'jeton Bearer', 'champ JSON sensible', 'paramètre d’adresse sensible', 'cryptogramme de carte', 'code d’OAuth'];
  for (const m of motifs) {
    const l = `Cases à retirer de la base :\nqg_etat:valeur.*[2] (${m})\nLignes concernées :\nqg_etat brief:2026-12-14 [masqué]`;
    assert.deepEqual(secretsRestants(l).bloquants, [], l);
    assert.equal(masquerTexte(l).texte, l, m);
  }
  assert.ok(!ymlC120().includes('.cases'), 'sauvegarde.yml (partagé avec la compta) inchangé');
});

// C161 (16/12) : export de nuit refusé (« secret trouvé ») alors que tout avait été masqué : le 2e passage voyait la suite de la ligne
test('C161 : un texte masqué n’est plus jamais relu comme un secret, et une phrase sans secret ne change pas', () => {
  for (const t of ['mot de passe : tigre ; rappeler Paul, voir le dossier, payer la facture', 'mot de passe : tigre\nsoleil94\nsuite', 'code PIN https://x.invente.fr?code=abcdef123456789012345 ; rappeler Paul',
    'Free mdp (voir le carnet) code ; payer la facture le 12 mars', 'code PIN4970 1000 0000 0055 482913']) {
    const m = masquerTexte(t).texte;
    assert.deepEqual(secretsRestants(m).bloquants, [], t); assert.equal(masquerTexte(m).texte, m, 'stable : ' + t);
    for (const v of ['soleil94', 'tigre', 'abcdef123456789012345', '482913']) assert.ok(!m.includes(v), v);
  }
  for (const t of ['Payer la facture du plombier le 12 mars', 'mot de passe rangé dans le coffre']) assert.equal(masquerTexte(t).n ? '' : masquerTexte(t).texte, masquerTexte(t).n ? '' : t);
  const mots = ['mot de passe', 'mdp', 'code PIN', 'code', ' : ', '\n', '. ', '; ', ', ', 'rappeler Paul', 'le 12 mars', 'soleil94', '482913', 'Free', '(voir le carnet)', 'OTP', '/', '4970 1000 0000 0055', 'https://x.invente.fr?code=abcdef123456789012345'];
  // relecture : la suite utile gardée au 1er passage reste gardée, même longue ; un autre mot-clé plus loin est toujours jugé
  const long = 'Mot de passe : soleil94. ' + 'Appeler le syndic. Le 12 mars réunion. '.repeat(20);
  assert.equal(masquerTexte(long).texte, long.replace('soleil94', MASQUE));
  assert.equal(masquerTexte('Digicode : 4821. Rappeler le plombier, demander le devis').texte, `Digicode : ${MASQUE}. Rappeler le plombier, demander le devis`);
  assert.ok(!masquerTexte('mot de passe : soleil. Rappeler Paul, mot de passe : tigre').texte.includes('tigre'));
  let g = 161; const al = (/** @type {number} */ n) => { g = (g * 48271) % 2147483647; return Math.floor((g / 2147483647) * n); };
  for (let i = 0; i < 5000; i++) {
    const t = Array.from({ length: 3 + al(12) }, () => mots[al(mots.length)]).join(al(2) ? ' ' : '');
    assert.deepEqual(secretsRestants(masquerTexte(t).texte).bloquants, [], JSON.stringify(t));
  }
});
