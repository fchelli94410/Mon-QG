// Réponse refusée par le serveur (06/12/2026, V6), commun aux écrans LMNP (public/lmnp.js) et Gestion (public/gestion.js) :
// le bouton redevient « Réessayer » et le texte du serveur est montré à côté (ex. 423 « Année validée : demande la correction
// à Claude avec un motif »). Chargé après public/lmnp-jeu.js (window.QG_lisible).
(function () {
  window.QG_echecDecision = function (bouton, e) {
    bouton.disabled = false;
    bouton.textContent = 'Réessayer';
    let p = bouton.parentNode && bouton.parentNode.querySelector('.erreur-decision');
    if (!p) {
      p = document.createElement('span');
      p.className = 'erreur erreur-decision';
      bouton.after(p);
    }
    p.textContent = ' ' + window.QG_lisible((e && e.message) || 'Enregistrement impossible, réessaie.');
  };
})();
