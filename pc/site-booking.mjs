// D287 (22/12/2026) : chemin suivi à la main le 22/12 dans l'extranet Booking, rejoué par le robot, sans IA, établissement par établissement :
// Comptabilité › Factures (onglets « Paiements à Booking.com » : factures de commission ; « Paiements de Booking.com » : versements, PDF et CSV),
// puis Comptabilité › Relevé de réservations › « Générer un relevé » › « AAAA (année complète) » › CSV.
// Lecture seule : aucune facture payée, rien contesté, rien modifié. Session fermée en route : arrêt (la connexion elle-même est faite avant, par factures.mjs).
// Établissements : regles.json de OneDrive (« booking » : { "<id>": { dossier, nom } }, hors GitHub). Fichiers rangés tels que reçus, jamais écrasés.
// Contrôle avant de ranger : id de l'établissement dans l'adresse, puis dans le texte du PDF. Le CSV des versements ne porte pas l'id : il est
// accepté seulement si toutes ses réservations sont dans le PDF du même mois, lui-même contrôlé. Ce qui n'est pas reconnu n'est pas pris, et c'est dit.
import fs from 'node:fs';
import path from 'node:path';
import { anFini } from './fouille.mjs';
import { lireCSV } from '../api/_lmnp_nuits.js';
import { textePDFBrut } from '../api/_pj.js';

const GESTION = 'https://admin.booking.com/hotel/hoteladmin/extranet_ng/manage/';
const ONGLETS = { factures: 'Paiements à Booking.com', versements: 'Paiements de Booking.com' };
// Seuls boutons cliqués, mot pour mot, plus l'année du filtre (liste fermée) : aucun ne paie, ne conteste ni ne modifie.
const PERMIS = [...Object.values(ONGLETS), 'Générer un relevé', 'Générer'];
const DOCUMENTS = { facture: '/fresa/extranet/finance/invoices/get_document', pdf: '/fresa/payment/payout/monthlyStatementPDF', csv: '/fresa/payment/payout/migrated/historyCSV' };
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const COURTS = ['janv', 'févr', 'mars', 'avr', 'mai', 'juin', 'juil', 'août', 'sept', 'oct', 'nov', 'déc'];
const VIDE = /^Vous n['’]avez pas encore de .+ pour cette année\.?$/m; // seule preuve d'une année sans document
/** Prise sur le site : seulement si Booking est nommé à la main ; jamais la nuit, au passage, à l'apprentissage ni à la connexion. */
export const bookingDemande = (argv) => argv.includes('--seul=booking') && !['--passage', '--apprendre', '--connecter'].some((x) => argv.includes(x)) && !argv.some((x) => x.startsWith('--si-du'));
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

/** Documents à prendre, lus sur les lignes des deux onglets. Mois de versement pas fini = laissé. Ligne pas reconnue = dite, jamais prise.
 * @param {{ cases: string[], liens: string[] }[]} lignes */
export function aPrendre(lignes, { id, nom, an, jour }) {
  const out = [];
  for (const l of lignes) {
    const c = l.cases.map(net), docs = l.liens.map((u) => ({ u, d: documentPermis(u, id) })).filter((x) => x.d), montant = net((c.at(-1) || '').replace('€', ''));
    const non = (raison) => out.push({ illisible: `${raison} : ${c[0] || '?'} ${c[1] || ''}`.trim() });
    if (!docs.length) { non('aucun document reconnu'); continue; }
    if (docs.some((x) => x.d.sorte === 'facture')) {
      const du = dateLue(c[2]), p = l.liens.map((x) => (url(x)?.searchParams.get('period')) || '').find((x) => /^20\d{2}-(0[1-9]|1[0-2])$/.test(x)) || '';
      if (c[0] !== 'Commission') { non('type de document inconnu (avoir ?)'); continue; }
      if (docs.length !== 1 || !/^\d{6,}$/.test(c[1]) || !du || !p || !/^[\d .]+,\d{2}$/.test(montant)) { non('ligne illisible'); continue; }
      if (!p.startsWith(`${an}-`)) { non(`période ${p} hors de ${an}`); continue; }
      out.push({ u: docs[0].u, sorte: 'facture', sous: `Booking factures ${an}`, nom: `${du} - Booking - Facture commission ${MOIS[Number(p.slice(5)) - 1]} ${an} - n° ${c[1]} - ${montant} € - ${nom}.pdf`, vu: { numero: c[1], date: du, montant } });
      continue;
    }
    const mois = docs[0].d.mois;
    if (!c[0].startsWith('Récapitulatif des paiements') || docs.map((x) => x.d.sorte).sort().join() !== 'csv,pdf' || docs.some((x) => x.d.mois !== mois)) { non('ligne de versement pas reconnue'); continue; }
    if (!mois.startsWith(`${an}-`)) { non(`mois ${mois || '?'} hors de ${an}`); continue; }
    if (mois >= jour.slice(0, 7)) continue;
    for (const sorte of ['pdf', 'csv']) out.push({ u: docs.find((x) => x.d.sorte === sorte).u, sorte, mois, sous: `Booking versements ${an}`, nom: `${mois} - Booking - Récapitulatif des versements - ${nom}.${sorte}` }); // le PDF d'abord : il sert à contrôler le CSV
  }
  return out;
}
const mot = (t, x) => new RegExp(`(^|\\D)${x}(\\D|$)`).test(t), serre = (t) => t.replace(/[\s\u00a0\u202f.]+/g, '');
/** Le PDF est bien cette facture de cet établissement : id, numéro, date et montant lus dedans. */
export const factureLue = (t, id, v) => mot(t, id) && mot(t, v.numero) && /\bFACTURE\b/.test(t) && t.includes(v.date.split('-').reverse().join('/')) && serre(t).includes(`EUR${serre(v.montant)}`);
/** Le PDF est bien le récapitulatif de ce mois pour cet établissement. */
export const versementLu = (t, id, mois) => mot(t, id) && new RegExp(`Récapitulatif des paiements \\( ?${MOIS[Number(mois.slice(5)) - 1]} ${mois.slice(0, 4)} ?\\)`, 'i').test(net(t));
const centimes = (x) => (/^-?\d+[.,]\d{2}$/.test(x) ? Number(x.replace(/[.,]/, '')) : NaN);
/** CSV de versements : colonnes attendues, toutes ses réservations dans le PDF contrôlé du même mois, et somme des nets = total payé du PDF (fichier complet). */
export const csvDuPdf = (csv, t) => { if (!/^\ufeff?"?Type"?,.*Identifiant du paiement/.test(csv)) return false; const l = lireCSV(csv), n = l.map((x) => net(x['Numéro de réservation'])).filter((x) => /^\d+$/.test(x)), totaux = [...t.matchAll(/Montant total de votre paiement\s*€\s*(-?[\d\s\u00a0\u202f.]*\d,\d{2})/g)]; return n.length > 0 && n.every((x) => mot(t, x)) && totaux.length === 1 && l.reduce((s, x) => s + centimes(net(x.Net)), 0) === centimes(serre(totaux[0][1])); };

const pdfsDans = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { recursive: true }).map(String).filter((x) => /booking.*\.pdf$/i.test(path.basename(x))).map((x) => path.join(d, x)) : []);

/** @param {any} page @param {any} s @param {any} b @param {number} fin @param {{ log: (t: string) => void, jour: string, onedrive: string|null, prive: any, an?: string, pause?: number, textePdf?: (b: Buffer) => Promise<string[]> }} o */
export async function prendreBooking(page, s, b, fin, o) {
  const etabs = Object.entries((o.prive || {}).booking || {}), an = String(o.an || anFini(o.jour)), pause = o.pause ?? 5000;
  // une adresse Booking porte le jeton de session : jamais dans le journal ni dans le bilan
  const dit = (t) => { const p = String(t).split('\n')[0].replace(/https?:\/\/\S+/g, '(adresse)'); b.erreur = b.erreur || `Booking : ${p}`; o.log(`[${s.id}] ${p}`); };
  if (!o.onedrive || !etabs.length || !etabs.every(([id, e]) => /^\d{5,}$/.test(id) && e && e.dossier && e.nom)) return dit('établissements (regles.json, « booking ») ou OneDrive absents : rien ouvert');
  if (!/^20\d{2}$/.test(an) || an > o.jour.slice(0, 4)) return dit('année illisible ou à venir : rien ouvert');
  const bases = etabs.map(([, e]) => path.resolve(o.onedrive || '', e.dossier) + path.sep);
  if (bases.some((x, i) => bases.some((y, k) => i !== k && y.toLowerCase().startsWith(x.toLowerCase())))) return dit('deux établissements dans le même dossier (regles.json) : rien ouvert');
  const texte = async (corps) => (await (o.textePdf || textePDFBrut)(corps)).join('\n');
  const jeton = () => { const x = url(page.url()); return x && x.hostname === 'admin.booking.com' ? x.searchParams.get('ses') || '' : ''; };
  const cliquer = async (ou, role, t) => { if (!PERMIS.includes(t) && !(role === 'menuitem' && t === an)) throw new Error(`bouton « ${t} » non permis`); await ou.getByRole(role, { name: t, exact: true }).first().click({ timeout: 15000 }); await page.waitForTimeout(pause); };
  const ouvrir = async (id, feuille) => {
    const ses = jeton();
    if (!ses) throw new Error('session Booking pas ouverte (connexion ou code demandé) : rien pris');
    await page.goto(`${GESTION}${feuille}?hotel_id=${id}&lang=fr&ses=${ses}`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(pause);
    const x = url(page.url());
    if (!jeton() || !x?.pathname.endsWith(feuille) || x.searchParams.get('hotel_id') !== id || !net(await page.locator('body').innerText()).includes(id)) throw new Error('page de l’établissement pas atteinte (ou code demandé) : rien pris');
  };
  const lire = async (u) => { const r = await page.context().request.get(u); return r.ok() ? r.body() : Buffer.alloc(0); };
  const lus = new Map(); // texte des PDF Booking déjà rangés, lus une seule fois
  /** Facture déjà rangée, même sous un autre nom (mail) : seulement si son numéro est dans le nom ou dans le texte du PDF. */
  const dejaRangee = async (v, base) => {
    for (const f of pdfsDans(base)) {
      if (mot(path.basename(f), v.numero)) return f;
      if (!lus.has(f)) lus.set(f, await texte(fs.readFileSync(f)));
      if (mot(lus.get(f), v.numero)) return f;
    }
    return null;
  };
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
    await filtre.waitFor({ timeout: 20000 }); // pas de filtre = page pas lue : erreur, jamais « rien »
    if (net(await filtre.innerText()) !== an) {
      await filtre.click({ timeout: 15000 });
      await page.getByRole('menuitem', { name: /^20\d{2}$/ }).first().waitFor({ timeout: 15000 });
      if (!(await page.getByRole('menuitem', { name: an, exact: true }).count())) return null; // liste des années lue, celle-ci n'y est pas
      await cliquer(page, 'menuitem', an);
      if (net(await filtre.innerText()) !== an) throw new Error('filtre par année pas pris : rien rangé');
    }
    const lire1 = () => panneau.locator('tr').evaluateAll((trs) => trs.map((r) => ({ cases: [...r.children].map((c) => /** @type {HTMLElement} */ (c).innerText), liens: [...r.querySelectorAll('a')].map((a) => a.href) })));
    let avant = null;
    for (let n = 0; n < 5; n++) { // tableau pris seulement quand deux lectures de suite sont les mêmes
      const lignes = (await lire1()).filter((x) => x.liens.length || /^(Commission|Récapitulatif)/.test(net(x.cases[0]))), vide = VIDE.test(await panneau.innerText()), vu = JSON.stringify([lignes, vide]);
      if (vu === avant && lignes.length && !vide) return lignes;
      if (vu === avant && !lignes.length && vide) return null;
      avant = vu; await page.waitForTimeout(pause);
    }
    throw new Error(`« ${onglet} » : ni document ni message « pas encore de … pour cette année » : page pas lue`);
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
        const pdfs = new Map(); // texte du PDF contrôlé, par mois de versement
        for (const d of aPrendre(lignes, { id, nom: e.nom, an, jour: o.jour })) {
          if (d.illisible) { dit(`${e.nom} : ligne pas prise (${d.illisible})`); continue; }
          if (Date.now() > fin) return dit('temps dépassé : la suite au prochain passage');
          const dossier = path.join(base, d.sous), vers = path.join(dossier, d.nom);
          if (d.sorte === 'facture') { const ou = await dejaRangee(d.vu, base); if (ou) { b.deja++; o.log(`[${s.id}] facture ${d.vu.numero} déjà rangée : ${path.basename(ou)}`); continue; } }
          else if (fs.existsSync(vers)) { b.deja++; if (d.sorte === 'pdf') { const t = await texte(fs.readFileSync(vers)); if (versementLu(t, id, d.mois)) pdfs.set(d.mois, t); else dit(`${e.nom} : fichier déjà rangé à vérifier (${d.nom})`); } continue; }
          const corps = await lire(d.u), t = d.sorte === 'csv' || corps.subarray(0, 5).toString() !== '%PDF-' ? '' : await texte(corps);
          const bon = d.sorte === 'csv' ? csvDuPdf(corps.toString('utf8'), pdfs.get(d.mois) || '') : d.sorte === 'pdf' ? versementLu(t, id, d.mois) : factureLue(t, id, d.vu);
          if (!bon) { dit(`${e.nom} : document illisible ou pas celui attendu, pas rangé (${d.nom})`); continue; }
          if (d.sorte === 'pdf') pdfs.set(d.mois, t);
          ranger(dossier, d.nom, corps);
        }
      }
      if (!vues) continue; // aucun document cette année-là : aucun relevé à demander
      if (an >= o.jour.slice(0, 4)) { o.log(`[${s.id}] ${e.nom} : relevé de réservations ${an} : année pas finie, pas demandé`); continue; }
      const nom = `${an} - Booking - Relevé de réservations - ${e.nom}.csv`;
      if (fs.existsSync(path.join(base, nom))) { b.deja++; continue; }
      if (Date.now() > fin) return dit('temps dépassé : la suite au prochain passage');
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
