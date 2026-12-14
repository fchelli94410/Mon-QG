// Faille A17 : écritures réelles de FCI et Chelsy depuis les relevés du Crédit Agricole (texte du PDF, comme lire_piece_jointe).
// Chaque relevé est contrôlé avant usage : ancien solde + crédits − débits = nouveau solde, et totaux du relevé retrouvés au
// centime. Un relevé qui ne tombe pas juste est refusé avec la raison, jamais pris à moitié.
// Chaque opération reçoit un compte par les règles de la configuration ; une opération qu'aucune règle ne reconnaît va au
// compte d'attente 471000 et est listée « à classer » (jamais classée au hasard).

const NB = /(\d{1,3}(?: \d{3})*,\d{2})/;
const cts = (/** @type {string} */ s) => Math.round(Number(String(s).replace(/ /g, '').replace(',', '.')) * 100);
const eur = (/** @type {number} */ c) => (c / 100).toFixed(2).replace('.', ',');

// Le texte du PDF colle parfois une référence au montant (« Intérêts Dat Prof Revenu 5 107,92 » pour 107,92) :
// chaque montant à groupes de milliers garde ses lectures plus courtes, et les totaux du relevé tranchent.
const lectures = (/** @type {string} */ s) => { const g = s.split(' '); return g.map((_, i) => g.slice(i).join(' ')).filter((x) => /^\d{1,3}(?: \d{3})*,\d{2}$/.test(x) && !/^0\d/.test(x)).map(cts); };

// Sens au Crédit Agricole (les colonnes débit/crédit se perdent dans le texte du PDF) : crédit = argent qui entre.
// Contrôlé ensuite par les totaux : une erreur de sens fait tomber le relevé faux, jamais un chiffre faux accepté.
// Virement : sortant s'il est « Web », « Vir Inst vers » ou « Vir Perm » ; tout autre virement est reçu (« Virement De … », « Virement Les Freeriders »).
export const CREDIT = /^(Virement (?!Web |Vir Inst vers |Vir Perm)|Ristourne|Intérêts (Dat|créditeurs|Du Trimestre|De L.ann[ée]e)|Remise|Versement|Avoir|Annulation|Vente |Coupon|Dividende)/i;

/**
 * @param {string} texte texte du relevé (pages « === Page N === »)
 * @param {{ an: number }} opts année de l'arrêté (date des opérations sans année)
 */
export function lireReleveCA(texte, { an }) {
  const erreurs = [];
  const t = String(texte || '');
  const sol = (/** @type {string} */ quoi) => { const m = new RegExp(`${quoi} solde (créditeur|débiteur) au (\\d\\d)\\.(\\d\\d)\\.(\\d{4}) (\\d{1,3}(?: \\d{3})*,\\d{2})`).exec(t); return m ? { date: `${m[4]}-${m[3]}-${m[2]}`, c: (m[1] === 'débiteur' ? -1 : 1) * cts(m[5]) } : null; };
  const ancien = sol('Ancien'), nouveau = sol('Nouveau');
  const tot = /Total des opérations (\d[\d ]*,\d{2})(?: (\d[\d ]*,\d{2}))?/.exec(t);
  if (!ancien || !nouveau || !tot) return { erreurs: ['relevé illisible : ancien solde, nouveau solde ou total des opérations introuvable'], operations: [] };
  // total « 6 616,28 7 012,23 » : la coupure entre débit et crédit est celle qui tombe juste avec les soldes ;
  // un seul nombre (« 1 014,20 ») : mois sans crédit ou sans débit, les soldes disent lequel
  const deux = (tot[2] ? `${tot[1]} ${tot[2]}` : tot[1]).split(' ');
  let totaux = null;
  if (!tot[2]) {
    const v = cts(tot[1]);
    if (ancien.c - v === nouveau.c) totaux = { debit: v, credit: 0 };
    else if (ancien.c + v === nouveau.c) totaux = { debit: 0, credit: v };
  }
  for (let i = 1; i < deux.length && !totaux; i++) {
    const a = deux.slice(0, i).join(' '), b = deux.slice(i).join(' ');
    if (!/^\d{1,3}(?: \d{3})*,\d{2}$/.test(a) || !/^\d{1,3}(?: \d{3})*,\d{2}$/.test(b)) continue;
    if (ancien.c - cts(a) + cts(b) === nouveau.c) { totaux = { debit: cts(a), credit: cts(b) }; break; }
  }
  if (!totaux) return { erreurs: [`relevé faux : ancien solde ${eur(ancien.c)} + crédits − débits ≠ nouveau solde ${eur(nouveau.c)}`], operations: [] };

  // 06/12 : une opération de décembre lue sur le relevé de janvier est de l'année d'avant (mois après celui du relevé)
  const anRel = Number(nouveau.date.slice(0, 4)) || an, moisRel = Number(nouveau.date.slice(5, 7));
  const anOp = (mois) => (Number(mois) > moisRel ? anRel - 1 : anRel);
  /** @type {any[]} */
  const brutes = [];
  /** @type {any} */
  let cur = null;
  for (const l of t.split('\n').map((x) => x.trim())) {
    const d = /^(\d{2})\.(\d{2}) (\d{2})\.(\d{2}) (.*)$/.exec(l);
    if (d) { cur = { date: `${anOp(d[2])}-${d[2]}-${d[1]}`, libelle: d[5], detail: [] }; brutes.push(cur); }
    else if (!cur) continue;
    else if (/^(Date|opé\.|valeur|Total des|Nouveau solde|=== Page|þ$)/.test(l)) { if (!cur.montants) cur = null; continue; }
    else cur.detail.push(l);
    if (!cur) continue;
    const fin = /(\d{1,3}(?: \d{3})*,\d{2}) ¨$/.exec(d ? d[5] : l);
    if (fin) {
      cur.montants = lectures(fin[1]);
      if (d) cur.libelle = d[5].slice(0, fin.index).trim(); else cur.detail.pop();
      cur = null;
    }
  }
  const sansMontant = brutes.filter((o) => !o.montants);
  for (const o of sansMontant) erreurs.push(`opération du ${o.date} « ${o.libelle} » : montant introuvable`);
  const ops = brutes.filter((o) => o.montants).map((o) => ({ ...o, sens: CREDIT.test(o.libelle) ? 'credit' : 'debit' }));
  // choisit la lecture de chaque montant ambigu pour retrouver les deux totaux (peu d'ambiguïtés par relevé)
  const ambigus = ops.filter((o) => o.montants.length > 1);
  if (ambigus.length > 12) return { erreurs: [...erreurs, 'relevé illisible : trop de montants ambigus'], operations: [] };
  let trouve = null;
  for (let k = 0; k < (1 << ambigus.length) && !trouve; k++) {
    // chaque ambigu : lecture longue (bit 0) ou la plus courte (bit 1)
    const choix = new Map(ambigus.map((o, i) => [o, (k >> i) & 1 ? o.montants[o.montants.length - 1] : o.montants[0]]));
    const m = (/** @type {any} */ o) => (choix.has(o) ? choix.get(o) : o.montants[0]);
    const d = ops.filter((o) => o.sens === 'debit').reduce((s, o) => s + m(o), 0), c = ops.filter((o) => o.sens === 'credit').reduce((s, o) => s + m(o), 0);
    if (d === totaux.debit && c === totaux.credit) trouve = m;
  }
  if (!trouve || sansMontant.length) {
    const d = ops.filter((o) => o.sens === 'debit').reduce((s, o) => s + o.montants[0], 0), c = ops.filter((o) => o.sens === 'credit').reduce((s, o) => s + o.montants[0], 0);
    return { erreurs: [...erreurs, `relevé du ${nouveau.date} : opérations lues (débits ${eur(d)}, crédits ${eur(c)}) ≠ totaux du relevé (${eur(totaux.debit)}, ${eur(totaux.credit)}) : opération mal lue ou sens à ajouter aux règles`], operations: [] };
  }
  const operations = ops.map((o) => ({ date: o.date, libelle: [o.libelle, ...o.detail].join(' / ').slice(0, 200), montant: trouve(o) / 100, sens: o.sens }));
  return { du: ancien.date, au: nouveau.date, ancien: ancien.c / 100, nouveau: nouveau.c / 100, totaux: { debit: totaux.debit / 100, credit: totaux.credit / 100 }, operations, erreurs };
}

/**
 * Compte de chaque opération : première règle de la configuration dont le motif reconnaît le libellé (et le sens, s'il est donné).
 * @param {any[]} operations sorties de lireReleveCA
 * @param {{ re: string, compte: string, sens?: string, lib?: string, compteLib?: string }[]} regles
 * @param {{ banque: string, attente?: string, attenteLib?: string }} opts
 */
export function classerOperations(operations, regles, { banque, attente = '471000', attenteLib = 'Compte d\u2019attente' }) {
  const res = [], aClasser = [];
  const rs = (regles || []).map((r) => ({ ...r, rx: new RegExp(r.re, 'i') }));
  for (const o of operations) {
    const r = rs.find((x) => x.rx.test(o.libelle) && (!x.sens || x.sens === o.sens));
    const compte = r ? r.compte : attente;
    if (!r) aClasser.push(o);
    // 08/12 (S1, FEC) : PieceRef = nom du relevé lu (sa source), plus « relevé » tout court ; libellé du compte = celui de la
    // règle (compteLib, sinon lib) pour un compte absent de la balance de l'an dernier (Test Compta Demat refuse CompteLib vide)
    const libCompte = r ? (r.compteLib || r.lib || '') : attenteLib; // D142 (14/12, point 23, S1) : libellé PCG du compte 471 ; le FEC 2026 de Chelsy était refusé (CompteLib vide)
    res.push({ date: o.date, libelle: r && r.lib ? `${r.lib} (${o.libelle.slice(0, 60)})` : o.libelle, montant: o.montant, journal: 'BQ', piece: o.releve || 'relevé',
      debit: o.sens === 'debit' ? compte : banque, credit: o.sens === 'debit' ? banque : compte,
      ...(libCompte ? (o.sens === 'debit' ? { debitLib: libCompte } : { creditLib: libCompte }) : {}), aClasser: !r });
  }
  return { operations: res, aClasser };
}

/** D118 (relecture C1) : clé d'un relevé lu (période, soldes, totaux) ; deux relevés de même clé = le même déposé deux fois. @param {any} r */
export function cleReleve(r) {
  return [r.du, r.au, Math.round(r.ancien * 100), Math.round(r.nouveau * 100), r.totaux ? Math.round(r.totaux.debit * 100) : '', r.totaux ? Math.round(r.totaux.credit * 100) : ''].join('|');
}
/**
 * Suite de relevés d'un compte : chaque relevé doit partir du solde où le précédent s'arrête (aucun mois manquant).
 * @param {any[]} lus sorties de lireReleveCA, dans l'ordre
 * @param {{ soldeDepart?: number }} [opts] solde du compte au 31/12 de l'an dernier (bilan)
 */
export function enchainer(lus, { soldeDepart } = {}) {
  const erreurs = [];
  // D118 (C1, 14/12) : le même relevé déposé deux fois (même période, mêmes soldes, mêmes totaux, lus sur le relevé) est compté
  // une fois ; le doublon est dit (sinon ses opérations comptaient deux fois et un faux « relevé manquant » apparaissait)
  const vus = new Map(), doublons = /** @type {{ au: string, noms: string[] }[]} */ ([]);
  const ok = lus.filter((r) => !r.erreurs.length || r.operations.length).filter((r) => {
    const cle = cleReleve(r);
    const d = vus.get(cle);
    if (!d) { vus.set(cle, { r, double: null }); return true; }
    if (!d.double) { d.double = { au: r.au, noms: [d.r.nom] }; doublons.push(d.double); }
    d.double.noms.push(r.nom);
    return false;
  });
  const tri = [...ok].sort((a, b) => String(a.au).localeCompare(String(b.au)));
  if (tri.length && typeof soldeDepart === 'number' && Math.round(tri[0].ancien * 100) !== Math.round(soldeDepart * 100)) erreurs.push(`premier relevé : ancien solde ${tri[0].ancien} € ≠ solde du bilan ${soldeDepart} €`);
  for (let i = 1; i < tri.length; i++) if (Math.round(tri[i].ancien * 100) !== Math.round(tri[i - 1].nouveau * 100)) erreurs.push(`relevé manquant entre le ${tri[i - 1].au} et le ${tri[i].du}`);
  return { releves: tri, erreurs, doublons, jusquau: tri.length ? tri[tri.length - 1].au : null, solde: tri.length ? tri[tri.length - 1].nouveau : soldeDepart };
}

/** Nom du relevé le plus récent (tri naturel : « 2025-9 » avant « 2025-12 ») : [] ou [nom]. @param {string[]} noms */
export function dernierNom(noms) { return [...noms].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true })).slice(-1); }

/**
 * Relevés du compte courant d'une année, lus dans OneDrive (dossier et motif du nom dans la configuration « releves »).
 * Renvoie [{ nom, texte }] dans l'ordre des noms, ou { nonLu, erreur } si OneDrive ne répond pas (jamais « aucun relevé » sur une panne).
 * @param {string} at jeton OneDrive
 * @param {{ dossier: string, motif: string }} cfg
 * @param {number} an
 */
/** 06/12 : fn sur chaque élément, n à la fois au plus ; résultats « settled » dans l'ordre (l'appelant choisit quelle erreur dire)
 * @template T, R @param {T[]} l @param {number} n @param {(x: T) => Promise<R>} fn @returns {Promise<PromiseSettledResult<R>[]>} */
export async function lireParLots(l, n, fn) {
  const out = /** @type {PromiseSettledResult<R>[]} */ (new Array(l.length));
  let k = 0;
  const ouvrier = async () => { while (k < l.length) { const i = k++; try { out[i] = { status: 'fulfilled', value: await fn(l[i]) }; } catch (e) { out[i] = { status: 'rejected', reason: e }; } } };
  await Promise.all(Array.from({ length: Math.min(n, l.length) }, ouvrier));
  return out;
}
// 06/12 (relecture) : file commune des téléchargements de relevés, 4 à la fois au plus dans ce serveur
let relevesEnCours = 0;
const relevesAttente = /** @type {(() => void)[]} */ ([]);
/** @template R @param {() => Promise<R>} fn @returns {Promise<R>} */
export async function limiteReleves(fn) {
  if (relevesEnCours >= 4) await new Promise((ok) => relevesAttente.push(/** @type {() => void} */ (ok)));
  else relevesEnCours++;
  try { return await fn(); } finally { const suivant = relevesAttente.shift(); if (suivant) suivant(); else relevesEnCours--; }
}
export async function relevesAnnee(at, cfg, an, { dernier = false } = {}) {
  const G = 'https://graph.microsoft.com/v1.0';
  // le chargeur de configuration change un texte à « {an} » en fonction de l'année (api/_config.js)
  const d = /** @type {any} */ (cfg.dossier);
  const dossier = typeof d === 'function' ? d(Number(an)) : String(d).replace('{an}', String(an));
  try {
    const { fetchEssais } = await import('./_jsonsur.js');
    const r = await fetchEssais(G + '/me/drive/root:/' + dossier.split('/').map(encodeURIComponent).join('/') + ':/children?$select=name,lastModifiedDateTime&$top=999', { headers: { Authorization: 'Bearer ' + at } });
    if (r.status === 404) return [];
    if (!r.ok) return { nonLu: true, erreur: `dossier ${dossier} : OneDrive a répondu ${r.status}` };
    // sans accents ni majuscules : « excédent » s'écrit de deux façons en Unicode selon l'outil qui a nommé le fichier
    const plat = (/** @type {string} */ x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const motif = plat(cfg.motif);
    // 06/12 (relecture) : date de modification gardée : un relevé redéposé sous le même nom est relu (cache des textes)
    let items = ((await r.json()).value || []).filter((/** @type {any} */ x) => plat(String(x.name)).includes(motif) && String(x.name).startsWith(String(an)) && /\.pdf$/i.test(x.name)).sort((/** @type {any} */ a, /** @type {any} */ b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    // revue COL20 : tri naturel (« 2025-9 » avant « 2025-12 ») ; le mois du relevé pris est revérifié par l'appelant
    if (dernier) { const garde = new Set(dernierNom(items.map((/** @type {any} */ x) => String(x.name)))); items = items.filter((/** @type {any} */ x) => garde.has(String(x.name))); } // 06/12 (COL20) : relevé le plus récent seul (décembre de l'année d'avant)
    const noms = items.map((/** @type {any} */ x) => String(x.name));
    const { texteDe } = await import('./_compta.js');
    // 06/12 (lenteur de nuit) : 4 relevés lus à la fois (avant : un par un, 12 PDF = 5 à 8 s) ; même ordre, et la 1re erreur
    // dans l'ordre des noms est celle qui remonte (comme avant)
    // 06/12 (relecture) : 4 téléchargements de relevés AU TOTAL (tous comptes et sociétés : limiteReleves), plus 4 par compte
    const res = await Promise.allSettled(items.map((/** @type {any} */ x) => limiteReleves(() => texteDe(at, { nom: x.name, dossier, modifie: x.lastModifiedDateTime }))));
    return res.map((r, i) => { if (r.status === 'rejected') throw r.reason; return { nom: noms[i], texte: r.value }; });
  } catch (e) {
    if (e && /** @type {any} */ (e).reconnect) throw e;
    return { nonLu: true, erreur: `relevés ${an} non lus : ${(e && /** @type {any} */ (e).message) || 'erreur inconnue'}` };
  }
}

/**
 * Relevés de chaque compte bancaire de la configuration (« comptes », même dossier) : { [compte]: [{ nom, texte }] | { nonLu, erreur } }.
 * @param {string} at
 * @param {any} rcfg configuration « releves » de la société
 * @param {number} an
 * @param {{ dernier?: boolean, seulPrincipal?: boolean }} [opts] dernier relevé seul, du 1er compte seul (COL20 : décembre d'avant)
 */
export async function relevesComptes(at, rcfg, an, { dernier = false, seulPrincipal = false } = {}) {
  const res = /** @type {Record<string, any>} */ ({});
  // 06/12 (lenteur de nuit) : les comptes lus en même temps (avant : l'un après l'autre)
  const cs = rcfg.comptes || [{ compte: rcfg.compte, motif: rcfg.motif }];
  const comptes = seulPrincipal ? cs.slice(0, 1) : cs;
  const r = await Promise.allSettled(comptes.map((c) => relevesAnnee(at, { dossier: c.dossier || rcfg.dossier, motif: c.motif }, an, { dernier })));
  comptes.forEach((c, i) => { const x = r[i]; if (x.status === 'rejected') throw x.reason; res[c.compte] = x.value; });
  return res;
}
