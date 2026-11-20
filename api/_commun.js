// Base commune des outils LMNP, Mes comptes perso, FCI et Chelsy Invest (20/11, demande de Franck).
// Un chiffre partagé par plusieurs outils est écrit UNE seule fois ici (ou corrigé dans le fichier OneDrive « Données communes »),
// et chaque outil le lit : si Franck change le chiffre, tous les tableaux suivent. Les parts de partage (clés) sont écrites à part.
// Valeurs de départ = lues dans les documents (source notée) ; les corrections de Franck sont gardées dans OneDrive, avec la date.
// (pas d'import de _lmnp.js : l'outil LMNP lit cette base, il faut éviter la boucle entre les deux fichiers)
export const FICHIER = '00 - Claude/Données communes.json';
const G = 'https://graph.microsoft.com/v1.0';
// 20/11 (contre-audit) : lecture OneDrive commune avec l'outil LMNP (module sans dépendance, pas de boucle d'import)
import { cheminApi, lireJsonStrict } from './_jsonsur.js';

export const BASE = {
  // ---------- Clés de partage ----------
  cles: {
    // Montévrain : un seul achat (VEFA 2019, lots 75, 76, 154, 161) et un seul prêt LCL pour 3 lots.
    // Clé = prix d'achat de chaque lot (tableau « PRORATA EMPRUNT MONTEVRAIN » de Fideliance, 18/11/2026).
    montevrain_pret: {
      libelle: 'Prêt LCL Montévrain (intérêts, assurance, capital)',
      source: '01 - Immobilier/11.LMNP/116-Comptabilité & Fiscalité LMNP/Échanges comptables/2026-11-18 - Fideliance - Prorata emprunt Montévrain studio F2 - Compta LMNP.xlsx',
      parts: {
        studio: { poids: 88000, libelle: 'Studio (LMNP)', outil: 'lmnp' },
        f2: { poids: 217000, libelle: 'F2 Pinel (revenus fonciers, perso)', outil: 'perso' },
        parking: { poids: 10000, libelle: 'Parking (revenus fonciers, perso)', outil: 'perso' }
      }
    },
    // Copropriété Montévrain : le syndic envoie UN relevé pour les 4 lots (145/10 000). Tantièmes de chaque lot lus dans le
    // règlement de copropriété Artenova (2019) : F2 lot 75 = 93, studio lot 76 = 38, parkings 154 et 161 = 7 + 7.
    montevrain_copro_generales: {
      libelle: 'Charges de copropriété générales et eau (tantièmes généraux)',
      source: '01 - Immobilier/11.LMNP/114-Montévrain - Studio FM/5 - Commun studio + F2/2 - Copropriété/2019 - MTV Reglement copropriete et EDD Artenova.pdf',
      parts: {
        studio: { poids: 38, libelle: 'Studio (LMNP)', outil: 'lmnp' },
        f2: { poids: 93, libelle: 'F2 Pinel (perso)', outil: 'perso' },
        parking: { poids: 14, libelle: '2 parkings (perso)', outil: 'perso' }
      }
    },
    // Charges du bâtiment C (ascenseur, électricité, chaufferie, chauffage, compteurs) : seulement les 2 logements,
    // dans le rapport de leurs tantièmes du bâtiment C (F2 271, studio 111).
    montevrain_copro_batiment: {
      libelle: 'Charges du bâtiment C et chauffage (tantièmes du bâtiment C)',
      source: '01 - Immobilier/11.LMNP/114-Montévrain - Studio FM/5 - Commun studio + F2/2 - Copropriété/2019 - MTV Reglement copropriete et EDD Artenova.pdf',
      parts: {
        studio: { poids: 111, libelle: 'Studio (LMNP)', outil: 'lmnp' },
        f2: { poids: 271, libelle: 'F2 Pinel (perso)', outil: 'perso' }
      }
    },
    montevrain_copro_parking: {
      libelle: 'Charges du parking en sous-sol',
      source: 'Relevé de charges 2025 du syndic (Matera, 23/10/2026)',
      parts: { parking: { poids: 14, libelle: '2 parkings (perso)', outil: 'perso' } }
    }
  },
  // ---------- Chiffres partagés (par année) ----------
  flux: {
    lcl_montevrain_interets: { libelle: 'Intérêts du prêt LCL Montévrain', cle: 'montevrain_pret', outils: ['lmnp', 'perso'],
      annees: { 2025: 7586.17, 2026: 354.53 }, source: 'Attestation LCL du 30/03/2026 (2025) ; tableau LCL du 03/11/2026 (2026 : prêt sans intérêts jusqu’en novembre, intérêts repris à l’échéance du 07/12)' },
    lcl_montevrain_assurance: { libelle: 'Assurance du prêt LCL Montévrain', cle: 'montevrain_pret', outils: ['lmnp', 'perso'],
      annees: { 2025: 1173.54, 2026: 1059.96 }, source: 'Attestation LCL du 30/03/2026 (2025) ; tableau LCL du 03/11/2026 (2026 : 12 × 88,33 €)' },
    // Dépenses réelles 2025 du relevé Matera (3 508,50 € en tout), regroupées par clé de partage
    copro_montevrain_generales: { libelle: 'Copropriété Montévrain : charges générales et eau', cle: 'montevrain_copro_generales', outils: ['lmnp', 'perso'],
      annees: { 2025: 2134.32 }, source: 'Relevé Matera 2025 : générales 1 084,57 + eau chaude 755,66 + eau froide 294,09' },
    copro_montevrain_batiment: { libelle: 'Copropriété Montévrain : bâtiment C et chauffage', cle: 'montevrain_copro_batiment', outils: ['lmnp', 'perso'],
      annees: { 2025: 1229.39 }, source: 'Relevé Matera 2025 : ascenseur C 129,41 + bâtiment 53,24 + chaufferie 133,04 + chauffage 661,06 + compteurs 252,64' },
    copro_montevrain_parking: { libelle: 'Copropriété Montévrain : parking en sous-sol', cle: 'montevrain_copro_parking', outils: ['perso'],
      annees: { 2025: 144.79 }, source: 'Relevé Matera 2025' },
    loyer_bureau_sm_fci: { libelle: 'Loyer du bureau de Saint-Maurice payé par FCI', de: 'fci', vers: 'lmnp', outils: ['lmnp', 'fci'],
      annees: { 2025: 9588, 2026: 5593 }, source: 'Mail de Fideliance du 26/10/2026 (2025) ; registre LMNP 2026 : 7 × 799 € de janvier à juillet' },
    loyer_bureau_sm_chelsy: { libelle: 'Loyer du bureau de Saint-Maurice payé par Chelsy Invest', de: 'chelsy', vers: 'lmnp', outils: ['lmnp', 'chelsy'],
      annees: { 2025: 2988, 2026: 2490 }, source: 'Mail de Fideliance du 26/10/2026 (2025) ; 249 €/mois de janvier à octobre 2026' },
    gerant_fci_salaire: { libelle: 'Salaire de gérant versé par FCI', de: 'fci', vers: 'perso', outils: ['fci', 'perso'],
      annees: { 2024: 17458, 2025: 2578 }, source: 'Bilan FCI 2025 (Fideliance, 27/04/2026)' },
    gerant_fci_cotisations: { libelle: 'Cotisations du gérant payées par FCI (URSSAF, retraite, prévoyance, mutuelle, CSG)', de: 'fci', vers: 'perso', outils: ['fci', 'perso'],
      annees: { 2025: 26439 }, source: 'Bilan FCI 2025 : 14 559 + 4 116 + 2 917 + 1 746 + 3 101' },
    per_ag2r: { libelle: 'Plan retraite AG2R payé par FCI', de: 'fci', vers: 'perso', outils: ['fci', 'perso'],
      annees: { 2025: 3004.98, 2026: 3688.30 }, source: 'Attestations AG2R ; 599,15 €/mois dès novembre 2026 + prime 2 490 €' }
  }
};

const arrondi = (x) => Math.round(x * 100) / 100;

// Applique les corrections de Franck : { "flux.<id>.annees.<an>": valeur, "cles.<id>.parts.<part>.poids": valeur }
export function fusion(base, modifs = {}) {
  const b = JSON.parse(JSON.stringify(base));
  for (const [chemin, m] of Object.entries(modifs || {})) {
    const v = m && typeof m === 'object' && 'valeur' in m ? m.valeur : m;
    const bouts = String(chemin).split('.');
    if (!cheminValide(bouts)) continue;
    let o = b;
    for (const k of bouts.slice(0, -1)) { if (!o[k] || typeof o[k] !== 'object') o[k] = {}; o = o[k]; }
    const n = typeof v === 'number' ? v : Number(String(v).replace(/[\s\u00a0\u202f]/g, '').replace(',', '.'));
    if (!Number.isFinite(n) || n < 0) continue; // valeur illisible ou négative : on garde le chiffre d'origine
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
    return { base: fusion(BASE, {}), modifs: {}, incomplet: true };
  }
  return { base: fusion(BASE, modifs), modifs };
}
// Franck corrige un chiffre : gardé avec la date et l'ancienne valeur (rien n'est effacé)
export async function modifierCommun(at, chemin, valeurNouvelle, note = '') {
  const bouts = String(chemin || '').split('.');
  if (!cheminValide(bouts)) return { erreur: 'Chiffre inconnu.' };
  const v = Number(String(valeurNouvelle).replace(',', '.').replace(/\s/g, ''));
  if (!isFinite(v) || v < 0) return { erreur: 'Montant illisible.' };
  const { base, modifs } = await lireCommun(at, { strict: true });
  const avant = bouts.reduce((o, k) => (o || {})[k], base);
  modifs[chemin] = { valeur: v, avant: avant ?? null, le: new Date().toISOString(), note: String(note || '').slice(0, 200) };
  const r = await fetch(`${G}${cheminApi(FICHIER)}:/content`, { method: 'PUT', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' }, body: JSON.stringify(modifs, null, 1) });
  if (!r.ok) throw new Error('OneDrive a refusé (' + r.status + ')');
  return { ok: true, chemin, valeur: v, avant: avant ?? null };
}

// ---------- Contrôle de cohérence : le registre LMNP utilise-t-il les mêmes chiffres que la base ? ----------
// ch = chiffres LMNP (montants en centimes, lignes par bien). Rend une ligne par chiffre partagé connu pour l'année.
const CONTROLES = [
  { flux: ['lcl_montevrain_interets'], bien: 'Montévrain', part: 'studio', sens: 'charges', libelle: 'Intérêts du prêt LCL (part du studio)', mots: /int[ée]r[êe]ts?|emprunt|\blcl\b/i, sauf: /assur/i },
  { flux: ['lcl_montevrain_assurance'], bien: 'Montévrain', part: 'studio', sens: 'charges', libelle: 'Assurance du prêt LCL (part du studio)', mots: /assur.{0,30}(pr[êe]t|emprunt|lcl)|(pr[êe]t|emprunt|lcl).{0,30}assur/i },
  { flux: ['copro_montevrain_generales', 'copro_montevrain_batiment'], bien: 'Montévrain', part: 'studio', sens: 'charges', libelle: 'Charges de copropriété (part du studio)', mots: /copro|syndic|matera|\basl\b|appel de fonds/i },
  { flux: ['loyer_bureau_sm_fci'], bien: 'Saint-Maurice', sens: 'recettes', libelle: 'Loyer du bureau payé par FCI', mots: /\bfci\b/i },
  { flux: ['loyer_bureau_sm_chelsy'], bien: 'Saint-Maurice', sens: 'recettes', libelle: 'Loyer du bureau payé par Chelsy Invest', mots: /chelsy|\bci\b/i }
];
export function controleCommun(ch, base, an) {
  const out = [];
  for (const c of CONTROLES) {
    if (!c.flux.some((id) => valeur(base, id, an))) continue;
    const attendu = Math.round(c.flux.reduce((s, id) => s + (c.part ? ((repartir(base, id, an) || {})[c.part] || 0) : valeur(base, id, an)), 0) * 100);
    const b = (ch.biens || []).find((x) => x.nom === c.bien) || {};
    const lignes = (c.sens === 'charges' ? b.lignesCharges : b.lignesRecettes) || [];
    const vues = lignes.filter((l) => { const t = `${l.fournisseur || l.source || ''} ${l.objet || ''} ${l.categorie || ''}`; return c.mots.test(t) && !(c.sauf && c.sauf.test(t)); });
    const registre = vues.reduce((s, l) => s + (c.sens === 'charges' ? (l.deductible || 0) : (l.compte === false ? 0 : l.montant || 0)), 0);
    out.push({ libelle: c.libelle, bien: c.bien, attendu, registre, ecart: registre - attendu, ok: Math.abs(registre - attendu) <= 100, lignes: vues.length });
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
