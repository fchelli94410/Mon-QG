// D215 (15/12/2026) : documents de la BRED pris par le robot du PC, après sa connexion. LECTURE SEULE : le « Secur e-coffre »
// (Accéder à mes relevés de compte / coffre-fort), rubrique par rubrique, puis les PDF. Jamais la corbeille, un dépôt ou un envoi.
import fs from 'node:fs';
import path from 'node:path';

const net = (t) => String(t || '').replace(/\s+/g, ' ').trim();
// Rubriques du coffre → ligne de la liste fixe « listeBanque » (durée gardée) ; les impôts d'abord, les relevés ensuite.
// Pas prises : conventions, contrats de service, profil investisseur, propositions de conseil.
export const RUBRIQUES = [['-71', 'fiscal'], ['-63', 'prets'], ['-76', 'dat'], ['-92', 'frais'], ['-101', 'titres'], ['-55', 'litiges'], ['-111', 'prets'], ['-131', 'assurances'], ['-11', 'releves'], ['-51', 'operes']];

/** Documents d'une rubrique à prendre : { cle, nom, idBRED }, assez récents, sans confondre deux documents du même nom et du même jour. */
export function documentsBred(idSite, dossier, regle, an) {
  const vus = {}, out = [];
  for (const f of dossier.files || []) {
    const m = String(f.creation || '').match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    const id = String(f.idBRED || '').trim(); // trois formes vues le 15/12 : longue suite, « GED:n° », identifiant à tirets
    if (!m || !/^[0-9a-z][0-9a-z:-]{7,}$/i.test(id)) continue;
    const jour = `${m[3]}-${m[2]}-${m[1]}`;
    if (regle && regle.annees < 99 && jour < `${an - regle.annees}-01-01`) continue;
    const titre = `${jour} ${net(f.name)} - ${net(dossier.name)}`, n = vus[titre] = (vus[titre] || 0) + 1;
    const nom = `${`${idSite} - ${titre}`.replace(/[\\/:*?"<>|]+/g, '-').slice(0, 165)} (${n}).pdf`;
    out.push({ cle: `${idSite}|${nom}`, idBRED: id, nom }); // clé = nom du fichier : la liste se refait depuis le dossier si elle est perdue
  }
  return out;
}

const lireDossier = (page) => page.evaluate(() => {
  const e = document.querySelector('[ng-repeat*="currentFolder"]'); if (!e) return null;
  const s = window.angular.element(e).scope(), f = (s.data || s.$parent.data).currentFolder;
  return { id: String(f.id), name: f.name, files: (f.files || []).map((x) => ({ name: x.name, creation: String(x.creation || ''), idBRED: x.idBRED })), folders: (f.folders || []).map((x) => String(x.id)) };
}).catch(() => null);
async function ouvrirDossier(page, id, pause) {
  await page.evaluate((i) => { location.hash = `#/safebox/${i}`; }, id);
  for (let i = 0; i < 6; i++) { await page.waitForTimeout(pause); const d = await lireDossier(page); if (d && d.id === String(id)) return d; }
  return null; // rubrique vide : la page n'affiche aucune ligne
}

// D289 (16/12/2026) : opérations d'un compte, d'une date à aujourd'hui, demandées par --operations=<compte>[,AAAA-MM-JJ]. LECTURE SEULE :
// trois adresses, celles de la page du compte (jeton du jour, liste des comptes, recherche d'opérations) ; jamais un virement.
const ADRESSES = { jeton: '/transactionnel/services/rest/User/nonce', comptes: '/transactionnel/services/rest/Account/accounts', operations: '/transactionnel/services/applications/operations/getSearch/' };
const vraiJour = (j) => /^\d{4}-\d{2}-\d{2}$/.test(j) && !Number.isNaN(Date.parse(j)) && new Date(j).toISOString().slice(0, 10) === j;
/** « 123,2026-12-01 » → { compte, du } ; sans date : le 1er du mois d'avant ; null si rien n'est demandé. */
export function demandeOperations(argv, jour) {
  const a = argv.find((x) => /^--operations(=|$)/.test(x)); if (!a) return null;
  const [compte, du = new Date(Date.UTC(Number(jour.slice(0, 4)), Number(jour.slice(5, 7)) - 2, 1)).toISOString().slice(0, 10)] = a.slice(13).split(',');
  if (!argv.some((x) => /^--seul=(bred|sg)$/.test(x)) || !/^\d{6,}$/.test(compte) || !vraiJour(du) || du > jour) throw new Error('--seul=bred|sg --operations=<numéro de compte>[,AAAA-MM-JJ]');
  return { compte, du, au: jour };
}
const jourDe = (v) => (Number.isInteger(v) && v > 0 ? new Date(v).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }) : ''); // le site donne des millisecondes ; toute autre forme est refusée
const sansZeros = (n) => String(n ?? '').replace(/\D/g, '').replace(/^0+/, '');
const appeler = (page, adresse, corps) => page.evaluate(async ([u, c, j]) => {
  try {
    if (!/(^|\.)bred\.fr$/.test(location.hostname)) return { statut: 'pas sur le site de la banque' };
    const ent = { accept: 'application/json' }, o = { credentials: 'include', signal: AbortSignal.timeout(30000) };
    if (c) {
      const n = await (await fetch(`${j}?random=${Date.now()}`, o)).json(); if (typeof n.content !== 'string' || !n.content) return { statut: 'jeton absent' };
      Object.assign(ent, { 'content-type': 'application/json', 'x-token-bred': n.content });
    }
    const r = await fetch(u, { ...o, headers: ent, ...(c ? { method: 'POST', body: JSON.stringify(c) } : {}) });
    return r.ok ? await r.json() : { statut: r.status };
  } catch (e) { return { statut: e.name }; } // nom de l'erreur seulement : son texte peut recopier la réponse du site
}, [adresse, corps || null, ADRESSES.jeton]).catch(() => ({ statut: 'page en cours de changement' }));
const contenu = (r, quoi) => { if (!r || r.statut || String(r.erreur?.code ?? '') !== '0' || !r.content) throw new Error(`connecté ; ${quoi} : réponse illisible (${r?.statut || 'erreur du site'})`); return r.content; };
/** Toutes les opérations du compte, ou une erreur : jamais une liste partielle ni une date ou un montant deviné. */
export async function lireOperations(page, { compte, du, au }, pause = 3000) {
  let rc = await appeler(page, ADRESSES.comptes);
  for (let n = 0; n < 4 && rc?.statut; n++) { await page.waitForTimeout(pause); rc = await appeler(page, ADRESSES.comptes); } // page encore en train de s'ouvrir après la connexion
  const c = contenu(rc, 'liste des comptes').filter((x) => [x.numero, x.numeroLong].some((n) => sansZeros(n) === sansZeros(compte)));
  const p = c.length === 1 ? (c[0].postes || []).filter((x) => x.codeNature === '000' && x.consultable) : [];
  if (p.length !== 1) throw new Error('connecté ; compte demandé introuvable dans l’espace ouvert par le site (particulier ou professionnel)');
  const devise = net(p[0].solde?.monnaie?.code); if (!devise) throw new Error('connecté ; devise du compte illisible');
  const lues = []; let total = null, avant = '';
  for (let n = 0; n < 40 && (total === null || lues.length < total); n++) {
    const r = contenu(await appeler(page, ADRESSES.operations, { account: c[0].numeroLong, poste: '000', sousPoste: p[0].codeSousPoste || '00', devise, fromDate: du, toDate: au, from: lues.length, size: 50, search: '', categorie: '' }), 'opérations');
    if (!Number.isInteger(r.total) || !Array.isArray(r.operations) || (total !== null && total !== r.total)) throw new Error('connecté ; nombre d’opérations illisible');
    total = r.total; if (!r.operations.length) break;
    const ici = JSON.stringify(r.operations.map((x) => ({ ...x, id: 0 }))); if (ici === avant) throw new Error('connecté ; la même page est revenue deux fois : rien gardé'); avant = ici;
    lues.push(...r.operations);
  }
  if (lues.length !== total) throw new Error(`connecté ; opérations incomplètes (${lues.length} sur ${total}) : rien gardé`);
  const ids = lues.filter((x) => x.intraday !== true).map((x) => String(x.id ?? '')).filter((x) => x && !/^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(x));
  if (new Set(ids).size !== ids.length) throw new Error('connecté ; la même opération est revenue deux fois : rien gardé');
  return lues.map((x) => {
    const l = { date: jourDe(x.dateOperation), valeur: jourDe(x.dateValeur), libelle: net(x.libelle), details: net(x.details), montant: x.montant, devise, aVenir: x.intraday };
    const texte = typeof x.libelle === 'string' && (x.details == null || typeof x.details === 'string'), valeur = x.dateValeur == null || l.valeur;
    if (!texte || !valeur || typeof x.intraday !== 'boolean' || !l.date || l.date < du || l.date > au && !l.aVenir || typeof l.montant !== 'number' || !Number.isFinite(l.montant)) throw new Error(`connecté ; une opération pas lisible en entier (${Object.entries(x).map(([k, v]) => `${k}:${typeof v}`).join(' ')}) : rien gardé`); // noms et formes seulement
    return l;
  });
}
const caseCsv = (v) => `"${String(v).replace(/"/g, '""')}"`;
export const csvOperations = (l) => `\ufeff${['Date;Valeur;Libellé;Détails;Montant;Devise;État', ...l.map((x) => [x.date, x.valeur, caseCsv(x.libelle), caseCsv(x.details), x.montant.toFixed(2).replace('.', ','), x.devise, x.aVenir ? 'pas encore comptabilisée' : 'comptabilisée'].join(';'))].join('\r\n')}\r\n`;
/** Lit les opérations demandées (fonction « lire » de la banque) et range le tableau dans le dossier de la banque. */
export async function prendreOperations(page, s, b, o, lire = lireOperations) {
  const { compte, du, au } = o.operations;
  if (!o.onedrive) { b.erreur = 'dossier OneDrive introuvable'; return; }
  const l = await lire(page, o.operations, o.pause), d = path.join(o.onedrive, s.rangement.dossier.replace('{AAAA}', au.slice(0, 4)));
  try {
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, `${au} - Operations ${s.nom} compte ${compte} (${du} au ${au}).csv`), csvOperations(l));
  } catch (e) { b.erreur = `opérations lues, tableau pas écrit (${e.code || 'erreur'})`; return; } // jamais le chemin : il porte le numéro de compte
  b.pris++; o.log(`[${s.id}] opérations lues du ${du} au ${au} : ${l.length}${l.note ? ` ; ${l.note}` : ''}`);
}

export async function prendreBred(page, s, b, fin, o) {
  if (o.operations) return prendreOperations(page, s, b, o);
  const pause = o.pause ?? 2000, an = Number(o.jour.slice(0, 4));
  if (!/#\/safebox/.test(page.url())) {
    const lien = page.getByText('Accéder à mes relevés de compte / coffre-fort', { exact: true }).first();
    if (!(await lien.waitFor({ state: 'attached', timeout: 30000 }).then(() => true).catch(() => false))) { b.erreur = 'connecté ; coffre des documents introuvable'; return; }
    await lien.evaluate((e) => (e.closest('a') || e).click());
    await page.waitForTimeout(pause * 2);
  }
  await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {}); // sans cela, le coffre reste vide (vu le 15/12)
  await page.waitForTimeout(pause * 4);
  if (!(await ouvrirDossier(page, '-1', pause))) { b.erreur = 'connecté ; coffre des documents illisible'; return; }
  let rates = 0, vus = 0;
  for (const [id, idRegle] of RUBRIQUES) {
    const regle = (o.liste || []).find((r) => r.id === idRegle), file = [id], faits = new Set();
    while (file.length) {
      const x = file.shift(); if (faits.has(x)) continue; faits.add(x);
      const d = await ouvrirDossier(page, x, pause); if (!d) { if (await ouvrirDossier(page, '-1', pause)) continue; b.erreur = 'session fermée par la banque : la suite au prochain passage'; return; } // rubrique vide, ou session tombée : la racine le dit
      file.push(...d.folders);
      const l = documentsBred(s.id, d, regle, an); vus += l.length;
      if (l.length) o.log(`[${s.id}] ${net(d.name).replace(/\d{4,}/g, '#')} : ${l.length} document(s) de la liste`);
      for (const doc of l) {
        if (o.pris[doc.cle]) { b.deja++; continue; }
        if (Date.now() > fin || rates >= 3) { b.erreur = 'arrêt avant la fin : la suite au prochain passage'; return; }
        const t = await page.evaluate(async (i) => {
          const r = await fetch(`services/applications/bank/file/get/${i}`, { credentials: 'include' }); if (!r.ok) return { statut: r.status };
          const o8 = new Uint8Array(await r.arrayBuffer()); let c = ''; for (let k = 0; k < o8.length; k += 32768) c += String.fromCharCode(...o8.subarray(k, k + 32768)); return { statut: r.status, b64: btoa(c) };
        }, doc.idBRED).catch((e) => ({ statut: e.message.split('\n')[0] }));
        const pdf = t.b64 ? Buffer.from(t.b64, 'base64') : null;
        if (!pdf || pdf.subarray(0, 5).toString() !== '%PDF-') { rates++; o.log(`[${s.id}] pas pris : ${doc.nom.replace(/\d{6,}/g, '#')} (réponse ${t.statut})`); continue; }
        fs.writeFileSync(path.join(o.sortie, doc.nom), pdf);
        o.pris[doc.cle] = o.jour; b.pris++; rates = 0; o.garder?.();
        await page.waitForTimeout(pause);
      }
    }
  }
  if (!vus) b.erreur = 'connecté ; aucun document listé dans le coffre';
}
