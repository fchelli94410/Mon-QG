// Archives de l'impôt sur le revenu (06/12/2026, exigence P9 ; docs/SPECIFICATIONS-COMPTA.md RP10).
// Chaque année, le PDF de la déclaration et celui de l'avis d'impôt doivent être rangés dans OneDrive, sous
// « 03 - Finances personnelles/31 - Impôts » (config/lmnp.json › collecteMails › dossiersCompta › « Impôts perso ») : dans le dossier
// « Déclarations et avis IR … » ou dans « Revenus AAAA » (où le tri des mails range les papiers fiscaux, api/_lmnp_mails.js).
// Ce module les cherche par leur nom et signale ceux qui manquent. Pas de règle fiscale ici : une pièce n'est « attendue »
// qu'après la date limite de la déclaration (config/calendrier.json) ou, sans date connue, à partir du 1er septembre de N+1
// (choix de Mon QG pour ne pas alerter trop tôt, pas une règle fiscale ; à ajuster si besoin). Rouge à partir du 1er janvier de N+2.
import { LMNP } from './_config.js';

const G = 'https://graph.microsoft.com/v1.0';
export const RACINE_IMPOTS = /** @type {Record<string, string>} */ (LMNP.collecteMails.dossiersCompta)['Impôts perso'];
const sansAccent = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const DOSSIER_ARCHIVES = /declarations? et avis|^revenus (20\d\d)$/;
const PDF = /\.pdf$/i;

/** Année des revenus écrite dans un nom (« … revenus 2025 », « … sur les revenus de 2025 ») ; sinon celle du dossier « Revenus AAAA ». */
export function anneeRevenus(nom, dossier = '') {
  const m = /revenus\s+(?:de\s+)?(20\d\d)/.exec(sansAccent(nom));
  if (m) return Number(m[1]);
  const d = /^revenus (20\d\d)$/.exec(sansAccent(dossier).trim());
  return d ? Number(d[1]) : null;
}
/** Nature d'un PDF des impôts : avis d'impôt, déclaration (2042, avec ou sans annexes), ou rien. */
export function natureFichier(nom) {
  const n = sansAccent(nom);
  if (!PDF.test(n)) return null;
  if (/\bavis\b/.test(n) && !/situation|echeanc|acompte|taxe|fonciere|habitation|\bcfe\b|prelevement|opere/.test(n)) return 'avis';
  // 07/12 soir (point 22, essai sur le vrai dossier) : un accusé de réception de télédéclaration n'est pas la déclaration
  if (/declaration|\b2042\b/.test(n) && !/\b(2031|2033|2065|2072)\b/.test(n) && !/accuse|reception/.test(n)) return 'declaration';
  return null;
}

/**
 * @param {{ nom: string, dossier: string }[]} fichiers PDF trouvés dans les dossiers d'archives
 * @param {number} revenus année des revenus
 * @param {{ aujourdhui?: string, dateLimite?: string|null }} [o] aujourdhui AAAA-MM-JJ ; dateLimite = date limite de dépôt (calendrier)
 */
export function archivesAnnee(fichiers, revenus, { aujourdhui = new Date().toISOString().slice(0, 10), dateLimite = null } = {}) {
  const de = (nature) => fichiers.filter((f) => natureFichier(f.nom) === nature && anneeRevenus(f.nom, f.dossier.split('/').at(-1)) === revenus)
    .map((f) => `${f.dossier}/${f.nom}`);
  const declarations = de('declaration'), avis = de('avis');
  const debutN2 = `${revenus + 2}-01-01`;
  const attendue = dateLimite ? aujourdhui > dateLimite : aujourdhui >= `${revenus + 1}-09-01`;
  const niveau = aujourdhui >= debutN2 ? 'rouge' : 'orange';
  const manques = [];
  if (!declarations.length && attendue) manques.push({ niveau, quoi: 'declaration', texte: `PDF de la déclaration des revenus ${revenus} introuvable dans « ${RACINE_IMPOTS} » : le télécharger sur impots.gouv (Mes documents) et le ranger.` });
  if (!avis.length && attendue) manques.push({ niveau, quoi: 'avis', texte: `PDF de l'avis d'impôt sur les revenus ${revenus} introuvable dans « ${RACINE_IMPOTS} »${niveau === 'orange' ? ' (pas encore reçu ?)' : ''} : le télécharger sur impots.gouv (Mes documents) et le ranger.` });
  return { revenus, declarations, avis, attendue, manques, ok: manques.length === 0 };
}

async function enfants(at, chemin) {
  const r = await fetch(`${G}/me/drive/root:/${chemin.split('/').map(encodeURIComponent).join('/')}:/children?$top=999&$select=name,folder,file`, { headers: { Authorization: 'Bearer ' + at } });
  if (r.status === 404) return null;
  if (r.status === 401 || r.status === 403) throw Object.assign(new Error('accès OneDrive refusé'), { reconnect: true });
  if (!r.ok) throw new Error('OneDrive ' + r.status);
  return /** @type {{ name: string, folder?: any, file?: any }[]} */ ((await r.json()).value || []);
}

/** PDF des dossiers d'archives de l'impôt sur le revenu (racine et sous-dossiers « Déclarations et avis … », « Revenus AAAA »). */
export async function fichiersImpots(at, racine = RACINE_IMPOTS) {
  const haut = await enfants(at, racine);
  if (!haut) throw new Error(`dossier « ${racine} » introuvable dans OneDrive`);
  const out = haut.filter((x) => x.file && PDF.test(x.name)).map((x) => ({ nom: x.name, dossier: racine }));
  for (const d of haut.filter((x) => x.folder && DOSSIER_ARCHIVES.test(sansAccent(x.name)))) {
    const sous = (await enfants(at, `${racine}/${d.name}`)) || [];
    out.push(...sous.filter((x) => x.file && PDF.test(x.name)).map((x) => ({ nom: x.name, dossier: `${racine}/${d.name}` })));
  }
  return out;
}

/** P9 pour une année de revenus : déclaration et avis trouvés, ou signalés manquants. */
export async function archivesIR(at, revenus, { aujourdhui, calendrier } = /** @type {{ aujourdhui?: string, calendrier?: any }} */ ({})) {
  const lim = ((calendrier && calendrier.echeances) || []).find((x) => x.id === `revenus-${revenus}`);
  return archivesAnnee(await fichiersImpots(at), revenus, { aujourdhui, dateLimite: lim ? lim.date || null : null });
}

/**
 * P9, bilan de nuit (06/12) : pièces attendues. Revenus de l'an dernier (N = année en cours − 1) : déclaration après fin juin
 * N+1, avis après fin septembre N+1. Avis des revenus N−1 (année d'avant) : encore attendu tant qu'il n'est pas trouvé, même
 * après le 1er janvier. `trouves` = pièces déjà trouvées une nuit précédente (état `archives-ir:trouves`) : plus cherchées.
 * @param {string} aujourdhui AAAA-MM-JJ @param {{ revenus: number, nature: string }[]} [trouves]
 */
export function attendusArchivesNuit(aujourdhui, trouves = []) {
  const n = Number(aujourdhui.slice(0, 4)) - 1;
  return [
    { revenus: n - 1, nature: 'avis', depuis: `${n}-09-30`, quoi: `l’avis d’impôt sur les revenus ${n - 1}`, quand: `fin septembre ${n}` },
    { revenus: n, nature: 'declaration', depuis: `${n + 1}-06-30`, quoi: `la déclaration des revenus ${n}`, quand: `fin juin ${n + 1}` },
    { revenus: n, nature: 'avis', depuis: `${n + 1}-09-30`, quoi: `l’avis d’impôt sur les revenus ${n}`, quand: `fin septembre ${n + 1}` }
  ].filter((x) => aujourdhui > x.depuis && !trouves.some((t) => t.revenus === x.revenus && t.nature === x.nature));
}
/** Pièces attendues présentes dans les fichiers trouvés. @param {{ revenus: number, nature: string }[]} attendus @param {{ nom: string, dossier: string }[]} fichiers */
export function presentsArchives(attendus, fichiers) {
  return attendus.filter((x) => fichiers.some((f) => natureFichier(f.nom) === x.nature && anneeRevenus(f.nom, f.dossier.split('/').at(-1)) === x.revenus));
}

/**
 * Signaux de la nuit : mineurs (papier en retard, spécifications § 7). Recherche OneDrive en échec = « non vérifié », jamais « présent ».
 * @param {{ fichiers?: { nom: string, dossier: string }[] | null, erreur?: string | null, aujourdhui: string, trouves?: { revenus: number, nature: string }[] }} o
 * @returns {{ decl: string, message: string, bloquant: boolean }[]}
 */
export function signauxArchivesNuit({ fichiers = null, erreur = null, aujourdhui, trouves = [] }) {
  const attendus = attendusArchivesNuit(aujourdhui, trouves);
  if (!attendus.length) return [];
  if (erreur || !fichiers) return [{ decl: 'perso', message: `archives IR (${[...new Set(attendus.map((x) => x.revenus))].join(', ')}) non vérifiées : recherche OneDrive en échec (${erreur || 'pas de réponse'})`, bloquant: false }];
  const presents = presentsArchives(attendus, fichiers);
  return attendus.filter((x) => !presents.includes(x))
    .map((x) => ({ decl: 'perso', message: `PDF de ${x.quoi} introuvable dans « ${RACINE_IMPOTS} » (attendu depuis ${x.quand}) : le télécharger sur impots.gouv et le ranger`, bloquant: false }));
}
