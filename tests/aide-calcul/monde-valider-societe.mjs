// Lot valider-societe-3 : base en mémoire d'une société que la vraie route de « Valider l'année » dit « prête ». Le nom est celui d'une entité
// réglée ; journal, montants, papiers et années sont inventés.
import { cleFin, cleJeu, creerFaits, stockageMemoire } from '../../api/_faits.js';
import { VERSION_JOURNAL } from '../../compta/faits/journal.js';
import { CLE_CONTROLE_SOCIETE } from '../../compta/preuves/controle-complet.js';
import { REGLAGES } from '../../compta/preuves/journal-validable.js';
import { empreinteReglagesSociete } from '../../compta/preuves/reglages-societe.js';
import { AN, jeuSociete } from './grand-livre-journaux.mjs';

export { AN };
export const E = 'CHELSY', MAINTENANT = new Date('2032-02-05T23:30:00.000Z'), FIN = `${AN}-12-31`; // le 6 février à Paris
/** raison entièrement dans la liste fermée des papiers attendus */
export const ATTENDU = 'notaire ou dépôt au Trésor : acte, décompte ou reçu non relié';

/** journal juste partout ; attendu : une ligne attend un papier de la liste @param {boolean} attendu */
export function journalPret(attendu, entite = E) {
  const v = jeuSociete(entite), cfg = REGLAGES.journaux.entites[entite];
  for (const e of v.ecritures) for (const l of e.lignes) { if (/^47/.test(l.compte)) l.compte = '622600'; if (l.statut === 'a-prouver') Object.assign(l, attendu && l.compte === '622600' ? { raison: ATTENDU } : { statut: 'prouve', raison: null }); }
  v.balance['622600'] = v.balance['622600'] || v.balance['471000']; delete v.balance['471000'];
  for (const [n, b] of Object.entries(v.balance)) { const ap = v.ecritures.flatMap((/** @type {any} */ e) => e.lignes).filter((/** @type {any} */ l) => l.compte === n && l.statut === 'a-prouver').length; if (b.statut === 'a-prouver') b.statut = ap ? 'a-prouver' : 'prouve'; b.a_prouver = ap; }
  v.controles.a_prouver = v.ecritures.flatMap((/** @type {any} */ e) => e.lignes.filter((/** @type {any} */ l) => l.statut === 'a-prouver').map((/** @type {any} */ l) => ({ num: e.num, source: e.source, compte: l.compte, montant: l.debit - l.credit, raison: l.raison })));
  v.controles.soldes_banque = Object.entries(cfg.comptes).map(([compte, num]) => ({ compte, num, date: FIN, attendu: 5, journal: 5, egal: true }));
  v.controles.arretes = { total: 12, controles: 12, egaux: 12, ecarts: [], non_controles: [] };
  if (cfg.ventes) v.controles.ventes = { lu: true, ecrites: 1, exercice: 1, a_prouver: 0, sans_numero_date: 0 };
  v.comparaison = { absent: false, egaux: 1, ecarts: 1, sansCause: 0, lignes: [{ gl: '706', appli: ['706100'], egal: true, cause: null, statut: 'prouve' }, { gl: '627', appli: ['627000'], egal: false, cause: 'solde-egal', statut: 'prouve' }], resultat_avant_is: { egal: true, cause: null, statut: 'prouve' } };
  return v;
}

/** @param {(x: any) => any} [change] sur { v, t } avant rangement @param {{ attendu?: boolean, entite?: string }} [o] */
export async function mondeSociete(change = () => {}, { attendu = true, entite = E } = {}) {
  const st = stockageMemoire(), faits = creerFaits(st), e = entite.toLowerCase();
  const pose = async (/** @type {string} */ nom, /** @type {any} */ v, jour = '2026-01-05T10:00:00Z') => { const k = cleJeu(nom, AN, v); await faits.ajouter([[k, v], [cleFin(nom, AN, new Date(jour)), { jeu: k }]]); return k; };
  const x = /** @type {any} */ ({ v: journalPret(attendu, entite), t: { an: AN, le: '2032-02-05T05:40:00.000Z', reglages: empreinteReglagesSociete(entite) } });
  x.v.version_code = VERSION_JOURNAL; x.v.sources = { classement: await pose(`classement-${e}`, { c: 1 }), releves: await pose(`releves-${e}`, { r: 1 }) };
  await change(x); const cle = await pose(`journal-${e}`, x.v), k = CLE_CONTROLE_SOCIETE(entite, AN);
  if (x.t) await st.inserer([[k, { calcul: cle, ...x.t }]]);
  return { st, faits, x, pose, cle, calcul: cle.split(':')[3], e, trace: k };
}
