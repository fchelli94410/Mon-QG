// Fichiers OneDrive de la mémoire (qg_memoire, « fichier:… ») dont le titre ou le dossier cite une année.
// Sorti de api/_souvenirs.js le 15/12 (D202 : contrôles de nuit coupés à 45 s, fichier au plafond de taille).
import { lireMemoire as sb, memoireActive, PREFIXE_FICHIER } from './_souvenirs.js';
import { dayParis } from './_dossiers.js';
const FIN_FICHIER = 'fichies'; // 04/12 : « fichier; » donnait 0 fichier (la base ignore « : » et « ; » en triant) ; « fichies » suit tout « fichier… »
const FICHIERS_CACHE = new Map(); // 04/12 : 28 s pour LMNP 2025 → lecture gardée 10 min ; audit 04/12 (B5) : tableau marqué .pas_branchee ou .coupee ; { frais: true } relit
// 15/12 (D202, contrôles de nuit coupés à 45 s) : chaque lecture d'année parcourt tous les fichiers (aucun index) ; années de la fenêtre [an − 5 ; + 1] lues en UN parcours (20 000 par année), triées ici par la même règle
export const FENETRE_ANS = { avant: 5, apres: 1 };
const fenetre = () => { const y = Number(dayParis().slice(0, 4)); return Array.from({ length: FENETRE_ANS.avant + FENETRE_ANS.apres + 1 }, (_, i) => y - FENETRE_ANS.avant + i); }, citeAnnee = (f, a) => String(f.nom || '').includes(String(Number(a))) || String(f.dossier || '').includes(String(Number(a)));
export const viderFichiers = () => FICHIERS_CACHE.clear();
export async function fichiersDesAnnees(ans, o = {}) {
  const w = fenetre(); if (o.max != null || !ans.length || !ans.every((a) => w.includes(Number(a)))) return fichiersParAnnees(ans, o);
  const tous = await fichiersParAnnees(w, { ...o, max: 20000 * w.length });
  return Object.assign(tous.filter((f) => ans.some((a) => citeAnnee(f, a))), tous.coupee ? { coupee: true } : {}, tous.pas_branchee ? { pas_branchee: true } : {});
}
function fichiersParAnnees(ans, o = {}) { const k = ans.join(','), c = FICHIERS_CACHE.get(k); if (!o.frais && c && Date.now() - c.t < 600000) return c.l; const l = fichiersLus(ans, o); FICHIERS_CACHE.set(k, { t: Date.now(), l }); l.catch(() => { if ((FICHIERS_CACHE.get(k) || {}).l === l) FICHIERS_CACHE.delete(k); }); return l; }
/* audit 04/12 (H5) : titre OU dossier qui cite l'année ; D202 : plusieurs années = une expression par champ (meta, qui porte le texte des scans, extrait une fois par ligne) */
export const filtreAnnees = (ans) => { const n = [...new Set(ans.map(Number))], re = `"(${n.join('|')})"`; return n.length === 1 ? `titre.ilike.*${n[0]}*,meta->>dossier.ilike.*${n[0]}*` : `titre.match.${re},meta->>dossier.match.${re}`; };
async function fichiersLus(ans, { max = 20000 } = {}) {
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
    out.push(...(page || []).map((x) => ({ nom: x.titre, lien: x.lien, dossier: x.dossier || (x.meta && x.meta.dossier) || '' })));
    if (!page || page.length < taille) break;
    dernier = page[page.length - 1].id; if (out.length >= max) return Object.assign(out, { coupee: true });
  }
  return out;
}
