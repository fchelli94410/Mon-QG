// Export PDF lisible (06/12/2026, exigence CON2 ; docs/MATRICE-EXIGENCES.md).
// - exportPDF : écritures (FEC), pièces avec leur empreinte SHA-256, décisions de Franck, en un PDF texte écrit à la main
//   (police Courier du lecteur PDF, codage WinAnsi : accents, « », € gardés). Aucune librairie ni aucun service : pur, testable.
//   Rien d'inventé : une pièce sans empreinte est dite « sans empreinte », un FEC absent ou illisible est dit (manques).
// - verifierPDF : relecture de la structure (en-tête, table des objets, pages) avant tout dépôt.
// Sans réseau ni service (comme api/_conservation.js) : utilisé aussi par scripts/export-compta.mjs, hors ligne.
// L'export mensuel dans OneDrive est dans api/_export_mensuel.js.

import { ecrituresCSV, lireCSV } from './_conservation.js';

const LARGEUR = 100, LIGNES_PAGE = 72, TAILLE = 8, INTERLIGNE = 10, MARGE = 40, HAUT = 842, LARGE = 595;
const WINANSI = { '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88, '‰': 0x89, 'Š': 0x8a, '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e,
  '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '˜': 0x98, '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f };

const EMOJI = / ?(?:(?![\u00a9\u00ae\u2122])\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|[\u200d\ufe0e\ufe0f\u20e3])+/gu;
// Texte → une ligne d'opérateur PDF : caractères WinAnsi (hors ASCII en octal), ( ) \ échappés, le reste « ? »
function chaine(s) {
  let o = '';
  // 07/12 (relecture) : émoji (et ses liants, variantes, teintes, avec l'espace qui le précède) retiré proprement, pas « ? »
  for (const c of String(s).normalize('NFC').replace(EMOJI, '').replace(/[  \t]/g, ' ')) {
    const n = c.codePointAt(0) || 0;
    const b = n >= 0x20 && n < 0x7f ? n : WINANSI[c] || (n >= 0xa0 && n <= 0xff ? n : 0x3f);
    o += b === 0x28 || b === 0x29 || b === 0x5c ? '\\' + String.fromCharCode(b) : b < 0x7f ? String.fromCharCode(b) : '\\' + b.toString(8).padStart(3, '0');
  }
  return o;
}
// Ligne trop longue → plusieurs lignes (suite décalée de 4 espaces)
function couper(l) {
  const out = [];
  let reste = String(l).replace(/\r?\n/g, ' ');
  while (reste.length > LARGEUR) {
    const espace = reste.lastIndexOf(' ', LARGEUR), coupe = espace > LARGEUR - 30 ? espace : LARGEUR; // coupé entre deux mots si possible
    out.push(reste.slice(0, coupe)); reste = '    ' + reste.slice(coupe).trimStart();
  }
  out.push(reste);
  return out;
}
export const euros = (/** @type {number} */ c) => `${c < 0 ? '-' : ''}${Math.floor(Math.abs(c) / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')},${String(Math.abs(c) % 100).padStart(2, '0')}`;
const col = (v, n, droite = false) => { const s = String(v ?? '').slice(0, n); return droite ? s.padStart(n) : s.padEnd(n); };

/**
 * Lignes du PDF (pur) et résumé.
 * @param {{ fec?: { societe: string, an: number, texte: string }[], fiches?: any[], registre?: Record<string, any>, decisions?: { source: string, decisions: Record<string, any> }[], manques?: string[], le?: string }} d
 */
export function lignesExport({ fec = [], fiches = [], registre = {}, decisions = [], manques = [], le = new Date().toISOString() }) {
  const l = ['EXPORT COMPLET DE LA COMPTABILITÉ (Mon QG)', `Fait le ${le}. Lisible sans aucun service en ligne ; à garder 10 ans (art. L123-22 du Code de commerce).`, ''];
  if (manques.length) l.push('Manques (rien n’est inventé à leur place) :', ...manques.map((m) => `  - ${m}`), '');
  let nEcr = 0;
  l.push('1. Écritures (FEC)', '');
  if (!fec.length) l.push('  aucun FEC dans cet export');
  for (const f of fec) {
    const r = ecrituresCSV(f.texte, f), lignes = lireCSV(r.csv).lignes;
    nEcr += lignes.length;
    l.push(`${f.societe} ${f.an} : ${lignes.length} lignes`, `${col('Date', 10)} ${col('Jnl', 4)} ${col('Compte', 9)} ${col('Pièce', 10)} ${col('Libellé', 40)} ${col('Débit', 12, true)} ${col('Crédit', 12, true)}`);
    for (const e of lignes) l.push(`${col(e.EcritureDate, 10)} ${col(e.JournalCode, 4)} ${col(e.CompteNum, 9)} ${col(e.PieceRef, 10)} ${col(e.EcritureLib, 40)} ${col(e.Debit ?? e.Montant, 12, true)} ${col(e.Credit ?? e.Sens, 12, true)}`);
    l.push(`Total ${f.societe} ${f.an} : débit ${euros(r.debit)} €, crédit ${euros(r.credit)} €${r.debit === r.credit ? ' (équilibré)' : ' (DÉSÉQUILIBRÉ)'}`, ...(r.illisibles && r.illisibles.length ? [`  lignes illisibles du FEC : ${r.illisibles.join(', ')}`] : []), '');
  }
  let avecEmp = 0;
  l.push('', '2. Pièces (fiche d’identité et empreinte SHA-256)', '');
  for (const p of fiches) {
    const e = registre[p.id];
    if (e && e.sha256) avecEmp++;
    l.push(`${p.nom || p.id}`, `    ${[p.dossier, p.type_doc || 'type non reconnu', p.periode, p.montant_centimes == null ? null : `${euros(p.montant_centimes)} €`, p.fournisseur, p.erreur ? `erreur : ${p.erreur}` : null].filter((x) => x != null && x !== '').join(' | ')}`,
      e && e.sha256 ? `    SHA-256 ${e.sha256} (${e.taille ?? '?'} octets, ${e.le || 'date inconnue'})` : '    sans empreinte');
  }
  if (!fiches.length) l.push('  aucune pièce');
  let nDec = 0;
  l.push('', '3. Décisions de classement', '');
  for (const p of decisions) for (const [k, v] of Object.entries(p.decisions || {})) { nDec++; l.push(`${p.source} | ${k} = ${typeof v === 'string' ? v : JSON.stringify(v)}`); }
  if (!nDec) l.push('  aucune décision');
  return { lignes: l.flatMap(couper), resume: { ecritures: nEcr, pieces: fiches.length, avec_empreinte: avecEmp, decisions: nDec } };
}

/** Export PDF (pur) → { pdf: Buffer, resume }. @param {Parameters<typeof lignesExport>[0]} d */
export function exportPDF(d) {
  const { lignes, resume } = lignesExport(d);
  return { pdf: pdfDepuisLignes(lignes), resume };
}

/** Lignes de texte → PDF (Courier, WinAnsi, 72 lignes par page, numéro de page) ; lignes trop longues coupées. 07/12 : sorti
 * d'exportPDF pour les récapitulatifs par année et par société (api/_export_tables.js). @param {string[]} brutes @returns {Buffer} */
export function pdfDepuisLignes(brutes) {
  const lignes = brutes.flatMap(couper), pages = [];
  for (let i = 0; i < lignes.length; i += LIGNES_PAGE) pages.push(lignes.slice(i, i + LIGNES_PAGE));
  const n = pages.length, objets = [];
  // 1 catalogue, 2 pages, 3 police ; puis pour chaque page : la page et son contenu
  objets.push('<< /Type /Catalog /Pages 2 0 R >>');
  objets.push(`<< /Type /Pages /Count ${n} /Kids [${pages.map((_, i) => `${4 + 2 * i} 0 R`).join(' ')}] >>`);
  objets.push('<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>');
  pages.forEach((p, i) => {
    const flux = [`BT /F1 ${TAILLE} Tf ${INTERLIGNE} TL ${MARGE} ${HAUT - MARGE} Td`, ...p.map((x) => `(${chaine(x)}) '`), `ET BT /F1 ${TAILLE} Tf ${MARGE} ${MARGE / 2} Td (${chaine(`page ${i + 1} / ${n}`)}) Tj ET`].join('\n');
    objets.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${LARGE} ${HAUT}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + 2 * i} 0 R >>`);
    objets.push(`<< /Length ${flux.length} >>\nstream\n${flux}\nendstream`);
  });
  let s = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
  const pos = [];
  objets.forEach((o, i) => { pos.push(s.length); s += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = s.length;
  s += `xref\n0 ${objets.length + 1}\n0000000000 65535 f \n${pos.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`;
  s += `trailer\n<< /Size ${objets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(s, 'latin1');
}

/** Relecture de la structure d'un PDF (en-tête, table des objets, nombre de pages) → { ok, ecarts } @param {Buffer} buf */
export function verifierPDF(buf) {
  const s = Buffer.isBuffer(buf) ? buf.toString('latin1') : '', ecarts = [];
  if (!s.startsWith('%PDF-')) ecarts.push('en-tête %PDF absent');
  if (!/%%EOF\s*$/.test(s)) ecarts.push('fin %%EOF absente');
  const m = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(s);
  if (!m || !s.startsWith('xref', Number(m[1]))) ecarts.push('table des objets introuvable');
  else {
    const t = /xref\n0 (\d+)\n([\s\S]*?)trailer/.exec(s.slice(Number(m[1])));
    const entrees = t ? t[2].trim().split('\n').slice(1) : [];
    if (!t || entrees.length !== Number(t[1]) - 1) ecarts.push('table des objets incomplète');
    entrees.forEach((e, i) => { if (!s.startsWith(`${i + 1} 0 obj`, Number(e.slice(0, 10)))) ecarts.push(`objet ${i + 1} pas à sa place`); });
    const kids = /\/Count (\d+)/.exec(s), vues = (s.match(/\/Type \/Page /g) || []).length;
    if (!kids || Number(kids[1]) !== vues || !vues) ecarts.push(`pages : ${kids ? kids[1] : '?'} annoncées, ${vues} trouvées`);
  }
  return { ok: !ecarts.length, ecarts };
}
