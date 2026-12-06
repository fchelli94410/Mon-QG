// Règles d'une séance de collecte sur les sites (exigence SEC4 du cahier, 06/12/2026) :
// - aucun mot de passe ni code tapé par le robot ou par Claude : seul Franck se connecte ;
// - un seul essai de connexion par site et par séance (jamais de nouvel essai qui bloquerait le compte) ;
// - site déconnecté = noté « reconnexion » (Franck relance la connexion lui-même) ;
// - à la fin, chaque session est fermée ou listée « restée ouverte » dans le bilan.
// Fonctions pures, testées par tests/seance-collecte.test.js ; utilisées par pc/factures.mjs.

// Un essai par site : renvoie une fonction qui dit si l'on a encore le droit d'essayer ce site.
export function unEssai() {
  const vus = new Set();
  return (site) => { if (vus.has(site)) return false; vus.add(site); return true; };
}

// Refuse toute saisie de secret : un champ mot de passe, code ou identifiant ne doit jamais être rempli par le robot.
const SECRET = /pass(word)?|mot.?de.?passe|mdp|code|otp|pin|secret|identifiant|login|username|e-?mail/i;
export function saisieInterdite(champ = {}) {
  const t = [champ.type, champ.name, champ.id, champ.autocomplete, champ.placeholder, champ.label].filter(Boolean).join(' ');
  return champ.type === 'password' || SECRET.test(t);
}

// Bilan de fin de séance. sites : { id: { nom, erreur, ouverte, fermee } }.
// ouverte = la session du site est encore connectée à la fin ; fermee = déconnexion faite.
export function bilanSeance(sites = {}) {
  const lignes = Object.entries(sites).map(([id, s]) => {
    const reconnexion = /reconnexion|d[ée]connect/i.test(s.erreur || '');
    const etat = reconnexion ? 'reconnexion' : s.erreur ? 'erreur' : s.ouverte && !s.fermee ? 'restée ouverte' : 'fermée';
    return { id, nom: s.nom || id, etat, ...(s.erreur ? { erreur: s.erreur } : {}) };
  });
  return {
    lignes,
    resteesOuvertes: lignes.filter((l) => l.etat === 'restée ouverte').map((l) => l.nom),
    reconnexions: lignes.filter((l) => l.etat === 'reconnexion').map((l) => l.nom),
    texte: lignes.map((l) => `${l.nom} : ${l.etat}`).join(' | ')
  };
}
