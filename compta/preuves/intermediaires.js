// Étape 3 du plan de reconstruction (docs/PLAN-RECONSTRUCTION.md) : plateformes, gérants, conciergeries.
// Chaque intermédiaire a son compte intermédiaire : les montants viennent de ses pièces (compte rendu, facture, relevé de
// versements), lus par compta/preuves/pieces.js, jamais calculés (règle 6). Le juge :
//   1. chaque mouvement d'argent d'une pièce (versement reçu ou facture payée) = UNE opération de banque, au centime ;
//   2. totaux de l'année par compte = FEC du cabinet (filtré par compte et libellé), au centime ;
//   3. solde du compte intermédiaire au 31/12 = pièces de l'année réglées après le 31/12 (listées, sans montant).
// Aucune donnée ici (dépôt public, règle 11) ; montants en centimes ; raisons sans montant ni nom de fichier (un nom de
// pièce peut citer un montant) : une pièce y est désignée par sa période AAAA-MM.
import crypto from 'node:crypto';
import { SANS_CABINET } from './annee-en-cours.js';

/** @param {string} d AAAA-MM-JJ @param {number} n */
export const plusJours = (d, n) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

/**
 * FEC (texte, séparateur tabulation, 1re ligne = en-têtes normés de l'article A47 A-1 du LPF).
 * @param {string} texte
 * @returns {{ num: string, date: string, compte: string, libelle: string, debit: number, credit: number, journal: string }[]}
 */
export function lireFec(texte) {
  const lignes = String(texte).replace(/\r/g, '').split('\n').filter((l) => l.trim());
  const t = lignes.shift()?.split('\t') || [];
  const i = (/** @type {string} */ n) => t.indexOf(n);
  const [iNum, iDate, iCpt, iLib, iD, iC] = ['EcritureNum', 'EcritureDate', 'CompteNum', 'EcritureLib', 'Debit', 'Credit'].map(i);
  if ([iNum, iDate, iCpt, iLib, iD, iC].some((x) => x < 0)) throw new Error('FEC : en-têtes normés absents');
  const iJ = i('JournalCode');
  const cts = (/** @type {string} */ s) => Math.round(Number(String(s || '0').replace(/\s/g, '').replace(',', '.')) * 100);
  return lignes.map((l) => {
    const c = l.split('\t');
    const d = String(c[iDate] || '');
    return { num: c[iNum], date: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, compte: c[iCpt], libelle: c[iLib] || '', debit: cts(c[iD]), credit: cts(c[iC]), journal: iJ < 0 ? '' : c[iJ] };
  });
}

/**
 * Total d'un groupe de comptes du FEC, lignes dont le libellé suit le motif. sens « debit » = Σ(débit − crédit) (charges),
 * « credit » = Σ(crédit − débit) (produits). Les écritures passées puis contre-passées s'annulent d'elles-mêmes.
 * @param {ReturnType<typeof lireFec>} fec @param {{ comptes: string[], sens: 'debit'|'credit' }} groupe @param {string} [libelle] motif (insensible à la casse)
 */
export function totalFec(fec, groupe, libelle) {
  const re = libelle ? new RegExp(libelle, 'i') : null;
  let s = 0;
  for (const l of fec) if (groupe.comptes.includes(l.compte) && (!re || re.test(l.libelle))) s += groupe.sens === 'credit' ? l.credit - l.debit : l.debit - l.credit;
  return s;
}

/**
 * Relie chaque mouvement attendu d'une pièce à une opération de banque : même montant au centime, bon sens (crédit pour un
 * versement reçu, débit pour une facture payée ; le sens d'une pièce peut remplacer celui de la règle), libellé qui suit le motif de l'intermédiaire, date dans la fenêtre
 * [date de la pièce − avant ; date de la pièce + après]. Une opération ne sert qu'une fois ; la plus proche en date gagne.
 * @param {{ piece: string, date: string, mouvement: number, sens?: 'credit'|'debit', precedente?: boolean }[]} docs mouvement > 0 en centimes
 * @param {{ compte: string, date: string, montant: number, libelle: string, rang?: number, fichier?: string }[]} ops opérations des relevés
 * @param {{ sens: 'credit'|'debit', libelle: string, avantJours: number, apresJours: number, comptes?: string[], ignorerJusqua?: number }} regle
 *   comptes : banques où l'intermédiaire paie ou est payé (codes du lecteur de relevés), toutes si absent ; ignorerJusqua : opérations
 *   de contrôle d'un compte de versement (ex. 1 centime) écartées
 */
export function rapprocher(docs, ops, regle) {
  const re = new RegExp(regle.libelle, 'i');
  const candidates = ops.map((o, i) => ({ o, i }))
    .filter(({ o }) => re.test(o.libelle) && (!regle.comptes || regle.comptes.includes(o.compte)) && Math.abs(o.montant) > (regle.ignorerJusqua || 0));
  const prises = new Set();
  /** @type {{ piece: string, date: string, mouvement: number, op: any }[]} */ const relies = [];
  /** @type {{ piece: string, date: string, mouvement: number }[]} */ const nonRelies = [];
  const ecart = (/** @type {string} */ a, /** @type {string} */ b) => Math.abs(Date.parse(a) - Date.parse(b));
  // les pièces marquées « precedente » (année d'avant, rapprochement d'un paiement de janvier) passent APRÈS les autres :
  // elles ne prennent qu'une opération restée libre
  const ordre = [...docs].sort((a, b) => (Number(!!a.precedente) - Number(!!b.precedente)) || a.date.localeCompare(b.date));
  for (const d of ordre) {
    const du = plusJours(d.date, -regle.avantJours), au = plusJours(d.date, regle.apresJours);
    const signe = (d.sens || regle.sens) === 'credit' ? 1 : -1;
    const c = candidates.filter(({ o, i }) => !prises.has(i) && o.montant === signe * d.mouvement && o.date >= du && o.date <= au)
      .sort((a, b) => ecart(a.o.date, d.date) - ecart(b.o.date, d.date))[0];
    if (c) { prises.add(c.i); relies.push({ ...d, op: c.o }); } else nonRelies.push(d);
  }
  // opérations de l'intermédiaire qu'aucune pièce n'explique, dans les deux sens
  const orphelines = candidates.filter(({ i }) => !prises.has(i)).map(({ o }) => o);
  return { relies, nonRelies, orphelines };
}

/**
 * Empreinte d'un écart : HMAC-SHA256 avec une clé secrète, pour qu'on ne puisse pas retrouver la valeur (montant, liste de
 * mouvements) en essayant toutes les valeurs (règles 4 et 11). Sans clé : refus, jamais une empreinte faible. En production le
 * robot ne tient pas la clé : il passe à jugerSource une fonction qui rend l'empreinte calculée par le serveur
 * (api/_compta_intermediaires.js › empreintesEcarts).
 * @param {string} cleSecrete @param {string} source @param {string} cle @param {string|number} valeur
 */
export function empreinteEcart(cleSecrete, source, cle, valeur) {
  if (!cleSecrete || String(cleSecrete).length < 16) throw new Error('clé des empreintes absente (secret du robot)');
  return crypto.createHmac('sha256', String(cleSecrete)).update(`${source}|${cle}|${valeur}`).digest('hex').slice(0, 16);
}

/**
 * Juge d'une source (un intermédiaire, un ou plusieurs biens) sur une année. Chaque écart a une clé stable et une valeur
 * (centimes ou nombre de lignes) ; il ne bloque plus s'il est inscrit dans compta/ecarts-acceptes.json (règle 4) avec la même
 * empreinte : statut « accepte » (tranché, pièce + règle) ou « a-prouver » (pièce manquante cherchée partout, attendue).
 * Une valeur qui change (nouvel écart, montant différent) change l'empreinte : l'écart redevient bloquant.
 * @param {{ id: string, banque: { sens: 'credit'|'debit', libelle: string, avantJours: number, apresJours: number, comptes?: string[], toutRelier?: boolean, ignorerJusqua?: number }, fec?: { libelle?: string, totaux: Record<string, { comptes: string[], sens: 'debit'|'credit', libelle?: string }> } }} source
 * @param {{ piece: string, date: string, periode: string, mouvement: number|null, sens?: 'credit'|'debit', montants: Record<string, number>, soldePrecedent?: number|null, solde?: number|null, aProuver?: string, precedente?: boolean }[]} docs pièces lues ;
 *   celles marquées « precedente » (dossier de l'année d'avant) servent au rapprochement seulement
 * @param {any[]} ops opérations de banque lues (année + premiers relevés de l'année suivante)
 * @param {ReturnType<typeof lireFec>|null} fec
 * @param {number} an
 * @param {{ source: string, cle: string, empreinte: string, statut?: string }[]} [inscrits] compta/ecarts-acceptes.json › ecarts
 * @param {string|((cle: string, valeur: string|number) => string)} [cleSecrete] clé des empreintes, ou fonction qui rend l'empreinte
 *   (le robot la fait calculer par le serveur, qui garde la clé)
 * @param {boolean} [nonCompare] année sans cabinet, prouvée par fecNonCompare : note au lieu de l'écart « FEC absent », rien d'autre
 */
export function jugerSource(source, docs, ops, fec, an, inscrits = [], cleSecrete = '', nonCompare = false) {
  const signer = typeof cleSecrete === 'function' ? cleSecrete : (/** @type {string} */ c, /** @type {string|number} */ v) => empreinteEcart(cleSecrete, source.id, c, v);
  /** @type {string[]} */ const ecarts = [];
  /** @type {string[]} */ const notes = [];
  /** @type {{ cle: string, statut: string }[]} */ const connus = [];
  const ecart = (/** @type {string} */ cle, /** @type {string|number} */ valeur, /** @type {string} */ texte) => {
    const e = signer(cle, valeur);
    if (!/^[0-9a-f]{16}$/.test(String(e))) throw new Error(`empreinte d'écart illisible (${source.id}, ${cle})`);
    const a = inscrits.find((x) => x.source === source.id && x.cle === cle && x.empreinte === e);
    if (a) connus.push({ cle, statut: a.statut || 'accepte' }); else ecarts.push(`${texte} (empreinte ${e})`);
  };
  const del = docs.filter((d) => d.periode.startsWith(`${an}`) && !d.precedente);
  /** @type {Record<string, string[]>} */ const illisibles = {};
  for (const d of del) if (d.aProuver) (illisibles[d.periode] ||= []).push(d.aProuver);
  // une pièce de l'année sans période lisible ne disparaît jamais : écart « sans-periode »
  for (const d of docs) if (!d.precedente && !/^\d{4}-\d\d$/.test(d.periode)) (illisibles['sans-periode'] ||= []).push(d.aProuver || 'période illisible');
  for (const [p, r] of Object.entries(illisibles).sort()) ecart(`lecture:${p}`, [...r].sort().join('|'), `pièce ${p} : ${r.length} lecture(s) à prouver (${[...new Set(r)].join(' ; ')})`);
  // les pièces de l'année précédente servent au rapprochement (paiement en janvier d'une pièce de décembre), sans être jugées
  const argent = (/** @type {any} */ d) => !d.aProuver && Number.isInteger(d.mouvement) && d.mouvement > 0;
  const avecArgent = del.filter(argent);
  const r = rapprocher(/** @type {any} */ (docs.filter((d) => argent(d) && (d.precedente || d.periode.startsWith(`${an}`)))), ops, source.banque);
  // la valeur hachée est la liste des mouvements : un autre mouvement non relié du même mois change l'empreinte
  /** @type {Record<string, string[]>} */ const sans = {};
  for (const d of r.nonRelies) if (!d.precedente) (sans[d.periode] ||= []).push(`${d.date}:${d.sens || source.banque.sens}:${d.mouvement}`);
  for (const [p, l] of Object.entries(sans).sort()) ecart(`sans-banque:${p}`, l.sort().join('|'), `pièce ${p} : ${l.length} mouvement(s) sans opération de banque au centime (à prouver)`);
  const relies = /** @type {any[]} */ (r.relies).filter((x) => !x.precedente);
  if (source.banque.toutRelier) {
    const l = r.orphelines.filter((o) => o.date.startsWith(`${an}`)).map((o) => `${o.compte}:${o.date}:${o.montant}`).sort();
    if (l.length) ecart('sans-piece', l.join('|'), `${l.length} opération(s) de banque ${an} de l'intermédiaire sans pièce (à prouver)`);
  }
  const fin = `${an}-12-31`;
  const apres = relies.filter((x) => x.op.date > fin);
  if (apres.length) notes.push(`solde au 31/12 : ${apres.length} pièce(s) de l'année réglée(s) après le 31/12 (${apres.map((x) => x.periode).join(', ')})`);
  const chaine = del.filter((d) => !d.aProuver && Number.isInteger(d.solde)).sort((a, b) => a.periode.localeCompare(b.periode));
  for (let k = 1; k < chaine.length; k++) if (chaine[k].soldePrecedent !== chaine[k - 1].solde) ecart(`chaine:${chaine[k].periode}`, 1, `pièce ${chaine[k].periode} : solde précédent ≠ solde de la pièce ${chaine[k - 1].periode}`);
  const der = chaine[chaine.length - 1];
  if (der) notes.push(`solde du compte intermédiaire lu sur la pièce ${der.periode} : ${der.solde === 0 ? 'nul' : /** @type {number} */ (der.solde) > 0 ? 'dû par l\'intermédiaire' : 'dû à l\'intermédiaire'}`);
  let totauxOk = 0; const cles = Object.keys(source.fec?.totaux || {});
  if (source.fec && fec) {
    for (const cle of cles) {
      const g = source.fec.totaux[cle];
      const lu = del.reduce((s, d) => s + (d.montants[cle] || 0), 0);
      const f = totalFec(fec, g, g.libelle ?? source.fec.libelle);
      if (lu === f) totauxOk++; else ecart(cle, lu - f, `${cle} : total des pièces ≠ FEC`);
    }
  } else if (cles.length && nonCompare === true) notes.push(SANS_CABINET);
  else if (cles.length) ecart('fec-absent', 1, 'FEC de l\'année absent : totaux non jugés');
  // montant lu qui n'a pas de total au FEC : jamais en silence ; la raison doit être écrite dans la config (nonJuges)
  const lus = [...new Set(del.flatMap((d) => Object.keys(d.montants || {})))].filter((k) => !cles.includes(k)).sort();
  const raisons = /** @type {Record<string, string>} */ (/** @type {any} */ (source).nonJuges || {});
  for (const k of lus) if (raisons[k]) notes.push(`${k} : pas de total au FEC (${raisons[k]})`); else ecart(`non-juge:${k}`, 1, `${k} : montant lu sans total du FEC ni raison écrite (config nonJuges)`);
  for (const c of connus) notes.push(`${c.cle} : écart inscrit (${c.statut}, compta/ecarts-acceptes.json)`);
  return { ok: !ecarts.length, pieces: del.length, relies: relies.length, attendus: avecArgent.length, totauxOk, totaux: cles.length, ecarts, inscrits: connus, notes };
}

/**
 * Couverture du FEC par les sources de l'étape 3 (pour qu'un libellé choisi source par source ne fasse pas tomber un écart
 * sur un sous-ensemble) : chaque écriture des comptes jugés est prise par au plus UNE source ; deux sources = écart ;
 * aucune source = comptée par compte (classement jugé à l'étape 4), jamais en silence.
 * @param {ReturnType<typeof lireFec>} fec @param {any[]} sources @param {number} an
 */
export function couvertureFec(fec, sources, an) {
  /** @type {{ id: string, comptes: string[], re: RegExp }[]} */ const filtres = [];
  for (const s of sources) for (const g of Object.values(s.fec?.totaux || {})) {
    const lib = /** @type {any} */ (g).libelle ?? s.fec.libelle;
    filtres.push({ id: s.id, comptes: /** @type {any} */ (g).comptes, re: new RegExp(lib || '', 'i') });
  }
  const comptes = new Set(filtres.flatMap((f) => f.comptes));
  /** @type {Record<string, number>} */ const horsSources = {};
  /** @type {string[]} */ const doubles = [];
  for (const l of fec) {
    if (!comptes.has(l.compte) || !l.date.startsWith(`${an}`)) continue;
    const ids = [...new Set(filtres.filter((f) => f.comptes.includes(l.compte) && f.re.test(l.libelle)).map((f) => f.id))];
    if (!ids.length) horsSources[l.compte] = (horsSources[l.compte] || 0) + 1;
    else if (ids.length > 1) doubles.push(`écriture ${l.num} (compte ${l.compte}) prise par ${ids.join(' et ')}`);
  }
  return { doubles, horsSources };
}

/**
 * Écriture du FEC prise par une source de l'étape 3 (même filtre que couvertureFec : compte d'un total et libellé de la
 * source) : l'étape 4 ne la juge pas une deuxième fois.
 * @param {any[]} sources config/intermediaires.json › sources
 * @returns {(l: { compte: string, libelle: string }) => boolean}
 */
export function priseParSource(sources) {
  const filtres = [];
  for (const s of sources) for (const g of Object.values(s.fec?.totaux || {})) filtres.push({ comptes: /** @type {any} */ (g).comptes, re: new RegExp(/** @type {any} */ (g).libelle ?? s.fec.libelle ?? '', 'i') });
  return (l) => filtres.some((f) => f.comptes.includes(l.compte) && f.re.test(l.libelle));
}
