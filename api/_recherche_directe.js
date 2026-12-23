// Recherche de l'outil « memoire » (lot mails-recherche-1, 23/12/2026) : les mails viennent d'Outlook en direct (api/_mails_direct.js),
// complétés par la copie ; fiches, tâches, journal, relances, documents et discussions viennent de la base (chercher, inchangé).
// Lecture seule. Personne d'autre ne s'en sert : attentes, relances, guichet et rendez-vous gardent chercher() jusqu'à leur propre lot.
import { chercher, elementComplet, lireMemoire, finDeJour, coupe, SOURCES, SOURCES_DEFAUT } from './_souvenirs.js';
import { lienPC } from './_outlookpc.js';
import { DIT } from './_mails_texte.js';
import * as D from './_mails_direct.js';

const COPIE_MAX = 50; // la base n'en rend pas plus
/** Raison sans aucun texte lu ni question : la base recopie sa réponse dans ses erreurs. @param {any} e */
const raison = (e) => (/^mémoire \d+/.exec(String(e && e.message)) || [])[0] || (/^(Outlook \d+|délai dépassé|réponse d’Outlook illisible)$/.exec(String(e && e.message)) || [])[0] || 'lecture ratée';
/** Copie des mails : question entière, toute la période. coupee = il peut en rester qui ont tous les mots (2 points = tous les mots). @param {string} q @param {string[]} sources @param {any} depuis @param {any} jusqua */
async function copieMails(q, sources, depuis, jusqua, finA = Infinity) {
  const signal = AbortSignal.timeout(Math.min(20000, Math.max(1, finA - Date.now())));
  if (q) {
    const l = (await lireMemoire('rpc/qg_chercher', { method: 'POST', body: { q, sources, depuis: depuis || null, jusqua: finDeJour(jusqua), limite: COPIE_MAX }, signal })) || [];
    return { lignes: l, coupee: l.length >= COPIE_MAX && Number(l[l.length - 1].score) >= 2 };
  }
  const f = [`source=in.(${sources.join(',')})`, ...(depuis ? ['quand=gte.' + encodeURIComponent(depuis)] : []), ...(jusqua ? ['quand=lte.' + encodeURIComponent(finDeJour(jusqua))] : [])];
  const l = (await lireMemoire(`qg_memoire?select=id,source,titre,personnes,quand,lien,meta,texte&${f.join('&')}&order=quand.desc.nullslast&limit=${COPIE_MAX}`, { signal })) || [];
  return { lignes: l.map((/** @type {any} */ r) => ({ ...r, extrait: r.texte })), coupee: l.length >= COPIE_MAX };
}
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
  const src = (Array.isArray(sources) && sources.length ? sources : SOURCES_DEFAUT).filter((s) => SOURCES.includes(s));
  const n = Math.min(Math.max(Number(limite) || 15, 1), COPIE_MAX), q = String(question || '').trim();
  const mails = src.filter(D.estMail), autres = src.filter((s) => !D.estMail(s)), notes = /** @type {string[]} */ ([]);
  if (!mails.length || !D.directActif()) {
    const resultats = await D.avant(chercher(q, { sources: src, depuis, jusqua, limite: n }), fin).catch((e) => { throw new Error('recherche non faite : ' + raison(e)); });
    return { resultats, complet: !mails.length, avertissement: mails.length ? 'mails lus dans la copie de l’appli. ' + DIT : null };
  }
  let complet = true;
  // Rien que des signes : ni Outlook ni la base (comme la base, qui ne trouve rien)
  if (q && !D.motsDe(q).length) return { resultats: [], complet: true, avertissement: null };
  const pAutres = autres.length ? D.avant(chercher(q, { sources: autres, depuis, jusqua, limite: n }), fin).catch((e) => { complet = false; notes.push(`fiches, tâches et documents non lus (${raison(e)})`); return []; }) : Promise.resolve([]);
  const copie = copieMails(q, mails, depuis, jusqua, fin); copie.catch(() => {}); // l'erreur est dite plus bas
  const finA = Math.min(fin, Date.now() + D.DUREE_MS);
  /** @type {any[]} */ let trouves;
  try {
    const at = await D.acces(finA);
    if (!at) throw new Error(D.sansAcces(finA));
    const m = await D.mailsOutlook(at, q, { sources: mails, depuis, jusqua, limite: n, finA, copie });
    trouves = m.lignes.map(rendre); complet = complet && m.complet; notes.push(...m.notes);
  } catch (e) {
    complet = false; notes.push(`mails lus dans la copie de l’appli : ${/** @type {any} */ (e).message === 'Outlook à reconnecter' ? 'Outlook à reconnecter' : raison(e)}. ${DIT}`);
    trouves = await D.avant(copie, fin).then((c) => c.lignes.slice(0, n).map(rendre), () => D.avant(chercher(q, { sources: mails, depuis, jusqua, limite: n }), fin)).catch((e2) => {
      if (!autres.length) throw new Error('mails non lus, ni dans Outlook ni dans la copie : ' + raison(e2));
      notes.push(`copie des mails non lue (${raison(e2)})`); return [];
    });
  }
  // les deux listes alternées, chacune dans son ordre : aucune ne chasse l'autre
  const a = await pAutres, liste = [];
  for (let i = 0; i < Math.max(a.length, trouves.length); i++) { if (trouves[i]) liste.push(trouves[i]); if (a[i]) liste.push(a[i]); }
  const resultats = liste.slice(0, n);
  if (resultats.filter((x) => D.estMail(x.source)).length < trouves.length) { complet = false; if (!notes.some((x) => /^liste coupée/.test(x))) notes.push('liste coupée : préciser la question'); }
  return { resultats, complet, avertissement: notes.length ? notes.join(' ; ') : null };
}
/** Élément entier : un mail est lu dans Outlook, le reste dans la base. @param {string} id @param {number} [fin] @returns {Promise<any>} */
export async function lireDirect(id, fin = Date.now() + 25000) {
  if (!id.startsWith('mail:') || !D.directActif()) return elementComplet(id);
  const e = /** @type {any} */ (await D.mailEntier(id, () => D.avant(elementComplet(id), fin).catch((x) => { throw new Error('mail non lu : ' + raison(x)); }), { finA: Math.min(fin, Date.now() + D.DUREE_MS) }));
  return e && !e.invalide && !e.lien_pc && pc(e) ? { ...e, lien_pc: pc(e) } : e;
}
