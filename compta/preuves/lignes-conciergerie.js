// Lot A26j-5 (étape 26, 24/12/2026) : détail imprimé d'une facture mensuelle de conciergerie, et ce qui est prouvé.
// Règle : config/decisions-compta.json › lmnp-facture-conciergerie-mensuelle. Prouvé = service d'une liste fermée (config/lignes-conciergerie.json),
// facture lue en entier dont les lignes refont le total, mois sûr, payée par un débit unique jamais rendu. Une ligne hors de la liste reste
// à prouver pour son montant ; un doute sur la facture laisse tout à prouver. Limites écrites : un avoir d'après la clôture n'est pas vu ;
// sans bien imprimé, le bien est celui de la configuration. Le texte est celui gardé en base (texte-piece:<empreinte>), jamais relu ailleurs.
// Fonctions pures, centimes. Cas : docs/lancements/LOT-A26j-5.json.
import { createRequire } from 'node:module';
import { finDeMois } from './journal-plateformes.js';

const req = createRequire(import.meta.url);
export const CONFIG_LIGNES = req('../../config/lignes-conciergerie.json');
const MOIS = CONFIG_LIGNES.mois, NOM_MOIS = new RegExp(`\\b(${MOIS.join('|')})\\b(?: (\\d{4})\\b)?`, 'g');
const M = '(\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3})+,\\d\\d|\\d+,\\d\\d) ?€';
const RANGEE = new RegExp(`^\\s*(\\S.*?)\\s{2,}(\\S.*?)\\s{2,}${M}\\s+${M}\\s+(\\d+(?:,\\d+)? ?%|Aucune)\\s+${M}\\s*$`);
const mots = (/** @type {any} */ s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const cents = (/** @type {string} */ s) => Number(s.replace(/[^\d]/g, ''));
const jours = (/** @type {string} */ de, /** @type {string} */ a) => (Date.parse(a) - Date.parse(de)) / 86400000;
const somme = (/** @type {any[]} */ l, /** @type {string} */ k) => l.reduce((s, x) => s + x[k], 0);
/** nombre de passages facturés au même prix (au moins deux, unités entières), sinon 0 : un forfait, pas le remboursement d'une dépense avancée */
const auForfait = (/** @type {string} */ quantite, /** @type {number} */ prix, /** @type {number} */ ht) => { const m = /^(\d+) unités?$/.exec(quantite); return m && Number(m[1]) > 1 && Number(m[1]) * prix === ht ? Number(m[1]) : 0; };
/** montants imprimés derrière une étiquette, dans tout le texte */
const totaux = (/** @type {string} */ t, /** @type {string} */ nom) => [...new Set([...t.matchAll(new RegExp(`${nom}\\s+${M}`, 'g'))].map((m) => cents(m[1])))];

/** mois écrits en toutes lettres (« AAAA-MM », ou « MM » sans année) et années seules d'un texte normalisé @param {string} t */
function dates(t) {
  const mois = [...t.matchAll(NOM_MOIS)].map((m) => `${m[2] ? `${m[2]}-` : ''}${String(MOIS.indexOf(m[1]) + 1).padStart(2, '0')}`);
  return [...mois, ...[...t.matchAll(/\b(20\d\d)\b/g)].map((m) => m[1])];
}

/**
 * Lignes imprimées d'une facture. raison : pourquoi la facture entière reste à prouver ; illisible : rien n'a été lu.
 * @param {string} lecteur nom du lecteur (config/intermediaires.json) @param {any} piece valeur de « texte-piece:<empreinte> »
 * @returns {{ illisible: boolean, raison: string | null, lignes: { libelle: string, ttc: number, service: boolean }[], total: number | null, mois: string | null, titre: string | null, nommes: string[], textes: string[] }}
 */
export function lireLignes(lecteur, piece) {
  const C = Object.hasOwn(CONFIG_LIGNES, String(lecteur)) ? CONFIG_LIGNES[lecteur] : null;
  /** @type {any} */ const vide = { illisible: true, raison: 'détail de la facture non lu', lignes: [], total: null, mois: null, titre: null, nommes: [], textes: [] };
  if (!C || !C.entete || !piece || typeof piece.texte !== 'string' || piece.complet !== true || piece.tronque === true || piece.origine !== 'texte') return vide;
  const t = piece.texte, tout = t.split(/[\n\f]/), debut = tout.findIndex((/** @type {string} */ x) => mots(x) === C.entete), fin = tout.findIndex((/** @type {string} */ x, /** @type {number} */ i) => i > debut && new RegExp(C.fin).test(mots(x)));
  if (debut < 0 || fin < 0) return vide;
  const titres = tout.map((/** @type {string} */ x) => new RegExp(C.titre).exec(mots(x))).filter(Boolean), imprimes = [...new Set(titres.map((/** @type {any} */ m) => (MOIS.includes(m[1]) ? `${m[2]}-${String(MOIS.indexOf(m[1]) + 1).padStart(2, '0')}` : 'illisible')))];
  const suites = [...new Set(titres.map((/** @type {any} */ m) => m[3] || ''))], bas = C.bas_de_page.map((/** @type {string} */ r) => new RegExp(r));
  /** @type {any[]} */ const lignes = [], /** @type {string[]} */ textes = [];
  let achat = false, /** @type {string[]} */ dessus = [], /** @type {any} */ avant = null, /** @type {string | null} */ inconnue = null;
  for (const brut of tout.slice(debut, fin)) {
    const x = mots(brut);
    if (!x || bas.some((/** @type {RegExp} */ r) => r.test(x)) || new RegExp(C.sous_total).test(x)) continue;
    if (x === C.entete) { avant = null; dessus = []; continue; }
    if (C.sections.includes(x) || C.achats.includes(x)) {
      // « ménage » est un titre, et aussi la fin du libellé de la buanderie coupé sur deux lignes
      if (avant && !avant.finie && C.services.includes(`${avant.nom} ${x}`)) { avant.nom = `${avant.nom} ${x}`; avant.finie = true; continue; }
      achat = C.achats.includes(x); avant = null; dessus = []; continue;
    }
    const m = RANGEE.exec(brut);
    if (m) {
      const nom = mots(m[1]); textes.push(nom);
      avant = { nom, quantite: parseInt(m[2], 10), ht: cents(m[4]), taux: m[5] === 'Aucune' ? 0 : Number(m[5].replace(',', '.').replace(/ ?%/, '')), exonere: m[5] === 'Aucune', ttc: cents(m[6]), passages: auForfait(m[2], cents(m[3]), cents(m[4])), achat, douteuse: dessus.length > 0, finie: C.services.includes(nom) };
      lignes.push(avant); dessus = []; continue;
    }
    if (/[€%]/.test(brut)) { inconnue = 'ligne à montant non reconnue sur la facture'; continue; }
    textes.push(x);
    if (C.references.includes(x)) { if (avant) avant.finie = true; dessus = []; continue; }
    if (avant && !avant.finie && C.services.includes(`${avant.nom} ${x}`)) { avant.nom = `${avant.nom} ${x}`; avant.finie = true; continue; }
    if (avant) avant.douteuse = true;
    dessus.push(x);
  }
  // ligne au forfait : plusieurs passages, autant que la ligne qui l'accompagne quand elle est sur la facture
  const auxPassages = (/** @type {any} */ x) => { const avec = C.au_forfait[x.nom]; return avec === undefined || (x.passages > 0 && lignes.every((y) => y.nom !== avec || y.quantite === x.quantite)); };
  const ttc = totaux(t, 'Total TTC'), ht = totaux(t, 'Total HT'), tva = totaux(t, 'Total TVA'), total = ttc.length === 1 ? ttc[0] : null;
  const taux = lignes.some((x) => (x.exonere ? x.ttc !== x.ht : !C.taux.includes(x.taux) || Math.abs(x.ht * (1 + x.taux / 100) - x.ttc) > 2));
  const raison = inconnue || (!lignes.length ? 'aucune ligne lue sur la facture' : total === null ? 'total imprimé absent ou en double' : taux ? 'taux de TVA inconnu ou total de ligne qui n\'en suit pas'
    : somme(lignes, 'ttc') !== total ? 'somme des lignes différente du total de la facture' : ht.length !== 1 || tva.length !== 1 || ht[0] + tva[0] !== total ? 'récapitulatif de la facture qui ne tombe pas juste'
      : imprimes.length > 1 || suites.length > 1 ? 'plusieurs mois imprimés sur la facture' : null);
  return { illisible: false, raison, total, mois: imprimes[0] ?? null, titre: suites.length === 1 ? suites[0] : null, textes: [...textes, ...suites], nommes: [...textes, ...suites].flatMap(dates),
    lignes: lignes.map((x) => ({ libelle: x.nom, ttc: x.ttc, service: C.services.includes(x.nom) && !x.achat && !x.douteuse && auxPassages(x) })) };
}

/**
 * Ce qui est prouvé d'une facture écrite : null = détail non lu (réserves d'avant gardées) ; sinon { raison } pour la facture entière
 * (null = payée et sûre) et le montant des services et des autres lignes.
 * @param {{ facture: any, paiement: any, lu: ReturnType<typeof lireLignes> | null, titres: Set<string>, emission: { avant: number, apres: number }, banque: any[], classement: any[], delai: number, recus: number, ouvertures: any[] | null,
 *   autresBiens: string[], reserves: string[] }} e facture : ligne du jeu ; lu : lireLignes ; titres : fins de titre des factures de la famille ;
 *   delai : jours où un paiement rendu est cherché ; recus : sommes reçues de la conciergerie ; autresBiens : noms des autres biens ; reserves : réserves de fond de la pièce
 * @returns {{ raisons: string[], raison: string | null, services: number, autres: number } | null}
 */
export function preuveFacture(e) {
  const { facture: f, paiement: u, lu } = e, ttc = f.montants.ttc;
  if (!lu || lu.illisible) return null;
  const fin = String(finDeMois(f.periode)), ecart = jours(fin, f.date), [an, mois] = String(f.periode).split('-'), permis = new Set([f.periode, an, mois]);
  const dette = !Array.isArray(e.ouvertures) || e.ouvertures.some((o) => o && /^(401|408|467)/.test(String(o.compte)) && Math.abs((o.credit || 0) - (o.debit || 0)) === ttc);
  const rendu = !!u && [...e.banque, ...e.classement].some((l) => l && l.montant === ttc && jours(u.date, l.date) >= 0 && jours(u.date, l.date) <= e.delai);
  const nomme = (/** @type {string} */ b) => { const n = mots(b); return !!n && lu.textes.some((t) => ` ${t} `.includes(` ${n} `)); };
  const raisons = [
    ...e.reserves,
    lu.raison || (lu.total !== ttc && 'total imprimé différent du total rangé'),
    lu.mois ? lu.mois !== f.periode && 'mois imprimé différent du mois du fichier' : !(ecart >= -e.emission.avant && ecart <= e.emission.apres) && 'aucun mois imprimé, facture émise loin de la fin du mois nommé',
    lu.nommes.some((d) => !permis.has(d)) && 'autre mois ou autre année nommés sur la facture',
    e.autresBiens.some(nomme) && 'autre bien nommé sur la facture',
    lu.titre !== null && e.titres.size > 1 && 'titres différents d\'une facture à l\'autre : autre logement ou autre client possible',
    !u && 'paiement non trouvé ou non unique en banque : dette fournisseur (401) à établir',
    rendu && 'paiement peut-être rendu : crédit du même montant dans les jours qui suivent',
    e.recus > 0 && 'somme reçue de la conciergerie : avoir ou remboursement possible',
    dette && 'à-nouveaux non lus, ou dette ouverte du même montant : paiement ambigu'
  ].filter(Boolean);
  const services = somme(lu.lignes.filter((x) => x.service), 'ttc');
  return { raisons: /** @type {string[]} */ (raisons), raison: raisons.join(' ; ') || null, services, autres: ttc - services };
}

/** jours permis entre la fin du mois et la facture @param {string} lecteur */
export const emissionDe = (lecteur) => CONFIG_LIGNES[lecteur].emission;
