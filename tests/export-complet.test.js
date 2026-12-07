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
import { masquerTexte, secretsRestants } from '../api/_secret.js';
import { pageExport, TABLES_EXPORT } from '../api/_garde.js';

const RACINE = new URL('..', import.meta.url).pathname;
const sha = (t) => createHash('sha256').update(t).digest('hex');
const JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJmcmFuY2sifQ.abcdefghijklmnop';
const LONG = 'Très long récit déjà noté — « ça » € '.repeat(1100); // > 32 000 caractères (limite d'une case d'Excel)
const FEC = ['JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit',
  'BQ\tBanque\t1\t20260105\t627000\tFrais bancaires\t\t\tF1\t20260105\tFrais « Société Générale » été\t1234,56\t0,00',
  'BQ\tBanque\t1\t20260105\t512000\tBanque\t\t\tF1\t20260105\tFrais « Société Générale » été\t0,00\t1234,56'].join('\n');
const JEU = {
  qg_taches: [
    { id: 't1', cle: 'a', titre: 'Appeler l’expert-comptable : « bilan » déjà prêt ? ça presse', detail: 'ligne 1\nligne 2 ; avec « ; » et "guillemets"', date: '2026-03-05', statut: 'ouverte', ordre: 1.5, version: 2, cree_le: '2026-07-01T10:00:00Z', maj: null },
    { id: 't2', cle: 'b', titre: '=SOMME(A1:A3) piège', detail: '-12,50 rendu', date: null, statut: 'faite', ordre: null, version: 1, cree_le: '2026-01-15T23:30:00.123Z', maj: '2026-01-16T08:00:00+00:00' },
    { id: 't3', cle: 'c', titre: 'Émoji 🙂 et œ Œ ß', detail: LONG, date: '2026-12-31', statut: 'ouverte', ordre: -2, version: 1, cree_le: '2026-12-07T00:00:00Z', maj: null }
  ],
  qg_historique: [{ id: 1, table_nom: 'qg_taches', element_id: 't1', action: 'modif', avant: { titre: 'Ancien « titre »' }, apres: { titre: 'Nouveau titre éè' }, par: 'franck', quand: '2026-12-01T09:15:00Z', version: 2 }],
  qg_pieces: [
    { id: 'P1', nom: 'Relevé Qonto janvier 2026 – « Société » €.pdf', dossier: '02 - Activités Professionnelles/21.FCI/215 - Banque', modifie: '2026-02-01T00:00:00Z', type_doc: 'releve', periode: '2026-01', montant_centimes: 123456, bien: null, confiance: 0.9, source: 'contenu', lu_le: '2026-12-01T02:00:00Z', erreur: null },
    { id: 'P2', nom: 'Taxe foncière Arlès 2026.pdf', dossier: '01 - Immobilier/11.LMNP/Arles', modifie: '2026-10-01T00:00:00Z', type_doc: 'taxe_fonciere', periode: '2026', montant_centimes: -7, bien: 'arles', confiance: 1, source: 'franck', lu_le: '2026-12-01T02:00:00Z', erreur: null }
  ],
  qg_etat: [
    { cle: 'chiffres_connus', valeur: { annee2025: [{ cle: 'salaire', libelle: 'Salaire net imposable (déclaré)', montant: 45678.9, source: 'bulletin décembre', date: '2026-12-05' }, { cle: 'frais', libelle: 'Frais réels', montant: 0.07, source: 'Claude', date: '2026-12-06' }] }, maj: '2026-12-06T10:00:00Z' },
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
  assert.deepEqual(ch.map((c) => [c.annee, c.libelle, centimes(c.montant_euros), c.date]), [['2025', 'Salaire net imposable (déclaré)', 4567890, '05/12/2026'], ['2025', 'Frais réels', 7, '06/12/2026']]);
  const dec = lireCSVTest(readFileSync(join(sortie, 'decisions-base.csv'), 'utf8'));
  assert.deepEqual(dec.map((d) => [d.cle, JSON.parse(d.valeur).choix]), [['decide:att-1', 'rien à faire']]);
  const hist = lireCSVTest(readFileSync(join(sortie, 'tables/qg_historique.csv'), 'utf8'));
  assert.deepEqual([JSON.parse(hist[0].avant).titre, JSON.parse(hist[0].apres).titre, hist[0].quand], ['Ancien « titre »', 'Nouveau titre éè', '01/12/2026 10:15:00'], 'versions avant / après gardées');
  assert.equal(lireCSVTest(readFileSync(join(sortie, 'compta/decisions.csv'), 'utf8'))[0].valeur, 'banque|releve');
});

test('CON2 : aucun mot de passe, jeton, clé ni variable d’environnement dans l’export', () => {
  const { sortie, env } = exporter();
  const fichiers = tous(sortie);
  for (const f of fichiers) {
    const t = readFileSync(join(sortie, f)).toString(f.endsWith('.pdf') ? 'latin1' : 'utf8');
    for (const interdit of ['NE-DOIT-PAS-SORTIR', 'ABCDEF123456', 'Zz9!secret', JWT, 'sk-ant-abcdefghijklmnopqrstuv', env.SUPABASE_SERVICE_KEY, env.NOTION_TOKEN]) assert.ok(!t.includes(interdit), `${f} contient un secret (${interdit.slice(0, 6)}…)`);
    assert.deepEqual(secretsRestants(t), [], f);
  }
  const mem = lireCSVTest(readFileSync(join(sortie, 'tables/qg_memoire.csv'), 'utf8'));
  assert.match(mem[0].texte, /mot de passe : \[retiré\] ; jeton \[retiré\] ; clé \[retiré\]/);
  assert.equal(mem[1].texte, JEU.qg_memoire[1].texte, 'texte sans secret intact');
  const etat = lireCSVTest(readFileSync(join(sortie, 'tables/qg_etat.csv'), 'utf8'));
  assert.deepEqual(JSON.parse(etat.find((e) => e.cle === 'onedrive:curseur').valeur), { refresh_token: '[retiré]', lien: 'https://x/y?access_token=[retiré]&z=1' });
  assert.equal(masquerTexte('Bearer abcdefghijklmnopqrstu'), 'Bearer [retiré]');
  assert.equal(masquerTexte('mot de passe oublié ?'), 'mot de passe oublié ?', 'phrase sans secret non touchée');
});

test('CON2 : LISEZ-MOI dit quoi est où ; un PDF récapitulatif par année et par société, lisible, accents gardés', async () => {
  const { sortie } = exporter();
  const lm = readFileSync(join(sortie, 'LISEZ-MOI.txt'), 'utf8');
  for (const f of tous(sortie).filter((x) => !x.startsWith('longs/') && x !== 'LISEZ-MOI.txt')) assert.ok(lm.includes(f), `LISEZ-MOI ne dit pas où est ${f}`);
  assert.match(lm, /JJ\/MM\/AAAA/); assert.match(lm, /« ; »/); assert.match(lm, /version du code abc1234/); assert.match(lm, /longs\//); assert.match(lm, /tables\/qg_taches\.csv \(3 lignes\)/);
  assert.deepEqual(readdirSync(join(sortie, 'recapitulatifs')).sort(), ['recap-2025-perso.pdf', 'recap-2026-fci.pdf', 'recap-2026-lmnp.pdf']);
  const fci = await textePDF(readFileSync(join(sortie, 'recapitulatifs/recap-2026-fci.pdf')));
  for (const a of ['RÉCAPITULATIF 2026 : FCI', 'débit 1 234,56 €', '(équilibré)', '627000', 'Pièces : 1', '« Société » €']) assert.ok(fci.includes(a), `« ${a} » absent du récapitulatif FCI`);
  const lmnp = await textePDF(readFileSync(join(sortie, 'recapitulatifs/recap-2026-lmnp.pdf')));
  assert.ok(lmnp.includes('Taxe foncière Arlès 2026.pdf (sans empreinte)') && lmnp.includes('-0,07'), 'pièce LMNP, montant négatif et « sans empreinte » dits');
  const perso = await textePDF(readFileSync(join(sortie, 'recapitulatifs/recap-2025-perso.pdf')));
  assert.ok(perso.includes('Salaire net imposable (déclaré)') && perso.includes('45678,90'));
  assert.ok((await textePDF(readFileSync(join(sortie, 'export-compta.pdf')))).includes('Frais « Société Générale » été'));
});

test('CON2 : un export abîmé sur le disque est vu (ligne perdue, centime changé, accent cassé, secret glissé, PDF tronqué)', () => {
  const r = T.exportTout({ tables: JEU, fec: [{ societe: 'fci', an: 2026, texte: FEC }], le: '2026-12-07T03:00:00Z' });
  assert.deepEqual(r.relu, { ok: true, ecarts: [] });
  const abime = (nom, f) => T.relireTout({ ...r.fichiers, [nom]: f(r.fichiers[nom]) }, r.pourRelire);
  assert.match(abime('tables/qg_pieces.csv', (t) => t.split('\r\n').filter((l) => !l.startsWith('P2')).join('\r\n')).ecarts.join(' '), /1 lignes relues au lieu de 2/);
  assert.match(abime('tables/qg_pieces.csv', (t) => t.replace('1234,56', '1234,57')).ecarts.join(' '), /faux au centime/);
  assert.match(abime('tables/qg_taches.csv', (t) => t.replace('déjà', 'deja')).ecarts.join(' '), /colonne titre : case différente/);
  assert.match(abime('chiffres-connus.csv', (t) => t.replace('0,07', '0,08')).ecarts.join(' '), /chiffres-connus\.csv/);
  assert.match(abime('tables/qg_memoire.csv', (t) => t + `x;${JWT}\r\n`).ecarts.join(' '), /secret trouvé/);
  assert.match(abime('recapitulatifs/recap-2026-fci.pdf', (b) => b.subarray(0, b.length - 20)).ecarts.join(' '), /recap-2026-fci\.pdf/);
  assert.match(abime('compta/ecritures-fci-2026.csv', (t) => t.replace('1234,56', '1234,50')).ecarts.join(' '), /compta\/ecritures/);
});

test('CON2 : mémoire et discussions lues pour l’export par petites pages, secrets masqués dans les textes ; robot de nuit branché', async () => {
  const vus = [];
  const r = await pageExport('qg_memoire', 3, async (t, debut, n, select) => { vus.push([t, debut, n, select]); return [{ id: 'mail:1', texte: `jeton ${JWT}`, meta: { access_token: 'x' } }]; });
  assert.deepEqual(vus[0].slice(0, 3), ['qg_memoire', 150, 50]);
  assert.doesNotMatch(vus[0][3], /tsv/, 'colonne de recherche laissée de côté');
  assert.deepEqual(r.lignes, [{ id: 'mail:1', texte: 'jeton [retiré]', meta: { access_token: '[retiré]' } }]);
  assert.equal(r.fin, true);
  await assert.rejects(pageExport('qg_secrets', 0, async () => []), /table inconnue/);
  assert.deepEqual(Object.keys(TABLES_EXPORT).sort(), ['qg_discussions', 'qg_memoire']);
  const y = readFileSync(join(RACINE, '.github/workflows/sauvegarde.yml'), 'utf8');
  assert.match(y, /quoi=export&table=\$T/);
  assert.match(y, /node scripts\/export-compta\.mjs --sauvegarde sauvegarde --sortie export/);
  assert.match(y, /name: export-complet-\$\{\{ github\.run_id \}\}\n\s+path: export\/\n\s+retention-days: 90/);
  assert.match(readFileSync(join(RACINE, 'api/home.js'), 'utf8'), /quoi'\) === 'export' \? await g\.pageExport/);
});
