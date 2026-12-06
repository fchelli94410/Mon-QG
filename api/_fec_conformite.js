// S1 (06/12/2026) : contrôle local de conformité d'un FEC, aussi proche que possible de Test Compta Demat (DGFiP).
// Règles : art. A47 A-1 du LPF et BOI-CF-IOR-60-40-20 : 18 colonnes dans l'ordre, tabulation ou « | », jeu de caractères
// ISO 8859-15 (ou ASCII), dates AAAAMMJJ, montants à virgule sans séparateur de milliers, écritures équilibrées,
// numérotation continue et chronologique (ici par journal), lettrage cohérent, nom du fichier <SIREN>FEC<AAAAMMJJ>.txt.
// Tout contrôle en échec rend ok = faux : l'appelant BLOQUE (api/_societes_annuel.js). Le passage réel sur Test Compta Demat
// reste une tâche de Franck (outil à lancer sur un poste, pas d'API) : rendue avec faite = faux, jamais cochée ici.
import { COLONNES_FEC } from './_fec.js';

const OBLIGATOIRES = ['JournalCode', 'JournalLib', 'EcritureNum', 'EcritureDate', 'CompteNum', 'CompteLib', 'PieceRef', 'PieceDate', 'EcritureLib', 'Debit', 'Credit', 'ValidDate'];
const MAX_DETAILS = 8;

// ISO 8859-15 : comme Latin-1, sauf 8 positions (€ Š š Ž ž Œ œ Ÿ) qui remplacent ¤ ¦ ¨ ´ ¸ ¼ ½ ¾
const LATIN9 = { '€': 0xa4, 'Š': 0xa6, 'š': 0xa8, 'Ž': 0xb4, 'ž': 0xb8, 'Œ': 0xbc, 'œ': 0xbd, 'Ÿ': 0xbe };
const REMPLACES = new Set([0xa4, 0xa6, 0xa8, 0xb4, 0xb8, 0xbc, 0xbd, 0xbe]);
/** octet ISO 8859-15 d'un caractère, ou null @param {string} ch */
const octet = (ch) => {
  if (ch in LATIN9) return LATIN9[ch];
  const c = ch.charCodeAt(0);
  if (ch.length !== 1 || c > 0xff || (c >= 0x7f && c < 0xa0) || REMPLACES.has(c)) return null;
  if (c < 0x20 && ch !== '\t' && ch !== '\n' && ch !== '\r') return null;
  return c;
};

/** Texte du FEC → octets ISO 8859-15 (fichier à déposer). Un caractère hors jeu = erreur, jamais remplacé en silence. @param {string} texte */
export function encoderFEC(texte) {
  const out = [];
  for (const ch of String(texte)) {
    const o = octet(ch);
    if (o === null) throw new Error(`caractère « ${ch} » (U+${ch.codePointAt(0)?.toString(16).toUpperCase().padStart(4, '0')}) hors du jeu ISO 8859-15`);
    out.push(o);
  }
  return Buffer.from(out);
}

/** Nom réglementaire : <SIREN>FEC<date de clôture AAAAMMJJ>.txt ; null si le SIREN manque. @param {string|null|undefined} siren @param {number} an @param {string} [cloture] MM-JJ */
export function nomFichierFEC(siren, an, cloture = '12-31') {
  if (!siren || !/^\d{9}$/.test(String(siren))) return null;
  return `${siren}FEC${an}${cloture.replace('-', '')}.txt`;
}

const dateOk = (/** @type {string} */ s) => {
  if (!/^\d{8}$/.test(s)) return false;
  const y = Number(s.slice(0, 4)), m = Number(s.slice(4, 6)), d = Number(s.slice(6, 8));
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};
const MONTANT = /^-?\d+(,\d{1,2})?$/;
const cts = (/** @type {string} */ s) => { const [e, d = ''] = s.replace('-', '').split(','); const c = Number(e) * 100 + Number((d + '00').slice(0, 2)); return s.startsWith('-') ? -c : c; };

/**
 * Contrôle de conformité d'un FEC (texte).
 * @param {string} texte
 * @param {{ an?: number|null, siren?: string|null, cloture?: string, societe?: string, op?: string }} [o]
 */
export function controleConformiteFEC(texte, { an = null, siren = null, cloture = '12-31', societe = '', op = '' } = {}) {
  /** @type {Record<string, string[]>} */
  const pb = { encodage: [], separateur: [], colonnes: [], obligatoires: [], dates: [], montants: [], equilibre: [], numerotation: [], lettrage: [], nom: [] };
  const brut = String(texte || '');
  if (brut.startsWith('﻿')) pb.encodage.push('marque BOM en tête (UTF-8) : fichier attendu en ISO 8859-15');
  const vus = new Set();
  for (const ch of brut.replace(/^﻿/, '')) if (octet(ch) === null && !vus.has(ch)) { vus.add(ch); pb.encodage.push(`caractère « ${ch} » (U+${ch.codePointAt(0)?.toString(16).toUpperCase().padStart(4, '0')}) hors du jeu ISO 8859-15`); }
  const lignes = brut.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l !== '');
  const tete = lignes[0] || '';
  const sep = tete.includes('\t') ? '\t' : tete.includes('|') ? '|' : null;
  if (!lignes.length) pb.colonnes.push('FEC vide');
  if (!sep) pb.separateur.push('ni tabulation ni « | » dans l’en-tête (art. A47 A-1 du LPF)');
  const en = sep ? tete.split(sep) : [tete];
  if (sep && (en.length !== COLONNES_FEC.length || en.some((c, i) => c !== COLONNES_FEC[i]))) pb.colonnes.push(`en-tête : ${en.length} colonnes (${en.slice(0, 4).join(', ')}…) au lieu des 18 de l’art. A47 A-1 dans l’ordre (${COLONNES_FEC.slice(0, 4).join(', ')}…)`);
  const ix = Object.fromEntries(COLONNES_FEC.map((k, i) => [k, i]));
  /** @type {Map<string, { journal: string, num: string, date: string, d: number, k: number, ligne: number }>} */
  const ecritures = new Map();
  /** @type {Map<string, { d: number, k: number }>} */
  const lettres = new Map();
  let D = 0, K = 0;
  if (sep && !pb.colonnes.length) lignes.slice(1).forEach((l, i) => {
    const n = i + 2, c = l.split(sep);
    if (c.length !== 18) { pb.colonnes.push(`ligne ${n} : ${c.length} colonnes au lieu de 18`); return; }
    const v = (/** @type {string} */ k) => c[ix[k]].trim();
    const vides = OBLIGATOIRES.filter((k) => v(k) === '');
    if (vides.length) pb.obligatoires.push(`ligne ${n} : ${vides.join(', ')} vide(s)`);
    if ((v('CompAuxNum') === '') !== (v('CompAuxLib') === '')) pb.obligatoires.push(`ligne ${n} : CompAuxNum et CompAuxLib vont ensemble`);
    if ((v('Montantdevise') === '') !== (v('Idevise') === '')) pb.obligatoires.push(`ligne ${n} : Montantdevise et Idevise vont ensemble`);
    if (v('CompteNum') && !/^\d{3,}/.test(v('CompteNum'))) pb.obligatoires.push(`ligne ${n} : CompteNum « ${v('CompteNum')} » ne commence pas par un numéro du plan comptable`);
    for (const k of ['EcritureDate', 'PieceDate', 'ValidDate']) if (v(k) && !dateOk(v(k))) pb.dates.push(`ligne ${n} : ${k} « ${v(k)} » n’est pas une date AAAAMMJJ`);
    if (an && dateOk(v('EcritureDate')) && Number(v('EcritureDate').slice(0, 4)) !== Number(an)) pb.dates.push(`ligne ${n} : EcritureDate ${v('EcritureDate')} hors de l’exercice ${an}`);
    const lu = (/** @type {string} */ col) => {
      if (MONTANT.test(v(col))) return cts(v(col));
      pb.montants.push(`ligne ${n} : ${col} « ${v(col)} » (attendu : chiffres, virgule décimale, sans espace)`);
      return 0;
    };
    const d = lu('Debit'), k = lu('Credit');
    if (v('Montantdevise') && !MONTANT.test(v('Montantdevise'))) pb.montants.push(`ligne ${n} : Montantdevise « ${v('Montantdevise')} »`);
    if (d && k) pb.montants.push(`ligne ${n} : débit et crédit sur la même ligne`);
    D += d; K += k;
    const cle = `${v('JournalCode')}|${v('EcritureNum')}`;
    const e = ecritures.get(cle) || { journal: v('JournalCode'), num: v('EcritureNum'), date: v('EcritureDate'), d: 0, k: 0, ligne: n };
    if (e.date !== v('EcritureDate')) pb.dates.push(`ligne ${n} : écriture ${v('EcritureNum')} sur deux dates (${e.date}, ${v('EcritureDate')})`);
    e.d += d; e.k += k; ecritures.set(cle, e);
    // lettrage : code et date ensemble ; date valide, pas avant l'écriture ; chaque lettre équilibrée sur son compte
    const lt = v('EcritureLet'), dl = v('DateLet');
    if ((lt === '') !== (dl === '')) pb.lettrage.push(`ligne ${n} : ${lt ? 'EcritureLet sans DateLet' : 'DateLet sans EcritureLet'}`);
    else if (lt) {
      if (!dateOk(dl)) pb.lettrage.push(`ligne ${n} : DateLet « ${dl} » n’est pas une date AAAAMMJJ`);
      else if (dateOk(v('EcritureDate')) && dl < v('EcritureDate')) pb.lettrage.push(`ligne ${n} : lettrée le ${dl}, avant l’écriture du ${v('EcritureDate')}`);
      const g = lettres.get(`${v('CompteNum')}|${lt}`) || { d: 0, k: 0 }; g.d += d; g.k += k; lettres.set(`${v('CompteNum')}|${lt}`, g);
    }
  });
  if (D !== K) pb.equilibre.push(`total débit ${D} c ≠ total crédit ${K} c`);
  for (const e of ecritures.values()) if (e.d !== e.k) pb.equilibre.push(`écriture ${e.journal} ${e.num} : débit ${e.d} c, crédit ${e.k} c`);
  for (const [cle, g] of lettres) if (g.d !== g.k) pb.lettrage.push(`lettre ${cle.split('|')[1]} du compte ${cle.split('|')[0]} : débit ${g.d} c, crédit ${g.k} c (lettrage déséquilibré)`);
  // numérotation : par journal, numéros (partie chiffrée finale) qui se suivent sans trou, dans l'ordre des dates
  /** @type {Map<string, { num: string, n: number, date: string }[]>} */
  const parJournal = new Map();
  for (const e of ecritures.values()) {
    const m = /(\d+)$/.exec(e.num);
    if (!m) { pb.numerotation.push(`écriture « ${e.num} » (journal ${e.journal}) sans numéro`); continue; }
    const l = parJournal.get(e.journal) || []; l.push({ num: e.num, n: Number(m[1]), date: e.date }); parJournal.set(e.journal, l);
  }
  for (const [j, l] of parJournal) {
    const tri = [...l].sort((a, b) => a.n - b.n);
    tri.forEach((x, i) => {
      if (i && x.n !== tri[i - 1].n + 1) pb.numerotation.push(`journal ${j} : ${tri[i - 1].num} puis ${x.num} (numérotation non continue)`);
      if (i && x.date < tri[i - 1].date) pb.numerotation.push(`journal ${j} : ${x.num} du ${x.date} après ${tri[i - 1].num} du ${tri[i - 1].date} (ordre chronologique)`);
    });
  }
  const nomFichier = an ? nomFichierFEC(siren, an, cloture) : null;
  if (!nomFichier) pb.nom.push(`SIREN ${siren ? `« ${siren} » illisible` : 'absent de la configuration'} : nom du fichier <SIREN>FEC<AAAAMMJJ>.txt impossible`);
  const NOMS = { encodage: 'Encodage ISO 8859-15', separateur: 'Séparateur tabulation ou « | »', colonnes: '18 colonnes dans l’ordre (art. A47 A-1 du LPF)', obligatoires: 'Champs obligatoires renseignés', dates: 'Dates AAAAMMJJ dans l’exercice', montants: 'Montants à virgule décimale', equilibre: 'Équilibre par écriture et total', numerotation: 'Numérotation continue et chronologique', lettrage: 'EcritureLet et DateLet cohérents', nom: 'Nom du fichier <SIREN>FEC<date de clôture>' };
  const controles = Object.entries(pb).map(([id, l]) => ({ id, nom: NOMS[/** @type {keyof typeof NOMS} */ (id)], ok: !l.length, nombre: l.length, detail: l.slice(0, MAX_DETAILS).join(' ; ') + (l.length > MAX_DETAILS ? ` ; … (${l.length - MAX_DETAILS} de plus)` : '') }));
  const ok = controles.every((c) => c.ok);
  return { ok, controles, nomFichier, lignes: Math.max(0, lignes.length - 1), ecritures: ecritures.size, tache: tacheTestComptaDemat(societe, an, op) };
}

/** Tâche manuelle de Franck : jamais cochée par l'outil. @param {string} societe nom affiché @param {number|null} an @param {string} [op] clé (fci, chelsy) */
export function tacheTestComptaDemat(societe, an, op = '') {
  return { source_id: `test-compta-demat:${String(op || societe).toLowerCase()}:${an}`, titre: `${an} : passer le FEC ${an} de ${societe || 'la société'} dans Test Compta Demat (DGFiP)`, detail: `Le contrôle local de Mon QG est proche de Test Compta Demat mais ne le remplace pas. Télécharger le FEC ${an} définitif (après clôture), le passer dans l’outil Test Compta Demat sur un poste Windows, et garder le rapport. Toute anomalie = FEC à corriger avant envoi.`, faite: false, manuelle: true };
}
