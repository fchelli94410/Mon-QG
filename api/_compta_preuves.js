// D401 (17/12/2026, demande de Franck du 17/12 : « trouve des solutions pour qu'on puisse faire le point sur mes chiffres ») : tableau des
// preuves de la trésorerie de la location meublée, un classeur Excel (.xlsx écrit sans librairie) : une feuille « Synthèse » (un bloc par
// bien : la somme lue et son état, « sûr » seulement si tout est prouvé, sinon « INCOMPLET » et ce qui manque), puis une feuille par bien
// avec CHAQUE ligne : composante, date, libellé, montant, pièce, paiement lu sur la banque, source, statut (compté, hors trésorerie et
// pourquoi, mouvement de banque hors des totaux D400). Rien n'est recalculé : tout vient de la sortie de api/_compta_cashflow.js (la même
// que l'écran /compta et l'outil chiffres_compta, une seule source). Pur.
import { zipStocke } from './_sites.js';

const xml = (/** @type {any} */ t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] || c)).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ''); // eslint-disable-line no-control-regex
const col = (/** @type {number} */ i) => { let s = '', n = i + 1; while (n) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };
const nomFeuille = (/** @type {string} */ t, /** @type {Set<string>} */ pris) => { let b = String(t || 'Feuille').replace(/[\\/?*[\]:]/g, ' ').slice(0, 31).trim() || 'Feuille', n = 2, x = b; while (pris.has(x)) x = `${b.slice(0, 28)} ${n++}`; pris.add(x); return x; };

/**
 * Classeur .xlsx minimal (texte en ligne, nombres, 1re ligne en gras, largeurs de colonnes).
 * @param {{ nom: string, lignes: any[][], largeurs?: number[] }[]} feuilles @returns {Buffer}
 */
export function xlsxSimple(feuilles) {
  const pris = new Set(), F = feuilles.map((f) => ({ ...f, nom: nomFeuille(f.nom, pris) }));
  const cellule = (/** @type {any} */ v, /** @type {string} */ ref, /** @type {boolean} */ gras) => (typeof v === 'number' && isFinite(v) ? `<c r="${ref}"${gras ? ' s="1"' : ''}><v>${v}</v></c>` : v == null || v === '' ? '' : `<c r="${ref}" t="inlineStr"${gras ? ' s="1"' : ''}><is><t xml:space="preserve">${xml(v)}</t></is></c>`);
  const feuille = (/** @type {any} */ f) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${f.largeurs ? `<cols>${f.largeurs.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : ''}<sheetData>${f.lignes.map((l, r) => `<row r="${r + 1}">${l.map((v, c) => cellule(v, `${col(c)}${r + 1}`, r === 0)).join('')}</row>`).join('')}</sheetData></worksheet>`;
  const B = (/** @type {string} */ s) => Buffer.from(s, 'utf8');
  return zipStocke([
    { nom: '[Content_Types].xml', donnees: B(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${F.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`) },
    { nom: '_rels/.rels', donnees: B('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>') },
    { nom: 'xl/workbook.xml', donnees: B(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${F.map((f, i) => `<sheet name="${xml(f.nom)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`) },
    { nom: 'xl/_rels/workbook.xml.rels', donnees: B(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${F.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${F.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`) },
    { nom: 'xl/styles.xml', donnees: B('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>') },
    ...F.map((f, i) => ({ nom: `xl/worksheets/sheet${i + 1}.xml`, donnees: B(feuille(f)) }))
  ]);
}

const eur = (/** @type {any} */ c) => (typeof c === 'number' && isFinite(c) ? Math.round(c) / 100 : null);
const COMPOSANTE = /** @type {Record<string, string>} */ ({ loyers: 'Loyer', depenses: 'Dépense', pret: 'Prêt', impots: 'Impôt' });
const pourquoiHors = (/** @type {any} */ x) => (x.sansCredit ? 'hors trésorerie : versement pas encore lu' : x.sansArgent ? 'hors trésorerie : écriture sans argent' : x.bloc ? 'hors trésorerie : total en bloc à découper' : x.nonPaye ? 'hors trésorerie : pas payée' : x.sansDebit ? 'hors trésorerie : aucun débit lu' : x.sansPiece ? 'hors trésorerie : pièce manquante' : x.dejaCompte ? 'déjà compté' : 'hors trésorerie');

/**
 * Feuilles du tableau des preuves, depuis l'état /compta de la location meublée (sortie de photo : an, cashflow).
 * @param {any} etat @returns {{ nom: string, lignes: any[][], largeurs?: number[] }[]}
 */
export function feuillesPreuves(etat) {
  const cf = (etat && etat.cashflow) || null, an = (etat && etat.an) || (cf && cf.an) || '';
  if (!cf || !Array.isArray(cf.biens)) return [{ nom: 'Synthèse', lignes: [['Tableau des preuves'], [`Trésorerie ${an} non lue : ${(etat && (etat.cashflowErreur || etat.biensErreur)) || 'source absente'}`]] }];
  const hb = (cf.banqueNonReliee && cf.banqueNonReliee.lignes) || [];
  const synth = [['Bien', 'Loyers (somme lue)', 'Dépenses (somme lue)', 'Prêt (somme lue)', 'Impôts (somme lue)', 'Reste', 'État', 'Ce qui manque']];
  // « sûr » : bien complet ET aucune ligne en attente de preuve (loyer sans versement lu, dépense sans débit ou sans pièce, bloc à
  // découper) ET aucun mouvement de banque hors des totaux (D400) ; écriture sans argent et facture pas payée : hors trésorerie à bon droit
  const attente = (/** @type {any} */ b) => (b.horsTresorerie || []).filter((/** @type {any} */ x) => x.sansCredit || x.sansDebit || x.sansPiece || x.bloc);
  const surBien = (/** @type {any} */ b) => !!b.complet && !attente(b).length && !hb.some((/** @type {any} */ y) => y.bien === b.nom);
  for (const b0 of [...cf.biens, { nom: 'TOTAL', ...cf.total, alertes: cf.alertes, _tous: true }]) {
    let b = b0;
    const sur = b._tous ? !!cf.total.complet && cf.biens.every(surBien) && !hb.length : surBien(b);
    if (!sur && !b._tous && attente(b).length) b = { ...b, alertes: [...(b.alertes || []), { texte: `${attente(b).length} ligne(s) du registre en attente de preuve (voir la feuille du bien)` }] };
    synth.push([b.nom, eur(b.loyers), eur(b.depenses), eur(b.pret), eur(b.impots), sur ? eur(b.reste) : 'incomplet', sur ? 'sûr : tout est prouvé (pièce + banque)' : 'INCOMPLET : chiffre pas sûr', (b.alertes || []).map((/** @type {any} */ a) => a.texte).join(' ; ')]);
  }
  synth.push([], [`Trésorerie ${an}, de janvier à la fin du mois ${cf.dernierMoisClos} : argent réellement passé sur les relevés (loyers encaissés − dépenses payées − mensualités − impôts).`], ['Une somme « INCOMPLET » est ce qui est lu à ce jour, pas un chiffre sûr : la feuille de chaque bien dit ligne par ligne ce qui est prouvé et ce qui manque.'], [`Écrit par l’appli le ${new Date().toISOString().slice(0, 10)} (D401) ; même source que l’écran /compta.`]);
  const tete = ['Composante', 'Mois', 'Date', 'Libellé', 'Montant (€)', 'Pièce', 'Paiement lu (banque ou relevé de versement)', 'Source', 'Statut'];
  const L = [14, 7, 12, 60, 12, 45, 60, 40, 40], parBien = cf.biens.map((/** @type {any} */ b) => {
    const lignes = [tete];
    for (const x of b.detail || []) lignes.push([COMPOSANTE[x.k] || x.k, x.m || 'année', x.date, x.libelle, eur(x.k === 'loyers' ? x.montant : -x.montant), x.piece || (/pièce|relevé/.test(String(x.source)) ? x.source : ''), x.paiement || (x.k === 'pret' ? 'relevé de banque (échéance lue)' : /crédit|banque/.test(String(x.source)) ? x.source : ''), x.source, 'compté']);
    for (const x of b.horsTresorerie || []) lignes.push([/Recettes/.test(String(x.source)) ? 'Loyer' : 'Dépense', '', x.date, x.libelle, eur(-x.montant), '', '', x.source, pourquoiHors(x)]);
    for (const x of hb.filter((/** @type {any} */ y) => y.bien === b.nom)) lignes.push([x.sens === 'credit' ? 'Crédit banque' : 'Débit banque', x.mois, x.date, x.libelle, eur(x.sens === 'credit' ? x.montant : -x.montant), '', `${x.compte} (${x.pourquoi})`, 'relevé de banque', 'HORS DES TOTAUX : à saisir au registre ou à écarter avec sa raison']);
    return { nom: b.nom, lignes: [lignes[0], ...lignes.slice(1).sort((p, q) => String(p[2]).localeCompare(String(q[2])))], largeurs: L };
  });
  const sansBien = hb.filter((/** @type {any} */ y) => !y.bien), cr = (cf.banqueNonReliee && cf.banqueNonReliee.creditsObserves) || [];
  const autres = [['Sens', 'Date', 'Compte', 'Libellé', 'Montant (€)', 'Pourquoi attendu', 'Bien', 'Statut'],
    ...sansBien.map((/** @type {any} */ x) => ['Débit', x.date, x.compte, x.libelle, eur(-x.montant), x.pourquoi, 'bien non dit', 'HORS DES TOTAUX']),
    ...cr.map((/** @type {any} */ x) => ['Crédit', x.date, x.compte, x.libelle, eur(x.montant), x.pourquoi, x.bien || 'bien non dit', 'à relier (observé)']),
    ...((cf.banqueNonReliee && cf.banqueNonReliee.expliques) || []).map((/** @type {any} */ x) => ['Débit', x.date, x.compte, x.libelle, eur(-x.montant), x.raison, '', 'expliqué, hors des totaux (D403)'])];
  return [{ nom: 'Synthèse', lignes: synth, largeurs: [16, 16, 16, 16, 16, 14, 34, 90] }, ...parBien, { nom: 'Banque sans bien', lignes: autres, largeurs: [8, 12, 18, 60, 12, 40, 14, 22] }];
}

/** D402 : le tableau est rangé par le serveur dans OneDrive, à côté du registre de l'année (remplacé à chaque passage : c'est un état
 * produit par l'appli, jamais une pièce). Chemin lu de registreChemin (config), aucun nom de dossier en dur.
 * @param {string} registre chemin OneDrive du registre de l'année @param {number|string} an */
export const cheminPreuves = (registre, an) => `${String(registre).split('/').slice(0, -1).join('/')}/LMNP ${an} - Tableau des preuves.xlsx`;

/** @param {string} at jeton OneDrive (écriture) @param {string} chemin @param {Buffer} contenu @param {(u: string, o: any) => Promise<any>} [f] */
export async function rangerPreuves(at, chemin, contenu, f = fetch) {
  const J = await import('./_jsonsur.js');
  const r = await f(`https://graph.microsoft.com/v1.0${J.cheminApi(chemin)}:/content`, { method: 'PUT', headers: { Authorization: 'Bearer ' + at }, body: contenu });
  if (!r.ok) throw new Error(`OneDrive a refusé le tableau des preuves (${r.status})`);
  return { ok: true, chemin, octets: contenu.length };
}
