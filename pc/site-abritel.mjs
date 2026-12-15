// D217 (15/12/2026) : versements Abritel des 12 derniers mois, lus dans l'Espace Propriétaire (Relevés et rapports › Versements)
// et écrits dans un CSV. Les rapports annuels en PDF de la même page sont pris par la collecte habituelle (pc/telecharger.mjs).
// Lecture seule : deux onglets ouverts, rien d'autre de cliqué ; montants recopiés tels qu'affichés, jamais calculés.
import fs from 'node:fs';
import path from 'node:path';

export const PAGE_RAPPORTS = 'https://www.abritel.fr/supply/financial-reporting';
const net = (t) => String(t || '').replace(/[\s\u00a0\u202f]+/g, ' ').trim();
const DATE = /^\d{1,2}(er)? \p{L}+\.? \d{4}$/u;
const RESA = /^HA-[A-Z0-9]+$/;

/** Lignes du tableau « Versements » : le versement (date, référence, compte) puis ses réservations. @param {string[][]} lignes */
export function versementsLus(lignes) {
  const out = [];
  let v = null;
  for (const l of lignes) {
    const c = l.map(net).filter(Boolean);
    if (c.length === 4 && DATE.test(c[0]) && /€$/.test(c[3])) { v = { date: c[0], reference: c[1], compte: c[2], total: c[3] }; continue; }
    if (v && c.length === 4 && RESA.test(c[1]) && /€$/.test(c[3])) out.push({ ...v, hebergement: c[0], reservation: c[1], voyageur: c[2], montant: c[3] });
  }
  return out;
}

/** CSV lisible par Excel (point-virgule, accents). */
export function csvVersements(liste) {
  const champ = (x) => `"${String(x ?? '').replace(/"/g, '""')}"`;
  const tete = ['Date de versement', 'Hébergement', 'Réservation', 'Voyageur', 'Montant', 'Total du versement', 'Compte', 'Référence'];
  return `\ufeff${[tete, ...liste.map((v) => [v.date, v.hebergement, v.reservation, v.voyageur, v.montant, v.total, v.compte, v.reference])].map((l) => l.map(champ).join(';')).join('\n')}\n`;
}

export async function prendreAbritel(page, s, b, fin, o) {
  if (Date.now() > fin) return;
  await page.goto(PAGE_RAPPORTS, { waitUntil: 'domcontentloaded', timeout: 45000 });
  const onglet = page.getByRole('tab', { name: 'Versements', exact: true });
  await onglet.waitFor({ timeout: 30000 });
  await onglet.click();
  await page.waitForTimeout(o.pause ?? 5000);
  const lignes = await page.evaluate(() => [...document.querySelectorAll('table tr')].filter((r) => /** @type {HTMLElement} */ (r.closest('table')).offsetParent).map((r) => [...r.children].map((c) => /** @type {HTMLElement} */ (c).innerText)));
  // une même réservation apparaît deux fois (tableau et sous-tableau) : gardée une fois par versement
  const vus = new Set();
  const liste = versementsLus(lignes).filter((v) => { const k = `${v.reference}|${v.reservation}`; return !vus.has(k) && vus.add(k); });
  if (!liste.length) { o.log(`[${s.id}] versements : aucun lu sur la page`); return; }
  const nom = `${s.id} - versements lus le ${o.jour}.csv`;
  fs.writeFileSync(path.join(o.sortie, nom), csvVersements(liste));
  o.log(`[${s.id}] versements : ${liste.length} ligne(s) lue(s) dans « ${nom} »`);
}
