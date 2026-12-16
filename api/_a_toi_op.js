// D225 (15/12/2026) : op=a-toi, le seul canal de l'appli vers l'utilisateur (règles dans api/_a_toi.js, cahier COL24).
// GET (session) : demandes ouvertes (3 lignes + bouton) et compteur du mois.
// POST { demande } (session ou robot GitHub) : demande ajoutée si cause permise, voies notées et jamais faite ; alerte tout de
//   suite si un robot attend en direct. POST { repondre, reponse } (session) : demande close. POST { action: 'alertes' } (robot
//   GitHub, toutes les heures) : alerte groupée du jour (à partir de 9 h) et relance unique du lendemain.
import { CLE_A_TOI, ajouterDemande, repondre, alertesDues, compteurMois, texteDemande, texteAlerte } from './_a_toi.js';

export const CLE_ALERTE = 'atoi:alerte';
export const CLE_DERNIER_PC_ATOI = 'atoi:pc-dernier'; // anti-rejeu des demandes du PC (à part de celui des passages) // dernière alerte, lue par le téléphone (op=push&quoi=resume)

/** @param {any} req @param {any} res @param {any} [d] */
export async function opAToi(req, res, d = {}) {
  const lib = d.send ? null : await import('./_lib.js');
  const send = d.send || /** @type {any} */ (lib).send;
  const s = d.lire ? null : await import('./_souvenirs.js');
  const lire = d.lire || /** @type {any} */ (s).etatLire, ecrire = d.ecrire || /** @type {any} */ (s).etatEcrire;
  const { listeDe, valeurEtat } = await import('./_etat.js');
  const maintenant = d.maintenant ? d.maintenant() : Date.now();
  const corps = req.method !== 'POST' ? {} : req.body && typeof req.body === 'object' ? req.body : await (await import('./_lib.js')).readBody(req).catch(() => ({}));
  let robot = req.method === 'POST' && corps.pc == null && (corps.demande || corps.action === 'alertes') ? await (d.robot || (await import('./_direct.js')).vientDeGithub)(req) : false;
  // D225 : demande signée par le robot du PC (api/_cle_pc.js, action « demande ») ; seuls les champs signés sont gardés
  if (!robot && req.method === 'POST' && corps.pc != null) {
    const { verifierPc, demandeSignee } = await import('./_cle_pc.js');
    const quand = d.maintenant ? d.maintenant() : Date.now();
    const s1 = verifierPc(corps, { env: d.env, maintenant: quand, actions: ['demande', 'fait'] });
    const v = s1.ok ? verifierPc(corps, { env: d.env, maintenant: quand, actions: ['demande', 'fait'], dernier: Number((valeurEtat(await lire(CLE_DERNIER_PC_ATOI)) || {}).ts) }) : s1;
    if (!v.ok) return send(res, v.raison.startsWith('action') ? 403 : 401, { erreur: v.raison });
    await ecrire(CLE_DERNIER_PC_ATOI, { ts: v.ts }); // anti-rejeu, noté avant tout effet
    if (corps.action === 'fait') { // D225 lot 3 : le robot du PC a vu le geste fait ; seule une demande ouverte qu'il a créée se ferme
      const l0 = listeDe(await lire(CLE_A_TOI)), sujet = String(corps.sujet ?? '');
      const cible = l0.find((x) => x.sujet === sujet && x.statut === 'ouverte' && String(x.source || '').startsWith('robot du PC'));
      if (!cible) return send(res, 404, { erreur: 'aucune demande ouverte du robot du PC avec ce sujet' });
      await ecrire(CLE_A_TOI, repondre(l0, cible.id, { reponse: 'geste vu par le robot du PC', maintenant }));
      return send(res, 200, { ok: true, fermee: cible.id });
    }
    corps.demande = { ...demandeSignee(corps.demande), source: `robot du PC${demandeSignee(corps.demande).source ? ` (${demandeSignee(corps.demande).source.slice(0, 40)})` : ''}` };
    robot = true;
  }
  if (corps.action === 'alertes' && !robot) return send(res, 401, { erreur: 'robot GitHub seulement' });
  if (!robot && !(d.session ? d.session(req, res) : (await import('./_lib.js')).guard(req, res))) return;
  const notifier = d.notifier || (async () => (await import('./_push.js')).notifierTelephones());
  const liste = listeDe(await lire(CLE_A_TOI));
  const alerter = async (/** @type {any} */ a) => {
    const t = texteAlerte(a);
    if (!t) return null;
    await ecrire(CLE_ALERTE, { ...t, le: new Date(maintenant).toISOString() });
    return notifier().catch((e) => ({ ok: false, erreurs: [String(e.message).slice(0, 80)] }));
  };
  if (req.method === 'GET') {
    const ouvertes = liste.filter((x) => x.statut === 'ouverte').map((x) => ({ id: x.id, sujet: x.sujet, cause: x.cause, lien: x.lien, creeLe: x.creeLe, texte: texteDemande(x) }));
    const mois = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(maintenant)).slice(0, 7);
    return send(res, 200, { ouvertes, compteur: compteurMois(liste, mois) });
  }
  if (corps.demande) {
    const r = /** @type {any} */ (ajouterDemande(liste, corps.demande, { maintenant, dejaDonnees: listeDe(await lire('atoi:donnees')) }));
    if (!r.ok) return send(res, /jamais deux fois|déjà donnée/.test(r.erreur) ? 409 : 400, { erreur: r.erreur });
    const a = r.demande.enDirect ? alertesDues(r.liste, { maintenant, heureGroupee: 24 }) : { liste: r.liste, immediates: [], groupee: [], relances: [] };
    await ecrire(CLE_A_TOI, a.liste);
    return send(res, 200, { ok: true, id: r.demande.id, alerte: await alerter(a) });
  }
  if (corps.action === 'alertes') {
    const a = alertesDues(liste, { maintenant });
    if (a.immediates.length + a.groupee.length + a.relances.length) await ecrire(CLE_A_TOI, a.liste);
    return send(res, 200, { ok: true, immediates: a.immediates.length, groupee: a.groupee.length, relances: a.relances.length, alerte: await alerter(a) });
  }
  if (corps.repondre) {
    if (!liste.some((x) => x.id === corps.repondre)) return send(res, 404, { erreur: 'demande inconnue' });
    const l = repondre(liste, String(corps.repondre), { reponse: corps.reponse || 'fait', maintenant });
    await ecrire(CLE_A_TOI, l);
    const faite = l.find((x) => x.id === corps.repondre);
    await ecrire('atoi:donnees', [...new Set([...listeDe(await lire('atoi:donnees')), faite.sujet])]); // jamais redemandée
    return send(res, 200, { ok: true });
  }
  return send(res, 400, { erreur: 'demande, repondre ou action attendus' });
}
