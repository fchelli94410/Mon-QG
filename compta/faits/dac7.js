// Lot e40-2 (23/12/2026, action 40 de la feuille de route refaire-zero) : MONTANTS des relevés fiscaux annuels DAC7 des
// plateformes (contrepartie, commissions, taxes retenues, nombre de transactions, par bien et par trimestre), rangés en faits
// « dac7 ». Lecteur à part : compta/faits/releves-nuits.js (nuits et séjours du même relevé, fil LMNP) n'est pas modifié.
// Les fichiers sont ceux de config/intermediaires.json › piecesNuits de sorte « annuel », listés et lus une fois par
// api/_compta_pieces_nuits.js (lecteur injecté par api/_compta_faits_cases40.js).
// Définition (directive (UE) 2021/514, annexe V, section I, « contrepartie ») : la contrepartie est nette des frais, commissions
// et taxes retenues par la plateforme ; le revenu brut d'un bloc « économie collaborative » de la déclaration = contrepartie +
// commissions + taxes retenues (vérifié sur deux vrais relevés au centime, lot e40-2).
// Valeurs IMPRIMÉES seulement, en centimes. Les noms, dates de naissance, numéros fiscaux et comptes ne sont JAMAIS gardés.
// Colonne absente ou en double, nombre illisible ou négatif, devise autre que l'euro, bloc d'un bien incomplet, synthèse
// différente de la somme des biens = relevé entier refusé (erreur), jamais une ligne perdue ni un 0. Commission non imprimée
// (Booking) = null, jamais déduite. Fonctions pures.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait } from '../../api/_faits.js';
import { texteDesOctets } from './fec.js';
import { lignesCsv } from './abritel.js';

const req = createRequire(import.meta.url);
export const VERSION_DAC7 = req('../../config/lecteurs.json').dac7;
const sha = (/** @type {string | Buffer} */ x) => createHash('sha256').update(x).digest('hex');
const Q = [1, 2, 3, 4];

/** montant imprimé (entier, un décimal, ou milliers à virgule et deux décimales) en centimes ; vide, négatif ou illisible = erreur
 * @param {any} s @param {string} quoi */
export function centimesDac7(s, quoi) {
  const t = String(s ?? '').trim();
  if (!/^(\d{1,3}(,\d{3})+|\d+)(\.\d{1,2})?$/.test(t)) throw new Error(`${quoi} illisible`);
  const [e, d = ''] = t.replace(/,/g, '').split('.');
  return Number(e) * 100 + Number((d + '00').slice(0, 2));
}
const entier = (/** @type {any} */ s, /** @type {string} */ quoi) => { if (!/^\d{1,6}$/.test(String(s ?? '').trim())) throw new Error(`${quoi} illisible`); return Number(String(s).trim()); };

/** lignes d'un CSV « , » ; colonnes attendues absentes ou en double, ligne d'une autre longueur = refus
 * @param {string} texte @param {string[]} colonnes @param {string} quoi */
function lignesDe(texte, colonnes, quoi) {
  const l = lignesCsv(texte, ','), tete = (l.shift() || { cells: [] }).cells.map((x) => x.replace(/^\uFEFF/, '').trim());
  const manque = colonnes.filter((c) => tete.filter((x) => x === c).length !== 1);
  if (manque.length) throw new Error(`${quoi} : colonnes absentes ou en double (${manque.slice(0, 3).join(', ')})`);
  return l.map(({ pos, cells }) => {
    if (cells.length !== tete.length) throw new Error(`${quoi} : ligne coupée`);
    return { pos, lire: (/** @type {string} */ c) => cells[tete.indexOf(c)].trim() };
  });
}
const somme = (/** @type {number[]} */ t) => t.reduce((a, b) => a + b, 0);

/** valeurs IMPRIMÉES par trimestre (4 chacune) ; commissions null si le relevé ne les imprime pas
 * @typedef {{ pos: number, reference: string, contrepartie: number[], commissions: number[] | null, taxes: number[], transactions: number[] }} BienDac7 */
/** @type {Record<string, (texte: string) => { periode: string | null, biens: BienDac7[] }>} période imprimée « AAAA-MM-JJ/AAAA-MM-JJ » */
const LECTEURS_DAC7 = {
  airbnb(texte) {
    const col = (/** @type {string} */ x) => Q.map((q) => `Q${q}${x}`);
    const quoi = 'Relevé DAC7 Airbnb';
    return { periode: null, biens: lignesDe(texte, ['listingId', 'reportingCurrency', ...col('TaxPaid'), ...col('FeesPaid'), ...col('Payouts'), ...col('Checkins')], quoi).map(({ pos, lire }) => {
      if (lire('reportingCurrency') !== 'EUR') throw new Error(`${quoi} : devise autre que l'euro`);
      const m = (/** @type {string} */ x) => col(x).map((c) => centimesDac7(lire(c), `${quoi} : ${c}`));
      return { pos, reference: lire('listingId'), contrepartie: m('Payouts'), commissions: m('FeesPaid'), taxes: m('TaxPaid'), transactions: col('Checkins').map((c) => entier(lire(c), `${quoi} : ${c}`)) };
    }) };
  },
  booking(texte) {
    const quoi = 'Relevé DAC7 Booking';
    const n = Q.map((q) => `Number of paid bookings with check-out date in Q${q}`), v = Q.map((q) => `Total monetary value of paid bookings with check-out date in Q${q} (rounded)`);
    const t = Q.map((q) => `Tax amount withheld by Booking.com from bookings with check-out date in Q${q} (rounded)`);
    const dv = Q.flatMap((q) => [`Currency for Q${q} bookings value`, `Currency for Q${q} Tax`]);
    return { periode: null, biens: lignesDe(texte, ['Property ID', ...n, ...v, ...t, ...dv], quoi).map(({ pos, lire }) => {
      if (dv.some((c) => lire(c) !== 'EUR')) throw new Error(`${quoi} : devise autre que l'euro`);
      return { pos, reference: lire('Property ID'), contrepartie: v.map((c) => centimesDac7(lire(c), `${quoi} : valeur`)), commissions: null,
        taxes: t.map((c) => centimesDac7(lire(c), `${quoi} : taxe`)), transactions: n.map((c) => entier(lire(c), `${quoi} : réservations`)) };
    }) };
  },
  abritel(texte) {
    const quoi = 'Relevé DAC7 Abritel';
    const periodes = [...new Set([...texte.matchAll(/Reporting period\s*-\s*(\d\d)\/(\d\d)\/(\d{4})\s*-\s*(\d\d)\/(\d\d)\/(\d{4})/g)].map((m) => `${m[3]}-${m[2]}-${m[1]}|${m[6]}-${m[5]}-${m[4]}`))];
    if (periodes.length !== 1) throw new Error(`${quoi} : période illisible`);
    const [debut, fin] = periodes[0].split('|');
    if (/\b(?!EUR\b)[A-Z]{3}\s+\d[\d,]*\.\d\d\b/.test(texte)) throw new Error(`${quoi} : devise autre que l'euro`);
    const debuts = [...texte.matchAll(/Relevant Activity (\d+)\s*\/\s*Activité concernée \d+\s*:/g)];
    if (!debuts.length || debuts.some((m, i) => Number(m[1]) !== i + 1)) throw new Error(`${quoi} : bloc d'un bien introuvable`);
    const RANG = ['first', 'second', 'third', 'fourth'];
    const biens = debuts.map((m, i) => {
      const bloc = texte.slice(/** @type {number} */ (m.index), i + 1 < debuts.length ? debuts[i + 1].index : texte.length);
      const par = (/** @type {string} */ debutLibelle, /** @type {RegExp} */ valeur, /** @type {(s: string) => number} */ lire) => RANG.map((r) => {
        const v = [...bloc.matchAll(new RegExp(`${debutLibelle} in the ${r} quarter[^:]*:\\s*${valeur.source}`, 'g'))];
        if (v.length !== 1) throw new Error(`${quoi} : bloc d'un bien incomplet`);
        return lire(v[0][1]);
      });
      const eur = /EUR\s+([\d,]+\.\d\d)/;
      const ref = /Adresse du bien \d+\s*:\s*([^\n]*\n?[^\n]*)/.exec(bloc), cp = ref && /\b(\d{5})\b/.exec(ref[1]);
      if (!cp) throw new Error(`${quoi} : code postal du bien illisible`);
      return { pos: /** @type {number} */ (m.index), reference: cp[1],
        contrepartie: par('Consideration received', eur, (s) => centimesDac7(s, `${quoi} : contrepartie`)),
        commissions: par('Fees or commissions withheld', eur, (s) => centimesDac7(s, `${quoi} : commissions`)),
        taxes: par('Taxes withheld', eur, (s) => centimesDac7(s, `${quoi} : taxes`)),
        transactions: par('Number of relevant activities', /(\d+)/, (s) => entier(s, `${quoi} : activités`)) };
    });
    // synthèse imprimée avant le 1er bien (parfois deux fois) : contrôle seulement, jamais comptée
    const synth = [...texte.slice(0, debuts[0].index).matchAll(/Total consideration received\s*EUR\s+([\d,]+\.\d\d)/g)].map((x) => centimesDac7(x[1], `${quoi} : synthèse`));
    // relecture e40-2 : une synthèse absente (libellé changé) ne fait pas sauter le contrôle en silence
    if (!synth.length) throw new Error(`${quoi} : synthèse « Total consideration received » introuvable`);
    if (synth.some((x) => x !== somme(biens.flatMap((b) => b.contrepartie)))) throw new Error(`${quoi} : synthèse différente de la somme des biens`);
    return { periode: `${debut}/${fin}`, biens };
  }
};
export const PLATEFORMES_DAC7 = Object.keys(LECTEURS_DAC7);

/** champs d'un fait : « <rubrique>_t<trimestre> » = valeur imprimée @param {BienDac7} b */
const trimestres = (b) => Object.fromEntries(/** @type {const} */ (['contrepartie', 'commissions', 'taxes', 'transactions']).flatMap((k) => Q.map((q, i) => [`${k}_t${q}`, b[k] === null ? null : /** @type {number[]} */ (b[k])[i]])));

/** Relevé DAC7 d'une plateforme ; pages = texte du PDF (Abritel), null pour un CSV
 * @param {string} plateforme @param {{ octets: Buffer, nom: string, id: string, modifie?: string | null }} f @param {string[] | null} [pages] */
export function faitsDac7(plateforme, f, pages = null) {
  if (!Object.hasOwn(LECTEURS_DAC7, plateforme)) throw new Error('Relevé DAC7 : plateforme sans lecteur');
  const texte = pages ? pages.join('\n') : texteDesOctets(f.octets), s = sha(f.octets), texteSha = sha(texte);
  const { biens, periode } = LECTEURS_DAC7[plateforme](texte);
  if (!biens.length || biens.some((b) => !b.reference)) throw new Error('Relevé DAC7 : aucun bien, ou bien sans identifiant');
  const doc = /** @type {[string, any]} */ ([cleDoc(s, VERSION_DAC7), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: pages ? pages.length : null, origine: pages ? 'texte' : 'tableur', version_code: VERSION_DAC7, texte_sha: texteSha }]);
  return { doc, faits: biens.map((b) => /** @type {[string, any]} */ ([cleFait({ type: 'dac7', sha: s, position: b.pos + 1, version: VERSION_DAC7 }),
    { reference: b.reference, periode_imprimee: periode, texte_sha: texteSha, champs: { plateforme, ...trimestres(b) } }])) };
}

/**
 * Totaux par plateforme des pièces lues (api/_compta_pieces_nuits.js › lirePiecesNuits), pour l'exercice `an`.
 * Copies au même texte = un seul relevé ; textes différents = « plusieurs relevés différents » ; jamais additionnés.
 * @param {number} an @param {{ plateforme: string, doc: string | null, illisible: string | null, faits: [string, any][] }[]} pieces
 * @returns {Record<string, { total: { contrepartie: number, commissions: number | null, taxes: number, transactions: number } | null, raison: string | null }>}
 */
export function totauxDac7(an, pieces) {
  /** @type {Record<string, any>} */ const out = {};
  for (const p of PLATEFORMES_DAC7) {
    const ps = pieces.filter((x) => x.plateforme === p);
    if (!ps.length) { out[p] = { total: null, raison: 'relevé DAC7 absent' }; continue; }
    const ill = ps.find((x) => !x.doc || x.illisible);
    if (ill) { out[p] = { total: null, raison: `relevé DAC7 illisible : ${ill.illisible || 'aucun document'}` }; continue; }
    const textes = [...new Set(ps.flatMap((x) => x.faits.map(([, v]) => v.texte_sha)))];
    if (textes.length !== 1) { out[p] = { total: null, raison: textes.length ? 'plusieurs relevés DAC7 différents pour cette plateforme' : 'relevé DAC7 sans bien' }; continue; }
    const fs = ps[0].faits.map(([, v]) => v);
    const per = fs[0].periode_imprimee;
    if (per && per !== `${an}-01-01/${an}-12-31`) { out[p] = { total: null, raison: 'période imprimée du relevé DAC7 différente de l\'exercice' }; continue; }
    // totaux = somme des valeurs imprimées par trimestre (relecture e40-2 : le fait garde l'imprimé, le total est calculé ici)
    const c = (/** @type {string} */ k) => somme(fs.flatMap((v) => Q.map((q) => v.champs[`${k}_t${q}`])));
    out[p] = { total: { contrepartie: c('contrepartie'), commissions: fs.some((v) => Q.some((q) => v.champs[`commissions_t${q}`] === null)) ? null : c('commissions'), taxes: c('taxes'), transactions: c('transactions') }, raison: null };
  }
  return out;
}
