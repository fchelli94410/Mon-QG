// PATCH /api/relance?id=...  { action }  -> met à jour un dossier de la base « Relances » depuis l'écran d'accueil.
// action « relance » : Franck vient de relancer (compteur +1, prochaine relance dans 7 jours).
// action « repondu » : la réponse est arrivée.
// action « retour »  : « Annuler » — remet les valeurs d'avant (statut, dates, compteur) envoyées par l'écran.
// Uniquement les fiches de cette base ; rien n'est supprimé.
import { guard, send, readBody, notion, notionErrorMessage, withRetry } from './_lib.js';
import { getRelance, relanceProps, isDay, STATUTS, creerRelance, reponseRecue } from './_relances.js';

const dayParis = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

export default async function handler(req, res) {
  if (!guard(req, res)) return;
  // POST /api/relance { dossier, contact, projet } -> nouvelle attente (« Ajouter », type J'attends)
  if (req.method === 'POST') {
    const a = await readBody(req);
    if (!String(a.dossier || '').trim()) return send(res, 400, { error: 'input', message: 'Dis ce que tu attends.' });
    try { return send(res, 201, { relance: await creerRelance({ dossier: a.dossier, contact: a.contact, projet: a.projet, canal: a.canal, notes: 'Ajouté depuis Mon QG' }) }); }
    catch (e) { return send(res, 502, { error: 'notion', message: notionErrorMessage(e) }); }
  }
  if (req.method !== 'PATCH') {
    res.setHeader('Allow', 'PATCH, POST');
    return send(res, 405, { error: 'method' });
  }
  const id = String((req.query && req.query.id) || new URL(req.url, 'http://x').searchParams.get('id') || '');
  if (!/^[0-9a-f-]{32,36}$/i.test(id)) return send(res, 400, { error: 'input', message: 'Identifiant invalide.' });
  const b = await readBody(req);
  if (!['relance', 'repondu', 'recu', 'clos', 'retour'].includes(b.action)) return send(res, 400, { error: 'input', message: 'Action inconnue.' });
  try {
    const row = await getRelance(id);
    // « Reçu » : réponse arrivée -> carte dans le placard + dossier repasse « À moi »
    if (b.action === 'recu') {
      if (row.statut === 'Répondu' || row.statut === 'Clos') return send(res, 200, { ok: true, deja: true });
      return send(res, 200, { ok: true, ...(await reponseRecue(row, 'Reçu')) });
    }
    let props;
    if (b.action === 'relance') props = relanceProps(row, dayParis(new Date()));
    else if (b.action === 'repondu') props = { Statut: { select: { name: 'Répondu' } } };
    else if (b.action === 'clos') props = { Statut: { select: { name: 'Clos' } } }; // « Changer » après Ajouter : rangé ailleurs, rien supprimé
    else {
      const a = b.avant || {};
      if (!STATUTS.includes(a.statut)) return send(res, 400, { error: 'input', message: 'Statut inconnu.' });
      props = { Statut: { select: { name: a.statut } } };
      if (isDay(a.envoye_le)) props['Envoyé le'] = { date: { start: a.envoye_le } };
      if (isDay(a.prochaine_relance)) props['Prochaine relance'] = { date: { start: a.prochaine_relance } };
      if (Number.isInteger(a.nombre_relances) && a.nombre_relances >= 0) props['Nombre de relances'] = { number: a.nombre_relances };
    }
    await withRetry(() => notion('pages/' + id, 'PATCH', { properties: props }));
    return send(res, 200, { ok: true });
  } catch (e) {
    if (e.status === 403) return send(res, 403, { error: 'scope', message: e.message });
    if (e.status === 400 && !e.code) return send(res, 400, { error: 'input', message: e.message });
    return send(res, 502, { error: 'notion', message: notionErrorMessage(e) });
  }
}
