// Point 3 (07/12/2026) : route de l'écran des marchands (/api/home?op=lmnp-marchands).
// GET (garde de l'écran) : ce qui reste à décider dans le dernier pointage de l'année (débits à rattacher par marchand, lignes
// mal lues, règles « sans facture » à valider). POST : décision de la personne, SEULEMENT avec sa session connectée (cookie de
// l'appli, isLoggedIn) : jamais la session robot en lecture seule, jamais un outil MCP (aucun outil n'importe ce fichier).
// Une décision est écrite dans « Pointage décisions.json » de l'année (porte d'écriture : sauvegarde récente, année validée =
// motif), datée du jour (heure de Paris), puis appliquée tout de suite au pointage ; le robot la reprend à son passage.
import { porteEcriture, avecVersion, enFile } from './_porte.js';
import { lireJsonStrict, cheminApi } from './_jsonsur.js';
import { anValide } from './_lmnp_dates.js';
import { statutJuge } from './_banque_juge.js';
import { aDeciderDuPointage, cleDecisionMarchand, raisonMarchand, reglesParRaison, dateDecision, fusionnerReglesAnterieures } from './_marchands.js';
import { POINTAGE } from './_config.js';

const G = 'https://graph.microsoft.com/v1.0';
const jourParis = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
const MARCHAND = /^[\p{L}\p{N}’' .&*+-]{2,60}$/u;

/** Applique au pointage les décisions de ce clic (pur). @param {any} p @param {string[]} perso @param {string[]} regles @param {string} jour */
export function appliquerDecisions(p, perso, regles, jour) {
  const ps = new Set(perso), rs = new Set(regles);
  let n = 0;
  for (const l of (p && p.lignes) || []) {
    if (l.statut === 'à justifier' && l.piste === 'à rattacher' && l.marchand && ps.has(l.marchand)) {
      l.statut = 'décidé'; l.raison = raisonMarchand(l.marchand, jour); delete l.piste; n++;
    }
    if (l.regleAValider && rs.has(l.regleAValider)) { delete l.regleAValider; n++; }
  }
  if (p && Array.isArray(p.lignes)) { p.compte = {}; for (const l of p.lignes) { const st = statutJuge(l); p.compte[st] = (p.compte[st] || 0) + 1; } }
  return n;
}

/** Vue de l'écran : à décider + toutes les règles des réglages avec leur validation. @param {any} p @param {any} decisions */
export function vueMarchands(p, decisions) {
  const a = aDeciderDuPointage(p);
  const regles = reglesParRaison(POINTAGE.sansFacture).map((r) => {
    const x = a.regles.find((y) => y.cle === r.cle);
    const le = dateDecision((decisions || {})[r.cle], 'valide');
    return { cle: r.cle, raison: r.raison, valideLe: le, n: x ? x.n : 0, total: x ? x.total : 0, exemples: x ? x.exemples : [] };
  });
  return { maj: (p && p.maj) || null, marchands: a.marchands, malLues: a.malLues, regles };
}

/**
 * Décision de la personne : marchands « perso » et règles validées. Écrit, relit, applique au pointage.
 * @param {string} at @param {any} b { an, perso: string[], regles: string[], motif? }
 * @param {{ decisionsChemin: Function, pointageChemin: Function, contenuJson: Function, oublierEtat?: Function }} L
 */
export async function deciderMarchands(at, b, L) {
  const an = anValide(b && b.an);
  if (!an) return { erreur: 'année illisible' };
  const perso = Array.isArray(b.perso) ? b.perso.map(String) : [], regles = Array.isArray(b.regles) ? b.regles.map(String) : [];
  if (!perso.length && !regles.length) return { erreur: 'rien à enregistrer' };
  if (perso.length > 400 || regles.length > 50 || perso.some((m) => !MARCHAND.test(m))) return { erreur: 'marchand illisible' };
  const connues = new Set(reglesParRaison(POINTAGE.sansFacture).map((r) => r.cle));
  if (regles.some((k) => !connues.has(k))) return { erreur: 'règle inconnue (réglages changés) : recharge la page' };
  const jour = jourParis();
  const { verrou } = await porteEcriture({ periode: { decl: 'lmnp', an }, motif: b.motif });
  const cheminDec = L.decisionsChemin(an), cheminPointage = L.pointageChemin(an);
  const ecrire = async (chemin, obj) => {
    const r = await fetch(`${G}${cheminApi(chemin)}:/content`, { method: 'PUT', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' }, body: JSON.stringify(obj) });
    if (!r.ok) throw new Error('OneDrive a refusé (' + r.status + ')');
  };
  // seuls les marchands encore à rattacher dans le pointage sont acceptés (jamais une décision sur un nom inventé)
  const p0 = await L.contenuJson(at, cheminPointage);
  const aRattacher = new Set(aDeciderDuPointage(p0).marchands.map((x) => x.marchand));
  const inconnus = perso.filter((m) => !aRattacher.has(m));
  if (inconnus.length) return { erreur: `marchand plus à rattacher (pointage changé) : ${inconnus.slice(0, 3).join(', ')} ; recharge la page` };
  const { version } = await enFile(`decisions|${cheminDec}`, async () => {
    const decisions = await lireJsonStrict(at, cheminDec);
    const apres = { ...decisions };
    for (const m of perso) apres[cleDecisionMarchand(m)] = `perso|${jour}`;
    for (const k of regles) apres[k] = `valide|${jour}`;
    return avecVersion({ verrou, cle: 'marchands', avant: null, apres: { perso, regles, jour } }, async () => {
      await ecrire(cheminDec, apres);
      const relu = await lireJsonStrict(at, cheminDec);
      if (perso.some((m) => relu[cleDecisionMarchand(m)] !== `perso|${jour}`) || regles.some((k) => relu[k] !== `valide|${jour}`)) throw new Error('décision pas relue après écriture');
    });
  });
  let appliquees = 0;
  await enFile(`fichier|${cheminPointage}`, async () => {
    const p = await L.contenuJson(at, cheminPointage);
    if (!p || !Array.isArray(p.lignes)) return;
    appliquees = appliquerDecisions(p, perso, regles, jour);
    await ecrire(cheminPointage, p);
  });
  if (L.oublierEtat) L.oublierEtat();
  return { ok: true, jour, perso: perso.length, regles: regles.length, lignes: appliquees, ...(version ? { version } : {}) };
}

/** Route. @param {any} req @param {any} res @param {{ send: Function, guard: Function, isLoggedIn: Function, jetonServeur: Function }} o */
export async function opMarchands(req, res, { send, guard, isLoggedIn, jetonServeur }) {
  if (req.method === 'POST') {
    if (!isLoggedIn(req)) return send(res, 401, { error: 'login', message: 'Seule la personne connectée à l’appli peut décider.' });
  } else if (!guard(req, res)) return;
  const L = await import('./_lmnp.js');
  try {
    if (req.method === 'POST') {
      const at = await jetonServeur('Files.ReadWrite offline_access');
      if (!at) return send(res, 503, { error: 'onedrive', message: 'Connexion OneDrive indisponible.' });
      const r = await deciderMarchands(at, (req.body && typeof req.body === 'object') ? req.body : {}, L);
      return send(res, r.erreur ? 400 : 200, r);
    }
    const an = anValide(new URL(req.url, 'http://x').searchParams.get('an') || new Date().getFullYear());
    if (!an) return send(res, 400, { erreur: 'année illisible' });
    const at = await jetonServeur('Files.Read.All offline_access');
    if (!at) return send(res, 503, { error: 'onedrive', message: 'Connexion OneDrive indisponible.' });
    const p = await L.contenuJson(at, L.pointageChemin(an));
    if (!p) return send(res, 200, { an, absent: true, marchands: [], malLues: [], regles: [] });
    const decisions = fusionnerReglesAnterieures((await L.contenuJson(at, L.decisionsChemin(an))) || {}, (await L.contenuJson(at, L.decisionsChemin(an - 1))) || {});
    return send(res, 200, { an, ...vueMarchands(p, decisions) });
  } catch (e) {
    console.warn('marchands', e.message);
    return send(res, e.verrou ? 423 : 503, { error: e.verrou ? 'verrou' : 'serveur', message: e.verrou ? e.message : 'OneDrive ne répond pas, réessaie.' });
  }
}
