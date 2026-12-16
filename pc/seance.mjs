// Règles d'une séance de collecte sur les sites (exigence SEC4 du cahier, 06/12/2026 ; DC20 du même jour) :
// - Claude ne tape jamais de mot de passe ni de code ; le robot du PC peut remplir un champ seulement avec une valeur lue
//   dans le coffre de Windows (pc/coffre.mjs) ou un code TOTP calculé depuis le coffre (pc/totp.mjs), jamais une valeur
//   écrite dans le code ;
// - un seul essai de connexion par site et par séance, et par jour (jamais de nouvel essai qui bloquerait le compte) ;
// - site déconnecté sans connexion seule possible = noté « reconnexion » ; code SMS ou captcha = « code à donner par Franck » ;
// - à la fin, chaque session est fermée ou listée « restée ouverte » dans le bilan.
// Fonctions pures, testées par tests/seance-collecte.test.js ; utilisées par pc/factures.mjs.

// Un essai par site : renvoie une fonction qui dit si l'on a encore le droit d'essayer ce site.
export function unEssai() {
  const vus = new Set();
  return (site) => { if (vus.has(site)) return false; vus.add(site); return true; };
}

// Un essai par site et par jour, d'une séance à l'autre. registre : { idSite: 'AAAA-MM-JJ' } (gardé dans un fichier
// par le robot) ; renvoie vrai et note le jour si l'essai est permis.
export function essaiDuJour(registre, site, jour) {
  if (registre[site] === jour) return false;
  registre[site] = jour;
  return true;
}

// D198 (14-15/12) : options du passage des sites (pc/passage-sites.bat).
// --frais[=a,b] : passage lancé par Franck ; ces sites (tous si pas de liste ; mettre ceux dont la fiche dit « mot de passe seul »,
//   une reconnexion n'y déclenche ni code ni images) sont essayés dans une fenêtre neuve (contexte privé, session gardée intacte) :
//   le robot se connecte lui-même et VOIT identifiant et mode (une session gardée ne prouve ni l'un ni l'autre). Un site à code
//   garde sa session (D195) ; jamais un site à pavé ; jamais la nuit. --sauf=a,b : sites sautés.
export function optionsPassage(argv = [], passage = false) {
  const val = (p) => (argv.find((x) => x.startsWith(p)) || '').slice(p.length);
  const f = argv.find((x) => x === '--frais' || x.startsWith('--frais='));
  const liste = (t) => t.split(',').map((x) => x.trim()).filter(Boolean);
  return { frais: !!(passage && f), fraisSeuls: f && f.includes('=') ? liste(f.slice(8)) : null, sauf: liste(val('--sauf=')) };
}

// Champ sensible (mot de passe, code, identifiant) : seul le coffre de Windows peut le remplir, jamais une valeur écrite.
const SECRET = /pass(word)?|mot.?de.?passe|mdp|code|otp|pin|secret|identifiant|login|username|e-?mail/i;
export function saisieInterdite(champ = {}) {
  const t = [champ.type, champ.name, champ.id, champ.autocomplete, champ.placeholder, champ.label].filter(Boolean).join(' ');
  return champ.type === 'password' || SECRET.test(t);
}

// Bilan de fin de séance. sites : { id: { nom, erreur, ouverte, fermee, etat } }.
// ouverte = la session du site est encore connectée à la fin ; fermee = déconnexion faite ;
// etat = état donné par le robot qui se connecte seul (« connecté seul », « code à donner par Franck »,
// « mot de passe absent du coffre », « page à régler »), prioritaire.
export function bilanSeance(sites = {}) {
  const lignes = Object.entries(sites).map(([id, s]) => {
    const reconnexion = /reconnexion|d[ée]connect/i.test(s.erreur || '');
    const etat = s.etat || (reconnexion ? 'reconnexion' : s.erreur ? 'erreur' : s.ouverte && !s.fermee ? 'restée ouverte' : 'fermée');
    return { id, nom: s.nom || id, etat, ...(s.erreur ? { erreur: s.erreur } : {}) };
  });
  const avec = (e) => lignes.filter((l) => l.etat === e).map((l) => l.nom);
  return {
    lignes,
    resteesOuvertes: avec('restée ouverte'),
    reconnexions: avec('reconnexion'),
    connectesSeuls: avec('connecté seul'),
    codesADonner: avec('code à donner par Franck'),
    motsDePasseAbsents: avec('mot de passe absent du coffre'),
    pagesARegler: avec('page à régler'),
    texte: lignes.map((l) => `${l.nom} : ${l.etat}`).join(' | ')
  };
}

// D209 (15/12/2026) : banque qui demande une validation dans son appli (N26) : le robot a tapé l'identifiant et le mot de passe du
// coffre ; il attend que Franck valide sur son téléphone (2 min au plus) et ne clique rien. Vrai dès que la page est connectée.
// D228 : geste attendu en direct = demande dans « À toi de faire » (posé par pc/factures.mjs pour chaque site).
export const attente = { prevenir: /** @type {null | ((raison: string, o: { enDirect: boolean }) => Promise<any>)} */ (null) };
export async function validationTelephone(page, connecte, fin, pause = 2000) {
  if (attente.prevenir && !(await connecte(page).catch(() => false))) attente.prevenir('telephone', { enDirect: true }).catch(() => {}); // sans attendre : le délai de 2 min reste entier
  for (const limite = Math.min(fin, Date.now() + 120000); Date.now() < limite; await page.waitForTimeout(pause)) if (await connecte(page).catch(() => false)) return true;
  return false;
}

// D361 (16/12) : cause lisible d'une connexion seule ratée (journal du passage « apprendre »), et adresse sans paramètres
// (jamais la partie « ?… » ni « #… », qui peut porter un jeton).
export const CAUSE = {
  code: 'code ou validation sur le téléphone demandé',
  captcha: 'images à reconnaître (captcha)',
  refuse: 'refusé par le site',
  absent: 'mot de passe absent du coffre',
  franck: 'à faire par Franck',
  page: 'page à régler',
  erreur: 'erreur du robot',
};
export function adresseCourte(url) {
  // morceau du chemin long ou plein de chiffres (jeton possible : /reset/<jeton>) remplacé par « … »
  try { const u = new URL(url); return u.origin + u.pathname.split('/').map((m) => (m.length > 24 || /\d.*\d.*\d.*\d/.test(m) ? '…' : m)).join('/'); } catch { return 'adresse inconnue'; }
}
