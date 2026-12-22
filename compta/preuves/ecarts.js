// Lot 22 (étape 7 de la feuille de route : « comparer, compte par compte, nos lignes au FEC du cabinet » ; demande du
// coordinateur du 21/12/2026). Fonction pure, sans IA, sans réseau. Entrées : le FEC de l'exercice (faits « fec » rangés par
// api/_compta_faits_fec.js), les lignes de banque classées (base-banque), les pièces rangées (base-pieces) et leurs liens
// (base-liens). Pour chaque compte de classe 2, 6 ou 7 du FEC de l'année (journaux hors juge de la config retirés) :
//  1. écriture = ligne de banque classée sur ce compte (type lmnp, pcg = compte), même montant au centime, dates à au plus
//     cfg.fenetreJours jours, les paires les plus proches d'abord (compta/preuves/classement.js › apparier) : égal ;
//  2. sinon écriture = pièce du domaine LMNP au même montant (signé : dépense positive, avoir négatif) datée du jour de
//     l'écriture ou de sa date de pièce (le FEC du cabinet est daté à la facture), chaque pièce une fois : égal si la pièce est
//     reliée à une ligne de banque (base-liens), sinon écart « a-prouver » (pièce sans paiement relié) ;
//  2 bis (lot 23). sinon pièce LMNP de l'exercice au même montant, datée à au plus cfg.fenetreJours jours, dont tous les
//     mots du nom du vendeur imprimé (avant une parenthèse, formes juridiques retirées, nombres compris) sont dans le libellé
//     de l'écriture en mots entiers, dont au moins un distinctif (ni mot de métier, ni nom d'un bien de la config), seule candidate dans les deux sens (aucune autre écriture restante ne l'a pour candidate) (le cabinet date
//     souvent autrement que la pièce : trimestre de syndic, taxe foncière, assurance au 31/12) ; jamais le montant seul ;
//  3. sinon écart « a-prouver » : écriture du cabinet sans ligne de banque ni pièce ;
//  4. ligne de banque classée sur un compte sans écriture du cabinet : écart « a-prouver » ;
//  5. écriture d'un compte exclu par la config (raison écrite), prise par une source de l'étape 3 (config/intermediaires.json,
//     comptes et libellé du FEC de la source) ou des comptes 28 et 68 (amortissements, dotations : étape 6) : statut
//     « autre-etape » avec sa cause ; ce n'est PAS une preuve (relecture 2) : le chiffre est jugé par son étape ;
//  6. pièce LMNP reliée à un débit et prise par aucune écriture : écart « a-prouver » (le cabinet ne l'a pas passée) ; pièce
//     d'une source de l'étape 3 (vendeur reconnu par le libellé FEC de la source) : « autre-etape » (lot 23) ; sauf si
//     son paiement est une ligne classée (rapprochée, ou déjà en écart « banque » : un paiement = un seul écart, relecture 2).
// Une ligne rapprochée directement d'une écriture ne sert jamais une autre écriture ; un paiement groupé (une ligne reliée à
// plusieurs pièces par joindre) sert chacune de ses pièces (relecture 2).
// Aucune écriture n'est rapprochée par le montant seul d'une pièce d'une autre date ni d'un autre domaine (rien n'est deviné).
import { apparier, apparierGroupes } from './classement.js';
import { motsDuVendeur, net } from './joindre.js';

export const VERSION_ECARTS = 'ecarts-4';
// mots de métier : jamais seuls la preuve du vendeur d'une écriture (lot 23)
export const MOTS_METIER = new Set(['gestion', 'immobilier', 'immobiliere', 'immo', 'syndic', 'copropriete', 'copro', 'assurance', 'assurances', 'finances', 'publiques',
  'publique', 'impots', 'impot', 'direction', 'generale', 'general', 'sip', 'tresor', 'cabinet', 'agence', 'location', 'locative', 'conseil', 'travaux',
  'entreprise', 'individuelle', 'renovation', 'batiment', 'mutuelle', 'banque', 'credit', 'sdc', 'syndicat', 'coproprietaires', 'asl', 'residence']);
// relecture lot 23 (MOYEN) : un nom de bien ou un mot de métier ne désigne pas le vendeur
/** @param {any[]} biens @returns {Set<string>} */
export const pasVendeurDe = (biens) => new Set([...MOTS_METIER, ...(biens || []).flatMap((b) => [b && b.id, b && b.nom, b && b.nomCourt]).flatMap((x) => net(x).split(' ')).filter(Boolean)]);
// relecture 2 lot 23 (GRAVE) : TOUS les mots du nom du vendeur (avant une parenthèse, formes juridiques retirées) sont dans
// le libellé en mots entiers, et au moins un n'est ni un mot de métier ni le nom d'un bien (« SDC LES PINS » ≠ « APPEL SDC ») ;
// rend ce mot distinctif, sinon null (règle unique, reprise par compta/preuves/acquisitions.js, lot A-5a-2a)
/** @param {any} vendeur @param {any} lib @param {Set<string>} pasVendeur @returns {string | null | 0} */
export const motDuVendeurDans = (vendeur, lib, pasVendeur) => {
  // relecture 3 : les nombres du nom (« SDC 144 ») sont exigés aussi
  const nom = String(vendeur || '').split('(')[0], t = ` ${net(lib)} `, ms = [...motsDuVendeur(nom), ...net(nom).split(' ').filter((m) => /[0-9]/.test(m))];
  return ms.length && ms.every((m) => t.includes(` ${m} `)) ? (ms.find((m) => !pasVendeur.has(m)) || null) : null; };
export const STATUTS_ECARTS = ['explique', 'a-corriger', 'a-prouver', 'autre-etape'];

const euros = (/** @type {number} */ c) => `${c < 0 ? '-' : ''}${(Math.abs(c) / 100).toFixed(2).replace('.', ',')} €`;
const isoDe = (/** @type {any} */ d) => (/^\d{8}$/.test(String(d || '')) ? `${String(d).slice(0, 4)}-${String(d).slice(4, 6)}-${String(d).slice(6, 8)}` : (/^\d{4}-\d\d-\d\d$/.test(String(d || '')) ? String(d) : null));

/**
 * @param {{ fec: { cle: string, journal?: string|null, date: string, compte: string, libelle?: string|null, debit: number, credit: number, piece_date?: string|null }[],
 *   lignes: any[], pieces: any[], liens: { piece: string, ligne: string|null, lignes?: string[] }[], cfg: any, an: number, sources?: any[], biens?: any[], decisions?: any[] }} e
 */
export function ecartsFec({ fec, lignes, pieces, liens, cfg, an, sources = [], biens = [], decisions = [] }) {
  const aDe = (/** @type {string} */ d) => String(d || '').startsWith(`${an}-`);
  const horsJuge = new Set(cfg.journauxHorsJuge || []), exclus = cfg.comptesExclus || {};
  const filtres = [];
  for (const s of sources || []) for (const g of Object.values((s && s.fec && s.fec.totaux) || {})) {
    filtres.push({ id: s.id, comptes: /** @type {any} */ (g).comptes || [], re: new RegExp(/** @type {any} */ (g).libelle ?? s.fec.libelle ?? '', 'i') });
  }
  const source = (/** @type {any} */ l) => filtres.find((f) => f.comptes.includes(l.compte) && f.re.test(String(l.libelle || '')));
  // relecture 2 (mineur) : écriture à 0 écartée
  const ecr = (fec || []).filter((l) => l && aDe(l.date) && /^[267]/.test(String(l.compte)) && !horsJuge.has(l.journal) && Number.isInteger(l.debit) && Number.isInteger(l.credit) && l.debit !== l.credit);
  /** @type {any[]} */ const ecarts = [];
  const ecart = (/** @type {any} */ x) => ecarts.push(x);
  /** @type {any[]} */ const juges = [];
  for (const l of ecr) {
    const m = l.debit - l.credit;
    if (exclus[l.compte]) { ecart({ cle: l.cle, sens: 'fec', compte: l.compte, date: l.date, montant: m, libelle: l.libelle || null, statut: 'autre-etape', cause: `compte exclu : ${exclus[l.compte]}` }); continue; }
    // relecture 1 (MINEUR) : amortissements (28…) et dotations (68…) jugés à l'étape 6 avec le registre des immobilisations
    if (/^(28|68)/.test(String(l.compte))) { ecart({ cle: l.cle, sens: 'fec', compte: l.compte, date: l.date, montant: m, libelle: l.libelle || null, statut: 'autre-etape', cause: 'amortissement ou dotation : jugé à l’étape 6 (registre des immobilisations et tableau du cabinet)' }); continue; }
    const s = source(l);
    if (s) { ecart({ cle: l.cle, sens: 'fec', compte: l.compte, date: l.date, montant: m, libelle: l.libelle || null, statut: 'autre-etape', source: s.id, cause: `étape 3 : source ${s.id} (versements et frais jugés sur son relevé ou son compte rendu)` }); continue; }
    juges.push({ ...l, montant: m });
  }
  const ban = (lignes || []).filter((b) => b && b.type === 'lmnp' && b.pcg && aDe(b.date) && Number.isInteger(b.montant));
  const comptes = [...new Set([...juges.map((l) => l.compte), ...ban.map((b) => b.pcg)])].sort();
  // relecture 2 (mineur) : un devis n'est jamais une dépense passée
  const lmnp = (pieces || []).filter((p) => p && p.domaine === 'lmnp' && Number.isInteger(p.montant) && p.montant !== 0 && p.date && p.type !== 'devis');
  /** @type {Map<string, any>} */ const lienDe = new Map((liens || []).filter((x) => x && x.piece).map((x) => [x.piece, x]));
  const lignesDe = (/** @type {any} */ p) => { const x = lienDe.get(p.cle); return !x ? [] : Array.isArray(x.lignes) && x.lignes.length ? x.lignes : x.ligne ? [x.ligne] : []; };
  const prises = new Set();
  // relecture 1 (GRAVE) : une ligne rapprochée à l'étape 1 sert UNE écriture ; relecture 2 : celles prises par une pièce sont à part
  // (un paiement groupé paie plusieurs pièces), avec la clé de l'écriture qui les a prises
  /** @type {Set<string>} */ const lignesPrises = new Set();
  /** @type {Map<string, any>} */ const parPiece = new Map();
  const parCompte = [];
  /** @type {{ l: any, c: string }[]} */ const restes = [];
  // étape 1 pour TOUS les comptes d'abord (relecture 1, GRAVE : une ligne rapprochée d'une écriture n'est jamais reprise par une pièce)
  const parC = comptes.map((c) => {
    const e = juges.filter((l) => l.compte === c), b = ban.filter((l) => l.pcg === c).map((l) => ({ ...l, montant: -l.montant }));
    // relecture 1 (MINEUR) : mêmes groupes que le juge de l'étape 4 (passée puis annulée, somme d'une règle, HT + TVA)
    const p = apparierGroupes(/** @type {{ gauche: any[], droite: any[] }} */ (apparier(e, b, cfg.fenetreJours || 120)));
    for (const l of b) if (!p.droite.includes(l)) lignesPrises.add(l.id);
    return { c, e, b, p };
  });
  for (const { c, e, b, p } of parC) {
    let egal = e.reduce((t, x) => t + x.montant, 0) - p.gauche.reduce((t, x) => t + x.montant, 0);
    /** @type {{ piece: string, montant: number }[]} */ const piecesC = [];
    for (const l of p.gauche) {
      const dates = [l.date, isoDe(l.piece_date)].filter(Boolean);
      const pc = lmnp.find((q) => !prises.has(q.cle) && q.montant === l.montant && dates.includes(String(q.date)));
      if (pc) {
        prises.add(pc.cle);
        const ls = lignesDe(pc);
        if (ls.length && !ls.some((id) => lignesPrises.has(id))) { for (const id of ls) parPiece.set(id, [...(parPiece.get(id) || []), { ecriture: l.cle, compte: c, piece: pc }]); egal += l.montant; piecesC.push({ piece: pc.cle, montant: l.montant }); continue; }
        ecart({ cle: l.cle, sens: 'fec', compte: c, date: l.date, montant: l.montant, libelle: l.libelle || null, piece: pc.cle, statut: 'a-prouver',
          cause: ls.length ? `pièce ${pc.vendeur} du ${pc.date} (${euros(pc.montant)}) : son paiement est déjà rapproché d’une autre écriture du cabinet (écriture en double ?)`
            : `pièce ${pc.vendeur} du ${pc.date} (${euros(pc.montant)}) sans paiement relié : ${(lienDe.get(pc.cle) || {}).raison || 'liens pas encore calculés'}` });
        continue;
      }
      restes.push({ l, c });
    }
    // lot 28 (ecarts-4) : ce qui fait « egal » est gardé (liasse : une ligne de banque seule ne prouve rien sans sa pièce reliée)
    const rapprochees = b.filter((l) => !p.droite.includes(l)).map((l) => ({ ligne: l.id, montant: l.montant }));
    parCompte.push({ compte: c, fec: e.reduce((t, x) => t + x.montant, 0), banque: b.reduce((t, x) => t + x.montant, 0), egal, rapprochees, pieces: piecesC });
  }
  // 2 bis (lot 23) : montant + tous les mots du vendeur imprimé dans le libellé de l'écriture, dates à au plus la fenêtre, candidat unique
  const fen = cfg.fenetreJours || 120, jr = (/** @type {string} */ d) => Date.parse(`${d}T12:00:00Z`) / 864e5;
  const pasVendeur = pasVendeurDe(biens);
  const motDans = (/** @type {any} */ pc, /** @type {any} */ lib) => motDuVendeurDans(pc.vendeur, lib, pasVendeur);
  // relecture lot 23 (GRAVE) : pièce de l'exercice seulement (une pièce d'un autre exercice a été payée pour lui)
  const cands = (/** @type {any} */ l) => lmnp.filter((q) => !prises.has(q.cle) && aDe(q.date) && q.montant === l.montant && Math.abs(jr(String(q.date)) - jr(l.date)) <= fen && motDans(q, l.libelle));
  const candsDe = new Map(restes.map((r) => [r, cands(r.l)]));
  for (const r of restes) {
    const { l, c } = r, k = /** @type {any[]} */ (candsDe.get(r)), pc = k.length === 1 ? k[0] : null;
    // relecture lot 23 (GRAVE) : la pièce est candidate d'une seule écriture restante, toutes comptées (rien n'est deviné)
    if (pc && [...candsDe.values()].filter((x) => x.includes(pc)).length === 1) {
      prises.add(pc.cle);
      const ls = lignesDe(pc), mot = motDans(pc, l.libelle);
      if (ls.length && !ls.some((id) => lignesPrises.has(id))) {
        for (const id of ls) parPiece.set(id, [...(parPiece.get(id) || []), { ecriture: l.cle, compte: c, piece: pc }]);
        const pcC = /** @type {any} */ (parCompte.find((x) => x.compte === c)); pcC.egal += l.montant; pcC.pieces.push({ piece: pc.cle, montant: l.montant }); continue;
      }
      ecart({ cle: l.cle, sens: 'fec', compte: c, date: l.date, montant: l.montant, libelle: l.libelle || null, piece: pc.cle, statut: 'a-prouver',
        cause: `pièce ${pc.vendeur} du ${pc.date} (${euros(pc.montant)}, « ${mot} » dans le libellé) ${ls.length ? ': son paiement est déjà rapproché d’une autre écriture du cabinet (écriture en double ?)' : `sans paiement relié : ${(lienDe.get(pc.cle) || {}).raison || 'liens pas encore calculés'}`}` });
      continue;
    }
    ecart({ cle: l.cle, sens: 'fec', compte: c, date: l.date, montant: l.montant, libelle: l.libelle || null, statut: 'a-prouver', cause: 'écriture du cabinet sans ligne de banque ni pièce LMNP au même montant (pièce du jour de l\'écriture, ou dont le vendeur est dans le libellé)' });
  }
  // lignes classées sans écriture : après toutes les pièces (relecture 2 : une ligne prise par la pièce d'une écriture d'un autre
  // compte est un écart de classement, pas une ligne absente du FEC)
  /** @type {Map<string, any[]>} */ const horsFecDe = new Map();
  for (const pc of lmnp) for (const id of lignesDe(pc)) if (!prises.has(pc.cle)) horsFecDe.set(id, [...(horsFecDe.get(id) || []), pc]);
  /** @type {Set<string>} */ const enEcart = new Set();
  for (const { c, p } of parC) for (const l of p.droite) {
    // relecture 4 : un paiement = un seul écart, qui nomme chaque pièce du paiement (écriture et compte du cabinet, ou absente du FEC)
    const xs = parPiece.get(l.id) || [], qs = horsFecDe.get(l.id) || [];
    // paiement payé en entier par les pièces d'écritures de ce même compte : pas d'écart
    if (xs.length && !qs.length && xs.every((x) => x.compte === c)) continue;
    enEcart.add(l.id);
    // relecture 5 : les pièces passées sur ce même compte sont citées et leur part retirée du montant (déjà comptée « égal »)
    const memes = xs.filter((x) => x.compte === c), part = memes.reduce((t, x) => t + x.piece.montant, 0);
    const autres = xs.filter((x) => x.compte !== c).map((x) => `écriture du cabinet ${x.ecriture} au compte ${x.compte} (pièce ${x.piece.vendeur} du ${x.piece.date})`);
    const absentes = qs.map((q) => `pièce ${q.vendeur} du ${q.date} absente du FEC ${an}`);
    const egales = memes.map((x) => `écriture du cabinet ${x.ecriture} au compte ${c} (pièce ${x.piece.vendeur} du ${x.piece.date}, ${euros(x.piece.montant)} déjà égale, retirée)`);
    const pc0 = xs.length ? xs[0].piece : qs.length ? qs[0] : null;
    ecart({ cle: l.id, sens: 'banque', compte: c, date: l.date, montant: l.montant - part, libelle: l.libelle || null, ...(pc0 ? { piece: pc0.cle } : {}), statut: 'a-prouver',
      cause: autres.length ? `classement : notre ligne classée ${c} (règle ${l.regle || '?'}) ; ${[...autres, ...absentes, ...egales].join(' ; ')}`
        : `ligne de banque classée ${c} (règle ${l.regle || '?'}) sans écriture du cabinet au même montant${[...absentes, ...egales].length ? ` ; ${[...absentes, ...egales].join(' ; ')}` : ''}` });
  }
  // 6. pièce LMNP payée qu'aucune écriture du cabinet ne prend (pièces de dépense ou avoirs de l'année)
  for (const pc of lmnp) {
    // relecture 1 (MOYEN) : pièce dont le paiement est une ligne déjà rapprochée d'une écriture : elle est au FEC
    const ls = lignesDe(pc);
    if (prises.has(pc.cle) || !aDe(pc.date) || !ls.length || ls.some((id) => lignesPrises.has(id) || enEcart.has(id))) continue;
    const src = filtres.find((f) => f.re.source !== '(?:)' && f.re.test(String(pc.vendeur || '')));
    if (src) { ecart({ cle: pc.cle, sens: 'piece', compte: null, date: pc.date, montant: pc.montant, libelle: pc.vendeur || null, piece: pc.cle, statut: 'autre-etape', cause: `étape 3 : pièce de la source ${src.id} (jugée sur son relevé ou son compte rendu)` }); continue; }
    ecart({ cle: pc.cle, sens: 'piece', compte: null, date: pc.date, montant: pc.montant, libelle: pc.vendeur || null, piece: pc.cle, statut: 'a-prouver', cause: `pièce ${pc.vendeur} reliée à la banque, absente du FEC ${an} (aucune écriture au même montant, du jour de la pièce ou au vendeur dans son libellé)` });
  }
  // lot 24 : décisions d'expert (config/decisions-ecarts.json) : une décision ne vaut que si TOUS ses écarts « a-prouver » existent
  // au centime (sauf « chacun » : écart par écart) ; règle et source écrites dans la cause ; jamais un écart créé ou retiré
  for (const d of decisions || []) {
    if (!d || d.an !== an || !STATUTS_ECARTS.includes(d.statut) || !d.regle || !d.source || !Array.isArray(d.ecarts) || !d.ecarts.length) continue;
    const vus = d.ecarts.map((/** @type {any} */ x) => ecarts.find((e) => e.cle === x.cle && e.montant === x.montant && e.statut === 'a-prouver' && !e.decision));
    // relecture lot 24 : « chacun » (écart par écart) seulement pour une question « a-prouver », jamais pour justifier
    if ((!d.chacun || d.statut !== 'a-prouver') && vus.some((e) => !e)) continue;
    for (const e of vus) if (e) Object.assign(e, { statut: d.statut, decision: d.id, cause: `${e.cause} → décision ${d.id} : ${d.regle} (source : ${d.source})` });
  }
  /** @type {Record<string, number>} */ const compte = Object.fromEntries(STATUTS_ECARTS.map((s) => [s, 0]));
  for (const x of ecarts) compte[x.statut]++;
  return { version: VERSION_ECARTS, compte, comptes: parCompte, ecarts };
}
