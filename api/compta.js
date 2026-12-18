// /api/compta : journal de banque de la compta reconstruite (docs/PLAN-RECONSTRUCTION.md, étape 2B). Réservé au robot GitHub
// « Journal de banque » (.github/workflows/compta-journal.yml), sur main : jeton OIDC signé par GitHub, vérifié ici.
//   GET  ?op=etat                      tables présentes, relevés et lignes chargés, lignes sans relevé connu
//   GET  ?op=releves&an=AAAA           relevés des comptes suivis (dossiers AAAA et AAAA+1)
//   GET  ?op=pdf&compte=ID&id=ITEM     le PDF d'un relevé d'un compte suivi (base64) et son empreinte
//   POST ?op=charger                   { compte, id, lecture } : ajout seul, après contrôle de l'empreinte et du juge ;
//                                      seulement depuis compta-journal.yml sur main (job_workflow_ref du jeton), version = sha du jeton
//   GET  ?op=journal&empreinte=SHA     lignes chargées d'un relevé (juge rejouable)
// Aucune réponse ne contient de montant hors des ops pdf/journal (lues seulement par le robot, jamais imprimées).
import { vientDeGithub } from './_direct.js';

/** @param {any} res @param {number} status @param {any} body */
function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}
/** @param {any} req */
async function corps(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch { return {}; } }
  const morceaux = [];
  for await (const c of req) morceaux.push(c);
  try { return JSON.parse(Buffer.concat(morceaux).toString('utf8') || '{}'); } catch { return {}; }
}

/** charge utile du jeton OIDC (signature DÉJÀ vérifiée par vientDeGithub) */
function chargeUtile(/** @type {any} */ req) {
  try { const p = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').split('.')[1]; return JSON.parse(Buffer.from(p.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')); } catch { return {}; }
}

/** @param {any} req @param {any} res */
export default async function handler(req, res) {
  if (!(await vientDeGithub(req))) return send(res, 401, { ok: false, erreur: 'réservé au robot du dépôt (main)' });
  const u = new URL(req.url, 'http://x').searchParams, op = u.get('op');
  const j = await import('./_compta_journal.js');
  try {
    if (op === 'etat') return send(res, 200, await j.etatJournal());
    if (op === 'journal') return send(res, 200, await j.journalDuReleve(String(u.get('empreinte') || '')));
    const { jetonServeur } = await import('./_tri.js');
    const at = await jetonServeur('Files.Read.All offline_access').catch(() => null);
    if (!at) return send(res, 503, { ok: false, erreur: 'connexion OneDrive indisponible' });
    if (op === 'releves') return send(res, 200, await j.listerReleves(at, Number(u.get('an'))));
    if (op === 'pdf') {
      const p = await j.telechargerReleve(at, String(u.get('compte') || ''), String(u.get('id') || ''));
      return send(res, 200, { ok: true, nom: p.nom, fichier: p.fichier, empreinte: p.empreinte, pdf: p.octets.toString('base64') });
    }
    if (op === 'charger' && req.method === 'POST') {
      // règle 5 bis : seul le robot « Journal de banque » de main écrit ; la version du code = commit signé dans le jeton
      const pay = chargeUtile(req);
      if (!String(pay.job_workflow_ref || '').endsWith('/.github/workflows/compta-journal.yml@refs/heads/main')) return send(res, 403, { ok: false, erreur: 'écriture réservée au robot « Journal de banque »' });
      const b = await corps(req);
      return send(res, 200, await j.chargerReleve({ at, compte: String(b.compte || ''), id: String(b.id || ''), lecture: b.lecture, versionCode: String(pay.sha || '').slice(0, 40) }));
    }
    return send(res, 400, { ok: false, erreur: 'op inconnue' });
  } catch (e) { return send(res, 500, { ok: false, erreur: String(/** @type {Error} */ (e).message).slice(0, 200) }); }
}
