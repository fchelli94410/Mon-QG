// D217 (15/12/2026) : versements Abritel des 12 derniers mois, lus dans l'Espace Propriétaire (Relevés et rapports › Versements)
// et écrits dans un CSV. Les rapports annuels en PDF de la même page sont pris par la collecte habituelle (pc/telecharger.mjs).
// D478 (22/12/2026) : rapport « Taxe de séjour » de la même page (CSV d'Abritel, par date d'arrivée, une année), gardé tel que reçu :
// il imprime, réservation par réservation, la taxe versée par Abritel et celle à verser par le propriétaire.
// Lecture seule : deux onglets ouverts, rien d'autre de cliqué ; montants recopiés tels qu'affichés, jamais calculés.
import fs from 'node:fs';
import path from 'node:path';
import { anFini } from './fouille.mjs';
import { lignesCsv } from '../compta/faits/abritel.js';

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

const COLONNES_TAXE = ['N° de propriété', 'N° de réservation', "Date d'arrivée", 'Date de départ', 'Taxes perçues et versées par Abritel | Taxes versées par Abritel', 'Taxes perçues et versées par vous | Taxes versées par vous*'];
/** Adresse du rapport de taxe de séjour d'une année (arrivées du 1er janvier au 31 décembre). */
export const adresseTaxe = (an) => `https://www.abritel.fr/p/opr/api/download?startDate=${an}-01-01&endDate=${an}-12-31&dateFilterType=checkindate&reportType=lodgingtaxreports`;
/** Le fichier reçu est bien ce rapport, pour cette année : colonnes attendues, puis chaque ligne avec sa réservation et une arrivée dans l'année.
 * @returns {{ lignes: number } | { erreur: string }} */
export function rapportTaxe(texte, an) {
  let tete, corps;
  try { [tete, ...corps] = lignesCsv(String(texte || '').replace(/^\ufeff/, '')).map((l) => l.cells.map(net)); } catch (e) { return { erreur: e.message }; } // fichier coupé
  if (!tete || !COLONNES_TAXE.every((c) => tete.includes(c))) return { erreur: 'colonnes pas reconnues' };
  const cle = tete, lignes = corps.filter((c) => !(c.length === 1 && c[0].startsWith('* '))) // dernière ligne : note d'Abritel, pas un séjour
    .map((c) => (c.length === cle.length ? Object.fromEntries(cle.map((k, i) => [k, c[i]])) : {}));
  const mauvaise = lignes.find((l) => !RESA.test(net(l['N° de réservation'])) || !DATE.test(net(l["Date d'arrivée"])) || !net(l["Date d'arrivée"]).endsWith(` ${an}`));
  return mauvaise ? { erreur: `ligne pas reconnue (${net(mauvaise['N° de réservation']) || 'sans réservation'})` } : { lignes: lignes.length };
}

async function prendreTaxe(page, s, b, o) {
  const an = String(o.an || anFini(o.jour)), dit = (t) => { b.erreur = b.erreur || `Abritel : ${t}`; o.log(`[${s.id}] ${t}`); };
  if (!/^20\d{2}$/.test(an) || an > o.jour.slice(0, 4)) return dit('taxe de séjour : année illisible ou à venir, rien pris');
  try {
    const r = await page.request.get(adresseTaxe(an), { timeout: 45000 }), octets = await r.body();
    if (!r.ok()) return dit(`taxe de séjour ${an} : rapport refusé (${r.status()})`);
    const lu = rapportTaxe(octets.toString('utf8'), an);
    if ('erreur' in lu) return dit(`taxe de séjour ${an} : ${lu.erreur}, rien gardé`);
    if (!lu.lignes) return o.log(`[${s.id}] taxe de séjour ${an} : aucun séjour dans le rapport`);
    const nom = `${s.id} - taxe de séjour ${an} lue le ${o.jour}.csv`;
    fs.writeFileSync(path.join(o.sortie, nom), octets);
    o.log(`[${s.id}] taxe de séjour ${an} : ${lu.lignes} séjour(s) dans « ${nom} »`);
  } catch (e) { dit(`taxe de séjour ${an} : ${String(e.message).split('\n')[0]}`); }
}

export async function prendreAbritel(page, s, b, fin, o) {
  if (Date.now() > fin) return;
  await page.goto(PAGE_RAPPORTS, { waitUntil: 'domcontentloaded', timeout: 45000 });
  const onglet = page.getByRole('tab', { name: 'Versements', exact: true });
  await onglet.waitFor({ timeout: 30000 });
  await prendreTaxe(page, s, b, o); // avant les versements, qui peuvent être vides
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
