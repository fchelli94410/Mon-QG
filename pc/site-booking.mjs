// D287 (22/12/2026) : chemin suivi à la main le 22/12 dans l'extranet Booking, rejoué par le robot, sans IA, établissement par établissement :
// Comptabilité › Factures (onglets « Paiements à Booking.com » : factures de commission ; « Paiements de Booking.com » : versements, PDF et CSV),
// puis Comptabilité › Relevé de réservations › « Générer un relevé » › « AAAA (année complète) » › CSV.
// Lecture seule : aucune facture payée, rien contesté, rien modifié. Page de connexion ou code demandé : arrêt, rien envoyé ni tapé.
// Établissements : regles.json de OneDrive (« booking » : { "<id>": { dossier, nom } }, hors GitHub). Fichiers rangés tels que reçus,
// jamais écrasés. Booking donne le même nom de fichier à tous les établissements : l'id est contrôlé dans l'adresse, puis dans le document.
import fs from 'node:fs';
import path from 'node:path';
import { anFini } from './fouille.mjs';
import { lireCSV } from '../api/_lmnp_nuits.js';

const GESTION = 'https://admin.booking.com/hotel/hoteladmin/extranet_ng/manage/';
const ONGLETS = { factures: 'Paiements à Booking.com', versements: 'Paiements de Booking.com' };
// Seuls boutons cliqués, mot pour mot, plus l'année du filtre (liste fermée) : aucun ne paie, ne conteste ni ne modifie.
const PERMIS = [...Object.values(ONGLETS), 'Générer un relevé', 'Générer'];
const DOCUMENTS = { facture: '/fresa/extranet/finance/invoices/get_document', pdf: '/fresa/payment/payout/monthlyStatementPDF', csv: '/fresa/payment/payout/migrated/historyCSV' };
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const COURTS = ['janv', 'févr', 'mars', 'avr', 'mai', 'juin', 'juil', 'août', 'sept', 'oct', 'nov', 'déc'];
const net = (t) => String(t || '').replace(/[\s\u00a0\u202f]+/g, ' ').trim();
const deux = (n) => String(n).padStart(2, '0');
const url = (u) => { try { return new URL(u); } catch { return null; } };

/** « 3 janv. 2026 » → « 2026-01-03 » ; autre chose → ''. */
export function dateLue(t) {
  const m = /^(\d{1,2})(?:er)? (\p{L}+)\.? (\d{4})$/u.exec(net(t)), i = m ? COURTS.indexOf(m[2]) : -1;
  return m && i >= 0 ? `${m[3]}-${deux(i + 1)}-${deux(m[1])}` : '';
}
/** Adresse d'un document de CET établissement ; sinon null. @returns {{ sorte: string, mois: string }|null} */
export function documentPermis(u, id) {
  const x = url(u);
  if (!x || x.protocol !== 'https:' || x.hostname !== 'admin.booking.com' || x.searchParams.get('hotel_id') !== id) return null;
  const sorte = Object.keys(DOCUMENTS).find((k) => DOCUMENTS[k] === x.pathname);
  if (!sorte) return null;
  const an = x.searchParams.get('year'), m = Number(x.searchParams.get('month'));
  return { sorte, mois: /^20\d{2}$/.test(an || '') && m >= 1 && m <= 12 ? `${an}-${deux(m)}` : '' };
}
/** Adresse de l'export des réservations : stockage de Booking, bon établissement, bonne année. */
export const exportPermis = (u, id, an) => { const x = url(u); return !!x && x.protocol === 'https:' && /^fintooling-[a-z0-9-]+\.s3[a-z0-9.-]*\.amazonaws\.com$/.test(x.hostname) && x.pathname.includes(`/partners/${id}/`) && x.pathname.endsWith(`_${an}.csv`); };
/** Relevé de réservations : au moins une ligne, toutes de cet établissement. */
export const releveLisible = (texte, id) => { const l = lireCSV(texte); return l.length > 0 && l.every((x) => net(x['Hotel id']) === id && net(x['Booking number'])); };

/** Documents à prendre, lus sur les lignes des deux onglets. Mois de versement pas fini = laissé. @param {{ cases: string[], liens: string[] }[]} lignes */
export function aPrendre(lignes, { id, nom, an, jour }) {
  const out = [];
  for (const l of lignes) {
    const c = l.cases.map(net), liens = l.liens.map((u) => ({ u, d: documentPermis(u, id) })), montant = net((c.at(-1) || '').replace('€', ''));
    for (const { u, d } of liens) {
      if (!d) continue;
      if (d.sorte === 'facture') {
        const du = dateLue(c[2]), p = l.liens.map((x) => (url(x)?.searchParams.get('period')) || '').find((x) => /^20\d{2}-(0[1-9]|1[0-2])$/.test(x));
        if (!du || !p || !/^-?[\d .]+,\d{2}$/.test(montant)) { out.push({ illisible: c[1] || '?' }); continue; }
        const mois = MOIS[Number(p.slice(5)) - 1];
        out.push({ u, sorte: 'facture', sous: `Booking factures ${an}`, nom: `${du} - Booking - Facture commission ${mois} ${p.slice(0, 4)} - ${montant} € - ${nom}.pdf`, vu: { numero: c[1], date: du, periode: p, mois, montant } });
      } else if (d.mois.startsWith(`${an}-`)) {
        if (d.mois < jour.slice(0, 7)) out.push({ u, sorte: d.sorte, sous: `Booking versements ${an}`, nom: `${d.mois} - Booking - Récapitulatif des versements - ${nom}.${d.sorte}` });
      } else out.push({ illisible: d.mois || '?' });
    }
  }
  return out;
}
/** Facture déjà rangée, même sous un autre nom (mail) : numéro, ou commission Booking à la même date, ou même montant et même mois. */
export const dejaRangee = (v, noms) => noms.some((n) => (v.numero && n.includes(v.numero)) || (/booking/i.test(n) && /commission/i.test(n) && (n.startsWith(v.date) || (n.includes(` ${v.montant} €`) && (n.startsWith(v.periode) || n.includes(v.mois))))));

const nomsDans = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { recursive: true }).map((x) => path.basename(String(x))) : []);

/** @param {any} page @param {any} s @param {any} b @param {number} fin @param {{ log: (t: string) => void, jour: string, onedrive: string|null, prive: any, an?: string, pause?: number }} o */
export async function prendreBooking(page, s, b, fin, o) {
  const etabs = Object.entries((o.prive || {}).booking || {}), an = String(o.an || anFini(o.jour)), pause = o.pause ?? 5000;
  // une adresse Booking porte le jeton de session : jamais dans le journal ni dans le bilan
  const dit = (t) => { const p = String(t).split('\n')[0].replace(/https?:\/\/\S+/g, '(adresse)'); b.erreur = b.erreur || `Booking : ${p}`; o.log(`[${s.id}] ${p}`); };
  if (!o.onedrive || !etabs.length || !etabs.every(([id, e]) => /^\d{5,}$/.test(id) && e && e.dossier && e.nom)) return dit('établissements (regles.json, « booking ») ou OneDrive absents : rien ouvert');
  if (!/^20\d{2}$/.test(an) || an > o.jour.slice(0, 4)) return dit('année illisible ou à venir : rien ouvert');
  const jeton = () => { const x = url(page.url()); return x && x.hostname === 'admin.booking.com' ? x.searchParams.get('ses') || '' : ''; };
  const cliquer = async (ou, role, t) => { if (!PERMIS.includes(t) && !(role === 'menuitem' && t === an)) throw new Error(`bouton « ${t} » non permis`); await ou.getByRole(role, { name: t, exact: true }).first().click({ timeout: 15000 }); await page.waitForTimeout(pause); };
  const ouvrir = async (id, feuille) => {
    const ses = jeton();
    if (!ses) throw new Error('session Booking pas ouverte (connexion ou code demandé) : geste de Franck, rien envoyé ni tapé');
    await page.goto(`${GESTION}${feuille}?hotel_id=${id}&lang=fr&ses=${ses}`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(pause);
    const x = url(page.url());
    if (!jeton() || !x?.pathname.endsWith(feuille) || x.searchParams.get('hotel_id') !== id || !net(await page.locator('body').innerText()).includes(id)) throw new Error('page de l’établissement pas atteinte (ou code demandé) : rien pris');
  };
  const lire = async (u) => { const r = await page.context().request.get(u); return r.ok() ? r.body() : Buffer.alloc(0); };
  const ranger = (dossier, nom, corps) => {
    const vers = path.join(dossier, nom);
    if (fs.existsSync(vers)) { b.deja++; return; }
    fs.mkdirSync(dossier, { recursive: true });
    fs.writeFileSync(vers, corps, { flag: 'wx' });
    b.pris++; o.log(`[${s.id}] pris et rangé : ${nom}`);
  };
  const lignesDe = async (onglet) => {
    await cliquer(page, 'tab', onglet);
    const panneau = page.getByRole('tabpanel', { name: onglet, exact: true }), filtre = panneau.getByRole('button', { name: /^20\d{2}$/ }).first();
    if (!(await filtre.count())) return null; // aucun document dans cet onglet
    if (net(await filtre.innerText()) !== an) {
      await filtre.click({ timeout: 15000 });
      if (!(await page.getByRole('menuitem', { name: an, exact: true }).count())) return null; // année absente du filtre
      await cliquer(page, 'menuitem', an);
      if (net(await filtre.innerText()) !== an) throw new Error('filtre par année pas pris : rien rangé');
    }
    return panneau.locator('tr').evaluateAll((trs) => trs.map((r) => ({ cases: [...r.children].map((c) => /** @type {HTMLElement} */ (c).innerText), liens: [...r.querySelectorAll('a')].map((a) => a.href) })).filter((l) => l.liens.length));
  };
  for (const [id, e] of etabs) {
    if (Date.now() > fin) return dit('temps dépassé : la suite au prochain passage');
    const base = path.join(o.onedrive, e.dossier.split('{AAAA}').join(an).split('{AA}').join(an.slice(2)));
    try {
      let vues = 0;
      await ouvrir(id, 'finance_invoices.html');
      for (const onglet of Object.values(ONGLETS)) {
        const lignes = await lignesDe(onglet);
        if (!lignes) { o.log(`[${s.id}] ${e.nom} : « ${onglet} » : rien pour ${an}`); continue; }
        vues += lignes.length;
        for (const d of aPrendre(lignes, { id, nom: e.nom, an, jour: o.jour })) {
          if (d.illisible) { dit(`${e.nom} : une ligne illisible (${d.illisible}), pas prise`); continue; }
          if (Date.now() > fin) return dit('temps dépassé : la suite au prochain passage');
          const dossier = path.join(base, d.sous);
          if (fs.existsSync(path.join(dossier, d.nom)) || (d.vu && dejaRangee(d.vu, nomsDans(base)))) { b.deja++; continue; }
          const corps = await lire(d.u);
          const bon = d.sorte === 'csv' ? /^\ufeff?"?Type"?,.*Identifiant du paiement/.test(corps.toString('utf8')) : corps.subarray(0, 5).toString() === '%PDF-';
          if (!bon) { dit(`${e.nom} : document illisible, pas rangé (${d.nom})`); continue; }
          ranger(dossier, d.nom, corps);
        }
      }
      if (!vues) continue; // aucun document cette année-là : aucun relevé à demander
      if (an >= o.jour.slice(0, 4)) { o.log(`[${s.id}] ${e.nom} : relevé de réservations ${an} : année pas finie, pas demandé`); continue; }
      const nom = `${an} - Booking - Relevé de réservations - ${e.nom}.csv`;
      if (fs.existsSync(path.join(base, nom))) { b.deja++; continue; }
      await ouvrir(id, 'finance_reservations.html');
      await cliquer(page, 'button', 'Générer un relevé');
      const fen = page.getByRole('dialog').filter({ hasText: 'Plage de dates du relevé' }).last();
      const ligne = fen.locator('tr').filter({ hasText: `1er janv. ${an}` }).filter({ hasText: `31 déc. ${an}` }).filter({ hasText: 'CSV' }).first();
      if (!(await ligne.count())) { // relevé pas déjà prêt (Booking le garde 24 h)
        await fen.getByLabel('Plage de dates du relevé').selectOption({ label: `${an} (année complète)` });
        if (!(await fen.getByRole('button', { name: 'CSV', exact: true }).count())) throw new Error('format CSV pas proposé : rien demandé');
        await cliquer(fen, 'button', 'Générer');
        await ligne.waitFor({ timeout: 60000 });
      }
      const u = await ligne.getByRole('link', { name: 'Télécharger' }).evaluate((a) => /** @type {HTMLAnchorElement} */ (a).href);
      if (!exportPermis(u, id, an)) throw new Error('export d’un autre établissement ou d’une autre année : pas rangé');
      const corps = await lire(u);
      if (!releveLisible(corps.toString('utf8'), id)) throw new Error('relevé de réservations illisible ou d’un autre établissement : pas rangé');
      ranger(base, nom, corps);
    } catch (x) { dit(`${e.nom} : ${x.message}`); if (!jeton()) return; }
  }
}
