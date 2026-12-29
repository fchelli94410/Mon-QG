// Lot grand-livre-papiers-2 (étape 48, cas : docs/lancements/LOT-grand-livre-papiers-2.json) : papier de chaque écriture d'une société, pour son
// grand livre. Lu dans la preuve que le journal garde pour chaque ligne : document (jeton « doc: », même lecture que la carte « cases prouvées »,
// preuve-case.js) ou fait lu sans jeton. Une ligne « à prouver », un total de l'année ou un relevé de titres sont dits avant le lien : un papier
// montré n'est jamais donné pour une preuve que le journal ne reconnaît pas. Fonctions pures ; noms et liens : api/_compta_papiers_lus.js.
import { douteuse } from '../faits/journal-entite.js';
import { docsDe, estTitres, estTotalAnnuel } from './preuve-case.js';
import { PAPIER } from './ouverture-cases-lmnp.js';

export const DITS = { cite: 'papier cité, mais ne suffit pas à prouver', total: 'total de l’année seulement, versement pas imprimé', titres: 'relevé de titres, contrôle pas montré ici', lu: 'papier lu, pas ouvrable ici' };
const FAIT = /(?:^|[\s;|])(?:fait|enregistre):/;
/** du plus fort au plus faible : un même papier garde sa meilleure citation, et les papiers sont montrés dans cet ordre */
const AVANT = [null, DITS.total, DITS.titres, DITS.cite];

/** comptes où aucune facture n'est attendue : banques (celle du cabinet comprise) et virement interne des réglages, capital d'emprunt (PCG, compte 164) @param {any} cfg */
function sansFacture(cfg) {
  const neutres = new Set([...Object.values((cfg && cfg.comptes) || {}), cfg && cfg.virement_interne, cfg && cfg.banque_cabinet && cfg.banque_cabinet.compte].filter(Boolean).map(String));
  return (/** @type {string} */ c) => neutres.has(c) || c.startsWith('164');
}

/** @param {any} e écriture rangée @param {(c: string) => boolean} neutre @returns {({ avant: string | null, docs: string[], lu: boolean } | { dit: string })[]} */
function papiersDe(e, neutre) {
  /** @type {Map<string, number>} */ const vus = new Map(), FAIT_LU = ''; let ecrite = false;
  const noter = (/** @type {string} */ k, /** @type {number} */ r) => vus.set(k, Math.min(vus.get(k) ?? r, r));
  for (const l of e.lignes) {
    const p = typeof l.preuve === 'string' ? l.preuve : '', docs = docsDe(p), r = douteuse(l) ? 3 : estTotalAnnuel(p) ? 1 : estTitres(p, docs) ? 2 : 0;
    if (p) ecrite = true;
    for (const d of docs) noter(d, r);
    if (!docs.length && FAIT.test(p)) noter(FAIT_LU, douteuse(l) ? 3 : 0);
  }
  if (vus.size) return AVANT.map((avant, i) => ({ avant, docs: [...vus].filter(([k, r]) => r === i && k !== FAIT_LU).map(([k]) => k), lu: vus.get(FAIT_LU) === i })).filter((x) => x.docs.length || x.lu);
  if (ecrite || e.origine !== 'banque') return [{ dit: PAPIER.nonControle }];
  return [{ dit: e.lignes.every((/** @type {any} */ l) => neutre(String(l.compte))) ? PAPIER.horsCharge : PAPIER.aucun }];
}

/** papiers de chaque écriture, par numéro ; journal rangé avant que les preuves soient gardées : « non contrôlé ici » @param {any} journal jeu « journal-<e> » @param {any} cfg réglages de l'entité @returns {Record<string, any[]>} */
export function papiersEntite(journal, cfg) {
  const neutre = sansFacture(cfg);
  return Object.fromEntries(journal.ecritures.map((/** @type {any} */ e) => [e.num, journal.preuves_lignes === true ? papiersDe(e, neutre) : [{ dit: PAPIER.nonControle }]]));
}
