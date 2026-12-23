// Export complet de TOUTES les tables utiles (07/12/2026, exigence CON2 ; docs/MATRICE-EXIGENCES.md), lisible sans aucun
// service en ligne : un CSV par table (tâches, attentes, questions, dossiers, journal des changements, mails suivis, états,
// pièces, mémoire, discussions), plus les chiffres connus et les décisions notées dans la base, les CSV de la compta
// (api/_conservation.js : écritures du FEC, pièces avec empreinte, décisions des fichiers), le PDF complet et un PDF
// récapitulatif par année et par société (ou LMNP, perso), un LISEZ-MOI qui dit quoi est où.
// Format pour Excel en France : UTF-8 avec BOM, « ; », dates JJ/MM/AAAA (heure de Paris), montants à virgule (colonnes
// *_euros à 2 décimales à côté des *_centimes). Case de plus de 32 000 caractères (limite d'Excel) : texte entier rangé dans
// longs/<table>/<ligne>-<colonne>.txt, la case dit où. Secrets masqués (api/_secret.js), même dans les textes libres.
// Tout est relu avant d'être donné pour bon (relireTout) : aucune ligne perdue, chaque case identique, montants au centime,
// structure de chaque PDF, aucun secret restant. Pur : aucun réseau, aucune variable d'environnement lue.
// Lancé hors ligne par scripts/export-compta.mjs (robot de sauvegarde : artefact GitHub « export-complet-… »).

import { enCSV, lireCSV, montantCSV, dateFR, eurosCSV, ecrituresCSV, debitCredit, exportComplet, relireExport, fusionRegistres, PREFIXE } from './_conservation.js';
import { exportPDF, pdfDepuisLignes, verifierPDF, euros } from './_export_pdf.js';
import { masquerObjet, secretsRestants } from './_secret.js';
import { masquerLigne } from './_reglages_copie.js';
import { PRENOM } from './_config.js';

export const CELLULE_MAX = 32000; // Excel : 32 767 caractères au plus par case
export const TABLES = /** @type {Record<string, string>} */ ({
  qg_taches: 'tâches (ouvertes, faites, supprimées)',
  qg_relances: 'attentes et relances',
  qg_questions: `questions posées à ${PRENOM}`,
  qg_dossiers: 'dossiers',
  qg_historique: 'journal des changements : versions avant / après de chaque modification, qui, quand',
  qg_mails_suivis: 'mails suivis',
  qg_etat: 'petits états (curseurs des robots, décisions « decide: », chiffres connus, registre des empreintes)',
  qg_pieces: 'fiches des pièces (papiers) telles que dans la base',
  qg_memoire: 'mémoire (mails, fichiers, fiches, journal, discussions)',
  qg_discussions: 'discussions avec Claude retenues'
});
const DECISIONS_BASE = /^(decide:|regle|regime|juge:|revue:|rattacher)/;
const sur = (/** @type {string} */ s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9_.-]+/g, '-').slice(0, 60) || 'x';
const enTexte = (/** @type {any} */ v) => (v == null ? null : typeof v === 'object' ? JSON.stringify(v) : v);
const euroDe = (/** @type {string} */ k) => k.replace(/_centimes$/, '_euros');

// 07/12 (relecture) : un texte n'est écrit JJ/MM/AAAA que dans un champ de date (nom de la colonne), jamais un texte libre
export const CHAMP_DATE = /(?:^|_)(?:date|dates|quand|maj|debut|jour|depuis|echeance|cree|modifie|le|at|vu|envoye|recu)(?:_|$)/i;
const enCase = (/** @type {any} */ v, /** @type {string} */ k) => (typeof v === 'string' && CHAMP_DATE.test(k) ? dateFR(v) : v);
/** Texte attendu dans la case relue pour une valeur d'origine (même règle que enCSV). @param {any} v @param {string} [k] colonne */
export function texteAttendu(v, k = '') {
  const t = enCase(enTexte(v), k);
  if (t == null) return '';
  if (typeof t === 'number') return String(t).replace('.', ',');
  if (typeof t === 'boolean') return String(t);
  return String(t);
}
/** Case relue → texte (apostrophe anti-formule retirée, texte long relu dans son fichier). @param {string} c @param {Record<string, any>} fichiers */
export function caseRelue(c, fichiers) {
  const m = /^\[texte long : (longs\/[^\]]+)\]$/.exec(c);
  if (m) return String(fichiers[m[1]] ?? `(fichier ${m[1]} absent)`).replace(/^﻿/, '');
  return /^'+[=+\-@\t\r]/.test(c) ? c.slice(1) : c; // une seule apostrophe retirée (« '=x » d'origine relu « '=x »)
}

/** Une table → { csv, colonnes, lignes, longs, propres } (propres = lignes avec secrets masqués, ce qui est exporté). @param {string} nom @param {any[]} lignes */
export function tableCSV(nom, lignes) {
  const propres = (lignes || []).map((l) => masquerLigne(l));
  const vues = new Set();
  for (const l of propres) for (const k of Object.keys(l || {})) vues.add(k);
  const base = [...['id', 'cle'].filter((k) => vues.has(k)), ...[...vues].filter((k) => k !== 'id' && k !== 'cle')];
  const colonnes = base.flatMap((k) => (/_centimes$/.test(k) && !vues.has(euroDe(k)) ? [k, euroDe(k)] : [k]));
  const longs = /** @type {Record<string, string>} */ ({});
  const sortie = propres.map((l, i) => {
    const o = /** @type {Record<string, any>} */ ({});
    for (const k of base) {
      let v = enCase(enTexte(l[k]), k);
      if (typeof v === 'string' && v.length > CELLULE_MAX) {
        const f = `longs/${sur(nom)}/${i + 1}-${sur(k)}.txt`;
        longs[f] = '﻿' + v; v = `[texte long : ${f}]`;
      }
      o[k] = v;
      if (colonnes.includes(euroDe(k)) && euroDe(k) !== k && l[k] != null && Number.isFinite(Number(l[k]))) o[euroDe(k)] = eurosCSV(Math.round(Number(l[k])));
    }
    return o;
  });
  return { csv: enCSV(sortie, colonnes), colonnes, lignes: sortie.length, longs, propres };
}

/** Relit une table exportée : même nombre de lignes, chaque case identique, *_euros = *_centimes au centime. @param {Record<string, any>} fichiers @param {string} fichier @param {any[]} propres */
export function relireTable(fichiers, fichier, propres) {
  const ecarts = [];
  if (!(fichier in fichiers)) return [`${fichier} : absent`];
  const { lignes } = lireCSV(fichiers[fichier]);
  if (lignes.length !== propres.length) ecarts.push(`${fichier} : ${lignes.length} lignes relues au lieu de ${propres.length}`);
  propres.forEach((p, i) => {
    const r = lignes[i] || {};
    for (const [k, v] of Object.entries(p || {})) {
      if (caseRelue(r[k] ?? '', fichiers) !== texteAttendu(v, k)) ecarts.push(`${fichier} ligne ${i + 2}, colonne ${k} : case différente`);
      if (/_centimes$/.test(k) && v != null && Number.isFinite(Number(v)) && euroDe(k) in r && montantCSV(r[euroDe(k)]) !== Math.round(Number(v))) ecarts.push(`${fichier} ligne ${i + 2} : ${euroDe(k)} faux au centime`);
    }
  });
  return ecarts.slice(0, 50);
}

/** Chiffres connus (qg_etat « chiffres_connus » : { annee2025: [{ cle, libelle, montant, source, date }] }) → lignes. @param {any} valeur */
export function lignesChiffres(valeur) {
  const out = [];
  for (const [k, l] of Object.entries(valeur || {})) {
    if (!/^annee20\d\d$/.test(k) || !Array.isArray(l)) continue;
    for (const c of l) out.push({ annee: Number(k.slice(5)), entite: entiteChiffre(c), cle: c.cle ?? null, libelle: c.libelle ?? null, montant_euros: Number.isFinite(Number(c.montant)) && c.montant != null ? eurosCSV(Math.round(Number(c.montant) * 100)) : null, source: c.source ?? null, date: c.date ?? null, relu: c.relu ?? null, _centimes: Number.isFinite(Number(c.montant)) && c.montant != null ? Math.round(Number(c.montant) * 100) : null });
  }
  return out;
}

// 07/12 (relecture) : un chiffre LMNP va dans le récapitulatif lmnp (champ domaine/societe s'il existe, sinon ses mots)
const MOTS_LMNP = /lmnp|meubl|loueur|\b5n[a-z]\b|\bbic\b|amortissement|loyers?\b|location|2031|2033/i;
/** @param {any} c */
export function entiteChiffre(c) {
  const d = String((c && (c.domaine || c.societe || c.entite)) || '').toLowerCase();
  if (d) return sur(d).toLowerCase();
  return MOTS_LMNP.test([c && c.cle, c && c.libelle, c && c.source].filter(Boolean).join(' ')) ? 'lmnp' : 'perso';
}

/** Entité d'une pièce : LMNP si rattachée à un bien, sinon la racine OneDrive (racines : entité → chemin) qui la contient. @param {any} p @param {Record<string, string>} racines */
export function entiteDe(p, racines = {}) {
  if (p && p.bien) return 'lmnp';
  const d = String((p && p.dossier) || '');
  const trouve = Object.entries(racines).filter(([, c]) => c && (d === c || d.startsWith(c + '/'))).sort((a, b) => b[1].length - a[1].length)[0];
  return trouve ? sur(trouve[0]).toLowerCase() : 'autres';
}
/** Racines OneDrive (bloc « chemins » de config/gestion.json) → entité → chemin. @param {Record<string, string>} c */
export const racinesDe = (c = {}) => ({ lmnp: c.LMNP, fci: c.FCI, chelsy: c.CI, sci: c.SCI, perso: c.PERSO, pro: c.PRO });
const anDe = (/** @type {any} */ p) => (/^(20\d\d)/.exec(String(p.periode || '')) || /^(20\d\d)/.exec(String(p.modifie || '')) || [, 'sans-annee'])[1];

/**
 * PDF récapitulatif par année et par entité (société, LMNP, perso) : écritures du FEC (totaux et solde par compte), pièces
 * (nombre, empreintes, total par type, liste), chiffres connus. → { fichiers: nom → Buffer, resume }
 * @param {{ fec?: { societe: string, an: number, texte: string }[], fiches?: any[], registre?: Record<string, any>, chiffres?: any[], racines?: Record<string, string>, manques?: string[], le?: string }} d
 */
export function recapitulatifs({ fec = [], fiches = [], registre = {}, chiffres = [], racines = {}, manques = [], le = new Date().toISOString() }) {
  const groupes = new Map();
  const g = (/** @type {any} */ an, /** @type {string} */ entite) => {
    const k = `${an}|${entite}`;
    if (!groupes.has(k)) groupes.set(k, { an: String(an), entite, fec: [], pieces: [], chiffres: [] });
    return groupes.get(k);
  };
  for (const f of fec) g(f.an, sur(f.societe).toLowerCase()).fec.push(f);
  for (const p of fiches) g(anDe(p), entiteDe(p, racines)).pieces.push(p);
  for (const c of chiffres) g(c.annee, c.entite || 'perso').chiffres.push(c);
  const fichiers = /** @type {Record<string, Buffer>} */ ({}), resume = [];
  for (const x of [...groupes.values()].sort((a, b) => (a.an + a.entite).localeCompare(b.an + b.entite))) {
    const l = [`RÉCAPITULATIF ${x.an} : ${x.entite.toUpperCase()} (Mon QG)`, `Fait le ${dateFR(le)}. Lisible sans aucun service en ligne. Détail ligne par ligne : fichiers CSV de l’export.`, ''];
    if (manques.length) l.push('Manques (rien n’est inventé à leur place) :', ...manques.map((m) => `  - ${m}`), '');
    let nEcr = 0;
    for (const f of x.fec) {
      const r = ecrituresCSV(f.texte, f), lignes = lireCSV(r.csv).lignes, comptes = new Map();
      nEcr += lignes.length;
      for (const e of lignes) {
        const dc = debitCredit(e), c = comptes.get(e.CompteNum) || { lib: e.CompteLib || '', d: 0, c: 0 };
        c.d += dc.debit || 0; c.c += dc.credit || 0; comptes.set(e.CompteNum, c);
      }
      l.push(`Écritures (FEC ${f.societe} ${f.an}) : ${lignes.length} lignes ; débit ${euros(r.debit)} €, crédit ${euros(r.credit)} €${r.debit === r.credit ? ' (équilibré)' : ' (DÉSÉQUILIBRÉ)'}`,
        `  ${'Compte'.padEnd(10)} ${'Libellé'.padEnd(36)} ${'Débit'.padStart(14)} ${'Crédit'.padStart(14)} ${'Solde'.padStart(14)}`,
        ...[...comptes.entries()].sort((a, b) => String(a[0]).localeCompare(String(b[0]))).map(([n, c]) => `  ${String(n).slice(0, 10).padEnd(10)} ${String(c.lib).slice(0, 36).padEnd(36)} ${euros(c.d).padStart(14)} ${euros(c.c).padStart(14)} ${euros(c.d - c.c).padStart(14)}`), '');
    }
    const total = x.pieces.reduce((s, /** @type {any} */ p) => s + (Number(p.montant_centimes) || 0), 0), avecEmp = x.pieces.filter((/** @type {any} */ p) => registre[p.id] && registre[p.id].sha256).length;
    if (x.pieces.length) {
      const types = new Map();
      for (const p of x.pieces) { const t = types.get(p.type_doc || 'type non reconnu') || { n: 0, c: 0 }; t.n++; t.c += Number(p.montant_centimes) || 0; types.set(p.type_doc || 'type non reconnu', t); }
      l.push(`Pièces : ${x.pieces.length} (${avecEmp} avec empreinte SHA-256, ${x.pieces.length - avecEmp} sans) ; total des montants lus ${euros(total)} €`,
        ...[...types.entries()].sort().map(([t, v]) => `  ${String(t).padEnd(40)} ${String(v.n).padStart(5)} pièce(s) ${euros(v.c).padStart(14)} €`), '',
        ...x.pieces.map((/** @type {any} */ p) => `  ${String(p.periode || '').padEnd(7)} ${p.montant_centimes == null ? ''.padStart(13) : (euros(p.montant_centimes) + ' €').padStart(13)}  ${p.nom || p.id}${registre[p.id] && registre[p.id].sha256 ? '' : ' (sans empreinte)'}`), '');
    }
    if (x.chiffres.length) l.push(`Chiffres connus ${x.an} : ${x.chiffres.length}`, ...x.chiffres.map((/** @type {any} */ c) => `  ${String(c.libelle || c.cle).slice(0, 50).padEnd(50)} ${String(c.montant_euros ?? '').padStart(14)} €  ${c.source || ''} ${c.date ? dateFR(c.date) : ''}`), '');
    const nom = `recapitulatifs/recap-${x.an}-${x.entite}.pdf`;
    fichiers[nom] = pdfDepuisLignes(l);
    resume.push({ fichier: nom, an: x.an, entite: x.entite, ecritures: nEcr, pieces: x.pieces.length, total_pieces_centimes: total, chiffres: x.chiffres.length });
  }
  return { fichiers, resume };
}

/**
 * Export complet → { fichiers (nom → texte ou Buffer), relu: { ok, ecarts }, pourRelire, resume }.
 * @param {{ tables?: Record<string, any[]>, fec?: { societe: string, an: number, texte: string }[], decisions?: { source: string, decisions: Record<string, any> }[], racines?: Record<string, string>, manques?: string[], version?: string, le?: string }} d
 */
export function exportTout({ tables = {}, fec = [], decisions = [], racines = {}, manques = [], version = 'inconnue', le = new Date().toISOString() }) {
  const etat = tables.qg_etat || [];
  const registre = fusionRegistres(etat.filter((l) => String(l.cle || '').startsWith(PREFIXE)).map((l) => l.valeur));
  const fiches = (tables.qg_pieces || []).map((l) => masquerObjet(l)), decs = decisions.map((p) => masquerObjet(p));
  const compta = exportComplet({ fec, fiches, registre, decisions: decs, le });
  const fichiers = /** @type {Record<string, any>} */ ({}), propres = /** @type {Record<string, any[]>} */ ({}), lignes = /** @type {Record<string, number>} */ ({});
  for (const [n, t] of Object.entries(compta.fichiers)) if (n !== 'LISEZ-MOI.txt') { fichiers[`compta/${n}`] = t; lignes[`compta/${n}`] = compta.attendu[n].lignes; }
  for (const [nom, l] of Object.entries(tables)) {
    const t = tableCSV(nom, l);
    fichiers[`tables/${nom}.csv`] = t.csv; Object.assign(fichiers, t.longs); propres[`tables/${nom}.csv`] = t.propres; lignes[`tables/${nom}.csv`] = t.lignes;
  }
  const chiffres = lignesChiffres((etat.find((l) => l.cle === 'chiffres_connus') || {}).valeur);
  const ch = tableCSV('chiffres-connus', chiffres.map(({ _centimes, ...c }) => c));
  fichiers['chiffres-connus.csv'] = ch.csv; propres['chiffres-connus.csv'] = ch.propres; lignes['chiffres-connus.csv'] = ch.lignes;
  const db = tableCSV('decisions-base', etat.filter((l) => DECISIONS_BASE.test(String(l.cle || ''))).map((l) => ({ cle: l.cle, valeur: l.valeur, maj: l.maj ?? null })));
  fichiers['decisions-base.csv'] = db.csv; Object.assign(fichiers, db.longs); propres['decisions-base.csv'] = db.propres; lignes['decisions-base.csv'] = db.lignes;
  const pdf = exportPDF({ fec, fiches, registre, decisions: decs, manques, le });
  fichiers['export-compta.pdf'] = pdf.pdf;
  const rec = recapitulatifs({ fec, fiches, registre, chiffres, racines, manques, le });
  Object.assign(fichiers, rec.fichiers);
  const pourRelire = { compta: compta.attendu, propres, chiffres }; // pour relire aussi les fichiers une fois écrits sur le disque
  // 07/12 (2e relecture) : relecture d'abord, pour écrire dans le LISEZ-MOI les longues chaînes signalées (sans bloquer)
  const relu = relireTout(fichiers, pourRelire);
  fichiers['LISEZ-MOI.txt'] = lisezMoi({ fichiers, lignes, rec: rec.resume, manques, version, le, signalements: relu.signalements });
  const lm = secretsRestants(fichiers['LISEZ-MOI.txt']);
  if (lm.bloquants.length) { relu.ok = false; relu.ecarts.push(`LISEZ-MOI.txt : secret trouvé (${lm.bloquants.join(', ')})`); }
  return { fichiers, relu, pourRelire, resume: { lignes, recapitulatifs: rec.resume, pdf: pdf.resume, signalements: relu.signalements } };
}

function lisezMoi({ fichiers, lignes, rec, manques, version, le, signalements = /** @type {string[]} */ ([]) }) {
  const l = ['﻿EXPORT COMPLET DE MON QG : LISEZ-MOI', '', `Fait le ${dateFR(le)} (heure de Paris), version du logiciel ${version}.`,
    'Tout se lit sans internet et sans aucun service en ligne : un tableur (Excel, LibreOffice) pour les .csv, un lecteur PDF pour les .pdf, un bloc-notes pour les .txt.',
    'Format des CSV : UTF-8 avec BOM, colonnes séparées par « ; », dates JJ/MM/AAAA (heure de Paris), montants avec une virgule (colonnes *_euros : 2 chiffres après la virgule).',
    'Une case qui commence par une apostrophe (\'=…, \'+…) est du texte : l’apostrophe empêche le tableur d’en faire une formule.',
    `Une case « [texte long : longs/…] » : le texte dépassait la limite d’Excel (${CELLULE_MAX} caractères) ; il est entier dans ce fichier .txt.`,
    'Les secrets (codes, jetons, clés, numéros de carte) sont remplacés par « •••• » ; un champ secret par son nom entier par « [retiré] ».',
    'Les IBAN sont gardés tels quels : ce n’est pas un secret (il figure sur tout RIB) ; règle unique de api/_secret.js.',
    'À garder 10 ans (art. L123-22 du Code de commerce ; 6 ans au sens fiscal, art. L102 B du LPF).', '', 'QUOI EST OÙ', ''];
  const n = (/** @type {string} */ f) => (f in lignes ? ` (${lignes[f]} lignes)` : '');
  l.push('compta/ : la comptabilité');
  for (const f of Object.keys(fichiers).filter((x) => x.startsWith('compta/')).sort()) l.push(`  ${f}${n(f)} : ${f.includes('ecritures-') ? 'toutes les lignes d’écriture du FEC (une société, une année)' : f.endsWith('pieces.csv') ? 'chaque pièce avec sa fiche et son empreinte SHA-256 (sha256sum ou Get-FileHash -Algorithm SHA256 redonnent la même)' : `décisions de classement prises par ${PRENOM} (fichiers de décisions)`}`);
  l.push('tables/ : une copie lisible de chaque table de la base');
  for (const f of Object.keys(fichiers).filter((x) => /^tables\//.test(x)).sort()) l.push(`  ${f}${n(f)} : ${TABLES[f.slice(7, -4)] || 'table'}`);
  l.push(`chiffres-connus.csv${n('chiffres-connus.csv')} : chiffres notés (année, libellé, montant, source, date)`,
    `decisions-base.csv${n('decisions-base.csv')} : décisions notées dans la base (decide:, règles, régime, revues)`,
    'export-compta.pdf : écritures, pièces avec empreinte et décisions, à lire ou imprimer');
  l.push('recapitulatifs/ : un PDF par année et par société (ou lmnp, perso, autres)');
  for (const r of rec) l.push(`  ${r.fichier} : ${r.ecritures} lignes d’écriture, ${r.pieces} pièces (${euros(r.total_pieces_centimes)} €), ${r.chiffres} chiffres connus`);
  if (Object.keys(fichiers).some((x) => x.startsWith('longs/'))) l.push('longs/ : textes trop longs pour une case d’Excel (voir plus haut)');
  if (manques.length) l.push('', 'MANQUES (rien n’est inventé à leur place)', ...manques.map((m) => `  - ${m}`));
  l.push('', `LONGUES CHAÎNES À VÉRIFIER (rien n’est bloqué ; regarder si ce sont des clés) - nombre ${signalements.length}${signalements.length >= 200 ? ' ou plus' : ''}`, ...signalements.slice(0, 50).map((x) => `  - ${x}`));
  return l.join('\r\n') + '\r\n';
}

/**
 * Relecture de tout l'export, sans aucun service : lignes et cases de chaque table, compta (lignes, débit = crédit), chiffres
 * connus au centime, structure de chaque PDF, aucun secret dans aucun fichier. @param {Record<string, any>} fichiers @param {{ compta: Record<string, any>, propres: Record<string, any[]>, chiffres: any[] }} a
 */
export function relireTout(fichiers, { compta, propres, chiffres }) {
  fichiers = Object.fromEntries(Object.entries(fichiers).filter(([f]) => f !== 'LISEZ-MOI.txt')); // le LISEZ-MOI est relu à part (exportTout)
  const ecarts = [];
  const c = relireExport(Object.fromEntries(Object.keys(compta).map((n) => [n, fichiers[`compta/${n}`]]).filter(([, t]) => t != null)), compta);
  ecarts.push(...c.ecarts.map((/** @type {string} */ e) => `compta/${e}`));
  for (const [f, p] of Object.entries(propres)) ecarts.push(...relireTable(fichiers, f, p));
  const rel = lireCSV(fichiers['chiffres-connus.csv'] || '').lignes;
  chiffres.forEach((x, i) => { if (x._centimes != null && montantCSV((rel[i] || {}).montant_euros) !== x._centimes) ecarts.push(`chiffres-connus.csv ligne ${i + 2} : montant faux au centime`); });
  // secrets : chaque case d'un CSV (et chaque texte d'une case JSON), chaque .txt entier, chaque PDF par les formes de jeton ;
  // règles de api/_secret.js = bloquant ; recherche large (longues chaînes) = signalement, sans bloquer
  const signalements = [];
  const voir = (/** @type {string} */ f, /** @type {string} */ t, o = {}) => {
    const r = secretsRestants(t, o);
    if (r.bloquants.length) ecarts.push(`${f} : secret trouvé (${r.bloquants.join(', ')})`);
    signalements.push(...r.signalements.map((x) => `${f} : longue chaîne à vérifier (${x.slice(0, 4)}…, ${x.length} signes)`));
  };
  for (const [f, t] of Object.entries(fichiers)) {
    if (f.endsWith('.pdf')) { const v = verifierPDF(t); if (!v.ok) ecarts.push(...v.ecarts.map((e) => `${f} : ${e}`)); voir(f, Buffer.isBuffer(t) ? t.toString('latin1') : String(t), { formes: true }); continue; }
    // 08/12 (n° 14, export du 08/12 refusé : « longs/qg_discussions/127-echanges.txt : secret trouvé », journal du robot ; la
    // ligne 127 n'a pas été lue) : une case trop longue rangée dans longs/ est relue avec la MÊME règle que dans son CSV (texte
    // JSON : chaque texte à part, comme masquerObjet l'a masqué). Lue en un seul texte, une liste d'échanges masquée champ par
    // champ ressortait en « secret » (cause supposée, reproduite sur un exemple : « mot de passe :\n•••• » écrit en JSON sur une ligne).
    const enCases = (/** @type {string[]} */ cases) => {
      const textes = [];
      for (const c of cases) {
        let j = null;
        if (/^[[{]/.test(c)) try { j = JSON.parse(c); } catch { j = null; }
        if (j && typeof j === 'object') { (function tous(/** @type {any} */ x, p = 0) { if (typeof x === 'string') textes.push(x); else if (x && typeof x === 'object' && p < 12) for (const [k, y] of Object.entries(x)) { textes.push(k); tous(y, p + 1); } })(j); } else textes.push(c);
      }
      return textes;
    };
    if (f.startsWith('longs/') && f.endsWith('.txt')) { for (const x of enCases([String(t).replace(/^\uFEFF/, '')])) voir(f, x); continue; }
    if (!f.endsWith('.csv')) { voir(f, String(t)); continue; }
    const textes = enCases(lireCSV(String(t)).lignes.flatMap((l) => Object.values(l)));
    for (const x of textes) voir(f, x);
  }
  return { ok: !ecarts.length, ecarts, signalements: [...new Set(signalements)].slice(0, 200) };
}
