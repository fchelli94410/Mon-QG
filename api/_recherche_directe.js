// Recherche de l'outil « memoire » (lot mails-recherche-1, 23/12/2026) : les mails viennent d'Outlook en direct (api/_mails_direct.js),
// complétés par la copie ; fiches, tâches, journal, relances, documents et discussions viennent de la base (chercher, inchangé).
// Lecture seule. Personne d'autre ne s'en sert : attentes, relances, guichet et rendez-vous gardent chercher() jusqu'à leur propre lot.
import { chercher, elementComplet, etatMemoire, lireMemoire, rechercheBase, finDeJour, SOURCES, SOURCES_DEFAUT, coupe } from './_souvenirs.js';
import { lienPC } from './_outlookpc.js';
import { DIT } from './_mails_texte.js';
import * as D from './_mails_direct.js';

const PREMIERS = 'fiches, tâches, documents et discussions : les premiers seulement, il peut en rester';
const COPIE_MAX = 50; // la base n'en rend pas plus
/** Raison sans aucun texte lu ni question : la base recopie sa réponse dans ses erreurs. @param {any} e */
const raison = (e) => (/^mémoire \d+/.exec(String(e && e.message)) || [])[0] || D.dite(e);
/** Filtre de la base « tous les mots », chacun par son début, sans accent comme la colonne tsv : titre et texte y sont en français (racines, mots
 * vides sautés), personnes en mots simples ; un mot peut donc être trouvé d'une façon ou de l'autre. @param {string[]} mots */
export function filtreMots(mots) {
  const terme = (/** @type {string} */ m) => {
    if (/^\d+$/.test(m)) return `('${m}':* | '-${m}':*)`; // « F-2025-12 » est rangé « f », « -2025 », « -12 »
    // le mot entier ET son début sans pluriel : « travaux » est rangé « traval », que « travau » ne trouve pas
    const l = [...new Set([D.debutDe(m), m])].map((x) => `'${D.nu(x.replace(/œ/g, 'oe').replace(/æ/g, 'ae')).replace(/['"\\]/g, ' ')}':*`);
    return l.length > 1 ? `(${l.join(' | ')})` : l[0];
  };
  const l = mots.map(terme), fts = (/** @type {string} */ langue, /** @type {string} */ x) => `tsv.fts(${langue})."${x}"`;
  return `(${fts('french', l.join(' & '))},and(${l.map((x) => `or(${fts('french', x)},${fts('simple', x)})`).join(',')}))`;
}
/** Copie des mails, toute la période : ceux qui ont TOUS les mots (la note de qg_chercher ne le prouve pas), les plus récents d'abord. Aucun ainsi :
 * la recherche habituelle de la base, qui lit aussi l'intérieur des adresses et des numéros (« noreply@societe.fr », « 2025/123 ») ; ses lignes où
 * tous les mots se voient sont gardées, les autres sont rendues à part (approchants). @param {string[]} mots @param {string} q @param {string[]} sources @param {any} depuis @param {any} jusqua @param {number} fin */
async function copieMails(mots, q, sources, depuis, jusqua, fin) {
  const signal = AbortSignal.timeout(Math.min(20000, Math.max(1, fin - Date.now())));
  const f = [`source=in.(${sources.join(',')})`, ...(depuis ? ['quand=gte.' + encodeURIComponent(depuis)] : []), ...(jusqua ? ['quand=lte.' + encodeURIComponent(finDeJour(jusqua))] : []),
    ...(mots.length ? ['or=' + encodeURIComponent(filtreMots(mots))] : [])];
  const l = (await lireMemoire(`qg_memoire?select=id,source,titre,personnes,quand,lien,meta,texte&${f.join('&')}&order=quand.desc.nullslast&limit=${COPIE_MAX}`, { signal })) || [];
  if (l.length || !mots.length) return { lignes: l.map((/** @type {any} */ r) => ({ ...r, extrait: D.extraitAutour(String(r.texte || ''), mots) ?? r.texte })), coupee: l.length >= COPIE_MAX, approchants: [] };
  const proches = (await rechercheBase({ q, sources, depuis: depuis || null, jusqua: finDeJour(jusqua), limite: COPIE_MAX }, signal)) || [];
  const vus = (/** @type {any} */ r) => { const t = D.nu(`${r.titre} ${r.personnes} ${r.extrait}`); return mots.every((m) => t.includes(D.nu(D.debutDe(m)))); };
  return { lignes: proches.filter(vus), coupee: proches.length >= COPIE_MAX && proches.some(vus), // que des approchants : dit à part
    approchants: proches.filter((/** @type {any} */ r) => !vus(r)) };
}
/** État de la mémoire, sans jamais retarder la réponse. @param {number} fin */
export const etatVite = (fin) => D.avant(etatMemoire(), fin).catch(() => null);
// AAAA-MM-JJ, avec ou sans heure ; « 12/05/2025 » serait lu 5 décembre, « 2025-02-31 » début mars
const lisible = (/** @type {any} */ d) => { const j = /^(\d{4}-\d\d-\d\d)(T|$)/.exec(String(d || '')), t = j ? Date.parse(j[1]) : NaN; return !d || (Number.isFinite(t) && new Date(t).toISOString().startsWith(/** @type {any} */ (j)[1]) && Number.isFinite(Date.parse(String(d)))); };
const pc = (/** @type {any} */ r) => lienPC((r.meta && r.meta.mail_id) || r.lien);
/** Même forme que chercher(). @param {any} r */
const rendre = (r) => ({
  source: r.source, titre: r.titre, quand: r.quand ? String(r.quand).slice(0, 16).replace('T', ' ') : null,
  ...(r.personnes ? { personnes: coupe(r.personnes, 200) } : {}), extrait: coupe(r.extrait, 400), ...(r.lien ? { lien: r.lien } : {}), ...(pc(r) ? { lien_pc: pc(r) } : {}),
  ...(r.meta && Object.keys(r.meta).length ? { infos: r.meta } : {}), ...(r.note ? { note: r.note } : {}), id: r.id
});
/**
 * Recherche avec son état. complet = faux : liste coupée ou lecture ratée, « rien trouvé » ne prouve alors rien.
 * @param {any} question @param {{ sources?: string[], depuis?: string, jusqua?: string, limite?: number, fin?: number }} [opts] fin = échéance de toute la réponse
 * @returns {Promise<{ resultats: any[], complet: boolean, avertissement: string | null }>}
 */
export async function chercherDirect(question, { sources, depuis, jusqua, limite = 15, fin = Date.now() + 25000 } = {}) {
  const src = Array.isArray(sources) && sources.length ? sources : SOURCES_DEFAUT;
  if (!src.every((s) => SOURCES.includes(s))) throw new Error('source inconnue : ' + SOURCES.join(', '));
  if (!lisible(depuis) || !lisible(jusqua)) throw new Error('date illisible : AAAA-MM-JJ attendu');
  const n = Math.min(Math.max(Number(limite) || 15, 1), COPIE_MAX), q = String(question || '').trim();
  const mails = src.filter(D.estMail), autres = src.filter((s) => !D.estMail(s)), notes = /** @type {string[]} */ ([]);
  if (!mails.length || !D.directActif()) {
    const resultats = await D.avant(chercher(q, { sources: src, depuis, jusqua, limite: n }), fin).catch((e) => { throw new Error('recherche non faite : ' + raison(e)); });
    const plein = resultats.length >= n; // la base rend les meilleurs, sans dire s'il en reste
    return { resultats, complet: !mails.length && !plein, avertissement: [mails.length ? 'mails lus dans la copie de l’appli. ' + DIT : '', plein ? (autres.length ? PREMIERS : 'liste coupée : préciser la question') : ''].filter(Boolean).join(' ; ') || null };
  }
  let complet = true;
  // Rien que des signes : ni Outlook ni la base (comme la base, qui ne trouve rien)
  const mots = D.motsDe(q);
  if (q && !mots.length) return { resultats: [], complet: false, avertissement: D.SANS_MOT };
  const pAutres = autres.length ? D.avant(chercher(q, { sources: autres, depuis, jusqua, limite: n }), fin).catch((e) => { complet = false; notes.push(`fiches, tâches et documents non lus (${raison(e)})`); return []; }) : Promise.resolve([]);
  const copie = copieMails(mots, q, mails, depuis, jusqua, fin); copie.catch(() => {}); // l'erreur est dite plus bas
  const finA = Math.min(fin, Date.now() + D.DUREE_MS);
  /** @type {any[]} */ let trouves;
  try {
    const at = await D.acces(finA);
    if (!at) throw Object.assign(new Error(D.sansAcces(finA)), { propre: true });
    const m = await D.mailsOutlook(at, q, { sources: mails, depuis, jusqua, limite: n, finA, copie });
    trouves = m.lignes.map(rendre); complet = complet && m.complet; notes.push(...m.notes);
  } catch (e) {
    complet = false; notes.push(`mails lus dans la copie de l’appli : ${raison(e)}. ${DIT}`);
    // d'abord ceux qui ont tous les mots, sinon la recherche habituelle de la base
    trouves = await D.avant(copie, fin).then((c) => [...c.lignes, ...c.approchants].slice(0, n).map(rendre), () => []).then((l) => (l.length ? l : D.avant(chercher(q, { sources: mails, depuis, jusqua, limite: n }), fin))).catch((e2) => {
      if (!autres.length) throw new Error('mails non lus, ni dans Outlook ni dans la copie : ' + raison(e2));
      notes.push(`copie des mails non lue (${raison(e2)})`); return [];
    });
  }
  // les deux listes alternées, chacune dans son ordre : aucune ne chasse l'autre
  const a = await pAutres, liste = [];
  for (let i = 0; i < Math.max(a.length, trouves.length); i++) { if (trouves[i]) liste.push(trouves[i]); if (a[i]) liste.push(a[i]); }
  const resultats = liste.slice(0, n);
  if (resultats.filter((x) => D.estMail(x.source)).length < trouves.length) { complet = false; if (!notes.some((x) => /^liste coupée/.test(x))) notes.push('liste coupée : préciser la question'); }
  if (a.length >= n || resultats.length - resultats.filter((x) => D.estMail(x.source)).length < a.length) { complet = false; notes.push(PREMIERS); }
  return { resultats, complet, avertissement: notes.length ? notes.join(' ; ') : null };
}
/** Élément entier : un mail est lu dans Outlook, le reste dans la base. @param {string} id @param {number} [fin] @returns {Promise<any>} */
export async function lireDirect(id, fin = Date.now() + 25000) {
  if (!id.startsWith('mail:') || !D.directActif()) return elementComplet(id);
  const e = /** @type {any} */ (await D.mailEntier(id, () => D.avant(elementComplet(id), fin).catch((x) => { throw new Error('mail non lu : ' + raison(x)); }), { finA: Math.min(fin, Date.now() + D.DUREE_MS) }));
  return e && !e.invalide && !e.lien_pc && pc(e) ? { ...e, lien_pc: pc(e) } : e;
}
