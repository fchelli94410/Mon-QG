// 09/12/2026 (D43, SUI6) : la relecture de OneDrive peut prendre plus d'une minute (journal Vercel du 09/12, 2 h 24).
// À l'ouverture, l'écran montre tout de suite la dernière lecture réussie gardée par le serveur, AVEC sa date ; la relecture
// en direct la remplace dès qu'elle arrive (chaque ouverture relit toujours OneDrive, décision du 03/12). Utilisé par
// public/lmnp.js, public/perso.js et public/gestion.js.
(function () {
  const quand = (t) => new Date(t).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  window.QG_copie = {
    /** Dernière lecture gardée (réponse d'origine + date `copie`), ou null. @param {string} url route de l'écran */
    async lire(url) {
      try {
        const r = await fetch(url + (url.includes('?') ? '&' : '?') + 'copie=1', { credentials: 'same-origin' });
        if (!r.ok) return null;
        const d = await r.json().catch(() => null);
        return d && d.copie ? d : null;
      } catch { return null; }
    },
    /** Bandeau daté au-dessus d'une copie ; échec de la relecture écrit. @param {any} d @param {string} echec @param {(s: any) => string} esc */
    bandeau(d, echec, esc) {
      if (!d || !d.copie) return '';
      return `<p class="copie-ecran${echec ? ' erreur' : ''}">${echec ? `Relecture de OneDrive en échec (${esc(echec)}) : tu vois la lecture du ${esc(quand(d.copie))}. <button class="btn petit" onclick="location.reload()">Réessayer</button>` : `Lecture du ${esc(quand(d.copie))} affichée. Relecture de OneDrive en cours (jusqu'à 5 min)…`}</p>`;
    }
  };
})();
