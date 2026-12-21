// Lot FCI-31c-2a (21/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-31c2.md v2 relu « pro ») : texte d'un fichier
// bureautique au format ouvert (docx, xlsx, xlsm) pour le lecteur des notes de frais (compta/faits/note-frais.js). Lecture pure,
// sans dépendance : parties XML du zip (api/_zip.js). Macros (vbaProject.bin), images et autres parties binaires ignorées ;
// jamais exécutées. Tableur : valeurs EN CACHE des cellules (celles que le tableur affichait à l'enregistrement), jamais recalculées
// (formules retirées) ; une ligne de texte par ligne du tableur, cellules « REF=valeur » séparées par une tabulation ; nombres tels
// qu'écrits dans le fichier (point décimal) ; chaînes partagées remplacées par leur texte ; 1re ligne « #date1904=0|1 » (système de
// dates du classeur, lu dans xl/workbook.xml). Document : un paragraphe ou une cellule de tableau par ligne.
import { lireZip } from '../../api/_zip.js';

const ENT = /** @type {Record<string, string>} */ ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' });
const entites = (/** @type {string} */ t) => t.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e.toLowerCase()] ?? m));
const sansBalises = (/** @type {string} */ x) => entites(x.replace(/<[^>]+>/g, ''));

/** texte d'un .docx : un paragraphe (ou une fin de cellule) par ligne, tabulations gardées @param {Buffer} octets */
export function texteDocx(octets) {
  const p = lireZip(octets).find((x) => x.nom === 'word/document.xml');
  if (!p) throw new Error('document Word sans contenu (word/document.xml absent)');
  // texte supprimé ou déplacé (origine) en suivi des modifications (w:del, w:moveFrom ; lot 31c-2b-1) jamais lu comme du texte vivant (relecture 1, FAIBLE)
  const x = p.donnees.toString('utf8').replace(/<w:(del|moveFrom)\b[^>]*\/>/g, '').replace(/<w:del\b[\s\S]*?<\/w:del>/g, '').replace(/<w:moveFrom\b[\s\S]*?<\/w:moveFrom>/g, '').replace(/<w:tab\b[^>]*\/>/g, '\t').replace(/<(w:br|w:cr)\b[^>]*\/>/g, '\n').replace(/<\/(w:p|w:tc)>/g, '\n');
  return sansBalises(x).split('\n').map((l) => l.replace(/[ \u00a0]+$/g, '')).filter((l) => l.trim()).join('\n');
}

/** texte d'un .xlsx / .xlsm : feuilles dans l'ordre du classeur @param {Buffer} octets */
export function texteTableur(octets) {
  const parts = new Map(lireZip(octets).map((x) => [x.nom, x.donnees.toString('utf8')]));
  const wb = parts.get('xl/workbook.xml');
  if (!wb) throw new Error('classeur sans xl/workbook.xml');
  const d1904 = /<workbookPr\b[^>]*\bdate1904="(1|true)"/.test(wb) ? 1 : 0;
  const ss = [...String(parts.get('xl/sharedStrings.xml') || '').matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((m) => sansBalises(m[1].replace(/<rPh\b[\s\S]*?<\/rPh>/g, '')));
  // feuilles dans l'ordre du classeur (relations r:id → cible)
  const rels = new Map([...String(parts.get('xl/_rels/workbook.xml.rels') || '').matchAll(/<Relationship\b[^>]*\bId="([^"]+)"[^>]*\bTarget="([^"]+)"/g)].map((m) => [m[1], m[2].replace(/^\/?xl\//, '')]));
  const feuilles = [...wb.matchAll(/<sheet\b[^>]*\bname="([^"]*)"[^>]*\br:id="([^"]+)"/g)].map((m) => ({ nom: entites(m[1]), cible: `xl/${rels.get(m[2]) || ''}` }));
  if (!feuilles.length || feuilles.some((f) => !parts.has(f.cible))) throw new Error('classeur : feuille introuvable');
  const out = [`#date1904=${d1904}`];
  for (const f of feuilles) {
    out.push(`#feuille ${f.nom}`);
    const x = /** @type {string} */ (parts.get(f.cible));
    for (const row of x.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
      const cells = [];
      for (const c of row[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = (/\br="([A-Z]+\d+)"/.exec(c[1]) || [])[1];
        const t = (/\bt="([a-zA-Z]+)"/.exec(c[1]) || [])[1] || 'n';
        const corps = c[2] || '';
        let v = null;
        if (t === 'inlineStr') v = sansBalises((/<is\b[^>]*>([\s\S]*?)<\/is>/.exec(corps) || ['', ''])[1]);
        else {
          const brut = (/<v>([\s\S]*?)<\/v>/.exec(corps) || [])[1];
          if (brut === undefined) continue;
          v = t === 's' ? (ss[Number(brut)] ?? null) : entites(brut);
          if (v === null) throw new Error('classeur : chaîne partagée introuvable');
        }
        if (ref && v !== '') cells.push(`${ref}=${String(v).replace(/[\t\r\n]+/g, ' ')}`);
      }
      if (cells.length) out.push(cells.join('\t'));
    }
  }
  return out.join('\n');
}

/** texte d'un fichier bureautique selon son extension (docx, xlsx, xlsm) @param {Buffer} octets @param {string} ext */
export function texteOffice(octets, ext) {
  const e = String(ext || '').toLowerCase();
  if (e === 'docx') return texteDocx(octets);
  if (e === 'xlsx' || e === 'xlsm') return texteTableur(octets);
  throw new Error('format non lu');
}
