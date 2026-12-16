// D282 (16/12/2026) : historique des opérations du compte-titres (avis d'opéré), lu dans l'espace bourse du Crédit Agricole et
// écrit dans un CSV par année civile. LECTURE SEULE : quatre ouvertures (placements, compte-titres, portefeuille, historique), jamais un ordre
// ni un formulaire. Chaque ligne est recopiée telle qu'affichée, jamais calculée ; le titulaire est lu sur la page avant tout.
import fs from 'node:fs';
import path from 'node:path';

const BOURSE = 'https://www.ca-bourse.credit-agricole.fr/';
const net = (t) => String(t || '').replace(/[\s\u00a0\u202f]+/g, ' ').trim();
const DATE = /^\d{2}\/\d{2}\/(\d{4})$/, MONTANT = /^[+-]? ?[\d ]+,\d{2} €$/;

/** Opérations lues du tableau « Historique » : type et valeur, quantité, montant net, frais, date. @param {string[][]} lignes */
export function operationsLues(lignes) {
  const out = [], refusees = [];
  for (const l of lignes || []) {
    const c = l.map((x) => String(x ?? '').trim()).filter(Boolean);
    if (!c.length) continue;
    const [quoi, quantite, montant, frais, date] = c, [type, valeur] = String(quoi).split(/\s*\n\s*/).map(net);
    if (c.length !== 5 || !valeur || !DATE.test(net(date)) || !MONTANT.test(net(montant)) || !MONTANT.test(net(frais))) { refusees.push(net(c.join(' | '))); continue; }
    out.push({ date: net(date), type, valeur, quantite: net(quantite), montant: net(montant), frais: net(frais) });
  }
  return { operations: out, refusees };
}
/**
 * Une liste par année civile. La page montre les deux dernières années glissantes : seules l'année en cours et la précédente
 * sont entières ; une plus ancienne serait coupée, donc jamais écrite.
 * @param {{ date: string }[]} operations @param {string} jour @returns {Record<string, any[]>}
 */
export function parAnnee(operations, jour) {
  const r = {};
  for (const x of operations) if (+x.date.slice(6) >= +jour.slice(0, 4) - 1) (r[x.date.slice(6)] ||= []).push(x);
  return r;
}
/** CSV lisible par Excel (point-virgule, accents). */
export function csvOperations(liste, { compte, jour }) {
  const champ = (x) => `"${String(x ?? '').replace(/"/g, '""')}"`;
  return `\ufeff${[['Date', 'Opération', 'Valeur', 'Quantité', 'Montant net', 'Frais', 'Compte', 'Lu le'], ...liste.map((v) => [v.date, v.type, v.valeur, v.quantite, v.montant, v.frais, compte, jour])].map((l) => l.map(champ).join(';')).join('\n')}\n`;
}

/** Nom du CSV dans « Factures sites ». */
const nomOperations = (site, an) => `${site} - Historique des operations compte titres ${an}.csv`;

/** CSV à ranger chez la société : nouveau, ou plus long que celui déjà rangé (jamais remplacé par une liste plus courte). */
export function operationsARanger(sortie, racine, sites) {
  const noms = fs.existsSync(sortie) ? fs.readdirSync(sortie) : [], lignes = (f) => fs.readFileSync(f, 'utf8').trim().split('\n').length;
  return (sites || []).filter((s) => s.comptetitres && s.rangement).flatMap((s) => noms.flatMap((n) => {
    const an = n.match(/ compte titres (20\d\d)\.csv$/)?.[1], r = s.rangement;
    if (!an || n !== nomOperations(s.id, an)) return [];
    const de = path.join(sortie, n), vers = path.join(racine, r.dossier.split('{AAAA}').join(an), `${an} - ${r.banque} - Historique des operations compte titres - ${r.entite}.csv`);
    return fs.existsSync(vers) && lignes(vers) >= lignes(de) ? [] : [{ de, vers }];
  }));
}

const cliquer = (l) => l.evaluate((e) => /** @type {HTMLElement} */ (e.closest('a, button, [role=tab]') || e).click());

/** Lit l'historique et écrit les CSV. N'arrête jamais la prise des documents : un échec est dit au journal, rien n'est écrit. */
export async function prendreTitres(page, s, b, fin, o) {
  const p = o.pause ?? 4000, accueil = page.url();
  try {
    if (Date.now() > fin) return;
    await page.locator('mds-tab', { hasText: 'Vos placements' }).first().click({ timeout: 15000 });
    await page.waitForTimeout(p);
    await cliquer(page.getByText(/Compte Titre Ordinaire/).first());
    const cadre = () => page.frames().find((f) => f.url().startsWith(BOURSE));
    for (let i = 0; i < 30 && !cadre(); i++) await page.waitForTimeout(1000);
    await page.waitForTimeout(p);
    const c = cadre();
    if (!c) throw new Error('espace bourse pas ouvert');
    await cliquer(c.getByText(/C\.T\.O\.[\s\S]*Accéder à mon portefeuille/).last());
    const historique = c.getByRole('button', { name: 'Mon historique', exact: true });
    await historique.first().waitFor({ timeout: 20000 });
    const entete = net(await c.evaluate(() => document.body.innerText)).match(/De votre compte (.{3,90}?N° ?\d+)/);
    if (!entete || !new RegExp(s.titulaire, 'i').test(entete[1])) throw new Error('titulaire du compte-titres pas lu sur la page');
    await cliquer(historique.first());
    await c.locator('table tbody td', { hasText: /\d{2}\/\d{2}\/\d{4}/ }).first().waitFor({ timeout: 20000 });
    const plus = c.getByRole('button', { name: 'Afficher plus de valeurs', exact: true });
    let reste = true;
    for (let i = 0; i < 60 && (reste = !!(await plus.count()) && await plus.first().isVisible()); i++) { await cliquer(plus.first()); await page.waitForTimeout(o.pause ?? 2500); }
    const { operations, refusees } = operationsLues(await c.evaluate(() => [...document.querySelectorAll('table tbody tr')].map((r) => [...r.querySelectorAll('td')].map((x) => /** @type {HTMLElement} */ (x).innerText))));
    if (reste || refusees.length || !operations.length) throw new Error(reste ? 'liste pas entière' : refusees.length ? `${refusees.length} ligne(s) illisible(s)` : 'aucune opération lue');
    for (const [an, liste] of Object.entries(parAnnee(operations, o.jour))) {
      const cle = `${s.id}|titres|${an}`, empreinte = `${liste.length}|${liste.map((x) => Object.values(x).join('~')).join('#')}`;
      if (o.pris[cle] === empreinte) { b.deja++; continue; }
      fs.writeFileSync(path.join(o.sortie, nomOperations(s.id, an)), csvOperations(liste, { compte: entete[1], jour: o.jour }));
      o.pris[cle] = empreinte; b.pris++; o.garder?.();
    }
    o.log(`[${s.id}] compte-titres : ${operations.length} opération(s) lue(s)`);
  } catch (e) { o.log(`[${s.id}] compte-titres : historique pas pris (${e.message.split('\n')[0]})`); } finally {
    if (cadreOuvert(page)) { await page.goto(accueil, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {}); await page.waitForTimeout(p); }
  }
}
const cadreOuvert = (page) => page.frames().some((f) => f.url().startsWith(BOURSE));
