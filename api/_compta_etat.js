// Page /compta (D47, maquettes validées par Franck le 09/12) : état d'une entité, lu en direct par le même moteur que
// les outils MCP etat_lmnp / etat_gestion. Lecture seule, rien n'est calculé ici. La liste des entités vient des réglages.
import { anValide } from './_lmnp.js';

/** @param {any} req @param {any} res @param {{send: Function, guard: Function}} o */
export async function opComptaEtat(req, res, { send, guard }) {
  if (!guard(req, res)) return;
  const q = new URL(req.url, 'http://x').searchParams;
  const s = String(q.get('s') || 'lmnp');
  const { SOCIETES_TENUES: ST, IDS_SOCIETES: IDS } = await import('./_config.js');
  if (s === 'liste') return send(res, 200, { entites: [{ id: 'lmnp', nom: 'Location meublée' }, ...ST.map((x) => ({ id: x.id, nom: x.nom })), { id: 'perso', nom: 'Perso' }] });
  if (s !== 'lmnp' && s !== 'perso' && !IDS.includes(s)) return send(res, 400, { erreur: 'entité inconnue' });
  if (q.get('an') != null && !anValide(q.get('an'))) return send(res, 400, { erreur: 'année illisible' });
  if (q.get('vue') === 'photo') return send(res, 200, await photo(s, q, send)); // D52 : état des lieux (appartements, rendez-vous)
  // Copie datée de la dernière lecture réussie (D43, D51) : renvoyée tout de suite, la relecture en direct (OneDrive, lente) suit.
  const ce = await import('./_copie_ecran.js');
  const cle = ce.cleCopie('compta', s, q.get('an') || '');
  if (q.get('copie') === '1') return send(res, 200, await ce.copieLue(cle));
  try {
    const { OUTILS } = await import('./_outils_notes.js');
    const outil = OUTILS.find((o) => o.name === (s === 'lmnp' ? 'etat_lmnp' : 'etat_gestion'));
    if (!outil) return send(res, 500, { erreur: 'outil introuvable' });
    const an = q.get('an') ? Number(q.get('an')) : undefined;
    const d = await /** @type {any} */ (outil).run(s === 'lmnp' ? { an } : { societe: s, an });
    if (d && !d.erreur && !d.depuisCache) await ce.copieGardee(cle, d); // gardée pour l'ouverture suivante
    return send(res, d && d.erreur ? 400 : 200, d);
  } catch (e) { console.warn('compta-etat', /** @type {Error} */ (e).message); return send(res, 500, { erreur: /** @type {Error} */ (e).message }); }
}

/**
 * État des lieux de la 1re page (D52, demande de Franck du 09/12 12 h 35) : l'économie de chaque bien, lue dans le registre
 * de la location meublée (même moteur que l'onglet Chiffres de /lmnp : recettes, charges, amortissements par bien), et les
 * prochains rendez-vous de l'agenda Outlook. Rien n'est calculé ici ; une source absente est dite, jamais remplacée par 0.
 * Copie datée gardée comme pour l'état (D51).
 * @param {string} s @param {URLSearchParams} q
 */
export async function photo(s, q, _send, deps = {}) {
  const ce = deps.ce || (await import('./_copie_ecran.js'));
  const cle = ce.cleCopie('compta-photo', s, q.get('an') || '');
  if (q.get('copie') === '1') return ce.copieLue(cle);
  // Année close (config/lmnp.json anneesCloses) : chiffres figés. Une fois gardés, ils ne sont plus relus (demande de Franck
  // du 09/12 : « pour des années déjà écoulées, cette page ne bouge plus »).
  const { ANNEES_CLOSES } = deps.closes ? { ANNEES_CLOSES: deps.closes } : await import('./_lmnp.js');
  const anQ = Number(q.get('an')) || 0, close = !!(anQ && ANNEES_CLOSES[anQ]);
  if (close) { const g = await ce.copieLue(cle); if (g && !g.copieAbsente) return { ...g, close: true, figee: true }; }
  const out = /** @type {any} */ ({ entite: s, ...(close ? { close: true } : {}) });
  // Rendez-vous : 60 jours à partir d'aujourd'hui (heure de Paris).
  try {
    const { aujourdhuiParis } = await import('./_lmnp.js');
    const auj = aujourdhuiParis(), fin = new Date(Date.parse(auj + 'T12:00:00Z') + 60 * 864e5).toISOString().slice(0, 10);
    const lire = deps.rendezVous || (await import('./_coeur/api.js')).rendezVous;
    const r = await lire(auj, fin);
    out.agenda = r.agenda;
    out.rdv = r.agenda === 'ok' ? r.evenements.filter((e) => e && e.debut).slice(0, 3).map((e) => ({ titre: e.titre || '', debut: e.debut, journee: !!e.journee, lieu: e.lieu || null })) : [];
  } catch (e) { out.agenda = 'erreur'; out.rdv = []; }
  if (s === 'lmnp') {
    try {
      const at = deps.at !== undefined ? deps.at : await (await import('./_tri.js')).jetonServeur('Files.Read.All offline_access');
      if (!at) out.biensErreur = 'Connexion OneDrive indisponible';
      else {
        const ch = await (deps.chiffres || (await import('./_lmnp.js')).chiffresLMNP)(at, { an: q.get('an') || undefined });
        if (ch.absent) out.biensErreur = `registre absent : ${ch.registre || ''}`;
        else {
          out.close = !!ANNEES_CLOSES[ch.an]; // année close (config/lmnp.json) : chiffres finalisés, une rectification suit V6 (nouvelle version avec motif)
          out.an = ch.an; out.registre = ch.registre || null; out.lu_le = ch.maj || null;
          out.biens = (Array.isArray(ch.biens) ? ch.biens : []).map((b) => ({ nom: b.nom, recettes: b.recettes, charges: b.charges, amort: b.amort }));
          out.total = ch.total ? { recettes: ch.total.recettes, charges: ch.total.charges, amort: ch.total.amort } : null;
          if (Array.isArray(ch.sourcesNonLues) && ch.sourcesNonLues.length) out.sourcesNonLues = ch.sourcesNonLues;
          if (Array.isArray(ch.erreurs) && ch.erreurs.length) out.erreursRegistre = ch.erreurs.length;
        }
      }
    } catch (e) { out.biensErreur = /** @type {Error} */ (e).message; }
  }
  if (!out.biensErreur && !out.sourcesNonLues && !out.erreursRegistre && out.agenda === 'ok') await ce.copieGardee(cle, out); // copie complète seulement
  return out;
}
