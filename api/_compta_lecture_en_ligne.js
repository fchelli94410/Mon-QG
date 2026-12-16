// D372 (16/12/2026, Franck 20 h 41 : « pourquoi tu le regardes pas directement » ; coordinateur : jamais « attend le relevé du mois
// suivant ») : un versement ou un paiement attendu qui tombe après le dernier relevé lu des comptes du bien n'attend pas le relevé
// suivant. Les relevés et exports rangés sont déjà lus par le pointage ; ce qui reste est demandé au robot du PC : lire en ligne les
// opérations du compte depuis le lendemain du dernier relevé lu jusqu'à aujourd'hui, en LECTURE SEULE (chemin du site écrit dans pc/,
// D287). Rien n'est déduit : la ligne reste « à prouver » tant que l'opération n'est pas lue.
const JOUR = 864e5;
const sansAccents = (/** @type {any} */ t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const plus = (/** @type {string} */ d, /** @type {number} */ n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * JOUR).toISOString().slice(0, 10);
const finMois = (/** @type {string} */ m) => { const [a, mo] = m.split('-').map(Number); return new Date(Date.UTC(a, mo, 0)).toISOString().slice(0, 10); };
/** Jours après la date du registre (jour, ou fin du mois) où l'argent d'un versement ou d'un prélèvement peut encore arriver. */
export const DELAI_ATTENDU = 10;
/** D373 : sites dont la lecture des opérations en ligne est écrite dans pc/ (D289 : pc/banque-bred.mjs, demandeOperations). */
export const SITES_OPERATIONS = ['bred'];

/** D373 : commande du robot du PC pour un compte (format D289), ou ce qui manque pour l'écrire ; rien n'est deviné. */
export function commandeRobot(/** @type {string} */ compte, /** @type {string} */ depuis, /** @type {any[]} */ registre) {
  const c = (Array.isArray(registre) ? registre : []).find((x) => x && x.lien && Array.isArray(x.lien.pointage) && x.lien.pointage.includes(compte));
  const site = c && typeof c.site === 'string' ? c.site : '';
  const numero = c ? String(c.numero ?? '').replace(/\s/g, '') : '';
  if (!site) return { site: null, commande: null, manque: 'site du compte absent de config/comptes.json' };
  if (!SITES_OPERATIONS.includes(site)) return { site, commande: null, manque: 'lecture des opérations en ligne pas encore écrite dans pc/ pour ce site (D287)' };
  // numéro en config s'il y est ; sinon le nom du compte au pointage, que le robot traduit en numéro sur le PC (coordinateur 16/12 22 h 02)
  const quoi = /^\d{6,}$/.test(numero) ? numero : compte;
  if (!/^[\w .-]+$/.test(quoi)) return { site, commande: null, manque: 'nom du compte illisible pour la commande du robot' };
  return { site, commande: `node pc/factures.mjs --seul=${site} --operations="${quoi},${depuis}"`, manque: null };
}

/** Date jusqu'à laquelle l'argent est attendu (date + délai ; mois = fin du mois + délai) ; null si la date est illisible. */
export function attenduJusquAu(/** @type {any} */ date) {
  const d = String(date || '');
  if (/^\d{4}-\d\d-\d\d/.test(d)) return plus(d.slice(0, 10), DELAI_ATTENDU);
  if (/^\d{4}-\d\d$/.test(d)) return plus(finMois(d), DELAI_ATTENDU);
  return null;
}

/**
 * @param {{ attendus: { date: any, libelle?: string, montant?: number }[], releves: any[], bien: string, tousBiens: string[], biensCompte: any[], auj: string, registre?: any[] }} o
 *   releves = pointage › releves (compte, du, au, mois, couvre) ; biensCompte = config/pointage.json (compte → biens attitrés)
 * @returns {{ compte: string, luJusquAu: string, depuis: string, jusqua: string, pour: string[], site: string|null, commande: string|null, manque: string|null }[]} une demande par compte du bien
 *   dont le dernier relevé lu s'arrête avant la date attendue ; rien pour un compte déjà lu au-delà
 */
export function aLireEnLigne({ attendus, releves, bien, tousBiens, biensCompte, auj, registre = [] }) {
  const attitre = (/** @type {string} */ compte) => { const r = (biensCompte || []).find(([rc]) => rc instanceof RegExp && rc.test(String(compte || ''))); return !!r && r[1] instanceof RegExp && (tousBiens || []).filter((b) => r[1].test(sansAccents(b))).includes(bien); };
  // D382 : sans arrêté lu, jamais au-delà de la date du nom (jour d'émission : « 2026-12-01 - Releve BRED … n13 » ≠ lu au 31/12)
  const fin = (/** @type {any} */ x) => { if (/^\d{4}-\d\d-\d\d$/.test(String(x.au || ''))) return String(x.au); const m = /^\d{4}-\d\d$/.test(String(x.mois || '')) ? finMois(String(x.mois)) : '', n = /^(\d{4}-\d\d-\d\d)\b/.exec(String(x.nom || '')); return m && n && n[1] < m ? n[1] : m; };
  const dernier = new Map();
  for (const r of Array.isArray(releves) ? releves : []) {
    if (!r || r.couvre || !r.compte || !attitre(r.compte)) continue;
    const f = fin(r);
    if (f && (!dernier.has(r.compte) || dernier.get(r.compte) < f)) dernier.set(r.compte, f);
  }
  if (!dernier.size) return [];
  const out = new Map();
  for (const a of attendus || []) {
    const j = attenduJusquAu(a && a.date);
    if (!j) continue;
    for (const [compte, lu] of dernier) {
      if (lu >= j || lu >= auj) continue; // relecture D372 : chaque compte du bien lu moins loin que l'attente (l'argent peut y arriver)
      if (!out.has(compte)) out.set(compte, { compte, luJusquAu: lu, depuis: plus(lu, 1), jusqua: auj, pour: /** @type {string[]} */ ([]), ...commandeRobot(compte, plus(lu, 1), registre) });
      out.get(compte).pour.push(`${String(a.date).slice(0, 10)} ${String(a.libelle || '').slice(0, 60)}`.trim());
    }
  }
  return [...out.values()].sort((x, y) => x.compte.localeCompare(y.compte));
}
