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
const TAXE_LUE = /^-?\d+\.\d{2}$/, JOUR_FR = /^\d{1,2}(er)? (janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre) \d{4}$/;
/** Le fichier reçu est bien ce rapport, ENTIER, pour cette année : colonnes attendues ; note d'Abritel en toute dernière ligne (toujours là,
 * même une année sans séjour, vu le 22/12/2026 sur 10 années ; absente = fichier coupé) ; chaque ligne avec son bien, sa réservation, une
 * arrivée dans l'année et ses deux taxes lisibles. @returns {{ lignes: number } | { erreur: string }} */
export function rapportTaxe(texte, an) {
  let toutes;
  try { toutes = lignesCsv(String(texte || '').replace(/^\ufeff/, '')).map((l) => l.cells.map(net)); } catch (e) { return { erreur: e.message }; } // fichier coupé dans un guillemet
  const [tete, ...corps] = toutes;
  if (!tete || !COLONNES_TAXE.every((c) => tete.includes(c))) return { erreur: 'colonnes pas reconnues' };
  const note = corps.pop();
  if (!note || note.length !== 1 || !/^\* .+\.$/.test(note[0])) return { erreur: 'rapport incomplet (note de fin absente)' };
  const [bien, resa, arrivee, depart, abritel, vous] = COLONNES_TAXE.map((c) => tete.indexOf(c));
  const bonne = (c) => c.length === tete.length && /^\d+$/.test(c[bien]) && RESA.test(c[resa]) && JOUR_FR.test(c[arrivee]) && c[arrivee].endsWith(` ${an}`) && JOUR_FR.test(c[depart]) && TAXE_LUE.test(c[abritel]) && TAXE_LUE.test(c[vous]);
  const n = corps.findIndex((c) => !bonne(c));
  return n >= 0 ? { erreur: `ligne ${n + 2} pas reconnue` } : { lignes: corps.length };
}

async function prendreTaxe(page, s, b, o) {
  const dit = (t) => { b.erreur = [b.erreur, `Abritel : ${t}`].filter(Boolean).join(' ; '); o.log(`[${s.id}] ${t}`); }; // jamais cachée par une erreur d'avant
  const cette = Number(o.jour.slice(0, 4)), ans = o.an ? [String(o.an)] : [String(cette - 1), String(cette)]; // année finie, puis année en cours (partielle)
  for (const an of ans) {
    if (!/^20\d{2}$/.test(an) || Number(an) > cette) { dit('taxe de séjour : année illisible ou à venir, rien pris'); continue; }
    try {
      const r = await page.request.get(adresseTaxe(an), { timeout: 30000 }), octets = await r.body();
      if (!r.ok()) { dit(`taxe de séjour ${an} : rapport refusé (${r.status()})`); continue; }
      const lu = rapportTaxe(octets.toString('utf8'), an);
      if ('erreur' in lu) { dit(`taxe de séjour ${an} : ${lu.erreur}, rien gardé`); continue; }
      const nom = `${s.id} - taxe de séjour ${an}${Number(an) === cette ? ' (année en cours)' : ''}${lu.lignes ? '' : ' (vide)'} lue le ${o.jour}.csv`;
      fs.writeFileSync(path.join(o.sortie, nom), octets);
      if (!lu.lignes) dit(`taxe de séjour ${an} : rapport vide, à recouper avec les versements`); // il n'imprime pas son année : ne prouve pas à lui seul une année sans séjour
      o.log(`[${s.id}] taxe de séjour ${an} : ${lu.lignes} ligne(s) dans « ${nom} »`);
    } catch (e) { dit(`taxe de séjour ${an} : ${String(e.message).split('\n')[0]}`); }
  }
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
