// Étape 73 (lot juge-restaure, 22/12/2026) : le juge du journal de banque rejoué sur la base RESTAURÉE par le robot de sauvegarde
// (scripts/juge-restaure.mjs), jamais sur la vraie base. Aucun calcul neuf : jugerReleve, jugerChaine, soldeFinAnnee et
// doublonsEntreReleves du robot « Journal de banque », appliqués aux lignes relues. Fonctions pures ; aucun montant ni libellé rendu.
import { jugerReleve, jugerChaine, VERSION_LECTEUR } from './releves.js';
import { couvreFinAnnee, soldeFinAnnee } from './comptes.js';
import { doublonsEntreReleves } from './charger.mjs';

/** Relevé tel que jugerReleve l'attend. LCL imprime l'ancien solde dans ses totaux (releves.js) : la base garde les totaux imprimés. */
function enLecture(/** @type {any} */ r, /** @type {any[]} */ lignes) {
  return { empreinte: r.empreinte, du: r.du, au: r.au, ancien: r.ancien, nouveau: r.nouveau, totD: r.total_debit, totC: r.total_credit, totInclutAncien: r.banque === 'LCL', operations: r.operations, compte: r.compte,
    ops: [...lignes].sort((a, b) => a.rang - b.rang).map((l) => ({ rang: l.rang, date: l.date_op, montant: l.montant, libelle: l.libelle, page: l.page, compte: l.compte })) };
}

/** Relevés de l'année : de celui qui contient le 01/01 au premier qui finit le 31/12 ou après, plus le suivant s'il existe. */
export function relevesDeLAnnee(/** @type {any[]} */ tries, /** @type {number} */ an) {
  const r = tries.filter((x) => x.au >= `${an}-01-01`);
  const fin = r.findIndex((x) => couvreFinAnnee(x.au, an));
  return { releves: fin < 0 ? r : r.slice(0, fin + 2), suivant: fin >= 0 && fin + 1 < r.length };
}

/** Même période, même compte : copie du même contenu = un seul gardé ; contenu différent = écart. */
function sansCopies(/** @type {any[]} */ tries) {
  const cle = (/** @type {any} */ l) => JSON.stringify([l.ancien, l.nouveau, l.totD, l.totC, l.ops.map((/** @type {any} */ o) => `${o.date}|${o.montant}`).sort()]);
  const gardes = /** @type {any[]} */ ([]); let copies = 0, differents = 0;
  for (const l of tries) {
    const memes = gardes.filter((g) => g.du === l.du && g.au === l.au);
    if (!memes.length) gardes.push(l);
    else if (memes.some((g) => cle(g) === cle(l))) copies++;
    else { differents++; gardes.push(l); }
  }
  return { gardes, copies, differents };
}

/**
 * @param {{ releves: any[], lignes: any[], comptes: { id: string, debut?: string|null, fin?: string|null }[], an: number }} o tables relues et config/comptes-suivis.json
 * comptes (lot 69-tableau-base) : relevés de l'année de chaque compte, justes ou non, enchaînés ou non (`suit` : après un trou, le relevé
 * suivant reste bon ; des soldes qui ne s'enchaînent pas sans trou, non), pour compter les mois rapprochés.
 * @returns {{ journal: string[], ecarts: number, justes: number, releves: number, comptes: { id: string, ecarts: number, copies: number, doublons: number, releves: { du: string, au: string, ok: boolean, suit: boolean }[] }[] }}
 */
export function rejouerJournal({ releves, lignes, comptes, an }) {
  const journal = /** @type {string[]} */ ([]); let ecarts = 0, justes = 0, total = 0;
  const detail = /** @type {any[]} */ ([]);
  const ecart = (/** @type {string} */ t) => { ecarts++; journal.push(`ÉCART ${an} ${t}`); };
  const deb = `${an}-01-01`, fin = `${an}-12-31`;
  const parReleve = new Map();
  for (const l of lignes) if (l.version_lecteur === VERSION_LECTEUR) { const t = parReleve.get(l.releve); if (t) t.push(l); else parReleve.set(l.releve, [l]); }
  const suivis = new Set(comptes.map((c) => c.id));
  for (const id of new Set(releves.map((r) => r.compte))) if (!suivis.has(id)) ecart(`${id} : compte non suivi par la configuration`);
  const attendus = comptes.filter((c) => !(c.debut && c.debut > fin) && !(c.fin && c.fin < deb));
  if (!attendus.length) ecart(': aucun compte attendu');
  for (const c of attendus) {
    const avant = ecarts, d = { id: c.id, ecarts: 0, copies: 0, doublons: 0, releves: /** @type {any[]} */ ([]) }; detail.push(d);
    const duCompte = releves.filter((r) => r.compte === c.id);
    const actuels = duCompte.filter((r) => r.version_lecteur === VERSION_LECTEUR);
    if (!actuels.length) { ecart(`${c.id} : ${duCompte.length ? "relevés d'une ancienne version du lecteur seulement" : 'aucun relevé restauré'}`); d.ecarts = ecarts - avant; continue; }
    const tous = actuels.map((r) => enLecture(r, parReleve.get(r.empreinte) || [])).sort((a, b) => String(a.au).localeCompare(String(b.au)) || String(a.du).localeCompare(String(b.du)));
    const { gardes, copies, differents } = sansCopies(tous);
    if (differents) ecart(`${c.id} : ${differents} relevé(s) de même période et de contenu différent`);
    const { releves: annee, suivant } = relevesDeLAnnee(gardes, an);
    let ok = 0;
    annee.forEach((l, i) => {
      const raisons = [...jugerReleve(l).ecarts];
      if (l.ops.length !== l.operations) raisons.push('nombre de lignes différent du relevé');
      if (l.ops.some((/** @type {any} */ o, /** @type {number} */ k) => o.rang !== k + 1)) raisons.push('rangs non continus');
      if (l.ops.some((/** @type {any} */ o) => o.compte !== l.compte)) raisons.push('ligne rangée sur un autre compte');
      if (raisons.length) ecart(`${c.id} relevé ${i + 1} : ${raisons.join(' ; ')}`); else ok++;
      d.releves.push({ du: l.du, au: l.au, ok: !raisons.length, suit: true });
    });
    const ch = jugerChaine(annee);
    for (const i of ch.ruptures) if (!ch.trous.includes(i)) d.releves[i - 1].suit = false;
    if (ch.ruptures.length) ecart(`${c.id} : soldes non enchaînés (relevés ${ch.ruptures.join(', ')})`);
    if (ch.trous.length) ecart(`${c.id} : relevé manquant avant les relevés ${ch.trous.join(', ')}`);
    if (!annee.length || !annee[0].du || annee[0].du > deb) ecart(`${c.id} : début d'année non couvert`);
    if (!annee.some((l) => couvreFinAnnee(l.au, an))) ecart(`${c.id} : fin d'année non couverte`);
    const dbl = doublonsEntreReleves(annee);
    if (dbl) ecart(`${c.id} : ${dbl} opération(s) lue(s) dans deux relevés`);
    const partiel = (c.debut && c.debut > deb) || (c.fin && c.fin < fin);
    const s31 = partiel ? { ok: false, ecart: "compte ouvert ou fermé en cours d'année : solde au 31/12 à prouver" } : soldeFinAnnee(annee, an);
    if (!s31.ok) ecart(`${c.id} : ${s31.ecart}`);
    d.ecarts = ecarts - avant; d.copies = copies; d.doublons = dbl;
    justes += ok; total += annee.length;
    const anciens = duCompte.length - actuels.length;
    journal.push(`${an} ${c.id} : OK ${ok}/${annee.length} relevés${s31.ok ? ', solde au 31/12 prouvé' : ''}, relevé suivant : ${suivant ? 'présent' : 'absent'}${copies ? `, ${copies} copie(s) écartée(s)` : ''}${anciens ? `, ${anciens} relevé(s) d'une ancienne version` : ''}`);
  }
  return { journal, ecarts, justes, releves: total, comptes: detail };
}
