// D221 (coordinateur pour Franck, 15/12/2026 : « la trésorerie ne compte que l'argent débité. Une facture due mais pas payée reste
// une charge pour le résultat, sans entrer dans la trésorerie » ; Arles : 10 factures de conciergerie saisies au registre, débitées
// sur aucun relevé, comptées comme sorties). Chaque ligne de charge du registre est reliée à l'argent qui l'a payée, lu :
//  1. retenue sur un versement : le payeur est une plateforme ou un gérant qui se paie sur ce qu'il reverse (Booking, gérant de
//     l'appartement…), liste écrite dans config/lmnp.json › cashflow.retenuSurVersement, cherchée dans le fournisseur et la colonne
//     « Justificatif » (ex. « Relevés Poulet », « CRG ») : le loyer est compté brut, la retenue est donc bien de l'argent parti ;
//  2. un débit lu sur un relevé (« Pointage bancaire.json ») du même montant TTC au centime, daté autour de la ligne (10 jours avant,
//     45 jours après ; ligne datée d'un mois : ce mois) ; un avoir se relie à un crédit ; chaque débit ne sert qu'une fois ;
//  3. plusieurs débits du même fournisseur (son nom dans le libellé) depuis le 1er janvier, dont la somme fait la ligne au centime
//     (ligne qui regroupe des mois : « Box janv.-oct. ») ;
//  4. un bouton à l'écran : « Payées autrement : les compter » (espèces, compte non lu) ou « Pas payées : hors trésorerie ».
// Sans aucun des 4 : la ligne sort de la trésorerie (dite à l'écran, avec les 2 boutons), elle reste au résultat comptable.
// Année close : pas appliqué (trésorerie figée, comparée à la liasse du cabinet).

const sansAccent = (/** @type {any} */ t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const cts = (/** @type {any} */ v) => (typeof v === 'number' && isFinite(v) ? Math.round(v) : null);
const jour = (/** @type {string} */ d) => Date.parse(`${d}T00:00:00Z`) / 864e5;
const MOTS_VIDES = new Set(['divers', 'impots', 'impot', 'services', 'france', 'assurance', 'les', 'des', 'sas', 'sarl']);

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

/** Mot du fournisseur cherché dans les libellés de banque (le plus long, 4 lettres au moins), null si aucun. @param {any} f */
function motFournisseur(f) {
  const mots = sansAccent(f).split(/[^a-z0-9]+/).filter((m) => m.length >= 4 && !MOTS_VIDES.has(m));
  return mots.sort((a, b) => b.length - a.length)[0] || null;
}

/**
 * Relie chaque ligne à son paiement. lignes = [{ id, bien, date, fournisseur, objet, justificatif, montant (centimes TTC) }] ;
 * debits = lignes du pointage ({ date, montant ≥ 0 en euros, sens, libelle, compte }) ; retenu = RegExp ; regles = Set d'empreintes
 * réglées ({ paye: cle => bool, nonPaye: cle => bool }). Renvoie Map id → { comment, detail?, debits? } ; comment = 'retenu' |
 * 'debit' | 'somme' | 'bouton' | 'nonpaye' | 'aucun'. Pur.
 * couverture = Map compte → Set de mois « AAAA-MM » lus (pointage › releves) : sans relevé lu au moins 30 jours après la ligne sur
 * chaque compte actif ce mois-là, la ligne est « a_lire » (gardée en trésorerie : un relevé non lu ne prouve rien).
 * @param {{ lignes: any[], debits: any[]|null, retenu?: RegExp|null, estPaye?: (cle: string, bien: string) => boolean, estNonPaye?: (cle: string, bien: string) => boolean, an: number, couverture?: Map<string, Set<string>>|null }} p
 */
export function relierPaiements({ lignes, debits, retenu = null, estPaye = () => false, estNonPaye = () => false, an, couverture = null }) {
  const mois = (/** @type {number} */ j) => new Date(j * 864e5).toISOString().slice(0, 7);
  const lu = (/** @type {any} */ c) => { // relevés lus sur toute la période où le paiement est attendu (ligne → 30 jours après)
    if (!couverture || !couverture.size) return false;
    const [d0] = fenetre(c.date, an), m0 = mois(d0 + 10), m1 = mois(d0 + 40);
    const actifs = [...couverture.values()].filter((s) => s.has(m0));
    return actifs.length > 0 && actifs.every((s) => s.has(m1));
  };
  const out = new Map();
  const D = (debits || []).map((l, i) => ({ i, date: String(l && l.date || '').slice(0, 10), c: cts(Math.abs(Number(l && l.montant) * 100)), credit: l && (l.sens === 'credit' || Number(l.montant) < 0), lib: sansAccent(l && l.libelle), compte: l && l.compte })).filter((x) => x.c != null && /^\d{4}-\d\d-\d\d$/.test(x.date));
  const pris = new Set();
  const reste = [];
  // 1 et 4 d'abord (sans débit), puis les débits exacts des lignes datées au jour avant celles datées du mois (plus sûres)
  for (const c of lignes) {
    const k = cleLigne(c);
    if (estNonPaye(k, c.bien)) { out.set(c.id, { comment: 'nonpaye', cle: k }); continue; }
    if (retenu && retenu.test(`${c.fournisseur || ''} ${c.justificatif || ''}`)) { out.set(c.id, { comment: 'retenu', cle: k }); continue; }
    reste.push(c);
  }
  const ordre = reste.slice().sort((a, b) => (String(b.date).length - String(a.date).length) || String(a.date).localeCompare(String(b.date)));
  const sansDebit = [];
  for (const c of ordre) {
    const v = cts(c.montant);
    if (v == null || v === 0) { out.set(c.id, { comment: 'debit', detail: 'montant nul : rien à payer', cle: cleLigne(c) }); continue; }
    const [d0, d1] = fenetre(c.date, an), credit = v < 0, a = Math.abs(v);
    const dans = D.filter((x) => !pris.has(x.i) && x.credit === credit && x.c === a && jour(x.date) >= d0 && jour(x.date) <= d1);
    // relecture D221 : 1) même montant ET nom du fournisseur dans le libellé ; 2) montant seul : un seul débit possible, montant non rond
    const mot = motFournisseur(c.fournisseur), avecNom = mot ? dans.filter((x) => x.lib.includes(mot)) : [];
    const cand = avecNom.length ? avecNom : dans.length === 1 && a % 1000 !== 0 ? dans : [];
    if (cand.length) {
      const ref = /^\d{4}-\d\d-\d\d$/.test(String(c.date)) ? jour(String(c.date)) : (d0 + d1) / 2;
      cand.sort((x, y) => Math.abs(jour(x.date) - ref) - Math.abs(jour(y.date) - ref));
      pris.add(cand[0].i);
      out.set(c.id, { comment: 'debit', debits: [cand[0]], cle: cleLigne(c) });
    } else sansDebit.push(c);
  }
  for (const c of sansDebit) {
    const v = cts(c.montant), mot = motFournisseur(c.fournisseur), k = cleLigne(c);
    if (mot && v) {
      const [, d1] = fenetre(c.date, an);
      const cand = D.filter((x) => !pris.has(x.i) && x.credit === (v < 0) && x.lib.includes(mot) && jour(x.date) >= jour(`${an}-01-01`) && jour(x.date) <= d1).sort((x, y) => x.date.localeCompare(y.date));
      let s = 0, n = 0;
      for (const x of cand) { s += x.c || 0; n++; if (s >= Math.abs(v)) break; }
      if (n > 1 && s === Math.abs(v)) { cand.slice(0, n).forEach((x) => pris.add(x.i)); out.set(c.id, { comment: 'somme', debits: cand.slice(0, n), cle: k }); continue; }
    }
    out.set(c.id, { comment: estPaye(k, c.bien) ? 'bouton' : lu(c) ? 'aucun' : 'a_lire', cle: k });
  }
  return out;
}
