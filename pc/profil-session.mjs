// D196 (15/12/2026) : le Chrome du robot garde ses sessions d'une nuit à l'autre.
// Cause trouvée le 14/12 : Booking a laissé entrer le robot sans code, puis l'a déconnecté au lancement suivant : à chaque
// fermeture, Chrome efface les cookies « de session » (sans date de fin), et c'est eux qui tiennent la connexion de
// beaucoup de sites. Avec le réglage « Continuer là où je me suis arrêté » (session.restore_on_startup = 1), Chrome les
// garde et les remet au démarrage (sources : chromium-bugs, ticket 128513 ; textslashplain.com « Undead Session Cookies »).
// Ce module écrit ce réglage dans le profil du robot (Default/Preferences) avant chaque lancement ; il ne touche à rien d'autre.
import fs from 'node:fs';
import path from 'node:path';

export const REPRISE = 1; // valeur Chrome de « Continuer là où je me suis arrêté »

/** Met « reprendre la session » dans le profil ; le crée s'il n'existe pas. Rend ce qui a changé (pour le journal). */
export function garderSessions(profil) {
  const dossier = path.join(profil, 'Default');
  const fichier = path.join(dossier, 'Preferences');
  let prefs = {};
  if (fs.existsSync(fichier)) {
    try { prefs = JSON.parse(fs.readFileSync(fichier, 'utf8')); } catch { return { change: false, erreur: 'Preferences illisible : réglage non écrit' }; }
  } else fs.mkdirSync(dossier, { recursive: true });
  const avant = prefs.session && prefs.session.restore_on_startup;
  // fermeture propre déclarée : sinon Chrome affiche « Restaurer les pages ? » et peut ne pas reprendre la session
  const sortie = prefs.profile && prefs.profile.exit_type;
  if (avant === REPRISE && (!sortie || sortie === 'Normal')) return { change: false };
  prefs.session = { ...(prefs.session || {}), restore_on_startup: REPRISE };
  prefs.profile = { ...(prefs.profile || {}), exit_type: 'Normal', exited_cleanly: true };
  fs.writeFileSync(fichier, JSON.stringify(prefs)); // sans BOM (Chrome refuse un JSON avec BOM)
  return { change: true, avant: avant ?? null };
}

// (relecture D196) Chrome peut remettre par défaut un réglage de démarrage écrit à la main (préférences protégées) :
// en plus, le robot garde lui-même ses cookies de session (sans date de fin) dans un fichier du PC à la fin de chaque
// lancement et les remet au suivant. Le fichier reste sur le PC (IndexDocs), comme le profil ; jamais copié ni envoyé.
// D227 : jamais la session d'impots.gouv ni de FranceConnect dans ce fichier
export const deSession = (cookies) => (cookies || []).filter((c) => c && c.name && c.domain && !/(impots|franceconnect)\.gouv\.fr$/i.test(c.domain) && (c.expires === -1 || c.expires === undefined));
export function sauverCookiesSession(fichier, cookies) {
  const l = deSession(cookies);
  fs.writeFileSync(fichier, JSON.stringify(l));
  return l.length;
}
export function lireCookiesSession(fichier) {
  try { return deSession(JSON.parse(fs.readFileSync(fichier, 'utf8'))).map(({ expires, ...c }) => c); } catch { return []; }
}
