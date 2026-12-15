// Synchro OneDrive de la mémoire et file des lignes refusées (sortis de api/_souvenirs.js le 04/12, audit 2 de la chaîne
// des documents : _souvenirs.js ne doit plus grossir). _souvenirs.js ré-exporte ligneFichier et appelle ces fonctions.
import { jetonServeur } from './_tri.js';
import { ecrire, effacer, etatLire, etatEcrire, lireMemoire as sb, REFUS, PREFIXE_FICHIER, coupe } from './_souvenirs.js';
import { fichierTechnique, garderOcr, fusionnerOcr, sansDemi } from './_scans.js';

const G = 'https://graph.microsoft.com/v1.0';
const DELTA = '/me/drive/root/delta?$select=id,name,parentReference,file,folder,deleted,lastModifiedDateTime,webUrl,size';
async function graph(at, url) {
  const r = await fetch(url.startsWith('http') ? url : G + url, { headers: { Authorization: 'Bearer ' + at } });
  if (!r.ok) throw Object.assign(new Error('Microsoft ' + r.status + ' ' + (await r.text()).slice(0, 160)), { status: r.status });
  return r.json();
}

// ---------- OneDrive (noms et dossiers des fichiers) ----------
export function ligneFichier(f) {
  const dossier = ((f.parentReference && f.parentReference.path) || '').replace(/^\/drive\/root:\/?/, '');
  return { id: PREFIXE_FICHIER + f.id, source: 'document', titre: coupe(f.name, 300), personnes: '', texte: coupe(dossier + '/' + f.name, 1000), quand: f.lastModifiedDateTime || null, lien: f.webUrl || null,
    meta: { dossier, ...(f.size ? { taille_ko: Math.round(f.size / 1024) } : {}) } };
}

/** @param {number} fin @param {any} stats @param {{ jeton?: (scope: string) => Promise<any> }} [o] jeton remplaçable (tests) */
export async function syncOneDrive(fin, stats, { jeton = jetonServeur } = {}) {
  const at = await jeton('Files.ReadWrite offline_access');
  if (!at) { stats.documents_erreur = 'connexion OneDrive à refaire'; return false; }
  const e = await etatLire('onedrive');
  let url = e.suite || e.delta || DELTA;
  let n = 0, suite = false;
  while (url) {
    if (Date.now() > fin) { suite = true; break; }
    let d;
    try { d = await graph(at, url); } catch (er) {
      if (er.status === 410) { url = DELTA; continue; } // lien périmé : on repart du début
      throw er;
    }
    const v = d.value || [];
    // audit 2 (M1) : texte des scans gardé ; (F1) une ligne refusée part dans la file « a_reecrire » avant que le curseur avance
    // audit 4 (F1) : texte d'un scan encore en attente (ligne refusée) fusionné, pas effacé
    n += await ecrire(fusionnerOcr(await garderOcr(v.filter((f) => f.file && !f.deleted && !fichierTechnique(f)).map(ligneFichier), sb), REFUS.lignes)); // D204 : ecrire et effacer notent les fichiers pour la liste gardée
    const sup = v.filter((f) => f.deleted).map((f) => 'fichier:' + f.id);
    if (sup.length) await effacer(sup);
    if (d['@odata.nextLink']) { url = d['@odata.nextLink']; await etatEcrire('onedrive', { suite: url, delta: e.delta || null }); }
    else { await etatEcrire('onedrive', { suite: null, delta: d['@odata.deltaLink'] || null }); url = null; }
  }
  stats.documents = n; if (!suite && Date.now() < fin - 5000) suite = await (await import('./_scans.js')).etapeScans({ at, fin, lire: sb, ecrire, refus: REFUS.lignes, stats }); // 04/12 : texte des scans du portable
  return suite;
}

// Audit 2 (F1) : une ligne refusée par la base n'est plus perdue quand le curseur (delta OneDrive, Notion, mails) avance :
// elle est gardée dans qg_etat « a_reecrire » et réessayée au début de chaque synchro ; abandon après 20 essais (compté).
const propreLigne = (l) => (l && typeof l.texte === 'string' ? { ...l, texte: sansDemi(l.texte), ...(l.meta && typeof l.meta.ocr_texte === 'string' ? { meta: { ...l.meta, ocr_texte: sansDemi(l.meta.ocr_texte) } } : {}) } : l);
export async function reecrireRefus() {
  // audit 4 (F1) : demi-caractères (emoji coupé) retirés des lignes en attente, sinon refusées à chaque essai
  const f = ((await etatLire('a_reecrire')).l || []).map((x) => ({ ...x, l: propreLigne(x.l) }));
  const essais = new Map(f.map((x) => [x.l.id, x.n || 0]));
  if (f.length) { for (const x of f) REFUS.lignes.set(x.l.id, x.l); await ecrire(f.map((x) => x.l)).catch((e) => { console.warn('réécriture des lignes refusées', e.message); return 0; }); } // D204 : jamais en silence
  return essais;
}
export async function garderRefus(essais, stats) {
  const l = [...REFUS.lignes.values()].map((x) => ({ l: x, n: (essais.get(x.id) || 0) + 1 }));
  const gardes = l.filter((x) => x.n <= 20).slice(-500);
  if (l.length > gardes.length) stats.refus_abandonnes = l.length - gardes.length;
  if (gardes.length) stats.a_reecrire = gardes.length;
  if (gardes.length || essais.size) await etatEcrire('a_reecrire', { l: gardes });
  REFUS.lignes.clear();
}
