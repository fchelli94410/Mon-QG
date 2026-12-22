// Lot A-5a-1 (21/12/2026, feuille de route LMNP, action 25) : part privée d'un bien à usage mixte. Fonction pure.
// Règle et liste FERMÉE des raisons : config/fin-lmnp.json › part_privee (bien, motif de ses libellés au FEC, surface, règle).
//  - lot A25 (22/12/2026) : clé = nuits réellement louées / jours de l'année, en fraction ; aucune clé tant que les nuits du bien (jeu
//    « nuits ») ne sont pas prouvées par le relevé fiscal annuel de chacune de ses plateformes, qu'une nuit est à vérifier, que la surface louée n'a pas
//    de source ou que la règle de clé n'est pas codée ; séjour déclaré sans preuve de date = clé basse (cle) et clé haute (cle_max) ;
//  - la méthode suit le statut du loueur LU en base (jeu « statutbic »), jamais une constante : professionnel = charges communes × clé ;
//    non professionnel = charges communes entières et valeur locative de la période privée ajoutée. Ce module ne modifie aucune charge ;
//  - taux du cabinet : LUS dans les libellés du FEC du bien (motif de config) par les SEULS motifs de taux de la config
//    (part_privee.motifs_taux, avec leur source ; « NN % » seul, comme une TVA à 20 %, n'est pas lu : relecture 1 du lot A-5a-1a), affichés en comparaison seulement (« lu-cabinet »),
//    sans libellé ni montant recopiés ; ils ne deviennent jamais la clé.
import { createRequire } from 'node:module';
import { memeBien } from '../../api/_meme_bien.js';

const req = createRequire(import.meta.url);
const CFG = req('../../config/fin-lmnp.json').part_privee;
export const VERSION_PART_PRIVEE = CFG.version;
// taux imprimés : motifs de config, groupe nommé « taux », testés sur le libellé en minuscules sans accents
const TAUX = /** @type {string[]} */ (CFG.motifs_taux.motifs).map((m) => new RegExp(m, 'gi'));
const simple = (/** @type {any} */ s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const tauxDe = (/** @type {any} */ lib) => TAUX.flatMap((re) => [...simple(lib).matchAll(re)].map((m) => String((m.groups && m.groups.taux) || m[0]).replace(',', '.').replace(' ', '')));

const joursDe = (/** @type {number} */ an) => (Date.UTC(an + 1, 0, 1) - Date.UTC(an, 0, 1)) / 86400000;
const pgcd = (/** @type {number} */ a, /** @type {number} */ b) => { while (b) [a, b] = [b, a % b]; return a; };
/** fraction exacte et réduite @param {number} nuits @param {number} jours */
const cleDe = (nuits, jours) => { const d = pgcd(nuits, jours); return { num: nuits / d, den: jours / d, nuits, jours }; };
/** effet du statut sur les charges ; statut non tranché = aucune méthode @param {any} statut */
function methodeDe(statut) {
  if (!['LMP', 'LMNP'].includes(statut)) return null;
  const pro = statut === 'LMP';
  return { statut, charges: pro ? 'charges communes × clé' : 'charges communes entières', valeur_locative: null, ajout: pro ? null : 'valeur locative de la période privée ajoutée au résultat',
    frais_voyageurs: 'frais propres aux voyageurs déduits en entier', amortissement: 'amortissement pas réduit par ce module', source: 'BOI-BIC-CHAMP-40-20, § 59' };
}

/**
 * @param {{ an: number, bien: string, nuits: { biens: any[] } | null, fec: any[] | null, statut?: any, cfg?: any }} e
 *   nuits : contenu du jeu « nuits » de l'exercice (null = absent) ; statut : contenu du jeu « statutbic » (null = absent) ;
 *   fec : lignes du FEC de l'exercice { cle, date, compte, libelle }
 */
export function partPriveeLmnp({ an, bien, nuits, fec, statut = null, cfg = CFG.biens[bien] }) {
  if (!cfg) throw new Error(`part privée : bien « ${bien} » absent de config/fin-lmnp.json › part_privee.biens`);
  /** @type {string[]} */ const raisons = [];
  const b = nuits && Array.isArray(nuits.biens) ? nuits.biens.find((x) => x && memeBien(String(x.bien), String(cfg.bien_nuits))) : null;
  // relecture : mois couverts par un export ne suffisent pas ; CHAQUE plateforme du bien égale son relevé fiscal annuel, sinon aucune clé
  const preuves = b && Array.isArray(b.preuves_annuelles) && b.preuves_annuelles.length ? b.preuves_annuelles : null;
  const nonProuvees = preuves ? preuves.filter((/** @type {any} */ p) => p.prouvee !== true) : null;
  const jours = joursDe(an), louees = b ? b.nuits_louees : null, aProuver = b && Number.isInteger(b.nuits_a_prouver) ? b.nuits_a_prouver : 0;
  if (!b) raisons.push('nuits-non-rangees');
  else {
    if (!b.complet || nonProuvees === null || nonProuvees.length) raisons.push('nuits-incompletes');
    if (b.rouge || (Array.isArray(b.aVerifier) && b.aVerifier.length) || !Number.isInteger(louees) || louees < 0 || louees + aProuver > jours) raisons.push('nuits-a-verifier');
  }
  if (!cfg.surface || cfg.surface.prouvee !== true || !cfg.surface.source) raisons.push('surface-non-prouvee');
  if (!cfg.regle_cle) raisons.push('regle-cle-non-ecrite');
  else if (cfg.regle_cle !== CFG.regle_codee) raisons.push('regle-cle-non-codee');
  const calculable = !raisons.length;
  // au-delà : la clé est montrée, mais elle reste « à prouver »
  if (aProuver) raisons.push('nuits-a-prouver');
  const st = statut && statut.statut ? statut.statut : null, methode = methodeDe(st && st.statut), l218 = st && st.preuves && st.preuves.liasse_218;
  if (!methode || !l218 || l218.statut === 'a-prouver') raisons.push('statut-loueur-a-prouver');
  if (methode && methode.ajout) raisons.push('valeur-locative-a-prouver');
  if (cfg.pieces_annee) raisons.push('pieces-louees-a-l-annee');
  const motif = new RegExp(cfg.motif_fec, 'i');
  const ecritures = (fec || []).filter((l) => l && String(l.date || '').startsWith(`${an}-`) && motif.test(String(l.libelle || '')))
    .map((l) => ({ cle: l.cle || null, compte: String(l.compte), taux: tauxDe(l.libelle) }))
    .filter((e) => e.taux.length);
  return {
    version: VERSION_PART_PRIVEE, an, bien, regle: CFG.regle, statut: raisons.length ? 'a-prouver' : 'prouvee', cle: calculable ? cleDe(louees, jours) : null, cle_max: calculable ? cleDe(louees + aProuver, jours) : null, methode, raisons,
    nuits: b ? { complet: !!b.complet, prouvees_plancher: Number.isInteger(b.total) ? b.total : null, louees: Number.isInteger(louees) ? louees : null, a_prouver: aProuver, a_fournir: [...new Set([...(nonProuvees || []).map((/** @type {any} */ p) => p.a_fournir).filter(Boolean), ...(Array.isArray(b.aFournir) ? b.aFournir : [])])] } : null,
    surface: cfg.surface || null, pieces_annee: cfg.pieces_annee || null,
    cabinet: { statut: 'lu-cabinet', role: 'comparaison', source: fec ? 'libellés du FEC de l\'exercice' : null, ecritures, taux_lus: [...new Set(ecritures.flatMap((e) => e.taux))] }
  };
}
