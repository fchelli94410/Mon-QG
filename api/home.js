// GET /api/home -> ce que Claude a noté pour l'écran d'accueil (mails à valider, activité, tâches automatiques,
// bilan, objectif). Tout vient du tableau Notion « Journal Mon QG » : une ligne par élément.
// + les relances en cours (base Notion « Relances ») pour le bloc « Mes relances ». Lecture seule.
import { guard, send, notion, notionErrorMessage, DEFAULT_JOURNAL } from './_lib.js';
import { openRelances } from './_relances.js';
import { trierMails } from './_tri.js';

const TZ = 'Europe/Paris';

const txt = (p) => ((p && (p.title || p.rich_text)) || []).map((t) => t.plain_text || '').join('').trim();
const sel = (p) => (p && p.select && p.select.name) || '';
const date = (p) => (p && p.date && p.date.start) || null;
const num = (p) => (p && typeof p.number === 'number' ? p.number : null);
const dayParis = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const hourParis = (iso) => (iso && iso.length > 10
  ? new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
  : '');

export default async function handler(req, res) {
  // /api/tri (réécrit vers /api/home?op=tri) : tri des mails, ouvert sans mot de passe (GitHub Actions, Vercel),
  // mais sans danger : il ne renvoie qu'un résumé et ne tourne pas plus d'une fois toutes les 20 minutes.
  const op = String((req.query && req.query.op) || new URL(req.url, 'http://x').searchParams.get('op') || '');
  if (op === 'tri') {
    try {
      const r = await trierMails();
      return send(res, 200, { ok: true, fait: r.fait, statut: r.statut || null, resume: r.resume || r.raison });
    } catch (e) {
      console.warn('tri :', e.message);
      return send(res, 500, { ok: false, message: 'Tri impossible pour le moment.' });
    }
  }
  if (!guard(req, res)) return;
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return send(res, 405, { error: 'method' });
  }
  const ds = (process.env.NOTION_JOURNAL_ID || DEFAULT_JOURNAL).trim();
  const now = new Date();
  const today = dayParis(now);
  const since = dayParis(new Date(now.getTime() - 8 * 86400000));
  const is = (type) => ({ property: 'Type', select: { equals: type } });
  // les relances sont lues en même temps ; si la base ne répond pas, le reste de l'accueil s'affiche quand même
  const relP = openRelances().then((all) => {
    const dues = all.filter((r) => r.prochaine_relance && r.prochaine_relance.slice(0, 10) <= today);
    return {
      dues: dues.slice(0, 8).map((r) => ({ id: r.id, dossier: r.dossier, contact: r.contact, canal: r.canal, statut: r.statut,
        envoye_le: r.envoye_le, prochaine_relance: r.prochaine_relance, nombre_relances: r.nombre_relances })),
      nb_dues: dues.length,
      attente: all.length - dues.length
    };
  }).catch(() => null);
  try {
    const d = await notion(`data_sources/${ds}/query`, 'POST', {
      page_size: 100,
      sorts: [{ property: 'Quand', direction: 'descending' }],
      filter: {
        or: [
          { and: [is('Mail'), { property: 'Statut', select: { equals: 'À valider' } }] },
          is('Tâche auto'),
          { and: [is('Objectif'), { property: 'Statut', select: { equals: 'En cours' } }] },
          { and: [is('Bilan'), { property: 'Quand', date: { on_or_after: since } }] },
          { and: [is('Activité'), { property: 'Quand', date: { on_or_after: since } }] }
        ]
      }
    });
    const rows = (d.results || []).map((r) => Object.assign(r.properties || {}, { __id: r.id }));
    const home = { maj: rows.length ? true : null, mails: { liste: [] }, activite: [], routines: {}, bilan: {}, objectif: {} };
    for (const p of rows) {
      const type = sel(p.Type);
      const quand = date(p.Quand);
      if (type === 'Mail' && home.mails.liste.length < 8) {
        home.mails.liste.push({
          rowId: p.__id, de: txt(p.De), heure: hourParis(quand), sujet: txt(p.Titre), question: txt(p.Question) || null,
          etiquettes: txt(p['Étiquettes']).split(',').map((s) => s.trim()).filter(Boolean),
          brouillon: (p.Brouillon && p.Brouillon.url) || null
        });
      } else if (type === 'Activité') {
        home.activite.push({ quand, texte: txt(p.Titre) });
      } else if (type === 'Tâche auto') {
        const nom = txt(p.Titre);
        if (nom && !home.routines[nom]) home.routines[nom] = { rowId: p.__id, dernier: quand, ok: sel(p.Statut) !== 'Raté', masquee: sel(p.Statut) === 'Masquée', resume: txt(p['Résumé']), prochain: date(p.Prochain) };
      } else if (type === 'Bilan' && !home.bilan.pour_aujourdhui && quand && quand.slice(0, 10) <= today) {
        // le bilan d'hier soir s'affiche aujourd'hui (Quand = jour d'affichage)
        if (quand.slice(0, 10) === today) home.bilan = { pour_aujourdhui: txt(p.Titre), reponse: txt(p['Résumé']), affilee: num(p['Série']) };
      } else if (type === 'Objectif' && !home.objectif.titre) {
        home.objectif = { titre: txt(p.Titre), etape: num(p['Étape']), tour: num(p.Tour), note: txt(p['Résumé']) };
      }
    }
    home.relances = await relP;
    return send(res, 200, { home });
  } catch (e) {
    return send(res, 502, { error: 'notion', message: notionErrorMessage(e) });
  }
}
