// Copie de test du registre LMNP (05/12, faille A13) : tests/donnees/registre-2026.json (chiffré dans le dépôt) doit rester le reflet du vrai registre OneDrive.
// Empreinte = par onglet, nombre de lignes remplies et somme des colonnes de montants. L'empreinte de la copie est écrite dans
// config/lmnp.json › copieTest (un test vérifie qu'elle correspond à la copie) ; à chaque lecture du vrai registre, l'outil la
// compare : un écart = « copie_test_perimee » dans autocontrole.entretien (sans effet sur les chiffres ni sur « fiable »),
// jusqu'à ce que la copie soit refaite.
import { lireMontantFr } from './_commun.js';

const MONTANTS = /montant|déductible|valeur|amortissements début/i;

/**
 * @param {Record<string, any[]|null|undefined>} onglets onglet → lignes (la 1re = les titres) ou objets
 * @returns {Record<string, { lignes: number, somme: number }>} somme en centimes
 */
export function empreinteRegistre(onglets) {
  const res = /** @type {Record<string, { lignes: number, somme: number }>} */ ({});
  for (const [nom, v] of Object.entries(onglets)) {
    if (!Array.isArray(v) || !v.length) continue;
    // lignes brutes (1re = titres, comme la copie) ou objets { titre: valeur } (comme lus par l'outil)
    const l = Array.isArray(v[0]) ? v.slice(1).map((r) => Object.fromEntries(v[0].map((t, i) => [t, r[i]]))) : v;
    const remplies = l.filter((r) => r && Object.values(r).some((c) => c !== '' && c != null));
    let somme = 0;
    for (const r of remplies) for (const [k, x] of Object.entries(r)) if (MONTANTS.test(k)) { const m = lireMontantFr(x); if (m.n != null) somme += Math.round(m.n * 100); }
    res[nom] = { lignes: remplies.length, somme };
  }
  return res;
}

/**
 * Écarts entre le vrai registre et l'empreinte de la copie de test (onglets lus seulement).
 * @param {Record<string, { lignes: number, somme: number }>} reel
 * @param {{ extraiteLe?: string, empreinte?: Record<string, { lignes: number, somme: number }> }|undefined} copie
 */
export function ecartsCopieTest(reel, copie) {
  if (!copie || !copie.empreinte) return [{ onglet: '*', detail: 'Copie de test sans empreinte (config/lmnp.json › copieTest).' }];
  const e = [];
  for (const [o, r] of Object.entries(reel)) {
    const c = copie.empreinte[o];
    if (!c) e.push({ onglet: o, detail: `onglet « ${o} » absent de la copie de test` });
    else if (c.lignes !== r.lignes || c.somme !== r.somme) e.push({ onglet: o, detail: `« ${o} » : registre ${r.lignes} lignes, ${(r.somme / 100).toFixed(2)} € ; copie du ${copie.extraiteLe || '?'} : ${c.lignes} lignes, ${(c.somme / 100).toFixed(2)} €` });
  }
  return e;
}
