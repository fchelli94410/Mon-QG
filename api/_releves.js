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
// D199 : « Annul. Vir Inst vers … » (virement sortant annulé) = argent qui revient, crédit (relevé FCI 07/2025).
// D194 : ce n'est qu'un premier sens ; si le relevé ne tombe pas juste, le sens des virements est fixé par les deux totaux (voir plus bas).
export const CREDIT = /^(Virement (?!Web |Vir Inst vers |Vir Perm)|Ristourne|Intérêts (Dat|créditeurs|Du Trimestre|De L.ann[ée]e)|Remise|Versement|Avoir|Annulation|Annul\. (Vir Inst vers|Vir Perm|Virement Web|Prlv|Paiement)|Vente |Coupon|Dividende)/i;

// D197 (15/12/2026) : relevé scanné lu par l'OCR de l'appli (texte qui commence par « === OCR === ») : traits du tableau
// (« | », « [ »), marques de colonne (« Oo », « 1) ») et montants sans espace des milliers (« 10000,00 ») remis à la forme du
// texte d'un vrai PDF. Rien n'est deviné : le relevé n'est ensuite accepté que si soldes, totaux et opérations tombent juste.
const MONTANT_OCR = /(\d{1,3}(?: \d{3})+,\d{2}|\d+,\d{2})/g;
const milliers = (/** @type {string} */ m) => { const [e, c] = m.replace(/ /g, '').split(','); return `${e.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')},${c}`; };
/** @param {string} texte */
export function normaliserOCR(texte) {
  const t = String(texte || '');
  if (!/^=== OCR ===/.test(t)) return t;
  return t.split('\n').map((brut) => {
    const l = brut.replace(/[|[\]]/g, ' ').replace(/\s+/g, ' ').trim();
    const solde = /(Ancien|Nouveau) solde (créditeur|débiteur) au (\d\d\.\d\d\.\d{4})\b(.*)$/.exec(l);
    if (solde) { const m = solde[4].match(MONTANT_OCR); return m ? `${solde[1]} solde ${solde[2]} au ${solde[3]} ${milliers(m[m.length - 1])}` : l; }
    const tot = /Total des opérations(.*)$/.exec(l);
    if (tot) return `Total des opérations ${(tot[1].replace(/\b(\d{4,}),(\d{2})\b/g, (x) => milliers(x)).match(MONTANT_OCR) || []).join(' ')}`.trim();
    const op = /^\W*(\d\d\.\d\d) (\d\d\.\d\d) (.*)$/.exec(l);
    if (!op) return l;
    // marques de colonne laissées par l'OCR APRÈS un montant (« Oo », « O », « / », « __ », « 1) ») ; sans montant devant, rien n'est ôté
    const marques = /^(.*\d,\d{2})(?: (?:[A-Za-z]{1,2}|[\/_()]+|\d\)))+$/.exec(op[3]);
    const reste = (marques ? marques[1] : op[3]).trim();
    const m = /(\d{1,3}(?: \d{3})*,\d{2}|\d{4,},\d{2})$/.exec(reste);
    return m ? `${op[1]} ${op[2]} ${reste.slice(0, m.index).trim()} ${milliers(m[1])} ¨`.replace(/  +/g, ' ') : `${op[1]} ${op[2]} ${reste}`;
  }).join('\n');
}

/**
 * @param {string} texte texte du relevé (pages « === Page N === »)
 * @param {{ an: number }} opts année de l'arrêté (date des opérations sans année)
 */
export function lireReleveCA(texte, { an }) {
  const erreurs = [];
  const ocr = /^=== OCR ===/.test(String(texte || ''));
  const t = normaliserOCR(String(texte || ''));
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
      // D199 : montant seul sur sa ligne = rien de collé devant, une seule lecture (avant : « 9 600,00 » pouvait se lire 600,00)
      cur.montants = !d && fin.index === 0 ? [cts(fin[1])] : lectures(fin[1]);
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
  // max = 0 : première lecture qui tombe juste (fonction ou null) ; max > 0 : jusqu'à max lectures justes (liste)
  const chercher = (max = 0) => {
    const res = [];
    for (let k = 0; k < (1 << ambigus.length); k++) {
      // chaque ambigu : lecture longue (bit 0) ou la plus courte (bit 1)
      const choix = new Map(ambigus.map((o, i) => [o, (k >> i) & 1 ? o.montants[o.montants.length - 1] : o.montants[0]]));
      const m = (/** @type {any} */ o) => (choix.has(o) ? choix.get(o) : o.montants[0]);
      const d = ops.filter((o) => o.sens === 'debit').reduce((s, o) => s + m(o), 0), c = ops.filter((o) => o.sens === 'credit').reduce((s, o) => s + m(o), 0);
      if (d === totaux.debit && c === totaux.credit) { if (!max) return m; res.push(m); if (res.length >= max) break; }
    }
    return max ? res : null;
  };
  let trouve = /** @type {any} */ (chercher());
  // D194 (15/12/2026) : un « Virement … » n'a pas de sens sûr au libellé (sortant écrit « Virement Ag … ») : si le relevé ne
  // tombe pas juste, chaque sens des virements est essayé ; retenu seulement si UNE seule combinaison redonne les deux totaux
  // du relevé (débits ET crédits), sinon erreur (rien de deviné). Au plus 8 virements (256 essais).
  // relecture : seuls les virements dont le libellé ne dit pas le sens (ni « Web », « Vir Inst vers », « Vir Perm », ni « De ») ;
  // la solution doit être unique en sens ET en lecture des montants ; chaque opération retournée est marquée sensParTotaux
  const virements = ops.filter((o) => /^Virement /i.test(o.libelle) && !/^Virement (Web |Vir Inst vers |Vir Perm|De )/i.test(o.libelle));
  if (!trouve && !sansMontant.length && virements.length && virements.length <= 8 && virements.length + ambigus.length <= 16) {
    const depart = virements.map((o) => o.sens), sols = [];
    for (let k = 1; k < (1 << virements.length) && sols.length < 2; k++) {
      virements.forEach((o, i) => { o.sens = (k >> i) & 1 ? (depart[i] === 'credit' ? 'debit' : 'credit') : depart[i]; });
      const ms = /** @type {any[]} */ (chercher(2));
      for (const m of ms) sols.push({ k, m });
    }
    if (sols.length === 1) { virements.forEach((o, i) => { if ((sols[0].k >> i) & 1) { o.sens = depart[i] === 'credit' ? 'debit' : 'credit'; o.sensParTotaux = true; } else o.sens = depart[i]; }); trouve = sols[0].m; }
    else virements.forEach((o, i) => { o.sens = depart[i]; });
    if (sols.length > 1) return { erreurs: [...erreurs, `relevé du ${nouveau.date} : sens des virements impossible à départager (plusieurs lectures redonnent les totaux)`], operations: [] };
  }
  if (!trouve || sansMontant.length) {
    const d = ops.filter((o) => o.sens === 'debit').reduce((s, o) => s + o.montants[0], 0), c = ops.filter((o) => o.sens === 'credit').reduce((s, o) => s + o.montants[0], 0);
    return { erreurs: [...erreurs, `relevé du ${nouveau.date} : opérations lues (débits ${eur(d)}, crédits ${eur(c)}) ≠ totaux du relevé (${eur(totaux.debit)}, ${eur(totaux.credit)}) : opération mal lue ou sens à ajouter aux règles`], operations: [] };
  }
  const operations = ops.map((o) => ({ date: o.date, libelle: [o.libelle, ...o.detail].join(' / ').slice(0, 200), montant: trouve(o) / 100, sens: o.sens, ...(o.sensParTotaux ? { sensParTotaux: true } : {}) }));
  return { ...(ocr ? { ocr: true } : {}), du: ancien.date, au: nouveau.date, ancien: ancien.c / 100, nouveau: nouveau.c / 100, totaux: { debit: totaux.debit / 100, credit: totaux.credit / 100 }, operations, erreurs };
}

/**
 * Compte de chaque opération : première règle de la configuration dont le motif reconnaît le libellé (et le sens, s'il est donné).
 * @param {any[]} operations sorties de lireReleveCA
 * @param {{ re: string, compte: string, sens?: string, lib?: string, compteLib?: string, tva?: boolean, raisonTva?: string, piece?: boolean, raison?: string }[]} regles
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
      ...(libCompte ? (o.sens === 'debit' ? { debitLib: libCompte } : { creditLib: libCompte }) : {}), aClasser: !r,
      // G4 (15/12) : ligne hors TVA écrite par sa règle (tva: false + raisonTva : exonération, hors champ) ou sans facture
      // (piece: false : prêt, frais de banque, cotisation) : jamais ventilée en HT + TVA (api/_compta_tva_ventes.js)
      ...(r && (r.tva === false || r.piece === false) ? { sansTVA: r.raisonTva || r.raison || 'hors TVA' } : {}) });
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
    const res = await Promise.allSettled(items.map((/** @type {any} */ x) => limiteReleves(() => texteDe(at, { nom: x.name, dossier, modifie: x.lastModifiedDateTime, ocr: true }))));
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
