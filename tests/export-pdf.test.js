// CON2 (06/12/2026) : export PDF lisible (écritures, pièces avec empreinte, décisions) écrit à la main, sans aucun service ;
// export mensuel automatique dans OneDrive « Exports Mon QG/AAAA-MM » par le robot de nuit (écriture OneDrive déjà présente).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { extractText, getDocumentProxy } from 'unpdf';
import * as X from '../api/_export_pdf.js';
import { exportMensuel } from '../api/_export_mensuel.js';

const FEC = ['JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit',
  'BQ\tBanque\t1\t20260105\t627000\tFrais bancaires\t\t\tF1\t20260105\tFrais Qonto janvier\t12,50\t0,00',
  'BQ\tBanque\t1\t20260105\t512000\tBanque\t\t\tF1\t20260105\tFrais Qonto janvier\t0,00\t12,50'].join('\n');
const sha = createHash('sha256').update('pdf F1').digest('hex');
const donnees = {
  fec: [{ societe: 'fci', an: 2026, texte: FEC }],
  fiches: [{ id: 'F1', nom: 'Relevé Qonto janvier 2026 – « Société Générale » €.pdf', dossier: 'FCI', type_doc: 'releve', periode: '2026-01', montant_centimes: 1250, fournisseur: 'Qonto', confiance: 0.9, source: 'contenu', erreur: null }],
  registre: { F1: { sha256: sha, taille: 6, le: '2026-12-06T02:00:00.000Z' } },
  decisions: [{ source: 'gestion-fci-2026', decisions: { 'fic|F1': 'banque|releve', 'four|banque|qonto': 'releve' } }],
  le: '2026-12-06T03:00:00.000Z'
};

async function texteDe(buf) {
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  const { text, totalPages } = await extractText(pdf, { mergePages: true });
  return { text, totalPages };
}

test('CON2 : PDF lisible par un lecteur PDF : écritures, pièces avec empreinte, décisions, accents et euro gardés', async () => {
  const r = X.exportPDF(donnees);
  assert.ok(Buffer.isBuffer(r.pdf));
  assert.equal(r.pdf.subarray(0, 5).toString('latin1'), '%PDF-');
  assert.deepEqual(X.verifierPDF(r.pdf), { ok: true, ecarts: [] });
  const { text } = await texteDe(r.pdf);
  for (const attendu of ['Écritures', 'Frais Qonto janvier', '627000', '12,50', 'Pièces', sha, 'Décisions', 'fic|F1', 'banque|releve', '« Société Générale » €', 'Total fci 2026']) {
    assert.ok(text.includes(attendu), `« ${attendu} » absent du PDF`);
  }
  assert.deepEqual(r.resume, { ecritures: 2, pieces: 1, avec_empreinte: 1, decisions: 2 });
});

test('CON2 : beaucoup de lignes = plusieurs pages, lignes longues coupées, rien de perdu', async () => {
  const fiches = Array.from({ length: 300 }, (_, i) => ({ id: 'P' + i, nom: `pièce ${i} ` + 'x'.repeat(150), type_doc: null }));
  const r = X.exportPDF({ ...donnees, fiches, registre: {} });
  assert.deepEqual(X.verifierPDF(r.pdf), { ok: true, ecarts: [] });
  const { text, totalPages } = await texteDe(r.pdf);
  assert.ok(totalPages > 3, `${totalPages} pages`);
  assert.ok(text.includes('pièce 299'));
  assert.ok(text.includes('sans empreinte'), 'une pièce sans empreinte est dite, jamais une empreinte inventée');
});

test('CON2 : FEC illisible ou absent = dit dans le PDF, jamais une écriture inventée', async () => {
  const r = X.exportPDF({ ...donnees, fec: [], manques: ['FEC 2025 chelsy : absent de OneDrive'] });
  const { text } = await texteDe(r.pdf);
  assert.ok(text.includes('FEC 2025 chelsy : absent de OneDrive'));
  assert.equal(r.resume.ecritures, 0);
  assert.deepEqual(X.verifierPDF(Buffer.from('%PDF-1.4 abimé')).ok, false);
});

test('CON2 : export mensuel : dossier « Exports Mon QG/AAAA-MM », CSV + PDF déposés une fois par mois, relus', async () => {
  const deposes = new Map(), etat = new Map();
  const deps = {
    donnees: async () => ({ ...donnees, manques: [] }),
    deposer: async (at, chemin, contenu) => { if (deposes.has(chemin)) throw Object.assign(new Error('existe'), { status: 409 }); deposes.set(chemin, contenu); return true; },
    etatLire: async (k) => (etat.has(k) ? etat.get(k) : {}),
    etatEcrire: async (k, v) => { etat.set(k, v); },
    maintenant: () => new Date('2026-12-06T03:00:00Z')
  };
  const r = await exportMensuel('at', deps);
  assert.equal(r.ok, true);
  assert.equal(r.dossier, 'Exports Mon QG/2026-12');
  assert.deepEqual([...deposes.keys()].sort(), ['Exports Mon QG/2026-12/LISEZ-MOI.txt', 'Exports Mon QG/2026-12/decisions.csv', 'Exports Mon QG/2026-12/ecritures-fci-2026.csv', 'Exports Mon QG/2026-12/export-compta.pdf', 'Exports Mon QG/2026-12/pieces.csv']);
  assert.ok(Buffer.isBuffer(deposes.get('Exports Mon QG/2026-12/export-compta.pdf')));
  assert.equal(etat.get('export-mensuel:2026-12').fichiers.length, 5);
  const encore = await exportMensuel('at', deps);
  assert.deepEqual({ ok: encore.ok, deja: encore.deja }, { ok: true, deja: true }, 'une seule fois par mois');
  // relance après une coupure : un fichier déjà déposé ce mois-ci (409) n'est pas une panne
  etat.clear();
  assert.equal((await exportMensuel('at', deps)).ok, true);
});

test('CON2 : export mensuel en échec (dépôt refusé, relecture fausse) = ok faux, mois pas noté fait (refait la nuit suivante)', async () => {
  const etat = new Map();
  const base = { etatLire: async (k) => (etat.has(k) ? etat.get(k) : {}), etatEcrire: async (k, v) => { etat.set(k, v); }, maintenant: () => new Date('2026-12-06T03:00:00Z') };
  const refuse = await exportMensuel('at', { ...base, donnees: async () => donnees, deposer: async () => { throw new Error('OneDrive a refusé l’instantané (507)'); } });
  assert.equal(refuse.ok, false);
  assert.match(refuse.erreurs.join(), /507/);
  assert.equal(etat.size, 0);
  const faux = await exportMensuel('at', { ...base, donnees: async () => ({ ...donnees, fec: [{ societe: 'fci', an: 2026, texte: FEC.replace('0,00\t12,50', '0,00\t99,00') }] }), deposer: async () => true });
  assert.equal(faux.ok, false);
  assert.match(faux.erreurs.join(), /débit/);
  assert.equal(etat.size, 0);
});

test('CON2 : le robot de nuit lance l’export mensuel ; le script hors ligne écrit aussi le PDF ; aucune dépendance ajoutée', () => {
  assert.ok(readFileSync(new URL('../api/_home_ops.js', import.meta.url), 'utf8').includes("'export-mensuel'"));
  assert.match(readFileSync(new URL('../.github/workflows/pieces.yml', import.meta.url), 'utf8'), /op=export-mensuel/);
  assert.match(readFileSync(new URL('../scripts/export-compta.mjs', import.meta.url), 'utf8'), /exportPDF/);
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(pkg.dependencies).sort(), ['@anthropic-ai/sdk', '@napi-rs/canvas', '@tesseract.js-data/fra', '@vercel/functions', 'tesseract.js', 'unpdf']);
  const src = readFileSync(new URL('../api/_export_pdf.js', import.meta.url), 'utf8').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
  assert.doesNotMatch(src, /supabase|notion|vercel|fetch\(|https?:\/\/|import\(/i, 'le PDF ne dépend d’aucun service');
  assert.deepEqual([...src.matchAll(/from '([^']+)'/g)].map((m) => m[1]), ['./_conservation.js']);
  assert.match(readFileSync(new URL('../api/_export_mensuel.js', import.meta.url), 'utf8'), /deposerSansEcraser/, 'écriture OneDrive déjà présente réutilisée');
});
