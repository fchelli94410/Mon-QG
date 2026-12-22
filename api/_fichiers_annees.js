// Fichiers OneDrive de la mémoire (qg_memoire, « fichier:… ») dont le titre ou le dossier cite une année.
// Sorti de api/_souvenirs.js le 15/12 (D203 : contrôles de nuit coupés à 45 s, fichier au plafond de taille).
import { lireMemoire as sb, memoireActive, PREFIXE_FICHIER } from './_souvenirs.js';
import { dayParis } from './_dossiers.js';
import { garderEcritureEtat } from './_faits.js';
import { gzipSync, gunzipSync } from 'node:zlib';
import { waitUntil } from '@vercel/functions';
const FIN_FICHIER = 'fichies'; // 04/12 : « fichier; » donnait 0 fichier (la base ignore « : » et « ; » en triant) ; « fichies » suit tout « fichier… »
const FICHIERS_CACHE = new Map(); // 04/12 : 28 s pour LMNP 2025 → lecture gardée 10 min ; audit 04/12 (B5) : tableau marqué .pas_branchee ou .coupee ; { frais: true } relit
// 15/12 (D203, contrôles de nuit coupés à 45 s) : chaque lecture d'année parcourt tous les fichiers (aucun index) ; années de la fenêtre [an − 5 ; + 1] lues en UN parcours (20 000 par année), triées ici par la même règle
export const FENETRE_ANS = { avant: 5, apres: 1 };
const fenetre = () => { const y = Number(dayParis().slice(0, 4)); return Array.from({ length: FENETRE_ANS.avant + FENETRE_ANS.apres + 1 }, (_, i) => y - FENETRE_ANS.avant + i); }, citeAnnee = (f, a) => String(f.nom || '').includes(String(Number(a))) || String(f.dossier || '').includes(String(Number(a)));
export const viderFichiers = () => FICHIERS_CACHE.clear();
export async function fichiersDesAnnees(ans, o = {}) {
  const w = fenetre(); if (o.max != null || !ans.length || !ans.every((a) => w.includes(Number(a)))) return fichiersParAnnees(ans, o);
  const k = 'fenetre:' + w.join(','), c = FICHIERS_CACHE.get(k);
  let p = !o.frais && c && Date.now() - c.t < 600000 ? c.l : null;
  const lire = () => { const l = lireFenetre(w, ans); FICHIERS_CACHE.set(k, { t: Date.now(), l }); l.catch(() => { if ((FICHIERS_CACHE.get(k) || {}).l === l) FICHIERS_CACHE.delete(k); }); return l; };
  let tous = await (p || (p = lire()));
  while (tous.couvre && !couvre(tous.couvre, ans)) { const d = FICHIERS_CACHE.get(k); tous = await (p = d && d.l !== p ? d.l : lire()); } // C186 : liste d'avant le 1er janvier, année demandée absente = parcours, jamais un faux vide
  return Object.assign(tous.filter((f) => ans.some((a) => citeAnnee(f, a))).map((f) => ({ nom: f.nom, lien: f.lien, dossier: f.dossier })), tous.coupee ? { coupee: true } : {}, tous.pas_branchee ? { pas_branchee: true } : {});
}
// 15/12 (D204, coordinateur : « 32 s pour 45 s, c'est trop juste ») : la liste des fichiers de la fenêtre est GARDÉE DANS LA BASE
// (qg_etat « listefichiers », compressée), avec chaque fichier écrit ou effacé depuis (une clé par fichier, notée par ecrire()
// et effacer() de api/_souvenirs.js, donc par tout écrivain). Une instance neuve la relit (par pages de 1 000) au lieu de
// parcourir toute la mémoire. Reconstruite (parcours complet) si absente, illisible, si la fenêtre a changé ou en cas de panne
// de lecture ; derrière si elle a plus d'1 jour ou plus de 3 000 changements. La tête n'est écrite que si elle est plus récente
// que celle en base (deux reconstructions en même temps). Changement non noté = tête marquée périmée (relue en entier), sinon erreur levée,
// jamais en silence. Aucune suppression (règle SEC1, tests/interdits.test.js) : seuls les changements récents sont relus.
// C186 (22/12) : refaite derrière par UN SEUL serveur à la fois (« tour » dans la base, valable tourMin minutes, jamais rendu : un échec
// attend donc aussi). Avant : enregistrement coupé à 8 s le matin, puis chaque serveur neuf relisait 41 000 fichiers et bloquait la base.
export const LISTE_GARDEE = { cle: 'listefichiers', ajout: 'listefichiers:+:', ageMaxJours: 1, ajoutsMax: 3000, tour: 'listefichiers:tour', tourMin: 15 };
const couvre = (gardees, ans) => Array.isArray(gardees) && ans.every((a) => gardees.includes(Number(a)));
// lot base 1 : lireMemoire applique déjà garderEcritureEtat ; appel explicite ici pour le test statique des écrivains de qg_etat
const etatPost = (lignes, prefer = 'resolution=merge-duplicates,return=minimal') => (garderEcritureEtat('qg_etat', 'POST', lignes), sb('qg_etat?on_conflict=cle', { method: 'POST', body: lignes, prefer }));
let enCours = /** @type {Promise<any> | null} */ (null);
export const reconstructionEnCours = () => enCours || Promise.resolve();
/** Prend le tour de refaire la liste ; false = un autre serveur l'a, ou base en panne (la liste gardée sert encore). */
async function prendreTour() {
  const maj = new Date().toISOString(), valeur = { le: maj }, libre = new Date(Date.now() - LISTE_GARDEE.tourMin * 60000).toISOString();
  try {
    const repris = await sb(`qg_etat?select=cle&cle=eq.${encodeURIComponent(LISTE_GARDEE.tour)}&valeur->>le=lt.${encodeURIComponent(libre)}`, { method: 'PATCH', body: { valeur, maj }, prefer: 'return=representation' });
    if ((repris || []).length) return true;
    return (await sb('qg_etat?on_conflict=cle&select=cle', { method: 'POST', body: [{ cle: LISTE_GARDEE.tour, valeur, maj }], prefer: 'resolution=ignore-duplicates,return=representation' }) || []).length > 0;
  } catch (e) { console.warn('tour de la liste des fichiers non pris', e.message); return false; }
}
async function lirePages(filtre) { // pages de 1 000 lignes (plafond de Supabase), triées par clé ; « + » encodé (%2B), jamais lu comme une espace
  const rows = []; let dernier = null;
  for (;;) {
    const p = await sb(`qg_etat?select=cle,valeur,maj&${filtre}${dernier ? '&cle=gt.' + encodeURIComponent(dernier) : ''}&order=cle&limit=1000`);
    rows.push(...(p || [])); if (!p || p.length < 1000) return rows; dernier = p[p.length - 1].cle;
  }
}
/** C186 : base trop lente (coupure 57014) = un nouvel essai, puis erreur levée ; un parcours complet (42 lectures) l'aurait bloquée davantage. Autre panne : null = parcours. */
async function lireOuNull(lecture, quoi) {
  for (let essai = 1; ; essai++) {
    try { return await lecture(); } catch (e) {
      if (!/57014|timeout/i.test(String(e.message))) { console.warn(quoi, e.message); return null; }
      if (essai === 2) throw new Error(`${quoi} : base trop lente, réessayer (${e.message})`);
    }
  }
}
async function lireFenetre(w, ans) {
  if (!memoireActive()) return Object.assign([], { pas_branchee: true });
  let rows = null, parId = null;
  const tete = (await lireOuNull(() => sb(`qg_etat?select=cle,valeur,maj&cle=eq.${encodeURIComponent(LISTE_GARDEE.cle)}`), 'liste des fichiers gardée illisible') || [])[0];
  const v = tete && tete.valeur;
  if (v && v.z && !v.perime && !Number.isNaN(Date.parse(v.le)) && couvre(v.ans, ans)) {
    try { parId = new Map(JSON.parse(gunzipSync(Buffer.from(v.z, 'base64')).toString('utf8')).map(([id, nom, lien, dossier]) => [id, { nom, lien, dossier }])); } catch (e) { console.warn('liste des fichiers gardée abîmée', e.message); }
    // changements notés depuis le début de sa reconstruction seulement (les plus vieux y sont déjà ; aucune suppression : SEC1)
    if (parId) { rows = await lireOuNull(() => lirePages(`cle=like.${encodeURIComponent(LISTE_GARDEE.ajout)}*&maj=gte.${encodeURIComponent(v.le)}`), 'changements de fichiers illisibles'); if (!rows) parId = null; }
  }
  if (!parId) return reconstruire(w);
  const ajouts = (rows || []).filter((r) => r.cle.startsWith(LISTE_GARDEE.ajout)).sort((a, b) => (a.maj < b.maj ? -1 : 1));
  for (const r of ajouts) { const id = r.cle.slice(LISTE_GARDEE.ajout.length), x = r.valeur || {}; if (x.sup) parId.delete(id); else parId.set(id, { nom: x.n, lien: x.l, dossier: x.d || '' }); }
  const age = Date.now() - Date.parse(v.le);
  if (!(age <= LISTE_GARDEE.ageMaxJours * 86400000) || ajouts.length > LISTE_GARDEE.ajoutsMax || String(v.ans) !== String(w)) { if (!enCours) { enCours = prendreTour().then((a) => (a ? reconstruire(w) : null)).catch((e) => console.warn('liste des fichiers non reconstruite', e.message)).finally(() => { enCours = null; }); waitUntil(enCours); } }
  return Object.assign([...parId.values()], { couvre: v.ans }, v.coupee ? { coupee: true } : {});
}
async function reconstruire(w) {
  const t0 = new Date(Date.now() - 300000).toISOString(); // 5 min de marge : horloges de deux instances (relire une note de trop ne gêne pas)
  const l = /** @type {any} */ (await fichiersLus(w, { max: 20000 * w.length, ids: true }));
  if (l.pas_branchee) return l;
  try {
    const valeur = { ans: w, le: t0, nb: l.length, ...(l.coupee ? { coupee: true } : {}), z: gzipSync(Buffer.from(JSON.stringify(l.map((f) => [f.id, f.nom, f.lien, f.dossier])))).toString('base64') };
    const maj = new Date().toISOString(), cle = encodeURIComponent(LISTE_GARDEE.cle);
    // plus récente seulement : remplace une tête plus ancienne, sinon crée la tête si elle n'existe pas (jamais d'écrasement d'une plus récente)
    const ecrite = (await sb(`qg_etat?select=cle&cle=eq.${cle}&valeur->>le=lt.${encodeURIComponent(t0)}`, { method: 'PATCH', body: { valeur, maj }, prefer: 'return=representation' }) || []).length > 0;
    if (!ecrite) await etatPost([{ cle: LISTE_GARDEE.cle, valeur, maj }], 'resolution=ignore-duplicates,return=minimal');
  } catch (e) { console.warn('liste des fichiers non gardée', e.message); }
  return l;
}
/** Fichiers écrits (lignes qg_memoire « fichier:… » complètes : titre et lien) ou effacés (ids) : notés pour la liste gardée. */
export async function noterFichiers(lignes = [], effaces = []) {
  if (!memoireActive()) return;
  const maj = new Date().toISOString(), ok = (x) => x && String(x.id || '').startsWith(PREFIXE_FICHIER) && x.source === 'document' && 'titre' in x && 'lien' in x; // ligne du texte lu (scan) : nom et dossier inchangés
  const l = [...lignes.filter(ok).map((x) => ({ cle: LISTE_GARDEE.ajout + x.id, valeur: { n: x.titre, l: x.lien, d: (x.meta && x.meta.dossier) || '' }, maj })),
    ...effaces.filter((id) => String(id).startsWith(PREFIXE_FICHIER)).map((id) => ({ cle: LISTE_GARDEE.ajout + id, valeur: { sup: 1 }, maj }))];
  if (!l.length) return;
  try { for (let i = 0; i < l.length; i += 500) await etatPost(l.slice(i, i + 500)); } catch (e) {
    FICHIERS_CACHE.clear(); // tête marquée périmée (mise à jour, pas suppression : SEC1) = relue en entier au prochain appel ; sinon erreur levée
    const perime = await sb(`qg_etat?cle=eq.${encodeURIComponent(LISTE_GARDEE.cle)}`, { method: 'PATCH', body: { valeur: { ans: [], le: '0000-01-01T00:00:00.000Z', perime: true }, maj }, prefer: 'return=minimal' }).then(() => true, () => false);
    if (!perime) throw new Error(`liste des fichiers gardée peut-être fausse (changement non noté) : ${e.message}`);
    console.warn('changement de fichiers non noté : liste gardée marquée périmée', e.message);
  }
  FICHIERS_CACHE.clear();
}
function fichiersParAnnees(ans, o = {}) { const k = ans.join(','), c = FICHIERS_CACHE.get(k); if (!o.frais && c && Date.now() - c.t < 600000) return c.l; const l = fichiersLus(ans, o); FICHIERS_CACHE.set(k, { t: Date.now(), l }); l.catch(() => { if ((FICHIERS_CACHE.get(k) || {}).l === l) FICHIERS_CACHE.delete(k); }); return l; }
/* audit 04/12 (H5) : titre OU dossier qui cite l'année ; D203 : plusieurs années = une expression par champ (meta, qui porte le texte des scans, extrait une fois par ligne) */
export const filtreAnnees = (ans) => { const n = [...new Set(ans.map(Number))], re = `"(${n.join('|')})"`; return n.length === 1 ? `titre.ilike.*${n[0]}*,meta->>dossier.ilike.*${n[0]}*` : `titre.match.${re},meta->>dossier.match.${re}`; };
async function fichiersLus(ans, { max = 20000, ids = false } = {}) {
  if (!memoireActive()) return Object.assign([], { pas_branchee: true });
  const ou = filtreAnnees(ans);
  const out = [];
  // 03/12 : pagination par identifiant (« id > dernier »), pas par décalage (coupure 57014) ; coupure : même page plus petite, 3 fois.
  // 04/12 : les fichiers ont tous un identifiant « fichier:… » : on lit seulement cette tranche de la clé primaire
  // (index déjà là), au lieu de parcourir les ~130 000 éléments en filtrant « source = document » (coupure 57014 par moments).
  let dernier = null, taille = 1000;
  while (out.length < max) {
    const apres = dernier === null ? `&id=gte.${encodeURIComponent(PREFIXE_FICHIER)}` : `&id=gt.${encodeURIComponent(dernier)}`;
    let page = null, essais = 0;
    for (;;) {
      try { page = await sb(`qg_memoire?select=id,titre,lien,dossier:meta->>dossier&source=eq.document&or=(${ou})${apres}&id=lt.${encodeURIComponent(FIN_FICHIER)}&order=id&limit=${taille}`); break; }
      catch (e) { if (!/57014|timeout/i.test(String(e.message)) || ++essais > 3) throw e; taille = Math.max(50, Math.floor(taille / 2)); }
    }
    out.push(...(page || []).map((x) => ({ ...(ids ? { id: x.id } : {}), nom: x.titre, lien: x.lien, dossier: x.dossier || (x.meta && x.meta.dossier) || '' })));
    if (!page || page.length < taille) break;
    dernier = page[page.length - 1].id; if (out.length >= max) return Object.assign(out, { coupee: true });
  }
  return out;
}
