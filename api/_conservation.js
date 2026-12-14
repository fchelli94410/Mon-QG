// Conservation des pièces et export complet (06/12/2026, exigences CON1 et CON2 du cahier des charges compta ;
// docs/SPECIFICATIONS-TECHNIQUES-COMPTA.md § 8).
// CON1 : chaque pièce lue par le robot des fiches (api/_pieces.js) reçoit son empreinte SHA-256, sa taille et la date du calcul.
// Le registre des empreintes est gardé dans qg_etat (clé « empreintes:<domaine>:<an>:<part> », pas de changement de structure
// de la base), donc copié chaque nuit par la sauvegarde. Chaque nuit, 25 pièces sont retéléchargées et leur empreinte
// recalculée : contenu différent = alerte bloquante (robot rouge) ; puis toutes les pièces sans empreinte reçoivent la leur
// dans le budget de temps (14/12, point 30).
// CON2 : export complet en CSV (UTF-8, « ; », lisible par un tableur) des écritures (FEC), des fiches des pièces avec leur
// empreinte et des décisions. Fonctions pures : elles ne lisent ni Vercel, ni Supabase, ni Notion ; le script
// scripts/export-compta.mjs les fait tourner sur la sauvegarde de nuit et les FEC, sans aucun de ces services.
import { createHash } from 'node:crypto';
import { PRENOM } from './_config.js';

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
 * Échantillon de la nuit : des pièces à revérifier (traitées en premier), celles vérifiées il y a le plus longtemps d'abord,
 * puis toutes les pièces sans empreinte (pour combler le registre) (rotation : tout le registre y passe au fil des nuits).
 * @param {{ id: string, nom?: string, modifie?: string|null }[]} fiches pièces suivies (qg_pieces, lisibles)
 * @param {Record<string, any>} registre @param {{ n?: number, verifiees?: Record<string, string> }} [o] verifiees : id → date de la dernière vérification
 */
export function choisirEchantillon(fiches, registre, { n = ECHANTILLON, verifiees = {} } = {}) {
  const sans = fiches.filter((f) => f.id && !registre[f.id]);
  const avec = fiches.filter((f) => f.id && registre[f.id]).sort((a, b) => String(verifiees[a.id] || registre[a.id].le || '').localeCompare(String(verifiees[b.id] || registre[b.id].le || '')) || a.id.localeCompare(b.id));
  // au moins la moitié de l'échantillon revérifie des empreintes connues (le contrôle ne s'arrête jamais pour combler)
  const nAvec = Math.min(avec.length, Math.max(Math.ceil(n / 2), n - sans.length));
  // 14/12 (point 30) : TOUTES les pièces sans empreinte sont posées, après les vérifications, tant que le budget de temps le
  // permet (avant : 25 par nuit au plus) ; le reste passe la nuit suivante (« restantes »)
  return { aPoser: sans, aVerifier: avec.slice(0, nAvec) };
}

export const TAILLE_MAX = 15e6; // comme le robot de lecture (api/_pieces.js)
// 14/12 (point 30) : l'empreinte se calcule au fil du téléchargement (api/_pieces.js empreinteParId, rien n'est gardé en mémoire) :
// une pièce de plus de 15 Mo (acte notarié scanné…) a aussi son empreinte ; au-delà de 60 Mo seulement (la fonction du serveur est coupée à 60 s), « non vérifiable »
export const TAILLE_MAX_EMPREINTE = 60e6;
export const BUDGET_MS = 40000; // contrôle de nuit borné (la fonction du serveur est coupée à 60 s)

/**
 * Recalcule les empreintes de l'échantillon, 6 pièces à la fois, tant qu'il reste du temps (budgetMs).
 * telecharger(f) → { contenu, modifie } ou { sha256, taille, modifie } ; erreur { statut: 404 } = pièce disparue ; { tropGros: true } = trop grosse.
 * Contenu changé :
 * - avec une nouvelle date de modification OneDrive = « modifiée » (visible, information) ;
 * - même date (ou date inconnue) = « altération » (alerte bloquante).
 * Rouge (ok: false) : une altération, une pièce disparue, ou aucune pièce vérifiée alors qu'il y en avait à vérifier.
 * apresLot({ verifiees, nouvelles }) : appelé après chaque lot (les vérifications sont gardées au fur et à mesure).
 * @param {{ aPoser: any[], aVerifier: any[] }} echantillon @param {Record<string, any>} registre
 * @param {{ telecharger: (f: any) => Promise<{ contenu?: any, sha256?: string, taille?: number, modifie?: string|null }>, maintenant?: () => string, budgetMs?: number, horloge?: () => number, apresLot?: (l: { verifiees: string[], nouvelles: any[] }) => Promise<any> }} o
 */
export async function verifierEchantillon(echantillon, registre, { telecharger, maintenant = () => new Date().toISOString(), budgetMs = BUDGET_MS, horloge = Date.now, apresLot = async () => {} }) {
  const alterations = [], modifiees = [], disparues = [], tropGros = [], erreurs = [], toutes = [];
  let verifiees = 0, posees = 0, restantes = 0;
  const debut = horloge();
  const un = async (/** @type {any} */ f, /** @type {boolean} */ connue, /** @type {any[]} */ nouvelles, /** @type {string[]} */ faites) => {
    const avant = registre[f.id];
    if (avant && Number(avant.taille) > TAILLE_MAX_EMPREINTE) { tropGros.push({ id: f.id, nom: f.nom || avant.nom || null, detail: 'non vérifiable : trop gros' }); return; }
    let lu;
    try { lu = await telecharger(f); } catch (e) {
      if (e && e.reconnect) throw e;
      if (e && e.tropGros) tropGros.push({ id: f.id, nom: f.nom || null, detail: 'non vérifiable : trop gros' });
      else if (e && e.statut === 404) disparues.push({ id: f.id, nom: f.nom || (avant && avant.nom) || null });
      else erreurs.push({ id: f.id, erreur: String((e && e.message) || e).slice(0, 120) });
      return;
    }
    const modifie = lu.modifie || f.modifie || null;
    // empreinte déjà calculée au fil du téléchargement (lu.sha256) ou calculée ici sur le contenu
    const e = lu.sha256 ? { sha256: lu.sha256, taille: Number(lu.taille), le: maintenant() } : empreintePiece(lu.contenu, maintenant());
    const n = { id: f.id, nom: f.nom, modifie, ...e };
    if (!connue) { nouvelles.push(n); posees++; return; }
    verifiees++; faites.push(f.id);
    if (avant.sha256 === e.sha256) return;
    const d = { id: f.id, nom: f.nom || avant.nom || null, attendu: avant.sha256, trouve: e.sha256, empreinteDu: avant.le, modifieAvant: avant.modifie || null, modifieMaintenant: modifie };
    // date de modification OneDrive changée : modification visible (pas cachée) ; même date ou inconnue : altération
    if (avant.modifie && modifie && Date.parse(modifie) !== Date.parse(avant.modifie)) modifiees.push(d); else alterations.push(d);
    nouvelles.push(n);
  };
  const tous = [...echantillon.aVerifier.map((f) => [f, true]), ...echantillon.aPoser.map((f) => [f, false])];
  let reg = { ...registre };
  for (let i = 0; i < tous.length; i += 6) {
    if (horloge() - debut > budgetMs) { restantes = tous.length - i; break; }
    const nouvelles = [], faites = [];
    await Promise.all(tous.slice(i, i + 6).map(([f, c]) => un(f, /** @type {boolean} */ (c), nouvelles, faites)));
    reg = ajouterEmpreintes(reg, nouvelles);
    toutes.push(...nouvelles);
    await apresLot({ verifiees: faites, nouvelles: nouvelles.map((x) => ({ ...reg[x.id], id: x.id })) });
  }
  const aucune = echantillon.aVerifier.length > 0 && verifiees === 0;
  const raisons = [...(alterations.length ? [`${alterations.length} pièce(s) altérée(s) : contenu changé sans nouvelle date de modification`] : []),
    ...(disparues.length ? [`${disparues.length} pièce(s) disparue(s) de OneDrive`] : []),
    ...(aucune ? ['0 vérifiée : aucun téléchargement n’a abouti'] : [])];
  return { verifiees, posees, alterations, modifiees, disparues, tropGros, erreurs, restantes, registre: reg, ok: !raisons.length, raisons };
}

// ---------- CON2 : export CSV ----------
// texte qui commence par = + - @ (ou tabulation, retour) : préfixé d'une apostrophe, pour qu'un tableur n'en fasse jamais une
// formule (injection de formule) ; les nombres de l'outil ne sont pas touchés. relu par montantCSV (apostrophe retirée).
// 07/12 : dates lisibles par Excel en France (JJ/MM/AAAA ; avec l'heure de Paris si la valeur en a une) ; montant négatif
// écrit « -12,50 » (un nombre, pas une formule) laissé tel quel.
const PARIS = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
/** Date ISO (AAAA-MM-JJ ou AAAA-MM-JJTHH:MM…) ou FEC (AAAAMMJJ, fec: true) → « JJ/MM/AAAA [HH:MM:SS] » ; autre valeur rendue telle quelle. @param {any} v @param {{ fec?: boolean }} [o] */
export function dateFR(v, { fec = false } = {}) {
  const s = String(v ?? '');
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s) || (fec ? /^(\d{4})(\d{2})(\d{2})$/.exec(s) : null);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  m = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}(:?\d{2})?)?$/.exec(s);
  if (!m) return v;
  const d = new Date(m[3] ? s.replace(' ', 'T') : s.replace(' ', 'T') + 'Z'); // sans fuseau : temps universel (comme la base)
  return Number.isNaN(d.getTime()) ? v : PARIS.format(d).replace(',', '');
}
const cellule = (/** @type {any} */ v) => {
  if (v == null) return '';
  // 07/12 (relecture) : plus de conversion de date ici (seulement pour les champs de date, par l'appelant) ; un texte qui commence
  // déjà par « '= » reçoit aussi son apostrophe (relu à l'identique : une seule apostrophe retirée)
  const t = v;
  const s = typeof t === 'number' ? String(t).replace('.', ',') : /^-\d[\d ]*(,\d+)?$/.test(String(t)) ? String(t) : /^'*[=+\-@\t\r]/.test(String(t)) ? `'${t}` : String(t);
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

/** Montant (FEC ou CSV relu) → centimes : « 1.234,56 », « 1 234,56 », « 1234.56 », « -12,5 », « '-12,50 ». Illisible = null. @param {any} v */
export function montantCSV(v) {
  let t = String(v ?? '').trim().replace(/^'/, '').replace(/[\s\u00a0\u202f]/g, '');
  if (t === '') return 0;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  const n = Number(t);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}
/** Centimes → « 1234,56 » (toujours 2 chiffres après la virgule, relu par montantCSV) @param {number} c */
export const eurosCSV = (c) => `${c < 0 ? '-' : ''}${Math.floor(Math.abs(c) / 100)},${String(Math.abs(c) % 100).padStart(2, '0')}`;
/** Débit et crédit d'une ligne d'écriture : colonnes Debit/Credit, ou Montant + Sens (art. A47 A-1 du LPF : D/C ou +1/-1). @param {Record<string, any>} l */
export function debitCredit(l) {
  if ('Debit' in l || 'Credit' in l) return { debit: montantCSV(l.Debit), credit: montantCSV(l.Credit) };
  const m = montantCSV(l.Montant), sens = String(l.Sens || '').trim().replace(/^'/, '').toUpperCase();
  if (m === null || !['D', 'C', '+1', '-1', '1'].includes(sens)) return { debit: null, credit: null };
  return ['D', '+1', '1'].includes(sens) ? { debit: m, credit: 0 } : { debit: 0, credit: m };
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
  const illisibles = [];
  const lignes = brut.slice(1).map((l, i) => {
    const c = l.split(sep);
    const o = /** @type {Record<string, any>} */ ({ Societe: societe, Annee: an });
    en.forEach((k, j) => { o[k] = (c[j] ?? '').trim(); if (/Date|Let$/.test(k)) o[k] = dateFR(o[k], { fec: true }); }); // 07/12 : AAAAMMJJ → JJ/MM/AAAA
    const dc = debitCredit(o);
    if (dc.debit === null || dc.credit === null) illisibles.push(i + 2); else { debit += dc.debit; credit += dc.credit; }
    return o;
  });
  return { csv: enCSV(lignes, ['Societe', 'Annee', ...en]), lignes: lignes.length, debit, credit, illisibles };
}

export const COLONNES_PIECES = ['id', 'nom', 'dossier', 'modifie', 'bien', 'type_doc', 'periode', 'montant_euros', 'fournisseur', 'confiance', 'source', 'lu_le', 'erreur', 'sha256', 'taille', 'empreinte_le'];
/** Fiches des pièces (qg_pieces) + registre des empreintes → CSV @param {any[]} fiches @param {Record<string, any>} [registre] */
export function piecesCSV(fiches, registre = {}) {
  const lignes = (fiches || []).map((f) => {
    const e = registre[f.id] || {};
    return { ...f, modifie: dateFR(f.modifie), lu_le: dateFR(f.lu_le), montant_euros: f.montant_centimes == null ? null : eurosCSV(f.montant_centimes), sha256: e.sha256 || null, taille: e.taille ?? null, empreinte_le: e.le ? dateFR(e.le) : null };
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
    fichiers[nom] = r.csv; attendu[nom] = { lignes: r.lignes, debit: r.debit, credit: r.credit, illisibles: r.illisibles };
  }
  const p = piecesCSV(fiches, registre);
  fichiers['pieces.csv'] = p.csv; attendu['pieces.csv'] = { lignes: p.lignes };
  const d = decisionsCSV(decisions);
  fichiers['decisions.csv'] = d.csv; attendu['decisions.csv'] = { lignes: d.lignes };
  fichiers['LISEZ-MOI.txt'] = [`Export complet de la comptabilité, fait le ${le}.`,
    'Fichiers CSV en UTF-8, séparés par « ; », à ouvrir avec n’importe quel tableur (Excel, LibreOffice) : aucun service en ligne n’est nécessaire.',
    '- ecritures-<société>-<année>.csv : toutes les lignes d’écriture (colonnes du FEC).',
    '- pieces.csv : chaque pièce (papier) avec sa fiche et son empreinte SHA-256 (sha256sum ou Get-FileHash -Algorithm SHA256 redonnent la même).',
    `- decisions.csv : les décisions de classement prises par ${PRENOM}.`,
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
      if (a.illisibles && a.illisibles.length) ecarts.push(`${nom} : montant ou sens illisible (lignes ${a.illisibles.join(', ')} du FEC)`);
      let d = 0, c = 0;
      for (const l of lignes) { const x = debitCredit(l); d += x.debit || 0; c += x.credit || 0; }
      if (d !== a.debit || c !== a.credit) ecarts.push(`${nom} : totaux relus ${d / 100} / ${c / 100} au lieu de ${a.debit / 100} / ${a.credit / 100}`);
      if (d !== c) ecarts.push(`${nom} : débit ${d / 100} ≠ crédit ${c / 100}`);
    }
  }
  return { ok: !ecarts.length, ecarts };
}
