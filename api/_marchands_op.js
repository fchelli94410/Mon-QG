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
import { aDeciderDuPointage, cleDecisionMarchand, raisonMarchand, toutesLesRegles, dateDecision, fusionnerReglesAnterieures, sourceRegle } from './_marchands.js';
import { POINTAGE } from './_config.js';

const G = 'https://graph.microsoft.com/v1.0';
const jourParis = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
const MARCHAND = /^[^<>\n]{2,60}$/u; // relecture du 08/12 : le nom doit surtout être dans la liste du pointage (vérifié ensuite)

/** Applique au pointage les décisions de ce clic (pur). @param {any} p @param {string[]} perso @param {string[]} regles @param {string} jour */
export function appliquerDecisions(p, perso, regles, jour, pro = []) {
  const dec = /** @type {Record<string, string>} */ ({});
  for (const m of perso) dec[cleDecisionMarchand(m)] = `perso|${jour}`;
  for (const m of pro) dec[cleDecisionMarchand(m)] = `pro|${jour}`;
  for (const k of regles) dec[k] = `valide|${jour}`;
  return reappliquerDecisions(p, dec);
}
/** Relecture du 07/12 (G2) : décisions par marchand et règles validées (fichier de décisions) appliquées au pointage, chacune avec
 * SA date ; aussi au dépôt du robot (api/_lmnp.js › deposerPointage) : un clic pendant le passage du robot n'est pas perdu.
 * @param {any} p @param {Record<string, any>} decisions */
export function reappliquerDecisions(p, decisions) {
  let n = 0;
  for (const l of (p && p.lignes) || []) {
    const d = l.statut === 'à justifier' && (l.piste === 'à rattacher' || l.piste === 'papier attendu') && l.marchand ? dateDecision(decisions[cleDecisionMarchand(l.marchand)], 'perso') : null;
    if (d) { l.statut = 'décidé'; l.raison = raisonMarchand(l.marchand, d); delete l.piste; n++; }
    // 08/12 : marchand dit « pro » : la ligne perso par défaut (ou à rattacher) attend son papier
    const pro = (l.parDefautMixte || (l.statut === 'à justifier' && l.piste === 'à rattacher')) && l.marchand ? dateDecision(decisions[cleDecisionMarchand(l.marchand)], 'pro') : null;
    if (pro) { l.statut = 'à justifier'; l.piste = 'papier attendu'; delete l.raison; delete l.parDefautMixte; delete l.regleAValider; n++; continue; }
    if (l.regleAValider && dateDecision(decisions[l.regleAValider], 'valide')) { delete l.regleAValider; n++; }
    // D310 (MAR3) : règle devenue sourcée dans les réglages : pièce non requise, la source est gardée sur la ligne (clic = pourquoi)
    const src = l.regleAValider ? sourceRegle(POINTAGE, l.raison) : null;
    if (src) { delete l.regleAValider; l.regleSource = src; n++; }
  }
  if (n && p && Array.isArray(p.lignes)) { p.compte = {}; for (const l of p.lignes) { const st = statutJuge(l); p.compte[st] = (p.compte[st] || 0) + 1; } }
  return n;
}

/** Vue de l'écran : à décider + toutes les règles des réglages avec leur validation. @param {any} p @param {any} decisions */
export function vueMarchands(p, decisions) {
  const a = aDeciderDuPointage(p);
  const regles = toutesLesRegles(POINTAGE).map((r) => {
    const x = a.regles.find((y) => y.cle === r.cle);
    const le = dateDecision((decisions || {})[r.cle], 'valide'), source = sourceRegle(POINTAGE, r.raison); // D310
    return { cle: r.cle, raison: r.raison, valideLe: le, ...(source ? { source } : {}), n: x ? x.n : 0, total: x ? x.total : 0, exemples: x ? x.exemples : [] };
  });
  return { maj: (p && p.maj) || null, marchands: a.marchands, malLues: a.malLues, sansMarchand: a.sansMarchand, pro: a.pro, regles };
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
  const pro = Array.isArray(b.pro) ? b.pro.map(String) : []; // 08/12 : marchands sûrs d'être pro (papier attendu)
  if (!perso.length && !regles.length && !pro.length) return { erreur: 'rien à enregistrer' };
  if (perso.length + pro.length > 400 || regles.length > 50 || [...perso, ...pro].some((m) => !MARCHAND.test(m))) return { erreur: 'marchand illisible' }; // relu contre la liste du pointage plus bas
  if (perso.some((m) => pro.includes(m))) return { erreur: 'un marchand ne peut pas être perso et pro' };
  const connues = new Set(toutesLesRegles(POINTAGE).map((r) => r.cle));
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
  const a0 = aDeciderDuPointage(p0);
  // relecture du 08/12 : un marchand dit « pro » peut être remis en perso (erreur de clic)
  const aRattacher = new Set([...a0.marchands.map((x) => x.marchand), ...a0.pro]);
  const inconnus = [...perso, ...pro].filter((m) => !aRattacher.has(m));
  if (inconnus.length) return { erreur: `marchand plus à rattacher (pointage changé) : ${inconnus.slice(0, 3).join(', ')} ; recharge la page` };
  const { version } = await enFile(`decisions|${cheminDec}`, async () => {
    const decisions = await lireJsonStrict(at, cheminDec);
    const apres = { ...decisions };
    for (const m of perso) apres[cleDecisionMarchand(m)] = `perso|${jour}`;
    for (const m of pro) apres[cleDecisionMarchand(m)] = `pro|${jour}`;
    for (const k of regles) apres[k] = `valide|${jour}`;
    return avecVersion({ verrou, cle: 'marchands', avant: { perso: perso.map((m) => decisions[cleDecisionMarchand(m)] ?? null), pro: pro.map((m) => decisions[cleDecisionMarchand(m)] ?? null), regles: regles.map((k) => decisions[k] ?? null) }, apres: { perso, pro, regles, jour } }, async () => {
      await ecrire(cheminDec, apres);
      const relu = await lireJsonStrict(at, cheminDec);
      if (perso.some((m) => relu[cleDecisionMarchand(m)] !== `perso|${jour}`) || pro.some((m) => relu[cleDecisionMarchand(m)] !== `pro|${jour}`) || regles.some((k) => relu[k] !== `valide|${jour}`)) throw new Error('décision pas relue après écriture');
    });
  });
  // relecture du 07/12 (M5) : la décision est écrite et relue ; si le pointage ne se met pas à jour maintenant, elle est gardée
  // et le robot l'applique à son passage (jamais « réessaie » pour une décision déjà enregistrée)
  let appliquees = 0, plusTard = false;
  await enFile(`fichier|${cheminPointage}`, async () => {
    const p = await L.contenuJson(at, cheminPointage);
    if (!p || !Array.isArray(p.lignes)) return;
    appliquees = appliquerDecisions(p, perso, regles, jour, pro);
    await ecrire(cheminPointage, p);
  }).catch((e) => { if (e.reconnect) throw e; console.warn('marchands : pointage pas mis à jour', e.message); plusTard = true; });
  if (L.oublierEtat) L.oublierEtat();
  return { ok: true, jour, perso: perso.length, pro: pro.length, regles: regles.length, lignes: appliquees, ...(plusTard ? { message: 'Décision enregistrée ; la liste se met à jour au prochain passage du robot.' } : {}), ...(version ? { version } : {}) };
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
    const an = anValide(new URL(req.url, 'http://x').searchParams.get('an') || jourParis().slice(0, 4)); // relecture du 07/12 : année de Paris
    if (!an) return send(res, 400, { erreur: 'année illisible' });
    const at = await jetonServeur('Files.Read.All offline_access');
    if (!at) return send(res, 503, { error: 'onedrive', message: 'Connexion OneDrive indisponible.' });
    const p = await L.contenuJson(at, L.pointageChemin(an));
    if (!p) return send(res, 200, { an, absent: true, marchands: [], malLues: [], sansMarchand: [], pro: [], regles: [] });
    const decisions = fusionnerReglesAnterieures((await L.contenuJson(at, L.decisionsChemin(an))) || {}, (await L.contenuJson(at, L.decisionsChemin(an - 1))) || {});
    return send(res, 200, { an, ...vueMarchands(p, decisions) });
  } catch (e) {
    console.warn('marchands', e.message);
    return send(res, e.verrou ? 423 : 503, { error: e.verrou ? 'verrou' : 'serveur', message: e.verrou ? e.message : 'OneDrive ne répond pas, réessaie.' });
  }
}
