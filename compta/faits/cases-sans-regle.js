// Lot cases-sans-regle-1 (28/12/2026), choix cases-sans-regle : cases des tableaux 2033 d'une société à l'IS qui n'avaient aucune règle
// de compte. 0 seulement par l'absence de tout compte capable de nourrir la case, report d'une case du 2033-C (jamais un second calcul),
// ou raison qui nomme la pièce à lire. Réglages : config/liasse-cases-sans-regle.json. Fonctions pures, aucune valeur propre à une société.
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);

/** @typedef {{ p: string[], sauf?: string[], quoi: string, lire: string }} Zero */
/** @typedef {{ de: string, zero_seulement?: boolean, p?: string[], quoi?: string, lire: string }} Report */
/** @typedef {{ p: string[], quoi: string, lire: string }} Credit */
export const SANS_REGLE = /** @type {{ zero: Record<string, Zero>, report: Record<string, Report>, raisons: Record<string, string>, effectifs: string[], credits: Record<string, Credit> }} */ (req('../../config/liasse-cases-sans-regle.json'));
for (const k of /** @type {const} */ (['zero', 'report', 'raisons', 'effectifs', 'credits'])) if (!SANS_REGLE || !SANS_REGLE[k]) throw new Error(`config/liasse-cases-sans-regle.json › ${k} absent : cases des tableaux 2033 non jugées`);

/** un compte commence par le préfixe, ou en est le parent (zéros de fin ôtés, ex. 660000 pour 661) @param {string} n @param {string} x */
export const compteVu = (n, x) => { const r = n.replace(/0+$/, ''); return n.startsWith(x) || (r.length > 0 && x.startsWith(r)); };

const SANS_OUVERTURE = 'à-nouveaux absents du journal : soldes anciens non vus';

/**
 * Raisons des cases « zero » et « report » ; une case sans raison est à 0 prouvé (zero) ou suit sa case d'origine (report).
 * @param {{ connus: Iterable<string>, ouvertures: boolean, montant: (id: string) => number, debits: string[] }} e montant = centimes d'une case, avant arrondi ; debits = comptes débités dans l'année (ou crédités en négatif)
 * @returns {{ id: string, raison: string }[]} chaque case rendue est à prouver, sans montant
 */
export function raisonsSansRegle({ connus, ouvertures, montant, debits }) {
  /** @type {{ id: string, raison: string }[]} */ const out = [];
  const liste = [...connus].sort();
  const cites = (/** @type {string[]} */ p, /** @type {string[]} */ sauf = []) => liste.filter((n) => !sauf.some((s) => n.startsWith(s)) && p.some((x) => compteVu(n, x)));
  const nomme = (/** @type {string[]} */ l) => (l.length ? `compte${l.length > 1 ? 's' : ''} ${l.join(', ')} : ` : '');
  for (const [id, z] of Object.entries(SANS_REGLE.zero)) {
    const l = cites(z.p, z.sauf);
    if (l.length) out.push({ id, raison: `${nomme(l)}${z.quoi} ; à lire : ${z.lire}` });
    if (!ouvertures && z.p.some((x) => /^[1-5]/.test(x))) out.push({ id, raison: SANS_OUVERTURE });
  }
  for (const [id, r] of Object.entries(SANS_REGLE.report)) {
    if (!r.zero_seulement) continue;
    const l = cites(r.p || []);
    // un débit et sa contre-écriture en négatif donnent un total nul : tout débit de l'année sur une immobilisation bloque aussi
    if (l.length || montant(r.de) !== 0 || debits.some((n) => /^2[0-7]/.test(n))) out.push({ id, raison: `${nomme(l)}${r.quoi} ; à lire : ${r.lire}` });
    if (!ouvertures) out.push({ id, raison: SANS_OUVERTURE });
  }
  return out;
}

/**
 * Pièce à lire d'un report dont la case d'origine est à prouver ; « sans_montant » : aucun montant montré.
 * @param {(id: string) => string[] | undefined} raisonsDe @returns {{ id: string, raison: string | null, sans_montant: boolean }[]}
 */
export function reportsAProuver(raisonsDe) {
  return Object.entries(SANS_REGLE.report).flatMap(([id, r]) => {
    const l = raisonsDe(id);
    if (!l || !l.length) return [];
    const t = `à lire : ${r.lire}`;
    return [{ id, raison: l.some((x) => x.includes(t)) ? null : t, sans_montant: r.zero_seulement === true }];
  });
}

/**
 * Effectif de la plaquette, en nombre entier : vide sur une page contrôlée = 0 ; null avec sa raison si non comparable.
 * @param {{ etat?: string, nombre?: string } | null | undefined} p @returns {{ nombre: number | null, raison: string | null }}
 */
export function effectifPlaquette(p) {
  const lu = !!p && (p.etat === 'imprime' || p.etat === 'vide-ancre') && typeof p.nombre === 'string';
  if (!lu) return { nombre: null, raison: null };
  const t = /** @type {string} */ (p && p.nombre);
  if (/^\d+$/.test(t)) return { nombre: Number(t), raison: null };
  return { nombre: null, raison: /^\d+,\d+$/.test(t) ? `effectif moyen à virgule (${t}) : non comparé` : 'effectif de la plaquette illisible : non comparé' };
}

/**
 * Lot liasse-cases-d-1, choix cases-d-divers : case à 0 seulement si aucune ligne de l'exercice (à-nouveaux exclus) n'est au crédit d'un
 * compte de ses préfixes (compte parent compris) et qu'aucun statut, réglage à prouver ou alternative n'en cite un ; sinon à prouver.
 * @param {{ ecritures: any[], cites: Iterable<string> }} e ecritures du journal ; cites = comptes des statuts, réglages et alternatives
 * @returns {{ id: string, raison: string }[]} chaque case rendue est à prouver, sans montant
 */
export function raisonsCredits({ ecritures, cites }) {
  /** @type {{ id: string, raison: string }[]} */ const out = [];
  const annee = ecritures.filter((e) => e && e.origine !== 'ouverture');
  /** @type {Set<string>} */ const credites = new Set();
  let illisible = false;
  for (const e of annee) for (const l of (Array.isArray(e.lignes) ? e.lignes : [])) {
    if (!l || !Number.isInteger(l.debit) || !Number.isInteger(l.credit)) { illisible = true; continue; }
    if (l.credit !== 0 || l.debit < 0) credites.add(String(l.compte));
  }
  if (annee.some((e) => !e || !Array.isArray(e.lignes))) illisible = true;
  const autres = [...new Set([...cites].map(String))];
  for (const [id, c] of Object.entries(SANS_REGLE.credits)) {
    const vus = (/** @type {string[]} */ l) => l.filter((n) => c.p.some((x) => compteVu(n, x))).sort();
    const l = [...new Set([...vus([...credites]), ...vus(autres)])].sort();
    if (!annee.length) out.push({ id, raison: `aucune écriture de l'exercice hors à-nouveaux : crédits de l'exercice non vus ; à lire : ${c.lire}` });
    else if (illisible) out.push({ id, raison: `ligne d'écriture illisible : crédits de l'exercice non vus ; à lire : ${c.lire}` });
    else if (l.length) out.push({ id, raison: `compte${l.length > 1 ? 's' : ''} ${l.join(', ')} : ${c.quoi} ; à lire : ${c.lire}` });
  }
  return out;
}
