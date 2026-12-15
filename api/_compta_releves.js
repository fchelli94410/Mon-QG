// D248 (Franck 15/12/2026 12 h 21 : « tout chiffre … une preuve incontestable : pièce + mouvement bancaire ») : relevés de
// versement des plateformes et rapports de la conciergerie, lus dans les dossiers du bien (comme api/_lmnp_nuits.js), mis sous une
// forme unique pour api/_compta_paiements.js › rapprocherLoyers (étape 0) :
//   lignes = [{ payeur, bien, mois, loyer, retenues, versement }] (centimes) ; versements = [{ id, payeur, du, au, centimes }].
// Quel fichier, quel lecteur et quel bien : config/lmnp.json › nuits.<clé> (motif du fichier), nuits.versements.<clé>.type
// (« etablissement », « logement », « rapport »)
// et biens[].nuits.<clé> (identifiant de l'établissement, nom du logement, nom de la propriété). Aucun nom écrit ici (T13, IND1).
// Fichier ou ligne illisible : dit dans erreurs, jamais lu à moitié ; un versement dont une ligne manque ne prouve rien.
import { lireReleveBooking } from './_compta_releve_booking.js';
import { lireReleveAirbnb } from './_compta_releve_airbnb.js';
import { lireRapportConciergerie } from './_compta_releve_conciergerie.js';

const LECTEURS = { etablissement: lireReleveBooking, logement: lireReleveAirbnb };
const plus = (/** @type {string} */ d, /** @type {number} */ n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const moisSuivant = (/** @type {string} */ m) => { const [y, mo] = m.split('-').map(Number); return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`; };
// Délai banque vu sur les relevés 2026 : versement d'une plateforme crédité 0 à 5 jours après sa date ; rapport du mois M de la
// conciergerie versé du 1er au 6 de M + 1 (docs/DECISIONS.md D248). Fenêtres un peu plus larges, montant au centime exigé.
const DELAI = { avant: 1, apres: 7 }, RAPPORT = { du: '01', au: '10' };

/**
 * Pur. lus = { [clé]: [{ nom, res }] } (res = sortie du lecteur) ; rapports = sorties de lireRapportConciergerie ;
 * biens = config/lmnp.json › biens ; regles = config/lmnp.json › nuits.
 * @param {{ lus?: Record<string, {nom: string, res: any}[]>, rapports?: any[], biens: any[], regles: any }} p
 */
export function normaliserReleves({ lus = {}, rapports = [], biens, regles }) {
  /** @type {any[]} */ const lignes = [];
  /** @type {any[]} */ const versements = [];
  /** @type {string[]} */ const erreurs = [];
  const nomDe = (/** @type {any} */ b) => b.nomCourt || b.nom;
  for (const [cle, fichiers] of Object.entries(lus)) {
    const bienDe = (/** @type {string} */ x) => biens.find((b) => b.nuits && Array.isArray(b.nuits[cle]) && b.nuits[cle].includes(x)) || null;
    const vus = new Set();
    for (const { nom, res } of fichiers) {
      erreurs.push(...(res.erreurs || []));
      // même versement dans deux exports : pris une fois (le 1er fichier sans erreur sur lui) ; versement cité par une erreur : pas pris
      const cite = (/** @type {string} */ ref) => new RegExp(`(^|[^\\w])${ref.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\w]|$)`);
      // versement avec d'autres mouvements (ajustement, garantie…) : pas dans loyer − retenues, donc il ne prouve rien (relecture D248)
      const fautifs = new Set((res.versements || []).filter((v) => (res.erreurs || []).some((e) => cite(v.ref).test(String(e))) || (res.autres || []).some((x) => x.ref === v.ref && x.centimes)).map((v) => v.ref));
      for (const v of res.versements || []) {
        if (vus.has(v.ref) || fautifs.has(v.ref)) continue;
        vus.add(v.ref);
        const id = `${cle}|${v.ref}`;
        versements.push({ id, payeur: cle, du: plus(v.date, -DELAI.avant), au: plus(v.date, DELAI.apres), centimes: v.centimes, fichier: nom });
        for (const l of (res.lignes || []).filter((x) => x.ref === v.ref)) {
          const b = bienDe(l.cleBien);
          lignes.push({ payeur: cle, bien: b ? nomDe(b) : null, mois: l.mois, loyer: l.loyer, retenues: l.retenues, versement: id, fichier: nom });
        }
      }
    }
  }
  // Conciergerie : un versement par mois = Σ « montant dû » de tous ses rapports du mois (un rapport illisible = pas de versement)
  const parMois = new Map();
  const types = (regles && regles.versements) || {};
  const cleConc = Object.keys(types).find((k) => types[k] && types[k].type === 'rapport') || null;
  const deja = new Map();
  for (const r of rapports.slice().sort((a, b) => String(a.fichier).localeCompare(String(b.fichier)))) {
    erreurs.push(...(r.erreurs || []));
    const k = `${r.source}|${r.mois}`;
    if (!r.mois) continue;
    // même propriété, même mois : copie identique lue une fois ; montants différents (version corrigée ?) = mois sans versement
    const doublon = `${k}|${r.propriete}`, empreinte = `${r.encaisse}|${r.retenues}|${r.du}`;
    if (deja.has(doublon)) {
      if (deja.get(doublon) !== empreinte) { erreurs.push(`${r.fichier} : deux rapports ${r.mois} de « ${r.propriete} » aux montants différents`); parMois.get(k).ok = false; }
      continue;
    }
    deja.set(doublon, empreinte);
    if (!parMois.has(k)) parMois.set(k, { source: r.source, mois: r.mois, du: 0, ok: true, rs: [] });
    const g = parMois.get(k);
    if ((r.erreurs || []).length || r.du === null || r.encaisse === null || r.retenues === null || !r.source) g.ok = false;
    else { g.du += r.du; g.rs.push(r); }
  }
  for (const g of parMois.values()) {
    const id = `${g.source}|${g.mois}`, m1 = moisSuivant(g.mois);
    if (g.ok && g.du > 0) versements.push({ id, payeur: g.source, du: `${m1}-${RAPPORT.du}`, au: `${m1}-${RAPPORT.au}`, centimes: g.du, fichier: g.rs.map((r) => r.fichier).join(' + ') });
    for (const r of g.rs) {
      const b = cleConc ? biens.find((x) => x.nuits && Array.isArray(x.nuits[cleConc]) && x.nuits[cleConc].includes(r.propriete)) : null;
      lignes.push({ payeur: g.source, bien: b ? nomDe(b) : null, mois: g.mois, loyer: r.encaisse, retenues: r.retenues, versement: g.ok ? id : null, fichier: r.fichier });
    }
  }
  return { lignes: lignes.filter((l) => l.bien), versements, erreurs };
}

/**
 * Lecture OneDrive (serveur), sur le modèle de api/_lmnp_nuits.js › nuitsLMNP (mêmes dossiers, mêmes fichiers).
 * @param {any} at @param {{ an: number, biens?: any[], regles?: any, lister?: Function, telecharger?: Function, textePdf?: Function }} o
 */
export async function relevesVersements(at, o) {
  const { LMNP: CFG } = await import('./_config.js');
  const an = Number(o.an), biens = (o.biens || CFG.biens).filter((/** @type {any} */ b) => b.nuits), regles = o.regles || CFG.nuits || {};
  const lister = o.lister || (async () => {
    const L = await import('./_lmnp.js'), vus = new Map(), erreurs = [];
    for (const b of biens) for (const d of L.dossiersLus(b, an)) {
      const r = await L.fichiersDe(at, d).catch((/** @type {any} */ e) => { if (e.reconnect) throw e; erreurs.push(`${d} : ${e.message}`); return { fichiers: [] }; });
      for (const f of r.fichiers) vus.set(f.id, f);
    }
    return { fichiers: [...vus.values()], erreurs };
  });
  const telecharger = o.telecharger || (async (/** @type {any} */ f) => (await (await import('./_pieces.js')).telechargerParId(at, f)).contenu);
  const textePdf = o.textePdf || (async (/** @type {any} */ buf) => (await import('./_pj.js')).textePDFBrut(buf));
  const { fichiers, erreurs } = await lister();
  /** @type {Record<string, {nom: string, res: any}[]>} */ const lus = {};
  const rapports = [];
  const anDuNom = (/** @type {string} */ n) => { const m = /(20\d\d)/.exec(n); return m ? Number(m[1]) : null; };
  for (const [cle, r] of Object.entries(regles.versements || {})) {
    const m = regles[cle], re = m instanceof RegExp ? m : m && typeof m.re === 'string' ? new RegExp(m.re, 'i') : null;
    if (!re || !r || !r.type) continue;
    const fs = fichiers.filter((/** @type {any} */ f) => re.test(f.nom) && (anDuNom(f.nom) === null || Math.abs(/** @type {number} */ (anDuNom(f.nom)) - an) <= 1))
      .filter((/** @type {any} */ f) => !(r.sauf && new RegExp(r.sauf, 'i').test(f.nom)))
      .sort((/** @type {any} */ a, /** @type {any} */ b) => String(b.nom).localeCompare(String(a.nom))); // export le plus récent d'abord
    const lire = LECTEURS[/** @type {'etablissement'|'logement'} */ (r.type)];
    for (let i = 0; i < fs.length; i += 5) {
      await Promise.all(fs.slice(i, i + 5).map(async (/** @type {any} */ f) => {
        try {
          const buf = await telecharger(f);
          if (lire) (lus[cle] ||= []).push({ nom: f.nom, res: lire(buf.toString('utf8'), f.nom) });
          else if (r.type === 'rapport') { const t = await textePdf(buf); rapports.push(lireRapportConciergerie(t || [], f.nom)); }
        } catch (e) { if (/** @type {any} */ (e).reconnect) throw e; erreurs.push(`${f.nom} : ${/** @type {Error} */ (e).message}`); }
      }));
    }
    if (lus[cle]) lus[cle].sort((a, b) => b.nom.localeCompare(a.nom));
  }
  const n = normaliserReleves({ lus, rapports, biens, regles });
  return { ...n, erreurs: [...erreurs, ...n.erreurs], fichiers: fichiers.length };
}
