// Lot tva-plateformes-1 (24/12/2026, action 56) : TVA des frais des plateformes sans jeu de factures (config/taxe-tva.json ›
// tva.autoliquidation.non_juges), jugée réservation par réservation d'après la facture de frais gardée en texte. AUCUNE écriture n'en vient :
//  - facture au nom du loueur, TVA française facturée au taux normal, total = frais de l'export au centime : rien à écrire (CGI art. 283, 3) ;
//  - facture sans TVA : elle serait due par le destinataire (CGI art. 283, 2), dite et jamais écrite ici ;
//  - aucune facture : papier à fournir, dit avec le bien, la date, la réservation et le montant des frais.
// Un doute laisse la famille incomplète. Fonctions pures, montants en centimes. Cas : docs/lancements/LOT-tva-plateformes-1.json.
import { createRequire } from 'node:module';
import { MASQUE } from '../../api/_secret.js';
import { PAYOUT, bienDeAnnonce } from '../faits/airbnb.js';

const req = createRequire(import.meta.url);
const SOURCES = req('../../config/intermediaires.json').sources;
const entier = (/** @type {any} */ n) => Number.isSafeInteger(n);
const parTexte = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);

const EUROS = '(-?\\d[\\d .\\u00a0\\u202f]*,\\d\\d) €(?: EUR)?(?: \\([^)\\n]*\\))?', TROIS = `${EUROS}\\s+${EUROS}\\s+${EUROS}\\s*$`;
const centimes = (/** @type {string} */ s) => Number(s.replace(/[^\d-]/g, ''));
const montants = (/** @type {RegExpMatchArray} */ m) => { const [base, tva, total] = m.slice(-3).map(centimes); return { base, tva, total }; };
/** taux imprimé en centièmes de point, 0 si « -- », null si illisible @param {string} s */
const tauxLu = (s) => { const m = /^(\d{1,2})(?:,(\d))? ?%$/.exec(s); return s === '--' ? 0 : m ? Number(m[1]) * 100 + Number(m[2] || 0) * 10 : null; };
/** un seul motif dans le texte, sinon null @param {string} t @param {RegExp} re @returns {RegExpMatchArray | null} */
const seul = (t, re) => { const l = [...t.matchAll(re)]; return l.length === 1 ? l[0] : null; };

/** présentations de la facture de frais d'Airbnb : { reservation, annee, numero, tete, pays, taux, base, tva, total } ou null si autre chose est imprimé */
const PRESENTATIONS = {
  airbnb: [
    (/** @type {string} */ t) => {
      const n = seul(t, /Facture hôte #(\d+)/g), r = seul(t, /^\S+, \S+ \d{1,2}, (\d{4})\s{2,}([A-Z0-9]{8,12})(?:\s|$)/gm), p = seul(t, /^Pays de facturation de la TVA\s+Taux de TVA\s*\n(\S+)\s{2,}(\S+)\s*$/gm), m = seul(t, new RegExp(`^\\s*${TROIS}`, 'gm'));
      return n && r && p && m && /Total des frais de service/.test(t) ? { reservation: r[2], annee: r[1], numero: n[1], tete: t.split(/Date de la prestation/)[0], pays: p[1] === 'France', taux: tauxLu(p[2]), numeroTva: false, ...montants(m) } : null;
    },
    (/** @type {string} */ t) => {
      const r = seul(t, /pour la réservation ([A-Z0-9]{8,12}) du (\d{4})-\d\d-\d\d/g), m = seul(t, new RegExp(`^\\s*([A-Z]{2})\\s{2,}(--|\\d{1,2}(?:,\\d)? ?%)\\s{2,}\\S[^€\\n]*?\\s${TROIS}`, 'gm')), s = seul(t, new RegExp(`Sous-total\\s+${EUROS}\\s*$`, 'gm'));
      if (!/Numéro de facture :/.test(t) || !r || !m || !s || centimes(s[1]) !== centimes(m[5])) return null;
      return { reservation: r[1], annee: r[2], numero: null, tete: t.split(/^Description/m)[0], pays: m[1] === 'FR', taux: tauxLu(m[2]), numeroTva: !/Numéro de TVA:\s*--/.test(t), ...montants(m) };
    },
  ],
};
/** n° de TVA français imprimé, avec ou sans séparateur : celui du preneur, l'émetteur étant étranger */
const TVA_FR = /\bFR[ .-]?[0-9A-Z]{2}[ .-]?\d{3}[ .-]?\d{3}[ .-]?\d{3}\b/;

/** factures de frais lues parmi les textes gardés @param {any[]} textes @param {string} pf @param {{ nomDeFacture: Function, adresseeAu: Function }} outils @param {any} loueur */
function facturesDeFrais(textes, pf, outils, loueur) {
  const lues = /** @type {any[]} */ ([]); let illisibles = 0;
  for (const { texte: t } of (textes || []).filter(Boolean)) {
    if (!t || !outils.nomDeFacture(t.nom, pf)) continue;
    const sain = t.origine === 'texte' && t.complet === true && t.tronque === false && typeof t.texte === 'string' && !t.texte.includes(MASQUE) && !t.texte.includes('=== Lu par OCR ===');
    const trouvees = sain ? (PRESENTATIONS[/** @type {'airbnb'} */ (pf)] || []).map((lire) => lire(t.texte)).filter(Boolean) : [], f = /** @type {any} */ (trouvees[0]);
    if (trouvees.length !== 1 || ![f.base, f.tva, f.total].every(entier)) { illisibles += 1; continue; }
    lues.push({ ...f, id: f.numero ?? t.texte.replace(/\s+/g, ' ').trim(), numeroTva: f.numeroTva || TVA_FR.test(t.texte), adressee: outils.adresseeAu(f.tete, loueur) });
  }
  return { lues, illisibles };
}

/** même facture rangée deux fois = tout ce qui est jugé est identique ; un seul élément différent en fait une autre */
const sansDoublon = (/** @type {any[]} */ l) => [...new Map(l.map((f) => [JSON.stringify([f.id, f.annee, f.base, f.tva, f.total, f.taux, f.pays, f.adressee, f.numeroTva]), f])).values()];
/** la facture ne porte aucune TVA */
const sansTva = (/** @type {any} */ f) => f.taux === 0 && f.tva === 0;

/** pourquoi la TVA de cette réservation n'est pas jugée, ou null = facturée par la plateforme @param {any} r réservation @param {any[]} fs ses factures, sans doublon @param {number} taux taux normal, en pour cent */
function refus(r, fs, taux) {
  if (!entier(r.frais) || r.frais < 0) return 'frais illisibles ou négatifs dans l\'export : TVA à juger à la main';
  if (r.frais === 0) return 'frais qui s\'annulent dans l\'export : TVA à juger à la main';
  if (!fs.length) return 'facture de frais à fournir : aucune facture rangée pour cette réservation, TVA non jugée';
  if (fs.length > 1) return 'plusieurs factures de frais pour cette réservation : à trancher';
  const [f] = fs, ecart = f.total === r.frais ? '' : ` ; total de la facture différent des frais de l'export, écart de ${Math.abs(f.total - r.frais)} centime(s)`;
  if (f.base <= 0 || f.total <= 0 || f.tva < 0) return 'avoir ou total nul : à trancher';
  if (f.base + f.tva !== f.total) return 'base et TVA imprimées différentes du total : à prouver';
  if (sansTva(f)) return f.adressee ? `facture sans TVA au nom du loueur : TVA due par le preneur, pas écrite, à juger à la main${ecart}` : `facture sans TVA adressée à un autre que le loueur : TVA à juger à la main, elle serait due par ce destinataire s'il est assujetti${ecart}`;
  if (!f.pays || f.taux !== taux * 100 || f.tva !== Math.round(f.base * taux / 100)) return 'TVA imprimée différente du taux normal français : à prouver';
  if (f.numeroTva) return 'n° de TVA du preneur imprimé, ou pas lu, sur la facture : à prouver';
  if (!f.adressee) return 'facture adressée à un autre que le loueur, ou destinataire pas reconnu : à prouver';
  return ecart ? `à prouver${ecart}` : null;
}

/** réservations de l'exercice et leurs frais, additionnés par réservation @param {any[]} lignes [{ reservation, bien, date, frais, type }] @param {any} types types de ligne de la plateforme, ou rien */
function reservations(lignes, types) {
  /** @type {Map<string, any>} */ const m = new Map();
  for (const l of lignes) {
    if (types && Object.hasOwn(types, String(l.type)) && !types[String(l.type)].frais && l.frais == null) continue; // régularisation : jamais de frais imprimés
    const k = l.reservation ? String(l.reservation) : `sans numéro ${m.size + 1}`, r = m.get(k) || { reservation: k, bien: String(l.bien ?? '?'), date: String(l.date ?? '?'), frais: 0, mouvement: false };
    if (l.frais !== 0) r.mouvement = true;
    r.frais = entier(l.frais) && r.frais !== null ? r.frais + l.frais : null;
    m.set(k, r);
  }
  return [...m.values()].filter((r) => r.mouvement).sort((a, b) => parTexte(`${a.date}|${a.reservation}`, `${b.date}|${b.reservation}`));
}

/** lignes de l'export d'un autre profil dont le séjour finit dans l'exercice ; une ligne qu'on ne sait pas dater, nommer ou lire rend une raison
 * @param {any} x { bien, annonce, faits } @param {number} an @param {any} source réglage de la plateforme */
function autreProfil(x, an, source) {
  const raisons = /** @type {string[]} */ ([]), lignes = /** @type {any[]} */ ([]);
  for (const [, v] of x.faits || []) {
    const c = v.champs;
    if (c.type === PAYOUT || (/^\d{4}-\d\d-\d\d$/.test(String(c.fin)) && !c.fin.startsWith(`${an}-`))) continue;
    if (!c.fin) raisons.push('export de l\'autre profil : ligne sans date de fin lisible');
    else if (!Object.hasOwn(source.types, String(c.type)) || v.devise !== source.devise) raisons.push('export de l\'autre profil : type de ligne ou devise inconnus');
    else if (bienDeAnnonce({ [x.bien]: x.annonce }, v.libelle_imprime) !== x.bien) raisons.push('export de l\'autre profil : annonce inconnue de la configuration');
    else lignes.push({ reservation: v.reference, bien: x.bien, date: v.date, frais: c.frais_service, type: c.type });
  }
  return { raisons: [...new Set(raisons)], lignes };
}

/**
 * Une famille par plateforme : ce qui est jugé, ce qui manque ; jamais une écriture.
 * @param {string} pf plateforme @param {{ an: number, taux: number, jeu: any, textes: any[], loueur: any, autres: { bien: string, annonce: string, faits: any[] }[] | null | undefined }} e
 *   jeu : jeu des réservations ; autres : exports des autres profils, null = l'un manque @param {{ nomDeFacture: Function, adresseeAu: Function }} outils
 */
export function fraisPlateforme(pf, e, outils) {
  const v = e.jeu && e.jeu.valeur, raisons = /** @type {string[]} */ ([]), ecartees = /** @type {any[]} */ ([]), non = (/** @type {string} */ source, /** @type {any} */ montant, /** @type {string} */ raison) => ecartees.push({ famille: pf, source, montant: entier(montant) ? montant : null, raison });
  const fin = (/** @type {string} */ etat, lignes = 0) => ({ f: { famille: pf, etat, raisons, lignes, ecrites: 0, base: 0, tva: 0, ecartees: ecartees.length }, ecartees });
  if (!v) { raisons.push('jeu des réservations absent : TVA des frais non jugée'); return fin('absente'); }
  if (!Array.isArray(v.lignes) || !Array.isArray(v.a_prouver)) { raisons.push('jeu des réservations illisible : TVA des frais non jugée'); return fin('refusee'); }
  if (v.a_prouver.length) raisons.push(`lignes à prouver dans le jeu des réservations : ${v.a_prouver.length}`);
  if (e.autres === null) raisons.push('export de l\'autre profil absent ou illisible : ses frais ne sont pas jugés');
  const source = SOURCES.find((/** @type {any} */ s) => s.id === pf), autres = (e.autres || []).map((x) => autreProfil(x, e.an, source));
  for (const x of autres) raisons.push(...x.raisons);
  const resas = reservations([...v.lignes, ...autres.flatMap((x) => x.lignes)], source && source.types);
  const { lues, illisibles } = facturesDeFrais(e.textes, pf, outils, e.loueur), connues = new Set(resas.map((r) => r.reservation));
  for (const r of resas) {
    const raison = refus(r, sansDoublon(lues.filter((f) => f.reservation === r.reservation)), e.taux);
    if (raison) non(`${r.bien}|${r.date}|${r.reservation}`, r.frais, raison);
  }
  // facture d'une réservation hors des exports : sans effet seulement si sa TVA est bien facturée
  for (const f of sansDoublon(lues.filter((x) => !connues.has(x.reservation) && x.annee === String(e.an)))) {
    const raison = f.total > 0 ? refus({ frais: f.total }, [f], e.taux) : 'avoir ou total nul : à trancher';
    if (raison) non(`?|${f.annee}|${f.reservation}`, f.total, `facture dont la réservation n'est pas dans les exports de l'exercice ; ${raison}`);
  }
  if (illisibles) non('?', null, `${illisibles} facture(s) de la plateforme rangée(s) mais pas lue(s) : texte incomplet ou présentation inconnue`);
  const aFournir = ecartees.filter((x) => x.raison.startsWith('facture de frais à fournir')).length;
  if (aFournir) raisons.push(`factures de frais à fournir : ${aFournir}, voir la liste`);
  if (ecartees.length > aFournir) raisons.push(`TVA des frais à juger ou à prouver : ${ecartees.length - aFournir}, voir la liste`);
  return fin(raisons.length ? 'incomplete' : 'complete', resas.length);
}
