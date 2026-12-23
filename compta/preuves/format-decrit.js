// Lot 53-format-releve (23/12/2026, action 53 de la feuille de route) : lecteur d'un relevé dont la mise en page est DÉCRITE dans
// config/formats-releves.json (mots imprimés), pour ajouter une banque par une règle et un test, sans nouveau code.
// Rend la même lecture que compta/preuves/releves.js (centimes signés, dates ISO, page), jugée par le même juge. Rien n'est
// deviné : une valeur absente reste absente, une valeur douteuse (sens, chiffre en trop, deux valeurs) est NaN ou va dans
// « refus », que le juge dit.
import { avecAnnee, banqueDuNom, BANQUES, centimes } from './releves.js';

/** montant entier : rien de collé devant (« 1'200,00 » n'est jamais lu 200,00) ni derrière, signe devant ou derrière */
const MONTANT = String.raw`(?<![^\s+(-])([+-] ?)?(\d{1,3}(?:[ .]\d{3})+,\d{2}|\d+,\d{2})(?![\d.,'’])( ?[+-](?!\S))?`;
const DATE = String.raw`\d\d[./]\d\d[./]\d{4}`;
const DATES = /** @type {Record<string, string>} */ ({ 'jj/mm/aaaa': String.raw`\d\d/\d\d/\d{4}`, 'jj.mm.aaaa': String.raw`\d\d\.\d\d\.\d{4}`, 'jj/mm': String.raw`\d\d/\d\d`, 'jj.mm': String.raw`\d\d\.\d\d` });
const ECART = 16; // un montant appartient à une colonne si sa fin est à 16 caractères au plus de la fin du mot d'en-tête (comme releves.js)
const TEXTES = ['source', 'nom', 'periode', 'soldeDebut', 'soldeFin', 'sens', 'dates'];
const LIBRES = ['totaux', 'totalDebit', 'totalCredit', 'debit', 'credit', 'montant', 'sansSigne'];
const motPourMot = (/** @type {string} */ s) => s.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, String.raw`\s+`);
const mot = (/** @type {string} */ s) => new RegExp(String.raw`(?<![\p{L}\p{N}])${motPourMot(s)}(?![\p{L}\p{N}])`, 'u');
const rempli = (/** @type {any} */ v) => typeof v === 'string' && v.trim().length > 0;
const dateIso = (/** @type {string} */ d) => { const [j, m, a] = d.split(/[./]/); return reelle(`${a}-${m}-${j}`); };
const reelle = (/** @type {string|null} */ iso) => { const x = new Date(`${iso}T12:00:00Z`); return iso && !Number.isNaN(x.getTime()) && x.toISOString().slice(0, 10) === iso ? iso : null; };

/** erreurs d'une description, champ nommé @param {Record<string, any>} f @returns {string[]} */
function verifierFormat(f) {
  if (!f || typeof f !== 'object') return ['description absente'];
  const e = [];
  for (const k of TEXTES) if (!rempli(f[k])) e.push(`${k} absent`);
  for (const k of Object.keys(f)) if (![...TEXTES, ...LIBRES].includes(k)) e.push(`champ inconnu ${k}`);
  for (const k of LIBRES) if (f[k] !== undefined && !rempli(f[k])) e.push(`${k} vide`);
  if (rempli(f.periode) && f.periode.split('{date}').length !== 3) e.push('periode : deux « {date} » attendus (début et fin)');
  if (rempli(f.dates) && !Object.hasOwn(DATES, f.dates)) e.push(`dates : ${Object.keys(DATES).join(', ')} seulement`);
  const colonnes = f.sens === 'colonnes';
  if (rempli(f.sens) && !colonnes && f.sens !== 'signe') e.push('sens : « colonnes » ou « signe »');
  for (const k of colonnes ? ['debit', 'credit'] : ['montant']) if (!rempli(f[k])) e.push(`${k} absent (mot de l'en-tête du tableau)`);
  if (f.sansSigne !== undefined && (colonnes || f.sansSigne !== 'credit')) e.push('sansSigne : « credit », avec le sens « signe » seulement');
  const deux = rempli(f.totalDebit) && rempli(f.totalCredit), un = rempli(f.totalDebit) || rempli(f.totalCredit);
  if (rempli(f.totaux) ? un || !colonnes : !deux) e.push('totaux : une ligne « totaux » (sens « colonnes »), ou totalDebit et totalCredit');
  const etiquettes = ['soldeDebut', 'soldeFin', 'totaux', 'totalDebit', 'totalCredit'].filter((k) => rempli(f[k])).map((k) => [k, f[k].trim().replace(/\s+/g, ' ')]);
  for (const [a, x] of etiquettes) for (const [b, y] of etiquettes) if (a !== b && (y.startsWith(x) && (x !== y || a < b))) e.push(`${a} et ${b} : même début, impossibles à distinguer`);
  return e;
}

/** erreurs de toutes les descriptions, format et champ nommés @param {Record<string, any>} formats @returns {string[]} */
export function verifierFormats(formats) {
  const e = [];
  const codes = Object.keys(formats);
  for (const c of codes) {
    if (BANQUES.includes(c)) e.push(`${c} : code déjà pris par une banque lue en code`);
    e.push(...verifierFormat(formats[c]).map((x) => `${c} : ${x}`));
    const nom = formats[c] && formats[c].nom;
    if (!rempli(nom)) continue;
    if (banqueDuNom(nom, {})) e.push(`${c} : nom confondu avec ${banqueDuNom(nom, {})}`);
    for (const d of codes) if (d !== c && rempli(formats[d] && formats[d].nom) && mot(formats[d].nom).test(nom)) e.push(`${c} : nom confondu avec ${d}`);
  }
  return e;
}

/** code du format dont le nom est écrit dans le nom du fichier @param {string} nom @param {Record<string, any>} formats */
export const formatDuNom = (nom, formats) => Object.keys(formats).find((c) => rempli(formats[c].nom) && mot(formats[c].nom).test(nom)) || null;

/** seuls mots admis à côté d'un solde ou d'un total */
const CONNUS = /(?<![\p{L}\p{N}])(?:au|le|du|en|euros?|EUR|solde|d[ée]bit(?:eur|rice)|cr[ée]dit(?:eur|rice))(?![\p{L}\p{N}])|[€:]/giu;

/** @typedef {{ debut: number, fin: number, brut: string, signe: number, de: number, a: number }} Montant signe : −1, +1, 0 (non imprimé), NaN (deux signes) ; de, a : signe compris */
/** @returns {Montant[]} */
function montants(/** @type {string} */ l) {
  return [...l.matchAll(new RegExp(MONTANT, 'g'))].map((m) => {
    const debut = (m.index ?? 0) + (m[1] || '').length;
    const s = [m[1], m[3]].filter(Boolean).map((x) => (x.includes('-') ? -1 : 1));
    return { debut, fin: debut + m[2].length, brut: m[2], signe: s.length > 1 ? NaN : s[0] || 0, de: m.index ?? 0, a: (m.index ?? 0) + m[0].length };
  });
}

/**
 * Lit un relevé d'après sa description.
 * @param {string} brut sortie de « pdftotext -layout »
 * @param {Record<string, any>} f description (config/formats-releves.json)
 * @param {(cle: string, position: number, imprime: string, plus: Record<string, any>) => void} [trace] place de chaque valeur imprimée
 * @returns {Record<string, any>}
 */
export function lireFormatDecrit(brut, f, trace = () => {}) {
  /** @type {any[]} */ const ops = [];
  /** @type {Set<string>} */ const refus = new Set();
  const erreurs = verifierFormat(f);
  if (erreurs.length) return { ops, refus: erreurs.map((x) => `description du format : ${x}`) };
  // espaces insécables et vrai signe moins : même longueur, donc mêmes positions
  const texte = brut.replace(/[\u00a0\u202f]/g, ' ').replace(/\u2212/g, '-');
  const lignes = texte.split('\n');
  const debutLigne = new RegExp(String.raw`^\s*(${DATES[f.dates]})(?![\d./])`);
  const etiquettes = /** @type {[string, RegExp][]} */ (['soldeDebut', 'soldeFin', 'totaux', 'totalDebit', 'totalCredit'].filter((k) => f[k]).map((k) => [k, new RegExp(String.raw`^\s*${motPourMot(f[k])}(?![\p{L}\p{N}])`, 'u')]));

  /** colonnes de l'en-tête : [fin du mot, sens] ; sens 0 = lu sur le signe @returns {[number, number][]|null} */
  const enTete = (/** @type {string} */ l) => {
    if (debutLigne.test(l) || montants(l).length) return null;
    /** @type {[string, number][]} */ const mots = f.sens === 'colonnes' ? [[f.debit, -1], [f.credit, 1]] : [[f.montant, 0]];
    const vus = mots.map(([m, s]) => { const x = mot(m).exec(l); return x ? /** @type {[number, number]} */ ([x.index + x[0].length, s]) : null; });
    return vus.every(Boolean) ? /** @type {[number, number][]} */ (vus) : null;
  };
  const enTetes = /** @type {[number, number][][]} */ (lignes.map(enTete).filter(Boolean));

  /** colonne d'un montant : la plus proche à 16 caractères au plus ; à égale distance = aucune */
  const colonne = (/** @type {Montant} */ a, /** @type {[number, number][]|null} */ h) => {
    const d = (h || []).map(([fin, s]) => ({ s, e: Math.abs(a.fin - fin) })).filter((x) => x.e <= ECART).sort((x, y) => x.e - y.e);
    return d.length && !(d[1] && d[1].e === d[0].e) ? d[0] : null;
  };
  /** sens d'un montant (−1, +1) ou NaN ; un signe imprimé contraire à la colonne ne se tranche pas */
  const sens = (/** @type {Montant} */ a, /** @type {[number, number][]|null} */ h) => {
    if (f.sens === 'signe') return a.signe || (a.signe === 0 && f.sansSigne === 'credit' ? 1 : NaN);
    const c = colonne(a, h);
    if (!c) return a.signe || NaN;
    return a.signe === 0 || a.signe === c.s ? c.s : NaN;
  };

  /** solde ou total, parfois imprimé avant le tableau : tous les en-têtes du relevé doivent donner la même colonne, sinon NaN */
  const colonneSure = (/** @type {Montant} */ a) => {
    const vus = new Set(enTetes.map((h) => colonne(a, h)).filter(Boolean).map((c) => /** @type {any} */ (c).s));
    return vus.size > 1 ? NaN : vus.size ? [...vus][0] : 0;
  };
  const sensSolde = (/** @type {Montant} */ a) => {
    if (f.sens === 'signe') return sens(a, null);
    const c = colonneSure(a);
    return c === 0 ? a.signe || NaN : a.signe === 0 || a.signe === c ? c : NaN;
  };

  // période : même place imprimée partout, sinon rien
  /** @type {Record<string, any>} */ const r = {};
  const reP = new RegExp(f.periode.split('{date}').map(motPourMot).join(String.raw`\s*(${DATE})\s*`), 'gd');
  const periodes = [...texte.matchAll(reP)];
  for (const m of periodes) { const ind = /** @type {any} */ (m).indices; trace('debut', ind[1][0], m[1], {}); trace('fin', ind[2][0], m[2], {}); }
  if (new Set(periodes.map((m) => `${dateIso(m[1])} ${dateIso(m[2])}`)).size === 1) { r.du = dateIso(periodes[0][1]) || undefined; r.au = dateIso(periodes[0][2]) || undefined; }

  /** valeur imprimée plusieurs fois : la même partout, sinon NaN (illisible) */
  const garder = (/** @type {string} */ k, /** @type {number} */ v) => { r[k] = r[k] === undefined || r[k] === v ? v : NaN; };
  /** les deux totaux dans l'ordre des colonnes de l'en-tête */
  const debitPuisCredit = (/** @type {Montant[]} */ a) => (enTetes[0] && enTetes[0][0][0] > enTetes[0][1][0] ? [a[1], a[0]] : a);
  /** ligne de solde ou de total */
  const imprimee = (/** @type {string} */ k, /** @type {string} */ l, /** @type {number} */ apres, /** @type {number} */ o) => {
    const suite = ' '.repeat(apres) + l.slice(apres).replace(new RegExp(String.raw`(?<!\d)${DATE}(?!\d)`, 'g'), (x) => ' '.repeat(x.length));
    if (!/\d/.test(suite)) return;
    const ams = montants(suite);
    const reste = ams.reduce((s, a) => s.slice(0, a.de) + ' '.repeat(a.a - a.de) + s.slice(a.a), suite);
    const cles = k === 'totaux' ? ['totD', 'totC'] : [{ soldeDebut: 'ancien', soldeFin: 'nouveau', totalDebit: 'totD', totalCredit: 'totC' }[k] || ''];
    // un chiffre, un signe ou un mot non reconnu à côté du montant (« DB », « (300,00) »), un montant de plus : illisible
    if (reste.replace(CONNUS, ' ').trim() || ams.length !== cles.length) { for (const c of cles) garder(c, NaN); return; }
    const place = (/** @type {string} */ cle, /** @type {Montant} */ a) => trace(cle, o + a.debut, a.brut, {});
    if (k === 'soldeDebut' || k === 'soldeFin') {
      const [a] = ams, d = /d[ée]bit(eur|rice)/i.test(reste), c = /cr[ée]dit(eur|rice)/i.test(reste);
      const dit = d && c ? NaN : d ? -1 : c ? 1 : 0;
      const s = dit === 0 ? sensSolde(a) : a.signe === 0 || a.signe === dit ? dit : NaN;
      garder(cles[0], s * centimes(a.brut)); place(k === 'soldeDebut' ? 'ancien' : 'nouveau', a);
      return;
    }
    /** total : sa valeur est positive ; colonne ou signe contraires = illisible */
    const total = (/** @type {string} */ cle, /** @type {Montant} */ a, /** @type {number} */ s) => {
      const col = f.sens === 'colonnes' ? colonneSure(a) : 0;
      const contraire = (a.signe !== 0 && a.signe !== s) || (col !== s && (k === 'totaux' || col !== 0));
      garder(cle, contraire ? NaN : centimes(a.brut)); place(cle === 'totD' ? 'total_debit' : 'total_credit', a);
    };
    if (k === 'totaux') { const [d, c] = debitPuisCredit(ams); total('totD', d, -1); total('totC', c, 1); } else total(cles[0], ams[0], k === 'totalDebit' ? -1 : 1);
  };

  /** @type {[number, number][]|null} */ let h = null;
  /** @type {any} */ let cur = null;
  let page = 1, o = 0;
  for (const l of lignes) {
    const sauts = (l.match(/\f/g) || []).length;
    if (sauts) { page += sauts; cur = null; } // le texte de tête d'une page n'est pas la suite d'un libellé
    const debut = o; o += l.length + 1;
    const d = debutLigne.exec(l);
    if (!d) {
      const e = etiquettes.map(([k, re]) => ({ k, m: re.exec(l) })).find((x) => x.m);
      if (e && e.m) { imprimee(e.k, l, e.m[0].length, debut); cur = null; continue; }
      const hh = enTete(l);
      if (hh) { h = hh; cur = null; continue; }
    }
    if (!h) continue;
    const proches = montants(l).map((a) => ({ a, c: colonne(a, h) })).filter((x) => x.c).sort((x, y) => /** @type {any} */ (x.c).e - /** @type {any} */ (y.c).e);
    if (d && proches.length) {
      const { a } = proches[0], s = sens(a, h);
      if (Number.isNaN(s)) refus.add('opération au sens illisible');
      const date = d[1].length > 5 ? dateIso(d[1]) : r.au ? reelle(avecAnnee(d[1], r.au)) : null;
      const libelle = l.slice(d[0].length, a.debut).replace(/[+-] ?$/, '').replace(new RegExp(String.raw`^\s+(?:${DATE}|${DATES[f.dates]})(?=\s)`), '').replace(/\s+/g, ' ').trim();
      cur = { date, montant: s * centimes(a.brut), libelle, page };
      ops.push(cur);
    } else if (cur && l.trim() && !proches.length && l.trim().length < 120) cur.libelle += ` | ${l.replace(/\s+/g, ' ').trim()}`;
    else if (l.trim()) cur = null;
  }
  r.ops = ops;
  if (refus.size) r.refus = [...refus];
  return r;
}
