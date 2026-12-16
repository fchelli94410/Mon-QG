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

/**
 * Nom du CSV dans « Factures sites ». L'année n'est complète que lue après son 31 décembre : avant, « Mouvements … en cours »,
 * un nom que l'appli ne prend pas pour l'historique annuel attendu (config/gestion.json, papier « titres »).
 */
const TITRE = { complet: 'Historique des operations compte titres', enCours: 'Mouvements compte titres en cours' };
export const nomOperations = (site, an, jour) => `${site} - ${+an < +jour.slice(0, 4) ? TITRE.complet : TITRE.enCours} ${an}.csv`;

/**
 * CSV à ranger chez la société : nouveau, ou contenant toutes les lignes de celui déjà rangé. Sinon (la banque a changé ou retiré
 * une ligne), rangé à côté avec sa date de lecture : rien n'est remplacé ni perdu.
 * @returns {{ de: string, vers: string, change?: boolean }[]}
 */
export function operationsARanger(sortie, racine, sites) {
  const noms = fs.existsSync(sortie) ? fs.readdirSync(sortie) : [];
  const lire = (f) => fs.readFileSync(f, 'utf8').trim().split('\n').slice(1), sansJour = (l) => l.replace(/;"[^"]*"$/, '');
  return (sites || []).filter((s) => s.comptetitres && s.rangement).flatMap((s) => noms.flatMap((n) => {
    const m = n.startsWith(`${s.id} - `) && n.slice(s.id.length + 3).match(/^(.+) (20\d\d)\.csv$/), r = s.rangement;
    if (!m || !Object.values(TITRE).includes(m[1])) return [];
    const de = path.join(sortie, n), nom = `${m[2]} - ${r.banque} - ${m[1]} - ${r.entite}`, dossier = path.join(racine, r.dossier.split('{AAAA}').join(m[2])), vers = path.join(dossier, `${nom}.csv`);
    if (!fs.existsSync(vers)) return [{ de, vers }];
    const reste = lire(de), jour = reste[0]?.match(/"([^"]*)"$/)?.[1] || '', nouvelles = reste.map(sansJour);
    const perdue = lire(vers).map(sansJour).some((l) => { const k = nouvelles.indexOf(l); if (k < 0) return true; nouvelles.splice(k, 1); return false; });
    if (!perdue) return nouvelles.length ? [{ de, vers }] : [];
    const cote = path.join(dossier, `${nom} (lu le ${jour}).csv`);
    return fs.existsSync(cote) ? [] : [{ de, vers: cote, change: true }];
  }));
}

/** Écrit un CSV par année si la liste a changé ou si l'année vient de finir (le nom du fichier change, donc la clé aussi). */
export function ecrireOperations(operations, compte, s, b, o) {
  for (const [an, liste] of Object.entries(parAnnee(operations, o.jour))) {
    const nom = nomOperations(s.id, an, o.jour), empreinte = `${liste.length}|${liste.map((x) => Object.values(x).join('~')).join('#')}`;
    if (o.pris[`titres|${nom}`] === empreinte) { b.deja++; continue; }
    fs.writeFileSync(path.join(o.sortie, nom), csvOperations(liste, { compte, jour: o.jour }));
    o.pris[`titres|${nom}`] = empreinte; b.pris++; o.garder?.();
  }
}

const cliquer = (l) => l.evaluate((e) => /** @type {HTMLElement} */ (e.closest('a, button, [role=tab]') || e).click());

/** Lit l'historique et écrit les CSV. N'arrête jamais la prise des documents : un échec est dit au journal, rien n'est écrit. */
export async function prendreTitres(page, s, b, fin, o) {
  const p = o.pause ?? 4000, accueil = page.url(); let parti = false;
  try {
    if (Date.now() > fin) return;
    await page.locator('mds-tab', { hasText: 'Vos placements' }).first().click({ timeout: 15000 });
    parti = true;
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
    const combien = () => c.locator('table tbody tr').count();
    for (let avant = -1, i = 0, stable = 0; stable < 2; i++) {
      const n = await combien();
      stable = n === avant ? stable + 1 : 0; avant = n;
      if (i > 10 || ((await plus.count()) && await plus.first().isVisible())) { reste = true; break; }
      await page.waitForTimeout(o.pause ?? 2500);
    }
    const { operations, refusees } = operationsLues(await c.evaluate(() => [...document.querySelectorAll('table tbody tr')].map((r) => [...r.querySelectorAll('td')].map((x) => /** @type {HTMLElement} */ (x).innerText))));
    if (reste || refusees.length || !operations.length) throw new Error(reste ? 'liste pas entière' : refusees.length ? `${refusees.length} ligne(s) illisible(s)` : 'aucune opération lue');
    ecrireOperations(operations, entete[1], s, b, o);
    o.log(`[${s.id}] compte-titres : ${operations.length} opération(s) lue(s)`);
  } catch (e) { o.log(`[${s.id}] compte-titres : historique pas pris (${e.message.split('\n')[0]})`); } finally {
    if (parti) { await page.goto(accueil, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {}); await page.waitForTimeout(p); }
  }
}
