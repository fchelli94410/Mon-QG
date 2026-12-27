// Lot fnp-tva-1 (étape 66d, morceau 2b, 24/12/2026) : la facture reçue qui correspond ligne à ligne aux factures à recevoir (408) d'une
// ouverture rangée les solde à sa date ; la TVA reste en attente (44586), jamais déduite ici. Règle : config/decisions-compta.json ›
// societe-facture-soldant-408-tva. Le détail du 408 vient des écritures du 31/12 du grand livre que l'ouverture cite. Fonctions pures,
// montants en centimes. Cas : docs/lancements/LOT-fnp-tva-1.json. La société dont le 408 n'a pas de TVA garde compta/faits/rattacher-408.js.
import { createHash } from 'node:crypto';

export const QUOI_FNP = '408 d\'ouverture (factures à recevoir)';
export const RAISON_FNP = 'facture reçue égale ligne à ligne à la facture à recevoir de l\'ouverture, reprise du cabinet ; compte de charge des lignes non provisionnées réglé, libellé pas interprété ; TVA laissée en attente';
export const RAISON_TVA = 'TVA des factures reçues laissée en attente (44586) : la déduction naît au paiement pour une prestation sans option pour les débits, et le paiement n\'est pas relié ; TVA déductible incomplète';
const ABSENTES = 'factures d\'achat pas encore lues';

/** @typedef {{ compte: string, date: string | null, debit: number | null, credit: number | null, libelle: string | null, piece: string | null, journal: string | null, refus: boolean }} LigneGl */
/** @typedef {{ id: string, piece: string, libelle: string, charge: string, ht: number, tva: number, ttc: number }} Provision */
/** @typedef {{ cle: string, etiquette: string | null, numero: string | null, date: string | null, fournisseurTva: string | null, ht: number | null, tva: number | null, ttc: number | null, taux: number | null, mention: string | null, lignes: { libelle: string, ht: number, au: string | null }[], raisons: string[], avoirOppose: boolean }} Achat */
/** @typedef {{ lu: boolean, factures: Achat[], bloque: string[], dits: string[] }} Achats */

const positif = (/** @type {any} */ m) => Number.isSafeInteger(m) && m > 0;
const nul = (/** @type {any} */ m) => m === 0 || m === null || m === undefined;
const net = (/** @type {any} */ s) => String(s || '').toUpperCase().replace(/\s+/g, ' ').trim();
/** empreinte d'un n° de TVA : les réglages publics ne gardent jamais le numéro @param {string | null} no */
export const empreinteTva = (no) => (no ? createHash('sha256').update(String(no).replace(/[\s.-]/g, '').toUpperCase()).digest('hex') : null);

/**
 * Lignes du 408 d'ouverture : trios (408 au crédit, charge et TVA au débit) d'un même libellé dans une même pièce du 31/12.
 * @param {LigneGl[] | null | undefined} gl toutes les lignes du grand livre cité ; undefined = aucun cité ; null = absent, incomplet ou en doute
 * @param {{ compte: string, aux?: string | null, debit: number, credit: number }[]} ouverture comptes déjà repris
 * @param {{ compte: string, tva: string, reprise: Record<string, string>, an: number }} o
 * @returns {{ provisions: Provision[], cause: string | null, reste: number } | null} null : aucun 408 ; reste : 44586 d'ouverture en plus de ces TVA
 */
export function provisions408(gl, ouverture, { compte, tva, reprise, an }) {
  const ouvertes = ouverture.filter((l) => l.compte.startsWith('408') && (l.debit || l.credit));
  if (!ouvertes.length) return null;
  const non = (/** @type {string} */ cause) => ({ provisions: [], cause, reste: 0 });
  const numero = (/** @type {LigneGl} */ x) => reprise[x.compte] || x.compte, fin = `${an - 1}-12-31`;
  if (ouvertes.some((l) => l.compte !== compte)) return non('408 sans réglage');
  if (ouvertes.some((l) => l.aux)) return non('tiers imprimé à l\'ouverture');
  if (gl === undefined) return non('aucun grand livre cité par l\'ouverture');
  if (gl === null) return non('grand livre cité par l\'ouverture absent ou incomplet en base, ou plusieurs grands livres différents');
  if (gl.some((x) => x.refus && (!x.compte || !x.date || x.date === fin || numero(x).startsWith('408')))) return non('ligne illisible au grand livre');
  const jour = gl.filter((x) => !x.refus && x.date === fin), miennes = jour.filter((x) => numero(x).startsWith('408'));
  if (miennes.some((x) => numero(x) !== compte || !positif(x.credit) || !nul(x.debit))) return non('408 débité, sous un autre numéro, ou montant illisible au dernier jour du grand livre');
  if (miennes.some((x) => !x.piece || !x.journal)) return non('ligne du 408 sans pièce ou sans journal au grand livre');
  if (miennes.reduce((s, x) => s + Number(x.credit), 0) !== ouvertes.reduce((s, l) => s + l.credit - l.debit, 0)) return non('crédits du dernier jour au grand livre différents du 408 d\'ouverture');
  /** @type {Provision[]} */ const provisions = [];
  for (const k of [...new Set(miennes.map((x) => JSON.stringify([x.journal, x.piece])))].sort()) {
    const p = jour.filter((x) => JSON.stringify([x.journal, x.piece]) === k), dettes = p.filter((x) => numero(x) === compte), debits = p.filter((x) => numero(x) !== compte);
    if (p.reduce((s, x) => s + Number(x.debit || 0) - Number(x.credit || 0), 0) !== 0) return non('pièce déséquilibrée au grand livre');
    if (debits.some((x) => !positif(x.debit) || !nul(x.credit) || !(numero(x) === tva || /^6\d{2,}$/.test(x.compte)))) return non('pièce qui touche autre chose que des charges et la TVA en attente');
    const pris = new Set();
    for (const d of dettes) { // une seule façon de reformer le trio, à valeurs égales près
      const libres = debits.filter((x) => !pris.has(x) && net(x.libelle) === net(d.libelle) && net(d.libelle));
      const paires = libres.filter((x) => numero(x) !== tva).flatMap((c) => libres.filter((x) => numero(x) === tva && Number(x.debit) + Number(c.debit) === d.credit).map((t) => ({ c, t })));
      if (new Set(paires.map(({ c, t }) => JSON.stringify([c.compte, c.debit, t.debit]))).size !== 1) return non('408, charge et TVA du grand livre impossibles à réunir sans doute');
      const { c, t } = paires[0]; pris.add(c); pris.add(t);
      provisions.push({ id: `fnp-${provisions.length + 1}`, piece: k, libelle: net(d.libelle), charge: c.compte, ht: Number(c.debit), tva: Number(t.debit), ttc: Number(d.credit) });
    }
    if (pris.size !== debits.length) return non('408, charge et TVA du grand livre impossibles à réunir sans doute');
  }
  const attente = ouverture.filter((l) => l.compte === tva).reduce((s, l) => s + l.debit - l.credit, 0), due = provisions.reduce((s, x) => s + x.tva, 0);
  if (attente < due) return non('TVA en attente à l\'ouverture plus petite que celle des factures à recevoir');
  return { provisions, cause: null, reste: attente - due };
}

/**
 * Quelle facture reçue solde quelles lignes du 408 ? Une égalité de montant ne suffit jamais : fournisseur (n° de TVA), nom au 408 et clôture
 * d'avant imprimée. Une facture douteuse compte pour le doute, jamais pour l'écriture.
 * @param {Provision[]} provisions @param {Achat[]} factures toutes les factures et tous les avoirs lus
 * @param {{ an: number, fournisseurs: string[], nomme: (libelle: string) => boolean }} o fournisseurs : empreintes du n° de TVA du fournisseur réglé
 * @returns {{ soldees: { f: Achat, prises: Provision[], libres: Achat['lignes'] }[], refusees: { f: Achat, cause: string }[], restes: Provision[], avoirs: Achat[] }}
 */
export function apparier408(provisions, factures, { an, fournisseurs, nomme }) {
  const avant = `${an - 1}-12-31`, clos = `${an}-12-31`;
  const mien = (/** @type {Achat} */ f) => !f.fournisseurTva || fournisseurs.includes(String(empreinteTva(f.fournisseurTva)));
  const estAvoir = (/** @type {Achat} */ f) => f.etiquette === 'avoir' || Number(f.ttc) < 0, avoirs = factures.filter((f) => mien(f) && estAvoir(f));
  /** @type {{ f: Achat, cause: string }[]} */ const refusees = [], montants = (/** @type {Achat} */ f) => JSON.stringify(f.lignes.map((l) => l.ht).sort((a, b) => a - b));
  /** @type {{ f: Achat, prises: Provision[], libres: Achat['lignes'], cause: string | null }[]} */ const vues = [];
  for (const f of factures.filter((x) => mien(x) && !estAvoir(x) && String(x.date).startsWith(`${an}-`) && x.lignes.some((l) => l.au === avant))) {
    const libres = [...f.lignes].sort((a, b) => Number(b.au === avant) - Number(a.au === avant)); /** @type {Provision[]} */ const prises = [];
    const nommees = new Set(); let taux = false;
    for (const p of provisions) {
      const i = libres.findIndex((l) => l.ht === p.ht);
      if (i < 0) continue;
      if (Math.abs(Math.round((p.ht * Number(f.taux)) / 10000) - p.tva) > 1) { taux = true; continue; }
      if (nomme(p.libelle) && libres[i].au === avant) nommees.add(p.piece);
      prises.push(p); libres.splice(i, 1);
    }
    const jumelle = provisions.some((q) => !prises.includes(q) && prises.some((p) => p.ht === q.ht && (p.ttc !== q.ttc || p.libelle !== q.libelle || p.charge !== q.charge)));
    const tva = Number(f.tva) - prises.reduce((s, p) => s + p.tva, 0), prevue = Math.round((libres.reduce((s, l) => s + l.ht, 0) * Number(f.taux)) / 10000);
    const oppose = avoirs.some((a) => a.lignes.some((l) => l.au === avant || f.lignes.some((x) => Math.abs(x.ht) === Math.abs(l.ht))) || Math.abs(Number(a.ttc)) === Math.abs(Number(f.ttc))); // un avoir s'imprime avec ou sans signe moins
    const cause = taux ? 'taux de TVA différent de celui de la facture à recevoir' : !prises.length ? 'montant différent de la facture à recevoir'
      : f.raisons.length ? `facture à prouver (${f.raisons[0]})` : !f.fournisseurTva ? 'fournisseur non lu' : !f.numero || ![f.ht, f.tva, f.ttc, f.taux].every((m) => Number.isSafeInteger(m)) ? 'n° ou montants non lus'
        : f.avoirOppose || oppose ? 'un avoir peut annuler tout ou partie de cette facture' : !nommees.size ? 'fournisseur ou clôture d\'avant absents de la ligne reconnue' : prises.some((x) => !nommees.has(x.piece)) ? 'ligne reconnue dans une autre pièce du grand livre'
          : factures.some((x) => x !== f && mien(x) && !estAvoir(x) && montants(x) === montants(f)) ? 'autre facture du fournisseur avec les mêmes lignes'
          : jumelle ? 'deux factures à recevoir différentes du même montant H.T.' : f.lignes.some((l) => l.au && l.au !== avant && l.au !== clos) ? 'ligne d\'une autre clôture'
            : f.lignes.some((l) => !positif(l.ht)) ? 'ligne nulle ou négative' : tva < 0 || Math.abs(tva - prevue) > prises.length + 1 || Number(f.ht) + Number(f.tva) !== f.ttc || f.lignes.reduce((s, l) => s + l.ht, 0) !== f.ht ? 'TVA ou total de la facture différents des lignes' : null;
    vues.push({ f, prises, libres, cause });
  }
  // une même ligne du 408 reconnue par deux factures, même douteuses : aucune n'est écrite
  for (const v of vues) if (!v.cause && vues.some((w) => w !== v && w.prises.some((p) => v.prises.includes(p)))) v.cause = 'deux factures pour la même facture à recevoir';
  const restes = () => provisions.filter((p) => !vues.some((v) => !v.cause && v.prises.includes(p)));
  // 408 encore ouvert et ligne non reconnue : la même prestation compterait deux fois en charge ; un refus peut rouvrir une ligne
  for (let encore = true; encore;) {
    encore = false;
    for (const v of vues) if (!v.cause && v.libres.length && restes().length) { v.cause = 'ligne non reconnue alors qu\'une facture à recevoir reste ouverte'; encore = true; }
  }
  for (const v of vues) if (v.cause) refusees.push({ f: v.f, cause: v.cause });
  return { soldees: vues.filter((v) => !v.cause).map(({ f, prises, libres }) => ({ f, prises, libres })), refusees, restes: restes(), avoirs };
}

/**
 * @param {{ an: number, R: any, reprise: Record<string, string>, ouverture: any[], gl: LigneGl[] | null | undefined, achats: Achats | null }} e R : réglage « fnp_tva » de la société
 * @returns {{ od: any[], statuts: any[], horsJournal: { compte: string, aux: string | null, montant: number }[], attendues: { compte: string, aux: string | null, montant: number }[] }}
 */
export function factures408({ an, R, reprise, ouverture, gl, achats }) {
  /** @type {any[]} */ const od = [], /** @type {any[]} */ statuts = [], comptes = [R.compte, R.tva_attente, R.tva_deductible, R.fournisseur, R.charge], tiers = { compte: String(R.fournisseur), aux: String(R.aux) };
  const dire = (/** @type {string} */ raison, quoi = QUOI_FNP) => statuts.push({ quoi, statut: 'a-prouver', raison, comptes });
  const p = provisions408(gl, ouverture, { compte: R.compte, tva: R.tva_attente, reprise, an });
  if (!p) return { od, statuts, horsJournal: [], attendues: [] };
  const ouvert = ouverture.filter((l) => l.compte.startsWith('408')).map((l) => ({ ...tiers, aux: null, montant: l.credit - l.debit })).filter((x) => x.montant > 0);
  const lues = achats && achats.lu ? achats : null, vues = lues ? lues.factures : [];
  const rien = (/** @type {string} */ cause, /** @type {Achat[]} */ hors = vues.filter((f) => String(f.date).startsWith(`${an}-`) && Number(f.ttc) > 0 && f.lignes.some((l) => l.au === `${an - 1}-12-31`))) => {
    dire(`non soldé : ${cause}`);
    return { od, statuts, horsJournal: hors.map((f) => ({ ...tiers, montant: Number(f.ttc) })), attendues: ouvert };
  };
  if (p.cause) return rien(p.cause);
  if (!lues) return rien(ABSENTES);
  for (const x of lues.dits) dire(x, 'factures d\'achat');
  if (lues.bloque.length) return rien(`factures d'achat incomplètes : ${lues.bloque.join(' ; ')}`);
  const nomme = (/** @type {string} */ l) => net(l).includes(net(R.nom)), mien = (/** @type {Achat} */ f) => Number(f.ttc) > 0 && (!f.fournisseurTva || R.fournisseur_tva_sha256.includes(empreinteTva(f.fournisseurTva)));
  const a = apparier408(p.provisions, vues, { an, fournisseurs: R.fournisseur_tva_sha256, nomme });
  for (const { f, prises, libres } of a.soldees) {
    const ht = libres.reduce((s, l) => s + l.ht, 0), tva = Number(f.tva) - prises.reduce((s, x) => s + x.tva, 0), D = (/** @type {string} */ compte, /** @type {number} */ debit) => ({ compte, debit, credit: 0 });
    od.push({ journal: 'AC', date: f.date, pieceDate: f.date, piece: f.numero, lib: 'Facture reçue soldant des factures à recevoir', source: `fnp-tva-${f.numero}`, statut: 'a-prouver', raison: RAISON_FNP,
      lignes: [D(R.compte, prises.reduce((s, x) => s + x.ttc, 0)), ...(ht ? [D(R.charge, ht)] : []), ...(tva ? [D(R.tva_attente, tva)] : []), { ...tiers, debit: 0, credit: Number(f.ttc), lettrage: f.numero }] });
    dire(`${RAISON_TVA} ; mention imprimée : ${f.mention || 'aucune'}`, `facture ${f.numero}`);
    for (const x of prises.filter((y) => !nomme(y.libelle))) dire(`ligne du 408 « ${x.libelle} » reconnue par son seul montant : le fournisseur n'y est pas nommé, une autre ligne de la facture l'est`, `facture ${f.numero}`);
    if (vues.some((x) => x !== f && mien(x) && x.lignes.some((l) => prises.some((y) => y.ht === l.ht)))) dire('une autre facture du fournisseur porte le même montant qu\'une de ces lignes', `facture ${f.numero}`);
    if (vues.some((x) => x !== f && mien(x) && x.ttc === f.ttc)) dire('une autre facture du fournisseur a le même total : elle peut la remplacer', `facture ${f.numero}`);
    if (libres.some((l) => l.au === `${an - 1}-12-31`)) dire('ligne de la clôture d\'avant non provisionnée, passée en charge de l\'exercice', `facture ${f.numero}`);
  }
  if (a.soldees.length) dire('avoirs et copies rangés avec un autre exercice pas cherchés', 'factures d\'achat');
  for (const { f, cause } of a.refusees) dire(`pas écrite : ${cause}`, `facture ${f.numero || 'sans n°'}`);
  if (a.avoirs.length) dire(`${a.avoirs.length} avoir(s) du fournisseur pas écrit(s)`, 'factures d\'achat');
  if (a.restes.length) dire(`non soldé : ${a.restes.length} facture(s) à recevoir encore ouverte(s), ${a.refusees.length ? 'facture reconnue mais pas écrite' : 'facture pas trouvée dans les achats de l\'exercice'}`);
  if (p.reste) dire('la TVA en attente à l\'ouverture dépasse celle des factures à recevoir : reste d\'années plus anciennes, laissé tel quel', 'TVA en attente');
  return { od, statuts, horsJournal: a.refusees.map(({ f }) => ({ ...tiers, montant: Number(f.ttc) })), attendues: a.restes.map((x) => ({ ...tiers, montant: x.ttc })) };
}
