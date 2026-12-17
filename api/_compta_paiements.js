// D222 (coordinateur pour Franck, 15/12/2026 : « la trésorerie ne compte que l'argent débité. Une facture due mais pas payée reste
// une charge pour le résultat, sans entrer dans la trésorerie » ; Arles : 10 factures de conciergerie saisies au registre, débitées
// sur aucun relevé, comptées comme sorties). Chaque ligne de charge du registre est reliée à l'argent qui l'a payée, lu :
//  1. retenue sur un versement : le payeur est une plateforme ou un gérant qui se paie sur ce qu'il reverse (Booking, gérant de
//     l'appartement…), liste écrite dans config/lmnp.json › cashflow.retenuSurVersement, cherchée dans le fournisseur et la colonne
//     « Justificatif » (ex. « Relevés Poulet », « CRG ») : le loyer est compté brut, la retenue est donc bien de l'argent parti ;
//  2. un débit lu sur un relevé (« Pointage bancaire.json ») du même montant TTC au centime, daté autour de la ligne (10 jours avant,
//     45 jours après ; ligne datée d'un mois : ce mois) ; un avoir se relie à un crédit ; chaque débit ne sert qu'une fois ;
//  3. plusieurs débits du même fournisseur (son nom dans le libellé) depuis le 1er janvier, dont la somme fait la ligne au centime
//     (ligne qui regroupe des mois : « Box janv.-oct. ») ;
//  3 bis. D341 : facture mixte (part de la location + services personnels) saisie en deux lignes du même mois et du même
//     fournisseur, l'une « Charge », l'autre « Perso » : charge + lignes perso du même bien, même fournisseur, même date = un débit
//     au centime qui nomme le fournisseur, dans la fenêtre de la ligne ; chaque ligne perso et chaque débit ne servent qu'une fois ;
//  4. un bouton à l'écran : « Payées autrement : les compter » (espèces, compte non lu) ou « Pas payées : hors trésorerie ».
// Sans aucun des 4 : la ligne sort de la trésorerie (dite à l'écran, avec les 2 boutons), elle reste au résultat comptable.
// Année close : pas appliqué (trésorerie figée, comparée à la liasse du cabinet).

const sansAccent = (/** @type {any} */ t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const cts = (/** @type {any} */ v) => (typeof v === 'number' && isFinite(v) ? Math.round(v) : null);
const jour = (/** @type {string} */ d) => Date.parse(`${d}T00:00:00Z`) / 864e5;
const MOTS_VIDES = new Set(['divers', 'impots', 'impot', 'services', 'france', 'assurance', 'les', 'des', 'sas', 'sarl']);
// D369 : jours admis après la fenêtre d'un versement de gérant pour le versement reçu avec écart (cas lu : rapport payé du 1er au 10, reçu le 12)
const ECART_APRES = 5;
// relecture D369 : écart admis au plus ce pourcentage du versement du relevé (plus grand lu : 16 %)
const ECART_MAX_PC = 25;

/** Fenêtre de dates [début, fin] (jours) où chercher le paiement d'une ligne datée d (AAAA-MM-JJ, AAAA-MM ou AAAA). */
export function fenetre(d, an) {
  const s = String(d || '');
  if (/^\d{4}-\d\d-\d\d$/.test(s)) return [jour(s) - 10, jour(s) + 45];
  if (/^\d{4}-\d\d$/.test(s)) { const a = Number(s.slice(0, 4)), m = Number(s.slice(5, 7)); return [jour(`${s}-01`) - 10, Date.UTC(a, m, 0) / 864e5 + 45]; }
  return [jour(`${an}-01-01`), jour(`${an}-12-31`) + 45];
}

/** Clé courte et stable d'une ligne du registre (date, fournisseur, montant), pour son bouton. @param {any} c */
export function cleLigne(c) {
  const t = `${c.date}|${sansAccent(c.fournisseur)}|${sansAccent(c.objet)}|${c.montant}`;
  let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

// D351 : nom du fichier d'une pièce (sans dossier ni « (page N) »), en minuscules sans accents
const cheminPiece = (/** @type {any} */ t) => sansAccent(String(t || '').replace(/\s*\(page[^)]*\)\s*$/i, '')).trim();
// relecture D351 (GRAVE) : même pièce = le chemin le plus court (dossier du bien + fichier, 2 segments au moins) termine le plus long
const memeChemin = (/** @type {string} */ a, /** @type {string} */ b) => { if (!a || !b) return false; const [c, l] = a.length <= b.length ? [a, b] : [b, a]; return c.split('/').length >= 2 && (l === c || l.endsWith(`/${c}`)); };
// D350 : la ligne du registre nomme sa pièce d'achat (ticket, facture, reçu, PDF ; D354 : appel de fonds, avis d'échéance ; jamais un relevé, « manquant » ni « ? »)
// D362 : « bon de livraison » nommé = pièce ; justificatif « Rangé » (papier rangé au dossier) quand l'objet nomme le ticket ou la facture
// relecture D371 : le mail pièce doit nommer le fournisseur de la ligne (un mot d'au moins 3 lettres de son nom)
const mailDuFournisseur = (/** @type {any} */ c, /** @type {string} */ t) => { const z = sansAccent(t); return sansAccent((c && c.fournisseur) || '').split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !MOTS_VIDES.has(w)).some((w) => new RegExp(`(^|[^a-z0-9])${w}([^a-z0-9]|$)`).test(z)); };
export const pieceAchatNommee = (/** @type {any} */ c) => { const t = String((c && c.justificatif) || '').trim(); const o = String((c && c.objet) || ''); return !!t && (/factur|ticket|re[çc]u|\.pdf\b|appel de fonds|avis d.[ée]ch[ée]ance|bon de livraison|preuve d.achat/i.test(t) || (/\bmail\b/i.test(t) && /\b(dossier|n[°o]|r[ée]f[ée]rence|commande)\s*:?\s*\d{4,}/i.test(t) && /\b\d{2}\/\d{2}\/\d{4}\b/.test(t) && mailDuFournisseur(c, t)) || (/^rang[ée]$/i.test(t) && /\b(ticket|facture)\b|preuve d.achat/i.test(o) && !/manquant|introuvable|[àa] trouver|\?|\bsans\b|\bpas d|perdu|absent/i.test(o))) && !/(^|[^a-zà-ÿ])relev|manquant|introuvable|[àa] trouver|\?|\bsans\b|\bpas d|\baucun|non fourni|perdu|absent|[àa] relancer|[àa] demander|[àa] obtenir|en attente|demand[ée]|attendu|envoy[ée]|non re[çc]u|pas re[çc]u|r[ée]clam/i.test(t); }; // D366 : « prélèvement » ≠ relevé ; preuve d'achat = pièce ; D371 : mail du fournisseur daté qui cite son dossier, sa commande ou sa référence = pièce

// D359 (Franck 16/12/2026 : Monoprix, cordonnerie « payé en liquide ») : remarque « payé en espèces / en liquide » sans doute
// (jamais « probable », « ? », « à vérifier », « pas payé ») + Justificatif qui nomme un ticket ou une facture = payée sans débit.
export const payeEnEspeces = (/** @type {any} */ c) => { const r = String((c && c.remarque) || ''), d = r.replace(/reste [àa] payer\s*:?\s*\d[\d\s.,]*(?:€|eur)?\s*,?\s*(?:pay[ée] en )?(?:esp[eè]ces?|liquide)(?![a-z])/gi, ' '); return /\b(pay|r[ée]gl)[ée]e?s? en (esp[eè]ces?|liquide)(?![a-z])/i.test(r) && !/probable|peut[- ][êe]tre|\?|[àa] v[ée]rifier|\b(non|pas|jamais|sera|seront|doit|devra|reste|encore)\b/i.test(d) && pieceAchatNommee(c); }; // D384 : ligne de ticket « reste à payer <montant>, espèces » ≠ doute

// D359 (Franck 16/12/2026 : conciergerie Arles « je les dois bien, je les payerai le 31/12 ») : compta d'engagement, la facture
// 2026 reste une charge 2026 ; remarque « impayée » ou « charge à payer » + n° de facture (FAC…) ou Justificatif nommé = charge à
// payer, hors trésorerie, jamais « à prouver ». Un débit lu passe avant (la ligne n'arrive ici que sans débit).
export const chargeAPayer = (/** @type {any} */ c) => { const r = String((c && c.remarque) || ''); return /(\bimpay[ée]e?s?|\bcharges? [àa] payer)(?![a-z])/i.test(r) && !/probable|peut[- ][êe]tre|\?|[àa] v[ée]rifier|r[ée]gl[ée]e?|sold[ée]e?|plus impay|pay[ée]e? le|locataire/i.test(r) && (pieceAchatNommee(c) || /\bFAC[-\w]*\d{4,}/.test(r)); };

/** Mot du fournisseur cherché dans les libellés de banque (le plus long, 4 lettres au moins), null si aucun. @param {any} f */
function motFournisseur(f) {
  const mots = sansAccent(f).split(/[^a-z0-9]+/).filter((m) => m.length >= 4 && !MOTS_VIDES.has(m));
  return mots.sort((a, b) => b.length - a.length)[0] || null;
}

// D362 : banques nommées au registre → compte du pointage (nom du compte, sans accent, en minuscules)
const BANQUES = /** @type {[RegExp, RegExp][]} */ ([[/^(?:sg|soci[ée]t[ée] g[ée]n[ée]rale)$/i, /societe generale/], [/^bred$/i, /bred/], [/^bunq$/i, /bunq/], [/^(?:ca|cr[ée]dit agricole)$/i, /credit agricole/], [/^lcl$/i, /lcl/], [/^n26$/i, /n26/]]);
const CITE = /\b(SG|BRED|bunq|CA|LCL|N26|Soci[ée]t[ée] G[ée]n[ée]rale|Cr[ée]dit Agricole)\b([^;.()+,=]{0,40}?)\b(\d{2})\/(\d{2})\b(?:[^;()]{0,40}?(\d{1,5},\d{2}(?:\s*\+\s*\d{1,5},\d{2})*))?/g;
/** D362 : débits cités dans l'objet ou la remarque des lignes sans débit, regroupés. Pur. @param {any[]} lignes @param {any[]} D @param {Set<number>} pris @param {number} an */
export function citesDe(lignes, D, pris, an) {
  const parLigne = new Map(), cle = (/** @type {any} */ x) => x.i;
  for (const c of lignes) {
    const t = `${c.objet || ''} ; ${c.remarque || ''}`, v = cts(c.montant);
    if (!v) continue;
    const trouves = new Map(); let ko = false, n = 0;
    for (const m of t.matchAll(CITE)) {
      const avant = t.slice(Math.max(0, (m.index || 0) - 25), m.index);
      const apres = t.slice((m.index || 0) + m[0].length, (m.index || 0) + m[0].length + 15); // relecture D362 : « 5,99 remboursé » = crédit
      if (/rembours|rembt|\bavoir\b|\bretour\b|cr[ée]dit/i.test(avant + m[2]) || /^\s*\(?(?:rembours|rembt|avoir|retour|cr[ée]dit)/i.test(apres)) continue;
      const banque = BANQUES.find(([r]) => r.test(m[1])); if (!banque) continue;
      const d0 = jour(`${an}-${m[4]}-${m[3]}`); if (!isFinite(d0)) continue;
      const montants = m[5] ? m[5].split('+').map((s) => Math.round(Number(s.trim().replace(',', '.')) * 100)) : [Math.abs(v)];
      const fois = new Map();
      for (const mt of montants) {
        n++;
        // même débit cité deux fois (objet et remarque) = une fois ; « 45,59 + 45,59 » = deux débits distincts
        const k = `${banque[1].source}|${m[3]}/${m[4]}|${mt}`, f = (fois.get(mt) || 0) + 1; fois.set(mt, f);
        if (trouves.has(`${k}|${f}`)) continue;
        const deja = new Set(trouves.values());
        const tous = D.filter((x) => !x.credit && !pris.has(x.i) && x.c === mt && banque[1].test(sansAccent(x.compte)) && jour(x.date) >= d0 && jour(x.date) <= d0 + 5 && (!x.bien || x.bien === c.bien) && (!x.pour || x.pour === c.bien));
        // le même débit redit autrement (date de la carte puis date du relevé) : déjà trouvé, rien de plus
        if (tous.length && tous.every((x) => deja.has(x))) continue;
        const ds = tous.filter((x) => !deja.has(x));
        // citation sans montant écrit (date seule, ex. « relevé SG du 22/04 ») et rien trouvé : ce n'est pas un débit cité, ignorée
        if (!m[5] && !ds.length) { n--; continue; }
        // « 45,59 + 45,59 + 45,59 » : autant de débits identiques que de fois cité, ni plus ni moins
        const total = montants.filter((x) => x === mt).length;
        if (ds.length !== total - f + 1) { ko = true; break; }
        ds.sort((x, y) => x.i - y.i); trouves.set(`${k}|${f}`, ds[0]);
      }
      if (ko) break;
    }
    if (!ko && n) {
      // même débit cité deux fois dans la ligne (objet et remarque) = une fois
      const uniq = [...new Set(trouves.values())];
      parLigne.set(c.id, { c, debits: uniq });
    }
  }
  // groupes : lignes reliées par un débit commun
  const groupes = /** @type {{ lignes: any[], debits: any[], somme: number, total: number, part: boolean }[]} */ ([]);
  const vus = new Set();
  for (const [id, e] of parLigne) {
    if (vus.has(id)) continue;
    const g = { lignes: [e.c], debits: [...e.debits] }; vus.add(id);
    let change = true;
    while (change) { change = false; for (const [id2, e2] of parLigne) if (!vus.has(id2) && e2.debits.some((x) => g.debits.includes(x))) { vus.add(id2); g.lignes.push(e2.c); e2.debits.forEach((x) => { if (!g.debits.includes(x)) g.debits.push(x); }); change = true; } }
    const somme = g.lignes.reduce((a, c) => a + Number(cts(c.montant)), 0), total = g.debits.reduce((a, x) => a + Number(x.c), 0);
    if (somme > 0 && somme <= total && new Set(g.lignes.map((c) => c.bien)).size === 1) groupes.push({ ...g, somme, total, part: somme < total });
  }
  void cle;
  return groupes;
}

/**
 * Relie chaque ligne à son paiement. lignes = [{ id, bien, date, fournisseur, objet, justificatif, montant (centimes TTC) }] ;
 * debits = lignes du pointage ({ date, montant ≥ 0 en euros, sens, libelle, compte }) ; retenu = RegExp ; regles = Set d'empreintes
 * réglées ({ paye: cle => bool, nonPaye: cle => bool }). Renvoie Map id → { comment, detail?, debits? } ; comment = 'retenu' |
 * 'debit' | 'somme' | 'bouton' | 'nonpaye' | 'aucun'. Pur.
 * couverture = Map compte → Set de mois « AAAA-MM » lus (pointage › releves) : sans relevé lu au moins 30 jours après la ligne sur
 * chaque compte actif ce mois-là, la ligne est « a_lire » (gardée en trésorerie : un relevé non lu ne prouve rien).
 * persos = lignes « Perso » du registre (bien, date, fournisseur, montant en centimes), pour les factures mixtes (D341).
 * @param {{ lignes: any[], debits: any[]|null, retenu?: RegExp|null, estPaye?: (cle: string, bien: string) => boolean, estNonPaye?: (cle: string, bien: string) => boolean, an: number, couverture?: Map<string, Set<string>>|null, persos?: any[] }} p
 */
export function relierPaiements({ lignes, debits, retenu = null, estPaye = () => false, estNonPaye = () => false, an, couverture = null, persos = [] }) {
  const mois = (/** @type {number} */ j) => new Date(j * 864e5).toISOString().slice(0, 7);
  const lu = (/** @type {any} */ c) => { // relevés lus sur toute la période où le paiement est attendu (ligne → 30 jours après)
    if (!couverture || !couverture.size) return false;
    const [d0] = fenetre(c.date, an), m0 = mois(d0 + 10), m1 = mois(d0 + 40);
    const actifs = [...couverture.values()].filter((s) => s.has(m0));
    return actifs.length > 0 && actifs.every((s) => s.has(m1));
  };
  const out = new Map();
  const D = (debits || []).map((l, i) => ({ i, date: String(l && l.date || '').slice(0, 10), c: cts(Math.abs(Number(l && l.montant) * 100)), credit: l && (l.sens === 'credit' || Number(l.montant) < 0), lib: sansAccent(l && l.libelle), compte: l && l.compte, bien: l && l.bien || null, pour: l && l.pour || null, defaut: !!(l && l.defaut), entree: !!(l && l.entree), piece: l && l.statut === 'justifié' ? cheminPiece(l.justif) : '', pieces: l && l.statut === 'justifié' && String(l.justif || '').includes(' + ') ? String(l.justif).split(' + ').map(cheminPiece).filter(Boolean) : [] })).filter((x) => x.c != null && /^\d{4}-\d\d-\d\d$/.test(x.date));
  const pris = new Set(), persoPris = new Set();
  const lieux = new Set((lignes || []).flatMap((c) => sansAccent(c && c.bien).split(/[^a-z0-9]+/)).filter((m) => m.length >= 4)); // D350
  const reste = [];
  // 1 et 4 d'abord (sans débit), puis les débits exacts des lignes datées au jour avant celles datées du mois (plus sûres)
  for (const c of lignes) {
    const k = cleLigne(c);
    if (cts(c.montant) === 0) { out.set(c.id, { comment: 'debit', detail: 'montant nul : rien à payer', cle: k }); continue; } // D349 : bloc découpé à 0 €, même chez un gérant
    if (estNonPaye(k, c.bien)) { out.set(c.id, { comment: 'nonpaye', cle: k }); continue; }
    // D250 : dépense payée par l'agence sur le compte du gérant (débit lu sur son relevé, réservé à ce bien) : même montant au centime
    // dans la fenêtre de la ligne, un seul débit possible = payée ; seulement pour une charge que la règle « retenue sur versement » vise (relecture)
    const vm = cts(c.montant), fm = fenetre(c.date, an);
    const dm = vm && retenu && retenu.test(`${c.fournisseur || ''} ${c.justificatif || ''}`) ? D.filter((x) => !x.defaut && x.bien && x.bien === c.bien && !pris.has(x.i) && !x.credit && x.c === Math.abs(vm) && vm > 0 && jour(x.date) >= fm[0] && jour(x.date) <= fm[1]) : [];
    if (dm.length === 1) { pris.add(dm[0].i); out.set(c.id, { comment: 'debit', debits: [dm[0]], cle: k }); continue; }
    if (retenu && retenu.test(`${c.fournisseur || ''} ${c.justificatif || ''}`)) { out.set(c.id, { comment: 'retenu', cle: k }); continue; }
    reste.push(c);
  }
  const ordre = reste.slice().sort((a, b) => (String(b.date).length - String(a.date).length) || String(a.date).localeCompare(String(b.date)));
  const sansDebit = [], secondTour = [];
  const autresMots = /** @type {[any, string][]} */ ((lignes || []).map((c) => [c.id, motFournisseur(c.fournisseur)]).filter(([, m]) => !!m));
  // D351 : deux tours ; 1er tour = débit sûr (même pièce que la ligne, ou nom du fournisseur) pour toutes les lignes ; 2e tour =
  // montant seul / taxe foncière : un débit qui nomme un autre fournisseur n'est plus pris d'abord par le montant seul d'une autre ligne
  for (const tour of [1, 2]) for (const c of tour === 1 ? ordre : secondTour) {
    const v = cts(c.montant);
    if (v == null || v === 0) { out.set(c.id, { comment: 'debit', detail: 'montant nul : rien à payer', cle: cleLigne(c) }); continue; }
    const [d0, d1] = fenetre(c.date, an), credit = v < 0, a = Math.abs(v);
    const dans = D.filter((x) => !pris.has(x.i) && (!x.bien || x.bien === c.bien) && (!x.pour || x.pour === c.bien) && x.credit === credit && x.c === a && jour(x.date) >= d0 && jour(x.date) <= d1); // D250 : débit du compte du gérant = ce bien seul
    // relecture D222 : 1) même montant ET nom du fournisseur dans le libellé ; 2) montant seul : un seul débit possible, montant non rond
    const mot = motFournisseur(c.fournisseur), tous = mot ? dans.filter((x) => x.lib.includes(mot)) : [];
    // D350 : débit « perso par défaut » seulement s'il nomme le fournisseur et que la ligne nomme sa pièce ; un débit sûr d'abord
    // (un des mots du fournisseur, pas seulement le plus long : « Gifi Arles », « Marché aux affaires (MVDA) »)
    // relecture D350 (GRAVE) : mot entier, jamais le nom d'un bien (ville écrite sur les libellés de carte), un seul débit possible
    const mots = sansAccent(c.fournisseur).split(/[^a-z0-9]+/).filter((m) => m.length >= 4 && !MOTS_VIDES.has(m) && !lieux.has(m));
    const sur = tous.filter((x) => !x.defaut), parDefaut = pieceAchatNommee(c) ? dans.filter((x) => x.defaut && mots.some((m) => new RegExp(`\\b${m}\\b`).test(x.lib))) : [];
    const avecNom = sur.length ? sur : parDefaut.length === 1 ? parDefaut : [];
    const surs = dans.filter((x) => !x.defaut); // relecture D350 : la règle du montant seul ignore les débits « par défaut » (comme avant)
    // D346 : 3) débit que le pointage a rattaché à CE bien (papier rangé dans son dossier, ou décision « lmnp <bien> ») : seul de ce
    // montant dans la fenêtre = payé, même rond ou entouré d'autres débits du même montant (virement entre comptes du même jour)
    // relecture D346 (GRAVE) : seulement pour la taxe foncière du registre (débit de taxe foncière, bienDuDebit)
    const pourBien = /taxe fonci/i.test(sansAccent(`${c.objet || ''} ${c.categorie || ''}`)) ? dans.filter((x) => x.pour === c.bien && !x.defaut) : [];
    // D351 : débit que le pointage a justifié par la MÊME pièce que la ligne (même nom de fichier) = sûr, avant le nom
    // relecture D351 : au montant seul, jamais un débit qui nomme le fournisseur d'une autre ligne du registre
    // relecture D354 (MOYEN) : au montant seul, un crédit lu (avoir) seulement s'il se dit remboursement, jamais un loyer
    const libres = surs.filter((x) => !autresMots.some(([id, m]) => id !== c.id && x.lib.includes(m)) && (!x.entree || (/rembt|rembours|refund|\b(?:avoir|retour)\b/.test(x.lib) && !/\bloyers?\b/.test(x.lib))));
    const fc = cheminPiece(c.justificatif), memePiece = fc ? surs.filter((x) => memeChemin(x.piece, fc)) : [];
    const cand = memePiece.length ? memePiece : avecNom.length ? avecNom : tour === 1 ? [] : libres.length === 1 && a % 1000 !== 0 ? libres : pourBien.length === 1 ? pourBien : [];
    if (cand.length) {
      const ref = /^\d{4}-\d\d-\d\d$/.test(String(c.date)) ? jour(String(c.date)) : (d0 + d1) / 2;
      cand.sort((x, y) => Math.abs(jour(x.date) - ref) - Math.abs(jour(y.date) - ref));
      pris.add(cand[0].i);
      out.set(c.id, { comment: 'debit', debits: [cand[0]], cle: cleLigne(c) });
    } else if (tour === 1) secondTour.push(c); else sansDebit.push(c);
  }
  // D341 (étape 3 bis), avant les sommes de l'étape 3, lignes les plus anciennes d'abord : facture mixte = charge + lignes perso du
  // même bien, même fournisseur, même date (valide) = un débit nommé ; relecture : ligne datée d'un mois = débit de CE mois seulement,
  // ligne datée au jour = débit de ce jour à 20 jours après (jamais le débit de la facture d'un autre mois) ; remise perso négative
  // admise, total > 0
  const mixtes = new Set();
  // D362 (Franck 16/12/2026 17 h 05 : « virer des lignes en direct » ; coordinateur 17 h 04 : ligne mixte = part d'un débit, achat en
  // plusieurs débits, noms de libellés qui diffèrent) : débit CITÉ au registre (objet ou remarque : « <banque> [carte X…] JJ/MM [« libellé »]
  // montant [+ montant…] », ex. « Débit SG 13/07 « MVDA » 5,99 », « débit bunq 05/10 116,82 ») = lu sur le relevé de cette banque, daté
  // de JJ/MM à 5 jours après, au centime, un seul possible et libre ; sans montant écrit : le montant TTC de la ligne. Les lignes qui
  // citent un même débit forment un groupe (ex. appel de fonds + avoir déduit = un débit ; 3 factures + avoir = 2 débits) : payé si
  // tous les débits cités sont trouvés et que la somme des lignes (> 0) ne dépasse pas celle des débits (ligne = part d'un débit :
  // assurance d'une copropriété mixte, facture mixte). Un débit cité après « rembours/avoir/retour » est un crédit : ignoré.
  const citees = citesDe(sansDebit, D, pris, an);
  for (const g of citees) {
    for (const x of g.debits) pris.add(x.i);
    for (const c of g.lignes) { mixtes.add(c.id); out.set(c.id, { comment: 'somme', debits: g.debits, cle: cleLigne(c), detail: g.part ? `part d'un débit cité au registre (${g.lignes.length} ligne(s) = ${(g.somme / 100).toFixed(2).replace('.', ',')} sur ${(g.total / 100).toFixed(2).replace('.', ',')})` : `débit cité au registre (${g.lignes.length} ligne(s) = ${g.debits.length} débit(s))` }); }
  }
  for (const c of sansDebit.slice().sort((x, y) => String(x.date).localeCompare(String(y.date)))) {
    const v = cts(c.montant), mot = motFournisseur(c.fournisseur), ds = String(c.date || '');
    if (!mot || !v || v <= 0 || !/^\d{4}-\d\d(-\d\d)?$/.test(ds)) continue;
    const pp = (persos || []).map((x, j) => ({ x, j })).filter(({ x, j }) => !persoPris.has(j) && x && x.bien === c.bien && String(x.date) === ds && sansAccent(x.fournisseur) === sansAccent(c.fournisseur) && cts(x.montant) != null && cts(x.montant) !== 0);
    if (!pp.length) continue;
    const tot = v + pp.reduce((s, { x }) => s + (cts(x.montant) || 0), 0);
    if (tot <= 0) continue;
    const dans = (/** @type {string} */ d) => (ds.length === 7 ? d.slice(0, 7) === ds : jour(d) >= jour(ds) && jour(d) <= jour(ds) + 20);
    const dd = D.filter((x) => !x.defaut && !pris.has(x.i) && (!x.bien || x.bien === c.bien) && !x.credit && x.c === tot && x.lib.includes(mot) && dans(x.date)).sort((x, y) => x.date.localeCompare(y.date));
    if (!dd.length) continue;
    pris.add(dd[0].i); pp.forEach(({ j }) => persoPris.add(j)); mixtes.add(c.id);
    out.set(c.id, { comment: 'somme', debits: [dd[0]], cle: cleLigne(c), detail: `facture partagée : part location + ${pp.length} ligne(s) perso = débit` });
  }
  // D349 : facture répartie entre plusieurs biens (même fournisseur, même date, au moins 2 biens) = UN débit au centime qui nomme
  // le fournisseur, dans la fenêtre de la date ; chaque part est payée par ce débit (il ne sert qu'une fois)
  const groupes = new Map();
  for (const c of sansDebit) {
    const v = cts(c.montant), mot = motFournisseur(c.fournisseur), ds = String(c.date || '');
    if (mixtes.has(c.id) || !mot || !v || v <= 0 || !/^\d{4}-\d\d(-\d\d)?$/.test(ds)) continue;
    const g = `${sansAccent(c.fournisseur)}|${ds}`; if (!groupes.has(g)) groupes.set(g, []); groupes.get(g).push(c);
  }
  for (const g of [...groupes.values()].sort((x, y) => String(x[0].date).localeCompare(String(y[0].date)))) {
    // relecture D349 : une seule facture = chaque ligne se dit « 1/N » de la facture, N = nombre de lignes, un bien par ligne
    const parts = g.map((c) => /\b1\s*\/\s*(\d+)\b/.exec(String(c.objet || '')));
    if (g.length < 2 || new Set(g.map((c) => c.bien)).size !== g.length || !parts.every((m) => m && Number(m[1]) === g.length)) continue;
    const tot = g.reduce((s, c) => s + (cts(c.montant) || 0), 0), mot = motFournisseur(g[0].fournisseur), ds = String(g[0].date);
    // relecture D349 : comme D341, ligne datée d'un mois = débit de CE mois ; datée au jour = de ce jour à 20 jours après ; débit rattaché à un bien jamais
    const dans = (/** @type {string} */ d) => (ds.length === 7 ? d.slice(0, 7) === ds : jour(d) >= jour(ds) && jour(d) <= jour(ds) + 20);
    const dd = D.filter((x) => !x.defaut && !pris.has(x.i) && !x.bien && !x.pour && !x.credit && x.c === tot && !!mot && x.lib.includes(mot) && dans(x.date)).sort((x, y) => x.date.localeCompare(y.date));
    if (!dd.length) continue;
    pris.add(dd[0].i);
    for (const c of g) { mixtes.add(c.id); out.set(c.id, { comment: 'somme', debits: [dd[0]], cle: cleLigne(c), detail: `facture répartie entre ${g.length} biens : somme des parts = un débit` }); }
  }
  // D356 : débit justifié par le pointage avec PLUSIEURS pièces (« A + B ») : chaque pièce nommée par une seule ligne du registre
  // (Charge sans débit, ou Perso du même achat), même bien, somme des lignes (TTC) = débit au centime = toutes payées par ce débit
  for (const x of D) {
    if (pris.has(x.i) || x.credit || x.defaut || x.pieces.length < 2 || new Set(x.pieces).size !== x.pieces.length || x.date.slice(0, 4) !== String(an)) continue;
    // relecture : la pièce est comptée sur TOUTES les lignes (payées ou non) et tous les Perso : un seul nommant chaque pièce, et il est libre
    const nomme = (/** @type {any} */ v, /** @type {string} */ f) => v && cts(v.montant) !== 0 && memeChemin(cheminPiece(v.justificatif), f);
    const parPiece = x.pieces.map((f) => ({ tous: (lignes || []).filter((c) => nomme(c, f)).length + (persos || []).filter((y) => nomme(y, f)).length,
      ch: sansDebit.filter((c) => !mixtes.has(c.id) && nomme(c, f)),
      pe: (persos || []).map((y, j) => ({ y, j })).filter(({ y, j }) => !persoPris.has(j) && nomme(y, f)) }));
    if (!parPiece.every((p) => p.tous === 1 && p.ch.length + p.pe.length === 1) || !parPiece.some((p) => p.ch.length)) continue;
    const ch = parPiece.flatMap((p) => p.ch), pe = parPiece.flatMap((p) => p.pe);
    if (new Set([...ch.map((c) => c.id), ...pe.map(({ j }) => 'p' + j)]).size !== x.pieces.length) continue;
    if (new Set([...ch.map((c) => c.bien), ...pe.map(({ y }) => y.bien)]).size !== 1 || (x.bien && x.bien !== ch[0].bien) || (x.pour && x.pour !== ch[0].bien)) continue;
    if (pe.some(({ y }) => cts(y.montant) == null) || ch.some((c) => cts(c.montant) == null)) continue;
    if (ch.reduce((a, c) => a + Number(cts(c.montant)), 0) + pe.reduce((a, { y }) => a + Number(cts(y.montant)), 0) !== x.c) continue;
    pris.add(x.i); pe.forEach(({ j }) => persoPris.add(j));
    for (const c of ch) { mixtes.add(c.id); out.set(c.id, { comment: 'somme', debits: [x], cle: cleLigne(c), detail: `un débit pour ${x.pieces.length} pièces nommées au registre` }); }
  }
  // D358 : commande payée en plusieurs prélèvements qui citent tous son n° (« 407-1234567-1234567 ») : la ligne qui porte ce n°
  // (objet, justificatif ou remarque), seule à le porter, est payée quand la somme de ces débits (libres, 0 à 40 jours après la
  // ligne) = son montant TTC au centime ; un débit qui cite le n° hors de la fenêtre ou déjà pris : rien
  const REF = /\b\d{3}-\d{7}-\d{7}\b/g, refsDe = (/** @type {any} */ c) => [...new Set(String(`${c.objet || ''} ${c.justificatif || ''} ${c.remarque || ''}`).match(REF) || [])];
  for (const c of sansDebit) {
    if (mixtes.has(c.id) || !(Number(cts(c.montant)) > 0)) continue;
    const rs = refsDe(c);
    if (rs.length !== 1 || (lignes || []).filter((o) => o && o.id !== c.id && refsDe(o).includes(rs[0])).length) continue;
    const re = new RegExp(`(^|[^0-9])${rs[0]}([^0-9]|$)`); // relecture D358 : n° entier, jamais dans un nombre plus long
    const tous = D.filter((x) => !x.credit && re.test(x.lib));
    const d0 = jour(String(c.date).length === 7 ? `${c.date}-01` : String(c.date).slice(0, 10));
    if (!tous.length || !isFinite(d0) || tous.some((x) => pris.has(x.i) || jour(x.date) < d0 || jour(x.date) > d0 + 40 || (x.bien && x.bien !== c.bien) || (x.pour && x.pour !== c.bien))) continue;
    if (tous.some((x) => x.defaut) && !pieceAchatNommee(c)) continue; // relecture D358 : comme D350, débit perso par défaut seulement si la ligne nomme sa pièce
    if (tous.reduce((a, x) => a + Number(x.c), 0) !== cts(c.montant)) continue;
    tous.forEach((x) => pris.add(x.i)); mixtes.add(c.id);
    out.set(c.id, { comment: 'somme', debits: tous, cle: cleLigne(c), detail: `${tous.length} prélèvements citant la commande ${rs[0]}` });
  }
  for (const c of sansDebit) {
    if (mixtes.has(c.id)) continue;
    const v = cts(c.montant), mot = motFournisseur(c.fournisseur), k = cleLigne(c);
    if (mot && v) {
      const [, d1] = fenetre(c.date, an);
      const cand = D.filter((x) => !x.defaut && !pris.has(x.i) && (!x.bien || x.bien === c.bien) && x.credit === (v < 0) && x.lib.includes(mot) && jour(x.date) >= jour(`${an}-01-01`) && jour(x.date) <= d1).sort((x, y) => x.date.localeCompare(y.date));
      let s = 0, n = 0;
      for (const x of cand) { s += x.c || 0; n++; if (s >= Math.abs(v)) break; }
      if (n > 1 && s === Math.abs(v)) { cand.slice(0, n).forEach((x) => pris.add(x.i)); out.set(c.id, { comment: 'somme', debits: cand.slice(0, n), cle: k }); continue; }
    }
    if (!estPaye(k, c.bien) && chargeAPayer(c)) { out.set(c.id, { comment: 'nonpaye', cle: k, detail: 'facture due, impayée : charge à payer (hors trésorerie)' }); continue; } // D359
    if (!estPaye(k, c.bien) && payeEnEspeces(c)) { out.set(c.id, { comment: 'bouton', cle: k, detail: 'payé en espèces (dit au registre), pièce nommée' }); continue; } // D359
    out.set(c.id, { comment: estPaye(k, c.bien) ? 'bouton' : lu(c) ? 'aucun' : 'a_lire', cle: k });
  }
  return out;
}

/**
 * D247 (Franck 15/12/2026 12 h 21 : « tout chiffre … une preuve incontestable : pièce + mouvement bancaire » ; relevé de gérance :
 * loyers − retenues = versement). Chaque loyer du registre relié à l'argent reçu, lu sur un relevé (crédit), dans cet ordre :
 *  1. un crédit du même montant au centime, dans la fenêtre du loyer (fenetre), le plus proche ;
 *  2. loyer d'un payeur qui se paie sur ce qu'il reverse (config/lmnp.json › cashflow.retenuSurVersement) : loyer − ses retenues
 *     du même bien datées à 5 jours près = un crédit (versement par réservation) ;
 *  3. loyers d'un même payeur et d'un même mois (un bien, puis tous) − leurs retenues du mois = un crédit, ou leur brut = un crédit ;
 *  4. (comme api/_lmnp_entrees.js) somme des crédits nommés du payeur, du mois puis de l'année = brut − retenues ou brut.
 * Relecture D247 (2e agent, 4 GRAVE) : jamais le montant seul :
 *  - loyer d'un payeur connu : le crédit porte son nom dans le libellé (étapes 1 à 4) ;
 *  - loyer sans payeur connu (locataire, société) : crédit unique dans la fenêtre, sur un compte attitré au bien (compte du bien :
 *    un montant rond y est admis, pas sur un compte commun) ;
 *  - un crédit d'un compte attitré à d'autres biens (config/pointage.json › biensCompte) ne prouve jamais ce loyer ;
 *  - chaque crédit et chaque retenue servent une fois ; retenue déduite d'un versement relié = prouvée (retenuesPrises), sinon pas.
 * loyers = [{ id, bien, date, source, objet, montant (centimes) }] ; retenues = [{ id, bien, date, fournisseur, justificatif, montant }] ;
 * credits = crédits lus (pointage › entrees, euros) ; biensDe(compte) = biens attitrés au compte, ou null. Renvoie Map id →
 * { comment: 'releve'|'credit'|'net'|'groupe', credits }, avec .retenuesPrises (Set des id de retenues déduites d'un versement relié). Pur.
 * D248 : releves = { lignes: [{ payeur, bien, mois, loyer, retenues, versement }], versements: [{ id, payeur, du, au, centimes }] }
 * (api/_compta_releves.js), lu avant l'étape 1 (étape 0).
 * D251 : nommes = locataires nommés sans gérant (config/lmnp.json › cashflow.payeursNommes) : payeur = le nom lu, en entier.
 * D257 : parReleve = payeurs dont les versements se lisent sur un relevé (config/lmnp.json › cashflow.payeursParReleve).
 * D369 : ecartGerant = gérants ou conciergeries dont l'écart versement reçu − versement du relevé est admis (config › cashflow.ecartGerant).
 * @param {{ loyers: any[], retenues?: any[], persos?: any[], credits: any[]|null, retenu?: RegExp|null, nommes?: RegExp|null, parReleve?: RegExp|null, an: number, biensDe?: (compte: string) => string[]|null, releves?: any, ecartGerant?: RegExp|null }} p
 */
export function rapprocherLoyers({ loyers, retenues = [], persos = [], credits, retenu = null, nommes = null, parReleve = null, an, biensDe = () => null, releves = null, ecartGerant = null }) {
  const C = (credits || []).map((l, i) => ({ i, date: String(l && l.date || '').slice(0, 10), c: cts(Math.abs(Number(l && l.montant) * 100)), credit: l && l.sens === 'credit', lib: sansAccent(l && l.libelle), bs: biensDe(String(l && l.compte || '')) }))
    .filter((x) => x.credit && x.c && /^\d{4}-\d\d-\d\d$/.test(x.date));
  const pris = new Set(), out = /** @type {Map<string, any> & { retenuesPrises?: Set<string>, retenuesCouvertes?: Set<string> }} */ (new Map()), prises = new Set();
  const payeur = (/** @type {any} */ t) => { const s = sansAccent(t); const m = retenu ? new RegExp(retenu.source, 'i').exec(s) : null; if (m) return m[0].split(/\s+/).pop() || null; const n = nommes ? new RegExp(nommes.source, 'i').exec(s) : null; return n ? n[0] : null; }; // dernier mot : « cabinet poulet » et « relevés poulet » = poulet
  const mois = (/** @type {any} */ d) => (/^\d{4}-\d\d/.test(String(d)) ? String(d).slice(0, 7) : null);
  // crédit admis pour des loyers (payeur p, biens bs) : compte attitré à l'un de ces biens, ou compte non attitré et payeur nommé
  const admis = (/** @type {any} */ x, /** @type {string|null} */ p, /** @type {string[]} */ bs) => (p ? x.lib.includes(p) : true) && (x.bs ? x.bs.some((b) => bs.includes(b)) : !!p);
  const proche = (/** @type {any[]} */ xs, /** @type {any} */ d, /** @type {number[]} */ f) => { const ref = /^\d{4}-\d\d-\d\d$/.test(String(d)) ? jour(String(d)) : (f[0] + f[1]) / 2; return xs.sort((x, y) => Math.abs(jour(x.date) - ref) - Math.abs(jour(y.date) - ref)); };
  const cherche = (/** @type {number} */ v, /** @type {number[]} */ f, /** @type {string|null} */ p, /** @type {string[]} */ bs) => C.filter((x) => !pris.has(x.i) && x.c === v && jour(x.date) >= f[0] && jour(x.date) <= f[1] && admis(x, p, bs));
  const prend = (/** @type {any[]} */ ids, /** @type {any[]} */ xs, /** @type {string} */ comment) => { xs.forEach((x) => pris.add(x.i)); for (const id of ids) out.set(id, { comment, credits: xs }); };
  // D251 relecture : payeur nommé sans gérant (nommes) : seulement l'étape 1, fenêtre courte, crédit unique, nom entier dans le libellé
  const nomme = (/** @type {any} */ t) => { const z = sansAccent(t); return !(retenu && new RegExp(retenu.source, 'i').test(z)) && !!(nommes && new RegExp(nommes.source, 'i').test(z)); };
  const L = loyers.map((r) => ({ ...r, v: cts(r.montant), p: payeur(`${r.source || ''} ${r.objet || ''}`), n: nomme(`${r.source || ''} ${r.objet || ''}`), m: mois(r.date) })).filter((r) => r.v && r.v > 0);
  const R = retenues.map((c) => ({ ...c, v: cts(c.montant), p: payeur(`${c.fournisseur || ''} ${c.justificatif || ''}`), m: mois(c.date) })).filter((c) => c.v);
  const libres = new Set(R.map((_, k) => k));
  const couvertes = new Set(); // D248 : retenues du registre remplacées par celles lues sur le relevé (ni comptées, ni bouton)
  const deduit = (/** @type {number[]} */ ks) => ks.forEach((k) => { libres.delete(k); prises.add(R[k].id); });
  // 0. D248 : relevés de versement des plateformes et de la conciergerie (pièce) : chaque versement du relevé = un crédit lu au
  // centime (payeur nommé dans le libellé, ou compte attitré à l'un de ses biens), dans sa fenêtre [du ; au]. Un groupe payeur + bien
  // + mois du registre est prouvé quand Σ loyers du relevé = Σ loyers du registre au centime ET que tous ses versements sont lus ;
  // ses retenues sont prouvées seulement si Σ retenues du relevé = Σ retenues du registre (sinon elles restent hors trésorerie).
  if (releves && Array.isArray(releves.lignes) && Array.isArray(releves.versements)) {
    // crédit admis pour un versement : compte attitré à l'un de ses biens ; compte non attitré seulement si le libellé nomme le payeur
    // (comme admis, D247) ; un crédit candidat de deux versements, ou deux crédits pour un versement : rien de prouvé (relecture D248)
    const V = releves.versements.filter((v) => v && v.id && !v.mandant && v.centimes > 0 && /^\d{4}-\d\d-\d\d$/.test(String(v.du)) && /^\d{4}-\d\d-\d\d$/.test(String(v.au)))
      .map((v) => ({ v, bs: [...new Set(releves.lignes.filter((l) => l && l.versement === v.id && l.bien).map((l) => l.bien))], p: sansAccent(v.payeur) }))
      .filter((x) => x.bs.length)
      .map((x) => ({ ...x, cand: C.filter((c) => c.c === x.v.centimes && jour(c.date) >= jour(x.v.du) && jour(c.date) <= jour(x.v.au) && (c.bs ? c.bs.some((b) => x.bs.includes(b)) : !!x.p && c.lib.includes(x.p))) }))
      // D364 : plusieurs crédits au centime dans la fenêtre (virement du gérant + virement interne du propriétaire du même montant sur
      // le compte du bien) : seul celui dont le libellé nomme le payeur est gardé, s'il est l'unique à le nommer ; sinon rien (inchangé)
      .map((x) => { const re = x.p ? new RegExp(`(^|[^a-z0-9])${x.p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`) : null; const n = x.cand.length > 1 && re ? x.cand.filter((c) => re.test(c.lib)) : []; return n.length === 1 ? { ...x, cand: n } : x; });
    const vise = new Map();
    for (const x of V) for (const c of x.cand) vise.set(c.i, (vise.get(c.i) || 0) + 1);
    const vu = new Map();
    for (const x of V) if (x.cand.length === 1 && vise.get(x.cand[0].i) === 1) vu.set(x.v.id, x.cand[0]);
    // D369 (coordinateur 16/12/2026 18 h 12, règle d'expert-comptable) : gérant ou conciergerie listé (config/lmnp.json ›
    // cashflow.ecartGerant) dont le versement lu sur son relevé n'a aucun crédit au centime : les crédits qui le nomment (mot entier),
    // libres, dans la fenêtre du versement prolongée de ECART_APRES jours, candidats d'aucun autre versement, sont le versement reçu.
    // Le loyer et les retenues restent ceux du relevé (pièce) ; la différence crédits − versement du relevé est un « écart gérant »
    // (ecartGerant, centimes, sur la 1re ligne du 1er groupe), compté en trésorerie et montré avec son détail, hors « à prouver ».
    const ecarts = new Map();
    if (ecartGerant) {
      const motDe = (/** @type {string} */ p) => new RegExp(`(^|[^a-z0-9])${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`);
      const ouverts = V.filter((x) => !vu.has(x.v.id) && x.p && new RegExp(ecartGerant.source, 'i').test(x.p))
        .map((x) => ({ ...x, xs: C.filter((c) => !pris.has(c.i) && !vise.has(c.i) && motDe(x.p).test(c.lib) && jour(c.date) >= jour(x.v.du) && jour(c.date) <= jour(x.v.au) + ECART_APRES && (c.bs ? c.bs.some((b) => x.bs.includes(b)) : true) && !V.some((y) => y !== x && y.p === x.p && jour(c.date) >= jour(y.v.du) && jour(c.date) <= jour(y.v.au))) }));
      const n = new Map();
      for (const x of ouverts) for (const c of x.xs) n.set(c.i, (n.get(c.i) || 0) + 1);
      for (const x of ouverts) {
        if (!x.xs.length || x.xs.some((c) => n.get(c.i) !== 1)) continue;
        const recu = x.xs.reduce((a, c) => a + c.c, 0);
        if (Math.abs(recu - x.v.centimes) * 100 > ECART_MAX_PC * x.v.centimes) continue; // relecture D369 : écart trop grand = autre chose (remboursement, dépôt) : rien
        vu.set(x.v.id, x.xs.length === 1 ? x.xs[0] : { i: `ecart:${x.v.id}`, xs: x.xs });
        ecarts.set(x.v.id, { ecart: recu - x.v.centimes, recu, releve: x.v.centimes, credits: x.xs.map((c) => `${c.date} ${(c.c / 100).toFixed(2).replace('.', ',')}`), fichier: x.v.fichier });
      }
    }
    // D250 : mouvement du compte mandant de l'agence (relevé de gérance lu sans erreur) = mouvement lu : aucun crédit bancaire pris
    for (const v of releves.versements) if (v && v.id && v.mandant && !v.bloque) vu.set(v.id, { i: `mandant:${v.id}`, mandant: true, fichier: v.fichier });
    // relecture D250 : un virement de l'agence au propriétaire (acompte) n'est qu'un transfert du compte mandant vers la banque :
    // jamais un 2e encaissement ; les crédits qui nomment un payeur tenu en compte mandant ne servent à aucune autre étape
    const mandants = [...new Set(releves.versements.filter((v) => v && v.mandant && v.payeur).map((v) => sansAccent(v.payeur)))];
    for (const c of C) if (mandants.some((p) => c.lib.includes(p))) pris.add(c.i);
    const G = new Map(), ecartsPoses = new Set();
    for (const l of releves.lignes) {
      if (!l || !l.bien || !/^\d{4}-\d\d$/.test(String(l.mois)) || typeof l.loyer !== 'number') continue;
      const k = `${sansAccent(l.payeur)}|${l.bien}|${l.mois}`;
      if (!G.has(k)) G.set(k, { loyer: 0, retenues: 0, versements: new Set(), arrondis: /** @type {string[]} */ ([]) });
      const g = G.get(k); g.loyer += l.loyer; g.retenues += l.retenues || 0; g.versements.add(l.versement); if (l.arrondi) g.arrondis.push(String(l.arrondi)); // D360
    }
    for (const [k, g] of G) {
      const [p, b, m] = k.split('|');
      const rs = L.filter((r) => !out.has(r.id) && r.p === p && r.bien === b && r.m === m);
      if (!rs.length || rs.reduce((a, r) => a + r.v, 0) !== g.loyer || ![...g.versements].every((id) => id && vu.has(id)) || g.retenues < 0) continue; // retenues nettes négatives (commission rendue > prise) : rien prouvé (relecture D248)
      // retenues du registre du mois = retenues du relevé au centime : prouvées (déduites du versement) ; sinon (registre en bloc
      // « janv.-sept. », ou écart) elles restent hors trésorerie et ce sont les retenues LUES sur le relevé (pièce, déduites d'un
      // versement lu) qui sortent de la trésorerie (retenuesReleve, sur la 1re ligne du groupe) : jamais le brut compté pour un net
      // reçu (relecture D248)
      const ks = [...libres].filter((j) => R[j].p === p && R[j].bien === b && R[j].m === m);
      const egales = ks.reduce((a, j) => a + R[j].v, 0) === g.retenues;
      const xs = [...new Set([...g.versements].map((id) => vu.get(id)))].flatMap((x) => (x && Array.isArray(x.xs) ? x.xs : [x]));
      xs.forEach((x) => pris.add(x.i)); // crédit pris seulement par un groupe prouvé
      const ec = [...g.versements].filter((id) => ecarts.has(id) && !ecartsPoses.has(id)); ec.forEach((id) => ecartsPoses.add(id)); // D369 : un écart posé une fois
      rs.forEach((r, n) => out.set(r.id, { comment: 'releve', credits: xs, mandant: xs.some((x) => x && x.mandant), retenuesReleve: !egales && n === 0 ? g.retenues : 0, moisReleve: m, ...(g.arrondis.length && n === 0 ? { arrondis: g.arrondis } : {}), ...(ec.length && n === 0 ? { ecartGerant: ec.reduce((a, id) => a + ecarts.get(id).ecart, 0), ecartDetail: ec.map((id) => ecarts.get(id)) } : {}) }));
      if (egales) deduit(ks); else ks.forEach((j) => { libres.delete(j); couvertes.add(R[j].id); }); // remplacées par retenuesReleve
    }
  }
  // D257 (Franck 15/12/2026 12 h 21 « pièce ET mouvement » ; coordinateur 16/12 0 h 38 : virements Airbnb sans relevé « restent hors
  // trésorerie ») : un payeur dont les versements se lisent sur un relevé (plateforme, conciergerie, gérant) n'est prouvé QUE par
  // l'étape 0 ; sans ligne de relevé, son seul crédit bancaire n'est pas une pièce : le loyer reste hors trésorerie (bouton)
  // relecture D257 : liste lue dans la config (pas seulement les versements lus cette année : relevés en panne ou absents = rien
  // prouvé), plus tout payeur d'un versement lu ; texte du loyer (source + objet) testé en entier (« CRG Immo Baltard ») ; les
  // crédits qui nomment ces payeurs ne servent à aucune autre étape (comme les mandants)
  const parRel = new Set(releves && Array.isArray(releves.versements) ? releves.versements.filter((v) => v && v.payeur).map((v) => sansAccent(v.payeur)) : []);
  const estParReleve = (/** @type {string} */ t) => { const z = sansAccent(t); return !!(parReleve && new RegExp(parReleve.source, 'i').test(z)) || [...parRel].some((p) => new RegExp(`(^|[^a-z0-9])${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(z)); };
  const L1 = L.filter((r) => !estParReleve(`${r.source || ''} ${r.objet || ''}`));
  for (const c of C) if (!pris.has(c.i) && estParReleve(c.lib)) pris.add(c.i);
  // 1. même montant
  for (const r of L1.slice().sort((a, b) => (String(b.date).length - String(a.date).length) || String(a.date).localeCompare(String(b.date)))) {
    // sans payeur (loyer fixe chaque mois) : fenêtre courte (jour − 10 à + 20 ; mois ± 10 jours), sinon le crédit du mois suivant
    // compterait comme 2e candidat
    const fl = fenetre(r.date, an), d = String(r.date), f = r.p && !r.n ? fl : /^\d{4}-\d\d-\d\d$/.test(d) ? [jour(d) - 10, jour(d) + 20] : /^\d{4}-\d\d$/.test(d) ? [fl[0], fl[1] - 35] : fl;
    const mot = r.n ? new RegExp(`(^|[^a-z0-9])${String(r.p).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`) : null;
    const cand = proche(cherche(r.v, f, r.p, [r.bien]).filter((x) => !mot || mot.test(x.lib)), r.date, f);
    const ok = r.n ? cand.length === 1 : r.p ? cand.length > 0 : cand.length === 1 && !!cand[0].bs; // sans payeur : crédit unique sur un compte attitré au bien
    if (!ok) continue;
    prend([r.id], [cand[0]], 'credit');
    // versé brut : ses retenues du mois ne sont pas déduites de ce versement (pas prouvées par lui)
    if (r.p) [...libres].filter((k) => R[k].p === r.p && R[k].bien === r.bien && R[k].m === r.m).forEach((k) => libres.delete(k));
  }
  // relecture D355 : nom de la source = son 1er mot distinctif (jamais « assurances », « iard »…) ; compte attitré à un autre bien refusé
  const GENERIQUES = new Set(['assurances', 'assurance', 'iard', 'mutuelle', 'france', 'vie', 'banque', 'societe', 'groupe', 'compagnie']);
  const motSource = (/** @type {any} */ t) => sansAccent(t).split(/[^a-z0-9]+/).filter((m) => m.length >= 3 && !MOTS_VIDES.has(m) && !GENERIQUES.has(m))[0] || null;
  const bonCompte = (/** @type {any} */ x, /** @type {string} */ b) => !x.bs || x.bs.includes(b);
  const nonPris = new Set();
  // 1 bis. D355 (suite de D344) : recette mixte = recette comptée + lignes « Non » (part hors location) du même bien, même source, même
  // date (au jour) : UN crédit = leur somme au centime, à 3 jours près, qui nomme la source, seul possible ; la part « Non » n'est jamais comptée
  for (const r of L1) {
    if (out.has(r.id) || r.n || !/^\d{4}-\d\d-\d\d$/.test(String(r.date))) continue;
    const pp = (persos || []).filter((x) => x && !nonPris.has(x) && x.bien === r.bien && String(x.date) === String(r.date) && sansAccent(x.source) === sansAccent(r.source) && (cts(x.montant) || 0) > 0);
    const mot = motSource(r.source); // nom de 3 lettres admis (mot entier)
    if (!pp.length || !mot) continue;
    const tot = r.v + pp.reduce((a, x) => a + (cts(x.montant) || 0), 0), j0 = jour(String(r.date));
    const cand = C.filter((x) => !pris.has(x.i) && x.c === tot && Math.abs(jour(x.date) - j0) <= 3 && bonCompte(x, r.bien) && new RegExp(`\\b${mot}\\b`).test(x.lib));
    if (cand.length === 1) { out.set(r.id, { comment: 'credit', credits: [cand[0]], mixte: true }); pris.add(cand[0].i); pp.forEach((x) => nonPris.add(x)); }
  }
  // 1 ter. D355 : recette dont l'objet porte une référence (9 chiffres ou plus : n° de sinistre, de dossier) écrite aussi dans le libellé
  // du crédit, même montant au centime, source nommée (mot entier), jour − 10 à + 20, seul crédit possible = prouvée (indemnité…)
  for (const r of L1) {
    if (out.has(r.id) || r.n || !/^\d{4}-\d\d-\d\d$/.test(String(r.date))) continue;
    // relecture D355 : 9 chiffres ou plus (jamais une date AAAAMMJJ), jamais le n° qui suit « contrat » / « police »
    const obj = sansAccent(r.objet), exclus = new Set([...obj.matchAll(/(?:contrat|police)\D{0,6}(\d+)/g)].map((m) => m[1]));
    const refs = (obj.match(/\d{9,}/g) || []).filter((n) => !exclus.has(n));
    const mot = motSource(r.source);
    if (!refs.length || !mot) continue;
    const j0 = jour(String(r.date));
    const cand = C.filter((x) => !pris.has(x.i) && x.c === r.v && jour(x.date) >= j0 - 10 && jour(x.date) <= j0 + 20 && bonCompte(x, r.bien) && new RegExp(`\\b${mot}\\b`).test(x.lib) && refs.some((n) => new RegExp(`(^|\\D)0*${n}(\\D|$)`).test(x.lib))); // relecture : référence entière (zéros devant admis)
    if (cand.length === 1) out.set(r.id, { comment: 'credit', credits: [cand[0]], reference: true }), pris.add(cand[0].i);
  }
  // 2. loyer − retenues du même payeur, même bien, à 5 jours près
  for (const r of L1) {
    if (out.has(r.id) || !r.p || r.n || !/^\d{4}-\d\d-\d\d$/.test(String(r.date))) continue;
    const ks = [...libres].filter((k) => R[k].p === r.p && R[k].bien === r.bien && /^\d{4}-\d\d-\d\d$/.test(String(R[k].date)) && Math.abs(jour(String(R[k].date)) - jour(String(r.date))) <= 5);
    if (!ks.length) continue;
    const f = fenetre(r.date, an), cand = proche(cherche(r.v - ks.reduce((a, k) => a + R[k].v, 0), f, r.p, [r.bien]), r.date, f);
    if (cand.length) { prend([r.id], [cand[0]], 'net'); deduit(ks); }
  }
  // 3. groupes payeur + mois : par bien, puis tous biens
  for (const parBien of [true, false]) {
    const G = new Map();
    for (const r of L1) if (!out.has(r.id) && r.p && !r.n && r.m) { const k = `${r.p}|${r.m}|${parBien ? r.bien : ''}`; if (!G.has(k)) G.set(k, []); G.get(k).push(r); }
    for (const [k, rs] of G) {
      const [p, m, b] = k.split('|'), bs = [...new Set(rs.map((r) => r.bien))];
      const brut = rs.reduce((a, r) => a + r.v, 0);
      const ks = [...libres].filter((j) => R[j].p === p && R[j].m === m && (!parBien || R[j].bien === b) && bs.includes(R[j].bien));
      const net = brut - ks.reduce((a, j) => a + R[j].v, 0), f = fenetre(m, an);
      const cn = ks.length ? cherche(net, f, p, bs) : [], cb = cherche(brut, f, p, bs);
      if (cn.length) { prend(rs.map((r) => r.id), [cn[0]], 'groupe'); deduit(ks); } else if (cb.length) { prend(rs.map((r) => r.id), [cb[0]], 'groupe'); ks.forEach((k) => libres.delete(k)); } // versé brut : retenues pas déduites (relecture 2)
    }
  }
  // 4. versements nommés du payeur, du mois puis de l'année, par bien puis tous biens : somme = brut − retenues (ou brut) au centime
  for (const cle of ['m', 'a']) for (const parBien of [true, false]) {
    const per = (/** @type {any} */ r) => (cle === 'm' ? r.m : String(an));
    const G = new Map();
    for (const r of L1) if (!out.has(r.id) && r.p && !r.n && r.m) { const k = `${r.p}|${per(r)}|${parBien ? r.bien : ''}`; if (!G.has(k)) G.set(k, []); G.get(k).push(r); }
    for (const [k, rs] of G) {
      const [p, pe, b] = k.split('|'), bs = [...new Set(rs.map((r) => r.bien))];
      const cs = C.filter((x) => !pris.has(x.i) && admis(x, p, bs) && (cle === 'm' ? x.date.slice(0, 7) === pe : x.date.slice(0, 4) === pe));
      if (!cs.length) continue;
      const brut = rs.reduce((a, r) => a + r.v, 0);
      const ks = [...libres].filter((j) => R[j].p === p && (cle === 'm' ? R[j].m === pe : String(R[j].m || R[j].date).slice(0, 4) === pe) && (!parBien || R[j].bien === b) && bs.includes(R[j].bien));
      const net = brut - ks.reduce((a, j) => a + R[j].v, 0), t = cs.reduce((a, x) => a + (x.c || 0), 0);
      if (t === net && ks.length) { prend(rs.map((r) => r.id), cs, 'groupe'); deduit(ks); } else if (t === brut) prend(rs.map((r) => r.id), cs, 'groupe');
    }
  }
  out.retenuesPrises = prises;
  out.retenuesCouvertes = couvertes;
  return out;
}
