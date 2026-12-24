// Base commune des outils LMNP, Mes comptes perso, FCI et Chelsy Invest (20/11, demande de Franck).
// Un chiffre partagé par plusieurs outils est écrit UNE seule fois ici (ou corrigé dans le fichier OneDrive « Données communes »),
// et chaque outil le lit : si Franck change le chiffre, tous les tableaux suivent. Les parts de partage (clés) sont écrites à part.
// Valeurs de départ = lues dans les documents (source notée) ; les corrections de Franck sont gardées dans OneDrive, avec la date.
// (pas d'import de _lmnp.js : l'outil LMNP lit cette base, il faut éviter la boucle entre les deux fichiers)
export const FICHIER = CONFIG_COMMUN.fichierCorrections;
const G = 'https://graph.microsoft.com/v1.0';
// 20/11 (contre-audit) : lecture OneDrive commune avec l'outil LMNP (module sans dépendance, pas de boucle d'import)
import { cheminApi, lireJsonStrict } from './_jsonsur.js';
import { COMMUN as CONFIG_COMMUN } from './_config.js';
import { siLu } from './_prive.js';

// 04/12 : clés de partage et chiffres partagés (avec leur source) dans config/commun.json (rien d'écrit en dur ici).
export const BASE = siLu(() => CONFIG_COMMUN.base);

const arrondi = (x) => Math.round(x * 100) / 100;

// 04/12 (audit B8) : montant écrit à la française. Accepte « 6 392,50 », « 6.392,00 » (point des milliers + virgule),
// un nombre à point décimal, « 1.234.567 » (plusieurs points = milliers). Refuse « 6.392 » (un point suivi de 3 chiffres :
// 6 392 € ou 6,392 € ?) et tout texte illisible. Rend { n } ou { erreur } (jamais 0 en silence).
const BLANCS = /[\s\u00a0\u202f€]/g;
export function lireMontantFr(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? { n: v } : { erreur: 'Montant illisible.' };
  const s = String(v == null ? '' : v).replace(BLANCS, '');
  if (!s) return { erreur: 'Montant vide.' };
  let t;
  if (/^-?\d{1,3}(\.\d{3})+,\d+$/.test(s)) t = s.replace(/\./g, '').replace(',', '.');      // 6.392,00
  else if (/^-?\d+,\d+$/.test(s)) t = s.replace(',', '.');                                     // 35000,50
  else if (/^-?\d{1,3}\.\d{3}$/.test(s)) return { erreur: `Montant ambigu « ${v} » (un point suivi de 3 chiffres) : écris les milliers avec une espace (6 392) et les décimales avec une virgule (6,392).` };
  else if (/^-?\d{1,3}(\.\d{3}){2,}$/.test(s)) t = s.replace(/\./g, '');                     // 1.234.567
  else if (/^-?\d+(\.\d+)?$/.test(s)) t = s;                                                 // point décimal ou entier
  else return { erreur: `Montant illisible « ${v} ».` };
  return { n: Number(t) };
}

// Applique les corrections de Franck : { "flux.<id>.annees.<an>": valeur, "cles.<id>.parts.<part>.poids": valeur }
// ignorees (facultatif) reçoit les corrections écartées (valeur illisible, ambiguë ou négative) pour qu'elles soient signalées.
export function fusion(base, modifs = {}, ignorees = []) {
  const b = JSON.parse(JSON.stringify(base));
  for (const [chemin, m] of Object.entries(modifs || {})) {
    const v = m && typeof m === 'object' && 'valeur' in m ? m.valeur : m;
    const bouts = String(chemin).split('.');
    if (!cheminValide(bouts)) continue;
    const lu = lireMontantFr(v);
    // valeur illisible, ambiguë ou négative : on garde le chiffre d'origine, et on le dit
    if (lu.erreur || /** @type {number} */ (lu.n) < 0) { ignorees.push({ chemin, valeur: v, raison: lu.erreur || 'Montant négatif.' }); continue; }
    const n = /** @type {number} */ (lu.n);
    let o = b;
    for (const k of bouts.slice(0, -1)) { if (!o[k] || typeof o[k] !== 'object') o[k] = {}; o = o[k]; }
    o[bouts[bouts.length - 1]] = n;
  }
  return b;
}
// Seuls des montants existants peuvent être corrigés (ou une année ajoutée à un chiffre existant)
export function cheminValide(bouts) {
  if (bouts[0] === 'flux') return bouts.length === 4 && !!BASE.flux[bouts[1]] && bouts[2] === 'annees' && /^20\d\d$/.test(bouts[3]);
  if (bouts[0] === 'cles') return bouts.length === 5 && !!(BASE.cles[bouts[1]] || {}).parts && !!BASE.cles[bouts[1]].parts[bouts[3]] && bouts[2] === 'parts' && bouts[4] === 'poids';
  return false;
}

// Part (0 à 1) d'un lot dans une clé
export function part(base, cleId, qui) {
  const c = base.cles[cleId];
  if (!c || !c.parts[qui]) return 0;
  const total = Object.values(c.parts).reduce((s, p) => s + (Number(p.poids) || 0), 0);
  return total ? (Number(c.parts[qui].poids) || 0) / total : 0;
}
// Montant d'un chiffre partagé pour une année (0 si inconnu)
export function valeur(base, id, an) { return Number(((base.flux[id] || {}).annees || {})[an]) || 0; }
// Montant d'un chiffre partagé pour une année, découpé selon sa clé : { studio: …, f2: …, parking: … }
export function repartir(base, id, an) {
  const f = base.flux[id];
  if (!f || !f.cle) return null;
  const total = valeur(base, id, an);
  return Object.fromEntries(Object.keys(base.cles[f.cle].parts).map((q) => [q, arrondi(total * part(base, f.cle, q))]));
}

// ---------- OneDrive ----------
// 20/11 (contre-audit) : lecture pour AFFICHER : si OneDrive ne répond pas, la base par défaut est montrée, signalée
// « incomplet » (les corrections de Franck n'ont pas pu être lues). strict = lecture avant écriture : seul un fichier
// absent (404) permet de partir de zéro, sinon une erreur « lecture » est levée et rien n'est écrit.
export async function lireCommun(at, { strict = false } = {}) {
  let modifs;
  try { modifs = await lireJsonStrict(at, FICHIER); } catch (e) {
    if (e.reconnect || strict) throw e;
    console.warn('commun', e.message);
    return { base: fusion(BASE, {}), modifs: {}, incomplet: true, ignorees: undefined };
  }
  const ignorees = [];
  const base = fusion(BASE, modifs, ignorees);
  return { base, modifs, ...(ignorees.length ? { ignorees } : {}) };
}
// 04/12 (audit M3) : base à AFFICHER dans les écrans FCI, Chelsy et Perso, avec son état. obtenirJeton() rend le jeton
// OneDrive (ou rien). Sans jeton : horsLigne ; lecture en échec : incomplet ; correction écartée : ignorees.
// L'écran le dit au lieu de montrer en silence les chiffres de départ.
export async function baseAffichee(obtenirJeton) {
  try {
    const at = await obtenirJeton();
    if (!at) return { base: BASE, etat: { horsLigne: true } };
    const { base, incomplet, ignorees } = await lireCommun(at);
    return { base, etat: { ...(incomplet ? { incomplet: true } : {}), ...(ignorees ? { ignorees } : {}) } };
  } catch (e) { console.warn('commun', e.message); return { base: BASE, etat: { incomplet: true } }; }
}
// Franck corrige un chiffre : gardé avec la date et l'ancienne valeur (rien n'est effacé)
export async function modifierCommun(at, chemin, valeurNouvelle, note = '') {
  const bouts = String(chemin || '').split('.');
  if (!cheminValide(bouts)) return { erreur: 'Chiffre inconnu.' };
  const lu = lireMontantFr(valeurNouvelle); // 04/12 (audit B8) : « 6.392 » refusé (ambigu), « 6.392,00 » lu 6 392
  if (lu.erreur) return { erreur: lu.erreur };
  const v = /** @type {number} */ (lu.n);
  if (v < 0) return { erreur: 'Montant négatif.' };
  const { base, modifs } = await lireCommun(at, { strict: true });
  const avant = bouts.reduce((o, k) => (o || {})[k], base);
  modifs[chemin] = { valeur: v, avant: avant ?? null, le: new Date().toISOString(), note: String(note || '').slice(0, 200) };
  const r = await fetch(`${G}${cheminApi(FICHIER)}:/content`, { method: 'PUT', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' }, body: JSON.stringify(modifs, null, 1) });
  if (!r.ok) throw new Error('OneDrive a refusé (' + r.status + ')');
  return { ok: true, chemin, valeur: v, avant: avant ?? null };
}

// ---------- Contrôle de cohérence : le registre LMNP utilise-t-il les mêmes chiffres que la base ? ----------
// ch = chiffres LMNP (montants en centimes, lignes par bien). Rend une ligne par chiffre partagé connu pour l'année.
/** @type {Array<{ flux: string[], part?: string, bien: string, sens: string, mots: RegExp, sauf?: RegExp } & Record<string, any>>} */
const CONTROLES = /** @type {any} */ (CONFIG_COMMUN.controles); // config/commun.json (« mots » et « sauf » compilés en expressions)
const ECARTS_EXPLIQUES = siLu(() => CONFIG_COMMUN.ecartsExpliques || []); // écarts acceptés, chacun avec sa cause écrite
export function controleCommun(ch, base, an) {
  const out = [];
  for (const c of CONTROLES) {
    if (!c.flux.some((id) => valeur(base, id, an))) continue;
    const attendu = Math.round(c.flux.reduce((s, id) => s + (c.part ? ((repartir(base, id, an) || {})[c.part] || 0) : valeur(base, id, an)), 0) * 100);
    const b = (ch.biens || []).find((x) => x.nom === c.bien) || {};
    const lignes = (c.sens === 'charges' ? b.lignesCharges : b.lignesRecettes) || [];
    const vues = lignes.filter((l) => { if (l.cloture) return false; /* D260 : écriture de fin d'année, sans argent */ const t = `${l.fournisseur || l.source || ''} ${l.objet || ''} ${l.categorie || ''}`; return c.mots.test(t) && !(c.sauf && c.sauf.test(t)); });
    const registre = vues.reduce((s, l) => s + (c.sens === 'charges' ? (l.deductible || 0) : (l.compte === false ? 0 : l.montant || 0)), 0);
    // 04/12 (règle « zéro écart ») : plus de tolérance d'1 €. Un écart n'est accepté que s'il a sa cause écrite
    // dans config/commun.json (ecartsExpliques : même libellé, même année, même montant en centimes).
    const ecart = registre - attendu;
    const explique = ecart !== 0 ? ECARTS_EXPLIQUES.find((e) => e.libelle === c.libelle && e.an === an && e.ecart === ecart) : null;
    out.push({ libelle: c.libelle, bien: c.bien, attendu, registre, ecart, ok: ecart === 0 || !!explique, ...(explique ? { cause: explique.cause } : {}), lignes: vues.length });
  }
  return out;
}

// Vue lisible pour l'écran « Données communes » : chaque chiffre, ses années, et sa part par outil
export function vueCommun(base) {
  const cles = Object.entries(base.cles).map(([id, c]) => ({ id, libelle: c.libelle, source: c.source,
    parts: Object.entries(c.parts).map(([q, p]) => ({ id: q, libelle: p.libelle, outil: p.outil, poids: p.poids, pourcent: Math.round(part(base, id, q) * 10000) / 100 })) }));
  const flux = Object.entries(base.flux).map(([id, f]) => ({ id, libelle: f.libelle, outils: f.outils, de: f.de || null, vers: f.vers || null, source: f.source, cle: f.cle || null,
    annees: Object.entries(f.annees).map(([an, montant]) => ({ an: Number(an), montant, repartition: f.cle ? repartir(base, id, an) : null })) }));
  return { cles, flux };
}
