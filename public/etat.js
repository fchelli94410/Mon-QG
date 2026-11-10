// Mémoire des changements « en vol » (10/11) : ce que Franck vient de faire, gardé jusqu'à ce que Notion / Outlook le montrent.
// Pourquoi : Notion met quelques secondes à renvoyer une fiche modifiée dans ses listes. Sans cette mémoire, un rechargement
// arrivé entre-temps faisait REVENIR la tâche cochée, la relance traitée, le mail réglé… Ici, chaque rechargement est
// corrigé avec les changements en vol, sur tous les écrans à la fois. Gardé dans le téléphone (survit à une fermeture).
import { appliquerEffets } from './dominos.js?v=2';

export const VIE_EN_VOL = 120000; // pas encore confirmé par le serveur : gardé 2 min au plus
export const VIE_CONFIRME = 45000; // confirmé : encore 45 s (le temps que les listes de Notion suivent)

// lire / ecrire : accès à la mémoire du téléphone (remplaçables dans les tests)
export function creerJournal(lire, ecrire, horloge = () => Date.now()) {
  let L = {};
  try { L = lire() || {}; } catch { L = {}; }
  const sauver = () => { try { ecrire(L); } catch { /* mémoire pleine : on continue sans */ } };
  const cle = (k, id) => k + ':' + id;
  const J = {
    // k : 'i' fiche modifiée | 'n' fiche créée | 'r' relance modifiée | 'rn' relance créée | 'm' mail réglé | 'v' mail « à lire » vu | 'd' mail monté avec un drapeau
    noter(k, id, set) {
      const c = cle(k, id), prec = L[c];
      L[c] = { k, id, set: k === 'n' || k === 'rn' || k === 'd' ? set : { ...(prec && prec.set), ...set }, t: horloge(), ok: null };
      sauver();
    },
    confirmer(k, id) { const e = L[cle(k, id)]; if (e) { e.ok = horloge(); sauver(); } },
    oublier(k, id) { delete L[cle(k, id)]; sauver(); },
    // retire seulement ces champs (un échec n'efface pas un changement précédent déjà confirmé)
    retirer(k, id, champs) {
      const e = L[cle(k, id)]; if (!e) return;
      if (e.k === 'n' || e.k === 'rn' || e.k === 'm' || e.k === 'v' || e.k === 'd') { delete L[cle(k, id)]; sauver(); return; }
      for (const c of champs || []) delete e.set[c];
      if (!Object.keys(e.set).length) delete L[cle(k, id)];
      sauver();
    },
    purger() {
      const now = horloge();
      let change = false;
      for (const [c, e] of Object.entries(L)) if ((e.ok && now - e.ok > VIE_CONFIRME) || now - e.t > VIE_EN_VOL) { delete L[c]; change = true; }
      if (change) sauver();
    },
    taille() { return Object.keys(L).length; },
    entrees() { return Object.values(L); },
    // Corrige un état tout juste rechargé avec les changements en vol (ordre : le plus ancien d'abord)
    appliquer(S, aujourdhui) {
      J.purger();
      const etat = { items: S.items || [], home: S.home, aujourdhui };
      for (const e of Object.values(L).sort((a, b) => a.t - b.t)) {
        if (e.k === 'i') { const x = etat.items.find((y) => y.id === e.id); if (x) Object.assign(x, e.set); }
        else if (e.k === 'n') { if (!etat.items.some((y) => y.id === e.id)) etat.items.push({ ...e.set }); }
        else if (e.k === 'r') appliquerEffets(etat, [{ k: 'relance', id: e.id, set: e.set }]);
        else if (e.k === 'rn' && S.home && S.home.relances) { const R = S.home.relances; if (!(R.toutes || []).some((r) => r.id === e.id)) R.toutes = [...(R.toutes || []), { ...e.set }]; }
        else if (e.k === 'm' && S.home && Array.isArray(S.home.enCours)) S.home.enCours = S.home.enCours.filter((m) => m.id !== e.id && !(m.ids || []).includes(e.id));
        else if ((e.k === 'v' || e.k === 'd') && S.home) {
          if (Array.isArray(S.home.aLire)) S.home.aLire = S.home.aLire.filter((m) => m.id !== e.id);
          if (e.k === 'd' && Array.isArray(S.home.enCours) && !S.home.enCours.some((m) => m.id === e.id)) S.home.enCours = [{ ...e.set, drapeau: true }, ...S.home.enCours];
        }
      }
      return S;
    }
  };
  return J;
}
