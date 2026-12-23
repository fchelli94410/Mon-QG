// Recherche dans la mémoire de Mon QG : la base pour les fiches, tâches, journal, relances, documents et discussions ; Outlook en
// direct pour les mails (api/_mails_direct.js). Sorti de api/_souvenirs.js le 23/12/2026 (lot mails-direct-1), qui le rend à ses appelants.
import { lireMemoire, coupe } from './_souvenirs.js';
import { lienPC } from './_outlookpc.js';
import { motsDe } from './_mails_direct.js';

export const SOURCES = ['mail_recu', 'mail_envoye', 'mail_pub', 'fiche', 'tache', 'journal', 'relance', 'document', 'discussion'];
export const SOURCES_DEFAUT = SOURCES.filter((s) => s !== 'mail_pub');
// « jusqu'au 17/11 » = toute la journée du 17/11 (une date seule valait minuit : la journée était perdue)
const finDeJour = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) ? d + 'T23:59:59.999Z' : (d || null);
const tropLong = (e) => /57014|statement timeout/.test(String(e && e.message));
export const MOTS_VIDES = new Set('le la les un une des du de d l au aux et ou en est sont pour par sur dans avec sans pas plus que qui quoi ce cette ces mon ma mes ton ta tes son sa ses as tu il elle on nous vous ils elles fait faire prêt prête début fin voir être avoir'.split(' '));
// mots les plus parlants d'une phrase (noms, lieux, numéros) : 3, puis 2, puis 1 ; jamais deux fois la même liste
export function motsForts(q) {
  const mots = [...new Set(String(q).toLowerCase().replace(/[«»"“”'’?!.,;:()\[\]📌📝🧵↩·…-]/g, ' ').split(/\s+/))]
    .filter((m) => m.length > 2 && !MOTS_VIDES.has(m) && !/^fil$|vercel|mon-qg/.test(m))
    .sort((a, b) => (Number(/\d/.test(b)) - Number(/\d/.test(a))) || b.length - a.length);
  const out = [];
  for (const k of [3, 2, 1]) { const l = mots.slice(0, k).join(' '); if (l && l !== String(q).trim().toLowerCase() && !out.includes(l)) out.push(l); }
  return out;
}
// 26/11 : lien qui ouvre le mail dans Outlook du PC (Outlook web reste dans « lien »)
const lienMailPC = (r) => (/^mail/.test(r.source || '') ? lienPC((r.meta && r.meta.mail_id) || r.lien) : null);
// C185 (22/12) : une recherche de document en lançait 4 d'un coup ; elles se ralentissaient, la base les coupait à 8 s et elles recommençaient.
// Au plus DE_FRONT recherches à la fois par serveur, les autres attendent leur tour ; sans réponse à 20 s, la place est rendue.
const DE_FRONT = 2, attendent = /** @type {(() => void)[]} */ ([]);
let enCours = 0;
async function rechercheBase(body) {
  if (enCours >= DE_FRONT) await new Promise((ok) => attendent.push(() => ok(null))); else enCours++;
  try { return await lireMemoire('rpc/qg_chercher', { method: 'POST', body, signal: AbortSignal.timeout(20000) }); } finally { const suivante = attendent.shift(); if (suivante) suivante(); else enCours--; }
}
/** Recherche dans la base seule (tout, sauf les mails quand Outlook est lu en direct). @param {string} q @param {string[]} src @param {{ depuis?: any, jusqua?: any, n: number, elargir?: boolean }} o @returns {Promise<any[] & { elargi?: boolean }>} elargi = trouvé avec moins de mots que la question */
async function lignesBase(q, src, { depuis, jusqua, n, elargir = true }) {
  if (q) {
    // 19/11 (« aucune mémoire quand j'ouvre Claude depuis une carte ») : avec 150 000 éléments, une phrase entière
    // (titre de carte, question du Coach) dépassait le temps permis par la base (erreur 57014) et Claude repartait de zéro.
    // En cas de dépassement, on recommence avec les 3, puis 2, puis 1 mots les plus parlants (les plus longs).
    const essais = [q, ...(elargir ? motsForts(q) : [])], debut = Date.now(); // C185 : plus de nouvel essai après 20 s (l'appelant perdrait toute sa réponse)
    for (let i = 0; ; i++) {
      try { return Object.assign((await rechercheBase({ q: essais[i], sources: src, depuis: depuis || null, jusqua: finDeJour(jusqua), limite: n })) || [], { elargi: i > 0 && motsDe(essais[i]).length < motsDe(q).length }); } catch (e) {
        if (!tropLong(e) || i === essais.length - 1 || Date.now() - debut > 20000) throw e;
      }
    }
  }
  // 17/11 : sans mots (« les discussions d'aujourd'hui »), liste les plus récents de la période au lieu de répondre « question vide »
  const f = [`source=in.(${src.join(',')})`];
  if (depuis) f.push('quand=gte.' + encodeURIComponent(depuis));
  if (jusqua) f.push('quand=lte.' + encodeURIComponent(finDeJour(jusqua)));
  return ((await lireMemoire(`qg_memoire?select=id,source,titre,personnes,quand,lien,meta,texte&${f.join('&')}&order=quand.desc.nullslast&limit=${n}`)) || []).map((r) => ({ ...r, extrait: r.texte }));
}
const rendre = (r) => ({
  source: r.source, titre: r.titre, quand: r.quand ? String(r.quand).slice(0, 16).replace('T', ' ') : null,
  ...(r.personnes ? { personnes: coupe(r.personnes, 200) } : {}), extrait: coupe(r.extrait, 400), ...(r.lien ? { lien: r.lien } : {}), ...(lienMailPC(r) ? { lien_pc: lienMailPC(r) } : {}),
  ...(r.meta && Object.keys(r.meta).length ? { infos: r.meta } : {}), id: r.id
});
/**
 * Recherche avec son état (lot mails-direct-1, 23/12/2026) : les mails viennent d'Outlook en direct (api/_mails_direct.js), le reste de la
 * base. complet = faux : la liste est coupée ou une lecture a raté, « rien trouvé » ne prouve alors rien ; panne = une lecture a raté.
 * @param {any} question @param {{ sources?: string[], depuis?: string, jusqua?: string, limite?: number, echeance?: number, elargir?: boolean, pieces?: boolean }} [opts] pieces = faux : noms des pièces jointes pas lus
 * @returns {Promise<{ resultats: any[], complet: boolean, panne: boolean, elargi: boolean, avertissement: string | null }>}
 */
export async function chercherAvecEtat(question, { sources, depuis, jusqua, limite = 15, echeance = Infinity, elargir = true, pieces = true } = {}) {
  const src = (Array.isArray(sources) && sources.length ? sources : SOURCES_DEFAUT).filter((s) => SOURCES.includes(s));
  const n = Math.min(Math.max(Number(limite) || 15, 1), 50), q = String(question || '').trim(), nMails = Math.min(Math.max(Number(limite) || 15, 1), 100); // la base rend 50 lignes au plus, Outlook 100
  const D = await import('./_mails_direct.js');
  const mails = src.filter(D.estMail), autres = src.filter((s) => !D.estMail(s));
  const direct = mails.length > 0 && D.directActif(), finA = Math.min(echeance, Date.now() + D.DUREE_MS), at = direct ? await D.acces(finA) : null;
  if (!at) {
    const l = await lignesBase(q, src, { depuis, jusqua, n, elargir });
    return { resultats: l.map(rendre), complet: !direct, panne: direct, elargi: !!l.elargi, avertissement: direct ? `mails lus dans la copie de l’appli : ${Date.now() >= finA ? 'délai dépassé' : 'Outlook à reconnecter'}` : null };
  }
  const pAutres = autres.length ? lignesBase(q, autres, { depuis, jusqua, n }) : Promise.resolve([]);
  pAutres.catch(() => {}); // l'erreur est rendue plus bas, une fois les mails lus
  let m;
  try { m = await D.mailsOutlook(at, q, { sources: mails, depuis, jusqua, limite: nMails, finA, elargir, pieces, copie: (d) => lignesBase(q, mails, { depuis: d, jusqua, n, elargir: false }) }); } catch (e) {
    const l = await lignesBase(q, mails, { depuis, jusqua, n, elargir }); // copie en panne elle aussi : erreur rendue à l'appelant
    m = { lignes: l, total: l.length, complet: false, panne: true, elargi: !!l.elargi, notes: [`mails lus dans la copie de l’appli : ${e.message}`] };
  }
  // les deux listes alternées, chacune dans son ordre : aucune ne chasse l'autre
  const a = await pAutres, liste = [];
  for (let i = 0; i < Math.max(a.length, m.lignes.length); i++) { if (m.lignes[i]) liste.push(m.lignes[i]); if (a[i]) liste.push(a[i]); }
  const gardes = liste.slice(0, autres.length ? n : nMails), chasses = m.lignes.length > gardes.filter((x) => D.estMail(x.source)).length;
  const notes = [...m.notes, ...(chasses && !m.notes.some((x) => /^liste coupée/.test(x)) ? ['liste coupée : préciser la question'] : [])];
  return { resultats: gardes.map(rendre), complet: m.complet && !chasses, panne: m.panne, elargi: m.elargi, avertissement: notes.length ? notes.join(' ; ') : null };
}
/** @param {any} question @param {any} [opts] */ export async function chercher(question, opts) { return (await chercherAvecEtat(question, opts)).resultats; }
export async function elementComplet(id) {
  const copie = async () => { const r = await lireMemoire('qg_memoire?select=id,source,titre,personnes,texte,quand,lien,meta&id=eq.' + encodeURIComponent(id)); return (r && r[0]) || null; };
  const D = String(id).startsWith('mail:') ? await import('./_mails_direct.js') : null;
  const e = D && D.directActif() ? await D.mailEntier(id, copie) : await copie();
  return e && lienMailPC(e) ? { ...e, lien_pc: lienMailPC(e) } : e;
}
