// Conservation des pièces et export complet (06/12/2026, exigences CON1 et CON2 du cahier des charges compta ;
// docs/SPECIFICATIONS-TECHNIQUES-COMPTA.md § 8).
// CON1 : chaque pièce lue par le robot des fiches (api/_pieces.js) reçoit son empreinte SHA-256, sa taille et la date du calcul.
// Le registre des empreintes est gardé dans qg_etat (clé « empreintes:<domaine>:<an>:<part> », pas de changement de structure
// de la base), donc copié chaque nuit par la sauvegarde. Chaque nuit, un échantillon (50 au plus) est retéléchargé et son
// empreinte recalculée : contenu différent = alerte bloquante (robot rouge) ; pièce sans empreinte = empreinte posée.
// CON2 : export complet en CSV (UTF-8, « ; », lisible par un tableur) des écritures (FEC), des fiches des pièces avec leur
// empreinte et des décisions. Fonctions pures : elles ne lisent ni Vercel, ni Supabase, ni Notion ; le script
// scripts/export-compta.mjs les fait tourner sur la sauvegarde de nuit et les FEC, sans aucun de ces services.
import { createHash } from 'node:crypto';

export const ECHANTILLON = 50; // empreintes recalculées par nuit (spécifications techniques § 8)
export const PREFIXE = 'empreintes:';

// ---------- CON1 : empreintes ----------
/** SHA-256 en hexadécimal d'un contenu (Buffer, Uint8Array ou texte) @param {any} contenu */
export function empreinte(contenu) {
  return createHash('sha256').update(contenu).digest('hex');
}

/** Empreinte d'une pièce téléchargée : { sha256, taille, le } @param {any} contenu @param {string} [le] */
export function empreintePiece(contenu, le = new Date().toISOString()) {
  return { sha256: empreinte(contenu), taille: contenu.length, le };
}

export const cleRegistre = (/** @type {string} */ domaine, /** @type {number} */ an, part = 0, parts = 1) => `${PREFIXE}${domaine}:${an}:${part}-${parts}`;

/**
 * Ajoute des empreintes au registre (objet id → { sha256, taille, le, modifie, nom, avant? }). Une empreinte qui change pour
 * la même pièce garde l'ancienne dans « avant » (jamais effacée : on sait ce qui a changé et quand).
 * @param {Record<string, any>} registre @param {{ id: string, nom?: string, modifie?: string|null, sha256: string, taille: number, le: string }[]} nouvelles
 */
export function ajouterEmpreintes(registre, nouvelles) {
  const r = { ...(registre || {}) };
  for (const n of nouvelles || []) {
    if (!n || !n.id || !/^[0-9a-f]{64}$/.test(String(n.sha256))) continue;
    const ancien = r[n.id];
    const ligne = { sha256: n.sha256, taille: n.taille, le: n.le, modifie: n.modifie || null, nom: n.nom || null };
    if (ancien && ancien.sha256 !== n.sha256) r[n.id] = { ...ligne, avant: [...(ancien.avant || []), { sha256: ancien.sha256, le: ancien.le, modifie: ancien.modifie || null }] };
    else r[n.id] = ancien ? { ...ancien, nom: ligne.nom || ancien.nom } : ligne;
  }
  return r;
}

/** Plusieurs registres (un par part de robot) → un seul ; pour une même pièce, l'empreinte la plus récente l'emporte. @param {Record<string, any>[]} registres */
export function fusionRegistres(registres) {
  const out = /** @type {Record<string, any>} */ ({});
  for (const reg of registres || []) for (const [id, e] of Object.entries(reg || {})) if (!out[id] || String(e.le) > String(out[id].le)) out[id] = e;
  return out;
}

/**
 * Échantillon de la nuit : d'abord des pièces sans empreinte (pour combler le registre), puis des pièces à revérifier,
 * celles vérifiées il y a le plus longtemps d'abord (rotation : tout le registre y passe au fil des nuits).
 * @param {{ id: string, nom?: string, modifie?: string|null }[]} fiches pièces suivies (qg_pieces, lisibles)
 * @param {Record<string, any>} registre @param {{ n?: number, verifiees?: Record<string, string> }} [o] verifiees : id → date de la dernière vérification
 */
export function choisirEchantillon(fiches, registre, { n = ECHANTILLON, verifiees = {} } = {}) {
  const sans = fiches.filter((f) => f.id && !registre[f.id]);
  const avec = fiches.filter((f) => f.id && registre[f.id]).sort((a, b) => String(verifiees[a.id] || registre[a.id].le || '').localeCompare(String(verifiees[b.id] || registre[b.id].le || '')) || a.id.localeCompare(b.id));
  // au moins la moitié de l'échantillon revérifie des empreintes connues (le contrôle ne s'arrête jamais pour combler)
  const nAvec = Math.min(avec.length, Math.max(Math.ceil(n / 2), n - sans.length));
  return { aPoser: sans.slice(0, n - nAvec), aVerifier: avec.slice(0, nAvec) };
}

/**
 * Recalcule les empreintes de l'échantillon. telecharger(f) → contenu (Buffer) ; une erreur { statut: 404 } = pièce disparue.
 * → { verifiees, posees, differences (alerte bloquante), disparues, erreurs, registre (mis à jour), ok }
 * @param {{ aPoser: any[], aVerifier: any[] }} echantillon @param {Record<string, any>} registre
 * @param {{ telecharger: (f: any) => Promise<any>, maintenant?: () => string }} o
 */
export async function verifierEchantillon(echantillon, registre, { telecharger, maintenant = () => new Date().toISOString() }) {
  const differences = [], disparues = [], erreurs = [], nouvelles = [];
  let verifiees = 0;
  const un = async (/** @type {any} */ f, /** @type {boolean} */ connue) => {
    let contenu;
    try { contenu = await telecharger(f); } catch (e) {
      if (e && e.reconnect) throw e;
      if (e && e.statut === 404) disparues.push({ id: f.id, nom: f.nom || (registre[f.id] && registre[f.id].nom) || null });
      else erreurs.push({ id: f.id, erreur: String((e && e.message) || e).slice(0, 120) });
      return;
    }
    const e = empreintePiece(contenu, maintenant());
    if (!connue) { nouvelles.push({ id: f.id, nom: f.nom, modifie: f.modifie, ...e }); return; }
    verifiees++;
    const avant = registre[f.id];
    if (avant.sha256 !== e.sha256) {
      differences.push({ id: f.id, nom: f.nom || avant.nom || null, attendu: avant.sha256, trouve: e.sha256, empreinteDu: avant.le, modifieAvant: avant.modifie || null, modifieMaintenant: f.modifie || null });
      nouvelles.push({ id: f.id, nom: f.nom, modifie: f.modifie, ...e });
    }
  };
  const tous = [...echantillon.aVerifier.map((f) => [f, true]), ...echantillon.aPoser.map((f) => [f, false])];
  for (let i = 0; i < tous.length; i += 6) await Promise.all(tous.slice(i, i + 6).map(([f, c]) => un(f, /** @type {boolean} */ (c))));
  return { verifiees, posees: nouvelles.length - differences.length, differences, disparues, erreurs, registre: ajouterEmpreintes(registre, nouvelles), ok: !differences.length };
}

// ---------- CON2 : export CSV ----------
const cellule = (/** @type {any} */ v) => {
  if (v == null) return '';
  const s = typeof v === 'number' ? String(v).replace('.', ',') : String(v);
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
/** Tableau d'objets → CSV (UTF-8 avec BOM pour Excel, « ; », fins de ligne CRLF, nombres à virgule) @param {any[]} lignes @param {string[]} colonnes */
export function enCSV(lignes, colonnes) {
  return '﻿' + [colonnes.join(';'), ...(lignes || []).map((l) => colonnes.map((c) => cellule(l[c])).join(';'))].join('\r\n') + '\r\n';
}

/** Relit un CSV produit par enCSV (guillemets, « ; » et retours à la ligne dans les cellules) → { colonnes, lignes } @param {string} texte */
export function lireCSV(texte) {
  const s = String(texte || '').replace(/^﻿/, ''), rangs = [];
  let rang = [], cel = '', i = 0, guill = false;
  while (i < s.length) {
    const c = s[i];
    if (guill) { if (c === '"' && s[i + 1] === '"') { cel += '"'; i += 2; continue; } if (c === '"') { guill = false; i++; continue; } cel += c; i++; continue; }
    if (c === '"') { guill = true; i++; continue; }
    if (c === ';') { rang.push(cel); cel = ''; i++; continue; }
    if (c === '\r' && s[i + 1] === '\n') i++;
    if (c === '\n' || c === '\r') { rang.push(cel); rangs.push(rang); rang = []; cel = ''; i++; continue; }
    cel += c; i++;
  }
  if (cel !== '' || rang.length) { rang.push(cel); rangs.push(rang); }
  const [colonnes = [], ...corps] = rangs;
  return { colonnes, lignes: corps.map((r) => Object.fromEntries(colonnes.map((k, j) => [k, r[j] ?? '']))) };
}

/**
 * FEC (texte, tabulation, « | » ou « ; ») → CSV des écritures, une ligne par ligne d'écriture, toutes les colonnes du FEC,
 * plus Societe et Annee. → { csv, lignes, debit, credit } (totaux en centimes, pour la relecture)
 * @param {string} texte @param {{ societe: string, an: number }} o
 */
export function ecrituresCSV(texte, { societe, an }) {
  const brut = String(texte || '').replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (!brut.length) return { csv: enCSV([], ['Societe', 'Annee']), lignes: 0, debit: 0, credit: 0 };
  const sep = brut[0].includes('\t') ? '\t' : brut[0].includes('|') ? '|' : ';';
  const en = brut[0].split(sep).map((x) => x.trim());
  let debit = 0, credit = 0;
  const cts = (/** @type {string} */ v) => Math.round(Number(String(v || '0').replace(/\s/g, '').replace(',', '.')) * 100) || 0;
  const lignes = brut.slice(1).map((l) => {
    const c = l.split(sep);
    const o = /** @type {Record<string, any>} */ ({ Societe: societe, Annee: an });
    en.forEach((k, j) => { o[k] = (c[j] ?? '').trim(); });
    debit += cts(o.Debit); credit += cts(o.Credit);
    return o;
  });
  return { csv: enCSV(lignes, ['Societe', 'Annee', ...en]), lignes: lignes.length, debit, credit };
}

export const COLONNES_PIECES = ['id', 'nom', 'dossier', 'modifie', 'bien', 'type_doc', 'periode', 'montant_euros', 'fournisseur', 'confiance', 'source', 'lu_le', 'erreur', 'sha256', 'taille', 'empreinte_le'];
/** Fiches des pièces (qg_pieces) + registre des empreintes → CSV @param {any[]} fiches @param {Record<string, any>} [registre] */
export function piecesCSV(fiches, registre = {}) {
  const lignes = (fiches || []).map((f) => {
    const e = registre[f.id] || {};
    return { ...f, montant_euros: f.montant_centimes == null ? null : f.montant_centimes / 100, sha256: e.sha256 || null, taille: e.taille ?? null, empreinte_le: e.le || null };
  });
  return { csv: enCSV(lignes, COLONNES_PIECES), lignes: lignes.length, avecEmpreinte: lignes.filter((l) => l.sha256).length };
}

/** Décisions de Franck (fichiers de décisions : clé → valeur) → CSV, une ligne par décision @param {{ source: string, decisions: Record<string, any> }[]} paquets */
export function decisionsCSV(paquets) {
  const lignes = [];
  for (const p of paquets || []) for (const [cle, v] of Object.entries(p.decisions || {})) lignes.push({ source: p.source, cle, valeur: typeof v === 'string' ? v : JSON.stringify(v) });
  return { csv: enCSV(lignes, ['source', 'cle', 'valeur']), lignes: lignes.length };
}

/**
 * Export complet → fichiers à écrire (nom → texte) + résumé. Chaque fichier est relu (relireExport) avant d'être rendu :
 * un export qui ne se relit pas à l'identique n'est jamais donné pour bon.
 * @param {{ fec?: { societe: string, an: number, texte: string }[], fiches?: any[], registre?: Record<string, any>, decisions?: { source: string, decisions: Record<string, any> }[], le?: string }} p
 */
export function exportComplet({ fec = [], fiches = [], registre = {}, decisions = [], le = new Date().toISOString() }) {
  const fichiers = /** @type {Record<string, string>} */ ({}), attendu = /** @type {Record<string, any>} */ ({});
  for (const f of fec) {
    const r = ecrituresCSV(f.texte, f);
    const nom = `ecritures-${f.societe}-${f.an}.csv`;
    fichiers[nom] = r.csv; attendu[nom] = { lignes: r.lignes, debit: r.debit, credit: r.credit };
  }
  const p = piecesCSV(fiches, registre);
  fichiers['pieces.csv'] = p.csv; attendu['pieces.csv'] = { lignes: p.lignes };
  const d = decisionsCSV(decisions);
  fichiers['decisions.csv'] = d.csv; attendu['decisions.csv'] = { lignes: d.lignes };
  fichiers['LISEZ-MOI.txt'] = [`Export complet de la comptabilité, fait le ${le}.`,
    'Fichiers CSV en UTF-8, séparés par « ; », à ouvrir avec n’importe quel tableur (Excel, LibreOffice) : aucun service en ligne n’est nécessaire.',
    '- ecritures-<société>-<année>.csv : toutes les lignes d’écriture (colonnes du FEC).',
    '- pieces.csv : chaque pièce (papier) avec sa fiche et son empreinte SHA-256 (sha256sum ou Get-FileHash -Algorithm SHA256 redonnent la même).',
    '- decisions.csv : les décisions de classement prises par Franck.',
    'À garder 10 ans (art. L123-22 du Code de commerce ; 6 ans au sens fiscal, art. L102 B du LPF).', ''].join('\r\n');
  const relu = relireExport(fichiers, attendu);
  return { fichiers, attendu, relu };
}

/** Relit l'export sans aucun service : nombre de lignes et, pour les écritures, totaux débit = crédit. @param {Record<string, string>} fichiers @param {Record<string, any>} attendu */
export function relireExport(fichiers, attendu) {
  const ecarts = [];
  for (const [nom, a] of Object.entries(attendu || {})) {
    if (!(nom in fichiers)) { ecarts.push(`${nom} : absent`); continue; }
    const { lignes } = lireCSV(fichiers[nom]);
    if (lignes.length !== a.lignes) ecarts.push(`${nom} : ${lignes.length} lignes relues au lieu de ${a.lignes}`);
    if ('debit' in a) {
      const cts = (/** @type {string} */ v) => Math.round(Number(String(v || '0').replace(/\s/g, '').replace(',', '.')) * 100) || 0;
      const d = lignes.reduce((s, l) => s + cts(l.Debit), 0), c = lignes.reduce((s, l) => s + cts(l.Credit), 0);
      if (d !== a.debit || c !== a.credit) ecarts.push(`${nom} : totaux relus ${d / 100} / ${c / 100} au lieu de ${a.debit / 100} / ${a.credit / 100}`);
      if (d !== c) ecarts.push(`${nom} : débit ${d / 100} ≠ crédit ${c / 100}`);
    }
  }
  return { ok: !ecarts.length, ecarts };
}
