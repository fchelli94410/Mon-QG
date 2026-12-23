// Lot A51a (action 51, 23/12/2026) : un test par règle de classement de config/classement.json. Fonctions pures, sans réseau.
//  - exemples : un libellé par branche du motif d'une règle, construit à l'exécution (aucun nom écrit dans les tests) ;
//  - ligneTableau : ce que tests/regles-classement.json fige pour une règle (effet, sens, banques, nombre d'exemples, empreinte du motif) ;
//  - ecarts : différences entre une configuration et le tableau, en identifiants et en rangs seulement, jamais un libellé.
// Le tableau se met à jour À LA MAIN : le message donne la ligne à coller, aucun programme ne le réécrit (sinon il ne prouve plus rien).
import { createHash } from 'node:crypto';
import { classer } from '../compta/preuves/classement.js';
import { partValide } from '../compta/preuves/quote-part.js';

/**
 * Un exemple par branche d'un motif ; écriture inconnue du constructeur = erreur, jamais une branche oubliée.
 * @param {string} motif @returns {string[]}
 */
export function exemples(motif) {
  let i = 0;
  const inconnu = (/** @type {string} */ quoi) => new Error(`écriture de motif inconnue du constructeur d'exemples (${quoi}, position ${i})`);
  /** produit de deux listes de morceaux @param {string[]} a @param {string[]} b */
  const suite = (a, b) => a.flatMap((x) => b.map((y) => x + y));
  function branches() {
    /** @type {string[]} */ const out = [];
    for (;;) { out.push(...sequence()); if (motif[i] !== '|') return out; i++; }
  }
  function sequence() {
    let s = [''];
    while (i < motif.length && motif[i] !== '|' && motif[i] !== ')') s = suite(s, repete(morceau()));
    return s;
  }
  function repete(/** @type {string[]} */ x) {
    const q = motif[i];
    if (q === '?') { i++; if (motif[i] === '?') throw inconnu('??'); return [...x, '']; }
    if (q === '*' || q === '+') { i++; if (motif[i] === '?') throw inconnu(`${q}?`); return q === '*' ? [''] : x; }
    if (q !== '{') return x;
    const m = /^\{(\d+)\}/.exec(motif.slice(i));
    if (!m) throw inconnu('{');
    i += m[0].length;
    return x.map((y) => y.repeat(Number(m[1])));
  }
  function morceau() {
    const c = motif[i++];
    if (c === '(') {
      const exclusion = motif.startsWith('?!', i);
      if (exclusion || motif.startsWith('?:', i)) i += 2; else if (motif[i] === '?') throw inconnu('(?');
      const r = branches();
      if (motif[i++] !== ')') throw inconnu('parenthèse ouverte');
      return exclusion ? [''] : r;
    }
    if (c === '[') {
      const m = /^(\^?)((?:\\.|[^\]\\])+)\]/.exec(motif.slice(i));
      if (!m) throw inconnu('[');
      i += m[0].length;
      if (m[1]) return ['x'];
      if (/\\|-/.test(m[2])) throw inconnu('[ avec suite');
      return [...m[2]];
    }
    if (c === '\\') {
      const e = motif[i++];
      const connus = /** @type {Record<string, string>} */ ({ d: '1', S: 'x', w: 'a', s: ' ', b: '' });
      if (e in connus) return [connus[e]];
      if (/[a-z0-9]/i.test(e || '')) throw inconnu(`\\${e}`);
      return [e];
    }
    if (c === '^' || c === '$') return [''];
    if (c === '.') return ['x'];
    if ('*+?{'.includes(c)) throw inconnu(c);
    return [c];
  }
  const r = branches();
  if (i < motif.length) throw inconnu('parenthèse fermée en trop');
  return r;
}

const CLES_REGLE = ['id', 'libelle', 'source', 'categorie', 'sens', 'comptes', 'contrat'];
const CLES_EFFET = ['type', 'compte', 'bien', 'pret', 'source', 'quotePart', 'jambe'];

/** ligne du tableau pour une règle ; clé inconnue = erreur @param {any} r @param {any} cfg */
export function ligneTableau(r, cfg) {
  const k = r.categorie || {};
  const autres = [...Object.keys(r).filter((c) => !CLES_REGLE.includes(c)), ...Object.keys(k).filter((c) => c !== 'raison' && !CLES_EFFET.includes(c))];
  if (autres.length) throw new Error(`clé inconnue du tableau : ${autres.join(', ')}`);
  if ('sens' in r && !['debit', 'credit'].includes(r.sens)) throw new Error('sens écrit autrement que debit ou credit');
  if ('comptes' in r && !(Array.isArray(r.comptes) && r.comptes.length && r.comptes.every((/** @type {any} */ c) => typeof c === 'string' && c))) throw new Error('banques écrites autrement qu\'en liste');
  // l'erreur d'origine recopie le motif : seul l'identifiant de la règle est dit
  try { new RegExp(r.libelle, 'i'); } catch { throw new Error('motif illisible'); }
  return { id: r.id, sens: r.sens || 'les deux', comptes: r.comptes || 'toutes', effet: Object.fromEntries(CLES_EFFET.filter((c) => c in k).map((c) => [c, k[c]])),
    ...(r.contrat ? { contrat: r.contrat } : {}), ...(k.quotePart ? { quotePartProuvee: Boolean(partValide((cfg.quotesParts || {})[k.quotePart])) } : {}),
    exemples: exemples(r.libelle).length, motif: createHash('sha256').update(r.libelle).digest('hex').slice(0, 16) };
}

/** exemples d'une règle, avec le contexte écrit au tableau quand l'exemple nu ne convient pas à son motif @param {any} r @param {any} tableau */
export function exemplesDe(r, tableau) {
  const ctx = new Map(tableau.contextes.filter((/** @type {any} */ c) => c.regle === r.id).map((/** @type {any} */ c) => [c.rang, c.apres]));
  return exemples(r.libelle).map((e, rang) => e + (ctx.get(rang) || ''));
}

const SENS = /** @type {const} */ ([['debit', -100], ['debit', -1], ['debit', -98765432], ['credit', 100], ['credit', 1], ['credit', 98765432]]); // centimes inventés : petit, moyen, grand

/** effet attendu d'une ligne du tableau, tel que classer() le rend : quote-part non prouvée = pièce attendue qui garde la règle @param {any} x */
export const effetRendu = (x) => (x.quotePartProuvee === false ? { type: 'piece', lmnp: x.effet } : x.effet);
const canon = (/** @type {any} */ v) => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
/** catégorie sans sa raison (texte libre) @param {any} k */
const sansRaison = (k) => { if (!k) return k; const { raison: _r, ...reste } = k; return reste.lmnp ? { ...reste, lmnp: sansRaison(reste.lmnp) } : reste; };
/**
 * Règle rendue par classer() pour chaque exemple, dans chaque sens et sur chaque banque.
 * @param {any} cfg @param {any} tableau @param {string[]} banques
 */
export function essais(cfg, tableau, banques) {
  /** @type {{ regle: string, rang: number, sens: string, banque: string, permis: boolean, rendue: string | null, effet: string }[]} */ const out = [];
  for (const r of cfg.regles) {
    exemplesDe(r, tableau).forEach((libelle, rang) => {
      for (const [sens, montant] of SENS) for (const banque of banques) {
        const permis = (!r.sens || r.sens === sens) && (!r.comptes || r.comptes.includes(banque));
        const c = classer({ compte: banque, montant, libelle }, cfg);
        out.push({ regle: r.id, rang, sens, banque, permis, rendue: c.regle, effet: canon(sansRaison(c.categorie)) });
      }
    });
  }
  return out;
}

const cle = (/** @type {any} */ x) => `${x.regle} n° ${x.rang}, ${x.sens}, pris par ${x.par}`;
/**
 * Écarts entre la configuration et le tableau (vide = tout est couvert).
 * @param {any} cfg @param {any} tableau @param {string[]} banques @returns {string[]}
 */
export function ecarts(cfg, tableau, banques) {
  /** @type {string[]} */ const e = [];
  const attendues = new Map(tableau.regles.map((/** @type {any} */ x) => [x.id, x])), ids = cfg.regles.map((/** @type {any} */ r) => r.id);
  for (const r of cfg.regles) {
    let ici;
    try { ici = ligneTableau(r, cfg); } catch (x) { e.push(`règle ${r.id} : ${/** @type {Error} */ (x).message}`); continue; }
    const la = attendues.get(r.id);
    const aide = `à coller dans tests/regles-classement.json, à la même place que dans config/classement.json, après avoir écrit à la main un libellé attendu dans tests/compta-lotA51a.test.js : ${JSON.stringify(ici)}`;
    if (!la) { e.push(`règle ${r.id} sans test ; ligne ${aide}`); continue; }
    const cles = [...new Set([...Object.keys(ici), ...Object.keys(la)])].filter((c) => JSON.stringify(/** @type {any} */ (ici)[c]) !== JSON.stringify(la[c]));
    if (cles.includes('quotePartProuvee')) e.push(`règle ${r.id} : l'état de la quote-part « ${r.categorie.quotePart} » a changé ; changer la ligne seulement après la preuve`);
    else if (cles.length) e.push(`règle ${r.id} changée (${cles.join(', ')}) ; ligne ${aide}`);
  }
  for (const id of attendues.keys()) if (!ids.includes(id)) e.push(`ligne du tableau sans règle : ${id}`);
  if (new Set(tableau.regles.map((/** @type {any} */ x) => x.id)).size !== tableau.regles.length) e.push('règle en double dans le tableau');
  if (!e.length && ids.join() !== [...attendues.keys()].join()) e.push('ordre des règles changé : la première qui convient gagne');
  if (e.length) return e; // les exemples n'ont de sens que sur des règles connues
  for (const r of cfg.regles) exemplesDe(r, tableau).forEach((x, rang) => { if (!new RegExp(r.libelle, 'i').test(x)) e.push(`règle ${r.id} : l'exemple n° ${rang} ne convient pas à son motif (contexte à écrire dans « contextes »)`); });
  /** @type {Map<string, string[]>} */ const prises = new Map();
  const effets = new Map(tableau.regles.map((/** @type {any} */ x) => [x.id, canon(effetRendu(x))])), faux = new Set();
  for (const x of essais(cfg, tableau, banques)) {
    if (x.permis && x.rendue !== x.regle) { const c = cle({ ...x, par: x.rendue }); prises.set(c, [...new Set([...(prises.get(c) || []), x.banque])]); }
    if (x.rendue !== null && x.effet !== effets.get(x.rendue)) faux.add(`règle ${x.rendue} : effet rendu différent du tableau (${x.sens}, banque ${x.banque})`);
    if (!x.permis && x.rendue === x.regle) e.push(`règle ${x.regle} rendue hors de son sens ou de ses banques`);
  }
  e.push(...faux);
  const connues = new Map(tableau.cachees.map((/** @type {any} */ x) => [cle(x), (x.banques === 'toutes' ? banques : x.banques).join()]));
  for (const [c, b] of prises) if (connues.get(c) !== b.join()) e.push(`exemple caché par une règle placée avant : ${c}, banques ${b.join(', ')}`);
  for (const c of connues.keys()) if (!prises.has(c)) e.push(`exemple caché qui ne l'est plus : ${c}`);
  return e;
}
