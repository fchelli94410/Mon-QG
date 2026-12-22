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

// OneDrive simulé : dépôt sans écraser (409 si déjà là), taille d'un fichier, remplacement, liste du dossier
function oneDrive() {
  const fichiers = new Map(), octets = (c) => (Buffer.isBuffer(c) ? c.length : Buffer.byteLength(String(c), 'utf8'));
  return {
    fichiers, remplaces: [],
    deposer: async (at, chemin, contenu) => { if (fichiers.has(chemin)) throw Object.assign(new Error('existe'), { status: 409 }); fichiers.set(chemin, contenu); return true; },
    taille: async (at, chemin) => (fichiers.has(chemin) ? octets(fichiers.get(chemin)) : null),
    async remplacer(at, chemin, contenu) { this.remplaces.push(chemin); fichiers.set(chemin, contenu); },
    lister: async (at, dossier) => [...fichiers].filter(([c]) => c.startsWith(dossier + '/')).map(([c, v]) => ({ name: c.slice(dossier.length + 1), size: octets(v) }))
  };
}
const memoire = () => { const etat = new Map(); return { etat, etatLire: async (k) => (etat.has(k) ? etat.get(k) : {}), etatEcrire: async (k, v) => { etat.set(k, v); }, maintenant: () => new Date('2026-12-06T03:00:00Z') }; };

test('CON2 : export mensuel : dossier « Exports Mon QG/AAAA-MM », CSV + PDF déposés une fois par mois, relus dans OneDrive', async () => {
  const od = oneDrive(), m = memoire();
  const deps = { ...m, deposer: od.deposer, taille: od.taille, remplacer: od.remplacer.bind(od), lister: od.lister, donnees: async () => ({ ...donnees, manques: [], pannes: [] }) };
  const r = await exportMensuel('at', deps);
  assert.equal(r.ok, true, JSON.stringify(r.erreurs));
  assert.equal(r.dossier, 'Exports Mon QG/2026-12');
  assert.deepEqual([...od.fichiers.keys()].sort(), ['Exports Mon QG/2026-12/LISEZ-MOI.txt', 'Exports Mon QG/2026-12/decisions.csv', 'Exports Mon QG/2026-12/ecritures-fci-2026.csv', 'Exports Mon QG/2026-12/export-compta.pdf', 'Exports Mon QG/2026-12/pieces.csv', 'Exports Mon QG/2026-12/recap-2026-autres.pdf', 'Exports Mon QG/2026-12/recap-2026-fci.pdf']); // 07/12 : + récapitulatifs par année et société
  assert.ok(Buffer.isBuffer(od.fichiers.get('Exports Mon QG/2026-12/export-compta.pdf')));
  assert.equal(m.etat.get('export-mensuel:2026-12').fichiers.length, 7);
  const encore = await exportMensuel('at', deps);
  assert.deepEqual({ ok: encore.ok, deja: encore.deja }, { ok: true, deja: true }, 'une seule fois par mois');
  // relance après une coupure : 409 = taille relue ; même taille = gardé, autre taille = remplacé
  m.etat.clear();
  od.fichiers.set('Exports Mon QG/2026-12/pieces.csv', 'vieux');
  assert.equal((await exportMensuel('at', deps)).ok, true);
  assert.deepEqual(od.remplaces, ['Exports Mon QG/2026-12/pieces.csv']);
});

test('CON2 : seul un FEC absent est un « manque » ; une lecture en échec (OneDrive, base, décisions) = ok faux, à refaire', async () => {
  const od = oneDrive(), m = memoire();
  const avecManque = await exportMensuel('at', { ...m, ...od, remplacer: od.remplacer.bind(od), donnees: async () => ({ ...donnees, manques: ['FEC 2025 chelsy : absent de OneDrive'], pannes: [] }) });
  assert.equal(avecManque.ok, true);
  assert.match(String(od.fichiers.get('Exports Mon QG/2026-12/LISEZ-MOI.txt')), /Manque : FEC 2025 chelsy : absent/);
  const m2 = memoire();
  const panne = await exportMensuel('at', { ...m2, ...oneDrive(), donnees: async () => ({ ...donnees, manques: [], pannes: ['FEC 2025 fci : non lu (Microsoft a répondu 503)'] }) });
  assert.equal(panne.ok, false);
  assert.match(panne.erreurs.join(), /503/);
  assert.equal(m2.etat.size, 0, 'mois pas noté fait : refait la nuit suivante');
});

test('CON2 : lecture réelle : FEC null = manque ; FEC non lu (503), refusé, décisions illisibles ou base en panne = pannes', async () => {
  const { donneesReelles } = await import('../api/_export_mensuel.js');
  assert.equal(typeof donneesReelles, 'function');
  const src = readFileSync(new URL('../api/_export_mensuel.js', import.meta.url), 'utf8');
  assert.match(src, /else if \(!f\) manques\.push/);
  assert.match(src, /if \(r\.erreur\) pannes\.push/);
  assert.match(src, /pannes\.push\(`base des pièces non lue/);
});

test('CON2 : arrêt propre à 40 s : ok faux « à reprendre », mois pas noté fait', async () => {
  let t = 0;
  const m = memoire(), od = oneDrive();
  const r = await exportMensuel('at', { ...m, ...od, horloge: () => t, donnees: async () => { t = 41000; return { ...donnees, manques: [], pannes: [] }; } });
  assert.deepEqual({ ok: r.ok, a_reprendre: r.a_reprendre }, { ok: false, a_reprendre: true });
  assert.equal(m.etat.size, 0);
  assert.equal(od.fichiers.size, 0);
});

test('CON2 : export mensuel en échec (dépôt refusé, fichier absent après dépôt, relecture fausse) = ok faux, mois pas noté fait', async () => {
  const m = memoire();
  const refuse = await exportMensuel('at', { ...m, ...oneDrive(), donnees: async () => donnees, deposer: async () => { throw new Error('OneDrive a refusé l’instantané (507)'); } });
  assert.equal(refuse.ok, false);
  assert.match(refuse.erreurs.join(), /507/);
  const perdu = await exportMensuel('at', { ...m, ...oneDrive(), donnees: async () => donnees, lister: async () => [] });
  assert.equal(perdu.ok, false);
  assert.match(perdu.erreurs.join(), /absent du dossier après dépôt/);
  const faux = await exportMensuel('at', { ...m, ...oneDrive(), donnees: async () => ({ ...donnees, fec: [{ societe: 'fci', an: 2026, texte: FEC.replace('0,00\t12,50', '0,00\t99,00') }] }) });
  assert.equal(faux.ok, false);
  assert.match(faux.erreurs.join(), /débit/);
  assert.equal(m.etat.size, 0);
});

test('CON2 : le robot de nuit lance l’export mensuel ; le script hors ligne écrit aussi le PDF ; aucune dépendance ajoutée', () => {
  assert.ok(readFileSync(new URL('../api/_home_ops.js', import.meta.url), 'utf8').includes("'export-mensuel'"));
  assert.match(readFileSync(new URL('../.github/workflows/pieces.yml', import.meta.url), 'utf8'), /op=export-mensuel/);
  assert.match(readFileSync(new URL('../scripts/export-compta.mjs', import.meta.url), 'utf8'), /exportTout/); // 07/12 : exportTout écrit exportPDF + récapitulatifs
  assert.match(readFileSync(new URL('../api/_export_tables.js', import.meta.url), 'utf8'), /exportPDF\(/);
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(pkg.dependencies).sort(), ['@anthropic-ai/sdk', '@napi-rs/canvas', '@tesseract.js-data/fra', '@vercel/functions', 'pdfjs-dist', 'tesseract.js', 'unpdf']); // pdfjs-dist : 22/12/2026, lot scans-2g, polices des PDF (pas l’export)
  const src = readFileSync(new URL('../api/_export_pdf.js', import.meta.url), 'utf8').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
  assert.doesNotMatch(src, /supabase|notion|vercel|fetch\(|https?:\/\/|import\(/i, 'le PDF ne dépend d’aucun service');
  assert.deepEqual([...src.matchAll(/from '([^']+)'/g)].map((m) => m[1]), ['./_conservation.js']);
  assert.match(readFileSync(new URL('../api/_export_mensuel.js', import.meta.url), 'utf8'), /deposerSansEcraser/, 'écriture OneDrive déjà présente réutilisée');
});
