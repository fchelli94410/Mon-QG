// Lot 28 : liasse déposée (juge de la liasse calculée depuis le journal, compta/preuves/liasse.js). Le serveur n'a pas pdftotext :
// il sert le PDF au robot « Classement » (empreinte des octets), qui renvoie le texte « -layout » de la page 2033-B ; le serveur
// recontrôle l'empreinte et range la page en base (qg_etat base-juge-liasse:<an>). Rien n'est relu si l'empreinte n'a pas changé.
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { depotSupabase } from './_pieces.js';

const req = createRequire(import.meta.url);
export const LIASSES_DEPOSEES = req('../config/liasses-deposees.json').lmnp || {};
const GRAPH = 'https://graph.microsoft.com/v1.0/me/drive';
const chemin = (/** @type {string} */ p) => p.split('/').map(encodeURIComponent).join('/');

/** octets d'un fichier OneDrive par son chemin ; null si absent */
async function octetsDe(/** @type {string} */ at, /** @type {string} */ fichier) {
  const r = await fetch(`${GRAPH}/root:/${chemin(fichier)}:/content`, { headers: { Authorization: `Bearer ${at}` } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`OneDrive ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}
/** noms des plaquettes du même exercice plus récentes (date AAAA-MM-JJ du nom) que celle du juge */
export function plusRecentes(/** @type {string[]} */ noms, /** @type {any} */ cfg) {
  const nomJuge = String(cfg.fichier).split('/').pop() || '', dateJuge = nomJuge.slice(0, 10), motif = String(cfg.motif || '').toLowerCase();
  return noms.filter((n) => n !== nomJuge && n.toLowerCase().includes(motif) && /^\d{4}-\d\d-\d\d/.test(n) && n.slice(0, 10) > dateJuge).sort();
}
async function nomsDuDossier(/** @type {string} */ at, /** @type {string} */ dossier) {
  /** @type {string[]} */ const out = [];
  let url = `${GRAPH}/root:/${chemin(dossier)}:/children?$select=name&$top=200`;
  while (url) {
    const r = await fetch(url, { headers: { Authorization: `Bearer ${at}` } });
    if (!r.ok) throw new Error(`OneDrive ${r.status}`);
    const j = /** @type {any} */ (await r.json());
    out.push(...(j.value || []).map((/** @type {any} */ x) => String(x.name)));
    url = j['@odata.nextLink'] || '';
  }
  return out;
}

/**
 * Sans corps : rend le PDF à lire (ou « deja » si la page de cette empreinte est rangée). Avec { octetsSha, page } : range.
 * @param {string} at @param {number} an @param {any} corps @param {any} [depot]
 */
export async function rangerJugeLiasse(at, an, corps, depot = depotSupabase()) {
  const cfg = LIASSES_DEPOSEES[String(an)];
  if (!cfg) return { ok: true, absent: true, raison: 'aucune liasse déposée déclarée pour cet exercice (config/liasses-deposees.json)' };
  const octets = await octetsDe(at, cfg.fichier);
  if (!octets) return { ok: false, erreur: 'plaquette déposée introuvable dans OneDrive' };
  const sha = crypto.createHash('sha256').update(octets).digest('hex');
  const cle = `base-juge-liasse:${an}`, deja = await depot.etatLire(cle);
  if (!corps || !corps.page) {
    if (deja && deja.sha256 === sha) {
      // relecture lot 28 : une plaquette plus récente ajoutée après le rangement est vue à chaque passage
      const recentes = cfg.dossier ? plusRecentes(await nomsDuDossier(at, cfg.dossier), cfg) : [];
      if (JSON.stringify(recentes) !== JSON.stringify(deja.plus_recentes || [])) await depot.etatEcrire(cle, { ...deja, plus_recentes: recentes });
      return { ok: true, deja: true, plus_recentes: recentes.length };
    }
    return { ok: true, deja: false, nom: cfg.fichier.split('/').pop(), empreinte: sha, contenu: octets.toString('base64') };
  }
  if (corps.octetsSha !== sha) return { ok: false, erreur: 'empreinte du PDF lu par le robot différente de celle du fichier' };
  const page = String(corps.page);
  if (!/2033-B-SD/.test(page) || page.length > 60000) return { ok: false, erreur: 'page 2033-B absente ou trop longue' };
  const recentes = cfg.dossier ? plusRecentes(await nomsDuDossier(at, cfg.dossier), cfg) : [];
  const v = { fichier: cfg.fichier, version: cfg.version || null, sha256: sha, accuse: cfg.accuse || null, plus_recentes: recentes, page, le: new Date().toISOString() };
  await depot.etatEcrire(cle, v);
  const relu = await depot.etatLire(cle);
  if (!relu || relu.sha256 !== sha) throw new Error('juge non relu après écriture');
  return { ok: true, rangee: true, plus_recentes: recentes.length };
}
