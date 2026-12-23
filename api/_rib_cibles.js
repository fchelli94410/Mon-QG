// D395 (17/12/2026, « go » écrit de Franck) : compte cible des changements de RIB, calculé, jamais tenu à la main.
// Pour chaque fournisseur (créancier ou payeur) vu dans le pointage, le compte qui doit recevoir ou payer se déduit :
//   1. d'une règle tranchée (config/comptes.json › ciblesRib.regles : ex. abonnements perso, règle Fideliance 2025) ;
//   2. sinon du classement compta : décisions du pointage (statut « décidé », jamais un « par défaut ») toutes d'accord
//      sur une même entité (perso, une société) ou un même bien LMNP ;
// puis du compte dont le « cibleRib » couvre cette entité ou ce bien (décision d'organisation des comptes, sourcée).
// Une cible a TOUJOURS sa source ; sans source (classement absent, mélangé, bien inconnu, aucun compte) : pas de cible, et le
// robot du PC refuse d'ouvrir le site (pc/rib-cible.mjs). Rien de propre à une personne ici : biens, sociétés, comptes et règles
// viennent de config/.
import { createRequire } from 'node:module';
import { LMNP, IDS_SOCIETES, RE_ID_SOCIETE } from './_config.js';
import { cleMarchand } from './_marchands.js';
import { PriveNonLu } from './_prive.js';

const req = createRequire(import.meta.url);
/** Expression d'un bien ; PC sans jeu privé (lot 72i) : null, le nom du bien compte seul. @param {any} b */
const reLue = (b) => { try { return b.reconnaitre; } catch (e) { if (e instanceof PriveNonLu) return null; throw e; } };
const plat = (/** @type {any} */ s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Réglages lus et compilés : comptes avec cibleRib, règles, biens. @param {any} [brut] config/comptes.json (tests) */
export function reglagesCibles(brut) {
  const c = brut || req('../config/comptes.json');
  const comptes = (c.comptes || []).filter((/** @type {any} */ x) => x && x.cibleRib && x.cibleRib.source);
  const regles = ((c.ciblesRib && c.ciblesRib.regles) || []).map((/** @type {any} */ r, /** @type {number} */ i) => {
    if (!r || !r.fournisseur || typeof r.fournisseur.re !== 'string' || !r.entite || !r.source) throw new Error(`comptes.json › ciblesRib.regles[${i}] incomplète (fournisseur.re, entite, source)`);
    const f = r.fournisseur.f === undefined ? 'i' : String(r.fournisseur.f);
    if (/[gy]/.test(f)) throw new Error(`comptes.json › ciblesRib.regles[${i}] : drapeaux g et y interdits (test() instable)`);
    return { re: new RegExp(r.fournisseur.re, f), entite: String(r.entite), bien: r.bien || null, source: String(r.source) };
  });
  const biens = (LMNP.biens || []).filter((/** @type {any} */ b) => b.type === 'bien');
  return { comptes, regles, biens };
}

/**
 * Entité d'une décision du pointage : { entite: 'perso' } | { entite: 'lmnp', bien } | { entite: <société> } | null (illisible).
 * « lmnp » sans bien unique reconnu : bien ''. @param {string} raison @param {any[]} biens
 */
export function entiteDecision(raison, biens) {
  const t = String(raison || '').trim();
  if (/^perso\b/i.test(t)) return { entite: 'perso', bien: null };
  const m = /^lmnp\b\s*:?\s*(.*)$/i.exec(t);
  if (m) {
    // mots entiers seulement (« Charles » n'est pas Arles) , y compris le « reconnaitre » du bien
    const mots = plat(m[1]).split(/[^a-z0-9]+/).filter(Boolean), texte = ` ${mots.join(' ')} `;
    const contient = (/** @type {string} */ x) => { const p = plat(x).split(/[^a-z0-9]+/).filter(Boolean).join(' '); return !!p && texte.includes(` ${p} `); };
    const motEntier = (/** @type {RegExp} */ re) => new RegExp(`(?:^|[^a-z0-9])(?:${re.source})(?![a-z0-9])`, 'i').test(texte);
    const trouves = biens.filter((b) => contient(b.nomCourt) || contient(b.id) || ((re) => re && motEntier(re))(reLue(b))); // rien de reconnu = pas de cible, donc refus
    return { entite: 'lmnp', bien: trouves.length === 1 ? trouves[0].id : '' };
  }
  const m2 = RE_ID_SOCIETE.exec(t);
  const soc = m2 ? IDS_SOCIETES.find((id) => id.toLowerCase() === m2[1].toLowerCase()) : null;
  return soc ? { entite: soc, bien: null } : null;
}

/** Compte dont le cibleRib couvre l'entité (ou le bien). @param {{ entite: string, bien: string | null }} e @param {any[]} comptes */
export function compteDe(e, comptes) {
  const ok = comptes.filter((c) => {
    const r = c.cibleRib;
    if (e.entite === 'perso') return r.perso === true;
    if (e.entite === 'lmnp') return !!e.bien && Array.isArray(r.biens) && r.biens.includes(e.bien);
    return r.societe === e.entite;
  });
  return ok.length === 1 ? ok[0] : null;
}

/**
 * Cible d'un fournisseur. @param {string} fournisseur nom (clé marchand du pointage)
 * @param {any[]} lignes lignes du pointage de ce fournisseur @param {ReturnType<typeof reglagesCibles>} R
 * @returns {{ fournisseur: string, compte: string | null, banque?: string, entite?: string, bien?: string | null, source: string | null, raison?: string }}
 */
export function cibleFournisseur(fournisseur, lignes, R) {
  const avecCompte = (/** @type {any} */ e, /** @type {string} */ sourceEntite) => {
    const c = compteDe(e, R.comptes);
    if (!c) return { fournisseur, compte: null, entite: e.entite, bien: e.bien, source: null, raison: `aucun compte réglé pour ${e.entite}${e.bien ? ' ' + e.bien : ''} (config/comptes.json › cibleRib)` };
    return { fournisseur, compte: c.id, banque: c.nom, entite: e.entite, bien: e.bien, source: `${sourceEntite} ; compte : ${c.cibleRib.source}` };
  };
  // la règle se lit sur le nom donné OU sur les libellés bancaires (la clé marchand de « CANAL+ » est « canal … », sans le +) ;
  // sur les libellés, TOUTES les lignes du groupe doivent la vérifier (la clé « amazon » regroupe Prime Video et les achats)
  const vraies = lignes.filter(Boolean);
  const regle = R.regles.find((r) => r.re.test(fournisseur) || (vraies.length > 0 && vraies.every((l) => r.re.test(String(l.libelle || '')))));
  const partielle = !regle && R.regles.find((r) => vraies.some((l) => r.re.test(String(l.libelle || ''))));
  if (partielle) return { fournisseur, compte: null, source: null, raison: 'règle tranchée vraie pour une partie des lignes seulement : fournisseurs mélangés sous une même clé' };
  if (regle) {
    const contraires = vraies.filter((l) => l.statut === 'décidé' && !l.parDefaut && l.raison && (entiteDecision(l.raison, R.biens) || {}).entite !== regle.entite).length;
    const r = avecCompte({ entite: regle.entite, bien: regle.bien }, regle.source);
    return contraires ? { ...r, raison: `${contraires} décision(s) du pointage contraire(s), la règle tranchée passe avant` } : r;
  }
  const decidees = lignes.filter((l) => l && l.statut === 'décidé' && !l.parDefaut && l.raison);
  if (!decidees.length) return { fournisseur, compte: null, source: null, raison: 'aucune ligne classée (décidée) dans le pointage' };
  const entites = decidees.map((l) => entiteDecision(l.raison, R.biens));
  if (entites.some((e) => !e)) return { fournisseur, compte: null, source: null, raison: 'décision illisible dans le pointage' };
  const cles = [...new Set(entites.map((e) => `${e?.entite}|${e?.bien || ''}`))];
  if (cles.length > 1) return { fournisseur, compte: null, source: null, raison: `classement mélangé (${cles.join(', ')}) : règle à trancher` };
  const e = /** @type {{ entite: string, bien: string | null }} */ (entites[0]);
  if (e.entite === 'lmnp' && !e.bien) return { fournisseur, compte: null, entite: 'lmnp', bien: '', source: null, raison: 'LMNP sans bien unique' };
  return avecCompte(e, `pointage : ${decidees.length} ligne(s) décidée(s) « ${decidees[0].raison} »`);
}

/** Table des cibles de tous les fournisseurs du pointage (lignes groupées par marchand). @param {any[]} lignes @param {any} [R] */
export function tableCibles(lignes, R = reglagesCibles()) {
  /** @type {Map<string, any[]>} */
  const par = new Map();
  for (const l of lignes || []) {
    const f = l.marchand || cleMarchand(l.libelle);
    if (!f) continue;
    if (!par.has(f)) par.set(f, []);
    par.get(f)?.push(l);
  }
  return [...par.entries()].map(([f, ls]) => cibleFournisseur(f, ls, R)).sort((a, b) => a.fournisseur.localeCompare(b.fournisseur));
}

/** Le robot n'ouvre un site que si la cible a un compte ET une source. @param {any} c */
export const cibleAutorisee = (c) => !!(c && c.compte && c.source);
