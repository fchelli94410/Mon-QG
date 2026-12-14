// CON2 (07/12/2026) : export complet de TOUTES les tables, lisible sans aucun service en ligne (Excel, lecteur PDF).
// Contrôle : un jeu de test est exporté par le vrai script (hors ligne, comme le robot), puis RELU depuis le disque par un
// lecteur CSV écrit ici (indépendant de celui de l'outil) et comparé : aucune ligne perdue, accents intacts, montants au
// centime, dates JJ/MM/AAAA, aucun secret ni variable d'environnement dans l'export, un PDF récapitulatif par année et société.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { extractText, getDocumentProxy } from 'unpdf';
import * as T from '../api/_export_tables.js';
import { masquerTexte, masquerObjet, secretsRestants, nomSecret, sansSecrets, MASQUE } from '../api/_secret.js';
import { pageExport, pageSauvegarde, TABLES_EXPORT } from '../api/_garde.js';

const RACINE = new URL('..', import.meta.url).pathname;
const sha = (t) => createHash('sha256').update(t).digest('hex');
const JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJmcmFuY2sifQ.abcdefghijklmnop';
const LONG = 'Très long récit déjà noté — « ça » € '.repeat(1100); // > 32 000 caractères (limite d'une case d'Excel)
const FEC = ['JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit',
  'BQ\tBanque\t1\t20260105\t627000\tFrais bancaires\t\t\tF1\t20260105\tFrais « Société Générale » été\t1234,56\t0,00',
  'BQ\tBanque\t1\t20260105\t512000\tBanque\t\t\tF1\t20260105\tFrais « Société Générale » été\t0,00\t1234,56'].join('\n');
const JEU = {
  qg_taches: [
    { id: 't1', cle: 'a', titre: 'Appeler l’expert-comptable : « bilan » déjà prêt ? ça presse', detail: 'ligne 1\nligne 2 ; avec « ; » et "guillemets"', date: '2026-03-05', ref: '2026-03-05', note: "'=déjà une apostrophe", statut: 'ouverte', ordre: 1.5, version: 2, cree_le: '2026-07-01T10:00:00Z', maj: null },
    { id: 't2', cle: 'b', titre: '=SOMME(A1:A3) piège', detail: '-12,50 rendu', date: null, statut: 'faite', ordre: null, version: 1, cree_le: '2026-01-15T23:30:00.123Z', maj: '2026-01-16T08:00:00+00:00' },
    { id: 't3', cle: 'c', titre: 'Émoji 🙂 et œ Œ ß', detail: LONG, date: '2026-12-31', statut: 'ouverte', ordre: -2, version: 1, cree_le: '2026-12-07T00:00:00Z', maj: null }
  ],
  qg_historique: [{ id: 1, table_nom: 'qg_taches', element_id: 't1', action: 'modif', avant: { titre: 'Ancien « titre »' }, apres: { titre: 'Nouveau titre éè' }, par: 'franck', quand: '2026-12-01T09:15:00Z', version: 2 }],
  qg_pieces: [
    { id: 'P1', nom: 'Relevé Qonto janvier 2026 – « Société » €.pdf', dossier: '02 - Activités Professionnelles/21.FCI/215 - Banque', modifie: '2026-02-01T00:00:00Z', type_doc: 'releve', periode: '2026-01', montant_centimes: 123456, bien: null, confiance: 0.9, source: 'contenu', lu_le: '2026-12-01T02:00:00Z', erreur: null },
    { id: 'P2', nom: 'Taxe foncière Arlès 2026.pdf', dossier: '01 - Immobilier/11.LMNP/Arles', modifie: '2026-10-01T00:00:00Z', type_doc: 'taxe_fonciere', periode: '2026', montant_centimes: -7, bien: 'arles', confiance: 1, source: 'franck', lu_le: '2026-12-01T02:00:00Z', erreur: null }
  ],
  qg_etat: [
    { cle: 'chiffres_connus', valeur: { annee2025: [{ cle: 'salaire', libelle: 'Salaire net imposable (déclaré)', montant: 45678.9, source: 'bulletin décembre', date: '2026-12-05' }, { cle: 'frais', libelle: 'Frais réels', montant: 0.07, source: 'Claude', date: '2026-12-06' }, { cle: 'loyers_lmnp', libelle: 'Loyers LMNP encaissés', montant: 1200, source: 'relevés', date: '2026-12-06' }] }, maj: '2026-12-06T10:00:00Z' },
    { cle: 'decide:att-1', valeur: { choix: 'rien à faire', par: 'Franck', le: '2026-12-02' }, maj: '2026-12-02T18:00:00Z' },
    { cle: 'empreintes:lmnp:2026:0-1', valeur: { P1: { sha256: sha('p1'), taille: 10, le: '2026-12-06T02:00:00Z' } }, maj: '2026-12-06T02:00:00Z' },
    { cle: 'onedrive:curseur', valeur: { refresh_token: 'NE-DOIT-PAS-SORTIR', lien: 'https://x/y?access_token=ABCDEF123456&z=1' }, maj: '2026-12-06T02:00:00Z' }
  ],
  qg_memoire: [
    { id: 'mail:1', source: 'mail_recu', titre: 'Accès au portail', texte: `Votre mot de passe : Zz9!secret ; jeton ${JWT} ; clé sk-ant-abcdefghijklmnopqrstuv`, quand: '2026-11-30T07:00:00Z', meta: { dossier: 'Impôts' } },
    { id: 'fichier:2', source: 'document', titre: 'Bail Arlès signé', texte: 'Loyer 650,00 € ; dépôt de garantie 1 300,00 €', quand: '2026-09-01', meta: {} }
  ],
  qg_discussions: [{ id: 'fil-1', titre: 'LMNP 2025', resume: 'Décision : amortissement linéaire', faits: ['Bien acheté 2021'], echanges: [{ quand: '2026-12-01T20:00:00Z', franck: 'ok', claude: 'noté' }], debut: '2026-12-01T19:00:00Z' }]
};

// Lecteur CSV indépendant de celui de l'outil (RFC 4180, « ; ») : vérifie que n'importe quel tableur relirait la même chose
function lireCSVTest(texte) {
  assert.ok(texte.startsWith('﻿'), 'BOM UTF-8 absent : Excel montrerait des accents cassés');
  const s = texte.slice(1), rangs = [];
  let rang = [], cel = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"' && s[i + 1] === '"') { cel += '"'; i++; } else if (c === '"') q = false; else cel += c; continue; }
    if (c === '"') q = true; else if (c === ';') { rang.push(cel); cel = ''; } else if (c === '\r' && s[i + 1] === '\n') { rang.push(cel); rangs.push(rang); rang = []; cel = ''; i++; } else cel += c;
  }
  assert.equal(cel + rang.join(''), '', 'le fichier doit finir par CRLF');
  const [tete, ...corps] = rangs;
  for (const r of corps) assert.equal(r.length, tete.length, 'même nombre de colonnes sur chaque ligne');
  return corps.map((r) => Object.fromEntries(tete.map((k, j) => [k, r[j]])));
}
const centimes = (c) => { const m = /^(-?)(\d+),(\d{2})$/.exec(c); assert.ok(m, `montant « ${c} » pas au format 1234,56`); return (m[1] ? -1 : 1) * (Number(m[2]) * 100 + Number(m[3])); };
async function textePDF(buf) { const { text } = await extractText(await getDocumentProxy(new Uint8Array(buf)), { mergePages: true }); return text; }

function exporter() {
  const dir = mkdtempSync(join(tmpdir(), 'con2-')), sauv = join(dir, 'sauvegarde'), sortie = join(dir, 'export');
  mkdirSync(sauv);
  for (const [t, l] of Object.entries(JEU)) writeFileSync(join(sauv, `${t}.jsonl`), l.map((x) => JSON.stringify(x)).join('\n') + '\n');
  writeFileSync(join(dir, 'fec.txt'), FEC);
  writeFileSync(join(dir, 'dec.json'), JSON.stringify({ 'fic|P1': 'banque|releve' }));
  const env = { PATH: process.env.PATH, TZ: 'Europe/Paris', SUPABASE_SERVICE_KEY: 'cle-env-qui-ne-doit-jamais-sortir-42', NOTION_TOKEN: 'secret_env_notion_99' };
  const out = execFileSync('node', ['scripts/export-compta.mjs', '--sauvegarde', sauv, '--sortie', sortie, '--version', 'abc1234', '--fec', `fci:2026:${join(dir, 'fec.txt')}`, '--decisions', `gestion-fci-2026:${join(dir, 'dec.json')}`], { cwd: RACINE, encoding: 'utf8', env });
  return { sortie, out, env };
}
const tous = (d, base = '') => readdirSync(join(d, base)).flatMap((f) => (statSync(join(d, base, f)).isDirectory() ? tous(d, join(base, f)) : [join(base, f)]));

test('CON2 : export complet relu depuis le disque : aucune ligne perdue, accents intacts, montants au centime, dates JJ/MM/AAAA', () => {
  const { sortie, out } = exporter();
  assert.match(out, /export relu : ok/);
  for (const t of Object.keys(JEU)) assert.equal(lireCSVTest(readFileSync(join(sortie, `tables/${t}.csv`), 'utf8')).length, JEU[t].length, `${t} : ligne perdue`);
  const taches = lireCSVTest(readFileSync(join(sortie, 'tables/qg_taches.csv'), 'utf8'));
  assert.equal(taches[0].titre, JEU.qg_taches[0].titre, 'accents, apostrophe et « » intacts');
  assert.equal(taches[0].detail, JEU.qg_taches[0].detail, 'retour à la ligne, « ; » et guillemets intacts');
  assert.deepEqual([taches[0].date, taches[0].cree_le, taches[1].cree_le, taches[1].maj], ['05/03/2026', '01/07/2026 12:00:00', '16/01/2026 00:30:00', '16/01/2026 09:00:00'], 'dates JJ/MM/AAAA, heure de Paris');
  assert.deepEqual([taches[0].ordre, taches[2].ordre, taches[1].titre, taches[1].detail], ['1,5', '-2', "'=SOMME(A1:A3) piège", "'-12,50 rendu"], 'texte qui commence par = ou - : jamais une formule');
  assert.equal(taches[2].titre, 'Émoji 🙂 et œ Œ ß');
  const long = /^\[texte long : (longs\/[^\]]+)\]$/.exec(taches[2].detail);
  assert.ok(long, 'case trop longue pour Excel : renvoyée vers un fichier');
  assert.equal(readFileSync(join(sortie, long[1]), 'utf8'), '﻿' + LONG, 'texte long entier, octet pour octet');
  const pieces = lireCSVTest(readFileSync(join(sortie, 'tables/qg_pieces.csv'), 'utf8'));
  assert.deepEqual(pieces.map((p) => centimes(p.montant_euros)), [123456, -7], 'montants au centime (négatif compris)');
  assert.deepEqual(pieces.map((p) => p.montant_euros), ['1234,56', '-0,07']);
  assert.equal(pieces[0].nom, JEU.qg_pieces[0].nom);
  const compta = lireCSVTest(readFileSync(join(sortie, 'compta/pieces.csv'), 'utf8'));
  assert.deepEqual([compta[0].montant_euros, compta[0].sha256, compta[1].sha256], ['1234,56', sha('p1'), '']);
  const ecr = lireCSVTest(readFileSync(join(sortie, 'compta/ecritures-fci-2026.csv'), 'utf8'));
  assert.deepEqual([ecr.length, ecr[0].EcritureDate, ecr[0].EcritureLib, centimes(ecr[0].Debit), centimes(ecr[1].Credit)], [2, '05/01/2026', 'Frais « Société Générale » été', 123456, 123456]);
  const ch = lireCSVTest(readFileSync(join(sortie, 'chiffres-connus.csv'), 'utf8'));
  assert.deepEqual(ch.map((c) => [c.annee, c.entite, c.libelle, centimes(c.montant_euros), c.date]), [['2025', 'perso', 'Salaire net imposable (déclaré)', 4567890, '05/12/2026'], ['2025', 'perso', 'Frais réels', 7, '06/12/2026'], ['2025', 'lmnp', 'Loyers LMNP encaissés', 120000, '06/12/2026']]);
  // relecture du 07/12 : un texte libre n'est jamais converti en date (seulement un champ de date) ; « '= » déjà là relu à l'identique
  assert.deepEqual([taches[0].ref, taches[0].note], ['2026-03-05', "''=déjà une apostrophe"]);
  const dec = lireCSVTest(readFileSync(join(sortie, 'decisions-base.csv'), 'utf8'));
  assert.deepEqual(dec.map((d) => [d.cle, JSON.parse(d.valeur).choix]), [['decide:att-1', 'rien à faire']]);
  const hist = lireCSVTest(readFileSync(join(sortie, 'tables/qg_historique.csv'), 'utf8'));
  assert.deepEqual([JSON.parse(hist[0].avant).titre, JSON.parse(hist[0].apres).titre, hist[0].quand], ['Ancien « titre »', 'Nouveau titre éè', '01/12/2026 10:15:00'], 'versions avant / après gardées');
  assert.equal(lireCSVTest(readFileSync(join(sortie, 'compta/decisions.csv'), 'utf8'))[0].valeur, 'banque|releve');
});

test('CON2 : aucun mot de passe, jeton, clé ni variable d’environnement dans l’export', () => {
  const { sortie, env } = exporter();
  for (const f of tous(sortie)) {
    const t = readFileSync(join(sortie, f)).toString(f.endsWith('.pdf') ? 'latin1' : 'utf8');
    for (const interdit of ['NE-DOIT-PAS-SORTIR', 'ABCDEF123456', 'Zz9!secret', JWT, 'sk-ant-abcdefghijklmnopqrstuv', env.SUPABASE_SERVICE_KEY, env.NOTION_TOKEN]) assert.ok(!t.includes(interdit), `${f} contient un secret (${interdit.slice(0, 6)}…)`);
    assert.deepEqual(secretsRestants(t, { formes: true }).bloquants, [], f);
  }
  const mem = lireCSVTest(readFileSync(join(sortie, 'tables/qg_memoire.csv'), 'utf8'));
  assert.equal(mem[0].texte, `Votre mot de passe : ${MASQUE}`, "règle finale de V3 : masqué jusqu’à la fin de la ligne, jeton et clé compris");
  assert.equal(mem[1].texte, JEU.qg_memoire[1].texte, 'texte sans secret intact');
  const etat = lireCSVTest(readFileSync(join(sortie, 'tables/qg_etat.csv'), 'utf8'));
  assert.deepEqual(JSON.parse(etat.find((e) => e.cle === 'onedrive:curseur').valeur), { refresh_token: '[retiré]', lien: `https://x/y?access_token=${MASQUE}&z=1` });
  assert.match(readFileSync(join(sortie, 'LISEZ-MOI.txt'), 'utf8'), /IBAN sont gardés tels quels/);
});

test('CON2 (relecture 07/12) : fuites fermées - phrases, codes, JSON écrit en texte, JWT coupé, clés et jetons, carte et cvv', () => {
  const cas = [
    ['Le mot de passe Free est Xk29pq', 'Xk29pq'], ['mot de passe du wifi : Xk29pq', 'Xk29pq'], ['digicode 4512B', '4512B'], ['code d’accès : 123456', '123456'],
    ['{"password":"Xk29pq"}', 'Xk29pq'], ['"access_token":"abcdefghij12345"', 'abcdefghij12345'], ['{\\"refresh_token\\":\\"abcdefghij12345\\"}', 'abcdefghij12345'],
    ['jeton eyJhbGciOiJIUzI1\nNiJ9.eyJzdWIiOiJm\ncmFuY2sifQ.abcdefghijk', 'NiJ9'], ['clé AIzaSyA1234567890abcdefghijklmnopqrst', 'AIzaSyA1234567890'],
    ['sb_secret_Ab12Cd34Ef56Gh78', 'sb_secret_Ab12'], ['jeton 0.AXoAbcdefghijklmnopqrstuvwxyz0123456789', '0.AXoAbcdef'], ['M.C540_BAY.0.U.-Cabcdefghijklmnopqrstuv', 'M.C540_BAY'],
    ['carte 4970 1012 3456 7893 cvv 123', '7893'], ['carte 4970 1012 3456 7893 cvv 123', 'cvv 123'], ['cryptogramme : 456', '456'],
    ['https://login.microsoftonline.com/t/oauth2/authorize?code=Ab12', 'Ab12'], ['https://x.fr/r?code=Ab12Cd34Ef56Gh78Ij90Kl', 'Ab12Cd34']
  ];
  for (const [t, secret] of cas) assert.ok(!masquerTexte(t).texte.includes(secret), `fuite : ${t}`);
  // pas d'effacement à tort
  for (const t of ['https://x.fr/dossier?code=FR-2026-001', 'IBAN FR76 3000 6000 0112 3456 7890 189', 'mot de passe oublié ?', 'Facture n° 2026-001 du 05/03/2026']) assert.equal(masquerTexte(t).texte, t);
  assert.deepEqual(['accessible', 'refresh_le', 'acces', 'tokenisation_le'].map(nomSecret), [false, false, false, false], 'nom de champ entier');
  assert.deepEqual(['refresh_token', 'accessToken', 'graph:jeton', 'client_secret', 'api_key', 'mot_de_passe', 'cvv'].map(nomSecret), [true, true, true, true, true, true, true]);
  assert.deepEqual(sansSecrets({ accessible: true, refresh_le: '2026-12-01', refresh_token: 'x' }), { accessible: true, refresh_le: '2026-12-01', refresh_token: '[retiré]' });
  assert.deepEqual(masquerObjet({ note: 'digicode 4512B', accessible: 'oui' }), { note: `digicode ${MASQUE}`, accessible: 'oui' });
  // relecture : règles = bloquant ; recherche large = signalement seulement (hors chemins, fichiers, clés, empreintes)
  assert.equal(secretsRestants('code wifi : Xk29pq').bloquants.length, 1);
  const r = secretsRestants(`note Zq81Lm02Np93Kr74Ts65Vu56 et 01ABCDEFGHIJ1234567890XY.pdf, a/b/C1234567890123456789012345, empreintes:lmnp:2026:0-1x2y3z4w5v, ${'a1'.repeat(32)}`);
  assert.deepEqual(r, { bloquants: [], signalements: ['Zq81Lm02Np93Kr74Ts65Vu56'] });
});

test('CON2 : LISEZ-MOI dit quoi est où ; un PDF récapitulatif par année et par société, lisible, accents gardés', async () => {
  const { sortie } = exporter();
  const lm = readFileSync(join(sortie, 'LISEZ-MOI.txt'), 'utf8');
  for (const f of tous(sortie).filter((x) => !x.startsWith('longs/') && x !== 'LISEZ-MOI.txt')) assert.ok(lm.includes(f), `LISEZ-MOI ne dit pas où est ${f}`);
  assert.match(lm, /JJ\/MM\/AAAA/); assert.match(lm, /« ; »/); assert.match(lm, /version du logiciel abc1234/); assert.match(lm, /longs\//); assert.match(lm, /tables\/qg_taches\.csv \(3 lignes\)/);
  assert.deepEqual(readdirSync(join(sortie, 'recapitulatifs')).sort(), ['recap-2025-lmnp.pdf', 'recap-2025-perso.pdf', 'recap-2026-fci.pdf', 'recap-2026-lmnp.pdf']); // 07/12 : chiffres LMNP dans le récap lmnp
  const fci = await textePDF(readFileSync(join(sortie, 'recapitulatifs/recap-2026-fci.pdf')));
  for (const a of ['RÉCAPITULATIF 2026 : FCI', 'débit 1 234,56 €', '(équilibré)', '627000', 'Pièces : 1', '« Société » €']) assert.ok(fci.includes(a), `« ${a} » absent du récapitulatif FCI`);
  const lmnp = await textePDF(readFileSync(join(sortie, 'recapitulatifs/recap-2026-lmnp.pdf')));
  assert.ok(lmnp.includes('Taxe foncière Arlès 2026.pdf (sans empreinte)') && lmnp.includes('-0,07'), 'pièce LMNP, montant négatif et « sans empreinte » dits');
  const perso = await textePDF(readFileSync(join(sortie, 'recapitulatifs/recap-2025-perso.pdf')));
  assert.ok(perso.includes('Salaire net imposable (déclaré)') && perso.includes('45678,90') && !perso.includes('Loyers LMNP'));
  assert.ok((await textePDF(readFileSync(join(sortie, 'recapitulatifs/recap-2025-lmnp.pdf')))).includes('Loyers LMNP encaissés'));
  const x = await textePDF(T.recapitulatifs({ fiches: [{ id: 'E', nom: 'Émoji 🙂 et 👍🏽 œ Œ ß © €.pdf', periode: '2026-01' }] }).fichiers['recapitulatifs/recap-2026-autres.pdf']);
  assert.ok(x.includes('Émoji et œ Œ ß © €.pdf') && !x.includes('?'), 'émoji retiré proprement du PDF, sans « ? »');
  assert.ok((await textePDF(readFileSync(join(sortie, 'export-compta.pdf')))).includes('Frais « Société Générale » été'));
});

test('CON2 : un export abîmé sur le disque est vu (ligne perdue, centime changé, accent cassé, secret glissé, PDF tronqué)', () => {
  const r = T.exportTout({ tables: JEU, fec: [{ societe: 'fci', an: 2026, texte: FEC }], le: '2026-12-07T03:00:00Z' });
  assert.deepEqual([r.relu.ok, r.relu.ecarts], [true, []]);
  const abime = (nom, f) => T.relireTout({ ...r.fichiers, [nom]: f(r.fichiers[nom]) }, r.pourRelire);
  assert.match(abime('tables/qg_pieces.csv', (t) => t.split('\r\n').filter((l) => !l.startsWith('P2')).join('\r\n')).ecarts.join(' '), /1 lignes relues au lieu de 2/);
  assert.match(abime('tables/qg_pieces.csv', (t) => t.replace('1234,56', '1234,57')).ecarts.join(' '), /faux au centime/);
  assert.match(abime('tables/qg_taches.csv', (t) => t.replace('déjà', 'deja')).ecarts.join(' '), /colonne titre : case différente/);
  assert.match(abime('chiffres-connus.csv', (t) => t.replace('0,07', '0,08')).ecarts.join(' '), /chiffres-connus\.csv/);
  assert.match(abime('tables/qg_memoire.csv', (t) => t + `x;${JWT}\r\n`).ecarts.join(' '), /secret trouvé/);
  assert.match(abime('recapitulatifs/recap-2026-fci.pdf', (b) => b.subarray(0, b.length - 20)).ecarts.join(' '), /recap-2026-fci\.pdf/);
  assert.match(abime('compta/ecritures-fci-2026.csv', (t) => t.replace('1234,56', '1234,50')).ecarts.join(' '), /compta\/ecritures/);
});

test('CON2 : mémoire lue par clé croissante, total compté par la base comparé ; secrets masqués ; robot de nuit sans envoi d’un export refusé', async () => {
  const vus = [];
  const lire = async (t, debut, n, select, apres) => { vus.push([t, n, select, apres]); return Object.assign([{ id: 'mail:1', texte: `jeton ${JWT}`, meta: { access_token: 'x' } }], { total: 7 }); };
  const r = await pageExport('qg_memoire', '', lire);
  assert.deepEqual([vus[0][0], vus[0][1], vus[0][3]], ['qg_memoire', 200, '']);
  assert.doesNotMatch(vus[0][2], /tsv/, 'colonne de recherche laissée de côté');
  assert.deepEqual(r.lignes, [{ id: 'mail:1', texte: `jeton ${MASQUE}`, meta: { access_token: '[retiré]' } }]);
  assert.deepEqual([r.lues, r.dernier, r.total, r.fin], [1, 'mail:1', 7, true]);
  const r2 = await pageExport('qg_memoire', 'mail:1', lire);
  assert.deepEqual([vus[1][3], r2.total], ['mail:1', null], 'page suivante : id > dernier lu ; total compté à la 1re page');
  await assert.rejects(pageExport('qg_secrets', '', async () => []), /table inconnue/);
  // 08/12 : réponse coupée sous OCTETS_EXPORT ; les lignes en trop reviennent à la page suivante, jamais « fin »
  const gros = Array.from({ length: 5 }, (_, i) => ({ id: `m:${i}`, texte: 'a '.repeat(700000) }));
  const c = await pageExport('qg_memoire', '', async () => Object.assign(gros, { total: 5 }));
  assert.deepEqual([c.lues, c.dernier, c.fin], [2, 'm:1', false]);
  const un = await pageExport('qg_memoire', 'm:x', async () => [{ id: 'm:9', texte: 'b'.repeat(4000000) }]);
  assert.deepEqual([un.lues, un.dernier, un.fin], [1, 'm:9', true], 'une ligne seule plus grosse que la limite est quand même rendue');
  assert.deepEqual(Object.keys(TABLES_EXPORT).sort(), ['qg_discussions', 'qg_memoire']);
  const s = await pageSauvegarde('qg_etat', 0, async () => Object.assign([{ cle: 'graph:jeton', valeur: {} }, { cle: 'a', valeur: { accessible: 1 } }], { total: 2 }));
  assert.deepEqual([s.lignes.length, s.lues, s.total, s.lignes[0].valeur.accessible], [1, 2, 2, 1], 'lignes lues (avant retrait) comparées au total');
  const y = readFileSync(join(RACINE, '.github/workflows/sauvegarde.yml'), 'utf8');
  assert.match(y, /--data-urlencode quoi=export --data-urlencode "table=\$T" --data-urlencode "apres=\$APRES"/);
  assert.match(y, /--sauvegarde sauvegarde --sauvegarde export-brut --sortie export-tmp/);
  assert.match(y, /mv export-tmp export/, 'export renommé seulement après une relecture bonne (set -e)');
  assert.match(y, /if: always\(\) && steps\.export\.outcome == 'success'\n\s+with:\n\s+name: export-complet-\$\{\{ github\.run_id \}\}\n\s+path: export\/\n\s+retention-days: 90/);
  assert.match(y, /if: always\(\) && steps\.copie\.outcome == 'success' && steps\.verif\.outcome == 'success'\n\s+with:\n\s+name: sauvegarde-/, 'sauvegarde avec un secret jamais envoyée');
  assert.doesNotMatch(y, /if: always\(\)\n\s+with:\n\s+name: (export-complet|sauvegarde)-/);
  for (const plafond of [/plus de 500 pages, sauvegarde incomplète/, /plus de 8000 pages, export incomplet/, /lignes lues pour \$TOTAL dans la base \(\$\{FIN:-\?\} à la fin\), sauvegarde incomplète/, /lignes lues pour \$TOTAL dans la base \(\$\{FIN:-\?\} à la fin\), export incomplet/]) assert.match(y, plafond);
  assert.match(readFileSync(join(RACINE, 'api/home.js'), 'utf8'), /quoi'\) === 'export' \? await g\.pageExport\(u\.get\('table'\), u\.get\('apres'\)/);
  const m = readFileSync(join(RACINE, 'docs/MATRICE-EXIGENCES.md'), 'utf8').split('\n').find((l) => l.startsWith('| CON2 |'));
  // 14/12 (D137) : export relu chaque nuit du 09 au 14/12 et export mensuel OneDrive vus en production : « fait »
  assert.match(m, /^\| CON2 \| [^|]+ \| fait \|/, 'vu en production le 14/12 : fait');
});

test('CON2 : un export où un secret reste est refusé par la relecture ; le script s’arrête en code 1', () => {
  const r = T.exportTout({ tables: { qg_taches: [{ id: 'a', titre: 'ok' }] } });
  const pire = T.relireTout({ ...r.fichiers, 'tables/qg_taches.csv': r.fichiers['tables/qg_taches.csv'] + 'b;mot de passe wifi : Xk29pq\r\n' }, r.pourRelire);
  assert.equal(pire.ok, false);
  assert.match(pire.ecarts.join(' '), /secret trouvé/);
  assert.match(readFileSync(join(RACINE, 'scripts/export-compta.mjs'), 'utf8'), /if \(!r\.relu\.ok \|\| !disque\.ok\) \{[^}]*process\.exit\(1\)/);
});
